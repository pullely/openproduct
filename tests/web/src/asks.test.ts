// Asks on the website (openproduct-asks AK-1).
//
// An ask is one-off help a product's crew asks for. Three rules hold the
// whole feature, and each is pinned where it could quietly stop holding:
//
//   A REPLY IS PRIVATE TO THE CREW   the cached page holds no reply and no
//                                    name; the words go to one route and
//                                    come back as an id and a state
//   CREDIT TAKES TWO PEOPLE          the crew accepts, the helper agrees;
//                                    the share says "credited" only then
//   THE CREW'S ROUTES RESOLVE THE    a form cannot name a workspace or a
//   PRODUCT FROM THE SESSION         listing, here as on every crew route
//
// The handlers and the pure modules are exercised directly; the components
// and the route files (which import `next/server`, not run in this lane) are
// pinned from source.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ASK_API,
  ASK_ID_RE,
  ASK_REPLY_ID_RE,
  ASK_REPLY_STATUSES,
  ASK_TAGS,
  ASK_TEMPLATES,
  type CrewAsk,
  type MyAskReply,
} from "@openproduct/contracts";

import { readMyAskReply, sendAskNamed, sendAskReply } from "@openproduct-web/app/[slug]/asks/ask-act";
import { askCredited, askShareable, askSignInPath, askTrack, readAskDraft } from "@openproduct-web/app/[slug]/asks/ask-reply-view";
import { ASK_TAG_FILL, askDraftKey, askRowId } from "@openproduct-web/app/[slug]/asks/asks-view";
import {
  EMPTY_ASK,
  applyAskTemplate,
  askRequestOf,
  askSlotsOf,
  askValuesOf,
  canSaveAsk,
} from "@openproduct-web/app/[slug]/maker/ask-form";
import { nameAskReply, replyToAsk } from "@openproduct-web/app/me/me-api";
import { readAskAct } from "@openproduct-web/app/posts/crew-forms";
import { crewNotice, handleAskWrite, handleAsksRead, type CrewCall } from "@openproduct-web/app/posts/crew-handler";
import { __resetOverlayForTests, overlayPath, overlayState, request, setMyAskReply } from "@openproduct-web/app/ui/overlay";
import { myAskReply } from "@openproduct-web/app/ui/use-overlay";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(__dirname, "../../../web");
const APP_DIR = resolve(WEB, "src/app");
const read = (file: string) => readFileSync(resolve(APP_DIR, file), "utf-8");
const code = (file: string) =>
  read(file)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const ASK = `ask_${"0".repeat(31)}1`;
const REPLY = `arp_${"0".repeat(31)}1`;
const MINE: MyAskReply = { askId: ASK, replyId: REPLY, status: "new", named: null };

// ─── the tab's own rules ───────────────────────────────────────────────────

describe("the three steps say where a reply is, and whose turn it is", () => {
  const states = (reply: Pick<MyAskReply, "status" | "named">) => askTrack(reply).map((step) => [step.key, step.label, step.state]);

  it("sent, then the crew's turn, then credit still ahead", () => {
    expect(states({ status: "new", named: null })).toEqual([
      ["sent", "Sent", "done"],
      ["review", "Crew reviews", "now"],
      ["credit", "Credit", "todo"],
    ]);
  });

  it("accepted is the helper's turn until they answer, either way", () => {
    expect(states({ status: "accepted", named: null })[2]).toEqual(["credit", "Your call", "now"]);
    expect(states({ status: "accepted", named: true })[2]).toEqual(["credit", "Credited", "done"]);
    expect(states({ status: "accepted", named: false })[2]).toEqual(["credit", "Kept private", "off"]);
    expect(states({ status: "accepted", named: null })[1]).toEqual(["review", "Accepted", "done"]);
  });

  it("thanked and passed end at the second step: no credit is left waiting", () => {
    expect(states({ status: "thanked", named: null }).slice(1)).toEqual([
      ["review", "Thanked", "done"],
      ["credit", "Credit", "off"],
    ]);
    expect(states({ status: "passed", named: null }).slice(1)).toEqual([
      ["review", "Passed", "done"],
      ["credit", "Credit", "off"],
    ]);
  });

  it("every step has a sentence for the reader who cannot see the icon", () => {
    for (const status of ["new", "accepted", "thanked", "passed"] as const) {
      for (const named of [null, true, false]) {
        for (const step of askTrack({ status, named })) expect(step.hint.length).toBeGreaterThan(10);
      }
    }
  });
});

describe("what a reply may be shared as", () => {
  it("never shares a reply the crew passed on", () => {
    expect(askShareable({ status: "new" })).toBe(true);
    expect(askShareable({ status: "accepted" })).toBe(true);
    expect(askShareable({ status: "thanked" })).toBe(true);
    expect(askShareable({ status: "passed" })).toBe(false);
  });

  it("says credited only when the crew accepted AND the helper agreed", () => {
    expect(askCredited({ status: "accepted", named: true })).toBe(true);
    expect(askCredited({ status: "accepted", named: null })).toBe(false);
    expect(askCredited({ status: "accepted", named: false })).toBe(false);
    // A state that should never carry a name still cannot claim one.
    expect(askCredited({ status: "thanked", named: true })).toBe(false);
    expect(askCredited({ status: "new", named: true })).toBe(false);
  });

  it("writes the share from the contract, and only ever with the product's address", () => {
    const dialog = code("[slug]/asks/ask-dialog.tsx");
    expect(dialog).toContain("askShareText({ slug, tagline, tag: ask.tag, url, credited: credited ? { creditLine: ask.title } : null })");
    expect(dialog).toContain("const links = askShareLinks(text);");
    expect(dialog).toContain("{askShareable(mine) ? <Share");
    // The share is built from the ask and the product. The reply's words are
    // state of the FORM branch, which the share never renders beside.
    const share = dialog.slice(dialog.indexOf("function Share("), dialog.indexOf("export function AskDialog("));
    expect(share).not.toMatch(/answer1|answer2|rating/);
    expect(share).toContain('rel="noreferrer noopener"');
  });
});

describe("the words a visitor typed survive sign-in, in this tab only", () => {
  it("names one ask's row and returns there", () => {
    expect(askRowId(ASK)).toBe(`ask-${ASK}`);
    expect(askSignInPath("ackstack", ASK)).toBe(`/signin?return_to=${encodeURIComponent(`/ackstack/asks#ask-${ASK}`)}`);
    expect(askDraftKey(ASK)).toBe(`op.ask-draft.${ASK}`);
  });

  it("reads back only a draft that is one", () => {
    expect(readAskDraft(JSON.stringify({ answer1: "a", answer2: "", rating: "yes" }))).toEqual({ answer1: "a", answer2: "", rating: "yes" });
    expect(readAskDraft(JSON.stringify({ answer1: "a", answer2: "b" }))).toEqual({ answer1: "a", answer2: "b", rating: null });
    for (const bad of [null, "", "not json", "[]", "null", JSON.stringify({ answer1: 1, answer2: "" }), JSON.stringify({ answer1: "a" })]) {
      expect([bad, readAskDraft(bad)]).toEqual([bad, null]);
    }
  });

  it("keeps the draft in session storage, never in a cookie or local storage", () => {
    const dialog = code("[slug]/asks/ask-dialog.tsx");
    expect(dialog).toContain("window.sessionStorage.setItem(askDraftKey(ask.id)");
    expect(dialog).toContain("window.sessionStorage.removeItem(askDraftKey(ask.id))");
    for (const file of ["[slug]/asks/ask-dialog.tsx", "[slug]/asks/ask-action.tsx", "[slug]/asks/ask-mine.tsx"]) {
      expect([file, /localStorage|document\.cookie/.test(code(file))]).toEqual([file, false]);
    }
  });
});

describe("a tag is a fill in its own hue, and its word says it", () => {
  const css = readFileSync(resolve(WEB, "src/styles/globals.css"), "utf-8");
  const tailwind = readFileSync(resolve(WEB, "tailwind.config.mjs"), "utf-8");

  it("has a whole class name for every tag, a token behind it in both ramps and a Tailwind name that takes an opacity", () => {
    expect(Object.keys(ASK_TAG_FILL).sort()).toEqual([...ASK_TAGS].sort());
    for (const tag of ASK_TAGS) {
      // Written out, never built from the tag: Tailwind emits what it reads.
      expect(ASK_TAG_FILL[tag]).toBe(`bg-tag-${tag}`);
      expect(read("[slug]/asks/asks-view.ts")).toContain(`"bg-tag-${tag}"`);
      expect(css).toMatch(new RegExp(`\\n\\s*--tag-${tag}: [\\d.]+ [\\d.]+ [\\d.]+;`));
      expect(css).toMatch(new RegExp(`\\n\\s*--dk-tag-${tag}: [\\d.]+ [\\d.]+ [\\d.]+;`));
      expect(tailwind).toContain(`${tag}: "oklch(var(--tag-${tag}) / <alpha-value>)"`);
    }
    expect(tailwind).toContain('on: "oklch(var(--tag-on) / <alpha-value>)"');
  });

  it("is never the colour of a word: the only ink near a tag hue is the one that sits on it", () => {
    for (const file of [
      "[slug]/asks/ask-bits.tsx",
      "[slug]/asks/asks-card.tsx",
      "[slug]/asks/ask-dialog.tsx",
      "[slug]/asks/ask-action.tsx",
      "[slug]/asks/ask-mine.tsx",
      "[slug]/maker/asks-manager.tsx",
      "[slug]/maker/ask-dialogs.tsx",
      "[slug]/product-page.tsx",
    ]) {
      expect([file, /text-tag-(product|build|test|grow|advise)/.test(read(file))]).toEqual([file, false]);
    }
    const bits = code("[slug]/asks/ask-bits.tsx");
    // The chip says the tag in words; the dot is decoration.
    expect(bits).toContain("{ASK_TAG_LABELS[tag]}");
    expect(bits).toContain('<span aria-hidden="true" className={`h-[7px] w-[7px] rounded-full ${ASK_TAG_FILL[tag]}`} />');
    expect(bits).toContain("text-tag-on ${ASK_TAG_FILL[ask.tag]}");
  });
});

// ─── the cached page ───────────────────────────────────────────────────────

describe("the Asks tab is the same bytes for every visitor", () => {
  it("is a cached route like the other tabs", () => {
    expect(existsSync(resolve(APP_DIR, "[slug]/asks/page.tsx"))).toBe(true);
    const route = code("[slug]/asks/page.tsx");
    expect(route).toContain("export const revalidate = 60;");
    expect(route).toContain('return <ProductPage slug={slug} tab="asks" />;');
    expect(route).not.toMatch(/searchParams|cookies\(|headers\(/);
  });

  it("draws the card on the server from the public document, with no reply and no session in it", () => {
    for (const file of ["[slug]/asks/asks-card.tsx", "[slug]/asks/ask-bits.tsx", "[slug]/asks/asks-view.ts"]) {
      const source = read(file);
      expect([file, source.includes('"use client"')]).toEqual([file, false]);
      expect([file, /cookies\(|headers\(|decodeSession|useOverlay|useMyAskReply/.test(code(file))]).toEqual([file, false]);
    }
    const page = code("[slug]/product-page.tsx");
    // Optional on the wire: a document from before asks draws none.
    expect(page).toContain("const asks = profile.asks ?? [];");
    expect(page).toContain("const helped = profile.helped ?? [];");
    expect(page).toMatch(/\{tab === "asks" \? \(\s*<AsksCard slug=\{slug\} tagline=\{profile\.tagline\} productUrl=\{shareUrl\(publicApexOrigin\(\), slug\)\} asks=\{asks\} \/>/);
    const card = code("[slug]/asks/asks-card.tsx");
    // An empty tab says so, rather than disappearing.
    expect(card).toContain("The crew is not asking for anything right now.");
    // Helped is absent when there is nobody to name, and never a total.
    expect(card).toContain("if (helped.length === 0) return null;");
    expect(card).not.toMatch(/leaderboard|rank|score|points/i);
  });

  it("says how many answered only through the contract's floored sentence", () => {
    const card = code("[slug]/asks/asks-card.tsx");
    expect(card).toContain("const count = askCountShort(ask);");
    expect(card).not.toMatch(/ask\.replies\.replies|replyCount/);
    expect(code("[slug]/asks/ask-dialog.tsx")).not.toMatch(/ask\.replies\.replies|replyCount/);
  });

  it("marks what is the visitor's own after paint, from the overlay, and fetches the pop-up only when it is opened", () => {
    const action = read("[slug]/asks/ask-action.tsx");
    expect(action.startsWith('"use client";')).toBe(true);
    const source = code("[slug]/asks/ask-action.tsx");
    expect(source).toContain("const fromOverlay = useMyAskReply(ask.id);");
    expect(source).toContain('React.lazy(() => import("./ask-dialog")');
    expect(source).toContain('React.lazy(() => import("./ask-mine")');
    expect(source).not.toMatch(/^import .* from "\.\/(ask-dialog|ask-mine)";$/m);
    // Everybody is shown the one button until the overlay says otherwise.
    expect(source).toMatch(/\{mine \|\| crew \? \(\s*<React\.Suspense fallback=\{null\}>\s*<AskMine/);
    const mine = code("[slug]/asks/ask-mine.tsx");
    // The crew cannot answer their own ask: they are sent to the studio.
    expect(mine).toMatch(/if \(!crew \|\| crew\.slug !== slug\) return null;\s*return \(\s*<AppLink href=\{`\$\{listingBasePath\(crew\.org, crew\.profile\)\}\/\$\{LISTING_SETTINGS_SEGMENT\}#asks`\}/);
    // The name is asked for only on a reply the crew accepted and the
    // helper has not answered.
    expect(mine).toContain('const waiting = mine.status === "accepted" && mine.named === null;');
  });
});

describe("the header says what is being asked for, as numbers", () => {
  const page = code("[slug]/product-page.tsx");

  it("draws the two counts as links to where each is, and the crew", () => {
    expect(page).toContain('<AppLink href={asksHref} data-hero-count="asks"');
    expect(page).toContain('<AppLink href={seatsHref} data-hero-count="seats"');
    expect(page).toContain('aria-labelledby="hero-help-heading"');
    expect(page).toContain("const helpWanted = asks.length > 0 || openRoles.length > 0 || profile.maintainers.length > 0;");
    // Absent when there is nothing to count and nobody to show.
    expect(page).toMatch(/\{helpWanted \? \(\s*<HelpWantedPanel/);
    // And not on a phone, where the line of facts and the tab's count
    // already say it and the panel would only push the tabs down.
    expect(page).toMatch(/data-hero-help\s+aria-labelledby="hero-help-heading"\s+className="[^"]*max-sm:hidden"/);
    expect(page).toContain("{asksLabel(asks.length)}");
  });

  it("keeps Upvote, Save and Share on the tabs' row rather than a row of their own", () => {
    const nav = page.indexOf("<nav aria-label={PRODUCT_TABS_LABEL}");
    const acts = page.indexOf("<SecondaryActs", nav);
    const end = page.indexOf("</section>", nav);
    expect(nav).toBeGreaterThan(-1);
    expect(acts).toBeGreaterThan(nav);
    expect(acts).toBeLessThan(end);
  });
});

// ─── the helper's two acts ─────────────────────────────────────────────────

function fakeFetch(answer: { status: number; body?: unknown }) {
  const calls: Array<{ url: string; method: string; headers: Headers; body: unknown }> = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), method: init?.method ?? "GET", headers: new Headers(init?.headers), body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

describe("sending a reply, from the browser", () => {
  it("posts the words as JSON to this site and takes back only the reply's id and state", async () => {
    const f = fakeFetch({ status: 201, body: { data: { reply: MINE } } });
    const result = await sendAskReply({ askId: ASK, answer1: "It worked.", answer2: " ", rating: "yes" }, f.fetchImpl);
    expect(result).toEqual({ ok: true, reply: MINE });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]!.url).toBe("/me/ask-reply");
    expect(f.calls[0]!.method).toBe("POST");
    expect(f.calls[0]!.headers.get("content-type")).toBe("application/json");
    // An empty second answer is not sent at all.
    expect(f.calls[0]!.body).toEqual({ ask: ASK, answer1: "It worked.", rating: "yes" });
  });

  it("tells a dead session from a refusal from a failure", async () => {
    expect(await sendAskReply({ askId: ASK, answer1: "x", answer2: "", rating: null }, fakeFetch({ status: 401 }).fetchImpl)).toMatchObject({ ok: false, signedOut: true });
    const refused = await sendAskReply(
      { askId: ASK, answer1: "x", answer2: "", rating: null },
      fakeFetch({ status: 409, body: { error: { message: "You have already replied to this ask", fields: {} } } }).fetchImpl,
    );
    expect(refused).toEqual({ ok: false, signedOut: false, message: "You have already replied to this ask", fields: {} });
    const invalid = await sendAskReply(
      { askId: ASK, answer1: "x", answer2: "", rating: null },
      fakeFetch({ status: 422, body: { error: { message: "Some fields need another look", fields: { answer1: ["1–600 characters"] } } } }).fetchImpl,
    );
    expect(invalid).toMatchObject({ ok: false, signedOut: false, fields: { answer1: ["1–600 characters"] } });
    const down = await sendAskReply({ askId: ASK, answer1: "x", answer2: "", rating: null }, (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch);
    expect(down).toMatchObject({ ok: false, signedOut: false });
    // A 2xx that is not a reply is a failure, not a success with nothing in it.
    expect(await sendAskReply({ askId: ASK, answer1: "x", answer2: "", rating: null }, fakeFetch({ status: 201, body: { data: {} } }).fetchImpl)).toMatchObject({ ok: false });
  });

  it("says whether an accepted reply names its author", async () => {
    const f = fakeFetch({ status: 200, body: { data: { reply: { ...MINE, status: "accepted", named: true } } } });
    expect(await sendAskNamed(REPLY, true, f.fetchImpl)).toEqual({ ok: true, reply: { ...MINE, status: "accepted", named: true } });
    expect(f.calls[0]!.url).toBe("/me/ask-named");
    expect(f.calls[0]!.body).toEqual({ reply: REPLY, named: true });
  });

  it("reads a reply member by member", () => {
    expect(readMyAskReply(ASK, { replyId: REPLY, status: "new", named: null })).toEqual(MINE);
    expect(readMyAskReply(null, { askId: ASK, replyId: REPLY, status: "thanked", named: "yes" })).toEqual({ ...MINE, status: "thanked", named: null });
    for (const bad of [null, "x", {}, { replyId: "arp_1", status: "new" }, { replyId: REPLY, status: "celebrated" }]) {
      expect(readMyAskReply(ASK, bad)).toBeNull();
    }
    expect(readMyAskReply(null, { replyId: REPLY, status: "new" })).toBeNull();
  });
});

describe("the two routes a helper's acts go through", () => {
  it("take JSON only, read the session from the cookie and never cache", () => {
    for (const file of ["me/ask-reply/route.ts", "me/ask-named/route.ts"]) {
      const route = code(file);
      expect([file, route.includes('if (!(request.headers.get("content-type") ?? "").includes("application/json"))')]).toEqual([file, true]);
      expect([file, route.includes("decodeSession(request.cookies.get(SESSION_COOKIE)?.value)")]).toEqual([file, true]);
      expect([file, route.includes('const NO_STORE = { "cache-control": "no-store" } as const;')]).toEqual([file, true]);
      // Signed out is an empty 401: the pop-up keeps the words and offers sign-in.
      expect([file, route.includes("if (!session) return new NextResponse(null, { status: 401, headers: NO_STORE });")]).toEqual([file, true]);
    }
    // The answer is the visitor's own reply and nothing else of the ask.
    const reply = code("me/ask-reply/route.ts");
    expect(reply).toContain("return NextResponse.json({ data: { reply: result.data.reply } }, { status: 201, headers: NO_STORE });");
    expect(reply).toContain("if (!body || !ASK_ID_RE.test(askId))");
    expect(code("me/ask-named/route.ts")).toContain('if (!body || !ASK_REPLY_ID_RE.test(replyId) || typeof body.named !== "boolean")');
  });

  it("address the API with the ask or the reply in the path", async () => {
    const reply = fakeFetch({ status: 201, body: { data: { reply: MINE, slug: "ackstack" } } });
    expect(await replyToAsk("tok", ASK, { answer1: "x" }, reply.fetchImpl)).toEqual({ kind: "ok", data: { reply: MINE, slug: "ackstack" } });
    expect(new URL(reply.calls[0]!.url).pathname).toBe(ASK_API.reply(ASK));
    expect(reply.calls[0]!.method).toBe("POST");
    expect(reply.calls[0]!.headers.get("authorization")).toBe("Bearer tok");
    expect(reply.calls[0]!.body).toEqual({ answer1: "x" });

    const named = fakeFetch({ status: 200, body: { data: { reply: MINE, slug: "ackstack" } } });
    await nameAskReply("tok", REPLY, false, named.fetchImpl);
    expect(new URL(named.calls[0]!.url).pathname).toBe(ASK_API.named(REPLY));
    expect(named.calls[0]!.method).toBe("PUT");
    expect(named.calls[0]!.body).toEqual({ named: false });

    // Core's own sentence for a refusal reaches the pop-up; a dead token does not read as one.
    const full = fakeFetch({ status: 409, body: { error: { message: "This ask has all the replies it asked for" } } });
    expect(await replyToAsk("tok", ASK, { answer1: "x" }, full.fetchImpl)).toMatchObject({ kind: "refused", status: 409, message: "This ask has all the replies it asked for" });
    expect(await replyToAsk("tok", ASK, { answer1: "x" }, fakeFetch({ status: 401 }).fetchImpl)).toEqual({ kind: "unauthorized" });
  });
});

describe("what every page downloads for asks is the mark, not the feature", () => {
  it("writes the overlay's three constants out, and they are the contract's", () => {
    // `ui/overlay.ts` is in every page's bundle. It checks an ask id, a reply
    // id and a reply's state without importing the contract's asks module —
    // and a written-out copy is only safe while it is held equal to it.
    const overlay = read("ui/overlay.ts");
    expect(overlay).toContain(`const ASK_ID_RE = ${String(ASK_ID_RE)};`);
    expect(overlay).toContain(`const ASK_REPLY_ID_RE = ${String(ASK_REPLY_ID_RE)};`);
    expect(overlay).toContain(`const ASK_REPLY_STATUSES: readonly unknown[] = ${JSON.stringify([...ASK_REPLY_STATUSES]).replace(/,/g, ", ")};`);
    const imports = code("ui/overlay.ts").slice(0, code("ui/overlay.ts").indexOf("export type OverlayState"));
    expect(imports).not.toMatch(/\bASK_[A-Z_]+\b/);
  });

  it("keeps the templates, the input readers and the share text out of the module a page reads", () => {
    const contracts = (file: string) => readFileSync(resolve(WEB, "../packages/contracts/src", file), "utf-8");
    const core = contracts("asks.ts");
    for (const name of ["ASK_TEMPLATES", "readAskInput", "readAskReplyInput", "askShareText", "askShareLinks"]) {
      expect([name, new RegExp(`export (const|function) ${name}\\b`).test(core)]).toEqual([name, false]);
    }
    expect(contracts("ask-templates.ts")).toContain("export const ASK_TEMPLATES");
    expect(contracts("ask-input.ts")).toContain("export function readAskInput(");
    expect(contracts("ask-share.ts")).toContain("export function askShareText(");
  });

  it("gives a row only what a row needs: the pop-up's rules and the two acts arrive when they are used", () => {
    const action = code("[slug]/asks/ask-action.tsx");
    expect(action).toContain('import { askDraftKey, askRowId } from "./asks-view";');
    expect(action).not.toMatch(/from "\.\/(ask-reply-view|ask-act|ask-dialog|ask-mine)"/);
    // EVERY PRODUCT PAGE DOWNLOADS THE ROW'S BUTTON, so it takes nothing but
    // types from the contracts: one function imported from a module the
    // pop-ups also read would carry that module's whole client use with it.
    const imports = action.split("\n").filter((line) => /^import /.test(line) || /^\} from /.test(line));
    expect(imports.filter((line) => line.includes("@openproduct/contracts"))).toEqual([
      'import type { MyAskReply, PublicAsk } from "@openproduct/contracts";',
    ]);
    // The row's own module holds no step, no draft reader and no share rule.
    expect(code("[slug]/asks/asks-view.ts")).not.toMatch(/askTrack|readAskDraft|askShareable|askCredited/);
  });
});

describe("the overlay answers for the asks the page drew", () => {
  it("sends them as a sixth bound of their own", () => {
    expect(overlayPath([], [], [], [], [], [ASK])).toBe(`/me/overlay?asks=${ASK}`);
    expect(overlayPath(["ackstack"], [], [], [], [], [ASK, `ask_${"0".repeat(31)}2`])).toBe(
      `/me/overlay?ids=ackstack&asks=${ASK}%2Cask_${"0".repeat(31)}2`,
    );
    expect(overlayPath(["ackstack"])).toBe("/me/overlay?ids=ackstack");
  });

  it("holds my own reply once the server has answered, and nothing for a visitor it never heard about", async () => {
    const body = {
      data: {
        overlay: {
          saved: [], endorsed: [], follows: [], postVotes: [], unread: 0, savedCount: 0, requests: 0, listings: 0, handle: null, profilePublic: false,
          askReplies: [],
        },
      },
    };
    let run: () => void = () => {};
    __resetOverlayForTests({
      fetchImpl: (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch,
      schedule: (fn) => {
        run = fn;
      },
    });
    // Pending: a reply recorded now would be invented state, so it is not.
    setMyAskReply(MINE);
    expect(myAskReply(overlayState(), ASK)).toBeNull();

    request([], [], [], [], [], [ASK]);
    run();
    await new Promise((resolveNow) => setTimeout(resolveNow, 0));
    expect(overlayState().status).toBe("ready");
    expect(myAskReply(overlayState(), ASK)).toBeNull();

    setMyAskReply(MINE);
    expect(myAskReply(overlayState(), ASK)).toEqual(MINE);
    // The next state of the same reply replaces it; it is never listed twice.
    setMyAskReply({ ...MINE, status: "accepted", named: true });
    const state = overlayState();
    expect(state.status === "ready" ? state.overlay.askReplies : null).toEqual([{ ...MINE, status: "accepted", named: true }]);
    __resetOverlayForTests();
  });
});

// ─── the crew's side ───────────────────────────────────────────────────────

const A = ASK_API;
const CREW_ASK: CrewAsk = {
  id: ASK,
  title: "Try it and tell us where you got stuck",
  tag: "test",
  timeLabel: "About 20 min",
  description: null,
  crewGets: null,
  helperGets: "Credit on this page",
  audience: "anyone",
  slots: 10,
  prompt1: "What did you try?",
  prompt2: "Where did you get stuck?",
  asksRating: true,
  status: "open",
  creditLine: "Try it and tell us where you got stuck",
  replyCount: 0,
  newReplyCount: 0,
  openedAt: "2026-12-01T00:00:00.000Z",
  closedAt: null,
};

interface Call {
  method: string;
  path: string;
  auth: string | null;
  body: unknown;
}

/** A gateway that knows one crew: `tok` is on the crew of `ackstack`
 *  (org_9 / opp_9). An unlisted call is the 404 core gives everybody else. */
function gateway(routes: Record<string, { status?: number; body: unknown }> = {}) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const parsed = new URL(String(url));
    const path = parsed.pathname + parsed.search;
    const method = init?.method ?? "GET";
    calls.push({ method, path, auth: new Headers(init?.headers).get("authorization"), body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    const said =
      parsed.pathname === "/v1/openproduct/me/overlay"
        ? { body: { data: { overlay: { crew: parsed.searchParams.get("ids") === "ackstack" ? [{ slug: "ackstack", org: "org_9", profile: "opp_9" }] : [] } } } }
        : (routes[`${method} ${path}`] ?? { status: 404, body: { error: { code: "not_found", message: "Not found" } } });
    return new Response(JSON.stringify(said.body), { status: (said as { status?: number }).status ?? 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { calls, fetchImpl, writes: () => calls.filter((c) => !c.path.startsWith("/v1/openproduct/me/overlay")) };
}

const call = (over: Partial<CrewCall> & { fetchImpl: typeof fetch }): CrewCall => ({ slug: "ackstack", token: "tok", fields: {}, json: false, ...over });

describe("what an ask's form says, read into an act", () => {
  it("opens one from its words, and only its words", () => {
    const act = readAskAct({
      intent: "create",
      title: "  Try it  ",
      tag: "test",
      audience: "anyone",
      slots: "12",
      asksRating: "true",
      template: "try",
      // Never read from a form: the product is the address's.
      org: "org_evil",
      profile: "opp_evil",
      status: "closed",
    });
    expect(act).toEqual({ intent: "create", body: { title: "Try it", tag: "test", audience: "anyone", slots: 12, asksRating: true, template: "try" } });
  });

  it("takes a number of people from JSON as a number, and leaves out one that is not", () => {
    expect(readAskAct({ intent: "create", title: "x", slots: 7.9 })).toMatchObject({ body: { slots: 7 } });
    const odd = readAskAct({ intent: "create", title: "x", slots: "many" }) as { body: Record<string, unknown> };
    expect("slots" in odd.body).toBe(false);
  });

  it("needs a title, a known intent, and a real id for anything but opening", () => {
    expect(readAskAct({ intent: "create", title: "   " })).toEqual({ kind: "invalid", fields: { title: ["Say what you need help with"] } });
    expect(readAskAct({ intent: "delete", ask: ASK })).toMatchObject({ kind: "invalid", fields: { intent: ["Unknown action"] } });
    expect(readAskAct({ intent: "update", ask: "ask_1", title: "x" })).toMatchObject({ kind: "invalid", fields: { ask: ["Name the ask"] } });
    expect(readAskAct({ intent: "close", ask: ASK })).toEqual({ intent: "close", askId: ASK });
  });

  it("reads a decision as one of three on one reply of one ask", () => {
    expect(readAskAct({ intent: "decide", ask: ASK, reply: REPLY, decision: "accept" })).toEqual({ intent: "decide", askId: ASK, replyId: REPLY, decision: "accept" });
    expect(readAskAct({ intent: "decide", ask: ASK, reply: "arp_1", decision: "accept" })).toMatchObject({ kind: "invalid", fields: { reply: ["Name the reply"] } });
    expect(readAskAct({ intent: "decide", ask: ASK, reply: REPLY, decision: "delete" })).toMatchObject({ kind: "invalid", fields: { decision: ["One of accept, thank, pass"] } });
  });
});

describe("POST and GET /{slug}/manage/asks", () => {
  it("asks nothing of the gateway without a session, or for a malformed form", async () => {
    const g = gateway();
    expect(await handleAskWrite(call({ fetchImpl: g.fetchImpl, token: null, fields: { intent: "create", title: "x" } }))).toEqual({ kind: "signin", returnTo: "/ackstack/asks" });
    expect(await handleAskWrite(call({ fetchImpl: g.fetchImpl, json: true, fields: { intent: "create", title: "" } }))).toMatchObject({ kind: "json", status: 422 });
    expect(await handleAsksRead(call({ fetchImpl: g.fetchImpl, token: null }))).toEqual({ kind: "json", status: 401, body: null });
    expect(g.calls).toEqual([]);
  });

  it("opens an ask on the product the session's crew check names, ignoring any id the form sent", async () => {
    const g = gateway({ [`POST ${A.crewAsks("org_9", "opp_9")}`]: { status: 201, body: { data: { ask: CREW_ASK, postId: null, postPublished: false } } } });
    const fields = { intent: "create", title: "Try it", tag: "test", org: "org_other", profile: "opp_other" };
    expect(await handleAskWrite(call({ fetchImpl: g.fetchImpl, fields }))).toEqual({ kind: "redirect", to: "/ackstack/asks?notice=ask-added" });
    expect(g.writes()).toEqual([{ method: "POST", path: A.crewAsks("org_9", "opp_9"), auth: "Bearer tok", body: { title: "Try it", tag: "test" } }]);
    expect(await handleAskWrite(call({ fetchImpl: g.fetchImpl, json: true, fields }))).toEqual({
      kind: "json",
      status: 200,
      body: { data: { ask: CREW_ASK, postId: null, postPublished: false } },
    });
    expect(crewNotice("ask-added")).toBe("Ask added");
    expect(crewNotice("ask-closed")).toBe("Ask closed");
  });

  it("edits, closes and decides through core's own routes", async () => {
    const g = gateway({
      [`PUT ${A.crewAsk("org_9", "opp_9", ASK)}`]: { body: { data: { ask: CREW_ASK } } },
      [`DELETE ${A.crewAsk("org_9", "opp_9", ASK)}`]: { body: { data: { ask: { ...CREW_ASK, status: "closed" } } } },
      [`PUT ${A.crewAskReply("org_9", "opp_9", ASK, REPLY)}`]: { body: { data: { reply: { id: REPLY, status: "accepted", named: null }, ask: CREW_ASK } } },
    });
    await handleAskWrite(call({ fetchImpl: g.fetchImpl, json: true, fields: { intent: "update", ask: ASK, title: "Try the importer", tag: "test" } }));
    await handleAskWrite(call({ fetchImpl: g.fetchImpl, json: true, fields: { intent: "close", ask: ASK } }));
    const decided = await handleAskWrite(call({ fetchImpl: g.fetchImpl, json: true, fields: { intent: "decide", ask: ASK, reply: REPLY, decision: "accept" } }));
    expect(decided).toMatchObject({ kind: "json", status: 200, body: { data: { reply: { id: REPLY, status: "accepted" } } } });
    expect(g.writes().map((c) => [c.method, c.path, c.body])).toEqual([
      ["PUT", A.crewAsk("org_9", "opp_9", ASK), { title: "Try the importer", tag: "test" }],
      ["DELETE", A.crewAsk("org_9", "opp_9", ASK), undefined],
      ["PUT", A.crewAskReply("org_9", "opp_9", ASK, REPLY), { decision: "accept" }],
    ]);
  });

  it("passes core's refusal through: its status and its field errors", async () => {
    const g = gateway({
      [`POST ${A.crewAsks("org_9", "opp_9")}`]: {
        status: 422,
        body: { error: { code: "validation_failed", message: "Validation failed", details: { fields: { tag: ["One of product, build, test, grow, advise"] } } } },
      },
    });
    expect(await handleAskWrite(call({ fetchImpl: g.fetchImpl, json: true, fields: { intent: "create", title: "x", tag: "nope" } }))).toEqual({
      kind: "json",
      status: 422,
      body: { error: { code: "validation_failed", message: "Validation failed", fields: { tag: ["One of product, build, test, grow, advise"] } } },
    });
  });

  it("is the same 404 for somebody who is not on the crew as for a product that is not there", async () => {
    const g = gateway();
    const answer = await handleAskWrite(call({ fetchImpl: g.fetchImpl, slug: "someone-elses", json: true, fields: { intent: "close", ask: ASK } }));
    expect(answer).toMatchObject({ kind: "json", status: 404 });
    expect(await handleAsksRead(call({ fetchImpl: g.fetchImpl, slug: "someone-elses" }))).toMatchObject({ kind: "json", status: 404 });
    expect(g.writes()).toEqual([]);
  });

  it("reads the asks, or one ask's replies, for the crew alone", async () => {
    const g = gateway({
      [`GET ${A.crewAsks("org_9", "opp_9")}`]: { body: { data: { asks: [CREW_ASK] } } },
      [`GET ${A.crewAskReplies("org_9", "opp_9", ASK)}`]: { body: { data: { ask: CREW_ASK, replies: [] } } },
    });
    expect(await handleAsksRead(call({ fetchImpl: g.fetchImpl }))).toEqual({ kind: "json", status: 200, body: { data: { asks: [CREW_ASK] } } });
    expect(await handleAsksRead(call({ fetchImpl: g.fetchImpl, search: `?ask=${ASK}` }))).toEqual({
      kind: "json",
      status: 200,
      body: { data: { ask: CREW_ASK, replies: [] } },
    });
    // An id that is not one never reaches the gateway.
    const before = g.calls.length;
    expect(await handleAsksRead(call({ fetchImpl: g.fetchImpl, search: "?ask=../../crew" }))).toMatchObject({ kind: "json", status: 404 });
    expect(g.calls.length).toBe(before);
  });

  it("is one route file that adapts and decides nothing", () => {
    const route = code("[slug]/manage/asks/route.ts");
    expect(route).toContain("return call ? respond(request, await handleAsksRead(call)) : notFound();");
    expect(route).toContain("return call ? respond(request, await handleAskWrite(call)) : notFound();");
    expect(route).not.toMatch(/fetch\(|decodeSession|org_|opp_/);
  });
});

describe("the ask form starts from a template", () => {
  it("lays a template over the form and keeps what the maker says once", () => {
    const epic = ASK_TEMPLATES.find((template) => template.id === "epic")!;
    const values = applyAskTemplate({ ...EMPTY_ASK, helperGets: "A seat if it goes well", slots: "4" }, epic);
    expect(values).toMatchObject({
      template: "epic",
      title: epic.title,
      tag: "product",
      audience: "one",
      prompt1: epic.prompt1,
      helperGets: "A seat if it goes well",
      slots: "4",
    });
  });

  it("offers Save only for an ask core would take", () => {
    expect(canSaveAsk(EMPTY_ASK)).toBe(false);
    const ok = { ...EMPTY_ASK, title: "Try it", tag: "test" as const };
    expect(canSaveAsk(ok)).toBe(true);
    expect(canSaveAsk({ ...ok, tag: "" })).toBe(false);
    expect(canSaveAsk({ ...ok, title: "x".repeat(81) })).toBe(false);
    expect(canSaveAsk({ ...ok, slots: "0" })).toBe(false);
    expect(canSaveAsk({ ...ok, slots: "51" })).toBe(false);
    // One person needs no number of people.
    expect(canSaveAsk({ ...ok, audience: "one", slots: "" })).toBe(true);
    expect(askSlotsOf({ slots: " 12 " })).toBe(12);
    expect(askSlotsOf({ slots: "1.5" })).toBeNull();
  });

  it("sends what the maker wrote: a number of people only where anybody may answer, a question only where one was written", () => {
    const base = { ...EMPTY_ASK, title: " Try it ", tag: "test" as const, slots: "8", asksRating: true };
    expect(askRequestOf(base)).toEqual({
      title: "Try it",
      tag: "test",
      timeLabel: "",
      description: "",
      crewGets: "",
      helperGets: "Credit on this page",
      audience: "anyone",
      asksRating: true,
      slots: 8,
    });
    const one = askRequestOf({ ...base, audience: "one", template: "epic", prompt1: " How? " });
    expect(one).toMatchObject({ audience: "one", asksRating: false, template: "epic", prompt1: "How?" });
    expect("slots" in one).toBe(false);
    expect("prompt2" in one).toBe(false);
  });

  it("starts an edit from the ask as it stands", () => {
    expect(askValuesOf(CREW_ASK)).toMatchObject({ template: null, title: CREW_ASK.title, tag: "test", slots: "10", prompt2: "Where did you get stuck?", asksRating: true });
    expect(askValuesOf(null)).toBe(EMPTY_ASK);
  });
});

describe("the studio's asks are the crew's, and so are the replies", () => {
  it("reads and writes through the product's own crew routes, and draws only on Manage", () => {
    const manager = code("[slug]/maker/asks-manager.tsx");
    expect(manager).toContain('crewRead<CrewAsksAnswer>(slug, "asks")');
    expect(manager).toContain('crewWrite<{ ask: CrewAsk }>(slug, "asks", { intent: "close", ask: ask.id })');
    expect(manager).toContain("if (!managing) return null;");
    // A Member reads; a Lead or a Maintainer opens, edits, closes.
    expect(manager).toMatch(/\{writes \? \(\s*<button\s+type="button"\s+data-add-ask/);
    expect(manager).toContain('{writes && ask.status === "open" ? (');
    const dialogs = code("[slug]/maker/ask-dialogs.tsx");
    expect(dialogs).toContain("crewRead<CrewAskRepliesAnswer>(slug, \"asks\", fetch, `?ask=${encodeURIComponent(ask.id)}`)");
    expect(dialogs.match(/if \(!managing\) return null;/g)).toHaveLength(2);
    // The decisions are for those who write; everybody else reads the state.
    expect(dialogs).toMatch(/\) : writes \? \(\s*<div className="flex flex-wrap gap-1\.5">\s*\{DECISIONS\.map/);
    // The words about each state are the contract's.
    expect(dialogs).toContain("const state = crewAskReplyLine(reply);");
  });

  it("links to the post an ask goes out as: published, or a draft to finish (AK-2)", () => {
    const manager = code("[slug]/maker/asks-manager.tsx");
    expect(manager).toContain(
      "href={message.published ? productPostPagePath(slug, message.postId) : continuePostPath(slug, message.postId)}",
    );
    expect(manager).toContain('{message.published ? "See the post" : "Finish the post"}');
    expect(manager).toContain('"Ask added and posted to the feed."');
    const dialogs = code("[slug]/maker/ask-dialogs.tsx");
    expect(dialogs).toContain(
      "onSaved(ask === null, postId ? { id: postId, published: result.data.postPublished === true } : null);",
    );
    expect(dialogs).toContain("Also posted to the feed as Help wanted");
    expect(dialogs).not.toContain("offeredPostId");
  });
});
