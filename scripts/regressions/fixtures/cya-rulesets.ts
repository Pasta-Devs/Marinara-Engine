// Three small rulesets that fight in Choose Your Action in three ways: a roll under a number with hit points and a
// frightened party, a sum with stress and consequences, and a pool of dice against a danger that has no health at all.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseRulesetDefinition, type RulesetDefinition } from "../../../packages/shared/src/index.js";

export type Doc = Record<string, any>;

export const five = JSON.parse(
  readFileSync(new URL("../../../docs/examples/rulesets/gravewatch.json", import.meta.url), "utf8"),
) as Doc;

export const section = "main";

export const skill = (id: string, ability = id) => ({
  id,
  label: id[0]!.toUpperCase() + id.slice(1),
  section,
  ability,
});

export const make = (doc: {
  resolution: Doc;
  abilities: Record<string, number>;
  saves?: string[];
  lists?: Doc[];
  live: Doc;
  cya: Doc;
  fields?: Doc[];
  rests?: Doc[];
  derived?: Doc[];
}) => {
  const abilities = Object.entries(doc.abilities).map(([id, start]) => ({
    id,
    label: id,
    section,
    min: -10,
    max: 100,
    default: start,
  }));
  const parsed = parseRulesetDefinition({
    schemaVersion: five.schemaVersion,
    id: "small",
    version: 1,
    name: "Small",
    coverage: five.coverage,
    resolution: {
      abilityModifier: { op: "identity" },
      proficiencyTiers: [{ id: "none", label: "None", flat: 0 }],
      ...doc.resolution,
    },
    sheet: {
      version: 1,
      sections: [{ id: section, label: "Main" }],
      abilities,
      skills: Object.keys(doc.abilities).map((id) => skill(id)),
      saves: (doc.saves ?? []).map((id) => skill(`${id}_save`, id)),
      fields: doc.fields ?? [],
      lists: doc.lists ?? [],
      derived: doc.derived ?? [],
      live: { pools: [], tracks: [], text: [], conditions: [], states: [], ...doc.live },
    },
    rests: doc.rests ?? [],
    gm: { ...five.gm, sheetSummary: undefined },
    cya: doc.cya,
  });
  assert.ok(parsed.ok, JSON.stringify(parsed, null, 1).slice(0, 3000));
  return parsed.definition;
};

export const under = (): Doc => ({
  resolution: {
    kind: "roll-against",
    against: "at-most",
    dice: { count: 1, sides: 100 },
    tens: { max: 2 },
    difficultyLadder: [
      { label: "Regular", dc: 0 },
      { label: "Hard", dc: 0, divide: 2 },
    ],
    criticalSuccess: [{ from: 1, to: 1 }],
    criticalFailure: [{ from: 100, to: 100 }],
    outcomes: {
      by: "fraction",
      tiers: [
        { id: "critical", label: "Critical", on: "critical-success", success: true, critical: true },
        { id: "extreme", label: "Extreme", atLeast: 5, success: true },
        { id: "hard", label: "Hard", atLeast: 2, success: true },
        { id: "regular", label: "Regular", atLeast: 1, success: true },
        { id: "failure", label: "Failure" },
        { id: "fumble", label: "Fumble", on: "critical-failure", critical: true },
      ],
    },
    marks: [{ on: ["always"], saves: ["nerve_save"], track: "sanity", goes: "down", amount: "stakes" }],
    buys: [{ id: "luck", label: "Luck", track: "luck", bonus: 1, most: 99 }],
  },
  abilities: { brawl: 60, dodge: 40, shoot: 70, con: 50, nerve: 50, speed: 8 },
  saves: ["nerve"],
  lists: [
    {
      id: "weapons",
      label: "Weapons",
      section,
      maxItems: 10,
      columns: [
        { id: "name", label: "Name", type: "text", maxLength: 80 },
        { id: "damage", label: "Damage", type: "text", maxLength: 80 },
      ],
    },
  ],
  live: {
    pools: [{ id: "hp", label: "HP", max: { const: 12 } }],
    tracks: [
      { id: "sanity", label: "Sanity", min: 0, max: 99, default: 50 },
      { id: "luck", label: "Luck", min: 0, max: 99, default: 50 },
    ],
    conditions: [
      { id: "major", label: "Major wound" },
      { id: "dead", label: "Dead" },
    ],
  },
  cya: {
    compare: "bands",
    order: { by: { ability: "speed" }, ready: 50 },
    turn: { main: 1, bonus: 1 },
    shows: ["sanity", "luck"],
    best: ["critical", "extreme"],
    health: {
      how: "pool",
      pool: "hp",
      major: { part: 0.5, conditions: ["major"], check: { skills: ["con"] }, fails: { out: "down" } },
      zero: { out: "down" },
      zeroMajor: { out: "dying" },
      whole: { out: "dead", conditions: ["dead"] },
      dying: { skills: ["con"] },
      dead: ["dead"],
    },
    weapons: {
      list: "weapons",
      name: "name",
      damage: "damage",
      bare: { id: "fists", label: "Fists", skill: "brawl", damage: "1d3" },
      known: [
        { id: "knife", label: "Knife", skill: "brawl", damage: "1d6", impales: true },
        {
          id: "revolver",
          label: "Revolver",
          names: [".38"],
          skill: "shoot",
          damage: "1d10",
          range: 1,
          shots: 2,
          jams: 100,
          volley: 2,
          impales: true,
        },
      ],
      reload: { label: "Reload" },
      volley: "Shots",
    },
    crowded: { after: 1, dice: 1 },
    range: { near: { zones: 0, dice: 1 }, steps: ["Hard"] },
    zones: { usual: ["Doorway", "Hall", "Stairs"], foes: 2 },
    actions: [
      {
        id: "strike",
        label: "Strike",
        group: "attack",
        weapon: "melee",
        check: { weapon: true },
        answers: ["dodge", "back"],
        win: [{ harm: "weapon" }],
      },
      {
        id: "fire",
        label: "Shoot",
        group: "attack",
        weapon: "ranged",
        check: { weapon: true },
        answers: ["dive"],
        win: [{ harm: "weapon" }],
      },
      { id: "move", label: "Move", at: "zone", uses: "bonus" },
      {
        id: "aid",
        label: "First aid",
        at: "ally",
        fallen: true,
        check: { skills: ["con"] },
        win: [{ steady: true }, { heal: "1" }],
      },
      { id: "flee", label: "Run", group: "leave", at: "nobody", win: [{ chase: true }] },
    ],
    answers: [
      { id: "dodge", label: "Dodge", check: { skills: ["dodge"] }, ties: "target" },
      {
        id: "back",
        label: "Fight back",
        check: { skills: ["brawl"] },
        ties: "actor",
        armed: true,
        win: [{ harm: "weapon" }],
      },
      {
        id: "dive",
        label: "Dive",
        check: { skills: ["dodge"] },
        against: "ranged",
        first: { dice: -1 },
        always: [{ to: "actor", loses: "turn" }],
      },
    ],
    spends: [{ buy: "luck" }],
    dread: {
      save: "nerve_save",
      breaks: { at: 5, rounds: "1d4", bouts: [{ label: "Panic", text: "They run.", does: "flees" }] },
    },
    chase: {
      speed: { ability: "speed" },
      away: 4,
      run: { label: "Run on" },
      open: ["Open street"],
      hazards: [{ id: "wall", label: "A wall", check: { skills: ["con"] }, lose: [{ to: "actor", harm: "1d3" }] }],
    },
    foes: {
      grades: [
        {
          id: "thug",
          label: "Thug",
          numbers: { any: 40, speed: 7 },
          health: 10,
          moves: [{ action: "strike", label: "Club", skill: "brawl", damage: "1d6" }],
        },
      ],
      creatures: [
        {
          id: "ghoul",
          label: "Ghoul",
          numbers: { any: 40, speed: 9 },
          health: 13,
          armor: 1,
          attacks: 2,
          mind: "alien",
          dread: "0/1d6",
          threat: 1.5,
          moves: [{ action: "strike", label: "Claws", damage: "1d6" }],
        },
      ],
    },
  },
});

export const sum = (): Doc => ({
  resolution: {
    kind: "dice-sum",
    dice: { count: 4, sides: 3, faces: [-1, 0, 1] },
    advantage: false,
    naturals: { check: "none", save: "none" },
    difficultyLadder: [{ label: "Mediocre", dc: 0 }],
    outcomes: {
      by: "margin",
      tiers: [
        { id: "style", label: "With style", atLeast: 3, success: true, critical: true },
        { id: "success", label: "Success", atLeast: 1, success: true },
        { id: "tie", label: "Tie", atLeast: 0, success: true },
        { id: "failure", label: "Failure" },
      ],
    },
    buys: [{ id: "invoke", label: "Invoke", track: "fate", bonus: 2 }],
  },
  abilities: { fight: 3, athletics: 2, provoke: 1, will: 1 },
  lists: [
    {
      id: "aspects",
      label: "Aspects",
      section,
      maxItems: 5,
      columns: [{ id: "name", label: "Name", type: "text", maxLength: 80 }],
    },
    {
      id: "stunts",
      label: "Stunts",
      section,
      maxItems: 5,
      columns: [
        { id: "name", label: "Name", type: "text", maxLength: 80 },
        { id: "skill", label: "Skill", type: "text", maxLength: 80 },
        { id: "bonus", label: "Bonus", type: "number", min: 0, max: 9 },
        {
          id: "helps",
          label: "Helps with",
          type: "enum",
          values: ["any", "attack", "defend", "other"],
          default: "any",
        },
        { id: "against", label: "Against", type: "enum", values: ["anybody", "hurt"], default: "anybody" },
      ],
    },
  ],
  live: {
    tracks: [
      ...["body", "mind"].map((id) => ({
        id,
        label: id,
        min: 0,
        max: { const: 2 },
        boxes: { penalty: { by: "filled", table: [[0, 0]] } },
        kinds: [{ id: "stress", label: "S", severity: 0 }],
        fill: "indexed",
        onFull: "refuse",
      })),
      { id: "mild", label: "Mild", min: 0, max: 1, default: 0 },
      { id: "severe", label: "Severe", min: 0, max: 1, default: 0 },
      { id: "fate", label: "Fate points", min: 0, max: 20, default: 3 },
    ],
    conditions: [{ id: "taken_out", label: "Taken out" }],
    text: [{ id: "mild_note", label: "Mild", maxLength: 200 }],
  },
  cya: {
    compare: "totals",
    order: { by: { skill: "fight" } },
    shows: ["fate"],
    health: {
      how: "boxes",
      kinds: [
        { id: "physical", label: "Physical", boxes: "body" },
        { id: "mental", label: "Mental", boxes: "mind" },
      ],
      consequences: [
        { track: "mild", takes: 2, note: "mild_note" },
        { track: "severe", takes: 6 },
      ],
      zero: { out: "down", conditions: ["taken_out"] },
    },
    actions: [
      {
        id: "attack",
        label: "Attack",
        group: "attack",
        check: { skills: ["fight", "provoke"] },
        answers: ["defend"],
        kinds: { provoke: "mental" },
        win: [{ harm: "margin" }],
        tie: [{ to: "actor", opening: { label: "Boost", kind: "boost", free: 1, fleeting: true, on: "place" } }],
      },
      {
        id: "advantage",
        label: "Create an advantage",
        words: "required",
        check: { skills: ["athletics"] },
        answers: ["defend"],
        win: [
          { bands: ["success"], opening: { free: 1 } },
          { bands: ["style"], opening: { free: 2 } },
        ],
      },
      {
        id: "full",
        label: "Full defense",
        at: "self",
        win: [{ to: "actor", next: { bonus: 2, until: "turn", for: "answers" } }],
      },
    ],
    answers: [{ id: "defend", label: "Defend", check: { skills: ["athletics", "will"] }, ties: "tie" }],
    invoke: {
      label: "Invoke",
      bonus: 2,
      reroll: "Roll again",
      buy: "invoke",
      lists: [{ list: "aspects", name: "name" }],
    },
    bonuses: [{ list: "stunts", name: "name", skill: "skill", bonus: "bonus", on: "helps", against: "against" }],
    pool: 1,
    concede: { label: "Concede", marks: [{ track: "fate", by: 1 }], perConsequence: true },
    foes: {
      grades: [
        {
          id: "fair",
          label: "Fair",
          numbers: { any: 1, fight: 2 },
          health: { body: 2, mild: 1 },
          moves: [{ action: "attack", label: "Sword", skill: "fight" }],
        },
      ],
    },
  },
});

export const pool = (): Doc => ({
  resolution: {
    kind: "dice-highest",
    die: { sides: 6 },
    pool: { min: 0, max: 10 },
    keep: 1,
    zeroDice: "fail",
    dark: { label: "Dark", max: 6, outcome: "light" },
    situationalDice: { min: 0, max: 5 },
    difficultyLadder: [{ label: "Risk", dc: 4 }],
    outcomes: {
      by: "total",
      tiers: [
        { id: "clean", label: "Clean", atLeast: 6, success: true },
        { id: "cost", label: "At a cost", atLeast: 4, success: true },
        { id: "worse", label: "Worse" },
      ],
    },
    marks: [{ on: ["dark-highest"], track: "ruin" }],
  },
  abilities: { risk: 1 },
  live: {
    tracks: [{ id: "ruin", label: "Ruin", min: 0, max: 6, default: 1 }],
    conditions: [{ id: "lost", label: "Lost" }],
  },
  cya: {
    health: { how: "steps", label: "Danger" },
    shows: ["ruin"],
    actions: [
      {
        id: "face",
        label: "Face it",
        group: "attack",
        check: { skills: ["risk"] },
        extras: [
          { id: "bargain", label: "A devil's bargain", dice: 1 },
          { id: "body", label: "Risk mind or body", dark: 1 },
        ],
        win: [{ step: 1 }, { bands: ["cost"], say: "It costs them something." }],
        lose: [{ to: "actor", mark: { track: "ruin", by: 1 } }],
      },
    ],
    spends: [{ id: "more", label: "Risk more", again: { dark: 1 }, times: 3 }],
    ends: [{ track: "ruin", at: "max", out: "left", conditions: ["lost"] }],
    foes: { grades: [{ id: "beast", label: "Beast", mind: "alien", numbers: {}, health: 16 }] },
  },
});
