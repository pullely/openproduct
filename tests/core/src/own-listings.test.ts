// Listing a product on openproduct itself, with no workspace, routed.
//
// The statements that keep such a listing out of a workspace's hands are
// tested against a live engine in packages/db (`pg/own-listings.test.ts`).
// What is pinned here: it is all off unless the switch is exactly "true", what
// a draft needs, who may use each route, that nobody publishes without a
// review and a proof, and that a listing with a workspace is asked nothing new.

import { LISTING_TO_REVIEW_KEYS, OWN_LISTINGS_API, ownListingRoute } from "@openproduct/contracts";
import type { ProfileRecord } from "@openproduct/db";
import type { Env } from "@openproduct-worker/env";
import { route } from "@openproduct-worker/router";

const OWN = "99999999-9999-4999-8999-999999999999";
const ORG = "11111111-1111-4111-8111-111111111111";
const publicId = (uuid: string, prefix = "opp") => `${prefix}_${uuid.replace(/-/g, "")}`;
const ID = publicId(OWN);

const ADA = "usr_0000000000000000000000000000ada0";
const MEMBER = "usr_000000000000000000000000000memb1";
const STRANGER = "usr_0000000000000000000000000000bob0";
const OPERATOR = "usr_000000000000000000000000000ooper";
const NOW = "2026-12-31T12:00:00.000Z";
const REPO_ID = "123456";
const PROOF = {
  subjectId: ADA, repoId: REPO_ID, name: "ada/kiln", ownerId: "42", isFork: false, method: "account",
  codeHash: null, provenAt: NOW, checkedAt: NOW, lostAt: null, lostReason: null,
};

type Row = Record<string, unknown>;

function listing(over: Partial<ProfileRecord> = {}): ProfileRecord {
  return {
    id: OWN, orgId: OWN, projectId: OWN, slug: "kiln", visibility: "private", tagline: null,
    pitchBody: "A kiln.", pitchDigest: "sha256:abc", installLine: null, cleanVotes: false,
    repoUrl: "https://github.com/ada/kiln", liveUrl: null, stage: "idea", tryUrl: null, stack: [], stackCanonical: [],
    category: null, hosting: null, pricing: null, repoVisibility: null, repoLicence: null, repoCheckedAt: null,
    repoName: null, repoDescription: null, repoTopics: null, repoLanguage: null, repoPushedAt: null, repoOpenIssues: null,
    repoHasReadme: null, repoHasTests: null, repoBuildsPassing: null, reviewedAt: null, reviewedBy: null, publishedAt: null,
    indexable: true, moderationState: "visible", moderatedAt: null, moderationActId: null, components: null, linkGrant: null,
    githubRepoId: REPO_ID, reviewAskedAt: null,
    createdBy: ADA, updatedBy: null, createdAt: NOW, updatedAt: NOW,
    ...over,
  };
}

/** One listing, and a repository that keeps it. `answers` replaces what a method says. */
function harness(stored: ProfileRecord | null, answers: Record<string, unknown> = {}) {
  let row = stored;
  const calls: Array<[string, ...unknown[]]> = [];
  const audits: Row[] = [];
  const say = (name: string, otherwise: unknown) => async (...args: unknown[]) => {
    calls.push([name, ...args]);
    const answer = name in answers ? answers[name] : otherwise;
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const change = (name: string, over: (...args: never[]) => Partial<ProfileRecord>) => async (...args: unknown[]) => {
    calls.push([name, ...args]);
    if (name in answers) {
      if (answers[name] instanceof Error) throw answers[name];
      return answers[name];
    }
    row = row && { ...row, ...over(...(args as never[])) };
    return row;
  };
  const repo = {
    getProfileForOrg: async (org: string, id: string) => (row && row.orgId === org && row.id === id ? row : null),
    getListingRole: async (_id: string, subjectId: string) => ({ [ADA]: "lead", [MEMBER]: "member" })[subjectId] ?? null,
    getTrustLevel: async () => (answers.trust ? { level: answers.trust } : null),
    getRepoProof: say("getRepoProof", PROOF),
    getListingProof: say("getListingProof", PROOF),
    findLiveListingOfRepo: say("findLiveListingOfRepo", null),
    findOwnListingOfRepo: say("findOwnListingOfRepo", null),
    countUnreviewedPublished: say("countUnreviewedPublished", 0),
    createProfile: async (input: Row) => {
      calls.push(["createProfile", input]);
      if (answers.createProfile instanceof Error) throw answers.createProfile;
      row = listing(input as Partial<ProfileRecord>);
      return row;
    },
    updateProfile: change("updateProfile", () => ({})),
    askForListingReview: change("askForListingReview", (_id: string, at: string) => ({ reviewAskedAt: row?.reviewAskedAt ?? at })),
    reviewProfile: change("reviewProfile", (_id: string, by: string, at: string) => ({ reviewedAt: at, reviewedBy: by })),
    publishProfile: change("publishProfile", (_o: string, _p: string, at: string) => ({ visibility: "public", publishedAt: at })),
    unpublishProfile: change("unpublishProfile", () => ({ visibility: "private" })),
    recordRepoObservation: change("recordRepoObservation", () => ({ repoVisibility: "public" })),
    setProductStage: say("setProductStage", { stage: "building" }),
    listProductDeploys: async () => [],
    listProductMilestones: async () => [],
    createProductMilestone: async () => null,
    setTrustLevel: say("setTrustLevel", null),
    listListingsToReview: say("listListingsToReview", []),
    listProfilesMaintainedBy: async () => (row ? [row] : []),
    listMediaForProfiles: async () => new Map(),
    listRoleOpenings: async () => [],
    listMaintainers: async () => [],
    listMaintainerHandles: async () => new Map(),
    appendAudit: async (entry: Row) => void audits.push(entry),
  };
  const deps = { repo, now: () => new Date(NOW), generateId: () => OWN } as never;
  const called = (name: string) => calls.filter(([n]) => n === name).map(([, ...args]) => args);
  return { deps, calls, called, audits, row: () => row };
}
type H = ReturnType<typeof harness>;

const ON = { ENVIRONMENT: "test", OPENPRODUCT_OWN_LISTINGS: "true", OPENPRODUCT_OPERATORS: OPERATOR, LISTING_SEAM_SECRET: "s" } as Env;
const OFF = { ...ON, OPENPRODUCT_OWN_LISTINGS: undefined } as unknown as Env;

/** Through the address the website will use, mapped as the gateway maps it. */
async function call(h: H, method: string, address: string, actor: string, body?: unknown, env = ON) {
  const path = ownListingRoute(address)
    .replace(/^\/v1\/organizations\/([^/]+)\/openproduct\//, "/internal/openproduct/orgs/$1/")
    .replace(/^\/v1\/openproduct\//, "/internal/openproduct/");
  const res = await route(
    new Request(`https://openproduct.internal${path}`, {
      method,
      headers: { "content-type": "application/json", "x-actor-subject-id": actor, "x-actor-subject-type": "user" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    env,
    h.deps,
  );
  const json = (await res.json()) as { data?: Row; error?: { code: string; message: string; details?: Row } };
  return { status: res.status, data: json.data ?? {}, error: json.error, details: json.error?.details ?? {} };
}

const DRAFT = { repoId: REPO_ID, slug: "kiln", tagline: "A kiln", pitch: "A kiln.\r\n", liveUrl: "https://kiln.example/" };
const at = OWN_LISTINGS_API.listing(ID);
const publish = OWN_LISTINGS_API.listing(ID, "/publish");
const askReview = OWN_LISTINGS_API.reviewRequest(ID);

describe("the switch", () => {
  it.each([undefined, "", "false", "1", "TRUE"])("is off at %p: nothing new is made, sent or published", async (value) => {
    const env = { ...ON, OPENPRODUCT_OWN_LISTINGS: value } as Env;
    const h = harness(listing({ reviewedAt: NOW }));
    expect((await call(h, "POST", OWN_LISTINGS_API.mine, ADA, DRAFT, env)).status).toBe(405);
    expect((await call(h, "POST", askReview, ADA, undefined, env)).status).toBe(404);
    expect((await call(h, "GET", OWN_LISTINGS_API.toReview, OPERATOR, undefined, env)).status).toBe(404);
    expect((await call(h, "POST", publish, ADA, {}, env)).status).toBe(404);
    expect(h.calls).toEqual([]);
  });

  it("turned off again, a crew can still read, edit and take down what it has", async () => {
    const h = harness(listing({ visibility: "public", reviewedAt: NOW, publishedAt: NOW }));
    expect((await call(h, "GET", at, ADA, undefined, OFF)).status).toBe(200);
    expect((await call(h, "PATCH", at, ADA, { tagline: "New" }, OFF)).status).toBe(200);
    expect((await call(h, "DELETE", publish, ADA, undefined, OFF)).status).toBe(200);
    expect(h.row()?.visibility).toBe("private");
  });
});

describe("making a draft", () => {
  it("holds its own id where a workspace's would be, and the proven repository", async () => {
    const h = harness(null);
    const made = await call(h, "POST", OWN_LISTINGS_API.mine, ADA, DRAFT);
    expect(made.status).toBe(201);
    expect(made.data.profile).toMatchObject({
      id: ID, slug: "kiln", visibility: "private", noWorkspace: true, workspaceLinkedAt: null, reviewAskedAt: null,
      repoUrl: "https://github.com/ada/kiln",
    });
    expect(h.called("createProfile")).toEqual([[expect.objectContaining({
      id: OWN, orgId: OWN, projectId: OWN, githubRepoId: REPO_ID, createdBy: ADA, pitchBody: "A kiln.\n", repoUrl: "https://github.com/ada/kiln",
    })]]);
    expect(h.called("createProfile")[0]![0]).not.toHaveProperty("linkGrant");
    expect(h.called("getRepoProof")).toEqual([[ADA, REPO_ID]]);
    expect(h.audits).toEqual([expect.objectContaining({ type: "openproduct.profile.created", orgId: OWN, profileId: OWN })]);
  });

  it("needs the caller's own proof, and one that still holds", async () => {
    for (const getRepoProof of [null, { ...PROOF, lostAt: NOW, lostReason: "not_public" }]) {
      const h = harness(null, { getRepoProof });
      const res = await call(h, "POST", OWN_LISTINGS_API.mine, ADA, DRAFT);
      expect([res.status, res.details.reason]).toEqual([409, "not_proven"]);
      expect(h.called("createProfile")).toEqual([]);
    }
  });

  it("refuses a repository that is live already, and a second listing by the same person", async () => {
    const live = harness(null, { findLiveListingOfRepo: "their-kiln" });
    expect((await call(live, "POST", OWN_LISTINGS_API.mine, ADA, DRAFT)).details).toMatchObject({ reason: "listed", slug: "their-kiln" });
    const mine = harness(null, { findOwnListingOfRepo: "kiln" });
    expect((await call(mine, "POST", OWN_LISTINGS_API.mine, ADA, DRAFT)).details).toMatchObject({ reason: "drafted", slug: "kiln" });
    expect([...live.called("createProfile"), ...mine.called("createProfile")]).toEqual([]);
  });

  it("is refused to a restricted account, and says when a name is taken", async () => {
    const restricted = harness(null, { trust: "restricted" });
    expect((await call(restricted, "POST", OWN_LISTINGS_API.mine, ADA, DRAFT)).status).toBe(403);
    expect(restricted.called("createProfile")).toEqual([]);
    const taken = harness(null, { createProfile: new Error("duplicate key: openproduct_profiles_slug_idx") });
    expect((await call(taken, "POST", OWN_LISTINGS_API.mine, ADA, DRAFT)).status).toBe(409);
  });

  it("checks the words as every listing's are, and takes no repository address", async () => {
    const h = harness(null);
    const bad: Array<[Row, string]> = [
      [{ repoId: 123456 }, "repoId"], [{ repoId: "ada/kiln" }, "repoId"], [{ slug: "me" }, "slug"], [{ slug: "No Good" }, "slug"],
      [{ liveUrl: "http://x.example" }, "liveUrl"], [{ repoUrl: "https://github.com/ada/other" }, "repoUrl"],
    ];
    for (const [over, field] of bad) {
      const res = await call(h, "POST", OWN_LISTINGS_API.mine, ADA, { ...DRAFT, ...over });
      expect([field, res.status, Object.keys((res.details.fields ?? {}) as Row)]).toEqual([field, 422, [field]]);
    }
    for (const body of [null, [], "x"]) expect((await call(h, "POST", OWN_LISTINGS_API.mine, ADA, body)).status).toBe(400);
    expect(h.calls).toEqual([]);
  });
});

describe("by its own address", () => {
  it("is its crew's and the reviewer's to read, and a 404 to anybody else", async () => {
    const h = harness(listing());
    for (const [actor, status] of [[ADA, 200], [MEMBER, 200], [OPERATOR, 200], [STRANGER, 404]] as const) {
      expect([actor, (await call(h, "GET", at, actor)).status]).toEqual([actor, status]);
    }
    for (const actor of [MEMBER, OPERATOR, STRANGER]) {
      expect((await call(h, "PATCH", at, actor, { tagline: "x" })).status).toBe(404);
      expect((await call(h, "POST", askReview, actor)).status).toBe(404);
      expect((await call(h, "POST", publish, actor, {})).status).toBe(404);
    }
    expect((await call(h, "POST", OWN_LISTINGS_API.listing(ID, "/review"), ADA)).status).toBe(404);
    expect(h.calls).toEqual([]);
  });

  it("never reaches a listing that has a workspace", async () => {
    const h = harness(listing({ orgId: ORG, githubRepoId: null }));
    expect((await call(h, "GET", at, ADA)).status).toBe(404);
    expect((await call(h, "PATCH", at, ADA, { tagline: "x" })).status).toBe(404);
    expect((await call(h, "POST", askReview, ADA)).status).toBe(404);
  });

  it("keeps its repository: not changed, not cleared, not by a stage change", async () => {
    const h = harness(listing());
    for (const repoUrl of ["https://github.com/ada/other", "https://gitlab.com/ada/kiln", null]) {
      const res = await call(h, "PATCH", at, ADA, { repoUrl });
      expect([repoUrl, res.status, Object.keys(res.details.fields as Row)]).toEqual([repoUrl, 422, ["repoUrl"]]);
    }
    const step = { to: "building", firstMilestone: "First firing", repository: "https://github.com/ada/other" };
    const moved = await call(h, "PUT", OWN_LISTINGS_API.listing(ID, "/stage"), ADA, step);
    expect([moved.status, Object.keys(moved.details.fields as Row)]).toEqual([422, ["repository"]]);
    expect([...h.called("updateProfile"), ...h.called("setProductStage")]).toEqual([]);
    // A form that sends the address back as it was is not a change.
    expect((await call(h, "PATCH", at, ADA, { tagline: "x", repoUrl: "https://github.com/Ada/kiln/" })).status).toBe(200);
    expect((await call(h, "PUT", OWN_LISTINGS_API.listing(ID, "/stage"), ADA, { ...step, repository: "https://github.com/ada/kiln" })).status).toBe(200);
  });

  it("cannot be given a workspace's grant", async () => {
    const h = harness(listing());
    expect((await call(h, "PUT", OWN_LISTINGS_API.listing(ID, "/link-grant"), ADA, { grant: "x.y" })).status).toBe(404);
  });

  it("says in a person's own list that it has no workspace", async () => {
    const mine = async (row: ProfileRecord) => ((await call(harness(row), "GET", OWN_LISTINGS_API.mine, ADA)).data.listings as Row[])[0]!;
    expect(await mine(listing())).toMatchObject({ id: ID, noWorkspace: true, workspaceLinkedAt: null });
    expect(await mine(listing({ orgId: ORG }))).toMatchObject({ noWorkspace: false });
  });
});

describe("review, then publish", () => {
  it("walks from a draft to a public page, one press at a time", async () => {
    const h = harness(listing());
    expect((await call(h, "POST", publish, ADA, {})).details.blockers).toEqual(["awaiting_review"]);

    const asked = await call(h, "POST", askReview, ADA);
    expect(asked.data.profile).toMatchObject({ reviewAskedAt: NOW, visibility: "private" });
    await call(h, "POST", askReview, ADA);
    expect(h.audits.map((a) => a.type)).toEqual(["openproduct.profile.review_asked"]);

    expect((await call(h, "POST", OWN_LISTINGS_API.listing(ID, "/review"), OPERATOR)).status).toBe(200);
    expect(h.row()).toMatchObject({ reviewedAt: NOW, visibility: "private" });
    expect(h.called("publishProfile")).toEqual([]);

    expect((await call(h, "POST", publish, ADA, {})).status).toBe(200);
    expect(h.row()?.visibility).toBe("public");
  });

  it.each(["new", "established", "trusted"])("waits for the review however trusted its maker is (%s)", async (trust) => {
    const h = harness(listing(), { trust });
    const res = await call(h, "POST", publish, ADA, {});
    expect([res.status, res.details.blockers]).toEqual([412, ["awaiting_review"]]);
    expect(h.called("publishProfile")).toEqual([]);
  });

  it("names what is missing, before a reviewer's time is asked for and again at Publish", async () => {
    const cases: Array<[Partial<ProfileRecord>, Row, string[]]> = [
      [{}, { getListingProof: null }, ["repo_proof_required"]],
      [{}, { findLiveListingOfRepo: "their-kiln" }, ["repo_already_listed"]],
      [{ pitchBody: null }, {}, ["pitch_missing"]],
      [{ repoVisibility: "private" }, {}, ["repo_private"]],
    ];
    for (const [over, answers, blockers] of cases) {
      const draft = harness(listing(over), answers);
      const asked = await call(draft, "POST", askReview, ADA);
      expect([asked.status, asked.details.blockers]).toEqual([412, blockers]);
      expect(draft.called("askForListingReview")).toEqual([]);
      const reviewed = harness(listing({ ...over, reviewedAt: NOW }), answers);
      expect((await call(reviewed, "POST", publish, ADA, {})).details.blockers).toEqual(blockers);
      expect(reviewed.called("publishProfile")).toEqual([]);
    }
    const restricted = harness(listing(), { trust: "restricted" });
    expect((await call(restricted, "POST", askReview, ADA)).details.blockers).toEqual(["restricted"]);
  });

  it("says so to the one of two who pressed Publish second", async () => {
    const answers: Row = { publishProfile: new Error("duplicate key: openproduct_profiles_live_repo_idx") };
    const h = harness(listing({ reviewedAt: NOW }), answers);
    let reads = 0;
    Object.defineProperty(answers, "findLiveListingOfRepo", { enumerable: true, get: () => (reads++ === 0 ? null : "their-kiln") });
    const res = await call(h, "POST", publish, ADA, {});
    expect([res.status, res.details.blockers]).toEqual([412, ["repo_already_listed"]]);
  });
});

describe("the reviewer's queue", () => {
  it("is the operator's, and says what was proven and whether it is a fork", async () => {
    const row = { id: OWN, slug: "kiln", tagline: null, askedAt: NOW, proof: { ...PROOF, isFork: true } };
    const h = harness(listing(), { listListingsToReview: [row, { ...row, proof: null }] });
    for (const actor of [ADA, STRANGER]) expect((await call(h, "GET", OWN_LISTINGS_API.toReview, actor)).status).toBe(404);
    expect(h.calls).toEqual([]);
    const { data } = await call(h, "GET", OWN_LISTINGS_API.toReview, OPERATOR);
    const listings = data.listings as Row[];
    expect(Object.keys(listings[0]!).sort()).toEqual([...LISTING_TO_REVIEW_KEYS]);
    expect(listings.map((l) => l.repo)).toEqual([{ name: "ada/kiln", isFork: true, method: "account", checkedAt: NOW }, null]);
    expect(data.more).toBe(false);
    // Nobody is named: the reviewer looks at the listing.
    expect(JSON.stringify(data)).not.toContain(ADA);
  });
});

describe("a listing with a workspace", () => {
  const grant = { doorRef: "tok", grantedBy: ADA, grantedAt: NOW, workspaceVisibility: "public" as const };
  const linked = (over: Partial<ProfileRecord> = {}) => listing({ orgId: ORG, projectId: ORG, githubRepoId: null, linkGrant: grant, ...over });
  const theirs = (rest = "") => `/v1/organizations/${publicId(ORG, "org")}/openproduct/profiles/${ID}${rest}`;

  it.each([[ON], [OFF]])("publishes as it always has, and no proof is asked about", async (env) => {
    const h = harness(linked());
    expect((await call(h, "POST", theirs("/publish"), ADA, {}, env)).status).toBe(200);
    expect(h.called("publishProfile")[0]!.at(-1)).toEqual({ components: null, allowWithoutReview: true, indexable: false });
    expect([...h.called("getListingProof"), ...h.called("findLiveListingOfRepo")]).toEqual([]);
  });

  it("still needs its link, and may still change its repository", async () => {
    const h = harness(linked({ linkGrant: null }));
    expect((await call(h, "POST", theirs("/publish"), ADA, {})).details.blockers).toEqual(["workspace_link_required"]);
    expect((await call(h, "PATCH", theirs(), ADA, { repoUrl: "https://github.com/ada/other" })).status).toBe(200);
    expect((await call(h, "PATCH", theirs(), ADA, { repoUrl: null })).status).toBe(200);
  });
});
