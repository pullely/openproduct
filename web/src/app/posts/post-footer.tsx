import { productPostPagePath, type PublicProductPost } from "@openproduct/contracts";

import { CardActions } from "../ui/card-actions";
import { conversationKey } from "../ui/live-posts";
import { postHeadline } from "./blocks";
import { postShare } from "./post-share-subject";
import { ReactionPicker, ReactionSummary } from "./reaction-control";
import { safeCounts } from "./reactions";

// The full card's footer (RD-3): react, comment, share, and what readers
// have already said at the far end.
//
// A FILE OF ITS OWN, beside `post-card.tsx`: it is the one part of a card
// that imports the client controls, and a page downloads the code of every
// client component its files import. The feed and the builder's preview draw
// full cards and hand this to the card as its `footer`; a page of compact
// cards never imports it.
//
// COUNTS ARE SHOWN ONLY ABOVE ZERO: a row of zeros reads as nobody being here.

export function PostFooter({ post, returnTo }: { post: PublicProductPost; returnTo: string }) {
  const page = productPostPagePath(post.product.slug, post.id);
  return (
    <CardActions
      className="px-[18px] pb-2 pt-1.5"
      lead={<ReactionPicker postId={post.id} returnTo={returnTo} />}
      talk={{
        conversation: conversationKey("thread", post.threadId ?? post.id),
        page,
        action: `${page}/comment`,
        draftKey: `op.draft.post.${post.id}`,
        count: Math.max(0, Math.floor(post.commentCount)),
        title: postHeadline(post),
      }}
      share={postShare(post)}
    >
      <div data-post-summary className="ml-auto flex items-center pr-1.5 text-[13px] text-muted-foreground empty:hidden">
        <ReactionSummary postId={post.id} reactions={safeCounts(post.reactions)} />
      </div>
    </CardActions>
  );
}
