"use client";

import * as React from "react";

import type { Facets } from "./gate";
import { useMaker } from "./use-maker";

// The maker view's crew-only pieces, as gates (openproduct-redesign OPR-3,
// design §4).
//
// A PRODUCT'S PAGE IS ONE PAGE FOR EVERYBODY, and every visitor's browser
// downloads what its client components import. The switch, "Needs you", the
// New post pills, "Edit post" and the milestone manager are drawn for the
// crew and nobody else — so each is fetched (`React.lazy`) only once the
// overlay has said "crew", and what a visitor downloads is this file: the
// question, and nothing that answers it.
//
// THE GATE IS STILL `useMaker`. On the server, and for everybody who is not
// on the crew, each of these returns null before anything is fetched: no
// maker element is in the cached HTML, and none reaches a visitor's bundle.
//
// THE NAMES ARE THE COMPONENTS' OWN, so the page reads as it did; the real
// components keep their own gate as well (they are also what a test reads).

const ViewSwitchBody = React.lazy(() => import("./view-switch").then((module) => ({ default: module.ViewSwitch })));
const NeedsYouBody = React.lazy(() => import("./needs-you").then((module) => ({ default: module.NeedsYou })));
const NewPostRowBody = React.lazy(() => import("./new-post").then((module) => ({ default: module.NewPostRow })));
const EditPostLinkBody = React.lazy(() => import("./new-post").then((module) => ({ default: module.EditPostLink })));
// SC-3 — the crew tab's roles card (and, inside it, Edit crew).
const CrewRolesBody = React.lazy(() => import("./crew-roles").then((module) => ({ default: module.CrewRoles })));
// SC-4 — the Orunbase card at the top of the right rail.
const OrunbaseCardBody = React.lazy(() => import("./orunbase-card").then((module) => ({ default: module.OrunbaseCard })));
// LR-11 — "Finish your listing", above the pitch.
const FinishListingBody = React.lazy(() => import("./finish-listing").then((module) => ({ default: module.FinishListing })));
const MilestonesManagerBody = React.lazy(() =>
  import("./milestones").then((module) => ({ default: module.MilestonesManager })),
);

// AK-1 — the studio's asks: the list, and (inside it) the two pop-ups.
const AsksManagerBody = React.lazy(() => import("./asks-manager").then((module) => ({ default: module.AsksManager })));

/** The product's asks and what people wrote back: everybody on the crew
 *  reads (a Member read-only), on Manage. Never in the cached page — a reply
 *  is the crew's alone. */
export function AsksManager({ slug }: { slug: string }) {
  const { managing } = useMaker(slug);
  if (!managing) return null;
  return (
    <React.Suspense fallback={null}>
      <AsksManagerBody slug={slug} />
    </React.Suspense>
  );
}

/** The Manage / Visitor switch: for the crew who write (a Lead or a
 *  Maintainer, SC-3), on either setting. A Member has nothing to manage. */
export function ViewSwitch({ slug }: { slug: string }) {
  const { writes } = useMaker(slug);
  if (!writes) return null;
  return (
    <React.Suspense fallback={null}>
      <ViewSwitchBody slug={slug} />
    </React.Suspense>
  );
}

/** "Needs you": the crew's, on Manage. */
export function NeedsYou({ slug }: { slug: string }) {
  const { managing } = useMaker(slug);
  if (!managing) return null;
  return (
    <React.Suspense fallback={null}>
      <NeedsYouBody slug={slug} />
    </React.Suspense>
  );
}

/** The New post pills: the crew's, on Manage. */
export function NewPostRow({ slug }: { slug: string }) {
  const { managing } = useMaker(slug);
  if (!managing) return null;
  return (
    <React.Suspense fallback={null}>
      <NewPostRowBody slug={slug} />
    </React.Suspense>
  );
}

/** "Edit post" on one of the product's posts: the crew who write, on the
 *  product page as in the studio (2026-12-01). A published post had no other
 *  way back into the builder. */
export function EditPostLink({ slug, postId, label }: { slug: string; postId: string; label?: string }) {
  const { writes, crew } = useMaker(slug);
  if (!writes || crew === null) return null;
  return (
    <React.Suspense fallback={null}>
      <EditPostLinkBody slug={slug} postId={postId} {...(label ? { label } : {})} />
    </React.Suspense>
  );
}

/** The milestone manager: the crew's, on Manage. */
export function MilestonesManager({ slug, standalone = false }: { slug: string; standalone?: boolean }) {
  const { managing } = useMaker(slug);
  if (!managing) return null;
  return (
    <React.Suspense fallback={null}>
      <MilestonesManagerBody slug={slug} standalone={standalone} />
    </React.Suspense>
  );
}

/** The crew tab's roles: everybody on the crew (a Member read-only), on
 *  Manage. Never in the cached page — who holds which role is the crew's. */
export function CrewRoles({ slug }: { slug: string }) {
  const { crew, mode } = useMaker(slug);
  if (crew === null) return null;
  if (mode !== "manage") return null;
  return (
    <React.Suspense fallback={null}>
      <CrewRolesBody slug={slug} />
    </React.Suspense>
  );
}

/** The Orunbase card: everybody on the crew, on Manage. Never in the cached
 *  page — when the crew and the deploys last synced is the crew's. */
export function OrunbaseCard({ slug }: { slug: string }) {
  const { crew, mode } = useMaker(slug);
  if (crew === null) return null;
  if (mode !== "manage") return null;
  return (
    <React.Suspense fallback={null}>
      <OrunbaseCardBody slug={slug} />
    </React.Suspense>
  );
}

/** LR-11 — "Finish your listing": the crew who write, on Manage. */
export function FinishListing(props: {
  slug: string;
  tagline: string | null;
  facets: Facets;
  stackCount: number;
}) {
  const { managing, writes } = useMaker(props.slug);
  if (!managing || !writes) return null;
  return (
    <React.Suspense fallback={null}>
      <FinishListingBody {...props} />
    </React.Suspense>
  );
}
