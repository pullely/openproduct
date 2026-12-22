// The words and the filters of a help item (RD-3): pure, so the page, the
// card and the pop-up say one thing and a test can read it.

import {
  ASK_TAG_LABELS,
  HELP_KIND_LABELS,
  helpMinutes,
  type AskTag,
  type HelpItem,
  type HelpKind,
} from "@openproduct/contracts";

/** A poll's title without the "Poll:" some crews type in front of it: the
 *  card already says what kind of thing it is. */
export function helpTitle(item: Pick<HelpItem, "kind" | "title">): string {
  if (item.kind !== "poll") return item.title;
  const bare = item.title.replace(/^poll:\s*/i, "");
  return bare === "" ? item.title : bare.charAt(0).toUpperCase() + bare.slice(1);
}

export function helpTimeLine(item: Pick<HelpItem, "kind" | "timeLabel">): string | null {
  const label = item.timeLabel?.trim();
  return label ? label : null;
}

/** How many can still answer. A poll has no limit, and a seat is one seat. */
export function helpSpotsLine(item: Pick<HelpItem, "kind" | "audience" | "slots" | "replies">): string | null {
  if (item.kind !== "ask") return null;
  if (item.audience === "one") return "One person";
  const left = item.replies.kind === "counted" ? Math.max(0, item.slots - item.replies.replies) : item.slots;
  return `${left} ${left === 1 ? "spot" : "spots"}${item.replies.kind === "counted" ? " left" : ""}`;
}

/** What pressing the card's button does. */
export function helpActionLabel(kind: HelpKind): string {
  return kind === "seat" ? "See the role" : kind === "poll" ? "Vote" : "Help with this";
}

/** The line a share opens with. */
export function helpShareText(item: Pick<HelpItem, "kind" | "title" | "product">): string {
  const verb = item.kind === "poll" ? "is asking" : item.kind === "seat" ? "has an open seat" : "is looking for help";
  return `${item.product.name} ${verb}: ${helpTitle(item)}`;
}

export function helpKindOnShare(kind: HelpKind): string {
  return kind === "ask" ? "Help wanted" : HELP_KIND_LABELS[kind];
}

/** The small line under a shared card's title: the time and the skill. */
export function helpShareFacts(item: Pick<HelpItem, "kind" | "timeLabel" | "tag">): string {
  return [helpTimeLine(item), item.tag ? `Skill: ${ASK_TAG_LABELS[item.tag]}` : null].filter((part) => part !== null).join(" · ");
}

export interface HelpFilters {
  readonly kind: HelpKind | "all";
  readonly tag: AskTag | "any";
  /** At most this many minutes; 0 for any time. */
  readonly time: number;
  readonly product: string;
  readonly query: string;
}

export const NO_HELP_FILTERS: HelpFilters = { kind: "all", tag: "any", time: 0, product: "any", query: "" };
export const HELP_TIMES = [0, 5, 15, 30] as const;

export function filterHelp(items: readonly HelpItem[], filters: HelpFilters): HelpItem[] {
  const query = filters.query.trim().toLowerCase();
  return items.filter((item) => {
    if (filters.kind !== "all" && item.kind !== filters.kind) return false;
    if (filters.tag !== "any" && item.tag !== filters.tag) return false;
    if (filters.product !== "any" && item.product.slug !== filters.product) return false;
    if (filters.time > 0) {
      const minutes = helpMinutes(item);
      if (minutes === null || minutes > filters.time) return false;
    }
    return query === "" || `${item.product.name} ${item.title} ${item.description ?? ""}`.toLowerCase().includes(query);
  });
}

/** How many filters are on, for the button that opens them. The search box
 *  says for itself what it holds. */
export function helpFiltersOn(filters: HelpFilters): number {
  return [filters.kind !== "all", filters.tag !== "any", filters.time > 0, filters.product !== "any"].filter(Boolean).length;
}

export function helpFoundLine(count: number): string {
  return `${count} ${count === 1 ? "thing" : "things"} to help with`;
}
export const HELP_NONE_MATCH = "Nothing matches. Clear the search or a filter to see more.";
export const HELP_EMPTY = "Nothing to help with right now.";

/** Help wanted, showing one product's items. A fragment, because the page is
 *  one document for everybody and narrows itself in the browser. */
export function helpOfProduct(slug: string): string {
  return `/help-wanted#product-${encodeURIComponent(slug)}`;
}
export function productOfHash(hash: string): string | null {
  const match = /^#product-([A-Za-z0-9-]{1,64})$/.exec(hash);
  return match ? match[1]! : null;
}

// ─── what a visitor wrote before signing in ────────────────────────────────

export interface HelpDraft {
  readonly answer1: string;
  readonly answer2: string;
  readonly rating: string | null;
  readonly choice: number | null;
}

export function helpDraftKey(id: string): string {
  return `op.help-draft.${id}`;
}

export function readHelpDraft(raw: string | null): HelpDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown> | null;
    if (typeof value !== "object" || value === null) return null;
    return {
      answer1: typeof value.answer1 === "string" ? value.answer1 : "",
      answer2: typeof value.answer2 === "string" ? value.answer2 : "",
      rating: typeof value.rating === "string" ? value.rating : null,
      choice: typeof value.choice === "number" && Number.isInteger(value.choice) && value.choice >= 0 ? value.choice : null,
    };
  } catch {
    return null;
  }
}

/** The fragment that says "send what was written before the sign-in". */
export const HELP_SEND_HASH = "#send";
