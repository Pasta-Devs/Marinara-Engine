/**
 * An item that harms whoever takes it up (Capability API 1.701): 5e's Talisman of Pure Good, "A
 * creature that is neither good nor evil in alignment takes 6d6 radiant damage upon touching the
 * talisman. An evil creature takes 8d6 radiant damage upon touching the talisman."
 *
 *   - On a sheet: the evil take 8d6, the neutral 6d6, the good nothing.
 *   - Through the inventory: added to an evil knight's bag, it burns him, the journal says so; given
 *     on to a good saint, nothing.
 *   - Refusals and the install gate.
 */
import assert from "node:assert/strict";

import { fiveEText, getCapabilityPackageInstallIssue, manifest, parsed, refused } from "../fixtures/ruleset-harness.js";
import { makeTempStore } from "../fixtures/temp-store.js";
import {
  applyGameInventoryTags,
  readRulesetLive,
  recordInventoryAcquisitions,
  rulesetItemTouchHarm,
  rulesetSheetBuildSchema,
  type RulesetLiveState,
} from "../../../packages/shared/src/index.js";

const store = makeTempStore("touch-harms");

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { gameStateSnapshots } = await import("../../../packages/server/src/db/schema/game-state.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { createGameRulesetsStorage } =
  await import("../../../packages/server/src/services/storage/game-rulesets.storage.js");
const { gameInventoryRoutes } = await import("../../../packages/server/src/routes/game-inventory.routes.js");
const { commitGameInventoryChange, loadGameInventoryItemBook } =
  await import("../../../packages/server/src/services/game/game-inventory.service.js");
const { gameInventoryItemUser } = await import("../../../packages/server/src/services/game/game-item-use.service.js");
const { loadGameRulesetSheetContext } =
  await import("../../../packages/server/src/services/game/ruleset-sheet-turn.service.js");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(gameInventoryRoutes, { prefix: "/game/inventory" });

try {
  const lines = [
    { needs: [{ value: { derived: "goodness" }, atMost: -1 }], dice: "8d6", type: "radiant" },
    { needs: [{ value: { derived: "goodness" }, atMost: 0 }], dice: "6d6", type: "radiant" },
  ];
  const fiveE = (touchHarms: unknown[] = lines): Record<string, any> => {
    const doc = JSON.parse(fiveEText) as Record<string, any>;
    doc.sheet.derived.push({
      id: "goodness",
      label: "Goodness",
      op: "wordsTable",
      from: { field: "alignment" },
      table: { good: 1, evil: -1 },
      default: 0,
    });
    doc.items = { categories: [{ id: "gear", label: "Gear" }], slots: [{ id: "neck", label: "Neck", count: 1 }] };
    doc.catalogs.push({
      id: "kit",
      label: "Kit",
      holds: "items",
      entries: [
        {
          id: "talisman",
          label: "Talisman of Pure Good",
          item: { category: "gear", slots: { neck: 1 }, touchHarms },
        },
      ],
    });
    return doc;
  };
  const doc = fiveE();
  doc.catalogs
    .find((catalog: { id: string }) => catalog.id === "kit")
    .entries.push({
      id: "scroll",
      label: "Scroll",
      item: {
        category: "gear",
        use: {
          kind: "utility",
          budget: "action",
          label: "Read",
          targets: "self",
          consumes: true,
          makesItems: { item: "kit/talisman", count: 1 },
        },
      },
    });
  const definition = parsed(doc);
  const talisman = definition.catalogs!.find((catalog) => catalog.id === "kit")!.entries![0]!.item!;
  const build = (alignment: string) =>
    rulesetSheetBuildSchema.parse({
      abilities: { str: 16, dex: 10, con: 14, int: 10, wis: 10, cha: 10 },
      fields: { level: 9, ac: 18, speed: 30, hp_max: 80, alignment },
    });
  const hp = (alignment: string, live: unknown) =>
    readRulesetLive(definition, build(alignment), live).pools.find((pool) => pool.key === "hp")!.value;

  // ── On a sheet ──
  {
    const touch = (alignment: string) =>
      rulesetItemTouchHarm({ definition, item: talisman, user: { build: build(alignment), live: {} }, roll: () => 3 });
    const evil = touch("Lawful Evil")!;
    assert.equal(evil.amount, 24);
    assert.equal(evil.type, "radiant");
    assert.equal(hp("Lawful Evil", evil.live), 56);
    assert.equal(touch("True Neutral")!.amount, 18);
    assert.equal(touch("Neutral Good"), null);
  }

  // ── Through the inventory ──
  {
    await createGameRulesetsStorage(db).put({
      rulesetId: "local/fivee-touch-harms",
      version: 1,
      sourceKind: "local",
      definition: JSON.stringify({ ...doc, id: "fivee-touch-harms" }),
    });
    const chats = createChatsStorage(db);
    const states = createGameStateStorage(db);
    const chat = await chats.create({ name: "Touch harms", mode: "game", characterIds: [] });
    const message = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "The vault." });
    await chats.patchMetadata(chat.id, {
      gameRuleset: { id: "local/fivee-touch-harms", version: 1, packageId: null, options: {} },
      gameCharacterCards: [
        { name: "Knight", rulesetSheet: { v: 1, build: build("Lawful Evil") } },
        { name: "Saint", rulesetSheet: { v: 1, build: build("Lawful Good") } },
      ],
      gameInventory: [],
    });
    await states.create({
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
      rulesetLive: {},
    } as never);
    const ops = (body: unknown[]) =>
      app.inject({ method: "POST", url: "/game/inventory", payload: { chatId: chat.id, ops: body } });
    const liveOf = async (name: string) => {
      const row = await states.getByChatAndMessage(chat.id, message.id, 0);
      const stored = typeof row!.rulesetLive === "string" ? JSON.parse(row!.rulesetLive) : row!.rulesetLive;
      return (stored as Record<string, RulesetLiveState>)[name] ?? {};
    };
    const take = () =>
      ops([{ op: "add", name: "Talisman of Pure Good", item: "kit/talisman", count: 1, holder: "Knight" }]);
    const takeWithFailedSheetWrite = async () => {
      const update = db.update;
      let failed = 0;
      db.update = ((table: Parameters<typeof db.update>[0]) => {
        if (table !== gameStateSnapshots) return update.call(db, table);
        failed += 1;
        throw new Error("The sheet could not be saved");
      }) as typeof db.update;
      try {
        const response = await take();
        assert.equal(failed, 1, "the acquisition tried to save touch damage once");
        return response;
      } finally {
        db.update = update;
      }
    };
    const added = await take();
    assert.equal(added.statusCode, 200, added.body);
    const knightHp = hp("Lawful Evil", await liveOf("knight"));
    assert.ok(knightHp >= 80 - 48 && knightHp <= 80 - 8, `8d6 off 80, now ${knightHp}`);
    const meta = (await chats.getById(chat.id))!.metadata as Record<string, any>;
    const journal = typeof meta === "string" ? JSON.parse(meta).gameJournal : meta.gameJournal;
    assert.ok(
      (journal?.entries ?? []).some(
        (entry: { title: string; content: string }) =>
          entry.title === "Talisman of Pure Good harms Knight" && /took \d+ radiant damage/.test(entry.content),
      ),
      JSON.stringify(journal?.entries),
    );
    // Where what it dealt cannot be saved, it is not told either, and they keep what they took up.
    {
      await chats.patchMetadata(chat.id, { gameInventory: [], gameJournal: null });
      const kept = await takeWithFailedSheetWrite();
      assert.equal(kept.statusCode, 200, kept.body);
      assert.equal(kept.json().inventory.length, 1);
      assert.equal(hp("Lawful Evil", await liveOf("knight")), knightHp);
      const after = (await chats.getById(chat.id))!.metadata as Record<string, any>;
      const told = (typeof after === "string" ? JSON.parse(after) : after).gameJournal;
      assert.ok(
        !(told?.entries ?? []).some((entry: { title: string }) => / harms Knight$/.test(entry.title)),
        JSON.stringify(told?.entries),
      );
      await chats.patchMetadata(chat.id, {
        gameInventory: (typeof meta === "string" ? JSON.parse(meta) : meta).gameInventory,
      });
    }
    // Given on to the saint: nothing.
    const stacks = (typeof meta === "string" ? JSON.parse(meta) : meta).gameInventory as Array<{ id: string }>;
    const given = await ops([{ op: "give", id: stacks[0]!.id, to: "Saint" }]);
    assert.equal(given.statusCode, 200, given.body);
    assert.equal(hp("Lawful Good", await liveOf("saint")), 80);
    assert.equal(hp("Lawful Evil", await liveOf("knight")), knightHp, "the knight is not burned again");

    // Splitting, then merging the same items changes stack ids and quantities, never who holds them.
    const pair = { id: "pair", name: "Talisman of Pure Good", item: "kit/talisman", holder: "Knight", quantity: 2 };
    await chats.patchMetadata(chat.id, { gameInventory: [pair] });
    const split = await ops([{ op: "split", id: pair.id, size: 1 }]);
    assert.equal(split.statusCode, 200, split.body);
    const separated = split.json().inventory;
    assert.equal(separated.length, 2);
    assert.equal(
      hp("Lawful Evil", await liveOf("knight")),
      knightHp,
      "splitting a held stack does not burn its holder",
    );
    const merge = await ops([{ op: "merge", from: separated[1].id, into: pair.id }]);
    assert.equal(merge.statusCode, 200, merge.body);
    assert.equal(merge.json().inventory.length, 1);
    assert.equal(hp("Lawful Evil", await liveOf("knight")), knightHp, "merging a held stack does not burn its holder");
    const transfer = await ops([{ op: "give", id: pair.id, to: "Saint", count: 1 }]);
    assert.equal(transfer.statusCode, 200, transfer.body);
    const transferred = transfer.json().inventory as (typeof pair)[];
    assert.equal(transferred.length, 2);
    assert.deepEqual(
      transferred.find((one) => one.id === pair.id),
      { ...pair, quantity: 1 },
    );
    const saint = transferred.find((one) => one.holder === "Saint");
    assert.ok(saint);
    assert.deepEqual(saint, { ...pair, id: saint.id, holder: "Saint", quantity: 1 });
    const back = await ops([{ op: "give", id: saint.id, to: "Knight" }]);
    assert.equal(back.statusCode, 200, back.body);
    assert.deepEqual(back.json().inventory, [pair], "both talismans are back on Knight's original stack");
    assert.ok(
      hp("Lawful Evil", await liveOf("knight")) < knightHp,
      "an incoming transfer into the existing stack still burns",
    );

    // Both a count increase and an incoming gift can land on a stack that a later merge removes.
    const first = { ...pair, quantity: 1 };
    const last = { ...first, id: "last" };
    const drawn = new Set<string>();
    recordInventoryAcquisitions(drawn, [pair], [first, { ...last, equipped: true }]);
    assert.equal(drawn.size, 0, "drawing one held item for use is not a pickup");
    const resetKnight = async () => {
      await states.updateByMessage(message.id, 0, chat.id, {
        rulesetLive: { knight: { pools: { hp: { value: 80 } } } },
      });
      assert.equal(hp("Lawful Evil", await liveOf("knight")), 80);
    };
    for (const [inventory, gain] of [
      [[first, last], { op: "set", id: first.id, quantity: 2 }],
      [[first, last, saint], { op: "give", id: saint.id, to: "Knight" }],
    ] as const) {
      await chats.patchMetadata(chat.id, { gameInventory: inventory });
      await resetKnight();
      const merged = await ops([gain, { op: "merge", from: first.id, into: last.id }]);
      assert.equal(merged.statusCode, 200, merged.body);
      assert.deepEqual(merged.json().inventory, [{ ...last, quantity: 3 }]);
      assert.ok(hp("Lawful Evil", await liveOf("knight")) < 80, `merging after ${gain.op} preserves contact damage`);
    }

    // A scroll used in a GM reply creates a harmful item in the reader's bag.
    const scroll = { id: "scroll", name: "Scroll", item: "kit/scroll", holder: "Knight", quantity: 1 };
    await chats.patchMetadata(chat.id, { gameInventory: [scroll] });
    await resetKnight();
    const book = await loadGameInventoryItemBook(db, { chatId: chat.id }, "game-master");
    const context = await loadGameRulesetSheetContext(db, chat.id);
    assert.ok(book && context);
    const user = gameInventoryItemUser(context, book.itemOf, {}, 11);
    const acquired = new Set<string>();
    const used = await commitGameInventoryChange(db, chat.id, (stacks) => {
      const outcome = applyGameInventoryTags(
        '[inventory: action="use" item="Scroll" who="Knight"]',
        stacks,
        { members: ["Knight"] },
        undefined,
        book,
        user.useItem,
        undefined,
        undefined,
        acquired,
      );
      return { ...outcome, acquired, value: outcome.content };
    });
    assert.equal(used?.stacks[0]?.item, "kit/talisman", used?.value);
    assert.deepEqual([...acquired], [used!.stacks[0]!.id]);
    assert.ok(hp("Lawful Evil", await liveOf("knight")) < 80, "the talisman made by the scroll burns its reader");

    // A failed rescue write must leave the pickup available to retry, with no false journal entry.
    const rescue = fiveE([{ flat: 9 }]);
    rescue.id = "fivee-touch-rescue";
    rescue.sheet.live.pools.push({ id: "hero_points", label: "Hero points", max: { const: 3 }, start: "empty" });
    for (const id of ["dying", "wounded"]) rescue.sheet.live.tracks.push({ id, label: id, min: 0, max: 4 });
    rescue.combat.dying = {
      kind: "value",
      track: "dying",
      wounded: "wounded",
      rescue: { pool: "hero_points" },
      diesAt: 4,
      down: { normal: 1, critical: 2 },
      recovery: { dice: { count: 1, sides: 20 }, dc: 10 },
      damageWhileDown: { normal: 1, critical: 2 },
      condition: "unconscious",
    };
    await createGameRulesetsStorage(db).put({
      rulesetId: "local/fivee-touch-rescue",
      version: 1,
      sourceKind: "local",
      definition: JSON.stringify(rescue),
    });
    await chats.patchMetadata(chat.id, {
      gameRuleset: { id: "local/fivee-touch-rescue", version: 1, packageId: null, options: {} },
      gameInventory: [saint],
    });
    // A ruleset offering rescue still keeps a pickup when an ordinary hit fails to save.
    await resetKnight();
    const ordinary = await takeWithFailedSheetWrite();
    assert.equal(ordinary.statusCode, 200, ordinary.body);
    assert.equal(ordinary.json().inventory.length, 2);
    assert.equal(hp("Lawful Evil", await liveOf("knight")), 80);

    await chats.patchMetadata(chat.id, { gameInventory: [saint] });
    await states.updateByMessage(message.id, 0, chat.id, {
      rulesetLive: { knight: { pools: { hp: { value: 1 }, hero_points: { value: 2 } }, tracks: { wounded: 3 } } },
    });
    const recordedRescues = async () => {
      const metadata = JSON.parse((await chats.getById(chat.id))!.metadata);
      return metadata.gameJournal.entries
        .map((entry: { content: string }) => entry.content)
        .filter((line: string) => line.includes("2 spent"));
    };
    const before = (await chats.getById(chat.id))!.metadata;
    const beforeSheet = await liveOf("knight");
    const rejected = await takeWithFailedSheetWrite();
    assert.deepEqual(await recordedRescues(), []);
    assert.equal(rejected.statusCode, 500, rejected.body);
    assert.deepEqual((await chats.getById(chat.id))!.metadata, before, "the inventory and journal rolled back");
    assert.deepEqual(await liveOf("knight"), beforeSheet);
    const retried = await take();
    assert.equal(retried.statusCode, 200, retried.body);
    assert.equal(retried.json().inventory.length, 2);
    const saved = await liveOf("knight");
    assert.equal(saved.stable, true);
    const sheet = readRulesetLive(parsed(rescue), build("Lawful Evil"), saved);
    assert.equal(sheet.pools.find((pool) => pool.key === "hero_points")!.value, 0);
    assert.equal(sheet.pools.find((pool) => pool.key === "hp")!.value, 0);
    const rescues = await recordedRescues();
    assert.equal(rescues.length, 1);
    assert.match(rescues[0], /stable/);
  }

  // ── Refused ──
  refused(fiveE([{ needs: lines[0]!.needs, type: "radiant" }]), /Its damage must name dice, a flat amount, or both/);
  refused(fiveE([{ dice: "1d6", type: "holy" }]), /Unknown damage type "holy"/);
  refused(fiveE([{ dice: "1d6", needsAny: true }]), /"needsAny" says how "needs" is met/);

  // ── The install gate ──
  {
    const gate =
      "A ruleset with an item that harms whoever it comes into the hands of (touchHarms) requires schemaVersion 2 and capabilityApi 1.701 or newer";
    assert.equal(getCapabilityPackageInstallIssue(manifest(700) as never, fiveE()), gate);
    assert.notEqual(getCapabilityPackageInstallIssue(manifest(701) as never, fiveE()), gate);
    assert.notEqual(getCapabilityPackageInstallIssue(manifest(700) as never, JSON.parse(fiveEText)), gate);
  }

  console.log("Touch harms: the Talisman burns the evil knight who takes it up, not the saint; gated at 1.701.");
} finally {
  await app.close();
  await store.remove();
}
