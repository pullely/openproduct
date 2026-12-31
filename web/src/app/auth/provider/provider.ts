// Continue with GitHub, Continue with Google: the website's half, kept pure
// for tests (openproduct on its own, step 5).
//
// The browser goes to the provider and comes back with a code. Everything that
// needs a secret happens at the gateway; what happens here is remembering, in
// two short-lived HttpOnly cookies, which sign-in this is and which way in is
// waiting for an answer.

import {
  PROVIDER_COMPLETE_PATH,
  PROVIDER_CREATE_PATH,
  PROVIDER_START_PATH,
  SIGN_IN_PROVIDERS,
  isPendingWayToken,
  isSignInProvider,
  type ProviderOutcome,
  type SignInProvider,
} from "@openproduct/contracts";

import { openproductApiBase } from "@/lib/platform";

import { sanitizeReturnTo } from "../auth";

/** The round trip in progress: which provider, the state and the PKCE verifier. */
export const HANDSHAKE_COOKIE = "op_way_handshake";
/** A proven way in, waiting for the person to say which account it is for. */
export const PENDING_WAY_COOKIE = "op_pending_way";
/** As long as the gateway holds it. */
export const PENDING_WAY_MAX_AGE_SECONDS = 15 * 60;

/** "Have you been here before?" and "Add it to this account?" */
export const NEW_HERE_PATH = "/signin/new";
export const ADD_WAY_PATH = "/signin/add";

/**
 * Which buttons this build draws, from `NEXT_PUBLIC_SIGN_IN_PROVIDERS` (a
 * comma-separated list). Unset draws none, which is right until openproduct is
 * registered with a provider: a button that answers 503 is not a way in.
 */
export function enabledProviders(raw: string | undefined = process.env.NEXT_PUBLIC_SIGN_IN_PROVIDERS): SignInProvider[] {
  const named = new Set((raw ?? "").split(",").map((s) => s.trim()));
  return SIGN_IN_PROVIDERS.filter((provider) => named.has(provider));
}

export interface Handshake {
  provider: SignInProvider;
  state: string;
  verifier: string;
  /** Somebody signed in, adding a way in from their settings. */
  connecting: boolean;
  returnTo: string | null;
}

export interface PendingWay {
  provider: SignInProvider;
  pending: string;
  /** What the provider calls them: shown while they decide, stored nowhere else. */
  name: string | null;
  returnTo: string | null;
}

function encode(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decode(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw || raw.length > 4096) return null;
  try {
    const binary = atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
    const value = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))) as unknown;
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const returnOf = (value: unknown): string | null => sanitizeReturnTo(typeof value === "string" ? value : null);

export const encodeHandshake = (handshake: Handshake): string => encode(handshake);

export function decodeHandshake(raw: string | null | undefined): Handshake | null {
  const v = decode(raw);
  if (!v || !isSignInProvider(v.provider) || typeof v.state !== "string" || typeof v.verifier !== "string") return null;
  return {
    provider: v.provider,
    state: v.state,
    verifier: v.verifier,
    connecting: v.connecting === true,
    returnTo: returnOf(v.returnTo),
  };
}

export const encodePendingWay = (way: PendingWay): string => encode(way);

export function decodePendingWay(raw: string | null | undefined): PendingWay | null {
  const v = decode(raw);
  if (!v || !isSignInProvider(v.provider) || !isPendingWayToken(v.pending)) return null;
  return {
    provider: v.provider,
    pending: v.pending,
    name: typeof v.name === "string" && v.name.length > 0 ? v.name.slice(0, 120) : null,
    returnTo: returnOf(v.returnTo),
  };
}

/** The settings page, saying what a connect came to. */
export function settingsAfter(outcome: string, provider: SignInProvider): string {
  return `/me/settings?sign_in=${outcome}&provider=${provider}#account`;
}

export type GatewayAnswer<T> = { ok: true; data: T } | { ok: false; why: "refused" | "unavailable" };

/** One POST to the gateway. A 4xx is about this sign-in; anything else is about the service. */
async function ask<T>(path: string, body: unknown, fetchImpl: typeof fetch): Promise<GatewayAnswer<T>> {
  try {
    const res = await fetchImpl(`${openproductApiBase()}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (res.status === 400 || res.status === 401) return { ok: false, why: "refused" };
    if (!res.ok) return { ok: false, why: "unavailable" };
    const data = ((await res.json()) as { data?: T }).data;
    return data ? { ok: true, data } : { ok: false, why: "unavailable" };
  } catch {
    return { ok: false, why: "unavailable" };
  }
}

export const askStart = (
  input: { provider: SignInProvider; state: string; codeChallenge: string },
  fetchImpl: typeof fetch = fetch,
): Promise<GatewayAnswer<{ url: string }>> => ask(PROVIDER_START_PATH, input, fetchImpl);

export const askComplete = (
  input: { provider: SignInProvider; code: string; codeVerifier: string; connecting: boolean },
  fetchImpl: typeof fetch = fetch,
): Promise<GatewayAnswer<ProviderOutcome>> => ask(PROVIDER_COMPLETE_PATH, input, fetchImpl);

export const askCreate = (
  input: { pending: string },
  fetchImpl: typeof fetch = fetch,
): Promise<GatewayAnswer<ProviderOutcome>> => ask(PROVIDER_CREATE_PATH, input, fetchImpl);
