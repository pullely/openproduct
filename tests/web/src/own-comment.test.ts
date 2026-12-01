// A person's own comments (2026-12-01): Edit and Delete, after paint, on the
// comments the overlay says are yours — and nowhere in the cached document.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ME_OVERLAY_KEYS } from "@openproduct/contracts";
import { parseOverlay } from "@openproduct-web/app/ui/overlay";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const read = (file: string) => readFileSync(resolve(APP_DIR, file), "utf-8");

describe("Edit and Delete on your own comment", () => {
  it("is drawn by every view of a comment, from the overlay, never by the server", () => {
    for (const file of ["[slug]/comments.tsx", "threads/[id]/page.tsx", "[slug]/posts/post-thread.tsx"]) {
      expect([file, read(file).includes("<OwnComment postId=")]).toEqual([file, true]);
    }
    const control = read("ui/own-comment.tsx");
    expect(control.startsWith('"use client";')).toBe(true);
    // Nothing draws until the overlay says the comment is yours.
    expect(control).toContain("if (!wrotePost(state, postId) || gone)");
    // Delete asks first.
    expect(control).toContain("Delete this comment?");
  });

  it("learns which comments are yours from `myPosts`, read member by member", () => {
    expect(ME_OVERLAY_KEYS).toContain("myPosts");
    const base = {
      saved: [],
      endorsed: [],
      follows: [],
      postVotes: [],
      savedCount: 0,
      requests: 0,
      listings: 0,
      unread: 0,
      handle: null,
      profilePublic: false,
    };
    const id = "11111111-2222-4333-8444-555555555555";
    expect(parseOverlay({ data: { overlay: { ...base, myPosts: [id, 7] } } })?.myPosts).toEqual([id]);
    expect(parseOverlay({ data: { overlay: base } })?.myPosts).toEqual([]);
  });

  it("goes through a JSON-only route that reads the session server-side", () => {
    const route = read("me/own-comment/route.ts");
    expect(route).toContain("decodeSession(request.cookies.get(SESSION_COOKIE)?.value)");
    expect(route).toMatch(/const POST_ID_RE = \/\^\[0-9a-f\]\{8\}/);
    expect(route).toContain('"cache-control": "no-store"');
  });
});
