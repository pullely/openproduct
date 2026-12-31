// POST /auth/provider/add: "Connect it to this account". The session says which
// account; the waiting way in says what is being added.
import { NextResponse, type NextRequest } from "next/server";

import { sameOriginPost } from "../../../me/pending";
import { addSignInWay } from "../../../me/sign-in-api";
import { signInFor } from "../../../me/section";
import { SESSION_COOKIE, cookieAttributes, decodeSession } from "../../auth";
import { ADD_WAY_PATH, PENDING_WAY_COOKIE, decodePendingWay, settingsAfter } from "../provider";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!sameOriginPost(request)) return new NextResponse("Forbidden", { status: 403, headers: { "cache-control": "no-store" } });
  const to = (path: string): NextResponse => NextResponse.redirect(new URL(path, request.url), 303);

  const session = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return to(signInFor(ADD_WAY_PATH));
  const way = decodePendingWay(request.cookies.get(PENDING_WAY_COOKIE)?.value);
  if (!way) return to(ADD_WAY_PATH);

  const result = await addSignInWay(session.accessToken, way.pending);
  if (result.kind === "unauthorized") return to(signInFor(ADD_WAY_PATH));
  // Nothing was spent, so the question stands.
  if (result.kind === "unavailable") return to(`${ADD_WAY_PATH}?error=unavailable`);
  const { outcome } = result.data;
  const done = outcome === "added" || outcome === "already";
  const res = to(done && way.returnTo ? way.returnTo : settingsAfter(outcome, way.provider));
  res.cookies.set(PENDING_WAY_COOKIE, "", cookieAttributes(0));
  return res;
}
