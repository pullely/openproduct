// The redesign's line glyphs (RD-1): one 24-unit path each, drawn at a stroke
// of 2 in the ink of whatever they sit in.
//
// A PATH PER EXPORT, for the reason `icons.tsx` gives: a client bundle keeps
// only the glyphs it names. Every glyph is `aria-hidden`; the control or the
// words beside it carry the name.

export const G_CHECK = "M5 12l5 5 9-10";
export const G_ARROW = "M5 12h14M13 6l6 6-6 6";
export const G_BACK = "M19 12H5M11 6l-6 6 6 6";
export const G_OUT = "M7 17L17 7M9 7h8v8";
export const G_CLOSE = "M6 6l12 12M18 6L6 18";
export const G_SEARCH = "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4";
export const G_COMMENT = "M4 5h16v11H8l-4 4z";
export const G_SHARE = "M12 15V4M8 8l4-4 4 4M5 13v7h14v-7";
export const G_LOCK = "M6 11h12v9H6zM8 11V8a4 4 0 018 0v3";
export const G_CLOCK = "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2";
export const G_PEOPLE = "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M16 3.5a4 4 0 010 7M18 14a7 7 0 014 7";
export const G_GIFT = "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7S9 2 7 4s5 3 5 3 3-5 5-3-5 3-5 3";
export const G_POLL = "M5 20V10M12 20V4M19 20v-7";
export const G_IMAGE = "M4 5h16v14H4zM8.5 11a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM20 15l-5-5-9 9";
export const G_UP = "M6 15l6-6 6 6";
export const G_SAVE = "M6 4h12v16l-6-4-6 4z";
export const G_GLOBE = "M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18";
export const G_CODE = "M8 7l-5 5 5 5M16 7l5 5-5 5";
export const G_GRID = "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z";

export function Glyph({ d, size = 18, className = "" }: { d: string; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      <path d={d} />
    </svg>
  );
}
