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
  HELP_ITEM_KEYS,
  POLL_CHOICES_MAX,
  POLL_CHOICE_MAX,
  PUBLIC_POLL_KEYS,
  type CrewAsk,
  type MyAskReply,
} from "@openproduct/contracts";

import { readMyAskReply, sendAskNamed, sendAskReply } from "@openproduct-web/app/[slug]/asks/ask-act";
import { askCredited, askShareable, askTrack } from "@openproduct-web/app/[slug]/asks/ask-reply-view";
import { ASK_TAG_FILL, askRowId } from "@openproduct-web/app/[slug]/asks/asks-view";
import {
  EMPTY_ASK,
  applyAskTemplate,
  askRequestOf,
  askSlotsOf,
  askValuesOf,
  canSaveAsk,
  pollChoicesProblem,
} from "@openproduct-web/app/[slug]/maker/ask-form";
import { productTabLinks } from "@openproduct-web/app/[slug]/tabs";
import { HELP_SEND_HASH, helpDraftKey, helpSpotsLine, readHelpDraft } from "@openproduct-web/app/help/help-view";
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
    const share = code("help/helped-share.tsx");
    expect(share).toContain(
      "askShareText({ slug: item.product.slug, tagline: item.product.tagline, tag, url, credited: credited ? { creditLine: item.title } : null })",
    );
    expect(share).toContain('const url = shareAddress(origin ?? "", `/${item.product.slug}`);');
    expect(share).toContain("const links = askShareLinks(text);");
    expect(share).toContain("if (origin === null || mine === null || !askShareable(mine) || tag === null) return null;");
    expect(share).toContain("const credited = mine !== null && askCredited(mine);");
    // The share is built from the item and the reply's state. The reply's
    // words are the draft's, which it is never handed.
    expect(share).not.toMatch(/answer1|answer2|rating|useHelpDraft/);
    expect(share.match(/rel="noreferrer noopener"/g)).toHaveLength(2);
    expect(code("help/help-dialog.tsx")).toContain("<HelpedShare item={item} mine={mine} />");
  });
});

describe("the words a visitor typed survive sign-in, in this tab only", () => {
  it("keeps one draft per item, and names one ask's row on the product's tab", () => {
    expect(askRowId(ASK)).toBe(`ask-${ASK}`);
    expect(helpDraftKey(ASK)).toBe(`op.help-draft.${ASK}`);
  });

  it("goes to sign-in and back to the item's own page, which sends what was written", () => {
    const draft = code("help/help-draft.ts");
    expect(draft).toContain("window.location.assign(`/signin?return_to=${encodeURIComponent(`${helpItemPath(slug, id)}${HELP_SEND_HASH}`)}`);");
    expect(HELP_SEND_HASH).toBe("#send");
    // It takes both the fragment and a draft in this tab, so an address
    // somebody shared with the fragment on it sends nothing.
    const resume = code("help/help-resume.tsx");
    expect(resume).toContain("if (window.location.hash !== HELP_SEND_HASH) return;");
    expect(resume).toContain("if (window.sessionStorage.getItem(helpDraftKey(item.id))) setOpen(true);");
    expect(resume).toContain("window.history.replaceState(");
    expect(code("[slug]/help/[id]/page.tsx")).toContain("<HelpResume item={item} />");
    // Writing needs no account: the form is there signed out, and only the
    // press that sends asks for one.
    const dialog = code("help/help-dialog.tsx");
    expect(dialog).toMatch(/if \(signedOut\) \{\s*setAsking\(true\);\s*return;\s*\}/);
    expect(dialog).toContain('signedOut ? "Sign in to send"');
  });

  it("reads back only a draft that is one", () => {
    const empty = { answer1: "", answer2: "", rating: null, choice: null };
    expect(readHelpDraft(JSON.stringify({ answer1: "a", answer2: "", rating: "yes", choice: null }))).toEqual({ ...empty, answer1: "a", rating: "yes" });
    expect(readHelpDraft(JSON.stringify({ choice: 2, answer2: "It is simpler" }))).toEqual({ ...empty, answer2: "It is simpler", choice: 2 });
    // A field that is not what it should be is dropped; the rest is kept.
    expect(readHelpDraft(JSON.stringify({ answer1: 1, answer2: "b", rating: 4, choice: -1 }))).toEqual({ ...empty, answer2: "b" });
    expect(readHelpDraft(JSON.stringify({ choice: 1.5 }))).toEqual(empty);
    for (const bad of [null, "", "not json", "null", "7"]) {
      expect([bad, readHelpDraft(bad)]).toEqual([bad, null]);
    }
  });

  it("keeps the draft in session storage, never in a cookie or local storage, and forgets it once sent", () => {
    const draft = code("help/help-draft.ts");
    expect(draft).toContain("window.sessionStorage.setItem(helpDraftKey(id)");
    expect(draft).toContain("window.sessionStorage.removeItem(helpDraftKey(id))");
    expect(code("help/help-dialog.tsx")).toContain("setHelpDraft(item.id, null);");
    expect(code("help/ballot.tsx")).toContain("setHelpDraft(id, null);");
    for (const file of ["help/help-draft.ts", "help/help-dialog.tsx", "help/ballot.tsx", "help/help-card.tsx", "help/help-resume.tsx", "[slug]/asks/ask-mine.tsx"]) {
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
      "[slug]/asks/helped-card.tsx",
      "[slug]/asks/ask-mine.tsx",
      "help/help-card.tsx",
      "help/help-dialog.tsx",
      "help-wanted/help-list.tsx",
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
    // The card and the filter say the tag in words beside the same dot.
    const card = code("help/help-card.tsx");
    expect(card).toMatch(/<span aria-hidden="true" className=\{`[^`]*\$\{ASK_TAG_FILL\[item\.tag\]\}`\} \/>\s*Skill: \{ASK_TAG_LABELS\[item\.tag\]\}/);
    expect(code("help-wanted/help-list.tsx")).toMatch(/\$\{ASK_TAG_FILL\[tag\]\}`\} \/>\s*\{ASK_TAG_LABELS\[tag\]\}/);
  });
});

// ─── the cached page ───────────────────────────────────────────────────────

describe("the Help wanted tab is the same bytes for every visitor", () => {
  it("is a cached route like the other tabs", () => {
    expect(existsSync(resolve(APP_DIR, "[slug]/asks/page.tsx"))).toBe(true);
    const route = code("[slug]/asks/page.tsx");
    expect(route).toContain("export const revalidate = 60;");
    expect(route).toContain('return <ProductPage slug={slug} tab="asks" />;');
    expect(route).not.toMatch(/searchParams|cookies\(|headers\(/);
  });

  it("draws the list from the public one, with no reply and no session in it", () => {
    for (const file of ["[slug]/asks/helped-card.tsx", "[slug]/asks/ask-bits.tsx", "[slug]/asks/asks-view.ts", "help/help-api.ts"]) {
      const source = read(file);
      expect([file, source.includes('"use client"')]).toEqual([file, false]);
      expect([file, /cookies\(|headers\(|decodeSession|useOverlay|useMyAskReply/.test(code(file))]).toEqual([file, false]);
    }
    const page = code("[slug]/product-page.tsx");
    expect(page).toContain("const help = allHelp ? allHelp.filter((item) => item.product.slug === slug) : null;");
    expect(page).toContain('{tab === "asks" ? <HelpTab slug={slug} help={help} /> : null}');
    const tab = page.slice(page.indexOf("function HelpTab("), page.indexOf("function CrewTab("));
    // An empty tab says so, rather than disappearing, and a list that could
    // not be read is not an empty one.
    expect(tab).toContain("Nothing to help with right now.");
    expect(tab).toContain("{help === null ? (");
    // The section and each ask's row are where other pages' links land.
    expect(tab).toContain('<section id="asks"');
    expect(tab).toContain("id={item.kind === \"seat\" ? undefined : askRowId(item.id)}");
    // What the item itself may hold: a count of replies, and no reply, no
    // name, and no way to tell how anybody voted.
    for (const secret of ["answers", "replyCount", "newReplyCount", "askReplies", "standing", "counts", "creditLine"]) {
      expect([secret, (HELP_ITEM_KEYS as readonly string[]).includes(secret)]).toEqual([secret, false]);
    }
    expect([...PUBLIC_POLL_KEYS]).toEqual(["choices", "votes"]);
    // Helped is absent when there is nobody to name, and never a total.
    const helped = code("[slug]/asks/helped-card.tsx");
    expect(helped).toContain("if (helped.length === 0) return null;");
    expect(helped).not.toMatch(/leaderboard|rank|score|points/i);
    expect(page).toContain("<HelpedCard helped={profile.helped ?? []} />");
  });

  it("says how many can still answer only from the contract's floored count", () => {
    const ask = { kind: "ask", audience: "anyone", slots: 10 } as const;
    // Too few replies to say: the number of places, and no claim about them.
    expect(helpSpotsLine({ ...ask, replies: { kind: "open" } })).toBe("10 spots");
    expect(helpSpotsLine({ ...ask, replies: { kind: "counted", replies: 4 } })).toBe("6 spots left");
    expect(helpSpotsLine({ ...ask, slots: 5, replies: { kind: "counted", replies: 4 } })).toBe("1 spot left");
    expect(helpSpotsLine({ ...ask, slots: 3, replies: { kind: "counted", replies: 4 } })).toBe("0 spots left");
    expect(helpSpotsLine({ ...ask, audience: "one", replies: { kind: "open" } })).toBe("One person");
    // A poll has no limit, and a seat is one seat.
    expect(helpSpotsLine({ ...ask, kind: "poll", replies: { kind: "counted", replies: 4 } })).toBeNull();
    expect(helpSpotsLine({ ...ask, kind: "seat", audience: "one", replies: { kind: "open" } })).toBeNull();
    for (const file of ["help/help-card.tsx", "help/help-dialog.tsx"]) {
      expect([file, code(file).includes("helpSpotsLine(item)")]).toEqual([file, true]);
      expect([file, /replies\.replies|replyCount/.test(code(file))]).toEqual([file, false]);
    }
  });

  it("marks what is the visitor's own after paint, from the overlay, and fetches the pop-up only when it is opened", () => {
    expect(read("help/help-card.tsx").startsWith('"use client";')).toBe(true);
    const card = code("help/help-card.tsx");
    expect(card).toContain("const sent = voted || myAskReply(state, item.id) !== null;");
    expect(card).toContain('React.lazy(() => import("./help-dialog"))');
    expect(card).not.toMatch(/^import .* from "\.\/help-dialog";$/m);
    expect(card).toMatch(/\{open \? \(\s*<React\.Suspense fallback=\{null\}>\s*<HelpDialog/);
    // Everybody is offered the one act until the overlay says otherwise. The
    // crew is sent to the replies, in the studio, in place of answering its
    // own ask.
    expect(card).toContain('const replies = crew !== null && crewRoleWrites(crew.role) && item.kind !== "seat" ? studioCardHref(crew, "asks") : null;');
    expect(card).toContain('const act = replies ? "See replies" : sent ? "Sent" : helpActionLabel(item.kind);');
    // The name is asked for only on a reply the crew accepted and the
    // helper has not answered.
    const dialog = code("help/help-dialog.tsx");
    expect(dialog).toContain('const waiting = mine?.status === "accepted" && mine.named === null;');
    expect(dialog).toMatch(/\{waiting \? \([\s\S]*?naming\.name\(true\)[\s\S]*?naming\.name\(false\)/);
  });

  it("shows how a poll stands only to somebody who has voted, or to the crew (RD-1)", () => {
    // A running result steers the next vote. Before one, the page says how
    // many have voted and nothing else, and the shares are not in it at all.
    const ballot = code("help/ballot.tsx");
    expect(ballot).toContain("const standing = pollStanding(state, item.id);");
    expect(ballot).toContain("const shares = standing ? pollPercentages(standing.counts) : null;");
    expect(ballot).toContain("{shown ? <span className=\"tabular-nums\">{shares[index] ?? 0}%</span> : null}");
    expect(ballot).toContain("{pollVotesLabel(votes)}");
    expect(ballot).toContain("Results show after you vote");
    expect(ballot).toContain("aria-pressed={mine}");
  });
});

describe("the tabs say what is being asked for, as a number", () => {
  it("counts the open items on Help wanted, and never says zero", () => {
    const counted = (asks: number) => productTabLinks("ackstack", "about", { asks }).find((link) => link.tab === "asks")!;
    expect(counted(3)).toMatchObject({ label: "Help wanted", href: "/ackstack/asks", count: 3 });
    expect(counted(0).count).toBeNull();
    expect(productTabLinks("ackstack", "about").every((link) => link.count === null)).toBe(true);
    const page = code("[slug]/product-page.tsx");
    expect(page).toContain("productTabLinks(slug, tab, { updates, asks: help?.length ?? 0 })");
    expect(page).toMatch(/<span data-tab-count [^>]*>\s*\{link\.count\}/);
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
    expect(result).toEqual({ ok: true, reply: MINE, poll: null });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]!.url).toBe("/me/ask-reply");
    expect(f.calls[0]!.method).toBe("POST");
    expect(f.calls[0]!.headers.get("content-type")).toBe("application/json");
    // An empty second answer is not sent at all.
    expect(f.calls[0]!.body).toEqual({ ask: ASK, answer1: "It worked.", rating: "yes" });
  });

  it("sends a vote as the choice's place in the list, with a reason only where one was written, and learns how the poll stands", async () => {
    const standing = { askId: ASK, choice: 0, counts: [2, 1] };
    const f = fakeFetch({ status: 201, body: { data: { reply: MINE, poll: standing } } });
    expect(await sendAskReply({ askId: ASK, answer1: "", answer2: "", rating: null, choice: 0 }, f.fetchImpl)).toEqual({ ok: true, reply: MINE, poll: standing });
    // The first choice is 0, which is a choice.
    expect(f.calls[0]!.body).toEqual({ ask: ASK, choice: 0 });
    await sendAskReply({ askId: ASK, answer1: "", answer2: "It is simpler", rating: null, choice: 1 }, f.fetchImpl);
    expect(f.calls[1]!.body).toEqual({ ask: ASK, choice: 1, answer2: "It is simpler" });
    // A standing that is not one is dropped; the vote still went in.
    const odd = fakeFetch({ status: 201, body: { data: { reply: MINE, poll: { askId: ASK, counts: ["many"] } } } });
    expect(await sendAskReply({ askId: ASK, answer1: "", answer2: "", rating: null, choice: 0 }, odd.fetchImpl)).toEqual({ ok: true, reply: MINE, poll: null });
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
    expect(await sendAskNamed(REPLY, true, f.fetchImpl)).toEqual({ ok: true, reply: { ...MINE, status: "accepted", named: true }, poll: null });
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
    // The answer is the visitor's own reply and, for a vote, how the poll
    // stands; nothing else of the ask.
    const reply = code("me/ask-reply/route.ts");
    expect(reply).toContain("return NextResponse.json({ data: { reply: result.data.reply, poll: result.data.poll ?? null } }, { status: 201, headers: NO_STORE });");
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

  it("gives a card only what a card needs: the pop-up, its form and the share arrive when they are used", () => {
    // Home, Help wanted and every product page download the card.
    for (const file of ["help/help-card.tsx", "help/ballot.tsx", "help/help-draft.ts", "help/help-resume.tsx"]) {
      const source = code(file);
      expect([file, /from "[^"]*\/(ask-reply-view|ask-mine|help-dialog|helped-share|ask-form|share-dialog)"/.test(source)]).toEqual([file, false]);
      expect([file, /\b(ASK_TEMPLATES|readAskInput|readAskReplyInput|askShareText|askShareLinks)\b/.test(source)]).toEqual([file, false]);
    }
    // The view module every one of them reads holds no step and no share rule.
    expect(code("[slug]/asks/asks-view.ts")).not.toMatch(/askTrack|askShareable|askCredited/);
    expect(code("help/help-view.ts")).not.toMatch(/askTrack|askShareable|askCredited/);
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
  poll: null,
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

  it("keeps a poll's choices, which is what makes the ask a poll", () => {
    // The form sends `pollChoices` (`askRequestOf`); core makes a poll of the
    // ask only when they arrive.
    const act = readAskAct({ intent: "create", title: "How should it be priced?", tag: "product", pollChoices: ["Monthly", "Yearly"] });
    expect(act).toMatchObject({ intent: "create", body: { pollChoices: ["Monthly", "Yearly"] } });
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
      pollChoices: null,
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

// RD-1 — a poll is an ask answered by picking one of a few choices.
describe("the ask form makes a poll", () => {
  const POLL = { ...EMPTY_ASK, title: "How should it be priced?", tag: "product" as const, pollChoices: "Monthly\nYearly" };

  it("offers Save only for choices core would take, and says what is wrong in the contract's words", () => {
    expect(canSaveAsk(POLL)).toBe(true);
    expect(pollChoicesProblem("Monthly\nYearly")).toBeNull();
    // Blank lines are not choices.
    expect(pollChoicesProblem("\n Monthly \n\nYearly\n")).toBeNull();
    for (const [text, problem] of [
      ["", "2 to 6 choices"],
      ["  \n ", "2 to 6 choices"],
      ["Monthly", "2 to 6 choices"],
      [Array.from({ length: POLL_CHOICES_MAX + 1 }, (_, index) => `Choice ${index}`).join("\n"), "2 to 6 choices"],
      ["Monthly\nmonthly", "Two choices read the same"],
      [`Monthly\n${"x".repeat(POLL_CHOICE_MAX + 1)}`, `Each choice is at most ${POLL_CHOICE_MAX} characters`],
    ] as const) {
      expect([text, pollChoicesProblem(text)]).toEqual([text, problem]);
      expect([text, canSaveAsk({ ...POLL, pollChoices: text })]).toEqual([text, false]);
    }
    // The title and the tag are asked for as they are of any ask; a number of
    // people is not, because everybody may vote.
    expect(canSaveAsk({ ...POLL, title: " " })).toBe(false);
    expect(canSaveAsk({ ...POLL, tag: "" })).toBe(false);
    expect(canSaveAsk({ ...POLL, slots: "many" })).toBe(true);
  });

  it("sends the choices trimmed, to everybody, with no rating and no number of people", () => {
    const body = askRequestOf({ ...POLL, pollChoices: " Monthly \n\nYearly\n", audience: "one", asksRating: true, slots: "8", prompt1: "Which one?" });
    expect(body).toMatchObject({ pollChoices: ["Monthly", "Yearly"], audience: "anyone", asksRating: false, prompt1: "Which one?" });
    expect("slots" in body).toBe(false);
  });

  it("starts an edit from the choices as they stand, and a template takes the poll off", () => {
    const poll = askValuesOf({ ...CREW_ASK, poll: { choices: ["Monthly", "Yearly"], votes: 3 } });
    expect(poll.pollChoices).toBe("Monthly\nYearly");
    expect(askRequestOf(poll).pollChoices).toEqual(["Monthly", "Yearly"]);
    expect(askValuesOf(CREW_ASK).pollChoices).toBeNull();
    expect(applyAskTemplate(POLL, ASK_TEMPLATES[0]!).pollChoices).toBeNull();
    // Turned off, it is an ask again.
    expect(askRequestOf({ ...POLL, pollChoices: null })).toMatchObject({ pollChoices: null, slots: expect.any(Number) });
  });

  it("holds the choices still once somebody has voted, and says why", () => {
    const form = code("[slug]/maker/ask-dialogs.tsx");
    expect(form).toContain("const votes = ask?.poll?.votes ?? 0;");
    expect(form).toContain("readOnly={votes > 0}");
    expect(form).toContain("disabled={votes > 0}");
    expect(form).toContain("Somebody has voted, so the choices stay as they are.");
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
