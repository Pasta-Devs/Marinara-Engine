/**
 * A condition that ends on an idle turn (Capability API 1.436).
 *
 *   - Rage: kept through a turn its holder attacked a foe, or one after they took damage; gone as a
 *     turn ends with neither since their last.
 *   - Persistent Rage: `unless` keeps it on from barbarian 15.
 *   - Refusals and the install gate.
 */
import assert from "node:assert/strict";
import {
  applyRulesetCombatChoice,
  createRulesetEncounter,
  rulesetCombatant,
  rulesetCombatOptions,
  rulesetSheetBuildSchema,
  type RulesetCombatChoice,
  type RulesetEncounterState,
  type RulesetStatBlock,
} from "../../../../packages/shared/src/index.js";
import {
  fiveEText,
  getCapabilityPackageInstallIssue,
  manifest,
  of,
  parsed,
  refused,
} from "../../fixtures/ruleset-harness.js";
import type { TacticalGrid } from "../../../../packages/shared/src/features/tactical-combat/types.js";

const persistent = { unless: { value: { field: "level" }, atLeast: 15 } };
const fiveE = (endsIdle: unknown = persistent): Record<string, any> => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  doc.sheet.live.conditions.push({ id: "raging", label: "Raging" });
  doc.combat.conditions.push({ condition: "raging", effects: [], endsIdle });
  return doc;
};
const definition = parsed(fiveE());
const block = (): RulesetStatBlock =>
  ({
    health: 200,
    defense: 5,
    initiativeModifier: 0,
    speed: 30,
    actions: [
      { id: "claw", name: "Claw", budget: "action", toHit: 20, reach: 5, damage: { count: 0, sides: 0, flat: 2 } },
    ],
  }) as unknown as RulesetStatBlock;
const grid = (): TacticalGrid => ({
  width: 8,
  height: 3,
  tiles: Array.from({ length: 3 }, () => Array(8).fill("plains")),
});
const roll = (sides: number) => (sides === 20 ? 15 : 3);
const fight = (level = 5): RulesetEncounterState => {
  const state = createRulesetEncounter({
    definition,
    seed: 1,
    roller: roll,
    combatants: [
      {
        id: "barbarian",
        name: "Barbarian",
        side: "party",
        build: rulesetSheetBuildSchema.parse({
          abilities: { str: 18, dex: 12, con: 16, int: 8, wis: 10, cha: 8 },
          fields: { level, ac: 15, speed: 30, hp_max: 120 },
          lists: {
            attacks: [{ name: "Greataxe", ability: "str", proficient: true, bonus: 0, damage: "1d12", reach: 5 }],
          },
        }),
        live: {},
      },
      { id: "foe", name: "Foe", side: "enemy", block: block() },
    ],
    board: { grid: grid(), placements: { barbarian: { x: 2, y: 1 }, foe: { x: 3, y: 1 } } },
  });
  state.order = ["barbarian", "foe"];
  state.turn = 0;
  rulesetCombatant(state, "barbarian")!.tracked.push({ condition: "raging", rounds: 10 });
  return state;
};
const who = (state: RulesetEncounterState, id: string) => rulesetCombatant(state, id)!;
const step = (state: RulesetEncounterState, choice: Partial<RulesetCombatChoice> & { actorId: string }) => {
  const taken = applyRulesetCombatChoice(definition, state, { optionId: "end-turn", targetIds: [], ...choice }, roll);
  assert.deepEqual(of(taken.events, "refused"), [], JSON.stringify(of(taken.events, "refused")));
  return taken.state;
};
const raging = (state: RulesetEncounterState) =>
  who(state, "barbarian").tracked.some((one) => one.condition === "raging");
const swing = (state: RulesetEncounterState) => {
  const option = rulesetCombatOptions(definition, state, "barbarian").find((one) => one.label === "Greataxe");
  assert.ok(
    option,
    rulesetCombatOptions(definition, state, "barbarian")
      .map((one) => one.label)
      .join(", "),
  );
  return step(state, { actorId: "barbarian", optionId: option.id, targetIds: ["foe"] });
};
const idle = (state: RulesetEncounterState) => step(state, { actorId: "foe" });

// ── Rage ──
{
  // Attacked a foe: kept.
  let state = step(swing(fight()), { actorId: "barbarian" });
  assert.ok(raging(state), "kept through a turn it attacked");
  // The foe's turn passes without touching it, and the barbarian does nothing: gone.
  state = idle(state);
  state = step(state, { actorId: "barbarian" });
  assert.equal(raging(state), false, "gone after an idle turn");
  // Hit on the foe's turn, then idle on its own: kept.
  let hit = step(fight(), { actorId: "barbarian" });
  assert.equal(raging(hit), false, "its first turn, idle, ends it");
  hit = fight();
  hit.turn = 1;
  hit = step(hit, { actorId: "foe", optionId: "claw", targetIds: ["barbarian"] });
  hit = step(hit, { actorId: "foe" });
  assert.ok(raging(hit), "the foe's turn ends; the barbarian's own turn is what counts");
  hit = step(hit, { actorId: "barbarian" });
  assert.ok(raging(hit), "kept after taking damage since its last turn");
  // And then idle once more: gone.
  hit = idle(hit);
  hit = step(hit, { actorId: "barbarian" });
  assert.equal(raging(hit), false);
}

// ── Persistent Rage ──
{
  let state = step(fight(15), { actorId: "barbarian" });
  state = idle(state);
  state = step(state, { actorId: "barbarian" });
  assert.ok(raging(state), "kept from barbarian 15");
}

// ── Refusals ──
refused(fiveE({ unless: { value: { field: "no_such_field" }, atLeast: 15 } }), /no_such_field/);
refused(fiveE({ unless: { value: { field: "level" } } }), /"unless" must set "atLeast", "atMost" or both/);

// ── The install gate ──
{
  const gate =
    "A ruleset whose conditions end on an idle turn (endsIdle) requires schemaVersion 2 and capabilityApi 1.436 or newer";
  assert.equal(getCapabilityPackageInstallIssue(manifest(435) as never, fiveE()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(436) as never, fiveE()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(435) as never, JSON.parse(fiveEText)), gate);
}

console.log(
  "Idle end: Rage holds through a turn that attacked a foe or followed damage, ends on an idle turn, and Persistent Rage keeps it from barbarian 15; gated at 1.436.",
);
