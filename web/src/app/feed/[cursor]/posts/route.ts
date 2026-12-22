// GET /feed/{cursor}/posts — one page of the home feed as JSON, for the list
// to append in place (`feed-posts.tsx`).
//
// A PATH AND NOT A QUERY, so every page of the feed is one cacheable answer;
// anonymous, so it is the same answer for everybody.

import { NextResponse } from "next/server";

import { fetchHomeFeed } from "../../../help/help-api";

const CACHE_SECONDS = 60;

export async function GET(_request: Request, { params }: { params: Promise<{ cursor: string }> }): Promise<NextResponse> {
  const { cursor } = await params;
  const page = await fetchHomeFeed(cursor);
  if (page === null) {
    return NextResponse.json({ error: { code: "unavailable", message: "No such page of the feed" } }, { status: 404 });
  }
  return NextResponse.json(page, { headers: { "cache-control": `public, max-age=0, s-maxage=${CACHE_SECONDS}` } });
}
