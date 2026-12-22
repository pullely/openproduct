"use client";

import * as React from "react";
import type { HelpItem } from "@openproduct/contracts";
import { HELP_SEND_HASH, helpDraftKey } from "./help-view";

const HelpDialog = React.lazy(() => import("./help-dialog"));

/**
 * Back from the sign-in page with an answer to send (RD-3).
 *
 * The pop-up promised that the answer goes "as soon as you're signed in", so
 * the item's page opens it again and sends what was kept. It needs both the
 * fragment the sign-in brought back and a draft in this tab: a link somebody
 * else shared with the fragment on it opens nothing and sends nothing.
 */
export function HelpResume({ item }: { item: HelpItem }) {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (window.location.hash !== HELP_SEND_HASH) return;
    try {
      if (window.sessionStorage.getItem(helpDraftKey(item.id))) setOpen(true);
    } catch {
      // No storage, no draft.
    }
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }, [item.id]);
  if (!open) return null;
  return (
    <React.Suspense fallback={null}>
      <HelpDialog item={item} sendNow onClose={() => setOpen(false)} />
    </React.Suspense>
  );
}
