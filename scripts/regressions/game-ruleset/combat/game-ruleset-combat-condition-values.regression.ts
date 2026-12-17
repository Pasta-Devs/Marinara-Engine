/**
 * The keys for a combat condition that holds a number, and for modifiers of one kind that do not add up
 * (Capability API 1.860): `value` on a combat condition, `perValue` on a modifier or a condition's
 * budget, `kind` on a modifier, and `value` (a whole number) and `on` (the result bands that put it on)
 * on a condition an action applies.
 *
 * What is pinned here for the parse and the package gate:
 *   - A frightened condition with a value, a counted-down end and per-value penalties of one kind, a slowed
 *     condition whose budget changes per value, and a Fear that puts on something different for each
 *     result of the save parse; so does a value with no countdown, an
 *     `applies.value` read off a sheet as before, and a `kind` on a condition, a level and an item.
 *   - Each wrong use is refused with a message that says what to write.
 *   - A package that ships any key declares 1.860, whether the key is in the ruleset, a catalog file or
 *     an item file; an author's own id or map key called `kind`, `on` or `value`, a band's `on` and a
 *     readied `on` are not read as the new keys.
 *   - A ruleset without the keys parses as before.
 *
 * And in a fight:
 *   - The worked examples' attack, AC and Reflex, with fixed dice, and slowed's actions.
 *   - Put on again: the higher counts, a lower one that outlasts it waits beneath, the longer of two
 *     equal ones stays, a cure takes all of it and a concentration only its own.
 *   - Whatever ends one of them (its save, its source, a dispel, the fight's end) leaves the rest, and
 *     takes what was put on with that one only.
 *   - What is stored with no number or a bad one, what a sheet and an aura hold, and the fight's end.
 *   - A condition that holds no number is stored and told as before.
 *
 * And of modifiers of one kind:
 *   - The best bonus and the worst penalty of each kind count on each number, once what never reaches it is
 *     out: attack, defense, saves, checks, speed, the difficulty of saves, damage each way, a fall, a check
 *     outside a fight. Different kinds, and those with none, add. Only what counted is named or spent.
 *   - Seeded random sets of them, where the rolls on every face, the menu's odds and this file's own sum agree.
 *
 * And of `on`, the results of a save that put a condition on:
 *   - A fear spell's four results with fixed dice, whatever a success leaves of the damage, and one cast at
 *     four targets. An entry with no `on` goes on when the save fails, as before.
 *   - A save made or failed with no roll is a plain success or failure, and one a bonus rescued is the band
 *     of its new total.
 *   - A hit, a charge, a lasting area, an aura, what a condition does to whoever hits its holder or is hit by
 *     them, and an item used outside a fight read it alike, and a concentration holds what a success put on.
 *   - A result that could never put the condition on is refused.
 *
 * And on the sheet:
 *   - The fight starts from the sheet's number and writes every change of it back, whatever made it, and
 *     what an aura or the fight itself keeps on never reaches the sheet.
 *   - The fight's end, its summary and the recap; a check, an item and a member with no sheet.
 *
 * And of opponents:
 *   - A number is worth what it raises, and one already held as high is worth nothing; a list with a result
 *     for each band is worth each result by its chance, a success included.
 *   - A change of a kind they hold already is worth only what it adds, unless the held one is narrower.
 *   - A guard with a change for each point turns a blow aside by what it raises.
 *
 * And of the screen:
 *   - The log, the status panel, the turn order, a square, the sheet and a card name a condition with its
 *     number, and the sheet raises and lowers it.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  advanceRulesetTurn,
  applyRulesetCombatChoice,
  applySheetCommandTags,
  createRulesetEncounter,
  currentRulesetActor,
  eachRulesetConditionValue860,
  liftRulesetFightEffects,
  parseRulesetCatalogFile,
  parseRulesetDefinition,
  readRulesetLive,
  RULESET_MOVE_OPTION,
  rowsFromCatalogEntry,
  rulesetActiveConditions,
  rollRulesetCheckModifiers,
  rulesetAnswerDeflects,
  rulesetAppliedValueRef,
  rulesetCatalogEntryIssues,
  rulesetCheckEffects,
  rulesetCheckSources,
  rulesetCombatant,
  rulesetCombatantRole,
  rulesetCombatConditions,
  rulesetCombatOptions,
  rulesetConditionPoints,
  rulesetContestChance,
  rulesetContestCheck,
  rulesetDefenseAgainst,
  rulesetEncounterSummary,
  rulesetForecastsByTarget,
  rulesetHitChances,
  rulesetItemBook,
  rulesetItemFacts,
  rulesetItemUseText,
  rulesetKindsCounted,
  rulesetLetGoOfHeld,
  rulesetMovementAllowance,
  rulesetOptionTargets,
  rulesetSaveDifficultyShift,
  rulesetSaveFailChances,
  rulesetSaveResults,
  rulesetSheetBuildSchema,
  rulesetSpeedZero,
  rulesetStandingAtStart,
  rulesetSyncAbilities,
  rulesetWindowOptions,
  settleRulesetFledFight,
  useRulesetItemOutsideFight,
  type RulesetCombatEvent,
  type RulesetCombatRoller,
  type RulesetEncounterState,
} from "../../../../packages/shared/src/index.js";
import { rulesetCombatRecapLines } from "../../../../packages/client/src/lib/ruleset-combat-bridge.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-ruleset-combat-condition-values-"));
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
    // The message only: the path in front of it would match a pattern that names a key.
    const issues = issuesOf(document).map((issue) => issue.replace(/^[^:]*: /, ""));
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

  // The 2e Remaster rules' four degrees.
  const bands = [
    { id: "critical_success", label: "Critical success", atLeast: 10, success: true, critical: true },
    { id: "success", label: "Success", atLeast: 0, success: true },
    { id: "failure", label: "Failure", atLeast: -9 },
    { id: "critical_failure", label: "Critical failure", critical: true },
  ];
  // A frightened condition and a slowed condition that hold a number.
  const frightened = () => ({
    condition: "frightened",
    value: { max: 4, decreases: { at: "turn-end", by: 1 } },
    modifiers: [
      { to: "attacks", perValue: -1, kind: "status" },
      { to: "saves", perValue: -1, kind: "status" },
      { to: "checks", perValue: -1, kind: "status" },
      { to: "defense", perValue: -1, kind: "status" },
      { to: "save-difficulty", perValue: -1, kind: "status" },
    ],
  });
  const slowed = () => ({
    condition: "slowed",
    value: { max: 3 },
    budgets: [{ budget: "action", perValue: -1 }],
  });
  const fear = () => [
    { condition: "frightened", value: 1, on: ["success"], duration: "instant" },
    { condition: "frightened", value: 2, on: ["failure"], duration: "instant" },
    { condition: "frightened", value: 3, on: ["critical_failure"], duration: "instant" },
    { condition: "fleeing", on: ["critical_failure"], duration: { rounds: 1 } },
  ];
  /** The creature action of the example that rolls a save and puts a condition on. */
  const wailing = (document: Record<string, any>) => {
    for (const entry of document.catalogs[0].entries) {
      const found = entry.creature.actions.find((action: { id: string }) => action.id === "wailing_note");
      if (found) return found;
    }
    throw new Error("the example has no wailing note");
  };
  /** The same example's action that rolls no save. */
  const claw = (document: Record<string, any>) => document.catalogs[0].entries[0].creature.actions[0];
  const conditionOf = (document: Record<string, any>, id: string) =>
    document.combat.conditions.find((one: { condition: string }) => one.condition === id);
  /** The example with a condition that holds a number, a slowed condition, the four result bands, and a
   *  Fear that puts a different condition on for each result of its save. */
  const valued = (edit?: (doc: Record<string, any>) => void) =>
    doc((document) => {
      document.resolution.outcomes = { by: "margin", tiers: structuredClone(bands) };
      Object.assign(document.combat.attackRoll, { naturals: { max: "none", min: "none" }, outcomes: "resolution" });
      document.sheet.live.conditions.push({ id: "slowed", label: "Slowed" }, { id: "fleeing", label: "Fleeing" });
      document.combat.conditions = document.combat.conditions.filter(
        (one: { condition: string }) => one.condition !== "frightened",
      );
      document.combat.conditions.push(frightened(), slowed(), { condition: "fleeing", effects: [] });
      wailing(document).applies = fear();
      edit?.(document);
    });

  // Unchanged: the example as it is parses cleanly, and the new helper turns a number into a reference.
  assert.deepEqual(issuesOf(doc()), []);
  assert.deepEqual(rulesetAppliedValueRef(2), { const: 2 });
  assert.deepEqual(rulesetAppliedValueRef({ abilityMod: "wis" }), { abilityMod: "wis" });

  // Accepted: the conditions above.
  const parsed = accepted(valued());
  assert.deepEqual(conditionOf(parsed as any, "frightened").value, { max: 4, decreases: { at: "turn-end", by: 1 } });
  assert.equal(conditionOf(parsed as any, "slowed").budgets[0].perValue, -1);
  // A value with no countdown, one that counts down as its holder's turn starts, a step as big as the most.
  accepted(valued((d) => void delete conditionOf(d, "frightened").value.decreases));
  accepted(valued((d) => void (conditionOf(d, "frightened").value.decreases = { at: "turn-start", by: 4 })));
  // `applies.value` as a reference off a sheet reads as it did.
  accepted(
    valued((d) => {
      Object.assign(claw(d), { applies: [{ condition: "frightened", value: { const: 2 }, duration: "instant" }] });
    }),
  );
  // A kind on a condition's, a level's and an item's modifier.
  accepted(
    valued((d) => {
      conditionOf(d, "blinded").modifiers = [{ to: "attacks", flat: -2, kind: "status" }];
      d.combat.levels[0].modifiers = [{ to: "checks", flat: -1, kind: "status" }];
      d.items = { categories: [{ id: "gear", label: "Gear" }], slots: [{ id: "hands", label: "Hands", count: 2 }] };
      d.catalogs.push({
        id: "gear",
        label: "Gear",
        holds: "items",
        entries: [
          {
            id: "ring",
            label: "Ring",
            item: { category: "gear", worn: { modifiers: [{ to: "checks", flat: 1, kind: "item" }] } },
          },
        ],
      });
    }),
  );
  // The same condition more than once in one list, each entry with its own bands: the Fear above.
  accepted(valued());

  // The guide's own examples parse in a real ruleset: its JSON blocks are read from the file, so a key the
  // guide writes wrongly is caught here. Line endings are normalised, as the file may be checked out with CRLF.
  {
    const guide = readFileSync(
      fileURLToPath(new URL("../../../../docs/extending/ruleset-combat.md", import.meta.url)),
      "utf8",
    ).replace(/\r\n/g, "\n");
    const start = guide.indexOf("\n### Conditions with a value\n");
    assert.ok(start >= 0, "the guide has its section on conditions with a value");
    const end = guide.indexOf("\n### ", start + 1);
    const section = guide.slice(start, end < 0 ? undefined : end);
    const blocks = [...section.matchAll(/```json\n([\s\S]*?)\n```/g)].map(
      (one) => JSON.parse(one[1]!) as Record<string, any>,
    );
    const lists = blocks.filter((one) => Array.isArray(one.conditions));
    const actions = blocks.filter((one) => Array.isArray(one.applies));
    assert.equal(lists.length, 2, "the guide has two lists of conditions");
    assert.equal(actions.length, 1, "the guide has one action that puts conditions on");
    const document = valued((d) => {
      for (const list of lists) {
        for (const one of list.conditions) {
          d.combat.conditions.push(structuredClone(one));
          d.sheet.live.conditions.push({ id: one.condition, label: one.condition });
        }
      }
      const wail = wailing(d);
      for (const key of Object.keys(wail)) delete wail[key];
      Object.assign(wail, structuredClone(actions[0]));
    });
    const read = accepted(document) as any;
    assert.deepEqual(conditionOf(read, "dread").value, { max: 4, decreases: { at: "turn-end", by: 1 } });
    assert.equal(conditionOf(read, "mire").budgets[0].perValue, -1);
    assert.equal(conditionOf(read, "cowed").modifiers[0].kind, "status");
    assert.deepEqual(
      read.catalogs[0].entries
        .flatMap((entry: { creature?: { actions: { id: string }[] } }) => entry.creature?.actions ?? [])
        .find((action: { id: string }) => action.id === "wail")
        .applies.map((one: { on: string[] }) => one.on),
      [["success"], ["failure"], ["critical_failure"], ["critical_failure"]],
    );
  }

  // Refused: a value of a holder that has none to read.
  const perValueOnA = (to: string, extra: Record<string, unknown>) => (d: Record<string, any>) => {
    conditionOf(d, "blinded").modifiers = [{ to, perValue: -1, ...extra }];
  };
  refused(valued(perValueOnA("attacks", {})), /"perValue" multiplies the condition's "value"/);
  refused(
    valued((d) => void (conditionOf(d, "frightened").modifiers[0].flat = -1)),
    /"perValue" is a flat change times a value, so it goes without "flat"/,
  );
  for (const key of ["dice", "times", "mode"] as const) {
    const extra = { dice: "1d4", times: 2, mode: "disadvantage" }[key];
    refused(
      valued((d) => void Object.assign(conditionOf(d, "frightened").modifiers[0], { [key]: extra })),
      new RegExp(`so it goes without "${key}"`),
    );
  }
  refused(
    valued((d) => {
      conditionOf(d, "frightened").modifiers[0] = { to: "defense", perValue: -1, atLeast: 10 };
    }),
    /"perValue" is a flat change times a value, so it goes without "atLeast"/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").modifiers[0].perValue = 0)),
    /A perValue of 0 changes nothing/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").modifiers[0].perValue = 101)),
    /Too big/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").modifiers[0].perValue = -1.5)),
    /expected int/,
  );
  refused(
    valued((d) => void (conditionOf(d, "slowed").budgets = [{ budget: "action", perValue: -1, flat: -1 }])),
    /changes by "flat" or by "perValue", one of the two/,
  );
  refused(
    valued((d) => void (conditionOf(d, "slowed").budgets = [{ budget: "action" }])),
    /changes by "flat" or by "perValue", one of the two/,
  );
  refused(
    valued((d) => void delete conditionOf(d, "slowed").value),
    /"perValue" multiplies the condition's "value"/,
  );
  refused(
    valued((d) => {
      delete conditionOf(d, "frightened").value;
    }),
    /"perValue" multiplies the condition's "value"/,
  );
  // A level and an item have no value of their own.
  refused(
    valued((d) => void (d.combat.levels[0].modifiers = [{ to: "checks", perValue: -1 }])),
    /a level holds none, so write "flat"/,
  );
  refused(
    valued((d) => {
      d.items = { categories: [{ id: "gear", label: "Gear" }], slots: [{ id: "hands", label: "Hands", count: 2 }] };
      d.catalogs.push({
        id: "gear",
        label: "Gear",
        holds: "items",
        entries: [
          {
            id: "ring",
            label: "Ring",
            item: { category: "gear", worn: { modifiers: [{ to: "checks", perValue: -1 }] } },
          },
        ],
      });
    }),
    /an item holds none, so write "flat"/,
  );

  // Refused: a kind beside what cannot compete, or with nothing to compare.
  for (const [what, extra] of [
    ["dice", { dice: "1d4", flat: undefined, perValue: undefined, to: "attacks" }],
    ["times", { times: 2, flat: undefined, perValue: undefined, to: "speed" }],
    ["diceTimes", { diceTimes: 2, flat: undefined, perValue: undefined, to: "damage" }],
    ["criticalDice", { criticalDice: 1, flat: undefined, perValue: undefined, to: "damage" }],
    ["mode", { mode: "disadvantage", flat: undefined, perValue: undefined, to: "attacks" }],
    ["add", { add: { const: 2 }, flat: undefined, perValue: undefined, to: "damage" }],
    ["atLeast", { atLeast: 10, flat: undefined, perValue: undefined, to: "defense" }],
    ["rescue", { rescue: true, flat: 2, perValue: undefined, to: "attacks" }],
    ["nothing", { to: "attacks", critical: true }],
  ] as const) {
    refused(
      valued((d) => {
        conditionOf(d, "blinded").modifiers = [JSON.parse(JSON.stringify({ kind: "status", ...extra }))];
      }),
      what === "nothing" ? /so it needs one of them/ : new RegExp(`so it goes without "${what}"`),
    );
  }
  refused(
    valued((d) => void (conditionOf(d, "frightened").modifiers[0].kind = "")),
    /An id is lowercase letters/,
  );

  // Refused: a value that cannot be counted.
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.max = 0)),
    /Too small/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.max = 101)),
    /Too big/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.max = 2.5)),
    /expected int/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.decreases.by = 0)),
    /Too small/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.decreases.by = 5)),
    /"by" is at most the value's "max" of 4/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.decreases.at = "turn-middle")),
    /Invalid option/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.extra = true)),
    /Unrecognized key: "extra"/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").stacks = 2)),
    /holds a "value" is one number, so it goes without "stacks"/,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").oneAtATime = "fear")),
    /holds a "value" is one number, so it goes without "oneAtATime"/,
  );

  // Refused: what an action puts on.
  const putOn = (entry: Record<string, unknown>) => (d: Record<string, any>) => {
    wailing(d).applies = [{ condition: "frightened", duration: "instant", ...entry }];
  };
  // Two of them would each raise it, and only the one that counts may.
  const raised = { condition: "frightened", value: 2, duration: "instant", raisesMax: { flat: 5 } };
  const noRaise = /"frightened" holds a value, so it goes without "raisesMax"/;
  refused(
    valued((d) => void (wailing(d).applies = [raised])),
    noRaise,
  );
  refused(
    valued((d) => void (wailing(d).applies = [{ ...raised, value: undefined }])),
    noRaise,
  );
  accepted(
    valued((d) => void (wailing(d).applies = [{ condition: "fleeing", duration: "instant", raisesMax: { flat: 5 } }])),
  );
  const wholeNumber = /A condition's value is a whole number from 1 to 100/;
  refused(valued(putOn({ value: 0 })), wholeNumber);
  refused(valued(putOn({ value: -1 })), wholeNumber);
  refused(valued(putOn({ value: 101 })), wholeNumber);
  refused(valued(putOn({ value: 2.5 })), wholeNumber);
  // What is no number at all is not told to be one: a reference off a sheet may have been meant.
  refused(valued(putOn({ value: { abilityMod: 3 } })), /Invalid input/);
  refused(valued(putOn({ value: 5 })), /"frightened" holds a value of 4 at most, not 5/);
  refused(valued(putOn({ value: 1, condition: "blinded" })), /"blinded" holds no value/);
  refused(valued(putOn({ on: [] })), /Too small/);
  refused(valued(putOn({ on: ["success", "success"] })), /Each is named once/);
  refused(valued(putOn({ on: Array.from({ length: 9 }, (_, i) => `band${i}`) })), /Too big/);
  refused(valued(putOn({ on: ["glancing"] })), /"glancing" is not one of the bands/);
  refused(
    valued((d) => {
      delete d.combat.attackRoll.outcomes;
      Object.assign(d.combat.attackRoll, { naturals: { max: "critical", min: "miss" } });
      putOn({ on: ["success"] })(d);
    }),
    /needs combat.attackRoll.outcomes "resolution"/,
  );
  refused(
    valued((d) => {
      Object.assign(claw(d), { applies: [{ condition: "frightened", on: ["success"], duration: "instant" }] });
    }),
    /goes on what an action that rolls one applies/,
  );
  // What a bad failure puts on goes on a failure, so a success is refused there and a failure is not.
  const badFailure = (band: string) => (d: Record<string, any>) => {
    wailing(d).save.failedBy = { atLeast: 5, applies: [{ condition: "fleeing", on: [band], duration: "instant" }] };
  };
  refused(valued(badFailure("success")), /"success" is a success, and what a bad failure puts on/);
  accepted(valued(badFailure("critical_failure")));
  // `on` goes on the applies of an action that rolls a save, not on what it puts on its own user.
  refused(
    valued((d) => {
      Object.assign(d.catalogs[1].entries[0].mechanics, {
        save: { save: "wis_save", onSuccess: "negates" },
        appliesSelf: [{ condition: "fleeing", on: ["failure"], duration: "instant" }],
      });
    }),
    /rolls one/,
  );
  // A charge with no save of its own rolls its action's, so what it puts on may name the results of that one.
  const charging = (save: unknown) => (d: Record<string, any>) => {
    Object.assign(claw(d), { ...(save ? { save } : {}), charge: { atLeast: 10, applies: fear() } });
  };
  accepted(valued(charging({ save: "wis_save", difficulty: 15, onSuccess: "none" })));
  refused(valued(charging(undefined)), /rolls one/);
  // Where a failed save of the action drops or slays, a charge's failure bands put nothing on either, whichever
  // save it rolls.
  const felling = (charge: Record<string, unknown>) => (d: Record<string, any>) => {
    Object.assign(claw(d), {
      save: { save: "wis_save", difficulty: 15, onSuccess: "none" },
      dropsOnFailedSave: true,
      charge: {
        atLeast: 10,
        applies: [{ condition: "frightened", value: 2, on: ["failure"], duration: "instant" }],
        ...charge,
      },
    });
  };
  refused(valued(felling({})), /drops or slays whoever rolled it/);
  refused(valued(felling({ save: { save: "wis_save", difficulty: 12, onSuccess: "none" } })), /drops or slays/);
  // Two entries for one condition may not name the same band.
  refused(
    valued((d) => {
      wailing(d).applies = [
        { condition: "frightened", value: 1, on: ["success", "failure"], duration: "instant" },
        { condition: "frightened", value: 2, on: ["failure"], duration: "instant" },
      ];
    }),
    /"failure" is already named by another "frightened" in this list/,
  );
  // A condition repeated where only some entries have `on` is refused: the others would put it on whatever the result.
  refused(
    valued((d) => {
      wailing(d).applies = [
        { condition: "frightened", value: 1, duration: "instant" },
        { condition: "frightened", value: 2, on: ["critical_failure"], duration: "instant" },
      ];
    }),
    /"frightened" is put on more than once in this list, so each entry says its result with "on"/,
  );
  // A condition applied twice with no `on` on any entry is as it was before the keys.
  accepted(
    valued((d) => {
      wailing(d).applies = [
        { condition: "frightened", duration: "instant" },
        { condition: "frightened", duration: { rounds: 1 } },
      ];
    }),
  );

  // Catalog files are read against the definition as the ruleset's own entries are.
  {
    const base = valued((d) => {
      d.catalogs.push({
        id: "spells",
        label: "Spells",
        holds: "rows",
        feeds: ["features"],
        asset: "catalogs/spells.json",
      });
    });
    const definition = accepted(base);
    const entryOf = (applies: unknown[]) => ({
      id: "fear",
      label: "Fear",
      rows: [{ list: "features", values: { name: "Fear", text: "Dread." } }],
      mechanics: {
        kind: "attack",
        budget: "action",
        save: { save: "wis_save", onSuccess: "negates" },
        applies,
      },
    });
    const fileIssues = (applies: unknown[]) => {
      const result = parseRulesetCatalogFile(definition, "spells", {
        schemaVersion: 1,
        catalog: "spells",
        entries: [entryOf(applies)],
      });
      return result.ok ? [] : result.issues;
    };
    const header = { id: "spells", label: "Spells", holds: "rows", feeds: ["features"] } as never;
    // Fear's own four entries are read in a file as they are inline: nothing is said about its values or bands.
    assert.deepEqual(
      rulesetCatalogEntryIssues(definition, header, [entryOf(fear()) as never]).filter((one) =>
        /holds no value|holds a value|"on"|band/.test(one.message),
      ),
      [],
    );
    assert.ok(
      fileIssues([{ condition: "frightened", value: 9, duration: "instant" }]).some((one) =>
        /"frightened" holds a value of 4 at most, not 9/.test(one),
      ),
    );
    assert.ok(
      fileIssues([{ condition: "frightened", on: ["glancing"], duration: "instant" }]).some((one) =>
        /glancing/.test(one),
      ),
    );
    assert.ok(
      fileIssues([{ condition: "blinded", value: 1, duration: "instant" }]).some((one) =>
        /"blinded" holds no value/.test(one),
      ),
    );
    assert.ok(fileIssues([raised]).some((one) => noRaise.test(one)));
  }

  // An item whose attack or use puts a condition on is read as an entry is, inline and in a file.
  {
    const gearWith = (item: Record<string, unknown>) => (d: Record<string, any>) => {
      d.items = { categories: [{ id: "gear", label: "Gear" }], slots: [{ id: "hands", label: "Hands", count: 2 }] };
      d.catalogs.push({
        id: "gear",
        label: "Gear",
        holds: "items",
        entries: [{ id: "wand", label: "Wand", item: { category: "gear", ...item } }],
      });
    };
    const putsOn = (applies: unknown[]) => ({
      use: {
        kind: "attack",
        budget: "action",
        saveDifficulty: 12,
        save: { save: "wis_save", onSuccess: "negates" },
        applies,
      },
    });
    const fearsome = (saved: unknown[]) => ({
      slots: { hands: 1 },
      attack: {
        budget: "action",
        damage: { dice: "1d6" },
        slay: [{ healthAtMost: 5, save: { save: "wis_save", difficulty: 12 }, saved }],
      },
    });
    const there = [{ condition: "frightened", value: 2, on: ["failure"], duration: "instant" }];
    // The saved ones are the item's use, which rolls a save.
    accepted(valued(gearWith(putsOn(there))));
    refused(
      valued(gearWith(putsOn([{ condition: "frightened", value: 9, duration: "instant" }]))),
      /"frightened" holds a value of 4 at most, not 9/,
    );
    refused(
      valued(gearWith(putsOn([{ condition: "frightened", on: ["glancing"], duration: "instant" }]))),
      /"glancing" is not one of the bands/,
    );
    // What a weapon's slay leaves a target that saves is put on at a number, but not by result.
    accepted(valued(gearWith(fearsome([{ condition: "frightened", value: 2, duration: "instant" }]))));
    refused(
      valued(gearWith(fearsome([{ condition: "frightened", on: ["failure"], duration: "instant" }]))),
      /goes on what an action that rolls one applies/,
    );
    // And the same item in a catalog file of the ruleset.
    const definition = accepted(
      valued((d) => {
        gearWith({})(d);
        d.catalogs.at(-1).asset = "catalogs/gear.json";
        delete d.catalogs.at(-1).entries;
      }),
    );
    const fileOf = (item: Record<string, unknown>) =>
      parseRulesetCatalogFile(definition, "gear", {
        schemaVersion: 1,
        catalog: "gear",
        entries: [{ id: "wand", label: "Wand", item: { category: "gear", ...item } }],
      });
    const problems = (item: Record<string, unknown>) => {
      const result = fileOf(item);
      return result.ok ? [] : result.issues;
    };
    assert.deepEqual(problems(putsOn(there)), []);
    refused(valued(gearWith(putsOn([raised]))), noRaise);
    assert.ok(problems(putsOn([raised])).some((one) => noRaise.test(one)));
    assert.ok(
      problems(putsOn([{ condition: "frightened", value: 9, duration: "instant" }])).some((one) =>
        /holds a value of 4 at most, not 9/.test(one),
      ),
    );
    assert.ok(
      problems(fearsome([{ condition: "frightened", on: ["failure"], duration: "instant" }])).some((one) =>
        /goes on what an action that rolls one applies/.test(one),
      ),
    );
  }

  // A ruleset without the keys parses as before: not one of them is written in the example.
  assert.doesNotMatch(baseText, /perValue|"kind": "status"/);

  // ── The package gate: Capability API 1.860.
  const manifest = (minor: number) => ({
    schemaVersion: 2,
    capabilityApi: { major: 1, minor },
    builtAgainst: { engineVersion: "2.4.6", engineCommit: "0".repeat(40) },
    id: "combat-condition-values",
    name: "Combat condition values",
    version: "0.1.0",
    description: "A packaged ruleset whose conditions hold a number.",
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
  /** A document that carries one key, as inline, and a catalog file and an item file that carry it too. */
  const carriers: [string, (document: Record<string, any>) => void, unknown?][] = [
    ["a condition's value", (d) => void (conditionOf(d, "blinded").value = { max: 3 })],
    ["a condition's perValue", (d) => void (conditionOf(d, "blinded").modifiers = [{ to: "attacks", perValue: -1 }])],
    [
      "a modifier's kind",
      (d) => void (conditionOf(d, "blinded").modifiers = [{ to: "attacks", flat: -1, kind: "status" }]),
    ],
    ["a budget's perValue", (d) => void (conditionOf(d, "blinded").budgets = [{ budget: "action", perValue: -1 }])],
    ["a level's kind", (d) => void (d.combat.levels[0].modifiers = [{ to: "checks", flat: -1, kind: "status" }])],
    [
      "an applied condition's number",
      (d) => void (wailing(d).applies = [{ condition: "frightened", value: 2, duration: "instant" }]),
    ],
    [
      "an applied condition's result bands",
      (d) => void (wailing(d).applies = [{ condition: "frightened", on: ["failure"], duration: "instant" }]),
    ],
    [
      "an applied condition's number in a stat block's later list",
      (d) =>
        void (d.catalogs[0].entries[0].creature.actions[1].applies = [
          { condition: "restrained", value: 1, duration: "instant" },
        ]),
    ],
  ];
  for (const [what, edit] of carriers) {
    const document = doc(edit);
    assert.match(gate(856, document) ?? "", /capabilityApi 1\.860/, `${what} is gated`);
    assert.doesNotMatch(gate(860, document) ?? "", /1\.860/, `${what} installs at 1.860`);
  }
  // In a catalog file, and in an item file, as well as inline.
  const fileCarriers: [string, Record<string, unknown>][] = [
    [
      "an entry's applied number",
      {
        id: "fear",
        label: "Fear",
        mechanics: {
          kind: "attack",
          budget: "action",
          applies: [{ condition: "frightened", value: 2, duration: "instant" }],
        },
      },
    ],
    [
      "an entry's applied bands",
      {
        id: "fear",
        label: "Fear",
        mechanics: {
          kind: "attack",
          budget: "action",
          applies: [{ condition: "frightened", on: ["failure"], duration: "instant" }],
        },
      },
    ],
    [
      "an entry's contextual kind",
      {
        id: "fear",
        label: "Fear",
        mechanics: { kind: "utility", contextual: { modifiers: [{ to: "checks", flat: 1, kind: "circumstance" }] } },
      },
    ],
    [
      "an item use's applied number and bands",
      {
        id: "wand",
        label: "Wand",
        item: {
          category: "gear",
          use: {
            kind: "attack",
            budget: "action",
            save: { save: "wis_save", onSuccess: "negates" },
            applies: [{ condition: "frightened", value: 2, on: ["failure"], duration: "instant" }],
          },
        },
      },
    ],
    [
      "an item attack slay's saved number",
      {
        id: "wand",
        label: "Wand",
        item: {
          category: "gear",
          attack: {
            budget: "action",
            damage: { dice: "1d6" },
            slay: [
              {
                healthAtMost: 5,
                save: { save: "wis_save", difficulty: 12 },
                saved: [{ condition: "frightened", value: 2, duration: "instant" }],
              },
            ],
          },
        },
      },
    ],
    [
      "an item's kind while worn",
      {
        id: "ring",
        label: "Ring",
        item: { category: "gear", worn: { modifiers: [{ to: "checks", flat: 1, kind: "item" }] } },
      },
    ],
    [
      "an item's kind while carried",
      {
        id: "ring",
        label: "Ring",
        item: { category: "gear", carried: { modifiers: [{ to: "saves", flat: 1, kind: "item" }] } },
      },
    ],
    [
      "an item's kind while an unmet requirement holds",
      {
        id: "ring",
        label: "Ring",
        item: {
          category: "gear",
          requires: [
            { value: { const: 1 }, atLeast: 2, otherwise: { modifiers: [{ to: "checks", flat: -1, kind: "item" }] } },
          ],
        },
      },
    ],
  ];
  // What an item's use does to a roll it is named on, in each of the places an item writes a use.
  const plainUse = { kind: "heal", budget: "action", amount: { flat: 1 } };
  const steadies = {
    ...plainUse,
    contextual: { modifiers: [{ to: "checks", flat: 1, kind: "item" }] },
  };
  const itemUses: [string, Record<string, unknown>][] = [
    ["use", { use: steadies }],
    [
      "useTable",
      {
        use: { ...plainUse, rollsTable: true },
        useTable: [
          { weight: 1, label: "Nothing" },
          { weight: 1, label: "Steady", use: steadies },
        ],
      },
    ],
    ["moreUses", { use: plainUse, moreUses: [{ label: "Steady", use: steadies }] }],
  ];
  for (const [where, item] of itemUses)
    fileCarriers.push([
      `the kind of what an item's ${where} does to a roll`,
      { id: "charm", label: "Charm", item: { category: "gear", ...item } },
    ]);
  for (const [what, entry] of fileCarriers) {
    const files = new Map([["catalogs/extra.json", { schemaVersion: 1, catalog: "extra", entries: [entry] }]]);
    assert.match(gate(856, doc(), files) ?? "", /capabilityApi 1\.860/, `${what} in a file is gated`);
    assert.doesNotMatch(gate(860, doc(), files) ?? "", /1\.860/, `${what} in a file installs at 1.860`);
  }
  // Written inline in a catalog of the ruleset itself.
  for (const [where, item] of itemUses) {
    const document = doc((d) => {
      d.items = { categories: [{ id: "gear", label: "Gear" }], slots: [{ id: "hands", label: "Hands", count: 2 }] };
      d.catalogs.push({
        id: "gear",
        label: "Gear",
        holds: "items",
        entries: [{ id: "charm", label: "Charm", item: { category: "gear", ...item } }],
      });
    });
    accepted(document);
    assert.match(gate(858, document) ?? "", /capabilityApi 1\.860/, `inline, an item's ${where} is gated`);
    assert.doesNotMatch(gate(860, document) ?? "", /1\.860/, `inline, an item's ${where} installs at 1.860`);
  }
  {
    const document = doc(
      (d) =>
        void d.catalogs.push({
          id: "gear",
          label: "Gear",
          holds: "items",
          entries: [
            {
              id: "ring",
              label: "Ring",
              item: { category: "gear", worn: { modifiers: [{ to: "checks", flat: 1, kind: "item" }] } },
            },
          ],
        }),
    );
    assert.match(gate(856, document) ?? "", /capabilityApi 1\.860/, "an inline item's kind is gated");
  }

  // Not flagged: a reference off a sheet, an author's own ids and maps, a band's `on`, a readied `on`.
  const bystanders: [string, (document: Record<string, any>) => void][] = [
    ["the example", () => {}],
    [
      "an applied value read off a sheet",
      (d) =>
        void (wailing(d).applies = [{ condition: "frightened", value: { abilityMod: "wis" }, duration: "instant" }]),
    ],
    [
      "a kind that is not a modifier's",
      (d) => void (wailing(d).applies = [{ condition: "frightened", kind: "status", duration: "instant" }]),
    ],
    [
      "creature bonuses called by these names",
      (d) => void (d.catalogs[0].entries[0].creature.bonuses = { kind: 1, on: 2, value: 3, perValue: 4 }),
    ],
    [
      "value labels called by these names",
      (d) => void (d.sheet.fields[0].valueLabels = { kind: "Kind", on: "On", value: "Value", perValue: "Per" }),
    ],
    [
      "a budget and a field with those ids",
      (d) => {
        d.combat.economy.budgets.push({ id: "kind", label: "Kind", per: "turn", count: 1 });
        d.sheet.fields.push({ id: "value", label: "Value", type: "number" });
      },
    ],
    [
      "a band that is on a critical",
      (d) =>
        void (d.resolution.outcomes = {
          by: "margin",
          tiers: [
            { id: "hit", label: "Hit", atLeast: 0, success: true },
            { id: "boom", label: "Boom", on: "critical-success", success: true, critical: true },
            { id: "miss", label: "Miss" },
          ],
        }),
    ],
    [
      "a readied reaction",
      (d) => void (d.catalogs[1].entries[0].mechanics.reaction = { on: "hit", against: { actions: ["claw"] } }),
    ],
    [
      "a map whose key is kind",
      (d) => void (d.sheet.fields[0].defaults = { kind: { on: ["x"], value: 3, perValue: 2 } }),
    ],
  ];
  for (const [what, edit] of bystanders) {
    assert.doesNotMatch(gate(856, doc(edit)) ?? "", /1\.860/, `${what} is not gated`);
  }
  // A creature's own sheet lists are the author's data: a list called `applies` with the columns
  // `condition`, `duration` and `value` is no condition put on, and its row is not read as one.
  for (const id of ["afflictions", "applies"]) {
    const withList = doc((d) => {
      d.sheet.lists.push({
        id,
        label: "Afflictions",
        maxItems: 5,
        columns: [
          { id: "condition", label: "Condition", type: "text", maxLength: 40 },
          { id: "duration", label: "Duration", type: "number", min: 0, max: 9 },
          { id: "value", label: "Value", type: "number", min: 0, max: 9 },
        ],
      });
      const creature = d.catalogs[0].entries.find((entry: any) => entry.creature.sheet).creature;
      creature.sheet.lists = {
        ...(creature.sheet.lists ?? {}),
        [id]: [{ condition: "Cursed", duration: 3, value: 2 }],
      };
    });
    accepted(withList);
    assert.deepEqual(
      (() => {
        const paths: string[] = [];
        eachRulesetConditionValue860(withList, (path) => paths.push(path.join(".")));
        return paths;
      })(),
      [],
      `a sheet list called ${id} is not read`,
    );
    assert.doesNotMatch(getCapabilityPackageInstallIssue(manifest(856) as any, withList) ?? "", /1\.860/);
  }

  // The walker reads by position, so these are not carriers either.
  const found = (document: unknown) => {
    const paths: string[] = [];
    eachRulesetConditionValue860(document, (path) => paths.push(path.join(".")));
    return paths;
  };
  assert.deepEqual(found(doc()), []);
  assert.deepEqual(found(valued()).filter((one) => /^combat\.conditions\.\d+\.value$/.test(one)).length, 2);

  // ── The package gate: Capability API 1.862, contests against the target's own DC with critical results.
  {
    const contestIssue =
      'A ruleset with contests against the target\'s own DC ("defenderDc"), critical results ("onCriticalWin", "onCriticalLoss"), contest damage ("damage") or contest condition values ("value") requires schemaVersion 2 and capabilityApi 1.862 or newer';
    const withContest = (edit: (contest: Record<string, any>) => void) =>
      doc((d) => {
        const contest = structuredClone(d.combat.contests[1]);
        edit(contest);
        d.combat.contests.push({ ...contest, id: "tested" });
      });
    const contestCarriers: [string, (contest: Record<string, any>) => void][] = [
      [
        "a target's own DC",
        (c) => {
          delete c.defender;
          c.defenderDc = { save: "dex_save" };
        },
      ],
      ["a critical win", (c) => void (c.onCriticalWin = { applies: [{ condition: "prone" }] })],
      ["a critical loss", (c) => void (c.onCriticalLoss = { appliesToActor: [{ condition: "prone" }] })],
      ["a win's damage", (c) => void (c.onWin.damage = { dice: "1d6" })],
      ["a critical win's damage", (c) => void (c.onCriticalWin = { damage: { flat: 2 } })],
      ["a win's number", (c) => void (c.onWin.applies = [{ condition: "frightened", value: 1 }])],
      [
        "a number on both sides",
        (c) => void (c.onWin.both = { applies: [{ condition: "frightened", value: 1 }], whileTargetHolds: "grappled" }),
      ],
      [
        "an entry on both sides written out without a number",
        (c) => void (c.onWin.both = { applies: [{ condition: "restrained" }], whileTargetHolds: "grappled" }),
      ],
      [
        "a critical win's number on both sides",
        (c) =>
          void (c.onCriticalWin = {
            both: { applies: [{ condition: "frightened", value: 2 }], whileTargetHolds: "grappled" },
          }),
      ],
      ["a critical win's number", (c) => void (c.onCriticalWin = { applies: [{ condition: "frightened", value: 2 }] })],
      [
        "the actor's number",
        (c) => void (c.onCriticalLoss = { appliesToActor: [{ condition: "frightened", value: 1 }] }),
      ],
    ];
    for (const [what, edit] of contestCarriers) {
      const document = withContest(edit);
      assert.equal(gate(861, document), contestIssue, `${what} is gated`);
      assert.doesNotMatch(gate(862, document) ?? "", /1\.862/, `${what} installs at 1.862`);
    }
    // Read by position: the example's own contests, a pin's bare ids, a condition's own value and an
    // author's ids named like the keys are no contest keys of 1.862.
    const contestBystanders: [string, (document: Record<string, any>) => void][] = [
      ["the example's contests", () => {}],
      [
        "a pin's bare ids",
        (d) => void (d.combat.contests[1].onWin.both = { applies: ["restrained"], whileTargetHolds: "grappled" }),
      ],
      ["a condition's value", (d) => void (conditionOf(d, "blinded").value = { max: 3 })],
      [
        "fields and budgets with those ids",
        (d) => {
          d.combat.economy.budgets.push({ id: "damage", label: "Damage", per: "turn", count: 1 });
          d.sheet.fields.push({ id: "defenderDc", label: "DC", type: "number" });
        },
      ],
    ];
    for (const [what, edit] of contestBystanders) {
      assert.doesNotMatch(gate(860, doc(edit)) ?? "", /1\.862/, `${what} is not gated`);
    }
  }

  // ── The number in a fight.
  type Rules = ReturnType<typeof accepted>;
  type Put = { condition: string; value?: unknown; duration?: unknown; [key: string]: unknown };
  /** A spell of the hero's that puts one condition on whoever it is pointed at, with no roll. */
  const puts = (id: string, applies: Put, extra: Record<string, unknown> = {}) => ({
    id: id.replaceAll(" ", "-"),
    label: id,
    rows: [{ list: "spells", values: { name: id, level: 1, prepared: true } }],
    mechanics: { kind: "debuff", range: 60, applies: [{ duration: "instant", ...applies }], ...extra },
  });
  /** Slowed for a round, and warded for as long as that slowed is on. */
  const linked = (id: string, value: number, { reverse = false, ...extra }: Record<string, unknown> = {}) => {
    const applies = [
      { condition: "slowed", value, duration: { rounds: 1 } },
      { condition: "warded", duration: "instant", endsWith: "slowed" },
    ];
    return puts(id, { condition: "slowed" }, { ...extra, applies: reverse ? applies.reverse() : applies });
  };
  const spells = [
    ...[1, 2, 3, 4].map((value) => puts(`fright ${value}`, { condition: "frightened", value })),
    puts("fright 1 for 6", { condition: "frightened", value: 1, duration: { rounds: 6 } }),
    puts("fright", { condition: "frightened" }),
    puts("slow 1", { condition: "slowed", value: 1 }),
    puts("slow 2", { condition: "slowed", value: 2 }),
    puts("slow 2 for 1", { condition: "slowed", value: 2, duration: { rounds: 1 } }),
    puts("slow 1 for 6", { condition: "slowed", value: 1, duration: { rounds: 6 } }),
    puts("slow 1 for 2", { condition: "slowed", value: 1, duration: { rounds: 2 } }),
    puts("slow 1 of mine", { condition: "slowed", value: 1, duration: { rounds: 1, of: "source" } }),
    puts("slow 9", { condition: "slowed", value: { const: 9 } }),
    puts("slow 0", { condition: "slowed", value: { const: 0 } }),
    puts("slow by level", { condition: "slowed", value: { field: "level" } }),
    puts("slow 2 held", { condition: "slowed", value: 2, duration: { rounds: 10 } }, { concentration: true }),
    puts("slow 1 held", { condition: "slowed", value: 1, duration: { rounds: 10 } }, { concentration: true }),
    puts("slow 1 until it attacks", { condition: "slowed", value: 1, endsAfter: "own-attack" }),
    puts("slow 2 until it attacks", { condition: "slowed", value: 2, endsAfter: "own-attack" }),
    puts("slow 2 while it holds off", { condition: "slowed", value: 2, endsWhenHolder: { attacks: true } }),
    puts(
      "slow 2 save ends",
      { condition: "slowed", value: 2, duration: "until-save", saveEnds: { save: "wis_save", at: "turn-end" } },
      { save: { save: "dex_save", onSuccess: "negates" } },
    ),
    puts(
      "slow me 2 held",
      { condition: "slowed", value: 2, duration: { rounds: 10 } },
      { targets: "self", concentration: true },
    ),
    puts("slow me 2 for 3", { condition: "slowed", value: 2, duration: { rounds: 3 } }, { targets: "self" }),
    puts("weary me", { condition: "weary" }, { targets: "self", concentration: true }),
    {
      ...puts("zap", { condition: "fleeing" }),
      mechanics: { kind: "attack", range: 60, save: { save: "dex_save", onSuccess: "half" }, amount: { flat: 4 } },
    },
    puts("weighed me", { condition: "weighed" }, { targets: "self" }),
    {
      ...puts("surge", { condition: "fleeing" }),
      mechanics: { kind: "utility", targets: "self", budget: "bonus", gives: [{ budget: "action", count: 1 }] },
    },
    puts("ward", { condition: "warded" }, { concentration: true }),
    puts("off guard", { condition: "off_guard" }),
    puts("clumsy", { condition: "clumsy", value: 1 }),
    puts("quicken", { condition: "quickened" }),
    puts("drain", { condition: "drained", value: 2 }),
    puts("drain 3 for 1", { condition: "drained", value: 3, duration: { rounds: 1 } }, { targets: "self" }),
    ...[2, 3].map((value) =>
      puts(
        `drain ${value} for a day`,
        { condition: "drained", value, duration: "until-dispelled", lastsDays: { const: 1 } },
        { targets: "self" },
      ),
    ),
    puts("heartened", { condition: "heartened", value: { const: 3 } }, { targets: "self" }),
    puts("slow me 1", { condition: "slowed", value: 1 }, { targets: "self" }),
    puts("slow me 2 for 1", { condition: "slowed", value: 2, duration: { rounds: 1 } }, { targets: "self" }),
    puts(
      "burst",
      { condition: "fleeing" },
      { kind: "debuff", targets: "enemy", save: { save: "dex_save", onSuccess: "negates" } },
    ),
    puts("dread", { condition: "dread" }),
    puts("menace", { condition: "menacing" }),
    puts("remedy", { condition: "fleeing" }, { ends: { conditions: ["slowed", "frightened"] } }),
    {
      ...puts("remedy of beasts", { condition: "fleeing" }),
      mechanics: { kind: "utility", range: 60, ends: { conditions: ["slowed"], from: { types: ["beast"] } } },
    },
    {
      ...puts("dispel", { condition: "fleeing" }),
      mechanics: { kind: "utility", range: 60, endsSpells: { catalogs: ["spells"] } },
    },
    // Each of these is saved against as it goes on, and a 1 fails.
    ...[
      { id: "slow 2 until saved", value: 2, saveEnds: {} },
      { id: "slow 2 for 6 or saved", value: 2, duration: { rounds: 6 }, saveEnds: {} },
      {
        id: "slow 2 for 2 or saved on my turn",
        value: 2,
        duration: { rounds: 2 },
        saveEnds: { at: "source-turn-start" },
      },
      { id: "slow 2 for 10 or saved twice", value: 2, duration: { rounds: 10 }, saveEnds: { successes: 2 } },
      { id: "slow 1 until saved twice", value: 1, saveEnds: { successes: 2 } },
      { id: "slow 2 until it worsens", value: 2, saveEnds: { failures: { count: 1, becomes: "off_guard" } } },
    ].map(({ id, saveEnds, ...applies }) =>
      puts(
        id,
        {
          condition: "slowed",
          duration: "until-save",
          ...applies,
          saveEnds: { save: "wis_save", at: "turn-end", ...saveEnds },
        },
        { save: { save: "dex_save", onSuccess: "negates" } },
      ),
    ),
    puts("slow 1 for 4 of my turns", {
      condition: "slowed",
      value: 1,
      duration: { rounds: 4, of: "source", at: "turn-start" },
    }),
    // A second condition that lasts as long as the first, written after it and before it.
    ...[1, 2].map((value) => linked(`slow ${value} and ward`, value)),
    linked("ward and slow 1", 1, { reverse: true }),
    linked("slow me 2 and ward", 2, { targets: "self" }),
    puts(
      "ward and slow me 2",
      { condition: "warded" },
      {
        targets: "self",
        applies: [
          { condition: "warded", duration: { rounds: 1 } },
          { condition: "slowed", value: 2, duration: "instant", endsWith: "warded" },
        ],
      },
    ),
    puts("slow me 1 for 1", { condition: "slowed", value: 1, duration: { rounds: 1 } }, { targets: "self" }),
    puts("grudge", { condition: "grudge", duration: { rounds: 1 } }),
    puts("fear", { condition: "frightened" }, { save: { save: "wis_save", onSuccess: "negates" }, applies: fear() }),
  ];
  const fightDocument = (edit?: (d: Record<string, any>) => void) =>
    valued((d) => {
      // The action economy of three actions a turn.
      d.combat.economy.budgets.find((one: { id: string }) => one.id === "action").count = 3;
      d.combat.creatureTypes = { types: [{ id: "beast", label: "Beast" }] };
      delete wailing(d).applies;
      wailing(d).applies = [{ condition: "fleeing", duration: "instant" }];
      for (const [id, label] of [
        ["off_guard", "Off guard"],
        ["clumsy", "Clumsy"],
        ["quickened", "Quickened"],
        ["drained", "Drained"],
        ["warded", "Warded"],
        ["heartened", "Heartened"],
        ["dread", "Dread"],
        ["menacing", "Menacing"],
        ["weary", "Weary"],
        ["sore", "Sore"],
        ["weighed", "Weighed"],
        ["grudge", "Grudge"],
      ])
        d.sheet.live.conditions.push({ id, label });
      d.combat.conditions.push(
        { condition: "off_guard", modifiers: [{ to: "defense", flat: -2, kind: "circumstance" }] },
        {
          condition: "clumsy",
          value: { max: 4 },
          modifiers: [
            { to: "attacks", perValue: -1, blow: "ranged", kind: "status" },
            { to: "saves", perValue: -1, saves: ["dex_save"], kind: "status" },
            { to: "defense", perValue: -1, kind: "status" },
          ],
        },
        { condition: "quickened", budgets: [{ budget: "action", flat: 1 }] },
        { condition: "drained", value: { max: 4 }, modifiers: [{ to: "saves", perValue: -1, saves: ["con_save"] }] },
        { condition: "warded", effects: [] },
        { condition: "weary", onEnd: { applies: [{ condition: "slowed", value: 1, duration: { rounds: 6 } }] } },
        {
          condition: "sore",
          harms: { at: "attacks-source", flat: 1 },
          onDamaged: { applies: [{ condition: "slowed", value: 1, duration: { rounds: 6 } }] },
        },
        { condition: "weighed", budgets: [{ budget: "action", flat: -1 }] },
        {
          condition: "grudge",
          onEnd: {
            applies: [
              {
                condition: "frightened",
                value: 2,
                duration: { rounds: 5, of: "source" },
                endsAfter: "own-attack",
              },
            ],
          },
        },
        // A condition with no number of its own keeps reading its applier's.
        { condition: "heartened", temporary: { at: "turn-start", value: true } },
        // One that puts another on as it goes on, and one that spreads another.
        { condition: "dread", alsoApplies: ["frightened"] },
        { condition: "menacing", auras: [{ distance: 10, side: "allies", conditions: ["slowed"] }] },
      );
      d.catalogs.push({ id: "spells", label: "Spells", feeds: ["spells"], entries: structuredClone(spells) });
      edit?.(d);
    });
  const rules = accepted(fightDocument());
  const spellOf = (document: Record<string, any>, id: string) =>
    document.catalogs
      .find((one: { id: string }) => one.id === "spells")
      .entries.find((one: { id: string }) => one.id === id);
  const dice = (...faces: number[]): RulesetCombatRoller => {
    let index = 0;
    return (sides) => {
      assert.ok(index < faces.length, `the script ran out of dice (a d${sides} was asked for)`);
      return faces[index++]!;
    };
  };
  const block = (extra: Record<string, unknown> = {}) =>
    ({
      health: 200,
      defense: 18,
      initiativeModifier: 0,
      speed: 30,
      saves: { dex_save: 7, wis_save: 3 },
      actions: [
        { id: "sword", name: "Sword", budget: "action", toHit: 9, reach: 5, damage: { flat: 1 } },
        { id: "bow", name: "Bow", budget: "action", toHit: 9, range: { normal: 100 }, damage: { flat: 1 } },
        {
          id: "cow",
          name: "Cow",
          budget: "action",
          applies: [{ condition: "frightened", value: 2, duration: "instant" }],
        },
        {
          id: "cower",
          name: "Cower",
          budget: "action",
          applies: [{ condition: "frightened", value: 3, duration: "instant" }],
        },
        {
          id: "trip",
          name: "Trip",
          budget: "action",
          applies: [{ condition: "slowed", value: 1, duration: { rounds: 6 } }],
        },
        {
          id: "floor",
          name: "Floor",
          budget: "action",
          applies: [{ condition: "slowed", value: 2, duration: "instant" }],
        },
      ],
      ...extra,
    }) as any;
  const open = (definition: Rules = rules, live: Record<string, unknown> = {}, grid = false) => {
    const entries = definition.catalogs!.find((one) => one.id === "spells")!.entries!;
    return createRulesetEncounter({
      definition,
      bestiary: { spells: entries },
      seed: 1,
      roller: () => 10,
      combatants: [
        {
          id: "hero",
          name: "Hero",
          side: "party",
          build: rulesetSheetBuildSchema.parse({
            abilities: { str: 10, dex: 20, con: 10, int: 16, wis: 10, cha: 10 },
            fields: { level: 2, ac: 18, speed: 30, hp_max: 80, spellcasting_ability: "int" },
            lists: {
              spells: spells.flatMap((one) => rowsFromCatalogEntry("spells", one as any).map((row) => row.row)),
            },
          }),
          live,
          catalogs: { spells: entries },
        },
        { id: "fighter", name: "Fighter", side: "enemy", block: block() },
        { id: "friend", name: "Friend", side: "enemy", block: block() },
      ],
      ...(grid
        ? {
            board: {
              grid: { width: 12, height: 1, tiles: [Array(12).fill("plains")] },
              placements: { hero: { x: 0, y: 0 }, fighter: { x: 4, y: 0 }, friend: { x: 5, y: 0 } },
            },
          }
        : {}),
    } as any);
  };
  const who = (state: RulesetEncounterState, id = "fighter") => rulesetCombatant(state, id)!;
  const entryOf = (state: RulesetEncounterState, condition: string, id = "fighter") =>
    who(state, id).tracked.find((one) => one.condition === condition);
  const points = (state: RulesetEncounterState, condition: string, id = "fighter", definition = rules) =>
    entryOf(state, condition, id) ? rulesetConditionPoints(definition, who(state, id), condition) : undefined;
  /** What holds it, the value that counts first: each one's number and rounds. */
  const pile = (state: RulesetEncounterState, condition: string, id = "fighter") => {
    const top = entryOf(state, condition, id);
    return top ? [top, ...(top.beneath ?? [])].map((one) => [one.points, one.rounds]) : [];
  };
  const eventsOf = (events: RulesetCombatEvent[], condition: string) =>
    events.flatMap((event) =>
      event.type === "condition" && event.condition === condition
        ? [{ reason: event.reason, active: event.active, ...("points" in event ? { points: event.points } : {}) }]
        : [],
    );
  /** One use of what somebody has, on their own turn, with a full turn's actions to spend. */
  const use = (
    state: RulesetEncounterState,
    label: string,
    { by = "hero", at = "fighter", faces = [] as number[], definition = rules, fresh = true } = {},
  ) => {
    if (fresh) {
      state.turn = state.order.indexOf(by);
      who(state, by).budgets.action = 3;
    }
    const option = rulesetCombatOptions(definition, state, by).find((one) => one.label === label);
    assert.ok(option, `${by} has ${label}`);
    const step = applyRulesetCombatChoice(
      definition,
      state,
      { actorId: by, optionId: option.id, targetIds: [at] },
      dice(...faces),
    );
    assert.ok(!step.events.some((one) => one.type === "refused"), JSON.stringify(step.events));
    return step;
  };
  const cast = (state: RulesetEncounterState, ...labels: string[]) =>
    labels.reduce((now, label) => use(now, label).state, state);
  const castOnSelf = (state: RulesetEncounterState, ...labels: string[]) =>
    labels.reduce((now, label) => use(now, label, { at: "hero" }).state, state);
  /** The hero slowed by a creature, with no spell: 1 for 6 rounds. */
  const tripped = (definition = rules) => use(open(definition), "Trip", { by: "friend", at: "hero", definition }).state;
  /** Their turn ended, as if it were theirs now. */
  const endTurn = (state: RulesetEncounterState, id = "fighter", definition = rules) => {
    const next = structuredClone(state);
    next.turn = next.order.indexOf(id);
    return advanceRulesetTurn(definition, next, () => 10);
  };
  /** The same, with one face on every die. */
  const turnWith = (state: RulesetEncounterState, face: number, id = "fighter") => {
    const next = structuredClone(state);
    next.turn = next.order.indexOf(id);
    return advanceRulesetTurn(rules, next, () => face);
  };
  /** Round the order until it is their turn. */
  const toTurn = (state: RulesetEncounterState, id = "fighter", definition = rules) => {
    let now = endTurn(state, currentRulesetActor(state)!.id, definition).state;
    for (let step = 0; step < 4 && currentRulesetActor(now)!.id !== id; step++)
      now = endTurn(now, currentRulesetActor(now)!.id, definition).state;
    assert.equal(currentRulesetActor(now)!.id, id);
    return now;
  };
  /** The fighter's attack bonus, AC and Reflex as the dice read them. */
  const numbers = (state: RulesetEncounterState, weapon = "Sword", definition = rules) => {
    const swing = use(structuredClone(state), weapon, { by: "fighter", at: "hero", faces: [10], definition });
    const attack = swing.events.find((one) => one.type === "attack")!;
    assert.equal(attack.type, "attack");
    const save = use(structuredClone(state), "burst", { faces: [10], definition }).events.find(
      (one) => one.type === "save",
    );
    return [
      attack.type === "attack" ? attack.total - 10 : 0,
      rulesetDefenseAgainst(definition, definition.combat!, state, who(state), who(state, "hero")).defense,
      save?.type === "save" ? save.total - 10 : 0,
    ];
  };

  // The worked examples: a fighter with +9 to hit, AC 18 and Reflex +7.
  {
    assert.deepEqual(numbers(open()), [9, 18, 7]);
    const two = use(open(), "fright 2");
    assert.deepEqual(eventsOf(two.events, "frightened"), [{ reason: "applied", active: true, points: 2 }]);
    assert.deepEqual(numbers(two.state), [7, 16, 5]);
    const one = endTurn(two.state);
    assert.deepEqual(eventsOf(one.events, "frightened"), [{ reason: "lowered", active: true, points: 1 }]);
    assert.deepEqual(numbers(one.state), [8, 17, 6]);
    const gone = endTurn(one.state);
    assert.deepEqual(eventsOf(gone.events, "frightened"), [{ reason: "expired", active: false }]);
    assert.deepEqual(numbers(gone.state), [9, 18, 7]);
    assert.equal(entryOf(gone.state, "frightened"), undefined);
    // Put on again: the higher stays, and they never add.
    assert.deepEqual(numbers(cast(open(), "fright 1", "fright 2")), [7, 16, 5]);
    const lower = use(cast(open(), "fright 2"), "fright 1");
    assert.deepEqual(numbers(lower.state), [7, 16, 5]);
    assert.deepEqual(eventsOf(lower.events, "frightened"), [{ reason: "already", active: false, points: 2 }]);
    // Clumsy 1, melee and ranged.
    const clumsy = cast(open(), "clumsy");
    assert.deepEqual(numbers(clumsy), [9, 17, 6]);
    assert.deepEqual(numbers(clumsy, "Bow"), [8, 17, 6]);
    // Two kinds add.
    assert.deepEqual(numbers(cast(open(), "fright 1", "off guard")), [8, 15, 6]);
    // Only the holder's own turns count it down.
    assert.equal(points(endTurn(two.state, "friend").state, "frightened"), 2);
    assert.equal(points(endTurn(two.state, "hero").state, "frightened"), 2);
  }

  // The log's numbers: each bonus names the value it came from, and one from a condition with none does not.
  {
    const swing = use(cast(open(), "fright 2", "off guard"), "Sword", { by: "fighter", at: "hero", faces: [10] });
    const attack = swing.events.find((one) => one.type === "attack");
    assert.ok(attack?.type === "attack");
    assert.deepEqual(attack.bonuses, [{ condition: "frightened", points: 2, value: -2 }]);
    const state = cast(open(), "fright 2", "off guard");
    const { guards } = rulesetDefenseAgainst(rules, rules.combat!, state, who(state), who(state, "hero"));
    assert.deepEqual(
      [...guards].sort((a, b) => a.condition.localeCompare(b.condition)),
      [
        { condition: "frightened", points: 2, value: -2 },
        { condition: "off_guard", value: -2 },
      ],
    );
    // A save rolled, and the difficulty of theirs: every reader takes the number from the one list.
    const active = rulesetActiveConditions(rules, rules.combat!, who(state), state).find(
      (one) => one.condition === "frightened",
    )!;
    assert.equal(active.points, 2);
    assert.ok(active.modifiers!.every((one) => one.flat === -2 && one.perValue === undefined));
    // The ruleset itself is left as it was written.
    assert.equal(conditionOf(rules as any, "frightened").modifiers[0].perValue, -1);
  }

  // Slowed takes its action off as a turn starts.
  {
    const slowed = toTurn(cast(open(), "slow 1"));
    assert.equal(who(slowed).budgets.action, 2);
    assert.equal(who(toTurn(cast(open(), "slow 2"))).budgets.action, 1);
    assert.equal(who(toTurn(cast(open(), "slow 1", "quicken"))).budgets.action, 3);
    // Gained in the middle of their turn, that turn is left alone and the next is not.
    const midway = toTurn(open(), "hero");
    assert.equal(who(midway, "hero").budgets.action, 3);
    const later = use(midway, "slow me 1", { at: "hero", fresh: false }).state;
    assert.equal(points(later, "slowed", "hero"), 1);
    assert.equal(who(later, "hero").budgets.action, 2, "only what the spell itself cost");
    const next = endTurn(later, "hero").state;
    assert.equal(who(toTurn(next, "hero"), "hero").budgets.action, 2, "and the next turn is one short");
    // Held as the fight opens, from the sheet: the first turn is a short one.
    const opened = open(rules, { conditions: ["slowed"] });
    assert.equal(who(opened, "hero").budgets.action, 2);
    assert.equal(who(toTurn(opened, "hero"), "hero").budgets.action, 2);
    // Never below none.
    assert.equal(who(toTurn(cast(open(), "slow 9"))).budgets.action, 0);
    // One that ends as the turn starts takes nothing from it.
    const counted = accepted(
      fightDocument((d) => void (conditionOf(d, "slowed").value.decreases = { at: "turn-start", by: 1 })),
    );
    const two = use(open(counted), "slow 2", { definition: counted }).state;
    const first = toTurn(two, "fighter", counted);
    assert.equal(points(first, "slowed", "fighter", counted), 1);
    assert.equal(who(first).budgets.action, 2);
    assert.equal(who(toTurn(first, "fighter", counted)).budgets.action, 3);
  }

  // Slowed 2 for 1 round over slowed 1 for 6: slowed 2, then slowed 1 for the other 5.
  {
    for (const order of [
      ["slow 1 for 6", "slow 2 for 1"],
      ["slow 2 for 1", "slow 1 for 6"],
    ]) {
      const both = cast(open(), ...order);
      assert.deepEqual(
        pile(both, "slowed"),
        [
          [2, 1],
          [1, 6],
        ],
        order.join(", "),
      );
      assert.equal(who(both).tracked.filter((one) => one.condition === "slowed").length, 1);
      const first = toTurn(both);
      assert.equal(who(first).budgets.action, 1);
      const ended = endTurn(first);
      assert.deepEqual(eventsOf(ended.events, "slowed"), [{ reason: "lowered", active: true, points: 1 }]);
      assert.deepEqual(pile(ended.state, "slowed"), [[1, 5]]);
      assert.equal("beneath" in entryOf(ended.state, "slowed")!, false);
      let now = ended.state;
      for (let round = 0; round < 4; round++) now = endTurn(now).state;
      assert.deepEqual(pile(now, "slowed"), [[1, 1]]);
      assert.deepEqual(eventsOf(endTurn(now).events, "slowed"), [{ reason: "expired", active: false }]);
    }
    // What waits says what was put on.
    assert.deepEqual(eventsOf(use(cast(open(), "slow 2 for 1"), "slow 1 for 6").events, "slowed"), [
      { reason: "applied", active: true, points: 1 },
    ]);
  }

  // Frightened 3 over frightened 1, and the reverse: the 1 never outlasts the 3, so nothing waits.
  {
    for (const order of [
      ["fright 1", "fright 3"],
      ["fright 3", "fright 1"],
    ])
      assert.deepEqual(pile(cast(open(), ...order), "frightened"), [[3, null]], order.join(", "));
    // One with rounds under one without counts down beside it, and both are gone together.
    const timed = cast(open(), "fright 2", "fright 1 for 6");
    assert.deepEqual(pile(timed, "frightened"), [[2, null]]);
  }

  // The same number twice: the longer stays.
  {
    assert.deepEqual(pile(cast(open(), "slow 1 for 2", "slow 1 for 6"), "slowed"), [[1, 6]]);
    assert.deepEqual(pile(cast(open(), "slow 1 for 6", "slow 1 for 2"), "slowed"), [[1, 6]]);
    assert.deepEqual(pile(cast(open(), "slow 1 for 6", "slow 1"), "slowed"), [[1, null]]);
    assert.deepEqual(pile(cast(open(), "slow 1", "slow 1 for 6"), "slowed"), [[1, null]]);
    assert.deepEqual(eventsOf(use(cast(open(), "slow 1"), "slow 1").events, "slowed"), [
      { reason: "already", active: false, points: 1 },
    ]);
    // A clock on somebody else's turns cannot be weighed against the holder's, so neither is dropped.
    assert.deepEqual(pile(cast(open(), "slow 1 for 2", "slow 1 of mine"), "slowed").length, 2);
    const used = cast(open(), "slow 2 for 1", "slow 1 until it attacks");
    assert.equal(pile(used, "slowed").length, 2);
    // What waits ends by its own terms too: used up, it does not come back.
    const swung = use(used, "Sword", { by: "fighter", at: "hero", faces: [10] }).state;
    assert.deepEqual(pile(swung, "slowed"), [[2, 1]]);
  }

  // Beneath a source's own clock: the waiting one runs down on its caster's turns.
  {
    const both = cast(open(), "slow 2", "slow 1 of mine");
    assert.equal(pile(both, "slowed").length, 1, "nothing outlasts no clock");
    const timed = cast(open(), "slow 2 for 1", "slow 1 of mine");
    assert.equal(pile(timed, "slowed").length, 2);
    // Put on in the caster's own turn, its one round is their next turn.
    const passed = endTurn(endTurn(timed, "hero").state, "hero").state;
    assert.deepEqual(pile(passed, "slowed"), [[2, 1]]);
  }

  // A cure takes off all of it, and so does a removal of any other kind.
  {
    const cured = use(cast(open(), "slow 1 for 6", "slow 2 for 1"), "remedy");
    assert.equal(entryOf(cured.state, "slowed"), undefined);
    assert.deepEqual(eventsOf(cured.events, "slowed"), [{ reason: "cured", active: false }]);
  }

  // Concentration ends only what it holds.
  {
    const lowerHeld = cast(open(), "slow 1 held", "slow 2 for 1");
    assert.equal(pile(lowerHeld, "slowed").length, 2);
    assert.equal(who(lowerHeld, "hero").concentrating?.label, "slow 1 held");
    const letGo = use(lowerHeld, "ward");
    assert.deepEqual(pile(letGo.state, "slowed"), [[2, 1]]);
    assert.deepEqual(eventsOf(letGo.events, "slowed"), []);
    // The other way about, the one it does not hold takes over.
    const higherHeld = use(cast(open(), "slow 2 held", "slow 1"), "ward");
    assert.deepEqual(pile(higherHeld.state, "slowed"), [[1, null]]);
    assert.deepEqual(eventsOf(higherHeld.events, "slowed"), [{ reason: "lowered", active: true, points: 1 }]);
    // Put on beneath a higher one, it holds somebody, so the spell is kept up.
    const beneath = cast(open(), "slow 2 for 1", "slow 1 held");
    assert.equal(who(beneath, "hero").concentrating?.label, "slow 1 held");
    assert.equal(pile(beneath, "slowed").length, 2);
    // Cured beneath the other, the spell holds nobody and ends.
    assert.equal(who(use(beneath, "remedy").state, "hero").concentrating, null);
  }

  // An action handed over mid-turn: what slowed takes counts only as a turn starts, so it never eats the gift.
  {
    const surge = (state: RulesetEncounterState) =>
      who(use(state, "surge", { at: "hero", fresh: false }).state, "hero").budgets.action;
    const fresh = toTurn(open(), "hero");
    assert.equal(surge(structuredClone(fresh)), 4);
    const midway = structuredClone(fresh);
    who(midway, "hero").tracked.push({ condition: "slowed", rounds: null, points: 1 });
    assert.equal(who(midway, "hero").budgets.action, 3);
    assert.equal(surge(midway), 4, "slowed since the turn began, and 3 were left");
    const slowed = toTurn(use(open(), "slow me 1", { at: "hero" }).state, "hero");
    assert.equal(who(slowed, "hero").budgets.action, 2);
    assert.equal(surge(slowed), 3, "slowed as the turn began");
    // A plain change still counts toward the most a turn holds, whenever it came.
    const weighed = structuredClone(fresh);
    who(weighed, "hero").tracked.push({ condition: "weighed", rounds: null });
    assert.equal(surge(weighed), 3);
  }

  // Used up, or saved against, only the one effect is over, and what waits beneath takes over.
  {
    const lowered = [{ reason: "lowered", active: true, points: 1 }];
    for (const label of ["slow 2 until it attacks", "slow 2 while it holds off"]) {
      const both = cast(open(), "slow 1 for 6", label);
      assert.deepEqual(pile(both, "slowed"), [
        [2, null],
        [1, 6],
      ]);
      const swung = use(both, "Sword", { by: "fighter", at: "hero", faces: [10] });
      assert.deepEqual(pile(swung.state, "slowed"), [[1, 6]], label);
      assert.deepEqual(eventsOf(swung.events, "slowed"), lowered, label);
      // With nothing beneath, the condition is over.
      const alone = use(cast(open(), label), "Sword", { by: "fighter", at: "hero", faces: [10] });
      assert.deepEqual(eventsOf(alone.events, "slowed"), [{ reason: "spent", active: false }]);
    }
    const held = use(cast(open(), "slow 1 until it attacks"), "slow 2 save ends", { faces: [1] }).state;
    assert.deepEqual(pile(held, "slowed"), [
      [2, null],
      [1, null],
    ]);
    const roll = (state: RulesetEncounterState, face: number) => {
      const next = structuredClone(state);
      next.turn = next.order.indexOf("fighter");
      return advanceRulesetTurn(rules, next, () => face);
    };
    const saved = roll(held, 20);
    assert.deepEqual(pile(saved.state, "slowed"), [[1, null]]);
    assert.deepEqual(eventsOf(saved.events, "slowed"), lowered);
    assert.equal(pile(roll(held, 1).state, "slowed").length, 2);
    // A cure is of the condition, whatever held it.
    const cured = use(held, "remedy");
    assert.equal(entryOf(cured.state, "slowed"), undefined);
    assert.deepEqual(eventsOf(cured.events, "slowed"), [{ reason: "cured", active: false }]);
    // So is an end its own rule gives it, which every one of them meets.
    const restless = accepted(fightDocument((d) => void (conditionOf(d, "slowed").endsWhenHolder = { attacks: true })));
    const both = use(use(open(restless), "slow 1 for 6", { definition: restless }).state, "slow 2 for 1", {
      definition: restless,
    }).state;
    const swung = use(both, "Sword", { by: "fighter", at: "hero", faces: [10], definition: restless });
    assert.equal(entryOf(swung.state, "slowed"), undefined);
    assert.deepEqual(eventsOf(swung.events, "slowed"), [{ reason: "spent", active: false }]);
  }

  // What another condition leaves behind, or harm brings on, in the middle of its holder's turn starts with
  // their next turn: its own clock is the longer one, not the clock of what it waits beneath.
  {
    const piled = [
      [2, 3],
      [1, 7],
    ];
    const weary = use(toTurn(open(), "hero"), "weary me", { at: "hero" }).state;
    const slowed = use(weary, "slow me 2 for 3", { at: "hero" }).state;
    assert.deepEqual(pile(use(slowed, "ward").state, "slowed", "hero"), piled);
    const sore = use(toTurn(open(), "hero"), "slow me 2 for 3", { at: "hero" }).state;
    who(sore, "hero").tracked.push({ condition: "sore", source: "fighter", rounds: null });
    const stung = use(sore, "zap", { faces: [1] });
    assert.ok(stung.events.some((one) => one.type === "damage" && one.targetId === "hero"));
    assert.deepEqual(pile(stung.state, "slowed", "hero"), piled);
  }

  // The number is whole, and from 1 to the most the condition holds.
  {
    assert.equal(points(cast(open(), "slow 9"), "slowed"), 3);
    assert.equal(points(cast(open(), "slow 0"), "slowed"), 1);
    assert.equal(points(cast(open(), "slow by level"), "slowed"), 2, "read off the caster's sheet");
    assert.equal(points(cast(open(), "fright"), "frightened"), 1, "1 where none is given");
    // A creature with no sheet puts on the number written for it.
    const cowed = use(open(), "Cow", { by: "friend", at: "hero" }).state;
    assert.equal(points(cowed, "frightened", "hero"), 2);
    // What a condition puts on with it is at 1.
    assert.equal(points(cast(open(), "dread"), "frightened"), 1);
  }

  // An entry stored with no number, or with a bad one, is read safely.
  {
    const read = (stored: Record<string, unknown>) => {
      const state = open();
      who(state).tracked.push({ condition: "frightened", rounds: null, ...stored } as any);
      const now = JSON.parse(JSON.stringify(state)) as RulesetEncounterState;
      assert.doesNotThrow(() => endTurn(now));
      return points(now, "frightened");
    };
    assert.equal(read({}), 1);
    assert.equal(read({ points: "many" }), 1);
    assert.equal(read({ points: -4 }), 1);
    assert.equal(read({ points: 99 }), 4);
    assert.equal(read({ points: 2.9 }), 2);
    assert.equal(read({ points: 3, beneath: "none" }), 3);
    assert.equal(read({ points: 3, beneath: [null, 7, { condition: "slowed", rounds: 1 }] }), 3);
    const state = open();
    who(state).tracked.push({ condition: "frightened", rounds: null });
    assert.deepEqual(numbers(state), [8, 17, 6]);
    assert.equal(entryOf(endTurn(state).state, "frightened"), undefined);
    assert.equal(rulesetConditionPoints(rules, who(state), "off_guard"), undefined);
    // Saved and read back, what waits is still there.
    const both = cast(open(), "slow 1 for 6", "slow 2 for 1");
    const back = JSON.parse(JSON.stringify(both)) as RulesetEncounterState;
    assert.deepEqual(pile(endTurn(back).state, "slowed"), [[1, 5]]);
  }

  // On a sheet with nothing tracked: 1, which waits beneath a higher one and counts down as any other.
  {
    const state = open(rules, { conditions: ["slowed"] });
    const higher = use(state, "slow me 2 for 1", { at: "hero" }).state;
    assert.deepEqual(
      pile(higher, "slowed", "hero").map(([, rounds]) => rounds),
      [1, null],
    );
    const back = endTurn(higher, "hero");
    assert.deepEqual(eventsOf(back.events, "slowed"), [{ reason: "lowered", active: true, points: 1 }]);
    assert.ok(rulesetCombatConditions(rules, who(back.state, "hero")).includes("slowed"));
    const frightened = endTurn(open(rules, { conditions: ["frightened"] }), "hero");
    assert.deepEqual(eventsOf(frightened.events, "frightened"), [{ reason: "expired", active: false }]);
    assert.equal(rulesetCombatConditions(rules, who(frightened.state, "hero")).includes("frightened"), false);
  }

  // An aura's: not counted down while it holds, under nothing, and what outlasts it is left as it parts.
  {
    const still = accepted(
      fightDocument((d) => {
        conditionOf(d, "slowed").value.decreases = { at: "turn-end", by: 1 };
      }),
    );
    const near = use(open(still, {}, true), "menace", { at: "friend", definition: still }).state;
    assert.equal(entryOf(near, "slowed")?.aura, "friend");
    const ended = endTurn(near, "fighter", still);
    assert.equal(entryOf(ended.state, "slowed")?.aura, "friend");
    assert.deepEqual(eventsOf(ended.events, "slowed"), []);

    const spread = use(open(rules, {}, true), "menace", { at: "friend" }).state;
    const over = cast(spread, "slow 1 for 6");
    assert.equal(pile(over, "slowed").length, 2);
    who(over, "friend").defeated = true;
    const parted = endTurn(over, "hero").state;
    assert.equal(entryOf(parted, "slowed")?.aura, undefined);
    assert.deepEqual(pile(parted, "slowed"), [[1, 6]]);
    // A higher one takes its place, and the aura is back as that ends.
    const above = cast(spread, "slow 2 for 1");
    assert.deepEqual(pile(above, "slowed"), [[2, 1]]);
    assert.equal(entryOf(endTurn(above).state, "slowed")?.aura, "friend");
  }

  // At the end of a fight: what counts down goes, as what has a clock does, and the rest stays.
  {
    const ended = cast(open(), "fright 3", "drain", "slow 1", "slow 2 for 1");
    const events = liftRulesetFightEffects(rules, ended);
    assert.equal(entryOf(ended, "frightened"), undefined);
    assert.deepEqual(eventsOf(events, "frightened"), [{ reason: "expired", active: false }]);
    assert.deepEqual(pile(ended, "drained"), [[2, null]]);
    assert.deepEqual(pile(ended, "slowed"), [[1, null]], "what has no clock takes over from what had one");
    assert.deepEqual(eventsOf(events, "slowed"), [{ reason: "lowered", active: true, points: 1 }]);
    // On a sheet too, and the summary of a fight that is over says the same.
    const party = use(open(rules, { conditions: ["frightened", "slowed"] }), "slow me 2 for 1", { at: "hero" }).state;
    const listed = (state: RulesetEncounterState) =>
      rulesetEncounterSummary(rules, state).party.find((one) => one.id === "hero")!.conditions;
    for (const id of ["fighter", "friend"]) who(party, id).defeated = true;
    assert.deepEqual(listed(party), ["slowed"]);
    liftRulesetFightEffects(rules, party);
    assert.deepEqual(rulesetCombatConditions(rules, who(party, "hero")), ["slowed"]);
  }

  // Saved against, what waited takes over, whatever its own rounds: a save may come at any time.
  for (const [lower, higher, left] of [
    ["slow 1 for 6", "slow 2 until saved", 5],
    ["slow 2 until saved", "slow 1 for 6", 5],
    ["slow 1", "slow 2 until saved", null],
    ["slow 1 for 6", "slow 2 for 6 or saved", 5],
  ] as const) {
    const saves = (label: string) => ({ faces: label.includes("saved") ? [1] : [] });
    const both = use(use(open(), lower, saves(lower)).state, higher, saves(higher)).state;
    assert.equal(pile(both, "slowed").length, 2, `${lower}, ${higher}`);
    assert.deepEqual(pile(turnWith(both, 20).state, "slowed"), [[1, left]], `${lower}, ${higher}`);
  }

  // Two held off by different saves are each saved against by themselves; the same one again is not two.
  {
    const once = use(open(), "slow 1 until saved twice", { faces: [1] }).state;
    const both = use(once, "slow 2 until saved", { faces: [1] }).state;
    assert.deepEqual(pile(both, "slowed"), [
      [2, null],
      [1, null],
    ]);
    assert.equal(pile(use(once, "slow 1 until saved twice", { faces: [1] }).state, "slowed").length, 1);
  }

  // The fight's end: what was put on with the entry that goes, goes too, though its condition stays.
  {
    const both = use(use(open(), "slow me 1", { at: "hero" }).state, "slow me 2 and ward", { at: "hero" }).state;
    assert.ok(entryOf(both, "warded", "hero"));
    const events = liftRulesetFightEffects(rules, both);
    assert.deepEqual(rulesetCombatConditions(rules, who(both, "hero")), ["slowed"]);
    assert.deepEqual(eventsOf(events, "warded"), [{ reason: "linked", active: false }]);
  }

  // And there, what goes with a condition leaves what others hold of it.
  {
    const ended = castOnSelf(open(), "slow me 1", "ward and slow me 2");
    const events = liftRulesetFightEffects(rules, ended);
    assert.equal(entryOf(ended, "warded", "hero"), undefined);
    assert.deepEqual(pile(ended, "slowed", "hero"), [[1, null]]);
    assert.deepEqual(eventsOf(events, "slowed").at(-1), { reason: "lowered", active: true, points: 1 });
  }

  // And what waits beneath an aura's comes off a sheet with it.
  {
    const near = open(rules, {}, true);
    who(near, "friend").side = "party";
    for (const [id, x] of [
      ["friend", 1],
      ["hero", 2],
      ["fighter", 3],
    ] as const)
      Object.assign(who(near, id), { x });
    who(near, "friend").tracked.push({ condition: "menacing", rounds: null });
    const spread = endTurn(near, "fighter").state;
    assert.equal(entryOf(spread, "slowed", "hero")?.aura, "friend");
    const both = use(spread, "Trip", { by: "fighter", at: "hero" }).state;
    assert.equal(pile(both, "slowed", "hero").length, 2);
    liftRulesetFightEffects(rules, both);
    assert.deepEqual(rulesetCombatConditions(rules, who(both, "hero")), []);
  }

  // What lasts as long as a condition is not put on where that condition was refused.
  for (const label of ["slow 1 and ward", "ward and slow 1"]) {
    const refusedOne = use(cast(open(), "slow 2"), label);
    assert.deepEqual(pile(refusedOne.state, "slowed"), [[2, null]], label);
    assert.equal(entryOf(refusedOne.state, "warded"), undefined, label);
    // Waiting beneath, it is on, and so is what goes with it.
    const waiting = cast(open(), "slow 2 until it attacks", label);
    assert.equal(pile(waiting, "slowed").length, 2);
    assert.ok(entryOf(waiting, "warded"), label);
    assert.equal(entryOf(endTurn(waiting).state, "warded"), undefined, label);
  }

  // What was put on with one that a higher, longer one replaces goes with it.
  {
    const replaced = use(cast(open(), "slow 1 and ward"), "slow 2");
    assert.deepEqual(pile(replaced.state, "slowed"), [[2, null]]);
    assert.equal(entryOf(replaced.state, "warded"), undefined);
    assert.deepEqual(eventsOf(replaced.events, "warded"), [{ reason: "linked", active: false }]);
    // The same use again keeps what it put on.
    assert.ok(entryOf(cast(open(), "slow 2 and ward", "slow 2 and ward"), "warded"));
  }

  // Counted saves still to make as the fight ends: each one's, the one that counts and those beneath it.
  {
    const lower = use(open(), "slow 1 until saved twice", { faces: [1] }).state;
    const counted = use(lower, "slow 2 for 10 or saved twice", { faces: [1] }).state;
    const timed = use(lower, "slow 2 for 1").state;
    for (const state of [lower, counted, timed])
      assert.equal(entryOf(settleRulesetFledFight(rules, state, () => 20).state, "slowed"), undefined);
  }

  // A save or a harm that ends the one that counts does not stop the clock of what waits beneath it.
  {
    const lower = cast(open(), "slow 1 for 4 of my turns");
    const both = use(lower, "slow 2 for 2 or saved on my turn", { faces: [1] }).state;
    const before = both.order[(both.order.indexOf("hero") + both.order.length - 1) % both.order.length]!;
    assert.deepEqual(pile(turnWith(both, 20, before).state, "slowed"), [[1, 3]]);
    assert.deepEqual(
      pile(turnWith(both, 1, before).state, "slowed").map(([, rounds]) => rounds),
      [before === "fighter" ? 1 : 2, 3],
    );
  }

  // The highest number counts, when one put on as a turn ended has not gone down with the rest.
  {
    const ended = endTurn(cast(open(), "fright 2", "grudge"));
    assert.deepEqual(
      pile(ended.state, "frightened").map(([held]) => held),
      [2, 1],
    );
    assert.equal(points(ended.state, "frightened"), 2);
  }

  // A cure of what beasts put on is offered where a beast's waits beneath somebody else's.
  {
    const state = tripped();
    (who(state, "friend").block as any).type = "beast";
    const beneath = castOnSelf(state, "slow me 2 for 1");
    const option = rulesetCombatOptions(rules, beneath, "hero").find((one) => one.label === "remedy of beasts")!;
    assert.deepEqual(rulesetOptionTargets(rules, beneath, "hero", option), ["hero"]);
    assert.deepEqual(pile(use(beneath, "remedy of beasts", { at: "hero" }).state, "slowed", "hero"), [[2, 1]]);
  }

  // A dispel takes off what spells put on, and what anything else did stays.
  {
    for (const label of ["slow me 2 for 3", "slow me 2 held"]) {
      const dispelled = use(castOnSelf(tripped(), label), "dispel", { at: "hero" });
      assert.deepEqual(pile(dispelled.state, "slowed", "hero"), [[1, 6]], label);
      assert.deepEqual(eventsOf(dispelled.events, "slowed"), [{ reason: "lowered", active: true, points: 1 }], label);
      assert.equal(who(dispelled.state, "hero").concentrating ?? null, null);
    }
    // Found beneath a higher one that no spell put on.
    const floored = use(castOnSelf(open(), "slow me 1"), "Floor", { by: "friend", at: "hero" }).state;
    assert.equal(pile(floored, "slowed", "hero").length, 2);
    const left = use(floored, "dispel", { at: "hero" });
    assert.deepEqual(pile(left.state, "slowed", "hero"), [[2, null]]);
    assert.deepEqual(eventsOf(left.events, "slowed"), []);
    // All of them where spells put on all of them.
    const spelled = use(castOnSelf(open(), "slow me 1", "slow me 2 for 1"), "dispel", { at: "hero" }).state;
    assert.equal(entryOf(spelled, "slowed", "hero"), undefined);
  }

  // From somebody else, a lower number or the same one that goes down at the same moment changes nothing.
  for (const first of ["Cower", "Cow"]) {
    const held = use(open(), first, { by: "friend", at: "hero" }).state;
    const again = use(held, "Cow", { by: "fighter", at: "hero" });
    assert.deepEqual(pile(again.state, "frightened", "hero"), [[first === "Cower" ? 3 : 2, null]], first);
    assert.deepEqual(
      eventsOf(again.events, "frightened"),
      [{ reason: "already", active: false, points: first === "Cower" ? 3 : 2 }],
      first,
    );
  }

  // It is kept where whoever put it on may end it: by falling, or by a cure of what their kind put on.
  for (const [what, edit] of [
    ["endsWhenSourceDown", (d: Record<string, any>) => void (conditionOf(d, "frightened").endsWhenSourceDown = true)],
    [
      "ends.from",
      (d: Record<string, any>) => void (spellOf(d, "remedy-of-beasts").mechanics.ends.conditions = ["frightened"]),
    ],
  ] as const) {
    const definition = accepted(fightDocument(edit));
    const held = use(open(definition), "Cower", { by: "friend", at: "hero", definition }).state;
    const both = use(held, "Cow", { by: "fighter", at: "hero", definition });
    assert.deepEqual(
      pile(both.state, "frightened", "hero").map(([points]) => points),
      [3, 2],
      what,
    );
    assert.deepEqual(eventsOf(both.events, "frightened"), [{ reason: "applied", active: true, points: 2 }], what);
  }

  // A stat block's own action that goes by what it put on itself, beside the same condition from somebody else.
  const facing = (own: unknown, other?: unknown) =>
    createRulesetEncounter({
      definition: rules,
      seed: 1,
      roller: () => 10,
      combatants: [
        { id: "hero", name: "Hero", side: "party", block: block() },
        { id: "fighter", name: "Fighter", side: "enemy", block: block({ actions: [...block().actions, own] }) },
        {
          id: "friend",
          name: "Friend",
          side: "enemy",
          block: block({ actions: [...block().actions, ...(other ? [other] : [])] }),
        },
      ],
    } as any);
  const mayUse = (state: RulesetEncounterState, find: (option: { label: string; sustain?: unknown }) => boolean) => {
    const now = structuredClone(state);
    now.turn = now.order.indexOf("fighter");
    who(now).budgets.action = 3;
    const option = rulesetCombatOptions(rules, now, "fighter").find(find as never);
    return option && rulesetOptionTargets(rules, now, "fighter", option).includes("hero") ? { now, option } : undefined;
  };
  // One that spares whoever its fear has left: its lower number waits beneath another's, so its end is seen.
  for (const [what, presence] of [
    ["by its list", { applies: [{ condition: "frightened", value: 1, duration: "instant" }] }],
    [
      "by what is worse",
      {
        save: {
          save: "wis_save",
          difficulty: 25,
          onSuccess: "negates",
          failedBy: { atLeast: 5, applies: [{ condition: "frightened", value: 1, duration: "instant" }] },
        },
        applies: [{ condition: "fleeing", duration: "instant" }],
      },
    ],
  ] as const) {
    for (const scared of [false, true]) {
      let state = facing({
        id: "presence",
        name: "Presence",
        budget: "action",
        oncePerTarget: { whenEnds: true },
        ...presence,
      });
      if (scared) state = use(state, "Cower", { by: "friend", at: "hero" }).state;
      state = use(state, "Presence", { by: "fighter", at: "hero", faces: "save" in presence ? [10] : [] }).state;
      assert.ok(
        mayUse(state, (one) => one.label === "Presence"),
        "while it lasts",
      );
      for (let turn = 0; turn < 4; turn++) state = endTurn(state, "hero").state;
      assert.equal(entryOf(state, "frightened", "hero"), undefined);
      assert.ok(
        !mayUse(state, (one) => one.label === "Presence"),
        `${what}, ${scared ? "beneath another's" : "alone"}`,
      );
    }
  }
  // Its own entry is the one whose end spares them, not an older one of the same user's that waits beneath it.
  {
    let state = facing({
      id: "presence",
      name: "Presence",
      budget: "action",
      oncePerTarget: { whenEnds: true },
      applies: [{ condition: "slowed", value: 3, duration: { rounds: 1 } }],
    });
    state = use(state, "Trip", { by: "fighter", at: "hero" }).state;
    state = use(state, "Presence", { by: "fighter", at: "hero" }).state;
    for (let turn = 0; turn < 2; turn++) state = endTurn(state, "hero").state;
    assert.deepEqual(
      pile(state, "slowed", "hero").map(([held]) => held),
      [1],
    );
    assert.ok(!mayUse(state, (one) => one.label === "Presence"), "spared as its own ends");
  }
  // What its user put on them is still theirs while it waits beneath somebody else's higher number.
  {
    let state = facing({
      id: "exploit",
      name: "Exploit",
      budget: "action",
      toHit: 9,
      reach: 5,
      damage: { flat: 1 },
      targetHolds: { fromSelf: ["slowed"] },
    });
    who(state).block!.attackModes = [{ mode: "advantage", targetHoldsFromSelf: ["slowed"] }] as any;
    state = use(state, "Trip", { by: "fighter", at: "hero" }).state;
    state = use(state, "Floor", { by: "friend", at: "hero" }).state;
    assert.deepEqual(
      pile(state, "slowed", "hero").map(([held]) => held),
      [2, 1],
    );
    assert.ok(
      mayUse(state, (one) => one.label === "Exploit"),
      "an action for whoever holds what it put on",
    );
    const swing = use(state, "Sword", { by: "fighter", at: "hero", faces: [10, 10] }).events.find(
      (one) => one.type === "attack",
    );
    assert.equal(swing?.type === "attack" && swing.mode, "advantage", "an attack at whoever holds what it put on");
  }
  // One its user may keep up, put on before or after somebody else's that lasts longer.
  {
    const clumsy = (rounds: number) => ({
      budget: "action",
      applies: [{ condition: "clumsy", value: 1, duration: { rounds } }],
    });
    const gaze = { id: "gaze", name: "Gaze", sustains: { budget: "action" }, ...clumsy(2) };
    for (const order of [
      ["Gaze", "Curse"],
      ["Curse", "Gaze"],
    ]) {
      let state = facing(gaze, { id: "curse", name: "Curse", ...clumsy(3) });
      for (const label of order)
        state = use(state, label, { by: label === "Gaze" ? "fighter" : "friend", at: "hero" }).state;
      for (let turn = 0; turn < 4; turn++) {
        state = endTurn(state, "hero").state;
        const kept = mayUse(state, (one) => one.sustain !== undefined);
        assert.ok(kept, `${order.join(", ")}: kept up after ${turn + 1}`);
        const choice = { actorId: "fighter", optionId: kept.option.id, targetIds: ["hero"] };
        const step = applyRulesetCombatChoice(rules, kept.now, choice, () => 10);
        assert.ok(step.events.some((one) => one.type === "sustained"));
        state = step.state;
      }
      assert.deepEqual(pile(state, "clumsy", "hero"), [[1, 2]], "its own is left, its rounds as they began");
    }
  }

  // What ends the condition that gave it ends the one use that counts, so another use waits.
  {
    const definition = accepted(
      fightDocument((d) => {
        spellOf(d, "surge").mechanics = { kind: "utility", targets: "self", endsCondition: "slowed" };
      }),
    );
    const both = ["slow me 2 for 3", "slow me 1 for 1"].reduce(
      (now, label) => use(now, label, { at: "hero", definition }).state,
      open(definition),
    );
    const shaken = use(both, "surge", { at: "hero", definition });
    assert.deepEqual(pile(shaken.state, "slowed", "hero"), [[1, 1]]);
  }

  // What a condition leaves behind as it ends, and what harm brings on with it, in either order.
  for (const reverse of [false, true]) {
    const left = [
      { condition: "slowed", value: 1, duration: { rounds: 3 } },
      { condition: "warded", duration: { rounds: 3 }, endsWith: "slowed" },
    ];
    if (reverse) left.reverse();
    const definition = accepted(fightDocument((d) => void (conditionOf(d, "grudge").onEnd.applies = left)));
    const ended = endTurn(use(open(definition), "grudge", { definition }).state, "fighter", definition).state;
    assert.ok(entryOf(ended, "slowed"));
    assert.ok(entryOf(ended, "warded"), `onEnd, ${reverse ? "linked first" : "linked last"}`);
  }
  for (const reverse of [false, true]) {
    const brought = [
      { condition: "slowed", value: 1, duration: { rounds: 3 } },
      { condition: "warded", duration: { rounds: 3 }, endsWith: "slowed" },
    ];
    if (reverse) brought.reverse();
    const definition = accepted(fightDocument((d) => void (conditionOf(d, "sore").onDamaged.applies = brought)));
    const sore = open(definition);
    who(sore).tracked.push({ condition: "sore", source: "hero", rounds: null });
    const hurt = use(sore, "zap", { faces: [1], definition }).state;
    assert.ok(entryOf(hurt, "slowed"));
    assert.ok(entryOf(hurt, "warded"), `onDamaged, ${reverse ? "linked first" : "linked last"}`);
  }

  // Let out of whoever holds them inside as that one's entry ends, though somebody else's still holds it.
  {
    const gulps = accepted(
      fightDocument((d) => void Object.assign(conditionOf(d, "slowed"), { inside: true, dragged: {} })),
    );
    const swallowed = use(open(gulps), "Floor", { by: "fighter", at: "hero", definition: gulps }).state;
    const held = use(swallowed, "slow me 1", { at: "hero", definition: gulps }).state;
    assert.equal(pile(held, "slowed", "hero").length, 2);
    assert.equal(who(held, "hero").insideOf, "fighter");
    const out = rulesetLetGoOfHeld(gulps, held, () => 10, "fighter", ["hero"]).state;
    assert.equal(points(out, "slowed", "hero", gulps), 1);
    assert.equal(who(out, "hero").insideOf, undefined);
  }
  // A shape given up takes what it kept on, and what that kept off healing and the temporary points it gave stay
  // with the condition, on the one beneath that counts now.
  {
    const { rulesetLeaveShape } = await import("../../../../packages/shared/src/features/ruleset-combat/shape.js");
    const holder = {
      uses: {},
      tracked: [
        {
          condition: "slowed",
          points: 1,
          rounds: null,
          kept: true,
          gaveTemp: 5,
          keptDamage: 3,
          beneath: [{ condition: "slowed", points: 1, rounds: 6, source: "friend" }],
        },
      ],
      shape: { condition: "form", form: {}, name: "Bear", was: { actions: [] }, lacked: [], keptOn: ["slowed"] },
    } as any;
    rulesetLeaveShape(holder);
    assert.deepEqual(holder.tracked, [
      { condition: "slowed", points: 1, rounds: 6, source: "friend", gaveTemp: 5, keptDamage: 3 },
    ]);
  }
  // Where a zone suppresses a spell's number on top, the number left says whose it is: whether its source is in
  // sight, and whether what keeps magic off their walk keeps it off.
  {
    const hushed = (edit: (d: Record<string, any>) => void) => {
      const definition = accepted(fightDocument(edit));
      let state = open(definition, {}, true);
      who(state, "friend").side = "party";
      state = use(state, "slow 2", { definition }).state;
      state = use(state, "Trip", { by: "friend", definition }).state;
      // The hero is out of the fighter's sight, and the friend beside them is not.
      state.board!.grid!.tiles[0]![2] = "wall";
      const hero = who(state, "hero");
      hero.actions.push({
        id: "hush",
        label: "Hush",
        zone: { rounds: 10, triggers: [], suppresses: { catalogs: ["spells"] } },
      } as any);
      hero.zones = [
        { actionId: "hush", label: "Hush", rounds: 10, anchor: "point", triggers: [], cells: [{ x: 4, y: 0 }] },
      ];
      assert.deepEqual(
        pile(state, "slowed").map(([held]) => held),
        [2, 1],
      );
      return { definition, state, fighter: who(state) };
    };
    const seen = hushed((d) => void (conditionOf(d, "slowed").whileSourceInSight = true));
    assert.ok(
      rulesetActiveConditions(seen.definition, seen.definition.combat!, seen.fighter, seen.state).some(
        (one) => one.condition === "slowed",
      ),
      "its source is in sight",
    );
    const free = hushed((d) => {
      conditionOf(d, "slowed").effects = ["speed-zero"];
      d.sheet.live.conditions.push({ id: "free", label: "Free" });
      d.combat.conditions.push({ condition: "free", effects: [], speedKeptFrom: { catalogs: ["spells"] } });
    });
    free.fighter.tracked.push({ condition: "free", rounds: null });
    assert.equal(
      rulesetSpeedZero(free.definition, free.definition.combat!, free.fighter, free.state),
      true,
      "what is left was put on by no spell",
    );
  }
  // Back as the entry of whoever sent them away ends, though somebody else's still holds it.
  {
    let state = facing({
      id: "banish",
      name: "Banish",
      budget: "action",
      applies: [{ condition: "slowed", value: 3, duration: { rounds: 1 } }],
      dismisses: { while: "slowed" },
    });
    state = use(state, "Trip", { by: "friend", at: "hero" }).state;
    // Somebody is left on the hero's side, so the fight goes on.
    who(state, "friend").side = "party";
    state = use(state, "Banish", { by: "fighter", at: "hero" }).state;
    assert.equal(who(state, "hero").away?.by, "fighter");
    for (let turn = 0; turn < 3; turn++) state = endTurn(endTurn(state, "fighter").state, "friend").state;
    assert.deepEqual(
      pile(state, "slowed", "hero").map(([held]) => held),
      [1],
    );
    assert.equal(who(state, "hero").away, undefined);
    assert.equal(who(state, "hero").defeated, false);
  }

  // Moved to somebody else, or let go of, whoever's it was: what another put on takes over.
  {
    const marks = accepted(fightDocument((d) => void (conditionOf(d, "slowed").onePerSource = true)));
    const marked = use(tripped(marks), "Floor", {
      by: "fighter",
      at: "hero",
      definition: marks,
    }).state;
    who(marked, "friend").side = "party";
    const moved = use(marked, "Floor", { by: "fighter", at: "friend", definition: marks });
    assert.deepEqual(pile(moved.state, "slowed", "hero"), [[1, 6]], "moved");
  }
  {
    const drags = accepted(fightDocument((d) => void (conditionOf(d, "slowed").dragged = {})));
    const held = use(tripped(drags), "Floor", {
      by: "fighter",
      at: "hero",
      definition: drags,
    }).state;
    const freed = rulesetLetGoOfHeld(drags, held, () => 10, "fighter", ["hero"]);
    assert.deepEqual(pile(freed.state, "slowed", "hero"), [[1, 6]], "freed");
  }

  // Gone with the other condition it was put on with.
  {
    const both = castOnSelf(tripped(), "ward and slow me 2");
    assert.deepEqual(pile(both, "slowed", "hero"), [
      [2, null],
      [1, 6],
    ]);
    assert.deepEqual(pile(endTurn(both, "hero").state, "slowed", "hero"), [[1, 5]], "linked");
  }

  // Turned into something worse.
  {
    const both = use(cast(open(), "slow 1 for 6"), "slow 2 until it worsens", { faces: [1] }).state;
    const worse = turnWith(both, 1).state;
    assert.deepEqual(pile(worse, "slowed"), [[1, 5]], "worsened");
    assert.ok(entryOf(worse, "off_guard"));
  }

  // Put on both by a contest, for as long as the hold it came from: the tie is read as it goes on.
  {
    const pins = accepted(
      fightDocument((d) => {
        d.combat.contests.push({
          id: "pin",
          label: "Pin",
          budget: "action",
          attacker: { checks: ["might"] },
          defender: { checks: ["might", "agility"] },
          onWin: { both: { applies: ["slowed"], whileTargetHolds: "grappled" } },
        });
      }),
    );
    const start = use(open(pins), "slow 1 for 6", { definition: pins }).state;
    who(start).tracked.push({ condition: "grappled", rounds: null, source: "hero" });
    const pinned = use(start, "Pin", { faces: [20, 1], definition: pins }).state;
    assert.deepEqual(
      pile(pinned, "slowed").map(([, rounds]) => rounds),
      [6, null],
    );
    who(pinned).tracked.find((one) => one.condition === "grappled")!.rounds = 1;
    const parted = endTurn(pinned, "fighter", pins).state;
    assert.deepEqual(pile(parted, "slowed"), [[1, 5]], "contest");
    assert.equal(entryOf(parted, "slowed", "hero"), undefined);
  }

  // Nothing is added to a condition that holds no number, or to what it says: the older `value` is as it was.
  {
    const put = use(open(), "heartened", { at: "hero" });
    const entry = entryOf(put.state, "heartened", "hero")!;
    assert.equal(entry.value, 3);
    assert.equal("points" in entry || "beneath" in entry, false);
    assert.deepEqual(eventsOf(put.events, "heartened"), [{ reason: "applied", active: true }]);
    const started = endTurn(put.state, "friend");
    const gave = started.events.find((one) => one.type === "temporary");
    assert.ok(gave?.type === "temporary" && gave.amount === 3);
    const again = use(put.state, "heartened", { at: "hero" });
    assert.deepEqual(eventsOf(again.events, "heartened"), [{ reason: "applied", active: true }]);
    assert.equal("value" in entryOf(cast(open(), "slow 2"), "slowed")!, false, "the condition's number is stored once");
  }

  // ── Modifiers of one kind.
  // For each number the best bonus and the worst penalty of each kind count, over conditions, levels and
  // items together, and only those that reach that roll. Different kinds add, and so do those with none.
  type Change = Record<string, any>;
  type Holding = {
    /** One list of changes for each condition held, with the number it is held at and who put it on. */
    conditions?: { changes: Change[]; points?: number; source?: string; saves?: string[] }[];
    /** One list for each level of the holder's track, all reached. */
    levels?: Change[][];
    /** One list for each item worn. Only the hero has a sheet to wear one on. */
    items?: Change[][];
  };
  type Side = "hero" | "fighter";
  const sides: Side[] = ["hero", "fighter"];
  const kindRules = accepted(
    fightDocument((d) => {
      // A step of the walk is one unit, so a change to speed is read off it as it is.
      d.combat.distance.perCell = 1;
      for (const side of sides) d.sheet.live.tracks.push({ id: `woe_${side}`, label: `Woe ${side}`, min: 0, max: 6 });
    }),
  );
  const baseDamage = 20;
  /** The two of them, with the same weapons and the same wail, holding what each is given. */
  const stage = (
    held: Partial<Record<Side, Holding>>,
    edit: (combat: Record<string, any>) => void = () => {},
    grid = false,
  ) => {
    const combat: Record<string, any> = {
      ...structuredClone(kindRules.combat!),
      levels: sides.flatMap((side) =>
        (held[side]?.levels ?? []).map((modifiers, index) => ({
          track: `woe_${side}`,
          at: index + 1,
          effects: [],
          modifiers,
        })),
      ),
    };
    for (const side of sides)
      held[side]?.conditions?.forEach(({ changes, points, saves }, index) =>
        combat.conditions.push({
          condition: `${side}_${index}`,
          effects: [],
          ...(points === undefined ? {} : { value: { max: 4 } }),
          ...(saves ? { saves } : {}),
          modifiers: changes,
        }),
      );
    edit(combat);
    const definition = { ...kindRules, combat } as unknown as Rules;
    const state = open(definition, {}, grid);
    const weapon = (id: string, extra: Record<string, unknown>) => ({
      ...structuredClone(who(state).actions.find((one) => one.id === id)!),
      damage: { count: 0, sides: 0, flat: baseDamage, type: "slashing" },
      ...extra,
    });
    const actions = [
      weapon("sword", { ability: "str" }),
      weapon("bow", { ability: "dex" }),
      {
        ...structuredClone(who(state).actions.find((one) => one.id === "trip")!),
        id: "wail",
        label: "Wail",
        save: { save: "dex_save", difficulty: 16, onSuccess: "negates" },
        applies: [{ condition: "fleeing", duration: "instant" }],
      },
    ] as (typeof state.combatants)[number]["actions"];
    for (const side of sides) {
      const holder = who(state, side);
      // Those and the contests, without the hero's spells here and below, so many rolls stay quick.
      holder.actions = [...structuredClone(actions), ...holder.actions.filter((one) => one.contest)];
      held[side]?.conditions?.forEach(({ points, source }, index) =>
        holder.tracked.push({
          condition: `${side}_${index}`,
          rounds: null,
          ...(points === undefined ? {} : { points }),
          ...(source ? { source } : {}),
        }),
      );
      const reached = held[side]?.levels?.length ?? 0;
      if (holder.sheet) {
        holder.sheet.build.lists = {};
        holder.sheet.catalogs = {};
        holder.sheet.live = { ...holder.sheet.live, tracks: { [`woe_${side}`]: reached } } as typeof holder.sheet.live;
        holder.sheet.items = (held[side]?.items ?? []).map((modifiers, index) => ({
          name: `ring ${index}`,
          quantity: 1,
          worn: true,
          item: { category: "gear", worn: { modifiers } },
        })) as unknown as typeof holder.sheet.items;
      } else holder.tracks = { [`woe_${side}`]: reached };
    }
    return { definition, state };
  };
  type Stage = ReturnType<typeof stage>;
  /** One action as it is rolled, `face` on every d20 and `small` on every other die. */
  const roll = ({ definition, state }: Stage, by: Side, label: string, face: number, small = 1) => {
    state.turn = state.order.indexOf(by);
    who(state, by).budgets.action = 3;
    const action = who(state, by).actions.find((one) => one.label === label);
    assert.ok(action, `${by} has ${label}`);
    const step = applyRulesetCombatChoice(
      definition,
      state,
      { actorId: by, optionId: action.id, targetIds: [by === "hero" ? "fighter" : "hero"] },
      (faces) => (faces === 20 ? face : small),
    );
    assert.ok(!step.events.some((one) => one.type === "refused"), JSON.stringify(step.events));
    return step;
  };
  const eventOf = <T extends RulesetCombatEvent["type"]>(events: RulesetCombatEvent[], type: T) =>
    events.find((one): one is Extract<RulesetCombatEvent, { type: T }> => one.type === type)!;
  /** The same rules, or the same fight, with nothing that changes the difficulty of a save. */
  const unshifted = <T>(value: T): T => {
    if (Array.isArray(value)) return value.filter((one) => one?.to !== "save-difficulty").map(unshifted) as T;
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, unshifted(entry)])) as T;
  };
  /** Every difficulty on an action somebody has or keeps put by, and in what waits on a window. Not those a
   *  condition on somebody was put on at, nor what a sheet or a stat block says. */
  const difficultiesIn = (state: RulesetEncounterState) => {
    const found: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (!value || typeof value !== "object") return;
      for (const [key, entry] of Object.entries(value)) {
        if (key === "sheet" || key === "block" || key === "tracked") continue;
        assert.notEqual(key, "savesMoved", `${path} is left marked`);
        if (key === "difficulty" || key === "saveDifficulty") found.push(`${path}.${key} ${entry}`);
        else walk(entry, `${path}.${key}`);
      }
    };
    for (const one of state.combatants) walk(one, one.id);
    walk(state.window, "window");
    return found;
  };
  /** Takes a step, and checks that what it stores is what the same step stores without the change. */
  const stepped = <Step extends { state: RulesetEncounterState }>(
    { definition, state }: Stage,
    take: (definition: Rules, state: RulesetEncounterState) => Step,
  ): Step => {
    const step = take(definition, state);
    const without = take({ ...definition, combat: unshifted(definition.combat) }, unshifted(state));
    assert.deepEqual(difficultiesIn(step.state), difficultiesIn(without.state), "stored as written");
    return step;
  };
  const harmOf = (events: RulesetCombatEvent[], at: Side) =>
    events.reduce((sum, one) => sum + (one.type === "damage" && one.targetId === at ? one.dealt : 0), 0);
  const bonusOf = (step: { events: RulesetCombatEvent[] }) =>
    (eventOf(step.events, "attack").bonuses ?? []).map((one) => [one.condition, one.value]);
  const speedOf = ({ definition, state }: Stage, side: Side) =>
    rulesetMovementAllowance(definition, definition.combat!, who(state, side), state);

  {
    assert.deepEqual(
      rulesetKindsCounted<{ id: number; kind?: string; flat?: number }>(
        [
          { id: 1, kind: "status", flat: -1 },
          { id: 2, flat: -4 },
          { id: 3, kind: "status", flat: -2 },
          { id: 4, kind: "status", flat: 1 },
          { id: 5, kind: "item", flat: 1 },
          { id: 6, kind: "status", flat: -2 },
          { id: 7, flat: -4 },
        ],
        (one) => one,
      ).map((one) => one.id),
      [2, 3, 4, 5, 7],
      "the first of equal ones, in the order given",
    );
    // Frightened 2 and clumsy 1: -2 on every one of them, where they used to add.
    const both = cast(open(), "fright 2", "clumsy");
    assert.deepEqual(numbers(both), [7, 16, 5]);
    assert.deepEqual(numbers(both, "Bow"), [7, 16, 5]);
    const shot = use(structuredClone(both), "Bow", { by: "fighter", at: "hero", faces: [10] });
    assert.deepEqual(eventOf(shot.events, "attack").bonuses, [{ condition: "frightened", points: 2, value: -2 }]);
    assert.deepEqual(
      rulesetDefenseAgainst(rules, rules.combat!, both, who(both), who(both, "hero")).guards.map((one) => one.value),
      [-2],
    );
    // Frightened runs down to 1 and both are the same: one of them counts.
    assert.deepEqual(numbers(endTurn(both).state, "Bow"), [8, 17, 6]);
  }

  // What never reaches a roll hides nothing on it: -3 at range only, and -1 on every attack.
  {
    const attack = (changes: Change[][], label = "Sword") =>
      bonusOf(
        roll(stage({ fighter: { conditions: changes.map((list) => ({ changes: list })) } }), "fighter", label, 10),
      );
    const far = [{ to: "attacks", flat: -3, kind: "status", blow: "ranged" }];
    const all = [{ to: "attacks", flat: -1, kind: "status" }];
    assert.deepEqual(attack([far, all]), [["fighter_1", -1]]);
    assert.deepEqual(attack([far, all], "Bow"), [["fighter_0", -3]]);
    // A bonus and a penalty of one kind both count.
    assert.deepEqual(
      attack([[{ to: "attacks", flat: 1, kind: "status" }], [{ to: "attacks", flat: -2, kind: "status" }]]),
      [
        ["fighter_0", 1],
        ["fighter_1", -2],
      ],
    );
    // Two kinds add, and so do two with none.
    assert.equal(attack([all, [{ to: "attacks", flat: -2, kind: "circumstance" }]]).length, 2);
    assert.equal(attack([[{ to: "attacks", flat: -1 }], [{ to: "attacks", flat: -1 }], all]).length, 3);
    // Dice have no kind, so they add to whatever counts.
    assert.deepEqual(attack([all, [{ to: "attacks", dice: "1d4" }], [{ to: "attacks", flat: -4, kind: "status" }]]), [
      ["fighter_1", 1],
      ["fighter_2", -4],
    ]);
    // An item's against a condition's and a level's.
    const worn = stage({
      hero: {
        conditions: [{ changes: [{ to: "attacks", flat: 1, kind: "item" }] }],
        levels: [[{ to: "attacks", flat: 2, kind: "item" }]],
        items: [[{ to: "attacks", flat: 3, kind: "item" }]],
      },
    });
    assert.deepEqual(bonusOf(roll(worn, "hero", "Sword", 10)), [["ring 0", 3]]);
    // A later attack of the turn gives up its step beside them.
    const later = stage({ fighter: { conditions: [{ changes: all }, { changes: all }] } }, (combat) => {
      combat.attackRoll.multipleAttack = { steps: [-5, -10] };
    });
    who(later.state).flags.attacks = 1;
    later.state.turn = later.state.order.indexOf("fighter");
    const second = eventOf(roll(later, "fighter", "Sword", 10).events, "attack");
    assert.deepEqual(
      second.bonuses?.map((one) => one.value),
      [-1, -5],
    );
    // 9 - 1 - 5 against 18: a 15 or better.
    assert.equal(rulesetHitChances(later.definition, later.state, "fighter", "sword", ["hero"]).hero, 0.3);
  }

  // Speed, the difficulty of the saves they call for, and a death save that counts as a save.
  {
    const slow = (flat: number, extra: Change = { kind: "status" }) => ({
      changes: [
        { to: "speed", flat, ...extra },
        { to: "save-difficulty", flat, ...extra },
      ],
    });
    const two = stage({ fighter: { conditions: [slow(-5), slow(-10), slow(-1, {}), slow(5)] } });
    assert.equal(speedOf(two, "fighter"), 30 - 10 - 1 + 5);
    assert.equal(rulesetSaveDifficultyShift(two.definition, who(two.state), two.state), -6);
    assert.equal(eventOf(roll(two, "fighter", "Wail", 10).events, "save").difficulty, 10);
    // What is kept off their walk hides none of the others.
    const freed = stage({ fighter: { conditions: [slow(-5), slow(-10)] } }, (combat) => {
      combat.conditions.find((one: { condition: string }) => one.condition === "warded").speedKeptFrom = {
        catalogs: ["spells"],
      };
    });
    who(freed.state).tracked.push({ condition: "warded", rounds: null });
    who(freed.state).tracked.find((one) => one.condition === "fighter_1")!.catalog = "spells";
    assert.equal(speedOf(freed, "fighter"), 25);
    // What adds to every save adds to this one.
    const dying = stage(
      { hero: { conditions: [-1, -2].map((flat) => ({ changes: [{ to: "saves", flat, kind: "status" }] })) } },
      (combat) => void (combat.dying.asSave = true),
    );
    const hero = who(dying.state, "hero");
    Object.assign(hero, { down: true, dying: true });
    hero.sheet!.live = { ...hero.sheet!.live, pools: { hp: { value: 0 } } } as unknown as typeof hero.sheet.live;
    dying.state.turn = (dying.state.order.indexOf("hero") + dying.state.order.length - 1) % dying.state.order.length;
    const death = eventOf(advanceRulesetTurn(dying.definition, dying.state, () => 11).events, "dying");
    assert.ok(death, "a death save was rolled");
    assert.deepEqual(
      death.bonuses?.map((one) => one.value),
      [-2],
    );
  }

  // Damage: each side on its own, each type on its own, and only what counted is spent.
  {
    const strike = (held: Partial<Record<Side, Holding>>) => {
      const set = stage(held);
      set.state.turn = set.state.order.indexOf("fighter");
      const step = roll(set, "fighter", "Sword", 10);
      return {
        dealt: harmOf(step.events, "hero"),
        forecast: rulesetForecastsByTarget(set.definition, set.state, "fighter", "sword", ["hero"]).hero?.averageDamage,
        left: [...who(step.state).tracked, ...who(step.state, "hero").tracked].map((one) => one.condition),
        step,
        set,
      };
    };
    const harm = (flat: number, extra: Change = {}) => ({
      changes: [{ to: "damage", flat, kind: "status", ...extra }],
    });
    const hurt = (flat: number, extra: Change = {}) => ({
      changes: [{ to: "damage-taken", flat, kind: "status", ...extra }],
    });
    const worse = strike({ fighter: { conditions: [harm(-2), harm(-5)] } });
    assert.deepEqual([worse.dealt, worse.forecast], [15, 15]);
    // What the maker deals and what the target takes are two numbers.
    assert.equal(strike({ fighter: { conditions: [harm(3)] }, hero: { conditions: [hurt(2), hurt(1)] } }).dealt, 25);
    // One that names no type is of the blow's type, slashing here: the slashing -4 hides the -2 that names none,
    // and the +1 adds beside the +6 of another type. 20 - 4 + 1 + 6.
    const typed = strike({
      fighter: {
        conditions: [harm(-4, { damageType: "slashing" }), harm(-2), harm(6, { damageType: "fire" }), harm(1)],
      },
    });
    assert.deepEqual([typed.dealt, typed.forecast], [23, 23]);
    assert.equal(
      strike({ fighter: { conditions: [harm(2, { damageType: "fire" }), harm(3, { damageType: "Fire" })] } }).dealt,
      23,
    );
    // One only for a blow that carries fire hides nothing on one that does not.
    const oil = strike({ fighter: { conditions: [harm(5, { onTypes: ["fire"] }), harm(2)] } });
    assert.deepEqual([oil.dealt, oil.forecast], [22, 22]);
    // Spent on use: the one that counted is spent, the other is kept for a blow it counts on.
    const spent = strike({
      fighter: { conditions: [harm(2, { spentOnUse: true }), harm(3, { spentOnUse: true })] },
      hero: { conditions: [hurt(2, { spentOnUse: true }), hurt(1, { spentOnUse: true })] },
    });
    assert.equal(spent.dealt, 25);
    assert.deepEqual(spent.left, ["fighter_0", "hero_1"]);
    // Once a turn: had already, it hides no other of its kind, in the blow or on the menu.
    const once = strike({ fighter: { conditions: [harm(6, { oncePer: "own-turn" }), harm(2)] } });
    assert.equal(once.dealt, 26);
    const after = { definition: once.set.definition, state: once.step.state };
    assert.equal(harmOf(roll(after, "fighter", "Sword", 10).events, "hero"), 22);
    assert.equal(
      rulesetForecastsByTarget(after.definition, after.state, "fighter", "sword", ["hero"]).hero?.averageDamage,
      22,
    );
    // And one that did not count has not been had.
    const unused = strike({ fighter: { conditions: [harm(2, { oncePer: "own-turn" }), harm(6)] } });
    assert.equal(unused.dealt, 26);
    assert.equal(who(unused.step.state).oncePerTurn, undefined);
  }

  // A fall's own harm: the one that counted is spent by it.
  {
    const ledge = stage(
      {
        hero: {
          conditions: [-2, -5].map((flat) => ({
            changes: [{ to: "damage-taken", falls: true, flat, kind: "status" }],
          })),
        },
      },
      (combat) => {
        combat.distance.perCell = 5;
        combat.elevation = {
          levelHeight: 5,
          falling: { per: 10, dice: { count: 2, sides: 6 }, max: 20, type: "bludgeoning" },
        };
      },
    );
    const { state } = ledge;
    state.board = {
      grid: { width: 12, height: 1, tiles: [Array(12).fill("plains")], elevation: [[4, 4, ...Array(10).fill(0)]] },
    } as unknown as typeof state.board;
    for (const [id, x] of [
      ["fighter", 0],
      ["hero", 1],
      ["friend", 11],
    ] as const)
      Object.assign(who(state, id), { x, y: 0 });
    state.turn = state.order.indexOf("fighter");
    who(state).budgets.action = 3;
    const shove = rulesetCombatOptions(ledge.definition, state, "fighter").find((one) => one.label === "Shove away")!;
    const faces = [20, 1];
    const fallen = applyRulesetCombatChoice(
      ledge.definition,
      state,
      { actorId: "fighter", optionId: shove.id, targetIds: ["hero"] },
      () => faces.shift() ?? 4,
    );
    assert.equal(harmOf(fallen.events, "hero"), 16 - 5, JSON.stringify(fallen.events));
    assert.deepEqual(
      who(fallen.state, "hero").tracked.map((one) => one.condition),
      ["hero_0"],
    );
  }

  // A guard no better than one of its kind already on them turns nothing aside, and is not worth taking.
  {
    const guard = (own: Change | null, given: Change | Change[]) => {
      const set = stage({ hero: { conditions: own ? [{ changes: [own] }] : [] } }, (combat) => {
        combat.conditions.find((one: { condition: string }) => one.condition === "parrying").modifiers = [given].flat();
      });
      who(set.state, "hero").actions.push({
        ...structuredClone(who(set.state).actions.find((one) => one.id === "trip")!),
        id: "parry",
        label: "Parry",
        budget: "reaction",
        reaction: { on: "hit" },
        targets: { side: "self", count: 1 },
        applies: [{ condition: "parrying", duration: { rounds: 1 }, endsAfter: "attacked" }],
      } as any);
      const { defense } = rulesetDefenseAgainst(
        set.definition,
        set.definition.combat!,
        set.state,
        who(set.state, "hero"),
        who(set.state),
        who(set.state).actions.find((one) => one.id === "sword"),
      );
      // A hit by one, so a defense two higher turns it aside.
      const held = roll(set, "fighter", "Sword", defense + 1 - 9);
      assert.ok(held.state.window, "the hit is held for an answer");
      return rulesetAnswerDeflects(set.definition, held.state, who(held.state, "hero"), "parry");
    };
    const two = { to: "defense", flat: 2, kind: "circumstance" };
    assert.equal(guard(null, two), true);
    assert.equal(guard(two, two), false);
    assert.equal(guard({ ...two, flat: 1 }, two), false, "one better is not enough against a hit by one");
    assert.equal(guard({ ...two, kind: "status" }, two), true);
    assert.equal(guard({ to: "defense", flat: 2 }, { to: "defense", flat: 2 }), true);
    assert.equal(guard({ ...two, blow: "ranged" }, two), true, "what they hold never reaches a swing");
    assert.equal(guard(null, { ...two, blow: "ranged" }), false, "nor does what is given");
    // Two penalties of one kind that cancel its bonus on paper: only the worse counts, so it still adds 2.
    const status = (flat: number) => ({ to: "defense", flat, kind: "status" });
    assert.equal(guard(null, [{ to: "defense", flat: 5 }, status(-3), status(-2)]), true);
    // Its penalty no worse than one they hold already adds nothing, so its bonus is all it gives.
    assert.equal(guard(status(-5), [{ to: "defense", flat: 5 }, status(-5)]), true);
  }

  // A check outside a fight counts them over conditions, levels and items at once, after its own narrowing.
  {
    const outside = accepted(
      fightDocument((d) => {
        conditionOf(d, "off_guard").modifiers = [
          { to: "checks", flat: -2, kind: "status" },
          { to: "checks", flat: -4, kind: "status", skills: ["stealth"] },
          { to: "saves", flat: -1, kind: "status" },
          { to: "saves", flat: -3, kind: "status", saves: ["con_save"] },
        ];
        d.combat.levels[0].modifiers = [{ to: "checks", flat: -1, kind: "status" }];
      }),
    );
    const ring = {
      name: "Cursed ring",
      quantity: 1,
      worn: true,
      item: {
        category: "gear",
        worn: {
          modifiers: [
            { to: "checks", flat: -3, kind: "status", skills: ["athletics"] },
            { to: "checks", flat: 1, kind: "item" },
          ],
        },
      },
    };
    const sources = rulesetCheckSources(
      outside,
      rulesetSheetBuildSchema.parse({ abilities: {}, fields: {} }),
      { conditions: ["off_guard"], tracks: { exhaustion: 1 } },
      [ring] as any,
    );
    const changed = (target: Parameters<typeof rulesetCheckEffects>[1]) =>
      rulesetCheckEffects(sources, target).modifiers.map((one) => one.modifier.flat);
    assert.deepEqual(changed({ type: "skill", id: "athletics", label: "Athletics" }), [-3, 1]);
    assert.deepEqual(changed({ type: "skill", id: "stealth", label: "Stealth" }), [-4, 1]);
    assert.deepEqual(changed({ type: "skill", id: "arcana", label: "Arcana" }), [-2, 1]);
    assert.deepEqual(changed({ type: "save", id: "dex_save", label: "Dexterity save" }), [-1]);
    assert.deepEqual(changed({ type: "save", id: "con_save", label: "Constitution save" }), [-3]);
  }

  // The odds of a save are read against the difficulty it is rolled against: at frightened 2, 2 lower.
  {
    const { rulesetEffectWorth } =
      await import("../../../../packages/server/src/services/game/ruleset-combat-director.service.js");
    const calm = stage({});
    const scared = stage({});
    who(scared.state).tracked.push({ condition: "frightened", rounds: null, points: 2 });
    for (const [set, difficulty] of [
      [calm, 16],
      [scared, 14],
    ] as const) {
      const { definition, state } = set;
      state.turn = state.order.indexOf("fighter");
      let failed = 0;
      for (let face = 1; face <= 20; face++) {
        const save = eventOf(roll(set, "fighter", "Wail", face).events, "save");
        assert.equal(save.difficulty, difficulty);
        assert.equal(save.success, save.total >= difficulty, `the band of a ${face}`);
        if (!save.success) failed++;
      }
      assert.equal(
        rulesetSaveFailChances(definition, state, "fighter", "wail", ["hero"]).hero,
        failed / 20,
        "the odds are the faces that fail",
      );
      // The number the menu prints is the one rolled against, and reading it moves nothing.
      const printed = () =>
        rulesetCombatOptions(definition, state, "fighter").find((one) => one.id === "wail")?.saveAgainst?.dc;
      assert.deepEqual([printed(), printed()], [difficulty, difficulty]);
      assert.equal(who(state).actions.find((one) => one.id === "wail")?.save?.difficulty, 16);
    }
    // An opponent weighs what it puts on somebody by the same difficulty.
    const worth = ({ definition, state }: Stage, difficulty: number) => {
      const wail = structuredClone(who(state).actions.find((one) => one.id === "wail")!);
      wail.save!.difficulty = difficulty;
      wail.applies = [{ condition: "paralyzed", duration: { rounds: 2 } }];
      return rulesetEffectWorth(definition, definition.combat!, state, who(state), wail, who(state, "hero"));
    };
    assert.ok(worth(calm, 14)! > 0 && worth(calm, 14)! < worth(calm, 16)!);
    assert.equal(worth(scared, 16), worth(calm, 14));
  }

  // Moved by an item alone, in a ruleset where no condition or level moves it.
  {
    const set = stage({ hero: { items: [[{ to: "save-difficulty", flat: -2 }]] } }, (combat) => {
      const scared = conditionOf({ combat }, "frightened");
      scared.modifiers = scared.modifiers.filter((one: { to: string }) => one.to !== "save-difficulty");
    });
    assert.equal(rulesetSaveDifficultyShift(set.definition, who(set.state, "hero"), set.state), -2);
    assert.equal(rulesetSaveDifficultyShift(set.definition, who(set.state, "fighter"), set.state), 0);
  }

  // A save is rolled against its own caster's difficulty, moved once by what they hold as the step begins,
  // whoever's choice or turn the step is, and every action is as it was written between steps.
  {
    const scare = (state: RulesetEncounterState, id: string, points: number) => {
      const held = entryOf(state, "frightened", id);
      if (held) held.points = points;
      else who(state, id).tracked.push({ condition: "frightened", rounds: null, points });
    };
    /** Who forced each save, and the difficulty it was rolled against. */
    const savesOf = (events: RulesetCombatEvent[]) =>
      events.flatMap((one) => (one.type === "save" ? [[one.sourceId, one.difficulty]] : []));
    /** Every action anybody has or keeps put by is as it was written: no number moved, and no mark left. */
    const asWritten = (state: RulesetEncounterState, before: RulesetEncounterState) => {
      for (const one of before.combatants) assert.deepEqual(who(state, one.id).actions, one.actions, one.id);
      assert.equal(JSON.stringify(state).includes("savesMoved"), false);
    };
    const choose = (
      { definition }: Stage,
      state: RulesetEncounterState,
      actorId: string,
      optionId: string,
      targetIds: string[] = [],
      more: Record<string, unknown> = {},
    ) => {
      const window = state.window?.id;
      const choice = { actorId, optionId, targetIds, ...(window === undefined ? {} : { window }), ...more };
      const step = stepped({ definition, state }, (rules, now) =>
        applyRulesetCombatChoice(rules, now, choice, () => 10),
      );
      assert.ok(!step.events.some((one) => one.type === "refused"), JSON.stringify(step.events));
      return step;
    };
    const wailOf = (state: RulesetEncounterState, id = "fighter") =>
      who(state, id).actions.find((one) => one.id === "wail")!;
    /** Something to do about being aimed at: nothing that stops it, or a wail back. */
    const answers = (state: RulesetEncounterState, id: string, back = false) =>
      who(state, id).actions.push({
        ...structuredClone(wailOf(state)),
        id: "answer",
        label: "Answer",
        budget: "reaction",
        reaction: { on: "aimed" },
        ...(back
          ? {}
          : {
              save: undefined,
              targets: { side: "self", count: 1 },
              applies: [{ condition: "warded", duration: "instant" }],
            }),
      } as never);
    const wailing2 = (points: number | undefined, edit: (state: RulesetEncounterState) => void = () => {}) => {
      const set = stage({});
      if (points !== undefined) scare(set.state, "fighter", points);
      set.state.turn = set.state.order.indexOf("fighter");
      who(set.state).budgets.action = 3;
      answers(set.state, "hero");
      edit(set.state);
      return set;
    };

    // Held while its target is asked: let by, or answered.
    for (const [points, difficulty] of [
      [undefined, 16],
      [2, 14],
    ] as const) {
      for (const answer of ["pass", "answer"]) {
        const set = wailing2(points);
        const held = choose(set, set.state, "fighter", "wail", ["hero"]);
        assert.ok(held.state.window);
        asWritten(held.state, set.state);
        const done = choose(set, held.state, "hero", answer, answer === "pass" ? [] : ["hero"]);
        assert.deepEqual(savesOf(done.events), [["fighter", difficulty]], `${points} ${answer}`);
        asWritten(done.state, set.state);
      }
    }
    // Both with something they hold: the answer by its maker's change, and what it answered by its own.
    {
      const set = wailing2(2, (state) => {
        who(state, "hero").actions = who(state, "hero").actions.filter((one) => one.id !== "answer");
        answers(state, "hero", true);
        scare(state, "hero", 1);
      });
      const held = choose(set, set.state, "fighter", "wail", ["hero"]);
      const done = choose(set, held.state, "hero", "answer", ["fighter"]);
      assert.deepEqual(savesOf(done.events), [
        ["hero", 15],
        ["fighter", 14],
      ]);
      asWritten(done.state, set.state);
    }

    // One use at two who are each asked in turn: both saves moved, however many answers held it, and by what
    // its caster holds as the step that rolls them begins.
    for (const [first, later, difficulty] of [
      [2, 2, 14],
      [2, 1, 15],
      [undefined, 2, 14],
    ] as const) {
      const set = wailing2(first, (state) => {
        who(state, "friend").side = "party";
        answers(state, "friend");
        Object.assign(wailOf(state), { area: { shape: "burst", size: 5 }, targets: { side: "enemy", count: 2 } });
      });
      let step = choose(set, set.state, "fighter", "wail", ["hero", "friend"]);
      const saves = savesOf(step.events);
      const asked: string[] = [];
      while (step.state.window) {
        asWritten(step.state, set.state);
        const next = step.state.window.waiting[0]!;
        asked.push(next);
        scare(step.state, "fighter", later);
        step = choose(set, step.state, next, next === "hero" ? "answer" : "pass", next === "hero" ? ["hero"] : []);
        saves.push(...savesOf(step.events));
      }
      assert.deepEqual([...asked].sort(), ["friend", "hero"]);
      assert.deepEqual(saves, [
        ["fighter", difficulty],
        ["fighter", difficulty],
      ]);
      asWritten(step.state, set.state);
    }

    // Readied, and done on somebody else's turn: its user both answers and casts, and it counts once.
    {
      const set = stage({}, (combat) => (combat.readying = { budget: "reaction" }));
      scare(set.state, "fighter", 2);
      set.state.turn = set.state.order.indexOf("hero");
      who(set.state, "hero").budgets.action = 3;
      who(set.state).readied = { optionId: "wail", label: "Wail", on: "acts" } as never;
      who(set.state).flags.ready = true;
      const struck = choose(set, set.state, "hero", "sword", ["fighter"]);
      const saves = savesOf(struck.events);
      let step = struck;
      for (let turn = 0; step.state.window && turn < 4; turn++) {
        const option = rulesetWindowOptions(set.definition, step.state, "fighter").find((one) => one.readied);
        step = choose(set, step.state, "fighter", option!.id, ["hero"]);
        saves.push(...savesOf(step.events));
      }
      assert.deepEqual(saves, [["fighter", 14]], "readied");
    }

    // A zone of theirs as somebody else's turn starts: that one ending their turn, and the turn moved on.
    for (const by of ["choice", "turn"]) {
      const set = stage({}, undefined, true);
      scare(set.state, "fighter", 2);
      const zone = { rounds: 100, anchor: "caster", triggers: ["turn-start"], atCast: false };
      Object.assign(wailOf(set.state), { zone, area: { shape: "burst", size: 5 } });
      who(set.state).zones = [{ actionId: "wail", label: "Wail", ...zone, inside: ["hero"] } as never];
      set.state.turn = (set.state.order.indexOf("hero") + set.state.order.length - 1) % set.state.order.length;
      const ending = currentRulesetActor(set.state)!.id;
      const next =
        by === "turn"
          ? stepped(set, (rules, now) => advanceRulesetTurn(rules, now, () => 10))
          : choose(set, set.state, ending, "end-turn");
      assert.deepEqual(savesOf(next.events), [["fighter", 14]], `zone, ${by}`);
      asWritten(next.state, set.state);
    }

    // Their own turn ending and the next one's starting are one step, and what they hold falls between the two:
    // a save their turn's end asks for is against the number held then, and the next turn's against what is left.
    for (const [points, ending, starting] of [
      [2, 14, 15],
      [1, 15, 16],
    ] as const) {
      for (const bought of [false, true]) {
        const set = stage({}, undefined, true);
        const { state } = set;
        scare(state, "fighter", points);
        const zone = { rounds: 100, anchor: "point", triggers: ["turn-start", "turn-end"], atCast: false };
        Object.assign(wailOf(state), {
          zone,
          area: { shape: "burst", size: 5 },
        });
        who(state).zones = [
          { actionId: "wail", label: "Wail", ...zone, cells: [0, 4].map((x) => ({ x, y: 0 })) } as never,
        ];
        state.order = ["fighter", "hero", "friend"];
        state.turn = 0;
        // A window between the two turns, where somebody may buy an action of their own.
        if (bought) {
          const friend = who(state, "friend");
          friend.signature = { points: 1, max: 1 } as never;
          friend.actions.push({
            ...structuredClone(friend.actions[0]!),
            id: "quick",
            label: "Quick",
            signature: { cost: 1 },
          });
        }
        let step = choose(set, state, "fighter", "end-turn");
        const saves = savesOf(step.events);
        assert.equal(!!step.state.window, bought);
        asWritten(step.state, state);
        if (bought) {
          step = choose(set, step.state, "friend", "pass");
          saves.push(...savesOf(step.events));
          asWritten(step.state, state);
        }
        assert.equal(currentRulesetActor(step.state)!.id, "hero");
        assert.deepEqual(
          saves,
          [
            ["fighter", ending],
            ["fighter", starting],
          ],
          `falling from ${points}${bought ? ", with a window between" : ""}`,
        );
      }
    }

    // A long cast landing as their own turn starts, after what they hold has fallen with that turn.
    for (const [points, difficulty] of [
      [2, 15],
      [1, 16],
    ] as const) {
      const set = stage({}, (combat) => {
        conditionOf({ combat }, "frightened").value.decreases.at = "turn-start";
      });
      scare(set.state, "fighter", points);
      const resume = { kind: "action", actorId: "fighter", optionId: "wail", targetIds: ["hero"], roll: {} };
      who(set.state).casting = { ...resume, label: "Wail", left: 1, paid: [] } as never;
      set.state.turn = (set.state.order.indexOf("fighter") + set.state.order.length - 1) % set.state.order.length;
      const landed = stepped(set, (rules, now) => advanceRulesetTurn(rules, now, () => 10));
      assert.deepEqual(savesOf(landed.events), [["fighter", difficulty]], "casting, after it fell");
      asWritten(landed.state, set.state);
    }

    // A long cast landing as their own turn starts, which nobody chose.
    {
      const set = stage({});
      scare(set.state, "fighter", 2);
      const resume = { kind: "action", actorId: "fighter", optionId: "wail", targetIds: ["hero"], roll: {} };
      who(set.state).casting = { ...resume, label: "Wail", left: 1, paid: [] } as never;
      set.state.turn = (set.state.order.indexOf("fighter") + set.state.order.length - 1) % set.state.order.length;
      const landed = stepped(set, (rules, now) => advanceRulesetTurn(rules, now, () => 10));
      assert.deepEqual(savesOf(landed.events), [["fighter", 14]], "casting");
      asWritten(landed.state, set.state);
    }

    // A condition that answers a blow by itself reads the difficulty of what put it on.
    {
      const set = stage({ fighter: { conditions: [{ changes: [] }] } }, (combat) => {
        const bites = combat.conditions.find((one: { condition: string }) => one.condition === "fighter_0");
        bites.whenHit = { save: { save: "dex_save" }, applies: [{ condition: "fleeing", duration: "instant" }] };
      });
      scare(set.state, "fighter", 2);
      Object.assign(entryOf(set.state, "fighter_0")!, { source: "fighter", action: ["wail"] });
      assert.deepEqual(savesOf(roll(set, "hero", "Sword", 19).events), [["fighter", 14]], "whenHit");
    }

    // Done as the fight starts, before anybody chooses anything.
    {
      const set = stage({});
      scare(set.state, "fighter", 2);
      const begun = stepped(set, (rules, now) =>
        rulesetStandingAtStart(rules, now, [{ casterId: "fighter", entry: "Wail", on: ["hero"] }]),
      );
      assert.deepEqual(begun.skipped, []);
      const put = entryOf(begun.state, "fleeing", "hero");
      assert.equal(put?.difficulty, 14, "at the start");
      asWritten(begun.state, set.state);
    }

    // A copy made during the step, and an action put by during it, come back as written too.
    {
      const set = stage({ fighter: { conditions: [{ changes: [] }] } }, (combat) => {
        combat.conditions.find((one: { condition: string }) => one.condition === "fighter_0").strikesAgain = {
          within: 100,
        };
      });
      scare(set.state, "fighter", 2);
      const sword = who(set.state).actions.find((one) => one.id === "sword")!;
      sword.save = structuredClone(wailOf(set.state).save!);
      const struck = roll(set, "fighter", "Sword", 19);
      assert.deepEqual(savesOf(struck.events), [["fighter", 14]]);
      const again = who(struck.state).actions.find((one) => one.strikeAgain)!;
      assert.equal(again.save?.difficulty, 16, "a copy");
      assert.equal(JSON.stringify(struck.state).includes("savesMoved"), false);
    }
    {
      const set = stage({});
      scare(set.state, "hero", 2);
      const hero = who(set.state, "hero");
      const blade = { ...structuredClone(wailOf(set.state, "hero")), id: "item:0", label: "Blade", itemIndex: 0 };
      hero.actions.push(
        blade as never,
        {
          id: "bind",
          kind: "utility",
          label: "Bind",
          budget: "action",
          targets: { side: "self", count: 0 },
          conjures: true,
          modes: [{ id: "keen", label: "Keen" }],
        } as never,
      );
      hero.conjurable = {
        "bind|keen": { item: "Blade", bound: 0, actions: [{ ...structuredClone(blade), label: "Keen Blade" }] },
      } as never;
      set.state.turn = set.state.order.indexOf("hero");
      hero.budgets.action = 3;
      const bound = choose(set, set.state, "hero", "bind", [], { mode: "keen" });
      assert.equal(who(bound.state, "hero").conjured?.bind?.was?.[0]?.save?.difficulty, 16, "put by");
      assert.equal(JSON.stringify(bound.state).includes("savesMoved"), false);
    }

    // An item's numbers read off the sheet again in the middle of it, as what changes an ability begins and
    // ends: on its user's own turn, and on somebody else's.
    for (const turn of ["hero", "fighter"]) {
      const set = stage({}, (combat) =>
        combat.conditions.push({ condition: "mighty", effects: [], abilities: { str: { set: 21 } } }),
      );
      const { definition, state } = set;
      const hero = who(state, "hero");
      const save = { save: "dex_save", onSuccess: "negates" };
      hero.sheet!.items = [
        {
          name: "Wand",
          quantity: 9,
          worn: true,
          item: {
            category: "gear",
            use: {
              kind: "attack",
              budget: "action",
              range: 60,
              saveDifficulty: 17,
              save,
              amount: { flat: 1 },
              plus: [{ flat: 1, save: { save: "dex_save", onSuccess: "none" } }],
            },
          },
        },
      ] as never;
      hero.actions.push({ ...structuredClone(wailOf(state)), id: "use:0", label: "Wand" } as never);
      scare(state, "hero", 2);
      const wand = (now: RulesetEncounterState) =>
        difficultiesIn({ ...now, combatants: [who(now, "hero")] }).flatMap((one) =>
          one.startsWith("hero.actions.7.") ? [one.slice("hero.actions.7.".length)] : [],
        );
      const at = (difficulty: number) => [
        `save.difficulty ${difficulty}`,
        `damage.plus.0.save.difficulty ${difficulty}`,
      ];
      let now = state;
      for (const mighty of [true, false, true, false]) {
        now = structuredClone(now);
        const { tracked } = who(now, "hero");
        if (mighty) tracked.push({ condition: "mighty", rounds: null });
        else who(now, "hero").tracked = tracked.filter((one) => one.condition !== "mighty");
        now.turn = now.order.indexOf(turn);
        who(now, turn).budgets.action = 3;
        now = choose(set, now, turn, "wail", [turn === "hero" ? "fighter" : "hero"]).state;
        assert.deepEqual(wand(now).sort(), at(17).sort(), `read again on the turn of ${turn}`);
      }
      who(now, "hero").budgets.action = 3;
      now.turn = now.order.indexOf("hero");
      assert.deepEqual(savesOf(choose(set, now, "hero", "use:0", ["fighter"]).events), [["hero", 15]]);

      // What is left of the step in which they are read reads them moved, as everything else is.
      const during = structuredClone(now);
      who(during, "hero").tracked.push({ condition: "mighty", rounds: null });
      const marked = who(during, "hero").actions.find((one) => one.id === "use:0")!;
      marked.savesMoved = -2;
      assert.deepEqual(rulesetSyncAbilities(definition, during), ["hero"]);
      delete marked.savesMoved;
      assert.deepEqual(wand(during).sort(), at(15).sort());
    }

    // Added to a blow that waits while its maker is asked for more: moved as the blow lands.
    {
      const set = stage({});
      const { state } = set;
      const reaction = { on: "hit", by: "self", at: "target" };
      const save = { save: "dex_save", difficulty: 16 };
      for (const id of ["smite", "more"])
        who(state).actions.push({
          ...structuredClone(wailOf(state)),
          id,
          label: id,
          save: undefined,
          applies: undefined,
          budget: "reaction",
          free: true,
          reaction,
          addsToBlow: true,
          addsWith: { save },
          damage: {
            count: 0,
            sides: 0,
            flat: 3,
            plus: [{ count: 0, sides: 0, flat: 1, save: { ...save, onSuccess: "none" } }],
          },
          onHit: [{ atLeast: 0, condition: "fleeing", duration: "instant", save }],
        } as never);
      scare(state, "fighter", 2);
      state.turn = state.order.indexOf("fighter");
      who(state).budgets.action = 3;
      let step = stepped(set, (rules, now) =>
        applyRulesetCombatChoice(rules, now, { actorId: "fighter", optionId: "sword", targetIds: ["hero"] }, (faces) =>
          faces === 20 ? 19 : 1,
        ),
      );
      assert.deepEqual(step.state.window?.waiting, ["fighter"]);
      step = choose(set, step.state, "fighter", "smite", ["hero"]);
      assert.ok(step.state.window, "asked for more");
      assert.ok(difficultiesIn(step.state).some((one) => one.startsWith("window.") && one.endsWith(" 16")));
      scare(step.state, "fighter", 1);
      step = stepped({ ...set, state: step.state }, (rules, now) =>
        applyRulesetCombatChoice(
          rules,
          now,
          { actorId: "fighter", optionId: "pass", targetIds: [], window: now.window!.id },
          () => 1,
        ),
      );
      assert.deepEqual(savesOf(step.events), [
        ["fighter", 15],
        ["fighter", 15],
      ]);
    }

    // Called to strike as one of its caller's own attacks does: at the number written on it, which what its
    // caller holds does not move, then or later.
    {
      const set = stage({});
      const { state } = set;
      const sword = who(state).actions.find((one) => one.id === "sword")!;
      const save = { save: "dex_save", difficulty: 16, onSuccess: "none" };
      Object.assign(sword.damage!, { plus: [{ count: 0, sides: 0, flat: 1, save }] });
      who(state).actions.push({
        id: "call",
        kind: "utility",
        label: "Call",
        budget: "action",
        targets: { side: "self", count: 0 },
        calls: {
          block: block({ actions: [block().actions[0]] }),
          name: "Blade",
          creature: { catalogId: "creatures", entryId: "blade" },
          count: { count: 0, sides: 0, flat: 1 },
          fromCaller: { action: "sword" },
        },
      } as never);
      scare(state, "fighter", 2);
      state.turn = state.order.indexOf("fighter");
      who(state).budgets.action = 3;
      const called = choose(set, state, "fighter", "call").state;
      const blade = called.combatants.find((one) => one.calledBy === "fighter")!;
      const struck = (points?: number) => {
        const now = structuredClone(called);
        if (points) scare(now, blade.id, points);
        now.turn = now.order.indexOf(blade.id);
        who(now, blade.id).budgets.action = 3;
        const option = who(now, blade.id).actions.find((one) => one.toHit !== undefined)!;
        return savesOf(
          applyRulesetCombatChoice(
            set.definition,
            now,
            { actorId: blade.id, optionId: option.id, targetIds: ["hero"] },
            (faces) => (faces === 20 ? 19 : 1),
          ).events,
        );
      };
      assert.deepEqual([struck(), struck(1)], [[[blade.id, 16]], [[blade.id, 15]]]);
    }

    // Stored to be cast later: moved as it is cast, not as it is stored as well.
    {
      const state = open();
      scare(state, "hero", 2);
      who(state, "hero").sheet!.items = [
        {
          name: "ring",
          quantity: 1,
          worn: true,
          item: { category: "gear", stores: { catalogs: ["spells"], levels: 5 } },
        },
      ] as never;
      state.turn = state.order.indexOf("hero");
      who(state, "hero").budgets.action = 3;
      const set = { definition: rules, state };
      const burst = who(state, "hero").actions.find((one) => one.label === "burst")!;
      burst.castLevel = 1;
      const stored = choose(set, state, "hero", burst.id, [], { storesIn: { holderId: "hero", item: 0 } }).state;
      const kept = who(stored, "hero").actions.find((one) => one.id.startsWith("stored:"))!;
      assert.equal(kept.save?.difficulty, burst.save!.difficulty, "stored");
      const cast = choose(set, stored, "hero", kept.id, ["fighter"]);
      assert.deepEqual(savesOf(cast.events), [["hero", burst.save!.difficulty - 2]]);
    }
  }

  // The odds of a contest count a change to the one skill a side rolls, as its roll does, and to no other.
  {
    const grappling = (changes: Partial<Record<Side, Change>>) => {
      const set = stage(
        Object.fromEntries(
          Object.entries(changes).map(([side, change]) => [
            side,
            { conditions: [{ changes: [{ to: "checks", ...change }] }] },
          ]),
        ),
      );
      for (const side of sides) Object.assign(who(set.state, side).checks!, { might: 4, agility: 2 });
      const { contest, ...grapple } = who(set.state).actions.find((one) => one.label === "Grapple")!;
      const chance = rulesetContestChance(
        set.definition,
        set.definition.combat!,
        who(set.state),
        who(set.state, "hero"),
        contest!,
        set.state,
        grapple,
      )!;
      return { set, chance };
    };
    /** How many of the 400 pairs of faces the actor wins, checked against the odds. */
    const odds = (changes: Partial<Record<Side, Change>>) => {
      const { set, chance } = grappling(changes);
      const thrown = Array.from({ length: 20 }, (_, index) =>
        eventOf(roll(set, "fighter", "Grapple", index + 1).events, "contest"),
      );
      const won = thrown.flatMap((mine) => thrown.filter((theirs) => mine.attacker.total > theirs.defender.total));
      assert.ok(Math.abs(chance - won.length / 400) < 1e-9, `the odds say ${chance}, the dice ${won.length / 400}`);
      return won.length;
    };
    const even = odds({});
    assert.equal(even, 190);
    // Both sides roll might, read off athletics: theirs lowered by 4 wins more, the actor's own less.
    assert.equal(odds({ hero: { flat: -4, skills: ["athletics"] } }), 400 - (16 * 17) / 2);
    assert.equal(odds({ fighter: { flat: -4, skills: ["athletics"] } }), (15 * 16) / 2);
    // To the skill they could have rolled and did not, and to one no contest reads: nothing changes.
    assert.equal(odds({ hero: { flat: -4, skills: ["acrobatics"] } }), even);
    assert.equal(odds({ hero: { flat: -4, skills: ["stealth"] } }), even);
    // Rolled twice for that skill counts as well: the worse of their two against the actor's one.
    const worse = grappling({ hero: { mode: "disadvantage", skills: ["athletics"] } });
    assert.equal(eventOf(roll(worse.set, "fighter", "Grapple", 10).events, "contest").defender.mode, "disadvantage");
    // Of the 8000 throws of three dice, the actor's is above the lower of theirs in 5130.
    assert.ok(Math.abs(worse.chance - 5130 / 8000) < 1e-9, `${worse.chance}`);
    assert.ok(Math.abs(grappling({ hero: { mode: "disadvantage", skills: ["stealth"] } }).chance - 0.475) < 1e-9);
  }

  // Random sets of conditions, levels, items, kinds and narrowings: what is rolled on every face of the die,
  // what the menu forecasts, and what this file works out by itself from what was put on all agree.
  {
    const SEED = 20260;
    const CASES = 300;
    // Every face is thrown in these, beside the first face of a small die; in the rest, and beside the small
    // die's other faces, a 10 is, and the others are counted off it, as throwing all of them takes most of a
    // minute. No face of this ruleset's die counts for more than its number.
    const EVERY_FACE = 20;
    let drawn = 0;
    // mulberry32: the same cases on every machine.
    const random = () => {
      drawn = (drawn + 0x6d2b79f5) | 0;
      let mixed = Math.imul(drawn ^ (drawn >>> 15), 1 | drawn);
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
    const chance = (share: number) => random() < share;
    const blows = [{ blow: "ranged" }, { blow: "melee" }];
    const types = [
      { damageType: "fire" },
      { damageType: "slashing" },
      { onTypes: ["fire"] },
      { onTypes: ["slashing"] },
    ];
    const narrowings: Record<string, Change[]> = {
      attacks: [...blows, { ability: "str" }, { ability: "dex" }],
      defense: [...blows, { afterHitBy: true }],
      saves: [
        { saves: ["dex_save"] },
        { saves: ["con_save"] },
        { against: { conditions: ["fleeing"] } },
        { against: { conditions: ["slowed"] } },
      ],
      checks: [
        { abilities: ["str"] },
        { abilities: ["dex"] },
        { skills: ["athletics"] },
        { skills: ["acrobatics"] },
        { skills: ["stealth"] },
      ],
      damage: [...blows, { ability: "str" }, ...types],
      "damage-taken": [...blows, { fromSource: true }, ...types],
      speed: [{}],
      "save-difficulty": [{}],
    };
    const change = (perValue: boolean, dice: Set<string>): Change => {
      const to = pick(Object.keys(narrowings));
      const narrowed = chance(0.5) ? pick(narrowings[to]!) : {};
      // One die for each number at most, so every face of both can be gone through.
      if (chance(0.1) && ["attacks", "saves", "checks", "damage"].includes(to) && !dice.has(to)) {
        dice.add(to);
        return { to, dice: "1d4", ...(chance(0.5) ? { minus: true } : {}), ...narrowed };
      }
      if (chance(0.05) && (to === "speed" || to === "damage")) return { to, times: pick([0.5, 2]), ...narrowed };
      const size = pick(perValue ? [1, 2] : [1, 2, 3, 4]) * pick([1, -1]);
      const kind = pick([undefined, "status", "status", "circumstance", "item"]);
      return {
        to,
        [perValue ? "perValue" : "flat"]: size,
        ...(kind ? { kind } : {}),
        ...narrowed,
        ...(to.startsWith("damage") && chance(0.2) ? { spentOnUse: true } : {}),
      };
    };
    const list = (count: number, perValue: boolean, dice: Set<string>) =>
      Array.from({ length: count }, () => change(perValue, dice));
    const holding = (side: Side): Holding => {
      const dice = new Set<string>();
      return {
        conditions: [0, 1, 2].map(() => {
          const points = chance(0.5) ? pick([1, 2, 3]) : undefined;
          return {
            changes: list(pick([2, 4, 6]), points !== undefined, dice),
            ...(points === undefined ? {} : { points }),
            ...(chance(0.5) ? { source: side === "hero" ? "fighter" : "hero" } : {}),
            ...(chance(0.2) ? { saves: [pick(["dex_save", "con_save"])] } : {}),
          };
        }),
        levels: [list(2, false, dice), list(2, false, dice)],
        ...(side === "hero" ? { items: [list(2, false, dice), list(2, false, dice)] } : {}),
      };
    };
    /** One change as this file reads it: what it comes to, the condition it is of, and who put that on. */
    type Own = Change & { value: number; from: string; applied?: boolean };
    const ownOf = (side: Side, held: Holding): Own[] => [
      ...(held.conditions ?? []).flatMap(({ changes, points, source, saves }, index) =>
        changes.map((one) => ({
          ...one,
          ...(one.to === "saves" && saves && !one.saves ? { saves } : {}),
          value: one.flat ?? (one.perValue ?? 0) * (points ?? 0),
          from: `${side}_${index}`,
          applied: source !== undefined,
        })),
      ),
      ...[...(held.levels ?? []), ...(held.items ?? [])].flatMap((changes) =>
        changes.map((one) => ({ ...one, value: one.flat ?? 0, from: "" })),
      ),
    ];
    /** The ones that count, worked out here: of each kind the greatest and the least, the first of equals. */
    const counting = (own: Own[], group: (one: Own) => string = (one) => one.kind) =>
      own.filter((one) => {
        if (!one.kind) return true;
        const rivals = own.filter(
          (other) => other.kind && group(other) === group(one) && Math.sign(other.value) === Math.sign(one.value),
        );
        const most = Math.max(...rivals.map((other) => Math.abs(other.value)));
        return rivals.find((other) => Math.abs(other.value) === most) === one;
      });
    // One that names no type goes to the blow's own, which is slashing for both weapons.
    const byType = (one: Own) => `${one.kind}/${one.damageType ?? "slashing"}`;
    const sum = (own: Own[], small: number) =>
      own.reduce((total, one) => total + one.value + (one.dice ? (one.minus ? -small : small) : 0), 0);
    const near = (forecast: number | null | undefined, share: number, what: string, within = 0.00051) =>
      assert.ok(
        typeof forecast === "number" && Math.abs(forecast - share) < within,
        `${what}: the menu says ${forecast}, the dice ${share}`,
      );
    const faces = Array.from({ length: 20 }, (_, index) => index + 1);
    const smalls = (...lists: Own[][]) => (lists.flat().some((one) => one.dice) ? [1, 2, 3, 4] : [1]);

    let hits = 0;
    let hidden = 0;
    for (let index = 0; index < CASES; index++) {
      drawn = SEED + index;
      const held = { hero: holding("hero"), fighter: holding("fighter") };
      const by = pick(sides);
      const at = by === "hero" ? "fighter" : "hero";
      const label = pick(["Sword", "Bow"]);
      const weapon = label.toLowerCase();
      const [blow, ability] = label === "Bow" ? ["ranged", "dex"] : ["melee", "str"];
      const hitBefore = chance(0.5);
      try {
        const set = stage(held);
        const { definition, state } = set;
        const combat = definition.combat!;
        state.turn = state.order.indexOf(by);
        if (hitBefore) who(state, at).hitBy = { at: `${state.round}:${state.turn}`, ids: [by] };
        const own = { hero: ownOf("hero", held.hero), fighter: ownOf("fighter", held.fighter) };
        const reaching = (side: Side, to: string, reaches: (one: Own) => boolean = () => true) =>
          own[side].filter((one) => one.to === to && one.times === undefined && reaches(one));
        const count = (...args: Parameters<typeof reaching>) => {
          const all = reaching(...args);
          const counted = counting(all);
          hidden += all.length - counted.length;
          return counted;
        };
        /** What each face comes to, thrown by `total`, which is told the small die's face as well. */
        const thrown = (list: number[], total: (face: number, small: number) => number) =>
          list.flatMap((small, at) => {
            if (index < EVERY_FACE && at === 0) return faces.map((face) => total(face, small));
            const ten = total(10, small);
            return faces.map((face) => ten - 10 + face);
          });
        const ofBlow = (one: Own) => (!one.blow || one.blow === blow) && (!one.ability || one.ability === ability);

        // The attack and the defense, on every face.
        const toHit = count(by, "attacks", ofBlow);
        const guard = count(at, "defense", (one) => ofBlow(one) && (!one.afterHitBy || hitBefore));
        const defense = who(state, at).defense + sum(guard, 0);
        const guarded = rulesetDefenseAgainst(
          definition,
          combat,
          state,
          who(state, at),
          who(state, by),
          who(state, by).actions.find((one) => one.id === weapon),
        );
        assert.equal(guarded.defense, defense, "defense");
        assert.equal(guarded.guards.length, guard.length, "guards");
        const attacks = thrown(smalls(toHit), (face, small) => {
          const attack = eventOf(roll(set, by, label, face, small).events, "attack");
          assert.equal(attack.total, face + 9 + sum(toHit, small), "attack total");
          assert.equal(attack.bonuses?.length ?? 0, toHit.length, "attack bonuses");
          assert.equal(attack.defense, defense, "attack defense");
          assert.equal(attack.outcome === "miss", attack.total < attack.defense, "attack outcome");
          return attack.total;
        });
        const share = (totals: number[], wins: (total: number) => boolean) =>
          totals.filter(wins).length / totals.length;
        near(
          rulesetHitChances(definition, state, by, weapon, [at])[at],
          share(attacks, (total) => total >= defense),
          "hit chance",
        );

        // The save, against the difficulty as their own conditions shift it.
        const saves = count(
          at,
          "saves",
          (one) =>
            (!one.saves || one.saves.includes("dex_save")) &&
            (!one.against || one.against.conditions.includes("fleeing")),
        );
        const shift = sum(count(by, "save-difficulty"), 0);
        const saved = thrown(smalls(saves), (face, small) => {
          const save = eventOf(roll(set, by, "Wail", face, small).events, "save");
          assert.equal(save.total, face + (who(state, at).saves.dex_save ?? 0) + sum(saves, small), "save total");
          assert.equal(save.bonuses?.length ?? 0, saves.length, "save bonuses");
          assert.equal(save.difficulty, 16 + shift, "save difficulty");
          return save.total;
        });
        near(
          rulesetSaveFailChances(definition, state, by, "wail", [at])[at],
          share(saved, (total) => total < 16 + shift),
          "save chance",
        );

        // The contest: each side's totals, and every pair of them.
        const grapple = who(state, by).actions.find((one) => one.label === "Grapple")!;
        const check = {
          [by]: rulesetContestCheck(who(state, by), grapple.contest!, "attacker"),
          [at]: rulesetContestCheck(who(state, at), grapple.contest!, "defender"),
        } as Record<Side, { check: string; modifier: number }>;
        const checks = Object.fromEntries(
          sides.map((side) => {
            const [ability, skill] = check[side].check === "might" ? ["str", "athletics"] : ["dex", "acrobatics"];
            const made = (one: Own) =>
              (!one.abilities || one.abilities.includes(ability)) && (!one.skills || one.skills.includes(skill));
            return [side, count(side, "checks", made)];
          }),
        ) as Record<Side, Own[]>;
        // One roll of the contest reads both sides, so each throw is made once for the two of them.
        const contests = new Map<string, Extract<RulesetCombatEvent, { type: "contest" }>>();
        const totalsOf = (side: Side) =>
          thrown(smalls(checks[side]), (face, small) => {
            const key = `${face}/${small}`;
            const contest = contests.get(key) ?? eventOf(roll(set, by, "Grapple", face, small).events, "contest");
            contests.set(key, contest);
            const made = side === by ? contest.attacker : contest.defender;
            assert.equal(made.total, face + check[side].modifier + sum(checks[side], small), `${side} check total`);
            assert.equal(made.bonuses?.length ?? 0, checks[side].length, `${side} check bonuses`);
            return made.total;
          });
        const [mine, theirs] = [totalsOf(by), totalsOf(at)];
        near(
          rulesetContestChance(definition, combat, who(state, by), who(state, at), grapple.contest!, state, grapple),
          mine.reduce((won, total) => won + share(theirs, (other) => total > other), 0) / mine.length,
          "contest chance",
        );

        // How far each of them walks.
        for (const side of sides) {
          const times = own[side].reduce((all, one) => all * (one.to === "speed" ? (one.times ?? 1) : 1), 1);
          const speed = (30 + sum(count(side, "speed"), 0)) * times;
          assert.equal(speedOf(set, side), speed <= 0 ? 0 : Math.max(1, Math.floor(speed)), `${side} speed`);
        }

        // The harm of a plain hit, what the menu says it is worth, and what it spent.
        const harms = (one: Own) => ofBlow(one) && (!one.onTypes || one.onTypes.includes("slashing"));
        const dealt = counting(reaching(by, "damage", harms), byType);
        const taken = counting(
          reaching(at, "damage-taken", (one) => harms(one) && (!one.fromSource || !!one.applied)),
          byType,
        );
        const times = own[by].reduce(
          (all, one) => (one.to === "damage" && harms(one) ? all * (one.times ?? 1) : all),
          1,
        );
        near(
          rulesetForecastsByTarget(definition, state, by, weapon, [at])[at]?.averageDamage,
          Math.max(0, baseDamage + sum(dealt, 2.5)) * times,
          "average damage",
          0.0051,
        );
        const face = faces.find((one) => Math.floor((one + 9 + sum(toHit, 1) - defense) / 10) === 0);
        if (face) {
          hits++;
          const step = stepped(set, (rules, now) => roll({ definition: rules, state: now }, by, label, face));
          const parts: Record<string, number> = { slashing: baseDamage };
          for (const one of [...dealt, ...taken]) {
            const type = one.damageType ?? "slashing";
            parts[type] = (parts[type] ?? 0) + sum([one], 1);
          }
          const harm = Object.values(parts).reduce((all, part) => all + Math.max(0, part) * times, 0);
          assert.equal(harmOf(step.events, at), Math.floor(harm), "damage");
          const used = new Set([...dealt, ...taken].flatMap((one) => (one.spentOnUse ? [one.from] : [])));
          for (const side of sides)
            assert.deepEqual(
              who(step.state, side).tracked.map((one) => one.condition),
              [0, 1, 2].map((one) => `${side}_${one}`).filter((one) => !used.has(one)),
              `what the blow spent of the ${side}'s`,
            );
        }

        // The same on a check and a save outside a fight, for what is written as a plain number.
        const written = own.hero.filter((one) => one.perValue === undefined && one.times === undefined);
        const sources = written.map(({ value: _value, from, applied: _applied, ...modifier }) => ({
          name: from,
          modifiers: [modifier],
        })) as unknown as Parameters<typeof rulesetCheckEffects>[0];
        const outside = (target: Parameters<typeof rulesetCheckEffects>[1]) =>
          rollRulesetCheckModifiers(rulesetCheckEffects(sources, target).modifiers, () => 3).total;
        const plain = (to: string, reaches: (one: Own) => boolean) =>
          sum(counting(written.filter((one) => one.to === to && reaches(one))), 3);
        assert.equal(
          outside({ type: "ability", id: "str", label: "Strength" }),
          plain("checks", (one) => !one.skills && (!one.abilities || one.abilities.includes("str"))),
          "a check outside a fight",
        );
        assert.equal(
          outside({ type: "save", id: "con_save", label: "Constitution save" }),
          plain("saves", (one) => !one.against && (!one.saves || one.saves.includes("con_save"))),
          "a save outside a fight",
        );
      } catch (error) {
        console.error(
          `case ${index} of seed ${SEED}: ${by} uses ${label}${hitBefore ? ", having hit them already" : ""}`,
          JSON.stringify(held),
        );
        throw error;
      }
    }
    assert.ok(hits > CASES * 0.8, `only ${hits} cases landed a plain hit`);
    assert.ok(hidden > CASES, `only ${hidden} changes were hidden by another of their kind`);
  }

  // ── What each result of a save puts on.
  {
    // A 20 is one band better and a 1 one worse, so against DC 15 at +3 a 1 fails critically, a 10 fails, a 12
    // succeeds and a 20 succeeds critically.
    const FACES = { critical_failure: 1, failure: 10, success: 12, critical_success: 20 } as const;
    const gear = {
      id: "gear",
      label: "Gear",
      holds: "items",
      entries: [
        {
          id: "draught",
          label: "Draught",
          item: {
            category: "gear",
            stack: 1,
            use: {
              kind: "attack",
              budget: "action",
              targets: "self",
              amount: { flat: 8 },
              saveDifficulty: 15,
              save: { save: "wis_save", onSuccess: "half" },
              applies: [...fear(), { condition: "weary", duration: "instant" }],
            },
          },
        },
      ],
    };
    const byResult = (edit?: (d: Record<string, any>) => void) =>
      fightDocument((d) => {
        d.resolution.outcomes.naturals = "shift";
        d.items = { categories: [{ id: "gear", label: "Gear" }] };
        d.catalogs.push(structuredClone(gear));
        const save = { save: "wis_save", difficulty: 15 };
        for (const id of ["evasive", "lucky", "blessed", "spiked", "poisoning", "ghastly", "ghastly_once"])
          d.sheet.live.conditions.push({ id, label: id });
        d.combat.conditions.push(
          { condition: "evasive", effects: [], evasion: ["wis_save"] },
          // Added only to a save that fell short, and said in its total.
          { condition: "lucky", modifiers: [{ to: "saves", flat: 5, rescue: true }] },
          { condition: "blessed", modifiers: [{ to: "saves", flat: 20, rescue: true }] },
          { condition: "spiked", effects: [], whenHit: { save, applies: fear() } },
          {
            condition: "poisoning",
            effects: [],
            onHit: {
              save: { ...save, onSuccess: "negates" },
              damage: { flat: 6 },
              applies: fear().slice(0, 3),
              failedBy: {
                atLeast: 2,
                applies: [
                  { condition: "fleeing", on: ["critical_failure"], duration: "instant" },
                  { condition: "weary", duration: "instant" },
                ],
              },
            },
          },
          {
            condition: "ghastly",
            effects: [],
            auras: [
              {
                distance: 500,
                side: "enemies",
                save: { ...save, applies: fear().slice(0, 3), failedBy: { atLeast: 10, applies: fear().slice(2) } },
              },
            ],
          },
          {
            condition: "ghastly_once",
            effects: [],
            auras: [{ distance: 500, side: "enemies", save: { ...save, immuneOnSuccess: true, applies: fear() } }],
          },
        );
        edit?.(d);
      });
    const ruled = accepted(byResult());
    const save = (onSuccess: string) => ({ save: "wis_save", difficulty: 15, onSuccess });
    const act = (name: string, extra: Record<string, unknown>) => ({ id: name, name, budget: "action", ...extra });
    const caster = block({
      actions: [
        ...["none", "half", "negates", "basic"].map((onSuccess) =>
          act(onSuccess, { save: save(onSuccess), damage: { flat: 8 }, applies: fear() }),
        ),
        act("Fear", { save: save("negates"), applies: fear(), targetCount: 4 }),
        act("Mixed", {
          save: save("negates"),
          applies: [
            { condition: "weary", duration: "instant" },
            { condition: "frightened", value: 1, on: ["success"], duration: "instant" },
          ],
        }),
        act("Plain", { save: save("negates"), applies: [{ condition: "weary", duration: "instant" }] }),
        act("Beastly", { save: { ...save("negates"), succeeds: { is: { types: ["beast"] } } }, applies: fear() }),
        act("Soothe", { targets: "any", save: { ...save("negates"), alliesMayFail: true }, applies: fear() }),
        act("Bite", { toHit: 9, reach: 5, damage: { flat: 1 }, save: save("none"), applies: fear() }),
        act("Worse", {
          save: {
            ...save("negates"),
            failedBy: {
              atLeast: 5,
              applies: [
                { condition: "fleeing", on: ["critical_failure"], duration: "instant" },
                { condition: "weary", duration: "instant" },
              ],
            },
          },
          applies: fear().slice(0, 3),
        }),
        act("Narrow", {
          save: save("negates"),
          applies: [
            { condition: "frightened", value: 1, on: ["success"], targetIs: { types: ["beast"] }, duration: "instant" },
            { condition: "weary", on: ["success"], targetHealthAtMost: 10, duration: "instant" },
            { condition: "slowed", value: 1, on: ["success"], duration: "instant" },
          ],
        }),
        act("Held", { concentration: true, save: save("negates"), applies: fear() }),
        act("Ram", {
          toHit: 9,
          reach: 5,
          damage: { flat: 1 },
          charge: { atLeast: 10, save: { save: "wis_save", difficulty: 15 }, push: 10, applies: fear() },
        }),
        act("Hook", {
          toHit: 9,
          reach: 5,
          damage: { flat: 1 },
          contest: { attacker: ["might"], defender: ["might"] },
          charge: { atLeast: 10, save: { save: "wis_save", difficulty: 15 }, applies: fear() },
        }),
        act("Picky", {
          ridersIs: { types: ["beast"] },
          save: save("half"),
          damage: { flat: 8 },
          applies: fear(),
        }),
        act("Cloud", {
          area: { shape: "burst", size: 5 },
          range: { normal: 100 },
          save: save("half"),
          damage: { flat: 8 },
          applies: fear(),
          zone: { rounds: 5, triggers: ["enter", "turn-start"], atCast: false },
        }),
        act("Dazzle", {
          area: { shape: "burst", size: 5 },
          range: { normal: 100 },
          save: save("half"),
          damage: { flat: 8 },
          zone: {
            rounds: 5,
            triggers: ["enter"],
            atCast: false,
            layers: {
              rows: [{ id: "red", label: "Red" }],
              spares: "allies",
              flash: { within: 20, save: "wis_save", applies: fear(), triggers: ["appears"] },
            },
          },
        }),
      ],
    });
    const combat = (grid = false, target: Record<string, unknown> = {}, definition = ruled) => {
      const state = createRulesetEncounter({
        definition,
        seed: 1,
        roller: () => 10,
        combatants: [
          { id: "hero", name: "Hero", side: "party", block: caster },
          ...["fighter", "second", "third", "fourth"].map((id) => ({
            id,
            name: id,
            side: "enemy",
            block: block(target),
          })),
          { id: "ally", name: "Ally", side: "party", block: block() },
        ],
        ...(grid
          ? {
              board: {
                grid: { width: 30, height: 3, tiles: Array.from({ length: 3 }, () => Array(30).fill("plains")) },
                placements: {
                  hero: { x: 0, y: 1 },
                  fighter: { x: 6, y: 1 },
                  second: { x: 20, y: 0 },
                  third: { x: 21, y: 0 },
                  fourth: { x: 22, y: 0 },
                  ally: { x: 29, y: 2 },
                },
              },
            }
          : {}),
      } as any);
      state.turn = state.order.indexOf("hero");
      return state;
    };
    type Choice = { by?: string; at?: string[]; to?: { x: number; y: number }; definition?: Rules };
    const does = (
      state: RulesetEncounterState,
      label: string,
      faces: number[],
      { by = "hero", at = ["fighter"], to, definition = ruled }: Choice = {},
    ) => {
      const option = rulesetCombatOptions(definition, state, by).find((one) => one.label === label);
      assert.ok(option, `${by} has ${label}`);
      const step = applyRulesetCombatChoice(
        definition,
        state,
        { actorId: by, optionId: option.id, targetIds: to ? [] : at, ...(to ? { at: to } : {}) },
        dice(...faces),
      );
      assert.ok(!step.events.some((one) => one.type === "refused"), JSON.stringify(step.events));
      // Nothing is stored or told as an undefined key, which a saved fight would come back without.
      assert.deepEqual(JSON.parse(JSON.stringify(step)), step);
      return step;
    };
    /** Who holds what, with its number where it has one. */
    const on = (state: RulesetEncounterState, id = "fighter") =>
      who(state, id)
        .tracked.map((one) => (one.points === undefined ? one.condition : `${one.condition} ${one.points}`))
        .sort();
    const harmed = (events: RulesetCombatEvent[]) =>
      events.flatMap((one) => (one.type === "damage" ? [one.amount] : [])).reduce((all, one) => all + one, 0);
    const FEAR = {
      critical_failure: ["fleeing", "frightened 3"],
      failure: ["frightened 2"],
      success: ["frightened 1"],
      critical_success: [],
    };
    const results = Object.keys(FACES) as Array<keyof typeof FACES>;

    // A fear spell's four results, whatever a success leaves of its damage.
    for (const [onSuccess, dealt] of Object.entries({
      none: [8, 8, 8, 8],
      half: [8, 8, 4, 4],
      negates: [8, 8, 0, 0],
      basic: [16, 8, 4, 0],
    })) {
      results.forEach((result, index) => {
        const step = does(combat(), onSuccess, [FACES[result]]);
        assert.deepEqual(on(step.state), FEAR[result], `${onSuccess}: ${result}`);
        assert.equal(harmed(step.events), dealt[index], `${onSuccess}: what a ${result} takes`);
      });
    }
    // The order it is told in: the save, the harm, what goes on.
    assert.deepEqual(
      does(combat(), "half", [12]).events.map((one) => one.type),
      ["budget", "save", "damage", "condition"],
    );
    // And off the target's own sheet-built caster: a catalog entry's action carries the results too.
    assert.deepEqual(points(use(open(), "fear", { faces: [10] }).state, "frightened"), 1);
    assert.deepEqual(points(use(open(), "fear", { faces: [5] }).state, "frightened"), 2);

    // An entry that names no result goes on when the save fails, as it always did, beside one that names some.
    assert.deepEqual(
      results.map((result) => on(does(combat(), "Mixed", [FACES[result]]).state)),
      [["weary"], ["weary"], ["frightened 1"], []],
    );
    assert.deepEqual(
      results.map((result) => on(does(combat(), "Plain", [FACES[result]]).state)),
      [["weary"], ["weary"], [], []],
    );

    // One cast, four targets, four results.
    {
      const { state } = does(combat(), "Fear", [1, 12, 20, 10], { at: ["fighter", "second", "third", "fourth"] });
      assert.deepEqual(
        ["fighter", "second", "third", "fourth"].map((id) => on(state, id)),
        [FEAR.critical_failure, FEAR.success, [], FEAR.failure],
      );
    }

    // No roll: the plain result. Failed because something they hold fails it, or because a friend lets it in;
    // made because it is what it can't work on.
    {
      const failing = accepted(
        byResult((d) => {
          conditionOf(d, "paralyzed").failsSaves = ["wis_save"];
        }),
      );
      const held = (definition = failing) => {
        const state = combat(false, {}, definition);
        who(state).tracked.push({ condition: "paralyzed", rounds: null });
        return state;
      };
      assert.deepEqual(on(does(held(), "Fear", [], { definition: failing }).state), ["frightened 2", "paralyzed"]);
      // Nor is it a failure by any number, whatever goes on somebody who failed by enough: on an action, on a
      // hit, and in an aura.
      assert.deepEqual(on(does(held(), "Worse", [], { definition: failing }).state), ["frightened 2", "paralyzed"]);
      const struck = held();
      who(struck, "ally").tracked.push({ condition: "poisoning", rounds: null });
      struck.turn = struck.order.indexOf("ally");
      assert.deepEqual(on(does(struck, "Sword", [15, 15], { by: "ally", definition: failing }).state), [
        "frightened 2",
        "paralyzed",
      ]);
      const near = (definition: Rules) => {
        const state = held(definition);
        who(state, "hero").tracked.push({ condition: "ghastly", rounds: null });
        state.turn = state.order.indexOf("fighter") - 1;
        const step = advanceRulesetTurn(definition, state, dice());
        assert.equal(currentRulesetActor(step.state)!.id, "fighter");
        return on(step.state);
      };
      assert.deepEqual(near(failing), ["frightened 2", "paralyzed"]);
      // An aura that names no results takes it for a failure by the whole difficulty, as before.
      const plain = accepted(
        byResult((d) => {
          conditionOf(d, "paralyzed").failsSaves = ["wis_save"];
          const { save } = conditionOf(d, "ghastly").auras[0];
          save.applies = [{ condition: "weary", duration: "instant" }];
          save.failedBy.applies = [{ condition: "fleeing", duration: "instant" }];
        }),
      );
      assert.deepEqual(near(plain), ["fleeing", "paralyzed"]);
      assert.deepEqual(on(does(combat(), "Soothe", [], { at: ["ally"] }).state, "ally"), FEAR.failure);
      assert.deepEqual(on(does(combat(false, { type: "beast" }), "Beastly", []).state), FEAR.success);
    }
    // Rescued outright, whatever the roll was: a plain success.
    {
      const step = does(combat(false, { legendaryResistance: 1 }), "Fear", [1]);
      assert.ok(step.events.some((one) => one.type === "legendaryResistance"));
      assert.deepEqual(on(step.state), FEAR.success);
    }
    // Rescued by a bonus, the band its new total lands in: 18 is a success, 33 a critical one, and 14 fails still.
    for (const [condition, face, then] of [
      ["lucky", 10, FEAR.success],
      ["lucky", 6, FEAR.failure],
      ["blessed", 10, FEAR.critical_success],
    ] as const) {
      const state = combat();
      who(state).tracked.push({ condition, rounds: null });
      const left = on(does(state, "Fear", [face]).state).filter((one) => one !== condition);
      assert.deepEqual(left, then, `${condition} on a ${face}`);
    }

    // Spared the harm of a success, they still have what a success puts on.
    {
      const state = combat();
      who(state).tracked.push({ condition: "evasive", rounds: null });
      const step = does(state, "half", [12]);
      assert.equal(harmed(step.events), 0);
      assert.deepEqual(on(step.state), ["evasive", "frightened 1"]);
    }

    // Immune, or not what an entry narrows itself to: as on a failure.
    {
      const { state, events } = does(combat(false, { conditionImmunities: ["frightened"] }), "Fear", [12]);
      assert.deepEqual(on(state), []);
      assert.deepEqual(eventsOf(events, "frightened"), [{ reason: "immune", active: false }]);
      assert.deepEqual(on(does(combat(), "Narrow", [12]).state), ["slowed 1"]);
      assert.deepEqual(on(does(combat(false, { type: "beast", health: 10 }), "Narrow", [12]).state), [
        "frightened 1",
        "slowed 1",
        "weary",
      ]);
    }

    // Failed by enough, what is worse goes on instead, its own results read too: a critical failure by 11, then
    // failures by 9 and by 2.
    assert.deepEqual(
      [1, 3, 10, 12].map((face) => on(does(combat(), "Worse", [face]).state)),
      [["fleeing", "weary"], ["weary"], ["frightened 2"], ["frightened 1"]],
    );

    // A hit that then asks for a save, and one that missed and asks for none.
    assert.deepEqual(
      results.map((result) => on(does(combat(), "Bite", [15, FACES[result]]).state)),
      results.map((result) => FEAR[result]),
    );
    assert.deepEqual(on(does(combat(), "Bite", [2]).state), []);

    // Held by concentration: what a success put on is held as what a failure does, and nothing on anybody is not.
    for (const [face, holding] of [
      [12, "Held"],
      [10, "Held"],
      [20, undefined],
    ] as const)
      assert.equal(who(does(combat(), "Held", [face]).state, "hero").concentrating?.label, holding, `a ${face}`);

    // A charge's own save.
    const walked = () =>
      applyRulesetCombatChoice(
        ruled,
        combat(true),
        { actorId: "hero", optionId: RULESET_MOVE_OPTION, targetIds: [], to: { x: 5, y: 1 } },
        dice(),
      ).state;
    results.forEach((result) => {
      const step = does(walked(), "Ram", [15, FACES[result]]);
      assert.deepEqual(on(step.state), FEAR[result], `a charge, ${result}`);
      assert.equal(who(step.state).x, result.endsWith("failure") ? 8 : 6, "pushed only by a failure");
    });

    // What goes on after a blow only where its maker wins a contest, or only on some, whatever the save's result.
    assert.deepEqual(on(does(walked(), "Hook", [15, 12, 20, 1]).state), FEAR.success);
    assert.deepEqual(on(does(walked(), "Hook", [15, 12, 1, 20]).state), []);
    assert.deepEqual(on(does(walked(), "Hook", [15, 10, 1, 20]).state), []);
    assert.deepEqual(on(does(combat(), "Picky", [12]).state), []);
    assert.deepEqual(on(does(combat(false, { type: "beast" }), "Picky", [12]).state), FEAR.success);

    // An area left standing: as a turn starts in it, and as somebody walks in.
    results.forEach((result) => {
      const there = does(combat(true), "Cloud", [], { to: { x: 6, y: 1 } }).state;
      assert.deepEqual(on(there), []);
      there.turn = there.order.indexOf("fighter") - 1;
      const step = advanceRulesetTurn(ruled, there, dice(FACES[result]));
      assert.equal(currentRulesetActor(step.state)!.id, "fighter");
      assert.deepEqual(on(step.state), FEAR[result], `a turn started in it, ${result}`);
    });
    {
      const there = does(combat(true), "Cloud", [], { to: { x: 16, y: 0 } }).state;
      there.turn = there.order.indexOf("second");
      const step = applyRulesetCombatChoice(
        ruled,
        there,
        { actorId: "second", optionId: RULESET_MOVE_OPTION, targetIds: [], to: { x: 16, y: 0 } },
        dice(12),
      );
      assert.deepEqual(on(step.state, "second"), FEAR.success);
    }

    // A layered wall's flash, on whoever sees it near.
    results.forEach((result) => {
      const step = does(combat(true), "Dazzle", [FACES[result]], { to: { x: 10, y: 1 } });
      assert.deepEqual(on(step.state), FEAR[result], `flashed, ${result}`);
    });

    // An aura's save as a turn starts, what is worse on a failure by 10 or more, and who it lets be.
    const starting = (condition: string, face: number) => {
      const state = combat();
      who(state, "hero").tracked.push({ condition, rounds: null });
      state.turn = state.order.indexOf("fighter") - 1;
      const step = advanceRulesetTurn(ruled, state, dice(face));
      assert.equal(currentRulesetActor(step.state)!.id, "fighter");
      return step.state;
    };
    assert.deepEqual(
      results.map((result) => on(starting("ghastly", FACES[result]))),
      results.map((result) => FEAR[result]),
    );
    {
      const state = starting("ghastly_once", 12);
      assert.deepEqual(on(state), FEAR.success);
      assert.deepEqual(who(state).auraSafe, ["hero/ghastly_once"]);
    }

    // One that lets be whoever its fear has left: a lower number waits beneath another's, so the end of it is
    // seen and the second turn asks nothing.
    for (const [what, aura] of [
      ["by its list", { applies: [{ condition: "frightened", value: 1, duration: "instant" }] }],
      [
        "by what is worse",
        {
          applies: [{ condition: "weary", duration: "instant" }],
          failedBy: { atLeast: 1, applies: [{ condition: "frightened", value: 1, duration: "instant" }] },
        },
      ],
    ] as const) {
      const passing = accepted(
        byResult((d) => {
          d.combat.conditions.find((one: { condition: string }) => one.condition === "ghastly").auras = [
            {
              distance: 500,
              side: "enemies",
              save: { save: "wis_save", difficulty: 15, immuneWhenEnds: true, ...aura },
            },
          ];
        }),
      );
      const asked = (scared: number) => {
        let state = combat();
        who(state, "hero").tracked.push({ condition: "ghastly", rounds: null });
        if (scared)
          who(state).tracked.push({ condition: "frightened", rounds: null, points: scared, source: "ally" } as any);
        let saves = 0;
        for (let turn = 0; turn < 4; turn++) {
          state.turn = state.order.indexOf("fighter") - 1;
          const began = advanceRulesetTurn(passing, state, () => 2);
          saves += began.events.filter((one) => one.type === "save" && one.actorId === "fighter").length;
          state = advanceRulesetTurn(passing, began.state, () => 2).state;
        }
        return saves;
      };
      assert.deepEqual([asked(0), asked(3)], [1, 1], what);
    }

    // And the aura's own entry is the one whose end keeps it off, not an older one of the same holder's beneath it.
    {
      const sparing = accepted(
        byResult((d) => {
          d.combat.conditions.find((one: { condition: string }) => one.condition === "ghastly").auras = [
            {
              distance: 500,
              side: "enemies",
              save: {
                save: "wis_save",
                difficulty: 15,
                immuneWhenEnds: true,
                applies: [{ condition: "slowed", value: 3, duration: { rounds: 1 } }],
              },
            },
          ];
        }),
      );
      let state = combat();
      who(state, "hero").tracked.push({ condition: "ghastly", rounds: null });
      who(state).tracked.push({ condition: "slowed", rounds: 10, points: 1, source: "hero" } as any);
      for (let turn = 0; turn < 3; turn++) {
        state.turn = state.order.indexOf("fighter") - 1;
        state = advanceRulesetTurn(sparing, advanceRulesetTurn(sparing, state, () => 2).state, () => 2).state;
      }
      assert.deepEqual(who(state).auraSafe, ["hero/ghastly"]);
      assert.deepEqual(
        pile(state, "slowed").map(([held]) => held),
        [1],
      );
    }

    // Whoever hits somebody saves against what that does to them, and whoever they hit against what they carry.
    results.forEach((result) => {
      const spiked = combat();
      who(spiked).tracked.push({ condition: "spiked", rounds: null });
      spiked.turn = spiked.order.indexOf("ally");
      const struck = does(spiked, "Sword", [15, FACES[result]], { by: "ally" });
      assert.deepEqual(on(struck.state, "ally"), FEAR[result], `hitting them, ${result}`);
      const poisoning = combat();
      who(poisoning, "ally").tracked.push({ condition: "poisoning", rounds: null });
      poisoning.turn = poisoning.order.indexOf("ally");
      const step = does(poisoning, "Sword", [15, FACES[result]], { by: "ally" });
      assert.deepEqual(
        on(step.state),
        {
          critical_failure: ["fleeing", "frightened 3", "weary"],
          failure: ["frightened 2", "weary"],
          success: ["frightened 1"],
          critical_success: [],
        }[result],
        `hit by them, ${result}`,
      );
      assert.equal(harmed(step.events), result.endsWith("success") ? 1 : 7);
    });

    // Walked over and taken in: the action rolls the engulf's own save.
    {
      const engulfing = accepted(
        byResult((d) => {
          d.combat.sizes = { order: ["medium", "large"].map((id) => ({ id, label: id })), default: "medium" };
          const action = wailing(d);
          for (const key of ["save", "damage", "area", "targets", "toHit", "recharge"]) delete action[key];
          Object.assign(action, {
            budget: "action",
            engulf: { upToSize: "medium", save: { save: "wis_save", difficulty: 15 } },
            applies: fear(),
          });
        }),
      );
      const engulf = engulfing
        .catalogs![0]!.entries!.flatMap((one) => one.creature?.actions ?? [])
        .find((one) => one.id === "wailing_note")!;
      results.forEach((result) => {
        const state = createRulesetEncounter({
          definition: engulfing,
          seed: 1,
          roller: () => 10,
          combatants: [
            { id: "hero", name: "Hero", side: "party", block: block({ actions: [engulf] }) },
            { id: "fighter", name: "Fighter", side: "enemy", block: block() },
          ],
        } as any);
        state.turn = state.order.indexOf("hero");
        const step = does(state, engulf.name, [...Array(10).fill(FACES[result])], { definition: engulfing });
        assert.deepEqual(on(step.state), FEAR[result], `engulfed, ${result}`);
      });
    }

    // Drunk outside a fight.
    {
      const book = rulesetItemBook(ruled, { gear: ruled.catalogs!.find((one) => one.id === "gear")!.entries! });
      results.forEach((result) => {
        const used = useRulesetItemOutsideFight({
          definition: ruled,
          itemOf: book.itemOf,
          stacks: [{ id: "s", name: "Draught", quantity: 1, item: "gear/draught" }] as never,
          stackId: "s",
          user: {
            name: "Hero",
            build: rulesetSheetBuildSchema.parse({
              abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 16, cha: 10 },
              fields: { level: 2, hp_max: 80 },
            }),
            live: {},
          },
          roll: dice(FACES[result]),
        });
        assert.ok(used.ok, JSON.stringify(used));
        const active = (used.live.conditions ?? []).slice().sort();
        assert.deepEqual(
          active,
          {
            critical_failure: ["fleeing", "frightened", "weary"],
            failure: ["frightened", "weary"],
            success: ["frightened"],
            critical_success: [],
          }[result],
          `drunk outside a fight, ${result}`,
        );
      });
    }

    // Refused: a result that could never put it on.
    const wails = (edit: (action: Record<string, any>, d: Record<string, any>) => void) =>
      byResult((d) => edit(wailing(d), d));
    // It would end with a condition that result does not put on, and so with nothing.
    const tied = (parent: string[] | undefined, child: string[] | undefined) =>
      wails((action) => {
        action.applies = [
          { condition: "frightened", duration: "instant", ...(parent ? { on: parent } : {}) },
          { condition: "fleeing", duration: "instant", endsWith: "frightened", ...(child ? { on: child } : {}) },
        ];
      });
    accepted(tied(undefined, undefined));
    accepted(tied(undefined, ["critical_failure"]));
    accepted(tied(["failure", "critical_failure"], undefined));
    const parentless = /"fleeing" ends with "frightened", which a result of "\w+" does not put on/;
    refused(tied(["failure"], ["failure", "critical_failure"]), parentless);
    refused(tied(undefined, ["success"]), parentless);
    refused(tied(["failure"], undefined), parentless);
    // One set of rounds is kept up for each condition, whatever result put it on.
    const kept = (rounds: number[]) =>
      wails((action) => {
        action.sustains = { budget: "bonus" };
        action.applies = rounds.map((one, index) => ({
          condition: "slowed",
          value: index + 1,
          on: [["success"], ["failure"]][index],
          duration: { rounds: one },
        }));
      });
    accepted(kept([2, 2]));
    refused(kept([1, 5]), /"sustains" starts "slowed" again at one number of rounds/);
    // Felled by a failure, they are given nothing else.
    refused(
      wails((action) => void Object.assign(action, { dropsOnFailedSave: true, applies: fear() })),
      /a failed save drops or slays whoever rolled it, so "\w+" puts nothing on them/,
    );
    accepted(
      wails((action) => {
        action.dropsOnFailedSave = true;
        action.applies = fear().slice(0, 1);
      }),
    );
    // A band on a critical is reached by no save in a fight.
    refused(
      wails((action, d) => {
        d.resolution.outcomes.tiers.push({ id: "wonder", label: "Wonder", on: "critical-success", success: true });
        action.applies = [{ condition: "frightened", on: ["wonder"], duration: "instant" }];
      }),
      /"wonder" is reached by a critical alone, which no save in a fight is/,
    );
    // What an entry calls is put under its conditions with no save.
    const calling = (on?: string[]) =>
      byResult((d) => {
        const [creatures] = d.catalogs;
        Object.assign(spellOf(d, "fear").mechanics, {
          calls: { creature: `${creatures.id}/${creatures.entries[0].id}`, count: { flat: 1 } },
          appliesToCalled: true,
          applies: [{ condition: "fleeing", duration: "instant", ...(on ? { on } : {}) }],
        });
      });
    accepted(calling());
    refused(calling(["failure"]), /what it calls rolls no save/);
    // Picked one at a time as it is used, a condition listed once for each result would be a pick for each.
    const picking = (...applies: Record<string, unknown>[]) =>
      byResult((d) => void Object.assign(spellOf(d, "fear").mechanics, { appliesOneOf: true, applies }));
    const weary = { condition: "weary", duration: "instant" };
    accepted(picking({ ...fear()[1]!, on: ["failure", "critical_failure"] }, weary));
    refused(
      picking(fear()[0]!, fear()[1]!, weary),
      /"appliesOneOf" picks one entry, so "frightened" is listed once, with every result it goes on at in its "on"/,
    );
    // One result is named once for each condition, whatever payment each entry asks for.
    refused(
      byResult((d) => {
        spellOf(d, "fear").mechanics.applies = [{ atMost: 0 }, { atLeast: 1 }].map((paidSteps, index) => ({
          condition: "frightened",
          value: index + 1,
          on: ["failure"],
          duration: "instant",
          paidSteps,
        }));
      }),
      /"failure" is already named by another "frightened" in this list/,
    );
    // Nor do the weapon strikes an entry makes over an area.
    const sweeping = (on?: string[]) =>
      byResult((d) => {
        spellOf(d, "fear").mechanics = {
          kind: "utility",
          strikesWith: "melee",
          area: { shape: "burst", size: 5, around: true },
          save: { save: "wis_save", onSuccess: "negates" },
          applies: [{ condition: "fleeing", duration: "instant", ...(on ? { on } : {}) }],
        };
      });
    accepted(sweeping());
    refused(sweeping(["failure"]), /a weapon an action strikes with or what it calls rolls no save/);
  }
  // ── The number on the sheet, and in the story.
  {
    // The spells the others point at a foe, pointed at whoever casts them.
    const rules = accepted(
      fightDocument((d) => {
        for (const id of ["fright", "fright-3", "drain", "remedy", "slow-me-1"])
          spellOf(d, id).mechanics.targets = "self";
      }),
    );
    const live = (state: RulesetEncounterState, id = "hero") => who(state, id).sheet!.live;
    /** The number their sheet holds it at, or nothing where it does not hold it. */
    const onSheet = (state: RulesetEncounterState, condition: string, definition = rules) => {
      const { build, live: stored } = who(state, "hero").sheet!;
      return readRulesetLive(definition, build, stored).conditions.find((one) => one.id === condition)?.points;
    };
    /** The fight and the sheet say the same. */
    const both = (state: RulesetEncounterState, condition: string, definition = rules) => {
      const said = onSheet(state, condition, definition);
      const held = rulesetCombatConditions(definition, who(state, "hero")).includes(condition);
      assert.equal(held ? rulesetConditionPoints(definition, who(state, "hero"), condition) : undefined, said);
      if (entryOf(state, condition, "hero")) assert.equal(entryOf(state, condition, "hero")!.points, said);
      return said;
    };
    const onSelf = (state: RulesetEncounterState, label: string, definition = rules) =>
      use(state, label, { at: "hero", definition }).state;
    const ending = (state: RulesetEncounterState, definition = rules) => endTurn(state, "hero", definition).state;

    // Walked in with on the sheet: that number is the one the fight reads, counts down, and writes back.
    {
      const state = open(rules, {
        conditions: ["frightened", "slowed"],
        conditionPoints: { frightened: 3, slowed: 2 },
      });
      assert.equal(both(state, "frightened"), 3);
      assert.equal(who(state, "hero").budgets.action, 1);
      const active = rulesetActiveConditions(rules, rules.combat!, who(state, "hero"), state);
      assert.equal(active.find((one) => one.condition === "frightened")!.modifiers![0]!.flat, -3);
      const ended = endTurn(state, "hero");
      assert.deepEqual(eventsOf(ended.events, "frightened"), [{ reason: "lowered", active: true, points: 2 }]);
      assert.equal(both(ended.state, "frightened"), 2);
      const last = ending(ended.state);
      assert.equal(both(last, "frightened"), 1);
      assert.equal(both(ending(last), "frightened"), undefined);
      assert.deepEqual(live(ending(last)), { conditions: ["slowed"], conditionPoints: { slowed: 2 } });
      // A higher one over it, and it is what is left as that runs out.
      const over = ending(onSelf(open(rules, { conditions: ["drained"], conditionPoints: { drained: 1 } }), "drain"));
      assert.equal(both(over, "drained"), 2);
      const under = onSelf(open(rules, { conditions: ["slowed"], conditionPoints: { slowed: 3 } }), "slow me 2 for 1");
      assert.equal(both(under, "slowed"), 3, "a lower one changes nothing");
    }

    // Put on, left, raised, taken over by one beneath, and cured: each is written.
    {
      let state = onSelf(open(rules), "slow me 1");
      assert.equal(both(state, "slowed"), 1);
      state = onSelf(state, "slow me 2 for 1");
      assert.equal(both(state, "slowed"), 2);
      assert.deepEqual(live(state).conditionPoints, { slowed: 2 });
      state = onSelf(state, "slow me 1");
      assert.equal(both(state, "slowed"), 2, "a lower one put on again");
      assert.equal(both(onSelf(state, "remedy"), "slowed"), undefined);
      assert.equal("conditionPoints" in live(onSelf(state, "remedy")), false);
      state = ending(state);
      assert.equal(both(state, "slowed"), 1, "what waited takes over");
      // Off, and on again: where it was is forgotten.
      const again = onSelf(onSelf(onSelf(open(rules), "fright 3"), "remedy"), "fright");
      assert.equal(both(again, "frightened"), 1);
      // Let go of, as its caster concentrates on something else.
      const held = onSelf(onSelf(open(rules), "slow me 1"), "slow me 2 held");
      assert.equal(both(held, "slowed"), 2);
      assert.equal(both(onSelf(held, "weary me"), "slowed"), 1);
    }

    // Where a zone suppresses the spell that raised it, what is left counts, whatever the sheet is at.
    {
      const state = onSelf(open(rules, { conditions: ["slowed"] }), "slow me 2 for 1");
      const hushed = { catalogs: new Set(["spells"]) };
      assert.equal(both(state, "slowed"), 2);
      assert.equal(rulesetConditionPoints(rules, who(state, "hero"), "slowed", hushed), 1);
    }

    // What an aura or the fight itself keeps on is no part of the sheet, and hides nothing the sheet holds.
    {
      const still = accepted(
        fightDocument((d) => void (conditionOf(d, "slowed").value.decreases = { at: "turn-end", by: 1 })),
      );
      const near = open(still, { conditions: ["slowed"], conditionPoints: { slowed: 3 } }, true);
      Object.assign(who(near, "friend"), { side: "party", x: 1 });
      who(near, "friend").tracked.push({ condition: "menacing", rounds: null });
      let state = endTurn(near, "fighter", still).state;
      assert.equal(entryOf(state, "slowed", "hero")?.aura, "friend");
      assert.equal(rulesetConditionPoints(still, who(state, "hero"), "slowed"), 3);
      state = ending(state, still);
      assert.equal(both(state, "slowed", still), 2, "the sheet's own counts down under an aura");
      state = ending(ending(state, still), still);
      assert.equal(onSheet(state, "slowed", still), undefined);
      assert.equal(entryOf(state, "slowed", "hero")?.aura, "friend", "and the aura holds it after");

      const kept = open(rules);
      who(kept, "hero").tracked.push({ condition: "slowed", rounds: null, kept: true });
      // As high as the one kept on, it is on the sheet for as long as it lasts beneath it.
      const same = onSelf(kept, "slow me 1 for 1");
      assert.deepEqual([onSheet(same, "slowed"), onSheet(ending(same), "slowed")], [1, undefined]);
      const raised = onSelf(kept, "slow me 2 for 1");
      assert.equal(both(raised, "slowed"), 2);
      const back = ending(raised);
      assert.equal(entryOf(back, "slowed", "hero")?.kept, true);
      assert.equal(rulesetConditionPoints(rules, who(back, "hero"), "slowed"), 1);
      assert.equal(onSheet(back, "slowed"), undefined);
    }

    // As the fight ends: what counts down goes, and the rest stays at what is left of it.
    {
      let state = onSelf(onSelf(onSelf(open(rules), "fright 3"), "drain"), "slow me 1");
      state = onSelf(state, "slow me 2 for 3");
      for (const id of ["fighter", "friend"]) who(state, id).defeated = true;
      const summed = () => rulesetEncounterSummary(rules, state).party.find((one) => one.id === "hero")!;
      const after = { conditions: ["drained", "slowed"], conditionPoints: { drained: 2, slowed: 1 } };
      const said = () => ({ conditions: [...summed().conditions].sort(), conditionPoints: summed().conditionPoints });
      assert.deepEqual(said(), after);
      liftRulesetFightEffects(rules, state);
      assert.deepEqual(said(), after);
      assert.deepEqual(live(state), { conditions: ["drained", "slowed"], conditionPoints: { drained: 2 } });
      const lines = rulesetCombatRecapLines(rules, rulesetEncounterSummary(rules, state)).join("\n");
      assert.match(lines, /^Still affected: Hero \(Drained 2, Slowed 1\)\./m);
      assert.match(lines, /^Party on .*\(Drained 2, Slowed 1\)/m);
      // The next fight starts where that left it.
      assert.equal(both(open(rules, live(state)), "drained"), 2);
      // One that holds no number says nothing of one.
      const plain = rulesetEncounterSummary(rules, open(rules, { conditions: ["off_guard"] })).party[0]!;
      assert.deepEqual([plain.conditions, "conditionPoints" in plain], [["off_guard"], false]);
    }

    // How long the sheet keeps it goes with the number that counts as the fight ends.
    {
      const at = (points: number, clocks: Record<string, unknown> = {}) => ({
        conditions: ["drained"],
        ...(points > 1 ? { conditionPoints: { drained: points } } : {}),
        ...clocks,
      });
      const days = (count: number) => ({ dayClocks: { drained: count } });
      const worn = { wornFrom: { drained: "ring" } };
      const saved = { daySaves: { drained: { save: "wis_save", difficulty: 12, every: 30, waited: 4 } } };
      const after = (stored: Record<string, unknown>, label: string, turns = 0) => {
        let state = onSelf(open(rules, stored), label);
        for (let turn = 0; turn < turns; turn++) state = ending(state);
        liftRulesetFightEffects(rules, state);
        return live(state);
      };
      // Raised by something with no clock, it has none.
      for (const clocks of [days(1), worn, saved, { ...days(6), dayRests: { drained: 2 } }])
        assert.deepEqual(after(at(1, clocks), "drain"), at(2), JSON.stringify(clocks));
      assert.deepEqual(after(at(1, days(5)), "drain 3 for a day"), at(3, days(1)));
      // What the sheet brought in counts again once a higher one is over, and is as it was.
      for (const clocks of [days(5), worn, saved]) {
        assert.deepEqual(after(at(2, clocks), "drain 3 for 1"), at(2, clocks), "over with the fight");
        assert.deepEqual(after(at(2, clocks), "drain 3 for 1", 1), at(2, clocks), "over before it");
        assert.deepEqual(after(at(3, clocks), "drain"), at(3, clocks), "a lower one changes nothing");
      }
      // Of two at one number, the longer.
      assert.deepEqual(after(at(2, days(5)), "drain"), at(2));
      assert.deepEqual(after(at(2), "drain 2 for a day"), at(2));
      assert.deepEqual(after(at(2, days(5)), "drain 2 for a day"), at(2, days(5)));
      assert.deepEqual(after(at(2, worn), "drain 2 for a day"), at(2, worn));
      // Read first by whole resting days, then by days: 2 days that each count as 7 end on the first resting day
      // as 1 does, and last longer when nobody rests.
      const restful = { ...days(2), dayRests: { drained: 7 } };
      assert.deepEqual(after(at(2, restful), "drain 2 for a day"), at(2, restful));
      {
        const resting = accepted(
          fightDocument((d) => {
            spellOf(d, "drain-2-for-a-day").mechanics.applies[0].lastsDays = { dice: "1d4", restingCounts: 7 };
          }),
        );
        const lifted = (stored: Record<string, unknown>) => {
          const state = use(open(resting, stored), "drain 2 for a day", {
            at: "hero",
            definition: resting,
            faces: [4],
          }).state;
          liftRulesetFightEffects(resting, state);
          return live(state);
        };
        const spell = at(2, { ...days(4), dayRests: { drained: 7 } });
        assert.deepEqual(lifted(at(2, days(1))), spell, "one resting day each, and 4 days beat 1");
        assert.deepEqual(lifted(at(2, days(2))), at(2, days(2)), "2 resting days beat 1, though 4 days beat 2");
      }
    }

    // A check outside a fight: the same penalties, named with the number, and of one kind only the worst.
    {
      const outside = accepted(
        fightDocument((d) => {
          conditionOf(d, "off_guard").modifiers = [{ to: "checks", flat: -2, kind: "status" }];
        }),
      );
      const changed = (conditionPoints?: Record<string, number>) =>
        rulesetCheckEffects(
          rulesetCheckSources(outside, rulesetSheetBuildSchema.parse({ abilities: {}, fields: {} }), {
            conditions: ["off_guard", "frightened"],
            ...(conditionPoints ? { conditionPoints } : {}),
          }),
          { type: "skill", id: "arcana", label: "Arcana" },
        ).modifiers.map((one) => [one.from, one.modifier.flat]);
      assert.deepEqual(changed({ frightened: 3 }), [["Frightened 3", -3]]);
      assert.deepEqual(changed({ frightened: 1 }), [["Off guard", -2]]);
      assert.deepEqual(changed(), [["Off guard", -2]], "a sheet saved with no number holds it at 1");
    }

    // An item used in the story: the higher number stays, its days with it.
    {
      const ruled = accepted(
        fightDocument((d) => {
          d.items = { categories: [{ id: "gear", label: "Gear" }] };
          const tonic = (id: string, applies: Record<string, unknown>) => ({
            id,
            label: id,
            item: {
              category: "gear",
              stack: 1,
              use: { kind: "buff", budget: "action", targets: "self", applies: [applies] },
            },
          });
          d.catalogs.push({
            id: "gear",
            label: "Gear",
            holds: "items",
            entries: [
              tonic("drains", { condition: "drained", value: 2, duration: "instant" }),
              tonic("drains-by-level", { condition: "drained", value: { field: "level" }, duration: "instant" }),
              tonic("drains-for-a-day", { condition: "drained", duration: "until-dispelled", lastsDays: { const: 1 } }),
              tonic("drains-three", { condition: "drained", value: 3, duration: "instant" }),
              tonic("drains-two-for-a-day", {
                condition: "drained",
                value: 2,
                duration: "until-dispelled",
                lastsDays: { const: 1 },
              }),
              {
                id: "poisons",
                label: "poisons",
                item: {
                  category: "gear",
                  stack: 1,
                  use: {
                    kind: "attack",
                    budget: "action",
                    targets: "self",
                    amount: { flat: 1 },
                    applies: [
                      { condition: "drained", value: 2, duration: "until-dispelled", lastsDays: { const: 1 } },
                      { condition: "off_guard", duration: "until-dispelled", lastsDays: { const: 1 } },
                    ],
                  },
                },
              },
              tonic("guards", { condition: "off_guard", duration: "instant" }),
              tonic("drains-for-none", {
                condition: "drained",
                value: 2,
                duration: "until-dispelled",
                lastsDays: { dice: "1d4-4" },
              }),
              tonic("guards-for-none", {
                condition: "off_guard",
                duration: "until-dispelled",
                lastsDays: { dice: "1d4-4" },
              }),
              tonic("guards-for-a-day", {
                condition: "off_guard",
                duration: "until-dispelled",
                lastsDays: { const: 1 },
              }),
            ],
          });
        }),
      );
      const book = rulesetItemBook(ruled, { gear: ruled.catalogs!.find((one) => one.id === "gear")!.entries! });
      const drink = (item: string, stored: Record<string, unknown> = {}, faces: number[] = []) => {
        const used = useRulesetItemOutsideFight({
          definition: ruled,
          itemOf: book.itemOf,
          stacks: [{ id: "s", name: item, quantity: 1, item: `gear/${item}` }] as never,
          stackId: "s",
          user: {
            name: "Hero",
            build: rulesetSheetBuildSchema.parse({ abilities: {}, fields: { level: 3, hp_max: 80 } }),
            live: stored,
          },
          roll: dice(...faces),
        });
        assert.ok(used.ok, JSON.stringify(used));
        return [used.live, used.said.parts.map((part) => part.label)];
      };
      const drained = (points?: number) => ({
        conditions: ["drained"],
        ...(points ? { conditionPoints: { drained: points } } : {}),
      });
      assert.deepEqual(drink("drains"), [drained(2), ["Drained 2"]]);
      assert.deepEqual(drink("drains", drained(1)), [drained(2), ["Drained 2"]]);
      assert.deepEqual(drink("drains", drained(4)), [drained(4), ["Drained 4"]]);
      assert.deepEqual(drink("drains-by-level"), [drained(3), ["Drained 3"]]);
      assert.deepEqual(drink("drains-for-a-day"), [{ ...drained(), dayClocks: { drained: 1 } }, ["Drained 1"]]);
      assert.deepEqual(drink("drains-for-a-day", drained(2)), [drained(2), ["Drained 2"]], "no clock of a lower one");
      // A higher number lasts as long as what raised it; of two at one number, the longer stays.
      const days = (count: number) => ({ dayClocks: { drained: count } });
      const worn = { wornFrom: { drained: "ring" } };
      const saved = { daySaves: { drained: { save: "wis_save", difficulty: 12, every: 30 } } };
      for (const clocks of [days(1), worn, saved, { ...days(6), dayRests: { drained: 2 } }])
        assert.deepEqual(drink("drains-three", { ...drained(), ...clocks })[0], drained(3), JSON.stringify(clocks));
      assert.deepEqual(drink("drains-two-for-a-day", { ...drained(), ...worn })[0], { ...drained(2), ...days(1) });
      assert.deepEqual(drink("drains-two-for-a-day", drained(2))[0], drained(2));
      assert.deepEqual(drink("drains-two-for-a-day", { ...drained(2), ...days(9) })[0], { ...drained(2), ...days(9) });
      assert.deepEqual(drink("drains-two-for-a-day", { ...drained(2), ...worn })[0], { ...drained(2), ...worn });
      // Read first by whole resting days, then by days: 2 days that each count as 7 end on the first resting day
      // as 1 does, and last longer when nobody rests.
      const restful = { ...drained(2), ...days(2), dayRests: { drained: 7 } };
      assert.deepEqual(drink("drains-two-for-a-day", restful)[0], restful);
      // Rolled for no days, it keeps the clock it has, as one that holds no number does.
      assert.deepEqual(drink("drains-for-none", { ...drained(2), ...days(3) }, [1])[0], { ...drained(2), ...days(3) });
      const weekly = { ...drained(2), ...days(14), dayRests: { drained: 7 } };
      assert.deepEqual(drink("drains-two-for-a-day", weekly)[0], weekly, "2 resting days beat 1");
      assert.deepEqual(drink("drains", { ...drained(2), ...days(9) })[0], drained(2));
      assert.deepEqual(drink("drains", { ...drained(3), ...days(9) })[0], { ...drained(3), ...days(9) });
      assert.deepEqual(drink("guards"), [{ conditions: ["off_guard"] }, ["Off guard"]]);
      // What harms its user goes by the same rule, where one that holds no number has no clock.
      const poisoned = (stored: Record<string, unknown>) => {
        const { pools: _harm, ...left } = drink("poisons", stored)[0] as Record<string, unknown>;
        return left;
      };
      const both = { ...drained(2), conditions: ["drained", "off_guard"] };
      assert.deepEqual(poisoned({ ...drained(), ...worn }), { ...both, ...days(1) });
      assert.deepEqual(poisoned({ ...drained(2), ...days(9) }), { ...both, ...days(9) });
      // One that holds no number takes its last clock, as it always has.
      const guarded = (count: number) => ({ conditions: ["off_guard"], dayClocks: { off_guard: count } });
      assert.deepEqual(drink("guards-for-a-day", guarded(9))[0], guarded(1));
      assert.deepEqual(drink("guards", guarded(9))[0], guarded(9));
      assert.deepEqual(drink("guards-for-none", guarded(3), [1])[0], guarded(3));
    }

    // A number from the Game Master that is no number is refused, and the reply read again refuses it still.
    {
      const card = {
        name: "Hero",
        build: rulesetSheetBuildSchema.parse({ abilities: {}, fields: { level: 3, hp_max: 80 } }),
      };
      const context = { definition: rules, cards: [card], playerName: "Hero", live: {} };
      // One that reads as a number once its control character is cleaned out of the record is refused too.
      for (const value of ["oops", "2\u0001"]) {
        const first = applySheetCommandTags(
          `Fear. [sheet: who="Hero" op="condition" condition="Frightened" state="on" value="${value}"]`,
          context,
        );
        assert.deepEqual([first.outcomes[0]?.ok, first.changed], [false, false], value);
        const again = applySheetCommandTags(first.content, context);
        assert.deepEqual([again.outcomes[0]?.ok, again.changed], [false, false], again.content);
      }
    }

    // The Game Master is told of the number, and of the conditions that hold one, only where some do.
    {
      const { buildGmFormatReminder } = await import("../../../../packages/server/src/services/game/gm-prompts.js");
      const told = (ruleset: Rules) =>
        buildGmFormatReminder({ hasSceneModel: true, ruleset, rulesetSheetBlocks: ["Hero"] } as never)
          .split("\n")
          .filter((line) => line.includes('op="condition"'));
      const plain = '- [sheet: who="Name" op="condition" condition="Condition" state="on|off"]';
      assert.deepEqual(told(accepted(doc())), [plain]);
      const [line, ...more] = told(rules);
      assert.deepEqual(more, []);
      assert.ok(line!.startsWith(plain), line);
      assert.match(line!, /value="2"/);
      assert.match(line!, /Frightened \(up to 4\)/);
      assert.doesNotMatch(line!, /Off guard/);
    }

    // A member who is a creature with no sheet keeps the number it came in holding.
    {
      const { rulesetFightLiveStates } =
        await import("../../../../packages/server/src/services/game/ruleset-combat-director.service.js");
      const [bestiary] = rules.catalogs!;
      const state = createRulesetEncounter({
        definition: rules,
        bestiary: { [bestiary!.id]: bestiary!.entries! },
        seed: 1,
        roller: () => 10,
        combatants: [
          {
            id: "hound",
            name: "Hound",
            side: "party",
            creature: { catalogId: bestiary!.id, entryId: bestiary!.entries![0]!.id },
            live: { conditions: ["drained", "off_guard"], conditionPoints: { drained: 3 } },
          },
          { id: "fighter", name: "Fighter", side: "enemy", block: block() },
        ],
      } as any);
      assert.equal(points(state, "drained", "hound"), 3);
      const saved = rulesetFightLiveStates({ encounter: state } as never).hound!;
      assert.deepEqual([saved.conditions, saved.conditionPoints], [["drained", "off_guard"], { drained: 3 }]);
    }
  }

  // ── What opponents make of a number.
  {
    const { createCombatDirector } =
      await import("../../../../packages/server/src/services/game/combat-director.service.js");
    const { directedRulesetView, pickRulesetChoice, rankRulesetChoices, rulesetEffectWorth, syncRulesetCombatants } =
      await import("../../../../packages/server/src/services/game/ruleset-combat-director.service.js");
    type Action = NonNullable<ReturnType<typeof who>["actions"]>[number];
    const held = (condition: string, at: number) =>
      open(rules, { conditions: [condition], conditionPoints: { [condition]: at } });
    /** Something the fighter does at a range, with nothing of its own but what it puts on. */
    const act = (state: RulesetEncounterState, applies: unknown[], extra: Record<string, unknown> = {}) =>
      ({
        ...structuredClone(who(state).actions.find((one) => one.id === "cow")!),
        id: "scare",
        label: "Scare",
        range: { normal: 100 },
        applies,
        ...extra,
      }) as Action;
    const worth = (state: RulesetEncounterState, applies: unknown[], extra?: Record<string, unknown>, at = "hero") =>
      rulesetEffectWorth(rules, rules.combat!, state, who(state), act(state, applies, extra), who(state, at))!;
    const put = (condition: string, value: number, extra: Record<string, unknown> = {}) => ({
      condition,
      value,
      duration: "instant",
      ...extra,
    });

    // Worth what it raises: more for a higher number, less where some of it is held, and nothing for as
    // much or less, whatever is listed first.
    for (const condition of ["frightened", "slowed", "clumsy"]) {
      const none = [1, 2, 3].map((value) => worth(open(), [put(condition, value)]));
      assert.ok(none[0]! > 0 && none[1]! > none[0]! && none[2]! > none[1]!, `${condition}: ${none}`);
      const one = [1, 2, 3].map((value) => worth(held(condition, 1), [put(condition, value)]));
      assert.ok(one[0] === 0 && one[1]! > 0 && one[2]! > one[1]! && one[2]! < none[2]!, `${condition}: ${one}`);
      assert.deepEqual(
        [1, 2].map((value) => worth(held(condition, 2), [put(condition, value)])),
        [0, 0],
      );
      for (const list of [
        [put(condition, 1), put(condition, 3)],
        [put(condition, 3), put(condition, 1)],
      ])
        assert.equal(worth(open(), list), none[2], `${condition} twice in one list is its higher number`);
    }
    // A condition beside it that holds no number is not put on again either.
    assert.equal(
      worth(held("frightened", 2), [put("frightened", 2), { condition: "off_guard", duration: "instant" }]),
      worth(open(), [{ condition: "off_guard", duration: "instant" }]),
    );

    // A second change of a kind they hold already adds only what it is larger by, where the held one
    // reaches whatever the new one does.
    {
      const like = (condition: string, changes: Record<string, unknown>[], value = true) => ({
        condition,
        ...(value ? { value: { max: 4 } } : {}),
        modifiers: changes.map((one) => ({ kind: "status", ...one })),
      });
      const own = { to: "attacks", perValue: -1 };
      const added = [
        like("sickened", (rules.combat!.conditions!.find((one) => one.condition === "frightened") as any).modifiers),
        like("shaky", [own]),
        like("shaky_too", [own]),
        like("shaky_far", [{ ...own, blow: "ranged" }]),
        like("shaky_more", [{ ...own, perValue: -2 }]),
        like("shaky_else", [{ ...own, kind: "circumstance" }]),
        like("steadied", [{ to: "attacks", flat: 3 }], false),
        like("rattled_by_2", [{ to: "attacks", flat: -2 }], false),
        like("rattled_by_4", [{ to: "attacks", flat: -4 }], false),
        like("soft", [{ to: "saves", perValue: -1 }]),
        like("soft_will", [{ to: "saves", perValue: -1, saves: ["wis_save"] }]),
        like("soft_too", [{ to: "saves", perValue: -1 }]),
        like("soft_will_too", [{ to: "saves", perValue: -1, saves: ["wis_save"] }]),
      ];
      const kinds = accepted(
        fightDocument((d) => {
          for (const one of added) {
            d.sheet.live.conditions.push({ id: one.condition, label: one.condition });
            d.combat.conditions.push(one);
          }
        }),
      );
      const on = (holds: Record<string, number>, condition: string, value?: number, at = "hero") => {
        const state = open(kinds);
        for (const [id, points] of Object.entries(holds))
          who(state, at).tracked.push({ condition: id, rounds: null, ...(points ? { points } : {}) });
        const applies = [{ condition, duration: "instant", ...(value ? { value } : {}) }];
        return rulesetEffectWorth(kinds, kinds.combat!, state, who(state), act(state, applies), who(state, at))!;
      };
      const near = (one: number, other: number, what: string) =>
        assert.ok(Math.abs(one - other) < 1e-9, `${what}: ${one}, ${other}`);
      assert.ok(on({}, "sickened", 2) > 0);
      assert.equal(on({ frightened: 2 }, "sickened", 2), 0, "as much as the fear takes already");
      assert.equal(on({ frightened: 3 }, "sickened", 2), 0);
      assert.ok(
        on({ frightened: 2 }, "frightened", 3) > on({ frightened: 2 }, "sickened", 2),
        "raising the fear is better",
      );
      near(
        on({ frightened: 2 }, "sickened", 3),
        on({ sickened: 2 }, "sickened", 3),
        "one more than the fear is a raise of one",
      );
      // Its own number and another's: the higher of the two is what it adds to.
      near(on({ shaky: 1, shaky_too: 2 }, "shaky", 3), on({ shaky: 2 }, "shaky", 3), "over what is held beside it");
      near(on({ shaky: 2, shaky_too: 1 }, "shaky", 3), on({ shaky: 2 }, "shaky", 3), "and over its own");
      // A narrower one held hides nothing; a broader one hides a narrower.
      assert.equal(on({ shaky_far: 4 }, "shaky", 2), on({}, "shaky", 2));
      assert.equal(on({ shaky: 4 }, "shaky_far", 2), 0);
      assert.equal(on({ soft_will: 4 }, "soft", 2), on({}, "soft", 2));
      assert.equal(on({ soft: 4 }, "soft_will", 2), 0);
      assert.equal(on({ soft_will_too: 4 }, "soft_will", 2), 0);
      assert.equal(on({ soft_too: 4 }, "soft", 2), 0);
      // Another kind, and the other way, compete with nothing.
      assert.equal(on({ shaky_else: 4 }, "shaky", 2), on({}, "shaky", 2));
      assert.equal(on({ steadied: 0 }, "shaky", 2), on({}, "shaky", 2));
      // Twice as much for each point leaves some over an equal number, and a plain change adds its share.
      near(on({ shaky: 2 }, "shaky_more", 2), on({ shaky: 1 }, "shaky", 2), "2 over the 2 held: a raise of one");
      near(on({ rattled_by_2: 0 }, "rattled_by_4"), on({}, "rattled_by_4") / 2, "half of it");
      assert.equal(on({ rattled_by_4: 0 }, "rattled_by_2"), 0);
      // The same for what helps a friend.
      assert.ok(on({}, "steadied", undefined, "friend") > 0);
    }

    // The fear spell by its four results: each as likely as the faces that bring it, and worth what that
    // result puts on, never all of them at once.
    {
      const state = open();
      const save = { save: "wis_save", difficulty: 14, onSuccess: "negates" };
      const own = who(state, "hero").saves.wis_save ?? 0;
      const faces = [0, 0, 0, 0];
      for (let face = 1; face <= 20; face++) {
        const margin = face + own - 14;
        faces[margin >= 10 ? 0 : margin >= 0 ? 1 : margin >= -9 ? 2 : 3]!++;
      }
      const results = rulesetSaveResults(rules, state, who(state), act(state, fear(), { save }), who(state, "hero"));
      assert.deepEqual(
        bands.map((band) =>
          Math.round(20 * results.filter((one) => one.band?.id === band.id).reduce((sum, one) => sum + one.chance, 0)),
        ),
        faces,
      );
      const [, made, failed, worst] = [
        0,
        worth(state, [put("frightened", 1)]),
        worth(state, [put("frightened", 2)]),
        worth(state, [put("frightened", 3), { condition: "fleeing", duration: { rounds: 1 } }]),
      ];
      const expected = (faces[1]! * made + faces[2]! * failed + faces[3]! * worst) / 20;
      assert.ok(Math.abs(worth(state, fear(), { save }) - expected) < 1e-9);
      // The menu's chance to fail is the chance of the two results that are failures.
      who(state).actions.push(act(state, fear(), { save }));
      assert.equal(
        rulesetSaveFailChances(rules, state, "fighter", "scare", ["hero"]).hero,
        (faces[2]! + faces[3]!) / 20,
      );
      // At frightened 1 a success is worth nothing more, and the rest less.
      const scared = held("frightened", 1);
      assert.ok(worth(scared, fear(), { save }) < expected && worth(scared, fear(), { save }) > 0);
      assert.equal(worth(held("frightened", 4), fear().slice(0, 3), { save }), 0);

      // Sure to make it, what a success puts on is still worth something; without it, nothing.
      const sure = open();
      who(sure, "hero").saves.wis_save = 40;
      assert.ok(worth(sure, fear(), { save }) === 0, "a critical success every time");
      who(sure, "hero").saves.wis_save = 15;
      assert.ok(worth(sure, fear(), { save }) > 0);
      assert.equal(worth(sure, fear().slice(1), { save }) < worth(sure, fear(), { save }), true);
      // One who turns a failure into a success lands on the plain one, and one of their side lets it in.
      const boss = open();
      Object.assign(who(boss, "friend"), {
        side: "party",
        block: { ...who(boss, "friend").block, legendaryResistance: 1 },
      });
      const spared = rulesetSaveResults(rules, boss, who(boss), act(boss, fear(), { save }), who(boss, "friend"));
      assert.ok(
        spared.every((one) => one.saved) && Math.abs(spared.reduce((sum, one) => sum + one.chance, 0) - 1) < 1e-9,
      );
      const let_in = rulesetSaveResults(
        rules,
        state,
        who(state),
        act(state, fear(), { save: { ...save, alliesMayFail: true } }),
        who(state, "friend"),
      );
      assert.deepEqual(let_in, [{ saved: false, chance: 1 }]);
      // What helps a save against what is aimed at its holder alone counts on one aimed at them, not over an area.
      {
        const turning = accepted(
          fightDocument((d) => {
            d.sheet.live.conditions.push({ id: "turning", label: "Turning" });
            d.combat.conditions.push({
              condition: "turning",
              modifiers: [{ to: "saves", flat: 30, against: { alone: true } }],
            });
          }),
        );
        const shielded = open(turning, { conditions: ["turning"] });
        const made = (extra: Record<string, unknown>) =>
          rulesetSaveResults(
            turning,
            shielded,
            who(shielded),
            act(shielded, fear(), { save, ...extra }),
            who(shielded, "hero"),
          )
            .filter((one) => one.saved)
            .reduce((sum, one) => sum + one.chance, 0);
        assert.ok(Math.abs(made({}) - 1) < 1e-9);
        assert.ok(made({ area: { shape: "burst", size: 10 } }) < 0.9, "over an area");
      }
      // With no results named, the weighing is the plain one: as likely as the save is to fail.
      const plain = [put("frightened", 2)];
      const lands = (14 - 1 - own) / 20;
      assert.ok(Math.abs(worth(state, plain, { save }) - worth(state, plain) * lands) < 1e-9);
    }

    // Repeats of one condition are weighed as the fight puts them on: one its target is not what it narrows itself
    // to counts for nothing and hides no other; one that lasts the action alone is not counted down over turns;
    // and the one a linked condition goes with is whichever raises the number, wherever the list names it.
    {
      const beast = { targetIs: { types: ["beast"] } };
      const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a}, ${b}`);
      close(
        worth(open(), [put("frightened", 1), put("frightened", 3, beast)]),
        worth(open(), [put("frightened", 1)]),
        "the 3 is for beasts only",
      );
      assert.ok(
        worth(open(), [put("frightened", 3, { duration: "this-action" })]) < worth(open(), [put("frightened", 3)]),
        "for the action alone",
      );
      const linked = { condition: "off_guard", duration: "instant", endsWith: "frightened" };
      close(
        worth(held("frightened", 2), [put("frightened", 1), put("frightened", 3), linked]),
        worth(held("frightened", 2), [put("frightened", 3), put("frightened", 1), linked]),
        "listed in either order",
      );
    }

    // Entered again while it holds, it is no waste where one of its list's entries raises the number, whatever the
    // others do.
    {
      const riled = accepted(
        fightDocument((d) => {
          d.sheet.live.conditions.push({ id: "raging", label: "Raging" });
          d.combat.conditions.push({
            condition: "raging",
            value: { max: 4 },
            endsIdle: true,
            modifiers: [{ to: "attacks", perValue: 1 }],
          });
        }),
      );
      const offered = (values: number[]) => {
        const state = open(riled);
        const fighter = who(state);
        fighter.actions.push({
          ...structuredClone(fighter.actions.find((one) => one.id === "cow")!),
          id: "rage",
          label: "Rage",
          targets: { side: "self", count: 1 },
          applies: values.map((value) => ({ condition: "raging", value, duration: { rounds: 10 } })),
        } as Action);
        fighter.tracked.push({ condition: "raging", rounds: 9, points: 2, source: "fighter" });
        fighter.stirred = true as never;
        state.turn = state.order.indexOf("fighter");
        fighter.budgets.action = 3;
        const unit = (id: string, side: string) => ({
          id,
          name: id,
          side,
          hp: 80,
          maxHp: 80,
          attack: 8,
          defense: 6,
          speed: 6,
          level: 5,
          skills: [],
        });
        const director = createCombatDirector({
          id: "fight",
          anchor: "anchor",
          style: "ruleset",
          party: [unit("hero", "player")],
          enemies: [unit("fighter", "enemy"), unit("friend", "enemy")],
          gm: false,
          difficulty: "normal",
          seed: 3,
        } as never);
        return rankRulesetChoices(riled, director, state, "fighter", 400).some(
          (one) => one.candidate.action.option.id === "rage",
        );
      };
      assert.deepEqual([offered([1]), offered([3]), offered([1, 3])], [false, true, true]);
    }

    // Which it picks: a weak blow over frightened 1 on somebody at frightened 2, and not the other way round.
    {
      const pick = (state: RulesetEncounterState) => {
        const fighter = who(state);
        fighter.actions = [
          act(state, [put("frightened", 1)]),
          { ...structuredClone(fighter.actions.find((one) => one.id === "bow")!), range: { normal: 100 } },
        ];
        state.combatants = state.combatants.filter((one) => one.id !== "friend");
        state.order = state.order.filter((id) => id !== "friend");
        state.turn = state.order.indexOf("fighter");
        const unit = (id: string, side: string) => ({
          id,
          name: id,
          side,
          hp: 80,
          maxHp: 80,
          attack: 8,
          defense: 6,
          speed: 6,
          level: 5,
          skills: [],
          aiHints: { proficiency: "master", temperament: "disciplined" },
        });
        const director = createCombatDirector({
          id: "fight",
          anchor: "anchor",
          style: "ruleset",
          party: [unit("hero", "player")],
          enemies: [unit("fighter", "enemy")],
          gm: false,
          difficulty: "normal",
          seed: 3,
        } as never);
        return pickRulesetChoice(rules, director, state, "fighter")?.option.id;
      };
      assert.equal(pick(open()), "scare");
      assert.equal(pick(held("frightened", 2)), "bow");
    }

    // A held spell is let go for another at the worth of what it raises above what else holds them.
    {
      const unit = (id: string, side: string) => ({
        id,
        name: id,
        side,
        hp: 80,
        maxHp: 80,
        attack: 8,
        defense: 6,
        speed: 6,
        level: 5,
        skills: [],
        aiHints: { proficiency: "master", temperament: "disciplined" },
      });
      const score = (holds: boolean) => {
        const state = holds ? use(open(), "slow 2 held").state : open();
        // Somebody else's slowed 3 over it.
        const beneath = entryOf(state, "slowed");
        who(state).tracked = [
          { condition: "slowed", rounds: null, points: 3, source: "other", ...(beneath ? { beneath: [beneath] } : {}) },
        ];
        state.turn = state.order.indexOf("hero");
        who(state, "hero").budgets.action = 3;
        const director = createCombatDirector({
          id: "fight",
          anchor: "anchor",
          style: "ruleset",
          party: [unit("hero", "player")],
          enemies: [unit("fighter", "enemy"), unit("friend", "enemy")],
          gm: false,
          difficulty: "normal",
          seed: 3,
        } as never);
        const menu = rulesetCombatOptions(rules, state, "hero").filter((one) => one.label === "slow 1 held");
        const ranked = rankRulesetChoices(rules, director, state, "hero", 50, menu);
        return ranked.find((one) => one.candidate.targetId === "friend")!.score;
      };
      assert.equal(score(true), score(false), "a lower number beneath another is nothing to keep");
    }

    // A guard that raises a defense for each point of it: worth what it adds over what is held, and a
    // creature that has one is read as one that turns blows aside.
    {
      const guarded = accepted(
        fightDocument((d) => {
          d.sheet.live.conditions.push({ id: "bracing", label: "Bracing" });
          d.combat.conditions.push({
            condition: "bracing",
            value: { max: 4 },
            modifiers: [{ to: "defense", perValue: 1, kind: "circumstance" }],
          });
        }),
      );
      const deflects = (value: number, stored: Record<string, unknown> = {}) => {
        const state = open(guarded, stored);
        who(state, "hero").actions.push({
          ...act(state, [{ condition: "bracing", value, duration: { rounds: 1 }, endsAfter: "attacked" }]),
          id: "parry",
          budget: "reaction",
          reaction: { on: "hit" },
          targets: { side: "self", count: 1 },
        } as any);
        const { defense } = rulesetDefenseAgainst(guarded, guarded.combat!, state, who(state, "hero"), who(state));
        // A hit by one, so a defense two higher turns it aside.
        const struck = use(state, "Bow", { by: "fighter", at: "hero", faces: [defense + 1 - 9], definition: guarded });
        assert.ok(struck.state.window, "the hit is held for an answer");
        return rulesetAnswerDeflects(guarded, struck.state, who(struck.state, "hero"), "parry");
      };
      const at = (points: number) => ({ conditions: ["bracing"], conditionPoints: { bracing: points } });
      assert.equal(deflects(2), true);
      assert.equal(deflects(1), false);
      assert.equal(deflects(3, at(1)), true, "it adds the two it raises");
      assert.equal(deflects(2, at(1)), false, "one more is not enough");
      assert.equal(deflects(2, at(2)), null, "and no more than is held changes no defense");
      const state = open(guarded);
      const role = (definition: Rules) => rulesetCombatantRole(who(state), definition);
      who(state).actions = [
        { ...who(state).actions.find((one) => one.id === "sword")! },
        { ...act(state, [put("bracing", 2)]), reaction: { on: "hit" } } as Action,
      ];
      assert.equal(role(guarded), "bulwark");
    }

    // What the screen and the Game Master are told somebody holds carries the number apart from its name.
    {
      const state = held("frightened", 2);
      who(state, "friend").tracked.push({ condition: "off_guard", rounds: 3 });
      const unit = (id: string) => ({ id, name: id, hp: 1, maxHp: 1 });
      const director = {
        style: "ruleset",
        party: [unit("hero")],
        enemies: [unit("fighter"), unit("friend")],
        round: 1,
        rulesetFight: { encounter: state, controllers: {}, bosses: [], events: [], adjustments: [] },
      } as any;
      const shown = (id: string) =>
        directedRulesetView(rules, director)!
          .combatants.find((one) => one.id === id)!
          .conditions.map(({ id: condition, label, points: number, rounds }) => [condition, label, number, rounds]);
      assert.deepEqual(shown("hero"), [["frightened", "Frightened", 2, undefined]]);
      assert.deepEqual(shown("friend"), [["off_guard", "Off guard", undefined, 3]]);
      syncRulesetCombatants(rules, director);
      assert.deepEqual(
        director.party[0].statusEffects.map((one: { name: string }) => one.name),
        ["Frightened 2"],
      );
    }
  }

  // ── The number on the screen.
  {
    const clientRequire = createRequire(new URL("../../../../packages/client/package.json", import.meta.url));
    const React = clientRequire("react");
    // The Node regression host compiles JSX in classic mode; the client uses the automatic runtime.
    Object.assign(globalThis, { React });
    const { createElement } = React;
    const { renderToStaticMarkup } = clientRequire("react-dom/server");
    const { I18nextProvider } = await import("../../../../packages/client/node_modules/react-i18next/dist/es/index.js");
    const { QueryClient, QueryClientProvider } =
      await import("../../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
    const i18n = clientRequire("i18next").createInstance();
    await i18n.init({
      lng: "en",
      interpolation: { escapeValue: false },
      resources: {
        en: {
          translation: JSON.parse(
            readFileSync(
              new URL("../../../../packages/client/src/localization/locales/en.json", import.meta.url),
              "utf8",
            ),
          ),
        },
      },
      keySeparator: false,
    });
    const t = i18n.t as any;
    const { directedRulesetView } =
      await import("../../../../packages/server/src/services/game/ruleset-combat-director.service.js");
    const { rulesetCombatEventLine, rulesetCombatNames } =
      await import("../../../../packages/client/src/lib/ruleset-combat-log.js");
    const { rulesetBoardCells, rulesetCellSentences } =
      await import("../../../../packages/client/src/lib/ruleset-combat-board.js");
    const { GameRulesetSheet } = await import("../../../../packages/client/src/components/game/GameRulesetSheet.js");
    const { RulesetCombatStatus } =
      await import("../../../../packages/client/src/components/game/RulesetCombatStatus.js");
    const { RulesetTurnOrder } = await import("../../../../packages/client/src/components/game/RulesetTurnOrder.js");
    const viewOf = (encounter: RulesetEncounterState) =>
      directedRulesetView(rules, {
        style: "ruleset",
        rulesetFight: { encounter, controllers: {}, bosses: [], events: [], adjustments: [] },
      } as any)!;
    const html = (component: unknown) =>
      renderToStaticMarkup(
        createElement(
          QueryClientProvider,
          { client: new QueryClient() },
          createElement(I18nextProvider, { i18n }, component),
        ),
      ) as string;
    const plain = (markup: string) => markup.replace(/<[^>]*>/g, "|").replace(/\|+/g, "|");
    const line = (
      step: { state: RulesetEncounterState; events: RulesetCombatEvent[] },
      type: string,
      condition?: string,
    ) =>
      step.events
        .filter((one) => one.type === type && (!condition || ("condition" in one && one.condition === condition)))
        .map((one) => rulesetCombatEventLine(one as any, rulesetCombatNames(rules, viewOf(step.state), t), t));

    // The log, off what a fight says as each of these happens.
    const said = (step: Parameters<typeof line>[0], condition = "frightened") => line(step, "condition", condition);
    const two = use(open(), "fright 2");
    assert.deepEqual(said(two), ["Fighter gains Frightened 2."]);
    assert.deepEqual(said(use(two.state, "fright 3")), ["Fighter gains Frightened 3."], "a higher one");
    assert.deepEqual(said(use(two.state, "fright 1")), ["Fighter already has Frightened 2, so nothing changes."]);
    assert.deepEqual(said(endTurn(two.state)), ["Fighter's Frightened falls to 1."]);
    assert.deepEqual(said(endTurn(endTurn(two.state).state)), ["Frightened runs out on Fighter."]);
    assert.deepEqual(
      said(use(cast(open(), "slow 2 for 1"), "slow 1 for 6"), "slowed"),
      ["Fighter gains Slowed 1 as well. It counts once Slowed 2 is over."],
      "a lower one that outlasts it is not said to be what they are at",
    );
    assert.deepEqual(
      said(use(cast(open(), "slow 1 for 4 of my turns"), "slow 1 until saved twice", { faces: [2] }), "slowed"),
      ["Fighter gains Slowed 1 again. It lasts until both are over."],
      "nor is one at the same number said to count after it",
    );
    assert.deepEqual(said(use(open(), "off guard"), "off_guard"), ["Fighter gains Off guard."]);
    assert.deepEqual(said(use(open(rules, {}, true), "menace", { at: "friend" }), "slowed"), [
      "Fighter is now Slowed 1, from an aura nearby.",
    ]);
    // A roll and a defense name the number beside what it did to them.
    {
      const scared = cast(open(), "fright 2");
      const swing = line(use(scared, "Sword", { by: "fighter", at: "hero", faces: [14] }), "attack")[0]!;
      assert.match(swing, /14 \+ 9 - 2 \(Frightened 2\) = 21/);
      const back = use(scared, "burst", { faces: [10] });
      assert.match(line(back, "save")[0]!, /\(Frightened 2\)/);
      const ours = structuredClone(scared);
      who(ours, "friend").side = "party";
      const struck = use(ours, "Sword", { by: "friend", at: "fighter", faces: [10] });
      assert.match(line(struck, "attack")[0]!, /from 18: - 2 \(Frightened 2\)/);
    }

    // Wherever a fighter's conditions are listed: its number, its rounds, and both.
    {
      const state = open(rules, { conditions: ["frightened"], conditionPoints: { frightened: 2 } }, true);
      who(state).tracked.push({ condition: "slowed", rounds: 3, points: 2 }, { condition: "off_guard", rounds: 4 });
      const view = viewOf(state);
      const listed = {
        status: plain(html(createElement(RulesetCombatStatus, { definition: rules, view }))),
        "turn order": ["hero", "fighter"]
          .map((selectedId) =>
            plain(
              html(
                createElement(RulesetTurnOrder, {
                  definition: rules,
                  view,
                  units: [],
                  selectedId,
                  onSelect: () => {},
                  onControl: () => {},
                  locked: false,
                }),
              ),
            ),
          )
          .join(),
        "a square": rulesetBoardCells(view as any, { stage: "list" } as any)
          .flatMap((cell) => rulesetCellSentences(cell, view as any, t))
          .join(" ")
          .replace(/ rounds?\)/g, ")"),
      };
      for (const [where, shown] of Object.entries(listed))
        for (const name of ["Frightened 2", "Slowed 2 (3)", "Off guard (4)"])
          assert.ok(shown.includes(name), `${where} says ${name}: ${shown}`);
    }

    // What somebody holds that changes damage is named with its number in both lists of their details.
    {
      const sore = accepted(
        fightDocument((d) => {
          d.sheet.live.conditions.push({ id: "weakened", label: "Weakened" });
          d.combat.conditions.push({
            condition: "weakened",
            value: { max: 4 },
            modifiers: [{ to: "damage", perValue: -1, kind: "status" }],
          });
        }),
      );
      const state = open(sore);
      who(state).tracked.push({ condition: "weakened", rounds: null, points: 2 });
      const view = directedRulesetView(sore, {
        style: "ruleset",
        rulesetFight: { encounter: state, controllers: {}, bosses: [], events: [], adjustments: [] },
      } as any)!;
      const props = { definition: sore, view, units: [], onSelect: () => {}, onControl: () => {}, locked: false };
      assert.match(html(createElement(RulesetTurnOrder, { ...props, selectedId: "fighter" })), />Weakened 2\.</);
      assert.match(plain(html(createElement(RulesetCombatStatus, { definition: sore, view }))), /Weakened 2:/);
    }

    // The sheet: a chip with its number, lowered and raised by a button each, and 0 taking it off.
    {
      const build = rulesetSheetBuildSchema.parse({ abilities: {}, fields: { level: 3, hp_max: 80 } });
      const sheet = (live: Record<string, unknown>, props: Record<string, unknown> = {}) =>
        html(
          createElement(GameRulesetSheet, {
            definition: rules,
            cardName: "Hero",
            envelope: { build },
            live,
            readOnly: false,
            onEnvelopeSave: () => {},
            onLiveChange: () => {},
            ...props,
          }),
        );
      const at = (points: number) => ({
        conditions: ["frightened", "off_guard"],
        conditionPoints: { frightened: points },
      });
      const button = (markup: string, label: string) =>
        [...markup.matchAll(/<button[^>]*>/g)].map(([one]) => one).find((one) => one.includes(`aria-label="${label}"`));
      const middle = sheet(at(2));
      assert.match(plain(middle), /Frightened 2/);
      assert.ok(button(middle, "Lower Frightened 2 for Hero"));
      assert.ok(button(middle, "Raise Frightened 2 for Hero"));
      assert.doesNotMatch(button(middle, "Raise Frightened 2 for Hero")!, /disabled=""/);
      assert.match(button(sheet(at(4)), "Raise Frightened 4 for Hero")!, /disabled=""/, "at its most");
      assert.doesNotMatch(button(sheet(at(1)), "Lower Frightened 1 for Hero")!, /disabled=""/, "1 goes down to none");
      // One with no number is the chip it was, and nothing is offered on a sheet nobody may change.
      assert.ok(button(middle, "Take Off guard off Hero") && !button(middle, "Raise Off guard for Hero"));
      const read = sheet(at(2), { readOnly: true });
      assert.match(plain(read), /Frightened 2/);
      assert.equal([...read.matchAll(/(Lower|Raise|Take) Frightened/g)].length, 0);
    }

    // A card says what each result of the save puts on, at which number.
    {
      const { catalogMechanicsLabels, formatCatalogMechanics } =
        await import("../../../../packages/client/src/lib/ruleset-catalog.js");
      const { rulesetItemEffectLines, rulesetItemUseLine } =
        await import("../../../../packages/client/src/components/game/RulesetItemPicker.js");
      const results = "Success: Frightened 1; Failure: Frightened 2; Critical failure: Frightened 3, Fleeing";
      const spell = (mechanics: Record<string, unknown>) =>
        formatCatalogMechanics(mechanics as any, catalogMechanicsLabels(rules, { units: undefined } as any), t);
      const fears = spell({ kind: "debuff", save: { save: "wis_save", onSuccess: "negates" }, applies: fear() });
      assert.ok(fears.includes(results), fears);
      assert.doesNotMatch(fears, /nothing on a success/, "a success puts something on");
      assert.match(
        spell({ kind: "debuff", applies: [{ condition: "slowed", value: 2, duration: "instant" }] }),
        /Slowed 2/,
      );
      // One that names no number and no result reads as it did.
      const was = spell({
        kind: "debuff",
        save: { save: "wis_save", onSuccess: "negates" },
        applies: [{ condition: "off_guard", duration: "instant" }],
      });
      assert.match(was, /nothing on a success/);
      assert.doesNotMatch(was, /Off guard/);

      const wand = (use: Record<string, unknown>) =>
        rulesetItemFacts(rules, { category: "gear", use: { kind: "debuff", budget: "action", ...use } } as any);
      const save = { save: "wis_save", onSuccess: "negates", difficulty: { const: 15 } };
      const scares = wand({ save, applies: fear() });
      assert.ok(rulesetItemUseLine(scares, t).includes(results), rulesetItemUseLine(scares, t));
      assert.doesNotMatch(rulesetItemUseLine(scares, t), /negates/);
      assert.ok(rulesetItemUseText(scares.use!).includes(results), rulesetItemUseText(scares.use!));
      assert.doesNotMatch(rulesetItemUseText(scares.use!), /negates/);
      assert.match(
        rulesetItemUseLine(wand({ applies: [{ condition: "drained", value: 2, duration: "instant" }] }), t),
        /Drained 2/,
      );
      // Damage a success avoids is still said to be avoided, beside what that success puts on.
      const hurts = { amount: { flat: 8 }, save, applies: fear() };
      const bolt = spell({ kind: "attack", ...hurts, save: { save: "wis_save", onSuccess: "negates" } });
      assert.match(bolt, /no damage on a success/);
      assert.ok(bolt.includes(results), bolt);
      const rod = wand({ ...hurts, kind: "attack" });
      for (const text of [rulesetItemUseLine(rod, t), rulesetItemUseText(rod.use!)]) {
        assert.match(text, /avoids the damage/);
        assert.ok(text.includes(results), text);
      }
      assert.doesNotMatch(rulesetItemUseLine(scares, t) + rulesetItemUseText(scares.use!) + fears, /damage/);
      const guards = wand({ save, applies: [{ condition: "off_guard", duration: "instant" }] });
      assert.match(rulesetItemUseLine(guards, t), /negates it.*Off guard/);
      assert.deepEqual(guards.use!.applies, ["Off guard"]);
      assert.equal("puts" in guards.use!, false);
      // Each condition's name is in the ruleset's own translation, one with no number or result included.
      const unready = wand({ save, applies: [{ condition: "off_guard", duration: "instant" }, ...fear()] });
      const translated = rulesetItemEffectLines(unready, t, ((english: string) =>
        english === "Off guard" ? "Unready" : english) as never).join("\n");
      // What names no result goes on a failed save once others name theirs, and says so; with none named it
      // reads as it is.
      assert.match(translated, /On a failed save: Unready; Success: Frightened 1/);
      const mixed = spell({
        kind: "debuff",
        save: { save: "wis_save", onSuccess: "negates" },
        applies: [{ condition: "off_guard", duration: "instant" }, ...fear()],
      });
      assert.ok(mixed.includes(`On a failed save: Off guard; ${results}`), mixed);
      assert.doesNotMatch(
        rulesetItemUseLine(wand({ applies: [{ condition: "drained", value: 2, duration: "instant" }] }), t),
        /failed save/,
      );
    }
  }
} finally {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  rmSync(dataDir, { recursive: true, force: true });
}

console.log("combat condition values: parse checks, the 1.860 gate, the number in a fight, kinds and results passed");
