// /studio/link signs a visitor in with Orunbase when they arrive with a grant.
//
// The Orunbase console's "Deploy to OpenProduct" makes the person's
// openproduct account, workspace and listing grant with their Orunbase
// session, then hands off here. They have nothing to sign up for, and an
// email-and-password account is not the subject the grant names, so the
// signed-out branch skips the sign-in card and starts the Orunbase handshake.
// With no grant the ordinary door stands.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { sanitizeReturnTo } from "@openproduct-web/app/auth/auth";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const PAGE = readFileSync(resolve(APP_DIR, "studio/link/page.tsx"), "utf-8");

describe("/studio/link, signed out", () => {
  it("goes straight to the Orunbase handshake when it holds a grant", () => {
    expect(PAGE).toContain('const ORUNBASE_SIGN_IN = "/auth/start?return_to=%2Fstudio%2Flink";');
    expect(PAGE).toContain('window.location.assign(handoff ? ORUNBASE_SIGN_IN : "/signin?return_to=%2Fstudio%2Flink");');
  });

  it("lands back on /studio/link, a return the handshake accepts", () => {
    expect(sanitizeReturnTo(decodeURIComponent("%2Fstudio%2Flink"))).toBe("/studio/link");
  });

  it("stashes the grant before it leaves, so the round trip keeps it", () => {
    expect(PAGE.indexOf("sessionStorage.setItem(STORAGE_KEY")).toBeGreaterThan(-1);
    expect(PAGE.indexOf("sessionStorage.setItem(STORAGE_KEY")).toBeLessThan(PAGE.indexOf("ORUNBASE_SIGN_IN :"));
  });
});
