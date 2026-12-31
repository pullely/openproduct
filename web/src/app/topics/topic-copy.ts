/**
 * What the topic pages say about themselves, to a reader and to a result page
 * (SEO pass, 2026-12-31).
 *
 * The vocabulary's own description (`contracts/facets.ts`) explains how a
 * category is picked, and is the same sentence for every topic. That belongs
 * on `/docs`; a person searching for "dev tools built in public" needs to be
 * told what this page lists.
 *
 * COUNTS NOTHING AND PROMISES NOTHING THAT MOVES: products and their asks
 * change every day, so the words hold for a topic with one product and for
 * one with forty.
 */

/** The noun each topic's products go by, where the label alone does not read
 *  as a thing somebody builds. A value with no entry uses its label. */
const TOPIC_NOUNS: Readonly<Record<string, string>> = {
  "dev-tools": "Dev tools",
  infrastructure: "Infrastructure tools",
  data: "Data tools",
  security: "Security tools",
  civic: "Civic tech",
  education: "Education products",
  health: "Health products",
  communication: "Communication tools",
  media: "Media tools",
  productivity: "Productivity apps",
  commerce: "Commerce products",
  science: "Science tools",
  hardware: "Hardware products",
  other: "Other products",
};

export interface TopicPageCopy {
  /** The `<h1>`, and the title before the site's name. */
  heading: string;
  /** The meta description. */
  description: string;
  /** The opening line, before the sentence that links to Help wanted. */
  intro: string;
}

export function topicPageCopy(value: string, label: string): TopicPageCopy {
  const noun = TOPIC_NOUNS[value] ?? label;
  // Mid-sentence: the first letter only, so "Dev tools" reads as words.
  const inline = noun.charAt(0).toLowerCase() + noun.slice(1);
  return {
    heading: `${noun} built in public`,
    description: `Browse ${inline} built in public. See each one's code, what has shipped, what is planned and where its makers want help. Free, no sign-in.`,
    intro: `These are ${inline} whose makers build them in public, so you can see the code, what has shipped and what comes next.`,
  };
}

export const TOPICS_TITLE = "Products built in public, by topic";
export const TOPICS_INTRO =
  "Pick a topic to see the products in it, with their code, what has shipped and what comes next.";
