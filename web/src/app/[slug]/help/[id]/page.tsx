import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { breadcrumbJsonLd, helpItemPath, isHelpId, pollIntro, threadAcceptsPosts, type HelpItem } from "@openproduct/contracts";
import { fetchHelp } from "../../../help/help-api";
import { HelpCard } from "../../../help/help-card";
import { HelpResume } from "../../../help/help-resume";
import { helpShareText, helpTitle } from "../../../help/help-view";
import { fetchPublicProfile, fetchThread, publicApexOrigin } from "../../../public-api";
import { BOARD_CARD, BOARD_PAGE, BTN_INK, BTN_SOFT, FOCUS, SIDE_CARD, SIDE_TITLE } from "../../../ui/design";
import { JsonLd } from "../../../ui/json-ld";
import { AppLink } from "../../../ui/link";
import { cardMeta } from "../../../ui/og";
import { ProductTile } from "../../../ui/product-tile";
import { PostThread } from "../../posts/post-thread";

/**
 * One ask, poll or open seat, at an address of its own (RD-3).
 *
 * WHAT A SHARE POINTS AT. The card on Home opens a pop-up, so this page is
 * for a link from somewhere else, for a browser with no script, and for
 * coming back from the sign-in page with an answer to send. It draws the
 * same card, the whole request, and the comments.
 */
export const revalidate = 60;

export async function generateStaticParams() {
  return [];
}

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

async function find(id: string): Promise<{ items: readonly HelpItem[] | null; item: HelpItem | null }> {
  if (!isHelpId(id)) return { items: null, item: null };
  const items = await fetchHelp();
  return { items, item: items?.find((entry) => entry.id === id) ?? null };
}

function describe(item: HelpItem): string {
  const text = (item.kind === "poll" ? pollIntro(item.description) : item.description) ?? `${item.product.name} is asking for help.`;
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 200 ? `${flat.slice(0, 199).trimEnd()}…` : flat;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const { item } = await find(id);
  if (!item) return { title: "Closed", robots: { index: false } };
  const apex = publicApexOrigin();
  const path = helpItemPath(item.product.slug, item.id);
  const title = helpTitle(item);
  const card = cardMeta(apex, `/og/help/${item.id}`, helpShareText(item));
  return {
    title: `${title} · ${item.product.name}`,
    description: describe(item),
    ...(apex ? { alternates: { canonical: `${apex}${path}` } } : {}),
    openGraph: { title, description: describe(item), type: "article", ...(apex ? { url: `${apex}${path}` } : {}), ...(card ? { images: card.images } : {}) },
    ...(card ? { twitter: card.twitter } : {}),
  };
}

export default async function HelpItemPage({ params }: PageProps) {
  const { slug, id } = await params;
  if (!isHelpId(id)) notFound();
  const { items, item } = await find(id);
  if (!item) {
    const profile = await fetchPublicProfile(slug);
    if (!profile) notFound();
    return (
      <main className={BOARD_PAGE}>
        <div className={`${BOARD_CARD} grid justify-items-center gap-3 py-10 text-center`}>
          <h1 className="m-0 text-[22px] font-semibold tracking-[-0.02em]">{items === null ? "This could not be loaded" : "This one is closed"}</h1>
          <p className="m-0 max-w-[46ch] text-[14px] text-muted-foreground">
            {items === null ? "Trying again in a moment usually works." : `${slug} has what it needed, or has stopped asking.`}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <AppLink href="/help-wanted" className={`${BTN_INK} ${FOCUS}`}>
              See what is open
            </AppLink>
            <AppLink href={`/${slug}`} className={`${BTN_SOFT} ${FOCUS}`}>
              Open {slug}
            </AppLink>
          </div>
        </div>
      </main>
    );
  }
  const here = helpItemPath(item.product.slug, item.id);
  if (item.product.slug !== slug) redirect(here);
  const thread = item.threadId ? await fetchThread(item.threadId) : null;
  const text = item.kind === "poll" ? pollIntro(item.description) : item.description;
  const more = (items ?? []).filter((other) => other.product.slug === slug && other.id !== item.id).slice(0, 4);
  const title = helpTitle(item);
  return (
    <main className={BOARD_PAGE}>
      <JsonLd
        data={breadcrumbJsonLd(
          [
            { name: "Help wanted", path: "/help-wanted" },
            { name: item.product.name, path: `/${slug}` },
            { name: title, path: here },
          ],
          publicApexOrigin(),
        )}
      />
      <HelpResume item={item} />
      <div className="grid grid-cols-[minmax(0,1fr)_280px] items-start gap-8 max-[1000px]:grid-cols-[minmax(0,1fr)]">
        <div className="grid min-w-0 gap-3">
          <h1 className="sr-only">
            {title}, {item.product.name}
          </h1>
          <HelpCard item={item} />
          {text ? (
            <section aria-labelledby="help-what" className={`${BOARD_CARD} grid gap-2.5`}>
              <h2 id="help-what" className="m-0 text-[18px] font-semibold tracking-[-0.015em]">
                {item.kind === "poll" ? "The question" : item.kind === "seat" ? "The role" : "What to do"}
              </h2>
              <p className="m-0 whitespace-pre-line text-[14px] leading-[1.55]">{text}</p>
            </section>
          ) : null}
          <section aria-labelledby="help-comments" className="rounded-[16px] border border-border bg-card pt-5">
            <h2 id="help-comments" className="m-0 px-[22px] pb-3 text-[18px] font-semibold tracking-[-0.015em] max-sm:px-[14px]">
              Comments
            </h2>
            <PostThread
              posts={thread?.posts ?? []}
              state={!item.threadId ? "none" : !thread ? "unread" : threadAcceptsPosts(thread.thread.state) ? "open" : "closed"}
              threadId={item.threadId}
              startsAs={item.id}
              action={`${here}/comment`}
              returnTo={here}
              draftKey={`op.draft.help.${item.id}`}
            />
          </section>
        </div>
        <aside className="grid min-w-0 gap-3" aria-label={`About ${item.product.name}`}>
          <section className={SIDE_CARD}>
            <div className="flex items-center gap-3">
              <ProductTile slug={slug} thumbnail={item.product.logo} size={44} />
              <AppLink href={`/${slug}`} className={`text-[16px] font-semibold text-foreground no-underline hover:underline ${FOCUS}`}>
                {item.product.name}
              </AppLink>
            </div>
            {item.product.tagline ? <p className="m-0 text-[14px]">{item.product.tagline}</p> : null}
          </section>
          {more.length > 0 ? (
            <section aria-labelledby="help-more" className={SIDE_CARD}>
              <h2 id="help-more" className={SIDE_TITLE}>
                More from {item.product.name}
              </h2>
              <ul className="m-0 grid list-none gap-2.5 p-0">
                {more.map((other) => (
                  <li key={other.id}>
                    <AppLink href={helpItemPath(slug, other.id)} className={`text-[14px] text-foreground [overflow-wrap:anywhere] ${FOCUS}`}>
                      {helpTitle(other)}
                    </AppLink>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
