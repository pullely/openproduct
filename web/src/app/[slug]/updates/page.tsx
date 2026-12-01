import type { Metadata } from "next";

import { ProductPage, productMetadata } from "../product-page";

/**
 * `/{slug}/updates` — a shipping product's Updates tab: its posts, newest
 * first, as a cached document of its own (`../tabs.ts`). The pages after the
 * first are `updates/[cursor]/`. An idea product has no tabs, and this
 * address goes to its one page.
 */
export const revalidate = 60;

/** See `../page.tsx`: without this the route is dynamic and uncacheable. */
export async function generateStaticParams() {
  return [];
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return productMetadata(slug, "updates");
}

export default async function ProductUpdatesFirstPage({ params }: PageProps) {
  const { slug } = await params;
  return <ProductPage slug={slug} tab="updates" />;
}
