// The post a helper can share (openproduct-asks AK-1).
//
// IT SAYS THAT THEY HELPED, AND NEVER WHAT THEY WROTE: a reply is the crew's
// alone (`asks.ts`, rule 1). A module of its own because only the ask's
// pop-up, once somebody has replied, ever builds one.
//
// PURE, and no JSX.

import type { AskTag } from "./asks.js";

const HELPED_VERB: Readonly<Record<AskTag, string>> = {
  product: "helped shape",
  build: "helped build",
  test: "helped test",
  grow: "helped grow",
  advise: "advised",
};

/**
 * The product as a share names it: `name, what it is` — the tagline's first
 * clause, so a post stays a sentence, and with a leading article in lower
 * case because it now follows a comma. A product with no tagline is its name.
 */
function shareProductOf(slug: string, tagline: string | null): string {
  const clause = ((tagline ?? "").trim().split(/[:.!?;]|\s[—–-]\s/)[0] ?? "").trim();
  if (clause === "") return slug;
  const what = /^(A|An|The)\s/.test(clause) ? clause.charAt(0).toLowerCase() + clause.slice(1) : clause;
  return `${slug}, ${what}`;
}

/**
 * The post a helper can share after replying, or after being credited.
 *
 * IT SAYS THAT THEY HELPED, AND NEVER WHAT THEY WROTE (rule 1). Before the
 * crew accepts, the claim is "helped"; "credited contributor" is only ever
 * offered once the crew accepted and the helper agreed to be named.
 */
export function askShareText(input: {
  slug: string;
  tagline: string | null;
  tag: AskTag;
  url: string;
  credited?: { creditLine: string } | null;
}): string {
  const product = shareProductOf(input.slug, input.tagline);
  const tail = `\n\nIt is being built in the open, and anyone can help:\n${input.url}\n\n#buildinpublic`;
  if (input.credited) {
    // What they did is the ask's own title, so it is introduced, not left
    // standing as a sentence of its own ("Review the copy." reads as an order).
    return `I am now a credited contributor to ${product}.\n\nWhat I helped with: ${input.credited.creditLine.replace(/[.\s]+$/, "")}.${tail}`;
  }
  return `I just ${HELPED_VERB[input.tag]} ${product}.${tail}`;
}

/** Where a share goes with its text already written. LinkedIn's composer and
 *  X's intent both take the whole post; the address is inside the text. */
export function askShareLinks(text: string): { readonly linkedin: string; readonly x: string } {
  const encoded = encodeURIComponent(text);
  return {
    linkedin: `https://www.linkedin.com/feed/?shareActive=true&text=${encoded}`,
    x: `https://x.com/intent/post?text=${encoded}`,
  };
}
