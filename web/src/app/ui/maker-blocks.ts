import { parseBody, type RenderNode } from "@openproduct/contracts";

/** A line that starts a list, a quote or a code block. */
const MARKED = /^\s*(?:[-*]\s|\d+[.)]\s|>|```)/m;

/** One block of a maker's text: nodes as they are, or a paragraph whose lines
 *  each keep their own break. */
export type MakerBlock =
  | { readonly kind: "nodes"; readonly nodes: readonly RenderNode[] }
  | { readonly kind: "lines"; readonly lines: readonly (readonly RenderNode[])[] };

/**
 * What a maker wrote about their product, read for drawing.
 *
 * THE COMMENTS' OWN SUBSET (`parseBody`), so it is as safe: the text becomes a
 * typed tree that React escapes, and never markup. Whatever the subset does
 * not know stays the text it was.
 *
 * LINE BREAKS ARE KEPT, which a comment does not do: a maker who set a line on
 * its own in the form meant it to be on its own.
 */
export function makerBlocks(text: string): readonly MakerBlock[] {
  const source = text.replace(/\r\n?/g, "\n");
  // A code block may hold blank lines, so a text with one is read whole.
  const chunks = source.includes("```") ? [source] : source.split(/\n\s*\n/).filter((chunk) => chunk.trim());
  return chunks.map((chunk) =>
    MARKED.test(chunk)
      ? { kind: "nodes", nodes: parseBody(chunk) }
      : {
          kind: "lines",
          lines: chunk
            .trim()
            .split("\n")
            .map((line) => parseBody(line).flatMap((node) => (node.kind === "paragraph" ? node.children : [node]))),
        },
  );
}
