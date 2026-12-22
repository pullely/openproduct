// The post cards (openproduct-redesign OPR-3; boards `Feed`, `PhoneFeed`,
// and the lists on `Product` and `Person`).
//
// ONE CARD PER KIND, AND THE KIND IS THE CARD'S SHAPE, NOT A LABEL (design §2,
// the owner's rule). Nothing here prints "Feature shipped" on a card for a
// reader — the article carries the kind's name for a screen reader only
// (the shapes are the redesign's, RD-2):
//
//   feature  a check badge and the feature's name, what it does, who it is
//            for, "Try it"
//   version  the release-notes panel: the version big and mono, then a row
//            per line under Added / Changed / Fixed / Security
//   idea     "An idea, not built yet", the problem as an italic quote, and
//            who it is looking for
//   seat     one short row in the help card's shape: "Help with this" to the
//            ask it is about (AK-2), "See the role" to the crew's seats, and
//            "Closed" once the ask is
//   demo     in the vocabulary, recorded not typed (OPR4): a plain card with
//            whatever it carries, so a demo in a feed never breaks the page
//
// Any of them can carry one picture (RD-4), drawn the same way on each.
//
// SERVER COMPONENTS. Everything a reader reads is drawn here from the post's
// own blocks, the same bytes for everybody. The three islands are the ones
// that must be personal: Follow, the reaction summary, the reaction picker
// (`reaction-control.tsx`), each of which server-renders its anonymous state.
//
// TEMPLATE-ONLY: a card draws the blocks its kind's catalogue names, in the
// catalogue's order, and only those the post carries. A URL becomes a link
// only when it is http(s) (`blockLink`); a `lines` block is a list.
//
// A DRAFT IS NEVER DRAWN. `ProductPostCard` renders nothing for anything
// that is not a published post (`isPublishedPost`).

import type * as React from "react";

import {
  PRODUCT_POST_KIND_LABELS,
  helpItemPath,
  makerPath,
  productPostPagePath,
  type MilestoneCounts,
  type PublicProductPost,
} from "@openproduct/contracts";

import { PersonName } from "../ui/bits";
import { FOCUS } from "../ui/design";
import { FollowButton } from "../ui/follow-button";
import { AppLink } from "../ui/link";
import { ProductTile } from "../ui/product-tile";
import { IDEA_MARK, IDEA_NEEDS_BUILDER } from "../ui/stage";
import { MilestoneSegments } from "../ui/stage-mark";
import { absoluteOf } from "../ui/time";

import {
  blockLines,
  blockLink,
  blockText,
  drawnBlocks,
  isPublishedPost,
  postAnchor,
  postHeadline,
  productSeatsPath,
} from "./blocks";

import { pictureSrc } from "./post-share-subject";
import { commentCountLine, reactionCountLine, safeCounts } from "./reactions";

/**
 * Where a card is drawn.
 *
 *   feed     the whole card: product row with Follow, the body, the reaction
 *            and comment footer (the feed, and a post's own page)
 *   product  a row in a product's own list (board `Product`, "Updates"): no
 *            product row — the page is the product — and one quiet line of
 *            counts under the body
 *   person   a row in a person's list (board `Person`): like `product`, and
 *            it names the product it is for
 */
export type PostCardVariant = "feed" | "product" | "person";

/** A picture that is still in the writer's browser. */
export interface LocalPicture {
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
}

export interface PostCardProps {
  post: PublicProductPost;
  variant?: PostCardVariant;
  /** The page the card is on. Sign-in returns here, at the control pressed. */
  returnTo: string;
  /** The look before posting: a picture not uploaded yet. */
  picture?: LocalPicture | null;
  /**
   * The product's milestone counts, when the page holds fresher ones than the
   * post's own (`post.product.milestoneCounts`, which every post carries). A
   * Feature shipped card draws its progress bars from whichever it has.
   */
  milestoneCounts?: MilestoneCounts | null;
  /** Where "Take the seat" / "Take a seat" goes. The product's own seats by
   *  default (`productSeatsPath`). */
  seatHref?: string;
  /** Extra controls for the compact variants' last line (a maker's "Edit
   *  post", drawn by the page after load). Not drawn on `feed`. */
  actions?: React.ReactNode;
  /**
   * The `feed` variant's last rows: `<PostFooter>` from `post-footer.tsx`,
   * handed in by the page that draws full cards.
   *
   * A PROP, NOT AN IMPORT, for one reason: weight. The footer holds the two
   * reaction controls, which are client components, and a page downloads
   * the code of every client component its files import — drawn or not. A
   * product's Updates and a person's list draw compact cards only (they say
   * the counts in words); while this file imported the footer, each of them
   * downloaded the reaction controls for nothing. Not drawn on a compact card.
   */
  footer?: React.ReactNode;
  /**
   * The level of the card's headline, which is whatever comes next in the
   * page's outline: `3` under a section's `h2` (the default), `2` in a list
   * that sits straight under the page's `h1` (the feed, a product's
   * Updates), and `1` on the post's own page, where the headline IS the
   * page's heading — drawn once, visible, and not said a second time by a
   * hidden one. A level is never skipped.
   */
  headingLevel?: 1 | 2 | 3;
}

/** A card's headline, at the level the page gives it. The look is the
 *  caller's `className` either way: a level changes what the heading is, not
 *  how it is drawn. */
function PostTitle({
  level = 3,
  className,
  children,
}: {
  level?: 1 | 2 | 3 | undefined;
  className?: string;
  children: React.ReactNode;
}) {
  const Tag = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
  return (
    <Tag data-post-title className={className}>
      {children}
    </Tag>
  );
}

/** The shell each kind's card is: the SHAPE that says what kind it is. */
/**
 * The post tile (openproduct-left-rail LR3, design §5.1): a 1px border, a
 * 16px radius, and the border one step darker under the pointer. EVERY KIND
 * WEARS IT. OPR1 gave each kind a shape of its own (the glow, the note, the
 * ticket); the kind colours are retired (design §1.5), and a kind is told by
 * its label and its icon, so the shape is one.
 */
export const POST_TILE =
  "relative overflow-hidden rounded-[16px] border border-border bg-card transition-colors hover:border-faint";

export const POST_CARD_SHELL: Record<PublicProductPost["kind"], string> = {
  feature: POST_TILE,
  version: POST_TILE,
  demo: POST_TILE,
  idea: POST_TILE,
  seat: POST_TILE,
};

/** A post's date as a card prints it. Absolute, so a cached page never says
 *  "2h ago" about something from yesterday. */
export function postDate(iso: string): string {
  return absoluteOf(iso);
}

/**
 * The one switch. Draws the card for the post's kind in the asked variant;
 * draws NOTHING for a draft, a removed post, or anything that is not a
 * published post.
 */
export function ProductPostCard(props: PostCardProps) {
  const { post, variant = "feed" } = props;
  if (!isPublishedPost(post)) return null;
  const compact = variant !== "feed";
  return (
    <article
      id={postAnchor(post.id)}
      aria-label={`${PRODUCT_POST_KIND_LABELS[post.kind]}: ${postHeadline(post)}`}
      data-post-card={post.kind}
      data-post-variant={variant}
      className={`${POST_CARD_SHELL[post.kind]} scroll-mt-[76px] ${compact && post.kind !== "seat" ? "flex flex-col gap-3 px-[22px] py-5 max-sm:gap-2.5 max-sm:p-[14px]" : ""}`}
    >
      {compact || post.kind === "seat" ? null : <PostHead post={post} returnTo={props.returnTo} />}
      <PostBody {...props} variant={variant} />
      {compact ? (
        post.kind === "seat" ? null : <CompactFooter post={post} actions={props.actions} />
      ) : (
        // The full card's last rows — the reaction summary and the React /
        // Comment row — are the page's to hand in (`PostFooter`).
        (props.footer ?? null)
      )}
    </article>
  );
}

function PostBody(props: PostCardProps & { variant: PostCardVariant }) {
  switch (props.post.kind) {
    case "feature":
      return <FeatureBody {...props} />;
    case "version":
      return <VersionBody {...props} />;
    case "idea":
      return <IdeaBody {...props} />;
    case "seat":
      return <SeatBody {...props} />;
    case "demo":
      return <DemoBody {...props} />;
  }
}

// ─── the pieces every card shares ──────────────────────────────────────────

/**
 * The product row: the logo tile and the name, both to the product's page;
 * `by <author>` linking to the person when they have a public page (plain
 * text never — an author with no page is not named at all, `author` is null);
 * the date; and ONE Follow, which follows the PRODUCT.
 */
export function PostHead({ post, returnTo }: { post: PublicProductPost; returnTo: string }) {
  const href = `/${post.product.slug}`;
  return (
    <div data-post-head className="flex items-center gap-3 px-4 pb-2 pt-3.5">
      <AppLink href={href} tabIndex={-1} aria-hidden="true" className="shrink-0">
        <ProductTile slug={post.product.slug} thumbnail={post.product.logo} size={44} />
      </AppLink>
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 24px tall: the smallest a pointer target may be (WCAG 2.5.8). */}
        <AppLink href={href} data-warm="" className={`inline-flex min-h-[24px] items-center self-start font-semibold text-foreground no-underline hover:underline ${FOCUS}`}>
          {post.product.name}
        </AppLink>
        <span className="text-[12px] text-muted-foreground">
          <Byline post={post} /> <time dateTime={post.publishedAt}>{postDate(post.publishedAt)}</time>
        </span>
      </div>
      <FollowButton
        kind="listing"
        value={post.product.slug}
        followers={0}
        returnTo={returnTo}
        size="regular"
        tone="plain"
        countHidden
        glyph
      />
    </div>
  );
}

/** `by Ada ·` — or nothing, when the post has no author to name. */
function Byline({ post }: { post: PublicProductPost }) {
  if (!post.author) return null;
  return (
    <>
      by{" "}
      <PersonName
        name={post.author.displayName ?? `@${post.author.handle}`}
        handle={post.author.handle}
        className="font-semibold text-copy no-underline"
      />{" "}
      ·
    </>
  );
}

/** A compact card's last line: `5 reactions · 5 comments`, each only above
 *  zero, and on the right whatever the page adds plus the kind's own link. */
function CompactFooter({ post, actions }: { post: PublicProductPost; actions?: React.ReactNode }) {
  const page = productPostPagePath(post.product.slug, post.id);
  const reactions = reactionCountLine(safeCounts(post.reactions));
  const comments = commentCountLine(post.commentCount);
  const tryLink = post.kind === "feature" ? blockLink(post.blocks, "try") : null;
  return (
    <div data-post-summary className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
      <span>
        {reactions}
        {reactions && comments ? " · " : null}
        {comments ? (
          <AppLink href={`${page}#comments`} data-post-comments className={`text-muted-foreground underline underline-offset-[3px] ${FOCUS}`}>
            {comments}
          </AppLink>
        ) : null}
        {!reactions && !comments ? (
          <AppLink href={page} className={`text-muted-foreground underline underline-offset-[3px] ${FOCUS}`}>
            Open post
          </AppLink>
        ) : null}
      </span>
      <span className="flex items-center gap-4">
        {actions}
        {tryLink ? (
          <a href={tryLink} rel="nofollow noopener" className={`tap justify-end font-semibold no-underline hover:underline ${FOCUS}`}>
            Try it
          </a>
        ) : null}
      </span>
    </div>
  );
}

/** The meta line under a compact card's title: the product (on a person's
 *  list), the milestone, the date, the author. */
function CompactMeta({
  post,
  variant,
  lead,
  tone = "text-muted-foreground",
}: {
  post: PublicProductPost;
  variant: PostCardVariant;
  lead?: string | null;
  /** The line's ink. The muted grey is 4.46:1 on the release-notes panel's
   *  slate tint, so that panel passes its own. */
  tone?: string;
}) {
  return (
    <span className={`text-[13px] ${tone}`}>
      {variant === "person" ? (
        <>
          for{" "}
          <AppLink href={`/${post.product.slug}`} className={`font-semibold no-underline hover:underline ${FOCUS}`}>
            {post.product.name}
          </AppLink>{" "}
          ·{" "}
        </>
      ) : null}
      {lead ? `${lead} · ` : null}
      <time dateTime={post.publishedAt}>{postDate(post.publishedAt)}</time>
      {variant === "product" && post.author ? (
        <>
          {" "}
          · by{" "}
          <PersonName
            name={post.author.displayName ?? `@${post.author.handle}`}
            handle={post.author.handle}
            className="font-semibold text-copy no-underline"
          />
        </>
      ) : null}
    </span>
  );
}

/** An address a maker gave, as a link out. `nofollow`: nobody here vouches
 *  for an outbound link. */
function OutLink({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} rel="nofollow noopener" className={`font-semibold no-underline hover:underline ${FOCUS} ${className}`}>
      {children}
    </a>
  );
}

// ─── Feature shipped: the launch card ──────────────────────────────────────

/** The host of a link, for a tile that names where it goes; the link itself
 *  when it does not parse. */
function linkHost(href: string): string {
  try {
    return new URL(href).host.replace(/^www\./, "");
  } catch {
    return href;
  }
}

/**
 * The picture a crew put on a post (RD-4): the same on every kind, cropped
 * from the top at 420px so one tall screenshot cannot take the page. Its
 * words are the crew's own description.
 */
function PostPicture({ post, picture }: { post: PublicProductPost; picture?: LocalPicture | null | undefined }) {
  const shown = post.image ? { ...post.image, src: pictureSrc(post.image, 800) } : (picture ?? null);
  if (!shown) return null;
  return (
    <figure data-post-picture className="m-0 overflow-hidden rounded-[12px] border border-border bg-secondary">
      <img
        src={shown.src}
        srcSet={post.image && post.image.width > 800 ? `${pictureSrc(post.image, 800)} 800w, ${pictureSrc(post.image, 1600)} 1600w` : undefined}
        sizes="(max-width: 640px) 92vw, 780px"
        width={shown.width}
        height={shown.height}
        alt={shown.alt}
        loading="lazy"
        decoding="async"
        className="block h-auto max-h-[420px] w-full object-cover object-top"
      />
    </figure>
  );
}

/** The feed card's one line of small print: "For small teams". */
function FactLine({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <p className="m-0 text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
      <span className="font-semibold">{label}</span> {children}
    </p>
  );
}

const FEED_PAD = "grid gap-3 px-4 pt-1";
const FEED_KICKER = "font-mono text-[12px] font-medium leading-[1.4] text-muted-foreground";

function CheckBadge() {
  return (
    <span
      aria-hidden="true"
      className="grid h-[32px] w-[32px] shrink-0 place-items-center rounded-full bg-secondary text-foreground"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="h-4 w-4">
        <path d="M5 12l5 5 9-10" />
      </svg>
    </span>
  );
}

function FeatureBody({ post, variant, milestoneCounts, headingLevel, picture }: PostCardProps & { variant: PostCardVariant }) {
  const compact = variant !== "feed";
  const what = blockText(post.blocks, "what");
  const forWho = blockText(post.blocks, "for");
  const milestone = blockText(post.blocks, "milestone");
  const tryLink = blockLink(post.blocks, "try");
  const screenshot = blockLink(post.blocks, "screenshot");
  const demo = blockLink(post.blocks, "demo");
  return (
    <div className={compact ? "contents" : FEED_PAD}>
      <div className="flex items-center gap-2.5">
        <CheckBadge />
        <div className="flex min-w-0 flex-col">
          <PostTitle level={headingLevel}
            className="m-0 text-card-title font-semibold text-foreground [overflow-wrap:anywhere]"
          >
            {postHeadline(post)}
          </PostTitle>
          {compact ? <CompactMeta post={post} variant={variant} lead={milestone} /> : null}
        </div>
      </div>
      {what ? <p className="m-0 whitespace-pre-line text-[14px] text-copy">{what}</p> : null}
      <PostPicture post={post} picture={picture} />
      {!compact && forWho ? <FactLine label="For">{forWho}</FactLine> : null}
      {!compact && milestone ? <FactLine label="Milestone">{milestone}</FactLine> : null}
      {compact ? <MilestoneSegments counts={milestoneCounts ?? post.product.milestoneCounts} /> : null}
      {!compact && (screenshot || demo) ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {screenshot ? <OutLink href={screenshot}>See the screenshot</OutLink> : null}
          {demo ? <OutLink href={demo}>Watch the demo</OutLink> : null}
        </div>
      ) : null}
      {!compact && tryLink ? (
        // THE TRY IT TILE (LR3, design §5.3): the stronger fill, no border,
        // a step darker under the pointer. The label, the address it goes
        // to, and the mark that says it leaves the site.
        <a
          href={tryLink}
          rel="nofollow noopener"
          data-post-try
          className={`flex min-h-[56px] items-center justify-between gap-3 rounded-[12px] bg-secondary px-4 py-2.5 text-foreground no-underline transition-colors hover:bg-border ${FOCUS}`}
        >
          <span className="flex min-w-0 flex-col">
            <span className="text-[12px] text-muted-foreground">Try it</span>
            <span className="truncate text-[14px]">{linkHost(tryLink)}</span>
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="shrink-0">
            <path d="M7 17L17 7M9 7h8v8" />
          </svg>
        </a>
      ) : null}
    </div>
  );
}

// ─── New version: the release-notes panel ──────────────────────────────────

/** The groups of a version's notes, in the catalogue's order, each with the
 *  mark its rows wear. */
const VERSION_GROUPS = [
  { block: "added", label: "Added", glyph: "+" },
  { block: "changed", label: "Changed", glyph: "~" },
  { block: "fixed", label: "Fixed", glyph: "✓" },
  { block: "security", label: "Security", glyph: "!" },
] as const;

function VersionBody({ post, variant, headingLevel, picture }: PostCardProps & { variant: PostCardVariant }) {
  const compact = variant !== "feed";
  const breaking = blockText(post.blocks, "breaking");
  const rows = VERSION_GROUPS.flatMap((group) =>
    blockLines(post.blocks, group.block).map((text) => ({ ...group, text })),
  );
  return (
    <div className={compact ? "grid gap-3" : FEED_PAD}>
      <div data-release-notes className="grid gap-2.5 rounded-[14px] bg-secondary px-[18px] py-4">
        <div className="grid">
          <span className={FEED_KICKER}>Release notes</span>
          <PostTitle level={headingLevel} className="m-0 font-mono text-[28px] font-medium leading-[1.2] text-foreground [overflow-wrap:anywhere]">
            {postHeadline(post)}
          </PostTitle>
          {compact ? <CompactMeta post={post} variant={variant} /> : null}
        </div>
        {rows.length > 0 ? (
          <ul className="m-0 grid list-none p-0">
            {rows.map((row, index) => (
              <li key={`${row.block}-${index}`} className="grid grid-cols-[16px_60px_minmax(0,1fr)] gap-1.5 border-t border-dashed border-border-strong py-1.5">
                <span aria-hidden="true" className="text-success">
                  {row.glyph}
                </span>
                <span className="text-[13px] text-muted-foreground">{row.label}</span>
                <span className="text-foreground [overflow-wrap:anywhere]">{row.text}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {breaking ? (
          <p className="m-0 whitespace-pre-line border-t border-dashed border-border-strong pt-2 text-foreground">
            <span className="font-semibold">Breaking change.</span> {breaking}
          </p>
        ) : null}
      </div>
      <PostPicture post={post} picture={picture} />
    </div>
  );
}

function IdeaBody({ post, variant, seatHref, headingLevel, picture }: PostCardProps & { variant: PostCardVariant }) {
  const compact = variant !== "feed";
  const detail = blockText(post.blocks, "detail");
  const who = blockText(post.blocks, "who");
  const whyNow = blockText(post.blocks, "why-now");
  const seats = blockText(post.blocks, "seats");
  const evidence = blockLink(post.blocks, "evidence");
  const words = "m-0 text-[21px] font-normal italic leading-[1.35] text-foreground [overflow-wrap:anywhere]";
  return (
    <div className={compact ? "contents" : FEED_PAD}>
      <span data-stage-mark="idea" className={FEED_KICKER}>
        {IDEA_MARK}
      </span>
      {headingLevel === 1 ? (
        <h1 data-post-title className={words}>
          {`“${postHeadline(post)}”`}
        </h1>
      ) : (
        <blockquote data-post-title className={words}>
          {`“${postHeadline(post)}”`}
        </blockquote>
      )}
      {compact ? <CompactMeta post={post} variant={variant} /> : null}
      {detail ? <p className="m-0 whitespace-pre-line text-[14px] text-copy">{detail}</p> : null}
      {who ? <FactLine label="Who has it:">{who}</FactLine> : null}
      {whyNow ? <FactLine label="Why now:">{whyNow}</FactLine> : null}
      {/* The whole line is the way to the seats: an idea asks for people, and
          a second button on the card would say it twice. */}
      <p className="m-0 text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
        Looking for:{" "}
        <AppLink
          href={seatHref ?? productSeatsPath(post.product.slug, post.product.stage)}
          data-post-seat
          className={`text-muted-foreground no-underline hover:text-foreground hover:underline ${FOCUS}`}
        >
          {seats ?? IDEA_NEEDS_BUILDER}
        </AppLink>
      </p>
      <PostPicture post={post} picture={picture} />
      {evidence ? (
        <p className="m-0 text-[13px]">
          <OutLink href={evidence}>Evidence</OutLink>
        </p>
      ) : null}
    </div>
  );
}

/** A seat post's one act: the ask it was published about, or the crew's open
 *  seats. A closed ask says so and leads nowhere. */
function SeatAction({ post, seatHref }: { post: PublicProductPost; seatHref: string | undefined }) {
  if (post.ask && post.ask.status !== "open") {
    return (
      <span data-post-ask-closed className="inline-flex h-[40px] shrink-0 items-center whitespace-nowrap rounded-full border border-border px-[17px] text-[14px] text-muted-foreground max-sm:h-[44px]">
        Closed
      </span>
    );
  }
  const target = post.ask
    ? { href: helpItemPath(post.product.slug, post.ask.id), label: "Help with this", mark: { "data-post-ask": true } }
    : { href: seatHref ?? productSeatsPath(post.product.slug, post.product.stage), label: "See the role", mark: { "data-post-seat": true } };
  return (
    <AppLink
      href={target.href}
      {...target.mark}
      className={`inline-flex h-[40px] shrink-0 items-center whitespace-nowrap rounded-full bg-secondary px-[17px] text-[14px] text-foreground no-underline hover:bg-border max-sm:h-[44px] ${FOCUS}`}
    >
      {target.label}
    </AppLink>
  );
}

/**
 * A post that asks for help: one short row, in the shape of the help card
 * (`help/help-card.tsx`), on every surface. It was a tall ticket with a
 * dashed ring; the owner asked for it to stop taking the screen (RD-3).
 *
 * Home draws the ask itself rather than the post about it, so this is what a
 * product's Updates, a person's page and the post's own page show.
 */
function SeatBody({ post, variant, seatHref, headingLevel }: PostCardProps & { variant: PostCardVariant }) {
  const what = blockText(post.blocks, "what");
  const sub = [blockText(post.blocks, "time"), blockText(post.blocks, "return"), blockText(post.blocks, "skills")]
    .filter((part): part is string => part !== null)
    .join(" · ");
  const whole = headingLevel === 1;
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 ${whole ? "px-4 pt-1" : "px-6 py-[18px] max-sm:px-4"}`}>
      {whole ? null : (
        <AppLink href={`/${post.product.slug}`} tabIndex={-1} aria-hidden="true" className="shrink-0 self-start">
          <ProductTile slug={post.product.slug} thumbnail={post.product.logo} size={48} />
        </AppLink>
      )}
      <div className="grid min-w-0 flex-[1_1_220px] justify-items-start gap-2">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[14px]">
          {whole ? null : (
            <AppLink href={`/${post.product.slug}`} className={`font-medium text-foreground no-underline hover:underline ${FOCUS}`}>
              {post.product.name}
            </AppLink>
          )}
          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-secondary px-[11px] py-[3px] text-[13px] font-medium text-foreground">
            Help wanted · {post.ask ? "Ask" : "Open seat"}
          </span>
        </div>
        <PostTitle level={headingLevel} className="m-0 text-card-title font-semibold text-foreground [overflow-wrap:anywhere]">
          {postHeadline(post)}
        </PostTitle>
        {whole && what ? <p className="m-0 whitespace-pre-line text-[14px] text-copy">{what}</p> : null}
        {sub ? <span className="text-[13px] text-muted-foreground">{sub}</span> : null}
        {variant === "feed" ? null : <CompactMeta post={post} variant={variant} />}
      </div>
      <SeatAction post={post} seatHref={seatHref} />
    </div>
  );
}

// ─── Demo: in the vocabulary, drawn plainly until OPR4 ─────────────────────

function DemoBody({ post, variant, headingLevel, picture }: PostCardProps & { variant: PostCardVariant }) {
  const compact = variant !== "feed";
  const blocks = drawnBlocks("demo", post.blocks, ["title"]);
  return (
    <div className={compact ? "contents" : FEED_PAD}>
      <PostTitle level={headingLevel} className="m-0 text-card-title font-semibold tracking-[-0.015em] text-foreground [overflow-wrap:anywhere]">
        {postHeadline(post)}
      </PostTitle>
      {compact ? <CompactMeta post={post} variant={variant} /> : null}
      {blocks.map((entry) => (
        <p key={entry.spec.id} className="m-0 whitespace-pre-line text-[14px] text-copy">
          {entry.text}
        </p>
      ))}
      <PostPicture post={post} picture={picture} />
    </div>
  );
}

/**
 * A post's blocks as a plain labelled list, in catalogue order: every block
 * the post carries, a `lines` block as a list and a `url` block as a link.
 * For a surface that wants the whole post rather than a card's shape (the
 * builder's preview, a moderator's view).
 */
export function PostBlocks({ post, skip = [] }: { post: Pick<PublicProductPost, "kind" | "blocks">; skip?: readonly string[] }) {
  const blocks = drawnBlocks(post.kind, post.blocks, skip);
  if (blocks.length === 0) return null;
  return (
    <dl data-post-blocks className="m-0 flex flex-col gap-2.5">
      {blocks.map((entry) => (
        <div key={entry.spec.id} className="flex flex-col gap-0.5">
          <dt className="text-[13px] font-semibold text-foreground">{entry.spec.label}</dt>
          <dd className="m-0 text-[14px] text-copy [overflow-wrap:anywhere]">
            {entry.spec.type === "lines" ? (
              <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5">
                {entry.lines.map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
            ) : entry.spec.type === "url" ? (
              <OutLink href={entry.text}>{entry.text}</OutLink>
            ) : (
              <span className="whitespace-pre-line">{entry.text}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A profile link for a post's author, when it has one — for callers that
 *  draw their own byline. */
export function authorHref(post: Pick<PublicProductPost, "author">): string | null {
  return post.author ? makerPath(post.author.handle) : null;
}

/**
 * A card's parts, for a page that lays the card out itself: the post's own
 * page (`[slug]/posts/[id]/page.tsx`) draws the head and the body exactly as
 * the feed does, then its own footer (React, Comment, Share) and the comment
 * thread inside the same article.
 */
export { PostBody as PostCardBody };
