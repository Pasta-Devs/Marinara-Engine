/**
 * An attack-vs-defense fight that reads the ruleset's own outcome bands (Capability API 1.855):
 * `combat.attackRoll.outcomes: "resolution"`, `onSuccess: "basic"` on a save, and
 * `combat.attackRoll.critical: "double-total"`.
 *
 * What is pinned here (the parse and the package gate):
 *   - Four margin bands, a single die with no natural results and no critical range are accepted.
 *   - Reading the bands is refused without `resolution.outcomes`, with outcomes read by total, with two
 *     dice, with a natural result, or beside a `criticalFrom`, each with a message naming the path.
 *   - `onSuccess: "basic"` is accepted on an action's save and a clause's save only under the switch.
 *   - `critical: "double-total"` parses without the switch.
 *   - A definition without the new keys parses as before.
 *   - A packaged ruleset that uses any of the three declares 1.855; one without them installs as before.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parseRulesetDefinition } from "../../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-ruleset-combat-degrees-"));
const previousDataDir = process.env.DATA_DIR;
process.env.DATA_DIR = dataDir;

try {
  const { getCapabilityPackageInstallIssue } =
    await import("../../../../packages/server/src/services/capability-packages/package-manager.service.js");
  const baseText = readFileSync(
    fileURLToPath(new URL("../../../../docs/development/ruleset-5e-2014.example.json", import.meta.url)),
    "utf8",
  );
  const doc = (edit?: (doc: Record<string, any>) => void) => {
    const document = JSON.parse(baseText) as Record<string, any>;
    edit?.(document);
    return document;
  };
  const issuesOf = (document: unknown) => {
    const result = parseRulesetDefinition(document);
    return result.ok ? [] : result.issues;
  };
  const bands = [
    { id: "crit_success", label: "Critical success", atLeast: 10, success: true, critical: true },
    { id: "success", label: "Success", atLeast: 0, success: true },
    { id: "failure", label: "Failure", atLeast: -10 },
    { id: "crit_failure", label: "Critical failure", critical: true },
  ];
  /** The example, reading its bands: four margin bands and an attack roll with no natural results. */
  const banded = (edit?: (doc: Record<string, any>) => void) =>
    doc((document) => {
      document.resolution.outcomes = { by: "margin", tiers: structuredClone(bands) };
      Object.assign(document.combat.attackRoll, { naturals: { max: "none", min: "none" }, outcomes: "resolution" });
      edit?.(document);
    });
  const refused = (document: unknown, pattern: RegExp) => {
    const issues = issuesOf(document);
    assert.ok(
      issues.some((issue) => pattern.test(issue)),
      `expected ${pattern}, got: ${issues.join(" | ") || "no issue"}`,
    );
  };

  // Unchanged: the example as it is, and none of the new keys, parses cleanly.
  assert.deepEqual(issuesOf(doc()), []);

  // Accepted: four margin bands.
  const accepted = parseRulesetDefinition(banded());
  assert.ok(accepted.ok, accepted.ok ? "" : accepted.issues.join("; "));
  assert.equal(accepted.definition.combat?.attackRoll?.outcomes, "resolution");
  assert.equal(accepted.definition.resolution.outcomes?.tiers.length, 4);
  // Outcomes declared by the default measure count as margin.
  assert.deepEqual(
    issuesOf(
      banded((document) => {
        delete document.resolution.outcomes.by;
      }),
    ),
    [],
  );

  // Refused: what the bands need.
  refused(
    banded((document) => {
      delete document.resolution.outcomes;
    }),
    /combat\.attackRoll\.outcomes: .*needs resolution\.outcomes read by "margin"/,
  );
  refused(
    banded((document) => {
      document.resolution.outcomes.by = "total";
      for (const tier of document.resolution.outcomes.tiers) if (tier.atLeast !== undefined) tier.atLeast += 20;
    }),
    /combat\.attackRoll\.outcomes: .*read by "margin"/,
  );
  refused(
    banded((document) => {
      document.combat.attackRoll.dice = { count: 2, sides: 10 };
    }),
    /combat\.attackRoll\.outcomes: .*single attack die/,
  );
  refused(
    banded((document) => {
      document.combat.attackRoll.naturals = { max: "critical", min: "none" };
    }),
    /combat\.attackRoll\.outcomes: .*naturals "none" and "none"/,
  );
  refused(
    banded((document) => {
      document.combat.attackRoll.naturals = { max: "none", min: "miss" };
    }),
    /combat\.attackRoll\.outcomes: .*naturals "none" and "none"/,
  );
  refused(
    banded((document) => {
      document.combat.attackRoll.criticalFrom = { const: 19 };
    }),
    /combat\.attackRoll\.outcomes: .*critical range/,
  );

  // A basic save: on an action's save and a clause's save, only with the switch.
  const basicSaves = (document: Record<string, any>) => {
    const creature = document.catalogs[0].entries;
    creature[1].creature.actions[1].save.onSuccess = "basic";
    creature[2].creature.actions[0].damage.plus[0].save.onSuccess = "basic";
  };
  const basic = parseRulesetDefinition(banded(basicSaves));
  assert.ok(basic.ok, basic.ok ? "" : basic.issues.join("; "));
  const basicIssues = issuesOf(doc(basicSaves));
  assert.equal(basicIssues.length, 2, basicIssues.join(" | "));
  for (const issue of basicIssues) {
    assert.match(
      issue,
      /catalogs\.0\.entries\.\d\.creature\.actions\.\d\..*onSuccess: A basic save .*outcomes "resolution"/,
    );
  }

  // A critical that doubles the whole blow needs no switch.
  const doubled = parseRulesetDefinition(
    doc((document) => {
      document.combat.attackRoll.critical = "double-total";
    }),
  );
  assert.ok(doubled.ok, doubled.ok ? "" : doubled.issues.join("; "));
  assert.equal(doubled.definition.combat?.attackRoll?.critical, "double-total");

  // The package gate: Capability API 1.855.
  const manifest = (minor: number) => ({
    schemaVersion: 2,
    capabilityApi: { major: 1, minor },
    builtAgainst: { engineVersion: "2.4.6", engineCommit: "0".repeat(40) },
    id: "combat-degrees",
    name: "Combat degrees",
    version: "0.1.0",
    description: "A packaged ruleset whose fights read its outcome bands.",
    engine: { min: "2.4.6", maxExclusive: "4.0.0" },
    kind: ["ruleset"],
    entrypoints: {},
    contributions: { assets: { paths: ["ruleset.json"] } },
    files: [{ path: "ruleset.json", sha256: "0".repeat(64), bytes: 10 }],
    permissions: [],
    restartRequired: false,
  });
  const gate = (minor: number, document: unknown) => getCapabilityPackageInstallIssue(manifest(minor) as any, document);
  for (const [what, document] of [
    ["outcomes", banded()],
    ["double-total", doc((d) => void (d.combat.attackRoll.critical = "double-total"))],
    ["basic", banded(basicSaves)],
  ] as const) {
    assert.match(gate(854, document) ?? "", /capabilityApi 1\.855/, `${what} is gated`);
    assert.equal(gate(855, document), null, `${what} installs at 1.855`);
  }
  assert.doesNotMatch(gate(854, doc()) ?? "", /1\.855/, "a ruleset without the new keys is not gated");

  console.log("combat degrees parse checks passed");
} finally {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  rmSync(dataDir, { recursive: true, force: true });
}
