// What a share is about (RD-3): plain data, so a server component can hand it
// to the button and the pop-up draws it only when somebody presses Share.

import type { MediaThumbnail } from "@openproduct/contracts";

export interface ShareSubject {
  /** The page the link opens, from the site's root. */
  readonly path: string;
  readonly product: { readonly slug: string; readonly name: string; readonly logo: MediaThumbnail | null };
  /** "Share this …". */
  readonly what: "ask" | "poll" | "open seat" | "post" | "product";
  /** The small word beside the product's name on the card: "Poll", "Release". */
  readonly kind: string;
  readonly title: string;
  /** The text that goes with the link. */
  readonly text: string;
  /** The line under the title; the site's address follows it. */
  readonly facts: string;
  /** The picture the page carries. Without one the card is drawn. */
  readonly image: { readonly src: string; readonly alt: string } | null;
}

/** The page's whole address: the site's own when this build knows it. */
export function shareAddress(origin: string | null, path: string): string {
  const base = origin ?? (typeof window === "undefined" ? "" : window.location.origin);
  return `${base}${path}`;
}

/** LinkedIn takes the address and nothing else: its page reads the title and
 *  the picture off ours, and there is no field for a text. */
export function linkedInShareHref(url: string): string {
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
}

export function xShareHref(url: string, text: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
}
