import { SITE_LINKEDIN_URL, SITE_MAKER } from "@openproduct/contracts";

/**
 * The addresses behind the footer's sentence: the platform every build runs
 * on, the company that makes this site, and the site's own LinkedIn page.
 * Other sites, so real anchors rather than client-router links.
 */
export const MAKER_LINKS: readonly { readonly label: string; readonly href: string }[] = [
  { label: "Orunbase", href: "https://orunbase.com" },
  { label: `Made by ${SITE_MAKER.name}`, href: SITE_MAKER.url },
  { label: "LinkedIn", href: SITE_LINKEDIN_URL },
] as const;
