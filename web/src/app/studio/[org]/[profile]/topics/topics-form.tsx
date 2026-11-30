// Category and stack, as one form (the Topics step). Drawn on its step's
// page and, since the single page (2026-11-30), in the overview's Category
// and stack card, where it opens in place (`../in-place.tsx`).

import {
  PROVENANCE_LABEL,
  PROVENANCE_NOTE,
  canonicaliseStack,
  facet,
  importedStack,
  labelOf,
  type MaintainerProfile,
} from "@openproduct/contracts";

import { BTN_PRIMARY, FIELD, LABEL } from "../../../../ui/design";
import { CARD_FORM, CancelLink, FORM_FOOT } from "../editor";

export function TopicsForm({
  profile,
  action,
  from,
  cancelHref,
}: {
  profile: Pick<
    MaintainerProfile,
    "stack" | "stackCanonical" | "repoTopics" | "category" | "hosting" | "pricing"
  >;
  action: string;
  from?: string;
  cancelHref: string;
}) {
  const unrecognisedStack = canonicaliseStack(profile.stack).unrecognised;
  // IN2 — the repository's own topics fill the stack only when nothing was
  // authored. A maintainer's list always wins; the observation waits.
  const stack = importedStack(profile.stack, profile.repoTopics);
  return (
    <form method="post" action={action} data-live="stay" className={CARD_FORM}>
      <input type="hidden" name="intent" value="update-topics" />
      {from ? <input type="hidden" name="from" value={from} /> : null}
      <div>
        <label htmlFor="stack" className={LABEL}>
          Stack tags
        </label>
        <input
          id="stack"
          name="stack"
          type="text"
          defaultValue={stack.value ?? ""}
          placeholder="typescript, cloudflare"
          className={FIELD}
        />
        <p className="m-0 mt-1.5 text-[13px] leading-[1.5] text-muted-foreground">
          Comma-separated, at most 12.{" "}
          <span title={PROVENANCE_NOTE[stack.provenance]}>{PROVENANCE_LABEL[stack.provenance]}.</span>
          {stack.provenance === "authored" && stack.observed !== null && stack.observed !== stack.value ? (
            <> Repository topics: <span className="text-foreground">{stack.observed}</span>.</>
          ) : null}
        </p>
        {/* THE CANONICALISATION PREVIEW (CT1) — the facet picker's whole
            feedback loop. A maintainer writes anything; this says which of
            it the catalog recognised, so "why is my product not under
            TypeScript" is answered before it is asked rather than after.
            Nothing is blocked: an unrecognised entry stays on the page in
            their own words, and simply is not counted. */}
        {profile.stack.length > 0 ? (
          <p className="m-0 mt-1.5 text-[13px] leading-[1.5] text-muted-foreground">
            Counted as{" "}
            {profile.stackCanonical.length > 0 ? (
              <span className="font-mono text-foreground">
                {profile.stackCanonical.map((value) => labelOf("stack", value) ?? value).join(" · ")}
              </span>
            ) : (
              <span className="text-foreground">nothing yet</span>
            )}
            {unrecognisedStack.length > 0 ? (
              <>
                {" "}— <span className="font-mono">{unrecognisedStack.join(", ")}</span> not in the filters.
              </>
            ) : (
              "."
            )}
          </p>
        ) : null}
      </div>

      {/* CT1 — the assigned facets (PP3 makes it three). Closed
          vocabularies, so a select rather than a text field: the values a
          reader can filter by and the values a maintainer can pick are one
          list. */}
      <div className="grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
        {(
          [
            ["category", "Category"],
            ["hosting", "Hosting"],
            ["pricing", "Pricing"],
          ] as const
        ).map(([facetId, label]) => (
          <div key={facetId}>
            <label htmlFor={facetId} className={LABEL}>
              {label}
            </label>
            <select id={facetId} name={facetId} defaultValue={profile[facetId] ?? ""} className={FIELD}>
              {/* Not "Other": leaving it unanswered is a real answer, and a
                  default bucket would put this listing in a facet nobody
                  chose. */}
              <option value="">Not stated</option>
              {(facet(facetId)?.values ?? []).map((value) => (
                <option key={value.value} value={value.value}>
                  {value.label}
                </option>
              ))}
            </select>
            {facetId === "category" ? (
              // LR9 — the one facet the products list requires, said
              // where it is picked.
              <p className="m-0 mt-1.5 text-[13px] leading-[1.5] text-muted-foreground">
                Needed to appear on the products list.
              </p>
            ) : null}
          </div>
        ))}
      </div>
      <div className={FORM_FOOT}>
        <button type="submit" className={BTN_PRIMARY}>
          Save topics and stack
        </button>
        <CancelLink href={cancelHref} />
      </div>
    </form>
  );
}
