"use client";

import * as React from "react";

import type { AskTag } from "@openproduct/contracts";

import { ASK_TAG_FILL } from "../[slug]/asks/asks-view";
import {
  HELP_FILTER_EMPTY,
  HELP_KIND_FILTERS,
  HELP_KIND_FILTER_LABEL,
  SEATS_MORE_LABEL,
  SEATS_STEP,
  helpItemShown,
  seatsShownLine,
  type HelpItemKind,
  type HelpKindFilter,
} from "./seats";
import { BTN_SOFT, FOCUS } from "../ui/design";

/** A filter pill: 36px, 44px on a phone; the current one in ink. */
const PILL =
  "inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border-0 px-3 text-[13px] transition-colors max-sm:min-h-[44px]";
const PILL_ON = "bg-secondary font-semibold text-foreground";
const PILL_OFF = "bg-transparent font-medium text-foreground hover:bg-accent";

/**
 * The grid of tickets and asks, ten at a time (openproduct-redesign OPR1;
 * boards `Seats`, `PhoneSeats`; openproduct-asks AK-2).
 *
 * EVERY ITEM IS IN THE SERVER'S HTML; THIS ONLY DECIDES WHICH ARE OUT. The
 * tickets and the ask cards are server components handed in as children, so
 * the document a crawler reads lists every open seat and every open ask. The
 * first ten are shown, the rest carry `hidden`, and *Show more* brings out
 * ten more — no read, no fetch, nothing personal: the same bytes and the
 * same behaviour for every visitor (I6).
 *
 * THE TYPE AND TAG FILTER (AK-2) is this island's state, and it starts at
 * All: All, Asks or Seats, and — for asks — one tag (`helpItemShown`). It is
 * drawn only when there is an ask to filter, so a page of seats alone is the
 * page it was. The tags' words come in as props: this island takes only
 * types from the contracts.
 */
export function SeatList({
  children,
  items,
  tags = [],
}: {
  children: React.ReactNode;
  /** What each child is, in order. Absent: every child is a seat. */
  items?: readonly HelpItemKind[];
  /** The tags to offer, with their words, in the contract's order. */
  tags?: readonly { tag: AskTag; label: string }[];
}) {
  const seats = React.Children.toArray(children);
  const kinds = seats.map((_, index): HelpItemKind => items?.[index] ?? { kind: "seat" });
  const [shown, setShown] = React.useState(SEATS_STEP);
  const [kind, setKind] = React.useState<HelpKindFilter>("all");
  const [tag, setTag] = React.useState<AskTag | "all">("all");
  const matching = kinds.flatMap((item, index) => (helpItemShown(item, kind, tag) ? [index] : []));
  const out = new Set(matching.slice(0, shown));
  const more = shown < matching.length;
  const filters = kinds.some((item) => item.kind === "ask");
  const choose = (next: { kind?: HelpKindFilter; tag?: AskTag | "all" }) => {
    if (next.kind !== undefined) setKind(next.kind);
    if (next.tag !== undefined) setTag(next.tag);
    setShown(SEATS_STEP);
  };
  return (
    <section aria-labelledby="seats-list" className="flex min-w-0 flex-col gap-[18px] max-sm:gap-[10px]">
      <h2 id="seats-list" className="sr-only">
        Open seats and asks
      </h2>
      {filters ? (
        <div data-help-filters className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div role="group" aria-label="Show" className="flex flex-wrap gap-1">
            {HELP_KIND_FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={kind === option}
                data-help-kind={option}
                onClick={() => choose({ kind: option })}
                className={`${PILL} ${kind === option ? PILL_ON : PILL_OFF} ${FOCUS}`}
              >
                {HELP_KIND_FILTER_LABEL[option]}
              </button>
            ))}
          </div>
          {kind !== "seats" ? (
            <div role="group" aria-label="Tag" className="flex flex-wrap gap-1">
              <button
                type="button"
                aria-pressed={tag === "all"}
                data-help-tag="all"
                onClick={() => choose({ tag: "all" })}
                className={`${PILL} ${tag === "all" ? PILL_ON : PILL_OFF} ${FOCUS}`}
              >
                Any tag
              </button>
              {tags.map((option) => (
                <button
                  key={option.tag}
                  type="button"
                  aria-pressed={tag === option.tag}
                  data-help-tag={option.tag}
                  onClick={() => choose({ tag: option.tag })}
                  className={`${PILL} ${tag === option.tag ? PILL_ON : PILL_OFF} ${FOCUS}`}
                >
                  <span aria-hidden="true" className={`h-[7px] w-[7px] rounded-full ${ASK_TAG_FILL[option.tag]}`} />
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,400px),1fr))] gap-[18px] p-0 max-sm:grid-cols-1 max-sm:gap-[10px]" data-seat-cards>
        {seats.map((seat, index) => (
          <li key={index} hidden={!out.has(index)} className="min-w-0">
            {seat}
          </li>
        ))}
      </ul>
      {matching.length === 0 ? <p className="m-0 text-[15px] text-muted-foreground">{HELP_FILTER_EMPTY}</p> : null}
      <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-3 pt-1 max-sm:px-[2px] max-sm:pt-0">
        <span className="font-mono text-label uppercase tracking-[0.1em] text-muted-foreground max-sm:text-mono-label" data-seats-shown>
          {seatsShownLine(shown, matching.length)}
        </span>
        {more ? (
          <button type="button" onClick={() => setShown((n) => n + SEATS_STEP)} className={`${BTN_SOFT} border-0 ${FOCUS}`}>
            {SEATS_MORE_LABEL}
          </button>
        ) : null}
      </div>
    </section>
  );
}
