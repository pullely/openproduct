// POST /me/ask-reply (openproduct host) — my reply to a product's ask
// (openproduct-asks AK-1).
//
// JSON IN, JSON OUT: `{ask: "ask_…", answer1, answer2?, rating?}`. The caller
// is the ask's pop-up, which is a script; there is no form that posts here.
//
//   201 {data: {reply}}   the reply is with the crew
//   401                   signed out, or a dead session — the pop-up keeps
//                         the words and offers sign-in
//   409 {error}           core's own sentence: closed, full, already replied
//   422 {error}           a field is wrong, named in `fields`
//   502                   the service failed
//
// THE WORDS GO TO THE CREW AND NOWHERE ELSE. Nothing written here is in a
// public document, and the answer carries only the visitor's own reply id
// and its state. `no-store`, always.
import { NextResponse, type NextRequest } from "next/server";

import { ASK_ANSWER_MAX, ASK_ID_RE, ASK_RATINGS } from "@openproduct/contracts";

import { SESSION_COOKIE, decodeSession } from "../../auth/auth";
import { replyToAsk } from "../me-api";

const NO_STORE = { "cache-control": "no-store" } as const;

function refused(status: number, message: string, fields: Record<string, string[]> = {}): NextResponse {
  return NextResponse.json({ error: { message, fields } }, { status, headers: NO_STORE });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  // JSON only. A cross-site form cannot send this content type without a
  // preflight this origin does not answer, so a page elsewhere cannot write
  // here in a visitor's name (the session cookie is `SameSite=Lax` as well).
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return refused(415, "Send JSON.");
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const askId = typeof body?.ask === "string" ? body.ask : "";
  if (!body || !ASK_ID_RE.test(askId)) return refused(404, "There is no such ask.");

  const answer1 = typeof body.answer1 === "string" ? body.answer1.trim() : "";
  const answer2 = typeof body.answer2 === "string" ? body.answer2.trim() : "";
  // RD-1 — a poll is answered with a choice's place in the list, and core
  // checks it against the poll's own choices.
  const choice = typeof body.choice === "number" && Number.isInteger(body.choice) && body.choice >= 0 ? body.choice : null;
  if (choice === null && (answer1.length === 0 || answer1.length > ASK_ANSWER_MAX)) {
    return refused(422, "Some fields need another look", { answer1: [`1–${ASK_ANSWER_MAX} characters`] });
  }
  if (answer2.length > ASK_ANSWER_MAX) {
    return refused(422, "Some fields need another look", { answer2: [`At most ${ASK_ANSWER_MAX} characters`] });
  }
  const rating = (ASK_RATINGS as readonly unknown[]).includes(body.rating) ? (body.rating as string) : null;

  const session = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return new NextResponse(null, { status: 401, headers: NO_STORE });

  const result = await replyToAsk(session.accessToken, askId, {
    ...(choice === null ? { answer1 } : { choice }),
    ...(answer2 ? { answer2 } : {}),
    ...(rating ? { rating } : {}),
  });
  if (result.kind === "unauthorized") return new NextResponse(null, { status: 401, headers: NO_STORE });
  if (result.kind === "refused") return refused(result.status, result.message, result.fields);
  if (result.kind !== "ok") return refused(502, "That did not go through. Try again in a moment");
  return NextResponse.json({ data: { reply: result.data.reply, poll: result.data.poll ?? null } }, { status: 201, headers: NO_STORE });
}
