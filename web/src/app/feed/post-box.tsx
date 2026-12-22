"use client";

import * as React from "react";

import { BTN_SOFT, FOCUS } from "../ui/design-core";
import { G_IMAGE, Glyph } from "../ui/glyph";
import { ProductTile } from "../ui/product-tile";
import { useFeedMine } from "./use-feed-mine";

const NewPostDialog = React.lazy(() => import("./new-post-dialog"));

/**
 * "What did you ship?" (RD-4): the way into a new post, at the top of Home
 * for somebody who is on a product's crew, and for nobody else. A visitor
 * has no product to post for, and sees the welcome in its place.
 */
export function PostBox() {
  const products = useFeedMine()?.products ?? [];
  const [open, setOpen] = React.useState<"words" | "picture" | null>(null);
  const first = products[0];
  if (!first) return null;
  return (
    <div data-post-box className="flex items-center gap-2.5 rounded-[16px] border border-border bg-card px-4 py-3">
      <ProductTile slug={first.slug} thumbnail={first.logo} size={40} />
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen("words")}
        className={`min-h-[44px] flex-1 cursor-pointer rounded-full border border-border bg-transparent px-[18px] text-start text-[14px] font-medium text-muted-foreground hover:bg-well ${FOCUS}`}
      >
        What did you ship?
      </button>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen("picture")} className={`${BTN_SOFT} cursor-pointer border-0 !gap-[7px] ${FOCUS}`}>
        <Glyph d={G_IMAGE} />
        Image
      </button>
      {open ? (
        <React.Suspense fallback={null}>
          <NewPostDialog products={products} startWith={open} onClose={() => setOpen(null)} />
        </React.Suspense>
      ) : null}
    </div>
  );
}
