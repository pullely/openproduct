// Listing a product on openproduct itself, with no workspace.
//
//   POST …/me/listings {repoId, slug, …}         make a draft
//   POST …/listings/{opp_…}/review-request       send it for review
//   GET  …/reports/listings                      what waits for a reviewer
//
// OFF unless `OPENPRODUCT_OWN_LISTINGS` is "true", and publishing one is off
// with it (`profiles.ts`). Turned off again, a listing already made stays as
// it is and its crew can still read it, edit it and take it down.
//
// EVERYTHING ELSE A MAKER DOES IS THE ROUTES EVERY LISTING HAS. Such a listing
// holds its own id where a workspace's would be, so those routes find it by
// `org_{its id}/profiles/opp_{its id}`; the gateway writes that from
// `/listings/{opp_…}`. Who may do what is the crew role, as anywhere.
//
// A PROOF THAT HOLDS stands where the workspace's word does. Making the draft
// needs the maker's own; sending it for review and publishing it need one held
// by anybody on its crew then.
//
// NOTHING HERE PUBLISHES. A review clears it (`handleReviewProfile`), and its
// crew presses Publish after that.

import {
  DEFAULT_TRUST_LEVEL,
  OWN_LISTING_REFUSALS,
  TRUST_POLICY,
  hasNoWorkspace,
  isGithubNumber,
  ownPublishDecision,
  repoAddress,
  repoAddressSpellings,
  type ListingToReview,
} from "@openproduct/contracts";

import { listingActionAllowed, parseOperators, type ActorContext } from "../authorize.js";
import type { Env } from "../env.js";
import { errorResponse, successResponse, validationError } from "../http.js";
import { generateId, profilePublicId, type Uuid } from "../ids.js";
import { requireUserSubject } from "./me.js";
import {
  audit,
  authorizeFor,
  ownListingFacts,
  parseNewListing,
  publishBlockers,
  toMaintainerProfile,
  type ProfileHandlerDeps,
} from "./profiles.js";

const REVIEW_QUEUE_MAX = 100;

const notFound = (requestId: string): Response => errorResponse("not_found", "Not found", 404, requestId);

const refused = (reason: keyof typeof OWN_LISTING_REFUSALS, status: 403 | 409, requestId: string, details: Record<string, unknown> = {}): Response =>
  errorResponse(status === 403 ? "forbidden" : "conflict", OWN_LISTING_REFUSALS[reason], status, requestId, { reason, ...details });

async function levelOf(deps: ProfileHandlerDeps, subjectId: string) {
  return (await deps.repo.getTrustLevel(subjectId))?.level ?? DEFAULT_TRUST_LEVEL;
}

/** POST …/me/listings — a draft for a repository the caller has proven. */
export async function handleCreateOwnListing(
  _env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  deps: ProfileHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return errorResponse("bad_request", "Invalid JSON body", 400, requestId);
  }

  const fields: Record<string, string[]> = {};
  const words = parseNewListing(body, fields);
  const { repoId } = body;
  if (!isGithubNumber(repoId)) fields.repoId = ["Choose a repository you have proven"];
  // Its address is what GitHub calls the proven one, never something typed.
  if (body.repoUrl !== undefined) fields.repoUrl = ["Taken from the repository you have proven"];
  if (!isGithubNumber(repoId) || Object.keys(fields).length > 0) return validationError(requestId, fields);

  const { subjectId } = actor;
  if (!TRUST_POLICY[await levelOf(deps, subjectId)].mayWrite) return refused("restricted", 403, requestId);
  const proof = await deps.repo.getRepoProof(subjectId, repoId);
  if (!proof || proof.lostAt !== null) return refused("not_proven", 409, requestId);
  const [live, mine] = await Promise.all([
    deps.repo.findLiveListingOfRepo({ repoId, addresses: repoAddressSpellings(proof.name), except: null }),
    deps.repo.findOwnListingOfRepo(subjectId, repoId),
  ]);
  if (mine !== null) return refused("drafted", 409, requestId, { slug: mine });
  if (live !== null) return refused("listed", 409, requestId, { slug: live });

  const id = (deps.generateId ?? generateId)();
  const profile = await deps.repo
    .createProfile({
      id,
      // No workspace and no project: its own id in both (migration 2400).
      orgId: id,
      projectId: id,
      githubRepoId: repoId,
      repoUrl: repoAddress(proof.name),
      createdBy: subjectId,
      ...(await words.columns()),
    })
    .catch((error: unknown) => {
      if (String(error).includes("openproduct_profiles_slug_idx")) return null;
      throw error;
    });
  if (!profile) return errorResponse("conflict", "That name is taken", 409, requestId);

  await audit(deps, {
    orgId: id,
    profile,
    type: "openproduct.profile.created",
    actor,
    requestId,
    description: `openproduct listing ${profile.slug} created with no workspace`,
    payload: { githubRepoId: repoId },
  });
  return successResponse({ profile: toMaintainerProfile(profile, [], []) }, requestId, 201);
}

/**
 * POST …/review-request — the crew says it is ready to be looked at.
 *
 * Refused with the same list Publish gives while something other than the
 * review itself is missing, so that nobody waits for a reviewer only to be
 * told the pitch is empty. Asking twice keeps the first place in the queue.
 */
export async function handleAskForReview(
  env: Env,
  requestId: string,
  actor: ActorContext,
  orgId: Uuid,
  profileId: Uuid,
  deps: ProfileHandlerDeps,
): Promise<Response> {
  const existing = await deps.repo.getProfileForOrg(orgId, profileId);
  // A listing with a workspace is not sent for review: its ladder decides.
  if (!existing || !hasNoWorkspace(existing)) return notFound(requestId);
  const auth = await authorizeFor(env, actor, "write", profileId, deps, requestId);
  if (!auth.ok) return auth.response;

  const decision = ownPublishDecision({
    level: await levelOf(deps, actor.subjectId),
    alreadyReviewed: existing.reviewedAt !== null,
  });
  const blockers = publishBlockers(existing, decision, await ownListingFacts(existing, deps)).filter((b) => b !== "awaiting_review");
  if (blockers.length > 0) {
    return errorResponse("precondition_failed", "This listing is not ready for review yet", 412, requestId, { blockers });
  }

  const now = (deps.now ?? (() => new Date()))().toISOString();
  const asked = await deps.repo.askForListingReview(profileId, now);
  if (!asked) return notFound(requestId);
  if (existing.reviewAskedAt == null) {
    await audit(deps, {
      orgId,
      profile: asked,
      type: "openproduct.profile.review_asked",
      actor,
      requestId,
      description: `openproduct listing ${asked.slug} sent for review`,
    });
  }
  const [openings, maintainers] = await Promise.all([deps.repo.listRoleOpenings(profileId), deps.repo.listMaintainers(profileId)]);
  return successResponse({ profile: toMaintainerProfile(asked, openings, maintainers) }, requestId);
}

/**
 * GET …/reports/listings — the queue. The operators who review today read it,
 * and nobody else learns that it exists. Longest wait first; `more` says that
 * there are others behind these.
 */
export async function handleListingsToReview(env: Env, requestId: string, actor: ActorContext, deps: ProfileHandlerDeps): Promise<Response> {
  if (!listingActionAllowed("review", null, parseOperators(env.OPENPRODUCT_OPERATORS).has(actor.subjectId))) return notFound(requestId);
  const waiting = await deps.repo.listListingsToReview(REVIEW_QUEUE_MAX);
  const listings: ListingToReview[] = waiting.map((row) => ({
    id: profilePublicId(row.id),
    slug: row.slug,
    tagline: row.tagline,
    askedAt: row.askedAt,
    repo: row.proof
      ? { name: row.proof.name, isFork: row.proof.isFork, method: row.proof.method, checkedAt: row.proof.checkedAt }
      : null,
  }));
  return successResponse({ listings, more: listings.length === REVIEW_QUEUE_MAX }, requestId);
}
