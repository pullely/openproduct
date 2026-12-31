// Proving that a public GitHub repository is somebody's.
//
//   GET  /repo-proofs                    what I have proven
//   POST /repo-proofs/code {repoUrl}     a code to put in a file there
//   POST /repo-proofs/account {repoUrl}  my own GitHub account owns it
//   POST /repo-proofs/file {repoUrl}     my code is in the file
//   POST /repo-proofs/{repoId}/check     is it still true?
//
// This worker reads GitHub and tells core what it said. Core knows whose
// GitHub account is whose and which code was given to whom, and decides. The
// caller only names a repository: nothing else they send reaches core.
//
// NOBODY'S GITHUB TOKEN IS ASKED FOR. Everything here is what GitHub tells
// anybody. `GITHUB_TOKEN` is the site's own and only buys more requests; a
// private repository it happens to see is answered as if it were not there.
//
// THE HOST IS FIXED. What somebody typed gives an owner and a name, checked
// letter by letter (`parseGithubRepo`), and never an address. A redirect is
// not followed: a renamed repository's holds its number, and the number is
// all that is taken from it.
//
// COULD NOT CHECK IS ITS OWN ANSWER, a 502. Only two things GitHub says are
// taken as facts: 200, and 404 for what the public cannot see. A rate limit,
// an outage, a slow answer or one that makes no sense changes nothing.
//
// OFF unless `REPO_PROOF_ENABLED` is "true".

import {
  REPO_PROOFS_PATH,
  REPO_PROOF_FILE,
  isGithubNumber,
  repoFactsOf,
  repoProofCodesIn,
  type RepoFacts,
  type RepoProofSummary,
} from "@openproduct/contracts";

import type { Env } from "./env.js";
import { parseGithubRepo } from "./github.js";
import { errorResponse, methodNotAllowed, notFound, successResponse } from "./http.js";
import { rateLimitGate } from "./ratelimit.js";
import { resolveSubject } from "./subject.js";

const GITHUB = "https://api.github.com";
const GITHUB_TIMEOUT_MS = 10_000;
/** A file with a code or two is far below this. Anything longer is some other file. */
const PROOF_FILE_MAX_BYTES = 16 * 1024;
const REPO_URL_MAX = 300;

/** What GitHub said, or that it could not be asked. */
type Read<T> = { ok: true; value: T } | { ok: false };
const COULD_NOT_CHECK = { ok: false } as const;

async function askGithub(path: string, env: Env, fetchImpl: typeof fetch): Promise<Response> {
  const headers: Record<string, string> = { accept: "application/vnd.github+json", "user-agent": "openproduct-gateway" };
  if (env.GITHUB_TOKEN) headers.authorization = `Bearer ${env.GITHUB_TOKEN}`;
  return fetchImpl(`${GITHUB}${path}`, { headers, redirect: "manual", signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) });
}

/** The number a renamed or transferred repository's redirect leads to. */
function movedTo(location: string | null): string | null {
  if (location === null) return null;
  try {
    const url = new URL(location, GITHUB);
    const id = url.origin === GITHUB ? /^\/repositories\/([0-9]+)$/.exec(url.pathname)?.[1] : undefined;
    return isGithubNumber(id) ? id : null;
  } catch {
    return null;
  }
}

/** One repository, by name or by number. Null is "no public repository there". */
async function readRepo(path: string, env: Env, fetchImpl: typeof fetch): Promise<Read<RepoFacts | null>> {
  try {
    let res = await askGithub(path, env, fetchImpl);
    if ([301, 302, 307, 308].includes(res.status)) {
      const id = movedTo(res.headers.get("location"));
      if (id === null) return COULD_NOT_CHECK;
      res = await askGithub(`/repositories/${id}`, env, fetchImpl);
    }
    if (res.status === 404) return { ok: true, value: null };
    if (res.status !== 200) return COULD_NOT_CHECK;
    const facts = repoFactsOf(await res.json());
    if (facts === "private") return { ok: true, value: null };
    return facts === null ? COULD_NOT_CHECK : { ok: true, value: facts };
  } catch {
    return COULD_NOT_CHECK;
  }
}

const readRepoNamed = (at: { owner: string; repo: string }, env: Env, fetchImpl: typeof fetch) =>
  readRepo(`/repos/${at.owner}/${at.repo}`, env, fetchImpl);

/**
 * The codes in the proof file. Null is "no such file".
 *
 * NO BRANCH OR COMMIT IS NAMED, so GitHub reads the default branch. That is
 * the proof: a commit somebody pushed to their own fork can be read through
 * the original repository by its hash, and says nothing about who owns it.
 */
async function readCodes(repo: RepoFacts, env: Env, fetchImpl: typeof fetch): Promise<Read<string[] | null>> {
  try {
    // `name` is GitHub's own answer from a moment ago, and shape-checked.
    const res = await askGithub(`/repos/${repo.name}/contents/${REPO_PROOF_FILE}`, env, fetchImpl);
    if (res.status === 404) return { ok: true, value: null };
    if (res.status !== 200) return COULD_NOT_CHECK;
    const file = (await res.json()) as { type?: unknown; size?: unknown; encoding?: unknown; content?: unknown } | null;
    // A folder of that name, or a file too long to be one of these: it is
    // there, and holds no code.
    if (Array.isArray(file) || (typeof file?.size === "number" && file.size > PROOF_FILE_MAX_BYTES)) return { ok: true, value: [] };
    if (file?.type !== "file" || file.encoding !== "base64" || typeof file.content !== "string") return COULD_NOT_CHECK;
    const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, "")), (c) => c.charCodeAt(0));
    return { ok: true, value: repoProofCodesIn(new TextDecoder().decode(bytes)) };
  } catch {
    return COULD_NOT_CHECK;
  }
}

/** Core's answer, or null where it could not be asked. */
async function askCore(
  core: Fetcher,
  subjectId: string,
  method: "GET" | "POST",
  path: string,
  body: unknown,
  requestId: string,
): Promise<Response | null> {
  try {
    const res = await core.fetch(`https://openproduct.internal/internal/openproduct/repo-proofs${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        "x-request-id": requestId,
        "x-actor-subject-id": subjectId,
        "x-actor-subject-type": "user",
      },
      ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
    });
    return res.status >= 500 ? null : res;
  } catch {
    return null;
  }
}

async function proofIn(res: Response): Promise<RepoProofSummary | null> {
  try {
    return ((await res.json()) as { data?: { proof?: RepoProofSummary | null } }).data?.proof ?? null;
  } catch {
    return null;
  }
}

export type RecheckResult =
  | { ok: true; proof: RepoProofSummary }
  /** `unknown`: no such proof. `github`: could not check. `core`: could not be read or written down. */
  | { ok: false; why: "unknown" | "github" | "core" };

/**
 * Is one proof still true? Core writes down the answer either way, and a proof
 * that was lost and is true again stands again.
 *
 * NOTHING CALLS THIS ON A SCHEDULE YET. A schedule must not act on the first
 * loss it sees: GitHub does now and then answer 404 for something that is
 * there. `lost.since` is there for it to wait by.
 */
export async function recheckRepoProof(
  input: { subjectId: string; repoId: string; requestId: string },
  env: Env,
  core: Fetcher,
  fetchImpl: typeof fetch = fetch,
): Promise<RecheckResult> {
  const { subjectId, repoId, requestId } = input;
  const held = await askCore(core, subjectId, "GET", `/${repoId}`, null, requestId);
  if (held?.status === 404) return { ok: false, why: "unknown" };
  const proof = held?.ok ? await proofIn(held) : null;
  if (!proof) return { ok: false, why: "core" };

  const repo = await readRepo(`/repositories/${repoId}`, env, fetchImpl);
  if (!repo.ok || (repo.value !== null && repo.value.repoId !== repoId)) return { ok: false, why: "github" };
  let codes: string[] | null = null;
  if (proof.method === "file" && repo.value !== null) {
    const found = await readCodes(repo.value, env, fetchImpl);
    if (!found.ok) return { ok: false, why: "github" };
    codes = found.value;
  }
  const written = await askCore(core, subjectId, "POST", `/${repoId}/check`, { method: proof.method, repo: repo.value, codes }, requestId);
  const checked = written?.ok ? await proofIn(written) : null;
  return checked ? { ok: true, proof: checked } : { ok: false, why: "core" };
}

const unavailable = (requestId: string): Response => errorResponse("internal_error", "Openproduct service unavailable", 503, requestId);
const couldNotCheck = (requestId: string): Response =>
  errorResponse("bad_gateway", "Could not check the repository on GitHub right now. Nothing has changed. Try again in a while.", 502, requestId);

async function passOn(res: Response | null, requestId: string): Promise<Response> {
  if (!res) return unavailable(requestId);
  const out = new Response(res.body, { status: res.status, headers: { "content-type": "application/json" } });
  // The answer to `code` holds the code, and is shown once.
  out.headers.set("cache-control", "no-store");
  return out;
}

const ACTIONS = ["code", "account", "file"] as const;
type Action = (typeof ACTIONS)[number];

export async function handleRepoProofs(
  request: Request,
  env: Env,
  requestId: string,
  pathname: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (env.REPO_PROOF_ENABLED !== "true") return notFound(requestId, pathname);

  const rest = pathname.slice(REPO_PROOFS_PATH.length);
  const action = ACTIONS.find((a) => rest === `/${a}`);
  const repoId = /^\/([0-9]+)\/check$/.exec(rest)?.[1];
  if (rest !== "" && !action && !isGithubNumber(repoId)) return notFound(requestId, pathname);
  if (request.method !== (rest === "" ? "GET" : "POST")) return methodNotAllowed(requestId);
  if (!env.CORE) return unavailable(requestId);

  const session = await resolveSubject(request, env, fetchImpl, env.CORE);
  if (!session.ok) return errorResponse(session.code, session.message, session.status, requestId);
  // Core refuses these too. Here it is before GitHub is asked anything.
  if (session.subject.subjectType !== "user") return errorResponse("forbidden", "Only a person can prove a repository", 403, requestId);
  const { subjectId } = session.subject;
  const limited =
    (await rateLimitGate("identity", subjectId, env, requestId)) ??
    (rest === "" ? null : await rateLimitGate("repoProof", subjectId, env, requestId));
  if (limited) return limited;

  if (action) return prove(action, request, env, env.CORE, subjectId, requestId, fetchImpl);
  if (repoId === undefined) return passOn(await askCore(env.CORE, subjectId, "GET", "", null, requestId), requestId);

  const result = await recheckRepoProof({ subjectId, repoId, requestId }, env, env.CORE, fetchImpl);
  if (result.ok) return successResponse({ proof: result.proof }, requestId);
  if (result.why === "unknown") return errorResponse("not_found", "No such proof", 404, requestId);
  return result.why === "github" ? couldNotCheck(requestId) : unavailable(requestId);
}

async function prove(
  action: Action,
  request: Request,
  env: Env,
  core: Fetcher,
  subjectId: string,
  requestId: string,
  fetchImpl: typeof fetch,
): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { repoUrl?: unknown } | null;
  const repoUrl = body?.repoUrl;
  const at = typeof repoUrl === "string" && repoUrl.length <= REPO_URL_MAX ? parseGithubRepo(repoUrl) : null;
  if (!at) return errorResponse("bad_request", "Give the repository as https://github.com/owner/name", 400, requestId);

  const repo = await readRepoNamed(at, env, fetchImpl);
  if (!repo.ok) return couldNotCheck(requestId);
  // Private and missing look the same from outside, and are answered the same.
  if (repo.value === null) return successResponse({ outcome: "not_public", proof: null }, requestId);
  if (action !== "file") return passOn(await askCore(core, subjectId, "POST", `/${action}`, { repo: repo.value }, requestId), requestId);

  const codes = await readCodes(repo.value, env, fetchImpl);
  if (!codes.ok) return couldNotCheck(requestId);
  return passOn(await askCore(core, subjectId, "POST", "/file", { repo: repo.value, codes: codes.value }, requestId), requestId);
}
