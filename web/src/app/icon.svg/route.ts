import { MARK_SHAPES } from "../shell/mark-shapes";

/**
 * openproduct's own browser-tab mark: the header's logo, from the same
 * shapes (`shell/logomark.tsx`).
 *
 * The tile is its own ground, so the mark reads on a light tab strip and a
 * dark one without answering the browser's scheme. The layout's `icons`
 * metadata points here.
 */
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img" aria-label="openproduct" fill="none">
  <rect width="24" height="24" rx="6" fill="${MARK_SHAPES.tile}"/>
  <path d="${MARK_SHAPES.brackets}" stroke="${MARK_SHAPES.bracket}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="12" cy="12" r="2.6" stroke="${MARK_SHAPES.ring}" stroke-width="2.2"/>
</svg>
`;

export function GET(): Response {
  return new Response(MARK, {
    headers: {
      "content-type": "image/svg+xml",
      "cache-control": "public, max-age=86400",
    },
  });
}
