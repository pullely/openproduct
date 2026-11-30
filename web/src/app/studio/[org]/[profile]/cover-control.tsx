"use client";

// "Change background", on the hero's band (the single page, 2026-11-30).
//
// On the overview the media manager is on the page, and it takes this click:
// the file chosen becomes the HERO, queued in the manager where its sentence
// is written and its upload shows progress (`media/media-island.tsx`, which
// listens for `data-add-media`). Anywhere else — a step's page, or with no
// script — it is a link to the overview's media card.

import { AppLink } from "../../../ui/link";

/** The attribute the media manager listens for: the kind the next file is. */
export const ADD_MEDIA_ATTRIBUTE = "data-add-media";

export function CoverControl({ href, hasCover }: { href: string; hasCover: boolean }) {
  return (
    <AppLink
      href={href}
      {...{ [ADD_MEDIA_ATTRIBUTE]: "hero" }}
      className="tap inline-flex h-8 items-center gap-1.5 rounded-full bg-card/90 px-3 text-[13px] font-medium text-foreground no-underline border border-line backdrop-blur hover:bg-card"
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="12" height="10" rx="2" />
        <path d="M2.5 11l3.5-3.5 3 3 2-2 2.5 2.5" />
      </svg>
      {hasCover ? "Change background" : "Add a background"}
    </AppLink>
  );
}
