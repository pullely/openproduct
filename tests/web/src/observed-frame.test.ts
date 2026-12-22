// What was read from the repository, on the product page: the Details card
// (`DetailsCard` in `[slug]/product-side.tsx`, RD-5).
//
// The card puts what the crew stated (the price) beside what was READ from the
// code (the licence, the last push, the open issues, what the repository has),
// so what is pinned is that the two stay tellable apart: a reading comes from
// the contract's closed vocabulary, carries its rule and the moment it was
// made in its title, is left out once it is too old to hold, and is left out,
// never shown as a zero, when nobody could make it.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  OBSERVED_SIGNALS,
  OBSERVED_SIGNAL_FORMULA,
  SIGNAL_STALE_AFTER_DAYS,
  formulaHref,
  observedRow,
  observedSentence,
} from "@openproduct/contracts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const read = (file: string) => readFileSync(resolve(APP_DIR, file), "utf-8");
const code = (file: string) =>
  read(file)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

const SIDE = "[slug]/product-side.tsx";
const LISTING = "[slug]/product-page.tsx";
/** The Details card's own source. */
const DETAILS = (() => {
  const source = code(SIDE);
  return source.slice(source.indexOf("export function DetailsCard("), source.indexOf("export function builtWithOf("));
})();
/** One row of it, from its label to the end of the row. */
const row = (label: string) => {
  const at = DETAILS.indexOf(`<Row label="${label}"`);
  return at === -1 ? "" : DETAILS.slice(at, DETAILS.indexOf("</Row>", at));
};

/** Every field a maintainer types. None of these may pass as a reading. */
const AUTHORED = [
  "tagline",
  "pitch",
  "category",
  "hosting",
  "pricing",
  "stack",
  "repoUrl",
  "liveUrl",
  "roleOpenings",
  "maintainers",
  "components",
] as const;

describe("an authored field can never pass as a reading", () => {
  it("has a closed vocabulary, and no authored field is in it", () => {
    // A reading on the card is looked up by its id in `OBSERVED_SIGNALS`, so
    // the guarantee is a property of that list rather than of the markup.
    for (const field of AUTHORED) {
      expect([field, (OBSERVED_SIGNALS as readonly string[]).includes(field)]).toEqual([
        field,
        false,
      ]);
    }
  });

  it("reads only the observed half of the projection", () => {
    // `observedRow` is handed the whole public profile, so what it TOUCHES is
    // the real boundary. It reads five keys and every one of them is a
    // reading of the repository.
    const row = observedRow(
      {
        observedAt: "2026-09-07T00:00:00.000Z",
        licence: "MIT",
        language: "TypeScript",
        lastCommitAt: "2026-09-06T00:00:00.000Z",
        openIssues: 3,
      },
      new Date("2026-09-08T00:00:00.000Z"),
    );
    const rendered = JSON.stringify(row);
    for (const field of AUTHORED) {
      expect([field, rendered.includes(field)]).toEqual([field, false]);
    }
  });

  it("takes each reading from the contract, never from the profile", () => {
    // A card that reached into the profile for a licence would be a second
    // place deciding what counts as observed, and when it stops.
    expect(DETAILS).toContain("observedRow(profile, new Date(now))");
    expect(DETAILS).not.toMatch(/profile\.(licence|language|lastCommitAt|openIssues|observedAt)\b/);
    expect(DETAILS).toContain("const valueOf = (id: ObservedSignalId) =>");
    expect(code(LISTING)).toContain("<DetailsCard profile={profile} now={now} />");
  });
});

describe("a reading is tellable from what the crew stated", () => {
  it("carries its rule and the moment it was read, in its title (OPC-4, OPC-7)", () => {
    expect(DETAILS).toContain("return signal ? `${observedSentence(id)} Read ${absoluteOf(signal.observedAt)}.` : undefined;");
    for (const [label, id] of [
      ["Licence", "licence"],
      ["Last code change", "lastCommit"],
      ["Open issues", "openIssues"],
    ] as const) {
      expect([label, row(label).includes(`title={noted("${id}")}`)]).toEqual([label, true]);
    }
    // What the repository has comes from the same read.
    expect(row("Has")).toContain("title={readNote}");
    expect(code(SIDE)).toContain("Seen in its repository. Read ${absoluteOf(observed[0].observedAt)}.");
    // The count of changes is a metric, and `MetricValue` carries its moment.
    expect(row("Changes in 7 days")).toContain("<MetricValue metric={changes} />");
    expect(code("ui/metric.tsx")).toContain("title={`Observed ${absoluteOf(metric.observedAt)}");
    // The title is on the value, where a reader points.
    expect(code(SIDE)).toMatch(/<dd [^>]*title=\{title\}>/);
  });

  it("has a sentence for every signal, and an address for its rule", () => {
    for (const id of OBSERVED_SIGNALS) {
      expect([id, observedSentence(id).length > 0]).toEqual([id, true]);
      expect([id, formulaHref(OBSERVED_SIGNAL_FORMULA[id]).startsWith("/docs/formulas#")]).toEqual([
        id,
        true,
      ]);
    }
  });

  it("says the price is the crew's own word, and gives it no moment", () => {
    expect(row("Price")).toContain("title={PRICING_PROVENANCE_NOTE}");
    expect(row("Price")).not.toContain("noted(");
  });
});

describe("a reading that no longer holds, or was never made, is left out", () => {
  // The card's own filter, run over the contract's row.
  const kept = (signals: ReturnType<typeof observedRow>) =>
    signals.filter((signal) => !signal.withdrawn && signal.value !== null).map((signal) => signal.id);
  const READ = "2026-09-07T00:00:00.000Z";
  const profile = { observedAt: READ, licence: "MIT", language: null, lastCommitAt: READ, openIssues: 0 };
  const after = (days: number) => new Date(Date.parse(READ) + days * 86_400_000);

  it("keeps the filter the card draws with", () => {
    expect(DETAILS).toContain(".filter((signal) => !signal.withdrawn && signal.value !== null);");
    expect(DETAILS).toContain("const has = observed.length > 0 ? repositoryHas(profile.repoHealth) : null;");
  });

  it("withdraws every reading together once the read is past its horizon", () => {
    expect(kept(observedRow(profile, after(1)))).toEqual(["licence", "lastCommit", "openIssues"]);
    expect(kept(observedRow(profile, after(SIGNAL_STALE_AFTER_DAYS + 1)))).toEqual([]);
  });

  it("leaves out what the read could not say, and keeps a zero somebody counted", () => {
    // None open is an answer; no answer is not a zero.
    expect(observedRow(profile, after(1)).find((signal) => signal.id === "openIssues")?.value).toBe("0");
    expect(kept(observedRow({ ...profile, licence: null, openIssues: null }, after(1)))).toEqual(["lastCommit"]);
    expect(kept(observedRow({ ...profile, observedAt: null }, after(1)))).toEqual([]);
    for (const [name, gate] of [
      ["Licence", "{licence ? ("],
      ["Last code change", "{lastCode ? ("],
      ["Changes in 7 days", "{changes ? ("],
      ["Open issues", "{issues ? ("],
      ["Has", "{has ? ("],
    ] as const) {
      expect([name, DETAILS.includes(gate)]).toEqual([name, true]);
      expect(DETAILS.indexOf(gate)).toBeLessThan(DETAILS.indexOf(`<Row label="${name}"`));
    }
  });

  it("names only what was seen to be there, and says nothing where nothing was", () => {
    const source = code(SIDE);
    const has = source.slice(source.indexOf("export function repositoryHas("), source.indexOf("function Row("));
    expect(has).toContain('health?.readme ? "README" : null, health?.tests ? "tests" : null, health?.builds ? "builds" : null');
    expect(has).toContain("if (has.length === 0) return null;");
    expect(source).not.toMatch(/Not detected|not detected|Unknown/);
  });

  it("draws no card at all when there is nothing to say", () => {
    expect(DETAILS).toContain("if (!pricing && !licence && !listed && !lastCode && !changes && !issues && !has) return null;");
  });

  it("still tells never read from no longer holding, in Repo health", () => {
    // The five checks are where a withdrawn answer stays, struck through.
    const health = code("[slug]/launch-health.tsx");
    expect(health).toContain('item.state === "withdrawn" ? "text-faint line-through"');
    expect(health).toContain("aria-label={item.state}");
    expect(health).toContain("formulaHref(item.formula)");
    expect(code(LISTING)).toContain("<LaunchHealth items={launchHealth(profile, new Date(now))} now={now} />");
  });
});
