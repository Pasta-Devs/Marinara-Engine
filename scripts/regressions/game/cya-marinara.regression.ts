// Choose Your Action on Marinara's own rules: MRPG fighters played through the CYA loop, with stances, weak
// spots, talk and the party's word on foes who yielded.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  MARINARA_BESTIARY_ABILITIES,
  assignCombatTactics,
  awardMarinaraXp,
  buildMarinaraEnemy,
  buildMarinaraPartyFighter,
  commandCya,
  createMarinaraProgression,
  createCyaMarinaraFight,
  cyaIn,
  cyaMarinaraProvider,
  cyaMarinaraResult,
  cyaMenu,
  cyaMrpgBrace,
  cyaMrpgDodge,
  gameCombatStyleInPlay,
  gamePlaysCya,
  marinaraPlaysCya,
  marinaraBasicAttack,
  marinaraEnemySpec,
  marinaraFoeAiHints,
  marinaraFoeKindKey,
  marinaraHitNumbers,
  marinaraRandom,
  registerMarinaraEnemySkills,
  startCya,
  type CyaCommand,
  type CyaMarinaraProfile,
  type CyaState,
  type MarinaraArchetype,
  type MarinaraEffect,
  type MarinaraFighter,
} from "../../../packages/shared/src/index.js";

// The bestiary's abilities, as the server registers them.
registerMarinaraEnemySkills(
  Object.fromEntries(
    MARINARA_BESTIARY_ABILITIES.map((one) => [one.id, { ...(one.effect as MarinaraEffect), label: one.label }]),
  ),
);

const member = (id: string, primary: MarinaraArchetype, temperament: string, xp: number) => {
  let progression = createMarinaraProgression({ seed: `cya:${id}`, primary, temperament: temperament as never });
  progression = awardMarinaraXp(progression, xp, marinaraRandom(`cya:${id}:xp`)).progression;
  return buildMarinaraPartyFighter({ id, name: id, progression });
};
const foe = (id: string, familyId: string, level: number) => {
  const spec = marinaraEnemySpec({ familyId, setting: "high_fantasy", level, tier: "standard", id });
  // The server puts the family on a bestiary foe it builds, as here.
  return { fighter: { ...buildMarinaraEnemy(spec), familyId }, spec };
};
const profileOf = (fighter: MarinaraFighter, hints?: { mind: string; temperament: string }): CyaMarinaraProfile => {
  const unit = {
    id: fighter.id,
    name: fighter.name,
    hp: fighter.hp,
    maxHp: fighter.maxHp,
    attack: fighter.stats.strength,
    defense: fighter.stats.defense,
    speed: fighter.stats.speed,
    level: fighter.level,
    ...(hints ? { aiHints: hints as never } : {}),
  };
  return { ...unit, tactics: assignCombatTactics(unit, 7, hints?.mind as never) };
};

function fight(seed: number, options: { coin?: number; known?: string[]; players?: string[] } = {}): CyaState {
  const party = [
    member("Ada", "blade", "reckless", 500),
    member("Bo", "guard", "protective", 500),
    member("Cy", "scout", "opportunistic", 500),
    member("Di", "mender", "supportive", 500),
  ];
  const foes = [foe("cut1", "cutpurse", 5), foe("sell1", "sellsword", 5), foe("hound1", "hound", 5)];
  const profiles: Record<string, CyaMarinaraProfile> = {};
  for (const one of party) profiles[one.id] = profileOf(one);
  for (const { fighter, spec } of foes)
    profiles[fighter.id] = profileOf(fighter, marinaraFoeAiHints(spec.familyId, marinaraRandom(`hints:${fighter.id}`)));
  return createCyaMarinaraFight({
    id: `cya-${seed}`,
    seed,
    fighters: [...party, ...foes.map((one) => one.fighter)],
    playerRuns: options.players ?? [],
    profiles,
    coin: options.coin ?? 0,
    known: options.known ?? [],
    place: [{ id: "lamp", kind: "fire", label: "The oil lamp", uses: 1 }],
  });
}

const go = (state: CyaState, command: CyaCommand) => {
  const done = commandCya(cyaMarinaraProvider, state, command);
  assert.ok(done.ok, `refused: ${JSON.stringify(done)}`);
  return done.state;
};
const fighters = (state: CyaState) => (state.data!.marinara as { fighters: MarinaraFighter[] }).fighters;

// Left to the Engine, a fight plays to its end the same way every time, and it is all JSON.
const auto = startCya(cyaMarinaraProvider, fight(11));
assert.ok(auto.outcome, "an all-AI fight ends");
assert.ok(["won", "lost"].includes(auto.outcome!.kind), auto.outcome!.kind);
assert.deepEqual(startCya(cyaMarinaraProvider, fight(11)), auto, "the same seed falls the same way");
assert.ok(
  auto.log.some((one) => one.code === "marinara.hit" && one.rolls?.[0]?.dice === "1d100"),
  "hits show their d100",
);
const outcomes = new Set<string>();
for (let seed = 1; seed <= 12; seed++) outcomes.add(startCya(cyaMarinaraProvider, fight(seed)).outcome!.kind);
assert.ok(outcomes.has("won"), "the party wins some");

// Stances: stats improve the odds, so a Scout dodges best and a Guard braces best.
const start = fight(3, { players: ["Ada", "Bo", "Cy", "Di"] });
const all = fighters(start);
const [bo, cy] = ["Bo", "Cy"].map((id) => all.find((one) => one.id === id)!);
assert.ok(cyaMrpgDodge(cy!, all) > cyaMrpgDodge(bo!, all), "the Scout dodges better than the Guard");
assert.ok(
  cyaMrpgBrace(bo!, all, "defense") > cyaMrpgBrace(cy!, all, "defense"),
  "the Guard braces better than the Scout",
);
const hound = all.find((one) => one.id === "hound1")!;
// A Mender, whom a hound hits well above the least a hit deals.
const di = all.find((one) => one.id === "Di")!;
const plain = marinaraHitNumbers(hound, di, marinaraBasicAttack(hound), all);
di.cyaStance = { stance: "brace", sure: true, taken: -cyaMrpgBrace(di, all, "defense") };
const braced = marinaraHitNumbers(hound, di, marinaraBasicAttack(hound), all);
assert.equal(braced.hitChance, 100, "every attack lands on one who braces");
assert.ok(braced.damage < plain.damage, "and deals less");
di.cyaStance = { stance: "dodge", evade: cyaMrpgDodge(di, all) };
assert.ok(
  marinaraHitNumbers(hound, di, marinaraBasicAttack(hound), all).hitChance < plain.hitChance,
  "a dodge is harder to hit",
);
delete di.cyaStance;

// The player's turn: Classic's own skills, stances, talk and openings are on the menu.
let mine = startCya(cyaMarinaraProvider, start);
assert.ok(mine.turn, "a player's turn waits");
const menu = cyaMenu(cyaMarinaraProvider, mine);
for (const id of ["strike", "defend", "flee", "talk:parley"])
  assert.ok(
    menu.some((one) => one.id === id),
    `offers ${id}`,
  );
assert.ok(
  menu.find((one) => one.id === "strike")!.extras!.some((one) => one.id === "brace"),
  "a stance goes with an attack",
);
assert.equal(mine.openings.find((one) => one.id === "weak:hound1")?.hidden, true, "a weak spot starts hidden");
assert.ok(
  menu.some((one) => one.id === "read"),
  "Read the foe looks for it",
);

// Known kinds of foe show their weak spot from the start, and an aimed blow that lands puts its effect on.
const knowing = startCya(
  cyaMarinaraProvider,
  fight(3, { players: ["Ada", "Bo", "Cy", "Di"], known: [marinaraFoeKindKey(hound)] }),
);
assert.equal(knowing.openings.find((one) => one.id === "weak:hound1")!.hidden, undefined);
let landed = false;
for (let seed = 1; seed <= 40 && !landed; seed++) {
  let state = startCya(
    cyaMarinaraProvider,
    fight(seed, { players: ["Ada", "Bo", "Cy", "Di"], known: [marinaraFoeKindKey(hound)] }),
  );
  const aim = cyaMenu(cyaMarinaraProvider, state).find((one) => one.id === "open:weak:hound1" && !one.off);
  if (!aim || !state.turn) continue;
  state = go(state, { type: "act", unit: state.turn.unit, action: aim.id, targets: ["hound1"] });
  const after = fighters(state).find((one) => one.id === "hound1")!;
  if (state.log.some((one) => one.code === "marinara.weak-spot")) {
    landed = true;
    assert.ok(
      after.mods.some((mod) => mod.stat === "speed" && mod.pct < 0),
      "a hamstrung hound is slower",
    );
    assert.ok(
      (after.cooldowns["enemy:pounce"] ?? 0) >= 1 || !after.enemySkills?.includes("pounce"),
      "and can't pounce",
    );
  }
}
assert.ok(landed, "an aimed blow lands within 40 seeds");

// A bribe on a hurt foe: it leaves with the coin, for half XP and no loot.
let bribed = false;
for (let seed = 1; seed <= 60 && !bribed; seed++) {
  const made = fight(seed, { players: ["Ada", "Bo", "Cy", "Di"], coin: 500 });
  const sell = fighters(made).find((one) => one.id === "sell1")!;
  sell.hp = Math.floor(sell.maxHp / 3);
  let state = startCya(cyaMarinaraProvider, made);
  if (!state.turn) continue;
  state = go(state, { type: "act", unit: state.turn.unit, action: "talk:bribe", targets: ["sell1"] });
  if (state.units.find((one) => one.id === "sell1")!.out === "bribed") {
    bribed = true;
    const result = cyaMarinaraResult(state);
    assert.deepEqual(result.foes.find((one) => one.id === "sell1")!.reward, { xp: 0.5, loot: false });
    assert.ok(result.spent.coin > 0, "the coin is spent");
  }
}
assert.ok(bribed, "a bribe takes within 60 seeds");

// When the only foes left have yielded, the party is asked to spare or finish them.
const yielding = fight(5, { players: ["Ada", "Bo", "Cy", "Di"] });
for (const one of fighters(yielding)) if (one.side === "enemy" && one.id !== "sell1") one.hp = 0;
for (const unit of yielding.units) if (unit.side === "foe" && unit.id !== "sell1") unit.out = "down";
const sell = fighters(yielding).find((one) => one.id === "sell1")!;
sell.yielded = true;
yielding.units.find((one) => one.id === "sell1")!.out = "yielded";
const asked = startCya(cyaMarinaraProvider, yielding);
assert.equal(asked.asking?.kind, "choice", "spare or finish is asked");
const spared = go(asked, { type: "answer", asking: asked.asking!.id, option: "spare" });
assert.equal(spared.outcome?.kind, "won");
assert.equal(cyaMarinaraResult(spared).spare, "spared");

// Saved and loaded between two commands, a fight goes on exactly as it would have.
const loaded = JSON.parse(JSON.stringify(mine)) as CyaState;
const strike = {
  type: "act",
  unit: mine.turn!.unit,
  action: "strike",
  targets: [cyaMenu(cyaMarinaraProvider, mine).find((one) => one.id === "strike")!.targets!.ids[0]!],
} as const;
assert.equal(JSON.stringify(go(loaded, strike)), JSON.stringify(go(mine, strike)), "it is all JSON");

// Fleeing always works, and takes the whole party out.
const fled = go(mine, { type: "act", unit: mine.turn!.unit, action: "flee" });
assert.equal(fled.outcome?.kind, "fled");
assert.equal(cyaIn(fled, "party").length, 0);

// Offered where a game has no ruleset and fights by Marinara's classes, and only there.
const mrpgMeta = { gameSetupConfig: { genre: "fantasy", marinaraClasses: true, combatStyle: "cya" } };
assert.ok(marinaraPlaysCya(mrpgMeta));
assert.ok(!marinaraPlaysCya({ ...mrpgMeta, gameRuleset: { id: "x" } }));
assert.ok(gamePlaysCya(null, { marinara: true }) && !gamePlaysCya(null));
assert.equal(gameCombatStyleInPlay(mrpgMeta, null), "cya");
assert.equal(gameCombatStyleInPlay({ gameSetupConfig: { combatStyle: "cya" } }, null), "classic");

// On the server: the fight is put together from the story and the party's cards, and its end pays the cards.
const dir = mkdtempSync(join(tmpdir(), "cya-marinara-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "files");
process.env.MARINARA_ENV_FILE = join(dir, ".env");
process.env.MARINARA_LITE = "true";
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCyaSessions } = await import("../../../packages/server/src/services/game/cya-session.service.js");
try {
  const db = await getDB();
  const chats = createChatsStorage(db);
  const chat = await chats.create({ name: "Road", mode: "game", characterIds: [] });
  await chats.patchMetadata(chat.id, {
    ...mrpgMeta,
    gameSetupConfig: { ...mrpgMeta.gameSetupConfig, partyCharacterIds: [] },
    gameCharacterCards: [{ name: "Ada" }, { name: "Bo" }],
  });
  const anchor = (await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    content: "A cutpurse steps out of the hedge. [combat]",
  }))!.id;
  let asked = 0;
  const sessions = createCyaSessions(db, {
    ask: async () => {
      asked += 1;
      return {
        ok: true,
        answer: {
          foes: [{ family: "cutpurse", tier: "minion", name: "Vic", listens: true }],
          scene: "A hedged lane.",
          openings: [{ label: "A muddy ditch", kind: "footing" }],
        },
      } as never;
    },
  });
  // Two requests at once are one fight.
  const [started, twin] = await Promise.all([sessions.start(chat.id, anchor), sessions.start(chat.id, anchor)]);
  assert.ok(started.ok && started.fight, JSON.stringify(started).slice(0, 400));
  assert.ok(twin.ok && twin.fight?.id === started.fight.id);
  assert.equal(asked, 1, "the story is read once");
  assert.deepEqual(
    started.fight.units.map((unit) => unit.name),
    ["Ada", "Bo", "Vic"],
  );
  assert.equal(started.fight.scene, "A hedged lane.");
  const firstCards = (await chats.getById(chat.id))!.metadata as unknown as string;
  assert.ok(
    (JSON.parse(firstCards).gameCharacterCards as Array<{ marinara?: unknown }>).every((card) => card.marinara),
    "a first fight writes the cards' classes",
  );
  let fight = started.fight;
  const early = fight.revision;
  for (let step = 0; step < 300 && !fight.outcome; step++) {
    const strike = fight.actions.find((one) => one.id === "strike");
    const command: CyaCommand = fight.asking
      ? { type: "answer", asking: fight.asking.id, option: fight.asking.options[0]!.id }
      : strike
        ? { type: "act", unit: fight.turn!.unit, action: "strike", targets: [strike.targets!.ids[0]!] }
        : { type: "pass", unit: fight.turn!.unit };
    const done = await sessions.command(chat.id, anchor, fight.revision, command);
    assert.ok(done.ok && done.fight, JSON.stringify(done).slice(0, 400));
    fight = done.fight;
    if (step === 0) {
      const late = await sessions.command(chat.id, anchor, early, command);
      assert.ok(!late.ok && late.reason === "stale" && late.fight?.revision === fight.revision);
    }
  }
  assert.equal(fight.outcome?.kind, "won");
  // A reload after it has ended still has the end to show.
  const again = await sessions.start(chat.id, anchor);
  assert.ok(again.ok && again.fight?.summary?.outcome === "victory");
  assert.equal(asked, 1);
  assert.ok(
    fight.summary?.cya?.lines.some((line) => /gains \d+ XP/u.test(line)),
    fight.summary?.cya?.lines.join("\n"),
  );
  const after = JSON.parse((await chats.getById(chat.id))!.metadata as unknown as string);
  const cards = after.gameCharacterCards as Array<{ marinara: { xp?: number; level: number } }>;
  assert.ok(
    cards.some((card) => (card.marinara.xp ?? 0) > 0 || card.marinara.level > 1),
    "the win is paid onto the cards",
  );
  assert.ok(Array.isArray(after.gameCyaKnown));
} finally {
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("CYA on Marinara's rules: Classic's fights, stances, weak spots, bribes, sparing and fleeing.");
