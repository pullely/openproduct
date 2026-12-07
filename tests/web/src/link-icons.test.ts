// Link icons (LI-1): a product's header links are a glyph and a short name,
// and a brand's mark only ever sits on a link to that brand's own host.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { linkGlyphOf, shortHost, shortRepository } from "@openproduct-web/app/[slug]/where-it-runs";

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../../web/src/app");
const read = (file: string) => readFileSync(resolve(APP_DIR, file), "utf-8");

describe("linkGlyphOf", () => {
  it("gives a brand's mark to its own hosts only", () => {
    expect(linkGlyphOf("https://github.com/vijayakrishnans/openproduct-crm")).toBe("github");
    expect(linkGlyphOf("https://www.producthunt.com/products/brokecrm")).toBe("producthunt");
    expect(linkGlyphOf("https://www.patreon.com/c/Atomicflee")).toBe("patreon");
    expect(linkGlyphOf("https://PATREON.com/x")).toBe("patreon");
  });

  it("never lends a mark to a look-alike host or a path", () => {
    expect(linkGlyphOf("https://github.com.example/x")).toBe("link");
    expect(linkGlyphOf("https://example.com/patreon.com")).toBe("link");
    expect(linkGlyphOf("https://patreon.com.evil.io/")).toBe("link");
  });

  it("falls back to the glyph it is asked for, and survives a bad address", () => {
    expect(linkGlyphOf("https://www.brokecrm.cloud", "site")).toBe("site");
    expect(linkGlyphOf("not a url")).toBe("link");
  });
});

describe("short names", () => {
  it("names a live address by its host, without www", () => {
    expect(shortHost("https://www.brokecrm.cloud/")).toBe("brokecrm.cloud");
    expect(shortHost("https://stage.acme.app/try")).toBe("stage.acme.app");
  });

  it("names a repository by its name", () => {
    expect(shortRepository("https://github.com/vijayakrishnans/openproduct-crm")).toBe("openproduct-crm");
    expect(shortRepository("https://gitlab.com/a/b.git")).toBe("b");
    expect(shortRepository("https://git.example.org/")).toBe("git.example.org");
  });
});

describe("the crew can find where links are edited (LI-2)", () => {
  it("puts an Edit beside the header's links, to the studio's About card, for the crew only", () => {
    const strip = read("[slug]/where-it-runs-strip.tsx");
    expect(strip).toContain('<SectionEditLink slug={profile.slug} card="about" what="the links and tip links" />');
    // The gate is SectionEditLink's own: nothing until the overlay says the
    // visitor is on the crew in a role that writes.
    expect(read("[slug]/maker/section-edit.tsx")).toContain("if (!writes || crew === null) return null;");
  });

  it("lists the links and tip links on the studio's About card, or offers to add them", () => {
    const card = read("studio/[org]/[profile]/sections.tsx");
    expect(card).toContain("<CardSubhead>Links</CardSubhead>");
    expect(card).toContain("<CardSubhead>Tip links</CardSubhead>");
    expect(card).toContain("Add a tip link (Patreon, Ko-fi, GitHub Sponsors)");
    expect(card).toContain("profile.tipLinks.map((link) => tipLinkLabel(link))");
  });
});

describe("support in the links row (SU-1)", () => {
  it("says Support for one tip link and names the platform for several", async () => {
    const { supportWords } = await import("@openproduct-web/app/[slug]/where-it-runs");
    expect(supportWords("Patreon", 1)).toBe("Support");
    expect(supportWords("Ko-fi", 2)).toBe("Support on Ko-fi");
  });

  it("treats a link and a tip link to the same place as one", async () => {
    const { sameAddress } = await import("@openproduct-web/app/[slug]/where-it-runs");
    expect(sameAddress("https://www.patreon.com/c/Atomicflee", "https://WWW.patreon.com/c/Atomicflee/")).toBe(true);
    expect(sameAddress("https://www.patreon.com/c/a", "https://www.patreon.com/c/b")).toBe(false);
  });

  it("drops a crew link that a tip link already covers", () => {
    const strip = read("[slug]/where-it-runs-strip.tsx");
    expect(strip).toContain("if (tips.some((tip) => sameAddress(tip.url, link.url))) continue;");
  });
});
