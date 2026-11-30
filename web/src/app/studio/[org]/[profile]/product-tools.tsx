// The product page's own controls, moved into the studio (owner request,
// 2026-11-30): the product page was a second editor — a Manage / Visitor
// switch with its own forms — and there is one editor now, this page.
//
// NOTHING IS REBUILT. These are the product page's own client components,
// saving through the product page's own `/{slug}/manage/*` routes, as they
// always did. `MakerStudio` is what lets them draw: outside it the maker's
// controls never render, so the product page is the page everybody gets.
//
// They show once the overlay says this visitor writes on the crew, exactly as
// they did on the product page. A draft listing has no public page, so the
// post and milestone tools wait for the publish; the stage moves either way.

import type { MaintainerProfile } from "@openproduct/contracts";

import { MilestonesManager, NeedsYou, NewPostRow } from "../../../[slug]/maker/lazy";
import { StageRow } from "../../../[slug]/maker/stage-row";
import { MakerStudio } from "../../../[slug]/maker/use-maker";
import { whereItRunsOfProfile } from "../../../[slug]/where-it-runs";
import { SectionCard } from "./editor";

export function ProductTools({
  profile,
}: {
  profile: Pick<MaintainerProfile, "slug" | "stage" | "repoUrl" | "tryUrl" | "visibility">;
}) {
  const start = {
    stage: profile.stage ?? "idea",
    repoUrl: profile.repoUrl ?? null,
    tryUrl: profile.tryUrl ?? null,
    whereItRuns: whereItRunsOfProfile({}),
  };
  const published = profile.visibility === "public";
  return (
    <MakerStudio>
      <SectionCard id="product" title="Stage, posts and milestones">
        <div className="mt-2 grid gap-4">
          <StageRow slug={profile.slug} start={start} look="shipping" />
          {published ? (
            <>
              <NeedsYou slug={profile.slug} />
              <NewPostRow slug={profile.slug} />
              <MilestonesManager slug={profile.slug} standalone />
            </>
          ) : (
            <p className="m-0 text-[13px] leading-[1.5] text-muted-foreground">
              Posts and milestones appear on the product&apos;s page, so they open once it is published.
            </p>
          )}
        </div>
      </SectionCard>
    </MakerStudio>
  );
}
