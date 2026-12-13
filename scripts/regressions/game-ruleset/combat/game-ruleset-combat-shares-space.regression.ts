/**
 * Sharing spaces (Capability API 1.680).
 *
 *   - A condition's `sharesSpace`, kept on a swarm: it walks into anybody's space and stops there, and
 *     anybody walks into its space and stops there. Somebody without it is still kept out.
 *   - The install gate.
 */
import assert from "node:assert/strict";
import {
  applyRulesetCombatChoice,
  createRulesetEncounter,
  RULESET_MOVE_OPTION,
  rulesetCombatant,
  rulesetReachableCells,
  type RulesetCombatCell,
  type RulesetEncounterState,
  type RulesetStatBlock,
} from "../../../../packages/shared/src/index.js";
import { fiveEText, getCapabilityPackageInstallIssue, manifest, parsed } from "../../fixtures/ruleset-harness.js";
import type { TacticalGrid } from "../../../../packages/shared/src/features/tactical-combat/types.js";

const fiveE = (): Record<string, any> => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  doc.sheet.live.conditions.push({ id: "swarm", label: "Swarm" });
  doc.combat.conditions.push({ condition: "swarm", sharesSpace: true });
  return doc;
};
const definition = parsed(fiveE());
const block = (extra: Record<string, unknown> = {}) =>
  ({
    health: 20,
    defense: 10,
    initiativeModifier: 0,
    speed: 30,
    actions: [],
    ...extra,
  }) as unknown as RulesetStatBlock;
const grid = (): TacticalGrid => ({
  width: 20,
  height: 15,
  tiles: Array.from({ length: 15 }, () => Array(20).fill("plains")),
});
const fight = () => {
  const state = createRulesetEncounter({
    definition,
    seed: 1,
    roller: () => 10,
    combatants: [
      { id: "swarm", name: "Swarm of Rats", side: "enemy", block: block({ keepsOn: ["swarm"] }) },
      { id: "wolf", name: "Wolf", side: "enemy", block: block() },
      { id: "hero", name: "Hero", side: "party", block: block() },
    ],
    board: {
      grid: grid(),
      placements: { swarm: { x: 5, y: 5 }, hero: { x: 8, y: 5 }, wolf: { x: 8, y: 8 } },
    },
  });
  state.order = ["swarm", "hero", "wolf"];
  state.turn = 0;
  return state;
};
const stops = (state: RulesetEncounterState, id: string, cell: RulesetCombatCell) =>
  rulesetReachableCells(definition, state, id).some((one) => one.x === cell.x && one.y === cell.y);

{
  const state = fight();
  assert.ok(stops(state, "swarm", { x: 8, y: 5 }), "the swarm stops in the hero's space");
  assert.ok(stops(state, "swarm", { x: 8, y: 8 }), "and in its own side's");
  state.turn = 1;
  assert.ok(stops(state, "hero", { x: 5, y: 5 }), "the hero stops in the swarm's");
  assert.ok(!stops(state, "hero", { x: 8, y: 8 }), "never in the wolf's");
  // Walked there and sharing it.
  state.turn = 0;
  const step = applyRulesetCombatChoice(
    definition,
    state,
    { actorId: "swarm", optionId: RULESET_MOVE_OPTION, targetIds: [], to: { x: 8, y: 5 } },
    () => 10,
  );
  assert.equal(
    step.events.find((one) => one.type === "refused"),
    undefined,
  );
  const swarm = rulesetCombatant(step.state, "swarm")!;
  assert.deepEqual({ x: swarm.x, y: swarm.y }, { x: 8, y: 5 });
}

// ── The install gate ──
{
  const gate =
    "A ruleset with a condition whose holder shares spaces (sharesSpace) requires schemaVersion 2 and capabilityApi 1.680 or newer";
  assert.equal(getCapabilityPackageInstallIssue(manifest(679) as never, fiveE()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(680) as never, fiveE()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(679) as never, JSON.parse(fiveEText)), gate);
}

console.log("sharesSpace: a swarm stops in anybody's space and anybody in its own; gated at 1.680.");
