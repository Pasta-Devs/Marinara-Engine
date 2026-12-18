/**
 * A creature's action whose uses each do something else (Capability API 1.687).
 *
 *   - `byUse`: an androsphinx's Roar, three a day, frightens first, deafens as well second, and
 *     thunders third; its parts are never on the menu themselves; a use past the end makes the last.
 *   - On a board, a part bursting around the sphinx catches whom it reaches and never the sphinx,
 *     and the Roar is made where the sphinx stands.
 *   - A catalog creature carries it onto its block. Import refusals, and the install gate.
 */
import assert from "node:assert/strict";
import {
  applyRulesetCombatChoice,
  createRulesetEncounter,
  RULESET_PASS_OPTION,
  rulesetCombatant,
  rulesetCombatOptions,
  rulesetOptionTargets,
  rulesetStatBlockFromCreature,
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

const roars = [
  {
    id: "roar",
    name: "Roar",
    budget: "action",
    uses: { per: "day", count: 3 },
    byUse: ["roar_1", "roar_2", "roar_3"],
  },
  {
    id: "roar_1",
    name: "First Roar",
    budget: "action",
    autoHit: true,
    applies: [{ condition: "frightened", duration: { rounds: 10 } }],
  },
  {
    id: "roar_2",
    name: "Second Roar",
    budget: "action",
    autoHit: true,
    applies: [
      { condition: "deafened", duration: { rounds: 10 } },
      { condition: "frightened", duration: { rounds: 10 } },
    ],
  },
  {
    id: "roar_3",
    name: "Third Roar",
    budget: "action",
    autoHit: true,
    damage: { dice: "8d10", type: "thunder" },
    applies: [{ condition: "prone", duration: "instant" }],
  },
];
const fiveE = (edit: (doc: Record<string, any>) => void = () => {}): Record<string, any> => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  edit(doc);
  return doc;
};
const withSphinx = (actions: unknown[]) =>
  fiveE((doc) => {
    doc.catalogs.find((one: { id: string }) => one.id === "creatures").entries[0].creature.actions.push(...actions);
  });
const definition = parsed(withSphinx(roars));
const creature = definition.catalogs!.find((one) => one.id === "creatures")!.entries![0]!.creature!;
const sphinx = rulesetStatBlockFromCreature(definition, creature)!;
assert.deepEqual((sphinx.actions.find((one) => one.id === "roar") as unknown as { byUse: string[] }).byUse, [
  "roar_1",
  "roar_2",
  "roar_3",
]);
const block = (actions: unknown[] = []): RulesetStatBlock =>
  ({ health: 500, defense: 10, initiativeModifier: 0, speed: 30, actions }) as unknown as RulesetStatBlock;
const fight = (): RulesetEncounterState => {
  const state = createRulesetEncounter({
    definition,
    seed: 1,
    roller: () => 10,
    combatants: [
      { id: "sphinx", name: "Androsphinx", side: "enemy", block: { ...sphinx, health: 500 } },
      { id: "hero", name: "Hero", side: "party", block: block() },
      { id: "friend", name: "Friend", side: "party", block: block() },
    ],
  });
  state.order = ["sphinx", "hero", "friend"];
  state.turn = 0;
  return state;
};
const roar = (state: RulesetEncounterState) => {
  state.turn = 0;
  const sphinxNow = rulesetCombatant(state, "sphinx")!;
  sphinxNow.budgets.action = 1;
  sphinxNow.spent = [];
  for (const one of state.combatants) if (one.id !== "sphinx") one.tracked = [];
  const step = applyRulesetCombatChoice(
    definition,
    state,
    { actorId: "sphinx", optionId: "roar", targetIds: ["hero"] },
    () => 10,
  );
  assert.equal(
    step.events.find((one) => one.type === "refused"),
    undefined,
    JSON.stringify(step.events),
  );
  return {
    state: step.state,
    holds: rulesetCombatant(step.state, "hero")!
      .tracked.map((one) => one.condition)
      .sort(),
    thunder: of(step.events, "damage").filter((one) => one.targetId === "hero"),
  };
};

// ── Only the Roar is offered ──
{
  const offered = rulesetCombatOptions(definition, fight(), "sphinx").map((one) => one.id);
  assert.ok(offered.includes("roar"), JSON.stringify(offered));
  for (const id of ["roar_1", "roar_2", "roar_3"]) assert.ok(!offered.includes(id), id);
}
// ── Louder each time ──
{
  const first = roar(fight());
  assert.deepEqual(first.holds, ["frightened"]);
  assert.equal(first.thunder.length, 0);
  const second = roar(first.state);
  assert.deepEqual(second.holds, ["deafened", "frightened"]);
  const third = roar(second.state);
  assert.equal(third.thunder.length, 1, "the thunder");
  assert.equal(third.thunder[0]!.damageType, "thunder");
  assert.deepEqual(third.holds, ["prone"]);
  // Its uses are gone.
  const offered = rulesetCombatOptions(definition, third.state, "sphinx").map((one) => one.id);
  assert.ok(!offered.includes("roar"), "no roars left today");
}

// ── On a board, a part that bursts around the sphinx catches whom it reaches, never the sphinx ──
{
  const loud = [
    { ...roars[0] },
    {
      id: "roar_1",
      name: "First Roar",
      budget: "action",
      area: { shape: "burst", size: 500, around: true },
      save: { save: "wis_save", difficulty: 18, onSuccess: "negates" },
      applies: [{ condition: "frightened", duration: { rounds: 10 } }],
    },
    { ...roars[2], autoHit: undefined, area: { shape: "burst", size: 500, around: true } },
    { ...roars[3], autoHit: undefined, area: { shape: "burst", size: 500, around: true } },
  ];
  const boardDefinition = parsed(withSphinx(loud));
  const boardCreature = boardDefinition.catalogs!.find((one) => one.id === "creatures")!.entries![0]!.creature!;
  const loudSphinx = rulesetStatBlockFromCreature(boardDefinition, boardCreature)!;
  const state = createRulesetEncounter({
    definition: boardDefinition,
    seed: 1,
    roller: () => 10,
    combatants: [
      { id: "sphinx", name: "Androsphinx", side: "enemy", block: { ...loudSphinx, health: 500 } },
      { id: "hero", name: "Hero", side: "party", block: block() },
      { id: "friend", name: "Friend", side: "party", block: block() },
    ],
    board: {
      grid: { width: 20, height: 9, tiles: Array.from({ length: 9 }, () => Array(20).fill("plains")) },
      placements: { sphinx: { x: 14, y: 6 }, hero: { x: 6, y: 6 }, friend: { x: 2, y: 1 } },
    },
  } as never);
  state.order = ["sphinx", "hero", "friend"];
  state.turn = 0;
  const option = rulesetCombatOptions(boardDefinition, state, "sphinx").find((one) => one.id === "roar");
  assert.ok(option, "offered on a board");
  const step = applyRulesetCombatChoice(
    boardDefinition,
    state,
    {
      actorId: "sphinx",
      optionId: "roar",
      targetIds: rulesetOptionTargets(boardDefinition, state, "sphinx", option)
        .slice(0, option.targets.count)
        .map((one) => one.id),
    },
    () => 10,
  );
  assert.deepEqual(of(step.events, "refused"), [], JSON.stringify(step.events));
  assert.deepEqual(
    of(step.events, "save")
      .map((one) => one.actorId)
      .sort(),
    ["friend", "hero"],
    "the sphinx never saves against its own roar",
  );
  for (const id of ["hero", "friend"])
    assert.ok(
      rulesetCombatant(step.state, id)!.tracked.some((one) => one.condition === "frightened"),
      id,
    );
  assert.equal(rulesetCombatant(step.state, "sphinx")!.tracked.length, 0);
}

// ── A part that attacks, held for its target's answer, deals its damage once they have answered ──
{
  const slams = [
    { id: "slams", name: "Slams", budget: "action", uses: { per: "day", count: 3 }, byUse: ["slam", "slam_2"] },
    { id: "slam", name: "Slam", budget: "action", toHit: 10, damage: { dice: "1d6", type: "bludgeoning" } },
    { id: "slam_2", name: "Second Slam", budget: "action", toHit: 10, damage: { dice: "2d6", type: "bludgeoning" } },
    // The same uses as the second step of a sequence, after a swipe that always misses: the step's place in
    // the sequence (1) is not the row it came to (0).
    { id: "swipe", name: "Swipe", budget: "action", toHit: -50, damage: { dice: "1d4", type: "slashing" } },
    { id: "flurry", name: "Flurry", budget: "action", sequence: [{ action: "swipe" }, { action: "slams" }] },
  ];
  const slamDefinition = parsed(withSphinx(slams));
  const slamCreature = slamDefinition.catalogs!.find((one) => one.id === "creatures")!.entries![0]!.creature!;
  const brace = {
    id: "brace",
    name: "Brace",
    budget: "reaction",
    self: true,
    reaction: { on: "hit" },
    applies: [{ condition: "prone", duration: { rounds: 1 } }],
  };
  const state = createRulesetEncounter({
    definition: slamDefinition,
    seed: 1,
    roller: () => 10,
    combatants: [
      {
        id: "sphinx",
        name: "Androsphinx",
        side: "enemy",
        block: { ...rulesetStatBlockFromCreature(slamDefinition, slamCreature)!, health: 500 },
      },
      { id: "hero", name: "Hero", side: "party", block: block([brace]) },
    ],
  });
  state.order = ["sphinx", "hero"];
  state.turn = 0;
  for (const optionId of ["slams", "flurry"]) {
    const held = applyRulesetCombatChoice(
      slamDefinition,
      structuredClone(state),
      { actorId: "sphinx", optionId, targetIds: optionId === "flurry" ? ["hero", "hero"] : ["hero"] },
      () => 10,
    );
    assert.deepEqual(of(held.events, "refused"), [], JSON.stringify(held.events));
    assert.equal(held.state.window?.trigger.kind, "hit", JSON.stringify(held.events));
    const through = applyRulesetCombatChoice(
      slamDefinition,
      held.state,
      { actorId: "hero", optionId: RULESET_PASS_OPTION, targetIds: [], window: held.state.window!.id },
      () => 10,
    );
    assert.deepEqual(of(through.events, "refused"), [], JSON.stringify(through.events));
    assert.equal(of(through.events, "attack").length, 0, "the held roll is not made again");
    assert.deepEqual(
      of(through.events, "damage").map((one) => [one.targetId, one.label]),
      [["hero", "Slam"]],
      `${optionId}: ${JSON.stringify(through.events)}`,
    );
  }
}

// ── Refusals ──
refused(
  withSphinx([{ ...roars[0], uses: undefined }, ...roars.slice(1)]),
  /"byUse" is counted by the action's own "uses"/,
);
refused(withSphinx([{ ...roars[0], byUse: ["roar_1", "roar_9"] }, ...roars.slice(1)]), /Unknown action "roar_9"/);
refused(withSphinx([{ ...roars[0], autoHit: true }, ...roars.slice(1)]), /carries nothing of its own/);
refused(withSphinx([{ ...roars[0], byUse: ["roar", "roar_1"] }, ...roars.slice(1)]), /cannot name itself/);

// ── The install gate ──
{
  const gate =
    "A ruleset with a creature's action whose uses each do something else (byUse) requires schemaVersion 2 and capabilityApi 1.687 or newer";
  assert.equal(getCapabilityPackageInstallIssue(manifest(686) as never, withSphinx(roars)), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(687) as never, withSphinx(roars)), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(686) as never, JSON.parse(fiveEText)), gate);
}

console.log("Roars: each use of the Roar louder than the last, its parts off the menu; gated at 1.687.");
