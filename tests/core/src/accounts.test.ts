// Accounts and the ways into them, at the layer that remembers them
// (openproduct on its own, steps 3 and 5).

import { PENDING_WAY_TTL_MS, isPendingWayToken } from "@openproduct/contracts";
import {
  handleAddSignInWay,
  handleCreateAccount,
  handleGetSignInWays,
  handleIdentifyProvider,
  handleRemoveSignInWay,
  type AccountHandlerDeps,
} from "@openproduct-worker/handlers/accounts";
import type { ActorContext } from "@openproduct-worker/authorize";
import type { Env } from "@openproduct-worker/env";

const SUBJECT = "usr_0123456789abcdef0123456789abcdef";
const NOW = Date.parse("2026-12-31T12:00:00.000Z");
const AT = new Date(NOW).toISOString();
const env = { ENVIRONMENT: "test" } as Env;
const person = { subjectId: SUBJECT, subjectType: "user" } as ActorContext;
const bot = { subjectId: "sp_1", subjectType: "service_principal" } as unknown as ActorContext;

type Repo = AccountHandlerDeps["repo"];

/** A small store with the repository's own promises: once, never two, never the last. */
function store(seed: { accounts?: Record<string, string> } = {}) {
  const accounts = new Map(Object.entries(seed.accounts ?? {}));
  const pending = new Map<string, { provider: "github" | "google"; providerId: string; expiresAt: string }>();
  const repo: Repo = {
    getAccount: async () => null,
    getCredential: async () => null,
    findAccountByProvider: async (provider, id) => accounts.get(`${provider}:${id}`) ?? null,
    createAccount: async ({ subjectId, provider, providerId }) => {
      if (accounts.has(`${provider}:${providerId}`)) return false;
      accounts.set(`${provider}:${providerId}`, subjectId);
      return true;
    },
    addSignInWay: async ({ subjectId, provider, providerId }) => {
      const holder = accounts.get(`${provider}:${providerId}`);
      if (holder !== undefined) return holder === subjectId ? "already" : "taken";
      accounts.set(`${provider}:${providerId}`, subjectId);
      return "added";
    },
    removeSignInWay: async () => true,
    holdPendingWay: async (input) => {
      pending.set(input.tokenHash, input);
    },
    takePendingWay: async (hash, at) => {
      const row = pending.get(hash);
      if (!row || row.expiresAt <= at) return null;
      pending.delete(hash);
      return { provider: row.provider, providerId: row.providerId };
    },
  };
  const clock = { now: NOW };
  return { accounts, pending, clock, deps: { repo, now: () => clock.now } as AccountHandlerDeps };
}

const post = (body: unknown): Request =>
  new Request("https://openproduct.internal/x", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });

async function read(res: Response): Promise<{ status: number; data: Record<string, unknown> }> {
  return { status: res.status, data: ((await res.json()) as { data?: Record<string, unknown> }).data ?? {} };
}

const identify = async (s: ReturnType<typeof store>, body: unknown = { provider: "github", providerId: "42" }) =>
  read(await handleIdentifyProvider(env, post(body), "req_1", s.deps));

describe("GET /me/sign-in", () => {
  const ways = async (over: Partial<Repo>, actor = person) =>
    read(await handleGetSignInWays(env, "req_1", actor, { repo: { ...store().deps.repo, ...over } }));

  it("answers somebody nobody recorded as signing in with Orunbase", async () => {
    expect((await ways({})).data.ways).toEqual([{ way: "orunbase", addedAt: null }]);
  });

  it("names each way and since when, and no secret", async () => {
    const answer = await ways({
      getAccount: async () => ({ subjectId: SUBJECT, home: "openproduct", githubAddedAt: AT, googleAddedAt: null }),
      getCredential: async () => ({ verifier: "v".repeat(64), verifiedAt: AT }),
    });
    expect(answer.data).toEqual({ ways: [{ way: "github", addedAt: AT }, { way: "password", addedAt: AT }] });
  });

  it("asks for the asker's account and nobody else's, and is a person's", async () => {
    const asked: string[] = [];
    await ways({ getAccount: async (id) => (asked.push(id), null) });
    expect(asked).toEqual([SUBJECT]);
    expect((await ways({}, bot)).status).toBeGreaterThanOrEqual(400);
  });
});

describe("a proven way in", () => {
  it("leads to the account it leads to, and holds nothing", async () => {
    const s = store({ accounts: { "github:42": SUBJECT } });
    expect((await identify(s)).data).toEqual({ subjectId: SUBJECT, pending: null });
    expect(s.pending.size).toBe(0);
  });

  it("makes NO account when it leads nowhere: it is held, under a hash, until they answer", async () => {
    const s = store();
    const { data } = await identify(s);
    expect(data.subjectId).toBeNull();
    expect(isPendingWayToken(data.pending)).toBe(true);
    expect(s.accounts.size).toBe(0);
    expect([...s.pending.keys()][0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses a provider it does not know, and an id that could be an address", async () => {
    for (const body of [{ provider: "orunbase", providerId: "42" }, { provider: "google", providerId: "ada@example.com" }, {}, "nope"]) {
      expect((await identify(store(), body)).status).toBe(422);
    }
  });
});

describe("making the account", () => {
  const create = async (s: ReturnType<typeof store>, pending: unknown) =>
    read(await handleCreateAccount(env, post({ pending }), "req_1", s.deps));

  it("makes one, once, with an id of the shape every id here has", async () => {
    const s = store();
    const { data } = await identify(s);
    const made = await create(s, data.pending);
    expect(made.status).toBe(201);
    expect(made.data.subjectId).toMatch(/^usr_[0-9a-f]{32}$/);
    expect((await create(s, data.pending)).data.subjectId).toBeNull();
    expect(s.accounts.size).toBe(1);
  });

  it("makes nothing after fifteen minutes", async () => {
    const s = store();
    const { data } = await identify(s);
    s.clock.now += PENDING_WAY_TTL_MS;
    expect((await create(s, data.pending)).data.subjectId).toBeNull();
    expect(s.accounts.size).toBe(0);
  });

  it("two tabs, one person: the second gets the account the first made", async () => {
    const s = store();
    const first = await identify(s);
    const second = await identify(s);
    const made = await create(s, first.data.pending);
    expect((await create(s, second.data.pending)).data.subjectId).toBe(made.data.subjectId);
    expect(s.accounts.size).toBe(1);
  });

  it("refuses anything that is not a token of ours", async () => {
    expect((await create(store(), "opw_short")).status).toBe(422);
  });
});

describe("adding a way in to the asker's account", () => {
  const add = async (s: ReturnType<typeof store>, pending: unknown, actor = person) =>
    read(await handleAddSignInWay(env, post({ pending }), "req_1", actor, s.deps));

  it("adds it to the account of whoever is asking", async () => {
    const s = store();
    const { data } = await identify(s);
    expect((await add(s, data.pending)).data).toEqual({ outcome: "added", provider: "github" });
    expect(s.accounts.get("github:42")).toBe(SUBJECT);
  });

  it("never moves one that leads to somebody else", async () => {
    const s = store();
    const { data } = await identify(s);
    s.accounts.set("github:42", "usr_other");
    expect((await add(s, data.pending)).data.outcome).toBe("taken");
    expect(s.accounts.get("github:42")).toBe("usr_other");
  });

  it("says when it waited too long, and is refused to anything but a person", async () => {
    const s = store();
    const { data } = await identify(s);
    expect((await add(s, data.pending, bot)).status).toBeGreaterThanOrEqual(400);
    s.clock.now += PENDING_WAY_TTL_MS;
    expect((await add(s, data.pending)).data.outcome).toBe("expired");
  });
});

describe("taking a way out", () => {
  it("answers whether it went, and knows no other way", async () => {
    const s = store();
    expect((await read(await handleRemoveSignInWay(env, "req_1", person, "github", s.deps))).data).toEqual({ removed: true });
    expect((await handleRemoveSignInWay(env, "req_1", person, "orunbase", s.deps)).status).toBe(404);
    expect((await handleRemoveSignInWay(env, "req_1", bot, "github", s.deps)).status).toBeGreaterThanOrEqual(400);
  });
});
