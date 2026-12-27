// The blog's guides (SEO pass, 2026-12-20).
//
// PLAIN DATA, so the index, each article's page, the sitemap and `llms.txt`
// read one list and cannot disagree about which guides exist or when they
// were written. A paragraph is a string; `[words](address)` inside it is a
// link, an address starting `/` being one of this site's own.
// `**words**` inside it is bold, and holds no link.
//
// WHAT THESE GUIDES MAY SAY ABOUT OTHER SITES. Every fact about another site
// is something that site says about itself on the page listed under the
// guide's sources, read on the date in `checked`. When a source changes, the
// sentence changes with it or goes.
//
// WHAT THEY MAY SAY ABOUT OPENPRODUCT. Only what the code does: the words for
// seats, asks, stages, posts and launches are the contract's own
// (`asks.ts`, `product-posts.ts`, `launches.ts`, `board.ts`). No user counts,
// no testimonials, no numbers this site has not computed.

export type ArticleBlock =
  | { readonly kind: "h2"; readonly text: string }
  | { readonly kind: "p"; readonly text: string }
  | { readonly kind: "ul"; readonly items: readonly string[] }
  | { readonly kind: "ol"; readonly items: readonly string[] }
  /** Text to copy as it stands: `label` names it, and the page draws a Copy button. */
  | { readonly kind: "template"; readonly label: string; readonly text: string }
  | { readonly kind: "table"; readonly head: readonly string[]; readonly rows: readonly (readonly string[])[] };

export interface ArticleSource {
  readonly label: string;
  readonly href: string;
}

export interface Article {
  /** The address segment under `/blog`. */
  readonly slug: string;
  /** The page's `h1` and the result's headline. */
  readonly title: string;
  /** The `<title>`; the layout's template adds `· openproduct`, so this stays
   *  at 46 characters or fewer. */
  readonly metaTitle: string;
  /** The meta description, 158 characters or fewer. */
  readonly description: string;
  /** The search phrase the guide is written to answer. */
  readonly keyword: string;
  readonly keywords: readonly string[];
  readonly published: string;
  readonly updated: string;
  /** When the sources were last read against the text. */
  readonly checked: string;
  readonly body: readonly ArticleBlock[];
  readonly sources: readonly ArticleSource[];
}

export const BLOG_PATH = "/blog";
export const BLOG_TITLE = "Guides for building in public";
export const BLOG_DESCRIPTION =
  "Practical guides for people building products in public: finding contributors, sharing progress, and choosing where to launch.";

export function articlePath(slug: string): string {
  return `${BLOG_PATH}/${slug}`;
}

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

/** A paragraph's words with its link and bold syntax removed. */
export function plainText(text: string): string {
  return text.replace(LINK, "$1").replace(/\*\*([^*]+)\*\*/g, "$1");
}

/** One paragraph as text and links, in order. */
export function inlineParts(text: string): ({ text: string } | { text: string; href: string })[] {
  const parts: ({ text: string } | { text: string; href: string })[] = [];
  let at = 0;
  for (const match of text.matchAll(LINK)) {
    const index = match.index ?? 0;
    if (index > at) parts.push({ text: text.slice(at, index) });
    parts.push({ text: match[1]!, href: match[2]! });
    at = index + match[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/** Every word a reader reads in the body (headings, lists and tables
 *  included; sources excluded). */
export function wordCount(article: Article): number {
  const words = (text: string) => plainText(text).split(/\s+/).filter((word) => /[A-Za-z0-9]/.test(word)).length;
  let total = 0;
  for (const block of article.body) {
    if (block.kind === "h2" || block.kind === "p") total += words(block.text);
    else if (block.kind === "template") total += words(block.label) + words(block.text);
    else if (block.kind === "ul" || block.kind === "ol") total += block.items.reduce((sum, item) => sum + words(item), 0);
    else total += [...block.head, ...block.rows.flat()].reduce((sum, cell) => sum + words(cell), 0);
  }
  return total;
}

// ─── the guides ────────────────────────────────────────────────────────────

const REWRITE_CHALLENGE: Article = {
  slug: "rewrite-challenge",
  title: "The rewrite revolution: an open challenge to rebuild the software we depend on",
  metaTitle: "The rewrite revolution: take the challenge",
  description:
    "An open challenge: take open source software people already use, rebuild it on a leaner architecture, and do it in public. Why now, what we look for, and how.",
  keyword: "rewrite open source software",
  keywords: ["rewrite open source software", "self-hosted software", "open source challenge", "software rewrite", "build in public"],
  published: "2026-12-22",
  updated: "2026-12-22",
  checked: "2026-12-22",
  body: [
    {
      kind: "p",
      text: "For decades, software has been expensive to build and even more expensive to replace. Teams made compromises to save development time, servers ran around the clock because that was how servers worked, and products grew more complex every year because starting again was never worth it.",
    },
    {
      kind: "p",
      text: "That is changing. AI-assisted development has cut the cost of writing code, and there are now platforms where an application can run without a server that is always on. Architectures that were out of reach for a small team no longer are.",
    },
    {
      kind: "p",
      text: "We think that opens up something worth trying: **rebuilding established software on better foundations, without losing the features and reliability people already depend on.** We are calling it the rewrite revolution, and today we are opening a challenge to the open source community to take part.",
    },
    { kind: "h2", text: "Why rebuild software that already exists?" },
    {
      kind: "p",
      text: "Open source has produced remarkable software. Products started by small teams and independent developers now run businesses, infrastructure and communities. Many have had years of work, and their users rely on them.",
    },
    {
      kind: "p",
      text: "The architecture underneath often reflects the time they were made. A typical self-hosted application needs a server, an application process that never stops, a database, a cache and background workers. When nobody is using it, all of that is still running, still costing money, and still needs patching. It made sense when the alternatives were limited. Today there are more:",
    },
    {
      kind: "ul",
      items: [
        "**Pay for what you use.** Cloudflare Workers, for example, [bills for requests and CPU time](https://developers.cloudflare.com/workers/platform/pricing/) and makes no charge for duration.",
        "**One installation, many teams.** A single application can serve many organisations and keep their data apart, where each would otherwise run its own copy.",
        "**Leaner languages and runtimes.** The same job can often be done with less memory and fewer moving parts.",
        "**AI-assisted engineering.** Coding agents can read a large codebase, write code and tests, and help check the result, which makes work of this size possible for a small team.",
      ],
    },
    {
      kind: "p",
      text: "The opportunity is not to translate an application from one language to another. It is to question the assumptions behind its architecture.",
    },
    { kind: "h2", text: "The economics have changed" },
    {
      kind: "p",
      text: "The usual advice was never to rewrite a working product, and it was sound. Rewrites took years, often failed to match the original, and the original kept moving in the meantime.",
    },
    {
      kind: "p",
      text: "Cloudflare's [vinext project](https://blog.cloudflare.com/vinext) shows how much the first part has shifted. One engineer directing AI rebuilt the Next.js API on top of Vite in under a week, for roughly $1,100 in tokens, and reported covering 94% of the Next.js 16 API surface. Its author calls it experimental. It does not prove that any large product can be rewritten in a week, and matching an API is not the same as being ready for production. It does show how fast the cost of writing software is falling.",
    },
    {
      kind: "p",
      text: "**Writing the code is getting cheaper. Matching the behaviour, reliability and accumulated knowledge of an established product is still the hard part.** That is why open source is such a good place to start. The code can be read, the tests can be studied, and the original can run next to yours as the reference.",
    },
    { kind: "h2", text: "It is already happening" },
    {
      kind: "ul",
      items: [
        "**Vaultwarden, a lighter server for Bitwarden apps.** [Vaultwarden](https://github.com/dani-garcia/vaultwarden) is written in Rust and works with the official Bitwarden clients. Its README says it suits people hosting it themselves, where the official service might be too heavy to run.",
        "**Pingora, a new foundation for a global network.** [Pingora](https://blog.cloudflare.com/how-we-built-pingora-the-proxy-that-connects-cloudflare-to-the-internet/) is the Rust proxy Cloudflare built after outgrowing NGINX. It reported about 70% less CPU and 67% less memory than its old service.",
        "**Freeploy, our own example.** [Freeploy](/freeploy) is a TypeScript port of Coolify, the popular self-hosted deployment platform. It set out to keep Coolify's features, including its catalogue of one-click services, on a different architecture. The control panel [runs on Cloudflare Workers with its data in Supabase Postgres](https://github.com/pullely/freeploy) and serves many teams from one installation. Apps and databases still run on servers their owners control. Freeploy is independent and not affiliated with Coolify.",
      ],
    },
    { kind: "h2", text: "The challenge: rebuild what matters, rethink how it works" },
    {
      kind: "p",
      text: "Choose an established open source product. Understand what makes people value it. Then rebuild it on an architecture that makes it cheaper to run, easier to scale or simpler to look after, while keeping what made people choose it. A successful rewrite should show a real improvement in at least one of these:",
    },
    {
      kind: "ul",
      items: [
        "**Infrastructure efficiency.** It uses fewer resources, has less running all the time, or costs measurably less.",
        "**Operational simplicity.** There are fewer parts to deploy, monitor, patch and back up.",
        "**Scalability.** It can take on more users or organisations without its infrastructure growing at the same rate.",
        "**Modern architecture.** It makes good use of serverless, edge or distributed designs that were not practical when the original was written.",
        "**Developer experience.** It is easier to deploy, extend and contribute to.",
      ],
    },
    {
      kind: "p",
      text: "You can use any language, cloud provider or stack. The architecture should serve the product, not the other way around. This is an open challenge rather than a contest: we have not set a deadline, a prize or a panel of judges, and you join by opening a build.",
    },
    { kind: "h2", text: "Engineering standards matter" },
    {
      kind: "p",
      text: "We want this to produce software people can trust. A rewrite is not ready because the code compiles or the screens look alike. We encourage every project to work towards these:",
    },
    {
      kind: "ul",
      items: [
        "**Compatibility.** Pick one version of the original and test against it. [Freeploy's README](https://github.com/pullely/freeploy) describes comparing each screen with a running Coolify, building API tests from Coolify's own API description, and checking the commands it sends to servers byte for byte. Write down any differences.",
        "**Data portability.** Give people a way to bring their data over, and a way to take it out again.",
        "**Honest benchmarks.** Measure both versions under the same conditions and publish how you did it. Include the results where yours is worse.",
        "**Security.** Treat sign-in, permissions, secrets and the separation between teams as core work. Give people a private way to report a vulnerability.",
        "**Openness.** Keep the repository public, write down the big decisions, and say what is finished, what is missing and what is not supported.",
      ],
    },
    {
      kind: "p",
      text: "If coding agents write much of your code, keep these standards as files that the agents and your pipeline can both read. That is the idea behind a software factory: a known starting point, written rules, and automatic checks before anything ships. Orunbase explains it in [why every team needs a software factory](https://orunbase.com/blog/rewrite-revolution/).",
    },
    { kind: "h2", text: "How to take part" },
    { kind: "p", text: "[openproduct](/) is the public home for the challenge." },
    {
      kind: "ol",
      items: [
        "**Choose a project.** Look for software with real users and a clear way to make it better. Read its licence before you begin.",
        "**Open a build.** [Give it a name and a pitch](/submit): what you are rebuilding, the direction you are taking and what should improve. The form continues on Orunbase, where you sign in and set up the public workspace your listing comes from.",
        "**Link a public repository.** A listing needs one that anyone can read.",
        "**Post the idea.** An [idea post](/docs/posting) says what the problem is, who has it and why now. Link to the longer proposal in your repository.",
        "**Build in the open.** Add milestones, and post features and versions as they ship. Keep your decisions and benchmarks in the repository, where people can check them.",
        "**Find collaborators.** Open a seat for someone to join the crew, or an ask for a one-off job. Both appear on [Help wanted](/help-wanted).",
        "**Launch.** When people can use it, choose a day and your build goes on that day's launch board.",
      ],
    },
    { kind: "p", text: "Along the way, your build moves through four stages:" },
    {
      kind: "ul",
      items: [
        "**Idea:** a problem worth building for.",
        "**Building:** there is code and a first milestone.",
        "**On stage:** people can try it.",
        "**In production:** real people use it.",
      ],
    },
    {
      kind: "p",
      text: "You do not need to have everything worked out before you start. The point is to make the whole process visible, including the difficult parts.",
    },
    { kind: "h2", text: "Choose the right project" },
    { kind: "p", text: "Not every application is a good candidate. The promising ones tend to have:" },
    {
      kind: "ul",
      items: [
        "Features that people already value.",
        "More infrastructure or upkeep than the job seems to need.",
        "Readable code, a documented API or a test suite to check against.",
        "A scope you can split into milestones that are useful on their own.",
      ],
    },
    {
      kind: "p",
      text: "Start with software you know well, because you will notice when something is missing. And have a reason beyond preferring another language. If a patch to the original would bring the same gain, send the patch.",
    },
    { kind: "h2", text: "Respect the work that came before" },
    {
      kind: "p",
      text: "Every successful open source product stands on years of engineering, feedback and community work. A rewrite builds on that, so treat the people behind it well.",
    },
    {
      kind: "ul",
      items: [
        "**Follow the licence.** They differ. [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) asks you to pass on the licence, mark changed files and keep the notices. [AGPL-3.0](https://choosealicense.com/licenses/agpl-3.0/) also asks you to keep the same licence and offer your source to people who use it over a network. With no licence at all, [GitHub's documentation](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) says nobody may create derivative works.",
        "**Use your own name and look,** unless you have permission. Vaultwarden was once called Bitwarden_RS, and was renamed to avoid confusion and trademark issues.",
        "**Give credit.** Name the original and its maintainers where people will see it, and say plainly that yours is independent.",
        "**Give back.** Talk to the original community, report the bugs you find, and share improvements.",
      ],
    },
    { kind: "p", text: "This is general guidance, not legal advice. Ask a qualified person if you plan to sell or distribute what you build commercially." },
    { kind: "h2", text: "The rewrite revolution starts with you" },
    {
      kind: "p",
      text: "For a long time, the cost of building software made old compromises permanent. That is starting to change. The opportunity is not to replace open source. It is to build on what the community has already made, and find out what becomes possible now.",
    },
    {
      kind: "p",
      text: "**We want to see what you can rebuild.** Choose a project, gather a crew, open a repository and [start a build](/submit).",
    },
    {
      kind: "p",
      text: "openproduct is built on [Orunbase](https://orunbase.com/), the foundation for your software factory.",
    },
  ],
  sources: [
    { label: "Cloudflare Docs: Workers pricing", href: "https://developers.cloudflare.com/workers/platform/pricing/" },
    { label: "Cloudflare: rebuilding Next.js on Vite (vinext)", href: "https://blog.cloudflare.com/vinext" },
    { label: "Vaultwarden: README", href: "https://github.com/dani-garcia/vaultwarden" },
    { label: "Cloudflare: how we built Pingora", href: "https://blog.cloudflare.com/how-we-built-pingora-the-proxy-that-connects-cloudflare-to-the-internet/" },
    { label: "Freeploy: README", href: "https://github.com/pullely/freeploy" },
    { label: "Orunbase: why every team needs a software factory", href: "https://orunbase.com/blog/rewrite-revolution/" },
    { label: "Orunbase", href: "https://orunbase.com/" },
    { label: "Apache License 2.0", href: "https://www.apache.org/licenses/LICENSE-2.0" },
    { label: "Choose a License: AGPL-3.0", href: "https://choosealicense.com/licenses/agpl-3.0/" },
    { label: "GitHub Docs: licensing a repository", href: "https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository" },
  ],
};

const FIND_CONTRIBUTORS: Article = {
  slug: "how-to-find-contributors-for-open-source-projects",
  title: "How to find contributors for your open source project, with templates",
  metaTitle: "Find open source contributors, with templates",
  description:
    "How to find contributors for an open source project, with templates to copy: a good first issue, a one-off ask and an ongoing role, and where to post them.",
  keyword: "how to find contributors for open source project",
  keywords: ["find contributors", "open source contributors", "good first issue", "side project help", "build in public"],
  published: "2026-12-20",
  updated: "2026-12-27",
  checked: "2026-12-20",
  body: [
    {
      kind: "p",
      text: "Most small projects do not fail to attract contributors because nobody is interested. They fail because a person who is interested lands on the repository, cannot tell what the project is for or what it needs, and leaves. Finding contributors is mostly about removing that moment of confusion, and then putting a clear request in front of the people most likely to answer it.",
    },
    {
      kind: "p",
      text: "This guide walks through the steps in the order they pay off: make the project easy to understand, make the first task easy to find, ask for more than code, post the request where builders already look, and keep the people who show up. Three of the steps come with a template to copy: a good first issue, a one-off ask and an ongoing role.",
    },
    { kind: "h2", text: "1. Make the project understandable in a minute" },
    {
      kind: "p",
      text: "A newcomer decides quickly. Before they read a line of code they want to know what the project does, who it is for, what state it is in, and how to run it. The README is where those answers go. [Open Source Guides](https://opensource.guide/building-community/) puts it simply: a friendly README and clear code examples make it easier for anyone who lands on your project to get started.",
    },
    { kind: "p", text: "A README that works for contributors usually answers five questions near the top:" },
    {
      kind: "ul",
      items: [
        "What it is, in one sentence a stranger understands.",
        "What state it is in: an idea, a working prototype, or something people use every day.",
        "How to run it locally, in as few commands as possible.",
        "What you want to happen next, even if the roadmap is three bullet points.",
        "How to get in touch: an issue, a discussion board, or a chat channel.",
      ],
    },
    {
      kind: "p",
      text: "Being honest about the stage matters more than it seems. A person looking for a polished codebase and a person who enjoys shaping an early idea are different people. Saying which one you are lets the right one stay.",
    },
    { kind: "h2", text: "2. Write down how to contribute" },
    {
      kind: "p",
      text: "A CONTRIBUTING file answers the questions you would otherwise answer one by one: how to set up the project, how to pick something to work on, how you like changes proposed, and how review works. On GitHub it does more than sit in the repository. According to [GitHub's documentation](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/setting-guidelines-for-repository-contributors), when someone opens an issue or a pull request in a repository that has one, they see a link to it, and the link also appears on the repository's contribute page. The file can live in the repository's root, in `docs`, or in `.github`.",
    },
    {
      kind: "p",
      text: "Keep it short. A first contributor needs the setup steps, the branch and commit conventions you actually enforce, how to run the tests, and what happens after they open a pull request. Everything else can come later.",
    },
    { kind: "h2", text: "3. Label small, real tasks" },
    {
      kind: "p",
      text: "The hardest part of a first contribution is choosing what to do. Labels remove that choice. GitHub ships two default labels for exactly this: “good first issue”, which [its documentation](https://docs.github.com/en/issues/using-labels-and-milestones-to-track-work/managing-labels) describes as a good issue for first-time contributors, and “help wanted”, which indicates that a maintainer wants help on an issue or pull request. Issues labelled “good first issue” are also used to populate the repository's contribute page.",
    },
    { kind: "p", text: "A label only helps if the issue behind it is genuinely approachable. A good first issue usually has:" },
    {
      kind: "ul",
      items: [
        "Enough context that someone new can understand why it matters.",
        "A pointer to where in the code the change probably goes.",
        "A clear finish line: what should be true when it is done.",
        "A size you would expect to take an afternoon, not a week.",
      ],
    },
    {
      kind: "p",
      text: "It is tempting to fix small things yourself because it is faster. Open Source Guides suggests resisting that for easy, non-critical bugs and inviting a contributor to make the fix instead. A queue of small, well-described issues is the most reliable way to turn a visitor into a contributor.",
    },
    { kind: "p", text: "Copy this into a new issue, replace the square brackets, and add the “good first issue” label:" },
    {
      kind: "template",
      label: "Good first issue template",
      text: `Title: [Verb] [one small thing], for example "Show an error when the import file is empty"

**Why it matters**
[Who runs into this, and what happens to them today, in one or two sentences.]

**Where to look**
[path/to/file], around [function or component name].

**Done when**
- [ ] [What a user sees or can do that they can't now]
- [ ] [The test to add or update, or "no test needed"]

**Size:** about [an afternoon]. You need to know [language or tool], and nothing about the rest of the project.

New here? Comment to say you're taking it, and ask anything in this issue. [Your name] will answer within [two days].`,
    },
    { kind: "h2", text: "4. Ask for more than code" },
    {
      kind: "p",
      text: "Many people who would happily help are not going to write code for your project, and many projects need other things more: someone to try the product and say where they got stuck, a designer's eye on a confusing screen, copy read by someone who has never seen it, documentation, translation, or a person to triage issues. Open Source Guides recommends accepting many kinds of contribution and letting people help how they want to help.",
    },
    {
      kind: "p",
      text: "Name these needs as clearly as you name code tasks. Credit them as visibly, too. The [All Contributors](https://allcontributors.org/en/) specification exists for this: it describes itself as a way to recognize all contributors, including those that don't push code, and it has a bot that adds people from a comment on GitHub.",
    },
    { kind: "h2", text: "5. Separate one-off asks from ongoing roles" },
    {
      kind: "p",
      text: "“Looking for contributors” is a vague request, and vague requests get few answers. Two kinds of request work much better, and they are worth keeping apart.",
    },
    {
      kind: "ul",
      items: [
        "A one-off ask: a single, bounded piece of help. “Try the sign-up flow and tell me where you hesitated. It takes about twenty minutes.” The helper does it and is done.",
        "An ongoing role: a seat on the team. “Someone to own the documentation site, a couple of hours a week.” The person joins and stays.",
      ],
    },
    {
      kind: "p",
      text: "For both, say what is needed, roughly how long it takes, and what the helper gets back, whether that is credit, a line on their profile, early access, or payment. People decide faster when they can see the whole trade.",
    },
    { kind: "p", text: "For a one-off ask, copy this:" },
    {
      kind: "template",
      label: "One-off ask template",
      text: `[Try our sign-up flow and tell us where you got stuck]

[Project] is [what it is, in one sentence a stranger understands]. We need [one person / five people] to [the one task].

Time: about [20 minutes]
What to do: [go to this link, do this, note each step that made you stop]
What we get: [your notes, in any form]
What you get: [credit in the release notes / early access / $X]

Two questions to answer when you're done:
1. What did you try?
2. Where did you get stuck?`,
    },
    { kind: "p", text: "For an ongoing role, copy this:" },
    {
      kind: "template",
      label: "Ongoing role template",
      text: `[Project] is looking for [someone to own the documentation site]

[Project] is [one sentence]. It is [an idea / a working prototype / used by N people], and [N] of us work on it.

You would: [the two or three things this person decides and does]
Time: about [two hours a week], for [three months, then we both decide]
You'd suit this if: [one skill they need, and one they don't]
What you get: [credit as a maintainer / commit access / payment of $X / no payment, and we say so]
First step: [one small task to do together before either side commits]

To talk about it, [comment here / email name@example.com].`,
    },
    { kind: "h2", text: "6. Post the request where builders already look" },
    {
      kind: "p",
      text: "A well-written request still needs readers. Start with the people already near the project: anyone who has starred it, filed an issue, or used it. A short note in your changelog or release notes saying what help you need reaches exactly them.",
    },
    {
      kind: "p",
      text: "Beyond that, post where people go looking for something to work on. Developer communities work well when you share something people can try, not just an announcement. If your project has a working version, a [Show HN](https://news.ycombinator.com/showhn.html) post is one option; its guidelines say it is for something you've made that other people can play with.",
    },
    {
      kind: "p",
      text: "[openproduct](/) is built for this step. A listing for a product built in public can open seats, which are ongoing roles on the product's crew, and asks, which are one-off pieces of help, each tagged as product, build, test, grow or advise work. An ask says what is needed, how long it takes and what the helper gets. Every open seat and every open ask across the directory is collected on one [Help wanted](/help-wanted) page, so a person looking for somewhere to help can browse them all at once. Replies to an ask are private to the product's crew, and a helper's name is shown as credit only when the crew accepts the reply and the helper agrees.",
    },
    {
      kind: "p",
      text: "The templates above fit its forms. On your product's page, the crew sees **Add an ask** for the one-off ask and **Add a seat** for the ongoing role. If your project isn't listed yet, [open a build](/submit) to add it first.",
    },
    { kind: "h2", text: "7. Answer quickly and say thank you" },
    {
      kind: "p",
      text: "The first response is where most new contributors are won or lost. Open Source Guides is blunt about it: “If you don't respond to their issue for a month, chances are, they've already forgotten about your project.” You do not need to review everything at once. Acknowledging a pull request or a question early, and saying when you expect to look properly, keeps the person engaged.",
    },
    {
      kind: "p",
      text: "Thank people publicly and specifically. A line in the release notes that names who fixed what costs nothing and tells every future visitor that contributions here are seen.",
    },
    { kind: "h2", text: "8. Keep the work visible" },
    {
      kind: "p",
      text: "People join projects that are moving. A repository whose last commit was eight months ago reads as abandoned, even if you are working on it privately. Regular, public progress, such as a shipped feature, a numbered release, or a short demo, shows that the project is alive and that a contribution will land somewhere. If you want a routine for that, our guide on [building in public](/blog/building-in-public-guide) covers what to share and how often.",
    },
    { kind: "h2", text: "A short checklist" },
    {
      kind: "ol",
      items: [
        "Rewrite the top of the README: what it is, its stage, how to run it, what is next.",
        "Add a CONTRIBUTING file with setup, conventions and review steps.",
        "Write three to five small issues with the template and label them “good first issue”.",
        "Write one non-code ask with a time estimate and what the helper gets.",
        "Post the asks where your users and other builders will see them.",
        "Reply to every new issue and pull request within a few days, even if only to say thanks.",
      ],
    },
  ],
  sources: [
    { label: "Open Source Guides — Building welcoming communities", href: "https://opensource.guide/building-community/" },
    { label: "GitHub Docs — Setting guidelines for repository contributors", href: "https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/setting-guidelines-for-repository-contributors" },
    { label: "GitHub Docs — Managing labels", href: "https://docs.github.com/en/issues/using-labels-and-milestones-to-track-work/managing-labels" },
    { label: "All Contributors", href: "https://allcontributors.org/en/" },
    { label: "Hacker News — Show HN guidelines", href: "https://news.ycombinator.com/showhn.html" },
  ],
};

const BUILD_IN_PUBLIC: Article = {
  slug: "building-in-public-guide",
  title: "Building in public: what to share, how often, and what to keep private",
  metaTitle: "Building in public: what to share and how",
  description:
    "A practical guide to building in public: what to share, a weekly update template, what to keep private, and where to post progress so the right people see it.",
  keyword: "how to build in public",
  keywords: ["build in public", "building in public", "build in public ideas", "changelog", "indie hackers"],
  published: "2026-12-20",
  updated: "2026-12-20",
  checked: "2026-12-20",
  body: [
    {
      kind: "p",
      text: "Building in public means sharing the work while it happens: what you shipped, what you decided, what went wrong, and what you need. Instead of a single announcement when the product is finished, people can follow along from the first idea.",
    },
    {
      kind: "p",
      text: "Done well, it gets you feedback before you have spent months on the wrong thing, keeps you accountable to a rhythm, and gives early users and potential collaborators a reason to trust you. Done badly, it turns into a stream of self-promotion that nobody reads. The difference is mostly in what you share and how you share it.",
    },
    { kind: "h2", text: "What to share" },
    {
      kind: "p",
      text: "You do not have to share everything. It helps to think of a menu of update types and pick the ones that fit the week.",
    },
    {
      kind: "ul",
      items: [
        "Something you shipped. A new feature people can use today, with one sentence on what it does and who it is for. A screenshot or a link to try it beats a paragraph of description.",
        "A release. A numbered version with its changes listed. Even a tiny project benefits from release notes, because they show momentum at a glance.",
        "A demo. A short recording of the real product doing the real thing. Demos are honest in a way that mock-ups are not, and they answer “does it work?” before anyone asks.",
        "An idea or a problem. The problem you think is worth solving, before any code. This is where early feedback is cheapest.",
        "A decision and its trade-off. Why you chose one database, pricing model or feature over another. People learn from reasoning, and it invites useful disagreement.",
        "A request for help. A specific task, how long it takes, and what the helper gets. Building in public is one of the best ways to find collaborators, but only if you actually ask.",
      ],
    },
    {
      kind: "p",
      text: "Numbers are optional. Some teams share revenue, sign-ups or costs, and some go much further: [Buffer](https://buffer.com/salaries) says it has shared its formula-based approach to compensation, including the complete list of its salaries, since 2013. You do not need to go that far to build in public. Share the numbers you are comfortable with and can keep sharing consistently, because a figure that quietly disappears from your updates says more than the figure did.",
    },
    { kind: "h2", text: "What to keep private" },
    {
      kind: "p",
      text: "Openness about your own work does not extend to other people's information. A few things should stay out of public updates:",
    },
    {
      kind: "ul",
      items: [
        "Anything about customers or users that they have not agreed to share, including screenshots with their data in them.",
        "Security problems that are not fixed yet. Describe them after the fix ships.",
        "Credentials, keys and internal addresses. Check screenshots and recordings before posting; terminals and browser tabs leak more than you expect.",
        "Private conversations with collaborators, investors or partners, unless everyone involved is happy for them to be public.",
        "Metrics framed to look better than they are. Selective numbers erode the trust that building in public is meant to create.",
      ],
    },
    { kind: "h2", text: "How often to post" },
    {
      kind: "p",
      text: "A steady rhythm matters more than volume. A short weekly update that never misses beats daily posts that stop after a month. Weekly is a good default for most side projects: enough time passes for something to have changed, and it is easy to keep up alongside a job.",
    },
    { kind: "p", text: "If you are not sure what to write, this template covers most weeks in five or six lines:" },
    {
      kind: "ol",
      items: [
        "What shipped this week, with a link or a screenshot.",
        "What you learned, including anything that did not work.",
        "One decision you made and why.",
        "What you are working on next.",
        "What you need help with, if anything, and how someone can help.",
      ],
    },
    {
      kind: "p",
      text: "If nothing shipped, say so and say why. A week spent untangling a hard problem is still progress, and writing it down often helps you see the way out.",
    },
    { kind: "h2", text: "Make your changes easy to follow" },
    {
      kind: "p",
      text: "Two conventions make public progress much easier to read. The first is a changelog. [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) defines one as a file which contains a curated, chronologically ordered list of notable changes for each version of a project, and its guiding principles include that changelogs are for humans, not machines, and that the latest version comes first. It suggests grouping changes as Added, Changed, Deprecated, Removed, Fixed and Security.",
    },
    {
      kind: "p",
      text: "The second is a version number that means something. Under [Semantic Versioning](https://semver.org/), a version is MAJOR.MINOR.PATCH: you increment the major version for incompatible API changes, the minor version for functionality added in a backward compatible manner, and the patch version for backward compatible bug fixes. Followers can then tell at a glance whether an update is a fix or something new.",
    },
    { kind: "h2", text: "Where to post" },
    {
      kind: "p",
      text: "Post where the people you want to reach already are, and keep one place that holds the full history.",
    },
    {
      kind: "ul",
      items: [
        "Your repository. Release notes and the README are where a technical visitor looks first, and they stay attached to the code.",
        "Your own site or newsletter. It is the one channel you fully control, and it is where a long update can live.",
        "Communities of other builders. [Indie Hackers](https://www.indiehackers.com/) has a Build Board, which it describes as a daily leaderboard of build-in-public posts.",
        "A directory of open builds. On [openproduct](/), a product built in public has a listing with its stage (Idea, Building, On stage or In production) and a feed of posts. A post is one of five kinds: a feature (something new that people can use today), a version (a numbered release with its changes listed), a demo (a recorded run of the real product), an idea (a problem worth building for, before any code), or a seat (an open seat on the crew). Posts from every listing appear together in the [feed](/), and a [weekly digest](/digest) collects what launched each week.",
      ],
    },
    {
      kind: "p",
      text: "Cross-posting is fine, but adapt the update to each place. A developer community wants the technical detail; a newsletter wants the story; a directory wants the facts.",
    },
    { kind: "h2", text: "Common mistakes" },
    {
      kind: "ul",
      items: [
        "Only posting wins. Readers can tell, and the updates that get the most useful replies are usually about problems.",
        "Never asking for anything. If you want feedback, users or collaborators, end the update with a specific question or request.",
        "Spending more time on updates than on the product. If writing the weekly post takes longer than an hour, make it shorter.",
        "Comparing your week one with someone else's year three. Most public builders share their best moments; your progress is measured against your own last update.",
        "Stopping without saying so. If you pause the project, one line saying so is kinder to the people following it than silence.",
      ],
    },
    { kind: "h2", text: "Start this week" },
    {
      kind: "ol",
      items: [
        "Write one sentence on what you are building and who it is for.",
        "Choose where the full history will live: your repository, your site, or a listing.",
        "Post your first update using the template above, even if the only news is the idea.",
        "Put a recurring time in your calendar for the next update.",
        "End each update with one specific thing you need. When you are ready to ask for people, our guide on [finding contributors](/blog/how-to-find-contributors-for-open-source-projects) covers how to write the request.",
      ],
    },
  ],
  sources: [
    { label: "Buffer — Transparent salaries", href: "https://buffer.com/salaries" },
    { label: "Keep a Changelog 1.1.0", href: "https://keepachangelog.com/en/1.1.0/" },
    { label: "Semantic Versioning", href: "https://semver.org/" },
    { label: "Indie Hackers", href: "https://www.indiehackers.com/" },
  ],
};

const WHERE_TO_LAUNCH: Article = {
  slug: "where-to-launch-a-side-project",
  title: "Where to launch a side project: Product Hunt, Show HN, BetaList and more",
  metaTitle: "Where to launch a side project",
  description:
    "Where to launch a side project, compared from each site's own rules: Product Hunt, Show HN, BetaList, Indie Hackers, DEV and openproduct, plus a launch plan.",
  keyword: "where to launch a side project",
  keywords: ["where to launch a side project", "product hunt alternatives", "show hn", "launch sites", "startup directories"],
  published: "2026-12-20",
  updated: "2026-12-20",
  checked: "2026-12-20",
  body: [
    {
      kind: "p",
      text: "There are lists online with hundreds of places to launch a product. Most makers do not need hundreds. They need the handful that fit what they built and what they want from the launch, and a plan for the days around it.",
    },
    {
      kind: "p",
      text: "This guide compares the best-known options using what each site says about itself, then suggests a simple launch sequence. Rules change, so check each site's own guidelines before you post; the pages we read are listed at the end.",
    },
    { kind: "h2", text: "First, decide what the launch is for" },
    {
      kind: "p",
      text: "“Launching” can mean several different goals, and each points to different places:",
    },
    {
      kind: "ul",
      items: [
        "Feedback: you want people to try it and tell you what is confusing or missing.",
        "First users: you want sign-ups or installs from people who have the problem you solve.",
        "Collaborators: you want people to help build it, in code or otherwise.",
        "A public record: you want a page that explains the product and keeps working long after launch day.",
      ],
    },
    {
      kind: "p",
      text: "Pick one main goal. It decides where you post, what you write, and what you count as success.",
    },
    { kind: "h2", text: "Product Hunt" },
    {
      kind: "p",
      text: "[Product Hunt](https://help.producthunt.com/en/articles/17734306-1-how-product-hunt-works) runs daily launches of new tech products. According to its help centre, every launch goes live at 12:01 AM Pacific Time on the day you schedule, and the team reviews every launch and hand-picks which ones to feature on the homepage leaderboard. Featuring is described as an editorial decision, so meeting the guidelines does not guarantee a spot. Position depends on points, comments, time since launch and other signals, and the exact formula is not published.",
    },
    {
      kind: "p",
      text: "Product Hunt is explicit about one thing: never pay for upvotes or use services that promise them, because inauthentic upvotes can get a launch removed and an account banned. It suits products that are ready for an audience of early adopters and can be explained in one line.",
    },
    { kind: "h2", text: "Show HN on Hacker News" },
    {
      kind: "p",
      text: "[Show HN](https://news.ycombinator.com/showhn.html) is a section of Hacker News. Its guidelines say it is for something you've made that other people can play with. Blog posts, sign-up pages and newsletters are off topic there, because readers cannot try them. Projects should be easy to try, ideally without barriers such as signups or emails, and the guidelines ask makers not to ask friends to upvote or comment.",
    },
    {
      kind: "p",
      text: "It suits technical products with something working that people can use immediately, and makers who are ready for direct feedback in the comments.",
    },
    { kind: "h2", text: "BetaList" },
    {
      kind: "p",
      text: "[BetaList](https://betalist.com/help) describes itself as the place for early adopters to discover new internet startups. Its help page says all submissions are paid and there is no free option, with an automatic full refund if a startup is not selected; plans differ mainly in how quickly a startup is featured and whether a newsletter spot is guaranteed. A product does not need to have launched, but it must be new to BetaList's audience and have its own domain. Products that are already widely known are not a fit.",
    },
    {
      kind: "p",
      text: "It suits early-stage startups that want early adopters on a waiting list before or around launch.",
    },
    { kind: "h2", text: "Indie Hackers" },
    {
      kind: "p",
      text: "[Indie Hackers](https://www.indiehackers.com/) is a community where founders post build-in-public updates. Its Build Board is described as a daily leaderboard of build-in-public posts. It suits makers who want to post regular updates and hear from other founders, rather than a single launch-day spike.",
    },
    { kind: "h2", text: "DEV Community" },
    {
      kind: "p",
      text: "[DEV](https://dev.to/about) describes itself as a community of software developers getting together to help one another out. It is a place for articles more than launch posts: a write-up of how you built something, what you learned, or a problem you solved along the way. It suits developer tools and projects with an interesting technical story.",
    },
    { kind: "h2", text: "openproduct" },
    {
      kind: "p",
      text: "[openproduct](/) is a public directory of products built in public. The site describes a build as a public repository plus a public Orunbase workspace, and each listing shows the product's stage, its posts, and what help it is looking for. Publishing and launching are separate steps: publishing makes your page exist, and launching puts it on the board on a day you choose, so you can publish quietly, get the page right, and announce it when you are ready.",
    },
    {
      kind: "p",
      text: "Each day's launches have their own board, ordered by the endorsements they received during the day. Only endorsements from accounts that already existed when the launch went live move a position. Every launch also appears in the [weekly digest](/digest), and open seats and one-off asks from every listing are collected on the [Help wanted](/help-wanted) page. It suits open builds that want a lasting public record and want to find collaborators, not just a day of traffic.",
    },
    { kind: "h2", text: "Compared at a glance" },
    {
      kind: "table",
      head: ["Place", "Best for", "What it asks of you"],
      rows: [
        ["Product Hunt", "Early adopters of new tech products", "A scheduled launch day; featuring is editorial"],
        ["Show HN", "Technical products people can try now", "Something playable, ideally without sign-up"],
        ["BetaList", "Early-stage startups seeking early adopters", "A paid submission and your own domain"],
        ["Indie Hackers", "Ongoing updates to other founders", "Regular build-in-public posts"],
        ["DEV", "Developer tools with a story", "A genuinely useful article"],
        ["openproduct", "Open builds looking for collaborators", "A public repository and workspace"],
      ],
    },
    { kind: "h2", text: "A simple launch sequence" },
    {
      kind: "p",
      text: "Treat launching as a sequence rather than one day. A plan that fits most side projects:",
    },
    {
      kind: "ol",
      items: [
        "Two weeks before: make the product easy to try. Remove any sign-up you can, write a one-sentence description, and record a short demo.",
        "One week before: publish your page wherever it will live long term, such as your own site and a directory listing, and check that it explains the product to a stranger.",
        "Launch day: post in one or two places that fit your main goal, not all of them at once. Stay around to answer every comment.",
        "The days after: post a short follow-up with what you learned and what you changed. This is often where the most useful feedback arrives.",
        "The weeks after: keep posting progress. A launch is the start of an audience, not the end of the work. Our guide on [building in public](/blog/building-in-public-guide) has a weekly template.",
      ],
    },
    { kind: "h2", text: "What to avoid" },
    {
      kind: "ul",
      items: [
        "Buying votes or coordinating friends to vote. The sites above discourage or forbid it, and it teaches you nothing about whether the product works.",
        "Posting to every site on the same day. You cannot answer everyone well, and the feedback blurs together.",
        "Launching a sign-up page where a working product is expected. Some sites, such as Show HN, consider it off topic.",
        "Measuring success only by rank. A launch that brings five engaged users or one committed collaborator can be worth more than a top position.",
      ],
    },
  ],
  sources: [
    { label: "Product Hunt Help — How Product Hunt works", href: "https://help.producthunt.com/en/articles/17734306-1-how-product-hunt-works" },
    { label: "Hacker News — Show HN guidelines", href: "https://news.ycombinator.com/showhn.html" },
    { label: "BetaList — Help", href: "https://betalist.com/help" },
    { label: "Indie Hackers", href: "https://www.indiehackers.com/" },
    { label: "DEV — About", href: "https://dev.to/about" },
  ],
};

/** Every guide, newest first (and, for a tie, in the order they are best read). */
export const ARTICLES: readonly Article[] = [
  REWRITE_CHALLENGE,
  FIND_CONTRIBUTORS,
  BUILD_IN_PUBLIC,
  WHERE_TO_LAUNCH,
];

export function articleBySlug(slug: string): Article | null {
  return ARTICLES.find((article) => article.slug === slug) ?? null;
}
