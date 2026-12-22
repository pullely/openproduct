// Reading the help list and Home's feed from the public API (RD-2, RD-3).
//
// Server-side and anonymous, through `readPublic`, like every other public
// page. An entry this deploy cannot draw is left out rather than failing the
// page, because the API and the site deploy separately.

import {
  HELP_API,
  HELP_KINDS,
  HOME_FEED_API,
  isHelpId,
  type HelpItem,
  type HomeFeedItem,
  type HomeFeedPage,
} from "@openproduct/contracts";
import { fetchFeedPage, isDrawablePost } from "../posts/posts-api";
import { isPublishedPost } from "../posts/published";
import { readPublic, type PublicFetch } from "../public-api";

export function isDrawableHelp(value: unknown): value is HelpItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Partial<HelpItem>;
  return (
    isHelpId(item.id) &&
    (HELP_KINDS as readonly unknown[]).includes(item.kind) &&
    typeof item.title === "string" &&
    typeof item.product === "object" &&
    item.product !== null &&
    typeof item.product.slug === "string" &&
    (item.kind !== "poll" || Array.isArray(item.poll?.choices))
  );
}

/** Everything open: every ask, poll and seat. Null when it could not be read. */
export async function fetchHelp(fetchImpl?: PublicFetch): Promise<HelpItem[] | null> {
  const data = await readPublic<{ items?: unknown }>(HELP_API.list(), fetchImpl);
  return data && Array.isArray(data.items) ? data.items.filter(isDrawableHelp) : null;
}

function itemOf(value: unknown): HomeFeedItem | null {
  if (typeof value !== "object" || value === null) return null;
  const entry = value as { type?: unknown; post?: unknown; help?: unknown };
  if (entry.type === "help" && isDrawableHelp(entry.help)) return { type: "help", help: entry.help };
  if (entry.type === "post" && isDrawablePost(entry.post) && isPublishedPost(entry.post)) return { type: "post", post: entry.post };
  return null;
}

/**
 * A page of Home: the newest posts first, no product twice in a row, and at
 * most one help item in four (`contracts/feed-mix.ts`).
 *
 * WHEN THE API HAS NO SUCH FEED YET the first page falls back to the posts as
 * they are, so a site that deploys a minute ahead of its API shows a feed
 * rather than an apology.
 */
export async function fetchHomeFeed(cursor: string | null = null, fetchImpl?: PublicFetch): Promise<HomeFeedPage | null> {
  const data = await readPublic<{ items?: unknown; next?: unknown; heldHelp?: unknown }>(HOME_FEED_API.feed(cursor), fetchImpl);
  if (data && Array.isArray(data.items)) {
    return {
      items: data.items.map(itemOf).filter((item): item is HomeFeedItem => item !== null),
      next: typeof data.next === "string" && data.next.length > 0 ? data.next : null,
      heldHelp: typeof data.heldHelp === "number" && Number.isFinite(data.heldHelp) ? Math.max(0, Math.floor(data.heldHelp)) : 0,
    };
  }
  if (cursor !== null) return null;
  const page = await fetchFeedPage(null, fetchImpl);
  return page && { items: page.posts.filter(isPublishedPost).map((post) => ({ type: "post", post })), next: null, heldHelp: 0 };
}
