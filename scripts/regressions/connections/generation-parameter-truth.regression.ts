// QC panel 4, #4: the parameter fields tell the truth about what is sent.
// - "Use custom defaults" turned on for a Model with none saved keeps sending what was sent (it used to switch every
//   setting off, which dropped max_tokens and temperature).
// - A chat's own value or switch can be reset one setting at a time.
// - A setting sent only because the chat turned its switch on reads "this chat", not "from connection".
// - The model page's preview never reads the open chat.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { seedConnectionDefaults, chatOwnParameterKeys, withoutChatParameter } =
  await import("../../../packages/client/src/lib/generation-parameter-overrides.js");

// Seeding from the preview: what is sent stays on at its current value, the rest starts off.
const seeded = seedConnectionDefaults(
  { temperature: 0.7, maxTokens: 8192, topP: 1, reasoningEffort: "maximum" as string | null, enabledParameters: {} },
  {
    temperature: { value: 1, source: "defaults", enabled: true },
    maxTokens: { value: 4096, source: "defaults", enabled: true },
    topP: { value: 0.9, source: "preset", enabled: false },
    minP: { value: 0, source: "defaults", enabled: false },
    reasoningEffort: { value: "none", source: "defaults", enabled: true },
  },
);
assert.equal(seeded.temperature, 1);
assert.equal(seeded.maxTokens, 4096, "max_tokens keeps its sent value");
assert.equal(seeded.topP, 1, "an unsent value is left as it was");
assert.equal(seeded.reasoningEffort, null, "an Off level stays off");
assert.deepEqual(seeded.enabledParameters, {
  temperature: true,
  maxTokens: true,
  topP: false,
  topK: false,
  minP: false,
  frequencyPenalty: false,
  presencePenalty: false,
  reasoningEffort: true,
  verbosity: false,
});
// Without the preview: the built-in Temperature 1 and Max output 4096 stay on.
const fallback = seedConnectionDefaults({ temperature: 0.5, maxTokens: 8192, enabledParameters: {} }, undefined);
assert.equal(fallback.temperature, 1);
assert.equal(fallback.maxTokens, 4096);
assert.equal(fallback.enabledParameters?.maxTokens, true);
assert.equal(fallback.enabledParameters?.temperature, true);
assert.equal(fallback.enabledParameters?.topP, false);

// Per-setting reset in Chat settings.
const chatParameters = { temperature: 0.4, topK: 20, enabledParameters: { maxTokens: false, topK: true }, foo: 1 };
assert.deepEqual([...chatOwnParameterKeys(chatParameters)].sort(), ["maxTokens", "temperature", "topK"]);
assert.deepEqual(withoutChatParameter(chatParameters, "topK"), {
  temperature: 0.4,
  enabledParameters: { maxTokens: false },
  foo: 1,
});
assert.deepEqual(withoutChatParameter({ maxTokens: 300, enabledParameters: { maxTokens: true } }, "maxTokens"), {});

// The model page's preview reads the Model alone; Chat settings still reads the chat.
{
  const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
  const React = requireClient("react") as typeof import("react");
  const { renderToString } = requireClient("react-dom/server") as typeof import("react-dom/server");
  const { QueryClient, QueryClientProvider } =
    (await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js")) as typeof import("@tanstack/react-query");
  const { api } = await import("../../../packages/client/src/lib/api-client.js");
  const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");
  const { useEffectiveGenerationParameters } =
    await import("../../../packages/client/src/hooks/use-effective-generation-parameters.js");
  // A server render reads a store's initial state, so the open chat goes there.
  const initialChatState = useChatStore.getInitialState() as { activeChat: unknown };
  const noChat = initialChatState.activeChat;
  initialChatState.activeChat = { id: "open-chat", mode: "roleplay", metadata: "{}" };
  const sent: unknown[] = [];
  const realPost = api.post;
  api.post = (async (_path: string, body: unknown) => {
    sent.push(body);
    return { chatName: null, inheritedParameters: {}, parameters: {} };
  }) as typeof api.post;
  const previewBody = async (scope: "chat" | "connection") => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function Probe() {
      useEffectiveGenerationParameters("model-1", true, false, scope);
      return null;
    }
    renderToString(React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(Probe)));
    const preview = queryClient
      .getQueryCache()
      .getAll()
      .find((query) => query.queryKey[0] === "effective-generation-parameters");
    assert.ok(preview, "the preview is asked for");
    sent.length = 0;
    await preview.fetch();
    return sent[0] as Record<string, unknown>;
  };
  assert.deepEqual(await previewBody("connection"), { connectionId: "model-1" }, "the model page never sends the chat");
  assert.deepEqual(await previewBody("chat"), { connectionId: "model-1", chatId: "open-chat" });
  api.post = realPost;
  initialChatState.activeChat = noChat;
}

// The preview names the chat as the source of a setting it turned on.
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { registerParameterPreviewRoute } =
  await import("../../../packages/server/src/routes/generate/parameter-preview-route.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(async (scoped) => registerParameterPreviewRoute(scoped), { prefix: "/api/generate" });
try {
  const connections = createConnectionsStorage(db);
  const connection = await connections.create({
    name: "Kobold",
    provider: "custom",
    baseUrl: "http://127.0.0.1:5001/v1",
    model: "mock-rp-70b",
    apiKey: "",
    maxContext: 32768,
  });
  await connections.updateDefaultParameters(connection.id, {
    temperature: 0.8,
    enabledParameters: { temperature: false, maxTokens: true },
  });
  const chats = createChatsStorage(db);
  const chat = await chats.create({ name: "Wren", mode: "roleplay", characterIds: [], connectionId: connection.id });
  await chats.patchMetadata(chat.id, { chatParameters: { enabledParameters: { temperature: true } } });
  const read = async (chatId?: string) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/parameters",
      payload: { connectionId: connection.id, ...(chatId ? { chatId } : {}) },
    });
    assert.equal(response.statusCode, 200, response.body);
    return JSON.parse(response.body) as {
      chatName: string | null;
      parameters: Record<string, { value: unknown; source: string; enabled: boolean }>;
    };
  };
  const inChat = await read(chat.id);
  assert.equal(inChat.parameters.temperature?.enabled, true);
  assert.equal(inChat.parameters.temperature?.value, 0.8, "the value still comes from the Model");
  assert.equal(inChat.parameters.temperature?.source, "chat", "but the chat is what sends it");
  const modelPage = await read();
  assert.equal(modelPage.chatName, null);
  assert.equal(modelPage.parameters.temperature?.enabled, false);
} finally {
  await app.close();
  await closeDB();
}
console.log("generation-parameter-truth regression passed");
