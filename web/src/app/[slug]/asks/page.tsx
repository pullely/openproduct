import type { Metadata } from "next";

import { ProductPage, productMetadata } from "../product-page";

/**
 * `/{slug}/asks` — a shipping product's Asks tab, as a cached document of
 * its own (openproduct-redesign OPR-3; `../tabs.ts`). An idea product has no
 * tabs, and this address goes to its one page.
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
  return productMetadata(slug, "asks");
}

export default async function ProductAsksPage({ params }: PageProps) {
  const { slug } = await params;
  return <ProductPage slug={slug} tab="asks" />;
}
