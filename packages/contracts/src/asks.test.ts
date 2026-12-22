// Asks (AK-1): the vocabulary, the limits, what a caller's body reads as,
// the floor under a public count, and the share that never carries a reply.

import { describe, expect, it } from "vitest";

import {
  ASK_ANSWER_MAX,
  ASK_DECISION_STATUS,
  ASK_DEFAULT_HELPER_GETS,
  ASK_ID_RE,
  ASK_SLOTS_DEFAULT,
  ASK_SLOTS_MAX,
  ASK_TAGS,
  ASK_TAG_COVERS,
  ASK_TAG_LABELS,
  ASK_TITLE_MAX,
  CREW_ASK_KEYS,
  CREW_ASK_REPLY_KEYS,
  MY_ASK_REPLY_KEYS,
  OVERLAY_ASK_IDS_MAX,
  PUBLIC_ASK_KEYS,
  PUBLIC_HELPED_KEYS,
  askAudienceLine,
  askCountLine,
  askCountShort,
  askTimeDisc,
  asksLabel,
  chooseAskReplyCount,
  crewAskRepliesLabel,
  crewAskReplyLine,
  isAskDecision,
  isAskTag,
  myAskReplyLabel,
  myAskReplyLine,
  parseOverlayAskIds,
} from "./asks.js";
import { readAskInput, readAskReplyInput } from "./ask-input.js";
import { askShareLinks, askShareText } from "./ask-share.js";
import { ASK_TEMPLATES } from "./ask-templates.js";
import { DEMAND_FLOOR } from "./demand.js";
import { ME_OVERLAY_KEYS } from "./overlay.js";
import { PUBLIC_PROFILE_KEYS } from "./index.js";

const id = (n: number) => `ask_${String(n).padStart(32, "0")}`;

describe("the vocabulary", () => {
  it("has five tags, each with a label and what it covers", () => {
    expect(ASK_TAGS).toEqual(["product", "build", "test", "grow", "advise"]);
    for (const tag of ASK_TAGS) {
      expect(ASK_TAG_LABELS[tag]).toMatch(/^[A-Z][a-z]+$/);
      expect(ASK_TAG_COVERS[tag].length).toBeGreaterThan(10);
      expect(isAskTag(tag)).toBe(true);
    }
    expect(isAskTag("design")).toBe(false);
    expect(isAskTag(null)).toBe(false);
  });

  it("maps each decision to the state it leaves a reply in", () => {
    expect(ASK_DECISION_STATUS).toEqual({ accept: "accepted", thank: "thanked", pass: "passed" });
    expect(isAskDecision("accept")).toBe(true);
    expect(isAskDecision("accepted")).toBe(false);
  });

  it("pins every wire shape's keys, sorted", () => {
    for (const keys of [PUBLIC_ASK_KEYS, PUBLIC_HELPED_KEYS, CREW_ASK_KEYS, CREW_ASK_REPLY_KEYS, MY_ASK_REPLY_KEYS]) {
      expect([...keys]).toEqual([...keys].sort());
    }
    // A reply's words are in the crew's shape and in no public one.
    expect(CREW_ASK_REPLY_KEYS).toContain("answer1");
    for (const key of ["answer1", "answer2", "rating", "subjectId"]) {
      expect(PUBLIC_ASK_KEYS).not.toContain(key);
      expect(PUBLIC_HELPED_KEYS).not.toContain(key);
    }
    expect(CREW_ASK_REPLY_KEYS).not.toContain("subjectId");
  });

  it("is on the public product document and the overlay by name", () => {
    expect(PUBLIC_PROFILE_KEYS).toContain("asks");
    expect(PUBLIC_PROFILE_KEYS).toContain("helped");
    expect([...PUBLIC_PROFILE_KEYS]).toEqual([...PUBLIC_PROFILE_KEYS].sort());
    expect(ME_OVERLAY_KEYS).toContain("askReplies");
  });
});

describe("the templates", () => {
  it("each reads as a valid ask once it has a title", () => {
    expect(ASK_TEMPLATES.map((t) => t.id)).toEqual(["try", "expert", "would-use", "epic", "copy", "seo", "launch", "blank"]);
    for (const template of ASK_TEMPLATES) {
      const read = readAskInput({ ...template, template: template.id, title: template.title || "Something" });
      expect(read.ok).toBe(true);
      if (read.ok) {
        expect(read.value.prompt1).toBe(template.prompt1);
        expect(read.value.asksRating).toBe(template.asksRating);
        expect(read.value.slots).toBe(template.audience === "one" ? 1 : ASK_SLOTS_DEFAULT);
      }
    }
  });
});

describe("readAskInput", () => {
  const base = { title: "Review the landing page copy", tag: "grow" };

  it("fills what the maker left out", () => {
    const read = readAskInput(base);
    expect(read).toEqual({
      ok: true,
      value: {
        title: "Review the landing page copy",
        tag: "grow",
        timeLabel: null,
        description: null,
        crewGets: null,
        helperGets: ASK_DEFAULT_HELPER_GETS,
        audience: "anyone",
        slots: ASK_SLOTS_DEFAULT,
        prompt1: "What did you do?",
        prompt2: "Anything the crew should know?",
        asksRating: false,
        creditLine: "Review the landing page copy",
      },
    });
  });

  it("gives an ask for one person one slot, its own questions and no rating", () => {
    const read = readAskInput({ ...base, audience: "one", slots: 7, template: "try" });
    expect(read.ok && read.value).toMatchObject({ audience: "one", slots: 1, prompt1: "How would you approach it?", asksRating: false });
  });

  it("keeps the maker's own questions over a template's, and lets a second question be dropped", () => {
    const read = readAskInput({ ...base, template: "copy", prompt1: "What stopped you?", prompt2: null });
    expect(read.ok && read.value).toMatchObject({ prompt1: "What stopped you?", prompt2: null });
  });

  it("refuses a missing or long title, an unknown tag or audience, and slots out of range", () => {
    expect(readAskInput({ tag: "grow" })).toEqual({ ok: false, fields: { title: [`1–${ASK_TITLE_MAX} characters`] } });
    const long = readAskInput({ ...base, title: "x".repeat(ASK_TITLE_MAX + 1) });
    expect(long.ok).toBe(false);
    const read = readAskInput({ title: "T", tag: "design", audience: "team", slots: ASK_SLOTS_MAX + 1 });
    expect(read.ok).toBe(false);
    if (!read.ok) expect(Object.keys(read.fields).sort()).toEqual(["audience", "slots", "tag"]);
    const slots = readAskInput({ ...base, slots: 0 });
    expect(slots.ok ? null : slots.fields.slots).toEqual([`1–${ASK_SLOTS_MAX}`]);
  });

  it("trims, and treats an empty line as absent", () => {
    const read = readAskInput({ ...base, title: "  Review it  ", timeLabel: "   ", crewGets: " A list " });
    expect(read.ok && read.value).toMatchObject({ title: "Review it", timeLabel: null, crewGets: "A list" });
  });
});

describe("readAskReplyInput", () => {
  it("needs the first answer, and reads a rating only where the ask asks for one", () => {
    expect(readAskReplyInput({}, { asksRating: true })).toEqual({ ok: false, fields: { answer1: [`1–${ASK_ANSWER_MAX} characters`] } });
    expect(readAskReplyInput({ answer1: " Did it ", answer2: "", rating: "yes" }, { asksRating: true })).toEqual({
      ok: true,
      value: { answer1: "Did it", answer2: null, rating: "yes", choice: null },
    });
    expect(readAskReplyInput({ answer1: "Did it", rating: "yes" }, { asksRating: false })).toEqual({
      ok: true,
      value: { answer1: "Did it", answer2: null, rating: null, choice: null },
    });
    const bad = readAskReplyInput({ answer1: "Did it", rating: "definitely" }, { asksRating: true });
    expect(bad.ok).toBe(false);
    const long = readAskReplyInput({ answer1: "x", answer2: "y".repeat(ASK_ANSWER_MAX + 1) }, { asksRating: false });
    expect(long.ok).toBe(false);
  });
});

describe("how many answered, floored", () => {
  it("says a number only at the floor", () => {
    expect(chooseAskReplyCount(0)).toEqual({ kind: "open" });
    expect(chooseAskReplyCount(DEMAND_FLOOR - 1)).toEqual({ kind: "open" });
    expect(chooseAskReplyCount(DEMAND_FLOOR)).toEqual({ kind: "counted", replies: DEMAND_FLOOR });
    expect(chooseAskReplyCount(-4)).toEqual({ kind: "open" });
  });

  it("writes the fact short and long, for anyone and for one person", () => {
    const anyone = { audience: "anyone" as const, slots: 10 };
    expect(askCountShort({ ...anyone, replies: { kind: "open" } })).toBe("10 spots");
    expect(askCountLine({ ...anyone, replies: { kind: "open" } })).toBe("Up to 10 people");
    expect(askCountShort({ ...anyone, replies: { kind: "counted", replies: 4 } })).toBe("4/10");
    expect(askCountLine({ ...anyone, replies: { kind: "counted", replies: 4 } })).toBe("4 of 10 answered");
    const one = { audience: "one" as const, slots: 1 };
    expect(askCountShort({ ...one, replies: { kind: "open" } })).toBeNull();
    expect(askCountShort({ ...one, replies: { kind: "counted", replies: 3 } })).toBe("3 offers");
  });
});

describe("the small words", () => {
  it("writes the time disc, the audience and the count", () => {
    expect(askTimeDisc("About 20 min")).toBe("20m");
    expect(askTimeDisc("About an hour")).toBe("1h");
    expect(askTimeDisc("About 2 days")).toBe("2d");
    expect(askTimeDisc("About a week")).toBe("1w");
    expect(askTimeDisc(null)).toBe("?");
    expect(askAudienceLine("anyone")).toBe("Open to anyone");
    expect(askAudienceLine("one")).toBe("One person, the crew picks");
    expect(asksLabel(1)).toBe("1 ask");
    expect(asksLabel(3)).toBe("3 asks");
  });

  it("says where a helper's own reply stands", () => {
    expect(myAskReplyLabel({ status: "new" }, "anyone")).toBe("Sent");
    expect(myAskReplyLabel({ status: "new" }, "one")).toBe("Offered");
    expect(myAskReplyLabel({ status: "accepted" }, "anyone")).toBe("Accepted");
    expect(myAskReplyLine({ status: "accepted", named: null })).toMatch(/Show your name/);
    expect(myAskReplyLine({ status: "accepted", named: true })).toMatch(/named under Helped/);
    expect(myAskReplyLine({ status: "passed", named: null })).toMatch(/Nothing is shown publicly/);
  });

  it("says where a reply stands to the crew", () => {
    expect(crewAskReplyLine({ status: "new", named: null })).toBeNull();
    expect(crewAskReplyLine({ status: "accepted", named: null })).toMatch(/Waiting/);
    expect(crewAskReplyLine({ status: "accepted", named: false })).toMatch(/stay private/);
    expect(crewAskRepliesLabel({ replyCount: 0, newReplyCount: 0 })).toBe("No replies yet");
    expect(crewAskRepliesLabel({ replyCount: 4, newReplyCount: 2 })).toBe("2 new replies");
    expect(crewAskRepliesLabel({ replyCount: 4, newReplyCount: 0 })).toBe("4 replies");
  });
});

describe("the overlay's ask ids", () => {
  it("keeps well-formed ids, once each, up to the bound", () => {
    expect(parseOverlayAskIds(null)).toEqual([]);
    expect(parseOverlayAskIds(`${id(1)}, ${id(1)},opr_123,${id(2)},ask_XYZ`)).toEqual([id(1), id(2)]);
    expect(ASK_ID_RE.test(id(1))).toBe(true);
    const many = Array.from({ length: OVERLAY_ASK_IDS_MAX + 5 }, (_, n) => id(n)).join(",");
    expect(parseOverlayAskIds(many)).toHaveLength(OVERLAY_ASK_IDS_MAX);
  });
});

describe("sharing", () => {
  const url = "https://openproduct.live/acme";

  it("says they helped, with the product and its address, before any credit", () => {
    const text = askShareText({ slug: "acme", tagline: "A queue for small teams.", tag: "test", url });
    expect(text).toBe(
      `I just helped test acme, a queue for small teams.\n\nIt is being built in the open, and anyone can help:\n${url}\n\n#buildinpublic`,
    );
    expect(askShareText({ slug: "acme", tagline: null, tag: "advise", url })).toMatch(/^I just advised acme\./);
  });

  it("names the product by its tagline's first clause, so the post stays one sentence", () => {
    const first = (tagline: string) => askShareText({ slug: "acme", tagline, tag: "grow", url }).split("\n")[0];
    expect(first("A public directory of open builds: products made in public, with their code.")).toBe(
      "I just helped grow acme, a public directory of open builds.",
    );
    expect(first("The fastest queue. Really.")).toBe("I just helped grow acme, the fastest queue.");
    // A name is left as it was written.
    expect(first("Postgres backups for small teams")).toBe("I just helped grow acme, Postgres backups for small teams.");
    expect(first("   ")).toBe("I just helped grow acme.");
  });

  it("says credited contributor only when given a credit", () => {
    const text = askShareText({ slug: "acme", tagline: null, tag: "test", url, credited: { creditLine: "Tried the importer." } });
    expect(text).toMatch(/^I am now a credited contributor to acme\.\n\nWhat I helped with: Tried the importer\.\n\n/);
  });

  it("puts the whole post in each composer's address", () => {
    const text = askShareText({ slug: "acme", tagline: null, tag: "grow", url });
    const links = askShareLinks(text);
    expect(links.linkedin).toBe(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`);
    expect(links.x).toBe(`https://x.com/intent/post?text=${encodeURIComponent(text)}`);
    expect(decodeURIComponent(links.x)).toContain(url);
  });
});
