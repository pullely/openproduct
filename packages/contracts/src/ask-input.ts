// Reading what a caller sent about an ask (openproduct-asks AK-1).
//
// ONE READER EACH for an ask and for a reply, run by core on every write:
// the website and an agent send the same words and get the same refusals.
// Beside `asks.ts` rather than in it because it needs the templates, and a
// page that only draws asks should not carry them (`ask-templates.ts`).
//
// PURE, and no JSX.

import {
  ASK_ANSWER_MAX,
  ASK_AUDIENCES,
  ASK_DEFAULT_HELPER_GETS,
  ASK_DESCRIPTION_MAX,
  ASK_LINE_MAX,
  ASK_PROMPT_MAX,
  ASK_RATINGS,
  ASK_SLOTS_DEFAULT,
  ASK_SLOTS_MAX,
  ASK_TAGS,
  ASK_TITLE_MAX,
  isAskTag,
  type AskAudience,
  type AskRating,
  type AskTag,
} from "./asks.js";
import { askTemplateOf, defaultAskPrompts } from "./ask-templates.js";
import { pollChoiceOf, readPollChoices } from "./polls.js";

export type AskRead<T> = { ok: true; value: T } | { ok: false; fields: Record<string, string[]> };

export interface AskInput {
  title: string;
  tag: AskTag;
  timeLabel: string | null;
  description: string | null;
  crewGets: string | null;
  helperGets: string | null;
  audience: AskAudience;
  slots: number;
  prompt1: string;
  prompt2: string | null;
  asksRating: boolean;
  creditLine: string;
  /** RD-1 — a poll's choices; null for an ask answered in words, undefined
   *  when the caller said nothing about choices and an edit keeps them. */
  pollChoices: string[] | null | undefined;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function optionalLine(
  body: Record<string, unknown>,
  key: string,
  max: number,
  fields: Record<string, string[]>,
): string | null {
  const value = text(body[key]);
  if (value.length > max) fields[key] = [`At most ${max} characters`];
  return value === "" ? null : value;
}

/**
 * An ask as a maker wrote it. `template` names the questions a helper is
 * asked where the maker sent none of their own; a field the maker did send
 * always wins.
 */
export function readAskInput(body: Record<string, unknown>): AskRead<AskInput> {
  const fields: Record<string, string[]> = {};
  const template = askTemplateOf(body.template);

  const title = text(body.title);
  if (title === "" || title.length > ASK_TITLE_MAX) fields.title = [`1–${ASK_TITLE_MAX} characters`];
  if (!isAskTag(body.tag)) fields.tag = [`One of ${ASK_TAGS.join(", ")}`];
  const audience: AskAudience = body.audience === "one" ? "one" : "anyone";
  if (body.audience !== undefined && body.audience !== "one" && body.audience !== "anyone") {
    fields.audience = [`One of ${ASK_AUDIENCES.join(", ")}`];
  }

  let slots = audience === "one" ? 1 : ASK_SLOTS_DEFAULT;
  if (audience === "anyone" && body.slots !== undefined) {
    const sent = typeof body.slots === "number" ? Math.trunc(body.slots) : Number.NaN;
    if (!Number.isFinite(sent) || sent < 1 || sent > ASK_SLOTS_MAX) fields.slots = [`1–${ASK_SLOTS_MAX}`];
    else slots = sent;
  }

  const description = optionalLine(body, "description", ASK_DESCRIPTION_MAX, fields);
  const timeLabel = optionalLine(body, "timeLabel", ASK_LINE_MAX, fields);
  const crewGets = optionalLine(body, "crewGets", ASK_LINE_MAX, fields);
  const helperGets = optionalLine(body, "helperGets", ASK_LINE_MAX, fields) ?? ASK_DEFAULT_HELPER_GETS;

  // The questions: the maker's own, else the template's when it fits who may
  // answer, else the defaults for that audience.
  const fallback = template && template.audience === audience ? template : defaultAskPrompts(audience);
  const prompt1 = text(body.prompt1) || fallback.prompt1;
  const prompt2Sent = body.prompt2 === null ? "" : text(body.prompt2);
  const prompt2 = body.prompt2 === null ? null : prompt2Sent || fallback.prompt2;
  if (prompt1.length > ASK_PROMPT_MAX) fields.prompt1 = [`At most ${ASK_PROMPT_MAX} characters`];
  if (prompt2 !== null && prompt2.length > ASK_PROMPT_MAX) fields.prompt2 = [`At most ${ASK_PROMPT_MAX} characters`];

  const asksRating =
    typeof body.asksRating === "boolean" ? body.asksRating : audience === "anyone" && (template?.asksRating ?? false);

  // What the Helped line says about somebody who did it. The maker's own
  // words, else the ask's title.
  const creditLine = text(body.creditLine) || title;
  if (creditLine.length > ASK_LINE_MAX) fields.creditLine = [`At most ${ASK_LINE_MAX} characters`];

  const choices = readPollChoices(body.pollChoices);
  if (!choices.ok) fields.pollChoices = [choices.message];

  if (Object.keys(fields).length > 0) return { ok: false, fields };
  return {
    ok: true,
    value: {
      title,
      tag: body.tag as AskTag,
      timeLabel,
      description,
      crewGets,
      helperGets,
      audience,
      slots,
      prompt1,
      prompt2,
      asksRating,
      creditLine,
      pollChoices: body.pollChoices === undefined || !choices.ok ? undefined : choices.choices,
    },
  };
}

export interface AskReplyInput {
  answer1: string;
  answer2: string | null;
  rating: AskRating | null;
  /** RD-1 — which choice, on a poll; null on every other ask. */
  choice: number | null;
}

/**
 * A helper's reply. The first answer is required; the rating only where asked.
 *
 * ON A POLL THE VOTE IS THE ANSWER: `choice` names it by number, or `answer1`
 * by the choice's own words, which is what an agent that read the ask sends.
 * `answer1` is stored as those words either way, so the crew's list of
 * replies reads the same for a poll as for any ask, and the reason (`answer2`)
 * stays optional.
 */
export function readAskReplyInput(
  body: Record<string, unknown>,
  ask: { asksRating: boolean; pollChoices?: readonly string[] | null },
): AskRead<AskReplyInput> {
  const fields: Record<string, string[]> = {};
  const poll = ask.pollChoices ?? null;
  const choice = poll === null ? null : pollChoiceOf(body.choice ?? body.answer1, poll);
  if (poll !== null && choice === null) fields.choice = [`One of: ${poll.join("; ")}`];
  const answer1 = poll !== null ? (choice === null ? "" : poll[choice]!) : text(body.answer1);
  if (poll !== null) {
    // The choice's own refusal is the one sentence a voter needs.
  } else if (answer1 === "" || answer1.length > ASK_ANSWER_MAX) fields.answer1 = [`1–${ASK_ANSWER_MAX} characters`];
  const answer2 = text(body.answer2);
  if (answer2.length > ASK_ANSWER_MAX) fields.answer2 = [`At most ${ASK_ANSWER_MAX} characters`];
  let rating: AskRating | null = null;
  if (ask.asksRating && body.rating !== undefined && body.rating !== null && body.rating !== "") {
    if ((ASK_RATINGS as readonly string[]).includes(String(body.rating))) rating = body.rating as AskRating;
    else fields.rating = [`One of ${ASK_RATINGS.join(", ")}`];
  }
  if (Object.keys(fields).length > 0) return { ok: false, fields };
  return { ok: true, value: { answer1, answer2: answer2 === "" ? null : answer2, rating, choice } };
}
