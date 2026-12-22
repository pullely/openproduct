"use client";

import * as React from "react";
import {
  ASK_ANSWER_MAX,
  ASK_RATINGS,
  ASK_RATING_LABELS,
  ASK_TAG_LABELS,
  helpMinutes,
  myAskReplyLine,
  pollIntro,
  pollVotesLabel,
  type HelpItem,
  type MyAskReply,
} from "@openproduct/contracts";
import { consoleOrigin } from "../../lib/platform";
import { sendAskReply } from "../[slug]/asks/ask-act";
import { useAskNaming } from "../[slug]/asks/ask-mine";
import { askTrack } from "../[slug]/asks/ask-reply-view";
import { SEAT_CLOSED_LABEL, SEAT_REQUESTED_HREF, seatDoorHref } from "../help-wanted/seats";
import { BTN_PRIMARY, BTN_SOFT, FOCUS } from "../ui/design-core";
import { G_CHECK, G_CLOCK, G_GIFT, G_LOCK, G_OUT, G_PEOPLE, Glyph } from "../ui/glyph";
import { Modal } from "../ui/modal";
import { setMyAskReply } from "../ui/overlay";
import { ProductTile } from "../ui/product-tile";
import { isOpeningRequested, myAskReply, useOverlay } from "../ui/use-overlay";
import { hintedSignedIn } from "../ui/use-toggle";
import { Ballot, sendVote, usePoll } from "./ballot";
import { KindPill } from "./help-card";
import { HelpedShare } from "./helped-share";
import { setHelpDraft, signInToSend, useHelpDraft } from "./help-draft";
import { helpSpotsLine, helpTimeLine, helpTitle } from "./help-view";

/**
 * The pop-up behind every help item (RD-3): what is asked, in the crew's own
 * words, and the answer in the same box.
 *
 * WRITING NEEDS NO ACCOUNT. A signed-out reader reads, writes and presses
 * the button; only then are they told that sending needs a sign-in, and what
 * they wrote is kept through it (`help-draft.ts`) and sent when they are back
 * (`help-resume.tsx`).
 *
 * AN OPEN SEAT IS NOT ANSWERED HERE: joining a crew happens on Orunbase,
 * where the workspace is, so the pop-up explains the role and hands over.
 */
const AREA =
  "box-border w-full resize-y rounded-[12px] border border-border bg-card px-[13px] py-[11px] text-[16px] leading-[1.5] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive";
const LABEL = "mt-1 text-[14px] font-semibold text-foreground";
const HINT = "ml-1.5 text-[12px] font-normal text-muted-foreground";
const OPTION =
  "flex min-h-[46px] cursor-pointer items-center gap-[11px] rounded-[12px] border border-border px-3.5 py-[11px] text-[14px] hover:bg-well has-[:checked]:border-foreground has-[:checked]:font-semibold has-[:checked]:ring-1 has-[:checked]:ring-inset has-[:checked]:ring-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";
const RADIO = "m-0 h-[18px] w-[18px] shrink-0 accent-foreground";
const ACT = `${BTN_PRIMARY} !h-[46px] cursor-pointer gap-[7px] border-0 !px-6 font-semibold no-underline disabled:opacity-60 max-sm:w-full ${FOCUS}`;
const SECTION = "grid justify-items-start gap-2.5 [&>*]:max-w-full";
const SECTION_TITLE = "m-0 text-[16px] font-semibold leading-[1.4]";

function Fact({ glyph, label, children }: { glyph: string; label: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 font-medium">
      <Glyph d={glyph} className="text-muted-foreground max-sm:hidden" />
      <span>
        <small className="block text-[12px] font-normal text-muted-foreground">{label}</small>
        {children}
      </span>
    </li>
  );
}

function Facts({ item }: { item: HelpItem }) {
  const time = helpTimeLine(item);
  const spots = helpSpotsLine(item);
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-7 gap-y-2.5 rounded-[14px] bg-well px-4 py-3.5 max-sm:gap-x-[22px] max-sm:px-3.5 max-sm:py-3">
      {time ? (
        <Fact glyph={G_CLOCK} label="Takes">
          {time}
        </Fact>
      ) : null}
      {item.kind === "seat" ? null : (
        <>
          <Fact glyph={G_PEOPLE} label="Who">
            {item.audience === "one" ? "One person, the crew picks" : spots ? `Anyone, ${spots}` : "Anyone"}
          </Fact>
          <Fact glyph={G_GIFT} label="You get">
            {item.helperGets ?? `Credit on ${item.product.name}'s page`}
          </Fact>
        </>
      )}
    </ul>
  );
}

function Brief({ item }: { item: HelpItem }) {
  const text = item.kind === "poll" ? pollIntro(item.description) : item.description;
  return (
    <section className={SECTION}>
      <h3 className={SECTION_TITLE}>{item.kind === "poll" ? "The question" : item.kind === "seat" ? "The role" : "What to do"}</h3>
      <p className="m-0 whitespace-pre-line text-[14px]">{text ?? helpTitle(item)}</p>
      {item.product.tagline ? (
        <details>
          <summary className={`flex min-h-[32px] cursor-pointer items-center text-[14px] font-semibold underline underline-offset-[3px] max-sm:min-h-[44px] ${FOCUS}`}>
            What is {item.product.name}?
          </summary>
          <p className="m-0 text-[14px] text-muted-foreground">{item.product.tagline}</p>
        </details>
      ) : null}
    </section>
  );
}

/** What to do next, once an answer is in: the shortest thing the reader has
 *  not answered. Read only now, from the page of every open item. */
function useNext(item: HelpItem, on: boolean, answered: (id: string) => boolean): HelpItem | null {
  const [items, setItems] = React.useState<readonly HelpItem[]>([]);
  React.useEffect(() => {
    if (!on) return;
    let live = true;
    void fetch("/help-wanted/items", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { items?: HelpItem[] } | null) => {
        if (live && Array.isArray(body?.items)) setItems(body.items);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [on]);
  const left = items.filter((other) => other.kind !== "seat" && other.id !== item.id && !answered(other.id));
  return [...left].sort((a, b) => (helpMinutes(a) ?? 9999) - (helpMinutes(b) ?? 9999))[0] ?? null;
}

const TRACK_WORDS = { sent: "Sent", review: "Crew reads it", credit: "You get credit" } as const;

export default function HelpDialog({ item: opened, sendNow = false, onClose }: { item: HelpItem; sendNow?: boolean; onClose: () => void }) {
  const titleId = React.useId();
  const [item, setItem] = React.useState(opened);
  const poll = item.kind === "poll";
  const seat = item.kind === "seat";
  const draft = useHelpDraft(item.id);
  const { voted, votes } = usePoll(item);
  const asks = React.useMemo(() => (seat ? [] : [item.id]), [item.id, seat]);
  const openings = React.useMemo(() => (seat ? [item.id] : []), [item.id, seat]);
  const state = useOverlay(NONE, NONE, NONE, NONE, openings, asks);
  const mine = myAskReply(state, item.id);
  const naming = useAskNaming(mine, (reply: MyAskReply) => setMyAskReply(reply));
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<{ where: "answer" | "second" | "all"; message: string } | null>(null);
  const [asking, setAsking] = React.useState(false);
  const form = React.useRef<HTMLFormElement>(null);
  const done = mine !== null || voted;
  const next = useNext(item, done, (id) => myAskReply(state, id) !== null);
  const signedOut = state.status === "absent" || (state.status === "pending" && !hintedSignedIn());

  const ready = poll ? draft.choice !== null : draft.answer1.trim() !== "";
  const refuse = (where: "answer" | "second" | "all", message: string) => {
    setError({ where, message });
    form.current?.querySelector<HTMLElement>(poll ? "[name=choice]" : "[name=answer1]")?.focus();
  };
  const send = async () => {
    if (busy) return;
    if (!ready) {
      refuse("answer", poll ? "Pick one to send your vote." : "Write a line here to send it.");
      return;
    }
    if (signedOut) {
      setAsking(true);
      return;
    }
    setBusy(true);
    setError(null);
    if (poll) {
      const result = await sendVote(item.id, draft.choice!, draft.answer2);
      if (result === "signin") setAsking(true);
      else if (result !== "sent") refuse("answer", result.message);
    } else {
      const result = await sendAskReply({ askId: item.id, answer1: draft.answer1, answer2: draft.answer2, rating: draft.rating });
      if (result.ok) {
        setMyAskReply(result.reply, result.poll);
        setHelpDraft(item.id, null);
      } else if (result.signedOut) setAsking(true);
      else if (result.fields.answer1) refuse("answer", result.fields.answer1[0]!);
      else if (result.fields.answer2) setError({ where: "second", message: result.fields.answer2[0]! });
      else setError({ where: "all", message: result.message });
    }
    setBusy(false);
  };

  // Back from the sign-in: the answer that was written goes now, once the
  // page knows who is reading.
  const resumed = React.useRef(!sendNow);
  React.useEffect(() => {
    if (resumed.current || state.status !== "ready" || !ready) return;
    resumed.current = true;
    if (!done) void send();
  });

  const head = (
    <>
      <ProductTile slug={item.product.slug} thumbnail={item.product.logo} size={48} />
      <div className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
          <b className="font-semibold text-foreground">{item.product.name}</b>
          <KindPill kind={item.kind} />
          {item.tag ? `Skill: ${ASK_TAG_LABELS[item.tag]}` : null}
        </span>
        <h2 id={titleId} className="m-0 mt-1.5 text-[22px] font-semibold leading-[1.22] tracking-[-0.02em] [overflow-wrap:anywhere] max-sm:text-[20px]">
          {helpTitle(item)}
        </h2>
      </div>
    </>
  );

  if (done) {
    const track = askTrack(mine ?? { status: "new", named: null });
    const waiting = mine?.status === "accepted" && mine.named === null;
    return (
      <Modal titleId={titleId} onClose={onClose} head={head} name="help-sent" width="answer">
        <div data-help-thanks tabIndex={-1} className="grid justify-items-center gap-3.5 pt-2.5 text-center">
          <span aria-hidden="true" className="grid h-[60px] w-[60px] place-items-center rounded-full bg-success text-success-foreground">
            <Glyph d={G_CHECK} size={28} />
          </span>
          <h3 role="status" className={SECTION_TITLE}>
            Thank you, it&apos;s with the {item.product.name} crew
          </h3>
          <p className="m-0 max-w-[46ch] text-[14px]">
            {mine && mine.status !== "new"
              ? myAskReplyLine(mine)
              : `${poll ? "Your vote counts in the totals. Only they can read your reason." : "Only they can read it."} When they accept your help, you choose whether your name goes on the product's page.`}
          </p>
          {waiting ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button type="button" disabled={naming.busy} onClick={() => naming.name(true)} className={`${BTN_PRIMARY} cursor-pointer border-0 ${FOCUS}`}>
                Show my name
              </button>
              <button type="button" disabled={naming.busy} onClick={() => naming.name(false)} className={`${BTN_SOFT} cursor-pointer border-0 ${FOCUS}`}>
                Keep it private
              </button>
              {naming.failed ? (
                <span role="alert" className="basis-full text-[13px] text-destructive">
                  {naming.failed}
                </span>
              ) : null}
            </div>
          ) : null}
          {poll ? <Ballot item={item} /> : null}
          <ol aria-label="Where your answer is" className="m-0 my-2 flex w-full max-w-[440px] list-none p-0">
            {track.map((step) => {
              const on = step.state === "done";
              return (
                <li key={step.key} title={step.hint} className={`flex-1 border-t-4 pt-2 text-[13px] ${on ? "border-success font-semibold text-foreground" : "border-secondary text-muted-foreground"}`}>
                  {mine && mine.status !== "new" ? step.label : TRACK_WORDS[step.key]}
                </li>
              );
            })}
          </ol>
          <HelpedShare item={item} mine={mine} />
          {next ? (
            <div className="flex w-full items-center gap-3.5 rounded-[14px] bg-well px-4 py-3.5 text-left">
              <span className="min-w-0 flex-1">
                <small className="block text-[12px] text-muted-foreground">
                  {helpTimeLine(next) ? `${helpTimeLine(next)} more? ` : ""}
                  {next.product.name} asks
                </small>
                <b className="text-[14px] font-semibold [overflow-wrap:anywhere]">{helpTitle(next)}</b>
              </span>
              <button
                type="button"
                data-help-next
                onClick={() => {
                  setItem(next);
                  setError(null);
                }}
                className={`${BTN_PRIMARY} cursor-pointer border-0 font-semibold ${FOCUS}`}
              >
                Open
              </button>
            </div>
          ) : null}
        </div>
      </Modal>
    );
  }

  if (seat) {
    const requested = isOpeningRequested(state, item.id);
    return (
      <Modal
        titleId={titleId}
        onClose={onClose}
        head={head}
        name="help-seat"
        width="answer"
        foot={
          <>
            <span className="mr-auto text-[13px] text-muted-foreground max-sm:mx-auto">{requested ? "Your request is with the crew" : "1 seat open"}</span>
            {requested ? (
              <a href={SEAT_REQUESTED_HREF} className={ACT}>
                See your request
              </a>
            ) : item.joinLinkRef ? (
              <a href={seatDoorHref(consoleOrigin(), item.joinLinkRef)} data-seat-door className={ACT}>
                Continue on Orunbase <Glyph d={G_OUT} size={16} />
              </a>
            ) : (
              <span className="text-[14px] text-muted-foreground">{SEAT_CLOSED_LABEL}</span>
            )}
          </>
        }
      >
        <Facts item={item} />
        <Brief item={item} />
        <p className="m-0 text-[13px] text-muted-foreground">
          Joining a crew happens on Orunbase, where the workspace is. You&apos;ll sign in there and send your request.
        </p>
      </Modal>
    );
  }

  const errorId = `${titleId}-e`;
  const said = (where: "answer" | "second" | "all") =>
    error?.where === where ? (
      <p id={errorId} role="alert" className="m-0 text-[14px] font-semibold text-destructive">
        {error.message}
      </p>
    ) : null;
  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      head={head}
      name="help-answer"
      width="answer"
      foot={
        <>
          <span className="mr-auto inline-flex items-center gap-[7px] text-[13px] text-muted-foreground max-sm:mx-auto">
            <Glyph d={G_LOCK} size={16} />
            {poll ? "Only the crew sees your reason" : "Only the crew reads this"}
          </span>
          <button type="button" data-help-send disabled={busy} onClick={() => void send()} className={ACT}>
            {busy ? "Sending" : signedOut ? "Sign in to send" : poll ? "Send my vote" : item.audience === "one" ? "Offer to do this" : "Send to the crew"}
          </button>
        </>
      }
    >
      <form
        ref={form}
        noValidate
        data-help-form
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
        className="grid gap-[22px]"
      >
        <Facts item={item} />
        <Brief item={item} />
        <section className={SECTION}>
          <h3 className={SECTION_TITLE}>Your answer</h3>
          {poll ? (
            <>
              <fieldset aria-describedby={error?.where === "answer" ? errorId : undefined} className="m-0 grid w-full gap-2 border-0 p-0">
                <legend className={`${LABEL} mb-2 p-0`}>{item.prompt1 ?? "Which one would you pick?"}</legend>
                {(item.poll?.choices ?? []).map((choice, index) => (
                  <label key={index} className={OPTION}>
                    <input
                      type="radio"
                      name="choice"
                      value={index}
                      checked={draft.choice === index}
                      onChange={() => {
                        setError(null);
                        setHelpDraft(item.id, { choice: index });
                      }}
                      className={RADIO}
                    />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{choice}</span>
                  </label>
                ))}
              </fieldset>
              <p className="m-0 flex flex-wrap gap-x-3.5 gap-y-1 text-[13px]">
                <span>{pollVotesLabel(votes)}</span>
                <span>Results show after you vote</span>
              </p>
            </>
          ) : (
            <>
              <label htmlFor={`${titleId}-1`} className={LABEL}>
                {item.prompt1 ?? "What do you want to tell them?"}
              </label>
              <textarea
                id={`${titleId}-1`}
                name="answer1"
                data-autofocus
                rows={3}
                maxLength={ASK_ANSWER_MAX}
                value={draft.answer1}
                aria-invalid={error?.where === "answer" ? true : undefined}
                aria-describedby={error?.where === "answer" ? errorId : undefined}
                onChange={(event) => {
                  setError(null);
                  setHelpDraft(item.id, { answer1: event.target.value });
                }}
                className={AREA}
              />
            </>
          )}
          {said("answer")}
          {item.prompt2 || poll ? (
            <>
              <label htmlFor={`${titleId}-2`} className={LABEL}>
                {item.prompt2 ?? "Why that one?"} <span className={HINT}>Optional</span>
              </label>
              <textarea
                id={`${titleId}-2`}
                name="answer2"
                rows={poll ? 2 : 3}
                maxLength={ASK_ANSWER_MAX}
                value={draft.answer2}
                onChange={(event) => setHelpDraft(item.id, { answer2: event.target.value })}
                className={AREA}
              />
              {said("second")}
            </>
          ) : null}
          {item.asksRating && !poll ? (
            <fieldset className="m-0 grid w-full grid-cols-3 gap-2 border-0 p-0">
              <legend className={`${LABEL} mb-2 p-0`}>
                Would you use it? <span className={HINT}>Optional</span>
              </legend>
              {ASK_RATINGS.map((value) => (
                <label key={value} className={OPTION}>
                  <input type="radio" name="rating" value={value} checked={draft.rating === value} onChange={() => setHelpDraft(item.id, { rating: value })} className={RADIO} />
                  <span>{ASK_RATING_LABELS[value]}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {said("all")}
        </section>
      </form>
      {asking ? (
        <div role="alertdialog" aria-modal="true" aria-labelledby={`${titleId}-s`} data-help-signin className="fixed inset-0 z-10 grid place-items-center bg-scrim/60 p-4">
          <div className="grid max-w-[360px] gap-3 rounded-[20px] bg-card p-[26px] text-center">
            <h3 id={`${titleId}-s`} className={SECTION_TITLE}>
              Sign in to send
            </h3>
            <p className="m-0 text-[14px]">Your answer is saved. It goes to the crew as soon as you&apos;re signed in.</p>
            <button type="button" autoFocus onClick={() => signInToSend(item.product.slug, item.id)} className={`${BTN_PRIMARY} cursor-pointer border-0 font-semibold ${FOCUS}`}>
              Continue
            </button>
            <button type="button" onClick={() => setAsking(false)} className={`${BTN_SOFT} cursor-pointer border-0 ${FOCUS}`}>
              Back to my answer
            </button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
const NONE: readonly string[] = [];
