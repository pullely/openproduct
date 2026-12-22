// The product page's tabs (openproduct-worldclass-v2 PP2; rebuilt in
// openproduct-redesign OPR-3).
//
// PP2's answer to "no sub-nav" was an outline of anchors over one document.
// The redesign's boards draw tabs, and OPR-3 makes them real — as ADDRESSES:
// each tab is a route with its own cached document. What is pinned here:
//
//   - the product's stage picks the page (shipping or idea), and nothing else
//   - the tabs are links to cacheable views, one each, never client state
//   - an anchor another page still links to is forwarded to the tab it is on
//   - `j` and `k` still walk the open tab's sections
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { SECTION_ATTRIBUTE } from "@openproduct-web/app/[slug]/sections";
import {
  ANCHOR_TABS,
  PRODUCT_HOME_TAB,
  PRODUCT_TABS,
  PRODUCT_TABS_LABEL,
  PRODUCT_TAB_LABELS,
  forwardedAddress,
  productTabLinks,
  productTabPath,
  productUpdatesPagePath,
  tabForAnchor,
  updatesCursorOf,
} from "@openproduct-web/app/[slug]/tabs";
import { BINDINGS, KEYS_SHEET_NOTE, walksSections } from "@openproduct-web/app/ui/keys";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP = resolve(__dirname, "../../../web/src/app");
const read = (file: string) => readFileSync(resolve(APP, file), "utf-8");
const markupOf = (file: string) =>
  read(file)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const PAGE = "[slug]/product-page.tsx";
const TAB_ROUTES: Record<string, string> = {
  about: "[slug]/page.tsx",
  updates: "[slug]/updates/page.tsx",
  asks: "[slug]/asks/page.tsx",
  crew: "[slug]/crew/page.tsx",
  talk: "[slug]/talk/page.tsx",
};

describe("one address, one layout, at every stage (2026-12-02)", () => {
  it("draws the same page for every stage, from the public document, and off nothing about the visitor", () => {
    const page = markupOf(PAGE);
    const chooser = page.slice(page.indexOf("export async function ProductPage("), page.indexOf("function facetsOf("));
    expect(chooser).toContain("const read = await fetchListing(slug);");
    expect(chooser).not.toContain("IdeaPage");
    expect(chooser).toContain("return <ShippingPage read={read!} profile={profile} tab={tab} cursor={cursor} />;");
    // An idea's tab addresses are tabs like anyone's: no redirect to one page.
    expect(page).not.toContain("redirect(`/${profile.slug}`)");
    // Nothing else is consulted: no session, no cookie, no query.
    expect(chooser).not.toMatch(/cookies|headers|searchParams|session/i);
  });

  it("still 404s what is not there and still draws a tombstone for what was removed", () => {
    const page = markupOf(PAGE);
    expect(page).toContain("return <ListingTombstone tombstone={read.tombstone} />;");
    expect(page).toContain("if (!profile) notFound();");
  });
});

describe("the tabs are links to cacheable views", () => {
  it("is five tabs, in order — Help wanted between what changed and who is here (AK-1)", () => {
    // About first: a visitor meets what the product is before what changed.
    expect([...PRODUCT_TABS]).toEqual(["about", "updates", "asks", "crew", "talk"]);
    expect(PRODUCT_TABS.map((tab) => PRODUCT_TAB_LABELS[tab])).toEqual(["About", "Updates", "Help wanted", "Crew", "Talk"]);
    expect(PRODUCT_HOME_TAB).toBe("about");
    expect(PRODUCT_TABS_LABEL).toBe("Product sections");
  });

  it("gives every tab an address of its own, About being the product's", () => {
    expect(PRODUCT_TABS.map((tab) => productTabPath("ackstack", tab))).toEqual([
      "/ackstack",
      "/ackstack/updates",
      "/ackstack/asks",
      "/ackstack/crew",
      "/ackstack/talk",
    ]);
    const links = productTabLinks("ackstack", "crew");
    expect(links.map((link) => link.href)).toEqual(["/ackstack", "/ackstack/updates", "/ackstack/asks", "/ackstack/crew", "/ackstack/talk"]);
    expect(links.filter((link) => link.current).map((link) => link.tab)).toEqual(["crew"]);
  });

  it("has a route file behind every address, each a cached document that reads no query", () => {
    for (const tab of PRODUCT_TABS) {
      const file = TAB_ROUTES[tab]!;
      expect([file, existsSync(resolve(APP, file))]).toEqual([file, true]);
      const source = markupOf(file);
      expect([file, source.includes("export const revalidate = 60;")]).toEqual([file, true]);
      // Without `generateStaticParams` a dynamic segment is rendered per
      // request and goes out `no-store` (XP4).
      expect([file, /export async function generateStaticParams\(\) \{\s*return \[\];\s*\}/.test(source)]).toEqual([file, true]);
      expect([file, source.includes(`<ProductPage slug={slug} tab="${tab}" />`)]).toEqual([file, true]);
      expect([file, source.includes(`productMetadata(slug, "${tab}")`)]).toEqual([file, true]);
      expect([file, /searchParams|cookies\(|headers\(|"use client"/.test(source)]).toEqual([file, false]);
    }
  });

  it("pages the updates by address too: the cursor is in the path", () => {
    expect(productUpdatesPagePath("ackstack", "abc=")).toBe("/ackstack/updates/abc%3D");
    const route = markupOf("[slug]/updates/[cursor]/page.tsx");
    expect(route).toContain("export const revalidate = 60;");
    expect(route).toContain('<ProductPage slug={slug} tab="updates" cursor={updatesCursorOf(cursor)} />');
    expect(updatesCursorOf("abc%3D")).toBe("abc=");
    // A segment that does not decode is passed as it came.
    expect(updatesCursorOf("%E0%A4%A")).toBe("%E0%A4%A");
    expect(route).not.toContain("searchParams");
    // A later page is not a second copy of the product for a crawler.
    expect(route).toContain("robots: { index: false, follow: true }");
    const page = markupOf(PAGE);
    expect(page).toContain("cursor ? fetchProductPosts(slug, cursor) : Promise.resolve(null),");
    expect(page).toContain("href={productUpdatesPagePath(slug, posts.next)}");
    expect(page).not.toMatch(/[?&]cursor=/);
  });

  it("draws the row as a labelled landmark of links, the open one marked — no buttons, no state", () => {
    const page = markupOf(PAGE);
    const nav = page.slice(page.indexOf("<nav aria-label={PRODUCT_TABS_LABEL}"), page.indexOf("</nav>", page.indexOf("<nav aria-label={PRODUCT_TABS_LABEL}")));
    expect(nav.length).toBeGreaterThan(0);
    // Two tabs say how many there are, from the public documents: the same
    // numbers for every visitor, so the row caches with the page.
    expect(nav).toContain("{productTabLinks(slug, tab, { updates, asks: help?.length ?? 0 }).map((link) => (");
    expect(nav).toContain("{link.count !== null ? (");
    // A press keeps the reader where they are on the page.
    expect(nav).toMatch(/<AppLink\s+href=\{link\.href\}\s+scroll=\{false\}\s+aria-current=\{link\.current \? "page" : undefined\}/);
    expect(nav).toContain('link.current ? "bg-secondary font-semibold" : "font-medium hover:bg-page-hover"');
    expect(nav).not.toMatch(/<button|aria-pressed|onClick|role="tab"/);
    // A select that navigates on change is a change of context on input
    // (WCAG 3.2.2); the tabs are links.
    expect(page).not.toMatch(/<select/);
    // The page keeps no state at all: it is a server component.
    expect(page).not.toMatch(/useState|"use client"/);
  });

  it("reads on every tab what the row counts, and beyond that only what the open tab draws", () => {
    const page = markupOf(PAGE);
    // The two counts are on the row wherever the reader is, so their reads are
    // every tab's: the first page of posts, and the help list. Both are the
    // anonymous, cached reads other pages make.
    const reads = page.slice(page.indexOf("await Promise.all(["), page.indexOf("]);", page.indexOf("await Promise.all([")));
    expect(reads).toContain("fetchProductPosts(slug, null),");
    expect(reads).toContain("fetchHelp(),");
    // One more reading tab, one more read.
    expect(reads.match(/\bfetch\w+\(/g)).toEqual(["fetchPublicDirectory(", "fetchProductPosts(", "fetchProductPosts(", "fetchHelp(", "fetchDiscussion("]);
    expect(page).toContain('tab === "talk" ? fetchDiscussion(slug) : Promise.resolve(null),');
    for (const tab of PRODUCT_TABS) {
      expect([tab, page.includes(`{tab === "${tab}" ? `)]).toEqual([tab, true]);
    }
  });

  it("gives each tab its own title and canonical, and the product's own address the listing's", () => {
    const page = markupOf(PAGE);
    expect(page).toContain(
      "title: root ? listingTitle(profile.slug, profile.tagline) : `${PRODUCT_TAB_LABELS[tab]} · ${profile.slug}`,",
    );
    expect(page).toContain("canonical: `${apex}${productTabPath(profile.slug, tab)}`");
  });
});

describe("the old About address still arrives", () => {
  // About was `/{slug}/about` while Updates was the product's own address.
  // The forward is a `next.config.mjs` redirect, issued at the edge with a
  // real 308 (a route module that only redirects is forbidden: see
  // route-census), and it must not reach the app's own `/people/about`.
  const entry = async () => {
    const config = (await import(pathToFileURL(resolve(APP, "../../next.config.mjs")).href)).default as {
      redirects: () => Promise<{ source: string; destination: string; permanent: boolean }[]>;
    };
    const found = (await config.redirects()).find((r) => r.source.startsWith("/:slug(") && r.source.endsWith(")/about"));
    expect(found).toBeDefined();
    return found!;
  };

  it("sends /{slug}/about to /{slug}, permanently", async () => {
    const redirect = await entry();
    expect(redirect.destination).toBe("/:slug");
    expect(redirect.permanent).toBe(true);
    expect(existsSync(resolve(APP, "[slug]/about"))).toBe(false);
  });

  it("matches a product's slug and none of the app's own top-level routes", async () => {
    const redirect = await entry();
    const pattern = redirect.source.slice("/:slug(".length, -")/about".length);
    const matches = (path: string) => new RegExp(`^/(${pattern})/about$`).test(path);
    expect(matches("/broke-crm/about")).toBe(true);
    expect(matches("/docs-x/about")).toBe(true);
    for (const path of ["/people/about", "/topics/about", "/docs/about", "/me/about", "/@ada/about", "/a/b/about", "/broke-crm/aboutx"]) {
      expect([path, matches(path)]).toEqual([path, false]);
    }
  });
});

describe("an anchor other pages still link to lands on the tab that has it", () => {
  it("knows which tab owns each of the old page's anchors", () => {
    expect(tabForAnchor("#discussion")).toBe("talk");
    expect(tabForAnchor("discussion")).toBe("talk");
    expect(tabForAnchor("#comment-abc")).toBe("talk");
    expect(tabForAnchor("#people-wanted")).toBe("crew");
    expect(tabForAnchor("#changed")).toBe("about");
    expect(tabForAnchor("#launches")).toBe("about");
    expect(tabForAnchor("#post")).toBe("updates");
    // The side column is on every tab, so its anchors are forwarded nowhere,
    // and nothing links to `#crew`: `#makers` is the crew's anchor.
    for (const everywhere of ["#crew", "#alternatives", "#components", "#health", "#nope"]) {
      expect([everywhere, tabForAnchor(everywhere)]).toEqual([everywhere, null]);
    }
    expect(Object.values(ANCHOR_TABS).every((tab) => (PRODUCT_TABS as readonly string[]).includes(tab))).toBe(true);
  });

  it("forwards with the query kept, and stays put when the anchor is already here", () => {
    // A comment's return: `/{slug}?commented=ok#discussion`.
    expect(forwardedAddress("ackstack", "updates", "?commented=ok", "#discussion")).toBe(
      "/ackstack/talk?commented=ok#discussion",
    );
    expect(forwardedAddress("ackstack", "updates", "", "#people-wanted")).toBe("/ackstack/crew#people-wanted");
    expect(forwardedAddress("ackstack", "talk", "", "#post")).toBe("/ackstack/updates#post");
    expect(forwardedAddress("ackstack", "talk", "", "#milestones")).toBe("/ackstack#milestones");
    expect(forwardedAddress("ackstack", "talk", "", "#discussion")).toBeNull();
    expect(forwardedAddress("ackstack", "updates", "", "")).toBeNull();
    expect(forwardedAddress("ackstack", "updates", "", "#crew")).toBeNull();
  });

  it("every forwarded anchor is an id the page it lands on draws", () => {
    const page = markupOf(PAGE);
    const changes = markupOf("[slug]/changes.tsx");
    const newPost = markupOf("[slug]/maker/new-post.tsx");
    const side = markupOf("[slug]/product-side.tsx");
    // `comment-…` ids are the conversation's own; `talk` and `seats` are
    // spellings kept for the boards' own anchors. OPR-4 — `threads` is the
    // Talk list's id, and `private` is not an id at all: it is the fragment
    // that opens that list on its Private filter, which the list reads.
    const talkList = markupOf("talk/talk-list.tsx");
    // The seats' anchor is a constant the page and its links share, and the
    // Details card is one of the side column's, which spell their id once.
    expect(page).toContain('const SEATS_ANCHOR = "people-wanted";');
    expect(markupOf("feed/side-cards.tsx")).toContain("<section id={id}");
    expect(talkList).toContain('id="threads"');
    expect(read("talk/talk-list.tsx")).toContain("window.location.hash !== `#${TALK_PRIVATE_ANCHOR}`");
    expect(ANCHOR_TABS.private).toBe("talk");
    for (const id of Object.keys(ANCHOR_TABS).filter((id) => id !== "seats" && id !== "talk" && id !== "private")) {
      const source = id === "changed" ? changes : id === "post" ? newPost : id === "threads" ? talkList : id === "details" ? side : page;
      const drawn = id === "people-wanted" ? /\bid=\{SEATS_ANCHOR\}/ : new RegExp(`\\bid="${id}"`);
      expect([id, drawn.test(source)]).toEqual([id, true]);
    }
  });

  it("does it in the browser, once, and only on the shipping page — a fragment never reaches the server", () => {
    const forward = markupOf("[slug]/anchor-forward.tsx");
    expect(forward).toContain('"use client"');
    expect(forward).toContain("const to = forwardedAddress(slug, tab, search, hash);");
    expect(forward).toContain("if (to) router.replace(to);");
    // An element with that id on this page wins.
    expect(forward).toContain("document.getElementById(decodeURIComponent(hash.slice(1)))");
    expect(forward).toContain("return null;");
    const page = markupOf(PAGE);
    expect(page.split("<AnchorForward").length - 1).toBe(1);
  });
});

describe("every card with a heading is a section the keys can reach", () => {
  it("wears the traversal attribute on a section with a labelled, focusable heading", () => {
    const page = markupOf(PAGE);
    const changes = markupOf("[slug]/changes.tsx");
    for (const id of ["about", "milestones", "launches", "discussion", "people-wanted", "crew"]) {
      const written = id === "people-wanted" ? "\\{SEATS_ANCHOR\\}" : `"${id}"`;
      const open = new RegExp(`<section[^>]*\\bid=${written}[^>]*>`, "s");
      expect([id, open.test(page)]).toEqual([id, true]);
      const tag = page.match(open)![0];
      expect([id, /\[SECTION_ATTRIBUTE\]: true/.test(tag)]).toEqual([id, true]);
      expect([id, /aria-labelledby="[a-z-]+-heading"/.test(tag)]).toEqual([id, true]);
    }
    expect(changes).toMatch(/<section[^>]*\bid="changed"[^>]*>/s);
    // The heading takes focus without joining the Tab order.
    expect(page).toMatch(/<h2 id=\{id\} tabIndex=\{-1\} className="[^"]*outline-none">/);
    expect(SECTION_ATTRIBUTE).toBe("data-keysection");
  });

  it("reaches the cards beside the tabs too: Details, Built with, Similar products", () => {
    const card = markupOf("feed/side-cards.tsx");
    const tag = card.match(/<section id=\{id\}[^>]*>/s)?.[0] ?? "";
    expect(tag).toContain("aria-labelledby={`${id}-heading`}");
    // The heading takes focus without joining the Tab order.
    expect(card).toContain("<h2 id={`${id}-heading`} tabIndex={-1} className={`${SIDE_TITLE} outline-none`}>");
    // And the section wears the attribute the keys look for, or `j` and `k`
    // stop at the last card of the tab.
    expect(tag).toMatch(/SECTION_ATTRIBUTE|data-keysection/);
  });
});

describe("j and k walk the outline on a one-row page", () => {
  it("walks sections only where there is at most one row and at least one section", () => {
    expect(walksSections(1, 5)).toBe(true);
    expect(walksSections(0, 4)).toBe(true);
    // A feed of one launch with no sections keeps row traversal.
    expect(walksSections(1, 0)).toBe(false);
    // Rows win where both exist, so a feed that grows headings keeps `j`.
    expect(walksSections(2, 5)).toBe(false);
  });

  it("the layer reads the same attribute the page writes, and the sheet says so", () => {
    const layer = markupOf("shell/keyboard-layer.tsx");
    expect(layer).toMatch(/SECTION_ATTRIBUTE/);
    expect(layer).toMatch(/walksSections\(/);
    expect(layer).toMatch(/querySelector<HTMLElement>\("h2, h3"\)/);
    const j = BINDINGS.find((b) => b.shows === "j");
    const k = BINDINGS.find((b) => b.shows === "k");
    expect(j?.does).toMatch(/section/);
    expect(k?.does).toMatch(/section/);
    expect(KEYS_SHEET_NOTE).toMatch(/on a listing, j and k walk its sections/);
  });
});

describe("AK-1 — the Help wanted tab counts what is open, and one ask has an address", () => {
  it("puts a count beside a tab only when there is something to count", () => {
    const counted = productTabLinks("ackstack", "about", { asks: 3 });
    expect(counted.map((link) => [link.tab, link.count])).toEqual([
      ["about", null],
      ["updates", null],
      ["asks", 3],
      ["crew", null],
      ["talk", null],
    ]);
    // Never a zero: a tab with nothing open says only its name.
    expect(productTabLinks("ackstack", "about", { asks: 0 }).every((link) => link.count === null)).toBe(true);
    expect(productTabLinks("ackstack", "about").every((link) => link.count === null)).toBe(true);
  });

  it("sends an arrival at the asks, or at one ask's row, to the Help wanted tab", () => {
    expect(tabForAnchor("#asks")).toBe("asks");
    expect(tabForAnchor(`#ask-ask_${"a".repeat(32)}`)).toBe("asks");
    expect(tabForAnchor("#ask-nothing")).toBeNull();
    expect(forwardedAddress("ackstack", "about", "", `#ask-ask_${"a".repeat(32)}`)).toBe(`/ackstack/asks#ask-ask_${"a".repeat(32)}`);
    expect(forwardedAddress("ackstack", "asks", "", "#asks")).toBeNull();
  });
});
