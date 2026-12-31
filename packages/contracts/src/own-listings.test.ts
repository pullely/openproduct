import { describe, expect, it } from "vitest";

import { OWN_LISTINGS_API, hasNoWorkspace, isRepoAddress, ownListingRoute, ownPublishDecision, repoAddress, repoAddressSpellings } from "./own-listings.js";
import { TRUST_LEVELS } from "./trust.js";

const HEX = "9".repeat(32);
const ID = `opp_${HEX}`;
const MAKER = `/v1/organizations/org_${HEX}/openproduct/profiles/${ID}`;

describe("the address of a listing with no workspace", () => {
  it("is its maker route, with its own id for a workspace's", () => {
    expect(ownListingRoute(OWN_LISTINGS_API.listing(ID))).toBe(MAKER);
    expect(ownListingRoute(OWN_LISTINGS_API.listing(ID, "/media/abc"))).toBe(`${MAKER}/media/abc`);
    expect(ownListingRoute(OWN_LISTINGS_API.reviewRequest(ID))).toBe(`${MAKER}/review-request`);
  });

  it("leaves every other address as it came", () => {
    for (const path of [
      "/v1/openproduct/listings/acme-thing/people",
      "/v1/openproduct/listings/acme-thing/crew-invites",
      `/v1/openproduct/listings/opp${HEX}/people`,
      `/v1/openproduct/listings/opp_${HEX}0`,
      `/v1/openproduct/listings/opp_${HEX.slice(1)}`,
      `/v1/openproduct/listings/org_${HEX}/publish`,
      `/v1/public/openproduct/listings/${ID}`,
      `${MAKER}/publish`,
      OWN_LISTINGS_API.mine,
      OWN_LISTINGS_API.toReview,
    ]) {
      expect(ownListingRoute(path)).toBe(path);
    }
  });

  it("reads no workspace from the ids", () => {
    expect(hasNoWorkspace({ id: "a", orgId: "a" })).toBe(true);
    expect(hasNoWorkspace({ id: "a", orgId: "b" })).toBe(false);
  });
});

describe("the repository's address", () => {
  it("is the same one however it is spelled, and only then", () => {
    const own = repoAddress("Ada/Kiln");
    for (const same of [own, "https://github.com/ada/kiln/", "https://www.github.com/ada/kiln.git"]) expect(isRepoAddress(same, own)).toBe(true);
    for (const other of ["https://github.com/ada/kiln-two", "https://github.com/ada", "https://gitlab.com/ada/kiln", ""]) {
      expect(isRepoAddress(other, own)).toBe(false);
    }
    expect(repoAddressSpellings("Ada/Kiln")).toContain("https://www.github.com/ada/kiln.git");
  });
});

describe("may it go public", () => {
  it("only after a review, at every level", () => {
    for (const level of TRUST_LEVELS) {
      expect([level, ownPublishDecision({ level, alreadyReviewed: false }).allowed]).toEqual([level, false]);
      expect([level, ownPublishDecision({ level, alreadyReviewed: true }).allowed]).toEqual([level, true]);
    }
    expect(ownPublishDecision({ level: "trusted", alreadyReviewed: false }).blockers).toEqual(["awaiting_review"]);
    expect(ownPublishDecision({ level: "restricted", alreadyReviewed: false }).blockers).toEqual(["restricted"]);
  });
});
