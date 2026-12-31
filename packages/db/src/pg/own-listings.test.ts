// A listing with no workspace (2400), against a live engine.
//
// What a workspace can do to a listing is keyed by the workspace's id, so most
// of this is about what must NOT happen: the check every ten minutes, a
// workspace that goes private and the purge all pass such a listing by.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { asUuid } from "../ids.js";
import { purgeContext } from "../purge.js";

import { ACTOR, ADMIN, NOW, ORG, PROFILE, PROFILE_TWO, PROJECT, PROJECT_TWO, REVIEWED_PUBLISH, db, repo, seedDraft, seedPublished, sql, usePgEngine } from "./harness.js";

usePgEngine();

const UP = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), "../migrations/2400_openproduct_own_listings/up.sql"),
  "utf-8",
);

const OWN = asUuid("99999999-9999-4999-8999-999999999991");
const OWN_TWO = asUuid("99999999-9999-4999-8999-999999999992");
const ADA = "usr_0000000000000000000000000000ada0";
const BOB = "usr_0000000000000000000000000000bob0";
const LATER = "2026-08-18T12:00:00.000Z";
const REPO = { repoId: "123456", name: "ada/kiln", ownerId: "42", isFork: false };
const GRANT = { doorRef: "tok_door", grantedBy: ADMIN, grantedAt: NOW, workspaceVisibility: "public" } as const;
/** Every way past the review that a caller could ask for. */
const UNREVIEWED = { allowWithoutReview: true, indexable: true } as const;

const prove = (subjectId = ADA, repo_ = REPO) =>
  repo.proveRepoByAccount({ subjectId, repo: { ...repo_, ownerIsPerson: true } as never, at: NOW });
const seedOwn = (id = OWN, slug = "kiln", createdBy = ADA, githubRepoId: string | null = REPO.repoId) =>
  repo.createProfile({
    id, orgId: id, projectId: id, slug, createdBy, githubRepoId,
    pitchBody: "A kiln.", pitchDigest: "sha256:abc", repoUrl: "https://github.com/ada/kiln", stack: [],
  });
const publish = (id = OWN, options = REVIEWED_PUBLISH as { allowWithoutReview: boolean; indexable: boolean }) =>
  repo.publishProfile(id, id, NOW, ADA, options);
async function seedOwnPublished() {
  await prove();
  await seedOwn();
  await repo.reviewProfile(OWN, ADMIN, NOW);
  return publish();
}
const audited = (id: typeof OWN, orgId: typeof OWN, profileId: typeof OWN | null) =>
  repo.appendAudit({ id, orgId, profileId, actorType: "user", actorId: ADA, type: "x", description: "x", requestId: "r", occurredAt: NOW });
async function count(table: string): Promise<number> {
  const res = await db.query<{ n: string | number }>(`SELECT count(*) AS n FROM openproduct.${table}`);
  return Number(res.rows[0]!.n);
}

describe("the row", () => {
  it("holds its own id where a workspace's would be, and its maker is its first Lead", async () => {
    const made = await seedOwn();
    expect(made).toMatchObject({ id: OWN, orgId: OWN, projectId: OWN, githubRepoId: "123456", linkGrant: null, reviewAskedAt: null });
    expect(await repo.getListingRole(OWN, ADA)).toBe("lead");
    expect(await count("orunbase_links")).toBe(0);
    // The pair every maker route looks a listing up by.
    expect((await repo.getProfileForOrg(OWN, OWN))?.slug).toBe("kiln");
    expect(await repo.getProfileForOrg(ORG, OWN)).toBeNull();
  });

  it("cannot be half in a workspace, or hold a workspace's grant", async () => {
    await expect(repo.createProfile({ id: OWN, orgId: OWN, projectId: PROJECT, slug: "a", createdBy: ADA })).rejects.toThrow(/profiles_no_workspace_check/);
    await expect(repo.createProfile({ id: OWN, orgId: ORG, projectId: OWN, slug: "a", createdBy: ADA })).rejects.toThrow(/profiles_no_workspace_check/);
    await seedOwn();
    await expect(repo.setProfileLinkGrant(OWN, GRANT)).rejects.toThrow(/profiles_no_workspace_check/);
    expect(await count("orunbase_links")).toBe(0);
  });

  it("keeps the repository's number to a listing with no workspace", async () => {
    await expect(
      repo.createProfile({ id: PROFILE, orgId: ORG, projectId: PROJECT, slug: "a", createdBy: ADA, githubRepoId: "1" }),
    ).rejects.toThrow(/profiles_github_repo_check/);
    await expect(seedOwn(OWN, "kiln", ADA, "ada/kiln")).rejects.toThrow(/profiles_github_repo_check/);
  });

  it("runs again over the rows that are there, and the old code can still write one", async () => {
    await seedPublished();
    await repo.setProfileLinkGrant(PROFILE, GRANT);
    await seedOwnPublished();
    await db.exec(UP);
    await db.exec(UP);
    // What the code before 2400 writes: neither new column.
    await db.query(
      `INSERT INTO openproduct.profiles (id, org_id, project_id, slug, created_by) VALUES ($1, $2, $3, 'old-code', $4)`,
      [PROFILE_TWO, ORG, PROJECT_TWO, ACTOR],
    );
    expect((await repo.getProfileForOrg(ORG, PROFILE_TWO))?.githubRepoId).toBeNull();
    expect(await count("profiles")).toBe(3);
  });
});

describe("what a workspace does passes it by", () => {
  it("is never asked about by the reconcile", async () => {
    await seedOwnPublished();
    expect(await repo.listListedOrgIds()).toEqual([]);
    await seedPublished();
    await repo.setProfileLinkGrant(PROFILE, GRANT);
    expect(await repo.listListedOrgIds()).toEqual([ORG]);
  });

  it("stays up when a workspace goes private, even one said to have its own id", async () => {
    await seedOwnPublished();
    await seedPublished();
    await repo.setProfileLinkGrant(PROFILE, GRANT);
    expect(await repo.revokeWorkspaceEligibility(ORG)).toEqual([PROFILE]);
    expect(await repo.revokeWorkspaceEligibility(OWN)).toEqual([]);
    expect((await repo.getPublicProfile("kiln"))?.slug).toBe("kiln");
    expect(await repo.listProfilesLinkedToProject(OWN, OWN)).toEqual([]);
  });

  it("is not purged with any workspace, and neither is its trail", async () => {
    await seedOwnPublished();
    await seedPublished();
    await audited(asUuid("aaaaaaaa-0000-4000-8000-000000000001"), OWN, OWN);
    await audited(asUuid("aaaaaaaa-0000-4000-8000-000000000002"), ORG, PROFILE);
    await audited(asUuid("aaaaaaaa-0000-4000-8000-000000000003"), ORG, null);

    const other = await purgeContext(sql, "openproduct", ORG);
    expect(other).toMatchObject({ rowsDeleted: 3, done: true });
    const own = await purgeContext(sql, "openproduct", OWN);
    expect(own).toMatchObject({ rowsDeleted: 0, done: true });
    expect((await repo.getPublicProfile("kiln"))?.slug).toBe("kiln");
    expect(await count("audit_log")).toBe(1);
  });
});

describe("publishing one", () => {
  it("waits for a review whatever the caller says", async () => {
    await prove();
    await seedOwn();
    expect(await publish(OWN, UNREVIEWED)).toBeNull();
    await repo.reviewProfile(OWN, ADMIN, NOW);
    // The review itself publishes nothing.
    expect(await repo.getPublicProfile("kiln")).toBeNull();
    expect((await publish())?.visibility).toBe("public");
  });

  it("needs a proof that holds, by somebody on the crew", async () => {
    await seedOwn();
    await repo.reviewProfile(OWN, ADMIN, NOW);
    await prove(BOB);
    expect(await publish()).toBeNull();
    expect(await repo.getListingProof(OWN)).toBeNull();
    // Anybody on the crew will do, whoever made the listing.
    await repo.addListingMaintainer(OWN, BOB, "member", ADA);
    expect(await repo.getListingProof(OWN)).toMatchObject({ repoId: "123456", name: "ada/kiln", lostAt: null });
    expect((await publish())?.visibility).toBe("public");
  });

  it("refuses once the proof has stopped being true", async () => {
    const proof = await prove();
    await seedOwn();
    await repo.reviewProfile(OWN, ADMIN, NOW);
    await repo.recordRepoProofCheck({ subjectId: ADA, proof, at: LATER, loss: "not_public", repo: null });
    expect(await repo.getListingProof(OWN)).toBeNull();
    expect(await publish()).toBeNull();
  });

  it("lets one live listing have a repository, however the second is asked for", async () => {
    await seedOwnPublished();
    await prove(BOB);
    // Two people may each prepare a draft for it.
    await seedOwn(OWN_TWO, "kiln-too", BOB);
    await repo.reviewProfile(OWN_TWO, ADMIN, NOW);
    await expect(publish(OWN_TWO)).rejects.toThrow(/openproduct_profiles_live_repo_idx/);
    expect(await repo.getPublicProfile("kiln-too")).toBeNull();
    // Taken down, the repository is free again.
    await repo.unpublishProfile(OWN, OWN, ADA);
    expect((await publish(OWN_TWO))?.visibility).toBe("public");
  });

  it("changes nothing for a listing with a workspace, reviewed or not", async () => {
    await seedDraft();
    expect(await repo.publishProfile(ORG, PROFILE, NOW, ACTOR, REVIEWED_PUBLISH)).toBeNull();
    expect((await repo.publishProfile(ORG, PROFILE, NOW, ACTOR, UNREVIEWED))?.visibility).toBe("public");
  });
});

describe("what a repository already has", () => {
  const live = (except: typeof OWN | null = null) =>
    repo.findLiveListingOfRepo({ repoId: REPO.repoId, addresses: ["https://github.com/ada/kiln", "https://github.com/ada/kiln.git"], except });

  it("finds a live one by GitHub's number, and never a draft or itself", async () => {
    await prove();
    await seedOwn();
    expect(await live()).toBeNull();
    await repo.reviewProfile(OWN, ADMIN, NOW);
    await publish();
    expect(await live()).toBe("kiln");
    expect(await live(OWN)).toBeNull();
  });

  it("finds one with a workspace by the address its crew typed", async () => {
    await seedPublished();
    expect(await live()).toBeNull();
    for (const typed of ["https://github.com/Ada/Kiln", "https://github.com/ada/kiln/", "https://github.com/ada/kiln.git"]) {
      await repo.updateProfile(ORG, PROFILE, { repoUrl: typed, updatedBy: ACTOR });
      expect([typed, await live()]).toEqual([typed, "acme-thing"]);
    }
    await repo.updateProfile(ORG, PROFILE, { repoUrl: "https://github.com/ada/kiln-two", updatedBy: ACTOR });
    expect(await live()).toBeNull();
  });

  it("finds a person's own, draft or not, and nobody else's", async () => {
    await seedOwn();
    expect(await repo.findOwnListingOfRepo(ADA, REPO.repoId)).toBe("kiln");
    expect(await repo.findOwnListingOfRepo(BOB, REPO.repoId)).toBeNull();
    expect(await repo.findOwnListingOfRepo(ADA, "7")).toBeNull();
  });
});

describe("the reviewer's queue", () => {
  it("holds what was sent, longest wait first, until it is reviewed", async () => {
    await prove();
    await seedOwn();
    await seedOwn(OWN_TWO, "second", BOB, "7");
    expect(await repo.listListingsToReview(10)).toEqual([]);
    await repo.askForListingReview(OWN_TWO, NOW);
    expect((await repo.askForListingReview(OWN, LATER))?.reviewAskedAt).toBe(LATER);
    // Asked again, it keeps its place.
    expect((await repo.askForListingReview(OWN_TWO, LATER))?.reviewAskedAt).toBe(NOW);

    const waiting = await repo.listListingsToReview(10);
    expect(waiting.map((row) => [row.slug, row.askedAt, row.proof?.name ?? null])).toEqual([
      ["second", NOW, null],
      ["kiln", LATER, "ada/kiln"],
    ]);
    expect((await repo.listListingsToReview(1)).map((row) => row.slug)).toEqual(["second"]);
    await repo.reviewProfile(OWN_TWO, ADMIN, LATER);
    expect((await repo.listListingsToReview(10)).map((row) => row.slug)).toEqual(["kiln"]);
  });

  it("is not for a listing with a workspace", async () => {
    await seedDraft();
    expect(await repo.askForListingReview(PROFILE, NOW)).toBeNull();
    expect(await repo.listListingsToReview(10)).toEqual([]);
  });
});
