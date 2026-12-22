// What a share of a post says and shows (RD-3, RD-4). Pure.

import { productPostPagePath, mediaPath, type MediaThumbnail, type ProductPostKind, type PublicProductPost } from "@openproduct/contracts";
import { publicApiBase } from "../public-api";
import type { ShareSubject } from "../ui/share-subject";
import { postHeadline } from "./blocks";

const KIND_ON_SHARE: Readonly<Record<ProductPostKind, string>> = {
  feature: "New feature",
  version: "Release",
  idea: "Idea",
  seat: "Open seat",
  demo: "Demo",
};

export function postKindOnShare(kind: ProductPostKind): string {
  return KIND_ON_SHARE[kind];
}

/** A picture at the width a page draws it: a standard width below the
 *  original's, or the original when it is smaller than that. */
export function pictureSrc(image: MediaThumbnail, width: 400 | 800 | 1600): string {
  const base = publicApiBase().replace(/\/+$/, "");
  return `${base}${image.width > width ? mediaPath(image.ref, width) : mediaPath(image.ref)}`;
}

export function postShare(post: PublicProductPost): ShareSubject {
  const title = post.kind === "version" ? `${post.product.name} ${postHeadline(post)} is out` : postHeadline(post);
  return {
    path: productPostPagePath(post.product.slug, post.id),
    product: post.product,
    what: "post",
    kind: postKindOnShare(post.kind),
    title,
    text: `${post.product.name}: ${title}`,
    facts: "",
    image: post.image ? { src: pictureSrc(post.image, 800), alt: post.image.alt } : null,
  };
}
