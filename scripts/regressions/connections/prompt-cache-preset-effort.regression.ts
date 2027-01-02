import assert from "node:assert/strict";
import { makeTempStore } from "../fixtures/temp-store.js";

// A Claude cache also depends on the reasoning effort. A preset can set it without a word changing in the prompt, and
// the cache timer has to notice that too.
const store = makeTempStore("prompt-cache-preset-effort");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { buildPromptForCacheCheck } =
  await import("../../../packages/server/src/services/generation/prompt-cache-check.js");

const db = await getDB();
try {
  const chats = createChatsStorage(db);
  const presets = createPromptsStorage(db);
  const connection = await createConnectionsStorage(db).create({
    name: "Claude",
    provider: "anthropic",
    model: "claude-opus-5-6",
    apiKey: "fixture",
  });
  const preset = await presets.create({ name: "Effort", parameters: { reasoningEffort: "low" } });
  assert(connection && preset);
  await presets.createSection({ presetId: preset.id, identifier: "rules", name: "Rules", content: "Stay in the fog." });
  const chat = await chats.create({
    name: "Effort",
    mode: "roleplay",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  await chats.createMessage({ chatId: chat.id, role: "user", content: "Hello." });

  const low = await buildPromptForCacheCheck(db, chats, chat.id);
  assert(
    low.some((part) => part.includes("Stay in the fog.")),
    "the preset builds this prompt",
  );
  assert.deepEqual(await buildPromptForCacheCheck(db, chats, chat.id), low);
  await presets.update(preset.id, { parameters: { reasoningEffort: "high" } });
  assert.notDeepEqual(await buildPromptForCacheCheck(db, chats, chat.id), low, "only the preset's effort changed");
} finally {
  await closeDB();
  await store.remove();
}
console.info("Prompt cache preset effort regression passed.");
