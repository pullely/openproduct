import type { Metadata } from "next";

import { collectionPageJsonLd } from "@openproduct/contracts";

import { publicApexOrigin } from "../public-api";
import { DOC_BODY, DOC_LEDE } from "../docs/docs-nav";
import { BOARD_CARD, BOARD_CARD_TITLE, EYEBROW, FOCUS, PAGE_NARROW, PAGE_TITLE } from "../ui/design";
import { JsonLd } from "../ui/json-ld";
import { AppLink } from "../ui/link";
import { SITE_CARD_ALT, cardMeta } from "../ui/og";

import { articleDate } from "./article-view";
import { ARTICLES, BLOG_DESCRIPTION, BLOG_PATH, BLOG_TITLE, articlePath } from "./articles";

/**
 * The blog's index (SEO pass, 2026-12-20): every guide, newest first, from
 * the one list in `articles.ts`. Static, no read, the same document for every
 * visitor (I6). The guides are written by the site and say so.
 */
export const revalidate = 86400;

const SITE_CARD = cardMeta(publicApexOrigin(), "/og/site", SITE_CARD_ALT);

export const metadata: Metadata = {
  title: "Blog",
  description: BLOG_DESCRIPTION,
  ...(publicApexOrigin() ? { alternates: { canonical: `${publicApexOrigin()}${BLOG_PATH}` } } : {}),
  openGraph: {
    title: `${BLOG_TITLE} · openproduct`,
    description: BLOG_DESCRIPTION,
    type: "website",
    ...(SITE_CARD ? { images: SITE_CARD.images } : {}),
  },
  ...(SITE_CARD ? { twitter: SITE_CARD.twitter } : {}),
};

export default function BlogIndexPage() {
  return (
    <main className={PAGE_NARROW}>
      <JsonLd
        data={collectionPageJsonLd(
          {
            name: BLOG_TITLE,
            description: BLOG_DESCRIPTION,
            path: BLOG_PATH,
            paths: ARTICLES.map((article) => articlePath(article.slug)),
          },
          publicApexOrigin(),
        )}
      />
      <h1 className={PAGE_TITLE}>{BLOG_TITLE}</h1>
      <p className={DOC_LEDE}>{BLOG_DESCRIPTION}</p>
      <ul className="m-0 mt-10 grid list-none gap-4 p-0">
        {ARTICLES.map((article) => (
          <li key={article.slug} className={BOARD_CARD}>
            <p className={`${EYEBROW} m-0`}>
              <time dateTime={article.published}>{articleDate(article.published)}</time>
            </p>
            <h2 className={`${BOARD_CARD_TITLE} mt-1.5`}>
              <AppLink href={articlePath(article.slug)} className={`text-foreground max-sm:py-1 no-underline hover:underline ${FOCUS}`}>
                {article.title}
              </AppLink>
            </h2>
            <p className={DOC_BODY}>{article.description}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
