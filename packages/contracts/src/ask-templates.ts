// What makers usually ask for (openproduct-asks AK-1).
//
// A MODULE OF ITS OWN, and that is a decision about bytes: the templates are
// eight sentences each, and only two readers want them — core, deciding what
// questions an ask gets, and the studio's "Add an ask" pop-up. A page that
// only marks a visitor's own reply reads `asks.ts` and never downloads these.
//
// PURE, and no JSX.

import type { AskAudience, AskTag } from "./asks.js";

export interface AskTemplate {
  readonly id: string;
  readonly label: string;
  readonly tag: AskTag;
  readonly title: string;
  readonly timeLabel: string;
  readonly description: string;
  readonly crewGets: string;
  readonly audience: AskAudience;
  readonly prompt1: string;
  readonly prompt2: string;
  readonly asksRating: boolean;
}

/**
 * What makers usually ask for, so opening an ask is two clicks and an edit
 * rather than a blank form. The prompts are the questions a helper answers;
 * a maker who edits the words keeps the questions.
 */
export const ASK_TEMPLATES: readonly AskTemplate[] = [
  {
    id: "try",
    label: "Try it and tell me",
    tag: "test",
    title: "Try it and tell us where you got stuck",
    timeLabel: "About 20 min",
    description: "Use the product for one real task, start to finish. Note each step that confused you or made you stop.",
    crewGets: "Your notes on each step",
    audience: "anyone",
    prompt1: "What did you try?",
    prompt2: "Where did you get stuck?",
    asksRating: true,
  },
  {
    id: "expert",
    label: "Expert review",
    tag: "test",
    title: "Review it as someone who knows this field",
    timeLabel: "About an hour",
    description: "Look at what we built and how we describe it. Tell us what an expert would call wrong, missing or risky.",
    crewGets: "A short list of what you would change",
    audience: "anyone",
    prompt1: "What is your background in this field?",
    prompt2: "What would you change, most important first?",
    asksRating: false,
  },
  {
    id: "would-use",
    label: "Would you use this?",
    tag: "product",
    title: "Would you use this? Five questions",
    timeLabel: "About 10 min",
    description: "Read the pitch and answer honestly about the problem and how you solve it today.",
    crewGets: "Honest answers from people with the problem",
    audience: "anyone",
    prompt1: "How do you solve this today?",
    prompt2: "What would make you switch?",
    asksRating: true,
  },
  {
    id: "epic",
    label: "Write an epic",
    tag: "product",
    title: "Write the epic for one part of the product",
    timeLabel: "About a week",
    description: "Take one part of the product, talk to a few users, then write the epic and its features in the format the repository uses.",
    crewGets: "An epic with four to six features",
    audience: "one",
    prompt1: "How would you approach it?",
    prompt2: "Something similar you have done (a link is fine)",
    asksRating: false,
  },
  {
    id: "copy",
    label: "Copy review",
    tag: "grow",
    title: "Review the landing page copy",
    timeLabel: "About 30 min",
    description: "Read the page as someone who has never seen the product. Say what is unclear and what you would cut.",
    crewGets: "A marked-up list of changes",
    audience: "anyone",
    prompt1: "What was unclear?",
    prompt2: "What would you cut or change?",
    asksRating: false,
  },
  {
    id: "seo",
    label: "SEO audit",
    tag: "grow",
    title: "Audit the site for search",
    timeLabel: "About 2 days",
    description: "Check titles, structure and what the pages rank for. List the fixes in the order you would make them.",
    crewGets: "A ranked list of fixes",
    audience: "one",
    prompt1: "How would you approach it?",
    prompt2: "Something similar you have done (a link is fine)",
    asksRating: false,
  },
  {
    id: "launch",
    label: "Launch crew",
    tag: "grow",
    title: "Help on launch day",
    timeLabel: "About 2 hours",
    description: "Be around on launch day to answer questions in the thread and report anything that breaks.",
    crewGets: "Hands on launch day",
    audience: "anyone",
    prompt1: "When are you around on the day?",
    prompt2: "Anything the crew should know?",
    asksRating: false,
  },
  {
    id: "blank",
    label: "Blank",
    tag: "build",
    title: "",
    timeLabel: "",
    description: "",
    crewGets: "",
    audience: "anyone",
    prompt1: "What did you do?",
    prompt2: "Anything the crew should know?",
    asksRating: false,
  },
];

export function askTemplateOf(id: unknown): AskTemplate | null {
  return ASK_TEMPLATES.find((template) => template.id === id) ?? null;
}

/** The prompts an ask gets when its maker wrote none: by who may answer. */
export function defaultAskPrompts(audience: AskAudience): { prompt1: string; prompt2: string } {
  return audience === "one"
    ? { prompt1: "How would you approach it?", prompt2: "Something similar you have done (a link is fine)" }
    : { prompt1: "What did you do?", prompt2: "Anything the crew should know?" };
}
