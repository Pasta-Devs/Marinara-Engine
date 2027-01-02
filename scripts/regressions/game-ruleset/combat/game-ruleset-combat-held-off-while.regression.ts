/**
 * Conditions held off while others hold (Capability API 1.528).
 *
 *   - Cloak of Displacement: its displacement does nothing while its wearer is restrained, or another
 *     condition stops them acting or moving (stunned, grappled), and holds again once that ends.
 *   - Refusals and the install gate.
 */
import assert from "node:assert/strict";
import {
  createRulesetEncounter,
  rulesetActiveConditions,
  rulesetCombatant,
  type RulesetStatBlock,
} from "../../../../packages/shared/src/index.js";
import {
  fiveEText,
  getCapabilityPackageInstallIssue,
  manifest,
  parsed,
  refused,
} from "../../fixtures/ruleset-harness.js";

const document = (heldOffWhile: unknown = { conditions: ["restrained"], effects: ["cannot-act", "speed-zero"] }) => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  doc.sheet.live.conditions.push({ id: "displaced", label: "Displaced" });
  doc.combat.conditions.push({
    condition: "displaced",
    effects: ["attacks-against-disadvantage"],
    heldOffWhile,
  });
  return doc;
};
const definition = parsed(document());
const block = {
  health: 20,
  defense: 12,
  initiativeModifier: 0,
  speed: 30,
  actions: [],
} as unknown as RulesetStatBlock;
const state = createRulesetEncounter({
  definition,
  seed: 1,
  roller: () => 10,
  combatants: [
    { id: "rogue", name: "Rogue", side: "party", block },
    { id: "foe", name: "Foe", side: "enemy", block },
  ],
});
const rogue = rulesetCombatant(state, "rogue")!;
rogue.tracked.push({ condition: "displaced", rounds: null });
const displaced = () =>
  rulesetActiveConditions(definition, definition.combat!, rogue, state).some((one) => one.condition === "displaced");
assert.ok(displaced(), "on by itself");
for (const holding of ["restrained", "stunned", "grappled", "incapacitated"]) {
  rogue.tracked.push({ condition: holding, rounds: 1 });
  assert.ok(!displaced(), `held off while ${holding}`);
  rogue.tracked = rogue.tracked.filter((one) => one.condition !== holding);
  assert.ok(displaced(), `back once ${holding} ends`);
}
rogue.tracked.push({ condition: "poisoned", rounds: 1 });
assert.ok(displaced(), "poisoned holds nothing off");

// ── Refusals ──
refused(document({}), /Say what holds it off/);
refused(document({ conditions: ["nowhere"] }), /Unknown condition "nowhere"/);
refused(document({ conditions: ["displaced"] }), /A condition can be blocked by other conditions, but not by itself/);
refused(document({ effects: ["sparkles"] }), /Invalid option|sparkles/);

// ── The install gate ──
{
  const gate =
    "A ruleset whose conditions are held off while their holder holds others or does what they name (heldOffWhile) requires schemaVersion 2 and capabilityApi 1.528 or newer";
  assert.equal(getCapabilityPackageInstallIssue(manifest(527) as never, document()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(528) as never, document()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(527) as never, JSON.parse(fiveEText)), gate);
}

console.log(
  "Held off while: Cloak of Displacement does nothing while its wearer is restrained, stunned, grappled or incapacitated, and holds again after; gated at 1.528.",
);
