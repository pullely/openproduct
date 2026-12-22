// Asks (openproduct-asks AK-1): the crew's routes and a person's.
//
// What is pinned here: who may read and who may write (the decision table's
// `read_private` and `write`), that a reply's words are in the crew's two
// reads and nowhere else, that a decision is final and tells the right
// person, and that a name is the helper's own to give — on their own
// accepted reply and no other. The SQL behind the fake's refusals is pinned
// against a live engine in packages/db (pg/asks.test.ts).

import {
  ASK_OPEN_MAX,
  ASK_REPLY_REFUSALS,
  CREW_ASK_KEYS,
  CREW_ASK_REPLY_KEYS,
  MY_ASK_REPLY_KEYS,
  type CrewAsk,
  type CrewAskRepliesAnswer,
  type CrewAsksAnswer,
  type MyAskReply,
} from "@openproduct/contracts";
import type { AskFieldsInput, AskRecord, AskReplyRecord, ProfileRecord } from "@openproduct/db";
import { route } from "@openproduct-worker/router";
import type { Env } from "@openproduct-worker/env";

const ORG_UUID = "11111111-1111-4111-8111-111111111111";
const PROFILE_UUID = "55555555-5555-4555-8555-555555555555";
const ORG = `org_${ORG_UUID.replace(/-/g, "")}`;
const PROFILE = `opp_${PROFILE_UUID.replace(/-/g, "")}`;
const ORIGIN = "https://openproduct.internal/internal/openproduct";
const CREW_BASE = `${ORIGIN}/orgs/${ORG}/profiles/${PROFILE}/asks`;

const LEAD = "usr_000000000000000000000000000lead";
const MAINTAINER = "usr_0000000000000000000000000maint";
const MEMBER = "usr_000000000000000000000000member";
const STRANGER = "usr_00000000000000000000000strange";
const MAYA = "usr_000000000000000000000000000maya";
const ARUN = "usr_000000000000000000000000000arun";
const NOW = "2026-12-10T12:00:00.000Z";

const uuid = (n: number, prefix = "a") => `${prefix}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const askId = (n: number) => `ask_${uuid(n).replace(/-/g, "")}`;
const replyId = (n: number) => `arp_${uuid(n, "b").replace(/-/g, "")}`;

const WORDS = { title: "Try listing a product and tell us where you got stuck", tag: "test", template: "try" };

function harness() {
  const roles: Record<string, "lead" | "maintainer" | "member"> = { [LEAD]: "lead", [MAINTAINER]: "maintainer", [MEMBER]: "member" };
  const asks: AskRecord[] = [];
  const replies: AskReplyRecord[] = [];
  const audits: Array<{ type: string; payload: Record<string, unknown> }> = [];
  type FakePost = {
    id: string;
    kind: string;
    state: string;
    authorSubjectId: string | null;
    blocks: Array<{ block: string; value: string }>;
    roleOpeningId?: string | null;
    askId?: string | null;
    publishedAt?: string | null;
    threadId?: string | null;
  };
  const posts: FakePost[] = [];
  const threads: Array<{ id: string; tag: string; title: string; authorSubjectId: string; state: string }> = [];
  const notifications: Array<{ subjectId: string; kind: string; eventKey: string; actor: string | null; targetKind: string; targetRef: string }> = [];
  let listed = true;
  let next = 0;
  const profile = { id: PROFILE_UUID, orgId: ORG_UUID, slug: "acme-thing", visibility: "public" } as unknown as ProfileRecord;
  const counted = (ask: AskRecord): AskRecord => ({
    ...ask,
    replyCount: replies.filter((r) => r.askId === ask.id).length,
    newReplyCount: replies.filter((r) => r.askId === ask.id && r.status === "new").length,
  });
  const repo = {
    async getProfileForOrg(orgId: string, profileId: string) {
      return orgId === ORG_UUID && profileId === PROFILE_UUID ? profile : null;
    },
    async getListingRole(_profileId: string, subjectId: string) {
      return roles[subjectId] ?? null;
    },
    async createAsk(input: AskFieldsInput & { id: string; profileId: string }): Promise<AskRecord> {
      const ask: AskRecord = { ...input, pollChoices: input.pollChoices ?? null, pollVotes: 0, status: "open", createdAt: NOW, updatedAt: NOW, closedAt: null, replyCount: 0, newReplyCount: 0 };
      asks.unshift(ask);
      return ask;
    },
    async updateAsk(profileId: string, id: string, input: AskFieldsInput) {
      const ask = asks.find((a) => a.id === id && a.profileId === profileId && a.status === "open");
      if (!ask) return null;
      Object.assign(ask, { ...input, pollChoices: input.pollChoices === undefined ? ask.pollChoices : input.pollChoices });
      return counted(ask);
    },
    async closeAsk(profileId: string, id: string) {
      const ask = asks.find((a) => a.id === id && a.profileId === profileId);
      if (!ask) return null;
      ask.status = "closed";
      ask.closedAt ??= NOW;
      return counted(ask);
    },
    async listAsks(profileId: string) {
      return asks.filter((a) => a.profileId === profileId).map(counted);
    },
    async getAsk(profileId: string, id: string) {
      const ask = asks.find((a) => a.id === id && a.profileId === profileId);
      return ask ? counted(ask) : null;
    },
    async countOpenAsks(profileId: string) {
      return asks.filter((a) => a.profileId === profileId && a.status === "open").length;
    },
    async getListedAsk(id: string) {
      const ask = asks.find((a) => a.id === id);
      return ask && listed ? { ask: counted(ask), slug: "acme-thing" } : null;
    },
    async recordAskReply(input: { id: string; askId: string; subjectId: string; answer1: string; answer2: string | null; rating: AskReplyRecord["rating"]; choice?: number | null }) {
      const ask = asks.find((a) => a.id === input.askId);
      if (!ask || !listed) return { outcome: "absent" as const };
      if (ask.status !== "open") return { outcome: "closed" as const };
      if (roles[input.subjectId]) return { outcome: "crew" as const };
      if (replies.some((r) => r.askId === ask.id && r.subjectId === input.subjectId)) return { outcome: "duplicate" as const };
      if (replies.filter((r) => r.askId === ask.id).length >= ask.slots) return { outcome: "full" as const };
      const reply: AskReplyRecord = { ...input, choice: input.choice ?? null, profileId: ask.profileId, status: "new", named: null, createdAt: NOW, decidedAt: null, namedAt: null };
      replies.push(reply);
      return { outcome: "created" as const, reply };
    },
    // RD-1 — the read's own rule: a voter, or the crew.
    async listPollStandings(subjectId: string, ids: readonly string[]) {
      return asks
        .filter((a) => ids.includes(a.id) && a.pollChoices)
        .flatMap((a) => {
          const votes = replies.filter((r) => r.askId === a.id && r.choice !== null);
          const mine = votes.find((r) => r.subjectId === subjectId);
          if (!mine && !roles[subjectId]) return [];
          return [{ askId: a.id, choice: mine?.choice ?? null, counts: a.pollChoices!.map((_, i) => votes.filter((r) => r.choice === i).length) }];
        });
    },
    async listAskReplies(profileId: string, id: string) {
      return replies
        .filter((r) => r.profileId === profileId && r.askId === id)
        .map((r) => ({ ...r, displayName: r.subjectId === MAYA ? "Maya Torres" : null, handle: null }));
    },
    async decideAskReply(profileId: string, ask: string, id: string, status: "accepted" | "thanked" | "passed", now: string) {
      const reply = replies.find((r) => r.id === id && r.askId === ask && r.profileId === profileId);
      if (!reply) return { outcome: "absent" as const };
      if (reply.status !== "new") return { outcome: "settled" as const };
      reply.status = status;
      reply.decidedAt = now;
      return { outcome: "decided" as const, reply: { ...reply } };
    },
    async setAskReplyNamed(subjectId: string, id: string, named: boolean, now: string) {
      const reply = replies.find((r) => r.id === id && r.subjectId === subjectId && r.status === "accepted");
      if (!reply) return null;
      reply.named = named;
      reply.namedAt = now;
      return { reply: { ...reply }, slug: "acme-thing" };
    },
    async listMaintainerSubjects() {
      return Object.keys(roles);
    },
    async writeNotification(input: { subjectId: string; kind: string; eventKey: string; actor?: string | null; targetKind: string; targetRef: string }) {
      notifications.push({ ...input, actor: input.actor ?? null });
      return true;
    },
    async appendAudit(input: { type: string; payload: Record<string, unknown> }) {
      audits.push(input);
    },
    // The Help wanted post an ask publishes (`self-posts.ts`, AK-2): written
    // as a draft, then published through the one publish routine.
    async createProductPost(input: FakePost & { unless?: string }) {
      const { unless, ...fields } = input;
      if (unless === "ask" && posts.some((p) => p.state !== "removed" && p.askId === fields.askId)) return null;
      const post: FakePost = { ...fields, state: "draft", publishedAt: null, threadId: null };
      posts.push(post);
      return { ...post };
    },
    async createThread(input: { id: string; tag: string; title: string; authorSubjectId: string }) {
      threads.push({ ...input, state: "open" });
      return true;
    },
    async publishProductPost(_profileId: string, id: string, input: { at: string; blocks: FakePost["blocks"]; threadId: string; authorSubjectId?: string | null }) {
      const post = posts.find((p) => p.id === id && p.state === "draft");
      if (!post) return null;
      Object.assign(post, {
        state: "published",
        publishedAt: input.at,
        blocks: input.blocks,
        threadId: input.threadId,
        authorSubjectId: input.authorSubjectId ?? post.authorSubjectId,
      });
      return { ...post };
    },
    async setThreadState(id: string, state: string) {
      const thread = threads.find((t) => t.id === id);
      if (thread) thread.state = state;
      return Boolean(thread);
    },
  };
  return {
    deps: { repo, now: () => new Date(NOW), generateId: () => uuid(++next, "c") } as never,
    repo,
    posts,
    threads,
    asks,
    replies,
    audits,
    notifications,
    unlist: () => {
      listed = false;
    },
    /** Put an ask and its replies straight into the fake, ids chosen. */
    seedAsk(n: number, over: Partial<AskRecord> = {}) {
      const ask: AskRecord = {
        id: uuid(n),
        profileId: PROFILE_UUID,
        title: "Try it",
        tag: "test",
        timeLabel: "About 20 min",
        description: null,
        crewGets: null,
        helperGets: "Credit on this page",
        audience: "anyone",
        slots: 10,
        prompt1: "What did you try?",
        prompt2: "Where did you get stuck?",
        asksRating: true,
        creditLine: "Tried it",
        pollChoices: null,
        pollVotes: 0,
        status: "open",
        createdAt: NOW,
        updatedAt: NOW,
        closedAt: null,
        replyCount: 0,
        newReplyCount: 0,
        ...over,
      };
      asks.push(ask);
      return ask;
    },
    seedReply(n: number, ask: number, subjectId: string, over: Partial<AskReplyRecord> = {}) {
      const reply: AskReplyRecord = {
        id: uuid(n, "b"),
        askId: uuid(ask),
        profileId: PROFILE_UUID,
        subjectId,
        answer1: "I listed a small CLI.",
        answer2: "The stage step.",
        rating: "yes",
        choice: null,
        status: "new",
        named: null,
        createdAt: NOW,
        decidedAt: null,
        namedAt: null,
        ...over,
      };
      replies.push(reply);
      return reply;
    },
  };
}

const env = (over: Partial<Env> = {}) => ({ ENVIRONMENT: "test", ...over }) as Env;

async function call<T>(h: ReturnType<typeof harness>, method: string, url: string, actor: string | null, body?: unknown, subjectType = "user") {
  const headers: Record<string, string> = { "x-request-id": "req_ak1" };
  if (actor) {
    headers["x-actor-subject-id"] = actor;
    headers["x-actor-subject-type"] = subjectType;
  }
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await route(new Request(url, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), env(), h.deps);
  const json = (await res.json()) as { data?: T; error?: { code: string; message: string; details?: { fields?: Record<string, string[]>; reason?: string } } };
  return { status: res.status, data: json.data as T, error: json.error };
}

// ─── the crew's routes ─────────────────────────────────────────────────────

describe("POST …/asks — opening an ask", () => {
  it("a Lead or a Maintainer opens one; it answers the crew's pinned shape and is audited without a person in it", async () => {
    for (const writer of [LEAD, MAINTAINER]) {
      const h = harness();
      const res = await call<{ ask: CrewAsk }>(h, "POST", CREW_BASE, writer, WORDS);
      expect([writer, res.status]).toEqual([writer, 201]);
      expect(Object.keys(res.data.ask).sort()).toEqual([...CREW_ASK_KEYS]);
      expect(res.data.ask).toMatchObject({
        title: WORDS.title,
        tag: "test",
        audience: "anyone",
        slots: 10,
        status: "open",
        prompt1: "What did you try?",
        asksRating: true,
        replyCount: 0,
        newReplyCount: 0,
      });
      expect(res.data.ask.id).toMatch(/^ask_[0-9a-f]{32}$/);
      // `WORDS` has no description, so the post's "What you'd do" would be
      // empty: it waits as a draft (see "never publishes" below).
      expect(h.audits.map((a) => a.type)).toEqual(["openproduct.ask.created", "openproduct.product_post.created"]);
      expect(JSON.stringify(h.audits.map((a) => a.payload))).not.toContain("usr_");
    }
  });

  it("goes out as a post: a PUBLISHED Help wanted post, linked to the ask, by whoever opened it (AK-2)", async () => {
    const h = harness();
    const res = await call<{ ask: CrewAsk; postId: string | null; postPublished: boolean }>(h, "POST", CREW_BASE, MAINTAINER, {
      ...WORDS,
      description: "Use it for one real task.",
      timeLabel: "About 20 min",
      helperGets: "Credit and early access",
    });
    expect(res.status).toBe(201);
    expect(res.data.postId).toMatch(/^ppo_[0-9a-f]{32}$/);
    expect(res.data.postPublished).toBe(true);
    expect(h.posts).toHaveLength(1);
    // Opening the ask was pressing Post: the person who opened it is the author.
    expect(h.posts[0]).toMatchObject({ kind: "seat", state: "published", authorSubjectId: MAINTAINER, publishedAt: NOW });
    expect(h.posts[0]!.askId).toBe(h.asks[0]!.id);
    expect(h.posts[0]!.roleOpeningId ?? null).toBeNull();
    expect(h.posts[0]!.blocks).toEqual([
      { block: "role", value: WORDS.title },
      { block: "what", value: "Use it for one real task." },
      { block: "time", value: "About 20 min" },
      { block: "return", value: "Credit and early access" },
    ]);
    // Through the one publish routine: the comment thread first, then the post.
    expect(h.threads).toHaveLength(1);
    expect(h.posts[0]!.threadId).toBe(h.threads[0]!.id);
    expect(h.threads[0]).toMatchObject({ tag: "post", authorSubjectId: MAINTAINER, state: "open" });
    // The audit line names the ask and the post, never a person.
    const published = h.audits.find((a) => a.type === "openproduct.product_post.published");
    expect(published?.payload).toMatchObject({ source: "ask", askId: res.data.ask.id, postId: res.data.postId, kind: "seat" });
    expect(JSON.stringify(h.audits.map((a) => a.payload))).not.toContain("usr_");
  });

  it("cuts a long title and description at a sentence or a word, never inside one", async () => {
    const h = harness();
    const title = "Review the onboarding flow as somebody who has never once seen the product";
    const description = `${"We want every step read cold. ".repeat(4)}Open the product as somebody who has never seen it and note every place where you stopped, guessed or went back, and anything you expected to find there and did not.`;
    expect(title.length).toBeLessThanOrEqual(80);
    expect(description.length).toBeLessThanOrEqual(600);
    const res = await call<{ ask: CrewAsk; postPublished: boolean }>(h, "POST", CREW_BASE, LEAD, { ...WORDS, title, description });
    expect(res.status).toBe(201);
    expect(res.data.postPublished).toBe(true);
    const role = h.posts[0]!.blocks.find((b) => b.block === "role")!.value;
    const what = h.posts[0]!.blocks.find((b) => b.block === "what")!.value;
    // The title has no sentence end: it stops at a whole word, marked.
    expect(role).toBe("Review the onboarding flow as somebody who has never once\u2026");
    expect(role.length).toBeLessThanOrEqual(60);
    expect(title.startsWith(role.slice(0, -1))).toBe(true);
    // The description stops at the last whole sentence that fits.
    expect(what).toBe("We want every step read cold. ".repeat(4).trim());
    expect(what.length).toBeLessThanOrEqual(200);
  });

  it("never publishes a post whose required blocks are empty: it waits as a linked draft", async () => {
    const h = harness();
    // Seventy characters and not one place to cut but inside the word.
    const title = `Pneumonoultramicroscopicsilicovolcanoconiosis${"x".repeat(25)}`;
    const res = await call<{ ask: CrewAsk; postId: string | null; postPublished: boolean }>(h, "POST", CREW_BASE, LEAD, {
      ...WORDS,
      title,
      description: "Use it for one real task.",
    });
    expect(res.status).toBe(201);
    expect(res.data.postId).toMatch(/^ppo_[0-9a-f]{32}$/);
    expect(res.data.postPublished).toBe(false);
    expect(h.posts[0]).toMatchObject({ state: "draft", authorSubjectId: null, askId: h.asks[0]!.id });
    expect(h.posts[0]!.blocks.some((b) => b.block === "role")).toBe(false);
    expect(h.threads).toEqual([]);
    expect(h.audits.map((a) => a.type)).toEqual(["openproduct.ask.created", "openproduct.product_post.created"]);

    // An ask that says nothing about what the helper would do leaves "What
    // you'd do" empty: a draft as well.
    const bare = harness();
    const plain = await call<{ postPublished: boolean }>(bare, "POST", CREW_BASE, LEAD, WORDS);
    expect(plain.data.postPublished).toBe(false);
    expect(bare.posts[0]).toMatchObject({ state: "draft", askId: bare.asks[0]!.id });
    expect(bare.posts[0]!.blocks.map((b) => b.block)).toEqual(["role", "return"]);
  });

  it("is open whether or not the post could be written; an edit and a close write no second one, and a close keeps it", async () => {
    const h = harness();
    (h.repo as unknown as { createProductPost: () => Promise<never> }).createProductPost = async () => {
      throw new Error("the table is away");
    };
    const res = await call<{ ask: CrewAsk; postId: string | null; postPublished: boolean }>(h, "POST", CREW_BASE, LEAD, WORDS);
    expect(res.status).toBe(201);
    expect(res.data).toMatchObject({ postId: null, postPublished: false });
    expect(h.asks).toHaveLength(1);

    const threadless = harness();
    (threadless.repo as unknown as { createThread: () => Promise<never> }).createThread = async () => {
      throw new Error("the threads are away");
    };
    const half = await call<{ ask: CrewAsk; postId: string | null; postPublished: boolean }>(threadless, "POST", CREW_BASE, LEAD, {
      ...WORDS,
      description: "Use it for one real task.",
    });
    expect(half.status).toBe(201);
    expect(half.data).toMatchObject({ postId: null, postPublished: false });
    expect(threadless.asks).toHaveLength(1);
    // The draft stays, linked, for the crew to post by hand.
    expect(threadless.posts).toEqual([expect.objectContaining({ state: "draft", askId: threadless.asks[0]!.id })]);

    const other = harness();
    const made = await call<{ ask: CrewAsk }>(other, "POST", CREW_BASE, LEAD, { ...WORDS, description: "Use it for one real task." });
    await call(other, "PUT", `${CREW_BASE}/${made.data.ask.id}`, LEAD, { ...WORDS, title: "Try the new onboarding" });
    await call(other, "DELETE", `${CREW_BASE}/${made.data.ask.id}`, LEAD);
    expect(other.posts).toHaveLength(1);
    expect(other.posts[0]).toMatchObject({ state: "published", askId: other.asks[0]!.id });
    expect(other.audits.filter((a) => a.type.startsWith("openproduct.product_post.")).map((a) => a.type)).toEqual([
      "openproduct.product_post.published",
    ]);
  });

  it("is 404 to a Member, to somebody off the crew and on another workspace's address; 401 with nobody", async () => {
    const h = harness();
    expect((await call(h, "POST", CREW_BASE, MEMBER, WORDS)).status).toBe(404);
    expect((await call(h, "POST", CREW_BASE, STRANGER, WORDS)).status).toBe(404);
    expect((await call(h, "POST", CREW_BASE.replace(ORG, `org_${"2".repeat(32)}`), LEAD, WORDS)).status).toBe(404);
    expect((await call(h, "POST", CREW_BASE, null, WORDS)).status).toBe(401);
    expect(h.asks).toEqual([]);
  });

  it("says which field is wrong, and writes nothing", async () => {
    const h = harness();
    const res = await call(h, "POST", CREW_BASE, LEAD, { title: "", tag: "design" });
    expect(res.status).toBe(422);
    expect(Object.keys(res.error!.details!.fields!).sort()).toEqual(["tag", "title"]);
    expect(h.asks).toEqual([]);
    expect(h.audits).toEqual([]);
  });

  it("refuses one more than a product may hold open", async () => {
    const h = harness();
    for (let n = 1; n <= ASK_OPEN_MAX; n += 1) h.seedAsk(n);
    const res = await call(h, "POST", CREW_BASE, LEAD, WORDS);
    expect(res.status).toBe(409);
    expect(res.error!.message).toContain(String(ASK_OPEN_MAX));
    expect(h.asks).toHaveLength(ASK_OPEN_MAX);
  });
});

describe("GET …/asks, PUT and DELETE …/asks/{ask}", () => {
  it("anybody on the crew reads every ask with its real counts; nobody else", async () => {
    const h = harness();
    h.seedAsk(1);
    h.seedReply(1, 1, MAYA);
    h.seedReply(2, 1, ARUN, { status: "thanked", decidedAt: NOW });
    for (const reader of [LEAD, MAINTAINER, MEMBER]) {
      const res = await call<CrewAsksAnswer>(h, "GET", CREW_BASE, reader);
      expect([reader, res.status]).toEqual([reader, 200]);
      expect(res.data.asks.map((a) => [a.id, a.replyCount, a.newReplyCount])).toEqual([[askId(1), 2, 1]]);
    }
    expect((await call(h, "GET", CREW_BASE, STRANGER)).status).toBe(404);
  });

  it("rewrites an open ask, refuses to change a closed one, and is 404 for an ask that is not this listing's", async () => {
    const h = harness();
    h.seedAsk(1);
    const edited = await call<{ ask: CrewAsk }>(h, "PUT", `${CREW_BASE}/${askId(1)}`, MAINTAINER, { title: "Try the importer", tag: "test" });
    expect(edited.status).toBe(200);
    expect(edited.data.ask.title).toBe("Try the importer");
    expect(h.audits.at(-1)!.type).toBe("openproduct.ask.updated");

    await call(h, "DELETE", `${CREW_BASE}/${askId(1)}`, LEAD);
    expect((await call(h, "PUT", `${CREW_BASE}/${askId(1)}`, LEAD, { title: "Again", tag: "test" })).status).toBe(409);
    expect((await call(h, "PUT", `${CREW_BASE}/${askId(9)}`, LEAD, { title: "Again", tag: "test" })).status).toBe(404);
    expect((await call(h, "PUT", `${CREW_BASE}/opr_${"1".repeat(32)}`, LEAD, { title: "Again", tag: "test" })).status).toBe(404);
  });

  it("closes an ask once: the second close answers it as it stands and audits nothing more", async () => {
    const h = harness();
    h.seedAsk(1);
    const first = await call<{ ask: CrewAsk }>(h, "DELETE", `${CREW_BASE}/${askId(1)}`, LEAD);
    expect(first.data.ask).toMatchObject({ status: "closed", closedAt: NOW });
    const second = await call<{ ask: CrewAsk }>(h, "DELETE", `${CREW_BASE}/${askId(1)}`, LEAD);
    expect(second.status).toBe(200);
    expect(h.audits.filter((a) => a.type === "openproduct.ask.closed")).toHaveLength(1);
    expect((await call(h, "DELETE", `${CREW_BASE}/${askId(1)}`, MEMBER)).status).toBe(404);
  });
});

describe("GET …/asks/{ask}/replies — what people answered", () => {
  it("the crew reads each reply with its author's own name and no subject id", async () => {
    const h = harness();
    h.seedAsk(1);
    h.seedReply(1, 1, MAYA);
    h.seedReply(2, 1, ARUN);
    const res = await call<CrewAskRepliesAnswer>(h, "GET", `${CREW_BASE}/${askId(1)}/replies`, MEMBER);
    expect(res.status).toBe(200);
    expect(res.data.ask.id).toBe(askId(1));
    expect(Object.keys(res.data.replies[0]!).sort()).toEqual([...CREW_ASK_REPLY_KEYS]);
    expect(res.data.replies.map((r) => [r.id, r.name, r.answer1])).toEqual([
      [replyId(1), "Maya Torres", "I listed a small CLI."],
      [replyId(2), null, "I listed a small CLI."],
    ]);
    expect(JSON.stringify(res.data)).not.toContain("usr_");
  });

  it("is 404 off the crew and for an ask that is not there", async () => {
    const h = harness();
    h.seedAsk(1);
    expect((await call(h, "GET", `${CREW_BASE}/${askId(1)}/replies`, STRANGER)).status).toBe(404);
    expect((await call(h, "GET", `${CREW_BASE}/${askId(2)}/replies`, LEAD)).status).toBe(404);
  });
});

describe("PUT …/asks/{ask}/replies/{reply} — the crew's decision", () => {
  const address = (ask: number, reply: number) => `${CREW_BASE}/${askId(ask)}/replies/${replyId(reply)}`;

  it("accepting tells the helper there is a name to agree to; thanking tells them; passing tells nobody", async () => {
    const h = harness();
    h.seedAsk(1);
    h.seedReply(1, 1, MAYA);
    h.seedReply(2, 1, ARUN);
    h.seedReply(3, 1, STRANGER);

    const accepted = await call<{ reply: { id: string; status: string; named: boolean | null }; ask: CrewAsk }>(h, "PUT", address(1, 1), LEAD, { decision: "accept" });
    expect(accepted.status).toBe(200);
    expect(accepted.data.reply).toEqual({ id: replyId(1), status: "accepted", named: null });
    expect(accepted.data.ask.newReplyCount).toBe(2);
    await call(h, "PUT", address(1, 2), MAINTAINER, { decision: "thank" });
    await call(h, "PUT", address(1, 3), LEAD, { decision: "pass" });

    expect(h.notifications.map((n) => [n.subjectId, n.kind, n.targetKind, n.targetRef, n.actor])).toEqual([
      [MAYA, "ask.accepted", "listing", "acme-thing", null],
      [ARUN, "ask.thanked", "listing", "acme-thing", null],
    ]);
    expect(h.notifications[0]!.eventKey).toBe(`ask.accepted:${replyId(1)}`);
    // The audit says what was decided, never about whom.
    expect(h.audits.map((a) => [a.type, a.payload.decision])).toEqual([
      ["openproduct.ask.reply_decided", "accept"],
      ["openproduct.ask.reply_decided", "thank"],
      ["openproduct.ask.reply_decided", "pass"],
    ]);
    // The helper is in no payload: the audit keeps the act, not the person.
    expect(JSON.stringify(h.audits.map((a) => a.payload))).not.toContain("usr_");
  });

  it("is final: a decided reply answers 409 and stays as it was", async () => {
    const h = harness();
    h.seedAsk(1);
    h.seedReply(1, 1, MAYA);
    await call(h, "PUT", address(1, 1), LEAD, { decision: "thank" });
    const again = await call(h, "PUT", address(1, 1), LEAD, { decision: "accept" });
    expect(again.status).toBe(409);
    expect(h.replies[0]!.status).toBe("thanked");
    expect(h.notifications).toHaveLength(1);
  });

  it("a Member, an unknown decision, and a reply at another ask's address change nothing", async () => {
    const h = harness();
    h.seedAsk(1);
    h.seedAsk(2);
    h.seedReply(1, 1, MAYA);
    expect((await call(h, "PUT", address(1, 1), MEMBER, { decision: "accept" })).status).toBe(404);
    expect((await call(h, "PUT", address(1, 1), LEAD, { decision: "approve" })).status).toBe(422);
    expect((await call(h, "PUT", address(2, 1), LEAD, { decision: "accept" })).status).toBe(404);
    expect(h.replies[0]!.status).toBe("new");
    expect(h.notifications).toEqual([]);
  });
});

// ─── a person's routes ─────────────────────────────────────────────────────

describe("POST …/me/asks/{ask}/reply — answering an ask", () => {
  const address = (n: number) => `${ORIGIN}/me/asks/${askId(n)}/reply`;
  const WORDS_OF_A_REPLY = { answer1: "I listed my side project.", answer2: "The stage step was unclear.", rating: "yes" };

  it("records the person's reply and tells the crew one arrived, naming nobody and quoting nothing", async () => {
    const h = harness();
    h.seedAsk(1);
    const res = await call<{ reply: MyAskReply; slug: string }>(h, "POST", address(1), MAYA, WORDS_OF_A_REPLY);
    expect(res.status).toBe(201);
    expect(Object.keys(res.data.reply).sort()).toEqual([...MY_ASK_REPLY_KEYS]);
    expect(res.data.reply).toMatchObject({ askId: askId(1), status: "new", named: null });
    expect(res.data.slug).toBe("acme-thing");
    expect(h.replies[0]).toMatchObject({ subjectId: MAYA, answer1: "I listed my side project.", rating: "yes" });

    expect(h.notifications.map((n) => [n.subjectId, n.kind, n.actor, n.targetRef]).sort()).toEqual(
      [LEAD, MAINTAINER, MEMBER].map((id) => [id, "ask.reply", null, "acme-thing"]).sort(),
    );
    expect(JSON.stringify(h.notifications)).not.toContain("side project");
    expect(JSON.stringify(h.notifications)).not.toContain(MAYA);
  });

  it("refuses a second reply, the product's own crew, a full ask and a closed one — each in a sentence", async () => {
    const h = harness();
    h.seedAsk(1, { slots: 1 });
    expect((await call(h, "POST", address(1), LEAD, WORDS_OF_A_REPLY)).error).toMatchObject({ code: "conflict", message: ASK_REPLY_REFUSALS.crew });
    await call(h, "POST", address(1), MAYA, WORDS_OF_A_REPLY);
    expect((await call(h, "POST", address(1), MAYA, WORDS_OF_A_REPLY)).error).toMatchObject({ message: ASK_REPLY_REFUSALS.duplicate });
    expect((await call(h, "POST", address(1), ARUN, WORDS_OF_A_REPLY)).error).toMatchObject({ message: ASK_REPLY_REFUSALS.full });
    h.asks[0]!.status = "closed";
    const closed = await call(h, "POST", address(1), ARUN, WORDS_OF_A_REPLY);
    expect([closed.status, closed.error!.message]).toEqual([409, ASK_REPLY_REFUSALS.closed]);
    expect(h.replies).toHaveLength(1);
  });

  it("an unknown ask, a draft's ask and a malformed id are one 404; a credential that is not a person is refused", async () => {
    const h = harness();
    h.seedAsk(1);
    expect((await call(h, "POST", address(2), MAYA, WORDS_OF_A_REPLY)).status).toBe(404);
    expect((await call(h, "POST", `${ORIGIN}/me/asks/opr_${"1".repeat(32)}/reply`, MAYA, WORDS_OF_A_REPLY)).status).toBe(404);
    expect((await call(h, "POST", address(1), "svc_bot", WORDS_OF_A_REPLY, "service")).status).toBe(403);
    expect((await call(h, "POST", address(1), null, WORDS_OF_A_REPLY)).status).toBe(401);
    h.unlist();
    expect((await call(h, "POST", address(1), MAYA, WORDS_OF_A_REPLY)).status).toBe(404);
    expect(h.replies).toEqual([]);
  });

  it("needs the first answer, and takes a rating only where the ask asks for one", async () => {
    const h = harness();
    h.seedAsk(1, { asksRating: false });
    const empty = await call(h, "POST", address(1), MAYA, { answer1: "  " });
    expect(empty.status).toBe(422);
    expect(Object.keys(empty.error!.details!.fields!)).toEqual(["answer1"]);
    await call(h, "POST", address(1), MAYA, WORDS_OF_A_REPLY);
    expect(h.replies[0]!.rating).toBeNull();
  });
});

describe("PUT …/me/ask-replies/{reply}/named — the helper's half of a credit", () => {
  const address = (n: number) => `${ORIGIN}/me/ask-replies/${replyId(n)}/named`;

  it("the author says yes or no on a reply the crew accepted, and may change their mind", async () => {
    const h = harness();
    h.seedAsk(1);
    h.seedReply(1, 1, MAYA, { status: "accepted", decidedAt: NOW });
    const yes = await call<{ reply: MyAskReply; slug: string }>(h, "PUT", address(1), MAYA, { named: true });
    expect(yes.status).toBe(200);
    expect(yes.data).toEqual({ reply: { askId: askId(1), replyId: replyId(1), status: "accepted", named: true }, slug: "acme-thing" });
    const no = await call<{ reply: MyAskReply }>(h, "PUT", address(1), MAYA, { named: false });
    expect(no.data.reply.named).toBe(false);
  });

  it("is 404 before the crew accepts, on somebody else's reply and for the crew itself; a non-boolean is refused", async () => {
    const h = harness();
    h.seedAsk(1);
    h.seedReply(1, 1, MAYA);
    h.seedReply(2, 1, ARUN, { status: "accepted", decidedAt: NOW });
    h.seedReply(3, 1, STRANGER, { status: "thanked", decidedAt: NOW });
    expect((await call(h, "PUT", address(1), MAYA, { named: true })).status).toBe(404);
    expect((await call(h, "PUT", address(2), MAYA, { named: true })).status).toBe(404);
    expect((await call(h, "PUT", address(2), LEAD, { named: true })).status).toBe(404);
    expect((await call(h, "PUT", address(3), STRANGER, { named: true })).status).toBe(404);
    expect((await call(h, "PUT", address(2), ARUN, { named: "yes" })).status).toBe(422);
    expect(h.replies.map((r) => r.named)).toEqual([null, null, null]);
  });
});

// ─── polls (openproduct redesign RD-1) ─────────────────────────────────────

describe("a poll", () => {
  const CHOICES = ["Email sync", "Reports", "A mobile app"];
  const reply = (n: number) => `${ORIGIN}/me/asks/${askId(n)}/reply`;

  it("is an ask opened with choices, and refuses a list nobody could vote on", async () => {
    const h = harness();
    const made = await call<{ ask: CrewAsk }>(h, "POST", CREW_BASE, LEAD, { ...WORDS, pollChoices: CHOICES });
    expect(made.status).toBe(201);
    expect(made.data.ask.poll).toEqual({ choices: CHOICES, votes: 0 });
    const refused = await call(h, "POST", CREW_BASE, LEAD, { ...WORDS, pollChoices: ["Only one"] });
    expect([refused.status, refused.error?.details?.fields?.pollChoices]).toEqual([422, ["2 to 6 choices"]]);
  });

  it("takes a vote by number, answers with where the votes stand, and only once", async () => {
    const h = harness();
    h.seedAsk(1, { pollChoices: CHOICES });
    const first = await call<{ reply: MyAskReply; poll: unknown }>(h, "POST", reply(1), MAYA, { choice: 2, answer2: "On the road a lot" });
    expect(first.status).toBe(201);
    expect(first.data.poll).toEqual({ askId: askId(1), choice: 2, counts: [0, 0, 1] });
    expect(h.replies[0]).toMatchObject({ answer1: "A mobile app", answer2: "On the road a lot", choice: 2 });
    const second = await call<{ poll: unknown }>(h, "POST", reply(1), ARUN, { answer1: "reports" });
    expect(second.data.poll).toEqual({ askId: askId(1), choice: 1, counts: [0, 1, 1] });
    expect((await call(h, "POST", reply(1), MAYA, { choice: 0 })).error?.details?.reason).toBe("duplicate");
    expect((await call(h, "POST", reply(1), STRANGER, { choice: 9 })).status).toBe(422);
  });

  it("an ask answered in words says nothing about a poll", async () => {
    const h = harness();
    h.seedAsk(1);
    const res = await call<Record<string, unknown>>(h, "POST", reply(1), MAYA, { answer1: "I tried it" });
    expect(Object.keys(res.data).sort()).toEqual(["reply", "slug"]);
  });

  it("keeps its choices once somebody has voted", async () => {
    const h = harness();
    const ask = h.seedAsk(1, { pollChoices: CHOICES });
    const url = `${CREW_BASE}/${askId(1)}`;
    expect((await call(h, "PUT", url, LEAD, { ...WORDS, pollChoices: ["One", "Two"] })).status).not.toBe(409);
    ask.pollVotes = 1;
    const refused = await call(h, "PUT", url, LEAD, { ...WORDS, pollChoices: ["Three", "Four"] });
    expect([refused.status, refused.error?.message]).toEqual([409, expect.stringContaining("Somebody has voted")]);
    // The words around them can still be fixed.
    expect((await call(h, "PUT", url, LEAD, WORDS)).status).toBe(200);
  });
});
