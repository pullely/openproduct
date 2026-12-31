// Whose a GitHub repository is, on the real schema.
//
// A code works once, for one person, one repository and one owner, until it is
// too old; two people's proofs of one repository do not touch each other; and
// a lost proof says since when, and can come back.

import { describe, expect, it } from "vitest";

import { ACTOR, ADMIN, NOW, db, repo, usePgEngine } from "./harness.js";

usePgEngine();

const REPO = { repoId: "1296269", name: "octocat/hello", ownerId: "583231", isFork: false };
const SOON = "2026-08-18T12:00:00.000Z";
const LATER = "2026-08-19T12:00:00.000Z";
const EXPIRES = "2026-08-24T12:00:00.000Z";
const H1 = "1".repeat(64);
const H2 = "2".repeat(64);

const ask = (over: Partial<Parameters<typeof repo.holdRepoProofCode>[0]> = {}) =>
  repo.holdRepoProofCode({ subjectId: ACTOR, repoId: REPO.repoId, ownerId: REPO.ownerId, codeHash: H1, at: NOW, expiresAt: EXPIRES, ...over });
const prove = (over: Partial<Parameters<typeof repo.proveRepoByCode>[0]> = {}) =>
  repo.proveRepoByCode({ subjectId: ACTOR, repo: REPO, codeHashes: [H2, H1], at: SOON, ...over });
const waiting = (at = SOON) => repo.hasRepoProofCode({ subjectId: ACTOR, repoId: REPO.repoId, ownerId: REPO.ownerId, at });

describe("a code", () => {
  it("proves once, and stays on the proof as its hash", async () => {
    await ask();
    expect(await waiting()).toBe(true);
    expect(await prove()).toEqual({
      repoId: "1296269", name: "octocat/hello", ownerId: "583231", isFork: false, method: "file", codeHash: H1,
      provenAt: SOON, checkedAt: SOON, lostAt: null, lostReason: null,
    });
    expect(await waiting()).toBe(false);
    expect(await prove()).toBeNull();
    expect(await repo.getRepoProof(ACTOR, REPO.repoId)).toMatchObject({ codeHash: H1, provenAt: SOON });
  });

  it("is for one person, one repository and one owner, and has to be in the file", async () => {
    await ask();
    expect(await prove({ subjectId: ADMIN })).toBeNull();
    expect(await prove({ repo: { ...REPO, repoId: "5" } })).toBeNull();
    expect(await prove({ repo: { ...REPO, ownerId: "5" } })).toBeNull();
    expect(await prove({ codeHashes: [H2] })).toBeNull();
    expect(await prove({ codeHashes: [] })).toBeNull();
    // None of those spent it.
    expect(await waiting()).toBe(true);
    expect(await repo.listRepoProofs(ACTOR)).toEqual([]);
    expect(await repo.listRepoProofs(ADMIN)).toEqual([]);
  });

  it("is worth nothing once it is too old, and goes when the next one is given out", async () => {
    await ask();
    expect(await waiting(EXPIRES)).toBe(false);
    expect(await prove({ at: EXPIRES })).toBeNull();
    await ask({ subjectId: ADMIN, codeHash: H2, at: EXPIRES, expiresAt: "2026-08-31T12:00:00.000Z" });
    expect((await db.query(`SELECT subject_id FROM openproduct.repo_proof_codes`)).rows).toEqual([{ subject_id: ADMIN }]);
  });

  it("is replaced by the next one, and the proof that stands is not", async () => {
    await ask();
    await prove();
    await ask({ codeHash: H2, at: SOON });
    expect(await repo.getRepoProof(ACTOR, REPO.repoId)).toMatchObject({ codeHash: H1, lostAt: null });
    await ask({ codeHash: "3".repeat(64), at: SOON });
    expect(await prove({ codeHashes: [H2], at: LATER })).toBeNull();
    expect(await prove({ codeHashes: ["3".repeat(64)], at: LATER })).toMatchObject({ codeHash: "3".repeat(64), provenAt: LATER });
    expect(await repo.listRepoProofs(ACTOR)).toHaveLength(1);
  });

  it("is never kept as itself", async () => {
    await expect(ask({ codeHash: `opv_${"a".repeat(43)}` })).rejects.toThrow(/repo_proof_codes_hash_check/);
    await expect(ask({ repoId: "octocat/hello" })).rejects.toThrow(/repo_proof_codes_ids_check/);
  });
});

describe("a proof", () => {
  it("by account holds no code, and replaces one by file", async () => {
    await ask();
    await prove();
    expect(await repo.proveRepoByAccount({ subjectId: ACTOR, repo: REPO, at: LATER })).toMatchObject({ method: "account", codeHash: null, provenAt: LATER });
    expect(await repo.listRepoProofs(ACTOR)).toHaveLength(1);
  });

  it("is each person's own: two may prove the same repository", async () => {
    await repo.proveRepoByAccount({ subjectId: ACTOR, repo: REPO, at: NOW });
    await ask({ subjectId: ADMIN, codeHash: H2 });
    await prove({ subjectId: ADMIN });
    const mine = (await repo.getRepoProof(ACTOR, REPO.repoId))!;
    await repo.recordRepoProofCheck({ subjectId: ACTOR, proof: mine, at: LATER, loss: "owner_changed", repo: null });
    expect(await repo.getRepoProof(ADMIN, REPO.repoId)).toMatchObject({ method: "file", lostAt: null, checkedAt: SOON });
  });

  it("that is lost says since when, not when it was last looked at, and comes back", async () => {
    const proof = await repo.proveRepoByAccount({ subjectId: ACTOR, repo: REPO, at: NOW });
    await repo.recordRepoProofCheck({ subjectId: ACTOR, proof, at: SOON, loss: "not_public", repo: null });
    expect(await repo.recordRepoProofCheck({ subjectId: ACTOR, proof, at: LATER, loss: "owner_changed", repo: null })).toMatchObject({
      name: "octocat/hello", provenAt: NOW, checkedAt: LATER, lostAt: SOON, lostReason: "owner_changed",
    });
    const renamed = { ...REPO, name: "octocat/hello-again" };
    expect(await repo.recordRepoProofCheck({ subjectId: ACTOR, proof, at: LATER, loss: null, repo: renamed })).toMatchObject({
      name: "octocat/hello-again", provenAt: NOW, lostAt: null, lostReason: null,
    });
  });

  it("that was made again is not changed by a check of the old one", async () => {
    const old = await repo.proveRepoByAccount({ subjectId: ACTOR, repo: REPO, at: NOW });
    await repo.proveRepoByAccount({ subjectId: ACTOR, repo: REPO, at: SOON });
    expect(await repo.recordRepoProofCheck({ subjectId: ACTOR, proof: old, at: LATER, loss: "not_public", repo: null })).toBeNull();
    expect(await repo.getRepoProof(ACTOR, REPO.repoId)).toMatchObject({ lostAt: null, checkedAt: SOON });
  });
});

describe("the GitHub account behind an account", () => {
  it("is the one that signs in to it, or null", async () => {
    expect(await repo.getAccountGithubId(ACTOR)).toBeNull();
    await repo.addSignInWay({ subjectId: ACTOR, provider: "google", providerId: "g1", at: NOW });
    expect(await repo.getAccountGithubId(ACTOR)).toBeNull();
    await repo.addSignInWay({ subjectId: ACTOR, provider: "github", providerId: "583231", at: NOW });
    expect(await repo.getAccountGithubId(ACTOR)).toBe("583231");
  });
});
