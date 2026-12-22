import type { MilestoneCounts } from "@openproduct/contracts";

import { PROGRESS_SEGMENT_LIMIT, milestoneProgress, progressSegments, usableCounts } from "./stage";

/** A product card's milestones (RD-5): a bar each, the shipped ones in the
 *  accent, and the same fact in words under them. Nothing to count, nothing
 *  drawn. */
export function MilestoneBars({ counts, short = false }: { counts: MilestoneCounts | null | undefined; /** Under a "Milestones" heading, which has said the word. */ short?: boolean }) {
  const usable = usableCounts(counts);
  if (!usable) return null;
  return (
    <div className="grid w-full gap-1.5" data-milestone-bars>
      <div aria-hidden="true" className="flex gap-1">
        {usable.total > PROGRESS_SEGMENT_LIMIT ? (
          <span className="h-[5px] flex-1 overflow-hidden rounded-[3px] bg-secondary">
            <span className="block h-full bg-primary" style={{ width: `${Math.round((usable.shipped / usable.total) * 100)}%` }} />
          </span>
        ) : (
          progressSegments(usable).map((done, index) => (
            <span key={index} className={`h-[5px] flex-1 rounded-[3px] ${done ? "bg-primary" : "bg-secondary"}`} />
          ))
        )}
      </div>
      <span className="text-[12px] text-muted-foreground">{milestoneProgress(usable)} {short ? "shipped" : "milestones shipped"}</span>
    </div>
  );
}
