import type { ProductStage } from "@openproduct/contracts";

import { publicStage, PUBLIC_STAGE_LABEL } from "./stage";

const DOT = {
  idea: "border-muted-foreground bg-transparent",
  building: "border-tag-build bg-tag-build",
  production: "border-success bg-success",
} as const;

/** Where a product is, as a tag on its card and its page (RD-5): a word a
 *  reader looks at and never presses. The filter for it is behind Filters. */
export function StageTag({ stage }: { stage: ProductStage }) {
  const shown = publicStage(stage);
  return (
    <span data-stage-tag={shown} className="inline-flex items-center gap-[7px] whitespace-nowrap rounded-full bg-secondary px-[11px] py-[3px] text-[13px] font-semibold text-foreground">
      <span aria-hidden="true" className={`box-border h-2 w-2 rounded-full border-2 ${DOT[shown]}`} />
      {PUBLIC_STAGE_LABEL[shown]}
    </span>
  );
}
