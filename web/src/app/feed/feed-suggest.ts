// What the side columns list (openproduct-redesign OPR-3, RD-2): "Worth
// following" and "Most upvoted", both from the directory's own first page.
//
// PURE, and apart from `feed-copy.ts` on purpose: these read the catalogue's
// comparator (`orderBuilds`), which the server page needs and the browser's
// list does not.

import { TOPIC_FACET, labelOf, orderBuilds, type MediaThumbnail, type PublicProfileCard } from "@openproduct/contracts";

import { upvotesOf } from "./products";

/** How many products "Worth following" lists. */
export const WORTH_FOLLOWING_LIMIT = 3;

/** One row of "Worth following": a PRODUCT. There is no person shape here to
 *  fill by mistake (the owner's rule: a person is followed from their own
 *  profile). */
export interface WorthFollowing {
  readonly slug: string;
  readonly line: string;
  readonly thumbnail: MediaThumbnail | null;
}

/**
 * "Worth following": the directory's most active products, those the reader
 * has seen least of on this page first.
 *
 * FROM THE DIRECTORY'S OWN ORDER (`orderBuilds`, the published comparator),
 * so nothing here decides who is worth anything. `onPage` is the slug of each
 * card beside the list, one entry per card: a product with a card there
 * already offers its Follow, so the ones without come first. The mixed feed
 * shows almost every product on its first page, so "none of those on the
 * page" would leave the card empty.
 */
export function worthFollowing(
  cards: readonly PublicProfileCard[],
  onPage: readonly string[] = [],
  limit = WORTH_FOLLOWING_LIMIT,
): WorthFollowing[] {
  const seen = (slug: string) => onPage.filter((shown) => shown === slug).length;
  return orderBuilds(cards, "most-active")
    .map((card) => ({ card, times: seen(card.slug) }))
    .sort((a, b) => a.times - b.times)
    .slice(0, limit)
    .map(({ card }) => ({ slug: card.slug, line: card.tagline ?? "Product", thumbnail: card.thumbnail }));
}

/** How many products "Most upvoted" lists. */
export const MOST_UPVOTED_LIMIT = 3;

export interface MostUpvoted extends WorthFollowing {
  readonly votes: number;
  readonly category: string | null;
}

/** The products with the most upvotes; none without one. */
export function mostUpvoted(cards: readonly PublicProfileCard[], limit = MOST_UPVOTED_LIMIT): MostUpvoted[] {
  return orderBuilds(cards, "upvoted")
    .map((card) => ({
      slug: card.slug,
      line: card.tagline ?? "Product",
      thumbnail: card.thumbnail,
      votes: upvotesOf(card),
      category: card.category ? (labelOf(TOPIC_FACET, card.category) ?? card.category) : null,
    }))
    .filter((row) => row.votes > 0)
    .slice(0, limit);
}
