/**
 * Ruleset combat: the director's third style, driven with no database and no network.
 *
 * What is pinned here:
 *   - ONE ledger. The ruleset fight is a style of the existing director session, and the Engine's
 *     own `party` and `enemies` arrays are kept in step with it after every step, because the
 *     recap, the journal and the client's end-of-battle path read them.
 *   - The server decides what everybody's numbers are. A party member's come off their own sheet,
 *     and one without a sheet is refused by name rather than given Engine numbers. An opponent's
 *     come off a bestiary, off a clamped proposal or off the ruleset's own threat scale, in that
 *     order, and every adjustment is said out loud.
 *   - A refusal changes nothing at all and carries the resolver's own reason in a stable code.
 *   - `continue` resolves exactly one turn of whoever the player is not playing, and stops.
 *   - The picker never spends the same budget twice, never stalls and always ends the turn.
 *   - The view is a PROJECTION: no sheet build, no live blob, no catalogs, no seed.
 *   - The state is plain JSON: a fight carried through a round trip mid-battle continues on the
 *     same dice.
 *   - Nothing is shaped around one game system: every case is proven on the 5e draft AND on Ember
 *     Roads, which rolls two six-sided dice, has one thing to do a turn and no saving throws.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  createRulesetEncounter,
  currentRulesetActor,
  parseRulesetDefinition,
  planRulesetCombatCost,
  rowsFromCatalogEntry,
  RULESET_MOVE_OPTION,
  RULESET_PASS_OPTION,
  rulesetActiveConditions,
  rulesetCombatant,
  rulesetCombatRoller,
  rulesetCombatStanding,
  rulesetDefenseAgainst,
  rulesetReachableCells,
  rulesetSheetBuildSchema,
  rulesetWindowOptions,
  type RulesetCatalogEntriesById,
  type RulesetLiveStates,
  type RulesetCatalogEntry,
  RULESET_COMBAT_EVENT_LIMIT,
  RULESET_COMBAT_REASON_LIMIT,
  type RulesetDefinition,
  type RulesetSheetBuild,
  type RulesetStatBlock,
} from "../../../packages/shared/src/index.js";
import {
  createCombatDirector,
  type CombatDirectorState,
} from "../../../packages/server/src/services/game/combat-director.service.js";
import {
  commandRulesetCombatDirector,
  createRulesetFight,
  pickRulesetChoice,
  directedRulesetView,
  rankRulesetChoices,
  rulesetClosingMove,
  rulesetCellTakenFor,
  rulesetDirectorStage,
  rulesetBeginFight,
  rulesetFightLiveStates,
  rulesetWindowTargetOf,
  syncRulesetCombatants,
  trimRulesetFightEvents,
  type RulesetFightOpponent,
} from "../../../packages/server/src/services/game/ruleset-combat-director.service.js";
import type { Combatant } from "../../../packages/shared/src/types/game.js";
import { fiveEText } from "../fixtures/ruleset-harness.js";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const variant = (text: string, edit: (doc: Record<string, any>) => void = () => {}): Record<string, any> => {
  const doc = JSON.parse(text) as Record<string, any>;
  edit(doc);
  return doc;
};
const parsedOrThrow = (document: unknown, what: string): RulesetDefinition => {
  const parsed = parseRulesetDefinition(document);
  assert.ok(parsed.ok, `${what} must import cleanly: ${parsed.ok ? "" : parsed.issues.join("; ")}`);
  return parsed.definition;
};
const emberText = read("../../../docs/examples/rulesets/ember-roads.json");
const fiveE = parsedOrThrow(variant(fiveEText), "the 5e example");
const ember = parsedOrThrow(variant(emberText), "the 2d6 example");
const build = (input: Record<string, unknown>): RulesetSheetBuild => rulesetSheetBuildSchema.parse(input);
const card = (name: string, sheet: RulesetSheetBuild | null) => ({
  name,
  ...(sheet ? { rulesetSheet: { v: 1, build: sheet } } : {}),
});

// ── The party, on both rulesets ──

const spellEntries = [
  {
    id: "fire-bolt",
    label: "Fire Bolt",
    rows: [{ list: "spells", values: { name: "Fire Bolt", level: 0, prepared: false } }],
    mechanics: { kind: "attack", attackRoll: true, amount: { dice: "1d10" }, damageType: "fire" },
  },
  {
    id: "mending-light",
    label: "Mending Light",
    rows: [{ list: "spells", values: { name: "Mending Light", level: 1, prepared: true } }],
    mechanics: {
      kind: "heal",
      targets: "ally",
      amount: { dice: "1d8", flat: 4 },
      cost: [{ pool: "slots_1", amount: 1 }],
    },
  },
  {
    // Written at its lowest rung and bigger out of a higher one, which is what `perCostStep` says.
    id: "ember-lance",
    label: "Ember Lance",
    rows: [{ list: "spells", values: { name: "Ember Lance", level: 1, prepared: true } }],
    mechanics: {
      kind: "attack",
      attackRoll: true,
      amount: { dice: "2d6" },
      damageType: "fire",
      cost: [{ pool: "slots_2", amount: 1 }],
      perCostStep: { dice: "2d6" },
    },
  },
] as unknown as RulesetCatalogEntry[];
const spellRows = spellEntries.flatMap((entry) => rowsFromCatalogEntry("spells", entry).map((row) => row.row));
const spellCatalogs: RulesetCatalogEntriesById = { spells: spellEntries };

const fighterBuild = () =>
  build({
    abilities: { str: 18, dex: 14, con: 16, int: 10, wis: 10, cha: 10 },
    saves: { str_save: "proficient", con_save: "proficient" },
    fields: { level: 7, ac: 18, speed: 30, hp_max: 60 },
    lists: {
      attacks: [
        { name: "Longsword", ability: "str", proficient: true, bonus: 0, damage: "1d8", damage_type: "slashing" },
      ],
    },
  });
const wizardBuild = () =>
  build({
    abilities: { str: 8, dex: 14, con: 12, int: 18, wis: 12, cha: 10 },
    saves: { int_save: "proficient", wis_save: "proficient" },
    fields: {
      level: 7,
      ac: 12,
      speed: 30,
      hp_max: 38,
      spellcasting_ability: "int",
      slots_max_1: 4,
      slots_max_2: 3,
      slots_max_3: 3,
    },
    lists: { spells: spellRows },
  });
const fiveECards = [card("Brenna", fighterBuild()), card("Corwin", wizardBuild()), card("Tam", null)];

const emberKnacks = ember.catalogs!.find((catalog) => catalog.id === "knacks")!.entries!;
const emberRowsFor = (list: string, ids: string[]) =>
  ids.flatMap((id) =>
    rowsFromCatalogEntry(
      "knacks",
      emberKnacks.find((entry) => entry.id === id)!,
    )
      .filter((row) => row.list === list)
      .map((row) => row.row),
  );
const emberPicked = ["road-sense", "last-ember", "coldfire-toss", "hold-the-line"];
const travellerBuild = () =>
  build({
    abilities: { brawn: 2, wits: 1, heart: 1 },
    skills: { scrap: "trained" },
    fields: { calling: "Hauler", toughness: 2 },
    lists: {
      gear: [{ name: "Road axe", notes: "Heavy, and it knows it", swing: "brawn", damage: "1d6", harm: "cut" }],
      knacks: emberRowsFor("knacks", emberPicked),
      tricks: emberRowsFor("tricks", emberPicked),
    },
  });
const pellBuild = () =>
  build({ abilities: { brawn: 1, wits: 2, heart: 0 }, fields: { calling: "Scout", toughness: 1 }, lists: {} });
const emberCards = [card("Juno", travellerBuild()), card("Pell", pellBuild()), card("Wick", null)];
const emberCatalogs: RulesetCatalogEntriesById = { knacks: emberKnacks };

/** Every bestiary of a ruleset, exactly as the route loads them. */
const bestiaryOf = (definition: RulesetDefinition): RulesetCatalogEntriesById =>
  Object.fromEntries(
    (definition.catalogs ?? [])
      .filter((catalog) => catalog.holds === "creatures")
      .map((catalog) => [catalog.id, catalog.entries ?? []]),
  );

// ── Starting a fight the way the route does ──

const engineUnit = (id: string, name: string, side: Combatant["side"]): Combatant => ({
  id,
  name,
  side,
  hp: 30,
  maxHp: 30,
  attack: 8,
  defense: 6,
  speed: 6,
  level: 3,
  skills: [],
});

interface StartInput {
  definition: RulesetDefinition;
  cards: unknown;
  partyCatalogs: RulesetCatalogEntriesById;
  party: Array<{ id: string; name: string }>;
  enemies: RulesetFightOpponent[];
  seed?: number;
  gm?: boolean;
  live?: RulesetLiveStates | null;
  /** Whether this fight is fought on a board, which is what the game's Tactical preference asks
   *  for. The ruleset still has to say what a cell is worth. */
  positioned?: boolean;
  deploy?: boolean;
}
type Started = { ok: true; state: CombatDirectorState } | { ok: false; error: string };

function start(input: StartInput): Started {
  const built = createRulesetFight({
    definition: input.definition,
    seed: input.seed ?? 7,
    ...(input.positioned ? { positioned: true } : {}),
    ...(input.deploy ? { deploy: true } : {}),
    party: input.party,
    enemies: input.enemies,
    cards: input.cards,
    playerName: null,
    live: input.live ?? null,
    partyCatalogs: input.partyCatalogs,
    bestiary: bestiaryOf(input.definition),
  });
  if (!built.ok) return built;
  const state = createCombatDirector({
    id: "fight",
    anchor: "anchor",
    style: "ruleset",
    party: input.party.map((member) => engineUnit(member.id, member.name, "player")),
    enemies: input.enemies.map((enemy) => engineUnit(enemy.id, enemy.name, "enemy")),
    gm: input.gm ?? false,
    difficulty: "normal",
    seed: input.seed ?? 7,
  });
  state.rulesetFight = built.fight;
  syncRulesetCombatants(input.definition, state);
  state.stage = rulesetDirectorStage(state);
  return { ok: true, state };
}
const started = (input: StartInput): CombatDirectorState => {
  const result = start(input);
  assert.ok(result.ok, `the fight was supposed to start: ${result.ok ? "" : result.error}`);
  return result.state;
};
const refusedStart = (input: StartInput): string => {
  const result = start(input);
  assert.ok(!result.ok, "this fight was supposed to be refused");
  return result.error;
};
const view = (definition: RulesetDefinition, state: CombatDirectorState) => {
  const projected = directedRulesetView(definition, state);
  assert.ok(projected, "a ruleset fight always projects a view");
  return projected;
};
const unitOf = (state: CombatDirectorState, id: string) =>
  [...state.party, ...state.enemies].find((unit) => unit.id === id)!;

const fiveEParty = [
  { id: "brenna", name: "Brenna" },
  { id: "corwin", name: "Corwin" },
];
const emberParty = [
  { id: "juno", name: "Juno" },
  { id: "pell", name: "Pell" },
];

// #11117: inspecting a legal action exposes the ruleset's words and the resolved base effect,
// never the source row or an unrestricted copy of the action.
{
  const encounter = started({
    definition: ember,
    cards: emberCards,
    partyCatalogs: emberCatalogs,
    party: [{ id: "juno", name: "Juno" }],
    enemies: [{ id: "jackal", name: "Rust Jackal" }],
    seed: 1,
  });
  if (view(ember, encounter).controller !== "manual") {
    assert.ok(commandRulesetCombatDirector(ember, encounter, { type: "continue" }).ok);
  }
  const menu = view(ember, encounter).options!;
  const toss = menu.find((option) => option.label === "Coldfire Toss");
  assert.ok(toss, "Juno can throw the jar");
  assert.equal(toss.details?.summary, "A jar of blue fire that burns cold and spreads.");
  assert.deepEqual(toss.details.damage, { count: 2, sides: 6, flat: 0, type: "coldfire" });
  assert.deepEqual(toss.details.conditions, [{ label: "Shaken", duration: 2 }]);
  assert.doesNotMatch(JSON.stringify(toss), /"fromRow"|"filters"|"catalogs"|"rows"|"mechanics"/);
  assert.equal(menu.find((option) => option.label === "Road axe")?.details?.damage?.type, "cut");
  assert.equal(menu.find((option) => option.label === "Last Ember")?.details?.heal?.flat, 3);

  // Give the player the Rust Jackal's Bite, plus a few riders that need a separate check.
  const fight = encounter.rulesetFight!.encounter;
  const juno = rulesetCombatant(fight, "juno")!;
  const bite = structuredClone(rulesetCombatant(fight, "jackal")!.actions.find((one) => one.label === "Bite")!);
  const flat = { count: 0, sides: 0, flat: 1 };
  bite.damage!.plus!.push(
    { ...flat, onCritical: true },
    { ...flat, whileOn: 0 },
    { ...flat, targetIs: { types: ["private"] } },
    { ...flat, save: { save: "brawn", difficulty: 4, onSuccess: "none" } },
    { count: 1, sides: 4, flat: 0 },
  );
  juno.actions.push(bite);
  juno.actions.find((one) => one.label === "Last Ember")!.ends = { conditions: ["shaken", "wounded"], count: 1 };
  const updated = view(ember, encounter).options!;
  assert.deepEqual(updated.find((one) => one.label === "Bite")?.details?.damage, {
    count: 1,
    sides: 6,
    flat: 0,
    type: "cut",
    plus: [
      { ...flat, type: "rust" },
      { count: 1, sides: 4, flat: 0, type: "cut" },
    ],
  });
  assert.deepEqual(updated.find((one) => one.label === "Last Ember")?.details?.ends, [
    { labels: ["Shaken", "Wounded"], count: 1 },
  ]);
}

// ── The party comes off the sheets, and a member without one is refused by name ──
{
  const state = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "lurker", name: "Thorn Lurker" }],
  });
  const projected = view(fiveE, state);
  assert.equal(projected.ruleset.id, "5e-2014");
  assert.equal(projected.combatants.find((c) => c.id === "brenna")!.health.max, 60, "the sheet's own maximum, not 30");
  assert.equal(projected.combatants.find((c) => c.id === "brenna")!.defense, 18);
  assert.equal(unitOf(state, "brenna").maxHp, 60, "the Engine's own party array is kept in step");
  assert.equal(unitOf(state, "brenna").hp, 60);

  // A member the setup invented, with no sheet, stays out of the fight.
  {
    const without = started({
      definition: fiveE,
      cards: fiveECards,
      partyCatalogs: spellCatalogs,
      party: [...fiveEParty, { id: "tam", name: "Tam" }],
      enemies: [{ id: "lurker", name: "Thorn Lurker" }],
    });
    assert.ok(!without.rulesetFight!.encounter.combatants.some((one) => one.id === "tam"));
    assert.ok(without.rulesetFight!.adjustments.includes("Tam has no ruleset sheet and stays out of the fight."));
  }

  // The pools a ruleset names for the turn are shown in its order, once each (1.375).
  const shown = parsedOrThrow(
    variant(fiveEText, (doc) => (doc.combat.display = { pools: ["hit_dice", "hp"] })),
    "the 5e example naming its pools",
  );
  const shownState = started({
    definition: shown,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "lurker", name: "Thorn Lurker" }],
  });
  assert.deepEqual(
    view(shown, shownState)
      .combatants.find((c) => c.id === "brenna")!
      .pools?.map((pool) => pool.id),
    ["hit_dice", "hp"],
    "the named pools, in the ruleset's order",
  );

  const rough = started({
    definition: ember,
    cards: emberCards,
    partyCatalogs: emberCatalogs,
    party: emberParty,
    enemies: [{ id: "moth", name: "Cinder Moth" }],
  });
  assert.equal(view(ember, rough).ruleset.id, "ember-roads");
  // A member the setup invented, with no sheet, stays out of the fight.
  {
    const without = started({
      definition: ember,
      cards: emberCards,
      partyCatalogs: emberCatalogs,
      party: [...emberParty, { id: "wick", name: "Wick" }],
      enemies: [{ id: "moth", name: "Cinder Moth" }],
    });
    assert.ok(!without.rulesetFight!.encounter.combatants.some((one) => one.id === "wick"));
    assert.ok(without.rulesetFight!.adjustments.includes("Wick has no ruleset sheet and stays out of the fight."));
  }
}

// ── Where an opponent's numbers come from: a bestiary, a proposal, a tier ──
{
  const byReference = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "a", name: "Something", creature: "creatures/thorn-lurker" }],
  });
  const byName = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "a", name: "Thorn Lurker" }],
  });
  const lurker = (state: CombatDirectorState) => rulesetCombatant(state.rulesetFight!.encounter, "a")!;
  assert.equal(lurker(byReference).defense, lurker(byName).defense, "a reference and a name find the same creature");
  assert.ok(lurker(byName).actions.length > 0);
  assert.deepEqual(byName.rulesetFight!.adjustments, [], "a creature that was written needs no adjusting");

  const clamped = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [
      {
        id: "a",
        name: "Invented Horror",
        tier: "cr_1_4",
        proposed: {
          health: 900,
          defense: 40,
          initiativeModifier: 9,
          tier: "cr_1_4",
          resist: ["fire", "narrative"],
          actions: [
            {
              id: "rend",
              name: "Rend",
              budget: "action",
              toHit: 40,
              damage: { dice: "20d12", flat: 30, type: "slashing" },
            },
          ],
        },
      },
    ],
  });
  const horror = rulesetCombatant(clamped.rulesetFight!.encounter, "a")!;
  assert.equal(horror.health!.max, 22, "health was pulled to the top of the CR 1/4 band");
  assert.equal(horror.defense, 14, "defense is the tier's own, plus the headroom one rung allows");
  assert.ok(
    clamped.rulesetFight!.adjustments.some((line) => line.startsWith("Invented Horror: ")),
    "every clamp says what it changed, named after the opponent it changed",
  );
  assert.ok(
    clamped.rulesetFight!.adjustments.some((line) => /damage type/i.test(line)),
    "a damage type this ruleset does not have is dropped and said out loud",
  );

  const tiered = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "a", name: "Nameless Thing", tier: "cr_2" }],
  });
  const thing = rulesetCombatant(tiered.rulesetFight!.encounter, "a")!;
  assert.equal(thing.block!.tier, "cr_2");
  // The ruleset's contests are everybody's, so they are not what a tier gave it.
  assert.equal(
    thing.actions.filter((action) => action.kind !== "contest").length,
    1,
    "a tier gives one attack and nothing else",
  );
  // Its one attack is named for what it is, not for whom ("Orc Raider 2
  // readies Orc Raider 2: attack"), and it walks as most of the bestiary does: with no speed a
  // tier-built ogre never left its cell and readied all fight.
  assert.equal(thing.actions.find((action) => action.kind !== "contest")?.label, "Attack");
  assert.ok(thing.speed > 0, "the walk most of the bestiary has");
  assert.ok(
    tiered.rulesetFight!.adjustments.some((line) => line.includes("was built from the numbers of")),
    "an opponent nobody wrote says where its numbers came from",
  );
  const unknownTier = started({
    definition: ember,
    cards: emberCards,
    partyCatalogs: emberCatalogs,
    party: emberParty,
    enemies: [{ id: "a", name: "Road thing", tier: "apocalypse" }],
  });
  assert.equal(rulesetCombatant(unknownTier.rulesetFight!.encounter, "a")!.block!.tier, "stray", "the bottom rung");
  assert.ok(unknownTier.rulesetFight!.adjustments.some((line) => line.includes("apocalypse")));

  // A ruleset with no threat scale and nothing written has nothing to build an opponent out of.
  const scaleless = parsedOrThrow(
    variant(fiveEText, (doc) => {
      delete (doc.combat as Record<string, unknown>).threat;
      delete doc.catalogs;
    }),
    "a ruleset with no threat scale",
  );
  assert.match(
    refusedStart({
      definition: scaleless,
      cards: fiveECards,
      partyCatalogs: {},
      party: fiveEParty,
      enemies: [{ id: "a", name: "Nameless Thing" }],
    }),
    /declares no threat tiers/,
  );
}

// ── One accepted choice, and one refusal that changes nothing ──
for (const setup of [
  {
    what: "5e",
    definition: fiveE,
    cards: fiveECards,
    catalogs: spellCatalogs,
    party: fiveEParty,
    enemy: { id: "lurker", name: "Thorn Lurker" } as RulesetFightOpponent,
  },
  {
    what: "Ember Roads",
    definition: ember,
    cards: emberCards,
    catalogs: emberCatalogs,
    party: emberParty,
    enemy: { id: "moth", name: "Cinder Moth" } as RulesetFightOpponent,
  },
]) {
  const { definition, what } = setup;
  // A seed whose initiative puts a party member first, found by trying a few.
  let state = started({
    definition,
    cards: setup.cards,
    partyCatalogs: setup.catalogs,
    party: setup.party,
    enemies: [setup.enemy],
  });
  for (let seed = 1; seed < 60 && view(definition, state).controller !== "manual"; seed++) {
    state = started({
      definition,
      cards: setup.cards,
      partyCatalogs: setup.catalogs,
      party: setup.party,
      enemies: [setup.enemy],
      seed,
    });
  }
  assert.equal(view(definition, state).controller, "manual", `${what}: a party member opens the fight`);
  assert.equal(state.stage, "action");

  // A window the fight is holding open is waited on exactly as a turn is, and by whoever it asks.
  // Reading only the turn would leave a client whose own party member is being asked seeing an
  // opponent's turn and sending `continue` at it forever.
  {
    const held = JSON.parse(JSON.stringify(state)) as typeof state;
    const fight = held.rulesetFight!;
    const asked = view(definition, held).actorId!;
    fight.encounter.turn = fight.encounter.order.findIndex((id) => id !== asked);
    fight.encounter.window = {
      id: "w1",
      kind: "reaction",
      trigger: {
        kind: "leaves-reach",
        moverId: setup.enemy.id,
        from: { x: 0, y: 0 },
        to: { x: 1, y: 0 },
      },
      waiting: [asked],
    };
    assert.equal(
      rulesetDirectorStage(held),
      "action",
      `${what}: the fight waits on the one being asked, not on whoever is on turn`,
    );
    const carried = JSON.stringify(fight.encounter.window);
    const answerable = (view(definition, held).options ?? []).length > 0;
    const went = commandRulesetCombatDirector(definition, held, { type: "continue" });
    assert.equal(went.ok, true);
    if (answerable)
      assert.equal(
        JSON.stringify(held.rulesetFight!.encounter.window),
        carried,
        `${what}: and asking again moves nothing, because the answer is theirs to give`,
      );
    // Asked with nothing to answer with, a player is never shown an empty prompt: it lets it go by.
    else assert.notEqual(held.rulesetFight!.encounter.window?.id, "w1", `${what}: an empty ask passes by itself`);
  }

  const before = view(definition, state);
  const actorId = before.actorId!;
  assert.ok(before.options?.length, `${what}: a human on turn is offered a menu`);
  const attack = before.options!.find((option) => option.targetIds.includes(setup.enemy.id));
  assert.ok(attack, `${what}: something on the menu can be pointed at the opponent`);

  // A refusal changes nothing at all.
  const frozen = JSON.stringify(state.rulesetFight);
  const badTarget = commandRulesetCombatDirector(definition, state, {
    type: "ruleset",
    optionId: attack.id,
    targetIds: [actorId],
  });
  assert.ok(!badTarget.ok && badTarget.code === "ruleset_combat_bad-target", `${what}: ${JSON.stringify(badTarget)}`);
  assert.equal(JSON.stringify(state.rulesetFight), frozen, `${what}: a refusal leaves the fight untouched`);
  const unknown = commandRulesetCombatDirector(definition, state, {
    type: "ruleset",
    optionId: "nothing-like-this",
    targetIds: [setup.enemy.id],
  });
  assert.ok(!unknown.ok && unknown.code === "ruleset_combat_unknown-option");
  assert.equal(JSON.stringify(state.rulesetFight), frozen);
  // The other two styles' commands are not this style's.
  for (const wrong of [
    { type: "begin", unitId: actorId },
    { type: "classic", action: { type: "defend" } },
  ] as const) {
    const answered = commandRulesetCombatDirector(definition, state, wrong as never);
    assert.ok(!answered.ok && answered.code === "ruleset_combat_wrong_style", `${what}: ${wrong.type} is refused`);
  }

  const seqBefore = state.rulesetFight!.eventSeq;
  const accepted = commandRulesetCombatDirector(definition, state, {
    type: "ruleset",
    optionId: attack.id,
    targetIds: [setup.enemy.id],
  });
  assert.ok(accepted.ok, `${what}: a legal choice is accepted`);
  assert.ok(state.rulesetFight!.eventSeq > seqBefore, `${what}: the step left events behind`);
  const after = view(definition, state);
  const opponent = after.combatants.find((c) => c.id === setup.enemy.id)!;
  assert.equal(unitOf(state, setup.enemy.id).hp, opponent.health.value, `${what}: party and enemies stay in step`);
  assert.equal(unitOf(state, setup.enemy.id).maxHp, opponent.health.max);
  assert.ok(
    after.events.every((entry, index) => index === 0 || entry.seq > after.events[index - 1]!.seq),
    `${what}: the running number only goes up`,
  );

  // The projection is a projection.
  const printed = JSON.stringify(after);
  for (const leak of ['"build"', '"catalogs"', '"live"', '"seed"', '"cursor"', '"sheet"']) {
    assert.ok(!printed.includes(leak), `${what}: the view leaks ${leak}`);
  }
}

// ── `continue` resolves one turn and stops at the human ──
{
  const opponents: RulesetFightOpponent[] = [
    { id: "lurker", name: "Thorn Lurker" },
    { id: "hound", name: "Cinder Hound" },
  ];
  const opening = (seed: number) =>
    started({
      definition: fiveE,
      cards: fiveECards,
      partyCatalogs: spellCatalogs,
      party: fiveEParty,
      enemies: opponents,
      seed,
    });
  // A seed whose initiative puts an opponent first, found by trying a few.
  let state = opening(1);
  for (let seed = 2; seed < 60 && view(fiveE, state).controller === "manual"; seed++) state = opening(seed);
  assert.notEqual(view(fiveE, state).controller, "manual", "an opponent opens this fight");
  assert.equal(rulesetDirectorStage(state), "select");
  let turns = 0;
  while (view(fiveE, state).controller !== "manual" && !state.outcome && turns < 20) {
    const order = state.rulesetFight!.encounter.order;
    const before = state.rulesetFight!.encounter;
    const actorBefore = order[before.turn];
    assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "continue" }).ok);
    turns++;
    assert.notEqual(
      state.rulesetFight!.encounter.order[state.rulesetFight!.encounter.turn],
      actorBefore,
      "one continue resolves exactly one turn and moves on",
    );
  }
  assert.ok(turns > 0, "somebody the player does not play acted first");
  assert.equal(view(fiveE, state).controller, "manual", "and it stopped at the human");
  assert.equal(rulesetDirectorStage(state), "action");
}

// ── A party member handed to the Engine is played by the same picker ──
{
  const state = started({
    definition: ember,
    cards: emberCards,
    partyCatalogs: emberCatalogs,
    party: emberParty,
    enemies: [{ id: "moth", name: "Cinder Moth" }],
    seed: 11,
  });
  for (const member of emberParty) {
    assert.ok(commandRulesetCombatDirector(ember, state, { type: "control", unitId: member.id, controller: "ai" }).ok);
  }
  assert.deepEqual(state.rulesetFight!.controllers, { juno: "ai", pell: "ai" });
  assert.notEqual(view(ember, state).controller, "manual", "nobody is waiting for the player now");
  assert.equal(view(ember, state).options, undefined, "and no menu is sent for a turn the player does not play");
  let guard = 0;
  while (!state.outcome && guard++ < 200) {
    assert.ok(commandRulesetCombatDirector(ember, state, { type: "continue" }).ok);
  }
  assert.ok(state.outcome, "a fight nobody plays still finishes");
  assert.ok(
    commandRulesetCombatDirector(ember, state, { type: "control", unitId: "juno", controller: "manual" }).ok === false,
    "and nothing moves after it is over",
  );
}

// ── The picker never double spends, never stalls and always ends the turn ──
for (const setup of [
  {
    what: "5e",
    definition: fiveE,
    cards: fiveECards,
    catalogs: spellCatalogs,
    party: fiveEParty,
    enemy: "Thorn Lurker",
  },
  {
    what: "Ember Roads",
    definition: ember,
    cards: emberCards,
    catalogs: emberCatalogs,
    party: emberParty,
    enemy: "Cinder Moth",
  },
]) {
  let resolved = 0;
  /** Which pools the picker actually paid out of, over the whole sweep. */
  const spentPools = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const state = started({
      definition: setup.definition,
      cards: setup.cards,
      partyCatalogs: setup.catalogs,
      party: setup.party,
      enemies: [
        { id: "a", name: setup.enemy },
        { id: "b", name: setup.enemy },
      ],
      seed,
    });
    for (const member of setup.party) {
      commandRulesetCombatDirector(setup.definition, state, { type: "control", unitId: member.id, controller: "ai" });
    }
    for (let turn = 0; turn < 8 && !state.outcome; turn++) {
      const before = state.rulesetFight!.encounter;
      const actor = before.order[before.turn]!;
      const spent = { ...rulesetCombatant(before, actor)!.budgets };
      assert.ok(commandRulesetCombatDirector(setup.definition, state, { type: "continue" }).ok);
      resolved++;
      const events = state.rulesetFight!.events.slice(-40).map((entry) => entry.event);
      for (const event of events) if (event.type === "spend") spentPools.add(event.pool);
      assert.ok(
        !events.some((event) => event.type === "refused"),
        `${setup.what} seed ${seed}: the picker chose something the rules refused`,
      );
      for (const [budget, left] of Object.entries(spent)) {
        const now = rulesetCombatant(state.rulesetFight!.encounter, actor)?.budgets[budget];
        if (now === undefined) continue;
        assert.ok(now <= left, `${setup.what}: a budget went up mid-turn`);
      }
      const now = state.rulesetFight!.encounter;
      assert.ok(!!state.outcome || now.order[now.turn] !== actor, `${setup.what} seed ${seed}: the turn never ended`);
    }
  }
  assert.ok(resolved >= 100, `${setup.what}: ${resolved} seeded turns were resolved`);
  // Paying out of a BIGGER pool is a candidate of its own, so the picker weighs casting something
  // bigger against casting it at all. Only the 5e draft has a pool family to climb.
  //
  // The party's two paid spells are written one rung apart and only one of them grows, so each pool
  // names exactly one thing: `slots_1` is Mending Light, `slots_2` is Ember Lance as written, and
  // `slots_3` can only be Ember Lance cast out of a bigger slot.
  if (setup.what === "5e") {
    assert.ok(
      spentPools.has("slots_3"),
      `${setup.what}: nothing was ever paid for out of a higher pool, it spent ${[...spentPools].join(", ")}`,
    );
    // An opponent built from a plain stat block has nothing to climb. A block's actions cost nothing
    // off any pool, so there is no bigger way for it to pay, whoever plays it, the Engine or a Game
    // Master. (One whose bestiary entry carries a sheet does; that is pinned in the creatures lane.)
    {
      const encounter = started({
        definition: setup.definition,
        cards: setup.cards,
        partyCatalogs: setup.catalogs,
        party: setup.party,
        enemies: [{ id: "a", name: setup.enemy }],
        seed: 1,
      }).rulesetFight!.encounter;
      const opponent = rulesetCombatant(encounter, "a")!;
      for (const action of opponent.actions) {
        for (const pool of ["slots_1", "slots_2", "slots_3"]) {
          assert.equal(
            planRulesetCombatCost(setup.definition, opponent, action, pool),
            null,
            `${setup.what}: an opponent's ${action.label} cannot be paid out of ${pool}`,
          );
        }
      }
    }
    // And the base way of paying is still there beside it: the bigger ways are candidates ADDED to
    // it, not candidates that replaced it. (What the extra rungs are worth against what they buy is
    // the picker's own weighing, and is not pinned here, so this reads the candidates themselves:
    // which of them a sweep happens to cast turns on the temperaments its seeds deal.)
    {
      const state = started({
        definition: setup.definition,
        cards: setup.cards,
        partyCatalogs: setup.catalogs,
        party: setup.party,
        enemies: [{ id: "a", name: setup.enemy }],
        seed: 1,
      });
      for (const member of setup.party)
        commandRulesetCombatDirector(setup.definition, state, { type: "control", unitId: member.id, controller: "ai" });
      for (let guard = 0; guard < 6 && currentRulesetActor(state.rulesetFight!.encounter)?.id !== "corwin"; guard++)
        commandRulesetCombatDirector(setup.definition, state, { type: "continue" });
      const encounter = state.rulesetFight!.encounter;
      assert.equal(currentRulesetActor(encounter)?.id, "corwin");
      const lances = rankRulesetChoices(setup.definition, state, encounter, "corwin", 200)
        .map((ranked) => ranked.candidate.action.option.label)
        .filter((label) => label.startsWith("Ember Lance"));
      assert.ok(
        lances.includes("Ember Lance") && lances.some((label) => label.includes("3rd")),
        `${setup.what}: the base way of paying vanished beside the bigger one: ${lances.join(", ")}`,
      );
    }
  }
}

// ── The picker leaves the dying alone, and points an ability at everybody it may take ──
{
  let blows = 0;
  let widest = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const state = started({
      definition: fiveE,
      cards: fiveECards,
      partyCatalogs: spellCatalogs,
      party: fiveEParty,
      enemies: [
        { id: "a", name: "Grave Piper" },
        { id: "b", name: "Thorn Lurker" },
      ],
      seed,
    });
    for (const member of fiveEParty) {
      commandRulesetCombatDirector(fiveE, state, { type: "control", unitId: member.id, controller: "ai" });
    }
    for (let turn = 0; turn < 30 && !state.outcome; turn++) {
      const before = state.rulesetFight!.encounter;
      const actor = rulesetCombatant(before, before.order[before.turn]!)!;
      const downBefore = new Set(before.combatants.filter((entry) => entry.down).map((entry) => entry.id));
      const seen = state.rulesetFight!.eventSeq;
      assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "continue" }).ok);
      if (actor.side !== "enemy") continue;
      const fresh = state.rulesetFight!.events.filter((entry) => entry.seq > seen).map((entry) => entry.event);
      for (const event of fresh) {
        if (event.type !== "attack" && event.type !== "damage") continue;
        blows++;
        assert.ok(
          !downBefore.has(event.targetId),
          `seed ${seed}: ${actor.name} went for ${event.targetId}, who was already down`,
        );
      }
      const saved = new Set(
        fresh.flatMap((event) => (event.type === "save" && event.sourceId === actor.id ? [event.actorId] : [])),
      );
      widest = Math.max(widest, saved.size);
    }
  }
  assert.ok(blows > 50, `${blows} blows from opponents were looked at`);
  assert.equal(widest, 2, "an ability that may take three people took both members of a party of two");
}

// ── Dying kept as a value: what the screen is told, and who the Engine's own players go for ──
{
  const valueDoc = variant(fiveEText, (doc) => {
    doc.sheet.live.tracks.push(
      { id: "dying", label: "Dying", min: 0, max: 5 },
      { id: "wounded", label: "Wounded", min: 0, max: 3 },
      { id: "doomed", label: "Doomed", min: 0, max: 3 },
    );
    doc.combat.dying = {
      kind: "value",
      track: "dying",
      wounded: "wounded",
      doomed: "doomed",
      diesAt: 4,
      down: { normal: 1, critical: 2 },
      recovery: { dice: { count: 1, sides: 20 }, dc: 10 },
      damageWhileDown: { normal: 1, critical: 2 },
      condition: "unconscious",
      movesInitiative: true,
    };
  });
  const valueFive = parsedOrThrow(valueDoc, "the 5e text with dying kept as a value");
  const downAtStart = { brenna: { pools: { hp: { value: 0 } }, tracks: { wounded: 1 } } };
  const open = (seed: number, live: RulesetLiveStates = downAtStart, definition = valueFive, positioned = false) => {
    const state = started({
      positioned,
      definition: definition,
      cards: fiveECards,
      partyCatalogs: spellCatalogs,
      party: fiveEParty,
      enemies: [{ id: "a", name: "Thorn Lurker" }],
      seed,
      live,
    });
    for (const member of fiveEParty) {
      commandRulesetCombatDirector(definition, state, { type: "control", unitId: member.id, controller: "ai" });
    }
    return state;
  };

  // The same first aid check twice. A critical failure on one can kill the patient.
  {
    const doc = structuredClone(valueDoc);
    doc.resolution.outcomes = {
      by: "margin",
      tiers: [
        { id: "crit_success", label: "Critical success", atLeast: 10, success: true, critical: true },
        { id: "success", label: "Success", atLeast: 0, success: true },
        { id: "failure", label: "Failure", atLeast: -9 },
        { id: "crit_failure", label: "Critical failure", critical: true },
      ],
    };
    Object.assign(doc.combat.attackRoll, { naturals: { max: "none", min: "none" }, outcomes: "resolution" });
    const aid = {
      budget: "action",
      attacker: { checks: ["might"] },
      targets: "ally",
      targetDying: true,
      recoveryDc: 5,
      onWin: { stabilizes: true },
    };
    doc.combat.contests = [
      { ...aid, id: "risky_aid", label: "Risky aid", onCriticalLoss: { raisesDying: 1 } },
      { ...aid, id: "safe_aid", label: "Safe aid" },
    ];
    const definition = parsedOrThrow(doc, "two first aid options");
    const state = open(3, { brenna: { pools: { hp: { value: 0 } }, tracks: { dying: 3 } } }, definition);
    const encounter = state.rulesetFight!.encounter;
    const choices = rankRulesetChoices(definition, state, encounter, "corwin", 200);
    const safe = choices.find(({ candidate }) => candidate.action.option.label === "Safe aid");
    const risky = choices.find(({ candidate }) => candidate.action.option.label === "Risky aid");
    assert.ok(safe && risky, "both first aid options are available on Corwin’s turn");
    assert.ok((risky.candidate.risk ?? 0) > (safe.candidate.risk ?? 0), "the risk includes killing the patient");
    assert.ok(safe.score > risky.score, "the safer treatment ranks higher");
  }

  // What the fight screen is told: the number, the limit, and wounded and doomed above 0.
  {
    const state = open(1, {
      brenna: { pools: { hp: { value: 0 } }, tracks: { dying: 2, wounded: 1 } },
      corwin: { tracks: { doomed: 1 } },
    });
    const told = view(valueFive, state).combatants;
    assert.equal(told.find((one) => one.id === "brenna")!.down, true);
    assert.deepEqual(told.find((one) => one.id === "brenna")!.deathTrack, {
      dying: 2,
      diesAt: 4,
      wounded: 1,
      recoveryDc: 12,
    });
    assert.deepEqual(
      told.find((one) => one.id === "corwin")!.deathTrack,
      { dying: 0, diesAt: 3, doomed: 1 },
      "doomed brings the limit down, and wounded is left out at 0",
    );
    assert.equal(told.find((one) => one.id === "a")!.deathTrack, undefined, "an opponent has none");
    Object.assign(
      state.rulesetFight!.encounter.combatants.find((one) => one.id === "brenna")!,
      { dying: false, defeated: true },
    );
    assert.deepEqual(
      view(valueFive, state).combatants.find((one) => one.id === "brenna")!.deathTrack,
      { dying: 2, diesAt: 4, wounded: 1 },
      "the dead make no recovery check",
    );
    const five = view(
      fiveE,
      started({
        definition: fiveE,
        cards: fiveECards,
        partyCatalogs: spellCatalogs,
        party: fiveEParty,
        enemies: [{ id: "a", name: "Thorn Lurker" }],
        seed: 1,
      }),
    );
    assert.deepEqual(five.combatants.find((one) => one.id === "brenna")!.deathTrack, {
      successes: 0,
      failures: 0,
      successesMax: 3,
      failuresMax: 3,
    });
  }

  // Whoever walks in dying and has the first turn starts it with their check, once, whether the fight
  // begins at once or after the party is set down.
  {
    let begun = 0;
    for (let seed = 1; seed <= 12; seed++)
      for (const deploy of [false, true]) {
        const state = started({
          definition: valueFive,
          cards: fiveECards,
          partyCatalogs: spellCatalogs,
          party: fiveEParty,
          enemies: [{ id: "a", name: "Thorn Lurker" }],
          seed,
          live: downAtStart,
          ...(deploy ? { positioned: true, deploy } : {}),
        });
        const fight = state.rulesetFight!;
        const checks = () =>
          fight.events.filter(({ event }) => event.type === "dyingValue" && event.cause === "recovery").length;
        if (deploy) {
          assert.ok(fight.deploy, "the party is set down first");
          assert.equal(checks(), 0, "nobody's turn has begun");
          assert.ok(commandRulesetCombatDirector(valueFive, state, { type: "deployed" }).ok);
        }
        const first = fight.encounter.order[fight.encounter.turn] === "brenna";
        assert.equal(checks(), first ? 1 : 0, `seed ${seed}`);
        if (!first) continue;
        begun++;
        const types = fight.events.map(({ event }) => event.type);
        assert.ok(types.lastIndexOf("dyingValue") > types.lastIndexOf("turn"), "as that turn begins");
        const cursor = fight.encounter.cursor;
        assert.ok(commandRulesetCombatDirector(valueFive, state, { type: "orders", unitId: "corwin" } as never));
        assert.equal(fight.encounter.cursor, cursor);
        assert.equal(checks(), 1);
      }
    assert.ok(begun >= 4, `${begun} fights began with her turn`);

    // With nobody left standing the fight is lost as it begins: no check, and the sheets stay as they were.
    let lost = 0;
    const fallen = { pools: { hp: { value: 0 } }, tracks: { dying: 3 }, conditions: ["unconscious"] };
    for (const party of [fiveEParty.slice(0, 1), fiveEParty])
      for (let seed = 1; seed <= 8; seed++)
        for (const deploy of [false, true]) {
          const state = started({
            definition: valueFive,
            cards: fiveECards,
            partyCatalogs: spellCatalogs,
            party,
            enemies: [{ id: "a", name: "Thorn Lurker" }],
            seed,
            live: { brenna: fallen, corwin: fallen },
            ...(deploy ? { positioned: true, deploy } : {}),
          });
          const fight = state.rulesetFight!;
          // As where the Engine plays everybody: nobody is left to set them down.
          if (fight.deploy) rulesetBeginFight(valueFive, state, fight);
          syncRulesetCombatants(valueFive, state);
          assert.equal(state.outcome, "defeat");
          assert.deepEqual(
            fight.events.filter(({ event }) => event.type === "dyingValue" || event.type === "outcome"),
            [],
            `seed ${seed}`,
          );
          for (const { id } of party)
            assert.equal(rulesetFightLiveStates(fight)[id]!.tracks!.dying, 3, `seed ${seed}: ${id}`);
          const turn = fight.encounter.order[fight.encounter.turn];
          if (party.some((member) => member.id === turn)) lost++;
          const { eventSeq } = fight;
          assert.equal(commandRulesetCombatDirector(valueFive, state, { type: "continue" }).ok, false, "it is over");
          assert.equal(fight.eventSeq, eventSeq);
        }
    assert.ok(lost >= 8, `${lost} of them opened on one of the fallen`);
  }

  // A companion who can mend heals the one who is down before anything else.
  for (const definition of [fiveE, valueFive]) {
    let healed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const state = open(seed, { brenna: { pools: { hp: { value: 0 } } } }, definition);
      assert.ok(rulesetCombatant(state.rulesetFight!.encounter, "brenna")!.dying, "she starts down and dying");
      for (let turn = 0; turn < 12 && !state.outcome; turn++) {
        const encounter = state.rulesetFight!.encounter;
        const seen = state.rulesetFight!.eventSeq;
        const actor = encounter.order[encounter.turn];
        // Only where she is still lying there as his turn comes: a check of hers may have ended it.
        const lying = rulesetCombatant(encounter, "brenna")!.down && !rulesetCombatant(encounter, "brenna")!.defeated;
        assert.ok(commandRulesetCombatDirector(definition, state, { type: "continue" }).ok);
        if (actor !== "corwin") continue;
        if (!lying) break;
        const fresh = state.rulesetFight!.events.filter((entry) => entry.seq > seen).map((entry) => entry.event);
        const first = fresh.find(
          (event) => event.type === "heal" || event.type === "attack" || event.type === "damage",
        );
        assert.equal(first?.type, "heal", `seed ${seed}: Corwin's first act was ${first?.type}`);
        assert.equal(first.type === "heal" && first.targetId, "brenna");
        healed++;
        break;
      }
    }
    assert.ok(healed >= 6, `${healed} of 12 fights reached Corwin's turn with Brenna down`);
  }

  // Opponents leave the fallen alone, unless they are cruel and the game allows it.
  for (const definition of [fiveE, valueFive]) {
    const target = (cruel: boolean) => {
      const state = open(1, { brenna: { pools: { hp: { value: 0 } } } }, definition, true);
      // Brenna lies beside it, and Corwin stands just as near.
      const board = state.rulesetFight!.encounter;
      const at = rulesetCombatant(board, "a")!;
      const next = rulesetCombatant(board, "brenna")!;
      next.x = at.x! + 1;
      next.y = at.y!;
      const other = rulesetCombatant(board, "corwin")!;
      other.x = at.x!;
      other.y = at.y! + 1;
      // It is cruel either way: whether the game allows it is all that differs.
      unitOf(state, "a").aiHints = { temperament: "cruel" };
      state.cruel = cruel;
      syncRulesetCombatants(definition, state);
      const encounter = state.rulesetFight!.encounter;
      assert.ok(rulesetCombatant(encounter, "brenna")!.down, "she starts down");
      return {
        picked: pickRulesetChoice(definition, state, encounter, "a")?.choice.targetIds[0],
        considered: rankRulesetChoices(definition, state, encounter, "a", 200).flatMap(
          (ranked) => ranked.candidate.action.choice.targetIds,
        ),
      };
    };
    assert.equal(target(false).picked, "corwin", "an opponent goes for somebody standing");
    assert.ok(!target(false).considered.includes("brenna"), "and does not so much as weigh the one lying there");
    assert.ok(
      target(true).considered.includes("brenna"),
      `${definition.name}: a cruel one, where the game allows it, weighs finishing her`,
    );
  }
}

// ── Whatever its temperament, an opponent that can strike does not stand there dodging ──
{
  const temperaments = [
    "reckless",
    "cautious",
    "opportunistic",
    "protective",
    "supportive",
    "disciplined",
    "cowardly",
    "patient",
    "methodical",
    "coordinated",
  ] as const;
  for (const adjective of temperaments) {
    const state = started({
      definition: fiveE,
      cards: fiveECards,
      partyCatalogs: spellCatalogs,
      party: [fiveEParty[0]!],
      // The sturdiest creature the example ships against a fighter: a blow takes a small share of
      // either one's health, which is exactly where a standard action used to outscore every attack.
      enemies: [{ id: "sentinel", name: "Hollow Sentinel" }],
      seed: 11,
    });
    unitOf(state, "sentinel").tactics = {
      version: 1,
      seed: 11,
      category: "other",
      proficiency: "master",
      role: "bulwark",
      adjective,
    };
    commandRulesetCombatDirector(fiveE, state, { type: "control", unitId: "brenna", controller: "ai" });
    let struck = 0;
    let stood = 0;
    for (let turn = 0; turn < 12 && !state.outcome; turn++) {
      const before = state.rulesetFight!.encounter;
      const actor = before.order[before.turn]!;
      const seen = state.rulesetFight!.eventSeq;
      assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "continue" }).ok);
      if (actor !== "sentinel") continue;
      const fresh = state.rulesetFight!.events.filter((entry) => entry.seq > seen).map((entry) => entry.event);
      if (fresh.some((event) => event.type === "attack" && event.actorId === "sentinel")) struck++;
      if (fresh.some((event) => event.type === "standard")) stood++;
    }
    assert.ok(struck > 0, `a ${adjective} sentinel attacks`);
    assert.equal(stood, 0, `a ${adjective} sentinel with a blow to land never spends its turn on a standard action`);
  }
}

// ── A Game Master that answers "end turn" ends the turn ──
{
  const state = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: [fiveEParty[0]!],
    enemies: [{ id: "sentinel", name: "Hollow Sentinel", boss: true }],
    gm: true,
    seed: 11,
  });
  commandRulesetCombatDirector(fiveE, state, { type: "control", unitId: "brenna", controller: "ai" });
  // Walk to the boss's turn: its window opens instead of the Engine playing it.
  for (let guard = 0; guard < 6 && !state.window; guard++) {
    assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "continue" }).ok);
  }
  assert.equal(state.window?.actorId, "sentinel", "the boss's turn is a decision");
  const rest = state.window!.options.find((option) => option.optionId === "end-turn");
  assert.ok(rest, "ending the turn is one of the things a Game Master may choose");
  assert.ok(state.window!.options.length > 1, "beside everything else the boss could do");
  const round = state.rulesetFight!.encounter.round;
  assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "choose", candidateId: rest!.id }).ok);
  const after = state.rulesetFight!.encounter;
  assert.ok(
    state.window?.actorId !== "sentinel" || after.round > round,
    "the same window is not opened again for the same turn",
  );
  assert.notEqual(after.order[after.turn], "sentinel", "and the turn has moved on");
}

// ── A boss on a board never walks onto somebody, and a pick that would is played anyway ──
// (a war-chief offered only walks onto his own archer's cell stood on his
// turn for good.)
{
  const state = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: [fiveEParty[0]!],
    enemies: [{ id: "sentinel", name: "Hollow Sentinel", boss: true }],
    gm: true,
    positioned: true,
    seed: 11,
  });
  commandRulesetCombatDirector(fiveE, state, { type: "control", unitId: "brenna", controller: "ai" });
  for (let guard = 0; guard < 6 && !state.window; guard++) {
    assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "continue" }).ok);
  }
  assert.equal(state.window?.actorId, "sentinel", "the boss's turn is a decision");
  const encounter = state.rulesetFight!.encounter;
  const boss = rulesetCombatant(encounter, "sentinel")!;
  for (const option of state.window!.options) {
    if (option.to) assert.ok(!rulesetCellTakenFor(encounter, boss, option.to), `option ${option.id} walks onto nobody`);
  }
  // The board moves under the question: whatever the pick walks to, Brenna now stands there.
  const brenna = rulesetCombatant(encounter, "brenna")!;
  const pick = state.window!.options.find((option) => option.to) ?? state.window!.options[0]!;
  const home = { x: brenna.x, y: brenna.y };
  if (pick.to) {
    brenna.x = pick.to.x;
    brenna.y = pick.to.y;
    assert.ok(rulesetCellTakenFor(encounter, boss, pick.to));
  }
  const turn = encounter.turn;
  const round = encounter.round;
  assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "choose", candidateId: pick.id }).ok);
  const now = state.rulesetFight!.encounter;
  const moved = rulesetCombatant(now, "sentinel")!;
  assert.ok(
    !(pick.to && moved.x === pick.to.x && moved.y === pick.to.y),
    "it never ends in the cell somebody stands in",
  );
  assert.ok(
    state.window !== undefined || now.turn !== turn || now.round !== round || !!now.window,
    "and the fight is not left standing on its turn",
  );
  void home;
}

// ── A boss that walks onto a fallen friend's cell finishes its turn (Grak's pick onto his dead archer's cell never answered, and the fight stood on his turn) ──
{
  const state = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: [fiveEParty[0]!],
    enemies: [
      { id: "sentinel", name: "Hollow Sentinel", boss: true },
      { id: "lurker", name: "Thorn Lurker" },
    ],
    gm: true,
    positioned: true,
    seed: 11,
  });
  commandRulesetCombatDirector(fiveE, state, { type: "control", unitId: "brenna", controller: "ai" });
  {
    // Brenna four cells off, so the boss walks before it strikes.
    const board = state.rulesetFight!.encounter;
    const boss = rulesetCombatant(board, "sentinel")!;
    const brenna = rulesetCombatant(board, "brenna")!;
    const width = board.board!.grid!.width;
    brenna.x = boss.x! + 4 < width ? boss.x! + 4 : boss.x! - 4;
    brenna.y = boss.y!;
    brenna.movementLeft = 0;
  }
  for (let guard = 0; guard < 8 && !state.window; guard++) {
    assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "continue" }).ok);
  }
  assert.equal(state.window?.actorId, "sentinel", "the boss's turn is a decision");
  const encounter = state.rulesetFight!.encounter;
  const pick = state.window!.options.find((option) => option.to);
  assert.ok(pick?.to, "the boss is offered a walk first");
  {
    const lurker = rulesetCombatant(encounter, "lurker")!;
    lurker.x = pick.to!.x;
    lurker.y = pick.to!.y;
    lurker.down = true;
    lurker.defeated = true;
    const started = Date.now();
    assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "choose", candidateId: pick.id }).ok);
    assert.ok(Date.now() - started < 20_000, "the pick is answered");
  }
}

// ── A finished fight says so once ──
{
  const state = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "a", name: "Thorn Lurker" }],
    seed: 3,
  });
  for (const member of fiveEParty) {
    commandRulesetCombatDirector(fiveE, state, { type: "control", unitId: member.id, controller: "ai" });
  }
  for (let turn = 0; turn < 200 && !state.outcome; turn++) {
    assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "continue" }).ok);
  }
  assert.ok(state.outcome, "the fight ends");
  assert.equal(
    state.rulesetFight!.events.filter((entry) => entry.event.type === "outcome").length,
    1,
    "and its log says how exactly once",
  );
}

// ── Victory, defeat, and the Engine's own summary ──
{
  const win = started({
    definition: ember,
    cards: emberCards,
    partyCatalogs: emberCatalogs,
    party: emberParty,
    enemies: [{ id: "moth", name: "Cinder Moth" }],
    seed: 5,
  });
  for (const member of emberParty) {
    commandRulesetCombatDirector(ember, win, { type: "control", unitId: member.id, controller: "ai" });
  }
  let guard = 0;
  while (!win.outcome && guard++ < 400) commandRulesetCombatDirector(ember, win, { type: "continue" });
  assert.ok(win.outcome === "victory" || win.outcome === "defeat", `the fight ended: ${win.outcome}`);
  assert.equal(win.stage, "finished");
  assert.ok(win.summary, "the Engine's own summary is filled from the fight");
  assert.equal(win.summary!.outcome, win.outcome);
  assert.equal(win.summary!.party.length, 2);
  assert.equal(win.summary!.enemies.length, 1);
  const ended = view(ember, win);
  assert.ok(ended.summary, "and the ruleset's own summary rides beside it");
  assert.equal(ended.summary!.outcome, win.outcome === "victory" ? "victory" : "defeat");
  assert.equal(ended.options, undefined, "a finished fight offers nothing");
  assert.equal(
    win.summary!.enemies[0]!.defeated,
    ended.summary!.enemies[0]!.defeated,
    "both summaries agree about the opponent",
  );

  // Running away is the director's own ending, and it still fills a summary.
  const fled = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "lurker", name: "Thorn Lurker" }],
  });
  assert.ok(commandRulesetCombatDirector(fiveE, fled, { type: "flee" }).ok);
  assert.equal(fled.outcome, "flee");
  assert.equal(fled.summary!.outcome, "flee");
  assert.equal(rulesetDirectorStage(fled), "finished");
}

// ── Plain JSON, and dice that pick up where they were left ──
{
  const state = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "lurker", name: "Thorn Lurker" }],
    seed: 21,
  });
  for (const member of fiveEParty) {
    commandRulesetCombatDirector(fiveE, state, { type: "control", unitId: member.id, controller: "ai" });
  }
  for (let turn = 0; turn < 3 && !state.outcome; turn++) {
    commandRulesetCombatDirector(fiveE, state, { type: "continue" });
  }
  const cursor = state.rulesetFight!.encounter.cursor;
  assert.ok(cursor > 0, "the fight has thrown dice");
  const reloaded = JSON.parse(JSON.stringify(state)) as CombatDirectorState;
  assert.deepEqual(reloaded.rulesetFight, state.rulesetFight, "a round trip changes nothing");
  const continuedHere = structuredClone(state);
  commandRulesetCombatDirector(fiveE, continuedHere, { type: "continue" });
  commandRulesetCombatDirector(fiveE, reloaded, { type: "continue" });
  assert.deepEqual(
    reloaded.rulesetFight!.events.map((entry) => entry.event),
    continuedHere.rulesetFight!.events.map((entry) => entry.event),
    "and the same dice come next",
  );
  // The cursor is what makes that true: rolling from zero would not agree.
  // Eight dice from each, because one d20 agrees by chance one time in twenty.
  const eight = (from: number) => {
    const roll = rulesetCombatRoller(state.rulesetFight!.encounter.seed, from);
    return Array.from({ length: 8 }, () => roll(20));
  };
  assert.notDeepEqual(eight(0), eight(cursor), "the dice after the cursor are not the dice the fight opened with");
  assert.deepEqual(eight(cursor), eight(cursor), "and the same cursor always gives the same dice");

  // The live sheet state the route writes back is keyed the way the game stores it.
  const live = rulesetFightLiveStates(state.rulesetFight!);
  assert.deepEqual(Object.keys(live).sort(), ["brenna", "corwin"]);
}

// ── A Game Master's boss with nobody in reach walks toward the fight before it is asked (a war-chief offered only readying, hiding and dodging readied three rounds
//    running), and what the Game Master chose says so on the debug log ──
{
  const state = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "lurker", name: "Thorn Lurker", boss: true }],
    positioned: true,
    gm: true,
  });
  const encounter = state.rulesetFight!.encounter;
  const width = encounter.board!.grid!.width;
  const lurker = rulesetCombatant(encounter, "lurker")!;
  // Far off at the board's other end, out of reach even after a full walk.
  for (const one of encounter.combatants) {
    one.x = one.side === "party" ? 0 : width - 1;
    one.y = one.side === "party" ? (one.id === "brenna" ? 0 : 1) : 0;
  }
  const startX = lurker.x!;
  const seq = state.rulesetFight!.eventSeq;
  // The party stays where it is: each of its turns is ended as it comes.
  for (let guard = 0; guard < 8 && !state.window; guard++) {
    const now = state.rulesetFight!.encounter;
    const on = now.order[now.turn]!;
    if (on === "lurker" && rulesetCombatant(now, "lurker")!.x !== startX) break;
    const command =
      on === "lurker"
        ? ({ type: "continue" } as const)
        : ({ type: "ruleset", optionId: "end-turn", targetIds: [] } as const);
    assert.ok(commandRulesetCombatDirector(fiveE, state, command).ok);
  }
  const after = state.rulesetFight!.events.filter((entry) => entry.seq > seq).map((entry) => entry.event);
  assert.ok(rulesetCombatant(state.rulesetFight!.encounter, "lurker")!.x! < startX, JSON.stringify(after));
  assert.ok(
    after.some(
      (event) =>
        event.type === "reasoning" && event.actorId === "lurker" && event.reasons.some((one) => one.why === "approach"),
    ),
    JSON.stringify(after),
  );
  // Asked from there, what the Game Master picks says the Game Master picked it.
  // Its next turn, close enough to strike, is asked of the Game Master.
  for (let guard = 0; guard < 8 && !state.window; guard++) {
    const now = state.rulesetFight!.encounter;
    const on = now.order[now.turn]!;
    const command =
      on === "lurker"
        ? ({ type: "continue" } as const)
        : ({ type: "ruleset", optionId: "end-turn", targetIds: [] } as const);
    assert.ok(commandRulesetCombatDirector(fiveE, state, command).ok);
  }
  assert.equal(state.window?.actorId, "lurker", "and is asked what to do from there");
  // The defense its targets show says how much of it is the cover they stand in: the number the
  // rules check a blow of the boss's against, with the cover apart.
  {
    const now = state.rulesetFight!.encounter;
    const tiles = structuredClone(now.board!.grid!.tiles);
    const shown = () => view(fiveE, state).combatants.find((one) => one.id === "brenna")!;
    const rules = () =>
      rulesetDefenseAgainst(
        fiveE,
        fiveE.combat!,
        now,
        rulesetCombatant(now, "brenna")!,
        rulesetCombatant(now, "lurker")!,
      );
    for (const ground of ["plains", "ruin"] as const) {
      now.board!.grid!.tiles = tiles.map((row) => row.map(() => ground));
      const against = rules();
      assert.equal(shown().defense, against.defense, ground);
      assert.equal(shown().cover, against.cover > 0 ? against.cover : undefined, ground);
    }
    assert.equal(shown().cover, 2, "standing in ruins is cover");
    now.board!.grid!.tiles = tiles;
  }
  {
    // A pick other than the Engine's first says what the first was ("choice
    // number 3" told the player nothing).
    const first = state.window!.options.find((option) => option.suggested?.rank === 1);
    assert.ok(first?.label, "the Engine has a first choice");
    // The same choice offered twice, picked as the second, is said as taking the first ("chose it over the Engine's first choice, Maul Smash on Garrick Thorne", 21 times).
    const twin = state.window!.options.find(
      (option) => option !== first && option.label === first!.label && option.targetId === first!.targetId,
    );
    assert.ok(twin, "this menu offers the first choice twice");
    {
      const copy = structuredClone(state);
      const seq = copy.rulesetFight!.eventSeq;
      assert.ok(commandRulesetCombatDirector(fiveE, copy, { type: "choose", candidateId: twin.id }).ok);
      const said = copy.rulesetFight!.events.flatMap((entry) =>
        entry.seq > seq && entry.event.type === "reasoning"
          ? entry.event.reasons.filter((one) => one.why === "gmPick")
          : [],
      );
      assert.deepEqual(said, [{ why: "gmPick", rank: 1 }]);
    }
    // Another choice, not the same one offered twice.
    const pick = state.window!.options.find(
      (option) => option.label !== first!.label || option.targetId !== first!.targetId,
    )!;
    assert.ok(pick, "and another");
    const before = state.rulesetFight!.eventSeq;
    assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "choose", candidateId: pick.id }).ok);
    const why = state.rulesetFight!.events.flatMap((entry) =>
      entry.seq > before && entry.event.type === "reasoning"
        ? entry.event.reasons.filter((one) => one.why === "gmPick")
        : [],
    );
    assert.equal(why.length, 1, "the Game Master's pick has its why");
    assert.deepEqual((why[0] as { over?: unknown }).over, {
      label: first!.label,
      ...(first!.targetId ? { targetId: first!.targetId } : {}),
      // A first choice to end the turn is said as such.
      ...(first!.kind === "wait" ? { ends: true } : {}),
    });
  }
}

// ── A fight on a board, from the same path the tactical style takes ──
{
  const state = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "lurker", name: "Thorn Lurker" }],
    positioned: true,
  });
  const projected = view(fiveE, state);
  const grid = projected.grid;
  assert.ok(grid, "a positioned fight sends its board");
  assert.equal(grid.tiles.length, grid.height);
  for (const row of grid.tiles) assert.equal(row.length, grid.width);
  assert.deepEqual(grid.distance, { label: "ft", perCell: 5 }, "and what one cell of it is worth");
  // The board sizes are the tactical style's own; nothing here has a generator of its own.
  assert.ok(grid.width >= 12 && grid.width <= 14 && grid.height >= 8 && grid.height <= 10);
  for (const combatant of projected.combatants) {
    assert.equal(typeof combatant.x, "number", `${combatant.id} stands somewhere`);
    assert.ok(combatant.x! >= 0 && combatant.x! < grid.width);
    assert.ok(combatant.y! >= 0 && combatant.y! < grid.height);
    // The party's own Speed field is thirty feet, which is six squares; an opponent's is whatever
    // its own block says, in the same unit.
    if (combatant.side === "party") assert.equal(combatant.movement, 6, "thirty feet at five a square");
    else assert.ok(combatant.movement! >= 1, "and an opponent walks what its block says");
    assert.equal(combatant.movementLeft, combatant.movement);
  }
  const cells = new Set(projected.combatants.map((combatant) => `${combatant.x},${combatant.y}`));
  assert.equal(cells.size, projected.combatants.length, "and no two of them in the same cell");

  // The menu the actor on turn is sent carries somewhere to walk.
  const move = projected.options!.find((option) => option.id === RULESET_MOVE_OPTION);
  assert.ok(move, "a positioned menu offers the walk");
  assert.equal(move.kind, "move");
  assert.ok(move.cells!.length > 0);
  for (const cell of move.cells!) {
    assert.ok(cell.cost >= 1 && cell.cost <= 6, "nothing beyond the allowance is offered");
    assert.ok(!cells.has(`${cell.x},${cell.y}`), "and nowhere anybody is standing");
  }

  // A walk the menu offered is taken, and the view says where they ended up.
  const step = move.cells![0]!;
  const actorId = projected.actorId!;
  assert.ok(
    commandRulesetCombatDirector(fiveE, state, {
      type: "ruleset",
      optionId: RULESET_MOVE_OPTION,
      targetIds: [],
      to: { x: step.x, y: step.y },
    }).ok,
  );
  const walked = view(fiveE, state);
  const mover = walked.combatants.find((combatant) => combatant.id === actorId)!;
  assert.equal(mover.x, step.x);
  assert.equal(mover.y, step.y);
  assert.equal(mover.movementLeft, 6 - step.cost);

  // A cell the menu did not offer is refused with its own code, and changes nothing.
  const before = JSON.stringify(state.rulesetFight);
  const refused = commandRulesetCombatDirector(fiveE, state, {
    type: "ruleset",
    optionId: RULESET_MOVE_OPTION,
    targetIds: [],
    to: { x: 63, y: 63 },
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.ok ? "" : refused.code, "ruleset_combat_unreachable");
  assert.equal(JSON.stringify(state.rulesetFight), before, "a refusal changes nothing at all");

  // And so is a target further away than the weapon reaches.
  const actor = rulesetCombatant(state.rulesetFight!.encounter, actorId)!;
  const foe = state.rulesetFight!.encounter.combatants.find((combatant) => combatant.side !== actor.side)!;
  const away = Math.max(Math.abs(actor.x! - foe.x!), Math.abs(actor.y! - foe.y!));
  if (away > 1) {
    const swing = view(fiveE, state).options!.find((option) => option.kind === "attack");
    if (swing) {
      const outOfReach = commandRulesetCombatDirector(fiveE, state, {
        type: "ruleset",
        optionId: swing.id,
        targetIds: [foe.id],
      });
      assert.equal(outOfReach.ok, false);
      assert.equal(outOfReach.ok ? "" : outOfReach.code, "ruleset_combat_out-of-reach");
    }
  }

  // The same fight without the board is the one it always was.
  const flat = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "lurker", name: "Thorn Lurker" }],
  });
  const flatView = view(fiveE, flat);
  assert.equal(flatView.grid, undefined);
  for (const combatant of flatView.combatants) {
    assert.equal(combatant.x, undefined);
    assert.equal(combatant.movementLeft, undefined);
  }
  assert.equal(
    flatView.options!.some((option) => option.kind === "move"),
    false,
  );
  // A ruleset that never says what a cell is worth ignores the request for a board.
  const silent = parsedOrThrow(
    variant(fiveEText, (doc) => {
      for (const key of ["distance", "ranged", "cover", "opportunity"]) delete doc.combat[key];
      for (const source of doc.combat.attacks ?? []) {
        delete source.reach;
        delete source.range;
      }
      // A push is measured in cells too, so the contest that only pushes goes with them.
      doc.combat.contests = doc.combat.contests.filter((contest: { onWin: { push?: number } }) => !contest.onWin.push);
    }),
    "a 5e draft that says nothing about cells",
  );
  const asked = started({
    definition: silent,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "lurker", name: "Thorn Lurker" }],
    positioned: true,
  });
  assert.equal(view(silent, asked).grid, undefined, "asking for a board does not conjure a cell size");
}

// ── The picker closes the distance, strikes, and always ends its turn ──
{
  /** Everybody played by the Engine, so `continue` resolves a whole turn at a time. */
  const handOver = (definition: RulesetDefinition, state: CombatDirectorState, party: Array<{ id: string }>) => {
    for (const member of party) {
      commandRulesetCombatDirector(definition, state, { type: "control", unitId: member.id, controller: "ai" });
    }
  };
  const runToTheEnd = (
    definition: RulesetDefinition,
    state: CombatDirectorState,
    party: Array<{ id: string }>,
    what: string,
  ) => {
    handOver(definition, state, party);
    let turns = 0;
    const seen: number[] = [];
    while (!state.outcome && turns < 400) {
      const round = state.rulesetFight!.encounter.round;
      const before = state.rulesetFight!.eventSeq;
      commandRulesetCombatDirector(definition, state, { type: "continue" });
      // One walk, one strike from anybody: the strikes a walk draws are logged before its `move`
      // event, so nobody may appear twice between two of those.
      const strikers = new Set<string>();
      for (const { seq, event } of state.rulesetFight!.events) {
        if (seq <= before) continue;
        if (event.type === "move") strikers.clear();
        if (event.type !== "opportunity") continue;
        assert.ok(!strikers.has(event.actorId), `${what}: ${event.actorId} struck twice at one passer-by`);
        strikers.add(event.actorId);
      }
      seen.push(round);
      turns++;
    }
    assert.ok(state.outcome, `${what} was supposed to finish, and stood on round ${seen.at(-1)} after ${turns} turns`);
    assert.ok(
      state.rulesetFight!.encounter.round <= 40,
      `${what} finished, but took ${state.rulesetFight!.encounter.round} rounds`,
    );
    return state;
  };

  // ── The picker walks where its own menu lets it, and as far as it needs to ──
  {
    /** An open field with the two of them eleven cells apart (or five), whatever board was drawn. */
    const field = (far: boolean) => {
      const state = started({
        definition: fiveE,
        cards: fiveECards,
        partyCatalogs: spellCatalogs,
        party: [fiveEParty[0]!],
        enemies: [{ id: "hound", name: "Cinder Hound" }],
        seed: 19,
        positioned: true,
      });
      const encounter = state.rulesetFight!.encounter;
      const grid = encounter.board!.grid;
      grid.tiles = grid.tiles.map((row) => row.map(() => "plains" as (typeof row)[number]));
      // A bare board is level ground too: clear the generated foothills.
      delete grid.elevation;
      const brenna = rulesetCombatant(encounter, "brenna")!;
      const hound = rulesetCombatant(encounter, "hound")!;
      Object.assign(brenna, { x: 0, y: 0 });
      Object.assign(hound, { x: far ? 11 : 5, y: 0 });
      return { state, encounter: () => state.rulesetFight!.encounter };
    };
    // The screen is sent the board's heights with its tiles, and none on level ground.
    {
      const { state } = field(false);
      assert.equal(directedRulesetView(fiveE, state)!.grid!.elevation, undefined, "level ground");
      const grid = state.rulesetFight!.encounter.board!.grid;
      grid.elevation = grid.tiles.map((row, y) => row.map((_, x) => (x === 2 && y === 0 ? 1 : 0)));
      assert.deepEqual(directedRulesetView(fiveE, state)!.grid!.elevation, grid.elevation, "heights go to the screen");
    }
    /** Plays up to and including the hound's next turn, and hands back what that turn logged. */
    const houndsTurn = (state: CombatDirectorState) => {
      for (let guard = 0; guard < 4; guard++) {
        const now = state.rulesetFight!.encounter;
        const actor = now.order[now.turn]!;
        const seen = state.rulesetFight!.eventSeq;
        if (actor === "brenna") {
          assert.ok(
            commandRulesetCombatDirector(fiveE, state, { type: "ruleset", optionId: "end-turn", targetIds: [] }).ok,
          );
          continue;
        }
        assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "continue" }).ok);
        return state.rulesetFight!.events.filter((entry) => entry.seq > seen).map((entry) => entry.event);
      }
      throw new Error("the hound never came up");
    };

    // Eleven cells away on open ground, with eight cells of movement: the only cells it can hurt the
    // fighter from are the farthest it can walk to, nowhere near the cheapest, and it still finds them.
    const far = field(true);
    const closing = houndsTurn(far.state);
    assert.ok(
      closing.some((event) => event.type === "move" && event.actorId === "hound"),
      "the hound crossed the field",
    );
    // With its bite or with its breath, whichever the picker liked better from where it could get
    // to: either way the fighter was hurt or made to save on THIS turn.
    const hurt = (events: typeof closing) =>
      events.some(
        (event) =>
          (event.type === "attack" && event.actorId === "hound") ||
          (event.type === "save" && event.sourceId === "hound") ||
          (event.type === "damage" && event.sourceId === "hound"),
      );
    assert.ok(hurt(closing), "and used what it has on the same turn, instead of stopping three cells out");
    assert.ok(!closing.some((event) => event.type === "refused"), "nothing it chose was refused");

    // Knocked down five cells from the fighter: its menu offers standing up and no walk. It stands
    // (half its movement), walks with the rest and breathes, rather than choosing a walk the rules
    // refuse and losing the turn to the refusal, or lying where it fell for the rest of the fight.
    const down = field(false);
    rulesetCombatant(down.encounter(), "hound")!.tracked.push({ condition: "prone", rounds: null });
    const rising = houndsTurn(down.state);
    assert.ok(!rising.some((event) => event.type === "refused"), "a prone hound is never refused a walk");
    assert.ok(
      !rulesetCombatant(down.encounter(), "hound")!.tracked.some((entry) => entry.condition === "prone"),
      "it got up",
    );
    assert.ok(hurt(rising), "and still fought on the same turn");
  }

  // ── With nobody it can reach this turn, it sprints closer rather than spending its action idly ──
  for (const seed of [2, 5, 8, 13, 21, 34]) {
    const state = started({
      definition: fiveE,
      cards: fiveECards,
      partyCatalogs: spellCatalogs,
      party: [fiveEParty[0]!],
      enemies: [{ id: "lurker", name: "Thorn Lurker" }],
      seed,
      positioned: true,
    });
    const encounter = state.rulesetFight!.encounter;
    const grid = encounter.board!.grid;
    grid.tiles = grid.tiles.map((row) => row.map(() => "plains" as (typeof row)[number]));
    // A bare board is level ground too: clear the generated foothills.
    delete grid.elevation;
    Object.assign(rulesetCombatant(encounter, "brenna")!, { x: 0, y: 0 });
    Object.assign(rulesetCombatant(encounter, "lurker")!, { x: grid.width - 1, y: 0 });
    const allowance = rulesetCombatant(encounter, "lurker")!.movement!;
    assert.ok(grid.width - 1 > allowance * 2 + 1, "the field is wider than a sprint, so nothing is in reach this turn");
    for (let guard = 0; guard < 4; guard++) {
      const now = state.rulesetFight!.encounter;
      if (now.order[now.turn] === "lurker") break;
      assert.ok(
        commandRulesetCombatDirector(fiveE, state, { type: "ruleset", optionId: "end-turn", targetIds: [] }).ok,
      );
    }
    const seen = state.rulesetFight!.eventSeq;
    assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "continue" }).ok);
    const turn = state.rulesetFight!.events.filter((entry) => entry.seq > seen).map((entry) => entry.event);
    const standards = turn.flatMap((event) =>
      event.type === "standard" && event.actorId === "lurker" ? [event.action] : [],
    );
    assert.deepEqual(
      standards,
      ["dash"],
      `seed ${seed}: the only standard action of a creature out of reach is the sprint`,
    );
    const walked = turn.reduce(
      (sum, event) => sum + (event.type === "move" && event.actorId === "lurker" ? event.cost : 0),
      0,
    );
    assert.equal(walked, allowance * 2, `seed ${seed}: and it walked its allowance twice over`);
  }

  // Seeded fights to the end, on both rulesets, on a board and off it.
  for (const seed of [3, 11, 29, 47, 101]) {
    runToTheEnd(
      fiveE,
      started({
        definition: fiveE,
        cards: fiveECards,
        partyCatalogs: spellCatalogs,
        party: fiveEParty,
        enemies: [
          { id: "lurker", name: "Thorn Lurker" },
          { id: "hound", name: "Cinder Hound" },
        ],
        seed,
        positioned: true,
      }),
      fiveEParty,
      `a positioned 5e fight on seed ${seed}`,
    );
  }
  for (const seed of [5, 13, 31]) {
    runToTheEnd(
      ember,
      started({
        definition: ember,
        cards: emberCards,
        partyCatalogs: emberCatalogs,
        party: emberParty,
        enemies: [
          { id: "moth", name: "Cinder Moth" },
          { id: "jackal", name: "Rust Jackal" },
        ],
        seed,
        positioned: true,
      }),
      emberParty,
      `a positioned Ember Roads fight on seed ${seed}`,
    );
  }

  // A ridge between them (#6678): two cells apart in a straight line, with every cell that is closer
  // in a straight line solid, and a way round to the south. Walked by the straight line, both stood
  // and looked at each other for the rest of the fight; walked by the route, it ends.
  {
    // Only an axe, as in the browser case that found it: nothing thrown, so walking is the only way
    // to close the gap.
    const axeOnly = build({
      abilities: { brawn: 3, wits: 0, heart: 0 },
      fields: { toughness: 6 },
      lists: { gear: [{ name: "Road axe", swing: "brawn", damage: "1d6", harm: "cut" }] },
    });
    const state = started({
      definition: ember,
      cards: [card("Juno", axeOnly)],
      partyCatalogs: {},
      party: [emberParty[0]!],
      enemies: [{ id: "moth", name: "Cinder Moth" }],
      seed: 1,
      positioned: true,
    });
    const encounter = state.rulesetFight!.encounter;
    const grid = encounter.board!.grid;
    const drawn = [
      "...m........",
      "...m........",
      "...mww......",
      ".....w......",
      "...www......",
      "............",
      "............",
      "............",
    ];
    const terrain = { ".": "plains", m: "mountain", w: "water" } as const;
    grid.width = 12;
    grid.height = 8;
    grid.tiles = drawn.map((row) => [...row].map((cell) => terrain[cell as keyof typeof terrain]));
    Object.assign(rulesetCombatant(encounter, "juno")!, { x: 2, y: 2 });
    Object.assign(rulesetCombatant(encounter, "moth")!, { x: 4, y: 0 });
    for (const [id, foe] of [
      ["juno", { x: 4, y: 0 }],
      ["moth", { x: 2, y: 2 }],
    ] as const) {
      const actor = rulesetCombatant(encounter, id)!;
      actor.movementLeft = actor.movement;
      assert.ok(
        !rulesetReachableCells(ember, encounter, id).some(
          (cell) => Math.max(Math.abs(cell.x - foe.x), Math.abs(cell.y - foe.y)) < 2,
        ),
        `${id} can reach no cell that is closer in a straight line, which is the board this case is about`,
      );
    }
    runToTheEnd(ember, state, [emberParty[0]!], "a fight across a ridge");
  }

  // Nobody ends a turn with movement left and an attack they could have reached: the picker walks
  // to the trouble rather than standing in the open.
  const state = started({
    definition: fiveE,
    cards: fiveECards,
    partyCatalogs: spellCatalogs,
    party: fiveEParty,
    enemies: [{ id: "lurker", name: "Thorn Lurker" }],
    seed: 19,
    positioned: true,
  });
  handOver(fiveE, state, fiveEParty);
  for (let turn = 0; turn < 12 && !state.outcome; turn++) {
    const before = state.rulesetFight!.encounter;
    const actorId = currentRulesetActor(before)?.id;
    commandRulesetCombatDirector(fiveE, state, { type: "continue" });
    if (!actorId) continue;
    const after = rulesetCombatant(state.rulesetFight!.encounter, actorId);
    if (!after || !rulesetCombatStanding(after)) continue;
    // Their turn is over: whatever they could still have reached, they did not stand and watch.
    const idle = (after.movementLeft ?? 0) > 0 && (after.budgets.action ?? 0) > 0;
    if (!idle) continue;
    const reachable = rulesetReachableCells(fiveE, state.rulesetFight!.encounter, actorId);
    const foes = state.rulesetFight!.encounter.combatants.filter(
      (combatant) => combatant.side !== after.side && rulesetCombatStanding(combatant),
    );
    const couldHaveStruck = reachable.some((cell) =>
      foes.some((foe) => Math.max(Math.abs(cell.x - foe.x!), Math.abs(cell.y - foe.y!)) <= 1),
    );
    assert.equal(
      couldHaveStruck,
      false,
      `${actorId} ended its turn with movement and an action left while somebody was within a step of a strike`,
    );
  }
}

// ── Where walking costs an action, an opponent pays for its walk out of the same three ──
{
  // Speed 25 on a 5-ft grid, three actions a turn, each walk of up to 25 ft one of them, a 1-action strike.
  const priced = parsedOrThrow(
    variant(fiveEText, (doc) => {
      doc.combat.economy.budgets = [
        { id: "action", label: "Action", per: "turn", count: 3 },
        { id: "bonus", label: "Bonus action", per: "turn", count: 1 },
        { id: "reaction", label: "Reaction", per: "round", count: 1 },
      ];
      doc.combat.economy.movementCosts = { budget: "action" };
      // Nothing but walking and the claw to choose between: no shoves or trips.
      delete doc.combat.contests;
    }),
    "a ruleset that prices walking in actions",
  );
  const claw = { id: "claw", name: "Claw", budget: "action", toHit: 6, reach: 5, damage: { count: 1, sides: 6 } };
  const block = (speed: number, actions: unknown[] = [claw], more: Record<string, unknown> = {}) =>
    ({ health: 500, defense: 12, initiativeModifier: 0, speed, actions, ...more }) as unknown as RulesetStatBlock;
  type Brute = { speed?: number; actions?: unknown[]; more?: Record<string, unknown>; rules?: RulesetDefinition };
  /** The brute about to take its turn with the hero `cells` squares east of it. */
  const facing = (cells: number, brute: Brute = {}) => {
    const encounter = createRulesetEncounter({
      definition: brute.rules ?? priced,
      seed: 1,
      roller: () => 10,
      combatants: [
        { id: "brute", name: "Brute", side: "enemy", block: block(brute.speed ?? 25, brute.actions, brute.more) },
        { id: "hero", name: "Hero", side: "party", block: block(25) },
      ],
      board: {
        grid: { width: 30, height: 5, tiles: Array.from({ length: 5 }, () => Array(30).fill("plains")) },
        placements: { brute: { x: 1, y: 2 }, hero: { x: 1 + cells, y: 2 } },
      } as never,
    });
    encounter.order = ["brute", "hero"];
    encounter.turn = 0;
    const state = createCombatDirector({
      id: "fight",
      anchor: "anchor",
      style: "ruleset",
      party: [engineUnit("hero", "Hero", "player")],
      enemies: [engineUnit("brute", "Brute", "enemy")],
      gm: false,
      difficulty: "normal",
      seed: 3,
    });
    state.rulesetFight = {
      encounter,
      events: [],
      eventSeq: 0,
      controllers: { hero: "manual" },
      bosses: [],
      adjustments: [],
    };
    syncRulesetCombatants(brute.rules ?? priced, state);
    state.stage = rulesetDirectorStage(state);
    return state;
  };
  /** The brute's one turn with the hero `cells` squares east of it, and what it logged. */
  const brutesTurn = (cells: number, made: Brute = {}) => {
    const state = facing(cells, made);
    assert.ok(commandRulesetCombatDirector(made.rules ?? priced, state, { type: "continue" }).ok);
    const after = state.rulesetFight!.encounter;
    const events = state.rulesetFight!.events.map((entry) => entry.event);
    const brute = rulesetCombatant(after, "brute")!;
    return {
      ended: after.order[after.turn] === "hero",
      gap: Math.abs(brute.x! - rulesetCombatant(after, "hero")!.x!),
      walks: events.filter((event) => event.type === "move" && event.actorId === "brute").length,
      bought: events.reduce(
        (sum, event) => sum + (event.type === "move" && event.actorId === "brute" ? (event.bought ?? 0) : 0),
        0,
      ),
      strikes: events.filter((event) => event.type === "attack" && event.actorId === "brute").length,
      standards: events.flatMap((event) =>
        event.type === "standard" && event.actorId === "brute" ? [event.action] : [],
      ),
      refused: events.filter((event) => event.type === "refused"),
    };
  };

  // 30 ft to walk to the hero's side: two walks' worth of actions, and the one left is a strike.
  const near = brutesTurn(7);
  assert.deepEqual(near.refused, [], "nothing it chose was refused");
  assert.ok(near.ended, "its turn ended");
  assert.equal(near.gap, 1, "it ended beside the hero");
  assert.equal(near.bought, 2, "two actions went on walking");
  assert.equal(near.strikes, 1, "and the third on a strike");

  // 55 ft to walk: all three actions, with nothing left to strike with, so no walk is weighed as a blow.
  {
    const state = facing(12);
    const ranked = rankRulesetChoices(priced, state, state.rulesetFight!.encounter, "brute", 200);
    assert.ok(ranked.length > 0, "it has choices");
    const walkedBlows = ranked.filter(
      ({ candidate }) => candidate.action.to && candidate.action.choice.optionId === "claw",
    );
    assert.ok(
      walkedBlows.every(({ candidate }) => Math.abs(candidate.action.to!.x - 13) > 1),
      "no claw is weighed from a cell it could only pay for with all three actions",
    );
  }

  // 80 ft off, nothing is in reach this turn: it still closes rather than standing there.
  const far = brutesTurn(17);
  assert.deepEqual(far.refused, [], "nothing it chose was refused");
  assert.ok(far.ended, "its turn ended");
  assert.ok(far.gap < 17, `it came closer: ${far.gap} squares off`);
  assert.ok(far.bought >= 1, "and paid for it");
  assert.equal(far.strikes, 0);
  // The ruleset keeps its sprint, but one out of the same three actions buys nothing a walk does not.
  assert.deepEqual(far.standards, [], "no sprint out of the walking budget");
  // Walking bought out of a budget of its own: the ordinary sprint is paid from the turn's action,
  // which no walk spends, so it still sprints.
  {
    const ownBudget = parsedOrThrow(
      variant(fiveEText, (doc) => {
        doc.combat.economy.budgets = [
          { id: "action", label: "Action", per: "turn", count: 1 },
          { id: "move", label: "Move", per: "turn", count: 2 },
          { id: "bonus", label: "Bonus action", per: "turn", count: 1 },
          { id: "reaction", label: "Reaction", per: "round", count: 1 },
        ];
        doc.combat.economy.movementCosts = { budget: "move" };
        delete doc.combat.contests;
      }),
      "a ruleset that prices walking in a budget of its own",
    );
    const sprinter = brutesTurn(17, { rules: ownBudget });
    assert.deepEqual(sprinter.refused, [], "nothing it chose was refused");
    assert.deepEqual(sprinter.standards, ["dash"], "it sprints with the action no walk spends");
  }

  // Closing in with nothing in reach, the walk that buys fewest actions comes first: one action's
  // worth, not the farthest cell three would buy.
  {
    const state = facing(17);
    const closing = rulesetClosingMove(priced, state.rulesetFight!.encounter, "brute");
    assert.ok(closing?.walked !== undefined && closing.walked <= 5, `one walk's worth: ${closing?.walked}`);
  }

  // A skirmisher that has struck beside the hero, with a single action left, does not Disengage: getting
  // away would leave it no action to walk off with. (Getting away is the only standard action here.)
  {
    const getaway = parsedOrThrow(
      variant(fiveEText, (doc) => {
        doc.combat.economy.budgets = [
          { id: "action", label: "Action", per: "turn", count: 3 },
          { id: "bonus", label: "Bonus action", per: "turn", count: 1 },
          { id: "reaction", label: "Reaction", per: "round", count: 1 },
        ];
        doc.combat.economy.movementCosts = { budget: "action" };
        delete doc.combat.contests;
        doc.combat.standard = ["disengage"];
        // And what else of the example names the others.
        delete doc.combat.standardEffects;
        doc.catalogs = doc.catalogs.map((catalog: { entries?: Array<{ mechanics?: { standard?: unknown } }> }) => ({
          ...catalog,
          entries: catalog.entries?.filter((entry) => !entry.mechanics?.standard),
        }));
      }),
      "a ruleset that prices walking, with nothing to do but get away",
    );
    const heavy = { ...claw, id: "heavy", name: "Heavy", price: 2 };
    const brute = { actions: [heavy], more: { behavior: { temperament: "cautious", role: "skirmisher" } } };
    const wary = brutesTurn(1, { ...brute, rules: getaway });
    assert.deepEqual(wary.refused, [], "nothing it chose was refused");
    assert.equal(wary.strikes, 1, "one two-action blow");
    assert.deepEqual(wary.standards, [], "no Disengage with no action left to walk off with");
    assert.ok(wary.ended);
  }

  // A teleport it pays for is not spent where a walk it can still buy gets it there.
  {
    const misty = {
      id: "misty",
      name: "Misty Step",
      budget: "bonus",
      teleport: { distance: 40 },
      uses: { per: "encounter", count: 1 },
    };
    const state = facing(4, { actions: [claw, misty] });
    const ranked = rankRulesetChoices(priced, state, state.rulesetFight!.encounter, "brute", 400);
    assert.ok(
      !ranked.some(({ candidate }) => candidate.action.option.id === "misty"),
      "it walks the 20 ft rather than blinking",
    );
  }

  // A gift of an action is worth nothing where the walk to the blow and the blow cannot both be paid:
  // one action left, one given, a walk of one and a two-action blow make three.
  {
    const heavy = { ...claw, id: "heavy", name: "Heavy", price: 2 };
    const surge = {
      id: "surge",
      name: "Surge",
      kind: "ability",
      budget: "action",
      free: true,
      uses: { per: "encounter", count: 1 },
      targets: { side: "self", count: 0 },
      gives: [{ budget: "action", count: 1 }],
    };
    const state = facing(4, { actions: [heavy] });
    const brute = rulesetCombatant(state.rulesetFight!.encounter, "brute")!;
    brute.actions.push(surge as never);
    brute.uses.surge = 1;
    brute.budgets.action = 1;
    const ranked = rankRulesetChoices(priced, state, state.rulesetFight!.encounter, "brute", 400);
    assert.ok(
      !ranked.some(({ candidate }) => candidate.action.option.id === "surge"),
      "the gift buys no blow it can reach",
    );
  }

  // Already beside the hero: three strikes, and no walk.
  const beside = brutesTurn(1);
  assert.deepEqual(beside.refused, [], "nothing it chose was refused");
  assert.equal(beside.walks, 0, "it never walked");
  assert.equal(beside.strikes, 3, "three strikes");
  assert.ok(beside.ended);

  // Speed 0: no walk to buy, and the turn still ends rather than trying to walk forever.
  const rooted = brutesTurn(7, { speed: 0 });
  assert.deepEqual(rooted.refused, [], "nothing it chose was refused");
  assert.equal(rooted.walks, 0, "it never walked");
  assert.equal(rooted.gap, 7);
  assert.ok(rooted.ended, "its turn ended");
}

console.log(
  "Ruleset combat director: sheets, bestiaries, clamps, tiers, refusals, one turn per continue, the picker, the board, summaries and a JSON round trip passed.",
);

// ── The picker weighs a contest like anything else, and the rules never refuse the one it picks ──
{
  let taken = 0;
  let won = 0;
  let actions = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const state = started({
      definition: ember,
      cards: emberCards,
      partyCatalogs: emberCatalogs,
      party: emberParty,
      enemies: [
        { id: "moth", name: "Cinder Moth" },
        { id: "jackal", name: "Rust Jackal" },
      ],
      seed,
      positioned: true,
    });
    for (const member of emberParty) {
      commandRulesetCombatDirector(ember, state, { type: "control", unitId: member.id, controller: "ai" });
    }
    for (let turn = 0; turn < 60 && !state.outcome; turn++) {
      assert.ok(commandRulesetCombatDirector(ember, state, { type: "continue" }).ok);
    }
    const events = state.rulesetFight!.events.map((entry) => entry.event);
    assert.ok(!events.some((event) => event.type === "refused"), `seed ${seed}: the rules refused a pick`);
    for (const event of events) {
      if (event.type === "attack" || event.type === "contest") actions++;
      if (event.type !== "contest") continue;
      taken++;
      if (event.winner === "actor") won++;
    }
  }
  // A contest is a setup, and kept modest: taken now and then across sixty fights, never the whole plan
  // (about one action in fifteen when this was written, held under one in four).
  assert.ok(taken > 0, "nobody the Engine plays ever tried a contest");
  assert.ok(won > 0, "and none of them ever came off");
  assert.ok(taken * 4 < actions, `contests became the plan rather than a part of it: ${taken} of ${actions} actions`);
}

// ── A party member the Engine plays answers its own windows, and may let one go ──
{
  // Sear waits for its holder to be hurt and is pointed back at whoever did it. It lives in this
  // fight alone: a party member the PLAYER plays who holds it is asked, and the fight waits, which
  // is right, and would hold up every other case in this file that is not about reactions.
  const sear = {
    id: "sear",
    label: "Sear",
    rows: [{ list: "spells", values: { name: "Sear", level: 1, prepared: true } }],
    mechanics: {
      kind: "attack",
      reaction: { on: "harmed" },
      budget: "reaction",
      amount: { dice: "2d10" },
      damageType: "fire",
      save: { save: "dex_save", onSuccess: "half" },
      cost: [{ pool: "slots_1", amount: 1 }],
    },
  } as unknown as RulesetCatalogEntry;
  const searRows = rowsFromCatalogEntry("spells", sear).map((row) => row.row);
  const base = wizardBuild();
  const reactive = { ...base, lists: { ...base.lists, spells: [...(base.lists?.spells ?? []), ...searRows] } };
  const moments = { opened: 0, taken: 0, letGo: 0 };
  for (let seed = 1; seed <= 40; seed++) {
    const state = started({
      definition: fiveE,
      cards: [card("Corwin", reactive)],
      partyCatalogs: { spells: [...spellEntries, sear] },
      party: [{ id: "corwin", name: "Corwin" }],
      enemies: [
        { id: "a", name: "Thorn Lurker" },
        { id: "b", name: "Thorn Lurker" },
      ],
      seed,
    });
    commandRulesetCombatDirector(fiveE, state, { type: "control", unitId: "corwin", controller: "ai" });
    for (let turn = 0; turn < 10 && !state.outcome; turn++) {
      const before = state.rulesetFight!.events.length;
      assert.ok(commandRulesetCombatDirector(fiveE, state, { type: "continue" }).ok);
      assert.equal(
        state.rulesetFight!.encounter.window,
        undefined,
        `seed ${seed}: nobody the Engine plays leaves a window open`,
      );
      const events = state.rulesetFight!.events.slice(before).map((entry) => entry.event);
      assert.ok(!events.some((event) => event.type === "refused"), `seed ${seed}: an answer the rules refused`);
      for (const event of events) {
        if (event.type === "window" && event.moment === "harmed") moments.opened++;
        if (event.type === "pass") moments.letGo++;
        if (event.type === "budget" && event.budget === "reaction" && event.actorId === "corwin") moments.taken++;
      }
    }
  }
  // Whom an option that asks for nobody really lands on, which is what it is weighed against: the
  // one who hurt its holder, for a reaction pointed back at them, and the one walking away, for a
  // strike at a passer-by. Held open by hand here, so the answer is read rather than guessed at.
  {
    const state = started({
      definition: fiveE,
      cards: [card("Corwin", reactive)],
      partyCatalogs: { spells: [...spellEntries, sear] },
      party: [{ id: "corwin", name: "Corwin" }],
      enemies: [{ id: "a", name: "Thorn Lurker" }],
      seed: 1,
    });
    const held = structuredClone(state.rulesetFight!.encounter);
    held.window = {
      id: "w1",
      kind: "reaction",
      trigger: { kind: "harmed", sourceId: "a", label: "Bite" },
      waiting: ["corwin"],
    };
    const corwin = rulesetCombatant(held, "corwin")!;
    const answer = rulesetWindowOptions(fiveE, held, "corwin").find((option) => option.label === "Sear");
    assert.ok(answer, "Sear is offered at the moment it waits for");
    assert.deepEqual(answer.targets, { side: "self", count: 0 }, "and asks nobody whom to point at");
    assert.equal(rulesetWindowTargetOf(held, corwin, answer), "a", "because it lands on whoever hurt its holder");
    held.window = {
      ...held.window,
      trigger: { kind: "leaves-reach", moverId: "a", from: { x: 0, y: 0 }, to: { x: 1, y: 0 } },
    };
    assert.equal(rulesetWindowTargetOf(held, corwin, answer), "a", "a strike at a passer-by lands on the passer-by");
    held.window = { ...held.window, trigger: { kind: "between-turns", nextActorId: "a" } };
    assert.equal(rulesetWindowTargetOf(held, corwin, answer), undefined, "and a pause between turns points at nobody");
  }

  // Shield, on the moment after a hit: the Engine takes it only when it turns the hit into a miss,
  // and never spends it on a blow it could not stop.
  {
    const shielding = parsedOrThrow(
      variant(fiveEText, (doc) => {
        doc.sheet.live.conditions.push({ id: "shielded", label: "Shielded" });
        doc.combat.conditions.push({ condition: "shielded", modifiers: [{ to: "defense", flat: 5 }] });
      }),
      "the 5e example with Shield's condition",
    );
    const shield = {
      id: "shield",
      label: "Shield",
      summary: "A sudden ward against the incoming blow.",
      rows: [{ list: "spells", values: { name: "Shield", level: 1, prepared: true } }],
      mechanics: {
        kind: "buff",
        targets: "self",
        budget: "reaction",
        reaction: { on: "hit" },
        applies: [{ condition: "shielded", duration: { rounds: 1, at: "turn-start" } }],
      },
    } as unknown as RulesetCatalogEntry;
    const shieldRows = rowsFromCatalogEntry("spells", shield).map((row) => row.row);
    const guarded = { ...base, lists: { ...base.lists, spells: [...(base.lists?.spells ?? []), ...shieldRows] } };
    const hits = { opened: 0, deflected: 0, letGo: 0, shownRaised: 0 };
    for (let seed = 1; seed <= 40; seed++) {
      const state = started({
        definition: shielding,
        cards: [card("Corwin", guarded)],
        partyCatalogs: { spells: [...spellEntries, shield] },
        party: [{ id: "corwin", name: "Corwin" }],
        enemies: [
          { id: "a", name: "Thorn Lurker" },
          { id: "b", name: "Thorn Lurker" },
        ],
        seed,
      });
      commandRulesetCombatDirector(shielding, state, { type: "control", unitId: "corwin", controller: "ai" });
      for (let turn = 0; turn < 10 && !state.outcome; turn++) {
        const before = state.rulesetFight!.events.length;
        assert.ok(commandRulesetCombatDirector(shielding, state, { type: "continue" }).ok);
        assert.equal(state.rulesetFight!.encounter.window, undefined, `seed ${seed}: a held hit left open`);
        // The screen shows the defense an attack is rolled against now: Shield's +5 while it holds.
        {
          const encounter = state.rulesetFight!.encounter;
          const corwin = encounter.combatants.find((one) => one.id === "corwin")!;
          const up = rulesetActiveConditions(shielding, shielding.combat!, corwin, encounter).some(
            (source) => source.condition === "shielded",
          );
          const shown = view(shielding, state).combatants.find((one) => one.id === "corwin")!.defense;
          assert.equal(shown, corwin.defense + (up ? 5 : 0), `seed ${seed}: the defense the screen shows`);
          if (up) hits.shownRaised++;
        }
        const events = state.rulesetFight!.events.slice(before).map((entry) => entry.event);
        assert.ok(!events.some((event) => event.type === "refused"), `seed ${seed}: an answer the rules refused`);
        for (const [index, event] of events.entries()) {
          if (event.type !== "window" || event.moment !== "hit") continue;
          hits.opened++;
          const shielded = events
            .slice(index + 1)
            .some((later) => later.type === "condition" && later.condition === "shielded" && later.active);
          if (!shielded) {
            hits.letGo++;
            continue;
          }
          hits.deflected++;
          const recheck = events.slice(index + 1).find((later) => later.type === "recheck");
          assert.equal(
            recheck?.type === "recheck" && recheck.outcome,
            "miss",
            `seed ${seed}: a Shield spent for nothing`,
          );
        }
      }
    }
    assert.ok(hits.opened > 0, "hits on a Shield holder the Engine plays were held");
    assert.ok(hits.deflected > 0, "the Engine raised it when it turned the hit aside");
    assert.ok(hits.letGo > 0, "and let a blow it could not stop land");
    assert.ok(hits.shownRaised > 0, "and the screen showed the raised defense while Shield held");

    // A boss's blow that a player's Shield may answer is heldAsked of the player, never hidden under the
    // boss's next decision (Mara's Hellish Rebuke never drew, and the
    // fight stood on Grak's turn).
    let heldAsked = 0;
    for (let seed = 1; seed <= 30 && heldAsked === 0; seed++) {
      const state = started({
        definition: shielding,
        cards: [card("Corwin", guarded)],
        partyCatalogs: { spells: [...spellEntries, shield] },
        party: [{ id: "corwin", name: "Corwin" }],
        enemies: [{ id: "a", name: "Thorn Lurker", boss: true }],
        gm: true,
        seed,
      });
      for (let step = 0; step < 12 && !state.outcome && heldAsked === 0; step++) {
        const encounter = state.rulesetFight!.encounter;
        if (encounter.window) {
          // Corwin's to answer: shown to the player, with nothing of the boss's opened over it.
          assert.equal(state.window, undefined, `seed ${seed}: a boss decision opened over Corwin's window`);
          assert.ok(view(shielding, state).options?.length, `seed ${seed}: Corwin is shown the question`);
          // And a boss decision found open over it (however it got there) is put away, so he is.
          state.window = {
            id: `${state.id}:stray`,
            kind: "ordinary",
            actorId: "a",
            controller: "gm",
            options: [{ id: "0", kind: "end-turn", actorId: "a", mpCost: 0, legendaryCost: 0, optionId: "end-turn" }],
          } as NonNullable<typeof state.window>;
          assert.ok(commandRulesetCombatDirector(shielding, state, { type: "continue" }).ok);
          assert.equal(state.window, undefined, `seed ${seed}: the stray decision is put away`);
          assert.ok(state.rulesetFight!.encounter.window, `seed ${seed}: and Corwin's window still waits on him`);
          assert.ok(view(shielding, state).options?.length, `seed ${seed}: so he is shown the question`);
          heldAsked++;
          break;
        }
        if (state.window?.actorId === "a") {
          const blow =
            state.window.options.find((option) => option.targetIds?.includes("corwin") && !option.to) ??
            state.window.options.find((option) => option.targetIds?.includes("corwin"));
          const pick = blow ?? state.window.options[0]!;
          assert.ok(commandRulesetCombatDirector(shielding, state, { type: "choose", candidateId: pick.id }).ok);
          continue;
        }
        const actor = currentRulesetActor(encounter);
        if (actor?.id === "corwin") {
          assert.ok(
            commandRulesetCombatDirector(shielding, state, {
              type: "ruleset",
              optionId: "end-turn",
              targetIds: [],
            } as Parameters<typeof commandRulesetCombatDirector>[2]).ok,
          );
          continue;
        }
        assert.ok(commandRulesetCombatDirector(shielding, state, { type: "continue" }).ok);
      }
    }
    assert.ok(heldAsked > 0, "a boss's blow held for Corwin's Shield was heldAsked of him");

    // A raise that lasts only through the hit it answers (a Parry's, gone once the attack is done) is
    // weighed by what the hit came to once looked at again, not by the defense left after it: taken
    // when it turns the hit, and a hit no raise could turn is let go without a word ("letGo" on a Longsword 24 against 16, which Parry's 19 could never turn).
    const parry = {
      ...shield,
      id: "parry-ward",
      label: "Parry Ward",
      rows: [{ list: "spells", values: { name: "Parry Ward", level: 0, prepared: true } }],
      mechanics: {
        ...shield.mechanics,
        applies: [{ condition: "shielded", duration: { rounds: 1 }, endsAfter: "attacked" }],
      },
    } as unknown as RulesetCatalogEntry;
    const parryRows = rowsFromCatalogEntry("spells", parry).map((row) => row.row);
    const parrying = { ...base, lists: { ...base.lists, spells: [...(base.lists?.spells ?? []), ...parryRows] } };
    const parries = { deflected: 0, hopeless: 0 };
    for (let seed = 1; seed <= 40; seed++) {
      const state = started({
        definition: shielding,
        cards: [card("Corwin", parrying)],
        partyCatalogs: { spells: [...spellEntries, parry] },
        party: [{ id: "corwin", name: "Corwin" }],
        enemies: [
          { id: "a", name: "Thorn Lurker" },
          { id: "b", name: "Thorn Lurker" },
        ],
        seed,
      });
      commandRulesetCombatDirector(shielding, state, { type: "control", unitId: "corwin", controller: "ai" });
      for (let turn = 0; turn < 10 && !state.outcome; turn++) {
        const before = state.rulesetFight!.events.length;
        assert.ok(commandRulesetCombatDirector(shielding, state, { type: "continue" }).ok);
        const events = state.rulesetFight!.events.slice(before).map((entry) => entry.event);
        for (const [index, event] of events.entries()) {
          if (event.type !== "window" || event.moment !== "hit" || event.total === undefined) continue;
          const next = events.slice(index + 1).findIndex((later) => later.type === "attack" || later.type === "window");
          const after = next < 0 ? events.slice(index + 1) : events.slice(index + 1, index + 1 + next);
          const raised = after.some(
            (later) => later.type === "condition" && later.condition === "shielded" && later.active,
          );
          if (raised) {
            parries.deflected++;
            const recheck = after.find((later) => later.type === "recheck");
            assert.equal(
              recheck?.type === "recheck" && recheck.outcome,
              "miss",
              `seed ${seed}: a Parry Ward spent for nothing`,
            );
          } else if (event.defense !== undefined && event.total >= event.defense + 5) {
            parries.hopeless++;
            assert.ok(
              !after.some(
                (later) =>
                  later.type === "reasoning" &&
                  later.actorId === "corwin" &&
                  later.reasons.some((one) => one.why === "letGo"),
              ),
              `seed ${seed}: a hit no Parry Ward could turn was said to be let go`,
            );
          }
        }
      }
    }
    assert.ok(parries.deflected > 0, "the Engine raised a Parry Ward when it turned the hit aside");
    assert.ok(parries.hopeless > 0, "and met a hit it could not turn");

    // Played by hand, the held hit's answer says what it does: Shield raises the defense by 5, and
    // says whether that turns the hit aside; the question says what rides on it.
    let asked = 0;
    for (let seed = 1; seed <= 40 && asked < 3; seed++) {
      const state = started({
        definition: shielding,
        cards: [card("Corwin", guarded)],
        partyCatalogs: { spells: [...spellEntries, shield] },
        party: [{ id: "corwin", name: "Corwin" }],
        enemies: [
          { id: "a", name: "Thorn Lurker" },
          { id: "b", name: "Thorn Lurker" },
        ],
        seed,
      });
      for (let turn = 0; turn < 10 && !state.outcome; turn++) {
        const held = state.rulesetFight!.encounter.window;
        if (held?.trigger.kind === "hit") {
          const shown = view(shielding, state);
          const answer = shown.options?.find((option) => option.label === "Shield");
          if (answer) {
            asked++;
            assert.equal(answer.details?.summary, shield.summary, "the reaction carries its own catalog text");
            assert.deepEqual(answer.details?.conditions, [{ label: "Shielded", duration: 1 }]);
            assert.equal(answer.raisesDefense?.to, held.trigger.defense + 5, `seed ${seed}: Shield's raised defense`);
            assert.equal(
              answer.raisesDefense?.misses === true,
              held.trigger.total < held.trigger.defense + 5,
              `seed ${seed}: whether Shield turns the hit aside`,
            );
            assert.ok((shown.window?.stakes ?? 0) > 0, `seed ${seed}: what rides on the hit`);
          }
          assert.ok(
            commandRulesetCombatDirector(shielding, state, {
              type: "ruleset",
              optionId: RULESET_PASS_OPTION,
              targetIds: [],
            }).ok,
          );
          continue;
        }
        const options = view(shielding, state).options;
        const end = options?.find((option) => option.kind === "end-turn");
        const result = end
          ? commandRulesetCombatDirector(shielding, state, { type: "ruleset", optionId: end.id, targetIds: [] })
          : commandRulesetCombatDirector(shielding, state, { type: "continue" });
        assert.ok(result.ok);
      }
    }
    assert.ok(asked > 0, "a held hit asked the player, with Shield's answer said");
  }

  assert.ok(moments.opened > 0, "being hurt opened windows for a party member the Engine plays");
  assert.ok(moments.taken > 0, "and the Engine answered them, pointed back at whoever did it");
  // Availability alone never forces a spend: letting the moment go by is a candidate like any other,
  // weighed the way ending a turn is, and over forty seeded fights the picker does choose it.
  assert.ok(moments.letGo > 0, "and at least once it let the moment go by");
  assert.equal(
    moments.taken + moments.letGo,
    moments.opened,
    "every window answered exactly once, one way or the other",
  );
}

// ── A fight thrown in pools, played out by the Engine on both sides ──
// Gravewatch's own fight, twenty seeds, everybody on the Engine's picker: every fight ends, pools are
// thrown and soaked, and nobody the Engine plays spends past the one point of Resolve a turn allows.
{
  const gravewatch = parsedOrThrow(
    variant(read("../../../docs/examples/rulesets/gravewatch.json")),
    "the pool example",
  );
  const charms = gravewatch.catalogs!.find((catalog) => catalog.id === "charms")!.entries!;
  const charmRows = ["lantern-flare", "stern-word"].flatMap((id) =>
    rowsFromCatalogEntry(
      "charms",
      charms.find((entry) => entry.id === id)!,
    ).map((row) => row.row),
  );
  const warden = (sinew: number, nerve: number) =>
    build({
      abilities: { sinew, nerve, warmth: 2 },
      skills: { dig: "rating_1", wrestle: "rating_2", ward: "rating_2" },
      lists: {
        arms: [{ name: "Spade", rating: "sinew", trade: "dig", dice: "2d10", harm: "tearing" }],
        charms: charmRows,
      },
    });
  const party = [
    { id: "ada", name: "Ada" },
    { id: "bram", name: "Bram" },
  ];
  const seen = { pools: 0, soaked: 0, rethrown: 0, overspent: 0 };
  for (let seed = 1; seed <= 20; seed++) {
    const state = started({
      definition: gravewatch,
      cards: [card("Ada", warden(3, 2)), card("Bram", warden(2, 3))],
      partyCatalogs: { charms },
      party,
      enemies: [
        { id: "rats", name: "Grave-rat swarm", creature: "night/grave-rats" },
        { id: "hollow", name: "Hollow warden", creature: "night/hollow-warden" },
      ],
      seed,
    });
    for (const member of party) {
      commandRulesetCombatDirector(gravewatch, state, { type: "control", unitId: member.id, controller: "ai" });
    }
    // What each combatant has spent of Resolve since their own turn last began.
    const spent = new Map<string, number>();
    let lastSeq = state.rulesetFight!.eventSeq;
    let guard = 0;
    while (!state.outcome && guard++ < 600) {
      commandRulesetCombatDirector(gravewatch, state, { type: "continue" });
      for (const { seq, event } of state.rulesetFight!.events.filter((entry) => entry.seq > lastSeq)) {
        lastSeq = seq;
        if (event.type === "turn") spent.set(event.actorId, 0);
        if (event.type === "initiative") seen.rethrown++;
        if (event.type === "attack" && event.pool) seen.pools++;
        if (event.type === "damage" && event.pool?.soak) seen.soaked++;
        if (event.type === "spend" && event.pool === "resolve") {
          const total = (spent.get(event.actorId) ?? 0) + event.amount;
          spent.set(event.actorId, total);
          if (total > 1) seen.overspent++;
        }
      }
    }
    assert.ok(state.outcome === "victory" || state.outcome === "defeat", `seed ${seed}: the pool fight ended`);
  }
  assert.ok(seen.pools > 0, "attacks were thrown as pools");
  assert.ok(seen.soaked > 0, "and soaked by kind");
  assert.ok(seen.rethrown > 0, "initiative was thrown again as rounds began");
  assert.equal(seen.overspent, 0, "nobody spent past the limit");

  // A blow counts as dropping whoever its dice could drop with every die a success (a ghoul under
  // orders to spare shot a 4-dice pistol at one with 4 health left).
  {
    const state = started({
      definition: gravewatch,
      cards: [card("Ada", warden(3, 2)), card("Bram", warden(2, 3))],
      partyCatalogs: { charms },
      party,
      enemies: [{ id: "hollow", name: "Hollow warden", creature: "night/hollow-warden" }],
      seed: 1,
    });
    for (const member of party)
      commandRulesetCombatDirector(gravewatch, state, { type: "control", unitId: member.id, controller: "manual" });
    for (let guard = 0; guard < 6 && currentRulesetActor(state.rulesetFight!.encounter)?.id !== "ada"; guard++)
      commandRulesetCombatDirector(gravewatch, state, { type: "continue" });
    const encounter = state.rulesetFight!.encounter;
    assert.equal(currentRulesetActor(encounter)?.id, "ada");
    const hollow = encounter.combatants.find((one) => one.id === "hollow")!;
    hollow.health = { ...hollow.health!, value: 2 };
    const spade = rankRulesetChoices(gravewatch, state, encounter, "ada", 20).find(
      (one) => one.candidate.targetId === "hollow" && one.candidate.action.option.label === "Spade",
    );
    assert.ok(spade, "the spade is weighed");
    assert.deepEqual(spade!.candidate.action.drops, ["hollow"], "two dice, two successes: it can drop one at 2");
  }
}

// ── Initiative as a number attacks move, played out by the Engine on both sides ──
// The same fight with the number taken and spent: every fight ends, both styles are used, somebody
// crashes, and the picker never asks for a style the rules refuse. Then a Game Master's boss is offered
// each style as its own choice, a player's command carries one, and fleeing leaves nobody crashed.
{
  const moveInitiative = (doc: Record<string, any>) => {
    doc.sheet.live.conditions.push({ id: "reeling", label: "Reeling" });
    doc.combat.initiative = {
      pool: { abilityMod: "nerve" },
      plus: 3,
      resource: {
        base: 3,
        styles: [
          { id: "press", label: "Press", takes: { gain: 1 } },
          {
            id: "telling",
            label: "Telling blow",
            spends: {
              onMiss: [
                [0, 1],
                [6, 2],
                [11, 3],
              ],
            },
          },
        ],
        crash: { at: 0, condition: "reeling", bonus: 5, recoverAfter: 3 },
      },
    };
  };
  const gravewatchText = read("../../../docs/examples/rulesets/gravewatch.json");
  const moving = parsedOrThrow(variant(gravewatchText, moveInitiative), "the moving-initiative Gravewatch");
  const charms = moving.catalogs!.find((catalog) => catalog.id === "charms")!.entries!;
  const warden = (sinew: number, nerve: number) =>
    build({
      abilities: { sinew, nerve, warmth: 2 },
      skills: { dig: "rating_1", wrestle: "rating_2", ward: "rating_2" },
      lists: { arms: [{ name: "Spade", rating: "sinew", trade: "dig", dice: "2d10", harm: "tearing" }] },
    });
  const party = [
    { id: "ada", name: "Ada" },
    { id: "bram", name: "Bram" },
  ];
  const enemies = [
    { id: "rats", name: "Grave-rat swarm", creature: "night/grave-rats" },
    { id: "hollow", name: "Hollow warden", creature: "night/hollow-warden" },
  ];
  const seen = { press: 0, telling: 0, taken: 0, spent: 0, crashes: 0, refused: 0 };
  for (let seed = 1; seed <= 20; seed++) {
    const state = started({
      definition: moving,
      cards: [card("Ada", warden(3, 2)), card("Bram", warden(2, 3))],
      partyCatalogs: { charms },
      party,
      enemies,
      seed,
    });
    for (const member of party) {
      commandRulesetCombatDirector(moving, state, { type: "control", unitId: member.id, controller: "ai" });
    }
    let lastSeq = state.rulesetFight!.eventSeq;
    let guard = 0;
    while (!state.outcome && guard++ < 800) {
      commandRulesetCombatDirector(moving, state, { type: "continue" });
      for (const { seq, event } of state.rulesetFight!.events.filter((entry) => entry.seq > lastSeq)) {
        lastSeq = seq;
        if (event.type === "attack" && event.style === "press") seen.press++;
        if (event.type === "attack" && event.style === "telling") seen.telling++;
        if (event.type === "shift" && event.reason === "taken") seen.taken++;
        if (event.type === "shift" && event.reason === "spent") seen.spent++;
        if (event.type === "condition" && event.condition === "reeling" && event.active) seen.crashes++;
        if (event.type === "refused") seen.refused++;
      }
    }
    assert.ok(state.outcome === "victory" || state.outcome === "defeat", `seed ${seed}: the fight ended`);
    // Nobody leaves a finished fight crashed.
    for (const combatant of state.rulesetFight!.encounter.combatants) {
      assert.equal(combatant.crashedTurns, undefined, `seed ${seed}: ${combatant.id} is not left crashed`);
    }
  }
  assert.ok(seen.press > 0 && seen.taken > 0, `blows took initiative: ${JSON.stringify(seen)}`);
  assert.ok(seen.telling > 0 && seen.spent > 0, `and spent it: ${JSON.stringify(seen)}`);
  assert.ok(seen.crashes > 0, `somebody crashed: ${JSON.stringify(seen)}`);
  assert.equal(seen.refused, 0, "the picker only asks for what the rules allow");

  // A Game Master's boss: each style is its own choice, carried through to the rules.
  const bossed = started({
    definition: moving,
    cards: [card("Ada", warden(3, 2))],
    partyCatalogs: { charms },
    party: [party[0]!],
    enemies: [{ ...enemies[1]!, boss: true }],
    gm: true,
    seed: 5,
  });
  commandRulesetCombatDirector(moving, bossed, { type: "control", unitId: "ada", controller: "ai" });
  for (let guard = 0; guard < 6 && !bossed.window; guard++) {
    assert.ok(commandRulesetCombatDirector(moving, bossed, { type: "continue" }).ok);
  }
  assert.equal(bossed.window?.actorId, "hollow", "the boss's turn is a decision");
  const grips = bossed.window!.options.filter((option) => option.optionId === "grip");
  assert.deepEqual(
    [...new Set(grips.map((option) => option.style))].sort(),
    ["press", "telling"],
    "the grip is offered once per style",
  );
  assert.ok(
    grips.some((option) => option.label === "Cold grip, Telling blow"),
    "and named for it",
  );
  const telling = grips.find((option) => option.style === "telling")!;
  const before = bossed.rulesetFight!.eventSeq;
  assert.ok(commandRulesetCombatDirector(moving, bossed, { type: "choose", candidateId: telling.id }).ok);
  const attack = bossed.rulesetFight!.events.find((entry) => entry.seq > before && entry.event.type === "attack");
  assert.equal(attack?.event.type === "attack" ? attack.event.style : undefined, "telling");

  // A player's command carries its style, and one the attack is not offered in is refused.
  const played = started({
    definition: moving,
    cards: [card("Ada", warden(3, 2))],
    partyCatalogs: { charms },
    party: [party[0]!],
    enemies: [enemies[0]!],
    seed: 2,
  });
  for (let guard = 0; guard < 6 && view(moving, played).actorId !== "ada"; guard++) {
    assert.ok(commandRulesetCombatDirector(moving, played, { type: "continue" }).ok);
  }
  const spade = view(moving, played).options!.find((option) => option.label === "Spade")!;
  assert.deepEqual(
    spade.styles?.map((style) => style.id),
    ["press", "telling"],
    "the player's menu offers the styles",
  );
  const frozen = JSON.stringify(played.rulesetFight);
  const refused = commandRulesetCombatDirector(moving, played, {
    type: "ruleset",
    optionId: spade.id,
    targetIds: ["rats"],
    style: "sneak",
  });
  assert.ok(!refused.ok && refused.code === "ruleset_combat_unknown-style", JSON.stringify(refused));
  assert.equal(JSON.stringify(played.rulesetFight), frozen);
  const seq = played.rulesetFight!.eventSeq;
  assert.ok(
    commandRulesetCombatDirector(moving, played, {
      type: "ruleset",
      optionId: spade.id,
      targetIds: ["rats"],
      style: "press",
    }).ok,
  );
  const pressed = played.rulesetFight!.events.find((entry) => entry.seq > seq && entry.event.type === "attack");
  assert.equal(pressed?.event.type === "attack" ? pressed.event.style : undefined, "press");

  // Walking away from a fight leaves nobody crashed, on the sheet or off it. With no `plus`, a warden
  // whose opening pool finds nothing starts crashed; the first seed where Ada does is the fight.
  const bare = parsedOrThrow(
    variant(gravewatchText, (doc) => {
      moveInitiative(doc);
      delete doc.combat.initiative.plus;
    }),
    "the moving Gravewatch with no plus",
  );
  let fled: CombatDirectorState | undefined;
  for (let seed = 1; seed <= 40 && !fled; seed++) {
    const state = started({
      definition: bare,
      cards: [card("Ada", warden(3, 2))],
      partyCatalogs: { charms },
      party: [party[0]!],
      enemies: [enemies[0]!],
      seed,
    });
    if (rulesetCombatant(state.rulesetFight!.encounter, "ada")!.crashedTurns !== undefined) fled = state;
  }
  assert.ok(fled, "some seed opens Ada crashed");
  assert.ok(JSON.stringify(rulesetFightLiveStates(fled.rulesetFight!)).includes("reeling"), "on her sheet");
  assert.ok(commandRulesetCombatDirector(bare, fled, { type: "flee" }).ok);
  assert.equal(rulesetCombatant(fled.rulesetFight!.encounter, "ada")!.crashedTurns, undefined);
  assert.ok(
    !JSON.stringify(rulesetFightLiveStates(fled.rulesetFight!)).includes("reeling"),
    "and off it after fleeing",
  );
}

// ── The Engine says why its picker did what it did, read back from its own scoring (the debug log) ──
{
  const whys = new Set([
    "damage",
    "finish",
    "healing",
    "support",
    "setup",
    "protection",
    "coordination",
    "risk",
    "cost",
    "walked",
    "approach",
    "driven",
    "nothingWorth",
    "noWay",
    "holding",
    "focus",
    "mostInNeed",
    "keptBack",
    "pressCaster",
    "leavesHarm",
    "guarding",
  ]);
  const idle = new Set(["nothingWorth", "noWay", "holding", "guarding"]);
  const played = (definition: RulesetDefinition, state: CombatDirectorState, party: Array<{ id: string }>) => {
    for (const member of party)
      assert.ok(
        commandRulesetCombatDirector(definition, state, { type: "control", unitId: member.id, controller: "ai" }).ok,
      );
    let guard = 0;
    while (!state.outcome && guard++ < 60)
      assert.ok(commandRulesetCombatDirector(definition, state, { type: "continue" }).ok);
    return state.rulesetFight!.events.map((entry) => entry.event);
  };
  const board = played(
    fiveE,
    started({
      definition: fiveE,
      cards: fiveECards,
      partyCatalogs: spellCatalogs,
      party: fiveEParty,
      enemies: [{ id: "lurker", name: "Thorn Lurker" }],
      positioned: true,
    }),
    fiveEParty,
  );
  const plain = played(
    ember,
    started({
      definition: ember,
      cards: emberCards,
      partyCatalogs: emberCatalogs,
      party: emberParty,
      enemies: [{ id: "moth", name: "Cinder Moth" }],
      seed: 11,
    }),
    emberParty,
  );
  for (const events of [board, plain]) {
    // Never a turn with nothing in it: each one shows a step of its
    // own, or says why it took none.
    events.forEach((event, index) => {
      if (event.type !== "turn") return;
      const next = events.findIndex((one, at) => at > index && one.type === "turn");
      const during = events.slice(index + 1, next < 0 ? undefined : next);
      if (next < 0 && during.length === 0) return;
      assert.ok(
        during.some(
          (one) =>
            ("actorId" in one && one.actorId === event.actorId) ||
            ("sourceId" in one && one.sourceId === event.actorId),
        ),
        `${event.actorId}'s turn ${index} shows something: ${JSON.stringify(during)}`,
      );
    });
    const reasons = events.flatMap((event, index) => (event.type === "reasoning" ? [{ event, index }] : []));
    assert.ok(reasons.length > 0, "the picker says why it did what it did");
    for (const { event, index } of reasons) {
      assert.ok(event.reasons.length > 0, "never an empty reason");
      for (const reason of event.reasons) {
        assert.ok(whys.has(reason.why), `a reason the log knows: ${JSON.stringify(reason)}`);
        if (reason.why === "damage") assert.ok(["heavy", "solid", "some"].includes(reason.strength));
      }
      // A turn it did nothing with says so, and follows no step.
      if (event.reasons.every((reason) => idle.has(reason.why))) continue;
      // Right after a step of its own: something it did since the last reason or turn began.
      const since: typeof events = [];
      for (const one of events.slice(0, index).reverse()) {
        if (one.type === "reasoning" || one.type === "turn") break;
        since.push(one);
      }
      assert.ok(
        since.some(
          (one) =>
            ("actorId" in one && one.actorId === event.actorId) ||
            ("sourceId" in one && one.sourceId === event.actorId),
        ),
        `${event.actorId}'s reason follows a step of its own: ${JSON.stringify(since)}`,
      );
    }
  }
  // On a board, a walk is said too: to where it acted from, or toward the nearest opponent.
  assert.ok(
    board.some(
      (event) =>
        event.type === "reasoning" &&
        event.reasons.some((reason) => reason.why === "walked" || reason.why === "approach"),
    ),
    "a walk on a board says why",
  );
}

// The opponent a closing walk is said to close on is the one its walk got nearer, by the walk still
// left to reach them, not the nearest in a straight line: a jackal walled in beside her is not
// whom she walked toward.
{
  const axeOnly = build({
    abilities: { brawn: 3, wits: 0, heart: 0 },
    fields: { toughness: 6 },
    lists: { gear: [{ name: "Road axe", swing: "brawn", damage: "1d6", harm: "cut" }] },
  });
  const state = started({
    definition: ember,
    cards: [card("Juno", axeOnly)],
    partyCatalogs: {},
    party: [emberParty[0]!],
    enemies: [
      { id: "jackal", name: "Rust Jackal" },
      { id: "moth", name: "Cinder Moth" },
    ],
    seed: 3,
    positioned: true,
  });
  const encounter = state.rulesetFight!.encounter;
  const grid = encounter.board!.grid;
  const drawn = ["....mmm.....", "....m.m.....", "....mmm.....", ...Array.from({ length: 37 }, () => "............")];
  const terrain = { ".": "plains", m: "mountain" } as const;
  grid.width = 12;
  grid.height = drawn.length;
  grid.tiles = drawn.map((row) => [...row].map((cell) => terrain[cell as keyof typeof terrain]));
  Object.assign(rulesetCombatant(encounter, "juno")!, { x: 5, y: 4 });
  Object.assign(rulesetCombatant(encounter, "jackal")!, { x: 5, y: 1 });
  Object.assign(rulesetCombatant(encounter, "moth")!, { x: 5, y: 38 });
  assert.ok(commandRulesetCombatDirector(ember, state, { type: "control", unitId: "juno", controller: "ai" }).ok);
  let approach: { targetId?: string } | undefined;
  for (let guard = 0; guard < 12 && !approach && !state.outcome; guard++) {
    assert.ok(commandRulesetCombatDirector(ember, state, { type: "continue" }).ok);
    for (const { event } of state.rulesetFight!.events)
      if (event.type === "reasoning" && event.actorId === "juno")
        approach ??= event.reasons.find((reason) => reason.why === "approach");
  }
  assert.ok(approach, "Juno walks toward trouble with nothing in reach");
  assert.equal(approach.targetId, "moth", "toward the moth her walk closed on, not the jackal behind the rock");
}

// The fight's events and the AI's reasons are cut back each to its own window: a reason never costs
// the fight an event, and a long fight keeps its newest reasons.
{
  const entry = (seq: number, type: string) => ({ seq, event: { type } });
  const real = Array.from({ length: RULESET_COMBAT_EVENT_LIMIT }, (_, index) => entry(index * 2, "attack"));
  const mixed = real.flatMap((one) => [one, entry(one.seq + 1, "reasoning")]);
  const trimmed = trimRulesetFightEvents(mixed);
  assert.equal(trimmed.filter((one) => one.event.type === "attack").length, RULESET_COMBAT_EVENT_LIMIT);
  assert.deepEqual(
    trimmed.filter((one) => one.event.type === "reasoning").map((one) => one.seq),
    real.slice(-RULESET_COMBAT_REASON_LIMIT).map((one) => one.seq + 1),
    "the newest reasons are the ones kept",
  );
  // Past the window, a new reason is kept and the oldest goes.
  const next = trimRulesetFightEvents([...trimmed, entry(RULESET_COMBAT_EVENT_LIMIT * 2 + 1, "reasoning")]);
  assert.equal(next.at(-1)!.seq, RULESET_COMBAT_EVENT_LIMIT * 2 + 1, "a new reason is never cut as it is written");
  const over = [...real, entry(RULESET_COMBAT_EVENT_LIMIT * 2, "attack")];
  assert.deepEqual(trimRulesetFightEvents(over), over.slice(1), "the oldest event of the fight goes");
  // And a reason about a turn no longer shown goes with it (orphan "Why..."
  // lines for rounds 1 to 3).
  const orphan = [entry(-1, "reasoning"), ...over];
  assert.deepEqual(trimRulesetFightEvents(orphan), over.slice(1));
}
