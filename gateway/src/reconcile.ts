// The reconcile (openproduct-licence-and-exclusive LX6).
//
// A workspace that goes private on Orunbase tells this side once, with the
// `workspace.visibility_narrowed` event. The platform now keeps that event
// until it is delivered (its seam outbox), and this is the second half of the
// guarantee: on every materialisation tick the sweep asks the platform
// whether each org this side lists is still public, and takes down the ones
// that are not.
//
// ─── ONLY AN ANSWER TAKES ANYTHING DOWN ──────────────────────────────────
//
// AN OUTAGE IS NOT AN OBSERVATION (the sweep's founding rule). No seam key,
// no platform URL, a platform that did not answer, a body that does not
// parse, an id the answer does not mention: every one of those revokes
// NOTHING for the orgs it covers. The only inputs that reach core's revoke
// are an explicit `private` or `missing` from a signed, 2xx answer.
//
// ─── SIGNED WITH THE LISTING SEAM'S KEY ──────────────────────────────────
//
// The answer is a listing fact, the same authority LISTING_SEAM_SECRET
// already carries in both directions; the address seam's key (AC2b) is not
// touched. The scheme is restated, as `seam.ts` and `auth-seam.ts` restate
// it, so the repo cut never becomes a negotiation.

import { SEAM_WORKSPACE_VISIBILITY_MAX_IDS, SEAM_WORKSPACE_VISIBILITY_PATH } from "@openproduct/contracts";

import type { Env } from "./env.js";

const SIGNATURE_PREFIX = "sha256=";

export type VisibilityAnswer = "public" | "private" | "missing";

export type ReconcileOutcome =
  | { ran: false; reason: string }
  | { ran: true; asked: number; answered: number; revoked: number; failedBatches: number };

async function hmacHex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Ask the platform about one batch. Null for every failure: the caller then
 * revokes nothing for this batch.
 */
export async function askWorkspaceVisibility(
  env: Env,
  orgIds: string[],
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<Map<string, VisibilityAnswer> | null> {
  const secret = (env.LISTING_SEAM_SECRET ?? "").trim();
  const base = (env.PLATFORM_API_URL ?? "").trim().replace(/\/+$/, "");
  if (!secret || !base || orgIds.length === 0 || orgIds.length > SEAM_WORKSPACE_VISIBILITY_MAX_IDS) return null;

  const body = JSON.stringify({ orgIds });
  const timestamp = String(Math.floor(now() / 1000));
  const signature = `${SIGNATURE_PREFIX}${await hmacHex(secret, `${timestamp}.${body}`)}`;
  let res: Response;
  try {
    res = await fetchImpl(`${base}${SEAM_WORKSPACE_VISIBILITY_PATH}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-webhook-signature": signature,
        "x-webhook-timestamp": timestamp,
        "x-webhook-id": crypto.randomUUID(),
      },
      body,
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  try {
    const parsed = (await res.json()) as { data?: { workspaces?: Record<string, unknown> } };
    const workspaces = parsed?.data?.workspaces;
    if (!workspaces || typeof workspaces !== "object") return null;
    const answers = new Map<string, VisibilityAnswer>();
    // Only ids we asked about, and only the three known words. Anything else
    // in the body is ignored, never acted on.
    for (const id of orgIds) {
      const answer = workspaces[id];
      if (answer === "public" || answer === "private" || answer === "missing") answers.set(id, answer);
    }
    return answers;
  } catch {
    return null;
  }
}

/**
 * One reconcile pass: list the orgs core holds listings for, ask the platform
 * in batches, and hand core the ones that answered `private` or `missing`.
 */
export async function runReconcile(
  env: Env,
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<ReconcileOutcome> {
  if (!env.CORE) return { ran: false, reason: "no_core" };
  if (!(env.LISTING_SEAM_SECRET ?? "").trim() || !(env.PLATFORM_API_URL ?? "").trim()) {
    return { ran: false, reason: "seam_unconfigured" };
  }
  const base = "https://openproduct.internal";
  const listRes = await env.CORE.fetch(`${base}/internal/openproduct/reconcile/orgs`, {
    method: "GET",
    headers: { accept: "application/json" },
  });
  if (!listRes.ok) return { ran: false, reason: `orgs_http_${listRes.status}` };
  let orgIds: string[];
  try {
    const parsed = (await listRes.json()) as { data?: { orgIds?: unknown } };
    const raw = parsed.data?.orgIds;
    orgIds = Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return { ran: false, reason: "orgs_unreadable" };
  }

  const outcome = { ran: true as const, asked: orgIds.length, answered: 0, revoked: 0, failedBatches: 0 };
  for (let i = 0; i < orgIds.length; i += SEAM_WORKSPACE_VISIBILITY_MAX_IDS) {
    const batch = orgIds.slice(i, i + SEAM_WORKSPACE_VISIBILITY_MAX_IDS);
    const answers = await askWorkspaceVisibility(env, batch, fetchImpl, now);
    if (!answers) {
      outcome.failedBatches += 1;
      continue;
    }
    outcome.answered += answers.size;
    const down = [...answers].filter(([, a]) => a !== "public").map(([orgId, answer]) => ({ orgId, answer }));
    if (down.length === 0) continue;
    const revokeRes = await env.CORE.fetch(`${base}/internal/openproduct/reconcile/revoke`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ orgs: down }),
    });
    if (!revokeRes.ok) {
      outcome.failedBatches += 1;
      continue;
    }
    try {
      const parsed = (await revokeRes.json()) as { data?: { revoked?: unknown } };
      if (typeof parsed.data?.revoked === "number") outcome.revoked += parsed.data.revoked;
    } catch {
      // The revoke happened; only the count is unreadable.
    }
  }
  return outcome;
}
