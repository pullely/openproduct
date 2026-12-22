"use client";

import * as React from "react";

import { SECTION_ASIDE, SECTION_COLUMNS } from "../feed/side-columns";
import { CardSkeleton } from "../ui/card-skeleton";
import { SECTION_PAGE } from "../ui/design-core";
import { idleNavigation, navigationState, subscribeNavigation } from "../ui/navigation";
import { Shimmer } from "../ui/skeleton";
import { PENDING_AFTER_MS, pendingShape, type PendingShape } from "./pending-shape";

/**
 * The page a reader asked for, in grey, while it is on its way (RD-6).
 *
 * MOST MOVES NEVER SHOW THIS. The other tabs are read while the page sits
 * idle (`warm-sections.tsx`) and a product's page from the moment somebody
 * points at it, so the page itself is there at the press. This is for the
 * move that was not read ahead: after a tenth of a second the old page gives
 * way to the shape of the new one, so a press never looks lost.
 *
 * OVER THE PAGE, NOT IN PLACE OF IT. Taking the old page out would shorten
 * the document, the browser would clamp the scroll position to what is left,
 * and that is the position it stores for the way back. So the old page stays
 * where it is and this covers its column.
 *
 * NOT `loading.tsx`: a boundary round a route that can answer 404 makes it
 * answer 200 instead (`not-found-status.test.ts`), and on a static page it
 * puts the fallback in the HTML.
 */
export function PendingPage() {
  const nav = React.useSyncExternalStore(subscribeNavigation, navigationState, idleNavigation);
  const [shape, setShape] = React.useState<PendingShape | null>(null);
  React.useEffect(() => {
    if (!nav.loading || nav.href === null) {
      setShape(null);
      return;
    }
    const next = pendingShape(nav.href);
    if (next === null) return;
    const timer = setTimeout(() => setShape(next), PENDING_AFTER_MS);
    return () => clearTimeout(timer);
  }, [nav.loading, nav.href, nav.sequence]);
  if (shape === null) return null;
  return (
    <div data-pending-page={shape} className="absolute inset-0 z-30 bg-background">
      <div className="sticky top-[60px] max-h-[calc(100dvh-60px)] overflow-hidden max-sm:top-[68px]">
        <p role="status" className="sr-only">
          Loading
        </p>
        <div className={SECTION_PAGE} aria-hidden="true">
          {shape === "product" ? <Shimmer className="h-[230px] w-full !rounded-[16px]" /> : shape === "feed" ? null : <Shimmer className="h-9 w-[210px]" />}
          <div className={SECTION_COLUMNS}>
            <div className="grid gap-3">
              {[0, 1, 2].map((row) => (
                <CardSkeleton key={row} picture={shape === "products" || (shape === "feed" && row === 0)} />
              ))}
            </div>
            <div className={SECTION_ASIDE}>
              <Shimmer className="h-[220px] w-full !rounded-[16px]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
