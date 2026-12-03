// A person's own comments (owner request, 2026-12-01): read one back as typed,
// edit it, or take it down. Nobody could change or remove what they had said.
//
// GET/PUT/DELETE /me/posts/{id}. Under `/me` because the only authority any
// of them uses is "this subject wrote it" — and that is answered in the
// repository's own SQL (`author_subject_id = $1`), so a post somebody else
// wrote is a 404, never a 403 that confirms it exists.
//
// AN EDIT IS SAID: `edited_at` moves and every page that draws the comment
// says "edited" (the discussions schema's rule — a trail whose posts can be
// rewritten silently is a trail nobody can rely on).
//
// A DELETE KEEPS THE ROW. It renders as "This post has been removed.", as a
// moderated one does, so the replies under it still read; the words
// themselves are overwritten.
import { MAX_POST_BODY } from "@openproduct/contracts";
import type { OpenproductRepository } from "@openproduct/db";

import type { ActorContext } from "../authorize.js";
import type { Env } from "../env.js";
import { errorResponse, successResponse, validationError } from "../http.js";

export interface OwnPostDeps {
  repo: Pick<OpenproductRepository, "getOwnPost" | "editOwnPost" | "withdrawOwnPost">;
  now?: () => Date;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handleOwnPost(
  _env: Env,
  request: Request,
  requestId: string,
  postId: string,
  actor: ActorContext,
  deps: OwnPostDeps,
): Promise<Response> {
  const notFound = () => errorResponse("not_found", "Not found", 404, requestId);
  if (!UUID_RE.test(postId)) return notFound();
  const at = (deps.now?.() ?? new Date()).toISOString();

  if (request.method === "GET") {
    const post = await deps.repo.getOwnPost(actor.subjectId, postId);
    return post ? successResponse({ post: { id: post.id, body: post.body } }, requestId) : notFound();
  }

  if (request.method === "PUT") {
    let body: { body?: unknown };
    try {
      body = (await request.json()) as { body?: unknown };
    } catch {
      return validationError(requestId, { body: ["Body must be JSON"] });
    }
    const text = typeof body.body === "string" ? body.body.trim() : "";
    if (text.length === 0 || text.length > MAX_POST_BODY) {
      return validationError(requestId, { body: [`Must be 1 to ${MAX_POST_BODY} characters`] });
    }
    const edited = await deps.repo.editOwnPost(actor.subjectId, postId, text, at);
    return edited ? successResponse({ edited: true }, requestId) : notFound();
  }

  if (request.method === "DELETE") {
    const removed = await deps.repo.withdrawOwnPost(actor.subjectId, postId, at);
    return removed ? successResponse({ removed: true }, requestId) : notFound();
  }

  return errorResponse("unsupported", "Method not allowed", 405, requestId);
}
