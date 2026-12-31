// Signing in with GitHub or Google (openproduct on its own, step 5).
//
// This worker asks the provider one question, "who is this", and tells core
// the answer as an opaque id. What the provider hands over to ask it with (a
// code, an access token) lives for this one request and is never stored.
//
// WHAT IS ASKED FOR. GitHub: no scope at all, which is public information.
// Google: `openid profile`, the id and a name. `email` is never in the list,
// so Google never sends an address and there is none here to lose (I3).
//
// THE KEY IS THE PROVIDER'S ID, NEVER A NAME OR AN ADDRESS. A GitHub login can
// be renamed and then taken by somebody else; the number beside it cannot.
// Google says the same of `sub`.
//
// A PROVIDER WITH NO CREDENTIALS HERE DOES NOT EXIST. Each needs its client id
// and secret; without both, starting it answers 503 and the website draws no
// button for it.

import {
  PROVIDER_CALLBACK_PATH,
  isPendingWayToken,
  isProviderId,
  isSignInProvider,
  type ProviderOutcome,
  type SignInProvider,
} from "@openproduct/contracts";

import { mintSession } from "./auth.js";
import type { Env } from "./env.js";
import { errorResponse, successResponse } from "./http.js";
import { anonKey, rateLimitGate } from "./ratelimit.js";

const PROVIDERS = {
  github: {
    authorize: "https://github.com/login/oauth/authorize",
    token: "https://github.com/login/oauth/access_token",
    scope: null,
  },
  google: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "openid profile",
  },
} as const satisfies Record<SignInProvider, { authorize: string; token: string; scope: string | null }>;

const GITHUB_USER_URL = "https://api.github.com/user";
const GOOGLE_ISSUERS: readonly string[] = ["https://accounts.google.com", "accounts.google.com"];

/** 43 to 128 unreserved characters (RFC 7636 §4.1). */
const VERIFIER_RE = /^[A-Za-z0-9._~-]{43,128}$/;
const CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;
const STATE_RE = /^[A-Za-z0-9_-]{16,128}$/;
const NAME_MAX = 120;

interface Credentials {
  clientId: string;
  clientSecret: string;
}

export interface ProviderDeps {
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export function providerCredentials(env: Env, provider: SignInProvider): Credentials | null {
  const [id, secret] =
    provider === "github"
      ? [env.GITHUB_SIGN_IN_CLIENT_ID, env.GITHUB_SIGN_IN_CLIENT_SECRET]
      : [env.GOOGLE_SIGN_IN_CLIENT_ID, env.GOOGLE_SIGN_IN_CLIENT_SECRET];
  const clientId = (id ?? "").trim();
  const clientSecret = (secret ?? "").trim();
  return clientId.length > 0 && clientSecret.length > 0 ? { clientId, clientSecret } : null;
}

/** The one address a provider may send people back to: ours, never the caller's. */
function callbackUrl(env: Env): string | null {
  const site = (env.SITE_ORIGIN ?? "").trim().replace(/\/+$/, "");
  return site.length > 0 ? `${site}${PROVIDER_CALLBACK_PATH}` : null;
}

const unavailable = (requestId: string): Response =>
  errorResponse("internal_error", "Signing in this way is not available right now", 503, requestId);

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = (await request.json()) as unknown;
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** POST /auth/provider/start {provider, state, codeChallenge}: where to send the browser. */
export async function handleProviderStart(request: Request, env: Env, requestId: string): Promise<Response> {
  const body = await readBody(request);
  const { provider, state, codeChallenge } = body;
  if (
    !isSignInProvider(provider) ||
    typeof state !== "string" || !STATE_RE.test(state) ||
    typeof codeChallenge !== "string" || !CHALLENGE_RE.test(codeChallenge)
  ) {
    return errorResponse("bad_request", "A provider, a state and a challenge are required", 400, requestId);
  }
  const credentials = providerCredentials(env, provider);
  const redirectUri = callbackUrl(env);
  if (!credentials || !redirectUri) return unavailable(requestId);
  const url = new URL(PROVIDERS[provider].authorize);
  url.searchParams.set("client_id", credentials.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  const scope = PROVIDERS[provider].scope;
  if (scope) url.searchParams.set("scope", scope);
  // Somebody with two accounts at a provider picks one, every time: silently
  // using the last one is how a person ends up in the wrong account here.
  url.searchParams.set("prompt", "select_account");
  return successResponse({ url: url.toString() }, requestId);
}

type Identity = { ok: true; id: string; name: string | null } | { ok: false; why: "refused" | "unavailable" };

const REFUSED: Identity = { ok: false, why: "refused" };
const UNAVAILABLE: Identity = { ok: false, why: "unavailable" };

function nameOf(...candidates: unknown[]): string | null {
  for (const value of candidates) {
    if (typeof value === "string" && value.trim().length > 0) return value.trim().slice(0, NAME_MAX);
  }
  return null;
}

/** Code → who. A 4xx from the provider is about this code; anything else is about the provider. */
async function identify(
  provider: SignInProvider,
  credentials: Credentials,
  input: { code: string; codeVerifier: string; redirectUri: string },
  deps: ProviderDeps,
): Promise<Identity> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  try {
    const res = await fetchImpl(PROVIDERS[provider].token, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
        code: input.code,
        code_verifier: input.codeVerifier,
        redirect_uri: input.redirectUri,
      }).toString(),
    });
    if (res.status >= 500 || res.status === 429) return UNAVAILABLE;
    if (!res.ok) return REFUSED;
    // GitHub answers a spent code with 200 and an `error` field.
    const token = (await res.json()) as { access_token?: unknown; id_token?: unknown };
    return provider === "github"
      ? await githubIdentity(token.access_token, fetchImpl)
      : googleIdentity(token.id_token, credentials.clientId, deps.now?.() ?? Date.now());
  } catch {
    return UNAVAILABLE;
  }
}

async function githubIdentity(accessToken: unknown, fetchImpl: typeof fetch): Promise<Identity> {
  if (typeof accessToken !== "string" || accessToken.length === 0) return REFUSED;
  const res = await fetchImpl(GITHUB_USER_URL, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: "application/vnd.github+json",
      // GitHub refuses a request with no user agent.
      "user-agent": "openproduct",
    },
  });
  if (res.status === 401 || res.status === 403) return REFUSED;
  if (!res.ok) return UNAVAILABLE;
  const user = (await res.json()) as { id?: unknown; login?: unknown; name?: unknown };
  const id = typeof user.id === "number" && Number.isSafeInteger(user.id) ? String(user.id) : null;
  return id !== null && isProviderId(id) ? { ok: true, id, name: nameOf(user.name, user.login) } : UNAVAILABLE;
}

/**
 * The claims in Google's id token. Its signature is not checked, because it
 * did not come through the browser: it is the body of Google's own answer to
 * this worker over TLS, which Google's documentation says is enough. What it
 * was issued FOR is checked: another app's token is not a sign-in here.
 */
function googleIdentity(idToken: unknown, clientId: string, now: number): Identity {
  const payload = typeof idToken === "string" ? idToken.split(".")[1] : undefined;
  if (!payload) return REFUSED;
  const claims = decodeClaims(payload);
  if (
    !claims ||
    !GOOGLE_ISSUERS.includes(String(claims.iss)) ||
    claims.aud !== clientId ||
    typeof claims.exp !== "number" || claims.exp * 1000 <= now ||
    !isProviderId(claims.sub)
  ) {
    return REFUSED;
  }
  return { ok: true, id: claims.sub, name: nameOf(claims.name) };
}

function decodeClaims(payload: string): Record<string, unknown> | null {
  try {
    const binary = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function askCore(core: Fetcher, path: string, body: unknown, requestId: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await core.fetch(`https://openproduct.internal${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-request-id": requestId },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return ((await res.json()) as { data?: Record<string, unknown> }).data ?? null;
  } catch {
    return null;
  }
}

/**
 * POST /auth/provider/complete {provider, code, codeVerifier, connecting}.
 *
 * `connecting` is somebody already signed in who is adding a way in. If the id
 * leads to an account they are told so and handed no session: pressing Connect
 * must never sign a person out of one account and into another.
 */
export async function handleProviderComplete(
  request: Request,
  env: Env,
  core: Fetcher,
  requestId: string,
  deps: ProviderDeps = {},
): Promise<Response> {
  const refusal = await rateLimitGate("authProvider", anonKey(request), env, requestId);
  if (refusal) return refusal;
  const { provider, code, codeVerifier, connecting } = await readBody(request);
  if (
    !isSignInProvider(provider) ||
    typeof code !== "string" || code.length === 0 || code.length > 2048 ||
    typeof codeVerifier !== "string" || !VERIFIER_RE.test(codeVerifier)
  ) {
    return errorResponse("bad_request", "That sign-in could not be read", 400, requestId);
  }
  const credentials = providerCredentials(env, provider);
  const redirectUri = callbackUrl(env);
  if (!credentials || !redirectUri) return unavailable(requestId);

  const who = await identify(provider, credentials, { code, codeVerifier, redirectUri }, deps);
  if (!who.ok) {
    return who.why === "unavailable"
      ? unavailable(requestId)
      : errorResponse("unauthorized", "The provider did not confirm that sign-in", 401, requestId);
  }

  const answer = await askCore(core, "/internal/openproduct/auth/provider/identify", { provider, providerId: who.id }, requestId);
  if (!answer) return unavailable(requestId);
  if (typeof answer.subjectId === "string") {
    if (connecting === true) return successResponse({ outcome: "known" } satisfies ProviderOutcome, requestId);
    const session = await mintSession(core, answer.subjectId, requestId, deps.now);
    if (!session) return unavailable(requestId);
    return successResponse({ outcome: "signed_in", ...session } satisfies ProviderOutcome, requestId);
  }
  if (!isPendingWayToken(answer.pending)) return unavailable(requestId);
  return successResponse({ outcome: "pending", pending: answer.pending, name: who.name } satisfies ProviderOutcome, requestId);
}

/** POST /auth/provider/create {pending}: they have no account, so make one and sign in to it. */
export async function handleProviderCreate(
  request: Request,
  env: Env,
  core: Fetcher,
  requestId: string,
  deps: ProviderDeps = {},
): Promise<Response> {
  const refusal = await rateLimitGate("authProvider", anonKey(request), env, requestId);
  if (refusal) return refusal;
  const { pending } = await readBody(request);
  if (!isPendingWayToken(pending)) return errorResponse("bad_request", "That sign-in could not be read", 400, requestId);
  const answer = await askCore(core, "/internal/openproduct/auth/provider/create", { pending }, requestId);
  if (!answer) return unavailable(requestId);
  // Spent already, or it waited past its fifteen minutes.
  if (typeof answer.subjectId !== "string") return errorResponse("unauthorized", "That sign-in took too long", 401, requestId);
  const session = await mintSession(core, answer.subjectId, requestId, deps.now);
  if (!session) return unavailable(requestId);
  return successResponse({ outcome: "signed_in", ...session } satisfies ProviderOutcome, requestId);
}
