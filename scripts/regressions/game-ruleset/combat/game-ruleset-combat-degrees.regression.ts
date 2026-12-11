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
 *
 * And the fight (#10557's worked rolls, dice fixed):
 *   - An attack lands in the band its margin over the defense reads, a natural 20 one band better and
 *     a natural 1 one band worse; a critical success is a critical hit, a success a hit, anything
 *     else a miss, and the attack event names the band.
 *   - Rolled twice, the natural is the kept die's.
 *   - What changes the outcome after the roll (Adamantine, a blow from beside one held still) still
 *     does, and the band named is the one that outcome is.
 *   - The hit-chance estimate counts the bands, the natural shift included.
 *   - `critical: "double-total"` doubles each damaged part's own total (dice and flat), riders too, and
 *     leaves a clause that exists only on a critical as it rolled; the other rules are as they were.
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
  rulesetCombatant,
  rulesetHitChance,
  rulesetHitChances,
  rulesetWindowOptions,
  type RulesetCombatEvent,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetStatBlock,
} from "../../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-ruleset-combat-degrees-"));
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
    const cut = (rule: string, d20: number, damage: unknown = sword, rider = false) => {
      const doubled = parseRulesetDefinition(
        doc((document) => {
          document.combat.attackRoll.critical = rule;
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
    // The other rules are as they were: dice again, or the dice at their top, the flat part never doubled.
    assert.deepEqual(cut("double-dice", 20, { ...sword, plus: [] }), [16], "double-dice: 6 + 6 + 4");
    assert.deepEqual(cut("max-dice", 20, { ...sword, plus: [] }), [18], "max-dice: 6 + 8 + 4");
    assert.deepEqual(cut("none", 20, { ...sword, plus: [] }), [10], "none");
  }

  console.log("combat degrees: parse checks and attacks by band passed");
} finally {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  rmSync(dataDir, { recursive: true, force: true });
}
