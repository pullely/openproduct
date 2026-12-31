// Whose a repository is: what GitHub's answer has to say, and what each way of
// proving makes of it.

import { describe, expect, it } from "vitest";

import { mintOpaqueToken } from "./agent-credentials.js";
import {
  REPO_PROOF_CODES_MAX,
  REPO_PROOF_CODE_PREFIX,
  accountProofOutcome,
  isRepoFacts,
  repoFactsOf,
  repoProofCodeExpiry,
  repoProofCodesIn,
  repoProofLoss,
  type RepoFacts,
} from "./repo-proof.js";

const ANSWER = { id: 1296269, full_name: "Octocat/Hello-World", private: false, fork: false, owner: { id: 583231, login: "Octocat", type: "User" } };
const REPO: RepoFacts = { repoId: "1296269", name: "Octocat/Hello-World", ownerId: "583231", ownerIsPerson: true, isFork: false };
const code = (letter: string): string => `opv_${letter.repeat(43)}`;

describe("what GitHub says about a repository", () => {
  it("is its number, its name as GitHub spells it, and who owns it", () => {
    expect(repoFactsOf(ANSWER)).toEqual(REPO);
    expect(repoFactsOf({ ...ANSWER, fork: true, owner: { id: 9, type: "Organization" } })).toEqual({
      ...REPO, ownerId: "9", ownerIsPerson: false, isFork: true,
    });
  });

  it("says private apart from an answer that makes no sense", () => {
    expect(repoFactsOf({ ...ANSWER, private: true })).toBe("private");
    for (const broken of [
      null, "x", {}, { ...ANSWER, private: undefined }, { ...ANSWER, id: undefined }, { ...ANSWER, id: 0 }, { ...ANSWER, owner: null },
      { ...ANSWER, owner: { id: 583231 } }, { ...ANSWER, full_name: 7 }, { ...ANSWER, fork: "no" },
    ]) {
      expect(repoFactsOf(broken)).toBeNull();
    }
  });

  it("never takes a name that could lead somewhere else in an address", () => {
    for (const name of ["a/..", "a/.", "a/b/c", "a/b?c", "a/b#c", "a b/c", "/b", "a/", "a/%2e%2e"]) {
      expect([name, isRepoFacts({ ...REPO, name })]).toEqual([name, false]);
    }
    expect(isRepoFacts({ ...REPO, name: "a_corp/.github" })).toBe(true);
  });
});

describe("codes in a file", () => {
  it("finds every one, once, whatever is around them", () => {
    expect(repoProofCodesIn(`# ada\r\n${code("a")}\r\n- ${code("b")} (bob)\n${code("a")}\n`)).toEqual([code("a"), code("b")]);
    expect(repoProofCodesIn("nothing here")).toEqual([]);
  });

  it("finds the ones it gives out, and one saved two bytes a letter", () => {
    const minted = mintOpaqueToken(REPO_PROOF_CODE_PREFIX);
    expect(repoProofCodesIn(minted)).toEqual([minted]);
    expect(repoProofCodesIn([...minted].join("\0"))).toEqual([minted]);
  });

  it("is not fooled by a longer word, and stops counting", () => {
    expect(repoProofCodesIn(`${code("a")}a x${code("b")}`)).toEqual([]);
    const many = Array.from({ length: REPO_PROOF_CODES_MAX + 5 }, () => mintOpaqueToken(REPO_PROOF_CODE_PREFIX));
    expect(repoProofCodesIn(many.join("\n"))).toHaveLength(REPO_PROOF_CODES_MAX);
  });

  it("lasts seven days", () => {
    expect(repoProofCodeExpiry(Date.parse("2026-12-31T00:00:00.000Z"))).toBe("2027-01-07T00:00:00.000Z");
  });
});

describe("their own account", () => {
  it("proves what it owns, by number", () => {
    expect(accountProofOutcome(REPO, "583231")).toBe("proven");
    expect(accountProofOutcome(REPO, "583232")).toBe("not_yours");
    expect(accountProofOutcome(REPO, null)).toBe("no_github");
  });

  it("never proves an organization's, even with the same number", () => {
    expect(accountProofOutcome({ ...REPO, ownerIsPerson: false }, "583231")).toBe("organization");
    expect(accountProofOutcome({ ...REPO, ownerIsPerson: false }, null)).toBe("organization");
  });
});

describe("a proof that stops being true", () => {
  const byAccount = { method: "account", ownerId: "583231", codeHash: null } as const;
  const byFile = { method: "file", ownerId: "583231", codeHash: "h1" } as const;
  const now = { repo: REPO, codeHashes: ["h0", "h1"], githubId: "583231" };

  it("holds while nothing changed, and through a rename", () => {
    expect(repoProofLoss(byAccount, { ...now, codeHashes: [] })).toBeNull();
    expect(repoProofLoss(byFile, { ...now, githubId: null })).toBeNull();
    expect(repoProofLoss(byFile, { ...now, repo: { ...REPO, name: "Octocat/New-Name" } })).toBeNull();
  });

  it("ends when the public can no longer see the repository", () => {
    expect(repoProofLoss(byAccount, { ...now, repo: null })).toBe("not_public");
    expect(repoProofLoss(byFile, { ...now, repo: null })).toBe("not_public");
  });

  it("ends when it changes hands, though the file went along", () => {
    const sold = { ...now, repo: { ...REPO, ownerId: "7" } };
    expect(repoProofLoss(byAccount, sold)).toBe("owner_changed");
    expect(repoProofLoss(byFile, sold)).toBe("owner_changed");
  });

  it("ends when the code is taken out, or GitHub is no longer a way in", () => {
    expect(repoProofLoss(byFile, { ...now, codeHashes: ["h0"] })).toBe("code_missing");
    expect(repoProofLoss(byAccount, { ...now, githubId: null })).toBe("github_disconnected");
  });
});
