// openproduct-licence-and-exclusive LX6 — core's half of the reconcile: the
// set the sweep asks about, and the revoke it calls with the platform's
// answer. Only `private` and `missing` are accepted; each listing taken down
// is audited with which of the two it was.

import type { OpenproductRepository } from "@openproduct/db";
import { route } from "@openproduct-worker/router";
import type { Env } from "@openproduct-worker/env";
import type { ProfileHandlerDeps } from "@openproduct-worker/handlers/profiles";
import { orgPublicId } from "@openproduct-worker/ids";

const ENV: Env = { ENVIRONMENT: "test" };
const ORG_A = "aaaaaaaa-0000-4000-8000-00000000000a";
const ORG_B = "bbbbbbbb-0000-4000-8000-00000000000b";

function harness(listed: string[] = [ORG_A, ORG_B]) {
  const revoked: string[] = [];
  const audits: Array<{ orgId: string; profileId: string; actorId: string; type: string; payload: unknown }> = [];
  const repo = {
    async listListedOrgIds() {
      return listed;
    },
    async revokeWorkspaceEligibility(orgUuid: string) {
      revoked.push(orgUuid);
      return [`profile-of-${orgUuid}`];
    },
    async appendAudit(input: { orgId: string; profileId: string; actorId: string; type: string; payload: unknown }) {
      audits.push({ orgId: input.orgId, profileId: input.profileId, actorId: input.actorId, type: input.type, payload: input.payload });
    },
  } as unknown as OpenproductRepository;
  return { deps: { repo } as ProfileHandlerDeps, revoked, audits };
}

function req(method: string, path: string, body?: unknown): Request {
  return new Request(`https://openproduct-worker.internal${path}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe("GET /internal/openproduct/reconcile/orgs", () => {
  it("answers the listed orgs as public ids", async () => {
    const h = harness();
    const res = await route(req("GET", "/internal/openproduct/reconcile/orgs"), ENV, h.deps);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: { orgIds: string[] } }).data.orgIds).toEqual([orgPublicId(ORG_A), orgPublicId(ORG_B)]);
  });
});

describe("POST /internal/openproduct/reconcile/revoke", () => {
  it("revokes each org and audits it with the platform's answer", async () => {
    const h = harness();
    const res = await route(
      req("POST", "/internal/openproduct/reconcile/revoke", {
        orgs: [
          { orgId: orgPublicId(ORG_A), answer: "private" },
          { orgId: orgPublicId(ORG_B), answer: "missing" },
        ],
      }),
      ENV,
      h.deps,
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: { revoked: number } }).data.revoked).toBe(2);
    expect(h.revoked).toEqual([ORG_A, ORG_B]);
    expect(h.audits.map((a) => [a.actorId, a.type, (a.payload as { answer: string }).answer])).toEqual([
      ["platform-reconcile", "openproduct.profile.workspace_narrowed", "private"],
      ["platform-reconcile", "openproduct.profile.workspace_narrowed", "missing"],
    ]);
  });

  it("refuses any answer but private or missing, and revokes nothing", async () => {
    for (const answer of ["public", "unknown", undefined]) {
      const h = harness();
      const res = await route(
        req("POST", "/internal/openproduct/reconcile/revoke", { orgs: [{ orgId: orgPublicId(ORG_A), answer }] }),
        ENV,
        h.deps,
      );
      expect(res.status).toBe(422);
      expect(h.revoked).toEqual([]);
    }
  });

  it("refuses an empty, oversized or malformed batch before revoking anything", async () => {
    const tooMany = Array.from({ length: 101 }, () => ({ orgId: orgPublicId(ORG_A), answer: "private" }));
    for (const orgs of [[], tooMany, [{ orgId: "org_not-a-uuid", answer: "private" }], undefined]) {
      const h = harness();
      const res = await route(req("POST", "/internal/openproduct/reconcile/revoke", { orgs }), ENV, h.deps);
      expect([400, 422]).toContain(res.status);
      expect(h.revoked).toEqual([]);
    }
  });

  it("refuses other methods on both routes", async () => {
    const h = harness();
    expect((await route(req("POST", "/internal/openproduct/reconcile/orgs", {}), ENV, h.deps)).status).toBe(405);
    expect((await route(req("GET", "/internal/openproduct/reconcile/revoke"), ENV, h.deps)).status).toBe(405);
  });
});
