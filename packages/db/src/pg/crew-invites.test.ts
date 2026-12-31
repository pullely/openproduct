// Joining and leaving a crew on openproduct itself (2390), against a live
// engine: the statements are where every rule about who joins is kept.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";

import { asUuid } from "../ids.js";

import { ACTOR, ADMIN, NOW, ORG, PROFILE, PROFILE_TWO, PROJECT_TWO, db, repo, seedDraft, seedPublished, usePgEngine } from "./harness.js";

usePgEngine();

const UP = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), "../migrations/2390_openproduct_crew_invites/up.sql"),
  "utf-8",
);

const ADA = "usr_0000000000000000000000000000ada0";
const BOB = "usr_0000000000000000000000000000bob0";
const SEAT = asUuid("aaaaaaaa-0000-4000-8000-000000000001");
const SEAT_TWO = asUuid("aaaaaaaa-0000-4000-8000-000000000002");
const LATER = "2026-08-18T12:00:00.001Z";
const GRANT = { doorRef: "tok_door", grantedBy: ADMIN, grantedAt: NOW, workspaceVisibility: "public" } as const;

let n = 0;
const nextId = () => asUuid(`bbbbbbbb-0000-4000-8000-${String(++n).padStart(12, "0")}`);

const invite = (subjectId = ADA, handle = "ada", over: { profileId?: typeof PROFILE; at?: string; perDay?: number } = {}) =>
  repo.inviteToCrew({ profileId: PROFILE, subjectId, handle, invitedBy: ACTOR, at: NOW, perDay: 30, ...over });
const ask = (subjectId = ADA, openingId = SEAT) => repo.requestSeat({ id: nextId(), subjectId, openingId, at: NOW });

async function count(table: string): Promise<number> {
  const res = await db.query<{ n: string | number }>(`SELECT count(*) AS n FROM openproduct.${table}`);
  return Number(res.rows[0]!.n);
}
async function application(subjectId = ADA, openingId = SEAT) {
  const res = await db.query<{ id: string; status: string; jr_request_ref: string | null }>(
    `SELECT id, status, jr_request_ref FROM openproduct.applications WHERE subject_id = $1 AND role_opening_id = $2`,
    [subjectId, openingId],
  );
  return res.rows[0] ?? null;
}
async function crewRow(subjectId: string) {
  const res = await db.query(
    `SELECT role, source, added_by, locked FROM openproduct.listing_maintainers WHERE profile_id = $1 AND subject_id = $2`,
    [PROFILE, subjectId],
  );
  return res.rows[0] ?? null;
}

describe("inviting", () => {
  beforeEach(async () => {
    await seedDraft();
  });

  it("holds one open invite for a person, seen by them and by the product", async () => {
    expect(await invite()).toBe("invited");
    expect(await invite()).toBe("waiting");
    expect(await repo.listCrewInvites(PROFILE)).toEqual([{ handle: "ada", invitedAt: NOW }]);
    // On a draft too: they still have to be able to answer.
    expect(await repo.listCrewInvitesFor(ADA)).toEqual([
      { slug: "acme-thing", tagline: "A thing, built in the open", invitedAt: NOW },
    ]);
    expect(await repo.listCrewInvitesFor(BOB)).toEqual([]);
  });

  it("puts nobody on the crew, and names nobody in public, until they accept", async () => {
    await invite();
    expect(await repo.getListingRole(PROFILE, ADA)).toBeNull();
    expect(await count("product_people")).toBe(0);
  });

  it("refuses somebody who is on the crew already", async () => {
    expect(await invite(ACTOR, "lead-handle")).toBe("on_crew");
    expect(await count("crew_invites")).toBe(0);
  });

  it("counts the day's invites from the audit log, so one taken back still counts", async () => {
    const sent = (at: string) =>
      repo.appendAudit({
        id: nextId(), orgId: ORG, profileId: PROFILE, actorType: "user", actorId: ACTOR,
        type: "openproduct.crew.invited", description: "x", requestId: "req_1", occurredAt: at,
      });
    await invite(ADA, "ada", { perDay: 1 });
    await sent(NOW);
    // The one that is there already is still "waiting", not refused.
    expect(await invite(ADA, "ada", { perDay: 1 })).toBe("waiting");
    await repo.withdrawCrewInvite(PROFILE, "ada");
    expect(await invite(BOB, "bob", { perDay: 1 })).toBe("too_many");
    expect(await count("crew_invites")).toBe(0);
    // A day later there is room again.
    expect(await invite(BOB, "bob", { perDay: 1, at: LATER })).toBe("invited");
  });
});

describe("answering an invite", () => {
  beforeEach(async () => {
    await seedDraft();
    await invite();
  });

  it("joins as a Member, by the invite, once", async () => {
    expect(await repo.acceptCrewInvite(PROFILE, ADA, NOW)).toBe("joined");
    expect(await crewRow(ADA)).toEqual({ role: "member", source: "invite", added_by: ACTOR, locked: false });
    expect(await count("crew_invites")).toBe(0);
    expect(await repo.acceptCrewInvite(PROFILE, ADA, NOW)).toBe("on_crew");
    // Joining is not agreeing to be shown.
    expect(await count("product_people")).toBe(0);
  });

  it("leaves nothing after a no, and nothing to answer again", async () => {
    expect(await repo.declineCrewInvite(PROFILE, ADA)).toBe(true);
    expect(await count("crew_invites")).toBe(0);
    expect(await repo.declineCrewInvite(PROFILE, ADA)).toBe(false);
    expect(await repo.acceptCrewInvite(PROFILE, ADA, NOW)).toBe("absent");
    expect(await repo.getListingRole(PROFILE, ADA)).toBeNull();
  });

  it("cannot be accepted once it was taken back, or by anybody else", async () => {
    expect(await repo.acceptCrewInvite(PROFILE, BOB, NOW)).toBe("absent");
    expect(await repo.withdrawCrewInvite(PROFILE, "ada")).toBe(true);
    expect(await repo.withdrawCrewInvite(PROFILE, "ada")).toBe(false);
    expect(await repo.acceptCrewInvite(PROFILE, ADA, NOW)).toBe("absent");
    expect(await repo.getListingRole(PROFILE, ADA)).toBeNull();
  });

  it("never lowers a role somebody got in the meantime", async () => {
    await repo.addListingMaintainer(PROFILE, ADA, "lead", ACTOR);
    expect(await repo.acceptCrewInvite(PROFILE, ADA, NOW)).toBe("on_crew");
    expect(await repo.getListingRole(PROFILE, ADA)).toBe("lead");
    expect(await count("crew_invites")).toBe(0);
  });
});

describe("asking for a seat", () => {
  beforeEach(async () => {
    await seedPublished();
    await repo.upsertRoleOpening({ id: SEAT, profileId: PROFILE, title: "Designer" });
    await repo.upsertContributor({ subjectId: ADA, displayName: "Ada" });
  });

  it("waits for this crew, once, and shows up where requests already do", async () => {
    const asked = await ask();
    expect(asked).toMatchObject({ outcome: "requested", profileId: PROFILE, slug: "acme-thing" });
    expect(await ask()).toEqual({ outcome: "waiting", slug: "acme-thing" });
    expect(await application()).toMatchObject({ status: "pending", jr_request_ref: null });
    expect(await repo.listPendingApplicationsForProfile(PROFILE)).toMatchObject([
      { openingTitle: "Designer", jrRequestRef: null, requesterName: "Ada" },
    ]);
    expect(await repo.listPendingApplicationOpenings(ADA, [SEAT])).toEqual([SEAT]);
  });

  it("refuses a person with no name, somebody on the crew, and a seat that is not open to them", async () => {
    expect(await ask(BOB)).toEqual({ outcome: "no_name" });
    await repo.upsertContributor({ subjectId: BOB, displayName: "  " });
    expect(await ask(BOB)).toEqual({ outcome: "no_name" });
    await repo.upsertContributor({ subjectId: ACTOR, displayName: "Lead" });
    expect(await ask(ACTOR)).toEqual({ outcome: "on_crew" });
    expect(await ask(ADA, SEAT_TWO)).toEqual({ outcome: "absent" });
    await repo.upsertRoleOpening({ id: SEAT, profileId: PROFILE, title: "Designer", status: "filled" });
    expect(await ask()).toEqual({ outcome: "absent" });
    expect(await count("applications")).toBe(0);
  });

  it("says nothing about a seat on a draft", async () => {
    await seedDraft(PROFILE_TWO, PROJECT_TWO, "second-thing");
    await repo.upsertRoleOpening({ id: SEAT_TWO, profileId: PROFILE_TWO, title: "Writer" });
    expect(await ask(ADA, SEAT_TWO)).toEqual({ outcome: "absent" });
  });

  it("may be taken back while it waits, and asked again", async () => {
    await ask();
    const first = (await application())!.id;
    expect(await repo.withdrawSeatRequest(BOB, SEAT)).toBe(false);
    expect(await repo.withdrawSeatRequest(ADA, SEAT)).toBe(true);
    expect(await repo.withdrawSeatRequest(ADA, SEAT)).toBe(false);
    expect(await repo.decideSeatRequest({ profileId: PROFILE, applicationId: asUuid(first), status: "approved", decidedBy: ACTOR, at: NOW })).toEqual({ outcome: "answered" });
    expect(await repo.getListingRole(PROFILE, ADA)).toBeNull();
    // The same row, so the crew is not told a second time.
    expect(await ask()).toMatchObject({ outcome: "requested", applicationId: first });
  });
});

describe("answering a request for a seat", () => {
  let id = SEAT;
  const decide = (status: "approved" | "denied", profileId = PROFILE) =>
    repo.decideSeatRequest({ profileId, applicationId: id, status, decidedBy: ACTOR, at: NOW });

  beforeEach(async () => {
    await seedPublished();
    await repo.upsertRoleOpening({ id: SEAT, profileId: PROFILE, title: "Designer" });
    await repo.upsertContributor({ subjectId: ADA, displayName: "Ada" });
    await ask();
    id = asUuid((await application())!.id);
  });

  it("an acceptance joins them as a Member in the same act, and a second answer does nothing", async () => {
    expect(await decide("approved")).toEqual({ outcome: "decided", subjectId: ADA, openingTitle: "Designer", joined: true });
    expect(await crewRow(ADA)).toEqual({ role: "member", source: "seat", added_by: ACTOR, locked: false });
    expect(await decide("denied")).toEqual({ outcome: "answered" });
    expect(await application()).toMatchObject({ status: "approved" });
    expect(await repo.getListingRole(PROFILE, ADA)).toBe("member");
  });

  it("a decline adds nobody and is the answer for this seat, but an invite still reaches them", async () => {
    expect(await decide("denied")).toMatchObject({ outcome: "decided", joined: false });
    expect(await repo.getListingRole(PROFILE, ADA)).toBeNull();
    expect(await ask()).toEqual({ outcome: "declined" });
    expect(await application()).toMatchObject({ status: "denied" });
    expect(await invite()).toBe("invited");
    expect(await repo.acceptCrewInvite(PROFILE, ADA, NOW)).toBe("joined");
    expect(await application()).toMatchObject({ status: "denied" });
  });

  it("is not another product's to answer", async () => {
    await seedDraft(PROFILE_TWO, PROJECT_TWO, "second-thing");
    expect(await decide("approved", PROFILE_TWO)).toEqual({ outcome: "absent" });
    expect(await application()).toMatchObject({ status: "pending" });
  });

  it("leaves a request that Orunbase decides to Orunbase", async () => {
    await repo.recordApplication({ id: nextId(), subjectId: ADA, profileId: PROFILE, roleOpeningId: SEAT, jrRequestRef: "jr_1" });
    expect(await decide("approved")).toEqual({ outcome: "absent" });
    expect(await repo.withdrawSeatRequest(ADA, SEAT)).toBe(false);
    expect(await application()).toMatchObject({ status: "pending", jr_request_ref: "jr_1" });
  });

  it("the invite and the request settle each other", async () => {
    await invite();
    expect(await repo.acceptCrewInvite(PROFILE, ADA, NOW)).toBe("joined");
    expect(await application()).toMatchObject({ status: "approved" });
    expect(await repo.listPendingApplicationsForProfile(PROFILE)).toEqual([]);

    await repo.upsertContributor({ subjectId: BOB, displayName: "Bob" });
    await ask(BOB);
    await invite(BOB, "bob");
    id = asUuid((await application(BOB))!.id);
    await decide("approved");
    expect(await repo.listCrewInvitesFor(BOB)).toEqual([]);
  });
});

describe("a product with an Orunbase link", () => {
  // The link's row, and the grant the code before 2360 wrote: either is a link.
  const ways: Array<[string, () => Promise<unknown>]> = [
    ["the link", () => repo.setProfileLinkGrant(PROFILE, GRANT)],
    ["only the old grant", () => db.query(`UPDATE openproduct.profiles SET link_grant = $1::jsonb WHERE id = $2`, [JSON.stringify(GRANT), PROFILE])],
  ];
  for (const [name, link] of ways) {
    it(`with ${name}: nothing here changes its crew`, async () => {
      await seedPublished();
      await repo.upsertRoleOpening({ id: SEAT, profileId: PROFILE, title: "Designer" });
      await repo.upsertContributor({ subjectId: ADA, displayName: "Ada" });
      await repo.addListingMaintainer(PROFILE, BOB, "member", ACTOR);
      await invite();
      await ask();
      const id = asUuid((await application())!.id);
      await link();

      expect(await invite("usr_cy", "cy")).toBe("linked");
      expect(await repo.acceptCrewInvite(PROFILE, ADA, NOW)).toBe("linked");
      expect(await repo.decideSeatRequest({ profileId: PROFILE, applicationId: id, status: "approved", decidedBy: ACTOR, at: NOW })).toEqual({ outcome: "linked" });
      expect(await ask()).toEqual({ outcome: "linked" });
      expect(await repo.removeFromCrew(PROFILE, BOB, BOB, NOW)).toBe("linked");
      expect(await repo.getListingRole(PROFILE, ADA)).toBeNull();
      expect(await repo.getListingRole(PROFILE, BOB)).toBe("member");
      // What was left open can still be cleared away, by either side.
      expect(await repo.listCrewInvitesFor(ADA)).toEqual([]);
      expect(await repo.withdrawCrewInvite(PROFILE, "ada")).toBe(true);
      expect(await repo.withdrawSeatRequest(ADA, SEAT)).toBe(true);
    });
  }
});

describe("leaving a crew", () => {
  beforeEach(async () => {
    await seedDraft();
    await repo.addListingMaintainer(PROFILE, ADA, "member", ACTOR);
  });

  it("takes the person off, and ends their place on the public roster", async () => {
    await repo.inviteToRoster({ profileId: PROFILE, subjectId: ADA, roleLabel: null, invitedBy: ACTOR, at: NOW });
    await repo.confirmRosterEdge(PROFILE, ADA, NOW);
    expect(await repo.removeFromCrew(PROFILE, ADA, ACTOR, LATER)).toBe("removed");
    expect(await repo.getListingRole(PROFILE, ADA)).toBeNull();
    expect(await repo.getRosterEdge(PROFILE, ADA)).toMatchObject({ state: "retired", retiredAt: LATER });
    expect(await repo.removeFromCrew(PROFILE, ADA, ACTOR, LATER)).toBe("absent");
  });

  it("never the last Lead, by anybody", async () => {
    expect(await repo.removeFromCrew(PROFILE, ACTOR, ACTOR, NOW)).toBe("last_lead");
    await repo.setCrewRole(PROFILE, ADA, "lead");
    expect(await repo.removeFromCrew(PROFILE, ACTOR, ACTOR, NOW)).toBe("removed");
    expect(await repo.removeFromCrew(PROFILE, ADA, ADA, NOW)).toBe("last_lead");
    expect(await repo.getListingRole(PROFILE, ADA)).toBe("lead");
  });

  it("not a Lead whose role is locked", async () => {
    await db.query(
      `INSERT INTO openproduct.listing_maintainers (profile_id, subject_id, role, source, locked, added_by) VALUES ($1, $2, 'lead', 'orunbase', true, $2)`,
      [PROFILE, BOB],
    );
    expect(await repo.removeFromCrew(PROFILE, BOB, ACTOR, NOW)).toBe("locked");
  });
});

describe("the row's life", () => {
  it("goes with the person it is for, and stands when the sender leaves", async () => {
    await seedDraft();
    await invite();
    await invite(BOB, "bob");
    expect((await repo.exportSubject(ADA, NOW)).tables.crew_invites).toEqual([
      expect.objectContaining({ subject_id: ADA, handle: "ada" }),
    ]);
    // What is exported does not say who sent it.
    expect(JSON.stringify((await repo.exportSubject(ADA, NOW)).tables.crew_invites)).not.toContain(ACTOR);
    await repo.eraseSubject(ADA, NOW);
    expect(await repo.listCrewInvites(PROFILE)).toEqual([{ handle: "bob", invitedAt: NOW }]);
    await repo.eraseSubject(ACTOR, NOW);
    expect(await repo.acceptCrewInvite(PROFILE, BOB, NOW)).toBe("joined");
    expect(await crewRow(BOB)).toMatchObject({ added_by: "usr_gone" });
  });

  it("goes with the listing", async () => {
    await seedDraft();
    await invite();
    await db.query(`DELETE FROM openproduct.profiles WHERE id = $1`, [PROFILE]);
    expect(await count("crew_invites")).toBe(0);
  });

  it("the migration runs twice and keeps every earlier kind", async () => {
    await db.exec(UP);
    for (const kind of ["rank.first", "ask.thanked", "crew.invite", "crew.request", "crew.answer"] as const) {
      expect(
        await repo.writeNotification({ id: nextId(), subjectId: ADA, kind, eventKey: kind, targetKind: "listing", targetRef: "acme-thing" }),
      ).toBe(true);
    }
  });
});
