import type * as React from "react";
import { helpCensus, type HelpItem, type PublicProfileCard } from "@openproduct/contracts";

import { SECTION_ATTRIBUTE } from "../[slug]/sections";
import { BTN_SOFT, FOCUS, SIDE_CARD, SIDE_TITLE } from "../ui/design";
import { AppLink } from "../ui/link";
import { ProductTile } from "../ui/product-tile";
import { mostUpvoted, worthFollowing, type WorthFollowing } from "./feed-suggest";
import { FollowProduct } from "./follow-product";

export { SECTION_ASIDE, SECTION_COLUMNS } from "./side-columns";

// The cards beside a section's list (RD-2): the same three on Home and on
// Products, so a reader who moves between them finds them where they were.
// Past 1100px only; below that the list has the page to itself.

/** The section pages' two columns: the list, and 280px of these. */
export function ProductRow({ product, line, returnTo }: { product: Pick<WorthFollowing, "slug" | "thumbnail">; line: string; returnTo: string }) {
  return (
    <li className="flex items-center gap-2.5" data-side-product={product.slug}>
      <ProductTile slug={product.slug} thumbnail={product.thumbnail} size={40} />
      <span className="relative grid min-w-0 flex-1">
        {/* The whole of the name and its line is the link, 44px on a phone. */}
        <AppLink
          href={`/${product.slug}`}
          className={`truncate font-semibold text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline max-sm:after:-inset-y-1 ${FOCUS}`}
        >
          {product.slug}
        </AppLink>
        <span className="truncate text-[12px] text-muted-foreground">{line}</span>
      </span>
      <FollowProduct slug={product.slug} returnTo={returnTo} small />
    </li>
  );
}

export function SideCard({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  /** One small control at the title's right: the crew's "Edit". */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={`${SIDE_CARD} scroll-mt-[80px] !gap-3.5`} data-side-card={id} {...{ [SECTION_ATTRIBUTE]: true }}>
      <div className="flex items-center justify-between gap-2.5">
        <h2 id={`${id}-heading`} tabIndex={-1} className={`${SIDE_TITLE} outline-none`}>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export const SIDE_LIST = "m-0 grid list-none gap-3.5 p-0";

export function WorthFollowingCard({
  cards,
  onPage = [],
  returnTo,
}: {
  cards: readonly PublicProfileCard[];
  onPage?: readonly string[];
  returnTo: string;
}) {
  const products = worthFollowing(cards, onPage);
  if (products.length === 0) return null;
  return (
    <SideCard id="side-worth-following" title="Worth following">
      <ul className={SIDE_LIST}>
        {products.map((product) => (
          <ProductRow key={product.slug} product={product} line={product.line} returnTo={returnTo} />
        ))}
      </ul>
    </SideCard>
  );
}

export function MostUpvotedCard({ cards, returnTo }: { cards: readonly PublicProfileCard[]; returnTo: string }) {
  const products = mostUpvoted(cards);
  if (products.length === 0) return null;
  return (
    <SideCard id="side-most-upvoted" title="Most upvoted">
      <ul className={SIDE_LIST}>
        {products.map((product) => (
          <ProductRow
            key={product.slug}
            product={product}
            line={[`${product.votes} ${product.votes === 1 ? "upvote" : "upvotes"}`, product.category].filter(Boolean).join(" · ")}
            returnTo={returnTo}
          />
        ))}
      </ul>
    </SideCard>
  );
}

export function HelpWantedCard({ items }: { items: readonly HelpItem[] }) {
  if (items.length === 0) return null;
  return (
    <SideCard id="side-help-wanted" title="Help wanted">
      <p className="m-0 text-[13px] text-muted-foreground">{helpCensus(items)}</p>
      <AppLink href="/help-wanted" className={`${BTN_SOFT} ${FOCUS}`}>
        See all
      </AppLink>
    </SideCard>
  );
}
