// Proving a repository, against both halves: GitHub, which says what is there,
// and core, which decides whose it is. Neither is real here. What GitHub
// answers is from its documentation, and a real one has not been asked.

import type { Env } from "@openproduct-gateway/env";
import { resetBuckets } from "@openproduct-gateway/ratelimit";
import { recheckRepoProof } from "@openproduct-gateway/repo-proof";
import { internalPath, isAuthenticatedRoute, isPublicRoute, route } from "@openproduct-gateway/router";
import { resetSubjectCache } from "@openproduct-gateway/subject";
import { AUTH_RATE_LIMITS } from "@openproduct/contracts";

const ADA = "usr_0123456789abcdef0123456789abcdef";
const SESSION = `ops_${"s".repeat(43)}`;
const CODE = `opv_${"c".repeat(43)}`;
const API = "https://api.github.com";
const BY_NAME = `${API}/repos/ada/engine`;
const BY_ID = `${API}/repositories/1296269`;
const FILE = `${API}/repos/Ada/Engine/contents/openproduct-proof.txt`;
const REPO_URL = "https://github.com/ada/engine";

const ANSWER = { id: 1296269, full_name: "Ada/Engine", private: false, fork: false, owner: { id: 583231, type: "User" } };
const FACTS = { repoId: "1296269", name: "Ada/Engine", ownerId: "583231", ownerIsPerson: true, isFork: false };
const fileOf = (text: string) => ({
  type: "file", encoding: "base64", size: text.length, content: Buffer.from(text).toString("base64").replace(/(.{20})/g, "$1\n"),
});
const summary = (method: "account" | "file") => ({
  repoId: "1296269", name: "Ada/Engine", isFork: false, method, provenAt: "2026-12-31T12:00:00.000Z", checkedAt: "2026-12-31T12:00:00.000Z", lost: null,
});

type Answer = () => Response;
const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Answer => () => Response.json(body, { status, headers });
const GONE = json({ message: "Not Found" }, 404);

let restore: () => void = () => {};
afterEach(() => restore());
beforeEach(() => {
  resetBuckets();
  resetSubjectCache();
});

interface Over {
  github?: Record<string, Answer>;
  held?: Response | null;
  coreStatus?: number;
  subjectId?: string | null;
  env?: Partial<Env>;
}

function fixture(over: Over = {}) {
  const github: Record<string, Answer> = { [BY_NAME]: json(ANSWER), [BY_ID]: json(ANSWER), [FILE]: json(fileOf(`${CODE}\n`)), ...over.github };
  const asked: Array<{ url: string; init: RequestInit }> = [];
  const core: Array<{ method: string; path: string; body: unknown; headers: Headers }> = [];
  const real = globalThis.fetch;
  restore = () => {
    globalThis.fetch = real;
  };
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    asked.push({ url, init });
    const answer = github[url];
    if (!answer) throw new Error(`unexpected ${url}`);
    return answer();
  }) as typeof fetch;
  const CORE = {
    fetch: async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = new URL(String(input)).pathname.replace("/internal/openproduct", "");
      if (path === "/auth/sessions/resolve") return Response.json({ data: { subjectId: over.subjectId === undefined ? ADA : over.subjectId } });
      const method = init.method ?? "GET";
      core.push({ method, path, body: init.body ? JSON.parse(String(init.body)) : null, headers: new Headers(init.headers) });
      if (method === "GET" && path !== "/repo-proofs") return over.held ?? Response.json({ data: { proof: summary("account") } });
      return Response.json({ data: { proof: summary("account"), outcome: "proven" } }, { status: over.coreStatus ?? 200 });
    },
  } as unknown as Fetcher;
  const env = { CORE, ENVIRONMENT: "test", REPO_PROOF_ENABLED: "true", ...over.env } as Env;
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = { authorization: `Bearer ${SESSION}` }) => {
    const res = await route(
      new Request(`https://gw.test/v1/openproduct/repo-proofs${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
      env,
    );
    return { status: res.status, headers: res.headers, json: (await res.json()) as { data?: Record<string, unknown>; error?: { code: string; message: string } } };
  };
  return { asked, core, env, CORE, call };
}

describe("the switch", () => {
  it.each([undefined, "", "false", "1", "TRUE"])("is off at %p, and nobody is asked anything", async (value) => {
    const f = fixture({ env: { REPO_PROOF_ENABLED: value } as Partial<Env> });
    for (const [method, path] of [["GET", ""], ["POST", "/code"], ["POST", "/account"], ["POST", "/file"], ["POST", "/1296269/check"]] as const) {
      const res = await f.call(method, path, method === "POST" ? { repoUrl: REPO_URL } : undefined);
      expect([path, res.status]).toEqual([path, 404]);
    }
    expect([f.asked, f.core]).toEqual([[], []]);
  });
});

describe("core is told only what GitHub said", () => {
  it("whatever else is in the caller's body", async () => {
    const f = fixture();
    const lie = { ...FACTS, ownerId: "1" };
    const res = await f.call("POST", "/account", { repoUrl: REPO_URL, repo: lie, codes: ["x"], subjectId: "usr_x" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(f.core).toHaveLength(1);
    expect(f.core[0]).toMatchObject({ method: "POST", path: "/repo-proofs/account", body: { repo: FACTS } });
    expect(f.core[0]!.headers.get("x-actor-subject-id")).toBe(ADA);
  });

  it("and no passed-on route reaches core's own", () => {
    for (const path of ["", "/account", "/file", "/code", "/1/check"]) {
      const full = `/v1/openproduct/repo-proofs${path}`;
      expect([isAuthenticatedRoute(full), isPublicRoute(full), internalPath(full)]).toEqual([false, false, null]);
    }
    expect(internalPath("/v1/openproduct/me/repo-proofs/account")).toBe("/internal/openproduct/me/repo-proofs/account");
  });
});

describe("the address", () => {
  it.each([
    "https://evil.test/ada/engine", "https://github.com.evil.test/ada/engine", "https://github.com@evil.test/ada/engine", "http://github.com/ada/engine",
    "https://github.com/ada/engine/tree/main", "https://github.com/ada/..", "https://github.com/ada/%2e%2e", "https://github.com/ada", "ada/engine",
    `https://github.com/ada/${"x".repeat(400)}`, "", 7, null,
  ])("%p asks GitHub nothing", async (repoUrl) => {
    const f = fixture();
    expect((await f.call("POST", "/account", { repoUrl })).status).toBe(400);
    expect([f.asked, f.core]).toEqual([[], []]);
  });

  it("is always GitHub's, with no redirect followed and no token but the site's own", async () => {
    const f = fixture({ env: { GITHUB_TOKEN: "site-token" } });
    await f.call("POST", "/file", { repoUrl: REPO_URL });
    expect(f.asked.map((a) => a.url)).toEqual([BY_NAME, FILE]);
    for (const { init } of f.asked) {
      expect(init.redirect).toBe("manual");
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer site-token");
    }
    const bare = fixture();
    await bare.call("POST", "/account", { repoUrl: REPO_URL });
    expect(new Headers(bare.asked[0]!.init.headers).get("authorization")).toBeNull();
  });

  it("of a renamed repository leads to its number", async () => {
    const f = fixture({ github: { [BY_NAME]: json({}, 301, { location: BY_ID }) } });
    await f.call("POST", "/account", { repoUrl: REPO_URL });
    expect(f.asked.map((a) => a.url)).toEqual([BY_NAME, BY_ID]);
    expect(f.core[0]!.body).toEqual({ repo: FACTS });
  });

  it.each(["https://evil.test/repositories/1", "https://api.github.com/repos/x/y", "//evil.test/repositories/1", "http://api.github.com/repositories/1", null])(
    "a redirect to %p is not taken",
    async (location) => {
      const f = fixture({ github: { [BY_NAME]: json({}, 301, location ? { location } : {}) } });
      expect((await f.call("POST", "/account", { repoUrl: REPO_URL })).status).toBe(502);
      expect(f.asked).toHaveLength(1);
      expect(f.core).toEqual([]);
    },
  );
});

describe("what the public cannot see", () => {
  it.each([["missing", GONE], ["private, seen by the site's token", json({ ...ANSWER, private: true })]])("%s: one answer for both", async (_name, answer) => {
    const f = fixture({ github: { [BY_NAME]: answer } });
    for (const action of ["/code", "/account", "/file"]) {
      const res = await f.call("POST", action, { repoUrl: REPO_URL });
      expect([res.status, res.json.data]).toEqual([200, { outcome: "not_public", proof: null }]);
    }
    expect(f.core).toEqual([]);
  });
});

const BROKEN: Array<[string, Answer]> = [
  ["a rate limit", json({ message: "API rate limit exceeded" }, 403, { "x-ratelimit-remaining": "0" })],
  ["too many requests", json({}, 429)],
  ["a refused token", json({ message: "Bad credentials" }, 401)],
  ["an outage", json({}, 503)],
  ["a page that is not JSON", () => new Response("<html>")],
  ["an answer with nothing in it", json({})],
  ["no answer", () => { throw new Error("timed out"); }],
];

describe("could not check is never an answer about whose it is", () => {
  it.each(BROKEN)("%s, on the repository", async (_name, answer) => {
    const f = fixture({ github: { [BY_NAME]: answer, [BY_ID]: answer } });
    for (const [path, body] of [["/code", { repoUrl: REPO_URL }], ["/account", { repoUrl: REPO_URL }], ["/file", { repoUrl: REPO_URL }], ["/1296269/check", {}]] as const) {
      const res = await f.call("POST", path, body);
      expect([path, res.status, res.json.error?.code]).toEqual([path, 502, "bad_gateway"]);
      expect(res.json.error?.message).toMatch(/^Could not check/);
    }
    // Core was read for the check, and told nothing.
    expect(f.core.filter((c) => c.method === "POST")).toEqual([]);
  });

  it.each(BROKEN)("%s, on the file", async (_name, answer) => {
    const f = fixture({ github: { [FILE]: answer }, held: Response.json({ data: { proof: summary("file") } }) });
    expect((await f.call("POST", "/file", { repoUrl: REPO_URL })).status).toBe(502);
    expect((await f.call("POST", "/1296269/check", {})).status).toBe(502);
    expect(f.core.filter((c) => c.method === "POST")).toEqual([]);
  });

  it("nor is core being down", async () => {
    const f = fixture({ coreStatus: 500 });
    expect((await f.call("POST", "/account", { repoUrl: REPO_URL })).status).toBe(503);
    expect((await f.call("POST", "/1296269/check", {})).status).toBe(503);
  });
});

describe("the file", () => {
  const codesSent = async (answer: Answer) => {
    const f = fixture({ github: { [FILE]: answer } });
    await f.call("POST", "/file", { repoUrl: REPO_URL });
    return (f.core[0]!.body as { codes: unknown }).codes;
  };

  it("is read from the default branch, and only its codes go on", async () => {
    expect(await codesSent(json(fileOf(`hello\n${CODE}\nsecret words`)))).toEqual([CODE]);
    expect(await codesSent(json(fileOf("nothing")))).toEqual([]);
  });

  it("is missing, apart from being there with no code", async () => {
    expect(await codesSent(GONE)).toBeNull();
    expect(await codesSent(json([{ type: "file", name: "x" }]))).toEqual([]);
    expect(await codesSent(json({ type: "file", encoding: "none", content: "", size: 5_000_000 }))).toEqual([]);
  });
});

describe("checking a proof again", () => {
  it("asks by number, and reads the file only for a proof by file", async () => {
    const byAccount = fixture();
    expect((await byAccount.call("POST", "/1296269/check", {})).json.data).toEqual({ proof: summary("account") });
    expect(byAccount.asked.map((a) => a.url)).toEqual([BY_ID]);
    expect(byAccount.core[1]).toMatchObject({ path: "/repo-proofs/1296269/check", body: { method: "account", repo: FACTS, codes: null } });

    const byFile = fixture({ held: Response.json({ data: { proof: summary("file") } }) });
    await byFile.call("POST", "/1296269/check", {});
    expect(byFile.asked.map((a) => a.url)).toEqual([BY_ID, FILE]);
    expect(byFile.core[1]!.body).toEqual({ method: "file", repo: FACTS, codes: [CODE] });
  });

  it("tells core when the public cannot see it any more", async () => {
    const f = fixture({ github: { [BY_ID]: GONE }, held: Response.json({ data: { proof: summary("file") } }) });
    await f.call("POST", "/1296269/check", {});
    expect(f.core[1]!.body).toEqual({ method: "file", repo: null, codes: null });
  });

  it("does not take another repository's answer for this one", async () => {
    const f = fixture({ github: { [BY_ID]: json({ ...ANSWER, id: 5 }) } });
    expect((await f.call("POST", "/1296269/check", {})).status).toBe(502);
  });

  it("asks GitHub nothing about a proof nobody has, and works without a request", async () => {
    const f = fixture({ held: Response.json({ error: {} }, { status: 404 }) });
    expect((await f.call("POST", "/1296269/check", {})).status).toBe(404);
    expect(await recheckRepoProof({ subjectId: ADA, repoId: "1296269", requestId: "r" }, f.env, f.CORE)).toEqual({ ok: false, why: "unknown" });
    expect(f.asked).toEqual([]);
  });
});

describe("who may ask", () => {
  it("a signed-in person, and nobody else reaches GitHub", async () => {
    const f = fixture();
    expect((await f.call("POST", "/account", { repoUrl: REPO_URL }, {})).status).toBe(401);
    expect((await f.call("POST", "/account", { repoUrl: REPO_URL }, { authorization: "Bearer opa_agent" })).status).toBe(401);
    expect(f.asked).toEqual([]);
    const bot = fixture({ subjectId: "sp_1" });
    expect((await bot.call("POST", "/account", { repoUrl: REPO_URL })).status).toBe(403);
    expect(bot.asked).toEqual([]);
  });

  it("so often in an hour, and reading the list is not counted", async () => {
    const f = fixture();
    for (let i = 0; i < AUTH_RATE_LIMITS.repoProof.limit; i += 1) expect((await f.call("POST", "/account", { repoUrl: REPO_URL })).status).toBe(200);
    const refused = await f.call("POST", "/account", { repoUrl: REPO_URL });
    expect([refused.status, refused.headers.get("retry-after")]).toEqual([429, "180"]);
    expect((await f.call("GET", "")).status).toBe(200);
    expect(f.asked).toHaveLength(AUTH_RATE_LIMITS.repoProof.limit);
  });

  it("by the method each route has", async () => {
    const f = fixture();
    expect((await f.call("POST", "", {})).status).toBe(405);
    expect((await f.call("GET", "/code")).status).toBe(405);
    expect((await f.call("GET", "/1296269/check")).status).toBe(405);
    for (const path of ["/", "/0/check", "/1296269", "/code/", "/x"]) expect([path, (await f.call("POST", path, {})).status]).toEqual([path, 404]);
  });
});
