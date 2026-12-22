import { FOCUS } from "../ui/design";
import { CHIP, CHIP_CARD_OFF, CHIP_CARD_ON, CHIP_COUNT, FILTER_LABEL, FILTER_PANEL, FILTER_ROW } from "../ui/filter-chip";
import { AppLink } from "../ui/link";
import {
  PRODUCT_STAGE_FILTERS,
  PRODUCT_STAGE_FILTER_LABEL,
  productsPath,
  type ProductSort,
  type ProductStageCounts,
  type ProductStageFilter,
} from "./products";

/**
 * The Stage filter, inside the panel the Filters button opens (RD-5). On a
 * card the stage is only a tag; this is the one place it can be picked.
 *
 * Each stage is an address of its own (`/products/stage/…`), so a filtered
 * list can be linked to, is one cacheable page and works without script.
 */
export function StageFilter({ current, sort, counts }: { current: ProductStageFilter; sort: ProductSort; counts: ProductStageCounts | null }) {
  return (
    <nav aria-label="Product stages" data-product-stages className={FILTER_PANEL}>
      <div className={FILTER_ROW}>
        <span className={FILTER_LABEL}>Stage</span>
        {PRODUCT_STAGE_FILTERS.map((stage) => {
          const on = stage === current;
          return (
            <AppLink
              key={stage}
              href={productsPath(sort, stage)}
              scroll={false}
              {...(on ? { "aria-current": "page" as const } : {})}
              data-product-stage-option={stage}
              className={`${CHIP} ${on ? CHIP_CARD_ON : CHIP_CARD_OFF} ${FOCUS}`}
            >
              {PRODUCT_STAGE_FILTER_LABEL[stage]}
              {counts === null ? null : <span className={CHIP_COUNT}>{counts[stage]}</span>}
            </AppLink>
          );
        })}
      </div>
    </nav>
  );
}
