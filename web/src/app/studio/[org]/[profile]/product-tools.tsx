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

import { whereItRunsOf, type MaintainerProfile } from "@openproduct/contracts";

import { AsksManager, CrewRoles, MilestonesManager, NeedsYou, NewPostRow } from "../../../[slug]/maker/lazy";
import { PostsManager } from "../../../[slug]/maker/posts-manager";
import { StageRow } from "../../../[slug]/maker/stage-row";
import { MakerStudio } from "../../../[slug]/maker/use-maker";
import { SectionCard } from "./editor";

export function ProductTools({
  profile,
}: {
  profile: Pick<
    MaintainerProfile,
    | "slug"
    | "stage"
    | "repoUrl"
    | "tryUrl"
    | "visibility"
    | "stageNote"
    | "productionUrl"
    | "productionSince"
    | "productionVersion"
    | "productionAccess"
  >;
}) {
  const stage = profile.stage ?? "idea";
  // The crew's own words for where it runs, so Change stage — and editing
  // the production link or version in place (2026-12-01) — starts from what
  // is there rather than from blank fields.
  const start = {
    stage,
    repoUrl: profile.repoUrl ?? null,
    tryUrl: profile.tryUrl ?? null,
    whereItRuns: whereItRunsOf(
      {
        stage,
        tryUrl: profile.tryUrl ?? null,
        stageNote: profile.stageNote ?? null,
        productionUrl: profile.productionUrl ?? null,
        productionSince: profile.productionSince ?? null,
        productionVersion: profile.productionVersion ?? null,
        productionAccess: profile.productionAccess ?? null,
      },
      () => null,
    ),
  };
  const published = profile.visibility === "public";
  // AK-1 — the second card is the one-off help the crew asks for, and what
  // people wrote back. An ask is on the product's public page, so it waits
  // for the publish like a post does.
  return (
    <MakerStudio>
      <SectionCard id="product" title="Stage, posts and milestones">
        <div className="mt-2 grid gap-4">
          <StageRow slug={profile.slug} start={start} look="shipping" />
          {published ? (
            <>
              <NeedsYou slug={profile.slug} />
              <NewPostRow slug={profile.slug} />
              <PostsManager slug={profile.slug} />
              <MilestonesManager slug={profile.slug} standalone />
            </>
          ) : (
            <p className="m-0 text-[13px] leading-[1.5] text-muted-foreground">
              Posts and milestones appear on the product&apos;s page, so they open once it is published.
            </p>
          )}
        </div>
      </SectionCard>
      {published ? (
        <SectionCard id="asks" title="Asks" meta="One-off help. Replies are private to the crew.">
          <div className="mt-2">
            <AsksManager slug={profile.slug} />
          </div>
        </SectionCard>
      ) : null}
    </MakerStudio>
  );
}

// Who holds which role on the crew, and (for a Lead) Edit crew — the product
// page's own card. It lived only on the product page's Crew tab, and since
// that page stopped drawing the maker's controls (2026-11-30) crew roles had
// no web editor at all (2026-12-01). It reads after load, for the crew only.
//
// PostsManager (in the card above) lists every post, drafts and published,
// each with Edit and Remove: a published post had no way back in.
export function StudioCrewRoles({ slug }: { slug: string }) {
  return (
    <MakerStudio>
      <div id="crew-roles" className="scroll-mt-24 empty:hidden">
        <CrewRoles slug={slug} />
      </div>
    </MakerStudio>
  );
}
