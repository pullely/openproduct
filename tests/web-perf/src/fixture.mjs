// The corpus the budget and a11y lanes measure against (openproduct-commons XP4).
//
// WHY A MOCK GATEWAY AND NOT `page.route` INTERCEPTION, which is how the
// console's lane (`tests/web-console-perf`) does it: openproduct's public
// pages read from the SERVER. Every `fetchPublic*` runs inside a React server
// component during `next build`/`next start`, so it never touches the browser
// and Playwright's request router cannot see it. The only place to answer
// those reads is an HTTP server the app can actually reach.
//
// THE FIXTURE MUST PRODUCE PAGES, NOT PAYLOADS. `readPublic` swallows every
// failure into `null`, and `null` renders as a failure panel or a 404 — both
// of which are cheap, small, fast documents that would sail through a
// performance budget and an accessibility walk while proving nothing at all.
// That is the OD5 finding ("an empty room and a locked door look nothing alike
// to a visitor") pointed at a test lane: a lane that measures a failure panel
// reports success for a surface it never rendered. So `budgets.mjs` asserts
// what each route RENDERED before it measures it, and this file exists to make
// that assertion pass honestly.
//
// Shapes follow the contracts' pinned key sets (PUBLIC_PROFILE_CARD_KEYS,
// PUBLIC_CONTRIBUTOR_KEYS, …). Contents are deliberately dull and fixed: every
// number here is a constant, because a budget measured against a corpus that
// varies between runs is a budget that fails on Tuesdays.

import { createServer } from "node:http";
import { deflateSync } from "node:zlib";

/** Fixed instant. Nothing in this file may read the clock — a corpus that
 *  moves makes "did this regress" unanswerable. */
export const NOW = "2026-06-01T12:00:00.000Z";
const EARLIER = "2026-05-20T09:30:00.000Z";

// PV0 — the observed row's moment, RELATIVE TO NOW rather than fixed.
//
// Every other date here is a literal, and that is right for them: a launch
// day is the day it was. But `observedAt` is read against a 30-day horizon,
// so a literal would drift past it and the lane would silently stop walking
// the ordinary case — every listing permanently withdrawn, which is the one
// state the frame is least about. Two values, so the walk sees both.
const OBSERVED_FRESH = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
const OBSERVED_STALE = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
const LAST_COMMIT = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

/** How many listings the directory carries.
 *
 *  Chosen, not arbitrary: the directory ships its whole document once (it is
 *  static, filtered client-side), so the row count IS the document-weight
 *  budget's independent variable. 24 is enough that a regression in per-row
 *  markup shows up as bytes, and small enough that the corpus stays readable. */
export const LISTING_COUNT = 24;

const CATEGORIES = ["developer-tools", "productivity", "infrastructure", "design"];
const HOSTINGS = ["self-host", "cloud", "both"];
const LICENCES = ["MIT", "Apache-2.0", "AGPL-3.0", null];
const STACKS = [
  ["typescript", "react", "postgres"],
  ["go", "postgres"],
  ["rust", "sqlite"],
  ["python", "django", "postgres"],
];

const PRICINGS = ["free", "open-core", "paid", "self-host"];

const metric = (key, value) => ({ key, value, observedAt: EARLIER, state: "fresh" });

// ─── MD2 — the pictures ─────────────────────────────────────────────────────
//
// Four states, keyed off the slug so the walk and the budgets see each: the
// full panel (hero, two gallery images, a fresh capture), a hero alone, no
// media at all (no panel, no placeholder — the common case on day one), and
// a capture past its window, which is WITHDRAWN and draws nothing. The refs
// are content addresses the fixture gateway answers with generated PNG bytes
// of exactly the stated dimensions, so the browser lays out what the row
// said it would.
const MEDIA_REF = (letter) => `${letter.repeat(64)}.png`;
/** Every ref the gateway will be asked for, with the dimensions it must have. */
export const MEDIA_OBJECTS = {
  [MEDIA_REF("a")]: { width: 1200, height: 630 },
  [MEDIA_REF("b")]: { width: 800, height: 600 },
  [MEDIA_REF("c")]: { width: 1000, height: 625 },
  [MEDIA_REF("d")]: { width: 1280, height: 800 },
  // openproduct-studio OSD2 — a logo is square.
  [MEDIA_REF("e")]: { width: 256, height: 256 },
};
const authored = (kind, letter, position, alt) => ({
  value: { id: `med_${letter}${position}`, kind, ref: MEDIA_REF(letter), alt, position, ...MEDIA_OBJECTS[MEDIA_REF(letter)] },
  provenance: { class: "authored", by: "maintainer" },
});
const captured = (observedAt) => ({
  value: {
    id: "med_shot",
    kind: "screenshot",
    ref: MEDIA_REF("d"),
    alt: `An automated screenshot of the live address, captured on ${observedAt.slice(0, 10)}. Not a picture chosen by its makers.`,
    position: 0,
    ...MEDIA_OBJECTS[MEDIA_REF("d")],
  },
  provenance: { class: "observed", source: "declared_url", observedAt },
});
export function MEDIA_FOR(slug) {
  const n = Number(slug.slice(-2));
  if (n % 4 === 0) {
    return [
      authored("hero", "a", 0, "The dashboard, with a week of merges charted"),
      authored("gallery", "b", 0, "The settings page"),
      authored("gallery", "c", 1, "A pull request being reviewed"),
      captured(OBSERVED_FRESH),
    ];
  }
  if (n % 4 === 1) return [authored("hero", "a", 0, "The dashboard")];
  if (n % 4 === 2) return [];
  return [captured(OBSERVED_STALE)];
}

/** MD3 — the hero's asset for a row's tile, or null for the monogram. */
export function THUMBNAIL_FOR(slug) {
  const hero = MEDIA_FOR(slug).find((m) => m.value.kind === "hero");
  if (!hero) return null;
  const { ref, alt, width, height } = hero.value;
  return { ref, alt, width, height };
}

/** RD-5 — the picture a card shows: the hero, else the capture, else none. */
export function COVER_FOR(slug) {
  const media = MEDIA_FOR(slug);
  const cover = media.find((m) => m.value.kind === "hero") ?? media.find((m) => m.value.kind === "screenshot");
  if (!cover) return null;
  const { ref, alt, width, height } = cover.value;
  return { ref, alt, width, height };
}

// ─── OPR-3 — stage and milestones ────────────────────────────────────────
//
// SC-2 — the four stages, set by the crew. The corpus holds all of them:
// index 1, 4, 7, … are ideas (no milestone shipped); 2, 5, 8, … are being
// built; the rest are on stage, or in production when the index is odd.
// `product-00` — the sample, and the product the signed-in walker is on the
// crew of — is ON STAGE, with three of four milestones shipped; `product-03`
// is the first in production.
function stageOf(i) {
  if (i % 3 === 1) return "idea";
  if (i % 3 === 2) return "building";
  return i % 2 === 1 ? "production" : "stage";
}

/** Whether a stage has a stage link: on stage and in production. */
const LIVE = (stage) => stage === "stage" || stage === "production";

/** SC-4 — the sample's last stage deploy, as Orunbase reported it (the
 *  crew's Orunbase card reads it; the url is null as the platform sends it). */
const STAGE_DEPLOY = {
  url: null,
  version: "v0.4.0",
  runRef: "01JD00000000000000000STAGE",
  deployedAt: "2026-05-30T09:00:00.000Z",
  firstDeployedAt: "2026-05-02T09:00:00.000Z",
};

/** SC-2 — Where it runs, as core's projection writes it (contracts
 *  `whereItRunsOf`): the stage row while on stage or in production, the
 *  production row in production, who set it named through the roster.
 *
 *  SC-4 — synced from Orunbase: the sample (`product-00`, on stage) has a
 *  stage deploy whose version the row shows; a product in production reads
 *  its version and "live since" from its production deploys (the links stay
 *  the crew's — the platform reports no address yet). */
function WHERE_IT_RUNS_FOR(c) {
  const by = { kind: "crew", name: "Ada Lovelace", handle: SAMPLE_HANDLE };
  return {
    stage: LIVE(c.stage)
      ? {
          url: `https://example.com/${c.slug}`,
          note: "Sign up, send a policy and collect a signature.",
          version: c.slug === SAMPLE_SLUG ? STAGE_DEPLOY.version : null,
          source: { url: "crew" },
          setBy: c.stage === "stage" ? by : null,
          at: c.stage === "stage" ? EARLIER : null,
        }
      : null,
    production:
      c.stage === "production"
        ? {
            url: `https://${c.slug}.example.com/`,
            since: "2026-05-01",
            version: "1.0.0",
            access: "everyone",
            source: { url: "crew", since: "synced", version: "synced" },
            setBy: by,
            at: EARLIER,
          }
        : null,
  };
}


const MILESTONE_ID = (n) => `pms_${String(n).padStart(32, "0")}`;

/** A product's milestones as its CREW sees them (ids and positions). The
 *  public document carries the same rows without either. */
function CREW_MILESTONES_FOR(slug) {
  const i = Number(slug.slice(-2)) || 0;
  const prefix = slug === "product-00" ? "AS" : `M${i}-`;
  if (stageOf(i) === "idea") {
    // An idea may have planned milestones; none has shipped.
    return i % 2 === 0
      ? [
          { id: MILESTONE_ID(i * 10 + 1), position: 0, code: `${prefix}1`, title: "A first working version", summary: null, shippedAt: null },
          { id: MILESTONE_ID(i * 10 + 2), position: 1, code: `${prefix}2`, title: "Five people using it", summary: null, shippedAt: null },
        ]
      : [];
  }
  const total = slug === "product-00" ? 4 : 2 + (i % 3);
  const shipped = slug === "product-00" ? 3 : 1 + (i % 2);
  const titles = ["Sign up and a first run", "Exports", "The re-collection calendar", "Team seats", "An audit trail"];
  return Array.from({ length: total }, (_, n) => ({
    id: MILESTONE_ID(i * 10 + n + 1),
    position: n,
    code: `${prefix}${n + 1}`,
    title: titles[n % titles.length],
    summary: n === 2 ? "Policies re-send on each state's own cycle." : null,
    shippedAt: n < shipped ? EARLIER : null,
  }));
}

function MILESTONES_FOR(slug) {
  return CREW_MILESTONES_FOR(slug).map(({ code, title, summary, shippedAt }) => ({ code, title, summary, shippedAt }));
}

/** An idea's crew is only its maker; a built product has two people. */
function CREW_COUNT_FOR(i) {
  return stageOf(i) === "idea" ? 1 : 2;
}

function MILESTONE_COUNTS_FOR(slug) {
  const milestones = MILESTONES_FOR(slug);
  return { shipped: milestones.filter((m) => m.shippedAt !== null).length, total: milestones.length };
}

/** One directory card. Exactly PUBLIC_PROFILE_CARD_KEYS, nothing else. */
function card(i) {
  const stack = STACKS[i % STACKS.length];
  const openings = i % 3 === 0 ? 2 : 0;
  return {
    slug: `product-${String(i).padStart(2, "0")}`,
    // OPR-3, SC-2 — every third product is still an idea (`product-01`,
    // `-04`, …); the rest are at the other three stages. See `stageOf`.
    stage: stageOf(i),
    // IN3 — ONE CARD BELOW THE FLOOR, so the walk covers a front page that
    // filters. `product-06` has no topic and is therefore not in the
    // catalogue at all — it is not ordered last, it is absent, which is the
    // distinction WC-D turns on and the one a screenshot can actually show.
    // Its own listing page still renders: the floor governs one list, not
    // whether a product exists.
    tagline: `A dull, deterministic product for measuring page weight (#${i}).`,
    stack,
    stackCanonical: stack,
    category: i === 6 ? null : CATEGORIES[i % CATEGORIES.length],
    hosting: HOSTINGS[i % HOSTINGS.length],
    // PP3 — the authored pricing facet; every fourth listing says nothing.
    pricing: i % 4 === 3 ? null : PRICINGS[i % PRICINGS.length],
    licence: LICENCES[i % LICENCES.length],
    roleOpeningCount: openings,
    // AK-2 — the sample listing (index 0) holds the two open asks its
    // document carries (`SAMPLE_ASKS`, written out below this, so counted
    // here rather than read); every other product asks for nothing.
    openAskCount: i === 0 ? 2 : 0,
    openingCommitments: openings > 0 ? ["a-few-hours-a-week"] : ["none-open"],
    hasLiveUrl: i % 2 === 0,
    indexable: true,
    publishedAt: EARLIER,
    metrics: [metric("merges.7d", 3 + (i % 5)), metric("last_touched.all", 1)],
    // MD3 — the hero for the tile; the slug decides (see MEDIA_FOR).
    thumbnail: THUMBNAIL_FOR(`product-${String(i).padStart(2, "0")}`),
    // OPR-3 — the card's own progress and crew count: the same rows the
    // product's document carries (`MILESTONES_FOR`, `MAINTAINERS_FOR`).
    milestoneCounts: MILESTONE_COUNTS_FOR(`product-${String(i).padStart(2, "0")}`),
    crewCount: CREW_COUNT_FOR(i),
    // RD-5 — the picture beside the name (the same hero in this corpus, or
    // the capture when there is no hero), and how many people follow it.
    cover: COVER_FOR(`product-${String(i).padStart(2, "0")}`),
    followers: i % 4 === 0 ? 0 : 12,
  };
}

export const CARDS = Array.from({ length: LISTING_COUNT }, (_, i) => card(i));
/** OS1 — the page after the first: twenty-four more, and the last page. The
 *  cursor is opaque to the website; this is the one the fixture issues. */
export const PAGE_TWO_CURSOR = "page-2";
export const CARDS_PAGE_TWO = Array.from({ length: LISTING_COUNT }, (_, i) => card(i + LISTING_COUNT));

/** The slug every route-level assertion uses. Index 0, so it has openings. */
export const SAMPLE_SLUG = CARDS[0].slug;
export const SAMPLE_HANDLE = "ada";
export const SAMPLE_THREAD = "thr_000000000000000000000001";
export const SAMPLE_COLLECTION = "worth-a-look";
export const SAMPLE_WEEK = "2026-w21";
export const SAMPLE_DAY = "2026-05-20";

const MAINTAINERS = [
  { subjectId: "sub_000000000000000000000001", displayName: "Ada Lovelace", roleLabel: "maintainer", handle: "ada" },
  // handle: null is the XP-5 case — plain text, never a dead link. Present in
  // the corpus so the a11y walk exercises both branches of that rule.
  { subjectId: "sub_000000000000000000000002", displayName: "Grace Hopper", roleLabel: "design lead", handle: null },
];

/**
 * PV4's three states, keyed off the slug so the walk covers all of them.
 *
 * The observed entry carries the moment of the read that found it (OPC-7);
 * the authored one carries none at all, because we know only that it happened
 * between two daily snapshots.
 */
function CHANGES_FOR(slug) {
  const n = Number(slug.slice(-2));
  if (n % 3 === 1) {
    return [
      {
        field: "licence",
        label: "The licence",
        provenance: { class: "observed", source: "declared_repo", observedAt: OBSERVED_FRESH },
        from: "MIT",
        to: "AGPL-3.0",
      },
      {
        field: "tagline",
        label: "The one-line description",
        provenance: { class: "authored", by: "maintainer" },
        from: "A thing that does the thing",
        to: "The fastest way to do the thing",
      },
      {
        field: "openRoles",
        label: "Open roles",
        provenance: { class: "authored", by: "maintainer" },
        from: "2",
        to: "3",
      },
    ];
  }
  if (n % 3 === 2) return [];
  return null;
}

/** OPR-3 — the seat the signed-in walker has a pending request for, and the
 *  product it is on. */
export const SAMPLE_REQUESTED_OPENING = "opr_00000000000000000000000000000001";
/** Every other product's one open seat, in the real id grammar, so the crew's
 *  seat forms on `product-00` name an id core would accept. */
export const SAMPLE_OPENING = "opr_00000000000000000000000000000002";

/** AK-1 — the sample listing's open asks, as core projects them: one per
 *  audience, one with a floored count and one under the floor. */
export const SAMPLE_ASK = "ask_00000000000000000000000000000001";
export const SAMPLE_ASKS = [
  {
    id: SAMPLE_ASK,
    title: "Try it and tell us where you got stuck",
    tag: "test",
    timeLabel: "About 20 min",
    description: "Use the product for one real task, start to finish.",
    crewGets: "Your notes on each step",
    helperGets: "Credit on this page",
    audience: "anyone",
    slots: 10,
    prompt1: "What did you try?",
    prompt2: "Where did you get stuck?",
    asksRating: true,
    replies: { kind: "counted", replies: 4 },
    openedAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "ask_00000000000000000000000000000002",
    title: "Write the epic for one part of the product",
    tag: "product",
    timeLabel: "About a week",
    description: "Talk to a few users, then write the epic and its features.",
    crewGets: "An epic with four to six features",
    helperGets: "Credit on this page",
    audience: "one",
    slots: 1,
    prompt1: "How would you approach it?",
    prompt2: null,
    asksRating: false,
    replies: { kind: "open" },
    openedAt: "2026-11-02T00:00:00.000Z",
  },
];
export const SAMPLE_HELPED = [
  { name: "Grace Hopper", handle: null, creditLine: "Tried the importer", tag: "test", at: "2026-11-03T00:00:00.000Z" },
];
export const REQUESTED_SEAT_SLUG = "product-03";

/** One project page. Exactly PUBLIC_PROFILE_KEYS. */
function profile(slug) {
  const c = CARDS.find((x) => x.slug === slug) ?? CARDS[0];
  return {
    slug: c.slug,
    tagline: c.tagline,
    pitch: [
      "This is the pitch body. It is prose, it is a few paragraphs long, and it",
      "exists so the detail archetype has something of realistic weight to lay",
      "out and something for a screen reader to walk through.",
      "",
      "A second paragraph, for the same reason.",
    ].join("\n"),
    pitchDigest: `sha256:${"a".repeat(64)}`,
    // PV2 — an install line on most listings and none on every fourth, so the
    // walk sees the box AND its absence. A listing with no command renders no
    // section at all rather than an empty box (OPC-C).
    installLine: Number(c.slug.slice(-2)) % 4 === 3 ? null : `npx create-${c.slug}`,
    // PV3 — the mark on every fifth listing, so the walk sees BOTH states.
    // Most listings carry none, which is the design rather than the fixture
    // being thin: the mark needs a floor of upvotes, and absence covers "too
    // few to check" as well as "checked and did not clear".
    cleanVotes: Number(c.slug.slice(-2)) % 5 === 0,
    // PV4 — ALL THREE STATES, because the three render completely differently
    // and only one of them is the interesting one:
    //
    //   null   no earlier snapshot — NO SECTION AT ALL, which is most
    //          listings here and the state a walk would otherwise never see
    //   []     compared, nothing moved — the heading and one sentence
    //   [...]  the diff, with an OBSERVED row (dashed frame, a moment) beside
    //          an AUTHORED one (no moment, "changed by its maintainers")
    changes: CHANGES_FOR(c.slug),
    stack: c.stack,
    stackCanonical: c.stackCanonical,
    category: c.category,
    hosting: c.hosting,
    pricing: c.pricing,
    // PP5 — the launch history, READ from the board's rows. The listings on
    // the sample day's board carry their one launch; the rest carry none, so
    // the walk sees the section and its absence. PP5 landed without this and
    // the listing page threw on `.length` against the fixture — which this
    // lane, scheduled only by its own files, never ran to see (MD2 found it).
    launches: (() => {
      const at = BOARD.findIndex((b) => b.slug === c.slug);
      return at < 0
        ? []
        : [
            {
              day: SAMPLE_DAY,
              launchedAt: EARLIER,
              versionLabel: BOARD[at].versionLabel,
              rank: at + 1,
              of: BOARD.length,
              counted: BOARD[at].counted,
              commentCount: 3,
            },
          ];
    })(),
    repoUrl: "https://github.com/example/product",
    liveUrl: c.hasLiveUrl ? "https://example.com" : null,
    licence: c.licence,
    // PV0 — the observed row. One read, one moment, and `openIssues` at zero
    // on some listings so the walk sees the earned zero as well as a count.
    // `language` is absent on every third listing: a repository GitHub could
    // not classify renders a dash, which is what "read and it answered
    // nothing" looks like.
    // One listing carries a stale observation, so the walk sees a withdrawn
    // row beside the ordinary ones.
    observedAt: c.slug.endsWith("7") ? OBSERVED_STALE : OBSERVED_FRESH,
    language: c.slug.endsWith("3") ? null : "TypeScript",
    lastCommitAt: LAST_COMMIT,
    openIssues: c.roleOpeningCount > 0 ? 12 : 0,
    indexable: true,
    publishedAt: c.publishedAt,
    components: [
      { name: "api", kind: "service" },
      { name: "web", kind: "website" },
    ],
    // An idea's crew is only its maker (the page draws "Needs a first
    // builder"); the card's `crewCount` counts these same rows.
    maintainers: MAINTAINERS.slice(0, c.crewCount),
    // MD2 — see MEDIA_FOR.
    media: MEDIA_FOR(c.slug),
    // AK-1 — the sample listing asks for one-off help and names who helped,
    // so every lane walks the Asks tab, its rows and the Helped card. The
    // other products ask for nothing (their tab says so).
    asks: c.slug === SAMPLE_SLUG ? SAMPLE_ASKS : [],
    helped: c.slug === SAMPLE_SLUG ? SAMPLE_HELPED : [],
    roleOpenings:
      c.roleOpeningCount > 0
        ? [
            {
              // OPR-3 — `product-03`'s seat wears the real id grammar, and it
              // is the one the signed-in walker has asked for (the overlay's
              // `requestedOpenings` answers it).
              id: c.slug === REQUESTED_SEAT_SLUG ? SAMPLE_REQUESTED_OPENING : SAMPLE_OPENING,
              title: "Frontend contributor",
              description: "Help with the directory surface.",
              commitment: "a-few-hours-a-week",
              status: "open",
              joinLinkRef: "join_000000000000000000000001",
              // CB2/OPC-F: floored by core, never a raw number on the wire.
              demand: { floored: true, atLeast: 3 },
            },
          ]
        : [],
    metrics: c.metrics,
    // PP1 — the follower count the profile carries (a number, never a list).
    followers: 12,
    // PP5 — the launch history. Empty: none of these has launched, which is
    // the common case and the one the page's "Launches" section must skip.
    // (UV1's `launch` key is ABSENT for the same reason — a listing that has
    // never launched carries no placement.)
    launches: [],
    // OPR-3 — the stage, where to try it, and the milestones with their
    // counts. Only a product on stage or in production has a stage link.
    stage: c.stage,
    tryUrl: LIVE(c.stage) ? `https://example.com/${c.slug}` : null,
    // SC-2 — Where it runs.
    whereItRuns: WHERE_IT_RUNS_FOR(c),
    milestones: MILESTONES_FOR(c.slug),
    milestoneCounts: MILESTONE_COUNTS_FOR(c.slug),
  };
}

const LISTING_REFS = CARDS.slice(0, 3).map((c) => ({ slug: c.slug, tagline: c.tagline }));

/** Exactly PUBLIC_CONTRIBUTOR_KEYS. */
const CONTRIBUTOR = {
  handle: SAMPLE_HANDLE,
  displayName: "Ada Lovelace",
  bio: "Writes things down so other people can check them.",
  githubUrl: "https://github.com/example",
  siteUrl: "https://example.com",
  openToProject: true,
  publishedAt: EARLIER,
  maintains: LISTING_REFS,
  contributesTo: 2,
  // CG-5: null is "we cannot look", and the page must render that sentence
  // rather than a zero. Kept null in the corpus so the a11y walk sees it.
  reviews: null,
  // FL0 — counted, never listed.
  followers: 34,
  contributesToListings: LISTING_REFS.slice(0, 2),
};

/** Exactly PUBLIC_CONTRIBUTOR_CARD_KEYS. */
const CONTRIBUTOR_CARDS = Array.from({ length: 12 }, (_, i) => ({
  handle: i === 0 ? SAMPLE_HANDLE : `person-${String(i).padStart(2, "0")}`,
  displayName: i === 0 ? "Ada Lovelace" : `Person ${i}`,
  bio: i % 3 === 0 ? null : `One line about person ${i}, as they wrote it.`,
  openToProject: i % 2 === 0,
  maintains: [CARDS[i % CARDS.length].slug],
  contributesTo: i % 4,
  // PE3 — some have launched, so the filter shows a list and a shorter one.
  launched: i % 3 === 0,
}));

const THREAD = {
  id: SAMPLE_THREAD,
  tag: "question",
  title: "How do I run this locally?",
  authorHandle: SAMPLE_HANDLE,
  authorName: "Ada Lovelace",
  state: "open",
  createdAt: EARLIER,
  lastPostAt: EARLIER,
  postCount: 2,
  // OPR-4 — a thread says what it is; only an issue is ever resolved.
  kind: "question",
  resolvedAt: null,
};

// ─── OPR-4 — Talk: an issue the crew resolved, and a private thread ─────────
//
// THE PRIVACY RULE, IN THE FIXTURE (design §7). The real rule is the
// repository's SQL; this gateway stands in for it in the browser lanes, so
// it has to refuse the way the real one does or the lanes would be walking
// a product that leaks:
//
//   * a private thread is in NO public answer — not a product's threads, not
//     the forum, not the thread read by id (which answers 404 for it);
//   * the signed-in routes under `/v1/openproduct/threads/private` answer by
//     the BEARER: the thread's author and the product's crew get it, anybody
//     else — another signed-in person, or no bearer at all — gets the 404 a
//     missing thread gets.
//
// The title and the text are MARKER STRINGS (`PRIVATE_MARKERS`). The leak
// lane walks every public page signed out, and the signed-in pages as a
// third person, and fails if either marker is anywhere in what came back.

/** A public issue on the idea product, resolved by its crew: "Resolved"
 *  shows to everybody. */
export const SAMPLE_ISSUE_THREAD = "0b0b0b0b-0000-4000-8000-0000000000a1";
const ISSUE_THREAD = {
  id: SAMPLE_ISSUE_THREAD,
  tag: "question",
  title: "The export button does nothing on Safari",
  authorHandle: "person-02",
  authorName: "Person 2",
  state: "open",
  createdAt: EARLIER,
  lastPostAt: EARLIER,
  postCount: 1,
  kind: "issue",
  resolvedAt: EARLIER,
};

/** A public issue on the CREW product that is still open: the one the crew
 *  walker marks resolved. Its resolved moment is the fixture's to remember
 *  (`TALK_STATE.resolved`), as core's would be. */
export const SAMPLE_OPEN_ISSUE_THREAD = "0b0b0b0b-0000-4000-8000-0000000000a2";
function openIssueThread() {
  return {
    id: SAMPLE_OPEN_ISSUE_THREAD,
    tag: "question",
    title: "Signing in twice on a slow connection",
    authorHandle: "person-03",
    authorName: "Person 3",
    state: "open",
    createdAt: EARLIER,
    lastPostAt: null,
    postCount: 0,
    kind: "issue",
    resolvedAt: TALK_STATE.resolved[SAMPLE_OPEN_ISSUE_THREAD] ?? null,
  };
}

/** The private thread: started by the second walker ("Lin") on the crew
 *  product, answered once by its crew (Ada). */
export const SAMPLE_PRIVATE_THREAD = "0b0b0b0b-0000-4000-8000-0000000000b1";
/** A private thread started DURING a walk (the fixture's one mutable Talk fact). */
export const STARTED_PRIVATE_THREAD = "0b0b0b0b-0000-4000-8000-0000000000b2";
export const PRIVATE_MARKERS = {
  title: "ZQPRIVATE-TITLE-7f3a91 an invoice went to the wrong address",
  body: "ZQPRIVATE-BODY-c41d08 the account it belongs to is in here",
  reply: "ZQPRIVATE-CREW-9be2f5 fixed, and thank you for saying so quietly",
};
/** What a leak looks like, whichever of the three it is. */
export const PRIVATE_MARKER = "ZQPRIVATE";

/** The bearers the fixture knows. `tok_walk` is Ada, on the crew of
 *  `CREW_SLUG`; `tok_reader` is Lin, who started the private thread;
 *  `tok_third` is a signed-in person who is neither. Any other bearer
 *  (`tok_fixture`, the budgets lane's) is signed in and nobody in particular. */
export const READER_TOKEN = "tok_reader";
export const THIRD_TOKEN = "tok_third";
const CREW_TOKEN = "tok_walk";

const TALK_STATE = {
  /** A private thread started in a walk, by its author's bearer. */
  started: /** @type {Record<string, {title: string, kind: string, resolvedAt: string | null}>} */ ({}),
  replies: /** @type {Array<{token: string, body: string}>} */ ([]),
  /** Issues the crew marked resolved in a walk: id → moment. */
  resolved: /** @type {Record<string, string>} */ ({}),
};

function privateThreadFor(token) {
  return {
    id: SAMPLE_PRIVATE_THREAD,
    tag: "question",
    title: PRIVATE_MARKERS.title,
    authorHandle: null,
    authorName: "Lin Park",
    state: "open",
    createdAt: EARLIER,
    lastPostAt: EARLIER,
    postCount: 2 + TALK_STATE.replies.length,
    kind: "question",
    resolvedAt: null,
    visibility: "private",
    mine: token === READER_TOKEN,
    awaitingCrew: TALK_STATE.replies.length > 0 && TALK_STATE.replies.at(-1).token !== CREW_TOKEN,
  };
}

function privatePost(id, author, crew, text) {
  return {
    id,
    tag: null,
    authorHandle: crew ? SAMPLE_HANDLE : null,
    authorName: author,
    body: [{ kind: "paragraph", children: [{ kind: "text", value: text }] }],
    state: "visible",
    createdAt: EARLIER,
    editedAt: null,
    isAnswer: false,
    authorIsMaintainer: crew,
    parentPostId: null,
    votes: 0,
  };
}

/**
 * The signed-in Talk routes, answered BY THE BEARER. `null` is the 404 —
 * the one refusal, for a stranger and for a missing id alike.
 */
function talkAnswer(pathname, search, req) {
  const root = "/v1/openproduct/threads";
  const token = req.token ?? null;
  const reader = token === CREW_TOKEN || token === READER_TOKEN;
  if (pathname === `${root}/private`) {
    // No bearer: the gateway's 404. A signed-in person with none: empty.
    if (!token) return null;
    const slug = new URLSearchParams(search ?? "").get("slug");
    const threads = [];
    if (slug === CREW_SLUG && reader) threads.push(privateThreadFor(token));
    // A thread started in a walk: its author's, and — like every private
    // thread on the product — the crew's.
    if (slug === CREW_SLUG) {
      for (const [author, started] of Object.entries(TALK_STATE.started)) {
        if (author !== token && token !== CREW_TOKEN) continue;
        threads.unshift(startedThreadFor(token, author, started));
      }
    }
    return { crew: token === CREW_TOKEN && slug === CREW_SLUG, threads };
  }
  const one = new RegExp(`^${root}/private/([^/]+)(/posts)?$`).exec(pathname);
  if (one) {
    // The started thread, for its author or the crew — nobody else.
    const startedBy = Object.keys(TALK_STATE.started).find((author) => author === token || token === CREW_TOKEN);
    const started = token && startedBy ? TALK_STATE.started[startedBy] : undefined;
    const isStarted = one[1] === STARTED_PRIVATE_THREAD && started !== undefined;
    if (!(one[1] === SAMPLE_PRIVATE_THREAD && reader) && !isStarted) return null;
    if (one[2]) {
      if ((req.method ?? "GET") !== "POST") return undefined;
      const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
      if (body.length === 0) return { __status: 422, error: { code: "validation_failed", message: "Validation failed", details: { fields: { body: ["Must be 1 to 8000 characters"] } } } };
      if (!isStarted) TALK_STATE.replies.push({ token, body });
      return { postId: `0b0b0b0b-0000-4000-8000-0000000000c${TALK_STATE.replies.length}` };
    }
    if (isStarted) {
      return { slug: CREW_SLUG, crew: token === CREW_TOKEN, thread: startedThreadFor(token, startedBy, started), posts: [] };
    }
    return {
      slug: CREW_SLUG,
      crew: token === CREW_TOKEN,
      thread: privateThreadFor(token),
      posts: [
        privatePost("0b0b0b0b-0000-4000-8000-0000000000c8", "Lin Park", false, PRIVATE_MARKERS.body),
        privatePost("0b0b0b0b-0000-4000-8000-0000000000c9", "Ada Lovelace", true, PRIVATE_MARKERS.reply),
        ...TALK_STATE.replies.map((reply, i) =>
          privatePost(`0b0b0b0b-0000-4000-8000-0000000000d${i}`, reply.token === CREW_TOKEN ? "Ada Lovelace" : "Lin Park", reply.token === CREW_TOKEN, reply.body),
        ),
      ],
    };
  }
  // Start a thread. A private one is remembered for its author's bearer; a
  // public one is answered and not stored (the public documents are fixed).
  if (pathname === root && (req.method ?? "GET") === "POST") {
    if (!token) return { __status: 401, error: { code: "unauthenticated", message: "Sign in" } };
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (title.length === 0 || !["question", "issue", "suggestion"].includes(body.kind)) {
      return { __status: 422, error: { code: "validation_failed", message: "Validation failed", details: { fields: { title: ["Must be 1 to 160 characters"] } } } };
    }
    if (body.visibility === "private") {
      TALK_STATE.started[token] = { title, kind: body.kind, resolvedAt: null };
      return { threadId: STARTED_PRIVATE_THREAD, visibility: "private" };
    }
    return { threadId: SAMPLE_ISSUE_THREAD, visibility: "public" };
  }
  // The crew marks an issue resolved: the crew's bearer only, on an issue.
  const resolved = new RegExp(`^${root}/([^/]+)/resolved$`).exec(pathname);
  if (resolved) {
    if (token !== CREW_TOKEN) return null;
    const resolvedAt = (req.method ?? "GET") === "DELETE" ? null : NOW;
    if (resolved[1] === SAMPLE_OPEN_ISSUE_THREAD) {
      if (resolvedAt) TALK_STATE.resolved[SAMPLE_OPEN_ISSUE_THREAD] = resolvedAt;
      else delete TALK_STATE.resolved[SAMPLE_OPEN_ISSUE_THREAD];
      return { resolvedAt };
    }
    // The private issue a walk started: the crew resolves that too.
    const started = Object.values(TALK_STATE.started)[0];
    if (resolved[1] === STARTED_PRIVATE_THREAD && started?.kind === "issue") {
      started.resolvedAt = resolvedAt;
      return { resolvedAt };
    }
    return null;
  }
  return undefined;
}

function startedThreadFor(token, author, started) {
  return {
    ...privateThreadFor(token),
    id: STARTED_PRIVATE_THREAD,
    title: started.title,
    kind: started.kind,
    resolvedAt: started.resolvedAt,
    postCount: 0,
    mine: author === token,
    awaitingCrew: true,
    authorName: author === CREW_TOKEN ? "Ada Lovelace" : author === READER_TOKEN ? "Lin Park" : "Sam Okafor",
  };
}

/** Forget what a walk started and said, so the lanes can run in any order. */
export function resetTalk() {
  TALK_STATE.started = {};
  TALK_STATE.replies = [];
  TALK_STATE.resolved = {};
}

/**
 * DQ0b — the listing's one comment thread, and the words in it.
 *
 * A SEPARATE FIXTURE FROM `THREAD` because it is a separate object on the
 * page: the titled discussion renders as a card linking away, and this renders
 * flat under the box. One post is REMOVED, so the walk sees the state that
 * keeps its place and says so (TS-3) rather than only the happy row.
 */
const LAUNCH_THREAD = {
  id: "thr_000000000000000000000002",
  tag: "launch",
  title: `Comments on ${SAMPLE_SLUG}`,
  authorHandle: SAMPLE_HANDLE,
  authorName: "Ada Lovelace",
  state: "open",
  createdAt: EARLIER,
  lastPostAt: EARLIER,
  postCount: 2,
  kind: null,
  resolvedAt: null,
};

const POSTS = [
  {
    id: "pst_000000000000000000000001",
    authorHandle: SAMPLE_HANDLE,
    authorIsMaintainer: true,
    authorName: "Ada Lovelace",
    // CB0's restricted render subset: a TYPED TREE, never markup. The page
    // renders nodes, so a string here would render as nothing at all.
    body: [
      {
        kind: "paragraph",
        children: [
          { kind: "text", value: "The README covers it, but the short version is " },
          { kind: "code", value: "pnpm dev" },
          { kind: "text", value: "." },
        ],
      },
      {
        kind: "list",
        ordered: false,
        children: [
          { kind: "listitem", children: [{ kind: "text", value: "Install the dependencies." }] },
          { kind: "listitem", children: [{ kind: "text", value: "Run the dev server." }] },
        ],
      },
    ],
    state: "visible",
    createdAt: EARLIER,
    editedAt: null,
    isAnswer: true,
    parentPostId: null,
    // DQ1 — the public count on a comment. Non-zero on one row and zero on
    // the rest, so the walk renders both the ordinary case and the honest
    // zero.
    votes: 4,
  },
  {
    id: "pst_000000000000000000000002",
    authorHandle: null,
    authorIsMaintainer: false,
    authorName: null,
    body: [{ kind: "paragraph", children: [{ kind: "text", value: "Thanks — that worked." }] }],
    state: "visible",
    createdAt: EARLIER,
    editedAt: null,
    isAnswer: false,
    parentPostId: null,
    // CV1 — this one ANSWERS the first, so the walk sees a nested reply
    // rather than a flat list that happens to be in the right order.
    parentPostId: "pst_000000000000000000000001",
    // The honest zero: something observes a vote, so this has been counted
    // and found empty rather than being a claim nobody could make.
    votes: 0,
  },
  {
    // And one that answers nothing, so the walk also sees a top-level post
    // with no replies under it — the case an over-eager nesting would break.
    id: "pst_000000000000000000000003",
    authorHandle: null,
    authorIsMaintainer: false,
    authorName: null,
    body: [
      {
        kind: "paragraph",
        children: [
          { kind: "text", value: "Separately: does it run on ARM? " },
          // CV3 — one handle somebody claimed, and one nobody did. The claimed
          // one is a link; the other is the text it was written as (OPC-5).
          { kind: "mention", handle: SAMPLE_HANDLE, claimed: true },
          { kind: "text", value: " — or " },
          { kind: "mention", handle: "nobody-here", claimed: false },
          { kind: "text", value: "?" },
        ],
      },
    ],
    state: "visible",
    createdAt: EARLIER,
    editedAt: null,
    isAnswer: false,
    parentPostId: null,
    votes: 0,
  },
];

/** DQ0b — what people said on the product page. Two comments, one of them
 *  REMOVED, so the walk sees the state that keeps its place and says so
 *  (TS-3) rather than only the happy row. */
const LAUNCH_POSTS = [
  {
    id: "pst_000000000000000000000011",
    authorHandle: SAMPLE_HANDLE,
    authorIsMaintainer: true,
    authorName: "Ada Lovelace",
    body: [
      {
        kind: "paragraph",
        children: [{ kind: "text", value: "Does this work behind a corporate proxy?" }],
      },
    ],
    state: "visible",
    createdAt: EARLIER,
    editedAt: null,
    isAnswer: false,
    parentPostId: null,
    votes: 2,
  },
  {
    id: "pst_000000000000000000000012",
    // A REMOVED comment carries no body and keeps its place.
    authorHandle: null,
    authorIsMaintainer: false,
    authorName: null,
    body: [],
    state: "removed",
    createdAt: EARLIER,
    editedAt: null,
    isAnswer: false,
    parentPostId: null,
    // A removed comment draws no control at all, so this is never rendered —
    // but the SHAPE has to be right or a missing key would show up in
    // production rather than here.
    votes: 0,
  },
];

const COLLECTION_CARDS = [
  {
    slug: SAMPLE_COLLECTION,
    title: "Worth a look",
    blurb: "Six things I keep coming back to.",
    curatorHandle: SAMPLE_HANDLE,
    publishedAt: EARLIER,
    count: 6,
  },
  {
    slug: "self-hostable",
    title: "Self-hostable",
    blurb: null,
    curatorHandle: SAMPLE_HANDLE,
    publishedAt: EARLIER,
    count: 4,
  },
];

const COLLECTION = {
  slug: SAMPLE_COLLECTION,
  title: "Worth a look",
  blurb: "Six things I keep coming back to.",
  curatorHandle: SAMPLE_HANDLE,
  publishedAt: EARLIER,
  // CollectionItem, not a bare card: the note is what a collection has that a
  // filtered list does not, and half the corpus omits it so both branches
  // render.
  items: CARDS.slice(0, 6).map((c, i) => ({
    card: c,
    note: i % 2 === 0 ? "Kept for the way it handles the empty case." : null,
  })),
};

const BOARD = CARDS.slice(0, 8).map((c, i) => ({
  launchId: `lch_${String(i).padStart(24, "0")}`,
  slug: c.slug,
  tagline: c.tagline,
  versionLabel: i % 2 === 0 ? "v1.0" : null,
  launchedAt: EARLIER,
  counted: 5 - (i % 5),
  ineligible: false,
}));

/**
 * OL2 — the feed, built FROM the board so the two never disagree.
 *
 * Today's group is the whole board; `earlier` gets one row on an older day so
 * the lane exercises the multi-day path. `#1 today` therefore falls on the
 * board's own rank 1, which is the property the front page and the archive
 * have to share (OL-2a).
 */
function feedEntry(entry, day, rank) {
  const card = CARDS.find((c) => c.slug === entry.slug) ?? CARDS[0];
  return {
    launchId: entry.launchId,
    slug: entry.slug,
    tagline: entry.tagline,
    versionLabel: entry.versionLabel ?? "v1.0",
    launchedAt: EARLIER,
    day,
    rank,
    counted: entry.counted,
    ineligible: 0,
    licence: card.licence ?? null,
    topics: card.category ? [card.category] : [],
    stack: (card.stackCanonical ?? card.stack ?? []).slice(0, 1),
    roleOpeningCount: card.roleOpeningCount ?? 0,
    commentCount: 3,
    // MD3 — the tile's picture; null keeps the monogram.
    thumbnail: card.thumbnail ?? null,
  };
}

const FEED_EARLIER_DAY = "2026-05-18";

const FEED = {
  today: SAMPLE_DAY,
  groups: [
    {
      id: "today",
      heading: "Today",
      day: SAMPLE_DAY,
      entries: BOARD.slice(0, 6).map((b, i) => feedEntry(b, SAMPLE_DAY, i + 1)),
    },
    {
      id: "earlier",
      heading: "Earlier this week",
      day: null,
      entries: BOARD.slice(6).map((b, i) => feedEntry(b, FEED_EARLIER_DAY, i + 1)),
    },
  ],
  windowDays: 7,
  formula: "launch.board-rank",
  meaning:
    "Launches from the past week, newest day first, each day in the order its upvotes put it in. A day runs from midnight to midnight UTC, and only upvotes from accounts that already existed when a launch went live move a position.",
  emptyNote:
    "Nothing has launched this week. Every published product is still in the directory.",
};

/** UV2 — the leaderboard, both ranges over the same corpus.
 *
 *  The lane serves ONE document for either range, because what it measures is
 *  the page's weight and its accessibility, not the window arithmetic — that is
 *  pinned in packages/contracts against a fixed clock, where it can be checked
 *  exactly. What the fixture must get right is the SHAPE, so a missing key
 *  shows up as a broken row here rather than in production. */
function leaderboardEntry(entry, index) {
  const card = CARDS.find((c) => c.slug === entry.slug) ?? CARDS[0];
  return {
    launchId: entry.launchId,
    slug: entry.slug,
    tagline: entry.tagline,
    day: index < 6 ? SAMPLE_DAY : FEED_EARLIER_DAY,
    rank: index + 1,
    dayRank: (index % 6) + 1,
    counted: entry.counted,
    commentCount: index % 3,
    // One row with nobody confirmed, one with an unlinked maker, one with an
    // overflow — the three states the column has to draw.
    makers:
      index === 0
        ? [
            { handle: SAMPLE_HANDLE, name: "Ada Lovelace" },
            { handle: null, name: "Bo Nilsson" },
          ]
        : index === 1
        ? []
        : [{ handle: SAMPLE_HANDLE, name: "Ada Lovelace" }],
    moreMakers: index === 0 ? 2 : 0,
  };
}

const LEADERBOARD = {
  range: "week",
  today: SAMPLE_DAY,
  from: FEED_EARLIER_DAY,
  to: SAMPLE_DAY,
  entries: BOARD.map((b, i) => leaderboardEntry(b, i)),
  formula: "launch.leaderboard",
  meaning:
    "Ordered by the upvotes each launch received on the day it launched, after the integrity discount. A launch the daily sweep has not counted yet is not listed.",
  subtitle: "Most upvoted launches, 18 May – 20 May",
  emptyNote:
    "No launch in this range has been counted yet. The daily sweep publishes each day's numbers shortly after the day closes.",
};

/** TP0 — the topic index and one topic, over the same corpus. Built from the
 *  fixture's own cards so a card count and the directory cannot disagree here
 *  either. */
const TOPIC_VALUES = [...new Set(CARDS.map((c) => c.category).filter(Boolean))];
export const SAMPLE_TOPIC = TOPIC_VALUES[0];
/** VC1 — the value every card in this corpus carries, so the page it names is
 *  never the empty one. `STACKS[0]` is the first card's, and `card(i)` cycles
 *  the four lists, so this one is on a quarter of them. */
const SAMPLE_STACK = STACKS[0][0];

function topicCard(value) {
  return {
    value,
    label: value.replace(/(^|-)([a-z])/g, (_, sep, ch) => (sep ? " " : "") + ch.toUpperCase()),
    description:
      "What kind of product this is. One per listing, picked by its maintainers.",
    products: CARDS.filter((c) => c.category === value).length,
    // FL0 — the count TP0 deliberately left out. Non-zero on the first topic
    // and zero on the rest, so the walk renders both the ordinary case and the
    // honest zero.
    followers: value === TOPIC_VALUES[0] ? 12 : 0,
  };
}

const TOPICS = {
  topics: TOPIC_VALUES.map(topicCard),
  meaning:
    "Every category a listed product has chosen, with how many products carry it. A category is picked by a product's own maintainers from a published vocabulary.",
  windowDays: 30,
};

/**
 * FL1 — the feed's sidebar, as its own document.
 *
 * Built FROM the corpus above so a panel and the page beside it cannot
 * disagree: the topics are the directory's own categories, the collection is
 * the collections index's first card, the openings belong to listings that
 * carry them, and the people are the contributors who set CG1's opt-in.
 *
 * ALL FOUR PANELS ARE POPULATED HERE, and that is not the milestone forgetting
 * its own done-when. A panel with nothing to say is ABSENT, and absence is
 * pinned where it can be checked exactly — `sidebarHasContent` in
 * packages/contracts, the conditional grid in tests/web. What this lane can
 * only get from a RENDERED page is markup weight and accessibility, and an
 * absent panel has neither to measure.
 *
 * What the corpus does carry is the FIELD-level absence, which is the same
 * rule one level down: one opening names no commitment and one person wrote no
 * bio, so the walk sees both branches of "absent rather than filled in".
 */
const SIDEBAR_OPENINGS = CARDS.filter((c) => c.roleOpeningCount > 0)
  .slice(0, 3)
  .map((c, i) => ({
    id: `rol_${String(i).padStart(24, "0")}`,
    title: i === 0 ? "Frontend contributor" : "Maintainer",
    slug: c.slug,
    // One with nothing said. A maintainer who did not name a commitment is not
    // one who said "any", and the row has to draw that.
    commitment: i === 1 ? null : "a-few-hours-a-week",
  }));

const SIDEBAR_PEOPLE = CONTRIBUTOR_CARDS.filter((c) => c.openToProject)
  .slice(0, 3)
  .map((c) => ({
    handle: c.handle,
    name: c.displayName,
    // THEIR words, already trimmed by core. `ada` wrote no bio, so the first
    // row is the headline-less one.
    headline: c.bio,
  }));

const SIDEBAR = {
  topics: TOPIC_VALUES.slice(0, 5).map((value, i) => ({
    value,
    label: topicCard(value).label,
    launches: 5 - i,
    followers: topicCard(value).followers,
  })),
  collection: {
    slug: COLLECTION_CARDS[0].slug,
    title: COLLECTION_CARDS[0].title,
    curator: COLLECTION_CARDS[0].curatorHandle,
    items: COLLECTION_CARDS[0].count,
    preview: [],
  },
  openings: SIDEBAR_OPENINGS,
  people: SIDEBAR_PEOPLE,
  // HB3 — "Recently replied": the newest visible reply per listing. Two rows,
  // so the panel renders and the walk sees a count of one and of many. HB3
  // landed without this and the front page's PRERENDER threw on
  // `replies.length` against this fixture — the build itself, not a page —
  // which this lane, scheduled only by its own files, never ran to see.
  replies: [
    { slug: CARDS[1].slug, title: `Comments on ${CARDS[1].slug}`, repliedAt: EARLIER, posts: 4 },
    { slug: CARDS[2].slug, title: `Comments on ${CARDS[2].slug}`, repliedAt: "2026-05-19T18:00:00.000Z", posts: 1 },
  ],
  windowDays: 30,
  formulas: {
    topics: "topic.recent-launches",
    collection: "collection.newest",
    openings: "openings.newest",
    people: "people.open-to-project",
    replies: "threads.recently-replied",
  },
};

/**
 * MP0 — a maker's page, header and one tab, as one document.
 *
 * ONE OF EACH TAB'S ROWS IS A DEGRADED CASE, on purpose: a launch on a day the
 * sweep has not counted (no ordinal), an upvote below TS1's trust floor (listed
 * and marked as not counting), and a listing whose comments span two threads
 * (no single conversation to link). The walk sees the branch each of those
 * takes rather than only the happy row.
 *
 * The counts are DELIBERATELY LARGER THAN THE LISTS on one tab, so the
 * truncation note renders — the page's own answer to "the counter and the list
 * disagree above the limit".
 */
function makerRows(tab) {
  if (tab === "history") {
    // PE1 — all four kinds, so the walk sees each verb and the two shapes of
    // detail (a version, a thread title, a role, nothing).
    return [
      { kind: "launched", at: "2026-05-20T09:00:00.000Z", slug: CARDS[0].slug, tagline: CARDS[0].tagline, detail: "v1.0", ref: null },
      { kind: "commented", at: "2026-05-19T09:00:00.000Z", slug: CARDS[0].slug, tagline: CARDS[0].tagline, detail: "How do I run this locally?", ref: SAMPLE_THREAD },
      { kind: "endorsed", at: "2026-05-18T09:00:00.000Z", slug: CARDS[1].slug, tagline: CARDS[1].tagline, detail: null, ref: null },
      { kind: "confirmed", at: "2026-05-17T09:00:00.000Z", slug: CARDS[2].slug, tagline: CARDS[2].tagline, detail: "Maintainer", ref: null },
    ];
  }
  if (tab === "upvoted") {
    return CARDS.slice(0, 5).map((c, i) => ({
      slug: c.slug,
      tagline: c.tagline,
      at: EARLIER,
      // One below the trust floor. The act is theirs either way.
      counting: i !== 1,
    }));
  }
  if (tab === "comments") {
    return CARDS.slice(0, 3).map((c, i) => ({
      slug: c.slug,
      tagline: c.tagline,
      comments: i + 1,
      lastAt: EARLIER,
      // Spread over two threads, so there is no single one to send a reader to.
      threadId: i === 0 ? SAMPLE_THREAD : null,
    }));
  }
  return BOARD.slice(0, 4).map((b, i) => ({
    launchId: b.launchId,
    slug: b.slug,
    tagline: b.tagline,
    versionLabel: b.versionLabel ?? "v1.0",
    launchedAt: EARLIER,
    day: i === 0 ? SAMPLE_DAY : FEED_EARLIER_DAY,
    // The last row's day has no board figures yet, so it has no ordinal.
    rank: i === 3 ? null : i + 1,
    counted: b.counted,
  }));
}

const MAKER_COUNTS = { launched: 4, upvotesGiven: 12, comments: 6 };

const DIGEST = {
  week: SAMPLE_WEEK,
  launches: BOARD.slice(0, 4).map((b) => ({ slug: b.slug, tagline: b.tagline, versionLabel: b.versionLabel })),
  // PV4 — the lead, and the reason the count below it moved down the page.
  // Observed first, then alphabetically: a licence moving is a fact about the
  // world and the rarest thing here, and alphabetical order alone would bury
  // it under a tagline edit.
  changed: [
    {
      slug: CARDS[1].slug,
      field: "licence",
      label: "The licence",
      provenance: { class: "observed", source: "declared_repo", observedAt: OBSERVED_FRESH },
      from: "MIT",
      to: "AGPL-3.0",
    },
    {
      slug: CARDS[0].slug,
      field: "tagline",
      label: "The one-line description",
      provenance: { class: "authored", by: "maintainer" },
      from: "A thing that does the thing",
      to: "The fastest way to do the thing",
    },
    {
      slug: CARDS[2].slug,
      field: "installLine",
      label: "The install command",
      provenance: { class: "authored", by: "maintainer" },
      from: "—",
      to: `npx create-${CARDS[2].slug}`,
    },
  ],
  endorsed: CARDS.slice(0, 4).map((c, i) => ({ slug: c.slug, tagline: c.tagline, total: 9 - i, recent: 3 })),
  note: null,
  observedAt: EARLIER,
};

// Exactly TRANSPARENCY_REPORT_KEYS. Every count is a LIST of
// `{ thing, count }` rows, not a record — TS5 shaped them that way so a
// category nobody has ever used is absent rather than present with a zero
// (OPC-C), and the page's own arithmetic reads the rows.
const TRANSPARENCY = {
  since: "2026-03-03T00:00:00.000Z",
  until: NOW,
  acts: [
    { act: "remove", count: 4 },
    { act: "delist", count: 1 },
    { act: "deindex", count: 2 },
    { act: "restore", count: 1 },
    { act: "appeal_upheld", count: 1 },
    { act: "appeal_refused", count: 2 },
  ],
  reports: [
    { state: "open", count: 2 },
    { state: "triaged", count: 3 },
    { state: "actioned", count: 5 },
    { state: "declined", count: 1 },
  ],
  appeals: [
    { state: "open", count: 1 },
    { state: "upheld", count: 1 },
    { state: "refused", count: 2 },
  ],
  appealsReversed: 1,
  discounts: [
    { reason: "ring", discounted: 2 },
    { reason: "burst", discounted: 1 },
  ],
  flags: [
    { kind: "filler", state: "open", count: 3 },
    { kind: "brigade", state: "resolved", count: 3 },
  ],
};

/** Every route this lane visits, and what it must find there.
 *
 *  `expect` is a phrase the RENDERED page must contain. It is the guard
 *  against measuring a failure panel: a budget that passes on a 404 is worse
 *  than no budget, because it reports a surface as healthy without ever
 *  having drawn it. Kept in this file rather than in the lanes so the corpus
 *  and the proof that it landed cannot drift apart. */
// ─── OPR-3 — product posts ───────────────────────────────────────────────
//
// What products say for themselves. One post of each AUTHORED kind across a
// product on stage (`product-00`) and an idea (`product-01`), in the feed's
// order (newest first); a second page behind a cursor; one post with a
// comment thread. Every post here is PUBLISHED — a draft exists only behind
// the crew routes below, never in a public read.
const POST_ID = (n) => `ppo_${String(n).padStart(32, "0")}`;

/** The posts the lanes can rely on, by kind. */
export const SAMPLE_POSTS = {
  feature: POST_ID(1),
  version: POST_ID(2),
  idea: POST_ID(3),
  seat: POST_ID(4),
};
/** The post whose page the lanes open: a Feature shipped with a comment thread. */
export const SAMPLE_POST = SAMPLE_POSTS.feature;
/** The post the signed-in walker has reacted to (`curious`): the idea, which
 *  is nobody's own post — the walker wrote the other three, and core refuses
 *  a reaction to your own. */
export const SAMPLE_REACTED_POST = SAMPLE_POSTS.idea;
/** The thread that holds its comments. */
export const SAMPLE_POST_THREAD = "thr_000000000000000000000003";
/** The idea product, and the built one (which is `SAMPLE_SLUG`). */
export const SAMPLE_IDEA_SLUG = CARDS[1].slug;
/** The feed's second page: the cursor the first page hands out. */
export const POSTS_PAGE_TWO_CURSOR = "posts-page-2";

/** The product the signed-in walker is on the crew of, and the ids its crew
 *  routes are addressed by. */
export const CREW_SLUG = SAMPLE_SLUG;
export const CREW_ORG = "org_00000000000000000000000000000001";
export const CREW_PROFILE = "opp_00000000000000000000000000000001";
/** The draft waiting on that crew, and the pending seat request. */
export const SAMPLE_DRAFT_POST = POST_ID(90);
export const SAMPLE_SEAT_REQUEST = "req_00000000000000000000000000000001";

const postProduct = (slug) => {
  const c = CARDS.find((x) => x.slug === slug) ?? CARDS[0];
  return { slug: c.slug, name: c.slug, stage: c.stage, logo: c.thumbnail, milestoneCounts: c.milestoneCounts };
};
const ADA = { handle: SAMPLE_HANDLE, displayName: "Ada Lovelace" };
const NO_REACTIONS = { useful: 0, would_use: 0, impressive: 0, curious: 0 };

/** Exactly PUBLIC_PRODUCT_POST_KEYS, each. */
const PRODUCT_POSTS = [
  {
    id: SAMPLE_POSTS.feature,
    kind: "feature",
    product: postProduct(SAMPLE_SLUG),
    author: ADA,
    blocks: [
      { block: "feature", value: "The state re-collection calendar" },
      { block: "what", value: "Policies re-send on each state's own cycle. A new version supersedes the old one, with per-employee and per-policy CSV exports." },
      { block: "try", value: `https://example.com/${SAMPLE_SLUG}` },
      { block: "for", value: "employers with staff in more than one state" },
      { block: "milestone", value: "AS3" },
    ],
    publishedAt: "2026-05-30T10:00:00.000Z",
    reactions: { useful: 3, would_use: 2, impressive: 0, curious: 0 },
    commentCount: 2,
    threadId: SAMPLE_POST_THREAD,
    // AK-2 — no post here is an ask's.
    ask: null,
    // RD-4 — the post's own picture: none of these has one.
    image: null,
  },
  {
    id: SAMPLE_POSTS.version,
    kind: "version",
    product: postProduct(SAMPLE_SLUG),
    author: ADA,
    blocks: [
      { block: "version", value: "v0.3.0" },
      { block: "added", value: "A streaming proxy that meters every call per customer\nPer-policy CSV exports" },
      { block: "changed", value: "Reminders go out at nine in the recipient's own time zone" },
      { block: "fixed", value: "A reminder no longer repeats after an acknowledgment" },
      { block: "security", value: "The provider key is passed through, never stored or logged" },
    ],
    publishedAt: "2026-05-28T10:00:00.000Z",
    reactions: { useful: 0, would_use: 0, impressive: 1, curious: 0 },
    commentCount: 0,
    threadId: null,
    ask: null,
    image: null,
  },
  {
    id: SAMPLE_POSTS.idea,
    kind: "idea",
    product: postProduct(CARDS[1].slug),
    // Nobody to name: the author has no public page.
    author: null,
    blocks: [
      { block: "problem", value: "Small software vendors selling in the EU have to report exploited vulnerabilities within 24 hours, and have nothing to do it with." },
      { block: "who", value: "small software vendors selling in the EU" },
      { block: "why-now", value: "The reporting duty applies from 11 September 2026." },
      { block: "seats", value: "A first builder who knows the regulation" },
    ],
    publishedAt: "2026-05-26T10:00:00.000Z",
    reactions: { ...NO_REACTIONS, curious: 4 },
    commentCount: 0,
    threadId: null,
    ask: null,
    image: null,
  },
  {
    id: SAMPLE_POSTS.seat,
    kind: "seat",
    product: postProduct(SAMPLE_SLUG),
    author: ADA,
    blocks: [
      { block: "role", value: "HR-compliance advisor" },
      { block: "what", value: "Tell us which policies each state requires, and check the calendar against them." },
      { block: "time", value: "A few hours a week" },
      { block: "return", value: "A share of revenue" },
    ],
    publishedAt: "2026-05-24T10:00:00.000Z",
    // Nobody has reacted, and the card shows no count at all.
    reactions: NO_REACTIONS,
    commentCount: 0,
    threadId: null,
    ask: null,
    image: null,
  },
];

/** The page after the first: two more, and the last. */
const PRODUCT_POSTS_PAGE_TWO = [
  {
    id: POST_ID(5),
    kind: "feature",
    product: postProduct(CARDS[2].slug),
    author: { handle: "person-01", displayName: "Person 1" },
    blocks: [
      { block: "feature", value: "Exports" },
      { block: "what", value: "Everything you have entered, as one CSV file." },
      { block: "try", value: `https://example.com/${CARDS[2].slug}` },
    ],
    publishedAt: "2026-05-22T10:00:00.000Z",
    reactions: { ...NO_REACTIONS, useful: 1 },
    commentCount: 0,
    threadId: null,
    ask: null,
    image: null,
  },
  {
    id: POST_ID(6),
    kind: "idea",
    product: postProduct(CARDS[4].slug),
    author: { handle: "person-02", displayName: null },
    blocks: [
      { block: "problem", value: "Nobody can tell which of their job adverts break the new salary-range rules." },
      { block: "who", value: "recruiters hiring across states" },
    ],
    publishedAt: "2026-05-21T10:00:00.000Z",
    reactions: NO_REACTIONS,
    commentCount: 0,
    threadId: null,
    ask: null,
    image: null,
  },
];

const ALL_PRODUCT_POSTS = [...PRODUCT_POSTS, ...PRODUCT_POSTS_PAGE_TWO];

/** The thread under the sample post: a comment and a reply (`LAUNCH_POSTS`). */
const POST_THREAD = {
  id: SAMPLE_POST_THREAD,
  tag: "launch",
  title: `Feature shipped on ${SAMPLE_SLUG}`,
  authorHandle: SAMPLE_HANDLE,
  authorName: "Ada Lovelace",
  state: "open",
  createdAt: "2026-05-30T10:00:00.000Z",
  lastPostAt: "2026-05-30T12:00:00.000Z",
  postCount: 2,
};

/** A post as its crew sees it. Exactly CREW_PRODUCT_POST_KEYS. */
const crewPost = (post, extra = {}) => ({
  id: post.id,
  kind: post.kind,
  state: "published",
  blocks: post.blocks,
  publishedAt: post.publishedAt,
  milestoneId: null,
  roleOpeningId: null,
  askId: null,
  threadId: post.threadId,
  image: null,
  createdAt: post.publishedAt,
  updatedAt: post.publishedAt,
  ...extra,
});

/** The draft core prepared when `AS4` was marked for shipping: it waits on
 *  the crew, and is in no public read. */
const DRAFT_POST = {
  id: SAMPLE_DRAFT_POST,
  kind: "feature",
  state: "draft",
  blocks: [
    { block: "feature", value: "Team seats" },
    { block: "try", value: `https://example.com/${SAMPLE_SLUG}` },
    { block: "milestone", value: "AS4" },
  ],
  publishedAt: null,
  milestoneId: MILESTONE_ID(4),
  roleOpeningId: null,
  askId: null,
  image: null,
  threadId: null,
  createdAt: EARLIER,
  updatedAt: EARLIER,
};

const CREW_POSTS = [DRAFT_POST, ...PRODUCT_POSTS.filter((p) => p.product.slug === SAMPLE_SLUG).map((p) => crewPost(p))];

/** `GET …/needs-you`: one pending seat request, one draft. The request is
 *  decided on Orunbase (`requestRef`), never here. */
const NEEDS_YOU = {
  requests: [
    {
      id: SAMPLE_SEAT_REQUEST,
      roleOpeningId: "opr_00000000000000000000000000000002",
      roleTitle: "Frontend contributor",
      requestRef: "jrq_000000000000000000000001",
      requester: { handle: "person-01", displayName: "Person 1" },
      createdAt: EARLIER,
    },
  ],
  drafts: [DRAFT_POST],
  // OPR-4 — a private thread the crew has not had the last word in: who
  // started it and when. No title: the key set has nowhere to put one.
  threads: [{ id: SAMPLE_PRIVATE_THREAD, authorHandle: null, authorName: "Lin Park", createdAt: EARLIER }],
};

/** `GET /v1/openproduct/me/following`. */
const FOLLOWING = {
  products: [CARDS[0], CARDS[1], CARDS[2]].map((c) => ({
    slug: c.slug,
    name: c.slug,
    stage: c.stage,
    tagline: c.tagline,
    logo: c.thumbnail,
  })),
  people: [{ handle: "person-01", displayName: "Person 1" }],
};

/** RD-1 — a poll the sample product runs, beside its two asks. */
export const SAMPLE_POLL = "ask_00000000000000000000000000000003";
const helpProduct = (slug) => {
  const c = CARDS.find((x) => x.slug === slug) ?? CARDS[0];
  return { slug: c.slug, name: c.slug, stage: c.stage, tagline: c.tagline, logo: c.thumbnail };
};
const helpOfAsk = (slug, ask, extra = {}) => ({
  id: ask.id,
  kind: "ask",
  product: helpProduct(slug),
  title: ask.title,
  tag: ask.tag,
  timeLabel: ask.timeLabel,
  description: ask.description,
  crewGets: ask.crewGets,
  helperGets: ask.helperGets,
  audience: ask.audience,
  slots: ask.slots,
  prompt1: ask.prompt1,
  prompt2: ask.prompt2,
  asksRating: ask.asksRating,
  replies: ask.replies,
  poll: null,
  joinLinkRef: null,
  threadId: null,
  commentCount: 0,
  at: ask.openedAt,
  ...extra,
});

/** RD-3 — everything open to help with, newest first. Exactly HELP_ITEM_KEYS,
 *  each: the sample's asks, one poll, and the open seats. */
const HELP_ITEMS = [
  helpOfAsk(SAMPLE_SLUG, SAMPLE_ASKS[1]),
  helpOfAsk(SAMPLE_SLUG, SAMPLE_ASKS[0]),
  helpOfAsk(
    CARDS[2].slug,
    { ...SAMPLE_ASKS[0], id: SAMPLE_POLL, title: "Which importer do you need first?", tag: "product", timeLabel: "1 min", description: null, prompt1: "Which one, and why?", prompt2: null, asksRating: false, replies: { kind: "open" }, openedAt: "2026-05-27T10:00:00.000Z" },
    { kind: "poll", poll: { choices: ["Linear", "GitHub issues", "A CSV file"], votes: 3 } },
  ),
  ...CARDS.filter((c) => c.roleOpeningCount > 0)
    .slice(0, 3)
    .map((c) => ({
      id: c.slug === REQUESTED_SEAT_SLUG ? SAMPLE_REQUESTED_OPENING : c.slug === SAMPLE_SLUG ? SAMPLE_OPENING : `opr_${"0".repeat(29)}${c.slug.slice(-2)}f`,
      kind: "seat",
      product: helpProduct(c.slug),
      title: "Frontend contributor",
      tag: null,
      timeLabel: "A few hours a week",
      description: "Help with the directory surface.",
      crewGets: null,
      helperGets: null,
      audience: "one",
      slots: 1,
      prompt1: null,
      prompt2: null,
      asksRating: false,
      replies: { kind: "open" },
      poll: null,
      joinLinkRef: "join_000000000000000000000001",
      threadId: null,
      commentCount: 0,
      at: EARLIER,
    })),
];

/** RD-2 — Home's two pages, in the order core would write them: help on one
 *  card in four at most, and never two of one product side by side where
 *  there is another to put between. */
const homePage = (cursor) => {
  const post = (p) => ({ type: "post", post: p });
  const help = (h) => ({ type: "help", help: h });
  if (cursor === null) {
    const [feature, version, idea] = PRODUCT_POSTS;
    return { items: [post(feature), help(HELP_ITEMS[2]), post(idea), post(version)], next: POSTS_PAGE_TWO_CURSOR, heldHelp: 0 };
  }
  if (cursor === POSTS_PAGE_TWO_CURSOR) return { items: PRODUCT_POSTS_PAGE_TWO.map(post), next: null, heldHelp: 5 };
  return { __status: 422, error: { code: "validation_failed", message: "Not a position this feed issued" } };
};

const postsPage = (posts, cursor) => {
  if (cursor === null) return { posts: posts.slice(0, PRODUCT_POSTS.length), next: posts.length > PRODUCT_POSTS.length ? POSTS_PAGE_TWO_CURSOR : null };
  if (cursor === POSTS_PAGE_TWO_CURSOR) return { posts: posts.slice(PRODUCT_POSTS.length), next: null };
  return { __status: 422, error: { code: "validation_failed", message: "Not a position this feed issued" } };
};

/** `CREW_SLUG` as its maintainer reads it: the studio listing's shape, for a
 *  listing that is PUBLISHED (the studio's own sample is a draft). */
function crewMaintainerProfile() {
  return {
    ...MAINTAINER_PROFILE,
    id: CREW_PROFILE,
    slug: CREW_SLUG,
    visibility: "public",
    tagline: CARDS[0].tagline,
    stack: CARDS[0].stack,
    stackCanonical: CARDS[0].stackCanonical,
    repoVisibility: "public",
    repoLicence: "MIT",
    repoCheckedAt: EARLIER,
    reviewedAt: EARLIER,
    publishedAt: EARLIER,
    maintainers: MAINTAINERS,
    roleOpenings: [{ id: SAMPLE_OPENING, title: "Frontend contributor", status: "open" }],
  };
}

// ─── SC-3 — the crew and its roles ─────────────────────────────────────────
//
// The board's crew (`Crew`): 128 people — the walker (Ada) and an Orunbase
// admin lead it (the admin LOCKED: changed only on Orunbase), twelve
// maintainers, and members after them, many from seats. Enough for Show more
// to page twice and the counts to read like the board's.
const CREW_ROLE_RANK = { lead: 0, maintainer: 1, member: 2 };
export const CREW_PEOPLE = [
  { subjectId: "sub_000000000000000000000001", role: "lead", locked: false, source: "creator", name: "Ada Lovelace", handle: SAMPLE_HANDLE },
  { subjectId: "sub_000000000000000000000a01", role: "lead", locked: true, source: "orunbase", name: "Orunbase admin", handle: null },
  ...Array.from({ length: 12 }, (_, i) => ({
    subjectId: `sub_0000000000000000000${String(i + 100).padStart(5, "0")}`,
    role: "maintainer",
    locked: false,
    source: "creator",
    name: i === 0 ? "Grace Hopper" : `Maintainer ${String(i).padStart(2, "0")}`,
    handle: null,
  })),
  ...Array.from({ length: 114 }, (_, i) => ({
    subjectId: `sub_0000000000000000000${String(i + 200).padStart(5, "0")}`,
    role: "member",
    locked: false,
    source: i % 3 === 0 ? "seat" : "creator",
    name: `Member ${String(i + 1).padStart(3, "0")}`,
    handle: null,
  })),
];

/** `GET …/crew?q=&role=&cursor=` and the two role writes, as core answers. */
function crewRolesAnswer(rest, req, search) {
  const method = req.method ?? "GET";
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const counts = { lead: 0, maintainer: 0, member: 0 };
  for (const person of CREW_PEOPLE) counts[person.role] += 1;
  if (rest === "/crew" && method === "GET") {
    const query = new URLSearchParams(search ?? "");
    const q = (query.get("q") ?? "").trim().toLowerCase();
    const role = query.get("role");
    const offset = Number(/^o(\d{1,6})$/.exec(query.get("cursor") ?? "")?.[1] ?? 0);
    const matching = CREW_PEOPLE.filter(
      (p) => (!q || p.name.toLowerCase().includes(q)) && (!(role in CREW_ROLE_RANK) || p.role === role),
    ).sort((a, b) => CREW_ROLE_RANK[a.role] - CREW_ROLE_RANK[b.role]);
    const page = matching.slice(offset, offset + 30);
    return {
      people: page,
      counts,
      total: CREW_PEOPLE.length,
      matching: matching.length,
      next: offset + page.length < matching.length ? `o${offset + page.length}` : null,
    };
  }
  if (method !== "PUT") return undefined;
  const changes = rest === "/crew" ? (Array.isArray(body.changes) ? body.changes : []) : [{ subjectId: decodeURIComponent(rest.slice("/crew/".length)), role: body.role }];
  const changed = [];
  const refused = {};
  for (const change of changes) {
    const person = CREW_PEOPLE.find((p) => p.subjectId === change.subjectId);
    if (!person) refused[`changes.${change.subjectId}`] = ["They are no longer on the crew"];
    else if (person.locked) refused[`changes.${change.subjectId}`] = ["Changed only on Orunbase"];
    else if (person.role !== change.role) changed.push({ subjectId: person.subjectId, from: person.role, to: change.role });
  }
  // Answered as core would; nothing is stored, so a walk can save twice.
  return { changed, counts, refused };
}

/** The crew routes of `CREW_SLUG`, answered for the signed-in walker. Writes
 *  are answered with what core would send back; nothing here is stored. */
function crewAnswer(rest, req, search) {
  const method = req.method ?? "GET";
  const body = req.body && typeof req.body === "object" ? req.body : {};
  if (rest === "/crew" || rest.startsWith("/crew/")) return crewRolesAnswer(rest, req, search);
  // SC-4 — the crew's Orunbase card: in sync, the crew, the stage deploy;
  // nothing in production yet. Exactly ORUNBASE_SYNC_KEYS.
  if (rest === "/orunbase") {
    if (method !== "GET") return undefined;
    return { linked: true, syncedAt: EARLIER, crew: CREW_PEOPLE.length, stage: STAGE_DEPLOY, production: null, workspaceRef: CREW_ORG };
  }
  const milestones = CREW_MILESTONES_FOR(CREW_SLUG);
  const stage = CARDS[0].stage;
  // SC-2 — Change stage. Answered as core would for a step it accepted;
  // the rule itself is the contract's, held by the web and core suites.
  if (rest === "/stage") {
    if (method !== "PUT") return undefined;
    return { stage: typeof body.to === "string" ? body.to : stage, milestone: null, posted: false };
  }
  if (rest === "") {
    if (method === "PATCH") {
      return { profile: { id: CREW_PROFILE, slug: typeof body.slug === "string" ? body.slug : CREW_SLUG, tryUrl: body.tryUrl ?? `https://example.com/${CREW_SLUG}`, tagline: body.tagline ?? CARDS[0].tagline } };
    }
    // The maintainer's own read of a PUBLISHED listing: what the listing's
    // base address forwards on (`/studio/{org}/{profile}` → `/{slug}`), and
    // what its settings pages draw.
    return { profile: crewMaintainerProfile(), capabilities: { canReview: false } };
  }
  // The settings pages' other reads, answered empty: a published listing
  // with no media rows, no launches and no threads of its own.
  if (rest === "/threads") return { threads: [], slug: CREW_SLUG };
  if (rest === "/media") return { media: [] };
  if (rest === "/launches") {
    return {
      launches: [],
      slug: CREW_SLUG,
      eligibility: { isPublished: true, hasScheduled: false, lastLaunchedAt: null, consumedVersions: [] },
      policy: { cooldownDays: 14, maxLeadDays: 30, minLeadMinutes: 15 },
    };
  }
  if (rest === "/needs-you") return { needsYou: NEEDS_YOU };
  // Seats are role openings. Opening one prepares its draft Help wanted post.
  const seat = /^\/role-openings(?:\/(opr_[0-9a-f]{32}))?$/.exec(rest);
  if (seat) {
    if (method === "DELETE") return seat[1] ? { deleted: true } : undefined;
    if (method !== "POST" && method !== "PUT") return undefined;
    if (typeof body.title !== "string" || body.title.trim().length === 0) {
      return { __status: 422, error: { code: "validation_failed", message: "Validation failed", details: { fields: { title: ["1–120 characters"] } } } };
    }
    return {
      roleOpening: {
        id: seat[1] ?? "opr_00000000000000000000000000000009",
        title: body.title.trim(),
        description: typeof body.description === "string" ? body.description : null,
        commitment: typeof body.commitment === "string" ? body.commitment : null,
        status: typeof body.status === "string" ? body.status : "open",
        joinLinkRef: "join_000000000000000000000001",
      },
      offeredPostId: seat[1] ? null : SAMPLE_DRAFT_POST,
    };
  }
  if (rest === "/product-posts") {
    if (method === "POST") {
      return { post: { ...DRAFT_POST, id: POST_ID(91), kind: body.kind ?? "feature", blocks: Array.isArray(body.blocks) ? body.blocks : [], milestoneId: null } };
    }
    return { posts: CREW_POSTS };
  }
  const post = /^\/product-posts\/(ppo_[0-9a-f]{32})(\/publish)?$/.exec(rest);
  if (post) {
    const found = CREW_POSTS.find((p) => p.id === post[1]) ?? (post[1] === POST_ID(91) ? { ...DRAFT_POST, id: POST_ID(91) } : null);
    if (!found) return null;
    if (method === "DELETE") return { removed: true };
    const blocks = Array.isArray(body.blocks) ? body.blocks : found.blocks;
    if (post[2]) return { post: { ...found, blocks, state: "published", publishedAt: NOW, updatedAt: NOW } };
    return { post: { ...found, blocks, updatedAt: NOW } };
  }
  if (rest === "/milestones") {
    if (method === "POST") {
      return { milestone: { id: MILESTONE_ID(9), position: milestones.length, code: body.code ?? "AS5", title: body.title ?? "Untitled", summary: body.summary ?? null, shippedAt: null }, stage };
    }
    if (method === "PUT") {
      const order = Array.isArray(body.order) ? body.order : milestones.map((m) => m.id);
      return { milestones: order.map((id, position) => ({ ...(milestones.find((m) => m.id === id) ?? milestones[0]), id, position })), stage };
    }
    return { milestones, stage };
  }
  const milestone = /^\/milestones\/(pms_[0-9a-f]{32})(\/shipped)?$/.exec(rest);
  if (milestone) {
    const found = milestones.find((m) => m.id === milestone[1]);
    if (!found) return null;
    if (milestone[2]) {
      const shipping = method === "PUT";
      return {
        milestone: { ...found, shippedAt: shipping ? NOW : null },
        stage,
        // Shipping prepares a draft Feature shipped post; un-shipping offers none.
        offeredPost: shipping ? { ...DRAFT_POST, milestoneId: found.id } : null,
      };
    }
    if (method === "DELETE") return { deleted: true, stage };
    return { milestone: { ...found, ...(typeof body.code === "string" ? { code: body.code } : {}), ...(typeof body.title === "string" ? { title: body.title } : {}), ...("summary" in body ? { summary: body.summary } : {}) }, stage };
  }
  return undefined;
}

export const ROUTES = [
  // The archetypes come first: they are what XP4's budgets name. `/` is the
  // FEED OF POSTS since openproduct-redesign OPR-3 (it listed products
  // through OPR1; that list is `/products`, a route below). `expect` is the
  // first post's headline: neither the empty state nor the failure panel
  // carries one.
  { path: "/", name: "feed (posts)", archetype: true, expect: "The state re-collection calendar" },
  { path: `/${SAMPLE_SLUG}`, name: "listing (tabbed detail)", archetype: true, expect: 'id="milestones"' },
  { path: "/people", name: "contributors (card grid)", archetype: true, expect: "Ada Lovelace" },
  { path: `/people/${SAMPLE_HANDLE}`, name: "profile", archetype: true, expect: "Ada Lovelace" },
  // MP0 — the other two tabs. The launched tab IS the profile archetype above,
  // so it is budgeted; these two are walked and asserted to have rendered.
  { path: `/people/${SAMPLE_HANDLE}/upvoted`, name: "maker · upvoted", expect: "Upvoted" },
  { path: `/people/${SAMPLE_HANDLE}/comments`, name: "maker · comments", expect: "Comments" },
  // PE1 — the fourth tab, and the page before a moment.
  { path: `/people/${SAMPLE_HANDLE}/history`, name: "maker · history", expect: "Confirmed a role on" },
  { path: `/people/${SAMPLE_HANDLE}/history/2026-05-01T09%3A00%3A00.000Z`, name: "maker · history (earlier)", expect: "Confirmed a role on" },
  // Everything the epic added afterwards. The walk covers all of them; the
  // budgets hold the four above and assert only "it rendered" on these.
  { path: "/topics", name: "topics index", expect: "Products built in public, by topic" },
  // VC1 — the stack half of the audit's missing filters. Both walked, because
  // the index and one value are two different documents: the index is a grid
  // of addresses, the value page is the directory filtered.
  { path: "/stack", name: "stack index", expect: "Built with" },
  // The value page's own sentence ("12 products, most active first") went
  // with d8b10168's "stop explaining" pass, which cut the lists' meaning and
  // order footnotes; the order is still `byMostActive` and still published
  // at /docs/formulas. What proves the surface rendered now is a row: the
  // first card carries SAMPLE_STACK, and neither the empty state nor a
  // failure panel names a product.
  { path: `/stack/${SAMPLE_STACK}`, name: "one stack", expect: CARDS[0].slug },
  { path: `/topics/${SAMPLE_TOPIC}`, name: "one topic", expect: topicCard(SAMPLE_TOPIC).label },
  // OPR1 — the list's other orders are the Products page's sorts, each a
  // page at `/products/by/<order>`; their old addresses under `/builds/` are
  // `MOVED` below (as the leaderboard's ranges are, since OB7). `CARDS[0]` is
  // on all of them.
  //
  // CACHEABLE, as `/builds/{order}` was. For a few hours on the OPR1 branch
  // the sort was `?sort=`, the page read `searchParams`, and these rows (and
  // `/products`) were marked `cacheable: false` — the lane holding the fact
  // that the Products page went out `no-store`. The sort is a path now, so
  // each is one static, revalidated document again and the lane holds THAT:
  // a `no-store` on any of them fails here.
  { path: "/products/by/upvoted", name: "products · upvoted", expect: CARDS[0].slug },
  { path: "/products/by/newest", name: "products · newest", expect: CARDS[0].slug },
  // OPR1 — the header's other two sections. Help wanted is the page of open
  // seats (`/builds/roles` is in `MOVED` below): `CARDS[0]` has open roles,
  // so its name is on a ticket. Products is the board's list of cards.
  { path: "/help-wanted", name: "help wanted", expect: CARDS[0].slug },
  { path: "/products", name: "products", expect: SAMPLE_SLUG },
  // OPR-3 — the stage filter's addresses. Each is a path, so each is one
  // static, revalidated document like the sorts above: a `no-store` on any of
  // them fails here. `product-00` is on stage and `product-01` is an idea, so
  // each filtered list names the one and the filter marks itself current.
  { path: "/products/stage/on-stage", name: "products · on stage", expect: SAMPLE_SLUG },
  { path: "/products/stage/building", name: "products · building", expect: 'data-product-stage="building"' },
  { path: "/products/stage/in-production", name: "products · in production", expect: 'data-product-stage="production"' },
  { path: "/products/stage/ideas", name: "products · ideas", expect: 'data-product-stage="idea"' },
  { path: "/products/stage/ideas/by/newest", name: "products · ideas, newest", expect: 'data-product-stage="idea"' },
  { path: "/help-wanted/stage/on-stage", name: "help wanted · on stage", expect: "data-help-items" },
  { path: "/help-wanted/stage/ideas", name: "help wanted · on ideas", expect: "data-help-body" },
  // OPR-3 — a post's own page (the comment section's id proves the thread
  // drew: a 404 and a failure panel have none), and the feed's second page,
  // the document behind *Show more* (`expect` is a post only page two holds).
  { path: `/${SAMPLE_SLUG}/posts/${SAMPLE_POST}`, name: "post", expect: 'id="comments"' },
  { path: `/feed/${POSTS_PAGE_TWO_CURSOR}`, name: "feed (continued)", expect: CARDS[2].slug },
  // OPR-3 — a built product's tabs are routes of their own, each a cached
  // document (`/{slug}` itself, the About tab since 2026-12-01, is the
  // archetype above); and
  // an idea product draws the other page at the same kind of address.
  // `expect` is a mark only that view draws: the milestones' "N of M
  // shipped", the open seats' anchor, the conversation's anchor, the note.
  { path: `/${SAMPLE_SLUG}/updates`, name: "product · updates", expect: "data-update" },
  // AK-1 — the Asks tab: the asks' own card.
  { path: `/${SAMPLE_SLUG}/asks`, name: "product · asks", expect: 'id="asks"' },
  { path: `/${SAMPLE_SLUG}/crew`, name: "product · crew", expect: 'id="people-wanted"' },
  { path: `/${SAMPLE_SLUG}/talk`, name: "product · talk", expect: 'id="discussion"' },
  // An idea draws the one layout every stage draws (2026-12-02).
  { path: `/${SAMPLE_IDEA_SLUG}`, name: "product (an idea)", expect: "data-hero-stage" },
  // QE2 — every public address is walked. These had none of the three lanes
  // over them: HB2's year, PP3's pricing pages, FO1's forum and its two
  // variants, FO2's listing forum. A public route the axe pass does not
  // visit is a ramp nobody has read a contrast figure from.
  { path: "/pricing", name: "pricing index", expect: "Pricing" },
  { path: `/pricing/${PRICINGS[0]}`, name: "one pricing", expect: CARDS[0].slug },
  { path: "/threads", name: "forum index (latest)", expect: "Threads" },
  { path: "/threads/replied", name: "forum index (most replied)", expect: "Threads" },
  { path: `/threads/tag/${THREAD.tag}`, name: "forum index (one category)", expect: "How do I run this locally?" },
  { path: `/${SAMPLE_SLUG}/forum`, name: "listing forum", expect: "How do I run this locally?" },
  { path: `/launches/${SAMPLE_DAY}`, name: "launch board", expect: CARDS[0].slug },
  { path: "/collections", name: "collections index", expect: "Worth a look" },
  { path: `/collections/${SAMPLE_COLLECTION}`, name: "collection", expect: "Worth a look" },
  { path: "/digest", name: "digest archive", expect: SAMPLE_WEEK },
  { path: `/digest/${SAMPLE_WEEK}`, name: "digest week", expect: CARDS[0].slug },
  { path: `/threads/${SAMPLE_THREAD}`, name: "thread", expect: "How do I run this locally?" },
  { path: "/transparency", name: "transparency report", expect: "11" },
  { path: "/blog", name: "blog index", expect: "Guides for building in public" },
  { path: "/about", name: "about page", expect: "What is openproduct?" },
  { path: "/privacy", name: "privacy page", expect: "What stays private" },
  { path: "/blog/where-to-launch-a-side-project", name: "blog guide", expect: "Where to launch a side project" },
  { path: "/docs", name: "API docs", expect: "openproduct" },
  { path: "/docs/formulas", name: "published formulas", expect: "openproduct" },
  { path: "/docs/checks", name: "published checks", expect: "openproduct" },
  // CS0 — the API's changelog and policy: a static page from the contract.
  { path: "/docs/api", name: "API changelog", expect: "Additive forever" },
  // OO4 — the runbook: one page per degraded state, from the contract.
  { path: "/docs/runbook", name: "runbook", expect: "When a promise breaks" },
  // OPR-3 — how posting works, generated from the block catalogue: the
  // attribute is on the grid of templates, which a failure page has none of.
  { path: "/docs/posting", name: "posting spec", expect: "data-posting-templates" },
  // MC8 (openproduct-mcp) — connecting an agent, rendered from the registry.
  { path: "/docs/mcp", name: "mcp docs", expect: "data-mcp-tool" },
  // SB0 — the design's address. The old one, `/create`, is in `MOVED` below:
  // it has no bytes to budget and no headings to check, so it is not walked
  // like a page — but its STATUS is checked, because the first attempt at this
  // move shipped a route module that Next prerendered and production answered
  // `200` with an empty body.
  { path: "/submit", name: "list your product", expect: "openproduct" },
  // SR0 — the search results page. Walked WITH A QUERY, because the bare
  // address is a form and an explanation and the interesting page is the one
  // with three sections in it.
  //
  // `cacheable: false` is an INVERSION, not an opt-out: the lane asserts this
  // route DOES go out `no-store`, so a future change that made it cacheable
  // would fail here rather than pass quietly. A page reading `searchParams` is
  // dynamic by construction, and a `revalidate` on it would be accepted,
  // ignored and mean nothing — the same defect this lane already catches,
  // wearing the opposite mask.
  {
    path: `/search?q=${SAMPLE_SLUG}`,
    name: "search results",
    expect: SAMPLE_SLUG,
    cacheable: false,
  },
];

/**
 * Addresses that MOVED, and the status a reader must be given (SB0).
 *
 * These are not routes — there is no page, no markup and nothing to budget.
 * What matters about them is the one thing a page walk never looks at: the
 * status line. SB0 moved `/create` to `/submit` and its first attempt built
 * the redirect as a route module whose whole body was `permanentRedirect`.
 * Next prerendered it, so what deployed was an RSC payload the CLIENT router
 * follows: a browser still arrived at `/submit`, and `curl -I` against
 * production got `HTTP/2 200`, an empty document and `s-maxage=31536000`.
 *
 * Every test agreed with every other test and none of them agreed with the
 * deploy, because they all read source or hit a local server and NONE of them
 * had an opinion about a status code. This list is that opinion, asserted
 * against a real request to the built server.
 */
export const MOVED = [
  { from: "/create", to: "/submit", status: 308 },
  // The board index was one more address for the launches; it is a
  // `redirects()` entry to `/`, issued at the edge for the reason `/create`
  // is. (`/products` was the other; it is a page again since OPR1.)
  { from: "/launches", to: "/", status: 308 },
  // OB7 (#1875) — the leaderboard and every range of it are Upvoted now;
  // OPR1 — and Upvoted is a sort of the Products page, reached in ONE hop.
  { from: "/leaderboard", to: "/products/by/upvoted", status: 308 },
  { from: "/leaderboard/month", to: "/products/by/upvoted", status: 308 },
  // openproduct-redesign OPR1 — the list's orders: Roles is the Help wanted
  // section, the other two are sorts of the Products page. All three are
  // `redirects()` entries; no route is left under `/builds/`.
  { from: "/builds/roles", to: "/help-wanted", status: 308 },
  { from: "/builds/upvoted", to: "/products/by/upvoted", status: 308 },
  { from: "/builds/newest", to: "/products/by/newest", status: 308 },
  // OPR1 — the sort was `?sort=` for a few hours (and design.md was written
  // with that form); the query form arrives at the path, from the edge.
  //
  // THE QUERY RIDES ALONG, and that is Next, not a choice: a `redirects()`
  // entry carries the request's query string onto its destination and offers
  // no way to drop it. It is harmless — the page at the path is static and
  // reads no query, and its canonical is the bare path — and it is pinned
  // here as it is, so the day Next stops doing it this row says so.
  { from: "/products?sort=upvoted", to: "/products/by/upvoted?sort=upvoted", status: 308 },
  { from: "/products?sort=newest", to: "/products/by/newest?sort=newest", status: 308 },
  { from: "/me/notifications", to: "/activity", status: 308 },
  // …and the two lists under `/me` that became sections of it.
  { from: "/me/saved", to: "/me?section=saved", status: 308 },
  { from: "/me/applications", to: "/me?section=seats", status: 308 },
  // OPR-3 — the studio's landing was the list of your listings; that list is
  // "Your products" on `/me`. A route handler answers the 308 itself
  // (`studio/route.ts`), signed in or out. A listing's own settings and the
  // moderation pages did not move.
  { from: "/studio", to: "/me", status: 308 },
];

/**
 * Addresses that DO NOT EXIST, and the status a reader must be given (R11).
 *
 * The same opinion as `MOVED` above, pointed at the other end of the range —
 * and it is here because SB0's lesson turned out to have a second instance
 * nobody had looked for. `MOVED` covers exactly one path. The archetype that
 * every miss lands on had no assertion at all, and every one of these
 * answered `200 OK` with the not-found page in the body: indexable by a
 * crawler, cacheable at the edge for 60s plus 240 of stale-while-revalidate,
 * and flatly contradicting TS3's *"unknown, unpublished and unreachable all
 * land here"*.
 *
 * THE CAUSE WAS A `loading.tsx`, which is why no amount of reading the source
 * would have found it. `notFound()` is called correctly in every one of these
 * routes; a Suspense boundary above it means the response is already
 * committed with a 200 by the time it runs, so the body swaps and the status
 * cannot. See `[slug]/page.tsx` for the rule that came out of it.
 *
 * `/zzz-no-such-route/zzz` IS THE CONTROL. It is not a route at all, so
 * Next's own router answers it and it was always 404 — which is what made the
 * other rows look normal. A list without it would pass on an app that had
 * lost the ability to 404 anything. (It was `/products/zzz` until OS1 made
 * `/products/{cursor}` a route; that address is now a real probe below — a
 * cursor the directory did not issue — and CI caught the page answering it
 * with a 200 and a panel before the row was moved.)
 */
export const ABSENT = [
  { path: "/zzz-no-such-product", why: "an unknown product slug" },
  { path: "/@zzz-nobody", why: "an unclaimed handle, through the XP1 rewrite" },
  { path: "/people/zzz-nobody", why: "the handle route the rewrite lands on" },
  { path: "/people/zzz-nobody/launched", why: "a tab under an unclaimed handle" },
  { path: "/threads/thr_000000000000000000000000", why: "a discussion that never was" },
  { path: "/digest/1999-w01", why: "a week the product did not exist" },
  { path: "/products/zzz-not-a-route", why: "OS1 — a cursor the directory did not issue: refused, and refused is 404" },
  { path: "/zzz-no-such-route/zzz", why: "THE CONTROL — no route at all, so Next's own router answers" },
  { path: "/builds/zzz-not-an-order", why: "OPR1 — a segment under /builds/ that was never an order: the site's own 404, not a handler's plain text" },
  { path: "/products/by/zzz-not-an-order", why: "OPR1 — an order the Products page never published: no page, rather than the default list under a second address" },
  { path: "/products/by/most-active", why: "OPR1 — the default order lives at /products and nowhere else" },
  { path: "/products/by", why: "OPR1 — the stem of the sorted pages is not a cursor: refused by name" },
  { path: "/products/stage", why: "OPR-3 — the stem of the stage filter is not a cursor: refused by name" },
  { path: "/products/stage/zzz-not-a-stage", why: "OPR-3 — a stage that does not exist: no page, rather than the whole list under a second address" },
  { path: "/products/stage/idea", why: "OPR-3 — the ideas live at /products/stage/ideas and nowhere else" },
  { path: "/help-wanted/stage/zzz-not-a-stage", why: "OPR-3 — Help wanted's filter has its stages; anything else is no page" },
  { path: "/products/stage/shipping", why: "SC-2 — the shipping stage is retired: its old address is no page" },
];

/** The reads, keyed by the path the web app asks for. */
// ─── IN1 — the one listing the studio walk edits ────────────────────────────
//
// Mutable on purpose (see `answer`). The stack starts populated because the
// property under test is that it SURVIVES a save made on another step.
export const STUDIO_ORG = "acme";
export const STUDIO_PROFILE = "prf_000000000000000000000001";
/** MC1 — the MCP client the consent walk is for, and where it returns. */
export const FIXTURE_OAUTH_CLIENT = "ocl_fixtureclient";
export const FIXTURE_OAUTH_REDIRECT = "https://client.example/cb";

// OPR-3 — a listing's base address forwards. Signed out (which is how
// `MOVED` is asked) nobody can be told whether the listing is published, so
// the answer is its settings page, which then asks for a sign-in. A 307: the
// destination depends on the listing's state today, so it is never one a
// browser may keep. (Signed in, a published listing goes to `/{slug}` — the
// authed lane holds that half.) Pushed here because the ids are declared
// after `MOVED` is.
MOVED.push({
  from: `/studio/${STUDIO_ORG}/${STUDIO_PROFILE}`,
  to: `/studio/${STUDIO_ORG}/${STUDIO_PROFILE}/settings`,
  status: 307,
});
// OPR-4 — a listing's discussions address forwards too: to Talk when the
// listing is published, and (signed out, as `MOVED` asks) to the Discussions
// card on its settings page.
MOVED.push({
  from: `/studio/${STUDIO_ORG}/${STUDIO_PROFILE}/discussions`,
  // (The lane compares the path and the query; the `#discussions` the
  // forward carries is the browser's to keep.)
  to: `/studio/${STUDIO_ORG}/${STUDIO_PROFILE}/settings`,
  status: 307,
});
/** The subject the signed-in lanes walk as. Not an identity anybody minted —
 *  a fixture value the fixture gateway answers for. */
export const WALK_SUBJECT = "sub_000000000000000000000001";

/**
 * The `op_session` cookie the signed-in lanes carry (IN1's approach, proved by
 * `studio.mjs`): the cookie is not the authority — the gateway is — and the
 * fixture gateway answers the bearer inside it. One helper, so the studio walk
 * and OV4's authenticated walk sign in the same way.
 */
export function sessionCookie(base, who = { subjectId: WALK_SUBJECT, accessToken: "tok_walk", displayName: "Ada Lovelace" }) {
  const value = Buffer.from(
    JSON.stringify({
      subjectId: who.subjectId,
      accessToken: who.accessToken,
      displayName: who.displayName,
      expiresAt: Date.now() + 60 * 60 * 1000,
      kind: "openproduct",
    }),
    "utf8",
  ).toString("base64url");
  const url = new URL(base);
  return ["127.0.0.1", "localhost", url.hostname].map((domain) => ({
    name: "op_session",
    value,
    domain,
    path: "/",
    httpOnly: true,
    secure: false,
  }));
}

/**
 * OV4 — EVERY AUTHENTICATED ROUTE, walked signed in. The gap the worldclass
 * epic carried from FR3 ("the studio's authenticated routes are still not
 * walked") and closed only for IN1's five steps. `expect` is a string the
 * real page renders and its "could not be loaded" panel does not, so a read
 * the fixture stopped answering fails the walk rather than passing an axe
 * run over a failure panel.
 */
export const AUTHED_ROUTES = [
  // OPR1 — `/me` is the profile and its switcher (board `Me`); the form it
  // used to be is `/me/settings`. `expect` is the section the page drew — an
  // attribute the "temporarily unavailable" state does not have.
  { path: "/me", name: "me · profile", expect: 'data-me-section="products"' },
  // The saved list and the applications are SECTIONS of `/me` now, each at
  // an address of its own. (Their old addresses, `/me/saved` and
  // `/me/applications`, are redirects and live in `MOVED` above.)
  { path: "/me?section=saved", name: "me · saved", expect: 'data-me-section="saved"' },
  { path: "/me?section=seats", name: "me · seats", expect: 'data-me-section="seats"' },
  // OPR-3 — the two sections the board draws that OPR1 had no read for: what
  // you follow, and the posts of your products that are not out yet. The
  // list's own attribute proves the read answered (a failed one says so and
  // draws no list).
  { path: "/me?section=following", name: "me · following", expect: "data-me-following" },
  { path: "/me?section=drafts", name: "me · drafts", expect: "data-me-drafts" },
  // OPR-3 — the post builder: crew-only and per-request. The walker is on the
  // crew of `CREW_SLUG`; signed out it goes through sign-in and back.
  { path: `/${CREW_SLUG}/new`, name: "post builder · new", expect: 'data-compose-kind="feature"' },
  { path: `/${CREW_SLUG}/new?draft=${SAMPLE_DRAFT_POST}`, name: "post builder · a draft", expect: "data-compose-remove-post" },
  { path: "/me/settings", name: "me · settings", expect: "Download your data" },
  // MC1 (openproduct-mcp) — Connected agents, and the consent screen an MCP
  // client sends a person to. The consent request is the fixture client's own.
  { path: "/me/settings/agents", name: "me · connected agents", expect: "New personal token" },
  { path: `/me/connect?client_id=${FIXTURE_OAUTH_CLIENT}&redirect_uri=${encodeURIComponent(FIXTURE_OAUTH_REDIRECT)}&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&scope=read%20posts&state=fixture`, name: "me · connect an agent", expect: "What it may do" },
  // OPR1 — the inbox's address is `/activity` (the old one is in `MOVED`).
  { path: "/activity", name: "activity", expect: "Mark all read" },
  // (OPR-3 — `/studio` itself is a redirect to `/me` now, and lives in
  // `MOVED`; the list it was is the first row of this table.)
  { path: "/studio/collections", name: "studio · collections", expect: "Collections" },
  { path: "/studio/reports", name: "studio · reports", expect: "Reports" },
  { path: "/studio/appeals", name: "studio · appeals", expect: "Appeals" },
  { path: "/studio/link", name: "studio · link a project", expect: "Link a project" },
  // OPR-3 — the listing's overview is its settings page now. The base
  // address forwards (a route handler): a draft here, a published listing
  // to its product page; `MOVED` holds the signed-out answer.
  { path: `/studio/${STUDIO_ORG}/${STUDIO_PROFILE}/settings`, name: "studio · listing settings", expect: "Listing steps" },
  // (OPR-4 — the listing's discussions page forwards to Talk, and lives in
  // `MOVED`; its Discussions card is drawn on the settings page above.)
  { path: `/studio/${STUDIO_ORG}/${STUDIO_PROFILE}/details`, name: "studio · details", expect: "Listing steps" },
  { path: `/studio/${STUDIO_ORG}/${STUDIO_PROFILE}/media`, name: "studio · media", expect: "Listing steps" },
  { path: `/studio/${STUDIO_ORG}/${STUDIO_PROFILE}/topics`, name: "studio · topics", expect: "Listing steps" },
  { path: `/studio/${STUDIO_ORG}/${STUDIO_PROFILE}/people`, name: "studio · people", expect: "Listing steps" },
  { path: `/studio/${STUDIO_ORG}/${STUDIO_PROFILE}/launches`, name: "studio · schedule", expect: "Listing steps" },
];
const KNOWN_STACK = ["typescript", "cloudflare", "postgres", "react"];
export const MAINTAINER_PROFILE = {
  id: STUDIO_PROFILE,
  projectId: "prj_000000000000000000000001",
  slug: "kettleworks",
  visibility: "draft",
  tagline: null,
  pitch: "A kettle that knows when to stop.",
  pitchDigest: null,
  stack: [],
  stackCanonical: [],
  category: "developer-tools",
  hosting: "self-hosted",
  repoUrl: "https://github.com/acme/kettleworks",
  liveUrl: null,
  repoVisibility: null,
  repoLicence: null,
  repoCheckedAt: null,
  // IN2 — nothing observed until the walk presses Check.
  repoName: null,
  repoDescription: null,
  repoTopics: null,
  reviewedAt: null,
  publishedAt: null,
  components: null,
  createdAt: "2026-05-01T00:00:00.000Z",
  updatedAt: "2026-05-20T09:00:00.000Z",
  maintainers: [
    { subjectId: "sub_000000000000000000000001", displayName: "Ada Lovelace", roleLabel: "maintainer", handle: "ada" },
  ],
  roleOpenings: [{ id: "rop_1", title: "Rust reviewer", status: "open" }],
  workspaceLinkedAt: "2026-05-01T00:00:00.000Z",
};

/** MD2 — the maintainer's rows. Mutable like MAINTAINER_PROFILE: the studio
 *  walk uploads one and expects to see it, then removes it. */
export const STUDIO_MEDIA = [];

/** The overlay's OPR-3 keys, bounded by the request's own parameters. */
function overlayExtras(search, token) {
  const query = new URLSearchParams(search ?? "");
  const asked = (name) => (query.get(name) ?? "").split(",").filter((v) => v.length > 0);
  // OPR-4 — the two other walkers (`tok_reader`, `tok_third`) are signed in
  // and on NO crew: that is the whole of what they are for.
  const onCrew = token !== READER_TOKEN && token !== THIRD_TOKEN;
  return {
    reactions: asked("productPosts").includes(SAMPLE_REACTED_POST) ? { [SAMPLE_REACTED_POST]: "curious" } : {},
    // SC-3 — Ada is the crew's Lead: the Edit crew lane is hers.
    crew: onCrew && asked("ids").includes(CREW_SLUG) ? [{ slug: CREW_SLUG, org: CREW_ORG, profile: CREW_PROFILE, role: "lead" }] : [],
    requestedOpenings: asked("openings").filter((id) => id === SAMPLE_REQUESTED_OPENING),
    // 2026-12-01 — which asked-about comments are the walker's own: none of
    // the sample comments are, so no Edit or Delete draws.
    myPosts: [],
    // AK-1 — the walker has replied to no ask: every row says "Help with this".
    askReplies: [],
    // RD-1 — and has voted in no poll, so every one shows only its count.
    polls: [],
  };
}

function answer(pathname, search, req = { method: "GET", body: undefined }) {
  const P = "/v1/public/openproduct";

  // LI3/LI4 — `/docs/checks` reads the gateway's own liveness document for the
  // sweep block and the ingestion budget. Answered here because the budgets
  // lane requires every read a page makes to be answered by this fixture,
  // and a page rendering "could not be asked" is a page the lane never saw.
  // Seven phases, all healthy, at the fixture's fixed instant; the outward
  // phase unauthenticated, which is what every environment reports today.
  if (pathname === "/health") {
    const phases = ["catalogue", "searchIndex", "integrity", "defence", "board", "digest", "snapshots"];
    const staleAfter = { catalogue: 1800, searchIndex: 1800, integrity: 10800, defence: 64800, board: 1800, digest: 1800, snapshots: 259200 };
    return {
      status: "ok",
      // OO3 — which build is answering; the page shows it under the heading.
      build: { version: "f1x7u2e0-0000-4000-8000-00000000f1x7", deployedAt: NOW, tag: null },
      checks: {
        sweep: {
          reachable: true,
          healthy: true,
          phases: phases.map((phase) => ({
            phase,
            lastRunAt: NOW,
            ageSeconds: 60,
            staleAfterSeconds: staleAfter[phase],
            healthy: true,
            reason: null,
            error: null,
            errorAt: null,
          })),
        },
        ingestion: { authenticated: false, maxSourcesPerRun: 25, unauthenticatedReadsPerHour: 60 },
        // MD4 — captures are off in the corpus, and the page says so.
        screenshots: { configured: false, maxPerRun: 5, refreshAfterDays: 7, withdrawnAfterDays: 30 },
      },
    };
  }

  // THE OVERLAY (XP2), answered because the SIGNED-IN passes ask for it.
  //
  // This fixture is the public plane and nothing else, which is right for a
  // lane that measures public documents. But two checks here drive a browser
  // carrying a session the app really accepts — the I6 byte-identity pass and
  // OPP9's signed-in CLS budget — and a signed-in page fetches its overlay.
  //
  // Left unmocked it answered 502, the overlay never landed, and the signed-in
  // CLS budget measured a page nothing had personalised: 0.0000 on every
  // route, passing while `/me` was really shifting 0.101. A budget that
  // cannot fail is worse than no budget, and §5's "every read was answered"
  // receipt is what said so.
  //
  // The visitor OWNS things here on purpose. An overlay that marked nothing
  // would move nothing, which is the same vacuous pass wearing a mock.
  // ─── IN1 — the studio's own endpoints, with state ────────────────────────
  //
  // The one MUTABLE thing in this fixture, and it earns that: the steps'
  // whole claim is that a save touches its own fields and leaves the rest
  // alone, and a stateless mock cannot tell a walk whether the stack it set
  // on one page survived a save on another. A PATCH here applies exactly the
  // keys it was sent, which is what the real API does and what the route
  // must not over-send.
  const profileRoot = `/v1/organizations/${STUDIO_ORG}/openproduct/profiles`;
  if (pathname === `${profileRoot}/${STUDIO_PROFILE}`) {
    if (req.method === "PATCH" && req.body && typeof req.body === "object") {
      for (const [key, value] of Object.entries(req.body)) {
        MAINTAINER_PROFILE[key] = value;
      }
      if (Object.prototype.hasOwnProperty.call(req.body, "stack")) {
        MAINTAINER_PROFILE.stackCanonical = MAINTAINER_PROFILE.stack.filter((t) =>
          KNOWN_STACK.includes(t),
        );
      }
    }
    return { profile: MAINTAINER_PROFILE, capabilities: { canReview: false } };
  }
  if (pathname === `${profileRoot}/${STUDIO_PROFILE}/threads`) {
    return { threads: [], slug: MAINTAINER_PROFILE.slug };
  }
  if (pathname === `${profileRoot}/${STUDIO_PROFILE}/repo-check`) {
    MAINTAINER_PROFILE.repoVisibility = "public";
    MAINTAINER_PROFILE.repoLicence = "MIT";
    MAINTAINER_PROFILE.repoCheckedAt = "2026-05-20T09:00:00.000Z";
    // IN2 — what the repository says about itself. Written into the OBSERVED
    // columns and never into `tagline` or `stack`, which is the distinction
    // the walk is there to see.
    MAINTAINER_PROFILE.repoName = "kettleworks";
    MAINTAINER_PROFILE.repoDescription = "Boils water, carefully";
    MAINTAINER_PROFILE.repoTopics = ["rust", "wasm"];
    return { profile: MAINTAINER_PROFILE, blockers: [] };
  }
  if (pathname === `${profileRoot}/${STUDIO_PROFILE}/maintainers`) {
    if (req.method !== "GET" && Array.isArray(req.body?.maintainers)) {
      MAINTAINER_PROFILE.maintainers = req.body.maintainers.map((m) => ({
        subjectId: m.subjectId,
        displayName: m.subjectId,
        roleLabel: m.roleLabel ?? null,
        handle: null,
      }));
    }
    return { profile: MAINTAINER_PROFILE };
  }
  // MD2 — the media step's three calls. The upload's body is bytes, which
  // the JSON parse above turns into `undefined`; the fields are in the query,
  // as they are at the real gateway, and the row is invented from them — the
  // fixture stands in for the gateway AND core here, so it answers the ROW.
  if (pathname === `${profileRoot}/${STUDIO_PROFILE}/media`) {
    if (req.method === "POST") {
      const q = new URLSearchParams(search);
      const kind = q.get("kind");
      const alt = q.get("alt") ?? "";
      const position = Number(q.get("position") ?? "0");
      // openproduct-studio OSD4 — a logo or a hero REPLACES the one in its
      // slot, as core's upsert does, rather than refusing a second.
      if (kind === "logo" || kind === "hero") {
        const at = STUDIO_MEDIA.findIndex((m) => m.value.kind === kind);
        if (at >= 0) STUDIO_MEDIA.splice(at, 1);
      }
      const letter = kind === "logo" ? "e" : "a";
      const row = {
        value: { id: `med_${Date.now()}_${STUDIO_MEDIA.length + 1}`, kind, ref: MEDIA_REF(letter), alt, position, ...MEDIA_OBJECTS[MEDIA_REF(letter)] },
        provenance: { class: "authored", by: "maintainer" },
      };
      STUDIO_MEDIA.push(row);
      return { media: row };
    }
    // openproduct-studio OSD6 — the gallery in the maker's order.
    if (req.method === "PUT") {
      const ids = Array.isArray(req.body?.gallery) ? req.body.gallery : [];
      for (const m of STUDIO_MEDIA) {
        if (m.value.kind === "gallery" && ids.includes(m.value.id)) m.value.position = ids.indexOf(m.value.id);
      }
      return { media: STUDIO_MEDIA.filter((m) => m.value.kind === "gallery").sort((a, b) => a.value.position - b.value.position) };
    }
    return { media: STUDIO_MEDIA };
  }
  if (pathname.startsWith(`${profileRoot}/${STUDIO_PROFILE}/media/`)) {
    const id = pathname.slice(`${profileRoot}/${STUDIO_PROFILE}/media/`.length);
    const at = STUDIO_MEDIA.findIndex((m) => m.value.id === id);
    if (at < 0) return null;
    // openproduct-studio OSD6 — the words under a picture, changed in place.
    if (req.method === "PATCH") {
      STUDIO_MEDIA[at].value.alt = String(req.body?.alt ?? STUDIO_MEDIA[at].value.alt);
      return { media: STUDIO_MEDIA[at] };
    }
    if (req.method === "DELETE") STUDIO_MEDIA.splice(at, 1);
    return { removed: true };
  }
  if (pathname.startsWith(`${profileRoot}/${STUDIO_PROFILE}/openings`)) {
    return { profile: MAINTAINER_PROFILE };
  }
  // The fifth step. It reads its whole world in one call — the list AND the
  // eligibility — so that the form and the rule it is held to cannot skew.
  if (pathname === `${profileRoot}/${STUDIO_PROFILE}/launches`) {
    return {
      launches: [],
      slug: MAINTAINER_PROFILE.slug,
      eligibility: {
        isPublished: MAINTAINER_PROFILE.visibility === "public",
        hasScheduled: false,
        lastLaunchedAt: null,
        consumedVersions: [],
      },
      policy: { cooldownDays: 14, maxLeadDays: 30, minLeadMinutes: 15 },
    };
  }
  // MC1 — the agents the walker connected, and the client a consent page names.
  if (pathname === "/v1/openproduct/me/agent-credentials") {
    return {
      credentials: [
        { id: "agc_fixture", kind: "oauth", clientName: "Fixture agent", scopes: ["read", "posts"], listingIds: null, createdAt: EARLIER, lastUsedAt: EARLIER, expiresAt: "2099-01-01T00:00:00.000Z" },
      ],
    };
  }
  if (pathname === `/v1/openproduct/oauth/clients/${FIXTURE_OAUTH_CLIENT}`) {
    return { client: { clientId: FIXTURE_OAUTH_CLIENT, clientName: "Fixture agent", redirectUris: [FIXTURE_OAUTH_REDIRECT], registeredAt: EARLIER } };
  }
  if (pathname === "/v1/openproduct/me/listings") {
    return {
      listings: [
        { id: STUDIO_PROFILE, orgId: STUDIO_ORG, slug: MAINTAINER_PROFILE.slug, visibility: "private", tagline: null, reviewedAt: null, workspaceLinkedAt: null, thumbnail: null },
        // OPR-3 — the product the walker is on the crew of: published, so
        // "Your products" reads its stage from its public document, and its
        // `needs-you` answers the Drafts section.
        { id: CREW_PROFILE, orgId: CREW_ORG, slug: CREW_SLUG, visibility: "public", tagline: null, reviewedAt: EARLIER, workspaceLinkedAt: EARLIER, thumbnail: null },
      ],
    };
  }
  // OV4 — THE SIGNED-IN HALF, answered so the authenticated walk renders the
  // real pages rather than their "could not be loaded" panels. Every read a
  // `/me/**` or `/studio/**` page makes on load is here, in the shape the
  // website's client types expect; the queues answer empty, which is the
  // state a moderator sees on a quiet day and a real state of those pages.
  if (pathname === "/v1/openproduct/me") {
    return {
      contributor: {
        subjectId: WALK_SUBJECT,
        displayName: "Ada Lovelace",
        bio: "Builds things in the open.",
        handle: SAMPLE_HANDLE,
        profilePublic: true,
        openToProject: true,
        githubUrl: null,
        siteUrl: null,
        publishedAt: EARLIER,
        hasStanding: true,
        createdAt: EARLIER,
        updatedAt: EARLIER,
      },
      subjectId: WALK_SUBJECT,
    };
  }
  if (pathname === "/v1/openproduct/me/digest") {
    return { subscription: { standing: "subscribed", since: EARLIER } };
  }
  if (pathname === "/v1/openproduct/me/applications") {
    return {
      applications: [
        {
          id: "app_000000000000000000000001",
          profileId: STUDIO_PROFILE,
          roleOpeningId: "ro_000000000000000000000001",
          requestRef: "jrq_walk",
          status: "pending",
          createdAt: EARLIER,
          productSlug: SAMPLE_SLUG,
          productTagline: CARDS[0].tagline,
        },
      ],
    };
  }
  if (pathname === "/v1/openproduct/me/saved") {
    return { products: CARDS.slice(0, 3) };
  }
  if (pathname === "/v1/openproduct/me/notifications") {
    // OPR-4 — the private thread's rows, each for the reader it is for and
    // nobody else: the author hears that the crew replied, the crew hears
    // that a thread started. No row holds a title or a word of the thread.
    const privateRows =
      req.token === READER_TOKEN
        ? [{ id: "ntf_000000000000000000000011", kind: "thread.private.answered", actor: SAMPLE_HANDLE, targetKind: "thread", targetRef: `${CREW_SLUG}/${SAMPLE_PRIVATE_THREAD}`, figure: null, createdAt: EARLIER, unread: true }]
        : req.token === CREW_TOKEN
          ? [{ id: "ntf_000000000000000000000012", kind: "thread.private", actor: null, targetKind: "thread", targetRef: `${CREW_SLUG}/${SAMPLE_PRIVATE_THREAD}`, figure: null, createdAt: EARLIER, unread: true }]
          : [];
    return {
      items: [
        ...privateRows,
        { id: "ntf_000000000000000000000001", kind: "post.reply", actor: "grace", targetKind: "post", targetRef: SAMPLE_SLUG, figure: null, createdAt: EARLIER, unread: true },
        { id: "ntf_000000000000000000000002", kind: "rank.first", actor: null, targetKind: "listing", targetRef: SAMPLE_SLUG, figure: 1, createdAt: EARLIER, unread: false },
      ],
      unread: 1,
    };
  }
  if (pathname === "/v1/openproduct/me/collections") {
    return { eligible: true, curatorHandle: SAMPLE_HANDLE, collections: [] };
  }
  if (pathname === "/v1/openproduct/me/appeals") {
    return { acts: [] };
  }
  if (pathname === "/v1/openproduct/reports/queue") {
    return { reports: [] };
  }
  if (pathname === "/v1/openproduct/reports/flags") {
    return { flags: [] };
  }
  if (pathname === "/v1/openproduct/reports/appeals") {
    return { appeals: [] };
  }
  if (pathname.startsWith("/v1/openproduct/me/overlay")) {
    return {
      overlay: {
        saved: CARDS.slice(0, 6).map((c) => c.slug),
        endorsed: CARDS.slice(0, 4).map((c) => c.slug),
        savedCount: 6,
        requests: 1,
        listings: 2,
        handle: SAMPLE_HANDLE,
        profilePublic: true,
        follows: ["topic:developer-tools"],
        postVotes: [],
        unread: 3,
        // OPR-3 — the three answers the redesign added, each bounded by what
        // the page asked: my reaction on the idea post (`productPosts=`),
        // the product I am on the crew of (`ids=`), the seat I asked for
        // (`openings=`). A page that asked about none of them gets none.
        ...overlayExtras(search, req.token),
      },
    };
  }
  // OPR-3 — my reaction, and what I follow.
  const reactionPath = /^\/v1\/openproduct\/me\/product-post-reactions\/(ppo_[0-9a-f]{32})$/.exec(pathname);
  if (reactionPath) {
    const post = ALL_PRODUCT_POSTS.find((p) => p.id === reactionPath[1]);
    if (!post) return null;
    const reaction = req.method === "DELETE" ? null : (req.body?.reaction ?? null);
    const reactions = { ...post.reactions };
    if (reaction && reaction in reactions) reactions[reaction] += 1;
    return { reaction: { postId: post.id, reaction, reactions } };
  }
  if (pathname === "/v1/openproduct/me/following") return { following: FOLLOWING };
  // OPR-3 — the crew routes of the product the walker is on the crew of.
  const crewRoot = `/v1/organizations/${CREW_ORG}/openproduct/profiles/${CREW_PROFILE}`;
  if (pathname === crewRoot || pathname.startsWith(`${crewRoot}/`)) {
    // OPR-4 — the crew's door answers 404 to a walker who is not the crew.
    if (req.token === READER_TOKEN || req.token === THIRD_TOKEN) return null;
    return crewAnswer(pathname.slice(crewRoot.length), req, search);
  }
  // OPR-4 — the signed-in Talk routes: private threads by the bearer, a new
  // thread, and the crew's resolve.
  if (pathname === "/v1/openproduct/threads" || pathname.startsWith("/v1/openproduct/threads/")) {
    const talk = talkAnswer(pathname, search, req);
    if (talk !== undefined) return talk;
  }
  // SR0 — the search page's one read. Three sections, and the fixture answers
  // all three so the lane walks a page with content in every one rather than
  // a page of empty states.
  if (pathname === "/v1/search") {
    const q = (new URLSearchParams(search).get("q") ?? "").trim().toLowerCase();
    if (q.length === 0) return { query: "", results: [], makers: [], topics: [] };
    return {
      query: q,
      results: CARDS.filter((c) => `${c.slug} ${c.tagline ?? ""}`.toLowerCase().includes(q))
        .slice(0, 20)
        .map((c) => ({
          kind: "product",
          entityId: c.slug,
          title: c.slug,
          summary: c.tagline,
          matched: "name-prefix",
          // OPR-3 — a product hit says its stage.
          stage: c.stage,
        })),
      // OPR-3 — a person arrives with the listed products they maintain
      // (`SearchPersonHit`): one shipping, one idea.
      makers: SAMPLE_HANDLE.includes(q) || q.includes("ada")
        ? [
            {
              handle: SAMPLE_HANDLE,
              displayName: "Ada Lovelace",
              matched: "handle",
              products: [CARDS[0], CARDS[1]].map((c) => ({ slug: c.slug, name: c.slug, stage: c.stage })),
            },
          ]
        : [],
      topics: q.length >= 3 && SAMPLE_TOPIC.includes(q)
        ? [
            {
              value: SAMPLE_TOPIC,
              label: SAMPLE_TOPIC,
              href: `/topics/${SAMPLE_TOPIC}`,
              directoryHref: `/products?category=${SAMPLE_TOPIC}`,
            },
          ]
        : [],
    };
  }
  if (pathname === `${P}/projects`) {
    // OS1 — the directory is PAGED. The first page is the corpus's twenty-four
    // cards and a `next`; the page after it is twenty-four more, and the last.
    // A cursor the fixture did not issue is refused, as the directory refuses
    // it. `total` is the real count, never the page's length.
    const query = search instanceof URLSearchParams ? search : new URLSearchParams(search ?? "");
    const cursor = query.get("cursor");
    if (cursor === null) {
      return {
        projects: CARDS,
        next: PAGE_TWO_CURSOR,
        total: LISTING_COUNT * 2,
        // OS5 — the catalogue's moment, which the heading's line renders.
        computedAt: NOW,
        freshness: { today: 1, week: 4, month: 11, total: LISTING_COUNT * 2 },
        freshnessThreshold: 3,
      };
    }
    if (cursor === PAGE_TWO_CURSOR) {
      return {
        projects: CARDS_PAGE_TWO,
        next: null,
        total: LISTING_COUNT * 2,
        computedAt: NOW,
        freshness: { today: 1, week: 4, month: 11, total: LISTING_COUNT * 2 },
        freshnessThreshold: 3,
      };
    }
    return { __status: 422, error: { code: "validation_failed", message: "Not a position this directory issued" } };
  }
  // OPR-3 — the feed, and one post. Published posts only, newest first.
  // RD-2, RD-3 — Home's order, and everything open to help with.
  if (pathname === `${P}/home-feed`) return homePage(new URLSearchParams(search ?? "").get("cursor"));
  if (pathname === `${P}/help`) return { items: HELP_ITEMS };
  if (pathname === `${P}/product-posts`) {
    return postsPage(ALL_PRODUCT_POSTS, new URLSearchParams(search ?? "").get("cursor"));
  }
  if (pathname.startsWith(`${P}/product-posts/`)) {
    const post = ALL_PRODUCT_POSTS.find((p) => p.id === pathname.slice(`${P}/product-posts/`.length));
    return post ? { post } : null;
  }
  if (pathname === `${P}/threads/${SAMPLE_POST_THREAD}`) return { thread: POST_THREAD, posts: LAUNCH_POSTS };
  if (pathname.startsWith(`${P}/projects/`)) {
    const rest = pathname.slice(`${P}/projects/`.length);
    const [slug, sub] = rest.split("/");
    if (sub === "product-posts") {
      // One product's posts. An unknown product is a 404; a product that has
      // posted nothing is an empty page, which is most of the corpus.
      if (!CARDS.some((c) => c.slug === decodeURIComponent(slug))) return null;
      return { posts: ALL_PRODUCT_POSTS.filter((p) => p.product.slug === decodeURIComponent(slug)), next: null };
    }
    if (sub === "threads") {
      const tag = new URLSearchParams(search).get("tag");
      // OPR-4 — the idea product also has an issue its crew resolved. PUBLIC
      // threads only: a private thread is in no answer on this branch.
      // …and the crew product one that is still open, for its crew to resolve.
      const which = decodeURIComponent(slug);
      const mine = which === SAMPLE_IDEA_SLUG ? [THREAD, ISSUE_THREAD] : which === CREW_SLUG ? [THREAD, openIssueThread()] : [THREAD];
      const threads = tag && tag !== THREAD.tag ? [] : mine;
      // DQ0b — the product page's own comment section travels with its
      // discussions. A FILTERED read carries none, because `?tag=question` is
      // a request for one kind of discussion and the comment box is not one
      // of the kinds — which is what the walk sees on the tag-filtered route.
      return { threads, launch: tag ? null : { thread: LAUNCH_THREAD, posts: LAUNCH_POSTS } };
    }
    if (!CARDS.some((c) => c.slug === decodeURIComponent(slug))) return null;
    const decoded = decodeURIComponent(slug);
    const placedAt = BOARD.findIndex((b) => b.slug === decoded);
    return {
      profile: {
        ...profile(decoded),
        // UV1 — the placement, for the listings that are on the sample day's
        // board. ABSENT for the rest, which is the common case and the one
        // the a11y walk should also see.
        ...(placedAt >= 0
          ? {
              launch: {
                day: SAMPLE_DAY,
                rank: placedAt + 1,
                of: BOARD.length,
                counted: BOARD[placedAt].counted,
                ineligible: 0,
                versionLabel: BOARD[placedAt].versionLabel,
              },
            }
          : {}),
      },
    };
  }
  // FO1 — the forum index, read by `/threads` and its order and tag variants.
  // The build PRERENDERS those routes, so this read arrives during
  // `next build`, not from a walked page; unanswered it failed the "every
  // read answered" check after FO1 landed without it. One titled thread on
  // the sample listing, in either order; a tag it does not carry is an
  // empty forum, which is what the category chips have to render.
  if (pathname === `${P}/threads`) {
    const q = new URLSearchParams(search);
    const order = q.get("order") === "replied" ? "replied" : "latest";
    const tag = q.get("tag") || null;
    const threads = tag && tag !== THREAD.tag ? [] : [{ ...THREAD, slug: SAMPLE_SLUG }];
    return { order, tag, threads, formula: order === "latest" ? "threads.latest" : "threads.most-replied" };
  }
  if (pathname === `${P}/threads/${SAMPLE_THREAD}`) return { thread: THREAD, posts: POSTS, slug: SAMPLE_SLUG };
  // OPR-4 — the resolved issue's own page. (The PRIVATE thread's id falls
  // through to the `null` below: on the public branch it does not exist.)
  if (pathname === `${P}/threads/${SAMPLE_ISSUE_THREAD}`) {
    return { thread: ISSUE_THREAD, posts: [POSTS[0]], slug: SAMPLE_IDEA_SLUG };
  }
  if (pathname === `${P}/threads/${SAMPLE_OPEN_ISSUE_THREAD}`) {
    return { thread: openIssueThread(), posts: [], slug: CREW_SLUG };
  }
  // A THREAD ID THE FIXTURE DOES NOT HOLD, answered the way the maker tab
  // above answers an unknown handle: `null`, which is what the real API says
  // and what the page turns into a 404. Added with `ABSENT` — until a probe
  // asked for a discussion that never existed, this shape fell through to
  // "unmocked" and the coverage check went red for a route behaving correctly.
  if (new RegExp(`^${P}/threads/[^/]+$`).test(pathname)) return null;
  if (pathname === `${P}/people`) {
    return { people: CONTRIBUTOR_CARDS.map((c) => ({ handle: c.handle, publishedAt: EARLIER })) };
  }
  const makerTab = new RegExp(`^${P}/people/([^/]+)/tab/(launched|upvoted|comments|history)$`).exec(
    pathname,
  );
  if (makerTab) {
    if (makerTab[1] !== SAMPLE_HANDLE) return null;
    return {
      contributor: CONTRIBUTOR,
      tab: makerTab[2],
      counts: MAKER_COUNTS,
      rows: makerRows(makerTab[2]),
      // PE1 — a first page with an earlier one behind it, so the walk sees
      // the "Earlier" link; the cursor page itself answers the same rows.
      nextCursor: makerTab[2] === "history" ? "2026-05-01T09:00:00.000Z" : null,
      // PE2 — the marks' inputs: all three earned, so the walk sees each.
      marks: { firstLaunchDay: SAMPLE_DAY, cleanVoteListings: 1, maintains: 3 },
      observedAt: NOW,
    };
  }
  // OPR-3 — the posts one person pressed Post on, paged like the feed.
  const personPosts = new RegExp(`^${P}/people/([^/]+)/product-posts$`).exec(pathname);
  if (personPosts) {
    if (personPosts[1] !== SAMPLE_HANDLE) return null;
    return postsPage(
      ALL_PRODUCT_POSTS.filter((p) => p.author?.handle === SAMPLE_HANDLE),
      new URLSearchParams(search ?? "").get("cursor"),
    );
  }
  if (pathname === `${P}/people/${SAMPLE_HANDLE}`) return { contributor: CONTRIBUTOR };
  if (pathname.startsWith(`${P}/people/`)) return null;
  if (pathname === `${P}/contributors`) return { contributors: CONTRIBUTOR_CARDS };
  if (pathname === `${P}/collections`) return { collections: COLLECTION_CARDS };
  if (pathname === `${P}/collections/${SAMPLE_COLLECTION}`) return { collection: COLLECTION };
  if (pathname.startsWith(`${P}/collections/`)) return null;
  if (pathname === `${P}/digest`) return { weeks: [SAMPLE_WEEK, "2026-w20"] };
  if (pathname === `${P}/digest/${SAMPLE_WEEK}`) return { digest: DIGEST };
  if (pathname.startsWith(`${P}/digest/`)) return null;
  if (pathname === `${P}/transparency`) {
    return { transparency: TRANSPARENCY, windowDays: 90 };
  }
  if (pathname === `${P}/feed`) return FEED;
  if (pathname === `${P}/launches`) return { days: [{ day: SAMPLE_DAY, launches: BOARD.length }] };
  if (pathname === `${P}/sidebar`) return SIDEBAR;
  if (pathname === `${P}/topics`) return TOPICS;
  if (pathname.startsWith(`${P}/topics/`)) {
    const value = decodeURIComponent(pathname.slice(`${P}/topics/`.length));
    if (!TOPIC_VALUES.includes(value)) return null;
    // The topic page shows what LAUNCHED in this topic, so the entries are the
    // feed's own rows filtered — the same shape, which is the point: a fixture
    // that invented a second row shape would let a broken row pass the walk.
    const entries = FEED.groups
      .flatMap((g) => g.entries)
      .filter((e) => e.topics.includes(value));
    return {
      ...topicCard(value),
      today: SAMPLE_DAY,
      from: FEED_EARLIER_DAY,
      entries,
      followers: topicCard(value).followers,
      windowDays: 30,
      meaning: `${topicCard(value).products} products in this topic. Below: what launched in the last 30 days, in the order each day's board put it in.`,
      emptyNote:
        "Nothing in this topic has launched in the last thirty days. Everything in it is still in the directory.",
    };
  }
  if (pathname === `${P}/leaderboard`) {
    const range = new URLSearchParams(search).get("range") ?? "week";
    // The range is echoed so the page's switch renders the right pill as
    // current — a fixture that always said "week" would let a broken switch
    // pass the walk.
    // HB2 — three ranges now; the year joined the week and the month.
    if (range !== "week" && range !== "month" && range !== "year") return null;
    return {
      ...LEADERBOARD,
      range,
      subtitle:
        range === "month"
          ? "Most upvoted launches in May 2026"
          : range === "year"
            ? "Most upvoted launches in 2026"
            : LEADERBOARD.subtitle,
    };
  }
  if (pathname.startsWith(`${P}/launches/`)) {
    // ANY well-formed day answers with the SAME board, and that is deliberate.
    // `/launches` is today's board and computes `today` from the server clock
    // (LC3 chose that over a redirect, so the archive and the front of it are
    // one layout) — so a fixture that answered one hard-coded day would render
    // a failure panel on every day but that one, and the lane would have been
    // measuring the panel from the day after it was written.
    const day = decodeURIComponent(pathname.slice(`${P}/launches/`.length));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    return { day, open: day !== SAMPLE_DAY, observedAt: EARLIER, board: BOARD };
  }
  return undefined;
}

/**
 * Boot the mock gateway.
 *
 * Returns `{ url, requests, close }`. `requests` is every path asked for, in
 * order — the read-count budget reads it, and a route that suddenly asks for
 * the directory twice shows up there rather than in a stopwatch.
 *
 * An unrecognised path answers **502, not 404 and not `{}`**. A `{}` would be
 * a payload of the wrong shape rather than an empty one, which is exactly the
 * mistake the console's lane made and had to fix (its five endpoints falling
 * through to `{}` took three surfaces to their error boundary while the lane
 * happily measured them). 502 makes an unmocked read a loud failure at the
 * `expect` assertion instead of a quiet empty page.
 */
// ─── MD2 — a PNG of any size, from nothing ──────────────────────────────────
//
// A valid image the browser will decode and lay out: signature, IHDR, one
// IDAT holding the deflated scanlines (a flat colour — the content is not
// the point, the dimensions are), IEND. CRC32 by the table, as the spec asks.
const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(bytes) {
  let c = -1;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typed = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typed));
  return Buffer.concat([len, typed, crc]);
}
const PNG_CACHE = new Map();
export function pngBytes(width, height) {
  const key = `${width}x${height}`;
  if (PNG_CACHE.has(key)) return PNG_CACHE.get(key);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x += 1) {
    row[1 + x * 3] = 0x3a;
    row[2 + x * 3] = 0x5f;
    row[3 + x * 3] = 0x9e;
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  PNG_CACHE.set(key, png);
  return png;
}

/** The bytes for a media address, `null` for an unknown one, `undefined`
 *  when the path is not a media address at all. */
function mediaBytesFor(pathname) {
  const original = /^\/v1\/media\/([0-9a-f]{64}\.(?:png|jpg|webp))$/.exec(pathname);
  const derivative = /^\/v1\/media\/([0-9a-f]{64})\/w(\d+)\.webp$/.exec(pathname);
  if (!original && !derivative) return undefined;
  const ref = original ? original[1] : `${derivative[1]}.png`;
  const dims = MEDIA_OBJECTS[ref];
  if (!dims) return null;
  return pngBytes(dims.width, dims.height);
}

export async function startGateway(port = 0) {
  const requests = [];
  const unmatched = [];
  // OPR-4 — every ask for a private thread, with the bearer it carried. The
  // leak lane reads this: a public page's render must never appear here.
  const privateAsks = [];
  // openproduct-studio OSD8 — a round trip in front of every read, on request.
  // The fixture answers in microseconds and production across an ocean; the
  // studio's timing lane sets this (POST /__fixture/latency?ms=45) for its run
  // and sets it back to 0. Off by default, so no other lane is affected.
  let latency = 0;
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/__fixture/latency") {
      latency = Math.max(0, Number(url.searchParams.get("ms") ?? 0) || 0);
      res.writeHead(204);
      res.end();
      return;
    }
    if (latency > 0 && !req.__delayed) {
      req.__delayed = true;
      setTimeout(() => server.emit("request", req, res), latency);
      return;
    }
    requests.push(url.pathname + url.search);
    // MD2 — THE BYTES. `/v1/media/<ref>` and `/v1/media/<hash>/w<W>.webp` are
    // answered with a generated PNG of the dimensions the row declared; a
    // derivative address gets the ORIGINAL'S bytes, which is exactly what the
    // real gateway does where Image Resizing is off (every environment
    // today), so the page under test lays out what production will.
    const media = mediaBytesFor(url.pathname);
    if (media !== undefined) {
      if (media === null) {
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { code: "not_found" } }));
        return;
      }
      res.writeHead(200, {
        "content-type": "image/png",
        "content-length": String(media.byteLength),
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      });
      res.end(media);
      return;
    }

    // IN1 — THE FIXTURE LEARNED THE METHOD AND THE BODY, for exactly one
    // reason: the studio's steps are the first surface here whose correctness
    // is about a WRITE. Asserting that the Details step does not clear the
    // stack needs a gateway that actually applies a PATCH and answers with
    // what it now holds; a read-only mock can only ever confirm that a form
    // posted, which is the half that was never in doubt.
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      let parsed = undefined;
      if (raw.length > 0) {
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = undefined;
        }
      }
      // OPR-4 — and the BEARER, for the one family whose answer depends on
      // who is asking: private threads. Every other answer ignores it.
      const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
      if (url.pathname.startsWith("/v1/openproduct/threads/private")) {
        privateAsks.push({ path: url.pathname + url.search, token: bearer ? bearer[1] : null });
      }
      respond(answer(url.pathname, url.search, { method: req.method ?? "GET", body: parsed, token: bearer ? bearer[1] : null }));
    });

    function respond(data) {
      // A refusal the studio walk asks for (a second hero), carried as a
      // status the JSON envelope path otherwise has no way to say.
      if (data && typeof data === "object" && typeof data.__status === "number") {
        res.writeHead(data.__status, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: data.error }));
        return;
      }
      if (data === undefined) {
        unmatched.push(url.pathname);
        res.writeHead(502, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { code: "not_mocked", path: url.pathname } }));
        return;
      }
      if (data === null) {
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { code: "not_found" } }));
        return;
      }
      res.writeHead(200, {
        "content-type": "application/json",
        "cache-control": "public, max-age=60",
      });
      res.end(JSON.stringify({ data }));
    }
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const actual = server.address().port;
  return {
    url: `http://127.0.0.1:${actual}`,
    requests,
    unmatched,
    privateAsks,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
