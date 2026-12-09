// openproduct-licence-and-exclusive LX6 — the reconcile.
//
// The rule under test: ONLY AN ANSWER TAKES ANYTHING DOWN. A signed 2xx that
// says `private` or `missing` revokes; an outage, a refusal, an unreadable
// body or an id the answer does not mention revokes nothing.

import { runReconcile, askWorkspaceVisibility } from "@openproduct-gateway/reconcile";
import { purgeTagsForSweep, TAG_PUBLIC } from "@openproduct-gateway/tags";
import type { Env } from "@openproduct-gateway/env";

const NOW = Date.parse("2026-12-09T12:00:00.000Z");
const now = () => NOW;

interface CoreCall {
  path: string;
  body: unknown;
}

function env(orgIds: string[], opts: { configured?: boolean; revokeStatus?: number } = {}): { env: Env; calls: CoreCall[] } {
  const calls: CoreCall[] = [];
  const e = {
    ENVIRONMENT: "test",
    ...(opts.configured === false ? {} : { LISTING_SEAM_SECRET: "seam-key", PLATFORM_API_URL: "https://api.example/" }),
    CORE: {
      async fetch(url: string, init?: RequestInit) {
        const path = new URL(url).pathname;
        calls.push({ path, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
        if (path.endsWith("/reconcile/orgs")) return Response.json({ data: { orgIds } });
        if (path.endsWith("/reconcile/revoke")) {
          const n = (JSON.parse(String(init!.body)) as { orgs: unknown[] }).orgs.length;
          return Response.json({ data: { revoked: n * 2 } }, { status: opts.revokeStatus ?? 200 });
        }
        return new Response("{}", { status: 404 });
      },
    },
  } as unknown as Env;
  return { env: e, calls };
}

function platform(answer: (ids: string[]) => Response | Promise<Response>): { fetchImpl: typeof fetch; sent: Array<{ url: string; headers: Headers; body: string }> } {
  const sent: Array<{ url: string; headers: Headers; body: string }> = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const body = String(init.body);
    sent.push({ url, headers: new Headers(init.headers), body });
    return answer((JSON.parse(body) as { orgIds: string[] }).orgIds);
  }) as unknown as typeof fetch;
  return { fetchImpl, sent };
}

const answered = (map: Record<string, string>) => () => Response.json({ data: { workspaces: map } });

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

describe("runReconcile", () => {
  it("revokes exactly the orgs the platform says are private or missing", async () => {
    const { env: e, calls } = env(["org_a", "org_b", "org_c", "org_d"]);
    const { fetchImpl } = platform(answered({ org_a: "public", org_b: "private", org_c: "missing" }));
    const outcome = await runReconcile(e, fetchImpl, now);
    expect(outcome).toEqual({ ran: true, asked: 4, answered: 3, revoked: 4, failedBatches: 0 });
    const revoke = calls.find((c) => c.path.endsWith("/reconcile/revoke"));
    // org_d was not in the answer: it is not taken down.
    expect(revoke?.body).toEqual({ orgs: [{ orgId: "org_b", answer: "private" }, { orgId: "org_c", answer: "missing" }] });
  });

  it("revokes nothing when the platform refuses, fails or answers garbage", async () => {
    for (const response of [
      () => new Response("{}", { status: 503 }),
      () => new Response("{}", { status: 401 }),
      () => new Response("not json", { status: 200 }),
      () => Response.json({ data: {} }),
      () => Response.json({ data: { workspaces: { org_b: "gone" } } }),
      () => Promise.reject(new Error("network")),
    ]) {
      const { env: e, calls } = env(["org_b"]);
      const outcome = await runReconcile(e, platform(response).fetchImpl, now);
      expect(calls.filter((c) => c.path.endsWith("/reconcile/revoke"))).toHaveLength(0);
      expect(outcome.ran && outcome.revoked).toBe(0);
    }
  });

  it("does not run, and says why, when the seam is not configured", async () => {
    const { env: e, calls } = env(["org_b"], { configured: false });
    const { fetchImpl, sent } = platform(answered({ org_b: "private" }));
    expect(await runReconcile(e, fetchImpl, now)).toEqual({ ran: false, reason: "seam_unconfigured" });
    expect(sent).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  it("asks in batches of 100 and a failed batch spares only its own orgs", async () => {
    const ids = Array.from({ length: 150 }, (_, i) => `org_${i}`);
    const { env: e, calls } = env(ids);
    let call = 0;
    const { fetchImpl, sent } = platform((asked) => {
      call += 1;
      if (call === 1) return new Response("{}", { status: 503 });
      return Response.json({ data: { workspaces: Object.fromEntries(asked.map((id) => [id, "private"])) } });
    });
    const outcome = await runReconcile(e, fetchImpl, now);
    expect(sent.map((s) => (JSON.parse(s.body) as { orgIds: string[] }).orgIds.length)).toEqual([100, 50]);
    expect(outcome).toMatchObject({ ran: true, asked: 150, answered: 50, failedBatches: 1 });
    const revoked = calls.filter((c) => c.path.endsWith("/reconcile/revoke"));
    expect(revoked).toHaveLength(1);
    expect((revoked[0]!.body as { orgs: unknown[] }).orgs).toHaveLength(50);
  });

  it("counts a refused revoke as a failed batch", async () => {
    const { env: e } = env(["org_b"], { revokeStatus: 503 });
    const outcome = await runReconcile(e, platform(answered({ org_b: "private" })).fetchImpl, now);
    expect(outcome).toMatchObject({ ran: true, revoked: 0, failedBatches: 1 });
  });
});

describe("askWorkspaceVisibility", () => {
  it("signs the body with the listing seam key on the canonical scheme", async () => {
    const { env: e } = env([]);
    const { fetchImpl, sent } = platform(answered({ org_a: "public" }));
    await askWorkspaceVisibility(e, ["org_a"], fetchImpl, now);
    expect(sent[0]!.url).toBe("https://api.example/v1/seam/openproduct/workspace-visibility");
    const ts = sent[0]!.headers.get("x-webhook-timestamp")!;
    expect(ts).toBe(String(NOW / 1000));
    expect(sent[0]!.headers.get("x-webhook-signature")).toBe(`sha256=${await hmac("seam-key", `${ts}.${sent[0]!.body}`)}`);
    expect(sent[0]!.headers.get("authorization")).toBeNull();
  });
});

describe("the cache after a reconcile", () => {
  const quiet = {
    observed: 0, reindexed: false, integritySwept: false, launchesFired: { live: 0, missed: 0 },
    defenceSwept: false, boardsRanked: 0, digest: { queued: 0, sent: 0 }, captures: { looked: 0, captured: 0, failed: 0 },
  };
  it("purges the whole public plane when anything came down, and nothing when not", () => {
    expect(purgeTagsForSweep({ ...quiet, reconciled: 2 })).toContain(TAG_PUBLIC);
    expect(purgeTagsForSweep({ ...quiet, reconciled: 0 })).not.toContain(TAG_PUBLIC);
  });
});
