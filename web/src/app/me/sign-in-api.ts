// The asker's own ways in, from the website's side (openproduct on its own,
// steps 3 and 5). One person's answers, never cached.

import { ME_SIGN_IN_PATH, type AddWayOutcome, type SignInProvider, type SignInWaySummary } from "@openproduct/contracts";

import { publicApiBase } from "../public-api";
import { meHeaders, type MeFetch, type MeResult } from "./me-api";

async function ask<T>(
  token: string,
  method: string,
  path: string,
  body: unknown,
  valid: (data: Partial<T>) => boolean,
  fetchImpl: MeFetch,
): Promise<MeResult<T>> {
  try {
    const res = await fetchImpl(`${publicApiBase()}${path}`, {
      method,
      headers: meHeaders(token, body !== undefined),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) return { kind: "unauthorized" };
    if (!res.ok) return { kind: "unavailable" };
    const data = ((await res.json()) as { data?: Partial<T> }).data;
    return data && valid(data) ? { kind: "ok", data: data as T } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export function fetchSignInWays(token: string, fetchImpl: MeFetch = fetch): Promise<MeResult<{ ways: SignInWaySummary[] }>> {
  return ask(token, "GET", ME_SIGN_IN_PATH, undefined, (d) => Array.isArray(d.ways), fetchImpl);
}

export function addSignInWay(
  token: string,
  pending: string,
  fetchImpl: MeFetch = fetch,
): Promise<MeResult<{ outcome: AddWayOutcome }>> {
  return ask(token, "POST", ME_SIGN_IN_PATH, { pending }, (d) => typeof d.outcome === "string", fetchImpl);
}

export function removeSignInWay(
  token: string,
  provider: SignInProvider,
  fetchImpl: MeFetch = fetch,
): Promise<MeResult<{ removed: boolean }>> {
  return ask(token, "DELETE", `${ME_SIGN_IN_PATH}/${provider}`, undefined, (d) => typeof d.removed === "boolean", fetchImpl);
}
