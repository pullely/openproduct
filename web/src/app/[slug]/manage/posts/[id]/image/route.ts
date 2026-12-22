// POST /{slug}/manage/posts/{id}/image?alt=… — put the one picture on a
// product's post; DELETE takes it off (RD-4).
//
// THE BYTES PASS THROUGH TO THE GATEWAY, which is where a picture is opened,
// measured and refused (`gateway/src/media.ts`); nothing here reads them. What
// this route adds is who is asking: the session cookie becomes the crew
// member's own token, and the slug becomes the listing they are crew of.

import { NextResponse, type NextRequest } from "next/server";
import { MEDIA_MAX_BYTES, MEDIA_REFUSALS, PRODUCT_POST_ID_RE } from "@openproduct/contracts";

import { handlePostImage } from "../../../../../posts/crew-handler";
import { crewCall, notFound, respond } from "../../../../../posts/crew-route";

type Context = { params: Promise<{ slug: string; id: string }> };

const tooLarge = () =>
  NextResponse.json(
    { error: { code: "payload_too_large", message: MEDIA_REFUSALS.payload_too_large } },
    { status: 413, headers: { "cache-control": "no-store" } },
  );

export async function POST(request: NextRequest, { params }: Context): Promise<NextResponse> {
  const { id } = await params;
  const call = await crewCall(request, params, { body: false });
  if (!call || !PRODUCT_POST_ID_RE.test(id)) return notFound();
  if (Number(request.headers.get("content-length") ?? 0) > MEDIA_MAX_BYTES) return tooLarge();
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MEDIA_MAX_BYTES) return tooLarge();
  const alt = request.nextUrl.searchParams.get("alt") ?? "";
  const type = request.headers.get("content-type") ?? "application/octet-stream";
  return respond(request, await handlePostImage({ ...call, json: true }, id, { bytes, type, alt }));
}

export async function DELETE(request: NextRequest, { params }: Context): Promise<NextResponse> {
  const { id } = await params;
  const call = await crewCall(request, params, { body: false });
  return call && PRODUCT_POST_ID_RE.test(id) ? respond(request, await handlePostImage({ ...call, json: true }, id, null)) : notFound();
}
