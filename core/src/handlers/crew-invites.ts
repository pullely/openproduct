// Joining a crew on openproduct itself, and leaving one.
//
// The crew's side, by the listing's slug:
//
//   GET    …/listings/{slug}/crew-invites             manage_crew
//   POST   …/listings/{slug}/crew-invites  {handle}   manage_crew
//   DELETE …/listings/{slug}/crew-invites/{handle}    manage_crew
//   DELETE …/listings/{slug}/crew/{subjectId}         manage_crew
//   PUT    …/listings/{slug}/seat-requests/{id} {answer}   write
//
// The person's own side:
//
//   GET    …/me/crew-invites
//   POST   …/me/crew-invites/{slug}/accept | decline
//   POST   …/me/seats/{opening}/request     ask for an open seat
//   DELETE …/me/seats/{opening}/request     take the request back
//   DELETE …/me/crew/{slug}                 leave a crew
//
// OFF unless `OPENPRODUCT_CREW_INVITES` is "true" (the router answers 404).
//
// ONLY FOR A PRODUCT WITH NO ORUNBASE LINK. A linked product's crew comes from
// its workspace, and everything here that would change it is refused. The
// repository asks inside the statement that writes, so linking a product while
// somebody answers cannot slip past.
//
// WHO: the decision table in `authorize.ts`. A Lead invites and takes people
// off; a Lead or a Maintainer answers a request for a seat. Everybody else gets
// the 404 the other crew routes give, so nothing here says that a draft exists.
//
// NOBODY JOINS WITHOUT THEIR OWN ACT: they accept an invite, or they asked.
// Being on a crew is not being shown on the product's page, which still takes
// the roster's own yes (`roster.ts`).
//
// A DECLINED INVITE LEAVES NOTHING, not a row and not an audit entry. It is
// just no longer among the open ones.
//
// THE INBOX tells a person once for each product that they were invited, so
// inviting them again after a no does not reach them again. All best-effort.
//
// AUDITED as `openproduct.crew.*`, never with a subject id or a handle: an
// audit payload is one the subject registry could not erase.

import type { CrewListingRecord, OpenproductRepository } from "@openproduct/db";
import {
  CREW_INVITES_PER_DAY,
  CREW_JOIN_REFUSALS,
  CREW_LEAVE_REFUSALS,
  CREW_SUBJECT_ID_RE,
  DEFAULT_TRUST_LEVEL,
  SEAT_ANSWERS,
  TRUST_POLICY,
  decisionPublication,
  isSeatAnswer,
  parseHandle,
} from "@openproduct/contracts";

import { listingActionAllowed, type ActorContext } from "../authorize.js";
import { errorResponse, successResponse, validationError } from "../http.js";
import { generateId, profilePublicId, roleOpeningPublicId, type Uuid } from "../ids.js";
import { fanOut, type InboxEvent, type InboxWriter } from "./inbox.js";
import { requireUserSubject } from "./me.js";

export interface CrewInviteDeps {
  repo: Pick<
    OpenproductRepository,
    | "getCrewListing"
    | "getListingRole"
    | "getSubjectsForHandles"
    | "getTrustLevel"
    | "inviteToCrew"
    | "listCrewInvites"
    | "withdrawCrewInvite"
    | "listCrewInvitesFor"
    | "acceptCrewInvite"
    | "declineCrewInvite"
    | "requestSeat"
    | "withdrawSeatRequest"
    | "decideSeatRequest"
    | "removeFromCrew"
    | "listMaintainerSubjects"
    | "writeNotification"
    | "appendActivity"
    | "appendAudit"
  >;
  now?: () => Date;
  generateId?: () => Uuid;
}

const SLUG_RE = /^[A-Za-z0-9-]{1,64}$/;
/** A request's id, as the crew's "Needs you" lists it. */
const REQUEST_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const notFound = (requestId: string): Response => errorResponse("not_found", "Not found", 404, requestId);
const nowOf = (deps: CrewInviteDeps): string => (deps.now ?? (() => new Date()))().toISOString();
const idOf = (deps: CrewInviteDeps): Uuid => (deps.generateId ?? generateId)();

const refused = (reason: keyof typeof CREW_JOIN_REFUSALS, requestId: string): Response =>
  errorResponse("conflict", CREW_JOIN_REFUSALS[reason], 409, requestId, { reason });

/** The crew's door: the listing, and the caller's role on it allowing the act. */
async function crewDoor(
  actor: ActorContext,
  action: "manage_crew" | "write",
  slug: string,
  deps: CrewInviteDeps,
  requestId: string,
): Promise<{ ok: true; listing: CrewListingRecord } | { ok: false; response: Response }> {
  const listing = SLUG_RE.test(slug) ? await deps.repo.getCrewListing(slug) : null;
  if (!listing) return { ok: false, response: notFound(requestId) };
  const role = await deps.repo.getListingRole(listing.id, actor.subjectId);
  if (!listingActionAllowed(action, role, false)) return { ok: false, response: notFound(requestId) };
  return { ok: true, listing };
}

/** An account the operator has restricted reaches nobody new from here. */
async function mayReachOut(deps: CrewInviteDeps, subjectId: string): Promise<boolean> {
  return TRUST_POLICY[(await deps.repo.getTrustLevel(subjectId))?.level ?? DEFAULT_TRUST_LEVEL].mayWrite;
}

async function bodyOf(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function audit(
  deps: CrewInviteDeps,
  listing: CrewListingRecord,
  actor: ActorContext,
  requestId: string,
  type: string,
  description: string,
  payload: Record<string, unknown> = {},
): Promise<void> {
  await deps.repo.appendAudit({
    id: idOf(deps),
    orgId: listing.orgId,
    profileId: listing.id,
    actorType: actor.subjectType,
    actorId: actor.subjectId,
    type: `openproduct.crew.${type}`,
    description: `openproduct ${listing.slug}: ${description}`,
    payload: { slug: listing.slug, ...payload },
    requestId,
    occurredAt: nowOf(deps),
  });
}

/** One inbox event, best-effort: the act it reports already happened. */
async function tell(deps: CrewInviteDeps, slug: string, event: Pick<InboxEvent, "kind" | "subjectIds" | "actorSubjectId" | "eventRef">): Promise<void> {
  try {
    await fanOut(deps as unknown as InboxWriter, { ...event, targetKind: "listing", targetRef: slug });
  } catch {
    // Deliberately swallowed — see `inbox.ts`.
  }
}

// ─── the crew's side ───────────────────────────────────────────────────────

/** GET …/crew-invites — the product's open invites. */
export async function handleListCrewInvites(requestId: string, actor: ActorContext, slug: string, deps: CrewInviteDeps): Promise<Response> {
  const door = await crewDoor(actor, "manage_crew", slug, deps, requestId);
  if (!door.ok) return door.response;
  const invites = await deps.repo.listCrewInvites(door.listing.id);
  return successResponse({ invites: invites.map((i) => ({ handle: i.handle, invitedAt: i.invitedAt })) }, requestId);
}

/** POST …/crew-invites `{handle}` — a Lead invites one person. */
export async function handleInviteToCrew(
  request: Request,
  requestId: string,
  actor: ActorContext,
  slug: string,
  deps: CrewInviteDeps,
): Promise<Response> {
  const door = await crewDoor(actor, "manage_crew", slug, deps, requestId);
  if (!door.ok) return door.response;
  const body = await bodyOf(request);
  if (!body) return errorResponse("bad_request", "Invalid JSON body", 400, requestId);
  // An address is refused as one, and never repeated back.
  const typed = typeof body.handle === "string" ? body.handle.trim().replace(/^@+/, "") : "";
  if (!typed) return validationError(requestId, { handle: ["Type the person's handle"] });
  if (typed.includes("@")) return validationError(requestId, { handle: ["Invite somebody by their handle, never an email"] });
  const parsed = parseHandle(typed);
  // Active holders only, so a handle somebody gave up, or a deleted account's,
  // is nobody's.
  const subjectId = parsed.ok ? (await deps.repo.getSubjectsForHandles([parsed.handle])).get(parsed.handle) : undefined;
  if (!parsed.ok || !subjectId) return validationError(requestId, { handle: [`No one here goes by @${typed.slice(0, 64)}`] });
  if (!(await mayReachOut(deps, actor.subjectId))) {
    return errorResponse("forbidden", CREW_JOIN_REFUSALS.restricted, 403, requestId);
  }

  const { listing } = door;
  const outcome = await deps.repo.inviteToCrew({
    profileId: listing.id,
    subjectId,
    handle: parsed.handle,
    invitedBy: actor.subjectId,
    at: nowOf(deps),
    perDay: CREW_INVITES_PER_DAY,
  });
  if (outcome === "linked" || outcome === "on_crew" || outcome === "too_many") return refused(outcome, requestId);
  if (outcome === "invited") {
    await audit(deps, listing, actor, requestId, "invited", "somebody was invited to the crew");
    await tell(deps, listing.slug, {
      kind: "crew.invite",
      subjectIds: [subjectId],
      actorSubjectId: actor.subjectId,
      eventRef: profilePublicId(listing.id),
    });
  }
  // Inviting somebody twice is one invite, and says so by its status.
  return successResponse({ invite: { handle: parsed.handle } }, requestId, outcome === "invited" ? 201 : 200);
}

/** DELETE …/crew-invites/{handle} — a Lead takes an invite back. */
export async function handleWithdrawCrewInvite(
  requestId: string,
  actor: ActorContext,
  slug: string,
  handle: string,
  deps: CrewInviteDeps,
): Promise<Response> {
  const door = await crewDoor(actor, "manage_crew", slug, deps, requestId);
  if (!door.ok) return door.response;
  const parsed = parseHandle(handle);
  if (!parsed.ok || !(await deps.repo.withdrawCrewInvite(door.listing.id, parsed.handle))) return notFound(requestId);
  await audit(deps, door.listing, actor, requestId, "invite_withdrawn", "an invite to the crew was taken back");
  return successResponse({ withdrawn: true }, requestId);
}

/** DELETE …/crew/{subjectId} — a Lead takes somebody off the crew. */
export async function handleRemoveFromCrew(
  requestId: string,
  actor: ActorContext,
  slug: string,
  subjectId: string,
  deps: CrewInviteDeps,
): Promise<Response> {
  const door = await crewDoor(actor, "manage_crew", slug, deps, requestId);
  if (!door.ok) return door.response;
  if (!CREW_SUBJECT_ID_RE.test(subjectId)) return notFound(requestId);
  return endMembership(deps, door.listing, actor, subjectId, requestId);
}

/** Off the crew, by a Lead or by themselves: the same refusals either way. */
async function endMembership(
  deps: CrewInviteDeps,
  listing: CrewListingRecord,
  actor: ActorContext,
  subjectId: string,
  requestId: string,
): Promise<Response> {
  const outcome = await deps.repo.removeFromCrew(listing.id, subjectId, actor.subjectId, nowOf(deps));
  if (outcome === "absent") return notFound(requestId);
  if (outcome !== "removed") {
    return errorResponse("conflict", CREW_LEAVE_REFUSALS[outcome], 409, requestId, { reason: outcome });
  }
  const own = subjectId === actor.subjectId;
  await audit(deps, listing, actor, requestId, own ? "left" : "removed", own ? "somebody left the crew" : "somebody was taken off the crew");
  return successResponse({ removed: true }, requestId);
}

/** PUT …/seat-requests/{id} `{answer}` — accept or decline, once. */
export async function handleDecideSeatRequest(
  request: Request,
  requestId: string,
  actor: ActorContext,
  slug: string,
  applicationId: string,
  deps: CrewInviteDeps,
): Promise<Response> {
  const door = await crewDoor(actor, "write", slug, deps, requestId);
  if (!door.ok) return door.response;
  if (!REQUEST_ID_RE.test(applicationId)) return notFound(requestId);
  const body = await bodyOf(request);
  if (!body) return errorResponse("bad_request", "Invalid JSON body", 400, requestId);
  if (!isSeatAnswer(body.answer)) return validationError(requestId, { answer: ["accept or decline"] });

  const { listing } = door;
  const status = SEAT_ANSWERS[body.answer];
  const decided = await deps.repo.decideSeatRequest({
    profileId: listing.id,
    applicationId: applicationId.toLowerCase() as Uuid,
    status,
    decidedBy: actor.subjectId,
    at: nowOf(deps),
  });
  if (decided.outcome === "absent") return notFound(requestId);
  if (decided.outcome !== "decided") return refused(decided.outcome, requestId);

  await audit(deps, listing, actor, requestId, "seat_answered", `a request for a seat was ${status}`, { status });
  if (decided.joined) {
    // The product's own trail, exactly as an approval that arrives from
    // Orunbase writes it: a name shows only where its owner has agreed to it.
    // A decline writes nothing.
    const publication = decisionPublication({
      decision: "approved",
      applicantSubjectId: decided.subjectId,
      openingTitle: decided.openingTitle ?? "a contributor",
    });
    try {
      await deps.repo.appendActivity({
        id: idOf(deps),
        profileId: listing.id,
        kind: publication.kind,
        summary: publication.summary,
        actorSubjectId: publication.actorSubjectId,
        source: "crew",
        occurredAt: nowOf(deps),
      });
    } catch {
      // The person has joined whether or not the trail could be written.
    }
  }
  await tell(deps, listing.slug, {
    kind: "crew.answer",
    subjectIds: [decided.subjectId],
    actorSubjectId: actor.subjectId,
    eventRef: applicationId.toLowerCase(),
  });
  return successResponse({ request: { id: applicationId.toLowerCase(), status }, joined: decided.joined }, requestId);
}

// ─── a person's own side ───────────────────────────────────────────────────

/** GET …/me/crew-invites — what I have been invited to. */
export async function handleMyCrewInvites(requestId: string, actor: ActorContext, deps: CrewInviteDeps): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const invites = await deps.repo.listCrewInvitesFor(actor.subjectId);
  return successResponse(
    { invites: invites.map((i) => ({ slug: i.slug, tagline: i.tagline, invitedAt: i.invitedAt })) },
    requestId,
  );
}

/**
 * POST …/me/crew-invites/{slug}/accept | decline — always about the caller.
 * With no open invite the answer is the one 404, whether it was taken back,
 * already declined or never sent. A second accept by somebody who has joined
 * says that they have.
 */
export async function handleAnswerCrewInvite(
  requestId: string,
  actor: ActorContext,
  slug: string,
  answer: "accept" | "decline",
  deps: CrewInviteDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const listing = SLUG_RE.test(slug) ? await deps.repo.getCrewListing(slug) : null;
  if (!listing) return notFound(requestId);
  if (answer === "decline") {
    return (await deps.repo.declineCrewInvite(listing.id, actor.subjectId))
      ? successResponse({ declined: true }, requestId)
      : notFound(requestId);
  }
  const outcome = await deps.repo.acceptCrewInvite(listing.id, actor.subjectId, nowOf(deps));
  if (outcome === "absent") return notFound(requestId);
  if (outcome === "linked") return refused(outcome, requestId);
  if (outcome === "joined") await audit(deps, listing, actor, requestId, "joined", "somebody joined the crew by an invite");
  return successResponse({ joined: true, slug: listing.slug }, requestId);
}

/** POST …/me/seats/{opening}/request — ask for a seat. DELETE takes it back. */
export async function handleSeatRequest(
  requestId: string,
  actor: ActorContext,
  openingId: Uuid,
  act: "ask" | "withdraw",
  deps: CrewInviteDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  if (act === "withdraw") {
    return (await deps.repo.withdrawSeatRequest(actor.subjectId, openingId))
      ? successResponse({ withdrawn: true }, requestId)
      : notFound(requestId);
  }
  if (!(await mayReachOut(deps, actor.subjectId))) {
    return errorResponse("forbidden", CREW_JOIN_REFUSALS.restricted, 403, requestId);
  }
  const asked = await deps.repo.requestSeat({ id: idOf(deps), subjectId: actor.subjectId, openingId, at: nowOf(deps) });
  if (asked.outcome === "absent") return notFound(requestId);
  if (asked.outcome !== "requested" && asked.outcome !== "waiting") return refused(asked.outcome, requestId);
  if (asked.outcome === "requested") {
    // The crew hears that somebody asked. Who it was is read where the crew
    // reads its requests.
    await tell(deps, asked.slug, {
      kind: "crew.request",
      subjectIds: await deps.repo.listMaintainerSubjects(asked.profileId).catch(() => []),
      actorSubjectId: actor.subjectId,
      eventRef: asked.applicationId,
    });
  }
  return successResponse(
    { request: { roleOpeningId: roleOpeningPublicId(openingId), status: "pending" }, slug: asked.slug },
    requestId,
    asked.outcome === "requested" ? 201 : 200,
  );
}

/** DELETE …/me/crew/{slug} — leave a crew. */
export async function handleLeaveCrew(requestId: string, actor: ActorContext, slug: string, deps: CrewInviteDeps): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const listing = SLUG_RE.test(slug) ? await deps.repo.getCrewListing(slug) : null;
  if (!listing) return notFound(requestId);
  return endMembership(deps, listing, actor, actor.subjectId, requestId);
}
