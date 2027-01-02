/**
 * A grapple needs a free hand and ends when the two are pushed apart (Capability API 1.879).
 *
 *   - `freeSlot` names one of the ruleset's item slots, and the contest is not offered while all of that
 *     slot is in use: a sword and a shield leave no hand to grapple with, a sword alone does.
 *   - `endsAway` on a condition a contest applies ends it once its holder is farther than that from the
 *     winner: a shove that pushes the grappled creature away ends the grapple.
 *   - Both keys are refused by an older Engine, so a ruleset using them declares 1.879.
 */
import assert from "node:assert/strict";
import {
  applyRulesetCombatChoice,
  createRulesetEncounter,
  rulesetCombatant,
  rulesetCombatConditions,
  rulesetCombatOptions,
  rulesetSheetBuildSchema,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetSheetItem,
} from "../../../../packages/shared/src/index.js";
import {
  fiveEText,
  getCapabilityPackageInstallIssue,
  manifest,
  parsed,
  refused,
} from "../../fixtures/ruleset-harness.js";
import { runNamedCases } from "../../fixtures/named-cases.js";

const gear = (name: string, category: string) =>
  ({ name, quantity: 1, worn: true, item: { category, slots: { hands: 1 } } }) as unknown as RulesetSheetItem;
const sword = gear("Sword", "weapon");
const shield = gear("Shield", "shield");

const document = (edit: (doc: Record<string, any>) => void = () => {}) => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  doc.items = {
    categories: [
      { id: "weapon", label: "Weapons" },
      { id: "shield", label: "Shields" },
    ],
    slots: [{ id: "hands", label: "Hands", count: 2 }],
  };
  const grapple = doc.combat.contests.find((one: any) => one.id === "grapple");
  grapple.freeSlot = { slot: "hands" };
  grapple.onWin.applies[0].endsAway = { beyond: 5 };
  edit(doc);
  return doc;
};

let dice: number[] = [];
const roller = (sides: number) => dice.shift() ?? (sides === 20 ? 10 : 3);
const fight = (definition: RulesetDefinition, items: RulesetSheetItem[]): RulesetEncounterState => {
  dice = [];
  const state = createRulesetEncounter({
    definition,
    seed: 1,
    roller,
    board: {
      grid: { width: 9, height: 3, tiles: Array.from({ length: 3 }, () => Array(9).fill("plains")) },
      placements: { hero: { x: 1, y: 1 }, foe: { x: 2, y: 1 } },
    } as never,
    combatants: [
      {
        id: "hero",
        name: "Hero",
        side: "party",
        build: rulesetSheetBuildSchema.parse({
          abilities: { str: 16, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
          fields: { level: 1, ac: 12, speed: 30, hp_max: 60 },
        }),
        live: {},
        items,
      },
      {
        id: "foe",
        name: "Foe",
        side: "enemy",
        block: {
          health: 200,
          defense: 12,
          initiativeModifier: -20,
          checks: { might: 0, agility: 0 },
          actions: [{ id: "claw", name: "Claw", budget: "action", toHit: 0, damage: { count: 0, sides: 0, flat: 1 } }],
        } as never,
      },
    ],
  });
  state.order = ["hero", "foe"];
  state.turn = 0;
  return state;
};
const offered = (definition: RulesetDefinition, state: RulesetEncounterState, id: string) =>
  rulesetCombatOptions(definition, state, "hero").find((one) => one.id === `contest:${id}`);
const take = (definition: RulesetDefinition, state: RulesetEncounterState, id: string, rolls: number[]) => {
  dice = [...rolls];
  const step = applyRulesetCombatChoice(
    definition,
    state,
    { actorId: "hero", optionId: `contest:${id}`, targetIds: ["foe"] } as never,
    roller,
  );
  assert.deepEqual(
    step.events.filter((one) => one.type === "refused"),
    [],
  );
  return step.state;
};

const definition = parsed(document());

await runNamedCases([
  {
    name: "a grapple needs a free hand; a shove does not",
    run: () => {
      assert.ok(offered(definition, fight(definition, [sword]), "grapple"), "a sword leaves a hand free");
      assert.equal(offered(definition, fight(definition, [sword, shield]), "grapple"), undefined);
      // Shoving needs no free hand.
      assert.ok(offered(definition, fight(definition, [sword, shield]), "shove_away"));
      // Without the key, the grapple is offered as before.
      const plain = parsed(
        document((doc) => delete doc.combat.contests.find((one: any) => one.id === "grapple").freeSlot),
      );
      assert.ok(offered(plain, fight(plain, [sword, shield]), "grapple"));
    },
  },
  {
    name: "a grapple ends when a shove pushes the two apart",
    run: () => {
      let state = take(definition, fight(definition, [sword]), "grapple", [18, 2]);
      assert.ok(rulesetCombatConditions(definition, rulesetCombatant(state, "foe")!).includes("grappled"));
      // Next turn, a shove pushes the foe 5 ft farther: 10 ft apart, past the grapple's 5.
      for (const actorId of ["hero", "foe"])
        state = applyRulesetCombatChoice(
          definition,
          state,
          { actorId, optionId: "end-turn", targetIds: [] } as never,
          roller,
        ).state;
      assert.equal(state.order[state.turn], "hero");
      state = take(definition, state, "shove_away", [18, 2]);
      assert.equal(rulesetCombatant(state, "foe")!.x, 3);
      assert.ok(!rulesetCombatConditions(definition, rulesetCombatant(state, "foe")!).includes("grappled"));
    },
  },
  {
    name: "an unknown slot is refused and an older Engine refuses the keys",
    run: () => {
      refused(
        document((doc) => (doc.combat.contests.find((one: any) => one.id === "grapple").freeSlot = { slot: "paws" })),
        /Unknown item slot "paws"/,
      );
      // The one who tried is the condition's source too, so distance can't end it there.
      refused(
        document((doc) => {
          const grapple = doc.combat.contests.find((one: any) => one.id === "grapple");
          grapple.onCriticalLoss = { appliesToActor: [{ condition: "prone", endsAway: { beyond: 5 } }] };
        }),
        /endsAway|Unrecognized/,
      );
      const gate = /"freeSlot".*"endsAway".*1\.879/;
      assert.match(getCapabilityPackageInstallIssue(manifest(878) as never, document()) ?? "", gate);
      assert.equal(getCapabilityPackageInstallIssue(manifest(879) as never, document()), null);
    },
  },
]);

console.log("A grapple needs a free hand and ends when the two are pushed apart.");
