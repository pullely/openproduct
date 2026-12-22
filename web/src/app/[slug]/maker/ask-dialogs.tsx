"use client";

import * as React from "react";

import {
  ASK_RATING_LABELS,
  ASK_SLOTS_MAX,
  ASK_TAGS,
  ASK_TAG_COVERS,
  ASK_TAG_LABELS,
  ASK_TEMPLATES,
  crewAskReplyLine,
  pollPercentages,
  type AskDecision,
  type CrewAsk,
  type CrewAskRepliesAnswer,
  type CrewAskReply,
} from "@openproduct/contracts";

import { AskDisc } from "../asks/ask-bits";
import { ASK_TAG_FILL } from "../asks/asks-view";
import { PersonName } from "../../ui/bits";
import { FIELD, FOCUS, LABEL, TEXTAREA } from "../../ui/design";
import { GiftIcon, LockIcon, PenIcon, SendIcon } from "../../ui/icons";
import { Modal } from "../../ui/modal";

import { crewRead, crewWrite, fieldError } from "./act";
import { ASK_FIELD_MAX, applyAskTemplate, askRequestOf, askValuesOf, canSaveAsk, pollChoicesProblem, type AskValues } from "./ask-form";
import { useMaker } from "./use-maker";

const BTN = `inline-flex h-[40px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border-0 px-[18px] text-[14px] font-semibold transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-60 max-sm:h-[44px] ${FOCUS}`;
const BTN_INK = `${BTN} bg-primary text-primary-foreground`;
const BTN_QUIET = `${BTN} bg-foreground/[0.06] text-foreground`;
const CHIP = `inline-flex h-[36px] cursor-pointer items-center gap-1.5 rounded-full border-0 px-3.5 text-[13px] font-semibold max-sm:h-[44px] ${FOCUS}`;
const CHIP_ON = "bg-primary text-primary-foreground";
const CHIP_OFF = "bg-foreground/[0.06] text-copy hover:bg-foreground/[0.1]";
const NOTE = "inline-flex items-center gap-1.5 text-[13px] text-muted-foreground";

function Problem({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="m-0 mt-1.5 text-[13px] text-destructive">
      {message}
    </p>
  );
}

/**
 * Add an ask, or edit one (openproduct-asks AK-1) — a pop-up, with room.
 *
 * STARTS FROM A TEMPLATE: the row of chips at the top is what makers usually
 * ask for, and pressing one fills the form, questions included. The maker
 * edits the words; what an ask must be is core's to say (`readAskInput`),
 * and a refusal comes back under its field.
 *
 * A new ask also goes out as a post: core publishes a Help wanted post from
 * it, linked to the ask (AK-2) — or, when the ask's words cannot fill the
 * post, writes it as a draft the studio offers to finish. The footer says so.
 */
export function AskFormDialog({
  slug,
  ask,
  onClose,
  onSaved,
}: {
  slug: string;
  ask: CrewAsk | null;
  onClose: () => void;
  onSaved: (created: boolean, post: { id: string; published: boolean } | null) => void;
}) {
  const { managing } = useMaker(slug);
  const titleId = React.useId();
  const [values, setValues] = React.useState<AskValues>(() => askValuesOf(ask));
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [failed, setFailed] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const set = <K extends keyof AskValues>(name: K, value: AskValues[K]) => {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: [] }));
  };

  const save = () => {
    if (busy || !canSaveAsk(values)) return;
    setBusy(true);
    setFailed(null);
    void (async () => {
      const result = await crewWrite<{ ask: CrewAsk; postId?: string | null; postPublished?: boolean }>(slug, "asks", {
        intent: ask ? "update" : "create",
        ...(ask ? { ask: ask.id } : {}),
        ...askRequestOf(values),
      });
      setBusy(false);
      if (!result.ok) {
        setErrors(result.fields);
        setFailed(Object.values(result.fields).some((list) => list.length > 0) ? null : result.message);
        return;
      }
      const postId = result.data.postId ?? null;
      onSaved(ask === null, postId ? { id: postId, published: result.data.postPublished === true } : null);
    })();
  };

  const line = (name: "title" | "timeLabel" | "crewGets" | "helperGets" | "prompt1" | "prompt2", label: string, placeholder: string, required = false) => {
    const id = `${titleId}-${name}`;
    const problem = fieldError(errors, name);
    return (
      <div className="min-w-0">
        <label htmlFor={id} className={LABEL}>
          {label}
        </label>
        <input
          id={id}
          type="text"
          required={required}
          maxLength={ASK_FIELD_MAX[name]}
          value={values[name]}
          placeholder={placeholder}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-e` : undefined}
          onChange={(event) => set(name, event.target.value)}
          {...(name === "title" ? { "data-autofocus": true } : {})}
          className={FIELD}
        />
        <Problem id={`${id}-e`} message={problem} />
      </div>
    );
  };

  const votes = ask?.poll?.votes ?? 0;

  // The crew's, on Manage only, like the rest of this folder.
  if (!managing) return null;
  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      name="ask-form"
      head={
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={titleId} className="m-0 text-[20px] font-semibold tracking-[-0.01em] text-foreground">
            {ask ? "Edit ask" : "Add an ask"}
          </h2>
          <span className="text-[13px] text-muted-foreground">One-off help. Whoever does it is done; nobody joins the crew.</span>
        </div>
      }
      foot={
        <>
          {ask ? null : (
            <span className={`${NOTE} mr-auto`}>
              <PenIcon className="h-[14px] w-[14px] shrink-0" />
              Also posted to the feed as Help wanted
            </span>
          )}
          {failed ? (
            <span role="alert" className="mr-auto text-[13px] leading-[1.4] text-destructive">
              {failed}
            </span>
          ) : null}
          <button type="button" onClick={onClose} className={BTN_QUIET}>
            Cancel
          </button>
          <button type="button" data-save-ask disabled={busy || !canSaveAsk(values)} onClick={save} className={BTN_INK}>
            {ask ? "Save" : "Add ask"}
          </button>
        </>
      }
    >
      {ask ? null : (
        <div role="group" aria-label="Start from a template" className="flex flex-wrap gap-1.5">
          {ASK_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              data-ask-template={template.id}
              aria-pressed={values.template === template.id}
              onClick={() => setValues((current) => applyAskTemplate(current, template))}
              className={`${CHIP} ${values.template === template.id ? CHIP_ON : CHIP_OFF}`}
            >
              {template.label}
            </button>
          ))}
        </div>
      )}

      {line("title", "What do you need?", "Try it and tell us where you got stuck", true)}

      <div role="group" aria-labelledby={`${titleId}-tag`}>
        <span id={`${titleId}-tag`} className={LABEL}>
          Tag
        </span>
        <span className="flex flex-wrap gap-1.5">
          {ASK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-pressed={values.tag === tag}
              title={ASK_TAG_COVERS[tag]}
              onClick={() => set("tag", tag)}
              className={`${CHIP} ${values.tag === tag ? CHIP_ON : CHIP_OFF}`}
            >
              <span aria-hidden="true" className={`h-[8px] w-[8px] rounded-full ${ASK_TAG_FILL[tag]}`} />
              {ASK_TAG_LABELS[tag]}
            </button>
          ))}
        </span>
        <Problem id={`${titleId}-tag-e`} message={fieldError(errors, "tag")} />
      </div>

      <div>
        <label htmlFor={`${titleId}-description`} className={LABEL}>
          What should they do?
        </label>
        <textarea
          id={`${titleId}-description`}
          rows={3}
          maxLength={ASK_FIELD_MAX.description}
          value={values.description}
          placeholder="Use the product for one real task, start to finish…"
          onChange={(event) => set("description", event.target.value)}
          className={TEXTAREA}
        />
        <Problem id={`${titleId}-description-e`} message={fieldError(errors, "description")} />
      </div>

      <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-1">
        {line("timeLabel", "Time", "About 20 min")}
        {line("crewGets", "You get back", "Notes on each step")}
        {line("helperGets", "They get", "Credit on this page")}
      </div>

      <div>
        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-[14px] text-foreground">
          <input
            type="checkbox"
            data-ask-poll
            checked={values.pollChoices !== null}
            disabled={votes > 0}
            onChange={(event) => set("pollChoices", event.target.checked ? "" : null)}
            className="h-[18px] w-[18px]"
          />
          Make it a poll: people vote by picking one
        </label>
        {values.pollChoices !== null ? (
          <div className="mt-2">
            <label htmlFor={`${titleId}-poll`} className={LABEL}>
              Choices, one to a line
            </label>
            <textarea
              id={`${titleId}-poll`}
              rows={4}
              value={values.pollChoices}
              readOnly={votes > 0}
              placeholder={"Monthly\nYearly\nPay once"}
              aria-describedby={`${titleId}-poll-e`}
              onChange={(event) => set("pollChoices", event.target.value)}
              className={TEXTAREA}
            />
            {votes > 0 ? (
              <p id={`${titleId}-poll-e`} className="m-0 mt-1.5 text-[13px] text-muted-foreground">
                Somebody has voted, so the choices stay as they are.
              </p>
            ) : (
              <Problem
                id={`${titleId}-poll-e`}
                message={fieldError(errors, "pollChoices") ?? (values.pollChoices.trim() === "" ? null : pollChoicesProblem(values.pollChoices))}
              />
            )}
          </div>
        ) : null}
      </div>

      {values.pollChoices === null ? (
        <div role="group" aria-labelledby={`${titleId}-who`} className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <div>
            <span id={`${titleId}-who`} className={LABEL}>
              Who can answer
            </span>
            <span className="flex flex-wrap gap-1.5">
              <button type="button" aria-pressed={values.audience === "anyone"} onClick={() => set("audience", "anyone")} className={`${CHIP} ${values.audience === "anyone" ? CHIP_ON : CHIP_OFF}`}>
                Anyone
              </button>
              <button type="button" aria-pressed={values.audience === "one"} onClick={() => set("audience", "one")} className={`${CHIP} ${values.audience === "one" ? CHIP_ON : CHIP_OFF}`}>
                One person, you pick
              </button>
            </span>
          </div>
          {values.audience === "anyone" ? (
            <>
              <div className="w-[110px]">
                <label htmlFor={`${titleId}-slots`} className={LABEL}>
                  Up to
                </label>
                <input
                  id={`${titleId}-slots`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={ASK_SLOTS_MAX}
                  value={values.slots}
                  onChange={(event) => set("slots", event.target.value)}
                  aria-describedby={fieldError(errors, "slots") ? `${titleId}-slots-e` : undefined}
                  className={FIELD}
                />
              </div>
              <label className="inline-flex h-[44px] cursor-pointer items-center gap-2 text-[14px] text-copy">
                <input type="checkbox" checked={values.asksRating} onChange={(event) => set("asksRating", event.target.checked)} className="h-[18px] w-[18px]" />
                Also ask “Would you use it?”
              </label>
            </>
          ) : null}
          <Problem id={`${titleId}-slots-e`} message={fieldError(errors, "slots")} />
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 border-t border-line pt-4 max-sm:grid-cols-1">
        {line("prompt1", "First question", "What did you try?")}
        {line("prompt2", "Second question · optional", "Where did you get stuck?")}
      </div>
    </Modal>
  );
}

function when(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? "" : at.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

const DECISIONS: ReadonlyArray<{ decision: AskDecision; label: string; hint: string }> = [
  { decision: "accept", label: "Accept and offer credit", hint: "They are asked whether their name may be shown under Helped." },
  { decision: "thank", label: "Thank", hint: "They are told the crew thanked them. Nothing is shown publicly." },
  { decision: "pass", label: "Pass", hint: "Nobody is told, and nothing is shown publicly." },
];

/**
 * What people wrote back to one ask, and the crew's decision on each
 * (openproduct-asks AK-1) — a pop-up, so the words have room.
 *
 * THE CREW'S ALONE: this reads `GET /{slug}/manage/asks?ask=…`, which core
 * answers only to the crew, and a reply is in no public document.
 *
 * THREE DECISIONS, EACH FINAL. Accept offers credit — and credit takes two
 * people: the helper then says whether their name is shown, and the row says
 * which of those it is waiting on. Thank says thank you. Pass says nothing
 * to anybody. A Member reads; a Lead or a Maintainer decides (`writes`).
 */
export function AskRepliesDialog({
  slug,
  ask,
  writes,
  onClose,
  onChanged,
}: {
  slug: string;
  ask: CrewAsk;
  writes: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { managing } = useMaker(slug);
  const titleId = React.useId();
  const [replies, setReplies] = React.useState<CrewAskReply[] | null>(null);
  const [failed, setFailed] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [version, setVersion] = React.useState(0);

  React.useEffect(() => {
    if (!managing) return;
    let live = true;
    void (async () => {
      const result = await crewRead<CrewAskRepliesAnswer>(slug, "asks", fetch, `?ask=${encodeURIComponent(ask.id)}`);
      if (!live) return;
      if (result.ok) {
        setReplies([...result.data.replies]);
        setFailed(null);
      } else {
        setFailed("The replies could not be read. Try again in a moment.");
      }
    })();
    return () => {
      live = false;
    };
  }, [managing, slug, ask.id, version]);

  const decide = (reply: CrewAskReply, decision: AskDecision) => {
    if (busy) return;
    setBusy(reply.id);
    setFailed(null);
    void (async () => {
      const result = await crewWrite<{ reply: Pick<CrewAskReply, "id" | "status" | "named"> }>(slug, "asks", {
        intent: "decide",
        ask: ask.id,
        reply: reply.id,
        decision,
      });
      setBusy(null);
      if (!result.ok) {
        setFailed(result.message);
        return;
      }
      setVersion((v) => v + 1);
      onChanged();
    })();
  };

  if (!managing) return null;
  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      name="ask-replies"
      head={
        <>
          <AskDisc ask={ask} size={48} />
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-muted-foreground">Replies · {ASK_TAG_LABELS[ask.tag]}</span>
            <h2 id={titleId} className="m-0 break-words text-[20px] font-semibold leading-[1.25] tracking-[-0.01em] text-foreground">
              {ask.title}
            </h2>
            <span className={NOTE}>
              <LockIcon className="h-[14px] w-[14px] shrink-0" />
              Only the crew reads these
            </span>
          </div>
        </>
      }
    >
      {failed ? (
        <p role="alert" className="m-0 text-[13px] text-destructive">
          {failed}
        </p>
      ) : null}
      {replies === null ? (
        failed ? null : <p className="m-0 text-[13px] text-muted-foreground">Reading…</p>
      ) : replies.length === 0 ? (
        <p className="m-0 text-[14px] text-muted-foreground">Nobody has replied yet.</p>
      ) : (
        <>
          {ask.poll ? <VoteTally choices={ask.poll.choices} replies={replies} /> : null}
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {replies.map((reply) => {
              const name = reply.name?.trim() || reply.handle || "Somebody";
              const state = crewAskReplyLine(reply);
              return (
                <li key={reply.id} data-ask-reply={reply.id} data-status={reply.status} className="flex flex-col gap-3 rounded-[14px] bg-well p-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <PersonName name={name} handle={reply.handle} className="tap-h text-[14px] font-semibold text-foreground" />
                    <span className="text-[13px] text-muted-foreground">
                      {reply.rating ? `Would use it: ${ASK_RATING_LABELS[reply.rating]} · ` : ""}
                      {when(reply.at)}
                    </span>
                  </div>
                  <div className="grid gap-2.5">
                    <div>
                      <div className="text-[12px] font-semibold text-muted-foreground">{ask.prompt1}</div>
                      <p className="m-0 whitespace-pre-wrap break-words text-[14px] leading-[1.5] text-copy">{reply.answer1}</p>
                    </div>
                    {reply.answer2 ? (
                      <div>
                        <div className="text-[12px] font-semibold text-muted-foreground">{ask.prompt2 ?? "Also"}</div>
                        <p className="m-0 whitespace-pre-wrap break-words text-[14px] leading-[1.5] text-copy">{reply.answer2}</p>
                      </div>
                    ) : null}
                  </div>
                  {state ? (
                    <p className="m-0 inline-flex items-center gap-1.5 text-[13px] font-semibold text-copy">
                      {reply.status === "accepted" ? <GiftIcon className="h-[14px] w-[14px] shrink-0" /> : <SendIcon className="h-[14px] w-[14px] shrink-0" />}
                      {state}
                    </p>
                  ) : writes ? (
                    <div className="flex flex-wrap gap-1.5">
                      {DECISIONS.map(({ decision, label, hint }, index) => (
                        <button
                          key={decision}
                          type="button"
                          data-decide={decision}
                          title={hint}
                          disabled={busy !== null}
                          onClick={() => decide(reply, decision)}
                          className={index === 0 ? BTN_INK : BTN_QUIET}
                        >
                          {label}
                          <span className="sr-only">: {name}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="m-0 text-[13px] text-muted-foreground">Waiting for a Lead or a Maintainer to decide.</p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Modal>
  );
}

/** RD-1 — how a poll stands, for the crew: a vote is stored as the choice's
 *  own words (`readAskReplyInput`), so the replies are the count. */
function VoteTally({ choices, replies }: { choices: readonly string[]; replies: readonly CrewAskReply[] }) {
  const counts = choices.map((choice) => replies.filter((reply) => reply.answer1 === choice).length);
  const shares = pollPercentages(counts);
  return (
    <ul data-vote-tally aria-label="How the votes stand" className="m-0 grid list-none gap-2 p-0">
      {choices.map((choice, index) => (
        <li key={choice} className="relative flex min-h-[44px] items-center justify-between gap-3 overflow-hidden rounded-[12px] border border-border px-3.5 py-2 text-[14px]">
          <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-secondary" style={{ width: `${shares[index]}%` }} />
          <span className="relative min-w-0 [overflow-wrap:anywhere]">{choice}</span>
          <span className="relative whitespace-nowrap tabular-nums">
            {counts[index]} · {shares[index]}%
          </span>
        </li>
      ))}
    </ul>
  );
}
