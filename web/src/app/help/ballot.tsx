"use client";

import * as React from "react";
import { pollPercentages, pollVotesLabel, type HelpItem } from "@openproduct/contracts";
import { sendAskReply } from "../[slug]/asks/ask-act";
import { BTN_PRIMARY, FOCUS } from "../ui/design-core";
import { G_CHECK, Glyph } from "../ui/glyph";
import { setMyAskReply } from "../ui/overlay";
import { pollStanding, useOverlay } from "../ui/use-overlay";
import { hintedSignedIn } from "../ui/use-toggle";
import { setHelpDraft, signInToSend, useHelpDraft } from "./help-draft";
import { helpTitle } from "./help-view";

/**
 * How a poll stands for this reader (RD-1).
 *
 * BEFORE A VOTE ONLY HOW MANY HAVE VOTED IS SHOWN, never how they voted: a
 * running result steers the next vote (owner decision, 2026-12-22). The
 * shares are not in the page at all until then; they arrive with the
 * reader's own vote, from the overlay or from the answer to it.
 */
export function usePoll(item: Pick<HelpItem, "id" | "poll">) {
  const ids = React.useMemo(() => [item.id], [item.id]);
  const state = useOverlay(NONE, NONE, NONE, NONE, NONE, ids);
  const standing = pollStanding(state, item.id);
  const voted = standing !== null && standing.choice !== null;
  const total = standing ? standing.counts.reduce((sum, count) => sum + count, 0) : 0;
  return { state, standing, voted, votes: Math.max(item.poll?.votes ?? 0, total) };
}

export type VoteResult = "sent" | "signin" | { readonly message: string };

/** Send a vote, with a reason when there is one. */
export async function sendVote(id: string, choice: number, reason: string): Promise<VoteResult> {
  const result = await sendAskReply({ askId: id, answer1: "", answer2: reason, rating: null, choice });
  if (result.ok) {
    setMyAskReply(result.reply, result.poll);
    setHelpDraft(id, null);
    return "sent";
  }
  if (result.signedOut) return "signin";
  return { message: result.fields.choice?.[0] ?? result.message };
}

/** The choices of a poll as buttons, and the result once the vote is in. */
export function Ballot({ item, onReason }: { item: HelpItem; onReason?: () => void }) {
  const { state, standing, voted, votes } = usePoll(item);
  const draft = useHelpDraft(item.id);
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  const choices = item.poll?.choices ?? [];
  const pick = voted ? standing!.choice : draft.choice;
  const shares = standing ? pollPercentages(standing.counts) : null;
  // Somebody on the crew sees the result without a vote of their own.
  const shown = shares !== null;
  const cast = async () => {
    if (pick === null || busy) return;
    if (state.status === "absent" || (state.status === "pending" && !hintedSignedIn())) {
      signInToSend(item.product.slug, item.id);
      return;
    }
    setBusy(true);
    setFailed(null);
    const result = await sendVote(item.id, pick, draft.answer2);
    setBusy(false);
    if (result === "signin") signInToSend(item.product.slug, item.id);
    else if (result !== "sent") setFailed(result.message);
  };
  return (
    <div role="group" aria-label={helpTitle(item)} data-ballot={voted ? "voted" : "open"} className="mt-4 grid w-full gap-2">
      {choices.map((choice, index) => {
        const mine = pick === index;
        return (
          <button
            key={index}
            type="button"
            disabled={shown || busy}
            aria-pressed={mine}
            data-ballot-choice={index}
            onClick={() => setHelpDraft(item.id, { choice: mine ? null : index })}
            style={shown ? { backgroundImage: "linear-gradient(oklch(var(--secondary)), oklch(var(--secondary)))", backgroundSize: `${shares[index] ?? 0}% 100%` } : undefined}
            className={`flex min-h-[42px] w-full items-center gap-2.5 rounded-[12px] border bg-transparent bg-no-repeat px-3.5 py-2 text-left text-[14px] text-foreground transition-[background-size] duration-300 enabled:cursor-pointer enabled:hover:border-foreground max-sm:min-h-[44px] ${
              mine ? "border-foreground ring-1 ring-inset ring-foreground" : "border-border"
            } ${FOCUS}`}
          >
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{choice}</span>
            {voted && mine ? <Glyph d={G_CHECK} size={16} /> : null}
            {shown ? <span className="tabular-nums">{shares[index] ?? 0}%</span> : null}
          </button>
        );
      })}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px]" role="status">
        <span data-poll-votes>{pollVotesLabel(votes)}</span>
        <span>{voted ? "Your vote is in" : shown ? "You're on the crew" : "Results show after you vote"}</span>
      </div>
      {!shown && pick !== null ? (
        <div className="flex flex-wrap items-center gap-3.5">
          <button type="button" data-cast disabled={busy} onClick={() => void cast()} className={`${BTN_PRIMARY} cursor-pointer border-0 font-semibold disabled:opacity-60 ${FOCUS}`}>
            {busy ? "Sending" : "Send my vote"}
          </button>
          {onReason ? (
            <button type="button" onClick={onReason} className={`min-h-[40px] cursor-pointer border-0 bg-transparent p-0 text-[14px] font-semibold text-link underline underline-offset-[3px] ${FOCUS}`}>
              Add a reason
            </button>
          ) : null}
        </div>
      ) : null}
      {failed ? (
        <p role="alert" className="m-0 text-[13px] font-semibold text-destructive">
          {failed}
        </p>
      ) : null}
    </div>
  );
}
const NONE: readonly string[] = [];
