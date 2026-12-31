// Joining a crew on openproduct itself.
//
// Two ways, both for a product with NO Orunbase link:
//
//   a Lead invites a person by handle   the person accepts or declines
//   a person asks for an open seat      a Lead or a Maintainer accepts or
//                                       declines
//
// Either way the person joins as a Member, and a Lead may change the role
// afterwards. A linked product's crew comes from its Orunbase workspace, so
// every act here that would change its crew is refused.
//
// JOINING A CREW IS NOT BEING SHOWN ON THE PRODUCT'S PAGE. That still takes
// the roster's own yes (`roster.ts`).
//
// PURE, AND NO JSX: imported by core, the gateway and the web.

/** The most invites one product sends in a day. Each one is a line in a
 *  stranger's inbox, so taking an invite back does not give one back. */
export const CREW_INVITES_PER_DAY = 30;

/** An open invite, as the product's Leads read it. */
export interface CrewInvite {
  /** The handle the Lead typed. */
  readonly handle: string;
  readonly invitedAt: string;
}
export const CREW_INVITE_KEYS = ["handle", "invitedAt"] as const;

/** An open invite, as the person it is for reads it. */
export interface MyCrewInvite {
  readonly slug: string;
  readonly tagline: string | null;
  readonly invitedAt: string;
}
export const MY_CREW_INVITE_KEYS = ["invitedAt", "slug", "tagline"] as const;

/** What the crew says to a request for a seat, and the status it leaves. */
export const SEAT_ANSWERS = { accept: "approved", decline: "denied" } as const;
export type SeatAnswer = keyof typeof SEAT_ANSWERS;

export function isSeatAnswer(value: unknown): value is SeatAnswer {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SEAT_ANSWERS, value);
}

/** Why an invite, a request or an answer was refused, in the page's words. */
export const CREW_JOIN_REFUSALS = {
  linked: "This product's crew comes from its Orunbase workspace, so people join it there",
  on_crew: "Already on the crew",
  too_many: `A product sends at most ${CREW_INVITES_PER_DAY} invites a day. Try again tomorrow`,
  declined: "The crew has already answered your request for this seat. They can still invite you",
  no_name: "Add your name to your profile first, so the crew knows who is asking",
  answered: "This request has already been answered or taken back",
  restricted: "Your account cannot do this right now",
} as const;

/** Why somebody could not be taken off a crew, or leave it. */
export const CREW_LEAVE_REFUSALS = {
  linked: "This product's crew comes from its Orunbase workspace, so people leave it there",
  locked: "Changed only on Orunbase",
  last_lead: "The product needs at least one Lead. Make somebody else a Lead first",
} as const;

/** Said beside an invite, to the person it is for. */
export const CREW_INVITE_NOTE =
  "Joining the crew lets you read its private threads. It does not put your name on the product's page. If you decline, nobody is told.";

const LISTINGS = "/v1/openproduct/listings";
const ME = "/v1/openproduct/me";

/** The addresses at the gateway. */
export const CREW_JOIN_API = {
  /** GET the open invites; POST `{handle}`. Leads. */
  invites: (slug: string): string => `${LISTINGS}/${slug}/crew-invites`,
  /** DELETE takes an invite back. Leads. */
  invite: (slug: string, handle: string): string => `${LISTINGS}/${slug}/crew-invites/${encodeURIComponent(handle)}`,
  /** DELETE takes somebody off the crew. Leads. */
  person: (slug: string, subjectId: string): string => `${LISTINGS}/${slug}/crew/${encodeURIComponent(subjectId)}`,
  /** PUT `{answer}`: accept or decline. Leads and Maintainers. The id is the
   *  one the crew's "Needs you" lists. */
  seatRequest: (slug: string, requestId: string): string => `${LISTINGS}/${slug}/seat-requests/${requestId}`,
  /** GET what I have been invited to. */
  mine: `${ME}/crew-invites`,
  /** POST my answer. */
  answer: (slug: string, answer: "accept" | "decline"): string => `${ME}/crew-invites/${slug}/${answer}`,
  /** DELETE leaves a crew. */
  leave: (slug: string): string => `${ME}/crew/${slug}`,
  /** POST asks for a seat; DELETE takes the request back. */
  seat: (openingId: string): string => `${ME}/seats/${openingId}/request`,
} as const;
