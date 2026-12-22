"use client";

import * as React from "react";
import { emptyLivePosts, livePosts, subscribeLivePosts } from "./live-posts";

/** A comment count on a card: the page's number and the reader's own just
 *  added. Nothing at zero: a row of zeros reads as nobody being here. */
export function LiveBump({ base, conversation }: { base: number; conversation: string }) {
  const all = React.useSyncExternalStore(subscribeLivePosts, livePosts, emptyLivePosts);
  const count = base + all.filter((post) => post.conversation === conversation && post.status !== "failed").length;
  return count > 0 ? <span aria-hidden="true">{count}</span> : null;
}
