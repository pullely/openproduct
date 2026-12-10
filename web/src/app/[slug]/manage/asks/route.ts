// /{slug}/manage/asks (openproduct host) — a product's asks, for its crew
// (openproduct-asks AK-1).
//
// An ask is one-off help the crew asks for; the replies to it are the crew's
// alone and are never in a public document.
//
//   GET                                   → every ask, with its real counts
//   GET   ?ask=ask_…                      → that ask and what people wrote back
//   POST  intent = create | update | close | decide
//                                         → 303 back for a form, JSON for
//                                           `accept: application/json`
//
// Fields: `intent`, `ask` (ask_…), the ask's words, and for a decision
// `reply` (arp_…) and `decision` (accept | thank | pass). The workspace and
// listing ids are never fields (`posts/crew-handler.ts`). `no-store`, always.
import type { NextRequest, NextResponse } from "next/server";

import { handleAskWrite, handleAsksRead } from "../../../posts/crew-handler";
import { crewCall, notFound, respond } from "../../../posts/crew-route";

type Context = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, { params }: Context): Promise<NextResponse> {
  const call = await crewCall(request, params, { body: false });
  return call ? respond(request, await handleAsksRead(call)) : notFound();
}

export async function POST(request: NextRequest, { params }: Context): Promise<NextResponse> {
  const call = await crewCall(request, params, { body: true });
  return call ? respond(request, await handleAskWrite(call)) : notFound();
}
