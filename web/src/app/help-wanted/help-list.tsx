"use client";

import * as React from "react";
import { ASK_TAGS, ASK_TAG_LABELS, type HelpItem, type HelpKind } from "@openproduct/contracts";

import { ASK_TAG_FILL } from "../[slug]/asks/asks-view";
import { HelpCard } from "../help/help-card";
import {
  HELP_EMPTY,
  HELP_NONE_MATCH,
  HELP_TIMES,
  NO_HELP_FILTERS,
  filterHelp,
  helpFiltersOn,
  helpFoundLine,
  productOfHash,
  type HelpFilters,
} from "../help/help-view";
import { BTN_SOFT, FOCUS } from "../ui/design-core";
import {
  CHIP,
  CHIP_CARD_OFF,
  CHIP_CARD_ON,
  CHIP_COUNT,
  CHIP_PAGE_OFF,
  CHIP_PAGE_ON,
  FILTER_LABEL,
  FILTER_PANEL,
  FILTER_ROW,
  SEARCH_FIELD,
  SEARCH_INPUT,
} from "../ui/filter-chip";
import { G_SEARCH, Glyph } from "../ui/glyph";
import { useAhead } from "../ui/use-ahead";

/** How many cards the page draws before the rest are added on the way down. */
const STEP = 30;

const KINDS: readonly { readonly kind: HelpKind | "all"; readonly label: string }[] = [
  { kind: "all", label: "All" },
  { kind: "ask", label: "Asks" },
  { kind: "poll", label: "Polls" },
  { kind: "seat", label: "Seats" },
];

function Chip({ on, onPress, children }: { on: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPress} className={`${CHIP} ${on ? CHIP_CARD_ON : CHIP_CARD_OFF} ${FOCUS}`}>
      {children}
    </button>
  );
}

/**
 * Help wanted's list (RD-3): the search box, the filters behind their button,
 * and one card to a row.
 *
 * EVERY ITEM IS ALREADY ON THE PAGE, so a filter is a choice about what is
 * drawn and answers at once. The server's own list is everything open, mixed
 * so no product has the top of it (`HELP_MIX`); a filter keeps that order.
 *
 * THE FILTERS ARE CLOSED UNTIL ASKED FOR (the owner's rule), and the button
 * says how many are on. A link can bring one product's items
 * (`/help-wanted#product-freeploy`, from "3 ways to help" on its card).
 */
export function HelpList({ items }: { items: readonly HelpItem[] }) {
  const [filters, setFilters] = React.useState<HelpFilters>(NO_HELP_FILTERS);
  const [open, setOpen] = React.useState(false);
  const [drawn, setDrawn] = React.useState(STEP);
  const end = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const read = () => {
      const product = productOfHash(window.location.hash);
      if (product && items.some((item) => item.product.slug === product)) setFilters({ ...NO_HELP_FILTERS, product });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [items]);

  const set = (change: Partial<HelpFilters>) => {
    setFilters((was) => ({ ...was, ...change }));
    setDrawn(STEP);
  };
  const clear = () => {
    setFilters(NO_HELP_FILTERS);
    setDrawn(STEP);
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  };
  const more = React.useCallback(() => setDrawn((was) => was + STEP), []);

  const found = filterHelp(items, filters);
  const on = helpFiltersOn(filters);
  const narrowed = on > 0 || filters.query.trim() !== "";
  const products = [...new Set(items.map((item) => item.product.slug))].sort();
  useAhead(end, found.length > drawn, more);

  if (items.length === 0) {
    return <p className="m-0 rounded-[16px] border border-dashed border-border-strong px-5 py-10 text-center text-muted-foreground">{HELP_EMPTY}</p>;
  }

  return (
    <div>
      <div className="mb-[22px] flex items-center gap-2.5" data-help-toolbar>
        <div role="search" className={SEARCH_FIELD}>
          <Glyph d={G_SEARCH} size={16} className="text-muted-foreground" />
          <label htmlFor="help-search" className="sr-only">
            Search help wanted
          </label>
          <input
            id="help-search"
            type="search"
            value={filters.query}
            onChange={(event) => set({ query: event.target.value })}
            placeholder="Search asks, polls and seats"
            autoComplete="off"
            className={SEARCH_INPUT}
          />
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="help-filters"
          data-help-filters
          onClick={() => setOpen((was) => !was)}
          className={`${CHIP} ${open || on > 0 ? CHIP_PAGE_ON : CHIP_PAGE_OFF} ${FOCUS}`}
        >
          Filters
          {on > 0 ? <span className={CHIP_COUNT}>{on}</span> : null}
        </button>
      </div>

      <div id="help-filters" hidden={!open} className={open ? FILTER_PANEL : undefined}>
        <div role="group" aria-label="Show" className={FILTER_ROW}>
          <span className={FILTER_LABEL}>Show</span>
          {KINDS.map(({ kind, label }) => (
            <Chip key={kind} on={filters.kind === kind} onPress={() => set({ kind })}>
              {label}
              <span className={CHIP_COUNT}>{kind === "all" ? items.length : items.filter((item) => item.kind === kind).length}</span>
            </Chip>
          ))}
        </div>
        <div role="group" aria-label="I can help with" className={FILTER_ROW}>
          <span className={FILTER_LABEL}>I can help with</span>
          <Chip on={filters.tag === "any"} onPress={() => set({ tag: "any" })}>
            Anything
          </Chip>
          {ASK_TAGS.map((tag) => (
            <Chip key={tag} on={filters.tag === tag} onPress={() => set({ tag })}>
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${ASK_TAG_FILL[tag]}`} />
              {ASK_TAG_LABELS[tag]}
            </Chip>
          ))}
        </div>
        <div className={FILTER_ROW}>
          <span className={FILTER_LABEL}>I have</span>
          {HELP_TIMES.map((time) => (
            <Chip key={time} on={filters.time === time} onPress={() => set({ time })}>
              {time === 0 ? "Any time" : `${time} min`}
            </Chip>
          ))}
          <label className="ml-auto max-sm:ml-0 max-sm:w-full">
            <span className="sr-only">Product</span>
            <select
              value={filters.product}
              onChange={(event) => set({ product: event.target.value })}
              className={`min-h-[40px] max-w-full rounded-full border-0 bg-secondary px-3.5 text-[14px] font-medium text-foreground max-sm:min-h-[44px] max-sm:w-full ${FOCUS}`}
            >
              <option value="any">Every product</option>
              {products.map((slug) => (
                <option key={slug}>{slug}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <p role="status" className="m-0 mb-3.5 flex min-h-[24px] items-center gap-2 text-[13px] text-muted-foreground" data-help-found>
        {helpFoundLine(found.length)}
        {narrowed ? (
          <button type="button" onClick={clear} className={`tap min-h-[24px] cursor-pointer border-0 bg-transparent p-0 text-[14px] font-semibold text-foreground underline underline-offset-[3px] ${FOCUS}`}>
            Clear filters
          </button>
        ) : null}
      </p>

      {found.length > 0 ? (
        <ul className="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-4 p-0" data-help-items>
          {found.slice(0, drawn).map((item) => (
            <li key={item.id}>
              <HelpCard item={item} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 rounded-[16px] border border-dashed border-border-strong px-5 py-10 text-center text-muted-foreground">{HELP_NONE_MATCH}</p>
      )}
      {found.length > drawn ? (
        <div ref={end} className="flex justify-center pt-4">
          <button type="button" onClick={more} className={`${BTN_SOFT} cursor-pointer border-0 ${FOCUS}`}>
            Show more
          </button>
        </div>
      ) : null}
    </div>
  );
}
