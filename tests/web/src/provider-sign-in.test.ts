// Continue with GitHub and Google, the website's half (openproduct on its own,
// step 5): what the two cookies carry, and the rules the routes keep.

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  askComplete,
  decodeHandshake,
  decodePendingWay,
  enabledProviders,
  encodeHandshake,
  encodePendingWay,
  settingsAfter,
} from "@openproduct-web/app/auth/provider/provider";
import { sanitizeReturnTo, AUTH_ERROR_COPY } from "@openproduct-web/app/auth/auth";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "../../../web/src/app");
const read = (file: string) => readFileSync(join(APP, file), "utf-8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const PENDING = `opw_${"p".repeat(43)}`;

describe("which buttons there are", () => {
  it("draws none until the build names one, in one order, and never a name it does not know", () => {
    expect(enabledProviders(undefined)).toEqual([]);
    expect(enabledProviders("")).toEqual([]);
    expect(enabledProviders("google, github")).toEqual(["github", "google"]);
    expect(enabledProviders("gitlab,github")).toEqual(["github"]);
  });
});

describe("what is remembered on the way", () => {
  it("brings the round trip back as it left", () => {
    const handshake = { provider: "github", state: "s", verifier: "v", connecting: true, returnTo: "/me?x=1" } as const;
    expect(decodeHandshake(encodeHandshake(handshake))).toEqual(handshake);
  });

  it("brings a waiting way in back, with a name in any script", () => {
    const way = { provider: "google", pending: PENDING, name: "അദ Löv", returnTo: null } as const;
    expect(decodePendingWay(encodePendingWay(way))).toEqual(way);
  });

  it("reads nothing into a cookie that was changed", () => {
    for (const raw of [null, "", "%%%", btoa("[]"), btoa("null"), "x".repeat(5000)]) {
      expect(decodeHandshake(raw)).toBeNull();
      expect(decodePendingWay(raw)).toBeNull();
    }
    expect(decodePendingWay(encodePendingWay({ provider: "github", pending: "opw_no", name: null, returnTo: null }))).toBeNull();
    const elsewhere = encodePendingWay({ provider: "github", pending: PENDING, name: null, returnTo: "https://evil.example" });
    expect(decodePendingWay(elsewhere)!.returnTo).toBeNull();
  });

  it("can come back to its own questions after another sign-in, which the plain sign-in page cannot", () => {
    expect(sanitizeReturnTo("/signin/add")).toBe("/signin/add");
    expect(sanitizeReturnTo("/signin")).toBeNull();
  });
});

describe("asking the gateway", () => {
  const input = { provider: "github", code: "c", codeVerifier: "v", connecting: false } as const;
  const answering = (status: number, body: unknown = {}) =>
    askComplete(input, (async () => new Response(JSON.stringify(body), { status })) as typeof fetch);

  it("tells a sign-in that was refused from a service that did not answer", async () => {
    expect(await answering(200, { data: { outcome: "known" } })).toEqual({ ok: true, data: { outcome: "known" } });
    expect(await answering(401)).toEqual({ ok: false, why: "refused" });
    for (const status of [429, 500, 503]) expect(await answering(status)).toEqual({ ok: false, why: "unavailable" });
    expect(await answering(200, {})).toEqual({ ok: false, why: "unavailable" });
  });
});

describe("the routes", () => {
  const CALLBACK = read("auth/provider/callback/route.ts");

  it("checks the state before it reads anything else of the answer", () => {
    const state = CALLBACK.indexOf('query.get("state") !== handshake.state');
    expect(state).toBeGreaterThan(-1);
    for (const later of ['query.get("error")', 'query.get("code")', "askComplete({"]) {
      expect(CALLBACK.indexOf(later)).toBeGreaterThan(state);
    }
  });

  it("makes and connects only from a button on this site, never from a link", () => {
    for (const file of ["auth/provider/create/route.ts", "auth/provider/add/route.ts", "me/sign-in/remove/route.ts"]) {
      const route = read(file);
      expect(route).toContain("export async function POST(");
      expect(route).not.toContain("export async function GET(");
      expect(route).toContain("if (!sameOriginPost(request))");
    }
    expect(CALLBACK).not.toMatch(/askCreate|addSignInWay/);
  });

  it("has a sentence for every way it can fail", () => {
    for (const reason of ["handshake", "denied", "busy", "exchange", "unavailable"]) expect(AUTH_ERROR_COPY[reason]).toBeDefined();
    expect(settingsAfter("added", "github")).toBe("/me/settings?sign_in=added&provider=github#account");
  });

  it("asks both questions on pages that are never stored and never indexed", () => {
    for (const page of ["signin/new/page.tsx", "signin/add/page.tsx"]) {
      expect(read(page)).toContain('export const dynamic = "force-dynamic";');
      expect(read(page)).toContain("robots: { index: false }");
    }
  });
});
