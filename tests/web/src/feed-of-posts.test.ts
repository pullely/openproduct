// The feed at `/` (openproduct-redesign OPR-3; boards `Feed`, `PhoneFeed`).
//
// This lane does not compile JSX, so what is pinned is the feed's pure half
// (`feed/feed-copy.ts`, `feed/feed-suggest.ts`) by calling it, and the
// components' SHAPE from source:
//
//   - the feed never draws a draft
//   - Follow on a card follows the PRODUCT
//   - "Worth following" lists products only, never people
//   - a feed nobody has posted to says so, and a failed read is a different page
//   - nothing personal is in the server render
//   - the next page is added before the reader gets to the end, and
//     *Show more* is a real link to it
//   - nothing on a card moves with the scroll

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  HOME_FEED_API,
  POSTING_DOCS_PATH,
  emptyReactionCounts,
  type HelpItem,
  type HomeFeedItem,
  type PublicProductPost,
  type PublicProfileCard,
} from "@openproduct/contracts";

import {
  FEED_CARD_ATTRIBUTE,
  FEED_EMPTY_LINKS,
  FEED_MINE_PATH,
  HOME_LIST_PRODUCT,
  HOME_WELCOME,
  feedPageDataPath,
  feedPagePath,
  feedMoreItems,
  followingCount,
  openSeatsLine,
  parseFeedMine,
} from "@openproduct-web/app/feed/feed-copy";
import { WORTH_FOLLOWING_LIMIT, worthFollowing } from "@openproduct-web/app/feed/feed-suggest";
import { fetchHomeFeed } from "@openproduct-web/app/help/help-api";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const read = (file: string) => readFileSync(resolve(APP_DIR, file), "utf-8");
/** A file's code with its prose removed (JSX comments included). */
const code = (file: string) =>
  read(file)
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const PAGE = "page.tsx";
const VIEW = "feed/feed-view.tsx";
const LIST = "feed/feed-posts.tsx";
const CARDS = "feed/feed-cards.tsx";
const SIDE = "feed/side-cards.tsx";
const YOU = "feed/feed-you.tsx";
const ASK_MINE = "feed/use-feed-mine.ts";
const MINE = "feed/mine/route.ts";
const CONTINUED = "feed/[cursor]/page.tsx";
const DATA = "feed/[cursor]/posts/route.ts";

const post = (n: number, over: Record<string, unknown> = {}): PublicProductPost =>
  ({
    id: `ppo_${String(n).padStart(32, "0")}`,
    kind: "feature",
    product: { slug: `product-${n}`, name: `product-${n}`, stage: "stage", logo: null },
    author: null,
    blocks: [{ block: "feature", value: "Something" }],
    publishedAt: "2026-05-30T10:00:00.000Z",
    reactions: emptyReactionCounts(),
    commentCount: 0,
    threadId: null,
    ...over,
  }) as PublicProductPost;

const card = (slug: string, over: Record<string, unknown> = {}): PublicProfileCard =>
  ({
    slug,
    tagline: `What ${slug} does`,
    category: "developer-tools",
    metrics: [],
    publishedAt: "2026-09-01T00:00:00.000Z",
    roleOpeningCount: 0,
    thumbnail: null,
    stage: "stage",
    ...over,
  }) as unknown as PublicProfileCard;

const item = (value: PublicProductPost): HomeFeedItem => ({ type: "post", post: value });
const help = (n: number): HomeFeedItem => ({
  type: "help",
  help: {
    id: `ask_${String(n).padStart(32, "0")}`,
    kind: "ask",
    title: "Try the importer",
    product: { slug: `product-${n}`, name: `product-${n}`, stage: "building", tagline: null, logo: null },
    poll: null,
  } as unknown as HelpItem,
});
const idOf = (entry: HomeFeedItem): string => (entry.type === "post" ? entry.post.id : entry.help.id);

describe("the feed never draws a draft", () => {
  const draft = post(2, { state: "draft", publishedAt: null });

  it("the read keeps published posts and drawable help only", async () => {
    const answer = {
      items: [item(post(1)), item(draft), item(post(3, { state: "removed" })), item(post(4, { publishedAt: "" })), help(5), { type: "help", help: { id: "x" } }, { type: "ad" }, null],
      next: "abc",
      heldHelp: 2,
    };
    const asked: string[] = [];
    const page = await fetchHomeFeed(null, (async (url: RequestInfo | URL) => {
      asked.push(new URL(String(url)).pathname);
      return new Response(JSON.stringify({ data: answer }), { status: 200 });
    }) as typeof fetch);
    expect(asked).toEqual([HOME_FEED_API.feed()]);
    expect(page?.items.map(idOf)).toEqual([post(1).id, idOf(help(5))]);
    expect(page).toMatchObject({ next: "abc", heldHelp: 2 });
    // A page after the first that could not be read is not an empty page.
    expect(await fetchHomeFeed("abc", (async () => new Response("", { status: 500 })) as typeof fetch)).toBeNull();
  });

  it("an appended page adds only what the list does not hold, published, each once", () => {
    expect(feedMoreItems([post(1).id], [item(post(1)), item(draft), item(post(5)), item(post(5)), help(6), help(6)]).map(idOf)).toEqual([
      post(5).id,
      idOf(help(6)),
    ]);
  });

  it("every list of the feed goes through one of the two, and the card draws nothing else", () => {
    expect(code(PAGE)).toContain("fetchHomeFeed()");
    expect(code(CONTINUED)).toContain("await fetchHomeFeed(cursor)");
    expect(code(DATA)).toContain("await fetchHomeFeed(cursor)");
    expect(code(LIST)).toContain("feedMoreItems(held, state.items)");
    // Straight under the page's `h1`, so each card's headline is an `h2`.
    expect(code(CARDS)).toMatch(/<ProductPostCard\s+post=\{item\.post\}\s+variant="feed"\s+returnTo=\{returnTo\}\s+headingLevel=\{2\}/);
    expect(code("help/help-card.tsx")).toContain("headingLevel = 2");
    expect(code("posts/post-card.tsx")).toContain("if (!isPublishedPost(post)) return null;");
    // The feed reads the PUBLIC feed and no crew route: a draft is in no
    // read this page makes.
    for (const file of [PAGE, VIEW, LIST, CONTINUED, DATA, "help/help-api.ts"]) {
      expect([file, /crew-api|crewPosts|fetchCrew|needs-you/.test(code(file))]).toEqual([file, false]);
    }
  });
});

describe("Follow follows the product", () => {
  it("a card's one Follow is the product's", () => {
    const head = code("posts/post-card.tsx");
    expect(head).toMatch(/<FollowButton\s+kind="listing"\s+value=\{post\.product\.slug\}/);
    expect(head.match(/<FollowButton\b/g)).toHaveLength(1);
  });

  it("no feed file follows a person", () => {
    for (const file of [VIEW, SIDE, LIST, YOU, "feed/feed-suggest.ts", "feed/follow-product.tsx"]) {
      expect([file, /kind="person"|kind: "person"|person:/.test(code(file).replace(/`person:\$\{person\.handle\}`/g, ""))]).toEqual([file, false]);
    }
    // Every row beside the list offers the product's own Follow.
    expect(code(SIDE)).toContain("<FollowProduct slug={product.slug} returnTo={returnTo} small />");
    expect(code("feed/follow-product.tsx")).toContain('followKey({ kind: "listing", value: slug })');
  });
});

describe('"Worth following" lists products only', () => {
  it("is built from directory cards, in the directory's order, with what is already on the page last", () => {
    const cards = ["a", "b", "c", "d", "e", "f"].map((slug) => card(slug));
    const order = worthFollowing(cards, [], cards.length).map((row) => row.slug);
    const first = order[0]!;
    const rows = worthFollowing(cards, [first]);
    expect(rows).toHaveLength(WORTH_FOLLOWING_LIMIT);
    // Already beside the list, so its place goes to one that is not; the rest
    // keep the directory's order.
    expect(rows.map((row) => row.slug)).toEqual(order.slice(1, 1 + WORTH_FOLLOWING_LIMIT));
    // The mixed feed can hold every product: the card is then the ones seen
    // least, never empty.
    expect(worthFollowing(cards, [...order, first]).map((row) => row.slug)).toEqual(order.slice(1, 1 + WORTH_FOLLOWING_LIMIT));
    for (const row of rows) {
      // A row is a product: a slug, a line about it, a logo. Nothing a person
      // has.
      expect(Object.keys(row).sort()).toEqual(["line", "slug", "thumbnail"]);
      expect(row.line).toBe(`What ${row.slug} does`);
    }
    // Below the floor is not suggested (the directory's own rule).
    expect(worthFollowing([card("bare", { tagline: null })])).toEqual([]);
  });

  it("the card reads nothing about people", () => {
    expect(code("feed/feed-suggest.ts")).not.toMatch(/handle|maker|person|contributor/i);
    const side = code(SIDE);
    expect(side).toContain("href={`/${product.slug}`}");
    expect(side).not.toMatch(/@\$\{|makerPath|handle/);
    expect(code(PAGE)).not.toMatch(/fetchPublicPeople|fetchContributorsDirectory/);
  });

  it("the reader's own cards come last in the column, so nothing public is pushed down when they draw", () => {
    const view = code(VIEW);
    const column = view.slice(view.indexOf("data-feed-right"));
    expect(column).toMatch(/<WorthFollowingCard[^>]*\/> : null\}\s*<HelpWantedCard items=\{help\} \/>\s*<FeedFollowing \/>\s*<FeedYou \/>\s*<\/aside>/);
  });

  it("one card points at Help wanted, and is not there when nothing is open", () => {
    const side = code(SIDE);
    expect(side).toMatch(/if \(items\.length === 0\) return null;\s*return \(\s*<SideCard id="side-help-wanted" title="Help wanted">/);
    expect(side).toContain("{helpCensus(items)}");
    expect(side).toContain('href="/help-wanted"');
    expect(openSeatsLine(1)).toBe("1 open seat");
    expect(openSeatsLine(2)).toBe("2 open seats");
  });
});

describe("an empty feed and a failed read are different pages", () => {
  it("nobody has posted yet: the page says so and points at Products and the posting docs", () => {
    const view = code(VIEW);
    expect(view).toMatch(/page\.items\.length > 0 \? \(\s*<FeedPosts/);
    expect(view).toContain("data-feed-empty");
    expect(view).toContain("{FEED_EMPTY_TITLE}");
    expect(FEED_EMPTY_LINKS.map((link) => link.href)).toEqual(["/products", POSTING_DOCS_PATH]);
    expect(existsSync(resolve(APP_DIR, "products/page.tsx"))).toBe(true);
  });

  it("a feed that could not be read is the shared failure panel", () => {
    const page = code(PAGE);
    expect(page).toMatch(/if \(page === null\) \{\s*return <FailurePanel kind="unavailable"/);
    // The directory failing costs the side cards, never the feed.
    expect(page).toContain("directory={directory?.projects ?? null}");
  });

  it("the page has one h1, read out and not drawn", () => {
    expect(code(VIEW).match(/<h1\b/g)).toHaveLength(1);
    expect(code(VIEW)).toMatch(/<h1 id="feed-title" className="sr-only">/);
    expect(code(PAGE)).not.toMatch(/<h1\b/);
  });
});

describe("the front page says what the site is, and offers the way in", () => {
  it("one short line and one button, above the first post", () => {
    expect(HOME_WELCOME).toBe("A directory of products built in the open.");
    // It stays one line beside its button (the owner's rule).
    expect(HOME_WELCOME.length).toBeLessThanOrEqual(50);
    expect(HOME_LIST_PRODUCT).toEqual({ label: "List your product", href: "/submit" });
    expect(existsSync(resolve(APP_DIR, "submit/page.tsx"))).toBe(true);
    const view = code(VIEW);
    expect(view).toContain("{HOME_WELCOME}");
    expect(view).toContain("href={HOME_LIST_PRODUCT.href}");
    expect(view.indexOf("data-feed-welcome")).toBeLessThan(view.indexOf("<FeedPosts "));
  });

  it("is in everybody's document, and takes no room for a browser with a session", () => {
    expect(code(VIEW)).toMatch(/data-feed-welcome\s+className="[^"]*\[\.op-signed-in_&\]:hidden"/);
    // The front page's, not every page of the feed's.
    expect(code(CONTINUED)).not.toContain("HOME_WELCOME");
  });
});

describe("nothing personal is in the feed's server render (I6)", () => {
  it("the page, its view and its continued page resolve no actor", () => {
    for (const file of [PAGE, VIEW, CONTINUED, DATA, "feed/feed-copy.ts", "feed/feed-suggest.ts"]) {
      const source = code(file);
      expect([file, /cookies\(|headers\(|SESSION_COOKIE|decodeSession|fetchFollowing|fetchMyListings|fetchOverlay/.test(source)]).toEqual([file, false]);
      expect([file, source.includes('"use client"')]).toEqual([file, false]);
    }
    expect(code(PAGE)).toContain("export const revalidate = 60;");
    expect(code(CONTINUED)).toContain("export const revalidate = 60;");
    expect(code(PAGE)).not.toContain("searchParams");
    expect(code(CONTINUED)).not.toContain("searchParams");
  });

  it("the personal columns draw nothing until the signed-in read answers", () => {
    const you = code(YOU);
    const ask = code(ASK_MINE);
    expect(you.startsWith('"use client";')).toBe(true);
    // The server snapshot is "nothing", and every component that reads it
    // returns null on it: the two cards, and the post box for somebody with
    // no product to post for.
    expect(ask).toContain("React.useSyncExternalStore(subscribe, current, nothing)");
    expect(ask).toContain("const nothing = (): FeedMine | null => null;");
    expect(you.match(/const data = useFeedMine\(\);/g)).toHaveLength(2);
    expect(you.match(/if \(!data\) return null;/g)).toHaveLength(2);
    expect(code("feed/post-box.tsx")).toMatch(/const products = useFeedMine\(\)\?\.products \?\? \[\];[\s\S]*?if \(!first\) \{\s*if \(!answered\) return null;/);
    // Its place is opened before the first paint, at its own height, so the
    // feed under it does not move when the box lands in it.
    expect(code(VIEW)).toMatch(/data-post-slot className="hidden min-h-\[70px\][^"]*\[\.op-signed-in_&\]:block"/);
    // Asked only when there is a session: the pre-paint hint, or — for a
    // session whose hint cookie is missing — `/auth/session`'s answer, which
    // the shell publishes. Either way, once, however many islands ask.
    expect(ask).toContain("const signedIn = React.useSyncExternalStore(subscribeVisitor, visitorSnapshot, unknownVisitor).signedIn;");
    expect(ask).toMatch(/if \(hintedSignedIn\(\) \|\| signedIn\) ask\(\);\s*\}, \[signedIn\]\);/);
    expect(ask).toContain("if (asked) return;");
    // AND THE CODE THAT DRAWS THEM IS FETCHED ONLY FOR A SESSION: the feed
    // imports three gates, and an anonymous visitor's browser never downloads
    // what it can never see.
    const gates = code("feed/feed-personal.tsx");
    expect(code(VIEW)).toContain('import { FeedFollowing, FeedPostBox, FeedYou } from "./feed-personal";');
    expect(code(VIEW)).not.toMatch(/from "\.\/(feed-you|post-box|new-post-dialog)"/);
    expect(gates.match(/React\.lazy\(\(\) => import\("\.\/feed-you"\)/g)).toHaveLength(2);
    expect(gates).toContain('React.lazy(() => import("./post-box")');
    expect(gates).not.toMatch(/^import .* from "\.\/(feed-you|post-box)";$/m);
    expect(gates).toContain("const never = (): boolean => false;");
    expect(gates).toContain("return React.useSyncExternalStore(subscribeVisitor, signedIn, never);");
    expect(gates.match(/if \(!useSignedIn\(\)\) return null;/g)).toHaveLength(3);
    expect(ask.match(/fetch\(/g)).toHaveLength(1);
    expect(ask).toContain("fetch(FEED_MINE_PATH");
    expect(ask).toContain('cache: "no-store"');
    expect(you).not.toMatch(/fetch\(/);
    expect(FEED_MINE_PATH).toBe("/feed/mine");
  });

  it("what the server sends beside the feed is the same for everybody", () => {
    const view = code(VIEW);
    expect(view).toContain("<FeedYou />");
    expect(view).toContain("<FeedPostBox />");
    expect(view).not.toMatch(/displayName|overlay|useVisitor/);
  });

  it("the signed-in read is never cached, and signed out is the same answer as failed", () => {
    const mine = code(MINE);
    expect(mine).toContain('const NO_STORE = { "cache-control": "no-store" } as const;');
    expect(mine).toContain("if (!session) return absent();");
    expect(mine).toContain('if (following.kind !== "ok") return absent();');
    expect(mine).toContain("new NextResponse(null, { status: 204, headers: NO_STORE })");
    expect(mine).toContain("NextResponse.json({ data }, { headers: NO_STORE })");
    // Only products with a public page are drawn: Manage opens that page.
    expect(mine).toContain('.filter((listing) => listing.visibility === "public")');
  });

  it("a body that is not the shape reads as nothing personal", () => {
    expect(parseFeedMine(null)).toBeNull();
    expect(parseFeedMine({ data: { products: "x", following: {} } })).toBeNull();
    const parsed = parseFeedMine({
      data: {
        products: [
          { slug: "ackstack", stage: "stage", milestoneCounts: { shipped: 3, total: 4 }, logo: null, openSeats: 2 },
          { slug: "nostage" },
          { slug: "idea-one", stage: "idea", milestoneCounts: { shipped: 0, total: 0 }, openSeats: -1 },
        ],
        following: {
          products: [{ slug: "meterwise", name: "meterwise", stage: "production", tagline: null, logo: null }, { name: "no slug" }],
          people: [{ handle: "ada", displayName: "Ada Lovelace" }, { displayName: "nobody" }],
        },
      },
    });
    expect(parsed?.products.map((p) => p.slug)).toEqual(["ackstack", "idea-one"]);
    expect(parsed?.products[0]?.milestoneCounts).toEqual({ shipped: 3, total: 4 });
    expect(parsed?.products[1]).toMatchObject({ milestoneCounts: null, openSeats: 0 });
    expect(parsed?.following.products.map((p) => p.slug)).toEqual(["meterwise"]);
    expect(parsed?.following.people.map((p) => p.handle)).toEqual(["ada"]);
    expect(parsed ? followingCount(parsed) : -1).toBe(2);
  });

  it("Manage opens the product's page", () => {
    const you = code(YOU);
    expect(you).toMatch(/href=\{`\/\$\{product\.slug\}`\}\s+aria-label=\{`Manage \$\{product\.slug\}`\}/);
    expect(you).toContain("<StageMark stage={product.stage} counts={product.milestoneCounts} short />");
    expect(you).not.toContain("/studio");
  });
});

describe("the next page is there before the reader is, and Show more is a link to it", () => {
  it("links to the next page's own address and reads the same page as JSON", () => {
    expect(feedPagePath("abc def")).toBe("/feed/abc%20def");
    expect(feedPageDataPath("abc")).toBe("/feed/abc/posts");
    const list = code(LIST);
    expect(list.startsWith('"use client";')).toBe(true);
    expect(list).toContain("href={feedPagePath(cursor)}");
    expect(list.match(/fetch\(/g)).toHaveLength(1);
    expect(list).toContain("fetch(feedPageDataPath(cursor)");
    // THE CARD'S CODE IS NOT IN WHAT A READER DOWNLOADS TO READ THE FEED —
    // nor in what every other page prefetches for the Home link. The page's
    // own cards are drawn on the server and handed to the list as children;
    // an appended page's are drawn by the same component, from a chunk of
    // its own.
    expect(list).not.toContain("post-card");
    expect(list).toContain('const loadCards = () => import("./feed-cards");');
    expect(list).toContain("React.lazy(() => loadCards()");
    expect(list).toContain("{children}");
    expect(list).toMatch(/appended\.length > 0 \? \(\s*<React\.Suspense fallback=\{null\}>\s*<MoreCards items=\{appended\} returnTo=\{returnTo\} \/>/);
    expect(read(CARDS).startsWith('"use client"')).toBe(false);
    for (const file of [VIEW, CONTINUED]) {
      expect([
        file,
        /<FeedPosts held=\{page\.items\.map\(homeFeedItemId\)\}[^>]*>\s*<FeedCards items=\{page\.items\} returnTo=\{\w+\} \/>\s*<\/FeedPosts>/.test(code(file)),
      ]).toEqual([file, true]);
    }
    expect(existsSync(resolve(APP_DIR, CONTINUED))).toBe(true);
    expect(existsSync(resolve(APP_DIR, DATA))).toBe(true);
  });

  it("is read once the page is idle, added near its end, and asked for once", () => {
    const list = code(LIST);
    expect(list).toMatch(/return whenIdle\(\(\) => \{\s*void loadCards\(\);\s*void readPage\(cursor\)/);
    expect(list).toContain('useAhead(end, cursor !== null && status === "idle", add);');
    // Two asks for one page add it once, and a page that failed is asked for
    // again rather than remembered.
    expect(list).toContain("if (was.cursor !== cursor) return was;");
    expect(list).toContain("asked.catch(() => read.delete(cursor));");
    // Said to a reader who cannot see it arrive, and a failure is said to all.
    expect(list).toContain('<span role="status"');
    expect(list).toContain("FEED_MORE_FAILED");
  });

  it("a cursor the feed did not issue is the site's not-found", () => {
    expect(code(CONTINUED)).toContain("if (page === null) notFound();");
    expect(code(DATA)).toContain("{ status: 404 }");
  });
});

describe("a card stays still under the reader", () => {
  it("wears its kind for a style to find, and nothing about it follows the scroll", () => {
    expect(FEED_CARD_ATTRIBUTE).toBe("data-feed-card");
    expect(code(CARDS)).toContain('{...{ [FEED_CARD_ATTRIBUTE]: item.type === "post" ? item.post.kind : "help" }}');
    const css = readFileSync(resolve(APP_DIR, "../styles/globals.css"), "utf-8");
    expect(css + code(VIEW) + code(CARDS) + code("feed/feed-copy.ts")).not.toMatch(/animation-timeline|dangerouslySetInnerHTML/);
  });
});
