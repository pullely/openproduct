import { describe, expect, it } from "vitest";

import { SIGN_IN_PROVIDERS, SIGN_IN_WAYS, SIGN_IN_WAY_WORDS, isProviderId, isSignInProvider, signInWaysOf } from "./accounts.js";

const AT = "2026-12-31T12:00:00.000Z";

describe("the ways into an account", () => {
  it("answers an account nobody recorded as the platform's, never as one with no way in", () => {
    expect(signInWaysOf(null, null)).toEqual([{ way: "orunbase", addedAt: null }]);
  });

  it("lists what leads to the account, in one order", () => {
    expect(
      signInWaysOf({ home: "orunbase", githubAddedAt: AT, googleAddedAt: AT }, { verifiedAt: AT }).map((w) => w.way),
    ).toEqual([...SIGN_IN_WAYS]);
  });

  it("does not offer Orunbase as a way into an account made here", () => {
    expect(signInWaysOf({ home: "openproduct", githubAddedAt: AT, googleAddedAt: null }, null)).toEqual([
      { way: "github", addedAt: AT },
    ]);
  });

  it("names every way, and knows a provider from anything else", () => {
    for (const way of SIGN_IN_WAYS) expect(SIGN_IN_WAY_WORDS[way].length).toBeGreaterThan(0);
    for (const provider of SIGN_IN_PROVIDERS) expect(isSignInProvider(provider)).toBe(true);
    expect(isSignInProvider("orunbase")).toBe(false);
    expect(isSignInProvider(undefined)).toBe(false);
  });

  it("refuses a provider id that could be an address", () => {
    expect(isProviderId("583231")).toBe(true);
    expect(isProviderId("someone@example.com")).toBe(false);
    expect(isProviderId("")).toBe(false);
    expect(isProviderId(583231)).toBe(false);
  });
});
