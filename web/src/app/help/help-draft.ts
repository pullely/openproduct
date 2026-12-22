"use client";

import * as React from "react";
import { helpItemPath } from "@openproduct/contracts";
import { HELP_SEND_HASH, helpDraftKey, readHelpDraft, type HelpDraft } from "./help-view";

/**
 * The answer a visitor is writing, kept in this tab (RD-3).
 *
 * ONE DRAFT PER ITEM, SHARED BY THE CARD AND THE POP-UP: a choice picked on
 * the card is already picked when the pop-up opens, and an answer survives
 * the trip through the sign-in page. `sessionStorage` rather than state,
 * because the sign-in is a page load; a browser that refuses it loses the
 * draft at the sign-in and nothing else.
 */
const EMPTY: HelpDraft = Object.freeze({ answer1: "", answer2: "", rating: null, choice: null });
const held = new Map<string, HelpDraft>();
const listeners = new Set<() => void>();

function stored(id: string): HelpDraft | null {
  try {
    return readHelpDraft(window.sessionStorage.getItem(helpDraftKey(id)));
  } catch {
    return null;
  }
}

export function helpDraft(id: string): HelpDraft {
  return held.get(id) ?? EMPTY;
}

export function setHelpDraft(id: string, change: Partial<HelpDraft> | null): void {
  if (change === null) held.delete(id);
  else held.set(id, { ...helpDraft(id), ...change });
  try {
    if (change === null) window.sessionStorage.removeItem(helpDraftKey(id));
    else window.sessionStorage.setItem(helpDraftKey(id), JSON.stringify(helpDraft(id)));
  } catch {
    // Storage refused: the draft lives as long as the page does.
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useHelpDraft(id: string): HelpDraft {
  const draft = React.useSyncExternalStore(
    subscribe,
    () => helpDraft(id),
    () => EMPTY,
  );
  React.useEffect(() => {
    if (held.has(id)) return;
    const kept = stored(id);
    if (kept) {
      held.set(id, kept);
      for (const listener of listeners) listener();
    }
  }, [id]);
  return draft;
}

/** Sign in, then come back to the item's own page, which sends the draft. */
export function signInToSend(slug: string, id: string): void {
  window.location.assign(`/signin?return_to=${encodeURIComponent(`${helpItemPath(slug, id)}${HELP_SEND_HASH}`)}`);
}
