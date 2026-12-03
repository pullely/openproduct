// Share on a feed card (owner request 2026-12-03): every post in the feed can
// be shared to LinkedIn and the other apps, through the one share control.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const read = (file: string) => readFileSync(resolve(APP_DIR, file), "utf-8");

describe("a feed card's Share", () => {
  it("is the one share control, with the post's own address and words", () => {
    const footer = read("posts/post-footer.tsx");
    // The links are built in the browser from the address and the words,
    // so a page of cards does not carry nine links per card in its HTML.
    expect(footer).toContain("<ShareControl url={url} text={text} align=\"left\" />");
    expect(footer).toContain("productPostPagePath(post.product.slug, post.id)");
    expect(footer).toContain("postShareText(postHeadline(post), post.product.name)");
  });

  it("is drawn only where the deployment knows its public address", () => {
    expect(read("posts/post-footer.tsx")).toContain("const url = share && origin ? `${origin}${page}` : null;");
  });

  it("is not drawn on the composer's preview of a draft", () => {
    expect(read("[slug]/new/composer.tsx")).toContain("share={false}");
  });
});
