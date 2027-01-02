import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { runNamedCases } from "../fixtures/named-cases.js";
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
const packages = ["my-agent", "broken", "hierarchical-maps", "slurp-like", "other-agent"];
const shapes: Record<string, { permissions: string[]; kind?: string[] }> = {
  "my-agent": { permissions: ["agent-runtime"] },
  broken: { permissions: ["agent-runtime"] },
  "hierarchical-maps": { permissions: ["agent-runtime", "prompt-context"] },
  "slurp-like": { permissions: ["prompt-context"] },
  "other-agent": { permissions: ["agent-runtime"] },
  // Noodle's shape: neither an agent nor a prompt-context package.
  noodle: { permissions: ["ui"] },
  uno: { permissions: ["agent-runtime"], kind: ["agent", "turn-game"] },
  chess: { permissions: ["agent-runtime"], kind: ["agent", "turn-game"] },
  "conversation-calls": { permissions: ["agent-runtime"] },
  "my-experience": { permissions: ["ui"] },
  illustrator: { permissions: ["agent-runtime"] },
  spotify: { permissions: ["agent-runtime"] },
};
// World Maps releases before file-native storage are refused at start.
const VERSION = "9.0.0";
const packagesRoot = join(store.dir, "capability-packages");
/** Writes these packages' files and makes them the installed ones, each held in activate() until released. */
const install = (...ids: string[]) => {
  hooks.entered.clear();
  const records = ids.map((id) => {
    const { permissions, kind = ["agent"] } = shapes[id]!;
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
        kind,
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
};

let asked = 0;
const provider = await startFakeProvider((_body, response) => {
  asked++;
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "Fine reply." } }] }));
});

const server = "../../../packages/server/src";
const { replaceBuiltInAgentDefinitions } =
  await import("../../../packages/server/node_modules/@marinara-engine/shared/dist/index.js");
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB } = await import(`${server}/db/connection.js`);
const { holdInjectUntilRegistered } = await import(`${server}/lib/fastify-inject-gate.js`);
const { capabilityModuleRuntime: runtime } = await import(
  `${server}/services/capability-packages/capability-module-runtime.service.js`
);
const { capabilityPackageManager } = await import(`${server}/services/capability-packages/package-manager.service.js`);
const { createChatsStorage } = await import(`${server}/services/storage/chats.storage.js`);
const { createConnectionsStorage } = await import(`${server}/services/storage/connections.storage.js`);

const { waitForChatPackages } = await import(`${server}/services/capability-packages/capability-package-gates.js`);
const { createAgentsStorage } = await import(`${server}/services/storage/agents.storage.js`);
const { createGameEngineStateStorage } = await import(`${server}/services/storage/game-engine-state.storage.js`);
const { createAutomaticBackupService } = await import(`${server}/services/backup/automatic-backups.js`);
const { createGameStateStorage } = await import(`${server}/services/storage/game-state.storage.js`);
const { migrateLegacyDefaultAgentPrompts } = await import(`${server}/services/agents/default-prompt-migration.js`);
const { agentConfigs } = await import(`${server}/db/schema/index.js`);
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
const activeAgentRuns = new Map();
app.decorate("activeAgentRuns", activeAgentRuns);
const releaseInject = holdInjectUntilRegistered(app);
for (const [file, name, prefix] of [
  ["agents", "agentsRoutes", "/api/agents"],
  ["backup", "backupRoutes", "/api/backup"],
  ["capability-packages", "capabilityPackagesRoutes", "/api/capability-packages"],
  ["chats", "chatsRoutes", "/api/chats"],
  ["game", "gameRoutes", "/api/game"],
  ["generate", "generateRoutes", "/api/generate"],
  ["import", "importRoutes", "/api/import"],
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
const newChat = async (mode: "roleplay" | "game" | "conversation", metadata: Record<string, unknown> = {}) => {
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
const until = async (done: () => boolean | Promise<boolean>) => {
  let ok = await done();
  for (let i = 0; i < 500 && !ok; i++) ok = await new Promise((resolve) => setTimeout(resolve, 10)).then(done);
  assert.ok(ok, "timed out");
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** True when `promise` settles within `ms`. */
const settlesWithin = (promise: Promise<unknown>, ms: number) =>
  Promise.race([
    promise.then(
      () => true,
      () => true,
    ),
    sleep(ms).then(() => false),
  ]);
/** Starts a runtime with only this package and holds it in activate(). Returns what releases it. */
const startHeld = async (id: string) => {
  install(id);
  const started = runtime.start(app);
  await until(() => hooks.entered.has(id));
  return async () => {
    release[id]!();
    await started;
  };
};

// Every gated route with the package that has to hold it, null for "all of them". What the route answers afterwards
// does not matter here: most get too little to do anything. Each request builds its own fixture.
type Request = [method: string, path: string, body?: unknown];
type Row = [holder: string | null, name: string, request: () => Request | Promise<Request>];
// The row of the package's own agent type: a second row of one type gets a suffixed, custom type.
const agentRow = async () => {
  const agents = createAgentsStorage(db);
  const saved =
    (await agents.getByType("other-agent")) ??
    (await agents.create({
      type: "other-agent",
      name: "Other",
      description: "",
      phase: "parallel",
      enabled: true,
      connectionId: null,
      promptTemplate: "",
      imagePath: null,
      settings: {},
    }));
  return saved!.id;
};
const threadOrigin = { packageId: "slurp-like", originId: "thread" };
const scene = () => newChat("roleplay", { scenePackageOrigin: threadOrigin, sceneStatus: "active" });
const maps = "hierarchical-maps";
const other = "other-agent";
const mapsChat = () => newChat("roleplay", { enableAgents: true, activeAgentIds: ["hierarchical-maps"] });
const rows: Row[] = [
  [maps, "manual tracker edit", async () => ["PATCH", `/api/chats/${await mapsChat()}/game-state`, { manual: true }]],
  [
    maps,
    "tracker sync from cards",
    async () => ["POST", `/api/chats/${await mapsChat()}/game-state/sync-from-cards`, {}],
  ],
  ...(
    [
      ["PUT", "map/binding"],
      ["POST", "combat/tactical/start"],
      ["POST", "storyboard/generate"],
      ["POST", "generate-assets"],
      ["POST", "generate-assets/preview"],
      ["POST", "weather/update"],
    ] as const
  ).map(([method, path]): Row => [maps, path, async () => [method, `/api/game/${path}`, { chatId: await mapsChat() }]]),
  ...["overworld", "town", "town/interior", "world-journal"].map((path): Row => [
    maps,
    `read ${path}`,
    async () => ["GET", `/api/game/${await mapsChat()}/${path}`],
  ]),
  ...["town/visit", "map/enter", "overworld/walk"].map((path): Row => [
    maps,
    path,
    async () => ["POST", `/api/game/${await mapsChat()}/${path}`, {}],
  ]),
  [null, "profile export start", () => ["POST", "/api/backup/export-profile/start", {}]],
  [maps, "chat branch", () => ["POST", `/api/chats/${plainChat}/branch`, {}]],
  [maps, "chat export", () => ["GET", `/api/chats/${plainChat}/export`]],
  [maps, "bulk export", () => ["POST", "/api/chats/export/bulk", { chatIds: [plainChat] }]],
  [maps, "new session", () => ["POST", "/api/game/session/start", {}]],
  [maps, "checkpoint create", () => ["POST", "/api/game/checkpoint", {}]],
  [maps, "checkpoint load", () => ["POST", "/api/game/checkpoint/load", {}]],
  [maps, "SillyTavern import", () => ["POST", "/api/import/st-chat", {}]],
  [maps, "SillyTavern group import", () => ["POST", "/api/import/st-chat-into-group", {}]],
  [maps, "SillyTavern bulk import", () => ["POST", "/api/import/st-bulk/run", {}]],
  ["slurp-like", "scene create", () => ["POST", "/api/scene/create", { packageOrigin: threadOrigin }]],
  ["slurp-like", "scene plan", () => ["POST", "/api/scene/plan", { packageOrigin: threadOrigin }]],
  ["slurp-like", "scene conclude", async () => ["POST", "/api/scene/conclude", { sceneChatId: await scene() }]],
  [
    "slurp-like",
    "scene abandon",
    async () => ["POST", "/api/scene/abandon", { sceneChatId: await scene(), packageOrigin: {} }],
  ],
  ["slurp-like", "scene fork", async () => ["POST", "/api/scene/fork", { sceneChatId: await scene() }]],
  ["slurp-like", "chat delete", async () => ["DELETE", `/api/chats/${await scene()}`]],
  [other, "agent create", () => ["POST", "/api/agents", { type: other, name: "Other", phase: "parallel" }]],
  [other, "agent change by type", () => ["PATCH", `/api/agents/type/${other}`, {}]],
  [other, "agent change", async () => ["PATCH", `/api/agents/${await agentRow()}`, {}]],
  [other, "agent image", async () => ["POST", `/api/agents/${await agentRow()}/image`, {}]],
  [other, "agent delete", async () => ["DELETE", `/api/agents/${await agentRow()}`]],
  [other, "agent toggle", () => ["PUT", `/api/agents/toggle/${other}`, {}]],
  [other, "agent import", () => ["POST", "/api/agents/import", { agent: { type: other } }]],
  [other, "package install", () => ["POST", `/api/capability-packages/${other}/install`, {}]],
  [other, "package uninstall", () => ["DELETE", `/api/capability-packages/${other}`]],
  [null, "backup create", () => ["POST", "/api/backup", {}]],
  [null, "backup download", () => ["POST", "/api/backup/download", {}]],
  [null, "backup download start", () => ["POST", "/api/backup/download/start", {}]],
  [null, "profile export", () => ["GET", "/api/backup/export-profile"]],
  [null, "profile import", () => ["POST", "/api/backup/import-profile", {}]],
  [null, "profile import undo", () => ["POST", "/api/backup/import-profile/undo", {}]],
];
const sendRow = async (row: Row) => call(...(await row[2]()));

async function checkRouteGates() {
  const failures: string[] = [];
  for (const holder of [maps, "slurp-like", other, null]) {
    const group = rows.filter((row) => row[0] === holder);
    if (holder !== null) {
      const finish = await startHeld("my-agent");
      for (const row of group) {
        if (!(await settlesWithin(sendRow(row), 5000))) failures.push(`${row[1]}: waited for an unrelated package`);
      }
      await finish();
    }
    const finish = await startHeld(holder ?? other);
    const requests = await Promise.all(group.map(async (row) => ({ name: row[1], answer: sendRow(row) })));
    const early = await Promise.all(requests.map(({ answer }) => settlesWithin(answer, 1000)));
    requests.forEach(({ name }, index) => early[index] && failures.push(`${name}: did not wait`));
    await finish();
    for (const { name, answer } of requests) {
      if (!(await settlesWithin(answer, 10_000))) failures.push(`${name}: never answered`);
    }
  }
  assert.deepEqual(failures, []);
}

// The other rules that decide whether a chat waits.
async function checkChatRules() {
  const rule = async (id: string, chatId: string, holds: boolean, label: string) => {
    const finish = await startHeld(id);
    const waiting = waitForChatPackages(db, await chats.getById(chatId));
    assert.equal(!(await settlesWithin(waiting, holds ? 300 : 5000)), holds, label);
    await finish();
    await waiting;
  };
  await rule("noodle", plainChat, false, "Noodle holds no chat");
  await rule("conversation-calls", await newChat("conversation"), true, "an enabled conversation command");
  await rule(
    "conversation-calls",
    await newChat("conversation", { conversationCommandToggles: { call: false } }),
    false,
    "a disabled conversation command",
  );
  const commands = {
    enableAgents: false,
    activeAgentIds: ["illustrator"],
    roleplayCommandsEnabled: true,
    roleplayCommandToggles: { illustrate: true },
  };
  await rule("illustrator", await newChat("roleplay", commands), true, "a Roleplay command with agents off");
  await rule(
    "illustrator",
    await newChat("roleplay", { enableAgents: false, activeAgentIds: ["illustrator"] }),
    false,
    "no Roleplay command",
  );
  await rule("spotify", await newChat("game", { gameUseMusicDj: true }), true, "a game's music");
  await rule("spotify", gameChat, false, "a game without music");
  const playing = await newChat("roleplay");
  await createGameEngineStateStorage(db).create({
    chatId: playing,
    messageId: "",
    swipeIndex: 0,
    gameType: "uno",
    schemaVersion: 1,
    state: "{}",
  });
  await rule("uno", playing, true, "a turn game in progress");
  await rule("uno", plainChat, false, "no turn game");
  runtime.turnGameOwners.set("uno", "uno");
  await rule("chess", playing, false, "a turn game of another package");
  await rule("uno", playing, true, "a turn game whose package registered it and still starts");
  const experience = await newChat("game", { gameExperienceId: "my-experience" });
  await rule("my-experience", experience, true, "the chat's game experience");
  await rule("my-experience", gameChat, false, "another game");

  const finish = await startHeld(maps);
  const move = call("POST", "/api/generate", {
    chatId: plainChat,
    pendingSpatialTransition: {
      destinationId: "there",
      expectedDefinitionRevision: 0,
      expectedCurrentLocationId: null,
      commandId: "move",
    },
  });
  await held(move, "a map move");
  const manualEdit = call("PATCH", `/api/chats/${plainChat}/game-state`, { manual: true });
  assert.equal(await settlesWithin(manualEdit, 5000), true, "a chat without maps is edited at once");
  await finish();
  assert.match((await move).text, /"code":"spatial_/u, "a refusal after the wait keeps its code");

  // The chat is judged again after a wait: an agent switched on meanwhile is waited for too.
  install("my-agent", other);
  let started = runtime.start(app);
  await until(() => hooks.entered.has("my-agent"));
  const switching = await newChat("roleplay", { enableAgents: true, activeAgentIds: ["my-agent"] });
  const reply = call("POST", "/api/generate", { chatId: switching, userMessage: "hi" });
  await held(reply, "the first agent");
  await chats.patchMetadata(switching, { activeAgentIds: ["my-agent", other] });
  release["my-agent"]!();
  await held(reply, "an agent switched on during the wait");
  release[other]!();
  const switched = await reply;
  assert.equal(switched.status, 200);
  assert.match(switched.text, /"packages":\[\{"id":"other-agent"/u, "the chat names the package it waits for now");
  await started;

  // Stop between the wait and the run, here held open by an agent run that still saves. A message
  // that waited ends unsaved; one that did not wait is missed and saved, since its client expects that.
  for (const waits of [true, false]) {
    const between = await newChat("roleplay", waits ? { enableAgents: true, activeAgentIds: ["my-agent"] } : {});
    const release = await startHeld("my-agent");
    let saved = () => {};
    const saving = new Promise<void>((resolve) => (saved = resolve));
    const run = { abortController: new AbortController(), saving };
    activeAgentRuns.set(between, new Set([run]));
    const sent = call("POST", "/api/generate", { chatId: between, userMessage: "typed", stopId: "this" });
    await held(sent, "a message behind an agent run");
    await release();
    await held(sent, "a message behind an agent run, after the packages");
    await call("POST", "/api/generate/abort", { chatId: between, stopId: "this" });
    activeAgentRuns.delete(between);
    saved();
    await sent;
    assert.equal((await chats.listMessages(between)).length, waits ? 0 : 2, `stopped in between, waited: ${waits}`);
  }

  // Dry run works with the chat as it is after the wait, here: deleted.
  const releaseAgent = await startHeld("my-agent");
  const doomed = await newChat("roleplay", { enableAgents: true, activeAgentIds: ["my-agent"] });
  const preview = dryRun(doomed);
  await held(preview, "a dry run");
  await chats.remove(doomed);
  await releaseAgent();
  assert.equal((await preview).status, 404);

  // An Illustrator retry goes on after the client left, as a running one does.
  await createAgentsStorage(db).create({
    type: "illustrator",
    name: "Illustrator",
    description: "",
    phase: "post_processing",
    enabled: true,
    connectionId: connection!.id,
    promptTemplate: "Describe the picture.",
    imagePath: null,
    settings: {},
  });
  const releaseIllustrator = await startHeld("illustrator");
  const drawing = await newChat("roleplay", { enableAgents: true, activeAgentIds: ["illustrator"] });
  await chats.createMessage({ chatId: drawing, role: "assistant", content: "A hill.", characterId: null });
  const gone = new AbortController();
  const retried = call(
    "POST",
    "/api/generate/retry-agents",
    { chatId: drawing, agentTypes: ["illustrator"] },
    gone.signal,
  );
  await held(retried, "an Illustrator retry");
  gone.abort();
  await assert.rejects(retried);
  await pause(); // The server has to see the closed connection before the package is ready.
  const before = asked;
  await releaseIllustrator();
  await until(() => asked > before);

  // An automatic backup that is due waits for every package.
  install(other);
  started = runtime.start(app);
  await until(() => hooks.entered.has(other));
  const backups = createAutomaticBackupService(db);
  await backups.saveSettings({ ...(await backups.loadSettings()), enabled: true });
  const due = backups.runIfDue(true);
  await held(due, "an automatic backup");
  release[other]!();
  await started;
  await due;
  assert.ok((await backups.loadSettings()).lastBackupAt, "the backup ran after the wait");

  // Switched off while a backup waits: none is written.
  const releaseOther = await startHeld(other);
  const cancelled = backups.runIfDue(true);
  await held(cancelled, "a second automatic backup");
  await backups.saveSettings({ ...(await backups.loadSettings()), enabled: false, lastBackupAt: null });
  await releaseOther();
  await cancelled;
  assert.equal(
    (await backups.loadSettings()).lastBackupAt,
    null,
    "a backup switched off during the wait is not written",
  );
}

// A package whose failure cannot be saved does not keep the next ones from starting.
async function checkThrowingStart() {
  install("broken", other);
  release.broken!();
  mock.method(
    capabilityPackageManager,
    "saveRuntimeStates",
    async () => {
      throw new Error("disk full");
    },
    { times: 1 },
  );
  const started = runtime.start(app);
  await until(() => hooks.entered.has(other));
  release[other]!();
  await started;
  assert.deepEqual(
    (await capabilityPackageManager.installed()).map((item) => item.readiness),
    ["error", "ready"],
  );
  assert.deepEqual(runtime.startingPackages(), []);
  mock.restoreAll();
}

// The agent prompt migration runs while the server answers.
async function checkPromptMigration() {
  const shape = { name: "Old", description: "", phase: "parallel", imagePath: null } as const;
  const definition = { ...shape, enabledByDefault: false, category: "misc", defaultPromptTemplate: "Default." };
  replaceBuiltInAgentDefinitions(["edited", "moved", "untouched"].map((id) => ({ ...definition, id })) as any);
  const agents = createAgentsStorage(db);
  const create = (type: string) =>
    agents.create({ ...shape, type, enabled: true, connectionId: null, promptTemplate: "Default.", settings: {} });
  const [edited, moved, untouched] = [await create("edited"), await create("moved"), await create("untouched")];
  const read = await db.select().from(agentConfigs);
  await agents.update(edited!.id, { promptTemplate: "Mine." });
  await agents.update(moved!.id, { phase: "post_processing" });
  const stale = { select: () => ({ from: async () => read }), update: db.update.bind(db) };
  await migrateLegacyDefaultAgentPrompts(stale as never);
  assert.equal((await agents.getById(edited!.id))!.promptTemplate, "Mine.", "an edit made meanwhile stays");
  assert.equal((await agents.getById(moved!.id))!.promptTemplate, "Default.", "also one of another field");
  assert.equal((await agents.getById(untouched!.id))!.promptTemplate, "", "an old default is migrated");
}

// A real start with every shape of package, released one by one.
async function checkStart() {
  install(...packages);
  hooks.injected = undefined;
  const started = runtime.start(app);
  await until(() => hooks.entered.has("my-agent"));
  assert.equal(hooks.injected, "InjectDuringRegistrationError", "activation cannot deadlock on a gated route");
  // As in a real start, where internal requests go through before packages load. Peek prompt makes one here.
  releaseInject();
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
  await until(async () => (await chats.listMessages(abortedChat)).at(-1)?.content === "Fine reply.");
  assert.deepEqual(
    (await chats.listMessages(abortedChat)).map((message: { content: string }) => message.content),
    ["never", "Fine reply."],
    "a held message outlives its connection",
  );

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

  // A backup that fell due while the server was off waits for the packages in a computer's real start.
  await runtime.stop();
  const backups = createAutomaticBackupService(db);
  await backups.saveSettings({ ...(await backups.loadSettings()), enabled: true, lastBackupAt: null });
  install(other);
  const { buildApp } = await import(`${server}/app.js`);
  const built = await buildApp();
  await built.listen({ port: 0, host: "127.0.0.1" });
  await until(() => hooks.entered.has(other));
  await pause();
  assert.equal((await backups.loadSettings()).lastBackupAt, null, "no backup while a package activates");
  release[other]!();
  await until(async () => !!(await backups.loadSettings()).lastBackupAt);
  await built.close();
}

// A failed case leaves packages held and mocks in place otherwise.
const isolated = (run: () => Promise<void>) => async () => {
  try {
    await run();
  } finally {
    mock.restoreAll();
    for (const resolve of Object.values(release)) resolve();
    await runtime.waitForPackages(null);
  }
};
try {
  await runNamedCases([
    { name: "every gated route waits for its package only", run: isolated(checkRouteGates) },
    { name: "a chat waits for the packages it uses", run: isolated(checkChatRules) },
    { name: "a package that cannot be recovered does not stop the others", run: isolated(checkThrowingStart) },
    { name: "the prompt migration keeps an edit made meanwhile", run: isolated(checkPromptMigration) },
    { name: "held operations go on one package at a time", run: isolated(checkStart) },
  ]);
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
