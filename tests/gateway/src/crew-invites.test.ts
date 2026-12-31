// Joining a crew on openproduct itself, at the door: every address reaches
// core and none is public, each write is bounded, and only a leaving purges.

import { CREW_JOIN_API } from "@openproduct/contracts";
import { classifyWrite, internalPath, isAuthenticatedRoute, isPublicRoute } from "@openproduct-gateway/router";
import { TAG_LISTING, TAG_PEOPLE, purgeTagsForWrite } from "@openproduct-gateway/tags";

const OPENING = `opr_${"7".repeat(32)}`;
const ADA = "usr_0000000000000000000000000000ada0";

const invites = CREW_JOIN_API.invites("acme-thing");
const invite = CREW_JOIN_API.invite("acme-thing", "ada");
const person = CREW_JOIN_API.person("acme-thing", ADA);
const request = CREW_JOIN_API.seatRequest("acme-thing", "66666666-6666-4666-8666-666666666666");
const answer = CREW_JOIN_API.answer("acme-thing", "accept");
const leave = CREW_JOIN_API.leave("acme-thing");
const seat = CREW_JOIN_API.seat(OPENING);

describe("joining a crew, at the gateway", () => {
  it("is signed in, never public, and reaches core under the same name", () => {
    for (const path of [invites, invite, person, request, CREW_JOIN_API.mine, answer, leave, seat]) {
      expect([path, isAuthenticatedRoute(path), isPublicRoute(path)]).toEqual([path, true, false]);
      expect(internalPath(path)).toBe(path.replace("/v1/", "/internal/"));
    }
    for (const path of ["/v1/openproduct/listings/acme-thing/crew", "/v1/openproduct/listings/acme-thing/seat-requests", `${invite}/more`]) {
      expect([path, isAuthenticatedRoute(path)]).toEqual([path, false]);
    }
  });

  it("bounds every write, and a request per seat", () => {
    expect(classifyWrite(invites, "POST")).toEqual({ action: "listing-write", target: null });
    expect(classifyWrite(invite, "DELETE")).toEqual({ action: "listing-write", target: null });
    expect(classifyWrite(person, "DELETE")).toEqual({ action: "listing-write", target: null });
    expect(classifyWrite(request, "PUT")).toEqual({ action: "listing-write", target: null });
    expect(classifyWrite(answer, "POST")).toEqual({ action: "profile-write", target: null });
    expect(classifyWrite(leave, "DELETE")).toEqual({ action: "profile-write", target: null });
    expect(classifyWrite(seat, "POST")).toEqual({ action: "post", target: OPENING });
    expect(classifyWrite(invites, "GET")).toBeNull();
  });

  it("purges what named somebody who has left, and nothing for the rest", () => {
    const purged = (path: string, method: string) => purgeTagsForWrite(path, classifyWrite(path, method)!.action);
    expect(purged(person, "DELETE")).toEqual([TAG_LISTING, TAG_PEOPLE]);
    expect(purged(leave, "DELETE")).toEqual([TAG_LISTING, TAG_PEOPLE]);
    for (const [path, method] of [[invites, "POST"], [invite, "DELETE"], [request, "PUT"], [answer, "POST"], [seat, "POST"]] as const) {
      expect([path, purged(path, method)]).toEqual([path, []]);
    }
  });
});
