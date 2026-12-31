// Continue with GitHub and Google, against both halves (openproduct on its own,
// step 5): the provider, which says who somebody is, and core, which knows
// whose account that is. Neither is real here. What a real provider answers is
// from its documentation, and is not proven until openproduct is registered.

import { isOpenproductSessionToken } from "@openproduct/contracts";
import type { Env } from "@openproduct-gateway/env";
import { resetBuckets } from "@openproduct-gateway/ratelimit";
import { route } from "@openproduct-gateway/router";

const BASE = "https://gw.test/v1/openproduct/auth/provider";
const SUBJECT = "usr_0123456789abcdef0123456789abcdef";
const PENDING = `opw_${"p".repeat(43)}`;
const VERIFIER = "v".repeat(43);
const STATE = "s".repeat(43);
const CHALLENGE = "c".repeat(43);

interface Call {
  url: string;
  headers: Record<string, string>;
  body: string;
}

interface Over {
  subjectId?: string | null;
  github?: { token?: unknown; tokenStatus?: number; user?: unknown; userStatus?: number };
  claims?: Record<string, unknown>;
  env?: Partial<Env>;
  mintFails?: boolean;
}

const b64 = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString("base64url");
const CLAIMS = { iss: "https://accounts.google.com", aud: "google-id", sub: "110248495921238986420", name: "Ada Löv", exp: 4_102_444_800 };

let restore: () => void = () => {};
afterEach(() => restore());
beforeEach(() => resetBuckets());

function fixture(over: Over = {}) {
  const provider: Call[] = [];
  const core: Call[] = [];
  const real = globalThis.fetch;
  restore = () => {
    globalThis.fetch = real;
  };
  const record = (into: Call[], input: RequestInfo | URL, init?: RequestInit): string => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => (headers[k] = v));
    into.push({ url: String(input), headers, body: String(init?.body ?? "") });
    return String(input);
  };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = record(provider, input, init);
    if (url === "https://github.com/login/oauth/access_token") {
      return Response.json(over.github?.token ?? { access_token: "gho_x", token_type: "bearer", scope: "" }, { status: over.github?.tokenStatus ?? 200 });
    }
    if (url === "https://api.github.com/user") {
      return Response.json(over.github?.user ?? { id: 583231, login: "octocat", name: "The Octocat", email: "public@example.com" }, { status: over.github?.userStatus ?? 200 });
    }
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "ya29", id_token: `${b64({ alg: "RS256" })}.${b64({ ...CLAIMS, ...over.claims })}.sig` });
    }
    throw new Error(`unexpected ${url}`);
  }) as typeof fetch;
  const CORE = {
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = record(core, input, init);
      if (url.endsWith("/auth/provider/identify")) {
        return Response.json({ data: over.subjectId ? { subjectId: over.subjectId, pending: null } : { subjectId: null, pending: PENDING } });
      }
      if (url.endsWith("/auth/provider/create")) {
        return Response.json({ data: { subjectId: over.subjectId === undefined ? SUBJECT : over.subjectId } });
      }
      if (url.endsWith("/auth/sessions")) return Response.json({ data: { issued: true } }, { status: over.mintFails ? 500 : 201 });
      return new Response("{}", { status: 404 });
    },
  } as unknown as Fetcher;
  const env = {
    CORE,
    ENVIRONMENT: "test",
    SITE_ORIGIN: "https://openproduct.live",
    GITHUB_SIGN_IN_CLIENT_ID: "github-id",
    GITHUB_SIGN_IN_CLIENT_SECRET: "github-secret",
    GOOGLE_SIGN_IN_CLIENT_ID: "google-id",
    GOOGLE_SIGN_IN_CLIENT_SECRET: "google-secret",
    ...over.env,
  } as Env;
  const post = async (path: string, body: unknown) => {
    const res = await route(
      new Request(`${BASE}/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
      env,
    );
    const parsed = (await res.json()) as { data?: Record<string, unknown> };
    return { status: res.status, data: parsed.data ?? {}, text: JSON.stringify(parsed) };
  };
  const complete = (provider: "github" | "google", extra: object = {}) =>
    post("complete", { provider, code: "abc", codeVerifier: VERIFIER, ...extra });
  return { provider, core, post, complete };
}

describe("off to the provider", () => {
  it("asks GitHub for no scope and Google for no address, and comes back to this site only", async () => {
    const f = fixture();
    for (const [provider, host, clientId, scope] of [
      ["github", "github.com", "github-id", null],
      ["google", "accounts.google.com", "google-id", "openid profile"],
    ] as const) {
      const { status, data } = await f.post("start", { provider, state: STATE, codeChallenge: CHALLENGE, redirectUri: "https://evil.example/cb" });
      expect(status).toBe(200);
      const url = new URL(String(data.url));
      expect(url.host).toBe(host);
      expect(url.searchParams.get("client_id")).toBe(clientId);
      expect(url.searchParams.get("scope")).toBe(scope);
      expect(url.search).not.toMatch(/email/);
      expect(url.searchParams.get("redirect_uri")).toBe("https://openproduct.live/auth/provider/callback");
      expect(url.searchParams.get("state")).toBe(STATE);
      expect(url.searchParams.get("code_challenge")).toBe(CHALLENGE);
      expect(url.searchParams.get("code_challenge_method")).toBe("S256");
      expect(String(data.url)).not.toContain("secret");
    }
  });

  it("is not a way in where either half of its credentials is missing", async () => {
    const f = fixture({ env: { GITHUB_SIGN_IN_CLIENT_SECRET: "", GOOGLE_SIGN_IN_CLIENT_ID: " " } });
    for (const provider of ["github", "google"]) {
      expect((await f.post("start", { provider, state: STATE, codeChallenge: CHALLENGE })).status).toBe(503);
      expect((await f.complete(provider as "github")).status).toBe(503);
    }
    expect(f.provider).toEqual([]);
  });

  it("refuses a provider it does not know and a round trip with no state or challenge", async () => {
    const f = fixture();
    expect((await f.post("start", { provider: "gitlab", state: STATE, codeChallenge: CHALLENGE })).status).toBe(400);
    expect((await f.post("start", { provider: "github", state: "", codeChallenge: CHALLENGE })).status).toBe(400);
    expect((await f.post("start", { provider: "github", state: STATE })).status).toBe(400);
  });
});

describe("back from the provider", () => {
  it("signs in to the account the id leads to, with a session of our own", async () => {
    const f = fixture({ subjectId: SUBJECT });
    const { status, data } = await f.complete("github");
    expect(status).toBe(200);
    expect(data.outcome).toBe("signed_in");
    expect(isOpenproductSessionToken(String(data.token))).toBe(true);
    expect(JSON.parse(f.core[0]!.body)).toEqual({ provider: "github", providerId: "583231" });
    expect(JSON.parse(f.core[1]!.body)).toMatchObject({ subjectId: SUBJECT, token: data.token });
  });

  it("tells core an id and nothing else: no name, no address, no provider token", async () => {
    const f = fixture();
    await f.complete("github");
    await f.complete("google");
    const said = f.core.map((c) => c.body).join();
    expect(said).not.toMatch(/octocat|Octocat|Ada|example\.com|gho_|ya29/);
    expect(said).toContain("110248495921238986420");
  });

  it("asks before it makes an account, and shows the provider's name for them once", async () => {
    const f = fixture();
    expect((await f.complete("github")).data).toEqual({ outcome: "pending", pending: PENDING, name: "The Octocat" });
    expect((await f.complete("google")).data).toEqual({ outcome: "pending", pending: PENDING, name: "Ada Löv" });
    expect(f.core.some((c) => c.url.endsWith("/auth/sessions"))).toBe(false);
  });

  it("falls back to the GitHub login when there is no name", async () => {
    const f = fixture({ github: { user: { id: 1, login: "octocat", name: null } } });
    expect((await f.complete("github")).data.name).toBe("octocat");
  });

  it("hands no session to somebody who is only connecting", async () => {
    const f = fixture({ subjectId: SUBJECT });
    const { data, text } = await f.complete("github", { connecting: true });
    expect(data).toEqual({ outcome: "known" });
    expect(text).not.toContain("ops_");
    expect(f.core.some((c) => c.url.endsWith("/auth/sessions"))).toBe(false);
  });

  it("sends the code with its verifier and the same way back", async () => {
    const f = fixture();
    await f.complete("google");
    const sent = new URLSearchParams(f.provider[0]!.body);
    expect(sent.get("code_verifier")).toBe(VERIFIER);
    expect(sent.get("redirect_uri")).toBe("https://openproduct.live/auth/provider/callback");
    expect(sent.get("client_secret")).toBe("google-secret");
  });

  it("refuses a Google token made for another app, by somebody else, or that has ended", async () => {
    for (const claims of [{ aud: "another-app" }, { iss: "https://evil.example" }, { exp: 1 }, { sub: "ada@example.com" }, { sub: undefined }]) {
      resetBuckets();
      const f = fixture({ claims });
      expect((await f.complete("google")).status).toBe(401);
      expect(f.core).toEqual([]);
      restore();
    }
  });

  it("tells a spent code from a provider that is down", async () => {
    // GitHub answers a spent code with 200 and an error in the body.
    expect((await fixture({ github: { token: { error: "bad_verification_code" } } }).complete("github")).status).toBe(401);
    restore();
    expect((await fixture({ github: { tokenStatus: 502 } }).complete("github")).status).toBe(503);
    restore();
    expect((await fixture({ github: { userStatus: 500 } }).complete("github")).status).toBe(503);
  });

  it("says nothing was signed in when the session could not be kept", async () => {
    const { status, text } = await fixture({ subjectId: SUBJECT, mintFails: true }).complete("github");
    expect(status).toBe(503);
    expect(text).not.toContain("ops_");
  });

  it("is limited per address", async () => {
    const f = fixture();
    let last = 200;
    for (let i = 0; i < 61; i += 1) last = (await f.complete("github", { code: "" })).status;
    expect(last).toBe(429);
  });
});

describe("making the account", () => {
  it("signs in to the account core made", async () => {
    const { data } = await fixture().post("create", { pending: PENDING });
    expect(data.outcome).toBe("signed_in");
    expect(isOpenproductSessionToken(String(data.token))).toBe(true);
  });

  it("refuses one that was spent or waited too long, and anything that is not ours", async () => {
    expect((await fixture({ subjectId: null }).post("create", { pending: PENDING })).status).toBe(401);
    restore();
    const f = fixture();
    expect((await f.post("create", { pending: "opw_no" })).status).toBe(400);
    expect(f.core).toEqual([]);
  });
});
