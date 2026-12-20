/**
 * Up to 16 combat checks (Capability API 1.686): 5e's thieves' tools beside its skills.
 *
 *   - Sixteen parse; seventeen are refused.
 *   - The install gate, at more than twelve.
 */
import assert from "node:assert/strict";
import { parseRulesetDefinition } from "../../../../packages/shared/src/index.js";
import { fiveEText, getCapabilityPackageInstallIssue, manifest } from "../../fixtures/ruleset-harness.js";

const withChecks = (count: number) => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  const first = doc.combat.checks[0];
  for (let index = doc.combat.checks.length; index < count; index++) {
    const copy = structuredClone(first);
    delete copy.$comment;
    doc.combat.checks.push({ ...copy, id: `tools_${index}`, label: `Tools ${index}` });
  }
  doc.combat.checks = doc.combat.checks.slice(0, count);
  return doc;
};
const sixteen = parseRulesetDefinition(withChecks(16));
assert.ok(sixteen.ok, sixteen.ok ? "" : sixteen.issues.join("; "));
assert.equal(sixteen.definition.combat!.checks!.length, 16);
const seventeen = parseRulesetDefinition(withChecks(17));
assert.equal(seventeen.ok, false, "seventeen is too many");

{
  const gate = "A ruleset with more than 12 combat checks requires schemaVersion 2 and capabilityApi 1.686 or newer";
  assert.equal(getCapabilityPackageInstallIssue(manifest(685) as never, withChecks(13)), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(685) as never, withChecks(12)), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(686) as never, withChecks(16)), gate);
}

console.log("Sixteen combat checks: parsed, seventeen refused; more than twelve gated at 1.686.");
