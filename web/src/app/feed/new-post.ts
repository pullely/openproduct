// The New post pop-up's words and rules (RD-4). Pure.
//
// THE BLOCKS ARE THE CATALOGUE'S (`contracts/product-post-blocks.ts`): this
// asks a maker for the few that make a post, in plain questions, and the full
// builder at `/{slug}/new` has the rest. What a post may hold, and how long,
// is still decided there and checked again in core.

import { postBlockSpec, validatePostBlocks, type AuthoredProductPostKind, type ProductPostBlock } from "@openproduct/contracts";

export type QuickKind = Extract<AuthoredProductPostKind, "feature" | "version" | "idea">;

export interface QuickField {
  /** The block it fills. */
  readonly block: string;
  readonly label: string;
  readonly hint?: string;
  /** Lines of a text box; a single line without it. */
  readonly rows?: number;
  readonly placeholder?: string;
}

export const QUICK_KINDS: readonly { readonly kind: QuickKind; readonly label: string; readonly fields: readonly QuickField[] }[] = [
  {
    kind: "feature",
    label: "Feature shipped",
    fields: [
      { block: "feature", label: "What did you ship?" },
      { block: "what", label: "What does it do?", rows: 3 },
      { block: "try", label: "Where can people try it?", placeholder: "yourproduct.com" },
      { block: "for", label: "Who is it for?", hint: "Optional" },
    ],
  },
  {
    kind: "version",
    label: "New version",
    fields: [
      { block: "version", label: "Version number" },
      { block: "added", label: "What is new?", hint: "One thing on each line", rows: 4 },
    ],
  },
  {
    kind: "idea",
    label: "New idea",
    fields: [
      { block: "problem", label: "What problem should someone solve?", rows: 3 },
      { block: "who", label: "Who has this problem?" },
    ],
  },
];

export function quickFields(kind: QuickKind): readonly QuickField[] {
  return QUICK_KINDS.find((entry) => entry.kind === kind)!.fields;
}

export function quickLimit(kind: QuickKind, block: string): number {
  return postBlockSpec(kind, block)?.limit ?? 200;
}

/** What was typed, as the post's blocks. An address typed as people say it
 *  ("yourproduct.com") becomes the link it means. */
export function quickBlocks(kind: QuickKind, values: Readonly<Record<string, string>>): ProductPostBlock[] {
  return quickFields(kind).flatMap(({ block }) => {
    const value = (values[block] ?? "").replace(/\r\n?/g, "\n").trim();
    if (value === "") return [];
    return [{ block, value: postBlockSpec(kind, block)?.type === "url" && !/^https?:\/\//i.test(value) ? `https://${value}` : value }];
  });
}

const WEB_ADDRESS = /^https?:\/\/[\w-]+(\.[\w-]+)+([/?#:]\S*)?$/i;

/** What still stops the post, by block; empty when it can go out. */
export function quickProblems(kind: QuickKind, values: Readonly<Record<string, string>>): Record<string, string> {
  const blocks = quickBlocks(kind, values);
  const out: Record<string, string> = {};
  for (const error of validatePostBlocks(kind, blocks)) {
    out[error.block] ??= error.code === "required" ? "Fill this in to go on." : `${error.message}.`;
  }
  for (const { block, value } of blocks) {
    if (postBlockSpec(kind, block)?.type === "url" && !WEB_ADDRESS.test(value)) out[block] = "Use a web address, like yourproduct.com.";
  }
  return out;
}

export const ALT_NEEDED = "Say in a few words what the image shows.";
