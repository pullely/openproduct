// Asks (AK-1, migration 2335) against a live engine: an ask's life, one
// reply per person with its refusals in the statement, the crew's final
// decision, and the two-sided rule that puts a name under Helped.

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { asUuid } from "../ids.js";
import type { AskFieldsInput } from "../types.js";

import { db, repo, sql, ACTOR, MIGRATIONS, ORG, PROFILE, PROFILE_TWO, PROJECT_TWO, seedDraft, seedPublished, usePgEngine } from "./harness.js";

usePgEngine();

const ASK = asUuid("a0000000-0000-4000-8000-000000000001");
const ASK_TWO = asUuid("a0000000-0000-4000-8000-000000000002");
const REPLY = (n: number) => asUuid(`b0000000-0000-4000-8000-00000000000${n}`);
const MAYA = "usr_000000000000000000000000000maya0";
const ARUN = "usr_000000000000000000000000000arun0";
const LENA = "usr_000000000000000000000000000lena0";
const NOW = "2026-12-10T12:00:00.000Z";

const WORDS: AskFieldsInput = {
  title: "Try listing a product and tell us where you got stuck",
  tag: "test",
  timeLabel: "About 20 min",
  description: "List any public repository as a product, start to finish.",
  crewGets: "Your notes on each step",
  helperGets: "Credit on this page",
  audience: "anyone",
  slots: 2,
  prompt1: "What did you try?",
  prompt2: "Where did you get stuck?",
  asksRating: true,
  creditLine: "Tried listing a product and reported where it got stuck",
};

const reply = (n: number, subjectId: string, askId = ASK) =>
  repo.recordAskReply({ id: REPLY(n), askId, subjectId, answer1: "I listed a CLI.", answer2: null, rating: "yes" });

describe("openproduct — an ask's life (AK-1)", () => {
  it("is created open with no replies, rewritten while open, and closed once", async () => {
    await seedPublished();
    const created = await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    expect(created).toMatchObject({ id: ASK, profileId: PROFILE, status: "open", closedAt: null, replyCount: 0, newReplyCount: 0 });
    expect(created.tag).toBe("test");
    expect(await repo.countOpenAsks(PROFILE)).toBe(1);

    const rewritten = await repo.updateAsk(PROFILE, ASK, { ...WORDS, title: "Try it", slots: 5 });
    expect(rewritten).toMatchObject({ title: "Try it", slots: 5 });

    const closed = await repo.closeAsk(PROFILE, ASK);
    expect(closed?.status).toBe("closed");
    expect(closed?.closedAt).not.toBeNull();
    // Idempotent, and it keeps the moment it first closed.
    expect((await repo.closeAsk(PROFILE, ASK))?.closedAt).toBe(closed?.closedAt);
    // A closed ask's words stay what people answered.
    expect(await repo.updateAsk(PROFILE, ASK, WORDS)).toBeNull();
    expect(await repo.countOpenAsks(PROFILE)).toBe(0);
  });

  it("belongs to its listing: another listing's id reads, rewrites and closes nothing", async () => {
    await seedPublished();
    await seedDraft(PROFILE_TWO, PROJECT_TWO, "other-thing");
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    expect(await repo.getAsk(PROFILE_TWO, ASK)).toBeNull();
    expect(await repo.updateAsk(PROFILE_TWO, ASK, WORDS)).toBeNull();
    expect(await repo.closeAsk(PROFILE_TWO, ASK)).toBeNull();
    expect((await repo.getAsk(PROFILE, ASK))?.status).toBe("open");
  });

  it("the public read holds open asks only; the crew's read holds every one, open first", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    await repo.createAsk({ id: ASK_TWO, profileId: PROFILE, ...WORDS, title: "Review the copy" });
    await repo.closeAsk(PROFILE, ASK);
    expect((await repo.listPublicAsks(PROFILE)).map((a) => a.id)).toEqual([ASK_TWO]);
    expect((await repo.listAsks(PROFILE)).map((a) => [a.id, a.status])).toEqual([
      [ASK_TWO, "open"],
      [ASK, "closed"],
    ]);
  });

  it("goes with its listing", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    await reply(1, MAYA);
    await repo.deleteProfile(ORG, PROFILE);
    const left = await sql.execute(`SELECT 1 FROM openproduct.asks UNION ALL SELECT 1 FROM openproduct.ask_replies`);
    expect(left.rows).toEqual([]);
  });
});

describe("openproduct — replying to an ask (AK-1)", () => {
  it("takes one reply per person, and refuses the crew, a second reply, a full ask and a closed one", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });

    const first = await reply(1, MAYA);
    expect(first.outcome).toBe("created");
    if (first.outcome === "created") {
      expect(first.reply).toMatchObject({ askId: ASK, profileId: PROFILE, subjectId: MAYA, status: "new", named: null, rating: "yes" });
    }
    // The listing's own maker (seedDraft's `createdBy`) is on its crew.
    expect((await reply(2, ACTOR)).outcome).toBe("crew");
    expect((await reply(3, MAYA)).outcome).toBe("duplicate");
    expect((await reply(4, ARUN)).outcome).toBe("created");
    // Two slots, two replies.
    expect((await reply(5, LENA)).outcome).toBe("full");
    expect(await repo.getAsk(PROFILE, ASK)).toMatchObject({ replyCount: 2, newReplyCount: 2 });

    await repo.closeAsk(PROFILE, ASK);
    expect((await reply(6, LENA)).outcome).toBe("closed");
  });

  it("an ask for one person keeps taking offers past one", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS, audience: "one", slots: 1 });
    expect((await reply(1, MAYA)).outcome).toBe("created");
    expect((await reply(2, ARUN)).outcome).toBe("created");
  });

  it("an ask on a listing that is not public is the same nothing an unknown ask is", async () => {
    await seedDraft();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    expect(await repo.getListedAsk(ASK)).toBeNull();
    expect((await reply(1, MAYA)).outcome).toBe("absent");
    expect((await reply(2, MAYA, ASK_TWO)).outcome).toBe("absent");
  });

  it("the reply door reads a listed ask with its listing's address", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    const found = await repo.getListedAsk(ASK);
    expect(found?.slug).toBe("acme-thing");
    expect(found?.ask.title).toBe(WORDS.title);
  });
});

describe("openproduct — deciding a reply, and being named (AK-1)", () => {
  async function seeded() {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS, slots: 10 });
    await repo.upsertContributor({ subjectId: MAYA, displayName: "Maya Torres", bio: null });
    await reply(1, MAYA);
    await reply(2, ARUN);
  }

  it("a decision is final, and only this listing's crew makes it", async () => {
    await seeded();
    await seedDraft(PROFILE_TWO, PROJECT_TWO, "other-thing");
    expect((await repo.decideAskReply(PROFILE_TWO, ASK, REPLY(1), "accepted", NOW)).outcome).toBe("absent");
    // Another ask's address does not reach this reply either.
    expect((await repo.decideAskReply(PROFILE, ASK_TWO, REPLY(1), "accepted", NOW)).outcome).toBe("absent");

    const accepted = await repo.decideAskReply(PROFILE, ASK, REPLY(1), "accepted", NOW);
    expect(accepted.outcome).toBe("decided");
    if (accepted.outcome === "decided") expect(accepted.reply).toMatchObject({ status: "accepted", decidedAt: NOW, named: null });
    expect((await repo.decideAskReply(PROFILE, ASK, REPLY(1), "passed", NOW)).outcome).toBe("settled");
    expect((await repo.decideAskReply(PROFILE, ASK, REPLY(2), "thanked", NOW)).outcome).toBe("decided");
    expect(await repo.getAsk(PROFILE, ASK)).toMatchObject({ replyCount: 2, newReplyCount: 0 });
  });

  it("the crew reads each reply with the name its author wrote, newest first", async () => {
    await seeded();
    const replies = await repo.listAskReplies(PROFILE, ASK);
    expect(replies).toHaveLength(2);
    expect(replies.find((r) => r.subjectId === MAYA)).toMatchObject({ displayName: "Maya Torres", handle: null, answer1: "I listed a CLI." });
    expect(replies.find((r) => r.subjectId === ARUN)).toMatchObject({ displayName: null, handle: null });
    expect(await repo.listAskReplies(PROFILE_TWO, ASK)).toEqual([]);
  });

  it("a name is under Helped only when the crew accepted AND the helper agreed", async () => {
    await seeded();
    // Neither half: nothing.
    expect(await repo.listPublicHelped(PROFILE)).toEqual([]);
    // The helper cannot agree before the crew accepts.
    expect(await repo.setAskReplyNamed(MAYA, REPLY(1), true, NOW)).toBeNull();

    await repo.decideAskReply(PROFILE, ASK, REPLY(1), "accepted", NOW);
    // Accepted alone: still nothing.
    expect(await repo.listPublicHelped(PROFILE)).toEqual([]);
    // Somebody else cannot agree for them.
    expect(await repo.setAskReplyNamed(ARUN, REPLY(1), true, NOW)).toBeNull();

    const named = await repo.setAskReplyNamed(MAYA, REPLY(1), true, NOW);
    expect(named?.slug).toBe("acme-thing");
    expect(named?.reply).toMatchObject({ named: true, namedAt: NOW });
    expect(await repo.listPublicHelped(PROFILE)).toEqual([
      { displayName: "Maya Torres", handle: null, creditLine: WORDS.creditLine, tag: "test", at: NOW },
    ]);

    // And they may take it down again.
    await repo.setAskReplyNamed(MAYA, REPLY(1), false, NOW);
    expect(await repo.listPublicHelped(PROFILE)).toEqual([]);
  });

  it("a thanked or passed reply can never be named", async () => {
    await seeded();
    await repo.decideAskReply(PROFILE, ASK, REPLY(1), "thanked", NOW);
    expect(await repo.setAskReplyNamed(MAYA, REPLY(1), true, NOW)).toBeNull();
    await expect(
      sql.execute(`UPDATE openproduct.ask_replies SET named = true WHERE id = $1`, [REPLY(1)]),
    ).rejects.toThrow(/ask_replies_named_check/);
  });

  it("the overlay's read answers for the asked asks only, and only mine", async () => {
    await seeded();
    await repo.decideAskReply(PROFILE, ASK, REPLY(1), "accepted", NOW);
    expect(await repo.listMyAskReplies(MAYA, [ASK, ASK_TWO])).toEqual([
      { askId: ASK, replyId: REPLY(1), status: "accepted", named: null },
    ]);
    expect(await repo.listMyAskReplies(LENA, [ASK])).toEqual([]);
    expect(await repo.listMyAskReplies(MAYA, [])).toEqual([]);
  });
});

describe("openproduct — a Help wanted post names its ask (AK-2, migration 2340)", () => {
  const POST = asUuid("c0000000-0000-4000-8000-000000000001");
  const POST_TWO = asUuid("c0000000-0000-4000-8000-000000000002");
  const THREAD = asUuid("d0000000-0000-4000-8000-000000000001");
  const SEAT = [
    { block: "role", value: "Try listing a product" },
    { block: "what", value: "List any public repository as a product, start to finish." },
  ];

  async function publishAskPost(): Promise<void> {
    await repo.createProductPost({ id: POST, profileId: PROFILE, kind: "seat", authorSubjectId: null, blocks: SEAT, askId: ASK, unless: "ask" });
    await repo.createThread({ id: THREAD, profileId: PROFILE, tag: "post", title: "Help wanted on acme-thing", authorSubjectId: ACTOR, at: NOW });
    await repo.publishProductPost(PROFILE, POST, { at: NOW, blocks: SEAT, threadId: THREAD, authorSubjectId: ACTOR });
  }

  it("writes one post per ask: a second offer for the same ask writes nothing", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    const first = await repo.createProductPost({ id: POST, profileId: PROFILE, kind: "seat", authorSubjectId: null, blocks: SEAT, askId: ASK, unless: "ask" });
    expect(first).toMatchObject({ id: POST, askId: ASK, roleOpeningId: null, state: "draft" });
    expect(
      await repo.createProductPost({ id: POST_TWO, profileId: PROFILE, kind: "seat", authorSubjectId: null, blocks: SEAT, askId: ASK, unless: "ask" }),
    ).toBeNull();
    expect((await repo.listProductPostsForProfile(PROFILE)).map((p) => [p.id, p.askId])).toEqual([[POST, ASK]]);
  });

  it("the public post carries the ask's id and whether it is open — and still carries it once the ask closes", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    await publishAskPost();
    expect((await repo.getPublicProductPost(POST))?.ask).toEqual({ id: ASK, status: "open" });

    await repo.closeAsk(PROFILE, ASK);
    // The post stays published; only what its card offers changes.
    const after = await repo.getPublicProductPost(POST);
    expect(after?.ask).toEqual({ id: ASK, status: "closed" });
    expect((await repo.listPublicProductPostsForProfile(PROFILE, { cursor: null, limit: 20 })).posts.map((p) => p.ask)).toEqual([
      { id: ASK, status: "closed" },
    ]);
  });

  it("names no ask on a post that is not an ask's, and no reply's words on one that is", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    await publishAskPost();
    expect((await reply(1, MAYA)).outcome).toBe("created");
    const page = await repo.listPublicProductPosts({ cursor: null, limit: 20 });
    expect(page.posts).toHaveLength(1);
    expect(JSON.stringify(page.posts)).not.toContain("I listed a CLI.");
    expect(JSON.stringify(page.posts)).not.toContain(MAYA);

    await repo.createProductPost({ id: POST_TWO, profileId: PROFILE, kind: "seat", authorSubjectId: ACTOR, blocks: SEAT });
    expect((await repo.listProductPostsForProfile(PROFILE)).find((p) => p.id === POST_TWO)?.askId).toBeNull();
  });

  it("goes NULL with its ask, and the post stands", async () => {
    await seedPublished();
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    await publishAskPost();
    await sql.execute(`DELETE FROM openproduct.asks WHERE id = $1`, [ASK]);
    const post = await repo.getPublicProductPost(POST);
    expect(post?.id).toBe(POST);
    expect(post?.ask).toBeNull();
  });
});

describe("openproduct — the posts written before 2340 name their asks (migration 2345)", () => {
  const up = (): string => readFileSync(MIGRATIONS.find((file) => file.includes("2345_openproduct_link_early_ask_posts"))!, "utf-8");
  /** The post and ask ids the migration pairs, read from its own text. */
  const pairs = (): Array<[string, string]> =>
    [...up().matchAll(/\('([0-9a-f-]{36})'::uuid, '([0-9a-f-]{36})'::uuid\)/g)].map((m) => [m[1]!, m[2]!]);
  const SEAT = [
    { block: "role", value: "Try listing a product" },
    { block: "what", value: "List any public repository as a product, start to finish." },
  ];

  it("names fifteen posts and fifteen asks, each once", () => {
    const all = pairs();
    expect(all).toHaveLength(15);
    expect(new Set(all.map(([post]) => post)).size).toBe(15);
    expect(new Set(all.map(([, ask]) => ask)).size).toBe(15);
  });

  it("links a post to its ask, once, and changes nothing else about it", async () => {
    await seedPublished();
    const [[postId, askId]] = pairs() as [[string, string]];
    await repo.createAsk({ id: asUuid(askId), profileId: PROFILE, ...WORDS });
    const before = await repo.createProductPost({ id: asUuid(postId), profileId: PROFILE, kind: "seat", authorSubjectId: ACTOR, blocks: SEAT });
    // A post the migration does not name stays as it was.
    const other = asUuid("c0000000-0000-4000-8000-000000000009");
    await repo.createProductPost({ id: other, profileId: PROFILE, kind: "seat", authorSubjectId: ACTOR, blocks: SEAT });

    await db.exec(up());
    await db.exec(up());

    const posts = await repo.listProductPostsForProfile(PROFILE);
    expect(posts.find((p) => p.id === postId)).toEqual({ ...before, askId });
    expect(posts.find((p) => p.id === other)?.askId).toBeNull();
  });

  it("does not link across listings, or a post that already names an ask", async () => {
    await seedPublished();
    await seedDraft(PROFILE_TWO, PROJECT_TWO, "other-thing");
    const [[postOne, askOne], [postTwo, askTwo]] = pairs() as [[string, string], [string, string]];
    await repo.createAsk({ id: asUuid(askOne), profileId: PROFILE_TWO, ...WORDS });
    await repo.createProductPost({ id: asUuid(postOne), profileId: PROFILE, kind: "seat", authorSubjectId: ACTOR, blocks: SEAT });
    await repo.createAsk({ id: asUuid(askTwo), profileId: PROFILE, ...WORDS });
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    await repo.createProductPost({ id: asUuid(postTwo), profileId: PROFILE, kind: "seat", authorSubjectId: ACTOR, blocks: SEAT, askId: ASK });

    await db.exec(up());

    const posts = await repo.listProductPostsForProfile(PROFILE);
    expect(posts.find((p) => p.id === postOne)?.askId).toBeNull();
    expect(posts.find((p) => p.id === postTwo)?.askId).toBe(ASK);
  });
});

describe("openproduct — the directory card counts the open asks (AK-2)", () => {
  it("counts open asks only, on the live card and on the materialised catalogue's", async () => {
    await seedPublished();
    expect((await repo.listPublicCards())[0]!.openAskCount).toBe(0);
    await repo.createAsk({ id: ASK, profileId: PROFILE, ...WORDS });
    await repo.createAsk({ id: ASK_TWO, profileId: PROFILE, ...WORDS, title: "Review the copy" });
    await repo.closeAsk(PROFILE, ASK);
    // Replies are not asks: a reply moves no count on the card.
    expect((await reply(1, MAYA, ASK_TWO)).outcome).toBe("created");
    expect((await repo.listPublicCards())[0]!.openAskCount).toBe(1);

    const at = "2026-12-12T00:00:00.000Z";
    await repo.rebuildCatalogue({ now: at, mergesSince: at, endorsementsSince: at });
    expect((await repo.listCataloguePage({ cursor: null, limit: 10 })).cards.map((c) => c.openAskCount)).toEqual([1]);

    // A catalogue row written before the count existed reads as zero until the next sweep.
    await sql.execute(`UPDATE openproduct.catalog_cards SET record = record - 'open_ask_count'`);
    expect((await repo.listCataloguePage({ cursor: null, limit: 10 })).cards.map((c) => c.openAskCount)).toEqual([0]);
  });
});
