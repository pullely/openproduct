// Posts this visitor has just published (RD-4).
//
// The feed is one cached document for everybody, so a new post is on it a
// minute later. Its author sees it at once: it is put at the top of the list
// in this tab, and dropped again when the feed that comes back holds it.

import type { PublicProductPost } from "@openproduct/contracts";

let posts: readonly PublicProductPost[] = [];
const NONE: readonly PublicProductPost[] = [];
const listeners = new Set<() => void>();

export function addMyPost(post: PublicProductPost): void {
  posts = [post, ...posts.filter((held) => held.id !== post.id)];
  for (const listener of listeners) listener();
}
export function myPosts(): readonly PublicProductPost[] {
  return posts;
}
export function noPosts(): readonly PublicProductPost[] {
  return NONE;
}
export function subscribeMyPosts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
