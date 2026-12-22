"use client";

import * as React from "react";
import { cataloguePagePath, type PublicProfileCard } from "@openproduct/contracts";

import { BTN_SOFT, EMPTY_NOTE, FOCUS } from "../ui/design";
import { CHIP, CHIP_COUNT, CHIP_PAGE_OFF, CHIP_PAGE_ON, SEARCH_FIELD, SEARCH_INPUT } from "../ui/filter-chip";
import { G_SEARCH, Glyph } from "../ui/glyph";
import { AppLink } from "../ui/link";
import { useAhead } from "../ui/use-ahead";
import { PRODUCT_LIST, ProductCard } from "./product-card";
import {
  PRODUCTS_EMPTY,
  PRODUCTS_MORE_FAILED,
  PRODUCTS_MORE_LABEL,
  PRODUCTS_MORE_LOADING,
  PRODUCTS_NONE_MATCH,
  matchesProductQuery,
} from "./products";

/**
 * The list of products under the title (RD-5): the search box, the Filters
 * button, the order, and one card to a row.
 *
 * A PROGRESSIVE LAYER OVER A SERVER RENDER. The page is one document with
 * the catalogue's first page in it, the same bytes for every visitor (I6):
 * this component's server render IS that list. In the browser it adds —
 *
 *   SEARCH   typing narrows the cards the page holds (`matchesProductQuery`).
 *            The field is also a plain form to `/search`, so Enter, or a
 *            reader with no JavaScript, reaches the search that reads the
 *            whole catalogue.
 *   FILTERS  the button opens the Stage panel. It is closed until asked for
 *            (the owner's rule), open on an address that is already a stage.
 *            Its links are in the document either way.
 *   MORE     the next page of the catalogue is added before the reader gets
 *            to the end (`use-ahead.ts`). *Show more* is a LINK to
 *            `/products/{cursor}`, the page a crawler follows.
 *
 * NOTHING PERSONAL. The reads are anonymous; each card's Follow resolves its
 * own state from the overlay, as the server-rendered ones do.
 */

/** Whether this tab's reader has the panel open: picking a stage is a
 *  navigation, and the panel they are working in stays where it was. */
let panelOpen = false;

export function ProductList({
  cards,
  next = null,
  returnTo,
  sort,
  filter,
  filtered = false,
}: {
  cards: readonly PublicProfileCard[];
  next?: string | null;
  returnTo: string;
  sort?: React.ReactNode;
  /** The Stage panel. */
  filter?: React.ReactNode;
  /** Whether the address already picks a stage. */
  filtered?: boolean;
}) {
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(filtered || panelOpen);
  const [more, setMore] = React.useState<PublicProfileCard[]>([]);
  const [cursor, setCursor] = React.useState<string | null>(next);
  const [state, setState] = React.useState<"idle" | "loading" | "failed">("idle");
  const end = React.useRef<HTMLElement>(null);
  const held = React.useMemo(() => [...cards, ...more], [cards, more]);
  const shown = held.filter((card) => matchesProductQuery(card, query));
  const searching = query.trim().length > 0;

  const readMore = React.useCallback(() => {
    if (cursor === null) return;
    setState("loading");
    fetch(`/api/builds/${encodeURIComponent(cursor)}`, { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((page: { builds?: PublicProfileCard[]; next?: unknown }) => {
        setMore((appended) => {
          const seen = new Set([...cards, ...appended].map((card) => card.slug));
          return [...appended, ...(page.builds ?? []).filter((card) => !seen.has(card.slug))];
        });
        setCursor(typeof page.next === "string" && page.next.length > 0 ? page.next : null);
        setState("idle");
      })
      .catch(() => setState("failed"));
  }, [cursor, cards]);
  useAhead(end, cursor !== null && state === "idle" && !searching, readMore);

  return (
    <section aria-label="Products" className="min-w-0">
      <div className="mb-[22px] flex flex-wrap items-center gap-x-3 gap-y-2.5" data-products-toolbar>
        <form role="search" action="/search" method="get" className={SEARCH_FIELD}>
          <Glyph d={G_SEARCH} size={16} className="text-muted-foreground" />
          <label htmlFor="products-search" className="sr-only">
            Search products
          </label>
          <input
            id="products-search"
            type="search"
            name="q"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products"
            autoComplete="off"
            className={SEARCH_INPUT}
          />
        </form>
        {filter ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls="products-filters"
            data-products-filters
            onClick={() => {
              panelOpen = !open;
              setOpen(!open);
            }}
            className={`${CHIP} ${open || filtered ? CHIP_PAGE_ON : CHIP_PAGE_OFF} ${FOCUS}`}
          >
            Filters
            {filtered ? <span className={CHIP_COUNT}>1</span> : null}
          </button>
        ) : null}
        <div className="sm:ml-auto max-sm:w-full">{sort}</div>
      </div>
      {filter ? (
        <div id="products-filters" hidden={!open}>
          {filter}
        </div>
      ) : null}
      {shown.length > 0 ? (
        <ul className={PRODUCT_LIST} data-product-cards>
          {shown.map((card, index) => (
            <ProductCard key={card.slug} card={card} returnTo={returnTo} eager={index === 0} />
          ))}
        </ul>
      ) : (
        <p className={EMPTY_NOTE} role={searching ? "status" : undefined}>
          {searching || filtered ? PRODUCTS_NONE_MATCH : PRODUCTS_EMPTY}
        </p>
      )}
      {cursor !== null ? (
        <nav ref={end} aria-label="More products" className="flex min-h-[44px] flex-wrap items-center justify-center gap-3 pt-6">
          {state !== "idle" ? (
            <span role="status" className="text-[13px] text-muted-foreground">
              {state === "loading" ? PRODUCTS_MORE_LOADING : PRODUCTS_MORE_FAILED}
            </span>
          ) : null}
          <AppLink
            href={cataloguePagePath(cursor)}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (state !== "loading") readMore();
            }}
            data-catalogue-next
            aria-busy={state === "loading" ? true : undefined}
            className={`${BTN_SOFT} ${FOCUS}`}
          >
            {PRODUCTS_MORE_LABEL}
          </AppLink>
        </nav>
      ) : null}
    </section>
  );
}
