// Polls: an ask answered by picking one of a few choices (openproduct
// redesign, RD-1).
//
// A POLL IS AN ASK, and a vote is a reply to it. The person who votes is one
// person per ask, the crew reads the reason, credit and the inbox work as
// they do for every other ask: nothing here is a second mechanism. What a
// poll adds is the list of choices on the ask and the choice on the reply.
//
// WHAT A VISITOR SEES is how many people have voted. HOW THEY VOTED is shown
// to somebody who has voted, and to the crew: percentages in front of a
// person who has not picked yet are a nudge, so they are not in the public
// document at all, where a page could draw them by accident.
//
// PURE, and no JSX.

export const POLL_CHOICES_MIN = 2;
export const POLL_CHOICES_MAX = 6;
export const POLL_CHOICE_MAX = 80;

/** A poll as every reader gets it: the choices, and how many have voted. */
export interface PublicPoll {
  readonly choices: readonly string[];
  readonly votes: number;
}

export const PUBLIC_POLL_KEYS = ["choices", "votes"] as const;

/** Where the votes stand, choice by choice, for somebody who may see it. */
export interface PollStanding {
  readonly askId: string;
  /** My own pick, or null for the crew, who do not vote. */
  readonly choice: number | null;
  /** One count per choice, in the choices' order. */
  readonly counts: readonly number[];
}

export const POLL_STANDING_KEYS = ["askId", "choice", "counts"] as const;

/**
 * The choices a maker wrote, trimmed. `null` when the ask is not a poll (none
 * sent), and a refusal when what was sent cannot be voted on: too few, too
 * many, too long, or two that read the same.
 */
export function readPollChoices(
  value: unknown,
): { ok: true; choices: string[] | null } | { ok: false; message: string } {
  if (value === undefined || value === null) return { ok: true, choices: null };
  if (!Array.isArray(value)) return { ok: false, message: "A list of choices" };
  const choices = value.map((entry) => (typeof entry === "string" ? entry.trim() : "")).filter((entry) => entry !== "");
  if (choices.length === 0) return { ok: true, choices: null };
  if (choices.length < POLL_CHOICES_MIN || choices.length > POLL_CHOICES_MAX) {
    return { ok: false, message: `${POLL_CHOICES_MIN} to ${POLL_CHOICES_MAX} choices` };
  }
  if (choices.some((choice) => choice.length > POLL_CHOICE_MAX)) {
    return { ok: false, message: `Each choice is at most ${POLL_CHOICE_MAX} characters` };
  }
  if (new Set(choices.map((choice) => choice.toLowerCase())).size !== choices.length) {
    return { ok: false, message: "Two choices read the same" };
  }
  return { ok: true, choices };
}

/**
 * Which choice a voter picked: its number, or its own words (what an agent
 * reading the ask would send). A single letter counts from A, because the
 * first polls here were written as "(A) …, (B) …" and people answer them that
 * way. `null` when it is none of these.
 */
export function pollChoiceOf(value: unknown, choices: readonly string[]): number | null {
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 && value < choices.length ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim().toLowerCase();
  if (text === "") return null;
  const at = choices.findIndex((choice) => choice.toLowerCase() === text);
  if (at !== -1) return at;
  const letter = /^\(?([a-z])\)?$/.exec(text);
  const index = letter ? letter[1]!.charCodeAt(0) - 97 : -1;
  return index >= 0 && index < choices.length ? index : null;
}

/**
 * A poll's description without the choices written into it. The first polls
 * spelled them out in the sentence ("Pick one: (A) …, (B) …"), and beside a
 * ballot that lists them the sentence says everything twice.
 */
export function pollIntro(description: string | null): string | null {
  const text = (description ?? "").trim();
  if (text === "") return null;
  const at = text.indexOf("(A)");
  if (at === -1) return text;
  const head = text.slice(0, at).trim().replace(/[:,;]$/, "");
  const end = text.slice(at).search(/[.!?](?:\s|$)/);
  const tail = end === -1 ? "" : text.slice(at + end + 1).trim();
  const intro = [head === "" ? "" : `${head}.`, tail].filter((part) => part !== "").join(" ");
  return intro === "" ? null : intro;
}

/** Each choice's share, as whole percentages. All zero before the first vote. */
export function pollPercentages(counts: readonly number[]): number[] {
  const total = counts.reduce((sum, count) => sum + count, 0);
  return counts.map((count) => (total === 0 ? 0 : Math.round((count / total) * 100)));
}

/** How many have voted, in words. */
export function pollVotesLabel(votes: number): string {
  if (votes <= 0) return "No votes yet";
  return votes === 1 ? "1 vote so far" : `${votes} votes so far`;
}
