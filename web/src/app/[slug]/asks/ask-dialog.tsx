"use client";

import * as React from "react";

import {
  ASK_ANSWER_MAX,
  ASK_RATINGS,
  ASK_RATING_LABELS,
  ASK_TAG_LABELS,
  askAudienceLine,
  askCountLine,
  askShareLinks,
  askShareText,
  myAskReplyLine,
  type MyAskReply,
  type PublicAsk,
} from "@openproduct/contracts";

import { FOCUS, LABEL, TEXTAREA } from "../../ui/design";
import { CheckIcon, ClockIcon, GiftIcon, LockIcon, PeopleIcon, SendIcon } from "../../ui/icons";
import { Modal } from "../../ui/modal";
import { useSignedIn } from "../../ui/use-overlay";

import { sendAskReply } from "./ask-act";
import { useAskNaming } from "./ask-mine";
import { AskDisc } from "./ask-bits";
import { askCredited, askShareable, askSignInPath, askTrack, readAskDraft, type AskStep } from "./ask-reply-view";
import { askDraftKey } from "./asks-view";

const BTN = `inline-flex h-[40px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border-0 px-[18px] text-[14px] font-semibold no-underline transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-60 max-sm:h-[44px] ${FOCUS}`;
const BTN_INK = `${BTN} bg-primary text-primary-foreground`;
const BTN_QUIET = `${BTN} bg-foreground/[0.06] text-foreground`;
const BOX = "flex min-w-0 flex-1 basis-[220px] items-start gap-2.5 rounded-[14px] bg-well px-3.5 py-3";
const BOX_LABEL = "text-[12px] font-semibold text-muted-foreground";
const NOTE = "inline-flex items-center gap-1.5 text-[13px] text-muted-foreground";

function errorOf(fields: Record<string, string[]>, name: string): string | null {
  return fields[name]?.[0] ?? null;
}

/** The three steps, as icons with a word each; the sentence is the title. */
function Track({ steps }: { steps: readonly AskStep[] }) {
  return (
    <ol data-ask-track aria-label="Where your reply is" className="m-0 flex list-none items-start p-0">
      {steps.map((step, index) => {
        const on = step.state === "done" || step.state === "now";
        return (
          <li key={step.key} title={step.hint} data-step={step.key} data-state={step.state} className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
            <span className="flex w-full items-center">
              <span aria-hidden="true" className={`h-[2px] flex-1 ${index === 0 ? "bg-transparent" : on ? "bg-foreground" : "bg-border"}`} />
              <span
                aria-hidden="true"
                className={`grid h-[32px] w-[32px] shrink-0 place-items-center rounded-full ${
                  step.state === "done"
                    ? "bg-primary text-primary-foreground"
                    : step.state === "now"
                      ? "bg-card text-foreground ring-2 ring-inset ring-foreground"
                      : "bg-foreground/[0.06] text-muted-foreground"
                }`}
              >
                {step.state === "done" ? (
                  <CheckIcon className="h-4 w-4" />
                ) : step.key === "sent" ? (
                  <SendIcon className="h-4 w-4" />
                ) : step.key === "review" ? (
                  <PeopleIcon className="h-4 w-4" />
                ) : (
                  <GiftIcon className="h-4 w-4" />
                )}
              </span>
              <span
                aria-hidden="true"
                className={`h-[2px] flex-1 ${index === steps.length - 1 ? "bg-transparent" : steps[index + 1]!.state === "done" || steps[index + 1]!.state === "now" ? "bg-foreground" : "bg-border"}`}
              />
            </span>
            <span className={`text-[13px] font-semibold ${step.state === "off" ? "text-muted-foreground line-through" : on ? "text-foreground" : "text-muted-foreground"}`}>
              {step.label}
            </span>
            <span className="sr-only">{step.hint}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The post a helper can share: already written, theirs to edit, and it says
 * THAT they helped — never what they wrote (the reply is the crew's alone).
 * "Credited contributor" is only ever the text once the crew accepted and
 * the helper agreed to be named (`askShareText`).
 */
function Share({ slug, tagline, productUrl, ask, mine }: { slug: string; tagline: string | null; productUrl: string | null; ask: PublicAsk; mine: MyAskReply }) {
  const url = productUrl ?? (typeof window === "undefined" ? `/${slug}` : `${window.location.origin}/${slug}`);
  const credited = askCredited(mine);
  const written = React.useMemo(
    () => askShareText({ slug, tagline, tag: ask.tag, url, credited: credited ? { creditLine: ask.title } : null }),
    [slug, tagline, ask.tag, ask.title, url, credited],
  );
  const [text, setText] = React.useState(written);
  const [copied, setCopied] = React.useState(false);
  // The claim changed (the crew accepted and the helper agreed): the text
  // follows, since the words before it said less than is now true.
  React.useEffect(() => setText(written), [written]);
  const links = askShareLinks(text);
  const fieldId = React.useId();

  return (
    <section data-ask-share className="flex flex-col gap-2.5 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={fieldId} className="text-[15px] font-semibold text-foreground">
          {credited ? "Share your credit" : "Share that you helped"}
        </label>
        <span className={NOTE}>
          <LockIcon className="h-[14px] w-[14px] shrink-0" />
          Your reply stays private
        </span>
      </div>
      <textarea
        id={fieldId}
        value={text}
        rows={7}
        onChange={(event) => setText(event.target.value)}
        className={`${TEXTAREA} text-[14px]`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <a href={links.linkedin} target="_blank" rel="noreferrer noopener" data-share="linkedin" className={BTN_INK}>
          Post on LinkedIn
        </a>
        <a href={links.x} target="_blank" rel="noreferrer noopener" data-share="x" className={BTN_QUIET}>
          Post on X
        </a>
        <button
          type="button"
          data-share="copy"
          onClick={() => {
            void navigator.clipboard?.writeText(text).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            });
          }}
          className={BTN_QUIET}
        >
          {copied ? "Copied" : "Copy post"}
        </button>
      </div>
    </section>
  );
}

/**
 * An ask's pop-up (openproduct-asks AK-1): everything the row left out, with
 * room. For a visitor who has not replied — what to do, what the crew gets,
 * what they get, and the reply form. For one who has — where the reply is
 * (three steps), the question only they can answer when the crew accepted,
 * and the post they can share.
 *
 * THE REPLY IS PRIVATE TO THE CREW, and the pop-up says so beside the form
 * and beside the share. Nothing typed here is on a public page.
 *
 * A SIGNED-OUT VISITOR CAN READ ALL OF IT and write their reply; sending
 * asks them to sign in, and the words are kept in this tab for when they
 * come back (`asks-view.ts`).
 *
 * ITS OWN FILE, FETCHED WHEN A ROW'S BUTTON IS FIRST PRESSED.
 */
export function AskDialog({
  slug,
  tagline,
  productUrl,
  ask,
  mine,
  justSent,
  onReply,
  onClose,
}: {
  slug: string;
  tagline: string | null;
  productUrl: string | null;
  ask: PublicAsk;
  mine: MyAskReply | null;
  justSent: boolean;
  onReply: (reply: MyAskReply, fresh: boolean) => void;
  onClose: () => void;
}) {
  const titleId = React.useId();
  const signedIn = useSignedIn();
  const naming = useAskNaming(mine, onReply);
  const [answer1, setAnswer1] = React.useState("");
  const [answer2, setAnswer2] = React.useState("");
  const [rating, setRating] = React.useState<string | null>(null);
  const [fields, setFields] = React.useState<Record<string, string[]>>({});
  const [failed, setFailed] = React.useState<string | null>(null);
  const [signIn, setSignIn] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // The words kept from before sign-in, once, when the pop-up opens.
  React.useEffect(() => {
    try {
      const draft = readAskDraft(window.sessionStorage.getItem(askDraftKey(ask.id)));
      if (!draft) return;
      setAnswer1(draft.answer1);
      setAnswer2(draft.answer2);
      setRating(draft.rating);
    } catch {
      // No storage: an empty form.
    }
  }, [ask.id]);

  const keep = () => {
    try {
      window.sessionStorage.setItem(askDraftKey(ask.id), JSON.stringify({ answer1, answer2, rating }));
    } catch {
      // Nothing to keep them in; sign-in still works.
    }
  };

  const ready = answer1.trim().length > 0 && answer1.length <= ASK_ANSWER_MAX && answer2.length <= ASK_ANSWER_MAX;

  const send = () => {
    if (!ready || busy) return;
    if (signedIn === false) {
      keep();
      window.location.assign(askSignInPath(slug, ask.id));
      return;
    }
    setBusy(true);
    setFailed(null);
    setFields({});
    void (async () => {
      const result = await sendAskReply({ askId: ask.id, answer1, answer2, rating });
      setBusy(false);
      if (result.ok) {
        try {
          window.sessionStorage.removeItem(askDraftKey(ask.id));
        } catch {
          // Nothing was kept.
        }
        onReply(result.reply, true);
        return;
      }
      if (result.signedOut) {
        keep();
        setSignIn(true);
        return;
      }
      setFields(result.fields);
      setFailed(Object.keys(result.fields).length > 0 ? null : result.message);
    })();
  };

  const count = askCountLine(ask);
  const head = (
    <>
      <AskDisc ask={ask} size={48} />
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="text-[12px] font-semibold text-muted-foreground">Ask · {ASK_TAG_LABELS[ask.tag]}</span>
        <h2 id={titleId} className="m-0 break-words text-[20px] font-semibold leading-[1.25] tracking-[-0.01em] text-foreground">
          {ask.title}
        </h2>
        <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-muted-foreground">
          {ask.timeLabel ? (
            <span className="inline-flex items-center gap-1.5">
              <ClockIcon className="h-[15px] w-[15px] shrink-0" />
              {ask.timeLabel}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <PeopleIcon className="h-[15px] w-[15px] shrink-0" />
            {askAudienceLine(ask.audience)}
          </span>
          {count ? (
            <span className="inline-flex items-center gap-1.5">
              <SendIcon className="h-[15px] w-[15px] shrink-0" />
              {count}
            </span>
          ) : null}
        </span>
      </div>
    </>
  );

  const brief = (
    <>
      {ask.description ? <p className="m-0 max-w-[68ch] text-[15px] leading-[1.55] text-copy">{ask.description}</p> : null}
      {ask.crewGets || ask.helperGets ? (
        <div className="flex flex-wrap gap-2.5">
          {ask.crewGets ? (
            <div className={BOX}>
              <SendIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="grid min-w-0 gap-0.5">
                <span className={BOX_LABEL}>The crew gets</span>
                <span className="break-words text-[15px] text-foreground">{ask.crewGets}</span>
              </span>
            </div>
          ) : null}
          {ask.helperGets ? (
            <div className={BOX}>
              <GiftIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="grid min-w-0 gap-0.5">
                <span className={BOX_LABEL}>You get</span>
                <span className="break-words text-[15px] text-foreground">{ask.helperGets}</span>
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );

  if (mine) {
    const waiting = mine.status === "accepted" && mine.named === null;
    return (
      <Modal titleId={titleId} onClose={onClose} head={head} name="ask-status">
        <div data-ask-thanks className="flex flex-col items-center gap-1.5 text-center">
          {justSent ? (
            <>
              <span aria-hidden="true" className="grid h-[44px] w-[44px] place-items-center rounded-full bg-primary text-primary-foreground">
                <CheckIcon className="h-5 w-5" />
              </span>
              <p className="m-0 text-[20px] font-semibold tracking-[-0.01em] text-foreground">Thank you</p>
            </>
          ) : null}
          <p role="status" className="m-0 max-w-[52ch] text-[15px] leading-[1.5] text-copy">
            {myAskReplyLine(mine)}
          </p>
        </div>
        <Track steps={askTrack(mine)} />
        {waiting ? (
          <div data-ask-consent className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" data-autofocus disabled={naming.busy} onClick={() => naming.name(true)} className={BTN_INK}>
              Show my name
            </button>
            <button type="button" disabled={naming.busy} onClick={() => naming.name(false)} className={BTN_QUIET}>
              Keep it private
            </button>
            {naming.failed ? (
              <span role="alert" className="basis-full text-center text-[13px] text-destructive">
                {naming.failed}
              </span>
            ) : null}
          </div>
        ) : null}
        {askShareable(mine) ? <Share slug={slug} tagline={tagline} productUrl={productUrl} ask={ask} mine={mine} /> : null}
      </Modal>
    );
  }

  const a1 = errorOf(fields, "answer1");
  const a2 = errorOf(fields, "answer2");
  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      head={head}
      name="ask-reply"
      foot={
        <>
          <span className={`${NOTE} mr-auto`}>
            <LockIcon className="h-[14px] w-[14px] shrink-0" />
            Only the crew reads this
          </span>
          {signIn ? (
            <a href={askSignInPath(slug, ask.id)} data-ask-signin className={BTN_INK}>
              Sign in to send
            </a>
          ) : (
            <button type="button" data-ask-send disabled={!ready || busy} onClick={send} className={BTN_INK}>
              {signedIn === false ? "Sign in to send" : ask.audience === "one" ? "Offer to do this" : "Send to the crew"}
            </button>
          )}
        </>
      }
    >
      {brief}
      <form
        data-ask-form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        className="flex flex-col gap-4 border-t border-line pt-4"
      >
        <div>
          <label htmlFor={`${titleId}-a1`} className={LABEL}>
            {ask.prompt1}
          </label>
          <textarea
            id={`${titleId}-a1`}
            data-autofocus
            required
            rows={4}
            maxLength={ASK_ANSWER_MAX}
            value={answer1}
            aria-invalid={a1 ? true : undefined}
            aria-describedby={a1 ? `${titleId}-a1e` : undefined}
            onChange={(event) => setAnswer1(event.target.value)}
            className={TEXTAREA}
          />
          {a1 ? (
            <p id={`${titleId}-a1e`} role="alert" className="m-0 mt-1.5 text-[13px] text-destructive">
              {a1}
            </p>
          ) : null}
        </div>
        {ask.prompt2 ? (
          <div>
            <label htmlFor={`${titleId}-a2`} className={LABEL}>
              {ask.prompt2} <span className="font-normal text-muted-foreground">· optional</span>
            </label>
            <textarea
              id={`${titleId}-a2`}
              rows={3}
              maxLength={ASK_ANSWER_MAX}
              value={answer2}
              aria-invalid={a2 ? true : undefined}
              aria-describedby={a2 ? `${titleId}-a2e` : undefined}
              onChange={(event) => setAnswer2(event.target.value)}
              className={TEXTAREA}
            />
            {a2 ? (
              <p id={`${titleId}-a2e`} role="alert" className="m-0 mt-1.5 text-[13px] text-destructive">
                {a2}
              </p>
            ) : null}
          </div>
        ) : null}
        {ask.asksRating ? (
          <div role="group" aria-labelledby={`${titleId}-r`} className="flex flex-wrap items-center gap-2.5">
            <span id={`${titleId}-r`} className="text-[13px] font-medium text-copy">
              Would you use it?
            </span>
            <span className="flex gap-1.5">
              {ASK_RATINGS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={rating === value}
                  onClick={() => setRating(rating === value ? null : value)}
                  className={`inline-flex h-[36px] cursor-pointer items-center rounded-full border-0 px-3.5 text-[13px] font-semibold max-sm:h-[44px] ${
                    rating === value ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] text-copy hover:bg-foreground/[0.1]"
                  } ${FOCUS}`}
                >
                  {ASK_RATING_LABELS[value]}
                </button>
              ))}
            </span>
          </div>
        ) : null}
        {failed ? (
          <p role="alert" className="m-0 text-[13px] text-destructive">
            {failed}
          </p>
        ) : null}
        {signIn ? (
          <p role="status" className="m-0 text-[13px] text-copy">
            Sign in to send this. What you wrote is kept in this tab.
          </p>
        ) : signedIn === false ? (
          <p className="m-0 text-[13px] text-muted-foreground">You will be asked to sign in before it is sent. What you write is kept.</p>
        ) : null}
      </form>
    </Modal>
  );
}
