// The product page (openproduct-open-builds OB5; rebuilt to the boards
// `Product` and `ProductIdea` in openproduct-redesign OPR-3).
//
// What is pinned: the shipping page's header card (the stage badge beside the
// name, the pitch, the facts, the actions, the tabs as links), its side
// column (Crew, Built with, In the open, then the four figures — each a dash
// rather than a zero when it was not observed), the idea page's note, and
// that nothing personal and nothing of the maker view is in the server
// render. The page's source is `[slug]/product-page.tsx`; `[slug]/page.tsx`
// and the tab routes beside it are thin route files over it.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  BUILD_DETAILS_HEADING,
  BUILD_ROLES_HEADING,
  BUILD_STAT_LABEL,
  LAUNCH_HEALTH_HEADING,
  OBSERVED_FRAME_HEADING,
  rolesOpenLabel,
} from "@openproduct/contracts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const code = (file: string) =>
  readFileSync(resolve(APP_DIR, file), "utf-8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const PAGE = "[slug]/product-page.tsx";


/** One page's own source: from its function to the next top-level piece. */
const between = (source: string, from: string, to: string) => source.slice(source.indexOf(from), source.indexOf(to));
const shippingOf = (source: string) => between(source, "async function ShippingPage(", "function UpdatesTab(");

// openproduct-redesign OPR1 — THE FIGURES NO LONGER LEAD. The redesign's
// first finding is that the page counted instead of showing (design §1), and
// the `Product` board's header card carries no numbers at all. The four
// figures are still read, still in the contract's order and words, still a
// dash when unobserved — in the side column, under the board's own three
// cards.
describe("the four figures sit in the side column", () => {
  it("is four figures, in the contract's order and words, after the board's cards", () => {
    expect(Object.values(BUILD_STAT_LABEL)).toEqual(["Changes, 7 days", "Upvotes, 7 days", "Most active", "Last merge"]);
    const page = code(PAGE);
    expect(page).toContain("data-stat-strip");
    expect(page.match(/<Stat\b/g)).toHaveLength(4);
    // Not in the header card: in the side column, after Crew, Built with and
    // In the open.
    const shipping = shippingOf(page);
    const side = shipping.slice(shipping.indexOf("<aside className={BOARD_STACK}>"));
    const order = ["<CrewSideCard", "<BuiltWithCard", "<InTheOpenCard", "<RepositoryPanel"].map((mark) => side.indexOf(mark));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const header = shipping.slice(shipping.indexOf("id={HERO_ID}"), shipping.indexOf("className={BOARD_COLUMNS}"));
    expect(header).not.toContain("<Stat");
    expect(header).not.toContain("MetricValue");
    expect(between(page, "function RepositoryPanel(", "function AlternativesPanel(")).toContain("data-stat-strip");
  });

  it("draws each figure with the glyph the rows use", () => {
    const page = code(PAGE);
    for (const glyph of ["<ChangesIcon", "<UpvoteIcon", "<ActiveIcon", "<ClockIcon"]) {
      expect([glyph, page.includes(glyph)]).toEqual([glyph, true]);
    }
  });

  it("renders a dash, never a zero, for a figure nobody observed (OPC-C)", () => {
    const page = code(PAGE);
    expect(page).toContain("<MetricValue metric={merges} />");
    expect(page).toContain("<MetricValue metric={endorsementsRecent} />");
    expect(page).toContain("mostActiveRank === null ? (");
    expect(page).toContain("lastTouched ? agoOf(fromEpochSeconds(lastTouched.value), now) : DASH");
  });

  it("reads the rank from the front page's own order, never a second one", () => {
    const page = code(PAGE);
    expect(page).toContain("mostActiveRankOf(catalog, profile.slug)");
    expect(page).not.toMatch(/\.sort\(byMostActive\)/);
  });
});

describe("the rail says Code, Repo health and Activity", () => {
  it("names the three panels in the reader's words", () => {
    expect(OBSERVED_FRAME_HEADING).toBe("Code");
    expect(LAUNCH_HEALTH_HEADING).toBe("Repo health");
    expect(BUILD_DETAILS_HEADING).toBe("Activity");
    expect(code("[slug]/observed-row.tsx")).toContain("<CodeIcon");
    expect(code("[slug]/launch-health.tsx")).toContain("<HealthIcon");
  });

  it("puts the figures and the facts in the repository panel, each fact said once", () => {
    const page = code(PAGE);
    const details = between(page, "{BUILD_DETAILS_HEADING}", "function AlternativesPanel(");
    expect(details).toContain("observedNote(merges");
    expect(details).toContain("observedNote(endorsementsRecent");
    expect(details).toContain('label="Published"');
    // The category and licence are on the header's line of facts and the
    // About tab's tiles, the hosting is a Built with pill and the pricing an
    // In the open row: not here too.
    for (const moved of ['label="Category"', 'label="Hosting"', 'label="Pricing"']) {
      expect([moved, details.includes(moved)]).toEqual([moved, false]);
    }
  });
});

describe("seats, in the redesign's word", () => {
  it("says open seats on the product page, never people wanted", () => {
    // The contract's words still name the lists that have not been redrawn.
    expect(rolesOpenLabel(1)).toBe("1 role open");
    expect(BUILD_ROLES_HEADING).toBe("Open roles");
    const page = code(PAGE);
    // The header's last fact (board: "2 open seats"), singular for one.
    expect(page).toContain("{openSeatsLabel(openRoles.length)}");
    expect(page).toContain('return count === 1 ? "1 open seat" : `${count} open seats`;');
    // The card that says what each seat asks for is the board's: Open seats.
    expect(page).toContain('<CardHead id="seats-heading" title="Open seats">');
    // `people-wanted` survives only as the anchor other pages already link to.
    expect(page).toContain('export const SEATS_ANCHOR = "people-wanted";');
    expect(page).not.toContain("people wanted");
    expect(page).not.toContain("Where it needs people");
    expect(page).not.toContain("roles open");
  });

  it("draws a seat in teal — never the green of success, never red", () => {
    const page = code(PAGE);
    expect(page).toContain("text-seat-ink");
    expect(page).toContain("bg-seat-wash");
    expect(page).not.toMatch(/\b(?:bg|text)-success\b/);
    expect(page).not.toMatch(/\b(?:bg|text|border)-destructive\b/);
  });

  it("gives a seat one control: Take the seat, Requested from the overlay, or the crew's Edit seat", () => {
    const seats = code("[slug]/maker/seats.tsx");
    expect(seats).toContain('"use client"');
    // The door is the existing join flow on the console (OD4, S5); no door,
    // no button.
    expect(seats).toContain("href={`${consoleOrigin()}/join/${joinLinkRef}?from=openproduct`}");
    expect(seats).toContain("if (!joinLinkRef) return null;");
    // "Requested" is the visitor's own state: it comes with the overlay.
    expect(seats).toContain("const requested = useOpeningRequested(openingId);");
    expect(seats).toContain("Requested");
    expect(seats).toContain('{quiet ? "Take it" : "Take the seat"}');
    // The crew's control: "Edit seat" opens the seat's form in place; the
    // side card's quiet "Edit" is a link to where that form is.
    expect(seats).toContain("Edit seat");
    expect(seats).toContain("onClick={() => setSeatForm(slug, openingId)}");
    expect(seats).toContain("href={seatFormPath(slug, idea)}");
  });
});

// openproduct-redesign OPR-3 — the header card of board `Product`.
describe("the header card is the board's", () => {
  const page = code(PAGE);
  const shipping = shippingOf(page);
  const header = shipping.slice(shipping.indexOf("id={HERO_ID}"), shipping.indexOf("className={BOARD_COLUMNS}"));

  it("has ONE h1, and it is the product's name in the page title", () => {
    expect(shipping.match(/<h1\b/g)).toHaveLength(1);
    // One layout for every stage (2026-12-02): one page, one h1.
    expect(page.match(/<h1\b/g)).toHaveLength(1);
    expect(header).toContain("<h1 className={`${PAGE_TITLE} min-w-0 break-words`}>{slug}</h1>");
    // Lora 400 at 40px, 28 on a phone — the shared title, not a local size.
    expect(code("ui/design-core.ts")).toMatch(
      /export const PAGE_TITLE =\s*"m-0 text-\[26px\] font-semibold[^"]*max-sm:text-\[22px\]/,
    );
    expect(code("ui/design.ts")).toContain('export { BTN_OUTLINE, BTN_PRIMARY, BTN_SOFT, FOCUS, PAGE_NARROW, PAGE_TITLE } from "./design-core";');
  });

  it("wears the stage badge beside the name: ON STAGE · N OF M, the document's own stage and counts (SC-2)", () => {
    const mark = header.slice(header.indexOf("<h1"), header.indexOf("<ProductPitch"));
    expect(mark).toContain("<StageBadge stage={profile.stage} counts={profile.milestoneCounts} />");
    // The words are the shared stage module's, so no page spells its own.
    expect(page).not.toMatch(/SHIPPING ·|ON STAGE|IN PRODUCTION|\bOF \$\{/);
    const badge = code("ui/stage-badge.tsx");
    expect(badge).toContain("PRODUCT_STAGE_MARKS[stage]");
    expect(badge).toContain("isBuilt(stage) ? milestoneProgress(counts) : null");
    expect(badge).toContain("${tone.soft} ${tone.ink}");
  });

  it("draws a product's links INSIDE the header card, for everyone (SC-2, LR6)", () => {
    // openproduct-left-rail LR6: where it runs and the repository sit in
    // the header card, before its tabs — not a card of their own under it,
    // and not rows of the side column. LR-9: each is its address alone, with
    // no tile round it.
    const hero = shipping.slice(shipping.indexOf("id={HERO_ID}"));
    const card = hero.slice(0, hero.indexOf("</section>"));
    expect(card).toContain("<WhereItRunsStrip profile={profile} />");
    expect(card.indexOf("<WhereItRunsStrip profile={profile} />")).toBeLessThan(card.indexOf("<nav aria-label={PRODUCT_TABS_LABEL}"));
    expect(hero.slice(hero.indexOf("</section>"))).not.toContain("<WhereItRunsStrip");
    const links = code("[slug]/where-it-runs-strip.tsx");
    // Only what is there: no row for an environment with no address.
    expect(links).toContain(".filter((row) => row.url !== null)");
    expect(links).toContain("if (found.length === 0) return null;");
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
    // LR-9 — the workspace is not a link of the strip: it is the header's
    // second ink button.
    expect(links).not.toContain('key: "workspace"');
    expect(card).toMatch(/data-try-it className=\{BTN_INK\}[\s\S]*?<WorkspaceDoor profile=\{profile\} \/>/);
    expect(card.indexOf("<WorkspaceDoor profile={profile} />")).toBeLessThan(card.indexOf("<WhereItRunsStrip"));
    const strip = code("[slug]/where-it-runs-strip.tsx");
    expect(strip).not.toContain('"use client"');
    expect(strip).toContain("aria-label={WHERE_IT_RUNS_LABEL}");
    expect(strip).toContain("whereItRunsRows(whereItRunsOfProfile(profile))");
  });

  it("draws the cover band (when there is a cover), the logo, the pitch, the facts and the actions, in that order", () => {
    const order = ["className={COVER_PRODUCT}", "<ProductTile", "<h1", "<ProductPitch", "<HeroFacts>", "data-hero-actions"].map((mark) =>
      header.indexOf(mark),
    );
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // The pitch is the listing's one line, and the same paragraph for
    // everybody on the server.
    expect(header).toContain(
      '<ProductPitch slug={slug} tagline={profile.tagline} tryUrl={profile.tryUrl} links={profile.links ?? []} tipLinks={profile.tipLinks ?? []} start={stageStartOf(profile)} look="shipping" facets={facetsOf(profile)} />',
    );
    // The band is decoration and the desktop board's alone — and it is drawn
    // ONLY OVER A COVER (AK-1, owner 2026-12-10): a product without one
    // spends that room on itself.
    expect(shipping).toContain("const cover = heroOf(profile.media ?? []) !== null;");
    expect(header).toMatch(/\{cover \? \(\s*<div aria-hidden="true" className=\{COVER_PRODUCT\}>/);
    expect(header).toContain('<div aria-hidden="true" className={COVER_PRODUCT}>');
    // CB-1 — the studio's "background" (the hero image) fills the band; lazy,
    // decorative and from the srcset, so a phone never fetches it.
    expect(header).toContain("<CoverImage media={profile.media} />");
    const cover = page.slice(page.indexOf("function CoverImage("));
    expect(cover).toContain("const hero = heroOf(media ?? []);");
    expect(cover).toContain('alt=""');
    expect(cover).toContain('loading="lazy"');
    expect(cover).toContain("srcSet={image.srcSet}");
    expect(code("ui/design.ts")).toMatch(/export const COVER_PRODUCT =\s*"h-\[140px\][^"]*max-sm:hidden"/);
    // The logo at the board's 92px with the card's colour ringed round it
    // where it overlaps the band; 64px beside the name where there is none.
    expect(page).toContain("ring-[5px] ring-card");
    expect(page).toContain("sm:!h-[92px] sm:!w-[92px] sm:!rounded-[26px]");
    expect(page).toContain("sm:!h-[64px] sm:!w-[64px] sm:!rounded-[18px]");
    expect(header).toContain("className={cover ? HERO_TILE : HERO_TILE_PLAIN}");
  });

  it("states a fact only when the data has it, with no dot left dangling", () => {
    const facts = header.slice(header.indexOf("<HeroFacts>"), header.indexOf("</HeroFacts>"));
    for (const gate of [
      "{profile.category ? (",
      "{profile.licence ? ",
      "{profile.hosting ? ",
      "{profile.followers > 0 ? ",
      // AK-1 — how many asks are open, to their own tab.
      "{asks.length > 0 ? (",
      "{openRoles.length > 0 ? (",
    ]) {
      expect([gate, facts.includes(gate)]).toEqual([gate, true]);
    }
    // The separators are drawn between the facts that rendered, not typed
    // between the ones that might.
    expect(facts).not.toContain("·");
    expect(page).toContain("const facts = Children.toArray(children);");
    expect(page).toContain("if (facts.length === 0) return null;");
  });

  it("offers Follow, Help out and Try it — Try it only with `tryUrl`, Open it in production (SC-2)", () => {
    const actions = header.slice(header.indexOf("data-hero-actions"));
    // Two to a row on a phone (board `PhoneProduct`), and a third action
    // takes the whole row rather than half of one beside a hole.
    expect(actions).toContain("max-sm:grid max-sm:grid-cols-2 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2");
    // Follow follows the PRODUCT (owner rule 3).
    expect(actions).toMatch(/<FollowButton\s+kind="listing"\s+value=\{slug\}/);
    expect(page).not.toContain('kind="person"');
    // AK-1 — Help out goes to where the help is: the asks when any is open,
    // else the open seats on the Crew tab. No ask and no seat, no button.
    expect(shipping).toContain('const seatsHref = `${productTabPath(slug, "crew")}#${SEATS_ANCHOR}`;');
    expect(shipping).toContain('const asksHref = `${productTabPath(slug, "asks")}#${ASKS_ANCHOR}`;');
    expect(shipping).toContain("const helpHref = asks.length > 0 ? asksHref : openRoles.length > 0 ? seatsHref : null;");
    expect(actions).toMatch(/\{helpHref \? \(\s*<AppLink href=\{helpHref\} data-help-out className=\{BTN_SOFT\}>\s*Help out\s*<\/AppLink>/);
    // The actions sit on ONE LINE from `sm` up (owner, 2026-12-10): small
    // pills, by descendant selectors, since the row holds controls that
    // bring their own size. A phone keeps each control's own 44px target.
    expect(actions).toContain("${HERO_ACTION_SMALL}");
    expect(page).toMatch(/const HERO_ACTION_SMALL =\s*"sm:\[&_a\]:!h-\[32px\] sm:\[&_button\]:!h-\[32px\]/);
    expect(page.match(/HERO_ACTION_SMALL =\s*"([^"]*)"/)![1]!.split(" ").every((cls) => cls.startsWith("sm:"))).toBe(true);
    // Try it is the stage link the crew gave, Open it the production link
    // once the product is in production — or absent (`liveAction`).
    expect(shipping).toContain("const live = liveAction(profile);");
    expect(actions).toMatch(
      /\{live \? \(\s*<a href=\{live\.href\} rel="noreferrer noopener" data-try-it className=\{BTN_INK\}>\s*\{live\.label\}/,
    );
    expect(shipping.match(/Try it/g)).toBeNull();
    const where = code("[slug]/where-it-runs.ts");
    expect(where).toContain('if (profile.stage === "production" && where.production) return { label: "Open it", href: where.production.url };');
    // SC-4 — the crew's try link ?? the stage deploy's address.
    expect(where).toContain("const tryHref = profile.tryUrl ?? where.stage?.url ?? null;");
    expect(where).toContain('return tryHref ? { label: "Try it", href: tryHref } : null;');
    // No stand-in destination: not the live address, not the repository.
    expect(actions).not.toContain("profile.liveUrl");
    expect(actions).not.toMatch(/Try it[\s\S]{0,40}profile\.repoUrl/);
  });

  it("keeps Upvote, Save and Share in the header's secondary row", () => {
    expect(header).toMatch(/<SecondaryActs\s+profile=\{profile\}\s+upvote=\{<VoteBox slug=\{slug\}/);
    const acts = between(page, "function SecondaryActs(", "async function ShippingPage(");
    const order = ["{upvote}", "<SaveControl", "<ShareControl"].map((mark) => acts.indexOf(mark));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("no longer carries OPR1's interim outline: no anchor pills, no not-yet line, no section twice", () => {
    expect(page).not.toContain("SECTION_NAV_LABEL");
    expect(page).not.toContain("listingSections");
    expect(page).not.toContain("data-not-yet");
    expect(page).not.toContain("SEATS_HEADING");
    // The side Crew card steps aside on the Crew tab, which is the same
    // people and seats at full width.
    expect(shipping).toMatch(/\{tab === "crew" \? null : \(\s*<CrewSideCard/);
  });
});

describe("the side column is the board's three cards, then what the repository says", () => {
  const page = code(PAGE);
  const shipping = shippingOf(page);
  const side = shipping.slice(shipping.indexOf("<aside className={BOARD_STACK}>"));

  it("draws Crew, Built with and In the open in the board's order, each only with something in it", () => {
    const order = ["<CrewSideCard", "<BuiltWithCard", "<InTheOpenCard", "<RepositoryPanel", "<LaunchHealth", "<AlternativesPanel"].map(
      (mark) => side.indexOf(mark),
    );
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(page).toContain("if (maintainers.length === 0 && openRoles.length === 0 && !needsBuilder) return null;");
    expect(page).toContain("if (entries.length === 0) return null;");
    expect(page).toContain("if (!lead && !(emptyRepository && !profile.repoUrl) && !pricing) return null;");
    // 2026-12-01 — nothing twice on About: its Details card says the hosting
    // and the pricing, so the rail leaves them out there.
    expect(page).toContain('<BuiltWithCard entries={builtWithOf(profile, { hosting: tab !== "about" })} editSlug={slug} />');
    expect(page).toContain('<InTheOpenCard profile={profile} pricing={tab !== "about"} />');
  });

  it("lists the people, then every open seat as a teal row whose door is the seat's own control", () => {
    const crew = between(page, "export function CrewSideCard(", "export function OpenSeatsCard(");
    expect(crew).toContain("<CrewPeople maintainers={maintainers} />");
    expect(page).toContain("<PersonName");
    expect(crew).toContain("openRoles.map((role) => (");
    expect(crew).toContain("className={SEAT_ROW}");
    expect(crew).toContain("${SEAT_RING} h-[32px] w-[32px] border-[1.5px]");
    expect(crew).toContain("<SeatAction slug={slug} openingId={role.id} title={role.title} joinLinkRef={role.joinLinkRef} quiet idea={idea} />");
    expect(code("ui/design.ts")).toContain(
      'export const SEAT_ROW = "flex items-center justify-between gap-2.5 rounded-[14px] bg-seat-wash px-3 py-2.5";',
    );
  });

  it("makes Built with from the stack, the published components and the hosting, each said once", () => {
    expect(page).toContain("...profile.stack,");
    expect(page).toContain("...components.map((component) =>");
    expect(page).toContain('...(profile.hosting && options.hosting !== false ? [labelOf("hosting", profile.hosting) ?? profile.hosting] : []),');
    expect(page).toMatch(/export function builtWithOf\(profile: PublicProfile, options: \{ hosting\?: boolean \} = \{\}\): string\[\] \{[\s\S]*?\.\.\.new Set\(\[/);
    expect(page).toContain("className={STACK_PILL}");
  });

  it("names the pricing as a label and value row; the repository and workspace are the header's tiles (LR6)", () => {
    const open = between(page, "export function InTheOpenCard(", "export function shippedMark(");
    expect(open).toContain('<span className="text-muted-foreground">Pricing</span>');
    // What is left of Repository here is the sentence for a product with none.
    expect(open).toContain("{!profile.repoUrl && emptyRepository ? (");
    expect(open).not.toContain("Workspace</span>");
    expect(open).not.toContain("repositoryLabel(profile.repoUrl)");
  });
});

// openproduct-redesign OPR-3 — board `ProductIdea`.
describe("every stage draws the one layout (2026-12-02)", () => {
  const page = code(PAGE);
  const shipping = shippingOf(page);
  const header = shipping.slice(shipping.indexOf("id={HERO_ID}"), shipping.indexOf("className={BOARD_COLUMNS}"));

  it("has no idea page: an idea draws the header card and the tabs like any listing", () => {
    expect(page).not.toContain("async function IdeaPage(");
    expect(page).not.toContain("pageKindOf");
    expect(page).not.toContain("data-idea-note");
    expect(code("[slug]/tabs.ts")).not.toContain("pageKindOf");
    expect(page).toContain("return <ShippingPage read={read!} profile={profile} tab={tab} cursor={cursor} />;");
  });

  it("keeps what only an idea asks: I'd use this before Follow, and Needs a first builder", () => {
    const actions = header.slice(header.indexOf("data-hero-actions"));
    expect(actions).toMatch(/\{profile\.stage === "idea" \? \(\s*<WouldUseButton slug=\{slug\}/);
    expect(actions.indexOf("<WouldUseButton")).toBeLessThan(actions.indexOf("<FollowButton"));
    const use = code("[slug]/would-use.tsx");
    expect(use).toMatch(/export const WOULD_USE_LABEL = "I(?:\\u2019|\u2019)d use this";/);
    expect(use).toContain('useToggle("endorsed", slug, !pressed)');
    expect(shipping).toContain('needsBuilder={profile.stage === "idea" && profile.maintainers.length <= 1}');
    const crew = between(page, "export function CrewSideCard(", "export function OpenSeatsCard(");
    expect(crew).toContain("{IDEA_NEEDS_BUILDER}");
  });
});

describe("nothing personal is in the product page's server render (I6)", () => {
  const ROUTES = ["[slug]/page.tsx", "[slug]/updates/page.tsx", "[slug]/asks/page.tsx", "[slug]/crew/page.tsx", "[slug]/talk/page.tsx", "[slug]/updates/[cursor]/page.tsx"];

  it("is a server component that reads no session, cookie, header or query", () => {
    for (const file of [PAGE, ...ROUTES]) {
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
    expect(page).toMatch(
      /<FollowButton\s+kind="listing"\s+value=\{slug\}\s+followers=\{profile\.followers\}\s+returnTo=\{here\}\s+size="hero"\s+tone="outline"\s+countHidden\s+\/>/,
    );
    expect(page).toContain("<SaveControl slug={profile.slug} />");
    for (const personal of ["isFollowing", "useOverlay", "useCrewOf", "useMaker", "following=", "saved=", "voted="]) {
      expect([personal, page.includes(personal)]).toEqual([personal, false]);
    }
    // And the control that knows is a client island reading the overlay.
    const follow = code("ui/follow-button.tsx");
    expect(follow).toContain('"use client"');
    expect(follow).toContain("useOverlay(");
  });
});
