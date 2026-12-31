// An account, and the ways into it (openproduct on its own, step 3).
//
// An account is a subject id. What openproduct keeps about it is who made the
// id and which ways in lead to it; never an address (I3), and never a name
// from a provider.
//
// `orunbase`  Continue with Orunbase. Every account the platform made has it.
// `password`  An email and a password. The password is checked here; the
//             platform still says which account an address belongs to.
// `github`,   The provider says who somebody is, and openproduct keeps only
// `google`    the provider's own opaque id for them.

/** Who made the subject id. */
export const ACCOUNT_HOMES = ["orunbase", "openproduct"] as const;
export type AccountHome = (typeof ACCOUNT_HOMES)[number];

/** The providers openproduct itself asks who somebody is. */
export const SIGN_IN_PROVIDERS = ["github", "google"] as const;
export type SignInProvider = (typeof SIGN_IN_PROVIDERS)[number];

export function isSignInProvider(value: unknown): value is SignInProvider {
  return typeof value === "string" && (SIGN_IN_PROVIDERS as readonly string[]).includes(value);
}

/** Every way into an account, in the order they are shown. */
export const SIGN_IN_WAYS = ["github", "google", "password", "orunbase"] as const;
export type SignInWay = (typeof SIGN_IN_WAYS)[number];

/** What each way is called, wherever it is named. */
export const SIGN_IN_WAY_WORDS: Record<SignInWay, string> = {
  github: "GitHub",
  google: "Google",
  password: "Email and password",
  orunbase: "Orunbase",
};

/**
 * A provider's id for a person: opaque, and it must not be able to carry an
 * address. GitHub's is a number; Google's `sub` is ASCII of at most 255.
 */
export const PROVIDER_ID_RE = /^[A-Za-z0-9._-]{1,255}$/;

export function isProviderId(value: unknown): value is string {
  return typeof value === "string" && PROVIDER_ID_RE.test(value);
}

/** One way in, as a settings page shows it. `addedAt` is null where nobody recorded it. */
export interface SignInWaySummary {
  way: SignInWay;
  addedAt: string | null;
}

/** The stored facts `signInWaysOf` reads. */
export interface AccountWays {
  home: AccountHome;
  githubAddedAt: string | null;
  googleAddedAt: string | null;
}

/**
 * The ways into one account. An account with no row was made by the platform
 * and nobody has added a way since, so it answers as one: a missing row never
 * reads as "no way in".
 */
export function signInWaysOf(
  account: AccountWays | null,
  password: { verifiedAt: string } | null,
): SignInWaySummary[] {
  const ways: SignInWaySummary[] = [];
  if (account?.githubAddedAt) ways.push({ way: "github", addedAt: account.githubAddedAt });
  if (account?.googleAddedAt) ways.push({ way: "google", addedAt: account.googleAddedAt });
  if (password) ways.push({ way: "password", addedAt: password.verifiedAt });
  if ((account?.home ?? "orunbase") === "orunbase") ways.push({ way: "orunbase", addedAt: null });
  return ways;
}

// ─── signing in with a provider (step 5) ──────────────────────────────────
//
// The provider answers "who is this", and there are three things to do next:
//
//   the id leads to an account   sign in to it
//   it leads nowhere             ask first: a new account, or one they have?
//   they are adding a way in     ask first: add it to this account?
//
// The question is what stops one person ending up with two accounts, so a
// first sign-in never makes one by itself. While they answer, a PENDING way in
// is held: the provider's id, behind a one-time token in their own browser,
// for fifteen minutes.

/** The website's address a provider sends people back to, on every environment. */
export const PROVIDER_CALLBACK_PATH = "/auth/provider/callback";

/** The gateway's three doors: where to send somebody, who came back, and make the account. */
export const PROVIDER_START_PATH = "/v1/openproduct/auth/provider/start";
export const PROVIDER_COMPLETE_PATH = "/v1/openproduct/auth/provider/complete";
export const PROVIDER_CREATE_PATH = "/v1/openproduct/auth/provider/create";
/** The asker's own ways in, on the signed-in plane. */
export const ME_SIGN_IN_PATH = "/v1/openproduct/me/sign-in";

export const PENDING_WAY_PREFIX = "opw_";
export const PENDING_WAY_TTL_MS = 15 * 60 * 1000;

export function isPendingWayToken(value: unknown): value is string {
  return typeof value === "string" && /^opw_[A-Za-z0-9_-]{43}$/.test(value);
}

export function pendingWayExpiry(now: number): string {
  return new Date(now + PENDING_WAY_TTL_MS).toISOString();
}

/** A new account's id: the shape every subject id here has, made by nobody else. */
export function mintSubjectId(): string {
  return `usr_${crypto.randomUUID().replace(/-/g, "")}`;
}

/** What `complete` answers. `name` is the provider's word for them: shown once, never stored. */
export type ProviderOutcome =
  | { outcome: "signed_in"; token: string; expiresAt: string }
  | { outcome: "pending"; pending: string; name: string | null }
  | { outcome: "known" };

/** What adding a way in came to. `expired` is a pending way that was spent, or took too long. */
export const ADD_WAY_OUTCOMES = ["added", "already", "taken", "full", "expired"] as const;
export type AddWayOutcome = (typeof ADD_WAY_OUTCOMES)[number];

/** The sentence for each, on the settings page. */
export function addWaySentence(outcome: AddWayOutcome | "known", provider: SignInProvider): string {
  const name = SIGN_IN_WAY_WORDS[provider];
  switch (outcome) {
    case "added":
      return `${name} is connected. You can sign in with it from now on.`;
    case "already":
      return `${name} was already connected to this account.`;
    case "taken":
    case "known":
      return `That ${name} account already signs in to an openproduct account. Sign out here and continue with ${name} to see which one.`;
    case "full":
      return `This account has a different ${name} account connected. Remove that one first.`;
    case "expired":
      return `Connecting ${name} took too long, and nothing changed. Try again.`;
  }
}
