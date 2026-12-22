// Rank marks on the listing page and the share card (openproduct-worldclass-v2 PP4).
//
// The rule lives in the contract (`marks.ts`, tested there). What is pinned
// here is what the web layer owns: the product page says a launch's place from
// the document and never by hand, beside a link to the board it came from; the
// share card carries only `cardMark`'s dated form.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { productCopy } from "@openproduct-web/app/ui/og";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const read = (file: string) => readFileSync(resolve(APP_DIR, file), "utf-8");
const code = (file: string) =>
  read(file)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("the page", () => {
  it("says where a launch placed from the document's own rank, never a literal badge", () => {
    // RD-5: the product page has no pill in its header. Each launch is a line
    // on About, with its place among that day's launches, and the day links
    // to the board it came from.
    const page = code("[slug]/product-page.tsx");
    const launches = page.slice(page.indexOf("function LaunchesCard("), page.indexOf("function UpdatesTab("));
    expect(page).toContain("<LaunchesCard launches={profile.launches} latest={profile.launch} />");
    expect(launches).toContain("if (launches.length === 0) return null;");
    expect(launches).toContain("{entry.rank !== null && entry.of !== null ? (");
    expect(launches).toContain("{ordinal(entry.rank)} of {entry.of}");
    expect(launches).toContain("title={`${entry.counted ?? 0} upvotes counted on ${entry.day}${");
    expect(launches).toContain("href={`/launches/${entry.day}`}");
    // A day nobody has ranked yet says that, rather than nothing.
    expect(launches).toContain("not yet ranked");
    // A badge the contract did not derive is a badge somebody conferred.
    expect(page).not.toMatch(/>\s*#1 today\s*</);
    expect(page).not.toMatch(/firstToday/);
  });

  it("hands the share card's alt the same dated mark the card draws", () => {
    const page = code("[slug]/product-page.tsx");
    expect(page).toContain("productCopy(profile.slug, profile.tagline, cardMark(profile.launch))");
  });
});

describe("the share card", () => {
  it("carries the mark as a string or nothing, and draws it only when present", () => {
    expect(productCopy("my-product", "A tiny CLI").mark).toBeNull();
    const marked = productCopy("my-product", "A tiny CLI", "#1 on 9 Sept");
    expect(marked.mark).toBe("#1 on 9 Sept");
    expect(marked.alt).toBe("my-product — A tiny CLI · #1 on 9 Sept");
    const card = code("og/card.tsx");
    expect(card).toMatch(/\{copy\.mark \? \(/);
    const route = code("og/product/[slug]/route.tsx");
    expect(route).toContain("cardMark(profile.launch)");
  });
});
