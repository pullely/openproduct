// Accounts and the ways into them (openproduct on its own, step 3).
//
// Four claims. Everybody known before 2365 has a row and keeps their id; a
// provider's id leads to exactly one account; the last way in cannot be taken
// away, by the query or behind it; and nothing here can hold an address.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { ACTOR, ADMIN, NOW, db, repo, usePgEngine } from "./harness.js";

usePgEngine();

const UP = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), "../migrations/2365_openproduct_accounts/up.sql"),
  "utf-8",
);
const NEW_PERSON = "usr_00000000000000000000000000000abc";
const LATER = "2026-08-18T12:00:00.000Z";

async function rows() {
  return (await db.query(`SELECT subject_id, home, github_id, google_id FROM openproduct.accounts ORDER BY subject_id`)).rows;
}

describe("everybody already here", () => {
  it("gets one row each, as an account the platform made, however many tables know them", async () => {
    await repo.upsertContributor({ subjectId: ACTOR, displayName: "Ada" });
    await repo.claimHandle("ada", ACTOR, NOW);
    await repo.writeCredential({ subjectId: ADMIN, verifier: "v".repeat(64), at: NOW });
    await db.query(`INSERT INTO openproduct.contributors (subject_id) VALUES ('usr_gone')`);
    await db.exec(UP);
    await db.exec(UP);
    expect(await rows()).toEqual([
      { subject_id: ACTOR, home: "orunbase", github_id: null, google_id: null },
      { subject_id: ADMIN, home: "orunbase", github_id: null, google_id: null },
    ]);
  });

  it("leaves a way somebody added alone when it runs again", async () => {
    await repo.upsertContributor({ subjectId: ACTOR, displayName: "Ada" });
    await repo.addSignInWay({ subjectId: ACTOR, provider: "github", providerId: "42", at: NOW });
    await db.exec(UP);
    expect(await rows()).toEqual([{ subject_id: ACTOR, home: "orunbase", github_id: "42", google_id: null }]);
  });
});

describe("making an account here", () => {
  it("makes one, found by the way in that made it", async () => {
    expect(await repo.createAccount({ subjectId: NEW_PERSON, provider: "github", providerId: "42", at: NOW })).toBe(true);
    expect(await repo.findAccountByProvider("github", "42")).toBe(NEW_PERSON);
    expect(await repo.findAccountByProvider("google", "42")).toBeNull();
    expect(await repo.getAccount(NEW_PERSON)).toEqual({
      subjectId: NEW_PERSON, home: "openproduct", githubAddedAt: NOW, googleAddedAt: null,
    });
  });

  it("makes nothing when that way already leads somewhere", async () => {
    await repo.createAccount({ subjectId: NEW_PERSON, provider: "google", providerId: "g1", at: NOW });
    expect(await repo.createAccount({ subjectId: ADMIN, provider: "google", providerId: "g1", at: LATER })).toBe(false);
    expect(await repo.findAccountByProvider("google", "g1")).toBe(NEW_PERSON);
    expect(await rows()).toHaveLength(1);
  });
});

describe("adding a way in", () => {
  it("records an account that had no row as the platform's", async () => {
    expect(await repo.getAccount(ACTOR)).toBeNull();
    expect(await repo.addSignInWay({ subjectId: ACTOR, provider: "github", providerId: "42", at: NOW })).toBe("added");
    expect(await repo.getAccount(ACTOR)).toEqual({
      subjectId: ACTOR, home: "orunbase", githubAddedAt: NOW, googleAddedAt: null,
    });
  });

  it("adds a second provider beside the first, and does not turn an account made here into the platform's", async () => {
    await repo.createAccount({ subjectId: NEW_PERSON, provider: "github", providerId: "42", at: NOW });
    expect(await repo.addSignInWay({ subjectId: NEW_PERSON, provider: "google", providerId: "g1", at: LATER })).toBe("added");
    expect(await rows()).toEqual([{ subject_id: NEW_PERSON, home: "openproduct", github_id: "42", google_id: "g1" }]);
  });

  it("says when it was there already, and when it leads to somebody else, and moves nothing", async () => {
    await repo.addSignInWay({ subjectId: ACTOR, provider: "github", providerId: "42", at: NOW });
    expect(await repo.addSignInWay({ subjectId: ACTOR, provider: "github", providerId: "42", at: LATER })).toBe("already");
    expect(await repo.addSignInWay({ subjectId: ADMIN, provider: "github", providerId: "42", at: LATER })).toBe("taken");
    expect(await repo.addSignInWay({ subjectId: ACTOR, provider: "github", providerId: "43", at: LATER })).toBe("full");
    expect(await rows()).toEqual([{ subject_id: ACTOR, home: "orunbase", github_id: "42", google_id: null }]);
    expect((await repo.getAccount(ACTOR))!.githubAddedAt).toBe(NOW);
  });
});

describe("taking a way out", () => {
  it("never takes the last one from an account made here", async () => {
    await repo.createAccount({ subjectId: NEW_PERSON, provider: "github", providerId: "42", at: NOW });
    expect(await repo.removeSignInWay(NEW_PERSON, "github")).toBe(false);
    await repo.addSignInWay({ subjectId: NEW_PERSON, provider: "google", providerId: "g1", at: NOW });
    expect(await repo.removeSignInWay(NEW_PERSON, "github")).toBe(true);
    expect(await repo.removeSignInWay(NEW_PERSON, "google")).toBe(false);
    expect(await repo.findAccountByProvider("google", "g1")).toBe(NEW_PERSON);
  });

  it("is refused by the table itself, whatever query asks", async () => {
    await repo.createAccount({ subjectId: NEW_PERSON, provider: "github", providerId: "42", at: NOW });
    await expect(
      db.query(`UPDATE openproduct.accounts SET github_id = NULL, github_added_at = NULL`),
    ).rejects.toThrow(/accounts_way_in_check/);
  });

  it("may take either from an account the platform made, which Orunbase still opens", async () => {
    await repo.addSignInWay({ subjectId: ACTOR, provider: "github", providerId: "42", at: NOW });
    expect(await repo.removeSignInWay(ACTOR, "github")).toBe(true);
    expect(await repo.removeSignInWay(ACTOR, "github")).toBe(false);
    expect(await repo.findAccountByProvider("github", "42")).toBeNull();
  });
});

describe("what a row can hold", () => {
  it("refuses an address in either provider column", async () => {
    for (const provider of ["github", "google"] as const) {
      await expect(
        repo.createAccount({ subjectId: NEW_PERSON, provider, providerId: "ada@example.com", at: NOW }),
      ).rejects.toThrow(/_check/);
    }
  });

  it("goes with the person, and the same way in then starts afresh", async () => {
    await repo.createAccount({ subjectId: NEW_PERSON, provider: "github", providerId: "42", at: NOW });
    await repo.eraseSubject(NEW_PERSON, LATER);
    expect(await rows()).toEqual([]);
    expect(await repo.createAccount({ subjectId: ADMIN, provider: "github", providerId: "42", at: LATER })).toBe(true);
  });
});

describe("a way in that is waiting for an answer", () => {
  const HELD = { tokenHash: "h".repeat(64), provider: "github", providerId: "42", at: NOW, expiresAt: "2026-08-17T12:15:00.000Z" } as const;

  it("is taken once", async () => {
    await repo.holdPendingWay(HELD);
    expect(await repo.takePendingWay(HELD.tokenHash, "2026-08-17T12:05:00.000Z")).toEqual({ provider: "github", providerId: "42" });
    expect(await repo.takePendingWay(HELD.tokenHash, "2026-08-17T12:05:00.000Z")).toBeNull();
  });

  it("is worth nothing after its fifteen minutes, and goes when the next one is held", async () => {
    await repo.holdPendingWay(HELD);
    expect(await repo.takePendingWay(HELD.tokenHash, HELD.expiresAt)).toBeNull();
    await repo.holdPendingWay({ ...HELD, tokenHash: "i".repeat(64), at: LATER, expiresAt: "2026-08-18T12:15:00.000Z" });
    const left = await db.query(`SELECT token_hash FROM openproduct.pending_ways`);
    expect(left.rows).toEqual([{ token_hash: "i".repeat(64) }]);
  });

  it("cannot hold an address", async () => {
    await expect(repo.holdPendingWay({ ...HELD, providerId: "ada@example.com" })).rejects.toThrow(/pending_ways_id_check/);
  });
});
