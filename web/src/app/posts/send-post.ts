// Sending a post with a picture from the browser (RD-4).
//
// THREE STEPS, AND EACH IS SAFE TO REPEAT. The words are saved as a draft,
// the picture is put on the draft, and the draft is published. So a failed
// upload never leaves a post out in public without its picture, and trying
// again goes on with the same draft rather than making a second one.

import type { AuthoredProductPostKind, CrewProductPost, ProductPostBlock } from "@openproduct/contracts";

export type SendResult =
  | { readonly kind: "ok"; readonly post: CrewProductPost }
  | { readonly kind: "signin" }
  | {
      readonly kind: "failed";
      readonly message: string;
      readonly fields: Readonly<Record<string, readonly string[]>>;
      /** The draft that was already made, to go on with. */
      readonly draft: string | null;
    };

const FAILED = "That did not go through. Try again in a moment.";

async function answerOf(response: Response, draft: string | null): Promise<SendResult> {
  if (response.status === 401) return { kind: "signin" };
  const body = (await response.json().catch(() => null)) as {
    data?: { post?: CrewProductPost };
    error?: { message?: string; fields?: Record<string, string[]> };
  } | null;
  if (response.ok && body?.data?.post) return { kind: "ok", post: body.data.post };
  return { kind: "failed", message: body?.error?.message ?? FAILED, fields: body?.error?.fields ?? {}, draft };
}

const act = (slug: string, body: unknown, draft: string | null) =>
  fetch(`/${slug}/manage/posts`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify(body),
  }).then((response) => answerOf(response, draft));

/** Put a picture on a draft or a post, or take it off (`null`). */
export async function sendPicture(slug: string, postId: string, picture: { blob: Blob; alt: string } | null): Promise<SendResult> {
  const at = `/${slug}/manage/posts/${postId}/image`;
  try {
    const response = picture
      ? await fetch(`${at}?alt=${encodeURIComponent(picture.alt.trim())}`, {
          method: "POST",
          headers: { accept: "application/json", "content-type": picture.blob.type },
          body: picture.blob,
        })
      : await fetch(at, { method: "DELETE", headers: { accept: "application/json" } });
    return await answerOf(response, postId);
  } catch {
    return { kind: "failed", message: FAILED, fields: {}, draft: postId };
  }
}

export async function sendPost(
  slug: string,
  post: { kind: AuthoredProductPostKind; blocks: readonly ProductPostBlock[]; picture: { blob: Blob; alt: string } | null },
  draft: string | null = null,
): Promise<SendResult> {
  try {
    let id = draft;
    const resumed = id !== null;
    if (id === null) {
      const made = await act(slug, { intent: "create", kind: post.kind, blocks: post.blocks }, null);
      if (made.kind !== "ok") return made;
      id = made.post.id;
    }
    if (post.picture) {
      const put = await sendPicture(slug, id, post.picture);
      if (put.kind !== "ok") return put;
    } else if (resumed) {
      // The draft may hold a picture the maker has since taken off.
      const taken = await sendPicture(slug, id, null);
      if (taken.kind !== "ok") return taken;
    }
    return await act(slug, { intent: "publish", post: id, kind: post.kind, blocks: post.blocks }, id);
  } catch {
    return { kind: "failed", message: FAILED, fields: {}, draft };
  }
}
