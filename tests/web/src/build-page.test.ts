// The product page (openproduct-open-builds OB5; rebuilt to the boards
// `Product` and `ProductIdea` in openproduct-redesign OPR-3).
//
// RD-5 is its present shape. What is pinned: the header card (the name, the
// stage in a word, the pitch, the two counts, the acts, the picture beside
// them), the tabs as links, the side column (Details, Built with, Similar
// products, then what is known about the repository), that nothing unobserved
// is drawn as a zero, and that nothing personal and nothing of the maker view
// is in the server render. The page's source is `[slug]/product-page.tsx` and
// `[slug]/product-side.tsx`; `[slug]/page.tsx` and the tab routes beside it
// are thin route files over them.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { HELP_KIND_LABELS, LAUNCH_HEALTH_HEADING } from "@openproduct/contracts";

import { PUBLIC_STAGE_LABEL, publicStage } from "@openproduct-web/app/ui/stage";
import { SEAT_REQUESTED_HREF, seatDoorHref } from "@openproduct-web/app/help-wanted/seats";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const code = (file: string) =>
  readFileSync(resolve(APP_DIR, file), "utf-8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const PAGE = "[slug]/product-page.tsx";
const SIDE = "[slug]/product-side.tsx";

/** One page's own source: from its function to the next top-level piece. */
const between = (source: string, from: string, to: string) => source.slice(source.indexOf(from), source.indexOf(to));
const shippingOf = (source: string) => between(source, "async function ShippingPage(", "function AboutTab(");
/** The header card, and the column beside the tabs. */
const headerOf = (shipping: string) => shipping.slice(shipping.indexOf('id="listing-hero"'), shipping.indexOf("<MakerChrome"));
const asideOf = (shipping: string) => shipping.slice(shipping.indexOf('<aside className="grid min-w-0 gap-3">'), shipping.indexOf("</aside>"));
/** Every mark is there, in this order. */
const inOrder = (source: string, marks: readonly string[]) => {
  const at = marks.map((mark) => source.indexOf(mark));
  expect(marks.filter((_, index) => at[index] === -1)).toEqual([]);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
};

// The header says how many people upvoted and follow the product, under its
// pitch. What was read from the repository is in the side column's Details.
describe("the figures are said once, where they belong", () => {
  it("puts upvotes and followers in the header, and the repository's readings in Details", () => {
    const shipping = shippingOf(code(PAGE));
    const header = headerOf(shipping);
    expect(header.match(/<ProductStats\b/g)).toHaveLength(1);
    expect(header).toContain('upvotes={metricsByKey(profile.metrics).get("endorsements.total")?.value ?? 0} followers={profile.followers}');
    expect(header).not.toContain("MetricValue");
    // The upvote control beside them does not repeat the count.
    expect(header).toContain('<VoteBox slug={slug} count={null} returnTo={here} shape="hero" />');
    expect(asideOf(shipping)).toContain("<DetailsCard profile={profile} now={now} />");
    const details = between(code(SIDE), "export function DetailsCard(", "export function builtWithOf(");
    inOrder(details, ['label="Price"', 'label="Licence"', 'label="Listed"', 'label="Last code change"', 'label="Changes in 7 days"', 'label="Open issues"', 'label="Has"']);
    expect(details).toContain("<MetricValue metric={changes} />");
  });

  it("draws each count with a glyph and its word, singular for one", () => {
    const stats = code("ui/product-stats.tsx");
    expect(stats).toContain('<Stat glyph={G_UP} count={up} one="upvote" many="upvotes" />');
    expect(stats).toContain('<Stat glyph={G_PEOPLE} count={follow} one="follower" many="followers" />');
    expect(stats).toContain("{count === 1 ? one : many}");
  });

  it("never draws a zero, for a count nobody made or a figure nobody observed (OPC-C)", () => {
    const stats = code("ui/product-stats.tsx");
    expect(stats).toContain("if (up === 0 && follow === 0) {");
    expect(stats).toContain("New here. Be the first to follow.");
    expect(stats).toContain("{up > 0 ? <Stat ");
    expect(stats).toContain("{follow > 0 ? <Stat ");
    // Details leaves a row out rather than filling it in.
    const details = between(code(SIDE), "export function DetailsCard(", "export function builtWithOf(");
    expect(details).not.toMatch(/\?\? 0\b/);
    for (const gate of ["{pricing ? (", "{licence ? (", "{listed ? ", "{lastCode ? (", "{changes ? (", "{issues ? (", "{has ? ("]) {
      expect([gate, details.includes(gate)]).toEqual([gate, true]);
    }
  });

  it("reads the rank from the front page's own order, never a second one", () => {
    const page = code(PAGE);
    expect(page).toContain("mostActiveRankOf(catalog, profile.slug)");
    expect(page).not.toMatch(/\.sort\(byMostActive\)/);
  });
});

describe("Repo health and the README badge are folded at the end of the column", () => {
  it("names them on a control a finger can press, and draws both inside it", () => {
    expect(LAUNCH_HEALTH_HEADING).toBe("Repo health");
    expect(code("[slug]/launch-health.tsx")).toContain("<HealthIcon");
    const page = code(PAGE);
    const facts = between(page, "function ListingFacts(", "function BadgePanel(");
    expect(facts).toContain('<details className="group/facts" data-listing-facts>');
    expect(facts).toMatch(/<summary id="listing-facts-summary" className=\{`tap [^`]*max-sm:min-h-\[44px\][^`]*\$\{FOCUS\}`\}>\s*Repo health and README badge\s*<\/summary>/);
    expect(facts).toContain("<LaunchHealth items={launchHealth(profile, new Date(now))} now={now} />");
    expect(facts).toContain("<BadgePanel profile={profile} catalog={catalog} />");
  });

  it("says each fact once: the category and the host are the header's", () => {
    const side = code(SIDE);
    for (const moved of ['label="Category"', 'label="Hosting"']) expect([moved, side.includes(moved)]).toEqual([moved, false]);
    expect(side).not.toContain("profile.hosting");
    expect(headerOf(shippingOf(code(PAGE)))).not.toMatch(/profile\.(pricing|licence)\b/);
  });
});

describe("seats, in the redesign's word", () => {
  it("says open seats on the product page, never people wanted", () => {
    expect(HELP_KIND_LABELS.seat).toBe("Open seat");
    const page = code(PAGE);
    const crew = between(page, "function CrewTab(", "function CrewPerson(");
    expect(crew).toMatch(/<h2 id="seats-heading"[^>]*>\s*Open seats\s*<\/h2>/);
    expect(crew).toContain("No open seats right now.");
    // `people-wanted` survives only as the anchor other pages already link to.
    expect(page).toContain('const SEATS_ANCHOR = "people-wanted";');
    expect(crew).toContain("<section id={SEATS_ANCHOR}");
    expect(page).not.toContain("people wanted");
    expect(page).not.toContain("Where it needs people");
    expect(page).not.toContain("roles open");
  });

  it("draws a seat as every help item is drawn, and keeps green for what is done and red for danger", () => {
    const page = code(PAGE);
    // One card for an ask, a poll and a seat, on the Crew tab and on Help
    // wanted alike; its kind is a word and never a colour alone.
    expect(between(page, "function CrewTab(", "function CrewPerson(")).toContain("<HelpCard item={item} headingLevel={3} />");
    expect(between(page, "function HelpTab(", "function CrewTab(")).toContain("<HelpCard item={item} headingLevel={3} />");
    const card = code("help/help-card.tsx");
    expect(card).toContain("{HELP_KIND_LABELS[kind]}");
    // Green on the page is a shipped milestone; on the card, an answer sent.
    expect(page.match(/\btext-success\b/g)).toHaveLength(1);
    expect(page).toContain('milestone.shippedAt !== null ? "bg-secondary text-success"');
    for (const line of card.split("\n").filter((text) => text.includes("text-success"))) expect(line).toMatch(/\bsent && !replies\b/);
    for (const source of [page, card]) expect(source).not.toMatch(/\b(?:bg|text|border)-destructive\b/);
  });

  it("gives a seat one door: See the role, then Orunbase, or the visitor's own request", () => {
    // The card opens the role; the role hands over to the join flow on the
    // console (OD4, S5). No door, no button.
    const dialog = code("help/help-dialog.tsx");
    const seat = dialog.slice(dialog.indexOf("if (seat) {"), dialog.indexOf("const errorId"));
    expect(seatDoorHref("https://console.example", "jl_1")).toBe("https://console.example/join/jl_1?from=openproduct");
    inOrder(seat, ["{requested ? (", "<a href={SEAT_REQUESTED_HREF}", ") : item.joinLinkRef ? (", "<a href={seatDoorHref(consoleOrigin(), item.joinLinkRef)} data-seat-door", "{SEAT_CLOSED_LABEL}"]);
    expect(SEAT_REQUESTED_HREF).toMatch(/^\//);
    // Having asked is the visitor's own state: it comes with the overlay.
    expect(seat).toContain("const requested = isOpeningRequested(state, item.id);");
    expect(dialog).toContain('"use client"');
    // The crew's control opens the seat's form in place, under its card.
    const seats = code("[slug]/maker/seats.tsx");
    expect(seats).toContain('"use client"');
    expect(seats).toContain("Edit seat");
    expect(seats).toContain("onClick={() => setSeatForm(slug, openingId)}");
    const crew = between(code(PAGE), "function CrewTab(", "function CrewPerson(");
    inOrder(crew, ["<HelpCard item={item}", "<EditSeat slug={slug} openingId={role.id} title={role.title} />", "<SeatFormSlot"]);
  });
});

describe("the header card", () => {
  const page = code(PAGE);
  const shipping = shippingOf(page);
  const header = headerOf(shipping);

  it("has ONE h1, and it is the product's name", () => {
    // One layout for every stage (2026-12-02): one page, one h1.
    expect(page.match(/<h1\b/g)).toHaveLength(1);
    expect(header).toMatch(/<h1 className="[^"]*text-\[26px\] font-semibold[^"]*\[overflow-wrap:anywhere\][^"]*">\s*\{slug\}\s*<\/h1>/);
  });

  it("wears the stage as one of the three words a reader is told, and not as a control", () => {
    expect(header).toContain("<StageTag stage={profile.stage} />");
    // The words are the shared stage module's, so no page spells its own.
    expect(page).not.toMatch(/ON STAGE|On stage|In production|Being built/);
    expect(PUBLIC_STAGE_LABEL).toEqual({ idea: "Idea", building: "Being built", production: "In production" });
    // "On stage" is a crew's word: to a reader the product is being built.
    expect(publicStage("stage")).toBe("building");
    for (const stage of ["idea", "building", "production"] as const) expect(publicStage(stage)).toBe(stage);
    const tag = code("ui/stage-tag.tsx");
    expect(tag).toContain("{PUBLIC_STAGE_LABEL[shown]}");
    expect(tag).not.toMatch(/<(?:a|button|AppLink)\b/);
    // How far it has got is the milestones', on About.
    expect(page).toContain("<MilestoneBars counts={counts} short />");
  });

  it("draws a product's links INSIDE the header card, for everyone (SC-2, LR6)", () => {
    // Where it runs, the repository and the workspace are one row at the
    // foot of the header card: not a card of their own under it, and not
    // rows of the side column.
    const card = header.slice(0, header.indexOf("</section>"));
    expect(card).toContain("<WhereItRunsStrip profile={profile} />");
    expect(card.indexOf("<WhereItRunsStrip")).toBeGreaterThan(card.indexOf("data-hero-actions"));
    expect(shipping.match(/<WhereItRunsStrip\b/g)).toHaveLength(1);
    const links = code("[slug]/where-it-runs-strip.tsx");
    // Only what is there: no row for an environment with no address.
    expect(links).toContain(".filter((row) => row.url !== null)");
    expect(links).toContain("if (found.length === 0 && !profile.workspaceRef) return null;");
    // One address, once: a later link to the same place folds into the first.
    expect(links).toContain("const at = links.findIndex((earlier) => earlier.href === link.href);");
    // LI-1 (replaces LR-9's whole address) — a glyph and a short name; the
    // whole address is in the title. No shaded tile.
    expect(links).toMatch(/key: "repository",\s*label: "Repository",\s*shown: shortRepository\(profile\.repoUrl\),/);
    expect(links).toContain("shown: shortHost(row.url!),");
    expect(links).toContain('{link.named ? null : <span className="sr-only">{link.label}: </span>}');
    expect(links).toContain('<span className="truncate">{link.shown}</span>');
    expect(links).toContain("<Glyph glyph={link.glyph} />");
    expect(links).toContain("· ${shownAddress(link.href)}`}");
    expect(links).not.toContain("bg-secondary");
    // LR-8 — and the crew's own links, last and in their order, by their label.
    expect(links).toContain("for (const [index, link] of (profile.links ?? []).entries()) {");
    expect(links).toMatch(/label: link\.label,\s*shown: link\.label,\s*glyph: linkGlyphOf\(link\.url\),/);
    expect(links.indexOf("profile.links ?? []")).toBeGreaterThan(links.indexOf('key: "repository"'));
    // The workspace's door is the row's last link, drawn only for a listing
    // that has one.
    expect(links).toContain("{profile.workspaceRef ? <WorkspaceDoor slug={profile.slug} /> : null}");
    expect(links.indexOf("<WorkspaceDoor ")).toBeGreaterThan(links.indexOf("{links.map((link) => ("));
    expect(links).not.toContain('"use client"');
    expect(links).toContain("aria-label={WHERE_IT_RUNS_LABEL}");
    expect(links).toContain("whereItRunsRows(whereItRunsOfProfile(profile))");
  });

  it("draws the logo, the name, the facts, the stage, the pitch, the counts and the acts, in that order, and the picture beside them", () => {
    inOrder(header, ["<ProductTile", "<h1", "data-hero-facts", "<StageTag", "<ProductPitch", "<ProductStats", "data-hero-actions", "<Cover", "<WhereItRunsStrip"]);
    // The pitch is the listing's one line, and the same paragraph for
    // everybody on the server.
    expect(header).toContain(
      '<ProductPitch slug={slug} tagline={profile.tagline} tryUrl={profile.tryUrl} links={profile.links ?? []} tipLinks={profile.tipLinks ?? []} start={stageStartOf(profile)} look="shipping" facets={facetsOf(profile)} />',
    );
    // CB-1 — the picture is the one the crew chose, fetched at once because
    // it is on the first screen, and it says what it shows.
    expect(shipping).toContain("const cover = heroOf(profile.media ?? [])?.value ?? null;");
    expect(header).toMatch(/<Cover\s+slug=\{slug\}\s+cover=\{cover\}\s+logo=\{logo\}\s+eager\s+alt=\{cover\?\.alt \?\? ""\}/);
    const cover = code("ui/cover.tsx");
    expect(cover).toContain("aspect-video");
    expect(cover).toContain("srcSet={");
    expect(cover).toContain("width={cover.width}");
    expect(cover).toContain("height={cover.height}");
    // Without one the logo stands in the same box: never a stock picture.
    expect(cover).toContain("<ProductTile slug={slug} thumbnail={logo} size={84} />");
    // One column once the two do not fit, with the picture on top.
    expect(header).toContain("max-[1100px]:grid-cols-[minmax(0,1fr)]");
    expect(header).toContain("max-[1100px]:order-first");
  });

  it("states a fact only when the data has it, with no dot left dangling", () => {
    const facts = header.slice(header.indexOf("data-hero-facts"), header.indexOf("data-hero-stage"));
    expect(shipping).toMatch(/profile\.category \? \(labelOf\("category", profile\.category\) \?\? profile\.category\) : null,/);
    expect(shipping).toMatch(/profile\.hosting \? \(labelOf\("hosting", profile\.hosting\) \?\? profile\.hosting\) : null,/);
    // The separators are drawn between the facts that rendered, not typed
    // between the ones that might.
    expect(facts).toContain("{facts.filter(Boolean).map((fact, index) => (");
    expect(facts).toContain('{index > 0 ? " · " : null}');
    expect(facts.match(/·/g)).toHaveLength(1);
    // The category goes to its own topic.
    expect(facts).toContain("href={topicPath(profile.category)}");
  });

  it("offers Try it only with an address, Open it in production (SC-2), then Follow", () => {
    const actions = header.slice(header.indexOf("data-hero-actions"));
    inOrder(actions, ["data-try-it", "<MakerHeaderActions", "<FollowProduct", "<VoteBox", "<SaveControl", "<ShareButton"]);
    // Follow follows the PRODUCT (owner rule 3).
    expect(actions).toContain("<FollowProduct slug={slug} returnTo={here} />");
    expect(code("feed/follow-product.tsx")).toContain('followKey({ kind: "listing", value: slug })');
    expect(page).not.toContain('kind="person"');
    // A crew does not follow its own product.
    expect(actions).toMatch(/<VisitorOnly slug=\{slug\}>\s*<FollowProduct/);
    // Try it is the stage link the crew gave, Open it the production link
    // once the product is in production — or absent (`liveAction`).
    expect(shipping).toContain("const live = liveAction(profile);");
    expect(actions).toMatch(/\{live \? \(\s*<a href=\{live\.href\} rel="noreferrer noopener" data-try-it className=\{`\$\{BTN_INK\} max-sm:w-full \$\{FOCUS\}`\}>\s*\{live\.label\}/);
    expect(shipping.match(/Try it/g)).toBeNull();
    const where = code("[slug]/where-it-runs.ts");
    expect(where).toContain('if (profile.stage === "production" && where.production) return { label: "Open it", href: where.production.url };');
    // SC-4 — the crew's try link ?? the stage deploy's address.
    expect(where).toContain("const tryHref = profile.tryUrl ?? where.stage?.url ?? null;");
    expect(where).toContain('return tryHref ? { label: "Try it", href: tryHref } : null;');
    // No stand-in destination: not the live address, not the repository.
    expect(actions).not.toContain("profile.liveUrl");
    expect(actions).not.toContain("profile.repoUrl");
  });

  it("gives every act in the row 40px, and 44px on a phone", () => {
    expect(code("ui/design.ts")).toMatch(/export const BTN_INK =\s*"[^"]*\bh-\[40px\][^"]*max-sm:h-\[44px\]"/);
    expect(code("feed/follow-product.tsx")).toContain('"h-[40px] px-[17px] text-[14px] max-sm:h-[44px]"');
    expect(code("ui/vote-box.tsx")).toMatch(/shape === "hero"\s*\? "[^"]*\bh-\[40px\][^"]*max-sm:h-\[44px\]"/);
    for (const file of ["ui/save-control.tsx", "ui/share-button.tsx"]) {
      expect([file, /h-\[40px\] w-\[40px\][^"]*max-sm:h-\[44px\] max-sm:w-\[44px\]/.test(code(file))]).toEqual([file, true]);
    }
  });

  it("shares the product's own address and words, and its picture when it has one", () => {
    expect(header).toContain("subject={productShare(profile, cover, logo)} label={`Share ${slug}`}");
    const subject = between(page, "function productShare(", "export function updatesOf(");
    expect(subject).toContain("path: `/${profile.slug}`,");
    expect(subject).toContain("image: cover ? {");
  });

  it("says where a reader's help goes on the tabs: how much is asked for, beside Help wanted", () => {
    // The tab's count takes the place of a button in the header.
    expect(shipping).toContain("productTabLinks(slug, tab, { updates, asks: help?.length ?? 0 })");
    expect(shipping).toContain("{link.count !== null ? (");
    expect(header).not.toMatch(/data-help-out|Help out/);
  });
});

describe("the side column", () => {
  const page = code(PAGE);
  const side = code(SIDE);

  it("draws the crew's card, Details, Built with, Similar products, then the repository and the report door", () => {
    inOrder(asideOf(shippingOf(page)), ["<OrunbaseCard", "<DetailsCard", "<BuiltWithCard", "<SimilarCard", "<ListingFacts", "<ReportControl"]);
    // Each only with something in it.
    expect(side).toContain("if (!pricing && !licence && !listed && !lastCode && !changes && !issues && !has) return null;");
    expect(side).toContain("if (entries.length === 0) return null;");
    expect(side).toContain("if (similar.length === 0) return null;");
  });

  it("lists the people on the Crew tab, after every open seat", () => {
    const crew = between(page, "function CrewTab(", "function CrewPerson(");
    inOrder(crew, ["seats.map((item) => {", "profile.maintainers.map((maintainer) => (", "<HelpedCard", "<CrewRoles"]);
    expect(crew).toContain("{profile.maintainers.length > 0 ? (");
    // A link where there is a page to go to, and never a raw id.
    const person = between(page, "function CrewPerson(", "function ListingFacts(");
    expect(person).toContain("<PersonName");
    expect(person).toContain("name={maintainerLabel(maintainer.displayName)}");
  });

  it("makes Built with from the stack and the published components, each said once", () => {
    const built = between(side, "export function builtWithOf(", "export function BuiltWithCard(");
    expect(built).toMatch(/\.\.\.new Set\(\[\s*\.\.\.profile\.stack,\s*\.\.\.components\.map\(\(component\) =>/);
    expect(asideOf(shippingOf(page))).toContain("<BuiltWithCard slug={slug} entries={builtWithOf(profile)} />");
  });

  it("names the price as a label and value row that says whose word it is", () => {
    expect(side).toMatch(/<Row label="Price">\s*<AppLink href=\{pricingPath\(pricing\)\} title=\{PRICING_PROVENANCE_NOTE\}/);
    // The repository and the workspace are the header's links (LR6).
    expect(side).not.toContain("profile.repoUrl");
    expect(side).not.toContain("workspaceRef");
  });
});

describe("what a finger presses in the header and the side column is 44px on a phone", () => {
  // The side column is under the tabs on a phone, not hidden as the section
  // pages' is, so its controls are pressed there too.
  it("the small Follow beside a similar product", () => {
    expect(asideOf(shippingOf(code(PAGE)))).toContain("<SimilarCard ");
    expect(code("feed/side-cards.tsx")).toMatch(/<FollowProduct [^>]*\bsmall\b/);
    const small = /small \? "([^"]*)"/.exec(code("feed/follow-product.tsx"))![1]!;
    expect([small, /max-sm:(?:min-)?h-\[44px\]/.test(small)]).toEqual([small, true]);
  });

  it("the category under the name, and the price", () => {
    // `tap-h` sets a height, which an inline link does not take; `tap` makes
    // it a box of its own (QE3).
    const category = /href=\{topicPath\(profile\.category\)\} className=\{`([^`]*)`\}/.exec(code(PAGE))![1]!;
    const price = /href=\{pricingPath\(pricing\)\}[^>]*className=\{`([^`]*)`\}/.exec(code(SIDE))![1]!;
    const box = (classes: string) => /(?:^|\s)(?:tap|(?:max-sm:)?inline-flex)(?=\s)/.test(classes);
    expect({ category: box(category), price: box(price) }).toEqual({ category: true, price: true });
  });
});

describe("every stage draws the one layout (2026-12-02)", () => {
  const page = code(PAGE);

  it("has no idea page: an idea draws the header card and the tabs like any listing", () => {
    expect(page).not.toContain("async function IdeaPage(");
    expect(page).not.toContain("pageKindOf");
    expect(page).not.toContain("data-idea-note");
    expect(code("[slug]/tabs.ts")).not.toContain("pageKindOf");
    expect(page).toContain("return <ShippingPage read={read!} profile={profile} tab={tab} cursor={cursor} />;");
  });

  it("asks nothing of an idea that it does not ask of every product", () => {
    // Follow, Upvote and Save are the acts at every stage; the stage is a
    // word on the page and decides no control but Try it and Open it.
    expect(headerOf(shippingOf(page))).not.toMatch(/stage === "/);
  });
});

describe("nothing personal is in the product page's server render (I6)", () => {
  const ROUTES = ["[slug]/page.tsx", "[slug]/updates/page.tsx", "[slug]/asks/page.tsx", "[slug]/crew/page.tsx", "[slug]/talk/page.tsx", "[slug]/updates/[cursor]/page.tsx"];

  it("is a server component that reads no session, cookie, header or query", () => {
    for (const file of [PAGE, SIDE, ...ROUTES]) {
      const source = code(file);
      expect([file, source.includes('"use client"')]).toEqual([file, false]);
      expect([file, /\b(readSession|cookies|headers)\s*\(/.test(source)]).toEqual([file, false]);
      expect([file, /from "next\/headers"/.test(source)]).toEqual([file, false]);
      expect([file, /from "\.\.\/(me|auth|studio)\//.test(source)]).toEqual([file, false]);
      // A page that reads its query is rendered per request.
      expect([file, /searchParams/.test(source)]).toEqual([file, false]);
    }
    for (const file of ROUTES) {
      expect([file, code(file).includes("export const revalidate = 60;")]).toEqual([file, true]);
    }
  });

  it("leaves who follows, who saved and who voted to the overlay controls", () => {
    const page = code(PAGE);
    // The page hands each control only what every visitor shares: the slug,
    // the public count, the address to come back to.
    expect(page).toContain("<FollowProduct slug={slug} returnTo={here} />");
    expect(page).toContain("<SaveControl slug={slug} />");
    for (const personal of ["isFollowing", "useOverlay", "useCrewOf", "useMaker", "following=", "saved=", "voted="]) {
      expect([personal, page.includes(personal)]).toEqual([personal, false]);
    }
    // And each control that knows is a client island reading the overlay.
    for (const file of ["feed/follow-product.tsx", "ui/save-control.tsx", "ui/vote-box.tsx", "help/help-card.tsx"]) {
      expect([file, code(file).startsWith('"use client"')]).toEqual([file, true]);
      expect([file, code(file).includes("useOverlay(")]).toEqual([file, true]);
    }
  });
});
