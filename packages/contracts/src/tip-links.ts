// Tip links: where people can support a maker or a product (TP1).
//
// A person writes theirs in Settings, a crew writes a product's in Edit
// details. Each is an https address and nothing else; the PLATFORM is read
// from the address, never typed, so a button that says "Patreon" can only
// lead to patreon.com. That is the same rule `githubUrl` keeps with its
// one-host allowlist: a label that can lie about where it goes is the shape
// of a phishing link on a page a stranger trusts.
//
// One link per known platform, and ONE other address for everything else
// (a personal shop, a platform not listed here). The other one is drawn with
// its host showing, so it never borrows a platform's name.
//
// Nothing on openproduct is bought or sold through these: they are links out,
// they change no ranking and no ordering, and nobody here sees a payment.
//
// ONE PARSER, HERE, so the form, the route and core cannot disagree about
// what a tip link is.

/** The platforms a tip link is recognised as, plus `other`. */
export const TIP_PLATFORMS = [
  "patreon",
  "ko-fi",
  "buymeacoffee",
  "github-sponsors",
  "opencollective",
  "liberapay",
  "paypal",
  "other",
] as const;

export type TipPlatform = (typeof TIP_PLATFORMS)[number];

/** One tip link: the platform its address belongs to, and the address. */
export interface TipLink {
  platform: TipPlatform;
  url: string;
}

/** What each platform is called on the page. `other` shows its host instead. */
export const TIP_PLATFORM_NAMES: Record<Exclude<TipPlatform, "other">, string> = {
  patreon: "Patreon",
  "ko-fi": "Ko-fi",
  buymeacoffee: "Buy Me a Coffee",
  "github-sponsors": "GitHub Sponsors",
  opencollective: "Open Collective",
  liberapay: "Liberapay",
  paypal: "PayPal",
};

/**
 * Which hosts, and which paths on them, make an address a platform's.
 *
 * A HOST ALLOWLIST rather than a pattern: `patreon.com.example` and
 * `example.com/patreon` are not Patreon. GitHub and PayPal host far more than
 * tips, so only their tip paths count; any other address on them is an
 * `other` link, drawn with its host.
 */
const PLATFORM_RULES: ReadonlyArray<{
  platform: Exclude<TipPlatform, "other">;
  hosts: readonly string[];
  path?: RegExp;
}> = [
  { platform: "patreon", hosts: ["patreon.com", "www.patreon.com"] },
  { platform: "ko-fi", hosts: ["ko-fi.com", "www.ko-fi.com"] },
  { platform: "buymeacoffee", hosts: ["buymeacoffee.com", "www.buymeacoffee.com"] },
  { platform: "github-sponsors", hosts: ["github.com", "www.github.com"], path: /^\/sponsors\/[^/]+/ },
  { platform: "opencollective", hosts: ["opencollective.com", "www.opencollective.com"] },
  { platform: "liberapay", hosts: ["liberapay.com", "www.liberapay.com"] },
  { platform: "paypal", hosts: ["paypal.me", "www.paypal.me"] },
  { platform: "paypal", hosts: ["paypal.com", "www.paypal.com"], path: /^\/(paypalme|donate)(\/|$)/ },
];

/** Seven platforms and one other: a row of buttons, not a directory. */
export const MAX_TIP_LINKS = PLATFORM_RULES.length;
/** An address's bound, the same as a product link's. */
export const MAX_TIP_LINK_URL = 200;

/** What the form says under the field. */
export const TIP_LINKS_HINT =
  "One https address per line: Patreon, Ko-fi, Buy Me a Coffee, GitHub Sponsors, Open Collective, Liberapay or PayPal.me, one each, plus one other address.";

/** The platform an https URL belongs to, or `other`. */
export function tipPlatformOf(url: URL): TipPlatform {
  const host = url.hostname.toLowerCase();
  for (const rule of PLATFORM_RULES) {
    if (rule.hosts.includes(host) && (!rule.path || rule.path.test(url.pathname))) return rule.platform;
  }
  return "other";
}

/** What a tip link's button says: the platform's name, or an other link's host. */
export function tipLinkLabel(link: TipLink): string {
  if (link.platform !== "other") return TIP_PLATFORM_NAMES[link.platform];
  try {
    return new URL(link.url).hostname.replace(/^www\./, "");
  } catch {
    return "Support";
  }
}

/**
 * Tip links from a request body, validated: a list of addresses (or of
 * `{ url }`), each an absolute https URL of at most 200 characters with no
 * user name or password in it. The platform is read from each address. At
 * most one per platform and one `other`; a known platform's bare home page
 * (`https://patreon.com/`) is refused, because it is nobody's page. Anything
 * wrong is refused with one sentence naming the first problem — never
 * silently dropped.
 */
export function parseTipLinks(value: unknown): { links: TipLink[] } | { error: string } {
  if (!Array.isArray(value)) return { error: "Tip links must be a list" };
  if (value.length > MAX_TIP_LINKS) return { error: `At most ${MAX_TIP_LINKS} tip links` };
  const links: TipLink[] = [];
  const seen = new Set<TipPlatform>();
  for (const [index, entry] of value.entries()) {
    const at = `Tip link ${index + 1}`;
    const raw =
      typeof entry === "string"
        ? entry
        : entry && typeof entry === "object" && typeof (entry as { url?: unknown }).url === "string"
          ? (entry as { url: string }).url
          : null;
    const text = raw?.trim() ?? "";
    if (text.length === 0) return { error: `${at} needs an address` };
    if (text.length > MAX_TIP_LINK_URL) return { error: `${at}: the address is at most ${MAX_TIP_LINK_URL} characters` };
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      return { error: `${at} does not look like a web address` };
    }
    if (url.protocol !== "https:") return { error: `${at} must start with https://` };
    if (url.username || url.password) return { error: `${at} must not carry a user name or password` };
    const platform = tipPlatformOf(url);
    if (platform !== "other" && (url.pathname === "/" || url.pathname === "")) {
      return { error: `${at} is ${TIP_PLATFORM_NAMES[platform]}'s home page; use the address of your own page there` };
    }
    if (seen.has(platform)) {
      return {
        error:
          platform === "other"
            ? `${at}: only one address that is not a listed platform`
            : `${at}: you already have a ${TIP_PLATFORM_NAMES[platform]} link`,
      };
    }
    seen.add(platform);
    // Re-serialised, so two spellings of one address are one link.
    links.push({ platform, url: url.toString() });
  }
  return { links };
}

/** The form's text, as the raw list `parseTipLinks` judges: one per non-empty line. */
export function tipLinksFromText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** Stored tip links, as the form's text. */
export function tipLinksToText(links: readonly TipLink[]): string {
  return links.map((link) => link.url).join("\n");
}

/**
 * Stored tip links, re-read for a page: whatever is still a valid tip link
 * under the rules above, platform re-derived from the address. A row written
 * by an older rule never renders a name its address no longer earns.
 */
export function tipLinksOf(stored: unknown): TipLink[] {
  if (!Array.isArray(stored)) return [];
  const out: TipLink[] = [];
  const seen = new Set<TipPlatform>();
  for (const entry of stored.slice(0, MAX_TIP_LINKS)) {
    const url = entry && typeof entry === "object" ? (entry as { url?: unknown }).url : entry;
    const parsed = parseTipLinks([url]);
    const link = "links" in parsed ? parsed.links[0] : undefined;
    if (!link || seen.has(link.platform)) continue;
    seen.add(link.platform);
    out.push(link);
  }
  return out;
}
