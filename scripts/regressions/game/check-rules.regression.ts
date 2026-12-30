// Checks that move the sheet by themselves (Capability API 1.880): what a roll marks, what a player buys on it, and what
// a counter does at its end. Written on small definitions: a pool that keeps the highest, a roll under the sheet's
// number and a sum.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applySheetCommandTags,
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  parseSkillCheckTagBody,
  readCheckStakes,
  readRulesetLive,
  rulesetLateBuys,
  type RulesetDefinition,
  type RulesetLiveState,
} from "../../../packages/shared/src/index.js";
import { getCapabilityPackageInstallIssue, manifest } from "../fixtures/ruleset-harness.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("check-rules");
try {
  const { buildSkillCheckRulesetContext, resolveSkillCheckTagsInContent } =
    await import("../../../packages/server/src/services/game/skill-check-resolution.service.js");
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
  const roll = async (definition: RulesetDefinition, tag: string, live: RulesetLiveState = {}, lastReply?: string) => {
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
    });
    const now = readRulesetLive(definition, build, done.live?.bram ?? live);
    const track = (id: string) => now.tracks.find((entry) => entry.id === id)?.value;
    const record = parseSkillCheckTagBody(/\[skill_check:([^\]]*)\]/u.exec(done.content)![1]!)!.resolvedResult!;
    return { done, now, track, result: done.results![0]!, record };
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
  const putBack = (content: string, ruin: number) =>
    applySheetCommandTags(`${content}\n[sheet: who="Bram" op="track" track="ruin" to="2"]`, {
      definition: lost,
      cards: [{ name: "Bram", build: defaultRulesetSheetBuild(lost) }],
      live: { bram: { tracks: { ruin } } },
      playerName: "Bram",
    }).outcomes[0]!;
  const dark6 = `[skill_check: skill="Prowl" dc="4" marked="Ruin 6: They are lost"]`;
  assert.deepEqual([putBack(dark6, 6).ok, putBack("", 6).ok, putBack(dark6, 5).ok], [false, true, true]);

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
  let dark = 0;
  for (let i = 0; i < 40; i++) {
    const { result, track } = await roll(trophy, `[skill_check: skill="Prowl" dc="4" dark="2"]`);
    assert.equal(track("stress"), result.darkHighest ? 1 : 0);
    dark += result.darkHighest ? 1 : 0;
  }
  assert.ok(dark > 0, "it came up");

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
    const late = await roll(cthulhuNow, `[skill_check: skill="Prowl" buy="luck" push="true"]`, {}, missed.done.content);
    const price = missed.result.usedRoll - 50;
    assert.deepEqual([offer[0]!.cost, 45 - late.track("luck")!], [price, price]);
    assert.deepEqual([late.result.usedRoll, late.result.success], [missed.result.usedRoll, true]);
  }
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

  // What the import refuses.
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
  refused((doc) => (doc.sheet.live.tracks[0].atMax.marks[0].track = "stress"), blades, /does not mark itself/u);
  refused((doc) => (doc.sheet.live.tracks[0].atMin.state.value = "gone"), fate, /has no value/u);

  // The gate: an older Engine refuses the keys, so whatever has any declares 1.880.
  const issueAt = (minor: number, doc: Doc) =>
    getCapabilityPackageInstallIssue(manifest(minor) as never, doc as never, undefined as never) ?? "";
  assert.match(issueAt(879, read(blades)), /capabilityApi 1\.880/u);
  assert.match(issueAt(879, read(fate)), /capabilityApi 1\.880/u);
  assert.doesNotMatch(issueAt(880, read(blades)), /1\.880/u);
} finally {
  await store.cleanup?.();
}
console.log("Checks that move the sheet: marks, buys and what a counter does at its end.");
