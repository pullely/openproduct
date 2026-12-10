"use client";

import * as React from "react";

import type { MyAskReply, PublicAsk } from "@openproduct/contracts";

import { FOCUS } from "../../ui/design-core";
import { setMyAskReply } from "../../ui/overlay";
import { useCrewOf, useMyAskReply } from "../../ui/use-overlay";

import { askDraftKey, askRowId } from "./asks-view";

// EVERY PRODUCT PAGE DOWNLOADS THIS FILE, so it holds the one button every
// visitor is shown and the question of who is looking. The pop-up, and what
// a row says to somebody who already replied or who is on the crew, are
// fetched when they are first needed.
const AskDialog = React.lazy(() => import("./ask-dialog").then((module) => ({ default: module.AskDialog })));
const AskMine = React.lazy(() => import("./ask-mine").then((module) => ({ default: module.AskMine })));

const BTN_INK = `inline-flex h-[36px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border-0 bg-primary px-4 text-[13px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 max-sm:h-[44px] max-sm:w-full ${FOCUS}`;

/**
 * An ask's one control (openproduct-asks AK-1).
 *
 *   a visitor             "Help with this": opens the ask's pop-up — what to
 *                         do, what each side gets, and the reply form
 *   who already replied   their reply's state ("Sent", "Accepted", …), from
 *                         the overlay, after load; it opens the same pop-up
 *                         on where the reply is and how to share it
 *   accepted, not said    the question only they can answer, under the row:
 *                         show my name, or keep it private
 *   the crew              a link to the studio, where replies are read
 *
 * THE CACHED PAGE SAYS "Help with this" TO EVERYBODY. What is the visitor's
 * own draws in their own browser once the overlay has answered (`ask-mine`).
 */
export function AskAction({
  slug,
  tagline,
  productUrl,
  ask,
}: {
  slug: string;
  tagline: string | null;
  productUrl: string | null;
  ask: PublicAsk;
}) {
  const fromOverlay = useMyAskReply(ask.id);
  const crew = useCrewOf(slug);
  // What the server just answered, kept here too: the overlay takes it when
  // it is `ready`, and this holds it for a page whose overlay read failed.
  const [local, setLocal] = React.useState<MyAskReply | null>(null);
  const [open, setOpen] = React.useState(false);
  const [justSent, setJustSent] = React.useState(false);
  const mine = local ?? fromOverlay;
  const control = React.useRef<HTMLSpanElement | null>(null);
  const wasOpen = React.useRef(false);

  // Back from sign-in at this ask's row, with the words kept: open it again.
  React.useEffect(() => {
    try {
      if (window.location.hash === `#${askRowId(ask.id)}` && window.sessionStorage.getItem(askDraftKey(ask.id))) setOpen(true);
    } catch {
      // No storage, no draft: the row is where they landed.
    }
  }, [ask.id]);

  // The pop-up hands focus back to what opened it. A reply sent while it was
  // open replaced that button with the reply's state, so when the pop-up
  // closes onto nothing, focus goes to the row's control as it now is.
  React.useEffect(() => {
    if (wasOpen.current && !open && document.activeElement === document.body) {
      control.current?.querySelector<HTMLElement>("button, a")?.focus();
    }
    wasOpen.current = open;
  }, [open]);

  const took = React.useCallback((reply: MyAskReply, fresh: boolean) => {
    setLocal(reply);
    setMyAskReply(reply);
    if (fresh) setJustSent(true);
  }, []);

  return (
    <span ref={control} className="contents">
      {mine || crew ? (
        <React.Suspense fallback={null}>
          <AskMine slug={slug} ask={ask} mine={mine} crew={crew} onOpen={() => setOpen(true)} onReply={took} />
        </React.Suspense>
      ) : (
        <button type="button" data-ask-help onClick={() => setOpen(true)} className={BTN_INK}>
          Help with this
          <span className="sr-only">: {ask.title}</span>
        </button>
      )}
      {open ? (
        <React.Suspense fallback={null}>
          <AskDialog
            slug={slug}
            tagline={tagline}
            productUrl={productUrl}
            ask={ask}
            mine={mine}
            justSent={justSent}
            onReply={took}
            onClose={() => {
              setOpen(false);
              setJustSent(false);
            }}
          />
        </React.Suspense>
      ) : null}
    </span>
  );
}
