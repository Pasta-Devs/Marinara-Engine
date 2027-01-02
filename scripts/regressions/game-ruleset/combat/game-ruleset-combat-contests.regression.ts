/**
 * Ruleset combat (#6707): contests, driven with scripted dice.
 *
 * What is pinned here:
 *   - Both sides throw the fight's own attack dice and add the best check they may use; the higher
 *     total wins and a tie goes where the contest says. One event says both sides and the winner.
 *   - Winning applies conditions to the loser with the winner as their source, ends conditions on
 *     either side, and pushes the loser straight away on a board, stopping short of anything solid,
 *     anybody standing, the edge and a corner too tight to squeeze through. Losing does nothing.
 *   - The menu: a contest is an option of kind `contest` whose forecast is its exact chance to win,
 *     legal only against somebody it reaches. Breaking free is offered only while held, and only
 *     against whoever holds on.
 *   - A contest that takes the place of a strike is paid for out of strikes in hand, as an attack is.
 *   - Checks come off the sheet, or off a creature's own numbers, and an invented opponent's are held
 *     to its tier. A ruleset with no contests fights exactly as it did.
 *   - Every import refusal, the published words the log prints, and the 1.43 gate.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  applyRulesetCombatChoice,
  clampRulesetStatBlock,
  createRulesetEncounter,
  holdRulesetCombatant,
  parseRulesetDefinition,
  RULESET_PASS_OPTION,
  rulesetCombatant,
  rulesetEncounterOutcome,
  rulesetCombatOptions,
  rulesetConditionPoints,
  rulesetContestChance,
  rulesetContestResults,
  rulesetOptionTargets,
  rulesetSheetBuildSchema,
  type RulesetCombatChoice,
  type RulesetCombatEvent,
  type RulesetCombatRoller,
  type RulesetCombatantInput,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetSheetBuild,
  type TacticalGrid,
  type TacticalTerrain,
} from "../../../../packages/shared/src/index.js";
import { fiveEText, getCapabilityPackageInstallIssue } from "../../fixtures/ruleset-harness.js";
import { makeTempStore } from "../../fixtures/temp-store.js";

const store = makeTempStore("ruleset-contests");

try {
  const [{ rulesetCombatEventLine, rulesetCombatNames }, { rulesetOptionForecastText, RULESET_MENU_KINDS }] =
    await Promise.all([
      import("../../../../packages/client/src/lib/ruleset-combat-log.js"),
      import("../../../../packages/client/src/lib/ruleset-combat-menu.js"),
    ]);

  const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
  const emberText = read("../../../../docs/examples/rulesets/ember-roads.json");
  const english = JSON.parse(read("../../../../packages/client/src/localization/locales/en.json")) as Record<
    string,
    string
  >;

  const parsedOrThrow = (document: unknown, what: string): RulesetDefinition => {
    const parsed = parseRulesetDefinition(document);
    assert.ok(parsed.ok, `${what} must import cleanly: ${parsed.ok ? "" : parsed.issues.join("; ")}`);
    return parsed.definition;
  };
  const variant = (base: string, edit: (doc: Record<string, any>) => void, what = "the variant") => {
    const doc = JSON.parse(base) as Record<string, any>;
    edit(doc);
    return parsedOrThrow(doc, what);
  };
  const refuses = (base: string, edit: (doc: Record<string, any>) => void, pattern: RegExp, why: string) => {
    const doc = JSON.parse(base) as Record<string, any>;
    edit(doc);
    const parsed = parseRulesetDefinition(doc);
    assert.ok(!parsed.ok, `${why}: it should have been refused`);
    assert.ok(
      parsed.issues.some((issue) => pattern.test(issue)),
      `${why}\n  got: ${JSON.stringify(parsed.issues)}`,
    );
  };
  const ember = parsedOrThrow(JSON.parse(emberText), "the 2d6 example");
  const fiveE = parsedOrThrow(JSON.parse(fiveEText), "the 5e reference");
  const build = (input: Record<string, unknown>): RulesetSheetBuild => rulesetSheetBuildSchema.parse(input);
  const contestOf = (doc: Record<string, any>, id: string) =>
    doc.combat.contests.find((entry: { id: string }) => entry.id === id);

  /** Dice written down in advance; running out is a failure. */
  const dice = (...faces: number[]): RulesetCombatRoller => {
    let index = 0;
    return (sides) => {
      assert.ok(index < faces.length, `the script ran out of dice (a d${sides} was asked for)`);
      return faces[index++]!;
    };
  };
  type EventOf<T extends RulesetCombatEvent["type"]> = Extract<RulesetCombatEvent, { type: T }>;
  const eventsOf = <T extends RulesetCombatEvent["type"]>(events: RulesetCombatEvent[], type: T): EventOf<T>[] =>
    events.filter((event): event is EventOf<T> => event.type === type);

  const TERRAIN: Record<string, TacticalTerrain> = { ".": "plains", "#": "wall" };
  const drawn = (...rows: string[]): TacticalGrid => ({
    width: rows[0]!.length,
    height: rows.length,
    tiles: rows.map((row) => [...row].map((glyph) => TERRAIN[glyph]!)),
  });

  // Juno wrestles on Brawn 3 and slips a grip on Wits 1; the hound's numbers are its own.
  const juno = (): RulesetCombatantInput => ({
    id: "juno",
    name: "Juno",
    side: "party",
    build: build({
      abilities: { brawn: 3, wits: 1, heart: 1 },
      fields: { toughness: 2 },
      lists: { gear: [{ name: "Road axe", swing: "brawn", damage: "1d6", harm: "cut" }] },
    }),
    live: {},
  });
  const hound = (checks?: Record<string, number>, id = "ash"): RulesetCombatantInput => ({
    id,
    name: id === "ash" ? "Ash-hound" : "Dust-hound",
    side: "enemy",
    block: {
      health: 6,
      defense: 5,
      initiativeModifier: 0,
      speed: 12,
      ...(checks ? { checks } : {}),
      actions: [
        { id: "bite", name: "Bite", budget: "act", toHit: 1, damage: { count: 1, sides: 6, flat: 0 }, reach: 2 },
      ],
    },
  });
  /** Juno first: 6 + 6 + Wits 1 against the hounds' ones. */
  const fight = (
    definition: RulesetDefinition,
    opponents: RulesetCombatantInput[] = [hound({ brawn: 2 })],
    board?: { grid: TacticalGrid; placements: Record<string, { x: number; y: number }> },
  ): RulesetEncounterState =>
    createRulesetEncounter({
      definition,
      seed: 7,
      combatants: [juno(), ...opponents],
      roller: dice(6, 6, ...opponents.flatMap(() => [1, 1])),
      ...(board ? { board } : {}),
    });
  const act = (
    definition: RulesetDefinition,
    state: RulesetEncounterState,
    choice: RulesetCombatChoice,
    ...faces: number[]
  ) => applyRulesetCombatChoice(definition, state, choice, dice(...faces));
  const grab = (targetIds = ["ash"]): RulesetCombatChoice => ({ actorId: "juno", optionId: "contest:grab", targetIds });

  // ── Refused at import ──
  {
    refuses(
      emberText,
      (doc) => (contestOf(doc, "grab").attacker.checks = ["heft"]),
      /Unknown contest check "heft"/,
      "an unknown check",
    );
    refuses(
      emberText,
      (doc) => (contestOf(doc, "grab").defender.checks = ["heft"]),
      /Unknown contest check "heft"/,
      "an unknown defending check",
    );
    refuses(
      emberText,
      (doc) => (contestOf(doc, "grab").budget = "swing"),
      /Unknown budget "swing"/,
      "an unknown budget",
    );
    refuses(
      emberText,
      (doc) => (contestOf(doc, "grab").onWin.applies[0].condition = "stuck"),
      /Unknown condition "stuck"/,
      "applying an unknown condition",
    );
    refuses(
      emberText,
      (doc) => (contestOf(doc, "break_free").onWin.ends[0].condition = "stuck"),
      /Unknown condition "stuck"/,
      "ending an unknown condition",
    );
    refuses(
      emberText,
      (doc) => (contestOf(doc, "break_free").from.holding = "stuck"),
      /Unknown condition "stuck"/,
      "breaking free of an unknown condition",
    );
    refuses(
      emberText,
      (doc) => (contestOf(doc, "grab").defender.checks = ["brawn", "brawn"]),
      /Duplicate check "brawn"/,
      "the same check twice on one side",
    );
    refuses(
      emberText,
      (doc) => (contestOf(doc, "break_free").onWin.applies = [{ condition: "held" }]),
      /breaks free of "held" cannot also apply it/,
      "breaking free of a hold by taking one",
    );
    refuses(
      emberText,
      (doc) => (contestOf(doc, "grab").onWin = {}),
      /apply, end, push or stabilize something/,
      "a win that does nothing",
    );
    refuses(
      emberText,
      (doc) => {
        delete doc.combat.distance;
        delete doc.combat.economy.movement;
        for (const source of doc.combat.attacks ?? []) delete source.reach;
        doc.combat.contests = [contestOf(doc, "shove")];
      },
      /"push" is measured in cells/,
      "a push with no cell to measure it in",
    );
    refuses(
      emberText,
      (doc) => {
        // Everything else that measures in cells goes too, so only the contest's reach can trip.
        delete doc.combat.distance;
        delete doc.combat.economy.movement;
        for (const source of doc.combat.attacks ?? []) delete source.reach;
        doc.combat.contests = [{ ...contestOf(doc, "grab"), reach: 4 }];
      },
      /contests\.0\.reach: "reach" is measured in cells/,
      "a reach with no cell to measure it in",
    );
    refuses(
      emberText,
      (doc) => doc.combat.contests.push({ ...contestOf(doc, "grab") }),
      /Duplicate contest id "grab"/,
      "two contests under one id",
    );
    refuses(
      emberText,
      (doc) => doc.combat.checks.push({ ...doc.combat.checks[0] }),
      /Duplicate contest check id "brawn"/,
      "two checks under one id",
    );
    refuses(
      emberText,
      (doc) =>
        (doc.catalogs.find((catalog: { holds?: string }) => catalog.holds === "creatures").entries[0].creature.checks =
          { heft: 1 }),
      /Unknown contest check "heft"/,
      "a creature's unknown check",
    );
    // A creature written as a sheet reads its checks off it, like everything else, and gives none of its own.
    refuses(
      emberText,
      (doc) => {
        const warden = doc.catalogs
          .find((catalog: { holds?: string }) => catalog.holds === "creatures")
          .entries.find((entry: { creature?: { sheet?: unknown } }) => entry.creature?.sheet);
        warden.creature.checks = { brawn: 1 };
      },
      /checks/,
      "numbers beside a sheet",
    );
  }

  // ── The menu ──
  {
    const state = fight(ember);
    const options = rulesetCombatOptions(ember, state, "juno");
    const contests = options.filter((option) => option.kind === "contest");
    assert.deepEqual(
      contests.map((option) => [option.id, option.label, option.budget]),
      [
        ["contest:grab", "Grab", "act"],
        ["contest:shove", "Shove back", "act"],
      ],
      "breaking free is not on offer while nothing holds on",
    );
    // The forecast is the exact share of 2d6 + 3 against 2d6 + 2 that the actor wins, ties to the defender.
    let wins = 0;
    for (let a1 = 1; a1 <= 6; a1++)
      for (let a2 = 1; a2 <= 6; a2++)
        for (let d1 = 1; d1 <= 6; d1++) for (let d2 = 1; d2 <= 6; d2++) if (a1 + a2 + 3 > d1 + d2 + 2) wins++;
    assert.equal(contests[0]!.forecast?.hitChance, Math.round((wins / 1296) * 1000) / 1000);
    const ash = rulesetCombatant(state, "ash")!;
    assert.equal(
      rulesetContestChance(
        ember,
        ember.combat!,
        rulesetCombatant(state, "juno")!,
        ash,
        rulesetCombatant(state, "juno")!.actions.find((a) => a.id === "contest:grab")!.contest!,
      ),
      wins / 1296,
    );
    assert.deepEqual(rulesetCombatant(state, "juno")!.checks, { brawn: 3, wits: 1 }, "off the sheet");
    assert.deepEqual(ash.checks, { brawn: 2, wits: 0 }, "off the block, and zero where it says nothing");
  }

  // ── Winning, losing and ties ──
  {
    // 6 + 6 + 3 = 15 against 1 + 1 + 2 = 4.
    const won = act(ember, fight(ember), grab(), 6, 6, 1, 1);
    const [contest] = eventsOf(won.events, "contest");
    assert.deepEqual(contest, {
      type: "contest",
      actorId: "juno",
      targetId: "ash",
      optionId: "contest:grab",
      label: "Grab",
      attacker: { check: "brawn", rolls: [6, 6], modifier: 3, total: 15 },
      defender: { check: "brawn", rolls: [1, 1], modifier: 2, total: 4 },
      winner: "actor",
    });
    assert.deepEqual(eventsOf(won.events, "condition"), [
      { type: "condition", targetId: "ash", condition: "held", active: true, reason: "applied" },
    ]);
    assert.deepEqual(rulesetCombatant(won.state, "ash")!.tracked, [
      { condition: "held", rounds: null, source: "juno" },
    ]);
    assert.equal(rulesetCombatant(won.state, "juno")!.budgets.act, 0, "the budget is spent");

    // 1 + 1 + 3 = 5 against 6 + 6 + 2 = 14: nothing happens.
    const lost = act(ember, fight(ember), grab(), 1, 1, 6, 6);
    assert.equal(eventsOf(lost.events, "contest")[0]!.winner, "target");
    assert.deepEqual(eventsOf(lost.events, "condition"), []);
    assert.deepEqual(rulesetCombatant(lost.state, "ash")!.tracked, []);

    // Level: the defender takes it unless the contest says the attacker does. 2 + 3 + 3 = 8 against 3 + 3 + 2 = 8.
    assert.equal(eventsOf(act(ember, fight(ember), grab(), 2, 3, 3, 3).events, "contest")[0]!.winner, "target");
    const shoved = act(
      ember,
      fight(ember),
      { actorId: "juno", optionId: "contest:shove", targetIds: ["ash"] },
      2,
      3,
      3,
      3,
    );
    assert.equal(eventsOf(shoved.events, "contest")[0]!.winner, "actor", "Shove back gives ties to whoever shoves");
    assert.deepEqual(eventsOf(shoved.events, "pushed"), [], "and a fight with no board moves nobody");

    // The defender rolls the best check it may use: its Wits 5 here, not its Brawn.
    const slippery = act(ember, fight(ember, [hound({ brawn: 1, wits: 5 })]), grab(), 6, 6, 1, 1);
    assert.deepEqual(eventsOf(slippery.events, "contest")[0]!.defender, {
      check: "wits",
      rolls: [1, 1],
      modifier: 5,
      total: 7,
    });
  }

  // ── Breaking free ──
  {
    // Juno and Pell against two hounds: Juno 6 + 6 + 1, Ash 5 + 5, Pell and Dust 1 + 1.
    const pell: RulesetCombatantInput = {
      id: "pell",
      name: "Pell",
      side: "party",
      build: build({ abilities: { brawn: 1, wits: 0, heart: 0 }, fields: { toughness: 1 }, lists: {} }),
      live: {},
    };
    const four = createRulesetEncounter({
      definition: ember,
      seed: 7,
      combatants: [juno(), pell, hound({ brawn: 2 }), hound({ brawn: 2 }, "dust")],
      roller: dice(6, 6, 1, 1, 5, 5, 1, 1),
    });
    assert.deepEqual(four.order, ["juno", "ash", "pell", "dust"]);
    const held = act(ember, four, grab(), 6, 6, 1, 1).state;
    // Juno's turn ends, and the held hound's begins.
    let state = act(ember, held, { actorId: "juno", optionId: "end-turn", targetIds: [] }).state;
    assert.equal(state.order[state.turn], "ash");
    const menu = rulesetCombatOptions(ember, state, "ash");
    const free = menu.find((option) => option.id === "contest:break_free");
    assert.ok(free, "breaking free is offered while held");
    assert.deepEqual(
      rulesetOptionTargets(ember, state, "ash", free!),
      ["juno"],
      "and aimed only at whoever holds on, not at Pell beside her",
    );
    assert.deepEqual(
      eventsOf(
        act(ember, state, { actorId: "ash", optionId: "contest:break_free", targetIds: ["pell"] }, 6, 6, 1, 1).events,
        "refused",
      )[0]?.reason,
      "bad-target",
    );
    // Its best is Brawn 2; Juno's defence is her Brawn 3. 6 + 5 + 2 = 13 against 1 + 2 + 3 = 6.
    const broke = act(
      ember,
      state,
      { actorId: "ash", optionId: "contest:break_free", targetIds: ["juno"] },
      6,
      5,
      1,
      2,
    );
    assert.equal(eventsOf(broke.events, "contest")[0]!.winner, "actor");
    assert.deepEqual(eventsOf(broke.events, "condition"), [
      { type: "condition", targetId: "ash", condition: "held", active: false, reason: "contest" },
    ]);
    state = broke.state;
    assert.deepEqual(rulesetCombatant(state, "ash")!.tracked, []);
    // Nothing holds on now, so it is gone from the menu, and the other hound was never able to use it.
    state = act(ember, state, { actorId: "ash", optionId: "end-turn", targetIds: [] }).state;
    state = act(ember, state, { actorId: "pell", optionId: "end-turn", targetIds: [] }).state;
    assert.equal(state.order[state.turn], "dust");
    assert.ok(!rulesetCombatOptions(ember, state, "dust").some((option) => option.id === "contest:break_free"));
  }

  // ── A board: reach and pushes ──
  {
    const at = (
      juno: { x: number; y: number },
      ash: { x: number; y: number },
      grid = drawn(".......", ".......", ".......", ".......", ".......", "......."),
    ) => fight(ember, [hound({ brawn: 2 })], { grid, placements: { juno, ash } });
    const shove = (state: RulesetEncounterState, ...faces: number[]) =>
      act(ember, state, { actorId: "juno", optionId: "contest:shove", targetIds: ["ash"] }, ...faces);
    // Straight away, two cells.
    const pushed = shove(at({ x: 1, y: 2 }, { x: 2, y: 2 }), 6, 6, 1, 1);
    assert.deepEqual(eventsOf(pushed.events, "pushed"), [
      {
        type: "pushed",
        actorId: "juno",
        targetId: "ash",
        from: { x: 2, y: 2 },
        to: { x: 4, y: 2 },
        path: [
          { x: 3, y: 2 },
          { x: 4, y: 2 },
        ],
      },
    ]);
    assert.deepEqual([rulesetCombatant(pushed.state, "ash")!.x, rulesetCombatant(pushed.state, "ash")!.y], [4, 2]);
    // Corner-wise the same way.
    const diagonal = shove(at({ x: 1, y: 1 }, { x: 2, y: 2 }), 6, 6, 1, 1);
    assert.deepEqual(eventsOf(diagonal.events, "pushed")[0]!.to, { x: 4, y: 4 });
    // Short of a wall, and not at all into one.
    const walled = shove(
      at({ x: 1, y: 2 }, { x: 2, y: 2 }, drawn(".......", ".......", "....#..", ".......", ".......", ".......")),
      6,
      6,
      1,
      1,
    );
    assert.deepEqual(eventsOf(walled.events, "pushed")[0]!.to, { x: 3, y: 2 });
    const flat = shove(
      at({ x: 1, y: 2 }, { x: 2, y: 2 }, drawn(".......", ".......", "...#...", ".......", ".......", ".......")),
      6,
      6,
      1,
      1,
    );
    assert.deepEqual(eventsOf(flat.events, "pushed"), [], "nowhere to go, so no push is said");
    // Nor through a corner too tight to squeeze through.
    const squeezed = shove(
      at({ x: 1, y: 1 }, { x: 2, y: 2 }, drawn(".......", ".......", "...#...", "..#....", ".......", ".......")),
      6,
      6,
      1,
      1,
    );
    assert.deepEqual(eventsOf(squeezed.events, "pushed"), []);
    // Nor onto somebody standing there.
    const crowded = createRulesetEncounter({
      definition: ember,
      seed: 7,
      combatants: [juno(), hound({ brawn: 2 }), hound({ brawn: 2 }, "dust")],
      roller: dice(6, 6, 1, 1, 1, 1),
      board: {
        grid: drawn(".......", ".......", ".......", "......."),
        placements: { juno: { x: 1, y: 2 }, ash: { x: 2, y: 2 }, dust: { x: 4, y: 2 } },
      },
    });
    assert.deepEqual(eventsOf(shove(crowded, 6, 6, 1, 1).events, "pushed")[0]!.to, { x: 3, y: 2 });

    // Height: a shove up a step of two levels or more stops short of it; a shove off one is a
    // fall where it lands, by the ruleset's own falling rule (here two paces a level, a d6 for every two
    // paces of the drop, shaken after).
    const falling = parsedOrThrow(
      (() => {
        const doc = JSON.parse(emberText);
        doc.combat.elevation = {
          levelHeight: 2,
          falling: { per: 2, dice: { count: 1, sides: 6 }, max: 5, type: "fall", prone: "shaken" },
        };
        return doc;
      })(),
      "the 2d6 example with falls",
    );
    const ledge = (heights: number[]) => {
      const grid = drawn(".......", ".......", ".......", ".......", ".......", ".......");
      grid.elevation = grid.tiles.map((row, y) => row.map((_, x) => (y === 2 ? heights[x]! : 0)));
      return fight(falling, [hound({ brawn: 2 })], { grid, placements: { juno: { x: 1, y: 2 }, ash: { x: 2, y: 2 } } });
    };
    const shoved = (state: RulesetEncounterState, ...faces: number[]) =>
      act(falling, state, { actorId: "juno", optionId: "contest:shove", targetIds: ["ash"] }, ...faces);
    const off = shoved(ledge([2, 2, 2, 0, 0, 0, 0]), 6, 6, 1, 1, 1, 2);
    assert.deepEqual(eventsOf(off.events, "pushed")[0]!.to, { x: 3, y: 2 }, "it stops where it lands");
    assert.deepEqual(eventsOf(off.events, "fell"), [{ type: "fell", targetId: "ash", levels: 2 }]);
    const hurt = eventsOf(off.events, "damage").find((event) => event.targetId === "ash")!;
    assert.deepEqual([hurt.rolls, hurt.amount], [[1, 2], 3], "two levels of two paces: two dice");
    assert.ok(rulesetCombatant(off.state, "ash")!.tracked.some((entry) => entry.condition === "shaken"));
    // A fall is a blow like any other: one that takes the last of the hound's health puts it down.
    const lethal = shoved(ledge([2, 2, 2, 0, 0, 0, 0]), 6, 6, 1, 1, 6, 6);
    assert.ok(
      eventsOf(lethal.events, "defeated").some((event) => event.actorId === "ash"),
      "the fall put it down",
    );
    assert.equal(rulesetEncounterOutcome(lethal.state), "victory");
    const up = shoved(ledge([0, 0, 0, 2, 2, 2, 2]), 6, 6, 1, 1);
    assert.deepEqual(eventsOf(up.events, "pushed"), [], "nobody is shoved up a cliff");
    const gentle = shoved(ledge([0, 0, 0, 1, 2, 0, 0]), 6, 6, 1, 1);
    assert.deepEqual(eventsOf(gentle.events, "pushed")[0]!.to, { x: 4, y: 2 }, "up gentle steps, the whole way");
    // A ruleset that says nothing about falling notes the fall and nothing more.
    const plainLedge = drawn(".......", ".......", ".......", ".......", ".......", ".......");
    plainLedge.elevation = plainLedge.tiles.map((row, y) => row.map((_, x) => (y === 2 && x < 3 ? 2 : 0)));
    const noRule = shove(at({ x: 1, y: 2 }, { x: 2, y: 2 }, plainLedge), 6, 6, 1, 1);
    assert.deepEqual(eventsOf(noRule.events, "fell"), [{ type: "fell", targetId: "ash", levels: 2 }]);
    assert.deepEqual(
      eventsOf(noRule.events, "damage").filter((event) => event.targetId === "ash"),
      [],
      "no rule, no harm",
    );
    // Reach: the next cell unless the contest says further.
    const apart = at({ x: 1, y: 2 }, { x: 3, y: 2 });
    assert.deepEqual(
      rulesetOptionTargets(ember, apart, "juno", { id: "contest:grab", targets: { side: "enemy", count: 1 } }),
      [],
    );
    assert.deepEqual(eventsOf(act(ember, apart, grab(), 6, 6, 1, 1).events, "refused")[0]!.reason, "out-of-reach");
    const long = variant(emberText, (doc) => (contestOf(doc, "grab").reach = 4));
    const reaching = fight(long, [hound({ brawn: 2 })], {
      grid: drawn(".......", "......."),
      placements: { juno: { x: 1, y: 1 }, ash: { x: 3, y: 1 } },
    });
    assert.deepEqual(
      rulesetOptionTargets(long, reaching, "juno", { id: "contest:grab", targets: { side: "enemy", count: 1 } }),
      ["ash"],
    );
  }

  // ── In place of a strike ──
  {
    // A 5e fighter whose Attack action buys two strikes grapples with the first and swings with the second.
    const fighter = (): RulesetCombatantInput => ({
      id: "juno",
      name: "Juno",
      side: "party",
      build: build({
        abilities: { str: 18, dex: 14, con: 16, int: 10, wis: 10, cha: 10 },
        skills: { athletics: "proficient" },
        fields: { level: 7, ac: 18, speed: 30, hp_max: 60, attacks_per_action: 2 },
        lists: {
          attacks: [
            { name: "Longsword", ability: "str", proficient: true, bonus: 0, damage: "1d8", damage_type: "slashing" },
          ],
        },
      }),
      live: {},
    });
    const state = createRulesetEncounter({
      definition: fiveE,
      seed: 7,
      combatants: [
        fighter(),
        {
          id: "ash",
          name: "Ash",
          side: "enemy",
          block: { health: 20, defense: 10, initiativeModifier: 0, actions: [] },
        },
      ],
      roller: dice(20, 1),
    });
    const juno5e = rulesetCombatant(state, "juno")!;
    assert.equal(juno5e.checks?.might, 4 + 3, "Athletics off the sheet: Strength +4 and proficiency +3");
    assert.equal(juno5e.actions.find((action) => action.id === "contest:grapple")?.strikes, 2);
    const grappled = act(fiveE, state, { actorId: "juno", optionId: "contest:grapple", targetIds: ["ash"] }, 15, 2);
    assert.equal(rulesetCombatant(grappled.state, "juno")!.strikesLeft, 1);
    const swing = rulesetCombatOptions(fiveE, grappled.state, "juno").find((option) => option.label === "Longsword");
    assert.ok(swing && swing.budget === undefined && swing.strikes === 1, "the second strike costs nothing more");
    // And swung: it lands, takes the strike out of hand, and spends nothing more of the Action.
    const actionLeft = rulesetCombatant(grappled.state, "juno")!.budgets.action;
    const swung = act(fiveE, grappled.state, { actorId: "juno", optionId: swing!.id, targetIds: ["ash"] }, 18, 5);
    assert.deepEqual(eventsOf(swung.events, "refused"), []);
    assert.equal(eventsOf(swung.events, "attack")[0]?.outcome, "hit");
    assert.equal(rulesetCombatant(swung.state, "juno")!.strikesLeft, undefined, "the last strike in hand is spent");
    assert.equal(rulesetCombatant(swung.state, "juno")!.budgets.action, actionLeft, "and no more of the Action");
    // Escaping is not one of those: the 5e reference says it takes the whole action.
    assert.equal(juno5e.actions.find((action) => action.id === "contest:escape")?.strikes, undefined);
  }

  // ── Opponents nobody wrote ──
  {
    const tier = ember.combat!.threat!.tiers[0]!;
    const held = clampRulesetStatBlock(
      ember,
      {
        health: 6,
        defense: 5,
        initiativeModifier: 0,
        checks: { brawn: 40, heft: 9 },
        actions: [{ name: "Maul", budget: "act", toHit: 1, damage: { count: 1, sides: 6, flat: 0 } }],
      },
      tier.id,
    );
    const cap = tier.toHit + 2;
    assert.deepEqual(
      held.block.checks,
      { brawn: cap },
      "held to the tier's to-hit, and a check it does not have dropped",
    );
    assert.ok(
      held.adjusted.some((line) => /heft/.test(line)) && held.adjusted.some((line) => /brawn is now/.test(line)),
    );
    const built = rulesetCombatant(fight(ember, [hound({ brawn: 2 })]), "ash")!;
    built.checks = { brawn: 99, wits: 0 };
    holdRulesetCombatant(ember, built, ember.combat!.threat!.tiers[0]!);
    assert.equal(built.checks.brawn, cap);
  }

  // ── A ruleset with no contests fights as it did ──
  {
    const plain = variant(emberText, (doc) => {
      delete doc.combat.checks;
      delete doc.combat.contests;
    });
    const state = fight(plain);
    for (const combatant of state.combatants) {
      assert.equal("checks" in combatant, false);
      assert.ok(!combatant.actions.some((action) => action.kind === "contest"));
    }
  }

  // ── What the log says ──
  {
    const t = ((key: string, params: Record<string, unknown> = {}) =>
      (english[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(params[name] ?? ""))) as never;
    const won = act(ember, fight(ember), grab(), 6, 6, 1, 1);
    const view = {
      combatants: won.state.combatants.map((combatant) => ({ id: combatant.id, name: combatant.name })),
    } as never;
    const names = rulesetCombatNames(ember, view, t);
    assert.equal(
      rulesetCombatEventLine(eventsOf(won.events, "contest")[0]!, names, t),
      "Juno tries Grab on Ash-hound: 12 (6 + 6) + 3 = 15 with Brawn against 2 (1 + 1) + 2 = 4 with Brawn, and wins.",
    );
    const lost = act(ember, fight(ember), grab(), 1, 1, 6, 6);
    assert.match(rulesetCombatEventLine(eventsOf(lost.events, "contest")[0]!, names, t) ?? "", /, and fails\.$/);
    assert.equal(
      rulesetCombatEventLine(
        { type: "condition", targetId: "ash", condition: "held", active: false, reason: "contest" },
        names,
        t,
      ),
      "Ash-hound is no longer Held.",
    );
    // A contest's forecast is its chance to win, in its own group of the menu.
    const option = rulesetCombatOptions(ember, fight(ember), "juno").find((entry) => entry.id === "contest:grab")!;
    assert.match(rulesetOptionForecastText({ ...option, targetIds: ["ash"] }, t), /^\d+% to win$/);
    assert.ok((RULESET_MENU_KINDS as readonly string[]).includes("contest"));
  }

  // ── Every new key needs 1.43 to install ──
  {
    const manifest = (minor: number) => ({
      schemaVersion: 2,
      capabilityApi: { major: 1, minor },
      builtAgainst: { engineVersion: "2.4.6", engineCommit: "0".repeat(40) },
      id: "ruleset-test",
      name: "Test",
      version: "0.1.0",
      description: "A packaged ruleset.",
      engine: { min: "2.4.6", maxExclusive: "4.0.0" },
      kind: ["ruleset"],
      entrypoints: {},
      contributions: { assets: { paths: ["ruleset.json"] } },
      files: [{ path: "ruleset.json", sha256: "0".repeat(64), bytes: 10 }],
      permissions: [],
      restartRequired: false,
    });
    const issue = /requires schemaVersion 2 and capabilityApi 1\.43 or newer/;
    const documents = [
      { combat: { checks: [{ id: "c", label: "C", value: { const: 1 } }] } },
      { combat: { contests: [] } },
      { catalogs: [{ id: "b", holds: "creatures", entries: [{ id: "x", creature: { checks: { c: 1 } } }] }] },
    ];
    for (const document of documents) {
      assert.match(
        getCapabilityPackageInstallIssue(manifest(42) as never, document) ?? "",
        issue,
        JSON.stringify(document),
      );
    }
    assert.equal(getCapabilityPackageInstallIssue(manifest(43) as never, documents[0]!), null);
    assert.equal(getCapabilityPackageInstallIssue(manifest(43) as never, documents[1]!), null);
  }

  // ── Against the target's own DC, with four results (1.862): the keys and where they work ──
  // The 5e reference read with the 2e Remaster rules' four degrees, a frightened that holds a number,
  // and checks for Intimidation and Perception beside its Athletics.
  const fourResults = (doc: Record<string, any>) => {
    doc.resolution.outcomes = {
      by: "margin",
      naturals: "shift",
      tiers: [
        { id: "critical_success", label: "Critical success", atLeast: 10, success: true, critical: true },
        { id: "success", label: "Success", atLeast: 0, success: true },
        { id: "failure", label: "Failure", atLeast: -9 },
        { id: "critical_failure", label: "Critical failure", critical: true },
      ],
    };
    Object.assign(doc.combat.attackRoll, { naturals: { max: "none", min: "none" }, outcomes: "resolution" });
    delete doc.combat.attackRoll.advantage;
    doc.combat.conditions.find((one: { condition: string }) => one.condition === "frightened").value = { max: 4 };
    doc.combat.checks.push(
      { id: "presence", label: "Intimidation", value: { skillMod: "intimidation" } },
      { id: "notice", label: "Perception", value: { skillMod: "perception" } },
    );
  };
  const trip = () => ({
    id: "trip",
    label: "Trip",
    budget: "action",
    strike: true,
    attacker: { checks: ["might"] },
    defenderDc: { save: "dex_save" },
    onWin: { applies: [{ condition: "prone" }] },
    onCriticalWin: { applies: [{ condition: "prone" }], damage: { dice: "1d6", type: "bludgeoning" } },
    onCriticalLoss: { appliesToActor: [{ condition: "prone" }] },
  });
  const shove = () => ({
    id: "shove",
    label: "Shove",
    budget: "action",
    strike: true,
    attacker: { checks: ["might"] },
    defenderDc: { save: "str_save", base: 10 },
    onWin: { push: 5 },
    onCriticalWin: { push: 10 },
    onCriticalLoss: { appliesToActor: [{ condition: "prone" }] },
  });
  const demoralize = () => ({
    id: "demoralize",
    label: "Demoralize",
    budget: "action",
    attacker: { checks: ["presence"] },
    defenderDc: { save: "wis_save" },
    onWin: { applies: [{ condition: "frightened", value: 1 }] },
    onCriticalWin: { applies: [{ condition: "frightened", value: 2 }] },
  });
  const feint = () => ({
    id: "feint",
    label: "Feint",
    budget: "action",
    attacker: { checks: ["presence"] },
    defenderDc: { check: "notice" },
    onWin: { applies: [{ condition: "blinded", rounds: 1 }] },
  });
  const withContests =
    (contests: unknown[], four = true) =>
    (doc: Record<string, any>) => {
      if (four) fourResults(doc);
      doc.combat.contests = contests;
    };

  {
    // Accepted: Trip, Shove, Demoralize and Feint in a four-result fight; a DC left without `base` reads 10.
    const fourWay = variant(
      fiveEText,
      withContests([trip(), shove(), demoralize(), feint()]),
      "Trip, Shove, Demoralize and Feint",
    );
    const contests = fourWay.combat!.contests!;
    assert.deepEqual(contests[0]!.defenderDc, { save: "dex_save", base: 10 });
    assert.deepEqual(contests[3]!.defenderDc, { check: "notice", base: 10 });
    assert.deepEqual(contests[0]!.onCriticalWin?.damage, { dice: "1d6", type: "bludgeoning" });
    assert.deepEqual(contests[2]!.onCriticalWin?.applies, [{ condition: "frightened", value: 2 }]);
    assert.deepEqual(contests[1]!.onCriticalLoss, { appliesToActor: [{ condition: "prone" }] });
    // A two-result fight reads `defenderDc` as won or lost, like `difficulty`.
    const twoWay = variant(
      fiveEText,
      withContests([{ ...trip(), onCriticalWin: undefined, onCriticalLoss: undefined }], false),
      "a DC in a two-result fight",
    );
    assert.deepEqual(twoWay.combat!.contests![0]!.defenderDc, { save: "dex_save", base: 10 });
    // A pin's own conditions on both sides may carry a number too, beside a bare id.
    variant(
      fiveEText,
      withContests([
        {
          ...demoralize(),
          onWin: { both: { applies: ["prone", { condition: "frightened", value: 1 }], whileTargetHolds: "grappled" } },
        },
      ]),
      "both sides' conditions with a number",
    );

    const refusedWith = (contests: unknown[], pattern: RegExp, why: string, four = true) =>
      refuses(fiveEText, withContests(contests, four), pattern, why);
    // One of `defender`, `difficulty` and `defenderDc`.
    const oneOf =
      /contests\.0\.difficulty: A contest is rolled against a "defender", a fixed "difficulty" or the target's own "defenderDc": one of them/;
    refusedWith([{ ...trip(), defender: { checks: ["might"] } }], oneOf, "a DC beside a defender");
    refusedWith([{ ...trip(), difficulty: 15 }], oneOf, "a DC beside a difficulty");
    refusedWith([{ ...trip(), defenderDc: undefined }], oneOf, "nothing to roll against");
    // A DC from a save or a check, never both or neither.
    const saveOrCheck = /contests\.0\.defenderDc: A target's own DC is read off one "save" or one "check"/;
    refusedWith([{ ...trip(), defenderDc: { save: "dex_save", check: "notice" } }], saveOrCheck, "save and check");
    refusedWith([{ ...trip(), defenderDc: { base: 12 } }], saveOrCheck, "neither save nor check");
    // Unknown ids.
    refusedWith(
      [{ ...trip(), defenderDc: { save: "luck_save" } }],
      /contests\.0\.defenderDc\.save: Unknown save "luck_save"/,
      "an unknown save",
    );
    refusedWith(
      [{ ...feint(), defenderDc: { check: "sniff" } }],
      /contests\.0\.defenderDc\.check: Unknown contest check "sniff"/,
      "an unknown check",
    );
    // A hold's escape DC is what a `pulls` or `from` contest is rolled against.
    refusedWith(
      [{ ...feint(), from: { holding: "grappled" }, onWin: { ends: [{ condition: "grappled", on: "actor" }] } }],
      /contests\.0\.defenderDc: A contest that breaks free or pulls is rolled against its hold's escape DC/,
      "a DC on breaking free",
    );
    refusedWith(
      [{ ...feint(), pulls: true, targetHolds: "grappled" }],
      /contests\.0\.defenderDc: A contest that breaks free or pulls is rolled against its hold's escape DC/,
      "a DC on pulling somebody out",
    );
    // A pool fight has no total to meet a DC with.
    {
      const doc = JSON.parse(read("../../../../docs/examples/rulesets/gravewatch.json"));
      delete doc.combat.initiative.each;
      doc.combat.checks = [{ id: "might", label: "Might", value: { abilityMod: "sinew" } }];
      doc.combat.contests = [
        {
          id: "trip",
          label: "Trip",
          budget: "act",
          attacker: { checks: ["might"] },
          defenderDc: { check: "might" },
          onWin: { applies: [{ condition: doc.sheet.live.conditions[0].id }] },
        },
      ];
      const parsed = parseRulesetDefinition(doc);
      assert.ok(
        !parsed.ok &&
          parsed.issues.some((issue) => /contests\.0\.defenderDc: A pool fight counts successes/.test(issue)),
        `a DC in a pool fight: ${parsed.ok ? "accepted" : parsed.issues.join(" | ")}`,
      );
    }
    // Critical results need four results, a fixed number, and no hold.
    refusedWith(
      [{ ...trip(), onCriticalLoss: undefined }],
      /contests\.0\.onCriticalWin: A critical result needs a fight that reads four results \(combat\.attackRoll\.outcomes "resolution"\)/,
      "a critical win in a two-result fight",
      false,
    );
    refusedWith(
      [{ ...trip(), onCriticalWin: undefined }],
      /contests\.0\.onCriticalLoss: A critical result needs a fight that reads four results/,
      "a critical loss in a two-result fight",
      false,
    );
    refusedWith(
      [{ ...trip(), defenderDc: undefined, defender: { checks: ["agility"] } }],
      /contests\.0\.onCriticalLoss: A critical result is read against a fixed number \("defenderDc" or "difficulty"\), not a defender's roll/,
      "a critical loss when the target rolls",
    );
    refusedWith(
      [{ ...trip(), defenderDc: undefined, difficulty: 15, from: { holding: "grappled" } }],
      /contests\.0\.onCriticalWin: A contest that breaks free or pulls can't have a critical result/,
      "a critical win on breaking free",
    );
    refusedWith(
      [{ ...trip(), defenderDc: undefined, difficulty: 15, pulls: true, targetHolds: "grappled" }],
      /contests\.0\.onCriticalLoss: A contest that breaks free or pulls can't have a critical result/,
      "a critical loss on pulling somebody out",
    );
    // A number goes on a condition that holds one, no higher than its max.
    refusedWith(
      [{ ...trip(), onWin: { applies: [{ condition: "prone", value: 1 }] } }],
      /contests\.0\.onWin\.applies\.0\.value: "prone" holds no value/,
      "a number on a condition with none",
    );
    refusedWith(
      [{ ...demoralize(), onCriticalWin: { applies: [{ condition: "frightened", value: 5 }] } }],
      /contests\.0\.onCriticalWin\.applies\.0\.value: "frightened" holds a value of 4 at most, not 5/,
      "a number past the max",
    );
    refusedWith(
      [{ ...trip(), onCriticalLoss: { appliesToActor: [{ condition: "prone", value: 2 }] } }],
      /contests\.0\.onCriticalLoss\.appliesToActor\.0\.value: "prone" holds no value/,
      "a number on the actor's condition with none",
    );
    refusedWith(
      [
        {
          ...demoralize(),
          onWin: { both: { applies: [{ condition: "frightened", value: 9 }], whileTargetHolds: "grappled" } },
        },
      ],
      /contests\.0\.onWin\.both\.applies\.0\.value: "frightened" holds a value of 4 at most, not 9/,
      "a number past the max on both sides",
    );
    refusedWith(
      [{ ...trip(), onCriticalLoss: { appliesToActor: [{ condition: "tumbled" }] } }],
      /contests\.0\.onCriticalLoss\.appliesToActor\.0\.condition: Unknown condition "tumbled"/,
      "an unknown condition on the actor",
    );
    // Damage names dice or a flat amount, of a type the fight knows.
    refusedWith(
      [{ ...trip(), onCriticalWin: { damage: { type: "bludgeoning" } } }],
      /contests\.0\.onCriticalWin\.damage: A contest's damage must name dice, a flat amount, or both/,
      "damage of no amount",
    );
    refusedWith(
      [{ ...trip(), onCriticalWin: { damage: { flat: 2, type: "sorrow" } } }],
      /contests\.0\.onCriticalWin\.damage\.type: Unknown damage type "sorrow"/,
      "damage of an unknown type",
    );
    // Both sides' conditions and the condition they last while held are the ruleset's own, on either result.
    for (const key of ["onWin", "onCriticalWin"] as const) {
      const both = (applies: unknown[], whileTargetHolds = "grappled") => ({
        ...demoralize(),
        [key]: { both: { applies, whileTargetHolds } },
      });
      refusedWith(
        [both(["tumbled"])],
        new RegExp(`contests\\.0\\.${key}\\.both\\.applies\\.0: Unknown condition "tumbled"`),
        `an unknown bare id on both sides (${key})`,
      );
      refusedWith(
        [both([{ condition: "tumbled" }])],
        new RegExp(`contests\\.0\\.${key}\\.both\\.applies\\.0\\.condition: Unknown condition "tumbled"`),
        `an unknown condition on both sides (${key})`,
      );
      refusedWith(
        [both(["prone"], "tangled")],
        new RegExp(`contests\\.0\\.${key}\\.both\\.whileTargetHolds: Unknown condition "tangled"`),
        `an unknown condition to last while held (${key})`,
      );
      // What a push reads off the sheet is something the sheet has.
      refusedWith(
        [{ ...shove(), [key]: { pushRead: { derived: "reach_far" } } }],
        new RegExp(`contests\\.0\\.${key}\\.pushRead\\.derived: Unknown derived value "reach_far"`),
        `a push read off nothing (${key})`,
      );
    }
    variant(
      fiveEText,
      withContests([{ ...shove(), onCriticalWin: { pushRead: { const: 5 } } }]),
      "a push read as a constant",
    );
  }

  // ── Against the target's own DC, with four results (1.862): the roll and its results ──
  {
    // A fighter with Athletics and Intimidation +7 against a target with +5 on each save and Perception +3.
    // Every contest strikes or not as the 2e rules say, the turn has three actions, and a later strike of
    // the turn takes -5. Clumsy and fumbling are -1 of one kind to saves, the first to Reflex only;
    // steadied is +1 and inspired +10 held back until a check falls short.
    const topple = () => ({ ...trip(), id: "topple", label: "Topple", onCriticalWin: undefined });
    const brace = () => ({
      id: "brace",
      label: "Brace",
      budget: "action",
      attacker: { checks: ["might"] },
      difficulty: 30,
      onWin: { applies: [{ condition: "prone" }] },
    });
    const wrestle = () => ({
      id: "wrestle",
      label: "Wrestle",
      budget: "action",
      attacker: { checks: ["might"] },
      defender: { checks: ["might"] },
      onWin: { applies: [{ condition: "grappled" }] },
    });
    const rules = (contests: unknown[], four = true, extra?: (doc: Record<string, any>) => void) =>
      variant(
        fiveEText,
        (doc) => {
          withContests(contests, four)(doc);
          doc.combat.attackRoll.multipleAttack = { steps: [-5, -10] };
          doc.combat.economy.budgets[0].count = 3;
          doc.sheet.live.conditions.push(
            { id: "clumsy", label: "Clumsy" },
            { id: "fumbling", label: "Fumbling" },
            { id: "steadied", label: "Steadied" },
            { id: "inspired", label: "Inspired" },
            { id: "reliable", label: "Reliable" },
            { id: "mighty", label: "Mighty" },
          );
          doc.combat.conditions.push(
            { condition: "clumsy", modifiers: [{ to: "saves", flat: -1, kind: "status", saves: ["dex_save"] }] },
            { condition: "fumbling", modifiers: [{ to: "saves", flat: -1, kind: "status" }] },
            { condition: "steadied", modifiers: [{ to: "checks", flat: 1, rescue: true }] },
            { condition: "inspired", modifiers: [{ to: "checks", flat: 10, rescue: true }] },
            { condition: "reliable", checkFloor: { face: 10 } },
            { condition: "mighty", checkFloor: { total: { const: 30 } } },
          );
          extra?.(doc);
        },
        "the contests rolled against a DC",
      );
    // A pin: on both sides while the target is grappled, one with a number and one without.
    const pin = () => ({
      id: "pin",
      label: "Pin",
      budget: "action",
      attacker: { checks: ["might"] },
      defender: { checks: ["might"] },
      targetHolds: "grappled",
      onWin: {
        both: { applies: ["restrained", { condition: "frightened", value: 2 }], whileTargetHolds: "grappled" },
      },
    });
    const four = rules([trip(), shove(), demoralize(), feint(), topple(), brace(), wrestle(), pin()]);
    const two = rules([{ ...trip(), onCriticalWin: undefined, onCriticalLoss: undefined }], false);
    const sword = {
      id: "sword",
      name: "Sword",
      budget: "action",
      toHit: 7,
      reach: 5,
      damage: { count: 1, sides: 6, flat: 0 },
    };
    // An answer to being hit, so a blow that lands shows; what a contest deals is no blow.
    const parry = {
      id: "parry",
      name: "Parry",
      budget: "reaction",
      self: true,
      reaction: { on: "hit" },
      applies: [{ condition: "parrying", duration: { rounds: 1 }, endsAfter: "attacked" }],
    };
    const opened = (definition: RulesetDefinition, targetActions: unknown[] = [parry]) => {
      const state = createRulesetEncounter({
        definition,
        seed: 1,
        roller: () => 10,
        combatants: [
          {
            id: "fighter",
            name: "Fighter",
            side: "party",
            block: {
              health: 40,
              defense: 18,
              initiativeModifier: 0,
              speed: 30,
              checks: { might: 7, presence: 7 },
              actions: [sword],
            },
          },
          {
            id: "target",
            name: "Target",
            side: "enemy",
            block: {
              health: 30,
              defense: 10,
              initiativeModifier: 0,
              speed: 30,
              saves: { dex_save: 5, str_save: 5, wis_save: 5 },
              checks: { notice: 3 },
              actions: targetActions,
            },
          },
          {
            id: "blank",
            name: "Blank",
            side: "enemy",
            block: { health: 30, defense: 10, initiativeModifier: 0, speed: 30, actions: [] },
          },
        ] as RulesetCombatantInput[],
        board: {
          grid: drawn("......", "......"),
          placements: { fighter: { x: 0, y: 0 }, target: { x: 1, y: 0 }, blank: { x: 0, y: 1 } },
        },
      });
      state.order = ["fighter", "target", "blank"];
      state.turn = 0;
      return state;
    };
    const who = (state: RulesetEncounterState, id: string) => rulesetCombatant(state, id)!;
    const holds = (state: RulesetEncounterState, id: string, condition: string) =>
      who(state, id).tracked.filter((entry) => entry.condition === condition);
    const roll = (
      definition: RulesetDefinition,
      state: RulesetEncounterState,
      contest: string,
      at: string,
      ...faces: number[]
    ) => {
      const step = applyRulesetCombatChoice(
        definition,
        state,
        { actorId: "fighter", optionId: `contest:${contest}`, targetIds: [at] },
        dice(...faces),
      );
      assert.deepEqual(eventsOf(step.events, "refused"), [], `${contest} was refused`);
      return step;
    };
    const tripped = (state: RulesetEncounterState, ...faces: number[]) => {
      const step = roll(four, state, "trip", "target", ...faces);
      return { step, contest: eventsOf(step.events, "contest")[0]! };
    };
    const reflex = { kind: "save", id: "dex_save" };

    // The worked examples, DC 15: 25 is a critical success, 15 a success, 14 a failure, and 8 off a 1 a
    // failure by 7 moved down to a critical failure.
    {
      const { step, contest } = tripped(opened(four), 18, 4);
      assert.deepEqual(contest, {
        type: "contest",
        actorId: "fighter",
        targetId: "target",
        optionId: "contest:trip",
        label: "Trip",
        attacker: { check: "might", rolls: [18], modifier: 7, total: 25 },
        defender: { check: "", rolls: [], modifier: 15, total: 15 },
        difficulty: 15,
        against: reflex,
        band: "critical_success",
        winner: "actor",
      });
      assert.equal(holds(step.state, "target", "prone")[0]?.source, "fighter");
      // 1d6 bludgeoning once, never doubled, and no blow: nothing the target does when hit.
      const [damage] = eventsOf(step.events, "damage");
      assert.deepEqual(
        [damage?.targetId, damage?.sourceId, damage?.rolls, damage?.amount, damage?.damageType, damage?.critical],
        ["target", "fighter", [4], 4, "bludgeoning", undefined],
      );
      assert.equal(damage!.health, 26);
      assert.equal(eventsOf(step.events, "attack").length, 0);
      assert.equal(step.state.window, undefined, "nobody is asked to answer a hit");
      // Whereas a sword that hits is a blow the target is asked about.
      const swung = applyRulesetCombatChoice(
        four,
        opened(four),
        {
          actorId: "fighter",
          optionId: who(opened(four), "fighter").actions.find((a) => a.label === "Sword")!.id,
          targetIds: ["target"],
        },
        dice(15, 3),
      );
      assert.equal(swung.state.window?.waiting[0], "target", "the control: a hit may be answered");
    }
    {
      const { step, contest } = tripped(opened(four), 8);
      assert.deepEqual([contest.attacker.total, contest.band, contest.winner], [15, "success", "actor"]);
      assert.equal(holds(step.state, "target", "prone").length, 1);
      assert.equal(eventsOf(step.events, "damage").length, 0);
    }
    {
      const { step, contest } = tripped(opened(four), 7);
      assert.deepEqual([contest.attacker.total, contest.band, contest.winner], [14, "failure", "target"]);
      assert.deepEqual(eventsOf(step.events, "condition"), []);
      assert.equal(eventsOf(step.events, "damage").length, 0);
    }
    {
      const { step, contest } = tripped(opened(four), 1);
      assert.deepEqual([contest.attacker.total, contest.band, contest.winner], [8, "critical_failure", "target"]);
      assert.equal(holds(step.state, "fighter", "prone")[0]?.source, "fighter", "the one tripping falls");
      assert.deepEqual(holds(step.state, "target", "prone"), []);
    }

    // The second strike of the turn takes -5: a die of 8 totals 10, a failure.
    {
      const first = tripped(opened(four), 7).step.state;
      const { contest } = tripped(first, 8);
      assert.deepEqual([contest.attacker.total, contest.band, contest.winner], [10, "failure", "target"]);
    }

    // Clumsy and fumbling are one kind: Reflex is 1 lower, not 2, so the DC is 14 and 7 succeeds.
    {
      const state = opened(four);
      who(state, "target").tracked.push({ condition: "clumsy", rounds: null }, { condition: "fumbling", rounds: null });
      const { step, contest } = tripped(state, 7);
      assert.deepEqual([contest.difficulty, contest.band, contest.winner], [14, "success", "actor"]);
      assert.equal(holds(step.state, "target", "prone").length, 1);
    }

    // Demoralize against Will: frightened 1 on a success, 2 on a critical success.
    {
      const once = roll(four, opened(four), "demoralize", "target", 8);
      assert.deepEqual(eventsOf(once.events, "contest")[0]!.against, { kind: "save", id: "wis_save" });
      assert.equal(rulesetConditionPoints(four, who(once.state, "target"), "frightened"), 1);
      const twice = roll(four, opened(four), "demoralize", "target", 18);
      assert.equal(eventsOf(twice.events, "contest")[0]!.band, "critical_success");
      assert.equal(rulesetConditionPoints(four, who(twice.state, "target"), "frightened"), 2);
    }

    // Feint against Perception, a check: DC 13.
    {
      const step = roll(four, opened(four), "feint", "target", 6);
      const contest = eventsOf(step.events, "contest")[0]!;
      assert.deepEqual(
        [contest.difficulty, contest.against, contest.band],
        [13, { kind: "check", id: "notice" }, "success"],
      );
      assert.equal(holds(step.state, "target", "blinded").length, 1);
    }

    // Shove: a cell away on a success, two on a critical success, and the shover prone on a critical failure.
    {
      const at = (step: { state: RulesetEncounterState }) => {
        const { x, y } = who(step.state, "target");
        return { x, y };
      };
      assert.deepEqual(at(roll(four, opened(four), "shove", "target", 8)), { x: 2, y: 0 });
      assert.deepEqual(at(roll(four, opened(four), "shove", "target", 18)), { x: 3, y: 0 });
      const fell = roll(four, opened(four), "shove", "target", 1);
      assert.deepEqual(at(fell), { x: 1, y: 0 });
      assert.equal(holds(fell.state, "fighter", "prone").length, 1);
    }

    // With no critical success of its own, a critical success does what a success does.
    {
      const step = roll(four, opened(four), "topple", "target", 18);
      assert.equal(eventsOf(step.events, "contest")[0]!.band, "critical_success");
      assert.equal(holds(step.state, "target", "prone").length, 1);
      assert.equal(eventsOf(step.events, "damage").length, 0);
    }

    // A bonus held back lifts 14 to 15: read after it, a success. A failure turned into a success outright
    // is a plain success, even off a 1.
    {
      const state = opened(four);
      who(state, "fighter").tracked.push({ condition: "steadied", rounds: null });
      const { contest } = tripped(state, 7);
      assert.deepEqual([contest.attacker.total, contest.band, contest.winner], [15, "success", "actor"]);
      const lucky = opened(four);
      who(lucky, "fighter").actions.push({
        id: "luck",
        kind: "ability",
        label: "Lucky Grip",
        budget: "action",
        free: true,
        rescue: { roll: "checks", by: "success" },
      } as never);
      const turned = tripped(lucky, 1);
      assert.equal(eventsOf(turned.step.events, "rescued")[0]?.label, "Lucky Grip");
      assert.deepEqual([turned.contest.band, turned.contest.winner], ["success", "actor"]);
      assert.equal(holds(turned.step.state, "target", "prone").length, 1);
      assert.deepEqual(holds(turned.step.state, "fighter", "prone"), []);
      assert.equal(eventsOf(turned.step.events, "damage").length, 0, "a success, not the critical one");
    }

    // A target with no number for that save adds nothing: DC 10.
    {
      const step = roll(four, opened(four), "trip", "blank", 3);
      const contest = eventsOf(step.events, "contest")[0]!;
      assert.deepEqual([contest.difficulty, contest.band], [10, "success"]);
    }

    // A critical failure whose condition is put on again, or cannot land, does what putting it on always does
    // there, and nothing else: prone again is prone refreshed, and one immune is told so.
    {
      const state = opened(four);
      who(state, "fighter").tracked.push({ condition: "prone", source: "fighter", rounds: null });
      const { step } = tripped(state, 1);
      assert.deepEqual(
        step.events.map((event) => event.type),
        ["budget", "contest", "condition"],
      );
      assert.deepEqual(eventsOf(step.events, "condition"), [
        { type: "condition", targetId: "fighter", condition: "prone", active: true, reason: "applied" },
      ]);
      assert.equal(holds(step.state, "fighter", "prone").length, 1);
      assert.deepEqual(holds(step.state, "target", "prone"), []);
      const steady = opened(four);
      who(steady, "fighter").block!.conditionImmunities = ["prone"];
      const kept = tripped(steady, 1).step;
      assert.deepEqual(eventsOf(kept.events, "condition"), [
        { type: "condition", targetId: "fighter", condition: "prone", active: false, reason: "immune" },
      ]);
      assert.deepEqual(holds(kept.state, "fighter", "prone"), []);
    }

    // A pin puts its conditions on both sides, one at the number it names. An encounter saved before a pin's
    // entries could carry a number holds them as bare ids, and still puts them on.
    {
      const pinned = (state: RulesetEncounterState) => {
        who(state, "target").tracked.push({ condition: "grappled", source: "fighter", rounds: null });
        return roll(four, state, "pin", "target", 15, 1).state;
      };
      const now = pinned(opened(four));
      for (const id of ["target", "fighter"]) {
        assert.equal(holds(now, id, "restrained").length, 1, `${id} restrained`);
        assert.equal(rulesetConditionPoints(four, who(now, id), "frightened"), 2, `${id} frightened 2`);
      }
      const saved = opened(four);
      const action = who(saved, "fighter").actions.find((one) => one.id === "contest:pin")!;
      (action.contest!.both as { applies: unknown[] }).applies = ["restrained"];
      const old = pinned(saved);
      assert.equal(holds(old, "target", "restrained").length, 1, "a bare id from an old save goes on");
      assert.equal(holds(old, "fighter", "restrained").length, 1);
      assert.equal(holds(old, "target", "restrained")[0]!.whileHeld?.condition, "grappled");
      // A bare id is kept as a bare id in the encounter, so a pin written without numbers saves as before.
      assert.deepEqual(who(opened(four), "fighter").actions.find((one) => one.id === "contest:pin")!.contest!.both, {
        applies: ["restrained", { condition: "frightened", value: 2 }],
        whileTargetHolds: "grappled",
      });
      const bare = rules(
        [{ ...pin(), onWin: { both: { applies: ["restrained"], whileTargetHolds: "grappled" } } }],
        false,
      );
      assert.deepEqual(
        who(opened(bare), "fighter").actions.find((one) => one.id === "contest:pin")!.contest!.both?.applies,
        ["restrained"],
      );
    }

    // Taking dice off the roll after it is made moves the result with the total: 16 lowered by 2 to 14 against
    // DC 15 is a failure, and nothing goes on.
    {
      const state = opened(four);
      who(state, "target").actions.push({
        id: "jeer",
        kind: "debuff",
        label: "Jeer",
        budget: "reaction",
        free: true,
        targets: "enemy",
        range: 60,
        lowersRoll: { count: 1, sides: 6, flat: 0, also: ["checks"] },
      } as never);
      const { step, contest } = tripped(state, 9, 2);
      assert.deepEqual(eventsOf(step.events, "lowered")[0]?.total, 14);
      assert.deepEqual([contest.attacker.total, contest.band, contest.winner], [14, "failure", "target"]);
      assert.deepEqual(holds(step.state, "target", "prone"), []);
      assert.deepEqual(holds(step.state, "fighter", "prone"), [], "a failure, not the critical one");
    }

    // A bonus held back is spent by the result it would bring, not the bare number. Against DC 8, a 1 that
    // totals 8 still fails, and 10 more makes it a success; against DC 30, a 20 that totals 27 already
    // succeeds, so the 10 is kept.
    {
      const inspired = (save: number) => {
        const state = opened(four);
        who(state, "fighter").tracked.push({ condition: "inspired", rounds: null });
        who(state, "target").saves.dex_save = save;
        return state;
      };
      const low = tripped(inspired(-2), 1);
      assert.deepEqual(
        [low.contest.attacker.total, low.contest.band, low.contest.winner],
        [18, "success", "actor"],
        "the 10 turns a 1 that met the DC",
      );
      assert.deepEqual(holds(low.step.state, "fighter", "inspired"), []);
      const high = tripped(inspired(20), 20);
      assert.deepEqual(
        [high.contest.attacker.total, high.contest.band, high.contest.winner],
        [27, "success", "actor"],
        "a 20 short of the DC already succeeds",
      );
      assert.equal(holds(high.step.state, "fighter", "inspired").length, 1, "and the 10 is kept");
    }
    // Where a success needs a margin far past the DC, a bonus held back whose most reaches it is still spent:
    // 2 + 7 against DC 10, a success at 150 over, and 10d20 held back.
    {
      const far = variant(
        fiveEText,
        (doc) => {
          withContests([trip()])(doc);
          doc.resolution.outcomes.tiers = [
            { id: "critical_success", label: "Critical success", atLeast: 300, success: true, critical: true },
            { id: "success", label: "Success", atLeast: 150, success: true },
            { id: "failure", label: "Failure", atLeast: -9 },
            { id: "critical_failure", label: "Critical failure", critical: true },
          ];
          doc.sheet.live.conditions.push({ id: "surging", label: "Surging" });
          doc.combat.conditions.push({
            condition: "surging",
            modifiers: [{ to: "checks", dice: "10d20", rescue: true }],
          });
        },
        "a success far past the DC",
      );
      const state = opened(far);
      who(state, "fighter").tracked.push({ condition: "surging", rounds: null });
      who(state, "target").saves.dex_save = 0;
      const step = roll(far, state, "trip", "target", 2, ...Array<number>(10).fill(20));
      const contest = eventsOf(step.events, "contest")[0]!;
      assert.deepEqual([contest.attacker.total, contest.band, contest.winner], [209, "success", "actor"]);
      assert.deepEqual(holds(step.state, "fighter", "surging"), [], "the dice held back were spent");
    }

    // What a contest deals is harm the target may answer, and harm that sets off what it holds in store for
    // whoever harms it, as any action's damage is; a result that deals none asks nothing.
    {
      const retort = {
        id: "retort",
        name: "Retort",
        budget: "reaction",
        self: true,
        reaction: { on: "harmed" },
        applies: [{ condition: "parrying", duration: { rounds: 1 }, endsAfter: "attacked" }],
      };
      const hurt = tripped(opened(four, [parry, retort]), 18, 4).step;
      assert.deepEqual(
        [hurt.state.window?.trigger.kind, hurt.state.window?.waiting],
        ["harmed", ["target"]],
        "the target may answer being harmed",
      );
      assert.equal(tripped(opened(four, [parry, retort]), 8).step.state.window, undefined, "a success deals nothing");
      // What lasted for the action alone is over once it is, before anybody it hurt is asked, as after a blow.
      {
        const state = opened(four, [parry, retort]);
        who(state, "fighter").tracked.push({ condition: "parrying", rounds: null, thisAction: true });
        const held = tripped(state, 18, 4).step;
        assert.equal(held.state.window?.trigger.kind, "harmed");
        assert.deepEqual(holds(held.state, "fighter", "parrying"), [], "over before the target is asked");
        const passed = applyRulesetCombatChoice(
          four,
          held.state,
          { actorId: "target", optionId: RULESET_PASS_OPTION, targetIds: [], window: held.state.window!.id },
          dice(10),
        );
        assert.equal(passed.state.window, undefined);
        assert.deepEqual(holds(passed.state, "fighter", "parrying"), []);
      }

      const stored = opened(four);
      const target = who(stored, "target");
      target.block = { ...target.block!, stores: { castsOn: { on: "harmed", at: "source" } } } as never;
      target.actions.push({
        id: "glare",
        kind: "debuff",
        label: "Glare",
        budget: "action",
        targets: { side: "enemy", count: 1 },
        applies: [{ condition: "blinded", duration: { rounds: 1 } }],
        storedIn: {},
      } as never);
      target.uses.glare = 1;
      const cast = eventsOf(tripped(stored, 18, 4, 10, 10, 10).step.events, "storedCast");
      assert.deepEqual(
        cast.map((event) => [event.actorId, event.targetId]),
        [["target", "fighter"]],
        "what it holds in store goes off at whoever harmed it",
      );

      // What the harm ended is over before the target is asked: a daze that stops it answering, and that ends
      // when the fighter's side harms it, no longer stops it.
      const dazing = variant(
        fiveEText,
        (doc) => {
          withContests([trip()])(doc);
          doc.sheet.live.conditions.push({ id: "dazed", label: "Dazed" });
          doc.combat.conditions.push({
            condition: "dazed",
            effects: ["cannot-react"],
            endsWhen: ["harmed-by-source-side"],
          });
        },
        "a daze that harm ends",
      );
      const dazed = opened(dazing, [parry, retort]);
      who(dazed, "target").tracked.push({ condition: "dazed", rounds: null, source: "fighter" });
      const woken = roll(dazing, dazed, "trip", "target", 18, 4);
      assert.deepEqual(holds(woken.state, "target", "dazed"), [], "the harm ended the daze");
      assert.deepEqual(
        [woken.state.window?.trigger.kind, woken.state.window?.waiting],
        ["harmed", ["target"]],
        "and the target may answer being harmed",
      );
    }

    // A fixed number with a critical result of its own reads the four results too, and does what each says.
    const heave = {
      id: "heave",
      label: "Heave",
      budget: "action",
      attacker: { checks: ["might"] },
      difficulty: 15,
      onWin: { applies: [{ condition: "prone" }] },
      onCriticalWin: { applies: [{ condition: "prone" }], damage: { dice: "1d6", type: "bludgeoning" } },
      onCriticalLoss: { appliesToActor: [{ condition: "prone" }] },
    };
    const heaving = rules([heave]);
    {
      const high = roll(heaving, opened(heaving), "heave", "target", 18, 4);
      const won = eventsOf(high.events, "contest")[0]!;
      assert.deepEqual(
        [won.difficulty, won.band, won.winner, "against" in won],
        [15, "critical_success", "actor", false],
      );
      assert.equal(holds(high.state, "target", "prone").length, 1);
      assert.equal(eventsOf(high.events, "damage")[0]?.amount, 4);
      const low = roll(heaving, opened(heaving), "heave", "target", 1);
      const lost = eventsOf(low.events, "contest")[0]!;
      assert.deepEqual([lost.band, lost.winner], ["critical_failure", "target"]);
      assert.equal(holds(low.state, "fighter", "prone")[0]?.source, "fighter");
      assert.deepEqual(holds(low.state, "target", "prone"), []);
    }

    // A two-result fight reads the DC as won or lost, met to win, with no result named.
    {
      const won = roll(two, opened(two), "trip", "target", 8);
      const contest = eventsOf(won.events, "contest")[0]!;
      assert.deepEqual(
        [contest.difficulty, contest.against, contest.winner, "band" in contest],
        [15, reflex, "actor", false],
      );
      assert.equal(eventsOf(roll(two, opened(two), "trip", "target", 7).events, "contest")[0]!.winner, "target");
    }

    // A fixed difficulty and a defender's roll, in the same four-result fight, read no result: a 20 short of
    // the number still loses, and neither event names a band or what it was rolled against.
    {
      const braced = eventsOf(roll(four, opened(four), "brace", "target", 20).events, "contest")[0]!;
      assert.deepEqual(braced, {
        type: "contest",
        actorId: "fighter",
        targetId: "target",
        optionId: "contest:brace",
        label: "Brace",
        attacker: { check: "might", rolls: [20], modifier: 7, total: 27 },
        defender: { check: "", rolls: [], modifier: 30, total: 30 },
        difficulty: 30,
        winner: "target",
      });
      const wrestled = eventsOf(roll(four, opened(four), "wrestle", "target", 20, 1).events, "contest")[0]!;
      assert.deepEqual(
        ["band" in wrestled, "against" in wrestled, wrestled.winner, wrestled.defender.rolls],
        [false, false, "actor", [1]],
      );
    }

    // ── What the log says of a contest rolled against a DC ──
    {
      const t = ((key: string, params: Record<string, unknown> = {}) =>
        (english[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(params[name] ?? ""))) as never;
      const state = opened(four);
      const view = { combatants: state.combatants.map((one) => ({ id: one.id, name: one.name })) } as never;
      const line = (definition: RulesetDefinition, event: RulesetCombatEvent) =>
        rulesetCombatEventLine(event, rulesetCombatNames(definition, view, t), t);
      const saveLabel = four.sheet.saves.find((one) => one.id === "dex_save")!.label;
      const bands = [
        [[18, 4], 25, "Critical success", "succeeds"],
        [[8], 15, "Success", "succeeds"],
        [[7], 14, "Failure", "fails"],
        [[1], 8, "Critical failure", "fails"],
      ] as const;
      for (const [faces, total, band, ending] of bands) {
        const { contest } = tripped(opened(four), ...faces);
        assert.equal(
          line(four, contest),
          `Fighter tries Trip on Target: ${faces[0]} + 7 = ${total} with Athletics against ${saveLabel} DC 15, ${band}: ${ending}.`,
        );
      }
      // A check names its own label.
      const { contest } = tripped(opened(four), 8);
      const checked = { ...contest, against: { kind: "check" as const, id: "notice" } };
      assert.match(line(four, checked) ?? "", /against Perception DC 15, Success: succeeds\.$/);
      // A fight that reads two results has no band to name, only the DC it was rolled against.
      const { band: _band, ...plain } = contest;
      assert.equal(
        line(four, plain),
        `Fighter tries Trip on Target: 8 + 7 = 15 with Athletics against ${saveLabel} DC 15, and succeeds.`,
      );
      // Without what it was rolled against, a number to meet reads as it always has.
      const { against: _against, band: _unbanded, ...fixed } = contest;
      assert.equal(
        line(four, fixed),
        "Fighter tries Trip on Target: 8 + 7 = 15 with Athletics against DC 15, and succeeds.",
      );
      // A fixed number that reads four results names the result it came to.
      const heaved = (...faces: number[]) =>
        eventsOf(roll(heaving, opened(heaving), "heave", "target", ...faces).events, "contest")[0]!;
      assert.equal(
        line(heaving, heaved(18, 4)),
        "Fighter tries Heave on Target: 18 + 7 = 25 with Athletics against DC 15, Critical success: succeeds.",
      );
      assert.equal(
        line(heaving, heaved(1)),
        "Fighter tries Heave on Target: 1 + 7 = 8 with Athletics against DC 15, Critical failure: fails.",
      );
    }

    // ── The odds, the menu and opponents ──
    const contestAt = (definition: RulesetDefinition, state: RulesetEncounterState, id: string) => {
      const action = who(state, "fighter").actions.find((one) => one.id === `contest:${id}`)!;
      return { action, contest: action.contest! };
    };
    const odds = (definition: RulesetDefinition, state: RulesetEncounterState, id: string, at = "target") => {
      const { action, contest } = contestAt(definition, state, id);
      const args = [definition, definition.combat!, who(state, "fighter"), who(state, at), contest, state] as const;
      return {
        results: rulesetContestResults(...args, action),
        chance: rulesetContestChance(...args, action),
      };
    };
    const shares = (results: ReturnType<typeof rulesetContestResults>) =>
      Object.fromEntries((results ?? []).map((one) => [one.id, Math.round(one.chance * 1e6) / 1e6]));
    const near = (actual: number | null | undefined, expected: number, what: string) =>
      assert.ok(actual != null && Math.abs(actual - expected) < 1e-9, `${what}: ${actual} is not ${expected}`);

    // +7 against DC 15 on a d20: 18-20 a critical success, 8-17 a success, 2-7 a failure, and a 1 (a failure
    // by 7) moved down to a critical failure.
    {
      const { results, chance } = odds(four, opened(four), "trip");
      assert.deepEqual(shares(results), {
        critical_success: 0.15,
        success: 0.5,
        failure: 0.3,
        critical_failure: 0.05,
      });
      assert.deepEqual(Object.fromEntries(results!.map((one) => [one.id, [one.success, one.critical]])), {
        critical_success: [true, true],
        success: [true, false],
        failure: [false, false],
        critical_failure: [false, true],
      });
      near(
        results!.reduce((sum, one) => sum + one.chance, 0),
        1,
        "the four results add up",
      );
      near(chance, 0.65, "the chance to win is both successes");
      // The menu says the same.
      const option = rulesetCombatOptions(four, opened(four), "fighter").find((one) => one.id === "contest:trip")!;
      assert.equal(option.forecast?.hitChance, 0.65);
    }
    // The second strike of the turn at -5: a 20 (a success by 7) is moved up, 13-19 succeed, 4-12 fail, and
    // 1-3 are critical failures.
    {
      const first = tripped(opened(four), 7).step.state;
      const { results, chance } = odds(four, first, "trip");
      assert.deepEqual(shares(results), {
        critical_success: 0.05,
        success: 0.35,
        failure: 0.45,
        critical_failure: 0.15,
      });
      near(chance, 0.4, "the second strike's chance");
      const option = rulesetCombatOptions(four, first, "fighter").find((one) => one.id === "contest:trip")!;
      assert.equal(option.forecast?.hitChance, 0.4);
    }
    // A target with no number for the save counts 0: DC 10, the same as the roll.
    {
      const { results, chance } = odds(four, opened(four), "trip", "blank");
      assert.deepEqual(shares(results), {
        critical_success: 0.4,
        success: 0.5,
        failure: 0.05,
        critical_failure: 0.05,
      });
      near(chance, 0.9, "against a target with no Reflex");
    }
    // Against a DC in a two-result fight, a fixed difficulty, or a defender's roll, there are no results to
    // read, and the chance is what it always was.
    {
      const plain = odds(two, opened(two), "trip");
      assert.equal(plain.results, undefined);
      near(plain.chance, 0.65, "met to win in a two-result fight");
      const braced = odds(four, opened(four), "brace");
      assert.equal(braced.results, undefined);
      assert.equal(braced.chance, 0, "27 at most never reaches 30, a 20 moves nothing");
      assert.equal(odds(four, opened(four), "wrestle").results, undefined);
    }
    // A contest the actor makes with advantage is forecast with it, as it is rolled: 8 or better on the better
    // of two d20s, 1 - (7/20)^2, against a DC in a two-result fight and against a fixed difficulty alike.
    {
      const eased = variant(
        fiveEText,
        (doc) => {
          withContests(
            [
              { ...trip(), onCriticalWin: undefined, onCriticalLoss: undefined, advantageAtMostSize: "medium" },
              { ...brace(), difficulty: 15, advantageAtMostSize: "medium" },
            ],
            false,
          )(doc);
          doc.combat.sizes = {
            order: [
              { id: "medium", label: "Medium" },
              { id: "large", label: "Large" },
            ],
            default: "medium",
          };
        },
        "contests with advantage",
      );
      near(odds(eased, opened(eased), "trip").chance, 1 - 0.35 ** 2, "a DC rolled with advantage");
      near(odds(eased, opened(eased), "brace").chance, 1 - 0.35 ** 2, "a difficulty rolled with advantage");
      const option = rulesetCombatOptions(eased, opened(eased), "fighter").find((one) => one.id === "contest:trip")!;
      assert.equal(option.forecast?.hitChance, 0.878, "and the menu says the same, to three places");
    }
    // Floors under a check are forecast as they are rolled, face by face: a die under 10 counts as 10, so +7
    // against DC 15 never fails; a total that cannot fall below 30 meets a difficulty of 30; and a defender
    // whose total cannot fall below 30 is never beaten.
    {
      const holding = (definition: RulesetDefinition, id: string, condition: string) => {
        const state = opened(definition);
        who(state, id).tracked.push({ condition, rounds: null });
        return state;
      };
      const { results, chance } = odds(four, holding(four, "fighter", "reliable"), "trip");
      assert.deepEqual(shares(results), { critical_success: 0.15, success: 0.85 });
      near(chance, 1, "a die under 10 counts as 10");
      const { contest } = tripped(holding(four, "fighter", "reliable"), 1);
      assert.deepEqual([contest.attacker.total, contest.band], [17, "success"], "as the roll reads it");
      near(odds(two, holding(two, "fighter", "reliable"), "trip").chance, 1, "a DC in a two-result fight");
      near(odds(four, holding(four, "fighter", "mighty"), "brace").chance, 1, "a total floor meets a difficulty");
      near(odds(four, holding(four, "target", "mighty"), "wrestle").chance, 0, "a defender's total floor");
    }

    // What a condition adds to a save off the target's own sheet raises the DC the contest names, and taking it
    // away lowers it: Charisma 16 is +3 on 15.
    {
      const warding = (minus: boolean) =>
        rules([trip()], true, (doc) => {
          doc.sheet.live.conditions.push({ id: "warded", label: "Warded" });
          doc.combat.conditions.push({
            condition: "warded",
            modifiers: [
              { to: "saves", add: { abilityMod: "cha" }, saves: ["dex_save"], ...(minus ? { minus: true } : {}) },
            ],
          });
        });
      for (const [minus, dc] of [
        [false, 18],
        [true, 12],
      ] as const) {
        const definition = warding(minus);
        const state = opened(definition);
        who(state, "target").block!.abilities = { cha: 16 };
        who(state, "target").tracked.push({ condition: "warded", rounds: null });
        const step = roll(definition, state, "trip", "target", 8);
        const [contest] = eventsOf(step.events, "contest");
        assert.equal(contest!.difficulty, dc, `a value off the sheet ${minus ? "taken from" : "added to"} the DC`);
      }
    }
    // A floor under the total holds when a d20 is counted as a 20: a natural 1 under a floor of 30 meets a
    // difficulty of 30 and wins it as a critical success.
    {
      const lucky = {
        id: "stroke",
        kind: "ability",
        label: "Stroke of Luck",
        budget: "action",
        targets: { side: "self", count: 1 },
        rescue: { roll: "checks", by: "twenty" },
      };
      const state = opened(four);
      who(state, "fighter").tracked.push({ condition: "mighty", rounds: null });
      who(state, "fighter").actions.push(lucky as never);
      who(state, "target").saves.dex_save = 20;
      const step = roll(four, state, "trip", "target", 1, 4);
      const [contest] = eventsOf(step.events, "contest");
      assert.deepEqual([contest!.attacker.total, contest!.band, contest!.winner], [30, "critical_success", "actor"]);
      assert.equal(eventsOf(step.events, "rescued").length, 1, "the rescue is spent");
    }

    // Opponents weigh all four results: a likely critical failure on itself makes the contest worth less,
    // what a critical success deals is damage, and what it sets up stays between 0 and 0.3 unless it frees the actor.
    {
      const { createCombatDirector } =
        await import("../../../../packages/server/src/services/game/combat-director.service.js");
      const { rankRulesetChoices } =
        await import("../../../../packages/server/src/services/game/ruleset-combat-director.service.js");
      const unit = (id: string, side: string) => ({
        id,
        name: id,
        side,
        hp: 40,
        maxHp: 40,
        attack: 8,
        defense: 6,
        speed: 6,
        level: 5,
        skills: [],
        aiHints: { proficiency: "master", temperament: "disciplined" },
      });
      const ranked = (
        definition: RulesetDefinition,
        id: string,
        edit?: (state: RulesetEncounterState) => void,
        orders?: Record<string, unknown>,
      ) => {
        const state = opened(definition);
        edit?.(state);
        const director = createCombatDirector({
          id: "fight",
          anchor: "anchor",
          style: "ruleset",
          party: [unit("fighter", "player")],
          enemies: [unit("target", "enemy"), unit("blank", "enemy")],
          gm: false,
          difficulty: "normal",
          seed: 3,
        } as never);
        if (orders) Object.assign(director.party[0]!, { orders });
        const menu = rulesetCombatOptions(definition, state, "fighter").filter((one) => one.id === `contest:${id}`);
        return rankRulesetChoices(definition, director, state, "fighter", 400, menu);
      };
      const weighed = (
        definition: RulesetDefinition,
        id: string,
        edit?: (state: RulesetEncounterState) => void,
        orders?: Record<string, unknown>,
      ) => {
        const found = ranked(definition, id, edit, orders).find(
          (one) => one.candidate.targetId === "target" && !one.candidate.action.to,
        );
        assert.ok(found, `${id} was weighed`);
        return found;
      };
      // Trip deals 1d6 on a critical success, Topple does not: the same setup, and the difference is damage.
      const tripping = weighed(four, "trip");
      const toppling = weighed(four, "topple");
      assert.ok((tripping.candidate.damage ?? 0) > 0, `Trip's critical damage: ${tripping.candidate.damage}`);
      assert.equal(toppling.candidate.damage ?? 0, 0);
      assert.equal(tripping.candidate.setup, toppling.candidate.setup, "the damage is not setup");
      const setup = tripping.candidate.setup ?? 0;
      assert.ok(setup > 0 && setup <= 0.3, `the setup stays under 0.3: ${setup}`);

      // +0 against DC 20: half the faces are critical failures, which knock the fighter down.
      const outmatched = (state: RulesetEncounterState) => {
        who(state, "fighter").checks = { might: 0, presence: 0 };
        who(state, "target").saves.dex_save = 10;
      };
      const harmless = rules([{ ...trip(), onCriticalLoss: undefined }]);
      const hopeless = opened(four);
      outmatched(hopeless);
      near(shares(odds(four, hopeless, "trip").results).critical_failure, 0.5, "half the faces fail badly");
      const risky = weighed(four, "trip", outmatched);
      const safe = weighed(harmless, "trip", outmatched);
      assert.ok(risky.score < safe.score, `falling down costs it: ${risky.score} against ${safe.score}`);
      assert.equal(risky.candidate.setup ?? 0, 0, "never below 0");
      assert.ok((safe.candidate.setup ?? 0) > 0);

      // A result that raises a number the target already holds is worth what it raises: frightened 1 to 2,
      // where each point of it takes 1 off attacks and saves.
      const dread = variant(
        fiveEText,
        (doc) => {
          withContests([demoralize()])(doc);
          const frightened = doc.combat.conditions.find((one: { condition: string }) => one.condition === "frightened");
          frightened.modifiers = [
            ...(frightened.modifiers ?? []),
            { to: "attacks", perValue: -1, kind: "status" },
            { to: "saves", perValue: -1, kind: "status" },
          ];
        },
        "frightened by its number",
      );
      const shaken = weighed(dread, "demoralize", (state) => {
        const once = roll(dread, structuredClone(state), "demoralize", "target", 8).state;
        who(state, "target").tracked = who(once, "target").tracked;
        assert.equal(rulesetConditionPoints(dread, who(state, "target"), "frightened"), 1);
      });
      assert.ok((shaken.candidate.setup ?? 0) > 0, `raising frightened 1 to 2: ${shaken.candidate.setup}`);

      // A condition put on for a round is worth less than one that lasts until it is ended, on either result.
      const glance = rules([{ ...feint(), onWin: { applies: [{ condition: "blinded", rounds: 1 }] } }]);
      const stare = rules([{ ...feint(), onWin: { applies: [{ condition: "blinded" }] } }]);
      const brief = weighed(glance, "feint").candidate.setup ?? 0;
      const lasting = weighed(stare, "feint").candidate.setup ?? 0;
      assert.ok(brief < lasting, `a round's blindness against a lasting one: ${brief} against ${lasting}`);

      // Damage on a won contest in a fight that reads two results is weighed by the chance to win.
      const jab = {
        id: "jab",
        label: "Jab",
        budget: "action",
        attacker: { checks: ["might"] },
        defenderDc: { save: "dex_save" },
        onWin: { damage: { flat: 6, type: "bludgeoning" } },
      };
      const jabbing = rules([jab], false);
      const jabbed = weighed(jabbing, "jab");
      near(jabbed.candidate.damage, 0.65 * (6 / 30), "6 damage at 65% against a side that stands up with 30 each");

      // Damage the target is immune to is worth nothing.
      const shrugged = weighed(four, "trip", (state) => {
        who(state, "target").block!.immune = ["bludgeoning"];
      });
      assert.equal(shrugged.candidate.damage ?? 0, 0, "bludgeoning on one immune to it");

      // Told to spare, with a friend still standing, a contest whose damage could drop its target is left for
      // one that could not.
      const spare = { posture: "hold", spare: true };
      const frail = (state: RulesetEncounterState) => {
        who(state, "blank").side = "party";
        who(state, "target").health = { value: 2, max: 30, temp: 0 };
      };
      assert.ok(
        !ranked(four, "trip", frail, spare).some((one) => one.candidate.targetId === "target"),
        "a Trip whose 1d6 could finish the target",
      );
      assert.ok(
        !ranked(jabbing, "jab", frail, spare).some((one) => one.candidate.targetId === "target"),
        "a Jab whose 6 would finish the target",
      );
      assert.ok(
        ranked(four, "trip", frail).some((one) => one.candidate.targetId === "target"),
        "not told to spare",
      );
      // Pulling its blows, a contest that takes the place of a strike knocks out instead, and one that does not
      // still kills.
      const pulling = (state: RulesetEncounterState) => {
        frail(state);
        who(state, "fighter").knocksOut = true;
      };
      assert.ok(
        ranked(four, "trip", pulling, spare).some((one) => one.candidate.targetId === "target"),
        "a Trip pulled to knock out",
      );
      assert.ok(
        !ranked(jabbing, "jab", pulling, spare).some((one) => one.candidate.targetId === "target"),
        "a Jab, which strikes no blow, is not pulled",
      );

      // What a critical success deals counts whether or not the contest sets anything up: breaking free of the
      // target's grip, or tripping one the fighter already drags along.
      const twist = {
        id: "twist",
        label: "Twist",
        budget: "action",
        attacker: { checks: ["might"] },
        defenderDc: { save: "dex_save" },
        onWin: { ends: [{ condition: "grappled", on: "actor" }] },
        onCriticalWin: { ends: [{ condition: "grappled", on: "actor" }], damage: { flat: 6, type: "bludgeoning" } },
      };
      const twisted = weighed(rules([twist]), "twist", (state) => {
        who(state, "fighter").tracked.push({ condition: "grappled", rounds: null, source: "target" });
      });
      near(twisted.candidate.damage, 0.15 * (6 / 30), "6 on a critical success, 15% of the time");
      // Whether a result frees the fighter is read result by result: a critical success that only hurts frees
      // nobody, and a release written on the critical success alone is still one.
      const gripped = (state: RulesetEncounterState) => {
        who(state, "fighter").tracked.push({ condition: "grappled", rounds: null, source: "target" });
      };
      const release = { ends: [{ condition: "grappled", on: "actor" }] };
      const hurtOnly = weighed(
        rules([{ ...twist, onCriticalWin: { damage: { flat: 6, type: "bludgeoning" } } }]),
        "twist",
        gripped,
      );
      assert.ok(
        (hurtOnly.candidate.setup ?? 0) < (twisted.candidate.setup ?? 0),
        `a critical success that frees nobody: ${hurtOnly.candidate.setup} against ${twisted.candidate.setup}`,
      );
      const slipped = weighed(
        rules([{ ...twist, onWin: { damage: { flat: 1, type: "bludgeoning" } }, onCriticalWin: release }]),
        "twist",
        gripped,
      );
      assert.ok(
        (slipped.candidate.setup ?? 0) > 0,
        `a release on the critical success alone: ${slipped.candidate.setup}`,
      );

      // Care for a friend is read per result: a critical success that ends the hold treats it, and so does a
      // success that does, by the chance of any success.
      const gripping = (state: RulesetEncounterState) => {
        who(state, "blank").side = "party";
        who(state, "blank").tracked.push({ condition: "grappled", rounds: null });
      };
      const careFor = (contest: Record<string, unknown>, edit = gripping) =>
        ranked(
          rules([
            {
              id: "ease",
              targets: "ally",
              label: "Ease",
              budget: "action",
              attacker: { checks: ["might"] },
              defenderDc: { save: "dex_save" },
              ...contest,
            },
          ]),
          "ease",
          edit,
        ).find((one) => one.candidate.targetId === "blank");
      const eased = careFor({
        onWin: { ends: [{ condition: "restrained", on: "target" }] },
        onCriticalWin: { ends: [{ condition: "grappled", on: "target" }] },
      });
      assert.ok(
        (eased?.candidate.healing ?? 0) > 0,
        `a critical success that frees a friend: ${eased?.candidate.healing}`,
      );
      const freed = careFor({ onWin: { ends: [{ condition: "grappled", on: "target" }] } });
      near(freed?.candidate.healing, 0.5 * 0.9, "half a heal, by the chance of any success against DC 10");

      // A friend's care carries what a critical failure costs the fighter too.
      const freeing = { onWin: { ends: [{ condition: "grappled", on: "target" }] } };
      const fall = { onCriticalLoss: { appliesToActor: [{ condition: "prone" }] } };
      const outmatchedCare = (state: RulesetEncounterState) => {
        gripping(state);
        outmatched(state);
        who(state, "blank").saves.dex_save = 10;
      };
      const hurtsToHelp = careFor({ ...freeing, ...fall }, outmatchedCare)!;
      const helps = careFor(freeing, outmatchedCare)!;
      assert.ok((hurtsToHelp.candidate.healing ?? 0) > 0, "a friend's care is still care");
      assert.ok((hurtsToHelp.candidate.risk ?? 0) > 0, `and falling down is a risk: ${hurtsToHelp.candidate.risk}`);
      assert.ok(hurtsToHelp.score < helps.score, `and costs it: ${hurtsToHelp.score} against ${helps.score}`);

      // What a critical failure costs the fighter is kept as risk when winning only deals damage and so sets
      // nothing up to set it against.
      const jolt = (cost: boolean) =>
        rules([
          {
            id: "jolt",
            label: "Jolt",
            budget: "action",
            attacker: { checks: ["might"] },
            defenderDc: { save: "dex_save" },
            onWin: { damage: { flat: 1, type: "bludgeoning" } },
            ...(cost ? { onCriticalLoss: { appliesToActor: [{ condition: "prone" }] } } : {}),
          },
        ]);
      const costly = weighed(jolt(true), "jolt", outmatched);
      const cheap = weighed(jolt(false), "jolt", outmatched);
      assert.ok((costly.candidate.risk ?? 0) > 0, `falling down is a risk: ${costly.candidate.risk}`);
      assert.ok(costly.score < cheap.score, `and costs it: ${costly.score} against ${cheap.score}`);
      const dragging = variant(
        fiveEText,
        (doc) => {
          withContests([trip()])(doc);
          doc.combat.conditions.find((one: { condition: string }) => one.condition === "grappled").dragged = {};
        },
        "a grip that drags",
      );
      const dragged = weighed(dragging, "trip", (state) => {
        who(state, "target").tracked.push({ condition: "grappled", rounds: null, source: "fighter" });
      });
      near(dragged.candidate.damage, 0.15 * (3.5 / 30), "1d6 on a critical success at one already held");
      assert.equal(dragged.candidate.setup ?? 0, 0, "and nothing set up on one already held");

      // Fire that stops a regeneration is worth what it stops, but drops the target only by what it deals: 1 fire
      // on 5 health, regeneration 10 stopped, is no killing blow.
      const scorch = {
        id: "scorch",
        label: "Scorch",
        budget: "action",
        attacker: { checks: ["might"] },
        defenderDc: { save: "dex_save" },
        onWin: { damage: { flat: 1, type: "fire" } },
      };
      const scorching = rules([scorch], false);
      const singed = (regrows: boolean) => (state: RulesetEncounterState) => {
        frail(state);
        who(state, "target").health = { value: 5, max: 30, temp: 0 };
        if (regrows) who(state, "target").block!.regenerates = { flat: 10, stoppedBy: ["fire"] } as never;
      };
      const stopping = ranked(scorching, "scorch", singed(true), spare).find(
        (one) => one.candidate.targetId === "target" && !one.candidate.action.to,
      );
      assert.ok(stopping, "1 fire on 5 health is kept under orders to spare");
      assert.equal(stopping.candidate.finish, undefined, "and does not finish the target");
      const plain = weighed(scorching, "scorch", singed(false), spare);
      assert.ok(
        (stopping.candidate.damage ?? 0) > (plain.candidate.damage ?? 0),
        `the stopped regeneration still counts: ${stopping.candidate.damage} against ${plain.candidate.damage}`,
      );
    }
  }

  // A fall in a dice-pool system is thrown as its harm is: successes against the target, never the faces
  // added up. Gravewatch with a shove and falls of a d10 for every 3 yards of drop.
  {
    const doc = JSON.parse(read("../../../../docs/examples/rulesets/gravewatch.json"));
    delete doc.combat.initiative.each;
    doc.combat.checks = [{ id: "might", label: "Might", value: { abilityMod: "sinew" } }];
    doc.combat.distance = { label: "yards", perCell: 1 };
    doc.combat.contests = [
      {
        id: "shove",
        label: "Shove",
        budget: "act",
        attacker: { checks: ["might"] },
        defender: { checks: ["might"] },
        onWin: { push: 1 },
      },
    ];
    doc.combat.elevation = { levelHeight: 3, falling: { per: 3, dice: { count: 1, sides: 10 }, max: 10 } };
    doc.catalogs[1].entries[0].creature.checks = { might: 2 };
    const gravewatch = parsedOrThrow(doc, "Gravewatch with falls");
    const catalogs = Object.fromEntries(
      (gravewatch.catalogs ?? []).map((catalog) => [catalog.id, catalog.entries ?? []]),
    );
    const grid: TacticalGrid = {
      width: 6,
      height: 3,
      tiles: Array.from({ length: 3 }, () => Array.from({ length: 6 }, () => "plains" as const)),
    };
    grid.elevation = grid.tiles.map((row, y) => row.map((_, x) => (y === 1 && x < 3 ? 2 : 0)));
    const state = createRulesetEncounter({
      definition: gravewatch,
      seed: 3,
      combatants: [
        {
          id: "ada",
          name: "Ada",
          side: "party",
          build: rulesetSheetBuildSchema.parse({
            abilities: { sinew: 3, nerve: 2, warmth: 2 },
            skills: { dig: "rating_1", wrestle: "rating_2", ward: "rating_2" },
            lists: { arms: [{ name: "Spade", rating: "sinew", trade: "dig", dice: "2d10", harm: "tearing" }] },
          }),
          live: {},
          catalogs,
        } as RulesetCombatantInput,
        { id: "rats", name: "Rats", side: "enemy", creature: { catalogId: "night", entryId: "grave-rats" } },
      ],
      bestiary: catalogs,
      roller: dice(10, 1),
      board: { grid, placements: { ada: { x: 1, y: 1 }, rats: { x: 2, y: 1 } } },
    });
    const shove = rulesetCombatOptions(gravewatch, state, "ada").find((option) => option.label === "Shove")!;
    // The contest as a pool throws it, then the fall's two d10s: 3 and 4, short of the target 6.
    const step = act(
      gravewatch,
      state,
      { actorId: "ada", optionId: shove.id, targetIds: ["rats"] },
      7,
      8,
      2,
      7,
      3,
      3,
      4,
    );
    const fell = eventsOf(step.events, "damage").find((event) => event.targetId === "rats")!;
    assert.deepEqual([fell.rolls, fell.amount, fell.pool?.successes], [[3, 4], 0, 0], "no successes, no harm");
    // And its dice are the pool's own die, or the file is refused.
    doc.combat.elevation.falling.dice.sides = 6;
    const refused = parseRulesetDefinition(doc);
    assert.ok(!refused.ok && refused.issues.some((issue) => /so a fall's dice are d10s/.test(issue)));
  }

  // A contest's damage in a dice-pool fight is weighed in successes, not the faces added up: a d6 against
  // 3 health is no killing blow when a die counts a success only part of the time.
  {
    const { createCombatDirector } =
      await import("../../../../packages/server/src/services/game/combat-director.service.js");
    const { rankRulesetChoices } =
      await import("../../../../packages/server/src/services/game/ruleset-combat-director.service.js");
    // The jab as the fight weighs it against rats with `health` and `soak`, under the orders given.
    const jabbed = (damage: string, health: number, soak = 0, orders?: Record<string, unknown>, thrown = false) => {
      const pool = variant(
        read("../../../../docs/examples/rulesets/gravewatch.json"),
        (doc) => {
          delete doc.combat.initiative.each;
          doc.combat.checks = [{ id: "might", label: "Might", value: { abilityMod: "sinew" } }];
          doc.combat.contests = [
            {
              id: "jab",
              label: "Jab",
              budget: "act",
              attacker: { checks: ["might"] },
              defender: { checks: ["might"] },
              onWin: { damage: { dice: damage }, ...(thrown ? { applies: [{ condition: "rattled" }] } : {}) },
            },
          ];
          doc.catalogs[1].entries[0].creature.checks = { might: 2 };
          // The rats take only the soak given, taken off the dice before they are thrown.
          delete doc.catalogs[1].entries[0].creature.soak;
          if (soak) {
            doc.combat.pool.soak.roll = thrown;
            doc.catalogs[1].entries[0].creature.soak = { all: soak };
          }
        },
        "Gravewatch with a jab",
      );
      const catalogs = Object.fromEntries((pool.catalogs ?? []).map((catalog) => [catalog.id, catalog.entries ?? []]));
      const grave = (id: string): RulesetCombatantInput =>
        ({
          id,
          name: id,
          side: "party",
          build: rulesetSheetBuildSchema.parse({
            abilities: { sinew: 3, nerve: 2, warmth: 2 },
            skills: { dig: "rating_1", wrestle: "rating_2", ward: "rating_2" },
            lists: { arms: [{ name: "Spade", rating: "sinew", trade: "dig", dice: "2d10", harm: "tearing" }] },
          }),
          live: {},
          catalogs,
        }) as RulesetCombatantInput;
      const state = createRulesetEncounter({
        definition: pool,
        seed: 3,
        combatants: [
          grave("ada"),
          grave("bea"),
          { id: "rats", name: "Rats", side: "enemy", creature: { catalogId: "night", entryId: "grave-rats" } },
        ],
        bestiary: catalogs,
        roller: () => 5,
        board: {
          grid: {
            width: 4,
            height: 2,
            tiles: [
              ["plains", "plains", "plains", "plains"],
              ["plains", "plains", "plains", "plains"],
            ],
          },
          placements: { ada: { x: 1, y: 0 }, bea: { x: 0, y: 1 }, rats: { x: 2, y: 0 } },
        },
      });
      state.order = ["ada", "bea", "rats"];
      state.turn = 0;
      rulesetCombatant(state, "rats")!.health = { value: health, max: 10, temp: 0 };
      const unit = (id: string, side: string) => ({
        id,
        name: id,
        side,
        hp: 40,
        maxHp: 40,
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
        party: [unit("ada", "player"), unit("bea", "player")],
        enemies: [unit("rats", "enemy")],
        gm: false,
        difficulty: "normal",
        seed: 3,
      } as never);
      if (orders) Object.assign(director.party[0]!, { orders });
      const menu = rulesetCombatOptions(pool, state, "ada").filter((one) => one.id === "contest:jab");
      assert.equal(menu.length, 1, "the jab is on the menu");
      return rankRulesetChoices(pool, director, state, "ada", 400, menu).find(
        (one) => one.candidate.targetId === "rats" && !one.candidate.action.to,
      );
    };
    const spare = { posture: "hold", spare: true };
    const kept = jabbed("1d6", 3, 0, spare);
    assert.ok(kept, "a 1d6 jab at 3 health is kept under orders to spare");
    assert.equal(kept.candidate.finish, undefined, "and is no finishing blow");
    // Soak that is not thrown comes off the dice first: 2d10 against soak 1 leaves one die, too few to drop 2 health.
    const soaked = jabbed("2d10", 2, 1, spare);
    assert.ok(soaked, "a 2d10 jab against soak 1 is kept under orders to spare");
    assert.equal(soaked.candidate.finish, undefined, "and is no finishing blow");
    assert.equal(soaked.candidate.action.drops, undefined, "nor one that could drop it");
    // A negative flat part takes nothing off the dice's own most: 2d10-2 could still drop a target on 2.
    const worn = jabbed("2d10-2", 2);
    assert.deepEqual(worn?.candidate.action.drops, ["rats"], "2d10-2 at 2 health could drop it");
    // Soak thrown may come up empty, so a die against a die of soak could still drop a target on 1 health, and
    // that is no blow to spare it with, even when its average is nothing and it is kept for what it sets up.
    const lucky = jabbed("1d6", 1, 1, undefined, true);
    assert.deepEqual(lucky?.candidate.action.drops, ["rats"], "a die against soak thrown at 1 health");
    assert.equal(jabbed("1d6", 1, 1, spare, true), undefined, "is not offered under orders to spare");
  }

  console.info("game ruleset combat contest regressions passed.");
} finally {
  await store.remove();
}
