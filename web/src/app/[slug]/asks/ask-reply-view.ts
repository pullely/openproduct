// The ask pop-up's rules, as plain functions (openproduct-asks AK-1).
//
// Beside `asks-view.ts` rather than in it: that file is what every product
// page's row reads, and these are read only once a pop-up is open — the
// three steps, what may be shared, and the words kept across sign-in.
//
// PURE, AND NO JSX: the web test lane is module-level.

import type { MyAskReply } from "@openproduct/contracts";

import { askRowId } from "./asks-view";

/** Sign-in, and back to the ask the visitor was answering. */
export function askSignInPath(slug: string, askId: string): string {
  return `/signin?return_to=${encodeURIComponent(`/${slug}/asks#${askRowId(askId)}`)}`;
}

// ─── the words a visitor typed, kept across sign-in ────────────────────────

/**
 * A reply being written, kept in THIS TAB's session storage and nowhere
 * else: a visitor who is asked to sign in before sending comes back to the
 * words they wrote. Cleared when the reply is sent.
 */
export interface AskDraft {
  answer1: string;
  answer2: string;
  rating: string | null;
}

/** A stored draft, or null for anything that is not one. */
export function readAskDraft(raw: string | null): AskDraft | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { answer1, answer2, rating } = value as Record<string, unknown>;
    if (typeof answer1 !== "string" || typeof answer2 !== "string") return null;
    return { answer1, answer2, rating: typeof rating === "string" ? rating : null };
  } catch {
    return null;
  }
}

// ─── the three steps ───────────────────────────────────────────────────────

export type AskStepState = "done" | "now" | "todo" | "off";

export interface AskStep {
  readonly key: "sent" | "review" | "credit";
  readonly label: string;
  readonly state: AskStepState;
  /** The longer sentence, for a title and a screen reader. */
  readonly hint: string;
}

/**
 * Where a reply is, as three steps: Sent → Crew reviews → Credit.
 *
 * CREDIT TAKES TWO PEOPLE, and the third step says whose turn it is: the
 * crew's until they accept, then the helper's until they answer. A reply the
 * crew thanked or passed on ends at the second step — there is no credit to
 * wait for, and the track says so rather than leaving a step forever "next".
 */
export function askTrack(reply: Pick<MyAskReply, "status" | "named">): readonly AskStep[] {
  const sent: AskStep = { key: "sent", label: "Sent", state: "done", hint: "Your reply is with the crew. Only they can read it." };
  if (reply.status === "new") {
    return [
      sent,
      { key: "review", label: "Crew reviews", state: "now", hint: "The crew reads it and accepts, thanks you or passes." },
      { key: "credit", label: "Credit", state: "todo", hint: "If they accept, you choose whether your name is shown." },
    ];
  }
  if (reply.status === "accepted") {
    const credit: AskStep =
      reply.named === null
        ? { key: "credit", label: "Your call", state: "now", hint: "The crew accepted. Choose whether your name is shown." }
        : reply.named
          ? { key: "credit", label: "Credited", state: "done", hint: "You are named under Helped on this product." }
          : { key: "credit", label: "Kept private", state: "off", hint: "You chose not to be named." };
    return [sent, { key: "review", label: "Accepted", state: "done", hint: "The crew accepted your help." }, credit];
  }
  return [
    sent,
    reply.status === "thanked"
      ? { key: "review", label: "Thanked", state: "done", hint: "The crew thanked you for this." }
      : { key: "review", label: "Passed", state: "done", hint: "The crew passed this time. Nothing is shown publicly." },
    { key: "credit", label: "Credit", state: "off", hint: "No credit is offered for this reply." },
  ];
}

/** Whether a reply may be shared at all: never one the crew passed on. */
export function askShareable(reply: Pick<MyAskReply, "status">): boolean {
  return reply.status !== "passed";
}

/** Whether the share may say "credited contributor": both halves, and only then. */
export function askCredited(reply: Pick<MyAskReply, "status" | "named">): boolean {
  return reply.status === "accepted" && reply.named === true;
}
