import { describe, expect, it } from "vitest";

import {
  MAX_TIP_LINKS,
  parseTipLinks,
  tipLinkLabel,
  tipLinksFromText,
  tipLinksOf,
  tipLinksToText,
} from "./tip-links.js";

describe("tip links (TP1)", () => {
  it("reads the platform from the address, never from a label", () => {
    expect(
      parseTipLinks([
        "https://www.patreon.com/ada",
        "https://ko-fi.com/ada",
        "https://buymeacoffee.com/ada",
        "https://github.com/sponsors/ada",
        "https://opencollective.com/acme",
        "https://liberapay.com/ada",
        "https://paypal.me/ada",
        "https://shop.example.com/tip",
      ]),
    ).toEqual({
      links: [
        { platform: "patreon", url: "https://www.patreon.com/ada" },
        { platform: "ko-fi", url: "https://ko-fi.com/ada" },
        { platform: "buymeacoffee", url: "https://buymeacoffee.com/ada" },
        { platform: "github-sponsors", url: "https://github.com/sponsors/ada" },
        { platform: "opencollective", url: "https://opencollective.com/acme" },
        { platform: "liberapay", url: "https://liberapay.com/ada" },
        { platform: "paypal", url: "https://paypal.me/ada" },
        { platform: "other", url: "https://shop.example.com/tip" },
      ],
    });
  });

  it("never lets a look-alike host borrow a platform's name", () => {
    for (const url of [
      "https://patreon.com.evil.example/ada",
      "https://evil.example/patreon.com/ada",
      "https://github.com/ada",
      "https://www.paypal.com/signin",
      "https://patreon.com@evil.example/ada",
    ]) {
      const parsed = parseTipLinks([url]);
      if ("links" in parsed) {
        expect(parsed.links[0]?.platform).toBe("other");
        // Drawn by its real host, never by a platform's name.
        expect(tipLinkLabel(parsed.links[0]!)).toBe(new URL(url).hostname.replace(/^www\./, ""));
      }
    }
    // A user name in the address is refused outright.
    expect(parseTipLinks(["https://patreon.com@evil.example/ada"])).toEqual({
      error: "Tip link 1 must not carry a user name or password",
    });
  });

  it("labels a platform by its name and an other link by its host", () => {
    expect(tipLinkLabel({ platform: "ko-fi", url: "https://ko-fi.com/ada" })).toBe("Ko-fi");
    expect(tipLinkLabel({ platform: "other", url: "https://www.shop.example.com/x" })).toBe("shop.example.com");
  });

  it("refuses http, a platform's home page, a second of one platform and a second other, by name", () => {
    expect(parseTipLinks("x")).toEqual({ error: "Tip links must be a list" });
    expect(parseTipLinks(["http://ko-fi.com/ada"])).toEqual({ error: "Tip link 1 must start with https://" });
    expect(parseTipLinks(["https://patreon.com/"])).toEqual({
      error: "Tip link 1 is Patreon's home page; use the address of your own page there",
    });
    expect(parseTipLinks(["https://ko-fi.com/a", "https://ko-fi.com/b"])).toEqual({
      error: "Tip link 2: you already have a Ko-fi link",
    });
    expect(parseTipLinks(["https://a.example/x", "https://b.example/y"])).toEqual({
      error: "Tip link 2: only one address that is not a listed platform",
    });
    expect(parseTipLinks(["not a url"])).toEqual({ error: "Tip link 1 does not look like a web address" });
    expect(parseTipLinks([`https://ko-fi.com/${"a".repeat(200)}`])).toEqual({
      error: "Tip link 1: the address is at most 200 characters",
    });
    const many = Array.from({ length: MAX_TIP_LINKS + 1 }, (_, i) => `https://x${i}.example/`);
    expect(parseTipLinks(many)).toEqual({ error: `At most ${MAX_TIP_LINKS} tip links` });
    expect(parseTipLinks([])).toEqual({ links: [] });
  });

  it("round-trips the form's text", () => {
    const text = " https://ko-fi.com/ada \n\nhttps://paypal.me/ada\n";
    const parsed = parseTipLinks(tipLinksFromText(text));
    expect("links" in parsed && tipLinksToText(parsed.links)).toBe("https://ko-fi.com/ada\nhttps://paypal.me/ada");
  });

  it("re-reads stored rows by today's rules, dropping what no longer qualifies", () => {
    expect(
      tipLinksOf([
        { platform: "patreon", url: "https://evil.example/x" },
        { platform: "ko-fi", url: "https://ko-fi.com/ada" },
        { platform: "ko-fi", url: "https://ko-fi.com/again" },
        { url: "http://insecure.example/" },
        42,
      ]),
    ).toEqual([
      { platform: "other", url: "https://evil.example/x" },
      { platform: "ko-fi", url: "https://ko-fi.com/ada" },
    ]);
    expect(tipLinksOf(null)).toEqual([]);
  });
});
