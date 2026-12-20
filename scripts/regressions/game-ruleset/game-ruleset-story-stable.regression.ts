/**
 * Dying outside a fight (a hero stabilised in the story stayed dying
 * and rolled death saves again in the next fight, and the Game Master wrote two death save failures
 * with no roll).
 *
 *   - The Game Master writing a hero's dying successes up to the full count is the story stabilising
 *     them, as a fight does: both counts go back, the sheet keeps them stable, and the next fight
 *     starts them down and stable, rolling nothing.
 *   - Failures written up by hand are refused: outside a fight only a blow while down marks them,
 *     by the dying rule's own count. Written down (a revival's clearing) they still go through.
 *   - Health back, or a blow while down, ends the stable.
 *   - A fight that ends with somebody down and stable writes so onto their sheet.
 *   - Where dying is a value (Capability API 1.875), the same commands follow that rule: dropping to 0 and harm
 *     there raise it, losing it adds wounded, the limit less doomed kills, and only clearing dying and giving
 *     health back together raise the dead. Held Ground has no dying saves to roll there.
 *   - Where that rule names a pool (1.876), a rise to the limit spends it instead of killing, and an item's heal may
 *     spare wounded. The Game Master's sheet reads the limit and the recovery DC beside dying.
 */
import assert from "node:assert/strict";
import {
  applySheetCommandTags,
  createRulesetEncounter,
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  readRulesetLive,
  readRulesetSheetDying,
  renderRulesetSheetBlock,
  rowsFromCatalogEntry,
  rulesetItemFacts,
  rulesetItemTouchHarm,
  rulesetItemUseLine,
  rulesetItemUseText,
  rulesetSheetDead,
  rulesetItemUseSchema,
  useRulesetItemOutsideFight,
  type RulesetCatalogEntry,
  type RulesetDefinition,
  type RulesetLiveState,
  type RulesetLiveStates,
  type RulesetSheetItem,
  type RulesetStatBlock,
} from "../../../packages/shared/src/index.js";
import { runNamedCases } from "../fixtures/named-cases.js";
import { fiveEText } from "../fixtures/ruleset-harness.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const parsed = parseRulesetDefinition(JSON.parse(fiveEText));
assert.ok(parsed.ok, parsed.ok ? "" : parsed.issues.join("; "));
const definition: RulesetDefinition = parsed.definition;
const build = defaultRulesetSheetBuild(definition);
build.fields = { ...build.fields, hp_max: 20 };
const KEY = "mara";
const read = (live: RulesetLiveStates) => readRulesetLive(definition, build, live[KEY]);
const track = (live: RulesetLiveStates, id: string) => read(live).tracks.find((one) => one.id === id)!.value;
const hp = (live: RulesetLiveStates) => read(live).pools.find((one) => one.key === "hp")!.value;
const tell = (text: string, live: RulesetLiveStates) =>
  applySheetCommandTags(text, { definition, cards: [{ name: "Mara", build }], playerName: "Mara", live });
// Down after a fight: no health, one failure, unconscious.
const down: RulesetLiveStates = {
  [KEY]: { pools: { hp: { value: 0 } }, tracks: { death_save_failures: 1 }, conditions: ["unconscious"] },
} as never;

// ── Stabilised in the story ──
const steadied = tell('[sheet: who="Mara" op="track" track="Death save successes" to="3"]', down);
assert.equal(steadied.outcomes[0]?.ok, true, JSON.stringify(steadied.outcomes));
assert.match(steadied.outcomes[0]!.now!, /stable/);
assert.equal(steadied.live[KEY]?.stable, true, "the sheet keeps them stable");
assert.equal(track(steadied.live, "death_save_successes"), 0, "both counts go back");
assert.equal(track(steadied.live, "death_save_failures"), 0);
assert.equal(hp(steadied.live), 0, "still at no health");

// ── The next fight starts them stable, rolling nothing ──
const block = {
  health: 30,
  defense: 30,
  initiativeModifier: 0,
  speed: 30,
  abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  actions: [],
} as unknown as RulesetStatBlock;
const fightWith = (live: unknown, under = definition, character = build) =>
  createRulesetEncounter({
    definition: under,
    seed: 1,
    roller: () => 10,
    combatants: [
      { id: "mara", name: "Mara", side: "party", build: character, live: live as never },
      { id: "orc", name: "Orc", side: "enemy", block },
    ],
  }).combatants.find((one) => one.id === "mara")!;
const stable = fightWith(steadied.live[KEY]);
assert.equal(stable.down, true);
assert.equal(stable.dying, true);
assert.equal(stable.stable, true, "the next fight starts them stable");
const dying = fightWith(down[KEY]);
assert.equal(dying.stable, false, "one never stabilised is dying, as before");

// ── Failures are rolled or struck, never written ──
{
  const written = tell('[sheet: who="Mara" op="track" track="death_save_failures" by="2"]', down);
  assert.equal(written.outcomes[0]?.ok, false);
  assert.match(written.outcomes[0]!.tag, /dying-saves-rolled/);
  assert.equal(track(written.live, "death_save_failures"), 1, "the sheet is as it was");
  const set = tell('[sheet: who="Mara" op="track" track="Death save failures" to="2"]', down);
  assert.equal(set.outcomes[0]?.ok, false);
  // Cleared is no failure written: it goes through.
  const cleared = tell('[sheet: who="Mara" op="track" track="death_save_failures" to="0"]', down);
  assert.equal(cleared.outcomes[0]?.ok, true);
  assert.equal(track(cleared.live, "death_save_failures"), 0);
  // A blow while down marks the dying rule's one failure, and ends a stable.
  const struck = tell('[sheet: who="Mara" op="damage" pool="hp" amount="3"]', steadied.live);
  assert.equal(struck.outcomes[0]?.ok, true, JSON.stringify(struck.outcomes));
  assert.equal(track(struck.live, "death_save_failures"), 1);
  assert.equal(struck.live[KEY]?.stable, undefined);
  // A blow on somebody standing marks nothing.
  const standing = tell('[sheet: who="Mara" op="damage" pool="hp" amount="3"]', {});
  assert.equal(track(standing.live, "death_save_failures"), 0);
}

// ── Health back ends the stable ──
{
  const healed = tell('[sheet: who="Mara" op="restore" pool="hp" amount="4"]', steadied.live);
  assert.equal(healed.outcomes[0]?.ok, true);
  assert.equal(healed.live[KEY]?.stable, undefined);
  assert.equal(fightWith(healed.live[KEY]).down, false);
}

// ── A fight that ends with them down and stable says so on their sheet ──
{
  const store = makeTempStore("stable");
  try {
    const { rulesetFightLiveStates } =
      await import("../../../packages/server/src/services/game/ruleset-combat-director.service.js");
    const encounter = createRulesetEncounter({
      definition,
      seed: 1,
      roller: () => 10,
      combatants: [
        { id: "mara", name: "Mara", side: "party", build, live: down[KEY] as never },
        { id: "orc", name: "Orc", side: "enemy", block },
      ],
    });
    const mara = encounter.combatants.find((one) => one.id === "mara")!;
    assert.equal(rulesetFightLiveStates({ encounter } as never)[KEY]?.stable, undefined, "dying is not stable");
    mara.stable = true;
    assert.equal(rulesetFightLiveStates({ encounter } as never)[KEY]?.stable, true);
    // Back up, it is gone.
    mara.down = false;
    mara.dying = false;
    mara.stable = false;
    const stored = { ...(mara.sheet!.live as object), stable: true };
    mara.sheet!.live = stored as never;
    assert.equal(rulesetFightLiveStates({ encounter } as never)[KEY]?.stable, undefined);
  } finally {
    await store.remove();
  }
}

// ── Dying kept as a value ──
{
  const rulesOf = (edit: (doc: Record<string, any>) => void = () => {}): RulesetDefinition => {
    const doc = JSON.parse(fiveEText);
    doc.sheet.live.tracks.push(
      { id: "dying", label: "Dying", min: 0, max: 5 },
      { id: "wounded", label: "Wounded", min: 0, max: 3 },
      { id: "doomed", label: "Doomed", min: 0, max: 4 },
      { id: "owing", label: "Owing", min: 0, max: 10 },
    );
    doc.combat.dying = {
      kind: "value",
      track: "dying",
      wounded: "wounded",
      doomed: "doomed",
      diesAt: 4,
      down: { normal: 1, critical: 2 },
      recovery: { dice: { count: 1, sides: 20 }, dc: 10 },
      damageWhileDown: { normal: 1, critical: 2 },
      condition: "unconscious",
    };
    edit(doc);
    const result = parseRulesetDefinition(doc);
    assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
    return result.definition;
  };
  const rules = rulesOf();
  /** The limit off the sheet, 5 at level 5 as Diehard makes it, over a track that stops at 4. */
  const short = rulesOf((doc) => {
    doc.sheet.derived.push({
      id: "dies_at",
      label: "Dies at",
      op: "sum",
      of: [{ field: "level" }],
      section: "combat",
    });
    doc.sheet.live.tracks.find((one: any) => one.id === "dying").max = 4;
    doc.combat.dying.diesAt = { derived: "dies_at" };
  });

  type Sheet = {
    hp?: number;
    stable?: true;
    conditions?: string[];
    temp?: number;
    daySaves?: RulesetLiveState["daySaves"];
  } & Partial<Record<"dying" | "wounded" | "doomed" | "owing", number>>;
  const at = ({ hp = 0, temp, stable, daySaves, conditions = hp > 0 ? [] : ["unconscious"], ...tracks }: Sheet) =>
    ({
      pools: { hp: { value: hp, ...(temp ? { temp } : {}) } },
      tracks,
      conditions,
      ...(stable ? { stable } : {}),
      ...(daySaves ? { daySaves } : {}),
    }) as never as RulesetLiveState;
  const body = defaultRulesetSheetBuild(rules);
  body.fields = { ...body.fields, hp_max: 20, level: 5 };
  const stands = (live: unknown, under = rules) => {
    const sheet = readRulesetLive(under, body, live);
    const value = (id: string) => sheet.tracks.find((one) => one.id === id)!.value;
    return {
      hp: sheet.pools.find((one) => one.key === "hp")!.value,
      dying: value("dying"),
      wounded: value("wounded"),
      doomed: value("doomed"),
      out: sheet.conditions.some((one) => one.id === "unconscious" && one.active),
      stable: (live as RulesetLiveState | undefined)?.stable === true,
      dead: rulesetSheetDead(under, body, live),
    };
  };
  /** What the commands leave Mara's sheet at, and what the Game Master is told of each. */
  const play = (sheet: Sheet, commands: string[], under = rules) => playFrom(at(sheet), commands, under);
  const playFrom = (live: unknown, commands: string[], under: RulesetDefinition) => {
    const done = applySheetCommandTags(
      commands.map((command) => (command.startsWith("[") ? command : `[sheet: who="Mara" ${command}]`)).join(" "),
      { definition: under, cards: [{ name: "Mara", build: body }], playerName: "Mara", live: { [KEY]: live as never } },
    );
    return {
      ...stands(done.live[KEY], under),
      live: done.live[KEY],
      ok: done.outcomes.map((one) => one.ok),
      why: done.outcomes.map((one) => one.reason),
      said: done.outcomes.map((one) => one.now ?? ""),
    };
  };
  const is = (got: object, want: Record<string, unknown>, what: string) =>
    assert.deepEqual(
      Object.fromEntries(Object.keys(want).map((key) => [key, (got as Record<string, unknown>)[key]])),
      want,
      what,
    );
  const hurt = (amount: number) => `op="damage" pool="hp" amount="${amount}"`;
  const heal = (amount: number) => `op="restore" pool="hp" amount="${amount}"`;
  const dyingTo = (value: number) => `op="track" track="dying" to="${value}"`;
  const doomedTo = (value: number) => `op="track" track="Doomed" to="${value}"`;
  const dead = { hp: 0, dying: 4, doomed: 0, dead: true, stable: false };

  /** The same rules with a pool that brings somebody back from dying. */
  const rescuing = (doc: Record<string, any>) => {
    doc.sheet.live.pools.push({ id: "luck", label: "Luck", max: { const: 3 }, start: "full" });
    doc.combat.dying.rescue = { pool: "luck" };
  };
  const fortunate = rulesOf(rescuing);
  const luckLimit = rulesOf((doc) => {
    rescuing(doc);
    doc.combat.dying.diesAt = { livePool: "luck" };
  });
  const luckOf = (live: unknown, under = fortunate) =>
    readRulesetLive(under, body, live).pools.find((one) => one.key === "luck")!.value;
  const lucklive = (sheet: Sheet, luck: number) => {
    const live = at(sheet);
    return { ...live, pools: { ...live.pools, luck: { value: luck } } } as RulesetLiveState;
  };
  const luckyFrom = (live: unknown, commands: string[], under = fortunate) => {
    const got = playFrom(live, commands, under);
    return { ...got, luck: luckOf(got.live, under) };
  };
  const lucky = (sheet: Sheet, luck: number, commands: string[], under = fortunate) =>
    luckyFrom(lucklive(sheet, luck), commands, under);

  await runNamedCases([
    {
      name: "harm at 0 raises dying, and starts it afresh with wounded for the stable",
      run: () => {
        const struck = play({ dying: 1, wounded: 1 }, [hurt(3)]);
        is(struck, { dying: 2, wounded: 1, out: true, stable: false, dead: false }, "one more, wounded not added");
        assert.match(struck.said[0]!, /Dying 2/);
        const stable = play({ stable: true, wounded: 1 }, [hurt(3)]);
        is(stable, { dying: 2, wounded: 1, stable: false, out: true }, "as if dropped: 1 and wounded 1");
      },
    },
    {
      name: "dropping to 0 starts dying at 1 plus wounded, unconscious",
      run: () => {
        const dropped = play({ hp: 3, wounded: 1 }, [hurt(9)]);
        is(dropped, { hp: 0, dying: 2, wounded: 1, out: true, dead: false }, "dropped");
        assert.match(dropped.said[0]!, /Dying 2.*Unconscious on/);
        is(play({ hp: 3 }, [hurt(2)]), { hp: 1, dying: 0, out: false }, "still standing");
        is(play({ hp: 3, wounded: 3 }, [hurt(9)]), dead, "wounded 3 makes it 4, which kills");
        // However the last of it goes.
        is(play({ hp: 3 }, ['op="spend" pool="hp" amount="3"']), { hp: 0, dying: 1, out: true }, "paid away");
      },
    },
    {
      name: "healing ends dying, adds wounded and wakes",
      run: () => {
        const healed = play({ dying: 2 }, [heal(5)]);
        is(healed, { hp: 5, dying: 0, wounded: 1, out: false, stable: false }, "healed");
        assert.match(healed.said[0]!, /Dying 0; Wounded 1/);
        is(play({ dying: 2, wounded: 3 }, [heal(5)]), { wounded: 3 }, "wounded stops at its track");
        is(play({ stable: true, wounded: 1 }, [heal(5)]), { wounded: 1, out: false, stable: false }, "the stable wake");
        is(play({ hp: 4, conditions: ["unconscious"] }, [heal(5)]), { hp: 9, out: true }, "one asleep sleeps on");
        is(play({ dying: 2 }, ['op="rest" rest="long"']), { hp: 20, dying: 0, wounded: 1, out: false }, "a rest");
        is(play({ dying: 2 }, ['op="temp" pool="hp" amount="5"']), { hp: 0, dying: 2, out: true }, "a buffer is none");
      },
    },
    {
      name: "a rest that ends wounded leaves none of it",
      run: () => {
        const tended = rulesOf((doc) =>
          doc.rests.find((one: any) => one.id === "long").restore.push({ track: "wounded", to: 0 }),
        );
        is(play({ dying: 2, wounded: 1 }, ['op="rest" rest="long"'], tended), { dying: 0, wounded: 0 }, "rested");
      },
    },
    {
      name: "a rest that ends wounded begins its count again, so what comes after it adds its own",
      run: () => {
        const tended = rulesOf((doc) =>
          doc.rests.find((one: any) => one.id === "long").restore.push({ track: "wounded", to: 0 }),
        );
        const wounds = 'op="track" track="wounded" by="1"';
        const rest = 'op="rest" rest="long"';
        is(play({ hp: 9 }, [wounds, rest, hurt(30), heal(5)], tended), { hp: 5, dying: 0, wounded: 1 }, "by hand");
        is(play({ dying: 1 }, [heal(5), rest, hurt(30), heal(5)], tended), { hp: 5, wounded: 1 }, "by the rule");
      },
    },
    {
      name: "a rest whose step for wounded does not hold on this sheet adds the wound as any other",
      run: () => {
        const tended = (atLeast: number) =>
          rulesOf((doc) =>
            doc.rests
              .find((one: any) => one.id === "long")
              .restore.push({ track: "wounded", to: 0, when: { value: { field: "level" }, atLeast } }),
          );
        const rest = ['op="rest" rest="long"'];
        is(play({ dying: 2, wounded: 1 }, rest, tended(5)), { dying: 0, wounded: 0 }, "level 5 of 5");
        is(play({ dying: 2, wounded: 1 }, rest, tended(6)), { dying: 0, wounded: 2 }, "level 5 of 6");
      },
    },
    {
      name: "a word that is another track's id moves that track, and is none of dying's",
      run: () => {
        const named = rulesOf((doc) => {
          doc.sheet.live.tracks.unshift({ id: "peril", label: "Strain", min: 0, max: 5 });
          doc.sheet.live.tracks.find((one: any) => one.id === "dying").label = "Peril";
        });
        const strain = (live: unknown) =>
          readRulesetLive(named, body, live).tracks.find((one) => one.id === "peril")!.value;
        const peril = 'op="track" track="Peril" by="1"';
        const both = play({ dying: 1 }, [peril, hurt(3)], named);
        is(both, { dying: 2 }, "the blow still counts");
        assert.equal(strain(both.live), 1);
        const late = play({ dying: 4 }, [peril], named);
        is(late, { dying: 4, dead: true, ok: [true] }, "the dead may be strained");
        is(
          play({ dying: 4 }, ['op="track" track="Peril" to="0"', heal(5)], named),
          { hp: 0, dead: true },
          "not raised",
        );
      },
    },
    {
      name: "a move by hand stops where upto says, beside the rule's own or alone",
      run: () => {
        const capped = (track: string, by: number, upTo: number) =>
          `op="track" track="${track}" by="${by}" upto="${upTo}"`;
        is(play({ dying: 1 }, [capped("dying", 3, 2)]), { dying: 2, dead: false }, "dying");
        is(play({ dying: 2, wounded: 1 }, [capped("wounded", 2, 2)]), { dying: 2, wounded: 2 }, "wounded");
        is(play({ dying: 3 }, [capped("dying", 2, 2)]), { dying: 3 }, "already past it");
        is(play({ dying: 1 }, [hurt(3), capped("dying", 3, 2)]), { dying: 2 }, "after a blow");
        is(play({ dying: 1 }, [capped("dying", 3, 2), hurt(3)]), { dying: 2 }, "before it");
        is(play({ dying: 1 }, [capped("dying", 3, 2), hurt(3), hurt(3)]), { dying: 3, dead: false }, "and one more");
      },
    },
    {
      name: "harm dealt as days pass counts as a blow",
      run: () => {
        const owes = (harm?: { flat: number }): Sheet => ({
          conditions: ["unconscious", "poisoned"],
          daySaves: { poisoned: { save: "con_save", difficulty: 40, every: 1, ...(harm ? { harm } : {}) } },
        });
        const day = 'op="pass" days="1"';
        is(play({ dying: 1, ...owes({ flat: 3 }) }, [day]), { hp: 0, dying: 2, stable: false }, "while dying");
        is(play({ stable: true, ...owes({ flat: 3 }) }, [day]), { dying: 1, stable: false }, "while stable");
        is(play({ ...owes({ flat: 9 }), hp: 3 }, [day]), { hp: 0, dying: 1 }, "dropped by it");
        is(play({ dying: 1, ...owes() }, [day]), { dying: 1 }, "a failed save that deals nothing");
        is(play({ dying: 1 }, [day]), { dying: 1 }, "a quiet day");
        // What a condition deals as it ends is the same.
        const midnight = rulesOf((doc) => {
          const declared = doc.combat.conditions.find((one: any) => one.condition === "poisoned");
          declared.onEnd = { harm: { flat: 4, type: "poison" } };
        });
        const ending = { ...at({ dying: 1, conditions: ["unconscious", "poisoned"] }), dayClocks: { poisoned: 1 } };
        const done = applySheetCommandTags(`[sheet: who="Mara" ${day}]`, {
          definition: midnight,
          cards: [{ name: "Mara", build: body }],
          playerName: "Mara",
          live: { [KEY]: ending as never },
        });
        is(stands(done.live[KEY], midnight), { dying: 2 }, "as it ends");
      },
    },
    {
      name: "days that pass together count each harm, as the same days passed one at a time do",
      run: () => {
        const saves = (owed: Record<string, [flat: number, every?: number]>) =>
          Object.fromEntries(
            Object.entries(owed).map(([id, [flat, every = 1]]) => [
              id,
              { save: "con_save", difficulty: 40, every, harm: { flat } },
            ]),
          );
        const sick = (owed: Record<string, [flat: number, every?: number]>): Sheet => ({
          conditions: ["unconscious", ...Object.keys(owed)],
          daySaves: saves(owed),
        });
        const pass = (days: number) => `op="pass" days="${days}"`;
        const alone = (days: number) => Array.from({ length: days }, () => pass(1));
        // The sheet, the days, and the dying they end at.
        const rows: Array<[Sheet, number, number, string]> = [
          [{ dying: 1, ...sick({ poisoned: [3] }) }, 2, 3, "each day raises it"],
          [{ dying: 1, ...sick({ poisoned: [3] }) }, 3, 4, "to the limit"],
          [{ dying: 1, ...sick({ poisoned: [3] }) }, 9, 4, "and no further"],
          [{ stable: true, wounded: 1, ...sick({ poisoned: [3] }) }, 2, 3, "the first starts it, wounded and all"],
          [{ ...sick({ poisoned: [2] }), hp: 3 }, 3, 2, "the one that drops them starts it"],
          [{ ...sick({ poisoned: [2] }), hp: 3, temp: 2 }, 3, 1, "a buffer goes first"],
          [{ dying: 1, ...sick({ poisoned: [3], blinded: [1] }) }, 1, 3, "two conditions in one day are two"],
          [{ dying: 1, ...sick({ poisoned: [3, 2] }) }, 3, 2, "only the days it is owed"],
          [{ ...sick({ poisoned: [1], blinded: [9] }), hp: 10 }, 2, 3, "in the order of the days"],
          [{ ...sick({ poisoned: [1] }), hp: 9 }, 3, 0, "harm that leaves them standing"],
        ];
        for (const [sheet, days, dying, what] of rows) {
          is(play(sheet, [pass(days)]), { dying, dead: dying === 4 }, `${what}, together`);
          is(play(sheet, alone(days)), { dying, dead: dying === 4 }, `${what}, one at a time`);
        }
        const by = 'op="track" track="dying" by="1"';
        const one = { dying: 1, ...sick({ poisoned: [3] }) };
        is(play(one, [by, pass(2)]), { dying: 3 }, "one of them written by hand before");
        is(play(one, [pass(2), by]), { dying: 3 }, "or after");
      },
    },
    {
      name: "a limit that reads doomed is read once doomed is cleared, so the dead stay dead",
      run: () => {
        const reading = rulesOf((doc) => {
          doc.sheet.derived.push({
            id: "dies_at",
            label: "Dies at",
            op: "stepTable",
            from: { liveTrack: "doomed" },
            table: [
              [0, 4],
              [1, 3],
            ],
            section: "combat",
          });
          doc.combat.dying.diesAt = { derived: "dies_at" };
        });
        is(play({ dying: 1, doomed: 1 }, [hurt(3)], reading), dead, "2 of 2, then 4 of 4");
      },
    },
    {
      name: "the Game Master moves dying by hand, and losing it so leaves them stable",
      run: () => {
        const up = play({ dying: 1 }, [dyingTo(3)]);
        is(up, { dying: 3, wounded: 0, dead: false, ok: [true] }, "up");
        is(play({ dying: 3 }, ['op="track" track="Dying" by="-1"']), { dying: 2, wounded: 0, ok: [true] }, "down");
        is(play({ stable: true }, [dyingTo(1)]), { dying: 1, stable: false }, "dying again");
        const lost = play({ dying: 1 }, ['op="track" track="dying" by="-2"']);
        is(lost, { hp: 0, dying: 0, wounded: 1, stable: true, out: true }, "lost");
        assert.match(lost.said[0]!, /Dying 0; Wounded 1; stable/);
        is(play({ dying: 1 }, [dyingTo(0), hurt(2)]), { dying: 2, wounded: 1, stable: false }, "and struck again");
        is(play({ dying: 3 }, [dyingTo(4)]), dead, "to the limit");
        is(play({ hp: 6, dying: 1 }, [dyingTo(0)]), { hp: 6, wounded: 1, stable: false }, "standing, never stable");
      },
    },
    {
      name: "dying lowered to 0 and health given in one reply add wounded once, in either order",
      run: () => {
        for (const commands of [
          [dyingTo(0), heal(5)],
          [heal(5), dyingTo(0)],
        ])
          is(play({ dying: 2 }, commands), { hp: 5, dying: 0, wounded: 1, out: false, stable: false }, commands[0]!);
      },
    },
    {
      name: "the limit kills: dying at the undoomed limit, doomed cleared",
      run: () => {
        const killed = play({ dying: 2, doomed: 1 }, [hurt(3)]);
        is(killed, dead, "3 of 3, doomed 1");
        assert.match(killed.said[0]!, /Doomed 0; Dying 4; dead/);
        is(stands(at({ dying: 4 })), { dead: true }, "a fight's death, doomed cleared");
        is(stands(at({ dying: 3 })), { dead: false }, "one short");
        is(stands(at({ dying: 3, doomed: 1 })), { dead: true }, "doomed 1 kills at 3");
        // A limit past its track's most is the track's most.
        is(stands(at({ dying: 4 }), short), { dead: true }, "5 over a track of 4");
        is(play({ dying: 3 }, [hurt(3)], short), dead, "dead there");
        is(play({ dying: 2 }, [hurt(3)], short), { dying: 3, dead: false }, "and not before");
      },
    },
    {
      name: "doomed kills where it brings the limit down to them",
      run: () => {
        is(play({ dying: 2 }, [doomedTo(1)]), { dying: 2, doomed: 1, dead: false }, "not yet");
        is(play({ dying: 2 }, [doomedTo(2)]), dead, "to where they are");
        is(play({ hp: 12, temp: 4 }, [doomedTo(3)]), { hp: 12, dead: false }, "standing, limit 1");
        is(play({ hp: 12, temp: 4 }, [doomedTo(4)]), { ...dead, out: true }, "standing, limit 0");
      },
    },
    {
      name: "the dead are left no health, however much of it there was",
      run: () => {
        const killed = play({ hp: 20, temp: 250_000, doomed: 3 }, [doomedTo(4)]);
        is(killed, dead, "doomed to 4");
        assert.equal(killed.said[0], "Doomed 4; Hit points 0/20; Doomed 0; Dying 4; Unconscious on; dead");
        // Nor any of what stood in front of it, for somebody who had none.
        const struck = play({ dying: 3, temp: 4 }, [hurt(1)]);
        is(struck, dead, "struck at 0");
        assert.equal(struck.live?.pools?.hp?.temp ?? 0, 0);
      },
    },
    {
      name: "a plain command neither raises nor changes the dead",
      run: () => {
        for (const command of [
          heal(5),
          'op="temp" pool="hp" amount="5"',
          'op="rest" rest="long"',
          'op="condition" condition="unconscious" active="false"',
          dyingTo(0),
          doomedTo(1),
        ])
          is(play({ dying: 4 }, [command]), { ...dead, ok: [false], why: ["dead"], out: true }, command);
        is(play({ dying: 4 }, [hurt(5)]), { ...dead, wounded: 0 }, "struck");
        // Only dying cleared counts, not some of it taken off.
        is(play({ dying: 4 }, [dyingTo(3), heal(5)]), { ...dead, ok: [false, false] }, "3 is no clearing");
        const some = 'op="track" track="dying" by="-4" upto="2"';
        is(play({ dying: 4 }, [some, heal(5)]), { ...dead, ok: [false, false] }, "nor is 4 off, stopping at 2");
        is(play({ dying: 4 }, ['op="track" track="dying" by="-4"', heal(5)]), { hp: 5, dead: false }, "all 4 off is");
      },
    },
    {
      name: "dying cleared and health given in one reply raise the dead, in either order",
      run: () => {
        for (const commands of [
          [dyingTo(0), heal(1)],
          [heal(1), dyingTo(0)],
        ])
          is(
            play({ dying: 4, wounded: 1 }, commands),
            { hp: 1, dying: 0, wounded: 1, out: false, dead: false, ok: [true, true] },
            "raised, and no more wounded: the dead were past dying",
          );
        // One of the two past what a reply may hold never happens, so neither does the revival.
        const others = Array.from({ length: 39 }, () => 'op="track" track="owing" by="0"');
        is(play({ dying: 4 }, [heal(1), ...others.slice(1), dyingTo(0)]), { hp: 1, dead: false }, "the 40th counts");
        is(play({ dying: 4 }, [heal(1), ...others, dyingTo(0)]), dead, "the 41st does not");
        is(play({ dying: 4 }, [dyingTo(0), ...others, heal(1)]), dead, "in either order");
        // Nor one whose heal something on them keeps off, until the reply takes that off too.
        const cursed = rulesOf((doc) => {
          doc.sheet.live.conditions.push({ id: "cursed", label: "Cursed" });
          doc.combat.conditions.push({ condition: "cursed", effects: ["cannot-heal"] });
        });
        const curse = { [KEY]: { ...(at({ dying: 4 }) as any), conditions: ["unconscious", "cursed"] } };
        const kept = (commands: string[]) =>
          stands(
            applySheetCommandTags(commands.map((command) => `[sheet: who="Mara" ${command}]`).join(" "), {
              definition: cursed,
              cards: [{ name: "Mara", build: body }],
              playerName: "Mara",
              live: curse as never,
            }).live[KEY],
          );
        is(kept([heal(1), dyingTo(0)]), dead, "cursed");
        is(kept([dyingTo(0), heal(1)]), dead, "cursed, in either order");
        const bare = 'op="restore" amount="1"';
        is(kept([bare, dyingTo(0)]), dead, "cursed, with health left unnamed");
        is(kept([dyingTo(0), bare]), dead, "and in either order");
        const off = (id: string) => `op="condition" condition="${id}" state="off"`;
        is(kept([off("unconscious"), dyingTo(0), heal(1)]), dead, "something else taken off");
        is(kept([heal(1), dyingTo(0), off("cursed")]), dead, "taken off too late");
        is(kept([off("Cursed"), bare, dyingTo(0)]), { hp: 1, dead: false }, "taken off first");
        // Nor a heal refused for anything else, or one that gives nothing back.
        is(play({ dying: 4 }, [heal(0), dyingTo(0)]), dead, "a heal of nothing");
        is(play({ dying: 4 }, [dyingTo(0), heal(0)]), dead, "in either order");
        is(play({ dying: 4 }, [bare, dyingTo(0)]), { hp: 1, dead: false }, "health left unnamed is health");
        const sealed = { pools: { hp: { value: 0, sealed: 20 } }, tracks: { dying: 4 }, conditions: ["unconscious"] };
        const held = applySheetCommandTags(`[sheet: who="Mara" ${dyingTo(0)}] [sheet: who="Mara" ${heal(1)}]`, {
          definition: rules,
          cards: [{ name: "Mara", build: body }],
          playerName: "Mara",
          live: { [KEY]: sealed } as never,
        });
        is(stands(held.live[KEY]), dead, "only a rest gives it back");
        is(
          kept(['op="condition" condition="cursed" state="off"', dyingTo(0), heal(1)]),
          { hp: 1, dead: false },
          "lifted",
        );
        const saves = (commands: string[]) =>
          hp(
            tell(commands.map((command) => `[sheet: who="Mara" ${command}]`).join(" "), {
              [KEY]: { pools: { hp: { value: 0 } }, tracks: { death_save_failures: 3 }, conditions: ["unconscious"] },
            } as never).live,
          );
        const wiped = 'op="track" track="death_save_failures" to="0"';
        assert.equal(saves([heal(1), wiped]), 1, "death saves wiped raise them");
        assert.equal(saves([heal(1), ...others, wiped]), 0, "and not past the limit");
      },
    },
    {
      name: "an ability that costs nothing changes nothing for the dying",
      run: () => {
        const light = {
          id: "light",
          label: "Light",
          rows: [{ list: "spells", values: { name: "Light", level: 0, prepared: true } }],
        } as unknown as RulesetCatalogEntry;
        const spells = rowsFromCatalogEntry("spells", light).map((row) => row.row);
        const ctx = {
          definition: rules,
          cards: [{ name: "Mara", build: { ...body, lists: { ...body.lists, spells } } as never }],
          playerName: "Mara",
          live: { [KEY]: at({ dying: 2 }) },
          catalogs: { spells: [light] },
        };
        const used = applySheetCommandTags('[sheet: who="Mara" op="use" name="Light"]', ctx);
        assert.equal(used.outcomes[0]?.ok, true, JSON.stringify(used.outcomes));
        is(stands(used.live[KEY]), { hp: 0, dying: 2, wounded: 0, out: true }, "still dying");
      },
    },
    {
      name: "an ability that heals its user spares their wounded where it says so",
      run: () => {
        const using = (extra: object) => {
          const rally = {
            id: "rally",
            label: "Rally",
            rows: [{ list: "spells", values: { name: "Rally", level: 0, prepared: true } }],
            mechanics: { kind: "heal", targets: "self", outsideFight: true, amount: { flat: 4 }, ...extra },
          } as unknown as RulesetCatalogEntry;
          const spells = rowsFromCatalogEntry("spells", rally).map((row) => row.row);
          const used = applySheetCommandTags('[sheet: who="Mara" op="use" name="Rally"]', {
            definition: rules,
            cards: [{ name: "Mara", build: { ...body, lists: { ...body.lists, spells } } as never }],
            playerName: "Mara",
            live: { [KEY]: at({ dying: 2, wounded: 1 }) },
            catalogs: { spells: [rally] },
          });
          assert.equal(used.outcomes[0]?.ok, true, JSON.stringify(used.outcomes));
          return stands(used.live[KEY]);
        };
        is(using({}), { hp: 4, dying: 0, wounded: 2, out: false }, "as any heal");
        is(using({ sparesWounded: true }), { hp: 4, dying: 0, wounded: 1, out: false }, "spared");
      },
    },
    {
      name: "an item used outside a fight follows it too",
      run: () => {
        const using = (sheet: Sheet, use: Record<string, unknown>) => {
          const item = {
            name: "Draught",
            use: rulesetItemUseSchema.parse({ consumes: true, targets: "self", ...use }),
          };
          const used = useRulesetItemOutsideFight({
            definition: rules,
            itemOf: () => ({ ref: "kit/draught", name: "Draught", entry: { id: "draught", item } }) as never,
            stacks: [{ id: "one", item: "kit/draught", name: "Draught", quantity: 1 }] as never,
            stackId: "one",
            user: { name: "Mara", build: body, live: at(sheet) },
            roll: () => 1,
          });
          assert.ok(used.ok, JSON.stringify(used));
          return { ...stands(used.live), now: used.said.parts[0]?.now };
        };
        const drunk = using({ dying: 2 }, { kind: "heal", amount: { flat: 5 } });
        is(drunk, { hp: 5, dying: 0, wounded: 1, out: false }, "healed");
        assert.match(drunk.now!, /5\/20; Dying 0; Wounded 1/);
        is(using({ hp: 3 }, { kind: "attack", amount: { flat: 9 } }), { hp: 0, dying: 1, out: true }, "poisoned");
        is(
          using(
            { dying: 4 },
            { kind: "heal", amount: { flat: 5 }, revives: { withinRounds: 10, health: { flat: 5 } } },
          ),
          { hp: 5, dying: 0, wounded: 0, dead: false, out: false },
          "raised",
        );
      },
    },
    {
      name: "one fall, blow or loss written by the Engine's rule and by hand counts once",
      run: () => {
        const by = (value: number, track = "dying") => `op="track" track="${track}" by="${value}"`;
        const woundedTo = (value: number) => `op="track" track="wounded" to="${value}"`;
        const up = { hp: 3 };
        // The sheet, the commands in order, and the dying and wounded they leave.
        const rows: Array<[Sheet, string[], number, number]> = [
          [up, [hurt(9), by(1)], 1, 0],
          [up, [by(1), hurt(9)], 1, 0],
          [{ ...up, wounded: 2 }, [hurt(9), by(1)], 3, 2],
          [{ ...up, wounded: 2 }, [by(1), hurt(9)], 3, 2],
          [{ ...up, wounded: 2 }, [hurt(9), dyingTo(1)], 3, 2],
          [up, [dyingTo(2), hurt(9)], 2, 0],
          [up, [hurt(9), dyingTo(2)], 2, 0],
          [{ dying: 1 }, [hurt(3), by(1)], 2, 0],
          [{ dying: 1 }, [by(1), hurt(3)], 2, 0],
          [{ dying: 2 }, [hurt(3), by(1)], 3, 0],
          [{ dying: 2 }, [by(1), hurt(3)], 3, 0],
          [{ dying: 2 }, [dyingTo(3), hurt(3)], 3, 0],
          [{ dying: 2 }, [hurt(3), dyingTo(3)], 3, 0],
          [{ stable: true, wounded: 1 }, [by(1), hurt(3)], 2, 1],
          [{ stable: true, wounded: 1 }, [hurt(3), by(1)], 2, 1],
          // Two blows are two, and one of them written by hand as well is still two.
          [{ dying: 1 }, [hurt(3), hurt(3)], 3, 0],
          [{ dying: 1 }, [hurt(3), by(1), hurt(3)], 3, 0],
          [up, [hurt(9), hurt(3)], 2, 0],
          [up, [by(1), hurt(9), hurt(3)], 2, 0],
          // A number named again raises nothing, and a higher one after it does.
          [{ dying: 1 }, [hurt(3), dyingTo(2), dyingTo(2)], 2, 0],
          [{ dying: 1 }, [dyingTo(2), dyingTo(2), hurt(3)], 2, 0],
          [{ dying: 1 }, [hurt(3), by(1), dyingTo(2)], 2, 0],
          [{ dying: 1 }, [hurt(3), dyingTo(2), by(1)], 3, 0],
          [{ dying: 1 }, [hurt(3), dyingTo(2), dyingTo(3)], 3, 0],
          [{ dying: 2 }, [hurt(3), dyingTo(0), dyingTo(3)], 3, 1],
          // Lowered by hand, it goes where it is put.
          [{ dying: 2 }, [hurt(3), by(-1)], 2, 0],
          [{ dying: 2 }, [by(-1), hurt(3)], 2, 0],
          [{ dying: 3 }, [dyingTo(1)], 1, 0],
          // A raise taken back no longer stands for the next blow or wound.
          [{ dying: 1 }, [by(1), by(-1), hurt(3)], 2, 0],
          [{ dying: 1 }, [by(1), dyingTo(1), hurt(3)], 2, 0],
          [{ dying: 1 }, [by(2), by(-1), hurt(3)], 2, 0],
          [{ dying: 1 }, [by(2), by(-1), hurt(3), hurt(3)], 3, 0],
          [{ dying: 2 }, [by(1), by(-2), hurt(3)], 2, 0],
          [{ dying: 1 }, [hurt(3), by(-1), by(1)], 2, 0],
          [{ dying: 1 }, [hurt(3), by(1), by(-1), hurt(3)], 2, 0],
          [{ dying: 2 }, [by(1, "wounded"), by(-1, "wounded"), heal(5)], 0, 1],
          [{ dying: 2 }, [by(1, "wounded"), woundedTo(0), heal(5)], 0, 1],
          [{ dying: 2 }, [heal(5), by(-1, "wounded"), by(1, "wounded")], 0, 1],
          // Wounded by hand stands for the one losing dying adds.
          [{ dying: 2 }, [heal(5), by(1, "wounded")], 0, 1],
          [{ dying: 2 }, [by(1, "wounded"), heal(5)], 0, 1],
          [{ dying: 2 }, [woundedTo(1), heal(5)], 0, 1],
          [{ dying: 2 }, [heal(5), woundedTo(1)], 0, 1],
          [{ dying: 2 }, [woundedTo(1), dyingTo(0)], 0, 1],
          [{ dying: 2 }, [dyingTo(0), woundedTo(1)], 0, 1],
          [{ dying: 2, wounded: 1 }, [heal(5), by(1, "wounded")], 0, 2],
          // Only what the track really moved by was raised: it goes no further than its most.
          [{ dying: 2, wounded: 2 }, [by(2, "wounded"), by(-1, "wounded"), heal(5)], 0, 3],
          [{ dying: 2, wounded: 2 }, [woundedTo(9), by(-1, "wounded"), heal(5)], 0, 3],
          [{ dying: 2, wounded: 2 }, [by(9, "wounded"), woundedTo(2), heal(5)], 0, 3],
          [{ dying: 1, wounded: 1 }, [by(1, "wounded"), by(-9, "wounded"), heal(5)], 0, 1],
          [{ dying: 1 }, [by(-9), hurt(3), heal(5)], 0, 2],
          // And the rule's own raises no more than the ones by hand.
          [{ dying: 1, wounded: 3 }, [dyingTo(0), by(1), dyingTo(0), by(-1, "wounded"), by(1, "wounded")], 0, 3],
          // A sheet back at its defaults has nothing stored, and takes its raises back all the same.
          [{ hp: 20 }, [by(1, "wounded"), by(-1, "wounded"), hurt(20), heal(5)], 0, 1],
          [{ hp: 20 }, [by(1, "wounded"), woundedTo(0), hurt(20), heal(5)], 0, 1],
          // A fall after getting up is another fall, and getting up from it another wound.
          [up, [hurt(9), heal(5), hurt(9)], 2, 1],
          [up, [hurt(9), heal(5), hurt(9), heal(5)], 0, 2],
        ];
        for (const [sheet, commands, dying, wounded] of rows) {
          const got = play(sheet, commands);
          is(got, { dying, wounded, dead: false }, `${JSON.stringify(sheet)}: ${commands.join(", ")}`);
          assert.ok(
            got.ok.every((one) => one),
            commands.join(", "),
          );
        }
        // The Game Master is told where it stands, not where the second counting would have put it.
        const told = play(up, [hurt(9), by(1)]);
        assert.match(told.said[1]!, /Dying 1/);
        assert.doesNotMatch(told.said[1]!, /Dying 2/);
        const wounds = play({ dying: 2 }, [heal(5), by(1, "wounded")]);
        assert.match(wounds.said[1]!, /^Wounded 1$/);
        // Each character has a count of their own.
        const both = applySheetCommandTags(
          `[sheet: who="Mara" ${hurt(9)}] [sheet: who="Finn" ${hurt(9)}] [sheet: who="Finn" ${by(1)}] [sheet: who="Mara" ${hurt(9)}]`,
          {
            definition: rules,
            cards: [
              { name: "Mara", build: body },
              { name: "Finn", build: body },
            ],
            playerName: "Mara",
            live: { [KEY]: at(up), finn: at(up) },
          },
        );
        assert.deepEqual([stands(both.live[KEY]).dying, stands(both.live.finn).dying], [2, 1]);
      },
    },
    {
      name: "the dead raised are never wounded for it, whatever of it is written",
      run: () => {
        const sheet = { dying: 3, doomed: 1 };
        for (const commands of [
          [doomedTo(0), dyingTo(0), heal(5)],
          [dyingTo(0), heal(5)],
          [heal(5), dyingTo(0), doomedTo(0)],
        ])
          is(play(sheet, commands), { hp: 5, dying: 0, wounded: 0, dead: false, out: false }, commands.join(", "));
        // Raised, they are alive again: a fall after it counts.
        is(play(sheet, [dyingTo(0), heal(5), hurt(9), heal(5)]), { hp: 5, wounded: 1 }, "raised, felled, healed");
      },
    },
    {
      name: "what an item deals whoever takes it up follows it too",
      run: () => {
        const touch = (sheet: Sheet) => {
          const harm = rulesetItemTouchHarm({
            definition: rules,
            item: { category: "gear", touchHarms: [{ flat: 9 }] } as never,
            user: { build: body, live: at(sheet) },
            roll: () => 1,
          })!;
          return { ...stands(harm.live), now: harm.now! };
        };
        const dropped = touch({ hp: 3, wounded: 1 });
        is(dropped, { hp: 0, dying: 2, out: true }, "dropped");
        assert.match(dropped.now, /^0\/20; Dying 2; Unconscious on$/);
        is(touch({ hp: 12 }), { hp: 3, dying: 0, now: "3/20" }, "standing");
        assert.match(touch({ dying: 3 }).now, /Dying 4; dead/);
      },
    },
    {
      name: "a death by using an item again before a rest is said",
      run: () => {
        const item = {
          name: "Ring",
          use: rulesetItemUseSchema.parse({
            kind: "buff",
            targets: "self",
            againBeforeRest: {
              rests: ["long"],
              save: { save: "con_save", difficulty: 30 },
              tracks: [{ track: "doomed", by: 4 }],
            },
          }),
        };
        const used = useRulesetItemOutsideFight({
          definition: rules,
          itemOf: () => ({ ref: "kit/ring", name: "Ring", entry: { id: "ring", item } }) as never,
          stacks: [{ id: "one", item: "kit/ring", name: "Ring", quantity: 1, usesLeft: { a: 1 } }] as never,
          stackId: "one",
          user: { name: "Mara", build: body, live: at({ hp: 9 }) },
          roll: () => 1,
        });
        assert.ok(used.ok, JSON.stringify(used));
        is(stands(used.live), dead, "doomed to the limit");
        assert.match(rulesetItemUseLine(used.said), /Doomed 0; Dying 4; Unconscious on; dead/);
      },
    },
    {
      name: "the pool a rescue spends brings them back from a blow, a fall or a number that kills",
      run: () => {
        const back = { hp: 0, dying: 0, dead: false, stable: true, out: true, luck: 0 };
        const struck = lucky({ dying: 3, wounded: 1 }, 2, [hurt(3)]);
        is(struck, { ...back, wounded: 1 }, "struck at the last step");
        assert.equal(struck.said[0], "0/20; Luck 0/3 (2 spent); Dying 0; stable");
        is(lucky({ dying: 3, wounded: 1 }, 0, [hurt(3)]), { ...dead, wounded: 1, luck: 0 }, "nothing left to spend");
        is(
          lucky({ dying: 3, doomed: 1 }, 3, [hurt(3)]),
          { dead: true, stable: false, luck: 3 },
          "already dead at 3 of 3",
        );
        is(lucky({ dying: 2, doomed: 1 }, 3, [hurt(3)]), { ...back, doomed: 1 }, "doomed stays as it is");
        is(lucky({ dying: 2 }, 3, [hurt(3)]), { dying: 3, luck: 3 }, "not before it would kill");
        const fell = lucky({ hp: 3, wounded: 3 }, 1, [hurt(9)]);
        is(fell, { ...back, wounded: 3 }, "dropped straight to it");
        assert.match(fell.said[0]!, /^0\/20; Luck 0\/3 \(1 spent\); Unconscious on; stable$/);
        is(lucky({ hp: 3, wounded: 3 }, 0, [hurt(9)]), { ...dead, luck: 0 }, "or dead of it");
        // All of it goes, however much there is.
        const deep = rulesOf((doc) => {
          rescuing(doc);
          doc.sheet.live.pools.find((one: any) => one.id === "luck").max = { field: "fortune" };
          doc.sheet.fields.push({
            id: "fortune",
            label: "Fortune",
            type: "number",
            min: 0,
            max: 900_000,
            default: 250_000,
          });
        });
        const rich = lucky({ dying: 3 }, 250_000, [hurt(3)], deep);
        is(rich, back, "250,000 of it");
        assert.match(rich.said[0]!, /Luck 0\/250000 \(250000 spent\)/);
        // By hand, dying or standing.
        for (const command of [dyingTo(4), dyingTo(5), 'op="track" track="dying" by="1"']) {
          const written = lucky({ dying: 3, wounded: 1 }, 2, [command]);
          is(written, { ...back, wounded: 1 }, command);
          assert.equal(written.said[0], "Luck 0/3 (2 spent); Dying 0; stable", command);
          is(lucky({ dying: 3 }, 0, [command]), { ...dead, luck: 0 }, command);
        }
        const standing = lucky({ hp: 6, temp: 2 }, 1, [dyingTo(4)]);
        is(standing, back, "they lie at 0 like anybody else it happens to");
        assert.equal(standing.said[0], "Luck 0/3 (1 spent); Hit points 0/20; Dying 0; Unconscious on; stable");
        // Without the rule the pool is only a pool.
        const unruled = rulesOf((doc) => {
          rescuing(doc);
          delete doc.combat.dying.rescue;
        });
        is(lucky({ dying: 3 }, 2, [hurt(3)], unruled), { ...dead, luck: 2 }, "no rescue declared");
      },
    },
    {
      name: "a rescue spends nothing on doomed, on the dead, or on a death that comes anyway",
      run: () => {
        is(lucky({ dying: 2 }, 2, [doomedTo(4)]), { ...dead, luck: 2 }, "doomed to 0");
        is(lucky({ dying: 2 }, 2, [doomedTo(2)]), { ...dead, luck: 2 }, "doomed down to them");
        is(lucky({ hp: 9 }, 2, [doomedTo(4)]), { ...dead, luck: 2 }, "standing");
        is(lucky({ dying: 4 }, 2, [hurt(3)]), { ...dead, luck: 2 }, "the dead");
        // A level that takes them out of any fight, which no rescue from dying lifts.
        const spent = rulesOf((doc) => {
          rescuing(doc);
          doc.combat.levels = [...(doc.combat.levels ?? []), { track: "owing", at: 6, defeats: true }];
        });
        is(lucky({ dying: 3, owing: 6 }, 2, [hurt(3)], spent), { ...dead, luck: 2 }, "a level that defeats");
        is(lucky({ dying: 3, owing: 5 }, 2, [hurt(3)], spent), { dead: false, luck: 0 }, "short of it");
        // Nor one of a track they are immune to, whose levels do nothing to them in a fight either.
        const proof = rulesOf((doc) => {
          rescuing(doc);
          doc.combat.levels = [...(doc.combat.levels ?? []), { track: "owing", at: 6, defeats: true }];
          doc.sheet.live.conditions.push({ id: "quit", label: "Quit" });
          doc.combat.conditions.push({ condition: "quit", conditionImmunities: ["owing"] });
        });
        const owing = { dying: 3, owing: 6 };
        const quit = { ...owing, conditions: ["unconscious", "quit"] };
        is(lucky(quit, 2, [hurt(3)], proof), { dead: false, stable: true, luck: 0 }, "immune to it");
        is(lucky(owing, 2, [hurt(3)], proof), { ...dead, luck: 2 }, "and not");
        const marked = rulesOf((doc) => {
          rescuing(doc);
          doc.combat.levels = [...(doc.combat.levels ?? []), { track: "dying", at: 4, defeats: true }];
        });
        is(lucky({ dying: 3 }, 2, [hurt(3)], marked), { dead: false, luck: 0 }, "one of dying itself is lifted");
        // Nor where no maximum is left to come back to.
        const sealed = { ...lucklive({ dying: 3 }, 2), pools: { hp: { value: 0, sealed: 20 }, luck: { value: 2 } } };
        is(luckyFrom(sealed, [hurt(3)]), { ...dead, luck: 2 }, "no maximum");
      },
    },
    {
      name: "a defeating level held off by a condition or its effect permits rescue",
      run: () => {
        const guarded = rulesOf((doc) => {
          rescuing(doc);
          doc.sheet.live.conditions.push({ id: "protected", label: "Protected" }, { id: "veiled", label: "Veiled" });
          doc.combat.conditions.push({ condition: "veiled", effects: ["attacks-against-disadvantage"] });
          doc.combat.levels = [
            { track: "owing", at: 6, defeats: true, notWhile: ["protected", "attacks-against-disadvantage"] },
          ];
        });
        const owing = { dying: 3, owing: 6 };
        for (const guard of ["protected", "veiled"]) {
          const held = { ...owing, conditions: ["unconscious", guard] };
          is(lucky(held, 2, [hurt(3)], guarded), { dying: 0, dead: false, stable: true, luck: 0 }, guard);
        }
        is(lucky(owing, 2, [hurt(3)], guarded), { ...dead, luck: 2 }, "unguarded");
        const asleep = rulesOf((doc) => {
          rescuing(doc);
          doc.combat.levels = [{ track: "owing", at: 6, defeats: true, notWhile: ["unconscious"] }];
        });
        is(
          lucky({ hp: 3, wounded: 3, owing: 6 }, 2, [hurt(4)], asleep),
          { dying: 0, dead: false, stable: true, out: true, luck: 0 },
          "the fall itself makes them unconscious",
        );
      },
    },
    {
      name: "a rescue spends nothing when spending the pool would kill the character",
      run: () => {
        const healthLimit = rulesOf((doc) => {
          rescuing(doc);
          doc.combat.dying.diesAt = { livePool: "hp" };
        });
        is(
          lucky({ hp: 4, doomed: 1 }, 3, [dyingTo(3)], healthLimit),
          { hp: 0, dying: 1, dead: true, stable: false, luck: 3 },
          "the rescue itself would empty their health",
        );
        const level = rulesOf((doc) => {
          rescuing(doc);
          doc.sheet.derived.push({
            id: "unlucky",
            label: "Unlucky",
            op: "stepTable",
            from: { livePool: "luck" },
            table: [
              [0, 1],
              [1, 0],
            ],
            section: "combat",
          });
          doc.combat.levels = [{ derived: "unlucky", at: 1, defeats: true }];
        });
        is(lucky({ dying: 2 }, 3, [hurt(3)], luckLimit), { dead: false, stable: true, luck: 0 }, "still survives at 0");
        for (const [under, dying, doomed] of [
          [luckLimit, 1, 1],
          [level, 3, 0],
        ] as const) {
          const struck = lucky({ dying, doomed }, 3, [hurt(3)], under);
          is(struck, { dead: true, stable: false, luck: 3 }, "struck while down");
          assert.doesNotMatch(struck.said.join(" "), /spent|stable/);
          // On entering a fight at zero health, wounded plus one reaches the same threshold.
          const opened = fightWith(lucklive({ wounded: dying, doomed }, 3), under, body);
          assert.ok(opened.defeated && !opened.stable);
          assert.equal(luckOf(opened.sheet!.live, under), 3);
        }
      },
    },
    {
      name: "each rise reads the death limit at the dying value it reaches",
      run: () => {
        const byDying = (table: number[][], rescue = true) =>
          rulesOf((doc) => {
            if (rescue) rescuing(doc);
            doc.sheet.derived.push({
              id: "dies_at",
              label: "Dies at",
              op: "stepTable",
              from: { liveTrack: "dying" },
              table,
              section: "combat",
            });
            doc.combat.dying.diesAt = { derived: "dies_at" };
          });
        const higher = byDying([
          [0, 1],
          [1, 4],
        ]);
        const sick = (dying: number): Sheet => ({
          dying,
          conditions: ["unconscious", "poisoned"],
          daySaves: { poisoned: { save: "con_save", difficulty: 40, every: 1, harm: { flat: 3 } } },
        });
        const twice = ['op="pass" days="2"'];
        // Before rescue was introduced, the command compared the total rise with its initial limit.
        const legacy = byDying(
          [
            [0, 1],
            [1, 4],
          ],
          false,
        );
        const dropped = play({ hp: 3 }, [hurt(3)], legacy);
        assert.match(dropped.said[0]!, /dead/);
        is(dropped, { dying: 1 }, "death uses the original limit");
        const dip = byDying(
          [
            [0, 4],
            [1, 1],
            [2, 4],
          ],
          false,
        );
        is(play(sick(0), twice, dip), { dying: 2, dead: false }, "all blows count before the death check");
        const spared = lucky(sick(3), 1, twice, higher);
        is(spared, { hp: 0, dying: 1, stable: false, dead: false, luck: 0 }, "one more blow after rescue");
        assert.doesNotMatch(spared.said[0]!, /dead/);
        is(lucky({ stable: true }, 1, [hurt(3)], higher), { dying: 1, dead: false, luck: 1 }, "no rescue needed");
        is(lucky({ stable: true }, 0, [hurt(3)], higher), { dying: 1, dead: false }, "no rescue available");
        const lower = byDying([
          [0, 4],
          [2, 2],
          [3, 5],
        ]);
        for (const command of [hurt(3), dyingTo(2)]) {
          is(lucky({ dying: 1 }, 1, [command], lower), { dying: 0, stable: true, luck: 0, dead: false }, command);
        }
        const killed = lucky(sick(1), 0, twice, lower);
        is(killed, { dying: 2, dead: true }, "the first blow kills before the limit rises again");
        assert.match(killed.said[0]!, /dead/);
        const falling = byDying([
          [0, 4],
          [2, 1],
        ]);
        is(lucky({ dying: 1 }, 0, [hurt(3)], falling), { dying: 2, dead: true }, "writing 1 would revive them");
        const rising = byDying([
          [0, 4],
          [4, 5],
        ]);
        is(
          lucky({ dying: 2, doomed: 1 }, 0, [hurt(3)], rising),
          { dying: 5, doomed: 0, dead: true },
          "clearing doomed and writing 4 would revive them",
        );
      },
    },
    {
      name: "each harm of one command is settled in turn, the pool spent once",
      run: () => {
        const sick = (wounded: number): Sheet => ({
          dying: 2,
          wounded,
          conditions: ["unconscious", "poisoned"],
          daySaves: { poisoned: { save: "con_save", difficulty: 40, every: 1, harm: { flat: 3 } } },
        });
        const days = (count: number) => `op="pass" days="${count}"`;
        const alone = (count: number) => Array.from({ length: count }, () => days(1));
        const twice = lucky(sick(0), 3, [days(2)], luckLimit);
        is(twice, { dead: true, dying: 1, luck: 0, stable: false }, "the second blow reaches the new limit");
        assert.match(twice.said[0]!, /dead/);
        const rows: Array<[number, number, Record<string, unknown>]> = [
          [0, 1, { dying: 3, luck: 1, stable: false }],
          [0, 2, { dying: 0, luck: 0, stable: true }],
          [0, 3, { dying: 1, luck: 0, stable: false, dead: false }],
          [1, 3, { dying: 2, wounded: 1, luck: 0 }],
          [0, 6, { ...dead, luck: 0 }],
        ];
        for (const [wounded, count, want] of rows) {
          is(lucky(sick(wounded), 1, [days(count)]), want, `wounded ${wounded}, ${count} together`);
          is(lucky(sick(wounded), 1, alone(count)), want, `wounded ${wounded}, ${count} one at a time`);
        }
      },
    },
    {
      name: "one event written by hand and by the rule is still one once it is survived",
      run: () => {
        const by = (value: number) => `op="track" track="dying" by="${value}"`;
        const up = { hp: 3, wounded: 3 };
        const rows: Array<[Sheet, string[], Record<string, unknown>]> = [
          [{ dying: 3 }, [hurt(3), by(1)], { dying: 0, stable: true }],
          [{ dying: 3 }, [by(1), hurt(3)], { dying: 0, stable: true }],
          [{ dying: 3 }, [hurt(3), dyingTo(4)], { dying: 0, stable: true }],
          [{ dying: 3 }, [dyingTo(4), hurt(3)], { dying: 0, stable: true }],
          [{ dying: 2 }, [hurt(3), by(1), hurt(3), by(1)], { dying: 0, stable: true }],
          [up, [hurt(9), dyingTo(4)], { dying: 0, stable: true }],
          [up, [dyingTo(4), hurt(9)], { dying: 0, stable: true }],
          [up, [dyingTo(4), hurt(9), hurt(3)], { ...dead }],
          // A second blow, or a second number, is another.
          [{ dying: 3 }, [hurt(3), hurt(3)], { dying: 1, stable: false }],
          [{ dying: 3 }, [hurt(3), by(1), hurt(3)], { dying: 1 }],
          [{ dying: 3 }, [by(1), hurt(3), hurt(3)], { dying: 1 }],
          [{ dying: 3 }, [hurt(3), by(1), by(1)], { dying: 1 }],
          // The number that blow got to may be named again, and no more than that: any other rise is its own.
          [{ dying: 3 }, [hurt(3), dyingTo(4), dyingTo(4)], { dying: 0, stable: true }],
          [{ dying: 3 }, [dyingTo(4), dyingTo(4), hurt(3)], { dying: 0, stable: true }],
          [{ dying: 3 }, [hurt(3), by(1), dyingTo(4)], { dying: 0, stable: true }],
          // Written higher than the blow took it, it is still that one rise, undone whole in either order.
          [{ dying: 3 }, [hurt(3), dyingTo(5)], { dying: 0, stable: true }],
          [{ dying: 3 }, [dyingTo(5), hurt(3)], { dying: 0, stable: true }],
          [{ dying: 3 }, [hurt(3), by(2)], { dying: 0, stable: true }],
          [{ dying: 3 }, [by(2), hurt(3)], { dying: 0, stable: true }],
          [{ dying: 3 }, [hurt(3), dyingTo(4), by(1)], { dying: 1, stable: false }],
          [{ dying: 3 }, [hurt(3), dyingTo(4), dyingTo(5)], { ...dead }],
          [{ dying: 3 }, [hurt(3), hurt(3), dyingTo(4)], { ...dead }],
          [{ dying: 3 }, [hurt(3), by(1), by(1), dyingTo(4)], { ...dead }],
          [{ dying: 3 }, [hurt(3), dyingTo(0), dyingTo(4)], { ...dead }],
          [{ dying: 3 }, [hurt(3), by(-1), by(1)], { dying: 1, stable: false }],
          [{ dying: 3 }, [hurt(3), hurt(3), by(1), by(1)], { dying: 1, stable: false }],
          [{ dying: 3 }, [hurt(3), dyingTo(1)], { dying: 1 }],
          // As is a fall after getting up.
          [{ dying: 3 }, [by(1), heal(5), hurt(9)], { dying: 1, wounded: 0 }],
          [{ dying: 3 }, [hurt(3), dyingTo(0), heal(5)], { hp: 5, dying: 0, wounded: 0, out: false }],
        ];
        for (const [sheet, commands, want] of rows) {
          const got = lucky(sheet, 1, commands);
          is(got, { ...want, luck: 0 }, `${JSON.stringify(sheet)}: ${commands.join(", ")}`);
          assert.ok(
            got.ok.every((one) => one),
            commands.join(", "),
          );
        }
        // Points given or taken in the same reply count from where they are written.
        const give = 'op="restore" pool="luck" amount="1"';
        is(lucky({ dying: 3 }, 0, [give, hurt(3)]), { dead: false, luck: 0 }, "given first");
        is(lucky({ dying: 3 }, 0, [hurt(3), give]), { dead: true, luck: 1 }, "given too late");
        const take = 'op="spend" pool="luck" amount="1"';
        is(lucky({ dying: 3 }, 1, [take, hurt(3)]), { dead: true, luck: 0 }, "taken first");
        const twice = lucky({ dying: 3 }, 1, [hurt(3), take]);
        is(twice, { dead: false, luck: 0, ok: [true, false], why: [undefined, "insufficient"] }, "spent already");
      },
    },
    {
      name: "an item's harm is rescued from, and one that spares wounded leaves it as it was",
      run: () => {
        const using = (
          sheet: Sheet,
          luck: number,
          use: Record<string, unknown>,
          usesLeft?: Record<string, number>,
          under = fortunate,
        ) => {
          const item = {
            name: "Draught",
            use: rulesetItemUseSchema.parse({ targets: "self", ...use }),
          };
          const used = useRulesetItemOutsideFight({
            definition: under,
            itemOf: () => ({ ref: "kit/draught", name: "Draught", entry: { id: "draught", item } }) as never,
            stacks: [{ id: "one", item: "kit/draught", name: "Draught", quantity: 1, usesLeft }] as never,
            stackId: "one",
            user: { name: "Mara", build: body, live: lucklive(sheet, luck) },
            roll: () => 1,
          });
          assert.ok(used.ok, JSON.stringify(used));
          return { ...stands(used.live, under), luck: luckOf(used.live, under), line: rulesetItemUseLine(used.said) };
        };
        const poison = { kind: "attack", amount: { flat: 9 } };
        const drunk = using({ dying: 3, wounded: 1 }, 2, poison);
        is(drunk, { dying: 0, wounded: 1, stable: true, dead: false, luck: 0 }, "poisoned");
        assert.match(drunk.line, /Luck 0\/3 \(2 spent\); Dying 0; stable/);
        is(using({ dying: 3 }, 0, poison), { ...dead, luck: 0 }, "with none left");
        // What it does after its harm, used again before a rest.
        const again = (...tracks: Array<{ track: string; by: number }>) => ({
          ...poison,
          againBeforeRest: { rests: ["long"], save: { save: "con_save", difficulty: 30 }, tracks },
        });
        const cursed = (sheet: Sheet, ...tracks: Array<{ track: string; by: number }>) =>
          using(sheet, 2, again(...tracks), { a: 1 });
        is(
          using({ dying: 2 }, 3, again({ track: "dying", by: 1 }), { a: 1 }, luckLimit),
          { dead: true, dying: 3, luck: 3, stable: false },
          "the item's extra point would reach the new limit",
        );
        is(cursed({ dying: 3 }, { track: "doomed", by: 4 }), { ...dead, luck: 2 }, "doomed to 0 as well");
        is(cursed({ dying: 3 }, { track: "dying", by: 4 }), { ...dead, luck: 2 }, "dying past it as well");
        // What it raises dying by besides goes on top of nothing, where its harm alone was what would kill.
        const onTop = { hp: 0, wounded: 0, dead: false, stable: false, out: true, luck: 0 };
        is(cursed({ dying: 3 }, { track: "dying", by: 1 }), { ...onTop, dying: 1 }, "struck, then 1 more");
        is(cursed({ dying: 3 }, { track: "dying", by: 2 }), { ...onTop, dying: 2 }, "struck, then 2 more");
        is(
          cursed({ hp: 3, wounded: 3 }, { track: "dying", by: 1 }),
          { ...onTop, wounded: 3, dying: 1 },
          "dropped, then 1 more",
        );
        is(
          cursed({ dying: 2 }, { track: "dying", by: 1 }),
          { dying: 0, stable: true, dead: false, luck: 0 },
          "where the raise is what would kill, nothing of it is left",
        );
        is(cursed({ dying: 2 }, { track: "doomed", by: 1 }), { ...dead, luck: 2 }, "doomed down to them");
        is(cursed({ dying: 3 }, { track: "doomed", by: 1 }), { dying: 0, doomed: 1, dead: false, luck: 0 }, "not to 0");
        const wound = { dying: 2, wounded: 1 };
        is(using(wound, 1, { kind: "heal", amount: { flat: 5 } }), { hp: 5, wounded: 2, luck: 1 }, "an ordinary heal");
        const spared = using(wound, 1, { kind: "heal", amount: { flat: 5 }, sparesWounded: true });
        is(spared, { hp: 5, dying: 0, wounded: 1, out: false, stable: false, luck: 1 }, "spared");
        assert.doesNotMatch(spared.line, /Wounded/);
        const item = { category: "gear", touchHarms: [{ flat: 9 }] } as never;
        const harm = rulesetItemTouchHarm({
          definition: fortunate,
          item,
          user: { build: body, live: lucklive({ dying: 3 }, 1) },
          roll: () => 1,
        })!;
        is(stands(harm.live, fortunate), { dying: 0, stable: true, dead: false }, "taken up");
        // Where the pool is only as large as something worn makes it.
        const charmed = rulesOf((doc) => {
          rescuing(doc);
          doc.sheet.derived.push({
            id: "luck_max",
            label: "Luck",
            op: "sum",
            of: [{ abilityMod: "cha" }],
            section: "combat",
          });
          doc.sheet.live.pools.find((one: any) => one.id === "luck").max = { derived: "luck_max" };
        });
        const charm = {
          item: { category: "gear", worn: { abilities: { cha: { set: 14 } } } },
          quantity: 1,
          worn: true,
          name: "Charm",
        } as unknown as RulesetSheetItem;
        const held = (items?: RulesetSheetItem[]) =>
          stands(
            rulesetItemTouchHarm({
              definition: charmed,
              item,
              user: { build: body, live: at({ dying: 3 }), items },
              roll: () => 1,
            })!.live,
            charmed,
          );
        is(held([charm]), { dying: 0, stable: true, dead: false }, "by a charm they wear");
        is(held(), dead, "without it");
      },
    },
    {
      name: "an item that spares wounded says so to the Game Master",
      run: () => {
        const use = (extra: object) =>
          rulesetItemUseText(
            rulesetItemFacts(fortunate, {
              category: "gear",
              use: rulesetItemUseSchema.parse({ kind: "heal", amount: { flat: 5 }, ...extra }),
            } as never).use!,
          );
        assert.match(use({ sparesWounded: true }), /does not raise Wounded/);
        assert.doesNotMatch(use({}), /Wounded/);
      },
    },
    {
      name: "the Game Master's sheet reads how far dying has gone and what a recovery check is against",
      run: () => {
        const tracksOf = (sheet: Sheet, under = rules) =>
          renderRulesetSheetBlock(under, { name: "Mara", build: body }, at(sheet))
            .split("\n")
            .find((line) => /Dying|Wounded|Owing/.test(line));
        assert.equal(tracksOf({ dying: 2 }), "Dying 2 of 4 (recovery DC 12)");
        assert.equal(
          tracksOf({ dying: 2, doomed: 1, wounded: 1 }),
          "Dying 2 of 3 (recovery DC 12), Wounded 1, Doomed 1",
        );
        assert.equal(tracksOf({ dying: 4 }), "Dying 4 of 4", "the dead make no check");
        const worn = rulesOf((doc) => {
          doc.combat.levels = [...(doc.combat.levels ?? []), { track: "owing", at: 6, defeats: true }];
        });
        assert.match(tracksOf({ dying: 2, owing: 6 }, worn)!, /^Dying 2 of 4(?! \()/, "nor do those past saving");
        assert.equal(tracksOf({ stable: true, wounded: 1 }), "Wounded 1");
        assert.equal(tracksOf({ stable: true }), undefined);
        const shown = rulesOf((doc) => {
          doc.sheet.live.tracks.find((one: any) => one.id === "dying").alwaysShow = true;
        });
        assert.equal(tracksOf({ hp: 9 }, shown), "Dying 0");
        // The difficulty off the sheet, as a fight reads it.
        const tough = rulesOf((doc) => {
          doc.combat.dying.recovery.dc = { field: "level" };
        });
        assert.equal(tracksOf({ dying: 2 }, tough), "Dying 2 of 4 (recovery DC 7)");
        assert.equal(readRulesetSheetDying(tough, body, at({ dying: 2 }))?.recoveryDc, 7);
        assert.equal(readRulesetSheetDying(rules, body, at({ hp: 9 }))?.recoveryDc, 10);
        // Dying saves read as they did.
        const saves = renderRulesetSheetBlock(
          definition,
          { name: "Mara", build },
          { tracks: { death_save_failures: 2 } },
        );
        assert.match(saves, /^Death save failures 2$/m);
      },
    },
    {
      name: "a track command means the track of that id before any of that label",
      run: () => {
        const named = rulesOf((doc) => {
          const tracks = doc.sheet.live.tracks;
          tracks.find((one: any) => one.id === "dying").label = "Recovery";
          tracks.unshift(
            { id: "gloom", label: "dying", min: 0, max: 5 },
            { id: "bruised", label: "harm", min: 0, max: 5 },
            {
              id: "harm",
              label: "Wounds",
              min: 0,
              max: 1,
              levels: [{ label: "Hurt", penalty: 0 }],
              kinds: [{ id: "cut", label: "Cut", severity: 0 }],
            },
          );
        });
        is(play({ dying: 1 }, [dyingTo(3)], named), { ok: [true], dying: 3 }, "by its id");
        is(play({ dying: 1 }, [dyingTo(0)], named), { ok: [true], dying: 0, stable: true }, "and by the rule");
        is(play({ dying: 1 }, ['op="track" track="Recovery" to="2"'], named), { ok: [true], dying: 2 }, "by its label");
        const marked = play({ hp: 9 }, ['op="damage" track="harm" kind="cut" amount="1"'], named);
        assert.deepEqual([marked.ok, marked.why], [[true], [undefined]], "a wound track too");
      },
    },
    {
      name: "a next fight reads what the story left",
      run: () => {
        const lost = play({ dying: 1 }, [dyingTo(0)]);
        const started = (live: unknown) =>
          createRulesetEncounter({
            definition: rules,
            seed: 1,
            roller: () => 10,
            combatants: [
              { id: "mara", name: "Mara", side: "party", build: body, live: live as never },
              { id: "orc", name: "Orc", side: "enemy", block },
            ],
          }).combatants.find((one) => one.id === "mara")!;
        is(started(lost.live), { down: true, stable: true }, "stable");
        is(started(play({ dying: 2, doomed: 1 }, [hurt(1)]).live), { defeated: true }, "dead");
      },
    },
    {
      name: "Held Ground has no dying saves to roll",
      run: async () => {
        const { buildSkillCheckRulesetContext } =
          await import("../../../packages/server/src/services/game/skill-check-resolution.service.js");
        const { rollStoryOwingWith, settlePendingReleaseWith } =
          await import("../../../packages/server/src/services/game/story-held-ground.service.js");
        const cards = [{ name: "Mara" }];
        const turn = {
          sheet: "",
          tells: [],
          released: { id: "valley", label: "The Held Autumn", felled: "die", owing: { track: "owing" } },
        } as never;
        const context = {
          skills: null,
          attributes: null,
          sheetAttributes: {},
          ruleset: buildSkillCheckRulesetContext(rules, cards, cards[0], { [KEY]: at({ hp: 9, owing: 2 }) }),
        };
        const told = rollStoryOwingWith(context, { gameCharacterCards: cards }, turn, () =>
          assert.fail("nothing is rolled"),
        );
        assert.equal(told.sheet, "", "the marks stay");
        assert.equal(told.tells.length, 1);
        assert.match(told.tells[0]!, /The Held Autumn has let go, but this game's ruleset has no dying saves/);
        // Left for a fight that ended first, what nothing rolled is not said to be settled.
        const { released, ...quiet } = turn as any;
        const late = (ruleset: unknown, owed = released) =>
          settlePendingReleaseWith(ruleset as never, { gameCharacterCards: cards }, quiet, owed, () => 20);
        const open = "The Held Autumn was let go as the fight on it ended.";
        assert.deepEqual(late(context).tells, [told.tells[0], open]);
        assert.equal(late(context).released, undefined);
        assert.equal(late(null).tells[1], open, "nor with no sheets to read");
        const settled = "The Held Autumn was let go as the fight on it ended, so what came due is settled now.";
        assert.deepEqual(late(null, { ...released, owing: undefined }).tells, [settled], "nothing owed");
      },
    },
  ]);
}

console.log(
  "Story stable: full successes in the story keep a hero stable into the next fight; failures are rolled or struck, never written.",
);
