"use client";

// Edited where it is seen (owner request, 2026-11-30): the listing's single
// page. Every section of the overview is drawn as it reads, with a pencil;
// the pencil opens that section's own form IN ITS CARD, and a save closes it.
//
// NOTHING NEW REACHES THE SERVER. The editor handed in is the step's own form
// — same fields, same intent, same `actions` route — and `StudioLive` posts
// it in the background as it always did (`data-live="stay"`). What changed is
// only where the form is drawn: in the card, rather than on a page of its own.
//
// WITHOUT SCRIPT every pencil is still a link to the step that edits it, and
// those pages are still there. This island only intercepts the click.
//
// ANY LINK CAN OPEN A CARD. A link anywhere on the page that says
// `data-inplace="<id>"` (the hero's pencil, "Add a category", a completeness
// row) opens the card of that id and scrolls it into view, so one section is
// never two editors.

import * as React from "react";

/** The attribute a link carries to open a card in place rather than navigate. */
export const INPLACE_ATTRIBUTE = "data-inplace";
/** The attribute a control inside an editor carries to close it. */
export const INPLACE_CANCEL = "data-inplace-cancel";
/** What `StudioLive` dispatches on a form whose background save landed. */
export const STUDIO_SAVED_EVENT = "studio:saved";

export function InPlace({
  id,
  read,
  editor,
}: {
  /** The card's id: the target `data-inplace` links name. */
  id: string;
  /** The section as it reads, pencil included. */
  read: React.ReactNode;
  /** The section's form. */
  editor: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const box = React.useRef<HTMLDivElement | null>(null);

  // Links anywhere on the page that name this card.
  React.useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = (event.target as Element | null)?.closest?.(`[${INPLACE_ATTRIBUTE}]`);
      if (!link || link.getAttribute(INPLACE_ATTRIBUTE) !== id) return;
      // CAPTURE, and stopped: `next/link` navigates from React's own handler
      // at the root, which a bubbling listener on the document runs after.
      event.preventDefault();
      event.stopPropagation();
      setOpen(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [id]);

  // ARRIVING AT `#{id}` OPENS IT (2026-12-01): the product page's "Edit"
  // beside a section links here, and the person came to change that section.
  React.useEffect(() => {
    const openFromHash = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [id]);

  // Opening scrolls the card into view and puts the caret in its first field.
  React.useEffect(() => {
    if (!open) return;
    const el = box.current;
    if (!el) return;
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const field = el.querySelector<HTMLElement>("input:not([type=hidden]), textarea, select");
    field?.focus({ preventScroll: true });
  }, [open]);

  // Closed by a save that landed, by Cancel, or by Escape.
  React.useEffect(() => {
    const el = box.current;
    if (!el || !open) return;
    const onSaved = () => setOpen(false);
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.(`[${INPLACE_CANCEL}]`)) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    el.addEventListener(STUDIO_SAVED_EVENT, onSaved);
    el.addEventListener("click", onClick, true);
    el.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener(STUDIO_SAVED_EVENT, onSaved);
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} data-inplace-card={id} data-open={open ? "" : undefined} className="scroll-mt-24">
      {open ? editor : read}
    </div>
  );
}
