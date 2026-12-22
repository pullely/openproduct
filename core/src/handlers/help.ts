// The home feed, the Help wanted list, and a comment on an ask or a seat
// (openproduct redesign, RD-2 and RD-3).
//
// ONE DOCUMENT FOR EVERYBODY, like every public read here: what is personal
// about a card (my reaction, my vote, whether I follow the product) comes
// from the overlay after paint.

import {
  HELP_LIST_MAX,
  HELP_MIX,
  HOME_FEED_PAGE_SIZE,
  HOME_FEED_WINDOW,
  HOME_MIX,
  PRODUCT_POST_THREAD_TAG,
  chooseAskReplyCount,
  decodeHomeFeedCursor,
  encodeHomeFeedCursor,
  mixFeed,
  type HelpItem,
  type HelpList,
  type HelpProduct,
  type HomeFeedItem,
  type HomeFeedPage,
  type MediaThumbnail,
} from "@openproduct/contracts";
import type { HelpProductRecord, HomeFeedKeyRecord, OpenproductRepository, PublicHelpAskRecord, PublicHelpSeatRecord } from "@openproduct/db";

import type { ActorContext } from "../authorize.js";
import type { Env } from "../env.js";
import { errorResponse, successResponse, validationError } from "../http.js";
import { askPublicId, generateId, parseAskPublicId, parseRoleOpeningPublicId, roleOpeningPublicId, type Uuid } from "../ids.js";
import { commentRefusal, handleCreatePost, type DiscussionHandlerDeps } from "./discussions.js";
import { thumbnailsForSlugs } from "./media.js";
import { publicProductPost } from "./product-posts.js";

export interface HelpHandlerDeps {
  repo: Pick<
    OpenproductRepository,
    | "listHomeFeedKeys"
    | "listPublicProductPostsByIds"
    | "listPublicHelpAsks"
    | "listPublicHelpSeats"
    | "listPublicMediaForSlugs"
    | "getHelpTarget"
    | "setHelpThread"
    | "listMaintainerSubjects"
  >;
  now?: () => Date;
  generateId?: () => Uuid;
}

type LogoFor = (slug: string) => MediaThumbnail | null;

function productOf(product: HelpProductRecord, logoFor: LogoFor): HelpProduct {
  return { slug: product.slug, name: product.slug, stage: product.stage, tagline: product.tagline, logo: logoFor(product.slug) };
}

/** An ask as every reader gets it: field by field, its reply count floored. */
export function helpOfAsk(row: PublicHelpAskRecord, logoFor: LogoFor): HelpItem {
  const { ask } = row;
  return {
    id: askPublicId(ask.id),
    kind: ask.pollChoices ? "poll" : "ask",
    product: productOf(row.product, logoFor),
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
    replies: chooseAskReplyCount(ask.replyCount),
    poll: ask.pollChoices ? { choices: ask.pollChoices, votes: ask.pollVotes } : null,
    joinLinkRef: null,
    threadId: row.threadId,
    commentCount: row.commentCount,
    at: row.publishedAt ?? ask.createdAt,
  };
}

/** A seat, in the same shape. Applying happens on Orunbase, so it asks no questions here. */
export function helpOfSeat(row: PublicHelpSeatRecord, logoFor: LogoFor): HelpItem {
  const { opening } = row;
  return {
    id: roleOpeningPublicId(opening.id),
    kind: "seat",
    product: productOf(row.product, logoFor),
    title: opening.title,
    tag: null,
    timeLabel: opening.commitment,
    description: opening.description,
    crewGets: null,
    helperGets: null,
    audience: "one",
    slots: 1,
    prompt1: null,
    prompt2: null,
    asksRating: false,
    replies: { kind: "open" },
    poll: null,
    joinLinkRef: opening.joinLinkRef,
    threadId: row.threadId,
    commentCount: row.commentCount,
    at: row.publishedAt ?? row.createdAt,
  };
}

/** The logos of a page, one read; a failed read leaves initials, not no page. */
async function logosFor(repo: HelpHandlerDeps["repo"], slugs: readonly string[]): Promise<LogoFor> {
  return thumbnailsForSlugs(repo, slugs).catch(() => () => null);
}

/** GET /internal/public/openproduct/help — everything open, products mixed, newest first. */
export async function handleHelpList(_env: Env, requestId: string, deps: Pick<HelpHandlerDeps, "repo">): Promise<Response> {
  const [asks, seats] = await Promise.all([
    deps.repo.listPublicHelpAsks({ limit: HELP_LIST_MAX }),
    deps.repo.listPublicHelpSeats({ limit: HELP_LIST_MAX }),
  ]);
  const logoFor = await logosFor(deps.repo, [...asks, ...seats].map((row) => row.product.slug));
  const items = [...asks.map((row) => helpOfAsk(row, logoFor)), ...seats.map((row) => helpOfSeat(row, logoFor))].sort(
    (a, b) => Date.parse(b.at) - Date.parse(a.at) || (a.id < b.id ? 1 : -1),
  );
  const answer: HelpList = {
    items: mixFeed(items, (item) => ({ product: item.product.slug, help: true }), HELP_MIX).order.slice(0, HELP_LIST_MAX),
  };
  return successResponse(answer, requestId);
}

/**
 * GET /internal/public/openproduct/home-feed?cursor= — a page of the home feed.
 *
 * The order is computed from the keys alone and only the page is read in
 * full. A position names the newest entry its order was computed from, so a
 * later page is cut from the same order whatever was published since
 * (`contracts/home-feed.ts`).
 *
 * Past the window the next page starts a new order at the first entry the
 * window did not hold, so the feed goes on to the oldest post.
 */
export async function handleHomeFeed(_env: Env, url: URL, requestId: string, deps: Pick<HelpHandlerDeps, "repo">): Promise<Response> {
  const raw = url.searchParams.get("cursor");
  const cursor = raw === null ? null : decodeHomeFeedCursor(raw);
  if (raw !== null && cursor === null) return validationError(requestId, { cursor: ["Not a position this feed issued"] });

  const keys = await deps.repo.listHomeFeedKeys({
    anchor: cursor ? { at: cursor.at, id: cursor.id } : null,
    limit: HOME_FEED_WINDOW + 1,
  });
  const window = keys.slice(0, HOME_FEED_WINDOW);
  const beyond = keys[HOME_FEED_WINDOW] ?? null;
  const { order, held } = mixFeed(window, (key) => ({ product: key.slug, help: key.help }), HOME_MIX);
  const offset = cursor?.offset ?? 0;
  const page = order.slice(offset, offset + HOME_FEED_PAGE_SIZE);
  const end = offset + page.length;
  const first = window[0];

  const next =
    end < order.length && first
      ? encodeHomeFeedCursor({ at: first.at, id: first.id, offset: end })
      : beyond
        ? encodeHomeFeedCursor({ at: beyond.at, id: beyond.id, offset: 0 })
        : null;
  const answer: HomeFeedPage = {
    items: await itemsOf(deps.repo, page),
    next,
    heldHelp: next === null ? held.length : 0,
  };
  return successResponse(answer, requestId);
}

async function itemsOf(repo: HelpHandlerDeps["repo"], page: readonly HomeFeedKeyRecord[]): Promise<HomeFeedItem[]> {
  const idsOf = (type: HomeFeedKeyRecord["type"]): string[] => page.filter((key) => key.type === type).map((key) => key.id);
  const [postIds, askIds, seatIds] = [idsOf("post"), idsOf("ask"), idsOf("seat")];
  const [posts, asks, seats, logoFor] = await Promise.all([
    postIds.length === 0 ? [] : repo.listPublicProductPostsByIds(postIds),
    askIds.length === 0 ? [] : repo.listPublicHelpAsks({ limit: askIds.length, ids: askIds }),
    seatIds.length === 0 ? [] : repo.listPublicHelpSeats({ limit: seatIds.length, ids: seatIds }),
    logosFor(repo, page.map((key) => key.slug)),
  ]);
  const items = new Map<string, HomeFeedItem>();
  for (const post of posts) items.set(`post:${post.id}`, { type: "post", post: publicProductPost(post, logoFor) });
  for (const row of asks) items.set(`ask:${row.ask.id}`, { type: "help", help: helpOfAsk(row, logoFor) });
  for (const row of seats) items.set(`seat:${row.opening.id}`, { type: "help", help: helpOfSeat(row, logoFor) });
  // Something taken down between the two reads is simply not on the page.
  return page.flatMap((key) => {
    const item = items.get(`${key.type}:${key.id}`);
    return item ? [item] : [];
  });
}

/**
 * POST /internal/openproduct/me/help/{id}/comments — a comment on an ask or a
 * seat: `{body, parentPostId?}`.
 *
 * THE SAME ACT AS A REPLY IN A THREAD, reached from a card that has no thread
 * until somebody writes the first one. Everything that guards a reply is run
 * by the reply's own handler; the two checks repeated here (who, and what
 * they wrote) come first so a refused comment never leaves an empty thread.
 */
export async function handleHelpComment(
  env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  itemId: string,
  deps: HelpHandlerDeps & DiscussionHandlerDeps,
): Promise<Response> {
  const askId = parseAskPublicId(itemId);
  const seatId = askId ? null : parseRoleOpeningPublicId(itemId);
  const id = askId ?? seatId;
  if (!id) return errorResponse("not_found", "Not found", 404, requestId);
  const kind = askId ? "ask" : "seat";

  const text = await request.text();
  const refusal = await commentRefusal(actor, requestId, text, deps);
  if (refusal) return refusal;
  const target = await deps.repo.getHelpTarget(kind, id);
  if (!target) return errorResponse("not_found", "Not found", 404, requestId);

  let threadId = target.threadId;
  if (threadId === null) {
    const made = (deps.generateId ?? generateId)();
    // The crew's own thread, so the crew is told when somebody writes in it;
    // the person who comments is the author of what they wrote, not of this.
    const crew = await deps.repo.listMaintainerSubjects(target.profileId as Uuid).catch(() => [] as string[]);
    const created = await deps.repo.createThread({
      id: made,
      profileId: target.profileId,
      tag: PRODUCT_POST_THREAD_TAG,
      title: `${target.title} on ${target.slug}`.slice(0, 160),
      authorSubjectId: crew[0] ?? actor.subjectId,
      at: (deps.now ?? (() => new Date()))().toISOString(),
    });
    if (!created) throw new Error("help thread was not created");
    threadId = await deps.repo.setHelpThread(kind, id, target.ownThreadId, made);
    if (threadId !== made) await deps.repo.setThreadState(made, "removed", ["open"]);
    if (threadId === null) return errorResponse("not_found", "Not found", 404, requestId);
  }

  const answered = await handleCreatePost(
    env,
    new Request(request.url, { method: "POST", headers: { "content-type": "application/json" }, body: text }),
    requestId,
    threadId,
    actor,
    deps,
  );
  if (!answered.ok) return answered;
  const written = (await answered.json()) as { data: { postId: string } };
  return successResponse({ postId: written.data.postId, threadId, slug: target.slug }, requestId, 201);
}
