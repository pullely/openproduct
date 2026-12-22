import type { PublicHelped } from "@openproduct/contracts";

import { initialsOf } from "../../feed/tile";
import { PersonName } from "../../ui/bits";

import { TagChip } from "./ask-bits";
import { ASK_TAG_FILL } from "./asks-view";

const CARD =
  "flex flex-col gap-3 rounded-[16px] border border-border bg-card px-[22px] py-5 max-sm:px-4 max-sm:py-[18px] scroll-mt-[80px]";
const TITLE = "m-0 text-[18px] font-semibold leading-[1.3] tracking-[-0.015em] text-foreground outline-none";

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
                <PersonName name={name} handle={person.handle} className="tap-h truncate text-[14px] font-semibold text-foreground" />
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
