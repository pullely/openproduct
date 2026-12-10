// POST /me/ask-named (openproduct host) — whether my accepted reply names me
// under "Helped" on the product (openproduct-asks AK-1).
//
// CREDIT TAKES TWO PEOPLE: the crew accepted the reply; this is the helper's
// half. JSON in, JSON out: `{reply: "arp_…", named: true | false}`.
//
//   200 {data: {reply}}   said, and it can be changed by saying it again
//   401                   signed out, or a dead session
//   404 {error}           not my reply, or not an accepted one
//   502                   the service failed
import { NextResponse, type NextRequest } from "next/server";

import { ASK_REPLY_ID_RE } from "@openproduct/contracts";

import { SESSION_COOKIE, decodeSession } from "../../auth/auth";
import { nameAskReply } from "../me-api";

const NO_STORE = { "cache-control": "no-store" } as const;

function refused(status: number, message: string): NextResponse {
  return NextResponse.json({ error: { message } }, { status, headers: NO_STORE });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  // JSON only. A cross-site form cannot send this content type without a
  // preflight this origin does not answer, so a page elsewhere cannot write
  // here in a visitor's name (the session cookie is `SameSite=Lax` as well).
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return refused(415, "Send JSON.");
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const replyId = typeof body?.reply === "string" ? body.reply : "";
  if (!body || !ASK_REPLY_ID_RE.test(replyId) || typeof body.named !== "boolean") {
    return refused(404, "There is no such reply.");
  }
  const session = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return new NextResponse(null, { status: 401, headers: NO_STORE });

  const result = await nameAskReply(session.accessToken, replyId, body.named);
  if (result.kind === "unauthorized") return new NextResponse(null, { status: 401, headers: NO_STORE });
  if (result.kind === "refused") return refused(result.status, result.message);
  if (result.kind !== "ok") return refused(502, "That did not go through. Try again in a moment");
  return NextResponse.json({ data: { reply: result.data.reply } }, { headers: NO_STORE });
}
