"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";

import { whenIdle } from "../ui/lightly";
import { WARM_ATTRIBUTE, goneStale, warmTargets } from "./warm-targets";

/** A reader is back at the page. */
const SIGNS = ["pointermove", "touchstart", "scroll", "keydown", "focus"] as const;

/**
 * Reads the other sections, and the links the page marked, while it sits idle
 * (RD-6): whole, so a press on a tab draws the page at once.
 *
 * ONE AT A TIME, each only when the browser is idle again, so it never
 * competes with what the reader is doing. Nothing is read for somebody on a
 * slow connection or saving data (`lightly.ts`), and the router keeps what it
 * has read for a few minutes, so moving between tabs asks again only for what
 * has gone stale.
 *
 * AND AGAIN WHEN A READER COMES BACK. A tab left open for longer than that
 * holds pages that have gone stale, and the first press would wait. So the
 * first sign of the reader after it (a move, a touch, a scroll, a key, the
 * tab in front again) reads them once more. Never on a timer: a page nobody
 * is looking at asks for nothing.
 */
export function WarmSections() {
  const router = useRouter();
  const pathname = usePathname();
  React.useEffect(() => {
    let left: string[] | null = null;
    let readAt = Date.now();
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
    const back = () => {
      if (document.visibilityState !== "visible" || !goneStale(readAt, Date.now())) return;
      readAt = Date.now();
      left = null;
      cancel();
      cancel = whenIdle(step);
    };
    cancel = whenIdle(step);
    for (const sign of SIGNS) window.addEventListener(sign, back, { passive: true });
    document.addEventListener("visibilitychange", back);
    return () => {
      cancel();
      for (const sign of SIGNS) window.removeEventListener(sign, back);
      document.removeEventListener("visibilitychange", back);
    };
  }, [pathname, router]);
  return null;
}
