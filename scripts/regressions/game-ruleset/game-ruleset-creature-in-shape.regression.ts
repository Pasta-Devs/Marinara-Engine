/**
 * Actions only in a given shape (Capability API 1.547).
 *
 *   - A wereboar's Charge `"inShape": ["creatures/boar", "creatures/hybrid"]` is on its menu only in
 *     one of those forms; its Spear `"inShape": ["own"]` only in its own; its Tusks in any.
 *   - Refusals and the install gate.
 */
import assert from "node:assert/strict";
import {
  createRulesetEncounter,
  rulesetCombatant,
  rulesetCombatOptions,
  rulesetCreatureBlock,
  type RulesetEncounterState,
} from "../../../packages/shared/src/index.js";
import { fiveEText, getCapabilityPackageInstallIssue, manifest, parsed, refused } from "../fixtures/ruleset-harness.js";

const charge = { inShape: ["creatures/boar", "creatures/hybrid"] };
const fiveE = (gate: Record<string, unknown> = charge): Record<string, any> => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  doc.catalogs
    .find((catalog: { holds?: string }) => catalog.holds === "creatures")
    .entries.push({
      id: "wereboar",
      label: "Wereboar",
      creature: {
        health: 78,
        defense: 10,
        initiativeModifier: 0,
        speed: 30,
        tier: "cr_4",
        actions: [
          { id: "tusks", name: "Tusks", budget: "action", toHit: 5, damage: { flat: 10 }, reach: 5 },
          { id: "charge", name: "Charge", budget: "action", toHit: 5, damage: { flat: 7 }, reach: 5, ...gate },
          { id: "spear", name: "Spear", budget: "action", toHit: 5, damage: { flat: 6 }, reach: 5, inShape: ["own"] },
        ],
      },
    });
  return doc;
};
const definition = parsed(fiveE());
const wereboar = rulesetCreatureBlock(
  definition,
  definition.catalogs.flatMap((catalog) => catalog.entries).find((one) => one.id === "wereboar"),
);
assert.ok(wereboar);
const state = createRulesetEncounter({
  definition,
  seed: 1,
  roller: () => 10,
  combatants: [{ id: "wereboar", name: "Wereboar", side: "enemy", block: wereboar }],
});
state.order = ["wereboar"];
state.turn = 0;
const menu = (from: RulesetEncounterState) =>
  rulesetCombatOptions(definition, from, "wereboar")
    .filter((one) => ["Tusks", "Charge", "Spear"].includes(one.label))
    .map((one) => one.label);
const inForm = (entryId: string) => {
  const shaped = structuredClone(state);
  rulesetCombatant(shaped, "wereboar")!.shape = {
    condition: "shapechanged",
    form: { catalogId: "creatures", entryId },
    name: entryId,
    was: {},
    lacked: [],
  };
  return shaped;
};

assert.deepEqual(menu(state), ["Tusks", "Spear"], "its own shape: no charge");
assert.deepEqual(menu(inForm("boar")), ["Tusks", "Charge"], "a boar: a charge, no spear");
assert.deepEqual(menu(inForm("hybrid")), ["Tusks", "Charge"]);
assert.deepEqual(menu(inForm("bear")), ["Tusks"], "a shape it does not name");

// ── Refusals ──
refused(fiveE({ inShape: ["boar"] }), /A shape is "own" or a catalog\/entry/);
refused(fiveE({ inShape: [] }), /inShape/);

// ── The install gate ──
{
  const gate =
    "A ruleset with creature actions only in a given shape (inShape) requires schemaVersion 2 and capabilityApi 1.547 or newer";
  assert.equal(getCapabilityPackageInstallIssue(manifest(546) as never, fiveE()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(547) as never, fiveE()), gate);
}

console.log(
  "In shape: a wereboar charges only as a boar or hybrid, spears only in its own shape, gores in any; refusals; gated at 1.547.",
);
