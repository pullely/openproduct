// `POST /<slug>/help/<id>/comment` — a comment on an ask, a poll or an open
// seat (RD-3).
//
// THE SAME CONTRACT AS A POST'S COMMENT ROUTE (`posts/[id]/comment`): a form
// post works without a script and comes back to the page, and a caller that
// asks for JSON gets JSON. The conversation is made by the first comment, so
// there is no thread id to look up first: core answers with the one it used.

import { NextResponse, type NextRequest } from "next/server";
import { MAX_POST_BODY, helpItemPath, isHelpId } from "@openproduct/contracts";
import { SESSION_COOKIE, decodeSession } from "../../../../auth/auth";
import { wantsJson } from "../../../../me/act";
import { commentOnHelp } from "../../../../me/me-api";
import { POST_COMMENT_ID, POST_COMMENT_NOTICES } from "../../../posts/post-page";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { "cache-control": "no-store" } as const;

function refused(status: number, message: string): NextResponse {
  return NextResponse.json({ error: { message } }, { status, headers: NO_STORE });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string; id: string }> },
): Promise<NextResponse> {
  const json = wantsJson(request);
  const { slug, id } = await context.params;
  if (!isHelpId(id)) {
    return json
      ? refused(404, "There is nothing here to comment on.")
      : NextResponse.redirect(new URL(`/${encodeURIComponent(slug)}`, request.url), 303);
  }
  const here = helpItemPath(encodeURIComponent(slug), id);
  const back = (suffix: string) => NextResponse.redirect(new URL(`${here}${suffix}`, request.url), 303);
  const signIn = () =>
    json
      ? new NextResponse(null, { status: 401, headers: NO_STORE })
      : NextResponse.redirect(new URL(`/signin?return_to=${encodeURIComponent(`${here}#${POST_COMMENT_ID}`)}`, request.url), 303);

  const session = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return signIn();
  const form = await request.formData();
  const body = String(form.get("body") ?? "").trim();
  if (body.length === 0 || body.length > MAX_POST_BODY) {
    return json ? refused(422, POST_COMMENT_NOTICES.invalid ?? "") : back(`?commented=invalid#${POST_COMMENT_ID}`);
  }
  const parent = String(form.get("parentPostId") ?? "").trim();
  const parentPostId = UUID_RE.test(parent) ? parent : null;
  const result = await commentOnHelp(session.accessToken, id, body, parentPostId);
  if (result.kind === "unauthorized") return signIn();
  if (result.kind === "refused" && json) return refused(result.status, result.message);
  if (result.kind !== "ok") {
    return json ? refused(502, POST_COMMENT_NOTICES.failed ?? "") : back(`?commented=failed#${POST_COMMENT_ID}`);
  }
  if (json) {
    return NextResponse.json({ data: { postId: result.data.postId, threadId: result.data.threadId } }, { status: 201, headers: NO_STORE });
  }
  return back(parentPostId === null ? `#${POST_COMMENT_ID}` : `#post-${parentPostId}`);
}
