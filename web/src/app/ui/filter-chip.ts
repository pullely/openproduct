// The section pages' filter controls (RD-3, RD-5): one spelling for Products,
// whose filters are addresses, and Help wanted, whose filters are buttons.

export const SEARCH_FIELD =
  "flex h-[44px] min-w-0 flex-[0_1_360px] items-center gap-2.5 rounded-full border border-border bg-card px-4 focus-within:outline focus-within:outline-2 focus-within:outline-ring max-sm:flex-1";
export const SEARCH_INPUT =
  "h-full w-full min-w-0 border-0 bg-transparent p-0 text-[16px] text-foreground outline-none placeholder:text-muted-foreground";

export const CHIP =
  "inline-flex min-h-[40px] cursor-pointer items-center gap-[7px] whitespace-nowrap rounded-full border-0 bg-transparent px-3.5 text-[14px] text-foreground no-underline max-sm:min-h-[44px]";
/** On the page itself, beside the search box. */
export const CHIP_PAGE_ON = "bg-page-fill font-semibold";
export const CHIP_PAGE_OFF = "font-medium hover:bg-page-hover";
/** Inside the filter panel, which is a card. */
export const CHIP_CARD_ON = "bg-secondary font-semibold";
export const CHIP_CARD_OFF = "font-medium hover:bg-well";
export const CHIP_COUNT = "text-[12px] font-normal text-muted-foreground";

export const FILTER_PANEL = "mb-3.5 rounded-[16px] border border-border bg-card px-[18px] pb-0.5 pt-3.5";
export const FILTER_ROW = "mb-3 flex flex-wrap items-center gap-1.5";
export const FILTER_LABEL = "w-[104px] text-[13px] font-medium text-muted-foreground max-sm:w-full";
