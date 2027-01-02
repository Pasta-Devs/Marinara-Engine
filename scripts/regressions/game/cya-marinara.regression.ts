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
  type CyaAction,
  type CyaCommand,
  type CyaMarinaraItem,
  type CyaMarinaraProfile,
  type CyaState,
  type MarinaraArchetype,
  type MarinaraEffect,
  type MarinaraFighter,
} from "../../../packages/shared/src/index.js";
import { runNamedCases } from "../fixtures/named-cases.js";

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

function fight(
  seed: number,
  options: { coin?: number; known?: string[]; players?: string[]; items?: CyaMarinaraItem[]; alone?: boolean } = {},
): CyaState {
  const party = [
    member("Ada", "blade", "reckless", 500),
    member("Bo", "guard", "protective", 500),
    member("Cy", "scout", "opportunistic", 500),
    member("Di", "mender", "supportive", 500),
  ].slice(0, options.alone ? 1 : 4);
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
    items: options.items ?? [],
    place: [{ id: "lamp", kind: "fire", label: "The oil lamp", uses: 1 }],
  });
}

const go = (state: CyaState, command: CyaCommand) => {
  const done = commandCya(cyaMarinaraProvider, state, command);
  assert.ok(done.ok, `refused: ${JSON.stringify(done)}`);
  return done.state;
};
const fighters = (state: CyaState) => (state.data!.marinara as { fighters: MarinaraFighter[] }).fighters;

const start = fight(3, { players: ["Ada", "Bo", "Cy", "Di"] });
const all = fighters(start);
const hound = all.find((one) => one.id === "hound1")!;
const mine = startCya(cyaMarinaraProvider, fight(3, { players: ["Ada", "Bo", "Cy", "Di"] }));

const mrpgMeta = {
  gameSetupConfig: { genre: "fantasy", marinaraClasses: true, combatStyle: "cya", difficulty: "casual" },
};

await runNamedCases([
  {
    name: "a fight left to the Engine plays to its end, the same way every time",
    run() {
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
    },
  },
  {
    name: "stats improve what a stance does",
    run() {
      // Stances: stats improve the odds, so a Scout dodges best and a Guard braces best.
      const [bo, cy] = ["Bo", "Cy"].map((id) => all.find((one) => one.id === id)!);
      assert.ok(cyaMrpgDodge(cy!, all) > cyaMrpgDodge(bo!, all), "the Scout dodges better than the Guard");
      assert.ok(
        cyaMrpgBrace(bo!, all, "defense") > cyaMrpgBrace(cy!, all, "defense"),
        "the Guard braces better than the Scout",
      );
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
    },
  },
  {
    name: "the player's turn offers skills, stances, talk and openings",
    run() {
      // The player's turn: Classic's own skills, stances, talk and openings are on the menu.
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
    },
  },
  {
    name: "an aimed blow finds a weak spot",
    run() {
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
    },
  },
  {
    name: "a bribed foe leaves for half its XP",
    run() {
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
    },
  },
  {
    name: "foes who yielded are spared or finished",
    run() {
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
    },
  },
  {
    name: "a saved fight goes on as it would have",
    run() {
      // Saved and loaded between two commands, a fight goes on exactly as it would have.
      const loaded = JSON.parse(JSON.stringify(mine)) as CyaState;
      const strike = {
        type: "act",
        unit: mine.turn!.unit,
        action: "strike",
        targets: [cyaMenu(cyaMarinaraProvider, mine).find((one) => one.id === "strike")!.targets!.ids[0]!],
      } as const;
      assert.equal(JSON.stringify(go(loaded, strike)), JSON.stringify(go(mine, strike)), "it is all JSON");
    },
  },
  {
    name: "fleeing takes the whole party out",
    run() {
      // Fleeing always works, and takes the whole party out.
      const fled = go(mine, { type: "act", unit: mine.turn!.unit, action: "flee" });
      assert.equal(fled.outcome?.kind, "fled");
      assert.equal(cyaIn(fled, "party").length, 0);
    },
  },
  {
    name: "items are used up in a fight",
    run() {
      // What the bags hold is on the menu, does what it says, and is counted as spent.
      const packed = (item: CyaMarinaraItem, hurt?: (all: MarinaraFighter[], units: CyaState["units"]) => void) => {
        const made = fight(3, { players: ["Ada", "Bo", "Cy", "Di"], items: [item] });
        hurt?.(fighters(made), made.units);
        const state = startCya(cyaMarinaraProvider, made);
        return { state, use: cyaMenu(cyaMarinaraProvider, state).find((one) => one.id === `item:${item.id}`)! };
      };
      const potion: CyaMarinaraItem = {
        id: "p",
        name: "Potion",
        count: 1,
        effect: { kind: "heal", pct: 0.3, target: "ally" },
      };
      const healed = packed(potion, (every) => {
        for (const one of every) if (one.side === "party") one.hp = Math.ceil(one.maxHp / 2);
      });
      const user = healed.state.turn!.unit;
      const target = healed.use.targets!.ids.find((id) => id !== user)!;
      const drunk = go(healed.state, { type: "act", unit: user, action: healed.use.id, targets: [target] });
      assert.ok(drunk.log.some((one) => one.code === "marinara.item" && /recovers [1-9]\d* HP/u.test(one.text ?? "")));
      assert.deepEqual(cyaMarinaraResult(drunk).spent.items, { p: 1 });
      assert.ok(!cyaMenu(cyaMarinaraProvider, drunk).some((one) => one.group === "item"), "the last one is gone");
      const whole = packed(potion).use;
      assert.ok(whole.off, "nobody is hurt");
      const { state: hurt, use } = packed(potion, (every) => {
        every.find((one) => one.id === "Bo")!.hp = 1;
      });
      assert.deepEqual(
        use.targets!.ids,
        fighters(hurt)
          .filter((one) => one.side === "party" && one.hp < one.maxHp)
          .map((one) => one.id),
        "only for the hurt",
      );

      const salts = packed(
        { id: "r", name: "Salts", count: 1, effect: { kind: "revive", pct: 0.25 } },
        (every, units) => {
          every.find((one) => one.id === "Di")!.hp = 0;
          units.find((one) => one.id === "Di")!.out = "down";
        },
      );
      const risen = go(salts.state, { type: "act", unit: salts.state.turn!.unit, action: "item:r", targets: ["Di"] });
      assert.ok(fighters(risen).find((one) => one.id === "Di")!.hp > 0);
      assert.equal(risen.units.find((one) => one.id === "Di")!.out, undefined);

      const thrown = packed({
        id: "b",
        name: "Fire Flask",
        count: 2,
        tier: 3,
        effect: { kind: "bomb", type: "fire", power: 8, area: true },
      });
      const blast = go(thrown.state, { type: "act", unit: thrown.state.turn!.unit, action: "item:b" });
      const thrower = thrown.state.turn!.unit;
      assert.deepEqual(
        new Set(
          blast.log.filter((one) => one.code === "marinara.hit" && one.actor === thrower).map((one) => one.target),
        ),
        new Set(thrown.state.units.filter((one) => one.side === "foe").map((one) => one.id)),
        "it hits every foe once",
      );
    },
  },
  {
    name: "a tamed beast leaves the fight, and a lone hero acts first",
    run() {
      // A tamed beast is out of the fight, whatever health it has left.
      const kennel = fight(5, { players: ["Ada", "Bo", "Cy", "Di"] });
      fighters(kennel).find((one) => one.id === "hound1")!.tamedBy = "Cy";
      const tame = startCya(cyaMarinaraProvider, kennel);
      assert.equal(tame.units.find((one) => one.id === "hound1")!.out, "tamed");
      assert.ok(!cyaMenu(cyaMarinaraProvider, tame).some((one) => one.targets?.ids.includes("hound1")));
      // Alone against several, the one hero acts first.
      for (let seed = 1; seed <= 8; seed++) {
        const lone = fight(seed, { players: ["Ada"], alone: true });
        assert.equal(
          startCya(cyaMarinaraProvider, lone).log.find((one) => one.actor && one.code !== "round")?.actor ?? "Ada",
          "Ada",
        );
      }
    },
  },
  {
    name: "it is offered to games on Marinara's classes only",
    run() {
      // Offered where a game has no ruleset and fights by Marinara's classes, and only there.
      assert.ok(marinaraPlaysCya(mrpgMeta));
      assert.ok(!marinaraPlaysCya({ ...mrpgMeta, gameRuleset: { id: "x" } }));
      assert.ok(gamePlaysCya(null, { marinara: true }) && !gamePlaysCya(null));
      assert.equal(gameCombatStyleInPlay(mrpgMeta, null), "cya");
      assert.equal(gameCombatStyleInPlay({ gameSetupConfig: { combatStyle: "cya" } }, null), "classic");
    },
  },
  {
    name: "the server starts, saves and pays a fight",
    async run() {
      // On the server: the fight is put together from the story and the party's cards, and its end pays the cards.
      const dir = mkdtempSync(join(tmpdir(), "cya-marinara-"));
      process.env.DATA_DIR = dir;
      process.env.FILE_STORAGE_DIR = join(dir, "files");
      process.env.MARINARA_ENV_FILE = join(dir, ".env");
      process.env.MARINARA_LITE = "true";
      const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
      const { createChatsStorage, withChatMetadataPatchQueue } =
        await import("../../../packages/server/src/services/storage/chats.storage.js");
      const { createGameEngineStateStorage } =
        await import("../../../packages/server/src/services/storage/game-engine-state.storage.js");
      const { countCheckpointLoad } = await import("../../../packages/server/src/services/game/checkpoint-loads.js");
      const { CYA_NAMESPACE } = await import("../../../packages/server/src/services/game/cya-rules.js");
      const { createCyaSessions } = await import("../../../packages/server/src/services/game/cya-session.service.js");
      const { branchChat } = await import("../../../packages/server/src/services/chats/chat-branch.js");
      try {
        const db = await getDB();
        const chats = createChatsStorage(db);
        const chat = await chats.create({ name: "Road", mode: "game", characterIds: [] });
        await chats.patchMetadata(chat.id, {
          ...mrpgMeta,
          gameSetupConfig: { ...mrpgMeta.gameSetupConfig, partyCharacterIds: [] },
          gameCharacterCards: [{ name: "Ada" }, { name: "Bo" }],
          gameInventory: [
            { id: "s1", name: "Bitterroot Flask", quantity: 2 },
            { id: "s2", name: "Rope", quantity: 1 },
          ],
        });
        const anchor = (await chats.createMessage({
          chatId: chat.id,
          role: "assistant",
          content: "A cutpurse steps out of the hedge. [combat]",
        }))!.id;
        await chats.patchMetadata(chat.id, {
          gameActiveState: "combat",
          gameCombatState: { combatStyle: "cya", startMessageId: anchor },
        });
        let asked = 0;
        // A checkpoint loaded while the model reads the story: nothing of that start is written.
        let loading = true;
        const sessions = createCyaSessions(db, {
          ask: async () => {
            asked += 1;
            if (loading) countCheckpointLoad(chat.id);
            return {
              ok: true,
              answer: {
                foes: ["Vic", "Sid"].map((name) => ({ family: "cutpurse", tier: "minion", name, listens: true })),
                scene: "A hedged lane.",
                openings: [{ label: "A muddy ditch", kind: "footing" }],
                items: [{ name: "Bitterroot Flask", does: "bomb", type: "poison" }],
              },
            } as never;
          },
        });
        const overtaken = await sessions.start(chat.id, anchor);
        assert.ok(!overtaken.ok && overtaken.code === 409);
        const untouched = JSON.parse((await chats.getById(chat.id))!.metadata as unknown as string);
        assert.ok(!untouched.gameCyaCast && !untouched.gameCharacterCards.some((card: any) => card.marinara));
        assert.equal((await sessions.state(chat.id, anchor)).fight, null);
        loading = false;
        asked = 0;
        // Two requests at once are one fight.
        const [started, twin] = await Promise.all([sessions.start(chat.id, anchor), sessions.start(chat.id, anchor)]);
        assert.ok(started.ok && started.fight, JSON.stringify(started).slice(0, 400));
        assert.ok(twin.ok && twin.fight?.id === started.fight.id);
        assert.equal(asked, 1, "the story is read once");
        assert.deepEqual(
          started.fight.units.map((unit) => unit.name),
          ["Ada", "Bo", "Vic", "Sid"],
        );
        assert.equal(started.fight.scene, "A hedged lane.");
        const firstCards = (await chats.getById(chat.id))!.metadata as unknown as string;
        assert.ok(
          (JSON.parse(firstCards).gameCharacterCards as Array<{ marinara?: unknown }>).every((card) => card.marinara),
          "a first fight writes the cards' classes",
        );
        let fight = started.fight;
        // A thing of the story's leaves the bags with the step that uses it.
        const bags = async () =>
          (
            JSON.parse((await chats.getById(chat.id))!.metadata as unknown as string).gameInventory as Array<{
              name: string;
              quantity: number;
            }>
          ).map((one) => `${one.name} ${one.quantity}`);
        const branch = (await branchChat(db, chats, chat.id, { upToMessageId: anchor }))!;
        const copied = JSON.parse(JSON.stringify(branch.metadata)) as Record<string, any>;
        const branched = (typeof copied === "string" ? JSON.parse(copied) : copied).gameCombatState.startMessageId;
        assert.ok(branched && branched !== anchor, "a branch's fight is found by its own message");
        assert.equal((await createCyaSessions(db).state(branch.id, branched)).ok, true);

        const move = (flask?: CyaAction): CyaCommand => {
          const strike = flask ?? fight.actions.find((one) => one.id === "strike");
          if (fight.asking) return { type: "answer", asking: fight.asking.id, option: fight.asking.options[0]!.id };
          return strike
            ? { type: "act", unit: fight.turn!.unit, action: strike.id, targets: [strike.targets!.ids[0]!] }
            : { type: "pass", unit: fight.turn!.unit };
        };
        let threw = false;
        for (let step = 0; step < 300 && !fight.outcome; step++) {
          const flask = threw ? undefined : fight.actions.find((one) => one.label === "Bitterroot Flask");
          const command = move(flask);
          const early = fight.revision;
          const done = await sessions.command(chat.id, anchor, early, command);
          assert.ok(done.ok && done.fight, JSON.stringify(done).slice(0, 400));
          fight = done.fight;
          if (flask) {
            threw = true;
            assert.ok((await bags()).includes("Bitterroot Flask 1"));
          }
          if (step === 0) {
            const late = await sessions.command(chat.id, anchor, early, command);
            assert.ok(!late.ok && late.reason === "stale" && late.fight?.revision === fight.revision);
            // A checkpoint loaded while a step waits for its turn: the step is not made on what came back.
            const rows = createGameEngineStateStorage(db);
            const row = (await rows.getByChatAndMessage(chat.id, anchor, 0, CYA_NAMESPACE))!;
            const had = await bags();
            const { waiting } = await withChatMetadataPatchQueue(chat.id, async () => {
              const waiting = sessions.command(chat.id, anchor, fight.revision, move());
              await new Promise((done) => setTimeout(done, 300));
              await rows.updateStateById(
                row.id,
                JSON.stringify({ ...JSON.parse(row.state), scene: "The lane before." }),
              );
              return { waiting };
            });
            const refused = await waiting;
            assert.ok(!refused.ok && refused.reason === "stale" && refused.fight?.scene === "The lane before.");
            assert.deepEqual(await bags(), had);
            fight = refused.fight;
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
        assert.ok(threw && (await bags()).includes("Bitterroot Flask 1"), "and what was used is not taken twice");
      } finally {
        await closeDB();
        rmSync(dir, { recursive: true, force: true });
      }
    },
  },
]);
