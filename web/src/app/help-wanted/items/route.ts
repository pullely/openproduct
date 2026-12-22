// `GET /help-wanted/items` — everything open, as the pages read it (RD-3).
//
// For a pop-up that has just been answered and wants to offer the next one.
// Anonymous and the same bytes for everybody (I6), cached as long as the
// page itself.

import { NextResponse } from "next/server";
import { fetchHelp } from "../../help/help-api";

export async function GET(): Promise<NextResponse> {
  const items = await fetchHelp();
  if (items === null) return NextResponse.json({ error: { message: "The list could not be read" } }, { status: 503, headers: { "cache-control": "no-store" } });
  return NextResponse.json({ items }, { headers: { "cache-control": "public, max-age=0, s-maxage=60" } });
}
