import { isPublishedPost, postHeadline } from "../../../posts/blocks";
import { postKindOnShare } from "../../../posts/post-share-subject";
import { fetchProductPost } from "../../../posts/posts-api";
import { fetchPublicProfile, publicApiBase } from "../../../public-api";
import { ogLogoUrl } from "../../../ui/og";
import { itemCardResponse } from "../../item-card";
import { logoData } from "../../logo-data";

/** The picture of a post that carries none of its own (RD-4), cached as the
 *  product card is (`og/product/[slug]`). */
export const revalidate = 3600;

export async function generateStaticParams() {
  return [];
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const post = await fetchProductPost(id);
  if (!isPublishedPost(post)) return new Response("not found", { status: 404 });
  const profile = await fetchPublicProfile(post.product.slug);
  return itemCardResponse({
    product: post.product,
    logo: profile ? await logoData(ogLogoUrl(profile.media, publicApiBase())) : null,
    kind: postKindOnShare(post.kind),
    title: postHeadline(post),
    facts: "",
  });
}
