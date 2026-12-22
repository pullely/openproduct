"use client";

import * as React from "react";
import { sparing } from "./lightly";

/**
 * Calls `load` when the reader comes within two screens of `end` (RD-6), so
 * the next page of a list is there before its last row is. Not for a reader
 * being spared (`lightly.ts`): they press the button.
 */
export function useAhead(end: React.RefObject<HTMLElement | null>, on: boolean, load: () => void): void {
  React.useEffect(() => {
    const at = end.current;
    if (!on || !at || sparing() || typeof IntersectionObserver === "undefined") return;
    const watch = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && load(), { rootMargin: "1600px 0px" });
    watch.observe(at);
    return () => watch.disconnect();
  }, [end, on, load]);
}
