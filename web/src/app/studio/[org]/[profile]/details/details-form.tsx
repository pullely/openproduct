// The listing's own words, as one form (IN1's Details step). Drawn on its
// step's page and, since the single page (2026-11-30), in the About card of
// the overview, where it opens in place (`../in-place.tsx`). One form, so the
// two can never ask for different fields.
//
// `from` names the step to come back to; on the overview it is left out, and
// the actions route answers with the overview.

import { MAX_INSTALL_LINE, type MaintainerProfile } from "@openproduct/contracts";

import { BTN_PRIMARY, FIELD, LABEL, TEXTAREA } from "../../../../ui/design";
import { CARD_FORM, CARD_RULE, CancelLink, CardSubhead, FIELD_PAIR, FORM_FOOT } from "../editor";
import { RepoUrlField } from "./repo-url-field";

export function DetailsForm({
  profile,
  tagline,
  action,
  from,
  cancelHref,
}: {
  profile: Pick<MaintainerProfile, "slug" | "repoUrl" | "liveUrl" | "pitch" | "installLine">;
  /** IN2 — `authored ?? observed`: the maintainer's sentence, or the repository's. */
  tagline: string | null;
  action: string;
  from?: string;
  cancelHref: string;
}) {
  return (
    <form method="post" action={action} data-live="stay" className={CARD_FORM}>
      <input type="hidden" name="intent" value="update-details" />
      {from ? <input type="hidden" name="from" value={from} /> : null}
      <CardSubhead>Intro</CardSubhead>
      <div className={FIELD_PAIR}>
        <div>
          <label htmlFor="slug" className={LABEL}>
            Public address
          </label>
          <span className="flex h-[44px] items-center overflow-hidden rounded-[14px] border border-border bg-card focus-within:border-endorse focus-within:ring-[3px] focus-within:ring-endorse-soft">
            <span className="pl-3 font-mono text-[13px] text-muted-foreground">openproduct.live/</span>
            <input
              id="slug"
              name="slug"
              type="text"
              maxLength={64}
              defaultValue={profile.slug}
              className="h-full min-w-0 flex-1 border-0 bg-transparent pl-0.5 pr-3 text-nozoom text-foreground outline-none"
            />
          </span>
        </div>
        <div>
          <label htmlFor="tagline" className={LABEL}>
            Tagline
          </label>
          <input
            id="tagline"
            name="tagline"
            type="text"
            maxLength={200}
            // IN2 — the observation FILLS A GAP and never overwrites:
            // this is `authored ?? observed`, so a maintainer's own
            // sentence always wins and the repository's only appears
            // where there was nothing. Saving makes whatever is here
            // theirs.
            defaultValue={tagline ?? ""}
            placeholder="One line, said plainly."
            className={FIELD}
          />
        </div>
      </div>
      <div className={FIELD_PAIR}>
        <div>
          <label htmlFor="repoUrl" className={LABEL}>
            Repository URL
          </label>
          {/* OB6 — offers the repo typed on Open a build while none
              is saved; the same input, so the save is unchanged. */}
          <RepoUrlField saved={profile.repoUrl ?? null} />
        </div>
        <div>
          <label htmlFor="liveUrl" className={LABEL}>
            Live URL
          </label>
          <input
            id="liveUrl"
            name="liveUrl"
            type="url"
            defaultValue={profile.liveUrl ?? ""}
            placeholder="https://…"
            className={FIELD}
          />
        </div>
      </div>
      <div className={CARD_RULE}>
        <CardSubhead>About</CardSubhead>
      </div>
      <div>
        <label htmlFor="pitch" className={LABEL}>
          Pitch
        </label>
        <textarea
          id="pitch"
          name="pitch"
          rows={8}
          defaultValue={profile.pitch ?? ""}
          placeholder="What it does, who it is for, and the decision you made that others did not."
          className={TEXTAREA}
        />
      </div>
      {/* PV2 — the one field on this form a reader may RUN, so it is
          the one that says what happens to it: a maintainer typed
          this, and nothing here has run it. */}
      <div>
        <label htmlFor="installLine" className={LABEL}>
          Install command
        </label>
        <input
          id="installLine"
          name="installLine"
          type="text"
          maxLength={MAX_INSTALL_LINE}
          defaultValue={profile.installLine ?? ""}
          placeholder="npx create-your-thing"
          aria-describedby="install-note"
          className={`${FIELD} font-mono text-[13px]`}
        />
        <p id="install-note" className="m-0 mt-1.5 text-[13px] leading-[1.5] text-muted-foreground">
          One command. No pipes, chained commands or redirection.
        </p>
      </div>
      <div className={FORM_FOOT}>
        <button type="submit" className={BTN_PRIMARY}>
          Save listing
        </button>
        <CancelLink href={cancelHref} />
      </div>
    </form>
  );
}
