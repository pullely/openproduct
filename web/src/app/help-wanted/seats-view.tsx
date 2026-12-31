import { fetchHelp } from "../help/help-api";
import { FOCUS, PAGE_TITLE, SECTION_PAGE } from "../ui/design";
import { FailurePanel } from "../ui/failure";
import { AppLink } from "../ui/link";
import { CONTRIBUTORS_COLLECTION, CONTRIBUTORS_GUIDE, FIND_A_PROJECT_GUIDE, HELP_HEADING } from "./help-copy";
import { HelpList } from "./help-list";
import { atSeatStage, seatsPath, type SeatStageFilter } from "./seats";

/**
 * Help wanted (RD-3): every ask, poll and open seat, one card to a row, in
 * the order the API gives them: newest first, with the products mixed so no
 * crew has the top of the page (`contracts/feed-mix.ts`, `HELP_MIX`).
 *
 * The whole list opens with who posts here and how to answer (`help-copy.ts`);
 * a filtered address is the section's plain list.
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
        <h1 className={`${PAGE_TITLE} mb-4`}>{stage === "all" ? HELP_HEADING : "Help wanted"}</h1>
        {stage === "all" ? (
          <p className="m-0 -mt-1.5 mb-5 max-w-[68ch] text-[15px] leading-[1.6] text-copy">
            These come from people building a product in the open, so you can read the code before you offer anything. An
            ask is a one-off job with the time it takes, a poll is a quick opinion, and a seat is an ongoing role on the
            crew. Open a card to see what is needed, then sign in to answer. Our{" "}
            <AppLink href={CONTRIBUTORS_COLLECTION} className={`text-foreground underline underline-offset-4 ${FOCUS}`}>
              collection of projects looking for contributors
            </AppLink>{" "}
            says what each needs in one line. New to this? Read{" "}
            <AppLink href={FIND_A_PROJECT_GUIDE} className={`text-foreground underline underline-offset-4 ${FOCUS}`}>
              how to find a project to contribute to
            </AppLink>
            . Need help on your own project? Read{" "}
            <AppLink href={CONTRIBUTORS_GUIDE} className={`text-foreground underline underline-offset-4 ${FOCUS}`}>
              how to find contributors
            </AppLink>
            .
          </p>
        ) : null}
        <HelpList key={stage} items={atSeatStage(items, stage)} />
      </div>
    </main>
  );
}
