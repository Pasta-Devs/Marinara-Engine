// Private notes (#10960) in the extension dry run (`/api/generate/dryRun`): without a prompt preset it adds the
// Chat Summary itself, and it uses the summary layout as a real reply does, so headers and notes show there too.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-summary-private-notes-dry-run-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { characterDataSchema, createChatSummaryEntry } = await import("../../../packages/shared/src/index.js");

const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });

try {
  const characters = createCharactersStorage(db);
  const ayla = await characters.create(characterDataSchema.parse({ name: "Ayla" }));
  const bram = await characters.create(characterDataSchema.parse({ name: "Bram" }));
  assert(ayla && bram);
  // Never called: the dry run only needs a connection to size the prompt.
  const connection = await createConnectionsStorage(db).create({
    name: "Dry run fixture",
    provider: "custom",
    baseUrl: "http://127.0.0.1:9/v1",
    model: "fixture",
    apiKey: "fixture",
    maxContext: 32768,
  });
  assert(connection);
  const chat = await chats.create({
    name: "Dry run notes",
    mode: "roleplay",
    characterIds: [ayla.id, bram.id],
    connectionId: connection.id,
  });
  assert(chat);
  const ids: string[] = [];
  for (let index = 1; index <= 4; index++) {
    const message = await chats.createMessage({
      chatId: chat.id,
      role: index % 2 ? "user" : "assistant",
      characterId: index % 2 ? null : ayla.id,
      content: `Line ${index}.`,
    });
    assert(message);
    ids.push(message.id);
  }
  await chats.patchMetadata(chat.id, {
    groupChatMode: "merged",
    summaryIncludeHeaders: true,
    summaryEntries: [
      createChatSummaryEntry({
        id: "shared",
        title: "Harbor",
        content: "They reached the harbor.",
        messageIds: ids.slice(0, 2),
        privateNotes: [{ characterIds: [ayla.id], text: "Ayla hid the key." }],
      }),
      createChatSummaryEntry({
        id: "notes-only",
        title: "Cellar",
        content: "",
        messageIds: ids.slice(2, 4),
        privateNotes: [{ characterIds: [bram.id], text: "Bram found the cellar." }],
      }),
    ],
  });

  const preview = async (injectChatSummary: boolean) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: chat.id, returnPrompt: true, injectChatSummary },
    });
    assert.equal(response.statusCode, 200, response.body);
    return JSON.stringify((response.json() as { prompt: { messages: unknown[] } }).prompt.messages);
  };

  const withSummary = await preview(true);
  assert.match(withSummary, /Messages #1–#2 — Harbor:/u, "headers show without a preset");
  assert.match(withSummary, /They reached the harbor\./u);
  assert.match(withSummary, /\[Known only to Ayla: Ayla hid the key\.\]/u, "a merged turn marks each note");
  assert.match(withSummary, /Bram found the cellar\./u, "an entry of notes alone shows too");
  // One by one, the preview for a character resolves its conditions for that character: own notes only.
  await chats.patchMetadata(chat.id, { groupChatMode: "individual" });
  const forCharacter = async (characterId: string) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: chat.id, returnPrompt: true, injectChatSummary: true, forCharacterId: characterId },
    });
    assert.equal(response.statusCode, 200, response.body);
    return JSON.stringify((response.json() as { prompt: { messages: unknown[] } }).prompt.messages);
  };
  const forAyla = await forCharacter(ayla.id);
  const forBram = await forCharacter(bram.id);
  assert.match(forAyla, /\[Known only to Ayla: Ayla hid the key\.\]/u, forAyla);
  assert.doesNotMatch(forAyla, /cellar/iu, "Bram's note stays out of Ayla's preview");
  assert.match(forBram, /Bram found the cellar\./u, forBram);
  assert.doesNotMatch(forBram, /hid the key/u, "Ayla's note stays out of Bram's preview");
  for (const prompt of [forAyla, forBram]) {
    assert.doesNotMatch(prompt, /MARINARA_DEFERRED|\{\{#if/u, "no unresolved condition reaches the preview");
  }
  await chats.patchMetadata(chat.id, { groupChatMode: "merged" });

  // The overhaul's Inspect shows a Roleplay reply without a preset as the send builds it, and the send always adds
  // the Chat Summary there, so leaving out injectChatSummary still shows it, once.
  const withoutSummary = await preview(false);
  assert.equal(withoutSummary.match(/They reached the harbor\./gu)?.length, 1, "the summary shows once, as a send");

  console.log("summary private notes dry run regression passed");
} finally {
  await app.close();
  closeDB();
  rmSync(dir, { recursive: true, force: true });
}
