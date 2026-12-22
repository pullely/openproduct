"use client";

import * as React from "react";

import { BTN_SOFT, FOCUS } from "../ui/design-core";
import { G_IMAGE, Glyph } from "../ui/glyph";
import { ProductTile } from "../ui/product-tile";
import { AppLink } from "../ui/link";
import { HOME_LIST_PRODUCT, HOME_WELCOME } from "./feed-copy";
import { useFeedMine, useFeedMineAnswered } from "./use-feed-mine";

const NewPostDialog = React.lazy(() => import("./new-post-dialog"));

/**
 * "What did you ship?" (RD-4): the way into a new post, at the top of Home
 * for somebody who is on a product's crew. A visitor has no product to post
 * for, and sees the welcome in its place; so does somebody signed in who is
 * on no crew yet, once the read has said so. Until then the place is held
 * empty (`feed-view.tsx`), at the box's own height.
 */
export function PostBox() {
  const products = useFeedMine()?.products ?? [];
  const [open, setOpen] = React.useState<"words" | "picture" | null>(null);
  const first = products[0];
  const answered = useFeedMineAnswered();
  if (!first) {
    if (!answered) return null;
    return (
      <div className="flex min-h-[44px] items-center justify-between gap-x-5 gap-y-2 max-sm:flex-wrap">
        <p className="m-0">{HOME_WELCOME}</p>
        <AppLink href={HOME_LIST_PRODUCT.href} className={`${BTN_SOFT} ${FOCUS}`}>
          {HOME_LIST_PRODUCT.label}
        </AppLink>
      </div>
    );
  }
  return (
    <div data-post-box className="flex items-center gap-2.5">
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
