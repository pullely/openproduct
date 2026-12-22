import { ImageResponse } from "next/og";
import { MARK_SHAPES } from "./mark-shapes";

/**
 * The logo as a PNG, for the places a browser or a phone will not take an
 * SVG: `/favicon.ico`, the home-screen icon and the web manifest's icons.
 *
 * The same shapes as `logomark.tsx`, from the same constants. `rounded` is
 * the tile's own 6-unit corner. A home-screen icon is square: the phone cuts
 * its own corner, and a rounded one inside it shows the page's colour at the
 * edges.
 */
export function markImage(size: number, rounded = true): ImageResponse {
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: size, height: size }}>
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect width="24" height="24" rx={rounded ? 6 : 0} fill={MARK_SHAPES.tile} />
          <path d={MARK_SHAPES.brackets} stroke={MARK_SHAPES.bracket} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="2.6" stroke={MARK_SHAPES.ring} strokeWidth="2.2" />
        </svg>
      </div>
    ),
    {
      width: size,
      height: size,
      headers: { "cache-control": "public, max-age=86400" },
    },
  );
}
