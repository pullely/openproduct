import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { blogPostingJsonLd, breadcrumbJsonLd } from "@openproduct/contracts";

import { publicApexOrigin } from "../../public-api";
import { JsonLd } from "../../ui/json-ld";
import { SITE_CARD_ALT, cardMeta } from "../../ui/og";

import { ArticleView } from "../article-view";
import { ARTICLES, BLOG_PATH, articleBySlug, articlePath, wordCount } from "../articles";

/**
 * One guide (SEO pass, 2026-12-20). The set is closed and known at build
 * time: every guide is a static document, and an address that is not one is
 * the site's 404, never a render.
 */
export const revalidate = 86400;
export const dynamicParams = false;

export async function generateStaticParams() {
  return ARTICLES.map((article) => ({ article: article.slug }));
}

interface PageProps {
  params: Promise<{ article: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const article = articleBySlug((await params).article);
  if (!article) return { title: "Not found", robots: { index: false, follow: false } };
  const apex = publicApexOrigin();
  const path = articlePath(article.slug);
  const card = cardMeta(apex, "/og/site", SITE_CARD_ALT);
  return {
    title: article.metaTitle,
    description: article.description,
    keywords: [...article.keywords],
    ...(apex ? { alternates: { canonical: `${apex}${path}` } } : {}),
    openGraph: {
      title: article.title,
      description: article.description,
      type: "article",
      publishedTime: article.published,
      modifiedTime: article.updated,
      ...(card ? { images: card.images } : {}),
    },
    ...(card ? { twitter: card.twitter } : {}),
  };
}

export default async function ArticlePage({ params }: PageProps) {
  const article = articleBySlug((await params).article);
  if (!article) notFound();
  const apex = publicApexOrigin();
  const path = articlePath(article.slug);
  return (
    <>
      <JsonLd
        data={blogPostingJsonLd(
          {
            path,
            title: article.title,
            description: article.description,
            datePublished: article.published,
            dateModified: article.updated,
            keywords: article.keywords,
            wordCount: wordCount(article),
          },
          apex,
        )}
      />
      <JsonLd
        data={breadcrumbJsonLd(
          [
            { name: "Blog", path: BLOG_PATH },
            { name: article.title, path },
          ],
          apex,
        )}
      />
      <ArticleView article={article} />
    </>
  );
}
