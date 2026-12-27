/**
 * Creatures written in the ruleset's OWN terms (#6610): a bestiary entry may carry a `sheet`.
 *
 * What is pinned here:
 *   - One place for every number. A creature with a sheet gives none of `health`, `defense`,
 *     `initiativeModifier`, `speed`, `abilities` or `saves` beside it; one without a sheet gives the
 *     three a fight cannot do without, and at least one action.
 *   - Every id on the sheet is one the ruleset declares, and a picked row names a catalog that really
 *     feeds its list.
 *   - Built exactly as a party member is: defense, saves, initiative, speed, health and every attack
 *     and ability on its lists, on the 5e draft AND on Ember Roads, which has three abilities, no
 *     saving throws and health called Grit.
 *   - It pays out of its own pools, and is offered the bigger ways of paying, by the Engine's picker
 *     and in a Game Master's decision alike.
 *   - On a wound track its health IS the track, and its own resistances soften a blow before it
 *     marks one.
 *   - It is an opponent all the same: out at zero rather than dying, no death track on screen, none
 *     of its sheet sent to a screen, and never written back as anybody's sheet, even a party
 *     member's who shares its name.
 *   - A sheet that adds up to no health is left out of the fight with a reason of its own.
 *   - An invented enemy that is not a boss keeps only the entries its ruleset opens to its sheet (the
 *     spell list by class), and the choices it left open are filled by its temperament and
 *     competence, only with what it can pay for, the same way every time. A boss is written in full.
 *   - A list whose ability source says `invented: false` (1.874) is emptied on every invented sheet,
 *     boss or not, and never filled in; a bestiary creature's sheet and a party member keep it.
 *   - A Game Master's invention may be a sheet too, so an invented mage has slots and spells: read
 *     leniently (what the ruleset lacks is dropped by name, a row named after a catalog entry IS that
 *     entry), health held into the tier's band through the one field it is read off, and defense,
 *     to-hit, save difficulties and the best round (the biggest affordable payment included) held
 *     on the built combatant.
 *   - The catalogs a bestiary's sheets read are found by id, and a bestiary with no sheets asks for
 *     nothing more.
 *   - Capability API 1.34, inline and in a catalog file.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  applyRulesetCombatChoice,
  capRulesetCasterSheet,
  raiseRulesetCasterPools,
  raiseRulesetSheetAbilities,
  createRulesetEncounter,
  RULESET_CLAMP_MAX_ACTIONS,
  dropRulesetUninventedLists,
  fillRulesetSheetChoices,
  holdRulesetSheetHealth,
  holdRulesetLegendary,
  rulesetAverageAmount,
  normalizeCharacterLookupName,
  parseRulesetCatalogFile,
  parseRulesetDefinition,
  planRulesetCombatCost,
  rulesetPaymentPools,
  readRulesetLive,
  resolveRulesetLayers,
  rulesetBestiarySheetCatalogIds,
  rulesetCombatant,
  rulesetCombatHealth,
  rulesetCombatOptions,
  rulesetLayerOptionKey,
  rulesetProposedCreatureSchema,
  rulesetProposedSheetWithEntries,
  rulesetSheetBuildSchema,
  rulesetUnpricedLegendary,
  type CombatTactics,
  type RulesetCatalogEntriesById,
  type RulesetCatalogEntry,
  type RulesetCombatant,
  type RulesetCombatEvent,
  type RulesetCombatRoller,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetSheetBuild,
} from "../../../../packages/shared/src/index.js";
import {
  createCombatDirector,
  type CombatDirectorState,
} from "../../../../packages/server/src/services/game/combat-director.service.js";
import {
  commandRulesetCombatDirector,
  createRulesetFight,
  directedRulesetView,
  priced,
  rulesetDirectorStage,
  rulesetFightLiveStates,
  syncRulesetCombatants,
  type RulesetFightOpponent,
} from "../../../../packages/server/src/services/game/ruleset-combat-director.service.js";
import type { Combatant } from "../../../../packages/shared/src/types/game.js";
import {
  fiveEText as fiveEBaseText,
  getCapabilityPackageInstallIssue,
  manifest,
} from "../../fixtures/ruleset-harness.js";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
/** The reference less 1.43's contests and the checks they read, which every gate this lane proves
 *  predates. */
const fiveEText = (() => {
  const doc = JSON.parse(fiveEBaseText);
  delete doc.combat.checks;
  delete doc.combat.contests;
  for (const catalog of doc.catalogs ?? []) for (const entry of catalog.entries ?? []) delete entry.creature?.checks;
  return JSON.stringify(doc);
})();
/** The example less the sheet keys 1.37 added (a track always shown, a summary list's columns),
 *  1.38's modifier off the sheet, 1.39's list sum, 1.40's box track, 1.41's untrained rule and
 *  1.42's live state: every gate this lane proves is older, so it is proven on a file that trips
 *  nothing newer. */
const emberText = (() => {
  const doc = JSON.parse(read("../../../../docs/examples/rulesets/ember-roads.json"));
  for (const track of doc.sheet.live.tracks) delete track.alwaysShow;
  for (const list of doc.gm.sheetSummary?.lists ?? []) delete list.columns;
  delete doc.resolution.adjust;
  doc.sheet.derived = doc.sheet.derived.filter((entry: { id: string }) => !["burden", "burdened"].includes(entry.id));
  doc.sheet.live.tracks = doc.sheet.live.tracks.filter((track: { id: string }) => track.id !== "strain");
  for (const skill of doc.sheet.skills) delete skill.untrained;
  // And 1.42's live Stance, the table that follows it and the camp step that settles it.
  doc.sheet.derived = doc.sheet.derived.filter((entry: { id: string }) => entry.id !== "stance_brawn");
  delete doc.sheet.live.states;
  for (const rest of doc.rests)
    rest.restore = rest.restore.filter((step: { state?: string }) => step.state === undefined);
  // And 1.43's contests and the checks they read.
  delete doc.combat.checks;
  delete doc.combat.contests;
  // And 1.52's item read on Guard, which has no items to read without the block.
  const guard = doc.sheet.derived.find((entry: { id: string }) => entry.id === "guard");
  guard.of = guard.of.filter((ref: { itemStat?: unknown }) => ref.itemStat === undefined);
  // And 1.54's level off the bulk carried, with the derived value it reads.
  doc.sheet.derived = doc.sheet.derived.filter((entry: { id: string }) => entry.id !== "bulk_carried");
  if (doc.combat.levels) {
    doc.combat.levels = doc.combat.levels.filter((level: { derived?: string }) => level.derived === undefined);
  }
  // And 1.49's items block, with the catalog written in it.
  delete doc.items;
  doc.catalogs = doc.catalogs.filter((catalog: { holds?: string }) => catalog.holds !== "items");
  return JSON.stringify(doc);
})();

/** One of the shipped examples, optionally edited first. */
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
/** Everything a document is refused with, as one line, or "" when it imports. */
const issuesOf = (document: unknown): string => {
  const parsed = parseRulesetDefinition(document);
  return parsed.ok ? "" : parsed.issues.join("; ");
};
const build = (input: Record<string, unknown>): RulesetSheetBuild => rulesetSheetBuildSchema.parse(input);

/** Dice written down in advance. Running out is a failure, so an extra roll nobody expected is
 *  caught where it happens rather than showing up as a wrong number later. */
function dice(...faces: number[]): RulesetCombatRoller {
  let index = 0;
  return (sides) => {
    assert.ok(index < faces.length, `the script ran out of dice (a d${sides} was asked for)`);
    return faces[index++]!;
  };
}

const who = (state: RulesetEncounterState, id: string): RulesetCombatant => {
  const combatant = rulesetCombatant(state, id);
  assert.ok(combatant, `no combatant "${id}"`);
  return combatant;
};
type EventOf<T extends RulesetCombatEvent["type"]> = Extract<RulesetCombatEvent, { type: T }>;
const eventsOf = <T extends RulesetCombatEvent["type"]>(events: readonly RulesetCombatEvent[], type: T) =>
  events.filter((event): event is EventOf<T> => event.type === type);

const fiveE = parsedOrThrow(variant(fiveEText), "the 5e example");
const ember = parsedOrThrow(variant(emberText), "the Ember Roads example");

const creatureEntry = (definition: RulesetDefinition, catalogId: string, entryId: string): RulesetCatalogEntry => {
  const entry = definition.catalogs
    ?.find((catalog) => catalog.id === catalogId)
    ?.entries?.find((candidate) => candidate.id === entryId);
  assert.ok(entry?.creature, `the ruleset must ship the creature "${entryId}"`);
  return entry;
};
/** Every bestiary a ruleset ships inline. */
const bestiariesOf = (definition: RulesetDefinition): RulesetCatalogEntriesById =>
  Object.fromEntries(
    (definition.catalogs ?? [])
      .filter((catalog) => catalog.holds === "creatures")
      .map((catalog) => [catalog.id, catalog.entries ?? []]),
  );
/** The bestiaries AND the catalogs their sheets read, which is what the route loads for a fight. */
const fightCatalogs = (definition: RulesetDefinition): RulesetCatalogEntriesById => {
  const bestiary = bestiariesOf(definition);
  const inline = (id: string) => definition.catalogs?.find((catalog) => catalog.id === id)?.entries ?? [];
  return {
    ...bestiary,
    ...Object.fromEntries(rulesetBestiarySheetCatalogIds(definition, bestiary).map((id) => [id, inline(id)])),
  };
};
/** The sheet a creature carries, as the party-member path reads one. */
const sheetOf = (entry: RulesetCatalogEntry): RulesetSheetBuild => build(entry.creature!.sheet!);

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
const travellerBuild = () =>
  build({
    abilities: { brawn: 2, wits: 1, heart: 1 },
    skills: { scrap: "trained" },
    fields: { calling: "Hauler", toughness: 2 },
    lists: { gear: [{ name: "Road axe", notes: "Heavy", swing: "brawn", damage: "1d6", harm: "cut" }] },
  });
const card = (name: string, sheet: RulesetSheetBuild) => ({ name, rulesetSheet: { v: 1, build: sheet } });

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
function started(input: {
  definition: RulesetDefinition;
  cards: unknown;
  party: Array<{ id: string; name: string }>;
  enemies: RulesetFightOpponent[];
  seed?: number;
  positioned?: boolean;
  environment?: string;
  time?: string;
  gm?: boolean;
}): CombatDirectorState {
  const built = createRulesetFight({
    definition: input.definition,
    seed: input.seed ?? 7,
    positioned: input.positioned,
    environment: input.environment,
    time: input.time,
    party: input.party,
    enemies: input.enemies,
    cards: input.cards,
    playerName: null,
    live: null,
    partyCatalogs: {},
    // Every inline catalog, as the route loads whatever an invented sheet may name or be filled from.
    bestiary: {
      ...Object.fromEntries((input.definition.catalogs ?? []).map((catalog) => [catalog.id, catalog.entries ?? []])),
      ...fightCatalogs(input.definition),
    },
  });
  assert.ok(built.ok, `the fight was supposed to start: ${built.ok ? "" : built.error}`);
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
  return state;
}

// ── One place for every number: a sheet, or the numbers, never both ──
{
  const withSergeant = (edit: (creature: Record<string, any>) => void) =>
    variant(fiveEText, (doc) => {
      const bestiary = doc.catalogs.find((catalog: Record<string, any>) => catalog.id === "creatures");
      edit(bestiary.entries.find((entry: Record<string, any>) => entry.id === "toll-sergeant").creature);
    });
  // The shipped creature has a sheet and one action beside it, its Parry, and that is a whole
  // creature: its sheet's own lists are what it does on a turn, and the Parry waits for a moment.
  assert.equal(issuesOf(withSergeant(() => {})), "");
  assert.deepEqual(
    creatureEntry(fiveE, "creatures", "toll-sergeant").creature!.actions.map((action) => action.id),
    ["parry"],
  );

  // Anything the sheet says, said a second time beside it, is refused by name.
  const twice: Array<[string, unknown]> = [
    ["health", 40],
    ["defense", 15],
    ["initiativeModifier", 2],
    ["speed", 30],
    ["abilities", { str: 16 }],
    ["saves", { str_save: 5 }],
  ];
  for (const [key, value] of twice) {
    assert.match(
      issuesOf(withSergeant((creature) => (creature[key] = value))),
      new RegExp(`creature\\.${key}: A creature with a sheet takes its ${key} from the sheet`),
      `${key} has one place it comes from`,
    );
  }

  // Without a sheet, the three numbers a fight cannot do without, and something to do.
  const plain = (creature: Record<string, any>) => {
    delete creature.sheet;
    Object.assign(creature, {
      health: 30,
      defense: 14,
      initiativeModifier: 1,
      actions: [{ id: "jab", name: "Jab", budget: "action", toHit: 4, damage: { dice: "1d6", type: "piercing" } }],
    });
  };
  assert.equal(issuesOf(withSergeant(plain)), "", "the plain block is exactly as it always was");
  for (const key of ["health", "defense", "initiativeModifier"]) {
    assert.match(
      issuesOf(
        withSergeant((creature) => {
          plain(creature);
          delete creature[key];
        }),
      ),
      new RegExp(`creature\\.${key}: A creature without a sheet needs its ${key}`),
    );
  }
  assert.match(
    issuesOf(
      withSergeant((creature) => {
        plain(creature);
        creature.actions = [];
      }),
    ),
    /creature\.actions: A creature without a sheet needs at least one action/,
  );

  // ── Every id on the sheet is one the ruleset declares ──
  const refused = (edit: (creature: Record<string, any>) => void, pattern: RegExp) =>
    assert.match(issuesOf(withSergeant(edit)), pattern);
  refused(
    (creature) => (creature.sheet.abilities.luck = 3),
    /creature\.sheet\.abilities\.luck: Unknown ability "luck"/,
  );
  refused(
    (creature) => (creature.sheet.skills.piloting = "proficient"),
    /creature\.sheet\.skills\.piloting: Unknown skill "piloting"/,
  );
  refused(
    (creature) => (creature.sheet.saves.luck_save = "proficient"),
    /creature\.sheet\.saves\.luck_save: Unknown save "luck_save"/,
  );
  refused(
    (creature) => (creature.sheet.skills.athletics = "mastery"),
    /creature\.sheet\.skills\.athletics: Unknown proficiency tier "mastery"/,
  );
  refused((creature) => (creature.sheet.fields.rank = 3), /creature\.sheet\.fields: Unknown field "rank"/);
  refused(
    (creature) => (creature.sheet.bonuses = { str: 2 }),
    /creature\.sheet\.bonuses\.str: Unknown skill or save "str"/,
  );
  refused((creature) => (creature.sheet.lists.pets = []), /creature\.sheet\.lists\.pets: Unknown list "pets"/);
  refused(
    (creature) => (creature.sheet.lists.attacks[0].weight = 3),
    /creature\.sheet\.lists\.attacks\.0: Unknown column "weight"/,
  );
  // ── And every value is one that field, score or column can hold ──
  refused(
    (creature) => (creature.sheet.fields.hp_max = 0),
    /creature\.sheet\.fields: Field "hp_max" is outside 1 to 999/,
  );
  refused(
    (creature) => (creature.sheet.fields.level = "five"),
    /creature\.sheet\.fields: Field "level" takes a number/,
  );
  refused(
    (creature) => (creature.sheet.abilities.str = 31),
    /creature\.sheet\.abilities\.str: Ability "str" takes a whole number from 1 to 30/,
  );
  refused(
    (creature) => (creature.sheet.abilities.str = 12.5),
    /creature\.sheet\.abilities\.str: Ability "str" takes a whole number from 1 to 30/,
  );
  refused(
    (creature) => (creature.sheet.bonuses = { athletics: 41 }),
    /creature\.sheet\.bonuses\.athletics: Bonus "athletics" takes a whole number from -20 to 40/,
  );
  refused(
    (creature) => (creature.sheet.bonuses = { athletics: 1.5 }),
    /creature\.sheet\.bonuses\.athletics: Bonus "athletics" takes a whole number from -20 to 40/,
  );
  // 5e offers only "none" and "proficient" for a save, so a tier it knows is still refused there.
  refused(
    (creature) => (creature.sheet.saves.str_save = "expertise"),
    /creature\.sheet\.saves\.str_save: This ruleset does not offer "expertise" for saves/,
  );
  refused(
    (creature) =>
      (creature.sheet.lists.attacks = Array.from({ length: 21 }, (_, index) => ({ name: `Blade ${index}` }))),
    /creature\.sheet\.lists\.attacks: "attacks" holds at most 20 rows/,
  );
  refused(
    (creature) => (creature.sheet.lists.attacks[0].proficient = "yes"),
    /creature\.sheet\.lists\.attacks\.0: Column "proficient" takes true or false/,
  );
  // Live state is the fight's to keep, not the bestiary's to write.
  refused((creature) => (creature.sheet.live = { pools: {} }), /creature\.sheet: Unrecognized key: "live"/);
  // And a bonus is on a skill or a save, exactly as a character's is.
  assert.equal(issuesOf(withSergeant((creature) => (creature.sheet.bonuses = { athletics: 2, str_save: 1 }))), "");
}

// ── A picked row names a catalog that really feeds its list ──
{
  const withWarden = (edit: (creature: Record<string, any>, doc: Record<string, any>) => void) =>
    variant(emberText, (doc) => {
      const bestiary = doc.catalogs.find((catalog: Record<string, any>) => catalog.id === "road_trouble");
      edit(bestiary.entries.find((entry: Record<string, any>) => entry.id === "toll-warden").creature, doc);
    });
  const knack = (creature: Record<string, any>) => creature.sheet.lists.knacks[0];
  assert.equal(issuesOf(withWarden(() => {})), "", "the shipped warden's knack is one the knacks catalog has");
  const refused = (edit: (creature: Record<string, any>) => void, pattern: RegExp, why: string) =>
    assert.match(issuesOf(withWarden(edit)), pattern, why);
  refused(
    (creature) => (knack(creature)._catalog = "knacks/no-such-knack"),
    /knacks\.0\._catalog: Catalog "knacks" has no entry "no-such-knack"/,
    "an entry the inline catalog does not hold",
  );
  refused(
    (creature) => (knack(creature)._catalog = "road_trouble/rust-jackal"),
    /knacks\.0\._catalog: No catalog "road_trouble" feeds the list "knacks"/,
    "a bestiary is not a catalog of rows",
  );
  refused(
    (creature) => (knack(creature)._catalog = "nowhere/anything"),
    /No catalog "nowhere" feeds the list "knacks"/,
    "a catalog nobody declared",
  );
  refused(
    (creature) => (creature.sheet.lists.gear[0]._catalog = "knacks/hold-the-line"),
    /gear\.0\._catalog: No catalog "knacks" feeds the list "gear"/,
    "a catalog that feeds other lists than this one",
  );
  refused(
    (creature) => (knack(creature)._catalog = "hold-the-line"),
    /"hold-the-line" is not a <catalog>\/<entry> reference/,
    "a reference without its catalog",
  );
  refused((creature) => (knack(creature)._catalog = 3), /"3" is not a <catalog>\/<entry> reference/, "a number");
  // A catalog kept in its own file is read when the fight loads it, not here, so its entries are
  // not something the ruleset file can be held to.
  assert.equal(
    issuesOf(
      withWarden((creature, doc) => {
        knack(creature)._catalog = "knacks/only-in-the-file";
        doc.catalogs[0].asset = "catalogs/knacks.json";
        delete doc.catalogs[0].entries;
      }),
    ),
    "",
  );
}

// ── Built exactly as a party member is, on both rulesets ──
for (const setup of [
  { what: "5e", definition: fiveE, catalogId: "creatures", entryId: "toll-sergeant" },
  { what: "Ember Roads", definition: ember, catalogId: "road_trouble", entryId: "toll-warden" },
]) {
  const { definition } = setup;
  const combat = definition.combat!;
  const entry = creatureEntry(definition, setup.catalogId, setup.entryId);
  const catalogs = fightCatalogs(definition);
  const state = createRulesetEncounter({
    definition,
    seed: 5,
    combatants: [
      // The same sheet on a party member, read by the party member's own path.
      { id: "twin", name: "Twin", side: "party", build: sheetOf(entry), catalogs },
      { id: "foe", name: entry.label, side: "enemy", creature: { catalogId: setup.catalogId, entryId: setup.entryId } },
    ],
    bestiary: catalogs,
  });
  const twin = who(state, "twin");
  const foe = who(state, "foe");
  assert.ok(foe.sheet, `${setup.what}: it fights with its sheet`);
  assert.equal(foe.defense, twin.defense, `${setup.what}: defense is the sheet's`);
  assert.deepEqual(foe.saves, twin.saves, `${setup.what}: and so is every save`);
  assert.equal(foe.initiativeModifier, twin.initiativeModifier, `${setup.what}: and initiative`);
  assert.equal(foe.speed, twin.speed, `${setup.what}: and how far it walks`);
  assert.deepEqual(
    rulesetCombatHealth(definition, combat, foe),
    rulesetCombatHealth(definition, combat, twin),
    `${setup.what}: and health`,
  );
  // What its sheet's lists hold, that is: an action written beside the sheet (a Parry) is its own.
  assert.deepEqual(
    foe.actions.filter((action) => action.kind !== "block"),
    twin.actions,
    `${setup.what}: the same lists, read by the same code`,
  );
  assert.ok(foe.actions.length > 0, `${setup.what}: and there is something on them`);
  // What the entry adds beside the sheet is kept.
  assert.equal(foe.block?.tier, entry.creature!.tier);
  assert.deepEqual(foe.block?.traits, entry.creature!.traits);
}

// The numbers themselves, so the comparison above is not two wrong answers agreeing.
{
  const catalogs = fightCatalogs(fiveE);
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 5,
    combatants: [
      {
        id: "sergeant",
        name: "Toll Sergeant",
        side: "enemy",
        creature: { catalogId: "creatures", entryId: "toll-sergeant" },
      },
    ],
    bestiary: catalogs,
  });
  const sergeant = who(state, "sergeant");
  assert.equal(sergeant.defense, 17, "its Armor Class field");
  assert.deepEqual(rulesetCombatHealth(fiveE, fiveE.combat!, sergeant), { value: 80, max: 80, temp: 0 });
  assert.equal(sergeant.saves.str_save, 6, "+3 from Strength and +3 proficiency at level 5");
  assert.equal(sergeant.saves.dex_save, 1, "a save it is not proficient in is its ability alone");
  assert.equal(sergeant.initiativeModifier, 1, "Dexterity, by the ruleset's own initiative formula");
  const halberd = sergeant.actions.find((action) => action.label === "Halberd");
  assert.equal(halberd?.toHit, 6);

  const warden = who(
    createRulesetEncounter({
      definition: ember,
      seed: 5,
      combatants: [
        {
          id: "warden",
          name: "Toll Warden",
          side: "enemy",
          creature: { catalogId: "road_trouble", entryId: "toll-warden" },
        },
      ],
      bestiary: fightCatalogs(ember),
    }),
    "warden",
  );
  assert.deepEqual(
    rulesetCombatHealth(ember, ember.combat!, warden),
    { value: 9, max: 9, temp: 0 },
    "Grit: 4, its Toughness of 3 and its Brawn of 2",
  );
  assert.equal(warden.defense, 7, "Guard: 6 and its Wits of 1");
  assert.deepEqual(
    warden.actions.map((action) => action.label).sort(),
    ["Hold the Line", "Toll hook"],
    "the gear it swings and the knack it picked, nothing else",
  );
}

// ── What the entry adds beside the sheet is kept: its own actions, its points, its hide ──
{
  const armed = parsedOrThrow(
    variant(fiveEText, (doc) => {
      const bestiary = doc.catalogs.find((catalog: Record<string, any>) => catalog.id === "creatures");
      Object.assign(bestiary.entries.find((entry: Record<string, any>) => entry.id === "toll-sergeant").creature, {
        signaturePoints: 1,
        resist: ["fire"],
        actions: [
          {
            id: "hook_the_runner",
            name: "Hook the runner",
            budget: "action",
            toHit: 6,
            damage: { dice: "1d6", flat: 3, type: "piercing" },
            reach: 10,
            signature: { cost: 1 },
          },
        ],
      });
    }),
    "the sergeant with a signature action of its own",
  );
  const sergeant = who(
    createRulesetEncounter({
      definition: armed,
      seed: 5,
      combatants: [
        {
          id: "sergeant",
          name: "Toll Sergeant",
          side: "enemy",
          creature: { catalogId: "creatures", entryId: "toll-sergeant" },
        },
      ],
      bestiary: fightCatalogs(armed),
    }),
    "sergeant",
  );
  assert.deepEqual(
    sergeant.actions.map((action) => action.label).sort(),
    ["Halberd", "Heavy crossbow", "Hook the runner"],
    "the sheet's attacks, and the block's own action beside them",
  );
  assert.deepEqual(sergeant.signature, { points: 1, max: 1 }, "with the points to buy it");
  assert.deepEqual(sergeant.block?.resist, ["fire"], "and the hide a blow is read against");
}

// ── It pays out of its own pools ──
{
  const catalogs = fightCatalogs(ember);
  const warden = (id: string) => ({
    id,
    name: `Warden ${id}`,
    side: "enemy" as const,
    creature: { catalogId: "road_trouble", entryId: "toll-warden" },
  });
  let state = createRulesetEncounter({
    definition: ember,
    seed: 5,
    combatants: [{ id: "juno", name: "Juno", side: "party", build: travellerBuild() }, warden("w1"), warden("w2")],
    bestiary: catalogs,
    roller: dice(1, 1, 6, 6, 5, 5),
  });
  assert.equal(state.order[0], "w1", "the first warden won initiative");
  const hold = rulesetCombatOptions(ember, state, "w1").find((option) => option.label === "Hold the Line");
  assert.ok(hold, "its knack is on its menu");
  assert.deepEqual(
    hold.cost?.map((entry) => [entry.pool, entry.amount]),
    [["luck", 1]],
    "priced in the ruleset's own pool",
  );
  const result = applyRulesetCombatChoice(
    ember,
    state,
    { actorId: "w1", optionId: hold.id, targetIds: ["w2"] },
    dice(),
  );
  assert.ok(!result.refused, `the rules took it: ${result.refused?.reason ?? ""}`);
  state = result.state;
  assert.deepEqual(
    eventsOf(result.events, "spend").map((event) => [event.actorId, event.pool, event.amount]),
    [["w1", "luck", 1]],
  );
  const sheet = who(state, "w1").sheet!;
  const luck = readRulesetLive(ember, sheet.build, sheet.live).pools.find((pool) => pool.key === "luck");
  assert.equal(luck?.value, 2, "out of its OWN Luck, which started full");
}

/** The 5e draft with a spell catalog and a caster in its bestiary. */
const spellbook = parsedOrThrow(
  variant(fiveEText, (doc) => {
    doc.id = "5e-spellbook";
    /** A spell of this little list: which classes it is open to, its rung, and what it does. */
    const spell = (
      id: string,
      label: string,
      classes: string[],
      level: number,
      mechanics: Record<string, unknown>,
    ) => ({
      id,
      label,
      filters: { classes },
      rows: [{ list: "spells", values: { name: label, level, prepared: false } }],
      mechanics: { ...mechanics, ...(level > 0 ? { cost: [{ pool: `slots_${level}`, amount: 1 }] } : {}) },
    });
    doc.catalogs.push({
      id: "spells",
      label: "Spells",
      feeds: ["spells"],
      // Open by the sheet's class, exactly as the 5e package's spell list is.
      filters: [{ id: "classes", label: "Class", type: "tags", startFrom: { field: "class" } }],
      entries: [
        // Written at its own rung and bigger out of a higher one, which is what `perCostStep` says.
        spell("ember-lance", "Ember Lance", ["Sorcerer", "Wizard"], 2, {
          kind: "attack",
          attackRoll: true,
          amount: { dice: "2d6" },
          damageType: "fire",
          perCostStep: { dice: "2d6" },
        }),
        spell("frost-mote", "Frost Mote", ["Sorcerer", "Wizard"], 0, {
          kind: "attack",
          attackRoll: true,
          amount: { dice: "1d8" },
          damageType: "cold",
        }),
        spell("spark-lash", "Spark Lash", ["Sorcerer"], 1, {
          kind: "attack",
          attackRoll: true,
          amount: { dice: "2d6" },
          damageType: "lightning",
        }),
        spell("warding-word", "Warding Word", ["Sorcerer", "Cleric"], 1, {
          kind: "buff",
          targets: "ally",
          temporary: { dice: "1d6", flat: 2 },
        }),
        spell("kindle-heart", "Kindle Heart", ["Sorcerer"], 1, {
          kind: "heal",
          targets: "ally",
          amount: { dice: "1d6", flat: 2 },
        }),
        spell("binding-glare", "Binding Glare", ["Sorcerer"], 1, {
          kind: "debuff",
          save: { save: "wis_save", onSuccess: "negates" },
          applies: [{ condition: "restrained", duration: { rounds: 1 } }],
        }),
        spell("hex-counter", "Hex Counter", ["Sorcerer"], 1, {
          kind: "utility",
          reaction: { on: "aimed", cancels: true },
          budget: "reaction",
        }),
        spell("mending-touch", "Mending Touch", ["Cleric"], 1, {
          kind: "heal",
          targets: "ally",
          amount: { dice: "1d8", flat: 2 },
        }),
      ],
    });
    doc.catalogs
      .find((catalog: Record<string, any>) => catalog.id === "creatures")
      .entries.push({
        id: "cinder-adept",
        label: "Cinder Adept",
        summary: "A hedge-caster who learned one spell very well.",
        creature: {
          tier: "cr_2",
          sheet: {
            abilities: { str: 8, dex: 14, con: 12, int: 17, wis: 12, cha: 10 },
            saves: { int_save: "proficient", wis_save: "proficient" },
            fields: {
              level: 5,
              ac: 12,
              speed: 30,
              hp_max: 40,
              spellcasting_ability: "int",
              slots_max_2: 2,
              slots_max_3: 1,
            },
            lists: { spells: [{ name: "Ember Lance", level: 2, prepared: true, _catalog: "spells/ember-lance" }] },
          },
        },
      });
  }),
  "a 5e variant with a spell catalog and a caster in its bestiary",
);

// ── And is offered the bigger ways of paying, whoever decides for it ──
{
  assert.deepEqual(rulesetBestiarySheetCatalogIds(spellbook, bestiariesOf(spellbook)), ["spells"]);

  // On the resolver itself: the bigger slot is offered, spent from its own sheet, and buys the dice.
  let state = createRulesetEncounter({
    definition: spellbook,
    seed: 5,
    combatants: [
      { id: "brenna", name: "Brenna", side: "party", build: fighterBuild() },
      {
        id: "adept",
        name: "Cinder Adept",
        side: "enemy",
        creature: { catalogId: "creatures", entryId: "cinder-adept" },
      },
    ],
    bestiary: fightCatalogs(spellbook),
    roller: dice(1, 20),
  });
  assert.equal(state.order[0], "adept");
  const lance = rulesetCombatOptions(spellbook, state, "adept").find((option) => option.label === "Ember Lance");
  assert.ok(lance, "its spell is on its menu");
  assert.ok(lance.payWith?.includes("slots_3"), `a bigger slot is one way to pay: ${lance.payWith?.join(", ")}`);
  const cast = applyRulesetCombatChoice(
    spellbook,
    state,
    { actorId: "adept", optionId: lance.id, targetIds: ["brenna"], payWith: "slots_3" },
    dice(19, 3, 3, 3, 3),
  );
  assert.ok(!cast.refused, `the rules took it: ${cast.refused?.reason ?? ""}`);
  state = cast.state;
  assert.deepEqual(
    eventsOf(cast.events, "spend").map((event) => [event.actorId, event.pool]),
    [["adept", "slots_3"]],
  );
  assert.equal(eventsOf(cast.events, "damage")[0]?.rolls.length, 4, "one rung up buys two more dice");
  const pools = (() => {
    const sheet = who(state, "adept").sheet!;
    return new Map(readRulesetLive(spellbook, sheet.build, sheet.live).pools.map((pool) => [pool.key, pool.value]));
  })();
  assert.equal(pools.get("slots_3"), 0, "the slot came off its own sheet");
  assert.equal(pools.get("slots_2"), 2, "and only that one");

  // The Engine's own picker weighs the bigger way as a candidate of its own.
  const spent = new Set<string>();
  for (let seed = 1; seed <= 30 && !spent.has("slots_3"); seed++) {
    const fight = started({
      definition: spellbook,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [{ id: "adept", name: "Cinder Adept", creature: "creatures/cinder-adept" }],
      seed,
    });
    commandRulesetCombatDirector(spellbook, fight, { type: "control", unitId: "brenna", controller: "ai" });
    for (let turn = 0; turn < 8 && !fight.outcome; turn++) {
      assert.ok(commandRulesetCombatDirector(spellbook, fight, { type: "continue" }).ok);
    }
    for (const { event } of fight.rulesetFight!.events) {
      if (event.type === "spend" && event.actorId === "adept") spent.add(event.pool);
    }
  }
  assert.ok(spent.has("slots_3"), `the Engine never paid for it out of a bigger slot: ${[...spent].join(", ")}`);

  // And a Game Master deciding for it is offered the same choice, and has it honoured.
  const boss = started({
    definition: spellbook,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [{ id: "adept", name: "Cinder Adept", creature: "creatures/cinder-adept", boss: true }],
    gm: true,
    seed: 11,
  });
  commandRulesetCombatDirector(spellbook, boss, { type: "control", unitId: "brenna", controller: "ai" });
  for (let guard = 0; guard < 6 && !boss.window; guard++) {
    assert.ok(commandRulesetCombatDirector(spellbook, boss, { type: "continue" }).ok);
  }
  assert.equal(boss.window?.actorId, "adept", "the boss's turn is a decision");
  const bigger = boss.window!.options.find((option) => option.payWith === "slots_3");
  assert.ok(bigger, "casting it bigger is one of the answers");
  const before = boss.rulesetFight!.events.length;
  assert.ok(commandRulesetCombatDirector(spellbook, boss, { type: "choose", candidateId: bigger.id }).ok);
  const after = boss.rulesetFight!.events.slice(before).map((entry) => entry.event);
  assert.ok(
    after.some((event) => event.type === "spend" && event.actorId === "adept" && event.pool === "slots_3"),
    "and it is cast that big, not at its base",
  );
}

// ── On a wound track, its health is the track, and its hide is read before a mark ──
{
  /** Ember Roads with its health moved off the Grit pool and onto a wound track, as the wound-track
   *  lane builds it. */
  const wounded = (edit: (doc: Record<string, any>) => void = () => {}) =>
    parsedOrThrow(
      variant(emberText, (doc) => {
        delete doc.layers;
        doc.id = "ember-roads-wounds";
        doc.sheet.live.tracks = [
          ...(doc.sheet.live.tracks ?? []),
          {
            id: "harm",
            label: "Harm",
            min: 0,
            max: 3,
            levels: [
              { label: "Winded", penalty: 0 },
              { label: "Bloodied", penalty: -1 },
              { label: "Broken", penalty: -4 },
            ],
            kinds: [
              { id: "bruise", label: "B", severity: 0 },
              { id: "cut", label: "C", severity: 1 },
            ],
          },
        ];
        doc.combat.health = { track: "harm" };
        doc.combat.damageTypes = ["cut", "burn", "crush", "coldfire", "rust"];
        doc.combat.damageKinds = { default: "bruise", byType: { cut: "cut" }, marks: "per-blow" };
        for (const catalog of doc.catalogs ?? []) {
          for (const entry of catalog.entries ?? []) {
            if (entry.mechanics?.temporary) delete entry.mechanics.temporary;
          }
        }
        edit(doc);
      }),
      "Ember Roads on a wound track",
    );
  const swingAt = (definition: RulesetDefinition) => {
    const state = createRulesetEncounter({
      definition,
      seed: 5,
      combatants: [
        { id: "juno", name: "Juno", side: "party", build: travellerBuild() },
        {
          id: "warden",
          name: "Toll Warden",
          side: "enemy",
          creature: { catalogId: "road_trouble", entryId: "toll-warden" },
        },
      ],
      bestiary: fightCatalogs(definition),
      roller: dice(6, 6, 1, 1),
    });
    assert.equal(state.order[0], "juno");
    assert.deepEqual(
      rulesetCombatHealth(definition, definition.combat!, who(state, "warden")),
      { value: 3, max: 3, temp: 0 },
      "an unmarked track of three is three levels left",
    );
    const axe = rulesetCombatOptions(definition, state, "juno").find((option) => option.label === "Road axe");
    assert.ok(axe, "Juno can swing");
    return applyRulesetCombatChoice(
      definition,
      state,
      { actorId: "juno", optionId: axe.id, targetIds: ["warden"] },
      dice(6, 6, 4),
    );
  };
  const marks = (definition: RulesetDefinition, state: RulesetEncounterState) => {
    const sheet = who(state, "warden").sheet!;
    return readRulesetLive(definition, sheet.build, sheet.live).tracks.find((track) => track.id === "harm")!.wound!
      .marks;
  };

  const tracked = wounded();
  const hit = swingAt(tracked);
  assert.deepEqual(
    marks(tracked, hit.state),
    ["cut"],
    "the blow marked the opponent's own track, by the ruleset's rule",
  );
  assert.equal(rulesetCombatHealth(tracked, tracked.combat!, who(hit.state, "warden")).value, 2);

  const hardened = wounded((doc) => {
    const bestiary = doc.catalogs.find((catalog: Record<string, any>) => catalog.id === "road_trouble");
    bestiary.entries.find((entry: Record<string, any>) => entry.id === "toll-warden").creature.immune = ["cut"];
  });
  const shrugged = swingAt(hardened);
  assert.equal(eventsOf(shrugged.events, "damage")[0]?.adjust, "immune");
  assert.deepEqual(marks(hardened, shrugged.state), [], "an immune opponent takes no mark");

  // An invented sheet on a track: the track's length is the ruleset's own, so health is not held.
  const invented = started({
    definition: tracked,
    cards: [card("Juno", travellerBuild())],
    party: [{ id: "juno", name: "Juno" }],
    enemies: [
      {
        id: "brute",
        name: "Road Brute",
        tier: "stray",
        proposed: { tier: "stray", sheet: { abilities: { brawn: 3 }, fields: { toughness: 6 } } },
      },
    ],
  }).rulesetFight!;
  assert.deepEqual(rulesetCombatHealth(tracked, tracked.combat!, who(invented.encounter, "brute")), {
    value: 3,
    max: 3,
    temp: 0,
  });
  assert.ok(!invented.adjustments.some((line) => /Health/.test(line)), invented.adjustments.join("; "));
  assert.equal(who(invented.encounter, "brute").sheet!.build.fields.toughness, 6, "and nothing was moved to try");
}

// ── Out at zero, as an opponent is, and never rolled against death ──
{
  const frail = build({
    ...sheetOf(creatureEntry(fiveE, "creatures", "toll-sergeant")),
    fields: { level: 5, ac: 10, hp_max: 1 },
  });
  let state = createRulesetEncounter({
    definition: fiveE,
    seed: 1,
    combatants: [
      { id: "brenna", name: "Brenna", side: "party", build: fighterBuild() },
      { id: "frail", name: "Frail", side: "enemy", block: { sheet: frail, actions: [] } },
    ],
    roller: dice(20, 1),
  });
  const sword = rulesetCombatOptions(fiveE, state, "brenna").find((option) => option.label === "Longsword");
  assert.ok(sword);
  state = applyRulesetCombatChoice(
    fiveE,
    state,
    { actorId: "brenna", optionId: sword.id, targetIds: ["frail"] },
    dice(15, 5),
  ).state;
  const out = who(state, "frail");
  assert.equal(out.defeated, true, "at zero it is out");
  assert.equal(out.dying, false, "and not dying, whatever the ruleset says about the party");
}

// ── A screen sees what an opponent always showed, and none of its sheet ──
{
  const state = started({
    definition: fiveE,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [{ id: "sergeant", name: "Toll Sergeant" }],
  });
  const projected = directedRulesetView(fiveE, state);
  assert.ok(projected);
  const sergeant = projected.combatants.find((combatant) => combatant.id === "sergeant")!;
  assert.equal(sergeant.health.max, 80);
  assert.equal(sergeant.defense, 17);
  assert.equal(sergeant.tier, "cr_5");
  assert.equal(sergeant.deathTrack, undefined, "an opponent never rolls against death, sheet or no sheet");
  const text = JSON.stringify(projected);
  for (const leak of ["hp_max", "attacks_per_action", '"build"', '"live"']) {
    assert.ok(!text.includes(leak), `the view carries ${leak}`);
  }
}

// ── Never written back, not even over a party member of the same name ──
{
  const state = started({
    definition: fiveE,
    cards: [card("Toll Sergeant", fighterBuild()), card("Brenna", fighterBuild())],
    party: [
      { id: "namesake", name: "Toll Sergeant" },
      { id: "brenna", name: "Brenna" },
    ],
    enemies: [{ id: "sergeant", name: "Toll Sergeant", creature: "creatures/toll-sergeant" }],
  });
  const fight = state.rulesetFight!;
  assert.ok(rulesetCombatant(fight.encounter, "sergeant")?.sheet, "the opponent fights with a sheet");
  const live = rulesetFightLiveStates(fight);
  assert.deepEqual(
    Object.keys(live).sort(),
    ["Brenna", "Toll Sergeant"].map(normalizeCharacterLookupName).sort(),
    "the party, and only the party",
  );
  assert.equal(
    live[normalizeCharacterLookupName("Toll Sergeant")],
    rulesetCombatant(fight.encounter, "namesake")!.sheet!.live,
    "and the party member's own sheet, not the opponent who shares the name",
  );
}

// ── A sheet that adds up to no health is left out, and says why ──
{
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 2,
    combatants: [
      { id: "brenna", name: "Brenna", side: "party", build: fighterBuild() },
      // Below what the ruleset lets a field hold, which a bestiary is refused for at import (above);
      // this is the hand-built block that never went through one.
      {
        id: "hollow",
        name: "Hollow",
        side: "enemy",
        block: { sheet: build({ fields: { level: 1, ac: 10, hp_max: 0 } }), actions: [] },
      },
      // And a hand-built block that has neither a sheet nor the numbers a fight needs.
      { id: "blank", name: "Blank", side: "enemy", block: { actions: [] } },
    ],
  });
  assert.equal(rulesetCombatant(state, "hollow"), undefined);
  assert.equal(rulesetCombatant(state, "blank"), undefined);
  const refusals = eventsOf(state.opening, "refused").map((event) => [event.actorId, event.reason]);
  assert.deepEqual(refusals, [
    ["hollow", "no-health"],
    ["blank", "unknown-creature"],
  ]);
}

// ── A Game Master's invention may be a sheet: read leniently, and held to its tier ──
{
  const plainProposal = {
    tier: "cr_1",
    health: 20,
    defense: 12,
    initiativeModifier: 1,
    actions: [{ id: "jab", name: "Jab", budget: "action", toHit: 4, damage: { dice: "1d6", type: "piercing" } }],
  };
  assert.ok(rulesetProposedCreatureSchema.safeParse(plainProposal).success, "the plain proposal reads as ever");
  assert.ok(
    !rulesetProposedCreatureSchema.safeParse({ tier: "cr_1", actions: plainProposal.actions }).success,
    "without a sheet, the numbers a fight needs are still needed",
  );
  // A sheet AND numbers beside it: the model meant the creature, and the sheet says it in the
  // ruleset's terms, so the numbers go rather than the whole proposal.
  const both = rulesetProposedCreatureSchema.safeParse({ ...plainProposal, sheet: { fields: { hp_max: 30 } } });
  assert.ok(both.success, "a proposal carrying a sheet is read");
  assert.equal(both.data.health, undefined);
  assert.equal(both.data.defense, undefined);
  assert.deepEqual(both.data.sheet?.fields, { hp_max: 30 });

  // An invented caster: a mage the Game Master wrote on the ruleset's own sheet, overdone on purpose.
  const hexer = {
    tier: "cr_2",
    health: 99,
    sheet: {
      abilities: { int: 20, luck: 3 },
      saves: { int_save: "proficient", wis_save: "expertise" },
      fields: {
        class: "Sorcerer",
        level: 5,
        ac: 25,
        hp_max: 200,
        spellcasting_ability: "int",
        slots_max_2: 2,
        slots_max_3: 1,
      },
      lists: {
        spells: [
          { name: "ember lance", prepared: true },
          { name: "Wall of Nothing", prepared: true },
        ],
      },
    },
  };
  const fight = started({
    definition: spellbook,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [{ id: "hexer", name: "Hedge Hexer", tier: "cr_2", proposed: hexer }],
  }).rulesetFight!;
  const said = fight.adjustments.join("\n");
  const tier = spellbook.combat!.threat!.tiers.find((entry) => entry.id === "cr_2")!;
  const built = who(fight.encounter, "hexer");
  assert.ok(built.sheet, "an invented caster fights with its sheet");

  // Read leniently: what the ruleset does not have is dropped by name, and said.
  assert.match(said, /Hedge Hexer: its sheet already sets its health, so the extra numbers given were not used\./);
  assert.match(said, /Hedge Hexer: "luck" isn't on this ruleset's sheet, so it was dropped\./);
  assert.match(said, /Hedge Hexer: "expertise" is not offered for wis_save, so it was left at the ruleset's default\./);
  assert.match(
    said,
    /Hedge Hexer: "Wall of Nothing" isn\'t in any catalog of this ruleset, so it has no effect in a fight\./,
  );
  // A row named after a catalog entry IS that entry, under the entry's own name.
  const lance = built.actions.find((action) => action.label === "Ember Lance");
  assert.ok(lance, `the spell named in lower case is the catalog's Ember Lance: ${built.actions.map((a) => a.label)}`);
  assert.equal(built.sheet!.build.lists.spells?.[0]?._catalog, "spells/ember-lance");
  assert.equal(built.sheet!.build.lists.spells?.[0]?.level, 2, "and carries the entry's own values");

  // Held to its tier: health through the field it is read off, and the rest on the built combatant.
  assert.deepEqual(rulesetCombatHealth(spellbook, spellbook.combat!, built), { value: 67, max: 67, temp: 0 });
  assert.match(
    said,
    /Health 200 was adjusted to fit CR 2's range of 27 to 67 through its Hit point maximum, and is now 67\./,
  );
  assert.equal(built.defense, tier.defense + 2);
  assert.match(said, /Defense 25 was lowered to 15\./);
  assert.equal(lance.toHit, tier.toHit + 2, "a spell attack is held like any other to-hit");
  assert.match(said, /"Ember Lance" now hits at 7 instead of 8\./);
  // The best round counts the biggest slot it can afford, and what the bigger slot buys gives way first.
  const biggest =
    (lance.damage!.count * (lance.damage!.sides + 1)) / 2 +
    lance.damage!.flat +
    (lance.use?.perCostStep
      ? (lance.use.perCostStep.count * (lance.use.perCostStep.sides + 1)) / 2 + lance.use.perCostStep.flat
      : 0);
  assert.ok(biggest <= tier.damagePerRound[1], `its best round averages ${biggest}`);
  assert.match(said, /The extra effect from paying more was scaled down to fit the tier\./);
  assert.deepEqual(
    { count: lance.damage!.count, sides: lance.damage!.sides },
    { count: 2, sides: 6 },
    "the spell as written still fits, so only its growth was shaved",
  );
  assert.ok(planRulesetCombatCost(spellbook, built, lance, "slots_3"), "and it may still pay out of the bigger slot");

  // A reaction the Game Master named that this ruleset has as a spell, not a bestiary reaction
  // (a cult mage's Counterspell never countered): it goes on the sheet as
  // that spell, once, and nobody is told the ruleset has no such reaction.
  for (const listed of [false, true]) {
    const counterer = started({
      definition: spellbook,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [
        {
          id: "warder",
          name: "Cult Warder",
          tier: "cr_2",
          boss: true,
          attacks: [{ name: "hex counter", reaction: "counter" }],
          proposed: {
            tier: "cr_2",
            sheet: {
              fields: { class: "Sorcerer", level: 5, spellcasting_ability: "int", slots_max_1: 2 },
              lists: {
                spells: [
                  { name: "Spark Lash", prepared: true },
                  ...(listed ? [{ name: "Hex Counter", prepared: true }] : []),
                ],
              },
            },
          },
        },
      ],
    }).rulesetFight!;
    const warder = who(counterer.encounter, "warder");
    const counters = warder.actions.filter((action) => action.label === "Hex Counter");
    assert.equal(counters.length, 1, `the named reaction is its spell, once: ${warder.actions.map((a) => a.label)}`);
    assert.equal(
      warder.sheet!.build.lists.spells?.filter((row) => row._catalog === "spells/hex-counter").length,
      1,
      "one row on its spell list",
    );
    assert.ok(!counterer.adjustments.some((line) => /no reaction called/.test(line)), counterer.adjustments.join("; "));
  }
  // One whose sheet could never pay for it (a Cult Mage's sheet with no
  // slots "had Counterspell ready, but couldn't pay for it"): cast as its own, once this fight, and not
  // left on its sheet as a spell it can only hold.
  {
    const slotless = started({
      definition: spellbook,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [
        {
          id: "warder",
          name: "Cult Warder",
          tier: "cr_2",
          boss: true,
          attacks: [{ name: "hex counter", reaction: "counter" }],
          proposed: {
            tier: "cr_2",
            sheet: {
              fields: { class: "Fighter", level: 5 },
              lists: { spells: [{ name: "Spark Lash", prepared: true }] },
            },
          },
        },
      ],
    }).rulesetFight!;
    const warder = who(slotless.encounter, "warder");
    const counters = warder.actions.filter((action) => action.label === "Hex Counter");
    assert.equal(counters.length, 1, `the named reaction, once: ${warder.actions.map((a) => a.label)}`);
    assert.ok(counters[0]!.innate, "cast as its own");
    assert.deepEqual(counters[0]!.uses, { per: "encounter", count: 1 }, "once this fight");
    assert.ok(planRulesetCombatCost(spellbook, warder, counters[0]!), "which it can pay for, so it can be cast");
    assert.ok(
      !warder.sheet!.build.lists.spells?.some((row) => row._catalog === "spells/hex-counter"),
      "and it is not a row on its spell list",
    );
    assert.match(
      slotless.adjustments.join("\n"),
      /"hex counter" is this ruleset's own, so it may be cast once this fight/,
    );
  }
  // And on an invented creature with no sheet, written in plain numbers or only a tier: cast as its
  // own, once this fight.
  for (const proposed of [plainProposal, undefined]) {
    const plain = started({
      definition: spellbook,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [
        {
          id: "mage",
          name: "Cult Mage",
          tier: "cr_1",
          attacks: [{ name: "Hex Counter", reaction: "counter" }],
          ...(proposed ? { proposed } : {}),
        },
      ],
    }).rulesetFight!;
    const mage = who(plain.encounter, "mage");
    const counter = mage.actions.find((action) => action.label === "Hex Counter");
    assert.ok(counter, `the named reaction is the ruleset's spell: ${mage.actions.map((a) => a.label)}`);
    assert.ok(counter.reaction, "and answers as that spell does");
    assert.deepEqual(counter.uses, { per: "encounter", count: 1 }, "once this fight");
    assert.ok(!plain.adjustments.some((line) => /no reaction called/.test(line)), plain.adjustments.join("; "));
    assert.ok(plain.adjustments.some((line) => /"Hex Counter" is this ruleset's own/.test(line)));
  }

  // On Ember Roads, whose health adds its Toughness to a constant and its Brawn: the one field in
  // the sum is the one moved.
  const roadFight = started({
    definition: ember,
    cards: [card("Juno", travellerBuild())],
    party: [{ id: "juno", name: "Juno" }],
    enemies: [
      {
        id: "brute",
        name: "Road Brute",
        tier: "stray",
        proposed: { tier: "stray", sheet: { abilities: { brawn: 3 }, fields: { toughness: 6 } } },
      },
    ],
  }).rulesetFight!;
  assert.deepEqual(rulesetCombatHealth(ember, ember.combat!, who(roadFight.encounter, "brute")), {
    value: 8,
    max: 8,
    temp: 0,
  });
  assert.match(
    roadFight.adjustments.join("\n"),
    /Road Brute: Health 13 was adjusted to fit Stray trouble's range of 3 to 8 through its Toughness, and is now 8\./,
  );

  // Health that does not move one for one with its field (5e's health is
  // the typed number where one is typed and its fixed values where none is, so typing 17 over nothing
  // made a 28 into 17): the field is moved until health is in the band.
  {
    const typedElseFixed = parsedOrThrow(
      variant(fiveEText, (doc) => {
        doc.sheet.fields.push({
          id: "hp_typed",
          label: "Hit points by hand",
          type: "number",
          min: 0,
          max: 999,
          default: 0,
          section: "combat",
        });
        // A build that moves health by itself, as a creature's own hit die does: never a reason to
        // set anything back.
        doc.sheet.fields.push({
          id: "hp_build",
          label: "Build",
          type: "enum",
          values: ["slight", "average"],
          default: "average",
          section: "combat",
        });
        // And a choice of method that reads no typed number at all, as 5e's "Average" does.
        doc.sheet.fields.push({
          id: "hp_mode",
          label: "Hit points method",
          type: "enum",
          values: ["auto", "fixed"],
          default: "auto",
          section: "combat",
        });
        doc.sheet.derived.push(
          {
            id: "hp_mode_auto",
            label: "Auto method",
            op: "enumTable",
            from: { field: "hp_mode" },
            table: { auto: 1 },
            default: 0,
          },
          {
            id: "hp_on_raw",
            label: "Typed",
            op: "stepTable",
            from: { field: "hp_typed" },
            table: [
              [0, 0],
              [1, 1],
            ],
          },
          {
            id: "hp_on",
            label: "Typed, by Auto",
            op: "multiply",
            of: [{ derived: "hp_on_raw" }, { derived: "hp_mode_auto" }],
          },
          {
            id: "hp_off_less",
            label: "Not typed, less one",
            op: "multiply",
            of: [{ derived: "hp_on" }, { const: -1 }],
          },
          { id: "hp_off", label: "Not typed", op: "sum", of: [{ const: 1 }, { derived: "hp_off_less" }] },
          {
            id: "hp_per_level",
            label: "Per level",
            op: "enumTable",
            from: { field: "hp_build" },
            table: { slight: 4, average: 7 },
            default: 7,
          },
          { id: "hp_fixed", label: "Fixed", op: "multiply", of: [{ field: "level" }, { derived: "hp_per_level" }] },
          {
            id: "hp_typed_part",
            label: "Typed part",
            op: "multiply",
            of: [{ derived: "hp_on" }, { field: "hp_typed" }],
          },
          {
            id: "hp_fixed_part",
            label: "Fixed part",
            op: "multiply",
            of: [{ derived: "hp_off" }, { derived: "hp_fixed" }],
          },
          {
            id: "hp_method",
            label: "By the method",
            op: "sum",
            of: [{ derived: "hp_typed_part" }, { derived: "hp_fixed_part" }],
          },
          {
            id: "hp_typed_less",
            label: "Typed, taken off",
            op: "multiply",
            of: [{ field: "hp_typed" }, { const: -1 }],
          },
          {
            id: "hp_less_typed",
            label: "Less the typed",
            op: "sum",
            of: [{ derived: "hp_method" }, { derived: "hp_typed_less" }],
          },
          {
            id: "hp_total",
            label: "Hit point maximum",
            op: "sum",
            of: [{ derived: "hp_less_typed" }, { field: "hp_typed" }],
          },
        );
        doc.sheet.live.pools.find((pool: { id: string }) => pool.id === "hp").max = { derived: "hp_total" };
      }),
      "the 5e example, its health typed or fixed",
    );
    const tier = typedElseFixed.combat!.threat!.tiers.find((entry) => entry.id === "cr_3")!;
    const fixed = rulesetSheetBuildSchema.parse({ fields: { level: 4 } });
    const held = holdRulesetSheetHealth(typedElseFixed, fixed, tier);
    const max = (build: RulesetSheetBuild) =>
      readRulesetLive(typedElseFixed, build, {}).pools.find((pool) => pool.key === "hp")!.max;
    assert.equal(max(fixed), 28, "4 levels at 7 each, nothing typed");
    assert.equal(max(held.sheet), 45, held.adjusted.join("; "));
    assert.match(
      held.adjusted.join("\n"),
      /Health 28 was adjusted to fit CR 3's range of 45 to 82 through its Hit points by hand, and is now 45\./,
    );
    // Written with the method that never reads the typed number (a mage on
    // 5e's "Average" stayed at 38 below 45): the method goes back to the ruleset's default, and is said.
    const average = rulesetSheetBuildSchema.parse({ fields: { level: 4, hp_mode: "fixed" } });
    const heldAverage = holdRulesetSheetHealth(typedElseFixed, average, tier);
    assert.equal(max(heldAverage.sheet), 45, heldAverage.adjusted.join("; "));
    assert.equal(heldAverage.sheet.fields.hp_mode, undefined);
    assert.match(
      heldAverage.adjusted.join("\n"),
      /Health 28 was adjusted to fit CR 3's range of 45 to 82 through its Hit points by hand with its Hit points method set back to the ruleset's default, and is now 45\./,
    );
    // A slight build on that method: setting the build back would land health too, but the build is the
    // creature's own and the method is what keeps the typed number out, so only the method goes back.
    const slight = rulesetSheetBuildSchema.parse({ fields: { level: 7, hp_mode: "fixed", hp_build: "slight" } });
    assert.equal(max(slight), 28);
    const heldSlight = holdRulesetSheetHealth(typedElseFixed, slight, tier);
    assert.equal(max(heldSlight.sheet), 45, heldSlight.adjusted.join("; "));
    assert.equal(heldSlight.sheet.fields.hp_build, "slight");
    assert.equal(heldSlight.sheet.fields.hp_mode, undefined);
    // A typed number that counts but runs out of room sets nothing back.
    const roomless = parsedOrThrow(
      variant(JSON.stringify(typedElseFixed), (doc) => {
        doc.sheet.fields.find((one: { id: string }) => one.id === "hp_typed").max = 30;
      }),
      "the typed number capped at 30",
    );
    const capped = holdRulesetSheetHealth(roomless, fixed, tier);
    assert.equal(capped.sheet.fields.hp_mode, undefined);
    assert.equal(capped.sheet.fields.hp_build, undefined);
    assert.doesNotMatch(capped.adjusted.join("\n"), /set back/);
    // The Game Master's own number, where it is inside the band, is the one it gets (invented CR 3 foes sent at 45, 45 and 40 came out at 52, 52 and 32).
    const given = holdRulesetSheetHealth(typedElseFixed, fixed, tier, 60);
    assert.equal(max(given.sheet), 60, given.adjusted.join("; "));
    assert.match(
      given.adjusted.join("\n"),
      /Health 28 was set to the Game Master's 60 through its Hit points by hand\./,
    );
    // One outside the band is held to the band as ever.
    assert.equal(max(holdRulesetSheetHealth(typedElseFixed, fixed, tier, 500).sheet), 45);
  }

  // Strikes bought by one spend wait in hand and may go to ANY striking row, so a round is one spend
  // on a light row and the rest on the heaviest. A weak dagger looks harmless struck three times, and
  // only the mixed round (one dagger, then two greataxe swings) shows what the tier has to hold.
  const duelFight = started({
    definition: fiveE,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [
      {
        id: "duelist",
        name: "Road Duelist",
        tier: "cr_3",
        proposed: {
          tier: "cr_3",
          sheet: {
            abilities: { str: 16, dex: 10 },
            fields: { level: 5, hp_max: 60, ac: 14, attacks_per_action: 3 },
            lists: {
              attacks: [
                { name: "Dagger", ability: "dex", proficient: true, damage: "1d4", damage_type: "piercing" },
                { name: "Greataxe", ability: "str", proficient: true, damage: "1d12", damage_type: "slashing" },
              ],
            },
          },
        },
      },
    ],
  }).rulesetFight!;
  const duelist = who(duelFight.encounter, "duelist");
  const striking = duelist.actions.filter((action) => action.strikes !== undefined);
  assert.deepEqual(
    striking.map((action) => action.label).sort(),
    ["Dagger", "Greataxe"],
    "both of its weapons take strikes out of one hand",
  );
  const average = (action: (typeof striking)[number]) =>
    (action.damage!.count * (action.damage!.sides + 1)) / 2 + action.damage!.flat;
  const heaviest = Math.max(...striking.map(average));
  const cr3 = fiveE.combat!.threat!.tiers.find((entry) => entry.id === "cr_3")!;
  for (const action of striking) {
    const round = average(action) + (action.strikes! - 1) * heaviest;
    assert.ok(
      round <= cr3.damagePerRound[1],
      `"${action.label}" and the rest of its strikes on the heaviest row average ${round}`,
    );
  }

  // An entry that writes two rows (a feature and the counter that tracks its uses) brings both when
  // it is named, or the feature could never be used.
  const effortFight = started({
    definition: fiveE,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [
      {
        id: "veteran",
        name: "Road Veteran",
        tier: "cr_1",
        proposed: {
          tier: "cr_1",
          sheet: { fields: { level: 3, hp_max: 30 }, lists: { features: [{ name: "second effort" }] } },
        },
      },
    ],
  }).rulesetFight!;
  const effortSheet = who(effortFight.encounter, "veteran").sheet!.build;
  assert.deepEqual(
    effortSheet.lists.counters?.map((row) => [row.name, row.max, row._catalog]),
    [["Second Effort", 1, "feats/second-effort"]],
    "the counter came with the feature",
  );
  // A row past its list's limit is not kept, so it brings no counter and is named in no line.
  const features = fiveE.sheet.lists.find((list) => list.id === "features")!;
  const featureLimit = features.maxItems;
  const crowdedFight = started({
    definition: fiveE,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [
      {
        id: "crowded",
        name: "Road Crowd",
        tier: "cr_1",
        proposed: {
          tier: "cr_1",
          sheet: {
            fields: { level: 3, hp_max: 30 },
            lists: {
              features: [
                ...Array.from({ length: featureLimit }, (_, index) => ({ name: `Knack ${index}`, text: "A habit." })),
                { name: "second effort" },
              ],
            },
          },
        },
      },
    ],
  }).rulesetFight!;
  const crowdedSheet = who(crowdedFight.encounter, "crowded").sheet!.build;
  assert.equal(crowdedSheet.lists.features?.length, featureLimit);
  assert.equal(crowdedSheet.lists.counters, undefined, "the feature past the limit brought no counter");
  assert.ok(
    crowdedFight.adjustments.includes(
      `Road Crowd: Only the first ${featureLimit} rows of ${features.label} were kept.`,
    ),
    crowdedFight.adjustments.join("; "),
  );

  // A rider the round counts is shaved like any other amount on it, or a heavy one would leave the
  // round over the cap with the weapon already at its least.
  const venomFight = started({
    definition: fiveE,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [
      {
        id: "stinger",
        name: "Road Stinger",
        tier: "cr_1",
        proposed: {
          tier: "cr_1",
          riders: [{ id: "venom", name: "Venom", on: "hit", oncePer: "turn", amount: { dice: "6d6" } }],
          sheet: {
            abilities: { dex: 10 },
            fields: { level: 3, hp_max: 30, ac: 12 },
            lists: {
              attacks: [{ name: "Dagger", ability: "dex", proficient: true, damage: "1d4", damage_type: "piercing" }],
            },
          },
        },
      },
    ],
  }).rulesetFight!;
  const cr1 = fiveE.combat!.threat!.tiers.find((entry) => entry.id === "cr_1")!;
  const stinger = who(venomFight.encounter, "stinger");
  const dagger = stinger.actions.find((action) => action.label === "Dagger")!;
  const venom = stinger.riders?.find((rider) => rider.label === "Venom");
  assert.ok(venom, "its rider is carried");
  const averageOf = (amount: { count: number; sides: number; flat: number }) =>
    (amount.count * (amount.sides + 1)) / 2 + amount.flat;
  const stingerRound = averageOf(dagger.damage!) + averageOf(venom.amount);
  assert.ok(stingerRound <= cr1.damagePerRound[1], `the dagger and its venom average ${stingerRound}`);
  assert.match(
    venomFight.adjustments.join("\n"),
    /Road Stinger: The damage was scaled down until its best round averages/,
  );

  // A health formula with no single field in it is left as written, and says so.
  const stepped = parsedOrThrow(
    variant(fiveEText, (doc) => {
      doc.sheet.live.pools.find((pool: Record<string, any>) => pool.id === "hp").max = { derived: "proficiency_bonus" };
    }),
    "the 5e draft with health read off a step table",
  );
  const steppedFight = started({
    definition: stepped,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [
      { id: "odd", name: "Odd One", tier: "cr_2", proposed: { tier: "cr_2", sheet: { fields: { level: 5 } } } },
    ],
  }).rulesetFight!;
  assert.match(
    steppedFight.adjustments.join("\n"),
    /Odd One: Health 3 is outside CR 2's range of 27 to 67, and it doesn't come from a single sheet field, so it was left as written\./,
  );

  // And the plain proposal is read and clamped exactly as before.
  const plainFight = started({
    definition: fiveE,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [{ id: "new", name: "Something New", tier: "cr_1", proposed: plainProposal }],
  }).rulesetFight!;
  assert.equal(rulesetCombatant(plainFight.encounter, "new")?.sheet, undefined);
  assert.ok(!plainFight.adjustments.some((line) => /could not be read/.test(line)));
}

// ── An invented enemy keeps only what its ruleset opens to it, and the rest is filled by how it fights ──
{
  /** An invented Sorcerer's proposal, with fields and named spells on top of a plain one. */
  const sorcerer = (fields: Record<string, unknown> = {}, spells: Array<Record<string, unknown>> = []) => ({
    tier: "cr_2",
    sheet: {
      abilities: { cha: 16 },
      fields: {
        class: "Sorcerer",
        level: 5,
        hp_max: 40,
        spellcasting_ability: "cha",
        slots_max_1: 4,
        slots_max_2: 2,
        ...fields,
      },
      lists: { spells },
    },
  });
  /** A spellbook fight against one invented caster, as the route would build it. */
  const fightOf = (proposed: unknown, extra: Partial<RulesetFightOpponent> = {}, seed = 7) =>
    started({
      definition: spellbook,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [{ id: "caster", name: "Road Caster", tier: "cr_2", proposed, ...extra }],
      seed,
    }).rulesetFight!;
  const rowsOf = (fight: ReturnType<typeof fightOf>) => who(fight.encounter, "caster").sheet!.build.lists.spells ?? [];
  const spellsOf = (fight: ReturnType<typeof fightOf>) => rowsOf(fight).map((row) => String(row.name));
  const firstRung = ["Spark Lash", "Warding Word", "Kindle Heart", "Binding Glare", "Hex Counter"];

  // Only what the ruleset opens to a Sorcerer: a Cleric's spell named for it is dropped, and said.
  const named = fightOf(sorcerer({}, [{ name: "Mending Touch" }, { name: "Spark Lash" }]));
  assert.match(
    named.adjustments.join("\n"),
    /Road Caster: "Mending Touch" isn\'t available to a sheet with Class Sorcerer in this ruleset, so it was dropped\./,
  );
  assert.ok(!spellsOf(named).includes("Mending Touch"));
  // A spell it names is one it has ready, without being told so.
  assert.equal(rowsOf(named).find((row) => row.name === "Spark Lash")?.prepared, true);
  // A class the ruleset has never heard of holds it to nothing: what it names, it keeps (an "Orc War-Shaman" lost every spell it was written with).
  const invented = fightOf(sorcerer({ class: "Orc War-Shaman" }, [{ name: "Mending Touch" }, { name: "Spark Lash" }]));
  assert.ok(spellsOf(invented).includes("Mending Touch") && spellsOf(invented).includes("Spark Lash"));
  assert.doesNotMatch(invented.adjustments.join("\n"), /available to a sheet/);
  // Nor does naming no class (laptop party A: a Cult Necromancer lost Chill Touch and Animate Dead).
  const classless = fightOf(sorcerer({ class: "" }, [{ name: "Spark Lash" }]));
  assert.doesNotMatch(classless.adjustments.join("\n"), /available to a sheet/);
  assert.ok(spellsOf(classless).includes("Spark Lash"));

  // The choices it left open are filled: only with its class's spells, only what it can pay for.
  const veteran = { proficiency: "veteran", adjective: "disciplined" } as const;
  const filled = fightOf(sorcerer(), { tactics: veteran });
  const names = spellsOf(filled);
  assert.match(
    filled.adjustments.join("\n"),
    /Road Caster: These entries were added for a veteran, disciplined creature: /,
  );
  assert.equal(names.filter((name) => firstRung.includes(name)).length, 2, `two of its first rung: ${names}`);
  assert.ok(names.includes("Ember Lance"), "its one second-rung spell");
  assert.ok(names.includes("Frost Mote"), "and what it can cast at will");
  assert.ok(!names.includes("Mending Touch"), "never a spell its class does not have");
  assert.ok(
    rowsOf(filled).every((row) => row.prepared === true),
    "and every one of them ready",
  );
  assert.deepEqual(spellsOf(fightOf(sorcerer(), { tactics: veteran })), names, "the same fight fills the same way");
  assert.ok(
    who(filled.encounter, "caster").actions.some((action) => action.label === "Ember Lance"),
    "and the fight offers what was filled in",
  );
  const lowSlots = fightOf(sorcerer({ slots_max_2: 0 }), { tactics: veteran });
  assert.ok(!spellsOf(lowSlots).includes("Ember Lance"), "nothing it could never pay for");
  // What it named counts toward a rung: a novice that named one first-rung spell gets no other.
  const novice = fightOf(sorcerer({}, [{ name: "Spark Lash" }]), {
    tactics: { proficiency: "novice", adjective: "disciplined" },
  });
  assert.deepEqual(
    spellsOf(novice).filter((name) => firstRung.includes(name)),
    ["Spark Lash"],
  );
  // One its writer named as an attack beside the sheet rather than in it is on the sheet all the same
  // (a cult priest's Mace and a druid's Quarterstaff, fought without).
  // A boss, whose sheet is the Game Master's in full, so nothing else fills it in.
  const beside = fightOf(sorcerer(), { attacks: [{ name: "Spark Lash" }, { name: "Rotting Claws" }], boss: true });
  assert.ok(spellsOf(beside).includes("Spark Lash"), `named beside its sheet: ${spellsOf(beside)}`);
  // And an opponent spends its pools as the share of them it is: it has only this fight to spend
  // them in (a druid with four of its smallest pool never spent one).
  const lasher = who(beside.encounter, "caster");
  const onTurn = { ...beside.encounter, turn: beside.encounter.order.indexOf("caster") };
  const lash = priced(spellbook, onTurn, lasher).find((way) => way.option.label === "Spark Lash");
  assert.ok(lash, `Spark Lash is on its menu: ${priced(spellbook, onTurn, lasher).map((way) => way.option.label)}`);
  assert.equal(lash.price, (1 / 4) * (1 + 0.5 / 4), "one of four, the fewer left the dearer");
  // A level it gives itself sets what choosing that class sets, where the sheet left it out (a cleric 4 written with no spellcasting ability cast only cantrips, at a
  // save DC of 10). One entry per level: the class taken second does not set a second class.
  {
    const classed = structuredClone(spellbook);
    classed.catalogs!.push({
      id: "classes",
      label: "Classes",
      feeds: ["spells"],
      entries: [
        {
          id: "sorcerer",
          label: "Sorcerer",
          exclusive: "first_class",
          grants: { sets: { level: 1, class: "Sorcerer", spellcasting_ability: "cha" } },
        },
        {
          id: "sorcerer-second",
          label: "Sorcerer (second class)",
          exclusive: "second_class",
          grants: { sets: { level: 1, spellcasting_ability: "int" } },
        },
      ],
    } as never);
    const caster = started({
      definition: classed,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [
        {
          id: "caster",
          name: "Cult Adept",
          tier: "cr_2",
          proposed: { tier: "cr_2", sheet: { fields: { level: 4 }, lists: { spells: [{ name: "Spark Lash" }] } } },
        },
      ],
    }).rulesetFight!;
    const adept = who(caster.encounter, "caster");
    assert.equal(adept.sheet!.build.fields.spellcasting_ability, "cha", caster.adjustments.join("; "));
    assert.equal(adept.sheet!.build.fields.class, "Sorcerer");
    assert.ok(
      caster.adjustments.includes('Cult Adept: "Class", "Spellcasting ability" set as Sorcerer sets them.'),
      caster.adjustments.join("; "),
    );
  }

  // Temperament and competence tilt the draw, over many fights.
  /** How often each kind of first-rung spell is filled in over sixty fights, for one temperament. */
  const tally = (tactics: { proficiency: CombatTactics["proficiency"]; adjective: CombatTactics["adjective"] }) => {
    const out = { support: 0, harm: 0, meta: 0, picks: 0 };
    for (let seed = 1; seed <= 60; seed++) {
      const picked = spellsOf(fightOf(sorcerer(), { tactics }, seed)).filter((name) => firstRung.includes(name));
      out.picks += picked.length;
      out.support += picked.filter((name) => name === "Warding Word" || name === "Kindle Heart").length;
      out.harm += picked.filter((name) => name === "Spark Lash").length;
      out.meta += picked.filter((name) => name === "Hex Counter").length;
    }
    return out;
  };
  const protective = tally({ proficiency: "veteran", adjective: "protective" });
  const reckless = tally({ proficiency: "veteran", adjective: "reckless" });
  // Margins, not a bare "more": without any leaning the two come out level, and luck alone must not pass.
  assert.ok(
    protective.support >= 1.4 * reckless.support,
    `protective ${protective.support}, reckless ${reckless.support}`,
  );
  assert.ok(reckless.harm >= 3 * protective.harm, `reckless ${reckless.harm}, protective ${protective.harm}`);
  const master = tally({ proficiency: "master", adjective: "disciplined" });
  const green = tally({ proficiency: "novice", adjective: "disciplined" });
  assert.ok(
    master.meta / master.picks >= (2 * green.meta) / green.picks,
    `a master carries what bends the turn more often: ${master.meta}/${master.picks} against ${green.meta}/${green.picks}`,
  );

  // A boss is the Game Master's to write in full: the Cleric's spell stays, and nothing is filled in.
  const boss = fightOf(sorcerer({}, [{ name: "Mending Touch" }]), { boss: true, tactics: veteran });
  assert.deepEqual(spellsOf(boss), ["Mending Touch"]);
  assert.ok(!boss.adjustments.some((line) => /Filled in|not open/.test(line)), boss.adjustments.join("; "));
}

// ── A list closed to invented opponents (`invented: false`): never theirs, boss or not; a written sheet keeps it ──
{
  /** The 5e draft whose spells source says `invented`, as a ruleset file writes it. */
  const withInvented = (invented: unknown) =>
    variant(fiveEText, (doc) => {
      doc.combat.abilities.find((source: Record<string, any>) => source.list === "spells").invented = invented;
    });
  assert.equal(issuesOf(withInvented(false)), "", "an ability source may say invented: false");
  assert.match(issuesOf(withInvented(true)), /invented/, "and only false: true is what it already is");

  // An Engine before 1.874 would refuse the key, so a ruleset that writes it declares 1.874.
  assert.equal(getCapabilityPackageInstallIssue(manifest(873), variant(fiveEText)), null);
  assert.match(
    getCapabilityPackageInstallIssue(manifest(873), withInvented(false)) ?? "",
    /requires schemaVersion 2 and capabilityApi 1\.874 or newer/,
  );
  assert.equal(getCapabilityPackageInstallIssue(manifest(874), withInvented(false)), null);

  // Extra targets spaced out (`targetsPerCostStepsEvery`): the same minor.
  const withTargetsEvery = variant(fiveEText, (doc) => {
    doc.catalogs.push({
      id: "every",
      label: "Every",
      feeds: ["spells"],
      entries: [
        {
          id: "hold",
          label: "Hold",
          rows: [{ list: "spells", values: { name: "Hold", level: 1, prepared: true } }],
          mechanics: {
            kind: "debuff",
            targetCount: 1,
            targetsPerCostStep: 1,
            targetsPerCostStepsEvery: 2,
            cost: [{ pool: "slots_1", amount: 1 }],
          },
        },
      ],
    });
  });
  assert.equal(issuesOf(withTargetsEvery), "", "extra targets may be spaced out");
  assert.match(
    getCapabilityPackageInstallIssue(manifest(873), withTargetsEvery) ?? "",
    /requires schemaVersion 2 and capabilityApi 1\.874 or newer/,
  );
  assert.equal(getCapabilityPackageInstallIssue(manifest(874), withTargetsEvery), null);

  const closed = structuredClone(spellbook);
  closed.combat!.abilities!.find((source) => source.list === "spells")!.invented = false;
  const catalogs: RulesetCatalogEntriesById = {
    ...Object.fromEntries((closed.catalogs ?? []).map((catalog) => [catalog.id, catalog.entries ?? []])),
    ...fightCatalogs(closed),
  };

  // Boss rows dropped: the helper empties the list and says so in one sentence.
  const proposedSheet = build({
    fields: { class: "Sorcerer", level: 5 },
    lists: {
      spells: [
        { name: "Spark Lash", level: 1, prepared: true, _catalog: "spells/spark-lash" },
        { name: "Ember Lance", level: 2, prepared: true, _catalog: "spells/ember-lance" },
      ],
      attacks: [{ name: "Dagger", ability: "dex", proficient: true, damage: "1d4", damage_type: "piercing" }],
    },
  });
  const dropped = dropRulesetUninventedLists(closed, proposedSheet);
  assert.deepEqual(dropped.sheet.lists.spells ?? [], []);
  assert.equal(dropped.sheet.lists.attacks?.length, 1, "a list the ruleset leaves open is untouched");
  assert.deepEqual(dropped.adjusted, [
    `"Spark Lash", "Ember Lance" aren't available to made-up opponents in this ruleset, so they were dropped.`,
  ]);
  assert.deepEqual(dropRulesetUninventedLists(spellbook, proposedSheet).adjusted, [], "an open list keeps its rows");

  // Non-boss gets nothing filled in: the choices a closed list leaves are not choices.
  const veteran = { proficiency: "veteran", adjective: "disciplined" } as const;
  const refilled = fillRulesetSheetChoices(closed, dropped.sheet, catalogs, veteran, "choices:7:caster");
  assert.deepEqual(refilled.sheet.lists.spells ?? [], [], refilled.adjusted.join("; "));

  // The director drops them for a boss and for anything else alike.
  const invent = (boss: boolean) =>
    started({
      definition: closed,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [
        {
          id: "caster",
          name: "Road Caster",
          tier: "cr_2",
          boss,
          tactics: veteran,
          proposed: {
            tier: "cr_2",
            sheet: {
              abilities: { cha: 16 },
              fields: { class: "Sorcerer", level: 5, hp_max: 40, spellcasting_ability: "cha", slots_max_1: 4 },
              lists: { spells: [{ name: "Spark Lash" }, { name: "Mending Touch" }] },
            },
          },
        },
      ],
    }).rulesetFight!;
  for (const boss of [false, true]) {
    const fight = invent(boss);
    const caster = who(fight.encounter, "caster");
    assert.deepEqual(caster.sheet!.build.lists.spells ?? [], [], `boss ${boss}: ${fight.adjustments.join("; ")}`);
    assert.ok(
      !caster.actions.some((action) => ["Spark Lash", "Mending Touch"].includes(action.label)),
      `boss ${boss}: nothing of the closed list is cast`,
    );
    assert.ok(
      fight.adjustments.includes(
        `Road Caster: "Spark Lash", "Mending Touch" aren't available to made-up opponents in this ruleset, so they were dropped.`,
      ),
      fight.adjustments.join("; "),
    );
    assert.ok(!fight.adjustments.some((line) => /Filled in/.test(line)), fight.adjustments.join("; "));
  }

  // One with no sheet does not answer with a reaction off the closed list either, in plain numbers or
  // only a tier, and is said to have had it dropped; without the key it casts it once, as before.
  const plainNumbers = {
    tier: "cr_1",
    health: 20,
    defense: 12,
    initiativeModifier: 1,
    actions: [{ id: "jab", name: "Jab", budget: "action", toHit: 4, damage: { dice: "1d6", type: "piercing" } }],
  };
  const sheetless = (
    definition: RulesetDefinition,
    attacks: RulesetFightOpponent["attacks"],
    proposed?: unknown,
    more: Partial<RulesetFightOpponent> = {},
  ) =>
    started({
      definition,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [{ id: "mage", name: "Cult Mage", tier: "cr_1", attacks, ...(proposed ? { proposed } : {}), ...more }],
    }).rulesetFight!;
  for (const proposed of [plainNumbers, undefined]) {
    const reaction = [{ name: "Hex Counter", reaction: "counter" as const }];
    const shut = sheetless(closed, reaction, proposed);
    const mage = who(shut.encounter, "mage");
    assert.ok(
      !mage.actions.some((action) => action.label === "Hex Counter"),
      `no answer off the closed list: ${mage.actions.map((action) => action.label)}`,
    );
    assert.ok(
      shut.adjustments.includes(
        `Cult Mage: "Hex Counter" isn't available to made-up opponents in this ruleset, so it was dropped.`,
      ),
      shut.adjustments.join("; "),
    );
    assert.ok(!shut.adjustments.some((line) => /is this ruleset's own|no reaction called/.test(line)));
    const open = who(sheetless(spellbook, reaction, proposed).encounter, "mage");
    assert.ok(
      open.actions.some((action) => action.label === "Hex Counter"),
      "the open ruleset still answers",
    );
    // A reaction an open list holds too answers from there: a row of its own entry on an open list,
    // or another catalog's entry of the same name on one.
    const alsoOpen = structuredClone(closed);
    const hex = alsoOpen
      .catalogs!.find((catalog) => catalog.id === "spells")!
      .entries!.find((entry) => entry.id === "hex-counter")!;
    hex.rows = [...hex.rows!, { list: "features", values: { name: "Hex Counter" } }];
    const elsewhere = structuredClone(closed);
    const hexAgain = structuredClone(hex);
    hexAgain.id = "hex-counter-gift";
    hexAgain.rows = [{ list: "features", values: { name: "Hex Counter" } }];
    elsewhere.catalogs!.push({ id: "gifts", label: "Gifts", feeds: ["features"], entries: [hexAgain] } as never);
    for (const [label, definition] of [
      ["its own row", alsoOpen],
      ["another catalog", elsewhere],
    ] as const) {
      const answered = sheetless(definition, reaction, proposed);
      assert.ok(
        who(answered.encounter, "mage").actions.some((action) => action.label === "Hex Counter"),
        `${label}: ${answered.adjustments.join("; ")}`,
      );
      assert.ok(
        !answered.adjustments.some((line) => /available to made-up opponents/.test(line)),
        `${label}: ${answered.adjustments.join("; ")}`,
      );
    }
  }

  // An unpaid reaction frees the only row. Its replacement must pass the same payment check.
  {
    const limited = structuredClone(spellbook);
    limited.sheet.lists.find((list) => list.id === "spells")!.maxItems = 1;
    const entries = limited.catalogs!.find((catalog) => catalog.id === "spells")!.entries!;
    const hex = entries.find((entry) => entry.id === "hex-counter")!;
    const ward = structuredClone(hex);
    ward.id = "ward";
    ward.label = "Ward";
    ward.rows![0]!.values.name = ward.label;
    entries.push(ward);
    const attacks = [hex, ward].map(({ label }) => ({ name: label, reaction: "counter" as const }));
    for (const [slots, level] of [
      [0, 1],
      [1, 1],
      [1, 2],
    ] as const) {
      // The first reaction needs two charges or a higher slot. One lower slot can pay only for Ward.
      hex.mechanics!.cost![0]!.amount = level === 1 ? 2 : 1;
      hex.mechanics!.cost![0]!.pool = level === 1 ? "slots_1" : "slots_2";
      hex.rows![0]!.values.level = level;
      const sheet = { fields: { class: "Sorcerer", level: 5, spellcasting_ability: "int", slots_max_1: slots } };
      const result = sheetless(limited, attacks, { tier: "cr_1", sheet }, { boss: true });
      const mage = who(result.encounter, "mage");
      const rows = mage.sheet!.build.lists.spells?.map((row) => row.name) ?? [];
      assert.deepEqual(rows, slots ? ["Ward"] : [], result.adjustments.join("; "));
      for (const { name } of attacks) {
        const actions = mage.actions.filter((action) => action.label === name);
        assert.equal(actions.length, 1, name);
        assert.equal(!!actions[0]!.innate, !rows.includes(name), name);
        assert.ok(planRulesetCombatCost(limited, mage, actions[0]!), name);
      }
    }

    // The slot family is unavailable, but this ruleset lets a different group pay for Ward.
    ward.mechanics!.cost![0]!.pool = "slots";
    limited.sheet.live.pools.push({
      id: "focus",
      label: "Focus",
      group: "discipline",
      pays: ["slots"],
      max: { const: 1 },
      start: "full",
      allowTemp: false,
    });
    const sheet = { fields: { class: "Fighter", level: 1, spellcasting_ability: "none", slots_max_1: 0 } };
    const result = sheetless(limited, [{ name: "Ward", reaction: "counter" }], { tier: "cr_1", sheet }, { boss: true });
    const mage = who(result.encounter, "mage");
    const actions = mage.actions.filter((action) => action.label === "Ward");
    assert.deepEqual(
      mage.sheet!.build.lists.spells?.map((row) => row.name),
      ["Ward"],
      result.adjustments.join("; "),
    );
    assert.equal(actions.length, 1);
    assert.ok(!actions[0]!.innate);
    assert.equal(planRulesetCombatCost(limited, mage, actions[0]!), null);
    assert.equal(planRulesetCombatCost(limited, mage, actions[0]!, "focus")?.cost[0]?.pool, "focus");
    assert.deepEqual(rulesetPaymentPools(limited, mage, actions[0]!), ["focus"]);

    // Two entries that can only spend Focus still count toward the caster's limit.
    limited.sheet.lists.find((list) => list.id === "spells")!.maxItems = 2;
    hex.mechanics!.cost![0]!.pool = "slots";
    const pair = sheetless(limited, attacks, { tier: "cr_1", sheet }, { boss: true });
    const build = who(pair.encounter, "mage").sheet!.build;
    assert.equal(build.lists.spells?.length, 2);
    assert.equal(capRulesetCasterSheet(limited, build, fightCatalogs(limited), 1).sheet.lists.spells?.length, 1);
  }

  // The spell cap can remove a paid reaction after placement. Keep its one-use fallback.
  {
    const crowded = structuredClone(spellbook);
    const entries = crowded.catalogs!.find((catalog) => catalog.id === "spells")!.entries!;
    const spark = entries.find((entry) => entry.id === "spark-lash")!;
    const spells = Array.from({ length: 6 }, (_, index) => {
      const copy = structuredClone(spark);
      copy.id = `spark-${index}`;
      copy.label = `Spark ${index}`;
      copy.rows![0]!.values.name = copy.label;
      entries.push(copy);
      return { name: copy.label, prepared: true };
    });
    const sheet = {
      fields: { class: "Sorcerer", level: 5, spellcasting_ability: "cha", slots_max_1: 1 },
      lists: { spells },
    };
    const result = sheetless(
      crowded,
      [{ name: "Hex Counter", reaction: "counter" }],
      { tier: "cr_1", sheet },
      { boss: true },
    );
    const mage = who(result.encounter, "mage");
    assert.equal(mage.sheet!.build.lists.spells?.length, 6, result.adjustments.join("; "));
    assert.ok(!mage.sheet!.build.lists.spells?.some((row) => row.name === "Hex Counter"));
    assert.ok(
      mage.actions.some((one) => one.label === "Hex Counter" && one.innate),
      result.adjustments.join("; "),
    );
  }

  // A closed spell can also be present as a damaging numeric action or inside a sequence.
  {
    const lash = { ...plainNumbers.actions[0], id: "lash", name: "Spark Lash" };
    const attacks = [{ name: "Jab" }, { name: "Spark Lash", spell: true }];
    const combo = {
      id: "combo",
      name: "Combo",
      budget: "action",
      sequence: [{ action: "lash" }, { action: "jab", ifHit: 0 }],
    };
    // A proposed sheet and its numeric strikes can both name the spell, even without an attack hint.
    const written = { tier: "cr_1", sheet: proposedSheet, actions: [...plainNumbers.actions, lash, combo] };
    for (const hints of [undefined, attacks]) {
      for (const boss of [false, true]) {
        const result = sheetless(closed, hints, written, { boss });
        const mage = who(result.encounter, "mage");
        assert.ok(mage.sheet, "the caster keeps its sheet");
        assert.deepEqual(mage.sheet.build.lists.spells ?? [], []);
        const names = mage.actions.map((action) => action.label);
        assert.ok(names.includes("Jab") && !names.includes("Spark Lash") && !names.includes("Combo"), names.join(", "));
        assert.equal(
          result.adjustments.filter((line) => line.includes('"Spark Lash"') && line.includes("available to")).length,
          1,
        );
      }
    }
    const ranked = { ...written, actions: [{ ...lash, name: "Spark Lash (Rank 1)" }] };
    const rankHints = [{ name: "Spark Lash (Rank 1)", spell: true }];
    const withoutSheet = sheetless(closed, rankHints, plainNumbers);
    assert.deepEqual(
      withoutSheet.adjustments.filter((line) => line.includes("available to")),
      [`Cult Mage: "Spark Lash (Rank 1)" isn't available to made-up opponents in this ruleset, so it was dropped.`],
    );
    const withSheet = sheetless(closed, rankHints, ranked);
    assert.equal(
      withSheet.adjustments.filter((line) => line.includes("available to")).length,
      1,
      withSheet.adjustments.join("; "),
    );
    const filtered = who(withSheet.encounter, "mage");
    assert.ok(filtered.sheet && filtered.actions.some((action) => action.label === "Dagger"));
    assert.ok(!filtered.actions.some((action) => action.label.startsWith("Spark Lash")));
    for (const proposal of [
      { actions: [...plainNumbers.actions, lash, combo] },
      { actions: [lash, combo] },
      { actions: [lash] },
      { actions: [lash], spellcasting: { spells: [{ entry: "spells/spark-lash" }] } },
      { actions: [...plainNumbers.actions, { ...lash, name: "Spark Lash (Rank 1)" }] },
    ]) {
      const result = sheetless(closed, attacks, { ...plainNumbers, ...proposal });
      const names = who(result.encounter, "mage").actions.map((action) => action.label);
      assert.ok(names.includes("Jab"), names.join(", "));
      assert.ok(!names.some((name) => name.startsWith("Spark Lash") || name === "Combo"), names.join(", "));
      const dropped = proposal.actions.some((one) => one.name === "Spark Lash (Rank 1)")
        ? '"Spark Lash", "Spark Lash (Rank 1)" aren\'t available to made-up opponents in this ruleset, so they were'
        : '"Spark Lash" isn\'t available to made-up opponents in this ruleset, so it was';
      assert.deepEqual(
        result.adjustments.filter((line) => line.includes("available to made-up opponents")),
        [`Cult Mage: ${dropped} dropped.`],
      );
    }
  }

  // A named weapon remains a strike even when a spell with the same label would be dropped.
  {
    const lash = { ...plainNumbers.actions[0], id: "lash", name: "Spark Lash" };
    const numeric = { ...plainNumbers, actions: [...plainNumbers.actions, lash] };
    const written = { tier: "cr_1", sheet: build({ fields: proposedSheet.fields }), actions: numeric.actions };
    for (const proposed of [numeric, written]) {
      const dropped = sheetless(closed, undefined, proposed);
      assert.ok(!who(dropped.encounter, "mage").actions.some((action) => action.label === lash.name));
      assert.equal(
        dropped.adjustments.filter((line) => line.includes('"Spark Lash" isn\'t available')).length,
        1,
        dropped.adjustments.join("; "),
      );
    }
    for (const name of [lash.name, "Spark Lash (Fire)"]) {
      const weapon = { name };
      const spell = { name, spell: true, area: true, description: "A cone of lightning", legendary: 1 };
      for (const proposed of [
        undefined,
        { ...written, actions: [{ ...lash, name }] },
        { ...numeric, actions: [{ ...lash, name }] },
      ]) {
        const armed = sheetless(closed, [weapon], proposed);
        assert.ok(who(armed.encounter, "mage").actions.some((action) => action.label === name));
        assert.ok(!armed.adjustments.some((line) => line.includes("available to")), armed.adjustments.join("; "));
        const mixed = sheetless(closed, [spell, weapon], proposed);
        assert.equal(who(mixed.encounter, "mage").actions.filter((action) => action.label === name).length, 1);
        assert.equal(
          mixed.adjustments.filter((line) => line.includes("available to")).length,
          1,
          mixed.adjustments.join("; "),
        );
        assert.ok(
          !mixed.adjustments.some((line) => line.includes("breath or area attack")),
          mixed.adjustments.join("; "),
        );
      }
      const boss = sheetless(
        closed,
        [spell, { name: "Jab" }],
        { ...written, actions: [{ ...lash, name }] },
        { boss: true, points: 2, tier: "cr_3" },
      );
      const names = who(boss.encounter, "mage").actions.map((action) => action.label);
      assert.ok(
        names.some((label) => label.includes("Jab")) && !names.some((label) => label.includes(lash.name)),
        [names.join(", "), ...boss.adjustments].join(" | "),
      );
    }
  }

  // A suffix can be part of a name in its own right. Only the fire spell is closed.
  {
    const bolts = structuredClone(closed);
    const fire = bolts
      .catalogs!.find((catalog) => catalog.id === "spells")!
      .entries!.find((entry) => entry.id === "spark-lash")!;
    fire.label = "Bolt (Fire)";
    fire.rows![0]!.values.name = fire.label;
    const crossbow = { ...plainNumbers.actions[0], name: "Bolt (Crossbow)" };
    const attacks = [{ name: crossbow.name }, { name: fire.label, spell: true }];
    for (const proposed of [
      undefined,
      { ...plainNumbers, actions: [crossbow, { ...crossbow, id: "fire", name: fire.label }] },
      { tier: "cr_1", sheet: proposedSheet, actions: [crossbow, { ...crossbow, id: "fire", name: fire.label }] },
    ]) {
      const result = sheetless(bolts, attacks, proposed);
      const names = who(result.encounter, "mage").actions.map((action) => action.label);
      assert.ok(names.includes(crossbow.name) && !names.includes(fire.label), names.join(", "));
    }
    fire.label = "Bolt";
    fire.rows![0]!.values.name = fire.label;
    const numeric = { ...plainNumbers, actions: [crossbow] };
    const hinted = sheetless(bolts, [{ name: crossbow.name }], numeric);
    assert.ok(who(hinted.encounter, "mage").actions.some((action) => action.label === crossbow.name));
    const ambiguous = sheetless(bolts, undefined, numeric);
    assert.ok(!who(ambiguous.encounter, "mage").actions.some((action) => action.label === crossbow.name));
    assert.ok(ambiguous.adjustments.some((line) => line.includes('"Bolt (Crossbow)" isn\'t available')));
  }

  // A failed parse and an action removed by budget validation both need a usable tier strike.
  {
    const lash = { ...plainNumbers.actions[0], id: "lash", name: "Spark Lash" };
    const attacks = [{ name: "Jab" }, { name: lash.name, spell: true }];
    for (const proposed of [
      {},
      { ...plainNumbers, actions: [lash, { ...plainNumbers.actions[0], budget: "unknown" }] },
    ]) {
      const result = sheetless(closed, attacks, proposed);
      const names = who(result.encounter, "mage").actions.map((action) => action.label);
      assert.ok(names.includes("Jab") && !names.includes(lash.name), names.join(", "));
      assert.ok(result.adjustments.some((line) => line.includes('"Spark Lash" isn\'t available')));
      assert.equal(
        result.adjustments.filter((line) => line.includes("could not be read")).length,
        "actions" in proposed ? 0 : 1,
      );
    }
    const open = sheetless(spellbook, attacks, {});
    assert.ok(open.adjustments.some((line) => line.includes("given a sheet for Spark Lash")));
    assert.equal(open.adjustments.filter((line) => line.includes("could not be read")).length, 1);

    // Actions limited to a form, a target condition or another creature's turn do not replace a strike.
    const sighted = structuredClone(closed);
    sighted.combat!.senses = [{ id: "blindsight", label: "Blindsight", blind: true }];
    const parry = { id: "strike", name: "Parry", budget: "reaction", reaction: { on: "aimed", cancels: true } };
    const claws = { ...lash, id: "claws", name: "Claws" };
    const traits = { speed: 45, immune: ["fire"], resist: ["cold"], vulnerable: ["acid"], senses: { blindsight: 15 } };
    for (const extra of [
      { actions: [lash, { ...claws, inShape: ["creatures/wolf"] }] },
      { actions: [lash, { ...claws, whileFlying: true }] },
      { actions: [lash, { ...claws, dyingOnly: true }] },
      { actions: [lash, { ...claws, actions: 2 }] },
      { actions: [lash, { ...claws, targetHolds: { fromSelf: ["grappled"] } }] },
      { actions: [lash, { id: "evade", name: "Evade", budget: "bonus", standard: { actions: ["hide"] } }] },
      // The clamp drops a strike written after the last action the tier allows.
      {
        actions: [
          lash,
          ...Array.from({ length: RULESET_CLAMP_MAX_ACTIONS }, (_, i) => ({ ...parry, id: `parry_${i}` })),
          claws,
        ],
      },
      { actions: [lash] },
      { actions: [lash, parry] },
      { actions: [lash, { ...lash, id: "swipe", name: "Swipe", signature: { cost: 1 } }], signaturePoints: 1 },
      { actions: [lash, { ...lash, id: "quake", name: "Quake", lair: true }], lairInitiative: 20 },
    ]) {
      const result = sheetless(sighted, attacks, { ...plainNumbers, ...traits, ...extra }, { tier: "cr_3" });
      const mage = who(result.encounter, "mage");
      const turn = { ...result.encounter, turn: result.encounter.order.indexOf("mage") };
      const options = priced(sighted, turn, mage).map((way) => way.option.label);
      assert.ok(options.includes("Jab") && !options.includes(lash.name), options.join(", "));
      assert.equal(new Set(mage.actions.map((action) => action.id)).size, mage.actions.length);
      const kept = extra.actions[1];
      if (kept)
        assert.ok(
          mage.actions.some((action) => action.label === kept.name),
          result.adjustments.join("; "),
        );
      assert.equal(mage.speed, traits.speed);
      assert.deepEqual(mage.block?.immune, traits.immune);
      assert.deepEqual(mage.block?.resist, traits.resist);
      assert.deepEqual(mage.block?.vulnerable, traits.vulnerable);
      assert.deepEqual(mage.block?.senses, traits.senses);
    }
    for (const extra of [
      { actions: [lash, parry], mountCarries: { weight: 200 } },
      { actions: [lash, parry, { ...lash, id: "kick", name: "Kick" }] },
    ]) {
      const result = sheetless(closed, attacks, { ...plainNumbers, ...extra });
      const names = who(result.encounter, "mage").actions.map((action) => action.label);
      assert.ok(names.includes("Parry") && !names.includes("Jab"), names.join(", "));
      if (!("mountCarries" in extra)) assert.ok(names.includes("Kick"));
    }
    // A strike allowed in its own shape, or while flying when it can only fly, is usable already.
    for (const extra of [
      { actions: [lash, { ...claws, inShape: ["own", "creatures/wolf"] }] },
      { actions: [lash, { ...claws, whileFlying: true }], speed: 0, speeds: { fly: 30 } },
      { actions: [lash, { ...claws, whileFlying: true }], speed: 30, speeds: { fly: 30 }, hover: true },
    ]) {
      const { encounter } = sheetless(closed, attacks, { ...plainNumbers, ...extra });
      const turn = { ...encounter, turn: encounter.order.indexOf("mage") };
      const options = priced(closed, turn, who(encounter, "mage")).map((way) => way.option.label);
      assert.ok(options.includes("Claws") && !options.includes("Jab"), options.join(", "));
    }

    // A board gives a teleport somewhere to go. Off the board a pure teleport needs a strike beside it.
    const blink = { id: "blink", name: "Blink", budget: "action", teleport: { distance: 30 } };
    for (const positioned of [false, true]) {
      const proposed = { ...plainNumbers, actions: [lash, blink] };
      const { encounter } = started({
        definition: closed,
        cards: [card("Brenna", fighterBuild())],
        party: [{ id: "brenna", name: "Brenna" }],
        enemies: [{ id: "mage", name: "Cult Mage", tier: "cr_1", attacks, proposed }],
        positioned,
      }).rulesetFight!;
      const mage = who(encounter, "mage");
      const turn = { ...encounter, turn: encounter.order.indexOf("mage") };
      const options = priced(closed, turn, mage).map((way) => way.option.label);
      assert.equal(options.includes("Jab"), !positioned, options.join(", "));
      if (positioned) assert.ok(options.includes("Blink"), options.join(", "));
    }

    // A shape change needs a playable form, whether named directly or found in the bestiary.
    const shifting = structuredClone(closed);
    shifting.sheet.live.conditions.push({ id: "wild_shaped", label: "Wild Shape" });
    shifting.combat!.conditions!.push({ condition: "wild_shaped", effects: [], shape: {} });
    const applies = [{ condition: "wild_shaped", duration: { rounds: 2 } }];
    const beast = bestiariesOf(shifting).creatures!.find((entry) => entry.id === "cinder-hound")!;
    beast.creature!.speeds = { fly: 30 };
    const from = { catalog: "creatures", filters: { kind: "Beast" } };
    const into = ["creatures/nobody"];
    for (const [forms, available] of [
      [{ into }, false],
      [{ into, from: { catalog: "absent" } }, false],
      [{ into, from, without: [{ speed: "fly" }] }, false],
      [{ into, from }, true],
      [{ into: ["creatures/cinder-hound"] }, true],
    ] as const) {
      const shift = { id: "shift", name: "Change Shape", budget: "action", self: true, forms, applies };
      const { encounter, adjustments } = sheetless(shifting, attacks, { ...plainNumbers, actions: [lash, shift] });
      assert.ok(!adjustments.some((line) => line.includes("could not be read")), adjustments.join("; "));
      const turn = { ...encounter, turn: encounter.order.indexOf("mage") };
      const options = priced(shifting, turn, who(encounter, "mage")).map((way) => way.option);
      const change = options.find((option) => option.label === shift.name);
      assert.equal(!!change, available, JSON.stringify(forms));
      assert.equal(
        options.some((option) => option.label === "Jab"),
        !available,
        JSON.stringify(forms),
      );
      if (change) {
        const taken = applyRulesetCombatChoice(
          shifting,
          turn,
          {
            actorId: "mage",
            optionId: change.id,
            targetIds: ["mage"],
            mode: "form-creatures-cinder-hound",
          },
          dice(10),
        );
        assert.equal(who(taken.state, "mage").shape?.name, beast.label, JSON.stringify(taken.events));
      }
    }
    // A choice of forms alone does nothing without a condition that applies the form.
    const emptyShift = {
      id: "shift",
      name: "Change Shape",
      budget: "action",
      self: true,
      forms: { into: ["creatures/cinder-hound"] },
    };
    const noEffect = sheetless(shifting, attacks, { ...plainNumbers, actions: [lash, emptyShift] });
    assert.ok(who(noEffect.encounter, "mage").actions.some((one) => one.label === "Jab"));

    // The summon stays available for later, but can replace a strike only where it can be used.
    const hound = { creature: "creatures/cinder-hound", count: { flat: 1 } };
    const indoor = { indoors: true };
    for (const { environment, time, onlyWhere, available } of [
      { environment: undefined, onlyWhere: indoor, available: false },
      { environment: "forest", onlyWhere: indoor, available: false },
      { environment: "cave", onlyWhere: indoor, available: true },
      { environment: "forest", time: "noon", onlyWhere: { notLight: ["sunlight"] }, available: false },
      { environment: "forest", time: "night", onlyWhere: { notLight: ["sunlight"] }, available: true },
    ]) {
      for (const calls of [
        { ...hound, onlyWhere },
        {
          options: [
            { ...hound, onlyWhere, label: "Hound" },
            { ...hound, onlyWhere, label: "Pack", count: { flat: 2 } },
          ],
        },
      ]) {
        const summon = { id: "call", name: "Call Hounds", budget: "action", calls };
        const proposed = { ...plainNumbers, actions: [lash, summon] };
        const { encounter } = started({
          definition: closed,
          cards: [card("Brenna", fighterBuild())],
          party: [{ id: "brenna", name: "Brenna" }],
          enemies: [{ id: "mage", name: "Cult Mage", tier: "cr_1", attacks, proposed }],
          positioned: !!environment,
          environment,
          time,
        }).rulesetFight!;
        const mage = who(encounter, "mage");
        const turn = { ...encounter, turn: encounter.order.indexOf("mage") };
        const options = priced(closed, turn, mage).map((way) => way.option.label);
        assert.ok(
          mage.actions.some((action) => action.label === summon.name),
          options.join(", "),
        );
        assert.equal(options.includes("Jab"), !available, options.join(", "));
      }
    }

    // A missing creature cannot be called. At least one real choice must also fit the location.
    const missing = { creature: "creatures/nobody", count: { flat: 1 } };
    const outdoors = { ...hound, onlyWhere: { outdoors: true } };
    const indoors = { ...hound, onlyWhere: indoor };
    for (const [calls, available] of [
      [missing, false],
      [{ options: [missing, indoors] }, false],
      [{ options: [missing, indoors, outdoors] }, true],
      [{ options: [missing, hound] }, true],
      [{ options: [{ from: { catalog: "absent" }, count: { flat: 1 } }] }, false],
      [{ options: [{ from: { catalog: "creatures" }, count: { flat: 1 } }] }, true],
    ] as const) {
      const summon = { id: "call", name: "Call Hounds", budget: "action", calls };
      const { encounter, adjustments } = sheetless(closed, attacks, { ...plainNumbers, actions: [lash, summon] });
      assert.ok(!adjustments.some((line) => line.includes("could not be read")), adjustments.join("; "));
      const turn = { ...encounter, turn: encounter.order.indexOf("mage") };
      const options = priced(closed, turn, who(encounter, "mage")).map((way) => way.option);
      assert.equal(
        options.some((one) => one.label === "Jab"),
        !available,
        JSON.stringify(calls),
      );
      if ("options" in calls)
        assert.equal(
          options.some((one) => one.label === summon.name),
          available,
        );
    }

    // A numeric block pays zero steps. An unresolved fixed call leaves the strike itself usable.
    const stepped = { ...hound, fromStep: 1 };
    const call = { id: "call", name: "Call Hounds", budget: "action" };
    for (const [action, needsStrike] of [
      [{ ...call, calls: { options: [stepped, { ...hound, fromStep: 2 }] } }, true],
      [{ ...call, calls: { options: [stepped, indoors] } }, true],
      [{ ...call, calls: { options: [stepped, outdoors] } }, false],
      [{ ...claws, calls: missing }, false],
      [{ ...claws, calls: indoors }, true],
      [{ ...claws, calls: { options: [missing, indoors] } }, true],
    ] as const) {
      const { encounter, adjustments } = sheetless(closed, attacks, { ...plainNumbers, actions: [lash, action] });
      assert.ok(!adjustments.some((line) => line.includes("could not be read")), adjustments.join("; "));
      const turn = { ...encounter, turn: encounter.order.indexOf("mage") };
      const options = priced(closed, turn, who(encounter, "mage")).map((way) => way.option.label);
      assert.equal(options.includes("Jab"), needsStrike, JSON.stringify(action));
      if (!needsStrike) assert.ok(options.includes(action.name), options.join(", "));
    }

    // An empty action cannot suppress a strike. Its other effects can survive the clamp.
    const heal = { id: "mend", name: "Mend", budget: "action", heal: { flat: 3 }, targets: "ally" };
    const root = { condition: "restrained", duration: { rounds: 1 } };
    const mark = { id: "mark", name: "Mark", budget: "action", toHit: 4, applies: [{ ...root, condition: "unknown" }] };
    const reapply = { ...mark, applies: [{ ...root, duration: { rounds: 1, remainingOf: root.condition } }] };
    for (const [action, needsStrike] of [
      [heal, true],
      [mark, true],
      [reapply, true],
      [{ ...reapply, damage: { flat: 1 } }, true],
      [{ ...mark, damage: { dice: "1d4", flat: -3 } }, false],
      [{ ...mark, damage: { flat: 0, plus: [{ flat: 2 }] } }, false],
      [{ ...heal, applies: [root] }, false],
    ] as const) {
      const proposed = { ...plainNumbers, health: 33, defense: 11, initiativeModifier: 5, actions: [lash, action] };
      const { encounter, adjustments } = sheetless(closed, attacks, proposed);
      assert.ok(!adjustments.some((line) => line.includes("could not be read")), adjustments.join("; "));
      const mage = who(encounter, "mage");
      const options = priced(closed, { ...encounter, turn: encounter.order.indexOf("mage") }, mage).map(
        (way) => way.option.label,
      );
      assert.equal(options.includes("Jab"), needsStrike, options.join(", "));
      assert.deepEqual([mage.block?.health, mage.defense, mage.initiativeModifier], [33, 11, 5]);
      assert.ok(!adjustments.some((line) => line.includes("was built from the numbers of")), adjustments.join("; "));
    }
    const over = sheetless(closed, attacks, { ...plainNumbers, health: 999, defense: 70, actions: [lash] });
    const held = who(over.encounter, "mage");
    assert.equal(held.block?.health, 39);
    assert.ok(held.defense < 70 && over.adjustments.some((line) => line.includes("Defense 70 was lowered")));

    // A sequence can still matter after takeoff. Its spell step cannot bind to a replacement strike.
    const swoop = {
      id: "swoop",
      name: "Swoop",
      budget: "action",
      whileFlying: true,
      sequence: [{ action: "strike" }, { action: claws.id }],
    };
    const flight = sheetless(closed, attacks, {
      ...plainNumbers,
      actions: [{ ...lash, id: "strike" }, { ...claws, whileFlying: true }, swoop],
    });
    const flier = who(flight.encounter, "mage");
    assert.ok(flier.actions.some((one) => one.label === "Jab"));
    assert.deepEqual(
      flier.block?.actions.find((one) => one.id === "swoop")?.sequence?.map((step) => step.action),
      ["claws"],
    );

    // Only one slot opened. A second weapon hint must not displace a surviving reaction.
    const reactions = Array.from({ length: RULESET_CLAMP_MAX_ACTIONS - 1 }, (_, index) => ({
      ...parry,
      id: `guard_${index}`,
      name: `Guard ${index}`,
    }));
    const crowded = sheetless(closed, [...attacks, { name: "Kick" }], {
      ...plainNumbers,
      actions: [lash, ...reactions],
    });
    const retained = who(crowded.encounter, "mage").actions.map((action) => action.label);
    assert.ok(retained.includes("Jab") && reactions.every(({ name }) => retained.includes(name)), retained.join(", "));
    // If all slots are occupied, one usable strike takes priority and the normal cap reports the cut.
    const full = sheetless(closed, [...attacks, { name: "Kick" }], {
      ...plainNumbers,
      actions: [lash, ...reactions, parry],
    });
    const capped = who(full.encounter, "mage").actions.map((action) => action.label);
    assert.deepEqual(capped, retained);
    assert.ok(
      full.adjustments.some((line) => line.includes("Only the first 6 of 7 actions were kept.")),
      full.adjustments.join("; "),
    );
  }

  // A spell named beside its attacks gives it no sheet when the list it lands on is closed: the drop
  // is said, and nothing says it was given a sheet for what it lost.
  for (const proposed of [plainNumbers, undefined]) {
    const named = sheetless(closed, [{ name: "Jab" }, { name: "Spark Lash", spell: true }], proposed);
    assert.equal(who(named.encounter, "mage").sheet, undefined, named.adjustments.join("; "));
    // Nor does a tier's numbers strike under the dropped name, boss or not.
    for (const more of [{}, { boss: true, points: 2, tier: "cr_3" }]) {
      const struck = proposed
        ? named
        : sheetless(closed, [{ name: "Jab" }, { name: "Spark Lash", spell: true }], proposed, more);
      assert.ok(
        !who(struck.encounter, "mage").actions.some((action) => action.label === "Spark Lash"),
        `no strike named Spark Lash: ${who(struck.encounter, "mage").actions.map((action) => action.label)}`,
      );
      assert.ok(
        who(struck.encounter, "mage").actions.some((action) => action.label === "Jab"),
        `Jab is still struck: ${who(struck.encounter, "mage").actions.map((action) => action.label)}`,
      );
    }
    assert.ok(!named.adjustments.some((line) => /given a sheet/.test(line)), named.adjustments.join("; "));
    assert.ok(
      named.adjustments.includes(
        `Cult Mage: "Spark Lash" isn't available to made-up opponents in this ruleset, so it was dropped.`,
      ),
      named.adjustments.join("; "),
    );
    const given = sheetless(spellbook, [{ name: "Jab" }, { name: "Spark Lash", spell: true }], proposed);
    assert.ok(
      given.adjustments.some((line) => /given a sheet for Spark Lash/.test(line)),
      "the open one is given it",
    );
    // A name that lands on an entry already given (written twice, or "(Bear)" and "(Wolf)" of one
    // entry) adds no row, and is no closed list's.
    const twice = sheetless(
      spellbook,
      [{ name: "Jab" }, { name: "Spark Lash", spell: true }, { name: "Spark Lash (Lesser)", spell: true }],
      proposed,
    );
    assert.ok(
      !twice.adjustments.some((line) => /available to made-up opponents/.test(line)),
      twice.adjustments.join("; "),
    );
    assert.ok(
      twice.adjustments.some((line) => /given a sheet for Spark Lash, Spark Lash \(Lesser\)/.test(line)),
      twice.adjustments.join("; "),
    );
  }

  // A combined placement can run out of room even when each entry fits on its own.
  {
    const limited = structuredClone(spellbook);
    const spells = limited.sheet.lists.find((list) => list.id === "spells")!;
    spells.maxItems = 1;
    spells.columns.find((column) => column.id === "level")!.required = true;
    const attacks = [{ name: "Frost Mote", spell: true }, { name: "Ember Lance", spell: true }, { name: "Jab" }];
    const written = { tier: "cr_1", sheet: build({ lists: { spells: [{ name: "Frost Mote" }] } }) };
    for (const proposed of [undefined, plainNumbers, written]) {
      const result = sheetless(limited, attacks, proposed, { boss: true });
      const log = result.adjustments.join("; ");
      const rows = who(result.encounter, "mage").sheet?.build.lists.spells;
      assert.deepEqual(
        rows?.map((row) => row.name),
        ["Frost Mote"],
        log,
      );
      assert.equal(
        result.adjustments.filter((line) => line.includes('"Ember Lance"') && line.includes("full")).length,
        1,
        log,
      );
      assert.ok(!result.adjustments.some((line) => /given a sheet for .*Ember Lance/.test(line)), log);
      assert.ok(!result.adjustments.some((line) => line.includes("Jab") && line.includes("full")), log);
    }

    // Missing or ill-typed values leave room. A catalog entry can supply the required level itself.
    const invalid = [{}, { name: "Unwritten", level: "second" }];
    const frost = { name: "Frost Mote" };
    for (const { rows, overflow = false } of [
      { rows: invalid },
      { rows: [...invalid, frost] },
      { rows: [{ _catalog: "spells/frost-mote" }] },
      { rows: [...invalid, frost, frost], overflow: true },
    ]) {
      const sheet = build({ lists: { spells: rows } });
      const result = sheetless(limited, [attacks[0]!], { tier: "cr_1", sheet }, { boss: true });
      const log = result.adjustments.join("; ");
      assert.deepEqual(
        who(result.encounter, "mage").sheet?.build.lists.spells?.map((row) => [row.name, row.level]),
        [["Frost Mote", 0]],
        log,
      );
      assert.ok(!log.includes("were full"), log);
      assert.equal(log.includes(`Only the first 1 rows of ${spells.label} were kept.`), overflow, log);
    }
  }

  // A name an open list holds as well as the closed one goes on the open list, whichever comes first.
  {
    const both = structuredClone(closed);
    both.catalogs!.push({
      id: "gifts",
      label: "Gifts",
      feeds: ["spells", "features"],
      entries: [
        {
          id: "ember-gift",
          label: "Ember Gift",
          rows: [
            { list: "spells", values: { name: "Ember Gift", level: 0, prepared: true } },
            { list: "features", values: { name: "Ember Gift" } },
          ],
          mechanics: { kind: "attack", attackRoll: true, amount: { dice: "1d6" }, damageType: "fire" },
        },
      ],
    } as never);
    const numericGift = { ...plainNumbers.actions[0], id: "gift", name: "Ember Gift" };
    const written = sheetless(both, undefined, { tier: "cr_1", sheet: proposedSheet, actions: [numericGift] });
    assert.ok(
      who(written.encounter, "mage").actions.some((action) => action.label === "Ember Gift"),
      "an open list also matches the strike",
    );
    const gifted = sheetless(both, [{ name: "Jab" }, { name: "Ember Gift", spell: true }]);
    const mage = who(gifted.encounter, "mage");
    assert.ok(
      mage.sheet?.build.lists.features?.some((row) => row.name === "Ember Gift"),
      gifted.adjustments.join("; "),
    );
    assert.ok(
      gifted.adjustments.some((line) => /given a sheet for Ember Gift/.test(line)),
      gifted.adjustments.join("; "),
    );
    assert.ok(
      mage.actions.some((action) => action.label === "Ember Gift"),
      "and it is used from there",
    );

    // A full open list defers to the next open one, never the closed spell list.
    const features = both.sheet.lists.find((list) => list.id === "features")!;
    features.maxItems = 1;
    both.sheet.lists.push({ ...features, id: "talents" });
    const gifts = both.catalogs!.find((catalog) => catalog.id === "gifts")!;
    gifts.feeds!.push("talents");
    gifts.entries![0]!.rows!.push({ list: "talents", values: { name: "Ember Gift" } });
    const place = (lists: RulesetSheetBuild["lists"]) =>
      rulesetProposedSheetWithEntries(both, build({ lists }), ["Ember Gift"], { gifts: gifts.entries! });
    const full = [{ name: "Other" }];
    const present = [{ name: "Ember Gift" }];
    assert.deepEqual(place({ features: full }), {
      sheet: build({ lists: { features: full, talents: present } }),
      missing: [],
      full: [],
    });
    assert.deepEqual(place({ features: present }), {
      sheet: build({ lists: { features: present } }),
      missing: [],
      full: [],
    });
    assert.deepEqual(place({ features: full, talents: full }), {
      sheet: build({ lists: { features: full, talents: full } }),
      missing: ["Ember Gift"],
      full: ["Ember Gift"],
    });
  }

  // Filling in an open list never writes an entry's companion rows onto a closed one.
  {
    const counted = structuredClone(spellbook);
    counted.combat!.abilities!.push({ list: "counters", budget: "action", invented: false } as never);
    const lash = counted
      .catalogs!.find((catalog) => catalog.id === "spells")!
      .entries!.find((entry) => entry.id === "spark-lash")!;
    lash.filters = { classes: ["Sorcerer", "Sparker"] };
    lash.rows = [...lash.rows!, { list: "counters", values: { name: "Spark charge", max: 1 } }];
    const counters = Object.fromEntries((counted.catalogs ?? []).map((catalog) => [catalog.id, catalog.entries ?? []]));
    const sparker = build({ fields: { class: "Sparker", level: 3, slots_max_1: 2, spellcasting_ability: "cha" } });
    const filledIn = fillRulesetSheetChoices(counted, sparker, counters, veteran, "choices:7:sparker");
    assert.ok(
      filledIn.sheet.lists.spells?.some((row) => row.name === "Spark Lash"),
      `the open list is filled: ${filledIn.adjusted.join("; ")}`,
    );
    assert.deepEqual(filledIn.sheet.lists.counters ?? [], [], "and the closed list gets no companion row");
  }

  // A dropped spell cannot grant initiative through a companion. The same feature named in its own right can.
  {
    const swift = structuredClone(closed);
    swift.catalogs!.push({
      id: "gifts",
      label: "Gifts",
      feeds: ["spells", "features"],
      entries: [
        {
          id: "swift",
          label: "Swift",
          rows: [
            { list: "spells", values: { name: "Swift", level: 0, prepared: true } },
            { list: "features", values: { name: "Swift" } },
          ],
          mechanics: { kind: "utility", initiativeMode: "advantage" },
        },
      ],
    } as never);
    for (const open of [false, true]) {
      const lists = { spells: [{ name: "Swift" }], ...(open ? { features: [{ name: "Swift" }] } : {}) };
      const result = sheetless(swift, undefined, { tier: "cr_1", sheet: { lists } });
      const mage = who(result.encounter, "mage");
      assert.ok(result.adjustments.some((line) => line.includes('"Swift" isn\'t available')));
      assert.deepEqual(mage.sheet!.build.lists.features?.map((row) => row._catalog) ?? [], open ? ["gifts/swift"] : []);
      assert.equal(mage.initiativeMode, open ? "advantage" : undefined);
    }
    // A catalog can feed both lists without this entry granting a row on both.
    const lists = { features: [{ name: "Quick", _catalog: "gifts/swift" }] };
    for (const grantsFeature of [true, false]) {
      if (!grantsFeature) swift.catalogs!.find((catalog) => catalog.id === "gifts")!.entries![0]!.rows!.pop();
      const result = sheetless(swift, undefined, { tier: "cr_1", sheet: { lists } });
      const mage = who(result.encounter, "mage");
      assert.equal(mage.sheet!.build.lists.features?.[0]?._catalog, grantsFeature ? "gifts/swift" : undefined);
      assert.equal(mage.initiativeMode, grantsFeature ? "advantage" : undefined);
    }
  }

  // A bestiary creature written with a sheet keeps the list, and so does a party member.
  const caster = build({
    abilities: { str: 8, dex: 14, con: 12, int: 18, wis: 12, cha: 10 },
    fields: { class: "Sorcerer", level: 5, ac: 12, speed: 30, hp_max: 30, spellcasting_ability: "int", slots_max_2: 2 },
    lists: { spells: [{ name: "Ember Lance", level: 2, prepared: true, _catalog: "spells/ember-lance" }] },
  });
  const state = createRulesetEncounter({
    definition: closed,
    seed: 5,
    combatants: [
      { id: "mira", name: "Mira", side: "party", build: caster, catalogs },
      {
        id: "adept",
        name: "Cinder Adept",
        side: "enemy",
        creature: { catalogId: "creatures", entryId: "cinder-adept" },
      },
    ],
    bestiary: catalogs,
    roller: dice(1, 20),
  });
  for (const id of ["mira", "adept"])
    assert.ok(
      who(state, id).actions.some((action) => action.label === "Ember Lance"),
      `${id} still casts from the closed list`,
    );
}

// ── A layer that narrows a field never costs a creature written with the value it took out ──
{
  /** The 5e draft with a layer that takes "cha" out, and the Toll Sergeant written with `value`. */
  const narrowed = (value: string) =>
    variant(fiveEText, (doc) => {
      doc.layers = [
        { id: "no_charm", label: "No charm", fields: [{ id: "spellcasting_ability", removeValues: ["cha"] }] },
      ];
      const bestiary = doc.catalogs.find((catalog: Record<string, any>) => catalog.id === "creatures");
      const sergeant = bestiary.entries.find((entry: Record<string, any>) => entry.id === "toll-sergeant");
      sergeant.creature.sheet.fields.spellcasting_ability = value;
    });
  const base = parsedOrThrow(narrowed("cha"), "the 5e draft with a layer and a creature that uses what it removes");
  const layered = resolveRulesetLayers(base, { [rulesetLayerOptionKey("no_charm")]: true });
  assert.deepEqual(
    layered.applied.map((layer) => layer.id),
    ["no_charm"],
    "the layer still applies: it narrows what a player may pick, not what a creature was written as",
  );
  // The same creatures read from a file against the game's layered definition are kept, which is
  // what the game's catalog loader asks for.
  const file = {
    schemaVersion: 1,
    catalog: "creatures",
    entries: narrowed("cha").catalogs.find((catalog: Record<string, any>) => catalog.id === "creatures").entries,
  };
  assert.ok(parseRulesetCatalogFile(layered.definition, "creatures", file, true).ok);
  assert.ok(
    !parseRulesetCatalogFile(layered.definition, "creatures", file).ok,
    "held to the narrowed values it would be refused, which is why the loader says the definition is layered",
  );
  // Only a value a layer really took out is let through: a typo is still refused under a layer.
  const typo = {
    ...file,
    entries: narrowed("chr").catalogs.find((catalog: Record<string, any>) => catalog.id === "creatures").entries,
  };
  const refusedTypo = parseRulesetCatalogFile(layered.definition, "creatures", typo, true);
  assert.ok(!refusedTypo.ok, "a value no layer removed is not the field's own");
  assert.match(refusedTypo.issues.join("; "), /Field "spellcasting_ability" takes one of its declared values/);
  // Without a layer, a creature is still held to the field's values.
  assert.match(
    issuesOf(narrowed("chr")),
    /creature\.sheet\.fields: Field "spellcasting_ability" takes one of its declared values/,
  );
}

// ── The catalogs a bestiary's sheets read, and nothing more ──
{
  assert.deepEqual(rulesetBestiarySheetCatalogIds(ember, bestiariesOf(ember)), ["knacks"]);
  assert.deepEqual(
    rulesetBestiarySheetCatalogIds(fiveE, bestiariesOf(fiveE)),
    [],
    "a sheet whose rows name no catalog needs nothing more",
  );
  assert.deepEqual(
    rulesetBestiarySheetCatalogIds(ember, { ...bestiariesOf(ember), knacks: [] }),
    [],
    "one already in hand is not asked for twice",
  );
  const withoutSheets = Object.fromEntries(
    Object.entries(bestiariesOf(ember)).map(([id, entries]) => [id, entries.filter((entry) => !entry.creature?.sheet)]),
  );
  assert.deepEqual(rulesetBestiarySheetCatalogIds(ember, withoutSheets), []);
}

// ── An invented caster casts what its sheet pays for, and keeps a few spells for its one role ──
// (at most 6 leveled spells, "unless it's supposed to be some legendary Elminster
// or Daurgothoth level entity or literal Deity".)
{
  const caster = (spells: string[], extra: Record<string, unknown> = {}) => ({
    tier: "cr_2",
    ...extra,
    sheet: {
      fields: { class: "Sorcerer", level: 3, spellcasting_ability: "cha", slots_max_1: 4 },
      lists: { spells: spells.map((name) => ({ name, prepared: true })) },
    },
  });
  const many = [
    "Frost Mote",
    "Ember Lance",
    "Spark Lash",
    "Warding Word",
    "Kindle Heart",
    "Binding Glare",
    "Hex Counter",
  ];
  const spellsOf = (fight: NonNullable<ReturnType<typeof started>["rulesetFight"]>, id: string) =>
    who(fight.encounter, id).sheet!.build.lists.spells!.map((row) => row.name);
  const plain = started({
    definition: spellbook,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [{ id: "mage", name: "Ash Mage", tier: "cr_2", boss: true, proposed: caster(many) }],
  }).rulesetFight!;
  // No 2nd level slots, so Ember Lance goes; the cantrip is no slot's and stays; five 1st level ones fit.
  assert.deepEqual(spellsOf(plain, "mage"), [
    "Frost Mote",
    "Spark Lash",
    "Warding Word",
    "Kindle Heart",
    "Binding Glare",
    "Hex Counter",
  ]);
  assert.ok(
    plain.adjustments.some((line) =>
      /Ash Mage: "Ember Lance" costs more than this sheet can pay for, so it was dropped\./.test(line),
    ),
    plain.adjustments.join("; "),
  );
  // Kept as it was filled in, so one that comes back has the same spells.
  assert.deepEqual((plain.made!.mage!.proposed as { sheet: unknown }).sheet, who(plain.encounter, "mage").sheet!.build);
  const again = started({
    definition: spellbook,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [{ id: "mage", name: "Ash Mage", tier: "cr_2", proposed: plain.made!.mage!.proposed }],
  }).rulesetFight!;
  assert.deepEqual(spellsOf(again, "mage"), spellsOf(plain, "mage"), "the same spells again");
  // Past the most it keeps, the first written of its biggest stays, then its first heal (a druid's only heal went), and the rest go, said.
  const sheet = who(plain.encounter, "mage").sheet!.build;
  const two = capRulesetCasterSheet(spellbook, sheet, fightCatalogs(spellbook), 2);
  assert.deepEqual(
    two.sheet.lists.spells!.map((row) => row.name),
    ["Frost Mote", "Spark Lash", "Kindle Heart"],
  );
  assert.deepEqual(two.adjusted, [
    'Removed "Warding Word", "Binding Glare", "Hex Counter": a made-up caster keeps only 2 of the abilities it pays for from its pools.',
  ]);
  // Spread over its slots from the biggest down, not the first ones written (a wizard 5 kept six 1st and 2nd level spells, and Fireball went).
  const higher = started({
    definition: spellbook,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [
      {
        id: "mage",
        name: "Ash Mage",
        tier: "cr_2",
        boss: true,
        proposed: {
          ...caster(many),
          sheet: { ...caster(many).sheet, fields: { ...caster(many).sheet.fields, level: 5, slots_max_2: 2 } },
        },
      },
    ],
  }).rulesetFight!;
  const spread = capRulesetCasterSheet(
    spellbook,
    who(higher.encounter, "mage").sheet!.build,
    fightCatalogs(spellbook),
    2,
  );
  assert.deepEqual(
    spread.sheet.lists.spells!.map((row) => row.name),
    ["Frost Mote", "Ember Lance", "Kindle Heart"],
    "its one 2nd level spell, then its heal",
  );
  // Written with no scores, the ability it casts with is raised to its tier; written ones stay (a cleric 4 with "abilities": {} cast at DC 10).
  {
    const tier = spellbook.combat!.threat!.tiers.find((one) => one.id === "cr_2")!;
    const bare = { ...sheet, abilities: {} };
    const raised = raiseRulesetSheetAbilities(spellbook, bare, tier);
    assert.ok((raised.sheet.abilities.cha ?? 0) > 10, JSON.stringify(raised));
    assert.match(raised.adjusted[0] ?? "", /^Charisma was set to \d+ because no scores were given\.$/);
    const written = { ...sheet, abilities: { cha: 8 } };
    assert.equal(raiseRulesetSheetAbilities(spellbook, written, tier).sheet, written);
  }
  // Sent with no slots at all, it is given the pools its spells are paid out of, so they stay (casters with no class level cast Chill Touch for 11 rounds).
  {
    const fields = Object.fromEntries(
      Object.entries(caster(many).sheet.fields).filter(([id]) => !id.startsWith("slots_max_")),
    );
    const slotless = started({
      definition: spellbook,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [
        {
          id: "mage",
          name: "Ash Mage",
          tier: "cr_2",
          boss: true,
          proposed: { ...caster(many), sheet: { ...caster(many).sheet, fields } },
        },
      ],
    }).rulesetFight!;
    assert.ok(spellsOf(slotless, "mage").includes("Ember Lance"), spellsOf(slotless, "mage").join(", "));
    assert.ok(
      slotless.adjustments.some((line) => /was set to 1 so its spells have pools to pay from\./.test(line)),
      slotless.adjustments.join("; "),
    );
    assert.ok(!slotless.adjustments.some((line) => /more than this sheet can pay for/.test(line)));
    // One sent with some slots is its own and untouched.
    assert.equal(raiseRulesetCasterPools(spellbook, sheet, fightCatalogs(spellbook)).sheet, sheet);
    // An entry that sets the field (a class) is taken whole where the sheet names it, its other
    // fields set where none was written (5e's slots show only with a
    // casting ability, which a class sets).
    const classes = {
      ...fightCatalogs(spellbook),
      classes: [
        { id: "sorcerer", label: "Sorcerer", grants: { sets: { slots_max_2: 1, spellcasting_ability: "cha" } } },
      ],
    } as never;
    const named = raiseRulesetCasterPools(spellbook, { ...sheet, fields: { class: "Sorcerer", level: 3 } }, classes);
    assert.deepEqual(named.adjusted, ["Added Sorcerer 1 so its spells have pools to pay from."]);
    assert.equal(named.sheet.fields.spellcasting_ability, "cha");
    assert.equal(named.sheet.fields.slots_max_2, 1);
    assert.equal(named.sheet.fields.class, "Sorcerer", "what it wrote stays");
  }
  // Written with no sheet, its spells named beside its attacks, it is given a sheet of them and the
  // pools they are paid from, and its attacks as written (a Cult Healer and
  // an Enchanter built from a tier's numbers alone cast nothing).
  {
    const classed = structuredClone(spellbook);
    classed.catalogs!.push({
      id: "classes",
      label: "Classes",
      feeds: ["spells"],
      entries: [
        {
          id: "sorcerer",
          label: "Sorcerer",
          grants: { sets: { class: "Sorcerer", spellcasting_ability: "cha", slots_max_1: 2 } },
        },
      ],
    } as never);
    const sheetless = started({
      definition: classed,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [
        {
          id: "mage",
          name: "Ash Mage",
          tier: "cr_2",
          attacks: [
            { name: "Ash Knife" },
            { name: "Kindle Heart", kind: "heal" },
            { name: "Spark Lash (Twin)", kind: "debuff" },
            { name: "Moon Dance", kind: "buff" },
          ],
        },
      ],
    }).rulesetFight!;
    const mage = who(sheetless.encounter, "mage");
    assert.deepEqual(
      mage.sheet?.build.lists.spells?.map((row) => row.name),
      ["Kindle Heart", "Spark Lash"],
    );
    assert.ok(
      mage.actions.some((one) => one.label === "Ash Knife"),
      mage.actions.map((one) => one.label).join(", "),
    );
    const said = sheetless.adjustments.join("; ");
    assert.match(said, /Ash Mage was given a sheet for Kindle Heart, Spark Lash \(Twin\), at /);
    assert.match(said, /Ash Mage: this ruleset has no entry called "Moon Dance", so it was not given\./);
    assert.match(said, /so its spells have pools to pay from\./);
    // Written with numbers and no sheet, its spells beside them, it is given that sheet and keeps
    // its numbers; a boss's spell priced out of its points is a Cantrip bought with them (a legendary Archmage with Ray of Frost and Chill Touch at a cost of 1 only swung
    // its staff).
    const numbered = (boss: boolean, priced = true) =>
      started({
        definition: classed,
        cards: [card("Brenna", fighterBuild())],
        party: [{ id: "brenna", name: "Brenna" }],
        enemies: [
          {
            id: "veyl",
            name: "Archmage Veyl",
            tier: "cr_3",
            boss,
            points: 2,
            proposed: {
              tier: "cr_3",
              health: 50,
              defense: 13,
              initiativeModifier: 2,
              actions: [
                {
                  id: "staff",
                  name: "Staff",
                  budget: "action",
                  toHit: 5,
                  reach: 5,
                  damage: { dice: "1d8", flat: 2, type: "bludgeoning" },
                },
                // Its spell written among its numbers too, as an attack.
                {
                  id: "spark_written",
                  name: "Spark Lash",
                  budget: "action",
                  toHit: 5,
                  reach: 60,
                  damage: { dice: "2d6", type: "fire" },
                },
              ],
            },
            attacks: [
              { name: "Staff" },
              { name: "Frost Mote", spell: true, ...(priced ? { legendary: 1 } : {}) },
              { name: "Spark Lash", spell: true },
              { name: "Grave Bolt", spell: true },
            ],
          },
        ],
      }).rulesetFight!;
    const legendary = numbered(true);
    const veyl = who(legendary.encounter, "veyl");
    const lines = legendary.adjustments.join("; ");
    assert.deepEqual(
      veyl.sheet?.build.lists.spells?.map((row) => row.name),
      ["Frost Mote", "Spark Lash"],
      lines,
    );
    assert.match(lines, /Archmage Veyl was given a sheet for Frost Mote, Spark Lash\./);
    assert.match(lines, /Archmage Veyl may spend 2 points between turns on Cantrip\./);
    assert.ok(
      veyl.actions.some((one) => one.label === "Staff"),
      veyl.actions.map((one) => one.label).join(", "),
    );
    assert.match(lines, /Archmage Veyl: this ruleset has no entry called "Grave Bolt", so it was not given\./);
    assert.equal(veyl.actions.find((one) => one.id.endsWith("legendary_cantrip"))?.signature?.cost, 1);
    assert.equal(rulesetCombatHealth(classed, classed.combat!, veyl).max, 50, "its own health kept");
    // Its Spark Lash is cast from the entry, not thrown as the attack written beside it (an Archlich's Cone of Cold rolled to hit).
    assert.ok(
      !veyl.actions.some((one) => one.id.includes("spark_written")),
      veyl.actions.map((one) => one.id).join(", "),
    );
    assert.doesNotMatch(lines, /no legendary actions/);
    // Not a boss, nothing is bought with points.
    assert.ok(!who(numbered(false).encounter, "veyl").actions.some((one) => one.signature));
    // A boss given points and nothing priced out of them buys its own with them (a Lich Morrigast, a Pale Master and a Big Grakka each fought with none): a cantrip
    // where it casts, a move, and its one attack at 1.
    const unpriced = numbered(true, false);
    const unpricedLines = unpriced.adjustments.join("; ");
    assert.match(
      unpricedLines,
      /Archmage Veyl had nothing to spend its points on, so it uses them to buy its own actions\./,
    );
    // Said as it is left after the hold (Disrupt Life was listed, then taken).
    assert.match(unpricedLines, /Archmage Veyl may spend 2 points between turns on Cantrip, Move, Staff\./);
    assert.doesNotMatch(unpricedLines, /no legendary actions/);
    // Its Staff twice between turns on top of its own turn is past a CR 3's round, so it is scaled down
    // (a CR 3 Archlich's Disrupt Life wiped four rested heroes).
    assert.match(
      unpricedLines,
      /Archmage Veyl: Staff, a legendary action, was scaled down so its turn and its legendary actions together stay within CR 3\'s maximum of 13./,
    );
    assert.deepEqual(
      who(unpriced.encounter, "veyl")
        .actions.filter((one) => one.signature)
        .map((one) => [one.id.replace(/^.*?legendary_/, "legendary_"), one.signature?.cost]),
      [
        ["legendary_cantrip", 1],
        ["legendary_move", 1],
        ["legendary_staff", 1],
      ],
    );
    // A skill a creature of this ruleset has, priced out of its points, is bought with them and never
    // called missing ("no entry called Frightening Gaze" said beside "may
    // spend points on ... Frightening Gaze").
    const gazer = started({
      definition: classed,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [
        {
          id: "veyl",
          name: "Archmage Veyl",
          tier: "cr_3",
          boss: true,
          points: 2,
          attacks: [
            { name: "Frost Mote", spell: true },
            { name: "Watchful strike", kind: "debuff", legendary: 1 },
          ],
        },
      ],
    }).rulesetFight!;
    const gazeSaid = gazer.adjustments.join("; ");
    assert.doesNotMatch(gazeSaid, /no entry called "Watchful strike"/);
    // Bought with its points, and held to its tier's round.
    assert.match(gazeSaid, /Archmage Veyl may spend 2 points between turns on Watchful strike\./);
    assert.match(gazeSaid, /Archmage Veyl: Watchful strike, a legendary action, was scaled down/);
    // A spell priced above 1 is still only a Cantrip, never a spell of a slot cast between turns
    // (Finger of Death and upcast Fireballs as legendary actions).
    const dearCaster = started({
      definition: classed,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [
        {
          id: "veyl",
          name: "Archmage Veyl",
          tier: "cr_3",
          boss: true,
          points: 2,
          attacks: [{ name: "Spark Lash", spell: true, legendary: 2 }],
        },
      ],
    }).rulesetFight!;
    const dearOnes = who(dearCaster.encounter, "veyl").actions.filter((one) => one.signature);
    assert.deepEqual(
      dearOnes.map((one) => [one.id.replace(/^.*?legendary_/, "legendary_"), one.signature?.cost]),
      [["legendary_cantrip", 2]],
      dearCaster.adjustments.join("; "),
    );
  }
  // A boss named for a creature of the bestiary buys that creature's legendary actions, held to its own
  // tier; one priced its writer's way buys each as itself, a strike its sheet has under another name as
  // its best attack, and a skill nothing here has is said (Varkas the
  // Wyvern-Knight's Lance Thrust, Wing Buffet and Terrifying Glare, all priced, bought only a Cantrip).
  {
    const fight = (enemy: RulesetFightOpponent) =>
      started({
        definition: fiveE,
        cards: [card("Brenna", fighterBuild())],
        party: [{ id: "brenna", name: "Brenna" }],
        enemies: [enemy],
      }).rulesetFight!;
    const strike = (id: string, name: string, toHit: number, dice: string) => ({
      id,
      name,
      budget: "action",
      toHit,
      reach: 5,
      damage: { dice, type: "piercing" },
    });
    const numbers = (actions: unknown[]) => ({ tier: "cr_3", health: 60, defense: 15, initiativeModifier: 1, actions });
    const sentinel = fight({
      id: "varn",
      name: "Hollow Sentinel Varn",
      tier: "cr_3",
      boss: true,
      points: 2,
      proposed: numbers([strike("fist", "Fist", 5, "1d8")]),
    });
    const varn = who(sentinel.encounter, "varn");
    const said = sentinel.adjustments.join("; ");
    assert.match(
      said,
      /Hollow Sentinel Varn had nothing to spend its points on, so it uses the Hollow Sentinel\'s legendary actions./,
    );
    assert.match(said, /Hollow Sentinel Varn may spend 2 points between turns on Watchful strike\./);
    assert.equal(varn.actions.find((one) => one.label === "Watchful strike")?.signature?.cost, 1, said);

    const knight = fight({
      id: "varkas",
      name: "Varkas the Wyvern-Knight",
      tier: "cr_3",
      boss: true,
      points: 3,
      proposed: numbers([
        strike("serrated_lance", "Serrated Lance", 6, "2d6"),
        strike("bite", "Vyvern Bite", 5, "1d6"),
      ]),
      attacks: [
        { name: "Lance Thrust", legendary: 1 },
        { name: "Wing Buffet", legendary: 2 },
        { name: "Terrifying Glare", kind: "debuff", legendary: 1 },
      ],
    });
    const varkas = who(knight.encounter, "varkas");
    const knightSaid = knight.adjustments.join("; ");
    // Held to the most a creature of CR 3 has (balance is strict).
    assert.match(
      knightSaid,
      /Varkas the Wyvern-Knight can have at most 2 legendary points at CR 3, like this ruleset's other creatures of that tier, so it got 2 instead of 3\./,
    );
    assert.match(
      knightSaid,
      /Varkas the Wyvern-Knight may spend 2 points between turns on Lance Thrust, Wing Buffet\./,
    );
    assert.match(
      knightSaid,
      /Varkas the Wyvern-Knight: this ruleset has nothing called "Terrifying Glare" to buy with its points\./,
    );
    assert.deepEqual(
      varkas.actions.filter((one) => one.signature).map((one) => [one.label, one.signature?.cost]),
      [
        ["Lance Thrust", 1],
        ["Wing Buffet", 2],
      ],
    );
    assert.doesNotMatch(knightSaid, /Cantrip/);

    // Written with no numbers at all, it is built from its tier's, and buys with its points there too.
    const grakka = fight({
      id: "grakka",
      name: "Big Grakka",
      tier: "cr_3",
      boss: true,
      points: 2,
      attacks: [{ name: "Cleaver" }],
    });
    const grakkaSaid = grakka.adjustments.join("; ");
    assert.match(grakkaSaid, /Big Grakka was built from the numbers of /);
    assert.match(grakkaSaid, /Big Grakka may spend 2 points between turns on Move, Cleaver\./);
    assert.doesNotMatch(grakkaSaid, /no legendary actions/);

    // A bestiary creature marked a boss, with points and no legendary actions of its own, buys its own
    // with them (a bestiary ogre marked boss fought with none).
    const ogreFight = fight({ id: "ogre", name: "Toll Ogre", creature: "Toll Sergeant", boss: true, points: 2 });
    const ogreSaid = ogreFight.adjustments.join("; ");
    assert.match(ogreSaid, /Toll Ogre had nothing to spend its points on, so it uses them to buy its own actions\./);
    assert.ok(
      who(ogreFight.encounter, "ogre").actions.some((one) => one.signature),
      ogreSaid,
    );
    // Below the lowest tier any creature of this ruleset has legendary actions at, it has none (a CR 1/2 elemental fought with legendary actions 3/3; balance is strict).
    const houndFight = fight({ id: "hound", name: "Cinder Hound", tier: "cr_3", boss: true, points: 2 });
    const houndSaid = houndFight.adjustments.join("; ");
    assert.match(
      houndSaid,
      /Cinder Hound has no legendary actions at CR 1, because no creature this low in this ruleset has any\./,
    );
    assert.doesNotMatch(houndSaid, /Cinder Hound may spend/);
    const hound = who(houndFight.encounter, "hound");
    assert.ok(!hound.actions.some((one) => one.signature), houndSaid);

    // A bestiary boss with legendary actions of its own has them said.
    const sentinelBoss = fight({ id: "warden", name: "Hollow Sentinel", tier: "cr_3", boss: true, points: 2 });
    assert.match(
      sentinelBoss.adjustments.join("; "),
      /Hollow Sentinel may spend 2 points between turns on Watchful strike\./,
    );

    // A one-word bestiary name fits a word ending in it: an Archlich borrows a Lich's (an "Archlich" found no lich).
    const sentinel5e = creatureEntry(fiveE, "creatures", "hollow-sentinel");
    const lichLike = { lich: [{ ...structuredClone(sentinel5e), id: "lich", label: "Lich" }] } as never;
    const borrowed = rulesetUnpricedLegendary(fiveE, lichLike, {
      name: "Archlich Vorn",
      points: 3,
      budget: "action",
      casts: false,
      actions: [],
    });
    assert.equal(borrowed.from, "Lich");
    // A short name does not: "Rat" is no "Pirat".
    const ratLike = { rat: [{ ...structuredClone(sentinel5e), id: "rat", label: "Rat" }] } as never;
    assert.equal(
      rulesetUnpricedLegendary(fiveE, ratLike, {
        name: "Pirat",
        points: 3,
        budget: "action",
        casts: false,
        actions: [],
      }).from,
      undefined,
    );

    // A breath that waits on its recharge is never bought again as a second copy with its own (a dragon's legendary Fire Breath ignored the breath's recharge).
    const breather = rulesetUnpricedLegendary(
      fiveE,
      {},
      {
        name: "Ember Wyrm",
        points: 3,
        budget: "action",
        casts: false,
        actions: [
          { id: "bite", name: "Bite", budget: "action", toHit: 5, damage: { dice: "2d10", type: "piercing" } },
          { id: "claw", name: "Claw", budget: "action", toHit: 5, damage: { dice: "1d6", type: "slashing" } },
          {
            id: "fire_breath",
            name: "Fire Breath",
            budget: "action",
            damage: { dice: "12d6", type: "fire" },
            area: { shape: "cone", size: 30 },
            recharge: { dice: { count: 1, sides: 6 }, from: 5 },
          },
        ] as never,
      },
    );
    assert.deepEqual(
      breather.actions.map((one) => one.name),
      ["Move", "Claw", "Bite"],
    );

    // What points buy is held for any invented opponent, however it was built, and a burst around it
    // counts as reaching two (an Archlich from a proposed block, brought down to
    // CR 3, spent a full Disrupt Life on every hero five times).
    const rot = structuredClone(hound);
    const base = rot.actions.find((one) => one.damage && !one.signature)!;
    rot.signature = { points: 3, max: 3 };
    rot.actions = [
      base,
      {
        ...structuredClone(base),
        id: "legendary_disrupt_life",
        label: "Disrupt Life",
        signature: { cost: 3 },
        around: { size: 4 },
        damage: { ...structuredClone(base.damage!), count: 6, sides: 6, flat: 0 },
      } as never,
    ];
    const cr3 = fiveE.combat!.threat!.tiers.find((one) => one.id === "cr_3")!;
    const rotSaid = holdRulesetLegendary(fiveE, rot, cr3).join("; ");
    assert.match(
      rotSaid,
      /(Disrupt Life, a legendary action, was scaled down|Removed Disrupt Life from its legendary actions)/,
    );
    const disrupt = rot.actions.find((one) => one.id === "legendary_disrupt_life");
    if (disrupt) assert.ok(rulesetAverageAmount(disrupt.damage!) * 2 <= cr3.damagePerRound[1], rotSaid);
  }
  // What reaches more than one is held as if it hit two (a wizard 11
  // brought down to CR 8 kept a Chain Lightning of 45 on each of four heroes, under a cap read for one).
  {
    const burst = structuredClone(spellbook);
    burst
      .catalogs!.find((catalog) => catalog.id === "spells")!
      .entries!.push({
        id: "cinder-burst",
        label: "Cinder Burst",
        filters: { classes: ["Sorcerer"] },
        rows: [{ list: "spells", values: { name: "Cinder Burst", level: 1, prepared: false } }],
        mechanics: {
          kind: "attack",
          area: { shape: "burst", size: 10 },
          range: 60,
          amount: { dice: "2d6" },
          damageType: "fire",
          save: { save: "dex_save", onSuccess: "half" },
          cost: [{ pool: "slots_1", amount: 1 }],
        },
      } as never);
    const fight = started({
      definition: burst,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [{ id: "pyro", name: "Pyromancer", tier: "cr_2", proposed: caster(["Cinder Burst"]) }],
    }).rulesetFight!;
    const spell = who(fight.encounter, "pyro").actions.find((one) => one.label === "Cinder Burst")!;
    assert.ok(
      spell.damage!.count * ((spell.damage!.sides + 1) / 2) + spell.damage!.flat <= 4.5,
      JSON.stringify(spell.damage),
    );
    assert.ok(
      fight.adjustments.some((line) =>
        /Pyromancer: The damage was scaled down until its best round averages/.test(line),
      ),
      fight.adjustments.join("; "),
    );
  }
  // A spell whose damage alone is more than its tier deals in a round goes (a
  // boss brought down to CR 4 was made a 13th level caster to pay for Finger of Death, and kept it).
  {
    const small = started({
      definition: spellbook,
      cards: [card("Brenna", fighterBuild())],
      party: [{ id: "brenna", name: "Brenna" }],
      enemies: [
        {
          id: "adept",
          name: "Hedge Adept",
          tier: "cr_1_4",
          proposed: caster(["Frost Mote", "Spark Lash", "Kindle Heart"], { tier: "cr_1_4" }),
        },
      ],
    }).rulesetFight!;
    assert.deepEqual(spellsOf(small, "adept"), ["Frost Mote", "Kindle Heart"], small.adjustments.join("; "));
    assert.ok(
      small.adjustments.some((line) =>
        /Hedge Adept: Removed Spark Lash \(7\): it deals more damage alone than a CR 1\/4 creature deals in a round \(5 at most\)\./.test(
          line,
        ),
      ),
      small.adjustments.join("; "),
    );
  }
  // A legendary one (a boss with Legendary Resistance) keeps all it can cast; uncastable still goes.
  const legend = started({
    definition: spellbook,
    cards: [card("Brenna", fighterBuild())],
    party: [{ id: "brenna", name: "Brenna" }],
    enemies: [
      { id: "arch", name: "Archmage", tier: "cr_2", boss: true, proposed: caster(many, { legendaryResistance: 3 }) },
    ],
  }).rulesetFight!;
  assert.equal(spellsOf(legend, "arch").length, 6);
  assert.ok(!legend.adjustments.some((line) => /a made-up caster keeps/.test(line)));
}

// ── Capability API 1.34 ──
{
  const manifest = (minor: number) =>
    ({
      schemaVersion: 2,
      capabilityApi: { major: 1, minor },
      id: "ruleset-ember-roads",
      kind: ["ruleset"],
      permissions: [],
      restartRequired: false,
      contributions: { assets: { paths: ["ruleset.json", "catalogs/road_trouble.json"] } },
    }) as any;
  /** The example without an entry that names the moment it waits for, which gates on 1.33 (and on
   *  1.44 for somebody using something), and without the numbers a condition changes or the levels
   *  of a track (1.45), so these cases are answered by the sheet gate. */
  const older = (edit: (doc: Record<string, any>) => void = () => {}) =>
    variant(emberText, (doc) => {
      for (const catalog of doc.catalogs) {
        catalog.entries = catalog.entries?.filter(
          (entry: Record<string, any>) => typeof entry.mechanics?.reaction !== "object",
        );
      }
      delete doc.combat.levels;
      for (const entry of doc.combat.conditions) {
        delete entry.modifiers;
        entry.effects = entry.effects?.filter((effect: string) => !effect.startsWith("own-checks-"));
      }
      edit(doc);
    });
  const sheetIssue = /creatures carry a sheet of their own requires schemaVersion 2 and capabilityApi 1\.34 or newer/;
  // An Engine before 1.34 refuses the whole strict catalog over the one key, so the file says so.
  assert.match(getCapabilityPackageInstallIssue(manifest(33), older()) ?? "", sheetIssue);
  assert.equal(getCapabilityPackageInstallIssue(manifest(34), older()), null);
  // Without its sheet-written creature it installs on what it needed before.
  const plain = older((doc) => {
    for (const catalog of doc.catalogs) {
      catalog.entries = catalog.entries?.filter((entry: Record<string, any>) => !entry.creature?.sheet);
    }
  });
  assert.equal(getCapabilityPackageInstallIssue(manifest(33), plain), null);
  // And the entries may sit in the catalog file instead, which the gate reads too.
  const asAsset = older((doc) => {
    const bestiary = doc.catalogs.find((catalog: Record<string, any>) => catalog.id === "road_trouble");
    bestiary.asset = "catalogs/road_trouble.json";
    delete bestiary.entries;
  });
  const entries = older().catalogs.find((catalog: Record<string, any>) => catalog.id === "road_trouble")
    .entries as unknown[];
  const assets = new Map<string, unknown>([
    ["catalogs/road_trouble.json", { schemaVersion: 1, catalog: "road_trouble", entries }],
  ]);
  assert.match(getCapabilityPackageInstallIssue(manifest(33), asAsset, assets) ?? "", sheetIssue);
  assert.equal(getCapabilityPackageInstallIssue(manifest(34), asAsset, assets), null);
}

console.info("game ruleset creature sheet regressions passed.");
