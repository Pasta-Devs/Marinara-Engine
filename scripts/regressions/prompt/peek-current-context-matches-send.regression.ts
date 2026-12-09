// QC7 p4-01: Peek prompt's "Show current context" in a chat with a prompt preset is built by the same assembly a send
// uses: it has the chat's Author's Note and reports the chat's own sampler values, not the preset's.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const previousDataDir = process.env.DATA_DIR;
const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
const dataDir = mkdtempSync(join(tmpdir(), "marinara-peek-current-context-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } = await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/src/index.js");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });

try {
  const connection = await createConnectionsStorage(db).create({
    name: "Preview fixture",
    provider: "custom",
    baseUrl: "http://127.0.0.1:1/v1",
    model: "fixture",
    apiKey: "fixture",
    maxContext: 8192,
    maxTokensOverride: 256,
  });
  assert.ok(connection);
  const character = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Wren" }));
  assert.ok(character);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({
    name: "Imported preset",
    parameters: { maxTokens: 256, maxContext: 8192, temperature: 0.95 },
  });
  assert.ok(preset);
  await presets.createSection({ presetId: preset.id, identifier: "main", name: "Main", content: "Write the story." });
  await presets.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "Chat History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });

  for (const mode of ["roleplay", "conversation"]) {
    const chats = createChatsStorage(db);
    const chat = await chats.create({
      name: `Preview ${mode}`,
      mode,
      characterIds: [character.id],
      connectionId: connection.id,
      promptPresetId: preset.id,
      personaId: null,
      groupId: null,
    });
    assert.ok(chat);
    for (let index = 0; index < 3; index += 1) {
      await chats.createMessage({ chatId: chat.id, role: "user", content: `Turn ${index}.` });
      await chats.createMessage({ chatId: chat.id, role: "assistant", characterId: character.id, content: `Reply ${index}.` });
    }
    await chats.patchMetadata(chat.id, {
      authorNotes: "Keep it tense.",
      authorNotesDepth: 1,
      authorNotesInterval: 1,
      chatParameters: { temperature: 0.7 },
    });

    const peek = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/peek-prompt`,
      payload: { current: true },
    });
    assert.equal(peek.statusCode, 200, peek.body);
    const body = peek.json();
    assert.ok(JSON.stringify(body.messages).includes("Keep it tense."), `${mode}: the Author's Note is in the preview`);
    assert.equal(body.parameters?.temperature, 0.7, `${mode}: the chat's own temperature, not the preset's`);
  }
  console.info("Show current context matches the send.");
} finally {
  await app.close();
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  if (previousFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousFileStorageDir;
}
