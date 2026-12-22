// The mark's shapes and colors, apart from the component that draws them, so
// the icon route and the picture routes can read them without its JSX.

/**
 * The logo (RD-1, owner pick 2026-12-22): a teal rounded tile, a pair of
 * code brackets in white, and a gold ring between them. The header, the tab
 * icon, the PNG icons and the share pictures all read these.
 *
 * THE COLOURS ARE THE MARK'S OWN, not the theme's, so the mark is the same
 * picture on either ramp.
 */
export const MARK_SHAPES = {
  tile: "#0f7b6c",
  bracket: "#ffffff",
  ring: "#f5be4f",
  brackets: "M7.5 7.4L3.7 12l3.8 4.6M16.5 7.4L20.3 12l-3.8 4.6",
} as const;
