/**
 * The logo (RD-1, owner pick 2026-12-22): a teal rounded tile, a pair of
 * code brackets in white, and a gold ring between them.
 *
 * Drawn inline so the header's brand block is one paint with no extra
 * request, and the same shapes the tab icon wears (`app/icon.svg/route.ts`)
 * and the PNG icons are drawn from (`shell/mark-image.tsx`). `MARK_SHAPES`
 * is the one place they are written down.
 *
 * THE COLOURS ARE THE MARK'S OWN, not the theme's, so the mark is the same
 * picture on either ramp.
 *
 * `className` is for a size that depends on the viewport: a CSS width and
 * height take precedence over the `size` attributes, which stay as the size
 * before the stylesheet lands.
 */
export const MARK_SHAPES = {
  tile: "#0f7b6c",
  bracket: "#ffffff",
  ring: "#f5be4f",
  brackets: "M7.5 7.4L3.7 12l3.8 4.6M16.5 7.4L20.3 12l-3.8 4.6",
} as const;

export function Logomark({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      <rect width="24" height="24" rx="6" fill={MARK_SHAPES.tile} />
      <path d={MARK_SHAPES.brackets} stroke={MARK_SHAPES.bracket} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.6" stroke={MARK_SHAPES.ring} strokeWidth="2.2" />
    </svg>
  );
}
