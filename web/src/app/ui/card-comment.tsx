"use client";

import * as React from "react";
import { MAX_POST_BODY } from "@openproduct/contracts";
import { ConversationLive } from "./conversation-live";
import { BTN_PRIMARY, FOCUS } from "./design-core";
import { AppLink } from "./link";

/**
 * Writing a comment without leaving the card (RD-3).
 *
 * THE SAME FORM AS THE PAGE'S: it posts to the item's own comment route, so
 * it works without this script, a signed-out visitor is sent to sign in, and
 * what they wrote is waiting in the box on the page they come back to (the
 * draft key is the page's). `ConversationLive` shows the comment at once and
 * takes it back if the server refuses it.
 */
export default function CardComment({
  conversation,
  action,
  page,
  draftKey,
  count,
}: {
  conversation: string;
  action: string;
  page: string;
  draftKey: string;
  count: number;
}) {
  const id = React.useId();
  const field = React.useRef<HTMLTextAreaElement>(null);
  React.useEffect(() => {
    try {
      const kept = window.sessionStorage.getItem(draftKey);
      if (kept && field.current && field.current.value === "") field.current.value = kept;
    } catch {
      // No storage, no draft.
    }
    field.current?.focus();
  }, [draftKey]);
  return (
    <div className="w-full pb-3 pt-1" data-card-comment>
      <ConversationLive conversation={conversation} renderedIds={NONE} variant="comment" draftKey={draftKey}>
        <form method="post" action={action} data-live="post" className="grid justify-items-start gap-2.5">
          <label htmlFor={id} className="sr-only">
            Your comment
          </label>
          <textarea
            ref={field}
            id={id}
            name="body"
            required
            rows={2}
            maxLength={MAX_POST_BODY}
            placeholder="Write a comment"
            onInput={(event) => {
              try {
                window.sessionStorage.setItem(draftKey, event.currentTarget.value);
              } catch {
                // No storage, no draft.
              }
            }}
            className="box-border w-full resize-y rounded-[12px] border border-border bg-card px-[13px] py-[11px] text-[16px] leading-[1.5] text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
          <span className="flex flex-wrap items-center gap-4">
            <button type="submit" className={`${BTN_PRIMARY} cursor-pointer border-0 font-semibold ${FOCUS}`}>
              Post comment
            </button>
            {count > 0 ? (
              <AppLink href={`${page}#comments`} className={`text-[13px] font-semibold ${FOCUS}`}>
                {count === 1 ? "See the comment" : `See all ${count} comments`}
              </AppLink>
            ) : null}
          </span>
        </form>
      </ConversationLive>
    </div>
  );
}
const NONE: readonly string[] = [];
