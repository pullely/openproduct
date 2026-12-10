import {
  ASK_AUDIENCE_LABELS,
  askAudienceLine,
  askCountLine,
  askCountShort,
  type PublicAsk,
  type PublicHelped,
} from "@openproduct/contracts";

import { initialsOf } from "../../feed/tile";
import { PersonName } from "../../ui/bits";
import { PeopleIcon, SendIcon } from "../../ui/icons";

import { AskAction } from "./ask-action";
import { AskDisc, TagChip } from "./ask-bits";
import { ASK_TAG_FILL, askRowId } from "./asks-view";

const CARD = "flex flex-col gap-3 rounded-[16px] bg-card p-[18px] max-sm:gap-2.5 max-sm:p-[14px] scroll-mt-[80px]";
const TITLE = "m-0 text-[15px] font-semibold leading-[1.3] text-foreground outline-none";

/** An ask's short facts: its tag, who may answer, how many have. Icons carry
 *  the scan; each has its words beside it or in a title (`icons.tsx`). */
export function AskFacts({ ask }: { ask: PublicAsk }) {
  const count = askCountShort(ask);
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
      <TagChip tag={ask.tag} />
      {ask.timeLabel ? <span>{ask.timeLabel}</span> : null}
      <span className="inline-flex items-center gap-1.5" title={askAudienceLine(ask.audience)}>
        <PeopleIcon className="h-[15px] w-[15px] shrink-0" />
        {ASK_AUDIENCE_LABELS[ask.audience]}
      </span>
      {count ? (
        <span className="inline-flex items-center gap-1.5" title={askCountLine(ask) ?? undefined}>
          <SendIcon className="h-[15px] w-[15px] shrink-0" />
          {count}
          <span className="sr-only"> ({askCountLine(ask)})</span>
        </span>
      ) : null}
    </span>
  );
}

/**
 * The Asks tab (openproduct-asks AK-1): the one-off help this product's crew
 * is asking for, one compact row each — the time on the tag's hue, what is
 * asked, its facts, and one button. Everything else (what to do, what the
 * crew gets, what the helper gets, the reply) is in the row's pop-up.
 *
 * PUBLIC, CACHED, THE SAME BYTES FOR EVERYBODY. No reply and no name is in
 * this card; what a visitor already sent is marked after paint, from the
 * overlay, by the row's own island (`ask-action.tsx`).
 *
 * ALWAYS DRAWN on its tab: an empty tab says nothing is being asked, which
 * is an answer a visitor came for.
 */
export function AsksCard({
  slug,
  tagline,
  productUrl,
  asks,
}: {
  slug: string;
  tagline: string | null;
  /** The product's public address, for a share; null without a public origin. */
  productUrl: string | null;
  asks: readonly PublicAsk[];
}) {
  return (
    <section id="asks" aria-labelledby="asks-heading" data-asks className={CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="asks-heading" tabIndex={-1} className={TITLE}>
          Asks{asks.length > 0 ? ` · ${asks.length}` : ""}
        </h2>
        <span className="text-[13px] text-muted-foreground">One-off help. Nobody joins the crew.</span>
      </div>
      {asks.length === 0 ? (
        <p className="m-0 text-[15px] text-muted-foreground">The crew is not asking for anything right now.</p>
      ) : (
        <ul className="m-0 grid list-none gap-2 p-0">
          {asks.map((ask) => (
            <li
              key={ask.id}
              id={askRowId(ask.id)}
              data-ask={ask.id}
              className="flex scroll-mt-[80px] flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-[14px] bg-well px-3.5 py-3"
            >
              <AskDisc ask={ask} />
              <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1.5">
                <span className="break-words text-[15px] font-semibold leading-[1.35] text-foreground">{ask.title}</span>
                <AskFacts ask={ask} />
              </div>
              <AskAction slug={slug} tagline={tagline} productUrl={productUrl} ask={ask} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function monthOf(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? "" : at.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
}

/**
 * Helped (openproduct-asks AK-1): people outside the crew whose help the
 * crew accepted AND who agreed to be named. Both, or no name — the rule is
 * the API's, and this card draws only what the public document holds.
 *
 * A fact with a date, never a score: nothing here is counted, ranked or
 * totalled. ABSENT when there is nobody to name.
 */
export function HelpedCard({ helped }: { helped: readonly PublicHelped[] }) {
  if (helped.length === 0) return null;
  return (
    <section id="helped" aria-labelledby="helped-heading" data-helped className={CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="helped-heading" tabIndex={-1} className={TITLE}>
          Helped · {helped.length}
        </h2>
        <span className="text-[13px] text-muted-foreground">Accepted by the crew, named by choice.</span>
      </div>
      <ul className="m-0 grid list-none gap-3 p-0">
        {helped.map((person, index) => {
          const name = person.name?.trim() || person.handle || "Somebody";
          return (
            <li key={`${person.at}-${index}`} className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-sunken text-[13px] font-semibold text-copy"
              >
                {initialsOf(name)}
                <span className={`absolute -bottom-0.5 -right-0.5 h-[11px] w-[11px] rounded-full border-2 border-card ${ASK_TAG_FILL[person.tag]}`} />
              </span>
              <span className="grid min-w-0 leading-[1.35]">
                <PersonName name={name} handle={person.handle} className="tap-h truncate text-[15px] font-semibold text-foreground" />
                <span className="truncate text-[13px] text-muted-foreground">
                  {person.creditLine}
                  {monthOf(person.at) ? ` · ${monthOf(person.at)}` : ""}
                </span>
              </span>
              <span className="ml-auto max-sm:hidden">
                <TagChip tag={person.tag} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
