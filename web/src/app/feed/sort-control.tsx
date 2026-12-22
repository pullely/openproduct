import { FOCUS } from "../ui/design";
import { AppLink } from "../ui/link";
import {
  DEFAULT_PRODUCT_STAGE,
  PRODUCT_SORTS,
  PRODUCT_SORT_LABEL,
  productsPath,
  type ProductSort,
  type ProductStageFilter,
} from "./products";

/**
 * The list's order, as three segments. Each is an address (`/products/by/…`),
 * so an order can be linked to and works without script; the page asks for
 * the other two ahead of a press (`shell/warm-sections.tsx`), so a press is instant.
 */
export function SortControl({ current, stage = DEFAULT_PRODUCT_STAGE }: { current: ProductSort; stage?: ProductStageFilter }) {
  return (
    <nav aria-label="Sort" data-product-sort className="flex shrink-0 rounded-full bg-page-fill p-[3px] max-sm:w-full">
      {PRODUCT_SORTS.map((sort) => {
        const on = sort === current;
        return (
          <AppLink
            key={sort}
            href={productsPath(sort, stage)}
            scroll={false}
            aria-current={on ? "page" : undefined}
            data-product-sort-option={sort}
            data-warm=""
            className={`inline-flex min-h-[36px] items-center justify-center whitespace-nowrap rounded-full px-3.5 text-[14px] text-foreground no-underline max-sm:min-h-[44px] max-sm:flex-1 max-sm:px-[11px] ${
              on ? "bg-card font-semibold" : "font-medium hover:bg-page-hover"
            } ${FOCUS}`}
          >
            {PRODUCT_SORT_LABEL[sort]}
          </AppLink>
        );
      })}
    </nav>
  );
}
