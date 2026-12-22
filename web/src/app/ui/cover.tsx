import type { MediaThumbnail } from "@openproduct/contracts";
import { mediaPath } from "@openproduct/contracts";

import { publicApiBase } from "../public-api";
import { ProductTile } from "./product-tile";

/**
 * A product's picture, 16 by 9, cropped from the top (RD-5): the one its
 * makers chose, or the screenshot the sweep took. Without one the logo stands
 * in the same box, so a list of cards keeps its shape.
 *
 * DECORATION on a card, where the name beside it is the link; a page that
 * shows it for itself passes the maker's own words as `alt`.
 */
export function Cover({
  slug,
  cover,
  logo,
  eager = false,
  alt = "",
  className = "",
}: {
  slug: string;
  cover: MediaThumbnail | null;
  logo: MediaThumbnail | null;
  /** The first picture on a page is fetched at once; the rest as they near. */
  eager?: boolean;
  alt?: string;
  className?: string;
}) {
  const base = publicApiBase().replace(/\/+$/, "");
  const at = (width: 400 | 800 | 1600) => `${base}${cover!.width > width ? mediaPath(cover!.ref, width) : mediaPath(cover!.ref)}`;
  return (
    <div data-cover={cover ? "picture" : "logo"} className={`aspect-video overflow-hidden bg-secondary ${cover ? "" : "grid place-items-center"} ${className}`}>
      {cover ? (
        <img
          src={at(800)}
          srcSet={cover.width > 800 ? `${at(400)} 400w, ${at(800)} 800w, ${at(1600)} 1600w` : undefined}
          sizes="(max-width: 640px) 94vw, 400px"
          alt={alt}
          width={cover.width}
          height={cover.height}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : undefined}
          decoding="async"
          className="block h-full w-full object-cover object-top"
        />
      ) : (
        <ProductTile slug={slug} thumbnail={logo} size={84} />
      )}
    </div>
  );
}
