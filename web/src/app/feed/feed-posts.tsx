"use client";

import * as React from "react";
import { homeFeedItemId, type HomeFeedItem } from "@openproduct/contracts";

import { BTN_SOFT, FOCUS } from "../ui/design-core";
import { whenIdle } from "../ui/lightly";
import { AppLink } from "../ui/link";
import { useAhead } from "../ui/use-ahead";
import { FEED_MORE_FAILED, FEED_MORE_LABEL, FEED_MORE_LOADING, feedMoreItems, feedPageDataPath, feedPagePath, heldHelpLine } from "./feed-copy";
import { myPosts, noPosts, subscribeMyPosts } from "./my-posts";

const loadCards = () => import("./feed-cards");
const MoreCards = React.lazy(() => loadCards().then((module) => ({ default: module.FeedCards })));
const Skeleton = React.lazy(() => import("../ui/card-skeleton").then((module) => ({ default: module.CardSkeleton })));

interface FeedPageData {
  readonly items: readonly HomeFeedItem[];
  readonly next: string | null;
  readonly heldHelp: number;
}

/**
 * The feed's list: the first page is the server's (`children`), and the pages
 * after it are added as the reader comes near the end of it (RD-6).
 *
 * THE NEXT PAGE IS READ WHILE THIS ONE IS BEING READ. Once the page is idle
 * the next one is fetched and kept, so by the time the reader is two screens
 * from the end there is nothing left to wait for. A reader whose browser asks
 * to save data gets the button instead, and so does anyone whose page failed.
 *
 * "SHOW MORE" IS A LINK. Without script it opens the next page as a document
 * of its own; with it, a press adds the page here.
 *
 * COMING BACK FINDS THE LIST AS IT WAS LEFT. The pages already added are kept
 * for the life of the tab, under the first page's own cursor, so going into a
 * product and back does not start the feed again. A feed that has moved on
 * has another cursor, and starts fresh.
 */
const kept = new Map<string, { items: HomeFeedItem[]; cursor: string | null; held: number }>();
const read = new Map<string, Promise<FeedPageData>>();

function readPage(cursor: string): Promise<FeedPageData> {
  const known = read.get(cursor);
  if (known) return known;
  const asked = fetch(feedPageDataPath(cursor), { headers: { accept: "application/json" } })
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
    .then((page: Partial<Record<keyof FeedPageData, unknown>>): FeedPageData => ({
      items: Array.isArray(page.items) ? (page.items as HomeFeedItem[]) : [],
      next: typeof page.next === "string" && page.next.length > 0 ? page.next : null,
      heldHelp: typeof page.heldHelp === "number" ? page.heldHelp : 0,
    }));
  read.set(cursor, asked);
  // A page that failed is asked for again rather than remembered.
  asked.catch(() => read.delete(cursor));
  return asked;
}

export function FeedPosts({
  held,
  next = null,
  heldHelp = 0,
  helpTotal,
  returnTo,
  children,
}: {
  /** The ids the server-drawn page holds. */
  held: readonly string[];
  next?: string | null;
  /** How many help posts the feed kept back, known on its last page. */
  heldHelp?: number;
  /** Everything on Help wanted, when the page knows it. */
  helpTotal?: number;
  returnTo: string;
  children: React.ReactNode;
}) {
  const [state, setState] = React.useState(() => (next !== null && kept.get(next)) || { items: [] as HomeFeedItem[], cursor: next, held: heldHelp });
  const [status, setStatus] = React.useState<"idle" | "loading" | "failed">("idle");
  const end = React.useRef<HTMLElement>(null);
  const appended = React.useMemo(() => feedMoreItems(held, state.items), [held, state.items]);
  const { cursor } = state;
  const just = React.useSyncExternalStore(subscribeMyPosts, myPosts, noPosts);
  const mine = React.useMemo(() => feedMoreItems([...held, ...state.items.map(homeFeedItemId)], just.map((post) => ({ type: "post", post }))), [held, state.items, just]);

  const add = React.useCallback(() => {
    if (cursor === null) return;
    setStatus("loading");
    readPage(cursor)
      .then((page) => {
        setState((was) => {
          // Two asks for one page add it once.
          if (was.cursor !== cursor) return was;
          const now = { items: [...was.items, ...page.items], cursor: page.next, held: page.heldHelp };
          if (next !== null) kept.set(next, now);
          return now;
        });
        setStatus("idle");
      })
      .catch(() => setStatus("failed"));
  }, [cursor, next]);

  // Read the next page once this one has settled.
  React.useEffect(() => {
    if (cursor === null) return;
    return whenIdle(() => {
      void loadCards();
      void readPage(cursor).catch(() => {});
    });
  }, [cursor]);

  // Add it before the reader gets there.
  useAhead(end, cursor !== null && status === "idle", add);

  return (
    <>
      <ol className="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-3 p-0" data-feed-posts>
        {mine.length > 0 ? (
          <React.Suspense fallback={null}>
            <MoreCards items={mine} returnTo={returnTo} />
          </React.Suspense>
        ) : null}
        {children}
        {appended.length > 0 ? (
          <React.Suspense fallback={null}>
            <MoreCards items={appended} returnTo={returnTo} />
          </React.Suspense>
        ) : null}
        {status === "loading" ? (
          <li>
            <React.Suspense fallback={null}>
              <Skeleton />
            </React.Suspense>
          </li>
        ) : null}
      </ol>
      {cursor !== null ? (
        <nav ref={end} aria-label="More posts" className="flex min-h-[44px] flex-wrap items-center justify-center gap-3 pt-4">
          {status !== "idle" ? (
            <span role="status" className={status === "loading" ? "sr-only" : "text-[13px] text-muted-foreground"}>
              {status === "loading" ? FEED_MORE_LOADING : FEED_MORE_FAILED}
            </span>
          ) : null}
          <AppLink
            href={feedPagePath(cursor)}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (status !== "loading") add();
            }}
            data-feed-next
            aria-busy={status === "loading" ? true : undefined}
            className={`${BTN_SOFT} ${FOCUS}`}
          >
            {FEED_MORE_LABEL}
          </AppLink>
        </nav>
      ) : state.held > 0 ? (
        <div data-feed-held className="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-[16px] border border-border bg-card px-5 py-[18px]">
          <p className="m-0">{heldHelpLine(state.held)}</p>
          <AppLink href="/help-wanted" className={`${BTN_SOFT} ${FOCUS}`}>
            {helpTotal ? `See all ${helpTotal}` : "See all"}
          </AppLink>
        </div>
      ) : null}
    </>
  );
}
