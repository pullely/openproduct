// The home feed, the Help wanted list, and a comment on an ask or a seat
// (openproduct redesign RD-2 and RD-3), through the router.

import {
  HELP_ITEM_KEYS,
  HELP_LIST_KEYS,
  HELP_PRODUCT_KEYS,
  HOME_FEED_PAGE_KEYS,
  HOME_FEED_PAGE_SIZE,
  homeFeedItemId,
  type HelpList,
  type HomeFeedPage,
} from "@openproduct/contracts";
import type { AskRecord, HomeFeedKeyRecord, PublicHelpAskRecord, PublicProductPostRecord } from "@openproduct/db";
import type { Env } from "@openproduct-worker/env";
import type { PublicHandlerDeps } from "@openproduct-worker/handlers/public";
import { route } from "@openproduct-worker/router";

const ORIGIN = "https://openproduct.internal/internal";
const uuid = (n: number, prefix = "a") => `${prefix}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const at = (minutesAgo: number) => new Date(Date.UTC(2026, 11, 20, 12) - minutesAgo * 60_000).toISOString();
const ADA = "usr_0000000000000000000000000000ada0";
const LEAD = "usr_000000000000000000000000000lead0";

/** "a b? c": one entry each, newest first; a letter is the product, `?` asks for help. */
function keysOf(text: string): HomeFeedKeyRecord[] {
  return text.split(" ").map((entry, i) => ({
    type: entry.endsWith("?") ? ("ask" as const) : ("post" as const),
    id: uuid(i + 1, entry.endsWith("?") ? "b" : "a"),
    at: at(i),
    slug: entry[0]!,
    help: entry.endsWith("?"),
  }));
}

const askRow = (key: { id: string; at: string; slug: string }, over: Partial<AskRecord> = {}): PublicHelpAskRecord => ({
  ask: {
    id: key.id,
    profileId: uuid(9, "c"),
    title: "Try it and tell us",
    tag: "test",
    timeLabel: "About 20 min",
    description: "Use it once.",
    crewGets: "Your notes",
    helperGets: "Credit on this page",
    audience: "anyone",
    slots: 10,
    prompt1: "What did you try?",
    prompt2: null,
    asksRating: false,
    creditLine: "Tried it",
    pollChoices: null,
    pollVotes: 0,
    status: "open",
    createdAt: key.at,
    updatedAt: key.at,
    closedAt: null,
    replyCount: 2,
    newReplyCount: 1,
    ...over,
  },
  product: { slug: key.slug, stage: "production", tagline: "A thing" },
  publishedAt: key.at,
  threadId: null,
  commentCount: 0,
});

const postRow = (key: HomeFeedKeyRecord): PublicProductPostRecord => ({
  id: key.id,
  kind: "feature",
  blocks: [{ block: "feature", value: "Dark mode" }],
  publishedAt: key.at,
  threadId: null,
  authorSubjectId: null,
  authorHandle: null,
  authorName: null,
  slug: key.slug,
  stage: "production",
  milestoneCounts: { shipped: 0, total: 0 },
  reactions: { useful: 0, would_use: 0, impressive: 0, curious: 0 },
  commentCount: 0,
  ask: null,
  image: null,
});

function publicDeps(state: { keys: HomeFeedKeyRecord[] }) {
  return {
    repo: {
      async listHomeFeedKeys(input: { anchor: { at: string; id: string } | null; limit: number }) {
        const { anchor } = input;
        return state.keys
          .filter((k) => !anchor || k.at < anchor.at || (k.at === anchor.at && k.id <= anchor.id))
          .slice(0, input.limit);
      },
      async listPublicProductPostsByIds(ids: readonly string[]) {
        return state.keys.filter((k) => ids.includes(k.id)).map(postRow);
      },
      async listPublicHelpAsks(input: { ids?: readonly string[] }) {
        return state.keys.filter((k) => k.help && (!input.ids || input.ids.includes(k.id))).map((k) => askRow(k));
      },
      async listPublicHelpSeats() {
        return [];
      },
      async listPublicMediaForSlugs() {
        return new Map();
      },
    },
  } as unknown as PublicHandlerDeps;
}

async function read<T>(deps: PublicHandlerDeps, path: string): Promise<{ status: number; data: T }> {
  const res = await route(new Request(`${ORIGIN}/public/openproduct/${path}`), { ENVIRONMENT: "test" } as Env, undefined, deps);
  return { status: res.status, data: ((await res.json()) as { data: T }).data };
}
const slugOf = (item: HomeFeedPage["items"][number]) => (item.type === "post" ? item.post.product.slug : item.help.product.slug);

/** Every page, the way a reader scrolls. */
async function walk(state: { keys: HomeFeedKeyRecord[] }, onPage?: (n: number) => void) {
  const items: HomeFeedPage["items"][number][] = [];
  let cursor: string | null = null;
  let held = 0;
  for (let n = 0; n < 40; n += 1) {
    const page: HomeFeedPage = (await read<HomeFeedPage>(publicDeps(state), `home-feed${cursor ? `?cursor=${cursor}` : ""}`)).data;
    expect(Object.keys(page).sort()).toEqual([...HOME_FEED_PAGE_KEYS]);
    items.push(...page.items);
    held += page.heldHelp;
    cursor = page.next;
    onPage?.(n);
    if (cursor === null) return { items, held };
  }
  throw new Error("the feed did not end");
}

describe("GET the home feed", () => {
  it("spreads out five posts in a row from one company", async () => {
    const { data } = await read<HomeFeedPage>(publicDeps({ keys: keysOf("a a a a a b c d e b c d e") }), "home-feed");
    expect(data.items.slice(0, 5).map(slugOf)).toEqual(["a", "b", "c", "d", "a"]);
  });

  it("pages without a repeat or a gap, and keeps the rules across the seam", async () => {
    const text = Array.from({ length: 90 }, (_, i) => `${"aabac"[i % 5]}${i % 3 === 0 ? "?" : ""}`).join(" ");
    const state = { keys: keysOf(text) };
    const { items, held } = await walk(state);
    const ids = items.map(homeFeedItemId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length + held).toBe(90);
    // Every post is there; only asks are ever held back.
    expect(items.filter((item) => item.type === "post")).toHaveLength(state.keys.filter((k) => !k.help).length);
    for (let i = 0; i + 4 <= items.length; i += 1) {
      expect(items.slice(i, i + 4).filter((item) => item.type === "help").length).toBeLessThanOrEqual(1);
    }
    expect(slugOf(items[HOME_FEED_PAGE_SIZE - 1]!)).not.toBe(slugOf(items[HOME_FEED_PAGE_SIZE]!));
  });

  it("something published while somebody reads does not move the page they are going to", async () => {
    const state = { keys: keysOf(Array.from({ length: 50 }, (_, i) => "abcde"[i % 5]).join(" ")) };
    const { items } = await walk(state, (n) => {
      if (n === 0) state.keys = [{ type: "post", id: uuid(999), at: at(-5), slug: "a", help: false }, ...state.keys];
    });
    const ids = items.map(homeFeedItemId);
    expect(new Set(ids).size).toBe(50);
    expect(ids).toHaveLength(50);
  });

  it("one company alone fills it, newest first, and an empty feed is empty", async () => {
    const alone = await read<HomeFeedPage>(publicDeps({ keys: keysOf("a a a a") }), "home-feed");
    expect(alone.data.items.map(homeFeedItemId)).toHaveLength(4);
    expect((await read<HomeFeedPage>(publicDeps({ keys: [] }), "home-feed")).data).toEqual({ items: [], next: null, heldHelp: 0 });
  });

  it("goes past its window to the oldest post", async () => {
    const state = { keys: keysOf(Array.from({ length: 430 }, (_, i) => "abcdefg"[i % 7]).join(" ")) };
    const { items } = await walk(state);
    expect(new Set(items.map(homeFeedItemId)).size).toBe(430);
  });

  it("refuses a position it did not issue", async () => {
    expect((await read(publicDeps({ keys: [] }), "home-feed?cursor=nope")).status).toBe(422);
  });
});

describe("GET everything the products want help with", () => {
  it("answers the pinned shape, floors the replies, and mixes the products", async () => {
    const { data } = await read<HelpList>(publicDeps({ keys: keysOf("a? a? b? b? c?") }), "help");
    expect(Object.keys(data)).toEqual([...HELP_LIST_KEYS]);
    expect(data.items.map((item) => item.product.slug)).toEqual(["a", "b", "c", "a", "b"]);
    for (const item of data.items) {
      expect(Object.keys(item).sort()).toEqual([...HELP_ITEM_KEYS]);
      expect(Object.keys(item.product).sort()).toEqual([...HELP_PRODUCT_KEYS]);
      // Two people replied: fewer than the floor, so the page is not told.
      expect(item.replies).toEqual({ kind: "open" });
    }
  });
});

describe("POST a comment on an ask or a seat", () => {
  function harness(target: { threadId: string | null } | null) {
    const calls: string[] = [];
    let thread = target?.threadId ?? null;
    const deps = {
      now: () => new Date("2026-12-20T12:00:00.000Z"),
      generateId: () => uuid(calls.length + 1, "d"),
      repo: {
        async getActiveHandleForSubject(subject: string) {
          return subject === ADA ? { handle: "ada" } : null;
        },
        async getHelpTarget(kind: string) {
          return target ? { profileId: uuid(9, "c"), slug: "acme", title: `An ${kind}`, threadId: thread, ownThreadId: null } : null;
        },
        async listMaintainerSubjects() {
          return [LEAD];
        },
        async createThread(input: { id: string; authorSubjectId: string }) {
          calls.push(`thread:${input.authorSubjectId}`);
          return input.id;
        },
        async setHelpThread(_kind: string, _id: string, _from: string | null, to: string) {
          thread = to;
          return to;
        },
        async getThread(id: string) {
          return id === thread ? { id, state: "open" } : null;
        },
        async createPost(input: { id: string; body: string }) {
          calls.push(`post:${input.body}`);
          return input.id;
        },
        async setThreadState() {
          return true;
        },
      },
    };
    const send = async (id: string, body: unknown, actor = ADA) => {
      const res = await route(
        new Request(`${ORIGIN}/openproduct/me/help/${id}/comments`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-actor-subject-id": actor, "x-actor-subject-type": "user" },
          body: JSON.stringify(body),
        }),
        { ENVIRONMENT: "test" } as Env,
        deps as never,
      );
      return { status: res.status, data: ((await res.json()) as { data?: { threadId: string; slug: string } }).data };
    };
    return { calls, send };
  }
  const ASK = `ask_${uuid(1).replace(/-/g, "")}`;

  it("starts the conversation with the first one, and the next lands in it", async () => {
    const h = harness({ threadId: null });
    const first = await h.send(ASK, { body: "How long does it take?" });
    expect([first.status, first.data?.slug]).toEqual([201, "acme"]);
    const second = await h.send(ASK, { body: "Same question" });
    expect(second.data?.threadId).toBe(first.data?.threadId);
    // The crew's thread, so the crew hears about it.
    expect(h.calls).toEqual([`thread:${LEAD}`, "post:How long does it take?", "post:Same question"]);
  });

  it("a refused comment leaves no empty thread behind", async () => {
    const h = harness({ threadId: null });
    expect((await h.send(ASK, { body: "  " })).status).toBe(422);
    expect((await h.send(ASK, { body: "Hello" }, "usr_nobody")).status).toBe(403);
    expect((await h.send("ppo_1", { body: "Hello" })).status).toBe(404);
    expect(h.calls).toEqual([]);
    expect((await harness(null).send(ASK, { body: "Hello" })).status).toBe(404);
  });
});
