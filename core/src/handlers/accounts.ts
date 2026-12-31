// The ways into the asker's own account (openproduct on its own, step 3).
//
// GET /internal/openproduct/me/sign-in: how this person can sign in, for
// their settings page. Names and dates only: a provider's id for somebody is
// never sent out, not even to them.

import { signInWaysOf } from "@openproduct/contracts";
import type { OpenproductRepository } from "@openproduct/db";

import type { ActorContext } from "../authorize.js";
import type { Env } from "../env.js";
import { successResponse } from "../http.js";
import { requireUserSubject } from "./me.js";

export interface AccountHandlerDeps {
  repo: Pick<OpenproductRepository, "getAccount" | "getCredential">;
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
