/**
 * Weapon strikes over an area, and a strike again (Capability API 1.428).
 *
 *   - Whirlwind Attack: the best melee weapon at every foe within 5 feet, a roll for each, never a
 *     friend beside them.
 *   - Volley: the best ranged weapon at every foe within 10 feet of a point, set down as far as the
 *     bow carries.
 *   - Horde Breaker: after a weapon attack at one foe, the same weapon at another within 5 feet of
 *     them, for nothing, once a turn.
 *   - Refusals and the install gate.
 */
import assert from "node:assert/strict";
import {
  applyRulesetCombatChoice,
  createRulesetEncounter,
  RULESET_PASS_OPTION,
  rowsFromCatalogEntry,
  rulesetCombatant,
  rulesetCombatOptions,
  rulesetSheetBuildSchema,
  type RulesetCatalogEntry,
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

const features = [
  {
    id: "whirlwind",
    label: "Whirlwind Attack",
    rows: [{ list: "features", values: { name: "Whirlwind Attack" } }],
    mechanics: { kind: "utility", strikesWith: "melee", area: { shape: "burst", size: 5, around: true } },
  },
  {
    id: "volley",
    label: "Volley",
    rows: [{ list: "features", values: { name: "Volley" } }],
    mechanics: { kind: "utility", strikesWith: "ranged", area: { shape: "burst", size: 10 } },
  },
] as unknown as RulesetCatalogEntry[];
const fiveE = (edit: (doc: Record<string, any>) => void = () => {}): Record<string, any> => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  doc.sheet.derived.push({ id: "ranger_level", label: "Ranger level", op: "sum", of: [{ field: "level" }] });
  doc.combat.levels = [...(doc.combat.levels ?? []), { derived: "ranger_level", at: 3, strikesAgain: { within: 5 } }];
  doc.catalogs.push({ id: "ranger", label: "Ranger", feeds: ["features"], entries: structuredClone(features) });
  edit(doc);
  return doc;
};
const definition = parsed(fiveE());
const block = (parries = false): RulesetStatBlock =>
  ({
    health: 80,
    defense: 5,
    initiativeModifier: 0,
    speed: 30,
    actions: [
      { id: "claw", name: "Claw", budget: "action", toHit: 0, reach: 5, damage: { count: 0, sides: 0, flat: 1 } },
      // An answer to being hit, so a blow that lands on them is held for it.
      ...(parries
        ? [
            {
              id: "brace",
              name: "Brace",
              budget: "reaction",
              self: true,
              reaction: { on: "hit" },
              applies: [{ condition: "prone", duration: { rounds: 1 } }],
            },
          ]
        : []),
    ],
  }) as unknown as RulesetStatBlock;
const grid = (): TacticalGrid => ({
  width: 30,
  height: 15,
  tiles: Array.from({ length: 15 }, () => Array(30).fill("plains")),
});
const roll = (sides: number) => (sides === 20 ? 15 : 3);
const fight = (level = 11, parrying?: string): RulesetEncounterState => {
  const state = createRulesetEncounter({
    definition,
    seed: 1,
    roller: roll,
    combatants: [
      {
        id: "ranger",
        name: "Ranger",
        side: "party",
        build: rulesetSheetBuildSchema.parse({
          abilities: { str: 16, dex: 16, con: 14, int: 8, wis: 14, cha: 8 },
          fields: { level, ac: 15, speed: 30, hp_max: 90 },
          lists: {
            attacks: [
              { name: "Greataxe", ability: "str", proficient: true, bonus: 0, damage: "1d12", reach: 5 },
              { name: "Dagger", ability: "dex", proficient: true, bonus: 0, damage: "1d4", reach: 5 },
              {
                name: "Longbow",
                ability: "dex",
                proficient: true,
                bonus: 0,
                damage: "1d8",
                range: 150,
                long_range: 600,
              },
            ],
            features: features.flatMap((entry) =>
              rowsFromCatalogEntry("ranger", entry).flatMap((one) => (one.list === "features" ? [one.row] : [])),
            ),
          },
        }),
        live: {},
        catalogs: { ranger: features },
      },
      { id: "ally", name: "Ally", side: "party", block: block() },
      ...["a", "b", "c", "d", "e", "f"].map((id) => ({
        id,
        name: id.toUpperCase(),
        side: "enemy" as const,
        block: block(id === parrying),
      })),
    ],
    board: {
      grid: grid(),
      placements: {
        ranger: { x: 5, y: 5 },
        ally: { x: 5, y: 6 },
        a: { x: 6, y: 5 },
        b: { x: 6, y: 6 },
        c: { x: 4, y: 4 },
        d: { x: 15, y: 5 },
        e: { x: 16, y: 6 },
        f: { x: 22, y: 5 },
      },
    },
  });
  state.order = state.combatants.map((one) => one.id);
  state.turn = 0;
  return state;
};
const who = (state: RulesetEncounterState, id: string) => rulesetCombatant(state, id)!;
const optionOf = (state: RulesetEncounterState, label: string) =>
  rulesetCombatOptions(definition, state, "ranger").find((one) => one.label === label);
const act = (state: RulesetEncounterState, label: string, choice: Partial<RulesetCombatChoice>) => {
  const option = optionOf(state, label);
  assert.ok(option, `no ${label}: ${rulesetCombatOptions(definition, state, "ranger").map((one) => one.label)}`);
  const step = applyRulesetCombatChoice(
    definition,
    state,
    { actorId: "ranger", optionId: option.id, targetIds: [], ...choice },
    roll,
  );
  assert.equal(of(step.events, "refused").length, 0, JSON.stringify(of(step.events, "refused")));
  return step;
};
const struck = (step: ReturnType<typeof act>) =>
  of(step.events, "attack")
    .map((one) => one.targetId)
    .sort();
const strikesOf = (step: ReturnType<typeof act>) => of(step.events, "attack").map((one) => one.label);

// ── Whirlwind Attack ──
{
  const whirl = act(fight(), "Whirlwind Attack", {});
  assert.deepEqual(struck(whirl), ["a", "b", "c"], "every foe within 5 feet, never the ally");
  assert.deepEqual(new Set(strikesOf(whirl)), new Set(["Greataxe"]), "with the best melee weapon");
}

// ── A blow held for its target's answer is made once they have answered, and so are the rest ──
{
  const held = act(fight(11, "b"), "Whirlwind Attack", {});
  const window = held.state.window;
  assert.equal(window?.trigger.kind, "hit", JSON.stringify(held.events));
  const through = applyRulesetCombatChoice(
    definition,
    held.state,
    { actorId: "b", optionId: RULESET_PASS_OPTION, targetIds: [], window: window!.id },
    roll,
  );
  assert.equal(of(through.events, "refused").length, 0, JSON.stringify(of(through.events, "refused")));
  const hurt = [...of(held.events, "damage"), ...of(through.events, "damage")].map((one) => one.targetId).sort();
  assert.deepEqual(hurt, ["a", "b", "c"], `every foe hurt once: ${JSON.stringify(through.events)}`);
  assert.deepEqual(
    [...struck(held), ...struck(through)].sort(),
    ["a", "b", "c"],
    "each foe struck once, the held blow not rolled again",
  );
}

// ── A held blow lands with the weapon it was swung with, its last use spent on the way ──
{
  const state = fight(11, "b");
  const ranger = who(state, "ranger");
  const axe = ranger.actions.find((one) => one.label === "Greataxe")!;
  axe.uses = { per: "encounter", count: 1 };
  ranger.uses[axe.id] = 1;
  const held = act(state, "Whirlwind Attack", {});
  const window = held.state.window;
  assert.equal(window?.trigger.kind, "hit", JSON.stringify(held.events));
  const through = applyRulesetCombatChoice(
    definition,
    held.state,
    { actorId: "b", optionId: RULESET_PASS_OPTION, targetIds: [], window: window!.id },
    roll,
  );
  const onB = of(through.events, "damage").filter((one) => one.targetId === "b");
  assert.ok(onB.length > 0, `the held blow lands: ${JSON.stringify(through.events)}`);
  assert.deepEqual(new Set(onB.map((one) => one.label)), new Set(["Greataxe"]), JSON.stringify(onB));
}

// ── A weapon a blow destroys strikes nobody after it ──
{
  const rules = parsed(fiveE((doc) => void (doc.items = { categories: [{ id: "gear", label: "Gear" }] })));
  const corroding = {
    ...block(),
    corrodesWeapons: { tags: ["metal"] },
  } as unknown as RulesetStatBlock;
  const state = createRulesetEncounter({
    definition: rules,
    seed: 1,
    roller: roll,
    combatants: [
      {
        id: "ranger",
        name: "Ranger",
        side: "party",
        build: rulesetSheetBuildSchema.parse({
          abilities: { str: 16, dex: 16, con: 14, int: 8, wis: 14, cha: 8 },
          fields: { level: 11, ac: 15, speed: 30, hp_max: 90 },
          lists: {
            features: features.flatMap((entry) =>
              rowsFromCatalogEntry("ranger", entry).flatMap((one) => (one.list === "features" ? [one.row] : [])),
            ),
          },
        }),
        live: {},
        catalogs: { ranger: features },
        items: [
          {
            name: "Longsword",
            quantity: 1,
            worn: true,
            corroded: 4,
            item: {
              category: "gear",
              tags: ["metal"],
              attack: {
                budget: "action",
                toHit: { abilities: ["str"] },
                damage: { dice: "1d8", abilities: ["str"], type: "slashing" },
              },
            },
            stack: { id: "longsword", ref: "gear/longsword" },
          },
        ],
      },
      ...["a", "b"].map((id) => ({ id, name: id.toUpperCase(), side: "enemy" as const, block: corroding })),
    ],
    board: { grid: grid(), placements: { ranger: { x: 5, y: 5 }, a: { x: 6, y: 5 }, b: { x: 4, y: 5 } } },
  });
  state.order = state.combatants.map((one) => one.id);
  state.turn = 0;
  const option = rulesetCombatOptions(rules, state, "ranger").find((one) => one.label === "Whirlwind Attack");
  assert.ok(option, "Whirlwind Attack on the menu");
  const whirl = applyRulesetCombatChoice(rules, state, { actorId: "ranger", optionId: option.id, targetIds: [] }, roll);
  assert.deepEqual(
    of(whirl.events, "corroded").map((one) => one.destroyed),
    [true],
    JSON.stringify(of(whirl.events, "corroded")),
  );
  assert.equal(
    of(whirl.events, "attack").length,
    1,
    `one swing, then the sword is gone: ${JSON.stringify(whirl.events)}`,
  );
}

// ── Volley ──
{
  const state = fight();
  const option = optionOf(state, "Volley");
  assert.ok((option?.area?.range ?? 0) >= 100, `as far as the bow carries: ${JSON.stringify(option?.area)}`);
  const volley = act(state, "Volley", { at: { x: 15, y: 5 } });
  assert.deepEqual(struck(volley), ["d", "e"], "every foe within 10 feet of the point");
  assert.deepEqual(new Set(strikesOf(volley)), new Set(["Longbow"]));
}

// ── Horde Breaker ──
{
  const first = act(fight(), "Greataxe", { targetIds: ["a"] });
  const again = optionOf(first.state, "Greataxe (ranger_level)");
  assert.ok(
    again,
    rulesetCombatOptions(definition, first.state, "ranger")
      .map((one) => one.label)
      .join(", "),
  );
  assert.equal(again.budget, undefined, "for nothing");
  const legal = rulesetCombatOptions(definition, first.state, "ranger");
  void legal;
  const second = act(first.state, "Greataxe (ranger_level)", { targetIds: ["b"] });
  assert.deepEqual(struck(second), ["b"]);
  const refusedAt = applyRulesetCombatChoice(
    definition,
    first.state,
    { actorId: "ranger", optionId: again.id, targetIds: ["c"] },
    roll,
  );
  assert.ok(of(refusedAt.events, "refused").length > 0, "not one too far from the first");
  // Once a turn.
  who(second.state, "ranger").budgets.action = 1;
  const third = act(second.state, "Greataxe", { targetIds: ["a"] });
  assert.equal(optionOf(third.state, "Greataxe (ranger_level)"), undefined, "once a turn");
  // Not before 3rd level.
  const early = act(fight(2), "Greataxe", { targetIds: ["a"] });
  assert.equal(optionOf(early.state, "Greataxe (ranger_level)"), undefined);
}

// ── Refusals ──
{
  const withMechanics = (mechanics: Record<string, unknown>) =>
    fiveE((doc) => {
      doc.catalogs.at(-1).entries[0].mechanics = mechanics;
    });
  refused(
    withMechanics({ kind: "utility", strikesWith: "melee" }),
    /"strikesWith" is a reaction aimed back at whoever caused its moment with a melee weapon/,
  );
  refused(
    withMechanics({ kind: "utility", strikesWith: "ranged", reaction: { on: "attacked" } }),
    /"strikesWith" is a reaction aimed back at whoever caused its moment with a melee weapon/,
  );
  refused(
    fiveE((doc) => {
      doc.combat.levels.at(-1).strikesAgain = { within: 0 };
    }),
    /within/,
  );
}

// ── The install gate ──
{
  const gate =
    "A ruleset whose entries strike with a weapon over an area (strikesWith with an area) or whose conditions or levels give a strike again near the first (strikesAgain) requires schemaVersion 2 and capabilityApi 1.428 or newer";
  assert.equal(getCapabilityPackageInstallIssue(manifest(427) as never, fiveE()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(428) as never, fiveE()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(427) as never, JSON.parse(fiveEText)), gate);
}

console.log(
  "Area strikes: Whirlwind Attack strikes every foe within 5 feet with the best melee weapon, Volley every foe within 10 feet of a point as far as the bow carries; Horde Breaker strikes another near the first for nothing, once a turn; gated at 1.428.",
);
