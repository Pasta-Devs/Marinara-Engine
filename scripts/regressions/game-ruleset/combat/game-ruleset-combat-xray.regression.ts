/**
 * A sense that sees through walls (Capability API 1.719): 5e's Ring of X-ray Vision.
 *
 *   - Within its range a wall between keeps nothing from it; past its range the wall does.
 *   - Without it, the wall hides as before.
 *   - The install gate.
 */
import assert from "node:assert/strict";
import { createRulesetEncounter, rulesetCanSee, rulesetCombatant } from "../../../../packages/shared/src/index.js";
import { fiveEText, getCapabilityPackageInstallIssue, manifest, parsed } from "../../fixtures/ruleset-harness.js";

const document = () => {
  const doc = JSON.parse(fiveEText);
  doc.combat.senses = [{ id: "xray", label: "X-ray Vision", throughWalls: true }];
  return doc;
};
const definition = parsed(document());
const brute = (id: string, side: "party" | "enemy", xray?: number) => ({
  id,
  name: id,
  side,
  block: {
    health: 100,
    defense: 10,
    initiativeModifier: 0,
    speed: 30,
    ...(xray ? { senses: { xray } } : {}),
    actions: [{ name: "Club", budget: "action", toHit: 5, damage: { count: 1, sides: 6, flat: 3 } }],
  } as never,
});
// A wall at x 3 between the viewers at 0 and whoever stands past it.
const tiles = [Array.from({ length: 20 }, (_, x) => (x === 3 ? "wall" : "plains"))];
const state = createRulesetEncounter({
  definition,
  seed: 1,
  roller: () => 10,
  board: {
    grid: { width: 20, height: 1, tiles },
    placements: { seer: { x: 0, y: 0 }, plain: { x: 1, y: 0 }, hidden: { x: 6, y: 0 } },
  } as never,
  combatants: [brute("seer", "party", 30), brute("plain", "party"), brute("hidden", "enemy")],
});
const seer = rulesetCombatant(state, "seer")!;
const plain = rulesetCombatant(state, "plain")!;
const hidden = rulesetCombatant(state, "hidden")!;
assert.equal(rulesetCanSee(definition, state, seer, hidden), true, "30 feet away through the wall: seen");
assert.equal(rulesetCanSee(definition, state, plain, hidden), false, "without the sense the wall hides them");
hidden.x = 7;
assert.equal(rulesetCanSee(definition, state, seer, hidden), false, "35 feet away: past its range");
hidden.x = 2;
assert.equal(rulesetCanSee(definition, state, plain, hidden), true, "no wall between: seen by anyone");

// ── The install gate ──
{
  const gate =
    "A ruleset with a sense that sees through walls (combat.senses[].throughWalls) requires schemaVersion 2 and capabilityApi 1.719 or newer";
  assert.equal(getCapabilityPackageInstallIssue(manifest(718) as never, document()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(719) as never, document()), gate);
}

console.log(
  "X-ray vision: sees through a wall within 30 feet, not past it; without it the wall hides; gated at 1.719.",
);
