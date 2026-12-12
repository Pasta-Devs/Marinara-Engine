/**
 * An attack-vs-defense fight that reads the ruleset's own outcome bands (Capability API 1.855):
 * `combat.attackRoll.outcomes: "resolution"`, `onSuccess: "basic"` on a save, and
 * `combat.attackRoll.critical: "double-total"`.
 *
 * What is pinned here (the parse and the package gate):
 *   - Four margin bands, a single die with no natural results and no critical range are accepted.
 *   - Reading the bands is refused without `resolution.outcomes`, with outcomes read by total, with two
 *     dice, with a natural result, or beside a `criticalFrom`, each with a message naming the path.
 *   - `onSuccess: "basic"` is accepted on an action's save and a clause's save only under the switch.
 *   - `critical: "double-total"` parses without the switch.
 *   - A definition without the new keys parses as before.
 *   - A packaged ruleset that uses any of the three declares 1.855; one without them installs as before.
 *   - Only a save object is a basic save: an enum value labelled "basic", value labels or a borrowed
 *     catalog's value map holding both keys, parse and install as before.
 *
 * And the fight (#10557's worked rolls, dice fixed):
 *   - An attack lands in the band its margin over the defense reads, a natural 20 one band better and
 *     a natural 1 one band worse; a critical success is a critical hit, a success a hit, anything
 *     else a miss, and the attack event names the band.
 *   - Rolled twice, the natural is the kept die's.
 *   - What changes the outcome after the roll (Adamantine, a blow from beside one held still) still
 *     does, and the band named is the one that outcome is, or none where the ruleset has no band for it.
 *   - The hit-chance estimate counts the bands, the natural shift included, and rolled twice weighs each
 *     face by how often it is kept, so bands that do not rise with the margin are counted right.
 *   - `critical: "double-total"` doubles each damaged part's own total (dice and flat), riders too, and
 *     leaves a clause that exists only on a critical as it rolled; the other rules are as they were.
 *   - A save reads the bands too (#10559's worked rolls), and the save event names its band. A basic
 *     save takes nothing on a critical success, half on a success, all on a failure and double on a
 *     critical failure, on the action's save and on a clause's own; evasion takes nothing on any
 *     success and half on any failure; a Legendary Resistance's success is a plain one.
 *   - The save odds count success bands. Without the switch every save and its damage are as before.
 *   - A natural already in the best or worst band stays there, on an attack and on a save.
 *   - A basic save parses on a spell's save and a weapon clause's save, and is refused without the switch.
 *   - Bands declared without the switch change nothing: attacks and saves are as before.
 *   - The combat log names the band, then the result (": a hit", ": saved"), and reads as before without one;
 *     the board's log colours the band as it colours "a hit".
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  applyRulesetCombatChoice,
  createRulesetEncounter,
  parseRulesetDefinition,
  rulesetCatalogEntryIssues,
  rulesetCombatant,
  rulesetHitChance,
  rulesetHitChances,
  rulesetSaveFailChances,
  rulesetWindowOptions,
  type RulesetCombatAction,
  type RulesetCombatEvent,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetStatBlock,
} from "../../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-ruleset-combat-degrees-"));
const previousDataDir = process.env.DATA_DIR;
process.env.DATA_DIR = dataDir;

try {
  const [
    { getCapabilityPackageInstallIssue },
    { rulesetCombatEventLine, rulesetCombatNames },
    { rulesetRichLogLines },
  ] = await Promise.all([
    import("../../../../packages/server/src/services/capability-packages/package-manager.service.js"),
    import("../../../../packages/client/src/lib/ruleset-combat-log.js"),
    import("../../../../packages/client/src/lib/ruleset-combat-log-rich.js"),
  ]);
  /** The word the board's log colours on one event's line: the good or bad piece, if any. */
  const toned = (rules: RulesetDefinition, state: RulesetEncounterState, event: RulesetCombatEvent) =>
    rulesetRichLogLines(
      rules,
      {
        round: 1,
        combatants: state.combatants.map((one) => ({ id: one.id, name: one.name, side: one.side })),
        events: [{ seq: 1, event }],
      } as never,
      t,
    )[0]
      ?.pieces.filter((piece) => piece.kind === "good" || piece.kind === "bad")
      .map((piece) => [piece.kind, piece.text.trim()]);
  const english = JSON.parse(
    readFileSync(
      fileURLToPath(new URL("../../../../packages/client/src/localization/locales/en.json", import.meta.url)),
      "utf8",
    ),
  ) as Record<string, string>;
  const t = ((key: string, params: Record<string, unknown> = {}) =>
    (english[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(params[name] ?? ""))) as never;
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
  // The 2e Remaster rules' four degrees: 10 or more over is a critical success, 10 or more under a
  // critical failure.
  const bands = [
    { id: "crit_success", label: "Critical success", atLeast: 10, success: true, critical: true },
    { id: "success", label: "Success", atLeast: 0, success: true },
    { id: "failure", label: "Failure", atLeast: -9 },
    { id: "crit_failure", label: "Critical failure", critical: true },
  ];
  /** The example, reading its bands: four margin bands and an attack roll with no natural results. */
  const banded = (edit?: (doc: Record<string, any>) => void) =>
    doc((document) => {
      document.resolution.outcomes = { by: "margin", tiers: structuredClone(bands) };
      Object.assign(document.combat.attackRoll, { naturals: { max: "none", min: "none" }, outcomes: "resolution" });
      edit?.(document);
    });
  const refused = (document: unknown, pattern: RegExp) => {
    const issues = issuesOf(document);
    assert.ok(
      issues.some((issue) => pattern.test(issue)),
      `expected ${pattern}, got: ${issues.join(" | ") || "no issue"}`,
    );
  };

  // Unchanged: the example as it is, and none of the new keys, parses cleanly.
  assert.deepEqual(issuesOf(doc()), []);

  // Accepted: four margin bands.
  const accepted = parseRulesetDefinition(banded());
  assert.ok(accepted.ok, accepted.ok ? "" : accepted.issues.join("; "));
  assert.equal(accepted.definition.combat?.attackRoll?.outcomes, "resolution");
  assert.equal(accepted.definition.resolution.outcomes?.tiers.length, 4);
  // Outcomes declared by the default measure count as margin.
  assert.deepEqual(
    issuesOf(
      banded((document) => {
        delete document.resolution.outcomes.by;
      }),
    ),
    [],
  );

  // Refused: what the bands need.
  refused(
    banded((document) => {
      delete document.resolution.outcomes;
    }),
    /combat\.attackRoll\.outcomes: .*needs resolution\.outcomes read by "margin"/,
  );
  refused(
    banded((document) => {
      document.resolution.outcomes.by = "total";
      for (const tier of document.resolution.outcomes.tiers) if (tier.atLeast !== undefined) tier.atLeast += 20;
    }),
    /combat\.attackRoll\.outcomes: .*read by "margin"/,
  );
  // A pool has no margin over a d20: the same bands on another kind of resolution are refused.
  refused(
    banded((document) => {
      const { kind: _kind, dice: _dice, advantage: _advantage, naturals: _naturals, ...math } = document.resolution;
      document.resolution = {
        ...math,
        kind: "dice-pool",
        target: { default: 6, min: 2, max: 10 },
        difficultyLadder: math.difficultyLadder.map(({ dc, ...rung }: { dc: number }) => ({ ...rung, successes: 1 })),
      };
    }),
    /combat\.attackRoll\.outcomes: .*"dice-sum" resolution/,
  );
  refused(
    banded((document) => {
      document.combat.attackRoll.dice = { count: 2, sides: 10 };
    }),
    /combat\.attackRoll\.outcomes: .*single attack die/,
  );
  refused(
    banded((document) => {
      document.combat.attackRoll.naturals = { max: "critical", min: "none" };
    }),
    /combat\.attackRoll\.outcomes: .*naturals "none" and "none"/,
  );
  refused(
    banded((document) => {
      document.combat.attackRoll.naturals = { max: "none", min: "miss" };
    }),
    /combat\.attackRoll\.outcomes: .*naturals "none" and "none"/,
  );
  refused(
    banded((document) => {
      document.combat.attackRoll.criticalFrom = { const: 19 };
    }),
    /combat\.attackRoll\.outcomes: .*critical range/,
  );

  // A basic save: on an action's save and a clause's save, only with the switch.
  const basicSaves = (document: Record<string, any>) => {
    const creature = document.catalogs[0].entries;
    creature[1].creature.actions[1].save.onSuccess = "basic";
    creature[2].creature.actions[0].damage.plus[0].save.onSuccess = "basic";
  };
  const basic = parseRulesetDefinition(banded(basicSaves));
  assert.ok(basic.ok, basic.ok ? "" : basic.issues.join("; "));
  const basicIssues = issuesOf(doc(basicSaves));
  assert.equal(basicIssues.length, 2, basicIssues.join(" | "));
  for (const issue of basicIssues) {
    assert.match(
      issue,
      /catalogs\.0\.entries\.\d\.creature\.actions\.\d\..*onSuccess: A basic save .*outcomes "resolution"/,
    );
  }

  // Only a save is a basic save: an enum whose value "onSuccess" is labelled "basic" is no save at all,
  // and parses without the switch.
  const labelled = (document: Record<string, any>) => {
    document.sheet.fields.push({
      id: "tactic",
      label: "Tactic",
      type: "enum",
      values: ["onSuccess"],
      valueLabels: { onSuccess: "basic" },
      section: "combat",
    });
  };
  assert.deepEqual(issuesOf(doc(labelled)), [], "a value label reading basic is not a basic save");
  // Nor is a free-data map that holds both keys: value labels for "save" and "onSuccess", and a
  // borrowed catalog's value map for a field whose values are "onSuccess" and "save".
  const labelledBoth = (document: Record<string, any>) => {
    document.sheet.fields.push({
      id: "stance",
      label: "Stance",
      type: "enum",
      values: ["save", "onSuccess"],
      valueLabels: { save: "Save", onSuccess: "basic" },
      section: "combat",
    });
  };
  assert.deepEqual(issuesOf(doc(labelledBoth)), [], "value labels for save and onSuccess are not a basic save");
  const borrowedValues = (document: Record<string, any>) => {
    document.catalogs.push({
      id: "borrowed",
      label: "Borrowed",
      holds: "creatures",
      from: {
        ruleset: "5e-2014",
        catalog: "creatures",
        sheet: { values: { mode: { onSuccess: "basic", save: "other" }, save: { onSuccess: "basic", save: "x" } } },
      },
    });
  };
  assert.deepEqual(issuesOf(doc(borrowedValues)), [], "a borrowed catalog's value map is not a basic save");
  // A basic save in a catalog: a spell's own save, and the save on a clause of a weapon's attack.
  {
    const spells = { id: "spells", label: "Spells", feeds: ["spells"], entries: [] } as never;
    const spell = {
      id: "fireball",
      label: "Fireball",
      rows: [{ list: "spells", values: { name: "Fireball", level: 3 } }],
      mechanics: {
        kind: "attack",
        amount: { dice: "8d6" },
        damageType: "fire",
        save: { save: "dex_save", onSuccess: "basic" },
      },
    } as never;
    const entryIssues = (definition: RulesetDefinition) =>
      rulesetCatalogEntryIssues(definition, spells, [spell]).map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      );
    const switchedOn = parseRulesetDefinition(banded());
    const switchedOff = parseRulesetDefinition(doc());
    assert.ok(switchedOn.ok && switchedOff.ok);
    assert.deepEqual(entryIssues(switchedOn.definition), [], "a spell's basic save parses under the switch");
    const spellIssues = entryIssues(switchedOff.definition);
    assert.equal(spellIssues.length, 1, spellIssues.join(" | "));
    assert.match(spellIssues[0]!, /mechanics\.save\.onSuccess: A basic save .*outcomes "resolution"/);

    const sword = (document: Record<string, any>) => {
      document.items = {
        categories: [{ id: "gear", label: "Gear" }],
        slots: [{ id: "hand", label: "Hand", count: 2 }],
      };
      document.catalogs.push({
        id: "kit",
        label: "Kit",
        holds: "items",
        entries: [
          {
            id: "flame-tongue",
            label: "Flame Tongue",
            item: {
              category: "gear",
              slots: { hand: 1 },
              attack: {
                budget: "action",
                toHit: { bonus: 5 },
                damage: {
                  dice: "1d8",
                  bonus: 2,
                  type: "slashing",
                },
                plus: [{ dice: "2d6", type: "fire", save: { save: "dex_save", difficulty: 12, onSuccess: "basic" } }],
              },
            },
          },
        ],
      });
    };
    const itemOn = parseRulesetDefinition(banded(sword));
    assert.ok(itemOn.ok, itemOn.ok ? "" : itemOn.issues.join("; "));
    const itemOff = issuesOf(doc(sword));
    assert.equal(itemOff.length, 1, itemOff.join(" | "));
    assert.match(itemOff[0]!, /catalogs\.2\.entries\.0\.item\.attack\.plus\.0\.save\.onSuccess: A basic save/);
  }

  // A critical that doubles the whole blow needs no switch.
  const doubled = parseRulesetDefinition(
    doc((document) => {
      document.combat.attackRoll.critical = "double-total";
    }),
  );
  assert.ok(doubled.ok, doubled.ok ? "" : doubled.issues.join("; "));
  assert.equal(doubled.definition.combat?.attackRoll?.critical, "double-total");

  // The package gate: Capability API 1.855.
  const manifest = (minor: number) => ({
    schemaVersion: 2,
    capabilityApi: { major: 1, minor },
    builtAgainst: { engineVersion: "2.4.6", engineCommit: "0".repeat(40) },
    id: "combat-degrees",
    name: "Combat degrees",
    version: "0.1.0",
    description: "A packaged ruleset whose fights read its outcome bands.",
    engine: { min: "2.4.6", maxExclusive: "4.0.0" },
    kind: ["ruleset"],
    entrypoints: {},
    contributions: { assets: { paths: ["ruleset.json"] } },
    files: [{ path: "ruleset.json", sha256: "0".repeat(64), bytes: 10 }],
    permissions: [],
    restartRequired: false,
  });
  const gate = (minor: number, document: unknown) => getCapabilityPackageInstallIssue(manifest(minor) as any, document);
  for (const [what, document] of [
    ["outcomes", banded()],
    ["double-total", doc((d) => void (d.combat.attackRoll.critical = "double-total"))],
    ["basic", banded(basicSaves)],
  ] as const) {
    assert.match(gate(854, document) ?? "", /capabilityApi 1\.855/, `${what} is gated`);
    assert.equal(gate(855, document), null, `${what} installs at 1.855`);
  }
  assert.doesNotMatch(gate(854, doc()) ?? "", /1\.855/, "a ruleset without the new keys is not gated");
  assert.doesNotMatch(gate(854, doc(labelled)) ?? "", /1\.855/, "a value label reading basic is not gated");
  assert.doesNotMatch(gate(854, doc(labelledBoth)) ?? "", /1\.855/, "value labels for both keys are not gated");
  assert.doesNotMatch(gate(854, doc(borrowedValues)) ?? "", /1\.855/, "a borrowed catalog's value map is not gated");

  // ── The fight: #10557's worked rolls ──
  {
    // The bands shift on a natural, as the 2e Remaster rules' do; `shifts: false` reads them without.
    const definitionOf = (shifts = true) => {
      const result = parseRulesetDefinition(
        banded((document) => {
          if (shifts) document.resolution.outcomes.naturals = "shift";
          document.sheet.live.conditions.push(
            { id: "adamantine", label: "Adamantine" },
            { id: "held_still", label: "Held Still" },
          );
          document.combat.conditions.push(
            { condition: "adamantine", effects: ["criticals-against-normal"] },
            { condition: "held_still", effects: ["attacks-from-adjacent-critical"] },
          );
        }),
      );
      assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
      return result.definition as RulesetDefinition;
    };
    const definition = definitionOf();
    const parry = {
      id: "parry",
      name: "Parry",
      budget: "reaction",
      self: true,
      reaction: { on: "hit" },
      applies: [{ condition: "parrying", duration: { rounds: 1 }, endsAfter: "attacked" }],
    };
    const block = (toHit: number, defense: number, parries = false): RulesetStatBlock =>
      ({
        health: 200,
        defense,
        initiativeModifier: 0,
        speed: 30,
        actions: [
          { id: "stab", name: "Stab", budget: "action", toHit, reach: 5, damage: { count: 1, sides: 6, flat: 0 } },
          ...(parries ? [parry] : []),
        ],
      }) as unknown as RulesetStatBlock;
    const fight = (
      toHit: number,
      defense: number,
      knight: string[] = [],
      ogre: string[] = [],
      rules = definition,
      parries = false,
    ) => {
      const state = createRulesetEncounter({
        definition: rules,
        seed: 1,
        roller: () => 10,
        combatants: [
          { id: "ogre", name: "Ogre", side: "enemy", block: block(toHit, 10) },
          { id: "knight", name: "Knight", side: "party", block: block(0, defense, parries) },
        ],
        board: {
          grid: { width: 5, height: 3, tiles: Array.from({ length: 3 }, () => Array(5).fill("plains")) } as never,
          placements: { ogre: { x: 1, y: 1 }, knight: { x: 2, y: 1 } },
        },
      });
      state.order = ["ogre", "knight"];
      state.turn = 0;
      for (const condition of knight) rulesetCombatant(state, "knight")!.tracked.push({ condition, rounds: null });
      for (const condition of ogre) rulesetCombatant(state, "ogre")!.tracked.push({ condition, rounds: null });
      return state;
    };
    // The d20s come off `faces` in order; every other die shows 4.
    const strike = (state: RulesetEncounterState, ...faces: number[]) => strikeIn(definition, state, ...faces);
    const strikeIn = (rules: RulesetDefinition, state: RulesetEncounterState, ...faces: number[]) => {
      const step = applyRulesetCombatChoice(
        rules,
        state,
        { actorId: "ogre", optionId: "stab", targetIds: ["knight"] },
        (sides) => (sides === 20 ? faces.shift()! : 4),
      );
      const attack = step.events.find(
        (one): one is Extract<RulesetCombatEvent, { type: "attack" }> => one.type === "attack",
      );
      assert.ok(attack, "the ogre attacked");
      return attack;
    };
    const reads = (toHit: number, defense: number, d20: number) => {
      const attack = strike(fight(toHit, defense), d20);
      return [attack.total, attack.outcome, attack.band];
    };

    // A fighter with +9 to hit.
    assert.deepEqual(reads(9, 18, 9), [18, "hit", "Success"], "meets the AC");
    assert.deepEqual(reads(9, 18, 8), [17, "miss", "Failure"], "one short");
    assert.deepEqual(reads(9, 18, 19), [28, "critical", "Critical success"], "a 28 against AC 18 is a critical hit");
    assert.deepEqual(reads(9, 30, 20), [29, "hit", "Success"], "a natural 20 one short is a hit");
    assert.deepEqual(
      reads(9, 30, 11),
      [20, "miss", "Critical failure"],
      "ten short: a critical miss, played as a miss",
    );
    assert.deepEqual(reads(9, 8, 1), [10, "miss", "Failure"], "a natural 1 that would hit is a miss");
    // A monster with +20 against AC 10 rolls a natural 1: a critical hit by number, a hit one step worse.
    assert.deepEqual(reads(20, 10, 1), [21, "hit", "Success"], "a natural 1 on a critical is a hit");

    // Bands that do not shift on a natural leave a natural 20 one short where it was.
    const plain = definitionOf(false);
    const unshifted = strikeIn(plain, fight(9, 30, [], [], plain), 20);
    assert.deepEqual([unshifted.outcome, unshifted.band], ["miss", "Failure"], "no shift without naturals: shift");

    // Rolled twice, the natural is the kept die's.
    const helped = strike(fight(9, 30, ["blinded"]), 1, 20);
    assert.deepEqual([helped.mode, helped.kept, helped.outcome, helped.band], ["advantage", 20, "hit", "Success"]);
    const hindered = strike(fight(9, 18, [], ["poisoned"]), 20, 9);
    assert.deepEqual(
      [hindered.mode, hindered.kept, hindered.outcome, hindered.band],
      ["disadvantage", 9, "hit", "Success"],
      "the dropped natural 20 moves nothing",
    );

    // What changes the outcome after the roll still does, and the band says what it became.
    const armored = strike(fight(9, 18, ["adamantine"]), 19);
    assert.deepEqual([armored.outcome, armored.band], ["hit", "Success"], "adamantine takes the critical");
    const still = strike(fight(9, 18, ["held_still"]), 9);
    assert.deepEqual([still.outcome, still.band], ["critical", "Critical success"], "a blow from beside one held");
    // A table with no plain success band: Adamantine leaves a hit no band names, so the event names none
    // and the log says a plain hit, never the critical band it was read in.
    {
      const sparse = parseRulesetDefinition(
        banded((document) => {
          document.resolution.outcomes.tiers = [
            { id: "crit_success", label: "Critical success", atLeast: 10, success: true, critical: true },
            { id: "failure", label: "Failure" },
          ];
          document.sheet.live.conditions.push({ id: "adamantine", label: "Adamantine" });
          document.combat.conditions.push({ condition: "adamantine", effects: ["criticals-against-normal"] });
        }),
      );
      assert.ok(sparse.ok, sparse.ok ? "" : sparse.issues.join("; "));
      const sparseRules = sparse.definition as RulesetDefinition;
      const downgraded = strikeIn(sparseRules, fight(9, 18, ["adamantine"], [], sparseRules), 19);
      assert.deepEqual([downgraded.outcome, downgraded.band], ["hit", undefined], "no band names the hit it became");
    }

    // Held while the one it hit parries (+2), the band is read again against the new defense.
    const parried = (d20: number) => {
      const state = fight(9, 18, [], [], definition, true);
      const held = applyRulesetCombatChoice(
        definition,
        state,
        { actorId: "ogre", optionId: "stab", targetIds: ["knight"] },
        (sides) => (sides === 20 ? d20 : 4),
      );
      const parry = rulesetWindowOptions(definition, held.state, "knight").find((one) => one.label === "Parry");
      assert.ok(parry, "the knight may parry");
      const step = applyRulesetCombatChoice(
        definition,
        held.state,
        { actorId: "knight", optionId: parry.id, targetIds: ["knight"] },
        () => 4,
      );
      const recheck = step.events.find(
        (one): one is Extract<RulesetCombatEvent, { type: "recheck" }> => one.type === "recheck",
      );
      assert.ok(recheck, "checked again");
      return [recheck.total, recheck.defense, recheck.outcome, recheck.band];
    };
    assert.deepEqual(parried(19), [28, 20, "hit", "Success"], "a critical by 10 is a hit by 8");
    assert.deepEqual(parried(9), [18, 20, "miss", "Failure"], "a hit by 0 misses by 2");
    assert.deepEqual(parried(20), [29, 20, "critical", "Critical success"], "a natural 20 still shifts");

    // The estimate counts the bands, natural shift included.
    const outcomes = definition.resolution.outcomes;
    const chance = (toHit: number, defense: number) =>
      rulesetHitChance(definition.combat!, toHit, defense, "normal", undefined, undefined, outcomes);
    assert.equal(chance(9, 30), 0.05, "only the natural 20");
    assert.equal(chance(9, 18), 0.6);
    assert.equal(chance(9, 8), 0.95, "all but the natural 1");
    assert.equal(chance(20, 10), 1, "even the natural 1");
    // Rolled twice, each face counts as often as it is the one kept, so bands that do not rise with the
    // margin are counted right: success from 0 to 4 over, failure at 5 or more and below 0. d20 + 0
    // against 10 lands on 10-14.
    {
      const window = parseRulesetDefinition(
        banded((document) => {
          document.resolution.outcomes.tiers = [
            { id: "over", label: "Overshot", atLeast: 5 },
            { id: "success", label: "Success", atLeast: 0, success: true },
            { id: "failure", label: "Failure" },
          ];
        }),
      );
      assert.ok(window.ok, window.ok ? "" : window.issues.join("; "));
      const rules = window.definition as RulesetDefinition;
      const odds = (mode: "normal" | "advantage" | "disadvantage") =>
        rulesetHitChance(rules.combat!, 0, 10, mode, undefined, undefined, rules.resolution.outcomes);
      assert.equal(odds("normal"), 0.25);
      assert.equal(odds("advantage"), 0.2875, "the kept higher face: (19 + 21 + 23 + 25 + 27) / 400");
      assert.equal(odds("disadvantage"), 0.2125, "the kept lower face: (21 + 19 + 17 + 15 + 13) / 400");
    }
    // The four degrees, rolled twice, are as they were: 1 - (1 - p)^2 and p^2.
    assert.equal(rulesetHitChance(definition.combat!, 9, 18, "advantage", undefined, undefined, outcomes), 0.84);
    assert.equal(rulesetHitChance(definition.combat!, 9, 18, "disadvantage", undefined, undefined, outcomes), 0.36);
    assert.equal(rulesetHitChances(definition, fight(9, 30), "ogre", "stab", ["knight"]).knight, 0.05);
    assert.equal(rulesetHitChances(definition, fight(9, 8), "ogre", "stab", ["knight"]).knight, 0.95);
  }

  // ── A critical that doubles what the blow rolled ──
  {
    const result = parseRulesetDefinition(
      doc((document) => {
        document.combat.attackRoll.critical = "double-total";
      }),
    );
    assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
    const rules = result.definition as RulesetDefinition;
    const sword = {
      count: 1,
      sides: 8,
      flat: 4,
      type: "slashing",
      plus: [{ count: 1, sides: 6, flat: 0, type: "fire" }],
    };
    const stats = (damage: unknown): RulesetStatBlock =>
      ({
        health: 500,
        defense: 10,
        initiativeModifier: 0,
        speed: 30,
        actions: [{ id: "cut", name: "Cut", budget: "action", toHit: 5, reach: 5, damage }],
      }) as unknown as RulesetStatBlock;
    /** What each damage event dealt, in order, for one cut with a d20 of `d20`; d8 shows 6, d6 shows 4. */
    const cut = (
      rule: string,
      d20: number,
      damage: unknown = sword,
      rider = false,
      /** A condition modifier held by the attacker (`actor`) or by the one struck (`target`). */
      held: { actor?: Record<string, unknown>; target?: Record<string, unknown> } = {},
    ) => {
      const doubled = parseRulesetDefinition(
        doc((document) => {
          document.combat.attackRoll.critical = rule;
          for (const [who, modifier] of Object.entries(held)) {
            document.sheet.live.conditions.push({ id: `held_${who}`, label: `Held ${who}` });
            document.combat.conditions.push({ condition: `held_${who}`, effects: [], modifiers: [modifier] });
          }
        }),
      );
      assert.ok(doubled.ok, doubled.ok ? "" : doubled.issues.join("; "));
      const state = createRulesetEncounter({
        definition: doubled.definition as RulesetDefinition,
        seed: 1,
        roller: () => 10,
        combatants: [
          { id: "ogre", name: "Ogre", side: "enemy", block: stats(damage) },
          { id: "knight", name: "Knight", side: "party", block: stats(damage) },
        ],
        board: {
          grid: { width: 5, height: 3, tiles: Array.from({ length: 3 }, () => Array(5).fill("plains")) } as never,
          placements: { ogre: { x: 1, y: 1 }, knight: { x: 2, y: 1 } },
        },
      });
      state.order = ["ogre", "knight"];
      state.turn = 0;
      if (held.actor) rulesetCombatant(state, "ogre")!.tracked.push({ condition: "held_actor", rounds: null } as never);
      if (held.target)
        rulesetCombatant(state, "knight")!.tracked.push({ condition: "held_target", rounds: null } as never);
      if (rider)
        rulesetCombatant(state, "ogre")!.riders = [
          { id: "edge", label: "Sneak", on: "hit", amount: { count: 1, sides: 6, flat: 2 } },
        ] as never;
      const step = applyRulesetCombatChoice(
        doubled.definition as RulesetDefinition,
        state,
        { actorId: "ogre", optionId: "cut", targetIds: ["knight"] },
        (sides) => (sides === 20 ? d20 : sides === 8 ? 6 : 4),
      );
      return step.events
        .filter((one): one is Extract<RulesetCombatEvent, { type: "damage" }> => one.type === "damage")
        .map((one) => one.amount);
    };
    // 1d8+4 rolling 6 is 10, and 20 on a critical; the 1d6 fire clause rolling 4 is 4, and 8.
    assert.deepEqual(cut("double-total", 15, { ...sword, plus: [] }), [10], "a hit deals the roll");
    assert.deepEqual(cut("double-total", 20, { ...sword, plus: [] }), [20], "a critical deals twice it, flat too");
    assert.deepEqual(cut("double-total", 15), [10, 4], "a hit with a clause");
    assert.deepEqual(cut("double-total", 20), [20, 8], "the clause doubles with the blow");
    // A rider on the blow doubles on its own total: 1d6+2 rolling 4 is 6, and 12.
    assert.deepEqual(cut("double-total", 15, { ...sword, plus: [] }, true), [10, 6]);
    assert.deepEqual(cut("double-total", 20, { ...sword, plus: [] }, true), [20, 12], "a rider doubles too");
    // A clause that exists only on a critical is not doubled: it is the critical's own extra.
    const brutal = { ...sword, plus: [{ count: 1, sides: 6, flat: 0, type: "fire", onCritical: true }] };
    assert.deepEqual(cut("double-total", 20, brutal), [20, 4], "an onCritical clause is added as it rolled");
    // The attacker's own modifiers double with the blow, plus and minus alike; the target's reduction does not.
    const plain = { ...sword, plus: [] };
    const plus3 = { actor: { to: "damage", flat: 3 } };
    assert.deepEqual(cut("double-total", 15, plain, false, plus3), [13], "a hit: 10 + 3");
    assert.deepEqual(cut("double-total", 20, plain, false, plus3), [26], "a critical: (10 + 3) doubled");
    const minus4 = { actor: { to: "damage", dice: "1d4", minus: true } };
    assert.deepEqual(cut("double-total", 15, plain, false, minus4), [6], "a hit: 10 - 4");
    assert.deepEqual(cut("double-total", 20, plain, false, minus4), [12], "a critical: (10 - 4) doubled");
    const guard = { target: { to: "damage-taken", dice: "1d10", minus: true } };
    assert.deepEqual(cut("double-total", 15, plain, false, guard), [6], "a hit: 10 - 4 off the target");
    assert.deepEqual(cut("double-total", 20, plain, false, guard), [16], "a critical: 20 doubled, the guard's 4 not");
    // double-dice is as it was: the guard's die is thrown again too (6 + 6 + 4, less 4 + 4).
    assert.deepEqual(cut("double-dice", 20, plain, false, guard), [8], "double-dice: the reduction's die doubles");
    // The other rules are as they were: dice again, or the dice at their top, the flat part never doubled.
    assert.deepEqual(cut("double-dice", 20, { ...sword, plus: [] }), [16], "double-dice: 6 + 6 + 4");
    assert.deepEqual(cut("max-dice", 20, { ...sword, plus: [] }), [18], "max-dice: 6 + 8 + 4");
    assert.deepEqual(cut("none", 20, { ...sword, plus: [] }), [10], "none");
  }

  // ── Saves read the bands, and a basic save: #10559's worked rolls ──
  {
    const definitionOf = (switched = true) => {
      const result = parseRulesetDefinition(
        (switched ? banded : doc)((document) => {
          if (switched) document.resolution.outcomes.naturals = "shift";
          document.sheet.live.conditions.push({ id: "evasive", label: "Evasive" });
          document.combat.conditions.push({ condition: "evasive", evasion: ["dex_save"] });
        }),
      );
      assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
      return result.definition as RulesetDefinition;
    };
    const definition = definitionOf();
    const unswitched = definitionOf(false);
    const stats = (legendary = 0): RulesetStatBlock =>
      ({
        health: 500,
        defense: 10,
        initiativeModifier: 0,
        speed: 30,
        ...(legendary ? { legendaryResistance: legendary } : {}),
        actions: [
          { id: "stab", name: "Stab", budget: "action", toHit: 0, reach: 5, damage: { count: 1, sides: 4, flat: 0 } },
        ],
      }) as unknown as RulesetStatBlock;
    /** A 6d6 blast (the d6s show 6, 5, 4, 3, 2, 1: 21) against DC 20, the knight's Reflex at `reflex`.
     *  `clause` puts the 6d6 on a clause with its own save beside a d4 that always lands. */
    const blast = (
      d20s: number[],
      {
        rules = definition,
        onSuccess = "basic",
        reflex = 8,
        difficulty = 20,
        knight = [] as string[],
        legendary = 0,
        clause = false,
      } = {},
    ) => {
      const state = createRulesetEncounter({
        definition: rules,
        seed: 1,
        roller: () => 10,
        combatants: [
          { id: "ogre", name: "Ogre", side: "enemy", block: stats() },
          { id: "knight", name: "Knight", side: "party", block: stats(legendary) },
        ],
        board: {
          grid: { width: 5, height: 3, tiles: Array.from({ length: 3 }, () => Array(5).fill("plains")) } as never,
          placements: { ogre: { x: 1, y: 1 }, knight: { x: 2, y: 1 } },
        },
      });
      state.order = ["ogre", "knight"];
      state.turn = 0;
      const ogre = rulesetCombatant(state, "ogre")!;
      const knightOf = rulesetCombatant(state, "knight")!;
      knightOf.saves.dex_save = reflex;
      for (const condition of knight) knightOf.tracked.push({ condition, rounds: null });
      const { toHit: _toHit, ...rest } = ogre.actions[0]!;
      const sixDice = { count: 6, sides: 6, flat: 0 };
      const save = { save: "dex_save", difficulty, onSuccess };
      ogre.actions.push({
        ...rest,
        id: "blast",
        label: "Blast",
        ...(clause
          ? { autoHit: true, damage: { count: 1, sides: 4, flat: 0, plus: [{ ...sixDice, save }] } }
          : { damage: sixDice, save }),
      } as unknown as RulesetCombatAction);
      const d6s = [6, 5, 4, 3, 2, 1];
      const step = applyRulesetCombatChoice(
        rules,
        state,
        { actorId: "ogre", optionId: "blast", targetIds: ["knight"] },
        (sides) => (sides === 20 ? d20s.shift()! : sides === 6 ? d6s.shift()! : 4),
      );
      const saves = step.events.filter(
        (one): one is Extract<RulesetCombatEvent, { type: "save" }> => one.type === "save",
      );
      const damage = step.events
        .filter((one): one is Extract<RulesetCombatEvent, { type: "damage" }> => one.type === "damage")
        .map((one) => one.amount);
      return { save: saves[0]!, damage, events: step.events, state };
    };
    const row = (d20: number, options: Parameters<typeof blast>[1] = {}) => {
      const { save, damage } = blast([d20], options);
      return [save.total, save.success, save.band, damage.reduce((sum, one) => sum + one, 0)];
    };

    // The five rows: 6d6 rolls 21 against DC 20, Reflex +8.
    assert.deepEqual(row(2), [10, false, "Critical failure", 42], "ten under: double");
    assert.deepEqual(row(5), [13, false, "Failure", 21], "a failure: full");
    assert.deepEqual(row(12), [20, true, "Success", 10], "a success: half, rounded down");
    assert.deepEqual(row(20), [28, true, "Critical success", 0], "a natural 20 one better: nothing");
    assert.deepEqual(row(1), [9, false, "Critical failure", 42], "a natural 1 already worst stays there");
    // Reflex +25 rolls a natural 1: 26 is a success by number, one step worse a failure.
    assert.deepEqual(row(1, { reflex: 25 }), [26, false, "Failure", 21], "a natural 1 one worse: full");
    // A natural 20 already in the best band stays there.
    assert.deepEqual(row(20, { difficulty: 5 }), [28, true, "Critical success", 0], "best band holds");

    // Evasion with a basic save: nothing on any success, half on any failure.
    assert.deepEqual(row(12, { knight: ["evasive"] }), [20, true, "Success", 0], "evasion: a success takes 0");
    assert.deepEqual(row(20, { knight: ["evasive"] }).slice(3), [0], "evasion: a critical success takes 0");
    assert.deepEqual(row(5, { knight: ["evasive"] }), [13, false, "Failure", 10], "evasion: a failure takes half");
    assert.deepEqual(row(2, { knight: ["evasive"] }).slice(3), [10], "evasion: a critical failure takes half");

    // A Legendary Resistance turns a failure into a plain success: half.
    const resisted = blast([5], { legendary: 1 });
    assert.ok(
      resisted.events.some((one) => one.type === "legendaryResistance"),
      "resisted",
    );
    assert.deepEqual(resisted.damage, [10], "legendary resistance: a plain success, half");

    // A clause's own basic save: the d4 lands whole, the 6d6 by its save's band.
    assert.deepEqual(blast([2], { clause: true }).damage, [4, 42], "clause: critical failure, double");
    assert.deepEqual(blast([12], { clause: true }).damage, [4, 10], "clause: success, half");
    assert.deepEqual(blast([20], { clause: true }).damage, [4, 0], "clause: critical success, nothing");

    // The log names the band in place of "a success", and reads as before without one.
    {
      const { save, state } = blast([12]);
      const names = rulesetCombatNames(
        definition,
        { combatants: state.combatants.map((one) => ({ id: one.id, name: one.name })) } as never,
        t,
      );
      const { band: _band, ...plainSave } = save;
      assert.match(rulesetCombatEventLine(save, names, t), /against 20, Success: saved\.$/);
      // The board's log colours the band as it colours "a success": the clause after the last comma.
      // The result follows the band, so bands sharing a label still read apart without colour.
      assert.deepEqual(toned(definition, state, save), [["good", "Success: saved"]]);
      assert.match(rulesetCombatEventLine(plainSave, names, t), /against 20, a success\.$/);
      const failed = blast([2]).save;
      assert.match(rulesetCombatEventLine(failed, names, t), /against 20, Critical failure: failed\.$/);
      assert.deepEqual(toned(definition, state, failed), [["bad", "Critical failure: failed"]]);
    }

    // Under the switch, a half save reads the bands too: a natural 20 short of the DC is a success.
    assert.deepEqual(row(20, { onSuccess: "half", reflex: -1 }), [19, true, "Success", 10]);
    // Without the switch, every save is as it was: the total against the DC, no band, half on a success.
    assert.deepEqual(row(2, { rules: unswitched, onSuccess: "half" }), [10, false, undefined, 21]);
    assert.deepEqual(row(12, { rules: unswitched, onSuccess: "half" }), [20, true, undefined, 10]);
    assert.deepEqual(row(20, { rules: unswitched, onSuccess: "half" }), [28, true, undefined, 10]);
    assert.deepEqual(row(20, { rules: unswitched, onSuccess: "half", reflex: -1 }), [19, false, undefined, 21]);
    assert.deepEqual(row(5, { rules: unswitched, onSuccess: "half", knight: ["evasive"] }).slice(3), [10]);
    assert.deepEqual(row(12, { rules: unswitched, onSuccess: "half", knight: ["evasive"] }).slice(3), [0]);

    // Bands declared but not switched on change nothing either: no band on the event, the total
    // against the DC, and a plain half.
    const declared = parseRulesetDefinition(
      doc((document) => {
        document.resolution.outcomes = { by: "margin", tiers: structuredClone(bands) };
        document.sheet.live.conditions.push({ id: "evasive", label: "Evasive" });
        document.combat.conditions.push({ condition: "evasive", evasion: ["dex_save"] });
      }),
    );
    assert.ok(declared.ok, declared.ok ? "" : declared.issues.join("; "));
    const declaredRules = declared.definition as RulesetDefinition;
    assert.deepEqual(row(2, { rules: declaredRules, onSuccess: "half" }), [10, false, undefined, 21]);
    assert.deepEqual(row(12, { rules: declaredRules, onSuccess: "half" }), [20, true, undefined, 10]);
    assert.deepEqual(row(20, { rules: declaredRules, onSuccess: "half" }), [28, true, undefined, 10]);
    assert.deepEqual(row(20, { rules: declaredRules, onSuccess: "half", reflex: -1 }), [19, false, undefined, 21]);
    assert.deepEqual(row(5, { rules: declaredRules, onSuccess: "none" }), [13, false, undefined, 21]);

    // The save odds count success bands, the natural shift included.
    const odds = (reflex: number, rules = definition) => {
      // The odds are read off the fight the blast was set up in: its action and saves, as they were.
      const { state } = blast([10], { rules, reflex });
      return rulesetSaveFailChances(rules, state, "ogre", "blast", ["knight"]).knight;
    };
    assert.equal(odds(8), 0.55, "+8 against DC 20 fails on 1-11");
    assert.equal(odds(25), 0.05, "+25 fails only on the natural 1");
    assert.equal(odds(-1), 0.95, "-1 makes it only on the natural 20");
    assert.equal(odds(25, unswitched), 0, "without the switch, +25 never fails");
    assert.equal(odds(-1, unswitched), 1, "without the switch, -1 never makes it");
    assert.equal(odds(25, declaredRules), 0, "declared bands, no switch: +25 never fails");
    assert.equal(odds(-1, declaredRules), 1, "declared bands, no switch: -1 never makes it");
  }

  // ── Clamp edges on an attack: a natural already in the end band stays there ──
  {
    const result = parseRulesetDefinition(
      banded((document) => {
        document.resolution.outcomes.naturals = "shift";
      }),
    );
    assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
    const bandedRules = result.definition as RulesetDefinition;
    const swing = (toHit: number, defense: number, d20: number, rules = bandedRules) => {
      const stats = (bonus: number, ac: number): RulesetStatBlock =>
        ({
          health: 200,
          defense: ac,
          initiativeModifier: 0,
          speed: 30,
          actions: [
            {
              id: "stab",
              name: "Stab",
              budget: "action",
              toHit: bonus,
              reach: 5,
              damage: { count: 1, sides: 6, flat: 0 },
            },
          ],
        }) as unknown as RulesetStatBlock;
      const state = createRulesetEncounter({
        definition: rules,
        seed: 1,
        roller: () => 10,
        combatants: [
          { id: "ogre", name: "Ogre", side: "enemy", block: stats(toHit, 10) },
          { id: "knight", name: "Knight", side: "party", block: stats(0, defense) },
        ],
        board: {
          grid: { width: 5, height: 3, tiles: Array.from({ length: 3 }, () => Array(5).fill("plains")) } as never,
          placements: { ogre: { x: 1, y: 1 }, knight: { x: 2, y: 1 } },
        },
      });
      state.order = ["ogre", "knight"];
      state.turn = 0;
      const step = applyRulesetCombatChoice(
        rules,
        state,
        { actorId: "ogre", optionId: "stab", targetIds: ["knight"] },
        (sides) => (sides === 20 ? d20 : 4),
      );
      const attack = step.events.find(
        (one): one is Extract<RulesetCombatEvent, { type: "attack" }> => one.type === "attack",
      )!;
      return [attack.outcome, attack.band];
    };
    // The log says the band's label in place of "a hit", "a miss" or "a critical hit".
    {
      const stats = (bonus: number, ac: number): RulesetStatBlock =>
        ({
          health: 200,
          defense: ac,
          initiativeModifier: 0,
          speed: 30,
          actions: [
            {
              id: "stab",
              name: "Stab",
              budget: "action",
              toHit: bonus,
              reach: 5,
              damage: { count: 1, sides: 6, flat: 0 },
            },
          ],
        }) as unknown as RulesetStatBlock;
      const state = createRulesetEncounter({
        definition: bandedRules,
        seed: 1,
        roller: () => 10,
        combatants: [
          { id: "ogre", name: "Ogre", side: "enemy", block: stats(9, 10) },
          { id: "knight", name: "Knight", side: "party", block: stats(0, 18) },
        ],
        board: {
          grid: { width: 5, height: 3, tiles: Array.from({ length: 3 }, () => Array(5).fill("plains")) } as never,
          placements: { ogre: { x: 1, y: 1 }, knight: { x: 2, y: 1 } },
        },
      });
      state.order = ["ogre", "knight"];
      state.turn = 0;
      const names = rulesetCombatNames(
        bandedRules,
        { combatants: state.combatants.map((one) => ({ id: one.id, name: one.name })) } as never,
        t,
      );
      const attack = applyRulesetCombatChoice(
        bandedRules,
        state,
        { actorId: "ogre", optionId: "stab", targetIds: ["knight"] },
        (sides) => (sides === 20 ? 19 : 4),
      ).events.find((one): one is Extract<RulesetCombatEvent, { type: "attack" }> => one.type === "attack")!;
      assert.equal(attack.band, "Critical success");
      assert.match(rulesetCombatEventLine(attack, names, t), /against .*, Critical success: a hit\.$/);
      assert.deepEqual(toned(bandedRules, state, attack), [["good", "Critical success: a hit"]]);
      assert.deepEqual(toned(bandedRules, state, { ...attack, outcome: "miss", band: "Failure" }), [
        ["bad", "Failure: a miss"],
      ]);
      // A hit and a miss whose bands share a label still read apart.
      assert.match(rulesetCombatEventLine({ ...attack, band: "Hit" }, names, t), /, Hit: a hit\.$/);
      assert.match(rulesetCombatEventLine({ ...attack, outcome: "miss", band: "Hit" }, names, t), /, Hit: a miss\.$/);
      const { band: _band, ...plain } = attack;
      assert.match(rulesetCombatEventLine(plain, names, t), /, a critical hit\.$/);
      assert.match(
        rulesetCombatEventLine({ ...attack, outcome: "miss", band: "Failure" }, names, t),
        /, Failure: a miss\.$/,
      );
      // A recheck names its band too: a critical a Parry took away is a Success, not one that "still hits".
      const recheck = {
        type: "recheck",
        actorId: "ogre",
        targetId: "knight",
        optionId: "stab",
        label: "Stab",
        total: 28,
        defense: 20,
        outcome: "hit",
        band: "Success",
      } as unknown as Extract<RulesetCombatEvent, { type: "recheck" }>;
      assert.match(rulesetCombatEventLine(recheck, names, t), /now reads Success\.$/);
      assert.match(
        rulesetCombatEventLine({ ...recheck, outcome: "miss", band: "Failure" }, names, t),
        /now reads Failure: a miss\.$/,
      );
      const { band: _recheckBand, ...unbanded } = recheck;
      assert.match(rulesetCombatEventLine(unbanded, names, t), /still hits/);
    }
    assert.deepEqual(swing(20, 10, 20), ["critical", "Critical success"], "a natural 20 in the best band");
    assert.deepEqual(swing(0, 30, 1), ["miss", "Critical failure"], "a natural 1 in the worst band");

    // Bands declared but not switched on: an attack is as it always was, with no band on the event.
    const declared = parseRulesetDefinition(
      doc((document) => {
        document.resolution.outcomes = { by: "margin", tiers: structuredClone(bands) };
      }),
    );
    assert.ok(declared.ok, declared.ok ? "" : declared.issues.join("; "));
    const declaredRules = declared.definition as RulesetDefinition;
    assert.deepEqual(swing(9, 18, 9, declaredRules), ["hit", undefined], "meets the AC: a hit");
    assert.deepEqual(swing(9, 18, 8, declaredRules), ["miss", undefined], "one short: a miss");
    assert.deepEqual(swing(9, 18, 19, declaredRules), ["hit", undefined], "ten over without a natural: still a hit");
    assert.deepEqual(swing(9, 30, 20, declaredRules), ["critical", undefined], "a natural 20 hits and crits");
    assert.deepEqual(swing(20, 10, 1, declaredRules), ["miss", undefined], "a natural 1 misses");
  }

  console.log("combat degrees: parse checks, attacks and saves by band passed");
} finally {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  rmSync(dataDir, { recursive: true, force: true });
}
