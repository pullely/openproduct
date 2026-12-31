// Whose a GitHub repository is, at the layer that decides it.

import { agentTokenHash, mintOpaqueToken, repoProofCodesIn } from "@openproduct/contracts";
import type { RepoProofRecord } from "@openproduct/db";
import type { Env } from "@openproduct-worker/env";
import type { RepoProofHandlerDeps } from "@openproduct-worker/handlers/repo-proofs";
import { route } from "@openproduct-worker/router";

const ADA = "usr_0123456789abcdef0123456789abcdef";
const BOB = "usr_fedcba9876543210fedcba9876543210";
const REPO = { repoId: "1296269", name: "ada/engine", ownerId: "583231", ownerIsPerson: true, isFork: false };
const ORG_REPO = { ...REPO, repoId: "77", name: "acme/engine", ownerId: "9", ownerIsPerson: false };
const NOW = Date.parse("2026-12-31T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const env = { ENVIRONMENT: "test" } as Env;

type Repo = RepoProofHandlerDeps["repo"];

/** A small store with the repository's own promises. */
function store(github: Record<string, string> = { [ADA]: "583231" }) {
  const codes = new Map<string, Parameters<Repo["holdRepoProofCode"]>[0]>();
  const proofs = new Map<string, RepoProofRecord>();
  const key = (subjectId: string, repoId: string) => `${subjectId}:${repoId}`;
  const put = (subjectId: string, proof: RepoProofRecord) => (proofs.set(key(subjectId, proof.repoId), proof), proof);
  const live = (subjectId: string, repoId: string, ownerId: string, at: string) => {
    const row = codes.get(key(subjectId, repoId));
    return row && row.ownerId === ownerId && row.expiresAt > at ? row : null;
  };
  const fresh = (repo: Omit<typeof REPO, "ownerIsPerson">, at: string) => ({
    repoId: repo.repoId, name: repo.name, ownerId: repo.ownerId, isFork: repo.isFork, provenAt: at, checkedAt: at, lostAt: null, lostReason: null,
  });
  const repo: Repo = {
    getAccountGithubId: async (id) => github[id] ?? null,
    holdRepoProofCode: async (input) => void codes.set(key(input.subjectId, input.repoId), input),
    hasRepoProofCode: async (i) => live(i.subjectId, i.repoId, i.ownerId, i.at) !== null,
    proveRepoByCode: async ({ subjectId, repo: r, codeHashes, at }) => {
      const row = live(subjectId, r.repoId, r.ownerId, at);
      if (!row || !codeHashes.includes(row.codeHash)) return null;
      codes.delete(key(subjectId, r.repoId));
      return put(subjectId, { ...fresh(r, at), method: "file", codeHash: row.codeHash });
    },
    proveRepoByAccount: async ({ subjectId, repo: r, at }) => put(subjectId, { ...fresh(r, at), method: "account", codeHash: null }),
    getRepoProof: async (subjectId, repoId) => proofs.get(key(subjectId, repoId)) ?? null,
    listRepoProofs: async (subjectId) => [...proofs].filter(([k]) => k.startsWith(subjectId)).map(([, p]) => p),
    recordRepoProofCheck: async ({ subjectId, proof, at, loss, repo: r }) => {
      const row = proofs.get(key(subjectId, proof.repoId));
      if (!row || row.provenAt !== proof.provenAt || row.method !== proof.method) return null;
      return put(subjectId, { ...row, ...(r ? { name: r.name } : {}), checkedAt: at, lostAt: loss === null ? null : (row.lostAt ?? at), lostReason: loss });
    },
  };
  const clock = { now: NOW };
  const deps: RepoProofHandlerDeps = { repo, now: () => clock.now };
  const call = async (method: "GET" | "POST", path: string, body?: unknown, subject = ADA, type = "user") => {
    const res = await route(
      new Request(`https://openproduct.internal/internal/openproduct/repo-proofs${path}`, {
        method,
        headers: subject ? { "x-actor-subject-id": subject, "x-actor-subject-type": type } : {},
        ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
      }),
      env,
      deps as never,
    );
    const json = (await res.json()) as { data?: Record<string, unknown> };
    return { status: res.status, data: json.data ?? {}, text: JSON.stringify(json) };
  };
  const askCode = async (repo_ = REPO, subject = ADA): Promise<string> => String((await call("POST", "/code", { repo: repo_ }, subject)).data.code);
  return { codes, proofs, clock, github, call, askCode };
}

describe("their own GitHub account", () => {
  it("proves what it owns, and the answer holds no provider id", async () => {
    const s = store();
    const res = await s.call("POST", "/account", { repo: REPO });
    expect(res.data).toEqual({
      outcome: "proven",
      proof: {
        repoId: "1296269", name: "ada/engine", isFork: false, method: "account",
        provenAt: "2026-12-31T12:00:00.000Z", checkedAt: "2026-12-31T12:00:00.000Z", lost: null,
      },
    });
    expect(res.text).not.toContain("583231");
  });

  it.each([
    ["organization", ORG_REPO, ADA],
    ["not_yours", { ...REPO, ownerId: "1" }, ADA],
    ["no_github", REPO, BOB],
  ])("answers %s and records nothing", async (outcome, repo, subject) => {
    const s = store();
    expect((await s.call("POST", "/account", { repo }, subject)).data).toEqual({ outcome, proof: null });
    expect(s.proofs.size).toBe(0);
  });

  it("proves a fork as a fork", async () => {
    const res = await store().call("POST", "/account", { repo: { ...REPO, isFork: true } });
    expect(res.data).toMatchObject({ outcome: "proven", proof: { isFork: true } });
  });
});

describe("a code in a file", () => {
  it("is shown once, kept as a hash, and proves an organization's repository to somebody with no GitHub here", async () => {
    const s = store();
    const asked = await s.call("POST", "/code", { repo: ORG_REPO }, BOB);
    expect(asked.status).toBe(201);
    expect(asked.data).toMatchObject({ repoId: "77", name: "acme/engine", file: "openproduct-proof.txt", expiresAt: "2027-01-07T12:00:00.000Z" });
    const code = String(asked.data.code);
    expect(repoProofCodesIn(code)).toEqual([code]);
    expect([...s.codes.values()].map((c) => c.codeHash)).toEqual([await agentTokenHash(code)]);

    const proven = await s.call("POST", "/file", { repo: ORG_REPO, codes: [code] }, BOB);
    expect(proven.data).toMatchObject({ outcome: "proven", proof: { method: "file" } });
    expect(proven.text).not.toContain(await agentTokenHash(code));
  });

  it("answers proven again when it is pressed twice", async () => {
    const s = store();
    const code = await s.askCode();
    await s.call("POST", "/file", { repo: REPO, codes: [code] });
    expect((await s.call("POST", "/file", { repo: REPO, codes: [code] })).data.outcome).toBe("proven");
  });

  it("lets two people prove one repository, a line each", async () => {
    const s = store();
    const codes = [await s.askCode(ORG_REPO, ADA), await s.askCode(ORG_REPO, BOB)];
    for (const who of [ADA, BOB]) expect((await s.call("POST", "/file", { repo: ORG_REPO, codes }, who)).data.outcome).toBe("proven");
  });

  it("is worth nothing to anybody else, though the whole world can read it", async () => {
    const s = store();
    const code = await s.askCode();
    expect((await s.call("POST", "/file", { repo: REPO, codes: [code] }, BOB)).data.outcome).toBe("no_code");
    await s.askCode(REPO, BOB);
    expect((await s.call("POST", "/file", { repo: REPO, codes: [code] }, BOB)).data.outcome).toBe("code_missing");
    // Nor in a fork, which is another repository and brought the file along.
    expect((await s.call("POST", "/file", { repo: { ...REPO, repoId: "5", isFork: true }, codes: [code] })).data.outcome).toBe("no_code");
  });

  it("says which thing is missing", async () => {
    const s = store();
    expect((await s.call("POST", "/file", { repo: REPO, codes: [] })).data.outcome).toBe("no_code");
    await s.askCode();
    expect((await s.call("POST", "/file", { repo: REPO, codes: null })).data.outcome).toBe("file_missing");
    expect((await s.call("POST", "/file", { repo: REPO, codes: [mintOpaqueToken("opv_")] })).data.outcome).toBe("code_missing");
  });

  it("ends after seven days, and when the repository changes hands", async () => {
    const s = store();
    const code = await s.askCode();
    expect((await s.call("POST", "/file", { repo: { ...REPO, ownerId: "1" }, codes: [code] })).data.outcome).toBe("no_code");
    s.clock.now = NOW + 7 * DAY;
    expect((await s.call("POST", "/file", { repo: REPO, codes: [code] })).data.outcome).toBe("no_code");
    expect(s.proofs.size).toBe(0);
  });
});

describe("checking a proof again", () => {
  it("keeps it through a rename", async () => {
    const s = store();
    await s.call("POST", "/account", { repo: REPO });
    s.clock.now = NOW + DAY;
    const res = await s.call("POST", "/1296269/check", { method: "account", repo: { ...REPO, name: "ada/engine-two" }, codes: null });
    expect(res.data.proof).toMatchObject({ name: "ada/engine-two", checkedAt: "2027-01-01T12:00:00.000Z", lost: null });
  });

  it("ends it, says since when, and lets it come back", async () => {
    const s = store();
    await s.call("POST", "/account", { repo: REPO });
    const check = (repo: unknown) => s.call("POST", "/1296269/check", { method: "account", repo, codes: null });
    const since = "2026-12-31T12:00:00.000Z";
    expect((await check(null)).data.proof).toMatchObject({ lost: { reason: "not_public", since } });
    s.clock.now = NOW + DAY;
    expect((await check({ ...REPO, ownerId: "1" })).data.proof).toMatchObject({ lost: { reason: "owner_changed", since } });
    expect((await check(REPO)).data.proof).toMatchObject({ lost: null });
    delete s.github[ADA];
    expect((await check(REPO)).data.proof).toMatchObject({ lost: { reason: "github_disconnected" } });
  });

  it("ends one by file when the code is taken out", async () => {
    const s = store();
    const code = await s.askCode(ORG_REPO);
    await s.call("POST", "/file", { repo: ORG_REPO, codes: [code] });
    const check = (codes: unknown) => s.call("POST", "/77/check", { method: "file", repo: ORG_REPO, codes });
    expect((await check([code])).data.proof).toMatchObject({ lost: null });
    expect((await check(null)).data.proof).toMatchObject({ lost: { reason: "code_missing" } });
  });

  it("refuses a body that does not say, rather than ending a proof", async () => {
    const s = store();
    await s.call("POST", "/account", { repo: REPO });
    for (const body of [{}, { method: "account", codes: null }, { method: "account", repo: ORG_REPO, codes: null }, { method: "account", repo: REPO }]) {
      expect((await s.call("POST", "/1296269/check", body)).status).toBe(422);
    }
    expect((await s.call("POST", "/1296269/check", { method: "file", repo: REPO, codes: [] })).status).toBe(409);
    expect((await s.call("GET", "/1296269")).data.proof).toMatchObject({ lost: null });
  });
});

describe("the door", () => {
  it("shows each person their own, and is a person's", async () => {
    const s = store();
    await s.call("POST", "/account", { repo: REPO });
    expect((await s.call("GET", "")).data.proofs).toHaveLength(1);
    expect((await s.call("GET", "", undefined, BOB)).data.proofs).toEqual([]);
    expect((await s.call("GET", "/1296269", undefined, BOB)).status).toBe(404);
    expect((await s.call("POST", "/1296269/check", { method: "account", repo: null, codes: null }, BOB)).status).toBe(404);
    expect((await s.call("GET", "", undefined, "sp_1", "service_principal")).status).toBe(403);
    expect((await s.call("POST", "/account", { repo: REPO }, "sp_1", "service_principal")).status).toBe(403);
    expect((await s.call("GET", "", undefined, "")).status).toBe(401);
  });

  it("refuses facts that are not GitHub's shape, other methods and other paths", async () => {
    const s = store();
    for (const path of ["/code", "/account", "/file"]) {
      expect((await s.call("POST", path, { repo: { ...REPO, name: "a/.." }, codes: [] })).status).toBe(422);
      expect((await s.call("GET", path)).status).toBe(405);
    }
    expect((await s.call("POST", "/file", { repo: REPO })).status).toBe(422);
    expect((await s.call("POST", "/elsewhere", {})).status).toBe(404);
  });
});
