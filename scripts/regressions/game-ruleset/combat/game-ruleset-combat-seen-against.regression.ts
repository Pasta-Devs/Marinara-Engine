/**
 * Attacks against a holder at disadvantage only from those who see them (Capability API 1.655):
 * 5e's Robe of Scintillating Colors.
 *
 *   - `whenSeen` beside `attacks-against-disadvantage`: an attacker who sees the holder rolls with
 *     disadvantage, one who does not rolls as usual; without `whenSeen` everybody is at disadvantage.
 *   - What import refuses, and the install gate.
 */
import assert from "node:assert/strict";
import {
  createRulesetEncounter,
  parseRulesetDefinition,
  rulesetAttackMode,
  rulesetCombatant,
  type RulesetDefinition,
  type RulesetStatBlock,
} from "../../../../packages/shared/src/index.js";
import { fiveEText, getCapabilityPackageInstallIssue, manifest, parsed } from "../../fixtures/ruleset-harness.js";

const document = (whenSeen = true) => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  doc.sheet.live.conditions.push({ id: "scintillating", label: "Scintillating Colors" });
  doc.combat.conditions.push({
    condition: "scintillating",
    effects: ["attacks-against-disadvantage"],
    ...(whenSeen ? { whenSeen: true } : {}),
  });
  return doc;
};
const block = {
  health: 30,
  defense: 10,
  initiativeModifier: 0,
  speed: 30,
  actions: [{ id: "club", name: "Club", budget: "action", toHit: 4, damage: { flat: 3 }, reach: 5 }],
} as unknown as RulesetStatBlock;
const mode = (definition: RulesetDefinition, hidden: boolean) => {
  const state = createRulesetEncounter({
    definition,
    seed: 1,
    roller: () => 10,
    combatants: [
      { id: "ogre", name: "Ogre", side: "enemy", block },
      { id: "wizard", name: "Wizard", side: "party", block },
    ],
  });
  const wizard = rulesetCombatant(state, "wizard")!;
  wizard.tracked.push({ condition: "scintillating", rounds: 10 } as never);
  if (hidden) wizard.hiding = { from: ["ogre"] } as never;
  return rulesetAttackMode(definition, definition.combat!, rulesetCombatant(state, "ogre")!, wizard, {
    state,
    optionId: "club",
  });
};

const robe = parsed(document());
assert.equal(mode(robe, false), "disadvantage", "seen: dazzled");
assert.equal(mode(robe, true), "normal", "unseen: nothing to dazzle");
const plain = parsed(document(false));
assert.equal(mode(plain, true), "disadvantage", "without whenSeen, everybody");

// ── What import refuses ──
{
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  doc.sheet.live.conditions.push({ id: "scintillating", label: "Scintillating Colors" });
  doc.combat.conditions.push({ condition: "scintillating", effects: ["speed-zero"], whenSeen: true });
  const result = parseRulesetDefinition(doc);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.issues.join("; "), /whenSeen/);
}

// ── The install gate ──
{
  const gate =
    "A ruleset with attacks against a holder at disadvantage only from those who see them (whenSeen beside attacks-against-disadvantage) requires schemaVersion 2 and capabilityApi 1.655 or newer";
  assert.equal(getCapabilityPackageInstallIssue(manifest(654) as never, document()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(655) as never, document()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(654) as never, document(false)), gate);
}

console.log("Seen against: a Robe of Scintillating Colors dazzles only who sees it; gated at 1.655.");
