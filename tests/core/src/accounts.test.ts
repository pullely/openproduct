// GET /me/sign-in: how somebody can sign in, and nothing that identifies them
// at a provider.

import { handleGetSignInWays, type AccountHandlerDeps } from "@openproduct-worker/handlers/accounts";
import type { ActorContext } from "@openproduct-worker/authorize";
import type { Env } from "@openproduct-worker/env";

const SUBJECT = "usr_0123456789abcdef0123456789abcdef";
const AT = "2026-12-31T12:00:00.000Z";
const env = { ENVIRONMENT: "test" } as Env;
const person = { subjectId: SUBJECT, subjectType: "user" } as ActorContext;

function deps(over: Partial<AccountHandlerDeps["repo"]> = {}): AccountHandlerDeps {
  return { repo: { getAccount: async () => null, getCredential: async () => null, ...over } };
}

async function ways(d: AccountHandlerDeps, actor = person): Promise<{ status: number; ways?: unknown }> {
  const res = await handleGetSignInWays(env, "req_1", actor, d);
  const body = (await res.json()) as { data?: { ways?: unknown } };
  return { status: res.status, ways: body.data?.ways };
}

describe("GET /me/sign-in", () => {
  it("answers somebody nobody recorded as signing in with Orunbase", async () => {
    expect(await ways(deps())).toEqual({ status: 200, ways: [{ way: "orunbase", addedAt: null }] });
  });

  it("names each way and since when", async () => {
    const d = deps({
      getAccount: async () => ({ subjectId: SUBJECT, home: "openproduct", githubAddedAt: AT, googleAddedAt: null }),
      getCredential: async () => ({ verifier: "v".repeat(64), verifiedAt: AT }),
    });
    const answer = await ways(d);
    expect(answer.ways).toEqual([
      { way: "github", addedAt: AT },
      { way: "password", addedAt: AT },
    ]);
    expect(JSON.stringify(answer)).not.toContain("vvvv");
  });

  it("asks for the asker's account and nobody else's", async () => {
    const asked: string[] = [];
    await ways(deps({ getAccount: async (id) => { asked.push(id); return null; } }));
    expect(asked).toEqual([SUBJECT]);
  });

  it("is a person's: a service principal is refused", async () => {
    const bot = { subjectId: "sp_1", subjectType: "service_principal" } as unknown as ActorContext;
    expect((await ways(deps(), bot)).status).toBeGreaterThanOrEqual(400);
  });
});
