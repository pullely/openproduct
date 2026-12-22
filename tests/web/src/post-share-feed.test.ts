// Share on a feed card (owner request 2026-12-03): every post in the feed can
// be shared to LinkedIn and X, through the one share button.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { emptyReactionCounts, productPostPagePath, type PublicProductPost } from "@openproduct/contracts";
import { postShare } from "@openproduct-web/app/posts/post-share-subject";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const read = (file: string) => readFileSync(resolve(APP_DIR, file), "utf-8");

const post = (over: Record<string, unknown>): PublicProductPost =>
  ({
    id: `ppo_${"0".repeat(31)}1`,
    kind: "feature",
    product: { slug: "ackstack", name: "ackstack", stage: "stage", logo: null, milestoneCounts: { shipped: 0, total: 0 } },
    author: null,
    blocks: [{ block: "feature", value: "Exports" }],
    publishedAt: "2026-05-30T10:00:00.000Z",
    reactions: emptyReactionCounts(),
    commentCount: 0,
    threadId: null,
    ask: null,
    image: null,
    ...over,
  }) as PublicProductPost;

describe("a feed card's Share", () => {
  it("is the one share button, on every card's actions row", () => {
    // The links are built in the pop-up, when it is opened, so a page of
    // cards does not carry them in its HTML.
    expect(read("posts/post-footer.tsx")).toContain("share={postShare(post)}");
    expect(read("help/help-card.tsx")).toContain("share={helpShare(item)}");
    expect(read("ui/card-actions.tsx")).toContain("<ShareButton subject={share} />");
    const button = read("ui/share-button.tsx");
    expect(button).toContain('React.lazy(() => import("./share-dialog"))');
    expect(button).not.toMatch(/linkedin|x\.com/i);
  });

  it("carries the post's own address and words", () => {
    const feature = postShare(post({}));
    expect(feature.path).toBe(productPostPagePath("ackstack", feature.path.split("/").pop()!));
    expect([feature.kind, feature.title, feature.text]).toEqual(["New feature", "Exports", "ackstack: Exports"]);
    // A version's headline is a number, so it says whose and that it is out.
    const release = postShare(post({ kind: "version", blocks: [{ block: "version", value: "v0.3.0" }] }));
    expect([release.kind, release.title, release.text]).toEqual(["Release", "ackstack v0.3.0 is out", "ackstack: ackstack v0.3.0 is out"]);
  });

  it("shares the post's own picture, at a size that draws it, and keeps its description", () => {
    const image = { ref: `${"a".repeat(64)}.png`, width: 1600, height: 900, alt: "The new calendar" };
    const shared = postShare(post({ image })).image;
    expect(shared?.alt).toBe("The new calendar");
    expect(shared?.src).toMatch(new RegExp(`^https?://.+/${"a".repeat(64)}/w800\\.webp$`));
  });

  it("cannot be pressed on a preview of a post that is not out yet", () => {
    // A draft has no address, so there is nothing to share: both previews are
    // inert whole, the row under the card included.
    expect(read("[slug]/new/composer.tsx")).toMatch(/<div inert>\s*<ProductPostCard/);
    expect(read("feed/new-post-dialog.tsx")).toMatch(/<div inert data-new-post-look>\s*<ProductPostCard/);
  });
});
