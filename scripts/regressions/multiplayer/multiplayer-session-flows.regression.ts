import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { promises as dns } from "node:dns";
import { mock } from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getCACertificates, setDefaultCACertificates } from "node:tls";
import { setTimeout as delay } from "node:timers/promises";
import type { MultiplayerAction, MultiplayerStoredRoom } from "@marinara-engine/shared";
import type { GenerationRunner } from "../../../packages/server/src/routes/generate.routes.js";
import type { RoomGameRuntime } from "../../../packages/server/src/services/multiplayer/game-runtime.js";

const directory = mkdtempSync(join(tmpdir(), "marinara-multiplayer-flows-"));
Object.assign(process.env, {
  DATA_DIR: directory,
  FILE_STORAGE_DIR: join(directory, "host-store"),
  NODE_ENV: "test",
  MARINARA_LITE: "true",
  LOG_LEVEL: "silent",
});
const previousTrust = getCACertificates("default");
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { messages } = await import("../../../packages/server/src/db/schema/index.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { gameRoutes, parseRoomGameConfig } = await import("../../../packages/server/src/routes/game.routes.js");
const { withCombatDirectorLock } = await import("../../../packages/server/src/services/game/combat-director-queue.js");
const { MultiplayerService } = await import("../../../packages/server/src/services/multiplayer/service.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { newId } = await import("../../../packages/server/src/utils/id-generator.js");
const hostDb = await getDB();
process.env.FILE_STORAGE_DIR = join(directory, "guest-store");
const guestDb = await createFileNativeDB();
assert.notEqual(hostDb._fileStore.rootDir, guestDb._fileStore.rootDir);
const app = Fastify();
app.decorate("db", hostDb);
let runner: GenerationRunner | undefined;
let gameRuntime: RoomGameRuntime | undefined;
let failAfterCreate = false;
let failRecap = false;
let messageAtWake: Promise<string | undefined> | undefined;
await app.register(generateRoutes, {
  prefix: "/api/generate",
  onRunnerReady: (value) => {
    runner = value;
  },
});
await app.register(gameRoutes, {
  prefix: "/api/game",
  roomSessions: {
    gameChanged: (id) => {
      messageAtWake = createChatsStorage(hostDb)
        .listMessages(id)
        .then((rows) => rows.at(-1)?.content);
      services[0]!.gameChanged(id);
    },
    continueGameSession: (source, create) =>
      services[0]!.continueGameSession(source, async (db, lobby) => {
        if (failRecap) {
          const insert = db.insert;
          db.insert = ((table: Parameters<typeof db.insert>[0]) => {
            if (table === messages) throw new Error("Fixture recap write failed");
            return insert.call(db, table);
          }) as typeof db.insert;
          try {
            return await create(db, lobby);
          } finally {
            db.insert = insert;
          }
        }
        const session = await create(db, lobby);
        if (failAfterCreate) throw new Error("Fixture rollback");
        return session;
      }),
  },
  onRoomRuntimeReady: (value) => {
    gameRuntime = value;
  },
});
const services: InstanceType<typeof MultiplayerService>[] = [];
let mode: "conversation" | "roleplay" | "game" = "conversation";
const prompts: string[] = [];
const hostApiKey = "fixture-host-private-api-key";
const guestApiKey = "fixture-guest-private-api-key";
const providerAuthorizations: string[] = [];
let nextProviderReply: (() => Promise<string>) | undefined;
const provider = createServer(async (request, response) => {
  providerAuthorizations.push(request.headers.authorization ?? "");
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString();
  const input = JSON.parse(raw);
  prompts.push(raw);
  const content =
    (await nextProviderReply?.()) ??
    (mode === "game" && !input.stream
      ? JSON.stringify({
          storyArc: "Discover the harbor.",
          worldOverview: "A harbor town.",
          plotTwists: ["A sealed letter."],
          startingNpcs: [{ name: "Harbormaster", reputation: 0 }],
          characterCards: [{ name: "Luna" }, { name: "Rowan" }],
        })
      : mode === "game"
        ? `[Narrator][main]Shared Game result ${prompts.length}.\n[state: dialogue]\n[choices: Inspect the letter | Visit the docks]\n[inventory: action="add" item="Brass key" who="Rowan"]`
        : `Shared ${mode} result ${prompts.length}.`);
  nextProviderReply = undefined;
  response.writeHead(200, { "content-type": input.stream ? "text/event-stream" : "application/json" });
  if (input.stream)
    response.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  else
    response.end(
      JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
    );
});
async function until<T>(read: () => Promise<T>, ready: (value: T) => boolean): Promise<T> {
  const deadline = Date.now() + 8_000;
  while (true) {
    const value = await read();
    if (ready(value)) return value;
    assert.ok(Date.now() < deadline, `full ${mode} session reached its expected state: ${JSON.stringify(value)}`);
    await delay(15);
  }
}
async function unusedPort() {
  const server = createTcpServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return address.port;
}
const action = (sequence: number, fields: Record<string, unknown>) =>
  ({ operationId: newId(), sequence, ...fields }) as MultiplayerAction;
try {
  await app.ready();
  assert.ok(runner && gameRuntime, "the real route registrations expose both trusted execution paths");
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const providerAddress = provider.address();
  assert.ok(providerAddress && typeof providerAddress !== "string");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "2",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
      "-keyout",
      "host.key",
      "-out",
      "host.pem",
    ],
    { cwd: directory, stdio: "ignore" },
  );
  const tls = { cert: readFileSync(join(directory, "host.pem")), key: readFileSync(join(directory, "host.key")) };
  setDefaultCACertificates([tls.cert.toString("utf8")]);
  const host = new MultiplayerService({ db: hostDb, available: true, tls: () => tls, abortGeneration() {} });
  const guest = new MultiplayerService({ db: guestDb, available: true, tls: () => null, abortGeneration() {} });
  services.push(host, guest);
  await host.initialize();
  await guest.initialize();
  await host.settings(true);
  await guest.settings(true);
  host.setRunner(runner);
  host.setGameRuntime(gameRuntime);
  const chats = createChatsStorage(hostDb);
  const connection = await createConnectionsStorage(hostDb).create({
    name: "Full shared session",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${providerAddress.port}/v1`,
    model: "fixture",
    apiKey: hostApiKey,
    maxContext: 16384,
    maxTokensOverride: 2048,
  });
  await createConnectionsStorage(guestDb).create({
    name: "Guest private connection",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${providerAddress.port}/v1`,
    model: "fixture",
    apiKey: guestApiKey,
    maxContext: 16384,
  });
  const presets = createPromptsStorage(hostDb);
  const preset = await presets.create({
    name: "Shared session fixture",
    parameters: { maxTokens: 2048 },
    wrapFormat: "xml",
  });
  assert.ok(preset);
  await presets.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  const character = await createCharactersStorage(hostDb).create({
    name: "Guide",
    description: "A friendly guide.",
  } as never);
  assert.ok(character);
  for (mode of ["conversation", "roleplay", "game"] as const) {
    const prepared = await host.prepare({ mode, name: `Full ${mode}` });
    await chats.update(prepared.chatId, {
      characterIds: mode === "game" ? [] : [character.id],
      connectionId: connection.id,
      promptPresetId: preset.id,
    });
    await chats.patchMetadata(prepared.chatId, { enableAgents: false, automaticSummaryEnabled: false });
    const hosted = await host.startHost({
      chatId: prepared.chatId,
      publicOrigin: `https://127.0.0.1:${await unusedPort()}`,
      password: "a safe fixture password",
      displayName: "Mari",
      persona: { name: "Luna", description: "A patient investigator." },
    });
    assert.ok(hosted?.invite);
    const joined = await guest.join({
      inviteCode: hosted.invite.code,
      password: "a safe fixture password",
      displayName: "Alex",
      persona: { name: "Rowan", description: "A careful traveller." },
    });
    await host.hostAction({ type: "approve", requestId: (await host.hostState())!.pendingRequests[0]!.id });
    const admitted = await until(
      () => guest.guestState(),
      (value) => value?.state.phase === "connected",
    );
    const guestId = admitted!.state.snapshot!.selfId;
    const hostId = hosted.snapshot.selfId;
    const beforeGeneration = prompts.length;
    if (mode === "game") {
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
      await host.hostAction({ type: "startGame", config, preferences: "" });
      const started = await until(
        () => host.hostState(),
        (value) => value?.snapshot.generation === "idle" && !!value.snapshot.round,
      );
      assert.equal(
        prompts.length,
        beforeGeneration + 2,
        "Game setup and introduction each use the real provider path once",
      );
      const roundId = started!.snapshot.round!.id;
      await host.hostParticipantAction(
        action(0, { type: "submit-action", roundId, submissionRevision: 0, text: "I inspect the letter." }),
      );
      assert.equal(prompts.length, beforeGeneration + 2, "one human action cannot resolve a two-player Game round");
      assert.equal((await chats.listMessages(prepared.chatId)).filter((item) => item.role === "user").length, 0);
      const lastAction = action(0, {
        type: "submit-action",
        roundId,
        submissionRevision: 0,
        text: "I guard the doorway.",
      });
      await guest.guestAction(lastAction);
      await guest.guestAction(lastAction);
      await until(
        () => host.hostState(),
        (value) => value?.snapshot.generation === "idle" && value.snapshot.round?.number === 2,
      );
      assert.equal(
        prompts.length,
        beforeGeneration + 3,
        "both submitted actions produce exactly one Game resolution, including a duplicate retry",
      );
    } else {
      await host.hostAction({ type: "pause" });
      await host.hostAction({ type: "configure", automaticReplies: false, maxGenerations: 10 });
      await host.hostAction({ type: "resume" });
      await host.hostParticipantAction(action(0, { type: "message", text: "I inspect the letter." }));
      await guest.guestAction(action(0, { type: "message", text: "I guard the doorway." }));
      assert.equal(prompts.length, beforeGeneration);
      await host.hostParticipantAction(action(1, { type: "request-response" }));
      await until(
        () => host.hostState(),
        (value) => value?.snapshot.generation === "idle",
      );
      assert.equal(prompts.length, beforeGeneration + 1, `${mode} dispatches one real generation`);
    }
    const finalHost = (await host.hostState())!;
    assert.equal(finalHost.snapshot.generation, "idle");
    const finalGuest = await until(
      () => guest.guestState(),
      (value) => (value?.state.snapshot?.revision ?? -1) >= finalHost.snapshot.revision,
    );
    assert.deepEqual(
      finalGuest!.state.snapshot!.messages,
      finalHost.snapshot.messages,
      "both participants receive the same public result from the real generation pipeline",
    );
    const lastPrompt = prompts.at(-1)!;
    if (mode === "game") {
      assert.deepEqual(
        finalGuest!.state.snapshot!.game?.bag.map(({ name, quantity, equipped }) => ({ name, quantity, equipped })),
        [{ name: "Brass key", quantity: 2, equipped: false }],
        "the GM can add items to a guest's empty bag, once per turn",
      );
      assert.deepEqual(finalHost.snapshot.game?.bag, [], "the guest's inventory stays out of the host's bag");
      const guestGame = finalGuest!.state.snapshot!.game!;
      const card = guestGame.adventure?.character;
      assert.ok(card && guestGame.bag[0]?.control);
      const roundId = finalHost.snapshot.round!.id;
      const edit = action(1, {
        type: "edit-sheet",
        roundId,
        version: card.version,
        sheet: { ...card.sheet, class: "Scout", abilities: ["Navigation"] },
      });
      // Schedule a start exactly after the guest's "is there a fight?" read. The
      // director must see the edited sheet and its receipt together, or neither.
      let starting: Promise<string | undefined> | undefined;
      let fighting = false;
      host.setFightBridge({
        async view(chatId, viewer) {
          const playing = fighting;
          if (!starting && viewer.host) {
            starting = withCombatDirectorLock(chatId, async () => {
              const meta = JSON.parse((await chats.getById(chatId))!.metadata);
              const { receipts } = meta.multiplayer as MultiplayerStoredRoom;
              assert.ok(
                receipts.some((entry) => entry.operationId === edit.operationId && entry.participantId === guestId),
                "the fight must see Rowan's edit receipt in the same snapshot as the edited class",
              );
              fighting = true;
              return meta.gameCharacterCards.find((one: { name: string }) => one.name === "Rowan")?.class;
            });
          }
          return playing
            ? {
                anchor: "fight",
                view: {
                  id: "fight",
                  style: "classic",
                  revision: 1,
                } as import("@marinara-engine/shared").DirectedCombatView,
              }
            : null;
        },
        async command() {
          return { ok: false, stale: true };
        },
      });
      const edited = (await guest.guestAction(edit)).state.snapshot!;
      assert.equal(await starting, "Scout", "a start queued during a sheet edit must read its committed class");
      await guest.guestAction(edit);
      for (const fields of [
        { ...edit, operationId: newId(), sequence: 2 },
        {
          type: "game-item",
          roundId,
          version: guestGame.bag[0].control.version,
          command: { op: "give", recipientId: hostId, count: 1 },
        },
        { type: "submit-action", roundId, submissionRevision: 0, text: "Wait" },
        { type: "pass", roundId, submissionRevision: 0 },
      ])
        await assert.rejects(guest.guestAction(action(2, fields)), { code: "busy" });
      await assert.rejects(host.hostAction({ type: "pass", participantId: edited.selfId }), { code: "busy" });
      fighting = false;
      assert.equal(edited.game?.adventure?.character?.sheet.class, "Scout");
      assert.deepEqual(edited.game?.adventure?.sheet?.abilities, ["Navigation"]);
      assert.deepEqual(edited.round?.submittedParticipantIds, [], "changing gear or a sheet is not a turn");
      const give = action(2, {
        type: "game-item",
        roundId,
        version: guestGame.bag[0].control.version,
        command: { op: "give", recipientId: hostId, count: 1 },
      });
      await guest.guestAction(give);
      const given = (await guest.guestAction(give)).state.snapshot!;
      assert.equal(given.game?.bag[0]?.quantity, 1, "a retried handoff cannot spend the second key");
      assert.deepEqual((await host.hostState())!.snapshot.game?.bag, [
        { name: "Brass key", quantity: 1, equipped: false },
      ]);
      await assert.rejects(guest.guestAction(action(3, { ...give, operationId: newId(), sequence: 3 })), {
        code: "stale-action",
      });
      await guest.guestAction(action(3, { type: "pass", roundId, submissionRevision: 0 }));
      await assert.rejects(
        guest.guestAction(
          action(4, {
            type: "game-item",
            roundId,
            version: given.game!.bag[0]!.control!.version,
            command: { op: "rename", name: "Key to the keep" },
          }),
        ),
        { code: "stale-action" },
      );
      assert.equal(prompts.length, beforeGeneration + 3, "guest edits never call a model or resolve a round");
    }
    assert.ok(
      lastPrompt.includes("I inspect the letter.") && lastPrompt.includes("I guard the doorway."),
      `${mode} includes both original player actions in the model prompt`,
    );
    assert.ok(
      lastPrompt.includes("Luna: I inspect the letter.") && lastPrompt.includes("Rowan: I guard the doorway."),
      `${mode} identifies every player's action for the model`,
    );
    for (const key of [hostApiKey, guestApiKey]) {
      assert.ok(!JSON.stringify(finalHost).includes(key), "room controls never expose either side's API keys");
      assert.ok(!JSON.stringify(finalGuest).includes(key), "peer updates never expose either side's API keys");
      assert.ok(
        prompts.every((prompt) => !prompt.includes(key)),
        "API keys are not model prompt content",
      );
    }
    assert.ok(providerAuthorizations.every((value) => value === `Bearer ${hostApiKey}`));
    assert.ok(
      finalHost.snapshot.messages.some((item) =>
        item.text.includes(`Shared ${mode === "game" ? "Game" : mode} result`),
      ),
    );
    const userMessages = finalHost.snapshot.messages.filter((item) => item.kind === "user");
    assert.deepEqual(
      userMessages
        .map((item) => [item.actorId, item.actorName])
        .sort((left, right) => String(left[1]).localeCompare(String(right[1]))),
      [
        [hostId, "Luna"],
        [guestId, "Rowan"],
      ],
    );
    assert.deepEqual(
      userMessages.map((message) => message.text).sort(),
      ["I guard the doorway.", "I inspect the letter."],
      "model speaker labels leave player messages unchanged",
    );
    assert.deepEqual(
      userMessages
        .map((item) => [item.actorId, item.actorName, item.text])
        .sort((left, right) => String(left[1]).localeCompare(String(right[1]))),
      [
        [hostId, "Luna", "I inspect the letter."],
        [guestId, "Rowan", "I guard the doorway."],
      ],
      "each player keeps their own action",
    );
    assert.ok(
      prompts.slice(beforeGeneration).every((prompt) => prompt.includes("Luna") && prompt.includes("Rowan")),
      "every actual prompt retains the two distinct human personas",
    );
    assert.deepEqual(
      await createChatsStorage(guestDb).listMessages(joined.localChatId),
      [],
      "real generation never imports the host transcript into the guest store",
    );
    if (mode === "conversation") {
      assert.equal(await host.autonomousEnabled(prepared.chatId), true);
      let failedCalls = 0;
      host.setRunner(async () => {
        failedCalls++;
        throw new Error("Fixture provider failure");
      });
      await host.hostParticipantAction(action(2, { type: "request-response" }));
      await until(
        () => host.hostState(),
        (value) => value?.snapshot.generation === "failed",
      );
      assert.equal(
        await host.autonomousEnabled(prepared.chatId),
        false,
        "a failed generation blocks the autonomous scheduler until explicit human recovery",
      );
      assert.equal(
        await host.generateAutonomous({
          chatId: prepared.chatId,
          characterId: character.id,
          autonomousIntentKey: "fixture-no-retry",
          userTimeZone: "UTC",
        }),
        false,
      );
      assert.equal(failedCalls, 1, "autonomy never retries failed paid work");
      host.setRunner(runner);
      await host.hostParticipantAction(action(3, { type: "request-response" }));
      await until(
        () => host.hostState(),
        (value) => value?.snapshot.generation === "idle",
      );
      assert.equal(
        await host.autonomousEnabled(prepared.chatId),
        true,
        "an explicit successful response restores ordinary autonomous eligibility",
      );
    }
    if (mode === "roleplay") {
      const media = { kind: "image", data: Buffer.alloc(224 * 126 * 3, 128).toString("base64") };
      const share = action(1, { type: "share-scene", media, replaces: null });
      await assert.rejects(guest.guestAction(share), { code: "restricted-command" });
      await assert.rejects(guest.guestAction(action(1, { type: "scene-access", guests: true })), {
        code: "restricted-command",
      });
      await host.hostParticipantAction(action(2, { type: "scene-access", guests: true }));
      await guest.guestAction(share);
      const live = (await guest.guestAction(share)).state.snapshot!.scene!.current!;
      assert.equal(live.sender, guestId);
      assert.deepEqual(live.media, media);
      assert.deepEqual((await host.hostState())!.snapshot.scene?.current, live);
      assert.ok(!JSON.stringify(await chats.getById(prepared.chatId)).includes(media.data.slice(0, 128)));
      await assert.rejects(guest.guestAction(action(2, { type: "share-scene", media, replaces: null })), {
        code: "stale-action",
      });
      await host.hostParticipantAction(action(3, { type: "scene-access", guests: false }));
      await guest.guestAction(action(2, { type: "share-scene", replaces: live.id, media: null }));
      assert.equal((await host.hostState())!.snapshot.scene?.current, null);
      assert.equal(prompts.length, beforeGeneration + 1, "a room preview never asks the model for another turn");
    }
    if (mode === "game") {
      const source = (await chats.getById(prepared.chatId))!;
      const conclude = () =>
        app.inject({ method: "POST", url: "/api/game/session/conclude", payload: { chatId: source.id } });
      assert.equal((await conclude()).statusCode, 409, "the submitted guest pass still belongs to this round");
      const before = (await host.hostState())!.snapshot;
      await host.hostParticipantAction(
        action(before.nextSequence, { type: "pass", roundId: before.round!.id, submissionRevision: 0 }),
      );
      const finished = await until(
        () => host.hostState(),
        (value) => value?.snapshot.generation === "idle" && value.snapshot.round?.number === 3,
      );
      const editing = await until(
        () => guest.guestState(),
        (value) => value?.state.snapshot?.round?.id === finished!.snapshot.round!.id,
      );
      const guestView = editing!.state.snapshot!;
      const card = guestView.game!.adventure!.character!;
      const description = "Rowan knows the harbor tides.";
      nextProviderReply = async () => {
        await guest.guestAction(
          action(guestView.nextSequence, {
            type: "edit-sheet",
            roundId: guestView.round!.id,
            version: card.version,
            sheet: { ...card.sheet, shortDescription: description },
          }),
        );
        return JSON.stringify({ summary: "The party had an old map." });
      };
      assert.equal((await conclude()).statusCode, 409, "an older summary cannot overwrite a guest's accepted edit");
      const edited = JSON.parse((await chats.getById(source.id))!.metadata);
      assert.equal(edited.gameSessionStatus, "active");
      assert.equal(
        edited.gameCharacterCards.find((entry: { name: string }) => entry.name === "Rowan").shortDescription,
        description,
      );
      const states = createGameStateStorage(hostDb);
      const lastMessage = (await chats.listMessages(source.id)).at(-1)!;
      await states.updateByMessage(lastMessage.id, 0, source.id, { weather: "clear" });
      const checkpoint = await app.inject({
        method: "POST",
        url: "/api/game/checkpoint",
        payload: { chatId: source.id, label: "Before the summary", triggerType: "manual" },
      });
      assert.equal(checkpoint.statusCode, 200, checkpoint.body);
      nextProviderReply = async () => JSON.stringify({ summary: "Luna and Rowan found a letter." });
      const concluded = await conclude();
      assert.equal(concluded.statusCode, 200, concluded.body);
      assert.ok((await messageAtWake)?.includes("Luna and Rowan found a letter."), "publish after saving the summary");
      const paused = await until(
        () => guest.guestState(),
        (value) => value?.state.snapshot?.status === "paused",
      );
      const pausedSnapshot = paused!.state.snapshot!;
      assert.equal(pausedSnapshot.round!.id, finished!.snapshot.round!.id);
      assert.ok(pausedSnapshot.revision > finished!.snapshot.revision);
      await states.updateLatest(source.id, { weather: "fog" });
      const restored = await app.inject({
        method: "POST",
        url: "/api/game/checkpoint/load",
        payload: { chatId: source.id, checkpointId: checkpoint.json().id },
      });
      assert.equal(restored.statusCode, 200, restored.body);
      const restoredGuest = await until(
        () => guest.guestState(),
        (value) => (value?.state.snapshot?.revision ?? -1) > pausedSnapshot.revision,
      );
      assert.equal(restoredGuest!.state.snapshot!.game?.weather, "clear");
      const restoredMeta = JSON.parse((await chats.getById(source.id))!.metadata);
      assert.equal(restoredMeta.gameSessionStatus, "concluded");
      assert.equal(restoredMeta.gamePreviousSessionSummaries[0].summary, "Luna and Rowan found a letter.");
      for (const move of [{ type: "pass" }, { type: "submit-action", text: "Wait" }]) {
        await assert.rejects(
          guest.guestAction(
            action(pausedSnapshot.nextSequence, {
              ...move,
              roundId: pausedSnapshot.round!.id,
              submissionRevision: 0,
            }),
          ),
          { code: "stale-action" },
        );
      }
      const solo = await chats.create({
        name: "Separate game",
        mode: "game",
        groupId: source.groupId,
        characterIds: [],
      });
      await chats.patchMetadata(solo!.id, { gameSessionNumber: 9, gameSessionStatus: "active" });
      const start = (sourceChatId = source.id) =>
        app.inject({
          method: "POST",
          url: "/api/game/session/start",
          payload: { gameId: source.groupId, sourceChatId },
        });
      // Stop any webhook before it leaves the fixture. Rolling back a created room must not even queue a post.
      const lookup = mock.method(dns, "lookup", async () => {
        throw new Error("No external DNS");
      });
      try {
        await chats.patchMetadata(source.id, {
          discordWebhookUrl: "https://discord.com/api/webhooks/123456789/fixture",
        });
        // Even a blank provider response must save a fallback before the room can move.
        nextProviderReply = async () => "";
        failRecap = true;
        assert.equal((await start()).statusCode, 500, "a missing recap must roll back the new room");
        assert.equal((await host.hostState())!.chatId, source.id);
        failRecap = false;
        failAfterCreate = true;
        const failed = await start();
        assert.equal(failed.statusCode, 500);
        assert.equal((await host.hostState())!.chatId, source.id);
        assert.equal(lookup.mock.callCount(), 0);
      } finally {
        failAfterCreate = false;
        await chats.patchMetadata(source.id, { discordWebhookUrl: null });
        lookup.mock.restore();
      }
      assert.equal((await states.getLatest(source.id))?.weather, "clear");
      let soloStart: Promise<string> | undefined;
      nextProviderReply = async () => {
        await states.updateLatest(source.id, { weather: "rain" });
        // Start from the other chat while the room's recap request is still in flight.
        soloStart = start(solo!.id).then((response) => response.json().sessionChat.id);
        await host.hostParticipantAction(
          action(finished!.snapshot.nextSequence, { type: "scene-access", guests: true }),
        );
        return "Luna and Rowan return to the harbor.";
      };
      const created = await start();
      assert.equal(created.statusCode, 200, created.body);
      assert.equal(await soloStart, solo!.id, "concurrent session starts must respect their own source chat");
      const { sessionChat, sessionNumber } = created.json();
      assert.equal(sessionNumber, 2);
      assert.equal((await states.getLatest(sessionChat.id))?.weather, "rain", "carry tracker edits made during recap");
      assert.notEqual(sessionChat.id, source.id);
      assert.equal((await start()).json().sessionChat.id, sessionChat.id, "a retry returns the new room");
      const lobby = (await host.hostState())!;
      assert.equal(lobby.chatId, sessionChat.id);
      assert.equal(lobby.snapshot.status, "lobby");
      assert.equal(lobby.snapshot.round, null);
      assert.equal(lobby.snapshot.roomId, before.roomId);
      assert.equal(
        lobby.snapshot.nextSequence,
        finished!.snapshot.nextSequence + 1,
        "keep a receipt saved during recap",
      );
      assert.ok(lobby.snapshot.revision > finished!.snapshot.revision);
      assert.equal(JSON.parse((await chats.getById(source.id))!.metadata).multiplayer.status, "ended");
      const follower = await until(
        () => guest.guestState(),
        (value) => value?.state.snapshot?.revision === lobby.snapshot.revision,
      );
      assert.equal(follower!.localChatId, joined.localChatId);
      assert.equal(follower!.state.snapshot!.selfId, guestId);
      assert.equal(follower!.state.snapshot!.name, sessionChat.name);
      const carry = JSON.parse((await chats.getById(sessionChat.id))!.metadata);
      // The room now outranks a newly concluded solo chat in this campaign. The solo player's next chat stays solo.
      await chats.patchMetadata(solo!.id, {
        gameSessionNumber: 1,
        gameSessionStatus: "concluded",
        gamePreviousSessionSummaries: [{ summary: "Alone at sea." }],
      });
      const soloSuccessor = (await start(solo!.id)).json().sessionChat;
      assert.notEqual(soloSuccessor.id, sessionChat.id);
      assert.equal(JSON.parse(soloSuccessor.metadata).multiplayer, undefined);
      assert.equal((await start(solo!.id)).json().sessionChat.id, soloSuccessor.id);
      await host.hostAction({
        type: "startGame",
        config: parseRoomGameConfig(carry.gameSetupConfig),
        ...carry.multiplayerGameSetup,
      });
      const started = await until(
        () => host.hostState(),
        (value) => value?.snapshot.generation === "idle" && value.snapshot.round?.number === 1,
      );
      const roundId = started!.snapshot.round!.id;
      const sequence = follower!.state.snapshot!.nextSequence;
      await assert.rejects(
        guest.guestAction(
          action(sequence, { type: "pass", roundId: finished!.snapshot.round!.id, submissionRevision: 0 }),
        ),
        { code: "stale-action" },
      );
      await guest.guestAction(
        action(sequence, { type: "submit-action", roundId, submissionRevision: 0, text: "I sail north." }),
      );
      await host.hostParticipantAction(
        action(started!.snapshot.nextSequence, { type: "pass", roundId, submissionRevision: 0 }),
      );
      await until(
        () => guest.guestState(),
        (value) => value?.state.snapshot?.round?.number === 2,
      );
      assert.ok((await chats.listMessages(sessionChat.id)).some((message) => message.content === "I sail north."));
      assert.ok(!(await chats.listMessages(source.id)).some((message) => message.content === "I sail north."));
    }
    // Keep the original third-person prompt check as well as the first-person attribution checks above.
    const active = (await host.hostState())!;
    const currentHost = active.snapshot;
    const currentGuest = (await guest.guestState())!.state.snapshot!;
    const requestRepair = async () => {
      nextProviderReply = async () => "invalid summary";
      const response = await app.inject({
        method: "POST",
        url: "/api/game/session/conclude",
        payload: { chatId: active.chatId },
      });
      assert.equal(response.statusCode, 422, response.body);
      return response.json().jsonRepair.applyBody;
    };
    const oldRepair = mode === "game" ? await requestRepair() : null;
    const move = currentHost.round
      ? { type: "submit-action", roundId: currentHost.round.id, submissionRevision: 0 }
      : { type: "message" };
    await host.hostParticipantAction(action(currentHost.nextSequence, { ...move, text: "Luna inspects the letter." }));
    await guest.guestAction(action(currentGuest.nextSequence, { ...move, text: "Rowan guards the doorway." }));
    if (!currentHost.round)
      await host.hostParticipantAction(action(currentHost.nextSequence + 1, { type: "request-response" }));
    const resolved = await until(
      () => host.hostState(),
      (value) => value?.snapshot.generation === "idle",
    );
    assert.deepEqual(
      resolved!.snapshot.messages
        .filter((item) => item.kind === "user")
        .slice(-2)
        .map((item) => item.text)
        .sort(),
      ["Luna inspects the letter.", "Rowan guards the doorway."],
    );
    assert.ok(
      prompts.at(-1)!.includes("Luna inspects the letter.") && prompts.at(-1)!.includes("Rowan guards the doorway."),
    );
    if (mode === "game") {
      const apply = (body: object, rawJson = JSON.stringify({ summary: "The party sailed north." })) =>
        app.inject({ method: "POST", url: "/api/game/session/conclude/apply-json", payload: { ...body, rawJson } });
      assert.equal(oldRepair.roundId, currentHost.round!.id);
      assert.equal((await apply(oldRepair)).statusCode, 409, "the party played another round after the failed summary");
      assert.equal((await apply({ chatId: resolved!.chatId })).statusCode, 409, "a room repair requires its round");
      const currentRepair = await requestRepair();
      assert.equal(currentRepair.roundId, resolved!.snapshot.round!.id);
      const invalid = await apply(currentRepair, "invalid again");
      assert.equal(invalid.statusCode, 422, invalid.body);
      const retry = invalid.json().jsonRepair.applyBody;
      assert.equal(retry.roundId, currentRepair.roundId);
      const repaired = await apply(retry);
      assert.equal(repaired.statusCode, 200, repaired.body);
      assert.ok((await messageAtWake)?.includes("The party sailed north."), "publish after saving a repaired summary");
      await until(
        () => guest.guestState(),
        (value) => value?.state.snapshot?.status === "paused",
      );
    }
    await guest.leaveGuest();
    await host.hostAction({ type: "stop" });
    if (mode === "game") {
      const ended = (await chats.getById(resolved!.chatId))!;
      const start = (sourceChatId = ended.id) =>
        app.inject({
          method: "POST",
          url: "/api/game/session/start",
          payload: { gameId: ended.groupId, sourceChatId },
        });
      const { roomId, epoch } = JSON.parse(ended.metadata).multiplayer;
      await chats.patchMetadata(ended.id, { multiplayerGamePending: { roomId, epoch, messageId: "unsettled" } });
      assert.equal((await start()).statusCode, 409);
      assert.equal((await start(prepared.chatId)).statusCode, 409);
      await chats.patchMetadata(ended.id, { multiplayerGamePending: null });
      assert.equal(
        (await start(prepared.chatId)).json().sessionChat.id,
        ended.id,
        "follow the stopped party's successor",
      );
      const resumed = await start();
      assert.equal(resumed.statusCode, 200, resumed.body);
      const { sessionChat, sessionNumber } = resumed.json();
      assert.equal(sessionNumber, 3);
      assert.equal((await start()).json().sessionChat.id, sessionChat.id);
      assert.equal((await start(prepared.chatId)).json().sessionChat.id, sessionChat.id);
      const metadata = JSON.parse(sessionChat.metadata);
      assert.deepEqual(
        Object.keys(metadata).filter((key) => key.startsWith("multiplayer")),
        [],
      );
    }
  }
  console.info(
    "multiplayer full sessions: real TLS admission plus registered Conversation, Roleplay and two-player Game generation passed",
  );
} finally {
  for (const service of services) await service.close();
  provider.closeAllConnections();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  await app.close();
  await guestDb._fileStore.close();
  await closeDB();
  setDefaultCACertificates(previousTrust);
  rmSync(directory, { recursive: true, force: true });
}
