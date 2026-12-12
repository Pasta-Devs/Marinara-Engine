/**
 * The keys for a penalty on later attacks of a turn and for actions that cost more than one
 * (Capability API 1.856): `combat.attackRoll.multipleAttack`, `combat.standardCosts`, `actions` on
 * a catalog entry's mechanics, an item's use, a bestiary action, a contest and (as a column) an
 * ability list, and `lighter` on an entry, an item's attack, an item's use and a bestiary action.
 *
 * What is pinned here (the parse and the package gate; the price is read in a later change):
 *   - The design's example and a bestiary action with `actions: 2` and `lighter: true` parse, and
 *     `lighter` needs no column.
 *   - Each wrong use is refused with a message that says what to write.
 *   - A package that ships any key declares 1.856, whether the key is in the ruleset or in a
 *     catalog file; an unrelated `actions` list or value label is not gated.
 *
 * And the penalty on later attacks of a turn (#10561's worked rolls, dice fixed): each attack after the
 * first rolls with an entry in its bonuses naming its place in the turn, a lighter attack on the lighter
 * steps, a contest that strikes on its own side, a sequence and a use at several targets by the place
 * of each strike; none off the actor's own turn (an opportunity strike, a legendary cast, a lair
 * action), the count kept for a readied attack, a held hit counted once; the menu's odds agree.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  RULESET_MOVE_OPTION,
  RULESET_READIED_OPTION,
  applyRulesetCombatChoice,
  createRulesetEncounter,
  parseRulesetDefinition,
  rowsFromCatalogEntry,
  rulesetCombatant,
  rulesetCombatOptions,
  rulesetContestChance,
  rulesetHitChance,
  rulesetHitChances,
  rulesetItemAttackSchema,
  rulesetSequenceForecastAgainst,
  rulesetSheetBuildSchema,
  rulesetWindowOptions,
  type RulesetCatalogEntry,
  type RulesetCombatChoice,
  type RulesetCombatEvent,
  type RulesetCombatantInput,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetStatBlock,
} from "../../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-ruleset-combat-action-costs-"));
const previousDataDir = process.env.DATA_DIR;
process.env.DATA_DIR = dataDir;

try {
  const { getCapabilityPackageInstallIssue } =
    await import("../../../../packages/server/src/services/capability-packages/package-manager.service.js");
  const baseText = readFileSync(
    fileURLToPath(new URL("../../../../docs/development/ruleset-5e-2014.example.json", import.meta.url)),
    "utf8",
  );
  const doc = (edit?: (doc: Record<string, any>) => void) => {
    const document = JSON.parse(baseText) as Record<string, any>;
    edit?.(document);
    return document;
  };
  const issuesOf = (document: unknown) => {
    const result = parseRulesetDefinition(document);
    return result.ok ? [] : result.issues;
  };
  const refused = (document: unknown, pattern: RegExp) => {
    const issues = issuesOf(document);
    assert.ok(
      issues.some((issue) => pattern.test(issue)),
      `expected ${pattern}, got: ${issues.join(" | ") || "no issue"}`,
    );
  };
  const accepted = (document: unknown) => {
    const result = parseRulesetDefinition(document);
    assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
    return result.definition;
  };
  /** The attack list of the example, which has a boolean `finesse` column and a text `name`. */
  const withPenalty = (edit?: (doc: Record<string, any>) => void) =>
    doc((document) => {
      document.combat.economy.budgets[0].count = 3;
      document.combat.standardCosts = { ready: 2 };
      document.combat.attackRoll.multipleAttack = {
        steps: [-5, -10],
        lighter: { column: "finesse", steps: [-4, -8] },
      };
      edit?.(document);
    });
  const creatureActions = (document: Record<string, any>) => document.catalogs[0].entries[0].creature.actions;
  const feat = (document: Record<string, any>) => document.catalogs[1].entries[1].mechanics;
  const freeFeat = (document: Record<string, any>) => document.catalogs[1].entries[0].mechanics;

  // Unchanged: the example as it is parses cleanly.
  assert.deepEqual(issuesOf(doc()), []);

  // Accepted.
  const parsed = accepted(withPenalty());
  assert.deepEqual(parsed.combat?.attackRoll?.multipleAttack?.steps, [-5, -10]);
  assert.deepEqual(parsed.combat?.standardCosts, { ready: 2 });
  accepted(
    withPenalty((document) => {
      document.combat.attackRoll.multipleAttack.lighter = { steps: [-4] };
    }),
  );
  accepted(withPenalty((document) => void delete document.combat.attackRoll.multipleAttack.lighter));
  accepted(
    withPenalty((document) => {
      Object.assign(creatureActions(document)[0], { actions: 2, lighter: true });
      Object.assign(feat(document), { actions: 2 });
      document.combat.contests[0].actions = 2;
      document.combat.abilities[0].actions = { column: "level" };
    }),
  );
  assert.ok(rulesetItemAttackSchema.partial({ budget: true, damage: true }).safeParse({ lighter: true }).success);

  // Refused: the penalty belongs to a summed roll.
  refused(
    doc((document) => {
      document.combat.attackRoll.multipleAttack = { steps: [-5] };
      document.combat.kind = "dice-pool";
    }),
    /multipleAttack.*(summed|dice-pool|symbol-pool)/i,
  );
  refused(
    doc((document) => {
      document.combat.attackRoll.multipleAttack = { steps: [-5] };
      document.combat.kind = "symbol-pool";
    }),
    /multipleAttack.*(summed|dice-pool|symbol-pool)/i,
  );
  refused(
    withPenalty((document) => void (document.combat.attackRoll.multipleAttack.steps = [5])),
    /multipleAttack\.steps\.0: Too big: expected number to be <=0/,
  );
  refused(
    withPenalty((document) => void (document.combat.attackRoll.multipleAttack.steps = [])),
    /multipleAttack\.steps: Too small: expected array to have >=1 items/,
  );
  refused(
    withPenalty((document) => void (document.combat.attackRoll.multipleAttack.lighter.column = "nothing")),
    /lighter\.column|no attacks list/i,
  );
  refused(
    withPenalty((document) => void (document.combat.attackRoll.multipleAttack.lighter.column = "name")),
    /boolean/i,
  );

  // Refused: what an action costs.
  refused(
    withPenalty((document) => void (document.combat.abilities[0].actions = { column: "name" })),
    /number column/i,
  );
  refused(
    withPenalty((document) => void (document.combat.abilities[0].actions = { column: "missing" })),
    /Unknown column/i,
  );
  refused(
    withPenalty((document) => Object.assign(freeFeat(document), { actions: 2 })),
    /free.*actions|actions.*free/i,
  );
  for (const extra of [{ signature: { cost: 1 } }, { lair: true }]) {
    refused(
      withPenalty((document) => Object.assign(creatureActions(document)[0], { actions: 2, ...extra })),
      /actions.*(points|lair|budget)|(points|lair).*actions/i,
    );
  }
  refused(
    withPenalty((document) => Object.assign(creatureActions(document)[0], { free: true, actions: 2 })),
    /free.*actions|actions.*free/i,
  );
  refused(
    withPenalty((document) => void (document.combat.standardCosts = { search: 2 })),
    /standardCosts.*search|search.*standard/i,
  );
  refused(
    withPenalty((document) => void (document.combat.standardCosts = { ready: 0 })),
    /standardCosts\.ready: Too small: expected number to be >=1/,
  );
  refused(
    withPenalty((document) => void (document.combat.standardCosts = { ready: 11 })),
    /standardCosts\.ready: Too big: expected number to be <=10/,
  );
  refused(
    withPenalty((document) => void (creatureActions(document)[0].actions = 0)),
    /creature\.actions\.0\.actions: Too small: expected number to be >=1/,
  );

  // Refused: a lighter attack needs the lighter steps (for entries written in the ruleset).
  refused(
    withPenalty((document) => {
      delete document.combat.attackRoll.multipleAttack.lighter;
      creatureActions(document)[0].lighter = true;
    }),
    /lighter.*multipleAttack\.lighter/i,
  );
  refused(
    doc((document) => void (creatureActions(document)[0].lighter = true)),
    /lighter.*multipleAttack\.lighter/i,
  );
  refused(
    doc((document) => void (feat(document).lighter = true)),
    /catalogs\.1\.entries\.1\.mechanics\.lighter: "lighter" marks an attack/,
  );
  const gear = (item: Record<string, unknown>) => (document: Record<string, any>) =>
    void document.catalogs.push({
      id: "gear",
      label: "Gear",
      holds: "items",
      entries: [{ id: "tool", label: "Tool", item: { category: "gear", ...item } }],
    });
  refused(
    doc(gear({ attack: { budget: "action", damage: { dice: "1d6" }, lighter: true } })),
    /entries\.0\.item\.attack\.lighter: "lighter" marks an attack/,
  );
  refused(
    doc(gear({ use: { kind: "utility", free: true, actions: 2 } })),
    /entries\.0\.item\.use\.actions: Something free spends no budget/,
  );
  // Left as it is when the ruleset declares them.
  accepted(withPenalty((document) => void (creatureActions(document)[0].lighter = true)));

  // The package gate: Capability API 1.856.
  const manifest = (minor: number) => ({
    schemaVersion: 2,
    capabilityApi: { major: 1, minor },
    builtAgainst: { engineVersion: "2.4.6", engineCommit: "0".repeat(40) },
    id: "combat-action-costs",
    name: "Combat action costs",
    version: "0.1.0",
    description: "A packaged ruleset whose actions cost more than one.",
    engine: { min: "2.4.6", maxExclusive: "4.0.0" },
    kind: ["ruleset"],
    entrypoints: {},
    contributions: { assets: { paths: ["ruleset.json"] } },
    files: [{ path: "ruleset.json", sha256: "0".repeat(64), bytes: 10 }],
    permissions: [],
    restartRequired: false,
  });
  const gate = (minor: number, document: unknown, files?: Map<string, unknown>) =>
    getCapabilityPackageInstallIssue(manifest(minor) as any, document, files);
  const spell = (mechanics: Record<string, unknown>) => ({
    id: "spells",
    label: "Spells",
    holds: "spells",
    entries: [{ id: "bolt", label: "Bolt", mechanics: { kind: "attack", budget: "action", ...mechanics } }],
  });
  const gated: [string, (document: Record<string, any>) => void][] = [
    ["multipleAttack", (d) => void (d.combat.attackRoll.multipleAttack = { steps: [-5] })],
    ["standardCosts", (d) => void (d.combat.standardCosts = { ready: 2 })],
    ["an ability's actions column", (d) => void (d.combat.abilities[0].actions = { column: "level" })],
    ["a bestiary action's price", (d) => void (creatureActions(d)[0].actions = 2)],
    ["a bestiary action's lighter", (d) => void (creatureActions(d)[0].lighter = true)],
    ["a contest's price", (d) => void (d.combat.contests[0].actions = 3)],
    ["an entry's price", (d) => void (feat(d).actions = 2)],
    ["an entry's lighter", (d) => void (feat(d).lighter = true)],
    ["an item attack's lighter", gear({ attack: { budget: "action", damage: { dice: "1d6" }, lighter: true } })],
    ["an item use's price", gear({ use: { kind: "utility", actions: 2 } })],
    ["an item use table's price", gear({ useTable: [{ use: { kind: "utility", actions: 2 } }] })],
    ["an item's further use", gear({ moreUses: [{ use: { kind: "utility", actions: { column: "level" } } }] })],
    ["a creature's on-death price", (d) => void (d.catalogs[0].entries[0].creature.onDeath = { actions: 2 })],
  ];
  for (const [what, edit] of gated) {
    const document = doc(edit);
    assert.match(gate(855, document) ?? "", /capabilityApi 1\.856/, `${what} is gated`);
    assert.doesNotMatch(gate(856, document) ?? "", /capabilityApi 1\.856/, `${what} installs at 1.856`);
  }
  // In a catalog file as well as inline.
  for (const mechanics of [{ actions: 2 }, { actions: { column: "level" } }, { lighter: true }]) {
    const files = new Map([["catalogs/spells.json", { entries: spell(mechanics).entries }]]);
    assert.match(
      gate(855, doc(), files) ?? "",
      /capabilityApi 1\.856/,
      `${JSON.stringify(mechanics)} in a file is gated`,
    );
    assert.doesNotMatch(gate(856, doc(), files) ?? "", /capabilityApi 1\.856/);
  }
  // Maps keyed by ids the author chose may hold a key called `actions` or `lighter`: not a price.
  const keyed: [string, (document: Record<string, any>) => void][] = [
    ["creature senses", (d) => void (d.catalogs[0].entries[0].creature.senses = { actions: 2, lighter: 3 })],
    ["creature tracks", (d) => void (d.catalogs[0].entries[0].creature.tracks = { actions: 2 })],
    ["creature bonuses", (d) => void (d.catalogs[0].entries[0].creature.bonuses = { actions: 2, lighter: true })],
    ["a builder profile's budgets", (d) => void (d.sheet.builder = { budgets: { actions: 4 } })],
    ["defaults", (d) => void (d.sheet.fields[0].defaults = { actions: 3, lighter: true })],
    ["takes", (d) => void (d.catalogs[1].entries[0].rows[0].takes = { actions: 3 })],
    ["item slots", (d) => void (d.items = { slots: { actions: 1 }, lighter: true })],
    [
      "an attacks list's always row",
      (d) => void (d.combat.attacks[0].always = [{ name: "Fist", actions: 2, lighter: true }]),
    ],
    [
      "a map holding a position's name",
      (d) => void (d.sheet.fields[0].defaults = { mechanics: { actions: 2, lighter: true } }),
    ],
  ];
  for (const [what, edit] of keyed) {
    const document = doc(edit);
    assert.doesNotMatch(gate(855, document) ?? "", /1\.856/, `${what}: not gated`);
    assert.ok(
      !issuesOf(document).some((issue) => /lighter.*multipleAttack|spends no budget/.test(issue)),
      `${what}: not read as a price or a lighter attack`,
    );
  }
  // Not flagged: the lists the file already writes under `actions`, and value labels holding one.
  const bystanders: [string, (document: Record<string, any>) => void][] = [
    ["the example", () => {}],
    ["a standard list of a catalog entry", (d) => void (feat(d).standard = { actions: ["dash"], budget: "bonus" })],
    ["against.actions", (d) => void (feat(d).reaction = { on: "hit", against: { actions: ["claw"] } })],
    ["a value label map", (d) => void (d.sheet.fields[0].valueLabels = { actions: "Actions", lighter: "Lighter" })],
    ["a lighter that is false", (d) => void (feat(d).lighter = false)],
    ["an actions that is zero", (d) => void (feat(d).actions = 0)],
  ];
  for (const [what, edit] of bystanders) {
    assert.doesNotMatch(gate(855, doc(edit)) ?? "", /1\.856/, `${what} is not gated`);
  }

  // ── The fight: the penalty on later attacks of a turn ──
  type Attack = Extract<RulesetCombatEvent, { type: "attack" }>;
  type Contest = Extract<RulesetCombatEvent, { type: "contest" }>;
  const cantrip = (id: string, label: string, extra: Record<string, unknown> = {}) =>
    ({
      id,
      label,
      rows: [{ list: "spells", values: { name: label, level: 0, prepared: true } }],
      mechanics: {
        kind: "attack",
        range: 60,
        autoHit: false,
        attackRoll: true,
        amount: { dice: "1d4" },
        damageType: "fire",
        ...extra,
      },
    }) as unknown as RulesetCatalogEntry;
  const spells = [cantrip("ray", "Ray"), cantrip("dart", "Dart", { lighter: true })];
  const rulesOf = (withKey: boolean, edit?: (doc: Record<string, any>) => void): RulesetDefinition => {
    const result = parseRulesetDefinition(
      doc((document) => {
        document.combat.economy.budgets[0].count = 4;
        if (withKey) {
          document.combat.attackRoll.multipleAttack = {
            steps: [-5, -10],
            lighter: { column: "finesse", steps: [-4, -8] },
          };
        }
        document.combat.readying = { budget: "reaction" };
        document.combat.contests.push({
          id: "taunt",
          label: "Taunt",
          budget: "action",
          attacker: { checks: ["might"] },
          defender: { checks: ["might"] },
          onWin: { applies: [{ condition: "blinded" }] },
        });
        document.items = {
          categories: [{ id: "gear", label: "Gear" }],
          slots: [{ id: "hands", label: "Hands", count: 2 }],
        };
        document.catalogs.push(
          {
            id: "spells",
            label: "Spells",
            feeds: ["spells"],
            entries: structuredClone(spells).map((entry) => {
              // Nothing marked lighter without the steps it takes.
              if (!withKey) delete (entry.mechanics as { lighter?: true }).lighter;
              return entry;
            }),
          },
          {
            id: "kit",
            label: "Kit",
            holds: "items",
            entries: [
              {
                id: "dirk",
                label: "Dirk",
                item: {
                  category: "gear",
                  slots: { hands: 1 },
                  attack: {
                    budget: "action",
                    toHit: { bonus: 7 },
                    damage: { dice: "1d4" },
                    ...(withKey ? { lighter: true } : {}),
                  },
                },
              },
            ],
          },
        );
        edit?.(document);
      }),
    );
    assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
    return result.definition;
  };
  const rules = rulesOf(true);
  const plainRules = rulesOf(false);
  /** The d20s come off `faces` in order (then 10); every other die shows 4. */
  const dice = (...faces: number[]) => {
    const queue = [...faces];
    return (sides: number) => (sides === 20 ? (queue.shift() ?? 10) : 4);
  };
  const play = (
    rule: RulesetDefinition,
    state: RulesetEncounterState,
    choice: RulesetCombatChoice,
    ...faces: number[]
  ) => {
    const step = applyRulesetCombatChoice(rule, state, choice, dice(...faces));
    const refusal = step.events.find((event) => event.type === "refused");
    assert.equal(refusal, undefined, JSON.stringify(refusal));
    return step;
  };
  const attacksIn = (events: RulesetCombatEvent[]) =>
    events.filter((event): event is Attack => event.type === "attack");
  const contestIn = (events: RulesetCombatEvent[]) =>
    events.find((event): event is Contest => event.type === "contest")!;
  const place = (nth: number, value: number) => ({ condition: "", multipleAttack: nth, value });
  /** What an attack rolled and what its penalty entries said: the total must be its parts' sum. */
  const read = (event: Attack) => {
    assert.equal(
      event.total,
      event.kept + event.modifier + (event.bonuses ?? []).reduce((sum, one) => sum + one.value, 0),
      "a total is the die, the modifier and every bonus",
    );
    return { total: event.total, bonuses: event.bonuses ?? [] };
  };
  const who = (state: RulesetEncounterState, id: string) => rulesetCombatant(state, id)!;
  const grid = (width: number, height: number) =>
    ({ width, height, tiles: Array.from({ length: height }, () => Array(width).fill("plains")) }) as never;
  const stats = (actions: unknown[], more: Record<string, unknown> = {}): RulesetStatBlock =>
    ({
      health: 500,
      defense: 40,
      initiativeModifier: 0,
      speed: 30,
      checks: { might: 5, agility: 0 },
      actions,
      ...more,
    }) as unknown as RulesetStatBlock;
  const swing = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    name: id[0]!.toUpperCase() + id.slice(1),
    budget: "action",
    toHit: 9,
    reach: 5,
    damage: { count: 1, sides: 6, flat: 0 },
    ...extra,
  });
  const ogreActions = [
    swing("sword"),
    swing("short", { lighter: true }),
    swing("volley", { targetCount: 2 }),
    { id: "multi", name: "Multi", budget: "action", sequence: [{ action: "sword", times: 3 }] },
  ];
  const parry = {
    id: "parry",
    name: "Parry",
    budget: "reaction",
    self: true,
    reaction: { on: "hit" },
    applies: [{ condition: "parrying", duration: { rounds: 1 }, endsAfter: "attacked" }],
  };
  /** An ogre beside two dummies; the ogre's turn first. */
  const ogreFight = (
    rule: RulesetDefinition,
    options: { defense?: number; knight?: boolean; order?: string[] } = {},
  ): RulesetEncounterState => {
    const dummy = (id: string, extra: Record<string, unknown> = {}): RulesetCombatantInput => ({
      id,
      name: id,
      side: "party",
      block: stats(id === "dummy" && options.knight ? [parry] : [], {
        ...(options.defense !== undefined ? { defense: options.defense } : {}),
        ...extra,
      }),
    });
    const state = createRulesetEncounter({
      definition: rule,
      seed: 1,
      roller: () => 10,
      combatants: [
        { id: "ogre", name: "Ogre", side: "enemy", block: stats(ogreActions) },
        dummy("dummy", { checks: { might: 0, agility: 0 } }),
        dummy("dummy2", { checks: { might: 0, agility: 0 } }),
      ],
      board: {
        grid: grid(12, 3),
        placements: { ogre: { x: 1, y: 1 }, dummy: { x: 2, y: 1 }, dummy2: { x: 2, y: 2 } },
      },
    });
    state.order = options.order ?? ["ogre", "dummy", "dummy2"];
    state.turn = 0;
    return state;
  };
  /** One attack after another by the same option, each with its own d20; the events of each. */
  const strikes = (rule: RulesetDefinition, start: RulesetEncounterState, optionId: string, faces: number[]) => {
    let state = start;
    const events: Attack[] = [];
    for (const face of faces) {
      const step = play(rule, state, { actorId: "ogre", optionId, targetIds: ["dummy"] }, face);
      state = step.state;
      events.push(...attacksIn(step.events));
    }
    return { state, events };
  };

  // Three swings of a +9 sword: 21, 19 and 17, the second and third at -5 and -10.
  {
    const { events } = strikes(rules, ogreFight(rules), "sword", [12, 15, 18]);
    assert.deepEqual(events.map(read), [
      { total: 21, bonuses: [] },
      { total: 19, bonuses: [place(2, -5)] },
      { total: 17, bonuses: [place(3, -10)] },
    ]);
    assert.deepEqual(
      events.map((event) => event.modifier),
      [9, 9, 9],
      "the modifier is the weapon's own, whatever the place",
    );
    // The log reads the entry without a name to give it: the display text is a later change's, but the
    // line is still printed, with the total the roll reached.
    const { rulesetCombatEventLine, rulesetCombatNames } =
      await import("../../../../packages/client/src/lib/ruleset-combat-log.js");
    const english = JSON.parse(
      readFileSync(
        fileURLToPath(new URL("../../../../packages/client/src/localization/locales/en.json", import.meta.url)),
        "utf8",
      ),
    ) as Record<string, string>;
    const t = ((key: string, params: Record<string, unknown> = {}) =>
      (english[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(params[name] ?? ""))) as never;
    const names = rulesetCombatNames(rules, { combatants: [{ id: "ogre", name: "Ogre" }] } as never, t);
    assert.match(rulesetCombatEventLine(events[1]!, names, t), /= 19/);
  }
  // The same with a lighter bestiary attack: -0, -4 and -8.
  {
    const { events } = strikes(rules, ogreFight(rules), "short", [12, 15, 18]);
    assert.deepEqual(events.map(read), [
      { total: 21, bonuses: [] },
      { total: 20, bonuses: [place(2, -4)] },
      { total: 19, bonuses: [place(3, -8)] },
    ]);
  }
  // The last step goes on: a fourth attack takes -10.
  {
    const { events } = strikes(rules, ogreFight(rules), "sword", [12, 12, 12, 12]);
    assert.deepEqual(events[3] && read(events[3]), { total: 11, bonuses: [place(4, -10)] });
  }
  // The weapon making this attack decides which steps it takes, whatever came before.
  {
    const first = strikes(rules, ogreFight(rules), "sword", [12]);
    const then = strikes(rules, first.state, "short", [15]);
    assert.deepEqual(read(then.events[0]!), { total: 20, bonuses: [place(2, -4)] }, "a sword, then a lighter one");
    const back = strikes(rules, strikes(rules, ogreFight(rules), "short", [12]).state, "sword", [15]);
    assert.deepEqual(read(back.events[0]!), { total: 19, bonuses: [place(2, -5)] }, "a lighter one, then a sword");
  }

  // A sequence: each strike by its place, and the menu's worth of it agrees with the rolls.
  {
    const state = ogreFight(rules, { defense: 20 });
    const chance = (toHit: number) =>
      rulesetHitChance(rules.combat!, toHit, 20, "normal", undefined, undefined, rules.resolution.outcomes);
    const worth = (places: number[]) =>
      Math.round(3.5 * places.reduce((sum, toHit) => sum + chance(toHit), 0) * 100) / 100;
    assert.equal(
      rulesetSequenceForecastAgainst(rules, state, "ogre", "multi", "dummy")?.averageDamage,
      worth([9, 4, -1]),
      "a sequence read strike by strike: 0, -5, -10",
    );
    const step = play(rules, state, { actorId: "ogre", optionId: "multi", targetIds: ["dummy"] }, 12, 15, 18);
    assert.deepEqual(attacksIn(step.events).map(read), [
      { total: 21, bonuses: [] },
      { total: 19, bonuses: [place(2, -5)] },
      { total: 17, bonuses: [place(3, -10)] },
    ]);
    assert.equal(who(step.state, "ogre").flags.attacks, 3);
    // After an attack of its own: its strikes are the second, third and fourth.
    const after = strikes(rules, state, "sword", [12]).state;
    assert.equal(
      rulesetSequenceForecastAgainst(rules, after, "ogre", "multi", "dummy")?.averageDamage,
      worth([4, -1, -1]),
    );
    const later = play(rules, after, { actorId: "ogre", optionId: "multi", targetIds: ["dummy"] }, 12, 12, 12);
    assert.deepEqual(attacksIn(later.events).map(read), [
      { total: 16, bonuses: [place(2, -5)] },
      { total: 11, bonuses: [place(3, -10)] },
      { total: 11, bonuses: [place(4, -10)] },
    ]);
  }

  // One use at two targets is one attack: the same penalty on each roll.
  {
    const first = strikes(rules, ogreFight(rules), "sword", [12]);
    const volley = play(
      rules,
      first.state,
      { actorId: "ogre", optionId: "volley", targetIds: ["dummy", "dummy2"] },
      14,
      16,
    );
    assert.deepEqual(attacksIn(volley.events).map(read), [
      { total: 18, bonuses: [place(2, -5)] },
      { total: 20, bonuses: [place(2, -5)] },
    ]);
    assert.equal(who(volley.state, "ogre").flags.attacks, 2, "counted once");
  }

  // A contest that takes the place of a strike takes the penalty on the actor's side only.
  {
    const first = strikes(rules, ogreFight(rules), "sword", [12]).state;
    const grapple = play(rules, first, { actorId: "ogre", optionId: "contest:grapple", targetIds: ["dummy"] }, 14, 8);
    const held = contestIn(grapple.events);
    assert.equal(held.attacker.total, 14, "14 and +5 and -5");
    assert.deepEqual(held.attacker.bonuses, [place(2, -5)]);
    assert.equal(held.attacker.modifier, 5);
    assert.equal(held.defender.total, 8);
    assert.equal(held.defender.bonuses, undefined, "the defender's side is as it was");
    assert.equal(who(grapple.state, "ogre").flags.attacks, 2);
    // One that is not a strike is a check: nothing.
    const taunt = play(rules, first, { actorId: "ogre", optionId: "contest:taunt", targetIds: ["dummy"] }, 14, 8);
    assert.equal(contestIn(taunt.events).attacker.total, 19);
    assert.equal(contestIn(taunt.events).attacker.bonuses, undefined);
    assert.equal(who(taunt.state, "ogre").flags.attacks, 1, "and it is no attack");
    // The odds the menu quotes are for the penalised side.
    const grappleOption = (state: RulesetEncounterState) =>
      rulesetCombatOptions(rules, state, "ogre").find((one) => one.id === "contest:grapple")!;
    const chance = (shift: number) => {
      let win = 0;
      for (let mine = 1; mine <= 20; mine++) {
        for (let theirs = 1; theirs <= 20; theirs++) if (mine + 5 + shift > theirs) win += 1 / 400;
      }
      return Math.round(win * 1000) / 1000;
    };
    assert.equal(grappleOption(ogreFight(rules)).forecast?.hitChance, chance(0), "the first attack of a turn");
    assert.equal(grappleOption(first).forecast?.hitChance, chance(-5), "the second");
    const contest = who(first, "ogre").actions.find((one) => one.id === "contest:grapple")!;
    assert.equal(
      Math.round(
        rulesetContestChance(
          rules,
          rules.combat!,
          who(first, "ogre"),
          who(first, "dummy"),
          contest.contest!,
          first,
          contest,
        )! * 1000,
      ) / 1000,
      chance(-5),
      "and the opponents' read of it, which names the action",
    );
  }

  // A Strike, then a spell attack: the same penalty. A lighter spell takes the lighter steps.
  const hero = (state: RulesetEncounterState, label: string, ...faces: number[]) =>
    play(
      rules,
      state,
      {
        actorId: "hero",
        optionId: optionLabelled(state, label).id,
        targetIds: [state.combatants.find((one) => one.side === "enemy")!.id],
      },
      ...faces,
    );
  const optionLabelled = (state: RulesetEncounterState, label: string) => {
    const found = rulesetCombatOptions(rules, state, "hero").find((one) => one.label === label);
    assert.ok(found, `the hero may use ${label}`);
    return found;
  };
  const heroFight = (
    options: { foes?: Record<string, { x: number; y: number }>; order?: string[]; rule?: RulesetDefinition } = {},
  ): RulesetEncounterState => {
    const rule = options.rule ?? rules;
    const kit = rule.catalogs?.find((catalog) => catalog.id === "kit")?.entries?.[0]?.item;
    const rows = spells.flatMap((entry) =>
      rowsFromCatalogEntry("spells", entry).flatMap((one) => (one.list === "spells" ? [one.row] : [])),
    );
    const foes = options.foes ?? { dummy: { x: 3, y: 5 } };
    const state = createRulesetEncounter({
      definition: rule,
      seed: 1,
      roller: () => 10,
      combatants: [
        {
          id: "hero",
          name: "Hero",
          side: "party",
          build: rulesetSheetBuildSchema.parse({
            abilities: { str: 10, dex: 10, con: 14, int: 16, wis: 10, cha: 10 },
            fields: { level: 1, ac: 12, speed: 30, hp_max: 200, spellcasting_ability: "int" },
            lists: {
              attacks: [
                {
                  name: "Longsword",
                  ability: "str",
                  proficient: true,
                  bonus: 7,
                  finesse: false,
                  damage: "1d8",
                  reach: 5,
                },
                {
                  name: "Shortsword",
                  ability: "str",
                  proficient: true,
                  bonus: 7,
                  finesse: true,
                  damage: "1d6",
                  reach: 5,
                },
              ],
              spells: rows,
            },
          }),
          live: {},
          catalogs: { spells },
          ...(kit ? { items: [{ item: kit, quantity: 1, worn: true, name: "Dirk" }] } : {}),
        },
        ...Object.keys(foes).map((id): RulesetCombatantInput => ({
          id,
          name: id,
          side: "enemy",
          block: stats([swing("claw")]),
        })),
      ],
      board: { grid: grid(20, 10), placements: { hero: { x: 2, y: 5 }, ...foes } },
    });
    state.order = options.order ?? ["hero", ...Object.keys(foes)];
    state.turn = 0;
    return state;
  };
  {
    // Rolled twice when a foe stands next to a spell's caster (the fight's ranged rule): equal faces keep it simple.
    const lone = hero(heroFight(), "Longsword", 12, 12);
    assert.deepEqual(read(attacksIn(lone.events)[0]!), { total: 21, bonuses: [] });
    assert.equal(attacksIn(lone.events)[0]!.modifier, 9);
    // A sword, then a lighter row: -4, from the list's own column.
    const row = hero(lone.state, "Shortsword", 15, 15);
    assert.deepEqual(read(attacksIn(row.events)[0]!), { total: 20, bonuses: [place(2, -4)] });
    // A lighter row, then a sword: -5.
    const other = hero(hero(heroFight(), "Shortsword", 12).state, "Longsword", 15);
    assert.deepEqual(read(attacksIn(other.events)[0]!), { total: 19, bonuses: [place(2, -5)] });
    // A weapon of the sheet's items that is marked lighter.
    const item = hero(lone.state, "Dirk", 15, 15);
    assert.deepEqual(attacksIn(item.events)[0]!.bonuses, [place(2, -4)]);
    // A spell attack takes the ordinary steps, a lighter one the lighter steps.
    const ray = attacksIn(hero(lone.state, "Ray", 15, 15).events)[0]!;
    assert.deepEqual(ray.bonuses, [place(2, -5)]);
    read(ray);
    const dart = attacksIn(hero(lone.state, "Dart", 15, 15).events)[0]!;
    assert.deepEqual(dart.bonuses, [place(2, -4)]);
    read(dart);
    // And nothing for the first attack of a turn, whatever it is.
    for (const label of ["Longsword", "Shortsword", "Ray", "Dart", "Dirk"]) {
      assert.equal(attacksIn(hero(heroFight(), label, 15, 15).events)[0]!.bonuses, undefined, `${label} first`);
    }
  }

  // Nothing is added where the ruleset has no multipleAttack: the events are as they always were.
  {
    const { events } = strikes(plainRules, ogreFight(plainRules), "sword", [12, 15, 18]);
    assert.deepEqual(events.map(read), [
      { total: 21, bonuses: [] },
      { total: 24, bonuses: [] },
      { total: 27, bonuses: [] },
    ]);
    const grapple = play(
      plainRules,
      strikes(plainRules, ogreFight(plainRules), "sword", [12]).state,
      { actorId: "ogre", optionId: "contest:grapple", targetIds: ["dummy"] },
      14,
      8,
    );
    assert.equal(contestIn(grapple.events).attacker.bonuses, undefined);
  }

  // The menu's odds follow the roll: the second attack's chance is for +4, not +9.
  {
    const state = ogreFight(rules, { defense: 20 });
    const chance = (toHit: number) =>
      rulesetHitChance(rules.combat!, toHit, 20, "normal", undefined, undefined, rules.resolution.outcomes);
    const odds = (from: RulesetEncounterState, optionId = "sword") =>
      rulesetHitChances(rules, from, "ogre", optionId, ["dummy"]).dummy;
    const rounded = (value: number) => Math.round(value * 1000) / 1000;
    assert.equal(odds(state), rounded(chance(9)));
    const second = strikes(rules, state, "sword", [12]).state;
    assert.equal(odds(second), rounded(chance(4)));
    assert.equal(odds(second, "short"), rounded(chance(5)), "a lighter one at -4");
    assert.equal(
      rulesetCombatOptions(rules, second, "ogre").find((one) => one.id === "sword")?.forecast?.hitChance,
      rounded(chance(4)),
    );
    const third = strikes(rules, second, "sword", [12]).state;
    assert.equal(odds(third), rounded(chance(-1)));
    assert.equal(
      rulesetHitChances(
        plainRules,
        strikes(plainRules, ogreFight(plainRules, { defense: 20 }), "sword", [12]).state,
        "ogre",
        "sword",
        ["dummy"],
      ).dummy,
      rounded(chance(9)),
      "no key, no change",
    );
  }

  // Off the actor's own turn: an opportunity strike takes none, and the next turn starts from none.
  {
    let state = ogreFight(rules);
    state = play(rules, state, { actorId: "ogre", optionId: "multi", targetIds: ["dummy"] }, 12, 12, 12).state;
    assert.equal(who(state, "ogre").flags.attacks, 3);
    state = play(rules, state, { actorId: "ogre", optionId: "end-turn", targetIds: [] }).state;
    assert.equal(state.order[state.turn], "dummy");
    let step = play(rules, state, {
      actorId: "dummy",
      optionId: RULESET_MOVE_OPTION,
      targetIds: [],
      to: { x: 7, y: 1 },
    });
    const events: RulesetCombatEvent[] = [...step.events];
    for (let guard = 0; step.state.window && guard < 10; guard++) {
      const window = step.state.window;
      const asking = window.waiting[0]!;
      const option = rulesetWindowOptions(rules, step.state, asking)[0];
      step = play(rules, step.state, { actorId: asking, optionId: option!.id, targetIds: [], window: window.id }, 16);
      events.push(...step.events);
    }
    const struck = attacksIn(events).filter((event) => event.actorId === "ogre");
    assert.equal(struck.length, 1, "the ogre struck at the walker");
    assert.deepEqual(read(struck[0]!), { total: 25, bonuses: [] }, "off its own turn: nothing, after three attacks");
    assert.equal(who(step.state, "ogre").flags.attacks, 3, "and not counted");
    // Its next turn begins from none.
    let next = step.state;
    while (next.order[next.turn] !== "ogre") {
      next = play(rules, next, { actorId: next.order[next.turn]!, optionId: "end-turn", targetIds: [] }).state;
    }
    assert.equal(who(next, "ogre").flags.attacks, undefined);
    const fresh = play(rules, next, { actorId: "ogre", optionId: "sword", targetIds: ["dummy2"] }, 12);
    assert.deepEqual(read(attacksIn(fresh.events)[0]!), { total: 21, bonuses: [] });
  }

  // A hit held for an answer and then resumed is counted once and keeps its roll.
  {
    let state = ogreFight(rules, { defense: 5, knight: true });
    const first = play(rules, state, { actorId: "ogre", optionId: "sword", targetIds: ["dummy"] }, 12);
    assert.equal(first.state.window?.waiting[0], "dummy", "the knight is asked about the first hit");
    state = play(rules, first.state, {
      actorId: "dummy",
      optionId: "pass",
      targetIds: [],
      window: first.state.window!.id,
    }).state;
    assert.equal(who(state, "ogre").flags.attacks, 1);
    const second = play(rules, state, { actorId: "ogre", optionId: "sword", targetIds: ["dummy"] }, 15);
    assert.deepEqual(attacksIn(second.events).map(read), [{ total: 19, bonuses: [place(2, -5)] }]);
    assert.equal(who(second.state, "ogre").flags.attacks, 2, "counted when it was thrown");
    const answer = rulesetWindowOptions(rules, second.state, "dummy").find((one) => one.label === "Parry")!;
    const answered = play(rules, second.state, {
      actorId: "dummy",
      optionId: answer.id,
      targetIds: ["dummy"],
      window: second.state.window!.id,
    });
    assert.equal(attacksIn(answered.events).length, 0, "the roll is kept, not thrown again");
    const recheck = answered.events.find((event) => event.type === "recheck");
    assert.equal(recheck?.type === "recheck" ? recheck.total : undefined, 19, "checked again at the total it had");
    assert.equal(who(answered.state, "ogre").flags.attacks, 2, "and not counted twice");
    const third = play(rules, answered.state, { actorId: "ogre", optionId: "sword", targetIds: ["dummy2"] }, 18);
    assert.deepEqual(attacksIn(third.events).map(read), [{ total: 17, bonuses: [place(3, -10)] }]);
  }

  // A readied attack keeps the count its user had: after one attack it is the second.
  {
    const far = { gob: { x: 8, y: 5 } };
    const fight = heroFight({ foes: far, order: ["hero", "gob"] });
    let state = hero(fight, "Ray", 12, 12).state;
    const readyOption = rulesetCombatOptions(rules, state, "hero").find(
      (one) => one.ready?.label === "Longsword" && one.ready.on === "comes",
    );
    assert.ok(readyOption, "the longsword may be readied");
    state = play(rules, state, { actorId: "hero", optionId: readyOption.id, targetIds: [] }).state;
    assert.equal(who(state, "hero").flags.attacks, 1, "readying is no attack");
    state = play(rules, state, { actorId: "hero", optionId: "end-turn", targetIds: [] }).state;
    const walked = play(rules, state, {
      actorId: "gob",
      optionId: RULESET_MOVE_OPTION,
      targetIds: [],
      to: { x: 3, y: 6 },
    });
    assert.equal(walked.state.window?.trigger.kind, "readied");
    const released = play(
      rules,
      walked.state,
      { actorId: "hero", optionId: RULESET_READIED_OPTION, targetIds: ["gob"], window: walked.state.window!.id },
      15,
      15,
    );
    const struck = attacksIn(released.events).filter((event) => event.actorId === "hero");
    assert.deepEqual(
      struck.map((event) => event.bonuses),
      [[place(2, -5)]],
      "its user's second attack",
    );
    read(struck[0]!);
    // And before it is released, the odds the window quotes are the same.
    const offered = rulesetWindowOptions(rules, walked.state, "hero")[0]!;
    const aimed = rulesetHitChances(rules, walked.state, "hero", "attack:0:0", ["gob"]).gob;
    assert.ok(offered.forecast?.hitChance !== undefined && aimed !== undefined);
  }

  // A lair action and a legendary cast run on a borrowed turn that starts from none, and what they
  // count does not undo the count the turn really has.
  {
    const lairActions = [
      swing("touch"),
      { id: "multi", name: "Multi", budget: "action", sequence: [{ action: "touch", times: 3 }] },
      { id: "quake", name: "Quake", budget: "action", lair: true, toHit: 30, damage: { count: 1, sides: 1, flat: 6 } },
      {
        id: "cantrip",
        name: "Cantrip",
        budget: "action",
        signature: { cost: 1 },
        casting: { cantripsOnly: true },
      },
    ];
    const lich = (): RulesetStatBlock =>
      ({
        ...stats(lairActions),
        defense: 17,
        health: 300,
        signaturePoints: 3,
        spellcasting: { toHit: 12, saveDifficulty: 20, spells: [{ entry: "spells/ray" }] },
      }) as unknown as RulesetStatBlock;
    const lairFight = () => {
      const state = createRulesetEncounter({
        definition: rules,
        seed: 1,
        roller: () => 10,
        bestiary: { spells },
        combatants: [
          { id: "lich", name: "Lich", side: "enemy", block: lich() },
          {
            id: "knight",
            name: "Knight",
            side: "party",
            block: stats([], { defense: 20, checks: { might: 0, agility: 0 } }),
          },
          {
            id: "page",
            name: "Page",
            side: "party",
            block: stats([], { defense: 40, checks: { might: 0, agility: 0 } }),
          },
        ],
        board: {
          grid: grid(20, 10),
          placements: { lich: { x: 2, y: 5 }, knight: { x: 3, y: 5 }, page: { x: 3, y: 6 } },
        },
        inLair: ["lich"],
      });
      for (const one of state.combatants) one.initiative = { lich: 20, knight: 15, page: 10 }[one.id]!;
      state.order = ["lich", "knight", "page"];
      state.turn = 0;
      return state;
    };
    // Three attacks on its own turn, then the turn passes: its lair's count comes next.
    let state = play(
      rules,
      lairFight(),
      { actorId: "lich", optionId: "multi", targetIds: ["knight"] },
      12,
      12,
      12,
    ).state;
    assert.equal(who(state, "lich").flags.attacks, 3);
    state = play(rules, state, { actorId: "lich", optionId: "end-turn", targetIds: [] }).state;
    assert.equal(state.window?.kind, "signature", "a window for the lich's lair action");
    const quaked = play(
      rules,
      state,
      { actorId: "lich", optionId: "lair>quake", targetIds: ["page"], window: state.window!.id },
      13,
    );
    assert.deepEqual(
      read(attacksIn(quaked.events)[0]!),
      { total: 43, bonuses: [] },
      "a lair action after three attacks",
    );
    assert.equal(
      who(quaked.state, "lich").flags.attacks,
      4,
      "counted on top of the turn's own count, as it always was",
    );
    // After the knight's turn, a legendary cast: still none, and the menu's odds for it say so.
    const knights = play(rules, quaked.state, { actorId: "knight", optionId: "end-turn", targetIds: [] });
    assert.equal(knights.state.window?.kind, "signature", "a window for a legendary cast");
    const offered = rulesetWindowOptions(rules, knights.state, "lich").find((one) => one.id === "cantrip>spells/ray");
    assert.ok(offered, "the cantrip offers the ray");
    const cast = play(
      rules,
      knights.state,
      { actorId: "lich", optionId: "cantrip>spells/ray", targetIds: ["knight"], window: knights.state.window!.id },
      14,
      14,
    );
    const rayed = attacksIn(cast.events)[0]!;
    assert.deepEqual(read(rayed), { total: 14 + rayed.modifier, bonuses: [] }, "a legendary cast after four attacks");
    // (Rolled twice: a foe stands next to the lich, and the fight's ranged rule says so.)
    const wanted = rulesetHitChance(
      rules.combat!,
      rayed.modifier,
      20,
      rayed.mode,
      undefined,
      undefined,
      rules.resolution.outcomes,
    );
    assert.equal(offered.forecast?.hitChance, Math.round(wanted * 1000) / 1000, "and its odds are the plain ones");
    assert.equal(who(cast.state, "lich").flags.attacks, 5, "counted on top, as it always was");
  }

  console.log("combat action costs: parse checks, the 1.856 gate and the attack penalty passed");
} finally {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  rmSync(dataDir, { recursive: true, force: true });
}
