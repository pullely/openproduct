import { TOPIC_FACET, isProductStage, labelOf, type PublicProfileCard } from "@openproduct/contracts";

import { Cover } from "../ui/cover";
import { FOCUS } from "../ui/design";
import { AppLink } from "../ui/link";
import { MilestoneBars } from "../ui/milestone-bars";
import { ProductStats } from "../ui/product-stats";
import { ProductTile } from "../ui/product-tile";
import { StageTag } from "../ui/stage-tag";
import { FollowProduct } from "./follow-product";
import { helpOfProduct } from "../help/help-view";
import { upvotesOf } from "./products";

/** How many of a product's stack a card names before it counts the rest. */
const STACK_SHOWN = 3;

/**
 * A product in the list (RD-5): one to a row, what it is on the left and its
 * picture on the right, so a reader can take in each before the next. On a
 * phone the picture goes on top.
 *
 * THE NAME IS THE LINK. The picture leads to the same place for a pointer and
 * is left out of the tab order, so a keyboard meets each product once.
 */
export function ProductCard({ card, returnTo = "/products", eager = false }: { card: PublicProfileCard; returnTo?: string; eager?: boolean }) {
  const category = card.category ? (labelOf(TOPIC_FACET, card.category) ?? card.category) : null;
  const page = `/${card.slug}`;
  const ways = card.roleOpeningCount + card.openAskCount;
  return (
    <li
      data-keyrow
      data-product-card
      data-product-stage={card.stage}
      className="grid min-w-0 list-none grid-cols-[minmax(0,1fr)_minmax(0,46%)] overflow-hidden rounded-[16px] border border-border bg-card max-sm:flex max-sm:flex-col"
    >
      <AppLink
        href={page}
        tabIndex={-1}
        aria-hidden="true"
        className="order-2 my-5 mr-5 block self-start overflow-hidden rounded-[12px] border border-border max-sm:order-none max-sm:m-0 max-sm:self-stretch max-sm:rounded-none max-sm:border-0 max-sm:border-b"
      >
        <Cover slug={card.slug} cover={card.cover ?? null} logo={card.thumbnail} eager={eager} />
      </AppLink>
      <div className="flex flex-1 flex-col items-start gap-4 p-6 max-lg:gap-[13px] max-lg:p-[18px]">
        <div className="flex max-w-full items-center gap-3">
          <ProductTile slug={card.slug} thumbnail={card.thumbnail} size={52} />
          <div className="grid min-w-0">
            <h2 className="m-0 text-[20px] font-semibold leading-[1.3] tracking-[-0.015em]">
              <AppLink href={page} data-warm="" className={`text-foreground no-underline [overflow-wrap:anywhere] hover:underline ${FOCUS}`}>
                {card.slug}
              </AppLink>
            </h2>
            {category ? <span className="truncate text-[12px] text-muted-foreground">{category}</span> : null}
          </div>
        </div>
        {isProductStage(card.stage) ? <StageTag stage={card.stage} /> : null}
        {card.tagline ? <p className="m-0 line-clamp-3 text-[14px]">{card.tagline}</p> : null}
        <ProductStats slug={card.slug} upvotes={upvotesOf(card)} followers={Math.max(0, card.followers ?? 0)} />
        <MilestoneBars counts={card.milestoneCounts} />
        {card.stack.length > 0 ? (
          <ul aria-label="Built with" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {card.stack.slice(0, STACK_SHOWN).map((name) => (
              <li key={name} className="rounded-full bg-well px-2.5 py-0.5 text-[13px] text-muted-foreground">
                {name}
              </li>
            ))}
            {card.stack.length > STACK_SHOWN ? (
              <li className="rounded-full bg-well px-2.5 py-0.5 text-[13px] text-muted-foreground">
                +{card.stack.length - STACK_SHOWN}
                <span className="sr-only"> more</span>
              </li>
            ) : null}
          </ul>
        ) : null}
        <div className="mt-auto flex w-full items-center justify-between gap-2 pt-1">
          {ways > 0 ? (
            <AppLink
              href={helpOfProduct(card.slug)}
              data-product-help
              className={`tap-h inline-flex min-h-[40px] items-center font-semibold text-primary underline underline-offset-[3px] max-sm:min-h-[44px] ${FOCUS}`}
            >
              {ways} {ways === 1 ? "way" : "ways"} to help
            </AppLink>
          ) : (
            <span />
          )}
          <FollowProduct slug={card.slug} returnTo={returnTo} />
        </div>
      </div>
    </li>
  );
}

/** One product to a row (the owner's pick, RD-5). */
export const PRODUCT_LIST = "m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-7 p-0 max-lg:gap-[18px]";
