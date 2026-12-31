import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

// #12232: while capability packages start, only what would be wrong or lossy without a package waits for it.
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";
const store = makeTempStore("package-starting-states");

type Hooks = { entered: Set<string>; hold: Record<string, Promise<void>>; injected?: string };
const hooks: Hooks = { entered: new Set(), hold: {} };
(globalThis as unknown as { __packages: Hooks }).__packages = hooks;
const release: Record<string, () => void> = {};

// Activation runs in this order, one at a time.
const packages = [
  { id: "my-agent", permissions: ["agent-runtime"] },
  { id: "broken", permissions: ["agent-runtime"] },
  { id: "hierarchical-maps", permissions: ["agent-runtime", "prompt-context"] },
  { id: "slurp-like", permissions: ["prompt-context"] },
  { id: "other-agent", permissions: ["agent-runtime"] },
];
// World Maps releases before file-native storage are refused at start.
const VERSION = "9.0.0";
const packagesRoot = join(store.dir, "capability-packages");
const records = packages.map(({ id, permissions }) => {
  hooks.hold[id] = new Promise<void>((resolve) => (release[id] = resolve));
  const source = `export async function activate({ app }) {
  const hooks = globalThis.__packages;
  if (${JSON.stringify(id)} === "my-agent") {
    // A gated route called from activate() must fail at once, or the start would wait for itself.
    hooks.injected = await app.inject({ method: "GET", url: "/api/backup/export-profile" }).then(
      () => "answered",
      (error) => error.name,
    );
  }
  hooks.entered.add(${JSON.stringify(id)});
  await hooks.hold[${JSON.stringify(id)}];
  if (${JSON.stringify(id)} === "broken") throw new Error("broken on purpose");
}
`;
  const root = join(packagesRoot, "versions", id, VERSION);
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "server.mjs"), source, "utf8");
  const bytes = Buffer.from(source, "utf8");
  return {
    id,
    version: VERSION,
    manifest: {
      schemaVersion: 1,
      id,
      name: id,
      version: VERSION,
      description: "Starting-state fixture.",
      engine: { min: "2.0.0", maxExclusive: "99.0.0" },
      kind: ["agent"],
      entrypoints: { server: "server.mjs" },
      files: [{ path: "server.mjs", sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length }],
      permissions,
      restartRequired: false,
    },
    installedAt: "2026-01-01T00:00:00.000Z",
    status: "active",
    readiness: "ready",
    error: null,
    legacy: false,
  };
});
writeFileSync(join(packagesRoot, "installed.json"), JSON.stringify({ schemaVersion: 1, packages: records }), "utf8");

const provider = await startFakeProvider((_body, response) => {
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "Fine reply." } }] }));
});

const server = "../../../packages/server/src";
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB } = await import(`${server}/db/connection.js`);
const { holdInjectUntilRegistered } = await import(`${server}/lib/fastify-inject-gate.js`);
const { capabilityModuleRuntime: runtime } = await import(
  `${server}/services/capability-packages/capability-module-runtime.service.js`
);
const { capabilityPackageManager } = await import(`${server}/services/capability-packages/package-manager.service.js`);
const { createChatsStorage } = await import(`${server}/services/storage/chats.storage.js`);
const { createConnectionsStorage } = await import(`${server}/services/storage/connections.storage.js`);

const { createGameStateStorage } = await import(`${server}/services/storage/game-state.storage.js`);
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
const releaseInject = holdInjectUntilRegistered(app);
for (const [file, name, prefix] of [
  ["agents", "agentsRoutes", "/api/agents"],
  ["backup", "backupRoutes", "/api/backup"],
  ["capability-packages", "capabilityPackagesRoutes", "/api/capability-packages"],
  ["chats", "chatsRoutes", "/api/chats"],
  ["game", "gameRoutes", "/api/game"],
  ["generate", "generateRoutes", "/api/generate"],
  ["scene", "sceneRoutes", "/api/scene"],
]) {
  await app.register((await import(`${server}/routes/${file}.routes.js`))[name!], { prefix });
}
const origin = await app.listen({ port: 0, host: "127.0.0.1" });

const chats = createChatsStorage(db);
const connection = await createConnectionsStorage(db).create({
  name: "fake",
  provider: "custom",
  baseUrl: `${provider.origin}/v1`,
  apiKey: "x",
  model: "fake-model",
});
const newChat = async (mode: "roleplay" | "game", metadata: Record<string, unknown> = {}) => {
  const chat = await chats.create({ name: "c", mode, characterIds: [], connectionId: connection!.id });
  await chats.patchMetadata(chat!.id, metadata);
  return chat!.id as string;
};
const plainChat = await newChat("roleplay");
const agentChat = await newChat("roleplay", { enableAgents: true, activeAgentIds: ["my-agent"] });
const abortedChat = await newChat("roleplay", { enableAgents: true, activeAgentIds: ["my-agent"] });
const gameChat = await newChat("game");
await createGameStateStorage(db).create({
  chatId: gameChat,
  messageId: "",
  swipeIndex: 0,
  date: null,
  time: null,
  location: null,
  weather: null,
  temperature: null,
  presentCharacters: [],
  recentEvents: [],
  playerStats: null,
  personaStats: null,
});
const sceneChat = await newChat("roleplay", { scenePackageOrigin: { packageId: "slurp-like", originId: "thread" } });

const send = async (method: string, path: string, body?: unknown, signal?: AbortSignal) => {
  const response = await fetch(origin + path, {
    method,
    signal,
    ...(body !== undefined && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
  return { status: response.status, text: await response.text() };
};
// A failed check drops the other open requests; their rejections must not hide it.
const call = (...args: Parameters<typeof send>) => {
  const request = send(...args);
  request.catch(() => {});
  return request;
};
const pause = () => new Promise((resolve) => setTimeout(resolve, 400));
const until = async (done: () => boolean) => {
  for (let i = 0; i < 500 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(done(), "timed out");
};
const held = async (request: Promise<unknown>, label: string) => {
  let done = false;
  void request.then(
    () => (done = true),
    () => (done = true),
  );
  await pause();
  assert.equal(done, false, `${label} must wait`);
};
const dryRun = (chatId: string) => call("POST", "/api/generate/dryRun", { chatId, returnPrompt: true });

try {
  const started = runtime.start(app);
  await until(() => hooks.entered.has("my-agent"));
  assert.equal(hooks.injected, "InjectDuringRegistrationError", "activation cannot deadlock on a gated route");
  assert.deepEqual(
    (await capabilityPackageManager.installed()).map((item) => item.readiness),
    packages.map(() => "pending"),
    "no package reports last run's ready before it starts",
  );

  // A chat that lists no starting agent does not wait, not even for the prompt-context package.
  assert.equal((await dryRun(plainChat)).status, 200);
  assert.equal((await call("POST", "/api/generate", { chatId: plainChat, userMessage: "hi" })).status, 200);

  let myAgentSettled = false;
  let brokenSettled = false;
  void runtime.waitForPackages(["my-agent"]).then(() => (myAgentSettled = true));
  void runtime.waitForPackages(["broken"]).then(() => (brokenSettled = true));

  const abort = new AbortController();
  const aborted = call("POST", "/api/generate", { chatId: abortedChat, userMessage: "never" }, abort.signal);
  await held(aborted, "generation with a starting agent");
  abort.abort();
  await assert.rejects(aborted);

  const generation = call("POST", "/api/generate", { chatId: agentChat, userMessage: "hello" });
  const preview = dryRun(agentChat);
  const peek = call("POST", `/api/chats/${agentChat}/peek-prompt`, {});
  const retry = call("POST", "/api/generate/retry-agents", { chatId: plainChat, agentTypes: ["my-agent"] });
  const branch = call("POST", `/api/chats/${plainChat}/branch`, {});
  const exported = call("GET", `/api/chats/${plainChat}/export`);
  const checkpoint = call("POST", "/api/game/checkpoint", { chatId: gameChat, label: "l", triggerType: "manual" });
  const scene = call("POST", "/api/scene/abandon", { sceneChatId: sceneChat });
  const uninstall = call("DELETE", "/api/capability-packages/slurp-like");
  const agent = call("POST", "/api/agents", { type: "other-agent", name: "Other", phase: "parallel" });
  const profile = call("GET", "/api/backup/export-profile");
  await held(Promise.race([generation, preview, peek, retry]), "a chat that uses the starting agent");
  await held(Promise.race([branch, exported, checkpoint, scene, uninstall, agent, profile]), "a gated operation");
  assert.equal((await chats.listMessages(agentChat)).length, 0, "nothing is saved while waiting");
  assert.equal(myAgentSettled, false);

  release["my-agent"]!();
  assert.equal((await generation).status, 200);
  assert.equal((await chats.listMessages(agentChat)).at(-1)?.content, "Fine reply.");
  assert.equal((await preview).status, 200);
  assert.equal((await peek).status, 200);
  assert.equal((await retry).status, 200);
  assert.equal(myAgentSettled, true);
  assert.equal(brokenSettled, false);
  assert.equal((await chats.listMessages(abortedChat)).length, 0, "an aborted wait saves nothing");

  release.broken!();
  await until(() => brokenSettled);

  // World Maps operations wait for it, and for nothing unrelated that is still starting.
  await held(branch, "branch");
  release["hierarchical-maps"]!();
  assert.equal((await branch).status, 200);
  assert.equal((await checkpoint).status, 200);
  const firstExport = await exported;
  assert.equal(firstExport.status, 200);
  assert.deepEqual(await call("GET", `/api/chats/${plainChat}/export`), firstExport, "same result as without a wait");

  await held(Promise.race([scene, uninstall, agent, profile]), "that package's operations");
  release["slurp-like"]!();
  assert.equal((await scene).status, 200);
  assert.equal((await uninstall).status, 200);

  await held(Promise.race([agent, profile]), "the last package's operations");
  release["other-agent"]!();
  assert.equal((await agent).status, 200);
  assert.equal((await profile).status, 200);
  await started;
  assert.deepEqual(runtime.startingPackages(), []);
  console.info("ok - package starting states and gates");
} finally {
  releaseInject();
  for (const resolve of Object.values(release)) resolve();
  // A failed check leaves requests open, which would keep close() waiting and hide the failure.
  app.server.closeAllConnections();
  await app.close();
  await provider.close();
  await runtime.stop();
  await store.remove();
}
