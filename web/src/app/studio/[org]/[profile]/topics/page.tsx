// IN1 — the Topics and stack step of a listing (openproduct-worldclass).
//
// Where this listing sits in the catalogue, and what it is built with. Both are
// AUTHORED — a maintainer's own answer — which is why the licence is not here:
// that one is observed from the repository at publish, and a field for it would
// invite a claim where the product publishes a finding (OPC-7).
//
// DRAWN AS THE EDITOR WITH ITS OWN CARD OPEN (openproduct redesign): the
// hero's chips are what this form writes, so the card sits first under it.
//
// Progressive enhancement, no client JS, the token never in the browser
// (OX5b): the form posts to the sibling `actions` route, which reads the
// session server-side. `from` tells that route which step to return to — a
// save that threw a maintainer back to the overview would make the steps
// worse than the one page they replaced.

import { StudioLive } from "../../../live-save";
import { LISTING_VOCABULARY } from "../../../notices";
import { CompletenessPanel } from "../completeness-panel";
import { EditorColumns, SectionCard, stepHrefs } from "../editor";
import { loadListing } from "../listing-shell";

import { TopicsForm } from "./topics-form";

export const dynamic = "force-dynamic";

export default async function ListingTopicsPage(props: {
  params: Promise<{ org: string; profile: string }>;
  searchParams: Promise<{ notice?: string; error?: string; blockers?: string }>;
}) {
  const { org, profile: profileId } = await props.params;
  const loaded = await loadListing(org, profileId, await props.searchParams, `/studio/${org}/${profileId}/topics`);
  if (loaded.kind === "failed") return loaded.element;
  const { profile, notice, blockers, action } = loaded.listing;
  const hrefs = stepHrefs(org, profileId);

  return (
    <StudioLive vocabulary={LISTING_VOCABULARY} notice={notice} blockers={blockers} flush>
      <EditorColumns rail={<CompletenessPanel org={org} profileId={profileId} subject={profile} />}>
        <SectionCard id="topics" title="Category and stack">
          {/* Posts in the background (OPP15) — see the note on the Details
              form: a save here changes what was typed into what was typed. */}
          <TopicsForm profile={profile} action={action} from="topics" cancelHref={hrefs.overview} />
        </SectionCard>
      </EditorColumns>
    </StudioLive>
  );
}
