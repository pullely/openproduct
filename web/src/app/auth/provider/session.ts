// The cookies a provider sign-in ends in: the same two the password door sets
// (`auth/password/route.ts`), for the same kind of session.

import type { NextResponse } from "next/server";

import {
  SESSION_COOKIE,
  SESSION_HINT_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  cookieAttributes,
  encodeSession,
  hintAttributes,
} from "../auth";

export function setOwnSession(res: NextResponse, token: string): void {
  res.cookies.set(
    SESSION_COOKIE,
    encodeSession({
      // Filled in by `/auth/session` on the next paint, as for the password door.
      subjectId: "",
      displayName: null,
      accessToken: token,
      expiresAt: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
      kind: "openproduct",
    }),
    cookieAttributes(SESSION_MAX_AGE_SECONDS),
  );
  res.cookies.set(SESSION_HINT_COOKIE, "1", hintAttributes(SESSION_MAX_AGE_SECONDS));
}
