"use client";

import * as React from "react";
import { siteOrigin } from "../../lib/platform";
import { FOCUS } from "./design-core";
import { G_SHARE, Glyph } from "./glyph";
import type { ShareSubject } from "./share-subject";

const ShareDialog = React.lazy(() => import("./share-dialog"));

/** The Share button, and the pop-up it opens. The pop-up is fetched when it
 *  is pressed, so a page of cards pays for one small button each. */
export function ShareButton({
  subject,
  look = "card",
  label,
}: {
  subject: ShareSubject;
  /** `card` is a card's quiet row; `round` the product header's 40px ring. */
  look?: "card" | "round";
  label?: string;
}) {
  const [open, setOpen] = React.useState(false);
  // A host that does not know its public address offers no share: the link
  // would die with the preview, in somebody else's timeline.
  if (siteOrigin() === null) return null;
  return (
    <>
      <button
        type="button"
        data-share-control
        aria-haspopup="dialog"
        aria-label={label ?? `Share: ${subject.title}`}
        title="Share"
        onClick={() => setOpen(true)}
        className={`${
          look === "round"
            ? "grid h-[40px] w-[40px] shrink-0 cursor-pointer place-items-center rounded-full border border-border bg-transparent text-foreground hover:bg-accent max-sm:h-[44px] max-sm:w-[44px]"
            : "inline-flex h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-full border-0 bg-transparent px-[11px] text-foreground hover:bg-secondary max-sm:h-[44px] max-sm:min-w-[44px]"
        } ${FOCUS}`}
      >
        <Glyph d={G_SHARE} size={look === "round" ? 17 : 18} />
      </button>
      {open ? (
        <React.Suspense fallback={null}>
          <ShareDialog subject={subject} onClose={() => setOpen(false)} />
        </React.Suspense>
      ) : null}
    </>
  );
}
