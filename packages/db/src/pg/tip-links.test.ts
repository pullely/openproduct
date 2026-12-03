// Tip links (TP1, migration 2330) against a live engine: the two JSONB
// columns, written whole, kept when a write does not name them, and read
// back on every surface that projects them.

import { describe, expect, it } from "vitest";

import { repo, ORG, PROFILE, ACTOR, seedPublished, usePgEngine } from "./harness.js";

usePgEngine();

const ADA = "usr_0000000000000000000000000000ada0";
const NOW = "2026-12-03T12:00:00.000Z";
const KOFI = { platform: "ko-fi", url: "https://ko-fi.com/ada" };
const OTHER = { platform: "other", url: "https://shop.example/tip" };

describe("openproduct — a person's tip links (TP1)", () => {
  it("starts empty, is replaced whole, is kept by a write that does not name it, and clears", async () => {
    const first = await repo.upsertContributor({ subjectId: ADA, displayName: "Ada", bio: null });
    expect(first.tipLinks).toEqual([]);

    const set = await repo.upsertContributor({ subjectId: ADA, tipLinks: [KOFI, OTHER] });
    expect(set.tipLinks).toEqual([KOFI, OTHER]);

    const kept = await repo.upsertContributor({ subjectId: ADA, bio: "Builds queues." });
    expect(kept.tipLinks).toEqual([KOFI, OTHER]);
    expect((await repo.getContributor(ADA))?.tipLinks).toEqual([KOFI, OTHER]);

    const cleared = await repo.upsertContributor({ subjectId: ADA, tipLinks: [] });
    expect(cleared.tipLinks).toEqual([]);
  });

  it("is written by a first save too, and the public page reads it", async () => {
    await seedPublished();
    await repo.upsertContributor({ subjectId: ADA, displayName: "Ada", bio: "Hi", tipLinks: [KOFI] });
    await repo.claimHandle("ada", ADA, NOW);
    await repo.setProfileVisibility(ADA, true, NOW);
    await repo.addListingMaintainer(PROFILE, ADA, "maintainer", ACTOR);
    expect((await repo.getPublicContributor("ada"))?.tipLinks).toEqual([KOFI]);
  });
});

describe("openproduct — a product's tip links (TP1)", () => {
  it("is replaced whole, kept by an update that does not name it, and clears", async () => {
    await seedPublished();
    const set = await repo.updateProfile(ORG, PROFILE, { tipLinks: [KOFI], updatedBy: ACTOR });
    expect(set?.tipLinks).toEqual([KOFI]);
    const kept = await repo.updateProfile(ORG, PROFILE, { tagline: "A queue", updatedBy: ACTOR });
    expect(kept?.tipLinks).toEqual([KOFI]);
    const cleared = await repo.updateProfile(ORG, PROFILE, { tipLinks: [], updatedBy: ACTOR });
    expect(cleared?.tipLinks).toEqual([]);
  });
});
