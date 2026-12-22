"use client";

import * as React from "react";

import { hintedSignedIn } from "../ui/use-toggle";
import { subscribeVisitor, unknownVisitor, visitorSnapshot } from "../ui/visitor";
import { FEED_MINE_PATH, parseFeedMine, type FeedMine } from "./feed-copy";

// The one signed-in read behind Home's personal parts: the post box, the
// profile card and the Following list. Asked once for the life of the tab,
// however many of them are on the page.

let mine: FeedMine | null = null;
let asked = false;
let answered = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function ask(): void {
  if (asked) return;
  asked = true;
  fetch(FEED_MINE_PATH, { headers: { accept: "application/json" }, credentials: "same-origin", cache: "no-store" })
    // 204 is "signed out, or it could not be read": one answer, and the page
    // is already the right page for it.
    .then((response) => (response.status === 200 ? response.json() : null))
    .then((body: unknown) => {
      mine = parseFeedMine(body);
    })
    .catch(() => {})
    .finally(() => {
      answered = true;
      for (const listener of listeners) listener();
    });
}

const current = (): FeedMine | null => mine;
const nothing = (): FeedMine | null => null;

const hasAnswered = (): boolean => answered;
const notYet = (): boolean => false;

/** Whether the read has come back, whatever it said. */
export function useFeedMineAnswered(): boolean {
  return React.useSyncExternalStore(subscribe, hasAnswered, notYet);
}

/** What the page knows about the visitor, or null: signed out, not answered
 *  yet, or not readable. Null is always the right page for everybody. */
export function useFeedMine(): FeedMine | null {
  const state = React.useSyncExternalStore(subscribe, current, nothing);
  const signedIn = React.useSyncExternalStore(subscribeVisitor, visitorSnapshot, unknownVisitor).signedIn;
  React.useEffect(() => {
    if (hintedSignedIn() || signedIn) ask();
  }, [signedIn]);
  return state;
}
