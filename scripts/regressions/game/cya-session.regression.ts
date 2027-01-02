// A Choose Your Action fight on the server: put together from the story once, saved after every step, its wounds on the
// sheets as they fall, a late click shown what is there now, and its end told to the Game Master once.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  readRulesetLive,
} from "../../../packages/shared/src/index.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("cya-session");
process.env.MARINARA_ENV_FILE = join(store.dir, ".env");
process.env.MARINARA_LITE = "true";
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { resolveVisibleGameStateAnchor } =
  await import("../../../packages/server/src/routes/generate/generate-route-utils.js");
const { createGameStateStorage, parseStoredRulesetLive } =
  await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { createGameRulesetsStorage } =
  await import("../../../packages/server/src/services/storage/game-rulesets.storage.js");
const { writeGameRulesetLive } = await import("../../../packages/server/src/services/game/game-item-use.service.js");
const { createCyaSessions } = await import("../../../packages/server/src/services/game/cya-session.service.js");
const { CYA_NAMESPACE, cyaStoryBefore, withFightLeftToStory } =
  await import("../../../packages/server/src/services/game/cya-rules.js");
const { createGameEngineStateStorage } =
  await import("../../../packages/server/src/services/storage/game-engine-state.storage.js");
const db = await getDB();

const base = JSON.parse(
  readFileSync(new URL("../../../docs/examples/rulesets/gravewatch.json", import.meta.url), "utf8"),
) as Record<string, any>;
const section = "main";
const document = {
  schemaVersion: base.schemaVersion,
  id: "alley",
  version: 1,
  name: "Alley",
  coverage: base.coverage,
  resolution: {
    kind: "dice-sum",
    dice: { count: 2, sides: 6 },
    advantage: false,
    naturals: { check: "none", save: "none" },
    difficultyLadder: [{ label: "Fair", dc: 7 }],
    abilityModifier: { op: "identity" },
    proficiencyTiers: [{ id: "none", label: "None", flat: 0 }],
  },
  sheet: {
    version: 1,
    sections: [{ id: section, label: "Main" }],
    abilities: [{ id: "brawl", label: "Brawl", section, min: 0, max: 9, default: 3 }],
    skills: [{ id: "brawl", label: "Brawl", section, ability: "brawl" }],
    saves: [],
    fields: [],
    lists: [],
    derived: [],
    live: {
      pools: [{ id: "hp", label: "Health", max: { const: 9 } }],
      tracks: [],
      text: [],
      states: [],
      conditions: [{ id: "dead", label: "Dead" }],
    },
  },
  rests: [],
  gm: { ...base.gm, sheetSummary: undefined },
  cya: {
    order: { by: { skill: "brawl" } },
    health: { how: "pool", pool: "hp", zero: { out: "down" }, dead: ["dead"] },
    actions: [
      {
        id: "hit",
        label: "Hit",
        group: "attack",
        check: { skills: ["brawl"] },
        answers: ["block"],
        win: [{ harm: "1d6" }],
      },
      { id: "flee", label: "Run", group: "leave", at: "nobody", win: [{ to: "actor-side", out: "fled" }] },
    ],
    answers: [{ id: "block", label: "Block", check: { skills: ["brawl"] }, ties: "target" }],
    foes: {
      grades: [
        {
          id: "tough",
          label: "Tough",
          numbers: { any: 0 },
          health: 5,
          moves: [{ action: "hit", label: "Knuckles", damage: "1d6" }],
        },
      ],
      creatures: [],
    },
  },
};

try {
  const parsed = parseRulesetDefinition(document);
  assert.ok(parsed.ok, JSON.stringify(parsed, null, 1).slice(0, 2000));
  const { definition } = parsed;
  await createGameRulesetsStorage(db).put({
    rulesetId: "local/alley",
    version: 1,
    sourceKind: "local",
    definition: JSON.stringify(document),
  });
  const build = defaultRulesetSheetBuild(definition);
  const chats = createChatsStorage(db);
  const chat = await chats.create({ name: "Alley", mode: "game", characterIds: [] });
  await chats.patchMetadata(chat.id, {
    gameRuleset: { id: "local/alley", version: 1, packageId: null, options: {} },
    gameSetupConfig: { genre: "crime", partyCharacterIds: [], combatStyle: "cya" },
    gameCharacterCards: ["Ada", "Bo"].map((name) => ({ name, rulesetSheet: { v: 1, build } })),
  });
  const say = async (content: string) => {
    const message = (await chats.createMessage({ chatId: chat.id, role: "assistant", content }))!;
    await createGameStateStorage(db).create({
      chatId: chat.id,
      messageId: message.id,
      swipeIndex: 0,
      date: null,
      time: null,
      location: null,
      weather: null,
      temperature: null,
      presentCharacters: [],
      recentEvents: [],
      playerStats: null,
      personaStats: null,
    } as never);
    return message.id;
  };
  const health = async (name: string) => {
    const row = await createGameStateStorage(db).getLatest(chat.id);
    const live = JSON.parse((row?.rulesetLive as string | null) ?? "{}");
    return readRulesetLive(definition, build, live[name.toLowerCase()]).pools[0]!.value;
  };
  let asked = 0;
  let answer: unknown = {
    foes: [{ kind: "tough", name: "Vic" }, { kind: "dragon" }],
    scene: "An alley behind the docks.",
    openings: [{ label: "A stack of crates", kind: "cover" }],
    // Of these only somebody who is neither of the party nor a foe fights beside them.
    allies: [
      { kind: "tough", name: "Bo" },
      { kind: "tough", name: "Vic" },
      { kind: "dragon", name: "Ash" },
    ],
  };
  let meanwhile: (() => Promise<unknown>) | undefined;
  const sessions = createCyaSessions(db, {
    ask: async () => {
      asked += 1;
      await meanwhile?.();
      return { ok: true, answer } as never;
    },
  });

  // Nothing to be made out of the story: said in words, and nothing is kept, so it can be tried again.
  const anchor = await say("Vic steps out of the dark. [combat]");
  const good = answer;
  answer = { foes: [{ kind: "dragon" }] };
  const none = await sessions.start(chat.id, anchor);
  assert.ok(!none.ok && none.code === 409);
  assert.deepEqual(await sessions.state(chat.id, anchor), { ok: true, fight: null });
  answer = good;
  asked = 0;
  assert.equal((await sessions.start(chat.id, "no-such")).ok, false);

  // Left to the story while it is being made: nothing of it is kept, and it can still be begun anew.
  // A second request that came before it was left is no new beginning.
  let gone: unknown;
  let second: ReturnType<typeof sessions.start> | undefined;
  meanwhile = async () => {
    second = sessions.start(chat.id, anchor);
    gone = await sessions.leave(chat.id, anchor, "first");
    // Sent again, an older one does not take that back.
    await sessions.leave(chat.id, anchor, "older");
  };
  await sessions.leave(chat.id, anchor, "older");
  const leftAlone = await sessions.start(chat.id, anchor);
  meanwhile = undefined;
  assert.deepEqual(gone, { ok: true, fight: null });
  assert.equal((await second)?.ok, false);
  assert.ok(!leftAlone.ok && leftAlone.code === 409);
  assert.deepEqual(await sessions.state(chat.id, anchor), { ok: true, fight: null });
  asked = 0;

  // Two requests at once are one fight.
  // Its dice are the same every time, and it is one the party wins.
  const { random } = Math;
  Math.random = () => 0.5;
  // (the request that left the first one, sent again, does not reach these)
  meanwhile = () => sessions.leave(chat.id, anchor, "first");
  const [one, two] = await Promise.all([sessions.start(chat.id, anchor), sessions.start(chat.id, anchor)]);
  meanwhile = undefined;
  Math.random = random;
  assert.ok(one.ok && two.ok && one.fight && two.fight);
  assert.equal(asked, 1, "the story is read once");
  assert.equal(one.fight.id, two.fight.id);
  const late = await sessions.leave(chat.id, anchor, "late");
  assert.ok(late.ok && late.fight?.id === one.fight.id, "one that has begun is answered, to be played");
  assert.equal(one.fight.revision, two.fight.revision);
  assert.deepEqual(
    one.fight.units.map((unit) => unit.name),
    ["Ada", "Bo", "Vic"],
  );
  assert.equal(one.fight.scene, "An alley behind the docks.");
  assert.ok(!("data" in one.fight.units[0]!), "none of the rules' notes go to the screen");

  // Played to its end: every wound is on the sheet as it falls.
  let fight = one.fight;
  const early = fight.revision;
  for (let step = 0; step < 200 && !fight.outcome; step++) {
    const command = fight.asking
      ? { type: "answer" as const, asking: fight.asking.id, option: fight.asking.options[0]!.id }
      : {
          type: "act" as const,
          unit: fight.turn!.unit,
          action: "hit",
          targets: [fight.actions.find((action) => action.id === "hit")!.targets!.ids[0]!],
        };
    const done = await sessions.command(chat.id, anchor, fight.revision, command);
    assert.ok(done.ok && done.fight, JSON.stringify(done).slice(0, 400));
    fight = done.fight;
    for (const unit of fight.units.slice(0, 2))
      assert.equal(await health(unit.name), unit.meters[0]!.value, `${unit.name}'s wound is on the sheet`);
    if (step === 0) {
      const late = await sessions.command(chat.id, anchor, early, command);
      assert.ok(!late.ok && late.reason === "stale" && late.fight?.revision === fight.revision);
    }
  }
  assert.equal(fight.outcome?.kind, "won");
  assert.equal(fight.summary?.outcome, "victory");
  assert.ok(
    fight.summary.cya!.lines.some((line) => /Vic \((?:beaten|gave up|got away|killed)/u.test(line)),
    fight.summary.cya!.lines.join("\n"),
  );
  const over = await sessions.command(chat.id, anchor, fight.revision, { type: "pass", unit: fight.units[0]!.id });
  assert.ok(!over.ok && over.reason === "over");
  // A reload after it has ended still has the end to show.
  const again = await sessions.start(chat.id, anchor);
  assert.ok(again.ok && again.fight?.summary?.outcome === "victory");
  assert.equal(asked, 1);
  // Its own save loaded: begun again against the same foes, with nobody asked, whatever was told since.
  const rows = createGameEngineStateStorage(db);
  await rows.deleteForChat(chat.id, CYA_NAMESPACE);
  answer = { foes: [{ kind: "tough", name: "The drummer boy" }] };
  const refought = await sessions.start(chat.id, anchor);
  assert.ok(refought.ok && refought.fight && !refought.fight.outcome);
  assert.deepEqual(
    refought.fight.units.map((unit) => unit.name),
    ["Ada", "Bo", "Vic"],
  );
  assert.equal(asked, 1);
  answer = good;
  const pages = [
    { id: "a", role: "assistant", content: "Vic waits." },
    { id: "b", role: "user", content: "[combat_result]\nThe party lost.\n[/combat_result]" },
  ];
  assert.deepEqual(
    cyaStoryBefore({ messages: pages, anchor: "a" }).map((page) => page.content),
    ["Vic waits."],
  );
  // What the player wrote since, with no answer to it yet, says whom they go for.
  const waiting = [pages[0]!, { id: "c", role: "user", content: "I attack Vic." }];
  assert.equal(cyaStoryBefore({ messages: waiting, anchor: "a" }).at(-1)?.content, "I attack Vic.");

  // A fight left to the story is told there: that reply does not open its screen again.
  const snarl = "The dog snarls.\n[foes: 1 dog][state: combat]";
  assert.equal(
    withFightLeftToStory(snarl, "*On it goes.*\n\n[combat_result]\nOUTCOME: NOT PLAYED\n[/combat_result]"),
    "The dog snarls.\n[foes: 1 dog]",
  );
  assert.equal(withFightLeftToStory(snarl, "I shout at the dog."), snarl);
  assert.equal(
    withFightLeftToStory(
      'The dog snarls.[combat: enemies="Dog:2:12:3:2:3] It waits. [choices: run]',
      "[combat_result]\nOUTCOME: NOT PLAYED",
    ),
    "The dog snarls. It waits. [choices: run]",
  );

  // Whoever is down already takes no part, and with nobody left to fight nothing starts.
  const down = async (who: string, value = 0) => {
    const sheets = createGameStateStorage(db);
    const anchored = resolveVisibleGameStateAnchor(await chats.listMessages(chat.id));
    const row = await sheets.getForGeneration(chat.id, { preferLatestVisible: true, visibleAnchor: anchored });
    const lives = parseStoredRulesetLive(row?.rulesetLive) ?? {};
    await writeGameRulesetLive(db, chat.id, anchored, {
      ...lives,
      [who.toLowerCase()]: { pools: { hp: { value } } },
    });
  };
  const next = await say("Another comes. [combat]");
  await down("Ada");
  const short = await sessions.start(chat.id, next);
  assert.ok(short.ok && short.fight);
  assert.deepEqual(
    short.fight.units.map((unit) => unit.out),
    ["down", undefined, undefined],
  );
  assert.notEqual(short.fight.turn?.unit, short.fight.units[0]!.id);
  // Brought round on the sheet between two steps, she stands in the next one, and keeps what was written.
  // (with more than one blow of Vic's takes)
  await down("Ada", 9);
  const { revision, turn } = short.fight;
  const stood = await sessions.command(chat.id, next, revision, { type: "pass", unit: turn!.unit });
  assert.ok(stood.ok && stood.fight);
  assert.equal(stood.fight.units[0]!.out, undefined);
  const last = await say("And another. [combat]");
  await down("Ada");
  await down("Bo");
  const nobody = await sessions.start(chat.id, last);
  assert.ok(!nobody.ok && /fit to fight/u.test(nobody.error));
} finally {
  await store.remove();
}
console.log("cya session: ok");
