"use client";

import * as React from "react";

import { G_CHECK, G_SAVE, Glyph } from "./glyph";
import { isSaved, useOverlay } from "./use-overlay";
import { useToggle } from "./use-toggle";

/**
 * The save control (openproduct-commons XP2) — a private bookmark, and
 * nothing more.
 *
 * OPC-3 REVERSES OH0 HERE: a save and an endorsement are two objects, not one
 * control with a visibility flag. A save is private — nobody but the visitor
 * ever learns of it, it appears in no count on any public page, and it moves
 * no ranking. The endorsement EN1 brings is its opposite in every one of
 * those respects, and it will be a DIFFERENT control beside this one. The
 * gold token this program reserves for endorsement is deliberately not used
 * here, so the two can never be mistaken for each other at a glance.
 *
 * THE SERVER RENDER IS THE ANONYMOUS ONE. Always — a plain form posting to
 * `/me/save`, identical in every visitor's HTML, which is invariant I6. After
 * hydration the overlay may say the visitor already saved this, and only then
 * does the control change: to `Saved`, posting to the unsave path instead.
 *
 * SIGNED OUT, IT STILL WORKS. The form posts, the route handler finds no
 * session and bounces through sign-in, and the visitor comes back to this
 * page — to this exact control, because the return path carries the `#save`
 * fragment. They arrive where they left off rather than at the top of a page
 * they had scrolled halfway down. Nothing about the signed-out render says
 * "sign in first": the intent is the click, and making someone declare their
 * identity before expressing an intent loses the intent.
 */
export function SaveControl({ slug }: { slug: string }) {
  const state = useOverlay(React.useMemo(() => [slug], [slug]));
  const saved = isSaved(state, slug);
  const { pending, onSubmit } = useToggle("saved", slug, !saved);

  return (
    <form
      onSubmit={onSubmit}
      id="save"
      method="post"
      action={
        saved
          ? `/me/unsave?slug=${encodeURIComponent(slug)}&return_to=${encodeURIComponent(`/${slug}#save`)}`
          : `/me/save?slug=${encodeURIComponent(slug)}`
      }
    >
      <button
        type="submit"
        disabled={pending}
        aria-pressed={saved}
        title={
          saved
            ? "Saved to your list — only you can see this"
            : "Save privately to your own list. Not an upvote: nobody else sees it."
        }
        // FR5 — THE SAME RING AS EVERYTHING BESIDE IT. This button and the
        // upvote box next to it carried no `focus-visible` rule, so they fell
        // back to the browser's default outline while the share trigger two
        // inches away drew the estate's `--ring`: one hero row, three
        // controls, two different answers to "where am I". The default is
        // accessible on its own; being the odd one out is the defect.
        // A 40px ring, 44px on a phone (RD-5). Saved is a check on the filled
        // ground, and NO GOLD in either state (OPC-3). The same box in both,
        // so the overlay's answer never moves the row (OPP9/OPP12).
        className={
          "inline-flex h-[40px] w-[40px] items-center justify-center rounded-full border border-border text-foreground transition-colors max-sm:h-[44px] max-sm:w-[44px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" +
          (saved
            ? " bg-secondary"
            : " bg-transparent hover:bg-accent")
        }
      >
        <Glyph d={saved ? G_CHECK : G_SAVE} size={17} />
        {/* The word is for the accessible name; the glyph is for the eye. */}
        <span className="sr-only">{saved ? "Saved" : "Save"}</span>
      </button>
    </form>
  );
}
