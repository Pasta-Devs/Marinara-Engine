import assert from "node:assert/strict";
import { cpSync } from "node:fs";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { GenerationRunner } from "../../../packages/server/src/services/generation/run-generation.js";
import type { RoomGameRuntime } from "../../../packages/server/src/services/multiplayer/game-runtime.js";
import type {
  GameInventoryItemRules,
  GameInventoryStack,
  MultiplayerAction,
} from "../../../packages/shared/src/index.js";

const sandbox = makeTempStore("multiplayer-game");
const dir = sandbox.dir;
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { gameRoutes } = await import("../../../packages/server/src/routes/game.routes.js");
const { parseRoomGameConfig } = await import("../../../packages/server/src/services/multiplayer/game-runtime.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { gameInventoryRoutes } = await import("../../../packages/server/src/routes/game-inventory.routes.js");
const { createChatsStorage, withChatMetadataPatchQueue } =
  await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { resolveRoomGenerationPolicy, runWithRoomGeneration } =
  await import("../../../packages/server/src/services/multiplayer/generation-policy.js");
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
let runner: GenerationRunner | undefined;
let runtime: RoomGameRuntime | undefined;
await app.register(chatsRoutes, { prefix: "/api/chats" });
await app.register(gameInventoryRoutes, { prefix: "/api/game/inventory" });
await app.register(generateRoutes, {
  prefix: "/api/generate",
  onRunnerReady: (value) => {
    runner = value;
  },
});
await app.register(gameRoutes, {
  prefix: "/api/game",
  onRoomRuntimeReady: (value) => {
    runtime = value;
  },
});
const prompts: string[] = [];
let blockSetup: Promise<void> | undefined;
let setupEntered: (() => void) | undefined;
const provider = await startFakeProvider(async (_req, res, text) => {
  const input = JSON.parse(text);
  prompts.push(text);
  const setup = !input.stream;
  if (setup) {
    setupEntered?.();
    await blockSetup;
  }
  const content = setup
    ? JSON.stringify({
        storyArc: "Discover the harbor.",
        worldOverview: "A harbor town.",
        plotTwists: ["A sealed letter."],
        startingNpcs: [{ name: "Harbormaster", reputation: 0 }],
        characterCards: [{ name: "Reviewed Host" }, { name: "Rowan" }, { name: "Rówan" }],
        blueprint: {
          hudWidgets: [{ id: "keys", label: "Keys", type: "counter", position: "hud_left", config: { count: 0 } }],
        },
      })
    : [
        "[Narrator][main]The harbor opens before both travellers.",
        '[mrpg_join: character="Rowan" level="7" sister="hexer" stats="luck+4"]',
        '[mrpg_join: character="Reviewed Host" level="8"]',
        '[mrpg_join: character="Rowan" level="9" stats="luck+6"]',
        "[reputation: Harbormaster, helped]",
        '[inventory: action="add" item="Rope" who="Rowan"]',
        "[state: dialogue]",
        "[widget: keys, count: 1]",
        "[choices: Ask about the letter | Visit the docks]",
      ].join("\n");
  res.writeHead(200, { "content-type": input.stream ? "text/event-stream" : "application/json" });
  if (input.stream)
    res.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  else
    res.end(
      JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
    );
});
try {
  await app.ready();
  assert.ok(runner && runtime);
  const connection = await createConnectionsStorage(db).create({
    name: "Room Game fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 16384,
    maxTokensOverride: 2048,
  });
  const presets = createPromptsStorage(db);
  const preset = await presets.create({ name: "Game fixture", parameters: { maxTokens: 2048 }, wrapFormat: "xml" });
  assert.ok(preset);
  await presets.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  const chats = createChatsStorage(db);
  const claim = { roomId: "room_fixture", epoch: "epoch_fixture", operationId: "operation_fixture" };
  const room = {
    version: 1,
    role: "host",
    roomId: claim.roomId,
    epoch: claim.epoch,
    status: "active",
    generationOperationId: claim.operationId,
    participants: [
      {
        id: "host_fixture",
        displayName: "Mari",
        persona: { name: "Reviewed Host", description: "Verbatim <host> & {{user}}." },
        isHost: true,
      },
      {
        id: "guest_fixture",
        displayName: "Alex",
        persona: { name: "Rowan", description: "A traveller.", classic: { tree: "marksman" } },
        isHost: false,
      },
    ],
    characters: [],
  };
  const config = parseRoomGameConfig({
    genre: "fantasy",
    setting: "A harbor",
    tone: "adventure",
    difficulty: "normal",
    playerGoals: "Find the letter",
    gmMode: "standalone",
    rating: "sfw",
    partyCharacterIds: [],
    enableAgents: false,
  });
  assert.throws(() => parseRoomGameConfig({ ...config, gameExperienceId: "fixture.experience" }));
  // A room's new game plays MRPG, never Legacy, whatever the host's client sends.
  assert.equal(config.marinaraClasses, true);
  assert.equal(parseRoomGameConfig({ ...config, marinaraClasses: false }).marinaraClasses, true);
  // Overworld games locked (MARINARA_OVERWORLD_GAMES off): a room game with a setting kit is refused.
  const overworldBefore = process.env.MARINARA_OVERWORLD_GAMES;
  delete process.env.MARINARA_OVERWORLD_GAMES;
  try {
    assert.throws(() => parseRoomGameConfig({ ...config, worldKit: { id: "any" } }), /Overworld games/);
  } finally {
    process.env.MARINARA_OVERWORLD_GAMES = overworldBefore ?? "true";
  }
  // A room game that chooses the Overworld RPG needs its kit and world; a Classic one is made without them.
  assert.throws(() => parseRoomGameConfig({ ...config, gameStyle: "overworld" }), /needs a setting kit and a world/);
  assert.equal(parseRoomGameConfig({ ...config, gameStyle: "classic" }).gameStyle, "classic");
  const chat = await chats.create({
    name: "Room Game",
    mode: "game",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert.ok(chat);
  await chats.patchMetadata(chat.id, { multiplayer: room, automaticSummaryEnabled: false, unrelated: "keep" });
  const setupStarted = new Promise<void>((done) => {
    setupEntered = done;
  });
  let finishSetup: (() => void) | undefined;
  blockSetup = new Promise<void>((done) => {
    finishSetup = done;
  });
  // Snapshot the first commit that survives a crash after the GM reply. A later
  // inventory write cannot repair this snapshot once the process has stopped.
  let atReplyCommit: GameInventoryStack[] | undefined;
  const transaction = db.transaction;
  db.transaction = (operation) =>
    transaction(async (tx) => {
      const result = await operation(tx);
      if (!atReplyCommit) {
        const store = createChatsStorage(tx);
        const intro = (await store.listMessages(chat.id)).find((message) => message.role === "assistant");
        if (intro) {
          const saved = JSON.parse((await store.getById(chat.id))!.metadata);
          atReplyCommit = saved.gameInventory ?? [];
          assert.equal(
            saved.multiplayerGamePending?.messageId,
            intro.id,
            "the first reply commit includes its recovery record",
          );
        }
      }
      return result;
    });
  const starting = runtime.runGameStart({ chatId: chat.id, config }, claim, runner);
  await setupStarted;
  await chats.patchMetadata(chat.id, { unrelated: "changed during setup", concurrentMarker: "retained" });
  finishSetup!();
  try {
    await starting;
  } finally {
    db.transaction = transaction;
  }
  blockSetup = undefined;
  setupEntered = undefined;
  assert.equal(prompts.length, 2, "one setup and one intro use the existing pipelines");
  assert.ok(
    prompts.every((prompt) => prompt.includes("Reviewed Host") && prompt.includes("Rowan")),
    "both Game prompts retain all approved humans",
  );
  assert.ok(prompts[0]!.includes("Verbatim <host> & {{user}}."));
  const meta = () => chats.getById(chat.id).then((row) => JSON.parse(row!.metadata));
  const ropes = (items: GameInventoryStack[] = []) =>
    items.filter((s) => s.name === "Rope" && s.holder === "Rowan").reduce((n, s) => n + s.quantity, 0);
  assert.equal(ropes((await meta()).gameInventory), 1, "finishing the turn gives exactly one rope");
  assert.equal(ropes(atReplyCommit), 1, "the guest already owns the rope when the GM reply commits");
  assert.equal((await meta()).gameSessionStatus, "active");
  assert.equal((await meta()).gameSetupConfig.combatDirector, true, "room fights always use the shared director");
  assert.equal((await meta()).gameActiveState, "dialogue");
  assert.ok(
    prompts[0]!.includes("Allowed characterCards names: Reviewed Host, Rowan"),
    "the setup card scope includes human players",
  );
  const openingCards = (await meta()).gameCharacterCards as Array<Record<string, any>>;
  assert.equal(openingCards.length, 2, "duplicate setup rows cannot strand the room at ready");
  assert.equal((await meta()).gameWidgetState[0]?.config.count, 1, "the first turn updates a generated widget");
  const guestCard = openingCards.find((card) => card.multiplayerParticipantId === "guest_fixture");
  assert.ok(guestCard);
  assert.equal(guestCard.marinara?.level, 1, "the guest starts at level one without opening the host Game screen");
  assert.equal(guestCard.marinara.primary, "marksman", "the player chooses their starting tree");
  assert.equal(guestCard.temperament, "cruel", "the GM chooses the guest's sister tree");
  assert.deepEqual(guestCard.marinara.statBonus, { luck: 4 }, "a duplicate tag cannot replace their build");
  assert.ok(
    !openingCards.find((card) => card.multiplayerParticipantId === "host_fixture")?.marinara,
    "a guest welcome cannot assign the host a level",
  );
  assert.equal((await meta()).unrelated, "changed during setup");
  assert.equal(
    (await meta()).concurrentMarker,
    "retained",
    "setup applies on current metadata after its provider wait",
  );
  assert.equal((await chats.listMessages(chat.id)).filter((message) => message.role === "assistant").length, 1);
  const intro = (await chats.listMessages(chat.id)).find((message) => message.role === "assistant")!;
  const introExtra = typeof intro.extra === "string" ? JSON.parse(intro.extra) : intro.extra;
  assert.deepEqual(
    introExtra.multiplayerGameAudience,
    {
      roomId: room.roomId,
      participants: room.participants.map((participant) => ({ id: participant.id, name: participant.persona.name })),
    },
    "the existing generation commit binds Game whisper audiences to participant IDs",
  );
  assert.deepEqual(introExtra.multiplayerActor, { id: null, name: "GM", role: "gm" });
  // A crash between saving the GM reply and applying it must not change who
  // receives the welcome, use an edited command, or run the provider again.
  {
    const { saveRoomGameReply } =
      await import("../../../packages/server/src/services/multiplayer/pending-game-reply.js");
    const { createMultiplayerRoomStore } =
      await import("../../../packages/server/src/services/multiplayer/room-store.js");
    // Copy real interrupted stores after the chat shard was replaced, before the next
    // shard reached disk. Two fresh coordinators must finish each write exactly once.
    const { createGameDicePoolsStorage } =
      await import("../../../packages/server/src/services/storage/game-dice-pools.storage.js");
    const { createGameStateStorage } =
      await import("../../../packages/server/src/services/storage/game-state.storage.js");
    const { createAppSettingsStorage } =
      await import("../../../packages/server/src/services/storage/app-settings.storage.js");
    const { MultiplayerService } = await import("../../../packages/server/src/services/multiplayer/service.js");
    const startup = (store: typeof db) =>
      new MultiplayerService({
        db: store,
        available: true,
        tls: () => null,
        abortGeneration() {},
      }).initialize();
    const copyStore = (from: string, to: string) => {
      cpSync(join(from, "tables"), join(to, "tables"), { recursive: true });
      cpSync(join(from, "manifest.json"), join(to, "manifest.json"));
    };
    for (const cut of ["reply", "weather", "archive", "swipe", "kick", "fight", "handoff", "round"] as const) {
      const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
      const originalDir = process.env.FILE_STORAGE_DIR!;
      const primary = join(dir, "writer-" + cut);
      const interrupted = join(dir, "interrupted-" + cut);
      process.env.FILE_STORAGE_DIR = primary;
      let capture = "";
      let captured = false;
      const writer = await createFileNativeDB({
        beforeTableWrite(table) {
          if (captured || !capture || !table.startsWith(capture)) return;
          copyStore(primary, interrupted);
          captured = true;
        },
      });
      const writerChats = createChatsStorage(writer);
      const fixture = (await writerChats.create({ name: "Interrupted write", mode: "game", characterIds: [] }))!;
      const id = fixture.id;
      const policy = resolveRoomGenerationPolicy(id, { multiplayer: room }, [], claim)!;
      const archiving = cut !== "reply" && cut !== "weather";
      const owner = cut === "fight" ? "host_fixture" : "guest_fixture";
      const move = {
        revision: 0,
        pass: false,
        text: "Raise the torch.",
        operationId: "spent-torch",
        itemResult: "Torch consumed.",
      };
      const content = "The last torch burns out.";
      try {
        await createAppSettingsStorage(writer).set("multiplayer", "true");
        await writerChats.patchMetadata(id, {
          gameInventory: archiving ? [] : [{ id: "torch", name: "Torch", quantity: 1 }],
          gameSessionStatus: "active",
          gameCharacterCards: openingCards,
          multiplayer: {
            ...room,
            revision: 1,
            generations: 0,
            maxGenerations: 5,
            generation: archiving ? "idle" : "running",
            round: archiving
              ? {
                  id: "paid_round",
                  phase: "collecting",
                  requiredParticipantIds: room.participants.map((p) => p.id),
                  submissions: { [owner]: move },
                }
              : null,
          },
        });
        await writer._fileStore.flush();
        if (!archiving) {
          if (cut === "reply") capture = "messages/";
          await saveRoomGameReply(writer, policy, async (store, tx) => {
            const savedMsg = (await store.createMessage({
              chatId: id,
              characterId: null,
              role: "assistant",
              content,
            }))!;
            await store.patchMetadata(id, { gameInventory: [] }, { metadataQueueHeld: true });
            const dice = await createGameDicePoolsStorage(tx).save({
              chatId: id,
              messageId: savedMsg.id,
              swipeIndex: 0,
              pool: "[14,8]",
              consumed: "[14]",
            });
            await createGameStateStorage(tx).updateByMessage(savedMsg.id, 0, id, {
              weather: "before",
              temperature: "before",
            });
            return { savedMsg, fullResponse: content, dice };
          });
        }
        if (cut !== "reply") {
          capture = cut === "weather" ? "game_state_snapshots/" : cut === "swipe" ? "message_swipes/" : "messages/";
          const random = Math.random;
          try {
            Math.random = () => 0;
            const coordinator = createMultiplayerRoomStore(writer, id, room.roomId, room.epoch);
            if (cut === "kick") await coordinator.kick(owner);
            else if (cut === "fight")
              await coordinator.fightResult("Won!", { roomId: room.roomId, roundId: "paid_round" });
            else if (cut === "round") await coordinator.hostPass("host_fixture");
            else if (cut === "handoff")
              await coordinator.change(async (current, chats) => {
                await coordinator.archiveSubmissions(current, chats);
                current.status = "ended";
                current.round!.phase = "interrupted";
              });
            else await coordinator.stop();
          } finally {
            Math.random = random;
          }
        }
      } finally {
        await writer._fileStore.close();
        process.env.FILE_STORAGE_DIR = originalDir;
      }
      assert.ok(captured, "missing interruption at " + cut);
      process.env.FILE_STORAGE_DIR = interrupted;
      if (cut === "reply") {
        // Interrupt recovery itself after the message reaches disk, before its swipe and tracker.
        const second = join(dir, "interrupted-recovery");
        let copied = false;
        const recovering = await createFileNativeDB({
          beforeTableWrite(table) {
            if (copied || !table.startsWith("message_swipes/")) return;
            copyStore(interrupted, second);
            copied = true;
          },
        });
        try {
          assert.equal(await createChatsStorage(recovering).countMessages(id), 0);
          await startup(recovering);
        } finally {
          await recovering._fileStore.close();
        }
        assert.ok(copied, "missing interruption while restoring the swipe");
        process.env.FILE_STORAGE_DIR = second;
      }
      const reopened = await createFileNativeDB();
      process.env.FILE_STORAGE_DIR = originalDir;
      try {
        const recovered = createChatsStorage(reopened);
        const store = createMultiplayerRoomStore(reopened, id, room.roomId, room.epoch);
        const before = (await store.read()).metadata as Record<string, any>;
        const partial = await recovered.listMessages(id);
        assert.equal(partial.length, !archiving || cut === "swipe" ? 1 : 0);
        if (partial.length) {
          await assert.rejects(recovered.removeMessage(partial[0]!.id), { statusCode: 409 });
          await assert.rejects(recovered.removeMessages([partial[0]!.id], id), { statusCode: 409 });
        }
        assert.deepEqual(before.gameInventory, []);
        if (cut === "weather") assert.equal((await createGameStateStorage(reopened).getLatest(id))!.weather, "before");
        if (cut === "reply") {
          assert.equal(before.multiplayerGamePending?.writing?.message.id, partial[0]!.id);
          assert.deepEqual(await recovered.getSwipes(partial[0]!.id), []);
          assert.equal(await createGameStateStorage(reopened).getLatest(id), null);
          assert.equal(await createGameDicePoolsStorage(reopened).getLatestForChat(id), null);
        }
        await startup(reopened);
        await startup(reopened);
        const restored = await recovered.listMessages(id);
        assert.deepEqual(
          restored.map((row) => row.content),
          [archiving ? "Raise the torch.\n\n[item_used]\nTorch consumed.\n[/item_used]" : content],
        );
        assert.equal((await recovered.getSwipes(restored[0]!.id)).length, 1);
        assert.deepEqual((await store.read()).metadata.gameInventory, []);
        assert.ok(!(await store.read()).metadata.multiplayerGamePending);
        if (archiving) {
          assert.equal(restored[0]!.id, before.multiplayerGamePending.finishing.archive[0].message.id);
          assert.deepEqual(JSON.parse(restored[0]!.extra).multiplayer, {
            participantId: owner,
            operationId: move.operationId,
          });
        } else {
          const dice = await createGameDicePoolsStorage(reopened).getForTurn(id, restored[0]!.id, 0);
          assert.equal(dice?.consumed, "[14]");
          assert.equal(dice?.pool, "[14,8]");
          if (cut === "reply") {
            const { message, swipe, state } = before.multiplayerGamePending.writing;
            assert.equal(restored[0]!.id, message.id);
            assert.equal((await recovered.getSwipes(message.id))[0]!.id, swipe.id);
            assert.equal((await createGameStateStorage(reopened).getLatest(id))!.id, state.id);
          }
          if (cut === "weather") {
            const tracker = await createGameStateStorage(reopened).getLatest(id);
            assert.equal(tracker!.weather, before.gameWeather.type);
            assert.equal(tracker!.temperature, String(before.gameWeather.temperature) + "°C");
            assert.deepEqual((await store.read()).metadata.gameWeather, before.gameWeather);
          }
        }
      } finally {
        await reopened._fileStore.close();
      }
    }
    // One failed archive must not block other rooms or lose the failed room's draft.
    {
      const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
      const originalDir = process.env.FILE_STORAGE_DIR!;
      process.env.FILE_STORAGE_DIR = join(dir, "archive-failure");
      const writing = await createFileNativeDB();
      process.env.FILE_STORAGE_DIR = originalDir;
      try {
        await createAppSettingsStorage(writing).set("multiplayer", "true");
        const storage = createChatsStorage(writing);
        const ids = [];
        for (const name of ["Iris", "Elm"]) {
          const chat = (await storage.create({ name, mode: "game", characterIds: [] }))!;
          ids.push(chat.id);
          const move = { text: "Raise the torch.", operationId: "spent-torch", itemResult: "Torch consumed." };
          await storage.patchMetadata(chat.id, {
            multiplayer: {
              ...room,
              revision: 1,
              generation: "idle",
              round: { phase: "collecting", submissions: { guest_fixture: move } },
            },
          });
        }
        const flush = writing._fileStore.flush;
        await flush();
        writing._fileStore.flush = async () => {
          writing._fileStore.flush = flush;
          throw new Error("Cannot flush this archive");
        };
        await startup(writing);
        const counts = () => Promise.all(ids.map((id) => storage.countMessages(id)));
        assert.deepEqual((await counts()).sort(), [0, 1]);
        await startup(writing);
        assert.deepEqual(await counts(), [1, 1]);
      } finally {
        await writing._fileStore.close();
      }
    }
    for (const recovery of ["opening", "resume", "deleted", "stop", "invalid"] as const) {
      const fixture = await chats.create({ name: "Pending effects", mode: "game", characterIds: [] });
      assert.ok(fixture);
      const id = fixture.id;
      const store = createMultiplayerRoomStore(db, id, room.roomId, room.epoch);
      const cards = openingCards.map(({ marinara: _progression, ...card }) => card);
      const round =
        recovery === "opening"
          ? null
          : {
              id: "round_original",
              number: 1,
              phase: "resolving",
              requiredParticipantIds: room.participants.map((p) => p.id),
              submissions: {},
              resolutionId: claim.operationId,
            };
      await chats.patchMetadata(id, {
        gameSetupConfig: { marinaraClasses: true },
        gameCharacterCards: cards,
        gameSessionStatus: "active",
        multiplayer: {
          ...room,
          round,
          revision: 1,
          generation: "running",
          generations: 1,
          maxGenerations: 1,
          receipts: [],
        },
      });
      const policy = resolveRoomGenerationPolicy(id, (await store.read()).metadata, [], claim)!;
      const save = () =>
        runWithRoomGeneration(policy, () =>
          saveRoomGameReply(db, policy, async (tx) => {
            const content = '[mrpg_join: character="Rowan" level="7" sister="hexer" stats="luck+4"]';
            return {
              savedMsg: (await tx.createMessage({ chatId: id, characterId: null, role: "assistant", content }))!,
              fullResponse: content,
            };
          }),
        );
      const { savedMsg } = await save();
      const current = async () => (await store.read()).metadata as Record<string, any>;
      assert.equal((await current()).multiplayerGamePending.messageId, savedMsg.id);
      if (recovery === "deleted") {
        // Simulate an already damaged save. Ordinary deletions must never reach this state.
        const { messages } = await import("../../../packages/server/src/db/schema/index.js");
        const { eq } = await import("../../../packages/server/src/db/file-query.js");
        await db.delete(messages).where(eq(messages.id, savedMsg.id));
      } else await chats.updateMessageContent(savedMsg.id, '[mrpg_join: character="Rowan" stats="luck+1"]');
      const later = (await chats.createMessage({
        chatId: id,
        characterId: null,
        role: "assistant",
        content: "A newer, unrelated reply.",
      }))!;
      const remove = () => app.inject({ method: "DELETE", url: `/api/chats/${id}/messages/${savedMsg.id}` });
      if (recovery === "invalid") {
        const changeMode = () =>
          app.inject({ method: "PATCH", url: `/api/chats/${id}`, payload: { mode: "roleplay" } });
        assert.equal((await changeMode()).statusCode, 409);
        const gameStateUrl = `/api/chats/${id}/game-state`;
        const seed = await app.inject({ method: "PATCH", url: gameStateUrl, payload: { weather: "rain" } });
        assert.equal(seed.statusCode, 200, seed.body);
        const checkpoint = await app.inject({
          method: "POST",
          url: "/api/game/checkpoint",
          payload: { chatId: id, label: "Before the storm", triggerType: "manual" },
        });
        assert.equal(checkpoint.statusCode, 200, checkpoint.body);
        const restore = () =>
          app.inject({
            method: "POST",
            url: "/api/game/checkpoint/load",
            payload: { chatId: id, checkpointId: checkpoint.json().id },
          });
        const deleteTracker = () => app.inject({ method: "DELETE", url: gameStateUrl });
        assert.equal((await restore()).statusCode, 409, "an unsettled live reply cannot be rewound");
        assert.equal((await deleteTracker()).statusCode, 409, "a live pending reply still needs its tracker");
        // Model the last write of Stop while these requests are admitted against the live room.
        // Nothing may change between saving the ended marker and retrying the pending effects.
        const beforeStop = (await current()).multiplayer;
        const writes = [
          restore(),
          app.inject({
            method: "POST",
            url: "/api/game/inventory",
            payload: { chatId: id, ops: [{ op: "add", name: "Rope", count: 1 }] },
          }),
          app.inject({ method: "PATCH", url: gameStateUrl, payload: { weather: "sunny" } }),
          deleteTracker(),
        ];
        const ending = withChatMetadataPatchQueue(id, async () => {
          await new Promise<void>((resolve) => setImmediate(resolve));
          await chats.patchMetadata(
            id,
            { multiplayer: { ...beforeStop, status: "ended" } },
            { metadataQueueHeld: true },
          );
        });
        const refused = await Promise.all(writes);
        await ending;
        for (const result of refused) assert.equal(result.statusCode, 409, result.body);
        assert.equal((await app.inject({ method: "GET", url: gameStateUrl })).json().weather, "rain");
        assert.equal((await current()).gameInventory, undefined);
        assert.equal(await chats.countMessages(id), 2, "a refused load cannot create a restore anchor");
        await chats.patchMetadata(id, { multiplayer: beforeStop });
        await chats.patchMetadata(id, { gameNpcs: [null] });
        await store.stop();
        // The temporary fault is gone, but the next startup has not yet settled the reply.
        await chats.patchMetadata(id, { gameNpcs: [] });
        assert.equal((await store.read()).room.status, "ended");
        await assert.rejects(store.resume(), { code: "room-ended" });
        assert.equal((await current()).multiplayerGamePending.messageId, savedMsg.id);
        assert.equal((await chats.listMessages(id)).length, 2);
        const transition = () =>
          app.inject({
            method: "POST",
            url: "/api/game/state/transition",
            payload: { chatId: id, newState: "dialogue" },
          });
        const solo = await app.inject({
          method: "POST",
          url: "/api/generate",
          payload: { chatId: id, userMessage: "I move on." },
        });
        assert.equal(solo.statusCode, 409);
        assert.match(solo.json().error, /recovery/i);
        assert.equal((await transition()).statusCode, 409);
        const patchChat = (path: string, payload: Record<string, unknown>) =>
          app.inject({ method: "PATCH", url: `/api/chats/${id}/${path}`, payload });
        assert.equal((await patchChat("game-state", { weather: "sunny" })).statusCode, 409);
        assert.equal((await patchChat("metadata", { gameActiveState: "dialogue" })).statusCode, 409);
        assert.equal((await changeMode()).statusCode, 409);
        // A legacy save already changed to another mode must still protect the record.
        await chats.update(id, { mode: "roleplay" });
        assert.equal((await patchChat("metadata", { multiplayerGamePending: null })).statusCode, 409);
        assert.equal((await current()).multiplayerGamePending.messageId, savedMsg.id);
        await chats.update(id, { mode: "game" });
        const unrelated = await patchChat("metadata", { unrelated: "still editable" });
        assert.equal(unrelated.statusCode, 200, unrelated.body);
        assert.equal((await remove()).statusCode, 409);
        assert.equal((await current()).gameActiveState, undefined);
        await createMultiplayerRoomStore(db, id, room.roomId, room.epoch).stop();
        assert.equal((await store.read()).room.status, "ended");
        assert.equal((await chats.listMessages(id)).length, 2, "recovery must not replay narration");
        assert.equal((await transition()).statusCode, 200);
        assert.equal((await current()).gameActiveState, "dialogue");
        // A narrated fight is over when the state leaves combat, and its save goes with it (#11583).
        const kept = { party: [{ id: "ally" }], enemies: [{ id: "foe" }], combatStyle: "classic" };
        for (const [fight, left] of [
          [{ party: [], enemies: [], startMessageId: savedMsg.id, combatStyle: "narrated" }, null],
          [kept, kept],
        ]) {
          await chats.patchMetadata(id, { gameActiveState: "combat", gameCombatState: fight });
          assert.equal((await transition()).statusCode, 200);
          assert.deepEqual((await current()).gameCombatState, left);
        }
        assert.equal((await deleteTracker()).statusCode, 204, "settled tracker can be removed");
        assert.equal((await changeMode()).statusCode, 200);
      } else if (recovery === "stop") {
        const forbidden = await remove();
        assert.equal(forbidden.statusCode, 409);
        assert.match(forbidden.body, /retry|resume/i);
        const bulk = await app.inject({
          method: "POST",
          url: `/api/chats/${id}/messages/bulk-delete`,
          payload: { messageIds: [later.id, savedMsg.id] },
        });
        assert.equal(bulk.statusCode, 409);
        await assert.rejects(chats.removeMessage(savedMsg.id), { statusCode: 409 });
        await assert.rejects(chats.removeMessages([later.id, savedMsg.id], id), { statusCode: 409 });
        assert.equal(await chats.countMessages(id), 2);
        await chats.removeMessage(later.id);
        // A fresh coordinator uses this same stop path at process startup.
        await createMultiplayerRoomStore(db, id, room.roomId, room.epoch).stop();
        assert.equal((await store.read()).room.status, "ended");
        assert.equal((await remove()).statusCode, 200);
      } else if (recovery === "opening") {
        await runtime.runGameStart({ chatId: id, config }, claim, async () =>
          assert.fail("pending opening cannot regenerate"),
        );
      } else {
        await store.pause();
        await store.finishGeneration({ ...claim, roundId: round!.id }, false);
        if (recovery === "deleted") {
          await assert.rejects(store.resume(), { code: "missing-reply" });
          await assert.rejects(store.retry(), { code: "missing-reply" });
          assert.equal((await chats.listMessages(id)).at(-1)!.content, "The host paused the session.");
          assert.equal((await store.read()).room.status, "paused");
          await store.stop();
          assert.match((await chats.listMessages(id)).at(-1)!.content, /pending effects were cancelled/);
          continue;
        }
        await store.kick("guest_fixture");
        await assert.rejects(
          store.admit({
            ...room.participants[1]!,
            id: "guest_replacement",
            joinsNextRound: false,
            lastSequence: -1,
          } as never),
          { code: "identity-conflict" },
        );
        const retry = await store.resume();
        assert.ok(retry?.effectsOnly);
        assert.equal((await chats.listMessages(id)).at(-1)!.content, "The host resumed the session.");
        await runtime.finishGameTurn(id, retry);
        assert.equal((await store.read()).room.generations, 1);
        await store.finishGeneration(retry, false, true);
        const boundary = await store.retry();
        assert.ok(boundary?.effectsOnly);
        assert.deepEqual(await runtime.finishGameTurn(id, boundary), { applied: false });
      }
      const result = await current();
      assert.equal(result.multiplayerGamePending, null);
      assert.deepEqual(result.multiplayerGameAppliedMessages, [savedMsg.id]);
      assert.deepEqual(
        result.gameCharacterCards.find((c: any) => c.multiplayerParticipantId === "guest_fixture").marinara.statBonus,
        { luck: 4 },
      );
    }
  }
  {
    const { applyRoomGameItemHeld, roomItemControl, roomGearExchangeHeld } =
      await import("../../../packages/server/src/services/multiplayer/game-items.js");
    const { createMultiplayerRoomStore } =
      await import("../../../packages/server/src/services/multiplayer/room-store.js");
    const bagChat = await chats.create({ name: "Bags", mode: "game", characterIds: [] });
    assert.ok(bagChat);
    const second = { id: "guest_second", displayName: "Jo", persona: { name: "Sage", description: "" }, isHost: false };
    const store = createMultiplayerRoomStore(db, bagChat.id, room.roomId, room.epoch);
    const readStacks = async () => (await store.read()).metadata.gameInventory as GameInventoryStack[];
    const ring = { id: "ring", item: "gear/ring", name: "Ring", quantity: 1, holder: "Rówan", charges: 2 };
    const rope = { id: "rope", name: "Rope", quantity: 6, holder: "Rowan" };
    const hostStack = { id: "maps", name: "Map", quantity: 2 };
    const sword = { ...ring, id: "sword", name: "Sword", item: "gear/sword" };
    const curse = { ...ring, id: "curse", name: "Bracelet", item: "gear/curse", bound: true as const };
    const fake = { ...ring, id: "fake", item: "gear/ordinary", truly: "gear/curse" };
    const missing = { ...rope, id: "missing", item: "gear/unknown" };
    const hostChain = { id: "chain", name: "Chain", item: "gear/chain", quantity: 1, bound: true as const };
    const initial = [ring, sword, curse, rope, hostStack, fake, missing, hostChain];
    await chats.patchMetadata(bagChat.id, {
      multiplayer: {
        ...room,
        revision: 1,
        participants: [...room.participants, second].map((p) => ({ ...p, joinsNextRound: false, lastSequence: -1 })),
      },
      gameCharacterCards: [...openingCards, { name: second.persona.name, multiplayerParticipantId: second.id }],
      gameInventory: initial,
    });
    const book: GameInventoryItemRules = {
      actor: "player",
      slots: [{ id: "hand", label: "Hand", count: 1 }],
      itemNamed: () => undefined,
      offers: () => true,
      itemOf: (item) => {
        if (item === "gear/unknown") return undefined;
        if (item === "gear/ordinary") return { item, name: "Ordinary ring" };
        return {
          item,
          name: "Gear",
          slots: { hand: 1 },
          binds: item === "gear/chain" ? { needsWorn: [{ anyOf: ["gear/belt"] }] } : { cursed: item === "gear/curse" },
          toggle: { label: "Hover", freesSlots: true },
        };
      },
    };
    type ItemAction = Extract<MultiplayerAction, { type: "game-item" }>;
    const apply = (stack: GameInventoryStack, command: ItemAction["command"], id = "guest_fixture") =>
      store.change((current, _chats, _chat, tx) =>
        applyRoomGameItemHeld(
          tx,
          bagChat.id,
          current,
          id,
          {
            type: "game-item",
            roundId: "round_fixture",
            operationId: "op_fixture",
            sequence: 0,
            version: roomItemControl(stack).version,
            command,
          },
          book,
        ),
      );
    const current = async (id: string) => (await readStacks()).find((stack) => stack.id === id)!;
    const give = { op: "give", recipientId: "host_fixture", count: 1 } as const;
    assert.equal(roomItemControl(fake).gear, true);
    assert.doesNotMatch(JSON.stringify(roomItemControl(fake)), /curse/);
    await assert.rejects(apply(hostStack, { op: "split", size: 1 }), /stale-action/);
    await assert.rejects(apply(ring, { op: "equip" }, second.id), /stale-action/);
    await assert.rejects(apply({ ...ring, charges: 1 }, { op: "equip" }), /stale-action/);
    await assert.rejects(apply(curse, { op: "unbind" }), /invalid-message/);
    await assert.rejects(apply(missing, { op: "split", size: 1 }), /invalid-message/);
    await assert.rejects(apply(rope, { ...give, recipientId: "not_here" }), /stale-action/);
    await assert.rejects(apply(rope, { ...give, count: 7 }), /invalid-message/);
    await assert.rejects(apply(fake, give), /invalid-message/);
    await assert.rejects(apply(fake, { op: "bind" }), /invalid-message/);
    await assert.rejects(apply(ring, give), /invalid-message/);
    assert.deepEqual(await readStacks(), initial, "rejected requests do not rewrite any bag");
    await apply(ring, { op: "equip" });
    assert.equal((await current("ring")).equipped, true);
    await assert.rejects(apply(ring, { op: "bind" }), /stale-action/);
    await assert.rejects(apply(sword, { op: "equip" }), /invalid-message/);
    await apply(await current("ring"), { op: "bind" });
    assert.equal((await current("ring")).bound, true);
    await apply(await current("ring"), { op: "unbind" });
    await apply(await current("ring"), { op: "switch", on: true });
    await apply(sword, { op: "equip" });
    await assert.rejects(apply(await current("ring"), { op: "switch", on: false }), /invalid-message/);
    await apply(await current("sword"), { op: "unequip" });
    await apply(await current("ring"), { op: "switch", on: false });
    await apply(await current("ring"), { op: "unequip" });
    assert.deepEqual(await current("ring"), ring);
    await apply(rope, { op: "split", size: 2 });
    const half = (await readStacks()).find((s) => s.name === "Rope" && s.quantity === 2)!;
    await apply(half, { op: "rename", name: "Climbing rope" });
    await apply(await current(half.id), { ...give, recipientId: second.id, count: 2 });
    assert.equal((await current(half.id)).holder, "Sage");
    assert.equal((await current(half.id)).nickname, "Climbing rope");
    await assert.rejects(apply(await current(half.id), give), /stale-action/);
    await apply(await current("rope"), give);
    const ropes = (await readStacks()).filter((s) => s.name === "Rope" && !s.item);
    assert.deepEqual(
      ropes.map((s) => [s.holder, s.quantity]),
      [
        ["Rowan", 3],
        ["Sage", 2],
        [undefined, 1],
      ],
    );
    assert.deepEqual(await current("maps"), hostStack);
    assert.deepEqual(await current("chain"), hostChain, "guest edits never release another player's bindings");
    await store.change((current) => {
      current.round = {
        id: "round_fixture",
        phase: "collecting",
        requiredParticipantIds: current.participants.map((p) => p.id),
        submissions: {},
        number: 2,
        resolutionId: null,
      };
    });
    const exchange = async (id: string, gift: Extract<MultiplayerAction, { type: "gear-response" | "gear-offer" }>) => {
      const { metadata } = await store.read();
      return store.change((current, _chats, _chat, tx) =>
        roomGearExchangeHeld(tx, bagChat.id, current, metadata, id, gift, book),
      );
    };
    const gift = {
      type: "gear-offer",
      version: roomItemControl(ring).version,
      operationId: "give_gear",
      sequence: 2,
      roundId: "round_fixture",
      recipientId: second.id,
      count: 1,
    } as const;
    await exchange("guest_fixture", gift);
    assert.deepEqual(await current("ring"), ring, "offering does not move gear");
    const offerId = (await store.read()).room.round!.offers![0]!.id;
    const accept = {
      type: "gear-response",
      operationId: "receive_gear",
      roundId: "round_fixture",
      sequence: 3,
      offerId,
      accept: true,
    } as const;
    await assert.rejects(exchange("host_fixture", accept), /stale-action/);
    await assert.rejects(exchange("guest_fixture", accept), /stale-action/);
    const unchanged = await readStacks();
    await chats.patchMetadata(bagChat.id, {
      gameInventory: unchanged.map((s) => (s.id === "ring" ? { ...s, truly: "gear/curse" } : s)),
    });
    await assert.rejects(exchange(second.id, accept), /stale-action/, "a disguised replacement requires a fresh offer");
    await chats.patchMetadata(bagChat.id, { gameInventory: unchanged });
    await exchange(second.id, accept);
    assert.equal((await current("ring")).holder, "Sage");
    await assert.rejects(exchange(second.id, accept), /stale-action/);
    assert.deepEqual(await current("chain"), hostChain);

    // An accepted transfer that burns the recipient must roll back with a failed sheet write.
    const { fiveEText, parsed } = await import("../fixtures/ruleset-harness.js");
    const { readRulesetLive, rulesetSheetBuildSchema } = await import("../../../packages/shared/src/index.js");
    const { createGameRulesetsStorage } =
      await import("../../../packages/server/src/services/storage/game-rulesets.storage.js");
    const { createGameStateStorage } =
      await import("../../../packages/server/src/services/storage/game-state.storage.js");
    const { gameStateSnapshots } = await import("../../../packages/server/src/db/schema/index.js");
    const doc = JSON.parse(fiveEText);
    doc.id = "room-touch";
    doc.items = { categories: [{ id: "gear", label: "Gear" }], slots: [{ id: "neck", label: "Neck", count: 1 }] };
    doc.catalogs.push({
      id: "kit",
      label: "Kit",
      holds: "items",
      entries: [
        {
          id: "talisman",
          label: "Talisman",
          item: { category: "gear", slots: { neck: 1 }, touchHarms: [{ flat: 3 }] },
        },
      ],
    });
    const definition = parsed(doc);
    await createGameRulesetsStorage(db).put({
      rulesetId: "local/room-touch",
      version: 1,
      sourceKind: "local",
      definition: JSON.stringify(doc),
    });
    const build = rulesetSheetBuildSchema.parse({ fields: { level: 9, hp_max: 80 } });
    const talisman = { id: "talisman", item: "kit/talisman", name: "Talisman", holder: "Rowan", quantity: 1 };
    const anchor = (await chats.createMessage({ chatId: bagChat.id, role: "assistant", content: "At the shrine." }))!;
    const states = createGameStateStorage(db);
    await states.updateByMessage(anchor.id, 0, bagChat.id, { rulesetLive: {} });
    const seats = (await store.read()).room;
    await chats.patchMetadata(bagChat.id, {
      gameRuleset: { id: "local/room-touch", version: 1, packageId: null, options: {} },
      gameCharacterCards: seats.participants.map((p) => ({
        name: p.persona.name,
        multiplayerParticipantId: p.id,
        rulesetSheet: { v: 1, build },
      })),
      gameInventory: [talisman],
      gameSessionStatus: "active",
      multiplayer: { ...seats, generation: "idle", receipts: [] },
    });
    await store.action("guest_fixture", { ...gift, sequence: 0, version: roomItemControl(talisman).version });
    const before = await store.read();
    const receive = { ...accept, sequence: 0, offerId: before.room.round!.offers![0]!.id };
    const update = db.update;
    try {
      db.update = (table) => {
        if (table === gameStateSnapshots) throw new Error("Cannot save the recipient sheet");
        return update(table);
      };
      await assert.rejects(store.action(second.id, receive), /Cannot save the recipient sheet/);
    } finally {
      db.update = update;
    }
    assert.deepEqual(
      (await store.read()).metadata,
      before.metadata,
      "the stack, offer, journal and receipt stay untouched",
    );
    assert.equal((await store.action(second.id, receive)).duplicate, false);
    assert.equal((await store.action(second.id, receive)).duplicate, true);
    assert.equal((await current("talisman")).holder, "Sage");
    const live = JSON.parse((await states.getLatest(bagChat.id))!.rulesetLive!);
    assert.equal(readRulesetLive(definition, build, live.sage).pools.find((pool) => pool.key === "hp")!.value, 77);
  }
  // A room game made before MRPG plays Legacy sheets: each check reads its own participant's card.
  const legacySetup = { ...((await meta()).gameSetupConfig as Record<string, unknown>), marinaraClasses: false };
  await chats.patchMetadata(chat.id, {
    gameSetupConfig: legacySetup,
    gameCharacterCards: [
      { name: "Reviewed Host", rpgStats: { attributes: [{ name: "STR", value: 20 }] } },
      { name: "Rowan", rpgStats: { attributes: [{ name: "STR", value: 8 }] } },
    ],
  });
  const { loadSkillCheckModifierContext, resolveSkillCheckWithContext } =
    await import("../../../packages/server/src/services/game/skill-check-resolution.service.js");
  const dicePolicy = resolveRoomGenerationPolicy(chat.id, await meta(), [], claim)!;
  await runWithRoomGeneration(dicePolicy, async () => {
    const context = await loadSkillCheckModifierContext(db, chat.id);
    const hostCheck = resolveSkillCheckWithContext(
      context,
      { skill: "Athletics", dc: 10, who: "Reviewed Host" },
      () => 10,
    );
    const guestCheck = resolveSkillCheckWithContext(context, { skill: "Athletics", dc: 10, who: "Rowan" }, () => 10);
    assert.equal(hostCheck.total, 15);
    assert.equal(guestCheck.total, 9, "the guest check uses the guest card, never the host's STR");
    assert.equal(guestCheck.who, "Rowan");
    assert.throws(() =>
      resolveSkillCheckWithContext(context, { skill: "Athletics", dc: 10, who: "Unapproved stranger" }, () => 10),
    );
  });
  // The host and guest use longer names on their sheets than on their room personas.
  const legacyCards = (await meta()).gameCharacterCards as Record<string, unknown>[];
  await chats.patchMetadata(chat.id, {
    gameCharacterCards: [
      { ...legacyCards[0], name: "Reviewed Host Vale", multiplayerParticipantId: "host_fixture" },
      { ...legacyCards[1], name: "Rowan Frost", multiplayerParticipantId: "guest_fixture" },
    ],
  });
  await runWithRoomGeneration(resolveRoomGenerationPolicy(chat.id, await meta(), [], claim)!, async () => {
    const context = await loadSkillCheckModifierContext(db, chat.id);
    assert.equal(resolveSkillCheckWithContext(context, { skill: "Athletics", dc: 10 }, () => 10).total, 15);
    assert.equal(
      resolveSkillCheckWithContext(context, { skill: "Athletics", dc: 10, who: "Rowan" }, () => 10).total,
      9,
    );
  });
  await chats.patchMetadata(chat.id, { gameCharacterCards: legacyCards });
  await runtime.runGameStart({ chatId: chat.id, config }, claim, runner);
  assert.equal(prompts.length, 2, "a late startup call cannot regenerate the intro");
  assert.deepEqual(await runtime.finishGameTurn(chat.id, claim), { applied: false });
  const { createCharactersStorage } =
    await import("../../../packages/server/src/services/storage/characters.storage.js");
  const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");
  const characters = createCharactersStorage(db);
  const companion = await characters.create(characterDataSchema.parse({ name: "Élodie" }));
  const gm = await characters.create(characterDataSchema.parse({ name: "Keeper" }));
  assert.ok(companion && gm);
  const approvedRoom = {
    ...room,
    characters: [
      { id: companion.id, name: "Élodie", role: "character" },
      { id: gm.id, name: "Keeper", role: "gm" },
    ],
  };
  await chats.patchMetadata(chat.id, {
    multiplayer: approvedRoom,
    gameGmCharacterId: gm.id,
    gamePartyCharacterIds: ["npc:harbormaster", "npc:untracked", "private_library_card"],
  });
  await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    content: "[Narrator][main]The party gathers.\n[party_add: elodie]\n[party_add: keeper]",
  });
  await runtime.finishGameTurn(chat.id, claim);
  assert.deepEqual(
    (await meta()).gamePartyCharacterIds,
    ["npc:harbormaster", companion.id],
    "party matching retains tracked NPCs and normalized approved cards, but excludes the GM and unapproved IDs",
  );
  await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    content: '[party_change: character="Harbormaster" change="remove"]',
  });
  await runtime.finishGameTurn(chat.id, claim);
  assert.deepEqual((await meta()).gamePartyCharacterIds, [companion.id], "a tracked NPC can leave the party");
  await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    content: "[party_add: Harbormaster]\n[party_add: Unknown]",
  });
  await runtime.finishGameTurn(chat.id, claim);
  assert.deepEqual(
    (await meta()).gamePartyCharacterIds,
    [companion.id, "npc:harbormaster"],
    "a tracked NPC can rejoin without any unapproved card",
  );
  const ambiguousCompanion = await characters.create(characterDataSchema.parse({ name: "Elodie" }));
  assert.ok(ambiguousCompanion);
  await chats.patchMetadata(chat.id, {
    multiplayer: {
      ...approvedRoom,
      characters: [
        ...approvedRoom.characters,
        { id: ambiguousCompanion.id, name: "Another companion", role: "character" },
      ],
    },
    gamePartyCharacterIds: [],
  });
  await chats.createMessage({ chatId: chat.id, role: "assistant", content: "[party_add: elodie]" });
  await runtime.finishGameTurn(chat.id, claim);
  assert.deepEqual(
    (await meta()).gamePartyCharacterIds,
    [],
    "a library rename cannot recruit an ambiguous normalized name",
  );
  // A narrated fight in a room (#11583): the server keeps the style it started with, since no Game screen opens.
  const roomReply = async (content: string) => {
    await chats.createMessage({ chatId: chat.id, role: "assistant", content });
    await runtime.finishGameTurn(chat.id, claim);
    const { gameActiveState, gameCombatState } = await meta();
    return [gameActiveState, gameCombatState?.combatStyle ?? null];
  };
  await chats.patchMetadata(chat.id, { gameActiveState: "exploration", gameCombatStyle: "narrated" });
  assert.deepEqual(await roomReply("Blades out.\n[state: combat]"), ["combat", "narrated"]);
  await chats.patchMetadata(chat.id, { gameCombatStyle: "classic" });
  assert.deepEqual(await roomReply("Steel rings.\n[state: combat]"), ["combat", "narrated"], "it keeps its style");
  assert.deepEqual(await roomReply("They run.\n[state: exploration]"), ["exploration", null]);
  assert.deepEqual(await roomReply("More of them.\n[state: combat]"), ["combat", null], "the next is a battle again");
  await chats.patchMetadata(chat.id, { gameActiveState: "exploration", gameCombatStyle: "narrated" });
  assert.deepEqual(
    await roomReply("[state: combat]\nOne blow and it is done.\n[state: exploration]"),
    ["exploration", null],
    "a fight told whole in one reply is over",
  );
  await chats.patchMetadata(chat.id, { gameActiveState: "dialogue", gameCombatStyle: null });
  const directJoin = await app.inject({
    method: "POST",
    url: "/api/game/marinara/join",
    payload: { chatId: chat.id, name: "Rowan" },
  });
  assert.equal(directJoin.statusCode, 409, "a second screen cannot replay a welcome outside the room claim");
  assert.match(directJoin.body, /coordinated by the active host room/u);
  for (const route of ["start", "setup"]) {
    const denied = await app.inject({ method: "POST", url: `/api/game/${route}`, payload: { chatId: chat.id } });
    assert.equal(denied.statusCode, 409, "live room Games cannot be driven by the single-player controller");
  }
  const repairedSetup = await app.inject({
    method: "POST",
    url: "/api/game/setup/apply-json",
    payload: { chatId: chat.id, rawJson: "{}" },
  });
  assert.equal(
    repairedSetup.statusCode,
    409,
    "setup repair cannot bypass the room coordinator or load private persona context",
  );
  const protectedRoomState = {
    multiplayerSetup: true,
    multiplayerSetupComplete: true,
    multiplayerCharacterMemories: { [companion.id]: [{ from: "Keeper", summary: "Current memory." }] },
    multiplayerGameAppliedMessages: (await meta()).multiplayerGameAppliedMessages,
    multiplayerGameTurn: (await meta()).multiplayerGameTurn,
  };
  await chats.patchMetadata(chat.id, protectedRoomState);
  const policy = resolveRoomGenerationPolicy(chat.id, await meta(), [], claim)!;
  await runWithRoomGeneration(policy, () =>
    chats.updateMetadata(chat.id, {
      ...Object.fromEntries(Object.keys(protectedRoomState).map((key) => [key, null])),
      multiplayer: { ...room, status: "ended" },
      unrelated: "updated",
    }),
  );
  assert.equal((await meta()).multiplayer.status, "active", "generation cannot overwrite coordinator metadata");
  for (const [key, expected] of Object.entries(protectedRoomState))
    assert.deepEqual((await meta())[key], expected, `${key} survives a stale full snapshot`);
  await runWithRoomGeneration(policy, () =>
    chats.patchMetadataWithCharacterIds(chat.id, () => ({
      metadata: { multiplayerGameAppliedMessages: [], multiplayerCharacterMemories: {}, multiplayerSetup: false },
      characterIds: [companion.id, gm.id],
    })),
  );
  for (const [key, expected] of Object.entries(protectedRoomState))
    assert.deepEqual((await meta())[key], expected, `${key} survives a character-ID snapshot`);
  const { handleConversationSideEffectCommand } =
    await import("../../../packages/server/src/services/generation/conversation-side-effect-command-runtime.js");
  await runWithRoomGeneration(policy, () =>
    handleConversationSideEffectCommand({
      command: { type: "memory", target: "Keeper", summary: "A fresh room memory." },
      characterId: companion.id,
      chatId: chat.id,
      chars: characters,
      chats,
    }),
  );
  assert.equal(
    (await meta()).multiplayerCharacterMemories[gm.id][0].summary,
    "A fresh room memory.",
    "the explicit memory writer retains its narrow room key",
  );
  await chats.patchMetadata(chat.id, { multiplayer: { ...room, status: "ended" } });
  await assert.rejects(
    runWithRoomGeneration(policy, () => chats.updateMetadata(chat.id, { multiplayer: room, unrelated: "stale" })),
    /room generation authority is no longer active/,
  );
  assert.equal((await meta()).unrelated, "updated", "stale generation writes are refused");

  const stopped = await chats.create({
    name: "Interrupted setup",
    mode: "game",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert.ok(stopped);
  await chats.patchMetadata(stopped.id, { multiplayer: room });
  const controller = new AbortController();
  const entered = new Promise<void>((done) => {
    setupEntered = done;
  });
  let release: (() => void) | undefined;
  blockSetup = new Promise<void>((done) => {
    release = done;
  });
  const pending = runtime.runGameStart(
    { chatId: stopped.id, config },
    { ...claim, signal: controller.signal },
    runner,
    controller.signal,
  );
  await entered;
  controller.abort();
  release!();
  await assert.rejects(pending);
  assert.equal((await chats.listMessages(stopped.id)).length, 0, "Stop during setup cannot issue the intro");
  assert.equal(JSON.parse((await chats.getById(stopped.id))!.metadata).gameSessionStatus, "setup");
} finally {
  await provider.close();
  await app.close();
  await sandbox.remove();
}
process.stdout.write("Multiplayer Game runtime regression passed.\n");
