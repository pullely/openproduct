import type { ReactNode } from "react";
import {
  CLEAN_VOTE_LABEL,
  CLEAN_VOTE_TITLE,
  PRICING_PROVENANCE_NOTE,
  alternativesFor,
  labelOf,
  observedRow,
  observedSentence,
  pricingPath,
  type ObservedSignalId,
  type PublicProfile,
  type PublicProfileCard,
} from "@openproduct/contracts";

import { SideCard, ProductRow, SIDE_LIST } from "../feed/side-cards";
import { FOCUS } from "../ui/design";
import { AppLink } from "../ui/link";
import { MetricValue, metricsByKey } from "../ui/metric";
import { absoluteOf } from "../ui/time";
import { SectionEditLink } from "./maker/section-edit";

// The cards beside a product's tabs (RD-5): what it costs and what was read
// from its code, what it is built with, and what is like it. Public, the same
// for every visitor, and each row only when there is something to say.

/** `20 Dec 2026`, read in UTC so every visitor reads the same day. */
export function longDay(iso: string | null): string | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** What the repository was seen to have: "README, tests, builds". Only what
 *  was observed to be there; a fact nobody could read is left out. */
export function repositoryHas(health: PublicProfile["repoHealth"] | undefined): string | null {
  const has = [health?.readme ? "README" : null, health?.tests ? "tests" : null, health?.builds ? "builds" : null].filter(Boolean);
  if (has.length === 0) return null;
  const line = has.join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

function Row({ label, title, children }: { label: string; title?: string | undefined; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3.5" data-detail={label}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 text-right font-medium text-foreground [overflow-wrap:anywhere]" title={title}>
        {children}
      </dd>
    </div>
  );
}

/**
 * Details. What the crew stated, then what was READ from the repository, each
 * of those with the moment of the read in its title (SN2: an observation
 * never travels without its moment). A read past its horizon is withdrawn, so
 * its rows are left out rather than shown as if they still held.
 */
export function DetailsCard({ profile, now }: { profile: PublicProfile; now: number }) {
  const observed = observedRow(profile, new Date(now)).filter((signal) => !signal.withdrawn && signal.value !== null);
  const valueOf = (id: ObservedSignalId) => observed.find((signal) => signal.id === id) ?? null;
  const noted = (id: ObservedSignalId) => {
    const signal = valueOf(id);
    return signal ? `${observedSentence(id)} Read ${absoluteOf(signal.observedAt)}.` : undefined;
  };
  const licence = valueOf("licence");
  const lastCode = longDay(valueOf("lastCommit")?.value ?? null);
  const issues = valueOf("openIssues");
  const changes = metricsByKey(profile.metrics).get("merges.7d");
  const has = observed.length > 0 ? repositoryHas(profile.repoHealth) : null;
  // What the repository has comes from the same read as the rows above.
  const readNote = observed[0] ? `Seen in its repository. Read ${absoluteOf(observed[0].observedAt)}.` : undefined;
  const listed = longDay(profile.publishedAt);
  const pricing = profile.pricing;
  if (!pricing && !licence && !listed && !lastCode && !changes && !issues && !has) return null;
  return (
    <SideCard id="details" title="Details" action={<SectionEditLink slug={profile.slug} card="topics" what="the details" />}>
      <dl className="m-0 grid gap-[9px] text-[14px]">
        {pricing ? (
          <Row label="Price">
            <AppLink href={pricingPath(pricing)} title={PRICING_PROVENANCE_NOTE} className={`tap text-foreground underline-offset-[3px] hover:underline ${FOCUS}`}>
              {labelOf("pricing", pricing) ?? pricing}
            </AppLink>
          </Row>
        ) : null}
        {licence ? (
          <Row label="Licence" title={noted("licence")}>
            {licence.value}
          </Row>
        ) : null}
        {listed ? <Row label="Listed">{listed}</Row> : null}
        {lastCode ? (
          <Row label="Last code change" title={noted("lastCommit")}>
            {lastCode}
          </Row>
        ) : null}
        {changes ? (
          <Row label="Changes in 7 days">
            <MetricValue metric={changes} />
          </Row>
        ) : null}
        {issues ? (
          <Row label="Open issues" title={noted("openIssues")}>
            {issues.value}
          </Row>
        ) : null}
        {has ? (
          <Row label="Has" title={readNote}>
            {has}
          </Row>
        ) : null}
      </dl>
      {profile.cleanVotes ? (
        <p className="m-0 text-[13px] text-muted-foreground" title={CLEAN_VOTE_TITLE}>
          {CLEAN_VOTE_LABEL}
        </p>
      ) : null}
    </SideCard>
  );
}

/** What a listing is built with: its stated stack and the components its
 *  workspace published, each said once. */
export function builtWithOf(profile: Pick<PublicProfile, "stack" | "components">): string[] {
  const components = profile.components ?? [];
  return [
    ...new Set([
      ...profile.stack,
      ...components.map((component) => (component.kind ? `${component.kind} · ${component.name}` : component.name)),
    ]),
  ];
}

export function BuiltWithCard({ slug, entries }: { slug: string; entries: readonly string[] }) {
  if (entries.length === 0) return null;
  return (
    <SideCard id="components" title="Built with" action={<SectionEditLink slug={slug} card="topics" what="the stack" />}>
      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
        {entries.map((entry) => (
          <li key={entry} className="rounded-full bg-well px-2.5 py-0.5 text-[13px] text-muted-foreground">
            {entry}
          </li>
        ))}
      </ul>
    </SideCard>
  );
}

const SIMILAR_SHOWN = 3;

/** Products that share a category, a stack or a host with this one. The line
 *  is the category, and the reason the two are alike when there is none. */
export function SimilarCard({ slug, catalog }: { slug: string; catalog: readonly PublicProfileCard[] | null }) {
  const similar = catalog ? alternativesFor(catalog, slug, SIMILAR_SHOWN) : [];
  if (similar.length === 0) return null;
  return (
    <SideCard id="alternatives" title="Similar products">
      <ul className={SIDE_LIST}>
        {similar.map(({ card, reason }) => (
          <ProductRow
            key={card.slug}
            product={card}
            line={(card.category ? labelOf("category", card.category) : null) ?? reason}
            returnTo={`/${slug}`}
          />
        ))}
      </ul>
    </SideCard>
  );
}
