"use client";

import * as React from "react";

import {
  LISTING_SETTINGS_SEGMENT,
  listingBasePath,
  myAskReplyLabel,
  myAskReplyLine,
  type MyAskReply,
  type OverlayCrew,
  type PublicAsk,
} from "@openproduct/contracts";

import { FOCUS } from "../../ui/design-core";
import { AppLink } from "../../ui/link";

import { sendAskNamed } from "./ask-act";

const BTN = `inline-flex h-[36px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border-0 px-4 text-[13px] font-semibold no-underline transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-60 max-sm:h-[44px] max-sm:w-full ${FOCUS}`;
const BTN_INK = `${BTN} bg-primary text-primary-foreground`;
const BTN_QUIET = `${BTN} bg-foreground/[0.06] text-foreground`;

/**
 * The helper's half of a credit (openproduct-asks AK-1): say whether an
 * accepted reply may name its author. One act, used under the row and in
 * the pop-up; the server's answer is handed back to the row.
 */
export function useAskNaming(mine: MyAskReply | null, onReply: (reply: MyAskReply, fresh: boolean) => void) {
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  const name = (named: boolean) => {
    if (!mine || busy) return;
    setBusy(true);
    setFailed(null);
    void (async () => {
      const result = await sendAskNamed(mine.replyId, named);
      setBusy(false);
      if (!result.ok) {
        setFailed(result.message);
        return;
      }
      onReply(result.reply, false);
    })();
  };
  return { name, busy, failed };
}

/**
 * What an ask's row says to somebody it is not a plain invitation for
 * (openproduct-asks AK-1): the crew, who read replies in the studio and
 * cannot answer their own ask; and a visitor who already replied — their
 * reply's state, and, once the crew accepted it, the question only they can
 * answer.
 *
 * NEVER IN THE CACHED PAGE, and fetched only for these two readers: the row
 * every visitor downloads is the one button (`ask-action.tsx`).
 */
export function AskMine({
  slug,
  ask,
  mine,
  crew,
  onOpen,
  onReply,
}: {
  slug: string;
  ask: PublicAsk;
  mine: MyAskReply | null;
  crew: OverlayCrew | null;
  onOpen: () => void;
  onReply: (reply: MyAskReply, fresh: boolean) => void;
}) {
  const naming = useAskNaming(mine, onReply);

  if (!mine) {
    if (!crew || crew.slug !== slug) return null;
    return (
      <AppLink href={`${listingBasePath(crew.org, crew.profile)}/${LISTING_SETTINGS_SEGMENT}#asks`} data-ask-manage className={BTN_QUIET}>
        Replies in Studio
        <span className="sr-only">: {ask.title}</span>
      </AppLink>
    );
  }

  const waiting = mine.status === "accepted" && mine.named === null;
  return (
    <>
      <button type="button" data-ask-mine={mine.status} onClick={onOpen} className={BTN_QUIET}>
        {mine.status === "accepted" && mine.named === true ? "Credited" : myAskReplyLabel(mine, ask.audience)}
        <span className="sr-only">: {ask.title}</span>
      </button>
      {waiting ? (
        <div data-ask-consent className="flex basis-full flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] bg-card px-3 py-2.5">
          <span className="min-w-0 flex-[1_1_220px] text-[13px] leading-[1.45] text-copy">{myAskReplyLine(mine)}</span>
          <span className="flex flex-wrap gap-2 max-sm:w-full">
            <button type="button" disabled={naming.busy} onClick={() => naming.name(true)} className={BTN_INK}>
              Show my name
            </button>
            <button type="button" disabled={naming.busy} onClick={() => naming.name(false)} className={BTN_QUIET}>
              Keep it private
            </button>
          </span>
          {naming.failed ? (
            <span role="alert" className="basis-full text-[13px] text-destructive">
              {naming.failed}
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
