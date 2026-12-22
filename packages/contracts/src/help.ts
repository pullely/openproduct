// Everything the products here want help with, as one list (openproduct
// redesign, RD-3).
//
// ONE SHAPE FOR THREE KINDS. An ask, a poll and an open seat are three rows
// in two tables, and to somebody deciding whether to help they are one
// question: what is it, how long does it take, and who for. The Help wanted
// page, the home feed's rows and the pop-up all draw this shape, so an item
// reads the same wherever it is met.
//
// EVERYTHING THE POP-UP NEEDS IS IN IT. Opening one is reading what is
// already on the page, not a request.
//
// PURE, and no JSX.

import type { AskAudience, AskReplyCount, AskTag } from "./asks.js";
import type { MediaThumbnail } from "./media.js";
import type { PublicPoll } from "./polls.js";
import type { ProductStage } from "./product-posts.js";

export const HELP_KINDS = ["ask", "poll", "seat"] as const;
export type HelpKind = (typeof HELP_KINDS)[number];

export const HELP_KIND_LABELS: Readonly<Record<HelpKind, string>> = {
  ask: "Ask",
  poll: "Poll",
  seat: "Open seat",
};

export interface HelpProduct {
  readonly slug: string;
  readonly name: string;
  readonly stage: ProductStage;
  readonly tagline: string | null;
  readonly logo: MediaThumbnail | null;
}

export const HELP_PRODUCT_KEYS = ["logo", "name", "slug", "stage", "tagline"] as const;

export interface HelpItem {
  /** `ask_…` for an ask and a poll, `opr_…` for a seat. */
  readonly id: string;
  readonly kind: HelpKind;
  readonly product: HelpProduct;
  readonly title: string;
  /** What kind of help. Null for a seat, which carries no tag. */
  readonly tag: AskTag | null;
  /** The maker's own words: "About 20 min", "2 to 5 hours a week". */
  readonly timeLabel: string | null;
  readonly description: string | null;
  readonly crewGets: string | null;
  readonly helperGets: string | null;
  readonly audience: AskAudience;
  readonly slots: number;
  readonly prompt1: string | null;
  readonly prompt2: string | null;
  readonly asksRating: boolean;
  /** How many replied, floored in core as everywhere (OPC-F). */
  readonly replies: AskReplyCount;
  readonly poll: PublicPoll | null;
  /** A seat's apply door (OD4); null for an ask, and before one is minted. */
  readonly joinLinkRef: string | null;
  /** The public conversation about it; null until somebody starts one. */
  readonly threadId: string | null;
  readonly commentCount: number;
  /** When it was published, or opened when no post announces it. */
  readonly at: string;
}

export const HELP_ITEM_KEYS = [
  "asksRating",
  "at",
  "audience",
  "commentCount",
  "crewGets",
  "description",
  "helperGets",
  "id",
  "joinLinkRef",
  "kind",
  "poll",
  "product",
  "prompt1",
  "prompt2",
  "replies",
  "slots",
  "tag",
  "threadId",
  "timeLabel",
  "title",
] as const;

export interface HelpList {
  readonly items: readonly HelpItem[];
}

export const HELP_LIST_KEYS = ["items"] as const;

/** The most items one list holds: twenty open asks a product, many products. */
export const HELP_LIST_MAX = 500;

export const HELP_ID_RE = /^(?:ask|opr)_[0-9a-f]{32}$/;

export function isHelpId(value: unknown): value is string {
  return typeof value === "string" && HELP_ID_RE.test(value);
}

export const HELP_API = {
  list: (): string => "/v1/public/openproduct/help",
  /** Write a comment on an item: its conversation starts with the first one. */
  comment: (id: string): string => `/v1/openproduct/me/help/${id}/comments`,
} as const;

/** The page of one item, which is also the address people share. */
export function helpItemPath(slug: string, id: string): string {
  return `/${slug}/help/${id}`;
}

const MINUTES: Readonly<Record<string, number>> = { min: 1, hour: 60, hr: 60, day: 480, week: 2400 };

/**
 * About how many minutes an item takes, read from the maker's words, for the
 * "I have 15 minutes" filter. The smaller number of a range; null when the
 * words name no length, and for a seat, which is not a sitting.
 */
export function helpMinutes(item: Pick<HelpItem, "kind" | "timeLabel">): number | null {
  if (item.kind === "seat") return null;
  const text = (item.timeLabel ?? "").toLowerCase();
  const match = /(\d+)?(?:\s*(?:to|-|–)\s*\d+)?\s*(min|hour|hr|day|week)/.exec(text);
  if (!match) return null;
  return Number(match[1] ?? 1) * MINUTES[match[2]!]!;
}

/** "19 asks and 1 open seat across 4 products". Polls are asks. */
export function helpCensus(items: readonly Pick<HelpItem, "kind" | "product">[]): string {
  const seats = items.filter((item) => item.kind === "seat").length;
  const asks = items.length - seats;
  const products = new Set(items.map((item) => item.product.slug)).size;
  const parts = [
    ...(asks > 0 ? [`${asks} ${asks === 1 ? "ask" : "asks"}`] : []),
    ...(seats > 0 ? [`${seats} open ${seats === 1 ? "seat" : "seats"}`] : []),
  ];
  if (parts.length === 0) return "Nothing open right now";
  return `${parts.join(" and ")} across ${products} ${products === 1 ? "product" : "products"}`;
}
