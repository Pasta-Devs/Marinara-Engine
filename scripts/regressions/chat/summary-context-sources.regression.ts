// Chat Summary requests carry the chat's cast and the Context Sources the chat picks (#10946).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-summary-context-sources-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");

const db = await getDB();
const chats = createChatsStorage(db);
const characters = createCharactersStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });

/** The user message of every summary request the fake provider saw. */
const requests: string[] = [];
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  requests.push(String(body.messages.at(-1)?.content ?? ""));
  response.setHeader("content-type", "application/json");
  response.end(
    JSON.stringify({
      choices: [
        { message: { role: "assistant", content: '{"summary":"Done.","title":"Done"}' }, finish_reason: "stop" },
      ],
    }),
  );
});

try {
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Summary fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    maxContext: 32768,
  });
  assert(connection);

  const ayla = await characters.create(
    characterDataSchema.parse({
      name: "Ayla",
      description: "AYLA-CARD-SECRET",
      extensions: { publicFace: "A courier with a limp." },
    }),
  );
  const bram = await characters.create(
    characterDataSchema.parse({
      name: "Bram",
      description: "BRAM-CARD-SECRET",
      extensions: { publicFace: "The night guard." },
    }),
  );
  const mari = await characters.createPersona({ persona: { name: "Mari", description: "PERSONA-SECRET" } });
  assert(ayla && bram && mari);

  const chat = await chats.create({
    name: "Context sources",
    mode: "roleplay",
    characterIds: [ayla.id, bram.id],
    personaId: mari.id,
    connectionId: connection.id,
  });
  assert(chat);
  // Bram is out of the current scene, but a summary may cover a scene he was in.
  await chats.patchMetadata(chat.id, { automaticSummaryEnabled: false, inactiveCharacterIds: [bram.id] });
  for (let turn = 1; turn <= 4; turn++) {
    await chats.createMessage({
      chatId: chat.id,
      role: turn % 2 ? "user" : "assistant",
      characterId: turn % 2 ? null : ayla.id,
      content: `Turn ${turn}.`,
    });
  }

  const summarize = async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/generate-summary`,
      payload: { rangeStartIndex: 1, rangeEndIndex: 4 },
    });
    assert.equal(response.statusCode, 200, response.body);
    const content = requests.at(-1);
    assert(content, "the provider saw the summary request");
    return content;
  };
  const setSources = async (sources: unknown) => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/chats/${chat.id}/metadata`,
      payload: { summaryContextSources: sources },
    });
    assert.equal(response.statusCode, 200, response.body);
  };

  // Default: the whole cast by name, then cards and persona at Public Face, all before the chat log.
  const defaults = await summarize();
  assert.match(defaults, /<characters_in_chat>[\s\S]*- Ayla\n- Bram\n<\/characters_in_chat>/u);
  assert.match(defaults, /A courier with a limp\./u);
  assert.match(defaults, /The night guard\./u, "a disabled character's card is sent too");
  assert.doesNotMatch(defaults, /AYLA-CARD-SECRET|BRAM-CARD-SECRET/u, "Public Face never sends the full card");
  assert.match(defaults, /<user_persona>\nName: Mari\n/u);
  assert.doesNotMatch(defaults, /PERSONA-SECRET/u);
  assert(defaults.indexOf("</lore>") < defaults.indexOf("Recent conversation:"), "context comes before the chat log");

  // A per-chat override wins over the default.
  await setSources({ characters: "full", persona: "off" });
  const stored = (await chats.getById(chat.id))!;
  const storedSources = JSON.parse(String(stored.metadata)).summaryContextSources;
  assert.equal(storedSources.trackerData, false, "the route stores a normalized value");
  const full = await summarize();
  assert.match(full, /AYLA-CARD-SECRET/u);
  assert.match(full, /BRAM-CARD-SECRET/u);
  assert.doesNotMatch(full, /<user_persona>/u);

  // Both card sources off: the cast list stays, the lore block goes.
  await setSources({ characters: "off", persona: "off" });
  const off = await summarize();
  assert.match(off, /<characters_in_chat>/u);
  assert.doesNotMatch(off, /<lore>/u);

  // Null clears the override back to the default.
  await setSources(null);
  assert.match(await summarize(), /A courier with a limp\./u);

  console.log("summary-context-sources regression passed");
} finally {
  await app.close();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
