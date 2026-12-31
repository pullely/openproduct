// Accounts and the ways into them (openproduct on its own, steps 3 and 5).
//
//   GET    /me/sign-in              the asker's ways in: names and dates
//   POST   /me/sign-in              add the way in their browser is holding
//   DELETE /me/sign-in/{provider}   take one out, never the last
//   POST   /auth/provider/identify  whose a proven provider id is, or hold it
//   POST   /auth/provider/create    make the account it was held for
//
// The last two carry no actor: nobody is signed in yet, and only the gateway,
// which asked the provider, can call them. Core is told an id and never sees
// the provider, its token or a name.
//
// A provider's id for somebody is never sent out, not even to them.

import {
  PENDING_WAY_PREFIX,
  agentTokenHash,
  isPendingWayToken,
  isProviderId,
  isSignInProvider,
  mintOpaqueToken,
  mintSubjectId,
  pendingWayExpiry,
  signInWaysOf,
  type AddWayOutcome,
} from "@openproduct/contracts";
import type { OpenproductRepository } from "@openproduct/db";

import type { ActorContext } from "../authorize.js";
import type { Env } from "../env.js";
import { errorResponse, successResponse, validationError } from "../http.js";
import { requireUserSubject } from "./me.js";

export interface AccountHandlerDeps {
  repo: Pick<
    OpenproductRepository,
    | "getAccount"
    | "getCredential"
    | "findAccountByProvider"
    | "createAccount"
    | "addSignInWay"
    | "removeSignInWay"
    | "holdPendingWay"
    | "takePendingWay"
  >;
  now?: () => number;
}

const isoNow = (deps: AccountHandlerDeps): string => new Date(deps.now?.() ?? Date.now()).toISOString();

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = (await request.json()) as unknown;
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function handleGetSignInWays(
  _env: Env,
  requestId: string,
  actor: ActorContext,
  deps: AccountHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const [account, credential] = await Promise.all([
    deps.repo.getAccount(actor.subjectId),
    deps.repo.getCredential(actor.subjectId),
  ]);
  return successResponse({ ways: signInWaysOf(account, credential) }, requestId);
}

/** Every outcome is a 200 that says which: none of them is a broken request. */
export async function handleAddSignInWay(
  _env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  deps: AccountHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const body = await readBody(request);
  if (!isPendingWayToken(body?.pending)) return validationError(requestId, { pending: ["A way in to add is required"] });
  const at = isoNow(deps);
  const held = await deps.repo.takePendingWay(await agentTokenHash(body.pending), at);
  if (!held) return successResponse({ outcome: "expired" satisfies AddWayOutcome, provider: null }, requestId);
  const outcome: AddWayOutcome = await deps.repo.addSignInWay({ subjectId: actor.subjectId, ...held, at });
  return successResponse({ outcome, provider: held.provider }, requestId);
}

export async function handleRemoveSignInWay(
  _env: Env,
  requestId: string,
  actor: ActorContext,
  provider: string,
  deps: AccountHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  if (!isSignInProvider(provider)) return errorResponse("not_found", "No such way in", 404, requestId);
  return successResponse({ removed: await deps.repo.removeSignInWay(actor.subjectId, provider) }, requestId);
}

/**
 * Whose this proven id is. When it is nobody's, it is held and the answer is
 * the one-time token: no account is made here, because the person has not yet
 * been asked whether they have one.
 */
export async function handleIdentifyProvider(
  _env: Env,
  request: Request,
  requestId: string,
  deps: AccountHandlerDeps,
): Promise<Response> {
  const body = await readBody(request);
  const provider = body?.provider;
  const providerId = body?.providerId;
  if (!isSignInProvider(provider) || !isProviderId(providerId)) {
    return validationError(requestId, { provider: ["A provider and its id are required"] });
  }
  const subjectId = await deps.repo.findAccountByProvider(provider, providerId);
  if (subjectId !== null) return successResponse({ subjectId, pending: null }, requestId);
  const now = deps.now?.() ?? Date.now();
  const pending = mintOpaqueToken(PENDING_WAY_PREFIX);
  await deps.repo.holdPendingWay({
    tokenHash: await agentTokenHash(pending),
    provider,
    providerId,
    at: new Date(now).toISOString(),
    expiresAt: pendingWayExpiry(now),
  });
  return successResponse({ subjectId: null, pending }, requestId);
}

/**
 * They said they have no account, so this makes one. A null subject is a way
 * in that was spent already or waited too long. If the same way in started
 * leading somewhere meanwhile (a second tab), the answer is that account.
 */
export async function handleCreateAccount(
  _env: Env,
  request: Request,
  requestId: string,
  deps: AccountHandlerDeps,
): Promise<Response> {
  const body = await readBody(request);
  if (!isPendingWayToken(body?.pending)) return validationError(requestId, { pending: ["A way in is required"] });
  const at = isoNow(deps);
  const held = await deps.repo.takePendingWay(await agentTokenHash(body.pending), at);
  if (!held) return successResponse({ subjectId: null }, requestId);
  const subjectId = mintSubjectId();
  if (await deps.repo.createAccount({ subjectId, ...held, at })) return successResponse({ subjectId }, requestId, 201);
  return successResponse({ subjectId: await deps.repo.findAccountByProvider(held.provider, held.providerId) }, requestId);
}
