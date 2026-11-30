// IN1 — the Details step of a listing (openproduct-worldclass).
//
// The listing's own words — the name, the sentence under it, the pitch, the
// install line and the two links — plus the repository check, which is the
// one act that turns a typed URL into an OBSERVED fact (OPC-2). They are one
// step because a maintainer filling in a repository URL wants to check it in
// the same breath.
//
// DRAWN AS THE EDITOR WITH ITS ABOUT CARD OPEN (openproduct redesign): the
// hero above, the form where the pitch is printed, the rail beside it with
// the check under the fields it fills.
//
// Progressive enhancement, no client JS, the token never in the browser
// (OX5b): the form posts to the sibling `actions` route, which reads the
// session server-side. `from` tells that route which step to return to — a
// save that threw a maintainer back to the overview would make the steps
// worse than the one page they replaced.

import {
  hasObservation,
  importedStack,
  importedValue,
} from "@openproduct/contracts";

import { BTN_OUTLINE } from "../../../../ui/design";
import { StudioLive } from "../../../live-save";
import { LISTING_VOCABULARY } from "../../../notices";
import { CompletenessPanel } from "../completeness-panel";
import { EditorColumns, stepHrefs } from "../editor";
import { ImportPanel } from "../import-panel";
import { loadListing } from "../listing-shell";
import { AboutCard } from "../sections";
import { DetailsForm } from "./details-form";

export const dynamic = "force-dynamic";

export default async function ListingDetailsPage(props: {
  params: Promise<{ org: string; profile: string }>;
  searchParams: Promise<{ notice?: string; error?: string; blockers?: string }>;
}) {
  const { org, profile: profileId } = await props.params;
  const loaded = await loadListing(org, profileId, await props.searchParams, `/studio/${org}/${profileId}/details`);
  if (loaded.kind === "failed") return loaded.element;
  const { profile, notice, blockers, action } = loaded.listing;
  const hrefs = stepHrefs(org, profileId);

  // IN2 — the four fields an import fills, each with where its value came
  // from. `slug` is in practice always authored: a listing cannot exist
  // without an address, so there is never a gap for the repository's own name
  // to fill. It is shown anyway, because seeing that the repository calls
  // itself something else is exactly the sort of thing a maintainer wants to
  // know before they publish.
  const imported = [
    importedValue("name", profile.slug, profile.repoName),
    importedValue("description", profile.tagline, profile.repoDescription),
    importedValue("licence", null, profile.repoLicence),
    importedStack(profile.stack, profile.repoTopics),
  ];

  return (
    <StudioLive vocabulary={LISTING_VOCABULARY} notice={notice} blockers={blockers} flush>
      <EditorColumns
        rail={
          <>
            <CompletenessPanel org={org} profileId={profileId} subject={profile} />
            <ImportPanel values={imported} checkedAt={profile.repoCheckedAt} observed={hasObservation(profile)}>
              {/* NOT a background act (OPP15): a check exists to put the
                  repository's own words into the fields — `authored ??
                  observed` — so the whole document coming back is the answer,
                  as it always was. See `studio/live-save.tsx`. */}
              <form method="post" action={action}>
                <input type="hidden" name="intent" value="repo-check" />
                <input type="hidden" name="from" value="details" />
                <button type="submit" className={BTN_OUTLINE}>
                  Check repository
                </button>
              </form>
              <span className="text-[13px] leading-[1.5] text-muted-foreground">
                {profile.repoVisibility === "private"
                  ? "The last check read the repository as private. Make it public on GitHub, or clear the link."
                  : "Fills a gap. Never overwrites what you wrote."}
              </span>
            </ImportPanel>
          </>
        }
      >
        <AboutCard
          profile={profile}
          hrefs={hrefs}
          editing={
            // OPP15 — POSTS IN THE BACKGROUND (`data-live="stay"`). A save
            // here changes what the maintainer just typed into what they
            // typed, so the form is already showing the truth when the answer
            // lands and nothing on this page can be wrong if the re-render
            // behind it is lost.
            <DetailsForm
              profile={profile}
              tagline={imported[1]!.value}
              action={action}
              from="details"
              cancelHref={hrefs.overview}
            />
          }
        />
      </EditorColumns>
    </StudioLive>
  );
}
