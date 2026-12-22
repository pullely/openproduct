"use client";

import * as React from "react";
import { ASK_TAG_LABELS, HELP_KIND_LABELS, crewRoleWrites, helpItemPath, type HelpItem } from "@openproduct/contracts";
import { studioCardHref } from "../[slug]/maker/section-edit";
import { ASK_TAG_FILL } from "../[slug]/asks/asks-view";
import { CardActions, type CardConversation } from "../ui/card-actions";
import { FOCUS } from "../ui/design-core";
import { G_ARROW, G_CHECK, G_POLL, Glyph } from "../ui/glyph";
import { AppLink } from "../ui/link";
import { conversationKey } from "../ui/live-posts";
import { ProductTile } from "../ui/product-tile";
import type { ShareSubject } from "../ui/share-subject";
import { myAskReply, useCrewOf, useOverlay } from "../ui/use-overlay";
import { Ballot, usePoll } from "./ballot";
import {
  helpActionLabel,
  helpKindOnShare,
  helpShareFacts,
  helpShareText,
  helpSpotsLine,
  helpTimeLine,
  helpTitle,
} from "./help-view";

const HelpDialog = React.lazy(() => import("./help-dialog"));

export function helpShare(item: HelpItem): ShareSubject {
  return {
    path: helpItemPath(item.product.slug, item.id),
    product: item.product,
    what: item.kind === "seat" ? "open seat" : item.kind,
    kind: helpKindOnShare(item.kind),
    title: helpTitle(item),
    text: helpShareText(item),
    facts: helpShareFacts(item),
    image: null,
  };
}

export function helpConversation(item: HelpItem): CardConversation {
  const page = helpItemPath(item.product.slug, item.id);
  return {
    // Before the first comment there is no thread to name, so the item's own
    // id stands in; the comment route answers with the thread it made.
    conversation: conversationKey("thread", item.threadId ?? item.id),
    page,
    action: `${page}/comment`,
    draftKey: `op.draft.help.${item.id}`,
    count: item.commentCount,
    title: helpTitle(item),
  };
}

/** What kind of help this is, before what it asks for. */
export function KindPill({ kind, lead = false }: { kind: HelpItem["kind"]; lead?: boolean }) {
  return (
    <span data-help-kind={kind} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-secondary px-[11px] py-[3px] text-[13px] font-medium text-foreground">
      {kind === "poll" ? <Glyph d={G_POLL} size={14} /> : null}
      {lead ? "Help wanted · " : null}
      {HELP_KIND_LABELS[kind]}
    </span>
  );
}

/**
 * An ask, a poll or an open seat, as one compact card (RD-3).
 *
 * ONE CARD ON EVERY SURFACE: Home, Help wanted, the product's own tab and
 * the item's page draw this, so an ask looks like itself wherever a reader
 * meets it. On Home (`onHome`) it says "Help wanted" before its kind and its
 * act is a word at the end of the row; elsewhere the act is the round arrow.
 *
 * THE TITLE IS A LINK TO THE ITEM'S PAGE and a press opens the pop-up over
 * the page instead (the owner's ask: "instead of going into the page"). With
 * no script, or with a modifier key, it is the link.
 */
export function HelpCard({ item, onHome = false, headingLevel = 2 }: { item: HelpItem; onHome?: boolean; headingLevel?: 2 | 3 }) {
  const [open, setOpen] = React.useState(false);
  const ids = React.useMemo(() => (item.kind === "ask" ? [item.id] : []), [item.id, item.kind]);
  const state = useOverlay(NONE, NONE, NONE, NONE, NONE, ids);
  const { voted } = usePoll(item);
  const sent = voted || myAskReply(state, item.id) !== null;
  const title = helpTitle(item);
  const product = `/${item.product.slug}`;
  const page = helpItemPath(item.product.slug, item.id);
  const spots = helpSpotsLine(item);
  const time = helpTimeLine(item);
  // The crew that asked does not answer itself: its button goes to the
  // replies, in the studio. After load, like everything only a crew sees.
  const crew = useCrewOf(item.product.slug);
  const replies = crew !== null && crewRoleWrites(crew.role) && item.kind !== "seat" ? studioCardHref(crew, "asks") : null;
  const act = replies ? "See replies" : sent ? "Sent" : helpActionLabel(item.kind);
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const press = (event: React.MouseEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setOpen(true);
  };
  return (
    <article
      aria-label={`${HELP_KIND_LABELS[item.kind]} from ${item.product.name}: ${title}`}
      data-help-card={item.id}
      className="relative flex items-start gap-4 rounded-[16px] border border-border bg-card px-6 pb-3 pt-[22px] max-sm:gap-3 max-sm:px-4 max-sm:pb-2 max-sm:pt-[18px]"
    >
      <AppLink href={product} tabIndex={-1} aria-hidden="true" className="shrink-0 max-sm:mt-0.5">
        <ProductTile slug={item.product.slug} thumbnail={item.product.logo} size={48} className="max-sm:h-[36px] max-sm:w-[36px] max-sm:rounded-[9px]" />
      </AppLink>
      <div className="grid min-w-0 flex-1 justify-items-start">
        <div className={`flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[14px] ${onHome ? "" : "pr-[58px]"}`}>
          <AppLink href={product} className={`tap font-medium text-foreground no-underline hover:underline ${FOCUS}`}>
            {item.product.name}
          </AppLink>
          <KindPill kind={item.kind} lead={onHome} />
        </div>
        <Heading className={`m-0 mt-2.5 text-[16px] font-semibold leading-[1.4] text-foreground [overflow-wrap:anywhere] max-sm:text-[15px] ${onHome ? "" : "pr-[58px]"}`}>
          <AppLink href={page} onClick={press} aria-haspopup="dialog" data-help-open className={`text-foreground max-sm:py-[14px] no-underline hover:underline ${FOCUS}`}>
            {title}
          </AppLink>
        </Heading>
        <div className="mt-2 flex flex-wrap items-center gap-x-[18px] gap-y-1 text-[14px] text-foreground">
          {item.tag ? (
            <span className="inline-flex items-center gap-[7px]">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${ASK_TAG_FILL[item.tag]}`} />
              Skill: {ASK_TAG_LABELS[item.tag]}
            </span>
          ) : null}
          {time ? <span>{time}</span> : null}
          {spots ? <span>{spots}</span> : null}
        </div>
        {item.kind === "poll" ? <Ballot item={item} onReason={() => setOpen(true)} /> : null}
        <CardActions talk={helpConversation(item)} share={helpShare(item)} className="mt-2 w-full">
          {onHome && (item.kind !== "poll" || sent || replies) ? (
            <AppLink
              href={replies ?? page}
              {...(replies ? {} : { onClick: press, "aria-haspopup": "dialog" as const })}
              data-help-act
              className={`ml-auto inline-flex h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-secondary px-[17px] text-[14px] font-semibold text-foreground no-underline hover:bg-border max-sm:h-[44px] max-sm:px-[15px] ${FOCUS}`}
            >
              {sent && !replies ? <Glyph d={G_CHECK} size={16} className="text-success" /> : null}
              {act}
              <span className="sr-only">: {title}</span>
            </AppLink>
          ) : null}
        </CardActions>
      </div>
      {onHome ? null : (
        <AppLink
          href={replies ?? page}
          {...(replies ? {} : { onClick: press, "aria-haspopup": "dialog" as const })}
          data-help-act
          title={act}
          className={`absolute right-6 top-[22px] grid h-[44px] w-[44px] place-items-center rounded-full bg-secondary no-underline hover:bg-border max-sm:right-3.5 max-sm:top-4 ${sent && !replies ? "text-success" : "text-foreground"} ${FOCUS}`}
        >
          <Glyph d={sent && !replies ? G_CHECK : G_ARROW} />
          <span className="sr-only">
            {act}: {title}
          </span>
        </AppLink>
      )}
      {open ? (
        <React.Suspense fallback={null}>
          <HelpDialog item={item} onClose={() => setOpen(false)} />
        </React.Suspense>
      ) : null}
    </article>
  );
}
const NONE: readonly string[] = [];
