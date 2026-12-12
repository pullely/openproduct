// Help wanted lists asks beside seats (openproduct-asks AK-2).
//
// What is pinned here: which products the page reads (only those whose
// catalogue card says they want help, and no more than the bound), what an
// ask's card says (its own two marks, the floored count, and a link to its
// row on the product's Asks tab), and that the type and tag filter is the
// list island's state — so the page stays one cacheable document with no
// session and no query string read. The page's components are pinned from
// source, as the rest of this lane does.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ASK_TAGS, type PublicAsk } from "@openproduct/contracts";

import { askRowHref } from "@openproduct-web/app/[slug]/asks/asks-view";
import {
  HELP_KIND_FILTERS,
  HELP_KIND_FILTER_LABEL,
  SEATS_EMPTY,
  asksOf,
  helpCountLine,
  helpCountLineShort,
  helpItemShown,
  helpTotals,
  seatStageCounts,
  wantsHelp,
} from "@openproduct-web/app/help-wanted/seats";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const code = (file: string) =>
  readFileSync(resolve(APP_DIR, file), "utf-8")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const ASK = "ask_0123456789abcdef0123456789abcdef";

const publicAsk = (over: Partial<PublicAsk> = {}): PublicAsk => ({
  id: ASK,
  title: "Try it and tell us where you got stuck",
  tag: "test",
  timeLabel: "About 20 min",
  description: "Use the product for one real task.",
  crewGets: "Your notes",
  helperGets: "Credit on this page",
  audience: "anyone",
  slots: 10,
  prompt1: "What did you try?",
  prompt2: null,
  asksRating: true,
  replies: { kind: "open" },
  openedAt: "2026-12-01T00:00:00.000Z",
  ...over,
});

describe("AK-2 — which products Help wanted reads", () => {
  it("a product wants help when a seat is open or an ask is, and the counts are the catalogue's", () => {
    expect(wantsHelp({ roleOpeningCount: 0, openAskCount: 0 })).toBe(false);
    expect(wantsHelp({ roleOpeningCount: 1, openAskCount: 0 })).toBe(true);
    expect(wantsHelp({ roleOpeningCount: 0, openAskCount: 2 })).toBe(true);
    // A catalogue row that predates the count reads as no asks, not as a failure.
    expect(wantsHelp({ roleOpeningCount: 0 })).toBe(false);
    expect(
      helpTotals([
        { roleOpeningCount: 2, openAskCount: 1 },
        { roleOpeningCount: 0, openAskCount: 3 },
        { roleOpeningCount: 0, openAskCount: 0 },
      ]),
    ).toEqual({ seats: 2, asks: 4, products: 2 });
    expect(seatStageCounts([{ roleOpeningCount: 1, openAskCount: 2, stage: "idea" }, { roleOpeningCount: 0, openAskCount: 1, stage: "stage" }])).toEqual({
      all: 4,
      idea: 3,
      building: 0,
      stage: 1,
      production: 0,
    });
  });

  it("the title says asks and seats once there are asks, and the seats' own words while there are none", () => {
    expect(helpCountLine({ seats: 5, asks: 3, products: 4 })).toBe("3 open asks and 5 open seats across 4 products");
    expect(helpCountLine({ seats: 0, asks: 1, products: 1 })).toBe("1 open ask and 0 open seats across 1 product");
    expect(helpCountLine({ seats: 60, asks: 0, products: 30 })).toBe("60 open seats across 30 products");
    expect(helpCountLineShort({ seats: 5, asks: 3, products: 4 })).toBe("3 asks · 5 seats · 4 products");
    expect(helpCountLineShort({ seats: 1, asks: 0, products: 1 })).toBe("1 seat · 1 product");
    expect(SEATS_EMPTY).toBe("No product has an open seat or an ask right now.");
  });

  it("reads one document per product that wants help, in the Most active order, bounded", () => {
    const view = code("help-wanted/seats-view.tsx");
    expect(view).toContain('const everyHiring = orderBuilds(cards, "most-active").filter(wantsHelp);');
    expect(view).toContain("hiring.slice(0, SEAT_PRODUCT_LIMIT).map((card) => fetchPublicProfile(card.slug))");
    // Asks first, then seats, each in the products' order: under All the
    // first ten hold the asks before a page of seats hides them.
    const asks = view.indexOf('...read.flatMap((card, index) => asksOf(card, documents[index]?.asks ?? [])');
    const seats = view.indexOf('...read.flatMap((card, index) => seatsOf(card, documents[index]?.roleOpenings ?? [])');
    expect(asks).toBeGreaterThan(-1);
    expect(seats).toBeGreaterThan(asks);
    expect(view).toContain("const read = hiring.slice(0, SEAT_PRODUCT_LIMIT);");
    // No session, no query string: the same bytes for every visitor (I6).
    for (const file of ["help-wanted/seats-view.tsx", "help-wanted/ask-card.tsx", "help-wanted/page.tsx", "help-wanted/stage/[stage]/page.tsx"]) {
      expect([file, /searchParams|cookies\(|headers\(|readSession|force-dynamic|useOverlay/.test(code(file))]).toEqual([file, false]);
    }
  });
});

describe("AK-2 — an ask on Help wanted", () => {
  it("carries what the public document says about it, the floored count included, and nothing more", () => {
    const product = { slug: "ackstack", thumbnail: null, stage: "stage" };
    const [ask] = asksOf(product, [publicAsk({ replies: { kind: "counted", replies: 4 } })]);
    expect(ask).toEqual({
      id: ASK,
      title: "Try it and tell us where you got stuck",
      tag: "test",
      timeLabel: "About 20 min",
      audience: "anyone",
      slots: 10,
      replies: { kind: "counted", replies: 4 },
      product: { slug: "ackstack", thumbnail: null, stage: "stage" },
    });
    // The brief and the questions are the Asks tab's to show.
    expect(Object.keys(ask!)).not.toEqual(expect.arrayContaining(["description", "prompt1", "crewGets"]));
    // A closed ask, if one ever reached the page, is not listed.
    expect(asksOf(product, [{ ...publicAsk(), status: "closed" }])).toEqual([]);
    expect(asksOf({ ...product, stage: "nonsense" }, [publicAsk()])[0]?.product.stage).toBeNull();
  });

  it("draws the ask's own marks and its floored count, and links to its row on the Asks tab", () => {
    const card = code("help-wanted/ask-card.tsx");
    expect(card).toContain('import { AskDisc, TagChip } from "../[slug]/asks/ask-bits";');
    expect(card).toContain("<AskDisc ask={ask} size={48} />");
    expect(card).toContain("<TagChip tag={ask.tag} />");
    // FLOORED, never a raw count: the contract's short fact, and its sentence.
    expect(card).toContain("const short = askCountShort(ask);");
    expect(card).toContain("title={askCountLine(ask) ?? undefined}");
    expect(card).not.toMatch(/replies\.replies|replyCount/);
    expect(card).toContain("<AppLink href={askRowHref(ask.product.slug, ask.id)} data-ask-help");
    expect(card).toContain("Help with this");
    expect(askRowHref("ackstack", ASK)).toBe(`/ackstack/asks#ask-${ASK}`);
    // Not a ticket and not teal: teal is the seat's colour.
    expect(card).not.toMatch(/BTN_SEAT|SEAT_RING|text-seat|"use client"/);
  });
});

describe("AK-2 — the type and tag filter is the list's own state", () => {
  it("offers All, Asks and Seats; a tag is an ask's, so a tag hides the seats", () => {
    expect([...HELP_KIND_FILTERS]).toEqual(["all", "asks", "seats"]);
    expect(HELP_KIND_FILTER_LABEL).toEqual({ all: "All", asks: "Asks", seats: "Seats" });
    const seat = { kind: "seat" } as const;
    const test = { kind: "ask", tag: "test" } as const;
    const grow = { kind: "ask", tag: "grow" } as const;
    const shown = (kind: (typeof HELP_KIND_FILTERS)[number], tag: (typeof ASK_TAGS)[number] | "all") =>
      [seat, test, grow].map((item) => helpItemShown(item, kind, tag));
    expect(shown("all", "all")).toEqual([true, true, true]);
    expect(shown("asks", "all")).toEqual([false, true, true]);
    expect(shown("seats", "all")).toEqual([true, false, false]);
    expect(shown("all", "test")).toEqual([false, true, false]);
    expect(shown("asks", "grow")).toEqual([false, false, true]);
    // Under Seats the tag is not asked.
    expect(shown("seats", "test")).toEqual([true, false, false]);
  });

  it("starts at All in the server's render, takes only types from the contracts, and filters with `hidden`", () => {
    const list = code("help-wanted/seat-list.tsx");
    expect(list).toContain('const [kind, setKind] = React.useState<HelpKindFilter>("all");');
    expect(list).toContain('const [tag, setTag] = React.useState<AskTag | "all">("all");');
    expect(list).toContain('import type { AskTag } from "@openproduct/contracts";');
    expect(list.match(/from "@openproduct\/contracts"/g)).toHaveLength(1);
    expect(list).toContain("aria-pressed={kind === option}");
    expect(list).toContain("aria-pressed={tag === option.tag}");
    // Drawn only when there is an ask to filter: a page of seats is the page it was.
    expect(list).toContain('const filters = kinds.some((item) => item.kind === "ask");');
    // The tags' words come from the server, in the contract's order.
    const view = code("help-wanted/seats-view.tsx");
    expect(view).toContain("const TAG_OPTIONS = ASK_TAGS.map((tag) => ({ tag, label: ASK_TAG_LABELS[tag] }));");
    expect(view).toContain("<SeatList key={stage} items={items} tags={TAG_OPTIONS}>");
  });
});
