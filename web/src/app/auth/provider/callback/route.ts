// GET /auth/provider/callback: back from GitHub or Google.
//
// Three ways on. The way in leads to an account: signed in, and back to where
// they were. It leads nowhere: `/signin/new` asks whether they have been here
// before, and nothing is made until they answer. They were connecting it from
// settings: `/signin/add` asks whether they mean this account.
//
// BOTH QUESTIONS ARE PAGES WITH A BUTTON, never something this route decides.
// A link on another site can start this round trip in somebody's browser; it
// cannot press the button at the end of it.
import { NextResponse, type NextRequest } from "next/server";

import { cookieAttributes } from "../../auth";
import {
  ADD_WAY_PATH,
  HANDSHAKE_COOKIE,
  NEW_HERE_PATH,
  PENDING_WAY_COOKIE,
  PENDING_WAY_MAX_AGE_SECONDS,
  askComplete,
  decodeHandshake,
  encodePendingWay,
  settingsAfter,
} from "../provider";
import { setOwnSession } from "../session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const query = new URL(request.url).searchParams;
  const handshake = decodeHandshake(request.cookies.get(HANDSHAKE_COOKIE)?.value);

  const go = (path: string): NextResponse => {
    const res = NextResponse.redirect(new URL(path, request.url));
    res.headers.set("cache-control", "no-store");
    // Spent, whatever came of it: a second press starts a fresh one.
    res.cookies.set(HANDSHAKE_COOKIE, "", cookieAttributes(0));
    return res;
  };
  const fail = (reason: string): NextResponse =>
    go(handshake?.connecting ? settingsAfter(reason, handshake.provider) : `/?auth_error=${reason}`);

  // The state first: an answer nobody here asked for is not read any further.
  if (!handshake || query.get("state") !== handshake.state) return fail("handshake");
  if (query.get("error")) return fail("denied");
  const code = query.get("code");
  if (!code) return fail("handshake");

  const { provider, connecting, returnTo } = handshake;
  const answer = await askComplete({ provider, code, codeVerifier: handshake.verifier, connecting });
  if (!answer.ok) return fail(answer.why === "unavailable" ? "busy" : "exchange");

  switch (answer.data.outcome) {
    case "signed_in": {
      const res = go(returnTo ?? "/");
      setOwnSession(res, answer.data.token);
      return res;
    }
    case "known":
      return go(settingsAfter("known", provider));
    case "pending": {
      const res = go(connecting ? ADD_WAY_PATH : NEW_HERE_PATH);
      res.cookies.set(
        PENDING_WAY_COOKIE,
        encodePendingWay({ provider, pending: answer.data.pending, name: answer.data.name, returnTo }),
        cookieAttributes(PENDING_WAY_MAX_AGE_SECONDS),
      );
      return res;
    }
  }
}
