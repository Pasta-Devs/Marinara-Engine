/**
 * The Game Master's `[inventory:]` tags through a real turn: the generate route applies them when it
 * saves the reply, rewrites each one with what happened, saves the stacks and the journal, and tells
 * the client the chat's inventory changed. Nothing in the browser applies them any more, so a reply
 * that finished while nobody was reading it still changes the inventory.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ChatMessage, ChatOptions, LLMUsage } from "../../packages/server/src/services/llm/base-provider.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-inventory-turn-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../packages/server/src/routes/chats.routes.js");
const { createGameStateStorage } = await import("../../packages/server/src/services/storage/game-state.storage.js");
const { gameInventoryRoutes } = await import("../../packages/server/src/routes/game-inventory.routes.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } = await import("../../packages/server/src/services/storage/connections.storage.js");
const { gameRoutes } = await import("../../packages/server/src/routes/game.routes.js");
const { createGameRulesetsStorage } =
  await import("../../packages/server/src/services/storage/game-rulesets.storage.js");
const { createCharactersStorage } = await import("../../packages/server/src/services/storage/characters.storage.js");
const {
  normalizeGameInventoryStacks,
  worldTrackerLockKey,
  gameInventoryCount,
  readResolvedInventoryTags,
  CHAT_PRESET_EXCLUDED_METADATA_KEYS,
  characterDataSchema,
} = await import("../../packages/shared/src/index.js");
const { ClaudeSubscriptionProvider } =
  await import("../../packages/server/src/services/llm/providers/claude-subscription.provider.js");

const prompts: ChatMessage[][] = [];
let reply = "";
let duringGeneration: (() => Promise<void>) | undefined;
async function* scriptedChat(messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<string, LLMUsage> {
  prompts.push(structuredClone(messages));
  await duringGeneration?.();
  yield reply;
  return { promptTokens: 10, completionTokens: 5, totalTokens: 15, finishReason: "stop" };
}
const originalChat = ClaudeSubscriptionProvider.prototype.chat;
ClaudeSubscriptionProvider.prototype.chat = scriptedChat;

const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
let generate: import("../../packages/server/src/services/generation/run-generation.js").GenerationRunner | undefined;
await app.register(generateRoutes, {
  prefix: "/api/generate",
  onRunnerReady: (runner) => {
    generate = runner;
  },
});
await app.register(chatsRoutes, { prefix: "/api/chats" });
await app.register(gameInventoryRoutes, { prefix: "/api/game/inventory" });
await app.register(gameRoutes, { prefix: "/api/game" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Inventory fixture",
    provider: "claude_subscription",
    model: "fixture",
    apiKey: "synthetic-fixture",
    maxContext: 32768,
  });
  const chat = await chats.create({
    name: "Inventory turn",
    mode: "game",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(chat);
  await chats.patchMetadata(chat.id, {
    enableAgents: false,
    enableTools: false,
    // Bram left the party but still carries the arrows, so the Game Master can still name him.
    gameInventory: [
      { id: "st-rope", name: "Rope", quantity: 1 },
      { id: "st-arrows", name: "Arrow", quantity: 10, holder: "Bram" },
    ],
  });
  const readInventory = async () => {
    const row = await chats.getById(chat.id);
    const meta = typeof row!.metadata === "string" ? JSON.parse(row!.metadata) : row!.metadata;
    return { stacks: normalizeGameInventoryStacks(meta.gameInventory), journal: meta.gameJournal };
  };
  const turn = async (text: string, payload: Record<string, unknown> = {}) => {
    reply = text;
    await chats.createMessage({ chatId: chat.id, role: "user", content: "I look around." });
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, streaming: true, ...payload },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.ok(!response.body.includes('"type":"error"'), response.body);
    return { response, saved: (await chats.listMessages(chat.id)).at(-1)! };
  };

  // The prompt shows who carries what, since Bram carries something.
  const first = await turn(
    [
      `You find a lantern. [inventory: action="add" item="Lantern"]`,
      `Bram hands over two arrows. [inventory: action="give" item="Arrow" count="2" who="Bram" to="User"]`,
      `The rope snaps. [inventory: action="remove" item="Rope" result="ok"]`,
      `[inventory: action="remove" item="Crown"]`,
    ].join("\n"),
  );
  assert.match(
    prompts
      .at(-1)!
      .map((message) => message.content)
      .join("\n"),
    /PARTY INVENTORY:\n- User: Rope\n- Bram: Arrow ×10/,
  );
  const resolved = readResolvedInventoryTags(first.saved.content);
  assert.deepEqual(
    resolved.map((tag) => `${tag.action} ${tag.item} ${tag.ok ? `ok ${tag.count}->${tag.now}` : tag.reason}`),
    ["add Lantern ok 1->1", "give Arrow ok 2->2", "remove Rope ok 1->0", "remove Crown none-held"],
    "every tag is answered in the saved reply, a forged result included",
  );
  const after = await readInventory();
  assert.equal(gameInventoryCount(after.stacks, "Lantern", {}), 1);
  assert.equal(gameInventoryCount(after.stacks, "Arrow", {}), 2);
  assert.equal(gameInventoryCount(after.stacks, "Arrow", { holder: "Bram" }), 8);
  assert.equal(gameInventoryCount(after.stacks, "Rope"), 0);
  assert.deepEqual(
    (after.journal?.inventoryLog ?? []).map(
      (entry: { item: string; action: string }) => `${entry.action} ${entry.item}`,
    ),
    ["acquired Lantern", "lost Rope"],
  );
  assert.match(first.response.body, /"type":"metadata_patch","data":\{"gameInventory":/, "the client is told");

  // The next turn's prompt carries the answered tags, so the Game Master reads its own refusal.
  const second = await turn(`Nothing else happens.`);
  assert.match(
    prompts
      .at(-1)!
      .map((message) => message.content)
      .join("\n"),
    /item="Crown" count="1" result="refused" reason="none-held"/,
  );
  assert.doesNotMatch(second.response.body, /"type":"metadata_patch","data":\{"gameInventory":/);
  assert.equal(normalizeGameInventoryStacks((await readInventory()).stacks).length, after.stacks.length);

  // An impersonated turn is the player writing: nothing in it is applied.
  reply = `I take the crown. [inventory: action="add" item="Crown"]`;
  const impersonated = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: chat.id, streaming: true, impersonate: true },
  });
  assert.equal(impersonated.statusCode, 200, impersonated.body);
  assert.equal(gameInventoryCount((await readInventory()).stacks, "Crown"), 0);

  // ── Tellings of one turn never add up (#6774) ──
  {
    const swords = async () => gameInventoryCount((await readInventory()).stacks, "Sword");
    const maps = async () => gameInventoryCount((await readInventory()).stacks, "Map");
    const sword = `A blade in the grass. [inventory: action="add" item="Sword"]`;
    // The turn before carries a detailed inventory, so every telling's own row gets one too.
    const states = createGameStateStorage(db);
    const previous = (await chats.listMessages(chat.id)).filter((message) => message.role === "assistant").at(-1)!;
    await states.create({
      chatId: chat.id,
      messageId: previous.id,
      swipeIndex: previous.activeSwipeIndex ?? 0,
      date: null,
      time: null,
      location: null,
      weather: null,
      temperature: null,
      presentCharacters: [],
      recentEvents: [],
      playerStats: {
        stats: [],
        attributes: null,
        skills: {},
        inventory: [{ name: "Lantern", description: "", quantity: 1, location: "on_person" }],
        activeQuests: [],
        status: "",
      } as never,
      personaStats: null,
    });
    const rowSwords = async (swipe: number) => {
      const row = await states.getByChatAndMessage(chat.id, told.saved.id, swipe);
      const stats = row?.playerStats ? JSON.parse(row.playerStats as string) : null;
      return (stats?.inventory ?? [])
        .filter((item: { name: string }) => item.name === "Sword")
        .reduce((total: number, item: { quantity: number }) => total + item.quantity, 0);
    };
    const told = await turn(sword);
    assert.equal(await swords(), 1);
    assert.equal(await rowSwords(0), 1, "the turn's own row has the sword");
    const regenerate = async (text: string) => {
      reply = text;
      const response = await app.inject({
        method: "POST",
        url: "/api/generate/",
        payload: { chatId: chat.id, streaming: true, regenerateMessageId: told.saved.id },
      });
      assert.equal(response.statusCode, 200, response.body);
      assert.ok(!response.body.includes('"type":"error"'), response.body);
    };
    const showSwipe = async (index: number) => {
      const response = await app.inject({
        method: "PUT",
        url: `/api/chats/${chat.id}/messages/${told.saved.id}/active-swipe`,
        payload: { index },
      });
      assert.equal(response.statusCode, 200, response.body);
    };

    await regenerate(sword);
    assert.equal(await swords(), 1, "the second telling starts where the turn began, not where the first left it");
    // And the Game Master is shown the inventory it starts from, without the first telling's sword.
    const shown = prompts
      .at(-1)!
      .map((message) => message.content)
      .join("\n");
    const inventoryBlock = shown.slice(shown.search(/(PARTY|PLAYER) INVENTORY/));
    assert.match(inventoryBlock, /(PARTY|PLAYER) INVENTORY/);
    assert.doesNotMatch(inventoryBlock.split("\n\n")[0]!, /Sword/);
    assert.equal(await rowSwords(1), 1, "and so does its row, not built on the first telling's");
    await regenerate(`The grass is empty.`);
    assert.equal(await swords(), 0, "a telling with no tags leaves the turn as it began");
    assert.equal(await rowSwords(2), 0);
    // Its row carries the turn's beginning too, rather than being left to whatever it was cloned from.
    const telling2 = await states.getByChatAndMessage(chat.id, told.saved.id, 2);
    assert.deepEqual(
      JSON.parse(telling2!.playerStats as string).inventory.map((item: { name: string }) => item.name),
      ["Lantern"],
    );

    await showSwipe(0);
    assert.equal(await swords(), 1, "swiping back shows what the first telling left");
    await showSwipe(2);
    assert.equal(await swords(), 0);
    await showSwipe(1);
    assert.equal(await swords(), 1);

    // Once the player changes the inventory, nothing they did is thrown away.
    const added = await app.inject({
      method: "POST",
      url: "/api/game/inventory",
      payload: { chatId: chat.id, ops: [{ op: "add", name: "Map", count: 1 }] },
    });
    assert.equal(added.statusCode, 200, added.body);
    await showSwipe(2);
    assert.equal(await swords(), 1, "the sword stays: the stacks are no longer what that telling left");
    assert.equal(await maps(), 1);
    await regenerate(sword);
    assert.equal(await swords(), 2, "and a new telling adds on top of the player's change");
    assert.equal(await maps(), 1);

    // A continuation adds to its own telling, and its row keeps what the first part already wrote.
    reply = `A torch, too. [inventory: action="add" item="Torch"]`;
    const continued = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, streaming: true, continueMessageId: told.saved.id },
    });
    assert.equal(continued.statusCode, 200, continued.body);
    assert.ok(!continued.body.includes('"type":"error"'), continued.body);
    assert.equal(gameInventoryCount((await readInventory()).stacks, "Torch"), 1);
    const active = (await chats.getMessage(told.saved.id))!.activeSwipeIndex ?? 0;
    const row = await states.getByChatAndMessage(chat.id, told.saved.id, active);
    const names = (JSON.parse(row!.playerStats as string).inventory as Array<{ name: string }>).map(
      (item) => item.name,
    );
    assert.ok(
      names.includes("Torch") && names.includes("Sword"),
      `the continued row keeps both parts: ${names.join(", ")}`,
    );
  }

  // ── Branching and deleting tellings keep each telling's result with it (#6774) ──
  {
    const gems = async (chatId = chat.id) => {
      const row = await chats.getById(chatId);
      const meta = typeof row!.metadata === "string" ? JSON.parse(row!.metadata) : row!.metadata;
      return gameInventoryCount(normalizeGameInventoryStacks(meta.gameInventory), "Gem");
    };
    const gem = (count: number) => `A gem glints. [inventory: action="add" item="Gem" count="${count}"]`;
    const told = await turn(gem(1));
    const beforeTurn = (await chats.listMessages(chat.id)).at(-2)!;
    const retell = async (count: number) => {
      reply = gem(count);
      const response = await app.inject({
        method: "POST",
        url: "/api/generate/",
        payload: { chatId: chat.id, streaming: true, regenerateMessageId: told.saved.id },
      });
      assert.equal(response.statusCode, 200, response.body);
      assert.ok(!response.body.includes('"type":"error"'), response.body);
    };
    const show = async (index: number, chatId = chat.id, messageId = told.saved.id) => {
      const response = await app.inject({
        method: "PUT",
        url: `/api/chats/${chatId}/messages/${messageId}/active-swipe`,
        payload: { index },
      });
      assert.equal(response.statusCode, 200, response.body);
    };
    const drop = async (path: string) => {
      const response = await app.inject({
        method: "DELETE",
        url: `/api/chats/${chat.id}/messages/${told.saved.id}/swipes/${path}`,
      });
      assert.equal(response.statusCode, 200, response.body);
    };
    await retell(2);
    await retell(3);
    assert.equal(await gems(), 3, "three tellings, of one, two and three gems, the last one shown");

    // A branch takes the record with its copy of the turn, so the branch's tellings still switch.
    const branch = await app.inject({ method: "POST", url: `/api/chats/${chat.id}/branch`, payload: {} });
    assert.equal(branch.statusCode, 200, branch.body);
    const branchId = branch.json().id as string;
    const branchedTurn = (await chats.listMessages(branchId)).at(-1)!;
    await show(0, branchId, branchedTurn.id);
    assert.equal(await gems(branchId), 1, "the branch shows its copy of the first telling");
    assert.equal(await gems(), 3, "and the chat it came from is untouched");
    // A branch cut before the turn has no copy of it for the record to follow.
    const cut = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/branch`,
      payload: { upToMessageId: beforeTurn.id },
    });
    assert.equal(cut.statusCode, 200, cut.body);
    const cutRow = await chats.getById(cut.json().id);
    const cutMeta = typeof cutRow!.metadata === "string" ? JSON.parse(cutRow!.metadata) : cutRow!.metadata;
    assert.equal(cutMeta.gameInventoryTurn, undefined);

    // Deleting a telling that is not shown: the later ones move down with their results.
    await drop("0");
    assert.equal(await gems(), 3);
    await show(0);
    assert.equal(await gems(), 2, "the telling now first is the one that gave two");
    await show(1);
    assert.equal(await gems(), 3);
    await retell(4);
    assert.equal(await gems(), 4, "a new telling still starts where the turn began");
    // Deleting every other telling, the one shown among them: the telling kept is followed.
    await show(0);
    assert.equal(await gems(), 2);
    await drop("others/2");
    assert.equal(await gems(), 4, "the telling kept is the one that gave four");
    // Deleting the telling that is shown: the one shown next is followed.
    await retell(5);
    assert.equal(await gems(), 5);
    await drop("1");
    assert.equal(await gems(), 4);
  }

  // The next session carries every bag, but not the record of how one of this session's turns was
  // told, and a saved chat profile never takes it either.
  {
    const gameId = "inventory-turn-sessions";
    const previous = await chats.create({
      name: "Inventory turn — Session 1",
      mode: "game",
      characterIds: [],
      groupId: gameId,
    });
    assert.ok(previous);
    const stacks = [
      { id: "st-rope", name: "Rope", quantity: 2 },
      { id: "st-arrows", name: "Arrow", quantity: 10, holder: "Bram" },
    ];
    await chats.patchMetadata(previous.id, {
      gameId,
      gameSessionStatus: "concluded",
      gameSessionNumber: 1,
      gameInventory: stacks,
      gameInventoryTurn: { messageId: "session-one-turn", before: [], swipes: { "0": stacks } },
    });
    const started = await app.inject({ method: "POST", url: "/api/game/session/start", payload: { gameId } });
    assert.equal(started.statusCode, 200, started.body);
    const next = await chats.getById(started.json().sessionChat.id);
    const meta = typeof next!.metadata === "string" ? JSON.parse(next!.metadata) : next!.metadata;
    assert.deepEqual(
      normalizeGameInventoryStacks(meta.gameInventory).map(
        (stack) => `${stack.name} ${stack.quantity} ${stack.holder ?? "player"}`,
      ),
      ["Rope 2 player", "Arrow 10 Bram"],
      "every bag carries over",
    );
    assert.equal(meta.gameInventoryTurn, undefined, "the previous session's turn record stays behind");
    assert.ok(CHAT_PRESET_EXCLUDED_METADATA_KEYS.includes("gameInventoryTurn"));
    assert.ok(CHAT_PRESET_EXCLUDED_METADATA_KEYS.includes("gameSoloOriginChatId"));
  }

  // The Journal can change the GM voice or restore the global narrator while the recap is being written.
  for (const voice of [null, { id: "nova", source: "storyteller" }]) {
    const gameId = `recap-voice-${voice?.id ?? "reset"}`;
    const previous = await chats.create({ name: "Recap", mode: "game", characterIds: [], groupId: gameId });
    assert.ok(previous);
    await chats.patchMetadata(previous.id, {
      gameId,
      gameSessionStatus: "concluded",
      gamePreviousSessionSummaries: [{ summary: "The party reached the coast." }],
      gameGmVoice: { id: "ember", source: "storyteller" },
    });
    reply = "Last time the party reached the coast.";
    duringGeneration = async () => {
      await chats.patchMetadata(previous.id, { gameGmVoice: voice });
    };
    const started = await app.inject({
      method: "POST",
      url: "/api/game/session/start",
      payload: { gameId, connectionId: connection.id },
    });
    duringGeneration = undefined;
    assert.equal(started.statusCode, 200, started.body);
    assert.equal(started.json().recap, reply);
    assert.deepEqual(JSON.parse((await chats.getById(previous.id))!.metadata).gameGmVoice, voice);
    assert.deepEqual(JSON.parse(started.json().sessionChat.metadata).gameGmVoice, voice, "carry the latest GM voice");
  }

  // ── A ruleset's items (#6795): the route and a turn read the game's ruleset ──
  {
    const ember = JSON.parse(
      readFileSync(fileURLToPath(new URL("../../docs/examples/rulesets/ember-roads.json", import.meta.url)), "utf8"),
    ) as Record<string, any>;
    // Without carrying: these checks are about which item a name is and how many one stack holds, and
    // carrying has its own section below.
    delete ember.items.carry;
    for (const family of ember.items.currencies ?? []) delete family.perWeight;
    const strict = structuredClone(ember);
    strict.id = "ember-strict";
    strict.items.freeform = "refuse";
    const rulesets = createGameRulesetsStorage(db);
    await rulesets.put({
      rulesetId: "local/ember-roads",
      version: ember.version,
      sourceKind: "local",
      definition: JSON.stringify(ember),
    });
    await rulesets.put({
      rulesetId: "local/ember-strict",
      version: strict.version,
      sourceKind: "local",
      definition: JSON.stringify(strict),
    });
    const connection = (await createConnectionsStorage(db).list())[0]!;
    const rulesetGame = async (id: string) => {
      const game = await chats.create({
        name: `Ruleset items ${id}`,
        mode: "game",
        characterIds: [],
        connectionId: connection.id,
        promptPresetId: null,
      });
      assert.ok(game);
      await chats.patchMetadata(game.id, {
        enableAgents: false,
        enableTools: false,
        gameRuleset: { id, version: ember.version, packageId: null, options: {} },
      });
      return game;
    };
    const stacksOf = async (chatId: string) => {
      const row = await chats.getById(chatId);
      const meta = typeof row!.metadata === "string" ? JSON.parse(row!.metadata) : row!.metadata;
      return normalizeGameInventoryStacks(meta.gameInventory).map(
        (stack) => `${stack.name}${stack.item ? ` <${stack.item}>` : ""} ${stack.quantity}`,
      );
    };
    const change = async (chatId: string, ops: unknown[]) => {
      const response = await app.inject({ method: "POST", url: "/api/game/inventory", payload: { chatId, ops } });
      assert.equal(response.statusCode, 200, response.body);
      return response.json().results as Array<{ ok: boolean; reason?: string }>;
    };

    // The player's typed name is the ruleset's item; one picked adds by its id; arrows stack by 20.
    const roads = await rulesetGame("local/ember-roads");
    await change(roads.id, [
      { op: "add", name: "hand AXE", count: 1 },
      { op: "add", name: "Arrows", item: "outfitter/arrows", count: 30 },
      { op: "add", name: "Rope", count: 1 },
    ]);
    assert.deepEqual(await stacksOf(roads.id), [
      "Hand axe <outfitter/hand-axe> 1",
      "Arrows <outfitter/arrows> 20",
      "Arrows <outfitter/arrows> 10",
      "Rope 1",
    ]);
    // Only its own items, in a ruleset that takes nothing else.
    const strictGame = await rulesetGame("local/ember-strict");
    const refusedPlain = await change(strictGame.id, [
      { op: "add", name: "Rope", count: 1 },
      { op: "add", name: "Road rations", count: 1 },
    ]);
    assert.deepEqual(
      refusedPlain.map((result) => (result.ok ? "ok" : result.reason)),
      ["not-ruleset-item", "ok"],
    );
    assert.deepEqual(await stacksOf(strictGame.id), ["Road rations <outfitter/road-rations> 1"]);
    // Arrows the party carried before the game had its ruleset's items: a plain item of that name.
    const beforeTurn = await chats.getById(strictGame.id);
    const beforeMeta =
      typeof beforeTurn!.metadata === "string" ? JSON.parse(beforeTurn!.metadata) : beforeTurn!.metadata;
    await chats.patchMetadata(strictGame.id, {
      gameInventory: [...beforeMeta.gameInventory, { id: "st-old-arrows", name: "Arrows", quantity: 4 }],
    });

    // The Game Master's name is the ruleset's item too, stacked by 7, and its plain items still land
    // (untyped items are the native switch's, not freeform's).
    reply = `You find food. [inventory: action="add" item="Road rations" count="9"] And a lamp. [inventory: action="add" item="Lamp"] And a fresh quiver. [inventory: action="add" item="Arrows" count="2"]`;
    await chats.createMessage({ chatId: strictGame.id, role: "user", content: "I search the wagon." });
    const gmTurn = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: strictGame.id, streaming: true },
    });
    assert.equal(gmTurn.statusCode, 200, gmTurn.body);
    const answered = readResolvedInventoryTags((await chats.listMessages(strictGame.id)).at(-1)!.content);
    assert.deepEqual(
      answered.map((tag) => `${tag.item} ${tag.ok ? `ok ${tag.count}->${tag.now}` : tag.reason}`),
      // The ruleset's arrows are another item than the old plain ones, so two are held of them.
      ["Road rations ok 9->10", "Lamp ok 1->1", "Arrows ok 2->2"],
    );
    // The answers streamed before the reply is saved already read the ruleset.
    const streamed = gmTurn.body
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => {
        try {
          return JSON.parse(line.slice("data: ".length)) as { type?: string; data?: unknown };
        } catch {
          return null;
        }
      })
      .find((event) => event?.type === "content_replace");
    assert.match(String(streamed?.data ?? ""), /item="Arrows" count="2" result="ok" now="2"/);
    assert.deepEqual(await stacksOf(strictGame.id), [
      "Road rations <outfitter/road-rations> 7",
      "Arrows 4",
      "Road rations <outfitter/road-rations> 3",
      "Lamp 1",
      "Arrows <outfitter/arrows> 2",
    ]);
    // The next turn's prompt says what the ruleset's item is, and that names become its items.
    reply = "The road goes on.";
    await chats.createMessage({ chatId: strictGame.id, role: "user", content: "I walk on." });
    const next = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: strictGame.id, streaming: true },
    });
    assert.equal(next.statusCode, 200, next.body);
    const prompt = prompts
      .at(-1)!
      .map((message) => message.content)
      .join("\n");
    assert.match(
      prompt,
      // An item with no rules of its own carries its description too.
      /PLAYER INVENTORY \(Body 0 of 1, Hands 0 of 2; no coins\): Road rations ×10 \[Provisions, Common; Bulk 1; costs 5 bits; A day of hard bread and harder cheese\.\]; Arrows ×4; Lamp; Arrows ×2 \[Ammunition, Common, Arrow; Bulk 1; costs 1 marks; Goose-feathered and iron-tipped, twenty to a quiver\.\]/,
    );
    assert.match(prompt, /an item named exactly like one of them becomes that item/);
    // A ruleset with coins says an empty purse through the route, the bag empty or holding only items
    // of the player's own naming (no ruleset item to load the book for).
    const broke = await rulesetGame("local/ember-roads");
    const brokePrompt = async () => {
      await chats.createMessage({ chatId: broke.id, role: "user", content: "I look at my purse." });
      const turn = await app.inject({
        method: "POST",
        url: "/api/generate/",
        payload: { chatId: broke.id, streaming: true },
      });
      assert.equal(turn.statusCode, 200, turn.body);
      return prompts
        .at(-1)!
        .map((message) => message.content)
        .join("\n");
    };
    assert.match(await brokePrompt(), /\nPLAYER INVENTORY \([^)]*no coins\): nothing\n/);
    await change(broke.id, [{ op: "add", name: "Rope", count: 1 }]);
    assert.match(await brokePrompt(), /\nPLAYER INVENTORY \([^)]*no coins\): Rope\n/);

    // A new session brings back what only the detailed inventory still names, stacked as its item
    // allows: thirty arrows are a stack of twenty and one of ten.
    const gameId = "ruleset-items-sessions";
    const ended = await chats.create({
      name: "Ruleset items — Session 1",
      mode: "game",
      characterIds: [],
      groupId: gameId,
    });
    assert.ok(ended);
    await chats.patchMetadata(ended.id, {
      gameId,
      gameSessionStatus: "concluded",
      gameSessionNumber: 1,
      gameRuleset: { id: "local/ember-roads", version: ember.version, packageId: null, options: {} },
      gameInventory: [],
    });
    const last = await chats.createMessage({ chatId: ended.id, role: "assistant", content: "The road ends here." });
    await createGameStateStorage(db).create({
      chatId: ended.id,
      messageId: last.id,
      swipeIndex: 0,
      date: null,
      time: null,
      location: null,
      weather: null,
      temperature: null,
      presentCharacters: [],
      recentEvents: [],
      playerStats: {
        stats: [],
        attributes: null,
        skills: {},
        inventory: [{ item: "outfitter/arrows", name: "Arrows", description: "", quantity: 30, location: "on_person" }],
        activeQuests: [],
        status: "",
      } as never,
      personaStats: null,
    });
    const carried = await app.inject({ method: "POST", url: "/api/game/session/start", payload: { gameId } });
    assert.equal(carried.statusCode, 200, carried.body);
    assert.deepEqual(await stacksOf(carried.json().sessionChat.id), [
      "Arrows <outfitter/arrows> 20",
      "Arrows <outfitter/arrows> 10",
    ]);
  }

  // ── Wearing and carrying (#6801): the route and a turn read each character's sheet ──
  {
    const read = (name: string) =>
      JSON.parse(
        readFileSync(fileURLToPath(new URL(`../../docs/examples/rulesets/${name}.json`, import.meta.url)), "utf8"),
      ) as Record<string, any>;
    const ember = { ...read("ember-roads"), id: "ember-carry" };
    const gravewatch = { ...read("gravewatch"), id: "gravewatch-kit" };
    const rulesets = createGameRulesetsStorage(db);
    await rulesets.put({
      rulesetId: "local/ember-carry",
      version: ember.version,
      sourceKind: "local",
      definition: JSON.stringify(ember),
    });
    await rulesets.put({
      rulesetId: "local/gravewatch-kit",
      version: gravewatch.version,
      sourceKind: "local",
      definition: JSON.stringify(gravewatch),
    });
    const connection = (await createConnectionsStorage(db).list())[0]!;
    // Bram is a party member, so the Game Master's shared adds may go to him.
    const bram = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Bram" }));
    const game = async (id: string, version: number, cards: unknown[]) => {
      const made = await chats.create({
        name: `Wearing ${id}`,
        mode: "game",
        characterIds: [],
        connectionId: connection.id,
        promptPresetId: null,
      });
      assert.ok(made);
      await chats.patchMetadata(made.id, {
        enableAgents: false,
        enableTools: false,
        gameRuleset: { id, version, packageId: null, options: {} },
        gameCharacterCards: cards,
        gamePartyCharacterIds: [bram.id],
      });
      return made;
    };
    const stacksOf = async (chatId: string) => {
      const row = await chats.getById(chatId);
      const meta = typeof row!.metadata === "string" ? JSON.parse(row!.metadata) : row!.metadata;
      return normalizeGameInventoryStacks(meta.gameInventory).map(
        (stack) =>
          `${stack.name} ${stack.quantity} ${stack.holder ?? "player"}${stack.equipped ? " worn" : ""}${stack.bound ? " bound" : ""}`,
      );
    };
    const change = async (chatId: string, ops: unknown[]) => {
      const response = await app.inject({ method: "POST", url: "/api/game/inventory", payload: { chatId, ops } });
      assert.equal(response.statusCode, 200, response.body);
      return response.json().results as Array<Record<string, unknown>>;
    };
    const turnIn = async (chatId: string, text: string) => {
      reply = text;
      await chats.createMessage({ chatId, role: "user", content: "We go on." });
      const response = await app.inject({
        method: "POST",
        url: "/api/generate/",
        payload: { chatId, streaming: true },
      });
      assert.equal(response.statusCode, 200, response.body);
      return readResolvedInventoryTags((await chats.listMessages(chatId)).at(-1)!.content).map(
        (tag) => `${tag.action} ${tag.item} ${tag.who ?? "-"} ${tag.ok ? `ok ${tag.count}->${tag.now}` : tag.reason}`,
      );
    };

    // Ember Roads: a traveller carries 6 + Brawn before the road slows them, and 12 at the most. With
    // no persona the first card is the player's: Ada, Brawn 0 (6); Bram, Brawn 3 (9).
    const sheet = (brawn: number) => ({
      v: 1,
      build: { abilities: { brawn, wits: 0, heart: 0 }, fields: {}, lists: {} },
    });
    const road = await game("local/ember-carry", ember.version, [
      { name: "Ada", rulesetSheet: sheet(0) },
      { name: "Bram", rulesetSheet: sheet(3) },
    ]);
    const shared = ["", "Bram"];
    // The coat (Bulk 3) fits Ada. Five rations do not fit her any more, so they all go to Bram.
    await change(road.id, [
      { op: "add", name: "Leather coat", count: 1, among: shared },
      { op: "add", name: "Road rations", count: 5, among: shared },
    ]);
    assert.deepEqual(await stacksOf(road.id), ["Leather coat 1 player", "Road rations 5 Bram"]);
    // Ten arrows fit nobody whole: split by the room each has left (Bram 4, Ada 3), then one at a time
    // to whoever is then least over. The answers say who got how many.
    assert.deepEqual(
      await turnIn(
        road.id,
        `The quartermaster hands over a bundle. [inventory: action="add" item="Arrows" count="10"]`,
      ),
      ["add Arrows - ok 5->5", "add Arrows Bram ok 5->5"],
    );
    // Four bows (Bulk 2) are more than anyone can carry at all: three go, one stays behind.
    assert.deepEqual(await turnIn(road.id, `A rack of bows. [inventory: action="add" item="Hunting bow" count="4"]`), [
      "add Hunting bow - ok 2->2",
      "add Hunting bow Bram ok 1->1",
      "add Hunting bow - too-heavy",
    ]);
    // Past what Bram can carry at all, the player cannot hand him more.
    const savedStacks = async () =>
      normalizeGameInventoryStacks(JSON.parse((await chats.getById(road.id))!.metadata as string).gameInventory);
    const bows = (await savedStacks()).find((stack) => stack.name === "Hunting bow" && !stack.holder)!;
    const coat = (await savedStacks()).find((stack) => stack.name === "Leather coat")!;
    assert.deepEqual(
      (await change(road.id, [{ op: "give", id: bows.id, to: "Bram", count: 1 }])).map((result) => result.reason),
      ["too-heavy"],
    );
    // Slots: the coat takes the body and one bow both hands (taken out of the pair into its own
    // stack), so the other bow finds no hand free.
    assert.deepEqual(
      (
        await change(road.id, [
          { op: "equip", id: coat.id },
          { op: "equip", id: bows.id },
        ])
      ).map((result) => (result.ok ? "ok" : result.reason)),
      ["ok", "ok"],
    );
    const spare = (await savedStacks()).find(
      (stack) => stack.name === "Hunting bow" && !stack.holder && !stack.equipped,
    )!;
    assert.equal(spare.quantity, 1);
    assert.deepEqual(
      (await change(road.id, [{ op: "equip", id: spare.id }])).map((result) => (result.ok ? "ok" : result.reason)),
      ["no-slot"],
    );
    // The next turn's prompt shows each character's load and slots, and what is worn.
    const prompt = async () => {
      reply = "The road is long.";
      await chats.createMessage({ chatId: road.id, role: "user", content: "We walk." });
      const response = await app.inject({
        method: "POST",
        url: "/api/generate/",
        payload: { chatId: road.id, streaming: true },
      });
      assert.equal(response.statusCode, 200, response.body);
      return prompts
        .at(-1)!
        .map((message) => message.content)
        .join("\n");
    };
    const text = await prompt();
    const at = text.indexOf("PARTY INVENTORY:");
    const block = text.slice(at, text.indexOf("\n\n", at));
    assert.match(
      block,
      /- Ada \(load 12 of 6, maximum 12, encumbered; Body 1 of 1, Hands 2 of 2; no coins\): Leather coat \(1 worn\) \[[^\]]*\]; Arrows ×5 \[[^\]]*\]; Hunting bow ×2 \(1 worn\)/,
    );
    assert.match(block, /- Bram \(load 12 of 9, maximum 12, encumbered; Body 0 of 1, Hands 0 of 2; no coins\): /);
    // Through the route too: with money in the game an empty purse is said, and so is anyone left out.
    assert.match(block, /\nParty members not listed carry nothing, coins included\.(\n|$)/);
    // And each sheet reads what its character wears (#6826): Guard is 6 + Wits, and Ada's coat adds 1.
    assert.match(text, /\nAda\nBRN \+0, WIT \+0, HRT \+0\nGrit maximum 6, Guard 7\n/);
    assert.match(text, /\nBram\nBRN \+3, WIT \+0, HRT \+0\nGrit maximum \d+, Guard 6\n/);
    // And a check reads it (#6832): the coat Ada wears costs her Sneak 1, and the saved record says so.
    reply = `Ada creeps past the guards. [skill_check: skill="Sneak" dc="8"]`;
    await chats.createMessage({ chatId: road.id, role: "user", content: "I sneak." });
    const sneaked = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: road.id, streaming: true },
    });
    assert.equal(sneaked.statusCode, 200, sneaked.body);
    const checked = (await chats.listMessages(road.id)).at(-1)!.content;
    assert.match(
      checked,
      // And 12 bulk carried is past the 10 at which the road slows anybody (#6846): a level off a
      // derived value, with nobody ticking a track.
      /\[skill_check: skill="Sneak" dc="8" rolls="\d+\|\d+"[^\]]* effects="-2" from="Bulk carried 10; Leather coat"\]/,
    );
    assert.match(text, /an add with who left out goes to someone who can carry it/);
    // A check the ruleset rolled with its own dice is saved as it rolled it: Bram's Scrap with his
    // Brawn of 3 and his name, never rolled a second time as if nobody's sheet were read.
    reply = `Bram heaves the cart free. [skill_check: skill="Scrap" dc="8" who="Bram"]`;
    await chats.createMessage({ chatId: road.id, role: "user", content: "Bram pushes." });
    const heaved = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: road.id, streaming: true },
    });
    assert.equal(heaved.statusCode, 200, heaved.body);
    assert.match(
      (await chats.listMessages(road.id)).at(-1)!.content,
      /\[skill_check: skill="Scrap" dc="8" rolls="\d+\|\d+" used="\d+" modifier="3" [^\]]*who="Bram"\]/,
    );
    assert.match(text, /\[inventory: action="equip\|unequip" item=/);

    // Gravewatch: binding up to the bearer's Nerve. Ada has Nerve 1, so the ring binds and the bell
    // cannot. The ring is cursed: the player cannot unbind it, give it or throw it away, and the Game
    // Master can end the curse in the story.
    const watch = await game("local/gravewatch-kit", gravewatch.version, [
      {
        name: "Ada",
        rulesetSheet: { v: 1, build: { abilities: { sinew: 1, nerve: 1, warmth: 1 }, fields: {}, lists: {} } },
      },
    ]);
    await change(watch.id, [
      { op: "add", name: "Widow's ring", count: 1 },
      { op: "add", name: "Dawn bell", count: 1 },
      { op: "add", name: "Grave spade", count: 1 },
    ]);
    const kit = normalizeGameInventoryStacks(
      JSON.parse((await chats.getById(watch.id))!.metadata as string).gameInventory,
    );
    const id = (name: string) => kit.find((stack) => stack.name === name)!.id;
    assert.deepEqual(
      (
        await change(watch.id, [
          { op: "bind", id: id("Widow's ring") },
          { op: "bind", id: id("Dawn bell") },
          { op: "bind", id: id("Grave spade") },
          { op: "unbind", id: id("Widow's ring") },
          { op: "give", id: id("Widow's ring"), to: "Bram" },
          { op: "set", id: id("Widow's ring"), quantity: 0 },
        ])
      ).map((result) => (result.ok ? "ok" : result.reason)),
      ["ok", "binding-full", "not-bindable", "cursed", "cursed", "cursed"],
    );
    assert.deepEqual(
      await turnIn(watch.id, `The priest lifts the curse. [inventory: action="unbind" item="Widow's ring"]`),
      ["unbind Widow's ring - ok 1->0"],
    );
    assert.deepEqual(await stacksOf(watch.id), ["Widow's ring 1 player", "Dawn bell 1 player", "Grave spade 1 player"]);

    // When no card has the player's name, the first card is read for the player, and that card's own
    // bag still reads it too: Bram (Brawn 3) takes all eight rations without strain.
    const firstOnly = await game("local/ember-carry", ember.version, [{ name: "Bram", rulesetSheet: sheet(3) }]);
    await change(firstOnly.id, [{ op: "add", name: "Road rations", count: 8, among: ["Bram", ""] }]);
    assert.deepEqual(await stacksOf(firstOnly.id), ["Road rations 7 Bram", "Road rations 1 Bram"]);
  }

  // ── Invented items (#6814): a turn invents, the game keeps it, the next prompt and session read it ──
  {
    const ember = JSON.parse(
      readFileSync(fileURLToPath(new URL("../../docs/examples/rulesets/ember-roads.json", import.meta.url)), "utf8"),
    ) as Record<string, any>;
    const pin = { id: "local/ember-carry", version: ember.version, packageId: null, options: {} };
    const connection = (await createConnectionsStorage(db).list())[0]!;
    const made = await chats.create({
      name: "Invented items",
      mode: "game",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(made);
    await chats.patchMetadata(made.id, { enableAgents: false, enableTools: false, gameRuleset: pin });
    const metaOf = async (chatId: string) => {
      const row = await chats.getById(chatId);
      return (typeof row!.metadata === "string" ? JSON.parse(row!.metadata) : row!.metadata) as Record<string, any>;
    };
    const turnIn = async (text: string, payload: Record<string, unknown> = {}) => {
      reply = text;
      if (!payload.regenerateMessageId) {
        await chats.createMessage({ chatId: made.id, role: "user", content: "I take what she offers." });
      }
      const response = await app.inject({
        method: "POST",
        url: "/api/generate/",
        payload: { chatId: made.id, streaming: true, ...payload },
      });
      assert.equal(response.statusCode, 200, response.body);
      return (await chats.listMessages(made.id)).at(-1)!;
    };

    const told = await turnIn(
      `The widow gives you the blade. [inventory: action="add" item="Mourning Edge" like="outfitter/hand-axe" rarity="storied" stats="guard=4, damage=1d10"]`,
    );
    assert.match(
      told.content,
      /\[inventory: action="add" item="Mourning Edge" count="1" result="ok" now="1" note="Guard is 3 instead of 4, the maximum at Storied\."\]/,
    );
    const kept = await metaOf(made.id);
    assert.deepEqual(kept.gameInventedItems, [
      {
        id: "mourning-edge",
        name: "Mourning Edge",
        item: {
          category: "weapon",
          rarity: "storied",
          tags: ["thrown"],
          stats: { bulk: 1, damage: "1d10", swing: "brawn", reach: "close", guard: 3 },
          slots: { hands: 1 },
          // Made like the axe, it is a weapon that reads its own damage stat: 1d10.
          attack: {
            budget: "act",
            toHit: { abilities: { stat: "swing" } },
            damage: { dice: { stat: "damage" }, abilities: { stat: "swing" }, type: "cut" },
            reach: 2,
            range: { normal: 10, long: 20 },
          },
        },
        notes: ["Guard is 3 instead of 4, the maximum at Storied."],
      },
    ]);
    assert.deepEqual(
      normalizeGameInventoryStacks(kept.gameInventory).map((stack) => [stack.name, stack.item, stack.quantity]),
      [["Mourning Edge", "invented:mourning-edge", 1]],
    );

    // Told again with another proposal: the telling starts from before the blade, so nobody holds it,
    // and the retelling's blade is an item of its own, since the first telling still holds the first.
    await turnIn(
      `The widow gives you the blade. [inventory: action="add" item="Mourning Edge" category="weapon" rarity="uncommon" stats="damage=2d6"]`,
      { regenerateMessageId: told.id },
    );
    const retold = await metaOf(made.id);
    assert.deepEqual(
      retold.gameInventedItems.map((item: { id: string; item: { rarity: string; stats: { damage: string } } }) => [
        item.id,
        item.item.rarity,
        item.item.stats.damage,
      ]),
      [
        ["mourning-edge", "storied", "1d10"],
        ["mourning-edge-2", "uncommon", "2d6"],
      ],
    );
    const stacksNow = async () =>
      normalizeGameInventoryStacks((await metaOf(made.id)).gameInventory).map((stack) => [stack.item, stack.quantity]);
    assert.deepEqual(await stacksNow(), [["invented:mourning-edge-2", 1]]);
    // Switched back to the first telling, the stacks hold the first blade, which is still itself; and
    // forward again.
    const showTelling = async (index: number) => {
      const response = await app.inject({
        method: "PUT",
        url: `/api/chats/${made.id}/messages/${told.id}/active-swipe`,
        payload: { index },
      });
      assert.equal(response.statusCode, 200, response.body);
    };
    await showTelling(0);
    assert.deepEqual(await stacksNow(), [["invented:mourning-edge", 1]]);
    assert.equal((await metaOf(made.id)).gameInventedItems[0].item.stats.damage, "1d10");
    await showTelling(1);
    assert.deepEqual(await stacksNow(), [["invented:mourning-edge-2", 1]]);

    // The next turn's prompt reads the invented item like one of the ruleset's own, and shows the
    // proposal form with the ruleset's caps.
    await turnIn("The road goes on.");
    const prompt = prompts
      .at(-1)!
      .map((message) => message.content)
      .join("\n");
    assert.match(prompt, /PLAYER INVENTORY \([^)]*\): Mourning Edge \[Weapon, Uncommon; Damage 2d6\]/);
    assert.match(prompt, /invent a new ruleset item inside the add tag/);
    assert.match(
      prompt,
      /Maximum for each rarity: common guard 1, worn or carried bonus 1; uncommon guard 2, worn or carried bonus 1; storied guard 3, worn or carried bonus 2\./,
    );

    // A new session keeps the invented items still held and drops the ones nobody holds.
    const gameId = "invented-items-sessions";
    const ended = await chats.create({
      name: "Invented items, Session 1",
      mode: "game",
      characterIds: [],
      groupId: gameId,
    });
    assert.ok(ended);
    await chats.patchMetadata(ended.id, {
      gameId,
      gameSessionStatus: "concluded",
      gameSessionNumber: 1,
      gameRuleset: pin,
      gameInventory: retold.gameInventory,
      gameInventedItems: [
        ...retold.gameInventedItems,
        { id: "lost-charm", name: "Lost Charm", item: { category: "gear", rarity: "common" } },
      ],
    });
    await chats.createMessage({ chatId: ended.id, role: "assistant", content: "The road ends here." });
    const carried = await app.inject({ method: "POST", url: "/api/game/session/start", payload: { gameId } });
    assert.equal(carried.statusCode, 200, carried.body);
    const next = await metaOf(carried.json().sessionChat.id);
    assert.deepEqual(
      next.gameInventedItems.map((item: { id: string }) => item.id),
      ["mourning-edge-2"],
    );
    assert.deepEqual(
      normalizeGameInventoryStacks(next.gameInventory).map((stack) => stack.item),
      ["invented:mourning-edge-2"],
    );
    // A game whose ruleset cannot be read any more keeps them as saved, by the same rule, and
    // anything that is not an invented item at all is dropped.
    const unread = await chats.create({
      name: "Invented items, no ruleset",
      mode: "game",
      characterIds: [],
      groupId: "invented-items-unread",
    });
    assert.ok(unread);
    await chats.patchMetadata(unread.id, {
      gameId: "invented-items-unread",
      gameSessionStatus: "concluded",
      gameSessionNumber: 1,
      gameInventory: retold.gameInventory,
      gameInventedItems: [
        ...retold.gameInventedItems,
        { id: "lost-charm", name: "Lost Charm", item: { category: "gear" } },
        "junk",
        { name: "No id" },
      ],
    });
    await chats.createMessage({ chatId: unread.id, role: "assistant", content: "The road ends here." });
    const unreadNext = await app.inject({
      method: "POST",
      url: "/api/game/session/start",
      payload: { gameId: "invented-items-unread" },
    });
    assert.equal(unreadNext.statusCode, 200, unreadNext.body);
    assert.deepEqual(
      (await metaOf(unreadNext.json().sessionChat.id)).gameInventedItems,
      [retold.gameInventedItems[1]],
      "kept as saved while held, the rest dropped",
    );
    assert.ok(CHAT_PRESET_EXCLUDED_METADATA_KEYS.includes("gameInventedItems"));
  }

  // ── The native switch (#6822): a ruleset without Game Mode's own items ──
  {
    const ember = JSON.parse(
      readFileSync(fileURLToPath(new URL("../../docs/examples/rulesets/ember-roads.json", import.meta.url)), "utf8"),
    ) as Record<string, any>;
    const closed = { ...ember, id: "ember-native" };
    closed.items = { ...ember.items, native: false };
    delete closed.items.carry;
    for (const family of closed.items.currencies ?? []) delete family.perWeight;
    await createGameRulesetsStorage(db).put({
      rulesetId: "local/ember-native",
      version: closed.version,
      sourceKind: "local",
      definition: JSON.stringify(closed),
    });
    const pin = { id: "local/ember-native", version: closed.version, packageId: null, options: {} };
    const connection = (await createConnectionsStorage(db).list())[0]!;
    const made = await chats.create({
      name: "No untyped items",
      mode: "game",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(made);
    await chats.patchMetadata(made.id, {
      enableAgents: false,
      enableTools: false,
      gameRuleset: pin,
      gameInventory: [{ id: "st-rope", name: "Rope", quantity: 1 }],
    });
    const stacksOf = async (chatId: string) => {
      const row = await chats.getById(chatId);
      const meta = typeof row!.metadata === "string" ? JSON.parse(row!.metadata) : row!.metadata;
      return normalizeGameInventoryStacks(meta.gameInventory).map(
        (stack) => `${stack.name}${stack.item ? ` <${stack.item}>` : ""} ${stack.quantity}`,
      );
    };

    // The Game Master: a new untyped name is refused; more of what is held, the ruleset's own items and
    // an item it invents all land.
    reply = `The pedlar's cart. [inventory: action="add" item="Lamp"] [inventory: action="add" item="Rope"] [inventory: action="add" item="Hand axe"] [inventory: action="add" item="Moon Charm" category="gear" rarity="common"]`;
    await chats.createMessage({ chatId: made.id, role: "user", content: "I look over the cart." });
    const turn = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: made.id, streaming: true },
    });
    assert.equal(turn.statusCode, 200, turn.body);
    assert.deepEqual(
      readResolvedInventoryTags((await chats.listMessages(made.id)).at(-1)!.content).map(
        (tag) => `${tag.item} ${tag.ok ? `ok ${tag.count}->${tag.now}` : tag.reason}`,
      ),
      ["Lamp not-ruleset-item", "Rope ok 1->2", "Hand axe ok 1->1", "Moon Charm ok 1->1"],
    );
    // The player's typed-in items still follow freeform, which keeps plain items.
    const typed = await app.inject({
      method: "POST",
      url: "/api/game/inventory",
      payload: { chatId: made.id, ops: [{ op: "add", name: "Candle", count: 1 }] },
    });
    assert.equal(typed.statusCode, 200, typed.body);
    assert.deepEqual(await stacksOf(made.id), [
      "Rope 2",
      "Hand axe <outfitter/hand-axe> 1",
      "Moon Charm <invented:moon-charm> 1",
      "Candle 1",
    ]);
    // And the next turn tells the Game Master so.
    reply = "The road goes on.";
    await chats.createMessage({ chatId: made.id, role: "user", content: "We walk on." });
    const next = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: made.id, streaming: true },
    });
    assert.equal(next.statusCode, 200, next.body);
    assert.match(
      prompts
        .at(-1)!
        .map((message) => message.content)
        .join("\n"),
      /This ruleset has no untyped items: an add must name one of its items or invent a new ruleset item as described below/,
    );

    // A new session brings back a plain item only the detailed inventory still names: the switch is
    // about what the Game Master adds, not about what the party carried.
    const gameId = "native-switch-sessions";
    const ended = await chats.create({
      name: "No untyped items, Session 1",
      mode: "game",
      characterIds: [],
      groupId: gameId,
    });
    assert.ok(ended);
    await chats.patchMetadata(ended.id, {
      gameId,
      gameSessionStatus: "concluded",
      gameSessionNumber: 1,
      gameRuleset: pin,
      gameInventory: [],
    });
    const last = await chats.createMessage({ chatId: ended.id, role: "assistant", content: "The road ends here." });
    await createGameStateStorage(db).create({
      chatId: ended.id,
      messageId: last.id,
      swipeIndex: 0,
      date: null,
      time: null,
      location: null,
      weather: null,
      temperature: null,
      presentCharacters: [],
      recentEvents: [],
      playerStats: {
        stats: [],
        attributes: null,
        skills: {},
        inventory: [{ name: "Old Map", description: "", quantity: 1, location: "on_person" }],
        activeQuests: [],
        status: "",
      } as never,
      personaStats: null,
    });
    const carried = await app.inject({ method: "POST", url: "/api/game/session/start", payload: { gameId } });
    assert.equal(carried.statusCode, 200, carried.body);
    assert.deepEqual(await stacksOf(carried.json().sessionChat.id), ["Old Map 1"]);
  }

  // ── Using an item (#6881): a turn's `use` heals from the turn's start and spends the item once ──
  {
    const ember = {
      ...(JSON.parse(
        readFileSync(fileURLToPath(new URL("../../docs/examples/rulesets/ember-roads.json", import.meta.url)), "utf8"),
      ) as Record<string, any>),
      id: "ember-use-turn",
    };
    await createGameRulesetsStorage(db).put({
      rulesetId: "local/ember-use-turn",
      version: ember.version,
      sourceKind: "local",
      definition: JSON.stringify(ember),
    });
    const connection = (await createConnectionsStorage(db).list())[0]!;
    const used = await chats.create({
      name: "Using",
      mode: "game",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(used);
    // With no persona the first card is the player's: Ada, down to no Grit.
    await chats.patchMetadata(used.id, {
      enableAgents: false,
      enableTools: false,
      gameRuleset: { id: "local/ember-use-turn", version: ember.version, packageId: null, options: {} },
      gameCharacterCards: [
        {
          name: "Ada",
          rulesetSheet: { v: 1, build: { abilities: { brawn: 0, wits: 0, heart: 0 }, fields: {}, lists: {} } },
        },
      ],
      gameInventory: [{ id: "st-poultice", name: "Poultice", quantity: 2, item: "outfitter/poultice" }],
    });
    const states = createGameStateStorage(db);
    const before = await chats.createMessage({ chatId: used.id, role: "assistant", content: "Ada is bleeding." });
    await states.create({
      chatId: used.id,
      messageId: before.id,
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
    });
    await states.updateLatest(used.id, { rulesetLive: { ada: { pools: { grit: { value: 0 } } } } });
    const gritOn = async (messageId: string, swipe: number) => {
      const row = await states.getByChatAndMessage(used.id, messageId, swipe);
      const live = row?.rulesetLive ? (JSON.parse(row.rulesetLive as string) as Record<string, any>) : {};
      return live.ada?.pools?.grit?.value as number | undefined;
    };
    const poultices = async () =>
      normalizeGameInventoryStacks(JSON.parse((await chats.getById(used.id))!.metadata as string).gameInventory).find(
        (stack) => stack.id === "st-poultice",
      )?.quantity;
    reply = `Ada presses a poultice to the cut. [inventory: action="use" item="Poultice"]`;
    await chats.createMessage({ chatId: used.id, role: "user", content: "I tend the wound." });
    const told = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: used.id, streaming: true },
    });
    assert.equal(told.statusCode, 200, told.body);
    const saved = (await chats.listMessages(used.id)).at(-1)!;
    const [answer] = readResolvedInventoryTags(saved.content);
    assert.deepEqual(answer && [answer.action, answer.ok, answer.count, answer.now], ["use", true, 1, 1]);
    assert.match(saved.content, /note="Ada uses Poultice: heals [2-5] \(Grit [2-5]\/\d+\)\. 1 left\."/);
    assert.equal(await poultices(), 1);
    const healed = await gritOn(saved.id, 0);
    assert.ok(healed !== undefined && healed >= 2 && healed <= 5, `the turn saved Ada healed, not ${healed}`);
    assert.match(told.body, /"type":"game_state_patch"[^\n]*"grit"/, "the client is told the sheet changed");
    // Told again, it starts from where the turn began: one poultice used, not two, and Ada healed from 0.
    await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: used.id, streaming: true, regenerateMessageId: saved.id },
    });
    assert.equal(await poultices(), 1);
    const retold = await gritOn(saved.id, 1);
    assert.ok(retold !== undefined && retold >= 2 && retold <= 5, `the retelling healed from 0, not ${retold}`);
  }

  // ── A rest (#6888): the Game Master's rest refills what the rested carry, once per turn ──
  {
    const grave = {
      ...(JSON.parse(
        readFileSync(fileURLToPath(new URL("../../docs/examples/rulesets/gravewatch.json", import.meta.url)), "utf8"),
      ) as Record<string, any>),
      id: "gravewatch-rest-turn",
    };
    // One charge back a rest, so a turn told twice would show two.
    const bellItem = grave.catalogs
      .find((catalog: { holds?: string }) => catalog.holds === "items")
      .entries.find((entry: { id: string }) => entry.id === "dawn-bell").item;
    bellItem.charges.recharge = { rests: ["vigil"], amount: { flat: 1 } };
    await createGameRulesetsStorage(db).put({
      rulesetId: "local/gravewatch-rest-turn",
      version: grave.version,
      sourceKind: "local",
      definition: JSON.stringify(grave),
    });
    const connection = (await createConnectionsStorage(db).list())[0]!;
    const rested = await chats.create({
      name: "Resting",
      mode: "game",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(rested);
    await chats.patchMetadata(rested.id, {
      enableAgents: false,
      enableTools: false,
      gameRuleset: { id: "local/gravewatch-rest-turn", version: grave.version, packageId: null, options: {} },
      gameCharacterCards: [{ name: "Ada" }],
      gameInventory: [
        {
          id: "st-bell",
          name: "Dawn bell",
          quantity: 1,
          item: "kit/dawn-bell",
          equipped: true,
          bound: true,
          charges: 0,
        },
      ],
    });
    const bellCharges = async () =>
      normalizeGameInventoryStacks(JSON.parse((await chats.getById(rested.id))!.metadata as string).gameInventory).find(
        (stack) => stack.id === "st-bell",
      )?.charges;
    reply = `The watch stands down at dawn. [sheet: who="Ada" op="rest" rest="vigil"]`;
    await chats.createMessage({ chatId: rested.id, role: "user", content: "We rest." });
    const told = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: rested.id, streaming: true },
    });
    assert.equal(told.statusCode, 200, told.body);
    assert.equal(await bellCharges(), 1, "one charge back");
    const saved = (await chats.listMessages(rested.id)).at(-1)!;
    // Told again, it starts from where the turn began: still one, not two.
    await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: rested.id, streaming: true, regenerateMessageId: saved.id },
    });
    assert.equal(await bellCharges(), 1, "a retelling recharges once");
    // And the next turn's prompt shows the Game Master what the bell has left.
    reply = "Morning.";
    await chats.createMessage({ chatId: rested.id, role: "user", content: "We go on." });
    await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: rested.id, streaming: true } });
    assert.match(JSON.stringify(prompts.at(-1)), /Dawn bell \(1 worn, 1 bound, 1 of 3 charges left\)/);
  }

  // ── Loot (#6894): the Game Master's [loot:] rolls a table into the bags, once per telling ──
  {
    const grave = {
      ...(JSON.parse(
        readFileSync(fileURLToPath(new URL("../../docs/examples/rulesets/gravewatch.json", import.meta.url)), "utf8"),
      ) as Record<string, any>),
      id: "gravewatch-loot-turn",
    };
    const kit = grave.catalogs.find((catalog: { id: string }) => catalog.id === "kit");
    const tonic = kit.entries.find((entry: { id: string }) => entry.id === "warming-tonic").item;
    grave.sheet.advancement = { fields: ["lantern"] };
    kit.entries.push({
      id: "hot-coal",
      label: "Hot coal",
      item: { category: tonic.category, touchHarms: [{ flat: 1, type: "burning" }] },
    });
    tonic.stack = 1;
    delete tonic.use.consumes;
    tonic.use.charges = 1;
    tonic.charges = { max: 100, rolled: "1d100" };
    await createGameRulesetsStorage(db).put({
      rulesetId: "local/gravewatch-loot-turn",
      version: grave.version,
      sourceKind: "local",
      definition: JSON.stringify(grave),
    });
    const connection = (await createConnectionsStorage(db).list())[0]!;
    const looting = await chats.create({
      name: "Looting",
      mode: "game",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(looting);
    await chats.patchMetadata(looting.id, {
      enableAgents: false,
      enableTools: false,
      gameRuleset: { id: "local/gravewatch-loot-turn", version: grave.version, packageId: null, options: {} },
      gameCharacterCards: [{ name: "Ada" }],
      gameInventory: [],
    });
    const held = async () =>
      normalizeGameInventoryStacks(JSON.parse((await chats.getById(looting.id))!.metadata as string).gameInventory);
    /** How many the saved reply says it added: what the bags must hold. */
    const said = async () => {
      const last = (await chats.listMessages(looting.id)).at(-1)!;
      const text = typeof last.content === "string" ? last.content : "";
      assert.doesNotMatch(text, /\[loot:/, "every drop answered as an add");
      return [...text.matchAll(/\[inventory: action="add"[^\]]*count="(\d+)" result="ok"/g)].reduce(
        (sum, match) => sum + Number(match[1]),
        0,
      );
    };
    const total = (stacks: Awaited<ReturnType<typeof held>>) => stacks.reduce((sum, stack) => sum + stack.quantity, 0);
    reply = `The wight falls apart. [loot: table="grave_goods"]`;
    await chats.createMessage({ chatId: looting.id, role: "user", content: "We search it." });
    const told = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: looting.id, streaming: true },
    });
    assert.equal(told.statusCode, 200, told.body);
    assert.match(
      JSON.stringify(prompts.at(-1)),
      /\[loot: table=\\"id\\" who=\\"Name\\"\].*grave_goods \(Grave goods\)/,
    );
    const first = await said();
    assert.ok(first >= 1, "the table dropped something");
    assert.equal(total(await held()), first, "the bags hold what the saved reply says");
    assert.ok(
      (await held()).every((stack) => stack.item?.startsWith("kit/") || stack.item?.startsWith("coin:")),
      "the ruleset's own items and coins",
    );
    // Told again, it starts from where the turn began: only the new telling's drop is held.
    const saved = (await chats.listMessages(looting.id)).at(-1)!;
    await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: looting.id, streaming: true, regenerateMessageId: saved.id },
    });
    assert.equal(total(await held()), await said(), "a retelling drops its own loot, not both");

    // Acquire and use a charged item in the same reply. Both readings must give the stack the
    // same starting roll, including when a room saves the reply and the bag together.
    const { createGenerationEventSink } = await import("../../packages/server/src/routes/generate/sse.js");
    const { rulesetChargesStart } = await import("../../packages/shared/src/index.js");
    const claim = { roomId: "room_loot", epoch: "epoch_loot", operationId: "claim_loot" };
    const room = {
      version: 1,
      role: "host",
      status: "active",
      roomId: claim.roomId,
      epoch: claim.epoch,
      generationOperationId: claim.operationId,
      participants: [{ id: "host_loot", displayName: "Ada", persona: { name: "Ada", description: "" }, isHost: true }],
    };
    reply = 'A bottle. [inventory: action="add" item="Warming tonic"] [inventory: action="use" item="Warming tonic"]';
    for (const shared of [false, true]) {
      await chats.patchMetadata(looting.id, { gameInventory: [], ...(shared ? { multiplayer: room } : {}) });
      await chats.createMessage({ chatId: looting.id, role: "user", content: "I take a sip." });
      const errors: unknown[] = [];
      const sink = createGenerationEventSink({
        onEvent: (event) => {
          if (event.type === "error") errors.push(event.data);
        },
        onFinish: (result) => {
          if (result.statusCode >= 400) errors.push(result.body);
        },
      });
      await generate!({ chatId: looting.id, streaming: true }, sink, shared ? claim : undefined);
      assert.deepEqual(errors, [], shared ? "shared loot turn" : "solo loot turn");
      const last = (await chats.listMessages(looting.id)).at(-1)!;
      const [bottle] = await held();
      assert.equal(bottle?.item, "kit/warming-tonic", String(last.content));
      const left = rulesetChargesStart(tonic.charges, 100, bottle!.id) - 1;
      assert.equal(bottle!.charges, left, String(last.content));
      assert.ok(last.content.includes(`${left} of 100 charges left`), String(last.content));
    }

    // Edit the field after the model's proposed build has priced the item use,
    // but before the room can commit that build, its reply and the changed bag.
    const { createRulesetSheetEnvelope } = await import("../../packages/shared/src/index.js");
    const competing = createRulesetSheetEnvelope(grave);
    competing.build.fields.lantern = 1;
    const contested = (await chats.create({
      name: "Contested advancement",
      mode: "game",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    }))!;
    await chats.patchMetadata(contested.id, {
      enableAgents: false,
      enableTools: false,
      multiplayer: room,
      gameRuleset: { id: "local/gravewatch-loot-turn", version: grave.version, packageId: null, options: {} },
      gameCharacterCards: [{ name: "Ada" }],
      gameInventory: [],
    });
    const tracker = createGameStateStorage(db);
    const previousTurn = await chats.createMessage({
      chatId: contested.id,
      role: "assistant",
      content: "You reach the threshold.",
    });
    await tracker.updateByMessage(previousTurn.id, 0, contested.id, { time: "10:00" });
    await chats.createMessage({ chatId: contested.id, role: "user", content: "Use the oil and take a sip." });
    reply = '[sheet: op="advance" who="Ada" field="lantern" by="1"] ' + reply;
    let edit: Promise<unknown> | undefined;
    const failures: unknown[] = [];
    await generate!(
      { chatId: contested.id, streaming: true },
      createGenerationEventSink({
        onEvent: (event) => {
          if (event.type === "content_replace" && !edit) {
            edit = chats.patchMetadata(contested.id, {
              gameCharacterCards: [{ name: "Ada", rulesetSheet: competing }],
            });
          }
          if (event.type === "error") failures.push(event.data);
        },
        onFinish: (result) => {
          if (result.statusCode >= 400) failures.push(result.body);
        },
      }),
      claim,
    );
    assert.ok(edit, JSON.stringify(failures));
    await edit;
    const kept = JSON.parse((await chats.getById(contested.id))!.metadata!);
    assert.equal(kept.gameCharacterCards[0].rulesetSheet.build.fields.lantern, 1);
    assert.deepEqual(kept.gameInventory, [], "rejected advancement cannot grant or consume a tonic");
    assert.ok(!kept.multiplayerGamePending);
    assert.equal((await chats.listMessages(contested.id)).length, 2, "the refused GM reply rolls back too");
    assert.match(JSON.stringify(failures), /conflicts with an edited/);

    // Retry without an item. A crash at the first recoverable reply must not refund
    // Resolve that the GM says Ada already spent.
    reply = 'Ada holds her ground. [sheet: who="Ada" op="spend" pool="resolve" amount="1"]';
    const transaction = db.transaction;
    const lock = worldTrackerLockKey("time");
    duringGeneration = async () => {
      const prior = (await tracker.getByChatAndMessage(contested.id, previousTurn.id))!;
      await tracker._applyUpdate(prior, { fieldLocks: { [lock]: true } });
    };
    let resolveAtCommit: number | null | undefined;
    const patches: unknown[] = [];
    db.transaction = (operation) =>
      transaction(async (tx) => {
        const result = await operation(tx);
        const pending = JSON.parse(
          (await createChatsStorage(tx).getById(contested.id))!.metadata,
        ).multiplayerGamePending;
        if (pending && resolveAtCommit === undefined) {
          const row = await createGameStateStorage(tx).getByChatAndMessage(contested.id, pending.messageId, 0);
          resolveAtCommit = row?.rulesetLive ? (JSON.parse(row.rulesetLive).ada?.pools?.resolve?.value ?? null) : null;
        }
        return result;
      });
    try {
      await generate!(
        { chatId: contested.id, streaming: true },
        createGenerationEventSink({
          onEvent: (event) => {
            if (event.type === "game_state_patch") patches.push(event.data);
          },
          onFinish: (result) => assert.equal(result.statusCode, 200),
        }),
        claim,
      );
    } finally {
      db.transaction = transaction;
    }
    duringGeneration = undefined;
    const spent = (await chats.listMessages(contested.id)).at(-1)!;
    const spentRow = await tracker.getByChatAndMessage(contested.id, spent.id);
    assert.equal(JSON.parse(spentRow!.fieldLocks!)[lock], true, "the spending snapshot inherits the new time lock");
    assert.match(spent.content, /op="spend".*result="ok" now="3\/4"/);
    assert.equal(resolveAtCommit, 3, "the spent pool must commit with its reply");
    assert.equal(patches.length, 1, "the sheet update is published once");

    // A reply without a tracker tool or sheet change can still clone the detailed inventory.
    // The host locks time after the prompt is built. Both that lock and the spent die must
    // survive an interruption as soon as the GM reply becomes recoverable.
    const { createGameDicePoolsStorage } =
      await import("../../packages/server/src/services/storage/game-dice-pools.storage.js");
    const sneak = (await chats.create({
      name: "Guard",
      mode: "game",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    }))!;
    const { createAgentsStorage } = await import("../../packages/server/src/services/storage/agents.storage.js");
    await createAgentsStorage(db).create({
      type: "world-state",
      name: "World State",
      phase: "post_processing",
      connectionId: connection.id,
      promptTemplate: "GUARD_WORLD_TRACKER Return JSON.",
      settings: { resultType: "game_state_update", customCapabilities: { edit_trackers: true } },
    });
    await chats.patchMetadata(sneak.id, {
      multiplayer: room,
      enableAgents: true,
      activeAgentIds: ["world-state"],
      enableTools: false,
      gameOneRequestDice: true,
      gameDicePoolMode: true,
    });
    const guard = await chats.createMessage({
      chatId: sneak.id,
      role: "assistant",
      content: "A guard blocks your path.",
    });
    await tracker.updateByMessage(guard.id, 0, sneak.id, { time: "11:00", playerStats: { inventory: [] } as never });
    await chats.createMessage({ chatId: sneak.id, role: "user", content: "Pick up the key and sneak past the guard." });
    reply =
      'You take the key. [inventory: action="add" item="Key"] You count the sentries. [dice: 1d6 = 4 (4) pool="d6:1"] You slip past the guard. [skill_check: skill="Stealth" dc="15" mode="normal" dice="1d20" pool="d20:1"]';
    duringGeneration = async () => {
      if (JSON.stringify(prompts.at(-1)).includes("GUARD_WORLD_TRACKER")) {
        reply = JSON.stringify({ time: "16:00", weather: "Rain" });
        return;
      }
      const prior = (await tracker.getByChatAndMessage(sneak.id, guard.id))!;
      await tracker._applyUpdate(prior, { fieldLocks: { [lock]: true } });
    };
    const { gameDicePools } = await import("../../packages/server/src/db/schema/index.js");
    const { createGameDicePool, serializeGameDicePool } = await import("../../packages/shared/dist/index.js");
    await createGameDicePoolsStorage(db).save({
      chatId: sneak.id,
      messageId: guard.id,
      swipeIndex: 0,
      pool: serializeGameDicePool(createGameDicePool(() => 4)),
      consumed: "[]",
    });
    let slotAtCommit: unknown;
    const rollHistory: unknown[] = [];
    let failedOnce = false;
    let observing = false;
    db.transaction = (operation) =>
      transaction(async (tx) => {
        if (observing) return operation(tx);
        observing = true;
        const insert = tx.insert;
        tx.insert = ((table: Parameters<typeof tx.insert>[0]) => {
          if (table === gameDicePools && !failedOnce) {
            failedOnce = true;
            throw new Error("Transient dice pool write failure");
          }
          return insert.call(tx, table);
        }) as typeof tx.insert;
        try {
          const result = await operation(tx);
          const store = createChatsStorage(tx);
          const first = (await store.listMessages(sneak.id)).find(
            (message) => message.role === "assistant" && message.id !== guard.id,
          );
          if (first && slotAtCommit === undefined) {
            const savedPool = await createGameDicePoolsStorage(tx).getForTurn(sneak.id, first.id, 0);
            slotAtCommit = savedPool
              ? JSON.parse(savedPool.consumed).map((die: { size: string; slot: number }) => [die.size, die.slot])
              : null;
            for (const row of [first, (await store.getSwipes(first.id))[0]]) {
              const extra = JSON.parse(row?.extra ?? "{}");
              rollHistory.push([
                extra.diceRollResults?.[0]?.notation,
                extra.diceRollResults?.[0]?.total,
                extra.gameDiceTurn?.poolSlots?.length,
              ]);
            }
          }
          return result;
        } finally {
          tx.insert = insert;
          observing = false;
        }
      });
    try {
      await generate!(
        { chatId: sneak.id, streaming: true },
        createGenerationEventSink({ onFinish: (r) => assert.equal(r.statusCode, 200) }),
        claim,
      );
    } finally {
      db.transaction = transaction;
      duringGeneration = undefined;
    }
    const picked = (await chats.listMessages(sneak.id)).at(-1)!;
    assert.ok(failedOnce);
    assert.deepEqual(
      slotAtCommit,
      [
        ["d20", 0],
        ["d6", 0],
      ],
      picked.content,
    );
    assert.deepEqual(
      rollHistory,
      [
        ["1d6", 4, 2],
        ["1d6", 4, 2],
      ],
      "both the reply and swipe preserve the dice at the first commit",
    );
    const withKey = (await tracker.getByChatAndMessage(sneak.id, picked.id))!;
    assert.equal(JSON.parse(withKey.fieldLocks!)[lock], true, "detailed inventory inherits a newly locked field");
    assert.equal(JSON.parse(withKey.playerStats!).inventory[0]?.name, "Key", picked.content);
    assert.equal(withKey.weather, "Rain", "World State ran after the key was granted");
    assert.equal(withKey.time, "11:00", "World State respects Time locked while the GM was answering");

    // A guest takes a harmful item and spends Resolve in the same reply.
    const arrival = (await chats.create({
      name: "Crossing",
      mode: "game",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    }))!;
    const { parseWorldKit, WORLD_STARTER_KITS, checkWorldBrief, WORLD_GENERATOR_VERSION } =
      await import("../../packages/shared/src/index.js");
    const worldKit = parseWorldKit(WORLD_STARTER_KITS.find((entry) => entry.id === "high_fantasy")!);
    assert.ok(worldKit.ok);
    const brief = checkWorldBrief(worldKit.kit, { briefVersion: 1, premise: "The river provinces quarrel." });
    assert.ok(brief.ok);
    await chats.patchMetadata(arrival.id, {
      enableAgents: false,
      enableTools: false,
      multiplayer: {
        ...room,
        participants: [
          ...room.participants,
          { id: "guest_loot", displayName: "Bram", persona: { name: "Bram", description: "" }, isHost: false },
        ],
      },
      gameRuleset: { id: "local/gravewatch-loot-turn", version: grave.version, packageId: null, options: {} },
      gameCharacterCards: [{ name: "Ada" }, { name: "Bram" }],
      gameWorldKit: worldKit.kit,
      gameTime: { day: 3, hour: 8, minute: 5 },
      gameWorld: { seed: 7, generatorVersion: WORLD_GENERATOR_VERSION, grounding: "expand", brief: brief.brief },
      gameInventory: [{ id: "old", name: "Fading lamp", quantity: 1, vanishesIn: 60 }],
    });
    await chats.createMessage({ chatId: arrival.id, role: "user", content: "We travel for a day." });
    reply =
      'A day passes. [world: days="1"] [sheet: who="Bram" op="spend" pool="resolve" amount="1"] [inventory: action="add" item="Hot coal" who="Bram" lasts="1 hour"]';
    let firstArrival: unknown;
    db.transaction = (operation) =>
      transaction(async (tx) => {
        const result = await operation(tx);
        const meta = JSON.parse((await createChatsStorage(tx).getById(arrival.id))!.metadata);
        if (meta.multiplayerGamePending && !firstArrival) {
          firstArrival = [meta.gameTime, meta.gameInventory.map((item: { name: string }) => item.name)];
        }
        return result;
      });
    try {
      await generate!(
        { chatId: arrival.id, streaming: true },
        createGenerationEventSink({ onFinish: (r) => assert.equal(r.statusCode, 200) }),
        claim,
      );
    } finally {
      db.transaction = transaction;
    }
    assert.deepEqual(
      firstArrival,
      [{ day: 4, hour: 8, minute: 5 }, ["Hot coal"]],
      "the new day and bag first commit together",
    );
    const replyOnArrival = (await chats.listMessages(arrival.id)).at(-1)!;
    const finalBag = JSON.parse((await chats.getById(arrival.id))!.metadata).gameInventory;
    assert.deepEqual(
      finalBag.map((item: any) => [item.name, item.holder, item.vanishesIn]),
      [["Hot coal", "Bram", 60]],
      replyOnArrival.content,
    );
    const onArrival = await createGameStateStorage(db).getByChatAndMessage(arrival.id, replyOnArrival.id);
    assert.equal(onArrival!.time, "Day 4, 08:05 (morning)");
    const bram = JSON.parse(onArrival!.rulesetLive!).bram;
    assert.equal(bram.pools.resolve.value, 3, replyOnArrival.content);
    assert.deepEqual(bram.wounds.harm.marks.filter(Boolean), ["knock"], replyOnArrival.content);
    await chats.patchMetadata(arrival.id, { multiplayerGamePending: null });
    await chats.createMessage({ chatId: arrival.id, role: "user", content: "I take another coal." });
    reply =
      'A fresh coal. [inventory: action="remove" item="Hot coal" who="Bram" count="1"] [inventory: action="add" item="Hot coal" who="Bram" count="1" lasts="1 hour"]';
    await generate!(
      { chatId: arrival.id, streaming: true },
      createGenerationEventSink({ onFinish: (r) => assert.equal(r.statusCode, 200) }),
      claim,
    );
    const replacement = (await chats.listMessages(arrival.id)).at(-1)!;
    assert.equal((replacement.content.match(/result="ok"/g) ?? []).length, 2, replacement.content);
    const next = await tracker.getByChatAndMessage(arrival.id, replacement.id);
    assert.equal(
      JSON.parse(next!.rulesetLive!).bram.wounds.harm.marks.filter(Boolean).length,
      2,
      "handling the replacement burns Bram again",
    );
    await chats.patchMetadata(arrival.id, { multiplayerGamePending: null });
    await chats.createMessage({ chatId: arrival.id, role: "user", content: "We travel on." });
    reply = 'Another day passes. [world: days="1"]';
    await generate!(
      { chatId: arrival.id, streaming: true },
      createGenerationEventSink({ onFinish: (r) => assert.equal(r.statusCode, 200) }),
      claim,
    );
    const later = JSON.parse((await chats.getById(arrival.id))!.metadata);
    assert.equal(later.gameTime.day, 5);
    assert.deepEqual(later.gameInventory, [], "a day without awards also ages the bag");
  }

  // ── Money (#6901): the Game Master pays and earns in the ruleset's coins, the layers' coins only ──
  {
    const grave = {
      ...(JSON.parse(
        readFileSync(fileURLToPath(new URL("../../docs/examples/rulesets/gravewatch.json", import.meta.url)), "utf8"),
      ) as Record<string, any>),
      id: "gravewatch-money-turn",
    };
    await createGameRulesetsStorage(db).put({
      rulesetId: "local/gravewatch-money-turn",
      version: grave.version,
      sourceKind: "local",
      definition: JSON.stringify(grave),
    });
    const connection = (await createConnectionsStorage(db).list())[0]!;
    const market = await chats.create({
      name: "Market",
      mode: "game",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(market);
    // The long night is on, so crowns are out of the coin.
    await chats.patchMetadata(market.id, {
      enableAgents: false,
      enableTools: false,
      gameRuleset: {
        id: "local/gravewatch-money-turn",
        version: grave.version,
        packageId: null,
        options: { "layer.long_night": true },
      },
      gameCharacterCards: [{ name: "Ada" }],
      gameInventory: [
        { id: "s1", name: "shillings", item: "coin:shilling", quantity: 2 },
        { id: "s2", name: "pennies", item: "coin:penny", quantity: 30 },
        { id: "s3", name: "Watch pistol", item: "kit/watch-pistol", quantity: 1 },
      ],
    });
    const held = async () =>
      normalizeGameInventoryStacks(JSON.parse((await chats.getById(market.id))!.metadata as string).gameInventory).map(
        (stack) => [stack.name, stack.quantity],
      );
    reply = `She counts it out. [inventory: action="pay" amount="30 pennies"] [inventory: action="earn" amount="5 pennies"]`;
    await chats.createMessage({ chatId: market.id, role: "user", content: "I pay the ferryman." });
    const told = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: market.id, streaming: true },
    });
    assert.equal(told.statusCode, 200, told.body);
    const prompt = JSON.stringify(prompts.at(-1));
    assert.match(
      prompt,
      /PLAYER INVENTORY \([^)]*; Coin worth 54 pennies\): shillings ×2 \[Coin\]; pennies ×30 \[Coin\]/,
      "the purse's worth beside the bag, and each coin as an item of its family",
    );
    assert.match(prompt, /Watch pistol \[[^\]]*costs 15 shillings/, "a price in crowns, in the coins left");
    assert.match(prompt, /amount=\\"5 shillings\\".*\(Coin: shillings, pennies\)/, "taught the coins left");
    assert.doesNotMatch(prompt, /crowns/);
    const saved = (await chats.listMessages(market.id)).at(-1)!;
    assert.match(
      String(saved.content),
      /\[inventory: action="pay" item="pennies" count="30" result="ok" now="24" note="Paid with shillings ×2 and pennies ×6\."\]/,
      "the largest coins first",
    );
    assert.deepEqual(await held(), [
      ["pennies", 29],
      ["Watch pistol", 1],
    ]);
    // Told again, it pays from where the turn began, once.
    const retold = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: market.id, streaming: true, regenerateMessageId: saved.id },
    });
    assert.equal(retold.statusCode, 200, retold.body);
    assert.match(
      String((await chats.listMessages(market.id)).at(-1)!.content),
      /\[inventory: action="pay" item="pennies" count="30" result="ok"/,
      "the retelling paid again",
    );
    assert.deepEqual(await held(), [
      ["pennies", 29],
      ["Watch pistol", 1],
    ]);
  }

  console.info("game inventory turn regressions passed.");
} finally {
  ClaudeSubscriptionProvider.prototype.chat = originalChat;
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
