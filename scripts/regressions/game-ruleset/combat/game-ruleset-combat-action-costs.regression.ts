/**
 * The keys for a penalty on later attacks of a turn and for actions that cost more than one
 * (Capability API 1.856): `combat.attackRoll.multipleAttack`, `combat.standardCosts`, `actions` on
 * a catalog entry's mechanics, an item's use, a bestiary action, a contest and (as a column) an
 * ability list, and `lighter` on an entry, an item's attack, an item's use and a bestiary action.
 *
 * What is pinned here for the parse and the package gate:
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
 *
 * And what an action costs (#10563): its whole price out of one budget, its own or a grant's; the entry's
 * own number before its row's column; a standard action by `standardCosts`; only what costs one readied;
 * strikes one spend bought, a sequence and the halves of a pair paid for once; a delayed or drawn-out cast
 * paying each time it pays; a reaction, an altered use, a lent strike and a cast bought with points; the
 * menu and the rules agreeing; a saved fight and a ruleset without the keys costing one throughout.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  RULESET_DISMOUNT_OPTION,
  RULESET_FLY_UP_OPTION,
  RULESET_MOVE_OPTION,
  RULESET_PASS_OPTION,
  RULESET_STAND_OPTION,
  rulesetReachableCells,
  RULESET_READIED_OPTION,
  applyRulesetCombatChoice,
  createRulesetEncounter,
  parseRulesetCatalogFile,
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  rulesetOpenLairWindow,
  readRulesetInventedItems,
  rowsFromCatalogEntry,
  rulesetCombatant,
  refreshRulesetMovement,
  rulesetCanWalk,
  rulesetCombatOptions,
  rulesetContestChance,
  rulesetMovementCostBudget,
  rulesetMovementPurchase,
  rulesetMovementPurchasesAffordable,
  rulesetWithPurchasedMovement,
  rulesetHitChance,
  rulesetHitChances,
  rulesetItemAttackSchema,
  rulesetSequenceForecastAgainst,
  rulesetSheetBuildSchema,
  rulesetStatBlockFromCreature,
  rulesetUnpricedLegendary,
  rulesetWindowOptions,
  type RulesetCatalogEntry,
  type RulesetCombatChoice,
  type RulesetCombatEvent,
  type RulesetCombatantInput,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetStatBlock,
} from "../../../../packages/shared/src/index.js";
import { rulesetSyncSpeeds } from "../../../../packages/shared/src/features/ruleset-combat/encounter.js";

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
      Object.assign(feat(document), { actions: 2, gives: [{ budget: "bonus", count: 1 }] });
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
  // A rider is never used by itself, so it has no price and takes no step.
  for (const extra of [{ actions: 2 }, { lighter: true }]) {
    refused(
      withPenalty((document) => {
        const entry = feat(document);
        for (const key of Object.keys(entry)) delete entry[key];
        Object.assign(entry, {
          kind: "rider",
          rider: { on: "hit", oncePer: "turn", amount: { dice: "1d6" } },
          ...extra,
        });
      }),
      new RegExp(Object.keys(extra)[0]!),
    );
  }
  // An entry that only lets its holder take standard actions or hide is never taken, so it has no price. One
  // that does something as well has.
  const permit = { standard: { actions: ["dash"], budget: "bonus" } };
  for (const only of [permit, { hiding: { behindLarger: true } }]) {
    const entry = (extra: Record<string, unknown>) =>
      withPenalty((document) => {
        const mechanics = feat(document);
        for (const key of Object.keys(mechanics)) delete mechanics[key];
        Object.assign(mechanics, { kind: "utility", ...only, ...extra });
      });
    // The example does not hide for real, which is all else that may be wrong with the second.
    const unpriced = (document: unknown) => !issuesOf(document).some((issue) => /mechanics\.actions/.test(issue));
    assert.ok(unpriced(entry({})));
    refused(entry({ actions: 2 }), /mechanics\.actions: An entry that only lets its holder/);
    refused(entry({ actions: 2, applies: [] }), /mechanics\.actions: An entry that only lets its holder/);
    for (const does of [
      { gives: [{ budget: "bonus", count: 1 }] },
      { kind: "heal", healsAll: true },
      { rescue: { roll: "saves", by: "success", budget: "reaction" } },
    ]) {
      assert.ok(unpriced(entry({ actions: 2, ...does })), JSON.stringify(does));
    }
  }
  // A rescue is spent by itself: without a budget of its own nothing would pay its price.
  {
    const saving = (extra: Record<string, unknown>, rescue: Record<string, unknown> = {}) =>
      withPenalty((document) => {
        const mechanics = feat(document);
        for (const key of Object.keys(mechanics)) delete mechanics[key];
        Object.assign(mechanics, { kind: "utility", rescue: { roll: "saves", by: "success", ...rescue }, ...extra });
      });
    const unpaid = /\.actions: A rescue that names no "budget" spends none/;
    refused(saving({ actions: 2 }), unpaid);
    refused(saving({ actions: 2, ...permit }), unpaid);
    accepted(saving({}));
    accepted(saving({ actions: 2 }, { budget: "reaction" }));
    refused(doc(gear({ use: { kind: "utility", actions: 2, rescue: { roll: "saves", by: "success" } } })), unpaid);
  }
  const nimble = (extra: Record<string, unknown>) =>
    withPenalty(
      (document) =>
        void creatureActions(document).push({
          id: "nimble",
          name: "Nimble",
          budget: "bonus",
          standard: { actions: ["dash"] },
          ...extra,
        }),
    );
  assert.deepEqual(issuesOf(nimble({})), []);
  refused(nimble({ actions: 2 }), /creature\.actions\.\d+\.actions: An entry that only lets its holder/);
  // An item read by itself, as a saved invented one is, is held to the same.
  {
    const saved = [
      {
        id: "dirk",
        name: "Dirk",
        item: {
          category: "gear",
          slots: { hands: 1 },
          attack: { budget: "action", damage: { dice: "1d6" }, lighter: true },
        },
      },
    ];
    const withGear = (make: typeof doc) =>
      accepted(
        make((document) => {
          document.items = {
            categories: [{ id: "gear", label: "Gear" }],
            slots: [{ id: "hands", label: "Hands", count: 2 }],
          };
        }),
      );
    assert.deepEqual(
      readRulesetInventedItems(withGear(withPenalty), saved).map((one) => one.id),
      ["dirk"],
    );
    assert.deepEqual(readRulesetInventedItems(withGear(doc), saved), [], "no lighter steps to take");
  }
  // Said once for an entry in the ruleset, and said of a catalog file's entries too.
  {
    const marked: [string, Record<string, unknown>, string][] = [
      [
        "rows",
        { rows: [{ list: "features", values: { name: "Nimble" } }], mechanics: { kind: "attack", lighter: true } },
        "mechanics",
      ],
      [
        "items",
        {
          item: {
            category: "gear",
            slots: { hands: 1 },
            attack: { budget: "action", damage: { dice: "1d6" }, lighter: true },
          },
        },
        "item.attack",
      ],
      ["items", { item: { category: "gear", use: { kind: "attack", budget: "action", lighter: true } } }, "item.use"],
      [
        "items",
        {
          item: {
            category: "gear",
            use: { kind: "attack", budget: "action" },
            moreUses: [{ label: "Jab", use: { kind: "attack", budget: "action", lighter: true } }],
          },
        },
        "item.moreUses.0.use",
      ],
      ["creatures", {}, "creature.actions.0"],
    ];
    for (const [holds, body, where] of marked) {
      const entryOf = (document: Record<string, any>) => {
        const entry = { id: "nimble", label: "Nimble", ...structuredClone(body) } as Record<string, any>;
        if (holds === "creatures") {
          entry.creature = structuredClone(document.catalogs[0].entries[0].creature);
          entry.creature.actions[0].lighter = true;
        }
        return entry;
      };
      const withCatalog = (stepped: boolean, inline: boolean) =>
        (stepped ? withPenalty : doc)((document) => {
          document.items = {
            categories: [{ id: "gear", label: "Gear" }],
            slots: [{ id: "hands", label: "Hands", count: 2 }],
          };
          document.catalogs.push({
            id: "extra",
            label: "Extra",
            holds,
            ...(holds === "rows" ? { feeds: ["features"] } : {}),
            ...(inline ? { entries: [entryOf(document)] } : { asset: "catalogs/extra.json" }),
          });
        });
      const file = { schemaVersion: 1, catalog: "extra", entries: [entryOf(doc())] };
      const readFile = (stepped: boolean) => {
        const result = parseRulesetCatalogFile(accepted(withCatalog(stepped, false)), "extra", file);
        return result.ok ? [] : result.issues;
      };
      const about = (issues: string[]) => issues.filter((issue) => /"lighter" marks an attack/.test(issue));
      assert.deepEqual(readFile(true), [], `${where}: a file is read when the ruleset writes the steps`);
      assert.equal(about(readFile(false)).length, 1, `${where}: refused in a catalog file`);
      assert.ok(about(readFile(false))[0]!.startsWith(`entries.0.${where}.lighter: `), about(readFile(false))[0]);
      assert.equal(about(issuesOf(withCatalog(false, true))).length, 1, `${where}: said once when written inline`);
    }
  }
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
    assert.equal(gate(856, document), null, `${what} installs at 1.856`);
  }
  // In a catalog file as well as inline.
  for (const mechanics of [{ actions: 2 }, { actions: { column: "level" } }, { lighter: true }]) {
    const file = { schemaVersion: 1, catalog: "spells", entries: spell(mechanics).entries };
    const files = new Map([["catalogs/spells.json", file]]);
    assert.match(
      gate(855, doc(), files) ?? "",
      /capabilityApi 1\.856/,
      `${JSON.stringify(mechanics)} in a file is gated`,
    );
    assert.equal(gate(856, doc(), files), null, `${JSON.stringify(mechanics)} in a file installs at 1.856`);
  }
  // And in one the package ships properly: named by the ruleset, listed in the manifest and valid.
  {
    const path = "catalogs/spells.json";
    const document = doc(
      (d) => void d.catalogs.push({ id: "spells", label: "Spells", feeds: ["spells"], asset: path }),
    );
    const rows = [{ list: "spells", values: { name: "Bolt", level: 0 } }];
    const entries = spell({ actions: 2, amount: { dice: "1d6" }, damageType: "fire" }).entries;
    const file = { schemaVersion: 1, catalog: "spells", entries: entries.map((entry) => ({ ...entry, rows })) };
    const read = parseRulesetCatalogFile(accepted(document), "spells", file);
    assert.ok(read.ok, read.ok ? "" : read.issues.join("; "));
    const shipped = (minor: number) => {
      const base = manifest(minor);
      return {
        ...base,
        contributions: { assets: { paths: [...base.contributions.assets.paths, path] } },
        files: [...base.files, { path, sha256: "0".repeat(64), bytes: 10 }],
      };
    };
    const issue = (minor: number) =>
      getCapabilityPackageInstallIssue(shipped(minor) as any, document, new Map([[path, file]]));
    assert.match(issue(855) ?? "", /capabilityApi 1\.856/, "a shipped catalog file is gated");
    assert.equal(issue(856), null, "a shipped catalog file installs at 1.856");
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
  const spells = [
    cantrip("ray", "Ray"),
    cantrip("dart", "Dart", { lighter: true }),
    cantrip("lance", "Lance", { castingRounds: 2 }),
  ];
  const whirlEntries = [
    {
      id: "whirlwind",
      label: "Whirlwind",
      rows: [{ list: "features", values: { name: "Whirlwind" } }],
      mechanics: { kind: "utility", strikesWith: "melee", area: { shape: "burst", size: 5, around: true } },
    },
    {
      id: "tide",
      label: "Tide",
      rows: [{ list: "features", values: { name: "Tide" } }],
      mechanics: {
        kind: "utility",
        budget: "reaction",
        targets: "any",
        reaction: { on: "attacked", missed: true, blow: "melee", at: "chosen" },
        redirects: true,
      },
    },
  ] as unknown as RulesetCatalogEntry[];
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
        document.sheet.live.conditions.push({ id: "slowed", label: "Slowed" });
        document.combat.conditions.push({
          condition: "slowed",
          delays: { catalogs: ["spells"], budget: "action", chance: { sides: 20, atLeast: 11 } },
        });
        document.combat.contests.push({
          id: "taunt",
          label: "Taunt",
          budget: "action",
          attacker: { checks: ["might"] },
          defender: { checks: ["might"] },
          onWin: { applies: [{ condition: "blinded" }] },
        });
        document.catalogs.push({ id: "whirls", label: "Whirls", feeds: ["features"], entries: whirlEntries });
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
    options: {
      defense?: number;
      knight?: boolean;
      order?: string[];
      /** More for the ogre, and what it defends with. */
      ogre?: { actions?: unknown[]; defense?: number };
      /** What the first dummy can do instead of nothing (or the parry). */
      dummyActions?: unknown[];
    } = {},
  ): RulesetEncounterState => {
    const dummy = (id: string, extra: Record<string, unknown> = {}): RulesetCombatantInput => ({
      id,
      name: id,
      side: "party",
      block: stats(id === "dummy" ? (options.dummyActions ?? (options.knight ? [parry] : [])) : [], {
        ...(options.defense !== undefined ? { defense: options.defense } : {}),
        ...extra,
      }),
    });
    const state = createRulesetEncounter({
      definition: rule,
      seed: 1,
      roller: () => 10,
      combatants: [
        {
          id: "ogre",
          name: "Ogre",
          side: "enemy",
          block: stats([...ogreActions, ...(options.ogre?.actions ?? [])], {
            ...(options.ogre?.defense !== undefined ? { defense: options.ogre.defense } : {}),
          }),
        },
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

  // A part that cannot reach its one target is skipped by the roll and takes no place, so the forecast
  // against that target counts none for it either: the spit is the first attack.
  {
    const state = ogreFight(rules, {
      defense: 20,
      ogre: {
        actions: [
          swing("spit", { reach: undefined, range: 60 }),
          {
            id: "combo",
            name: "Combo",
            budget: "action",
            sequence: [
              { action: "sword", times: 1 },
              { action: "spit", times: 1 },
            ],
          },
        ],
      },
    });
    for (const id of ["dummy", "dummy2"]) Object.assign(who(state, id), { x: 8 });
    const forecast = rulesetSequenceForecastAgainst(rules, state, "ogre", "combo", "dummy")?.averageDamage;
    const step = play(rules, state, { actorId: "ogre", optionId: "combo", targetIds: ["dummy"] }, 12, 12);
    const rolls = attacksIn(step.events);
    assert.deepEqual(rolls.map(read), [{ total: 21, bonuses: [] }], "the spit alone, at no penalty");
    const chance = rulesetHitChance(
      rules.combat!,
      9,
      20,
      rolls[0]!.mode,
      undefined,
      undefined,
      rules.resolution.outcomes,
    );
    assert.equal(forecast, Math.round(3.5 * chance * 100) / 100, "and the forecast reads it so");
    assert.equal(who(step.state, "ogre").flags.attacks, 1);
  }

  // Nor does one that only follows a part hitting, when that part cannot reach: it is neither worth
  // anything nor a place, and nor is one that follows it in turn. In reach, the follow-up counts.
  {
    const state = ogreFight(rules, {
      defense: 20,
      ogre: {
        actions: [
          swing("spit", { reach: undefined, range: 60 }),
          {
            id: "combo",
            name: "Combo",
            budget: "action",
            sequence: [
              { action: "sword", times: 1 },
              { action: "spit", times: 1, ifHit: 0 },
              { action: "spit", times: 1, ifHit: 1 },
              { action: "spit", times: 1 },
            ],
          },
        ],
      },
    });
    const worth = () => rulesetSequenceForecastAgainst(rules, state, "ogre", "combo", "dummy")?.averageDamage;
    const chance = (toHit: number, mode: Parameters<typeof rulesetHitChance>[3]) =>
      rulesetHitChance(rules.combat!, toHit, 20, mode, undefined, undefined, rules.resolution.outcomes);
    const near = play(
      rules,
      state,
      { actorId: "ogre", optionId: "combo", targetIds: ["dummy", "dummy"] },
      ...Array<number>(8).fill(16),
    );
    const modes = attacksIn(near.events).map((event) => event.mode);
    const beside = [9, 4, -1, -1].reduce((sum, toHit, index) => sum + chance(toHit, modes[index] ?? modes[1]), 0);
    assert.equal(worth(), Math.round(3.5 * beside * 100) / 100, "in reach, each takes its place");
    for (const id of ["dummy", "dummy2"]) Object.assign(who(state, id), { x: 8 });
    const far = play(rules, state, { actorId: "ogre", optionId: "combo", targetIds: ["dummy", "dummy"] }, 12, 12);
    const rolls = attacksIn(far.events);
    assert.deepEqual(rolls.map(read), [{ total: 21, bonuses: [] }], "the last spit alone, at no penalty");
    assert.equal(worth(), Math.round(3.5 * chance(9, rolls[0]!.mode) * 100) / 100, "and the forecast reads it so");
  }

  // Nor does one made only up in the air, by a creature on the ground; off it, the claws take their place.
  // And a sequence of nothing else is not on the menu of one standing there.
  for (const airborne of [false, true]) {
    const state = ogreFight(rules, {
      defense: 20,
      ogre: {
        actions: [
          swing("claws", { whileFlying: true }),
          {
            id: "swoop",
            name: "Swoop",
            budget: "action",
            sequence: [
              { action: "claws", times: 1 },
              { action: "sword", times: 1 },
            ],
          },
          { id: "rake", name: "Rake", budget: "action", sequence: [{ action: "claws", times: 2 }] },
        ],
      },
    });
    if (airborne) who(state, "ogre").airborne = true;
    const worth = rulesetSequenceForecastAgainst(rules, state, "ogre", "swoop", "dummy")?.averageDamage;
    const step = play(
      rules,
      state,
      { actorId: "ogre", optionId: "swoop", targetIds: ["dummy", "dummy"] },
      ...(airborne ? [12, 12] : [12]),
    );
    const rolls = attacksIn(step.events);
    const penalties = airborne ? [0, -5] : [0];
    assert.deepEqual(
      rolls.map(read),
      penalties.map((value, index) => ({ total: 21 + value, bonuses: value ? [place(index + 1, value)] : [] })),
      airborne ? "claws, then the sword second" : "the sword alone, at no penalty",
    );
    const lands = rolls.reduce(
      (sum, event, index) =>
        sum +
        rulesetHitChance(
          rules.combat!,
          9 + penalties[index]!,
          20,
          event.mode,
          undefined,
          undefined,
          rules.resolution.outcomes,
        ),
      0,
    );
    assert.equal(worth, Math.round(3.5 * lands * 100) / 100, "and the forecast reads it so");
    assert.equal(
      rulesetCombatOptions(rules, state, "ogre").some((one) => one.id === "rake"),
      airborne,
    );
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
    // A floor under the check holds the total after the penalty, and the record still says both.
    {
      const floored = rulesOf(true, (document) => {
        document.sheet.live.conditions.push({ id: "mighty", label: "Mighty" });
        document.combat.conditions.push({ condition: "mighty", checkFloor: { total: { const: 20 } } });
      });
      const ready = strikes(floored, ogreFight(floored), "sword", [12]).state;
      who(ready, "ogre").tracked.push({ condition: "mighty" } as never);
      const lifted = contestIn(
        play(floored, ready, { actorId: "ogre", optionId: "contest:grapple", targetIds: ["dummy"] }, 5, 8).events,
      ).attacker;
      assert.equal(lifted.total, 20, "5 and +5 and -5, lifted to 20");
      assert.deepEqual(lifted.bonuses, [place(2, -5)]);
    }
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
    options: {
      foes?: Record<string, { x: number; y: number }>;
      order?: string[];
      rule?: RulesetDefinition;
      foeActions?: unknown[];
    } = {},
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
              features: whirlEntries.flatMap((entry) =>
                rowsFromCatalogEntry("whirls", entry).flatMap((one) => (one.list === "features" ? [one.row] : [])),
              ),
            },
          }),
          live: {},
          catalogs: { spells, whirls: whirlEntries },
          ...(kit ? { items: [{ item: kit, quantity: 1, worn: true, name: "Dirk" }] } : {}),
        },
        ...Object.keys(foes).map((id): RulesetCombatantInput => ({
          id,
          name: id,
          side: "enemy",
          block: stats(options.foeActions ?? [swing("claw")]),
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
    for (let turns = 0; next.order[next.turn] !== "ogre"; turns++) {
      assert.ok(turns < next.order.length, `the round stopped at ${next.order[next.turn]}`);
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
    who(fight, "gob").defense = 20; // where the penalty is the difference between a 50% and a 25% hit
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
    const wanted = rulesetHitChance(
      rules.combat!,
      struck[0]!.modifier - 5,
      20,
      struck[0]!.mode,
      undefined,
      undefined,
      rules.resolution.outcomes,
    );
    assert.equal(wanted, 0.25);
    assert.equal(offered.forecast?.hitChance, Math.round(wanted * 1000) / 1000, "the window's odds are the roll's");
    assert.equal(aimed, 0.5, "a strike that was not readied takes none off its own turn");
  }

  // A readied attack takes the count its user held as they readied it, not the one their turn ended with.
  {
    const save = (state: RulesetEncounterState) => JSON.parse(JSON.stringify(state)) as RulesetEncounterState;
    const ready = (rule: RulesetDefinition, state: RulesetEncounterState, label = "Sword") => {
      const option = rulesetCombatOptions(rule, state, "ogre").find(
        (one) => one.ready?.label === label && one.ready.on === "acts",
      );
      assert.ok(option, `${label} may be readied`);
      return save(play(rule, state, { actorId: "ogre", optionId: option.id, targetIds: [] }).state);
    };
    const sword = (rule: RulesetDefinition, state: RulesetEncounterState) =>
      play(rule, state, { actorId: "ogre", optionId: "sword", targetIds: ["dummy"] }, 12).state;
    const start = (rule: RulesetDefinition) => ogreFight(rule, { defense: 15, dummyActions: [swing("claw")] });
    const provoked = (rule: RulesetDefinition, state: RulesetEncounterState) => {
      const turned = play(rule, state, { actorId: "ogre", optionId: "end-turn", targetIds: [] }).state;
      const clawed = play(rule, turned, { actorId: "dummy", optionId: "claw", targetIds: ["ogre"] }, 1).state;
      assert.equal(clawed.window?.trigger.kind, "readied");
      return save(clawed);
    };
    const release = (rule: RulesetDefinition, state: RulesetEncounterState, ...faces: number[]) => {
      const quoted = rulesetWindowOptions(rule, state, "ogre")[0]!.forecast;
      const step = play(
        rule,
        state,
        { actorId: "ogre", optionId: RULESET_READIED_OPTION, targetIds: ["dummy"], window: state.window!.id },
        ...faces,
      );
      return { ...step, quoted, rolls: attacksIn(step.events).filter((event) => event.actorId === "ogre") };
    };
    const odds = (shift: number) =>
      Math.round(
        rulesetHitChance(rules.combat!, 9 + shift, 15, "normal", undefined, undefined, rules.resolution.outcomes) *
          1000,
      ) / 1000;
    for (const [what, turn, penalty, count] of [
      ["readied, then one attack", (state) => sword(rules, ready(rules, state)), [], 1],
      ["one attack, then readied", (state) => ready(rules, sword(rules, state)), [place(2, -5)], 1],
      [
        "one attack, readied, then another",
        (state) => sword(rules, ready(rules, sword(rules, state))),
        [place(2, -5)],
        2,
      ],
    ] as Array<[string, (state: RulesetEncounterState) => RulesetEncounterState, unknown[], number]>) {
      const waiting = provoked(rules, turn(start(rules)));
      const fired = release(rules, waiting, 15);
      assert.deepEqual(
        fired.rolls.map((event) => read(event).bonuses),
        [penalty],
        what,
      );
      assert.equal(fired.quoted?.hitChance, odds(penalty.length ? -5 : 0), `${what}: the window's odds are the roll's`);
      assert.equal(who(waiting, "ogre").flags.attacks, count);
      assert.equal(who(fired.state, "ogre").flags.attacks, count, `${what}: the turn's own count stays`);
    }
    // Saved without the count, as a fight saved before it was kept: the count the turn ended with.
    const old = provoked(rules, sword(rules, ready(rules, start(rules))));
    delete who(old, "ogre").readied!.attacks;
    assert.deepEqual(
      release(rules, old, 15).rolls.map((event) => read(event).bonuses),
      [[place(2, -5)]],
    );
    // A ruleset without the key keeps none, and counts as it did.
    const plain = provoked(plainRules, sword(plainRules, ready(plainRules, start(plainRules))));
    assert.equal("attacks" in who(plain, "ogre").readied!, false);
    const plainly = release(plainRules, plain, 15);
    assert.deepEqual(plainly.rolls.map(read), [{ total: 24, bonuses: [] }]);
    assert.equal(who(plainly.state, "ogre").flags.attacks, 2);
    // A cap on attacks a turn reads the turn's own count, with the key or without it: one strike made since
    // they readied is all it lets them make, on that turn or after it.
    const retort = swing("retort", { budget: "reaction", reaction: { on: "harmed" } });
    for (const withKey of [true, false]) {
      const capped = rulesOf(withKey, (document) => {
        document.sheet.live.conditions.push({ id: "steady", label: "Steady" });
        document.combat.conditions.push({ condition: "steady", attacksPerTurn: 1 });
      });
      const asked = (strikes: boolean) => {
        const steady = ogreFight(capped, { defense: 15, dummyActions: [swing("claw"), retort] });
        who(steady, "ogre").tracked.push({ condition: "steady", rounds: null } as never);
        const readied = ready(capped, steady);
        if (!strikes) {
          const turned = play(capped, readied, { actorId: "ogre", optionId: "end-turn", targetIds: [] }).state;
          return play(capped, turned, { actorId: "dummy", optionId: "claw", targetIds: ["ogre"] }, 1).state.window;
        }
        const hurt = sword(capped, readied);
        return play(
          capped,
          hurt,
          { actorId: "dummy", optionId: "retort", targetIds: ["ogre"], window: hurt.window!.id },
          1,
        ).state.window;
      };
      assert.equal(asked(false)?.trigger.kind, "readied", "nothing made yet: they may take it");
      assert.equal(asked(true), undefined, "the one attack is made: not on that same turn");
    }
    // Set off on its maker's own turn, by a foe striking back: at the place it was readied at, and one of
    // that turn's attacks for what they do next, as any reaction of theirs is.
    const hurt = sword(rules, ready(rules, ogreFight(rules, { defense: 15, dummyActions: [retort] })));
    const swiped = play(
      rules,
      hurt,
      { actorId: "dummy", optionId: "retort", targetIds: ["ogre"], window: hurt.window!.id },
      1,
    ).state;
    assert.equal(swiped.window?.trigger.kind, "readied");
    assert.equal(swiped.order[swiped.turn], "ogre");
    const back = release(rules, swiped, 15);
    assert.deepEqual(
      back.rolls.map((event) => read(event).bonuses),
      [[]],
    );
    assert.equal(who(back.state, "ogre").flags.attacks, 2);

    // Three attacks readied before one more, and set off on that turn: 0, -5, -10, whether or not each hit
    // stops to ask somebody, and the turn's own count has all four.
    for (const asks of [true, false]) {
      const fight = ogreFight(rules, { defense: 5, dummyActions: asks ? [retort, parry] : [retort] });
      who(fight, "dummy").budgets.reaction = 9;
      let step = play(
        rules,
        ready(rules, fight, "Multi"),
        { actorId: "ogre", optionId: "sword", targetIds: ["dummy"] },
        12,
      );
      const pass = (trigger: string) => {
        assert.equal(step.state.window?.trigger.kind, trigger);
        const window = step.state.window!.id;
        step = play(rules, save(step.state), { actorId: "dummy", optionId: "pass", targetIds: [], window }, 12);
      };
      if (asks) pass("hit");
      step = play(
        rules,
        step.state,
        { actorId: "dummy", optionId: "retort", targetIds: ["ogre"], window: step.state.window!.id },
        1,
      );
      assert.equal(step.state.window?.trigger.kind, "readied");
      step = play(
        rules,
        save(step.state),
        {
          actorId: "ogre",
          optionId: RULESET_READIED_OPTION,
          targetIds: ["dummy"],
          window: step.state.window!.id,
        },
        12,
        12,
        12,
      );
      const made = attacksIn(step.events);
      let asked = 0;
      for (; asks && step.state.window?.trigger.kind === "hit"; asked++) {
        assert.ok(asked < 3, `window ${step.state.window.id} is still open after three hits`);
        pass("hit");
        made.push(...attacksIn(step.events));
      }
      assert.equal(asked, asks ? 3 : 0, "each of the three hits stops to ask, or none does");
      assert.deepEqual(
        made.map((event) => read(event).bonuses),
        [[], [place(2, -5)], [place(3, -10)]],
        `a readied sequence, ${asks ? "paused at each hit" : "in one go"}`,
      );
      assert.equal(who(step.state, "ogre").flags.attacks, 4);
    }
  }

  // A fake item takes the steps of what it truly is, whichever way round.
  for (const truly of [true, false]) {
    const vial = (lighter: boolean) => ({
      category: "gear",
      use: {
        kind: "attack" as const,
        budget: "action",
        range: 30,
        attackRoll: true as const,
        amount: { dice: "1d4" },
        damageType: "fire",
        ...(lighter ? { lighter: true as const } : {}),
      },
    });
    let state = createRulesetEncounter({
      definition: rules,
      seed: 1,
      roller: () => 10,
      combatants: [
        {
          id: "hero",
          name: "Hero",
          side: "party",
          build: { ...defaultRulesetSheetBuild(rules) },
          live: {},
          catalogs: {},
          items: [
            {
              item: vial(!truly) as never,
              quantity: 5,
              worn: false,
              name: "Vial",
              truly: { item: vial(truly) as never, name: "Other vial" },
            },
          ],
        },
        { id: "dummy", name: "Dummy", side: "enemy", block: stats([], { health: 300 }) },
      ],
      board: { grid: grid(12, 3), placements: { hero: { x: 1, y: 1 }, dummy: { x: 3, y: 1 } } },
    });
    state.order = ["hero", "dummy"];
    state.turn = 0;
    const bonuses: unknown[] = [];
    for (let use = 0; use < 2; use++) {
      who(state, "hero").budgets.action = 1;
      const optionId = rulesetCombatOptions(rules, state, "hero").find((one) => one.label === "Vial")!.id;
      const step = play(rules, state, { actorId: "hero", optionId, targetIds: ["dummy"] }, 12);
      bonuses.push(...attacksIn(step.events).map((event) => read(event).bonuses));
      state = step.state;
    }
    assert.deepEqual(bonuses, [[], [place(2, truly ? -4 : -5)]], `truly ${truly ? "lighter" : "not lighter"}`);
  }

  // An attack turned back at its maker is the same attack, at the place it had, and is counted once.
  {
    const mirrored = rulesOf(true, (document) => {
      document.sheet.live.conditions.push({ id: "mirrored", label: "Mirrored" });
      document.combat.conditions.push({
        condition: "mirrored",
        effects: [],
        reflects: { sides: 6, backFrom: 4, against: { catalogs: ["spells"], attackRoll: "ranged" } },
      });
    });
    const bolt = { id: "bolt", name: "Bolt", budget: "action", toHit: 9, range: { normal: 60 } };
    const fight = ogreFight(mirrored, {
      ogre: { actions: [{ ...bolt, damage: { count: 1, sides: 6, flat: 0 } }] },
    });
    who(fight, "ogre").actions.find((one) => one.id === "bolt")!.catalog = "spells";
    who(fight, "dummy2").tracked.push({ condition: "mirrored", rounds: null } as never);
    const first = play(mirrored, fight, { actorId: "ogre", optionId: "sword", targetIds: ["dummy"] }, 12).state;
    const turned = play(mirrored, first, { actorId: "ogre", optionId: "bolt", targetIds: ["dummy2"] }, 12);
    assert.deepEqual(
      attacksIn(turned.events).map((event) => [event.targetId, read(event).bonuses]),
      [["ogre", [place(2, -5)]]],
    );
    assert.equal(who(turned.state, "ogre").flags.attacks, 2);
  }

  // A lair action and a legendary cast take no place in a turn, and what they count is added to the
  // count the turn really has, as it always was.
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
    // Its menu's odds are the plain ones too, whatever its own turn made.
    const quakeOdds = (attacks: number) => {
      const asked = structuredClone(state);
      who(asked, "lich").flags.attacks = attacks;
      who(asked, "lich").actions.find((one) => one.id === "quake")!.toHit = 9;
      return rulesetWindowOptions(rules, asked, "lich").find((one) => one.id === "lair>quake")!.forecast!.hitChance!;
    };
    assert.ok(quakeOdds(0) > 0.3);
    assert.equal(quakeOdds(3), quakeOdds(0), "a lair action's odds after three attacks");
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

  // ── An attack's place is settled once, where it is counted, and carried with it (1.856) ──
  const answerWith = (
    rule: RulesetDefinition,
    state: RulesetEncounterState,
    asking: string,
    label: string,
    targetIds: string[],
    ...faces: number[]
  ) => {
    const window = state.window!;
    assert.equal(window.waiting[0], asking, `the window asks ${asking}`);
    const option = rulesetWindowOptions(rule, state, asking).find((one) => one.label === label);
    assert.ok(option, `${asking} may ${label}`);
    return play(rule, state, { actorId: asking, optionId: option.id, targetIds, window: window.id }, ...faces);
  };
  const passWindow = (rule: RulesetDefinition, state: RulesetEncounterState, asking: string) =>
    play(rule, state, { actorId: asking, optionId: "pass", targetIds: [], window: state.window!.id });
  const chanceAt = (event: Attack, defense: number, shift: number) =>
    Math.round(
      rulesetHitChance(
        rules.combat!,
        event.modifier + shift,
        defense,
        event.mode,
        undefined,
        undefined,
        rules.resolution.outcomes,
      ) * 1000,
    ) / 1000;
  const endTurn = (rule: RulesetDefinition, state: RulesetEncounterState) =>
    play(rule, state, { actorId: state.order[state.turn]!, optionId: "end-turn", targetIds: [] });

  // A reaction taken on its maker's own turn is one of that turn's attacks, and the odds its window
  // quotes are the roll's.
  {
    const reactions = (rule: RulesetDefinition) =>
      ogreFight(rule, {
        defense: 15,
        ogre: {
          defense: 15,
          actions: [swing("retort", { budget: "reaction", reaction: { on: "harmed" } })],
        },
      });
    for (const keyed of [true, false]) {
      const rule = keyed ? rules : plainRules;
      const first = play(rule, reactions(rule), { actorId: "ogre", optionId: "sword", targetIds: ["dummy"] }, 12);
      // The ogre is hurt by a foe in the middle of its own turn: the window it would open for it.
      const hurt = structuredClone(first.state);
      hurt.windows = 1;
      hurt.window = {
        id: "w1",
        kind: "reaction",
        trigger: { kind: "harmed", sourceId: "dummy", label: "Jab" },
        waiting: ["ogre"],
      };
      const recoiled = { state: hurt };
      assert.equal(recoiled.state.order[recoiled.state.turn], "ogre", "it is the ogre's own turn");
      const offered = rulesetWindowOptions(rule, recoiled.state, "ogre").find((one) => one.label === "Retort");
      assert.ok(offered, "the ogre may retort");
      const retort = answerWith(rule, recoiled.state, "ogre", "Retort", ["dummy"], 16);
      const struck = attacksIn(retort.events).filter((event) => event.actorId === "ogre");
      assert.equal(struck.length, 1);
      if (keyed) {
        assert.deepEqual(read(struck[0]!), { total: 20, bonuses: [place(2, -5)] }, "the second attack of its turn");
        assert.equal(who(retort.state, "ogre").flags.attacks, 2);
        assert.equal(offered.forecast?.hitChance, chanceAt(struck[0]!, 15, -5), "the window quotes the roll's odds");
        assert.notEqual(offered.forecast?.hitChance, chanceAt(struck[0]!, 15, 0), "and not the first attack's");
      } else {
        assert.deepEqual(read(struck[0]!), { total: 25, bonuses: [] });
        assert.equal(who(retort.state, "ogre").flags.attacks, 1, "a ruleset without the key counts as before");
      }
    }
  }

  // The attacks a lair action or a legendary cast makes take no place, and nothing is cleared or put back:
  // what a cap on attacks a turn reads is the count it always read.
  const lairActions = [
    swing("touch"),
    { id: "multi", name: "Multi", budget: "action", sequence: [{ action: "touch", times: 3 }] },
    { id: "quake", name: "Quake", budget: "action", lair: true, toHit: 30, damage: { count: 1, sides: 1, flat: 6 } },
    { id: "lairmulti", name: "Lair Multi", budget: "action", lair: true, sequence: [{ action: "touch", times: 3 }] },
  ];
  const lichFight = (rule: RulesetDefinition, steady = false) => {
    const state = createRulesetEncounter({
      definition: rule,
      seed: 1,
      roller: () => 10,
      combatants: [
        { id: "lich", name: "Lich", side: "enemy", block: stats(lairActions, { health: 300 }) },
        { id: "knight", name: "Knight", side: "party", block: stats([], { defense: 20 }) },
        { id: "page", name: "Page", side: "party", block: stats([], { defense: 40 }) },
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
    if (steady) who(state, "lich").tracked.push({ condition: "steady", rounds: null });
    return state;
  };
  // A lair action that is three attacks: 0, 0, 0 after the turn's own three.
  {
    let state = play(
      rules,
      lichFight(rules),
      { actorId: "lich", optionId: "multi", targetIds: ["knight"] },
      12,
      12,
      12,
    ).state;
    assert.equal(who(state, "lich").flags.attacks, 3);
    state = endTurn(rules, state).state;
    assert.equal(state.window?.kind, "signature", "a window for the lich's lair action");
    const lair = play(
      rules,
      state,
      { actorId: "lich", optionId: "lair>lairmulti", targetIds: ["page"], window: state.window!.id },
      13,
      14,
      15,
    );
    assert.deepEqual(attacksIn(lair.events).map(read), [
      { total: 13 + 9, bonuses: [] },
      { total: 14 + 9, bonuses: [] },
      { total: 15 + 9, bonuses: [] },
    ]);
  }
  // Taken before the first turn of all, by the one whose turn it is: that turn's first attack is its first.
  {
    // First in the order, and below the count its lair acts on.
    const low = lichFight(rules);
    for (const one of low.combatants) one.initiative! -= 5;
    let state = rulesetOpenLairWindow(rules, low);
    const choice = { actorId: "lich", optionId: "lair>lairmulti", targetIds: ["page"], window: state.window!.id };
    state = play(rules, state, choice, 13, 13, 13).state;
    assert.equal(state.window, undefined);
    const own = play(rules, state, { actorId: "lich", optionId: "touch", targetIds: ["knight"] }, 12);
    assert.deepEqual(attacksIn(own.events).map(read), [{ total: 12 + 9, bonuses: [] }]);
  }
  // And still none when each hit stops to ask somebody, though the turn it resumes on is its maker's.
  {
    const start = lichFight(rules);
    const block = stats([parry], { defense: 10 });
    const asked = createRulesetEncounter({
      definition: rules,
      seed: 1,
      roller: () => 10,
      combatants: [{ id: "page", name: "Page", side: "party", block }],
    });
    Object.assign(who(start, "page"), { actions: who(asked, "page").actions, defense: 10 });
    who(start, "page").budgets.reaction = 9;
    let state = play(rules, start, { actorId: "lich", optionId: "multi", targetIds: ["knight"] }, 12, 12, 12).state;
    state = endTurn(rules, state).state;
    const choice = { actorId: "lich", optionId: "lair>lairmulti", targetIds: ["page"], window: state.window!.id };
    let step = play(rules, state, choice, 13);
    const made = attacksIn(step.events);
    let paused = 0;
    for (; step.state.window?.trigger.kind === "hit"; paused++) {
      assert.ok(paused < 3, `window ${step.state.window.id} is still open after three hits`);
      const saved = JSON.parse(JSON.stringify(step.state)) as RulesetEncounterState;
      step = play(rules, saved, { actorId: "page", optionId: "pass", targetIds: [], window: saved.window!.id }, 13);
      made.push(...attacksIn(step.events));
    }
    assert.equal(paused, 3, "each of the three hits stops to ask");
    assert.deepEqual(
      made.map(read),
      [13, 13, 13].map((face) => ({ total: face + 9, bonuses: [] })),
      "a lair sequence paused at each hit",
    );
  }
  // I1: a cap on attacks a turn reads the real count in a lair's window, with the key or without it.
  {
    const steadyRules = (withKey: boolean) =>
      rulesOf(withKey, (document) => {
        document.sheet.live.conditions.push({ id: "steady", label: "Steady" });
        document.combat.conditions.push({ condition: "steady", attacksPerTurn: 1 });
      });
    for (const withKey of [false, true]) {
      const rule = steadyRules(withKey);
      const offered = (steady: boolean) => {
        let state = lichFight(rule, steady);
        state = play(rule, state, { actorId: "lich", optionId: "touch", targetIds: ["knight"] }, 12).state;
        state = endTurn(rule, state).state;
        return (
          state.window?.kind === "signature" &&
          rulesetWindowOptions(rule, state, "lich").some((one) => one.id === "lair>quake")
        );
      };
      assert.equal(offered(false), true, "no cap: the lair attack is offered");
      assert.equal(offered(true), false, "capped at one by its own attack: it is not, as before");
    }
  }

  // A readied attack goes off at the place it was readied at, and keeps it through a hold, saved and
  // resumed.
  {
    const readied = (rule: RulesetDefinition, label: string, struckFirst = true) => {
      let state = ogreFight(rule, {
        defense: 5,
        knight: true,
        dummyActions: [parry, swing("claw")],
      });
      const strike = () => {
        const first = play(rule, state, { actorId: "ogre", optionId: "sword", targetIds: ["dummy"] }, 12);
        state = passWindow(rule, first.state, "dummy").state;
      };
      if (struckFirst) strike();
      const option = rulesetCombatOptions(rule, state, "ogre").find(
        (one) => one.ready?.label === label && one.ready.on === "acts",
      );
      assert.ok(option, `${label} may be readied`);
      state = play(rule, state, { actorId: "ogre", optionId: option.id, targetIds: [] }).state;
      if (!struckFirst) strike();
      state = endTurn(rule, state).state;
      assert.equal(state.order[state.turn], "dummy");
      const clawed = play(rule, state, { actorId: "dummy", optionId: "claw", targetIds: ["ogre"] }, 1);
      assert.equal(clawed.state.window?.trigger.kind, "readied");
      return clawed.state;
    };
    const release = (rule: RulesetDefinition, state: RulesetEncounterState, targetIds: string[], ...faces: number[]) =>
      play(
        rule,
        state,
        { actorId: "ogre", optionId: RULESET_READIED_OPTION, targetIds, window: state.window!.id },
        ...faces,
      );
    for (const keyed of [true, false]) {
      const rule = keyed ? rules : plainRules;
      const at = (...penalty: Array<ReturnType<typeof place> | undefined>) => penalty.map((one) => (one ? [one] : []));
      for (const struckFirst of [true, false]) {
        // One use at two targets, the first held for a parry: the second is at the same place.
        const volley = readied(rule, "Volley", struckFirst);
        assert.equal(who(volley, "ogre").flags.attacks, 1);
        const out = release(rule, volley, ["dummy", "dummy2"], 15, 16);
        assert.equal(out.state.window?.waiting[0], "dummy", "the first hit is held for the dummy's parry");
        const saved = JSON.parse(JSON.stringify(out.state)) as RulesetEncounterState;
        const heldAt = attacksIn(out.events).filter((event) => event.actorId === "ogre");
        const resumed = passWindow(rule, saved, "dummy");
        const both = [...heldAt, ...attacksIn(resumed.events).filter((event) => event.actorId === "ogre")];
        assert.equal(both.length, 2, "one roll for each target");
        assert.deepEqual(
          both.map((event) => read(event).bonuses),
          keyed && struckFirst ? at(place(2, -5), place(2, -5)) : [[], []],
          keyed ? "both at the place its user readied it at" : "a ruleset without the key",
        );
        // A sequence of three, the first held: the rest go on from its place.
        const multi = readied(rule, "Multi", struckFirst);
        const run = release(rule, multi, ["dummy"], 15, 15, 15);
        assert.equal(run.state.window?.waiting[0], "dummy");
        let state = JSON.parse(JSON.stringify(run.state)) as RulesetEncounterState;
        const rolls = attacksIn(run.events).filter((event) => event.actorId === "ogre");
        for (let guard = 0; state.window && guard < 6; guard++) {
          const step = passWindow(rule, state, state.window.waiting[0]!);
          rolls.push(...attacksIn(step.events).filter((event) => event.actorId === "ogre"));
          state = JSON.parse(JSON.stringify(step.state)) as RulesetEncounterState;
        }
        assert.deepEqual(
          rolls.map((event) => read(event).bonuses),
          !keyed
            ? [[], [], []]
            : struckFirst
              ? at(place(2, -5), place(3, -10), place(4, -10))
              : at(undefined, place(2, -5), place(3, -10)),
          keyed ? "its strikes go on from the place it was readied at" : "a ruleset without the key",
        );
      }
    }
  }

  // I5: a strike made with a weapon at everyone an area catches is one attack, in one place.
  {
    const trio = (rule: RulesetDefinition) => heroFight({ rule, foes: { a: { x: 3, y: 5 }, b: { x: 2, y: 6 } } });
    const longsword = (rule: RulesetDefinition, state: RulesetEncounterState, ...faces: number[]) =>
      play(
        rule,
        state,
        { actorId: "hero", optionId: optionLabelled(state, "Longsword").id, targetIds: ["a"] },
        ...faces,
      );
    for (const keyed of [true, false]) {
      const rule = keyed ? rules : plainRules;
      const one = longsword(rule, trio(rule), 12, 12);
      const whirl = play(
        rule,
        one.state,
        { actorId: "hero", optionId: optionLabelled(one.state, "Whirlwind").id, targetIds: [] },
        14,
        14,
        15,
        15,
      );
      const swings = attacksIn(whirl.events).filter((event) => event.actorId === "hero");
      assert.deepEqual(swings.map((event) => event.targetId).sort(), ["a", "b"], "both foes it catches");
      const third = longsword(rule, whirl.state, 16, 16);
      const last = attacksIn(third.events).find((event) => event.actorId === "hero")!;
      if (keyed) {
        for (const event of swings) assert.deepEqual(read(event).bonuses, [place(2, -5)], "the second attack, twice");
        assert.deepEqual(read(last).bonuses, [place(3, -10)], "Strike, Whirl, Strike: 0, -5, -10");
        assert.equal(who(whirl.state, "hero").flags.attacks, 2, "the area is counted once");
      } else {
        for (const event of swings) assert.deepEqual(read(event).bonuses, []);
        assert.equal(who(whirl.state, "hero").flags.attacks, 1, "a ruleset without the key does not count it");
      }
    }
  }

  // A follow-up an attack's sequence lands, and the part an action picks: counted where they are made.
  {
    const extra = [
      swing("follow"),
      {
        id: "multi2",
        name: "Multi Two",
        budget: "action",
        sequence: [{ action: "sword", times: 2 }],
        allHit: { uses: "follow" },
      },
      swing("b1"),
      swing("b2"),
      swing("b3"),
      { id: "breath", name: "Breath", budget: "action", uses: { per: "day", count: 3 }, byUse: ["b1", "b2", "b3"] },
    ];
    for (const keyed of [true, false]) {
      const rule = keyed ? rules : plainRules;
      const fight = () => ogreFight(rule, { defense: 5, ogre: { actions: extra } });
      // The follow-up lands after the sequence's two hits, as the third attack.
      const all = play(rule, fight(), { actorId: "ogre", optionId: "multi2", targetIds: ["dummy"] }, 12, 12, 12);
      const made = attacksIn(all.events);
      assert.equal(made.length, 3, "two strikes and the follow-up");
      assert.deepEqual(
        made.map((event) => read(event).bonuses),
        keyed ? [[], [place(2, -5)], [place(3, -10)]] : [[], [], []],
      );
      assert.equal(who(all.state, "ogre").flags.attacks, keyed ? 3 : 2);
      // The use's part is the attack: after a sword, it is the second.
      const sword = play(rule, fight(), { actorId: "ogre", optionId: "sword", targetIds: ["dummy"] }, 12);
      const breath = play(rule, sword.state, { actorId: "ogre", optionId: "breath", targetIds: ["dummy"] }, 13);
      assert.deepEqual(
        attacksIn(breath.events).map((event) => read(event).bonuses),
        keyed ? [[place(2, -5)]] : [[]],
      );
      assert.equal(who(breath.state, "ogre").flags.attacks, keyed ? 2 : 1);
    }
  }

  // Paused before the roll (1.856): the window's resume keeps the attack's place, so what answers, or
  // passes, does not lose the penalty. The odds quoted before are the roll's.
  {
    const flinch = (on: "aimed" | "used") => ({
      id: "flinch",
      name: "Flinch",
      budget: "reaction",
      self: true,
      reaction: { on },
      applies: [{ condition: "parrying", duration: { rounds: 1 }, endsAfter: "attacked" }],
    });
    const rolled = (events: RulesetCombatEvent[]) => attacksIn(events).filter((event) => event.actorId === "ogre");
    const asked = (rule: RulesetDefinition, state: RulesetEncounterState, option: string, ...targetIds: string[]) => {
      const step = play(rule, state, { actorId: "ogre", optionId: option, targetIds });
      assert.equal(
        step.state.window?.kind,
        "reaction",
        `${option} waits on the window ${JSON.stringify(step.events.map((e) => e.type))}`,
      );
      assert.equal(rolled(step.events).length, 0, "nothing has rolled yet");
      return step;
    };
    const answer = (
      rule: RulesetDefinition,
      state: RulesetEncounterState,
      how: "pass" | "answer",
      saved: boolean,
      ...faces: number[]
    ) => {
      const start = saved ? (JSON.parse(JSON.stringify(state)) as RulesetEncounterState) : state;
      return how === "pass"
        ? play(rule, start, { actorId: "dummy", optionId: "pass", targetIds: [], window: start.window!.id }, ...faces)
        : answerWith(rule, start, "dummy", "Flinch", ["dummy"], ...faces);
    };
    // The window may be asked more than once (aimed after used); each is answered the same way.
    const settle = (
      rule: RulesetDefinition,
      state: RulesetEncounterState,
      how: "pass" | "answer",
      saved: boolean,
      ...faces: number[]
    ) => {
      let step = { state, events: [] as RulesetCombatEvent[] };
      const all: RulesetCombatEvent[] = [];
      for (let asked = 0; step.state.window && step.state.window.waiting[0] === "dummy"; asked++) {
        assert.ok(asked < 2, `window ${step.state.window.id} is still open after two answers`);
        step = answer(rule, step.state, how, saved, ...faces);
        all.push(...step.events);
      }
      return { state: step.state, events: all };
    };
    // The turn so far: `made` attacks at the dummy that holds nothing, so only the next one is asked about.
    const turn = (rule: RulesetDefinition, on: "aimed" | "used", made: number) => {
      let state = ogreFight(rule, { defense: 15, dummyActions: [flinch(on), swing("claw")] });
      for (let i = 0; i < made; i++) {
        state = play(rule, state, { actorId: "ogre", optionId: "sword", targetIds: ["dummy2"] }, 12).state;
        // A `used` answer is asked of anybody, so the dummy is asked and declines.
        if (state.window) state = passWindow(rule, state, "dummy").state;
      }
      return state;
    };
    const odds = (rule: RulesetDefinition, state: RulesetEncounterState, option: string) =>
      rulesetCombatOptions(rule, state, "ogre").find((o) => o.id === option)?.forecast?.hitChance;
    for (const on of ["aimed", "used"] as const) {
      for (const [how, saved] of [
        ["pass", false],
        ["answer", true],
      ] as const) {
        const label = `${on}, ${how === "pass" ? "declined" : "answered and saved while open"}`;
        const rule = rules;
        const go = (made: number, option: string, targets: string[], ...faces: number[]) => {
          const state = turn(rule, on, made);
          const quoted = odds(rule, state, option);
          const done = settle(rule, asked(rule, state, option, ...targets).state, how, saved, ...faces);
          return { ...done, quoted, made: rolled(done.events) };
        };
        // The second attack of the turn.
        const second = go(1, "sword", ["dummy"], 15);
        assert.deepEqual(second.made.map(read), [{ total: 19, bonuses: [place(2, -5)] }], `${label}: the second`);
        assert.equal(second.quoted, chanceAt(second.made[0]!, 15, -5), `${label}: the menu quoted the roll's odds`);
        assert.equal(who(second.state, "ogre").flags.attacks, 2, `${label}: counted once`);
        // One use at two targets, the third attack: both at -10, one count.
        const volley = go(2, "volley", ["dummy", "dummy2"], 14, 16);
        assert.deepEqual(
          volley.made.map((event) => read(event).bonuses),
          [[place(3, -10)], [place(3, -10)]],
          `${label}: two targets, one place`,
        );
        assert.equal(volley.quoted, chanceAt(volley.made[0]!, 15, -10), `${label}: and its odds`);
        assert.equal(who(volley.state, "ogre").flags.attacks, 3, `${label}: one use is one attack`);
        // A sequence after one attack: its strikes are the second, third and fourth.
        const seq = go(1, "multi", ["dummy"], 12, 12, 12);
        assert.deepEqual(
          seq.made.map((event) => read(event).bonuses),
          [[place(2, -5)], [place(3, -10)], [place(4, -10)]],
          `${label}: a sequence`,
        );
        assert.equal(who(seq.state, "ogre").flags.attacks, 4);
        // Readied after one attack, going off paused, off its maker's turn.
        // Readied before that attack instead, its strikes start from the first place.
        for (const [readied, struckFirst] of [
          ["Sword", true],
          ["Multi", true],
          ["Sword", false],
          ["Multi", false],
        ] as const) {
          const before = turn(rule, on, struckFirst ? 1 : 0);
          const option = rulesetCombatOptions(rule, before, "ogre").find(
            (o) => o.ready?.label === readied && o.ready.on === "acts",
          );
          assert.ok(option, `${readied} may be readied`);
          let set = play(rule, before, { actorId: "ogre", optionId: option.id, targetIds: [] }).state;
          if (!struckFirst) {
            set = play(rule, set, { actorId: "ogre", optionId: "sword", targetIds: ["dummy2"] }, 12).state;
            if (set.window) set = passWindow(rule, set, "dummy").state;
          }
          const clawed = play(
            rule,
            endTurn(rule, set).state,
            { actorId: "dummy", optionId: "claw", targetIds: ["ogre"] },
            1,
          );
          assert.equal(clawed.state.window?.trigger.kind, "readied");
          const fired = play(rule, clawed.state, {
            actorId: "ogre",
            optionId: RULESET_READIED_OPTION,
            targetIds: ["dummy"],
            window: clawed.state.window!.id,
          });
          const gone = settle(rule, fired.state, how, saved, 15, 15, 15);
          assert.deepEqual(
            rolled([...fired.events, ...gone.events]).map((event) => read(event).bonuses),
            (struckFirst
              ? [[place(2, -5)], [place(3, -10)], [place(4, -10)]]
              : [[], [place(2, -5)], [place(3, -10)]]
            ).slice(0, readied === "Sword" ? 1 : 3),
            `${label}: a ${readied} readied ${struckFirst ? "after" : "before"} an attack`,
          );
          assert.equal(who(gone.state, "ogre").flags.attacks, 1, `${label}: the turn's own count stays`);
        }
      }
    }
    // Without the key the same paused fight rolls plain and counts as before.
    const again = settle(
      plainRules,
      asked(plainRules, turn(plainRules, "aimed", 1), "sword", "dummy").state,
      "pass",
      false,
      15,
    );
    assert.deepEqual(rolled(again.events).map(read), [{ total: 24, bonuses: [] }]);
    assert.equal(who(again.state, "ogre").flags.attacks, 2);
  }

  // A missed attack sent elsewhere is the same attack: its place, and no second count (1.856).
  {
    for (const keyed of [true, false]) {
      const rule = keyed ? rules : plainRules;
      const start = heroFight({
        rule,
        foes: { foeA: { x: 3, y: 5 }, foeB: { x: 3, y: 6 } },
        order: ["foeA", "hero", "foeB"],
      });
      const swung = play(rule, start, { actorId: "foeA", optionId: "claw", targetIds: ["hero"] }, 12);
      assert.equal(swung.state.window, undefined, "a hit opens nothing for Tide");
      const missed = play(rule, swung.state, { actorId: "foeA", optionId: "claw", targetIds: ["hero"] }, 1);
      assert.equal(missed.state.window?.trigger.kind, "attacked", "the miss is asked about");
      const sent = answerWith(rule, missed.state, "hero", "Tide", ["foeB"], 15);
      const there = attacksIn(sent.events).filter((event) => event.actorId === "foeA" && event.targetId === "foeB");
      assert.deepEqual(
        there.map((event) => read(event).bonuses),
        keyed ? [[place(2, -5)]] : [[]],
        "the redirected attack keeps its place",
      );
      assert.equal(who(sent.state, "foeA").flags.attacks, 2, "and is not counted again");
    }
  }

  // An attack held over to a later turn (a delay, a cast taking rounds) counts once, when it lands (1.856).
  {
    const slow = (state: RulesetEncounterState) => {
      who(state, "hero").tracked.push({ condition: "slowed", rounds: null } as never);
      return state;
    };
    const turns = (rule: RulesetDefinition, from: RulesetEncounterState, ...faces: number[]) => {
      let state = from;
      const events: RulesetCombatEvent[] = [];
      for (const id of ["hero", "dummy"]) {
        const step = play(
          rule,
          state,
          { actorId: id, optionId: "end-turn", targetIds: [] },
          ...(id === "dummy" ? faces : []),
        );
        state = step.state;
        events.push(...step.events);
      }
      return { state, events };
    };
    const mine = (events: RulesetCombatEvent[]) => attacksIn(events).filter((event) => event.actorId === "hero");
    const cast = (rule: RulesetDefinition, state: RulesetEncounterState, label: string, ...faces: number[]) =>
      play(
        rule,
        state,
        {
          actorId: "hero",
          optionId: rulesetCombatOptions(rule, state, "hero").find((o) => o.label === label)!.id,
          targetIds: ["dummy"],
        },
        ...faces,
      );
    const sword = (rule: RulesetDefinition, state: RulesetEncounterState) =>
      play(
        rule,
        state,
        { actorId: "hero", optionId: optionLabelled(state, "Longsword").id, targetIds: ["dummy"] },
        12,
        12,
      );
    for (const keyed of [true, false]) {
      const rule = keyed ? rules : plainRules;
      const begun = (label: string, delayed: boolean) => {
        const start = heroFight({ rule });
        const step = cast(rule, delayed ? slow(start) : start, label, 15);
        assert.equal(mine(step.events).length, 0, `${label}: nothing rolls when it is begun`);
        assert.equal(
          who(step.state, "hero").flags.attacks,
          keyed ? 0 : 1,
          `${label}: counted once it lands (keyless: now)`,
        );
        return step;
      };
      for (const [label, delayed] of [
        ["Ray", true],
        ["Lance", false],
      ] as const) {
        const first = begun(label, delayed);
        // The same turn's sword takes no penalty.
        const swung = sword(rule, first.state);
        assert.deepEqual(
          mine(swung.events).map(read),
          [{ total: 21, bonuses: keyed ? [] : [] }],
          `${label}: the sword`,
        );
        // Next turn it lands, as the turn's first attack.
        const landed = turns(rule, swung.state, 10);
        const roll = mine(landed.events);
        assert.equal(roll.length, 1, `${label}: lands once`);
        assert.equal(roll[0]!.bonuses, undefined, `${label}: with no penalty`);
        assert.equal(who(landed.state, "hero").flags.attacks ?? 0, keyed ? 1 : 0, `${label}: counted when it lands`);
        const again = sword(rule, landed.state);
        assert.deepEqual(
          mine(again.events).map(read),
          [{ total: 21 - (keyed ? 5 : 0), bonuses: keyed ? [place(2, -5)] : [] }],
          `${label}: and the next attack is the second`,
        );
      }
      // A cast lost before it lands never counts.
      const lost = begun("Lance", false);
      who(lost.state, "hero").tracked.push({ condition: "incapacitated", rounds: null } as never);
      const gone = turns(rule, lost.state, 10);
      assert.equal(mine(gone.events).length, 0, "a lost cast never rolls");
      assert.equal(who(gone.state, "hero").flags.attacks ?? 0, 0, "and never counts");
    }
    // Landing opens a window first: saved while it is open, the cast still counts once, at its place.
    const flinch = {
      id: "flinch",
      name: "Flinch",
      budget: "reaction",
      self: true,
      reaction: { on: "used" },
      applies: [{ condition: "parrying", duration: { rounds: 1 }, endsAfter: "attacked" }],
    };
    const start = heroFight({ foeActions: [flinch, swing("claw")] });
    let state = cast(rules, start, "Lance", 15).state;
    if (state.window) state = passWindow(rules, state, "dummy").state;
    state = play(rules, state, { actorId: "hero", optionId: "end-turn", targetIds: [] }).state;
    if (state.window) state = passWindow(rules, state, "dummy").state;
    state = play(rules, state, { actorId: "dummy", optionId: "end-turn", targetIds: [] }).state;
    assert.equal(state.window?.kind, "reaction", "the landing asks first");
    const reopened = JSON.parse(JSON.stringify(state)) as RulesetEncounterState;
    const done = passWindow(rules, reopened, "dummy");
    assert.equal(mine(done.events).length, 1);
    assert.equal(mine(done.events)[0]!.bonuses, undefined);
    assert.equal(who(done.state, "hero").flags.attacks, 1, "counted once");
  }

  // ── The fight: what an action costs ──
  {
    /** Entries of the spells catalog: each a use that does little, at a price. */
    const priced = (id: string, label: string, mechanics: Record<string, unknown>, row: Record<string, unknown> = {}) =>
      ({
        id,
        label,
        rows: [{ list: "spells", values: { name: label, level: 0, prepared: true, ...row } }],
        mechanics: {
          kind: "attack",
          range: 60,
          autoHit: false,
          attackRoll: true,
          amount: { dice: "1d4" },
          damageType: "fire",
          ...mechanics,
        },
      }) as unknown as RulesetCatalogEntry;
    const pricedSpells = [
      priced("bolt", "Bolt", { actions: 2 }),
      priced("storm", "Storm", { actions: 3 }),
      priced("over", "Over", { actions: 3 }, { cost: 2 }),
      priced("column", "Column", {}, { cost: 2 }),
      priced("blank", "Blank", {}),
      priced("nought", "Nought", {}, { cost: 0 }),
      priced("minus", "Minus", {}, { cost: -1 }),
      priced("half", "Half", {}, { cost: 2.5 }),
      priced("words", "Words", {}, { cost: "2" }),
      priced("eleven", "Eleven", {}, { cost: 11 }),
      priced("freebie", "Freebie", { free: true }, { cost: 2 }),
      priced("slow", "Slow", { actions: 2, castingRounds: 2 }),
      priced("held", "Held", { actions: 2, concentration: true, repeats: { budget: "action" } }),
      priced("great", "Great", { actions: 3, cost: [{ pool: "slots_1", amount: 1 }] }, { level: 1 }),
      priced("minor", "Minor", { cost: [{ pool: "slots_1", amount: 1 }] }, { level: 1 }),
      {
        id: "copycat",
        label: "Copycat",
        rows: [{ list: "spells", values: { name: "Copycat", level: 0, prepared: true } }],
        mechanics: { kind: "utility", actions: 2, duplicates: { catalog: "spells", upTo: 1 } },
      } as unknown as RulesetCatalogEntry,
    ];
    const feature = (id: string, label: string, mechanics: Record<string, unknown>) =>
      ({
        id,
        label,
        rows: [{ list: "features", values: { name: label } }],
        mechanics: { kind: "utility", ...mechanics },
      }) as unknown as RulesetCatalogEntry;
    const pricedFeatures = [
      feature("quicken", "Quicken", { alters: { catalogs: ["spells"], budget: { from: "action", to: "bonus" } } }),
      feature("nerve", "Nerve", { actions: 2, rescue: { roll: "saves", by: "success", budget: "reaction" } }),
    ];
    const costRules = (edit?: (document: Record<string, any>) => void) =>
      rulesOf(false, (document) => {
        document.combat.economy.budgets[0].count = 3;
        document.combat.economy.budgets.push({ id: "quick", label: "Quick", per: "turn", count: 0 });
        document.combat.standardCosts = { ready: 2 };
        document.combat.abilities[0].actions = { column: "cost" };
        document.sheet.lists
          .find((one: any) => one.id === "spells")
          .columns.push({
            id: "cost",
            label: "Cost",
            min: -5,
            max: 20,
            type: "number",
          });
        for (const id of ["drained", "hastened", "spent", "netted", "bond"])
          document.sheet.live.conditions.push({ id, label: id });
        document.combat.conditions.push(
          { condition: "drained", budgets: [{ budget: "action", flat: -1 }] },
          { condition: "spent", budgets: [{ budget: "action", flat: -2 }] },
          {
            condition: "hastened",
            budgets: [{ budget: "quick", flat: 1 }],
            grants: { budget: "quick", attacks: true, items: true, standard: ["ready", "dash"] },
          },
          { condition: "netted", cutFree: { defense: 5, health: 50 } },
          { condition: "bond", lendsStrikes: { budget: "reaction" } },
        );
        document.combat.contests.find((one: any) => one.id === "taunt").actions = 2;
        document.combat.contests.push({
          id: "seize",
          label: "Seize",
          budget: "action",
          actions: 2,
          strike: true,
          attacker: { checks: ["might"] },
          onWin: { applies: [{ condition: "blinded" }] },
          difficulty: 5,
        });
        document.catalogs.find((one: any) => one.id === "spells").entries = structuredClone(pricedSpells).filter(
          (entry) => entry.id !== "words" && entry.id !== "half", // refused in a package; a sheet may hold them
        );
        document.catalogs.push({ id: "knacks", label: "Knacks", feeds: ["features"], entries: pricedFeatures });
        document.catalogs
          .find((one: any) => one.id === "kit")
          .entries.push({
            id: "salve",
            label: "Salve",
            item: {
              category: "gear",
              use: { kind: "heal", budget: "action", actions: 2, targets: "self", amount: { dice: "1d4" } },
            },
          });
        edit?.(document);
      });
    const prices = costRules();
    const costFight = (
      options: {
        rule?: RulesetDefinition;
        strikes?: number;
        conditions?: string[];
        foeActions?: unknown[];
        foe?: Record<string, unknown>;
        spells?: RulesetCatalogEntry[];
        items?: unknown[];
      } = {},
    ): RulesetEncounterState => {
      const rule = options.rule ?? prices;
      const kit = rule.catalogs!.find((catalog) => catalog.id === "kit")!.entries!;
      const row = (catalog: string, list: string, entries: RulesetCatalogEntry[]) =>
        entries.flatMap((entry) =>
          rowsFromCatalogEntry(catalog, entry).flatMap((one) => (one.list === list ? [one.row] : [])),
        );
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
              fields: {
                level: 1,
                ac: 12,
                speed: 30,
                hp_max: 200,
                spellcasting_ability: "int",
                attacks_per_action: options.strikes ?? 1,
                ...(options.items ? { slots_max_1: 4 } : {}),
              },
              lists: {
                attacks: [{ name: "Longsword", ability: "str", proficient: true, bonus: 7, damage: "1d8", reach: 5 }],
                spells: row("spells", "spells", options.spells ?? pricedSpells),
                features: row("knacks", "features", pricedFeatures),
              },
            }),
            live: {},
            catalogs: { spells: options.spells ?? pricedSpells, knacks: pricedFeatures },
            items: [
              { item: kit.find((entry) => entry.id === "salve")!.item!, quantity: 1, worn: false, name: "Salve" },
              ...((options.items ?? []) as never[]),
            ],
          },
          {
            id: "dummy",
            name: "Dummy",
            side: "enemy",
            block: stats(options.foeActions ?? [swing("claw")], options.foe),
          },
        ],
        board: { grid: grid(20, 10), placements: { hero: { x: 2, y: 5 }, dummy: { x: 3, y: 5 } } },
      });
      state.order = ["hero", "dummy"];
      state.turn = 0;
      for (const condition of options.conditions ?? [])
        who(state, "hero").tracked.push({ condition, rounds: null } as never);
      return state;
    };
    const left = (state: RulesetEncounterState, id = "hero", budget = "action") => who(state, id).budgets[budget];
    const menu = (state: RulesetEncounterState, id = "hero", rule = prices) => rulesetCombatOptions(rule, state, id);
    const called = (state: RulesetEncounterState, label: string, id = "hero", rule = prices) =>
      menu(state, id, rule).find((one) => one.label === label && !one.ready);
    const idOf = (state: RulesetEncounterState, label: string, id = "hero") => {
      const action = who(state, id).actions.find((one) => one.label === label);
      assert.ok(action, `${id} holds ${label}`);
      return action.id;
    };
    const take = (state: RulesetEncounterState, label: string, more: Partial<RulesetCombatChoice> = {}, id = "hero") =>
      play(
        prices,
        state,
        { actorId: id, optionId: idOf(state, label, id), targetIds: [id === "hero" ? "dummy" : "hero"], ...more },
        12,
        12,
        12,
      );
    const dash = (state: RulesetEncounterState, name = "dash") =>
      play(prices, state, { actorId: "hero", optionId: `standard:${name}`, targetIds: [] });
    /** A choice the menu does not hold: refused for `reason`, the fight as it was handed in. */
    const refuses = (state: RulesetEncounterState, optionId: string, reason: string, actorId = "hero") => {
      const before = structuredClone(state);
      const step = applyRulesetCombatChoice(
        prices,
        state,
        { actorId, optionId, targetIds: [actorId === "hero" ? "dummy" : "hero"] },
        dice(12),
      );
      assert.deepEqual(
        step.events.map((event) => [event.type, event.type === "refused" ? event.reason : ""]),
        [["refused", reason]],
        `${optionId} is refused`,
      );
      assert.deepEqual(step.state, before, "and nothing is spent");
      assert.deepEqual(state, before, "nor in the fight handed in");
    };
    const spentEvents = (events: RulesetCombatEvent[], id = "hero") =>
      events.flatMap((event) => (event.type === "budget" && event.actorId === id ? [[event.budget, event.left]] : []));
    const round = (state: RulesetEncounterState) => {
      const events: RulesetCombatEvent[] = [];
      let now = state;
      for (const actorId of ["hero", "dummy"]) {
        const step = play(prices, now, { actorId, optionId: "end-turn", targetIds: [] }, 15, 15);
        now = step.state;
        events.push(...step.events);
      }
      return { state: now, events };
    };

    // Three actions: one on a Dash, two on a spell, and no Strike after it.
    {
      const state = costFight();
      assert.equal(called(state, "Bolt")?.price, 2, "the option says its price");
      assert.equal("price" in called(state, "Longsword")!, false, "a price of one is not said");
      const dashed = dash(state).state;
      assert.equal(left(dashed), 2);
      const cast = take(dashed, "Bolt");
      assert.equal(left(cast.state), 0);
      assert.deepEqual(spentEvents(cast.events), [["action", 0]], "one spend of two");
      assert.equal(called(cast.state, "Longsword"), undefined, "no Strike after it");
      refuses(cast.state, idOf(cast.state, "Longsword"), "no-budget");
    }
    // Three Strikes.
    {
      let state = costFight();
      for (const now of [2, 1, 0]) {
        state = take(state, "Longsword").state;
        assert.equal(left(state), now);
      }
    }
    // A Strike, then a spell of three.
    {
      const state = take(costFight(), "Longsword").state;
      assert.equal(called(state, "Storm"), undefined, "not offered with two left");
      refuses(state, idOf(state, "Storm"), "short-budget");
      assert.equal(left(state), 2);
      assert.equal(left(take(costFight(), "Storm").state), 0, "and all three pay for it");
    }
    // One action fewer from a condition, then a spell of two.
    {
      const state = round(costFight({ conditions: ["drained"] })).state;
      assert.equal(left(state), 2);
      assert.equal(left(take(state, "Bolt").state), 0);
    }
    // Something free first.
    {
      const state = costFight();
      const free = called(state, "Freebie")!;
      assert.equal(free.budget, undefined);
      assert.equal("price" in free, false, "free is free, whatever its column says");
      const after = take(state, "Freebie").state;
      assert.equal(left(after), 3);
      assert.equal(left(take(after, "Bolt").state), 1);
    }
    // Two budgets never pay for one thing together; a grant that holds the whole price does.
    {
      const state = round(costFight({ conditions: ["hastened"] })).state;
      assert.equal(left(state, "hero", "quick"), 1);
      who(state, "hero").budgets.action = 1;
      assert.equal(called(state, "Bolt"), undefined);
      assert.equal(called(state, "Salve"), undefined, "an item's use the grant would pay for one of");
      refuses(state, idOf(state, "Bolt"), "short-budget");
      refuses(state, idOf(state, "Salve"), "short-budget");
      who(state, "hero").budgets.quick = 2;
      const salve = called(state, "Salve");
      assert.deepEqual([salve?.budget, salve?.price], ["quick", 2], "all of it from the grant");
      const used = take(state, "Salve", { targetIds: ["hero"] }).state;
      assert.deepEqual([left(used), left(used, "hero", "quick")], [1, 0]);
    }
    // A standard action granted on another budget costs one of it, whatever it costs of its own.
    {
      const rule = costRules((document) => void (document.combat.standardCosts = { ready: 2, dash: 2 }));
      const state = round(costFight({ rule, conditions: ["hastened"] })).state;
      assert.equal(left(state, "hero", "quick"), 1);
      assert.equal(menu(state, "hero", rule).find((one) => one.id === "standard:dash")?.price, 2);
      const granted = menu(state, "hero", rule).find((one) => one.id === "standard:dash@quick");
      assert.ok(granted && !("price" in granted));
      assert.equal(
        left(
          play(rule, state, { actorId: "hero", optionId: "standard:dash@quick", targetIds: [] }).state,
          "hero",
          "quick",
        ),
        0,
      );
    }
    // An entry's own number, then its row's column, then one.
    for (const [label, price] of [
      ["Over", 3],
      ["Column", 2],
      ["Blank", 1],
      ["Nought", 1],
      ["Minus", 1],
      ["Half", 1],
      ["Words", 1],
      ["Eleven", 1],
      ["Salve", 2],
    ] as const) {
      const state = costFight();
      assert.equal(called(state, label)?.price, price > 1 ? price : undefined, `${label}: offered at its price`);
      assert.equal(who(state, "hero").actions.find((one) => one.label === label)?.price, price > 1 ? price : undefined);
      const targetIds = [label === "Salve" ? "hero" : "dummy"];
      assert.equal(left(take(state, label, { targetIds }).state), 3 - price, `${label} costs ${price}`);
    }
    // An entry a condition lets its holder use, and one stored in a creature, read the entry's own row.
    {
      const rule = costRules((document) => {
        document.sheet.live.conditions.push({ id: "gifted", label: "Gifted" });
        document.combat.conditions.push({ condition: "gifted", actions: ["spells/column", "spells/blank"] });
      });
      const state = costFight({ rule, conditions: ["gifted"] });
      const granted = (ref: string) => menu(state, "hero", rule).find((one) => one.id === `granted:gifted:${ref}`);
      assert.equal(granted("spells/column")?.price, 2);
      assert.equal(granted("spells/blank")?.price, undefined);
      const used = play(
        rule,
        state,
        { actorId: "hero", optionId: granted("spells/column")!.id, targetIds: ["dummy"] },
        12,
        12,
      );
      assert.equal(left(used.state), 1);
      const keeper = createRulesetEncounter({
        definition: rule,
        seed: 1,
        roller: () => 10,
        bestiary: { spells: pricedSpells },
        combatants: [
          {
            id: "keeper",
            name: "Keeper",
            side: "enemy",
            block: stats([], { stores: { catalogs: ["spells"] } }),
            stored: [
              { entry: "spells/column", label: "Column", level: 0, toHit: 9 },
              { entry: "spells/blank", label: "Blank", level: 0, toHit: 9 },
            ],
          },
          { id: "knight", name: "Knight", side: "party", block: stats([]) },
        ],
      });
      keeper.order = ["keeper", "knight"];
      keeper.turn = 0;
      const kept = (n: number) => menu(keeper, "keeper", rule).find((one) => one.id === `stored:self:${n}`);
      assert.equal(kept(0)?.price, 2);
      assert.ok(kept(1) && !("price" in kept(1)!));
      const cast = play(rule, keeper, { actorId: "keeper", optionId: kept(0)!.id, targetIds: ["knight"] }, 12);
      assert.equal(left(cast.state, "keeper"), 1);
    }
    // An entry cast through one that duplicates others is paid for as that one is, dearer or cheaper.
    for (const label of ["Copycat: Great", "Copycat: Minor"]) {
      assert.equal(called(costFight(), label)?.price, 2, label);
      assert.equal(left(take(costFight(), label).state), 1, label);
    }
    // A free entry too: dear through a dear one, and free only through a free one.
    for (const free of [false, true]) {
      const trick = priced("trick", "Trick", { free: true, cost: [{ pool: "slots_1", amount: 1 }] }, { level: 1 });
      const entries = structuredClone([...pricedSpells, trick]);
      const copycat = entries.find((entry) => entry.id === "copycat")!.mechanics as Record<string, unknown>;
      if (free) {
        delete copycat.actions;
        copycat.free = true;
      }
      const state = costFight({ spells: entries });
      const copied = called(state, "Copycat: Trick")!;
      assert.deepEqual([copied.budget, copied.price], free ? [undefined, undefined] : ["action", 2]);
      assert.equal(left(take(state, "Copycat: Trick").state), free ? 3 : 1);
    }
    // A creature's spell with variants: one that writes no row costs what its spell's row says, as on a sheet.
    {
      const kinds = [
        { ...priced("orb", "Orb", {}, { cost: 2 }), variants: ["orb-fire", "orb-cold"] },
        { ...priced("orb-fire", "Orb of Fire", {}), variantOf: "orb", rows: undefined },
        { ...priced("orb-cold", "Orb of Cold", { actions: 3 }), variantOf: "orb", rows: undefined },
      ] as unknown as RulesetCatalogEntry[];
      const onQuick = costRules(
        (document) => void (document.combat.abilities.find((one: any) => one.list === "spells").budget = "quick"),
      );
      const state = createRulesetEncounter({
        definition: onQuick,
        seed: 1,
        roller: () => 10,
        bestiary: { spells: kinds },
        combatants: [
          {
            id: "mage",
            name: "Mage",
            side: "enemy",
            block: stats([], { spellcasting: { toHit: 6, spells: [{ entry: "spells/orb" }] } }),
          },
          { id: "knight", name: "Knight", side: "party", block: stats([]) },
        ],
      });
      state.order = ["mage", "knight"];
      state.turn = 0;
      who(state, "mage").budgets.quick = 3;
      assert.deepEqual(
        menu(state, "mage", onQuick).flatMap((one) =>
          one.id.startsWith("spells/") ? [[one.id, one.budget, one.price]] : [],
        ),
        [
          ["spells/orb", "quick", 2],
          ["spells/orb-fire", "quick", 2],
          ["spells/orb-cold", "quick", 3],
        ],
      );
    }
    // One stored in a ring or in a creature is paid for the same way, as it is stored and as a fight starts.
    {
      const slot = { cost: [{ pool: "slots_1", amount: 1 }] };
      const kinds = [
        { ...priced("orb", "Orb", slot, { level: 1, cost: 2 }), variants: ["orb-fire", "orb-cold"] },
        { ...priced("orb-fire", "Orb of Fire", slot), variantOf: "orb", rows: undefined },
        { ...priced("orb-cold", "Orb of Cold", { ...slot, actions: 3 }), variantOf: "orb", rows: undefined },
      ] as unknown as RulesetCatalogEntry[];
      const ring = {
        item: { category: "gear", stores: { catalogs: ["spells"], levels: 5 } },
        quantity: 1,
        worn: true,
        name: "Ring",
        storedEntries: [{ entry: "spells/orb-fire", label: "Orb of Fire", level: 1, toHit: 6 }],
      };
      const state = costFight({ spells: kinds, items: [ring] });
      assert.equal(called(state, "Ring: Orb of Fire")?.price, 2, "held as the fight starts");
      const onQuick = costRules(
        (document) => void (document.combat.abilities.find((one: any) => one.list === "spells").budget = "quick"),
      );
      const budgeted = who(costFight({ rule: onQuick, spells: kinds, items: [ring] }), "hero");
      assert.equal(
        budgeted.actions.find((one) => one.label === "Ring: Orb of Fire")?.budget,
        "quick",
        "its list's budget",
      );
      for (const [label, price] of [
        ["Orb of Fire", 2],
        ["Orb of Cold", 3],
      ] as const) {
        const place = called(state, label)!.storesIn![0]!;
        const kept = take(state, label, { targetIds: [], storesIn: { holderId: place.holderId, item: place.item } });
        assert.ok(kept.events.some((event) => event.type === "stored"));
        const added = who(kept.state, "hero").actions.find((one) => one.id.startsWith("stored:1:+"))!;
        assert.deepEqual([added.label, added.price], [`Ring: ${label}`, price]);
      }
    }
    // And one a condition lets its holder use: its spell's row and list, unless it says otherwise itself.
    {
      // A catalog holds an entry with no rows only where picking it grants something.
      const bare = { rows: undefined, grants: { sets: { level: 1 } } };
      const kinds = [
        { ...priced("orb", "Orb", {}, { cost: 2 }), variants: ["orb-fire", "orb-cold"] },
        { ...priced("orb-fire", "Orb of Fire", {}), variantOf: "orb", ...bare },
        { ...priced("orb-cold", "Orb of Cold", { actions: 3, budget: "action" }), variantOf: "orb", ...bare },
      ] as unknown as RulesetCatalogEntry[];
      const rule = costRules((document) => {
        document.combat.abilities.find((one: any) => one.list === "spells").budget = "quick";
        document.sheet.live.conditions.push({ id: "gifted", label: "Gifted" });
        document.combat.conditions.push({ condition: "gifted", actions: ["spells/orb-fire", "spells/orb-cold"] });
        document.catalogs.find((one: any) => one.id === "spells").entries = JSON.parse(JSON.stringify(kinds));
      });
      const state = costFight({ rule, spells: kinds, conditions: ["gifted"] });
      const granted = () =>
        menu(state, "hero", rule).flatMap((one) =>
          one.id.startsWith("granted:gifted:") ? [[one.label, one.budget, one.price]] : [],
        );
      who(state, "hero").budgets.quick = 2;
      assert.deepEqual(granted(), [
        ["Orb of Fire", "quick", 2],
        ["Orb of Cold", "action", 3],
      ]);
      who(state, "hero").budgets.quick = 1;
      assert.deepEqual(granted(), [["Orb of Cold", "action", 3]], "one left does not pay two");
    }
    // Readying at two with one left is off the menu, while Dodge is still on it.
    {
      const readied = (state: RulesetEncounterState) => menu(state).filter((one) => one.ready);
      const state = costFight();
      assert.ok(readied(state).length > 0 && readied(state).every((one) => one.price === 2));
      assert.ok(readied(state).some((one) => one.ready!.label === "Longsword"));
      assert.ok(
        readied(state).some((one) => one.ready!.optionId === RULESET_MOVE_OPTION),
        "a walk may be readied",
      );
      for (const dear of ["Bolt", "Storm", "Column", "Taunt", "Salve"])
        assert.equal(
          readied(state).some((one) => one.ready!.label === dear),
          false,
          `${dear} costs more than one`,
        );
      refuses(state, `ready:${idOf(state, "Bolt")}@comes`, "unknown-option");
      const one = take(take(state, "Longsword").state, "Longsword").state;
      assert.equal(left(one), 1);
      assert.deepEqual(readied(one), []);
      assert.ok(called(one, "dodge"), "Dodge is still offered");
      refuses(one, `ready:${idOf(one, "Longsword")}@comes`, "short-budget");
      // Paid for when it is readied, and nothing more of it when it goes off.
      const option = readied(state).find((entry) => entry.ready!.label === "Longsword" && entry.ready!.on === "acts")!;
      const set = play(prices, state, { actorId: "hero", optionId: option.id, targetIds: [] });
      assert.equal(left(set.state), 1);
      assert.deepEqual(spentEvents(set.events), [["action", 1]]);
      const turned = play(prices, set.state, { actorId: "hero", optionId: "end-turn", targetIds: [] }).state;
      const clawed = play(prices, turned, { actorId: "dummy", optionId: "claw", targetIds: ["hero"] }, 1);
      assert.equal(clawed.state.window?.trigger.kind, "readied");
      const fired = play(
        prices,
        clawed.state,
        {
          actorId: "hero",
          optionId: RULESET_READIED_OPTION,
          targetIds: ["dummy"],
          window: clawed.state.window!.id,
        },
        15,
      );
      assert.equal(attacksIn(fired.events).length, 1);
      assert.deepEqual([left(fired.state), left(fired.state, "hero", "reaction")], [1, 0]);
    }
    // Any standard action by its name, and one whose price is out of reach leaves the next ones on.
    {
      const rule = costRules((document) => void (document.combat.standardCosts = { dash: 4, disengage: 3 }));
      const state = costFight({ rule });
      assert.equal(called(state, "dash", "hero", rule), undefined);
      assert.equal(called(state, "disengage", "hero", rule)?.price, 3);
      const dodge = called(state, "dodge", "hero", rule);
      assert.ok(dodge, "Dodge is still offered");
      assert.equal(dodge.price, undefined);
      const step = applyRulesetCombatChoice(
        rule,
        state,
        { actorId: "hero", optionId: "standard:dash", targetIds: [] },
        dice(),
      );
      assert.deepEqual(
        step.events.map((event) => event.type === "refused" && event.reason),
        ["short-budget"],
      );
      const away = play(rule, state, { actorId: "hero", optionId: "standard:disengage", targetIds: [] });
      assert.equal(left(away.state), 0);
    }
    // A contest of two.
    {
      const state = costFight();
      assert.equal(called(state, "Taunt")?.price, 2);
      const taunted = take(state, "Taunt").state;
      assert.equal(left(taunted), 1);
      assert.equal(called(taunted, "Taunt"), undefined);
      refuses(taunted, "contest:taunt", "short-budget");
    }
    // One spend that buys three strikes costs its price once: an attack, and a contest that is a strike.
    for (const label of ["Longsword", "Seize"]) {
      let state = costFight({ strikes: 3 });
      if (label === "Longsword") who(state, "hero").actions.find((one) => one.label === label)!.price = 2;
      assert.equal(called(state, label)?.price, 2);
      state = take(state, label).state;
      assert.deepEqual([left(state), who(state, "hero").strikesLeft], [1, 2], `${label}: two spent, two in hand`);
      const free = called(state, label)!;
      assert.deepEqual([free.budget, free.price, free.strikes], [undefined, undefined, 2]);
      for (const inHand of [1, undefined]) {
        const step = take(state, label);
        state = step.state;
        assert.deepEqual(spentEvents(step.events), []);
        assert.deepEqual([left(state), who(state, "hero").strikesLeft], [1, inHand]);
      }
    }
    // A bestiary action of two, a sequence of two, and a teleport with a strike before or after it.
    {
      const creature = (prices.catalogs![0]!.entries![0] as any).creature;
      const block = rulesetStatBlockFromCreature(prices, {
        ...creature,
        actions: [{ ...creature.actions[0], id: "lash", name: "Lash", budget: "action", actions: 2 }],
      });
      assert.equal(block?.actions[0]?.price, 2, "read off the bestiary");
      const bought = rulesetUnpricedLegendary(
        prices,
        {},
        {
          name: "Boss",
          points: 3,
          budget: "action",
          casts: false,
          actions: [{ id: "lash", name: "Lash", budget: "action", actions: 2, toHit: 5, damage: { flat: 3 } }] as never,
        },
      ).actions;
      assert.ok(bought.some((one) => one.name === "Lash" && one.signature));
      assert.ok(
        bought.every((one) => one.actions === undefined),
        "bought with points, so no price",
      );
      const start = (claw: Record<string, unknown> = {}): RulesetEncounterState => {
        const state = costFight({
          foeActions: [
            swing("claw", claw),
            swing("maul", { price: 2 }),
            { id: "flurry", name: "Flurry", budget: "action", price: 2, sequence: [{ action: "maul", times: 3 }] },
            { id: "blink", name: "Blink", budget: "action", price: 2, teleport: { distance: 40, strike: "claw" } },
          ],
        });
        state.turn = 1;
        return state;
      };
      const mauled = take(start(), "Maul", {}, "dummy");
      assert.equal(left(mauled.state, "dummy"), 1);
      refuses(mauled.state, "maul", "short-budget", "dummy");
      const flurried = take(start(), "Flurry", {}, "dummy");
      assert.equal(attacksIn(flurried.events).length, 3, "three strikes");
      assert.equal(left(flurried.state, "dummy"), 1, "paid for once");
      assert.deepEqual(spentEvents(flurried.events, "dummy"), [["action", 1]]);
      for (const [first, second, claw] of [
        ["blink", "claw"],
        ["blink:first", "blink"],
        // The strike is free by itself, and no cheaper for going first.
        ["blink:first", "blink", { free: true }],
      ] as Array<[string, string, Record<string, unknown>?]>) {
        let state = start(claw);
        for (const optionId of [first, second]) {
          const offered = menu(state, "dummy").find((one) => one.id === optionId)!;
          assert.equal(offered.price, optionId === first ? 2 : undefined, `${first}: ${optionId}`);
          const to = offered.teleport?.cells.find((cell) => Math.abs(cell.x - 2) <= 1 && Math.abs(cell.y - 5) <= 1);
          state = play(
            prices,
            state,
            { actorId: "dummy", optionId, targetIds: offered.teleport ? [] : ["hero"], ...(to ? { at: to } : {}) },
            12,
          ).state;
          assert.equal(left(state, "dummy"), 1, `${first}: one price for both halves`);
        }
      }
    }
    // A fight saved before prices: its actions cost one, and so does what it had under way.
    {
      const bare = <T>(value: T): T =>
        JSON.parse(JSON.stringify(value, (key, entry) => (key === "price" ? undefined : entry))) as T;
      const state = bare(costFight());
      assert.equal(called(state, "Bolt")?.price, undefined);
      assert.equal(left(take(state, "Bolt").state), 2);
      const begun = bare(take(costFight(), "Slow").state);
      const landed = round(begun);
      assert.equal(attacksIn(landed.events).filter((event) => event.actorId === "hero").length, 1);
      assert.equal(left(landed.state), 2);
    }
    // A use moved to another budget keeps its price there.
    {
      const state = costFight();
      const alters = [idOf(state, "Quicken")];
      assert.deepEqual(called(state, "Bolt")?.alters, undefined, "one bonus action does not pay two");
      assert.equal(called(state, "Blank")?.alters?.length, 1, "it pays one");
      const bolt = { actorId: "hero", optionId: idOf(state, "Bolt"), targetIds: ["dummy"], alters };
      const before = structuredClone(state);
      const forced = applyRulesetCombatChoice(prices, state, bolt, dice(12));
      assert.deepEqual(
        forced.events.map((event) => event.type === "refused" && event.reason),
        ["short-budget"],
      );
      assert.deepEqual(forced.state, before, "refused, nothing is spent");
      assert.deepEqual(state, before, "nor in the fight handed in");
      who(state, "hero").budgets.bonus = 2;
      assert.equal(called(state, "Bolt")?.alters?.length, 1);
      const quick = play(prices, state, bolt, 12, 12).state;
      assert.deepEqual([left(quick), left(quick, "hero", "bonus")], [3, 0]);
      who(state, "hero").budgets.action = 1;
      const needed = called(state, "Bolt")!;
      assert.deepEqual([needed.budget, needed.price, !!needed.alterNeeded], ["bonus", 2, true]);
    }
    // Made again on a budget of its own, as a cast kept up is: one of it.
    {
      const state = take(costFight(), "Held").state;
      assert.equal(left(state), 1);
      const again = menu(state).find((one) => one.again)!;
      assert.equal("price" in again, false);
      const step = play(prices, state, { actorId: "hero", optionId: again.id, targetIds: ["dummy"] }, 12, 12);
      assert.equal(left(step.state), 0);
    }
    // A cast taking rounds pays its price each turn, and one held over pays it again as it lands.
    for (const [label, conditions] of [
      ["Slow", []],
      ["Bolt", ["slowed"]],
    ] as const) {
      const cast = (state: RulesetEncounterState) =>
        play(
          prices,
          state,
          { actorId: "hero", optionId: idOf(state, label), targetIds: ["dummy"] },
          15, // the delay's own die
        );
      const begun = cast(costFight({ conditions: [...conditions] }));
      const waits = (state: RulesetEncounterState) => who(state, "hero").casting ?? who(state, "hero").delayed;
      assert.equal(left(begun.state), 1, `${label}: the first turn pays two`);
      assert.equal(waits(begun.state)?.price, 2);
      const saved = JSON.parse(JSON.stringify(begun.state)) as RulesetEncounterState;
      const landed = round(saved);
      assert.equal(attacksIn(landed.events).filter((event) => event.actorId === "hero").length, 1, `${label} lands`);
      assert.equal(left(landed.state), 1, `${label}: the next turn pays two`);
      assert.deepEqual(spentEvents(landed.events), [["action", 1]]);
      assert.equal(waits(landed.state), undefined);
      // With one left to pay with, it is lost and the one is kept.
      const short = structuredClone(begun.state);
      who(short, "hero").tracked.push({ condition: "spent", rounds: null } as never);
      const lost = round(short);
      assert.equal(attacksIn(lost.events).filter((event) => event.actorId === "hero").length, 0);
      assert.ok(lost.events.some((event) => "outcome" in event && event.outcome === "lost"));
      assert.deepEqual([left(lost.state), waits(lost.state)], [1, undefined], `${label}: lost, nothing spent`);
    }
    // A reaction of two: asked only of one who holds two, and spent whole.
    {
      const rule = costRules((document) => {
        document.combat.economy.budgets.find((one: any) => one.id === "reaction").count = 2;
      });
      const start = (reactions: number) => {
        const state = costFight({ rule, foeActions: [{ ...parry, price: 2 }], foe: { defense: 10 } });
        who(state, "dummy").budgets.reaction = reactions;
        return state;
      };
      const hit = (state: RulesetEncounterState) =>
        play(rule, state, { actorId: "hero", optionId: idOf(state, "Longsword"), targetIds: ["dummy"] }, 15);
      assert.equal(hit(start(1)).state.window, undefined, "one left answers nothing");
      const asked = hit(start(2)).state;
      const offered = rulesetWindowOptions(rule, asked, "dummy")[0]!;
      assert.deepEqual([offered.label, offered.price], ["Parry", 2]);
      const answer = { actorId: "dummy", optionId: offered.id, targetIds: [], window: asked.window!.id };
      const answered = play(rule, asked, answer);
      assert.equal(left(answered.state, "dummy", "reaction"), 0);
      assert.deepEqual(spentEvents(answered.events, "dummy"), [["reaction", 0]]);
      // Spent on something else while the window stood open.
      const raced = structuredClone(asked);
      who(raced, "dummy").budgets.reaction = 1;
      const before = structuredClone(raced);
      const refusedStep = applyRulesetCombatChoice(rule, raced, answer, dice());
      assert.equal(refusedStep.events[0]?.type, "refused");
      assert.equal(refusedStep.state, raced);
      assert.deepEqual(raced, before, "the reaction left is kept");
      assert.deepEqual(rulesetWindowOptions(rule, raced, "dummy"), [], "and no longer on the window's menu");
      // Spent by itself when a roll fails: its price of the reactions, or not at all.
      for (const [reactions, rescued] of [
        [2, true],
        [1, false],
      ] as const) {
        const state = costFight({
          rule,
          foeActions: [
            {
              id: "gaze",
              name: "Gaze",
              budget: "action",
              range: 60,
              save: { save: "dex_save", difficulty: 25, onSuccess: "none" },
              damage: { count: 1, sides: 6, flat: 0 },
            },
          ],
        });
        state.turn = 1;
        who(state, "hero").budgets.reaction = reactions;
        const gazed = play(rule, state, { actorId: "dummy", optionId: "gaze", targetIds: ["hero"] }, 2);
        assert.equal(
          gazed.events.some((event) => event.type === "rescued"),
          rescued,
        );
        assert.equal(left(gazed.state, "hero", "reaction"), rescued ? 0 : 1);
      }
    }
    // A strike given up for a called creature's: the price of the attack action it comes out of.
    {
      const start = (actions: number, inHand?: number) => {
        const state = costFight({ strikes: 2, conditions: ["bond"] });
        const hero = who(state, "hero");
        hero.actions.find((one) => one.label === "Longsword")!.price = 2;
        hero.budgets.action = actions;
        if (inHand) hero.strikesLeft = inHand;
        const pet = structuredClone(who(state, "dummy"));
        Object.assign(pet, { id: "pet", name: "Pet", side: "party", calledBy: "hero", x: 3, y: 6 });
        state.combatants.push(pet);
        state.order.push("pet");
        return state;
      };
      const lent = (state: RulesetEncounterState) => menu(state).find((one) => one.lend);
      const give = (state: RulesetEncounterState) =>
        play(prices, state, { actorId: "hero", optionId: lent(state)!.id, targetIds: ["dummy"] }, 12).state;
      assert.equal(lent(start(1)), undefined, "one action does not pay two");
      const shown = (state: RulesetEncounterState) => [lent(state)!.budget, lent(state)!.price];
      assert.deepEqual(shown(start(3)), ["action", 2], "the menu says what it spends");
      assert.deepEqual(shown(start(1, 1)), [undefined, undefined], "and nothing for a strike in hand");
      refuses(start(1), "lend:pet:claw", "short-budget");
      refuses(start(0), "lend:pet:claw", "no-budget");
      // A second attack out of the same budget pays where the first costs more than is left.
      const cheaper = start(1);
      const sword = who(cheaper, "hero").actions.find((one) => one.label === "Longsword")!;
      who(cheaper, "hero").actions.push({
        ...structuredClone(sword),
        id: "attack:9:9",
        label: "Jab",
        price: 1,
        strikes: 1,
      });
      assert.deepEqual(shown(cheaper), [undefined, undefined], "one that costs one is offered as it always was");
      // With the pet's reaction gone it is the pet that has nothing left, whatever the sword costs.
      const tired = structuredClone(cheaper);
      who(tired, "pet").budgets.reaction = 0;
      refuses(tired, "lend:pet:claw", "no-budget");
      // Nor does one lying where it was dropped stand in.
      const dropped = structuredClone(cheaper);
      who(dropped, "hero").dropped = [{ key: "attack:9:9", label: "Jab" }];
      refuses(dropped, "lend:pet:claw", "short-budget");
      // Nor does one the lender could not choose on this turn: a lair's, on another count.
      const lair = structuredClone(cheaper);
      who(lair, "hero").actions.find((one) => one.label === "Jab")!.lair = true;
      assert.equal(lent(lair), undefined, "a lair attack pays for nothing on its holder's own turn");
      refuses(lair, "lend:pet:claw", "short-budget");
      // Nor does one that costs nothing: taking it is no attack action given up.
      const unpaid = structuredClone(cheaper);
      who(unpaid, "hero").actions.find((one) => one.label === "Jab")!.free = true;
      assert.equal(lent(unpaid), undefined, "a free attack pays for nothing");
      refuses(unpaid, "lend:pet:claw", "short-budget");
      const jabbed = give(cheaper);
      assert.deepEqual([left(jabbed), who(jabbed, "hero").strikesLeft], [0, undefined], "its own price and strikes");
      // One out of another budget is no attack action, and does not stand in.
      const aside = start(1);
      who(aside, "hero").actions.push({ ...structuredClone(sword), id: "attack:9:9", price: 1, budget: "bonus" });
      assert.equal(lent(aside), undefined);
      const given = give(start(3));
      assert.deepEqual(
        [left(given), who(given, "hero").strikesLeft, left(given, "pet", "reaction")],
        [1, 1, 0],
        "two for the attack action, one of the pet's reactions",
      );
      const free = give(start(1, 1));
      assert.deepEqual([left(free), who(free, "hero").strikesLeft], [1, undefined], "a strike in hand is free");
    }
    // An item's use that rolls to hit and rolls on a table is one attack: its row strikes at the place it took.
    {
      const strike = { kind: "attack", budget: "action", range: 60, attackRoll: true, toHit: { bonus: 5 } };
      const bolt = { ...strike, amount: { dice: "1d4" }, damageType: "fire" };
      for (const use of [
        { ...bolt, rollsTable: true },
        { kind: "utility", targets: "any", budget: "action", range: 60, rollsTable: true },
      ]) {
        const rod = {
          item: { category: "gear", use, useTable: [{ weight: 1, label: "Bolt", use: bolt }] },
          quantity: 1,
          worn: false,
          name: "Rod",
        };
        const rule = costRules((document) => void (document.combat.attackRoll.multipleAttack = { steps: [-5, -10] }));
        let state = costFight({ rule, items: [rod] });
        const penalties: unknown[] = [];
        for (let n = 0; n < 3; n++) {
          const step = play(rule, state, { actorId: "hero", optionId: "use:1", targetIds: ["dummy"] }, 1, 12, 2);
          penalties.push(...attacksIn(step.events).map((event) => event.bonuses));
          state = step.state;
        }
        assert.deepEqual(penalties, [undefined, [place(2, -5)], [place(3, -10)]], use.kind);
        assert.equal(who(state, "hero").flags.attacks, 3);
      }
    }
    // A row that swings its user's weapon round them takes that place too, and is not counted again.
    {
      const strike = { kind: "attack", budget: "action", range: 60, attackRoll: true, toHit: { bonus: 5 } };
      const swing = { kind: "utility", strikesWith: "melee", area: { shape: "burst", size: 5, around: true } };
      const rule = costRules((document) => void (document.combat.attackRoll.multipleAttack = { steps: [-5, -10] }));
      for (const use of [
        { ...strike, amount: { dice: "1d4" }, damageType: "fire", rollsTable: true },
        { kind: "utility", targets: "any", budget: "action", range: 60, rollsTable: true },
      ]) {
        const rod = {
          item: { category: "gear", use, useTable: [{ weight: 1, label: "Swing", use: swing }] },
          quantity: 1,
          worn: false,
          name: "Rod",
        };
        let state = costFight({ rule, items: [rod] });
        const penalties: unknown[] = [];
        for (let n = 0; n < 3; n++) {
          const step = play(rule, state, { actorId: "hero", optionId: "use:1", targetIds: ["dummy"] }, 1, 12, 2);
          penalties.push(...attacksIn(step.events).map((event) => event.bonuses));
          state = step.state;
        }
        assert.deepEqual(penalties, [undefined, [place(2, -5)], [place(3, -10)]], use.kind);
        assert.equal(who(state, "hero").flags.attacks, 3);
      }
    }
    // A blow at a net pays what a blow pays.
    {
      const state = costFight({ conditions: ["netted"] });
      who(state, "hero").actions.find((one) => one.label === "Longsword")!.price = 2;
      const cut = take(state, "Longsword", { targetIds: [], cut: { holderId: "hero", condition: "netted" } });
      assert.ok(cut.events.some((event) => event.type === "cut"));
      assert.equal(left(cut.state), 1);
    }
    // A cast bought with points is lent its whole price, shows none, and spends nothing of its maker's turn.
    {
      const rule = costRules();
      const state = createRulesetEncounter({
        definition: rule,
        seed: 1,
        roller: () => 10,
        bestiary: { spells: pricedSpells },
        combatants: [
          {
            id: "lich",
            name: "Lich",
            side: "enemy",
            block: {
              ...stats([
                { id: "cast", name: "Cast", budget: "action", signature: { cost: 1 }, casting: { cantripsOnly: true } },
              ]),
              signaturePoints: 3,
              spellcasting: {
                toHit: 12,
                saveDifficulty: 20,
                spells: [{ entry: "spells/storm" }, { entry: "spells/column" }, { entry: "spells/blank" }],
              },
            } as unknown as RulesetStatBlock,
          },
          { id: "knight", name: "Knight", side: "party", block: stats([]) },
          { id: "page", name: "Page", side: "party", block: stats([]) },
        ],
        board: {
          grid: grid(20, 10),
          placements: { lich: { x: 2, y: 5 }, knight: { x: 6, y: 5 }, page: { x: 6, y: 6 } },
        },
      });
      state.order = ["lich", "knight", "page"];
      state.turn = 0;
      assert.equal(called(state, "Storm", "lich", rule)?.price, 3);
      assert.equal(called(state, "Column", "lich", rule)?.price, 2, "a creature's spell reads the entry's own row");
      const spent = play(rule, state, { actorId: "lich", optionId: "spells/column", targetIds: ["knight"] }, 12).state;
      assert.equal(left(spent, "lich"), 1);
      const passed = endTurn(rule, spent).state;
      const window = passed.window ? passed : endTurn(rule, passed).state;
      assert.equal(window.window?.kind, "signature");
      const offers = rulesetWindowOptions(rule, window, "lich");
      const storm = offers.find((one) => one.id === "cast>spells/storm");
      assert.ok(storm, "the dearest spell is offered with one action left");
      assert.ok(
        offers.every((one) => one.budget === undefined && !("price" in one)),
        "bought with points, so no price in actions",
      );
      const cast = play(
        rule,
        window,
        { actorId: "lich", optionId: storm.id, targetIds: ["knight"], window: window.window!.id },
        14,
      );
      assert.equal(attacksIn(cast.events).length, 1);
      assert.equal(left(cast.state, "lich"), 1, "its own turn's budget is untouched");
      assert.equal(who(cast.state, "lich").signature?.points, 2);
    }
    // The menu and the rules agree: whatever is offered can be paid for, and whatever is held but not
    // offered for want of it is refused with nothing spent.
    for (const actions of [0, 1, 2, 3]) {
      const state = costFight();
      who(state, "hero").budgets.action = actions;
      const offered = menu(state);
      for (const option of offered) {
        if (option.budget) assert.ok(left(state, "hero", option.budget)! >= (option.price ?? 1), option.id);
      }
      for (const action of who(state, "hero").actions) {
        if (action.budget !== "action" || action.free || action.again || offered.some((one) => one.id === action.id))
          continue;
        if ((action.price ?? 1) > actions) refuses(state, action.id, actions > 0 ? "short-budget" : "no-budget");
      }
    }
    // Without the keys no price is written anywhere, and everything costs one.
    {
      const plain = rulesOf(false);
      const start = heroFight({ rule: plain });
      let state = start;
      const said: unknown[] = [start, rulesetCombatOptions(plain, start, "hero")];
      for (const optionId of ["standard:dash", idOf(start, "Ray"), "attack:0:0", "contest:taunt"]) {
        const before = left(state)!;
        const step = play(plain, state, { actorId: "hero", optionId, targetIds: ["dummy"] }, 12, 12);
        assert.equal(left(step.state), before - 1, `${optionId} costs one`);
        state = step.state;
        said.push(step, rulesetCombatOptions(plain, state, "hero"));
      }
      assert.doesNotMatch(JSON.stringify(said), /"price"/);
      assert.ok(rulesetCombatOptions(plain, start, "hero").some((one) => one.ready));
    }
  }

  // ── Walking that costs an action ──
  {
    /** The ruleset the walking cases share, as a fresh document: a five-foot cell, three actions a turn,
     *  a reaction a round, a speed of 25, and walking that costs an action of the turn. */
    const walkingDocument = (options: { movementCosts?: boolean } = {}) =>
      doc((document) => {
        document.combat.distance = { label: "ft", perCell: 5 };
        document.combat.economy.budgets = [
          { id: "action", label: "Action", per: "turn", count: 3 },
          { id: "bonus", label: "Bonus action", per: "turn", count: 1 },
          { id: "reaction", label: "Reaction", per: "round", count: 1 },
          { id: "quick", label: "Quick", per: "turn", count: 0 },
        ];
        document.combat.economy.movement = { field: "speed" };
        if (options.movementCosts !== false) document.combat.economy.movementCosts = { budget: "action" };
        document.combat.opportunity = { budget: "reaction" };
        document.combat.conditions.push({
          condition: "hastened",
          budgets: [{ budget: "quick", flat: 1 }],
          grants: { budget: "quick", standard: ["dash"] },
        });
        document.sheet.live.conditions.push({ id: "hastened", label: "Hastened" });
        document.combat.conditions.push({ condition: "winged", effects: [], speeds: { fly: 50 } });
        document.sheet.live.conditions.push({ id: "winged", label: "Winged" });
        document.combat.conditions.push({ condition: "grounded", effects: ["half-move-to-stand"] });
        document.sheet.live.conditions.push({ id: "grounded", label: "Grounded" });
      });
    const costs = (edit: (document: Record<string, any>) => void) => {
      const document = walkingDocument();
      edit(document);
      return document;
    };

    const walking = accepted(walkingDocument());
    assert.deepEqual(walking.combat?.economy.movementCosts, { budget: "action" });
    assert.equal(accepted(walkingDocument({ movementCosts: false })).combat?.economy.movementCosts, undefined);

    refused(
      costs((d) => void (d.combat.economy.movementCosts = { budget: "nothing" })),
      /combat\.economy\.movementCosts\.budget.*Unknown budget "nothing"/,
    );
    refused(
      costs((d) => void (d.combat.economy.movementCosts = { budget: "reaction" })),
      /combat\.economy\.movementCosts\.budget.*per "turn"/,
    );
    refused(
      costs((d) => void delete d.combat.economy.movement),
      /combat\.economy\.movementCosts.*"economy\.movement"/,
    );
    refused(
      costs((d) => {
        delete d.combat.distance;
        delete d.combat.opportunity;
      }),
      /combat\.economy\.movementCosts.*"distance"/,
    );
    refused(
      costs((d) => void (d.combat.economy.movementCosts = { budget: "action", extra: 1 })),
      /movementCosts/,
    );

    // The package gate: Capability API 1.864.
    const walkingIssue =
      'A ruleset whose walking costs an action ("economy.movementCosts") requires schemaVersion 2 and capabilityApi 1.864 or newer';
    assert.equal(gate(863, walkingDocument()), walkingIssue);
    assert.equal(gate(864, walkingDocument()), null);
    assert.equal(gate(863, walkingDocument({ movementCosts: false })), null);

    // Pricing, turn start and speed changes.
    {
      const priced = accepted(walkingDocument());
      const free = accepted(walkingDocument({ movementCosts: false }));
      const fightOf = (
        rule: RulesetDefinition,
        speed = 25,
        actions: unknown[] = [swing("sword")],
        more: Record<string, unknown> = {},
      ) => {
        const state = createRulesetEncounter({
          definition: rule,
          seed: 1,
          roller: () => 10,
          combatants: [
            { id: "hero", name: "Hero", side: "party", block: stats(actions, { speed, ...more }) },
            { id: "dummy", name: "Dummy", side: "enemy", block: stats([swing("claw")]) },
          ],
          board: { grid: grid(20, 10), placements: { hero: { x: 2, y: 5 }, dummy: { x: 9, y: 5 } } },
        });
        state.order = ["hero", "dummy"];
        state.turn = 0;
        return state;
      };
      const walker = (rule: RulesetDefinition, speed?: number) => who(fightOf(rule, speed), "hero");

      // A turn starts with the allowance known and none of it walkable; a second refresh changes nothing.
      {
        const state = fightOf(priced);
        const hero = who(state, "hero");
        assert.equal(hero.movement, 5);
        assert.equal(hero.movementLeft, 0);
        const refresh = () => refreshRulesetMovement(priced, priced.combat!, hero, state);
        refresh();
        refresh();
        assert.equal(hero.movement, 5);
        assert.equal(hero.movementLeft, 0);
        assert.deepEqual(hero.modeLeft ?? {}, {});
        const open = fightOf(free);
        assert.equal(who(open, "hero").movementLeft, 5, "free walking is granted as before");
        refreshRulesetMovement(free, free.combat!, who(open, "hero"), open);
        assert.equal(who(open, "hero").movementLeft, 5);
      }

      // The price of a distance, in actions.
      {
        const hero = walker(priced);
        const price = (cost: number, left?: number) => rulesetMovementPurchase(priced.combat!, hero, cost, left);
        assert.equal(rulesetMovementCostBudget(priced.combat!), "action");
        assert.equal(rulesetMovementCostBudget(free.combat!), undefined);
        assert.deepEqual([price(4), price(8), price(15), price(16)], [1, 2, 3, undefined]);
        assert.equal(price(3, 3), 0);
        assert.equal(price(4, 3), 1);
        assert.equal(rulesetMovementPurchasesAffordable(priced.combat!, hero), 3);
        assert.equal(rulesetCanWalk(priced.combat!, hero), true);
        hero.budgets.action = 0;
        assert.equal(rulesetCanWalk(priced.combat!, hero), false);
        assert.equal(price(1), undefined);
        hero.movementLeft = 1;
        assert.equal(rulesetCanWalk(priced.combat!, hero), true);

        const still = walker(priced, 0);
        assert.equal(rulesetMovementPurchase(priced.combat!, still, 1), undefined);
        assert.equal(rulesetMovementPurchasesAffordable(priced.combat!, still), 0);
        assert.equal(rulesetCanWalk(priced.combat!, still), false);

        const easy = walker(free);
        assert.equal(rulesetMovementPurchase(free.combat!, easy, 99), 0);
        assert.equal(rulesetMovementPurchasesAffordable(free.combat!, easy), 0);
      }

      // Buying everything affordable for a look ahead, then putting it all back.
      {
        const state = fightOf(priced);
        const hero = who(state, "hero");
        hero.modeLeft = { fly: 1 } as never;
        const seen = rulesetWithPurchasedMovement(priced, priced.combat!, hero, state, () => hero.movementLeft);
        assert.equal(seen, 15);
        assert.equal(hero.movementLeft, 0);
        assert.deepEqual(hero.modeLeft, { fly: 1 });
        assert.throws(() =>
          rulesetWithPurchasedMovement(priced, priced.combat!, hero, state, () => {
            throw new Error("stop");
          }),
        );
        assert.equal(hero.movementLeft, 0);
        assert.equal(hero.budgets.action, 3);
        delete hero.modeLeft;
        rulesetWithPurchasedMovement(priced, priced.combat!, hero, state, () => undefined);
        assert.equal("modeLeft" in hero, false);
        const open = fightOf(free);
        assert.equal(
          rulesetWithPurchasedMovement(
            free,
            free.combat!,
            who(open, "hero"),
            open,
            () => who(open, "hero").movementLeft,
          ),
          5,
        );
      }

      // A speed change mid-turn: nothing to add to before walking is bought; the difference after.
      {
        const state = fightOf(priced);
        const hero = who(state, "hero");
        hero.tracked.push({ condition: "winged", rounds: null } as never);
        assert.deepEqual(rulesetSyncSpeeds(priced, state), ["hero"]);
        assert.equal(hero.movement, 10);
        assert.equal(hero.movementLeft, 0, "nothing to add to before walking is bought");

        const midway = fightOf(priced);
        who(midway, "hero").movementLeft = 2;
        who(midway, "hero").tracked.push({ condition: "winged", rounds: null } as never);
        rulesetSyncSpeeds(priced, midway);
        assert.equal(who(midway, "hero").movement, 10);
        assert.equal(who(midway, "hero").movementLeft, 7, "what is left grows by what the faster way adds");

        const open = fightOf(free);
        who(open, "hero").tracked.push({ condition: "winged", rounds: null } as never);
        rulesetSyncSpeeds(free, open);
        assert.equal(who(open, "hero").movementLeft, 10, "free walking grows by the same difference as before");
      }

      // The menu prices a walk in actions, and shows nothing it could not be paid for.
      {
        const optionsOf = (state: RulesetEncounterState, rule = priced) => rulesetCombatOptions(rule, state, "hero");
        const move = (list: ReturnType<typeof optionsOf>) => list.find((one) => one.id === RULESET_MOVE_OPTION);
        const at = (cells: NonNullable<ReturnType<typeof move>>["cells"], gap: number) =>
          cells!.find((cell) => cell.x === 2 + gap && cell.y === 5);

        const open = move(optionsOf(fightOf(priced)))!;
        assert.equal(Math.max(...open.cells!.map((cell) => cell.cost)), 15);
        assert.equal(at(open.cells, 15)!.actions, 3);
        assert.equal(at(open.cells, 4)!.actions, 1);
        assert.equal(at(open.cells, 8)!.actions, 2);
        assert.equal(at(open.cells, 16), undefined);
        assert.equal(at(open.cells, 1)!.actions, 1);

        // Walking left over from a purchase is not charged again.
        const partway = fightOf(priced);
        who(partway, "hero").movementLeft = 2;
        const cheap = move(optionsOf(partway))!.cells!;
        assert.equal("actions" in at(cheap, 2)!, false, "covered by what is left");
        assert.equal(at(cheap, 3)!.actions, 1);

        // Three strikes later there is nothing to buy a step with.
        let state = fightOf(priced);
        who(state, "dummy").x = 3;
        for (let n = 0; n < 3; n++) {
          state = play(priced, state, { actorId: "hero", optionId: "sword", targetIds: ["dummy"] }, 12).state;
        }
        assert.equal(who(state, "hero").budgets.action, 0);
        assert.equal(move(optionsOf(state)), undefined);

        // Without the price a walk is free of actions and the menu says nothing of them.
        const plain = fightOf(free);
        const plainOptions = optionsOf(plain, free);
        assert.doesNotMatch(JSON.stringify(plainOptions), /"actions"/);
        assert.equal(plainOptions.filter((one) => one.kind === "move" && one.budget).length, 0);
        assert.deepEqual(
          move(plainOptions)!.cells,
          rulesetReachableCells(free, plain, "hero"),
          "the walk is exactly what the board reaches",
        );
        assert.equal(at(move(plainOptions)!.cells, 5)!.cost, 5);

        // A way of moving read on its own is priced against its own allowance.
        {
          const winged = fightOf(priced);
          const flier = who(winged, "hero");
          winged.board!.levelCells = 2;
          flier.tracked.push({ condition: "winged", rounds: null } as never);
          rulesetSyncSpeeds(priced, winged);
          const up = optionsOf(winged).find((one) => one.id === RULESET_FLY_UP_OPTION);
          assert.equal(up?.movementCost, 2);
          assert.equal("actions" in up!, true, "nothing flown yet: a level is bought");
          assert.equal(up!.actions, 1);
          flier.modeLeft = { ...flier.modeLeft, fly: 5 };
          flier.movementLeft = 5;
          assert.equal("actions" in optionsOf(winged).find((one) => one.id === RULESET_FLY_UP_OPTION)!, false);
          // Flight left over from a faster speed is no more than the walking left as a whole.
          flier.modeLeft = { ...flier.modeLeft, fly: 8 };
          flier.movementLeft = 1;
          assert.equal(optionsOf(winged).find((one) => one.id === RULESET_FLY_UP_OPTION)!.actions, 1);
          // Each is bought in its own size: one purchase of the whole covers 4 cells, and the flight
          // left already does, so a slow flight's small allowance does not ask for a second.
          winged.board!.levelCells = 4;
          flier.speeds = { ...flier.speeds, fly: 10 };
          flier.modeLeft = { ...flier.modeLeft, fly: 5 };
          flier.movementLeft = 0;
          assert.equal(optionsOf(winged).find((one) => one.id === RULESET_FLY_UP_OPTION)!.actions, 1);
        }

        // Getting up is an action of its own, not a distance.
        const grounded = fightOf(priced);
        who(grounded, "hero").tracked.push({ condition: "grounded", rounds: null } as never);
        const stand = optionsOf(grounded);
        assert.deepEqual(
          stand.filter((one) => one.kind === "move").map((one) => one.id),
          ["move:stand"],
        );
        assert.equal(stand.find((one) => one.kind === "move")!.budget, "action");
        assert.equal("movementCost" in stand.find((one) => one.kind === "move")!, false);
        who(grounded, "hero").budgets.action = 0;
        assert.equal(optionsOf(grounded).filter((one) => one.kind === "move").length, 0);
        const groundedFree = fightOf(free);
        who(groundedFree, "hero").tracked.push({ condition: "grounded", rounds: null } as never);
        const standFree = optionsOf(groundedFree, free).find((one) => one.kind === "move")!;
        assert.equal(standFree.movementCost, 3);
        assert.equal("budget" in standFree, false);

        // Too slow to take a step: no walk to offer however many actions are held.
        assert.equal(move(optionsOf(fightOf(priced, 0))), undefined);
      }

      // Taking a walk: it pays for the distance it buys, and paying for anything else ends the rest of it.
      {
        const kit = [
          swing("sword", { reach: 100 }),
          swing("kick", { reach: 100, free: true }),
          swing("cleave", { reach: 100, price: 2 }),
          swing("shout", { reach: 100, budget: "reaction" }),
        ];
        /** The hero's turn, the dummy well out of the way. */
        const turn = (rule = priced) => {
          const state = fightOf(rule, 25, kit);
          Object.assign(who(state, "dummy"), { x: 19, y: 9 });
          return state;
        };
        const actionsLeft = (state: RulesetEncounterState, id = "hero") => who(state, id).budgets.action;
        const walkTo = (state: RulesetEncounterState, to: { x: number; y: number }, rule = priced, id = "hero") =>
          play(rule, state, { actorId: id, optionId: RULESET_MOVE_OPTION, targetIds: [], to });
        const walk = (state: RulesetEncounterState, cells: number, rule = priced) =>
          walkTo(state, { x: who(state, "hero").x! + cells, y: 5 }, rule);
        const use = (state: RulesetEncounterState, optionId: string, rule = priced) =>
          play(rule, state, { actorId: "hero", optionId, targetIds: ["dummy"] }, 12);
        const moved = (events: RulesetCombatEvent[]) => {
          const found = events.filter((event) => event.type === "move");
          return found[found.length - 1] as Extract<RulesetCombatEvent, { type: "move" }> | undefined;
        };
        const actionSpends = (events: RulesetCombatEvent[]) =>
          events.filter((event) => event.type === "budget" && event.budget === "action").length;

        // Speed 25 with three actions: 20 ft buys one, 40 ft two, 75 ft three, and 80 ft is out of reach.
        for (const [cells, spent, left] of [
          [4, 1, 1],
          [8, 2, 2],
          [15, 3, 0],
        ] as const) {
          const step = walk(turn(), cells);
          assert.equal(actionsLeft(step.state), 3 - spent, `${cells * 5} ft spends ${spent}`);
          assert.equal(who(step.state, "hero").movementLeft, left, `${cells * 5} ft leaves ${left * 5} ft`);
          assert.equal(moved(step.events)?.bought, spent);
          assert.equal(actionSpends(step.events), 1, "one spend says it");
        }
        {
          const state = turn();
          const before = structuredClone(state);
          const step = applyRulesetCombatChoice(
            priced,
            state,
            { actorId: "hero", optionId: RULESET_MOVE_OPTION, targetIds: [], to: { x: 18, y: 5 } },
            dice(),
          );
          assert.deepEqual(
            step.events.map((event) => [event.type, event.type === "refused" ? event.reason : ""]),
            [["refused", "unreachable"]],
          );
          assert.deepEqual(step.state, before, "nothing spent");
          assert.deepEqual(state, before, "nor in the fight handed in");
        }

        // A faster swim does not make walking on dry ground cheaper: walk 25 ft, swim 30 ft, and a land
        // walk of 30 ft needs two purchases of walking, not one.
        {
          const swimmer = () => {
            const state = fightOf(priced, 25, kit, { speeds: { swim: 30 } });
            Object.assign(who(state, "dummy"), { x: 19, y: 9 });
            return state;
          };
          const cells = rulesetCombatOptions(priced, swimmer(), "hero").find(
            (one) => one.id === RULESET_MOVE_OPTION,
          )!.cells!;
          const atGap = (gap: number) => cells.find((cell) => cell.x === 2 + gap && cell.y === 5);
          assert.equal(atGap(5)!.actions, 1, "25 ft is one purchase");
          assert.equal(atGap(6)!.actions, 2, "30 ft on land is two");
          const step = walk(swimmer(), 6);
          assert.equal(actionsLeft(step.state), 1);
          assert.equal(who(step.state, "hero").x, 8);
          assert.equal(moved(step.events)?.bought, 2);
        }

        // Walking what is left buys nothing.
        {
          const first = walk(turn(), 4);
          const second = walk(first.state, 1);
          assert.equal(actionsLeft(second.state), 2);
          assert.equal("bought" in moved(second.events)!, false);
          assert.equal(actionSpends(second.events), 0);
        }

        // Walk 10 ft, strike, walk 10 ft: three actions, and the strike ended what the first walk left.
        {
          const first = walk(turn(), 2);
          assert.equal(who(first.state, "hero").movementLeft, 3);
          const struck = use(first.state, "sword");
          assert.equal(who(struck.state, "hero").movementLeft, 0);
          assert.deepEqual(who(struck.state, "hero").modeLeft ?? {}, {});
          const last = walk(struck.state, 2);
          assert.equal(actionsLeft(last.state), 0);
          assert.equal(moved(last.events)?.bought, 1);
        }

        // Walk 25 ft then a two-action strike: nothing left of either.
        {
          const state = use(walk(turn(), 5).state, "cleave").state;
          assert.equal(actionsLeft(state), 0);
          assert.equal(who(state, "hero").movementLeft, 0);
        }

        // Something free, or paid out of another budget, leaves the walk where it was.
        for (const optionId of ["kick", "shout"]) {
          const state = use(walk(turn(), 2).state, optionId).state;
          assert.equal(who(state, "hero").movementLeft, 3, `15 ft survive ${optionId}`);
          assert.equal(actionsLeft(state), 2);
        }

        // A strike, then the extra action that only walks: five cells to walk, and nothing to buy for them.
        {
          const state = turn();
          who(state, "hero").tracked.push({ condition: "hastened", rounds: null } as never);
          who(state, "hero").budgets.quick = 1;
          const struck = use(state, "sword").state;
          const dash = rulesetCombatOptions(priced, struck, "hero").find((one) => one.budget === "quick");
          assert.ok(dash, "the extra action is offered");
          const dashed = use(struck, dash.id).state;
          assert.equal(who(dashed, "hero").movementLeft, 5);
          assert.equal(actionsLeft(dashed), 2);
          const walked = walk(dashed, 5);
          assert.equal(actionsLeft(walked.state), 2);
          assert.equal("bought" in moved(walked.events)!, false);
        }

        // Lying down: standing costs an action and no walking, then 25 ft and a strike spend the rest.
        {
          const state = turn();
          who(state, "hero").tracked.push({ condition: "grounded", rounds: null } as never);
          const stood = play(priced, state, { actorId: "hero", optionId: RULESET_STAND_OPTION, targetIds: [] });
          assert.equal(actionsLeft(stood.state), 2);
          assert.equal(who(stood.state, "hero").movementLeft, 0);
          assert.equal(moved(stood.events)?.cost, 0, "standing spends no walking");
          const walked = walk(stood.state, 5);
          assert.equal(actionsLeft(walked.state), 1);
          const struck = use(walked.state, "sword");
          assert.equal(actionsLeft(struck.state), 0);
        }
        // Lying down with no action left: getting up is refused for the budget, not as out of reach.
        {
          const state = turn();
          who(state, "hero").tracked.push({ condition: "grounded", rounds: null } as never);
          who(state, "hero").budgets.action = 0;
          const refused = applyRulesetCombatChoice(
            priced,
            state,
            { actorId: "hero", optionId: RULESET_STAND_OPTION, targetIds: [] },
            dice(),
          );
          assert.deepEqual(
            refused.events.map((event) => [event.type, event.type === "refused" ? event.reason : ""]),
            [["refused", "no-budget"]],
          );
        }
        // Standing after a walk ends what is left of it.
        {
          const state = walk(turn(), 2).state;
          who(state, "hero").tracked.push({ condition: "grounded", rounds: null } as never);
          const stood = play(priced, state, { actorId: "hero", optionId: RULESET_STAND_OPTION, targetIds: [] });
          assert.equal(who(stood.state, "hero").movementLeft, 0);
          assert.equal(actionsLeft(stood.state), 1);
        }

        // Flying up a level with nothing flown yet buys an allowance first.
        {
          const state = turn();
          state.board!.levelCells = 2;
          who(state, "hero").tracked.push({ condition: "winged", rounds: null } as never);
          rulesetSyncSpeeds(priced, state);
          const up = play(priced, state, { actorId: "hero", optionId: RULESET_FLY_UP_OPTION, targetIds: [] });
          assert.equal(actionsLeft(up.state), 2);
          assert.equal(who(up.state, "hero").modeLeft?.fly, 8);
          assert.equal(who(up.state, "hero").movementLeft, 8);
        }

        // A walk struck at on its way: bought once, and said on the walk's own event when it ends.
        {
          const state = turn();
          Object.assign(who(state, "dummy"), { x: 1, y: 5 });
          const set = walk(state, 4);
          assert.equal(set.state.window?.trigger.kind, "leaves-reach");
          assert.equal(moved(set.events), undefined);
          assert.equal(actionsLeft(set.state), 2);
          const resumed = play(priced, set.state, {
            actorId: "dummy",
            optionId: RULESET_PASS_OPTION,
            targetIds: [],
            window: set.state.window!.id,
          });
          assert.equal(actionSpends(resumed.events), 0, "nothing more is paid for the rest of it");
          assert.equal(actionsLeft(resumed.state), 2);
          assert.equal(moved(resumed.events)?.bought, 1);
          assert.deepEqual([who(resumed.state, "hero").x, who(resumed.state, "hero").movementLeft], [6, 1]);
        }

        // A walk readied and taken on another's turn buys nothing and leaves the walker's own walk alone.
        {
          const rule = accepted(costs((document) => void (document.combat.readying = { budget: "reaction" })));
          let state = fightOf(rule, 25, kit);
          Object.assign(who(state, "dummy"), { x: 8, y: 5 });
          const ready = rulesetCombatOptions(rule, state, "hero").find(
            (one) => one.ready?.optionId === RULESET_MOVE_OPTION && one.ready.on === "comes",
          );
          assert.ok(ready, "a walk may be readied");
          state = play(rule, state, { actorId: "hero", optionId: ready.id, targetIds: [] }).state;
          state = play(rule, state, { actorId: "hero", optionId: "end-turn", targetIds: [] }).state;
          assert.equal(who(state, "dummy").movementLeft, 0);
          const heroActions = actionsLeft(state);
          const came = walkTo(state, { x: 3, y: 5 }, rule, "dummy");
          assert.equal(came.state.window?.trigger.kind, "readied");
          assert.equal(actionsLeft(came.state, "dummy"), 2);
          const released = play(rule, came.state, {
            actorId: "hero",
            optionId: RULESET_READIED_OPTION,
            targetIds: [],
            to: { x: 2, y: 4 },
            window: came.state.window!.id,
          });
          assert.deepEqual([who(released.state, "hero").x, who(released.state, "hero").y], [2, 4]);
          assert.equal(actionsLeft(released.state), heroActions, "the walker's actions are untouched");
          assert.equal(who(released.state, "hero").budgets.reaction, 0, "paid out of the readying budget");
          assert.equal(actionsLeft(released.state, "dummy"), 2, "the turn's holder paid once");
          assert.equal(who(released.state, "dummy").movementLeft, 1, "and keeps what it bought");
          const dummyMoves = released.events.filter((event) => event.type === "move" && event.actorId === "dummy");
          assert.equal((dummyMoves[0] as { bought?: number } | undefined)?.bought, 1);
        }

        // Getting on a mount and off again: an action each, and the end of what was left of the walk.
        {
          const rule = accepted(
            costs((document) => {
              document.combat.sizes = {
                order: [
                  { id: "medium", label: "Medium" },
                  { id: "large", label: "Large" },
                ],
                default: "medium",
              };
              document.combat.mounts = { larger: 1 };
            }),
          );
          let state = createRulesetEncounter({
            definition: rule,
            seed: 1,
            roller: () => 10,
            combatants: [
              { id: "hero", name: "Hero", side: "party", block: stats(kit, { speed: 25 }) },
              { id: "horse", name: "Horse", side: "party", block: stats([], { speed: 40, size: "large" }) },
              { id: "dummy", name: "Dummy", side: "enemy", block: stats([swing("claw")]) },
            ],
            board: {
              grid: grid(20, 10),
              placements: { hero: { x: 2, y: 5 }, horse: { x: 5, y: 5 }, dummy: { x: 19, y: 9 } },
            },
          });
          state.order = ["hero", "horse", "dummy"];
          state.turn = 0;
          state = walk(state, 2, rule).state;
          assert.equal(who(state, "hero").movementLeft, 3);
          const mount = rulesetCombatOptions(rule, state, "hero").find((one) => one.mounts === "Horse");
          assert.ok(mount, "the horse may be mounted");
          assert.equal(mount.budget, "action");
          const on = play(rule, state, { actorId: "hero", optionId: mount.id, targetIds: [] });
          assert.equal(who(on.state, "hero").mountedOn, "horse");
          assert.equal(actionsLeft(on.state), 1);
          assert.equal(who(on.state, "hero").movementLeft, 0);
          const off = play(rule, on.state, { actorId: "hero", optionId: RULESET_DISMOUNT_OPTION, targetIds: [] });
          assert.equal(who(off.state, "hero").mountedOn, undefined);
          assert.equal(actionsLeft(off.state), 0);
        }

        // A strike at what holds them, instead of at a creature, ends what is left of the walk too.
        {
          const rule = accepted(
            costs((document) => {
              document.combat.conditions.push({ condition: "netted", cutFree: { defense: 5, health: 50 } });
              document.sheet.live.conditions.push({ id: "netted", label: "Netted" });
            }),
          );
          const state = walk(turn(rule), 2, rule).state;
          who(state, "hero").tracked.push({ condition: "netted", rounds: null } as never);
          const cut = play(
            rule,
            state,
            { actorId: "hero", optionId: "sword", targetIds: [], cut: { holderId: "hero", condition: "netted" } },
            12,
          );
          assert.ok(cut.events.some((event) => event.type === "cut"));
          assert.equal(actionsLeft(cut.state), 1);
          assert.equal(who(cut.state, "hero").movementLeft, 0);
        }

        // Without the price, the same turn walks on its allowance and the strike leaves the rest alone.
        {
          const first = walk(turn(free), 2, free);
          const struck = use(first.state, "sword", free);
          const last = walk(struck.state, 2, free);
          assert.equal(who(last.state, "hero").movementLeft, 1);
          assert.equal(actionsLeft(last.state), 2);
          assert.equal(actionSpends([...first.events, ...last.events]), 0);
          assert.doesNotMatch(JSON.stringify([first.events, struck.events, last.events]), /"bought"/);
        }
      }
    }
  }

  console.log("combat action costs: parse checks, the 1.856 gate, the attack penalty and action prices passed");
} finally {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  rmSync(dataDir, { recursive: true, force: true });
}
