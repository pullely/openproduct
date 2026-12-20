import { publicApexOrigin } from "../public-api";

import { robotsTxt } from "./robots";

/**
 * `robots.txt` (SEO pass, 2026-12-20).
 *
 * WHAT IT IS FOR: the one line every crawler reads first, `Sitemap:`, which
 * points at the document that names every public page (`/sitemap.xml`). The
 * address is the public apex where the deployment knows it, and otherwise the
 * address this request arrived at — the sitemap itself is built the same way.
 *
 * WHAT IT KEEPS CRAWLERS OUT OF: only addresses that are never a public
 * document — one reader's own pages and the studio (behind a session), the
 * sign-in hops, the JSON routes and private threads. Each rule ends in `/` so
 * it cannot swallow a product whose slug merely starts with the same letters
 * (`/me/` blocks `/me/settings`, not `/meadow`). Pages that are public but ask
 * not to be indexed (`/signin`, `/threads/new`) are NOT listed: a crawler has
 * to be allowed to fetch a page to read its `noindex`.
 *
 * A PREVIEW HOST IS CLOSED. The stage and dev deployments answer on
 * `*.workers.dev` with the same pages and no canonical links; asking crawlers
 * to stay out keeps them from competing with `openproduct.live` in results.
 * The apex never answers on that domain, so this branch cannot reach it.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = publicApexOrigin() ?? url.origin;
  return new Response(robotsTxt(url.hostname, origin), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
