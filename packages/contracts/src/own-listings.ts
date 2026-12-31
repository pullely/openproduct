// A product listed on openproduct itself, with no Orunbase workspace.
//
// Somebody who has proven that a public GitHub repository is theirs
// (`repo-proof.ts`) makes a draft for it, edits it, sends it for review, and
// publishes it once it has been reviewed.
//
//   1  make a draft          needs a proof that holds
//   2  edit it               the same routes every listing has
//   3  send it for review    needs a proof that holds, and a pitch
//   4  a reviewer looks      the review that exists today
//   5  publish it            its own press, never the reviewer's
//
// IT ALWAYS WAITS FOR A REVIEW, whoever made it. The ladder in `trust.ts` lets
// some makers publish first and be reviewed later; that is for listings that
// belong to a workspace.
//
// THE REPOSITORY IS PART OF THE LISTING. It was listed because that one was
// proven, so its address is not a field somebody can change afterwards.
//
// ITS ADDRESS IS ITS OWN ID, `/v1/openproduct/listings/{opp_…}`, and
// everything under it is what a workspace's listing has under
// `/v1/organizations/{org}/openproduct/profiles/{opp_…}`.
//
// PURE, AND NO JSX: imported by core, the gateway and the web.

import { TRUST_POLICY, publishDecision, type PublishDecision, type TrustLevel } from "./trust.js";

/** No workspace: the listing holds its own id where a workspace's would be. */
export function hasNoWorkspace(listing: { readonly id: string; readonly orgId: string }): boolean {
  return listing.orgId === listing.id;
}

/** Why a draft could not be made, in the page's words. */
export const OWN_LISTING_REFUSALS = {
  not_proven: "Show that this repository is yours first",
  listed: "This repository already has a product on openproduct",
  drafted: "You already have a listing for this repository",
  restricted: "Your account cannot do this right now",
} as const;

/** Said where somebody tries to change the repository of such a listing. */
export const OWN_LISTING_REPO_FIXED = "This product is listed for the repository you proved, so its address stays";

/** A repository's address, from the name GitHub gives it. */
export function repoAddress(name: string): string {
  return `https://github.com/${name}`;
}

/** The spellings of a repository's address that mean the same one, in lower case. */
export function repoAddressSpellings(name: string): string[] {
  const at = name.toLowerCase();
  return ["https://github.com/", "https://www.github.com/"].flatMap((host) => [`${host}${at}`, `${host}${at}.git`]);
}

/** Is this the repository's own address, however it was typed? */
export function isRepoAddress(typed: string, address: string): boolean {
  const plain = (url: string): string => url.toLowerCase().replace(/\/+$/, "").replace(/\.git$/, "").replace("://www.", "://");
  return plain(typed) === plain(address);
}

/** May it go public now? Only once somebody has reviewed it. */
export function ownPublishDecision(input: { readonly level: TrustLevel; readonly alreadyReviewed: boolean }): PublishDecision {
  if (input.alreadyReviewed) return publishDecision({ ...input, unreviewedListings: 0 });
  return {
    allowed: false,
    blockers: [TRUST_POLICY[input.level].mayWrite ? "awaiting_review" : "restricted"],
    indexable: false,
    requiresReview: true,
  };
}

/** One listing waiting for a reviewer. */
export interface ListingToReview {
  /** `opp_…`, for `OWN_LISTINGS_API.listing`. */
  readonly id: string;
  readonly slug: string;
  readonly tagline: string | null;
  readonly askedAt: string;
  /** The proof somebody on its crew holds now. Null where none holds. */
  readonly repo: {
    readonly name: string;
    readonly isFork: boolean;
    readonly method: "account" | "file";
    readonly checkedAt: string;
  } | null;
}
export const LISTING_TO_REVIEW_KEYS = ["askedAt", "id", "repo", "slug", "tagline"] as const;

const LISTINGS = "/v1/openproduct/listings";
const OWN_LISTING_RE = /^\/v1\/openproduct\/listings\/opp_([0-9a-f]{32})((?:\/[^/]+)*)$/;

/** The addresses at the gateway. */
export const OWN_LISTINGS_API = {
  /** GET mine; POST `{repoId, slug, tagline?, pitch?, liveUrl?, stack?}` makes a draft. */
  mine: "/v1/openproduct/me/listings",
  /** GET, PATCH. `rest` is what follows a listing in a workspace: `/publish`, `/media`, … */
  listing: (id: string, rest = ""): string => `${LISTINGS}/${id}${rest}`,
  /** POST sends it for review. */
  reviewRequest: (id: string): string => `${LISTINGS}/${id}/review-request`,
  /** GET what waits for a reviewer. Operators. */
  toReview: "/v1/openproduct/reports/listings",
} as const;

/**
 * The maker route behind `/v1/openproduct/listings/{opp_…}/…`, or the path
 * unchanged. It names the listing where a workspace's id goes, so it can only
 * ever find a listing that has no workspace.
 *
 * An id has an underscore and a slug never does, so this cannot be taken for
 * `/listings/{slug}/people` or the crew's routes beside it.
 */
export function ownListingRoute(pathname: string): string {
  const match = OWN_LISTING_RE.exec(pathname);
  return match ? `/v1/organizations/org_${match[1]}/openproduct/profiles/opp_${match[1]}${match[2]}` : pathname;
}
