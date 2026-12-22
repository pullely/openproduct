// The site's foundations: the palette, the faces, the type ladder, the
// card's skin, the page's ground and the logo. The values are the approved
// preview's (RD-1): a warm gray page under white cards, one teal for the act
// and for links, the system face at 14px, and the code-brackets logo.
//
// They are what every page INHERITS, so they are the values a later change can
// move by accident without a single page-level guard noticing: a hex nudged in
// the stylesheet, a sixth font file, a shadow back on a card. So they are
// pinned here, once, as the design writes them.
//
// SOURCE PINS, like the rest of this suite. The contrast of each pair is
// measured in `dark-ramp.test.ts`; this file holds that the VALUES are the
// design's and that the names components reach for resolve.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { oklchToHex } from "@openproduct-web/app/ui/og";
import * as design from "@openproduct-web/app/ui/design";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(__dirname, "../../../web");
const PERF = resolve(__dirname, "../../web-perf/src");
const read = (file: string) => readFileSync(resolve(WEB, file), "utf-8");
const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const CSS = read("src/styles/globals.css");
const TAILWIND = read("tailwind.config.mjs");
const LAYOUT = read("src/app/layout.tsx");

/** The first `:root { … }` block: where both ramps' values live. */
const ROOT = (() => {
  const open = CSS.indexOf("{", CSS.indexOf(":root {"));
  let depth = 0;
  for (let i = open; i < CSS.length; i += 1) {
    if (CSS[i] === "{") depth += 1;
    else if (CSS[i] === "}" && (depth -= 1) === 0) return CSS.slice(open + 1, i);
  }
  throw new Error(":root is not closed");
})();

/** A token's light value, as the `#RRGGBB` a browser paints. */
function hex(token: string): string {
  const m = new RegExp(`\\n\\s*--${token}:\\s*([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+);`).exec(ROOT);
  if (!m) throw new Error(`--${token} is not in :root`);
  return oklchToHex(Number(m[1]), Number(m[2]), Number(m[3])).toUpperCase();
}

// RD-1: a warm gray page, white cards on it, one teal accent, and neutral
// greys for everything else.
describe("the palette is the approved preview's", () => {
  // Token by token. The stylesheet stores OKLCH triples; what is pinned is
  // the hex each one paints, because the hex is what the design names.
  it.each([
    ["background", "#F4F2EE"], // page
    ["card", "#FFFFFF"], // white on the page, with a border as its edge
    ["popover", "#FFFFFF"],
    ["foreground", "#191919"], // text
    ["copy", "#191919"],
    ["muted-foreground", "#5E5E5E"], // muted
    ["faint", "#5E5E5E"], // one muted
    ["primary", "#0F7B6C"], // the act, in the one accent
    ["primary-foreground", "#FFFFFF"],
    ["secondary", "#EDEBE6"], // the stronger fill: the selected state
    ["muted", "#F6F5F1"], // the subtle fill
    ["accent", "#F6F5F1"], // row and nav hover
    ["sunken", "#F6F5F1"],
    ["well", "#F6F5F1"],
    ["page-fill", "#E2DFD7"], // the selected fill of a control on the page itself
    ["page-hover", "#EAE7E0"],
    ["border", "#DCD9D2"],
    ["line-soft", "#DCD9D2"],
    ["link", "#0F7B6C"], // a link wears the act's colour
    ["endorse", "#191919"], // the upvote's mark is text-coloured
    ["endorse-ink", "#191919"],
    ["endorse-soft", "#EDEBE6"],
    ["amber-soft", "#EDEBE6"],
    ["success", "#046C4A"], // green, for success only
    ["destructive", "#8E3B27"], // red, for danger only
    ["run-failed", "#B4533C"],
  ])("--%s paints %s", (token, expected) => {
    expect(hex(token)).toBe(expected);
  });

  it("has one accent in each ramp, and the act and a link share it", () => {
    const triple = (token: string) => new RegExp(`\\n\\s*--${token}:\\s*([\\d.]+ [\\d.]+ [\\d.]+);`).exec(ROOT)?.[1];
    expect(hex("dk-primary")).toBe("#5FD4C4");
    expect(triple("link")).toBe(triple("primary"));
    expect(triple("dk-link")).toBe(triple("dk-primary"));
  });

  it("paints no kind colour, in either ramp", () => {
    // Amber, lavender, slate and the seat's teal are retired. Their tokens
    // keep their names, because call sites read them, and carry no chroma to
    // speak of, so the accent is the only hue that asks to be pressed.
    const hued = Array.from(
      ROOT.matchAll(/\n\s*(--(?:dk-)?(?:amber|brand-amber|idea|version|seat|warning|info|agent|endorse)[\w-]*):\s*[\d.]+\s+([\d.]+)\s+[\d.]+;/g),
      (m) => [m[1]!, Number(m[2])] as const,
    );
    expect(hued.length).toBeGreaterThan(20);
    expect(hued.filter(([, chroma]) => chroma > 0.03)).toEqual([]);
  });

  it("makes the header's panel white under the text colour", () => {
    expect(hex("panel")).toBe("#FFFFFF");
    expect(hex("panel-foreground")).toBe("#191919");
    expect(hex("panel-muted")).toBe("#5E5E5E");
  });

  it("gives every new kind a Tailwind name that takes an opacity", () => {
    // Without `<alpha-value>` a utility with an opacity modifier is not
    // emitted at all — the failure is silent (see the config's own note).
    const entries: Array<[string, string]> = [
      ["amber", "DEFAULT"], ["amber", "ink"], ["amber", "soft"],
      ["idea", "DEFAULT"], ["idea", "deep"], ["idea", "soft"], ["idea", "wash"],
      ["version", "DEFAULT"], ["version", "soft"],
      ["seat", "DEFAULT"], ["seat", "ink"], ["seat", "soft"], ["seat", "wash"],
    ];
    for (const [family, member] of entries) {
      const token = member === "DEFAULT" ? family : `${family}-${member}`;
      const block = new RegExp(`\\n\\s*${family}: \\{([^}]*)\\}`).exec(TAILWIND)?.[1] ?? "";
      expect(block).toContain(`${member}: "oklch(var(--${token}) / <alpha-value>)"`);
    }
    expect(TAILWIND).toContain('sunken: "oklch(var(--sunken) / <alpha-value>)"');
    expect(TAILWIND).toContain('well: "oklch(var(--well) / <alpha-value>)"');
    // And no colour in the config is without it.
    const colours = TAILWIND.slice(TAILWIND.indexOf("colors: {"), TAILWIND.indexOf("borderRadius: {"));
    const bare = Array.from(code(colours).matchAll(/"oklch\(var\(--[\w-]+\)[^"]*"/g), (m) => m[0]).filter(
      (value) => !value.includes("/ <alpha-value>)"),
    );
    expect(bare).toEqual([]);
  });
});

// openproduct-left-rail LR1 (design §2): the system typeface. The four faces
// and six files OPR1 and UF2 shipped are gone, and no page fetches a font.
describe("the system typeface, no webfont", () => {
  it("ships no font file and declares none", () => {
    const fonts = resolve(WEB, "src/fonts");
    expect(existsSync(fonts) ? readdirSync(fonts) : []).toEqual([]);
    const layout = code(LAYOUT);
    expect(layout).not.toMatch(/next\/font/);
    expect(layout).not.toMatch(/\.woff2?/);
    expect(code(CSS)).not.toMatch(/@font-face|\.woff2?/);
  });

  it("holds the font budget at nothing", () => {
    const lane = readFileSync(resolve(PERF, "budgets.mjs"), "utf-8");
    expect(lane).toContain("const FONTS = { bytes: 0, files: 0 };");
    expect(lane).toContain("const FONTS_WITH_ITALIC = { bytes: 0, files: 0 };");
  });

  it("what every page's bundle draws with is seven class strings, in a file of their own (OPR-3)", () => {
    // `design.ts` holds every shared class string, and a bundler keeps a
    // module whole: a client component that imports one of them carries all
    // the ones any client component anywhere uses. The files below are in
    // EVERY page's bundle (the root layout's client piece, the error
    // boundary's panel, the feed's list and the reaction control every page
    // prefetches for the header's "Feed" link), so they import the small
    // file — measured by the wire lane at about a kilobyte per copy.
    const core = read("src/app/ui/design-core.ts");
    expect([...core.matchAll(/^export const (\w+) =/gm)].map((m) => m[1]).sort()).toEqual([
      "BTN_OUTLINE",
      "BTN_PRIMARY",
      "BTN_SOFT",
      "FOCUS",
      "PAGE_NARROW",
      "PAGE_TITLE",
      "SECTION_PAGE",
    ]);
    expect(code(core)).not.toMatch(/^import /m);
    for (const file of ["src/app/auth-notice.tsx", "src/app/ui/failure.tsx", "src/app/feed/feed-posts.tsx", "src/app/posts/reaction-control.tsx"]) {
      const source = code(read(file));
      expect([file, /from "[./a-z]*\/design-core"/.test(source)]).toEqual([file, true]);
      expect([file, /from "[./a-z]*\/design"/.test(source)]).toEqual([file, false]);
    }
    // There is still one place to import a class string from.
    expect(code(read("src/app/ui/design.ts"))).toContain(
      'export { BTN_OUTLINE, BTN_PRIMARY, BTN_SOFT, FOCUS, PAGE_NARROW, PAGE_TITLE, SECTION_PAGE } from "./design-core";',
    );
    for (const name of ["BTN_OUTLINE", "BTN_PRIMARY", "BTN_SOFT", "FOCUS", "PAGE_NARROW", "PAGE_TITLE", "SECTION_PAGE"]) {
      expect([name, (design as Record<string, unknown>)[name]]).toEqual([name, (core.match(new RegExp(`export const ${name} =\\s*"([^"]*)"`)) ?? [])[1]]);
    }
  });

  it("lands every face on the system stacks", () => {
    expect(CSS).toContain('--font-sans: -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto,');
    expect(CSS).toContain("--font-mono: ui-monospace, SFMono-Regular,");
    // The serif and the bar's face are retired: their names resolve to the
    // UI face, so a call site that still says `font-serif` draws in it.
    expect(CSS).toContain("--font-serif: var(--font-sans);");
    expect(CSS).toContain("--font-serif-italic: var(--font-sans);");
    expect(CSS).toContain("--font-bar: var(--font-sans);");
    expect(TAILWIND).toContain('sans: ["var(--font-sans)", "system-ui", "sans-serif"]');
    expect(TAILWIND).toContain('mono: ["var(--font-mono)", "ui-monospace", "monospace"]');
    expect(code(CSS)).not.toMatch(/hanken|lora|plex|geist|newsreader/i);
  });

  it("reaches no third-party host for a font", () => {
    expect(code(LAYOUT)).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(code(CSS)).not.toMatch(/@import|fonts\.(googleapis|gstatic)\.com/);
  });
});

describe("the type ladder is the redesign's", () => {
  const ladder = TAILWIND.slice(TAILWIND.indexOf("fontSize: {"), TAILWIND.indexOf("fontWeight: {"));
  const size = (name: string) => new RegExp(`\\n\\s*"?${name}"?: \\["([\\d.]+)px"`).exec(ladder)?.[1];

  it("has the design's sizes under their own names", () => {
    expect(size("mono-label")).toBe("10.5");
    expect(size("label")).toBe("11");
    expect(size("card-title")).toBe("16");
    expect(size("display")).toBe("40");
    expect(size("nozoom")).toBe("16"); // inputs, and the no-zoom floor
    expect(ladder).toContain('"mono-label": ["10.5px", { lineHeight: "1.3", letterSpacing: "0.12em" }]');
  });

  it("still resolves every name a component uses, each to the nearest design size", () => {
    expect(
      Object.fromEntries(
        ["xs", "dense", "sm", "mid", "base", "lg", "xl", "nozoom", "title", "2xl", "numeral"].map((n) => [n, size(n)]),
      ),
    ).toEqual({
      xs: "11",
      dense: "13",
      sm: "13",
      mid: "13",
      base: "14",
      lg: "14",
      xl: "16",
      nozoom: "16",
      title: "28",
      "2xl": "28",
      numeral: "28",
    });
  });

  it("holds no size the design does not have", () => {
    const sizes = Array.from(ladder.matchAll(/\["([\d.]+)px"/g), (m) => Number(m[1]));
    expect([...new Set(sizes)].sort((a, b) => a - b)).toEqual([10.5, 11, 13, 14, 16, 28, 40]);
  });

  it("stops at 600", () => {
    const weights = TAILWIND.slice(TAILWIND.indexOf("fontWeight: {"), TAILWIND.indexOf("extend: {"));
    expect(Array.from(code(weights).matchAll(/"(\d{3})"/g), (m) => Number(m[1])).every((w) => w <= 600)).toBe(true);
    expect(code(CSS)).not.toMatch(/font-weight:\s*(?:[7-9]00|bold)/);
  });

  it("sets the body at 14px on 20px, the same size as the root the rem reservations need", () => {
    expect(CSS).toMatch(/\n {2}body \{\n {4}font-size: 14px;\n {4}line-height: 1\.42857;\n {2}\}/);
    expect(CSS).toMatch(/html,\n {2}body \{[^}]*font-size: 14px;/);
  });

  it("draws the page title in the UI face at 32px/600, 27 on a phone (RD-1)", () => {
    expect(design.PAGE_TITLE).toBe(
      "m-0 text-[32px] font-semibold leading-[1.1] tracking-[-0.025em] text-foreground max-sm:text-[27px]",
    );
    expect(design.PAGE_TITLE).not.toContain("font-serif");
    // The small label: 12px/600, not monospace, not uppercase, not tracked.
    expect(design.EYEBROW).toBe("text-[12px] font-semibold text-muted-foreground");
  });
});

describe("bordered cards, pill controls", () => {
  it("draws a card at a 16px radius with a 1px border and no shadow (LR1)", () => {
    // White on the warm page, and the border is the edge in both ramps.
    expect(design.CARD).toBe("overflow-hidden rounded-[16px] border border-border bg-card");
    expect(design.PANEL).toBe("rounded-[16px] border border-border bg-card p-6");
    for (const name of ["TILE", "TILE_LINK", "EMPTY_NOTE", "BOARD_CARD", "SIDE_CARD", "SEGMENTS"] as const) {
      expect([name, design[name].includes("border border-border")]).toEqual([name, true]);
    }
    expect(CSS).toMatch(/--radius: 16px;/);
  });

  it("casts no drop shadow from any shared class", () => {
    const shared = Object.entries(design).filter(([, value]) => typeof value === "string") as Array<[string, string]>;
    // A `shadow` utility, with or without a variant — not `transition-shadow`,
    // which animates the focus ring.
    const casts = /(?:^|\s)(?:[\w-]+:)*shadow(?:-[\w[\]-]+)?(?=\s|$)/;
    expect(shared.filter(([, value]) => casts.test(value)).map(([name]) => name)).toEqual([]);
    // The two named shadows are hairline rings now: no offset, no blur.
    const shadows = TAILWIND.slice(TAILWIND.indexOf("boxShadow: {"), TAILWIND.indexOf("fontFamily: {"));
    const values = Array.from(code(shadows).matchAll(/(\w+): "([^"]+)"/g), (m) => [m[1]!, m[2]!]);
    expect(values.map(([name]) => name)).toEqual(["panel", "menu"]);
    for (const [, value] of values) expect(value).toMatch(/^0 0 0 1px /);
    // And the stylesheet's card recipes carry none.
    for (const selector of ["[data-card]", "[data-card]:hover", "[data-tile]", "[data-tile]:hover", ".cat-tile", ".cat-tile:hover", ".cat-card", ".cat-card:hover"]) {
      const at = CSS.indexOf(`\n  ${selector} {`);
      expect(at).toBeGreaterThan(-1);
      expect(CSS.slice(at, CSS.indexOf("}", at))).not.toContain("box-shadow");
    }
  });

  it("makes every button and chip a pill, and the primary one the accent", () => {
    for (const name of ["BTN_PRIMARY", "BTN_OUTLINE", "BTN_QUIET", "BTN_SMALL", "BTN_SOFT", "BTN_INK", "BTN_SEAT", "CHIP_BTN", "BADGE_SEAT"] as const) {
      expect(design[name]).toContain("rounded-full");
    }
    expect(design.BTN_PRIMARY).toContain("bg-primary");
    expect(design.BTN_PRIMARY).toContain("text-primary-foreground");
    // 40px buttons, 44px fields at the input size.
    for (const name of ["BTN_PRIMARY", "BTN_OUTLINE", "BTN_QUIET"] as const) expect(design[name]).toContain("h-[40px]");
    expect(design.FIELD).toContain("h-[44px]");
    expect(design.FIELD).toContain("text-nozoom");
    expect(design.TEXTAREA).toContain("text-nozoom");
  });
});

describe("the page's ground", () => {
  // openproduct-left-rail LR1 (design §1 rule 8): flat. No glow, no dot grid.
  it("is the page colour and nothing painted over it", () => {
    expect(code(CSS)).not.toMatch(/\n {2}body \{[^}]*background-image/);
    expect(code(CSS)).not.toMatch(/radial-gradient\(1100px/);
    expect(code(CSS)).not.toMatch(/oklch\(var\(--page-(?:glow|dot)\)/);
  });

  it("tells the browser's chrome the colour of the bar it sits on", () => {
    // The site's bar is at the top of every page and stays there, so the
    // browser's own chrome continues the bar and not the page under it.
    expect(code(read("src/app/shell/top-panel.tsx"))).toMatch(/<header className="site-bar sticky top-0 [^"]*\bbg-card\b/);
    expect(code(LAYOUT)).toContain(`themeColor: "${hex("card").toLowerCase()}"`);
  });
});

describe("the logo is the code-brackets tile", () => {
  // RD-1: a teal rounded tile, a pair of code brackets in white, and a gold
  // ring between them.
  it("draws the tile, the brackets and the ring inline, from one set of shapes", () => {
    const mark = code(read("src/app/shell/mark-shapes.ts")) + code(read("src/app/shell/logomark.tsx"));
    // The tile is the site's accent.
    expect(mark).toContain(`tile: "${hex("primary").toLowerCase()}",`);
    expect(mark).toContain('bracket: "#ffffff",');
    expect(mark).toContain('ring: "#f5be4f",');
    expect(mark).toContain('brackets: "M7.5 7.4L3.7 12l3.8 4.6M16.5 7.4L20.3 12l-3.8 4.6",');
    expect(mark).toContain('viewBox="0 0 24 24"');
    expect(mark).toContain('<rect width="24" height="24" rx="6" fill={MARK_SHAPES.tile} />');
    expect(mark).toContain('<path d={MARK_SHAPES.brackets} stroke={MARK_SHAPES.bracket} strokeWidth="2.4"');
    expect(mark).toContain('<circle cx="12" cy="12" r="2.6" stroke={MARK_SHAPES.ring} strokeWidth="2.2" />');
    // Decoration: the word or the link beside it says the name.
    expect(mark).toContain('aria-hidden="true"');
  });

  it("writes the name beside it as one drawing that follows the ramp and says itself", () => {
    const word = code(read("src/app/shell/wordmark.tsx"));
    expect(word).toContain('role="img" aria-label="openproduct"');
    expect(word).toContain('<path fill="currentColor" d={OPEN} />');
    expect(word).toContain('<path className="fill-primary" d={PRODUCT} />');
    const panel = code(read("src/app/shell/top-panel.tsx"));
    expect(panel).toContain("<Logomark ");
    expect(panel).toContain("<Wordmark ");
    // The link still says the brand where the word steps aside.
    expect(panel).toMatch(/aria-label="openproduct [^"]*home"/);
  });

  it("wears the same mark in the browser tab", () => {
    const icon = code(read("src/app/icon.svg/route.ts"));
    expect(icon).toContain('import { MARK_SHAPES } from "../shell/mark-shapes";');
    expect(icon).toContain('viewBox="0 0 24 24"');
    expect(icon).toContain('<rect width="24" height="24" rx="6" fill="${MARK_SHAPES.tile}"/>');
    expect(icon).toContain('<path d="${MARK_SHAPES.brackets}" stroke="${MARK_SHAPES.bracket}" stroke-width="2.4"');
    expect(icon).toContain('<circle cx="12" cy="12" r="2.6" stroke="${MARK_SHAPES.ring}" stroke-width="2.2"/>');
    expect(code(LAYOUT)).toContain('{ url: "/icon.svg", type: "image/svg+xml" },');
  });

  it("wears it at every address a browser or a phone asks for one (LR6)", () => {
    // A PNG of the same shapes, in the same 24-unit box, for the places that
    // will not take an SVG.
    const png = code(read("src/app/shell/mark-image.tsx"));
    expect(png).toContain('import { MARK_SHAPES } from "./mark-shapes";');
    expect(png).toContain('viewBox="0 0 24 24"');
    // Square for a home screen, which cuts its own corner.
    expect(png).toContain("rx={rounded ? 6 : 0} fill={MARK_SHAPES.tile} />");
    expect(png).toContain('<path d={MARK_SHAPES.brackets} stroke={MARK_SHAPES.bracket} strokeWidth="2.4"');
    expect(png).toContain('<circle cx="12" cy="12" r="2.6" stroke={MARK_SHAPES.ring} strokeWidth="2.2" />');
    const routes: Array<[string, string]> = [
      ["favicon.ico", "markImage(48)"],
      ["apple-icon.png", "markImage(180, false)"],
      ["icon-192.png", "markImage(192)"],
      ["icon-512.png", "markImage(512)"],
    ];
    for (const [route, call] of routes) {
      const source = code(read(`src/app/${route}/route.tsx`));
      expect([route, source.includes(call)]).toEqual([route, true]);
      expect([route, source.includes('export const dynamic = "force-static";')]).toEqual([route, true]);
    }
    const layout = code(LAYOUT);
    expect(layout).toContain('{ url: "/favicon.ico", sizes: "48x48", type: "image/png" },');
    expect(layout).toContain('apple: "/apple-icon.png",');
    expect(layout).toContain('manifest: "/manifest.webmanifest",');
    const manifest = code(read("src/app/manifest.webmanifest/route.ts"));
    for (const src of ["/icon.svg", "/icon-192.png", "/icon-512.png"]) expect(manifest).toContain(`src: "${src}"`);
    expect(manifest).toContain('theme_color: "#ffffff"');
  });
});
