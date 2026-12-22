// The two columns of a section's page (RD-2): its list, and the cards beside
// it past 1100px. Strings alone, so the shell can draw the same shape in grey
// before the page arrives (`shell/pending-page.tsx`) without its cards.

export const SECTION_COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_280px] items-start gap-8 max-[1100px]:grid-cols-[minmax(0,1fr)]";
export const SECTION_ASIDE = "grid min-w-0 gap-3 max-[1100px]:hidden";
