// #7286: a Tracker Panel edit is the base for the next generation, including a regeneration or
// swipe of the reply it was made on. #9697: a regenerated swipe's trackers start from where the
// reply began, not from the swipe it replaces, which lends only its locks. Drives the real chat and
// generate routes with a fake provider that records what the main model and the tracker agents were shown.
import assert from "node:assert/strict";
import fs, { readFileSync } from "node:fs";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("tracker-edit");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { avatarsRoutes } = await import("../../../packages/server/src/routes/avatars.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createGameRulesetsStorage } =
  await import("../../../packages/server/src/services/storage/game-rulesets.storage.js");
const {
  replaceBuiltInAgentDefinitions,
  characterCustomFieldTrackerLockKey,
  characterTrackerLockKey,
  personaStatTrackerLockKey,
  personaPoolTrackerLockKey,
  personaOutfitTrackerLockKey,
  personaCustomFieldTrackerLockKey,
  questTrackerLockKey,
  worldTrackerLockKey,
} = await import("../../../packages/shared/dist/index.js");
const { parseGameStateRow, regeneratedSwipeTrackerBase, buildLockedPersonaTrackerPatch } =
  await import("../../../packages/server/src/routes/generate/generate-route-utils.js");

const trackerTypes = ["world-state", "character-tracker", "custom-tracker"];
let mainPrompts: string[] = [];
let trackerPrompts: string[] = [];
let trackerOutputs: Record<string, unknown> = {};
/** Runs once while the next main reply is being written, before it is answered. */
let duringMainReply: (() => Promise<void>) | null = null;
/** Runs once while the next tracker run is being answered. */
let duringTrackerRun: (() => Promise<void>) | null = null;
const provider = await startFakeProvider(async (_req, res, raw) => {
  const body = JSON.parse(raw);
  const prompt = body.messages.map((message: { content: unknown }) => JSON.stringify(message.content)).join("\n");
  const trackerType = trackerTypes.find((type) => prompt.includes(`TRACKER_FIXTURE_${type}`));
  (trackerType ? trackerPrompts : mainPrompts).push(prompt);
  if (!trackerType && duringMainReply) {
    const run = duringMainReply;
    duringMainReply = null;
    await run();
  }
  if (trackerType && duringTrackerRun) {
    const run = duringTrackerRun;
    duringTrackerRun = null;
    await run();
  }
  const content = trackerType
    ? JSON.stringify(prompt.includes("<agent_task ") ? trackerOutputs : trackerOutputs[trackerType])
    : "The story continues.";
  if (body.stream) {
    writeEventStream(res, [
      { choices: [{ index: 0, delta: { content }, finish_reason: null }] },
      { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
      "[DONE]",
    ]);
  } else {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
    );
  }
});

const db = await getDB();
const chats = createChatsStorage(db);
const agents = createAgentsStorage(db);
const states = createGameStateStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });
await app.register(avatarsRoutes, { prefix: "/api/avatars" });

/** Tracker output that changes nothing, so every value falls back to the base the trackers were shown. */
const NO_CHANGES = {
  "world-state": { weather: "Rain" },
  "character-tracker": { presentCharacters: { updates: [] } },
  "custom-tracker": { updates: [] },
};
const WRONG_VALUES = {
  "world-state": { location: "Wrong place" },
  "character-tracker": { presentCharacters: { updates: [{ characterId: "alice", mood: "mood-wrong" }] } },
  "custom-tracker": { updates: [{ name: "Clue", value: "clue-wrong" }] },
};

const summarize = (row: Record<string, unknown> | null | undefined) => {
  assert.ok(row, "expected a tracker snapshot");
  const state = parseGameStateRow(row);
  return {
    location: state.location,
    mood: state.presentCharacters.find((character) => character.characterId === "alice")?.mood,
    clue: state.playerStats?.customTrackerFields?.find((field) => field.name === "Clue")?.value,
  };
};

const capture = async (run: () => Promise<void>) => {
  mainPrompts = [];
  trackerPrompts = [];
  await run();
  return { main: mainPrompts.join("\n"), trackers: trackerPrompts.join("\n") };
};

const assertShows = (prompt: string, expected: string[], stale: string[], label: string) => {
  for (const value of expected) assert.ok(prompt.includes(value), `${label} shows ${value}`);
  for (const value of stale) assert.ok(!prompt.includes(value), `${label} does not show ${value}`);
};

try {
  const connection = await createConnectionsStorage(db).create({
    name: "Fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
  });
  replaceBuiltInAgentDefinitions(
    trackerTypes.map((type) => ({
      id: type,
      name: type,
      description: "Synthetic tracker",
      phase: "post_processing" as const,
      enabledByDefault: false,
      category: "tracker" as const,
      defaultTools: [],
      defaultPromptTemplate: `TRACKER_FIXTURE_${type} Return JSON.`,
    })),
  );
  for (const type of trackerTypes) {
    await agents.create({
      type,
      name: type,
      phase: "post_processing",
      connectionId: connection.id,
      promptTemplate: `TRACKER_FIXTURE_${type} Return JSON.`,
    });
  }

  const api = (chatId: string) => {
    const generate = async (payload: Record<string, unknown> = {}) => {
      const response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId, ...payload } });
      assert.equal(response.statusCode, 200, response.body);
      assert.ok(!response.body.includes('"type":"error"'), response.body);
    };
    return {
      generate,
      regenerate: (messageId: string) => generate({ regenerateMessageId: messageId }),
      async peekRegeneration(messageId: string) {
        const response = await app.inject({
          method: "POST",
          url: "/api/generate/dryRun",
          payload: { chatId, returnPrompt: true, injectTrackers: true, regenerateMessageId: messageId },
        });
        assert.equal(response.statusCode, 200, response.body);
        return (response.json().prompt?.messages ?? [])
          .map((message: { content: string }) => message.content)
          .join("\n");
      },
      async panel() {
        const response = await app.inject({ method: "GET", url: `/api/chats/${chatId}/game-state` });
        assert.equal(response.statusCode, 200, response.body);
        return response.json();
      },
      async edit(target: { messageId: string; swipeIndex: number }, fields: Record<string, unknown>) {
        const response = await app.inject({
          method: "PATCH",
          url: `/api/chats/${chatId}/game-state`,
          payload: { ...target, ...fields, manual: true },
        });
        assert.equal(response.statusCode, 200, response.body);
      },
      async rerunTrackers(messageId: string) {
        const response = await app.inject({
          method: "POST",
          url: "/api/generate/retry-agents",
          payload: { chatId, agentTypes: trackerTypes, forMessageId: messageId },
        });
        assert.equal(response.statusCode, 200, response.body);
        assert.ok(!response.body.includes('"type":"error"'), response.body);
      },
      async lastAssistant() {
        const message = (await chats.listMessages(chatId)).filter((entry) => entry.role === "assistant").at(-1);
        assert.ok(message);
        return message;
      },
    };
  };

  /**
   * A1 committed at Old town, then a reply A2 whose trackers wrote wrong values, which the user
   * corrected in the Tracker Panel: Right place, mood-right, clue-right.
   */
  const setUpEditedReply = async (metadata: Record<string, unknown> = {}) => {
    const chat = await chats.create({
      name: "Tracker edit",
      mode: "roleplay",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, { enableAgents: true, activeAgentIds: trackerTypes, ...metadata });
    const a1 = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "We stand in the square." });
    assert.ok(a1);
    const a1StateId = await states.create({
      chatId: chat.id,
      messageId: a1.id,
      swipeIndex: 0,
      date: null,
      time: null,
      location: "Old town",
      weather: "Clear",
      temperature: null,
      worldCustomFields: [],
      presentCharacters: [{ characterId: "alice", name: "Alice", mood: "mood-calm" } as never],
      recentEvents: [],
      personaStats: null,
      playerStats: {
        stats: [],
        attributes: null,
        skills: {},
        inventory: [],
        activeQuests: [],
        status: "",
        customTrackerFields: [{ name: "Clue", value: "clue-south" }],
      },
    });
    await states.commit(a1StateId, chat.id);
    await chats.createMessage({ chatId: chat.id, role: "user", content: "We walk on." });
    const chatApi = api(chat.id);
    trackerOutputs = WRONG_VALUES;
    if (metadata.manualTrackers) {
      await chatApi.generate();
      await chatApi.rerunTrackers((await chatApi.lastAssistant()).id);
    } else {
      await chatApi.generate();
    }
    const a2 = await chatApi.lastAssistant();
    const target = { messageId: a2.id, swipeIndex: 0 };
    assert.deepEqual(summarize(await states.getByChatAndMessage(chat.id, a2.id, 0)), {
      location: "Wrong place",
      mood: "mood-wrong",
      clue: "clue-wrong",
    });

    // The Tracker Panel edits the row it shows, one field at a time.
    const shown = await chatApi.panel();
    assert.equal(shown.messageId, a2.id);
    await chatApi.edit(target, { location: "Right place" });
    await chatApi.edit(target, {
      presentCharacters: shown.presentCharacters.map((character: { characterId: string }) =>
        character.characterId === "alice" ? { ...character, mood: "mood-right" } : character,
      ),
    });
    await chatApi.edit(target, {
      playerStats: { ...shown.playerStats, customTrackerFields: [{ name: "Clue", value: "clue-right" }] },
    });
    const edited = await chatApi.panel();
    assert.deepEqual(summarize(edited), { location: "Right place", mood: "mood-right", clue: "clue-right" });
    assert.deepEqual(
      Object.keys(edited.manualOverrides ?? {}).sort(),
      ["location", "playerStats.customTrackerFields", "presentCharacters"],
      "only the values the user changed count as edits",
    );
    return { chat, chatApi, a1, a2, target };
  };

  // Neither the current row nor recent history has a portrait when a long-absent NPC returns.
  {
    const { chat, chatApi, target, a1 } = await setUpEditedReply();
    const upload = async (name = "Alice") => {
      const response = await app.inject({
        method: "POST",
        url: `/api/avatars/npc/${chat.id}`,
        payload: { name, avatar: "data:image/png;base64,iVBORw0KGgo=", scenePortrait: true },
      });
      assert.equal(response.statusCode, 200, response.body);
      return response.json().avatarPath as string;
    };
    const alice = (await chatApi.panel()).presentCharacters[0];
    /** The edit the tracker sends for a picked picture. */
    const pick = (row: { messageId: string; swipeIndex: number }, avatarPath: string) =>
      chatApi.edit(row, {
        presentCharacters: [{ ...alice, avatarPath }],
        npcPortraitPicks: [[alice.name, avatarPath]],
      });
    const picked = await upload();
    await pick(target, picked);
    const newer = await upload();
    await pick({ messageId: a1.id, swipeIndex: 0 }, newer);
    await chatApi.edit(target, { presentCharacters: [{ ...alice, avatarPath: picked, mood: "calm" }] });
    const late = await upload();
    assert.notEqual(late, newer, "a late upload writes another file");
    assert.equal((await chatApi.panel()).presentCharacters[0].avatarPath, picked, "an explicit snapshot wins");
    await chatApi.edit(target, {
      presentCharacters: [{ ...alice, characterId: "manual-alice", avatarPath: late }],
    });
    for (const id of [a1.id, target.messageId]) {
      await states.updateByMessage(id, 0, chat.id, { presentCharacters: [alice] });
    }
    assert.equal(
      (await chatApi.panel()).presentCharacters[0].avatarPath,
      newer,
      "a missing portrait uses the last pick",
    );
    trackerOutputs = NO_CHANGES;
    await chatApi.rerunTrackers(target.messageId);
    const stored = await states.getByChatAndMessage(chat.id, target.messageId, 0);
    assert.equal(JSON.parse(stored!.presentCharacters!)[0].avatarPath, newer, "a retry restores the pick");
    await states.updateByMessage(target.messageId, 0, chat.id, { presentCharacters: [] });
    await chats.createMessage({ chatId: chat.id, role: "user", content: "Alice returns." });
    trackerOutputs = { ...NO_CHANGES, "character-tracker": { presentCharacters: [{ name: "Alice", mood: "happy" }] } };
    await chatApi.generate();
    const next = await states.getByChatAndMessage(chat.id, (await chatApi.lastAssistant()).id, 0);
    assert.equal(JSON.parse(next!.presentCharacters!)[0].avatarPath, newer, "a new reply restores the pick");

    const savedPortrait = async (messageId: string) =>
      JSON.parse((await states.getByChatAndMessage(chat.id, messageId, 0))!.presentCharacters!)[0].avatarPath;
    const lastPick = async () => {
      const metadata = (await chats.getById(chat.id))!.metadata;
      return (typeof metadata === "string" ? JSON.parse(metadata) : metadata).trackerNpcPortraits.alice as {
        file: string;
        pickedAt: number;
      };
    };
    const fileOf = (path: string) => path.split("/").at(-1);

    // A mood edit also sends the picture its screen filled in for a row without one. That is not a new pick.
    await states.updateByMessage(a1.id, 0, chat.id, { presentCharacters: [alice] });
    const nextTarget = { messageId: next!.messageId, swipeIndex: 0 };
    const newest = await upload();
    await pick(nextTarget, newest);
    await chatApi.edit(
      { messageId: a1.id, swipeIndex: 0 },
      { presentCharacters: [{ ...alice, avatarPath: newer, mood: "tired" }] },
    );
    assert.equal((await lastPick()).file, fileOf(newest), "a mood edit with a filled-in picture keeps the last pick");

    // The tracker sends an edit again when the server saved the row but failed before the pick.
    await chats.patchMetadata(chat.id, {
      trackerNpcPortraits: { alice: { file: fileOf(newer)!, pickedAt: Date.now() - 60_000 } },
    });
    await pick(nextTarget, newest);
    assert.equal((await lastPick()).file, fileOf(newest), "an edit sent again records its pick though the row has it");
    const recorded = await lastPick();
    await pick(nextTarget, newest);
    assert.deepEqual(await lastPick(), recorded, "the last pick sent again keeps its time");
    await pick({ messageId: a1.id, swipeIndex: 0 }, newer);
    assert.deepEqual(await lastPick(), recorded, "an older edit sent again does not replace a newer pick");
    const heldUp = await upload();
    const meanwhile = await upload();
    await pick(nextTarget, meanwhile);
    await pick({ messageId: a1.id, swipeIndex: 0 }, heldUp);
    assert.equal(
      (await lastPick()).file,
      fileOf(meanwhile),
      "an edit held up on its first try is still the older pick",
    );
    const [older, latest] = [await upload(), await upload()];
    await chatApi.edit(nextTarget, {
      npcPortraitPicks: [
        ["Alice", latest],
        ["alice", older],
      ],
    });
    assert.equal((await lastPick()).file, fileOf(latest), "the newer of two picks in one edit wins in any order");
    const bobs = await upload("Bob");
    await chatApi.edit(nextTarget, { npcPortraitPicks: [[alice.name, bobs]] });
    assert.equal((await lastPick()).file, fileOf(latest), "a picture that is not this NPC's is ignored");

    // Picks are ordered by when their files were written, so no two uploads may share that time, also on a disk whose
    // clock moves in steps.
    const realStat = fs.statSync;
    for (const [uploads, stepMs] of [
      [40, 10],
      [4, 100],
    ] as const) {
      fs.statSync = ((...args: Parameters<typeof realStat>) => {
        const stats = realStat(...args);
        if (stats) stats.mtimeMs = Math.floor(Number(stats.mtimeMs) / stepMs) * stepMs;
        return stats;
      }) as typeof realStat;
      syncBuiltinESMExports();
      try {
        const burst = await Promise.all(Array.from({ length: uploads }, () => upload()));
        const writtenAt = burst.map(
          (path) => fs.statSync(join(store.dir, "avatars", "npc", chat.id, fileOf(path)!)).mtimeMs,
        );
        assert.equal(new Set(writtenAt).size, burst.length, `every upload has its own time, in steps of ${stepMs} ms`);
      } finally {
        fs.statSync = realStat;
        syncBuiltinESMExports();
      }
    }
    const proto = await upload("__proto__");
    await chatApi.edit(nextTarget, { npcPortraitPicks: [["__proto__", proto]] });
    const saved = (await chats.getById(chat.id))!.metadata;
    const { trackerNpcPortraits } = typeof saved === "string" ? JSON.parse(saved) : saved;
    assert.equal(
      Object.getOwnPropertyDescriptor(trackerNpcPortraits, "__proto__")?.value.file,
      fileOf(proto),
      "any name can have a pick",
    );

    // A picture picked on another message while a retry runs reaches a row that has none.
    for (const id of [a1.id, target.messageId, nextTarget.messageId]) {
      await states.updateByMessage(id, 0, chat.id, { presentCharacters: [alice] });
    }
    let duringRetry = "";
    trackerOutputs = NO_CHANGES;
    duringTrackerRun = async () => {
      duringRetry = await upload();
      await pick({ messageId: a1.id, swipeIndex: 0 }, duringRetry);
      await states.updateByMessage(a1.id, 0, chat.id, { presentCharacters: [alice] });
    };
    await chatApi.rerunTrackers(nextTarget.messageId);
    assert.ok(duringRetry, "the pick was made while the trackers ran");
    assert.equal(await savedPortrait(nextTarget.messageId), duringRetry, "a retry uses a pick made while it ran");

    // A picture picked while a reply is written goes to the reply before it; the new reply keeps it too.
    await chats.createMessage({ chatId: chat.id, role: "user", content: "Alice waves." });
    let duringReply = "";
    duringMainReply = async () => {
      duringReply = await upload();
      await pick(nextTarget, duringReply);
    };
    await chatApi.generate();
    const after = await chatApi.lastAssistant();
    assert.notEqual(after.id, nextTarget.messageId);
    assert.ok(duringReply, "the pick was made while the reply was written");
    assert.equal(await savedPortrait(after.id), duringReply, "a new reply keeps a pick made while it was written");

    // So do other trackers' rows when the Character Tracker is off, for NPCs and for cards' scene pictures.
    await chats.patchMetadata(chat.id, { activeAgentIds: ["world-state"] });
    const card = { characterId: "card-vera", name: "Vera", mood: "calm" };
    const shownPortraits = async () => {
      const [npc, vera] = (await chatApi.panel()).presentCharacters;
      return [npc.avatarPath, vera.scenePortraitPath ?? null];
    };
    let lastReply = after.id;
    await chatApi.edit({ messageId: lastReply, swipeIndex: 0 }, { presentCharacters: [alice, card] });
    for (const scenePortraitPath of [await upload("Vera"), null]) {
      await chats.createMessage({ chatId: chat.id, role: "user", content: "They wait." });
      const avatarPath = await upload();
      duringMainReply = async () => {
        // World State, run again on the reply before, replaces its row.
        const row = parseGameStateRow((await states.getByChatAndMessage(chat.id, lastReply, 0))!);
        await states.create({ ...row, chatId: chat.id, messageId: lastReply, swipeIndex: 0 });
        await chatApi.edit(
          { messageId: lastReply, swipeIndex: 0 },
          {
            presentCharacters: [
              { ...alice, avatarPath },
              { ...card, scenePortraitPath },
            ],
          },
        );
      };
      await chatApi.generate();
      const { id } = await chatApi.lastAssistant();
      assert.notEqual(id, lastReply);
      lastReply = id;
      assert.equal((await chatApi.panel()).messageId, id, "the new reply has its own row");
      assert.deepEqual(await shownPortraits(), [avatarPath, scenePortraitPath], "which keeps the pictures picked");
    }
  }

  // A regeneration can start from an edit made on a swipe other than the last, which may have no row of its own.
  {
    const { chat, chatApi, a2, target } = await setUpEditedReply();
    await chats.patchMetadata(chat.id, { activeAgentIds: ["world-state"] });
    const [alice] = (await chatApi.panel()).presentCharacters;
    const scenePortraitPath = `/api/avatars/npc/${chat.id}/scene-alice-12345678.png`;
    await chatApi.edit(target, { presentCharacters: [{ ...alice, scenePortraitPath }] });
    await chats.addSwipe(a2.id, "We walk on, slowly.");
    trackerOutputs = NO_CHANGES;
    await chatApi.regenerate(a2.id);
    const regenerated = await states.getByChatAndMessage(chat.id, a2.id, 2);
    assert.equal(
      JSON.parse(regenerated!.presentCharacters!)[0].scenePortraitPath,
      scenePortraitPath,
      "a regeneration keeps a picture picked on another swipe",
    );
  }

  const EDITED = ["Right place", "mood-right", "clue-right"];
  const STALE = ["Old town", "Wrong place", "mood-wrong", "clue-wrong"];

  // ── Regenerating the edited reply starts from the edit ──
  {
    const { chat, chatApi, a1, a2 } = await setUpEditedReply();
    const a1Before = await states.getByChatAndMessage(chat.id, a1.id, 0);

    assertShows(await chatApi.peekRegeneration(a2.id), ["Right place"], STALE, "Peek Prompt for a regeneration");
    trackerOutputs = NO_CHANGES;
    const first = await capture(() => chatApi.regenerate(a2.id));
    assertShows(first.main, ["Right place"], STALE, "regeneration main prompt");
    assertShows(first.trackers, EDITED, STALE, "regeneration tracker prompts");
    assert.deepEqual(summarize(await states.getByChatAndMessage(chat.id, a2.id, 1)), {
      location: "Right place",
      mood: "mood-right",
      clue: "clue-right",
    });

    // A generation that changes a value replaces the edit on its swipe.
    trackerOutputs = { ...NO_CHANGES, "world-state": { location: "Generated place" } };
    await chatApi.regenerate(a2.id);
    assert.equal(summarize(await chatApi.panel()).location, "Generated place");

    // The edit still corrects where the reply starts, and a value the trackers leave out keeps it
    // even though the swipe just before the new one says otherwise.
    trackerOutputs = NO_CHANGES;
    const again = await capture(() => chatApi.regenerate(a2.id));
    assertShows(again.trackers, EDITED, [...STALE, "Generated place"], "a later regeneration's tracker prompts");
    assert.deepEqual(summarize(await states.getByChatAndMessage(chat.id, a2.id, 3)), {
      location: "Right place",
      mood: "mood-right",
      clue: "clue-right",
    });

    // Each swipe still shows its own state.
    await chats.setActiveSwipe(a2.id, 2);
    assert.equal(summarize(await chatApi.panel()).location, "Generated place");
    await chats.setActiveSwipe(a2.id, 0);
    assert.deepEqual(summarize(await chatApi.panel()), {
      location: "Right place",
      mood: "mood-right",
      clue: "clue-right",
    });

    // The reply before keeps its own history.
    assert.deepEqual(await states.getByChatAndMessage(chat.id, a1.id, 0), a1Before);
  }

  // ── An edit on the reply before does not contradict the regenerated reply's edit ──
  {
    const { chatApi, a1, a2 } = await setUpEditedReply();
    await chatApi.edit({ messageId: a1.id, swipeIndex: 0 }, { location: "Earlier edit" });
    trackerOutputs = NO_CHANGES;
    const regen = await capture(() => chatApi.regenerate(a2.id));
    assertShows(regen.trackers, EDITED, ["Earlier edit", ...STALE], "tracker prompts after edits on two replies");
    assert.ok(!/manualOverrides\\?":\{[^}]*[0-9a-f]{16}/.test(regen.trackers), "edit fingerprints stay out of prompts");
  }

  // ── The newest edit wins, whichever swipe it was made on ──
  {
    const { chat, chatApi, a2 } = await setUpEditedReply();
    trackerOutputs = NO_CHANGES;
    await chatApi.regenerate(a2.id);
    await chatApi.edit({ messageId: a2.id, swipeIndex: 1 }, { location: "Older place" });
    await chats.setActiveSwipe(a2.id, 0);
    await chatApi.edit({ messageId: a2.id, swipeIndex: 0 }, { location: "Newest place" });
    assertShows(
      await chatApi.peekRegeneration(a2.id),
      ["Newest place"],
      ["Older place", ...STALE],
      "a regeneration after editing two swipes",
    );
    const regen = await capture(() => chatApi.regenerate(a2.id));
    assertShows(regen.main, ["Newest place"], ["Older place", ...STALE], "the regeneration's main prompt");
    assert.equal(summarize(await states.getByChatAndMessage(chat.id, a2.id, 2)).location, "Newest place");
    // The older swipe still shows its own value.
    assert.equal(summarize(await states.getByChatAndMessage(chat.id, a2.id, 1)).location, "Older place");
  }

  // ── Clear Trackers wipes the edits on every swipe, also of a value the cleared swipe already had empty ──
  {
    const { chat, chatApi, a2, target } = await setUpEditedReply();
    trackerOutputs = NO_CHANGES;
    await chatApi.regenerate(a2.id);
    await chats.setActiveSwipe(a2.id, 0);
    await chatApi.edit(target, { temperature: "temp-hot" });
    await chats.setActiveSwipe(a2.id, 1);
    // What the Clear Trackers button sends: no target, so it clears the swipe on screen.
    const cleared = await app.inject({
      method: "PATCH",
      url: `/api/chats/${chat.id}/game-state`,
      payload: {
        date: null,
        time: null,
        location: null,
        weather: null,
        temperature: null,
        worldCustomFields: [],
        presentCharacters: [],
        playerStats: { stats: [], attributes: null, skills: {}, inventory: [], activeQuests: [], status: "" },
        personaStats: [],
        manual: true,
        clearOverrides: true,
      },
    });
    assert.equal(cleared.statusCode, 200, cleared.body);
    assertShows(
      await chatApi.peekRegeneration(a2.id),
      ["Old town"],
      ["temp-hot", ...EDITED],
      "a regeneration after Clear Trackers",
    );

    // #10479: manual bar and pool edits store only rows the tracker can read back, or null.
    const patchRows = (payload: Record<string, unknown>) =>
      app.inject({
        method: "PATCH",
        url: `/api/chats/${chat.id}/game-state`,
        payload: { ...target, ...payload, manual: true },
      });
    const hp = { name: "HP", value: 3, max: 10, color: "#ef4444" };
    for (const key of ["personaStats", "personaPools"]) {
      for (const bad of [[{ name: "HP", value: 3, max: 10 }], [{ ...hp, value: "3" }], [{ ...hp, max: null }], "HP"]) {
        assert.equal((await patchRows({ [key]: bad })).statusCode, 400, `${key} rejects ${JSON.stringify(bad)}`);
      }
      const saved = await patchRows({ [key]: [hp] });
      assert.equal(saved.statusCode, 200, saved.body);
      assert.deepEqual(parseGameStateRow(saved.json())[key], [hp], `${key} keeps the saved maximum`);
      assert.equal((await patchRows({ [key]: null })).statusCode, 200);
    }
  }

  // ── A new message from the edited swipe starts from the edit ──
  {
    const { chat, chatApi, a2 } = await setUpEditedReply();
    trackerOutputs = NO_CHANGES;
    const next = await capture(() => chatApi.generate({ userMessage: "We look around." }));
    assertShows(next.main, ["Right place"], ["Wrong place"], "next message main prompt");
    assertShows(next.trackers, EDITED, ["Wrong place", "mood-wrong", "clue-wrong"], "next message tracker prompts");
    const a3 = await chatApi.lastAssistant();
    assert.notEqual(a3.id, a2.id);
    assert.deepEqual(summarize(await states.getByChatAndMessage(chat.id, a3.id, 0)), {
      location: "Right place",
      mood: "mood-right",
      clue: "clue-right",
    });
  }

  // ── A tracker run that keeps a value keeps its edit; one that changes it retires that edit only ──
  {
    const { chatApi, a2 } = await setUpEditedReply();
    trackerOutputs = NO_CHANGES;
    await chatApi.generate({ continueMessageId: a2.id });
    assertShows(await chatApi.peekRegeneration(a2.id), ["Right place"], STALE, "regeneration after a continuation");

    trackerOutputs = { ...NO_CHANGES, "world-state": { location: "Rerun place" } };
    await chatApi.rerunTrackers(a2.id);
    assert.equal(summarize(await chatApi.panel()).location, "Rerun place");
    assertShows(
      await chatApi.peekRegeneration(a2.id),
      ["Old town"],
      ["Right place", "Rerun place", "Wrong place"],
      "regeneration after a re-run",
    );
    // A tracker that later writes the edited value again does not bring the retired edit back.
    trackerOutputs = { ...NO_CHANGES, "world-state": { location: "Right place" } };
    await chatApi.rerunTrackers(a2.id);
    assertShows(await chatApi.peekRegeneration(a2.id), ["Old town"], ["Right place"], "a retired edit");
    trackerOutputs = NO_CHANGES;
    const regen = await capture(() => chatApi.regenerate(a2.id));
    assertShows(regen.trackers, ["mood-right", "clue-right"], ["mood-wrong", "clue-wrong"], "untouched edits");
  }

  // ── Deleting the edited swipe or reply drops the edit ──
  {
    const { chat, chatApi, a2 } = await setUpEditedReply();
    trackerOutputs = { ...NO_CHANGES, "world-state": { location: "Generated place" } };
    await chatApi.regenerate(a2.id);
    const removed = await app.inject({ method: "DELETE", url: `/api/chats/${chat.id}/messages/${a2.id}/swipes/0` });
    assert.equal(removed.statusCode, 200, removed.body);
    assertShows(
      await chatApi.peekRegeneration(a2.id),
      ["Old town"],
      ["Right place"],
      "after deleting the edited swipe",
    );

    const other = await setUpEditedReply();
    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/chats/${other.chat.id}/messages/${other.a2.id}`,
    });
    assert.equal(deleted.statusCode, 200, deleted.body);
    trackerOutputs = NO_CHANGES;
    const fresh = await capture(() => other.chatApi.generate());
    assertShows(fresh.trackers, ["Old town"], ["Right place", "mood-right", "clue-right"], "after deleting the reply");
  }

  // ── Branches carry an edit only when they include the edited reply ──
  {
    const { chat, a1, a2 } = await setUpEditedReply();
    const branch = async (upToMessageId: string) => {
      const response = await app.inject({
        method: "POST",
        url: `/api/chats/${chat.id}/branch`,
        payload: { upToMessageId },
      });
      assert.equal(response.statusCode, 200, response.body);
      const branchId = response.json().id as string;
      assert.ok(branchId);
      await chats.patchMetadata(branchId, { enableAgents: true, activeAgentIds: trackerTypes });
      return api(branchId);
    };
    trackerOutputs = NO_CHANGES;
    const before = await branch(a1.id);
    await chats.createMessage({ chatId: (await before.lastAssistant()).chatId, role: "user", content: "Elsewhere." });
    const elsewhere = await capture(() => before.generate());
    assertShows(
      elsewhere.trackers,
      ["Old town"],
      ["Right place", "mood-right", "clue-right"],
      "a branch before the edit",
    );

    const including = await branch(a2.id);
    const copied = await including.lastAssistant();
    const copiedRegen = await capture(() => including.regenerate(copied.id));
    assertShows(copiedRegen.trackers, EDITED, STALE, "a branch that includes the edited reply");
  }

  // ── Manual trackers: the regenerated swipe keeps the edit for the panel and the next message ──
  {
    const { chat, chatApi, a2 } = await setUpEditedReply({ manualTrackers: true });
    trackerPrompts = [];
    await chatApi.regenerate(a2.id);
    assert.equal(trackerPrompts.length, 0, "manual trackers do not run on their own");
    assert.deepEqual(summarize(await chatApi.panel()), {
      location: "Right place",
      mood: "mood-right",
      clue: "clue-right",
    });
    const next = await capture(() => chatApi.generate({ userMessage: "Onwards." }));
    assertShows(next.main, ["Right place"], STALE, "the next message after a manual-tracker regeneration");
    assert.equal((await chatApi.lastAssistant()).chatId, chat.id);
  }

  /** #9697: a Roleplay chat whose last reply has Alice in the scene, followed by the user's message. */
  const setUpScene = async (metadata: Record<string, unknown> = {}) => {
    const chat = await chats.create({
      name: "Tracker swipes",
      mode: "roleplay",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, { enableAgents: true, activeAgentIds: trackerTypes, ...metadata });
    const a1 = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "We stand in the square." });
    assert.ok(a1);
    const a1StateId = await states.create({
      chatId: chat.id,
      messageId: a1.id,
      swipeIndex: 0,
      date: null,
      time: null,
      location: "Old town",
      weather: "Clear",
      temperature: null,
      worldCustomFields: [],
      presentCharacters: [{ characterId: "alice", name: "Alice", mood: "mood-calm" } as never],
      recentEvents: [],
      personaStats: null,
      playerStats: null,
    });
    await states.commit(a1StateId, chat.id);
    await chats.createMessage({ chatId: chat.id, role: "user", content: "We walk on." });
    return { chat, chatApi: api(chat.id) };
  };
  // The tracker's incremental reply: this telling's own newcomer, nothing removed, because it was
  // shown the scene before the reply, where the other tellings' newcomers never were.
  const arrives = (name: string) => ({
    ...NO_CHANGES,
    "character-tracker": { presentCharacters: { updates: [{ name, mood: "mood-new" }] } },
  });
  const presentOn = async (chatId: string, messageId: string, swipeIndex: number) => {
    const row = await states.getByChatAndMessage(chatId, messageId, swipeIndex);
    assert.ok(row, `swipe ${swipeIndex} has a tracker snapshot`);
    return parseGameStateRow(row).presentCharacters;
  };

  // ── #9697: a regenerated swipe's trackers start from where the reply began, not from the swipe it replaces ──
  {
    const { chat, chatApi } = await setUpScene();
    const present = (swipeIndex: number) => presentOn(chat.id, a2.id, swipeIndex);
    const names = async (swipeIndex: number) => (await present(swipeIndex)).map((character) => character.name);

    trackerOutputs = arrives("Brakka");
    await chatApi.generate();
    const a2 = await chatApi.lastAssistant();
    trackerOutputs = arrives("Corvin");
    await chatApi.regenerate(a2.id);
    trackerOutputs = arrives("Dagny");
    await chatApi.regenerate(a2.id);
    assert.deepEqual(await names(0), ["Alice", "Brakka"]);
    assert.deepEqual(await names(1), ["Alice", "Corvin"], "the second swipe drops the first swipe's NPC");
    assert.deepEqual(await names(2), ["Alice", "Dagny"], "the third swipe drops both earlier swipes' NPCs");

    // Locks set on the swipe being replaced still hold on the new one.
    const swipe2 = await present(2);
    const dagnyIndex = swipe2.findIndex((character) => character.name === "Dagny");
    await chatApi.edit(
      { messageId: a2.id, swipeIndex: 2 },
      {
        location: "Locked place",
        fieldLocks: {
          [worldTrackerLockKey("location")]: true,
          [characterTrackerLockKey(swipe2[dagnyIndex], dagnyIndex, "mood")]: true,
        },
      },
    );
    trackerOutputs = { ...arrives("Eira"), "world-state": { location: "Elsewhere" } };
    await chatApi.regenerate(a2.id);
    assert.deepEqual(await names(3), ["Alice", "Dagny", "Eira"], "a locked NPC stays; unlocked ones do not");
    const swipe3 = parseGameStateRow((await states.getByChatAndMessage(chat.id, a2.id, 3))!);
    assert.equal(swipe3.location, "Locked place", "the location lock holds against the tracker");
    assert.equal(swipe3.fieldLocks?.[worldTrackerLockKey("location")], true, "the new swipe keeps the lock");

    // Keeping the last swipe: the next reply's scene holds its characters only.
    trackerOutputs = NO_CHANGES;
    const next = await capture(() => chatApi.generate({ userMessage: "We look around." }));
    assertShows(next.main, ["Dagny", "Eira"], ["Brakka", "Corvin"], "the next reply after three swipes");

    // A Tracker Panel edit made on the swipe being replaced while the new one is written carries into it too.
    const a3 = await chatApi.lastAssistant();
    duringMainReply = () => chatApi.edit({ messageId: a3.id, swipeIndex: 0 }, { time: "Edited mid-reply" });
    await chatApi.regenerate(a3.id);
    assert.equal(duringMainReply, null, "the edit was made while the reply was written");
    assert.equal(
      parseGameStateRow((await states.getByChatAndMessage(chat.id, a3.id, 1))!).time,
      "Edited mid-reply",
      "an edit made during the regeneration carries into the new swipe",
    );
  }

  // ── #9697: a Roleplay chat played by a ruleset saves each swipe's sheets first, from the same start ──
  {
    const definition = readFileSync(
      new URL("../../../docs/examples/rulesets/gravewatch.json", import.meta.url),
      "utf8",
    );
    const { id, version } = JSON.parse(definition) as { id: string; version: string };
    await createGameRulesetsStorage(db).put({ rulesetId: `local/${id}`, version, sourceKind: "local", definition });
    // Without World State, the Character Tracker merges onto the row the sheet save already wrote.
    const { chat, chatApi } = await setUpScene({
      activeAgentIds: ["character-tracker"],
      gameRuleset: { id: `local/${id}`, version, packageId: null, options: {} },
    });
    trackerOutputs = arrives("Brakka");
    await chatApi.generate();
    const a2 = await chatApi.lastAssistant();
    trackerOutputs = arrives("Corvin");
    await chatApi.regenerate(a2.id);
    assert.deepEqual(
      (await presentOn(chat.id, a2.id, 1)).map((character) => character.name),
      ["Alice", "Corvin"],
      "a ruleset swipe drops the first swipe's NPC",
    );

    // The sheet save writes a new reply's row before any tracker runs, so that row needs the pictures too.
    await chats.patchMetadata(chat.id, { activeAgentIds: [] });
    const shown = await chatApi.panel();
    const [alice] = shown.presentCharacters;
    const scenePortraitPath = `/api/avatars/npc/${chat.id}/scene-alice-12345678.png`;
    await chats.createMessage({ chatId: chat.id, role: "user", content: "Alice waves." });
    duringMainReply = () =>
      chatApi.edit(
        { messageId: shown.messageId, swipeIndex: shown.swipeIndex },
        { presentCharacters: [{ ...alice, scenePortraitPath }] },
      );
    await chatApi.generate();
    const a3 = await chatApi.lastAssistant();
    assert.notEqual(a3.id, a2.id);
    assert.equal(
      ((await presentOn(chat.id, a3.id, 0))[0] as Record<string, unknown>).scenePortraitPath,
      scenePortraitPath,
      "a ruleset reply keeps a picture picked while it was written",
    );
  }

  // #10479: pools share the bars' first-reply regeneration and lock remapping.
  {
    const mp = { name: "MP", value: 300, max: 350, color: "#3b82f6" };
    const hp = { name: "HP", value: 80, max: 100, color: "#ef4444" };
    const spent = { ...mp, value: 125 };
    for (const locked of [false, true]) {
      const baseline = regeneratedSwipeTrackerBase(
        null,
        { personaPools: [spent, hp], fieldLocks: locked ? { [personaPoolTrackerLockKey(mp, "value", 0)]: true } : {} },
        null,
        [mp, hp],
      )!;
      assert.deepEqual(baseline.personaPools, [locked ? spent : mp, hp]);
      const patch = buildLockedPersonaTrackerPatch({
        stats: undefined,
        configuredBars: [],
        pools: { updates: [{ name: "mp", value: 500 }] },
        configuredPools: [mp, hp],
        hasPools: true,
        status: "",
        snapshot: baseline,
        lockState: parseGameStateRow(baseline),
      });
      assert.deepEqual(JSON.parse(patch.updates.personaPools ?? JSON.stringify(baseline.personaPools)), [
        locked ? spent : { ...mp, value: 350 },
        hp,
      ]);
    }
    assert.deepEqual(
      regeneratedSwipeTrackerBase({ personaPools: "[]" }, { personaPools: "[]" }, null, [mp, hp])!.personaPools,
      [],
    );
    assert.equal(regeneratedSwipeTrackerBase(null, { personaPools: [mp] })!.personaPools, null);
    const prior = { ...mp, value: 400, max: 500 };
    const renamed = { ...mp, name: "mp", max: 200 };
    const originalLocks = { [personaPoolTrackerLockKey(prior, "value", 0)]: true };
    const hidden = { [personaPoolTrackerLockKey(prior, "max", 0)]: true };
    const seeded = regeneratedSwipeTrackerBase(
      null,
      { personaPools: [prior], fieldLocks: originalLocks, hiddenTrackerFields: hidden },
      null,
      [renamed],
    )!;
    assert.deepEqual(seeded.personaPools, [{ ...renamed, value: 400, max: 500 }]);
    assert.deepEqual(seeded.fieldLocks, { [personaPoolTrackerLockKey(renamed, "value", 0)]: true });
    assert.deepEqual(seeded.hiddenTrackerFields, { [personaPoolTrackerLockKey(renamed, "max", 0)]: true });
    // #11760: a chat that already has its bars keeps the locked row's name, which its lock keys hold.
    for (const [key, lockKey] of [
      ["personaPools", personaPoolTrackerLockKey],
      ["personaStats", personaStatTrackerLockKey],
    ] as const) {
      const fieldLocks = { [lockKey(spent, "value", 0)]: true };
      const kept = regeneratedSwipeTrackerBase(
        { [key]: [renamed, hp] },
        { [key]: [spent, hp], fieldLocks },
        [mp],
        [mp],
      )!;
      assert.deepEqual([kept[key], kept.fieldLocks], [[{ ...renamed, name: "MP", value: 125 }, hp], fieldLocks], key);
    }
  }

  // ── #10479: first-reply regeneration starts persona custom fields from the configured names, never [].
  {
    const feared = { name: "Reputation", value: "Feared" };
    const replaced = { playerStats: { personaCustomFields: [feared] } };
    const customFieldsOf = (row: Record<string, unknown> | null) =>
      parseGameStateRow(row ?? {}).playerStats?.personaCustomFields;
    const configured = [{ name: "Reputation", value: "" }];
    assert.deepEqual(customFieldsOf(regeneratedSwipeTrackerBase(null, replaced, null, null, configured)), configured);
    const lockedRow = regeneratedSwipeTrackerBase(
      null,
      { ...replaced, fieldLocks: { [personaCustomFieldTrackerLockKey(feared, "value", 0)]: true } },
      null,
      null,
      configured,
    );
    assert.deepEqual(customFieldsOf(lockedRow), [feared], "a locked value still comes over");
    assert.deepEqual(
      customFieldsOf(
        regeneratedSwipeTrackerBase({ playerStats: { personaCustomFields: [] } }, replaced, null, null, configured),
      ),
      [],
      "a chat that removed every field keeps that",
    );
  }

  // ── #10445: first-reply regeneration initializes bars without resurrecting HUD deletions.
  {
    const energy = { name: "Energy", value: 100, max: 100, color: "#22c55e" };
    const mana = { name: "Mana", value: 50, max: 200, color: "#123456" };
    const discardedEnergy = { ...energy, value: 30 };
    for (const locked of [false, true]) {
      const replaced = {
        personaStats: JSON.stringify([discardedEnergy, mana]),
        fieldLocks: locked ? { [personaStatTrackerLockKey(energy, "value", 0)]: true } : {},
      };
      const baseline = regeneratedSwipeTrackerBase(null, replaced, [energy, mana])!;
      const patch = buildLockedPersonaTrackerPatch({
        stats: { updates: [{ name: "Energy", value: 80 }] },
        configuredBars: [energy, mana],
        status: "",
        snapshot: baseline,
        lockState: parseGameStateRow(baseline),
      });
      assert.deepEqual(JSON.parse(patch.updates.personaStats ?? JSON.stringify(baseline.personaStats)), [
        { ...energy, value: locked ? 30 : 80 },
        mana,
      ]);
      const deleted = regeneratedSwipeTrackerBase({ personaStats: "[]" }, { personaStats: "[]" }, [energy, mana])!;
      const deletedPatch = buildLockedPersonaTrackerPatch({
        stats: [{ name: "Energy", value: 80 }],
        configuredBars: [energy, mana],
        status: "",
        snapshot: deleted,
        lockState: parseGameStateRow(deleted),
      });
      assert.equal(deletedPatch.changed, false);
      assert.deepEqual(deleted.personaStats, []);
    }
    assert.equal(regeneratedSwipeTrackerBase(null, { personaStats: JSON.stringify([energy]) })!.personaStats, null);
    const prior = { ...energy, value: 150, max: 200 };
    const valueLocked = regeneratedSwipeTrackerBase(
      null,
      {
        personaStats: [prior],
        fieldLocks: { [personaStatTrackerLockKey(prior, "value", 0)]: true },
      },
      [energy],
    )!;
    assert.deepEqual(valueLocked.personaStats, [prior], "a smaller card max does not invalidate a locked total");
    const maxLocked = regeneratedSwipeTrackerBase(
      null,
      {
        personaStats: [prior],
        fieldLocks: { [personaStatTrackerLockKey(prior, "max", 0)]: true },
      },
      [{ ...energy, value: 250, max: 300 }],
    )!;
    assert.deepEqual(maxLocked.personaStats, [{ ...prior, value: 200 }], "an unlocked total respects the locked max");
    const renamed = { ...energy, name: "energy" };
    const renamedLocked = regeneratedSwipeTrackerBase(
      null,
      { personaStats: [prior], fieldLocks: { [personaStatTrackerLockKey(prior, "value", 0)]: true } },
      [renamed],
    )!;
    assert.deepEqual(renamedLocked.personaStats, [{ ...renamed, value: 150, max: 200 }]);
    assert.equal(
      (renamedLocked.fieldLocks as Record<string, boolean>)[personaStatTrackerLockKey(renamed, "value", 0)],
      true,
    );
    assert.equal(
      buildLockedPersonaTrackerPatch({
        stats: { updates: [{ name: "energy", value: 10 }] },
        configuredBars: [renamed],
        status: "",
        snapshot: renamedLocked,
        lockState: parseGameStateRow(renamedLocked),
      }).changed,
      false,
      "the renamed lock also protects the next tracker write",
    );
    const spaced = { ...prior, name: "A  B" };
    const compact = { ...energy, name: "A B", value: 60 };
    const reordered = regeneratedSwipeTrackerBase(
      null,
      { personaStats: [spaced, compact], fieldLocks: { [personaStatTrackerLockKey(spaced, "value", 0)]: true } },
      [compact, { ...spaced, value: 100, max: 100 }],
    )!;
    assert.deepEqual(
      reordered.personaStats,
      [compact, spaced],
      "internal whitespace does not transfer a lock to another bar",
    );
    const second = { ...prior, value: 250, max: 300 };
    const duplicates = regeneratedSwipeTrackerBase(
      null,
      { personaStats: [prior, second], fieldLocks: { [personaStatTrackerLockKey(prior, "value", 0)]: true } },
      [energy, energy],
    )!;
    assert.deepEqual(duplicates.personaStats, [prior, second], "duplicate rows retain their own source maxima");
    const lowerCase = { ...energy, name: "energy" };
    const originalLocks = { [personaStatTrackerLockKey(energy, "value", 0)]: true };
    const originalHidden = { [personaStatTrackerLockKey(energy, "max", 0)]: true };
    const caseDistinct = regeneratedSwipeTrackerBase(
      null,
      { personaStats: [energy, lowerCase], fieldLocks: originalLocks, hiddenTrackerFields: originalHidden },
      [energy, lowerCase],
    )!;
    assert.deepEqual(caseDistinct.personaStats, [energy, lowerCase]);
    assert.deepEqual(caseDistinct.fieldLocks, originalLocks, "a second case-distinct bar cannot steal the first lock");
    assert.deepEqual(caseDistinct.hiddenTrackerFields, originalHidden, "hidden fields stay on their source bar");
    const swappedCase = regeneratedSwipeTrackerBase(
      null,
      { personaStats: [energy, lowerCase], fieldLocks: originalLocks, hiddenTrackerFields: originalHidden },
      [lowerCase, energy],
    )!;
    assert.deepEqual(swappedCase.fieldLocks, { [personaStatTrackerLockKey(lowerCase, "value", 0)]: true });
    assert.deepEqual(swappedCase.hiddenTrackerFields, { [personaStatTrackerLockKey(lowerCase, "max", 0)]: true });
    const upper = { ...energy, value: 20 };
    const lowerOverMax = { ...lowerCase, value: 150 };
    const appendedLocks = { [personaStatTrackerLockKey(lowerOverMax, "value", 1)]: true };
    const appendedHidden = { [personaStatTrackerLockKey(upper, "max", 0)]: true };
    const appended = regeneratedSwipeTrackerBase(
      null,
      { personaStats: [upper, lowerOverMax], fieldLocks: appendedLocks, hiddenTrackerFields: appendedHidden },
      [mana],
    )!;
    assert.deepEqual(appended.personaStats, [mana, { ...lowerOverMax, max: 150 }]);
    assert.deepEqual(appended.fieldLocks, appendedLocks, "an appended locked row keeps its actual source key");
    assert.deepEqual(appended.hiddenTrackerFields, appendedHidden, "a discarded bar's hidden field is not transferred");
  }

  // ── #9697: the replaced swipe lends locked rows by id or name only, also to a list the start row lacks ──
  {
    const quest = { name: "Escort the merchant", completed: false, objectives: [] };
    const replaced = {
      worldCustomFields: [
        { name: "Mood", value: "tense" },
        { name: "Storm", value: "rolling in" },
      ],
      presentCharacters: [
        { name: "Brakka", mood: "angry", customFields: { Scar: "right cheek", Secret: "owes a debt", Oath: "sworn" } },
        { name: "Alice", mood: "tense", customFields: { Rumor: "a spy" } },
      ],
      personaStats: [{ name: "Focus", value: 3, max: 10 }],
      playerStats: { status: "", inventory: [{ name: "Shield", quantity: 1 }], activeQuests: [quest] },
      fieldLocks: {
        [characterTrackerLockKey({ name: "Brakka" }, 0, "mood")]: true,
        [characterCustomFieldTrackerLockKey({ name: "Brakka" }, 0, "Oath", "value")]: true,
        [questTrackerLockKey(quest, 0, "name")]: true,
        [personaStatTrackerLockKey({ name: "Focus" }, "value", 0)]: true,
      },
    };
    const regenerated = (start: Record<string, unknown>) =>
      parseGameStateRow(regeneratedSwipeTrackerBase(start, replaced)!);
    const names = (rows: { name?: string }[] | null | undefined) => rows?.map((row) => row.name);

    const swipe = regenerated({
      worldCustomFields: [{ name: "Mood", value: "calm" }],
      presentCharacters: [
        { name: "Alice", mood: "calm" },
        { name: "Brakka", mood: "calm", customFields: { Scar: "left cheek" } },
      ],
      playerStats: {
        status: "",
        inventory: [{ name: "Sword", quantity: 1 }],
        activeQuests: [{ name: "Find the ring", completed: false, objectives: [] }],
      },
    });
    assert.deepEqual(
      swipe.worldCustomFields.map((field) => [field.name, field.value]),
      [["Mood", "calm"]],
      "an unlocked world field of the replaced swipe stays behind",
    );
    assert.deepEqual(
      swipe.presentCharacters.map((character) => [character.name, character.mood]),
      [
        ["Alice", "calm"],
        ["Brakka", "angry"],
      ],
      "a locked NPC keeps its value without pushing out the NPC at its position",
    );
    assert.deepEqual(
      swipe.presentCharacters.map((character) => character.customFields),
      [undefined, { Scar: "left cheek", Oath: "sworn" }],
      "an NPC keeps its own custom fields and the locked ones, not the replaced swipe's others",
    );
    assert.deepEqual(
      names(swipe.playerStats?.activeQuests),
      ["Find the ring", "Escort the merchant"],
      "a locked quest joins the start row's quests",
    );
    assert.deepEqual(names(swipe.playerStats?.inventory), ["Sword"], "an unlocked item stays behind");
    assert.deepEqual(names(swipe.personaStats), ["Focus"], "a locked persona stat comes over to a row without any");

    const firstReply = regenerated({});
    assert.deepEqual(
      names(firstReply.playerStats?.activeQuests),
      ["Escort the merchant"],
      "a locked quest comes over to a row without quests",
    );
    assert.deepEqual(names(firstReply.presentCharacters), ["Brakka"]);
  }

  // Persona outfit and custom fields borrow only the replaced swipe's locked values (#10479).
  {
    const reputation = { name: "Reputation", value: "trusted" };
    const goal = { name: "Goal", value: "discarded" };
    for (const start of [
      null,
      {},
      {
        playerStats: {
          status: "Ready",
          personaOutfit: "Armor",
          personaCustomFields: [{ ...reputation, value: "unknown" }],
        },
      },
    ]) {
      const locks = {
        [personaOutfitTrackerLockKey()]: true,
        [personaCustomFieldTrackerLockKey(reputation, "value", 0)]: true,
      };
      const base = regeneratedSwipeTrackerBase(start, {
        playerStats: {
          status: "discarded",
          personaOutfit: "Ballgown",
          personaCustomFields: [reputation, goal],
        },
        fieldLocks: locks,
      })!;
      const state = parseGameStateRow(base);
      assert.equal(state.playerStats?.personaOutfit, "Ballgown");
      assert.deepEqual(state.playerStats?.personaCustomFields, [reputation]);
      assert.deepEqual(state.fieldLocks, locks);
      const patch = buildLockedPersonaTrackerPatch({
        stats: undefined,
        configuredBars: [],
        status: "",
        hasStatus: false,
        outfit: "Armor",
        hasOutfit: true,
        customFields: { updates: [{ name: "reputation", value: "hated" }] },
        hasCustomFields: true,
        configuredCustomFields: [
          { name: "Reputation", value: "" },
          { name: "Goal", value: "" },
        ],
        snapshot: base,
        lockState: state,
      });
      assert.equal(patch.changed, false, "regenerated values stay locked on the next write");
      assert.deepEqual(patch.patch, {});
      assert.deepEqual(patch.updates, {});
    }
  }

  // ── #11937: a bar's minimum comes from the persona's card. The agent and a manual edit stay inside it, and the saved
  // rows keep their shape. A bar without one takes what was typed, as before.
  {
    const warmth = { name: "Warmth", value: 0, max: 100, color: "#22c55e" };
    const energy = { name: "Energy", value: 50, max: 100, color: "#22c55e" };
    const cardBars = [{ ...warmth, min: -100, trackingNote: "Cold to hot.", ranges: [] }, energy];
    const answer = (value: number) => {
      const patch = buildLockedPersonaTrackerPatch({
        stats: {
          updates: [
            { name: "warmth", value },
            { name: "Energy", value },
          ],
        },
        configuredBars: cardBars,
        status: "",
        snapshot: { personaStats: [warmth, energy] },
        lockState: null,
      });
      return JSON.parse(patch.updates.personaStats!).map((row: { value: number }) => row.value);
    };
    assert.deepEqual(answer(-40), [-40, 0]);
    assert.deepEqual(answer(-400), [-100, 0]);
    assert.deepEqual(answer(400), [100, 100]);

    const persona = await createCharactersStorage(db).createPersona({
      persona: { name: "Ylva", description: "", personaStats: { enabled: true, bars: cardBars } },
    });
    const chat = await chats.create({
      name: "Bar minimum",
      mode: "roleplay",
      characterIds: [],
      personaId: persona!.id,
      connectionId: connection.id,
    });
    const patchStats = async (rows: unknown[]) => {
      const response = await app.inject({
        method: "PATCH",
        url: `/api/chats/${chat!.id}/game-state`,
        payload: { personaStats: rows, manual: true },
      });
      assert.equal(response.statusCode, 200, response.body);
      return parseGameStateRow(response.json()).personaStats;
    };
    assert.deepEqual(
      await patchStats([
        { ...cardBars[0], value: -400 },
        { ...energy, value: 180 },
      ]),
      [
        { ...warmth, value: -100 },
        { ...energy, value: 180 },
      ],
    );
  }

  // ── #11941: "Sync from card" adds what the cards have, takes a bar's maximum and color, and keeps every value ──
  {
    const cards = createCharactersStorage(db);
    const persona = await cards.createPersona({
      data: {
        name: "Player",
        extensions: {
          personaStats: {
            enabled: true,
            bars: [
              { name: "Health", value: 90, max: 100, color: "#ef4444" },
              { name: "Focus", value: 5, max: 10, color: "#3b82f6" },
              { name: "Mana", value: 30, max: 40, color: "#8b5cf6" },
              { name: "HEALTH", value: 5, max: 20, color: "#ffffff" },
              { name: " ", value: 1, max: 2, color: "#ffffff" },
              { name: "Standing", value: 0, max: 100, color: "#eab308", min: -100 },
              { name: "Grudge", value: 0, max: 100, color: "#f97316", min: -100 },
              { name: "Warmth", value: 0, max: 100, color: "#ec4899", min: 10 },
            ],
          },
          trackerCustomFieldDefaults: [
            { name: "Injuries", value: "None", trackingNote: "Only what still hurts." },
            { name: "Reputation", value: "Unknown" },
          ],
        },
      },
    } as never);
    const vera = await cards.create({
      name: "Vera",
      extensions: {
        trackerCustomFieldDefaults: [
          { name: "Scar", value: "left hand" },
          { name: "Oath", value: "unsworn" },
        ],
      },
    } as never);
    assert.ok(persona && vera);
    await agents.create({
      type: "persona-stats",
      name: "Persona Stats",
      phase: "post_processing",
      connectionId: connection.id,
      settings: { personaFieldsOn: ["status", "stats", "customFields"], personaCustomFields: ["Reputation", "Rank"] },
    });
    const chat = await chats.create({
      name: "Card sync",
      mode: "roleplay",
      characterIds: [vera.id],
      personaId: persona.id,
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(chat);
    const activate = (activeAgentIds: string[]) => chats.patchMetadata(chat.id, { enableAgents: true, activeAgentIds });
    const syncCards = async () => {
      const response = await app.inject({ method: "POST", url: `/api/chats/${chat.id}/game-state/sync-from-cards` });
      assert.equal(response.statusCode, 200, response.body);
      return response.json();
    };
    const upToDate = { added: [], updated: [] };
    await activate(["persona-stats", "character-tracker"]);
    assert.deepEqual(await syncCards(), upToDate, "a chat without trackers has nothing to sync yet");

    const reply = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "They camp." });
    assert.ok(reply);
    const lucky = { name: "Luck", value: 2, max: 3, color: "#22c55e" };
    const focus = { name: "Focus", value: 14, max: 20, color: "#000000" };
    // Told apart from "health" by case, and typed past a maximum that is still the card's.
    const spirit = { name: "HEALTH", value: 25, max: 20, color: "#ffffff" };
    const standing = { name: "Standing", value: -40, max: 100, color: "#eab308" };
    const grudge = { name: "Grudge", value: -50, max: 100, color: "#f97316" };
    const guest = { characterId: "guest", name: "Guest", mood: "wary", customFields: { Debt: "large" } };
    await states.create({
      chatId: chat.id,
      messageId: reply.id,
      swipeIndex: 0,
      date: null,
      time: null,
      location: "Camp",
      weather: null,
      temperature: null,
      worldCustomFields: [],
      presentCharacters: [
        { characterId: vera.id, name: "Vera", mood: "calm", customFields: { scar: "healed" } },
        guest,
      ] as never,
      recentEvents: [],
      personaStats: [
        { name: "health", value: 130, max: 150, color: "#111111" },
        lucky,
        focus,
        spirit,
        standing,
        grudge,
      ],
      playerStats: {
        stats: [],
        attributes: null,
        skills: {},
        inventory: [],
        activeQuests: [],
        status: "Tired",
        personaCustomFields: [{ name: "reputation", value: "Feared" }],
      },
    });
    const chatApi = api(chat.id);
    await chatApi.edit(
      { messageId: reply.id, swipeIndex: 0 },
      {
        fieldLocks: {
          [personaStatTrackerLockKey(focus, "value", 2)]: true,
          [personaStatTrackerLockKey(focus, "max", 2)]: true,
          [personaStatTrackerLockKey(grudge, "value", 5)]: true,
        },
      },
    );

    await activate(["world-state"]);
    assert.deepEqual(await syncCards(), upToDate, "a chat without the trackers that read cards stays as it is");
    await activate(["persona-stats", "character-tracker"]);
    assert.deepEqual(await syncCards(), {
      added: ["Mana", "Warmth", "Rank", "Injuries", "Oath (Vera)"],
      updated: ["health", "Focus"],
    });
    const synced = await chatApi.panel();
    assert.equal(synced.messageId, reply.id);
    assert.deepEqual(synced.personaStats, [
      { name: "health", value: 100, max: 100, color: "#ef4444" },
      lucky,
      { ...focus, color: "#3b82f6" },
      spirit,
      standing,
      grudge,
      { name: "Mana", value: 30, max: 40, color: "#8b5cf6" },
      { name: "Warmth", value: 10, max: 100, color: "#ec4899" },
    ]);
    assert.deepEqual(synced.playerStats.personaCustomFields, [
      { name: "reputation", value: "Feared" },
      { name: "Rank", value: "" },
      { name: "Injuries", value: "None" },
    ]);
    assert.equal(synced.playerStats.status, "Tired");
    assert.deepEqual(synced.presentCharacters[0].customFields, { scar: "healed", Oath: "unsworn" });
    assert.deepEqual(synced.presentCharacters[1], guest, "a character without a card stays as it is");
    assert.deepEqual(
      Object.keys(synced.manualOverrides ?? {}).sort(),
      ["personaStats", "playerStats.personaCustomFields", "presentCharacters"],
      "a regenerated reply keeps the sync, like any other edit",
    );
    assert.deepEqual(await syncCards(), upToDate);

    // #11937: a higher minimum on the card raises a value below it, but not a locked one.
    const extensions = structuredClone((await cards.getPersona(persona.id))!.data.extensions) as any;
    for (const bar of extensions.personaStats.bars) if (bar.min !== undefined) bar.min = -20;
    await cards.updatePersona(persona.id, { data: { extensions } } as never);
    assert.deepEqual(await syncCards(), { added: [], updated: ["Standing"] });
    const raised = (await chatApi.panel()).personaStats;
    assert.deepEqual(raised.slice(4, 6), [{ ...standing, value: -20 }, grudge]);
  }

  console.log("tracker manual edit base regression passed");
} finally {
  await provider.close();
  await app.close();
  await store.remove();
}
