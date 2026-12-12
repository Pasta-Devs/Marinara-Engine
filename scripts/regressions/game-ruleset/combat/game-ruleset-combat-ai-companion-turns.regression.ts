/**
 * What a companion fighter did with its turns against a lich (laptop 2026-10-26: Garrick, an AI
 * fighter, made no attack in twelve rounds).
 *
 *   - A heal it cannot get back this fight (a potion, a use a day) is never given to a friend above
 *     half with nobody down, even with nothing better on offer; below half it still is.
 *   - A budget handed over for this turn (an extra action) is not spent on a blow its orders keep it
 *     from walking to; within its leash it still is.
 *   - A treatment of a dying friend that hangs on a check is weighed by its odds, and against the walk
 *     to a blow it gives up: at even odds the blow wins, at good odds the treatment does, unless a
 *     friend still standing could heal them, or the blow is on a boss and the odds are only fair.
 *   - An action that costs more than one (1.856) is weighed per action: a two-action blast worth a little
 *     more than a Strike loses to it, a far better one wins, and finishing a target is not shared out.
 *     A gift of actions buys it only if it gives enough. The option shows its price on the menu and to
 *     the Game Master, and a ruleset with no prices picks and reads as it did.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createRulesetEncounter,
  parseRulesetDefinition,
  rulesetCombatant,
  type RulesetCombatAction,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetStatBlock,
} from "../../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-ai-companion-turns-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
const { createCombatDirector } =
  await import("../../../../packages/server/src/services/game/combat-director.service.js");
const { commandRulesetCombatDirector, pickRulesetChoice, rankRulesetChoices, rulesetMenu } =
  await import("../../../../packages/server/src/services/game/ruleset-combat-director.service.js");
const { buildRulesetCombatBossPrompt } =
  await import("../../../../packages/server/src/services/game/combat-boss.service.js");

try {
  const doc = JSON.parse(
    readFileSync(
      fileURLToPath(new URL("../../../../docs/development/ruleset-5e-2014.example.json", import.meta.url)),
      "utf8",
    ),
  ) as Record<string, any>;
  // First aid as the SRD writes it: a check against a fixed DC that steadies one dying.
  doc.combat.checks.push({ id: "medicine", label: "Medicine", value: { skillMod: "medicine" } });
  doc.combat.contests.push({
    id: "steady",
    label: "Steady",
    budget: "action",
    attacker: { checks: ["medicine"] },
    difficulty: 10,
    targets: "ally",
    targetDying: true,
    onWin: { stabilizes: true },
  });
  const parsed = parseRulesetDefinition(doc);
  assert.ok(parsed.ok, parsed.ok ? "" : parsed.issues.join("; "));
  const definition: RulesetDefinition = parsed.definition;

  const block = (actions: unknown[], extra: Record<string, unknown> = {}): RulesetStatBlock =>
    ({
      health: 60,
      defense: 12,
      initiativeModifier: 0,
      speed: 30,
      size: "medium",
      abilities: { str: 16, dex: 10, con: 14, int: 10, wis: 10, cha: 10 },
      saves: {},
      actions,
      ...extra,
    }) as unknown as RulesetStatBlock;
  const sword = {
    id: "sword",
    name: "Longsword",
    budget: "action",
    toHit: 5,
    reach: 5,
    damage: { count: 1, sides: 8, flat: 3 },
  };
  const smash = {
    id: "smash",
    name: "Smash",
    budget: "action",
    toHit: 8,
    reach: 5,
    damage: { count: 3, sides: 8, flat: 4 },
  };
  const mend = {
    id: "mend",
    name: "Mend",
    budget: "action",
    range: { normal: 60 },
    targets: "ally",
    heal: { count: 1, sides: 8, flat: 3 },
  };
  const unit = (id: string, side: "player" | "enemy") => ({
    id,
    name: id,
    side,
    hp: 60,
    maxHp: 60,
    attack: 8,
    defense: 6,
    speed: 6,
    level: 5,
    skills: [],
    aiHints: { proficiency: "master" as const },
  });
  type Scene = Record<string, { side: "party" | "enemy"; block: RulesetStatBlock; at: { x: number; y: number } }>;
  const fight = (
    blocks: Scene,
    controllers: Record<string, string>,
    bosses: string[] = [],
    rules: RulesetDefinition = definition,
    gm = false,
  ) => {
    const encounter: RulesetEncounterState = createRulesetEncounter({
      definition: rules,
      seed: 1,
      roller: () => 10,
      combatants: Object.entries(blocks).map(([id, one]) => ({ id, name: id, side: one.side, block: one.block })),
      board: {
        grid: { width: 16, height: 10, tiles: Array.from({ length: 10 }, () => Array(16).fill("plains")) },
        placements: Object.fromEntries(Object.entries(blocks).map(([id, one]) => [id, one.at])),
      } as never,
    });
    encounter.order = Object.keys(blocks);
    encounter.turn = 0;
    const state = createCombatDirector({
      id: "fight",
      anchor: "anchor",
      style: "ruleset",
      party: Object.entries(blocks)
        .filter(([, one]) => one.side === "party")
        .map(([id]) => unit(id, "player")),
      enemies: Object.entries(blocks)
        .filter(([, one]) => one.side === "enemy")
        .map(([id]) => unit(id, "enemy")),
      gm,
      difficulty: "normal",
      seed: 3,
    } as never);
    state.rulesetFight = { encounter, events: [], eventSeq: 0, controllers, bosses, adjustments: [] } as never;
    return { encounter, state };
  };
  const give = (encounter: RulesetEncounterState, id: string, action: Record<string, unknown>) => {
    const one = rulesetCombatant(encounter, id)!;
    one.actions.push(action as unknown as RulesetCombatAction);
    if (action.uses) one.uses[action.id as string] = (action.uses as { count: number }).count;
  };
  const potion = {
    id: "potion",
    label: "Potion of Healing",
    kind: "heal",
    budget: "action",
    uses: { per: "encounter", count: 1 },
    range: { normal: 5 },
    targets: { side: "ally", count: 1 },
    heal: { count: 2, sides: 4, flat: 2 },
  };
  const surge = {
    id: "surge",
    label: "Action Surge",
    kind: "ability",
    budget: "action",
    free: true,
    uses: { per: "encounter", count: 1 },
    targets: { side: "self", count: 0 },
    gives: [{ budget: "action", count: 1 }],
  };

  // ── A potion is not fed to a friend above half with nobody down ──
  {
    const scene = (corinAt: number) => {
      const made = fight(
        {
          garrick: { side: "party", block: block([sword]), at: { x: 2, y: 5 } },
          corin: { side: "party", block: block([sword], { health: 31 }), at: { x: 3, y: 6 } },
          lich: { side: "enemy", block: block([smash], { health: 150 }), at: { x: 14, y: 5 } },
        },
        { garrick: "ai", corin: "manual" },
      );
      give(made.encounter, "garrick", potion);
      rulesetCombatant(made.encounter, "corin")!.health.value = corinAt;
      return made;
    };
    const above = scene(21);
    const ranked = rankRulesetChoices(definition, above.state, above.encounter, "garrick", 10);
    assert.ok(
      !ranked.some((one) => one.candidate.action.option.id === "potion"),
      `no potion at 21 of 31: ${ranked.map((one) => one.candidate.action.option.id).join(", ")}`,
    );
    assert.notEqual(pickRulesetChoice(definition, above.state, above.encounter, "garrick")?.option.id, "potion");
    const below = scene(12);
    const fed = pickRulesetChoice(definition, below.state, below.encounter, "garrick");
    assert.equal(fed?.option.id, "potion", "still fed at 12 of 31");
    assert.equal(fed?.targetId, "corin");
  }

  // ── An extra action is not taken for a blow off its leash ──
  {
    const scene = (lichAt: number) => {
      const made = fight(
        {
          garrick: { side: "party", block: block([sword]), at: { x: 2, y: 5 } },
          corin: { side: "party", block: block([sword], { health: 31 }), at: { x: 3, y: 6 } },
          lich: { side: "enemy", block: block([smash], { health: 150 }), at: { x: lichAt, y: 5 } },
        },
        { garrick: "ai", corin: "manual" },
      );
      give(made.encounter, "garrick", surge);
      // Its own action already spent, as after the turn's first blow.
      rulesetCombatant(made.encounter, "garrick")!.budgets.action = 0;
      return made;
    };
    // Guarding Corin, three squares from him at most: a lich at x 8 is in a walk, but not on the leash.
    const far = scene(8);
    assert.notEqual(
      pickRulesetChoice(definition, far.state, far.encounter, "garrick")?.option.id,
      "surge",
      "no surge for a blow its leash keeps it from",
    );
    const near = scene(6);
    assert.equal(pickRulesetChoice(definition, near.state, near.encounter, "garrick")?.option.id, "surge");
  }

  // ── First aid by its odds, against the walk to a blow ──
  {
    const scene = (medicine: number, opts: { healer?: boolean; boss?: boolean } = {}) => {
      const made = fight(
        {
          garrick: { side: "party", block: block([sword]), at: { x: 7, y: 5 } },
          hero: { side: "party", block: block([sword]), at: { x: 2, y: 1 } },
          corin: { side: "party", block: block([sword], { health: 31 }), at: { x: 8, y: 6 } },
          ...(opts.healer ? { mira: { side: "party" as const, block: block([sword, mend]), at: { x: 9, y: 8 } } } : {}),
          lich: { side: "enemy", block: block([smash], { health: 150 }), at: { x: 1, y: 1 } },
        },
        { garrick: "ai", hero: "manual", corin: "manual", mira: "manual" },
        opts.boss ? ["lich"] : [],
      );
      rulesetCombatant(made.encounter, "garrick")!.checks!.medicine = medicine;
      const corin = rulesetCombatant(made.encounter, "corin")!;
      corin.health.value = 0;
      corin.down = true;
      corin.dying = true;
      corin.stable = false;
      return made;
    };
    const pick = (made: ReturnType<typeof scene>) =>
      pickRulesetChoice(definition, made.state, made.encounter, "garrick");
    // 9 against DC 10 or so: about even odds. The lich is a walk away, and the walk is taken to strike.
    const even = pick(scene(0));
    assert.equal(even?.option.id, "sword", `strikes rather than try first aid at even odds: ${even?.option.id}`);
    assert.equal(even?.targetId, "lich");
    assert.ok(even?.to, "walking into reach of the blow it then strikes");
    // At good odds with nobody else to heal them, it steadies them.
    assert.equal(pick(scene(5))?.option.id, "contest:steady", "steadies at good odds");
    // Not while a friend still standing has a heal of their own.
    assert.equal(pick(scene(5, { healer: true }))?.option.id, "sword", "leaves it to the healer");
    // Fair odds are enough against a blow on anybody, not against a blow on a boss.
    assert.equal(pick(scene(3))?.option.id, "contest:steady", "steadies at fair odds");
    assert.equal(pick(scene(3, { boss: true }))?.option.id, "sword", "strikes the boss at fair odds");
  }

  // ── What an action costs is weighed per action, and an opponent shows it (API 1.856) ──
  {
    const costed = structuredClone(doc) as Record<string, any>;
    costed.combat.economy.budgets[0].count = 3;
    const made = parseRulesetDefinition(costed);
    assert.ok(made.ok, made.ok ? "" : made.issues.join("; "));
    const three: RulesetDefinition = made.definition;
    const strike = {
      id: "strike",
      name: "Strike",
      budget: "action",
      toHit: 6,
      reach: 5,
      damage: { count: 1, sides: 2, flat: 8 },
    };
    // Same odds as the Strike, so only the damage and the price tell them apart.
    const blast = (flat: number, price?: number) => ({
      id: "blast",
      name: "Blast",
      budget: "action",
      toHit: 6,
      reach: 5,
      damage: { count: 1, sides: 2, flat },
      ...(price !== undefined ? { price } : {}),
    });
    const scene = (extra: unknown, opts: { hero?: number; gm?: boolean; rules?: RulesetDefinition } = {}) =>
      fight(
        {
          boss: { side: "enemy", block: block([strike, extra]), at: { x: 5, y: 5 } },
          hero: { side: "party", block: block([sword], { health: opts.hero ?? 60 }), at: { x: 6, y: 5 } },
        },
        { hero: "ai" },
        opts.gm ? ["boss"] : [],
        opts.rules ?? three,
        opts.gm ?? false,
      );
    const picked = (made: ReturnType<typeof scene>) => pickRulesetChoice(three, made.state, made.encounter, "boss");

    // 12 over two actions is 6 an action: the Strike's 10 comes first. 30 over two is 15: the blast does.
    const weak = scene(blast(10, 2));
    assert.equal(picked(weak)?.option.id, "strike", "a blast worth a little more than one Strike is not worth two");
    assert.equal(picked(scene(blast(29, 2)))?.option.id, "blast", "a blast worth far more is");
    // Without a price it is a plain blast, and the same blast of 12 wins as it always did.
    assert.equal(picked(scene(blast(10)))?.option.id, "blast", "a price-less blast of 12 beats a Strike of 10");

    // Finishing a target is not shared out: the whole of it stays, the harm is halved.
    const worth = (price?: number) => {
      const made = scene(blast(29, price), { hero: 20 });
      const one = rankRulesetChoices(three, made.state, made.encounter, "boss", 10).find(
        (ranked) => ranked.candidate.action.option.id === "blast",
      )!;
      return one.parts;
    };
    const whole = worth();
    const split = worth(2);
    assert.ok((whole.finish ?? 0) > 0, "the blast finishes it");
    assert.equal(split.finish, whole.finish, "a priced blast keeps its whole finish");
    assert.ok(Math.abs((split.damage ?? 0) * 2 - (whole.damage ?? 0)) < 1e-9, "and half its damage per action");

    // What the pick's reason compares to the damage is shared with it: the turns a blow takes away, what it
    // sets up, and what its maker gains.
    {
      const parts = (action: Record<string, unknown>, price?: number) => {
        const made = scene({ ...action, ...(price !== undefined ? { price } : {}) });
        const candidate = rankRulesetChoices(three, made.state, made.encounter, "boss", 10).find(
          (ranked) => ranked.candidate.action.option.id === action.id,
        )!.candidate;
        const { denies, combo, boosts } = candidate.action;
        return { damage: candidate.damage, denies, combo, boosts };
      };
      const stun = { ...blast(5), applies: [{ condition: "paralyzed", duration: { rounds: 1 } }] };
      const guard = {
        id: "guard",
        name: "Guard",
        budget: "action",
        self: true,
        applies: [{ condition: "parrying", duration: { rounds: 3 } }],
      };
      for (const [action, keys] of [
        [stun, ["damage", "denies", "combo"]],
        [guard, ["damage", "boosts"]],
      ] as const) {
        const whole = parts(action);
        const shared = parts(action, 2);
        for (const key of keys) {
          assert.ok((whole[key] ?? 0) > 0, `${action.id} has ${key}`);
          assert.ok(Math.abs(shared[key]! * 2 - whole[key]!) < 1e-9, `${action.id}: ${key} is shared by its price`);
        }
      }
    }

    // The option shows its price to the screen and to the Game Master, only above one.
    const shown = rulesetMenu(three, weak.encounter, "boss");
    assert.equal(shown.find((option) => option.id === "blast")?.price, 2);
    assert.ok(!("price" in shown.find((option) => option.id === "strike")!), "a one-action option carries none");
    const asked = (extra: unknown, rules: RulesetDefinition = three) => {
      const made = scene(extra, { gm: true, rules });
      assert.ok(commandRulesetCombatDirector(rules, made.state, { type: "continue" }).ok);
      assert.ok(made.state.window, "the boss's turn is a decision");
      return JSON.parse(buildRulesetCombatBossPrompt(rules, made.state)[1]!.content).candidates as Array<
        Record<string, unknown>
      >;
    };
    const told = asked(blast(10, 2));
    assert.equal(told.find((one) => one.label === "Blast")?.price, 2);
    assert.ok(!("price" in told.find((one) => one.label === "Strike")!));
    // A ruleset with no prices reads, and picks, as it did: a price of one is no price.
    const plain = JSON.stringify(asked(blast(10), definition));
    assert.ok(!plain.includes("price"), plain);
    assert.equal(JSON.stringify(asked(blast(10, 1), definition)), plain);
    const keyless = fight(
      {
        boss: { side: "enemy", block: block([strike, blast(10)]), at: { x: 5, y: 5 } },
        hero: { side: "party", block: block([sword]), at: { x: 6, y: 5 } },
      },
      { hero: "ai" },
    );
    assert.equal(pickRulesetChoice(definition, keyless.state, keyless.encounter, "boss")?.option.id, "blast");

    // A gift of actions buys a two-action blow only if it gives two.
    const gift = (count: number, left = 0, how: Record<string, unknown> = {}) => {
      const made = scene(blast(29, 2));
      const boss = rulesetCombatant(made.encounter, "boss")!;
      boss.actions = boss.actions.filter((action) => action.id !== "strike");
      give(made.encounter, "boss", { ...surge, gives: [{ budget: "action", count }], ...how });
      // Its own actions already spent, as after the turn's first blow, or all but a few.
      boss.budgets.action = left;
      return pickRulesetChoice(three, made.state, made.encounter, "boss")?.option.id;
    };
    assert.notEqual(gift(1), "surge", "one action given cannot buy a blast that costs two");
    assert.equal(gift(2), "surge", "two can");
    // With what is left: one more makes two. Left enough for the blow itself, the gift waits. And one that is
    // paid for out of what is left adds only what it gives beyond that.
    assert.equal(gift(1, 1), "surge", "one left and one given buy it");
    assert.notEqual(gift(1, 2), "surge", "two left buy it without the gift");
    assert.notEqual(gift(1, 1, { free: undefined }), "surge", "one left, spent to be given one");
    assert.equal(gift(2, 1, { free: undefined }), "surge", "one left, spent to be given two");
    // A budget holds no more than a turn's own and the gift: with four left of three, two more make five.
    const capped = (price: number) => {
      const made = scene(blast(29, price));
      const boss = rulesetCombatant(made.encounter, "boss")!;
      boss.actions = boss.actions.filter((action) => action.id !== "strike");
      give(made.encounter, "boss", { ...surge, gives: [{ budget: "action", count: 2 }] });
      boss.budgets.action = 4;
      return pickRulesetChoice(three, made.state, made.encounter, "boss")?.option.id;
    };
    assert.equal(capped(5), "surge", "five are held, and buy it");
    assert.notEqual(capped(6), "surge", "six never are");

    // A dear blast does not set the bar the lean is judged against: an instinctive boss with a weak foe
    // beside it still Strikes, as it does with no lean at all, rather than blasting for the weak one.
    const leaning = fight(
      {
        boss: {
          side: "enemy",
          block: block([strike, blast(12, 2)], { mind: "instinct" }),
          at: { x: 5, y: 5 },
        },
        hero: { side: "party", block: block([sword], { health: 60 }), at: { x: 6, y: 5 } },
        weak: { side: "party", block: block([sword], { health: 20 }), at: { x: 4, y: 5 } },
      },
      { hero: "ai", weak: "ai" },
      [],
      three,
    );
    assert.equal(pickRulesetChoice(three, leaning.state, leaning.encounter, "boss")?.option.id, "strike");

    // A blow is called heavy or solid by the whole of it, not its share per action.
    const said = (price?: number) => {
      const made = scene(blast(29, price), { gm: true });
      assert.ok(commandRulesetCombatDirector(three, made.state, { type: "continue" }).ok);
      return made.state.window!.options.find((option) => option.optionId === "blast")?.suggested?.reason;
    };
    assert.match(said(2) ?? "", /^solid damage/, "a blast taking over a third of its target's health");
    assert.match(said() ?? "", /^solid damage/, "as it is called with no price");

    // A gift of three actions buys one two-action blow, and three one-action ones.
    const bought = (count: number, attack: unknown) => {
      const made = scene(attack);
      const boss = rulesetCombatant(made.encounter, "boss")!;
      boss.actions = boss.actions.filter((action) => action.id !== "strike");
      give(made.encounter, "boss", { ...surge, gives: [{ budget: "action", count }] });
      boss.budgets.action = 0;
      return rankRulesetChoices(three, made.state, made.encounter, "boss", 10).find(
        (ranked) => ranked.candidate.action.option.id === "surge",
      )?.candidate.damage;
    };
    assert.ok(bought(2, blast(29, 2))! > 0);
    assert.equal(bought(3, blast(29, 2)), bought(2, blast(29, 2)), "three actions buy one blow of two");
    assert.ok(Math.abs(bought(3, blast(10))! - 3 * bought(1, blast(10))!) < 1e-9, "and three of one");
  }

  console.info(
    "AI companion turns: no potion above half, no extra action off its leash, first aid weighed by its odds against a blow in reach, an action that costs more weighed per action.",
  );
} finally {
  rmSync(dataDir, { recursive: true, force: true });
}
