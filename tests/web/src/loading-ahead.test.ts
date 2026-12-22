// Pages that are there before the press, and what is drawn when they are not.
//
// Reading ahead costs a reader's data and the site's requests, so what is
// pinned is mostly what it must NOT do: ask for a personal page, ask for the
// page the reader is on, ask on behalf of somebody saving data, or put
// anything in the document.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PENDING_AFTER_MS, pendingShape } from "@openproduct-web/app/shell/pending-shape";
import { SECTIONS } from "@openproduct-web/app/shell/shell";
import { WARM_ATTRIBUTE, WARM_FOR_MS, goneStale, warmTargets } from "@openproduct-web/app/shell/warm-targets";
import { sparing, whenIdle } from "@openproduct-web/app/ui/lightly";
import { UNWARMED_PREFIXES } from "@openproduct-web/app/ui/warmable";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const code = (file: string) =>
  readFileSync(resolve(APP_DIR, file), "utf-8")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("what an idle page reads ahead", () => {
  it("is the other sections, then what the page marked, each once", () => {
    expect(warmTargets("/")).toEqual(["/products", "/help-wanted"]);
    expect(warmTargets("/products")).toEqual(["/", "/help-wanted"]);
    expect(warmTargets("/ackstack", ["/ackstack/updates", "/ackstack/talk", "/ackstack/updates"])).toEqual([
      "/",
      "/products",
      "/help-wanted",
      "/ackstack/updates",
      "/ackstack/talk",
    ]);
  });

  it("never the page the reader is on", () => {
    for (const path of [...SECTIONS.map((section) => section.href), "/ackstack", "/products/by/newest"]) {
      expect([path, warmTargets(path, [path, "/ackstack/crew"]).includes(path)]).toEqual([path, false]);
    }
  });

  it("never a personal page, a sign-in or another site, whatever a page marks", () => {
    const marked = [
      ...UNWARMED_PREFIXES,
      ...UNWARMED_PREFIXES.map((prefix) => `${prefix}/anything`),
      "/search?q=x",
      "https://example.com/",
      "//example.com/",
      "#people-wanted",
      "",
    ];
    expect(warmTargets("/topics", marked)).toEqual(SECTIONS.map((section) => section.href));
  });

  it("is a short list, however many links are marked", () => {
    const many = Array.from({ length: 40 }, (_, n) => `/product-${n}`);
    expect(warmTargets("/", many).length).toBeLessThanOrEqual(8);
  });

  it("the marks are on the sort, a product's tabs, and the products a list names", () => {
    expect(WARM_ATTRIBUTE).toBe("data-warm");
    expect(code("feed/sort-control.tsx")).toContain('data-warm=""');
    expect(code("[slug]/product-page.tsx")).toContain('data-warm=""');
    expect(code("feed/product-card.tsx")).toContain('<AppLink href={page} data-warm=""');
    expect(code("posts/post-card.tsx")).toContain('<AppLink href={href} data-warm=""');
  });

  it("asks one at a time, each when the browser is idle again, and stops when the reader moves on", () => {
    const warm = code("shell/warm-sections.tsx");
    expect(warm.match(/router\.prefetch\(/g)).toHaveLength(1);
    expect(warm).toMatch(/router\.prefetch\([^;]*\);\s*cancel = whenIdle\(step\);/);
    expect(warm).toMatch(/return \(\) => \{\s*cancel\(\);/);
    expect(warm).toContain("return null;");
  });
});

describe("a tab left open", () => {
  it("is read ahead again once what it holds has gone stale, and not before", () => {
    expect(WARM_FOR_MS).toBe(300_000);
    expect(goneStale(1_000, 1_000 + WARM_FOR_MS - 1)).toBe(false);
    expect(goneStale(1_000, 1_000 + WARM_FOR_MS)).toBe(true);
  });

  it("on the reader's return, never on a timer, and only while the page is in front", () => {
    const warm = code("shell/warm-sections.tsx");
    expect(warm).not.toMatch(/setInterval|setTimeout/);
    expect(warm).toMatch(/document\.visibilityState !== "visible" \|\| !goneStale\(readAt, Date\.now\(\)\)\) return;/);
    expect(warm).toContain('addEventListener("visibilitychange", back)');
    expect(warm).toContain('removeEventListener("visibilitychange", back)');
    expect(warm.match(/window\.(add|remove)EventListener\(sign, back/g)).toHaveLength(2);
  });
});

describe("a reader who asked to be spared is", () => {
  it("nothing is read ahead for somebody saving data or on a slow connection", () => {
    expect(sparing({ saveData: true })).toBe(true);
    expect(sparing({ saveData: true, effectiveType: "4g" })).toBe(true);
    for (const effectiveType of ["slow-2g", "2g", "3g"]) {
      expect([effectiveType, sparing({ effectiveType })]).toEqual([effectiveType, true]);
    }
  });

  it("everybody else gets it, and so does a browser that does not say", () => {
    expect(sparing({ saveData: false, effectiveType: "4g" })).toBe(false);
    expect(sparing({ effectiveType: "4g" })).toBe(false);
    expect(sparing({})).toBe(false);
    expect(sparing(undefined)).toBe(false);
  });

  it("does nothing on the server, and hands back a cancel all the same", () => {
    let ran = false;
    const cancel = whenIdle(() => {
      ran = true;
    });
    expect(() => cancel()).not.toThrow();
    expect(ran).toBe(false);
  });

  it("a list asks the same question before it adds a page by itself", () => {
    const ahead = code("ui/use-ahead.ts");
    expect(ahead).toMatch(/if \(!on \|\| !at \|\| sparing\(\)/);
    // The button is there for them: each list keeps its link or its button.
    expect(code("feed/feed-posts.tsx")).toContain("data-feed-next");
    expect(code("feed/product-list.tsx")).toContain("data-catalogue-next");
    expect(code("help-wanted/help-list.tsx")).toMatch(/onClick=\{more\}[\s\S]*?Show more/);
  });
});

describe("the shape of a page on its way", () => {
  it("is the feed's, the products', the help list's or a product's", () => {
    const shapes: readonly [string, ReturnType<typeof pendingShape>][] = [
      ["/", "feed"],
      ["/feed/abc", "feed"],
      ["/products", "products"],
      ["/products/by/newest", "products"],
      ["/products/stage/ideas?x=1", "products"],
      ["/help-wanted", "help"],
      ["/help-wanted#product-ackstack", "help"],
      ["/ackstack", "product"],
      ["/ackstack#people-wanted", "product"],
    ];
    for (const [href, shape] of shapes) expect([href, pendingShape(href)]).toEqual([href, shape]);
  });

  it("is nothing for a page with no shape of its own, so the old page stays", () => {
    for (const href of ["/me", "/activity", "/search?q=x", "/people", "/@ada", "/docs", "/signin", "/studio", "/ackstack/posts/ppo_1", "/ackstack/updates", "/productsx/y"]) {
      expect([href, pendingShape(href)]).toEqual([href, null]);
    }
  });

  it("waits a moment, so a page that was read ahead never flashes grey", () => {
    expect(PENDING_AFTER_MS).toBeGreaterThanOrEqual(80);
    expect(PENDING_AFTER_MS).toBeLessThanOrEqual(300);
    const page = code("shell/pending-page.tsx");
    expect(page).toContain("setTimeout(() => setShape(next), PENDING_AFTER_MS)");
    expect(page).toContain("return () => clearTimeout(timer);");
  });

  it("says Loading once, and keeps the grey out of the accessibility tree", () => {
    const page = code("shell/pending-page.tsx");
    expect(page).toMatch(/<p role="status" className="sr-only">\s*Loading\s*<\/p>/);
    expect(page).toContain('<div className={SECTION_PAGE} aria-hidden="true">');
  });

  it("stands under the bar, at the bar's own height", () => {
    const bar = /box-border flex h-\[(\d+)px\][^"]*max-sm:h-\[(\d+)px\]/.exec(code("shell/top-panel.tsx"));
    expect(bar).not.toBeNull();
    const page = code("shell/pending-page.tsx");
    expect(page).toContain(`sticky top-[${bar![1]}px]`);
    expect(page).toContain(`max-sm:top-[${bar![2]}px]`);
  });
});

describe("neither is in anybody's document (I6)", () => {
  it("the layout mounts both, and the server draws nothing for either", () => {
    const layout = code("layout.tsx");
    expect(layout.match(/<WarmSections \/>/g)).toHaveLength(1);
    expect(layout.match(/<PendingPage \/>/g)).toHaveLength(1);
    // Beside the page rather than round it: the page is not a child of either.
    expect(layout).toMatch(/<PendingPage \/>\s*<div id="content"/);
    const page = code("shell/pending-page.tsx");
    expect(page.startsWith('"use client";')).toBe(true);
    // The server's snapshot is an idle navigation, and idle draws nothing.
    expect(page).toContain("useSyncExternalStore(subscribeNavigation, navigationState, idleNavigation)");
    expect(page).toContain("if (shape === null) return null;");
  });

  it("the grey page is not a `loading.tsx`: a boundary there turns a 404 into a 200", () => {
    for (const segment of ["", "[slug]/", "feed/", "products/", "help-wanted/"]) {
      expect([segment, existsSync(resolve(APP_DIR, `${segment}loading.tsx`))]).toEqual([segment, false]);
    }
    expect(code("shell/pending-page.tsx")).not.toMatch(/Suspense/);
  });
});
