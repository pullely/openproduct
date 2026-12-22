// The build page body (openproduct-calm-pages CP2).
//
// What is pinned: the reading column's sections take the tile's radius and
// room and share one heading size (CP-R4); a section with nothing in it takes
// no panel, and a tab with nothing in it says so once (CP-R3); the maker's own
// words run at a reading measure (CP-R5); and the build's forum page takes the
// same section shape.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const code = (file: string) =>
  readFileSync(resolve(APP_DIR, file), "utf-8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("sections a reader can find (CP-R4)", () => {
  it("the section card is the bordered card with the board's room (LR1)", () => {
    // A 16px radius, a 1px border, no shadow, `20px 22px` inside and 14px on
    // a phone — one string, in `ui/design.ts`, and the page's sections add
    // only the room an anchored heading needs under the site's header.
    expect(code("ui/design.ts")).toContain(
      'export const BOARD_CARD = "rounded-[16px] border border-border bg-card px-[22px] py-5 max-sm:p-[14px]";',
    );
    expect(code("[slug]/sections.ts")).toContain("export const SECTION_CARD = `${BOARD_CARD} scroll-mt-[80px]`;");
    expect(code("[slug]/sections.ts")).not.toMatch(/\bborder\b|shadow/);
    // The product page's reading cards are the same card.
    expect(code("[slug]/product-page.tsx")).toMatch(
      /const TAB_CARD =\s*"flex flex-col gap-3 rounded-\[16px\] border border-border bg-card px-\[22px\] py-5 [^"]*scroll-mt-\[80px\]";/,
    );
  });

  it("every section of a product's reading column heads at one size, 18px", () => {
    // Milestones, What changed and Launches are cards of one column, so a
    // reader scanning it meets one heading size, whichever file draws it.
    const headOf = (source: string, id: string) => {
      const at = source.indexOf(`id="${id}"`);
      const classes = /className=(?:"([^"]*)"|\{`([^`]*)`\})/.exec(source.slice(at))!;
      return (classes[1] ?? classes[2]!).replace("${BOARD_CARD_TITLE}", boardTitle);
    };
    const design = code("ui/design.ts");
    const boardTitle = /export const BOARD_CARD_TITLE = "([^"]*)"/.exec(design)![1]!;
    const ladder = readFileSync(resolve(APP_DIR, "../../tailwind.config.mjs"), "utf-8");
    const cardTitle = /"card-title": \["(\d+)px"/.exec(ladder)![1]!;
    const sizeOf = (classes: string) => /text-\[(\d+)px\]/.exec(classes)?.[1] ?? (classes.includes("text-card-title") ? cardTitle : null);
    const page = code("[slug]/product-page.tsx");
    const shared = /<h2 id=\{id\} tabIndex=\{-1\} className="([^"]*)"/.exec(page)![1]!;
    expect({
      "TabHead (About, Milestones, Launches, Crew)": sizeOf(shared),
      Discussion: sizeOf(headOf(page, "discussion-heading")),
      "What changed": sizeOf(headOf(code("[slug]/changes.tsx"), "changed-heading")),
    }).toEqual({ "TabHead (About, Milestones, Launches, Crew)": "18", Discussion: "18", "What changed": "18" });
  });

  it("the forum's sections head at the shared card title", () => {
    const forum = code("[slug]/forum/page.tsx");
    expect(forum).toContain("BOARD_CARD_TITLE");
    expect(forum).not.toContain("H2_SECTION");
  });
});

describe("a section earns its panel (CP-R3)", () => {
  const page = code("[slug]/product-page.tsx");
  const side = code("[slug]/product-side.tsx");

  it("Built with and the crew render a card only when there is something in it", () => {
    expect(side).toMatch(/if \(entries\.length === 0\) return null;\s*return \(\s*<SideCard id="components" title="Built with"/);
    expect(page).toMatch(/\{profile\.maintainers\.length > 0 \? \(\s*<section id="crew"/);
    // The old `#makers` address still lands on the people.
    expect(page).toMatch(/<ul id="makers"[^>]*>\s*\{profile\.maintainers\.map/);
    for (const source of [page, side]) {
      expect(source).not.toContain("No components published.");
      expect(source).not.toContain("No makers listed yet.");
      expect(source).not.toContain("Stack not stated.");
    }
  });

  it("nothing changed folds too; no earlier snapshot is still absent", () => {
    expect(code("[slug]/changes.tsx")).toContain("if (changes === null || changes.length === 0) return null;");
    // OPR-3 — the About tab hands the section the document's changes and
    // adds nothing of its own when it draws nothing.
    expect(page).toContain("<Changes changes={profile.changes} now={now} />");
  });

  it("an empty tab says so once, where the content would be — there is no not-yet line (OPR-3)", () => {
    expect(page).not.toContain("data-not-yet");
    expect(page).not.toContain("Not yet on");
    for (const empty of [
      "Nothing written here yet.",
      "No milestones yet.",
      "No updates yet.",
      "Nothing to help with right now.",
      "No open seats right now.",
    ]) {
      expect([empty, page.split(empty).length - 1]).toEqual([empty, 1]);
    }
    // The anchors other pages link to are still on the page that has them.
    for (const [id, source] of [
      ['id="changed"', code("[slug]/changes.tsx")],
      ['id="components"', side],
      ['id="makers"', page],
    ] as const) {
      expect([id, source.includes(id)]).toEqual([id, true]);
    }
  });

  it("a read that failed is not said to be empty", () => {
    expect(page).toMatch(/\{posts === null \? \(\s*<p data-updates-failed/);
    expect(page).toMatch(/\{help === null \? \(\s*<p className=\{EMPTY\}>Couldn&rsquo;t load this just now\.<\/p>/);
    // The Crew tab's seats come from the same list, so "No open seats right
    // now." may only be said about a list that was read.
    const crew = page.slice(page.indexOf("function CrewTab("), page.indexOf("function CrewPerson("));
    expect(crew).toMatch(/help === null|help !== null/);
  });
});

describe("the maker's words have a measure (CP-R5)", () => {
  it("the About pitch is the site's 14px body, in its own line breaks, in at most 68ch", () => {
    expect(code("[slug]/sections.ts")).toContain(
      'export const SECTION_PROSE = "max-w-[68ch] text-[14px] leading-[1.55] text-foreground";',
    );
    const pitch = /<p className=(?:"([^"]*)"|\{`([^`]*)`\})>\{profile\.pitch\}<\/p>/.exec(code("[slug]/product-page.tsx"))!;
    const classes = pitch[1] ?? pitch[2]!;
    expect(classes).toContain("whitespace-pre-wrap");
    // The column is about 770px wide, which is well past a hundred characters
    // of 14px type, so the measure has to be the paragraph's own.
    expect([classes, /max-w-\[68ch\]|\$\{SECTION_PROSE\}/.test(classes)]).toEqual([classes, true]);
  });
});

describe("the build's forum page", () => {
  const forum = code("[slug]/forum/page.tsx");

  it("draws its comments in the section card", () => {
    expect(forum).toContain('<section aria-labelledby="forum-comments" className={SECTION_CARD}>');
  });

  it("says no threads once, rather than in a panel", () => {
    expect(forum).toContain("No threads about {profile.slug} yet.");
    expect(forum).not.toMatch(/border-t border-line px-5 py-6[^"]*">\s*No threads yet\./);
  });
});
