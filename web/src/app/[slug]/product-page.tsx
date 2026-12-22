import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fragment, type ReactNode } from "react";

import {
  BADGE_VARIANTS,
  BADGE_VARIANT_LABEL,
  INSTALL_HEADING,
  LISTING_FORUM_TITLE,
  badgeHtml,
  badgeMarkdown,
  badgeValue,
  badgeVariantValue,
  breadcrumbJsonLd,
  cardMark,
  heroOf,
  labelOf,
  launchHealth,
  listingForumPath,
  listingJsonLd,
  mostActiveRankOf,
  thumbnailOf,
  topicPath,
  type HelpItem,
  type MediaThumbnail,
  type MilestoneCounts,
  type ProductPostsPage,
  type PublicMilestone,
  type PublicProductPost,
  type PublicProfile,
} from "@openproduct/contracts";

import { FollowProduct } from "../feed/follow-product";
import { SECTION_COLUMNS } from "../feed/side-cards";
import { initialsOf } from "../feed/tile";
import { fetchHelp } from "../help/help-api";
import { HelpCard } from "../help/help-card";
import { ProductPostCard } from "../posts/post-card";
import { PostFooter } from "../posts/post-footer";
import { pictureSrc } from "../posts/post-share-subject";
import { fetchProductPosts } from "../posts/posts-api";
import {
  fetchDiscussion,
  fetchListing,
  fetchPublicDirectory,
  maintainerLabel,
  publicApexOrigin,
  publicApiBase,
  type ListingRead,
} from "../public-api";
import { TalkSection } from "../talk/talk-section";
import { PersonName } from "../ui/bits";
import { LiveCount } from "../ui/conversation-live";
import { Cover } from "../ui/cover";
import { BTN_INK, BTN_SOFT, CARD, FOCUS, SECTION_PAGE, SIDE_CARD, SIDE_TITLE } from "../ui/design";
import { G_CHECK, G_OUT, Glyph } from "../ui/glyph";
import { JsonLd } from "../ui/json-ld";
import { AppLink } from "../ui/link";
import { conversationKey } from "../ui/live-posts";
import { metricsByKey } from "../ui/metric";
import { MilestoneBars } from "../ui/milestone-bars";
import { cardMeta, productCopy } from "../ui/og";
import { ordinal } from "../ui/ordinal";
import { ProductStats } from "../ui/product-stats";
import { ProductTile } from "../ui/product-tile";
import { ReportControl } from "../ui/report-control";
import { SaveControl } from "../ui/save-control";
import { ShareButton } from "../ui/share-button";
import type { ShareSubject } from "../ui/share-subject";
import { StageTag } from "../ui/stage-tag";
import { DelistedNote, ListingTombstone } from "../ui/tombstone";
import { VoteBox } from "../ui/vote-box";

import { AnchorForward } from "./anchor-forward";
import { askRowId } from "./asks/asks-view";
import { HelpedCard } from "./asks/helped-card";
import { BackLink } from "./back-link";
import { BadgeSnippet, type BadgeChoice } from "./badge-snippet";
import { Changes } from "./changes";
import { Comments } from "./comments";
import { Gallery } from "./gallery";
import { InstallLine } from "./install-line";
import { LaunchHealth } from "./launch-health";
import { MakerHeaderActions, ProductPitch, VisitorOnly } from "./maker/details";
import { makerSlotProperty, type MakerSlotName } from "./maker/gate";
import { CrewRoles, EditPostLink, FinishListing, MilestonesManager, NeedsYou, NewPostRow, OrunbaseCard, ViewSwitch } from "./maker/lazy";
import { CrewNoticeLine } from "./maker/notice";
import { MakerReserve } from "./maker/reserve";
import { AddSeatLink, EditSeat, SeatFormSlot } from "./maker/seats";
import { SectionEditLink } from "./maker/section-edit";
import {
  GALLERY_SIZES,
  SCREENSHOT_CAPTION_LEAD,
  SCREENSHOT_CAPTION_TAIL,
  SCREENSHOT_SIZES,
  imageSourceOf,
  mediaPanelOf,
  screenshotCaption,
  type ImageSource,
} from "./media";
import { BuiltWithCard, DetailsCard, SimilarCard, builtWithOf, longDay } from "./product-side";
import { MakerReserveBoot } from "./reserve-boot";
import { SECTION_ATTRIBUTE, SECTION_PROSE } from "./sections";
import { MakerText } from "../ui/maker-text";
import {
  PRODUCT_HOME_TAB,
  PRODUCT_TABS_LABEL,
  PRODUCT_TAB_LABELS,
  productTabLinks,
  productTabPath,
  productUpdatesPagePath,
  type ProductTab,
} from "./tabs";
import { liveAction, stageStartOf } from "./where-it-runs";
import { WhereItRunsStrip } from "./where-it-runs-strip";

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

/** LR-11 — the three facets the crew edits from this page. */
function facetsOf(profile: PublicProfile): { category: string | null; hosting: string | null; pricing: string | null } {
  return { category: profile.category ?? null, hosting: profile.hosting ?? null, pricing: profile.pricing ?? null };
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

// ─── the page ──────────────────────────────────────────────────────────────

/** A card of the reading column. */
const TAB_CARD =
  "flex flex-col gap-3 rounded-[16px] border border-border bg-card px-[22px] py-5 max-sm:px-4 max-sm:py-[18px] scroll-mt-[80px]";

/** The open seats' anchor: "Take a seat" lands here. */
const SEATS_ANCHOR = "people-wanted";

/** What a tab with nothing in it says. */
const EMPTY =
  "m-0 rounded-[16px] border border-dashed border-border-strong px-5 py-10 text-center text-[14px] text-muted-foreground";

/** What a product shares: its cover when it has one, else a drawn card. */
function productShare(profile: PublicProfile, cover: MediaThumbnail | null, logo: MediaThumbnail | null): ShareSubject {
  const line = profile.tagline ?? "A product built in the open";
  return {
    path: `/${profile.slug}`,
    product: { slug: profile.slug, name: profile.slug, logo },
    what: "product",
    kind: "Product",
    title: line,
    text: `${profile.slug}: ${line}`,
    facts: "",
    image: cover ? { src: pictureSrc(cover, 800), alt: cover.alt } : null,
  };
}

/** The posts Updates draws. A post that asks for help is on Help wanted
 *  while its ask or seat is open, so it is not here as well; once closed it
 *  is history, and history is here. */
export function updatesOf(posts: readonly PublicProductPost[], help: readonly HelpItem[]): PublicProductPost[] {
  const seatOpen = help.some((item) => item.kind === "seat");
  return posts.filter((post) => (post.ask ? post.ask.status !== "open" : post.kind !== "seat" || !seatOpen));
}

/**
 * A product's page (RD-5): the way back, the header card with the picture on
 * its right, five tabs, and the cards beside them.
 *
 * THE SAME BYTES FOR EVERY VISITOR (I6). What a visitor has done (followed,
 * upvoted, saved, voted) and what only the crew sees arrive after load.
 */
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
  // All anonymous, all cached for a minute, and concurrent. The first page of
  // posts and the help list are read on every tab, because the tabs carry
  // their counts; the discussion only by the tab that draws it.
  const [catalog, first, older, allHelp, discussion] = await Promise.all([
    fetchPublicDirectory(),
    fetchProductPosts(slug, null),
    cursor ? fetchProductPosts(slug, cursor) : Promise.resolve(null),
    fetchHelp(),
    tab === "talk" ? fetchDiscussion(slug) : Promise.resolve(null),
  ]);
  const now = Date.now();
  const help = allHelp ? allHelp.filter((item) => item.product.slug === slug) : null;
  const updates = first ? updatesOf(first.posts, help ?? []).length : 0;
  const here = productTabPath(slug, tab);
  const logo = thumbnailOf(profile.media);
  const cover = heroOf(profile.media ?? [])?.value ?? null;
  const facts = [
    profile.category ? (labelOf("category", profile.category) ?? profile.category) : null,
    profile.hosting ? (labelOf("hosting", profile.hosting) ?? profile.hosting) : null,
  ];
  const live = liveAction(profile);

  return (
    <main className={`${SECTION_PAGE} !gap-3.5 max-sm:!gap-2.5`}>
      {/* TS3 — a DELISTED listing renders in full and says so. */}
      {read.tombstone ? <DelistedNote tombstone={read.tombstone} /> : null}
      <Records profile={profile} tab={tab} />
      <AnchorForward slug={slug} tab={tab} />
      <BackLink slug={slug} />

      {/* FR4 — a listing is ONE row, so `u` upvotes it without the reader
          having tabbed to anything first. */}
      <section
        id="listing-hero"
        data-keyrow
        aria-label={slug}
        className={`${CARD} grid grid-cols-[minmax(0,1fr)_minmax(0,46%)] max-[1100px]:grid-cols-[minmax(0,1fr)]`}
      >
        <div className="grid min-w-0 content-start justify-items-start gap-3.5 p-6 max-[1100px]:p-[18px]">
          <div className="flex max-w-full items-center gap-4">
            <ProductTile slug={slug} thumbnail={logo} size={68} />
            <div className="min-w-0">
              <h1 className="m-0 text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-foreground [overflow-wrap:anywhere] max-sm:text-[23px]">
                {slug}
              </h1>
              <p data-hero-facts className="m-0 mt-0.5 text-[12px] text-muted-foreground">
                {facts.filter(Boolean).map((fact, index) => (
                  <Fragment key={fact}>
                    {index > 0 ? " · " : null}
                    {index === 0 && profile.category ? (
                      <AppLink href={topicPath(profile.category)} className={`tap text-muted-foreground no-underline hover:underline ${FOCUS}`}>
                        {fact}
                      </AppLink>
                    ) : (
                      fact
                    )}
                  </Fragment>
                ))}
              </p>
            </div>
          </div>
          <span data-hero-stage className="flex">
            <StageTag stage={profile.stage} />
          </span>
          {/* The one-line pitch — and, for the crew, the form that edits it
              in place. */}
          <ProductPitch slug={slug} tagline={profile.tagline} tryUrl={profile.tryUrl} links={profile.links ?? []} tipLinks={profile.tipLinks ?? []} start={stageStartOf(profile)} look="shipping" facets={facetsOf(profile)} />
          <ProductStats slug={slug} upvotes={metricsByKey(profile.metrics).get("endorsements.total")?.value ?? 0} followers={profile.followers} />
          {/* LR-11 — the crew's "Finish your listing", after load. */}
          <FinishListing slug={slug} tagline={profile.tagline} facets={facetsOf(profile)} stackCount={profile.stack.length} />
          <div data-hero-actions className="flex w-full flex-wrap items-center gap-2">
            {/* "OPEN IT" in production, "TRY IT" on a stage link (SC-2). No
                address, no button. Alone on its line on a phone. */}
            {live ? (
              <a href={live.href} rel="noreferrer noopener" data-try-it className={`${BTN_INK} max-sm:w-full ${FOCUS}`}>
                {live.label}
                <Glyph d={G_OUT} size={16} />
              </a>
            ) : null}
            <MakerHeaderActions slug={slug} look="shipping" />
            {/* A crew does not follow its own product (`VisitorOnly`). */}
            <VisitorOnly slug={slug}>
              <FollowProduct slug={slug} returnTo={here} />
            </VisitorOnly>
            <VoteBox slug={slug} count={null} returnTo={here} shape="hero" />
            <SaveControl slug={slug} />
            <ShareButton look="round" subject={productShare(profile, cover, logo)} label={`Share ${slug}`} />
          </div>
        </div>
        <Cover
          slug={slug}
          cover={cover}
          logo={logo}
          eager
          alt={cover?.alt ?? ""}
          className="my-6 mr-6 self-start rounded-[12px] border border-border max-[1100px]:order-first max-[1100px]:m-0 max-[1100px]:rounded-b-none max-[1100px]:rounded-t-[15px] max-[1100px]:border-x-0 max-[1100px]:border-t-0"
        />
        <WhereItRunsStrip profile={profile} />
      </section>

      <MakerChrome slug={slug} />

      {/* LINKS, NOT BUTTONS: each tab is an address of its own and a cached
          document of its own (`tabs.ts`), so a tab can be shared, bookmarked
          and opened beside another. */}
      <nav aria-label={PRODUCT_TABS_LABEL} className="min-w-0 overflow-x-auto p-0.5 max-sm:[scrollbar-width:none]">
        <ul className="m-0 flex list-none gap-1 p-0">
          {productTabLinks(slug, tab, { updates, asks: help?.length ?? 0 }).map((link) => (
            <li key={link.tab} className="shrink-0">
              <AppLink
                href={link.href}
                scroll={false}
                aria-current={link.current ? "page" : undefined}
                data-product-tab={link.tab}
                data-warm=""
                className={`${PRODUCT_TAB} ${link.current ? "bg-secondary font-semibold" : "font-medium hover:bg-page-hover"} ${FOCUS}`}
              >
                {link.label}
                {/* The same for every visitor, so it caches with the page. */}
                {link.count !== null ? (
                  <span data-tab-count className="text-[12px] font-normal">
                    {link.count}
                    {link.tab === "updates" && first?.next ? "+" : null}
                  </span>
                ) : null}
              </AppLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className={SECTION_COLUMNS}>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3" data-tab-panel={tab}>
          {tab === "about" ? <AboutTab profile={profile} now={now} /> : null}
          {tab === "updates" ? <UpdatesTab slug={slug} posts={cursor ? older : first} help={help ?? []} cursor={cursor} /> : null}
          {tab === "asks" ? <HelpTab slug={slug} help={help} /> : null}
          {tab === "crew" ? <CrewTab profile={profile} help={help} /> : null}
          {tab === "talk" ? <TalkCards slug={slug} discussion={discussion} /> : null}
        </div>
        <aside className="grid min-w-0 gap-3">
          {/* SC-4 — the Orunbase card, at the top of the rail: the crew's
              own, after load (design §3.4). The slot is empty in every
              visitor's page; the crew's browser holds its room. */}
          <MakerSlot name="orunbase">
            <OrunbaseCard slug={slug} />
          </MakerSlot>
          <DetailsCard profile={profile} now={now} />
          <BuiltWithCard slug={slug} entries={builtWithOf(profile)} />
          <SimilarCard slug={slug} catalog={catalog} />
          <ListingFacts profile={profile} catalog={catalog} now={now} />
          {/* TS3 — the report door: last and quietest, opened by intent. */}
          <ReportControl subjectKind="listing" subjectRef={slug} returnTo={here} bare />
        </aside>
      </div>
    </main>
  );
}

/** One tab: a 40px pill on the page itself, the open one filled. */
const PRODUCT_TAB =
  "inline-flex h-[40px] items-center gap-[7px] whitespace-nowrap rounded-full px-3.5 text-[14px] text-foreground no-underline transition-colors max-sm:h-[44px] max-sm:px-3";

/** A reading card's heading: 18px. */
function TabHead({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2.5">
      <h2 id={id} tabIndex={-1} className="m-0 text-[18px] font-semibold leading-[1.3] tracking-[-0.015em] text-foreground outline-none">
        {title}
      </h2>
      {children}
    </div>
  );
}

// ─── about ─────────────────────────────────────────────────────────────────

/**
 * About: what it does and its pictures, then the milestones. What changed
 * and the launches follow, each only when there is something in it.
 */
function AboutTab({ profile, now }: { profile: PublicProfile; now: number }) {
  const base = publicApiBase();
  const plan = mediaPanelOf(profile.media, new Date(now));
  return (
    <>
      <section id="about" aria-labelledby="about-heading" className={TAB_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
        <TabHead id="about-heading" title="What it does">
          <SectionEditLink slug={profile.slug} card="about" what="what it does" />
        </TabHead>
        {profile.pitch ? (
          // The maintainer's own words. NEVER markup: `MakerText` reads the
          // comments' safe subset, so a list and bold are drawn as such and
          // everything else stays the text it was.
          <MakerText text={profile.pitch} className={SECTION_PROSE} />
        ) : (
          <p className="m-0 text-[14px] leading-[1.55] text-muted-foreground">Nothing written here yet.</p>
        )}
        {/* PV2 — HOW TO GET IT, right after what it is. ABSENT WHEN THERE IS
            NONE, never an empty box (OPC-C). */}
        {profile.installLine ? (
          <div id="install" aria-labelledby="install-heading">
            <h3 id="install-heading" className="m-0 text-[13px] font-semibold text-foreground">
              {INSTALL_HEADING}
            </h3>
            <InstallLine command={profile.installLine} />
          </div>
        ) : null}
        {/* MD2 — the maker's pictures and the dated automated capture; the
            cover is in the header. NOTHING when there are no rows: never a
            generated image, never a stock one (VC4). */}
        {plan.gallery.length > 0 ? (
          <Gallery pictures={plan.gallery.map((item) => imageSourceOf(item.value, base, GALLERY_SIZES))} />
        ) : null}
        {plan.screenshot ? <Capture source={imageSourceOf(plan.screenshot.value, base, SCREENSHOT_SIZES)} at={plan.screenshot.provenance.observedAt} /> : null}
      </section>

      <MilestonesCard milestones={profile.milestones ?? []} counts={profile.milestoneCounts} editSlug={profile.slug}>
        <MakerSlot name="milestones">
          <MilestonesManager slug={profile.slug} />
        </MakerSlot>
      </MilestonesCard>

      {/* PV4 — WHAT CHANGED. Absent entirely when there is no earlier
          snapshot — see `changes.tsx`. */}
      <Changes changes={profile.changes} now={now} />
      <LaunchesCard launches={profile.launches} latest={profile.launch} />
    </>
  );
}

/** The automated screenshot, which says that it is one and when it was
 *  taken (MD2). */
function Capture({ source, at }: { source: ImageSource; at: string }) {
  const caption = screenshotCaption(at);
  return (
    <figure className="m-0" data-capture>
      <img
        src={source.src}
        srcSet={source.srcSet}
        sizes={source.sizes}
        width={source.width}
        height={source.height}
        alt={source.alt}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full rounded-[12px] border border-border"
      />
      <figcaption className="mt-2 text-[13px] leading-[1.5] text-muted-foreground">
        {SCREENSHOT_CAPTION_LEAD} <time dateTime={caption.iso}>{caption.day}</time>. {SCREENSHOT_CAPTION_TAIL}
      </figcaption>
    </figure>
  );
}

/**
 * Milestones: how many shipped, then each with its state in words, so it does
 * not depend on a color or a glyph. `children` is the crew's manager, drawn
 * after load.
 */
function MilestonesCard({
  milestones,
  counts,
  editSlug,
  children,
}: {
  milestones: readonly PublicMilestone[];
  counts: MilestoneCounts | null | undefined;
  children?: ReactNode;
  /** The product whose crew gets "Edit" beside the heading (2026-12-01). */
  editSlug: string;
}) {
  return (
    <section id="milestones" aria-labelledby="milestones-heading" className={TAB_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
      <TabHead id="milestones-heading" title="Milestones">
        <SectionEditLink slug={editSlug} card="product" what="milestones" />
      </TabHead>
      {milestones.length === 0 ? (
        <p className="m-0 text-[14px] text-muted-foreground">No milestones yet.</p>
      ) : (
        <>
          <MilestoneBars counts={counts} short />
          <ol className="m-0 mt-0.5 grid list-none gap-3.5 p-0">
            {milestones.map((milestone, index) => {
              const shipped = longDay(milestone.shippedAt);
              return (
                <li
                  key={`${milestone.code}-${index}`}
                  data-milestone={milestone.shippedAt !== null ? "shipped" : "open"}
                  className="grid grid-cols-[28px_minmax(0,1fr)] gap-3"
                >
                  <span
                    aria-hidden="true"
                    className={`grid h-[28px] w-[28px] place-items-center rounded-full ${
                      milestone.shippedAt !== null ? "bg-secondary text-success" : "border-2 border-dashed border-muted-foreground"
                    }`}
                  >
                    {milestone.shippedAt !== null ? <Glyph d={G_CHECK} size={15} /> : null}
                  </span>
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <h3 className="m-0 text-[14px] font-semibold leading-[1.45] text-foreground">{milestone.title}</h3>
                    {milestone.summary ? <p className="m-0 text-[13px] leading-[1.55] text-muted-foreground">{milestone.summary}</p> : null}
                    <p className="m-0 text-[12px] text-muted-foreground">
                      {milestone.shippedAt !== null ? (shipped ? `Shipped ${shipped}` : "Shipped") : "Not shipped yet"}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
      {children}
    </section>
  );
}

/** PP5 — LAUNCHES, newest first, each with where the board put it and how
 *  many spoke under it — READ from the feed's own rows (OL-2a). Absent when
 *  there is none. */
function LaunchesCard({ launches, latest }: { launches: PublicProfile["launches"]; latest: PublicProfile["launch"] }) {
  if (launches.length === 0) return null;
  return (
    <section id="launches" aria-labelledby="launches-heading" className={TAB_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
      <TabHead id="launches-heading" title="Launches" />
      <ul className="m-0 grid list-none gap-2.5 p-0">
        {launches.map((entry) => (
          <li key={`${entry.day}-${entry.launchedAt}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[14px]">
            <span className="flex min-w-0 items-baseline gap-2 text-foreground">
              {entry.versionLabel ? <span className="font-semibold">{entry.versionLabel}</span> : <span>Launched</span>}
              <AppLink
                href={`/launches/${entry.day}`}
                className="tap-h text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                title="That day's board"
              >
                {longDay(entry.launchedAt) ?? entry.day}
              </AppLink>
            </span>
            <span className="flex items-baseline gap-4 text-[13px] tabular-nums text-muted-foreground">
              {entry.rank !== null && entry.of !== null ? (
                <span
                  className="text-foreground"
                  title={`${entry.counted ?? 0} upvotes counted on ${entry.day}${
                    latest?.day === entry.day && latest.ineligible > 0 ? `, and ${latest.ineligible} from accounts younger than the launch` : ""
                  }`}
                >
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
  );
}

// ─── updates ───────────────────────────────────────────────────────────────

/**
 * Updates: the crew's "Needs you" and "New post" (after load, crew only),
 * then the product's posts, newest first, as the feed draws them.
 *
 * THE NEXT PAGE IS AN ADDRESS (`/{slug}/updates/{cursor}`), so it is cached
 * like the first. A read that failed says so; an empty list says nothing has
 * been posted — the two are different answers.
 */
function UpdatesTab({
  slug,
  posts,
  help,
  cursor,
}: {
  slug: string;
  posts: ProductPostsPage | null;
  help: readonly HelpItem[];
  cursor: string | null;
}) {
  const shown = posts ? updatesOf(posts.posts, help) : [];
  const returnTo = cursor ? productUpdatesPagePath(slug, cursor) : productTabPath(slug, "updates");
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
        <p data-updates-failed className={EMPTY}>
          Couldn&rsquo;t load the updates just now.
        </p>
      ) : shown.length === 0 ? (
        <p data-updates-empty className={EMPTY}>
          No updates yet.
        </p>
      ) : (
        <ol className="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-3 p-0">
          {shown.map((post) => (
            <li key={post.id} data-update className="grid grid-cols-[minmax(0,1fr)] gap-1">
              <ProductPostCard
                post={post}
                variant="feed"
                returnTo={returnTo}
                headingLevel={2}
                footer={<PostFooter post={post} returnTo={returnTo} />}
              />
              {/* The crew's, drawn after load. */}
              <div className="flex justify-end px-2 text-[13px] empty:hidden">
                <EditPostLink slug={slug} postId={post.id} />
              </div>
            </li>
          ))}
        </ol>
      )}
      {cursor || posts?.next ? (
        <nav aria-label="More updates" className="flex flex-wrap items-center justify-between gap-2">
          {cursor ? (
            <AppLink href={productTabPath(slug, "updates")} className={`${BTN_SOFT} ${FOCUS}`}>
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

// ─── help wanted, crew ─────────────────────────────────────────────────────

/** The product's own asks, polls and seats, as Help wanted draws them.
 *  `null` is "the list could not be read", which is not "there is none". */
function HelpTab({ slug, help }: { slug: string; help: readonly HelpItem[] | null }) {
  return (
    <section id="asks" aria-labelledby="asks-heading" className="grid min-w-0 gap-3 scroll-mt-[80px]" data-asks>
      <h2 id="asks-heading" tabIndex={-1} className="sr-only">
        Help wanted
      </h2>
      <div className="flex justify-end empty:hidden">
        <SectionEditLink slug={slug} card="asks" what="what you ask for" />
      </div>
      {help === null ? (
        <p className={EMPTY}>Couldn&rsquo;t load this just now.</p>
      ) : help.length === 0 ? (
        <p className={EMPTY}>Nothing to help with right now.</p>
      ) : (
        <ul className={HELP_ITEMS}>
          {help.map((item) => (
            <li key={item.id} id={item.kind === "seat" ? undefined : askRowId(item.id)} data-ask={item.id} className="scroll-mt-[80px]">
              <HelpCard item={item} headingLevel={3} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const HELP_ITEMS = "m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-3 p-0";

/**
 * Crew: the open seats, then who is on it and who helped.
 *
 * Every name is there because its owner put it there (OPC-5, CG3). The seats'
 * forms are the crew's own, after load, each under its own card.
 */
function CrewTab({ profile, help }: { profile: PublicProfile; help: readonly HelpItem[] | null }) {
  const slug = profile.slug;
  const seats = (help ?? []).filter((item) => item.kind === "seat");
  return (
    <>
      <section id={SEATS_ANCHOR} aria-labelledby="seats-heading" className="grid min-w-0 gap-3 scroll-mt-[80px]" {...{ [SECTION_ATTRIBUTE]: true }}>
        <h2 id="seats-heading" tabIndex={-1} className="sr-only">
          Open seats
        </h2>
        <div className="flex items-center justify-end gap-2 empty:hidden">
          <AddSeatLink slug={slug} />
          <SectionEditLink slug={slug} card="people" what="the open seats" />
        </div>
        {help === null ? (
          <p className={EMPTY}>Couldn&rsquo;t load the open seats just now.</p>
        ) : seats.length === 0 ? (
          <p className={EMPTY}>No open seats right now.</p>
        ) : (
          <ul className={HELP_ITEMS}>
            {seats.map((item) => {
              const role = profile.roleOpenings.find((opening) => opening.id === item.id);
              return (
                <li key={item.id} className="grid gap-2">
                  <HelpCard item={item} headingLevel={3} />
                  {role ? (
                    <>
                      <EditSeat slug={slug} openingId={role.id} title={role.title} />
                      <SeatFormSlot
                        slug={slug}
                        seat={{ id: role.id, title: role.title, description: role.description, commitment: role.commitment }}
                      />
                    </>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {/* "Add a seat" opens here. */}
        <SeatFormSlot slug={slug} seat={null} />
      </section>
      {profile.maintainers.length > 0 ? (
        <section id="crew" aria-labelledby="crew-heading" className={TAB_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
          <TabHead id="crew-heading" title="On the crew">
            <SectionEditLink slug={slug} card="people" what="the crew" />
          </TabHead>
          <ul id="makers" className="m-0 grid list-none scroll-mt-[80px] gap-3 p-0">
            {profile.maintainers.map((maintainer) => (
              <CrewPerson key={maintainer.subjectId} maintainer={maintainer} />
            ))}
          </ul>
        </section>
      ) : null}
      {/* AK-1 — people outside the crew whose help the crew accepted and who
          agreed to be named. Absent when there is nobody. */}
      <HelpedCard helped={profile.helped ?? []} />
      {/* SC-3 — the roles (the counts, the leads, Edit crew): the crew's own,
          after load, and last in the column so nothing under it moves when it
          arrives. */}
      <CrewRoles slug={slug} />
    </>
  );
}

/** One person on the crew: a disc of initials, the name, the role. */
function CrewPerson({ maintainer }: { maintainer: PublicProfile["maintainers"][number] }) {
  return (
    <li className="flex items-center gap-3">
      <span aria-hidden="true" className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-full bg-sunken text-[14px] font-semibold text-copy">
        {initialsOf(maintainerLabel(maintainer.displayName))}
      </span>
      <span className="grid min-w-0 leading-[1.35]">
        {/* CG4 — a link when there is somewhere to go, plain text otherwise;
            the rule lives in `PersonName`. The label is a written fallback,
            never a raw subject id. */}
        <PersonName
          name={maintainerLabel(maintainer.displayName)}
          handle={maintainer.handle}
          className="tap-h truncate text-[14px] font-semibold text-foreground"
        />
        {maintainer.roleLabel ? <span className="truncate text-[13px] text-muted-foreground">{maintainer.roleLabel}</span> : null}
      </span>
    </li>
  );
}

// ─── the listing's own facts ───────────────────────────────────────────────

/**
 * What the page also knows about the listing, folded: the repository's five
 * observed facts (PP6) and the badge for a README (RE4). Neither is what a
 * visitor came for, and both are looked for by the people who want them.
 */
function ListingFacts({
  profile,
  catalog,
  now,
}: {
  profile: PublicProfile;
  catalog: Awaited<ReturnType<typeof fetchPublicDirectory>>;
  now: number;
}) {
  return (
    <details className="group/facts" data-listing-facts>
      <summary id="listing-facts-summary" className={`tap inline-flex min-h-[40px] max-sm:min-h-[44px] cursor-pointer list-none items-center text-[14px] font-semibold text-foreground underline underline-offset-[3px] marker:content-none [&::-webkit-details-marker]:hidden ${FOCUS}`}>
        Repo health and README badge
      </summary>
      <div className="grid gap-3 pt-2">
        <LaunchHealth items={launchHealth(profile, new Date(now))} now={now} />
        <BadgePanel profile={profile} catalog={catalog} />
      </div>
    </details>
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
function BadgePanel({ profile, catalog }: { profile: PublicProfile; catalog: Awaited<ReturnType<typeof fetchPublicDirectory>> }) {
  const apex = publicApexOrigin();
  if (!apex) return null;
  const facts = {
    profile,
    rank: catalog ? mostActiveRankOf(catalog, profile.slug) : null,
    merges: metricsByKey(profile.metrics).get("merges.7d")?.value ?? null,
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
    <section aria-labelledby="badge-heading" className={SIDE_CARD}>
      <h3 id="badge-heading" className={SIDE_TITLE}>
        Badge for your README
      </h3>
      <BadgeSnippet choices={choices} />
    </section>
  );
}

// ─── talk ──────────────────────────────────────────────────────────────────

/**
 * Talk (OPR-4, design §7): a box to start a conversation, the product's
 * PUBLIC threads, and the one discussion under the product.
 *
 * NOTHING PRIVATE IS IN THIS RENDER. `fetchDiscussion` is the public read,
 * which holds no private thread; a reader's private threads arrive in their
 * own browser after load (`talk/talk-list.tsx`), so this stays one cached
 * document for everybody (I6).
 */
function TalkCards({ slug, discussion }: { slug: string; discussion: Awaited<ReturnType<typeof fetchDiscussion>> }) {
  // The count beside the heading is of VISIBLE posts, which is what a
  // reader can see.
  const comments = discussion?.launch?.posts.length ?? 0;
  return (
    <>
      {/* `null` is "the threads could not be read", which is not "there are
          none" (OD5): the section then claims no count and no emptiness. */}
      <TalkSection slug={slug} threads={discussion?.threads ?? null} />

      <section id="discussion" aria-labelledby="discussion-heading" className={TAB_CARD} {...{ [SECTION_ATTRIBUTE]: true }}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2">
          <h2 id="discussion-heading" tabIndex={-1} className="m-0 text-[18px] font-semibold leading-[1.3] tracking-[-0.015em] text-foreground outline-none">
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
        <Comments slug={slug} launch={discussion?.launch ?? null} />
      </section>
    </>
  );
}
