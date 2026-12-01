// The S8 repo read's parsing and observation semantics (OX3).

import { checksHealth, observeRepo, parseGithubRepo, treeHealth } from "@openproduct-gateway/github";

describe("parseGithubRepo — the host is pinned, the slugs are strict", () => {
  it("accepts the canonical shape, with .git and trailing slash tolerated", () => {
    expect(parseGithubRepo("https://github.com/acme/thing")).toEqual({ owner: "acme", repo: "thing" });
    expect(parseGithubRepo("https://github.com/acme/thing.git")).toEqual({ owner: "acme", repo: "thing" });
    expect(parseGithubRepo("https://github.com/acme/thing/")).toEqual({ owner: "acme", repo: "thing" });
  });

  it("refuses every other host, protocol, and shape — the SSRF answer is structural", () => {
    expect(parseGithubRepo("https://evil.test/acme/thing")).toBeNull();
    expect(parseGithubRepo("http://github.com/acme/thing")).toBeNull();
    expect(parseGithubRepo("https://github.com/acme")).toBeNull();
    expect(parseGithubRepo("https://github.com/acme/thing/tree/main")).toBeNull();
    expect(parseGithubRepo("https://github.com/../thing")).toBeNull();
    expect(parseGithubRepo("not a url")).toBeNull();
  });
});

describe("observeRepo", () => {
  it("200 → public, with the declared licence", async () => {
    const fetchImpl = (async () =>
      Response.json({ private: false, license: { spdx_id: "Apache-2.0" } })) as typeof fetch;
    expect(await observeRepo("a", "b", undefined, fetchImpl)).toEqual({
      ok: true,
      observation: { linked: true, visibility: "public", licence: "Apache-2.0", name: null, description: null, topics: null, language: null, pushedAt: null, openIssues: null, hasReadme: null, hasTests: null, buildsPassing: null },
    });
  });

  it("NOASSERTION is not a licence", async () => {
    const fetchImpl = (async () =>
      Response.json({ private: false, license: { spdx_id: "NOASSERTION" } })) as typeof fetch;
    const result = await observeRepo("a", "b", undefined, fetchImpl);
    expect(result).toEqual({
      ok: true,
      observation: { linked: true, visibility: "public", licence: null, name: null, description: null, topics: null, language: null, pushedAt: null, openIssues: null, hasReadme: null, hasTests: null, buildsPassing: null },
    });
  });

  it("404 is an ANSWER: private-or-nonexistent, which the publish gate treats alike", async () => {
    const fetchImpl = (async () => new Response("nope", { status: 404 })) as typeof fetch;
    expect(await observeRepo("a", "b", undefined, fetchImpl)).toEqual({
      ok: true,
      observation: { linked: true, visibility: "private", licence: null, name: null, description: null, topics: null, language: null, pushedAt: null, openIssues: null, hasReadme: null, hasTests: null, buildsPassing: null },
    });
  });

  it("an outage (or the anonymous rate limit) is NOT an observation", async () => {
    const rateLimited = (async () => new Response("limit", { status: 403 })) as typeof fetch;
    expect(await observeRepo("a", "b", undefined, rateLimited)).toEqual({ ok: false });
    const down = (async () => {
      throw new Error("down");
    }) as typeof fetch;
    expect(await observeRepo("a", "b", undefined, down)).toEqual({ ok: false });
  });

  it("sends the optional token when configured (OX-D headroom)", async () => {
    let auth: string | null = null;
    const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      auth = new Headers(init?.headers).get("authorization");
      return Response.json({ private: false, license: null });
    }) as typeof fetch;
    await observeRepo("a", "b", "ghs_token", fetchImpl);
    expect(auth).toBe("Bearer ghs_token");
  });
});

describe("IN2 — what the repository says about itself", () => {
  it("reads the name, description and topics that were already in the response", async () => {
    // No extra request: this shape was always coming back, and the first
    // version of `observeRepo` simply did not read three of its fields.
    const fetchImpl = (async () =>
      Response.json({
        private: false,
        license: { spdx_id: "MIT" },
        name: "kettleworks",
        description: "Boils  water,\ncarefully",
        topics: ["TypeScript", "Cloudflare"],
      })) as typeof fetch;
    const result = await observeRepo("a", "b", undefined, fetchImpl);
    expect(result).toEqual({
      ok: true,
      observation: {
        linked: true,
        visibility: "public",
        licence: "MIT",
        name: "kettleworks",
        // Collapsed: a GitHub description carries newlines, and this string
        // is rendered.
        description: "Boils water, carefully",
        topics: ["typescript", "cloudflare"],
        language: null,
        pushedAt: null,
        openIssues: null,
        hasReadme: null,
        hasTests: null,
        buildsPassing: null,
      },
    });
  });

  it("repeats nothing a private repository says", async () => {
    // THE PRIVACY RULE. A token that can see a private repo gets this whole
    // shape back; copying its description onto a public listing would
    // publish something nobody chose to publish. The visibility is the
    // observation here — the words are not ours to take.
    const fetchImpl = (async () =>
      Response.json({
        private: true,
        license: { spdx_id: "MIT" },
        name: "secret-thing",
        description: "The unannounced product",
        topics: ["stealth"],
      })) as typeof fetch;
    const result = await observeRepo("a", "b", "tok", fetchImpl);
    expect(result).toEqual({
      ok: true,
      observation: {
        linked: true,
        visibility: "private",
        licence: "MIT",
        name: null,
        description: null,
        topics: null,
        language: null,
        pushedAt: null,
        openIssues: null,
        hasReadme: null,
        hasTests: null,
        buildsPassing: null,
      },
    });
  });

  it("bounds what it takes from somebody else's API", async () => {
    // An unbounded list from an external API is an unbounded page, and a
    // description is free text a stranger wrote.
    const fetchImpl = (async () =>
      Response.json({
        private: false,
        description: "x".repeat(900),
        topics: [...Array(40).keys()].map((i) => `topic-${i}`).concat(["y".repeat(80)]),
      })) as typeof fetch;
    const result = await observeRepo("a", "b", undefined, fetchImpl);
    if (!result.ok) throw new Error("expected an observation");
    expect(result.observation.description).toHaveLength(500);
    expect(result.observation.topics).toHaveLength(20);
    expect(result.observation.topics!.every((t) => t.length <= 64)).toBe(true);
  });

  it("distinguishes a repository with no topics from one that answered none", async () => {
    // `[]` is an answer, `null` is the absence of one (OPC-C).
    const withNone = (async () => Response.json({ private: false, topics: [] })) as typeof fetch;
    const withoutField = (async () => Response.json({ private: false })) as typeof fetch;
    const a = await observeRepo("a", "b", undefined, withNone);
    const b = await observeRepo("a", "b", undefined, withoutField);
    expect(a.ok && a.observation.topics).toEqual([]);
    expect(b.ok && b.observation.topics).toBeNull();
  });
});

describe("repo health (2026-12-01): README, tests and builds, read from a public repository", () => {
  const REPO = "https://api.github.com/repos/a/b";
  /** A fetch that answers each GitHub address this read asks for. */
  const github = (answers: Record<string, unknown>, seen: string[] = []) =>
    (async (input: RequestInfo | URL) => {
      const url = String(input);
      seen.push(url);
      if (!(url in answers)) return new Response("nope", { status: 404 });
      const answer = answers[url];
      return answer instanceof Response ? answer : Response.json(answer);
    }) as typeof fetch;

  it("reads the tree and the head's checks of the default branch, and nothing else", async () => {
    const seen: string[] = [];
    const result = await observeRepo(
      "a",
      "b",
      undefined,
      github(
        {
          [REPO]: { private: false, license: null, default_branch: "main" },
          [`${REPO}/git/trees/main?recursive=1`]: {
            truncated: false,
            tree: [
              { path: "README.md", type: "blob" },
              { path: "src", type: "tree" },
              { path: "src/app.ts", type: "blob" },
              { path: "src/app.test.ts", type: "blob" },
            ],
          },
          [`${REPO}/commits/main/check-runs?per_page=100`]: {
            check_runs: [
              { status: "completed", conclusion: "success" },
              { status: "completed", conclusion: "skipped" },
            ],
          },
        },
        seen,
      ),
    );
    expect(result.ok && result.observation).toMatchObject({ hasReadme: true, hasTests: true, buildsPassing: true });
    // The pinned host, and the branch GitHub named — never anything typed.
    expect(seen.every((url) => url.startsWith(`${REPO}`))).toBe(true);
    expect(seen).toHaveLength(3);
  });

  it("a failed check is a no; no README and no tests in a whole tree are a no", async () => {
    const result = await observeRepo(
      "a",
      "b",
      undefined,
      github({
        [REPO]: { private: false, default_branch: "main" },
        [`${REPO}/git/trees/main?recursive=1`]: { truncated: false, tree: [{ path: "index.js", type: "blob" }] },
        [`${REPO}/commits/main/check-runs?per_page=100`]: {
          check_runs: [
            { status: "completed", conclusion: "success" },
            { status: "completed", conclusion: "failure" },
          ],
        },
      }),
    );
    expect(result.ok && result.observation).toMatchObject({ hasReadme: false, hasTests: false, buildsPassing: false });
  });

  it("an outage on either read is NOT an observation: those facts stay unread", async () => {
    const result = await observeRepo(
      "a",
      "b",
      undefined,
      github({
        [REPO]: { private: false, license: { spdx_id: "MIT" }, default_branch: "main" },
        [`${REPO}/git/trees/main?recursive=1`]: new Response("limit", { status: 403 }),
        [`${REPO}/commits/main/check-runs?per_page=100`]: new Response("down", { status: 502 }),
      }),
    );
    // The repository read itself still stands.
    expect(result.ok && result.observation).toMatchObject({
      visibility: "public",
      licence: "MIT",
      hasReadme: null,
      hasTests: null,
      buildsPassing: null,
    });
  });

  it("asks nothing more of a private repository, or of a branch name that is not one", async () => {
    const seen: string[] = [];
    await observeRepo("a", "b", "token", github({ [REPO]: { private: true, default_branch: "main" } }, seen));
    await observeRepo("a", "b", undefined, github({ [REPO]: { private: false, default_branch: "../x" } }, seen));
    expect(seen).toEqual([REPO, REPO]);
  });

  it("a truncated tree is a partial answer: what it found is true, what it did not is unread", () => {
    expect(treeHealth(["docs/guide.md"], true)).toEqual({ hasReadme: null, hasTests: null });
    expect(treeHealth(["README", "tests/"], true)).toEqual({ hasReadme: true, hasTests: true });
    expect(treeHealth(["readme.rst", "lib/"], false)).toEqual({ hasReadme: true, hasTests: false });
  });

  it("finds tests by the conventions of the common languages, and only README at the root", () => {
    for (const path of [
      "tests/",
      "packages/db/test/",
      "web/__tests__/",
      "spec/",
      "e2e/",
      "src/thing.test.ts",
      "src/thing.spec.js",
      "pkg/x_test.go",
      "app/test_models.py",
    ]) {
      expect([path, treeHealth([path], false).hasTests]).toEqual([path, true]);
    }
    for (const path of ["src/contest.ts", "latest/", "attestation.md", "testimonials/"]) {
      expect([path, treeHealth([path], false).hasTests]).toEqual([path, false]);
    }
    expect(treeHealth(["docs/README.md"], false).hasReadme).toBe(false);
  });

  it("builds: any failure is a no, a success with none failed is a yes, nothing finished is unread", () => {
    expect(checksHealth([])).toBeNull();
    expect(checksHealth([{ status: "in_progress", conclusion: null }])).toBeNull();
    expect(checksHealth([{ status: "completed", conclusion: "skipped" }])).toBeNull();
    expect(checksHealth([{ status: "completed", conclusion: "success" }])).toBe(true);
    for (const bad of ["failure", "timed_out", "cancelled", "action_required", "startup_failure"]) {
      expect([bad, checksHealth([{ status: "completed", conclusion: "success" }, { status: "completed", conclusion: bad }])]).toEqual([bad, false]);
    }
  });
});
