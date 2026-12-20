/**
 * A dying rule kept as a value (Capability API 1.875): `combat.dying.kind: "value"` names a track that counts how
 * close a downed character is to death, instead of two tracks of rolls.
 *
 *   - What parses: a fixed or derived `diesAt`, with or without the optional keys.
 *   - What the schema refuses, naming the key.
 *   - The install gate.
 *   - A fight: the drop, the recovery check, harm while down, healing, steadying, doomed and death, each a named case.
 *   - The recovery DC off the sheet, first aid against it, heals that spare wounded, and the rescue from death.
 *   - `movesInitiative`: whoever drops goes just before the turn they dropped in, and nobody loses or repeats a turn.
 *   - What stays as it was: a side with nobody standing loses, an opponent at 0 is out, and a 5e fight of one seed.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  advanceRulesetTurn,
  applyRulesetCombatChoice,
  createRulesetEncounter,
  readRulesetLive,
  recoveryBand,
  rowsFromCatalogEntry,
  rulesetCombatant,
  rulesetCombatConditions,
  rulesetCombatHealth,
  rulesetCombatOptions,
  rulesetCombatRoller,
  rulesetContestChance,
  rulesetDiesAt,
  rulesetDyingLimit,
  rulesetEncounterOutcome,
  rulesetRecoveryBase,
  rulesetRecoveryDc,
  rulesetOptionTargets,
  rulesetReleaseHeldGround,
  rulesetSheetDead,
  rulesetStartFirstTurn,
  RULESET_PASS_OPTION,
  rulesetSheetBuildSchema,
  rulesetTurnStamp,
  rulesetUndoomedLimit,
  rulesetWindowOptions,
  settleRulesetFledFight,
  type RulesetCatalogEntry,
  type RulesetCombatEvent,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetHeldGround,
  type RulesetSheetItem,
  type RulesetStatBlock,
} from "../../../../packages/shared/src/index.js";
import { runNamedCases, type RegressionCase } from "../../fixtures/named-cases.js";
import {
  fiveEText,
  getCapabilityPackageInstallIssue,
  manifest,
  of,
  parsed,
  refused,
} from "../../fixtures/ruleset-harness.js";

const valueDying = (edit: (dying: Record<string, any>) => void = () => {}) => {
  const dying: Record<string, any> = {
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
  edit(dying);
  return dying;
};

/** The 5e text with its dying rule swapped for a value one, and the three tracks and a derived limit it reads. */
const valueRules = (edit: (dying: Record<string, any>, doc: Record<string, any>) => void = () => {}) => {
  const doc = JSON.parse(fiveEText);
  doc.sheet.live.tracks.push(
    { id: "dying", label: "Dying", min: 0, max: 5 },
    { id: "wounded", label: "Wounded", min: 0, max: 3 },
    { id: "doomed", label: "Doomed", min: 0, max: 3 },
  );
  doc.sheet.derived.push({ id: "dies_at", label: "Dies at", op: "sum", of: [{ const: 4 }], section: "combat" });
  const dying = valueDying();
  doc.combat.dying = dying;
  edit(dying, doc);
  return doc;
};

const cases: RegressionCase[] = [];
const test = (name: string, run: () => void) => cases.push({ name, run });

// ── The file ──
test("what parses: a fixed or derived limit, with or without the optional keys", () => {
  assert.equal(parsed(valueRules()).combat?.dying?.kind, "value");
  parsed(valueRules((dying) => (dying.diesAt = { derived: "dies_at" })));
  parsed(
    valueRules((dying) => {
      delete dying.wounded;
      delete dying.doomed;
      delete dying.condition;
      delete dying.movesInitiative;
    }),
  );
  parsed(valueRules((dying) => (dying.diesAt = 5)));
  // A 5e rule is untouched.
  assert.equal(parsed(JSON.parse(fiveEText)).combat?.dying?.kind, "saves");
});

test("what the schema refuses, naming the key", () => {
  for (const key of ["track", "wounded", "doomed"]) {
    refused(
      valueRules((dying) => (dying[key] = "nowhere")),
      new RegExp(`combat\\.dying\\.${key}: Unknown track`),
    );
  }
  const withWound = (id: string) => (_dying: Record<string, any>, doc: Record<string, any>) => {
    doc.sheet.live.tracks.push({
      id: "harm",
      label: "Harm",
      min: 0,
      max: 1,
      levels: [{ label: "Hurt", penalty: 0 }],
      kinds: [{ id: "cut", label: "C", severity: 0 }],
    });
    _dying[id] = "harm";
  };
  for (const key of ["track", "wounded", "doomed"]) {
    refused(
      valueRules((dying, doc) => withWound(key)(dying, doc)),
      new RegExp(`combat\\.dying\\.${key}: .*wound track`),
    );
    refused(
      valueRules((dying, doc) => {
        dying[key] = "hidden";
        doc.sheet.live.tracks.push({
          id: "hidden",
          label: "Hidden",
          min: 0,
          max: 5,
          hideWhen: { field: "level", equals: 1 },
        });
      }),
      new RegExp(`combat\\.dying\\.${key}: .*hidden`),
    );
  }
  refused(
    valueRules((dying) => (dying.wounded = "dying")),
    /combat\.dying\.wounded: .*different tracks/,
  );
  refused(
    valueRules((dying) => (dying.doomed = "wounded")),
    /combat\.dying\.doomed: .*different tracks/,
  );
  // Nor is any of them the track health itself is kept on.
  for (const key of ["track", "wounded", "doomed"])
    refused(
      valueRules((dying, doc) => {
        doc.sheet.live.tracks.push({ id: "harm", label: "Harm", min: 0, max: 5, default: 0 });
        doc.combat.health = { track: "harm" };
        dying[key] = "harm";
      }),
      new RegExp(`combat\\.dying\\.${key}: .*health is kept on`),
    );
  // A level may read one, and what a condition ends in may move one.
  parsed(
    valueRules((_dying, doc) => {
      doc.combat.levels.push({ track: "wounded", at: 1, effects: ["own-checks-disadvantage"] });
      doc.combat.conditions.find((one: any) => one.condition === "unconscious").onEnd = {
        tracks: [{ track: "wounded", by: 1 }],
      };
    }),
  );
  refused(
    valueRules((dying) => (dying.diesAt = 6)),
    /combat\.dying\.diesAt: .*5/,
  );
  refused(
    valueRules((dying) => (dying.recovery.dice.count = 2)),
    /combat\.dying\.recovery\.dice\.count/,
  );
  refused(
    valueRules((dying) => (dying.condition = "nope")),
    /combat\.dying\.condition: Unknown condition "nope"/,
  );
  refused(
    valueRules((dying) => (dying.diesAt = { derived: "nope" })),
    /combat\.dying\.diesAt/,
  );
  refused(
    valueRules((dying) => (dying.down.normal = 0)),
    /combat\.dying\.down\.normal/,
  );
  refused(
    valueRules((dying) => (dying.successes = "dying")),
    /combat\.dying/,
  );
  // A constant written as a reference is held to what a number is.
  for (const limit of [0, 2.5, 6, 21])
    refused(
      valueRules((dying) => (dying.diesAt = { const: limit })),
      /combat\.dying\.diesAt/,
    );
  parsed(valueRules((dying) => (dying.diesAt = { const: 5 })));
  // So is the most its track goes to.
  const topped = (max: number) =>
    valueRules((_dying, doc) => {
      doc.sheet.live.tracks.find((one: any) => one.id === "dying").max = { const: max };
    });
  refused(topped(0), /combat\.dying\.diesAt: "dying" tops out at 0, short of 4/);
  refused(topped(3), /combat\.dying\.diesAt: "dying" tops out at 3, short of 4/);
  parsed(topped(4));
  // None of the three counts from anywhere but 0.
  for (const key of ["track", "wounded", "doomed"]) {
    const id = valueDying()[key];
    for (const off of [{ min: 1 }, { min: -1 }, { default: 1 }, { startFrom: { const: 1 } }])
      refused(
        valueRules((_dying, doc) =>
          Object.assign(
            doc.sheet.live.tracks.find((one: any) => one.id === id),
            off,
          ),
        ),
        new RegExp(`combat\\.dying\\.${key}: .*starts? at 0`),
      );
  }
  parsed(valueRules((_dying, doc) => (doc.sheet.live.tracks.find((one: any) => one.id === "dying").default = 0)));
});

/** The text with a first-aid contest on the dying, and four results where a critical failure may be said. */
const contestRules = (
  contest: Record<string, unknown>,
  edit: (dying: Record<string, any>, doc: Record<string, any>) => void = () => {},
) =>
  valueRules((dying, doc) => {
    doc.combat.contests = [
      ...(doc.combat.contests ?? []),
      {
        id: "first_aid",
        label: "First aid",
        budget: "action",
        attacker: { checks: ["might"] },
        targets: "ally",
        targetDying: true,
        onWin: { stabilizes: true },
        ...contest,
      },
    ];
    edit(dying, doc);
  });
const fourResults = (_dying: Record<string, any>, doc: Record<string, any>) => {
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
};
/** An entry with these mechanics in a spell book of its own, and a use of a pack item with them. */
const withEntry = (
  mechanics: Record<string, unknown>,
  edit = (_dying: Record<string, any>, _doc: Record<string, any>) => {},
) =>
  valueRules((dying, doc) => {
    doc.catalogs.push({
      id: "cures",
      label: "Cures",
      feeds: ["spells"],
      entries: [
        {
          id: "x",
          label: "x",
          rows: [{ list: "spells", values: { name: "x", level: 1, prepared: true } }],
          mechanics: { kind: "heal", targets: "ally", range: 60, ...mechanics },
        },
      ],
    });
    edit(dying, doc);
  });
const withItemUse = (use: Record<string, unknown>) =>
  valueRules((_dying, doc) => {
    doc.items = { categories: [{ id: "gear", label: "Gear" }] };
    doc.catalogs.push({
      id: "kit",
      label: "Kit",
      holds: "items",
      entries: [
        { id: "salve", label: "Salve", item: { category: "gear", use: { kind: "heal", budget: "action", ...use } } },
      ],
    });
  });
const withFields = (count: number) =>
  valueRules((_dying, doc) => {
    while (doc.sheet.fields.length < count)
      doc.sheet.fields.push({
        id: `potential_${doc.sheet.fields.length}`,
        label: "Potential",
        type: "number",
        min: 0,
        max: 101,
        default: 0,
      });
  });

test("what parses of the recovery DC, the rescue, the contest's recovery and the spared wounds", () => {
  parsed(valueRules((dying) => (dying.recovery.dc = { derived: "dies_at" })));
  parsed(valueRules((dying) => (dying.recovery.dc = { const: 9 })));
  parsed(valueRules((dying) => (dying.rescue = { pool: "hit_dice" })));
  parsed(contestRules({ recoveryDc: 5 }));
  parsed(contestRules({ recoveryDc: 0 }));
  parsed(contestRules({ recoveryDc: 5, onCriticalLoss: { raisesDying: 1 } }, fourResults));
  parsed(
    contestRules(
      { recoveryDc: 5, onCriticalLoss: { appliesToActor: [{ condition: "unconscious" }], raisesDying: 2 } },
      fourResults,
    ),
  );
  parsed(withEntry({ sparesWounded: true }));
  parsed(withItemUse({ sparesWounded: true }));
  parsed(withFields(320));
});

test("what the schema refuses of them, naming the key", () => {
  refused(
    valueRules((dying) => (dying.recovery.dc = { derived: "nope" })),
    /combat\.dying\.recovery\.dc\b.*nope/,
  );
  for (const dc of [0, 101, 9.5]) {
    refused(
      valueRules((dying) => (dying.recovery.dc = { const: dc })),
      /combat\.dying\.recovery\.dc\b/,
    );
  }
  refused(
    valueRules((dying) => (dying.rescue = { pool: "nowhere" })),
    /combat\.dying\.rescue\.pool: .*nowhere/,
  );
  refused(
    valueRules((dying) => (dying.rescue = { pool: "hp" })),
    /combat\.dying\.rescue\.pool: .*health/,
  );
  const notValue = (edit: (doc: Record<string, any>) => void) => {
    const doc = JSON.parse(fiveEText);
    edit(doc);
    return doc;
  };
  refused(
    notValue((doc) =>
      doc.combat.contests.push({ ...doc.combat.contests[0], id: "aid", targetDying: true, recoveryDc: 5 }),
    ),
    /recoveryDc/,
  );
  refused(contestRules({ recoveryDc: 5, targetDying: undefined }), /recoveryDc: .*targetDying/);
  refused(contestRules({ recoveryDc: 5, difficulty: 10 }), /one of them/);
  refused(contestRules({ recoveryDc: 5, defender: { checks: ["might"] } }), /one of them/);
  refused(contestRules({ recoveryDc: 5, defenderDc: { save: "con_save" } }), /one of them/);
  refused(contestRules({ recoveryDc: 5, pulls: true, targetHolds: "grappled" }), /recoveryDc|pulls/);
  refused(contestRules({ recoveryDc: 5, from: { holding: "grappled" } }), /recoveryDc/);
  refused(contestRules({ recoveryDc: 101 }), /recoveryDc/);
  // A pool fight adds up no total to meet it with.
  const poolFight = JSON.parse(
    readFileSync(new URL("../../../../docs/examples/rulesets/gravewatch.json", import.meta.url), "utf8"),
  );
  poolFight.combat.contests = [
    {
      id: "aid",
      label: "Aid",
      budget: "act",
      attacker: { checks: ["x"] },
      recoveryDc: 5,
      targetDying: true,
      onWin: { stabilizes: true },
    },
  ];
  refused(poolFight, /recoveryDc: A pool fight counts successes/);
  refused(
    contestRules({ onCriticalLoss: { raisesDying: 1 }, difficulty: 10, targetDying: undefined }, fourResults),
    /raisesDying: .*targetDying/,
  );
  refused(
    contestRules({ recoveryDc: 5, onCriticalLoss: { raisesDying: 1 } }, (dying, doc) => {
      fourResults(dying, doc);
      doc.combat.dying = JSON.parse(fiveEText).combat.dying;
    }),
    /raisesDying/,
  );
  refused(contestRules({ recoveryDc: 5, onCriticalLoss: { raisesDying: 11 } }, fourResults), /raisesDying/);
  refused(contestRules({ recoveryDc: 5, onCriticalLoss: {} }, fourResults), /onCriticalLoss/);
  refused(withEntry({ kind: "buff", sparesWounded: true }), /sparesWounded/);
  refused(
    withEntry({ sparesWounded: true }, (dying) => delete dying.wounded),
    /sparesWounded: .*wounded/,
  );
  refused(
    withEntry({ sparesWounded: true }, (_dying, doc) => (doc.combat.dying = JSON.parse(fiveEText).combat.dying)),
    /sparesWounded: .*wounded/,
  );
  refused(withItemUse({ kind: "buff", sparesWounded: true }), /sparesWounded/);
  refused(withFields(321), /fields/);
});

test("the install gate", () => {
  const gate =
    'A ruleset whose dying is a value (combat.dying.kind "value") requires schemaVersion 2 and capabilityApi 1.875 or newer';
  const issue = (minor: number, doc: unknown) => getCapabilityPackageInstallIssue(manifest(minor) as never, doc);
  const doc = valueRules();
  parsed(doc);
  assert.equal(issue(874, doc), gate);
  assert.equal(issue(875, doc), null);
  const fiveE = JSON.parse(fiveEText);
  assert.notEqual(issue(874, fiveE), gate, "a 5e dying rule is untouched");
});

test("the install gate for the recovery DC, the rescue, the contest's recovery, spared wounds and more fields", () => {
  const issue = (minor: number, doc: unknown, catalogs?: ReadonlyMap<string, unknown>) =>
    getCapabilityPackageInstallIssue(manifest(minor) as never, doc, catalogs);
  const keys: Record<string, Record<string, any>> = {
    "a recovery DC read off the sheet": valueRules((dying) => (dying.recovery.dc = { derived: "dies_at" })),
    "a recovery DC written as a constant": valueRules((dying) => (dying.recovery.dc = { const: 10 })),
    "a rescue": valueRules((dying) => (dying.rescue = { pool: "hit_dice" })),
    "a contest's recoveryDc": contestRules({ recoveryDc: 5 }),
    "a contest's raisesDying": contestRules({ recoveryDc: 5, onCriticalLoss: { raisesDying: 1 } }, fourResults),
    "sparesWounded on an entry": withEntry({ sparesWounded: true }),
    "sparesWounded on an item use": withItemUse({ sparesWounded: true }),
    "more than 240 fields": withFields(241),
  };
  for (const [name, doc] of Object.entries(keys)) {
    parsed(doc);
    assert.match(issue(875, doc) ?? "", /1\.876/, name);
    assert.equal(issue(876, doc), null, name);
  }
  // A catalog kept in its own file carries them as often as an inline one.
  const entry = withEntry({ sparesWounded: true }).catalogs.find((one: any) => one.id === "cures");
  const bare = valueRules();
  assert.match(issue(875, bare, new Map([["cures.json", entry]])) ?? "", /1\.876/);
  assert.equal(issue(876, bare, new Map([["cures.json", entry]])), null);
  // So does anything else kept there, and a note about one is not one.
  const filed = (contest: Record<string, unknown>) =>
    new Map([["kit.json", { id: "kit", entries: [{ id: "x", contests: [contest] }] }]]);
  for (const contest of [{ recoveryDc: 5 }, { onCriticalLoss: { raisesDying: 1 } }]) {
    assert.match(issue(875, bare, filed(contest)) ?? "", /1\.876/, JSON.stringify(contest));
    assert.equal(issue(876, bare, filed(contest)), null, JSON.stringify(contest));
    assert.equal(issue(875, bare, filed({ $comment: contest })), null, "a note");
  }
  const annotated = { ...bare, $schema: { recoveryDc: 5 } };
  parsed(annotated);
  assert.equal(issue(875, annotated), null, "a root schema annotation does not add a contest");
  assert.equal(issue(875, valueRules()), null, "a value rule with none of them is still 1.875");
  assert.equal(issue(875, withFields(240)), null);
});

// ── The fights ──

/** 2e's Unconscious, which ends as its holder is harmed, and the conditions these fights put on. */
const fightRules = (edit: (dying: Record<string, any>, doc: Record<string, any>) => void = () => {}) =>
  valueRules((dying, doc) => {
    const at = doc.combat.conditions.findIndex((one: any) => one.condition === "unconscious");
    doc.combat.conditions[at] = {
      condition: "unconscious",
      effects: ["cannot-act", "cannot-react", "speed-zero"],
      endsWhen: ["damaged"],
    };
    doc.sheet.live.conditions.push(
      { id: "beacon", label: "Beacon of Hope" },
      { id: "blessed", label: "Blessed" },
      { id: "dazzled", label: "Dazzled" },
      { id: "venomproof", label: "Venomproof" },
      { id: "empowered", label: "Empowered" },
      { id: "strained", label: "Strained" },
    );
    doc.combat.conditions.push(
      { condition: "beacon", effects: [], deathSaves: "advantage" },
      { condition: "blessed", effects: [], modifiers: [{ to: "saves", flat: 10 }] },
      { condition: "dazzled", effects: [], endsWhen: ["damaged"] },
      { condition: "venomproof", effects: [], immune: ["poison"] },
      { condition: "empowered", effects: [], modifiers: [{ to: "damage", flat: 1 }] },
      { condition: "strained", effects: [], onEnd: { harm: { flat: 3 } } },
    );
    doc.combat.elevation = {
      levelHeight: 5,
      falling: { per: 10, dice: { count: 1, sides: 6 }, max: 20, type: "bludgeoning", prone: "prone" },
    };
    edit(dying, doc);
  });
const rules = parsed(fightRules());
const unmoving = parsed(fightRules((dying) => delete dying.movesInitiative));
/** Saves that read four degrees, 10 either way a critical one. */
const degrees = parsed(
  fightRules((_dying, doc) => {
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
  }),
);
/** The limit off the sheet: 5 here, as Diehard makes it. */
const diehard = parsed(
  fightRules((dying, doc) => {
    doc.sheet.derived.find((one: any) => one.id === "dies_at").of = [{ field: "level" }];
    dying.diesAt = { derived: "dies_at" };
  }),
);

/** The same limit of 5 over a track that stops at 4. */
const short = parsed(
  fightRules((dying, doc) => {
    doc.sheet.derived.find((one: any) => one.id === "dies_at").of = [{ field: "level" }];
    doc.sheet.live.tracks.find((one: any) => one.id === "dying").max = 4;
    dying.diesAt = { derived: "dies_at" };
  }),
);

const spell = (id: string, mechanics: Record<string, unknown>) =>
  ({
    id,
    label: id,
    rows: [{ list: "spells", values: { name: id, level: 1, prepared: true } }],
    mechanics: { kind: "utility", targets: "ally", range: 60, ...mechanics },
  }) as unknown as RulesetCatalogEntry;
const spells = [
  spell("steady", { stabilizes: true }),
  spell("raise", { revives: { withinRounds: 10, health: { flat: 5 } } }),
  spell("doom", { tracks: [{ track: "doomed", by: 1 }] }),
  spell("blast", { kind: "attack", targets: "any", autoHit: true, damageType: "fire", amount: { flat: 50 } }),
  spell("soothe", { kind: "heal", amount: { flat: 6 } }),
  spell("rebuke", { kind: "heal", amount: { flat: 6 }, sparesWounded: true }),
  spell("rebukeAll", { kind: "heal", healsAll: true, sparesWounded: true }),
  spell("rebukeShared", { kind: "heal", amount: { flat: 6 }, sharesHeal: "full", sparesWounded: true }),
  spell("tire", { tracks: [{ track: "exhaustion", by: 1 }] }),
  spell("worsen", { tracks: [{ track: "dying", by: 3 }] }),
  spell("ease", { tracks: [{ track: "dying", by: -1 }] }),
  // A stench the wind clears once it has blown on it a whole round.
  spell("reek", {
    area: { shape: "burst", size: 5 },
    zone: { rounds: 10, triggers: [], obscures: { dispersed: { after: 1 } } },
  }),
  spell("gale", { area: { shape: "burst", size: 10 }, zone: { rounds: 10, triggers: [], disperses: true } }),
  // A zone its caster stands in, harming whoever starts a turn there.
  spell("mire", {
    kind: "attack",
    targets: "any",
    autoHit: true,
    damageType: "poison",
    area: { shape: "burst", size: 5 },
    amount: { flat: 50 },
    zone: { rounds: 10, triggers: ["turn-start"], atCast: false },
  }),
];
const action = (id: string, more: Record<string, unknown>) => ({ id, name: id, budget: "action", reach: 60, ...more });
const foeBlock = (health = 500) =>
  ({
    health,
    defense: 12,
    initiativeModifier: 0,
    speed: 30,
    actions: [
      action("smash", { toHit: 10, damage: { count: 1, sides: 6, flat: 47 } }),
      action("mend", { targets: "any", heal: { count: 0, sides: 0, flat: 6 } }),
      action("sleep", { autoHit: true, applies: [{ condition: "unconscious", duration: { rounds: 2 } }] }),
      action("burst", {
        autoHit: true,
        damage: { count: 0, sides: 0, flat: 50 },
        save: { save: "con_save", difficulty: 15, onSuccess: "basic" },
      }),
      action("slay", {
        autoHit: true,
        save: { save: "con_save", difficulty: 30, onSuccess: "negates" },
        slaysOnFailedSave: true,
      }),
    ],
  }) as unknown as RulesetStatBlock;

const watcher = (): RulesetStatBlock => {
  const block = foeBlock();
  const gaze = action("gaze", {
    budget: "reaction",
    autoHit: true,
    damage: { count: 0, sides: 0, flat: 1 },
    reaction: { on: "turn-start", at: "source" },
  });
  return { ...block, initiativeModifier: -5, actions: [...block.actions, gaze as never] };
};

/** Every d20 in the order given, then 10s; any other die a 3. */
const dice = (...faces: number[]) => {
  const left = [...faces];
  return (sides: number) => (sides === 20 ? (left.shift() ?? 10) : 3);
};
type Live = { hp?: number; points?: number; stable?: true; conditions?: string[] } & Partial<
  Record<"dying" | "wounded" | "doomed" | "exhaustion", number>
>;
const fight = (
  lives: Partial<Record<"a" | "b" | "c", Live>> = {},
  definition: RulesetDefinition = rules,
  more: {
    alone?: boolean;
    spells?: RulesetCatalogEntry[];
    heldGround?: RulesetHeldGround;
    foe?: number;
    /** What b has on them. */
    items?: RulesetSheetItem[];
    /** The foe answers somebody's turn starting, and goes last. */
    watches?: true;
    board?: Partial<NonNullable<Parameters<typeof createRulesetEncounter>[0]["board"]>>;
  } = {},
): RulesetEncounterState => {
  const member = (id: "a" | "b" | "c") => {
    const { hp = 20, points, stable, conditions, ...tracks } = lives[id] ?? {};
    const known = more.spells ?? spells;
    return {
      id,
      name: id.toUpperCase(),
      side: "party" as const,
      build: rulesetSheetBuildSchema.parse({
        abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        fields: { level: 5, ac: 10, speed: 30, hp_max: 20, spellcasting_ability: "wis", slots_max_1: 4 },
        lists: { spells: known.flatMap((entry) => rowsFromCatalogEntry("spells", entry).map((row) => row.row)) },
      }),
      live: {
        pools: { hp: { value: hp }, ...(points === undefined ? {} : { hero_points: { value: points } }) },
        tracks,
        ...(conditions ? { conditions } : {}),
        ...(stable ? { stable } : {}),
      },
      catalogs: { spells: known },
      ...(id === "b" && more.items ? { items: more.items } : {}),
    };
  };
  const state = createRulesetEncounter({
    definition,
    seed: 1,
    roller: () => 10,
    bestiary: { spells },
    combatants: [
      ...(more.alone ? [member("a")] : [member("a"), member("b"), member("c")]),
      { id: "foe", name: "Foe", side: "enemy", block: more.watches ? watcher() : foeBlock(more.foe) },
    ],
    board: {
      grid: { width: 30, height: 9, tiles: Array.from({ length: 9 }, () => Array(30).fill("plains")) },
      placements: {
        a: { x: 2, y: 4 },
        ...(more.alone ? {} : { b: { x: 8, y: 4 }, c: { x: 14, y: 4 } }),
        foe: { x: 11, y: 8 },
      },
      ...more.board,
    },
    ...(more.heldGround ? { heldGround: more.heldGround } : {}),
  });
  if (more.watches) return state;
  state.order = more.alone ? ["a", "foe"] : ["a", "b", "c", "foe"];
  state.turn = state.order.length - 1;
  return state;
};
const who = (state: RulesetEncounterState, id: string) => rulesetCombatant(state, id)!;
const tracksOf = (state: RulesetEncounterState, id: string) => {
  const { build, live } = who(state, id).sheet!;
  const { tracks } = readRulesetLive(rules, build, live);
  return ["dying", "wounded", "doomed"].map((track) => tracks.find((one) => one.id === track)!.value);
};
const hp = (state: RulesetEncounterState, id: string) =>
  rulesetCombatHealth(rules, rules.combat!, who(state, id)).value;
/** A condition of a ruleset of the case's own is read with that ruleset. */
const holds = (state: RulesetEncounterState, id: string, condition = "unconscious", definition = rules) =>
  rulesetCombatConditions(definition, who(state, id)).includes(condition);
/** One action by whoever's turn it is, its budget fresh. */
const act = (
  state: RulesetEncounterState,
  label: string,
  target: string | { x: number; y: number },
  faces: number[] = [],
  definition = rules,
) => {
  const actor = who(state, state.order[state.turn]!);
  actor.budgets.action = 1;
  const option = rulesetCombatOptions(definition, state, actor.id).find((one) => one.label === label);
  assert.ok(option, `${actor.id} has no ${label}`);
  const step = applyRulesetCombatChoice(
    definition,
    state,
    {
      actorId: actor.id,
      optionId: option.id,
      ...(typeof target === "string" ? { targetIds: [target] } : { targetIds: [], at: target }),
    },
    dice(...faces),
  );
  assert.deepEqual(of(step.events, "refused"), [], JSON.stringify(step.events));
  return step;
};
/** One turn ended and the next begun. */
const next = (state: RulesetEncounterState, faces: number[] = [], definition = rules) =>
  advanceRulesetTurn(definition, state, dice(...faces));
const hit = (state: RulesetEncounterState, definition = rules) => act(state, "smash", "a", [12], definition);
const crit = (state: RulesetEncounterState, definition = rules) => act(state, "smash", "a", [20], definition);
const as = (state: RulesetEncounterState, id: string) => {
  state.turn = state.order.indexOf(id);
  return state;
};
const dyingOf = (events: RulesetCombatEvent[]) => of(events, "dyingValue");
/** A member at 0 as their sheet walks in. */
const down = (live: Live): Live => ({ hp: 0, conditions: ["unconscious"], ...live });
const check = (live: Live, face: number, definition = rules) =>
  next(fight({ a: down(live) }, definition), [face], definition);

test("the arithmetic: the limit, and each band of a recovery check", () => {
  for (const [diesAt, doomed, limit] of [
    [4, 0, 4],
    [4, 1, 3],
    [4, 4, 0],
    [3, 5, 0],
  ] as const)
    assert.equal(rulesetDyingLimit(diesAt, doomed), limit);
  const band = (kept: number, difficulty: number) => recoveryBand(kept, difficulty, 20);
  assert.equal(band(19, 9), "critical-success", "10 above");
  assert.equal(band(19, 10), "success", "9 above");
  assert.equal(band(11, 11), "success");
  assert.equal(band(10, 11), "failure");
  assert.equal(band(3, 12), "failure", "9 below");
  assert.equal(band(2, 12), "critical-failure", "10 below");
  // The highest face a band up and the lowest a band down, never past the ends.
  assert.equal(band(20, 12), "critical-success");
  assert.equal(band(20, 25), "success");
  assert.equal(band(20, 30), "failure");
  assert.equal(band(20, 5), "critical-success");
  assert.equal(band(1, 5), "critical-failure");
  assert.equal(band(1, 1), "failure");
  assert.equal(band(1, 12), "critical-failure");
});

test("an ordinary hit to 0: dying 1", () => {
  const step = hit(fight());
  assert.deepEqual(dyingOf(step.events), [
    { type: "dyingValue", actorId: "a", cause: "down", from: 0, to: 1, diesAt: 4, result: "dying" },
  ]);
  assert.deepEqual(tracksOf(step.state, "a"), [1, 0, 0]);
  const hero = who(step.state, "a");
  assert.ok(hero.down && hero.dying && !hero.stable && !hero.defeated);
  assert.ok(holds(step.state, "a"));
});

test("a critical hit to 0: dying 2", () => {
  const step = crit(fight());
  assert.deepEqual(tracksOf(step.state, "a"), [2, 0, 0]);
  assert.equal(dyingOf(step.events)[0]!.to, 2);
});

test("an ordinary hit to 0, wounded 1: dying 2, wounded kept", () => {
  assert.deepEqual(tracksOf(hit(fight({ a: { wounded: 1 } })).state, "a"), [2, 1, 0]);
});

test("a critically failed save against damage, to 0: dying 2; a failed one, dying 1", () => {
  const critical = act(fight({}, degrees), "burst", "a", [2], degrees);
  assert.equal(of(critical.events, "save")[0]!.band, "Critical failure");
  assert.deepEqual(tracksOf(critical.state, "a"), [2, 0, 0]);
  const failed = act(fight({}, degrees), "burst", "a", [8], degrees);
  assert.equal(of(failed.events, "save")[0]!.band, "Failure");
  assert.deepEqual(tracksOf(failed.state, "a"), [1, 0, 0]);
  // And while dying, it counts as a critical too.
  const worse = act(fight({ a: down({ dying: 1 }) }, degrees), "burst", "a", [2], degrees);
  assert.deepEqual(tracksOf(worse.state, "a"), [3, 0, 0]);
});

test("a clause's own critically failed save counts too", () => {
  const state = fight({}, degrees);
  who(state, "foe").actions.find((one) => one.id === "smash")!.damage = {
    count: 0,
    sides: 0,
    flat: 1,
    plus: [{ count: 0, sides: 0, flat: 50, save: { save: "con_save", difficulty: 15, onSuccess: "basic" } }],
  };
  // It hits by less than 10; then the save, 13 under and 7 under.
  assert.deepEqual(tracksOf(act(structuredClone(state), "smash", "a", [5, 2], degrees).state, "a"), [2, 0, 0]);
  assert.deepEqual(tracksOf(act(structuredClone(state), "smash", "a", [5, 8], degrees).state, "a"), [1, 0, 0]);
});

test("a critically failed save counts only where its own damage lands", () => {
  const venomproof = { a: { conditions: ["venomproof"] } };
  const start = (damage: Record<string, unknown>, more: Record<string, unknown> = {}, lives = venomproof) => {
    const state = fight(lives, degrees);
    Object.assign(
      who(state, "foe").actions.find((one) => one.id === "smash")!,
      { damage, ...more },
    );
    return state;
  };
  const save = { save: "con_save", difficulty: 15, onSuccess: "basic" };
  const blow = { count: 0, sides: 0, flat: 50, type: "slashing" };
  const venom = { count: 0, sides: 0, flat: 50, type: "poison", save };
  const left = (state: RulesetEncounterState, faces: number[]) =>
    tracksOf(act(state, "smash", "a", faces, degrees).state, "a")[0];
  // It hits by less than 10, drops them, and the poison's save is 13 under.
  assert.equal(left(start({ ...blow, plus: [venom] }), [5, 2]), 1, "immune to it");
  assert.equal(left(start({ ...blow, plus: [venom] }, {}, {} as never), [5, 2]), 2, "not immune");
  assert.equal(left(start({ ...blow, plus: [{ ...venom, type: "slashing" }] }), [5, 2]), 2, "another kind");
  // The action's own save stands for what has none of its own.
  const poisoned = { ...venom, save: undefined };
  const burst = { toHit: undefined, autoHit: true, save };
  assert.equal(left(start({ ...poisoned, plus: [{ ...blow, save: { ...save, difficulty: 1 } }] }, burst), [2, 10]), 1);
  assert.equal(left(start({ ...poisoned, plus: [blow] }, burst), [2]), 2, "the same save's other damage");
  // A change to what it deals counts each part of it the same.
  const changed = start({ ...blow, plus: [venom] });
  who(changed, "foe").tracked.push({ condition: "empowered", rounds: null } as never);
  assert.equal(left(changed, [5, 2]), 1, "changed on the way");
  const lands = start({ ...blow, plus: [venom] }, {}, {} as never);
  who(lands, "foe").tracked.push({ condition: "empowered", rounds: null } as never);
  assert.equal(left(lands, [5, 2]), 2, "changed, and it lands");
});

test("dropped out of the air: the fall is harm to somebody dying already", () => {
  const aloft = (live: Live = {}) => {
    const state = fight({ a: live });
    Object.assign(who(state, "a"), { altitude: 2, speeds: { fly: 30 } });
    return state;
  };
  const step = crit(aloft());
  assert.equal(of(step.events, "fell").length, 1);
  assert.deepEqual(
    dyingOf(step.events).map((one) => [one.cause, one.from, one.to]),
    [
      ["down", 0, 2],
      ["harmed", 2, 3],
    ],
  );
  assert.deepEqual(tracksOf(step.state, "a"), [3, 0, 0]);
  assert.ok(holds(step.state, "a"));
  // Killed by the drop itself, they are dead before they land.
  const gone = crit(aloft({ wounded: 2 }));
  assert.deepEqual(
    dyingOf(gone.events).map((one) => [one.cause, one.to, one.result]),
    [["down", 4, "dead"]],
  );
  assert.ok(who(gone.state, "a").defeated && !who(gone.state, "a").dying);
  assert.ok(!holds(gone.state, "a"), "and past lying unconscious");
});

test("what their concentration ending does to them as they go down is harm to the dying", () => {
  const state = fight();
  const hero = who(state, "a");
  hero.concentrating = { actionId: "held", label: "Held" };
  hero.tracked.push({ condition: "strained", rounds: null, concentration: true, source: "a" } as never);
  const step = hit(state);
  assert.deepEqual(
    dyingOf(step.events).map((one) => [one.cause, one.to]),
    [
      ["down", 1],
      ["harmed", 2],
    ],
  );
  assert.equal(who(step.state, "a").concentrating, null);
  // Killed as they went down, their concentration ends all the same.
  const last = fight({ a: { wounded: 3 } });
  who(last, "a").concentrating = { actionId: "held", label: "Held" };
  const dead = hit(last);
  assert.ok(who(dead.state, "a").defeated);
  assert.equal(of(dead.events, "concentration").length, 1);
});

test("dying 1, a 15 against 11: dying 0, wounded 1, stable and unconscious at 0", () => {
  const step = check({ dying: 1 }, 15);
  assert.deepEqual(dyingOf(step.events), [
    {
      type: "dyingValue",
      actorId: "a",
      cause: "recovery",
      from: 1,
      to: 0,
      diesAt: 4,
      roll: { kept: 15, difficulty: 11, band: "success" },
      wounded: { from: 0, to: 1 },
      result: "stable",
    },
  ]);
  assert.deepEqual(tracksOf(step.state, "a"), [0, 1, 0]);
  assert.equal(who(step.state, "a").stable, true);
  assert.equal(hp(step.state, "a"), 0);
  assert.ok(holds(step.state, "a"));
  // And nothing more is rolled for them: their next turns are passed over.
  let state = step.state;
  for (let turn = 0; turn < 4; turn++) {
    const more = next(state);
    assert.deepEqual(dyingOf(more.events), []);
    state = more.state;
    assert.notEqual(state.order[state.turn], "a");
  }
});

test("dying 2, a natural 20 against 12: dying 0, wounded 1", () => {
  const step = check({ dying: 2 }, 20);
  assert.equal(dyingOf(step.events)[0]!.roll!.band, "critical-success");
  assert.deepEqual(tracksOf(step.state, "a"), [0, 1, 0]);
});

test("dying 3, a success: dying 2, still rolling", () => {
  const step = check({ dying: 3 }, 14);
  assert.deepEqual(tracksOf(step.state, "a"), [2, 0, 0]);
  assert.equal(dyingOf(step.events)[0]!.result, "dying");
  assert.ok(!who(step.state, "a").stable);
});

test("dying 1, an 8 against 11: dying 2", () => {
  assert.deepEqual(tracksOf(check({ dying: 1 }, 8).state, "a"), [2, 0, 0]);
});

test("dying 2, a natural 1 against 12: dead", () => {
  const step = check({ dying: 2 }, 1);
  const [event] = dyingOf(step.events);
  assert.deepEqual([event!.from, event!.to, event!.diesAt, event!.result], [2, 4, 4, "dead"]);
  assert.equal(event!.roll!.band, "critical-failure");
  assert.deepEqual(tracksOf(step.state, "a"), [4, 0, 0]);
  const hero = who(step.state, "a");
  assert.ok(hero.defeated && !hero.dying && !hero.stable);
});

test("dying 1, an ordinary hit: dying 2, unconscious still, wounded not added again", () => {
  const step = hit(fight({ a: down({ dying: 1, wounded: 1, conditions: ["unconscious", "dazzled"] }) }));
  assert.deepEqual(tracksOf(step.state, "a"), [2, 1, 0]);
  assert.equal(dyingOf(step.events)[0]!.cause, "harmed");
  assert.ok(holds(step.state, "a"), "harm does not wake them");
  assert.ok(!holds(step.state, "a", "dazzled"), "any other condition harm ends is ended");
  // On their feet, harm wakes a sleeper as it always does.
  const asleep = fight({ a: { hp: 20, conditions: ["unconscious"] } });
  who(asleep, "foe").actions.find((one) => one.id === "smash")!.damage!.flat = 0;
  assert.ok(!holds(hit(asleep).state, "a"), "a sleeper wakes");
});

test("dying 1, a critical hit: dying 3", () => {
  assert.deepEqual(tracksOf(crit(fight({ a: down({ dying: 1 }) })).state, "a"), [3, 0, 0]);
});

test("a hit that brings dying to the limit kills", () => {
  const step = crit(fight({ a: down({ dying: 2 }) }));
  assert.equal(dyingOf(step.events)[0]!.result, "dead");
  assert.ok(who(step.state, "a").defeated);
});

test("dying 2 with doomed 1, a failed check: dead, doomed cleared, the sheet at the undoomed limit", () => {
  const step = check({ dying: 2, doomed: 1 }, 8);
  const [event] = dyingOf(step.events);
  assert.deepEqual([event!.from, event!.to, event!.diesAt, event!.result], [2, 3, 3, "dead"]);
  assert.deepEqual(tracksOf(step.state, "a"), [4, 0, 0]);
  assert.ok(who(step.state, "a").defeated);
});

test("dying 2, healed 6: awake at 6, wounded 1, acting on their next turn", () => {
  const step = act(fight({ a: down({ dying: 2 }) }), "mend", "a");
  assert.deepEqual(dyingOf(step.events), [
    {
      type: "dyingValue",
      actorId: "a",
      cause: "healed",
      from: 2,
      to: 0,
      diesAt: 4,
      wounded: { from: 0, to: 1 },
      result: "recovered",
    },
  ]);
  assert.deepEqual(tracksOf(step.state, "a"), [0, 1, 0]);
  assert.equal(hp(step.state, "a"), 6);
  assert.ok(!holds(step.state, "a") && !who(step.state, "a").down);
  const turn = next(step.state);
  assert.equal(turn.state.order[turn.state.turn], "a");
  assert.deepEqual(dyingOf(turn.events), []);
  assert.ok(rulesetCombatOptions(rules, turn.state, "a").some((one) => one.label === "steady"));
});

test("healed while stable: wounded is not added a second time", () => {
  const step = act(fight({ a: down({ wounded: 1, stable: true }) }), "mend", "a");
  assert.deepEqual(dyingOf(step.events), []);
  assert.deepEqual(tracksOf(step.state, "a"), [0, 1, 0]);
  assert.equal(of(step.events, "revived").length, 1);
});

test("stable at 0, wounded 1, hit: dying 2", () => {
  const step = hit(fight({ a: down({ wounded: 1, stable: true }) }));
  assert.deepEqual(tracksOf(step.state, "a"), [2, 1, 0]);
  assert.deepEqual([dyingOf(step.events)[0]!.cause, dyingOf(step.events)[0]!.from], ["harmed", 0]);
  assert.ok(!who(step.state, "a").stable && who(step.state, "a").dying);
  assert.ok(holds(step.state, "a"));
});

test("steadied by an entry that stabilizes: dying 0, wounded 1, stable", () => {
  const step = act(as(fight({ a: down({ dying: 2 }) }), "b"), "steady", "a");
  assert.deepEqual(
    dyingOf(step.events).map((one) => [one.cause, one.from, one.to, one.result]),
    [["stabilized", 2, 0, "stable"]],
  );
  assert.equal(of(step.events, "stabilized").length, 1);
  assert.deepEqual(tracksOf(step.state, "a"), [0, 1, 0]);
  assert.ok(who(step.state, "a").stable && holds(step.state, "a"));
});

test("an action that takes the last of dying off loses it as any other way does", () => {
  const step = act(as(fight({ a: down({ dying: 1 }) }), "b"), "ease", "a");
  assert.deepEqual(tracksOf(step.state, "a"), [0, 1, 0]);
  assert.ok(who(step.state, "a").stable);
  const some = act(as(fight({ a: down({ dying: 2 }) }), "b"), "ease", "a");
  assert.deepEqual(tracksOf(some.state, "a"), [1, 0, 0]);
  assert.ok(!who(some.state, "a").stable);
});

test("wounded stops at its track's most", () => {
  const step = check({ dying: 1, wounded: 3 }, 15);
  assert.deepEqual(tracksOf(step.state, "a"), [0, 3, 0]);
  assert.equal(dyingOf(step.events)[0]!.wounded, undefined, "nothing changed, nothing said");
});

test("a limit of 5 off the sheet, with doomed 0, 1 and 3: dies at 5, 4 and 2", () => {
  for (const [doomed, limit] of [
    [0, 5],
    [1, 4],
    [3, 2],
  ] as const) {
    const state = fight({ a: down({ dying: limit - 1, doomed }) }, diehard);
    assert.equal(rulesetDiesAt(diehard, who(state, "a")), limit);
    assert.equal(rulesetUndoomedLimit(diehard, who(state, "a")), 5);
    assert.ok(!who(state, "a").defeated, "one short of it they live");
    const step = next(state, [8], diehard);
    assert.deepEqual([dyingOf(step.events)[0]!.diesAt, dyingOf(step.events)[0]!.result], [limit, "dead"]);
    assert.deepEqual(tracksOf(step.state, "a"), [5, 0, 0]);
  }
  assert.equal(dyingOf(check({ dying: 3 }, 8, diehard).events)[0]!.result, "dying", "4 of 5");
});

test("a limit past the track's most is the track's most: dead there, and dead in the next fight", () => {
  for (const doomed of [0, 1]) {
    const step = check({ dying: 3 - doomed, doomed }, 8, short);
    const [event] = dyingOf(step.events);
    assert.deepEqual([event!.to, event!.diesAt, event!.result], [4 - doomed, 4 - doomed, "dead"]);
    assert.equal(rulesetUndoomedLimit(short, who(step.state, "a")), 4);
    const [dying, wounded, left] = tracksOf(step.state, "a");
    assert.deepEqual([dying, left], [4, 0]);
    const again = who(fight({ a: down({ dying, wounded, doomed: left }) }, short), "a");
    assert.ok(again.defeated && !again.dying);
  }
  assert.ok(!who(fight({ a: down({ dying: 3 }) }, short), "a").defeated, "one short of it they live");
});

test("a limit that reads doomed is read once doomed is cleared, so the dead stay dead", () => {
  // 4, and 3 while doomed at all.
  const reading = parsed(
    fightRules((dying, doc) => {
      const at = doc.sheet.derived.findIndex((one: any) => one.id === "dies_at");
      const table = [
        [0, 4],
        [1, 3],
      ];
      const { of: _of, ...base } = doc.sheet.derived[at];
      doc.sheet.derived[at] = { ...base, op: "stepTable", from: { liveTrack: "doomed" }, table };
      dying.diesAt = { derived: "dies_at" };
    }),
  );
  const step = check({ dying: 1, doomed: 1 }, 8, reading);
  assert.deepEqual([dyingOf(step.events)[0]!.diesAt, dyingOf(step.events)[0]!.result], [2, "dead"]);
  assert.deepEqual(tracksOf(step.state, "a"), [4, 0, 0]);
  assert.ok(rulesetSheetDead(reading, who(step.state, "a").sheet!.build, who(step.state, "a").sheet!.live));
});

test("a sleep that runs out on somebody at 0 leaves them unconscious, until they wake", () => {
  const slept = act(fight({ a: down({ dying: 3 }) }), "sleep", "a").state;
  assert.equal(who(slept, "a").tracked.find((one) => one.condition === "unconscious")!.rounds, 2);
  // The fight over first takes the sleep off them, and not what lying at 0 is.
  assert.ok(holds(settleRulesetFledFight(rules, slept, dice()).state, "a"), "the fight over");
  // Two of their turns, each with a check they make: dying 3, 2, 1.
  let state = slept;
  for (let turn = 0; turn < 8; turn++) state = next(state, [14]).state;
  assert.deepEqual(tracksOf(state, "a"), [1, 0, 0]);
  assert.equal(hp(state, "a"), 0);
  assert.ok(holds(state, "a"), "run out");
  assert.ok(!who(state, "a").tracked.some((one) => one.rounds !== null), "and its clock with it");
  assert.ok(!holds(act(as(state, "foe"), "mend", "a").state, "a"), "healed, they wake");
  // Standing, a sleep runs out as ever.
  const standing = act(fight(), "sleep", "a").state;
  assert.ok(holds(standing, "a") && !holds(play(standing, 14).state, "a"));
});

test("a sleep that gave temporary points takes what is left of them as it runs out on somebody at 0", () => {
  const padded = parsed(
    fightRules((_dying, doc) => {
      doc.combat.conditions.find((one: any) => one.condition === "unconscious").temporary = {
        at: "turn-start",
        flat: 5,
        lostWhenEnds: true,
      };
    }),
  );
  const temp = (state: RulesetEncounterState) => rulesetCombatHealth(padded, padded.combat!, who(state, "a")).temp;
  // Their own unconsciousness gives them points too, so the sleep's are the bigger ones.
  let state = act(fight({ a: down({ dying: 3 }) }, padded), "sleep", "a", [], padded).state;
  state = next(state, [14], padded).state;
  assert.deepEqual([temp(state), who(state, "a").tracked[0]!.gaveTemp], [5, 5]);
  const entry = () => who(state, "a").tracked.find((one) => one.condition === "unconscious")!;
  const lost: RulesetCombatEvent[] = [];
  for (let turn = 0; turn < 12 && entry().rounds !== null; turn++) {
    const step = next(state, [14], padded);
    lost.push(...of(step.events, "temporary").filter((one) => "lost" in one && one.lost));
    state = step.state;
  }
  assert.equal(entry().rounds, null, "the sleep's clock ran out");
  assert.equal(lost.length, 1, "told once");
  assert.equal(temp(state), 0);
  assert.ok(holds(state, "a") && who(state, "a").down);
});

test("doomed reaching the limit kills somebody standing", () => {
  const short = act(as(fight({ a: { doomed: 2 } }), "b"), "doom", "a");
  assert.deepEqual(tracksOf(short.state, "a"), [0, 0, 3], "dies at 1, and is not dying");
  assert.ok(!who(short.state, "a").down);
  const three = parsed(fightRules((dying) => (dying.diesAt = 3)));
  const dead = act(as(fight({ a: { doomed: 2 } }, three), "b"), "doom", "a", [], three);
  assert.deepEqual(dyingOf(dead.events), [
    { type: "dyingValue", actorId: "a", cause: "doomed", from: 0, to: 0, diesAt: 0, result: "dead" },
  ]);
  assert.ok(who(dead.state, "a").defeated && who(dead.state, "a").down);
  assert.equal(hp(dead.state, "a"), 0);
  assert.deepEqual(tracksOf(dead.state, "a"), [3, 0, 0]);
});

test("doomed bringing the limit down to how far dying has gone kills", () => {
  const step = act(as(fight({ a: down({ dying: 2, doomed: 1 }) }), "b"), "doom", "a");
  assert.deepEqual(
    dyingOf(step.events).map((one) => [one.cause, one.from, one.to, one.diesAt, one.result]),
    [["doomed", 2, 2, 2, "dead"]],
  );
  assert.ok(who(step.state, "a").defeated);
  const stable = act(as(fight({ a: down({ stable: true, doomed: 2 }) }), "b"), "doom", "a");
  assert.ok(!who(stable.state, "a").defeated, "stable at 0, it has not");
});

test("walking in at 0: the dying stored, stable as stored, or dying 1 plus wounded", () => {
  const stored = fight({ a: down({ dying: 2, wounded: 1 }) });
  assert.deepEqual(tracksOf(stored, "a"), [2, 1, 0]);
  assert.ok(who(stored, "a").dying && !who(stored, "a").stable);
  assert.deepEqual(dyingOf(stored.opening), []);
  const stable = fight({ a: down({ stable: true, wounded: 1 }) });
  assert.deepEqual(tracksOf(stable, "a"), [0, 1, 0]);
  assert.ok(who(stable, "a").stable);
  const neither = fight({ a: { hp: 0, wounded: 1 } });
  assert.deepEqual(tracksOf(neither, "a"), [2, 1, 0]);
  assert.ok(who(neither, "a").dying && !who(neither, "a").stable && holds(neither, "a"));
  assert.deepEqual(
    dyingOf(neither.opening).map((one) => [one.from, one.to, one.result]),
    [[0, 2, "dying"]],
  );
  // Wounded 3 takes them straight to the limit: dead as the fight begins, and it says so.
  const gone = fight({ a: { hp: 0, wounded: 3 } });
  assert.ok(who(gone, "a").defeated && !who(gone, "a").dying);
  assert.deepEqual(
    dyingOf(gone.opening).map((one) => [one.from, one.to, one.result]),
    [[0, 4, "dead"]],
  );
  // Dead on the sheet already, they are dead here.
  assert.ok(who(fight({ a: down({ dying: 4 }) }), "a").defeated);
});

test("walking in dying with the first turn: that turn starts with their check, once", () => {
  const first = (life: Live, faces: number[], definition = rules, alone = false) => {
    const state = fight({ a: down(life) }, definition, { alone });
    state.turn = 0;
    return rulesetStartFirstTurn(definition, state, dice(...faces));
  };
  const told = (events: RulesetCombatEvent[]) =>
    dyingOf(events).map((one) => [one.cause, one.roll?.kept, one.from, one.to, one.result]);
  const failed = first({ dying: 1 }, [10]);
  assert.deepEqual(told(failed.events), [["recovery", 10, 1, 2, "dying"]]);
  // Not again before their next turn.
  let state = failed.state;
  for (const id of ["b", "c", "foe"]) {
    const step = next(state);
    assert.equal(step.state.order[step.state.turn], id);
    assert.deepEqual(told(step.events), []);
    state = step.state;
  }
  assert.deepEqual(told(next(state, [12]).events), [["recovery", 12, 2, 1, "dying"]]);

  const steadied = first({ dying: 1 }, [15]);
  assert.deepEqual(told(steadied.events), [["recovery", 15, 1, 0, "stable"]]);
  assert.ok(who(steadied.state, "a").stable);
  const passedOn = next(steadied.state).state;
  assert.equal(passedOn.order[passedOn.turn], "b", "and the turn passes on");
  const killed = first({ dying: 3 }, [5]);
  assert.deepEqual(told(killed.events), [["recovery", 5, 3, 4, "dead"]]);
  assert.ok(who(killed.state, "a").defeated);
  const after = next(killed.state).state;
  assert.equal(after.order[after.turn], "b");

  // What brings them up comes before the check, and they act on that turn.
  const mends = (regenerates: Record<string, unknown>) =>
    parsed(
      fightRules((_dying, doc) => {
        doc.sheet.live.conditions.push({ id: "mending", label: "Mending" });
        doc.combat.conditions.push({ condition: "mending", effects: [], regenerates });
      }),
    );
  const mending = { dying: 1, conditions: ["unconscious", "mending"] };
  const up = first(mending, [], mends({ flat: 5 }));
  assert.deepEqual([hp(up.state, "a"), tracksOf(up.state, "a"), who(up.state, "a").down], [5, [0, 1, 0], false]);
  assert.deepEqual(told(up.events), [["healed", undefined, 1, 0, "recovered"]]);
  assert.ok(who(up.state, "a").budgets.action && who(up.state, "a").movement);
  // Regaining nothing this once, they check, and the last one standing loses the fight by it, said once.
  const unlucky = mends({ flat: 0, dice: "1d4", add: { const: -3 } });
  const lost = first({ ...mending, dying: 3 }, [5], unlucky, true);
  assert.deepEqual(told(lost.events), [["recovery", 5, 3, 4, "dead"]]);
  assert.deepEqual(
    of(lost.events, "outcome").map((one) => one.outcome),
    ["defeat"],
  );
  assert.equal(rulesetEncounterOutcome(lost.state), "defeat");

  // A fight lost as it begins makes no check: it is over.
  for (const life of [{ dying: 3 }, { dying: 1 }]) {
    const over = fight({ a: down(life) }, rules, { alone: true });
    over.turn = 0;
    assert.equal(rulesetEncounterOutcome(over), "defeat");
    const step = rulesetStartFirstTurn(rules, over, () => assert.fail("nothing is rolled"));
    assert.ok(step.state === over && step.events.length === 0);
  }
  // The reactions to a first turn's start are asked as it opens there, and after the check where one is owed.
  const watched = (alone: boolean) => {
    const state = fight({ a: down({ dying: 1 }) }, rules, { alone, watches: true });
    return { opened: !!state.window, asked: !!rulesetStartFirstTurn(rules, state, dice(10)).state.window };
  };
  assert.deepEqual(watched(true), { opened: true, asked: true }, "lost");
  assert.deepEqual(watched(false), { opened: false, asked: true }, "going on");

  // A lair acting before that turn comes first, and the check as its window closes.
  const held = fight({ a: down({ dying: 1 }) });
  held.turn = 0;
  held.windows = 1;
  held.window = {
    id: "w1",
    kind: "signature",
    trigger: { kind: "between-turns", nextActorId: "a", opening: true },
    waiting: ["foe"],
  };
  assert.deepEqual(rulesetStartFirstTurn(rules, held, dice(10)).events, [], "not while it is open");
  const passed = applyRulesetCombatChoice(
    rules,
    held,
    { actorId: "foe", optionId: RULESET_PASS_OPTION, targetIds: [], window: "w1" } as never,
    dice(10),
  );
  assert.deepEqual(told(passed.events), [["recovery", 10, 1, 2, "dying"]]);

  // Nobody else has anything to start with, nor anybody where dying is counted in saves.
  const fiveE = parsed(JSON.parse(fiveEText));
  for (const [life, definition] of [
    [{ hp: 20 }, rules],
    [down({ stable: true }), rules],
    [down({ dying: 4 }), rules],
    [down({}), fiveE],
  ] as const) {
    const still = fight({ a: life }, definition);
    still.turn = 0;
    const step = rulesetStartFirstTurn(definition, still, () => assert.fail("nothing is rolled"));
    assert.ok(step.state === still && step.events.length === 0);
  }
});

test("walking in standing with dying left on the sheet: it is cleared, and nobody is wounded for it", () => {
  const state = fight({ a: { hp: 12, dying: 2, wounded: 1 } });
  const hero = who(state, "a");
  assert.deepEqual(tracksOf(state, "a"), [0, 1, 0]);
  assert.ok(!hero.down && !hero.dying && !hero.defeated);
  assert.deepEqual(dyingOf(state.opening), []);
  assert.deepEqual(tracksOf(hit(state).state, "a"), [2, 1, 0], "and a drop is counted from nothing");
});

test("a party member who is a bestiary creature with a sheet walks in by the same rule", () => {
  const build = rulesetSheetBuildSchema.parse({
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    fields: { level: 5, ac: 10, speed: 30, hp_max: 20 },
  });
  const entry = {
    id: "twin",
    label: "Twin",
    creature: { sheet: build, actions: [] },
  } as unknown as RulesetCatalogEntry;
  const enter = ({ hp = 20, stable, ...tracks }: Live, side: "party" | "enemy" = "party", definition = rules) =>
    createRulesetEncounter({
      definition,
      seed: 1,
      roller: () => 10,
      bestiary: { beasts: [entry] },
      combatants: [
        {
          id: "a",
          name: "Twin",
          side,
          creature: { catalogId: "beasts", entryId: "twin" },
          live: { pools: { hp: { value: hp } }, tracks, ...(stable ? { stable } : {}) },
        },
        { id: "foe", name: "Foe", side: "enemy", block: foeBlock() },
      ],
    });
  const dying = enter({ hp: 0, dying: 2, wounded: 1 });
  assert.deepEqual(tracksOf(dying, "a"), [2, 1, 0]);
  assert.ok(who(dying, "a").down && who(dying, "a").dying && holds(dying, "a"));
  const stable = who(enter({ hp: 0, stable: true }), "a");
  assert.ok(stable.down && stable.stable && !stable.defeated);
  const fresh = enter({ hp: 0, wounded: 1 });
  assert.deepEqual(tracksOf(fresh, "a"), [2, 1, 0]);
  assert.deepEqual(
    dyingOf(fresh.opening).map((one) => [one.from, one.to]),
    [[0, 2]],
  );
  assert.ok(who(enter({ hp: 0, dying: 4 }), "a").defeated, "dead on its card");
  assert.deepEqual(tracksOf(enter({ dying: 2 }), "a"), [0, 0, 0], "standing, what was left is cleared");
  assert.ok(!who(enter({}), "a").down);
  // An opponent never lies dying, and a 5e companion walks in as it always has.
  assert.ok(!who(enter({ hp: 0 }, "enemy"), "a").down);
  assert.ok(!who(enter({ hp: 0 }, "party", parsed(JSON.parse(fiveEText))), "a").down);
});

test("what adds to saves, or rolls 5e's death saves twice, leaves the flat check alone", () => {
  const faces: number[] = [];
  const held = ["unconscious", "beacon", "blessed"];
  const step = advanceRulesetTurn(rules, fight({ a: down({ dying: 1, conditions: held }) }), (sides) => {
    faces.push(sides);
    return 8;
  });
  assert.deepEqual(dyingOf(step.events)[0]!.roll, { kept: 8, difficulty: 11, band: "failure" });
  assert.deepEqual(faces, [20], "one die");
});

test("slain outright, then raised: the sheet reads dead, then clean", () => {
  const slain = act(fight({ a: { doomed: 1 } }), "slay", "a", [5]);
  assert.ok(who(slain.state, "a").defeated);
  assert.deepEqual(tracksOf(slain.state, "a"), [4, 0, 0]);
  assert.deepEqual(dyingOf(slain.events), [], "said as slain");
  const raised = act(as(slain.state, "b"), "raise", "a");
  assert.ok(!who(raised.state, "a").defeated && !who(raised.state, "a").down);
  assert.deepEqual(tracksOf(raised.state, "a"), [0, 0, 0], "the dead are not dying");
});

test("let go of Held Ground: the felled start at the ordinary number plus wounded, and nothing owed is rolled", () => {
  const heldGround: RulesetHeldGround = { marks: [{ track: "exhaustion", by: 1 }] };
  const felled = crit(fight({ a: { wounded: 1 } }, rules, { heldGround })).state;
  assert.ok(who(felled, "a").felled && !who(felled, "a").dying);
  assert.deepEqual(tracksOf(felled, "a"), [0, 1, 0]);
  const step = rulesetReleaseHeldGround(rules, felled, dice(), { felled: "down", owing: {} });
  assert.deepEqual(of(step.events, "owing"), []);
  assert.deepEqual(tracksOf(step.state, "a"), [2, 1, 0]);
  assert.ok(who(step.state, "a").dying && !who(step.state, "a").stable && !who(step.state, "a").defeated);
  // Let go with the felled dying for good, their sheets say so.
  const died = rulesetReleaseHeldGround(rules, felled, dice(), {});
  assert.ok(who(died.state, "a").defeated);
  assert.deepEqual(tracksOf(died.state, "a"), [4, 1, 0]);
});

test("let go of Held Ground: who fell for good there is not set dying", () => {
  const state = fight({}, rules, { heldGround: {} });
  const hound = structuredClone(who(state, "foe"));
  Object.assign(hound, { id: "hound", name: "Hound", side: "party", x: 5, y: 2 });
  hound.health!.value = 5;
  state.combatants.push(hound);
  state.order.splice(3, 0, "hound");
  state.turn = 4;
  const felled = act(state, "smash", "hound", [12]).state;
  assert.ok(who(felled, "hound").felled && who(felled, "hound").defeated);
  const step = rulesetReleaseHeldGround(rules, felled, dice(), { felled: "down" });
  assert.deepEqual(dyingOf(step.events), []);
  assert.ok(who(step.state, "hound").defeated && !who(step.state, "hound").dying);
  assert.deepEqual(of(step.events, "heldGroundReleased")[0]?.down, undefined);
});

test("killed by how wounded they walk in: raised like anybody who died in the fight's first round", () => {
  const state = fight({ a: { hp: 0, wounded: 3 } });
  assert.ok(who(state, "a").defeated && !holds(state, "a"));
  assert.equal(who(state, "a").diedRound, 1);
  const raised = act(as(state, "b"), "raise", "a");
  assert.ok(!who(raised.state, "a").defeated);
  assert.equal(hp(raised.state, "a"), 5);
});

// ── The recovery DC, first aid, spared wounds and the rescue ──
/** A recovery DC the sheet works out to this, before dying is added. */
const dcOf = (value: number) => (dying: Record<string, any>, doc: Record<string, any>) => {
  doc.sheet.derived.push({ id: "recovery_dc", label: "Recovery DC", op: "sum", of: [{ const: value }] });
  dying.recovery.dc = { derived: "recovery_dc" };
};

test("the recovery DC off the sheet, dying added", () => {
  for (const [worked, base] of [
    [10, 10],
    [0, 1],
    [-3, 1],
    [NaN, 1],
    [9.7, 9],
    [250, 100],
  ] as const)
    assert.equal(rulesetRecoveryBase(worked), base, String(worked));
  for (const [worked, difficulty] of [
    [10, 12],
    [9, 11],
    [8, 10],
    [6, 8],
    [0, 3],
    [-3, 3],
  ] as const) {
    const definition = parsed(fightRules(dcOf(worked)));
    const state = fight({ a: down({ dying: 2 }) }, definition);
    assert.equal(rulesetRecoveryDc(definition, who(state, "a")), difficulty);
    // Met exactly: a success, one off.
    const step = next(state, [difficulty], definition);
    assert.deepEqual(dyingOf(step.events)[0]!.roll, { kept: difficulty, difficulty, band: "success" });
    assert.deepEqual(tracksOf(step.state, "a"), [1, 0, 0]);
  }
  const fiveE = parsed(JSON.parse(fiveEText));
  assert.equal(rulesetRecoveryDc(fiveE, who(fight(), "a")), undefined, "no such rule");
  // The same number off the sheet makes the same fight.
  const played = (definition: RulesetDefinition) =>
    JSON.stringify(
      ((state) => {
        const events: RulesetCombatEvent[] = [];
        const roll = rulesetCombatRoller(7, 0);
        for (let turn = 0; turn < 12 && rulesetEncounterOutcome(state) === "ongoing"; turn++) {
          const step = advanceRulesetTurn(definition, state, roll);
          events.push(...step.events);
          state = step.state;
        }
        return events;
      })(fight({ a: down({ dying: 1 }) }, definition)),
    );
  assert.equal(played(parsed(fightRules(dcOf(10)))), played(rules));
});

/** First aid at the target's recovery DC and 5, botched badly enough to leave them worse. */
const firstAid =
  (base: number, more: Record<string, unknown> = {}, edit: (dying: Record<string, any>, doc: any) => void = () => {}) =>
  (dying: Record<string, any>, doc: Record<string, any>) => {
    fourResults(dying, doc);
    dcOf(base)(dying, doc);
    doc.combat.contests.push({
      id: "first_aid",
      label: "First aid",
      budget: "action",
      reach: 60,
      attacker: { checks: ["might"] },
      targets: "ally",
      targetDying: true,
      recoveryDc: 5,
      onWin: { stabilizes: true },
      onCriticalLoss: { raisesDying: 1 },
      ...more,
    });
    edit(dying, doc);
  };

test("first aid, against the target's recovery DC and what it adds", () => {
  for (const [base, dc] of [
    [10, 16],
    [9, 15],
  ] as const) {
    const aid = parsed(fightRules(firstAid(base)));
    const start = (live: Live = { dying: 1 }) => as(fight({ a: down(live) }, aid), "b");
    const tend = (face: number, live?: Live) => act(start(live), "First aid", "a", [face], aid);

    const treated = tend(dc);
    const rolled = of(treated.events, "contest")[0]!;
    assert.deepEqual([rolled.difficulty, rolled.against, rolled.band], [dc, { kind: "recovery" }, "success"]);
    assert.equal(rolled.winner, "actor");
    assert.deepEqual(tracksOf(treated.state, "a"), [0, 1, 0]);
    assert.ok(who(treated.state, "a").stable && who(treated.state, "a").down && holds(treated.state, "a"));
    assert.equal(hp(treated.state, "a"), 0);

    const failed = tend(dc - 1);
    assert.equal(of(failed.events, "contest")[0]!.band, "failure");
    assert.deepEqual(tracksOf(failed.state, "a"), [1, 0, 0]);
    assert.deepEqual(dyingOf(failed.events), []);
    assert.ok(!who(failed.state, "a").stable);

    const botched = tend(dc - 10);
    assert.deepEqual(dyingOf(botched.events), [
      {
        type: "dyingValue",
        actorId: "a",
        cause: "worsened",
        sourceId: "b",
        from: 1,
        to: 2,
        diesAt: 4,
        result: "dying",
      },
    ]);
    assert.deepEqual(tracksOf(botched.state, "a"), [2, 0, 0]);
    assert.ok(holds(botched.state, "a") && !who(botched.state, "a").stable);

    // Further gone, they are harder to treat.
    const killed = tend(1, { dying: 3 });
    assert.equal(of(killed.events, "contest")[0]!.difficulty, dc + 2);
    assert.equal(dyingOf(killed.events)[0]!.result, "dead");
    assert.ok(who(killed.state, "a").defeated && !who(killed.state, "a").dying);

    // What it says the chance is is what the faces come to.
    const state = start();
    const option = rulesetCombatOptions(aid, state, "b").find((one) => one.label === "First aid")!;
    const wins = Array.from({ length: 20 }, (_, at) => at + 1).filter(
      (face) => of(act(structuredClone(state), "First aid", "a", [face], aid).events, "contest")[0]!.winner === "actor",
    ).length;
    const contest = who(state, "b").actions.find((one) => one.label === "First aid")!.contest!;
    const chance = rulesetContestChance(aid, aid.combat!, who(state, "b"), who(state, "a"), contest, state)!;
    assert.ok(Math.abs(chance - wins / 20) < 1e-9, `${chance} for ${wins} faces`);
    assert.equal(wins, 21 - dc);
    assert.equal(option.forecast?.hitChance, wins / 20);
  }
});

test("first aid, a critical success; and whom it is not offered on", () => {
  const easy = parsed(fightRules(firstAid(1, { recoveryDc: 0 })));
  const treated = act(as(fight({ a: down({ dying: 1 }) }, easy), "b"), "First aid", "a", [12], easy);
  assert.equal(of(treated.events, "contest")[0]!.band, "crit_success");
  assert.deepEqual(tracksOf(treated.state, "a"), [0, 1, 0]);
  assert.ok(who(treated.state, "a").stable && holds(treated.state, "a"));
  const aid = parsed(fightRules(firstAid(10)));
  const offered = (live: Live) => {
    const state = as(fight({ a: live }, aid), "b");
    const option = rulesetCombatOptions(aid, state, "b").find((one) => one.label === "First aid");
    return !!option && rulesetOptionTargets(aid, state, "b", option).includes("a");
  };
  assert.ok(offered(down({ dying: 1 })));
  assert.ok(!offered({}), "standing");
  assert.ok(!offered(down({ stable: true })), "stable");
  assert.ok(!offered(down({ dying: 4 })), "dead");
});

test("a fight that reads no four results meets the recovery DC all the same", () => {
  const plain = parsed(
    fightRules((_dying, doc) => {
      doc.combat.contests.push({
        id: "first_aid",
        label: "First aid",
        budget: "action",
        reach: 60,
        attacker: { checks: ["might"] },
        targets: "ally",
        targetDying: true,
        recoveryDc: 5,
        onWin: { stabilizes: true },
      });
    }),
  );
  const tend = (face: number) =>
    of(act(as(fight({ a: down({ dying: 1 }) }, plain), "b"), "First aid", "a", [face], plain).events, "contest")[0]!;
  assert.deepEqual([tend(16).winner, tend(15).winner, tend(16).band], ["actor", "target", undefined]);
});

test("a heal that spares wounded, beside one that does not", () => {
  for (const [label, wounded] of [
    ["soothe", 2],
    ["rebuke", 1],
    ["rebukeAll", 1],
    ["rebukeShared", 1],
  ] as const) {
    const step = act(as(fight({ a: down({ dying: 1, wounded: 1 }) }), "b"), label, "a");
    assert.deepEqual(tracksOf(step.state, "a"), [0, wounded, 0], label);
    assert.ok(!who(step.state, "a").down && hp(step.state, "a") > 0 && !holds(step.state, "a"), label);
    assert.deepEqual(
      dyingOf(step.events).map((one) => [one.cause, one.result, one.wounded]),
      [["healed", "recovered", wounded === 2 ? { from: 1, to: 2 } : undefined]],
      label,
    );
    // With no dying to lose, nothing sets the two apart.
    assert.deepEqual(
      tracksOf(act(as(fight({ a: down({ stable: true, wounded: 1 }) }), "b"), label, "a").state, "a"),
      [0, 1, 0],
      label,
    );
    assert.deepEqual(
      tracksOf(act(as(fight({ a: { hp: 5, wounded: 1 } }), "b"), label, "a").state, "a"),
      [0, 1, 0],
      label,
    );
  }
});

const heroic = (dying: Record<string, any>, doc: Record<string, any>) => {
  doc.sheet.live.pools.push({ id: "hero_points", label: "Hero points", max: { const: 3 }, start: "empty" });
  dying.rescue = { pool: "hero_points" };
};
const saving = parsed(fightRules(heroic));
const savingAid = parsed(fightRules(firstAid(10, {}, heroic)));
const pointsOf = (state: RulesetEncounterState, id = "a", definition = saving) => {
  const { build, live } = who(state, id).sheet!;
  return readRulesetLive(definition, build, live).pools.find((one) => one.key === "hero_points")!.value;
};
type Killing = (points: number) => { events: RulesetCombatEvent[]; state: RulesetEncounterState };
/** Each way dying is raised to the number that kills, and the wounded they had. */
const killings: Record<string, { cause: string; wounded: number; from: number; kill: Killing }> = {
  "a failed check": {
    cause: "recovery",
    wounded: 1,
    from: 3,
    kill: (points) => check({ dying: 3, wounded: 1, points }, 5, saving),
  },
  "a blow while down": {
    cause: "harmed",
    wounded: 1,
    from: 3,
    kill: (points) => hit(fight({ a: down({ dying: 3, wounded: 1, points }) }, saving), saving),
  },
  "a drop at wounded 3": {
    cause: "down",
    wounded: 3,
    from: 0,
    kill: (points) => hit(fight({ a: { wounded: 3, points } }, saving), saving),
  },
  "a critical failure at first aid": {
    cause: "worsened",
    wounded: 1,
    from: 3,
    kill: (points) =>
      act(as(fight({ a: down({ dying: 3, wounded: 1, points }) }, savingAid), "b"), "First aid", "a", [1], savingAid),
  },
  "an action that raises dying": {
    cause: "harmed",
    wounded: 1,
    from: 1,
    kill: (points) =>
      act(as(fight({ a: down({ dying: 1, wounded: 1, points }) }, saving), "b"), "worsen", "a", [], saving),
  },
  "walking in at 0, wounded 3": {
    cause: "down",
    wounded: 3,
    from: 0,
    kill: (points) => {
      const state = fight({ a: { hp: 0, wounded: 3, points } }, saving);
      return { state, events: state.opening };
    },
  },
};
for (const [name, { cause, wounded, from, kill }] of Object.entries(killings))
  test(`the rescue: ${name}`, () => {
    const dead = kill(0);
    assert.equal(dyingOf(dead.events)[0]!.result, "dead");
    assert.ok(who(dead.state, "a").defeated);
    for (const points of [1, 3]) {
      const { events, state } = kill(points);
      const told = dyingOf(events);
      assert.equal(told.length, 1);
      const { roll, sourceId, ...event } = told[0]!;
      assert.deepEqual(event, {
        type: "dyingValue",
        actorId: "a",
        cause,
        from,
        to: 0,
        diesAt: 4,
        spent: { pool: "hero_points", amount: points },
        result: "rescued",
      });
      assert.equal(!!roll, cause === "recovery", "the check that failed");
      assert.equal(sourceId, cause === "worsened" ? "b" : undefined);
      assert.equal(pointsOf(state), 0);
      assert.deepEqual(tracksOf(state, "a"), [0, wounded, 0]);
      const hero = who(state, "a");
      assert.ok(hero.down && hero.dying && hero.stable && !hero.defeated && holds(state, "a"));
      assert.equal(hp(state, "a"), 0);
      assert.ok(!events.some((one) => one.type === "defeated" || one.type === "slain"));
      // They lie there, rolling nothing.
      assert.ok(!play(state, 8, saving).told.includes("a checks"));
    }
  });

test("no rescue: doomed at the limit, a condition that defeats, and a ruleset without one", () => {
  const doomed = act(as(fight({ a: down({ dying: 2, doomed: 1, points: 3 }) }, saving), "b"), "doom", "a", [], saving);
  assert.equal(dyingOf(doomed.events)[0]!.cause, "doomed");
  assert.ok(who(doomed.state, "a").defeated);
  assert.equal(pointsOf(doomed.state), 3);
  const three = parsed(
    fightRules((dying, doc) => {
      heroic(dying, doc);
      dying.diesAt = 3;
    }),
  );
  const standing = act(as(fight({ a: { doomed: 2, points: 3 } }, three), "b"), "doom", "a", [], three);
  assert.deepEqual(
    dyingOf(standing.events).map((one) => [one.cause, one.diesAt, one.result]),
    [["doomed", 0, "dead"]],
  );
  assert.ok(who(standing.state, "a").defeated);
  assert.equal(pointsOf(standing.state, "a", three), 3);
  const slain = act(fight({ a: { points: 3 } }, saving), "slay", "a", [1], saving);
  assert.ok(who(slain.state, "a").defeated);
  assert.equal(pointsOf(slain.state), 3);
  const fatal = parsed(
    fightRules((dying, doc) => {
      heroic(dying, doc);
      doc.combat.levels = [{ track: "exhaustion", at: 1, defeats: true }];
    }),
  );
  const spent = act(as(fight({ a: down({ dying: 1, points: 3 }) }, fatal), "b"), "tire", "a", [], fatal);
  assert.ok(who(spent.state, "a").defeated);
  assert.equal(pointsOf(spent.state, "a", fatal), 3);
  const without = parsed(
    fightRules((dying, doc) => {
      heroic(dying, doc);
      delete dying.rescue;
    }),
  );
  const gone = hit(fight({ a: { wounded: 3, points: 3 } }, without), without);
  assert.equal(dyingOf(gone.events)[0]!.result, "dead");
  assert.equal(pointsOf(gone.state, "a", without), 3);
});

const limitByDying = (table: number[][], rescue = true) =>
  parsed(
    fightRules((dying, doc) => {
      if (rescue) heroic(dying, doc);
      doc.sheet.derived.push({
        id: "by_dying",
        label: "Death limit",
        op: "stepTable",
        from: { liveTrack: "dying" },
        table,
        section: "combat",
      });
      dying.diesAt = { derived: "by_dying" };
    }),
  );

test("without rescue, a drop at the opening or in combat still uses the limit before the rise", () => {
  for (const [before, after] of [
    [1, 4],
    [4, 1],
  ] as const) {
    const legacy = limitByDying(
      [
        [0, before],
        [1, after],
      ],
      false,
    );
    const opened = fight({ a: down({}) }, legacy);
    const dropped = hit(fight({ a: {} }, legacy), legacy);
    for (const { state, events } of [{ state: opened, events: opened.opening }, dropped]) {
      const event = dyingOf(events)[0]!;
      assert.equal(event.diesAt, before);
      assert.equal(event.result, before === 1 ? "dead" : "dying");
      assert.equal(!!who(state, "a").defeated, before === 1);
    }
    assert.equal(tracksOf(opened, "a")[0], 1, "the opening writes the original limit on death");
  }
});

test("with rescue, a rise at the opening or in combat checks the death limit at the new dying value", () => {
  const higher = limitByDying([
    [0, 1],
    [1, 4],
  ]);
  const opened = fight({ a: down({ points: 1 }) }, higher);
  const dropped = hit(fight({ a: { points: 1 } }, higher), higher);
  const outcome = (state: RulesetEncounterState, events: RulesetCombatEvent[]) => {
    const event = dyingOf(events)[0]!;
    return [event.result, event.diesAt, tracksOf(state, "a")[0], pointsOf(state, "a", higher)];
  };
  assert.deepEqual(
    [outcome(opened, opened.opening), outcome(dropped.state, dropped.events)],
    [
      ["dying", 4, 1, 1],
      ["dying", 4, 1, 1],
    ],
  );
  const saved = hit(fight({ a: down({ dying: 3, points: 1 }) }, higher), higher);
  assert.deepEqual(outcome(saved.state, saved.events), ["rescued", 4, 0, 0]);
  const again = hit(as(saved.state, "foe"), higher);
  assert.deepEqual(outcome(again.state, again.events), ["dying", 4, 1, 0]);
});

test("a lower limit at the reached value permits a rescue and keeps a death on the sheet", () => {
  const lower = limitByDying([
    [0, 4],
    [2, 1],
  ]);
  for (const points of [1, 0]) {
    const step = hit(fight({ a: down({ dying: 1, points }) }, lower), lower);
    const event = dyingOf(step.events)[0]!;
    assert.equal(event.diesAt, 1);
    assert.equal(event.result, points ? "rescued" : "dead");
    assert.equal(pointsOf(step.state, "a", lower), 0);
    assert.equal(tracksOf(step.state, "a")[0], points ? 0 : 2);
    const { build, live } = who(step.state, "a").sheet!;
    assert.equal(rulesetSheetDead(lower, build, live), !points);
  }
  const doomed = hit(fight({ a: down({ dying: 1, doomed: 1, points: 1 }) }, lower), lower);
  assert.equal(dyingOf(doomed.events)[0]!.result, "rescued", "the limit is positive again after the reset");
  const rising = limitByDying([
    [0, 4],
    [4, 5],
  ]);
  const killed = hit(fight({ a: down({ dying: 2, doomed: 1 }) }, rising), rising);
  assert.deepEqual(tracksOf(killed.state, "a"), [5, 0, 0], "still dead after clearing doomed");
});

test("no rescue from a blow that kills whoever it leaves at 0: no point is spent", () => {
  /** The same rules with the rescue and without it, where exhaustion kills at 1 and dying at `diesAt`. */
  const both = (diesAt = 4, ward: Record<string, unknown> = {}) =>
    [true, false].map((rescue) =>
      parsed(
        fightRules((dying, doc) => {
          heroic(dying, doc);
          dying.diesAt = diesAt;
          if (!rescue) delete dying.rescue;
          doc.sheet.live.conditions.push(
            { id: "dozing", label: "Dozing" },
            { id: "warded", label: "Warded" },
            { id: "roused", label: "Roused" },
          );
          doc.combat.conditions.push({ condition: "roused", effects: [] });
          doc.combat.conditions.push({
            condition: "dozing",
            effects: ["ends-on-damage"],
            onEnd: { applies: [{ condition: "roused", duration: { rounds: 1 } }] },
          });
          doc.combat.conditions.push({
            condition: "warded",
            effects: [],
            hangsOn: { uses: 1, outright: true, ...ward },
          });
          doc.combat.levels = [{ track: "exhaustion", at: 1, defeats: true }];
        }),
      ),
    );
  const strike = (definition: RulesetDefinition, live: Live, more: Record<string, unknown>, face = 12) => {
    const state = fight({ a: { points: 2, ...live } }, definition);
    Object.assign(
      who(state, "foe").actions.find((one) => one.id === "smash")!,
      more,
    );
    return act(state, "smash", "a", [face], definition);
  };
  const save = { save: "con_save", difficulty: 15, onSuccess: "half" };
  const byEffect = { toHit: undefined, autoHit: true, save };
  const lethal: Array<[string, Live, Record<string, unknown>, number?, number?]> = [
    ["dust at 0, dropped", { wounded: 3 }, { fellsKill: true }],
    ["dust at 0, dying", down({ dying: 3 }), { fellsKill: true }],
    ["a slaying blow, dropped", { wounded: 3 }, { slay: [{}] }],
    ["a slaying blow, dying", down({ dying: 3 }), { slay: [{ healthAtMost: 5 }] }],
    ["slain while still unconscious", down({ dying: 3 }), { slay: [{ is: { holding: ["unconscious"] } }] }],
    [
      "slain when roused by the blow",
      { wounded: 3, conditions: ["dozing"] },
      { slay: [{ is: { holding: ["roused"] } }] },
    ],
    ["its maximum gone", { wounded: 3 }, { reducesMax: {} }],
    ["killed at the lowest health, dropped", { wounded: 3 }, { ...byEffect, killsAtMost: 10 }, 2],
    ["killed at the lowest health, dying", down({ dying: 3 }), { ...byEffect, killsAtMost: 10 }, 2],
    ["a level that kills", { wounded: 3 }, { tracks: [{ track: "exhaustion", by: 1 }] }],
    [
      "a level that kills, taken back by the same blow",
      { wounded: 3 },
      {
        tracks: [
          { track: "exhaustion", by: 1 },
          { track: "exhaustion", by: -1 },
        ],
      },
    ],
    ["doomed to nothing", { doomed: 2 }, { tracks: [{ track: "doomed", by: 1 }] }, 12, 3],
    ["dying raised to the limit after it", { wounded: 3 }, { tracks: [{ track: "dying", by: 4 }] }],
  ];
  // A ward against being slain is gone for certain once it is spent. One that asks what they hold may yet hold:
  // the blow itself may put that on them.
  const roused = { whileHolding: ["roused"] };
  for (const [name, ward, used, lives, points, more] of [
    ["a ward unused", {}, 0, true, 0, []],
    ["a ward spent", {}, 1, false, 2, []],
    ["a ward with a pool to spend", { uses: undefined, spends: "hit_dice" }, 0, true, 0, []],
    ["a ward with none to spend", { uses: undefined, spends: "hit_dice" }, 1, false, 2, []],
    ["a ward while roused, by the blow", roused, 0, true, 0, ["dozing"]],
    ["a ward while roused, spent", roused, 1, false, 2, ["dozing"]],
    ["a ward while roused, never roused", roused, 0, false, 2, []],
    ["a ward while dozing, roused by the blow", { whileHolding: ["dozing"] }, 0, false, 2, ["dozing"]],
    ["a ward needing the same points as rescue", { uses: undefined, spends: "hero_points" }, 0, false, 2, []],
  ] as const) {
    const [definition] = both(4, ward);
    const conditions = ["unconscious", "warded", ...more];
    const state = fight({ a: { points: 2, ...down({ dying: 3 }), conditions } }, definition);
    if (used) {
      who(state, "a").hungOnBy = { warded: used };
      (who(state, "a").sheet!.live as any).pools.hit_dice = { value: 0 };
    }
    Object.assign(
      who(state, "foe").actions.find((one) => one.id === "smash")!,
      { ...byEffect, killsAtMost: 10 },
    );
    const step = act(state, "smash", "a", [2], definition);
    assert.equal(who(step.state, "a").defeated, !lives, name);
    assert.equal(pointsOf(step.state, "a", definition), points, name);
    assert.equal(dyingOf(step.events)[0]!.result, points ? "dead" : "rescued", name);
    assert.equal(of(step.events, "hangsOn").length, lives ? 1 : 0, name);
  }
  for (const [name, live, more, face, diesAt] of lethal) {
    const [rescued, plain] = both(diesAt);
    const step = strike(rescued!, live, more, face);
    assert.ok(who(step.state, "a").defeated, name);
    assert.equal(pointsOf(step.state, "a", rescued), 2, name);
    assert.deepEqual(step.events, strike(plain!, live, more, face).events, name);
  }
  // Not where it need not kill them: a save made, harm it lets stand, or a blow that slays only on a critical.
  const spared: typeof lethal = [
    ["saved", { wounded: 3 }, { ...byEffect, killsAtMost: 10 }, 18],
    ["not a critical", { wounded: 3 }, { slay: [{ when: "critical" }] }],
    ["a save of its own made", { wounded: 3 }, { slay: [{ save: { save: "con_save", difficulty: 5 } }] }],
    ["a level short of it", { wounded: 3 }, { tracks: [{ track: "dying", by: 1 }] }],
    ["spared once unconscious", { wounded: 3 }, { slay: [{ not: { holding: ["unconscious"] } }] }],
    // Or one that slays whoever holds what the harm itself ends.
    ...[
      { is: { holding: ["dozing"] } },
      { is: { anyOf: [{ holding: ["dozing"] }] } },
      { not: { except: { holding: ["dozing"] } } },
      { not: { except: { anyOf: [{ holding: ["dozing"] }] } } },
    ].map((entry): (typeof lethal)[number] => [
      JSON.stringify(entry),
      { wounded: 3, conditions: ["dozing"] },
      { slay: [entry] },
    ]),
  ];
  for (const [name, live, more, face] of spared) {
    const step = strike(both()[0]!, live, more, face);
    assert.equal(dyingOf(step.events)[0]!.result, "rescued", name);
    assert.ok(!who(step.state, "a").defeated, name);
  }
  // Their own concentration and conditions tied to their standing end when they drop.
  for (const [source, concentrating, returns, rescued] of [
    ["a", true, undefined, true],
    ["b", true, undefined, false],
    ["a", false, undefined, true],
    ["b", false, undefined, false],
    // The test roller gives 3 on a d100. A chance to return cannot guarantee a slay.
    ["a", true, "chance", true],
    ["a", true, "expired", true],
    ["a", true, "always", false],
    ["a", true, "concentration", false],
  ] as const) {
    const [definition] = both();
    const roused = definition!.combat!.conditions!.find((one) => one.condition === "roused")!;
    if (!concentrating) roused.endsWhenSourceDown = true;
    if (returns) {
      roused.onEnd = {
        ...(returns === "expired" || returns === "concentration" ? { when: [returns] } : {}),
        applies: [{ condition: "roused", duration: { rounds: 1 }, ...(returns === "chance" ? { chance: 1 } : {}) }],
      };
    }
    const state = fight({ a: { wounded: 3, points: 2, conditions: ["roused"] } }, definition);
    const hero = who(state, "a");
    if (concentrating) who(state, source).concentrating = { actionId: "held", label: "Held" };
    hero.tracked.push({ condition: "roused", rounds: null, ...(concentrating ? { concentration: true } : {}), source });
    Object.assign(
      who(state, "foe").actions.find((one) => one.id === "smash")!,
      {
        slay: [{ is: { holding: ["roused"] } }],
      },
    );
    const step = act(state, "smash", "a", [12], definition);
    const label = returns ?? source;
    assert.equal(pointsOf(step.state, "a", definition), rescued ? 0 : 2, label);
    assert.equal(dyingOf(step.events)[0]!.result, rescued ? "rescued" : "dead", label);
    assert.equal(!!who(step.state, "a").defeated, !rescued, label);
    assert.equal(of(step.events, "concentration").length, source === "a" && concentrating ? 1 : 0, label);
  }
  // Nor is a later blow's rescue held back by it.
  const [rescued] = both();
  const start = fight({ a: { wounded: 3, points: 2 }, b: { wounded: 3, points: 2 } }, rescued);
  Object.assign(
    who(start, "foe").actions.find((one) => one.id === "smash")!,
    { fellsKill: true },
  );
  const { state } = act(start, "smash", "a", [12], rescued);
  assert.ok(who(state, "a").defeated);
  Object.assign(
    who(state, "foe").actions.find((one) => one.id === "smash")!,
    { fellsKill: undefined },
  );
  const b = act(as(state, "foe"), "smash", "b", [12], rescued);
  assert.equal(dyingOf(b.events)[0]!.result, "rescued");
  assert.equal(pointsOf(b.state, "b", rescued), 0);
});

test("walking in at 0 on a level that kills spends nothing", () => {
  const fatal = parsed(
    fightRules((dying, doc) => {
      heroic(dying, doc);
      doc.combat.levels = [{ track: "exhaustion", at: 1, defeats: true }];
    }),
  );
  const state = fight({ a: { hp: 0, wounded: 3, exhaustion: 1, points: 2 } }, fatal);
  assert.ok(who(state, "a").defeated);
  assert.equal(pointsOf(state, "a", fatal), 2);
  assert.equal(dyingOf(state.opening)[0]!.result, "dead");
});

test("walking in at 0 with a ward against exhaustion only in sunlight", () => {
  const warded = parsed(
    fightRules((dying, doc) => {
      heroic(dying, doc);
      doc.sheet.live.conditions.push({ id: "sunward", label: "Sun ward" });
      doc.sheet.live.conditions.push({ id: "shelter", label: "Shelter" });
      doc.combat.conditions.push({
        condition: "shelter",
        effects: [],
        auras: [{ distance: 30, side: "allies", conditions: ["sunward"] }],
      });
      doc.combat.conditions.push({
        condition: "sunward",
        effects: [],
        heldOnlyIn: { light: ["sunlight"] },
        conditionImmunities: ["exhaustion"],
      });
      doc.combat.levels = [{ track: "exhaustion", at: 1, defeats: true }];
    }),
  );
  const ward = spell("ward", { keepsOn: ["sunward"] });
  for (const [light, cell] of [["dim"], ["sunlight"], ["dim", "sunlight"], ["sunlight", "dim"]] as const) {
    // The pillar moves A off the requested cell (2,4). The light at the actual placement decides.
    const state = fight({ a: { hp: 0, wounded: 3, exhaustion: 1, points: 2 } }, warded, {
      alone: true,
      spells: [ward],
      board: {
        light,
        props: [{ label: "Pillar", cells: [{ x: 2, y: 4 }], health: 5, blocks: { move: true } }],
        ...(cell ? { ground: { "1,3": { light: cell } } } : {}),
      },
    });
    const saved = (cell ?? light) === "sunlight";
    const hero = who(state, "a");
    assert.deepEqual([hero.x, hero.y], [1, 3]);
    assert.equal(dyingOf(state.opening)[0]!.result, saved ? "rescued" : "dead");
    assert.equal(!!hero.defeated, !saved);
    assert.equal(pointsOf(state, "a", warded), saved ? 0 : 2);
    assert.equal(tracksOf(state, "a")[0], saved ? 0 : 4);
  }
  // B can extend the same ward to A from 30 feet away. C stands outside that radius.
  for (const standing of [false, true]) {
    const state = fight(
      { a: { hp: 0, wounded: 3, exhaustion: 1, points: 2 }, b: standing ? {} : down({ stable: true }) },
      warded,
      { spells: [spell("shield", { keepsOn: ["shelter"] })], board: { light: "sunlight" } },
    );
    assert.equal(dyingOf(state.opening)[0]!.result, standing ? "rescued" : "dead");
    assert.equal(pointsOf(state, "a", warded), standing ? 0 : 2);
  }
});

test("walking in at 0 with a condition kept on that kills spends nothing", () => {
  // Held off by the unconsciousness dying brings, or barred by it, it never takes hold.
  const asleep = { conditions: ["unconscious"] };
  const nearby = { heldOnlyIn: { allySeenWithin: 30 } };
  const ally = { id: "b", name: "B", side: "party" as const, block: foeBlock() };
  for (const [to, withering, unconscious, order] of [
    [30, {}, {}],
    [10, {}, {}],
    [30, { heldOffWhile: asleep }, {}],
    [30, {}, { conditionImmunities: ["withering"] }],
    [30, nearby, {}, "before"],
    [30, nearby, {}, "after"],
    [30, nearby, {}, "absent"],
  ] as const) {
    const withered = parsed(
      fightRules((dying, doc) => {
        heroic(dying, doc);
        doc.sheet.derived.push({ id: "strain", label: "Strain", op: "sum", of: [{ abilityScore: "con" }] });
        doc.sheet.live.conditions.push({ id: "withering", label: "Withering" });
        doc.combat.conditions.push({
          condition: "withering",
          effects: [],
          abilities: { con: { to } },
          ...withering,
        });
        Object.assign(
          doc.combat.conditions.find((one: any) => one.condition === "unconscious"),
          unconscious,
        );
        doc.combat.levels = [{ derived: "strain", at: 25, defeats: true }];
      }),
    );
    const curse = spell("curse", { keepsOn: ["withering"] });
    const state = createRulesetEncounter({
      definition: withered,
      seed: 1,
      roller: () => 10,
      combatants: [
        ...(order === "before" ? [ally] : []),
        {
          id: "a",
          name: "A",
          side: "party",
          build: rulesetSheetBuildSchema.parse({
            abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
            fields: { level: 5, ac: 10, speed: 30, hp_max: 20 },
            lists: { spells: rowsFromCatalogEntry("spells", curse).map((row) => row.row) },
          }),
          live: { pools: { hp: { value: 0 }, hero_points: { value: 2 } }, tracks: { wounded: 3 } },
          catalogs: { spells: [curse] },
        },
        ...(order === "after" ? [ally] : []),
        { id: "foe", name: "Foe", side: "enemy", block: foeBlock() },
      ],
    });
    const barred = "heldOffWhile" in withering || "conditionImmunities" in unconscious;
    const kills = to === 30 && !barred && order !== "absent";
    if (!barred) assert.ok(holds(state, "a", "withering", withered));
    assert.equal(!!who(state, "a").defeated, kills);
    assert.equal(pointsOf(state, "a", withered), kills ? 2 : 0, order);
    assert.equal(dyingOf(state.opening)[0]!.result, kills ? "dead" : "rescued");
  }
});

test("an item whose use spares wounded", () => {
  const withKit = parsed(
    fightRules((_dying, doc) => {
      doc.items = { categories: [{ id: "gear", label: "Gear" }] };
    }),
  );
  for (const [sparesWounded, wounded] of [
    [true, 1],
    [undefined, 2],
  ] as const) {
    const item = {
      category: "gear",
      use: {
        kind: "heal",
        budget: "action",
        targets: "ally",
        range: 60,
        amount: { flat: 6 },
        ...(sparesWounded ? { sparesWounded } : {}),
      },
    } as unknown as RulesetSheetItem["item"];
    const plain = { category: "gear", use: { ...item.use!, sparesWounded: undefined } } as RulesetSheetItem["item"];
    const sparing = { category: "gear", use: { ...item.use!, sparesWounded: true } } as RulesetSheetItem["item"];
    const held: Array<[string, Partial<RulesetSheetItem>]> = [
      ["itself", { item }],
      // A fake heals as what it truly is, whatever it passes for.
      ["passing for the other", { item: sparesWounded ? plain : sparing, truly: { item, name: "Balm" } }],
    ];
    for (const [what, one] of held) {
      const start = fight({ a: down({ dying: 1, wounded: 1 }) }, withKit, {
        items: [{ quantity: 1, worn: false, name: "Salve", ...one } as RulesetSheetItem],
      });
      const step = act(as(start, "b"), "Salve", "a", [], withKit);
      assert.deepEqual(tracksOf(step.state, "a"), [0, wounded, 0], what);
      assert.equal(hp(step.state, "a"), 6, what);
    }
  }
});

test("Held Ground costs no rescue, and one it lets go of is rescued unless doomed alone kills them", () => {
  const felled = hit(fight({ a: { wounded: 3, points: 2 } }, saving, { heldGround: {} }), saving);
  assert.ok(who(felled.state, "a").felled && !who(felled.state, "a").defeated);
  assert.equal(pointsOf(felled.state), 2);
  const released = rulesetReleaseHeldGround(saving, felled.state, dice(), { felled: "down" });
  assert.equal(dyingOf(released.events)[0]!.result, "rescued");
  assert.ok(who(released.state, "a").stable && !who(released.state, "a").defeated);
  assert.equal(pointsOf(released.state), 0);
  const three = parsed(
    fightRules((dying, doc) => {
      heroic(dying, doc);
      dying.diesAt = 3;
    }),
  );
  const doomed = hit(fight({ a: { doomed: 2, points: 2 } }, three, { heldGround: {} }), three);
  const worse = act(as(doomed.state, "b"), "doom", "a", [], three);
  const lost = rulesetReleaseHeldGround(three, worse.state, dice(), { felled: "down" });
  assert.ok(who(lost.state, "a").defeated);
  assert.equal(pointsOf(lost.state, "a", three), 2);
});

test("after a rescue, another blow starts dying again and the next death is real", () => {
  const once = hit(fight({ a: down({ dying: 3, wounded: 1, points: 1 }) }, saving), saving).state;
  const again = hit(as(once, "foe"), saving);
  assert.deepEqual(
    dyingOf(again.events).map((one) => [one.cause, one.from, one.to, one.result]),
    [["harmed", 0, 2, "dying"]],
  );
  const killed = crit(again.state, saving);
  assert.equal(dyingOf(killed.events)[0]!.result, "dead");
  assert.ok(who(killed.state, "a").defeated);
});

test("a rescue in a fall: what it lands on is harm of its own", () => {
  const state = fight({ a: { wounded: 2, points: 1 } }, saving);
  Object.assign(who(state, "a"), { altitude: 2, speeds: { fly: 30 } });
  const step = crit(state, saving);
  assert.deepEqual(
    dyingOf(step.events).map((one) => [one.cause, one.from, one.to, one.result]),
    [
      ["down", 0, 0, "rescued"],
      ["harmed", 0, 3, "dying"],
    ],
  );
});

test("rescued with nobody else standing, the fight is lost all the same", () => {
  const step = hit(fight({ a: { wounded: 3, points: 1 } }, saving, { alone: true }), saving);
  assert.equal(dyingOf(step.events)[0]!.result, "rescued");
  assert.deepEqual(
    of(step.events, "outcome").map((one) => one.outcome),
    ["defeat"],
  );
  assert.ok(!who(step.state, "a").defeated);
});

// ── The order ──
/** `turns` more turns begun: who began each, and the recovery checks made in it. */
const play = (start: RulesetEncounterState, turns: number, definition = rules) => {
  let state = start;
  const told: string[] = [];
  for (let turn = 0; turn < turns; turn++) {
    const step = next(state, [], definition);
    for (const event of step.events) {
      if (event.type === "turn") told.push(event.actorId);
      if (event.type === "dyingValue" && event.cause === "recovery") told.push(`${event.actorId} checks`);
    }
    state = step.state;
  }
  return { state, told };
};

test("the foe drops a, whose turn has been: a goes to just before the foe", () => {
  const { state, told } = play(hit(fight()).state, 4);
  assert.deepEqual(told, ["b", "c", "a", "a checks", "foe"]);
  assert.deepEqual(state.order, ["b", "c", "a", "foe"]);
});

test("the foe drops c, who stands just before it: the order is as it was", () => {
  const { state, told } = play(act(fight(), "smash", "c", [12]).state, 4);
  assert.deepEqual(told, ["a", "b", "c", "c checks", "foe"]);
  assert.deepEqual(state.order, ["a", "b", "c", "foe"]);
});

test("dropped before their turn this round: they check a round later, and nobody else moves", () => {
  const start = fight();
  start.order = ["foe", "a", "b", "c"];
  start.turn = 0;
  const { state, told } = play(act(start, "smash", "b", [12]).state, 5);
  assert.deepEqual(told, ["a", "c", "b", "b checks", "foe", "a"]);
  assert.deepEqual(state.order, ["b", "foe", "a", "c"]);
  assert.equal(state.round, 2);
});

test("c drops on their own turn from their own zone: they stay put, and check a round later", () => {
  const cast = act(as(fight(), "c"), "mire", { x: 14, y: 4 }).state;
  const { state, told } = play(cast, 8);
  assert.deepEqual(told, ["foe", "a", "b", "c", "foe", "a", "b", "c", "c checks"]);
  assert.deepEqual(state.order, ["a", "b", "c", "foe"]);
  // So it is where the order never moves.
  assert.deepEqual(
    play(act(as(fight({}, unmoving), "c"), "mire", { x: 14, y: 4 }, [], unmoving).state, 8, unmoving).told,
    told,
  );
});

test("two dropped in one turn keep their order, and a turn put in after it stays there", () => {
  const both = act(hit(fight()).state, "smash", "c", [12]).state;
  assert.deepEqual(play(both, 4).told, ["b", "a", "a checks", "c", "c checks", "foe"]);
  // A second turn of b's right after the foe's, taken once.
  const again = hit(fight()).state;
  again.order.splice(4, 0, "b");
  again.interjected = 4;
  const { state, told } = play(again, 5);
  assert.deepEqual(told, ["b", "b", "c", "a", "a checks", "foe"]);
  assert.deepEqual(state.order, ["b", "c", "a", "foe"]);
});

test("dropped between two turns: their own is not the next, and comes after everybody else's", () => {
  const start = fight();
  const foe = who(start, "foe");
  foe.signature = { points: 1, max: 1 };
  foe.actions.push({ ...foe.actions[0]!, id: "lash", label: "lash", signature: { cost: 1 } });
  const asked = next(as(start, "a")).state;
  assert.deepEqual(
    [asked.window?.kind, asked.window?.trigger.kind, asked.window?.waiting],
    ["signature", "between-turns", ["foe"]],
  );
  // b is next, and goes down before their turn begins.
  const lash = rulesetWindowOptions(rules, asked, "foe").find((one) => one.label === "lash")!;
  const step = applyRulesetCombatChoice(
    rules,
    asked,
    { actorId: "foe", optionId: lash.id, targetIds: ["b"], window: asked.window!.id },
    dice(12),
  );
  assert.deepEqual(tracksOf(step.state, "b"), [1, 0, 0]);
  assert.deepEqual(
    of(step.events, "turn").map((one) => one.actorId),
    ["c"],
  );
  assert.deepEqual(step.state.order, ["b", "a", "c", "foe"]);
  assert.deepEqual(play(step.state, 2).told, ["foe", "b", "b checks"]);
});

test("dropped by what a foe had readied, in an ally's turn: just before that ally's", () => {
  const readying = parsed(fightRules((_dying, doc) => (doc.combat.readying = { budget: "reaction" })));
  const start = fight({}, readying);
  const foe = who(start, "foe");
  foe.budgets.action = 1;
  const wait = rulesetCombatOptions(readying, start, "foe").find(
    (one) => one.ready?.label === "burst" && one.ready.on === "acts",
  )!;
  const waiting = applyRulesetCombatChoice(
    readying,
    start,
    { actorId: "foe", optionId: wait.id, targetIds: [] },
    dice(),
  ).state;
  const asked = act(as(waiting, "b"), "doom", "b", [], readying).state;
  assert.equal(asked.window?.trigger.kind, "readied");
  const [option] = rulesetWindowOptions(readying, asked, "foe");
  const step = applyRulesetCombatChoice(
    readying,
    asked,
    { actorId: "foe", optionId: option!.id, targetIds: ["c"], window: asked.window!.id },
    dice(8),
  );
  assert.deepEqual(of(step.events, "refused"), []);
  assert.deepEqual(tracksOf(step.state, "c"), [1, 0, 0]);
  const { state, told } = play(step.state, 4, readying);
  assert.deepEqual(told, ["foe", "a", "c", "c checks", "b"]);
  assert.deepEqual(state.order, ["a", "c", "b", "foe"]);
});

test("the number that places them goes with them, so whoever is called later is placed around it", () => {
  const start = fight();
  for (const [id, initiative] of Object.entries({ a: 20, b: 15, c: 10, foe: 5 }))
    who(start, id).initiative = initiative;
  assert.equal(who(play(hit(start).state, 1).state, "a").initiative, 5);
});

test("once c is moved before b, the turn b is ending is still the one the foe hit b in", () => {
  const wary = parsed(
    fightRules((_dying, doc) => {
      doc.combat.readying = { budget: "reaction" };
      doc.sheet.live.conditions.push({ id: "wary", label: "Wary" });
      doc.combat.conditions.push({
        condition: "wary",
        effects: [],
        modifiers: [{ to: "defense", flat: 20, afterHitBy: true }],
      });
    }),
  );
  const start = fight({ b: { conditions: ["wary"] } }, wary);
  start.order = ["b", "c", "a", "foe"];
  const foe = who(start, "foe");
  foe.budgets.action = 1;
  foe.signature = { points: 1, max: 1 };
  const smash = foe.actions[0]!;
  foe.actions.push(
    { ...smash, id: "tap", label: "tap", damage: { count: 0, sides: 0, flat: 1 } },
    { ...smash, id: "lash", label: "lash", signature: { cost: 1 } },
  );
  const wait = rulesetCombatOptions(wary, start, "foe").find(
    (one) => one.ready?.label === "tap" && one.ready.on === "acts",
  )!;
  const readied = applyRulesetCombatChoice(
    wary,
    start,
    { actorId: "foe", optionId: wait.id, targetIds: [] },
    dice(),
  ).state;
  const asked = act(next(readied, [], wary).state, "blast", "c", [], wary).state;
  assert.equal(asked.window?.trigger.kind, "readied");
  const tapped = applyRulesetCombatChoice(
    wary,
    asked,
    {
      actorId: "foe",
      optionId: rulesetWindowOptions(wary, asked, "foe")[0]!.id,
      targetIds: ["b"],
      window: asked.window!.id,
    },
    dice(12),
  );
  assert.deepEqual(of(tapped.events, "refused"), []);
  assert.deepEqual([hp(tapped.state, "b"), tracksOf(tapped.state, "c")[0]], [19, 1]);
  const ended = next(tapped.state, [], wary).state;
  assert.deepEqual(ended.order, ["c", "b", "a", "foe"]);
  assert.equal(ended.window?.trigger.kind, "between-turns");
  const lash = rulesetWindowOptions(wary, ended, "foe").find((one) => one.label === "lash")!;
  const struck = applyRulesetCombatChoice(
    wary,
    ended,
    { actorId: "foe", optionId: lash.id, targetIds: ["b"], window: ended.window!.id },
    dice(12),
  );
  assert.deepEqual(
    of(struck.events, "attack").map((one) => [one.targetId, one.defense, one.outcome]),
    [["b", 30, "miss"]],
    "a 22 against 30: wary of who hit them this turn",
  );
  assert.deepEqual(of(struck.events, "damage"), []);
});

test("a whole round from b's turn is until b's next, though c now has a turn before it", () => {
  const at = { x: 6, y: 3 };
  const reeking = act(as(fight(), "a"), "reek", at).state;
  const blowing = act(next(reeking).state, "gale", at).state;
  let state = act(blowing, "blast", "c").state;
  const told: string[] = [];
  for (let turn = 0; turn < 4; turn++) {
    const step = next(state);
    const gone = of(step.events, "zone").some((one) => one.outcome === "dispersed");
    state = step.state;
    told.push(`${state.round} ${state.order[state.turn]}${gone ? " clears" : ""}`);
  }
  assert.deepEqual(told, ["1 foe", "2 a", "2 c", "2 b clears"]);
});

test("so it is in the fight's first turn", () => {
  const start = fight();
  start.order = ["b", "c", "a", "foe"];
  start.turn = 0;
  const foe = who(start, "foe");
  foe.signature = { points: 1, max: 1 };
  foe.actions.push({ ...foe.actions[0]!, id: "lash", label: "lash", signature: { cost: 1 } });
  const ended = next(act(start, "blast", "c").state).state;
  assert.deepEqual([ended.order, ended.window?.trigger.kind], [["c", "b", "a", "foe"], "between-turns"]);
  assert.equal(rulesetTurnStamp(ended), rulesetTurnStamp(start));
});

test("every turn of a round is told apart, whoever leaves the order before it", () => {
  // a has a second turn this round, and both of them go as a is moved.
  const start = fight();
  start.order = ["a", "a", "b", "foe", "c"];
  const begun = next(as(start, "b")).state;
  const during = rulesetTurnStamp(begun);
  const struck = hit(begun).state;
  assert.equal(rulesetTurnStamp(struck), during);
  const after = next(struck).state;
  assert.deepEqual([after.order, after.order[after.turn]], [["b", "a", "foe", "c"], "c"]);
  assert.notEqual(rulesetTurnStamp(after), during);
  // Where nobody is moved, a turn is known by its place.
  const still = next(as(fight({}, unmoving), "b"), [], unmoving).state;
  assert.equal(rulesetTurnStamp(still), `1:${still.turn}`);
  assert.equal("turnId" in still, false);
});

test("without movesInitiative the order does not move", () => {
  const { state, told } = play(hit(fight({}, unmoving), unmoving).state, 4, unmoving);
  assert.deepEqual(told, ["a", "a checks", "b", "c", "foe"]);
  assert.deepEqual(state.order, ["a", "b", "c", "foe"]);
});

// ── What stays as it was ──
test("the last one standing drops: a defeat at once, and no check is rolled", () => {
  const step = hit(fight({}, rules, { alone: true }));
  assert.deepEqual(
    of(step.events, "outcome").map((one) => one.outcome),
    ["defeat"],
  );
  assert.equal(rulesetEncounterOutcome(step.state), "defeat");
  assert.deepEqual(dyingOf(next(step.state).events), []);
  // With others down already, one still dying, the last to fall ends it as well.
  const two = fight({ a: down({ dying: 1 }), b: down({ stable: true }) });
  assert.equal(rulesetEncounterOutcome(two), "ongoing");
  assert.equal(rulesetEncounterOutcome(act(two, "smash", "c", [12]).state), "defeat");
});

test("the last one standing drops, with regeneration that brings them back up: the fight goes on for them", () => {
  const mending = (regenerates: Record<string, unknown>, more: Record<string, unknown> = {}) =>
    parsed(
      fightRules((_dying, doc) => {
        doc.sheet.live.conditions.push({ id: "mending", label: "Mending" }, { id: "cursed", label: "Cursed" });
        doc.combat.conditions.push(
          { condition: "mending", effects: [], regenerates: { flat: 5, ...regenerates }, ...more },
          { condition: "cursed", effects: ["cannot-heal"] },
        );
      }),
    );
  const alone = (definition: RulesetDefinition, conditions = ["mending"], life: Live = {}) => {
    const state = fight({ a: { conditions, ...life } }, definition, { alone: true });
    who(state, "foe").actions.push({
      ...who(state, "foe").actions[0]!,
      id: "burn",
      label: "burn",
      damage: { count: 0, sides: 0, flat: 50, type: "fire" },
    } as never);
    return state;
  };
  const plain = mending({});
  const step = hit(alone(plain), plain);
  assert.deepEqual(of(step.events, "outcome"), []);
  assert.equal(rulesetEncounterOutcome(step.state), "ongoing");
  const up = next(step.state, [], plain);
  assert.deepEqual([hp(up.state, "a"), tracksOf(up.state, "a"), who(up.state, "a").down], [5, [0, 1, 0], false]);
  assert.equal(rulesetEncounterOutcome(up.state), "ongoing");
  assert.equal("regrowing" in who(up.state, "a"), false);
  // Walked in down, it is the same.
  assert.equal(rulesetEncounterOutcome(alone(plain, ["mending", "unconscious"], { hp: 0, dying: 1 })), "ongoing");
  // One that comes to nothing at its best brings nobody up.
  for (const [regenerates, outcome] of [
    [{ flat: 1, add: { const: -1 } }, "defeat"],
    [{ flat: 0, dice: "1d4", add: { const: -4 } }, "defeat"],
    [{ flat: 0, dice: "1d4", add: { const: -3 } }, "ongoing"],
  ] as const) {
    const weak = mending(regenerates);
    assert.equal(rulesetEncounterOutcome(hit(alone(weak), weak).state), outcome, JSON.stringify(regenerates));
  }
  // One that does not work at 0, or on somebody nothing heals, brings nobody up.
  const unable = mending({ notAtZero: true });
  assert.equal(rulesetEncounterOutcome(hit(alone(unable), unable).state), "defeat");
  assert.equal(rulesetEncounterOutcome(hit(alone(plain, ["mending", "cursed"]), plain).state), "defeat");
  // Nor the stable, who take no turn, nor the dead.
  assert.equal(
    rulesetEncounterOutcome(alone(plain, ["mending", "unconscious"], { hp: 0, stable: true })),
    "defeat",
    "stable",
  );
  const killed = hit(alone(plain, ["mending"], { wounded: 3 }), plain);
  assert.ok(who(killed.state, "a").defeated);
  assert.deepEqual(
    of(killed.events, "outcome").map((one) => one.outcome),
    ["defeat"],
  );
  // Stopped for a turn by the harm it names, they check instead, and it works again the turn after.
  const stopped = mending({ stoppedBy: ["fire"] });
  let state = act(alone(stopped), "burn", "a", [12], stopped).state;
  assert.equal(rulesetEncounterOutcome(state), "ongoing");
  state = next(state, [5], stopped).state;
  assert.deepEqual([hp(state, "a"), tracksOf(state, "a")[0]], [0, 2]);
  assert.equal(rulesetEncounterOutcome(state), "ongoing");
  state = next(next(state, [], stopped).state, [], stopped).state;
  assert.equal(hp(state, "a"), 5);
  // Stopped, and the check leaves them stable: nothing more will bring them up.
  const steadied = next(act(alone(stopped), "burn", "a", [12], stopped).state, [15], stopped);
  assert.ok(who(steadied.state, "a").stable);
  assert.equal(rulesetEncounterOutcome(steadied.state), "defeat");
});

test("regeneration the dark keeps off: the fight ends as the light goes, and not before", () => {
  const moonlit = (carried?: Record<string, unknown>) =>
    parsed(
      fightRules((_dying, doc) => {
        doc.combat.senses = [{ id: "darkvision", label: "Darkvision" }];
        doc.combat.sight = { darkness: { seeIn: ["darkvision"], ...(carried ? { carried } : {}) } };
        doc.sheet.live.conditions.push({ id: "mending", label: "Mending" });
        doc.combat.conditions.push({
          condition: "mending",
          effects: [],
          regenerates: { flat: 5, notIn: { light: ["dark"] } },
        });
      }),
    );
  const lying = down({ dying: 1, conditions: ["mending", "unconscious"] });
  // What round 1 begins with is already so as the fight does, whichever way it changes the light.
  const opening = (light: "dark" | "bright", becomes: "dark" | "bright") =>
    fight({ a: lying }, moonlit(), {
      alone: true,
      board: {
        light,
        events: [
          { at: "round-start", from: 1, where: { block: { x: 0, y: 0, w: 30, h: 9 } }, change: { light: becomes } },
        ],
      },
    });
  assert.equal(rulesetEncounterOutcome(opening("bright", "dark")), "defeat");
  assert.equal(rulesetEncounterOutcome(opening("dark", "bright")), "ongoing");
  // The only light is the torch of a companion the opponents hold, who puts it out.
  const torchlit = moonlit({ bright: 60, dim: 60, label: "Torch" });
  const lit = fight({ a: lying, c: down({ stable: true }) }, torchlit, { board: { light: "dark" } });
  for (const id of ["a", "c"]) who(lit, id).doused = true;
  who(lit, "b").side = "enemy";
  assert.equal(rulesetEncounterOutcome(lit), "ongoing");
  const choice = { actorId: "b", optionId: "light:carried", targetIds: [] };
  const doused = applyRulesetCombatChoice(torchlit, as(lit, "b"), choice, dice());
  assert.equal(rulesetEncounterOutcome(doused.state), "defeat");
  assert.deepEqual(
    doused.events.map((one) => one.type),
    ["switch", "outcome"],
  );
  // A fight the party walked away from is not lost as well, where what kept them in it ends with it.
  who(lit, "a").tracked.push({ condition: "mending", rounds: 5 } as never);
  const left = settleRulesetFledFight(torchlit, lit, dice());
  assert.ok(!holds(left.state, "a", "mending", torchlit) && !who(left.state, "a").regrowing);
  assert.deepEqual(of(left.events, "outcome"), []);
});

test("an opponent at 0 is out, with nothing said of dying", () => {
  const state = fight({}, rules, { foe: 1 });
  who(state, "a").actions.push({ ...who(state, "foe").actions[0]!, id: "bite", label: "bite" });
  const step = act(as(state, "a"), "bite", "foe", [12]);
  assert.ok(who(step.state, "foe").defeated && !who(step.state, "foe").dying);
  assert.equal(of(step.events, "defeated").length, 1);
  assert.deepEqual(dyingOf(step.events), []);
});

test("a 5e fight of one seed is the fight it was", () => {
  const definition = parsed(JSON.parse(fiveEText));
  const hero = (id: string, health: number) => ({
    id,
    name: id,
    side: "party" as const,
    build: rulesetSheetBuildSchema.parse({
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      fields: { level: 3, ac: 12, speed: 30, hp_max: health },
    }),
    live: {},
  });
  const block = (health: number, defense: number, own: Record<string, unknown>) =>
    ({
      health,
      defense,
      initiativeModifier: 0,
      speed: 30,
      actions: [{ budget: "action", reach: 5, ...own }],
    }) as unknown as RulesetStatBlock;
  const mend = { id: "mend", name: "mend", targets: "ally", heal: { count: 1, sides: 4, flat: 0 } };
  const smash = { id: "smash", name: "smash", toHit: 6, damage: { count: 1, sides: 8, flat: 3 } };
  let state = createRulesetEncounter({
    definition,
    seed: 8,
    combatants: [
      hero("ann", 9),
      hero("bo", 8),
      { id: "medic", name: "medic", side: "party", block: block(40, 18, mend) },
      { id: "foe", name: "foe", side: "enemy", block: block(60, 12, smash) },
    ],
  });
  const told: string[] = [];
  const tell = (events: RulesetCombatEvent[]) => {
    for (const event of events) {
      if (event.type === "turn") told.push(`turn ${event.actorId} ${event.round}`);
      else if (event.type === "attack") told.push(`attack ${event.actorId}>${event.targetId} ${event.total}`);
      else if (event.type === "damage") told.push(`damage ${event.targetId} ${event.dealt} left ${event.health}`);
      else if (event.type === "heal") told.push(`heal ${event.targetId} ${event.amount}`);
      else if (event.type === "dying")
        told.push(`dying ${event.actorId} ${event.kept} ${event.successes}/${event.failures} ${event.result}`);
      else if (event.type === "down" || event.type === "revived") told.push(`${event.type} ${event.actorId}`);
      else assert.ok(["budget", "condition", "round"].includes(event.type), event.type);
    }
  };
  for (let turn = 0; turn < 40; turn++) {
    const id = state.order[state.turn]!;
    const target =
      id === "foe"
        ? ["ann", "bo", "medic"].find((one) => !who(state, one).defeated)
        : id === "medic" && state.round % 3 === 0
          ? ["bo", "ann"].find((one) => who(state, one).down && !who(state, one).defeated)
          : undefined;
    if (target) {
      const choice = { actorId: id, optionId: id === "foe" ? "smash" : "mend", targetIds: [target] };
      const step = applyRulesetCombatChoice(definition, state, choice, rulesetCombatRoller(state.seed, state.cursor));
      tell(step.events);
      state = step.state;
    }
    const step = advanceRulesetTurn(definition, state, rulesetCombatRoller(state.seed, state.cursor));
    tell(step.events);
    state = step.state;
  }
  // Recorded before dying could be a value: failures from harm, a check failed and passed, healed, stable, dead.
  assert.deepEqual(told, [
    "turn medic 1",
    "turn foe 1",
    "attack foe>ann 11",
    "turn ann 1",
    "turn bo 2",
    "turn medic 2",
    "turn foe 2",
    "attack foe>ann 9",
    "turn ann 2",
    "turn bo 3",
    "turn medic 3",
    "turn foe 3",
    "attack foe>ann 19",
    "damage ann 7 left 2",
    "turn ann 3",
    "turn bo 4",
    "turn medic 4",
    "turn foe 4",
    "attack foe>ann 12",
    "damage ann 8 left 0",
    "down ann",
    "turn ann 4",
    "dying ann 3 0/1 failure",
    "turn bo 5",
    "turn medic 5",
    "turn foe 5",
    "attack foe>ann 21",
    "damage ann 10 left 0",
    "dying ann 0 0/2 failure",
    "turn ann 5",
    "dying ann 14 1/2 success",
    "turn bo 6",
    "turn medic 6",
    "heal ann 3",
    "revived ann",
    "turn foe 6",
    "attack foe>ann 17",
    "damage ann 7 left 0",
    "down ann",
    "turn ann 6",
    "dying ann 11 1/0 success",
    "turn bo 7",
    "turn medic 7",
    "turn foe 7",
    "attack foe>ann 11",
    "turn ann 7",
    "dying ann 18 2/0 success",
    "turn bo 8",
    "turn medic 8",
    "turn foe 8",
    "attack foe>ann 24",
    "damage ann 8 left 0",
    "dying ann 0 2/1 failure",
    "turn ann 8",
    "dying ann 18 3/1 stable",
    "turn bo 9",
    "turn medic 9",
    "heal ann 3",
    "revived ann",
    "turn foe 9",
    "attack foe>ann 13",
    "damage ann 9 left 0",
    "down ann",
    "turn ann 9",
    "dying ann 6 0/1 failure",
    "turn bo 10",
    "turn medic 10",
    "turn foe 10",
    "attack foe>ann 26",
    "damage ann 8 left 0",
    "dying ann 0 0/3 dead",
    "turn bo 11",
    "turn medic 11",
  ]);
});

await runNamedCases(cases);

console.log(
  "Ruleset dying as a value: a fixed or derived limit parses, unknown, wound, hidden and repeated tracks, an overlong limit, several dice and an unknown condition are refused; gated at 1.875; and a fight runs it from the drop to recovery or death, in turn order, with a recovery DC off the sheet, first aid on the dying, heals that spare wounded and a pool that buys a death off.",
);
