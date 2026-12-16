// Lorebook Outlets in a Conversation chat, through the real generate and dry-run routes on a fresh database (#10934):
// - the Conversation prompt's {{outlet::name}} gets the active Outlet entries, sent to the model and shown in the dry run;
// - an Outlet the prompt never places joins the Lore block instead of being lost;
// - in an Individual group each responder's prompt gets its own Outlet entries, not another character's;
// - no placeholder or raw Outlet macro reaches the model.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("conversation-outlets-route");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { characterDataSchema, createLorebookEntrySchema, createLorebookSchema } =
  await import("../../../packages/shared/dist/index.js");

type PromptMessage = { role: string; content: unknown };
const requests: PromptMessage[][] = [];
const provider = await startFakeProvider(async (_request, response, raw) => {
  const body = JSON.parse(raw || "{}");
  const index = requests.push(body.messages ?? []) - 1;
  writeEventStream(response, [
    { choices: [{ index: 0, delta: { content: `Reply ${index}.` }, finish_reason: "stop" }] },
    "[DONE]",
  ]);
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });

const PROMPT = "CHAT_RULES for {{user}}.\n- {{outlet::persona_extras}}\nEND_RULES";
const text = (message: PromptMessage) =>
  typeof message.content === "string" ? message.content : JSON.stringify(message.content);
const joined = (messages: PromptMessage[]) => messages.map(text).join("\n");
const assertNoOutletLeft = (messages: PromptMessage[]) => {
  assert.doesNotMatch(joined(messages), /__MARINARA_OUTLET_|\{\{\s*outlet::/u, joined(messages));
};

try {
  const connection = await createConnectionsStorage(db).create({
    name: "Outlet fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 8192,
  });
  assert(connection);
  const characters = createCharactersStorage(db);
  const character = (name: string) =>
    characters.create(
      characterDataSchema.parse({
        name,
        extensions: { conversationStatusOverride: { status: "online", createdAt: new Date().toISOString() } },
      }),
    );
  const lorebooks = createLorebooksStorage(db);
  const lorebookFor = async (ownerId: string, entries: Array<Record<string, unknown>>) => {
    const book = await lorebooks.create(
      createLorebookSchema.parse({ name: `Book ${ownerId}`, characterIds: [ownerId] }),
    );
    assert(book);
    for (const entry of entries) {
      await lorebooks.createEntry(
        createLorebookEntrySchema.parse({ lorebookId: book.id, keys: [], constant: true, ...entry }),
      );
    }
  };
  const conversation = async (characterIds: string[], meta: Record<string, unknown> = {}) => {
    const chat = await chats.create({
      name: "Outlets",
      mode: "conversation",
      characterIds,
      connectionId: connection.id,
    });
    assert(chat);
    await chats.patchMetadata(chat.id, {
      enableAgents: false,
      enableTools: false,
      enableMemoryRecall: false,
      customSystemPrompt: PROMPT,
      ...meta,
    });
    return chat.id;
  };
  const send = async (chatId: string) => {
    requests.length = 0;
    const result = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId, userMessage: "Hello there.", streaming: true },
    });
    assert.equal(result.statusCode, 200, result.body);
    assert(!result.body.includes('"type":"error"'), result.body);
    return [...requests];
  };

  // ── One character ────────────────────────────────────────────────────────────
  const mari = await character("Mari");
  assert(mari);
  await lorebookFor(mari.id, [
    { name: "World", content: "WORLD_LORE", position: 0 },
    { name: "Placed", content: "OUTLET_PLACED", position: 7, outletName: "persona_extras" },
    { name: "Unplaced", content: "OUTLET_UNPLACED", position: 7, outletName: "dream_log" },
  ]);
  const solo = await conversation([mari.id]);

  const [sent] = await send(solo);
  assert(sent, "the model got a request");
  const system = text(sent[0]!);
  assert.match(system, /CHAT_RULES[\s\S]*- OUTLET_PLACED\nEND_RULES/u, "the Outlet is filled where the prompt puts it");
  const lore = joined(sent).match(/<lore>([\s\S]*?)<\/lore>/u)?.[1];
  assert(lore?.includes("WORLD_LORE"), joined(sent));
  assert.match(lore, /OUTLET_UNPLACED/u, "an Outlet the prompt never places joins the Lore block");
  assert.equal(joined(sent).match(/OUTLET_PLACED/gu)?.length, 1, "a placed Outlet appears once");
  assert.doesNotMatch(lore, /OUTLET_PLACED/u, "a placed Outlet is not added to the Lore block too");
  assertNoOutletLeft(sent);

  const preview = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: solo, returnPrompt: true, injectLorebook: true },
  });
  assert.equal(preview.statusCode, 200, preview.body);
  const previewMessages = preview.json().prompt.messages as PromptMessage[];
  assert.match(joined(previewMessages), /CHAT_RULES[\s\S]*- OUTLET_PLACED\nEND_RULES/u, "the dry run fills it too");
  assert.match(joined(previewMessages), /OUTLET_UNPLACED/u);
  assertNoOutletLeft(previewMessages);
  const previewWithoutLore = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: solo, returnPrompt: true },
  });
  assert.equal(previewWithoutLore.statusCode, 200, previewWithoutLore.body);
  assertNoOutletLeft(previewWithoutLore.json().prompt.messages as PromptMessage[]);

  // ── Individual group: each responder's own Outlet ───────────────────────────
  const cara = await character("Cara");
  const dov = await character("Dov");
  assert(cara && dov);
  await lorebookFor(cara.id, [{ name: "Cara", content: "CARA_OUTLET", position: 7, outletName: "persona_extras" }]);
  await lorebookFor(dov.id, [{ name: "Dov", content: "DOV_OUTLET", position: 7, outletName: "persona_extras" }]);
  const group = await conversation([cara.id, dov.id], {
    groupChatMode: "individual",
    groupResponseOrder: "sequential",
  });
  const groupRequests = await send(group);
  assert.equal(groupRequests.length, 2, "both characters answer");
  const [caraPrompt, dovPrompt] = groupRequests.map(joined);
  assert.match(caraPrompt!, /- CARA_OUTLET\nEND_RULES/u);
  assert.doesNotMatch(caraPrompt!, /DOV_OUTLET/u, "a responder never gets another character's Outlet entry");
  assert.match(dovPrompt!, /- DOV_OUTLET\nEND_RULES/u);
  assert.doesNotMatch(dovPrompt!, /CARA_OUTLET/u);
  for (const request of groupRequests) assertNoOutletLeft(request);

  console.log("Conversation outlets route regression passed.");
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
