"use client";

import { FOCUS } from "../../ui/design";
import { AppLink } from "../../ui/link";

import { settingsHref } from "./gate";
import { useMaker } from "./use-maker";

/**
 * "Edit" beside a section of the product page (owner request, 2026-12-01).
 *
 * The product page stays the page everybody gets (2026-11-30): it edits
 * nothing itself. What the crew who write get is a way in that is where they
 * are looking — one link per section, to the studio card that edits it,
 * opened (`#{card}` opens an in-place card on arrival; `in-place.tsx`).
 *
 * THE SAME GATE AS THE HEADER'S STUDIO LINK: the overlay said this visitor
 * is on the crew in a role that writes. Before that — on the server, in the
 * cached page, for every visitor — it is nothing.
 */
export type StudioCard = "about" | "topics" | "media" | "product" | "people" | "launches" | "asks";

export function studioCardHref(crew: { org: string; profile: string }, card: StudioCard): string {
  return `${settingsHref(crew)}#${card}`;
}

export function SectionEditLink({ slug, card, what }: { slug: string; card: StudioCard; what: string }) {
  const { writes, crew } = useMaker(slug);
  if (!writes || crew === null) return null;
  return (
    <AppLink
      href={studioCardHref(crew, card)}
      data-section-edit={card}
      aria-label={`Edit ${what}`}
      title={`Edit ${what} in the studio`}
      className={`tap-h inline-flex shrink-0 items-center gap-1 rounded-full px-2 text-[13px] font-semibold text-copy no-underline hover:bg-foreground/[0.06] ${FOCUS}`}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
      </svg>
      Edit
    </AppLink>
  );
}
