// /me/own-comment — a person's own comment: read back, edited, removed
// (owner request, 2026-12-01: nobody could edit or delete what they had said).
//
// JSON ONLY. The controls that call this draw after paint, and only on the
// comments the overlay says are yours (`myPosts`), so there is no form path
// to serve: a cached, anonymous page carries no Edit button at all.
//
// THE SESSION IS READ HERE, SERVER-SIDE; the token never reaches the browser.
// Whether the comment is theirs is core's question, answered in its own SQL —
// a comment somebody else wrote is a 404 from there, and the same here.
import { NextResponse, type NextRequest } from "next/server";

import { MAX_POST_BODY } from "@openproduct/contracts";

import { SESSION_COOKIE, decodeSession } from "../../auth/auth";
import { deleteOwnPost, editOwnPost, fetchOwnPost } from "../me-api";

const POST_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { "cache-control": "no-store" } as const;

function answer(status: number, body: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const postId = new URL(request.url).searchParams.get("post") ?? "";
  if (!POST_ID_RE.test(postId)) return answer(404);
  const session = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return answer(401);
  const result = await fetchOwnPost(session.accessToken, postId);
  if (result.kind === "unauthorized") return answer(401);
  if (result.kind !== "ok") return answer(404);
  return answer(200, { body: result.data.post.body });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const input = (await request.json().catch(() => null)) as { intent?: unknown; post?: unknown; body?: unknown } | null;
  const postId = typeof input?.post === "string" ? input.post : "";
  if (!POST_ID_RE.test(postId)) return answer(404);
  const session = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return answer(401);

  if (input?.intent === "edit") {
    const text = typeof input.body === "string" ? input.body.trim() : "";
    if (text.length === 0 || text.length > MAX_POST_BODY) {
      return answer(422, { message: `A comment is 1 to ${MAX_POST_BODY} characters.` });
    }
    const result = await editOwnPost(session.accessToken, postId, text);
    if (result.kind === "ok") return answer(200, { edited: true });
    if (result.kind === "unauthorized") return answer(401);
    if (result.kind === "refused" && result.status === 404) {
      return answer(404, { message: "This comment can't be edited now: it was removed, or its thread is closed." });
    }
    return answer(result.kind === "refused" ? 422 : 502, {
      message: result.kind === "refused" ? result.message : "That didn't save. Try again in a moment.",
    });
  }

  if (input?.intent === "delete") {
    const result = await deleteOwnPost(session.accessToken, postId);
    if (result.kind === "ok") return answer(200, { removed: true });
    if (result.kind === "unauthorized") return answer(401);
    return answer(502, { message: "That didn't go through. Try again in a moment." });
  }

  return answer(400);
}
