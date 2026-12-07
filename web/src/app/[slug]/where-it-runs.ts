// Where it runs, in words (openproduct-stages-crew SC-2, design §1.5; board
// `Product`): the strip under a product's header, for everyone — a STAGE row
// and a PRODUCTION row, each with its address and who set it and when.
//
// PURE, AND NO JSX: the web test lane is module-level. The strip itself is
// `where-it-runs-strip.tsx`, which draws what this decides.
//
// FROM THE PUBLIC DOCUMENT ONLY (`PublicProfile.whereItRuns`), the same bytes
// for every visitor, so the page stays one cached document (I6). A document
// cached before SC1 carries no `whereItRuns`; it reads as nothing running
// anywhere, which is what such a product had said.

import {
  NO_WHERE_IT_RUNS,
  PRODUCTION_ACCESS_LABELS,
  type ProductStage,
  type PublicProfile,
  type WhereItRuns,
  type WhereItRunsBy,
} from "@openproduct/contracts";

export const WHERE_IT_RUNS_LABEL = "Where it runs";
export const NOT_ON_STAGE = "Not on stage yet";
export const NOT_IN_PRODUCTION = "Not in production yet";

export interface WhereItRunsRow {
  /** Which row: the tone it is drawn in. */
  readonly env: "stage" | "production";
  /** The mono tag: `STAGE`, `PRODUCTION`. */
  readonly label: string;
  /** The address, or null for a row with nothing there yet. */
  readonly url: string | null;
  /** The address as it reads: no scheme, no trailing slash. */
  readonly shown: string | null;
  /** The quiet line under it. */
  readonly meta: string;
}

/** The document's strip, or nothing running anywhere. */
export function whereItRunsOfProfile(profile: Pick<PublicProfile, "whereItRuns">): WhereItRuns {
  return profile.whereItRuns ?? NO_WHERE_IT_RUNS;
}

/** `acme.app/try`: an address as a row shows it. */
export function shownAddress(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/**
 * LINK ICONS (LI-1): which glyph a link of the header strip wears. The
 * owner's rule changed on 2026-12-07: a row of whole addresses was too long
 * to scan, so each link is a small glyph and a short name, and the whole
 * address moves to the hover title.
 *
 * A HOST ALLOWLIST, the same as tip links': `github.com.example` is not
 * GitHub, so a brand mark only ever sits on a link to that brand.
 */
export type LinkGlyph = "github" | "producthunt" | "patreon" | "site" | "link";

const BRAND_HOSTS: ReadonlyArray<{ glyph: Exclude<LinkGlyph, "site" | "link">; hosts: readonly string[] }> = [
  { glyph: "github", hosts: ["github.com", "www.github.com"] },
  { glyph: "producthunt", hosts: ["producthunt.com", "www.producthunt.com"] },
  { glyph: "patreon", hosts: ["patreon.com", "www.patreon.com"] },
];

/** The host of an address, lower-cased, or null when it does not parse. */
function hostOfAddress(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** A brand's glyph for an address on its host, else `fallback`. */
export function linkGlyphOf(url: string, fallback: "site" | "link" = "link"): LinkGlyph {
  const host = hostOfAddress(url);
  if (host === null) return fallback;
  return BRAND_HOSTS.find((brand) => brand.hosts.includes(host))?.glyph ?? fallback;
}

/** `brokecrm.cloud`: a live address as the strip names it — its host, no `www.`. */
export function shortHost(url: string): string {
  const host = hostOfAddress(url);
  return host === null ? shownAddress(url) : host.replace(/^www\./, "");
}

/** `openproduct-crm`: a repository named by its last path part, else its host. */
export function shortRepository(url: string): string {
  let parts: string[];
  try {
    parts = new URL(url).pathname.split("/").filter(Boolean);
  } catch {
    return shownAddress(url);
  }
  return parts[1]?.replace(/\.git$/, "") ?? shortHost(url);
}

/** The same place, whatever the trailing slash or the host's case. */
export function sameAddress(a: string, b: string): boolean {
  const norm = (url: string) => {
    try {
      const parsed = new URL(url);
      return `${parsed.protocol}//${parsed.host.toLowerCase()}${parsed.pathname.replace(/\/+$/, "")}${parsed.search}`;
    } catch {
      return url.replace(/\/+$/, "");
    }
  };
  return norm(a) === norm(b);
}

/**
 * SU-1 (owner, 2026-12-07): a tip link's words in the header row. One tip
 * link is just "Support" (the heart says what kind of link it is, and the
 * title says where); several name their platform, so two hearts never read
 * the same.
 */
export function supportWords(platformName: string, count: number): string {
  return count > 1 ? `Support on ${platformName}` : "Support";
}

/** `Nov 12, 2026`, in UTC so every visitor reads the same day. */
export function shortDay(iso: string): string | null {
  const at = Date.parse(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(at)) return null;
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** SC3 — what a row says when its link is the one a deploy reported. */
export const DEPLOYED_BY_ORUN = "Deployed by Orun";

/**
 * Who set a row and when: `Link set by Ada Iyer · Nov 15, 2026`, `Link set by
 * the crew` for somebody who is not on the public roster, `Deployed by Orun ·
 * Nov 15, 2026` when the row's link is the synced one (SC3), nothing when
 * nobody is recorded.
 */
export function setByLine(setBy: WhereItRunsBy | null, at: string | null): string | null {
  if (!setBy) return null;
  const when = at ? shortDay(at) : null;
  if (setBy.kind === "orun") return when ? `${DEPLOYED_BY_ORUN} · ${when}` : DEPLOYED_BY_ORUN;
  const who = setBy.name?.trim() || (setBy.handle ? `@${setBy.handle}` : "the crew");
  return when ? `Link set by ${who} · ${when}` : `Link set by ${who}`;
}

/** The two rows, STAGE then PRODUCTION, as the board draws them. */
export function whereItRunsRows(where: WhereItRuns): readonly WhereItRunsRow[] {
  const stage = where.stage;
  const production = where.production;
  return [
    stage
      ? {
          env: "stage",
          label: "STAGE",
          url: stage.url,
          shown: shownAddress(stage.url),
          // SC3 — the stage deploy's version, when Orunbase reported one.
          meta:
            [stage.version ?? null, stage.note, setByLine(stage.setBy, stage.at)]
              .filter((part): part is string => Boolean(part))
              .join(" · ") || "On stage",
        }
      : { env: "stage", label: "STAGE", url: null, shown: null, meta: NOT_ON_STAGE },
    production
      ? {
          env: "production",
          label: "PRODUCTION",
          url: production.url,
          shown: shownAddress(production.url),
          meta: [
            production.version,
            PRODUCTION_ACCESS_LABELS[production.access],
            shortDay(production.since) ? `live since ${shortDay(production.since)}` : null,
            setByLine(production.setBy, production.at),
          ]
            .filter((part): part is string => Boolean(part))
            .join(" · "),
        }
      : { env: "production", label: "PRODUCTION", url: null, shown: null, meta: NOT_IN_PRODUCTION },
  ];
}

/**
 * The header's ink button (board `Stage`: `tryLabel`): "Open it" to the
 * production link once the product is in production, else "Try it" to the
 * stage link — and nothing when there is neither. The stage link IS the try
 * link (design §1.7); with none of the crew's own, the stage deploy's (SC3).
 */
export function liveAction(
  profile: Pick<PublicProfile, "stage" | "tryUrl" | "whereItRuns">,
): { label: "Try it" | "Open it"; href: string } | null {
  const where = whereItRunsOfProfile(profile);
  if (profile.stage === "production" && where.production) return { label: "Open it", href: where.production.url };
  // SC3 — the stage row's link is the crew's try link ?? the stage deploy's.
  const tryHref = profile.tryUrl ?? where.stage?.url ?? null;
  return tryHref ? { label: "Try it", href: tryHref } : null;
}

/**
 * What the Change stage popup starts from (SC-2), off the same public
 * document: the stage now, and the crew's own words for each step it already
 * took — the repository, the stage link and what people can try, the
 * production facts. Plain data, so the server page can hand it to the crew's
 * client components.
 */
export interface StageStart {
  readonly stage: ProductStage;
  readonly repoUrl: string | null;
  readonly tryUrl: string | null;
  readonly whereItRuns: WhereItRuns;
}

export function stageStartOf(profile: Pick<PublicProfile, "stage" | "repoUrl" | "tryUrl" | "whereItRuns">): StageStart {
  return {
    stage: profile.stage,
    repoUrl: profile.repoUrl,
    tryUrl: profile.tryUrl,
    whereItRuns: whereItRunsOfProfile(profile),
  };
}

/** `owner/repo` out of a repository address; the host and path when it is
 *  not that shape, and the address itself when it does not parse. */
export function repositoryLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter((part) => part.length > 0);
    if (parts.length >= 2) return `${parts[0]}/${parts[1]!.replace(/\.git$/, "")}`;
    return `${parsed.hostname.replace(/^www\./, "")}${parsed.pathname.replace(/\/$/, "")}`;
  } catch {
    return url;
  }
}
