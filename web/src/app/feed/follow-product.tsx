"use client";

import * as React from "react";

import { FOLLOWING_LABEL, FOLLOW_LABEL, followKey } from "@openproduct/contracts";

import { FOCUS } from "../ui/design";
import { useFollowAnchor } from "../ui/follow-button";
import { isFollowing, useOverlay } from "../ui/use-overlay";
import { useToggle } from "../ui/use-toggle";

/**
 * A product card's Follow (openproduct-redesign OPR1; boards `Products`,
 * `PhoneProducts`).
 *
 * THE ACT IS `FollowButton`'S, THE SHAPE IS THE CARD'S. It follows the
 * LISTING (`listing:{slug}`) through the same overlay key, the same toggle
 * and the same `/me/follow` post as every other Follow on the site — nothing
 * about following is decided here. What differs is the drawing: the board's
 * card ends in a 40px pill (44px on a phone) ringed in the accent at rest and filled
 * with the soft tint once followed, with no count beside it, and that is a
 * different control from the four sizes `ui/follow-button.tsx` draws.
 *
 * THE SERVER RENDER IS THE ANONYMOUS ONE (I6): a form that says *Follow*,
 * the same bytes for every visitor. Whether THIS visitor follows the product
 * arrives after paint from the overlay. Signed out, the form still posts and
 * the handler carries the intent through sign-in (XP2, FR3).
 *
 * THE NAME IS IN THE LABEL. A grid holds a Follow per card, and thirty
 * buttons that all say "Follow" tell a screen reader nothing.
 */
export function FollowProduct({
  slug,
  returnTo,
  small = false,
  className = "",
}: {
  slug: string;
  returnTo: string;
  /** A side card's row: 32px and filled. */
  small?: boolean;
  className?: string;
}) {
  const key = followKey({ kind: "listing", value: slug });
  const state = useOverlay(
    React.useMemo(() => [], []),
    React.useMemo(() => [key], [key]),
  );
  const following = isFollowing(state, key);
  const { pending, onSubmit } = useToggle("follows", key, !following);
  const anchor = useFollowAnchor("listing", slug);
  const target = `${returnTo}#${anchor}`;

  return (
    <form
      onSubmit={onSubmit}
      id={anchor}
      method="post"
      className="flex shrink-0"
      action={`/me/follow?kind=listing&value=${encodeURIComponent(slug)}&on=${following ? "0" : "1"}&return_to=${encodeURIComponent(target)}`}
    >
      <button
        type="submit"
        disabled={pending}
        aria-pressed={following}
        aria-label={`${following ? "Unfollow" : "Follow"} ${slug}`}
        data-follow-product
        className={`inline-flex items-center justify-center whitespace-nowrap rounded-full font-semibold transition-colors ${
          small ? "h-[32px] px-[13px] text-[13px] max-sm:h-[44px]" : "h-[40px] px-[17px] text-[14px] max-sm:h-[44px]"
        } ${FOCUS} ${
          following
            ? "bg-secondary text-foreground"
            : small
              ? "bg-primary text-primary-foreground hover:opacity-90"
              : "bg-transparent text-primary ring-[1.5px] ring-inset ring-primary hover:bg-accent"
        } ${className}`}
      >
        {following ? FOLLOWING_LABEL : FOLLOW_LABEL}
      </button>
    </form>
  );
}
