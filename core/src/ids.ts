// Public-id helpers (saas-openproduct OD2).
//
// The platform convention: a UUID column, surfaced across the API boundary as
// `<prefix>_<32 hex>`. `Uuid` is branded, so a public id cannot be passed into
// a UUID column without going through a parse — a missing decode is a compile
// error rather than a runtime "invalid input syntax for type uuid".
//
// Profiles are addressed PUBLICLY by slug, never by id; `opp_` ids exist only
// on the authenticated maintainer door.

import { hexToUuid, uuidFromPublicId, uuidToHex, type Uuid } from "@openproduct/db/ids";

export type { Uuid };

export function generateId(): Uuid {
  return crypto.randomUUID() as Uuid;
}

export function orgPublicId(uuid: string): string {
  return `org_${uuidToHex(uuid)}`;
}

export function parseOrgPublicId(publicId: string): Uuid | null {
  return uuidFromPublicId(publicId, "org");
}

export function projectPublicId(uuid: string): string {
  return `prj_${uuidToHex(uuid)}`;
}

export function parseProjectPublicId(publicId: string): Uuid | null {
  return uuidFromPublicId(publicId, "prj");
}

export function profilePublicId(uuid: string): string {
  return `opp_${uuidToHex(uuid)}`;
}

export function parseProfilePublicId(publicId: string): Uuid | null {
  return uuidFromPublicId(publicId, "opp");
}

export function roleOpeningPublicId(uuid: string): string {
  return `opr_${uuidToHex(uuid)}`;
}

export function parseRoleOpeningPublicId(publicId: string): Uuid | null {
  return uuidFromPublicId(publicId, "opr");
}

/** AK-1 — an ask's public id, and a reply's. `ask_` and `arp_`, so neither
 *  parses as a seat (`opr_`) or as each other. */
export function askPublicId(uuid: string): string {
  return `ask_${uuidToHex(uuid)}`;
}

export function parseAskPublicId(publicId: string): Uuid | null {
  return uuidFromPublicId(publicId, "ask");
}

export function askReplyPublicId(uuid: string): string {
  return `arp_${uuidToHex(uuid)}`;
}

export function parseAskReplyPublicId(publicId: string): Uuid | null {
  return uuidFromPublicId(publicId, "arp");
}

/**
 * LC0 — a launch's public id.
 *
 * Prefixed like every other id that crosses the wire, and for the same
 * reason: a bare UUID in a URL is indistinguishable from any other bare UUID,
 * so a mistyped path resolves as "not found" rather than as somebody else's
 * object. `lch_` because `lch` reads as launch and nothing else here does.
 */
export function launchPublicId(uuid: string): string {
  return `lch_${uuidToHex(uuid)}`;
}

export function parseLaunchPublicId(publicId: string): Uuid | null {
  return uuidFromPublicId(publicId, "lch");
}

/**
 * OPR-3 — a PRODUCT post's public id. `ppo_`, never `pst_`: a forum post is a
 * different object (CB1), and the two must not be confusable in a URL.
 */
export function productPostPublicId(uuid: string): string {
  return `ppo_${uuidToHex(uuid)}`;
}

export function parseProductPostPublicId(publicId: string): Uuid | null {
  return uuidFromPublicId(publicId, "ppo");
}

/** OPR-3 — a product milestone's public id. */
export function milestonePublicId(uuid: string): string {
  return `pms_${uuidToHex(uuid)}`;
}

export function parseMilestonePublicId(publicId: string): Uuid | null {
  return uuidFromPublicId(publicId, "pms");
}

export { hexToUuid };
