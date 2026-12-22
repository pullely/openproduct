// The home feed's order (openproduct redesign, RD-2).
//
// NEWEST FIRST, WITH TWO RULES. A crew that publishes five posts in one
// sitting used to hold the whole first screen, and a day on which three
// crews opened fifteen asks made the feed a list of asks. So:
//
//   1. a product waits until FEED_GAP other posts have gone by before it
//      appears again;
//   2. at most one post in FEED_HELP_EVERY asks for help.
//
// THE RULES YIELD, THE POSTS DO NOT. When everything left is one product's,
// the gap closes step by step rather than hiding what it published: a day
// with one busy crew is that crew's feed, newest first. The help rule does
// not yield, because its overflow has a page of its own: what does not fit
// is `held`, and the feed's last line says how many there are and where.
//
// THE SAME LIST GIVES THE SAME ORDER. No randomness: a page of the feed is
// cut from an order every reader's request computes again, so a post that
// was on page one cannot turn up on page two (`home-feed.ts`).
//
// PURE, and no JSX.

/** How many other posts sit between two posts of one product. */
export const FEED_GAP = 3;
/** At most one post in this many asks for help. */
export const FEED_HELP_EVERY = 4;
/** The Help wanted page has no cap, and a shorter gap: every row is help. */
export const HELP_GAP = 2;

export interface MixFacts {
  /** Whose post it is. */
  readonly product: string;
  /** Whether it asks for help. */
  readonly help: boolean;
}

export interface MixRules {
  readonly gap: number;
  /** At most one help post in this many; 0 for no limit. */
  readonly helpEvery: number;
}

export const HOME_MIX: MixRules = { gap: FEED_GAP, helpEvery: FEED_HELP_EVERY };
export const HELP_MIX: MixRules = { gap: HELP_GAP, helpEvery: 0 };

export interface Mixed<T> {
  readonly order: T[];
  /** Help posts the cap left out, in the order they came. */
  readonly held: T[];
}

/** `items` newest first; the order the page draws them in. */
export function mixFeed<T>(items: readonly T[], factsOf: (item: T) => MixFacts, rules: MixRules): Mixed<T> {
  const rest = items.map((item) => ({ item, facts: factsOf(item) }));
  const out: { item: T; facts: MixFacts }[] = [];
  const cap = Math.max(0, Math.trunc(rules.helpEvery));
  while (rest.length > 0) {
    const helpWaits = cap > 1 && out.slice(1 - cap).some((entry) => entry.facts.help);
    let at = -1;
    for (let gap = Math.max(0, Math.trunc(rules.gap)); gap >= 0 && at < 0; gap -= 1) {
      const near = new Set(gap === 0 ? [] : out.slice(-gap).map((entry) => entry.facts.product));
      // Under the cap the few help places go round the products as well, so
      // one crew's asks do not take every one of them.
      const helped = new Set(
        gap === 0 || cap === 0
          ? []
          : out
              .filter((entry) => entry.facts.help)
              .slice(-gap)
              .map((entry) => entry.facts.product),
      );
      at = rest.findIndex(
        ({ facts }) => !near.has(facts.product) && !(facts.help && (helpWaits || helped.has(facts.product))),
      );
    }
    if (at < 0) break;
    out.push(rest.splice(at, 1)[0]!);
  }
  return { order: out.map((entry) => entry.item), held: rest.map((entry) => entry.item) };
}
