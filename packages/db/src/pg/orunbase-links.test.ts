// The Orunbase link as its own record (openproduct on its own, step 2).
//
// Three claims. Every write of a grant writes the link in the same statement;
// losing the workspace loses both; and a listing linked by the code that ran
// before 2360 — a grant with no row — is still taken down with its workspace.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { purgeContext } from "../purge.js";

import { ACTOR, ADMIN, NOW, ORG, ORG_OTHER, PROFILE, PROFILE_TWO, PROJECT, PROJECT_TWO, db, repo, seedDraft, seedPublished, sql, usePgEngine } from "./harness.js";

usePgEngine();

const UP = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), "../migrations/2360_openproduct_orunbase_links/up.sql"),
  "utf-8",
);

const GRANT = { doorRef: "tok_door", grantedBy: ADMIN, grantedAt: NOW, workspaceVisibility: "public" } as const;

async function links() {
  const res = await db.query<Record<string, unknown>>(
    `SELECT profile_id, org_id, project_id, door_ref, granted_by, granted_at FROM openproduct.orunbase_links ORDER BY profile_id`,
  );
  return res.rows.map((r) => ({ ...r, granted_at: new Date(r.granted_at as string).toISOString() }));
}

/** What the code before 2360 wrote: the grant on the listing, and nothing else. */
async function grantTheOldWay(profileId: string, grant: unknown = GRANT) {
  await db.query(`UPDATE openproduct.profiles SET link_grant = $2::jsonb WHERE id = $1`, [profileId, JSON.stringify(grant)]);
}

const LINK = { profile_id: PROFILE, org_id: ORG, project_id: PROJECT, door_ref: "tok_door", granted_by: ADMIN, granted_at: NOW };

describe("writing the link", () => {
  it("creates the listing and its link together", async () => {
    const created = await repo.createProfile({
      id: PROFILE, orgId: ORG, projectId: PROJECT, slug: "acme-thing", createdBy: ACTOR, stack: [], linkGrant: GRANT,
    });
    expect(created.linkGrant).toEqual(GRANT);
    expect(await links()).toEqual([LINK]);
  });

  it("writes no link for a listing created without a grant", async () => {
    const created = await seedDraft();
    expect(created.linkGrant).toBeNull();
    expect(await links()).toEqual([]);
  });

  it("links an existing listing, and linking again replaces the row", async () => {
    await seedDraft();
    expect((await repo.setProfileLinkGrant(PROFILE, GRANT))!.linkGrant).toEqual(GRANT);
    expect(await links()).toEqual([LINK]);
    await repo.setProfileLinkGrant(PROFILE, { ...GRANT, doorRef: "tok_new", grantedBy: ACTOR });
    expect(await links()).toEqual([{ ...LINK, door_ref: "tok_new", granted_by: ACTOR }]);
  });

  it("answers null for a listing that does not exist, and writes nothing", async () => {
    expect(await repo.setProfileLinkGrant(PROFILE, GRANT)).toBeNull();
    expect(await links()).toEqual([]);
  });
});

describe("losing the workspace", () => {
  it("removes the link and takes the page down", async () => {
    await seedPublished();
    await repo.setProfileLinkGrant(PROFILE, GRANT);
    expect(await repo.revokeWorkspaceEligibility(ORG)).toEqual([PROFILE]);
    expect(await links()).toEqual([]);
    expect(await repo.getPublicProfile("acme-thing")).toBeNull();
  });

  it("leaves another workspace's link alone", async () => {
    await seedDraft();
    await repo.setProfileLinkGrant(PROFILE, GRANT);
    expect(await repo.revokeWorkspaceEligibility(ORG_OTHER)).toEqual([]);
    expect(await links()).toEqual([LINK]);
  });

  it("still sees a listing linked by the old code, which has a grant and no row", async () => {
    await seedPublished();
    await grantTheOldWay(PROFILE);
    expect(await links()).toEqual([]);
    expect(await repo.listListedOrgIds()).toEqual([ORG]);
    expect(await repo.listProfilesLinkedToProject(ORG, PROJECT)).toEqual([{ id: PROFILE, slug: "acme-thing" }]);
    expect(await repo.revokeWorkspaceEligibility(ORG)).toEqual([PROFILE]);
    expect(await repo.getPublicProfile("acme-thing")).toBeNull();
  });

  it("still sees a link whose grant the old code cleared", async () => {
    await seedPublished();
    await repo.setProfileLinkGrant(PROFILE, GRANT);
    await db.query(`UPDATE openproduct.profiles SET link_grant = NULL`);
    expect(await repo.listListedOrgIds()).toEqual([ORG]);
    expect(await repo.revokeWorkspaceEligibility(ORG)).toEqual([PROFILE]);
    expect(await links()).toEqual([]);
  });
});

describe("the row's life", () => {
  it("names a linked listing once, though both records say so", async () => {
    await seedDraft();
    await repo.setProfileLinkGrant(PROFILE, GRANT);
    expect(await repo.listProfilesLinkedToProject(ORG, PROJECT)).toEqual([{ id: PROFILE, slug: "acme-thing" }]);
    expect(await repo.listListedOrgIds()).toEqual([ORG]);
  });

  it("goes when the workspace is purged", async () => {
    await seedDraft();
    await repo.setProfileLinkGrant(PROFILE, GRANT);
    await purgeContext(sql, "openproduct", ORG);
    expect(await links()).toEqual([]);
  });
});

describe("the backfill", () => {
  it("fills a row for each grant it recognises, once, and skips the rest", async () => {
    await seedDraft();
    await seedDraft(PROFILE_TWO, PROJECT_TWO, "second-thing");
    await grantTheOldWay(PROFILE);
    // A date Postgres would refuse must not stop the migration.
    await grantTheOldWay(PROFILE_TWO, { ...GRANT, grantedAt: "yesterday" });
    await db.exec(UP);
    await db.exec(UP);
    expect(await links()).toEqual([LINK]);
  });

  it("does not overwrite a link that is already there", async () => {
    await seedDraft();
    await repo.setProfileLinkGrant(PROFILE, GRANT);
    await grantTheOldWay(PROFILE, { ...GRANT, doorRef: "tok_stale" });
    await db.exec(UP);
    expect(await links()).toEqual([LINK]);
  });
});
