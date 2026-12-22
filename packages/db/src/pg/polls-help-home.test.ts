// Polls, the Help wanted list, the home feed's keys and a post's picture
// (openproduct redesign RD-1…RD-4, migrations 2350 and 2355) on a live engine.

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { asUuid } from "../ids.js";
import type { AskFieldsInput } from "../types.js";

import { db, repo, sql, ACTOR, MIGRATIONS, NOW, PROFILE, PROFILE_TWO, PROJECT_TWO, seedDraft, seedPublished, usePgEngine } from "./harness.js";

usePgEngine();

const id = (letter: string, n: number) => asUuid(`${letter}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`);
const POLL = id("a", 1);
const ASK = id("a", 2);
const MAYA = "usr_000000000000000000000000000maya0";
const ARUN = "usr_000000000000000000000000000arun0";
const LENA = "usr_000000000000000000000000000lena0";

const WORDS: AskFieldsInput = {
  title: "What should we build next?",
  tag: "product",
  timeLabel: "About 2 min",
  description: "Pick the one you want most.",
  crewGets: "A vote on what to build next",
  helperGets: "Credit on this page",
  audience: "anyone",
  slots: 1,
  prompt1: "Which one would you pick?",
  prompt2: "Why that one?",
  asksRating: false,
  creditLine: "Voted on what to build next",
};
const CHOICES = ["Email sync", "Reports", "A mobile app"];

const vote = (n: number, subjectId: string, choice: number) =>
  repo.recordAskReply({ id: id("b", n), askId: POLL, subjectId, answer1: CHOICES[choice]!, answer2: null, rating: null, choice });

async function post(n: number, at: string, link: { askId?: ReturnType<typeof id> } = {}, kind: "feature" | "seat" = "feature", profileId = PROFILE) {
  const threadId = id("c", n);
  await repo.createThread({ id: threadId, profileId, tag: "post", title: "A post", authorSubjectId: ACTOR, at });
  await repo.createProductPost({ id: id("d", n), profileId, kind, authorSubjectId: ACTOR, blocks: [{ block: "feature", value: `Post ${n}` }], ...link });
  await repo.publishProductPost(profileId, id("d", n), { at, blocks: [{ block: "feature", value: `Post ${n}` }], threadId, authorSubjectId: ACTOR });
  return threadId;
}

describe("a poll (RD-1)", () => {
  it("counts its votes, one per person, and has no last place", async () => {
    await seedPublished();
    const made = await repo.createAsk({ id: POLL, profileId: PROFILE, ...WORDS, pollChoices: CHOICES });
    expect(made.pollChoices).toEqual(CHOICES);
    expect(made.pollVotes).toBe(0);
    expect((await vote(1, MAYA, 2)).outcome).toBe("created");
    expect((await vote(2, MAYA, 0)).outcome).toBe("duplicate");
    // One place was asked for, and a second vote still counts.
    expect((await vote(3, ARUN, 2)).outcome).toBe("created");
    expect((await repo.getAsk(PROFILE, POLL))?.pollVotes).toBe(2);
    expect((await repo.listAskReplies(PROFILE, POLL)).map((r) => r.choice).sort()).toEqual([2, 2]);
  });

  it("shows where the votes stand to a voter and to the crew, and to nobody else", async () => {
    await seedPublished();
    await repo.createAsk({ id: POLL, profileId: PROFILE, ...WORDS, pollChoices: CHOICES });
    await vote(1, MAYA, 2);
    await vote(2, ARUN, 0);
    await sql.execute(`INSERT INTO openproduct.listing_maintainers (profile_id, subject_id, role, added_by) VALUES ($1, $2, 'lead', $2) ON CONFLICT DO NOTHING`, [PROFILE, ACTOR]);
    expect(await repo.listPollStandings(MAYA, [POLL])).toEqual([{ askId: POLL, choice: 2, counts: [1, 0, 1] }]);
    expect(await repo.listPollStandings(ACTOR, [POLL])).toEqual([{ askId: POLL, choice: null, counts: [1, 0, 1] }]);
    expect(await repo.listPollStandings(LENA, [POLL])).toEqual([]);
  });

  it("keeps its choices once somebody has voted, and an edit that names none keeps them too", async () => {
    await seedPublished();
    await repo.createAsk({ id: POLL, profileId: PROFILE, ...WORDS, pollChoices: CHOICES });
    expect((await repo.updateAsk(PROFILE, POLL, { ...WORDS, title: "Next?" }))?.pollChoices).toEqual(CHOICES);
    expect((await repo.updateAsk(PROFILE, POLL, { ...WORDS, pollChoices: ["One", "Two"] }))?.pollChoices).toEqual(["One", "Two"]);
    await vote(1, MAYA, 1);
    expect((await repo.updateAsk(PROFILE, POLL, { ...WORDS, pollChoices: null }))?.pollChoices).toEqual(["One", "Two"]);
  });

  it("2350 is idempotent, and counts a letter somebody already answered with", async () => {
    await seedPublished();
    const live = asUuid("1e1b8b55-f495-485c-8a00-d9cb5dfca25c");
    await repo.createAsk({ id: live, profileId: PROFILE, ...WORDS, slots: 50 });
    await repo.recordAskReply({ id: id("b", 1), askId: live, subjectId: MAYA, answer1: "(B)", answer2: "Backups first", rating: null });
    await repo.recordAskReply({ id: id("b", 2), askId: live, subjectId: ARUN, answer1: "Both A and C", answer2: null, rating: null });
    const up = readFileSync(`${MIGRATIONS.find((m) => m.includes("2350_"))}`, "utf8");
    await db.exec(up);
    await db.exec(up);
    const ask = await repo.getAsk(PROFILE, live);
    expect(ask?.pollChoices).toHaveLength(5);
    // Nothing the maker or the voter wrote moved.
    expect(ask).toMatchObject({ title: WORDS.title, description: WORDS.description, pollVotes: 1 });
    expect((await repo.listAskReplies(PROFILE, live)).map((r) => [r.answer1, r.choice]).sort()).toEqual([["(B)", 1], ["Both A and C", null]]);
  });
});

describe("the Help wanted list (RD-3)", () => {
  it("holds an open ask with or without a post, and never one of an unlisted product", async () => {
    await seedPublished();
    await seedDraft(PROFILE_TWO, PROJECT_TWO, "other-thing");
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    await repo.createAsk({ id: id("a", 3), profileId: PROFILE_TWO, ...WORDS });
    const list = await repo.listPublicHelpAsks({ limit: 50 });
    expect(list.map((row) => [row.ask.id, row.publishedAt, row.threadId, row.commentCount])).toEqual([[ASK, null, null, 0]]);
    await repo.closeAsk(PROFILE, ASK);
    expect(await repo.listPublicHelpAsks({ limit: 50 })).toEqual([]);
  });

  it("reads the post's conversation, or its own once it has one, and a removed one is none", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    const postThread = await post(1, "2026-08-17T13:00:00.000Z", { askId: ASK }, "seat");
    await repo.createPost({ id: id("e", 1), threadId: postThread, authorSubjectId: MAYA, body: "How long does it take?", at: NOW });
    expect((await repo.listPublicHelpAsks({ limit: 50 }))[0]).toMatchObject({ threadId: postThread, commentCount: 1, publishedAt: "2026-08-17T13:00:00.000Z" });

    const own = id("c", 9);
    await repo.createThread({ id: own, profileId: PROFILE, tag: "post", title: "An ask", authorSubjectId: MAYA, at: NOW });
    expect(await repo.setHelpThread("ask", ASK, null, own)).toBe(own);
    // The second of two first comments is told the thread that won.
    expect(await repo.setHelpThread("ask", ASK, null, id("c", 8))).toBe(own);
    expect((await repo.getHelpTarget("ask", ASK))?.threadId).toBe(own);
    await repo.setThreadState(own, "removed", ["open"]);
    expect(await repo.getHelpTarget("ask", ASK)).toMatchObject({ threadId: postThread, ownThreadId: own });
  });
});

describe("the home feed's keys (RD-2)", () => {
  it("draws a help post as its ask, dated by the post, once", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    await post(1, "2026-08-17T13:00:00.000Z");
    await post(2, "2026-08-17T14:00:00.000Z", { askId: ASK }, "seat");
    await sql.execute(`UPDATE openproduct.asks SET created_at = '2026-08-01T00:00:00Z' WHERE id = $1`, [ASK]);
    const keys = await repo.listHomeFeedKeys({ anchor: null, limit: 10 });
    expect(keys.map((k) => [k.type, k.id, k.at, k.help])).toEqual([
      ["ask", ASK, "2026-08-17T14:00:00.000Z", true],
      ["post", id("d", 1), "2026-08-17T13:00:00.000Z", false],
    ]);
    // From an anchor, it and everything older.
    const from = await repo.listHomeFeedKeys({ anchor: { at: keys[1]!.at, id: keys[1]!.id }, limit: 10 });
    expect(from.map((k) => k.id)).toEqual([id("d", 1)]);
    // A closed ask leaves nothing to help with, and takes its post along.
    await repo.closeAsk(PROFILE, ASK);
    expect((await repo.listHomeFeedKeys({ anchor: null, limit: 10 })).map((k) => k.id)).toEqual([id("d", 1)]);
  });

  it("an ask opened between two milliseconds is found again from its own anchor", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    await sql.execute(`UPDATE openproduct.asks SET created_at = '2026-08-17T12:00:00.123456Z' WHERE id = $1`, [ASK]);
    const [key] = await repo.listHomeFeedKeys({ anchor: null, limit: 10 });
    expect(await repo.listHomeFeedKeys({ anchor: { at: key!.at, id: key!.id }, limit: 10 })).toHaveLength(1);
  });
});

describe("a post's picture (RD-4)", () => {
  it("goes on a post, comes with it in every read, and comes off", async () => {
    await seedPublished();
    await post(1, NOW);
    const image = { ref: `${"a".repeat(64)}.png`, alt: "The new board", width: 1200, height: 630 };
    expect((await repo.setProductPostImage(PROFILE, id("d", 1), image))?.image).toEqual(image);
    expect((await repo.getPublicProductPost(id("d", 1)))?.image).toEqual(image);
    expect((await repo.listPublicProductPostsByIds([id("d", 1)]))[0]?.image).toEqual(image);
    expect(await repo.setProductPostImage(PROFILE_TWO, id("d", 1), image)).toBeNull();
    expect((await repo.setProductPostImage(PROFILE, id("d", 1), null))?.image).toBeNull();
  });

  it("is refused without words for somebody who cannot see it", async () => {
    await seedPublished();
    await post(1, NOW);
    await expect(sql.execute(`UPDATE openproduct.product_posts SET image_ref = 'x', image_width = 1, image_height = 1 WHERE id = $1`, [id("d", 1)])).rejects.toThrow();
  });
});
