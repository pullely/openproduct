// The personalisation overlay (openproduct-commons XP2).
//
// THIS FILE EXISTS BECAUSE OF ONE DECISION, OPC-1: every public page is a
// single cacheable document that resolves no actor. That buys the crawl, the
// edge cache and invariant I6 — and it costs the ability to render anything
// personal in the HTML. The overlay is how the cost is paid back: a second,
// tiny, uncached read that runs AFTER paint and answers only questions of the
// form "which of these, and how many of mine".
//
// THREE PROPERTIES ARE LOAD-BEARING, and each is enforced by the shape here
// rather than by anyone's discipline at the call site:
//
//   1. IDS AND INTEGERS ONLY. Nothing here carries a tagline, a name, a URL or
//      a timestamp. A response that carried renderable content would be a
//      second rendering path for the same product — one cached and crawled,
//      one personal and not — and the two would drift. Everything a visitor
//      READS came from the cached document; the overlay only says which of it
//      is theirs.
//
//   2. THE ANSWER IS BOUNDED BY THE QUESTION. `saved` is the intersection of
//      what this subject saved with the ids the page actually asked about, so
//      a product page cannot become a listing of everything you ever saved,
//      and the response size is a function of the page rather than of the
//      account's history.
//
//   3. FAILING AND BEING SIGNED OUT ARE THE SAME BRANCH. Not a convenience: it
//      is the only way the fail-open path stays correct. A branch taken only
//      when the service is down is a branch that is exercised only when the
//      service is down. Here it is the branch every anonymous visitor takes on
//      every page load, which means it cannot rot unnoticed.
//
// `endorsed` ARRIVED WITH EN1 and is the same shape as `saved`, bounded by the
// ids the page asked about. The two are separate fields over separate tables
// and are never merged: a save is private and an endorsement is public
// (OPC-3), and a single field meaning "you interacted with this" would be the
// exact conflation the whole EN sub-epic is built to refuse.

import { PRODUCT_POST_ID_RE, type OverlayCrew, type ProductPostReaction } from "./product-posts.js";
import type { MyAskReply } from "./asks.js";
import type { PollStanding } from "./polls.js";

/**
 * What the overlay answers. Ids and integers, nothing else.
 *
 * `saved` and `savedCount` are two different numbers and must never be
 * conflated: the first is "which of the ids you asked about", the second is
 * "how many you have in total". A product page asking about one slug gets a
 * `saved` of length 0 or 1 and a `savedCount` of however many the account
 * holds; rendering the former as the latter would tell someone with forty
 * saved products that they have one.
 */
export interface MeOverlay {
  /** The subset of the REQUESTED ids this subject has saved. PRIVATE. */
  readonly saved: readonly string[];
  /** How many products the subject has saved in total. */
  readonly savedCount: number;
  /**
   * The subset of the REQUESTED ids this subject has ENDORSED. PUBLIC.
   *
   * A separate field from `saved`, over a separate table, and never merged:
   * one keystroke apart in every UI that has shipped them together, and
   * merging them is the accident OPC-3 exists to prevent.
   */
  readonly endorsed: readonly string[];
  /** How many contribution requests the subject has made. */
  readonly requests: number;
  /** How many listings the subject maintains. */
  readonly listings: number;
  /**
   * The visitor's OWN handle, or null when none is claimed — so the shell's
   * account menu can print their public address (`openproduct.live/@ada`)
   * and link to it. Already public by construction (CG0: a handle is an
   * address), and the visitor's own, so it widens nothing a public page
   * could not already say about them.
   */
  readonly handle: string | null;
  /** Whether their public page is on (CG1's toggle), for the same menu. */
  readonly profilePublic: boolean;
  /**
   * FL0 — the subset of the REQUESTED follow keys this subject follows.
   *
   * `topic:dev-tools`, `person:ada`. PRIVATE, and more strictly so than
   * `saved`: a save is private to the saver, and a follow is private to the
   * follower AND to the followed, who sees only a count. There is no read
   * anywhere on this estate that answers "who follows this", and this field is
   * bounded by what the page asked about so it cannot become one by accident.
   *
   * ONE ARRAY FOR BOTH KINDS, keyed, rather than two arrays — the page can
   * hold both at once, and two arrays would be two bounds to keep in step and
   * two chances to answer one kind's question with the other kind's ids.
   */
  readonly follows: readonly string[];
  /**
   * DQ1 — the subset of the REQUESTED post ids this subject has upvoted.
   *
   * ITS OWN ARRAY RATHER THAN A KEY IN `follows`, and the division is the same
   * one `ids` and `follows` already make: a post id and a follow key are
   * different namespaces, and one list holding both would make the answer's
   * meaning depend on which kind of page happened to ask.
   *
   * The COUNT beside each comment is public and in the page's cached
   * document; this is the other half — whether YOU upvoted it — and it arrives
   * after paint so a thread's anonymous and signed-in renders stay
   * byte-identical (I6). Bounded by what the page rendered, so it cannot
   * become a listing of everything this visitor has ever upvoted.
   */
  readonly postVotes: readonly string[];
  /**
   * 2026-12-01 — the subset of the REQUESTED post ids this subject WROTE, so
   * a cached thread can offer Edit and Delete on their own comments after
   * paint. Bounded by what the page rendered, like `postVotes`; the public
   * post never carries its author's id (I3), so this is the only way a page
   * learns which comments are yours.
   */
  readonly myPosts: readonly string[];
  /**
   * NF0 — how many inbox rows sit after this visitor's read cursor.
   *
   * A NUMBER, AND IT JOINS THE OVERLAY RATHER THAN BECOMING A SECOND
   * PER-VISITOR READ. The badge is personal, so it arrives after paint like
   * everything else here (I6) — and a second fetch for one integer on every
   * page would double the personalisation traffic of the whole site.
   *
   * UNBOUNDED BY THE PAGE, unlike every array above, because it is not ABOUT
   * anything the page rendered: it is a fact about the reader. That is the one
   * exception, and it is safe for the reason the arrays are bounded — it
   * cannot be turned into a listing of anything.
   */
  readonly unread: number;
  /**
   * OPR-3 — my reaction on each of the REQUESTED product posts I reacted to,
   * keyed by the post's public id (`ppo_…`). A post I have not reacted to is
   * absent. Asked with `productPosts=`; bounded by what the page drew.
   */
  readonly reactions: Readonly<Record<string, ProductPostReaction>>;
  /**
   * OPR-3 — the subset of the REQUESTED slugs (`ids=`) whose crew I am on,
   * each with the workspace and listing ids the crew routes are addressed
   * by. This is what lets a cached product page show its maker view: the
   * page is the same bytes for everyone, and this says it is mine.
   */
  readonly crew: readonly OverlayCrew[];
  /**
   * OPR-3 — the subset of the REQUESTED seats (`openings=`, `opr_…`) I have
   * a pending request for, so a seat can say "Requested".
   */
  readonly requestedOpenings: readonly string[];
  /**
   * AK-1 — my own reply on each of the REQUESTED asks (`asks=`, `ask_…`) I
   * replied to: its id, where the crew's decision stands and whether I
   * agreed to be named. An ask I have not replied to is absent. Bounded by
   * what the page drew, like every list here.
   */
  readonly askReplies: readonly MyAskReply[];
  /**
   * RD-1 — where the votes stand on each of the REQUESTED asks (`asks=`) that
   * is a poll I have voted on, or that my crew opened. A poll I have not
   * voted on is absent: its page says how many voted and nothing about how.
   */
  readonly polls: readonly PollStanding[];
}

/**
 * The exact key set, pinned. The overlay is the one per-subject response that
 * reaches a public page, so the OD3 discipline applies to it with more force
 * than anywhere else: a field cannot appear here by accident, only on purpose.
 */
export const ME_OVERLAY_KEYS = ["askReplies", "crew", "endorsed", "follows", "handle", "listings", "myPosts", "polls", "postVotes", "profilePublic", "reactions", "requestedOpenings", "requests", "saved", "savedCount", "unread"] as const;

/**
 * The most ids one request may ask about.
 *
 * Chosen to fit the largest page that exists — the directory, which ships the
 * whole catalog — with room to grow, and small enough that the query stays a
 * bounded `= ANY($2)` rather than an unbounded scan. A request naming more is
 * TRUNCATED rather than refused: the overlay is decoration, and a 400 that
 * blanks a visitor's own state is a worse outcome than an answer about the
 * first 200 of their ids.
 */
export const ME_OVERLAY_MAX_IDS = 200;

/**
 * DQ1 — the post ids an overlay request asks about.
 *
 * A UUID GRAMMAR AND A BOUND, and the same silence `parseOverlayIds` gives a
 * malformed slug: anything else is dropped rather than refused, because the
 * ids come from whatever the page rendered and a 400 that blanks a visitor's
 * own state is a worse outcome than an answer about the ones we understood.
 */
export const ME_OVERLAY_POST_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseOverlayPostIds(raw: string | null | undefined): string[] {
  if (typeof raw !== "string" || raw.length === 0) return [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const id = part.trim().toLowerCase();
    if (ME_OVERLAY_POST_ID_RE.test(id)) seen.add(id);
    if (seen.size >= ME_OVERLAY_MAX_IDS) break;
  }
  return [...seen];
}

/** The same slug grammar the public read uses. Anything else is dropped. */
const SLUG_RE = /^[A-Za-z0-9-]{1,64}$/;

/**
 * Parse the `ids` parameter: comma-separated slugs, deduped, capped.
 *
 * Silently drops anything unparseable rather than refusing the request, for
 * the reason above — and because the ids come from whatever the page happened
 * to render, so a single malformed one should cost that one answer, not the
 * visitor's whole personalisation.
 */
export function parseOverlayIds(raw: string | null): string[] {
  if (!raw) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const slug = part.trim();
    if (!SLUG_RE.test(slug) || seen.has(slug)) continue;
    seen.add(slug);
    out.push(slug);
    if (out.length >= ME_OVERLAY_MAX_IDS) break;
  }
  return out;
}

/**
 * OPR-3 — the product post ids an overlay request asks about (`productPosts=`).
 * The public id grammar and the same bound and silence as every other
 * overlay parameter: what does not parse is dropped, never refused.
 */
export function parseOverlayProductPostIds(raw: string | null | undefined): string[] {
  return parsePrefixedIds(raw, PRODUCT_POST_ID_RE);
}

/** A role opening's public id: `opr_` and 32 hex characters. */
export const ME_OVERLAY_OPENING_ID_RE = /^opr_[0-9a-f]{32}$/;

/** OPR-3 — the seats an overlay request asks about (`openings=`). */
export function parseOverlayOpeningIds(raw: string | null | undefined): string[] {
  return parsePrefixedIds(raw, ME_OVERLAY_OPENING_ID_RE);
}

function parsePrefixedIds(raw: string | null | undefined, grammar: RegExp): string[] {
  if (typeof raw !== "string" || raw.length === 0) return [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const id = part.trim().toLowerCase();
    if (grammar.test(id)) seen.add(id);
    if (seen.size >= ME_OVERLAY_MAX_IDS) break;
  }
  return [...seen];
}
