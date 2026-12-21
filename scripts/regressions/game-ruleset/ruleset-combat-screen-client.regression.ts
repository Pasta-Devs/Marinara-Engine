// Ruleset combat: the fight on screen, driven through the REAL exported helpers, the
// REAL example rulesets and the REAL English catalog, so nothing here can agree with a mistake the
// components also make.
//
// What it pins:
//   - Every event a fight can report has a line, and the line reads the ruleset's own words: 5e
//     rolls a d20 against AC and Ember Roads rolls 2d6 against a Guard, out of the same code.
//   - The menu comes out grouped in one order, an option says what it spends in the ruleset's own
//     budget and pool names, and the forecast is the server's numbers rather than a sum done here.
//   - Target picking stays inside the option's own list and its own count, and a heal is offered
//     the allies the server said it may be pointed at.
//   - The one decision that says a fight is the ruleset's own, for every combination of the three
//     things it reads, and the battle bridge standing aside for exactly that fight.
//   - The recap a finished fight hands the Game Master, from a real summary.
//   - Every localization key the changed client code asks for exists.
//   - Every reason the resolver can refuse with has a sentence, both on screen and in the server's
//     own reply, so a new reason cannot reach a player as a raw code or a shrug.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  advanceRulesetTurn,
  applyRulesetCombatChoice,
  createRulesetEncounter,
  parseRulesetDefinition,
  rowsFromCatalogEntry,
  rulesetAimCells,
  rulesetCombatant,
  rulesetCombatHealth,
  rulesetCombatOptions,
  rulesetEncounterSummary,
  rulesetTrackNamed,
  rulesetOptionTargets,
  rulesetSheetBuildSchema,
  type Combatant,
  type DirectedRulesetEvent,
  type DirectedRulesetOption,
  type DirectedRulesetView,
  type RulesetCatalogEntry,
  type RulesetCombatantInput,
  type RulesetCombatEvent,
  type RulesetCombatRoller,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetSheetBuild,
  type RulesetStatBlock,
  type TacticalGrid,
  type TacticalTerrain,
  RULESET_FLY_UP_OPTION,
  RULESET_MOVE_OPTION,
  RULESET_STAND_OPTION,
} from "../../../packages/shared/src/index.js";
import {
  rulesetCombatEventLine,
  rulesetCombatLogLines,
  rulesetCombatNames,
  rulesetRefusalKey,
  rulesetRefusalText,
  rulesetValueLabel,
  rulesetFoeFates,
} from "../../../packages/client/src/lib/ruleset-combat-log.js";
import { rulesetRichLogLines } from "../../../packages/client/src/lib/ruleset-combat-log-rich.js";
import {
  rulesetAimSoFar,
  rulesetAimLaidOverPicks,
  rulesetAimTake,
  rulesetAimTurning,
} from "../../../packages/client/src/lib/ruleset-aim.js";
import {
  rulesetBoardCells,
  rulesetCellKey,
  rulesetCellSentences,
  rulesetDistanceText,
  rulesetReachText,
  rulesetHealthPercent,
  rulesetNothingInReach,
  rulesetOptionHasAim,
  rulesetOptionNeedsAim,
  rulesetOptionNeedsCell,
  rulesetPathTo,
  rulesetZoneTint,
  RULESET_ZONE_TINTS,
} from "../../../packages/client/src/lib/ruleset-combat-board.js";
import { RulesetBudgetPip } from "../../../packages/client/src/components/game/RulesetBudgetPip.js";
import { RulesetDyingValue } from "../../../packages/client/src/components/game/RulesetDyingValue.js";
import {
  RULESET_MENU_KINDS,
  rulesetDefaultTargets,
  rulesetMenuGroups,
  rulesetOptionCostText,
  rulesetOptionForecastText,
  rulesetOptionLabel,
  rulesetOptionNeedsTargets,
  rulesetOptionPipProps,
  rulesetOptionSpendsText,
  rulesetPickTarget,
  rulesetSendsOnPick,
  rulesetHeightenPick,
  rulesetPicksStep,
  rulesetSparePick,
  rulesetSpendCarry,
  RULESET_SPEND_CARRY_TRIES,
  runRulesetSpendCarry,
  type RulesetMenuStep,
  type RulesetSpendCarried,
} from "../../../packages/client/src/lib/ruleset-combat-menu.js";
import {
  isRulesetCombatFight,
  rulesetCombatRecapLines,
  seedRulesetBattleParty,
} from "../../../packages/client/src/lib/ruleset-combat-bridge.js";
import { fiveEText } from "../fixtures/ruleset-harness.js";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const clientRequire = createRequire(join(repositoryRoot, "packages", "client", "package.json"));
const readSource = (path: string) => readFileSync(join(repositoryRoot, path), "utf8");

const messages = JSON.parse(readSource("packages/client/src/localization/locales/en.json")) as Record<string, string>;

/** English rendering with i18next's own plural suffix and interpolation, so every assertion below
 *  reads the shipped strings rather than a copy of them. */
function translate(key: string, params: Record<string, unknown> = {}): string {
  const count = params.count;
  const plural = typeof count === "number" ? `${key}_${count === 1 ? "one" : "other"}` : key;
  const message = messages[plural] ?? messages[key];
  // A key the screen asks for and the catalog does not hold is the failure this lane exists for,
  // except where the code itself passes a default and means it.
  if (message === undefined) {
    const fallback = params.defaultValue;
    assert.ok(typeof fallback === "string", `en.json is missing ${key}`);
    return fallback;
  }
  return message.replace(/\{\{\s*([^{}]+?)\s*\}\}/gu, (_all, name: string) => String(params[name] ?? ""));
}
type Translator = Parameters<typeof rulesetCombatEventLine>[2];
const t = translate as unknown as Translator;

// ── Every key the changed client code asks for exists ──

const keyPattern = /"((?:game\.combat\.ruleset|game\.ruleset\.(?:setup|import))\.[a-zA-Z0-9_.]+)"/gu;
const sources = [
  "packages/client/src/lib/ruleset-combat-log.ts",
  "packages/client/src/lib/ruleset-combat-menu.ts",
  "packages/client/src/lib/ruleset-combat-board.ts",
  "packages/client/src/components/game/RulesetCombatBoard.tsx",
  "packages/client/src/components/game/RulesetCombatMenu.tsx",
  "packages/client/src/components/game/RulesetCombatStatus.tsx",
  "packages/client/src/components/game/GameSetupRulesChooser.tsx",
  "packages/client/src/components/agents/RulesetImportReviewModal.tsx",
  "packages/client/src/features/chat-settings/sections/CombatStyleSection.tsx",
].map(readSource);
const referenced = new Set<string>();
for (const source of sources) for (const match of source.matchAll(keyPattern)) referenced.add(match[1]!);
for (const key of [
  "game.combat.ruleset.menu.flee",
  "game.combat.ruleset.status.order",
  "game.ruleset.setup.combatOwnRules",
  "game.ruleset.import.combatOwnRules",
  "game.combat.ruleset.preferenceIgnored",
  "game.combat.ruleset.preferencePositions",
  "game.combat.ruleset.board.nothingInReach",
  "game.combat.ruleset.status.movement",
]) {
  assert.ok(referenced.has(key), `the screen no longer asks for ${key}`);
}
for (const key of referenced) {
  const present = key in messages || (`${key}_one` in messages && `${key}_other` in messages);
  assert.ok(present, `en.json is missing ${key}`);
}
// The keys built at runtime from a kind, a reason or a refusal code are spelled out below, so the
// regex above cannot see them. They are checked where they are used, by rendering them.

// ── The example rulesets, parsed exactly as the Engine parses them ──

function parsed(text: string, edit: (doc: Record<string, any>) => void = () => {}): RulesetDefinition {
  const doc = JSON.parse(text) as Record<string, any>;
  edit(doc);
  const result = parseRulesetDefinition(doc);
  assert.ok(result.ok, `the example must stay usable: ${result.ok ? "" : result.issues.join("; ")}`);
  return result.definition;
}
const emberText = readSource("docs/examples/rulesets/ember-roads.json");
const fiveE = parsed(fiveEText);
const ember = parsed(emberText);

assert.equal(fiveE.coverage.combat, true, "the 5e example resolves its own fights and says so");
assert.equal(ember.coverage.combat, true, "and so does Ember Roads");

// The ruleset's own word for what an attack is rolled against, which is what the log prints.
assert.equal(rulesetValueLabel(fiveE, fiveE.combat!.defense), "Armor Class");
assert.equal(rulesetValueLabel(ember, ember.combat!.defense), "Guard");
assert.equal(rulesetValueLabel(ember, undefined), "");
assert.equal(rulesetValueLabel(ember, { const: 7 }), "", "a plain number has no name to give");

// ── Fixtures: two fights, one per ruleset ──

/** Dice written down in advance, so every number in a line below was decided, not guessed. */
function dice(...faces: number[]): RulesetCombatRoller {
  let index = 0;
  return (sides) => {
    assert.ok(index < faces.length, `the script ran out of dice (a d${sides} was asked for)`);
    return faces[index++]!;
  };
}
const build = (input: Record<string, unknown>): RulesetSheetBuild => rulesetSheetBuildSchema.parse(input);

const healEntries = [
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
] as unknown as RulesetCatalogEntry[];
const healRows = healEntries.flatMap((entry) => rowsFromCatalogEntry("spells", entry).map((row) => row.row));

const brenna: RulesetCombatantInput = {
  id: "brenna",
  name: "Brenna",
  side: "party",
  build: build({
    abilities: { str: 18, dex: 14, con: 16, int: 10, wis: 10, cha: 10 },
    saves: { str_save: "proficient", con_save: "proficient" },
    fields: { level: 7, ac: 18, speed: 30, hp_max: 60 },
    lists: {
      attacks: [
        { name: "Longsword", ability: "str", proficient: true, bonus: 0, damage: "1d8", damage_type: "slashing" },
      ],
    },
  }),
  live: {},
  catalogs: {},
};
const corwin: RulesetCombatantInput = {
  id: "corwin",
  name: "Corwin",
  side: "party",
  build: build({
    abilities: { str: 8, dex: 14, con: 12, int: 18, wis: 12, cha: 10 },
    saves: { int_save: "proficient", wis_save: "proficient" },
    fields: { level: 7, ac: 12, speed: 30, hp_max: 38, spellcasting_ability: "int", slots_max_1: 4 },
    lists: { spells: healRows },
  }),
  live: { pools: { hp: { value: 20 } } },
  catalogs: { spells: healEntries },
};
const lurker = (block: Partial<RulesetStatBlock> = {}): RulesetCombatantInput => ({
  id: "lurker",
  name: "Thorn Lurker",
  side: "enemy",
  block: {
    health: 12,
    defense: 13,
    initiativeModifier: 2,
    saves: { dex_save: 2 },
    actions: [
      {
        id: "thorns",
        name: "Thorns",
        budget: "action",
        toHit: 4,
        damage: { count: 1, sides: 6, flat: 2, type: "piercing" },
      },
    ],
    ...block,
  },
});

// ── Fixtures for the board ──
//
// A 5e caster whose spell lands as a shape, and an Ember Roads pair, so the same board code is
// proven in feet and in paces.

const fireballEntries = [
  {
    id: "fireball",
    label: "Fireball",
    rows: [{ list: "spells", values: { name: "Fireball", level: 3, prepared: true } }],
    mechanics: {
      kind: "attack",
      amount: { dice: "8d6" },
      damageType: "fire",
      save: { save: "dex_save", onSuccess: "half" },
      targetCount: 3,
      range: 150,
      area: { shape: "burst", size: 20 },
      cost: [{ pool: "slots_3", amount: 1 }],
    },
  },
] as unknown as RulesetCatalogEntry[];
const fireballRows = fireballEntries.flatMap((entry) => rowsFromCatalogEntry("spells", entry).map((row) => row.row));

const corwinWithFireball = (): RulesetCombatantInput => ({
  id: "corwin",
  name: "Corwin",
  side: "party",
  build: build({
    abilities: { str: 8, dex: 14, con: 12, int: 18, wis: 12, cha: 10 },
    saves: { int_save: "proficient", wis_save: "proficient" },
    fields: { level: 7, ac: 12, speed: 30, hp_max: 38, spellcasting_ability: "int", slots_max_3: 3 },
    lists: { spells: fireballRows },
  }),
  live: {},
  catalogs: { spells: fireballEntries },
});

const juno = (): RulesetCombatantInput => ({
  id: "juno",
  name: "Juno",
  side: "party",
  build: build({
    abilities: { brawn: 3, wits: 0, heart: 0 },
    fields: { toughness: 6 },
    lists: { gear: [{ name: "Road axe", swing: "brawn", damage: "1d6", harm: "cut" }] },
  }),
  live: {},
  catalogs: {},
});

const rustJackal = (): RulesetCombatantInput => ({
  id: "jackal",
  name: "Rust jackal",
  side: "enemy",
  block: {
    health: 10,
    defense: 6,
    initiativeModifier: 1,
    speed: 16,
    actions: [{ id: "bite", name: "Bite", budget: "act", toHit: 1, damage: { count: 1, sides: 4, flat: 1 } }],
  },
});

/** A view of exactly the shape the server sends, for the parts a line or a panel reads. A
 *  positioned fight is projected exactly as `directedRulesetView` projects one: the grid with the
 *  ruleset's own cell size, and everybody's cell and allowance. */
const viewOf = (
  state: RulesetEncounterState,
  events: DirectedRulesetEvent[] = [],
  board?: { definition: RulesetDefinition; actorId?: string },
): DirectedRulesetView => {
  const grid = board ? state.board?.grid : undefined;
  const distance = board?.definition.combat?.distance;
  return {
    ruleset: { ...state.ruleset },
    round: state.round,
    order: [...state.order],
    controller: "manual",
    ...(grid && distance
      ? { grid: { width: grid.width, height: grid.height, tiles: grid.tiles.map((row) => [...row]), distance } }
      : {}),
    ...(board?.actorId ? { actorId: board.actorId } : {}),
    combatants: state.combatants.map((combatant) => ({
      id: combatant.id,
      name: combatant.name,
      side: combatant.side,
      initiative: combatant.initiative,
      // The real numbers wherever the fixture knows the ruleset, as the server's projection reads them.
      health: board?.definition.combat
        ? rulesetCombatHealth(board.definition, board.definition.combat, combatant)
        : { value: 0, max: 0, temp: 0 },
      defense: combatant.defense,
      conditions: [],
      budgets: { ...combatant.budgets },
      down: combatant.down,
      dying: combatant.dying,
      stable: combatant.stable,
      defeated: combatant.defeated,
      ...(typeof combatant.x === "number" && typeof combatant.y === "number" ? { x: combatant.x, y: combatant.y } : {}),
      ...(combatant.movement !== undefined
        ? { movement: combatant.movement, movementLeft: combatant.movementLeft ?? 0 }
        : {}),
    })),
    ...(board?.actorId ? { options: menuOf(board.definition, state, board.actorId) } : {}),
    events: events.map((event, index) => ({ seq: index + 1, event })),
    adjustments: [],
  };
};

/** The menu exactly as the director builds it: every option with the ids it may be pointed at, and,
 *  for a shape, the cells it may be aimed at with everybody each aim would catch. */
const menuOf = (definition: RulesetDefinition, state: RulesetEncounterState, actorId: string) =>
  rulesetCombatOptions(definition, state, actorId).map((option) => {
    const aim = option.area ? rulesetAimCells(state, actorId, option.id) : [];
    return {
      ...option,
      targetIds: rulesetOptionTargets(definition, state, actorId, option),
      ...(aim.length > 0 ? { aim } : {}),
    };
  }) satisfies DirectedRulesetOption[];

const line = (definition: RulesetDefinition, state: RulesetEncounterState, event: DirectedRulesetEvent) =>
  rulesetCombatEventLine(event, rulesetCombatNames(definition, viewOf(state), t), t);

// ── A real 5e fight: a d20 against AC, and the arithmetic printed ──

{
  // Brenna 18 initiative, the Lurker 4: she swings first.
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 4242,
    combatants: [brenna, lurker()],
    roller: dice(16, 2),
  });
  const opening = state.opening;
  assert.equal(
    line(
      fiveE,
      state,
      opening.find((event) => event.type === "initiative")!,
    ),
    "Initiative: Brenna 18, Thorn Lurker 4.",
  );
  assert.equal(line(fiveE, state, { type: "round", round: 1 }), "Round 1.");
  assert.equal(line(fiveE, state, { type: "turn", actorId: "brenna", round: 1 }), "Brenna takes their turn.");
  {
    // A new round's line belongs to nobody's turn: the turn before it ended with the round.
    const [first, second] = state.order;
    const rich = rulesetRichLogLines(
      fiveE,
      viewOf(state, [
        { type: "turn", actorId: first!, round: 1 },
        { type: "round", round: 2 },
        { type: "turn", actorId: second!, round: 2 },
      ] as DirectedRulesetEvent[]),
      t as never,
    );
    assert.deepEqual(
      rich.map((one) => [one.round, one.turnOf]),
      [
        [1, first],
        [2, undefined],
        [2, second],
      ],
    );
  }

  {
    // The end card's count and its lines read one fate per foe: a fled foe, one sent away and one
    // down are each named once, and only the felled are counted beaten.
    const base = viewOf(state);
    const foe = base.combatants.find((one) => one.side !== "party")!;
    const foes = (["down", "left", "away"] as const).map((flag, index) => ({
      ...foe,
      id: `foe-${flag}`,
      name: `Foe ${index}`,
      [flag]: true,
    }));
    const ended = rulesetFoeFates({
      ...base,
      combatants: [...base.combatants.filter((one) => one.side === "party"), ...foes],
    });
    assert.deepEqual(
      ended.fates.map(([key, list]) => [key, list.map((one) => one.id)]),
      [
        ["endDefeated", ["foe-down"]],
        ["endGone", ["foe-left", "foe-away"]],
      ],
    );
    assert.equal(ended.beaten, 1, "the tally is the felled line's length");
    assert.equal(ended.total, 3);
    const fled = rulesetFoeFates({ ...base, combatants: [{ ...foe, left: true }] });
    assert.equal(fled.beaten, 0, "a fight every foe left alive beats none of them");
    // One that gave itself up is beaten, and listed as such, not as gone.
    const yielded = rulesetFoeFates({
      ...base,
      combatants: [
        { ...foe, id: "grakka", away: true, surrendered: true, defeated: true },
        { ...foe, id: "scavenger", left: true, away: true, defeated: true },
      ],
    });
    assert.deepEqual(
      yielded.fates.map(([key, list]) => [key, list.map((one) => one.id)]),
      [
        ["endSurrendered", ["grakka"]],
        ["endGone", ["scavenger"]],
      ],
    );
    assert.equal(yielded.beaten, 1);
  }

  const menu = menuOf(fiveE, state, "brenna");
  const sword = menu.find((option) => option.label === "Longsword")!;
  assert.ok(sword, "the sheet's own weapon is on the menu");
  assert.deepEqual(sword.targetIds, ["lurker"], "and it may only be pointed at the other side");

  // A 17 on the die, +5 from Strength and proficiency, against Armor Class 13: a hit for 5 + 4 = 9.
  const swing = applyRulesetCombatChoice(
    fiveE,
    state,
    { actorId: "brenna", optionId: sword.id, targetIds: ["lurker"] },
    dice(17, 5),
  );
  const names = rulesetCombatNames(fiveE, viewOf(swing.state), t);
  const printed = rulesetCombatLogLines(
    swing.events.map((event, index) => ({ seq: index + 1, event: event as DirectedRulesetEvent })),
    names,
    t,
  ).map((entry) => entry.text);
  assert.ok(
    printed.includes("Brenna attacks Thorn Lurker with Longsword: 17 + 7 = 24 against Armor Class 13, a hit."),
    `the attack line is not what it should be: ${JSON.stringify(printed)}`,
  );
  assert.ok(
    printed.includes("Thorn Lurker takes 9 slashing damage, and is on 3 of 12."),
    `the damage line is not what it should be: ${JSON.stringify(printed)}`,
  );
  assert.ok(
    !printed.some((line) => line.includes("Action left")),
    `what is left of a budget belongs to the status panel, not the log: ${JSON.stringify(printed)}`,
  );

  // The Engine's reasons for its picks are printed only with Debug on, after the step they explain.
  {
    const reasoned = [
      ...swing.events.map((event, index) => ({ seq: index + 1, event: event as DirectedRulesetEvent })),
      {
        seq: swing.events.length + 1,
        event: {
          type: "reasoning",
          actorId: "brenna",
          reasons: [{ why: "approach", targetId: "lurker", sprinted: true }],
        } as DirectedRulesetEvent,
      },
    ];
    const hidden = rulesetCombatLogLines(reasoned, names, t).map((entry) => entry.text);
    assert.ok(!hidden.some((text) => text.startsWith("Why ")), "no reasons without Debug");
    const shown = rulesetCombatLogLines(reasoned, names, t, -1, true).map((entry) => entry.text);
    assert.equal(shown.at(-1), "Why Brenna did that: nothing in reach, so it sprinted toward Thorn Lurker.");
    // Its own strengthening is said as its own, never as helping itself by name; and why it let a
    // moment go, the reason for a line the log never prints, is not said either.
    const more = [
      ...reasoned,
      {
        seq: reasoned.length + 1,
        event: { type: "reasoning", actorId: "brenna", reasons: [{ why: "support", targetId: "brenna" }] },
      },
      { seq: reasoned.length + 2, event: { type: "reasoning", actorId: "brenna", reasons: [{ why: "letGo" }] } },
    ] as typeof reasoned;
    const told = rulesetCombatLogLines(more, names, t, -1, true).map((entry) => entry.text);
    assert.equal(told.at(-1), "Why Brenna did that: makes itself stronger.");
    const richView = viewOf(
      swing.state,
      reasoned.map((entry) => entry.event),
    );
    assert.ok(!rulesetRichLogLines(fiveE, richView, t as never).some((one) => one.reason), "nor on the board's log");
    const richLast = rulesetRichLogLines(fiveE, richView, t as never, true).at(-1)!;
    assert.equal(richLast.reason, true, "drawn as an aside");
    assert.equal(richLast.text, "Why Brenna did that: nothing in reach, so it sprinted toward Thorn Lurker.");
  }

  // Only the lines that are new are handed back, so a screen prints a fight once.
  const all = swing.events.map((event, index) => ({ seq: index + 1, event: event as DirectedRulesetEvent }));
  assert.deepEqual(rulesetCombatLogLines(all, names, t, all.length), []);
  const everyLine = rulesetCombatLogLines(all, names, t);
  assert.equal(
    rulesetCombatLogLines(all, names, t, everyLine[0]!.seq).length,
    everyLine.length - 1,
    "asking for what came after the first printed line leaves exactly that one out",
  );

  // A moment nobody answered is left out of the log, offer and passing alike; one somebody is still
  // weighing is said.
  const offer = {
    type: "window",
    window: "w9",
    kind: "reaction",
    waiting: ["lurker"],
    sourceId: "brenna",
    moment: "used",
    label: "Longsword",
  } as unknown as DirectedRulesetEvent;
  const pass = { type: "pass", actorId: "lurker", window: "w9" } as unknown as DirectedRulesetEvent;
  assert.deepEqual(
    rulesetCombatLogLines(
      [
        { seq: 1, event: offer },
        { seq: 2, event: pass },
      ],
      names,
      t,
    ),
    [],
  );
  assert.equal(rulesetCombatLogLines([{ seq: 1, event: offer }], names, t).length, 1);
}

// ── The same code on Ember Roads: 2d6 against a Guard, and Grit for health ──

{
  const juno: RulesetCombatantInput = {
    id: "juno",
    name: "Juno",
    side: "party",
    build: build({
      abilities: { brawn: 2, wits: 1, heart: 0 },
      fields: { toughness: 2 },
      lists: { gear: [{ name: "Road axe", swing: "brawn", damage: "1d6", harm: "cut" }] },
    }),
    live: {},
    catalogs: {},
  };
  const hound: RulesetCombatantInput = {
    id: "ash",
    name: "Ash-hound",
    side: "enemy",
    block: {
      health: 5,
      defense: 5,
      initiativeModifier: 0,
      actions: [{ id: "bite", name: "Bite", budget: "act", toHit: 1, damage: { count: 1, sides: 4, flat: 1 } }],
    },
  };
  const state = createRulesetEncounter({
    definition: ember,
    seed: 11,
    combatants: [juno, hound],
    roller: dice(5, 4, 2, 1),
  });
  const menu = menuOf(ember, state, "juno");
  const axe = menu.find((option) => option.label === "Road axe")!;
  assert.ok(axe, "the sheet's own gear row is on the menu");
  const swing = applyRulesetCombatChoice(
    ember,
    state,
    { actorId: "juno", optionId: axe.id, targetIds: ["ash"] },
    dice(4, 3, 5),
  );
  const names = rulesetCombatNames(ember, viewOf(swing.state), t);
  const printed = swing.events.flatMap((event) => {
    const text = rulesetCombatEventLine(event as DirectedRulesetEvent, names, t);
    return text ? [text] : [];
  });
  assert.ok(
    printed.includes("Juno attacks Ash-hound with Road axe: 7 (4 + 3) + 2 = 9 against Guard 5, a hit."),
    `Ember Roads is not printed in its own terms: ${JSON.stringify(printed)}`,
  );
  assert.ok(
    printed.includes("Ash-hound takes 7 cut damage, and is on 0 of 5."),
    `the damage line is not what it should be: ${JSON.stringify(printed)}`,
  );
  assert.ok(printed.includes("Ash-hound is out of the fight."), JSON.stringify(printed));
  assert.ok(printed.includes("The fight is won."), JSON.stringify(printed));
  // Ember Roads has one budget and calls it Action: the ruleset's word, not this Engine's. The line
  // exists for a caller that wants it; the screen's own log leaves it to the status panel.
  assert.ok(printed.includes("Juno has 0 Action left."), JSON.stringify(printed));
  const onScreen = rulesetCombatLogLines(
    swing.events.map((event, index) => ({ seq: index + 1, event: event as DirectedRulesetEvent })),
    names,
    t,
  ).map((line) => line.text);
  assert.ok(!onScreen.some((line) => line.includes("Action left")), JSON.stringify(onScreen));

  // ── The recap a finished fight hands the Game Master ──
  const summary = rulesetEncounterSummary(ember, swing.state);
  assert.deepEqual(rulesetCombatRecapLines(ember, summary), [
    "Party on Ember Roads rules: Juno: 8/8 Grit",
    "Sheets: the Ember Roads sheets were kept up to date while the fight ran, so every cost is already paid. Do not change those numbers again.",
  ]);
}

// ── Every event a fight can report has a line ──

{
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 7,
    combatants: [brenna, corwin, lurker()],
    roller: dice(10, 8, 3),
  });
  const say = (event: DirectedRulesetEvent) => line(fiveE, state, event);

  const table: Array<[RulesetCombatEvent["type"] | "director" | "reasoning" | "callout", string | null]> = [
    ["initiative", say({ type: "initiative", entries: [{ actorId: "brenna", roll: [12], modifier: 2, total: 14 }] })],
    ["round", say({ type: "round", round: 3 })],
    ["turn", say({ type: "turn", actorId: "brenna", round: 3 })],
    [
      "attack",
      say({
        type: "attack",
        actorId: "brenna",
        targetId: "lurker",
        optionId: "sword",
        label: "Longsword",
        mode: "advantage",
        rolls: [7, 19],
        kept: 19,
        modifier: 5,
        total: 24,
        defense: 13,
        outcome: "critical",
      }),
    ],
    [
      "save",
      say({
        type: "save",
        actorId: "brenna",
        save: "con_save",
        rolls: [11, 4],
        kept: 4,
        modifier: -1,
        total: 3,
        difficulty: 13,
        success: false,
      }),
    ],
    [
      "damage",
      say({
        type: "damage",
        targetId: "lurker",
        sourceId: "brenna",
        damageType: "fire",
        rolls: [4, 4],
        flat: 0,
        amount: 8,
        dealt: 4,
        adjust: "resist",
        saved: true,
        toTemp: 2,
        health: 8,
        maxHealth: 12,
        critical: true,
      }),
    ],
    ["heal", say({ type: "heal", targetId: "corwin", rolls: [5], flat: 4, amount: 9, health: 29, maxHealth: 38 })],
    ["temporary", say({ type: "temporary", targetId: "brenna", rolls: [3], flat: 2, amount: 5 })],
    [
      "restored",
      say({ type: "restored", targetId: "corwin", pool: "Ki", rolls: [], flat: 2, amount: 2, value: 5, max: 7 }),
    ],
    ["condition", say({ type: "condition", targetId: "brenna", condition: "prone", active: true, reason: "applied" })],
    ["spend", say({ type: "spend", actorId: "corwin", pool: "slots_1", label: "1st-level slots", amount: 1 })],
    ["budget", say({ type: "budget", actorId: "brenna", budget: "bonus", left: 0 })],
    ["prayed", say({ type: "prayed", actorId: "corwin", optionId: "bless", label: "Bless" })],
    ["uses", say({ type: "uses", actorId: "lurker", optionId: "thorns", label: "Thorns", left: 1, of: 3 })],
    ["broke", say({ type: "broke", actorId: "corwin", optionId: "use:0", label: "Wand of sparks", roll: 1 })],
    [
      "recharged",
      say({
        type: "recharged",
        actorId: "corwin",
        optionId: "use:0",
        label: "Staff of the magi",
        roll: 20,
        rolls: [6],
        amount: 7,
      }),
    ],
    [
      "conjured",
      say({
        type: "conjured",
        actorId: "corwin",
        optionId: "ability:1:0",
        label: "Pact of the Blade",
        item: "Longsword",
      }),
    ],
    [
      "fake",
      say({
        type: "fake",
        actorId: "corwin",
        optionId: "use:0",
        label: "Potion of healing",
        truly: "Potion of poison",
      }),
    ],
    [
      "gate",
      say({
        type: "gate",
        actorId: "corwin",
        optionId: "use:1",
        label: "Scroll of fireball",
        check: "Arcana",
        rolls: [6],
        kept: 6,
        modifier: 3,
        total: 9,
        difficulty: 13,
        success: false,
      }),
    ],
    [
      "recharge",
      say({
        type: "recharge",
        actorId: "lurker",
        optionId: "thorns",
        label: "Thorns",
        rolls: [5],
        kept: 5,
        from: 5,
        back: true,
      }),
    ],
    ["signature", say({ type: "signature", actorId: "lurker", optionId: "wail", label: "Wail", cost: 2, left: 1 })],
    // The three the turn's own economy adds: a strike out of what one spend bought, a budget an
    // ability handed back, and something that added itself to a blow.
    ["strikes", say({ type: "strikes", actorId: "brenna", optionId: "sword", label: "Longsword", left: 1 })],
    [
      "gives",
      say({ type: "gives", actorId: "brenna", optionId: "surge", label: "Second Wind", budget: "action", left: 1 }),
    ],
    ["rider", say({ type: "rider", actorId: "brenna", targetId: "lurker", riderId: "sly", label: "Sly Strike" })],
    ["ashore", say({ type: "ashore", actorId: "brenna", to: { x: 4, y: 2 } })],
    [
      "presence",
      say({ type: "presence", actorId: "brenna", condition: "aware", within: 5280, kinds: ["Fiend", "Undead"] }),
    ],
    [
      "chance",
      say({
        type: "chance",
        actorId: "brenna",
        optionId: "x",
        label: "Divine Intervention",
        sides: 100,
        needed: 12,
        roll: 40,
        outcome: "failed",
      }),
    ],
    [
      "sustained",
      say({
        type: "sustained",
        actorId: "brenna",
        targetId: "lurker",
        condition: "poisoned",
        label: "Intimidating Presence",
      }),
    ],
    [
      "concentration",
      say({ type: "concentration", actorId: "corwin", label: "Bless", state: "ended", reason: "damage" }),
    ],
    ["standard", say({ type: "standard", actorId: "brenna", action: "help", targetId: "corwin" })],
    [
      "dying",
      say({
        type: "dying",
        actorId: "brenna",
        rolls: [12],
        kept: 12,
        difficulty: 10,
        successes: 2,
        failures: 1,
        result: "success",
      }),
    ],
    ["down", say({ type: "down", actorId: "brenna", dying: true })],
    [
      "dyingValue",
      say({ type: "dyingValue", actorId: "brenna", cause: "down", from: 0, to: 1, diesAt: 4, result: "dying" }),
    ],
    ["defeated", say({ type: "defeated", actorId: "lurker" })],
    ["revived", say({ type: "revived", actorId: "brenna", health: 1 })],
    ["stabilized", say({ type: "stabilized", targetId: "brenna", sourceId: "lurker" })],
    ["outcome", say({ type: "outcome", outcome: "victory" })],
    ["refused", say({ type: "refused", actorId: "brenna", optionId: "sword", reason: "no-budget" })],
    ["director", say({ type: "director", reason: "ruleset-unavailable", text: "The rules are gone." })],
    ["callout", say({ type: "callout", actorId: "corwin", targetId: "lurker", way: "critical" })],
    [
      "reasoning",
      say({
        type: "reasoning",
        actorId: "lurker",
        reasons: [
          { why: "finish", targetId: "brenna" },
          { why: "damage", targetId: "brenna", strength: "heavy" },
          { why: "walked", cells: 2 },
        ],
      }),
    ],
    // The four a fight on a board adds. The board itself is a later slice; the lines are here so a
    // positioned fight reads as a fight rather than as a gap in the log.
    [
      "move",
      say({
        type: "move",
        actorId: "brenna",
        from: { x: 1, y: 2 },
        to: { x: 4, y: 2 },
        path: [
          { x: 2, y: 2 },
          { x: 3, y: 2 },
          { x: 4, y: 2 },
        ],
        cost: 3,
        left: 3,
      }),
    ],
    [
      "opportunity",
      say({ type: "opportunity", actorId: "lurker", targetId: "brenna", label: "Barbed claw", budget: "reaction" }),
    ],
    ["window", say({ type: "window", window: "w1", kind: "reaction", waiting: ["lurker"], moverId: "brenna" })],
    ["pass", say({ type: "pass", actorId: "lurker", window: "w1" })],
    [
      "cancelled",
      say({ type: "cancelled", actorId: "brenna", optionId: "ability:0:0", label: "Fireball", byId: "lurker" }),
    ],
    ["cover", say({ type: "cover", targetId: "lurker", bonus: 2, defense: 15 })],
    [
      "hardness",
      say({ type: "hardness", targetId: "lurker", sourceId: "brenna", label: "Longsword", hardness: 6, dice: 4 }),
    ],
    [
      "symbol-spend",
      say({
        type: "symbol-spend",
        actorId: "brenna",
        rollerId: "brenna",
        targetId: "lurker",
        spendId: "rally",
        label: "Rally",
        symbol: "a",
        cost: 1,
        times: 2,
        onId: "lurker",
        setback: 2,
      }),
    ],
    [
      "recheck",
      say({
        type: "recheck",
        actorId: "lurker",
        targetId: "brenna",
        optionId: "claw",
        label: "Barbed claw",
        total: 20,
        defense: 23,
        outcome: "miss",
      }),
    ],
    [
      "area",
      say({
        type: "area",
        actorId: "corwin",
        optionId: "fireball",
        label: "Fireball",
        at: { x: 5, y: 3 },
        cells: [
          { x: 4, y: 3 },
          { x: 5, y: 3 },
          { x: 6, y: 3 },
        ],
      }),
    ],
    [
      "contest",
      say({
        type: "contest",
        actorId: "brenna",
        targetId: "lurker",
        optionId: "contest:grapple",
        label: "Grapple",
        attacker: { check: "might", rolls: [14], modifier: 7, total: 21 },
        defender: { check: "agility", rolls: [9], modifier: 2, total: 11 },
        winner: "actor",
      }),
    ],
    [
      "pushed",
      say({
        type: "pushed",
        actorId: "brenna",
        targetId: "lurker",
        from: { x: 3, y: 2 },
        to: { x: 4, y: 2 },
        path: [{ x: 4, y: 2 }],
      }),
    ],
    [
      "teleported",
      say({ type: "teleported", actorId: "brenna", from: { x: 3, y: 2 }, to: { x: 6, y: 1 }, label: "Misty Step" }),
    ],
    ["slain", say({ type: "slain", actorId: "brenna", targetId: "lurker", label: "Mace of Disruption" })],
    ["dropped", say({ type: "dropped", actorId: "brenna", targetId: "lurker", label: "Quivering Palm" })],
    [
      "lowered",
      say({
        type: "lowered",
        actorId: "brenna",
        targetId: "lurker",
        label: "Cutting Words",
        to: "Bite",
        rolls: [4],
        by: 4,
        total: 12,
      }),
    ],
    ["evaded", say({ type: "evaded", targetId: "brenna", label: "Fire Breath" })],
    [
      "altered",
      say({
        type: "altered",
        actorId: "brenna",
        optionId: "ability:0:1",
        label: "Fireball",
        alters: ["Careful Spell", "Empowered Spell"],
      }),
    ],
    [
      "refilled",
      say({
        type: "refilled",
        actorId: "brenna",
        label: "Superior Inspiration",
        pool: "Bardic Inspiration",
        now: "1/5",
      }),
    ],
    ["rerolled", say({ type: "rerolled", actorId: "brenna", label: "Lucky", face: 1, to: 14 })],
    [
      "rescued",
      say({ type: "rescued", actorId: "brenna", optionId: "ability:0:1", label: "Indomitable", by: "reroll" }),
    ],
    ["charged", say({ type: "charged", actorId: "lurker", targetId: "brenna", label: "Gore" })],
    ["fell", say({ type: "fell", targetId: "lurker", levels: 2 })],
    ["daze", say({ type: "daze", targetId: "lurker", sourceId: "brenna", damage: 4, over: 3 })],
    ["skip", say({ type: "skip", actorId: "lurker", reason: "daze" })],
    ["resized", say({ type: "resized", targetId: "lurker", size: "large", label: "Large" })],
    ["compelled", say({ type: "compelled", actorId: "lurker", condition: "incapacitated", roll: 2, does: "nothing" })],
    ["split", say({ type: "split", actorId: "lurker", ids: ["brenna"], health: 20 })],
    ["lent", say({ type: "lent", actorId: "brenna", calledId: "lurker", label: "Bite" })],
    ["raisedMax", say({ type: "raisedMax", targetId: "lurker", condition: "incapacitated", amount: 5 })],
    ["ray", say({ type: "ray", actorId: "brenna", targetId: "lurker", label: "Prismatic Spray", ray: "Red", roll: 1 })],
    [
      "steered",
      say({
        type: "steered",
        actorId: "brenna",
        label: "Compulsion",
        condition: "incapacitated",
        targetIds: ["lurker"],
      }),
    ],
    [
      "wasted",
      say({ type: "wasted", actorId: "lurker", condition: "incapacitated", budget: "action", label: "Action" }),
    ],
    ["massiveDeath", say({ type: "massiveDeath", actorId: "brenna" })],
    ["pushBraced", say({ type: "pushBraced", actorId: "brenna", label: "Dwarven Plate", cells: 2 })],
    ["knockedOut", say({ type: "knockedOut", actorId: "lurker", sourceId: "brenna" })],
    ["itemsMade", say({ type: "itemsMade", actorId: "brenna", label: "Goodberry", count: 10 })],
    ["itemsVanished", say({ type: "itemsVanished", actorId: "brenna", label: "Iron Bar", count: 1 })],
    ["morale", say({ type: "morale", actorId: "lurker", trigger: "hurt", outcome: "flee", roll: 9, score: 7 })],
    ["fled", say({ type: "fled", actorId: "lurker" })],
    ["moraleCheck", say({ type: "moraleCheck", actorId: "lurker", trigger: "leader-down" })],
    ["temperamentShift", say({ type: "temperamentShift", actorId: "lurker", to: "methodical", on: "bloodied" })],
    ["holdsGround", say({ type: "holdsGround", actorId: "lurker" })],
    [
      "reflected",
      say({
        type: "reflected",
        targetId: "lurker",
        sourceId: "brenna",
        label: "Ray",
        by: "Carapace",
        roll: 3,
        back: false,
      }),
    ],
    ["letFall", say({ type: "letFall", actorId: "brenna", condition: "incapacitated", labels: ["Mace", "Shield"] })],
    ["pickedUp", say({ type: "pickedUp", actorId: "brenna", label: "Mace" })],
    ["drew", say({ type: "drew", actorId: "brenna", label: "Mace", stowed: ["Spear"] })],
    [
      "takenAway",
      say({ type: "takenAway", actorId: "brenna", targetId: "lurker", label: "Telekinesis", labels: ["Mace"] }),
    ],
    ["averted", say({ type: "averted", actorId: "brenna", holderId: "lurker" })],
    ["sanctuary", say({ type: "sanctuary", actorId: "lurker", holderId: "brenna", label: "Gore" })],
    [
      "section",
      say({
        type: "section",
        actorId: "brenna",
        label: "Mace",
        wall: "Wall of Ice",
        outcome: "hit",
        dealt: 7,
        health: 23,
      }),
    ],
    [
      "prop",
      say({ type: "prop", actorId: "brenna", label: "Mace", prop: "Oil Jar", outcome: "hit", dealt: 3, health: 2 }),
    ],
    [
      "track",
      say({
        type: "track",
        targetId: "lurker",
        sourceId: "brenna",
        track: "exhaustion",
        label: "Exhaustion",
        from: 2,
        to: 1,
      }),
    ],
    ["unsealed", say({ type: "unsealed", targetId: "lurker", sourceId: "brenna", amount: 5, maxHealth: 30 })],
    ["dismissed", say({ type: "dismissed", actorId: "brenna", targetId: "lurker", label: "Dismissal" })],
    ["returned", say({ type: "returned", targetId: "lurker" })],
    [
      "checkEnded",
      say({ type: "checkEnded", actorId: "lurker", condition: "poisoned", difficulty: 20, total: 21, success: true }),
    ],
    ["sphere", say({ type: "sphere", actorId: "lurker", how: "rolled", cells: 3 })],
    ["sphere", say({ type: "sphere", actorId: "brenna", how: "lifted", targetId: "lurker" })],
    ["sphere", say({ type: "sphere", actorId: "brenna", how: "put-down", targetId: "lurker" })],
    ["lair", say({ type: "lair", actorId: "lurker", optionId: "quake", label: "Tremor" })],
    ["legendaryResistance", say({ type: "legendaryResistance", actorId: "lurker", save: "dex_save", left: 2 })],
    ["boardEvent", say({ type: "boardEvent", id: "e1", label: "The tide", cells: 2 })],
    ["lightRule", say({ type: "lightRule", actorId: "lurker", light: "sunlight", rounds: 2 })],
    ["hangsOn", say({ type: "hangsOn", actorId: "lurker", label: "Hourglass", left: 0 })],
    ["auraGrows", say({ type: "auraGrows", actorId: "lurker", condition: "poisoned", distance: 30 })],
    ["felled", say({ type: "felled", actorId: "lurker", label: "Held Ground" })],
    ["shaped", say({ type: "shaped", targetId: "brenna", condition: "wild_shape", form: "Brown Bear" })],
    ["shaped", say({ type: "shaped", targetId: "brenna", condition: "wild_shape", form: "Brown Bear", gone: true })],
    ["shaped", say({ type: "shaped", targetId: "lurker", condition: "polymorph", form: "Toad", refused: true })],
    ["sentAway", say({ type: "sentAway", actorId: "brenna", ids: ["lurker"], reason: "rounds" })],
    ["turnedOn", say({ type: "turnedOn", actorId: "brenna", ids: ["lurker"] })],
    ["deathBurst", say({ type: "deathBurst", actorId: "lurker", label: "Death Burst" })],
    ["turnRoll", say({ type: "turnRoll", actorId: "lurker", roll: 6, atLeast: 6, conditions: ["berserk"] })],
    ["rampage", say({ type: "rampage", actorId: "lurker", label: "Bite", cells: 3 })],
    ["headLost", say({ type: "headLost", actorId: "lurker", left: 4 })],
    ["corroded", say({ type: "corroded", actorId: "brenna", targetId: "lurker", label: "Longsword", penalty: 2 })],
    [
      "corroded",
      say({ type: "corroded", actorId: "brenna", targetId: "lurker", label: "Longsword", penalty: 5, destroyed: true }),
    ],
    [
      "corroded",
      say({ type: "corroded", actorId: "brenna", targetId: "lurker", label: "Arrow", penalty: 0, ammunition: true }),
    ],
    ["headsGrow", say({ type: "headsGrow", actorId: "lurker", grown: 2, heads: 6 })],
    ["headsGrow", say({ type: "headsGrow", actorId: "lurker", grown: 0, heads: 4, burned: true })],
    ["goesAt", say({ type: "goesAt", actorId: "lurker", condition: "berserk", targetId: "lurker" })],
    ["inside", say({ type: "inside", targetId: "brenna", holderId: "lurker" })],
    ["inside", say({ type: "inside", targetId: "brenna", holderId: "lurker", out: true })],
    ["mount", say({ type: "mount", riderId: "brenna", mountId: "lurker" })],
    ["breath", say({ type: "breath", actorId: "brenna", held: 3, lasts: 0 })],
    ["breath", say({ type: "breath", actorId: "brenna", held: 0, lasts: 2 })],
    ["breath", say({ type: "breath", actorId: "brenna", held: 0, lasts: 0 })],
    ["mount", say({ type: "mount", riderId: "brenna", mountId: "lurker", off: true })],
    ["mount", say({ type: "mount", riderId: "brenna", mountId: "lurker", off: true, fell: true })],
    ["regenerates", say({ type: "regenerates", actorId: "lurker", amount: 10 })],
    ["regenerates", say({ type: "regenerates", actorId: "lurker", amount: 0, stopped: true })],
    ["reaped", say({ type: "reaped", actorId: "lurker", sourceId: "brenna" })],
    ["called", say({ type: "called", actorId: "lurker", label: "Jars Burst", ids: ["brenna"] })],
    [
      "drawn",
      say({
        type: "drawn",
        actorId: "lurker",
        targetId: "brenna",
        from: { x: 1, y: 1 },
        to: { x: 3, y: 1 },
        path: [
          { x: 2, y: 1 },
          { x: 3, y: 1 },
        ],
      }),
    ],
    ["growth", say({ type: "growth", actorId: "brenna", label: "Shears", cells: 1, by: "cut" })],
    ["left", say({ type: "left", actorId: "lurker", label: "Teleport" })],
    [
      "teleportRoll",
      say({
        type: "teleportRoll",
        actorId: "lurker",
        label: "Teleport",
        row: "Seen casually",
        roll: 12,
        outcome: "mishap",
      }),
    ],
    ["surprised", say({ type: "surprised", actorIds: ["brenna", "lurker"] })],
    ["surpriseOver", say({ type: "surpriseOver", actorId: "lurker" })],
    ["extraTurn", say({ type: "extraTurn", actorId: "brenna", initiative: 7, label: "Thief's Reflexes" })],
    ["added", say({ type: "added", actorId: "brenna", targetId: "lurker", label: "Divine Smite", to: "Longsword" })],
    [
      "healthPool",
      say({ type: "healthPool", actorId: "brenna", label: "Sleep", rolls: [8, 7], total: 15, affected: ["lurker"] }),
    ],

    ["summon", say({ type: "summon", actorId: "corwin", label: "Spiritual Weapon", outcome: "appeared" })],
    ["flew", say({ type: "flew", actorId: "lurker", from: 0, to: 1, cost: 1, left: 5 })],
    [
      "rolledTable",
      say({ type: "rolledTable", actorId: "corwin", label: "Confusion", roll: 7, of: 10, result: "Wanders" }),
    ],
    ["strikesRolled", say({ type: "strikesRolled", actorId: "lurker", label: "Rotting Touch", dice: "1d4", count: 3 })],
    [
      "carried",
      say({
        type: "carried",
        actorId: "corwin",
        targetId: "lurker",
        label: "Telekinesis",
        from: { x: 3, y: 1 },
        to: { x: 5, y: 1 },
        rises: 1,
      }),
    ],
    ["lifted", say({ type: "lifted", targetId: "lurker", from: 0, to: 20 })],
    ["controlled", say({ type: "controlled", targetId: "lurker", sourceId: "brenna", active: true })],
    ["reformed", say({ type: "reformed", actorId: "brenna", label: "Rod of Lordly Might", form: "Flame tongue" })],
    ["seenThrough", say({ type: "seenThrough", actorId: "brenna", targetId: "lurker", label: "Fire Bolt" })],
    ["storedCast", say({ type: "storedCast", actorId: "brenna", label: "Cure Wounds", targetId: "brenna" })],
    ["lift", say({ type: "lift", actorId: "lurker", up: true })],
    ["delay", say({ type: "delay", actorId: "corwin", label: "Fireball", outcome: "held", roll: 14, needed: 11 })],
    ["casting", say({ type: "casting", actorId: "corwin", label: "Symbol", outcome: "continued", left: 3 })],
    [
      "counter",
      say({
        type: "counter",
        actorId: "corwin",
        targetId: "lurker",
        label: "Fireball",
        level: 5,
        reach: 3,
        rolls: [12],
        kept: 12,
        modifier: 4,
        total: 16,
        difficulty: 15,
        success: true,
      }),
    ],
    ["shift", say({ type: "shift", actorId: "brenna", amount: 3, total: 9, reason: "gained", sourceId: "lurker" })],
    ["shot", say({ type: "shot", actorId: "brenna", optionId: "item:0", label: "Longbow", left: 11 })],
    [
      "reload",
      say({ type: "reload", actorId: "brenna", optionId: "reload:1", label: "Pistol", loaded: 6, of: 6, drew: 2 }),
    ],
    ["recovered", say({ type: "recovered", actorId: "brenna", label: "Arrows", count: 3 })],
    [
      "zone",
      say({
        type: "zone",
        actorId: "brenna",
        label: "Cloudkill",
        outcome: "struck",
        targetId: "lurker",
        trigger: "enter",
      }),
    ],
    [
      "switch",
      say({ type: "switch", actorId: "brenna", optionId: "switch:0", label: "Flame Tongue: Flames", on: true }),
    ],
    // Hiding, and looking (1.287).
    [
      "search",
      say({
        type: "search",
        actorId: "lurker",
        label: "Detect",
        check: { check: "perception", rolls: [12], modifier: 3, total: 15 },
        found: ["brenna"],
      }),
    ],
    ["revealed", say({ type: "revealed", actorId: "brenna", byIds: ["lurker"], reason: "attack" })],
    // Ready (1.288).
    ["ready", say({ type: "ready", actorId: "brenna", label: "Sword", on: "comes", outcome: "readied" })],
    // Held Ground let go mid-fight, and a debt coming due (1.330).
    ["heldGroundReleased", say({ type: "heldGroundReleased", label: "The Wheel", died: ["lurker"], down: ["brenna"] })],
    [
      "owing",
      say({
        type: "owing",
        actorId: "brenna",
        rolls: [4, 12],
        bonus: 1,
        successes: 1,
        failures: 1,
        result: "safe",
      }),
    ],
    // A prop lit again (1.332).
    ["relit", say({ type: "relit", actorId: "brenna", propId: "p1", label: "Bonfire", cells: 9 })],
    // Illusory duplicates (1.505), a blink (1.506), stopped time (1.507), stepping in (1.509).
    [
      "duplicate",
      say({ type: "duplicate", actorId: "lurker", targetId: "brenna", roll: 6, needed: 6, diverted: true }),
    ],
    ["blink", say({ type: "blink", actorId: "brenna", label: "Blink", roll: 14, needed: 11, vanished: true })],
    ["timeStop", say({ type: "timeStop", actorId: "brenna", label: "Time Stop", turns: 3 })],
    [
      "tookAim",
      say({
        type: "tookAim",
        actorId: "brenna",
        targetId: "corwin",
        sourceId: "lurker",
        label: "Arrow-Catching Shield",
      }),
    ],
    [
      "absorbed",
      say({ type: "absorbed", targetId: "brenna", sourceId: "lurker", label: "Fire Bolt", level: 1, by: "Rod" }),
    ],
    ["stored", say({ type: "stored", actorId: "brenna", holderId: "brenna", label: "Shield", by: "Ring", level: 1 })],
    ["turnedBack", say({ type: "turnedBack", targetId: "brenna", sourceId: "lurker", label: "Hold", by: "Ring" })],
    [
      "cut",
      say({
        type: "cut",
        actorId: "brenna",
        holderId: "corwin",
        label: "Dagger",
        condition: "netted",
        outcome: "hit",
        dealt: 5,
        left: 0,
        freed: true,
      }),
    ],
    ["setAside", say({ type: "setAside", targetId: "lurker", label: "Antimagic Field" })],
    ["itemSpent", say({ type: "itemSpent", actorId: "brenna", label: "Figurine of Wondrous Power" })],
    ["missileKept", say({ type: "missileKept", actorId: "brenna", label: "Arrow" })],
    ["backfired", say({ type: "backfired", actorId: "brenna", label: "Horn of Blasting", roll: 7, destroyed: true })],
    ["arrived", say({ type: "arrived", actorId: "brenna", ids: ["lurker"] })],
    ["alongside", say({ type: "alongside", actorId: "brenna", label: "Staff: Thunderclap", to: "Staff: Both" })],
  ];
  const printed = new Map(table);
  assert.equal(printed.get("relit"), "Brenna lights Bonfire again.");
  assert.equal(printed.get("itemSpent"), "Brenna's Figurine of Wondrous Power is spent for good.");
  assert.equal(printed.get("missileKept"), "Brenna catches the Arrow and keeps it.");
  // A trap disarmed, or not (1.669).
  const tried = { check: "thieves", rolls: [12], modifier: 3, total: 15 };
  assert.equal(
    say({ type: "zone", actorId: "lurker", label: "Glyph", outcome: "disarmed", targetId: "brenna", check: tried }),
    "Brenna disarms Thorn Lurker’s Glyph (12 + 3 = 15).",
  );
  assert.equal(
    say({
      type: "zone",
      actorId: "lurker",
      label: "Glyph",
      outcome: "disarm-failed",
      targetId: "brenna",
      check: tried,
    }),
    "Brenna fails to disarm Thorn Lurker’s Glyph (12 + 3 = 15).",
  );
  // A zone closed by its caster, and spreading (1.637).
  assert.equal(
    say({ type: "zone", actorId: "brenna", label: "Eversmoking Bottle", outcome: "closed" }),
    "Brenna closes Eversmoking Bottle.",
  );
  assert.equal(
    say({ type: "zone", actorId: "brenna", label: "Eversmoking Bottle", outcome: "spread" }),
    "Brenna’s Eversmoking Bottle spreads wider.",
  );
  assert.equal(printed.get("backfired"), "Horn of Blasting backfires on Brenna and is destroyed (a 7 on the d100).");
  assert.equal(printed.get("arrived"), "Brenna's call brings Thorn Lurker.");
  assert.equal(printed.get("duplicate"), "Thorn Lurker's attack turns onto one of Brenna's duplicates (6, needing 6).");
  assert.equal(
    say({
      type: "duplicate",
      actorId: "lurker",
      targetId: "brenna",
      roll: 6,
      needed: 6,
      diverted: true,
      lost: true,
      left: 2,
    }),
    "Thorn Lurker destroys one of Brenna's duplicates; 2 left.",
  );
  assert.equal(printed.get("blink"), "Brenna rolls 14 for Blink (needing 11) and vanishes until their next turn.");
  assert.equal(printed.get("timeStop"), "Brenna's Time Stop stops time: 3 turns in a row.");
  assert.equal(
    say({ type: "timeStop", actorId: "brenna", label: "Time Stop", ended: "affected" }),
    "Brenna's Time Stop ends: what they did reached somebody else.",
  );
  assert.equal(
    printed.get("tookAim"),
    "Brenna steps in with Arrow-Catching Shield: Thorn Lurker's attack at Corwin is aimed at them instead.",
  );
  assert.equal(
    printed.get("heldGroundReleased"),
    "The Wheel lets go: death is held here no longer. Thorn Lurker died. Down and dying now: Brenna.",
  );
  assert.equal(printed.get("owing"), "Brenna's debt comes due, 2 saves (5, 13), and they live.");
  assert.equal(printed.get("search"), "Thorn Lurker uses Detect (12 + 3 = 15) and finds Brenna.");
  assert.equal(
    say({
      type: "search",
      actorId: "lurker",
      label: "Detect",
      check: { check: "perception", rolls: [12], modifier: 3, total: 15 },
      found: [],
      apart: [
        {
          ids: ["brenna"],
          check: { check: "perception", rolls: [12, 2], modifier: 3, total: 5, mode: "disadvantage" },
        },
      ],
    })?.startsWith("Thorn Lurker uses Detect (12 + 3 = 15) and finds nobody. Looking for Brenna: "),
    true,
  );
  assert.equal(printed.get("revealed"), "Brenna attacks and gives away where they were hiding.");
  assert.equal(printed.get("ready"), "Brenna readies Sword for an enemy coming in reach.");
  assert.equal(
    say({ type: "ready", actorId: "brenna", label: "Sword", on: "acts", outcome: "lost" }),
    "Brenna loses the readied Sword with their concentration.",
  );
  assert.equal(
    say({ type: "revealed", actorId: "brenna", byIds: ["lurker"], reason: "seen" }),
    "Thorn Lurker spots Brenna.",
  );
  assert.equal(
    say({
      type: "standard",
      actorId: "brenna",
      action: "hide",
      check: { check: "stealth", rolls: [10], modifier: 3, total: 13 },
      from: ["lurker"],
    }),
    "Brenna hides (10 + 3 = 13), unseen by Thorn Lurker.",
  );
  assert.equal(
    say({
      type: "standard",
      actorId: "lurker",
      action: "search",
      check: { check: "perception", rolls: [4], modifier: 3, total: 7 },
      found: [],
    }),
    "Thorn Lurker searches (4 + 3 = 7) and finds nobody.",
  );
  for (const [type, text] of table) {
    assert.ok(text && text.length > 0, `a "${type}" event prints nothing`);
  }

  // The exact strings, so rewording one is a decision rather than an accident.
  assert.equal(printed.get("window"), "Brenna breaks away, and Thorn Lurker may strike.");
  assert.equal(printed.get("restored"), "Corwin gets back 2 Ki, and is on 5 of 7.");
  assert.equal(printed.get("broke"), "Wand of sparks breaks (a 1 on its die).");
  assert.equal(
    say({
      type: "broke",
      actorId: "corwin",
      optionId: "use:0",
      label: "Staff of striking",
      roll: 1,
      becomes: "Quarterstaff",
    }),
    "Staff of striking becomes Quarterstaff (a 1 on its die).",
  );
  assert.equal(printed.get("recharged"), "Staff of the magi gets 7 charges back (a 20 on its die).");
  assert.equal(printed.get("fake"), "The Potion of healing was really Potion of poison.");
  assert.equal(printed.get("conjured"), "Corwin uses Pact of the Blade and holds Longsword.");
  assert.equal(
    say({ type: "conjured", actorId: "corwin", optionId: "ability:1:0", label: "", item: "Longsword", gone: true }),
    "Corwin's Longsword vanishes.",
  );
  assert.equal(
    say({
      type: "fake",
      actorId: "corwin",
      optionId: "use:0",
      label: "Bag of holding",
      truly: "Bag of devouring",
      dud: true,
    }),
    "The Bag of holding was really Bag of devouring, and it did nothing.",
  );
  assert.equal(
    printed.get("gate"),
    "Corwin rolls Arcana to use Scroll of fireball: 6 + 3 = 9 against 13, a failure. It is used up for nothing.",
  );
  assert.equal(printed.get("cancelled"), "Thorn Lurker stops Brenna: Fireball never happens.");
  assert.equal(
    printed.get("hardness"),
    "Brenna's Longsword lands on Thorn Lurker with 4 dice, below a hardness of 6, and does nothing.",
  );
  // A ruleset with no symbols names one by its id.
  assert.equal(
    printed.get("symbol-spend"),
    "Brenna spends 2 a: Rally ×2. Thorn Lurker throws 2 dice more as setback on their next roll.",
  );
  assert.equal(printed.get("shot"), "Longbow: 11 left to shoot.");
  assert.equal(
    line(fiveE, state, { type: "shot", actorId: "brenna", optionId: "item:1", label: "Pistol", left: 5, of: 6 }),
    "Pistol: 5 of 6 loaded.",
  );
  assert.equal(printed.get("reload"), "Brenna loads 2 into Pistol: 6 of 6 loaded.");
  assert.equal(
    line(fiveE, state, { type: "reload", actorId: "brenna", optionId: "reload:1", label: "Pistol", loaded: 6, of: 6 }),
    "Brenna reloads Pistol: 6 of 6 loaded.",
  );
  assert.equal(printed.get("recovered"), "Brenna picks up 3 of their Arrows after the fight.");
  assert.equal(
    line(fiveE, state, {
      type: "window",
      window: "w3",
      kind: "reaction",
      waiting: ["lurker"],
      sourceId: "brenna",
      moment: "aimed",
      label: "Fireball",
    }),
    "Brenna aims Fireball at Thorn Lurker, who may answer.",
  );
  assert.equal(
    line(fiveE, state, {
      type: "window",
      window: "w4",
      kind: "reaction",
      waiting: ["lurker"],
      sourceId: "brenna",
      moment: "harmed",
      label: "Fireball",
    }),
    "Fireball hurts Thorn Lurker, who may answer.",
  );
  assert.equal(
    line(fiveE, state, {
      type: "window",
      window: "w5",
      kind: "reaction",
      waiting: ["lurker"],
      sourceId: "brenna",
      moment: "falls",
      label: "fall",
    }),
    "Brenna falls, and Thorn Lurker may answer.",
  );
  assert.equal(printed.get("pass"), "Thorn Lurker lets the moment go by.");
  assert.equal(
    line(fiveE, state, { type: "window", window: "w2", kind: "signature", waiting: ["lurker"] }),
    "The fight pauses between turns, and Thorn Lurker may take a legendary action.",
  );
  assert.equal(printed.get("initiative"), "Initiative: Brenna 14.");
  assert.equal(printed.get("round"), "Round 3.");
  assert.equal(printed.get("turn"), "Brenna takes their turn.");
  assert.equal(
    printed.get("attack"),
    "Brenna attacks Thorn Lurker with Longsword: 19 (rolled 7, 19, with advantage) + 5 = 24 against Armor Class 13, a critical hit.",
  );
  assert.equal(printed.get("save"), "Brenna rolls Constitution save: 4 (rolled 11, 4) - 1 = 3 against 13, a failure.");
  assert.equal(
    printed.get("damage"),
    "Thorn Lurker takes 4 fire damage, and is on 8 of 12. A critical hit. Resisted. Halved by the save. 2 of it came off temporary points.",
  );
  assert.equal(printed.get("heal"), "Corwin recovers 9, and is on 29 of 38.");
  assert.equal(printed.get("temporary"), "Brenna gains 5 temporary points.");
  // Lost with the condition that gave them (1.274).
  assert.equal(
    say({ type: "temporary", targetId: "brenna", rolls: [], flat: 0, amount: 4, lost: true }),
    "Brenna loses the last 4 temporary points.",
  );
  assert.equal(printed.get("condition"), "Brenna gains Prone.");
  assert.equal(printed.get("spend"), "Corwin spends 1 1st-level slots.");
  assert.equal(printed.get("budget"), "Brenna has 0 Bonus action left.");
  assert.equal(printed.get("uses"), "Thorns: 1 of 3 left.");
  assert.equal(printed.get("prayed"), "Corwin prays: Bless.");
  assert.equal(printed.get("recharge"), "Thorns is ready again: 5, needing 5.");
  assert.equal(printed.get("signature"), "Thorn Lurker takes a legendary action: Wail, for 2 points, with 1 left.");
  assert.equal(printed.get("strikes"), "Brenna swings with Longsword, with 1 strike left.");
  assert.equal(printed.get("gives"), "Brenna uses Second Wind and has 1 Action.");
  assert.equal(printed.get("rider"), "Thorn Lurker also takes Sly Strike.");
  assert.equal(printed.get("ashore"), "Brenna cannot stop on the water and comes out at 4, 2.");
  assert.equal(printed.get("presence"), "Brenna senses Fiend, Undead within 5280.");
  assert.equal(printed.get("chance"), "Brenna's Divine Intervention fails: 40 on a d100, needing 12 or less.");
  assert.equal(printed.get("sustained"), "Brenna keeps Thorn Lurker Poisoned with Intimidating Presence.");
  // The last strike of a spend says so rather than promising none left.
  assert.equal(
    line(fiveE, state, { type: "strikes", actorId: "brenna", optionId: "sword", label: "Longsword", left: 0 }),
    "Brenna swings with Longsword, the last of the strikes.",
  );
  assert.equal(printed.get("concentration"), "Corwin loses hold of Bless.");
  assert.equal(printed.get("standard"), "Brenna helps Corwin.");
  assert.equal(printed.get("dying"), "Brenna passes a roll against death: 12 against 10. 2 passed, 1 failed.");
  assert.equal(printed.get("down"), "Brenna goes down and is fighting to hold on.");
  assert.equal(printed.get("defeated"), "Thorn Lurker is out of the fight.");
  assert.equal(printed.get("revived"), "Brenna is back up on 1.");
  assert.equal(printed.get("stabilized"), "Thorn Lurker stabilizes Brenna.");
  assert.equal(printed.get("outcome"), "The fight is won.");
  assert.equal(printed.get("refused"), "Brenna could not do that: They have nothing left to spend on it this turn.");
  assert.equal(printed.get("director"), "The fight stopped here: The rules are gone.");
  assert.equal(
    printed.get("callout"),
    "Corwin calls out: Thorn Lurker can't defend itself, so every blow from beside it is a critical hit!",
  );
  assert.equal(
    say({ type: "callout", actorId: "corwin", targetId: "lurker", way: "advantage" }),
    "Corwin calls out: Thorn Lurker is wide open, so attack it now!",
  );
  assert.equal(
    printed.get("reasoning"),
    "Why Thorn Lurker did that: likely takes Brenna out of the fight; heavy damage to Brenna; walked 2 first to act from there.",
  );
  assert.equal(printed.get("move"), "Brenna moves to 4, 2 for 3 and has 3 left.");
  // A jump is a move that says so (1.499).
  assert.equal(
    say({
      type: "move",
      actorId: "brenna",
      from: { x: 1, y: 2 },
      to: { x: 3, y: 2 },
      path: [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
      ],
      cost: 2,
      left: 4,
      jumped: true,
    }),
    "Brenna jumps to 3, 2 for 2 and has 4 left.",
  );
  assert.equal(printed.get("opportunity"), "Thorn Lurker strikes at Brenna with Barbed claw as they move away.");
  assert.equal(printed.get("cover"), "Thorn Lurker is under cover, which adds 2 for a defense of 15.");
  // Who it catches is said by the lines that follow; squares and cell counts read like the Engine's own notes.
  assert.equal(printed.get("area"), "Corwin aims Fireball.");
  assert.equal(
    printed.get("contest"),
    "Brenna tries Grapple on Thorn Lurker: 14 + 7 = 21 with Athletics against 9 + 2 = 11 with Acrobatics, and wins.",
  );
  assert.equal(printed.get("slain"), "Brenna's Mace of Disruption destroys Thorn Lurker outright.");
  assert.equal(printed.get("dropped"), "Brenna's Quivering Palm drops Thorn Lurker to 0.");
  assert.equal(
    printed.get("refilled"),
    "Brenna's Superior Inspiration gives back Bardic Inspiration as initiative is rolled: 1/5.",
  );
  assert.equal(printed.get("rerolled"), "Brenna rolls a 1, and Lucky rolls it again: 14.");
  assert.equal(printed.get("rescued"), "Brenna uses Indomitable and rolls again.");
  assert.equal(printed.get("lowered"), "Brenna's Cutting Words takes 4 off Thorn Lurker's Bite, to 12.");
  const lowered = {
    type: "lowered",
    actorId: "brenna",
    targetId: "lurker",
    label: "Cutting Words",
    to: "Grapple",
    rolls: [4],
    by: 4,
    total: 12,
  };
  assert.equal(
    say({ ...lowered, type: "lowered", roll: "checks" }),
    "Brenna's Cutting Words takes 4 off Thorn Lurker's check for Grapple, to 12.",
  );
  assert.equal(
    say({ ...lowered, type: "lowered", to: "Bite", roll: "damage" }),
    "Brenna's Cutting Words takes 4 off Thorn Lurker's Bite damage, to 12.",
  );
  assert.equal(printed.get("evaded"), "Brenna evades Fire Breath entirely.");
  assert.equal(printed.get("altered"), "Brenna uses Fireball with Careful Spell, Empowered Spell.");
  assert.equal(
    say({ type: "rescued", actorId: "brenna", optionId: "ability:0:2", label: "Stroke of Luck", by: "success" }),
    "Brenna uses Stroke of Luck and succeeds instead.",
  );
  assert.equal(
    say({ type: "rescued", actorId: "brenna", optionId: "ability:0:2", label: "Stroke of Luck", by: "twenty" }),
    "Brenna uses Stroke of Luck: the d20 counts as a 20.",
  );
  assert.equal(
    say({ type: "rescued", actorId: "brenna", optionId: "ability:0:3", label: "Peerless Skill", by: "die" }),
    "Brenna uses Peerless Skill and adds a die.",
  );
  assert.equal(
    say({ type: "condition", targetId: "lurker", condition: "incapacitated", active: false, reason: "already" }),
    "Thorn Lurker already has one like Incapacitated, so it does not go on.",
  );
  assert.equal(
    say({ type: "condition", targetId: "lurker", condition: "incapacitated", active: false, reason: "worsened" }),
    "Incapacitated on Thorn Lurker worsens: too many saves failed.",
  );
  assert.equal(
    say({ type: "condition", targetId: "lurker", condition: "incapacitated", active: true, reason: "aura" }),
    "Thorn Lurker is now Incapacitated, from an aura nearby.",
  );
  assert.equal(
    say({ type: "condition", targetId: "lurker", condition: "incapacitated", active: false, reason: "parted" }),
    "Thorn Lurker is no longer Incapacitated: out of the aura.",
  );
  assert.equal(
    say({ type: "compelled", actorId: "lurker", condition: "incapacitated", roll: 1, does: "wander" }),
    "Thorn Lurker rolls 1 for Incapacitated and wanders off.",
  );
  assert.equal(
    say({
      type: "compelled",
      actorId: "lurker",
      condition: "incapacitated",
      roll: 7,
      does: "strike",
      targetId: "brenna",
    }),
    "Thorn Lurker rolls 7 for Incapacitated and lashes out at Brenna.",
  );
  assert.equal(
    say({ type: "compelled", actorId: "lurker", condition: "incapacitated", roll: 4, does: "nothing" }),
    "Thorn Lurker rolls 4 for Incapacitated and does nothing this turn.",
  );
  assert.equal(
    say({ type: "compelled", actorId: "lurker", condition: "incapacitated", roll: 9, does: "normal" }),
    "Thorn Lurker rolls 9 for Incapacitated and acts normally.",
  );
  assert.equal(printed.get("letFall"), "Brenna drops Mace, Shield (Incapacitated).");
  assert.equal(printed.get("massiveDeath"), "Brenna is killed outright by massive damage.");
  assert.equal(printed.get("pushBraced"), "Brenna braces (Dwarven Plate) and is moved 2 less.");
  assert.equal(printed.get("knockedOut"), "Brenna knocks Thorn Lurker out: unconscious and stable.");
  assert.equal(printed.get("itemsMade"), "Brenna makes 10 Goodberry.");
  assert.equal(printed.get("itemsVanished"), "1 Iron Bar made by Brenna vanishes.");
  assert.equal(printed.get("morale"), "Thorn Lurker loses heart and tries to flee!");
  assert.equal(
    say({ type: "morale", actorId: "lurker", trigger: "first-fall", outcome: "surrender" }),
    "Thorn Lurker loses heart and surrenders.",
  );
  assert.equal(
    say({ type: "morale", actorId: "lurker", trigger: "half-down", outcome: "held" }),
    "Thorn Lurker stands firm.",
  );
  assert.equal(printed.get("fled"), "Thorn Lurker escapes off the edge of the fight.");
  assert.equal(printed.get("moraleCheck"), "Thorn Lurker sees its leader fall and must hold its nerve.");
  assert.equal(printed.get("temperamentShift"), "Thorn Lurker is bloodied and turns methodical.");
  assert.equal(printed.get("holdsGround"), "Thorn Lurker keeps to its ground.");
  assert.equal(
    say({ type: "outcome", outcome: "defeat", yielded: true }),
    "The party lays down its arms and is taken alive.",
  );
  assert.equal(
    say({
      type: "move",
      actorId: "lurker",
      from: { x: 0, y: 0 },
      to: { x: 0, y: 3 },
      path: [
        { x: 0, y: 1 },
        { x: 0, y: 2 },
        { x: 0, y: 3 },
      ],
      cost: 3,
      left: 1,
      dragged: ["brenna"],
    }),
    "Thorn Lurker moves to 0, 3 for 3 and has 1 left. Dragged along: Brenna.",
  );
  assert.equal(printed.get("reflected"), "Thorn Lurker's Carapace (3): Ray has no effect on it.");
  assert.equal(
    say({
      type: "reflected",
      targetId: "lurker",
      sourceId: "brenna",
      label: "Ray",
      by: "Carapace",
      roll: 6,
      back: true,
    }),
    "Thorn Lurker's Carapace (6) turns Ray back at Brenna.",
  );
  assert.equal(printed.get("pickedUp"), "Brenna picks up Mace.");
  assert.equal(printed.get("drew"), "Brenna takes Mace in hand, putting away Spear.");
  assert.equal(printed.get("takenAway"), "Brenna takes Mace from Thorn Lurker with Telekinesis.");
  assert.equal(printed.get("averted"), "Brenna averts their eyes from Thorn Lurker.");
  assert.equal(printed.get("sanctuary"), "Thorn Lurker is turned from Brenna by a sanctuary, and Gore is lost.");
  assert.equal(
    say({ type: "sanctuary", actorId: "lurker", holderId: "brenna", label: "Gore", to: "corwin" }),
    "Thorn Lurker is turned from Brenna by a sanctuary and makes Gore at Corwin.",
  );
  assert.equal(
    say({ type: "averted", actorId: "brenna", holderId: "lurker", back: true }),
    "Brenna looks at Thorn Lurker again.",
  );
  assert.equal(printed.get("charged"), "Thorn Lurker charges Brenna with Gore.");
  assert.equal(printed.get("pushed"), "Brenna pushes Thorn Lurker back 1, to 4, 2.");
  // Pulled in rather than pushed (1.675): a balor's whip.
  assert.equal(
    say({
      type: "pushed",
      actorId: "brenna",
      targetId: "lurker",
      from: { x: 6, y: 2 },
      to: { x: 4, y: 2 },
      path: [
        { x: 5, y: 2 },
        { x: 4, y: 2 },
      ],
      pulled: true,
    }),
    "Brenna pulls Thorn Lurker in 2, to 4, 2.",
  );
  assert.equal(printed.get("teleported"), "Brenna teleports with Misty Step, to 6, 1.");
  // Carried along (1.276).
  assert.equal(
    say({
      type: "teleported",
      actorId: "lurker",
      from: { x: 4, y: 2 },
      to: { x: 7, y: 1 },
      label: "Dimension Door",
      by: "brenna",
    }),
    "Thorn Lurker goes along with Brenna's Dimension Door, to 7, 1.",
  );
  assert.equal(printed.get("resized"), "Thorn Lurker is now Large.");
  assert.equal(printed.get("section"), "Brenna's Mace strikes the Wall of Ice for 7; that section has 23 left.");
  const struck = (outcome: "hit" | "miss" | "critical", dealt: number, health: number, broken?: true) =>
    say({
      type: "section",
      actorId: "brenna",
      label: "Mace",
      wall: "Wall of Ice",
      outcome,
      dealt,
      health,
      ...(broken ? { broken } : {}),
    });
  assert.equal(struck("miss", 0, 30), "Brenna's Mace misses the Wall of Ice.");
  assert.equal(
    struck("critical", 30, 0, true),
    "Brenna's Mace strikes the Wall of Ice for 30 and breaks that section.",
  );
  assert.equal(
    printed.get("legendaryResistance"),
    "Thorn Lurker chooses to succeed on the Dexterity save instead: legendary resistance, 2 left.",
  );
  assert.equal(printed.get("prop"), "Brenna's Mace strikes Oil Jar for 3; it has 2 left.");
  assert.equal(printed.get("boardEvent"), "The board changes: The tide (2 squares).");
  assert.equal(say({ type: "boardEvent", id: "e2", tell: "The shelves lean.", cells: 1 }), "The shelves lean.");
  assert.equal(
    say({ type: "revealed", actorId: "lurker", byIds: ["brenna"], reason: "alerted", alertedBy: "brenna" }),
    "Thorn Lurker moves near Brenna, and is given away.",
  );
  assert.equal(printed.get("hangsOn"), "Hourglass: Thorn Lurker hangs on at 1 instead of falling (0 left).");
  assert.equal(
    say({ type: "hangsOn", actorId: "lurker", left: 1 }),
    "Thorn Lurker hangs on at 1 instead of falling (1 left).",
  );
  // With no count of uses (1.400): Undead Fortitude, as often as its save holds.
  assert.equal(
    say({ type: "hangsOn", actorId: "lurker", label: "Undead Fortitude" }),
    "Undead Fortitude: Thorn Lurker hangs on at 1 instead of falling.",
  );
  assert.equal(say({ type: "hangsOn", actorId: "lurker" }), "Thorn Lurker hangs on at 1 instead of falling.");
  assert.equal(printed.get("auraGrows"), "Thorn Lurker's Poisoned spreads further, reaching 30 now.");
  assert.equal(printed.get("felled"), "Held Ground: Thorn Lurker is felled, down but held back from dying.");
  assert.equal(say({ type: "felled", actorId: "lurker" }), "Thorn Lurker is felled: down, but held back from dying.");
  assert.equal(printed.get("reaped"), "Thorn Lurker is reaped by Brenna, and stays down.");
  assert.equal(printed.get("called"), "Jars Burst: Thorn Lurker calls Brenna into the fight.");
  assert.equal(printed.get("drawn"), "Brenna is drawn toward Thorn Lurker, spending their reaction to go.");
  assert.equal(
    say({ type: "called", actorId: "lurker", label: "Jars Burst", ids: [] }),
    "Jars Burst: Thorn Lurker calls, and nobody comes.",
  );
  assert.equal(
    say({ type: "condition", targetId: "lurker", condition: "grappled", active: false, reason: "full" }),
    "Grappled does not go on Thorn Lurker: whoever puts it on holds as many as they can.",
  );
  assert.equal(printed.get("lightRule"), "Thorn Lurker has stood in that light too long.");
  assert.equal(
    say({
      type: "lightRule",
      actorId: "lurker",
      label: "Noonfield",
      light: "sunlight",
      rounds: 2,
      save: { total: 14, saved: true },
    }),
    "Noonfield: Thorn Lurker has stood in that light too long, but holds out (save 14).",
  );
  assert.equal(
    say({ type: "lightRule", actorId: "lurker", light: "sunlight", rounds: 2, save: { total: 7, saved: false } }),
    "Thorn Lurker has stood in that light too long, and it tells (save 7, failed).",
  );
  assert.equal(
    say({ type: "lightRule", actorId: "lurker", label: "Noonfield", light: "sunlight", rounds: 2 }),
    "Noonfield: Thorn Lurker has stood in that light too long.",
  );
  assert.equal(printed.get("growth"), "Brenna's Shears cuts the growth back.");
  assert.equal(say({ type: "growth", cells: 3, by: "burnt" }), "The growth burns away from 3 squares.");
  assert.equal(
    say({ type: "growth", actorId: "brenna", label: "Prune", cells: 9, by: "cleared" }),
    "Brenna's Prune clears the growth from 9 squares.",
  );
  const broke = (outcome: "hit" | "miss" | "critical" | "area", dealt: number, health: number, broken?: true) =>
    say({
      type: "prop",
      actorId: "brenna",
      label: "Mace",
      prop: "Oil Jar",
      outcome,
      dealt,
      health,
      ...(broken ? { broken } : {}),
    });
  assert.equal(broke("miss", 0, 5), "Brenna's Mace misses Oil Jar.");
  assert.equal(broke("critical", 9, 0, true), "Brenna's Mace strikes Oil Jar for 9 and breaks it.");
  assert.equal(broke("area", 2, 3), "Brenna's Mace catches Oil Jar for 2; it has 3 left.");
  assert.equal(broke("area", 8, 0, true), "Brenna's Mace catches Oil Jar for 8 and breaks it.");
  assert.equal(printed.get("track"), "Brenna takes Thorn Lurker's Exhaustion down from 2 to 1.");
  assert.equal(
    say({ type: "condition", targetId: "lurker", condition: "incapacitated", active: false, reason: "linked" }),
    "Thorn Lurker is no longer Incapacitated: what came with it has ended.",
  );
  assert.equal(
    say({
      type: "track",
      targetId: "lurker",
      sourceId: "brenna",
      track: "exhaustion",
      label: "Exhaustion",
      from: 1,
      to: 2,
    }),
    "Brenna raises Thorn Lurker's Exhaustion from 1 to 2.",
  );
  assert.equal(
    printed.get("unsealed"),
    "Brenna lifts what kept 5 of Thorn Lurker's health from healing; their maximum is 30 again.",
  );
  assert.equal(printed.get("dismissed"), "Brenna's Dismissal sends Thorn Lurker out of the fight for good.");
  assert.equal(
    say({ type: "dismissed", actorId: "brenna", targetId: "lurker", label: "Banishment", while: "prone" }),
    "Brenna's Banishment sends Thorn Lurker away for as long as they are Prone.",
  );
  assert.equal(printed.get("returned"), "Thorn Lurker comes back into the fight.");
  // Out of the fight by a teleport (1.279), and along with whoever went.
  assert.equal(printed.get("left"), "Thorn Lurker leaves the fight with Teleport.");
  assert.equal(
    printed.get("teleportRoll"),
    "Thorn Lurker’s Teleport (Seen casually) rolls 12 and goes wrong: a mishap.",
  );
  assert.equal(
    say({
      type: "teleportRoll",
      actorId: "lurker",
      label: "Teleport",
      row: "Very familiar",
      roll: 80,
      outcome: "on-target",
    }),
    "Thorn Lurker’s Teleport (Very familiar) rolls 80 and lands on target.",
  );
  assert.equal(
    say({ type: "left", actorId: "brenna", label: "Teleport", by: "lurker" }),
    "Brenna leaves the fight along with Thorn Lurker's Teleport.",
  );
  assert.equal(say({ type: "outcome", outcome: "fled" }), "The party has left the fight.");
  assert.equal(
    say({ type: "returned", targetId: "lurker", gone: true }),
    "Thorn Lurker stays where they were sent, gone for good.",
  );
  assert.equal(
    say({ type: "surprised", actorIds: ["brenna", "lurker"] }),
    "Caught unaware: Brenna, Thorn Lurker. They cannot move or act on their first turn, or react until it ends.",
  );
  assert.equal(say({ type: "surpriseOver", actorId: "lurker" }), "Thorn Lurker is no longer surprised.");
  assert.equal(
    printed.get("extraTurn"),
    "Brenna takes a second turn this round with Thief's Reflexes, at initiative 7.",
  );
  assert.equal(printed.get("added"), "Brenna adds Divine Smite to the Longsword that hit Thorn Lurker.");
  assert.equal(
    say({ type: "surpriseOver", actorId: "brenna", label: "Rage" }),
    "Brenna shakes off the surprise with Rage.",
  );
  assert.equal(printed.get("healthPool"), "Brenna's Sleep rolls 15, enough for Thorn Lurker.");
  assert.equal(
    say({ type: "healthPool", actorId: "brenna", label: "Sleep", rolls: [1, 1], total: 2, affected: [] }),
    "Brenna's Sleep rolls 2, not enough for anybody.",
  );
  // Every reason a number attacks move changes; the pool fight's own lane pins a taking blow's dice.
  assert.equal(printed.get("shift"), "Brenna gains 3 initiative, and is on 9.");
  const shifted = (reason: Extract<RulesetCombatEvent, { type: "shift" }>["reason"], amount: number) =>
    line(fiveE, state, { type: "shift", actorId: "brenna", amount, total: 3, reason, sourceId: "lurker" });
  assert.equal(shifted("taken", -4), "Brenna loses 4 initiative, and is on 3.");
  assert.equal(shifted("crash", 5), "Brenna gains 5 initiative for crashing Thorn Lurker, and is on 3.");
  assert.equal(shifted("missed", -2), "Brenna loses 2 initiative for missing, and is on 3.");
  assert.equal(shifted("spent", -6), "Brenna spends their initiative, and it goes back to 3.");
  assert.equal(shifted("recovered", 5), "Brenna recovers, and their initiative is back to 3.");
  // A walk that went nowhere is getting back up, and a walk cut short says so.
  assert.equal(
    line(fiveE, state, {
      type: "move",
      actorId: "brenna",
      from: { x: 1, y: 2 },
      to: { x: 1, y: 2 },
      path: [],
      cost: 3,
      left: 3,
    }),
    "Brenna gets back up, which costs 3.",
  );
  assert.equal(
    line(fiveE, state, {
      type: "move",
      actorId: "brenna",
      from: { x: 1, y: 2 },
      to: { x: 2, y: 2 },
      path: [{ x: 2, y: 2 }],
      cost: 1,
      left: 5,
      stopped: true,
    }),
    "Brenna is stopped at 2, 2.",
  );

  // A fall is told in the ruleset's own distance, levels times what one level is.
  const highGround = { ...fiveE, combat: { ...fiveE.combat!, elevation: { levelHeight: 5 } } };
  assert.equal(line(highGround, state, { type: "fell", targetId: "lurker", levels: 2 }), "Thorn Lurker falls 10 ft.");
  assert.equal(line(fiveE, state, { type: "fell", targetId: "lurker", levels: 2 }), "Thorn Lurker falls 2 levels.");
  // A flier going up or down a level where it stands (1.114), in the same distance.
  assert.equal(
    line(highGround, state, { type: "flew", actorId: "lurker", from: 0, to: 1, cost: 1, left: 5 }),
    "Thorn Lurker flies up 5 ft for 1 and has 5 left.",
  );
  assert.equal(
    line(highGround, state, { type: "flew", actorId: "lurker", from: 2, to: 1, cost: 1, left: 0 }),
    "Thorn Lurker flies down 5 ft for 1 and has 0 left.",
  );

  // A fight that is still going says nothing, so nobody prints "ongoing" at a player.
  assert.equal(line(fiveE, state, { type: "outcome", outcome: "ongoing" }), null);

  // Drift guard: an event type the resolver learns to emit has to be given a line here too. The
  // union is read out of the shared types file, so a new variant fails this lane rather than
  // printing nothing on screen.
  const unionText = readSource("packages/shared/src/features/ruleset-combat/types.ts");
  // Only the union itself: from its declaration to the next exported declaration after it, so a
  // `type: "..."` literal further down the file is never mistaken for an event.
  const unionStart = unionText.indexOf("export type RulesetCombatEvent");
  const unionEnd = unionText.indexOf("\nexport ", unionStart + 1);
  assert.ok(unionStart >= 0 && unionEnd > unionStart, "the event union was not found where it used to be");
  const union = unionText.slice(unionStart, unionEnd);
  const declared = new Set([...union.matchAll(/\btype\??:\s*"([^"]+)"/gu)].map((match) => match[1]!));
  assert.ok(declared.size > 15, "the event union was not found where it used to be");
  for (const type of declared) {
    assert.ok(printed.has(type as RulesetCombatEvent["type"]), `no line is written for a "${type}" event`);
  }
}

// ── The refusal a 400 carries, and the sentence behind an unknown code ──

{
  assert.equal(
    rulesetRefusalText("ruleset_combat_bad-target", "That is not a legal target for this.", t),
    "That is not a legal target for this.",
  );
  assert.equal(
    rulesetRefusalText("ruleset_combat_decision_open", "whatever the server said", t),
    "Answer the open decision first.",
  );
  // A code this Engine does not know keeps the server's own sentence rather than inventing one.
  assert.equal(
    rulesetRefusalText("ruleset_combat_something_new", "The rules refused that.", t),
    "The rules refused that.",
  );
  assert.equal(
    rulesetRefusalText(undefined, "Battle anchor is not in this chat.", t),
    "Battle anchor is not in this chat.",
  );
  assert.equal(rulesetRefusalText("some_other_code", "Chat not found.", t), "Chat not found.");
}

// ── The menu: grouped, priced and forecast out of what the server sent ──

{
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 9,
    combatants: [brenna, corwin, lurker()],
    roller: dice(15, 9, 3),
  });
  const menu = menuOf(fiveE, state, "brenna");
  const groups = rulesetMenuGroups(menu);
  assert.deepEqual(
    groups.map((group) => group.kind),
    RULESET_MENU_KINDS.filter((kind) => menu.some((option) => option.kind === kind)),
    "the groups come out in one order, and an empty one is not drawn",
  );
  assert.deepEqual(groups.at(-1)?.kind, "end-turn", "ending the turn is always last");
  assert.equal(groups.at(-1)?.labelKey, "game.combat.ruleset.group.endTurn");
  for (const group of groups) assert.ok(messages[group.labelKey], `en.json is missing ${group.labelKey}`);
  assert.deepEqual(rulesetMenuGroups(undefined), [], "no menu is no groups");
  assert.deepEqual(
    rulesetMenuGroups([{ ...menu[0]!, kind: "nonsense" as never }]),
    [],
    "an option of a kind this Engine does not know is left out rather than drawn without a heading",
  );

  // The ruleset names what it carries; the kind's own closed list of moves, and ending a turn, are
  // this Engine's vocabulary and are the only labels it writes.
  const dodge = menu.find((option) => option.label === "dodge")!;
  assert.ok(dodge, "the kind's own standard actions are on the menu as the resolver named them");
  assert.equal(rulesetOptionLabel(dodge, t), "Dodge");
  assert.equal(
    rulesetOptionLabel(
      menu.find((option) => option.kind === "end-turn")!,
      t,
    ),
    "End turn",
  );
  assert.equal(
    rulesetOptionLabel({ ...dodge, label: "somersault" }, t),
    "somersault",
    "a move this Engine has no word for prints the one the resolver sent",
  );

  const budgetLabel = (id: string) => fiveE.combat!.economy.budgets.find((budget) => budget.id === id)?.label ?? id;
  const sword = menu.find((option) => option.label === "Longsword")!;
  assert.equal(rulesetOptionLabel(sword, t), "Longsword", "a weapon off the sheet keeps the sheet's own name");
  assert.equal(rulesetOptionCostText(sword, budgetLabel, t), "Spends Action");
  // A strike taken out of what one spend already bought carries no budget and says what is left.
  assert.equal(
    rulesetOptionCostText({ ...sword, budget: undefined, strikes: 1 }, budgetLabel, t),
    "Free, 1 strike left",
  );
  // The other half of an action already made this turn (1.280): a blink dog's bite after its teleport.
  assert.equal(
    rulesetOptionCostText({ ...sword, budget: undefined, followUp: true }, budgetLabel, t),
    "Free, part of the same action",
  );
  // A weapon says what it has loaded and what its holder carries to shoot, and a reload is named for
  // the weapon it fills and says what there is to load.
  assert.equal(
    rulesetOptionCostText({ ...sword, loaded: { now: 4, max: 6 }, ammo: 12 }, budgetLabel, t),
    "Spends Action · 4 of 6 loaded · 12 to shoot",
  );
  const reload = { ...sword, id: "reload:0", kind: "reload" as const, targets: { side: "self" as const, count: 0 } };
  assert.equal(rulesetOptionLabel(reload, t), "Reload Longsword");
  assert.equal(
    rulesetOptionCostText({ ...reload, loaded: { now: 0, max: 6 }, ammo: 3 }, budgetLabel, t),
    "Spends Action · 0 of 6 loaded · 3 to load",
  );
  const forecast = rulesetOptionForecastText(sword, t);
  assert.match(forecast, /^\d+% to hit, about \d+ damage$/u, `the forecast reads oddly: ${forecast}`);
  assert.equal(
    rulesetOptionForecastText({ ...sword, heals: true }, t),
    forecast.replace(" damage", " healed"),
    "a heal is worded as healing, because both are an amount",
  );
  assert.equal(rulesetOptionForecastText({ ...sword, forecast: undefined }, t), "");
  // A save is said before the damage, and what a made one leaves after it.
  const blast = { ...sword, forecast: { averageDamage: 28 } };
  assert.equal(
    rulesetOptionForecastText({ ...blast, saveAgainst: { label: "DEX save", dc: 15, onSuccess: "half" } }, t),
    "DEX save DC 15, about 28 damage (14 on a save)",
  );
  assert.equal(
    rulesetOptionForecastText({ ...blast, saveAgainst: { label: "WIS save", dc: 13, onSuccess: "negates" } }, t),
    "WIS save DC 13, about 28 damage (none on a save)",
  );
  assert.equal(
    rulesetOptionForecastText({ ...blast, saveAgainst: { label: "CON save", dc: 12, onSuccess: "none" } }, t),
    "CON save DC 12, about 28 damage",
  );

  // What a spell costs is the sheet's own pool name, and how many are left is the server's count.
  // The menu only ever holds the actor on turn's own options, so the wizard is given the initiative
  // in a fight of her own rather than being asked for a menu out of turn.
  const wizardsTurn = createRulesetEncounter({
    definition: fiveE,
    seed: 9,
    combatants: [brenna, corwin, lurker()],
    roller: dice(4, 18, 3),
  });
  assert.equal(wizardsTurn.order[0], "corwin", "the wizard rolled highest and is on turn");
  const heal = menuOf(fiveE, wizardsTurn, "corwin").find((option) => option.label === "Mending Light")!;
  assert.ok(heal, "the wizard's prepared spell is on the menu");
  const healCost = rulesetOptionCostText(heal, budgetLabel, t);
  assert.ok(healCost.startsWith("Spends Action · 1 "), `the cost is not in the sheet's own words: ${healCost}`);
  assert.equal(
    rulesetOptionCostText({ ...heal, left: 2, signature: { cost: 1, points: 3 } }, budgetLabel, t),
    `${healCost} · 1 of 3 points · 2 left`,
  );

  // ── Target picking stays inside the option's own list and count ──
  assert.ok(rulesetOptionNeedsTargets(sword));
  assert.deepEqual(sword.targetIds, ["lurker"], "one enemy is standing, so one id is legal");
  assert.ok(rulesetSendsOnPick(sword), "one target and one allowed is a single tap");
  assert.deepEqual(rulesetPickTarget(sword, [], "lurker"), ["lurker"]);
  assert.deepEqual(rulesetPickTarget(sword, [], "brenna"), [], "an id the option does not list cannot be picked");
  assert.deepEqual(rulesetPickTarget(sword, ["lurker"], "lurker"), [], "picking it again takes it off");
  // One that may be pointed at the same one again (1.305) adds another while there is room, and
  // once full a click on a picked one takes one of theirs off.
  const beams = {
    ...sword,
    targets: { ...sword.targets, count: 3, repeat: true as const },
    targetIds: ["lurker", "brenna"],
  };
  assert.deepEqual(rulesetPickTarget(beams, ["lurker"], "lurker"), ["lurker", "lurker"]);
  assert.deepEqual(rulesetPickTarget(beams, ["lurker", "brenna", "lurker"], "lurker"), ["lurker", "brenna"]);
  assert.deepEqual(rulesetPickTarget(beams, ["lurker", "lurker", "lurker"], "brenna"), ["lurker", "lurker", "lurker"]);

  // A heal is offered the allies the server said it may be pointed at, and never the other side.
  assert.equal(heal.targets.side, "ally");
  assert.deepEqual([...heal.targetIds].sort(), ["brenna", "corwin"]);
  assert.ok(!heal.targetIds.includes("lurker"), "a heal is never offered the enemy");

  // The count is the ceiling, and a pick beyond it changes nothing.
  const two: DirectedRulesetOption = { ...heal, targets: { side: "ally", count: 2 } };
  assert.ok(!rulesetSendsOnPick(two), "something that may take two is confirmed rather than sent on the first tap");
  assert.deepEqual(rulesetPickTarget(two, ["brenna"], "corwin"), ["brenna", "corwin"]);
  assert.deepEqual(rulesetPickTarget(two, ["brenna", "corwin"], "brenna"), ["corwin"]);
  const three: DirectedRulesetOption = { ...heal, targets: { side: "ally", count: 1 } };
  assert.deepEqual(rulesetPickTarget(three, ["brenna"], "corwin"), ["brenna"], "the count is the ceiling");

  // Nothing to point at, and something pointed at the actor, are both sent without a picking step.
  const endTurn = menu.find((option) => option.kind === "end-turn")!;
  assert.ok(!rulesetOptionNeedsTargets(endTurn));
  assert.deepEqual(rulesetDefaultTargets(endTurn), []);
  assert.equal(dodge.targets.side, "self");
  assert.ok(!rulesetOptionNeedsTargets(dodge), "aiming at yourself is not a choice");
  assert.deepEqual(rulesetDefaultTargets(dodge), dodge.targetIds.slice(0, dodge.targets.count));
  assert.deepEqual(rulesetDefaultTargets(sword), [], "something that IS a choice sends nothing until it is made");
}

// ── Who Careful Spell spares is picked when it catches more of its user's side than it spares (1.254) ──
{
  const view = {
    actorId: "sorc",
    combatants: [
      { id: "sorc", side: "party" },
      { id: "ally", side: "party" },
      { id: "p1", side: "party" },
      { id: "foe", side: "enemy" },
    ],
  } as unknown as DirectedRulesetView;
  const option = {
    alters: [
      { id: "careful", label: "Careful Spell", cost: 1, spares: 1 },
      { id: "empowered", label: "Empowered Spell", cost: 1, joins: true },
    ],
    aim: [
      { x: 5, y: 5, targetIds: ["ally", "p1", "foe"] },
      { x: 9, y: 9, targetIds: ["ally", "foe"] },
    ],
  } as unknown as DirectedRulesetOption;
  assert.deepEqual(rulesetSparePick(view, { option, alters: ["careful"] }, [], { at: { x: 5, y: 5 } }), {
    ids: ["ally", "p1"],
    most: 1,
  });
  assert.equal(
    rulesetSparePick(view, { option, alters: ["careful"] }, [], { at: { x: 9, y: 9 } }),
    null,
    "one caught, and it spares one: nothing to pick",
  );
  assert.equal(rulesetSparePick(view, { option, alters: ["empowered"] }, [], { at: { x: 5, y: 5 } }), null);
  assert.deepEqual(
    rulesetSparePick(view, { option, alters: ["careful"] }, ["ally", "p1", "foe"])?.ids,
    ["ally", "p1"],
    "a list of targets is who it catches",
  );
  assert.deepEqual(
    rulesetSparePick(view, { option, alters: ["careful"] }, [], { at: { x: 1, y: 1 }, toward: { x: 2, y: 1 } })?.ids,
    ["sorc", "ally", "p1"],
    "a wall could catch any of them",
  );
  // Asked in somebody else's window, its user is the one asked.
  const asked = { ...view, actorId: "foe", window: { actorId: "sorc" } } as unknown as DirectedRulesetView;
  assert.deepEqual(rulesetSparePick(asked, { option, alters: ["careful"] }, [], { at: { x: 5, y: 5 } })?.ids, [
    "ally",
    "p1",
  ]);
}

// ── Who Heightened Spell heightens is picked when it catches more than one (1.255), after who is spared ──
{
  const view = {
    actorId: "sorc",
    combatants: [
      { id: "sorc", side: "party" },
      { id: "ally", side: "party" },
      { id: "p1", side: "party" },
      { id: "foe", side: "enemy" },
    ],
  } as unknown as DirectedRulesetView;
  const option = {
    alters: [
      { id: "careful", label: "Careful Spell", cost: 1, spares: 1 },
      { id: "heightened", label: "Heightened Spell", cost: 3, heightens: true },
    ],
    aim: [
      { x: 5, y: 5, targetIds: ["ally", "p1", "foe"] },
      { x: 9, y: 9, targetIds: ["sorc", "foe"] },
    ],
  } as unknown as DirectedRulesetOption;
  const at = { at: { x: 5, y: 5 } };
  assert.deepEqual(rulesetHeightenPick(view, { option, alters: ["heightened"] }, [], at), {
    ids: ["ally", "p1", "foe"],
  });
  assert.equal(
    rulesetHeightenPick(view, { option, alters: ["heightened"] }, [], { at: { x: 9, y: 9 } }),
    null,
    "only one besides its user: nothing to pick",
  );
  assert.equal(rulesetHeightenPick(view, { option, alters: ["careful"] }, [], at), null);
  const step: RulesetMenuStep = { stage: "aim", option, alters: ["careful", "heightened"], targets: [] };
  const spare = rulesetPicksStep(view, step, [], at);
  assert.equal(spare?.stage, "spare", "who is spared first");
  assert.deepEqual(spare?.cell, at);
  const heighten = rulesetPicksStep(view, { ...spare!, spared: ["p1"] }, [], at);
  assert.equal(heighten?.stage, "heighten", "then who is heightened");
  assert.deepEqual(heighten?.spared, ["p1"]);
  assert.equal(rulesetPicksStep(view, { ...step, alters: [] }, [], at), null, "nothing to pick, it is sent");
}

// ── When a fight is the ruleset's own ──

{
  const both = ember;
  // A bestiary is written in the combat block's own terms, so a ruleset without one ships none.
  const withoutCombat = (doc: Record<string, any>) => {
    delete doc.combat;
    doc.catalogs = (doc.catalogs ?? []).filter((catalog: { holds?: string }) => catalog.holds !== "creatures");
  };
  const battleOnly = parsed(emberText, withoutCombat);
  const combatOnly = parsed(emberText, (doc) => delete doc.battle);
  assert.ok(battleOnly.battle && !battleOnly.combat);
  assert.ok(combatOnly.combat && !combatOnly.battle);

  // All three, and it is the ruleset's fight.
  assert.equal(isRulesetCombatFight({ combatDirector: true, definition: both, anchor: "m1" }), true);
  assert.equal(isRulesetCombatFight({ combatDirector: true, definition: combatOnly, anchor: "m1" }), true);
  // Take any one away and it is one of Marinara's own.
  assert.equal(isRulesetCombatFight({ combatDirector: false, definition: both, anchor: "m1" }), false);
  assert.equal(isRulesetCombatFight({ combatDirector: true, definition: battleOnly, anchor: "m1" }), false);
  assert.equal(isRulesetCombatFight({ combatDirector: true, definition: both, anchor: null }), false);
  // A game with no ruleset at all never reaches any of it.
  assert.equal(isRulesetCombatFight({ combatDirector: true, definition: null, anchor: "m1" }), false);
  assert.equal(isRulesetCombatFight({ combatDirector: true, definition: undefined, anchor: undefined }), false);
  // The self-declared flag is not what decides it, either way round.
  const claimsNothing = parsed(emberText, (doc) => (doc.coverage.combat = false));
  assert.equal(isRulesetCombatFight({ combatDirector: true, definition: claimsNothing, anchor: "m1" }), true);
  const claimsCombat = parsed(emberText, (doc) => {
    withoutCombat(doc);
    doc.coverage.combat = true;
  });
  assert.equal(isRulesetCombatFight({ combatDirector: true, definition: claimsCombat, anchor: "m1" }), false);

  // ── And the battle bridge stands aside for exactly that fight ──
  const cards = [
    {
      name: "Juno",
      rulesetSheet: {
        v: 1,
        build: rulesetSheetBuildSchema.parse({
          abilities: { grit_stat: 2, wits: 1, heart: 0 },
          fields: { grit_max: 8 },
        }),
      },
    },
  ];
  const party: Combatant[] = [
    {
      id: "juno",
      name: "Juno",
      hp: 100,
      maxHp: 100,
      attack: 10,
      defense: 5,
      speed: 5,
      level: 3,
      side: "player",
    },
  ];
  const live = { juno: { pools: { grit: { value: 4 } } } };
  // A ruleset with only a `battle` block still lends the fight the sheet's own share.
  const bridged = seedRulesetBattleParty(battleOnly, cards, live, {}, party, null);
  assert.ok(bridged.party !== party, "the bridge really ran");
  assert.equal(bridged.party[0]!.hp, 67, "four Grit out of six is two thirds of a hundred hit points");
  // The very same call for the fight the ruleset resolves is never made: GameSurface asks the
  // decision above first, and the seeding it would have done is what would disagree with the
  // server's own reading of the same sheet.
  assert.equal(
    isRulesetCombatFight({ combatDirector: true, definition: both, anchor: "m1" }),
    true,
    "so this fight never reaches the bridge",
  );
  // A ruleset with no `battle` block hands back the very array it was given, references included.
  assert.equal(seedRulesetBattleParty(combatOnly, cards, live, {}, party, null).party, party);
}

// ── The recap, from a fight that really ended ──

{
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 3,
    combatants: [brenna, corwin, lurker({ health: 4 })],
    roller: dice(18, 9, 2),
  });
  const menu = menuOf(fiveE, state, "brenna");
  const sword = menu.find((option) => option.label === "Longsword")!;
  const over = applyRulesetCombatChoice(
    fiveE,
    state,
    { actorId: "brenna", optionId: sword.id, targetIds: ["lurker"] },
    dice(18, 6),
  );
  const summary = rulesetEncounterSummary(fiveE, over.state);
  assert.equal(summary.outcome, "victory");
  const recap = rulesetCombatRecapLines(fiveE, summary);
  assert.deepEqual(recap, [
    "Party on 5e (SRD 5.1) rules: Brenna: 60/60 Hit points; Corwin: 20/38 Hit points",
    "Sheets: the 5e (SRD 5.1) sheets were kept up to date while the fight ran, so every cost is already paid. Do not change those numbers again.",
  ]);

  // Who is down, dying or stable, and what they are carrying, in the ruleset's own words.
  const hurt = {
    ...summary,
    party: [
      { ...summary.party[0]!, health: 0, down: true, dying: true, stable: false, conditions: ["unconscious"] },
      { ...summary.party[1]!, temp: 4, down: true, dying: true, stable: true, conditions: [] },
    ],
    enemies: [{ id: "lurker", name: "Thorn Lurker", health: 3, maxHealth: 12, defeated: false }],
  };
  assert.deepEqual(rulesetCombatRecapLines(fiveE, hurt), [
    "Party on 5e (SRD 5.1) rules: Brenna: 0/60 Hit points (dying; Unconscious); Corwin: 20/38 Hit points (stable; 4 temporary)",
    "Still standing: Thorn Lurker (3/12)",
    "Sheets: the 5e (SRD 5.1) sheets were kept up to date while the fight ran, so every cost is already paid. Do not change those numbers again.",
  ]);

  // Gone from the fight alive by a teleport (1.279): neither beaten nor still standing.
  const away = {
    ...summary,
    party: [{ ...summary.party[0]!, left: true as const }, summary.party[1]!],
    enemies: [{ id: "lurker", name: "Thorn Lurker", health: 3, maxHealth: 12, defeated: true, left: true as const }],
  };
  assert.deepEqual(rulesetCombatRecapLines(fiveE, away).slice(0, 2), [
    "Party on 5e (SRD 5.1) rules: Brenna: 60/60 Hit points (left the fight); Corwin: 20/38 Hit points",
    "Got away: Thorn Lurker (3/12)",
  ]);

  // A condition that OUTLIVES the fight is the Game Master's to end, as it is at a table: the thing
  // that would lift a charm is the spell's own terms or the fiction, never arithmetic, so the recap
  // names who is still carrying one and hands over the command rather than guessing. The condition
  // the dying rule puts on somebody at zero is deliberately not in that list, because it comes off
  // when they are healed or stabilised and the rules already say so.
  const charmed = {
    ...summary,
    party: [
      { ...summary.party[0]!, conditions: ["charmed"] },
      { ...summary.party[1]!, health: 0, down: true, dying: true, stable: false, conditions: ["unconscious"] },
    ],
  };
  const charmedRecap = rulesetCombatRecapLines(fiveE, charmed);
  const still = charmedRecap.find((line) => line.startsWith("Still affected:"));
  assert.ok(still, `the recap must name a lingering condition: ${JSON.stringify(charmedRecap)}`);
  assert.match(still, /Brenna \(Charmed\)/u, still);
  assert.doesNotMatch(still, /Corwin/u, "the dying rule's own condition is not a ruling to make");
  assert.match(still, /op="condition"/u, "and the Game Master is given the command that ends it");
}

// ── The board: everything on it came off the view, and nothing was worked out here ──
//
// Proven on BOTH examples, because nothing on this screen is 5e shaped: 5e measures a cell in feet
// and has strikes at somebody walking away, Ember Roads measures it in paces and has neither those
// nor cover nor long shots, and the same code draws both.

/** One character per cell, the same picture the shared grid lane draws its boards with. */
const TERRAIN: Record<string, TacticalTerrain> = { ".": "plains", ",": "forest", "#": "wall", "~": "water" };
function drawn(...rows: string[]): TacticalGrid {
  const tiles = rows.map((row) => [...row].map((glyph) => TERRAIN[glyph] ?? assert.fail(`no terrain "${glyph}"`)));
  const width = tiles[0]!.length;
  for (const row of tiles) assert.equal(row.length, width, "every row of a drawn board is the same width");
  return { width, height: tiles.length, tiles };
}

{
  // A count of cells in the ruleset's own distance, which is the one number this screen turns into
  // another. Five feet a cell and two paces a cell, out of the files themselves.
  const feet = fiveE.combat!.distance!;
  const paces = ember.combat!.distance!;
  assert.deepEqual(feet, { label: "ft", perCell: 5 });
  assert.deepEqual(paces, { label: "paces", perCell: 2 });
  assert.equal(rulesetDistanceText(6, feet, t), "30 ft");
  assert.equal(rulesetDistanceText(1, feet, t), "5 ft");
  assert.equal(rulesetDistanceText(4, paces, t), "8 paces");
  assert.equal(rulesetDistanceText(0, paces, t), "0 paces");
  // A fight with no board has no unit to say it in, so the count is printed as it stands rather
  // than in a unit this screen picked.
  assert.equal(rulesetDistanceText(3, undefined, t), "3");
  // A walk that buys actions says so after its distance.
  assert.equal(rulesetReachText({ cost: 5 }, feet, t), "25 ft");
  assert.equal(rulesetReachText({ cost: 5, actions: 1 }, feet, t), "25 ft \u00b7 1 action");
  assert.equal(rulesetReachText({ cost: 8, actions: 2 }, feet, t), "40 ft \u00b7 2 actions");

  assert.equal(rulesetHealthPercent({ value: 5, max: 10 }), 50);
  assert.equal(rulesetHealthPercent({ value: 0, max: 0 }), 0, "nothing to be a share of is an empty bar");
  assert.equal(rulesetHealthPercent({ value: 99, max: 10 }), 100, "and a bar never runs past its end");
}

// ── 5e, in feet: the squares, the walk, the strike it would be met by, and the target ──
{
  //  0 1 2 3 4 5 6
  // ". . . . . . ."   Brenna at 0,1 walks toward the Lurker at 6,1
  // ". . # # . . ."   two walls in the middle, and forest that costs two to step onto
  // ". , . . . . ."
  const grid = drawn(".......", "..##...", ".,.....");
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 5,
    combatants: [brenna, lurker({ health: 30 })],
    board: { grid, placements: { brenna: { x: 0, y: 1 }, lurker: { x: 6, y: 1 } } },
    roller: dice(16, 2),
  });
  assert.equal(state.order[0], "brenna", "she rolled highest, so the menu below is hers");
  const view = viewOf(state, [], { definition: fiveE, actorId: "brenna" });
  assert.deepEqual(view.grid?.distance, { label: "ft", perCell: 5 });

  // Every square of the board, in reading order, with the terrain and who stands on it. None of it
  // was measured here: the terrain is the grid's and the cells are the combatants' own.
  const plain = rulesetBoardCells(view, null);
  assert.equal(plain.length, 21, "seven by three squares");
  assert.deepEqual(
    plain.map((cell) => rulesetCellKey(cell)).slice(0, 3),
    ["0,0", "1,0", "2,0"],
    "reading order, row by row",
  );
  const at = (cells: typeof plain, x: number, y: number) => cells.find((cell) => cell.x === x && cell.y === y)!;
  assert.equal(at(plain, 2, 1).terrain, "wall");
  assert.equal(at(plain, 2, 1).solid, true, "a wall is drawn solid");
  assert.equal(at(plain, 1, 2).terrain, "forest");
  assert.equal(at(plain, 1, 2).solid, false, "rough ground is not solid, it is just dearer");
  assert.equal(at(plain, 0, 1).occupant?.name, "Brenna");
  assert.equal(at(plain, 6, 1).occupant?.name, "Thorn Lurker");
  assert.equal(at(plain, 3, 0).occupant, undefined);
  // Sent away (1.236), it is on no square at all.
  const awayView = {
    ...view,
    combatants: view.combatants.map((one) => (one.name === "Thorn Lurker" ? { ...one, away: true as const } : one)),
  };
  assert.equal(at(rulesetBoardCells(awayView, null), 6, 1).occupant, undefined);
  // Outside a half-made choice nothing is highlighted: the board is information, not a command.
  assert.ok(plain.every((cell) => !cell.reach && !cell.targetable && !cell.aim));
  // A view with no grid is no board at all, whatever else it carries.
  assert.deepEqual(rulesetBoardCells(viewOf(state), null), []);

  const menu = view.options!;
  const walk = menu.find((option) => option.id === RULESET_MOVE_OPTION)!;
  assert.ok(walk, "a positioned menu offers the walk");
  assert.equal(walk.kind, "move");
  assert.ok(rulesetOptionNeedsCell(walk), "and taking it asks for a square");
  assert.ok(!rulesetOptionNeedsAim(walk));
  assert.equal(rulesetOptionLabel(walk, t), "Move", "the Engine's own word, never the id");
  // The two moves a board adds are told apart by the ids the resolver exports, never by spelling.
  assert.equal(
    rulesetOptionLabel({ ...walk, id: RULESET_STAND_OPTION, movementCost: 3, cells: undefined }, t),
    "Stand up",
  );
  assert.equal(
    rulesetOptionLabel({ ...walk, id: "something-else" }, t),
    walk.label,
    "a move this Engine has no word for prints the one the resolver sent",
  );
  // Getting back up is priced in the ruleset's own distance, and is sent without a square.
  const stand: DirectedRulesetOption = { ...walk, id: RULESET_STAND_OPTION, cells: undefined, movementCost: 3 };
  assert.equal(
    rulesetOptionCostText(stand, () => "", t, view.grid!.distance),
    "Costs 15 ft",
  );
  assert.equal(
    rulesetOptionCostText(
      { ...stand, id: RULESET_FLY_UP_OPTION, movementCost: 2, actions: 1 },
      () => "",
      t,
      view.grid!.distance,
    ),
    "Costs 10 ft · 1 action",
    "a level flown where walking costs actions says the action it buys",
  );
  assert.ok(!rulesetOptionNeedsCell(stand), "it goes nowhere, so nothing is picked on the board");
  // A legendary move (1.283) is walked the same way, bought between turns.
  const legendaryMove = { ...walk, id: "move", kind: "ability" as const, signature: { cost: 1, points: 3 } };
  assert.ok(rulesetOptionNeedsCell(legendaryMove), "a legendary move asks for a square");
  assert.ok(!rulesetOptionNeedsCell({ ...legendaryMove, cells: undefined }), "one with nowhere to go does not");

  // Walking: the cells the server offered, each with its cost and the way it got there.
  const step: RulesetMenuStep = { stage: "move", option: walk, targets: [] };
  const walking = rulesetBoardCells(view, step);
  const offered = new Set(walk.cells!.map((cell) => rulesetCellKey(cell)));
  assert.deepEqual(
    new Set(walking.filter((cell) => cell.reach).map((cell) => rulesetCellKey(cell))),
    offered,
    "exactly the squares the server offered, and no others",
  );
  assert.ok(!at(walking, 2, 1).reach, "a wall is never offered");
  assert.equal(at(walking, 1, 1).reach?.cost, 1, "one square of plains costs one");
  assert.equal(at(walking, 1, 2).reach?.cost, 2, "and the forest beside it costs two");
  // The way there, drawn on hover, is the server's own path and stops at the square asked about.
  const path = rulesetPathTo(step, { x: 3, y: 0 });
  assert.ok(path.length > 0, "a square that was offered carries the way to it");
  assert.deepEqual(path.at(-1), { x: 3, y: 0 }, "and the way ends where it was going");
  assert.deepEqual(rulesetPathTo(step, { x: 2, y: 1 }), [], "a square nobody offered has no way to it");
  assert.deepEqual(rulesetPathTo(null, { x: 1, y: 1 }), [], "and neither has any square without a step");
  // A teleport is aimed at where it goes (1.276), and each square it may go to says so.
  const blink: DirectedRulesetOption = {
    ...walk,
    id: "teleport",
    kind: "ability",
    cells: undefined,
    teleport: { cells: [{ x: 3, y: 0 }] },
    aim: [{ x: 3, y: 0, targetIds: [] }],
  };
  assert.ok(rulesetOptionNeedsAim(blink) && !rulesetOptionNeedsCell(blink));
  const blinking = rulesetBoardCells(view, { stage: "aim", option: blink, targets: [] });
  assert.ok(rulesetCellSentences(at(blinking, 3, 0), view, t).includes("Can be teleported to."));
  assert.ok(!rulesetCellSentences(at(blinking, 3, 0), view, t).includes("Can be aimed at, catching nobody."));

  // Nobody can be swung at from where she stands, and the board says so out loud rather than
  // offering an attack that can be pointed at nobody.
  const sword = menu.find((option) => option.label === "Longsword")!;
  assert.deepEqual(sword.targetIds, [], "six squares away is further than a sword reaches");
  assert.equal(rulesetNothingInReach(view), true);
  // A flask that can be thrown at it from here is something to do.
  assert.equal(
    rulesetNothingInReach({
      ...view,
      options: [...view.options!, { ...sword, id: "use:0", kind: "item", label: "Flask", targetIds: ["lurker"] }],
    }),
    false,
    "an item used at an opponent in reach counts",
  );
  // A fight with no board never says it, and neither does one whose opponents are all down.
  assert.equal(rulesetNothingInReach(viewOf(state)), false);
  assert.equal(
    rulesetNothingInReach({
      ...view,
      combatants: view.combatants.map((combatant) =>
        combatant.side === "enemy" ? { ...combatant, defeated: true } : combatant,
      ),
    }),
    false,
    "with the other side out of the fight there is nothing to be out of reach of",
  );

  // Walk up to it, and the same code says the opposite.
  const closed = applyRulesetCombatChoice(
    fiveE,
    state,
    { actorId: "brenna", optionId: RULESET_MOVE_OPTION, targetIds: [], to: { x: 5, y: 1 } },
    dice(),
  );
  const near = viewOf(closed.state, [], { definition: fiveE, actorId: "brenna" });
  const nearSword = near.options!.find((option) => option.label === "Longsword")!;
  assert.deepEqual(nearSword.targetIds, ["lurker"], "the square next to it is within a sword's reach");
  assert.equal(rulesetNothingInReach(near), false);
  // Choosing it marks the square the target stands on, and nothing else.
  const aiming: RulesetMenuStep = { stage: "target", option: nearSword, targets: [] };
  const targeted = rulesetBoardCells(near, aiming);
  assert.deepEqual(
    targeted.filter((cell) => cell.targetable).map((cell) => rulesetCellKey(cell)),
    ["6,1"],
  );
  assert.equal(at(targeted, 6, 1).occupant?.id, "lurker");

  // What one square says, in whole sentences, out of the shipped English catalog.
  assert.equal(
    rulesetCellSentences(at(plain, 2, 1), view, t).join(" "),
    "Wall. Solid. Nothing can walk into it or see through it.",
  );
  // Water is walked round but seen across, and the square says so.
  assert.equal(
    rulesetCellSentences({ ...at(plain, 2, 1), terrain: "water" }, view, t).join(" "),
    "Water. Nothing can walk into it, but it can be seen across.",
  );
  assert.equal(
    rulesetCellSentences(at(plain, 0, 1), view, t).join(" "),
    "Plains. Brenna stands here, health 60 of 60. On turn.",
    "the numbers are the view's own, read off her sheet as the server reads them",
  );
  assert.equal(
    rulesetCellSentences(at(walking, 1, 2), view, t).join(" "),
    "Forest. Can be walked to for 10 ft.",
    "and what it costs is said in the ruleset's own distance",
  );
  assert.equal(
    rulesetCellSentences(at(targeted, 6, 1), near, t).join(" "),
    "Plains. Thorn Lurker stands here, health 30 of 30. Can be chosen as a target.",
  );
  // Stepping back out of its reach is a walk somebody strikes at, and the square says who.
  const back = near.options!.find((option) => option.id === RULESET_MOVE_OPTION);
  assert.ok(back, "a square of movement is left after walking five");
  const risky = rulesetBoardCells(near, { stage: "move", option: back, targets: [] }).find(
    (cell) => (cell.reach?.provokes.length ?? 0) > 0,
  );
  assert.ok(risky, "leaving the reach of a standing opponent is marked on the square");
  assert.match(rulesetCellSentences(risky, near, t).join(" "), /Walking here draws a strike from Thorn Lurker\.$/u);
  // Whoever is up is said out loud, so a screen reader is told where the turn is.
  const onTurn = rulesetBoardCells(near, null).find((cell) => cell.occupant?.id === "brenna")!;
  assert.ok(rulesetCellSentences(onTurn, near, t).includes("On turn."));

  // A downed one lies here, and "Down." is a sentence of its own.
  const downed: DirectedRulesetView = {
    ...view,
    combatants: view.combatants.map((one) => (one.id === "lurker" ? { ...one, down: true } : one)),
  };
  assert.equal(
    rulesetCellSentences(at(rulesetBoardCells(downed, null), 6, 1), downed, t).join(" "),
    "Plains. Thorn Lurker lies here, health 30 of 30. Down.",
  );
  // What a spell called up is drawn where it strikes from, and striking with it is told apart from
  // casting it again; each kind of lasting area takes its own tint, the same one every time.
  const called: DirectedRulesetView = {
    ...view,
    summons: [{ casterId: "brenna", label: "Spiritual Weapon", x: 3, y: 0 }],
    zones: [{ casterId: "brenna", label: "Spirit Guardians", rounds: 10, cells: [{ x: 4, y: 0 }] }],
  };
  const calledCells = rulesetBoardCells(called, null);
  assert.deepEqual(at(calledCells, 3, 0).summons, ["Spiritual Weapon"]);
  assert.equal(messages["game.combat.ruleset.board.summons"], "{{names}} strikes from here.");
  assert.deepEqual(at(calledCells, 4, 0).zoneTints, [rulesetZoneTint("Spirit Guardians")]);
  assert.ok(rulesetZoneTint("Web") >= 0 && rulesetZoneTint("Web") < RULESET_ZONE_TINTS);
  // Two areas over one square both show, each in its own tint.
  const other = ["Burning oil", "Web", "Grease", "Moonbeam"].find(
    (label) => rulesetZoneTint(label) !== rulesetZoneTint("Spirit Guardians"),
  )!;
  const overlapping = rulesetBoardCells(
    {
      ...called,
      zones: [...called.zones!, { casterId: "lurker", label: other, rounds: 10, cells: [{ x: 4, y: 0 }] }],
    },
    null,
  );
  assert.deepEqual(at(overlapping, 4, 0).zoneTints, [rulesetZoneTint("Spirit Guardians"), rulesetZoneTint(other)]);
  assert.equal(
    rulesetOptionLabel(
      {
        id: "summon:spiritual-weapon",
        kind: "attack",
        label: "Spiritual Weapon",
        budget: "bonus",
        targets: { side: "enemy", count: 1 },
      } as never,
      t,
    ),
    "Spiritual Weapon: strike",
  );

  // A wall's sections (1.200): what each has left, and the ones an attack may strike instead.
  const iced: DirectedRulesetView = {
    ...near,
    zones: [
      {
        casterId: "corwin",
        label: "Wall of Ice",
        rounds: 10,
        cells: [
          { x: 3, y: 1 },
          { x: 3, y: 2 },
        ],
        sections: [
          { cells: [{ x: 3, y: 1 }], health: 20, max: 30 },
          { cells: [{ x: 3, y: 2 }], health: 0, max: 30 },
        ],
      },
    ],
  };
  const striking = { ...nearSword, targetIds: [], walls: [{ x: 3, y: 1 }] };
  assert.ok(rulesetOptionNeedsTargets(striking), "a section to strike is something to point it at");
  const strikes = rulesetBoardCells(iced, { stage: "target", option: striking, targets: [] });
  assert.deepEqual(
    strikes.filter((cell) => cell.strikable).map((cell) => rulesetCellKey(cell)),
    ["3,1"],
  );
  assert.deepEqual(at(strikes, 3, 1).section, { wall: "Wall of Ice", health: 20, max: 30 });
  assert.match(
    rulesetCellSentences(at(strikes, 3, 1), iced, t).join(" "),
    /A section of Wall of Ice, with 20 of 30 left\. Can be struck\.$/u,
  );
  assert.match(rulesetCellSentences(at(strikes, 3, 2), iced, t).join(" "), /A broken section of Wall of Ice\.$/u);
  assert.equal(at(rulesetBoardCells(iced, null), 3, 1).strikable, undefined, "only while a target is chosen");
  assert.equal(
    rulesetNothingInReach({
      ...view,
      options: view.options!.map((option) =>
        option.label === "Longsword" ? { ...option, walls: [{ x: 3, y: 1 }] } : option,
      ),
    }),
    false,
    "a section in reach is something to do",
  );
}

// ── Ember Roads, in paces: the same code, a different unit, and no strikes at all ──
{
  const grid = drawn("......", "......", "......");
  const state = createRulesetEncounter({
    definition: ember,
    seed: 7,
    combatants: [juno(), rustJackal()],
    board: { grid, placements: { juno: { x: 0, y: 1 }, jackal: { x: 5, y: 1 } } },
    roller: dice(4, 5, 3, 2),
  });
  const actorId = state.order[0]!;
  const view = viewOf(state, [], { definition: ember, actorId });
  assert.deepEqual(view.grid?.distance, { label: "paces", perCell: 2 });
  // Ember Roads gives everybody the same constant movement, so whoever acts first can walk.
  const walk = view.options!.find((option) => option.id === RULESET_MOVE_OPTION);
  assert.ok(walk, "whoever is up on Ember Roads is offered a walk");
  const cells = rulesetBoardCells(view, { stage: "move", option: walk, targets: [] });
  const some = cells.find((cell) => cell.reach);
  assert.ok(some, "and at least one square can be walked to");
  assert.match(
    rulesetCellSentences(some, view, t).join(" "),
    /Can be walked to for \d+ paces\.$/u,
    "Ember Roads walks in paces, and the very same code says so",
  );
  // A square the server prices in actions carries them to the board and its spoken sentence; one
  // without looks as it always did.
  const firstFree = cells.find((cell) => cell.reach)!;
  const priced = rulesetBoardCells(view, {
    stage: "move",
    option: {
      ...walk,
      cells: walk.cells!.map((cell) =>
        cell.x === firstFree.x && cell.y === firstFree.y ? { ...cell, actions: 2 } : cell,
      ),
    },
    targets: [],
  });
  const boughtCell = priced.find((cell) => cell.x === firstFree.x && cell.y === firstFree.y)!;
  assert.equal(boughtCell.reach?.actions, 2);
  assert.match(rulesetCellSentences(boughtCell, view, t).join(" "), /for \d+ paces \u00b7 2 actions\.$/u);
  assert.equal(firstFree.reach?.actions, undefined, "no actions key on a square that costs none");
  // Ember Roads declares no `opportunity`, so no square on it is ever walked through a swing.
  assert.ok(
    cells.every((cell) => (cell.reach?.provokes.length ?? 0) === 0),
    "a ruleset with no strike at somebody walking away marks no square as provoking one",
  );
}

// ── Aiming a shape: the cells are the server's, and so is everybody they catch ──
{
  const grid = drawn("........", "........", "........");
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 13,
    combatants: [corwinWithFireball(), lurker({ health: 30 }), lurker({ health: 30 })].map((entry, index) =>
      index === 2 ? { ...entry, id: "lurker2", name: "Second Lurker" } : entry,
    ),
    board: {
      grid,
      placements: { corwin: { x: 0, y: 1 }, lurker: { x: 5, y: 1 }, lurker2: { x: 6, y: 1 } },
    },
    roller: dice(18, 3, 2),
  });
  const view = viewOf(state, [], { definition: fiveE, actorId: "corwin" });
  const shape = view.options!.find((option) => !!option.area);
  assert.ok(shape, "the wizard's shaped spell is on the menu");
  assert.ok(rulesetOptionNeedsAim(shape!), "and taking it asks for a square rather than a name");
  assert.ok(!rulesetOptionNeedsCell(shape!));
  assert.deepEqual(shape!.targetIds, [], "a shape names nobody: the cells decide who it catches");
  const step: RulesetMenuStep = { stage: "aim", option: shape!, targets: [] };
  const cells = rulesetBoardCells(view, step);
  const aimable = cells.filter((cell) => cell.aim);
  assert.ok(aimable.length > 0, "there is somewhere to aim it");
  assert.deepEqual(
    new Set(aimable.map((cell) => rulesetCellKey(cell))),
    new Set(shape!.aim!.map((entry) => rulesetCellKey(entry))),
    "exactly the squares the server offered, and no shape invented here",
  );
  const both = aimable.find(
    (cell) => cell.aim!.targetIds.includes("lurker") && cell.aim!.targetIds.includes("lurker2"),
  );
  assert.ok(both, "one aim catches both of them");
  assert.match(
    rulesetCellSentences(both!, view, t).join(" "),
    /Can be aimed at, catching [^.]*Thorn Lurker[^.]*Second Lurker\.$/u,
    "and it names who, in the order the server sent",
  );
  // A friend caught by it is named exactly as an opponent is, because a shape does not care.
  const friendlyFire = aimable.find((cell) => cell.aim!.targetIds.includes("corwin"));
  assert.ok(friendlyFire, "a shape this wide catches the caster's own side too");
  assert.match(
    rulesetCellSentences(friendlyFire!, view, t).join(" "),
    /Can be aimed at, catching [^.]*Corwin[^.]*\.$/u,
    "and the board says so before it is confirmed",
  );
  const alone = aimable.find((cell) => cell.aim!.targetIds.length === 1)!;
  assert.ok(alone, "and an aim at the edge catches one of them");
  // An empty aim still says what it would do, rather than saying nothing.
  assert.match(
    rulesetCellSentences({ ...alone, aim: { targetIds: [] } }, view, t).join(" "),
    /Can be aimed at, catching nobody\.$/u,
  );
  // An id the fight no longer holds is left out rather than printed as a gap.
  assert.match(
    rulesetCellSentences({ ...alone, aim: { targetIds: ["lurker", "ghost"] } }, view, t).join(" "),
    /catching Thorn Lurker\.$/u,
  );
  // A shape with nowhere to land is STILL an aiming step: the server refuses a shape sent with no
  // square, so the step opens, lights nothing up and says so, rather than sending a choice that fails.
  const nowhere = { ...shape!, aim: undefined };
  assert.ok(rulesetOptionNeedsAim(nowhere));
  assert.ok(!rulesetOptionHasAim(nowhere));
  assert.ok(rulesetOptionHasAim(shape!));
  assert.ok(
    rulesetBoardCells(view, { stage: "aim", option: nowhere, targets: [] }).every((cell) => !cell.aim),
    "and no square is offered",
  );
  assert.equal(
    t("game.combat.ruleset.board.aimNobody", { label: "Fireball" }),
    "Fireball would catch nobody from here. Move closer, or go back.",
  );
}

// ── Laying a wall, and setting down copies (1.177, 1.178) ──
{
  const base = { id: "w", kind: "ability", label: "Wall", targets: { side: "any", count: 1 }, targetIds: [] } as const;
  const wall = { ...base, area: { shape: "wall", size: 3, ring: 4, sided: true, range: 12 } } as never;
  // Set down first, then turned by the square it runs toward; the same square lays it across.
  const first = rulesetAimTake(wall, undefined, { x: 5, y: 5 });
  assert.deepEqual(first, { lay: { at: { x: 5, y: 5 } } });
  assert.ok(rulesetAimTurning(wall, "lay" in first ? first.lay : undefined));
  assert.deepEqual(rulesetAimTake(wall, { at: { x: 5, y: 5 }, side: "near" }, { x: 8, y: 5 }), {
    send: { at: { x: 5, y: 5 }, side: "near", toward: { x: 8, y: 5 } },
  });
  assert.deepEqual(rulesetAimTake(wall, { at: { x: 5, y: 5 } }, { x: 5, y: 5 }), { send: { at: { x: 5, y: 5 } } });
  // A ring goes at once, and is never turning.
  assert.deepEqual(rulesetAimTake(wall, { ring: true }, { x: 6, y: 6 }), { send: { at: { x: 6, y: 6 }, ring: true } });
  assert.ok(!rulesetAimTurning(wall, { ring: true, at: { x: 6, y: 6 } }));
  // Only a pick that finishes a shape laid over several confirms it: a ring chosen in the menu, or a
  // shape with nothing set down yet, waits for a second tap on the same square.
  assert.ok(!rulesetAimLaidOverPicks({ ring: true }));
  assert.ok(!rulesetAimLaidOverPicks(undefined));
  assert.ok(rulesetAimLaidOverPicks({ at: { x: 5, y: 5 } }));
  assert.ok(rulesetAimLaidOverPicks({ at: { x: 1, y: 1 }, also: [{ x: 3, y: 1 }] }));
  // Three copies: two picks wait, the third sends; a square picked twice changes nothing.
  const storm = { ...base, area: { shape: "box", size: 2, copies: 3, range: 30 } } as never;
  const one = rulesetAimTake(storm, undefined, { x: 1, y: 1 });
  assert.ok("lay" in one);
  assert.deepEqual(rulesetAimTake(storm, one.lay, { x: 1, y: 1 }), { lay: one.lay });
  const two = rulesetAimTake(storm, one.lay, { x: 3, y: 1 });
  assert.ok("lay" in two);
  assert.deepEqual(rulesetAimSoFar(two.lay), { at: { x: 1, y: 1 }, also: [{ x: 3, y: 1 }] });
  assert.deepEqual(rulesetAimTake(storm, two.lay, { x: 5, y: 1 }), {
    send: {
      at: { x: 1, y: 1 },
      also: [
        { x: 3, y: 1 },
        { x: 5, y: 1 },
      ],
    },
  });
  // A plain shape sends where it is aimed.
  const ball = { ...base, area: { shape: "burst", size: 2, range: 30 } } as never;
  assert.deepEqual(rulesetAimTake(ball, undefined, { x: 2, y: 2 }), { send: { at: { x: 2, y: 2 } } });
  assert.equal(rulesetAimSoFar(undefined), null);
}

// ── The menu groups, the movement group first on a turn ──
{
  // A symbol throw's spends (1.382) are only ever asked in a window of their own, so they lead it.
  assert.deepEqual(
    [...RULESET_MENU_KINDS],
    ["spend", "move", "attack", "reload", "ability", "item", "switch", "block", "contest", "standard", "end-turn"],
  );
  assert.ok(messages["game.combat.ruleset.group.spend"], "en.json is missing the spend heading");
  const engine = {
    id: "engine-spends",
    kind: "spend",
    label: "Cut deeper, Rally",
    targets: { side: "self", count: 0 },
    targetIds: [],
    symbolSpend: { engine: true, picks: [] },
  } as never;
  assert.equal(rulesetOptionLabel(engine, t), "Let the Engine choose: Cut deeper, Rally");
  // The browser's choice is carried into a symbol fight once, and never while a decision is open.
  const fightView = (choose: boolean, extra: Record<string, unknown> = {}) =>
    ({ id: "fight", instanceId: "row-1", revision: 4, ruleset: { spends: { choose } }, ...extra }) as never;
  const sends = { key: "fight|row-1", send: true, revision: 4, view: 100 };
  const carriedOnce = { key: "fight|row-1", lost: 0 };
  assert.deepEqual(rulesetSpendCarry(fightView(false), 100, false, null, true), sends);
  assert.deepEqual(rulesetSpendCarry(fightView(false), 100, false, null, false), { ...sends, send: false });
  assert.deepEqual(rulesetSpendCarry(fightView(true), 100, false, null, true), { ...sends, send: false });
  assert.equal(rulesetSpendCarry(fightView(false), 100, false, carriedOnce, true), null, "carried once");
  assert.equal(rulesetSpendCarry(fightView(false, { window: { id: "w" } }), 100, false, null, true), null, "waits");
  assert.equal(rulesetSpendCarry(fightView(false), 100, true, null, true), null, "waits for a step in flight");
  assert.equal(
    rulesetSpendCarry({ id: "fight", revision: 1 } as never, 100, false, null, true),
    null,
    "no symbol fight",
  );
  assert.equal(
    rulesetSpendCarry(fightView(false, { outcome: "victory" }), 100, false, null, true),
    null,
    "a fight over",
  );
  assert.deepEqual(
    rulesetSpendCarry(fightView(false, { instanceId: "row-2" }), 100, false, carriedOnce, true),
    { ...sends, key: "fight|row-2" },
    "a restored checkpoint is another fight",
  );
  // One the rules refused waits for the fight to move; one lost on the way waits for a fresh view,
  // up to its tries, and a refusal never counts against them.
  const refusedAt = { key: "fight|row-1", lost: 0, failed: { refused: true as const, at: 4 } };
  assert.equal(rulesetSpendCarry(fightView(false), 100, false, refusedAt, true), null, "not again at that revision");
  assert.deepEqual(rulesetSpendCarry(fightView(false, { revision: 5 }), 100, false, refusedAt, true), {
    ...sends,
    revision: 5,
  });
  const lost = (count: number) => ({ key: "fight|row-1", lost: count, failed: { refused: false as const, view: 100 } });
  assert.equal(rulesetSpendCarry(fightView(false), 100, false, lost(1), true), null, "lost: not from the same view");
  assert.deepEqual(
    rulesetSpendCarry(fightView(false), 101, false, lost(1), true),
    { ...sends, view: 101 },
    "a fresh one",
  );
  assert.equal(
    rulesetSpendCarry(fightView(false), 101, false, lost(RULESET_SPEND_CARRY_TRIES), true),
    null,
    "its tries",
  );
  // The carry itself: one command however often it runs, and a failure marked by how it failed.
  {
    const carried: { current: RulesetSpendCarried | null } = { current: null };
    const sent: Array<(error: unknown) => void> = [];
    const send = (_command: unknown, options: { onError: (error: unknown) => void }) => sent.push(options.onError);
    const refused = (error: unknown) => error === "refused";
    /** One render of the screen: the gate, then the effect, as DirectedCombatUI runs them. */
    const render = (view: number, revision = 4) =>
      runRulesetSpendCarry(
        rulesetSpendCarry(fightView(false, { revision }), view, false, carried.current, true),
        carried,
        send,
        refused,
      );
    render(100);
    render(100);
    assert.equal(sent.length, 1, "run twice by one closure, one command leaves");
    assert.deepEqual(carried.current, carriedOnce);
    sent[0]!("refused");
    assert.deepEqual(carried.current, refusedAt, "a refusal is marked at its revision, and not counted");
    render(100);
    assert.equal(sent.length, 1, "and not sent again there");
    render(100, 5);
    assert.equal(sent.length, 2, "but once the fight has moved");
    sent[1]!(new Error("network"));
    assert.deepEqual(carried.current, { key: "fight|row-1", lost: 1, failed: { refused: false, view: 100 } });
    render(100, 5);
    render(100, 5);
    assert.equal(sent.length, 2, "a lost one is not resent in a burst from the view it failed on");
    render(101, 5);
    assert.equal(sent.length, 3, "only once a fresh view comes in");
    sent[2]!(new Error("network"));
    render(102, 5);
    sent[3]!(new Error("network"));
    render(103, 5);
    assert.equal(sent.length, RULESET_SPEND_CARRY_TRIES + 1, "three losses in all, after the refusal, then it stops");
    runRulesetSpendCarry({ ...sends, send: false }, { current: null }, send, refused);
    assert.equal(sent.length, RULESET_SPEND_CARRY_TRIES + 1, "nothing to send is nothing sent");
  }
  const grid = drawn(".....", ".....");
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 21,
    combatants: [brenna, lurker({ health: 30 })],
    board: { grid, placements: { brenna: { x: 0, y: 0 }, lurker: { x: 4, y: 1 } } },
    roller: dice(19, 2),
  });
  const groups = rulesetMenuGroups(menuOf(fiveE, state, "brenna"));
  assert.equal(groups[0]?.kind, "move", "where you go comes before what you swing");
  assert.equal(groups[0]?.labelKey, "game.combat.ruleset.group.move");
  assert.ok(messages[groups[0]!.labelKey], "en.json is missing the movement heading");
  assert.equal(groups.at(-1)?.kind, "end-turn", "and ending the turn is still last");
}

// ── The four refusals a board adds, as sentences ──
{
  assert.equal(
    rulesetRefusalText("ruleset_combat_unreachable", "The rules refused that choice.", t),
    "They cannot walk to that square.",
  );
  assert.equal(
    rulesetRefusalText("ruleset_combat_out-of-reach", "The rules refused that choice.", t),
    "That is further off than this reaches.",
  );
  assert.equal(
    rulesetRefusalText("ruleset_combat_no-line-of-sight", "The rules refused that choice.", t),
    "Something solid stands in the way.",
  );
  assert.equal(
    rulesetRefusalText("ruleset_combat_bad-cell", "The rules refused that choice.", t),
    "That is not a square this can be aimed at.",
  );
}

// ── Drift guard: every refusal the resolver can give has words on both sides ──
{
  // The reasons are read out of the shared union, and the server's sentences out of its own map, so a
  // reason added to one and not the others fails here rather than printing a code at a player.
  const typesText = readSource("packages/shared/src/features/ruleset-combat/types.ts");
  const start = typesText.indexOf("export type RulesetCombatRefusal");
  const end = typesText.indexOf(";", start);
  assert.ok(start >= 0 && end > start, "the refusal union was not found where it used to be");
  const reasons = [...typesText.slice(start, end).matchAll(/\|\s*"([^"]+)"/gu)].map((match) => match[1]!);
  assert.ok(reasons.length >= 18, "the refusal union was not read in full");
  assert.ok(reasons.includes("no-health"), "the refusal a creature with no health gives is in the union");

  const serverText = readSource("packages/server/src/services/game/ruleset-combat-director.service.ts");
  const mapStart = serverText.indexOf("function rulesetRefusalMessage");
  const mapEnd = serverText.indexOf("\n}\n", mapStart);
  assert.ok(mapStart >= 0 && mapEnd > mapStart, "the server's refusal sentences were not found");
  const serverMap = serverText.slice(mapStart, mapEnd);
  const said = new Set(
    [...serverMap.matchAll(/^\s*(?:"([^"]+)"|([a-z]+)):\s*"/gmu)].map((match) => match[1] ?? match[2]!),
  );

  for (const reason of reasons) {
    const key = rulesetRefusalKey(reason);
    assert.ok(
      typeof messages[key] === "string" && messages[key]!.length > 0,
      `en.json has no sentence for "${reason}" (${key})`,
    );
    assert.equal(
      rulesetRefusalText(`ruleset_combat_${reason}`, "The rules refused that choice.", t),
      messages[key],
      `the screen reads its own sentence for "${reason}"`,
    );
    assert.ok(said.has(reason), `the server has no sentence of its own for "${reason}"`);
  }
}

// ── The log says a walk in the ruleset's own distance, on both examples ──
{
  const grid = drawn("......", "......");
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 31,
    combatants: [brenna, lurker({ health: 30 })],
    board: { grid, placements: { brenna: { x: 0, y: 0 }, lurker: { x: 5, y: 1 } } },
    roller: dice(19, 2),
  });
  const feet = rulesetCombatNames(fiveE, viewOf(state, [], { definition: fiveE }), t);
  const walked: DirectedRulesetEvent = {
    type: "move",
    actorId: "brenna",
    from: { x: 0, y: 0 },
    to: { x: 3, y: 0 },
    path: [
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ],
    cost: 3,
    left: 3,
  };
  assert.equal(
    rulesetCombatEventLine(walked, feet, t),
    "Brenna moves to 3, 0 for 15 ft and has 15 ft left.",
    "three squares is fifteen feet, because that is what the file says a square is worth",
  );
  assert.equal(
    rulesetCombatEventLine({ ...walked, to: { x: 0, y: 0 }, path: [], cost: 3, left: 0 }, feet, t),
    "Brenna gets back up, which costs 15 ft.",
  );

  const emberState = createRulesetEncounter({
    definition: ember,
    seed: 33,
    combatants: [juno(), rustJackal()],
    board: { grid, placements: { juno: { x: 0, y: 0 }, jackal: { x: 5, y: 1 } } },
    roller: dice(4, 5, 3, 2),
  });
  const paces = rulesetCombatNames(ember, viewOf(emberState, [], { definition: ember }), t);
  assert.equal(
    rulesetCombatEventLine({ ...walked, actorId: "juno" }, paces, t),
    "Juno moves to 3, 0 for 6 paces and has 6 paces left.",
    "the very same event, in the unit the other ruleset chose",
  );
  assert.equal(
    rulesetCombatEventLine({ ...walked, bought: 2 }, feet, t),
    "Brenna moves to 3, 0 for 15 ft and has 15 ft left. (spends 2 actions)",
  );
  assert.equal(
    rulesetCombatEventLine({ ...walked, bought: 1 }, feet, t),
    "Brenna moves to 3, 0 for 15 ft and has 15 ft left. (spends 1 action)",
  );
  // Knocked down as the walk sets off: stopped before the first step, not getting back up.
  assert.equal(
    rulesetCombatEventLine(
      { ...walked, to: { x: 0, y: 0 }, path: [], cost: 0, left: 5, stopped: true, bought: 1 },
      feet,
      t,
    ),
    "Brenna is stopped at 0, 0. (spends 1 action)",
  );
  // A fight with no board has no unit to say it in, and the line still prints.
  const flat = rulesetCombatNames(fiveE, viewOf(state), t);
  assert.equal(rulesetCombatEventLine(walked, flat, t), "Brenna moves to 3, 0 for 3 and has 3 left.");
}

// ── A phone's tap is never taken for a hover ──
{
  // A board square that changes the page under a tap's mouse enter has the tap read as a hover, so
  // the first tap on a square did nothing. Hover reads a square for a mouse or a pen only, and a
  // phone is told to tap rather than press Enter.
  for (const key of ["aimPromptTouch", "movePromptTouch", "teleportPromptTouch"]) {
    const line = messages[`game.combat.ruleset.board.${key}`];
    assert.ok(line && /^Tap /u.test(line) && !/Enter|Escape/u.test(line), `${key}: ${line}`);
  }
  assert.equal(messages["game.combat.ruleset.menu.fleeConfirmTouch"], "Leave the fight? Tap again");
}

// ── A companion is handed to the Engine whenever no decision is open ──
{
  // Having acted this round locked the select, so a companion whose turn came before any player's
  // could never be handed over; the ruleset fight's server takes the change at any time.
  const directed = readSource("packages/client/src/components/game/DirectedCombatUI.tsx");
  assert.match(
    directed,
    /party=\{s\.party\s*\.filter\(\(member\) => !board\.yours \|\| board\.yours\.includes\(member\.id\)\)\s*\.map\(\(member\) => \(\{ \.\.\.member, hasActed: false \}\)\)\}/u,
  );
}

// ── Closing setup after a failed Start keeps the game the Start made ──
{
  // The chat read lags behind Start Game, so the close used to try a delete the server refuses.
  const surface = readSource("packages/client/src/components/game/GameSurface.tsx");
  assert.match(surface, /const setupMadeGame = createGame\.data\?\.sessionChat\.id === activeChatId;/u);
  // The quiet "empty chat is dropped" path is gone (panel 2, N1): only the leave question or an untouched draft
  // discards, and a game the Start made is re-read on close so it shows as unfinished at once.
  assert.doesNotMatch(surface, /canAutoDeleteEmptySetupChat/u);
  assert.match(
    surface,
    /if \(setupMadeGame\) void queryClient\.invalidateQueries\(\{ queryKey: chatKeys\.detail\(activeChatId\) \}\);/u,
  );
  // Closed, it stays closed across a reload, and the page says setup didn't finish rather than spin.
  assert.match(surface, /writeSetupDismissed\(activeChatId, true\)/u);
  assert.match(surface, /readSetupDismissed\(activeChatId\) \? activeChatId : null/u);
  // "Unmade" covers a game still in setup and one never created ("Don't lose work, round 2").
  assert.match(surface, /const unmade = needsCreation \|\| sessionStatus === "setup";/u);
  assert.match(
    surface,
    /setupWizardDismissed && unmade && !gameSetup\.isPending && !createGame\.isPending && !isStreaming/u,
  );
  assert.ok(messages["ui.game.gamesurfacecomponent.setupNotFinished"]);
}

// ── A directed fight already over goes straight to its end (laptop playtest 2026-10-26) ──
{
  // The party fell and the server restarted before "Continue story": the same fight was set up again
  // behind "Combat starting", and only a second press showed the fall notice. The setup now looks the
  // fight up by its message first, and one already over is ended from its own summary, once.
  const surface = readSource("packages/client/src/components/game/GameSurface.tsx");
  const setup = surface.slice(
    surface.indexOf("const generateCombatStateForMessage = useCallback("),
    surface.indexOf('.post<EncounterInitResponse>("/encounter/init"'),
  );
  assert.match(setup, /\/game\/combat\/director\/state\?\$\{params\}/u);
  assert.match(setup, /if \(session\?\.outcome && session\.summary\) \{/u);
  assert.match(setup, /handleCombatEndRef\.current\(\s*session\.summary\.outcome,/u);
  assert.match(setup, /if \(endedDirectedFightRef\.current === directedFight\) \{/u);
  assert.match(
    surface,
    /if \(activeChatId && fightKey\) endedDirectedFightRef\.current = `\$\{activeChatId\}:\$\{fightKey\}`;/u,
  );
}

// ── The attack penalty and an action's price on screen (1.856) ──

{
  const state = createRulesetEncounter({
    definition: fiveE,
    seed: 7,
    combatants: [brenna, corwin, lurker()],
    roller: dice(10, 8, 3),
  });
  const attackAt = (
    bonuses: Array<{ condition: string; value: number; multipleAttack?: number }>,
    total: number,
  ): string =>
    line(fiveE, state, {
      type: "attack",
      actorId: "brenna",
      targetId: "lurker",
      optionId: "sword",
      label: "Longsword",
      rolls: [12],
      kept: 12,
      modifier: 9,
      bonuses,
      total,
      defense: 13,
      outcome: "hit",
      mode: "normal",
    } as DirectedRulesetEvent) ?? "";
  const penalty = (place: number) => ({ condition: "", multipleAttack: place, value: -5 });
  assert.match(attackAt([penalty(2)], 16), /: 12 \+ 9 - 5 \(second attack\) = 16 against/u);
  assert.match(attackAt([penalty(3)], 16), /12 \+ 9 - 5 \(third attack\) = 16 against/u);
  assert.match(attackAt([penalty(4)], 16), /12 \+ 9 - 5 \(attack 4\) = 16 against/u);
  assert.match(attackAt([penalty(11)], 16), /\(attack 11\) = 16 against/u);
  // A condition's own bonus is named as it always was, beside the penalty.
  assert.match(
    attackAt([{ condition: "bless", value: 3 }, penalty(2)], 19),
    /12 \+ 9 \+ 3 \(bless\) - 5 \(second attack\) = 19 against/u,
  );
  // A bonus with no place in the turn keeps printing as it did.
  assert.match(attackAt([{ condition: "", value: -5 }], 16), /12 \+ 9 - 5 \(\) = 16 against/u);

  // What an option that costs more than one says it spends, in the ruleset's own budget name.
  const budgetLabel = (id: string) => fiveE.combat!.economy.budgets.find((budget) => budget.id === id)?.label ?? id;
  const menu = menuOf(fiveE, state, "brenna");
  const sword = menu.find((option) => option.label === "Longsword")!;
  assert.equal(rulesetOptionCostText({ ...sword, price: 2 }, budgetLabel, t), "Spends 2 × Action");
  assert.equal(
    rulesetOptionCostText({ ...sword, price: 3, ammo: 12 }, budgetLabel, t),
    "Spends 3 × Action · 12 to shoot",
  );
  assert.equal(rulesetOptionCostText(sword, budgetLabel, t), "Spends Action", "no price reads as it always did");
  assert.equal(rulesetOptionSpendsText({ ...sword, price: 2 }, budgetLabel, t), "Spends 2 × Action");
  assert.equal(rulesetOptionSpendsText(sword, budgetLabel, t), undefined, "no price, nothing more to say");
  assert.equal(rulesetOptionSpendsText({ ...sword, budget: undefined, price: 2 }, budgetLabel, t), undefined);

  // The pip carries the number and says the same to a screen reader; without a price it is untouched.
  const mark = { id: "action", label: "Action", short: "A", fill: "#ff8597", count: 1 };
  const React = clientRequire("react");
  // tsx compiles the component with the classic runtime, which reads React off the global.
  (globalThis as { React?: unknown }).React = React;
  const { createElement } = React;
  const { renderToStaticMarkup } = clientRequire("react-dom/server");
  const pip = (price?: number, title?: string) =>
    renderToStaticMarkup(
      createElement(RulesetBudgetPip, {
        mark,
        size: "sm",
        ...(price ? { price } : {}),
        ...(title ? { title } : {}),
      }),
    );
  assert.match(pip(2, "Spends 2 × Action"), /aria-label="Spends 2 × Action"[^>]*>A2<\/span>/u);
  assert.match(pip(3), />A3<\/span>/u);
  assert.match(pip(), /aria-label="Action"[^>]*>A<\/span>/u);
  assert.match(pip(1), />A<\/span>/u, "a price of one is no price");

  // The menu's own wiring, from an option of a real priced ruleset: Dodge at two of three actions.
  const priced = parsed(fiveEText, (doc) => {
    doc.combat.economy.budgets[0].count = 3;
    doc.combat.standardCosts = { dodge: 2 };
  });
  const pricedState = createRulesetEncounter({
    definition: priced,
    seed: 7,
    combatants: [brenna, corwin, lurker()],
    roller: dice(10, 8, 3),
  });
  const pricedMenu = menuOf(priced, pricedState, "brenna");
  const dodge = pricedMenu.find((option) => option.kind === "standard" && option.label === "dodge")!;
  assert.equal(dodge.price, 2, "the ruleset prices Dodge at two");
  const pricedLabel = (id: string) => priced.combat!.economy.budgets.find((budget) => budget.id === id)?.label ?? id;
  const wired = rulesetOptionPipProps(dodge, pricedLabel, t);
  assert.deepEqual(wired, { price: 2, title: "Spends 2 × Action" });
  assert.match(
    renderToStaticMarkup(createElement(RulesetBudgetPip, { mark, size: "sm", ...wired })),
    /aria-label="Spends 2 × Action"[^>]*>A2<\/span>/u,
  );
  assert.deepEqual(
    rulesetOptionPipProps(
      pricedMenu.find((option) => option.label === "Longsword")!,
      pricedLabel,
      t,
    ),
    {},
  );

  // Having some of a budget and too little of it is told apart from having none.
  const serverSaid = readSource("packages/server/src/services/game/ruleset-combat-director.service.ts");
  assert.ok(
    serverSaid.includes('"short-budget": "They do not have enough left to spend on it this turn."'),
    "the server's own sentence covers being short",
  );
  assert.equal(
    rulesetRefusalText("ruleset_combat_short-budget", "x", t),
    "They do not have enough left to spend on it this turn.",
  );
}

// ── Dying kept as a value: the log, the pips and the Game Master's recap ──
{
  const valueRules = (
    labels: [string, string, string] = ["Dying", "Wounded", "Doomed"],
    before: Array<Record<string, unknown>> = [],
  ) =>
    parsed(fiveEText, (doc) => {
      doc.sheet.live.tracks.push(
        ...before,
        { id: "dying", label: labels[0], min: 0, max: 5 },
        { id: "wounded", label: labels[1], min: 0, max: 3 },
        { id: "doomed", label: labels[2], min: 0, max: 3 },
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
      };
    });
  const rules = valueRules();
  const state = createRulesetEncounter({
    definition: rules,
    seed: 5,
    combatants: [brenna, corwin, lurker()],
    roller: dice(10, 8, 3),
  });
  const said = (event: DirectedRulesetEvent, definition = rules) => line(definition, state, event);
  const dyingValue = (more: Record<string, unknown>) =>
    ({
      type: "dyingValue",
      actorId: "brenna",
      from: 0,
      to: 1,
      diesAt: 4,
      result: "dying",
      ...more,
    }) as DirectedRulesetEvent;
  const check = (kept: number, difficulty: number, band: string) => ({ kept, difficulty, band });

  assert.equal(said(dyingValue({ cause: "down" })), "Brenna goes down, dying 1 of 4.");
  assert.equal(said(dyingValue({ cause: "harmed", from: 1, to: 2 })), "Brenna is hurt while down: dying 1 to 2.");
  assert.equal(
    said(dyingValue({ cause: "recovery", from: 2, to: 1, roll: check(15, 12, "success") })),
    "Brenna's recovery check: 15 against 12, success. Dying 2 to 1.",
  );
  assert.equal(
    said(dyingValue({ cause: "recovery", from: 1, to: 2, roll: check(4, 12, "failure") })),
    "Brenna's recovery check: 4 against 12, failure. Dying 1 to 2.",
  );
  assert.equal(
    said(
      dyingValue({
        cause: "recovery",
        from: 1,
        to: 0,
        roll: check(15, 11, "success"),
        wounded: { from: 0, to: 1 },
        result: "stable",
      }),
    ),
    "Brenna's recovery check: 15 against 11, success. No longer dying, still down. Wounded 1.",
  );
  assert.equal(
    said(dyingValue({ cause: "recovery", from: 1, to: 0, roll: check(25, 11, "critical-success"), result: "stable" })),
    "Brenna's recovery check: 25 against 11, critical success. No longer dying, still down.",
    "wounded is told only where it changed",
  );
  assert.equal(
    said(dyingValue({ cause: "recovery", from: 3, to: 4, roll: check(3, 13, "critical-failure"), result: "dead" })),
    "Brenna's recovery check: 3 against 13, critical failure. Brenna dies.",
  );
  assert.equal(
    said(dyingValue({ cause: "healed", from: 2, to: 0, wounded: { from: 0, to: 1 }, result: "recovered" })),
    "Brenna is no longer dying. Wounded 1.",
  );
  assert.equal(
    said(dyingValue({ cause: "stabilized", from: 2, to: 0, wounded: { from: 1, to: 2 }, result: "stable" })),
    "Brenna is no longer dying. Wounded 2.",
  );
  assert.equal(
    said(dyingValue({ cause: "stabilized", from: 2, to: 0, result: "stable" })),
    "Brenna is no longer dying.",
  );
  assert.equal(
    said(dyingValue({ cause: "harmed", from: 2, to: 3, diesAt: 3, result: "dead" })),
    "Brenna dies at dying 3.",
  );
  assert.equal(
    said(dyingValue({ cause: "doomed", from: 3, to: 3, diesAt: 3, result: "dead" })),
    "Brenna dies at dying 3.",
  );
  assert.equal(
    said(dyingValue({ cause: "down", from: 0, to: 4, result: "dead" })),
    "Brenna dies at dying 4.",
    "dropped straight to the limit",
  );

  // A death bought off, a treatment gone wrong and first aid's own contest, each in its own words.
  const spent = { pool: "hp", amount: 3 };
  assert.equal(
    said(dyingValue({ cause: "down", from: 0, to: 0, spent, result: "rescued" })),
    "Brenna spends all Hit points (3) to cheat death: still down, but stable.",
  );
  assert.equal(
    said(
      dyingValue({
        cause: "recovery",
        from: 3,
        to: 0,
        spent,
        roll: check(3, 13, "critical-failure"),
        result: "rescued",
      }),
    ),
    "Brenna's recovery check: 3 against 13, critical failure. Brenna spends all Hit points (3) to cheat death: still down, but stable.",
  );
  assert.equal(
    said(dyingValue({ cause: "harmed", from: 3, to: 0, spent, result: "rescued" })),
    "Brenna spends all Hit points (3) to cheat death: still down, but stable.",
    "a rescue is never told as harm or as a death",
  );
  assert.equal(
    said(dyingValue({ cause: "worsened", sourceId: "corwin", from: 1, to: 2 })),
    "Corwin's help goes wrong: Brenna's dying 1 to 2.",
  );
  assert.equal(
    said(dyingValue({ cause: "worsened", sourceId: "corwin", from: 3, to: 4, diesAt: 4, result: "dead" })),
    "Corwin's help goes wrong: Brenna dies at dying 4.",
  );
  assert.equal(
    said(dyingValue({ cause: "worsened", sourceId: "corwin", from: 1, to: 0, spent, result: "rescued" })),
    "Brenna spends all Hit points (3) to cheat death: still down, but stable.",
  );
  const firstAid = {
    type: "contest",
    actorId: "corwin",
    targetId: "brenna",
    optionId: "aid",
    label: "First Aid",
    attacker: { check: "medicine", kept: 14, total: 14, modifier: 0, mode: "normal", rolls: [14] },
    defender: { check: "medicine", kept: 0, total: 0, modifier: 0, mode: "normal", rolls: [] },
    difficulty: 12,
    against: { kind: "recovery" },
    winner: "actor",
  } as unknown as DirectedRulesetEvent;
  assert.match(String(said(firstAid)), /against recovery DC 12/u);
  // Told once: the plain lines around a rescue add nothing, and the rich log agrees.
  const saved = [
    { seq: 1, event: { type: "down", actorId: "brenna", dying: true } as DirectedRulesetEvent },
    { seq: 2, event: dyingValue({ cause: "down", from: 0, to: 0, spent, result: "rescued" }) },
    { seq: 3, event: { type: "stabilized", targetId: "brenna", sourceId: "brenna" } as DirectedRulesetEvent },
  ];
  const tellAll = (told: typeof saved) =>
    rulesetCombatLogLines(told, rulesetCombatNames(rules, viewOf(state), t), t).map((entry) => entry.text);
  assert.deepEqual(tellAll(saved), ["Brenna spends all Hit points (3) to cheat death: still down, but stable."]);
  const savedView = { ...viewOf(state), events: saved } as never;
  assert.deepEqual(
    rulesetRichLogLines(rules, savedView, t).map((one) => one.text),
    tellAll(saved),
  );

  // The drop is told once: by the line that has the number, not by the plain one before it.
  const falls = [
    { seq: 1, event: { type: "down", actorId: "brenna", dying: true } as DirectedRulesetEvent },
    { seq: 2, event: dyingValue({ cause: "down" }) },
  ];
  const lines = (definition: RulesetDefinition, told = falls) =>
    rulesetCombatLogLines(told, rulesetCombatNames(definition, viewOf(state), t), t).map((entry) => entry.text);
  assert.deepEqual(lines(rules), ["Brenna goes down, dying 1 of 4."]);
  assert.deepEqual(
    lines(fiveE, falls.slice(0, 1)),
    ["Brenna goes down and is fighting to hold on."],
    "5e's own line is as it was",
  );
  assert.equal(said({ type: "down", actorId: "brenna", dying: false }), "Brenna goes down.");

  // Another ruleset's own words for the tracks.
  const peril = valueRules(["Peril", "Scars", "Fate"]);
  assert.equal(said(dyingValue({ cause: "down" }), peril), "Brenna goes down, peril 1 of 4.");
  assert.equal(
    said(dyingValue({ cause: "recovery", from: 2, to: 1, roll: check(15, 12, "success") }), peril),
    "Brenna's recovery check: 15 against 12, success. Peril 2 to 1.",
  );
  assert.equal(
    said(dyingValue({ cause: "healed", from: 2, to: 0, wounded: { from: 0, to: 1 }, result: "recovered" }), peril),
    "Brenna is no longer peril. Scars 1.",
  );

  // Both logs tell a dying track eased to nothing by the line after it, and a move with none after it.
  const track = { type: "track", targetId: "brenna", track: "dying", label: "Dying", from: 1, to: 0 };
  const steadied = { type: "dyingValue", actorId: "brenna", sourceId: "corwin", cause: "stabilized", from: 1, to: 0 };
  const told = (...events: object[]) => {
    const seen = { ...viewOf(state), events: events.map((event, at) => ({ seq: at + 1, event })) } as never;
    const rich = rulesetRichLogLines(rules, seen, t).length;
    assert.equal(rulesetCombatLogLines((seen as any).events, rulesetCombatNames(rules, seen, t), t).length, rich);
    return rich;
  };
  assert.equal(told(track, { ...steadied, diesAt: 4, result: "stable" }), 1);
  assert.equal(told(track), 1);
  assert.equal(told(track, { ...steadied, actorId: "corwin", diesAt: 4, result: "stable" }), 2);

  // The pips: the track named from the sheet, an accessible count, wounded and doomed above 0 only.
  const React = clientRequire("react");
  (globalThis as { React?: unknown }).React = React;
  const { createElement } = React;
  const { renderToStaticMarkup } = clientRequire("react-dom/server");
  const pips = (track: Record<string, number>, definition = rules) =>
    renderToStaticMarkup(
      createElement(RulesetDyingValue, { track, names: rulesetCombatNames(definition, viewOf(state), t), t }),
    );
  const shown = pips({ dying: 2, diesAt: 4, wounded: 1, doomed: 2 });
  assert.match(shown, /aria-label="Dying 2 of 4"/u);
  assert.equal((shown.match(/data-pip="on"/gu) ?? []).length, 2);
  // In the theme's accent as it holds still, never a colour of its own or one that pulses.
  assert.equal((shown.match(/ bg-\[var\(--marinara-app-accent-static\)\]/gu) ?? []).length, 2);
  assert.doesNotMatch(shown, /red-500|destructive/u);
  assert.equal((shown.match(/data-pip="off"/gu) ?? []).length, 2);
  assert.match(shown, />Dying</u);
  assert.match(shown, />Wounded 1</u);
  assert.match(shown, />Doomed 2</u);
  assert.match(pips({ dying: 1, diesAt: 3 }, peril), />Peril</u);
  assert.equal(pips({ dying: 0, diesAt: 4, wounded: 0, doomed: 0 }), "", "nothing above 0 shows nothing");
  assert.doesNotMatch(pips({ dying: 3, diesAt: 4 }), /Wounded|Doomed/u);
  assert.match(pips({ dying: 0, diesAt: 4, wounded: 2 }), />Wounded 2</u);
  assert.doesNotMatch(pips({ dying: 0, diesAt: 4, wounded: 2 }), /aria-label/u);
  assert.equal((pips({ dying: 4, diesAt: 5 }).match(/data-pip=/gu) ?? []).length, 5, "up to five pips");
  // A limit off the sheet may be any number: past a row that reads at a glance it is written out.
  assert.equal((pips({ dying: 1, diesAt: 10 }).match(/data-pip=/gu) ?? []).length, 10);
  for (const track of [
    { dying: 3, diesAt: 11 },
    { dying: 3, diesAt: 100_000, wounded: 1 },
  ] as Array<Record<string, number>>) {
    const written = pips(track);
    assert.doesNotMatch(written, /data-pip=/u);
    assert.match(written, new RegExp(`>Dying 3 of ${track.diesAt}<`, "u"));
  }

  // The Game Master's recap says it by number, each only above 0.
  const lowered = createRulesetEncounter({
    definition: rules,
    seed: 5,
    combatants: [
      { ...brenna, live: { pools: { hp: { value: 0 } }, tracks: { dying: 2, wounded: 1, doomed: 0 } } },
      { ...corwin, live: { tracks: { wounded: 2 } } },
      lurker(),
    ],
    roller: dice(10, 8, 3),
  });
  const summary = rulesetEncounterSummary(rules, lowered);
  assert.deepEqual(summary.party[0]!.dyingValue, { dying: 2, diesAt: 4, wounded: 1, recoveryDc: 12 });
  assert.deepEqual(summary.party[1]!.dyingValue, { dying: 0, diesAt: 4, wounded: 2 });
  const member = (index: number, more: Record<string, unknown>) => ({ ...summary.party[index]!, ...more });
  assert.equal(
    rulesetCombatRecapLines(rules, {
      ...summary,
      party: [member(0, { health: 0, down: true, dying: true, conditions: ["unconscious"] }), member(1, {})],
    })[0],
    "Party on 5e (SRD 5.1) rules: Brenna: 0/60 Hit points (dying 2 of 4, wounded 1; Unconscious); Corwin: 38/38 Hit points (wounded 2)",
  );
  assert.equal(
    rulesetCombatRecapLines(rules, {
      ...summary,
      party: [
        member(0, {
          health: 0,
          down: true,
          dying: true,
          stable: true,
          dyingValue: { dying: 0, diesAt: 4, wounded: 2, doomed: 1 },
        }),
        member(1, { dead: true, dyingValue: { dying: 4, diesAt: 4, wounded: 2 } }),
      ],
    })[0],
    "Party on 5e (SRD 5.1) rules: Brenna: 0/60 Hit points (stable; wounded 2, doomed 1; Unconscious); Corwin: 38/38 Hit points (dead)",
  );
  // Somebody left dying has checks to make in the story, and only they do.
  const recap = (definition: RulesetDefinition, ...party: Array<(typeof summary.party)[number]>) =>
    rulesetCombatRecapLines(definition, { ...summary, party });
  const going = recap(rules, member(0, {}), member(1, {}));
  const still = going.findIndex((line) => line.startsWith("Still dying: "));
  assert.ok(going[still - 1]!.startsWith("Sheets: "), going.join("\n"));
  assert.equal(
    going[still],
    'Still dying: Brenna (dying 2 of 4). Each rolls against their own number now: Brenna 12. This goes on in the story. For each recovery check, roll 1d20 against 10 plus their dying: success lowers it by 1, failure raises it by 1, and 10 or more past it either way by 2. A 20 makes the result one step better and a 1 one step worse. Write where it then stands as [sheet: who="Name" op="track" track="Dying" to="N"], the one number above you do change. At 0 the Engine marks them stable and adds wounded by itself.',
  );
  // Two of them at different numbers are each told their own, and a number the sheet works out is not a constant.
  const both = recap(rules, member(0, {}), member(1, { dyingValue: { dying: 3, diesAt: 4, recoveryDc: 15 } })).find(
    (line) => line.startsWith("Still dying: "),
  )!;
  assert.match(
    both,
    /^Still dying: Brenna \(dying 2 of 4\); Corwin \(dying 3 of 4\)\. Each rolls against their own number now: Brenna 12, Corwin 15\. /u,
  );
  const sheetDc = valueRules();
  (sheetDc.combat!.dying as { recovery: { dc: unknown } }).recovery.dc = { field: "level" };
  const worked = recap(sheetDc, member(0, {})).find((line) => line.startsWith("Still dying: "))!;
  assert.doesNotMatch(worked, /\[object|against \d+ plus/u);
  assert.match(worked, /Brenna 12\./u);
  assert.match(worked, /against their own number, given above, which goes up and down with their dying: success/u);
  // With no numbers listed there is nothing above to point at, and the ruleset's own word is used.
  const unlisted = valueRules(["Peril", "Scarred", "Cursed"]);
  (unlisted.combat!.dying as { recovery: { dc: unknown } }).recovery.dc = { field: "level" };
  const bare = recap(unlisted, member(0, { dyingValue: { dying: 2, diesAt: 4 } })).find((line) =>
    line.startsWith("Still dying: "),
  )!;
  assert.doesNotMatch(bare, /given above/u);
  assert.match(bare, /against their own number, which goes up and down with their peril: success/u);
  const perilous = valueRules(["Peril", "Scarred", "Cursed"]);
  assert.match(
    recap(perilous, member(0, {})).find((line) => line.startsWith("Still dying: "))!,
    /Brenna \(peril 2 of 4\).*10 plus their peril.*track="Peril" to="N".*adds scarred by itself/u,
  );
  // A label that is another track's id would move that one, so the id is written instead.
  const tangled = valueRules(["Strain", "Wounded", "Doomed"], [{ id: "strain", label: "Stress", min: 0, max: 5 }]);
  assert.match(
    recap(tangled, member(0, {})).find((line) => line.startsWith("Still dying: "))!,
    /10 plus their strain.*track="dying" to="N"/u,
  );
  // Its id written so is its own, whatever an earlier track is labelled.
  const shadowed = valueRules(
    ["Recovery", "Wounded", "Doomed"],
    [
      { id: "gloom", label: "dying", min: 0, max: 5 },
      { id: "rest", label: "Recovery", min: 0, max: 5 },
    ],
  );
  const stillShadowed = recap(shadowed, member(0, {})).find((line) => line.startsWith("Still dying: "))!;
  const written = /track="([^"]+)" to="N"/u.exec(stillShadowed)![1]!;
  assert.equal(rulesetTrackNamed(shadowed.sheet.live.tracks, written)?.id, "dying");
  for (const [what, definition, more] of [
    ["stable", rules, { stable: true, dyingValue: { dying: 0, diesAt: 4, wounded: 2 } }],
    ["dead", rules, { dead: true, dyingValue: { dying: 4, diesAt: 4 } }],
    ["called", rules, { called: true }],
    ["5e", fiveE, { dying: true, dyingValue: undefined }],
  ] as const)
    assert.ok(!recap(definition, member(0, more)).some((line) => line.startsWith("Still dying")), what);
  const fiveSummary = rulesetEncounterSummary(
    fiveE,
    createRulesetEncounter({ definition: fiveE, seed: 5, combatants: [brenna, lurker()], roller: dice(10, 8, 3) }),
  );
  assert.equal("dyingValue" in fiveSummary.party[0]!, false, "a 5e summary is as it was");
}

// ── A real fight through the log: every line, so a repeat or a gap shows ──
{
  const valueFight = parsed(fiveEText, (doc) => {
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
  const spellOf = (id: string, mechanics: Record<string, unknown>) =>
    ({
      id,
      label: id,
      rows: [{ list: "spells", values: { name: id, level: 1, prepared: true } }],
      mechanics: { kind: "utility", targets: "ally", range: 60, ...mechanics },
    }) as unknown as RulesetCatalogEntry;
  const spells = [spellOf("steady", { stabilizes: true }), spellOf("ease", { tracks: [{ track: "dying", by: -1 }] })];
  const strike = { toHit: 10, damage: { count: 1, sides: 6, flat: 47 } };
  const foeBlock = {
    health: 500,
    defense: 12,
    initiativeModifier: 0,
    speed: 30,
    actions: [
      { id: "smash", name: "smash", budget: "action", reach: 60, ...strike },
      { id: "mend", name: "mend", budget: "action", reach: 60, targets: "any", heal: { count: 0, sides: 0, flat: 6 } },
    ],
  } as unknown as RulesetStatBlock;
  const faced = (...faces: number[]) => {
    const left = [...faces];
    return (sides: number) => (sides === 20 ? (left.shift() ?? 10) : 3);
  };
  /** A fight played from the foe's turns and the party's, and what its log says, line by line. */
  const played = (definition: RulesetDefinition, play: (turn: Turn) => void) => {
    const member = (id: string) => ({
      id,
      name: id.toUpperCase(),
      side: "party" as const,
      build: build({
        abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        fields: { level: 5, ac: 10, speed: 30, hp_max: 20, spellcasting_ability: "wis", slots_max_1: 4 },
        lists: { spells: spells.flatMap((entry) => rowsFromCatalogEntry("spells", entry).map((row) => row.row)) },
      }),
      live: { pools: { hp: { value: 20 } } },
      catalogs: { spells },
    });
    let state = createRulesetEncounter({
      definition,
      seed: 1,
      roller: () => 10,
      bestiary: { spells },
      combatants: [member("a"), member("b"), { id: "foe", name: "Foe", side: "enemy", block: foeBlock }],
      board: {
        grid: { width: 30, height: 9, tiles: Array.from({ length: 9 }, () => Array(30).fill("plains")) },
        placements: { a: { x: 2, y: 4 }, b: { x: 8, y: 4 }, foe: { x: 11, y: 8 } },
      },
    });
    state.order = ["a", "b", "foe"];
    state.turn = 2;
    const events: DirectedRulesetEvent[] = [];
    const turn: Turn = {
      act: (id, label, target, ...faces) => {
        state.turn = state.order.indexOf(id);
        rulesetCombatant(state, id)!.budgets.action = 1;
        const option = rulesetCombatOptions(definition, state, id).find((one) => one.label === label);
        assert.ok(option, `${id} has no ${label}`);
        const step = applyRulesetCombatChoice(
          definition,
          state,
          { actorId: id, optionId: option.id, targetIds: [target] },
          faced(...faces),
        );
        state = step.state;
        events.push(...step.events);
      },
      next: (...faces) => {
        const step = advanceRulesetTurn(definition, state, faced(...faces));
        state = step.state;
        events.push(...step.events);
      },
      to: (id) => {
        state.turn = state.order.indexOf(id);
      },
    };
    play(turn);
    const view = viewOf(state);
    return rulesetCombatLogLines(
      events.map((event, index) => ({ seq: index + 1, event })),
      rulesetCombatNames(definition, view, t),
      t,
    ).map((entry) => entry.text);
  };
  interface Turn {
    act: (id: string, label: string, target: string, ...faces: number[]) => void;
    next: (...faces: number[]) => void;
    to: (id: string) => void;
  }
  const hit = (turn: Turn) => turn.act("foe", "smash", "a", 12);
  const script = (turn: Turn) => {
    hit(turn); // a drops
    hit(turn); // hit while down
    turn.to("foe");
    turn.next(); // b's turn
    turn.next(15); // a's turn: a recovery check
    turn.act("b", "steady", "a");
    hit(turn); // hit while stable
    turn.act("foe", "mend", "a"); // healed
    hit(turn); // down again
    hit(turn); // and dies
  };
  const smash = "Foe attacks A with smash: 12 + 10 = 22 against Armor Class 10, a hit.";
  const smashDown = `${smash.slice(0, -1).replace("12 + 10", "12 (rolled 12, 10, with advantage) + 10")}. Advantage: Unconscious.`;
  const damage = "A takes 50 damage, and is on 0 of 20.";

  assert.deepEqual(played(valueFight, script), [
    smash,
    damage,
    "A goes down, dying 1 of 4.",
    "A gains Unconscious.",
    smashDown,
    damage,
    "A is hurt while down: dying 1 to 2.",
    "Round 2.",
    "B takes their turn.",
    "A takes their turn.",
    "A's recovery check: 15 against 12, success. Dying 2 to 1.",
    "B stabilizes A: no longer dying. Wounded 1.",
    smashDown,
    damage,
    "A is hurt while down: dying 0 to 2.",
    "A recovers 6 from Foe’s mend, and is on 6 of 20.",
    "A is no longer dying. Wounded 2.",
    "Unconscious ends on A, who is back up.",
    "A is back up on 6.",
    smash,
    damage,
    "A goes down, dying 3 of 4.",
    "A gains Unconscious.",
    smashDown,
    damage,
    "A dies at dying 4.",
  ]);
  // The same script where dying is rolled, as it read before dying could be a value.
  assert.deepEqual(played(fiveE, script), [
    smash,
    damage,
    "A gains Unconscious.",
    "A goes down and is fighting to hold on.",
    smashDown,
    damage,
    "A is hurt while down, which counts as 1 failed roll against death. 0 passed, 1 failed.",
    "Round 2.",
    "A takes their turn.",
    "A passes a roll against death: 10 against 10. 1 passed, 1 failed.",
    "B takes their turn.",
    "B stabilizes A.",
    smashDown,
    damage,
    "A is hurt while down, which counts as 1 failed roll against death. 0 passed, 1 failed.",
    "A recovers 6 from Foe’s mend, and is on 6 of 20.",
    "Unconscious ends on A, who is back up.",
    "A is back up on 6.",
    smash,
    damage,
    "A gains Unconscious.",
    "A goes down and is fighting to hold on.",
    smashDown,
    damage,
    "A is hurt while down, which counts as 1 failed roll against death. 0 passed, 1 failed.",
  ]);
  // An action that eases dying to nothing is told once, by the line that says who and what it did.
  const eased = played(valueFight, (turn) => {
    hit(turn);
    turn.act("b", "ease", "a");
  });
  assert.deepEqual(eased, [
    smash,
    damage,
    "A goes down, dying 1 of 4.",
    "A gains Unconscious.",
    "B stabilizes A: no longer dying. Wounded 1.",
  ]);
}

console.log("ruleset-combat-screen-client regression passed");
