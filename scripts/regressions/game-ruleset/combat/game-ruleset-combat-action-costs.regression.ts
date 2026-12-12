/**
 * The keys for a penalty on later attacks of a turn and for actions that cost more than one
 * (Capability API 1.856): `combat.attackRoll.multipleAttack`, `combat.standardCosts`, `actions` on
 * a catalog entry's mechanics, an item's use, a bestiary action, a contest and (as a column) an
 * ability list, and `lighter` on an entry, an item's attack, an item's use and a bestiary action.
 *
 * What is pinned here (the parse and the package gate; the fight reads them in later changes):
 *   - The design's example and a bestiary action with `actions: 2` and `lighter: true` parse, and
 *     `lighter` needs no column.
 *   - Each wrong use is refused with a message that says what to write.
 *   - A package that ships any key declares 1.856, whether the key is in the ruleset or in a
 *     catalog file; an unrelated `actions` list or value label is not gated.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parseRulesetDefinition, rulesetItemAttackSchema } from "../../../../packages/shared/src/index.js";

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
  console.log("combat action costs: parse checks and the 1.856 gate passed");
} finally {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  rmSync(dataDir, { recursive: true, force: true });
}
