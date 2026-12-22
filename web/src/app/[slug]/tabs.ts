// A product page's tabs, and which page an address draws (openproduct-redesign
// OPR-3; boards `Product`, `ProductIdea`).
//
// ONE ADDRESS, TWO PAGES. `/{slug}` is the IDEA page when the product's
// `stage` is `idea`, and the tabbed page — still called `shipping` here —
// when it is building, on stage or in production (SC-2). The stage comes
// off the public product document, so the choice is the same for every
// visitor and the page caches at the edge.
//
// THE TABS ARE ADDRESSES, NOT STATE. A shipping product's five views are five
// static routes:
//
//   About    /{slug}                    (the product's own address: a visitor
//                                        meets what it is before what changed;
//                                        the old /{slug}/about forwards here)
//   Updates  /{slug}/updates            (and /{slug}/updates/{cursor} for the
//                                        pages after the first)
//   Asks     /{slug}/asks               (openproduct-asks AK-1: the one-off
//                                        help the crew is asking for)
//   Crew     /{slug}/crew
//   Talk     /{slug}/talk
//
// Each is its own cached document (`revalidate = 60`, no search params read on
// the server), so a tab can be linked, shared and opened in a new tab, and
// switching one costs a navigation the router already prefetches. Nothing
// about which tab is open is kept in the browser.
//
// An idea product has NO tabs (board `ProductIdea`): everything is on the one
// page, and its `/about`, `/crew` and `/talk` addresses go to `/{slug}`.
//
// PURE, AND NO JSX: the web test lane is module-level.


export const PRODUCT_TABS = ["about", "updates", "asks", "crew", "talk"] as const;
export type ProductTab = (typeof PRODUCT_TABS)[number];

export const PRODUCT_TAB_LABELS: Record<ProductTab, string> = {
  about: "About",
  updates: "Updates",
  asks: "Help wanted",
  crew: "Crew",
  talk: "Talk",
};

/** The tab row's accessible name (board `Product`). */
export const PRODUCT_TABS_LABEL = "Product sections";

/** The tab the product's own address (`/{slug}`) draws. */
export const PRODUCT_HOME_TAB: ProductTab = "about";

/** A tab's address. About is the product's own address. */
export function productTabPath(slug: string, tab: ProductTab): string {
  return tab === PRODUCT_HOME_TAB ? `/${slug}` : `/${slug}/${tab}`;
}

/**
 * A later page of a product's updates. The cursor is in the PATH, as the
 * directory's is (`/products/{cursor}`): a page that read `?cursor=` would be
 * rendered per request and could not be cached.
 */
export function productUpdatesPagePath(slug: string, cursor: string): string {
  return `/${slug}/updates/${encodeURIComponent(cursor)}`;
}

/** The cursor out of that path's segment. A segment that does not decode is
 *  passed as it came: the read then answers "could not be read". */
export function updatesCursorOf(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export interface ProductTabLink {
  readonly tab: ProductTab;
  readonly label: string;
  readonly href: string;
  readonly current: boolean;
  /** A number beside the label (updates, what is asked for), or null for none. Never a
   *  zero: a tab with nothing to count says only its name. */
  readonly count: number | null;
}

/**
 * The tab row, in the board's order, with the open one marked. `counts` is
 * what the public document holds for a tab (how many asks are open) — the
 * same for every visitor, so the row caches with the page.
 */
export function productTabLinks(
  slug: string,
  current: ProductTab,
  counts: Partial<Readonly<Record<ProductTab, number>>> = {},
): readonly ProductTabLink[] {
  return PRODUCT_TABS.map((tab) => {
    const count = counts[tab];
    return {
      tab,
      label: PRODUCT_TAB_LABELS[tab],
      href: productTabPath(slug, tab),
      current: tab === current,
      count: typeof count === "number" && count > 0 ? count : null,
    };
  });
}

/**
 * Where the anchors other pages link to now live.
 *
 * Before the tabs, `/{slug}#discussion`, `/{slug}#people-wanted` and
 * `/{slug}#changed` were all on the one page; a comment's return address, an
 * inbox row, a Help wanted card and the weekly digest still link to them.
 * Each now belongs to a tab, and `anchor-forward.tsx` sends an arrival at an
 * anchor that is not on the open tab to the tab that has it.
 */
export const ANCHOR_TABS: Readonly<Record<string, ProductTab>> = {
  discussion: "talk",
  talk: "talk",
  // OPR-4 — Talk's list, and Talk opened on its Private filter.
  threads: "talk",
  private: "talk",
  // AK-1 — the asks, and what "Help out" lands on.
  asks: "asks",
  "people-wanted": "crew",
  seats: "crew",
  makers: "crew",
  about: "about",
  install: "about",
  milestones: "about",
  details: "about",
  changed: "about",
  launches: "about",
  post: "updates",
};

/** The tab an anchor is on, or null for an anchor no tab owns. */
export function tabForAnchor(anchor: string): ProductTab | null {
  const id = anchor.replace(/^#/, "");
  // A comment's own anchor (`comment-…`, `vote-…` inside the conversation)
  // belongs to the conversation.
  if (/^comment-/.test(id)) return "talk";
  // AK-1 — one ask's own row (`ask-ask_…`): an inbox row and a shared link
  // land on it.
  if (/^ask-ask_[0-9a-f]{32}$/.test(id)) return "asks";
  return Object.hasOwn(ANCHOR_TABS, id) ? ANCHOR_TABS[id]! : null;
}

/**
 * Where an arrival at `/{slug}…#anchor` should be, or null when it is already
 * there (or the anchor is nobody's). The query is kept: a comment's return
 * carries `?commented=ok`.
 */
export function forwardedAddress(
  slug: string,
  current: ProductTab,
  search: string,
  hash: string,
): string | null {
  if (hash.length <= 1) return null;
  const tab = tabForAnchor(hash);
  if (tab === null || tab === current) return null;
  return `${productTabPath(slug, tab)}${search}${hash.startsWith("#") ? hash : `#${hash}`}`;
}
