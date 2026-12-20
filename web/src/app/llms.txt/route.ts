import { openproductApiBase } from "@/lib/platform";

import { publicApexOrigin } from "../public-api";
import { llmsTxt } from "./llms";

/**
 * `llms.txt` (SEO pass, 2026-12-20): what this site is and where its main
 * pages are, for a language model reading it on somebody's behalf, in the
 * format llmstxt.org describes — an H1, a one-paragraph summary in a
 * blockquote, then H2 sections that are lists of links with a note each.
 *
 * EVERY LINE IS SOMETHING THE SITE DOES, said in the words its own pages use:
 * no counts, no claims about who uses it. The addresses are this site's own
 * routes and the public API's documented ones; the guides come from the same
 * list the blog renders, so a new guide appears here without an edit.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const origin = publicApexOrigin() ?? new URL(request.url).origin;
  return new Response(llmsTxt(origin, openproductApiBase().replace(/\/+$/, "")), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
