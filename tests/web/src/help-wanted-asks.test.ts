// Help wanted: every ask, poll and open seat in one list (RD-3).
//
// What is pinned here: the page is one public read and one cacheable document
// with no session and no query string; what an item is, it is on every
// surface, because one card draws it; what the search box and the filters
// keep (pure, in `help/help-view.ts`); and that the filters are the list's own
// state, closed until asked for and starting at everything. The components
// are pinned from source, as the rest of this lane does.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ASK_TAGS, HELP_KINDS, helpCensus, helpItemPath, type HelpItem } from "@openproduct/contracts";

import { askRowHref } from "@openproduct-web/app/[slug]/asks/asks-view";
import {
  HELP_EMPTY,
  HELP_NONE_MATCH,
  HELP_TIMES,
  NO_HELP_FILTERS,
  filterHelp,
  helpActionLabel,
  helpFiltersOn,
  helpFoundLine,
  helpKindOnShare,
  helpOfProduct,
  helpShareFacts,
  helpShareText,
  helpTimeLine,
  helpTitle,
  productOfHash,
} from "@openproduct-web/app/help/help-view";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const code = (file: string) =>
  readFileSync(resolve(APP_DIR, file), "utf-8")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const id = (prefix: "ask" | "opr", n: number) => `${prefix}_${String(n).padStart(32, "0")}`;

const item = (over: Partial<HelpItem> = {}): HelpItem => ({
  id: id("ask", 1),
  kind: "ask",
  product: { slug: "ackstack", name: "ackstack", stage: "building", tagline: "Send policies.", logo: null },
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
  poll: null,
  joinLinkRef: null,
  threadId: null,
  commentCount: 0,
  at: "2026-12-01T00:00:00.000Z",
  ...over,
});

const FREEPLOY = { slug: "freeploy", name: "freeploy", stage: "production", tagline: null, logo: null } as const;
const TRY = item();
const POLL = item({ id: id("ask", 2), kind: "poll", title: "Poll: which price reads best?", tag: "product", timeLabel: "1 min", description: null, poll: { choices: ["Monthly", "Yearly"], votes: 3 } });
const GROW = item({ id: id("ask", 3), product: FREEPLOY, title: "Introduce us to one team", tag: "grow", timeLabel: "1 to 2 hours" });
const SEAT = item({ id: id("opr", 4), kind: "seat", product: FREEPLOY, title: "Frontend contributor", tag: null, timeLabel: "5 hours a week", joinLinkRef: "tok_abc" });
const ALL = [TRY, POLL, GROW, SEAT];
const ids = (items: readonly HelpItem[]) => items.map((entry) => entry.id);

describe("the page is one public read and one document", () => {
  it("draws the list the API gives, in its order, and says so when it could not be read", () => {
    const view = code("help-wanted/seats-view.tsx");
    expect(view.match(/await fetch\w*\(/g)).toEqual(["await fetchHelp("]);
    expect(view).toContain("<HelpList key={stage} items={atSeatStage(items, stage)} />");
    expect(view).toMatch(/if \(items === null\) \{\s*return \(\s*<FailurePanel/);
    // The mix that keeps one crew from having the top of the page is core's;
    // the page sorts nothing.
    expect(view + code("help-wanted/help-list.tsx")).not.toMatch(/\.sort\(\(/);
    // The three kinds are told apart by a word, never dropped for want of one.
    expect([...HELP_KINDS]).toEqual(["ask", "poll", "seat"]);
  });

  it("reads no session and no query string, so it is the same bytes for every visitor (I6)", () => {
    for (const file of ["help-wanted/seats-view.tsx", "help-wanted/page.tsx", "help-wanted/stage/[stage]/page.tsx"]) {
      expect([file, /searchParams|cookies\(|headers\(|readSession|force-dynamic|useOverlay/.test(code(file))]).toEqual([file, false]);
    }
    for (const file of ["help-wanted/page.tsx", "help-wanted/stage/[stage]/page.tsx"]) {
      expect([file, /^export const revalidate = 60;$/m.test(code(file))]).toEqual([file, true]);
    }
  });

  it("counts asks and seats across products, with the polls among the asks", () => {
    expect(helpCensus(ALL)).toBe("3 asks and 1 open seat across 2 products");
    expect(helpCensus([TRY])).toBe("1 ask across 1 product");
    expect(helpCensus([SEAT])).toBe("1 open seat across 1 product");
    expect(helpCensus([])).toBe("Nothing open right now");
    expect(helpFoundLine(1)).toBe("1 thing to help with");
    expect(helpFoundLine(23)).toBe("23 things to help with");
    // An empty list and a filter that matches nothing are different answers.
    expect(HELP_EMPTY).not.toBe(HELP_NONE_MATCH);
  });
});

describe("one card says what an item is, wherever it is met", () => {
  const card = code("help/help-card.tsx");

  it("is the card on Home, on Help wanted, on the product's tabs and on the item's own page", () => {
    for (const file of ["feed/feed-cards.tsx", "help-wanted/help-list.tsx", "[slug]/product-page.tsx", "[slug]/help/[id]/page.tsx"]) {
      expect([file, code(file).includes("<HelpCard ")]).toEqual([file, true]);
    }
  });

  it("says whose it is, its kind in a word, what it asks for, how long it takes and which skill", () => {
    const order = ["{item.product.name}", "<KindPill kind={item.kind}", "<Heading ", "Skill: {ASK_TAG_LABELS[item.tag]}", "{time ? <span>{time}</span> : null}", "{spots ? <span>{spots}</span> : null}"].map(
      (mark) => card.indexOf(mark, card.indexOf("<article")),
    );
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(card).toContain("{HELP_KIND_LABELS[kind]}");
    expect(card).toContain("aria-label={`${HELP_KIND_LABELS[item.kind]} from ${item.product.name}: ${title}`}");
    // A poll's title without the word its kind already says.
    expect(helpTitle(POLL)).toBe("Which price reads best?");
    expect(helpTitle({ kind: "poll", title: "Poll:" })).toBe("Poll:");
    expect(helpTitle({ kind: "ask", title: "Poll: our users" })).toBe("Poll: our users");
    // The time is the maker's own words, or nothing.
    expect(helpTimeLine(TRY)).toBe("About 20 min");
    expect(helpTimeLine({ kind: "ask", timeLabel: "  " })).toBeNull();
    expect(helpTimeLine({ kind: "ask", timeLabel: null })).toBeNull();
  });

  it("opens over the page, and is a link to the item's own address without a script or with a modifier key", () => {
    expect(helpItemPath("ackstack", TRY.id)).toBe(`/ackstack/help/${TRY.id}`);
    expect(card).toContain("const page = helpItemPath(item.product.slug, item.id);");
    expect(card).toMatch(/<AppLink href=\{page\} onClick=\{press\} aria-haspopup="dialog" data-help-open/);
    expect(card).toContain("if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;");
    // The act names the item for a reader who meets it out of its card.
    expect(card.match(/data-help-act/g)).toHaveLength(2);
    expect(card).toMatch(/<span className="sr-only">: \{title\}<\/span>/);
    expect(card).toMatch(/<span className="sr-only">\s*\{act\}: \{title\}\s*<\/span>/);
    expect(HELP_KINDS.map((kind) => helpActionLabel(kind))).toEqual(["Help with this", "Vote", "See the role"]);
    // The arrow is 44px at every width, and Home's word is 44px on a phone.
    expect(card).toMatch(/className=\{`absolute right-6 top-\[22px\] grid h-\[44px\] w-\[44px\]/);
    expect(card).toMatch(/className=\{`ml-auto inline-flex h-\[40px\][^`]*max-sm:h-\[44px\]/);
    // An inbox row about one ask still lands on its row of the product's tab.
    expect(askRowHref("ackstack", TRY.id)).toBe(`/ackstack/asks#ask-${TRY.id}`);
  });

  it("is shared in words that say what is asked and by whom, and never who answered", () => {
    expect(helpShareText(TRY)).toBe("ackstack is looking for help: Try it and tell us where you got stuck");
    expect(helpShareText(POLL)).toBe("ackstack is asking: Which price reads best?");
    expect(helpShareText(SEAT)).toBe("freeploy has an open seat: Frontend contributor");
    expect(HELP_KINDS.map((kind) => helpKindOnShare(kind))).toEqual(["Help wanted", "Poll", "Open seat"]);
    expect(helpShareFacts(TRY)).toMatch(/^About 20 min · Skill: \w+$/);
    expect(helpShareFacts({ kind: "seat", tag: null, timeLabel: null })).toBe("");
  });
});

describe("what the search box and the filters keep", () => {
  const keep = (change: Partial<typeof NO_HELP_FILTERS>) => ids(filterHelp(ALL, { ...NO_HELP_FILTERS, ...change }));

  it("keeps everything, in the list's own order, until a filter is on", () => {
    expect(keep({})).toEqual(ids(ALL));
    expect(helpFiltersOn(NO_HELP_FILTERS)).toBe(0);
  });

  it("narrows by kind, by skill and by product, and a skill hides the seats, which carry none", () => {
    expect(keep({ kind: "ask" })).toEqual([TRY.id, GROW.id]);
    expect(keep({ kind: "poll" })).toEqual([POLL.id]);
    expect(keep({ kind: "seat" })).toEqual([SEAT.id]);
    expect(keep({ tag: "grow" })).toEqual([GROW.id]);
    for (const tag of ASK_TAGS) expect(keep({ tag })).not.toContain(SEAT.id);
    expect(keep({ product: "freeploy" })).toEqual([GROW.id, SEAT.id]);
    expect(keep({ product: "freeploy", kind: "seat" })).toEqual([SEAT.id]);
    expect(keep({ product: "nobody" })).toEqual([]);
  });

  it("narrows by the time a reader has, and leaves out what never said how long it takes", () => {
    expect([...HELP_TIMES]).toEqual([0, 5, 15, 30]);
    expect(keep({ time: 5 })).toEqual([POLL.id]);
    expect(keep({ time: 30 })).toEqual([TRY.id, POLL.id]);
    // A seat is hours a week, not a sitting.
    for (const time of HELP_TIMES.filter((minutes) => minutes > 0)) expect(keep({ time })).not.toContain(SEAT.id);
    const unsaid = item({ id: id("ask", 9), timeLabel: null });
    expect(filterHelp([unsaid], { ...NO_HELP_FILTERS, time: 30 })).toEqual([]);
    expect(filterHelp([unsaid], NO_HELP_FILTERS)).toEqual([unsaid]);
  });

  it("searches the product, the title and the brief, in any case", () => {
    expect(keep({ query: " STUCK " })).toEqual([TRY.id]);
    expect(keep({ query: "freeploy" })).toEqual([GROW.id, SEAT.id]);
    expect(keep({ query: "real task" })).toEqual([TRY.id, GROW.id, SEAT.id]);
    expect(keep({ query: "nothing like it" })).toEqual([]);
  });

  it("counts the filters that are on for the button, and not the search box, which says for itself", () => {
    expect(helpFiltersOn({ ...NO_HELP_FILTERS, query: "stuck" })).toBe(0);
    expect(helpFiltersOn({ kind: "ask", tag: "test", time: 15, product: "ackstack", query: "" })).toBe(4);
  });

  it("takes one product from a link, by a name that is one", () => {
    // From "3 ways to help" on a product's card. A fragment, so the page
    // stays one document.
    expect(helpOfProduct("ackstack")).toBe("/help-wanted#product-ackstack");
    expect(productOfHash("#product-ackstack")).toBe("ackstack");
    for (const stray of ["", "#", "#product-", "#ackstack", "#product-a/b", "#product-<b>", `#product-${"x".repeat(65)}`]) {
      expect([stray, productOfHash(stray)]).toEqual([stray, null]);
    }
  });
});

describe("the filters are the list's own state", () => {
  const list = code("help-wanted/help-list.tsx");

  it("starts at everything, with the filters closed, in the server's render", () => {
    expect(list).toContain("const [filters, setFilters] = React.useState<HelpFilters>(NO_HELP_FILTERS);");
    expect(list).toContain("const [open, setOpen] = React.useState(false);");
    // The fragment is read after load, and only for a product that is listed.
    expect(list).toMatch(/React\.useEffect\(\(\) => \{\s*const read = \(\) => \{\s*const product = productOfHash\(window\.location\.hash\);/);
    expect(list).toContain("if (product && items.some((item) => item.product.slug === product))");
    // Every item was sent with the page: a filter asks nobody.
    expect(list).not.toMatch(/fetch\(|useOverlay|document\.cookie|localStorage|sessionStorage/);
  });

  it("says how many are on, how many it found, and offers one way back to all of them", () => {
    expect(list).toContain("aria-expanded={open}");
    expect(list).toContain('aria-controls="help-filters"');
    expect(list).toContain('<div id="help-filters" hidden={!open}');
    expect(list).toContain("{on > 0 ? <span className={CHIP_COUNT}>{on}</span> : null}");
    expect(list).toMatch(/<p role="status"[^>]*data-help-found>\s*\{helpFoundLine\(found\.length\)\}/);
    expect(list).toMatch(/\{narrowed \? \(\s*<button type="button" onClick=\{clear\}/);
    expect(list).toContain("{HELP_NONE_MATCH}");
  });

  it("is pressed buttons in named groups, with every skill the contract has", () => {
    expect(list).toContain("aria-pressed={on}");
    expect(list).toContain('role="group" aria-label="Show"');
    expect(list).toContain('role="group" aria-label="I can help with"');
    expect(list).toContain("{ASK_TAGS.map((tag) => (");
    expect(list).toContain('<label htmlFor="help-search" className="sr-only">');
    // 40px, 44px on a phone, and 16px type so a phone does not zoom.
    const chip = code("ui/filter-chip.ts");
    expect(chip).toMatch(/export const CHIP =\s*"[^"]*min-h-\[40px\][^"]*max-sm:min-h-\[44px\]"/);
    expect(chip).toMatch(/export const SEARCH_INPUT =\s*"[^"]*text-\[16px\]/);
  });

  it("draws the first cards and adds the rest on the way down, with a button that does the same", () => {
    expect(list).toContain("{found.slice(0, drawn).map((item) => (");
    expect(list).toContain("useAhead(end, found.length > drawn, more);");
    expect(list).toMatch(/\{found\.length > drawn \? \([\s\S]*?<button type="button" onClick=\{more\}[\s\S]*?Show more/);
    // A product's own tab holds every one of its items, whatever this draws.
    const page = code("[slug]/product-page.tsx");
    expect(page.slice(page.indexOf("function HelpTab("), page.indexOf("function CrewTab("))).toContain("{help.map((item) => (");
  });
});
