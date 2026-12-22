import { describe, expect, it } from "vitest";

import { readAskInput, readAskReplyInput } from "./ask-input.js";
import { HELP_ITEM_KEYS, helpCensus, helpItemPath, helpMinutes, isHelpId } from "./help.js";
import { decodeHomeFeedCursor, encodeHomeFeedCursor } from "./home-feed.js";
import { POLL_CHOICE_MAX, pollChoiceOf, pollIntro, pollPercentages, pollVotesLabel, readPollChoices } from "./polls.js";

const CHOICES = ["Two-way email sync", "Reports and dashboards", "A mobile app"];
const ASK = { title: "What next?", tag: "product" };

describe("a poll's choices (RD-1)", () => {
  it("are two to six, short, and different", () => {
    expect(readPollChoices(undefined)).toEqual({ ok: true, choices: null });
    expect(readPollChoices([" One ", "Two", ""])).toEqual({ ok: true, choices: ["One", "Two"] });
    for (const bad of [["One"], ["a", "b", "c", "d", "e", "f", "g"], ["Same", "same"], ["x".repeat(POLL_CHOICE_MAX + 1), "b"], "One, Two"]) {
      expect(readPollChoices(bad).ok).toBe(false);
    }
  });

  it("an ask says it is a poll, says it is not, or says nothing", () => {
    const read = (body: Record<string, unknown>) => readAskInput({ ...ASK, ...body });
    expect(read({ pollChoices: ["One", "Two"] })).toMatchObject({ ok: true, value: { pollChoices: ["One", "Two"] } });
    expect(read({ pollChoices: null })).toMatchObject({ ok: true, value: { pollChoices: null } });
    const silent = read({});
    expect(silent.ok && silent.value.pollChoices).toBeUndefined();
    expect(read({ pollChoices: ["One"] })).toMatchObject({ ok: false, fields: { pollChoices: ["2 to 6 choices"] } });
  });

  it("a vote is a number, the choice's own words, or its letter", () => {
    expect(pollChoiceOf(1, CHOICES)).toBe(1);
    expect(pollChoiceOf("a mobile app", CHOICES)).toBe(2);
    expect(pollChoiceOf("(B)", CHOICES)).toBe(1);
    for (const bad of [3, -1, 1.5, "D", "", null, "Something"]) expect(pollChoiceOf(bad, CHOICES)).toBeNull();
  });

  it("the vote is the answer, stored in words, and the reason stays optional", () => {
    const poll = { asksRating: false, pollChoices: CHOICES };
    expect(readAskReplyInput({ choice: 0 }, poll)).toEqual({ ok: true, value: { answer1: CHOICES[0], answer2: null, rating: null, choice: 0 } });
    expect(readAskReplyInput({ answer1: "Reports and dashboards", answer2: "We live in them" }, poll)).toMatchObject({ value: { choice: 1, answer2: "We live in them" } });
    expect(readAskReplyInput({ answer1: "Both" }, poll)).toMatchObject({ ok: false, fields: { choice: [expect.stringContaining("A mobile app")] } });
    expect(readAskReplyInput({ answer1: "I tried it" }, { asksRating: false })).toMatchObject({ ok: true, value: { choice: null } });
  });

  it("a description that spells the choices out loses them beside a ballot", () => {
    expect(pollIntro("Pick one: (A) email sync, (B) reports, or (C) something else. One line on why is enough.")).toBe("Pick one. One line on why is enough.");
    expect(pollIntro("Pick the one you want most.")).toBe("Pick the one you want most.");
    expect(pollIntro("(A) this or (B) that")).toBeNull();
    expect(pollIntro(null)).toBeNull();
  });

  it("percentages and the count in words", () => {
    expect(pollPercentages([1, 1, 2])).toEqual([25, 25, 50]);
    expect(pollPercentages([0, 0])).toEqual([0, 0]);
    expect([pollVotesLabel(0), pollVotesLabel(1), pollVotesLabel(7)]).toEqual(["No votes yet", "1 vote so far", "7 votes so far"]);
  });
});

describe("a help item (RD-3)", () => {
  it("carries everything its pop-up draws, and nobody's reply", () => {
    expect([...HELP_ITEM_KEYS]).toEqual([...HELP_ITEM_KEYS].sort());
    expect(HELP_ITEM_KEYS.filter((key) => /answer|subject|named/i.test(key))).toEqual([]);
  });

  it("reads how long it takes from the maker's words", () => {
    const minutes = (timeLabel: string | null) => helpMinutes({ kind: "ask", timeLabel });
    expect(["About 20 min", "About an hour", "About 2 days", "10 to 15 min", "A while", null].map(minutes)).toEqual([20, 60, 960, 10, null, null]);
    expect(helpMinutes({ kind: "seat", timeLabel: "2 hours a week" })).toBeNull();
  });

  it("counts a poll as an ask", () => {
    const product = (slug: string) => ({ slug, name: slug, stage: "production" as const, tagline: null, logo: null });
    expect(helpCensus([{ kind: "ask", product: product("a") }, { kind: "poll", product: product("b") }, { kind: "seat", product: product("a") }])).toBe("2 asks and 1 open seat across 2 products");
    expect(helpCensus([])).toBe("Nothing open right now");
  });

  it("has an address of its own", () => {
    const id = `ask_${"0".repeat(32)}`;
    expect(isHelpId(id)).toBe(true);
    expect(isHelpId("ppo_1")).toBe(false);
    expect(helpItemPath("desky", id)).toBe(`/desky/help/${id}`);
  });
});

describe("a position in the home feed (RD-2)", () => {
  it("round trips, and refuses one this feed did not issue", () => {
    const cursor = { at: "2026-12-20T10:00:00.000Z", id: "d0000000-0000-4000-8000-000000000001", offset: 20 };
    expect(decodeHomeFeedCursor(encodeHomeFeedCursor(cursor))).toEqual(cursor);
    for (const bad of ["", "x", encodeHomeFeedCursor({ ...cursor, offset: -1 }), encodeHomeFeedCursor({ ...cursor, id: "x" }), encodeHomeFeedCursor({ ...cursor, offset: 5000 })]) {
      expect(decodeHomeFeedCursor(bad)).toBeNull();
    }
  });
});
