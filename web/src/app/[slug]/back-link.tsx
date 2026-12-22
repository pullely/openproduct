"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { FOCUS } from "../ui/design-core";
import { G_BACK, Glyph } from "../ui/glyph";
import { AppLink } from "../ui/link";
import { listBehind, trail, type TrailSection } from "../ui/trail";

const PRODUCTS: TrailSection = { path: "/products", label: "Products" };

/**
 * The way back to the list the product was opened from (RD-5): Home, Products
 * or Help wanted, where the reader left it.
 *
 * The cached page says Products for everybody. The list a reader came from is
 * known only to their own tab, so the word changes after load.
 */
export function BackLink({ slug }: { slug: string }) {
  const router = useRouter();
  const [behind, setBehind] = React.useState<{ section: TrailSection; steps: number } | null>(null);
  React.useEffect(() => {
    // After the shell's own effect has put this page on the trail.
    const timer = setTimeout(() => setBehind(listBehind(trail(), slug)), 0);
    return () => clearTimeout(timer);
  }, [slug]);
  const section = behind?.section ?? PRODUCTS;
  return (
    <AppLink
      href={section.path}
      data-back-link
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const now = listBehind(trail(), slug);
        if (!now || now.section.path !== section.path) return;
        event.preventDefault();
        if (now.steps === 1) router.back();
        else window.history.go(-now.steps);
      }}
      className={`inline-flex min-h-[36px] items-center gap-[7px] self-start justify-self-start text-[14px] font-semibold text-foreground no-underline hover:underline max-sm:min-h-[44px] ${FOCUS}`}
    >
      <Glyph d={G_BACK} size={17} />
      <span className="sr-only">Back to </span>
      {section.label}
    </AppLink>
  );
}
