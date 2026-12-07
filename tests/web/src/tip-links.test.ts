// Tip links (TP1) on the website: where they are written and where they are
// drawn. The rules for what a tip link IS are tested in packages/contracts;
// what is pinned here is that every surface goes through them.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { planProfileSave } from "@openproduct-web/app/me/profile/plan";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const read = (file: string) => readFileSync(resolve(APP_DIR, file), "utf-8");

const BASE = {
  displayName: "Ada",
  bio: null,
  githubUrl: null,
  siteUrl: null,
  openToProject: false,
  handle: null,
  profilePublic: false,
  currentHandle: null,
  currentPublic: false,
};

describe("the buttons", () => {
  it("name a link by the contract's label, never by text somebody typed", () => {
    const src = read("ui/tip-links.tsx");
    expect(src).toContain("tipLinkLabel(link)");
    expect(src).not.toMatch(/link\.label/);
  });

  it("open a new tab, and pass no referrer, no ranking and no window handle", () => {
    const src = read("ui/tip-links.tsx");
    expect(src).toContain('target="_blank"');
    expect(src).toContain('rel="noopener noreferrer nofollow ugc"');
  });

  it("are drawn on a person's page and in a product's header card", () => {
    expect(read("people/[handle]/page.tsx")).toContain("<TipLinks links={profile.tipLinks}");
    // SU-1 — on a product, in the header's links row as "♥ Support".
    const strip = read("[slug]/where-it-runs-strip.tsx");
    expect(strip).toContain("for (const [index, tip] of tips.entries()) {");
    expect(strip).toContain('rel={link.glyph === "heart" ? "noopener noreferrer nofollow ugc" : "noreferrer noopener"}');
    expect(read("[slug]/product-page.tsx")).not.toContain("<TipLinks");
  });
});

describe("the forms", () => {
  it("Settings and Edit details each have a tip-links box", () => {
    expect(read("me/settings/page.tsx")).toContain('name="tipLinks"');
    expect(read("studio/[org]/[profile]/details/details-form.tsx")).toContain('name="tipLinks"');
  });

  it("send them only when the box was on the form, so an older form cannot clear them", () => {
    expect(read("studio/[org]/[profile]/actions/route.ts")).toContain('form?.has("tipLinks")');
    expect(planProfileSave(BASE).authored).not.toHaveProperty("tipLinks");
    expect(planProfileSave({ ...BASE, tipLinks: [] }).authored.tipLinks).toEqual([]);
    expect(planProfileSave({ ...BASE, tipLinks: ["https://ko-fi.com/ada"] }).authored.tipLinks).toEqual([
      "https://ko-fi.com/ada",
    ]);
  });

  it("names the field when core refuses it", () => {
    expect(read("me/settings/page.tsx")).toContain('case "tipLinks":');
  });
});

describe("the product page's Edit details writes tip links too", () => {
  it("reads the box into the patch core validates; an emptied box clears them", async () => {
    const { readProfilePatch } = await import("@openproduct-web/app/posts/crew-forms");
    expect(readProfilePatch({ tipLinks: "https://www.patreon.com/c/Atomicflee\n\n https://ko-fi.com/x " })).toEqual({
      tipLinks: ["https://www.patreon.com/c/Atomicflee", "https://ko-fi.com/x"],
    });
    expect(readProfilePatch({ tagline: "x", tipLinks: "" })).toEqual({ tagline: "x", tipLinks: [] });
    // An older form that never sent the box leaves them alone.
    expect(readProfilePatch({ tagline: "x" })).not.toHaveProperty("tipLinks");
  });

  it("draws the box with the Studio's hint, and the page hands it the saved ones", () => {
    const form = read("[slug]/maker/details-form.tsx");
    expect(form).toContain('name="tipLinks"');
    expect(form).toContain("tipLinks: tipLines,");
    expect(form).toContain("{TIP_LINKS_HINT}");
    expect(read("[slug]/maker/details.tsx")).toContain("tipLinks={tipLinksToText(tipLinks)}");
    expect(read("[slug]/product-page.tsx")).toContain("tipLinks={profile.tipLinks ?? []}");
  });
});
