// Tip links (TP1) — written by the person (PUT /me) and by a crew (the
// profile PATCH), judged by the contract's one parser. What is pinned here is
// the write boundary: a good list is stored with each platform read from its
// address, a bad one is refused with the parser's sentence and stores nothing,
// and an omitted field leaves what was there.

import type { MeHandlerDeps } from "@openproduct-worker/handlers/me";
import { handleUpsertMe } from "@openproduct-worker/handlers/me";
import type { Env } from "@openproduct-worker/env";

const ME = "usr_0000000000000000000000000000ada0";
const ENV = { ENVIRONMENT: "test" } as Env;
const ACTOR = { subjectId: ME, subjectType: "user" };

function harness() {
  const writes: Array<Record<string, unknown>> = [];
  const repo = {
    async upsertContributor(input: Record<string, unknown>) {
      writes.push(input);
      return {
        subjectId: ME,
        displayName: null,
        bio: null,
        profilePublic: false,
        openToProject: false,
        githubUrl: null,
        siteUrl: null,
        tipLinks: (input.tipLinks as unknown[]) ?? [],
        publishedAt: null,
        createdAt: "2026-12-03T00:00:00.000Z",
        updatedAt: "2026-12-03T00:00:00.000Z",
      };
    },
    async getActiveHandleForSubject() {
      return null;
    },
    async listProfilesMaintainedBy() {
      return [];
    },
  };
  return { writes, deps: { repo } as unknown as MeHandlerDeps };
}

function put(body: unknown): Request {
  return new Request("https://openproduct.internal/internal/openproduct/me", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("TP1 — a person's tip links, at the write", () => {
  it("stores each link with the platform its address is on", async () => {
    const h = harness();
    const res = await handleUpsertMe(ENV, put({ tipLinks: ["https://patreon.com/ada", "https://shop.example/tip"] }), "req_tp1", ACTOR, h.deps);
    expect(res.status).toBe(200);
    expect(h.writes[0]!.tipLinks).toEqual([
      { platform: "patreon", url: "https://patreon.com/ada" },
      { platform: "other", url: "https://shop.example/tip" },
    ]);
    const body = (await res.json()) as { data: { contributor: { tipLinks: unknown } } };
    expect(body.data.contributor.tipLinks).toEqual(h.writes[0]!.tipLinks);
  });

  it("refuses a bad list with the parser's sentence, and writes nothing", async () => {
    const h = harness();
    const res = await handleUpsertMe(ENV, put({ tipLinks: ["http://ko-fi.com/ada"] }), "req_tp1", ACTOR, h.deps);
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("Tip link 1 must start with https://");
    expect(h.writes).toEqual([]);
  });

  it("leaves them alone when omitted, and clears them with an empty list", async () => {
    const h = harness();
    await handleUpsertMe(ENV, put({ bio: "hello" }), "req_tp1", ACTOR, h.deps);
    expect(h.writes[0]).not.toHaveProperty("tipLinks");
    await handleUpsertMe(ENV, put({ tipLinks: [] }), "req_tp1", ACTOR, h.deps);
    expect(h.writes[1]!.tipLinks).toEqual([]);
  });
});
