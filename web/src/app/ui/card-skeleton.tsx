import { Shimmer } from "./skeleton";

/** A feed or help card while its words are on the way (RD-6): the card's own
 *  frame and the room its lines will need, so nothing jumps when it comes. */
export function CardSkeleton({ picture = false }: { picture?: boolean }) {
  return (
    <div aria-hidden="true" data-card-skeleton className="grid gap-4 rounded-[16px] border border-border bg-card px-4 py-[18px]">
      <div className="flex items-center gap-3">
        <Shimmer className="h-[44px] w-[44px] shrink-0 !rounded-[11px]" />
        <span className="grid flex-1 gap-2">
          <Shimmer className="h-3.5 w-[34%]" />
          <Shimmer className="h-3 w-[20%]" />
        </span>
      </div>
      <Shimmer className="h-4 w-[62%]" />
      <Shimmer className="h-3.5 w-[92%]" />
      {picture ? <Shimmer className="aspect-video w-full !rounded-[12px]" /> : <Shimmer className="h-3.5 w-[74%]" />}
    </div>
  );
}
