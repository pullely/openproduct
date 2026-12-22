import type { HomeFeedItem } from "@openproduct/contracts";
import { homeFeedItemId } from "@openproduct/contracts";

import { HelpCard } from "../help/help-card";
import { ProductPostCard } from "../posts/post-card";
import { PostFooter } from "../posts/post-footer";
import { FEED_CARD_ATTRIBUTE } from "./feed-copy";

/**
 * The feed's cards, as list items: something shipped is a full post card with
 * its footer, something asked for is the help card (RD-2).
 *
 * A FILE OF ITS OWN, with no client code in it, because it is drawn twice:
 * by the server for the first page, and by `feed-posts.tsx` for the pages
 * after it, which fetches this file only when there is a second page to draw.
 */
export function FeedCards({ items, returnTo }: { items: readonly HomeFeedItem[]; returnTo: string }) {
  return (
    <>
      {items.map((item) => (
        <li key={homeFeedItemId(item)} {...{ [FEED_CARD_ATTRIBUTE]: item.type === "post" ? item.post.kind : "help" }}>
          {item.type === "post" ? (
            <ProductPostCard
              post={item.post}
              variant="feed"
              returnTo={returnTo}
              headingLevel={2}
              footer={<PostFooter post={item.post} returnTo={returnTo} />}
            />
          ) : (
            <HelpCard item={item.help} onHome />
          )}
        </li>
      ))}
    </>
  );
}
