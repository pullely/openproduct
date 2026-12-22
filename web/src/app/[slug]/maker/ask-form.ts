// The ask form's rules, as plain functions (openproduct-asks AK-1).
//
// AN ASK IS ONE-OFF HELP: somebody does it and they are done; nobody joins
// the crew. The form starts from a template — what makers usually ask for —
// so opening one is two clicks and an edit. What an ask must be is the
// contract's `readAskInput`, which core runs; this file only decides what the
// form shows and when Save is worth pressing.
//
// PURE, AND NO JSX: the web test lane is module-level.

import {
  ASK_DEFAULT_HELPER_GETS,
  ASK_DESCRIPTION_MAX,
  ASK_LINE_MAX,
  ASK_PROMPT_MAX,
  ASK_SLOTS_DEFAULT,
  ASK_SLOTS_MAX,
  ASK_TITLE_MAX,
  POLL_CHOICES_MAX,
  POLL_CHOICES_MIN,
  isAskTag,
  readPollChoices,
  type AskAudience,
  type AskTag,
  type AskTemplate,
  type CrewAsk,
} from "@openproduct/contracts";

/** The form's target for "Add an ask". Never an ask's id (`ask_…`). */
export const NEW_ASK = "new";

export interface AskValues {
  /** The template the form started from; names the questions' defaults. */
  template: string | null;
  title: string;
  tag: AskTag | "";
  timeLabel: string;
  description: string;
  crewGets: string;
  helperGets: string;
  audience: AskAudience;
  slots: string;
  prompt1: string;
  prompt2: string;
  asksRating: boolean;
  /** RD-1 — the choices, one to a line; null is an ask that is not a poll. */
  pollChoices: string | null;
}

export const EMPTY_ASK: AskValues = {
  template: null,
  title: "",
  tag: "",
  timeLabel: "",
  description: "",
  crewGets: "",
  helperGets: ASK_DEFAULT_HELPER_GETS,
  audience: "anyone",
  slots: String(ASK_SLOTS_DEFAULT),
  prompt1: "",
  prompt2: "",
  asksRating: false,
  pollChoices: null,
};

/** An ask's words as its form starts with them. */
export function askValuesOf(ask: CrewAsk | null): AskValues {
  if (!ask) return EMPTY_ASK;
  return {
    template: null,
    title: ask.title,
    tag: ask.tag,
    timeLabel: ask.timeLabel ?? "",
    description: ask.description ?? "",
    crewGets: ask.crewGets ?? "",
    helperGets: ask.helperGets ?? "",
    audience: ask.audience,
    slots: String(ask.audience === "one" ? ASK_SLOTS_DEFAULT : ask.slots),
    prompt1: ask.prompt1,
    prompt2: ask.prompt2 ?? "",
    asksRating: ask.asksRating,
    pollChoices: ask.poll ? ask.poll.choices.join("\n") : null,
  };
}

/**
 * A template laid over the form. It writes the fields a template is about
 * and keeps what the maker gets to say once — what the helper gets back and
 * how many may answer.
 */
export function applyAskTemplate(values: AskValues, template: AskTemplate): AskValues {
  return {
    ...values,
    template: template.id,
    title: template.title,
    tag: template.tag,
    timeLabel: template.timeLabel,
    description: template.description,
    crewGets: template.crewGets,
    audience: template.audience,
    prompt1: template.prompt1,
    prompt2: template.prompt2,
    asksRating: template.asksRating,
    pollChoices: null,
  };
}

/** How many may answer, as a number — or null for what is not one. */
export function askSlotsOf(values: Pick<AskValues, "slots">): number | null {
  const slots = Number(values.slots.trim());
  return /^\d+$/.test(values.slots.trim()) && slots >= 1 && slots <= ASK_SLOTS_MAX ? slots : null;
}

/** The limits the form counts against: the contract's, the ones core refuses by. */
export const ASK_FIELD_MAX = {
  title: ASK_TITLE_MAX,
  timeLabel: ASK_LINE_MAX,
  description: ASK_DESCRIPTION_MAX,
  crewGets: ASK_LINE_MAX,
  helperGets: ASK_LINE_MAX,
  prompt1: ASK_PROMPT_MAX,
  prompt2: ASK_PROMPT_MAX,
} as const;

/** Whether Save is available: a title, a tag, every field inside its limit,
 *  and a real number of people when anybody may answer. */
export function canSaveAsk(values: AskValues): boolean {
  if (values.title.trim().length === 0 || !isAskTag(values.tag)) return false;
  for (const [name, max] of Object.entries(ASK_FIELD_MAX)) {
    if (values[name as keyof typeof ASK_FIELD_MAX].length > max) return false;
  }
  if (values.pollChoices !== null) return pollChoicesProblem(values.pollChoices) === null;
  return values.audience === "one" || askSlotsOf(values) !== null;
}

/** What is wrong with a poll's choices, in the contract's words, or null. */
export function pollChoicesProblem(text: string): string | null {
  const read = readPollChoices(text.split("\n"));
  if (!read.ok) return read.message;
  return read.choices === null ? `${POLL_CHOICES_MIN} to ${POLL_CHOICES_MAX} choices` : null;
}

/**
 * What the form sends to `POST /{slug}/manage/asks`. `slots` only where
 * anybody may answer (one person is one); the questions only where the
 * maker wrote them, so an empty one falls back to the template's.
 */
export function askRequestOf(values: AskValues): Record<string, unknown> {
  const poll = values.pollChoices !== null;
  const body: Record<string, unknown> = {
    title: values.title.trim(),
    tag: values.tag,
    timeLabel: values.timeLabel.trim(),
    description: values.description.trim(),
    crewGets: values.crewGets.trim(),
    helperGets: values.helperGets.trim(),
    // Everybody may vote in a poll, and the vote is its rating.
    audience: poll ? "anyone" : values.audience,
    asksRating: !poll && values.audience === "anyone" && values.asksRating,
    pollChoices: poll ? values.pollChoices!.split("\n").map((choice) => choice.trim()).filter(Boolean) : null,
  };
  if (values.template) body.template = values.template;
  if (!poll && values.audience === "anyone") body.slots = askSlotsOf(values) ?? ASK_SLOTS_DEFAULT;
  if (values.prompt1.trim()) body.prompt1 = values.prompt1.trim();
  if (values.prompt2.trim()) body.prompt2 = values.prompt2.trim();
  return body;
}
