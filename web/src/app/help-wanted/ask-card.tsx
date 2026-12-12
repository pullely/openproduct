import { askCountLine, askCountShort } from "@openproduct/contracts";

import { AskDisc, TagChip } from "../[slug]/asks/ask-bits";
import { askRowHref } from "../[slug]/asks/asks-view";
import { BTN_INK, FOCUS } from "../ui/design";
import { AppLink } from "../ui/link";
import { ProductTile } from "../ui/product-tile";

import type { HelpAsk } from "./seats";

/**
 * An open ask on Help wanted (openproduct-asks AK-2), beside the seats.
 *
 * NOT A TICKET: a ticket is a seat on the crew, and an ask joins nobody to
 * anything. The ask's own two marks instead, the ones its product's Asks tab
 * draws (`ask-bits.tsx`): the disc in its tag's hue with how long it takes,
 * and the tag chip. Then its title, the product it is for, and how many have
 * answered — FLOORED (`askCountShort`): "10 spots" until three people have,
 * never a raw count.
 *
 * "Help with this" goes to the ask's row on the product's Asks tab
 * (`askRowHref`), where the brief and the reply are. Ink, not teal: teal is
 * the seat's colour.
 *
 * A SERVER COMPONENT, the same bytes for every visitor (I6). Nothing here is
 * personal; whether this visitor already answered is the Asks tab's to say.
 */
export function AskCard({ ask }: { ask: HelpAsk }) {
  const product = `/${ask.product.slug}`;
  const short = askCountShort(ask);
  return (
    <article
      aria-label={`Ask on ${ask.product.slug}`}
      data-ask-card
      data-ask-tag={ask.tag}
      className="flex h-full flex-wrap items-center gap-4 rounded-[16px] border border-border bg-card px-[26px] py-[18px] max-sm:flex-col max-sm:flex-nowrap max-sm:items-stretch max-sm:gap-3 max-sm:px-[18px] max-sm:py-[14px]"
    >
      <div className="contents max-sm:flex max-sm:items-center max-sm:gap-3">
        <AskDisc ask={ask} size={48} />
        <div className="flex min-w-0 flex-[1_1_160px] flex-col gap-1 max-sm:flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <TagChip tag={ask.tag} />
            {short ? (
              <span data-ask-count title={askCountLine(ask) ?? undefined} className="text-[13px] text-muted-foreground">
                {short}
              </span>
            ) : null}
          </div>
          <h3 className="m-0 break-words text-card-title font-semibold tracking-[-0.015em] text-foreground max-sm:leading-[1.25]">{ask.title}</h3>
          <AppLink
            href={product}
            data-ask-product
            className={`mt-1 flex min-w-0 items-center gap-[7px] text-[13px] text-copy no-underline hover:underline ${FOCUS}`}
          >
            <ProductTile slug={ask.product.slug} thumbnail={ask.product.thumbnail} size={32} />
            <span className="shrink-0 font-semibold">{ask.product.slug}</span>
            {ask.timeLabel ? <span className="truncate text-muted-foreground">· {ask.timeLabel}</span> : null}
          </AppLink>
        </div>
      </div>
      <AppLink href={askRowHref(ask.product.slug, ask.id)} data-ask-help className={`${BTN_INK} ${FOCUS}`}>
        Help with this
      </AppLink>
    </article>
  );
}
