// Which grey shape stands in for a page on its way (RD-6). Pure, so the test
// lane can walk the addresses.

import { sectionFor } from "./section-for";

/** How long a move may take before its shape is drawn: under this a page
 *  that arrives is simply there, and a flash of grey would be the slower
 *  thing to look at. */
export const PENDING_AFTER_MS = 100;

export type PendingShape = "feed" | "products" | "help" | "product";

/** The pages with a shape of their own. Every other move keeps the old page
 *  on screen, or has a `loading.tsx`. */
export function pendingShape(href: string): PendingShape | null {
  const path = href.split(/[?#]/)[0] ?? "";
  if (path === "/" || path.startsWith("/feed/")) return "feed";
  if (path === "/products" || path.startsWith("/products/")) return "products";
  if (path === "/help-wanted" || path.startsWith("/help-wanted/")) return "help";
  // A product's page and its tabs. Its posts, forum and studio are not it.
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 1 && sectionFor(path) === "products") return "product";
  return null;
}
