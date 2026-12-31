// Whose a GitHub repository is, at the layer that remembers it.
//
//   GET  /repo-proofs               what the asker has proven
//   GET  /repo-proofs/{repo}        one of them
//   POST /repo-proofs/code          a code for the asker to put in a file
//   POST /repo-proofs/account       proven if their own GitHub account owns it
//   POST /repo-proofs/file          proven if their code was in the file
//   POST /repo-proofs/{repo}/check  whether a proof is still true
//
// THE POSTS SAY WHAT THE GATEWAY READ ON GITHUB, so only the gateway may send
// them. No public path maps to any of these (`internalPath`), and the gateway
// writes the body itself: nothing in it is the caller's word.
//
// The gateway could not check: it sends nothing, and nothing here changes.

import {
  REPO_PROOF_CODES_MAX,
  REPO_PROOF_CODE_PREFIX,
  REPO_PROOF_FILE,
  accountProofOutcome,
  agentTokenHash,
  isRepoFacts,
  mintOpaqueToken,
  repoProofCodeExpiry,
  repoProofLoss,
  type RepoProofOutcome,
  type RepoProofSummary,
} from "@openproduct/contracts";
import type { OpenproductRepository, RepoProofRecord } from "@openproduct/db";

import type { ActorContext } from "../authorize.js";
import type { Env } from "../env.js";
import { errorResponse, successResponse, validationError } from "../http.js";
import { requireUserSubject } from "./me.js";

export interface RepoProofHandlerDeps {
  repo: Pick<
    OpenproductRepository,
    | "getAccountGithubId"
    | "holdRepoProofCode"
    | "hasRepoProofCode"
    | "proveRepoByCode"
    | "proveRepoByAccount"
    | "getRepoProof"
    | "listRepoProofs"
    | "recordRepoProofCheck"
  >;
  now?: () => number;
}

const nowOf = (deps: RepoProofHandlerDeps): number => deps.now?.() ?? Date.now();
const isoNow = (deps: RepoProofHandlerDeps): string => new Date(nowOf(deps)).toISOString();

/** Without the owner's id or the hash: neither is any use to the person. */
function summaryOf(proof: RepoProofRecord): RepoProofSummary {
  return {
    repoId: proof.repoId,
    name: proof.name,
    isFork: proof.isFork,
    method: proof.method,
    provenAt: proof.provenAt,
    checkedAt: proof.checkedAt,
    lost: proof.lostReason !== null && proof.lostAt !== null ? { reason: proof.lostReason, since: proof.lostAt } : null,
  };
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = (await request.json()) as unknown;
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The codes found in the file, hashed. Undefined where the body does not say. */
async function codeHashesOf(codes: unknown): Promise<string[] | undefined> {
  if (!Array.isArray(codes) || codes.length > REPO_PROOF_CODES_MAX || !codes.every((c) => typeof c === "string")) return undefined;
  return Promise.all((codes as string[]).map(agentTokenHash));
}

const badFacts = (requestId: string): Response => validationError(requestId, { repo: ["What GitHub said about the repository is required"] });

const answer = (outcome: RepoProofOutcome, proof: RepoProofRecord | null, requestId: string): Response =>
  successResponse({ outcome, proof: proof ? summaryOf(proof) : null }, requestId);

export async function handleListRepoProofs(_env: Env, requestId: string, actor: ActorContext, deps: RepoProofHandlerDeps): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  return successResponse({ proofs: (await deps.repo.listRepoProofs(actor.subjectId)).map(summaryOf) }, requestId);
}

export async function handleGetRepoProof(
  _env: Env,
  requestId: string,
  actor: ActorContext,
  repoId: string,
  deps: RepoProofHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const proof = await deps.repo.getRepoProof(actor.subjectId, repoId);
  if (!proof) return errorResponse("not_found", "No such proof", 404, requestId);
  return successResponse({ proof: summaryOf(proof) }, requestId);
}

/** The one time the code is ever shown. Asking again makes a new one, and the last stops working. */
export async function handleAskRepoProofCode(
  _env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  deps: RepoProofHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const { repo } = await readBody(request);
  if (!isRepoFacts(repo)) return badFacts(requestId);
  const now = nowOf(deps);
  const code = mintOpaqueToken(REPO_PROOF_CODE_PREFIX);
  const expiresAt = repoProofCodeExpiry(now);
  await deps.repo.holdRepoProofCode({
    subjectId: actor.subjectId,
    repoId: repo.repoId,
    ownerId: repo.ownerId,
    codeHash: await agentTokenHash(code),
    at: new Date(now).toISOString(),
    expiresAt,
  });
  return successResponse({ repoId: repo.repoId, name: repo.name, file: REPO_PROOF_FILE, code, expiresAt }, requestId, 201);
}

/** Every outcome is a 200 that says which: none of them is a broken request. */
export async function handleProveRepoByAccount(
  _env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  deps: RepoProofHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const { repo } = await readBody(request);
  if (!isRepoFacts(repo)) return badFacts(requestId);
  const outcome = accountProofOutcome(repo, await deps.repo.getAccountGithubId(actor.subjectId));
  if (outcome !== "proven") return answer(outcome, null, requestId);
  return answer("proven", await deps.repo.proveRepoByAccount({ subjectId: actor.subjectId, repo, at: isoNow(deps) }), requestId);
}

/** `codes` is what was in the file, and null where there is no file. */
export async function handleProveRepoByFile(
  _env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  deps: RepoProofHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const { repo, codes } = await readBody(request);
  if (!isRepoFacts(repo)) return badFacts(requestId);
  const codeHashes = codes === null ? [] : await codeHashesOf(codes);
  if (!codeHashes) return validationError(requestId, { codes: ["The codes in the file are required"] });

  const { subjectId } = actor;
  const at = isoNow(deps);
  const proven = await deps.repo.proveRepoByCode({ subjectId, repo, codeHashes, at });
  if (proven) return answer("proven", proven, requestId);

  // The same code pressed twice: it is spent, and it proved this already.
  const standing = await deps.repo.getRepoProof(subjectId, repo.repoId);
  if (standing?.method === "file" && repoProofLoss(standing, { repo, codeHashes, githubId: null }) === null) {
    const checked = await deps.repo.recordRepoProofCheck({ subjectId, proof: standing, at, loss: null, repo });
    if (checked) return answer("proven", checked, requestId);
  }
  if (!(await deps.repo.hasRepoProofCode({ subjectId, repoId: repo.repoId, ownerId: repo.ownerId, at }))) {
    return answer("no_code", null, requestId);
  }
  return answer(codes === null ? "file_missing" : "code_missing", null, requestId);
}

/**
 * Is it still true? `method` is the way the gateway checked. Where the proof
 * was made again some other way meanwhile, what it saw is about the old one,
 * so the answer is a 409 and nothing is written.
 *
 * `repo: null` ends a proof, so it has to be said: a body without it is refused.
 */
export async function handleCheckRepoProof(
  _env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  repoId: string,
  deps: RepoProofHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const { method, repo, codes } = await readBody(request);
  if (repo !== null && (!isRepoFacts(repo) || repo.repoId !== repoId)) return badFacts(requestId);
  const codeHashes = codes === null ? [] : await codeHashesOf(codes);
  if (!codeHashes) return validationError(requestId, { codes: ["The codes in the file are required"] });

  const { subjectId } = actor;
  const proof = await deps.repo.getRepoProof(subjectId, repoId);
  if (!proof) return errorResponse("not_found", "No such proof", 404, requestId);
  const stale = (): Response => errorResponse("conflict", "This proof changed while it was being checked", 409, requestId);
  if (method !== proof.method) return stale();

  const githubId = proof.method === "account" ? await deps.repo.getAccountGithubId(subjectId) : null;
  const loss = repoProofLoss(proof, { repo, codeHashes, githubId });
  const at = isoNow(deps);
  const checked = await deps.repo.recordRepoProofCheck(
    loss === null && repo !== null ? { subjectId, proof, at, loss: null, repo } : { subjectId, proof, at, loss: loss ?? "not_public", repo: null },
  );
  return checked ? successResponse({ proof: summaryOf(checked) }, requestId) : stale();
}
