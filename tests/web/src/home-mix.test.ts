// Home's order, and the cards beside it.
//
// A crew that publishes five posts in one sitting used to hold the whole first
// screen. The rules that stop it are the contract's (`feed-mix.ts`), and what
// the page does with what they hold back is `feed/feed-copy.ts`'s. What is
// pinned here:
//
//   - no product has two posts side by side while somebody else has one left
//   - at most one post in four asks for help
//   - nothing is lost and nothing is drawn twice, whatever the rules do
//   - what was held back is said, and has a page

import {
  HOME_MIX,
  TOPIC_FACET,
  emptyReactionCounts,
  labelOf,
  mixFeed,
  type HelpItem,
  type HomeFeedItem,
  type PublicProductPost,
  type PublicProfileCard,
} from "@openproduct/contracts";

import { feedMoreItems, heldHelpLine } from "@openproduct-web/app/feed/feed-copy";
import { MOST_UPVOTED_LIMIT, WORTH_FOLLOWING_LIMIT, mostUpvoted, worthFollowing } from "@openproduct-web/app/feed/feed-suggest";

interface Entry {
  readonly id: string;
  readonly product: string;
  readonly help: boolean;
}

/** A list from a line of words: `a` is a post of product a, `a?` asks for help. */
const list = (line: string): Entry[] =>
  line.split(" ").map((word, index) => ({ id: `${word}${index}`, product: word.replace("?", ""), help: word.endsWith("?") }));
const mix = (items: readonly Entry[]) => mixFeed(items, (entry) => entry, HOME_MIX);
const products = (items: readonly Entry[]) => items.map((entry) => entry.product);

/** Every place two neighbours are one product's, with what was left to use. */
function sideBySide(order: readonly Entry[]): string[] {
  const out: string[] = [];
  for (let i = 1; i < order.length; i += 1) {
    const here = order[i]!;
    if (order[i - 1]!.product !== here.product) continue;
    const others = order.slice(i + 1).filter((entry) => entry.product !== here.product && !entry.help);
    if (others.length > 0) out.push(`${here.id} after ${order[i - 1]!.id}, with ${others.map((entry) => entry.id).join(" ")} left`);
  }
  return out;
}

const LISTS: readonly [string, string][] = [
  ["five in a row from one product", "a a a a a b c d e f"],
  ["five in a row, then two others", "a a a a a b c"],
  ["two busy crews", "a a a a b b b b c d"],
  ["one product and nobody else", "a a a a a"],
  ["a day of asks", "a? b? c? d? e? f g h"],
  ["asks and posts from one crew among others", "a? a a? a b c? d e a? f"],
  ["nothing but asks", "a? b? c? d? e?"],
];

describe("one company does not take the page", () => {
  it("spreads five posts in a row from one product through the others", () => {
    const { order, held } = mix(list("a a a a a b c d e f"));
    expect(held).toEqual([]);
    // The newest is still first; then three others before the same product.
    expect(products(order).slice(0, 6)).toEqual(["a", "b", "c", "d", "a", "e"]);
  });

  it.each(LISTS)("%s: never two from one product side by side while another has a post left", (_name, line) => {
    expect(sideBySide(mix(list(line)).order)).toEqual([]);
  });

  it("does not hide a busy crew when it is the only one: the gap closes, the posts stay, newest first", () => {
    const items = list("a a a a a");
    expect(mix(items)).toEqual({ order: items, held: [] });
  });
});

describe("Home is not a list of asks", () => {
  it.each(LISTS)("%s: at most one in any four asks for help", (_name, line) => {
    const { order } = mix(list(line));
    for (let i = 0; i < order.length; i += 1) {
      const four = order.slice(i, i + 4);
      expect([i, four.filter((entry) => entry.help).length <= 1]).toEqual([i, true]);
    }
  });

  it("holds back what does not fit rather than letting it through at the end", () => {
    const { order, held } = mix(list("a? b? c? d? e? f g h"));
    // Three posts leave room for a second ask after them, and for no third.
    expect(products(order)).toEqual(["a", "f", "g", "h", "b"]);
    expect(products(held)).toEqual(["c", "d", "e"]);
  });

  it("says how many were held, and where they are", () => {
    expect(heldHelpLine(1)).toBe("1 more way to help is on Help wanted");
    expect(heldHelpLine(12)).toBe("12 more ways to help are on Help wanted");
  });
});

describe("nothing is lost, and nothing is there twice", () => {
  it.each(LISTS)("%s: every post is in the order or held, once", (_name, line) => {
    const items = list(line);
    const { order, held } = mix(items);
    const ids = [...order, ...held].map((entry) => entry.id);
    expect([...ids].sort()).toEqual(items.map((entry) => entry.id).sort());
    expect(new Set(ids).size).toBe(ids.length);
    // Only help is ever held: a post is never kept from the feed.
    expect(held.every((entry) => entry.help)).toBe(true);
  });

  it.each(LISTS)("%s: the same list gives the same order, so a page cut from it does not shift", (_name, line) => {
    expect(mix(list(line))).toEqual(mix(list(line)));
  });

  it("a page added to the list brings only what the list does not hold", () => {
    const post = (id: string, over: Record<string, unknown> = {}): HomeFeedItem => ({
      type: "post",
      post: { id, kind: "feature", publishedAt: "2026-12-20T10:00:00.000Z", reactions: emptyReactionCounts(), ...over } as unknown as PublicProductPost,
    });
    const ask = (id: string): HomeFeedItem => ({ type: "help", help: { id } as unknown as HelpItem });
    const idOf = (item: HomeFeedItem) => (item.type === "post" ? item.post.id : item.help.id);
    // A post that moved between two reads, one that came twice, a draft.
    const more = [post("p1"), post("p2"), ask("h1"), post("p2"), ask("h0"), post("p3", { state: "draft" }), ask("h1")];
    expect(feedMoreItems(["p1", "h0"], more).map(idOf)).toEqual(["p2", "h1"]);
    expect(feedMoreItems([], [])).toEqual([]);
  });
});

describe("the cards beside the feed", () => {
  const card = (slug: string, upvotes: number | null = null, over: Record<string, unknown> = {}): PublicProfileCard =>
    ({
      slug,
      tagline: `What ${slug} does`,
      category: "dev-tools",
      metrics: upvotes === null ? [] : [{ key: "endorsements.total", value: upvotes, observedAt: "2026-12-20T00:00:00.000Z", state: "fresh" }],
      publishedAt: "2026-09-01T00:00:00.000Z",
      roleOpeningCount: 0,
      thumbnail: null,
      stage: "building",
      ...over,
    }) as unknown as PublicProfileCard;

  it("Worth following gives its places to the products the page shows least", () => {
    const cards = ["a", "b", "c", "d"].map((slug) => card(slug));
    const seen = ["a", "a", "b", "c"];
    const rows = worthFollowing(cards, seen).map((row) => row.slug);
    expect(rows).toHaveLength(WORTH_FOLLOWING_LIMIT);
    expect(rows[0]).toBe("d");
    expect(rows).not.toContain("a");
    // A directory that could not fill the card makes a shorter one.
    expect(worthFollowing([card("a")])).toHaveLength(1);
    expect(worthFollowing([])).toEqual([]);
  });

  it("Most upvoted lists only products somebody upvoted, most first", () => {
    const rows = mostUpvoted([card("a", 2), card("b", 9), card("c", 0), card("d"), card("e", 4), card("f", 1)]);
    expect(rows.map((row) => [row.slug, row.votes])).toEqual([
      ["b", 9],
      ["e", 4],
      ["a", 2],
    ]);
    expect(rows).toHaveLength(MOST_UPVOTED_LIMIT);
    // The category is said in the vocabulary's words, never its key.
    expect(rows[0]!.category).toBe(labelOf(TOPIC_FACET, "dev-tools"));
    expect(rows[0]!.category).not.toBe("dev-tools");
    // A new directory has no such card, rather than a list of zeros.
    expect(mostUpvoted([card("c", 0), card("d")])).toEqual([]);
  });
});
