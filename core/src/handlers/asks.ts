// Asks: one-off help a product's crew asks for (openproduct-asks AK-1).
//
//   GET    …/orgs/{org}/profiles/{id}/asks                       read_private
//   POST   …/orgs/{org}/profiles/{id}/asks                       write
//   PUT    …/orgs/{org}/profiles/{id}/asks/{ask}                 write
//   DELETE …/orgs/{org}/profiles/{id}/asks/{ask}                 write (closes)
//   GET    …/orgs/{org}/profiles/{id}/asks/{ask}/replies         read_private
//   PUT    …/orgs/{org}/profiles/{id}/asks/{ask}/replies/{reply} write
//   POST   …/me/asks/{ask}/reply                                 any person
//   PUT    …/me/ask-replies/{reply}/named                        the reply's author
//
// WHO: the decision table in `authorize.ts`. Anybody on the crew reads the
// asks and what people answered (`read_private`: a reply is private the way
// a private thread is); a Lead or a Maintainer writes. Every refusal of the
// crew's door is the same 404 the other crew routes answer.
//
// A REPLY IS PRIVATE TO THE CREW. Its words are in the two crew reads above
// and in nothing else: not the public product document, not the overlay,
// not an audit payload, not a notification.
//
// CREDIT TAKES TWO PEOPLE. `PUT …/replies/{reply}` is the crew's half
// (accept, thank or pass — final); `PUT …/named` is the helper's, and the
// repository takes it only on a reply the crew accepted. A name is public
// where both are true, and the predicate for that is in the repository's
// SQL (`listPublicHelped`), not in a caller.
//
// THE INBOX: a reply tells the crew one arrived, naming nobody; an accept or
// a thank tells the helper. A pass writes nothing. All best-effort — the act
// already happened.
//
// EVERY ASK GOES OUT AS A POST: opening one publishes a Help wanted post,
// prefilled from it and linked to it (`self-posts.ts`, AK-2). Opening the ask
// is the crew pressing Post. An edit writes no second post, and closing the
// ask keeps the post: its card says "Closed" (the post's read joins the
// ask's status).
//
// AUDITED as `openproduct.ask.*`, with the ask's id and never a person's
// subject id: an audit payload is one the subject registry could not erase.

import type { AskRecord, AskReplyPersonRecord, OpenproductRepository, ProfileRecord } from "@openproduct/db";
import {
  ASK_DECISIONS,
  ASK_DECISION_STATUS,
  ASK_OPEN_MAX,
  ASK_REPLY_REFUSALS,
  isAskDecision,
  readAskInput,
  readAskReplyInput,
  type CrewAsk,
  type CrewAskRepliesAnswer,
  type CrewAskReply,
  type CrewAsksAnswer,
  type MyAskReply,
  type PollStanding,
} from "@openproduct/contracts";

import type { ActorContext } from "../authorize.js";
import type { Env } from "../env.js";
import { errorResponse, successResponse, validationError } from "../http.js";
import { askPublicId, askReplyPublicId, generateId, productPostPublicId, type Uuid } from "../ids.js";
import { fanOut, type InboxWriter } from "./inbox.js";
import { requireUserSubject } from "./me.js";
import { authorizeFor, type ProfileHandlerDeps } from "./profiles.js";
import { publishAskPost, type SelfPostDeps } from "./self-posts.js";

export interface AskHandlerDeps {
  repo: Pick<
    OpenproductRepository,
    | "getProfileForOrg"
    | "getListingRole"
    | "createAsk"
    | "updateAsk"
    | "closeAsk"
    | "listAsks"
    | "getAsk"
    | "countOpenAsks"
    | "getListedAsk"
    | "recordAskReply"
    | "listPollStandings"
    | "listAskReplies"
    | "decideAskReply"
    | "setAskReplyNamed"
    | "listMaintainerSubjects"
    | "writeNotification"
    | "appendAudit"
  >;
  now?: () => Date;
  generateId?: () => Uuid;
}

const notFound = (requestId: string): Response => errorResponse("not_found", "Not found", 404, requestId);

const nowOf = (deps: AskHandlerDeps): Date => (deps.now ?? (() => new Date()))();
const idOf = (deps: AskHandlerDeps): Uuid => (deps.generateId ?? generateId)();

/** The crew's door: this workspace's listing, and the caller allowed the action. */
async function askDoor(
  env: Env,
  actor: ActorContext,
  action: "read_private" | "write",
  orgId: Uuid,
  profileId: Uuid,
  deps: AskHandlerDeps,
  requestId: string,
): Promise<{ ok: true; profile: ProfileRecord } | { ok: false; response: Response }> {
  const [profile, auth] = await Promise.all([
    deps.repo.getProfileForOrg(orgId, profileId),
    authorizeFor(env, actor, action, profileId, deps as unknown as ProfileHandlerDeps, requestId),
  ]);
  if (!profile) return { ok: false, response: notFound(requestId) };
  if (!auth.ok) return auth;
  return { ok: true, profile };
}

/** An ask as its crew reads it. Field by field, never spread (OD3). */
export function crewAskOf(ask: AskRecord): CrewAsk {
  return {
    id: askPublicId(ask.id),
    title: ask.title,
    tag: ask.tag,
    timeLabel: ask.timeLabel,
    description: ask.description,
    crewGets: ask.crewGets,
    helperGets: ask.helperGets,
    audience: ask.audience,
    slots: ask.slots,
    prompt1: ask.prompt1,
    prompt2: ask.prompt2,
    asksRating: ask.asksRating,
    poll: ask.pollChoices ? { choices: ask.pollChoices, votes: ask.pollVotes } : null,
    creditLine: ask.creditLine,
    status: ask.status,
    replyCount: ask.replyCount,
    newReplyCount: ask.newReplyCount,
    openedAt: ask.createdAt,
    closedAt: ask.closedAt,
  };
}

/** A reply as the crew reads it: the name its author wrote, and no subject id. */
function crewReplyOf(reply: AskReplyPersonRecord): CrewAskReply {
  return {
    id: askReplyPublicId(reply.id),
    name: reply.displayName,
    handle: reply.handle,
    answer1: reply.answer1,
    answer2: reply.answer2,
    rating: reply.rating,
    status: reply.status,
    named: reply.named,
    at: reply.createdAt,
  };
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
  deps: AskHandlerDeps,
  orgId: Uuid,
  profile: ProfileRecord,
  actor: ActorContext,
  requestId: string,
  type: string,
  description: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await deps.repo.appendAudit({
    id: idOf(deps),
    orgId,
    profileId: profile.id as Uuid,
    actorType: actor.subjectType,
    actorId: actor.subjectId,
    type,
    description,
    payload: { slug: profile.slug, ...payload },
    requestId,
    occurredAt: nowOf(deps).toISOString(),
  });
}

/** One inbox event, best-effort: the act it reports already happened. */
async function tell(deps: AskHandlerDeps, event: Parameters<typeof fanOut>[1]): Promise<void> {
  try {
    await fanOut(deps as unknown as InboxWriter, event);
  } catch {
    // Deliberately swallowed — see `inbox.ts`.
  }
}

// ─── the crew's routes ─────────────────────────────────────────────────────

/** GET …/asks — every ask of the product, open first, with its real counts. */
export async function handleListAsks(
  env: Env,
  requestId: string,
  actor: ActorContext,
  orgId: Uuid,
  profileId: Uuid,
  deps: AskHandlerDeps,
): Promise<Response> {
  const door = await askDoor(env, actor, "read_private", orgId, profileId, deps, requestId);
  if (!door.ok) return door.response;
  const answer: CrewAsksAnswer = { asks: (await deps.repo.listAsks(profileId)).map(crewAskOf) };
  return successResponse(answer, requestId);
}

/** POST …/asks — open an ask. PUT …/asks/{ask} — rewrite an open one. */
export async function handleWriteAsk(
  env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  orgId: Uuid,
  profileId: Uuid,
  askId: Uuid | null,
  deps: AskHandlerDeps,
): Promise<Response> {
  const door = await askDoor(env, actor, "write", orgId, profileId, deps, requestId);
  if (!door.ok) return door.response;
  const body = await bodyOf(request);
  if (!body) return errorResponse("bad_request", "Invalid JSON body", 400, requestId);
  const read = readAskInput(body);
  if (!read.ok) return validationError(requestId, read.fields);

  if (askId === null) {
    // A bound on what one product holds open, so a list a visitor reads
    // stays a list.
    if ((await deps.repo.countOpenAsks(profileId)) >= ASK_OPEN_MAX) {
      const message = `A product holds at most ${ASK_OPEN_MAX} open asks. Close one first`;
      return errorResponse("conflict", message, 409, requestId, { fields: { title: [message] } });
    }
    const created = await deps.repo.createAsk({ id: idOf(deps), profileId, ...read.value });
    await audit(deps, orgId, door.profile, actor, requestId, "openproduct.ask.created", `openproduct ask "${created.title}" on ${door.profile.slug}`, {
      askId: askPublicId(created.id),
      tag: created.tag,
      audience: created.audience,
    });
    // EVERY ASK GOES OUT AS A POST: a Help wanted post, prefilled from the
    // ask, linked to it and published with it — opening the ask is pressing
    // Post (`self-posts.ts`). Best-effort — the ask is open whether or not the
    // post could be written. `postPublished` is false when there is no post,
    // or when the ask's words could not fill the template and it waits as a
    // draft.
    let postId: string | null = null;
    let postPublished = false;
    try {
      const written = await publishAskPost(
        deps as unknown as SelfPostDeps,
        { orgId, profile: door.profile, actor, requestId },
        created,
        askPublicId(created.id),
      );
      postId = written ? productPostPublicId(written.post.id) : null;
      postPublished = written?.published ?? false;
    } catch {
      // Deliberately swallowed — see `self-posts.ts`.
    }
    return successResponse({ ask: crewAskOf(created), postId, postPublished }, requestId, 201);
  }

  // RD-1 — what people voted on stays what they voted on.
  if (read.value.pollChoices !== undefined) {
    const before = await deps.repo.getAsk(profileId, askId);
    const same = JSON.stringify(before?.pollChoices ?? null) === JSON.stringify(read.value.pollChoices);
    if (before && before.status === "open" && before.pollVotes > 0 && !same) {
      const message = "Somebody has voted, so the choices cannot change. Close this poll and open another";
      return errorResponse("conflict", message, 409, requestId, { fields: { pollChoices: [message] } });
    }
  }
  const updated = await deps.repo.updateAsk(profileId, askId, read.value);
  if (!updated) {
    // Not this listing's, or closed: a closed ask's words stay what people
    // answered. Tell the two apart only for the crew, who may read both.
    const existing = await deps.repo.getAsk(profileId, askId);
    if (!existing) return notFound(requestId);
    return errorResponse("conflict", "A closed ask cannot be changed", 409, requestId);
  }
  await audit(deps, orgId, door.profile, actor, requestId, "openproduct.ask.updated", `openproduct ask "${updated.title}" on ${door.profile.slug}`, {
    askId: askPublicId(updated.id),
    tag: updated.tag,
    audience: updated.audience,
  });
  return successResponse({ ask: crewAskOf(updated) }, requestId);
}

/** DELETE …/asks/{ask} — close it. The row stays: a credit keeps its ask. */
export async function handleCloseAsk(
  env: Env,
  requestId: string,
  actor: ActorContext,
  orgId: Uuid,
  profileId: Uuid,
  askId: Uuid,
  deps: AskHandlerDeps,
): Promise<Response> {
  const door = await askDoor(env, actor, "write", orgId, profileId, deps, requestId);
  if (!door.ok) return door.response;
  const before = await deps.repo.getAsk(profileId, askId);
  if (!before) return notFound(requestId);
  const closed = await deps.repo.closeAsk(profileId, askId);
  if (!closed) return notFound(requestId);
  if (before.status === "open") {
    await audit(deps, orgId, door.profile, actor, requestId, "openproduct.ask.closed", `openproduct ask closed on ${door.profile.slug}`, {
      askId: askPublicId(closed.id),
    });
  }
  return successResponse({ ask: crewAskOf(closed) }, requestId);
}

/** GET …/asks/{ask}/replies — what people answered, newest first. */
export async function handleListAskReplies(
  env: Env,
  requestId: string,
  actor: ActorContext,
  orgId: Uuid,
  profileId: Uuid,
  askId: Uuid,
  deps: AskHandlerDeps,
): Promise<Response> {
  const door = await askDoor(env, actor, "read_private", orgId, profileId, deps, requestId);
  if (!door.ok) return door.response;
  const [ask, replies] = await Promise.all([deps.repo.getAsk(profileId, askId), deps.repo.listAskReplies(profileId, askId)]);
  if (!ask) return notFound(requestId);
  const answer: CrewAskRepliesAnswer = { ask: crewAskOf(ask), replies: replies.map(crewReplyOf) };
  return successResponse(answer, requestId);
}

/** PUT …/asks/{ask}/replies/{reply} `{decision}` — accept, thank or pass. Final. */
export async function handleDecideAskReply(
  env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  orgId: Uuid,
  profileId: Uuid,
  askId: Uuid,
  replyId: Uuid,
  deps: AskHandlerDeps,
): Promise<Response> {
  const door = await askDoor(env, actor, "write", orgId, profileId, deps, requestId);
  if (!door.ok) return door.response;
  const body = await bodyOf(request);
  if (!body) return errorResponse("bad_request", "Invalid JSON body", 400, requestId);
  if (!isAskDecision(body.decision)) {
    return validationError(requestId, { decision: [`One of ${ASK_DECISIONS.join(", ")}`] });
  }
  const status = ASK_DECISION_STATUS[body.decision];
  // Addressed by the listing AND the ask: another ask's reply is not here.
  const decided = await deps.repo.decideAskReply(profileId, askId, replyId, status, nowOf(deps).toISOString());
  if (decided.outcome !== "decided") {
    return decided.outcome === "absent"
      ? notFound(requestId)
      : errorResponse("conflict", "This reply has already been decided", 409, requestId);
  }

  await audit(deps, orgId, door.profile, actor, requestId, "openproduct.ask.reply_decided", `openproduct ask reply ${status} on ${door.profile.slug}`, {
    askId: askPublicId(askId),
    decision: body.decision,
  });
  // The helper hears about an accept (there is a name to agree to) and a
  // thank. A pass says nothing to anybody.
  if (status === "accepted" || status === "thanked") {
    await tell(deps, {
      kind: status === "accepted" ? "ask.accepted" : "ask.thanked",
      subjectIds: [decided.reply.subjectId],
      actorSubjectId: actor.subjectId,
      targetKind: "listing",
      targetRef: door.profile.slug,
      eventRef: askReplyPublicId(decided.reply.id),
    });
  }
  const ask = await deps.repo.getAsk(profileId, askId);
  return successResponse(
    {
      reply: { id: askReplyPublicId(decided.reply.id), status: decided.reply.status, named: decided.reply.named },
      ask: ask ? crewAskOf(ask) : null,
    },
    requestId,
  );
}

// ─── a person's routes ─────────────────────────────────────────────────────

function myReplyOf(reply: { id: string; askId: string; status: MyAskReply["status"]; named: boolean | null }): MyAskReply {
  return { askId: askPublicId(reply.askId), replyId: askReplyPublicId(reply.id), status: reply.status, named: reply.named };
}

/**
 * POST …/me/asks/{ask}/reply — answer an ask.
 *
 * A PERSON, NOT A CREDENTIAL FOR ONE (`requireUserSubject`), and the ask must
 * be on a listed product: a draft's ask is the same 404 an unknown id is.
 * The refusals after that are the repository's one statement's, each said in
 * a sentence — they are about an ask anybody can read, so they tell nobody
 * anything a public page does not.
 */
export async function handleReplyToAsk(
  _env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  askId: Uuid,
  deps: AskHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const body = await bodyOf(request);
  if (!body) return errorResponse("bad_request", "Invalid JSON body", 400, requestId);
  const found = await deps.repo.getListedAsk(askId);
  if (!found) return notFound(requestId);
  const read = readAskReplyInput(body, found.ask);
  if (!read.ok) return validationError(requestId, read.fields);

  const result = await deps.repo.recordAskReply({ id: idOf(deps), askId, subjectId: actor.subjectId, ...read.value });
  if (result.outcome === "absent") return notFound(requestId);
  if (result.outcome !== "created") {
    return errorResponse("conflict", ASK_REPLY_REFUSALS[result.outcome], 409, requestId, { reason: result.outcome });
  }
  // The crew hears that a reply arrived. Nobody is named and nothing is
  // quoted: who and what are read where the crew reads replies.
  await tell(deps, {
    kind: "ask.reply",
    subjectIds: await deps.repo.listMaintainerSubjects(found.ask.profileId).catch(() => []),
    actorSubjectId: actor.subjectId,
    targetKind: "listing",
    targetRef: found.slug,
    eventRef: askReplyPublicId(result.reply.id),
  });
  // RD-1 — a vote is answered with where the votes stand, now that the person
  // has cast theirs. Best effort: the vote is in either way, and the overlay
  // says the same on the next page.
  const standing = found.ask.pollChoices
    ? (await deps.repo.listPollStandings(actor.subjectId, [askId]).catch(() => []))[0]
    : undefined;
  return successResponse(
    {
      reply: myReplyOf(result.reply),
      slug: found.slug,
      ...(standing
        ? { poll: { askId: askPublicId(askId), choice: standing.choice, counts: standing.counts } satisfies PollStanding }
        : {}),
    },
    requestId,
    201,
  );
}

/**
 * PUT …/me/ask-replies/{reply}/named `{named}` — the helper's half of a
 * credit: show my name under Helped, or do not. Their own reply only, and
 * only once the crew accepted it; anything else is the one 404. Changeable.
 */
export async function handleNameAskReply(
  _env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  replyId: Uuid,
  deps: AskHandlerDeps,
): Promise<Response> {
  const refusal = requireUserSubject(actor, requestId);
  if (refusal) return refusal;
  const body = await bodyOf(request);
  if (!body) return errorResponse("bad_request", "Invalid JSON body", 400, requestId);
  if (typeof body.named !== "boolean") return validationError(requestId, { named: ["true or false"] });
  const named = await deps.repo.setAskReplyNamed(actor.subjectId, replyId, body.named, nowOf(deps).toISOString());
  if (!named) return notFound(requestId);
  return successResponse({ reply: myReplyOf(named.reply), slug: named.slug }, requestId);
}
