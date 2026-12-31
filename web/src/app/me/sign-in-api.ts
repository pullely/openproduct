// How the asker can sign in, from the website's side (openproduct on its own,
// step 3). One person's answer, never cached.

import type { SignInWaySummary } from "@openproduct/contracts";

import { publicApiBase } from "../public-api";
import { meHeaders, type MeFetch, type MeResult } from "./me-api";

export async function fetchSignInWays(
  token: string,
  fetchImpl: MeFetch = fetch,
): Promise<MeResult<{ ways: SignInWaySummary[] }>> {
  try {
    const res = await fetchImpl(`${publicApiBase()}/v1/openproduct/me/sign-in`, {
      method: "GET",
      headers: meHeaders(token, false),
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) return { kind: "unauthorized" };
    if (!res.ok) return { kind: "unavailable" };
    const data = ((await res.json()) as { data?: { ways?: SignInWaySummary[] } }).data;
    return Array.isArray(data?.ways) ? { kind: "ok", data: { ways: data.ways } } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
