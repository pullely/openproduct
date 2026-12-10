import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Children, type ReactNode } from "react";

import {
  BADGE_VARIANTS,
  BADGE_VARIANT_LABEL,
  BUILD_DETAILS_HEADING,
  BUILD_STAT_LABEL,
  CLEAN_VOTE_LABEL,
  CLEAN_VOTE_TITLE,
  FOLLOWER_COUNT_TITLE,
  INSTALL_HEADING,
  LISTING_FORUM_TITLE,
  PRICING_PROVENANCE_NOTE,
  alternativesFor,
  asksLabel,
  badgeHtml,
  badgeMarkdown,
  badgeValue,
  badgeVariantValue,
  breadcrumbJsonLd,
  cardMark,
  dayOf,
  demandLine,
  followerLine,
  formulaHref,
  labelOf,
  launchHealth,
  listingForumPath,
  listingJsonLd,
  mostActiveRankOf,
  observedRow,
  pricingPath,
  rankMarks,
  shareIntents,
  shareText,
  shareUrl,
  takingOffersLine,
  thumbnailOf,
  heroOf,
  topicPath,
  type Alternative,
  type Demand,
  type MilestoneCounts,
  type PublicMilestone,
  type PublicRoleOpening,
  type ProductPostsPage,
  type PublicMetric,
  type PublicProductPost,
  type PublicProfile,
} from "@openproduct/contracts";

import {
  fetchDiscussion,
  fetchListing,
  fetchPublicDirectory,
  maintainerLabel,
  publicApexOrigin,
  publicApiBase,
  type ListingRead,
} from "../public-api";
import { initialsOf } from "../feed/tile";
import { ProductPostCard } from "../posts/post-card";
import { fetchProductPosts } from "../posts/posts-api";
import { DASH, NewPill, PersonName } from "../ui/bits";
import { LiveCount } from "../ui/conversation-live";
import {
  BOARD_CARD_TITLE,
  BOARD_COLUMNS,
  BOARD_PAGE,
  BOARD_STACK,
  BTN_INK,
  BTN_SOFT,
  CARD,
  COVER_PRODUCT,
  FOCUS,
  H3,
  PAGE_TITLE,
  PANEL,
  SECTION_PILL,
  SECTION_PILL_OFF,
  SECTION_PILL_ON,
  SEAT_RING,
  SEAT_ROW,
  SIDE_CARD,
  SIDE_ROW,
  SIDE_TITLE,
  STACK_PILL,
} from "../ui/design";
import { FollowButton } from "../ui/follow-button";
import { ActiveIcon, ChangesIcon, ClockIcon, UpvoteIcon } from "../ui/icons";
import { JsonLd } from "../ui/json-ld";
import { AppLink } from "../ui/link";
import { conversationKey } from "../ui/live-posts";
import { MetricValue, agoOf, fromEpochSeconds, metricsByKey } from "../ui/metric";
import { cardMeta, productCopy } from "../ui/og";
import { ordinal } from "../ui/ordinal";
import { PENDING, pendingProps } from "../ui/pending";
import { ProductTile } from "../ui/product-tile";
import { ReportControl } from "../ui/report-control";
import { SaveControl } from "../ui/save-control";
import { IDEA_NEEDS_BUILDER, milestoneProgress } from "../ui/stage";
import { StageBadge } from "../ui/stage-badge";
import { DelistedNote, ListingTombstone } from "../ui/tombstone";
import { VoteBox } from "../ui/vote-box";

import { AnchorForward } from "./anchor-forward";
import { AsksCard, HelpedCard } from "./asks/asks-card";
import { ASKS_ANCHOR } from "./asks/asks-view";
import { BadgeSnippet, type BadgeChoice } from "./badge-snippet";
import { Changes } from "./changes";
import { Comments } from "./comments";
import { TalkSection } from "../talk/talk-section";
import { InstallLine } from "./install-line";
import { LaunchHealth } from "./launch-health";
import { MakerHeaderActions, ProductPitch, VisitorOnly } from "./maker/details";
import { CrewRoles, EditPostLink, FinishListing, MilestonesManager, NeedsYou, NewPostRow, OrunbaseCard, ViewSwitch } from "./maker/lazy";
import { makerSlotProperty, type MakerSlotName } from "./maker/gate";
import { CrewNoticeLine } from "./maker/notice";
import { MakerReserve } from "./maker/reserve";
import { MakerReserveBoot } from "./reserve-boot";
import { AddSeatLink, SeatAction, SeatFormSlot, SeatsStarter } from "./maker/seats";
import { imageSourceOf } from "./media";
import { MediaPanel } from "./media-panel";
import { SectionEditLink } from "./maker/section-edit";
import { ObservedRow } from "./observed-row";
import { SECTION_ATTRIBUTE, SECTION_CARD, SECTION_PROSE } from "./sections";
import { ShareControl } from "./share-control";
import { liveAction, stageStartOf } from "./where-it-runs";
import { WhereItRunsStrip, WorkspaceDoor } from "./where-it-runs-strip";
import {
  PRODUCT_HOME_TAB,
  PRODUCT_TABS_LABEL,
  PRODUCT_TAB_LABELS,
  productTabLinks,
  productTabPath,
  productUpdatesPagePath,
  type ProductTab,
} from "./tabs";
import { WouldUseButton } from "./would-use";

/**
 * A product's page (openproduct-redesign OPR-3; boards `Product`,
 * `PhoneProduct`, `ProductIdea`, `PhoneProductIdea`).
 *
 * ONE ADDRESS, ONE LAYOUT, AT EVERY STAGE (owner request, 2026-12-02). It
 * used to be two pages: an idea drew a lavender note with no tabs. Every
 * listing — idea, building, on stage, in production — now draws the same
 * page, public, cached, and the same bytes for every visitor: the header card
 * (the cover when the maker gave one, the logo, the name with its stage
 * badge, the one-line pitch, a line of facts, Follow / Help out / Try it on
 * one line, and I'd use this for an idea; beside them what the product is
 * asking for, as two numbers and the crew — openproduct-asks AK-1), then the
 * five tabs, each a route of its own (`tabs.ts`): About, Updates, Asks,
 * Crew, Talk. Beside them: Crew, Built with, In the open. Under the header,
 * for everyone: Where it runs (SC-2, design §1.5).
 *
 * THE MAKER VIEW IS NOT IN THIS RENDER (design §4). The switch, "Edit
 * details", "New post", "Needs you", the milestone manager, "Edit post" and
 * "Add a seat" are client components under `maker/`, each gated on
 * `useMaker(slug)` → `useCrewOf(slug)`; on the server every one of them
 * returns null. They draw in the crew's own browser once the overlay has
 * answered, so the cached HTML is the visitor's page for everybody.
 *
 * The page renders ONLY what the public projection carries, and where a
 * figure was not observed it renders a dash and says what brings it. Never a
 * zero: a zero is a claim, and an unobserved thing has not made one (OPC-C).
 */

const NEW_MS = 14 * 24 * 60 * 60 * 1000;

function longDate(iso: string | null): string | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * `Name — tagline`, trimmed to what a tab and a search result actually show.
 *
 * The brand is NOT here: `layout.tsx`'s template appends it, and a title that
 * carries its own brand is how `/signin` came to serve it twice.
 */
/** LR-11 — the three facets the crew edits from this page. */
function facetsOf(profile: PublicProfile): { category: string | null; hosting: string | null; pricing: string | null } {
  return { category: profile.category ?? null, hosting: profile.hosting ?? null, pricing: profile.pricing ?? null };
}

export function listingTitle(slug: string, tagline: string | null): string {
  const trimmed = (tagline ?? "").trim();
  if (trimmed === "") return slug;
  const full = `${slug} — ${trimmed}`;
  // 48 leaves room for ` · openproduct` inside a ~62-character budget.
  if (full.length <= 48) return full;
  return `${full.slice(0, 47).trimEnd()}…`;
}

/**
 * The metadata for one view of a product. The product's own address
 * (`updates`) keeps the title and the card it has always had; a tab is
 * `About · name`, canonical at its own address.
 */
export async function productMetadata(slug: string, tab: ProductTab): Promise<Metadata> {
  const read = await fetchListing(slug);
  const profile = read?.profile;
  if (!profile) {
    // TS3 — a removed listing still HAS an address, so it still has a title,
    // and that title is the fact rather than the name of the thing that was
    // there. `index: false` on both branches: a 404 has nothing to index, and
    // a tombstone indexed is a removal amplified.
    if (read?.tombstone) {
      return { title: "No longer listed", robots: { index: false, follow: false } };
    }
    return { title: "Not found" };
  }

  const description = profile.tagline ?? "A product built in the open, looking for people.";
  const apex = publicApexOrigin();
  // RE0 — the listing's own card. `cardMeta` returns null on a deployment
  // with no canonical origin: `og:image` has to be absolute.
  const card = cardMeta(
    apex,
    `/og/product/${profile.slug}`,
    productCopy(profile.slug, profile.tagline, cardMark(profile.launch)).alt,
  );
  const root = tab === PRODUCT_HOME_TAB;
  return {
    // `Name — tagline`, and the template adds `· openproduct` (RE2).
    title: root ? listingTitle(profile.slug, profile.tagline) : `${PRODUCT_TAB_LABELS[tab]} · ${profile.slug}`,
    description,
    ...(apex ? { alternates: { canonical: `${apex}${productTabPath(profile.slug, tab)}` } } : {}),
    // TS1 — a first listing from a maker nobody has reviewed is LIVE and
    // READABLE, and simply not amplified. Read from the projection, never
    // recomputed here.
    ...(profile.indexable ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title: `${profile.slug} · openproduct`,
      description,
      type: "article",
      ...(card ? { images: card.images } : {}),
    },
    ...(card ? { twitter: card.twitter } : {}),
  };
}

export interface ProductPageProps {
  slug: string;
  tab: ProductTab;
  /** The updates page after the first: the previous page's `next`. */
  cursor?: string | null;
}

export async function ProductPage({ slug, tab, cursor = null }: ProductPageProps) {
  const read = await fetchListing(slug);
  const profile = read?.profile;

  // TS3 — REMOVED IS NOT MISSING. A removed listing renders its tombstone:
  // the address keeps working and inbound links do not break. It caches
  // exactly like the page it replaced (OPC-1, I6).
  if (!profile && read?.tombstone) {
    return <ListingTombstone tombstone={read.tombstone} />;
  }
  // Unknown, unpublished and unreachable all land here: one 404 for all
  // three keeps this page from becoming the oracle the API refuses to be.
  if (!profile) notFound();

  // ONE LAYOUT FOR EVERY STAGE (owner request, 2026-12-02). An idea used to
  // draw a page of its own with no tabs; every listing now draws the same
  // header card and the same tabs, and the stage is what its badge says.
  return <ShippingPage read={read!} profile={profile} tab={tab} cursor={cursor} />;
}

// ─── what both pages share ─────────────────────────────────────────────────

function shareOf(profile: PublicProfile) {
  // RE3 — the address, the sentence and the three links, built once. `null`
  // without a canonical origin.
  const url = shareUrl(publicApexOrigin(), profile.slug);
  if (!url) return null;
  const text = shareText(profile.slug, profile.tagline);
  return { url, text, intents: shareIntents(url, text) };
}

/** The structured record and the trail, for a crawler that already has the
 *  page. The record only on the product's own address, and only when the
 *  page asks to be indexed (TS1); there is no rating in it and there will
 *  not be (`NO_RATING_NOTE`). The trail is emitted either way. */
function Records({ profile, tab }: { profile: PublicProfile; tab: ProductTab }) {
  const apex = publicApexOrigin();
  const trail = [
    { name: "Products", path: "/products" },
    { name: profile.slug, path: `/${profile.slug}` },
    ...(tab === PRODUCT_HOME_TAB ? [] : [{ name: PRODUCT_TAB_LABELS[tab], path: productTabPath(profile.slug, tab) }]),
  ];
  return (
    <>
      {tab === PRODUCT_HOME_TAB && profile.indexable ? <JsonLd data={listingJsonLd(profile, apex, publicApiBase())} /> : null}
      <JsonLd data={breadcrumbJsonLd(trail, apex)} />
    </>
  );
}

/**
 * Where a piece of the maker view draws, when it pushes what is under it
 * down (`maker/gate.ts`): an empty `div` in the server render — the same for
 * every visitor, and `display: none` while it is empty — whose height the
 * crew's own browser holds from the first paint on a later visit.
 */
function MakerSlot({ name, children }: { name: MakerSlotName; children: ReactNode }) {
  return (
    <div data-maker-slot={name} className="maker-slot" style={{ minHeight: `var(${makerSlotProperty(name)}, 0px)` }}>
      {children}
    </div>
  );
}

/** The crew's pieces that belong to the page rather than to a card: the
 *  header's switch and the one line a crew form came back with. Both render
 *  nothing on the server. */
function MakerChrome({ slug }: { slug: string }) {
  return (
    <>
      {/* The room the maker view took last time, held before the first paint
          for the crew's own browser (`maker/gate.ts`). The same script text
          for every visitor: it reads this browser's own memory and nothing
          else, and sets nothing unless the session hint says signed in. */}
      <MakerReserveBoot slug={slug} />
      <MakerReserve slug={slug} />
      <ViewSwitch slug={slug} />
      <CrewNoticeLine slug={slug} />
    </>
  );
}

/** The smaller acts, kept in the header (owner rule 10: small controls live
 *  there, none takes a row of its own). Save is private and counted nowhere;
 *  Share is the browser's own sheet and three ordinary links. */
function SecondaryActs({ profile, upvote }: { profile: PublicProfile; upvote: ReactNode }) {
  const share = shareOf(profile);
  return (
    <div data-secondary-acts className="flex flex-wrap items-center justify-end gap-2 max-sm:justify-start">
      {upvote}
      <SaveControl slug={profile.slug} />
      {share ? <ShareControl url={share.url} text={share.text} intents={share.intents} /> : null}
    </div>
  );
}

// ─── the shipping page ─────────────────────────────────────────────────────

async function ShippingPage({
  read,
  profile,
  tab,
  cursor,
}: {
  read: ListingRead;
  profile: PublicProfile;
  tab: ProductTab;
  cursor: string | null;
}) {
  const slug = profile.slug;
  // EACH TAB READS WHAT IT DRAWS. All anonymous, all cached for a minute,
  // and concurrent: the catalogue for the side column's place and
  // alternatives, the posts for Updates, the discussion for Talk.
  const [catalog, posts, discussion] = await Promise.all([
    fetchPublicDirectory(),
    tab === "updates" ? fetchProductPosts(slug, cursor) : Promise.resolve(null),
    tab === "talk" ? fetchDiscussion(slug) : Promise.resolve(null),
  ]);
  const now = Date.now();
  const openRoles = profile.roleOpenings.filter((role) => role.status === "open");
  // AK-1 — the open asks and who helped. Optional on the wire: a document
  // from before asks holds neither, and the page then draws none.
  const asks = profile.asks ?? [];
  const helped = profile.helped ?? [];
  const asksHref = `${productTabPath(slug, "asks")}#${ASKS_ANCHOR}`;
  const isNew = profile.publishedAt !== null && now - Date.parse(profile.publishedAt) < NEW_MS;
  const metrics = metricsByKey(profile.metrics);
  const endorsements = metrics.get("endorsements.total");
  // PP4 — the rank marks, every one derived from a board row the sweep
  // published and none conferred by a person.
  const marks = rankMarks(profile.launch, dayOf(now));
  const thumbnail = thumbnailOf(profile.media);
  const seatsHref = `${productTabPath(slug, "crew")}#${SEATS_ANCHOR}`;
  // "Help out" goes to where the help is: the asks when any is open, else
  // the open seats.
  const helpHref = asks.length > 0 ? asksHref : openRoles.length > 0 ? seatsHref : null;
  // The header's right column: drawn when there is something to count or
  // somebody to show.
  const helpWanted = asks.length > 0 || openRoles.length > 0 || profile.maintainers.length > 0;
  // The band is drawn only over a cover the maker gave (CB-1).
  const cover = heroOf(profile.media ?? []) !== null;
  const here = productTabPath(slug, tab);
  const live = liveAction(profile);

  return (
    <main className={BOARD_PAGE}>
      {/* TS3 — a DELISTED listing renders in full and says so. */}
      {read.tombstone ? <DelistedNote tombstone={read.tombstone} /> : null}
      <Records profile={profile} tab={tab} />
      <AnchorForward slug={slug} tab={tab} />

      {/* ── the header card (board `Product`) ─────────────────────────── */}
      {/* FR4 — a listing is ONE row, so `u` upvotes it without the reader
          having tabbed to anything first. */}
      <section id={HERO_ID} data-keyrow aria-label="Listing" className={CARD}>
        {/* The cover band: decoration, on the desktop board only, and ONLY
            WHEN THE PRODUCT HAS A COVER (AK-1, owner 2026-12-10: the top of
            the page spends its room on the product, not on an empty band).
            CB-1 (owner, 2026-12-07): the hero image the studio calls its
            "background" fills it, as it does the studio's own band. Lazy, so
            a phone — where the band is hidden — never fetches it; the srcset
            picks a derivative of the band's width, never the original. */}
        {cover ? (
          <div aria-hidden="true" className={COVER_PRODUCT}>
            <CoverImage media={profile.media} />
          </div>
        ) : null}
        {/* TWO COLUMNS (AK-1): the product on the left — its logo, name,
            pitch, facts and actions — and on the right what it is asking
            for, as two numbers and the crew. One column below 1240px: the
            left column must keep room for its five actions on one line
            beside the site's rail. */}
        <div
          data-hero-split
          className={`grid items-start gap-[18px] px-6 pb-3.5 pt-5 max-sm:gap-3 max-sm:p-[14px] ${
            helpWanted ? "grid-cols-[minmax(0,1.6fr)_minmax(250px,1fr)] max-[1240px]:grid-cols-[minmax(0,1fr)]" : "grid-cols-[minmax(0,1fr)]"
          }`}
        >
          <div className="flex min-w-0 flex-col gap-2.5">
            <div className={`flex items-start gap-[18px] max-sm:items-center max-sm:gap-3 ${cover ? "sm:-mt-[52px] sm:flex-col sm:gap-2.5" : ""}`}>
              {/* openproduct-studio OSD3 — the maker's logo when there is one,
                  the monogram otherwise; one component on every surface. */}
              <ProductTile slug={slug} thumbnail={thumbnail} size={76} phoneSize={52} className={cover ? HERO_TILE : HERO_TILE_PLAIN} />
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 max-sm:flex-col max-sm:items-start max-sm:gap-0.5">
                <h1 className={`${PAGE_TITLE} min-w-0 break-words`}>{slug}</h1>
                {/* THE STAGE BADGE, beside the name (SC-2): the stage's own
                    colour and `ON STAGE · 3 OF 4` — the stage alone when the
                    product has no milestones to count. */}
                <span data-hero-stage className="inline-flex items-center">
                  <StageBadge stage={profile.stage} counts={profile.milestoneCounts} />
                </span>
                {marks.length > 0 || isNew ? (
                  <span className="flex flex-wrap items-center gap-1.5">
                    {marks.map((mark) => (
                      <AppLink
                        key={mark.kind}
                        href={mark.href}
                        title={mark.title}
                        // The pill is 28px; the link round it is the 44px
                        // target on a phone (`tap`).
                        className={`tap rounded-full no-underline hover:underline ${FOCUS}`}
                      >
                        <span className="inline-flex h-[28px] items-center rounded-full bg-endorse-soft px-2.5 text-[13px] font-medium text-endorse-ink">
                          {mark.label}
                        </span>
                        {/* OPC-4 — the rule behind the mark, at its own
                            address, for the reader who cannot hover. */}
                        <span className="sr-only"> — how this is ranked: {formulaHref(mark.formula)}</span>
                      </AppLink>
                    ))}
                    {isNew ? <NewPill /> : null}
                  </span>
                ) : null}
              </div>
            </div>
            {/* The one-line pitch — and, for the crew, the form that edits
                it in place. */}
            <ProductPitch slug={slug} tagline={profile.tagline} tryUrl={profile.tryUrl} links={profile.links ?? []} tipLinks={profile.tipLinks ?? []} start={stageStartOf(profile)} look="shipping" facets={facetsOf(profile)} />
            {/* The line of facts: category · licence · hosting · followers ·
                asks · open seats. Each is what the data holds and is absent
                when it holds nothing (TP0, CT1). */}
            <HeroFacts>
              {profile.category ? (
                <AppLink
                  href={topicPath(profile.category)}
                  className="tap-h inline-flex text-muted-foreground hover:text-foreground hover:underline hover:underline-offset-[3px]"
                >
                  {labelOf("category", profile.category) ?? profile.category}
                </AppLink>
              ) : null}
              {profile.licence ? <span>{profile.licence}</span> : null}
              {profile.hosting ? <span>{labelOf("hosting", profile.hosting) ?? profile.hosting}</span> : null}
              {/* PP1 — the count is the follow's only public face (FL0,
                  WC2-7). Above zero only. */}
              {profile.followers > 0 ? <span title={FOLLOWER_COUNT_TITLE}>{followerLine(profile.followers)}</span> : null}
              {/* AK-1 — the one-off help being asked for, to its own tab. */}
              {asks.length > 0 ? (
                <AppLink
                  href={asksHref}
                  className="tap-h inline-flex font-medium text-seat-ink no-underline hover:underline hover:underline-offset-[3px]"
                >
                  {asksLabel(asks.length)}
                </AppLink>
              ) : null}
              {/* Teal always means "this is open to you". */}
              {openRoles.length > 0 ? (
                <AppLink
                  href={seatsHref}
                  className="tap-h inline-flex font-medium text-seat-ink no-underline hover:underline hover:underline-offset-[3px]"
                >
                  {openSeatsLabel(openRoles.length)}
                </AppLink>
              ) : null}
            </HeroFacts>
            {/* LR-11 — the crew's "Finish your listing", after load. */}
            <FinishListing slug={slug} tagline={profile.tagline} facets={facetsOf(profile)} stackCount={profile.stack.length} />

            {/* THE BOARD'S ACTIONS, ON ONE LINE (AK-1): small pills from
                `sm` up, so five of them sit in a row instead of stacking;
                the phone keeps its 44px targets, two to a row. A visitor:
                Follow (the product, owner rule 3), Help out (only when an
                ask or a seat is open), Try it. The crew, on Manage: Edit
                details, Try it, New post — Follow and Help out step aside
                (`VisitorOnly`), after load.

                "TRY IT" ONLY WITH `tryUrl`: the stage link the crew gave.
                In production it is "OPEN IT", to the production link
                (SC-2, `liveAction`). No address, no button. */}
            <div
              data-hero-actions
              className={`flex flex-wrap gap-1.5 pt-1 max-sm:grid max-sm:grid-cols-2 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 max-sm:gap-2 ${HERO_ACTION_SMALL}`}
            >
              {/* An idea asks whether people would use it (the endorsement it
                  counts); every listing draws this one layout now (2026-12-02). */}
              {profile.stage === "idea" ? (
                <WouldUseButton slug={slug} count={endorsements ? endorsements.value : null} returnTo={here} />
              ) : null}
              <VisitorOnly slug={slug}>
                <FollowButton
                  kind="listing"
                  value={slug}
                  followers={profile.followers}
                  returnTo={here}
                  size="hero"
                  tone="outline"
                  countHidden
                />
                {/* Where the help is: the asks when any is open, else the
                    open seats. No ask and no seat, no button. */}
                {helpHref ? (
                  <AppLink href={helpHref} data-help-out className={BTN_SOFT}>
                    Help out
                  </AppLink>
                ) : null}
              </VisitorOnly>
              <MakerHeaderActions slug={slug} look="shipping" />
              {live ? (
                <a href={live.href} rel="noreferrer noopener" data-try-it className={BTN_INK}>
                  {live.label}
                  <Glyph d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10" />
                </a>
              ) : null}
              {/* The workspace behind it, as the second ink button (LR-9):
                  drawn on `workspaceRef` alone, for every visitor. */}
              <WorkspaceDoor profile={profile} />
            </div>
          </div>

          {/* WHAT THE PRODUCT IS ASKING FOR, AS NUMBERS (AK-1): how many
              asks are open, how many seats, and who is on the crew. Each
              number is a link to where it is. ABSENT when there is nothing
              to count and nobody to show. */}
          {helpWanted ? (
            <HelpWantedPanel
              asks={asks.length}
              seats={openRoles.length}
              maintainers={profile.maintainers}
              asksHref={asksHref}
              seatsHref={seatsHref}
              crewHref={productTabPath(slug, "crew")}
            />
          ) : null}
        </div>

        {/* ── where it runs (SC-2), inside the header card (LR6) ───── */}
        <WhereItRunsStrip profile={profile} />

        {/* TP1's tip links are in the strip above, as "♥ Support" (SU-1). */}

        {/* ── the tabs, and the small acts beside them ─────────────── */}
        {/* LINKS, NOT BUTTONS: each tab is an address of its own and a
            cached document of its own (`tabs.ts`), so a tab can be shared,
            bookmarked and opened beside another. The open one is
            `aria-current="page"`.

            THE ENDORSEMENT LIVES ONLY HERE, not on a directory row (OPC-3,
            UV0): the box carries the count, so a reader can see what
            pressing it moves. Upvote, Save and Share share the tabs' row
            (owner rule 10: small controls take no row of their own). */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-[22px] pb-4 max-sm:px-2.5 max-sm:pb-2.5">
          <nav aria-label={PRODUCT_TABS_LABEL} className="min-w-0 overflow-x-auto max-sm:[scrollbar-width:none]">
            <ul className="m-0 flex list-none gap-1.5 p-0">
              {productTabLinks(slug, tab, { asks: asks.length }).map((link) => (
                <li key={link.tab} className="shrink-0">
                  <AppLink
                    href={link.href}
                    aria-current={link.current ? "page" : undefined}
                    data-product-tab={link.tab}
                    className={`${SECTION_PILL} ${link.current ? SECTION_PILL_ON : SECTION_PILL_OFF} ${FOCUS}`}
                  >
                    {link.label}
                    {/* How many are open, beside the tab's name: the same for
                        every visitor, so it caches with the page. */}
                    {link.count !== null ? (
                      <span
                        data-tab-count
                        className={`inline-grid h-[20px] min-w-[20px] place-items-center rounded-full px-1.5 text-[12px] font-semibold ${
                          link.current ? "bg-primary-foreground/20 text-primary-foreground" : "bg-foreground/[0.08] text-copy"
                        }`}
                      >
                        {link.count}
                        <span className="sr-only"> open</span>
                      </span>
                    ) : null}
                  </AppLink>
                </li>
              ))}
            </ul>
          </nav>
          <SecondaryActs
            profile={profile}
            upvote={<VoteBox slug={slug} count={endorsements ? endorsements.value : null} returnTo={here} shape="hero" />}
          />
        </div>
      </section>

      <MakerChrome slug={slug} />

      {/* ── the two columns ──────────────────────────────────────────── */}
      <div className={BOARD_COLUMNS}>
        {/* THE TRACK IS minmax(0,1fr), NOT THE IMPLICIT `auto`
            (openproduct-studio OSD1): the gallery strip's min-content is
            every thumbnail side by side. */}
        <div className={BOARD_STACK} data-tab-panel={tab}>
          {tab === "updates" ? (
            <UpdatesTab slug={slug} profile={profile} posts={posts} cursor={cursor} seatsHref={seatsHref} />
          ) : null}
          {tab === "about" ? <AboutTab profile={profile} now={now} /> : null}
          {/* AK-1 — the one-off help the crew asks for, each a compact row
              with its pop-up; who replied is the crew's, in the studio. */}
          {tab === "asks" ? (
            <AsksCard slug={slug} tagline={profile.tagline} productUrl={shareUrl(publicApexOrigin(), slug)} asks={asks} />
          ) : null}
          {tab === "crew" ? (
            <>
              {profile.maintainers.length > 0 ? (
                <section id="crew" aria-labelledby="crew-heading" className={TAB_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
                  <CardHead id="crew-heading" title={`On the crew · ${profile.maintainers.length}`}>
                    <SectionEditLink slug={slug} card="people" what="the crew" />
                  </CardHead>
                  <CrewPeople maintainers={profile.maintainers} size={44} />
                </section>
              ) : null}
              <OpenSeatsCard slug={slug} openRoles={openRoles} always />
              {/* AK-1 — people outside the crew whose help the crew accepted
                  and who agreed to be named. Absent when there is nobody. */}
              <HelpedCard helped={helped} />
              {/* SC-3 — the roles (the counts, the leads, Edit crew): the
                  crew's own, after load, and last in the column so nothing
                  under it moves when it arrives. The card above is the
                  consent roster, the same for everybody (design §2.6). */}
              <CrewRoles slug={slug} />
            </>
          ) : null}
          {tab === "talk" ? <TalkCards slug={slug} discussion={discussion} /> : null}
        </div>

        {/* ── the side column ────────────────────────────────────────── */}
        {/* The board's three cards — Crew, Built with, In the open — then
            what the page read from the repository and from this site. The
            Crew card steps aside on the Crew tab, which is the same people
            and seats at full width: nothing is on the page twice. */}
        <aside className={BOARD_STACK}>
          {/* SC-4 — the Orunbase card, at the top of the rail: the crew's
              own, after load (design §3.4). The slot is empty in every
              visitor's page; the crew's browser holds its room. */}
          <MakerSlot name="orunbase">
            <OrunbaseCard slug={slug} />
          </MakerSlot>
          {tab === "crew" ? null : (
            // An idea still says it needs its first builder (2026-12-02: one
            // layout for every stage).
            <CrewSideCard
              slug={slug}
              maintainers={profile.maintainers}
              openRoles={openRoles}
              needsBuilder={profile.stage === "idea" && profile.maintainers.length <= 1}
            />
          )}
          {/* NOTHING TWICE ON ABOUT (2026-12-01): its Details card already
              says where it is built and what it costs, so the rail drops
              the hosting pill and the pricing row there. */}
          <BuiltWithCard entries={builtWithOf(profile, { hosting: tab !== "about" })} editSlug={slug} />
          <InTheOpenCard profile={profile} pricing={tab !== "about"} />
          <RepositoryPanel profile={profile} catalog={catalog} openRoles={openRoles} now={now} />
          {/* PP6 — LAUNCH HEALTH (PV1 carried): five observed facts, a
              checklist and no number. */}
          <LaunchHealth items={launchHealth(profile, new Date(now))} now={now} />
          <AlternativesPanel slug={slug} catalog={catalog} />
          <BadgePanel profile={profile} catalog={catalog} />
          {/* TS3 — the report door: last and quietest, opened by intent. */}
          <ReportControl subjectKind="listing" subjectRef={slug} returnTo={here} bare />
        </aside>
      </div>
    </main>
  );
}

/**
 * Updates: the crew's "Needs you" and "New post" (after load, crew only),
 * then the product's published posts, newest first, a page at a time.
 *
 * THE NEXT PAGE IS AN ADDRESS (`/{slug}/updates/{cursor}`), so it is cached
 * like the first. A read that failed says so; an empty list says nothing has
 * been posted — the two are different answers.
 */
function UpdatesTab({
  slug,
  profile,
  posts,
  cursor,
  seatsHref,
}: {
  slug: string;
  profile: PublicProfile;
  posts: ProductPostsPage | null;
  cursor: string | null;
  seatsHref: string;
}) {
  return (
    <>
      {cursor ? null : (
        <>
          <MakerSlot name="needs-you">
            <NeedsYou slug={slug} />
          </MakerSlot>
          <MakerSlot name="post">
            <NewPostRow slug={slug} />
          </MakerSlot>
        </>
      )}
      <div data-updates-edit className="flex justify-end empty:hidden">
        <SectionEditLink slug={slug} card="product" what="posts" />
      </div>
      {posts === null ? (
        <p data-updates-failed className="m-0 rounded-[16px] bg-card p-6 text-center text-[15px] text-muted-foreground max-sm:p-4">
          Couldn&rsquo;t load the updates just now.
        </p>
      ) : posts.posts.length === 0 ? (
        <p data-updates-empty className="m-0 rounded-[16px] bg-card p-6 text-center text-[15px] text-muted-foreground max-sm:p-4">
          Nothing posted yet.
        </p>
      ) : (
        <PostList
          slug={slug}
          posts={posts.posts}
          milestoneCounts={profile.milestoneCounts}
          returnTo={cursor ? productUpdatesPagePath(slug, cursor) : `/${slug}`}
          seatHref={seatsHref}
          headingLevel={2}
        />
      )}
      {cursor || posts?.next ? (
        <nav aria-label="More updates" className="flex flex-wrap items-center justify-between gap-2">
          {cursor ? (
            <AppLink href={`/${slug}`} className={`${BTN_SOFT} ${FOCUS}`}>
              Newest updates
            </AppLink>
          ) : (
            <span />
          )}
          {posts?.next ? (
            <AppLink href={productUpdatesPagePath(slug, posts.next)} rel="next" data-updates-next className={`${BTN_SOFT} ${FOCUS}`}>
              Older updates
            </AppLink>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}

/**
 * About: what it does (the pictures, the pitch, how to get it), the
 * milestones, the details tiles — then what changed and the launches, which
 * are facts about the listing.
 */
function AboutTab({ profile, now }: { profile: PublicProfile; now: number }) {
  return (
    <>
      <section id="about" aria-labelledby="about-heading" className={TAB_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
        <CardHead id="about-heading" title="What it does">
          <SectionEditLink slug={profile.slug} card="about" what="what it does" />
        </CardHead>
        {/* MD2 — THE PICTURES, above the pitch: the maker's hero and gallery,
            the automated capture with its date — and NOTHING when there are
            no rows. Never a generated image, never a stock one (VC4). */}
        <MediaPanel media={profile.media} apiBase={publicApiBase()} now={new Date(now)} />
        {profile.pitch ? (
          // The maintainer's own words, as plain text. Deliberately NOT
          // markdown-to-HTML: this string comes from a form and ends up on a
          // page anyone can read.
          <p className={`m-0 whitespace-pre-wrap ${SECTION_PROSE}`}>{profile.pitch}</p>
        ) : (
          <p className="m-0 max-w-[68ch] text-[15px] leading-[1.6] text-muted-foreground">
            No pitch has been published for this product yet.
          </p>
        )}
        {/* PV2 — HOW TO GET IT, immediately after what it is. ABSENT WHEN
            THERE IS NONE, never an empty box (OPC-C). */}
        {profile.installLine ? (
          <div id="install" aria-labelledby="install-heading" className="mt-1">
            <h3 id="install-heading" className="m-0 text-[13px] font-semibold text-foreground">
              {INSTALL_HEADING}
            </h3>
            <InstallLine command={profile.installLine} />
          </div>
        ) : null}
      </section>

      <MilestonesCard milestones={profile.milestones ?? []} counts={profile.milestoneCounts} editSlug={profile.slug}>
        <MakerSlot name="milestones">
          <MilestonesManager slug={profile.slug} />
        </MakerSlot>
      </MilestonesCard>

      <DetailsCard tiles={detailTiles(profile)} editSlug={profile.slug} />

      {/* PV4 — WHAT CHANGED. Absent entirely when there is no earlier
          snapshot — see `changes.tsx`. */}
      <Changes changes={profile.changes} now={now} />

      {/* PP5 — LAUNCHES, newest first, each with where the board put it and
          how many spoke under it — READ from the feed's own rows (OL-2a).
          Absent when there is none. */}
      {profile.launches.length > 0 ? (
        <section className={SECTION_CARD} id="launches" aria-labelledby="launches-heading" {...{ [SECTION_ATTRIBUTE]: true }}>
          <h2 id="launches-heading" tabIndex={-1} className={`${BOARD_CARD_TITLE} outline-none`}>
            Launches
          </h2>
          <ul className="m-0 mt-2 list-none p-0">
            {profile.launches.map((entry) => (
              <li
                key={`${entry.day}-${entry.launchedAt}`}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line py-2.5 text-[15px] first:border-t-0"
              >
                <span className="flex min-w-0 items-baseline gap-2 text-foreground">
                  {entry.versionLabel ? (
                    <span className="rounded-full bg-version-soft px-2 py-px font-mono text-[13px] text-version">
                      {entry.versionLabel}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Launched</span>
                  )}
                  <AppLink
                    href={`/launches/${entry.day}`}
                    className="tap-h text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    title="That day's board"
                  >
                    {longDate(entry.launchedAt) ?? entry.day}
                  </AppLink>
                </span>
                <span className="flex items-baseline gap-4 text-[13px] tabular-nums text-muted-foreground">
                  {entry.rank !== null && entry.of !== null ? (
                    <span className="text-foreground" title={`${entry.counted ?? 0} upvotes counted on ${entry.day}`}>
                      {ordinal(entry.rank)} of {entry.of}
                    </span>
                  ) : (
                    <span title="The board has not ranked that day yet">not yet ranked</span>
                  )}
                  {entry.commentCount > 0 ? (
                    <span>
                      {entry.commentCount} {entry.commentCount === 1 ? "comment" : "comments"}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

// ─── the idea page ─────────────────────────────────────────────────────────


// ─── the side column's panels (OPR1, carried) ──────────────────────────────

type Catalog = Awaited<ReturnType<typeof fetchPublicDirectory>>;

/**
 * THE REPOSITORY PANEL. Two halves, drawn apart on purpose: the observed
 * frame (PV0) is what was READ from the repository, with the moment of the
 * read and every line linking its rule; the details under it are what
 * happened on this site. What is not observed yet is a dash with a reason,
 * never a zero (OPC-C, SN-1).
 */
function RepositoryPanel({
  profile,
  catalog,
  openRoles,
  now,
}: {
  profile: PublicProfile;
  catalog: Catalog;
  openRoles: readonly { demand: Demand }[];
  now: number;
}) {
  const metrics = metricsByKey(profile.metrics);
  const merges = metrics.get("merges.7d");
  const lastTouched = metrics.get("last_touched.all");
  // UV0 — the SEVEN-DAY window: the total lives in the vote box; the week
  // says whether anybody is reading it.
  const endorsementsRecent = metrics.get("endorsements.7d");
  // OB5 — the position on the front page's list, read from the SAME
  // catalogue document the front page orders, so the two cannot disagree.
  const mostActiveRank = catalog ? mostActiveRankOf(catalog, profile.slug) : null;
  const observed = observedRow(profile, new Date(now));
  const publishedOn = longDate(profile.publishedAt);
  return (
    <section className={PANEL} aria-labelledby={observed.length > 0 ? "observed" : "facts-heading"}>
      <ObservedRow signals={observed} now={now} />
      <h3
        id="facts-heading"
        className={observed.length > 0 ? "m-0 mt-4 text-[13px] font-semibold text-muted-foreground" : H3}
      >
        {BUILD_DETAILS_HEADING}
      </h3>
      {/* ── the four figures (OB5) ─────────────────────────────────── */}
      <dl data-stat-strip className="m-0 mt-2 grid grid-cols-2 gap-2">
        <Stat
          icon={<ChangesIcon className="h-[15px] w-[15px] shrink-0" />}
          label={observedNote(merges, now, BUILD_STAT_LABEL.changes)}
          value={<MetricValue metric={merges} />}
          {...(merges ? {} : { pending: PENDING.activity })}
        />
        <Stat
          icon={<UpvoteIcon className="h-[15px] w-[15px] shrink-0" />}
          label={observedNote(endorsementsRecent, now, BUILD_STAT_LABEL.upvotes)}
          value={<MetricValue metric={endorsementsRecent} />}
        />
        <Stat
          icon={<ActiveIcon className="h-[15px] w-[15px] shrink-0" />}
          label={BUILD_STAT_LABEL.rank}
          value={
            mostActiveRank === null ? (
              DASH
            ) : (
              <AppLink href="/" className="tap underline-offset-4 hover:underline">
                #{mostActiveRank}
              </AppLink>
            )
          }
          title={
            mostActiveRank === null
              ? "Not on the Most active list: its changes are not observed, or it is below the floor"
              : "Its place on the front page's Most active list"
          }
        />
        <Stat
          icon={<ClockIcon className="h-[15px] w-[15px] shrink-0" />}
          label={observedNote(lastTouched, now, BUILD_STAT_LABEL.lastMerge)}
          value={lastTouched ? agoOf(fromEpochSeconds(lastTouched.value), now) : DASH}
          {...(lastTouched ? {} : { pending: PENDING.activity })}
        />
      </dl>
      <div className="mt-3 grid gap-2.5">
        {/* UV1 — WHERE IT PLACED ON THE DAY IT LAUNCHED; absent when there
            is nothing to say. THE ORDER IS THE BOARD'S, read rather than
            derived (OL-2a). */}
        {profile.launch ? (
          <div className={SIDE_ROW}>
            <span className="text-muted-foreground">Rank that day</span>
            <AppLink
              className="tap-h text-right tabular-nums text-foreground underline-offset-4 hover:underline"
              href={`/launches/${profile.launch.day}`}
              title={`${profile.launch.counted} upvotes counted on ${profile.launch.day}${
                profile.launch.ineligible > 0
                  ? `, and ${profile.launch.ineligible} from accounts younger than the launch`
                  : ""
              }`}
            >
              {ordinal(profile.launch.rank)} of {profile.launch.of}
            </AppLink>
          </div>
        ) : null}
        <Fact label="Published" value={publishedOn ?? DASH} title={publishedOn ? "first listed" : "not published yet"} />
        {/* CB2 — the summary over the whole listing, DERIVED FROM WHAT THE
            CARDS ALREADY SAY, never from a separate total (OPC-F). */}
        <Fact label="Taking offers" value={offersSummary(openRoles)} />
      </div>
      {/* PV3 — THE CLEAN-VOTE MARK. */}
      {profile.cleanVotes ? (
        <p className="m-0 mt-3 flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-[1.5] text-muted-foreground">
          <span title={CLEAN_VOTE_TITLE} className="rounded-full bg-sunken px-2 py-px font-medium text-foreground">
            {CLEAN_VOTE_LABEL}
          </span>
        </p>
      ) : null}
    </section>
  );
}

/**
 * PV2 — alternatives, and the reason beside every one. `catalog === null` is
 * NOT the same as "nothing overlaps", so it is not folded into the same
 * branch (the OD5 finding). Ties break alphabetically, so the panel is the
 * same for every reader and the same tomorrow.
 */
function AlternativesPanel({ slug, catalog }: { slug: string; catalog: Catalog }) {
  const alternatives: Alternative[] | null = catalog ? alternativesFor(catalog, slug) : null;
  return (
    <section className={`${PANEL} scroll-mt-[80px]`} id="alternatives" aria-labelledby="alternatives-heading" {...{ [SECTION_ATTRIBUTE]: true }}>
      <h3 id="alternatives-heading" tabIndex={-1} className={`${H3} outline-none`}>
        Alternatives
      </h3>
      {alternatives === null ? (
        // The catalog could not be read. NOT "nothing overlaps": an empty
        // room and a locked door look nothing alike to a reader.
        <p className="m-0 mt-1 text-[13px] leading-[1.45] text-muted-foreground">Couldn&rsquo;t load these just now.</p>
      ) : alternatives.length === 0 ? (
        <p className="m-0 mt-1 text-[13px] leading-[1.45] text-muted-foreground">None yet.</p>
      ) : (
        <ul className="m-0 mt-1 grid list-none p-0">
          {alternatives.map(({ card, reason }) => (
            <li key={card.slug} data-keyrow>
              <AppLink href={`/${card.slug}`} className="tap flex items-center gap-3 py-1.5 no-underline">
                <ProductTile slug={card.slug} thumbnail={card.thumbnail} size={44} />
                <span className="grid min-w-0 leading-[1.35]">
                  <span className="truncate text-[15px] font-semibold text-foreground">{card.slug}</span>
                  {/* THE REASON, not the tagline: why the listing is here. */}
                  <span className="truncate text-[13px] text-muted-foreground">{reason}</span>
                </span>
              </AppLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * RE4 — THE BADGE, AND ITS LINE, for the maintainer rather than for the
 * reader who arrived from a search result. OB7 — each badge a maker can
 * choose: a variant with nothing true to say reads *listed*, so the chooser
 * offers it only when its value differs from the bare badge's. Absent on a
 * deployment with no canonical origin: a snippet copied off a preview host
 * would put that host in somebody's README permanently.
 */
function BadgePanel({ profile, catalog }: { profile: PublicProfile; catalog: Catalog }) {
  const apex = publicApexOrigin();
  if (!apex) return null;
  const merges = metricsByKey(profile.metrics).get("merges.7d");
  const facts = {
    profile,
    rank: catalog ? mostActiveRankOf(catalog, profile.slug) : null,
    merges: merges?.value ?? null,
  };
  const listedValue = badgeValue(profile);
  const choices: BadgeChoice[] = [];
  for (const variant of BADGE_VARIANTS) {
    const value = variant === "listed" ? listedValue : badgeVariantValue(variant, facts);
    if (variant !== "listed" && value === "listed") continue;
    const markdown = badgeMarkdown(apex, profile.slug, variant);
    const html = badgeHtml(apex, profile.slug, value, variant);
    if (markdown && html) choices.push({ id: variant, label: BADGE_VARIANT_LABEL[variant], value, markdown, html });
  }
  if (choices.length === 0) return null;
  return (
    <details className={`${CARD} px-[18px] py-3.5`}>
      <summary
        id="badge-heading"
        className="tap flex cursor-pointer list-none items-center justify-between gap-2 text-[15px] font-semibold text-foreground marker:content-none [&::-webkit-details-marker]:hidden"
      >
        Badge for your README
        <Glyph d="M4 6.5 8 10.5l4-4" />
      </summary>
      <div className="mt-3">
        <BadgeSnippet choices={choices} />
      </div>
    </details>
  );
}

// ─── small pieces ──────────────────────────────────────────────────────────

/** The header card's id — the listing's one keyboard row. */
const HERO_ID = "listing-hero";

/** The header's tile (board `Product`): 92px at a 26px radius, the name's
 *  initials at 28px/600, with the card's own colour ringed 5px round it where
 *  it overlaps the cover band. On a phone it is `ProductTile`'s 52px, at the
 *  phone board's 16px radius, and there is no band to ring it against. */
const HERO_TILE =
  "ring-[5px] ring-card max-sm:ring-0 sm:!h-[92px] sm:!w-[92px] sm:!rounded-[26px] sm:!font-sans sm:!text-title sm:!font-semibold max-sm:!rounded-[16px]";

/** The same tile where there is no band to overlap (AK-1): 64px at an 18px
 *  radius beside the name, under the logo's own hairline. */
const HERO_TILE_PLAIN =
  "sm:!h-[64px] sm:!w-[64px] sm:!rounded-[18px] sm:!font-sans sm:!text-[22px] sm:!font-semibold max-sm:!rounded-[16px]";

/**
 * The header's actions at their small size (AK-1; owner, 2026-12-10: "the
 * big ones make it single line and smaller buttons"): from `sm` up every
 * button and link in the row is a 32px pill at 13px, so five sit on one
 * line. Descendant selectors, because the row holds controls that bring
 * their own size (Follow, I'd use this, the workspace door); the phone keeps
 * each control's own 44px target.
 */
const HERO_ACTION_SMALL =
  "sm:[&_a]:!h-[32px] sm:[&_button]:!h-[32px] sm:[&_a]:!px-3 sm:[&_button]:!px-3 sm:[&_a]:!text-[13px] sm:[&_button]:!text-[13px] sm:[&_a]:!gap-1.5 sm:[&_button]:!gap-1.5 sm:[&_svg]:!h-[13px] sm:[&_svg]:!w-[13px]";

/**
 * The header's right column (AK-1): what the product is asking for, as two
 * numbers, and who is on the crew.
 *
 * NUMBERS, AND EACH A LINK to where it is: the asks' tab, the open seats.
 * A zero is drawn quiet — it is a fact here, not a figure nobody observed:
 * the document says how many are open. The crew is its first faces and a
 * count, to the Crew tab; absent when nobody is named.
 *
 * NOT ON A PHONE: there the header is one column, and the panel would put
 * 150px between the product and its tabs to repeat what the line of facts
 * ("3 asks · 1 open seat"), Help out and the Asks tab's count already say.
 */
function HelpWantedPanel({
  asks,
  seats,
  maintainers,
  asksHref,
  seatsHref,
  crewHref,
}: {
  asks: number;
  seats: number;
  maintainers: readonly Maintainer[];
  asksHref: string;
  seatsHref: string;
  crewHref: string;
}) {
  const cell = "flex flex-col rounded-[10px] bg-card px-3 py-2 no-underline transition-shadow hover:shadow-[inset_0_0_0_1px_oklch(var(--border-strong))]";
  const figure = (count: number) => `text-[22px] font-semibold leading-[1.25] tabular-nums ${count > 0 ? "text-foreground" : "text-muted-foreground"}`;
  const faces = maintainers.slice(0, 4);
  return (
    <aside
      data-hero-help
      aria-labelledby="hero-help-heading"
      className="flex min-w-0 flex-col gap-2.5 self-start rounded-[14px] bg-muted px-4 py-3.5 max-sm:hidden"
    >
      <h2 id="hero-help-heading" className="m-0 text-[13px] font-semibold text-foreground">
        Help wanted
      </h2>
      <div className="grid grid-cols-2 gap-2">
        <AppLink href={asksHref} data-hero-count="asks" className={`${cell} ${FOCUS}`}>
          <span className={figure(asks)}>{asks}</span>
          <span className="text-[13px] text-muted-foreground">{asks === 1 ? "Ask" : "Asks"}</span>
        </AppLink>
        <AppLink href={seatsHref} data-hero-count="seats" className={`${cell} ${FOCUS}`}>
          <span className={figure(seats)}>{seats}</span>
          <span className="text-[13px] text-muted-foreground">{seats === 1 ? "Open seat" : "Open seats"}</span>
        </AppLink>
      </div>
      {maintainers.length > 0 ? (
        <AppLink
          href={crewHref}
          data-hero-crew
          className={`tap-h flex items-center gap-2.5 border-t border-foreground/[0.08] pt-2.5 text-[13px] text-muted-foreground no-underline hover:text-foreground ${FOCUS}`}
        >
          <span aria-hidden="true" className="flex">
            {faces.map((maintainer, index) => (
              <span
                key={maintainer.subjectId}
                className={`grid h-[26px] w-[26px] place-items-center rounded-full bg-card text-[10px] font-semibold text-copy ring-2 ring-muted ${index > 0 ? "-ml-1.5" : ""}`}
              >
                {initialsOf(maintainerLabel(maintainer.displayName))}
              </span>
            ))}
          </span>
          <span>
            <span className="font-semibold text-foreground">{maintainers.length}</span> on the crew
          </span>
        </AppLink>
      ) : null}
    </aside>
  );
}

/** The idea note's tile (board `ProductIdea`): 72px at a 22px radius, white
 *  under a lavender hairline; the phone board's 52px at 16. */

/** The line of facts under the pitch: 13px, a `·` between the entries that
 *  are there and none where one is absent. */
function HeroFacts({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "idea" }) {
  const facts = Children.toArray(children);
  if (facts.length === 0) return null;
  return (
    <div
      data-hero-facts
      className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-[1.4] ${tone === "idea" ? "text-idea-deep/80" : "text-muted-foreground"}`}
    >
      {facts.map((fact, index) => (
        // The dot travels with the fact after it, so a line never ends on one.
        <span key={index} className="inline-flex items-center gap-2">
          {index > 0 ? <span aria-hidden="true">·</span> : null}
          {fact}
        </span>
      ))}
    </div>
  );
}

/** A 16px stroked glyph from one path, as the design draws its icons. */
function Glyph({ d }: { d: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d={d} />
    </svg>
  );
}

/**
 * A facts row's label: the word the design prints, carrying WHEN the figure
 * was observed as its title (SN2 — a metric never travels without its
 * moment).
 */
function observedNote(metric: PublicMetric | undefined, now: number, unit: string) {
  if (!metric) return unit;
  const when = `observed ${agoOf(metric.observedAt, now)}${metric.state === "stale" ? " (stale)" : ""}`;
  return <span title={when}>{unit}</span>;
}

/**
 * The facts card's demand summary, over openings whose lines are already on
 * the page. Picks the STRONGEST claim already made rather than computing a
 * total: two numbers about a small set can be subtracted from each other.
 */
function offersSummary(roles: readonly { demand: Demand }[]): string {
  if (roles.length === 0) return "Not right now";
  const counted = roles
    .map((r) => r.demand)
    .filter((d): d is Extract<Demand, { kind: "counted" }> => d.kind === "counted");
  if (counted.length > 0) {
    const most = counted.reduce((a, b) => (b.pending > a.pending ? b : a));
    return takingOffersLine(most).replace("Taking offers · ", "");
  }
  if (roles.some((r) => r.demand.kind === "few")) return "a few pending";
  return `${roles.length} open`;
}

/**
 * One figure in the stat strip (OB5): a glyph and a label over a value, on
 * the lighter well — two to a row in the side card.
 */
function Stat({
  icon,
  label,
  value,
  title,
  pending,
}: {
  icon: ReactNode;
  label: ReactNode;
  value: ReactNode;
  title?: string;
  /** An unobserved figure's dash says why it is a dash (XP0's convention). */
  pending?: (typeof PENDING)[keyof typeof PENDING];
}) {
  const inert = pending ? pendingProps(pending) : {};
  return (
    <div className="rounded-[14px] bg-well px-3 py-2.5">
      <dt className="text-[13px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          {icon}
          {label}
        </span>
      </dt>
      <dd className="m-0 mt-1 text-card-title font-semibold tabular-nums text-foreground" {...(title ? { title } : {})} {...inert}>
        {value}
      </dd>
    </div>
  );
}

/** One row of the facts card: the label muted, the value tabular. */
function Fact({ label, value, title }: { label: ReactNode; value: ReactNode; title?: string }) {
  return (
    <div className={SIDE_ROW}>
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right tabular-nums text-foreground" {...(title ? { title } : {})}>
        {value}
      </span>
    </div>
  );
}

// ─── the cards both pages are made of ──────────────────────────────────────

/**
 * The cards both product pages are made of (openproduct-redesign OPR-3;
 * boards `Product`, `ProductIdea` and their phone boards).
 *
 * SERVER COMPONENTS, AND PUBLIC. Everything here is drawn from the public
 * product document and is the same for every visitor. The few controls that
 * differ per visitor — "Requested" on a seat you asked for, the crew's "Edit
 * seat", "Add a seat" and "Edit post" — are client islands from `maker/`
 * that render the visitor's control (or nothing) on the server and change
 * only after the overlay answers.
 */

type Maintainer = PublicProfile["maintainers"][number];

/** The open seats' anchor: "Take a seat" and every Help wanted card land here. */
export const SEATS_ANCHOR = "people-wanted";

/** `N open seats`. */
export function openSeatsLabel(count: number): string {
  return count === 1 ? "1 open seat" : `${count} open seats`;
}

/** A card's head: its title, and one small control on the right. */
export function CardHead({ id, title, children }: { id?: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2.5">
      <h2 id={id} tabIndex={-1} className={`${SIDE_TITLE} outline-none`}>
        {title}
      </h2>
      {children}
    </div>
  );
}

/** A reading-column card at the boards' 18px padding and 12px gap. */
export const TAB_CARD = `flex flex-col gap-3 rounded-[16px] bg-card p-[18px] max-sm:gap-2.5 max-sm:p-[14px] scroll-mt-[80px]`;

// ─── crew ──────────────────────────────────────────────────────────────────

/** One person on the crew: a disc of initials, the name, the role. */
function CrewPerson({ maintainer, size }: { maintainer: Maintainer; size: 38 | 44 }) {
  return (
    <li className={`flex items-center ${size === 44 ? "gap-3" : "gap-2.5"}`}>
      <span
        aria-hidden="true"
        className={`grid shrink-0 place-items-center rounded-full bg-sunken font-semibold text-copy ${
          size === 44 ? "h-[44px] w-[44px] text-[15px]" : "h-[38px] w-[38px] text-[13px]"
        }`}
      >
        {initialsOf(maintainerLabel(maintainer.displayName))}
      </span>
      <span className="grid min-w-0 leading-[1.35]">
        {/* CG4 — a link when there is somewhere to go, plain text otherwise;
            the rule lives in `PersonName`. The label is a written fallback,
            never a raw subject id. */}
        <PersonName
          name={maintainerLabel(maintainer.displayName)}
          handle={maintainer.handle}
          className="tap-h truncate text-[15px] font-semibold text-foreground"
        />
        {maintainer.roleLabel ? (
          <span className="truncate text-[13px] text-muted-foreground">{maintainer.roleLabel}</span>
        ) : null}
      </span>
    </li>
  );
}

/** The people on the crew. Every name is there because its owner put it
 *  there (OPC-5, CG3); the list is never derived from a workspace roster. */
export function CrewPeople({ maintainers, size = 38 }: { maintainers: readonly Maintainer[]; size?: 38 | 44 }) {
  if (maintainers.length === 0) return null;
  return (
    <ul id="makers" className="m-0 grid list-none scroll-mt-[80px] gap-3 p-0">
      {maintainers.map((maintainer) => (
        <CrewPerson key={maintainer.subjectId} maintainer={maintainer} size={size} />
      ))}
    </ul>
  );
}

/**
 * The side column's Crew card (board `Product`): the people, then each open
 * seat as a teal row with its dashed ring and "Take it".
 *
 * On an idea whose crew is only its maker (board `ProductIdea`), the dashed
 * lavender slot instead: "Needs a first builder".
 *
 * ABSENT when there is nobody, no seat and no slot to draw.
 */
export function CrewSideCard({
  slug,
  maintainers,
  openRoles,
  needsBuilder = false,
  idea = false,
}: {
  slug: string;
  maintainers: readonly Maintainer[];
  openRoles: readonly PublicRoleOpening[];
  needsBuilder?: boolean;
  /** An idea's page: its seats are on the page itself, not on a Crew tab. */
  idea?: boolean;
}) {
  if (maintainers.length === 0 && openRoles.length === 0 && !needsBuilder) return null;
  return (
    <section id="crew" aria-labelledby="crew-heading" className={`${SIDE_CARD} scroll-mt-[80px]`} {...{ [SECTION_ATTRIBUTE]: true }}>
      {/* The board's head: "Crew", and for the crew "Add a seat" — a link to
          where the seat form is, drawn after load. */}
      <CardHead id="crew-heading" title="Crew">
        <span className="flex items-center gap-2">
          <AddSeatLink slug={slug} href={idea ? "#people-wanted" : `/${slug}/crew#people-wanted`} />
          <SectionEditLink slug={slug} card="people" what="the crew" />
        </span>
      </CardHead>
      <CrewPeople maintainers={maintainers} />
      {needsBuilder ? (
        <div
          data-needs-builder
          className="flex items-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed border-idea/[0.35] px-3 py-2.5 text-[15px] text-idea-deep"
        >
          {IDEA_NEEDS_BUILDER}
        </div>
      ) : (
        openRoles.map((role) => (
          <div key={role.id} className={SEAT_ROW}>
            <span className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden="true" className={`${SEAT_RING} h-[32px] w-[32px] border-[1.5px]`} />
              <span className="min-w-0 break-words text-[15px] text-foreground">{role.title}</span>
            </span>
            <SeatAction slug={slug} openingId={role.id} title={role.title} joinLinkRef={role.joinLinkRef} quiet idea={idea} />
          </div>
        ))
      )}
    </section>
  );
}

/**
 * Open seats (boards `Product` Crew tab, `ProductIdea`): each seat as a teal
 * row — the dashed ring, the role, what it asks for — with "Take the seat".
 *
 * The apply door is a LINK, not a form: applying needs sign-in and the join
 * page on the Orunbase console handles that; there is no anonymous write
 * anywhere (OD4, seam edge S5). No door, no button.
 *
 * ABSENT WHEN NOTHING IS OPEN, unless `always` (the Crew tab keeps the card,
 * so the crew has somewhere to add the first seat).
 */
export function OpenSeatsCard({
  slug,
  openRoles,
  always = false,
  idea = false,
}: {
  slug: string;
  openRoles: readonly PublicRoleOpening[];
  always?: boolean;
  /** An idea's page: where a plain seat form comes back to. */
  idea?: boolean;
}) {
  // Nothing open and no standing card: a visitor's page has none. The crew
  // still needs somewhere to open the first seat, drawn after load.
  if (openRoles.length === 0 && !always) return <SeatsStarter slug={slug} />;
  return (
    <section id="people-wanted" aria-labelledby="seats-heading" className={TAB_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
      <CardHead id="seats-heading" title="Open seats">
        <span className="flex items-center gap-2">
          <AddSeatLink slug={slug} />
          <SectionEditLink slug={slug} card="people" what="the open seats" />
        </span>
      </CardHead>
      {openRoles.length === 0 ? (
        <p className="m-0 text-[15px] text-muted-foreground">No seat is open right now.</p>
      ) : (
        <ul className="m-0 grid list-none gap-2.5 p-0">
          {openRoles.map((role) => (
            <li key={role.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-[14px] bg-seat-wash px-3.5 py-3">
              <span aria-hidden="true" className={`${SEAT_RING} h-[40px] w-[40px] border-2 max-sm:h-[36px] max-sm:w-[36px]`} />
              <div className="min-w-0 flex-[1_1_220px]">
                <div className="break-words text-card-title font-semibold tracking-[-0.015em] text-foreground max-sm:text-[15px]">
                  {role.title}
                </div>
                {/* CB2's demand line — floored at three by the API, never
                    here. The page renders the sentence the contract chose
                    and never sees a raw count (OPC-F). */}
                {role.commitment || demandLine(role.demand) ? (
                  <div className="text-[13px] text-muted-foreground">
                    {[role.commitment, demandLine(role.demand)].filter(Boolean).join(" · ")}
                  </div>
                ) : null}
                {role.description ? (
                  <p className="m-0 mt-1.5 max-w-[68ch] text-[15px] leading-[1.5] text-copy">{role.description}</p>
                ) : null}
              </div>
              <SeatAction slug={slug} openingId={role.id} title={role.title} joinLinkRef={role.joinLinkRef} />
              {/* The seat's form, for the crew, under its own row. */}
              <SeatFormSlot
                slug={slug}
                idea={idea}
                seat={{ id: role.id, title: role.title, description: role.description, commitment: role.commitment }}
              />
            </li>
          ))}
        </ul>
      )}
      {/* "Add a seat" opens here. */}
      <SeatFormSlot slug={slug} seat={null} idea={idea} />
    </section>
  );
}

// ─── built with, in the open ───────────────────────────────────────────────

/** The dots before the "Built with" pills, in the board's order — decoration
 *  that tells one pill from the next, and nothing else. */
const STACK_DOTS = ["bg-muted-foreground", "bg-version", "bg-amber", "bg-seat", "bg-brand-amber-inverted", "bg-idea"] as const;

/** What a listing is built with: its stated stack, the components its
 *  workspace published and where it is hosted — each said once. */
export function builtWithOf(profile: PublicProfile, options: { hosting?: boolean } = {}): string[] {
  const components = profile.components ?? [];
  return [
    ...new Set([
      ...profile.stack,
      ...components.map((component) => (component.kind ? `${component.kind} · ${component.name}` : component.name)),
      ...(profile.hosting && options.hosting !== false ? [labelOf("hosting", profile.hosting) ?? profile.hosting] : []),
    ]),
  ];
}

/** BUILT WITH (board `Product`): pills, a dot and a word. ABSENT when the
 *  listing states nothing — which is different from being built with nothing. */
export function BuiltWithCard({ entries, editSlug }: { entries: readonly string[]; editSlug?: string }) {
  if (entries.length === 0) return null;
  return (
    <section className={SIDE_CARD} id="components" aria-labelledby="stack-heading">
      <CardHead id="stack-heading" title="Built with">
        {editSlug ? <SectionEditLink slug={editSlug} card="topics" what="the stack" /> : null}
      </CardHead>
      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
        {entries.map((entry, index) => (
          <li key={entry} className={STACK_PILL}>
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${STACK_DOTS[index % STACK_DOTS.length]}`} />
            {entry}
          </li>
        ))}
      </ul>
    </section>
  );
}

export { repositoryLabel } from "./where-it-runs";

/**
 * IN THE OPEN (boards `Product`, `ProductIdea`): where the work is, as
 * label/value rows — the repository, the workspace, the pricing. Each row
 * only when the listing has it. `lead` is the idea page's own first rows
 * (its stage, when it was posted); `emptyRepository` says "Not started"
 * where an idea has no repository yet.
 */
export function InTheOpenCard({
  profile,
  lead,
  emptyRepository = false,
  pricing: showPricing = true,
}: {
  profile: PublicProfile;
  lead?: ReactNode;
  emptyRepository?: boolean;
  /** False where the page already shows the pricing (About's Details). */
  pricing?: boolean;
}) {
  const pricing = showPricing ? profile.pricing : null;
  if (!lead && !(emptyRepository && !profile.repoUrl) && !pricing) return null;
  return (
    <section className={SIDE_CARD} aria-labelledby="open-heading">
      <h2 id="open-heading" className={SIDE_TITLE}>
        In the open
      </h2>
      <div className="grid gap-2.5">
        {lead}
        {/* LR6: the repository and the workspace are tiles in the header
            card now (`where-it-runs-strip.tsx`); what is left here is the
            sentence for a product with no repository yet. */}
        {!profile.repoUrl && emptyRepository ? (
          <div className={SIDE_ROW}>
            <span className="text-muted-foreground">Repository</span>
            <span className="text-right text-foreground">Not started</span>
          </div>
        ) : null}
        {/* PP3 — pricing, authored, and the hover says so (WC-3). */}
        {pricing ? (
          <div className={SIDE_ROW}>
            <span className="text-muted-foreground">Pricing</span>
            <AppLink
              href={pricingPath(pricing)}
              title={PRICING_PROVENANCE_NOTE}
              className="tap-h text-right text-link underline-offset-[3px] hover:underline"
            >
              {labelOf("pricing", pricing) ?? pricing}
            </AppLink>
          </div>
        ) : null}
      </div>
    </section>
  );
}

// ─── milestones, details ───────────────────────────────────────────────────

/** `3 OF 4 SHIPPED` (the mark's class uppercases it), or null with nothing
 *  to count. */
export function shippedMark(counts: MilestoneCounts | null | undefined): string | null {
  const progress = milestoneProgress(counts);
  return progress ? `${progress} shipped` : null;
}

/**
 * Milestones (board `Product`, About tab): each with its shipped state, its
 * title and summary, and its code; "N OF M SHIPPED" in the head.
 *
 * A shipped milestone wears the amber check; one that has not shipped a
 * clock on the sunken fill, with its title in the muted ink. The state is
 * also SAID (`Shipped` / `Not shipped yet`), so it does not depend on a
 * colour or a glyph. `children` is the crew's manager, drawn after load.
 */
export function MilestonesCard({
  milestones,
  counts,
  editSlug,
  children,
}: {
  milestones: readonly PublicMilestone[];
  counts: MilestoneCounts | null | undefined;
  children?: ReactNode;
  /** The product whose crew gets "Edit" beside the heading (2026-12-01). */
  editSlug?: string;
}) {
  const mark = shippedMark(counts);
  return (
    <section id="milestones" aria-labelledby="milestones-heading" className={TAB_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
      <CardHead id="milestones-heading" title="Milestones">
        <span className="flex items-center gap-2">
          {mark ? (
            <span data-shipped-mark className="font-mono text-mono-label uppercase text-amber-ink">
              {mark}
            </span>
          ) : null}
          {editSlug ? <SectionEditLink slug={editSlug} card="product" what="milestones" /> : null}
        </span>
      </CardHead>
      {milestones.length === 0 ? (
        <p className="m-0 text-[15px] text-muted-foreground">No milestones yet.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {milestones.map((milestone, index) => {
            const shipped = milestone.shippedAt !== null;
            return (
              <li
                key={`${milestone.code}-${index}`}
                data-milestone={shipped ? "shipped" : "open"}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-2.5 first:border-t-0"
              >
                <span
                  aria-hidden="true"
                  className={`grid h-[28px] w-[28px] shrink-0 place-items-center rounded-full ${
                    shipped
                      ? "bg-[linear-gradient(135deg,oklch(var(--brand-amber-inverted)),oklch(var(--brand-amber)))] text-card"
                      : "bg-sunken text-muted-foreground"
                  }`}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d={shipped ? "M5 12l5 5 9-10" : "M12 6v6l4 2"} />
                  </svg>
                </span>
                <span className="flex min-w-0 flex-[1_1_240px] flex-col">
                  <span className={`break-words text-[15px] font-semibold ${shipped ? "text-foreground" : "text-muted-foreground"}`}>
                    {milestone.title}
                    <span className="sr-only"> — {shipped ? "Shipped" : "Not shipped yet"}</span>
                  </span>
                  {milestone.summary ? (
                    <span className="break-words text-[13px] text-muted-foreground">{milestone.summary}</span>
                  ) : null}
                </span>
                <span className="font-mono text-label text-muted-foreground">{milestone.code}</span>
              </li>
            );
          })}
        </ol>
      )}
      {children}
    </section>
  );
}

export interface DetailTile {
  readonly label: string;
  readonly value: string;
  readonly href?: string;
  readonly external?: boolean;
}

/** The host a "Live on" tile names, or the address itself when it does not parse. */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * The Details tiles (board `Product`, About tab): category, licence, what it
 * is built on, pricing, where it is live. ONLY THE TILES THE DATA HAS — a
 * listing that has not answered a question gets no tile for it, never a tile
 * that says "Other" or a dash (CT1, OPC-C).
 */
export function detailTiles(profile: PublicProfile): DetailTile[] {
  const tiles: DetailTile[] = [];
  if (profile.category) {
    tiles.push({
      label: "Category",
      value: labelOf("category", profile.category) ?? profile.category,
      href: topicPath(profile.category),
    });
  }
  if (profile.licence) tiles.push({ label: "Licence", value: profile.licence });
  if (profile.hosting) tiles.push({ label: "Built on", value: labelOf("hosting", profile.hosting) ?? profile.hosting });
  if (profile.pricing) {
    tiles.push({
      label: "Pricing",
      value: labelOf("pricing", profile.pricing) ?? profile.pricing,
      href: pricingPath(profile.pricing),
    });
  }
  if (profile.liveUrl) tiles.push({ label: "Live on", value: hostOf(profile.liveUrl), href: profile.liveUrl, external: true });
  return tiles;
}

export function DetailsCard({ tiles, editSlug }: { tiles: readonly DetailTile[]; editSlug?: string }) {
  if (tiles.length === 0) return null;
  return (
    <section id="details" aria-labelledby="details-heading" className={TAB_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
      <CardHead id="details-heading" title="Details">
        {editSlug ? <SectionEditLink slug={editSlug} card="topics" what="the details" /> : null}
      </CardHead>
      <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-2">
        {tiles.map((tile) => (
          <div key={tile.label} data-detail-tile className="flex flex-col rounded-[14px] bg-well px-3 py-2.5">
            <dt className="text-[13px] text-muted-foreground">{tile.label}</dt>
            <dd className="m-0 break-words text-[15px] font-semibold text-foreground">
              {tile.href ? (
                tile.external ? (
                  <a href={tile.href} rel="noreferrer noopener" className="tap text-foreground underline-offset-[3px] hover:underline">
                    {tile.value}
                  </a>
                ) : (
                  <AppLink href={tile.href} className="tap text-foreground underline-offset-[3px] hover:underline">
                    {tile.value}
                  </AppLink>
                )
              ) : (
                tile.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ─── updates ───────────────────────────────────────────────────────────────

/**
 * A product's published posts, as the board's "Updates" list: one
 * `ProductPostCard` each, in its `product` variant (no product row — the page
 * is the product).
 *
 * A DRAFT IS NEVER HERE: the list is the public read, and the card itself
 * draws nothing for a post that is not published.
 *
 * "Edit post" is the crew's, drawn after load: in the card's last line, or —
 * for a Help wanted ticket, which has no last line — under it.
 */
export function PostList({
  slug,
  posts,
  milestoneCounts,
  returnTo,
  seatHref,
  headingLevel = 3,
}: {
  slug: string;
  posts: readonly PublicProductPost[];
  milestoneCounts: MilestoneCounts | null | undefined;
  returnTo: string;
  seatHref: string;
  /** The cards' headline level: `2` straight under the page's `h1` (the
   *  Updates tab), `3` under a section's own `h2` (an idea's page). */
  headingLevel?: 2 | 3;
}) {
  return (
    <>
      {posts.map((post) => (
        <div key={post.id} data-update className="grid grid-cols-[minmax(0,1fr)] gap-1">
          <ProductPostCard
            post={post}
            variant="product"
            returnTo={returnTo}
            milestoneCounts={milestoneCounts ?? null}
            seatHref={seatHref}
            headingLevel={headingLevel}
            actions={post.kind === "seat" ? undefined : <EditPostLink slug={slug} postId={post.id} />}
          />
          {post.kind === "seat" ? (
            <div className="flex justify-end px-2 text-[13px] empty:hidden">
              <EditPostLink slug={slug} postId={post.id} />
            </div>
          ) : null}
        </div>
      ))}
    </>
  );
}

// ─── talk ──────────────────────────────────────────────────────────────────

type Discussion = Awaited<ReturnType<typeof fetchDiscussion>>;


/**
 * Talk (boards `Product` Talk tab, `ProductIdea`, and their phone boards;
 * openproduct-redesign OPR-4, design §7).
 *
 *   the composer   one field, the thread's kind, who can see it, and the
 *                  button — a plain form, the same for every visitor
 *   the filter     All / Public, and Private for a signed-in reader
 *   the threads    the product's PUBLIC threads, drawn here; each opens at
 *                  its own address, where its replies are
 *   Discussion     the one conversation under the product, with its box
 *
 * NOTHING PRIVATE IS IN THIS RENDER. `fetchDiscussion` is the public read,
 * which holds no private thread; a reader's private threads arrive in their
 * own browser after load (`talk/talk-list.tsx`), so this stays one cached
 * document for everybody (I6).
 */
export function TalkCards({
  slug,
  discussion,
  onPage = false,
}: {
  slug: string;
  discussion: Discussion;
  /** An idea's page: the conversation is on the page itself, not on a tab. */
  onPage?: boolean;
}) {
  // The count beside the heading is of VISIBLE posts, which is what a
  // reader can see.
  const comments = discussion?.launch?.posts.length ?? 0;
  return (
    <>
      {/* `null` is "the threads could not be read", which is not "there are
          none" (OD5): the section then claims no count and no emptiness. */}
      <TalkSection slug={slug} threads={discussion?.threads ?? null} onPage={onPage} />

      <section id="discussion" aria-labelledby="discussion-heading" className={SECTION_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2">
          <h2 id="discussion-heading" tabIndex={-1} className={`${BOARD_CARD_TITLE} outline-none`}>
            Discussion{" "}
            <span className="ml-1 text-[13px] font-normal tracking-normal text-muted-foreground">
              {/* OPP14 — the document's count, plus what this browser just
                  posted and the document has not caught up with. */}
              <LiveCount base={comments} conversation={conversationKey("listing", slug)} one="comment" many="comments" />
            </span>
          </h2>
          {/* FO2 — the forum: the same conversation at an address of its
              own, plus every thread about this product. */}
          <AppLink
            href={listingForumPath(slug)}
            className="tap text-[13px] font-semibold text-link no-underline hover:underline hover:underline-offset-[3px]"
          >
            Open the {LISTING_FORUM_TITLE.toLowerCase()}
          </AppLink>
        </div>
        {/* DQ0b — the comment box FIRST: something to say, and what other
            people said. */}
        <Comments slug={slug} launch={discussion?.launch ?? null} onPage={onPage} />
      </section>

    </>
  );
}

/** CB-1 — the hero image as the header's band, or nothing (the plain fill). */
function CoverImage({ media }: { media: PublicProfile["media"] }) {
  const hero = heroOf(media ?? []);
  if (!hero) return null;
  const image = imageSourceOf(hero.value, publicApiBase(), "(min-width: 1400px) 1340px, 100vw");
  return (
    <img
      src={image.src}
      srcSet={image.srcSet}
      sizes={image.sizes}
      alt=""
      loading="lazy"
      decoding="async"
      data-cover-image
      className="h-full w-full object-cover"
    />
  );
}
