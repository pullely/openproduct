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
