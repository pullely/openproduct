// A helper's two acts on an ask, as fetches (openproduct-asks AK-1).
//
// `POST /me/ask-reply` sends the reply; `POST /me/ask-named` says whether an
// accepted reply names its author. Both are JSON in and JSON out, and both
// answer with the visitor's OWN reply and its state — never anybody else's,
// and never the words (those are the crew's to read).
//
// NO JSX, and `fetch` is a parameter: the web test lane is module-level.

import {
  ASK_REPLY_ID_RE,
  ASK_REPLY_STATUSES,
  type AskReplyStatus,
  type MyAskReply,
  type PollStanding,
} from "@openproduct/contracts";

import { readPollStanding } from "../../ui/overlay";

export type AskActResult =
  | { ok: true; reply: MyAskReply; poll: PollStanding | null }
  | { ok: false; signedOut: boolean; message: string; fields: Record<string, string[]> };

const FAILED = "That did not go through. Try again in a moment";

function failure(message: string, fields: Record<string, string[]> = {}, signedOut = false): AskActResult {
  return { ok: false, signedOut, message, fields };
}

/** The visitor's reply out of an answer, or null for anything that is not one. */
export function readMyAskReply(askId: string | null, raw: unknown): MyAskReply | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { askId: sentAskId, replyId, status, named } = raw as Record<string, unknown>;
  const ask = typeof sentAskId === "string" ? sentAskId : askId;
  if (typeof ask !== "string" || typeof replyId !== "string" || !ASK_REPLY_ID_RE.test(replyId)) return null;
  if (!(ASK_REPLY_STATUSES as readonly unknown[]).includes(status)) return null;
  return { askId: ask, replyId, status: status as AskReplyStatus, named: typeof named === "boolean" ? named : null };
}

async function answerOf(askId: string | null, res: Response): Promise<AskActResult> {
  if (res.status === 401) return failure("Sign in to send this", {}, true);
  const body = (await res.json().catch(() => null)) as
    | { data?: { reply?: unknown; poll?: unknown }; error?: { message?: string; fields?: Record<string, string[]> } }
    | null;
  if (res.ok) {
    const reply = readMyAskReply(askId, body?.data?.reply);
    return reply ? { ok: true, reply, poll: readPollStanding(body?.data?.poll) } : failure(FAILED);
  }
  return failure(body?.error?.message ?? FAILED, body?.error?.fields ?? {});
}

async function post(path: string, askId: string | null, body: unknown, fetchImpl: typeof fetch): Promise<AskActResult> {
  try {
    const res = await fetchImpl(path, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify(body),
    });
    return await answerOf(askId, res);
  } catch {
    return failure(FAILED);
  }
}

/** Send a reply to the crew. */
export function sendAskReply(
  input: { askId: string; answer1: string; answer2: string; rating: string | null; choice?: number | null },
  fetchImpl: typeof fetch = fetch,
): Promise<AskActResult> {
  return post(
    "/me/ask-reply",
    input.askId,
    {
      ask: input.askId,
      ...(typeof input.choice === "number" ? { choice: input.choice } : { answer1: input.answer1 }),
      ...(input.answer2.trim() ? { answer2: input.answer2 } : {}),
      ...(input.rating ? { rating: input.rating } : {}),
    },
    fetchImpl,
  );
}

/** Say whether my accepted reply names me. May be said again to change it. */
export function sendAskNamed(replyId: string, named: boolean, fetchImpl: typeof fetch = fetch): Promise<AskActResult> {
  return post("/me/ask-named", null, { reply: replyId, named }, fetchImpl);
}
