// Proving that a public GitHub repository is somebody's.
//
// Two ways, and both read only what GitHub tells anybody:
//
//   account   the repository's owner is the GitHub account they sign in with
//   file      a code we gave them is in a file on its default branch, which
//             only somebody who can write there could have put in it
//
// A REPOSITORY IS ITS NUMBER, NEVER ITS NAME. Names are renamed, handed to
// somebody else and typed in any case; GitHub's id for one does none of that.
// The name kept beside it is only what to call it.
//
// "WE COULD NOT CHECK" IS NOT "IT IS NOT YOURS". GitHub being down or out of
// patience is never one of the outcomes below. It is an error, and nothing
// that was proven changes because of it.

/** The gateway's door. Off unless `REPO_PROOF_ENABLED` is "true". */
export const REPO_PROOFS_PATH = "/v1/openproduct/repo-proofs";

export const REPO_PROOF_METHODS = ["account", "file"] as const;
export type RepoProofMethod = (typeof REPO_PROOF_METHODS)[number];

/** The file a code goes in, at the top of the default branch. */
export const REPO_PROOF_FILE = "openproduct-proof.txt";
export const REPO_PROOF_CODE_PREFIX = "opv_";
/** Long enough for a change to be reviewed and merged. */
export const REPO_PROOF_CODE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Codes read from one file: several people may prove the same repository, a line each. */
export const REPO_PROOF_CODES_MAX = 50;

const CODE_RE = /(?<![A-Za-z0-9_-])opv_[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/g;

export function repoProofCodeExpiry(now: number): string {
  return new Date(now + REPO_PROOF_CODE_TTL_MS).toISOString();
}

/** Every code in a file's text, once each. Zero bytes go first: some editors save two bytes a letter. */
export function repoProofCodesIn(text: string): string[] {
  return [...new Set(text.replace(/\0/g, "").match(CODE_RE) ?? [])].slice(0, REPO_PROOF_CODES_MAX);
}

/** GitHub's number for a repository or an account, as text. */
const GITHUB_NUMBER_RE = /^[1-9][0-9]{0,19}$/;

export function isGithubNumber(value: unknown): value is string {
  return typeof value === "string" && GITHUB_NUMBER_RE.test(value);
}

/** `owner/name` as GitHub spells it. Never `.` or `..`, because it goes into an address. */
const REPO_NAME_RE = /^[A-Za-z0-9_-]{1,100}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;

/** What GitHub says about a PUBLIC repository, and all that a proof needs. */
export interface RepoFacts {
  readonly repoId: string;
  /** `owner/name`, as it is called now. */
  readonly name: string;
  readonly ownerId: string;
  /** A person's own account. False for an organization. */
  readonly ownerIsPerson: boolean;
  /** Anybody can fork anything: the fork is theirs, what it was forked from is not. */
  readonly isFork: boolean;
}

export function isRepoFacts(value: unknown): value is RepoFacts {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    isGithubNumber(v.repoId) &&
    typeof v.name === "string" && REPO_NAME_RE.test(v.name) &&
    isGithubNumber(v.ownerId) &&
    typeof v.ownerIsPerson === "boolean" &&
    typeof v.isFork === "boolean"
  );
}

/** GitHub's answer about a repository. "private" where it says so, null where it makes no sense. */
export function repoFactsOf(answer: unknown): RepoFacts | "private" | null {
  if (typeof answer !== "object" || answer === null) return null;
  const a = answer as { id?: unknown; full_name?: unknown; private?: unknown; fork?: unknown; owner?: { id?: unknown; type?: unknown } | null };
  if (a.private === true) return "private";
  if (a.private !== false || typeof a.owner?.type !== "string") return null;
  const facts = {
    repoId: String(a.id),
    name: a.full_name,
    ownerId: String(a.owner.id),
    ownerIsPerson: a.owner.type === "User",
    isFork: a.fork,
  };
  return isRepoFacts(facts) ? facts : null;
}

/**
 * What trying to prove one came to.
 *
 * `proven`        it is theirs
 * `not_public`    no public repository answers at that address
 * `no_github`     they do not sign in with GitHub: connect it, or use the file
 * `organization`  an organization owns it: use the file
 * `not_yours`     another person's GitHub account owns it
 * `no_code`       no code is waiting: never asked for, too old, or the
 *                 repository changed hands since. Ask for a new one
 * `file_missing`  the file is not on the default branch
 * `code_missing`  the file is there, and their code is not in it
 */
export const REPO_PROOF_OUTCOMES = [
  "proven",
  "not_public",
  "no_github",
  "organization",
  "not_yours",
  "no_code",
  "file_missing",
  "code_missing",
] as const;
export type RepoProofOutcome = (typeof REPO_PROOF_OUTCOMES)[number];

/** Does the asker's own GitHub account own it? `githubId` is null where they have none here. */
export function accountProofOutcome(
  repo: RepoFacts,
  githubId: string | null,
): Extract<RepoProofOutcome, "proven" | "organization" | "no_github" | "not_yours"> {
  if (!repo.ownerIsPerson) return "organization";
  if (githubId === null) return "no_github";
  return repo.ownerId === githubId ? "proven" : "not_yours";
}

/** Why a proof stopped being true. */
export const REPO_PROOF_LOSSES = ["not_public", "owner_changed", "github_disconnected", "code_missing"] as const;
export type RepoProofLoss = (typeof REPO_PROOF_LOSSES)[number];

/**
 * Is a proof still true? Null means yes.
 *
 * The code has to stay in the file: taking it out is how an organization
 * takes a proof back. And a file moves with its repository, so a new owner
 * ends the proof even where the code is still there.
 */
export function repoProofLoss(
  proof: { method: RepoProofMethod; ownerId: string; codeHash: string | null },
  now: { repo: RepoFacts | null; codeHashes: readonly string[]; githubId: string | null },
): RepoProofLoss | null {
  if (now.repo === null) return "not_public";
  if (proof.method === "account") {
    if (now.githubId === null) return "github_disconnected";
    return accountProofOutcome(now.repo, now.githubId) === "proven" ? null : "owner_changed";
  }
  if (now.repo.ownerId !== proof.ownerId) return "owner_changed";
  return proof.codeHash !== null && now.codeHashes.includes(proof.codeHash) ? null : "code_missing";
}

/** One proof, as its owner is shown it. */
export interface RepoProofSummary {
  readonly repoId: string;
  readonly name: string;
  readonly isFork: boolean;
  readonly method: RepoProofMethod;
  readonly provenAt: string;
  /** When GitHub last answered about it. */
  readonly checkedAt: string;
  /** Null while it holds. */
  readonly lost: { readonly reason: RepoProofLoss; readonly since: string } | null;
}
