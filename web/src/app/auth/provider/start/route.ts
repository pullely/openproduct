// GET /auth/provider/start?provider=github|google[&connecting=1][&return_to=]
//
// Off to the provider. The gateway writes the address, because it knows this
// product's client id there; this route keeps the state and the verifier.
import { NextResponse, type NextRequest } from "next/server";

import { isSignInProvider } from "@openproduct/contracts";

import { HANDSHAKE_MAX_AGE_SECONDS, cookieAttributes, randomToken, s256Challenge, sanitizeReturnTo } from "../../auth";
import { HANDSHAKE_COOKIE, askStart, encodeHandshake, settingsAfter } from "../provider";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const query = new URL(request.url).searchParams;
  const provider = query.get("provider");
  if (!isSignInProvider(provider)) return NextResponse.redirect(new URL("/signin", request.url));
  const connecting = query.get("connecting") === "1";
  const state = randomToken();
  const verifier = randomToken();
  const answer = await askStart({ provider, state, codeChallenge: await s256Challenge(verifier) });
  if (!answer.ok) {
    return NextResponse.redirect(
      new URL(connecting ? settingsAfter("unavailable", provider) : "/?auth_error=unavailable", request.url),
    );
  }
  const res = NextResponse.redirect(answer.data.url);
  res.headers.set("cache-control", "no-store");
  res.cookies.set(
    HANDSHAKE_COOKIE,
    encodeHandshake({ provider, state, verifier, connecting, returnTo: sanitizeReturnTo(query.get("return_to")) }),
    cookieAttributes(HANDSHAKE_MAX_AGE_SECONDS),
  );
  return res;
}
