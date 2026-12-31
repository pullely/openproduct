// POST /auth/provider/create: "I'm new here". Makes the account the waiting way
// in was held for, and signs in to it.
import { NextResponse, type NextRequest } from "next/server";

import { sameOriginPost } from "../../../me/pending";
import { cookieAttributes } from "../../auth";
import { PENDING_WAY_COOKIE, askCreate, decodePendingWay } from "../provider";
import { setOwnSession } from "../session";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!sameOriginPost(request)) return new NextResponse("Forbidden", { status: 403, headers: { "cache-control": "no-store" } });
  const way = decodePendingWay(request.cookies.get(PENDING_WAY_COOKIE)?.value);
  const answer = way ? await askCreate({ pending: way.pending }) : null;

  const path =
    answer?.ok && way
      ? (way.returnTo ?? "/")
      : `/?auth_error=${answer && !answer.ok && answer.why === "unavailable" ? "busy" : "handshake"}`;
  const res = NextResponse.redirect(new URL(path, request.url), 303);
  // Kept only when the service did not answer: nothing was spent, so the same
  // question can be asked again.
  if (!answer || answer.ok || answer.why === "refused") res.cookies.set(PENDING_WAY_COOKIE, "", cookieAttributes(0));
  if (answer?.ok && answer.data.outcome === "signed_in") setOwnSession(res, answer.data.token);
  return res;
}
