import type { Metadata } from "next";

import { publicApexOrigin } from "../public-api";

import { SITE_CARD_ALT, cardMeta } from "../ui/og";
import { HELP_DESCRIPTION, HELP_TITLE } from "./help-copy";
import { HelpWantedView } from "./seats-view";

/**
 * Help wanted (openproduct-redesign OPR1; boards `Seats`, `PhoneSeats`) —
 * the address the header's third pill goes to: every open seat, as a ticket.
 * The body is `HelpWantedView` (`seats-view.tsx`), which the two filtered
 * addresses under `stage/` also draw.
 *
 * Static and cacheable: no query string is read and no actor is resolved
 * (I6). `/builds/roles`, the section's old address, redirects here.
 */
export const revalidate = 60;

const SITE_CARD = cardMeta(publicApexOrigin(), "/og/site", SITE_CARD_ALT);

export const metadata: Metadata = {
  title: HELP_TITLE,
  description: HELP_DESCRIPTION,
  ...(publicApexOrigin() ? { alternates: { canonical: `${publicApexOrigin()}/help-wanted` } } : {}),
  openGraph: {
    title: `${HELP_TITLE} · openproduct`,
    description: HELP_DESCRIPTION,
    type: "website",
    ...(SITE_CARD ? { images: SITE_CARD.images } : {}),
  },
  ...(SITE_CARD ? { twitter: SITE_CARD.twitter } : {}),
};

export default function HelpWantedPage() {
  return <HelpWantedView />;
}
