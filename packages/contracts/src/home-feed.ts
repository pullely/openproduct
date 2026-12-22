// The home feed's pages (openproduct redesign, RD-2).
//
// ITS OWN READ, beside the product-posts feed rather than in place of it.
// That one is the record, newest first, and people read it over the API and
// through an agent; this one is a page's order (`feed-mix.ts`), and it holds
// something the record does not: an open ask or seat whether or not its crew
// published a post about it.
//
// A POSITION IS AN ANCHOR AND A COUNT. The order is computed over the newest
// items at or before the anchor, so what is published while somebody reads
// changes page one's anchor and not the page they are on their way to: the
// next page starts exactly where this one ended.
//
// PURE, and no JSX.

import type { HelpItem } from "./help.js";
import type { PublicProductPost } from "./product-posts.js";

/** One card: something shipped, or something a crew wants help with. */
export type HomeFeedItem =
  | { readonly type: "post"; readonly post: PublicProductPost }
  | { readonly type: "help"; readonly help: HelpItem };

export interface HomeFeedPage {
  readonly items: readonly HomeFeedItem[];
  readonly next: string | null;
  /** On the last page: how many help posts the one-in-four rule left out. */
  readonly heldHelp: number;
}

export const HOME_FEED_PAGE_KEYS = ["heldHelp", "items", "next"] as const;

export const HOME_FEED_PAGE_SIZE = 20;
/** The newest items one order is computed over. */
export const HOME_FEED_WINDOW = 400;

export interface HomeFeedCursor {
  /** The newest item the order was computed from. */
  readonly at: string;
  readonly id: string;
  /** How many of the order the reader already has. */
  readonly offset: number;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function encodeHomeFeedCursor(cursor: HomeFeedCursor): string {
  return btoa(JSON.stringify([cursor.at, cursor.id, cursor.offset]))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** The cursor, or null for anything this feed did not issue. */
export function decodeHomeFeedCursor(text: string | null | undefined): HomeFeedCursor | null {
  if (typeof text !== "string" || text.length === 0 || text.length > 256 || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4)));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== 3) return null;
  const [at, id, offset] = parsed as [unknown, unknown, unknown];
  if (typeof at !== "string" || Number.isNaN(Date.parse(at))) return null;
  if (typeof id !== "string" || !UUID_RE.test(id)) return null;
  if (typeof offset !== "number" || !Number.isInteger(offset) || offset < 0 || offset > HOME_FEED_WINDOW) return null;
  return { at, id, offset };
}

export const HOME_FEED_API = {
  feed: (cursor?: string | null): string =>
    cursor ? `/v1/public/openproduct/home-feed?cursor=${encodeURIComponent(cursor)}` : "/v1/public/openproduct/home-feed",
} as const;

/** The id a page tells two cards apart by, and drops a repeat with. */
export function homeFeedItemId(item: HomeFeedItem): string {
  return item.type === "post" ? item.post.id : item.help.id;
}
