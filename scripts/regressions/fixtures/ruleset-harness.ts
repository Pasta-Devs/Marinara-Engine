/**
 * What most game-ruleset regressions start from: the 5e example's text, a package manifest at a given Capability API
 * minor, the parse and event helpers, and the install gate. The gate reads only the manifest and document it is given,
 * so a file that takes it from here needs no temporary DATA_DIR.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  parseRulesetDefinition,
  type RulesetCombatEvent,
  type RulesetDefinition,
} from "../../../packages/shared/src/index.js";

export { getCapabilityPackageInstallIssue } from "../../../packages/server/src/services/capability-packages/package-install-gate.js";

export const fiveEText = readFileSync(
  fileURLToPath(new URL("../../../docs/development/ruleset-5e-2014.example.json", import.meta.url)),
  "utf8",
);

/** A ruleset package's manifest that declares Capability API 1.`minor`. */
export const manifest = (minor: number) => ({
  schemaVersion: 2,
  capabilityApi: { major: 1, minor },
  id: "fivee",
  name: "5e",
  version: "1.0.0",
  kind: ["ruleset"],
  entrypoints: {},
  contributions: { assets: { paths: ["ruleset.json"] } },
  files: [{ path: "ruleset.json", sha256: "0".repeat(64), bytes: 10 }],
  permissions: [],
  restartRequired: false,
});

export const parsed = (document: unknown): RulesetDefinition => {
  const result = parseRulesetDefinition(document);
  assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
  return result.definition;
};

export const refused = (document: unknown, pattern: RegExp) => {
  const result = parseRulesetDefinition(document);
  assert.equal(result.ok, false, `should be refused: ${pattern}`);
  if (!result.ok) assert.match(result.issues.join("; "), pattern);
};

export const of = <T extends RulesetCombatEvent["type"]>(events: RulesetCombatEvent[], type: T) =>
  events.filter((one): one is Extract<RulesetCombatEvent, { type: T }> => one.type === type);
