import { MARK_SHAPES } from "./mark-shapes";

/**
 * The logo, inline: one paint with no extra request.
 *
 * `className` is for a size that depends on the viewport: a CSS width and
 * height take precedence over the `size` attributes, which stay as the size
 * before the stylesheet lands.
 */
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
