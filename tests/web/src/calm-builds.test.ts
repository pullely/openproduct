// Products as cards, with *Show more* (openproduct-redesign OPR1; it was
// "builds as tiles, endlessly", openproduct-calm CL2).
//
// What is pinned: every list of products draws the ONE card
// (`feed/product-card.tsx`), one to a row; the Products view is a search box,
// the stage filter behind its button and the sort, over the list; the sort is
// a pill track of links, with no accent; and the list continues from the same
// paged address a crawler follows, read ahead of the reader or when pressed.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  PRODUCTS_MORE_FAILED,
  PRODUCTS_MORE_LABEL,
  PRODUCTS_MORE_LOADING,
  PRODUCTS_NONE_MATCH,
  matchesProductQuery,
  productsCountLine,
  productsShownLine,
} from "@openproduct-web/app/feed/products";
import { sparing } from "@openproduct-web/app/ui/lightly";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const code = (file: string) =>
  readFileSync(resolve(APP_DIR, file), "utf-8")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("every list of products draws the one card", () => {
  it.each(["feed/product-list.tsx", "products/[cursor]/page.tsx"])("%s draws ProductCard, one to a row", (file) => {
    const source = code(file);
    expect(source).toContain("<ProductCard ");
    expect(source).toContain("<ul className={PRODUCT_LIST} data-product-cards>");
    expect(source).not.toContain("CardRow");
  });

  it.each(["topics/[topic]/page.tsx", "stack/[value]/page.tsx", "pricing/[value]/page.tsx"])(
    "%s draws the same card, under its own name",
    (file) => {
      const source = code(file);
      expect(source).toMatch(/import \{[^}]*\bProductCard\b[^}]*\} from "\.\.\/\.\.\/feed\/product-card";/);
      expect(source).toContain("<ProductCard ");
      expect(source).not.toContain("BuildTile");
      expect(source).not.toContain("CardRow");
    },
  );

  it("the old row, the old list and the old tile's name are gone: one card, one name", () => {
    // `feed/build-tile.tsx` re-exported the card as `BuildTile` while the
    // topic, stack and pricing lists still imported the old name. They
    // import `ProductCard` now, so the alias has no reader and is gone.
    for (const file of ["feed/card-row.tsx", "feed/builds.tsx", "feed/more-builds.tsx", "feed/build-tile.tsx"]) {
      expect([file, existsSync(resolve(APP_DIR, file))]).toEqual([file, false]);
    }
  });

  it("is one product to a row, in a track that lets a long name wrap", () => {
    expect(code("feed/product-card.tsx")).toContain(
      'export const PRODUCT_LIST = "m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-7 p-0 max-lg:gap-[18px]";',
    );
  });

  it("the card is the bordered card at a 16px radius, whatever its stage, with no shadow (LR5)", () => {
    const card = code("feed/product-card.tsx");
    const shell = /data-product-card\s+data-product-stage=\{card\.stage\}\s+className="([^"]*)"/.exec(card)![1]!;
    expect(shell).toContain("overflow-hidden rounded-[16px] border border-border bg-card");
    // What it is on the left and its picture on the right; the picture goes
    // on top on a phone.
    expect(shell).toContain("grid-cols-[minmax(0,1fr)_minmax(0,46%)]");
    expect(shell).toContain("max-sm:flex max-sm:flex-col");
    expect(card).not.toMatch(/bg-idea-wash|(?:^|\s)shadow/);
  });

  it("is met once by a keyboard: the name is the link, and the picture is a second way for a pointer only", () => {
    const card = code("feed/product-card.tsx");
    expect(card.match(/href=\{page\}/g)).toHaveLength(2);
    expect(card).toMatch(/<AppLink\s+href=\{page\}\s+tabIndex=\{-1\}\s+aria-hidden="true"/);
    expect(card).toMatch(/<h2 [^>]*>\s*<AppLink href=\{page\}/);
    // The first picture is on the first screen; the rest load as they near.
    expect(code("feed/product-list.tsx")).toContain("eager={index === 0}");
  });
});

describe("the Products view is the toolbar over the list, on the section pages' frame", () => {
  it.each(["page.tsx", "products/page.tsx", "feed/products-view.tsx", "help-wanted/page.tsx"])("%s draws no margin", (file) => {
    const source = code(file);
    expect(source).not.toContain("<Sidebar");
    expect(source).not.toContain("TWO_COL");
    expect(source).not.toContain("fetchSidebar");
  });

  it("products/[cursor]/page.tsx is the board's page column", () => {
    expect(code("products/[cursor]/page.tsx")).toContain("<main className={BOARD_PAGE}>");
  });

  // UF1: Products and Help wanted stand in the section shell the feed shares,
  // so moving between the three swaps only the content. Each says which it is
  // with one visible title.
  it.each([
    ["feed/products-view.tsx", '{whole ? PRODUCTS_TITLE : "Products"}'],
    ["help-wanted/seats-view.tsx", '{stage === "all" ? HELP_HEADING : "Help wanted"}'],
  ])("%s is the section shell, titled %s", (file, title) => {
    const source = code(file);
    expect(source).toContain("<main className={SECTION_PAGE}>");
    expect(source.match(/<h1\b/g)).toHaveLength(1);
    expect(source).toContain(`<h1 className={\`\${PAGE_TITLE} mb-4\`}>${title}</h1>`);
  });

  it("puts the search box, the filters and the sort in a row over the list, and the filters behind their button", () => {
    // The site's rail is the page's left, so a filter is over its list and
    // never a second left column.
    const list = code("feed/product-list.tsx");
    const order = ["data-products-toolbar", '<form role="search"', "data-products-filters", "{sort}", 'id="products-filters"', "data-product-cards"].map((mark) => list.indexOf(mark));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const help = code("help-wanted/help-list.tsx");
    const over = ["data-help-toolbar", 'role="search"', "data-help-filters", 'id="help-filters"', "data-help-items"].map((mark) => help.indexOf(mark));
    expect(over.every((at) => at > -1)).toBe(true);
    expect([...over].sort((a, b) => a - b)).toEqual(over);
    // One spelling of the controls for both pages, and no layout of its own
    // for one width.
    for (const file of ["feed/products-stage.tsx", "feed/product-list.tsx", "help-wanted/help-list.tsx"]) {
      expect([file, code(file).includes('from "../ui/filter-chip";')]).toEqual([file, true]);
      expect([file, /max-md:|md:hidden/.test(code(file))]).toEqual([file, false]);
    }
  });

  it("the cards beside the list are past 1100px only, where there is room for them", () => {
    const view = code("feed/products-view.tsx");
    expect(view).toContain("<div className={SECTION_COLUMNS}>");
    expect(view).toContain('<aside aria-label="More products" className={SECTION_ASIDE}>');
    expect(code("feed/side-columns.ts")).toContain('export const SECTION_ASIDE = "grid min-w-0 gap-3 max-[1100px]:hidden";');
  });
});

describe("the sort is a pill track of links", () => {
  const control = code("feed/sort-control.tsx");

  it("is a named track of links, the current one marked and on the card colour — never the accent (CL-R8)", () => {
    expect(control).toContain('<nav aria-label="Sort" data-product-sort className="flex shrink-0 rounded-full bg-page-fill p-[3px] max-sm:w-full">');
    expect(control).toContain('on ? "bg-card font-semibold" : "font-medium hover:bg-page-hover"');
    expect(control).toContain('aria-current={on ? "page" : undefined}');
    expect(control).not.toContain('"use client"');
    expect(control).not.toMatch(/endorse|bg-primary/);
  });

  it("is the same track on a phone, across the width, with 44px to press", () => {
    expect(control).toMatch(/className=\{`inline-flex min-h-\[36px\][^`]*max-sm:min-h-\[44px\] max-sm:flex-1/);
    expect(control).not.toMatch(/<details|max-sm:hidden|sm:hidden/);
  });
});

describe("the search within the list", () => {
  const list = code("feed/product-list.tsx");

  it("narrows the cards the page holds, by name, pitch, category or what it is built with", () => {
    const card = { slug: "ackstack", tagline: "Send policies, collect e-acknowledgments." };
    expect(matchesProductQuery(card, "")).toBe(true);
    expect(matchesProductQuery(card, "  ACK ")).toBe(true);
    expect(matchesProductQuery(card, "policies")).toBe(true);
    expect(matchesProductQuery(card, "meter")).toBe(false);
    expect(matchesProductQuery({ slug: "x", tagline: null }, "pitch")).toBe(false);
    expect(list).toContain("held.filter((card) => matchesProductQuery(card, query))");
    expect(matchesProductQuery({ slug: "x", tagline: null, stack: ["typescript"] }, "TypeScript")).toBe(true);
    expect(matchesProductQuery({ slug: "x", tagline: null, category: null, stack: [] }, "null")).toBe(false);
    // The answer to no match is announced, and says what to clear.
    expect(PRODUCTS_NONE_MATCH).toBe("No product matches. Clear the search or the stage filter to see them all.");
    expect(list).toContain('role={searching ? "status" : undefined}');
  });

  it("is a labelled field, 16px so a phone does not zoom, and a plain form to the site's search", () => {
    expect(list).toMatch(/<form\s+role="search"\s+action="\/search"\s+method="get"/);
    expect(list).toContain('<label htmlFor="products-search" className="sr-only">');
    expect(list).toContain('name="q"');
    expect(list).toContain('placeholder="Search products"');
    expect(list).toContain("className={SEARCH_INPUT}");
    expect(code("ui/filter-chip.ts")).toMatch(/export const SEARCH_INPUT =\s*"[^"]*text-\[16px\]/);
  });
});

describe("the lines that count", () => {
  it("the title's line says how many products, and confesses the floor", () => {
    expect(productsCountLine(30)).toBe("30 products");
    expect(productsCountLine(1)).toBe("1 product");
    expect(productsCountLine(3, 2)).toBe("3 products · 2 more below the floor");
    expect(productsCountLine(1200)).toBe("1,200 products");
  });

  it("the foot's line says how many of how many are shown, and only what it knows", () => {
    expect(productsShownLine(12, 30)).toBe("12 of 30 shown");
    expect(productsShownLine(30, 30)).toBe("30 shown");
    expect(productsShownLine(8, null)).toBe("8 shown");
  });
});

describe("the list continues from a link", () => {
  const more = code("feed/product-list.tsx");

  it("keeps the plain link in the server's HTML, and beside a failed read", () => {
    expect(more).toContain("href={cataloguePagePath(cursor)}");
    expect(more).toContain("data-catalogue-next");
    expect(more).toContain("{PRODUCTS_MORE_LABEL}");
    expect(PRODUCTS_MORE_LABEL).toBe("Show more");
    // After a failed read the link is still there, and says it failed: a
    // press tries again, and a modified one opens the page itself.
    expect(more).toContain('.catch(() => setState("failed"));');
    expect(more).toContain('if (state !== "loading") readMore();');
    expect(more).toContain('{state === "loading" ? PRODUCTS_MORE_LOADING : PRODUCTS_MORE_FAILED}');
    expect(PRODUCTS_MORE_FAILED.length).toBeGreaterThan(0);
  });

  it("reads ahead of the reader or when pressed, says so, and draws each product once", () => {
    expect(more).toContain('useAhead(end, cursor !== null && state === "idle" && !searching, readMore);');
    // Two screens early, never for a reader whose connection is being
    // spared, and never again by itself after a read that failed.
    const ahead = code("ui/use-ahead.ts");
    expect(ahead).toContain("if (!on || !at || sparing() ||");
    expect(ahead).toContain("return () => watch.disconnect();");
    expect(sparing({ saveData: true })).toBe(true);
    expect(sparing({ effectiveType: "slow-2g" })).toBe(true);
    expect(sparing({ effectiveType: "3g" })).toBe(true);
    expect(sparing({ effectiveType: "4g" })).toBe(false);
    expect(sparing(undefined)).toBe(false);
    expect(more).toContain('role="status"');
    expect(PRODUCTS_MORE_LOADING).toBe("Loading more products");
    // A listing that moved between two reads is drawn once.
    expect(more).toContain("!seen.has(card.slug)");
    // A modified click opens the page itself.
    expect(more).toContain("event.metaKey || event.ctrlKey || event.shiftKey || event.altKey");
  });

  it("only the default sort continues: the cursor is a position in that order", () => {
    const view = code("feed/products-view.tsx");
    // OPR-3 — and only with no stage filter: a filtered list needs every
    // product first, like any other order.
    expect(view).toMatch(
      /if \(sort === DEFAULT_PRODUCT_SORT && stage === DEFAULT_PRODUCT_STAGE\) \{[\s\S]*?next: directory\.next,/,
    );
    expect(view).toMatch(/const all = await fetchAllDirectoryProjects\(\);[\s\S]*?next: null,/);
  });
});

describe("/api/builds/{cursor} is the continuation page, as JSON", () => {
  const route = code("api/builds/[cursor]/route.ts");

  it("reads the same directory page, withholds what the floor withholds, and caches at the edge", () => {
    expect(route).toContain("fetchDirectoryPage(cursor)");
    expect(route).toContain("page.projects.filter(frontPageEligible)");
    expect(route).toContain("s-maxage=${CACHE_SECONDS}");
    expect(route).toMatch(/const CACHE_SECONDS = 60;/);
  });

  it("answers 404 for a page that is not there, uncached", () => {
    expect(route).toMatch(/if \(page === null\) \{[\s\S]*?status: 404/);
  });

  it("forwards nothing personal", () => {
    expect(route).not.toMatch(/cookies\(|headers\(|request\.headers|authorization/i);
  });
});
