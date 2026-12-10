"use client";

import * as React from "react";
import { createPortal } from "react-dom";

import { FOCUS } from "./design-core";

/** The focusable things inside a dialog, in order, for the trap. */
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A pop-up (openproduct-asks AK-1): the shell the ask's pop-ups share.
 *
 * A DIALOG, AND IT BEHAVES LIKE ONE — the Change stage popup's rules
 * (`maker/stage-dialog.tsx`), in one place for the dialogs that came after
 * it: `role="dialog"`, `aria-modal`, named by its title; focus moves in when
 * it opens, stays in while it is open (Tab and Shift+Tab wrap) and goes back
 * to what opened it when it closes; Escape, ✕ and a press on the scrim close
 * it; the page behind does not scroll. Centred over a scrim from `sm` up,
 * the whole screen on a phone, with the footer pinned.
 *
 * `head` is the title row's content (it must hold the element whose id is
 * `titleId`); `foot` is the pinned row of actions, when there is one.
 */
export function Modal({
  titleId,
  onClose,
  head,
  foot,
  children,
  name,
}: {
  titleId: string;
  onClose: () => void;
  head: React.ReactNode;
  foot?: React.ReactNode;
  children: React.ReactNode;
  /** A `data-modal` value, so a test and a style can name the dialog. */
  name: string;
}) {
  const dialog = React.useRef<HTMLDivElement | null>(null);
  // The latest `onClose`, so the effect below runs once per opening and a
  // parent that re-renders does not steal the focus back to the first field.
  const close = React.useRef(onClose);
  close.current = onClose;

  React.useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first =
      dialog.current?.querySelector<HTMLElement>("[data-autofocus]") ?? dialog.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== "Tab" || !dialog.current) return;
      const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) return;
      const head = items[0]!;
      const tail = items[items.length - 1]!;
      if (event.shiftKey && document.activeElement === head) {
        event.preventDefault();
        tail.focus();
      } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault();
        head.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  return createPortal(
    <div
      data-modal-scrim
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-scrim/45 p-6 max-sm:block max-sm:p-0"
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-modal={name}
        className="box-border flex max-h-[calc(100dvh-48px)] w-full max-w-[720px] flex-col overflow-hidden rounded-[20px] bg-card ring-1 ring-inset ring-foreground/10 max-sm:h-[100dvh] max-sm:max-h-none max-sm:max-w-none max-sm:rounded-none max-sm:ring-0"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-6 pb-4 pt-5 max-sm:px-4 max-sm:pt-4">
          <div className="flex min-w-0 flex-1 items-start gap-3.5">{head}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`-mr-2 -mt-1.5 grid h-[44px] w-[44px] shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground ${FOCUS}`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">{children}</div>
        {foot ? (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-card px-6 py-4 max-sm:px-4 max-sm:pb-[max(16px,env(safe-area-inset-bottom))]">
            {foot}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
