// A listing with no workspace, at the door: its own address is its maker
// route before anything looks at the path, so it is signed in, bounded and
// uploaded to like any other listing, and never public.

import { OWN_LISTINGS_API } from "@openproduct/contracts";
import type { Env } from "@openproduct-gateway/env";
import { classifyWrite, isAuthenticatedRoute, isPublicRoute, route } from "@openproduct-gateway/router";

const HEX = "9".repeat(32);
const ID = `opp_${HEX}`;
const CORE_PATH = `/internal/openproduct/orgs/org_${HEX}/profiles/${ID}`;
const ADA = "usr_0000000000000000000000000000ada0";
const SESSION = `ops_${"a".repeat(43)}`;

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function door() {
  const core: Array<{ method: string; path: string; subject: string | null }> = [];
  const asked: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    asked.push(String(input));
    return Response.json({ id: 1, name: "kiln", private: false, topics: [] });
  }) as typeof fetch;
  const CORE = {
    fetch: async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/auth/sessions/resolve")) return Response.json({ data: { subjectId: ADA } });
      core.push({ method: init.method ?? "GET", path: url.pathname + url.search, subject: new Headers(init.headers).get("x-actor-subject-id") });
      return Response.json({ data: { profile: { repoUrl: "https://github.com/ada/kiln" } } });
    },
  } as unknown as Fetcher;
  const call = async (method: string, path: string, signedIn = true) => {
    const res = await route(
      new Request(`https://gw.test${path}`, { method, headers: signedIn ? { authorization: `Bearer ${SESSION}` } : {}, ...(method === "GET" || method === "DELETE" ? {} : { body: "{}" }) }),
      { CORE, ENVIRONMENT: "test" } as Env,
    );
    return res;
  };
  return { core, asked, call };
}

describe("a listing by its own address", () => {
  it("reaches core as its maker route, whatever follows the id", async () => {
    const d = door();
    for (const [method, rest] of [["GET", ""], ["PATCH", ""], ["POST", "/publish"], ["DELETE", "/publish"], ["POST", "/review-request"], ["PUT", "/stage"], ["GET", "/crew"], ["GET", "/needs-you"]] as const) {
      const res = await d.call(method, OWN_LISTINGS_API.listing(ID, rest));
      expect([rest, res.status, res.headers.get("cache-control")]).toEqual([rest, 200, "no-store"]);
      expect(d.core.at(-1)).toEqual({ method, path: `${CORE_PATH}${rest}`, subject: ADA });
    }
  });

  it("asks who is there first", async () => {
    const d = door();
    expect((await d.call("GET", OWN_LISTINGS_API.listing(ID), false)).status).toBe(401);
    expect(d.core).toEqual([]);
  });

  it("has its repository read by the gateway, as any listing's is", async () => {
    const d = door();
    await d.call("POST", OWN_LISTINGS_API.listing(ID, "/repo-check"));
    expect(d.asked.some((url) => url.startsWith("https://api.github.com/repos/ada/kiln"))).toBe(true);
    expect(d.core.map((c) => [c.method, c.path])).toEqual([["GET", CORE_PATH], ["PUT", `${CORE_PATH}/repo-observation`]]);
  });

  it("leaves the crew's routes beside it alone", async () => {
    const d = door();
    await d.call("GET", "/v1/openproduct/listings/acme-thing/crew-invites");
    expect(d.core.at(-1)!.path).toBe("/internal/openproduct/listings/acme-thing/crew-invites");
  });
});

describe("making one, and the queue", () => {
  it("are signed in and never public, and making one is bounded as a listing write", () => {
    for (const path of [OWN_LISTINGS_API.mine, OWN_LISTINGS_API.toReview]) {
      expect([path, isAuthenticatedRoute(path), isPublicRoute(path)]).toEqual([path, true, false]);
    }
    expect(classifyWrite(OWN_LISTINGS_API.mine, "POST")).toEqual({ action: "listing-write", target: null });
    expect(classifyWrite(OWN_LISTINGS_API.mine, "GET")).toBeNull();
  });
});
