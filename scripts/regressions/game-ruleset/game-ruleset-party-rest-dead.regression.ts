/**
 * A command to the whole party passes by the dead and those taken out of the party (a party long rest put two fallen companions back on their feet, death saves cleared,
 * after they had died and left the party).
 *
 *   - `who="party"` skips a card dead by the ruleset's dying saves, and any card the sheet context
 *     counts away; the living members still rest.
 *   - Named, the away are still found; the dead are refused a heal, a rest or temporary health,
 *     which only a use of what raises the dead gives back.
 *   - A fight leaves the dead out, and refuses a party of none but the dead.
 *   - The Game Master's sheet block says who is dead.
 *   - The sheet context counts away a card whose member left the stored party list, and nobody when
 *     a member of that list cannot be named.
 *   - Where dying is a value, the sheet's Rest button wakes the dying and refuses the dead, as a rest by
 *     command does, and settles once what the rest gives back has landed. A companion who is a bestiary
 *     creature with a sheet stays out of a fight when dead, as any member does.
 */
import assert from "node:assert/strict";

import { fiveEText } from "../fixtures/ruleset-harness.js";
import { makeTempStore } from "../fixtures/temp-store.js";
const store = makeTempStore("party-rest-dead");

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createGameRulesetsStorage } =
  await import("../../../packages/server/src/services/storage/game-rulesets.storage.js");
const { applyGameRulesetSheetTurn, loadGameRulesetSheetContext, renderGameRulesetSheetBlocks } =
  await import("../../../packages/server/src/services/game/ruleset-sheet-turn.service.js");
const { createRulesetFight } =
  await import("../../../packages/server/src/services/game/ruleset-combat-director.service.js");
const { characterDataSchema, parseRulesetDefinition, readRulesetLive, rowsFromCatalogEntry, rulesetSheetBuildSchema } =
  await import("../../../packages/shared/src/index.js");

const db = await getDB();
try {
  const doc = JSON.parse(fiveEText) as Record<string, unknown>;
  await createGameRulesetsStorage(db).put({
    rulesetId: "local/party-rest-dead",
    version: 1,
    sourceKind: "local",
    definition: JSON.stringify({ ...doc, id: "party-rest-dead" }),
  });
  const characters = createCharactersStorage(db);
  const aldric = (await characters.create(characterDataSchema.parse({ name: "Aldric", description: "A" })))!;
  const kesh = (await characters.create(characterDataSchema.parse({ name: "Kesh", description: "K" })))!;
  const mara = (await characters.create(characterDataSchema.parse({ name: "Mara", description: "M" })))!;
  const chats = createChatsStorage(db);
  const chat = await chats.create({ name: "Pass 6", mode: "game", characterIds: [aldric.id, kesh.id, mara.id] });
  await chats.patchMetadata(chat.id, {
    gameRuleset: { id: "local/party-rest-dead", version: 1, packageId: null, options: {} },
    gameCharacterCards: [{ name: "Aldric" }, { name: "Kesh" }, { name: "Mara" }],
    // Kesh was taken out of the party; his card stays.
    gamePartyCharacterIds: [aldric.id, mara.id],
  });

  const context = (await loadGameRulesetSheetContext(db, chat.id))!;
  assert.deepEqual(context.away, ["Kesh"], "a member taken out of the party is away");
  const hurt = { pools: { hp: { value: 3 } } };
  const live = {
    aldric: { pools: { hp: { value: 0 } }, tracks: { death_save_failures: 3 } },
    kesh: hurt,
    mara: hurt,
  };
  const rest = applyGameRulesetSheetTurn(context, `[sheet: who="party" op="rest" rest="Long rest"]`, live);
  assert.deepEqual(rest.live.aldric, live.aldric, "the dead do not rest");
  assert.deepEqual(rest.live.kesh, hurt, "one who left the party does not rest");
  assert.notDeepEqual(rest.live.mara, hurt, "the living member rests");
  assert.deepEqual(
    rest.rests.map((one) => one.who),
    ["Mara"],
  );

  // Named, one away is still found; the dead are not healed or rested back to life (a restore of 1 hit point stood a dead hero up).
  const named = applyGameRulesetSheetTurn(
    context,
    `[sheet: who="Kesh" op="rest" rest="Long rest"] [sheet: who="Aldric" op="heal" pool="hp" amount="1"] [sheet: who="Aldric" op="rest" rest="Long rest"]`,
    live,
  );
  assert.notDeepEqual(named.live.kesh, hurt);
  assert.deepEqual(named.live.aldric, live.aldric);
  assert.deepEqual(
    named.outcomes.filter((one) => one.who === "Aldric").map((one) => [one.ok, one.reason]),
    [
      [false, "dead"],
      [false, "dead"],
    ],
  );
  // Nor by health's other names, nor by taking a condition off them (pool="hit_points"
  // restored a dead hero to 1 of 38, and her Unconscious and Prone came off).
  assert.deepEqual(
    applyGameRulesetSheetTurn(
      context,
      `[sheet: who="Aldric" op="restore" pool="hit_points" amount="1"] [sheet: who="Aldric" op="condition" condition="Prone" state="off"]`,
      live,
    ).outcomes.map((one) => [one.ok, one.reason]),
    [
      [false, "dead"],
      [false, "dead"],
    ],
  );
  // Nor are their dying saves wiped, by the track's label or its id ("Death save
  // failures" set to 0 brought a dead hero back dying in the next fight).
  const failures = context.definition.combat!.dying!.failures!;
  const failuresLabel = context.definition.sheet.live.tracks.find((track) => track.id === failures)!.label;
  for (const track of [failuresLabel, failures]) {
    const wiped = applyGameRulesetSheetTurn(context, `[sheet: who="Aldric" op="track" track="${track}" to="0"]`, live);
    assert.deepEqual(
      wiped.outcomes.map((one) => [one.ok, one.reason]),
      [[false, "dead"]],
      track,
    );
    assert.deepEqual(wiped.live.aldric, live.aldric);
  }
  // Both together are a revival the story tells, in either order (laptop 0706 Party B: a Game Master's
  // revival wrote the failures back to 0 and a restore of 1 hit point).
  for (const order of [
    `[sheet: who="Aldric" op="restore" pool="hp" amount="1"] [sheet: who="Aldric" op="track" track="${failuresLabel}" to="0"]`,
    `[sheet: who="Aldric" op="track" track="${failures}" to="0"] [sheet: who="Aldric" op="restore" pool="hit_points" amount="1"]`,
  ]) {
    const raised = applyGameRulesetSheetTurn(context, order, live);
    assert.deepEqual(
      raised.outcomes.map((one) => one.ok),
      [true, true],
      order,
    );
    assert.equal((raised.live.aldric as { pools: { hp: { value: number } } }).pools.hp.value, 1);
  }
  // Nor is a condition put on them (laptop 0706 Party B: Restrained on a dead Lyra).
  assert.deepEqual(
    applyGameRulesetSheetTurn(
      context,
      `[sheet: who="Aldric" op="condition" condition="Restrained" state="on"]`,
      live,
    ).outcomes.map((one) => [one.ok, one.reason]),
    [[false, "dead"]],
  );
  // A revival takes Prone off with it.
  assert.deepEqual(
    applyGameRulesetSheetTurn(
      context,
      `[sheet: who="Aldric" op="condition" condition="Prone" state="off"] [sheet: who="Aldric" op="track" track="${failures}" to="0"] [sheet: who="Aldric" op="restore" pool="hp" amount="1"]`,
      live,
    ).outcomes.map((one) => one.ok),
    [true, true, true],
  );
  // A damage or a note still reaches them.
  assert.equal(
    applyGameRulesetSheetTurn(context, `[sheet: who="Aldric" op="damage" pool="hp" amount="1"]`, live).outcomes[0]?.ok,
    true,
  );

  // Nor does a fight take the dead: not on the board, not in the budget (a
  // dead hero placed down, every blow on him a critical); a party of none but the dead is refused.
  const fight = (party: string[]) =>
    createRulesetFight({
      definition: context.definition,
      seed: 3,
      party: party.map((name) => ({ id: name.toLowerCase(), name })),
      enemies: [{ id: "bandit", name: "Bandit", tier: "cr_1_4" }],
      cards: ["Aldric", "Mara"].map((name) => ({ name, rulesetSheet: { v: 1, build: context.cards[0]!.build } })),
      playerName: "Aldric",
      live,
      partyCatalogs: {},
      bestiary: {},
    });
  const both = fight(["Aldric", "Mara"]);
  assert.ok(both.ok, both.ok ? "" : both.error);
  assert.deepEqual(
    both.fight.encounter.combatants.filter((one) => one.side === "party").map((one) => one.name),
    ["Mara"],
  );
  assert.ok(both.fight.adjustments.includes("Aldric is dead and stays out of the fight."));
  // The player's own character dead, the player plays the first one still standing,
  // whoever they gave the Engine before.
  assert.equal(both.standIn, "mara");
  assert.ok(both.fight.adjustments.includes("Aldric is dead, so the player plays Mara until Aldric lives again."));
  // Left out of the party sent to the fight, dead, it is the same (nobody
  // was the player's, and the ambush played itself out).
  const without = fight(["Mara"]);
  assert.ok(without.ok, without.ok ? "" : without.error);
  assert.equal(without.standIn, "mara");
  assert.ok(without.fight.adjustments.includes("Aldric is dead, so the player plays Mara until Aldric lives again."));
  const alone = fight(["Aldric"]);
  assert.equal(alone.ok, false);
  if (!alone.ok) assert.match(alone.error, /is dead, so there is nobody to fight it/);

  // Companions fight on their own unless the player plays them: the player's own
  // character is theirs, every other is the Engine's; with the lead dead, the one in its place is theirs.
  const onTheirOwn = (party: string[], liveNow: typeof live) =>
    createRulesetFight({
      definition: context.definition,
      seed: 3,
      party: party.map((name) => ({ id: name.toLowerCase(), name })),
      enemies: [{ id: "bandit", name: "Bandit", tier: "cr_1_4" }],
      cards: ["Aldric", "Kesh", "Mara"].map((name) => ({
        name,
        rulesetSheet: { v: 1, build: context.cards[0]!.build },
      })),
      playerName: "Aldric",
      companionsOnTheirOwn: true,
      live: liveNow,
      partyCatalogs: {},
      bestiary: {},
    });
  const living = onTheirOwn(["Mara", "Aldric", "Kesh"], {});
  assert.ok(living.ok, living.ok ? "" : living.error);
  assert.equal(living.fight.lead, "aldric");
  assert.deepEqual(living.fight.controllers, { mara: "ai", kesh: "ai" });
  const leadDead = onTheirOwn(["Aldric", "Mara", "Kesh"], live);
  assert.ok(leadDead.ok, leadDead.ok ? "" : leadDead.error);
  assert.equal(leadDead.fight.lead, "mara");
  assert.deepEqual(leadDead.fight.controllers, { kesh: "ai" });

  // The Game Master reads who is dead on their sheet, so a potion or a rest is not spent on them in
  // the story (a potion poured into a dead hero was used up).
  const blocks = renderGameRulesetSheetBlocks(
    context.definition,
    ["Aldric", "Mara"].map((name) => ({ name, rulesetSheet: { v: 1, build: context.cards[0]!.build } })),
    live,
  );
  assert.match(blocks[0]!, /^Aldric[\s\S]*\nDEAD: healing, rest and potions do nothing for them/);
  assert.doesNotMatch(blocks[1]!, /DEAD/);
  // The player's own character dead: the player plays one still living and not
  // gone from the party, and the Game Master offers a way back; with everyone dead, a checkpoint or
  // the story.
  const three = ["Aldric", "Kesh", "Mara"].map((name) => ({
    name,
    rulesetSheet: { v: 1, build: context.cards[0]!.build },
  }));
  const said = renderGameRulesetSheetBlocks(context.definition, three, live, {}, undefined, undefined, "Aldric", [
    "Kesh",
  ]);
  assert.ok(
    said.some((block) =>
      /^THE PLAYER'S OWN CHARACTER, Aldric, IS DEAD\. Until Aldric lives again, the player plays Mara:/.test(block),
    ),
    said.join("\n---\n"),
  );
  assert.ok(!said.some((block) => /THE PLAYER'S OWN/.test(block) && /plays Kesh/.test(block)), "never one gone");
  // With no character of their own the player directs them all, so nobody dead is the player's own
  // ("no character of their own" beside "THE PLAYER'S OWN CHARACTER ... IS DEAD").
  const directed = renderGameRulesetSheetBlocks(context.definition, three, live, {}, undefined, undefined, null);
  assert.ok(!directed.some((block) => /THE PLAYER'S OWN|EVERYONE/.test(block)), directed.join("\n---\n"));
  const alive = renderGameRulesetSheetBlocks(
    context.definition,
    three,
    { mara: hurt },
    {},
    undefined,
    undefined,
    "Aldric",
  );
  assert.ok(!alive.some((block) => /IS DEAD|EVERYONE/.test(block)), "a living lead says nothing");
  // A party worn down is said as a whole, for the Game Master to warn them in the story before a fight
  // and let the player choose; a fresh one says nothing.
  const spent = renderGameRulesetSheetBlocks(
    context.definition,
    three,
    { mara: { pools: { hp: { value: 1 } } } },
    {},
    undefined,
    undefined,
    "Aldric",
  );
  const worn = spent.find((block) => block.startsWith("THE PARTY IS WORN DOWN: "));
  assert.ok(worn, spent.join("\n---\n"));
  assert.match(worn!, /Mara 1\/\d+ Hit points/);
  // Hurt, not badly: nothing said (Mara at 3 of 8, the party at most of its health).
  assert.ok(!alive.some((block) => block.startsWith("THE PARTY IS WORN DOWN")));
  assert.match(worn!, /"Are you sure\?"/);
  assert.match(worn!, /Do not offer a rest or a retreat as a choice/);
  const fresh = renderGameRulesetSheetBlocks(context.definition, three, {}, {}, undefined, undefined, "Aldric");
  assert.ok(!fresh.some((block) => block.startsWith("THE PARTY IS WORN DOWN")), fresh.join("\n---\n"));
  const dead = { pools: { hp: { value: 0 } }, tracks: { death_save_failures: 3 } };
  const wiped = renderGameRulesetSheetBlocks(
    context.definition,
    three,
    { aldric: dead, kesh: dead, mara: dead },
    {},
    undefined,
    undefined,
    "Aldric",
  );
  assert.ok(
    wiped.some((block) => /^EVERYONE IN THE PARTY IS DEAD\. The player may go back to a checkpoint\./.test(block)),
  );
  const wipedDirected = renderGameRulesetSheetBlocks(
    context.definition,
    three,
    { aldric: dead, kesh: dead, mara: dead },
    {},
    undefined,
    undefined,
    null,
  );
  assert.ok(wipedDirected.some((block) => /^EVERYONE IN THE PARTY IS DEAD\./.test(block)));

  // A party list member the Engine cannot name drops nobody.
  await chats.patchMetadata(chat.id, { gamePartyCharacterIds: [aldric.id, mara.id, "missing-id"] });
  assert.equal((await loadGameRulesetSheetContext(db, chat.id))!.away, undefined);
  // And a game with no stored party list counts nobody away.
  await chats.patchMetadata(chat.id, { gamePartyCharacterIds: null });
  assert.equal((await loadGameRulesetSheetContext(db, chat.id))!.away, undefined);

  // ── The sheet's Rest button, where dying is a value ──
  {
    const { restGameRulesetCharacter } =
      await import("../../../packages/server/src/services/game/game-item-use.service.js");
    const { createGameStateStorage, parseStoredRulesetLive } =
      await import("../../../packages/server/src/services/storage/game-state.storage.js");
    const valued = JSON.parse(fiveEText) as Record<string, any>;
    valued.sheet.live.tracks.push(
      { id: "dying", label: "Dying", min: 0, max: 4 },
      { id: "wounded", label: "Wounded", min: 0, max: 3 },
    );
    valued.combat.dying = {
      kind: "value",
      track: "dying",
      wounded: "wounded",
      diesAt: 4,
      down: { normal: 1, critical: 2 },
      recovery: { dice: { count: 1, sides: 20 }, dc: 10 },
      damageWhileDown: { normal: 1, critical: 2 },
      condition: "unconscious",
    };
    // What a short rest offers to give back: health itself, a level a point.
    valued.sheet.live.pools.find((pool: any) => pool.id === "hp").group = "vital";
    const mending = {
      id: "second-breath",
      label: "Second Breath",
      rows: [{ list: "features", values: { name: "Second Breath", text: "Up again as a short rest ends." } }],
      mechanics: {
        kind: "buff",
        targets: "self",
        recovers: { group: "vital", upTo: { const: 5 }, atRest: "short" },
      },
    };
    valued.catalogs.find((catalog: any) => catalog.id === "feats").entries.push(mending);
    const body = {
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      fields: { level: 5, hp_max: 20 },
    };
    const mended = {
      ...body,
      lists: { features: rowsFromCatalogEntry("feats", mending as never).map((row) => row.row) },
    };
    await createGameRulesetsStorage(db).put({
      rulesetId: "local/rest-value",
      version: 1,
      sourceKind: "local",
      definition: JSON.stringify({ ...valued, id: "rest-value" }),
    });
    const game = await chats.create({ name: "Rest by value", mode: "game", characterIds: [] });
    await chats.patchMetadata(game.id, {
      gameRuleset: { id: "local/rest-value", version: 1, packageId: null, options: {} },
      gameCharacterCards: [
        { name: "Aldric" },
        { name: "Mara" },
        { name: "Finn", rulesetSheet: { v: 1, build: mended } },
      ],
    });
    const anchor = await chats.createMessage({ chatId: game.id, role: "assistant", content: "Night falls." });
    await createGameStateStorage(db).create({
      chatId: game.id,
      messageId: anchor!.id,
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
      rulesetLive: {
        aldric: { pools: { hp: { value: 0 } }, tracks: { dying: 4 }, conditions: ["unconscious"] },
        mara: { pools: { hp: { value: 0 } }, tracks: { dying: 2 }, conditions: ["unconscious"] },
        finn: { pools: { hp: { value: 0 } }, tracks: { dying: 2 }, conditions: ["unconscious"] },
      },
    } as never);
    const rested = await restGameRulesetCharacter(db, game.id, "Mara", "long");
    assert.ok(rested.ok, JSON.stringify(rested));
    // Read back from what was saved.
    const result = parseRulesetDefinition(valued);
    assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
    const definition = result.definition;
    const saved = async (who: string) => {
      const row = await createGameStateStorage(db).getLatest(game.id);
      const live = parseStoredRulesetLive(row!.rulesetLive)![who]!;
      const sheet = readRulesetLive(definition, rulesetSheetBuildSchema.parse(body), live);
      return {
        up: sheet.pools.find((one) => one.key === "hp")!.value > 0,
        dying: sheet.tracks.find((one) => one.id === "dying")!.value,
        wounded: sheet.tracks.find((one) => one.id === "wounded")!.value,
        conditions: live.conditions ?? [],
      };
    };
    const awake = { up: true, dying: 0, wounded: 1, conditions: [] };
    assert.deepEqual(await saved("mara"), awake, "up, no longer dying, wounded and awake");
    assert.match(rested.now, /Dying 0; Wounded 1; Unconscious off/);
    const refused = await restGameRulesetCharacter(db, game.id, "Aldric", "long");
    assert.equal(refused.ok, false);
    if (!refused.ok) assert.equal(refused.reason, "dead");
    // What the rest itself does not give back, what they use as it ends may.
    const breath = [{ name: "Second Breath", recover: [{ pool: "hp", count: 5 }] }];
    const up = await restGameRulesetCharacter(db, game.id, "Finn", "short", () => 1, undefined, breath);
    assert.ok(up.ok, JSON.stringify(up));
    assert.deepEqual(await saved("finn"), awake, "woken by it");

    // A companion who is a bestiary creature with a sheet of its own.
    const twin = { id: "twin", label: "Twin", creature: { sheet: rulesetSheetBuildSchema.parse(body), actions: [] } };
    const beside = (dying: number, under = definition) =>
      createRulesetFight({
        definition: under,
        seed: 3,
        party: ["Mara", "Twin"].map((name) => ({ id: name.toLowerCase(), name })),
        enemies: [{ id: "bandit", name: "Bandit", tier: "cr_1_4" }],
        cards: [
          { name: "Mara", rulesetSheet: { v: 1, build: rulesetSheetBuildSchema.parse(body) } },
          { name: "Twin", rulesetCreature: { catalogId: "beasts", entryId: "twin" } },
        ],
        playerName: "Mara",
        live: { twin: { pools: { hp: { value: 0 } }, tracks: { dying } } },
        partyCatalogs: {},
        bestiary: { beasts: [twin] },
      } as never);
    const lying = beside(2);
    assert.ok(lying.ok, lying.ok ? "" : lying.error);
    assert.ok(lying.fight.encounter.combatants.find((one) => one.id === "twin")!.down, "dying, she is there");
    // Hers is the first turn, so it starts with the check the dying make.
    const checked = lying.fight.events.flatMap(({ event }) => (event.type === "dyingValue" ? [event] : []));
    assert.deepEqual(
      checked.map((event) => [event.actorId, event.cause, event.from]),
      [["twin", "recovery", 2]],
    );
    const gone = beside(4);
    assert.ok(gone.ok, gone.ok ? "" : gone.error);
    assert.ok(!gone.fight.encounter.combatants.some((one) => one.id === "twin"));
    assert.ok(gone.fight.adjustments.includes("Twin is dead and stays out of the fight."));
  }

  console.log("A party command passes by the dead and those taken out of the party.");
} finally {
  await closeDB();
  await store.remove();
}
