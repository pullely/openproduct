// What an idle page reads ahead (RD-6): the other two sections, then the links
// the page itself marked. Pure, for the tests.
//
// A SHORT LIST. Every address here is one static document that every
// visitor shares, so reading it costs the site nothing it would not serve
// anyway; and nothing personal is ever on it (`warmable`).

import { warmable } from "../ui/warmable";
import { SECTIONS } from "./shell";

/** Put on a link the page's reader is one press from: the other orders on
 *  Products, a product's other tabs, and the products a list names. A list
 *  can mark every row: only the first few on the page are read, because
 *  `WARM_LIMIT` counts them all together. */
export const WARM_ATTRIBUTE = "data-warm";

const WARM_LIMIT = 8;

/** How long the router keeps a page it read ahead: Next's five minutes. */
export const WARM_FOR_MS = 5 * 60 * 1000;

/** Whether what was read ahead at `readAt` has gone stale by `now`. */
export function goneStale(readAt: number, now: number): boolean {
  return now - readAt >= WARM_FOR_MS;
}

export function warmTargets(pathname: string, marked: readonly string[] = []): readonly string[] {
  return [...new Set([...SECTIONS.map((section) => section.href), ...marked])]
    .filter((href) => href !== pathname && warmable(href))
    .slice(0, WARM_LIMIT);
}
