/**
 * More senses (Capability API 1.743): up to 12 in `combat.senses`, 8 before. 5e's Ring of X-ray
 * Vision is its ninth.
 *
 *   - A ruleset takes 12 senses; a 13th is refused.
 *   - The install gate on more than 8.
 */
import assert from "node:assert/strict";
import { parseRulesetDefinition } from "../../../../packages/shared/src/index.js";
import { fiveEText, getCapabilityPackageInstallIssue, manifest } from "../../fixtures/ruleset-harness.js";

const document = (count: number) => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  doc.combat.senses = Array.from({ length: count }, (_, index) => ({
    id: `sense_${index}`,
    label: `Sense ${index}`,
  }));
  return doc;
};

// ── Twelve fit, thirteen do not ──
assert.equal(parseRulesetDefinition(document(12)).ok, true);
assert.equal(parseRulesetDefinition(document(13)).ok, false);

// ── The install gate ──
const gate =
  "A ruleset with more than 8 senses (combat.senses) requires schemaVersion 2 and capabilityApi 1.743 or newer";
assert.equal(getCapabilityPackageInstallIssue(manifest(742) as never, document(9)), gate);
assert.notEqual(getCapabilityPackageInstallIssue(manifest(743) as never, document(9)), gate);
assert.notEqual(getCapabilityPackageInstallIssue(manifest(742) as never, document(8)), gate);

console.log("Senses twelve: a ruleset takes up to 12 senses, 8 before; gated at 1.743.");
