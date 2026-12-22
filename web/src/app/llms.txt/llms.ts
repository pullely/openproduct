// The text of `llms.txt`, pure, so the web lane can call it directly.
// `route.ts` beside it says what the document is for.

import { SITE_DESCRIPTION, SITE_LINKEDIN_URL, SITE_MAKER, SITE_NAME } from "@openproduct/contracts";

import { ARTICLES, BLOG_PATH, articlePath } from "../blog/articles";

export function llmsTxt(origin: string, apiBase: string): string {
  const link = (name: string, path: string, note: string) => `- [${name}](${origin}${path}): ${note}`;
  return [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "Anyone can browse listings, people, discussions and the weekly digest without signing in. Makers list products from public Orunbase workspaces; contributors follow, upvote, comment, answer asks and apply for open seats. A product's address is `/<slug>` and a person's is `/@<handle>`.",
    "",
    `${SITE_NAME} is made by [${SITE_MAKER.name}](${SITE_MAKER.url}), the company behind [Orunbase](https://orunbase.com). LinkedIn: ${SITE_LINKEDIN_URL}.`,
    "",
    "## Directory",
    "",
    link("Feed", "/", "the newest posts from every listed product: features shipped, versions released, demos, ideas and open seats."),
    link("Products", "/products", "every listed product, with its stage (Idea, Building, On stage, In production)."),
    link("Help wanted", "/help-wanted", "every open seat (an ongoing role on a product's crew) and every open ask (one-off help) across the directory."),
    link("Topics", "/topics", "products grouped by the category their maintainers chose."),
    link("Stacks", "/stack", "products grouped by what they are built with."),
    link("Discussions", "/threads", "every thread on a public listing."),
    link("Weekly digest", "/digest", "what launched each week, one page per week."),
    link("People", "/people", "public profiles of makers and contributors."),
    "",
    "## Docs and data",
    "",
    link("Docs", "/docs", "the catalog as a machine-readable API, how every number is computed, and what qualifies for a listing."),
    link("How every number is computed", "/docs/formulas", "the formula behind each count and order on the site."),
    link("How posting works", "/docs/posting", "the kinds of post a product can publish, block by block."),
    link("MCP", "/docs/mcp", "connecting an agent to openproduct over MCP."),
    `- [Catalog API](${apiBase}/v1/products): every published listing as JSON; anonymous, no key. OpenAPI document at ${apiBase}/v1/openapi.json.`,
    link("Sitemap", "/sitemap.xml", "every public page."),
    link("Digest feed", "/digest/feed.xml", "the weekly digest as RSS (also /digest/feed.json)."),
    "",
    "## Guides",
    "",
    link("Blog", BLOG_PATH, "practical guides for people building products in public."),
    ...ARTICLES.map((article) => link(article.title, articlePath(article.slug), article.description)),
    "",
    "## Optional",
    "",
    link("Open a build", "/submit", "how a maker lists a product."),
    link("Transparency", "/transparency", "every act of moderation, counted from the append-only record it is written to."),
    "",
  ].join("\n");
}
