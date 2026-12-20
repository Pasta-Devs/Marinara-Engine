// Resolvers around connection accounts: a chat whose Model is blocked by its account, or was deleted, generates
// through a fallback and says why (real generate + dry-run routes); the Professor Mari resolver honours the account gate and the
// global feature setting; the feature-model PUT merges fields and nulls unknown ids; deleting a Model sweeps the
// setting; the admin "connections" reset clears accounts and the setting.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider } from "./fixtures/fake-provider.js";
import { makeTempStore } from "./fixtures/temp-store.js";

const store = makeTempStore("connection-account-resolvers");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
// The stub runs on 127.0.0.1; nothing leaves the machine.
process.env.PROVIDER_LOCAL_URLS_ENABLED = "true";
const requireServer = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../packages/server/src/routes/generate.routes.js");
const { appSettingsRoutes } = await import("../../packages/server/src/routes/app-settings.routes.js");
const { adminRoutes } = await import("../../packages/server/src/routes/admin.routes.js");
const { connectionAccountsRoutes } = await import("../../packages/server/src/routes/connection-accounts.routes.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } = await import("../../packages/server/src/services/storage/connections.storage.js");
const { createConnectionAccountsStorage } =
  await import("../../packages/server/src/services/storage/connection-accounts.storage.js");
const { createAppSettingsStorage } = await import("../../packages/server/src/services/storage/app-settings.storage.js");
const { ProfessorMariWorkspaceService } =
  await import("../../packages/server/src/services/professor-mari/workspace-agent.service.js");
const { connectionAccounts } = await import("../../packages/server/src/db/schema/index.js");
const { FEATURE_MODEL_CONNECTIONS_SETTINGS_KEY, LOCAL_SIDECAR_CONNECTION_ID } =
  await import("../../packages/shared/dist/index.js");
const { characterDataSchema } = await import("../../packages/shared/dist/index.js");
const { GENERATION_FALLBACK_HEADER } =
  await import("../../packages/server/src/services/generation/fallback-notification.js");

const servedModels: string[] = [];
const provider = await startFakeProvider((_request, response, rawBody) => {
  const body = JSON.parse(rawBody);
  servedModels.push(body.model);
  if (body.stream) {
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "Hello." } }] })}\n\n`);
    response.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  } else {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content: "Hello." } }] }));
  }
});

const db = await getDB();
const chats = createChatsStorage(db);
const connections = createConnectionsStorage(db);
const accounts = createConnectionAccountsStorage(db);
const settings = createAppSettingsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(appSettingsRoutes, { prefix: "/api/app-settings" });
await app.register(adminRoutes, { prefix: "/api/admin" });
await app.register(connectionAccountsRoutes, { prefix: "/api/connection-accounts" });
await app.ready();

// The notice rides a header before the stream starts and a `fallback_used` event after.
const noticeOf = (response: { headers: Record<string, unknown>; body: string }) => {
  const raw = response.headers[GENERATION_FALLBACK_HEADER.toLowerCase()];
  if (typeof raw === "string") return JSON.parse(decodeURIComponent(raw));
  const line = response.body.split("\n").find((entry) => entry.startsWith("data: ") && entry.includes("fallback_used"));
  return line ? JSON.parse(line.slice(6)).data : null;
};
const putFeatureModels = (payload: unknown) =>
  app.inject({ method: "PUT", url: "/api/app-settings/feature-model-connections", payload: payload as object });
const getFeatureModels = async () =>
  (await app.inject({ method: "GET", url: "/api/app-settings/feature-model-connections" })).json();

try {
  const baseUrl = `${provider.origin}/v1`;

  const makeAccount = async (name: string, model: string) => {
    const created = await app.inject({
      method: "POST",
      url: "/api/connection-accounts",
      payload: { name, provider: "openai", baseUrl, apiKey: `key-${name}`, model },
    });
    assert.equal(created.statusCode, 201, created.body);
    return { accountId: created.json().account.id as string, connectionId: created.json().connectionId as string };
  };
  const primary = await makeAccount("primary", "primary-model");
  const backup = await makeAccount("backup", "backup-model");
  await connections.update(backup.connectionId, { fallbackForMain: true });

  const alice = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Alice" }));
  assert(alice);
  const chat = await chats.create({
    name: "Blocked",
    mode: "conversation",
    characterIds: [alice.id],
    connectionId: primary.connectionId,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, { enableAgents: false, enableTools: false });
  await chats.createMessage({ chatId: chat.id, role: "user", content: "Hi there." });

  // Account on: the chat's own Model answers and no notice is sent.
  let response = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: chat.id, streaming: true },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(servedModels.splice(0), ["primary-model"], response.body.slice(0, 600));
  assert.equal(noticeOf(response), null);

  // Account off: the Model still exists, so the main fallback answers and the notice names it.
  await accounts.update(primary.accountId, { enabled: false });
  response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: chat.id, streaming: true } });
  assert.equal(response.statusCode, 200, response.body);
  assert(!response.body.includes('"type":"error"'), response.body);
  assert.deepEqual(servedModels.splice(0), ["backup-model"]);
  const notice = noticeOf(response);
  assert.deepEqual(
    {
      category: notice?.category,
      connectionId: notice?.connectionId,
      model: notice?.model,
      reason: notice?.reason,
      unavailableConnectionId: notice?.unavailableConnectionId,
      unavailableName: notice?.unavailableName,
      unavailableAccountId: notice?.unavailableAccountId,
    },
    {
      category: "main",
      connectionId: backup.connectionId,
      model: "backup-model",
      reason: "off",
      unavailableConnectionId: primary.connectionId,
      unavailableName: "primary-model",
      unavailableAccountId: primary.accountId,
    },
    "the notice names the real reason and where Fix goes",
  );

  // Dry run takes the same path.
  response = await app.inject({ method: "POST", url: "/api/generate/dryRun", payload: { chatId: chat.id } });
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(servedModels.splice(0), ["backup-model"]);
  assert.equal(noticeOf(response)?.connectionId, backup.connectionId);

  // A Model that no longer exists falls back too (Main first, then the main fallback) and says it was deleted;
  // a blocked one with no fallback is still an error.
  const ghost = await chats.create({
    name: "Ghost",
    mode: "conversation",
    characterIds: [alice.id],
    connectionId: "no-such-model",
  });
  assert(ghost);
  await chats.createMessage({ chatId: ghost.id, role: "user", content: "Hi." });
  response = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: ghost.id, streaming: true },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(servedModels.splice(0), ["backup-model"]);
  assert.deepEqual(
    { reason: noticeOf(response)?.reason, unavailableConnectionId: noticeOf(response)?.unavailableConnectionId },
    { reason: "deleted", unavailableConnectionId: "no-such-model" },
  );
  await connections.update(backup.connectionId, { fallbackForMain: false });
  response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: chat.id, streaming: true } });
  assert.equal(response.statusCode, 400, "a blocked Model with no main fallback is not silently rerouted");
  assert.deepEqual(servedModels, []);

  // Feature-model setting: defaults, partial merge, unknown ids stored as null without blocking the others.
  assert.deepEqual(await getFeatureModels(), {
    mariConnectionId: null,
    omnibarAsideConnectionId: LOCAL_SIDECAR_CONNECTION_ID,
    impersonateConnectionId: null,
    visionConnectionId: null,
    scheduleConnectionId: null,
    mariFallbackConnectionId: null,
    omnibarAsideFallbackConnectionId: null,
    impersonateFallbackConnectionId: null,
    visionFallbackConnectionId: null,
    scheduleFallbackConnectionId: null,
  });
  const stale = await putFeatureModels({
    mariConnectionId: "no-such-model",
    impersonateConnectionId: primary.connectionId,
  });
  assert.equal(stale.statusCode, 200, stale.body);
  assert.deepEqual(stale.json(), {
    mariConnectionId: null,
    omnibarAsideConnectionId: LOCAL_SIDECAR_CONNECTION_ID,
    impersonateConnectionId: primary.connectionId,
    visionConnectionId: null,
    scheduleConnectionId: null,
    mariFallbackConnectionId: null,
    omnibarAsideFallbackConnectionId: null,
    impersonateFallbackConnectionId: null,
    visionFallbackConnectionId: null,
    scheduleFallbackConnectionId: null,
  });
  // This bare app has no error handler, so a schema failure is a 500 here and a 400 in the server.
  assert.notEqual((await putFeatureModels({ mariConnectionId: "" })).statusCode, 200, "empty ids are rejected");
  const merged = await putFeatureModels({ mariConnectionId: backup.connectionId });
  assert.equal(merged.statusCode, 200, merged.body);
  const chosen = {
    mariConnectionId: backup.connectionId,
    omnibarAsideConnectionId: LOCAL_SIDECAR_CONNECTION_ID,
    impersonateConnectionId: primary.connectionId,
    visionConnectionId: null,
    scheduleConnectionId: null,
    mariFallbackConnectionId: null,
    omnibarAsideFallbackConnectionId: null,
    impersonateFallbackConnectionId: null,
    visionFallbackConnectionId: null,
    scheduleFallbackConnectionId: null,
  };
  assert.deepEqual(merged.json(), chosen, "one field changes, the others stay");
  assert.deepEqual(await getFeatureModels(), chosen);
  const sentinels = await putFeatureModels({ omnibarAsideConnectionId: "mari", impersonateConnectionId: "random" });
  assert.equal(sentinels.statusCode, 200, sentinels.body);
  assert.deepEqual(
    sentinels.json(),
    { ...chosen, omnibarAsideConnectionId: "mari", impersonateConnectionId: "random" },
    '"Same as Prof. Mari" and "Random" are kept',
  );
  assert.equal((await putFeatureModels({ mariConnectionId: "random" })).json().mariConnectionId, null);
  assert.equal(
    (await putFeatureModels({ visionConnectionId: LOCAL_SIDECAR_CONNECTION_ID })).json().visionConnectionId,
    null,
    "the local model cannot read images",
  );
  assert.equal(
    (await putFeatureModels({ scheduleConnectionId: "random" })).json().scheduleConnectionId,
    "random",
    "The Schedules job keeps the random pool",
  );
  assert.equal(
    (await putFeatureModels({ scheduleFallbackConnectionId: "random" })).json().scheduleFallbackConnectionId,
    null,
  );
  await putFeatureModels(chosen);

  // Mari uses the Model selected for this request or, if omitted, her saved Model.
  const mari = new ProfessorMariWorkspaceService({ db } as never) as unknown as {
    resolveConnection(id?: string | null, feature?: "mari" | "aside"): Promise<{ id: string; apiKey: string } | null>;
  };
  assert.equal((await mari.resolveConnection(undefined))?.id, backup.connectionId, "the setting picks Mari's Model");
  assert.equal((await mari.resolveConnection(undefined))?.apiKey, "key-backup", "the key is decrypted");
  assert.equal((await mari.resolveConnection(null, "aside"))?.id, LOCAL_SIDECAR_CONNECTION_ID, "the aside setting");
  assert.equal((await mari.resolveConnection(backup.connectionId))?.id, backup.connectionId);
  await accounts.update(backup.accountId, { enabled: false });
  await accounts.update(primary.accountId, { enabled: true });
  await connections.update(primary.connectionId, { defaultForAgents: true });
  assert.equal(
    (await mari.resolveConnection(primary.connectionId))?.id,
    primary.connectionId,
    "an explicit switch works",
  );
  assert.equal(await mari.resolveConnection(undefined), null, "a blocked saved Model cannot use the agents default");
  await putFeatureModels({ mariConnectionId: primary.connectionId });
  assert.equal((await mari.resolveConnection(undefined))?.id, primary.connectionId, "the new saved Model is usable");
  assert.equal(
    await mari.resolveConnection(backup.connectionId),
    null,
    "a blocked explicit choice cannot use the saved Model or the agents default",
  );
  await putFeatureModels({ mariConnectionId: backup.connectionId });
  await accounts.update(primary.accountId, { enabled: false });
  assert.equal((await mari.resolveConnection(undefined))?.id ?? null, null, "nothing usable and no sidecar model");
  await accounts.update(backup.accountId, { enabled: true });
  await accounts.update(primary.accountId, { enabled: true });

  // Deleting a Model clears it from the setting; the others stay.
  await connections.remove(backup.connectionId);
  assert.equal(await mari.resolveConnection(undefined), null, "deleting Mari's Model cannot select the agents default");
  assert.deepEqual(await getFeatureModels(), {
    mariConnectionId: null,
    omnibarAsideConnectionId: LOCAL_SIDECAR_CONNECTION_ID,
    impersonateConnectionId: primary.connectionId,
    visionConnectionId: null,
    scheduleConnectionId: null,
    mariFallbackConnectionId: null,
    omnibarAsideFallbackConnectionId: null,
    impersonateFallbackConnectionId: null,
    visionFallbackConnectionId: null,
    scheduleFallbackConnectionId: null,
  });
  await connections.remove(primary.connectionId);
  assert.equal((await getFeatureModels()).impersonateConnectionId, null);

  // Admin reset of connections clears accounts and the setting.
  await putFeatureModels({ ...chosen, mariConnectionId: null, impersonateConnectionId: null });
  assert((await db.select().from(connectionAccounts)).length >= 2);
  const reset = await app.inject({
    method: "POST",
    url: "/api/admin/expunge",
    payload: { confirm: true, scopes: ["connections"] },
  });
  assert.equal(reset.statusCode, 200, reset.body);
  assert.deepEqual(await db.select().from(connectionAccounts), []);
  assert.equal(await settings.get(FEATURE_MODEL_CONNECTIONS_SETTINGS_KEY), null);

  console.log("Connection account resolvers regression passed.");
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
