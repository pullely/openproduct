import { homeFeedItemId, type HelpItem, type HomeFeedPage, type PublicProfileCard } from "@openproduct/contracts";

import { BTN_INK, BTN_SOFT, FOCUS, SECTION_PAGE } from "../ui/design";
import { AppLink } from "../ui/link";

import { FEED_EMPTY_LINE, FEED_EMPTY_LINKS, FEED_EMPTY_TITLE, HOME_HEADING, HOME_LIST_PRODUCT, HOME_WELCOME } from "./feed-copy";
import { FeedCards } from "./feed-cards";
import { FeedFollowing, FeedPostBox, FeedYou } from "./feed-personal";
import { FeedPosts } from "./feed-posts";
import { HelpWantedCard, SECTION_ASIDE, SECTION_COLUMNS, WorthFollowingCard } from "./side-cards";

/**
 * Home (openproduct redesign, RD-2): what products have shipped and what they
 * want help with, newest first, with no company taking the page.
 *
 * TWO COLUMNS ON A DESKTOP, ONE ON A PHONE: the feed, and beside it the
 * products worth following and a door to Help wanted. A signed-in reader's
 * own cards (`feed-personal.tsx`) come under those, after load.
 *
 * ABOVE THE LIST, ONE OF TWO THINGS. A visitor reads what the site is and
 * finds *List your product*; somebody on a crew finds the box to post from,
 * and somebody signed in with no product yet finds the way to list one.
 *
 * ONE DOCUMENT FOR EVERYBODY (I6). Nothing here resolves an actor; every
 * personal thing is a client island whose server render is empty.
 */
export function FeedView({
  page,
  directory,
  help,
  returnTo,
}: {
  page: HomeFeedPage;
  /** The directory's first page, or null when it could not be read. */
  directory: readonly PublicProfileCard[] | null;
  help: readonly HelpItem[];
  returnTo: string;
}) {
  const onPage = page.items.map((item) => (item.type === "post" ? item.post.product.slug : item.help.product.slug));

  return (
    <main className={SECTION_PAGE}>
      <div className={SECTION_COLUMNS}>
        <section aria-labelledby="feed-title" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3" data-feed>
          <h1 id="feed-title" className="sr-only">
            {HOME_HEADING}
          </h1>
          {/* For a visitor only: the shell's pre-paint class hides it from
              somebody signed in, so the document stays the same for everyone. */}
          <div
            data-feed-welcome
            className="flex items-center justify-between gap-x-5 gap-y-3 rounded-[16px] border border-border bg-card px-5 py-4 max-sm:flex-col max-sm:items-start max-sm:p-4 [.op-signed-in_&]:hidden"
          >
            <p className="m-0">{HOME_WELCOME}</p>
            <AppLink href={HOME_LIST_PRODUCT.href} className={`${BTN_INK} max-sm:w-full ${FOCUS}`}>
              {HOME_LIST_PRODUCT.label}
            </AppLink>
          </div>
          {/* And for somebody signed in, the same class opens the post box's
              place at its full height, so the feed under it never moves. */}
          <div data-post-slot className="hidden min-h-[70px] rounded-[16px] border border-border bg-card px-4 py-3 [.op-signed-in_&]:block">
            <FeedPostBox />
          </div>
          {page.items.length > 0 ? (
            <FeedPosts held={page.items.map(homeFeedItemId)} next={page.next} heldHelp={page.heldHelp} helpTotal={help.length} returnTo={returnTo}>
              <FeedCards items={page.items} returnTo={returnTo} />
            </FeedPosts>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-[16px] border border-border bg-card px-7 py-9 text-center max-sm:px-5 max-sm:py-7" data-feed-empty>
              <h2 className="m-0 text-card-title font-semibold">{FEED_EMPTY_TITLE}</h2>
              <p className="m-0 max-w-[46ch] text-muted-foreground">{FEED_EMPTY_LINE}</p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
                {FEED_EMPTY_LINKS.map((link, index) => (
                  <AppLink key={link.href} href={link.href} className={`${index === 0 ? BTN_INK : BTN_SOFT} ${FOCUS}`}>
                    {link.label}
                  </AppLink>
                ))}
              </div>
            </div>
          )}
        </section>

        <aside aria-label="Beside the feed" className={SECTION_ASIDE} data-feed-right>
          {directory ? <WorthFollowingCard cards={directory} onPage={onPage} returnTo={returnTo} /> : null}
          <HelpWantedCard items={help} />
          <FeedFollowing />
          <FeedYou />
        </aside>
      </div>
    </main>
  );
}
