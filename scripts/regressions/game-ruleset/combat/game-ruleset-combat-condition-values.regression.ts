/**
 * The keys for a combat condition that holds a number, and for modifiers of one kind that do not add up
 * (Capability API 1.857): `value` on a combat condition, `perValue` on a modifier or a condition's
 * budget, `kind` on a modifier, and `value` (a whole number) and `on` (the result bands that put it on)
 * on a condition an action applies.
 *
 * What is pinned here for the parse and the package gate:
 *   - The two JSON blocks of the design (frightened and slowed with a value, a Fear that puts on
 *     something different for each result of the save) parse; so does a value with no countdown, an
 *     `applies.value` read off a sheet as before, and a `kind` on a condition, a level and an item.
 *   - Each wrong use is refused with a message that says what to write.
 *   - A package that ships any key declares 1.857, whether the key is in the ruleset, a catalog file or
 *     an item file; an author's own id or map key called `kind`, `on` or `value`, a band's `on` and a
 *     readied `on` are not read as the new keys.
 *   - A ruleset without the keys parses as before.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  eachRulesetConditionValue857,
  parseRulesetCatalogFile,
  parseRulesetDefinition,
  rulesetAppliedValueRef,
  rulesetCatalogEntryIssues,
} from "../../../../packages/shared/src/index.js";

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

  // The 2e Remaster rules' four degrees.
  const bands = [
    { id: "critical_success", label: "Critical success", atLeast: 10, success: true, critical: true },
    { id: "success", label: "Success", atLeast: 0, success: true },
    { id: "failure", label: "Failure", atLeast: -9 },
    { id: "critical_failure", label: "Critical failure", critical: true },
  ];
  // The design's two blocks.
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

  // Accepted: both blocks of the design.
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

  // Refused: a value of a holder that has none to read.
  const perValueOnA = (to: string, extra: Record<string, unknown>) => (d: Record<string, any>) => {
    conditionOf(d, "blinded").modifiers = [{ to, perValue: -1, ...extra }];
  };
  refused(valued(perValueOnA("attacks", {})), /perValue.*value/i);
  refused(
    valued((d) => void (conditionOf(d, "frightened").modifiers[0].flat = -1)),
    /perValue.*flat|flat.*perValue/i,
  );
  for (const [what, extra] of [
    ["dice", { dice: "1d4" }],
    ["times", { times: 2 }],
    ["mode", { mode: "disadvantage" }],
  ] as const) {
    refused(
      valued((d) => void Object.assign(conditionOf(d, "frightened").modifiers[0], extra)),
      /perValue/i,
    );
    void what;
  }
  refused(
    valued((d) => {
      conditionOf(d, "frightened").modifiers[0] = { to: "defense", perValue: -1, atLeast: 10 };
    }),
    /perValue/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").modifiers[0].perValue = 0)),
    /perValue.*0|0.*perValue/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").modifiers[0].perValue = 101)),
    /perValue/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").modifiers[0].perValue = -1.5)),
    /perValue/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "slowed").budgets = [{ budget: "action", perValue: -1, flat: -1 }])),
    /exactly one|flat.*perValue|perValue.*flat/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "slowed").budgets = [{ budget: "action" }])),
    /flat|perValue/i,
  );
  refused(
    valued((d) => void delete conditionOf(d, "slowed").value),
    /perValue.*value|value.*perValue/i,
  );
  refused(
    valued((d) => {
      delete conditionOf(d, "frightened").value;
    }),
    /perValue.*value|value.*perValue/i,
  );
  // A level and an item have no value of their own.
  refused(
    valued((d) => void (d.combat.levels[0].modifiers = [{ to: "checks", perValue: -1 }])),
    /perValue.*(level|value)|(level|value).*perValue/i,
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
    /perValue.*(item|value)|(item|value).*perValue/i,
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
    ["nothing", { flat: undefined, perValue: undefined, to: "attacks", mode: "advantage" }],
  ] as const) {
    refused(
      valued((d) => {
        conditionOf(d, "blinded").modifiers = [JSON.parse(JSON.stringify({ kind: "status", ...extra }))];
      }),
      /kind/i,
    );
    void what;
  }
  refused(
    valued((d) => void (conditionOf(d, "frightened").modifiers[0].kind = "")),
    /kind/i,
  );

  // Refused: a value that cannot be counted.
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.max = 0)),
    /max|value/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.max = 101)),
    /max|value/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.max = 2.5)),
    /max|value/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.decreases.by = 0)),
    /by|decreases/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.decreases.by = 5)),
    /by.*max|decreases/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.decreases.at = "turn-middle")),
    /at|decreases/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").value.extra = true)),
    /extra|unrecognized/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").stacks = 2)),
    /value.*stacks|stacks.*value/i,
  );
  refused(
    valued((d) => void (conditionOf(d, "frightened").oneAtATime = "fear")),
    /value.*oneAtATime|oneAtATime.*value/i,
  );

  // Refused: what an action puts on.
  const putOn = (entry: Record<string, unknown>) => (d: Record<string, any>) => {
    wailing(d).applies = [{ condition: "frightened", duration: "instant", ...entry }];
  };
  refused(valued(putOn({ value: 0 })), /value/i);
  refused(valued(putOn({ value: -1 })), /value/i);
  refused(valued(putOn({ value: 101 })), /value/i);
  refused(valued(putOn({ value: 1.5 })), /value/i);
  refused(valued(putOn({ value: 5 })), /value.*(most|max)|(most|max).*value/i);
  refused(valued(putOn({ value: 1, condition: "blinded" })), /value/i);
  refused(valued(putOn({ on: [] })), /on/i);
  refused(valued(putOn({ on: ["success", "success"] })), /once|unique|on/i);
  refused(valued(putOn({ on: Array.from({ length: 9 }, (_, i) => `band${i}`) })), /on/i);
  refused(valued(putOn({ on: ["glancing"] })), /glancing/);
  refused(
    valued((d) => {
      delete d.combat.attackRoll.outcomes;
      Object.assign(d.combat.attackRoll, { naturals: { max: "critical", min: "miss" } });
      putOn({ on: ["success"] })(d);
    }),
    /on.*outcomes|outcomes.*on/i,
  );
  refused(
    valued((d) => {
      Object.assign(claw(d), { applies: [{ condition: "frightened", on: ["success"], duration: "instant" }] });
    }),
    /on.*save|save.*on/i,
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
  // Two entries for one condition may not name the same band.
  refused(
    valued((d) => {
      wailing(d).applies = [
        { condition: "frightened", value: 1, on: ["success", "failure"], duration: "instant" },
        { condition: "frightened", value: 2, on: ["failure"], duration: "instant" },
      ];
    }),
    /failure/,
  );
  // And a condition applied twice with one entry lacking `on` is as it was before the keys.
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
      fileIssues([{ condition: "frightened", value: 9, duration: "instant" }]).some((one) => /value/i.test(one)),
    );
    assert.ok(
      fileIssues([{ condition: "frightened", on: ["glancing"], duration: "instant" }]).some((one) =>
        /glancing/.test(one),
      ),
    );
    assert.ok(fileIssues([{ condition: "blinded", value: 1, duration: "instant" }]).some((one) => /value/i.test(one)));
  }

  // A ruleset without the keys parses as before: not one of them is written in the example.
  assert.doesNotMatch(baseText, /perValue|"kind": "status"/);

  // ── The package gate: Capability API 1.857.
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
    assert.match(gate(856, document) ?? "", /capabilityApi 1\.857/, `${what} is gated`);
    assert.doesNotMatch(gate(857, document) ?? "", /1\.857/, `${what} installs at 1.857`);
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
  for (const [what, entry] of fileCarriers) {
    const files = new Map([["catalogs/extra.json", { schemaVersion: 1, catalog: "extra", entries: [entry] }]]);
    assert.match(gate(856, doc(), files) ?? "", /capabilityApi 1\.857/, `${what} in a file is gated`);
    assert.doesNotMatch(gate(857, doc(), files) ?? "", /1\.857/, `${what} in a file installs at 1.857`);
  }
  // Written inline in a catalog of the ruleset itself.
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
    assert.match(gate(856, document) ?? "", /capabilityApi 1\.857/, "an inline item's kind is gated");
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
    assert.doesNotMatch(gate(856, doc(edit)) ?? "", /1\.857/, `${what} is not gated`);
  }
  // The walker reads by position, so these are not carriers either.
  const found = (document: unknown) => {
    const paths: string[] = [];
    eachRulesetConditionValue857(document, (path) => paths.push(path.join(".")));
    return paths;
  };
  assert.deepEqual(found(doc()), []);
  assert.deepEqual(found(valued()).filter((one) => /^combat\.conditions\.\d+\.value$/.test(one)).length, 2);
} finally {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  rmSync(dataDir, { recursive: true, force: true });
}

console.log("combat condition values: parse checks and the 1.857 gate passed");
