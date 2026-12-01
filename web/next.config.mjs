import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * The app's own top-level routes (`docs`, `people`, `topics`, …), read from
 * the folder so a new one is never mistaken for a product. A product's
 * address is any other single segment; the redirect below must not reach
 * `/people/about` or `/topics/about`.
 */
const TOP_LEVEL_ROUTES = readdirSync(path.join(__dirname, "src/app"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^[\w-]+$/.test(entry.name))
  .map((entry) => entry.name);

/**
 * One segment that is not one of the app's own top-level routes, nor a
 * person's `/@handle`. Loose on purpose: the slug's grammar is checked in the
 * route, and an address that is no product 404s there after the redirect.
 */
const PRODUCT_SLUG_PATTERN = `(?!(?:${TOP_LEVEL_ROUTES.join("|")})/)[^/@_.][^/]*`;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // `@openproduct/contracts` is a workspace-source package (its exports point
  // at `./src/index.ts`); run it through SWC so the standalone build never
  // depends on a compiled artifact.
  transpilePackages: ["@openproduct/contracts"],
  // openproduct-studio OSD5 — a tab you just left is still yours.
  //
  // Next 15 keeps a DYNAMIC page's render in the client router cache for 0s,
  // so going back to a studio tab visited a moment ago re-ran every read
  // behind it. Thirty seconds: long enough that flicking between a listing's
  // tabs is instant, short enough that a second browser tab's edit shows up
  // within a breath. Every mutation already ends in a 303 or in
  // `router.refresh()`, and a refresh empties this cache — so a save is never
  // hidden behind it.
  experimental: {
    staleTimes: { dynamic: 30 },
  },
  // This hook is why `dev` and `build` pass `--webpack`: Next 16 builds with
  // Turbopack by default and refuses a `webpack` config it would ignore.
  webpack(config) {
    config.resolve = config.resolve || {};
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias || {}),
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
  // openproduct-commons XP1 — the contributor short link.
  //
  // The design's shareable form is `openproduct.live/@ada`, and that is the
  // canonical URL. It cannot be a route directory: in the App Router a folder
  // whose name starts with `@` is a parallel-route slot, not a path segment.
  // So the pretty form is rewritten onto `/people/{handle}`, which is a normal
  // dynamic segment — one line here instead of a middleware this app
  // deliberately does not have (OX2 deleted the last one).
  //
  // A rewrite, not a redirect: the address bar keeps the link the person
  // handed out.
  // MC1 (openproduct-mcp) — THE CONSENT SCREEN AND CONNECTED AGENTS ARE NEVER
  // FRAMED. Allow and Make token are the buttons on this site that hand
  // somebody else authority, so another
  // page must not be able to draw it under a decoy and catch the click.
  async headers() {
    return [
      {
        source: "/me/connect",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
      {
        source: "/me/settings/agents",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
    ];
  },
  async rewrites() {
    // CG0 — the handle namespace claims `/@:handle` AT THE ROUTER, before any
    // slug matching can see it. That is what lets `openproduct.live/@ada` and
    // `openproduct.live/kettleworks` coexist without a shared uniqueness
    // table (OPC-B): the two namespaces are separated by a character rather
    // than by a lookup, so a new product slug can never take a person's page
    // and a new handle can never take a product's.
    //
    // `:handle` is matched loosely here on purpose. The route validates the
    // grammar itself (`parseHandle`) and 404s what it does not like — putting
    // the grammar in a rewrite pattern would put it in a second place, and
    // the two would drift the first time the grammar changed.
    return [
      { source: "/@:handle", destination: "/people/:handle" },
      // MP0 — a maker page's tabs live one segment deeper, and the rewrite
      // follows. `:tab` is matched loosely here for the same reason `:handle`
      // is: the route owns the vocabulary and 404s what it does not like, and
      // a second copy of that list in a rewrite pattern is a second place for
      // it to go stale.
      { source: "/@:handle/:tab", destination: "/people/:handle/:tab" },
    ];
  },
  // SB0 — `/create` moved to `/submit`, and this is the SECOND attempt at it.
  //
  // The first shipped a route module whose body was one `permanentRedirect`.
  // It passed every test and every lane, and then production answered:
  //
  //   HTTP/2 200
  //   cache-control: s-maxage=31536000
  //   (empty body)
  //
  // Not a 308. Next PRERENDERED the redirect — the build listed `/create` as
  // static — so what deploys is an RSC payload that the CLIENT router follows.
  // A browser still lands on `/submit`; a CRAWLER sees a 200 with an empty
  // document, cached for a year. That is worse than the 308 the milestone
  // claimed AND worse than the page it replaced, and no test could have caught
  // it because every test ran against the source or a local server.
  //
  // A `redirects()` entry is issued at the EDGE, before the renderer is
  // reached, so the status is the real one. Found by checking the deploy with
  // `curl -I`, which is the only place the difference is visible.
  //
  // NOT A REWRITE, unlike `/@:handle` above: there the pretty form is the one
  // somebody was handed and the bar must keep it; here the design's address is
  // the one to be seen, so the bar should change.
  async redirects() {
    return [
      { source: "/create", destination: "/submit", permanent: true },
      // THE BOARD INDEX AT `/launches` was one more address for the list the
      // front page shows. The old address still ARRIVES — permanent, so a
      // crawler moves its weight rather than keeping two entries for one
      // list — and for the reason above it arrives from the edge, never from
      // a route module. A day's own board keeps `/launches/<day>`.
      //
      // `/products` USED TO BE HERE TOO, redirecting to `/`. It is a page
      // again since openproduct-redesign OPR1 (`app/products/page.tsx`): the
      // header's Products pill needs an address, and `/` becomes the feed.
      { source: "/launches", destination: "/", permanent: true },
      // openproduct-redesign OPR1 (design.md §5) — THE LIST'S ORDERS MOVED.
      // `/builds/newest` and `/builds/upvoted` were two of the list's orders,
      // each its own page; they are sorts of the Products page now, each
      // still its own page at `/products/by/<order>` — a PATH, so the
      // document is static and cacheable as the old one was. The builds
      // asking for people were the Roles order; they are the Help wanted
      // section, at an address of its own. Every order is named here, and
      // HERE ONLY: there is no route under `/builds/` any more, so a segment
      // that was never an order falls through to the site's own 404 page
      // rather than to a handler's plain-text one.
      { source: "/builds/newest", destination: "/products/by/newest", permanent: true },
      { source: "/builds/upvoted", destination: "/products/by/upvoted", permanent: true },
      { source: "/builds/roles", destination: "/help-wanted", permanent: true },
      // OB7 (openproduct-open-builds D5) — THE LEADERBOARD FOLDED INTO THE
      // UPVOTED ORDER. It ranked launches by the upvotes each day's board
      // had published; Upvoted is the builds by their counted upvotes, one
      // sentence at /docs/formulas. Both of its addresses (the week, and
      // each range) arrive at that sort in ONE hop — straight to where the
      // order lives now, never through the `/builds/upvoted` it used to
      // name, which would be a redirect to a redirect.
      { source: "/leaderboard", destination: "/products/by/upvoted", permanent: true },
      { source: "/leaderboard/:range", destination: "/products/by/upvoted", permanent: true },
      // OPR1 — THE SORT WAS A QUERY STRING FOR A FEW HOURS, and design.md was
      // written with that form, so links to `/products?sort=<order>` exist.
      // They arrive at the path. Matched HERE, at the edge, so the page
      // itself never reads a query string and stays one static document; the
      // order is captured by name and only the two published ones match, so
      // `?sort=anything-else` is simply `/products` (which ignores it).
      {
        source: "/products",
        has: [{ type: "query", key: "sort", value: "(?<order>newest|upvoted)" }],
        destination: "/products/by/:order",
        permanent: true,
      },
      // OPR1 — THE INBOX AND THE TWO LISTS UNDER `/me` MOVED. The inbox is
      // Activity, where the header's bell goes; the saved list and the
      // applications are sections of `/me` (board `Me`). Each source is the
      // exact path: `/me/notifications/read`, the form's POST target, is a
      // different path and is not redirected. The two sections are reached
      // through `/me`, which reads the session itself and sends a signed-out
      // visitor to sign in and back to the section they asked for.
      { source: "/me/notifications", destination: "/activity", permanent: true },
      { source: "/me/saved", destination: "/me?section=saved", permanent: true },
      { source: "/me/applications", destination: "/me?section=seats", permanent: true },
      // ABOUT IS THE PRODUCT'S OWN ADDRESS NOW. A product page opened on its
      // Updates tab, and About lived at `/{slug}/about`; the owner asked for
      // a visitor to meet what a product is first. Updates moved to
      // `/{slug}/updates` and links to the old About address still arrive.
      { source: `/:slug(${PRODUCT_SLUG_PATTERN})/about`, destination: "/:slug", permanent: true },
    ];
  },
  // `output: "standalone"` is required by the @opennextjs/cloudflare adapter,
  // which reads `.next/standalone/**` to bundle the server function.
  output: "standalone",
  // Cap the CDN stale window. Next's default emits `s-maxage=60,
  // stale-while-revalidate=31535940` (a YEAR) on ISR pages, which lets a
  // browser or edge cache serve a pre-deploy HTML shell long after its
  // hashed /_next/static assets were replaced — the assets 404 and the page
  // renders unstyled. Five minutes keeps the 60s freshness posture while a
  // stale shell dies shortly after any deploy.
  expireTime: 300,
  // Trace from the workspace root so the standalone build pulls in workspace
  // dependencies (e.g. @openproduct/contracts) instead of trying to resolve
  // them from the per-app node_modules. One level up: this repository's root.
  // (It was three levels up, apps/openproduct/web, inside the monorepo, and
  // OpenNext fails when the trace root is above the repository.)
  outputFileTracingRoot: path.join(__dirname, ".."),
  typescript: {
    ignoreBuildErrors: false,
  },
  // No `eslint` key: Next 16 removed it, and `next build` no longer lints.
  // Lint runs separately via `pnpm lint`.
  env: {
    NEXT_PUBLIC_DEPLOY_ENV: process.env.NEXT_PUBLIC_DEPLOY_ENV ?? "",
  },
};

export default nextConfig;
