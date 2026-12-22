"use client";

import * as React from "react";
import { followKey } from "@openproduct/contracts";

import { G_PEOPLE, G_UP, Glyph } from "./glyph";
import { emptyLiveCounts, liveCountDelta, liveCountKey, liveCounts, loadLiveCounts, subscribeLiveCounts } from "./live-counts";

/**
 * How many people upvoted a product and how many follow it (RD-5).
 *
 * A ZERO IS LEFT OUT, and a product with neither says it is new: a row of
 * zeros tells a reader that nobody came, about a page that opened today.
 * The reader's own press moves the number at once (`live-counts.ts`).
 */
export function ProductStats({ slug, upvotes, followers }: { slug: string; upvotes: number; followers: number }) {
  const live = React.useSyncExternalStore(subscribeLiveCounts, liveCounts, emptyLiveCounts);
  React.useEffect(() => {
    loadLiveCounts();
  }, []);
  const up = Math.max(0, upvotes + liveCountDelta(live, liveCountKey("endorsed", slug)));
  const follow = Math.max(0, followers + liveCountDelta(live, liveCountKey("follows", followKey({ kind: "listing", value: slug }))));
  if (up === 0 && follow === 0) {
    return (
      <p data-product-stats className="m-0 text-[13px] text-muted-foreground">
        New here. Be the first to follow.
      </p>
    );
  }
  return (
    <p data-product-stats className="m-0 flex flex-wrap gap-x-[18px] gap-y-1 text-[14px]">
      {up > 0 ? <Stat glyph={G_UP} count={up} one="upvote" many="upvotes" /> : null}
      {follow > 0 ? <Stat glyph={G_PEOPLE} count={follow} one="follower" many="followers" /> : null}
    </p>
  );
}

function Stat({ glyph, count, one, many }: { glyph: string; count: number; one: string; many: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Glyph d={glyph} size={16} className="text-muted-foreground" />
      <span>
        <span className="font-semibold">{count.toLocaleString("en-US")}</span> {count === 1 ? one : many}
      </span>
    </span>
  );
}
