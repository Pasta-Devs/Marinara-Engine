import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

// #6959: switching Merged Narrator and Individual must move the prompt identity and the
// context together, and Chat Settings must show the mode generation actually uses.
const store = makeTempStore("narration-mode");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { characterDataSchema, normalizeGroupChatMode } = await import("../../../packages/shared/dist/index.js");

const prompts: string[] = [];
const provider = await startFakeProvider((_request, response, raw) => {
  const { messages } = JSON.parse(raw) as { messages: Array<{ content: string }> };
  prompts.push(messages.map((message) => message.content).join("\n"));
  writeEventStream(response, [
    { choices: [{ index: 0, delta: { content: "A reply." }, finish_reason: "stop" }] },
    "[DONE]",
  ]);
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Narration fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: `${provider.origin}/v1`,
    maxContext: 32768,
    maxTokensOverride: 256,
  });
  assert(connection);
  const characters = createCharactersStorage(db);
  const joe = await characters.create(characterDataSchema.parse({ name: "Joe Smith", description: "JOE_CARD" }));
  const jane = await characters.create(characterDataSchema.parse({ name: "Jane Doe", description: "JANE_CARD" }));
  assert(joe && jane);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({ name: "Narration fixture", parameters: { maxTokens: 256 }, wrapFormat: "xml" });
  assert(preset);
  await presets.createSection({ presetId: preset.id, identifier: "role", name: "Role", content: "You are {{char}}." });
  for (const type of ["character", "chat_history"]) {
    await presets.createSection({
      presetId: preset.id,
      identifier: type,
      name: type,
      isMarker: true,
      markerConfig: { type },
    });
  }
  const chat = await chats.create({
    name: "Narration proof",
    mode: "roleplay",
    characterIds: [joe.id, jane.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, { enableAgents: false, enableTools: false, enableMemoryRecall: false });
  await chats.createMessage({ chatId: chat.id, role: "user", content: "Hello, everyone." });

  const setMode = async (groupChatMode: unknown) => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/chats/${chat.id}/metadata`,
      payload: { groupChatMode },
    });
    assert.equal(response.statusCode, 200, response.body);
    return JSON.parse(response.body).metadata.groupChatMode;
  };
  const generate = async (extra: Record<string, unknown> = {}) => {
    const start = prompts.length;
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, ...extra },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    // The Smart order picker has its own hidden prompt; only replies carry an identity.
    return prompts.slice(start).filter((prompt) => !prompt.includes("hidden response orchestrator"));
  };
  const identity = (prompt: string) => prompt.match(/You are ([^.]+)\./u)?.[1];
  const turn = (prompt: string) => prompt.match(/Respond ONLY as ([^.]+)\./u)?.[1];
  const expectMode = (mode: string, replies: string[], label: string) => {
    assert(replies.length > 0, `${label}: a reply was generated`);
    if (mode === "merged") {
      assert.equal(replies.length, 1, `${label}: Merged writes one reply`);
      assert.equal(identity(replies[0]!), "Joe Smith", `${label}: Merged keeps the narrator identity`);
      assert.equal(turn(replies[0]!), undefined, `${label}: Merged has no single-speaker turn`);
      assert(
        replies[0]!.includes("JOE_CARD") && replies[0]!.includes("JANE_CARD"),
        `${label}: Merged context carries the whole cast`,
      );
      return;
    }
    for (const reply of replies) {
      assert(turn(reply), `${label}: Individual names the speaker`);
      assert.equal(identity(reply), turn(reply), `${label}: Individual identity matches its turn`);
    }
  };
  const lastReply = async () => (await chats.listMessages(chat.id)).filter((m: any) => m.role === "assistant").at(-1)!;

  // A new chat has no stored mode yet, which is Merged.
  expectMode("merged", await generate(), "new chat send");
  // Toggle back and forth through the real route. The latest reply was written under the
  // other mode, and every way of asking for a reply must still follow the selected one.
  for (const mode of ["individual", "merged", "individual", "merged"]) {
    assert.equal(await setMode(mode), mode);
    const previous = await lastReply();
    expectMode(mode, await generate({ continueMessageId: previous.id }), `${mode} continue`);
    expectMode(mode, await generate({ regenerateMessageId: previous.id }), `${mode} swipe`);
    expectMode(mode, await generate(), `${mode} send`);
  }

  // A malformed mode can no longer be saved, and one already stored reads the same everywhere.
  assert.equal(await setMode(1), "merged", "the metadata route stores a mode generation understands");
  for (const stored of [1, "Individual", "bogus", null]) {
    await chats.patchMetadata(chat.id, { groupChatMode: stored });
    const shown = normalizeGroupChatMode(stored);
    assert.equal(shown, "merged", `${String(stored)} reads as the default Merged mode`);
    expectMode(shown, await generate(), `stored ${String(stored)}`);
  }
  // The reported chat: a profile-applied Individual + Smart chat shows and generates Individual.
  const reported = { appliedChatPresetId: "deleted-profile", groupChatMode: "individual", groupResponseOrder: "smart" };
  await chats.patchMetadata(chat.id, reported);
  expectMode(normalizeGroupChatMode(reported.groupChatMode), await generate(), "reported chat");
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
process.stdout.write("Group narration mode sync regression passed.\n");
