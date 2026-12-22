// Products and Help wanted (openproduct-redesign OPR1; boards `Products`,
// `PhoneProducts`, `Seats`, `PhoneSeats`).
//
// What the two pages DRAW is pinned where each list of pages already is
// (`feed.test.ts`, `calm-builds.test.ts`, `catalogue-page.test.ts`,
// `floor.test.ts`, `target-size.test.ts`). This file holds the three rules
// the milestone added:
//
//   - a sort is an address: `/products` for the default, a PATH
//     (`/products/by/<order>`) for the others, what an unknown one is, and
//     why a cursor's address can never be one of them
//   - the old `/builds/{order}` addresses redirect, each to the right place,
//     with a status a crawler can read
//   - an open seat: what its card says, and the three states its pop-up has

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  BUILD_ORDERS,
  BUILD_ORDER_SEGMENTS,
  cataloguePagePath,
  decodeCursor,
  encodeCursor,
} from "@openproduct/contracts";
import {
  DEFAULT_PRODUCT_SORT,
  PRODUCT_SORTS,
  PRODUCT_SORT_LABEL,
  isProductSort,
  PRODUCTS_ORDER_SEGMENT,
  PRODUCTS_STAGE_SEGMENT,
  PRODUCT_ORDER_SEGMENTS,
  PRODUCT_STAGE_FILTERS,
  PRODUCT_STAGE_FILTER_LABEL,
  PRODUCT_STAGE_SEGMENTS,
  filterByStage,
  productStageCounts,
  productStageOfSegment,
  productViews,
  productsCountLine,
  upvotesOf,
  productSortOfSegment,
  productsPath,
} from "@openproduct-web/app/feed/products";
import {
  SEAT_CLOSED_LABEL,
  SEAT_REQUESTED_HREF,
  SEAT_STAGE_FILTERS,
  SEAT_STAGE_FILTER_LABEL,
  atSeatStage,
  seatDoorHref,
  seatStageOfSegment,
  seatsPath,
} from "@openproduct-web/app/help-wanted/seats";
import { milestoneProgress, publicStage } from "@openproduct-web/app/ui/stage";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const read = (file: string) => readFileSync(resolve(APP_DIR, file), "utf-8");
const code = (file: string) =>
  read(file)
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("a sort is an address", () => {
  it("offers three of the four published orders, under their published names", () => {
    expect([...PRODUCT_SORTS]).toEqual(["most-active", "newest", "upvoted"]);
    for (const sort of PRODUCT_SORTS) expect((BUILD_ORDERS as readonly string[]).includes(sort)).toBe(true);
    expect(PRODUCT_SORT_LABEL).toEqual({ "most-active": "Most active", newest: "Newest", upvoted: "Upvoted" });
    // Roles is the Help wanted section, not a sort — and no published order
    // sorts by the number of open seats, so the board's "Most open seats" is
    // not offered rather than approximated.
    expect(isProductSort("roles")).toBe(false);
    expect(Object.values(PRODUCT_SORT_LABEL).join(" ")).not.toMatch(/seats|A–Z/i);
  });

  it("the default is today's default, and it has exactly one address", () => {
    expect(DEFAULT_PRODUCT_SORT).toBe("most-active");
    expect(productsPath()).toBe("/products");
    expect(productsPath("most-active")).toBe("/products");
    expect(productsPath("newest")).toBe("/products/by/newest");
    expect(productsPath("upvoted")).toBe("/products/by/upvoted");
    // A PATH, never a query string: a page that reads `?sort=` is rendered
    // per request and goes out `no-store` (design.md §4).
    for (const sort of PRODUCT_SORTS) expect(productsPath(sort)).not.toMatch(/[?=&#]/);
  });

  it("reads the order from the path, and anything it does not know is no page at all", () => {
    expect([...PRODUCT_ORDER_SEGMENTS]).toEqual(["newest", "upvoted"]);
    expect(productSortOfSegment("newest")).toBe("newest");
    expect(productSortOfSegment("upvoted")).toBe("upvoted");
    // The default order's one address is `/products`: it is not ALSO a page
    // under `/products/by/`.
    expect(productSortOfSegment("most-active")).toBeNull();
    for (const unknown of [undefined, null, "", "roles", "NEWEST", "az", "seats", "new", "nope", "__proto__", ["newest"]]) {
      expect([unknown, productSortOfSegment(unknown)]).toEqual([unknown, null]);
    }
  });

  it("every sort's address round-trips through the reader", () => {
    for (const sort of PRODUCT_ORDER_SEGMENTS) {
      const segments = productsPath(sort).split("/");
      expect(segments).toEqual(["", "products", PRODUCTS_ORDER_SEGMENT, sort]);
      expect(productSortOfSegment(segments[3])).toBe(sort);
    }
  });

  it("the sorted pages and `/products` are static, revalidated, and read no query string", () => {
    for (const file of [
      "products/page.tsx",
      "products/by/[order]/page.tsx",
      "products/stage/[stage]/page.tsx",
      "products/stage/[stage]/by/[order]/page.tsx",
    ]) {
      const page = code(file);
      expect(page).toMatch(/^export const revalidate = 60;$/m);
      expect(page).not.toContain("searchParams");
      expect(page).not.toMatch(/cookies\(|headers\(|readSession|force-dynamic/);
    }
    const sorted = code("products/by/[order]/page.tsx");
    // Registered for ISR by naming its orders (XP4), and still open to a
    // cold cache: `dynamicParams` is not turned off.
    expect(sorted).toContain("return PRODUCT_ORDER_SEGMENTS.map((order) => ({ order }));");
    expect(sorted).not.toContain("dynamicParams");
    // An order that was never published is a 404, and each order is
    // canonical to itself.
    expect(sorted).toContain("if (sort === null) notFound();");
    expect(sorted).toContain("alternates: { canonical: `${origin}${productsPath(sort)}` }");
  });
});

describe("`by` beside `[cursor]`: a cursor is never an order, and an order is never a cursor", () => {
  const cursors = [
    { activity: 0, publishedAt: null, slug: "a" },
    { activity: 12, publishedAt: "2026-05-01T09:00:00.000Z", slug: "kettleworks" },
    { activity: null, publishedAt: null, slug: "by" },
    { activity: 9007199254740991, publishedAt: "2026-11-14T00:00:00.000Z", slug: "z".repeat(64) },
  ];

  it("the word `by` is not a cursor, and neither is any order's name", () => {
    expect(PRODUCTS_ORDER_SEGMENT).toBe("by");
    for (const word of [PRODUCTS_ORDER_SEGMENT, ...PRODUCT_SORTS]) expect([word, decodeCursor(word)]).toEqual([word, null]);
  });

  it("no cursor the directory issues is the word `by`, and its address is one segment", () => {
    for (const cursor of cursors) {
      const text = encodeCursor(cursor);
      // base64url of a JSON array: it begins with `W` (`[`), so it cannot be
      // `by` whatever the keys are.
      expect(text.startsWith("W")).toBe(true);
      expect(text).not.toBe(PRODUCTS_ORDER_SEGMENT);
      const path = cataloguePagePath(text);
      expect(path.split("/")).toHaveLength(3);
      expect(path.startsWith(`/products/${PRODUCTS_ORDER_SEGMENT}/`)).toBe(false);
    }
  });

  it("an order's address is two segments under /products, which a cursor's never is", () => {
    for (const sort of PRODUCT_ORDER_SEGMENTS) {
      expect(productsPath(sort).split("/")).toHaveLength(4);
      // Even a hostile cursor cannot reach the sorted pages: the path
      // builder escapes a slash rather than emitting a second segment.
      expect(cataloguePagePath(`${PRODUCTS_ORDER_SEGMENT}/${sort}`)).toBe(`/products/by%2F${sort}`);
    }
  });

  it("the continuation page refuses the stem by name, before the directory is asked", () => {
    const page = code("products/[cursor]/page.tsx");
    const refuse = page.indexOf("if (cursor === PRODUCTS_ORDER_SEGMENT) notFound();");
    expect(refuse).toBeGreaterThan(-1);
    expect(refuse).toBeLessThan(page.indexOf("fetchDirectoryPage(cursor)"));
  });
});

describe("the old order addresses redirect", () => {
  const config = readFileSync(resolve(APP_DIR, "../../next.config.mjs"), "utf-8");

  it("maps each order to where it lives now, from the edge, in one hop", () => {
    // Every segment the contract ever published under `/builds/` is named,
    // so a new order cannot be added there without deciding where it goes.
    expect([...BUILD_ORDER_SEGMENTS]).toEqual(["newest", "upvoted", "roles"]);
    expect(config).toContain('{ source: "/builds/newest", destination: "/products/by/newest", permanent: true }');
    expect(config).toContain('{ source: "/builds/upvoted", destination: "/products/by/upvoted", permanent: true }');
    expect(config).toContain('{ source: "/builds/roles", destination: "/help-wanted", permanent: true }');
    // The destinations are the addresses the page itself gives its sorts.
    expect(productsPath("newest")).toBe("/products/by/newest");
    expect(productsPath("upvoted")).toBe("/products/by/upvoted");
    // No redirect lands on another redirect: nothing points INTO `/builds/`.
    expect(config).not.toMatch(/destination: "\/builds\//);
  });

  it("is ONE mechanism: no route is left under /builds/, so a segment that was never an order is the site's own 404", () => {
    // A redirecting handler used to sit here beside the config entry, and it
    // answered an unknown segment with a plain-text 404 of its own. With no
    // route at all, Next's router answers and draws `not-found.tsx` — and a
    // page whose body is a redirect (SB0) cannot come back either.
    expect(existsSync(resolve(APP_DIR, "builds"))).toBe(false);
    expect(code("feed/products.ts")).not.toContain("buildOrderRedirect");
  });

  it("the continuation feed still answers at its own address", () => {
    // `/api/builds/{cursor}` is what *Show more* reads; the redirects are
    // for `/builds/…`, a different tree.
    expect(existsSync(resolve(APP_DIR, "api/builds/[cursor]/route.ts"))).toBe(true);
    expect(code("api/builds/[cursor]/route.ts")).toContain("{ builds: page.projects.filter(frontPageEligible), next: page.next }");
  });
});

describe("an open seat is one of the things to help with", () => {
  const dialog = code("help/help-dialog.tsx");
  const seat = dialog.slice(dialog.indexOf("if (seat) {"), dialog.indexOf("const errorId"));

  it("the pop-up explains the role and hands over to today's request-to-join door", () => {
    // The door's address is the one the product page has always printed.
    expect(seatDoorHref("https://console.example.test/", "tok_abc")).toBe(
      "https://console.example.test/join/tok_abc?from=openproduct",
    );
    // An unconfigured console origin degrades to a relative door, as it does there.
    expect(seatDoorHref("", "tok_abc")).toBe("/join/tok_abc?from=openproduct");
    expect(seatDoorHref("", "a/b")).toBe("/join/a%2Fb?from=openproduct");
    // A plain anchor: the door is another origin.
    expect(seat).toMatch(/<a href=\{seatDoorHref\(consoleOrigin\(\), item\.joinLinkRef\)\} data-seat-door/);
    expect(seat).toContain("<Brief item={item} />");
    // Nothing is written here: a seat has no form of its own on this site.
    expect(seat).not.toMatch(/<form|<textarea|sendAskReply/);
    // Where the reader is about to go, and what they will be asked, in words.
    expect(seat).toContain("Joining a crew happens on Orunbase");
  });

  it("asked already: goes to the visitor's requests, whatever has happened to the door since", () => {
    expect(SEAT_REQUESTED_HREF).toBe("/me?section=seats");
    expect(seat.indexOf("{requested ? (")).toBeGreaterThan(-1);
    expect(seat.indexOf("{requested ? (")).toBeLessThan(seat.indexOf("item.joinLinkRef ? ("));
    expect(seat).toMatch(/<a href=\{SEAT_REQUESTED_HREF\}[^>]*>\s*See your request/);
    expect(seat).toContain('{requested ? "Your request is with the crew" : "1 seat open"}');
  });

  it("no door yet: words, not a control", () => {
    expect(SEAT_CLOSED_LABEL).toBe("Not accepting offers yet");
    expect(seat).toMatch(/<span className="[^"]*">\{SEAT_CLOSED_LABEL\}<\/span>/);
  });

  it("having asked comes only from the overlay: the server marks no seat, and the pop-up asks about its own", () => {
    // The server render is the anonymous one (I6), so every card leaves the
    // server the same for every visitor.
    for (const file of ["help-wanted/page.tsx", "help-wanted/seats-view.tsx", "help-wanted/stage/[stage]/page.tsx", "help/help-api.ts"]) {
      expect([file, /requested|useOverlay|readSession|cookies\(|headers\(/.test(code(file))]).toEqual([file, false]);
    }
    expect(read("help/help-dialog.tsx").startsWith('"use client";')).toBe(true);
    expect(dialog).toContain("const openings = React.useMemo(() => (seat ? [item.id] : []), [item.id, seat]);");
    expect(dialog).toContain("useOverlay(NONE, NONE, NONE, NONE, openings, asks)");
    expect(seat).toContain("const requested = isOpeningRequested(state, item.id);");
    // The hook's server snapshot is "not known": pending is never requested.
    expect(read("ui/use-overlay.ts")).toContain('return state.status === "ready" && state.overlay.requestedOpenings.includes(openingId);');
  });

  it("wears its kind as a word, and red nowhere but on a refusal", () => {
    const card = code("help/help-card.tsx");
    expect(card).toContain("{HELP_KIND_LABELS[kind]}");
    // The product it belongs to links to the product's page.
    expect(card).toContain("const product = `/${item.product.slug}`;");
    expect(card.match(/href=\{product\}/g)).toHaveLength(2);
    expect(card).not.toMatch(/destructive|endorse/);
    expect(seat).not.toMatch(/destructive|endorse/);
  });

  it("the stage addresses still open — all, then the four stages — each a static page of what it says", () => {
    expect([...SEAT_STAGE_FILTERS]).toEqual(["all", "idea", "building", "stage", "production"]);
    expect(SEAT_STAGE_FILTER_LABEL).toEqual({
      all: "All",
      idea: "On ideas",
      building: "Being built",
      stage: "On stage",
      production: "In production",
    });
    expect(SEAT_STAGE_FILTERS.map((stage) => seatsPath(stage))).toEqual([
      "/help-wanted",
      "/help-wanted/stage/ideas",
      "/help-wanted/stage/building",
      "/help-wanted/stage/on-stage",
      "/help-wanted/stage/in-production",
    ]);
    for (const stage of SEAT_STAGE_FILTERS) expect(seatsPath(stage)).not.toMatch(/[?=&#]/);
    expect(seatStageOfSegment("on-stage")).toBe("stage");
    expect(seatStageOfSegment("ideas")).toBe("idea");
    // OPR-3's `shipping` address is gone with the stage (SC-2).
    for (const stray of ["idea", "all", "", "shipping", "Shipping", "stage", undefined]) expect(seatStageOfSegment(stray)).toBeNull();
    // An item is at its product's stage; one whose stage nobody said is in
    // the whole list and in no other.
    const at = (id: string, stage: "idea" | "building" | "stage" | "production" | null) => ({ id, product: { stage } });
    const items = [at("a", "stage"), at("b", "idea"), at("c", null), at("d", "idea"), at("e", "production")];
    const kept = (stage: (typeof SEAT_STAGE_FILTERS)[number]) => atSeatStage(items, stage).map((entry) => entry.id);
    expect(SEAT_STAGE_FILTERS.map(kept)).toEqual([["a", "b", "c", "d", "e"], ["b", "d"], [], ["a"], ["e"]]);
    // A copy, so the list a page filters is not the one it read.
    expect(atSeatStage(items, "all")).not.toBe(items);
    // The filtered page: static, revalidated, prerendered, no query string.
    const page = code("help-wanted/stage/[stage]/page.tsx");
    expect(page).toMatch(/^export const revalidate = 60;$/m);
    expect(page).toContain("return SEAT_STAGE_SEGMENTS.map((stage) => ({ stage }));");
    expect(page).toContain("if (stage === null) notFound();");
    expect(page).toContain("alternates: { canonical: `${origin}${seatsPath(stage)}` }");
    expect(page).toContain("return <HelpWantedView stage={stage} />;");
    expect(page).not.toMatch(/searchParams|cookies\(|headers\(|readSession|force-dynamic|dynamicParams/);
    // One view draws all five.
    const view = code("help-wanted/seats-view.tsx");
    expect(view).toContain("atSeatStage(items, stage)");
    expect(view).not.toMatch(/searchParams/);
    expect(read("sitemap.xml/route.ts")).toContain("path: seatsPath(stage).slice(1),");
  });
});

describe("OPR-3 — the stage filter is an address, and it composes with the sort", () => {
  it("offers Everything and the three stages a reader is told, and every view has exactly one static address", () => {
    expect([...PRODUCT_STAGE_FILTERS]).toEqual(["all", "idea", "building", "production"]);
    expect(PRODUCT_STAGE_FILTER_LABEL).toEqual({
      all: "Everything",
      idea: "Idea",
      building: "Being built",
      production: "In production",
    });
    expect(productViews().map((view) => view.path)).toEqual([
      "/products",
      "/products/by/newest",
      "/products/by/upvoted",
      "/products/stage/ideas",
      "/products/stage/ideas/by/newest",
      "/products/stage/ideas/by/upvoted",
      "/products/stage/building",
      "/products/stage/building/by/newest",
      "/products/stage/building/by/upvoted",
      "/products/stage/in-production",
      "/products/stage/in-production/by/newest",
      "/products/stage/in-production/by/upvoted",
    ]);
    const paths = productViews().map((view) => view.path);
    // One address per view, and never a query string: a page that reads
    // `?stage=` is rendered per request and goes out `no-store`.
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) expect(path).not.toMatch(/[?=&#]/);
    // The defaults are never spelt.
    expect(productsPath("most-active", "all")).toBe("/products");
    expect(productStageOfSegment("in-production")).toBe("production");
    expect(productStageOfSegment("ideas")).toBe("idea");
    // "On stage" kept its address for the links that have it: it lists the
    // products being built, and is canonical to that list.
    expect(productStageOfSegment("on-stage")).toBe("building");
    expect(paths).not.toContain("/products/stage/on-stage");
    // OPR-3's `shipping` address is gone with the stage (SC-2).
    for (const stray of ["idea", "all", "everything", "", "by", "shipping", "stage", undefined]) {
      expect(productStageOfSegment(stray)).toBeNull();
    }
  });

  it("`stage` is not a cursor, and the continuation page refuses it by name", () => {
    expect(PRODUCTS_STAGE_SEGMENT).toBe("stage");
    for (const word of [PRODUCTS_STAGE_SEGMENT, ...PRODUCT_STAGE_SEGMENTS]) expect([word, decodeCursor(word)]).toEqual([word, null]);
    const page = code("products/[cursor]/page.tsx");
    const refuse = page.indexOf("if (cursor === PRODUCTS_STAGE_SEGMENT) notFound();");
    expect(refuse).toBeGreaterThan(-1);
    expect(refuse).toBeLessThan(page.indexOf("fetchDirectoryPage(cursor)"));
  });

  it("the filtered pages are prerendered, 404 on anything else, and canonical to themselves", () => {
    const staged = code("products/stage/[stage]/page.tsx");
    expect(staged).toContain("return PRODUCT_STAGE_SEGMENTS.map((stage) => ({ stage }));");
    expect(staged).toContain("if (stage === null) notFound();");
    expect(staged).toContain("alternates: { canonical: `${origin}${productsPath(DEFAULT_PRODUCT_SORT, stage)}` }");
    expect(staged).toContain("<ProductsView sort={DEFAULT_PRODUCT_SORT} stage={stage} returnTo={path} retryHref={path} />");
    const both = code("products/stage/[stage]/by/[order]/page.tsx");
    expect(both).toContain(
      "return PRODUCT_STAGE_SEGMENTS.flatMap((stage) => PRODUCT_ORDER_SEGMENTS.map((order) => ({ stage, order })));",
    );
    expect(both).toContain("if (stage === null || sort === null) notFound();");
    expect(both).toContain("alternates: { canonical: `${origin}${productsPath(sort, stage)}` }");
    for (const page of [staged, both]) expect(page).not.toContain("dynamicParams");
    // And the sitemap lists them from the same enumeration.
    expect(read("sitemap.xml/route.ts")).toContain("...productViews()");
  });

  it("the filter and the sort are links that keep each other", () => {
    const filter = code("feed/products-stage.tsx");
    expect(filter).not.toContain('"use client"');
    expect(filter).toContain('aria-label="Product stages"');
    expect(filter).toContain("href={productsPath(sort, stage)}");
    expect(filter).toContain('{ "aria-current": "page" as const }');
    // A count that could not be read is not drawn.
    expect(filter).toContain("{counts === null ? null : <span className={CHIP_COUNT}>{counts[stage]}</span>}");
    expect(code("feed/sort-control.tsx").match(/href=\{productsPath\(sort, stage\)\}/g)).toHaveLength(1);
    const view = code("feed/products-view.tsx");
    expect(view).toContain("filter={<StageFilter current={stage} sort={sort} counts={products.stages} />}");
    // The panel is closed until asked for, open on an address that is a
    // stage already, and its links are in the document either way.
    const list = code("feed/product-list.tsx");
    expect(view).toContain("filtered={stage !== DEFAULT_PRODUCT_STAGE}");
    expect(list).toContain("React.useState(filtered || panelOpen)");
    expect(list).toMatch(/<div id="products-filters" hidden=\{!open\}>\s*\{filter\}/);
    expect(list).toContain('aria-controls="products-filters"');
    expect(list).toContain("aria-expanded={open}");
    expect(view).toContain("sort={<SortControl current={sort} stage={stage} />}");
    expect(view).not.toMatch(/searchParams|cookies\(|headers\(|readSession/);
  });

  it("counts and filters by the card's own stage, and the count line says products, built and ideas", () => {
    const cards = [{ stage: "stage" }, { stage: "building" }, { stage: "idea" }, { stage: "idea" }, { stage: "shipping" }, {}] as never[];
    // On stage is being built, to a reader. A stage there no longer is, and a
    // card with none, count in Everything alone.
    expect(productStageCounts(cards)).toEqual({ all: 6, idea: 2, building: 2, production: 0 });
    expect(filterByStage(cards, "all")).toHaveLength(6);
    expect(filterByStage(cards, "idea")).toHaveLength(2);
    expect(filterByStage(cards, "building")).toHaveLength(2);
    expect(filterByStage(cards, "production")).toHaveLength(0);
    expect(productsCountLine(30, 0, { all: 30, idea: 21, building: 8, production: 1 })).toBe(
      "30 products · 9 built · 21 ideas",
    );
    expect(productsCountLine(2, 3, { all: 2, idea: 1, building: 1, production: 0 })).toBe(
      "2 products · 1 built · 1 idea · 3 more below the floor",
    );
    // Stages that could not be counted are left unsaid, not said as zero.
    expect(productsCountLine(30, 0, null)).toBe("30 products");
  });

  it("the card wears the stage in a word, and carries its own progress and counts", () => {
    const card = code("feed/product-card.tsx");
    expect(card).toContain("{isProductStage(card.stage) ? <StageTag stage={card.stage} /> : null}");
    expect(card).toContain("data-product-stage={card.stage}");
    // One bordered card whatever the stage; the tag says "Idea".
    expect(card).toContain("overflow-hidden rounded-[16px] border border-border bg-card");
    // THE CARD CARRIES ITS OWN NUMBERS (OPR-3), so a list draws them with no
    // read per card: the milestones, the upvotes, the followers and how many
    // ways there are to help.
    expect(card).toContain("<MilestoneBars counts={card.milestoneCounts} />");
    expect(card).toContain("<ProductStats slug={card.slug} upvotes={upvotesOf(card)} followers={Math.max(0, card.followers ?? 0)} />");
    expect(card).toContain("const ways = card.roleOpeningCount + card.openAskCount;");
    expect(card).toContain('{ways} {ways === 1 ? "way" : "ways"} to help');
    expect(card).toContain("href={helpOfProduct(card.slug)}");
    // Nothing to count, nothing drawn: no "0 of 0" and no "0 ways".
    expect(card).toContain("{ways > 0 ? (");
    expect(milestoneProgress({ shipped: 0, total: 0 })).toBeNull();
    expect(milestoneProgress({ shipped: 3, total: 4 })).toBe("3 of 4");
    expect(code("ui/milestone-bars.tsx")).toContain("if (!usable) return null;");
    expect(publicStage("stage")).toBe("building");
  });

  it("counts a product's upvotes from the published total, and never below nothing", () => {
    const metric = (key: string, value: number) => ({ key, value }) as never;
    expect(upvotesOf({ metrics: [metric("merges.7d", 9), metric("endorsements.total", 12)] })).toBe(12);
    expect(upvotesOf({ metrics: [] })).toBe(0);
    expect(upvotesOf({ metrics: [metric("endorsements.total", -3)] })).toBe(0);
    expect(upvotesOf({ metrics: [metric("endorsements.total", Number.NaN)] })).toBe(0);
  });
});
