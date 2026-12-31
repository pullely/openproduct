// POST /me/sign-in/remove: take one way in out of the asker's account.
import { NextResponse, type NextRequest } from "next/server";

import { isSignInProvider } from "@openproduct/contracts";

import { SESSION_COOKIE, decodeSession } from "../../../auth/auth";
import { settingsAfter } from "../../../auth/provider/provider";
import { sameOriginPost } from "../../pending";
import { signInFor } from "../../section";
import { removeSignInWay } from "../../sign-in-api";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!sameOriginPost(request)) return new NextResponse("Forbidden", { status: 403, headers: { "cache-control": "no-store" } });
  const to = (path: string): NextResponse => NextResponse.redirect(new URL(path, request.url), 303);
  const session = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return to(signInFor("/me/settings"));
  const provider = (await request.formData()).get("provider");
  if (!isSignInProvider(provider)) return to("/me/settings#account");
  const result = await removeSignInWay(session.accessToken, provider);
  if (result.kind === "unauthorized") return to(signInFor("/me/settings"));
  if (result.kind === "unavailable") return to(settingsAfter("unavailable", provider));
  return to(settingsAfter(result.data.removed ? "removed" : "kept", provider));
}
