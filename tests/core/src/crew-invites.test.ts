// Joining and leaving a crew on openproduct itself, routed.
//
// The rules about who joins are in the repository's statements and tested
// there. What is pinned here: the whole thing is off unless the switch is
// exactly "true", who may use each door, that a refusal never says a product
// or an invite exists, and what the inbox, the audit log and the product's
// own trail are told.

import {
  CREW_INVITES_PER_DAY,
  CREW_INVITE_KEYS,
  CREW_JOIN_API,
  CREW_JOIN_REFUSALS,
  CREW_LEAVE_REFUSALS,
  MY_CREW_INVITE_KEYS,
} from "@openproduct/contracts";
import type { Env } from "@openproduct-worker/env";
import { route, routeLabel } from "@openproduct-worker/router";

const ORG = "11111111-1111-4111-8111-111111111111";
const PROFILE = "55555555-5555-4555-8555-555555555555";
const REQUEST = "66666666-6666-4666-8666-666666666666";
const OPENING = `opr_${"7".repeat(32)}`;
const LEAD = "usr_000000000000000000000000000lead";
const MAINTAINER = "usr_0000000000000000000000000maint";
const MEMBER = "usr_000000000000000000000000member";
const ADA = "usr_0000000000000000000000000000ada0";
const NOW = "2026-12-31T12:00:00.000Z";

const ROLES: Record<string, string> = { [LEAD]: "lead", [MAINTAINER]: "maintainer", [MEMBER]: "member" };

type Row = Record<string, unknown>;
interface Harness {
  deps: never;
  calls: Array<[string, ...unknown[]]>;
  told: Row[];
  audits: Row[];
  trail: Row[];
  answers: Record<string, unknown>;
}

function harness(answers: Record<string, unknown> = {}): Harness {
  const h: Harness = { deps: null as never, calls: [], told: [], audits: [], trail: [], answers };
  const reply = (name: string, otherwise: unknown) => async (...args: unknown[]) => {
    h.calls.push([name, ...args]);
    return name in answers ? answers[name] : otherwise;
  };
  const repo = {
    getCrewListing: async (slug: string) =>
      slug.toLowerCase() === "acme-thing" ? { id: PROFILE, orgId: ORG, slug: "acme-thing" } : null,
    getListingRole: async (_id: string, subjectId: string) => ROLES[subjectId] ?? null,
    getSubjectsForHandles: async (handles: string[]) => new Map(handles.filter((x) => x === "ada").map((x) => [x, ADA])),
    getTrustLevel: async () => (answers.trust ? { level: answers.trust } : null),
    inviteToCrew: reply("inviteToCrew", "invited"),
    listCrewInvites: reply("listCrewInvites", [{ handle: "ada", invitedAt: NOW, subjectId: ADA }]),
    withdrawCrewInvite: reply("withdrawCrewInvite", true),
    listCrewInvitesFor: reply("listCrewInvitesFor", [{ slug: "acme-thing", tagline: null, invitedAt: NOW, invitedBy: LEAD }]),
    acceptCrewInvite: reply("acceptCrewInvite", "joined"),
    declineCrewInvite: reply("declineCrewInvite", true),
    requestSeat: reply("requestSeat", { outcome: "requested", applicationId: REQUEST, profileId: PROFILE, slug: "acme-thing" }),
    withdrawSeatRequest: reply("withdrawSeatRequest", true),
    decideSeatRequest: reply("decideSeatRequest", { outcome: "decided", subjectId: ADA, openingTitle: "Designer", joined: true }),
    removeFromCrew: reply("removeFromCrew", "removed"),
    listMaintainerSubjects: async () => [LEAD, MAINTAINER, MEMBER],
    writeNotification: async (row: Row) => {
      h.told.push(row);
      return true;
    },
    appendActivity: async (row: Row) => void h.trail.push(row),
    appendAudit: async (row: Row) => void h.audits.push(row),
  };
  h.deps = { repo, now: () => new Date(NOW) } as never;
  return h;
}

const ON = { ENVIRONMENT: "test", OPENPRODUCT_CREW_INVITES: "true" } as Env;

/** Through the address the website will use, as the gateway maps it. */
async function call(h: Harness, method: string, address: string, actor: string | null, body?: unknown, env = ON, type = "user") {
  const res = await route(
    new Request(`https://openproduct.internal${address.replace("/v1/", "/internal/")}`, {
      method,
      headers: {
        "content-type": "application/json",
        ...(actor ? { "x-actor-subject-id": actor, "x-actor-subject-type": type } : {}),
      },
      ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
    }),
    env,
    h.deps,
  );
  const json = (await res.json()) as { data?: Row; error?: { code: string; message: string; details: Row } };
  return { status: res.status, data: json.data ?? {}, error: json.error };
}

const invites = CREW_JOIN_API.invites("acme-thing");
const DOORS: Array<[string, string, string, unknown?]> = [
  ["GET", invites, LEAD],
  ["POST", invites, LEAD, { handle: "ada" }],
  ["DELETE", CREW_JOIN_API.invite("acme-thing", "ada"), LEAD],
  ["DELETE", CREW_JOIN_API.person("acme-thing", MEMBER), LEAD],
  ["PUT", CREW_JOIN_API.seatRequest("acme-thing", REQUEST), LEAD, { answer: "accept" }],
  ["GET", CREW_JOIN_API.mine, ADA],
  ["POST", CREW_JOIN_API.answer("acme-thing", "accept"), ADA],
  ["POST", CREW_JOIN_API.answer("acme-thing", "decline"), ADA],
  ["POST", CREW_JOIN_API.seat(OPENING), ADA],
  ["DELETE", CREW_JOIN_API.seat(OPENING), ADA],
  ["DELETE", CREW_JOIN_API.leave("acme-thing"), MEMBER],
];

describe("the switch", () => {
  it("is off unless it is exactly \"true\": every door is a 404 that asks the database nothing", async () => {
    for (const value of [undefined, "", "1", "TRUE", "false"]) {
      const env = { ENVIRONMENT: "test", ...(value === undefined ? {} : { OPENPRODUCT_CREW_INVITES: value }) } as Env;
      for (const [method, address, actor, body] of DOORS) {
        const h = harness();
        expect([value, method, address, (await call(h, method, address, actor, body, env)).status]).toEqual([value, method, address, 404]);
        expect(h.calls).toEqual([]);
      }
    }
  });

  it("on, every door answers, and only to its own method", async () => {
    for (const [method, address, actor, body] of DOORS) {
      const status = (await call(harness(), method, address, actor, body)).status;
      expect([method, address, status === 200 || status === 201]).toEqual([method, address, true]);
      expect([address, (await call(harness(), "PATCH", address, actor, {})).status]).toEqual([address, 405]);
      expect([address, (await call(harness(), method, address, null, body)).status]).toEqual([address, 401]);
    }
  });
});

describe("who may use the crew's doors", () => {
  const crewDoors = DOORS.slice(0, 5);

  it("a Lead invites and takes people off; a Maintainer answers seats and no more; nobody else at all", async () => {
    for (const [method, address, , body] of crewDoors) {
      const seats = address.includes("/seat-requests/");
      for (const [actor, allowed] of [[MAINTAINER, seats], [MEMBER, false], [ADA, false]] as const) {
        const h = harness();
        const { status } = await call(h, method, address, actor, body);
        expect([method, address, actor, status === 200 || status === 201]).toEqual([method, address, actor, allowed]);
        if (!allowed) expect([status, h.calls, h.told, h.audits]).toEqual([404, [], [], []]);
      }
    }
  });

  it("answers a product that is not there exactly as one that is not theirs", async () => {
    const absent = await call(harness(), "GET", CREW_JOIN_API.invites("nothing-here"), LEAD);
    const notTheirs = await call(harness(), "GET", invites, ADA);
    expect(absent.status).toBe(404);
    expect(absent.error!.message).toBe(notTheirs.error!.message);
  });
});

describe("a Lead invites somebody", () => {
  it("by handle, tells them once per product, and writes down no person", async () => {
    const h = harness();
    const res = await call(h, "POST", invites, LEAD, { handle: " @Ada " });
    expect([res.status, res.data]).toEqual([201, { invite: { handle: "ada" } }]);
    expect(h.calls).toEqual([
      ["inviteToCrew", { profileId: PROFILE, subjectId: ADA, handle: "ada", invitedBy: LEAD, at: NOW, perDay: CREW_INVITES_PER_DAY }],
    ]);
    expect(h.told).toEqual([
      expect.objectContaining({ subjectId: ADA, kind: "crew.invite", actor: null, targetRef: "acme-thing", eventKey: `crew.invite:opp_${PROFILE.replace(/-/g, "")}` }),
    ]);
    // The type is what the day's bound counts.
    expect(h.audits).toEqual([expect.objectContaining({ type: "openproduct.crew.invited", actorId: LEAD, payload: { slug: "acme-thing" } })]);
    expect(JSON.stringify(h.audits)).not.toMatch(/ada0|@?\bada\b/);
  });

  it("twice is one invite, told and audited once", async () => {
    const h = harness({ inviteToCrew: "waiting" });
    expect((await call(h, "POST", invites, LEAD, { handle: "ada" })).status).toBe(200);
    expect([h.told, h.audits]).toEqual([[], []]);
  });

  it("refuses a handle that is nobody's, an address, and a body that is not one", async () => {
    for (const handle of ["nobody", "x", "a b", "", undefined, 7, "ada@example.com"]) {
      const h = harness();
      const res = await call(h, "POST", invites, LEAD, { handle });
      expect([handle, res.status, h.calls]).toEqual([handle, 422, []]);
      expect(JSON.stringify(res.error)).not.toContain("example.com");
    }
    expect((await call(harness(), "POST", invites, LEAD, "[]")).status).toBe(400);
  });

  it("says why it did not: linked, on the crew, or too many today", async () => {
    for (const reason of ["linked", "on_crew", "too_many"] as const) {
      const h = harness({ inviteToCrew: reason });
      const res = await call(h, "POST", invites, LEAD, { handle: "ada" });
      expect([res.status, res.error!.message, res.error!.details.reason]).toEqual([409, CREW_JOIN_REFUSALS[reason], reason]);
      expect([h.told, h.audits]).toEqual([[], []]);
    }
  });

  it("reaches nobody from a restricted account", async () => {
    const h = harness({ trust: "restricted" });
    expect((await call(h, "POST", invites, LEAD, { handle: "ada" })).status).toBe(403);
    expect((await call(h, "POST", CREW_JOIN_API.seat(OPENING), ADA)).status).toBe(403);
    expect([h.calls, h.told]).toEqual([[], []]);
  });

  it("lists the handle and the day, and never the id", async () => {
    const { data } = await call(harness(), "GET", invites, LEAD);
    expect(Object.keys((data.invites as Row[])[0]!).sort()).toEqual([...CREW_INVITE_KEYS]);
  });

  it("takes one back, or answers 404 when there is none", async () => {
    const h = harness();
    expect((await call(h, "DELETE", CREW_JOIN_API.invite("acme-thing", "Ada"), LEAD)).status).toBe(200);
    expect(h.calls).toEqual([["withdrawCrewInvite", PROFILE, "ada"]]);
    expect((await call(harness({ withdrawCrewInvite: false }), "DELETE", CREW_JOIN_API.invite("acme-thing", "ada"), LEAD)).status).toBe(404);
  });
});

describe("the person answers", () => {
  it("reads their own invites, without who sent them", async () => {
    const h = harness();
    const { data } = await call(h, "GET", CREW_JOIN_API.mine, ADA);
    expect(h.calls).toEqual([["listCrewInvitesFor", ADA]]);
    expect(Object.keys((data.invites as Row[])[0]!).sort()).toEqual([...MY_CREW_INVITE_KEYS]);
  });

  it("accepts only for themselves, and nobody is put on the public page", async () => {
    const h = harness();
    const res = await call(h, "POST", CREW_JOIN_API.answer("acme-thing", "accept"), ADA, { subjectId: MEMBER });
    expect([res.status, res.data]).toEqual([200, { joined: true, slug: "acme-thing" }]);
    expect(h.calls).toEqual([["acceptCrewInvite", PROFILE, ADA, NOW]]);
    expect(h.trail).toEqual([]);
    expect(h.audits).toHaveLength(1);
  });

  it("a second accept says they are in and writes nothing", async () => {
    const h = harness({ acceptCrewInvite: "on_crew" });
    expect((await call(h, "POST", CREW_JOIN_API.answer("acme-thing", "accept"), ADA)).status).toBe(200);
    expect(h.audits).toEqual([]);
  });

  it("a no leaves no trace: no audit, no message, no trail", async () => {
    const h = harness();
    expect((await call(h, "POST", CREW_JOIN_API.answer("acme-thing", "decline"), ADA)).status).toBe(200);
    expect([h.audits, h.told, h.trail]).toEqual([[], [], []]);
  });

  it("never invited, taken back and no such product read the same", async () => {
    const texts = new Set<string>();
    for (const answer of ["accept", "decline"] as const) {
      const none = harness({ acceptCrewInvite: "absent", declineCrewInvite: false });
      for (const slug of ["acme-thing", "nothing-here"]) {
        const res = await call(none, "POST", CREW_JOIN_API.answer(slug, answer), ADA);
        expect(res.status).toBe(404);
        texts.add(res.error!.message);
      }
    }
    expect(texts.size).toBe(1);
  });

  it("a credential that is not a person has no side of its own", async () => {
    for (const [method, address] of DOORS.slice(5)) {
      const h = harness();
      expect([address, (await call(h, method, address, "sp_1", undefined, ON, "service_principal")).status]).toEqual([address, 403]);
      expect(h.calls).toEqual([]);
    }
  });
});

describe("a request for a seat", () => {
  it("tells the crew that somebody asked, and not who", async () => {
    const h = harness();
    const res = await call(h, "POST", CREW_JOIN_API.seat(OPENING), ADA);
    expect([res.status, res.data]).toEqual([201, { request: { roleOpeningId: OPENING, status: "pending" }, slug: "acme-thing" }]);
    expect(h.told.map((t) => [t.subjectId, t.kind, t.actor, t.eventKey])).toEqual(
      [LEAD, MAINTAINER, MEMBER].map((id) => [id, "crew.request", null, `crew.request:${REQUEST}`]),
    );
    expect(JSON.stringify(h.told)).not.toContain(ADA);
  });

  it("asked again while it waits, tells nobody", async () => {
    const h = harness({ requestSeat: { outcome: "waiting", slug: "acme-thing" } });
    expect((await call(h, "POST", CREW_JOIN_API.seat(OPENING), ADA)).status).toBe(200);
    expect(h.told).toEqual([]);
  });

  it("says why it did not, and nothing about a seat that is not open to them", async () => {
    for (const reason of ["linked", "on_crew", "declined", "no_name"] as const) {
      const res = await call(harness({ requestSeat: { outcome: reason } }), "POST", CREW_JOIN_API.seat(OPENING), ADA);
      expect([res.status, res.error!.message]).toEqual([409, CREW_JOIN_REFUSALS[reason]]);
    }
    expect((await call(harness({ requestSeat: { outcome: "absent" } }), "POST", CREW_JOIN_API.seat(OPENING), ADA)).status).toBe(404);
    expect((await call(harness(), "POST", CREW_JOIN_API.seat("opr_1"), ADA)).status).toBe(404);
    expect((await call(harness({ withdrawSeatRequest: false }), "DELETE", CREW_JOIN_API.seat(OPENING), ADA)).status).toBe(404);
  });

  const answerIt = CREW_JOIN_API.seatRequest("acme-thing", REQUEST);

  it("accepted: they are told, and the product's trail says a seat was filled", async () => {
    const h = harness();
    const res = await call(h, "PUT", answerIt, MAINTAINER, { answer: "accept" });
    expect(res.data).toEqual({ request: { id: REQUEST, status: "approved" }, joined: true });
    expect(h.calls).toEqual([["decideSeatRequest", { profileId: PROFILE, applicationId: REQUEST, status: "approved", decidedBy: MAINTAINER, at: NOW }]]);
    expect(h.trail).toEqual([expect.objectContaining({ kind: "joined", summary: "Joined as Designer", source: "crew" })]);
    expect(h.told).toEqual([expect.objectContaining({ subjectId: ADA, kind: "crew.answer", actor: null })]);
    expect(JSON.stringify(h.audits)).not.toContain(ADA);
  });

  it("declined: they are told the same words, and nothing public is written", async () => {
    const h = harness({ decideSeatRequest: { outcome: "decided", subjectId: ADA, openingTitle: "Designer", joined: false } });
    const res = await call(h, "PUT", answerIt, LEAD, { answer: "decline" });
    expect(res.data).toEqual({ request: { id: REQUEST, status: "denied" }, joined: false });
    expect(h.trail).toEqual([]);
    expect(h.told).toEqual([expect.objectContaining({ subjectId: ADA, kind: "crew.answer", figure: null })]);
  });

  it("answered already, or somebody else's: refused, and nobody is told", async () => {
    for (const [outcome, status] of [["answered", 409], ["linked", 409], ["absent", 404]] as const) {
      const h = harness({ decideSeatRequest: { outcome } });
      expect((await call(h, "PUT", answerIt, LEAD, { answer: "accept" })).status).toBe(status);
      expect([h.told, h.audits, h.trail]).toEqual([[], [], []]);
    }
    for (const answer of ["approved", "toString", undefined]) {
      const h = harness();
      expect([answer, (await call(h, "PUT", answerIt, LEAD, { answer })).status, h.calls]).toEqual([answer, 422, []]);
    }
    expect((await call(harness(), "PUT", CREW_JOIN_API.seatRequest("acme-thing", "nope"), LEAD, { answer: "accept" })).status).toBe(404);
  });
});

describe("leaving", () => {
  it("anybody leaves for themselves, and only a Lead takes somebody else off", async () => {
    const h = harness();
    expect((await call(h, "DELETE", CREW_JOIN_API.leave("acme-thing"), MEMBER)).status).toBe(200);
    expect((await call(h, "DELETE", CREW_JOIN_API.person("acme-thing", MEMBER), LEAD)).status).toBe(200);
    expect(h.calls).toEqual([
      ["removeFromCrew", PROFILE, MEMBER, MEMBER, NOW],
      ["removeFromCrew", PROFILE, MEMBER, LEAD, NOW],
    ]);
    expect(h.audits.map((a) => a.type)).toEqual(["openproduct.crew.left", "openproduct.crew.removed"]);
    expect(h.audits[1]!.payload).toEqual({ slug: "acme-thing" });
  });

  it("keeps the last Lead, a locked one, and a linked product's crew", async () => {
    for (const reason of ["last_lead", "locked", "linked"] as const) {
      const h = harness({ removeFromCrew: reason });
      const res = await call(h, "DELETE", CREW_JOIN_API.leave("acme-thing"), LEAD);
      expect([res.status, res.error!.message, h.audits]).toEqual([409, CREW_LEAVE_REFUSALS[reason], []]);
    }
    // Not on the crew reads as no such product.
    expect((await call(harness({ removeFromCrew: "absent" }), "DELETE", CREW_JOIN_API.leave("acme-thing"), ADA)).status).toBe(404);
  });
});

it("a timing label holds no slug, handle or request", () => {
  const at = (address: string) => routeLabel(address.replace("/v1/", "/internal/"));
  expect(at(invites)).toBe("/internal/openproduct/listings/:slug/crew-invites");
  expect(at(CREW_JOIN_API.invite("acme-thing", "ada"))).toBe("/internal/openproduct/listings/:slug/crew-invites/:id");
  expect(at(CREW_JOIN_API.person("acme-thing", ADA))).toBe("/internal/openproduct/listings/:slug/crew/:id");
  expect(at(CREW_JOIN_API.seatRequest("acme-thing", REQUEST))).toBe("/internal/openproduct/listings/:slug/seat-requests/:id");
  expect(at(CREW_JOIN_API.answer("acme-thing", "accept"))).toBe("/internal/openproduct/me/crew-invites/:slug/accept");
  expect(at(CREW_JOIN_API.leave("acme-thing"))).toBe("/internal/openproduct/me/crew/:slug");
  expect(at(CREW_JOIN_API.seat(OPENING))).toBe("/internal/openproduct/me/seats/:id/request");
  expect(at(CREW_JOIN_API.mine)).toBe("/internal/openproduct/me/crew-invites");
});
