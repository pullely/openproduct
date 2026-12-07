import { tipLinkLabel, type PublicProfile } from "@openproduct/contracts";

import { BTN_INK, FOCUS } from "../ui/design";

import { SectionEditLink } from "./maker/section-edit";

import {
  WHERE_IT_RUNS_LABEL,
  linkGlyphOf,
  sameAddress,
  shortHost,
  shortRepository,
  shownAddress,
  supportWords,
  whereItRunsOfProfile,
  whereItRunsRows,
  type LinkGlyph,
} from "./where-it-runs";
import { WORKSPACE_VIEW_LABEL, workspaceDoorPath } from "./workspace-view";

/** One link of a product, as the header card draws it. */
interface PlainLink {
  readonly key: string;
  /** What the link is — Stage, Repository, the crew's own word. Spoken and
   *  shown on hover, never drawn. */
  readonly label: string;
  /** LI-1 — the short name drawn: a host, a repository's name, the crew's word. */
  readonly shown: string;
  /** LI-1 — the glyph before it: a brand's mark on its own host only;
   *  SU-1's heart for a tip link. */
  readonly glyph: LinkGlyph | "heart";
  /** Whether the drawn name is already the label (a crew link), so the
   *  screen reader is not told it twice. */
  readonly named: boolean;
  readonly meta: string | null;
  readonly href: string;
}

/** A link's skin: the address alone, in the muted ink, underlined on hover. */
const LINK = `tap-h inline-flex min-h-[28px] min-w-0 max-w-full items-center gap-1.5 rounded-[6px] text-[14px] text-muted-foreground no-underline transition-colors hover:text-foreground hover:underline hover:underline-offset-[3px] ${FOCUS}`;

/**
 * A product's links, INSIDE its header card (openproduct-left-rail LR6): one
 * plain address per place a visitor can open — where it runs
 * (openproduct-stages-crew SC-2), its repository, and any link the crew
 * wrote themselves (LR-8).
 *
 * LI-1 (2026-12-07) REPLACES LR-9's "just the address": whole addresses made
 * a row too long to scan, so each link is a glyph and a short name — the
 * host where it runs, the repository's name, the crew's own label — and the
 * whole address is in the hover title.
 *
 * Was: JUST THE ADDRESS (LR-9). LR6 drew each link as a shaded tile with a label
 * over the address; the owner's rule is that a link is its URL and nothing
 * around it. So a link is the address in the muted ink with a small link
 * glyph before it. What the link IS — Stage, Production, Repository, the
 * crew's label — is its accessible name and its hover title, so a screen
 * reader still hears "Stage: stage.example.com".
 *
 * ONLY WHAT IS THERE: a link that does not exist draws nothing, and a product
 * with none draws no strip at all. The stage badge under the name already
 * says where the product has got to.
 *
 * The workspace is not here: it is the header's ink button
 * (`WorkspaceDoor`, below).
 *
 * The same markup for every visitor, on the server.
 */
export function WhereItRunsStrip({
  profile,
}: {
  profile: Pick<PublicProfile, "whereItRuns" | "repoUrl" | "links" | "slug" | "tipLinks">;
}) {
  const found: PlainLink[] = whereItRunsRows(whereItRunsOfProfile(profile))
    .filter((row) => row.url !== null)
    .map((row) => ({
      key: row.env,
      // The model's labels are capitals (STAGE, PRODUCTION); a name is a word.
      label: `${row.label.charAt(0)}${row.label.slice(1).toLowerCase()}`,
      shown: shortHost(row.url!),
      glyph: linkGlyphOf(row.url!, "site"),
      named: false,
      meta: row.meta,
      href: row.url!,
    }));
  if (profile.repoUrl) {
    found.push({
      key: "repository",
      label: "Repository",
      shown: shortRepository(profile.repoUrl),
      glyph: linkGlyphOf(profile.repoUrl),
      named: false,
      meta: null,
      href: profile.repoUrl,
    });
  }
  // LR-8 — the crew's own links, in their order. SU-1: a link to the same
  // place as a tip link is the tip link's, drawn once, as "Support".
  const tips = profile.tipLinks ?? [];
  for (const [index, link] of (profile.links ?? []).entries()) {
    if (tips.some((tip) => sameAddress(tip.url, link.url))) continue;
    found.push({
      key: `link-${index}`,
      label: link.label,
      shown: link.label,
      glyph: linkGlyphOf(link.url),
      named: true,
      meta: null,
      href: link.url,
    });
  }
  // SU-1 (owner, 2026-12-07) — tip links, last: a heart and "Support",
  // in the same row, rather than a second row of buttons.
  for (const [index, tip] of tips.entries()) {
    const name = tipLinkLabel(tip);
    found.push({
      key: `tip-${index}`,
      label: `Support on ${name}`,
      shown: supportWords(name, tips.length),
      glyph: "heart",
      named: false,
      meta: null,
      href: tip.url,
    });
  }
  if (found.length === 0) return null;

  // ONE ADDRESS, ONCE. With only the address drawn, a product whose stage
  // and production are the same place would show the same line twice; the
  // later one folds into the first, which then answers to both names.
  const links: PlainLink[] = [];
  for (const link of found) {
    const at = links.findIndex((earlier) => earlier.href === link.href);
    if (at === -1) links.push(link);
    else links[at] = { ...links[at]!, label: `${links[at]!.label}, ${link.label}`, meta: null };
  }

  return (
    <section
      aria-label={WHERE_IT_RUNS_LABEL}
      data-where-it-runs
      className="flex flex-wrap gap-x-5 gap-y-1 px-[22px] pb-4 max-sm:flex-col max-sm:gap-y-0 max-sm:px-[14px] max-sm:pb-3"
    >
      {links.map((link) => (
        <a
          key={link.key}
          href={link.href}
          // A tip link is a stranger's address out (TP1): `nofollow ugc`.
          rel={link.glyph === "heart" ? "noopener noreferrer nofollow ugc" : "noreferrer noopener"}
          data-where-row={link.key}
          title={`${link.meta ? `${link.label} · ${link.meta}` : link.label} · ${shownAddress(link.href)}`}
          className={LINK}
        >
          <Glyph glyph={link.glyph} />
          {link.named ? null : <span className="sr-only">{link.label}: </span>}
          <span className="truncate">{link.shown}</span>
        </a>
      ))}
      {/* LI-2 — the crew's way to these links: "Edit", to the studio's About
          card, whose form holds Links and Tip links. Nothing for a visitor
          (the overlay decides, after load), so the cached page is unchanged. */}
      <SectionEditLink slug={profile.slug} card="about" what="the links and tip links" />
    </section>
  );
}

/**
 * LI-1 — a link's glyph, 14px in the link's own ink. Brand marks are
 * Simple Icons paths (CC0); `site` is a globe for where the product runs,
 * `link` the chain for everything else. Decoration only: the name beside it
 * is what a screen reader hears.
 */
function Glyph({ glyph }: { glyph: LinkGlyph | "heart" }) {
  const solid = glyph === "github" || glyph === "producthunt" || glyph === "patreon" || glyph === "heart";
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill={solid ? "currentColor" : "none"}
      stroke={solid ? "none" : "currentColor"}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="shrink-0"
      data-glyph={glyph}
    >
      {glyph === "github" ? <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" /> : null}
      {glyph === "producthunt" ? <path d="M13.604 8.4h-3.405V12h3.405c.995 0 1.801-.806 1.801-1.801 0-.993-.805-1.799-1.801-1.799zM12 0C5.372 0 0 5.372 0 12s5.372 12 12 12 12-5.372 12-12S18.628 0 12 0zm1.604 14.4h-3.405V18H7.801V6h5.804c2.319 0 4.2 1.88 4.2 4.199 0 2.321-1.881 4.201-4.201 4.201z" /> : null}
      {glyph === "patreon" ? <path d="M22.957 7.21c-.004-3.064-2.391-5.576-5.191-6.482-3.478-1.125-8.064-.962-11.384.604C2.357 3.231 1.093 7.391 1.046 11.54c-.039 3.411.302 12.396 5.369 12.46 3.765.047 4.326-4.804 6.068-7.141 1.24-1.662 2.836-2.132 4.801-2.618 3.376-.836 5.678-3.501 5.673-7.031Z" /> : null}
      {glyph === "heart" ? (
        <path d="M12 21s-7.5-4.6-9.6-9.2C1 8.6 3 5 6.5 5c2 0 3.4 1.1 4.2 2.4h2.6C14.1 6.1 15.5 5 17.5 5 21 5 23 8.6 21.6 11.8 19.5 16.4 12 21 12 21z" />
      ) : null}
      {glyph === "site" ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </>
      ) : null}
      {glyph === "link" ? <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1 1M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1-1" /> : null}
    </svg>
  );
}

/**
 * The workspace's door, as the header's ink button (LR-9): the same pill
 * "Open it" wears, saying "Open on Orunbase".
 *
 * A PLAIN ANCHOR to `/{slug}/workspace` on this origin, drawn on
 * `workspaceRef` alone, so the page is the same bytes signed in and out
 * (OPC-1, I6) and no listing without a door shows one (openproduct-reader
 * OPR5, seam S12). That address answers with a redirect to the console, so
 * it is an `<a>` the browser follows, never a client-router link.
 */
export function WorkspaceDoor({ profile }: { profile: Pick<PublicProfile, "workspaceRef" | "slug"> }) {
  if (!profile.workspaceRef) return null;
  return (
    <a href={workspaceDoorPath(profile.slug)} rel="noopener" data-workspace-door className={BTN_INK}>
      {WORKSPACE_VIEW_LABEL}
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="shrink-0">
        <path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10" />
      </svg>
    </a>
  );
}
