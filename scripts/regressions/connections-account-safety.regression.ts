import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import ts from "typescript";
import { NON_CHAT_PROVIDERS } from "../../packages/shared/src/constants/providers.js";
import { AUDIO_SOURCE_OPTIONS, GENERATIVE_AUDIO_DEFAULTS } from "../../packages/shared/src/index.js";
import { musicRowFields } from "../../packages/client/src/lib/connection-add-adaptive.js";
import Fastify from "../../packages/server/node_modules/fastify/fastify.js";
import { connectionsRoutes } from "../../packages/server/src/routes/connections.routes.js";
import { errorHandler } from "../../packages/server/src/middleware/error-handler.js";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const modal = read("../../packages/client/src/components/modals/create-connection/CreateConnectionModalContent.tsx");
const picker = read("../../packages/client/src/components/connections/ConnectionSelect.tsx");
const access = read("../../packages/client/src/components/modals/create-connection/AccessStep.tsx");
const backup =
  read("../../packages/server/src/routes/backup.routes.ts") +
  read("../../packages/server/src/services/backup/profile-rows.ts");
const connections = read("../../packages/server/src/routes/connections.routes.ts");
const presence = read("../../packages/server/src/routes/generate/conversation-presence-runtime.ts");
const generation = read("../../packages/server/src/routes/generate.routes.ts");
const services = read("../../packages/client/src/components/modals/create-connection/shared.tsx");
const models = read("../../packages/client/src/components/modals/create-connection/ModelsStep.tsx");

assert.match(
  modal,
  /const discardFreshAccount = async \(\) => \{[\s\S]*?deleteRow\.mutateAsync\(current\.connectionId\)/,
);
assert.match(access, /failure === "key"[\s\S]*?add-connection-key/);
assert.doesNotMatch(backup, /Profile connection records must include a non-empty model ID/);
assert.match(connections, /Object\.hasOwn\(body, "model"\)[\s\S]*?non-empty model ID/);
assert.match(services, /custom: \["chat", "image", "local"\]/);
assert.match(models, /props\.service === "custom"[\s\S]*?kind === "image"/);
assert.match(presence, /This chat has no character\. Add a character before sending a message\./);

// Run the actual modal handler with mutation doubles: failed results and thrown tests
// remove only the fresh account; retry and Continue anyway create a usable target again.
const handlerStart = modal.indexOf("const saveAndTest =");
const handlerEnd = modal.indexOf("  const showModelsOf =", handlerStart);
assert.ok(handlerStart >= 0 && handlerEnd > handlerStart, "The complete save handlers must exist");
const handler = modal.slice(handlerStart, handlerEnd);
const javascript = ts.transpile(handler + "\nreturn saveAndTest;", { target: ts.ScriptTarget.ES2022 });
const calls: string[] = [];
type Target = { accountId: string; connectionId: string; fresh: boolean; accountBaseUrl?: string };
let target: Target | null = null;
let result: unknown = { success: false, message: "API returned 401" };
let rows: Array<{ id: string; accountId: string }> = [];
const createResult = {
  account: { id: "account", baseUrl: "http://localhost/v1" },
  connectionId: "row",
};
const mutation = (name: string, value?: unknown) => ({
  mutateAsync: async () => {
    calls.push(name);
    if (name === "create-row") return { id: "restored-row" };
    return value;
  },
});
const createHandler = new Function("context", `with(context) { ${javascript} }`);
const context = {
  savingRef: { current: false },
  setSaving: () => {},
  forJob: { assign: true },
  openUseFor: () => {},
  provider: "custom",
  accountFields: () => ({}),
  name: "",
  isMedia: false,
  selectedMedia: null,
  createAccount: {
    mutateAsync: async () => {
      calls.push("create");
      return createResult;
    },
  },
  updateAccount: mutation("update"),
  connectionsQuery: { refetch: async () => ({ data: rows }) },
  createRow: mutation("create-row"),
  deleteRow: mutation("delete-row"),
  deleteAccount: mutation("delete-account"),
  testConnection: {
    mutateAsync: async () => {
      calls.push("test");
      if (result instanceof Error) throw result;
      return result;
    },
  },
  setTarget: (value: Target | null) => {
    target = value;
  },
  setTested: () => {},
  hasMain: true,
  modelsFor: undefined,
  job: undefined,
  baseUrl: "http://localhost/v1",
  serviceName: () => "Custom",
  withHttpScheme: (value: string) => value,
  kindsOf: () => ["chat", "image"],
  service: "custom",
  startKind: () => "chat",
  setSetupKind: () => {},
  finishAdded: async () => {
    calls.push("done");
  },
  newChatMode: undefined,
  setStep: () => {
    calls.push("models");
  },
  errorText: (error: unknown) => {
    if (error instanceof ReferenceError || error instanceof TypeError) throw error;
    return String(error);
  },
  toast: { error: () => {} },
  t: () => "error",
};
const runHandler = (continueAnyway = false) => createHandler({ ...context, target })(continueAnyway);
for (const testResult of [{ success: false }, new Error("network")]) {
  calls.length = 0;
  result = testResult;
  await runHandler();
  assert.deepEqual(calls, ["create", "test", "delete-row", "delete-account"]);
  assert.equal(target, null);
}
calls.length = 0;
result = { success: true };
target = null;
rows = [];
await runHandler(true);
assert.deepEqual(calls, ["create", "models"]);
calls.length = 0;
target = { accountId: "account", connectionId: "", fresh: true };
await runHandler(true);
assert.deepEqual(calls, ["update", "create-row", "models"]);
assert.equal(target?.connectionId, "restored-row");
calls.length = 0;
rows = [{ id: "restored-row", accountId: "account" }];
await runHandler(true);
assert.deepEqual(calls, ["update", "models"]);
calls.length = 0;
result = { success: true };
target = null;
await runHandler();
assert.deepEqual(calls, ["create", "test", "models"]);
calls.length = 0;
result = { success: false };
rows = [{ id: "row", accountId: "existing" }];
await createHandler({ ...context, target: { accountId: "existing", connectionId: "row", fresh: false } })();
assert.deepEqual(calls, ["update", "test"]);

// Add account's Music services (#10194): the new account's first Model starts on the chosen service, so saving it
// keeps the key under that account, and the first one becomes the default that "Use the default Music & Sound
// Effects account" finds. ElevenLabs needs only its key; SunoAPI and a compatible server open the Model's editor.
type MusicSource = keyof typeof GENERATIVE_AUDIO_DEFAULTS;
const sent: Record<string, Record<string, unknown>> = {};
const recorded = (name: string, value?: unknown) => ({
  mutateAsync: async (input: Record<string, unknown>) => {
    calls.push(name);
    sent[name] = input;
    return value;
  },
});
const addMusic = (source: MusicSource, allRows: object[], start: Target | null = null) => {
  calls.length = 0;
  for (const name of Object.keys(sent)) delete sent[name];
  return createHandler({
    ...context,
    target: start,
    provider: "audio_generation",
    isMedia: true,
    selectedMedia: {
      id: `music:${source}`,
      source,
      name: "",
      defaultBaseUrl: GENERATIVE_AUDIO_DEFAULTS[source].baseUrl,
      requiresApiKey: true,
      image: false,
      video: false,
      job: "music",
    },
    allRows,
    AUDIO_SOURCE_OPTIONS,
    musicRowFields,
    createAccount: recorded("create", createResult),
    createRow: recorded("create-row", { id: "restored-row" }),
    updateRow: recorded("update-row"),
    editInstead: () => calls.push("editor"),
  })();
};
await addMusic("sunoapi", []);
assert.deepEqual(calls, ["create", "update-row", "editor"]);
assert.equal(sent.create.provider, "audio_generation");
assert.equal(sent.create.audioGenerationSource, "sunoapi", "the account is created with its first Model on SunoAPI");
assert.deepEqual(
  [sent["update-row"].id, sent["update-row"].provider, sent["update-row"].audioGenerationSource],
  ["row", "audio_generation", "sunoapi"],
);
assert.equal(sent["update-row"].audioMusic, false, "SunoAPI music waits for its callback URL");
assert.equal(sent["update-row"].defaultForAgents, true, "the first Music & Sound Effects Model is the default");
await addMusic("custom", [{ id: "old", provider: "audio_generation", defaultForAgents: "true" }]);
assert.deepEqual(calls, ["create", "update-row", "editor"]);
assert.equal(sent.create.audioGenerationSource, "custom");
assert(!("defaultForAgents" in sent["update-row"]), "a later account leaves the default alone");
await addMusic("elevenlabs", [{ id: "speech", provider: "audio", defaultForAgents: true }]);
assert.deepEqual(calls, ["create", "update-row", "done"], "ElevenLabs needs only its key");
assert.equal(sent.create.audioGenerationSource, "elevenlabs");
assert.equal(sent["update-row"].defaultForAgents, true, "a speech default is not a Music & Sound Effects default");
// A retry after cleanup lost the first Model recreates it on the same service.
rows = [];
await addMusic("sunoapi", [], { accountId: "account", connectionId: "", fresh: true });
assert.deepEqual(calls, ["update", "create-row", "update-row", "editor"]);
assert.equal(sent["create-row"].audioGenerationSource, "sunoapi");
assert.equal(sent["update-row"].id, "restored-row");

const directory = await mkdtemp(join(tmpdir(), "connection-safety-"));
process.env.FILE_STORAGE_DIR = directory;
const { createFileNativeDB } = await import("../../packages/server/src/db/file-backed-store.js");
const app = Fastify();
app.decorate("db", await createFileNativeDB());
app.setErrorHandler(errorHandler);
await app.register(connectionsRoutes, { prefix: "/connections" });
try {
  for (const model of ["", "   ", null, 42]) {
    const response = await app.inject({
      method: "POST",
      url: "/connections",
      payload: { name: "Imported", provider: "custom", model },
    });
    assert.equal(response.statusCode, 400, response.body);
    assert.match(response.json().error, /non-empty model ID/);
  }
  const valid = await app.inject({
    method: "POST",
    url: "/connections",
    payload: { name: "Imported", provider: "custom", model: "stub-chat" },
  });
  assert.ok([200, 201].includes(valid.statusCode), valid.body);
  const placeholder = await app.inject({
    method: "POST",
    url: "/connections",
    payload: { name: "Setup", provider: "custom" },
  });
  assert.ok([200, 201].includes(placeholder.statusCode), placeholder.body);
  for (const provider of NON_CHAT_PROVIDERS) {
    for (const model of [undefined, "", "   "]) {
      const response = await app.inject({
        method: "POST",
        url: "/connections",
        payload: { name: "Container", provider, model, audioGenerationSource: "elevenlabs" },
      });
      assert.ok([200, 201].includes(response.statusCode), `${provider}: ${response.body}`);
    }
  }
} finally {
  await app.close();
  await rm(directory, { recursive: true, force: true });
}

console.log("connections account safety regression passed");
