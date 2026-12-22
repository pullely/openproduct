// The feed's pure half (openproduct-redesign OPR-3; boards `Feed`,
// `PhoneFeed`): its addresses, its words, the list's own filter, and the
// shape of the one signed-in read behind the personal columns.
//
// PURE. Nothing here fetches or renders, so the web lane calls it directly.

import {
  POSTING_DOCS_PATH,
  homeFeedItemId,
  isProductStage,
  type FollowedProduct,
  type HomeFeedItem,
  type MediaThumbnail,
  type MilestoneCounts,
  type ProductStage,
  type PublicProductPostAuthor,
} from "@openproduct/contracts";

import { isPublishedPost } from "../posts/published";
import { usableCounts } from "../ui/stage";

// ─── addresses ─────────────────────────────────────────────────────────────

/** The page's one heading. The board draws no visible title, so it is read
 *  out and not drawn. */
export const FEED_TITLE = "Feed";

/**
 * The front page's own heading and description (SEO pass,
 * 2026-12-20). The heading is still read out and not drawn, as the board
 * asks; what changed is that it now says what the site is rather than naming
 * the layout. `FEED_TITLE` stays the word the later pages and the trail use.
 *
 * The title itself is a literal in `page.tsx`, where `title-brand.test.ts`
 * looks for it, and stays under 60 characters; the description stays under
 * 158, so a result shows both whole.
 */
export const HOME_HEADING = "openproduct: products built in public, and what they shipped";
export const HOME_DESCRIPTION =
  "Browse products built in public: their code, plans and work in progress, what they have shipped, and where they want help. Free to browse, no sign-in.";

/**
 * The front page's welcome (platform review, 2026-12-22): what the site is,
 * in one short line (the owner's rule: no more text than that), and the way to
 * list a product. The heading above is only read out, and a signed-out visitor on a
 * computer had no button to `/submit` anywhere on the page.
 */
export const HOME_WELCOME = "A directory of products built in the open.";
export const HOME_LIST_PRODUCT = { label: "List your product", href: "/submit" } as const;

/**
 * A page of the feed after the first, as a document: what *Show more* links
 * to, what a crawler follows and what a reader without JavaScript opens. A
 * PATH, never a query string, so every page of the feed is one cacheable
 * document (design §4).
 */
export function feedPagePath(cursor: string): string {
  return `/feed/${encodeURIComponent(cursor)}`;
}

/** The same page as JSON, for the list to append in place. */
export function feedPageDataPath(cursor: string): string {
  return `${feedPagePath(cursor)}/posts`;
}

/** The signed-in read behind the left column and the Following list. */
export const FEED_MINE_PATH = "/feed/mine";

// ─── words ─────────────────────────────────────────────────────────────────

export const FEED_MORE_LABEL = "Show more";
export const FEED_MORE_LOADING = "Loading more posts";
export const FEED_MORE_FAILED = "The next posts could not be loaded.";

/** Nobody has posted yet: the state right after launch. */
export const FEED_EMPTY_TITLE = "No posts yet";
export const FEED_EMPTY_LINE = "A post appears here when a product ships a feature, cuts a version, starts as an idea or opens a seat.";
export const FEED_EMPTY_LINKS = [
  { label: "Browse products", href: "/products" },
  { label: "How posting works", href: POSTING_DOCS_PATH },
] as const;

export const FEED_FAILED_LINE =
  "The feed could not be loaded. It is not something you did, and trying again in a moment usually works.";

// ─── the list ──────────────────────────────────────────────────────────────

/**
 * The cards a page appended after the first adds: each once, and none the
 * list already holds (`heldIds`: the server-drawn page's cards, by id; a post
 * that moved between two reads could arrive twice).
 */
export function feedMoreItems(heldIds: readonly string[], more: readonly HomeFeedItem[]): HomeFeedItem[] {
  const seen = new Set<string>(heldIds);
  const out: HomeFeedItem[] = [];
  for (const item of more) {
    if (item.type === "post" && !isPublishedPost(item.post)) continue;
    const id = homeFeedItemId(item);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }
  return out;
}

/** The feed's last line, when the one-in-four rule kept some help posts back:
 *  they are not gone, they are on Help wanted. */
export function heldHelpLine(held: number): string {
  return `${held} more ${held === 1 ? "way" : "ways"} to help ${held === 1 ? "is" : "are"} on Help wanted`;
}

// ─── the side columns ──────────────────────────────────────────────────────

/** `2 open seats` / `1 open seat`. */
export function openSeatsLine(count: number): string {
  return `${count} open ${count === 1 ? "seat" : "seats"}`;
}

// ─── the signed-in read ────────────────────────────────────────────────────

/** How many of the visitor's products the left column draws. */
export const MY_PRODUCTS_LIMIT = 6;

/** One product the visitor is on the crew of, as "Your products" draws it. */
export interface MyFeedProduct {
  slug: string;
  stage: ProductStage;
  milestoneCounts: MilestoneCounts | null;
  logo: MediaThumbnail | null;
  openSeats: number;
}

/** `GET /feed/mine`: everything personal the feed draws, in one answer. */
export interface FeedMine {
  products: MyFeedProduct[];
  following: { products: FollowedProduct[]; people: PublicProductPostAuthor[] };
}

/** How many things the visitor follows: products and people. */
export function followingCount(mine: Pick<FeedMine, "following">): number {
  return mine.following.products.length + mine.following.people.length;
}

function thumbnailOf(value: unknown): MediaThumbnail | null {
  return typeof value === "object" && value !== null ? (value as MediaThumbnail) : null;
}

/**
 * Read a `/feed/mine` body, or refuse. Every member is checked and a member
 * that is not the shape is dropped: a body this page does not understand
 * reads as "nothing personal", which is the signed-out page and always
 * correct.
 */
export function parseFeedMine(body: unknown): FeedMine | null {
  if (typeof body !== "object" || body === null) return null;
  const data = (body as { data?: unknown }).data;
  if (typeof data !== "object" || data === null) return null;
  const { products, following } = data as { products?: unknown; following?: unknown };
  if (!Array.isArray(products) || typeof following !== "object" || following === null) return null;
  const follows = following as { products?: unknown; people?: unknown };

  const mine: MyFeedProduct[] = [];
  for (const entry of products) {
    if (typeof entry !== "object" || entry === null) continue;
    const p = entry as Record<string, unknown>;
    if (typeof p.slug !== "string" || p.slug.length === 0 || !isProductStage(p.stage)) continue;
    mine.push({
      slug: p.slug,
      stage: p.stage,
      milestoneCounts: usableCounts(p.milestoneCounts as MilestoneCounts | null | undefined),
      logo: thumbnailOf(p.logo),
      openSeats: typeof p.openSeats === "number" && Number.isFinite(p.openSeats) && p.openSeats > 0 ? Math.floor(p.openSeats) : 0,
    });
  }

  const followedProducts: FollowedProduct[] = [];
  for (const entry of Array.isArray(follows.products) ? follows.products : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const p = entry as Record<string, unknown>;
    if (typeof p.slug !== "string" || p.slug.length === 0 || !isProductStage(p.stage)) continue;
    followedProducts.push({
      slug: p.slug,
      name: typeof p.name === "string" && p.name.length > 0 ? p.name : p.slug,
      stage: p.stage,
      tagline: typeof p.tagline === "string" ? p.tagline : null,
      logo: thumbnailOf(p.logo),
    });
  }

  const followedPeople: PublicProductPostAuthor[] = [];
  for (const entry of Array.isArray(follows.people) ? follows.people : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const p = entry as Record<string, unknown>;
    if (typeof p.handle !== "string" || p.handle.length === 0) continue;
    followedPeople.push({ handle: p.handle, displayName: typeof p.displayName === "string" ? p.displayName : null });
  }

  return { products: mine, following: { products: followedProducts, people: followedPeople } };
}

/** The attribute a feed card's list item wears, for a test and a style. */
export const FEED_CARD_ATTRIBUTE = "data-feed-card";
