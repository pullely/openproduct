"use client";

import * as React from "react";

import { FOCUS } from "../../ui/design";
import { AppLink } from "../../ui/link";

import { NEW_SEAT, setSeatForm, useMaker } from "./use-maker";

/** A seat as the cached page holds it: the words its form starts with. */
export interface SeatOnPage {
  id: string;
  title: string;
  description: string | null;
  commitment: string | null;
}

const LINK = `tap-h inline-flex cursor-pointer items-center border-0 bg-transparent p-0 text-[13px] font-semibold text-link no-underline hover:underline hover:underline-offset-[3px] ${FOCUS}`;

/**
 * "Add a seat" (boards `Product`, `ProductIdea`): the control in the head of
 * a seats card. Crew only, on Manage.
 *
 * IT OPENS THE SEAT FORM IN PLACE (`SeatFormSlot`, on the Crew tab — or on an
 * idea's one page). A seat is a role opening: a role, what the person would
 * do, the time it asks for. With `href` (the side card on another tab's
 * page) it is a link to where the form is, and opens it on the way.
 */
export function AddSeatLink({ slug, href }: { slug: string; href?: string }) {
  const { managing } = useMaker(slug);
  if (!managing) return null;
  if (href) {
    return (
      <AppLink href={href} data-add-seat onClick={() => setSeatForm(slug, NEW_SEAT)} className={LINK}>
        Add a seat
      </AppLink>
    );
  }
  return (
    <button type="button" data-add-seat onClick={() => setSeatForm(slug, NEW_SEAT)} className={LINK}>
      Add a seat
    </button>
  );
}

/**
 * "Edit seat", under the seat's own card on the Crew tab, for the crew. The
 * card itself is the visitor's: it opens the same pop-up for everybody.
 */
export function EditSeat({ slug, openingId, title }: { slug: string; openingId: string; title: string }) {
  const { managing } = useMaker(slug);
  if (!managing) return null;
  return (
    <button type="button" data-edit-seat onClick={() => setSeatForm(slug, openingId)} className={`${LINK} justify-self-end px-2`}>
      Edit seat
      <span className="sr-only">: {title}</span>
    </button>
  );
}

// ─── the crew's form, fetched for the crew ─────────────────────────────────

const SeatFormSlotBody = React.lazy(() => import("./seat-form").then((module) => ({ default: module.SeatFormSlotBody })));
const SeatsStarterBody = React.lazy(() => import("./seat-form").then((module) => ({ default: module.SeatsStarterBody })));

/**
 * Where a seat's form opens: under the seat's own row (`seat`), or at the end
 * of the card for a new one (`seat` null). Crew only, on Manage; nothing on
 * the server and nothing for anybody else.
 *
 * A GATE: the form itself (`seat-form.tsx`) is fetched once the overlay has
 * said "crew" and the switch is on Manage, so a visitor's browser never
 * downloads a form it can never open.
 */
export function SeatFormSlot({ slug, seat, idea = false }: { slug: string; seat: SeatOnPage | null; idea?: boolean }) {
  const { managing } = useMaker(slug);
  if (!managing) return null;
  return (
    <React.Suspense fallback={null}>
      <SeatFormSlotBody slug={slug} seat={seat} idea={idea} />
    </React.Suspense>
  );
}

/**
 * The seats card for a page that has no open seat to show (an idea's page,
 * where the public card is absent): the head and "Add a seat", and the form.
 * Crew only, on Manage — a visitor's page has no card where nothing is open.
 */
export function SeatsStarter({ slug }: { slug: string }) {
  const { managing } = useMaker(slug);
  if (!managing) return null;
  return (
    <React.Suspense fallback={null}>
      <SeatsStarterBody slug={slug} />
    </React.Suspense>
  );
}
