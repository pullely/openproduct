// The privacy page: reachable from every page, and no promise the code breaks.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PRIVACY_CONTACT, PRIVACY_UPDATED } from "@openproduct-web/app/privacy/contact";
import { FOOTER_LINKS } from "@openproduct-web/app/shell/shell";
import { OPENPRODUCT_SUBJECT_REGISTRY } from "../../../packages/db/src/subject-registry";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const page = readFileSync(resolve(ROOT, "web/src/app/privacy/page.tsx"), "utf-8");

describe("the privacy page", () => {
  it("is linked from the footer, so from the home page", () => {
    expect(FOOTER_LINKS.some((link) => link.href === "/privacy")).toBe(true);
  });

  it("names an address or none, never a placeholder", () => {
    if (PRIVACY_CONTACT !== null) expect(PRIVACY_CONTACT).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/);
    expect(PRIVACY_UPDATED).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(page).not.toMatch(/TODO|\[your|example\.com/i);
  });

  it("says what goes with an account only where the registry deletes it", () => {
    const deleted = new Set(OPENPRODUCT_SUBJECT_REGISTRY.filter((c) => c.class === "theirs").map((c) => c.table));
    // "your profile, ways to sign in, follows and saved items go with it"
    for (const table of ["contributors", "credentials", "follows", "saved_products"]) expect([table, deleted.has(table)]).toEqual([table, true]);
    // "Posts in other people's conversations stay, without your name."
    expect(OPENPRODUCT_SUBJECT_REGISTRY.find((c) => c.table === "posts")?.class).toBe("anonymise");
  });

  it("promises no analytics, and the site loads none", () => {
    const layout = readFileSync(resolve(ROOT, "web/src/app/layout.tsx"), "utf-8");
    expect(layout).not.toMatch(/googletagmanager|gtag|posthog|plausible|cloudflareinsights/i);
  });
});
