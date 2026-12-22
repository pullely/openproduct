// The way back on a product page (RD-5, `ui/trail.ts`).
//
// "Back" names the list the reader came from and goes to where they left it,
// which only a step back through history restores. So what is pinned is the
// counting: which list is behind this page, how many steps away it is, and
// when the answer is that no list is.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { TRAIL_SECTIONS, listBehind, sectionOfPath, trail, trailAfter, trailLanded, trailStepped } from "@openproduct-web/app/ui/trail";

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../../web/src/app");
const code = (file: string) =>
  readFileSync(resolve(APP_DIR, file), "utf-8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("the trail is the pages this tab landed on, in order", () => {
  it("adds a page, and not the same page twice in a row", () => {
    expect(trailAfter([], "/", false)).toEqual(["/"]);
    expect(trailAfter(["/"], "/ackstack", false)).toEqual(["/", "/ackstack"]);
    const same = ["/", "/ackstack"];
    expect(trailAfter(same, "/ackstack", false)).toBe(same);
    // Visited again by a link, it is a later page.
    expect(trailAfter(["/", "/ackstack"], "/", false)).toEqual(["/", "/ackstack", "/"]);
  });

  it("drops what is after the page a step back lands on", () => {
    expect(trailAfter(["/products", "/ackstack", "/ackstack/crew"], "/ackstack", true)).toEqual(["/products", "/ackstack"]);
    // The nearest visit, not the first.
    expect(trailAfter(["/", "/ackstack", "/", "/freeploy"], "/", true)).toEqual(["/", "/ackstack", "/"]);
    // A step to a page from before the trail began starts it again.
    expect(trailAfter(["/ackstack"], "/products", true)).toEqual(["/products"]);
  });

  it("keeps the last fifty pages", () => {
    let long: readonly string[] = [];
    for (let n = 0; n < 80; n += 1) long = trailAfter(long, `/p${n}`, false);
    expect(long).toHaveLength(50);
    expect(long.at(-1)).toBe("/p79");
    expect(long[0]).toBe("/p30");
  });

  it("does not change the list it was given", () => {
    const before = Object.freeze(["/", "/ackstack"]) as readonly string[];
    trailAfter(before, "/freeploy", false);
    trailAfter(before, "/", true);
    expect(before).toEqual(["/", "/ackstack"]);
  });
});

describe("which list a page belongs to", () => {
  it("is Home, Products or Help wanted, with their later and filtered pages", () => {
    const labelOf = (path: string) => sectionOfPath(path)?.label ?? null;
    expect(TRAIL_SECTIONS.map((section) => labelOf(section.path))).toEqual(["Home", "Products", "Help wanted"]);
    expect(labelOf("/feed/WzEyXQ")).toBe("Home");
    expect(labelOf("/products/stage/ideas")).toBe("Products");
    expect(labelOf("/products/by/newest")).toBe("Products");
    expect(labelOf("/help-wanted/stage/building")).toBe("Help wanted");
  });

  it("is none for a product, a person or a name that only begins like a list's", () => {
    for (const path of ["/ackstack", "/@ada", "/search", "/products-weekly", "/help-wanted-now", "/feed"]) {
      expect([path, sectionOfPath(path)]).toEqual([path, null]);
    }
  });
});

describe("the list behind a product's page", () => {
  const behind = (pages: readonly string[], slug = "ackstack") => {
    const found = listBehind(pages, slug);
    return found && [found.section.path, found.steps];
  };

  it("counts the steps back through the product's own tabs", () => {
    expect(behind(["/products", "/ackstack"])).toEqual(["/products", 1]);
    expect(behind(["/", "/ackstack", "/ackstack/crew", "/ackstack/talk"])).toEqual(["/", 3]);
    expect(behind(["/", "/products", "/ackstack"])).toEqual(["/products", 1]);
    // An ask's page is under its product.
    expect(behind(["/help-wanted", `/ackstack/help/ask_${"0".repeat(32)}`, "/ackstack"])).toEqual(["/help-wanted", 2]);
    // The list as it was filtered: the section's name, and the step that
    // goes to the filtered page.
    expect(behind(["/products", "/products/stage/ideas", "/ackstack"])).toEqual(["/products", 1]);
  });

  it("is no list when the reader came another way", () => {
    expect(behind([])).toBeNull();
    // Straight in, from outside.
    expect(behind(["/ackstack"])).toBeNull();
    // By way of a person, or of another product.
    expect(behind(["/products", "/@ada", "/ackstack"])).toBeNull();
    expect(behind(["/products", "/freeploy", "/ackstack"])).toBeNull();
    // A product whose name begins with this one's is another product.
    expect(behind(["/products", "/ackstack-pro", "/ackstack"])).toBeNull();
  });
});

describe("the tab's own trail", () => {
  it("takes one landing after a step as that step, and the next as a visit", () => {
    trailLanded("/products");
    trailLanded("/ackstack");
    trailLanded("/ackstack/crew");
    trailStepped();
    trailLanded("/ackstack");
    expect(trail()).toEqual(["/products", "/ackstack"]);
    trailLanded("/products");
    expect(trail()).toEqual(["/products", "/ackstack", "/products"]);
  });

  it("is kept in memory only, by the shell, from the path alone", () => {
    expect(code("ui/trail.ts")).not.toMatch(/localStorage|sessionStorage|document\.|fetch\(|search|hash/);
    const shell = code("shell/navigation-progress.tsx");
    expect(shell).toContain("trailLanded(pathname);");
    expect(shell).toContain('window.addEventListener("popstate", trailStepped);');
  });
});

describe("the link on the page", () => {
  const link = code("[slug]/back-link.tsx");

  it("says Products to everybody in the cached page, and learns the list after load", () => {
    expect(link).toContain('const PRODUCTS: TrailSection = { path: "/products", label: "Products" };');
    expect(link).toContain("const section = behind?.section ?? PRODUCTS;");
    expect(link).toContain("React.useState<{ section: TrailSection; steps: number } | null>(null)");
    // Without the script it is a link to the list.
    expect(link).toContain("href={section.path}");
    expect(link).toContain('<span className="sr-only">Back to </span>');
    expect(link).toContain("max-sm:min-h-[44px]");
  });

  it("steps back only when the list is where the link says, and leaves a modified click alone", () => {
    expect(link).toContain("if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;");
    expect(link).toContain("if (!now || now.section.path !== section.path) return;");
    expect(link).toContain("if (now.steps === 1) router.back();");
    expect(link).toContain("else window.history.go(-now.steps);");
  });
});
