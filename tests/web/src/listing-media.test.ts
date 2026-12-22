// MD2 — the listing's media panel, decided (openproduct-worldclass).
//
// The component draws; this module decides. What is pinned here is what a
// page may and may not show: a withdrawn screenshot is not shown, an empty
// list draws no panel, and no image can leave without its dimensions.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { authoredMedia, observedScreenshot, type MediaFact } from "@openproduct/contracts";
import {
  GALLERY_SIZES,
  HERO_SIZES,
  imageSourceOf,
  mediaPanelIsEmpty,
  mediaPanelOf,
  nextGalleryPosition,
  screenshotCaption,
} from "@openproduct-web/app/[slug]/media";

const NOW = new Date("2026-09-10T12:00:00.000Z");
const REF = `${"a".repeat(64)}.png`;
const asset = (kind: "hero" | "gallery", position = 0, id = `id-${kind}-${position}`) => ({
  id,
  kind,
  ref: REF,
  alt: `${kind} ${position}`,
  width: 1200,
  height: 630,
  position,
});

describe("what the panel shows", () => {
  it("splits the rows into hero, gallery in the maker's order, and the capture", () => {
    const media: MediaFact[] = [
      authoredMedia(asset("gallery", 2)),
      authoredMedia(asset("hero")),
      authoredMedia(asset("gallery", 0)),
      observedScreenshot({ ...asset("hero"), kind: "screenshot", id: "shot" }, "2026-09-01T00:00:00.000Z"),
    ];
    const plan = mediaPanelOf(media, NOW);
    expect(plan.hero?.value.kind).toBe("hero");
    expect(plan.gallery.map((g) => g.value.position)).toEqual([0, 2]);
    expect(plan.screenshot?.value.id).toBe("shot");
    expect(mediaPanelIsEmpty(plan)).toBe(false);
  });

  it("WITHDRAWS a screenshot past its window — not shown at all, not shown as old (OPC-7)", () => {
    const fresh = observedScreenshot({ ...asset("hero"), kind: "screenshot" }, "2026-08-12T00:00:00.000Z");
    const stale = observedScreenshot({ ...asset("hero"), kind: "screenshot" }, "2026-08-10T00:00:00.000Z");
    expect(mediaPanelOf([fresh], NOW).screenshot).not.toBeNull();
    expect(mediaPanelOf([stale], NOW).screenshot).toBeNull();
    // And a listing whose ONLY media is a withdrawn capture draws no panel.
    expect(mediaPanelIsEmpty(mediaPanelOf([stale], NOW))).toBe(true);
  });

  it("draws no panel for a listing with no media — the monogram is the stand-in, and there is no penalty (MD-3)", () => {
    expect(mediaPanelIsEmpty(mediaPanelOf([], NOW))).toBe(true);
  });
});

describe("what an <img> is given", () => {
  it("carries the row's own dimensions on every source, and addresses at the API origin", () => {
    const source = imageSourceOf(asset("hero"), "https://api.example.test/", HERO_SIZES);
    expect(source.width).toBe(1200);
    expect(source.height).toBe(630);
    expect(source.alt).toBe("hero 0");
    expect(source.src).toBe(`https://api.example.test/v1/media/${REF}`);
    // 1200 wide: the 160, 400 and 800 derivatives apply, then the original. Every
    // candidate is absolute, at the same origin the document was read from.
    expect(source.srcSet.split(", ")).toEqual([
      `https://api.example.test/v1/media/${"a".repeat(64)}/w160.webp 160w`,
      `https://api.example.test/v1/media/${"a".repeat(64)}/w400.webp 400w`,
      `https://api.example.test/v1/media/${"a".repeat(64)}/w800.webp 800w`,
      `https://api.example.test/v1/media/${REF} 1200w`,
    ]);
    expect(source.sizes).toBe(HERO_SIZES);
  });

  it("never upscales: an original narrower than every standard width has only itself", () => {
    const small = { ...asset("gallery"), width: 160, height: 120 };
    expect(imageSourceOf(small, "https://api.example.test", GALLERY_SIZES).srcSet).toBe(
      `https://api.example.test/v1/media/${REF} 160w`,
    );
  });

  it("captions a screenshot with the day it was taken, and the instant for the machine", () => {
    expect(screenshotCaption("2026-09-01T13:45:00.000Z")).toEqual({
      day: "2026-09-01",
      iso: "2026-09-01T13:45:00.000Z",
    });
  });
});

describe("the studio's next gallery slot", () => {
  it("fills the first hole rather than appending behind a gap", () => {
    const rows: MediaFact[] = [
      authoredMedia(asset("hero")),
      authoredMedia(asset("gallery", 0)),
      authoredMedia(asset("gallery", 1)),
      authoredMedia(asset("gallery", 3)),
    ];
    expect(nextGalleryPosition(rows)).toBe(2);
    expect(nextGalleryPosition([])).toBe(0);
    // The hero does not occupy a gallery slot.
    expect(nextGalleryPosition([authoredMedia(asset("hero"))])).toBe(0);
  });
});

// openproduct-studio OSD1 — the panel may not widen the column it sits in.
//
// The reading column was an implicit grid track, whose minimum is its items'
// min-content; the gallery strip's min-content is every thumbnail side by
// side. /chaseid at 1440px drew a 1389px column in a 790px track. Pinned at
// the source, because the defect is a class, not a behaviour a unit can see.
describe("the pictures hold their column", () => {
  const APP = resolve(dirname(fileURLToPath(import.meta.url)), "../../../web/src/app/[slug]");
  const read = (file: string) => readFileSync(resolve(APP, file), "utf-8");

  it("gives the reading column an explicit minmax(0,1fr) track", () => {
    // The track is explicit in the column of cards and in the two-column grid
    // it sits in, at both widths.
    expect(read("product-page.tsx")).toContain('<div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3" data-tab-panel={tab}>');
    expect(read("product-page.tsx")).toContain("<div className={SECTION_COLUMNS}>");
    const columns = readFileSync(resolve(APP, "../feed/side-columns.ts"), "utf-8");
    expect(columns).toMatch(/export const SECTION_COLUMNS =\s*"grid grid-cols-\[minmax\(0,1fr\)_280px\] [^"]*max-\[1100px\]:grid-cols-\[minmax\(0,1fr\)\]"/);
  });

  it("lets each picture shrink below its own width, two to a row", () => {
    const gallery = read("gallery.tsx");
    // Tailwind's `grid-cols-2` is `repeat(2, minmax(0, 1fr))`.
    expect(gallery).toMatch(/data-gallery className="[^"]*\bgrid-cols-2\b[^"]*"/);
    expect(gallery).toContain('<li key={picture.src} className="min-w-0">');
    expect(gallery).toContain('className="block aspect-video h-auto w-full object-cover object-top"');
  });
});

// RD-5 — the pictures are on About, and a press opens one large.
describe("the gallery on the page", () => {
  const APP = resolve(dirname(fileURLToPath(import.meta.url)), "../../../web/src/app/[slug]");
  const read = (file: string) => readFileSync(resolve(APP, file), "utf-8");

  it("draws the maker's pictures and the dated capture, and nothing where there are none", () => {
    const page = read("product-page.tsx");
    expect(page).toContain("const plan = mediaPanelOf(profile.media, new Date(now));");
    expect(page).toMatch(/\{plan\.gallery\.length > 0 \? \(\s*<Gallery pictures=/);
    expect(page).toContain("{plan.screenshot ? <Capture ");
    // The capture says that it is one, and when it was taken.
    expect(page).toContain("{SCREENSHOT_CAPTION_LEAD} <time dateTime={caption.iso}>{caption.day}</time>. {SCREENSHOT_CAPTION_TAIL}");
  });

  it("is a named list of links to the pictures themselves, each with the maker's words and its dimensions", () => {
    const gallery = read("gallery.tsx");
    expect(gallery).toContain("aria-label={GALLERY_LABEL}");
    expect(gallery).toContain("href={picture.src}");
    expect(gallery).toContain("alt={picture.alt}");
    expect(gallery).toContain("width={picture.width}");
    expect(gallery).toContain("height={picture.height}");
    // A modified click keeps the browser's own meaning.
    expect(gallery).toContain("if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;");
    // Large, it is a dialog with the picture's words for its name.
    expect(gallery).toContain("titleId={titleId}");
    expect(gallery).toMatch(/<h2 id=\{titleId\}[^>]*>\s*\{open\.alt\}/);
  });
});
