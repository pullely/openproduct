// Link icons (LI-1): a product's header links are a glyph and a short name,
// and a brand's mark only ever sits on a link to that brand's own host.

import { linkGlyphOf, shortHost, shortRepository } from "@openproduct-web/app/[slug]/where-it-runs";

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
