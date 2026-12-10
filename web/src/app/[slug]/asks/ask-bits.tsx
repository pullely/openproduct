import { ASK_TAG_COVERS, ASK_TAG_LABELS, askTimeDisc, type AskTag, type PublicAsk } from "@openproduct/contracts";

import { ASK_TAG_FILL } from "./asks-view";

// The two marks an ask is told by (openproduct-asks AK-1), in a file of
// their own: the cached card draws them on the server and the pop-up draws
// them in the browser, and neither should carry the other to do it.

/**
 * A tag (openproduct-asks AK-1): a dot in the tag's own hue and its word.
 * The word is what says it; the dot only tells one from the next.
 */
export function TagChip({ tag }: { tag: AskTag }) {
  return (
    <span
      data-ask-tag={tag}
      title={ASK_TAG_COVERS[tag]}
      className="inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full bg-foreground/[0.06] px-2 text-[12px] font-semibold text-copy"
    >
      <span aria-hidden="true" className={`h-[7px] w-[7px] rounded-full ${ASK_TAG_FILL[tag]}`} />
      {ASK_TAG_LABELS[tag]}
    </span>
  );
}

/** The disc beside an ask: how long it takes, on its tag's hue. */
export function AskDisc({ ask, size = 40 }: { ask: Pick<PublicAsk, "tag" | "timeLabel">; size?: 40 | 48 }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-semibold text-tag-on ${ASK_TAG_FILL[ask.tag]} ${
        size === 48 ? "h-[48px] w-[48px] text-[14px]" : "h-[40px] w-[40px] text-[12px] max-sm:h-[36px] max-sm:w-[36px]"
      }`}
    >
      {askTimeDisc(ask.timeLabel)}
    </span>
  );
}
