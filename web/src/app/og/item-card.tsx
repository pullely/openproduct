import { ImageResponse } from "next/og";
import { hueFor, initialsOf } from "../feed/tile";
import { OG_CACHE_CONTROL, OG_HEIGHT, OG_WIDTH, oklchToHex } from "../ui/og";

/**
 * The picture a shared ask, poll, seat or post carries (RD-3).
 *
 * THE SAME CARD THE SHARE POP-UP DRAWS (`ui/share-dialog.tsx`): the product
 * and what this is, the title, and one line of facts, on the dark ground. So
 * what a reader approved in the preview is what LinkedIn and X show.
 *
 * Drawn by satori, under `og/card.tsx`'s rules: hex colours, explicit flex,
 * inline styles, and a logo whose bytes were read before the render.
 */
export interface ItemCard {
  readonly product: { readonly slug: string; readonly name: string };
  readonly logo: string | null;
  readonly kind: string;
  readonly title: string;
  readonly facts: string;
}

/** Three lines at this size; a longer title ends in an ellipsis. */
const TITLE_MAX = 118;

export function itemCardResponse(card: ItemCard): ImageResponse {
  const hue = hueFor(card.product.slug);
  const title = card.title.length > TITLE_MAX ? `${card.title.slice(0, TITLE_MAX - 1).trimEnd()}…` : card.title;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0f1722",
          color: "#ffffff",
          padding: 84,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 32 }}>
            {card.logo ? (
              <div style={{ display: "flex", width: 76, height: 76, borderRadius: 18, overflow: "hidden", background: "#ffffff", marginRight: 22 }}>
                <img src={card.logo} width={76} height={76} alt="" style={{ objectFit: "contain" }} />
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 76,
                  height: 76,
                  borderRadius: 18,
                  marginRight: 22,
                  fontSize: 30,
                  background: oklchToHex(0.8, 0.099, hue),
                  color: oklchToHex(0.41, 0.069, hue),
                }}
              >
                {initialsOf(card.product.slug)}
              </div>
            )}
            {`${card.product.name} · ${card.kind}`}
          </div>
          <div style={{ display: "flex", marginTop: 48, fontSize: title.length > 70 ? 54 : 64, lineHeight: 1.2, letterSpacing: -1 }}>{title}</div>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#c5ced8" }}>{card.facts ? `${card.facts} · openproduct.live` : "openproduct.live"}</div>
      </div>
    ),
    { width: OG_WIDTH, height: OG_HEIGHT, headers: { "cache-control": OG_CACHE_CONTROL } },
  );
}
