// The SEO pass (2026-12-20): the front page says what the site is, crawlers
// are pointed at the sitemap, a model reading `llms.txt` gets the site's own
// words, and the blog's guides are inside the limits a result page shows.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { robotsTxt, DISALLOWED } from "@openproduct-web/app/robots.txt/robots";
import { llmsTxt } from "@openproduct-web/app/llms.txt/llms";
import { ARTICLES, articlePath, inlineParts, plainText, wordCount } from "@openproduct-web/app/blog/articles";
import { CONTRIBUTORS_GUIDE, FIND_A_PROJECT_GUIDE, HELP_DESCRIPTION, HELP_HEADING, HELP_TITLE } from "@openproduct-web/app/help-wanted/help-copy";
import { HOME_DESCRIPTION, HOME_HEADING } from "@openproduct-web/app/feed/feed-copy";
import { PRODUCTS_DESCRIPTION, PRODUCTS_TITLE } from "@openproduct-web/app/feed/products";
import { TOPICS_TITLE, topicPageCopy } from "@openproduct-web/app/topics/topic-copy";
import { TOPICS_DESCRIPTION } from "@openproduct-web/app/ui/og";
import { TOPIC_FACET, facet } from "@openproduct/contracts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const code = (file: string) =>
  readFileSync(resolve(APP_DIR, file), "utf-8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const APEX = "https://openproduct.live";
const TOPIC_VALUES = facet(TOPIC_FACET)!.values;

describe("the front page says what the site is", () => {
  it("has a title and description a result shows whole", () => {
    const title = /title: "([^"]+)"/.exec(code("page.tsx"))![1]!;
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title.toLowerCase()).toContain("openproduct");
    expect(HOME_DESCRIPTION.length).toBeLessThanOrEqual(158);
    expect(HOME_HEADING).not.toBe("Feed");
    expect(code("page.tsx")).toContain("description: HOME_DESCRIPTION,");
    expect(code("feed/feed-view.tsx")).toContain("{HOME_HEADING}");
  });

  it("carries the site's own record on the front page, and the layout a base for relative addresses", () => {
    expect(code("page.tsx")).toContain("<JsonLd data={siteJsonLd(publicApexOrigin())} />");
    expect(code("page.tsx")).toContain("{record}");
    expect(code("layout.tsx")).toContain("metadataBase: new URL(APEX)");
  });
});

describe("Help wanted says who is asking", () => {
  it("has a title and description a result shows whole, and links the guide that exists", () => {
    expect(`${HELP_TITLE} · openproduct`.length).toBeLessThanOrEqual(60);
    expect(HELP_DESCRIPTION.length).toBeLessThanOrEqual(158);
    expect(HELP_HEADING).toContain("contributors");
    // The list changes every minute; the words above it count nothing.
    expect(HELP_DESCRIPTION).not.toMatch(/\d/);
    for (const guide of [CONTRIBUTORS_GUIDE, FIND_A_PROJECT_GUIDE]) {
      expect(ARTICLES.map((article) => articlePath(article.slug))).toContain(guide);
    }
    expect(code("help-wanted/seats-view.tsx")).toContain("href={CONTRIBUTORS_GUIDE}");
    expect(code("help-wanted/seats-view.tsx")).toContain("href={FIND_A_PROJECT_GUIDE}");
  });
});

describe("Products and the topics say what they list", () => {
  it("have titles and descriptions a result shows whole, and count nothing", () => {
    const pages = [
      [PRODUCTS_TITLE, PRODUCTS_DESCRIPTION],
      [TOPICS_TITLE, TOPICS_DESCRIPTION],
      ...TOPIC_VALUES.map(({ value, label }) => {
        const copy = topicPageCopy(value, label);
        return [copy.heading, copy.description];
      }),
    ] as [string, string][];
    for (const [title, description] of pages) {
      expect([title, `${title} · openproduct`.length <= 60]).toEqual([title, true]);
      expect([title, description.length <= 158]).toEqual([title, true]);
      expect(title).toContain("built in public");
      expect(description).not.toMatch(/\d/);
    }
    expect(new Set(pages.map(([title]) => title)).size).toBe(pages.length);
  });

  it("open with those words, and lead on to About, the submit page and Help wanted", () => {
    const products = code("feed/products-view.tsx");
    for (const href of ["/about", "/submit"]) expect(products).toContain(`href="${href}"`);
    expect(code("products/page.tsx")).toContain("title: PRODUCTS_TITLE,");
    for (const file of ["topics/page.tsx", "topics/[topic]/page.tsx"]) {
      expect([file, code(file).includes('href="/help-wanted"')]).toEqual([file, true]);
    }
  });

  it("names every published collection in the sitemap", () => {
    expect(code("sitemap.xml/route.ts")).toContain("path: `collections/${collection.slug}`");
  });
});

describe("robots.txt", () => {
  it("names the sitemap and keeps crawlers out of personal routes only", () => {
    const text = robotsTxt("openproduct.live", APEX);
    expect(text).toContain(`Sitemap: ${APEX}/sitemap.xml`);
    for (const path of DISALLOWED) {
      expect(path.endsWith("/")).toBe(true);
      expect(text).toContain(`Disallow: ${path}`);
    }
    // A page that asks not to be indexed has to be fetchable to say so.
    expect(text).not.toContain("Disallow: /signin");
    expect(text).not.toMatch(/^Disallow: \/$/m);
  });

  it("closes a preview host entirely", () => {
    expect(robotsTxt("openproduct-web-stage.openproduct.workers.dev", "https://x.workers.dev")).toBe(
      "User-agent: *\nDisallow: /\n",
    );
  });
});

describe("llms.txt", () => {
  const text = llmsTxt(APEX, "https://api.openproduct.live");

  it("opens with the site's name and its one-paragraph summary", () => {
    const [h1, , quote] = text.split("\n");
    expect(h1).toBe("# openproduct");
    expect(quote!.startsWith("> ")).toBe(true);
  });

  it("links the main pages, the API and every guide by absolute address", () => {
    for (const path of ["/products", "/help-wanted", "/docs", "/sitemap.xml", "/blog"]) {
      expect(text).toContain(`](${APEX}${path})`);
    }
    expect(text).toContain("https://api.openproduct.live/v1/products");
    for (const article of ARTICLES) expect(text).toContain(`${APEX}${articlePath(article.slug)}`);
  });
});

describe("the blog's guides", () => {
  it("are each 1,000 to 1,800 words, with a title and description a result shows whole", () => {
    for (const article of ARTICLES) {
      const words = wordCount(article);
      expect([article.slug, words >= 1000 && words <= 1800]).toEqual([article.slug, true]);
      expect([article.slug, `${article.metaTitle} · openproduct`.length <= 60]).toEqual([article.slug, true]);
      expect([article.slug, article.description.length <= 158]).toEqual([article.slug, true]);
      expect(article.metaTitle.toLowerCase()).not.toContain("openproduct");
    }
  });

  it("have unique addresses and cite a source for what they say about other sites", () => {
    expect(new Set(ARTICLES.map((a) => a.slug)).size).toBe(ARTICLES.length);
    for (const article of ARTICLES) {
      const external = article.body
        .flatMap((block) => ("text" in block ? [block.text] : "items" in block ? [...block.items] : []))
        .flatMap((text) => inlineParts(text))
        .filter((part): part is { text: string; href: string } => "href" in part && !part.href.startsWith("/"));
      const sourced = new Set(article.sources.map((source) => source.href));
      for (const link of external) expect([article.slug, link.href, sourced.has(link.href)]).toEqual([article.slug, link.href, true]);
    }
  });

  it("link only to guides and pages that exist", () => {
    const slugs = new Set(ARTICLES.map((a) => articlePath(a.slug)));
    for (const article of ARTICLES) {
      for (const block of article.body) {
        const texts = "text" in block ? [block.text] : "items" in block ? [...block.items] : [];
        for (const part of texts.flatMap((text) => inlineParts(text))) {
          if (!("href" in part) || !part.href.startsWith("/blog/")) continue;
          expect([part.href, slugs.has(part.href)]).toEqual([part.href, true]);
        }
      }
    }
  });

  it("strips link and bold syntax when counting words", () => {
    expect(plainText("see [the docs](/docs) now")).toBe("see the docs now");
    expect(plainText("**Build in the open.** Post as you ship")).toBe("Build in the open. Post as you ship");
  });

  it("are in the sitemap with their dates, and the index is too", () => {
    const sitemap = code("sitemap.xml/route.ts");
    expect(sitemap).toContain('{ path: "blog", lastmod: null }');
    expect(sitemap).toContain("...ARTICLES.map((article) => ({ path: articlePath(article.slug).slice(1), lastmod: article.updated })),");
  });

  it("carry a BlogPosting and a trail, and the index a CollectionPage", () => {
    expect(code("blog/[article]/page.tsx")).toContain("blogPostingJsonLd(");
    expect(code("blog/[article]/page.tsx")).toContain("breadcrumbJsonLd(");
    expect(code("blog/page.tsx")).toContain("collectionPageJsonLd(");
  });
});

describe("a person's page carries a ProfilePage", () => {
  it("on the profile's own address", () => {
    expect(code("people/[handle]/page.tsx")).toContain("<JsonLd data={profilePageJsonLd(profile, apex)} />");
  });
});
