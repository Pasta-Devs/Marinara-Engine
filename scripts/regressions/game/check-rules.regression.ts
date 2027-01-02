// Checks that move the sheet by themselves (Capability API 1.880): what a roll marks, what a player buys on it, and what
// a counter does at its end. Written on small definitions: a pool that keeps the highest, a roll under the sheet's
// number and a sum.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyRulesetSheetOp,
  applySheetCommandTags,
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  parseSkillCheckTagBody,
  readCheckStakes,
  readRulesetLive,
  rulesetKeptFace,
  rulesetLateBuys,
  type RulesetDefinition,
  type RulesetLiveState,
} from "../../../packages/shared/src/index.js";
import { getCapabilityPackageInstallIssue, manifest } from "../fixtures/ruleset-harness.js";
import { runNamedCases, type RegressionCase } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("check-rules");
try {
  const { buildSkillCheckRulesetContext, resolveSkillCheckTagsInContent } =
    await import("../../../packages/server/src/services/game/skill-check-resolution.service.js");
  const { askedBuy, withAskedBuy, withPaidCheckOnce } =
    await import("../../../packages/server/src/services/game/asked-buys.js");
  const cases: RegressionCase[] = [];
  const test = (name: string, run: RegressionCase["run"]) => cases.push({ name, run });
  type Doc = Record<string, any>;
  const five = JSON.parse(
    readFileSync(new URL("../../../docs/examples/rulesets/gravewatch.json", import.meta.url), "utf8"),
  ) as Doc;
  /** A small ruleset: one skill, one save, the given dice and counters. */
  const small = (resolution: Doc, tracks: Doc[], states: Doc[] = []): Doc => ({
    schemaVersion: five.schemaVersion,
    id: "small",
    version: 1,
    name: "Small",
    coverage: five.coverage,
    resolution: {
      abilityModifier: { op: "identity" },
      proficiencyTiers: [{ id: "none", label: "None", flat: 0 }],
      ...resolution,
    },
    sheet: {
      version: 1,
      sections: [{ id: "main", label: "Main" }],
      abilities: [{ id: "nerve", label: "Nerve", section: "main", min: 0, max: 99, default: resolution.start ?? 2 }],
      skills: [
        { id: "prowl", label: "Prowl", section: "main", ability: "nerve" },
        { id: "wreck", label: "Wreck", section: "main", ability: "nerve" },
      ],
      saves: [{ id: "resist", label: "Resist", section: "main", ability: "nerve" }],
      fields: [],
      lists: [],
      derived: [],
      live: { pools: [], tracks, text: [], conditions: [], states },
    },
    rests: [],
    gm: { ...five.gm, sheetSummary: undefined },
  });
  const read = (doc: Doc): RulesetDefinition => {
    const copy = structuredClone(doc);
    delete copy.resolution.start;
    const parsed = parseRulesetDefinition(copy);
    assert.ok(parsed.ok, JSON.stringify(parsed));
    return parsed.definition;
  };
  const roll = async (
    definition: RulesetDefinition,
    tag: string,
    live: RulesetLiveState = {},
    lastReply?: string,
    issued?: number[],
  ) => {
    const build = defaultRulesetSheetBuild(definition);
    const cards = [{ name: "Bram", rulesetSheet: { v: 1, build } }];
    const context = {
      skills: null,
      attributes: null,
      sheetAttributes: {},
      ruleset: buildSkillCheckRulesetContext(definition, cards, cards[0], { bram: live }),
    };
    const done = await resolveSkillCheckTagsInContent(tag, {
      loadContext: async () => context,
      rulesetPinned: true,
      lastReply: () => lastReply,
      ...(issued ? { issuedD20s: issued } : {}),
    });
    const now = readRulesetLive(definition, build, done.live?.bram ?? live);
    const track = (id: string) => now.tracks.find((entry) => entry.id === id)?.value;
    const record = parseSkillCheckTagBody(/\[skill_check:([^\]]*)\]/u.exec(done.content)![1]!)!.resolvedResult!;
    return { done, now, track, result: done.results?.[0] ?? record, record };
  };
  const counter = (id: string, max: number, more: Doc = {}) => ({ id, label: id, min: 0, max, default: 0, ...more });

  // Blades: resisting always works and costs 6 less the highest die; Stress past its last box is a Trauma.
  const blades = small(
    {
      kind: "dice-highest",
      die: { sides: 6 },
      pool: { min: 0, max: 7 },
      keep: 1,
      zeroDice: "lowest-of-two",
      critical: { count: 2 },
      situationalDice: { min: -4, max: 3 },
      difficultyLadder: [{ label: "Action", dc: 4 }],
      marks: [{ on: ["always"], saves: ["resist"], track: "stress", amount: { lessHighest: 6 } }],
      buys: [{ id: "push", label: "Push yourself", track: "stress", goes: "up", cost: 2, dice: 1 }],
    },
    [
      counter("stress", 9, { atMax: { marks: [{ track: "trauma", by: 1 }], resets: 0, text: "Out of the scene" } }),
      counter("trauma", 4),
    ],
  );
  const bladesNow = read(blades);
  test("resisting costs six less the highest die, and a push pays for its die before the roll", async () => {
    for (let i = 0; i < 20; i++) {
      const { result, track } = await roll(bladesNow, `[skill_check: skill="Resist" dc="4"]`);
      assert.equal(track("stress"), 6 - Math.max(...result.rolls), "six less the highest die");
    }
    const pushed = await roll(bladesNow, `[skill_check: skill="Prowl" dc="4" buy="push"]`);
    assert.equal(pushed.result.rolls.length, 3, "two dice and the one that was paid for");
    assert.equal(pushed.track("stress"), 2);
    assert.match(pushed.record.bought!, /Push yourself \(stress 2\)/u, "and the record says so");
    const over = await roll(bladesNow, `[skill_check: skill="Prowl" dc="4" buy="push"]`, { tracks: { stress: 7 } });
    assert.deepEqual(
      [over.track("stress"), over.track("trauma")],
      [0, 1],
      "the last box is a Trauma, and it begins again",
    );
    assert.match(over.record.bought!, /trauma 1, stress back to 0, Out of the scene/u);
    const broke = await roll(bladesNow, `[skill_check: skill="Prowl" dc="4" buy="push"]`, { tracks: { stress: 8 } });
    assert.equal(broke.result.rolls.length, 2, "a price that does not fit buys nothing");
    assert.equal(broke.track("stress"), 8);
    assert.equal(broke.result.bought, undefined);
    const party = await roll(bladesNow, `[skill_check: skill="Resist" dc="4" who="party"]`);
    assert.equal(party.track("stress"), 6 - Math.max(...party.result.rolls), "the party's roll marks each of them");
  });

  // A roll that fills a counter stands against a command of the same reply that puts it back.
  const lost = read({
    ...blades,
    sheet: {
      ...blades.sheet,
      live: {
        ...blades.sheet.live,
        tracks: [...blades.sheet.live.tracks, counter("ruin", 6, { atMax: { text: "They are lost" } })],
      },
    },
  });
  test("a roll that fills a counter stands against a command that puts it back", () => {
    const putBack = (ended: Record<string, number>, ruin: number) =>
      applySheetCommandTags(`[sheet: who="Bram" op="track" track="ruin" to="2"]`, {
        definition: lost,
        cards: [{ name: "Bram", build: defaultRulesetSheetBuild(lost) }],
        live: { bram: { tracks: { ruin } } },
        playerName: "Bram",
        ended: { bram: ended },
      }).outcomes[0]!.ok;
    assert.deepEqual([putBack({ ruin: 6 }, 6), putBack({}, 6), putBack({ ruin: 6 }, 5)], [false, true, true]);
  });

  test("a rest beside such a roll gives back everything but that counter", () => {
    const night = read({
      ...blades,
      sheet: {
        ...blades.sheet,
        live: {
          ...blades.sheet.live,
          tracks: [...blades.sheet.live.tracks, counter("ruin", 6, { atMax: { text: "They are lost" } })],
        },
      },
      rests: [
        {
          id: "night",
          label: "Night",
          restore: [
            { track: "ruin", to: "min" },
            { track: "trauma", to: "min" },
          ],
        },
      ],
    });
    const rest = (ended: Record<string, number>) => {
      const { live } = applySheetCommandTags(`[sheet: who="Bram" op="rest" rest="night"]`, {
        definition: night,
        cards: [{ name: "Bram", build: defaultRulesetSheetBuild(night) }],
        live: { bram: { tracks: { ruin: 6, trauma: 2 } } },
        playerName: "Bram",
        ended: { bram: ended },
      });
      const { tracks } = readRulesetLive(night, defaultRulesetSheetBuild(night), live.bram);
      return ["ruin", "trauma"].map((id) => tracks.find((track) => track.id === id)!.value);
    };
    assert.deepEqual(
      [rest({ ruin: 6 }), rest({})],
      [
        [6, 0],
        [0, 0],
      ],
    );
  });

  test("a counter two ends move is moved from where the first left it, and each end comes once", () => {
    const chain = read({
      ...blades,
      resolution: { ...blades.resolution, marks: undefined, buys: undefined },
      sheet: {
        ...blades.sheet,
        live: {
          ...blades.sheet.live,
          tracks: [
            counter("one", 3, {
              atMax: {
                marks: [
                  { track: "both", by: -2 },
                  { track: "two", by: 1 },
                ],
              },
            }),
            counter("two", 1, {
              atMax: {
                marks: [
                  { track: "both", by: 1 },
                  { track: "one", by: -1 },
                ],
              },
            }),
            counter("both", 9),
          ],
        },
      },
    });
    const build = defaultRulesetSheetBuild(chain);
    const done = applyRulesetSheetOp(
      chain,
      build,
      { tracks: { one: 2, both: 2 } },
      { op: "track", track: "one", by: 1 },
    );
    assert.ok(done.ok);
    const at = readRulesetLive(chain, build, done.live).tracks.map(({ id, value }) => [id, value]);
    assert.deepEqual(Object.fromEntries(at), { one: 2, two: 1, both: 1 });
  });

  test("dice the largest pool has no room for are not sold", async () => {
    const counted = small(
      {
        kind: "dice-pool",
        die: { sides: 6 },
        pool: { min: 1, max: 3 },
        target: { default: 5, min: 5, max: 5 },
        difficultyLadder: [{ label: "Fair", successes: 1 }],
        buys: [{ id: "push", label: "Push", track: "stress", goes: "up", dice: 1 }],
      },
      [counter("stress", 9)],
    );
    for (const [start, dice, stress] of [
      [2, 3, 1],
      [3, 3, 0],
    ] as const) {
      const definition = read({
        ...counted,
        sheet: { ...counted.sheet, abilities: [{ ...counted.sheet.abilities[0], default: start }] },
      });
      const { result, track } = await roll(definition, `[skill_check: skill="Prowl" dc="1" buy="push"]`);
      assert.deepEqual([result.rolls.length, track("stress")], [dice, stress]);
    }
  });

  test("where a die is thrown twice, the kept one says how a bonus is read", () => {
    const { kind, difficultyLadder, naturals } = fateNow.resolution as Doc as { [key: string]: never };
    const face = (more: Doc, rollMode: "advantage" | "disadvantage", rolls: number[]) =>
      rulesetKeptFace({ kind, difficultyLadder, naturals, dice: { count: 1, sides: 6 }, ...more } as never, {
        rolls,
        rollMode,
      });
    assert.equal(face({ dice: { count: 1, sides: 3, faces: [0, 1, 2] } }, "disadvantage", [3, 1]), 1);
    assert.equal(face({ openEnded: { high: 6 } }, "advantage", [6, 2, 4]), 6, "eight against four");
    assert.equal(face({ openEnded: { high: 6 } }, "advantage", [3, 6, 1]), 6);
  });

  // Trophy: a dark die over every light one is Ruin.
  const trophy = read({
    ...blades,
    resolution: {
      ...blades.resolution,
      zeroDice: "fail",
      dark: { label: "Dark", max: 5 },
      marks: [{ on: ["dark-highest"], track: "stress" }],
      buys: undefined,
    },
  });
  test("a dark die over every light one marks", async () => {
    let dark = 0;
    for (let i = 0; i < 40; i++) {
      const { result, track } = await roll(trophy, `[skill_check: skill="Prowl" dc="4" dark="2"]`);
      assert.equal(track("stress"), result.darkHighest ? 1 : 0);
      dark += result.darkHighest ? 1 : 0;
    }
    assert.ok(dark > 0, "it came up");
  });

  // Call of Cthulhu: Sanity at stake on the check itself, and Luck that makes a miss good.
  const cthulhu = small(
    {
      start: 50,
      kind: "roll-against",
      against: "at-most",
      dice: { count: 1, sides: 100 },
      difficultyLadder: [{ label: "Regular", dc: 0 }],
      marks: [
        { on: ["always"], saves: ["resist"], track: "sanity", goes: "down", amount: "stakes" },
        { on: ["always"], saves: ["resist"], track: "lost", amount: "stakes" },
      ],
      buys: [{ id: "luck", label: "Luck", skills: ["prowl"], track: "luck", bonus: 1, most: 99 }],
    },
    [counter("sanity", 99, { default: 60 }), counter("luck", 99, { default: 45 }), counter("lost", 99)],
  );
  const cthulhuNow = read(cthulhu);
  test("a bonus is paid only as often as it makes a failed roll succeed, also after it was told", async () => {
    for (let i = 0; i < 40; i++) {
      const { result, track, record } = await roll(cthulhuNow, `[skill_check: skill="Prowl" dc="0" buy="luck"]`);
      const face = result.usedRoll;
      const paid = 45 - track("luck")!;
      if (face <= 50) assert.equal(paid, 0, "a roll that made it costs nothing");
      else if (face <= 95) assert.deepEqual([paid, result.success, result.dc], [face - 50, true, face], "just enough");
      else assert.deepEqual([paid, result.success], [0, false], "Luck that could not reach is kept");
      assert.equal(record.success, result.success, "and the record reads back the same");
      // Paid once the failure was told: the same dice, and no new ones.
      const missed = await roll(cthulhuNow, `[skill_check: skill="Prowl" dc="0"]`);
      const offer = rulesetLateBuys(cthulhuNow, missed.record, missed.now);
      if (!offer.length) {
        assert.ok(missed.result.success || missed.result.usedRoll > 95);
        continue;
      }
      const late = await roll(
        cthulhuNow,
        `[skill_check: skill="Prowl" buy="luck" push="true"]`,
        {},
        missed.done.content,
      );
      const price = missed.result.usedRoll - 50;
      assert.deepEqual([offer[0]!.cost, 45 - late.track("luck")!], [price, price]);
      assert.deepEqual([late.result.usedRoll, late.result.success], [missed.result.usedRoll, true]);
    }
  });
  test("stakes on the check are rolled once for every counter that keeps them", async () => {
    for (let i = 0; i < 40; i++) {
      const seen = await roll(cthulhuNow, `[skill_check: skill="Resist" dc="0" stakes="1/1d6" buy="luck"]`);
      const lost = 60 - seen.track("sanity")!;
      assert.ok(seen.result.success ? lost === 1 : lost >= 1 && lost <= 6, `lost ${lost}`);
      assert.equal(seen.track("lost"), lost, "one roll of the stakes, on both counters");
      assert.equal(seen.track("luck"), 45, "Luck is not for that check");
    }
    assert.equal(
      readCheckStakes("0/1d8", false, () => 5),
      0,
    );
    assert.equal(
      readCheckStakes("0/1d8", true, () => 5),
      5,
    );
    assert.equal(
      readCheckStakes("1/2d10+3", true, () => 5),
      13,
    );
    assert.equal(
      readCheckStakes("a lot", true, () => 5),
      null,
    );
  });

  // Fate: a point is +2 on a miss it can turn, or the whole roll again.
  const fate = small(
    {
      kind: "dice-sum",
      dice: { count: 4, sides: 3, faces: [-1, 0, 1] },
      advantage: false,
      naturals: { check: "none", save: "none" },
      difficultyLadder: [{ label: "Fair", dc: 2 }],
      buys: [
        { id: "invoke", label: "Invoke", track: "points", bonus: 2 },
        { id: "again", label: "Roll again", track: "points", reroll: true },
        { id: "armed", label: "Armed", track: "points", bonus: 2, asked: { state: "mood", is: "ready" } },
      ],
    },
    [counter("points", 9, { default: 3, atMin: { state: { state: "mood", value: "spent" } } })],
    [{ id: "mood", label: "Mood", values: ["fresh", "ready", "spent"] }],
  );
  const fateNow = read(fate);
  test("a sum is bought up or thrown again, and one armed on the sheet waits for a failure", async () => {
    for (let i = 0; i < 40; i++) {
      const { result, track } = await roll(fateNow, `[skill_check: skill="Prowl" dc="4" buy="invoke"]`);
      const own = result.rolls.reduce((sum, face) => sum + face - 2, 2);
      if (own >= 4 || own < 2) assert.equal(track("points"), 3, "made without it, or out of its reach");
      else assert.deepEqual([result.total, result.success, track("points")], [own + 2, true, 2]);
      // Asked for on the sheet it waits for a failed roll, and leaves one that made it alone.
      const armed = await roll(fateNow, `[skill_check: skill="Prowl" dc="2"]`, { states: { mood: "ready" } });
      if (!armed.result.bought) assert.equal(armed.now.states[0]!.value, "ready");
      if (armed.result.rolls.reduce((sum, face) => sum + face - 2, 2) >= 2) assert.equal(armed.track("points"), 3);
      const again = await roll(fateNow, `[skill_check: skill="Prowl" dc="3" buy="again"]`, { tracks: { points: 1 } });
      if (again.result.bought) {
        assert.equal(again.track("points"), 0);
        assert.equal(again.now.states[0]!.value, "spent", "the last one sets the state");
      }
    }
    // Paid once it was told, a new roll is thrown a single time.
    const told = `[skill_check: skill="Prowl" dc="9" total="1" modifier="2" rolls="1|2|2|2" dice="4d3" result="failure"]`;
    const late = await roll(fateNow, `[skill_check: skill="Prowl" buy="again" push="true"]`, {}, told);
    assert.deepEqual([late.track("points"), late.result.success], [2, false]);
  });

  test("a die the player threw marks like the Engine's own", async () => {
    const d20 = read(
      small(
        {
          kind: "dice-sum",
          dice: { count: 1, sides: 20 },
          advantage: false,
          naturals: { check: "none", save: "none" },
          difficultyLadder: [{ label: "Fair", dc: 10 }],
          marks: [{ on: ["failure"], track: "strain" }],
        },
        [counter("strain", 2, { atMax: { marks: [{ track: "harm", by: 1 }] } }), counter("harm", 1)],
      ),
    );
    const tag = `[skill_check: skill="Prowl" dc="15" rolls="7" modifier="2" total="9" result="failure"]`;
    const thrown = await roll(d20, tag, {}, undefined, [7]);
    assert.deepEqual([thrown.record.total, thrown.track("strain")], [9, 1]);
    assert.match(thrown.record.marked!, /strain 1/u);
    // Two in one reply are settled in the order they stand, whoever threw them.
    const both = await roll(d20, `[skill_check: skill="Wreck" dc="30"] ${tag}`, {}, undefined, [7]);
    const marks = [...both.done.content.matchAll(/marked="([^"]*)"/gu)].map(([, said]) => said);
    assert.deepEqual(marks, ["strain 1", "strain 2: harm 1"]);
    assert.deepEqual(both.done.ended, { bram: { strain: 2 } });
    // A record whose numbers a check before it changed is read again with the die the player threw.
    const strained = structuredClone(d20);
    strained.combat = {
      ...five.combat,
      levels: [{ track: "strain", at: 1, effects: [], modifiers: [{ to: "checks", flat: -2 }] }],
    } as never;
    const won = `[skill_check: skill="Prowl" dc="8" rolls="7" modifier="2" total="9" result="success"]`;
    assert.equal((await roll(strained, won, {}, undefined, [7])).record.total, 9);
    const after = await roll(strained, `[skill_check: skill="Wreck" dc="30"] ${won}`, {}, undefined, [7]);
    const last = parseSkillCheckTagBody([...after.done.content.matchAll(/\[skill_check:([^\]]*)\]/gu)][1]![1]!)!;
    assert.deepEqual([last.resolvedResult!.total, last.resolvedResult!.success, after.track("strain")], [7, false, 2]);
  });

  test("only words that pay buy something, once and on the player's own check", () => {
    const hero = structuredClone(fateNow);
    hero.resolution.buys = [{ ...hero.resolution.buys![1]!, id: "hero", label: "Hero Point" }];
    const said = (words: string) => askedBuy(hero, words);
    assert.equal(said("I spend a Hero Point and jump."), "hero");
    assert.equal(said("Using my hero point here"), "hero");
    for (const words of ["I keep my Hero Point.", "I will not spend a Hero Point", "How does a Hero Point work?"])
      assert.equal(said(words), null, words);
    assert.equal(said("I keep running and spend a Hero Point"), "hero");
    assert.equal(said("Pay 1 Stamina to roll Stealth again (Hero Point)"), "hero", "the choice a failure offers");
    const add = (content: string) => withAskedBuy(content, hero, "I spend a Hero Point", "Bram");
    assert.equal(
      add(`[skill_check: skill="Prowl" dc="4" who='Ada'] [skill_check: skill="Prowl" dc="4"]`),
      `[skill_check: skill="Prowl" dc="4" who='Ada'] [skill_check: skill="Prowl" dc="4" buy="hero"]`,
    );
    const paid = `[skill_check: skill="Prowl" dc="4" buy="hero"] [skill_check: skill="Wreck" dc="4"]`;
    assert.equal(add(paid), paid);
    const two = `[skill_check: skill="Prowl" dc="4" buy="hero" branch="a"] [skill_check: skill="Prowl" dc="4" branch="b"]`;
    assert.equal(withPaidCheckOnce(two, "Bram"), two, "two branches are two rolls");
    const bare = `[skill_check: skill="Prowl" dc="4" buy=hero]`;
    assert.equal(withPaidCheckOnce(bare + bare, "Bram"), bare);
    const again = `[skill_check: skill="Prowl" dc="4" buy="hero"][skill_check: skill="Prowl" dc="4" branch="a"]`;
    assert.equal(withPaidCheckOnce(again, "Bram"), `[skill_check: skill="Prowl" dc="4" branch="a" buy="hero"]`);
  });

  test("what the import refuses, and the version it asks for", () => {
    const refused = (change: (doc: Doc) => void, from: Doc, words: RegExp) => {
      const doc = structuredClone(from);
      delete doc.resolution.start;
      change(doc);
      const parsed = parseRulesetDefinition(doc);
      assert.ok(!parsed.ok && words.test(JSON.stringify(parsed)), `${words}: ${JSON.stringify(parsed).slice(0, 300)}`);
    };
    refused((doc) => (doc.resolution.marks[0].track = "nerves"), blades, /Unknown track/u);
    refused((doc) => (doc.resolution.marks[0].saves = ["fear"]), blades, /Unknown save/u);
    refused((doc) => (doc.resolution.buys[0].bonus = 1), blades, /one of them/u);
    refused(
      (doc) => (doc.resolution.buys[0] = { id: "a", label: "A", track: "points", dice: 1 }),
      fate,
      /no pool of dice/u,
    );
    refused((doc) => (doc.resolution.buys[0].id = "Roll again"), fate, /lowercase/u);
    refused((doc) => (doc.resolution.dice = { count: 0, sides: 6 }), fate, /A check with no dice can't be re-rolled/u);
    const noDice = (doc: Doc) =>
      (doc.resolution.overrides = [
        { id: "plain", label: "Plain", skills: ["wreck"], set: { dice: { count: 0, sides: 6 } } },
      ]);
    refused(noDice, fate, /A check with no dice can't be re-rolled/u);
    const apart = structuredClone(fate);
    noDice(apart);
    apart.resolution.buys[1].skills = ["prowl"];
    read(apart);
    // Every check it is for rolls dice by an override, so the base's none are never thrown for it.
    const thrown = (when?: Doc) => (doc: Doc) => {
      doc.resolution.dice = { count: 0, sides: 6 };
      doc.resolution.overrides = [
        {
          id: "thrown",
          label: "Thrown",
          skills: ["prowl"],
          set: { dice: { count: 1, sides: 6 } },
          ...(when && { when }),
        },
      ];
      doc.resolution.buys[1].skills = ["prowl"];
    };
    const always = structuredClone(fate);
    thrown()(always);
    read(always);
    refused(thrown({ liveTrack: "points" }), fate, /A check with no dice can't be re-rolled/u);
    refused(
      (doc) => (doc.sheet.live.tracks[0].atMax.marks[0].track = "stress"),
      blades,
      /A track can't mark itself\. Use resets instead/u,
    );
    refused((doc) => (doc.sheet.live.tracks[0].atMin.state.value = "gone"), fate, /has no value/u);

    // The gate: an older Engine refuses the keys, so whatever has any declares 1.880.
    const issueAt = (minor: number, doc: Doc) =>
      getCapabilityPackageInstallIssue(manifest(minor) as never, doc as never, undefined as never) ?? "";
    assert.match(issueAt(879, read(blades)), /capabilityApi 1\.880/u);
    assert.match(issueAt(879, read(fate)), /capabilityApi 1\.880/u);
    assert.doesNotMatch(issueAt(880, read(blades)), /1\.880/u);
  });
  await runNamedCases(cases);
} finally {
  await store.remove();
}
