// Forty-four pixels, where the pointer is a finger (openproduct-worldclass FR2).
//
// The audit's P0·05 ends with *"several links 14–22px tall against the 44px
// minimum"*, and a census over twelve routes at 375px found between eight and
// forty-four targets under it on every one of them.
//
// THE MEASUREMENT LIVES IN A BROWSER AND CANNOT LIVE HERE. Target size is a
// property of the rendered box, and the box depends on the stylesheet, the
// viewport and the font — none of which this lane can see. `tools/target-size
// .mjs` is the pass the milestone's done-when asks for; what THIS file holds
// is the machinery that pass measures, so a regression fails in CI rather
// than the next time somebody remembers to open a phone.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(__dirname, "../../../web");
const CSS = readFileSync(resolve(WEB, "src/styles/globals.css"), "utf-8");
const read = (file: string) => readFileSync(resolve(WEB, "src/app", file), "utf-8");

/** The `@media (max-width: 639.98px)` block that carries FR2's floor. */
const floorBlock = (() => {
  const at = CSS.indexOf("FORTY-FOUR PIXELS");
  if (at === -1) throw new Error("FR2's rule is not in globals.css");
  const open = CSS.indexOf("@media", at);
  let depth = 0;
  for (let i = CSS.indexOf("{", open); i < CSS.length; i += 1) {
    if (CSS[i] === "{") depth += 1;
    else if (CSS[i] === "}") {
      depth -= 1;
      if (depth === 0) return CSS.slice(open, i + 1);
    }
  }
  throw new Error("FR2's media query is not closed");
})();

describe("one rule, not two hundred class names", () => {
  it("puts the floor on the control elements themselves", () => {
    // This is not a design decision per control — it is a property of the
    // pointer. Every button, summary, select, input and textarea on this site
    // is something a person aims at and presses; none of them is prose. Two
    // hundred call sites would each have to remember the floor, and each be a
    // place to forget it.
    for (const element of ["button", "summary", "select", "textarea", '[role="button"]']) {
      expect(floorBlock).toContain(element);
    }
    expect(floorBlock).toContain('input:not([type="hidden"])');
  });

  it("uses min-height, which is what makes it work without touching a component", () => {
    // An element with `height: 36px` and `min-height: 44px` is used at 44 —
    // min-height clamps height, so every `h-[36px]` in the design survives
    // above `sm` and is lifted below it.
    expect(floorBlock).toMatch(/min-height:\s*44px/);
    expect(floorBlock).toMatch(/min-width:\s*44px/);
  });

  it("applies only where the pointer is a finger", () => {
    expect(floorBlock.startsWith("@media (max-width: 639.98px)")).toBe(true);
  });

  it("does NOT put the floor on every anchor", () => {
    // `a` is the one element that is both a control and a word: a footer's
    // row of destinations and a word in the middle of a sentence are the same
    // tag, and only the call site knows which. Forcing 44px on an inline link
    // would put a 44px line box in the middle of a paragraph — the fix would
    // be worse than the finding, and WCAG 2.5.5 exempts it for that reason.
    expect(floorBlock).not.toMatch(/^\s*a,/m);
    expect(floorBlock).not.toMatch(/^\s*a\s*\{/m);
  });

  it("gives a call site a way to say 'this one is a control'", () => {
    expect(floorBlock).toMatch(/\.tap\s*\{/);
    expect(floorBlock).toMatch(/\.tap-h\s*\{/);
  });
});

describe("the row is the target, not the twenty pixels of its title", () => {
  // A 44px floor on a row title would have made every row 24px taller for a
  // target still smaller than the row it sits in. The title's `::after` is
  // stretched over the whole `<li>` instead, so the 76px row is what a finger
  // presses.
  it.each(["feed/row-shell.tsx"])("%s stretches the title", (file) => {
    const source = read(file);
    expect(source).toContain("after:absolute after:inset-0");
    // `relative` on the `<li>` is what the stretch is measured against.
    // Attribute-order-agnostic: FR4 put `data-keyrow` in front of it.
    expect(source).toMatch(/<li[^>]*className="relative /);
  });

  it.each(["feed/row-shell.tsx"])(
    "%s keeps the controls above the stretch",
    (file) => {
      // Without `z-10` the vote box, the comment box and the topic links stop
      // being their own controls and every press on them opens the listing.
      expect(read(file).match(/relative z-10/g)?.length).toBeGreaterThanOrEqual(2);
    },
  );

  it.each(["feed/row-shell.tsx"])(
    "%s stops linking the tagline to the place the title already goes",
    (file) => {
      // Two links with two different accessible names to one destination, in
      // one row. Once the title covers the row the second is under the
      // stretch and unreachable anyway; a paragraph is what it always was.
      const source = read(file);
      expect(source).toMatch(/tagline \? \(\s*<p className="m-0 mt-\[(?:2|10)px\]/);
      expect(source).not.toMatch(/<AppLink href=\{href\} className="mt-\[2px\]/);
    },
  );
});

describe("a product's card: one name, and its two controls are their own", () => {
  const strip = (file: string) =>
    read(file)
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
  const card = strip("feed/product-card.tsx");

  it("the name is the link, and the picture beside it is the same place for a pointer", () => {
    // The two are one destination. The picture is the big thing a finger
    // lands on, and it is out of the tab order and the accessibility tree, so
    // a keyboard and a screen reader meet each product once.
    expect(card).toContain("const page = `/${card.slug}`;");
    expect(card.match(/href=\{page\}/g)).toHaveLength(2);
    expect(card).toMatch(/<AppLink\s+href=\{page\}\s+tabIndex=\{-1\}\s+aria-hidden="true"/);
    expect(card).toMatch(/<h2[^>]*>\s*<AppLink href=\{page\}/);
    // The pitch is a paragraph, not a second link; nothing is stretched over
    // the controls.
    expect(card).toMatch(/card\.tagline \? <p /);
    expect(card).not.toContain("after:absolute after:inset-0");
  });

  it("the help link and Follow are 40px, and 44px on a phone", () => {
    expect(card).toMatch(/data-product-help\s+className=\{`tap-h inline-flex min-h-\[40px\][^`]*max-sm:min-h-\[44px\]/);
    expect(read("feed/follow-product.tsx")).toContain('"h-[40px] px-[17px] text-[14px] max-sm:h-[44px]"');
  });

  it("the sort's options are 36px in the track, and 44px on a phone", () => {
    expect(read("feed/sort-control.tsx")).toMatch(/className=\{`inline-flex min-h-\[36px\][^`]*max-sm:min-h-\[44px\]/);
  });

  it("a filter, its button and the search box are 44px on a phone", () => {
    const filters = read("ui/filter-chip.ts");
    expect(filters).toMatch(/export const CHIP =\s*"inline-flex min-h-\[40px\][^"]*max-sm:min-h-\[44px\]"/);
    expect(filters).toMatch(/export const SEARCH_FIELD =\s*"flex h-\[44px\]/);
    for (const file of ["feed/product-list.tsx", "feed/products-stage.tsx", "help-wanted/help-list.tsx"]) {
      expect([file, read(file).includes("className={`${CHIP} ")]).toEqual([file, true]);
    }
  });

  it("the row under a card is 40px buttons, 44px on a phone, and so are a card's own acts", () => {
    const comment = strip("ui/card-actions.tsx");
    expect(comment).toMatch(/h-\[40px\] min-w-\[40px\][^`]*max-sm:h-\[44px\] max-sm:min-w-\[44px\]/);
    const share = strip("ui/share-button.tsx");
    expect(share.match(/h-\[40px\]/g)).toHaveLength(2);
    expect(share).toMatch(/h-\[40px\] w-\[40px\][^"]*max-sm:h-\[44px\] max-sm:w-\[44px\]/);
    expect(share).toMatch(/h-\[40px\] min-w-\[40px\][^"]*max-sm:h-\[44px\] max-sm:min-w-\[44px\]/);
    expect(strip("posts/reaction-control.tsx").match(/h-\[40px\] w-\[40px\][^`]*max-sm:h-\[44px\] max-sm:w-\[44px\]/g)).toHaveLength(2);
    // A help item's act: a word on Home, a round arrow elsewhere.
    const help = strip("help/help-card.tsx");
    expect(help).toMatch(/data-help-act\s+className=\{`ml-auto inline-flex h-\[40px\][^`]*max-sm:h-\[44px\]/);
    expect(help).toMatch(/title=\{act\}\s+className=\{`absolute [^`]*grid h-\[44px\] w-\[44px\]/);
    // A post that asks for help offers it at the same size.
    expect(strip("posts/post-card.tsx")).toMatch(/className=\{`inline-flex h-\[40px\] shrink-0[^`]*max-sm:h-\[44px\]/);
  });

  it("a help card's link to its product is 44px on a phone", () => {
    // The logo beside it is out of the tab order, so this is the one link to
    // the product somebody using a switch or a keyboard has, and a word on a
    // line of its own is a target, not a word in a sentence.
    const link = /<AppLink href=\{product\} className=\{`([^`]*)`\}>/.exec(strip("help/help-card.tsx"))?.[1] ?? "";
    expect(link).toContain("font-medium");
    expect(link).toMatch(/\btap(-h)?\b|max-sm:min-h-\[44px\]/);
  });

  it("a product in a side card is 44px on a phone, where the product page still draws one", () => {
    // Home and Products hide the column below 1100px; a product's page puts
    // Similar products under its tabs instead.
    const link = /className=\{`(truncate font-semibold[^`]*)`\}/.exec(strip("feed/side-cards.tsx"))?.[1] ?? "";
    expect(link).not.toBe("");
    // The name's link covers its whole two-line row (36px), and 4px either
    // side of it on a phone.
    expect(link).toContain("after:inset-0");
    expect(link).toContain("max-sm:after:-inset-y-1");
  });
});

describe("the standalone links that had to be told", () => {
  // Each of these was measured under 44px by the pass and is a destination
  // rather than a word in a sentence: a footer's row, a row of formula ids,
  // an avatar, a range pill, a card's title.
  it.each([
    // (The build tile's category link and the strip's formula caption left
    // with OPR1: the product card's controls state their own heights, held
    // by the describe above.)
    // Three since AG0: the route rows are links now, and the one that carries
    // the floor is the anchor inside the table cell.
    // QE3 — five: the two standalone route links under the API section, told.
    // OO4 — seven: the runbook link beside the checks and the changelog.
    // openproduct-calm-pages CP4 — eight: the summary that opens the full
    // list of formulas.
    ["docs/page.tsx", 8],
    ["docs/formulas/page.tsx", 2],
    // OO4 — three: every phase row's "What to do when this is stale →".
    // Redesign — two: the breadcrumb gave way to the docs tab strip, which
    // lives in `docs/docs-nav.tsx` and carries the floor there.
    ["docs/checks/page.tsx", 2],
    ["digest/page.tsx", 2],
  ])("%s carries the floor on %i of them", (file, count) => {
    expect(read(file).match(/\btap(-h)?\b/g)?.length).toBe(count);
  });

  it("shell/site-footer.tsx carries the floor on every link it renders", () => {
    // It was seven links, each wearing `tap` by hand (five at AG0, six at
    // OB1, seven at CL2). Since openproduct-redesign OPR1 the footer maps a
    // list (`FOOTER_LINKS`), so the floor is ONE class string that both
    // kinds of link take — a link added to the list cannot arrive without it.
    const footer = read("shell/site-footer.tsx")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect(footer).toMatch(/const link = "tap /);
    expect(footer).toContain("FOOTER_LINKS.map");
    const anchors = footer.match(/<(?:a|AppLink)\b[^>]*>/g) ?? [];
    expect(anchors.length).toBe(2);
    for (const anchor of anchors) expect(anchor).toContain("className={link}");
  });

  it("the chrome's own controls are 40px in the header and 44px on a phone", () => {
    const strip = (file: string) =>
      read(file)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
    // The Activity bell: a 40px disc in the header. On a phone it is not
    // displayed — Activity is a 54px tab there.
    const bell = strip("shell/notification-bell.tsx");
    expect(bell).toMatch(/relative grid h-\[40px\] w-\[40px\] shrink-0 place-items-center rounded-full/);
    expect(bell).toContain("max-sm:hidden");
    expect(strip("shell/section-bar.tsx")).toContain("min-h-[54px]");
    // The profile control: 40px, and 44px on a phone, in BOTH branches (the
    // sign-in disc and the account disc).
    const chip = strip("shell/account-chip.tsx");
    const discs = chip.match(/grid h-\[40px\] w-\[40px\][^"]*/g) ?? [];
    expect(discs.length).toBe(2);
    for (const disc of discs) {
      expect(disc).toContain("rounded-full");
      expect(disc).toContain("max-sm:h-[44px] max-sm:w-[44px]");
    }
    // The phone's search field and the mark's link: 44px.
    const bar = strip("shell/top-panel.tsx");
    expect(bar).toMatch(/aria-label="Search"\s+className="[^"]*min-h-\[44px\]/);
    expect(bar).toMatch(/max-sm:min-h-\[44px\] max-sm:min-w-\[44px\]/);
    // openproduct-left-rail LR2: the sections are the rail's rows, each a
    // 44px hit area at every width; the menu button that opens the rail is
    // 40px, 44px on a phone.
    expect(strip("shell/side-rail.tsx")).toMatch(/flex min-h-\[44px\] items-center gap-3/);
    expect(strip("shell/rail-toggle.tsx")).toMatch(/h-\[40px\] w-\[40px\][^"]*max-sm:h-\[44px\] max-sm:w-\[44px\]/);
    // The account menu's rows: 40px, 44px on a phone.
    expect(chip).toMatch(/flex min-h-\[40px\] items-center[^"]*max-sm:min-h-\[44px\]/);
    // The search card's rows are 44px and its chevron 40px (desktop only).
    const card = strip("shell/palette-panel.tsx");
    expect(card).toContain("min-h-[44px]");
    expect(card).toMatch(/grid h-\[40px\] w-\[40px\]/);
  });

  it.each([
    "shell/top-panel.tsx",
    "topics/page.tsx",
    "collections/page.tsx",
    "submit/page.tsx",
    "[slug]/product-page.tsx",
  ])("%s carries it too", (file) => {
    expect(read(file)).toMatch(/\btap(-h)?\b|max-sm:min-w-\[44px\]/);
  });
});
