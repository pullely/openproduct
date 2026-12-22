// Asks: one-off help a product's crew asks for (openproduct-asks AK-1).
//
// A SEAT IS ONGOING AND JOINS THE CREW. AN ASK IS A ONE-OFF: somebody does it
// and they are done; nobody joins anything. A maker needs more than code —
// somebody to try the product, an expert's eye, copy read cold, an epic
// written — and each of those is an ask: what is needed, how long it takes,
// what the crew gets back and what the helper gets.
//
// THE RULES THIS FILE HOLDS, each decided once:
//
//   1. A REPLY IS PRIVATE TO THE CREW. Nothing a helper writes is ever on a
//      public page, in the product document or in a share.
//   2. CREDIT TAKES TWO PEOPLE. The crew accepts a reply; the helper then
//      says whether their name may be shown. Only both together put a name
//      under "Helped". Either alone publishes nothing.
//   3. COUNTS ARE FLOORED AT THREE (OPC-F, the rule `demand.ts` states). A
//      public page says how many answered only at three or more; below that
//      it says how many may.
//   4. NOTHING IS SCORED OR RANKED. A helped line is a fact with a date.
//
// PURE, and no JSX: every layer reads the same words and the same limits.

import { DEMAND_FLOOR } from "./demand.js";
import type { PublicPoll } from "./polls.js";

// ─── the vocabulary ────────────────────────────────────────────────────────

/** What kind of help an ask (or a seat, or a person) is about. A tag, not a
 *  category: one per ask, said beside it, and what a reader filters by. */
export const ASK_TAGS = ["product", "build", "test", "grow", "advise"] as const;
export type AskTag = (typeof ASK_TAGS)[number];

export const ASK_TAG_LABELS: Readonly<Record<AskTag, string>> = {
  product: "Product",
  build: "Build",
  test: "Test",
  grow: "Grow",
  advise: "Advise",
};

/** What each tag covers, for the form's chooser and a chip's title. */
export const ASK_TAG_COVERS: Readonly<Record<AskTag, string>> = {
  product: "Ideas, epics, research, owning an area",
  build: "Code, design, infrastructure",
  test: "Trying it, feedback, expert review",
  grow: "Marketing, SEO, content, launch",
  advise: "Advice, operations, legal, sponsorship",
};

export function isAskTag(value: unknown): value is AskTag {
  return typeof value === "string" && (ASK_TAGS as readonly string[]).includes(value);
}

/** Who may answer: anybody, up to `slots` people — or one person the crew picks. */
export const ASK_AUDIENCES = ["anyone", "one"] as const;
export type AskAudience = (typeof ASK_AUDIENCES)[number];

export const ASK_AUDIENCE_LABELS: Readonly<Record<AskAudience, string>> = {
  anyone: "Anyone",
  one: "One person",
};

export const ASK_STATUSES = ["open", "closed"] as const;
export type AskStatus = (typeof ASK_STATUSES)[number];

/** A reply's state. `new` until the crew decides; the three decisions are
 *  final (a crew that thanked somebody does not later pass on them). */
export const ASK_REPLY_STATUSES = ["new", "accepted", "thanked", "passed"] as const;
export type AskReplyStatus = (typeof ASK_REPLY_STATUSES)[number];

/** The crew's three decisions on a reply, as the route takes them. */
export const ASK_DECISIONS = ["accept", "thank", "pass"] as const;
export type AskDecision = (typeof ASK_DECISIONS)[number];

export const ASK_DECISION_STATUS: Readonly<Record<AskDecision, Exclude<AskReplyStatus, "new">>> = {
  accept: "accepted",
  thank: "thanked",
  pass: "passed",
};

export function isAskDecision(value: unknown): value is AskDecision {
  return typeof value === "string" && (ASK_DECISIONS as readonly string[]).includes(value);
}

/** "Would you use it?" — asked only where the ask says so. */
export const ASK_RATINGS = ["yes", "maybe", "no"] as const;
export type AskRating = (typeof ASK_RATINGS)[number];

export const ASK_RATING_LABELS: Readonly<Record<AskRating, string>> = { yes: "Yes", maybe: "Maybe", no: "No" };

// ─── the limits: one number each, read by the form and by core ────────────

export const ASK_TITLE_MAX = 80;
export const ASK_DESCRIPTION_MAX = 600;
/** The short lines: how long it takes, what the crew gets, what the helper gets. */
export const ASK_LINE_MAX = 120;
export const ASK_PROMPT_MAX = 120;
export const ASK_ANSWER_MAX = 600;
/** How many people may answer an `anyone` ask, by default and at most. */
export const ASK_SLOTS_DEFAULT = 10;
export const ASK_SLOTS_MAX = 50;
/** How many asks a product may hold open at once. */
export const ASK_OPEN_MAX = 20;

export const ASK_DEFAULT_HELPER_GETS = "Credit on this page";

// ─── ids ───────────────────────────────────────────────────────────────────

/** An ask's public id (`ask_…`) and a reply's (`arp_…`), as the wire carries them. */
export const ASK_ID_RE = /^ask_[0-9a-f]{32}$/;
export const ASK_REPLY_ID_RE = /^arp_[0-9a-f]{32}$/;

// ─── the routes ────────────────────────────────────────────────────────────

/** The public API's ask routes, as every caller spells them. The crew's are
 *  addressed by workspace and listing; a helper's by the ask or the reply. */
export const ASK_API = {
  /** GET `CrewAsksAnswer`; POST an ask (`readAskInput`). */
  crewAsks: (org: string, profile: string): string => `/v1/organizations/${org}/openproduct/profiles/${profile}/asks`,
  /** PUT edits an ask; DELETE closes it. */
  crewAsk: (org: string, profile: string, askId: string): string =>
    `/v1/organizations/${org}/openproduct/profiles/${profile}/asks/${askId}`,
  /** GET `CrewAskRepliesAnswer`. */
  crewAskReplies: (org: string, profile: string, askId: string): string =>
    `/v1/organizations/${org}/openproduct/profiles/${profile}/asks/${askId}/replies`,
  /** PUT `{decision}`. */
  crewAskReply: (org: string, profile: string, askId: string, replyId: string): string =>
    `/v1/organizations/${org}/openproduct/profiles/${profile}/asks/${askId}/replies/${replyId}`,
  /** POST `{answer1, answer2?, rating?}` — my reply to an ask. */
  reply: (askId: string): string => `/v1/openproduct/me/asks/${askId}/reply`,
  /** PUT `{named}` — whether my accepted reply names me. */
  named: (replyId: string): string => `/v1/openproduct/me/ask-replies/${replyId}/named`,
} as const;

/** A product's Asks tab, and one ask on it (where an inbox row and a share land). */
export function productAsksPath(slug: string): string {
  return `/${slug}/asks`;
}

// ─── how many answered, floored ────────────────────────────────────────────

/**
 * What a public page may say about an ask's replies. A UNION, as `Demand` is:
 * there is no shape that holds an exact number under the floor.
 */
export type AskReplyCount = { readonly kind: "open" } | { readonly kind: "counted"; readonly replies: number };

export const ASK_REPLY_COUNT_KINDS = ["open", "counted"] as const;

/** The decision, made once, in core, before a number leaves the estate. */
export function chooseAskReplyCount(replies: number): AskReplyCount {
  const count = Math.max(0, Math.trunc(replies));
  return count >= DEMAND_FLOOR ? { kind: "counted", replies: count } : { kind: "open" };
}

/** The short fact beside an ask: `4/10`, `10 spots`, `3 offers` — or nothing. */
export function askCountShort(ask: Pick<PublicAsk, "audience" | "slots" | "replies">): string | null {
  if (ask.audience === "one") return ask.replies.kind === "counted" ? `${ask.replies.replies} offers` : null;
  return ask.replies.kind === "counted" ? `${ask.replies.replies}/${ask.slots}` : `${ask.slots} spots`;
}

/** The same fact as a sentence, for a title and a screen reader. */
export function askCountLine(ask: Pick<PublicAsk, "audience" | "slots" | "replies">): string | null {
  if (ask.audience === "one") return ask.replies.kind === "counted" ? `${ask.replies.replies} people have offered` : null;
  return ask.replies.kind === "counted"
    ? `${ask.replies.replies} of ${ask.slots} answered`
    : `Up to ${ask.slots} people`;
}

/** `Anyone`, or `One person` — who may answer, in two words. */
export function askAudienceLine(audience: AskAudience): string {
  return audience === "one" ? "One person, the crew picks" : "Open to anyone";
}

/** `N asks`, for a count beside a tab or in a line of facts. */
export function asksLabel(count: number): string {
  return count === 1 ? "1 ask" : `${count} asks`;
}

/** The disc beside an ask: its time in a few characters (`20m`, `1h`, `2d`, `1w`). */
export function askTimeDisc(timeLabel: string | null): string {
  const text = (timeLabel ?? "").toLowerCase();
  const match = /(\d+)\s*(min|hour|hr|day|week)/.exec(text);
  if (match) return `${match[1]}${match[2] === "min" ? "m" : match[2]!.charAt(0)}`;
  if (text.includes("hour")) return "1h";
  if (text.includes("day")) return "1d";
  if (text.includes("week")) return "1w";
  return "?";
}

// ─── the wire shapes ───────────────────────────────────────────────────────

/** An open ask as every visitor sees it. No reply is in it, and no name. */
export interface PublicAsk {
  readonly id: string;
  readonly title: string;
  readonly tag: AskTag;
  readonly timeLabel: string | null;
  readonly description: string | null;
  readonly crewGets: string | null;
  readonly helperGets: string | null;
  readonly audience: AskAudience;
  readonly slots: number;
  readonly prompt1: string;
  readonly prompt2: string | null;
  readonly asksRating: boolean;
  /** RD-1 — the choices, when the ask is a poll, and how many have voted.
   *  How they voted is never in a public document (`polls.ts`). */
  readonly poll: PublicPoll | null;
  readonly replies: AskReplyCount;
  readonly openedAt: string;
}

export const PUBLIC_ASK_KEYS = [
  "asksRating",
  "audience",
  "crewGets",
  "description",
  "helperGets",
  "id",
  "openedAt",
  "poll",
  "prompt1",
  "prompt2",
  "replies",
  "slots",
  "tag",
  "timeLabel",
  "title",
] as const;

/**
 * Somebody who helped, as the product's page names them: the crew accepted
 * their reply AND they agreed to be named. `name` is the name they wrote
 * about themselves; `handle` only while their public page resolves.
 */
export interface PublicHelped {
  readonly name: string | null;
  readonly handle: string | null;
  readonly creditLine: string;
  readonly tag: AskTag;
  readonly at: string;
}

export const PUBLIC_HELPED_KEYS = ["at", "creditLine", "handle", "name", "tag"] as const;

/** An ask as its crew reads it: the public ask, its state and its real counts. */
export interface CrewAsk extends Omit<PublicAsk, "replies"> {
  readonly status: AskStatus;
  readonly creditLine: string;
  readonly replyCount: number;
  readonly newReplyCount: number;
  readonly closedAt: string | null;
}

export const CREW_ASK_KEYS = [
  "asksRating",
  "audience",
  "closedAt",
  "creditLine",
  "crewGets",
  "description",
  "helperGets",
  "id",
  "newReplyCount",
  "openedAt",
  "poll",
  "prompt1",
  "prompt2",
  "replyCount",
  "slots",
  "status",
  "tag",
  "timeLabel",
  "title",
] as const;

export interface CrewAsksAnswer {
  readonly asks: readonly CrewAsk[];
}

/** A reply as the crew reads it. The person's subject id never leaves core. */
export interface CrewAskReply {
  readonly id: string;
  readonly name: string | null;
  readonly handle: string | null;
  readonly answer1: string;
  readonly answer2: string | null;
  readonly rating: AskRating | null;
  readonly status: AskReplyStatus;
  /** `null` until the helper has answered; only ever set on an accepted reply. */
  readonly named: boolean | null;
  readonly at: string;
}

export const CREW_ASK_REPLY_KEYS = ["answer1", "answer2", "at", "handle", "id", "name", "named", "rating", "status"] as const;

export interface CrewAskRepliesAnswer {
  readonly ask: CrewAsk;
  readonly replies: readonly CrewAskReply[];
}

/** A helper's own reply, as the overlay answers for an ask on the page. */
export interface MyAskReply {
  readonly askId: string;
  readonly replyId: string;
  readonly status: AskReplyStatus;
  readonly named: boolean | null;
}

export const MY_ASK_REPLY_KEYS = ["askId", "named", "replyId", "status"] as const;

/** The most ask ids one overlay read answers for (what a page can draw). */
export const OVERLAY_ASK_IDS_MAX = 40;

/** The overlay's `asks=` parameter: ask ids the page drew, bounded and checked. */
export function parseOverlayAskIds(raw: string | null): string[] {
  if (!raw) return [];
  const ids: string[] = [];
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (ASK_ID_RE.test(id) && !ids.includes(id)) ids.push(id);
    if (ids.length >= OVERLAY_ASK_IDS_MAX) break;
  }
  return ids;
}

// ─── what each state says ──────────────────────────────────────────────────

/** A helper's own reply, in the words their row and pop-up use. */
export function myAskReplyLabel(reply: Pick<MyAskReply, "status">, audience: AskAudience): string {
  switch (reply.status) {
    case "accepted":
      return "Accepted";
    case "thanked":
      return "Thanked";
    case "passed":
      return "Passed";
    default:
      return audience === "one" ? "Offered" : "Sent";
  }
}

export function myAskReplyLine(reply: Pick<MyAskReply, "status" | "named">): string {
  if (reply.status === "new") return "Sent to the crew. Only they can read it.";
  if (reply.status === "thanked") return "The crew thanked you for this.";
  if (reply.status === "passed") return "The crew passed this time. Nothing is shown publicly.";
  if (reply.named === null) return "The crew accepted your help. Show your name under Helped on this product?";
  return reply.named ? "Accepted. You are named under Helped." : "Accepted. You chose to keep it private.";
}

/** A reply's state as the crew reads it under the person's words. */
export function crewAskReplyLine(reply: Pick<CrewAskReply, "status" | "named">): string | null {
  if (reply.status === "new") return null;
  if (reply.status === "thanked") return "Thanked.";
  if (reply.status === "passed") return "Passed. Nothing is shown publicly.";
  if (reply.named === null) return "Accepted. Waiting for them to agree to be named.";
  return reply.named ? "Accepted. Named under Helped." : "Accepted. They chose to stay private.";
}

/** The crew's row button: `2 new replies`, `4 replies`, `No replies yet`. */
export function crewAskRepliesLabel(ask: Pick<CrewAsk, "replyCount" | "newReplyCount">): string {
  if (ask.replyCount === 0) return "No replies yet";
  if (ask.newReplyCount > 0) return ask.newReplyCount === 1 ? "1 new reply" : `${ask.newReplyCount} new replies`;
  return ask.replyCount === 1 ? "1 reply" : `${ask.replyCount} replies`;
}

/** What a refused reply says, by the repository's outcome. */
export const ASK_REPLY_REFUSALS = {
  closed: "This ask is closed",
  full: "This ask has all the replies it asked for",
  duplicate: "You have already replied to this ask",
  crew: "You are on this product's crew",
} as const;
