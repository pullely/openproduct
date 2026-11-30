"use client";

import * as React from "react";
import { createPortal } from "react-dom";

import { FOCUS } from "../../ui/design";
import { AppLink } from "../../ui/link";

import { STUDIO_LINK_LABEL, VIEW_SWITCH_SLOT_ID, settingsHref } from "./gate";
import { useMaker } from "./use-maker";

/**
 * THE STUDIO, FROM THE PRODUCT PAGE (owner request, 2026-11-30). This was the
 * Manage / Visitor switch: two ways of looking at one page, one of them an
 * editor. There is one editor now — the studio's single page — so the crew
 * get one control here, a link to it, in the same header slot. Everybody
 * else, and a crew member who only reads, gets nothing.
 */
export function ViewSwitch({ slug }: { slug: string }) {
  const { writes, crew } = useMaker(slug);
  const [slot, setSlot] = React.useState<HTMLElement | null>(null);

  React.useEffect(() => {
    setSlot(document.getElementById(VIEW_SWITCH_SLOT_ID));
  }, []);

  if (!writes || crew === null || slot === null) return null;

  return createPortal(
    <AppLink
      href={settingsHref(crew)}
      data-view-switch
      aria-label={`${STUDIO_LINK_LABEL}: edit this product`}
      title="Edit this product in the studio"
      className={`inline-flex h-[34px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-foreground/[0.06] px-3.5 text-[13px] font-semibold text-foreground no-underline hover:bg-foreground/[0.1] max-sm:h-[44px] max-sm:w-[44px] max-sm:px-0 ${FOCUS}`}
    >
      <svg
        width="16"
        height="16"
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
      <span className="max-sm:hidden">{STUDIO_LINK_LABEL}</span>
    </AppLink>,
    slot,
  );
}
