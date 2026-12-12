// The Asks tab's rules, as plain functions (openproduct-asks AK-1).
//
// PURE, AND NO JSX: the web test lane is module-level. What the tab's
// components decide, they decide by calling something here.

import type { AskTag } from "@openproduct/contracts";

/** The asks' anchor: "Help out" and the hero's count land here. */
export const ASKS_ANCHOR = "asks";

/**
 * A tag's fill, as a whole class name — written out, never built from the
 * tag, or Tailwind would not emit it. A fill and never a word's colour: the
 * word beside it says the tag (`globals.css`, the five tags).
 */
export const ASK_TAG_FILL: Readonly<Record<AskTag, string>> = {
  product: "bg-tag-product",
  build: "bg-tag-build",
  test: "bg-tag-test",
  grow: "bg-tag-grow",
  advise: "bg-tag-advise",
};

/** One ask's row on the tab: where an inbox row and a return from sign-in land. */
export function askRowId(askId: string): string {
  return `ask-${askId}`;
}

/**
 * The address of one ask's row on its product's Asks tab — where a Help
 * wanted post's "Help with this" and the Help wanted page's ask card land
 * (AK-2). Spelled here rather than through `productAsksPath`, so a feed page
 * that only links to an ask does not download the asks contract to do it.
 */
export function askRowHref(slug: string, askId: string): string {
  return `/${slug}/asks#${askRowId(askId)}`;
}

/** Where this tab's session storage keeps one ask's unsent reply (the
 *  pop-up writes it; the row reads only whether there is one). */
export function askDraftKey(askId: string): string {
  return `op.ask-draft.${askId}`;
}
