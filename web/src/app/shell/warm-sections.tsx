"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";

import { whenIdle } from "../ui/lightly";
import { WARM_ATTRIBUTE, warmTargets } from "./warm-targets";

/**
 * Reads the other sections, and the links the page marked, while it sits idle
 * (RD-6): whole, so a press on a tab draws the page at once.
 *
 * ONE AT A TIME, each only when the browser is idle again, so it never
 * competes with what the reader is doing. Nothing is read for somebody on a
 * slow connection or saving data (`lightly.ts`), and the router keeps what it
 * has read for a few minutes, so moving between tabs asks again only for what
 * has gone stale.
 */
export function WarmSections() {
  const router = useRouter();
  const pathname = usePathname();
  React.useEffect(() => {
    let left: string[] | null = null;
    let cancel = () => {};
    const step = () => {
      left ??= [
        ...warmTargets(
          pathname,
          [...document.querySelectorAll(`a[${WARM_ATTRIBUTE}]`)].map((link) => link.getAttribute("href") ?? ""),
        ),
      ];
      const href = left.shift();
      if (href === undefined) return;
      router.prefetch(href, { kind: PrefetchKind.FULL });
      cancel = whenIdle(step);
    };
    cancel = whenIdle(step);
    return () => cancel();
  }, [pathname, router]);
  return null;
}
