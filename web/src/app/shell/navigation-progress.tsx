"use client";

import { usePathname, useSearchParams } from "next/navigation";
import * as React from "react";

import {
  NAVIGATION_TIMEOUT_MS,
  idleNavigation,
  navigationSettled,
  navigationState,
  subscribeNavigation,
} from "../ui/navigation";
import { trailLanded, trailStepped } from "../ui/trail";

/**
 * The click, shown (openproduct-performance OPP13).
 *
 * A two-pixel bar along the top edge while a soft navigation is in flight,
 * drawn from `ui/navigation.ts`. It exists because the App Router changes
 * nothing on screen until the destination's payload has arrived, and on a
 * cold render in production that was one to two and a half seconds of a page
 * that looked ignored. The bar is the answer to "did that click take?" —
 * nothing more, and it says nothing about how long the wait will be.
 *
 * NOT A SKELETON. XP3's skeletons are a promise about the layout of a route
 * that is streaming; a public page here does not stream (it is one cacheable
 * document, OPC-1), so there is no moment at which a skeleton could be shown.
 * This is the one affordance that works for a document that arrives whole.
 *
 * NOTHING IN THE HTML. The server snapshot is idle, the bar mounts only on a
 * click, and the fallback below is `null`, so the cached document is the same
 * bytes for every visitor (I6). `aria-hidden`, because the route announcer
 * already tells a screen reader where they went and a "loading" said before
 * it would be said twice on every hop.
 *
 * INK, NOT THE ACCENT. XP-1 gives the accent colour one meaning on this site
 * and it is not "busy".
 *
 * Motion: the global reduced-motion rule in `globals.css` collapses both
 * animations to their end state, so a visitor who asked for no movement gets
 * a bar that appears and disappears rather than one that grows.
 */
export function NavigationProgress() {
  const nav = React.useSyncExternalStore(subscribeNavigation, navigationState, idleNavigation);
  const pathname = usePathname();
  const [finishing, setFinishing] = React.useState(false);
  const wasLoading = React.useRef(false);

  // The route arrived: the bar's job is done.
  React.useEffect(() => {
    trailLanded(pathname);
    navigationSettled();
  }, [pathname]);

  React.useEffect(() => {
    window.addEventListener("popstate", trailStepped);
    return () => window.removeEventListener("popstate", trailStepped);
  }, []);

  // Give up on a navigation nothing settles — a second click, a payload
  // that never came.
  React.useEffect(() => {
    if (!nav.loading) return;
    const timer = setTimeout(navigationSettled, NAVIGATION_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [nav.loading, nav.sequence]);

  // loading → idle runs the bar to the far edge and fades it, instead of
  // cutting it off wherever it was.
  React.useEffect(() => {
    if (nav.loading) {
      wasLoading.current = true;
      setFinishing(false);
      return;
    }
    if (!wasLoading.current) return;
    wasLoading.current = false;
    setFinishing(true);
    const timer = setTimeout(() => setFinishing(false), 240);
    return () => clearTimeout(timer);
  }, [nav.loading, nav.sequence]);

  return (
    <>
      {/* `useSearchParams` needs its own boundary on a static route, and a
          search-only navigation (`/search?q=a` → `?q=b`) changes no pathname. */}
      <React.Suspense fallback={null}>
        <SearchSettles />
      </React.Suspense>
      {/* NO BAR (openproduct-ui-fixes UF3, design §3 rule 1): the owner did
          not want a move between pages to feel like a reload, and a bar
          racing across the top is the reload's own signal. What stays is the
          bookkeeping: a navigation settles when its route lands, which is
          also what ends a section switch's view transition. */}
      {nav.loading || finishing ? <span hidden data-navigation={nav.loading ? "loading" : "done"} /> : null}
    </>
  );
}

function SearchSettles() {
  const search = useSearchParams();
  const key = search?.toString() ?? "";
  React.useEffect(() => {
    navigationSettled();
  }, [key]);
  return null;
}
