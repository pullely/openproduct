import { ASK_TAGS, ASK_TAG_LABELS, orderBuilds } from "@openproduct/contracts";

import { consoleOrigin } from "../../lib/platform";
import { fetchAllDirectoryProjects, fetchPublicProfile } from "../public-api";
import { EMPTY_NOTE, PAGE_TITLE, RAIL_LEFT, SECTION_PAGE } from "../ui/design";
import { FailurePanel } from "../ui/failure";

import { AskCard } from "./ask-card";
import { SeatCard } from "./seat-card";
import { SeatFilter } from "./seat-filter";
import { SeatList } from "./seat-list";
import {
  SEATS_EMPTY,
  SEATS_EMPTY_AT_STAGE,
  SEAT_PRODUCT_LIMIT,
  asksOf,
  helpCountLine,
  helpCountLineShort,
  helpTotals,
  seatAction,
  seatStageCounts,
  seatsOf,
  seatsPath,
  wantsHelp,
  type HelpAsk,
  type HelpItemKind,
  type Seat,
  type SeatStageFilter,
} from "./seats";

/** One item of the list: a seat's ticket or an ask's card. */
type HelpEntry = { kind: "seat"; seat: Seat } | { kind: "ask"; ask: HelpAsk };

/** The tags the list's filter offers, with their words — handed to the island
 *  so it takes only types from the contracts. */
const TAG_OPTIONS = ASK_TAGS.map((tag) => ({ tag, label: ASK_TAG_LABELS[tag] }));

/**
 * Help wanted (openproduct-redesign OPR1; boards `Seats`, `PhoneSeats`) —
 * the address the header's third pill goes to.
 *
 * EVERY OPEN SEAT, AS A TICKET. A seat is today's open role: the title and
 * the count of them beside it, then one teal ticket per seat — its name,
 * what it asks for, the product it belongs to, and *Take the seat*, which
 * opens today's request-to-join door — ten at a time under *Show more*.
 *
 * ASKS BESIDE THE SEATS (openproduct-asks AK-2). An ask is one-off help and
 * joins nobody to the crew, so it is not a ticket: it is its own card
 * (`ask-card.tsx`), in the same list, AHEAD of the seats (both in the
 * products' order), so the first ten under All hold every ask before a page
 * of seats pushes them behind *Show more*. "Help with this" goes to the
 * ask's row on the product's Asks tab. The list's island
 * filters by type (All, Asks, Seats) and by an ask's tag — client state that
 * starts at All, so the document is the same for everybody.
 *
 * THE READS. The catalogue says which products have a seat open or an ask
 * and how many (`roleOpeningCount`, `openAskCount`), in the Most active
 * order the Roles order keeps — nothing here makes a new order; Roles is
 * that order narrowed to an open role, and this is it narrowed to an open
 * role or an open ask. A seat's and an ask's WORDS are on the product's own
 * public document, so the page reads one per product, in parallel, bounded
 * by `SEAT_PRODUCT_LIMIT`. Each is the cached public read; a product whose
 * document cannot be read contributes nothing rather than failing the page,
 * and the title's counts still count it.
 *
 * THE FILTER (OPR-3, SC-2). A seat is on a product at one of the four
 * stages, and the board's filter (All, then each stage — a left column, a
 * row of pills on a phone) narrows the tickets to one of them. Each filtered
 * list is an ADDRESS (`seatsPath(stage)`: `/help-wanted/stage/ideas`,
 * `/help-wanted/stage/on-stage`, …), so the filter
 * is links and every view is one static document; each ticket says the stage
 * of its product in its quiet line.
 *
 * "REQUESTED" COMES FROM THE OVERLAY, AND ONLY FROM IT. The server draws
 * every ticket un-requested — the same bytes for everybody. Whether THIS
 * visitor has asked for a seat arrives after paint (`SeatButton`, which asks
 * the overlay about the seat's id) and only then does a ticket say so.
 *
 * Static and cacheable: no query string is read and no actor is resolved
 * (I6). `/builds/roles`, the section's old address, redirects here.
 */
export async function HelpWantedView({ stage = "all" }: { stage?: SeatStageFilter }) {
  const here = seatsPath(stage);
  const cards = await fetchAllDirectoryProjects();
  // The failure panel is a page of its own (its own `main` and `h1`).
  if (cards === null) {
    return (
      <FailurePanel
        kind="unavailable"
        what="The open seats could not be loaded. It is not something you did, and trying again in a moment usually works."
        actions={[
          { label: "Try again", href: here },
          { label: "Products", href: "/products" },
        ]}
      />
    );
  }
  // The Most active order, narrowed to the products that ask for help — the
  // Roles order (`orderBuilds(cards, "roles")`) with an open ask let in.
  const everyHiring = orderBuilds(cards, "most-active").filter(wantsHelp);
  // The title's numbers and the filter's are the catalogue's, in every view;
  // the items are the filter's.
  const totals = helpTotals(everyHiring);
  const counts = seatStageCounts(everyHiring);
  const hiring = stage === "all" ? everyHiring : everyHiring.filter((card) => card.stage === stage);
  const documents = await Promise.all(hiring.slice(0, SEAT_PRODUCT_LIMIT).map((card) => fetchPublicProfile(card.slug)));
  // ASKS FIRST, THEN SEATS, each in the products' order. An ask is the
  // quicker yes — minutes, not a place on a crew — and a page of thirty seats
  // would otherwise put every ask behind *Show more*, where All hides it.
  const read = hiring.slice(0, SEAT_PRODUCT_LIMIT);
  const entries: HelpEntry[] = [
    ...read.flatMap((card, index) => asksOf(card, documents[index]?.asks ?? []).map((ask): HelpEntry => ({ kind: "ask", ask }))),
    ...read.flatMap((card, index) => seatsOf(card, documents[index]?.roleOpenings ?? []).map((seat): HelpEntry => ({ kind: "seat", seat }))),
  ];
  const items = entries.map((entry): HelpItemKind => (entry.kind === "ask" ? { kind: "ask", tag: entry.ask.tag } : { kind: "seat" }));
  const origin = consoleOrigin();

  return (
    <main className={SECTION_PAGE}>
      <div className="flex flex-wrap items-baseline gap-x-[18px] gap-y-1.5 sm:sr-only max-sm:justify-between max-sm:gap-x-[10px] max-sm:gap-y-1 max-sm:px-[2px]">
        <h1 className={PAGE_TITLE}>Help wanted</h1>
        <p className="m-0 font-mono text-label uppercase tracking-[0.1em] text-muted-foreground max-sm:whitespace-nowrap max-sm:text-mono-label" data-seats-count>
          <span className="max-sm:hidden">{helpCountLine(totals)}</span>
          <span className="sm:hidden">{helpCountLineShort(totals)}</span>
        </p>
      </div>

      <div data-seats-body className="flex flex-col items-stretch gap-4 max-sm:gap-2.5">
        <div className={RAIL_LEFT}>
          <SeatFilter current={stage} counts={counts} />
        </div>
        <div className="min-w-0 flex-1">
          {entries.length > 0 ? (
            <SeatList key={stage} items={items} tags={TAG_OPTIONS}>
              {entries.map((entry) =>
                entry.kind === "seat" ? (
                  <SeatCard key={entry.seat.id} seat={entry.seat} action={seatAction(entry.seat, { consoleOrigin: origin })} />
                ) : (
                  <AskCard key={entry.ask.id} ask={entry.ask} />
                ),
              )}
            </SeatList>
          ) : (
            <p className={EMPTY_NOTE}>{stage === "all" ? SEATS_EMPTY : SEATS_EMPTY_AT_STAGE[stage]}</p>
          )}
        </div>
      </div>
    </main>
  );
}
