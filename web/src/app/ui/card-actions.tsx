"use client";

import * as React from "react";
import { FOCUS } from "./design-core";
import { G_COMMENT, Glyph } from "./glyph";
import { LiveBump } from "./live-bump";
import { AppLink } from "./link";
import { ShareButton } from "./share-button";
import type { ShareSubject } from "./share-subject";

const CardComment = React.lazy(() => import("./card-comment"));

export interface CardConversation {
  /** The key the page's own thread uses, so a comment written on the card is
   *  counted on the page and the other way round. */
  readonly conversation: string;
  /** The page of the item, and where its comment form posts. */
  readonly page: string;
  readonly action: string;
  readonly draftKey: string;
  readonly count: number;
  readonly title: string;
}

/**
 * The row under every card (RD-3): react when there is something to react
 * to, comment, share, and the card's own act at the far end.
 *
 * COMMENT IS A LINK FIRST. Without this script it opens the item's page at
 * the comment box; with it, the box opens under the card.
 */
export function CardActions({
  lead,
  talk,
  share,
  children,
  className = "",
}: {
  lead?: React.ReactNode;
  talk: CardConversation;
  share: ShareSubject;
  children?: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className={className}>
      <div className="-ml-[11px] flex items-center gap-1" data-card-actions>
        {lead}
        <AppLink
          href={`${talk.page}#comment`}
          data-post-comments
          aria-expanded={open}
          title="Comment"
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            setOpen((was) => !was);
          }}
          className={`inline-flex h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-full px-[11px] text-[13px] text-foreground no-underline hover:bg-secondary aria-expanded:bg-secondary max-sm:h-[44px] max-sm:min-w-[44px] ${FOCUS}`}
        >
          <Glyph d={G_COMMENT} />
          <span className="sr-only">Comment: {talk.title}</span>
          <LiveBump base={talk.count} conversation={talk.conversation} />
        </AppLink>
        <ShareButton subject={share} />
        {children}
      </div>
      {open ? (
        <React.Suspense fallback={null}>
          <CardComment conversation={talk.conversation} action={talk.action} page={talk.page} draftKey={talk.draftKey} count={talk.count} />
        </React.Suspense>
      ) : null}
    </div>
  );
}
