import { fetchHelp } from "../help/help-api";
import { PAGE_TITLE, SECTION_PAGE } from "../ui/design";
import { FailurePanel } from "../ui/failure";
import { HelpList } from "./help-list";
import { atSeatStage, seatsPath, type SeatStageFilter } from "./seats";

/**
 * Help wanted (RD-3): every ask, poll and open seat, one card to a row, in
 * the order the API gives them: newest first, with the products mixed so no
 * crew has the top of the page (`contracts/feed-mix.ts`, `HELP_MIX`).
 *
 * `stage` keeps the addresses the page had when it was filtered by stage
 * (`/help-wanted/stage/ideas`): they still open, and list what they said.
 */
export async function HelpWantedView({ stage = "all" }: { stage?: SeatStageFilter }) {
  const items = await fetchHelp();
  if (items === null) {
    return (
      <FailurePanel
        kind="unavailable"
        what="The help wanted list could not be loaded. It is not something you did, and trying again in a moment usually works."
        actions={[
          { label: "Try again", href: seatsPath(stage) },
          { label: "Products", href: "/products" },
        ]}
      />
    );
  }
  return (
    <main className={SECTION_PAGE}>
      <div className="min-w-0" data-help-body>
        <h1 className={`${PAGE_TITLE} mb-4`}>Help wanted</h1>
        <HelpList key={stage} items={atSeatStage(items, stage)} />
      </div>
    </main>
  );
}
