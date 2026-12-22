import { describe, expect, it } from "vitest";

import { FEED_GAP, HELP_MIX, HOME_MIX, mixFeed } from "./feed-mix.js";

interface Row {
  id: string;
  product: string;
  help: boolean;
}
/** "a1 a2 b1?" — a product letter, a number, and `?` for one that asks for help. */
const rows = (text: string): Row[] => text.split(" ").map((id) => ({ id, product: id[0]!, help: id.endsWith("?") }));
const order = (text: string, rules = HOME_MIX): string => mixFeed(rows(text), (row) => row, rules).order.map((row) => row.id).join(" ");

/** The longest run of one product. */
function longestRun(ids: string): number {
  let run = 0;
  let best = 0;
  let last = "";
  for (const id of ids.split(" ")) {
    run = id[0] === last ? run + 1 : 1;
    last = id[0]!;
    best = Math.max(best, run);
  }
  return best;
}

describe("the home feed's order (RD-2)", () => {
  it("five posts in a row from one company are spread out, and the newest stays first", () => {
    const mixed = order("a1 a2 a3 a4 a5 b1 c1 d1 e1 b2 c2 d2 e2 b3 c3 d3");
    expect(mixed.startsWith("a1 b1 c1 d1 a2")).toBe(true);
    expect(longestRun(mixed)).toBe(1);
    // Nobody appears twice within the gap while there is somebody else to show.
    const ids = mixed.split(" ");
    for (let i = 0; i < 8; i += 1) expect(new Set(ids.slice(i, i + FEED_GAP + 1).map((id) => id[0])).size).toBe(FEED_GAP + 1);
  });

  it("keeps each company's own posts newest first", () => {
    const ids = order("a1 a2 a3 b1 b2 c1 a4 b3").split(" ");
    for (const product of ["a", "b", "c"]) {
      const own = ids.filter((id) => id.startsWith(product));
      expect(own).toEqual([...own].sort());
    }
  });

  it("one company alone is its own feed, in order, with nothing hidden", () => {
    expect(order("a1 a2 a3 a4 a5")).toBe("a1 a2 a3 a4 a5");
  });

  it("a company with most of the posts fills the end rather than disappearing", () => {
    const mixed = order("a1 a2 a3 a4 a5 a6 b1");
    expect(mixed.split(" ")).toHaveLength(7);
    expect(mixed.startsWith("a1 b1 a2")).toBe(true);
  });

  it("asks for help at most once in four, and says what it held back", () => {
    const mixed = mixFeed(rows("a1? a2? b1? b2? c1? a3 b3 c2 d1 a4 b4 c3 d2"), (row) => row, HOME_MIX);
    const help = mixed.order.map((row) => row.help);
    for (let i = 0; i + 4 <= help.length; i += 1) expect(help.slice(i, i + 4).filter(Boolean).length).toBeLessThanOrEqual(1);
    expect(mixed.order.length + mixed.held.length).toBe(13);
    expect(mixed.held.every((row) => row.help)).toBe(true);
  });

  it("gives the few help places to different companies", () => {
    const { order: out } = mixFeed(rows("a1? a2? a3? b1? c1? d1 e1 f1 d2 e2 f2 d3 e3 f3"), (row) => row, HOME_MIX);
    const helped = out.filter((row) => row.help).map((row) => row.product);
    // Three companies ask, so the first three places are theirs in turn.
    expect(new Set(helped.slice(0, 3)).size).toBe(3);
  });

  it("holds nothing back on the Help wanted page", () => {
    const mixed = mixFeed(rows("a1? a2? a3? b1? b2? c1?"), (row) => row, HELP_MIX);
    expect(mixed.held).toEqual([]);
    expect(longestRun(mixed.order.map((row) => row.id).join(" "))).toBe(1);
  });

  it("the same list gives the same order", () => {
    const text = "a1 b1? a2 c1 c2? d1 a3 b2 d2?";
    expect(order(text)).toBe(order(text));
  });
});
