import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

// #12232 step 3: the server listens first, packages load behind it, and their routes are handed over.
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";
process.env.ADMIN_SECRET = "handover-secret";
process.env.MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK = "true";
const store = makeTempStore("capability-route-handover");

// Each fixture package's activate() runs the function the test gives it here.
type Context = Record<string, any>;
const activate: Record<string, (context: Context) => unknown> = {};
const entered: string[] = [];
(globalThis as Record<string, unknown>).__handover = { activate, entered };

const packagesRoot = join(store.dir, "capability-packages");
const VERSION = "1.0.0";
const agent = (id: string) => ({
  id,
  name: `Agent ${id}`,
  description: "Fixture agent.",
  phase: "post_processing",
  enabledByDefault: false,
  category: "misc",
  defaultPromptTemplate: "Do it.",
});

function install(shapes: Record<string, { permissions: string[]; agents?: boolean }>) {
  rmSync(packagesRoot, { recursive: true, force: true });
  entered.length = 0;
  const packages = Object.entries(shapes).map(([id, { permissions, agents }]) => {
    const files: Record<string, string> = {
      "server.mjs": `export async function activate(context) {
  const { activate, entered } = globalThis.__handover;
  entered.push(${JSON.stringify(id)});
  return await activate[${JSON.stringify(id)}]?.(context);
}`,
      ...(agents && { "agents.json": JSON.stringify([agent(id)]) }),
    };
    const root = join(packagesRoot, "versions", id, VERSION);
    mkdirSync(root, { recursive: true });
    for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text);
    return {
      id,
      version: VERSION,
      manifest: {
        schemaVersion: 1,
        id,
        name: `Package ${id}`,
        version: VERSION,
        description: "Handover fixture.",
        engine: { min: "2.0.0", maxExclusive: "99.0.0" },
        kind: ["agent"],
        entrypoints: { server: "server.mjs", ...(agents && { agents: "agents.json" }) },
        files: Object.entries(files).map(([path, text]) => ({
          path,
          sha256: createHash("sha256").update(text).digest("hex"),
          bytes: Buffer.byteLength(text),
        })),
        permissions,
        ...(permissions.includes("scenes") && {
          schemaVersion: 2,
          capabilityApi: { major: 1, minor: 66 },
          builtAgainst: { engineVersion: "2.5.4", engineCommit: "0".repeat(40) },
        }),
        restartRequired: false,
      },
      installedAt: "2026-01-01T00:00:00.000Z",
      status: "active",
      readiness: "ready",
      error: null,
      legacy: false,
    };
  });
  writeFileSync(join(packagesRoot, "installed.json"), JSON.stringify({ schemaVersion: 1, packages }));
}
const installed = (id: string) =>
  JSON.parse(readFileSync(join(packagesRoot, "installed.json"), "utf8")).packages.find(
    (item: { id: string }) => item.id === id,
  );

const gate = () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  return { held, release };
};
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
const until = async (done: () => unknown, label: string) => {
  const deadline = performance.now() + 15_000;
  while (!(await done())) {
    assert.ok(performance.now() < deadline, `timed out: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const provider = await startFakeProvider((_body, response) => {
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "Fine reply." } }] }));
});

// regression-layout: source-path the server it starts is imported from here; the only file read is installed.json.
const server = "../../../packages/server/src";
const { buildApp } = await import(`${server}/app.js`);
const { capabilityModuleRuntime: runtime, CAPABILITY_START_TIMEOUT_MS } = await import(
  `${server}/services/capability-packages/capability-module-runtime.service.js`
);
const { registerCapabilitySceneOrigin, getCapabilitySceneOrigin } = await import(
  `${server}/services/capability-packages/capability-scene-origin.service.js`
);
const { capabilityPackageManager } = await import(`${server}/services/capability-packages/package-manager.service.js`);
const { createAutomaticBackupService } = await import(`${server}/services/backup/automatic-backups.js`);
const { logger } = await import(`${server}/lib/logger.js`);
const { createChatsStorage } = await import(`${server}/services/storage/chats.storage.js`);
const { createConnectionsStorage } = await import(`${server}/services/storage/connections.storage.js`);
const { BUILT_IN_AGENTS } = await import("../../../packages/server/node_modules/@marinara-engine/shared/dist/index.js");

let app: any;
let origin = "";
const boot = async () => {
  app = await buildApp();
  origin = await app.listen({ port: 0, host: "127.0.0.1" });
};
const shutDown = async () => {
  app.server.closeAllConnections();
  await app.close();
};

const send = async (method: string, path: string, init: RequestInit & { json?: unknown } = {}) => {
  const { json, headers, ...rest } = init;
  const response = await fetch(origin + path, {
    method,
    ...rest,
    headers: {
      "x-marinara-csrf": "1",
      ...(json !== undefined && { "content-type": "application/json" }),
      ...(headers as Record<string, string>),
    },
    ...(json !== undefined && { body: JSON.stringify(json) }),
  });
  return { status: response.status, headers: response.headers, text: await response.text() };
};
const admin = { "x-admin-secret": "handover-secret" };
/** What the app shows for a package, which is ahead of installed.json while packages load. */
const readiness = async (id: string) =>
  JSON.parse((await send("GET", "/api/capability-packages/installed")).text).find(
    (entry: { id: string }) => entry.id === id,
  )?.readiness;

/** Reads a server-sent stream as it arrives. */
const stream = (path: string, json: unknown, signal?: AbortSignal) => {
  const events: Array<{ type: string; data: any }> = [];
  const ended = (async () => {
    const response = await fetch(origin + path, {
      method: "POST",
      signal,
      headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
      body: JSON.stringify(json),
    });
    let buffer = "";
    for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) if (line.startsWith("data: ")) events.push(JSON.parse(line.slice(6)));
    }
  })();
  ended.catch(() => {});
  return { events, ended };
};
const waitingFor = (events: Array<{ type: string; data: any }>) =>
  events.filter((event) => event.type === "packages_starting").map((event) => event.data.packages);

/** The order a start takes, routes while and after loading, held messages, agents and the package's own app. */
async function checkLoading() {
  const holds = { "my-agent": gate(), maps: gate(), routes: gate(), other: gate() };
  const seen: { inject?: number; health?: number; apps: unknown[]; released: number } = { apps: [], released: 0 };
  let ownWait: number | undefined;

  // Installed first, but no chat waits for it, so it starts last.
  install({
    other: { permissions: ["prompt-context", "routes"] },
    "my-agent": { permissions: ["agent-runtime"], agents: true },
    maps: { permissions: ["agent-runtime", "routes"] },
    routes: { permissions: ["agent-runtime", "routes"] },
  });
  activate.other = () => holds.other.held;
  activate["my-agent"] = async (context) => {
    // A route that waits for packages, called while this one starts: it must answer, not wait for itself.
    ownWait = (await context.app.inject({ method: "GET", url: "/api/backup/export-profile", headers: admin }))
      .statusCode;
    await holds["my-agent"].held;
  };
  activate.maps = async (context) => {
    seen.apps.push(context.app);
    // Raw use of the server, as World Maps does: its own plugin, hooks and error handler under /api/chats.
    await context.app.register(
      async (chats: any) => {
        chats.addHook("onRequest", async (_request: unknown, reply: any) => void reply.header("x-maps", "yes"));
        chats.setErrorHandler((error: Error, _request: unknown, reply: any) =>
          reply.status(418).send({ maps: error.message }),
        );
        chats.get("/spatial-context/ping", async () => ({ pong: true }));
        chats.get("/spatial-context/broken", async () => {
          throw new Error("broken");
        });
      },
      { prefix: "/api/chats" },
    );
    await holds.maps.held;
  };
  activate.routes = async (context) => {
    seen.apps.push(context.app);
    const asset = join(context.dataDir, "handover-asset");
    mkdirSync(asset, { recursive: true });
    writeFileSync(join(asset, "note.txt"), "from the package");
    await context.api.registerPrivilegedRoutes(
      async (routes: any) => {
        routes.get("/items/:id", async (request: any) => ({ id: request.params.id, q: request.query.q }));
        routes.post("/items", { bodyLimit: 64 }, async (request: any) => request.body);
        routes.get("/limited", { config: { rateLimit: { max: 2, timeWindow: 60_000 } } }, async () => ({}));
        routes.get("/large", async () => ({ text: "a".repeat(20_000) }));
        routes.post("/upload", async (request: any) => {
          const file = await request.file();
          return { name: file.filename, size: (await file.toBuffer()).length };
        });
        routes.get("/file", async (_request: unknown, reply: any) => reply.sendFile("note.txt", asset));
        routes.get("/fails", async () => {
          throw new Error("package error");
        });
      },
      { prefix: "/api/routes" },
    );
    await context.api.registerRoutes(
      [
        {
          method: "GET",
          path: "/clip",
          media: true,
          handler: () => new Response("clip", { headers: { "content-type": "video/mp4" } }),
        },
        {
          method: "POST",
          path: "/raw",
          bodyLimit: 16,
          handler: async (request: Request) => new Response(await request.text()),
        },
        {
          method: "GET",
          path: "/stream",
          handler: () =>
            new Response(new Blob(["one ", "two"]).stream(), { headers: { "content-type": "text/plain" } }),
        },
        {
          method: "GET",
          path: "/abort",
          handler: (request: Request) =>
            new Response(
              new ReadableStream({
                start(controller) {
                  controller.enqueue(new TextEncoder().encode("open"));
                  request.signal.addEventListener("abort", () => (seen.released += 1));
                },
              }),
              { headers: { "content-type": "text/plain" } },
            ),
        },
      ],
      { prefix: "/api/routes" },
    );
    seen.health = (await context.app.inject({ method: "GET", url: "/api/health" })).statusCode;
    seen.inject = (await context.api.runInternalRoute?.("/api/routes/items/early"))?.statusCode;
    await holds.routes.held;
    return () => {};
  };

  const info = mock.method(logger, "info");
  await boot();
  // The server answers while the first package is still held.
  await until(() => entered.length === 1, "first activation");
  assert.deepEqual(entered, ["my-agent"], "packages a chat can wait for start first");
  assert.equal((await send("GET", "/api/health")).status, 200);
  assert.equal((await send("GET", "/api/chats")).status, 200);
  for (const id of ["other", "my-agent", "maps", "routes"]) {
    assert.equal(await readiness(id), "pending", `${id} is starting`);
  }
  assert.ok(
    BUILT_IN_AGENTS.some((item) => item.id === "my-agent"),
    "a starting package's agent is listed from the start",
  );
  assert.match((await send("GET", "/api/capability-packages/agents")).text, /"id":"my-agent"/u);
  await until(() => ownWait !== undefined, "the package's own request");
  assert.equal(ownWait, 500, "a package that waits for packages while starting fails at once");

  const starting = await send("GET", "/api/routes/items/1", { headers: admin });
  assert.equal(starting.status, 503, "a starting package's prefix");
  assert.equal(starting.headers.get("retry-after"), "2");
  assert.deepEqual(JSON.parse(starting.text), {
    error: "Package routes is still starting. Try again in a moment.",
    code: "CAPABILITY_PACKAGE_STARTING",
  });
  assert.equal((await send("GET", "/api/chats/spatial-context/ping")).status, 503, "a path outside its prefix");
  assert.equal((await send("GET", "/api/my-agent/x")).status, 404, "a package without routes owns none");

  const connection = await createConnectionsStorage(app.db).create({
    name: "fake",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    apiKey: "x",
    model: "fake-model",
  });
  const chats = createChatsStorage(app.db);
  const newChat = async () => {
    const chat = await chats.create({ name: "c", mode: "roleplay", characterIds: [], connectionId: connection!.id });
    await chats.patchMetadata(chat!.id, { enableAgents: true, activeAgentIds: ["my-agent"] });
    return chat!.id as string;
  };

  // Held messages: announced, active, stoppable.
  const stopped = await newChat();
  const waiting = stream("/api/generate", { chatId: stopped, userMessage: "hi" });
  await until(() => waiting.events.length > 0, "the waiting event");
  assert.deepEqual(waitingFor(waiting.events), [[{ id: "my-agent", name: "Package my-agent" }]]);
  assert.equal(JSON.parse((await send("GET", `/api/generate/status/${stopped}`)).text).active, true);
  const abort = JSON.parse((await send("POST", "/api/generate/abort", { json: { chatId: stopped } })).text);
  assert.equal(abort.aborted, true, "Stop ends a held message");
  await waiting.ended;
  assert.deepEqual(waitingFor(waiting.events).at(-1), []);
  assert.equal(waiting.events.at(-1)!.type, "error");
  assert.equal(JSON.parse((await send("GET", `/api/generate/status/${stopped}`)).text).active, false);

  // A Stop during the check itself, of a message that turns out not to wait.
  const early = await newChat();
  await chats.patchMetadata(early, { activeAgentIds: ["unrelated"] });
  const check = gate();
  const ids = mock.method(capabilityPackageManager, "packageAgentIds", () => check.held.then(() => []));
  const checked = stream("/api/generate", { chatId: early, userMessage: "too early" });
  await until(() => ids.mock.callCount() > 0, "the check of the chat's packages");
  await send("POST", "/api/generate/abort", { json: { chatId: early } });
  check.release();
  await checked.ended;
  ids.mock.restore();
  assert.deepEqual(await chats.listMessages(early), [], "a message stopped during the check is not saved");

  const left = await newChat();
  const leaving = new AbortController();
  const gone = stream("/api/generate", { chatId: left, userMessage: "keep me" }, leaving.signal);
  await until(() => gone.events.length > 0, "the second waiting event");
  leaving.abort();

  const invalid = { chatId: left, agentTypes: ["my-agent"], illustratorStillOnly: true };
  const refused = await send("POST", "/api/generate/retry-agents", { json: invalid });
  assert.equal(refused.status, 400, "an invalid retry is refused before it waits");
  const retried = await newChat();
  await chats.createMessage({ chatId: retried, role: "assistant", content: "A hill.", characterId: null });
  const retry = stream("/api/generate/retry-agents", { chatId: retried, agentTypes: ["my-agent"] });
  await until(() => retry.events.length > 0, "the retry's waiting event");
  assert.equal(retry.events[0]!.type, "packages_starting");
  const ended = await newChat();
  const endedRetry = stream("/api/generate/retry-agents", { chatId: ended, agentTypes: ["my-agent"] });
  await until(() => endedRetry.events.length > 0, "the stopped retry's waiting event");
  await send("POST", "/api/generate/abort", { json: { chatId: ended, agentsOnly: true } });
  await endedRetry.ended;
  assert.equal(endedRetry.events.at(-1)!.type, "error", "stopping the agents ends a waiting retry");

  holds["my-agent"].release();
  await until(async () => (await chats.listMessages(left)).at(-1)?.content === "Fine reply.", "a left client's reply");
  await retry.ended;
  assert.deepEqual(waitingFor(retry.events).at(-1), []);

  holds.maps.release();
  holds.routes.release();
  await until(() => entered.includes("other"), "the last package");
  assert.equal(seen.health, 200, "a package's inject() reaches the whole app");
  assert.equal(seen.inject, 503, "its own route is not open while it starts");
  assert.notEqual(seen.apps[0], app, "a package gets its own instance");
  assert.notEqual(seen.apps[0], seen.apps[1]);

  // World Maps' shape, with its own hooks and error handler.
  const ping = await send("GET", "/api/chats/spatial-context/ping");
  assert.deepEqual([ping.status, ping.headers.get("x-maps"), ping.text], [200, "yes", '{"pong":true}']);
  assert.equal((await send("GET", "/api/chats/spatial-context/broken")).status, 418);

  const item = await send("GET", "/api/routes/items/7?q=x", { headers: admin });
  assert.deepEqual([item.status, item.text], [200, '{"id":"7","q":"x"}']);
  assert.equal(item.headers.get("cache-control"), "no-store");
  assert.ok(item.headers.get("x-content-type-options"), "the Engine's security headers");
  assert.ok(item.headers.get("x-request-id"));
  assert.equal((await send("GET", "/api/routes/items/7")).status, 403, "the privileged gate");
  assert.equal((await send("HEAD", "/api/routes/items/7", { headers: admin })).status, 200);
  assert.equal((await send("GET", "/api/routes/nope", { headers: admin })).status, 404);
  assert.equal(
    (await send("POST", "/api/routes/items", { headers: admin, json: { text: "a".repeat(100) } })).status,
    413,
    "a route's own bodyLimit",
  );
  assert.equal(
    (await send("POST", "/api/routes/items", { headers: { ...admin, origin: "https://evil.example" }, json: {} }))
      .status,
    403,
    "CSRF",
  );
  const limited = [];
  for (let i = 0; i < 3; i++) limited.push((await send("GET", "/api/routes/limited", { headers: admin })).status);
  assert.deepEqual(limited, [200, 200, 429], "a route's own rate limit");
  const large = await send("GET", "/api/routes/large", { headers: { ...admin, "accept-encoding": "gzip" } });
  assert.equal(large.headers.get("content-encoding"), "gzip", "compression");
  const form = new FormData();
  form.append("file", new Blob(["12345"]), "five.txt");
  const uploaded = await send("POST", "/api/routes/upload", { headers: admin, body: form });
  assert.deepEqual([uploaded.status, uploaded.text], [200, '{"name":"five.txt","size":5}']);
  assert.equal((await send("GET", "/api/routes/file", { headers: admin })).text, "from the package");
  const failed = await send("GET", "/api/routes/fails", { headers: admin });
  assert.equal(failed.status, 500);
  assert.ok(!failed.text.includes("package error"), "the Engine's error handler answers");
  assert.equal((await send("GET", "/api/routes/clip")).text, "clip", "a media route needs no admin secret");
  const raw = await send("POST", "/api/routes/raw", {
    headers: { ...admin, "content-type": "application/zip" },
    body: "zipbytes",
  });
  assert.deepEqual([raw.status, raw.text], [200, "zipbytes"], "a web route takes any body");
  assert.equal((await send("GET", "/api/routes/stream", { headers: admin })).text, "one two");
  const aborting = new AbortController();
  const open = await fetch(`${origin}/api/routes/abort`, { headers: admin, signal: aborting.signal });
  await open.body!.getReader().read();
  aborting.abort();
  await until(() => seen.released === 1, "the client leaving reaches the handler");
  const context = seen.apps[1] as any;
  assert.equal((await context.inject("/api/health")).statusCode, 200);
  assert.equal((await send("GET", "/api/other/x", { headers: admin })).status, 503, "still starting");

  // An install-time change to a package that has settled works while another still loads.
  assert.equal((await send("DELETE", "/api/capability-packages/routes", { headers: admin })).status, 200);
  assert.equal((await send("GET", "/api/routes/items/7", { headers: admin })).status, 404);
  holds.other.release();
  await until(async () => (await readiness("other")) === "ready", "all loaded");
  assert.equal(installed("routes"), undefined, "the loading loop did not bring the removed package back");
  await until(async () => (await send("GET", "/api/other/x", { headers: admin })).status === 404, "plain 404 again");
  await until(
    () => info.mock.calls.some((call) => String(call.arguments[0]).includes("autonomous scheduler started")),
    "the scheduler starts after the packages",
  );
  info.mock.restore();
  await shutDown();
}

/** A package that never finishes is given up on, and the next one starts. */
async function checkTimeLimit() {
  const never = gate();
  let context: Context = {};
  install({ hung: { permissions: ["agent-runtime", "routes", "scenes"] }, after: { permissions: ["agent-runtime"] } });
  activate.hung = async (value) => {
    context = value;
    await never.held;
  };
  delete activate.after;
  mock.timers.enable({ apis: ["setTimeout"] });
  await boot();
  while (!context.api) await tick();
  mock.timers.tick(CAPABILITY_START_TIMEOUT_MS);
  mock.timers.reset();
  await until(() => entered.includes("after"), "the package after the hung one");
  await until(() => installed("hung").readiness === "error", "the written states");
  const hung = installed("hung");
  assert.equal(hung.readiness, "error");
  assert.match(hung.readinessError, /^Didn't start within 15 minutes\. Restart Marinara Engine/u);
  assert.equal(hung.status, "active", "the next start tries again");
  assert.equal(hung.version, VERSION);
  assert.throws(() => context.api.registerService("hung:late", {}), /activation ended/u);
  const replacement = { getContext: () => null };
  const release = registerCapabilitySceneOrigin("hung", replacement);
  assert.throws(() => context.api.registerSceneOrigin({ getContext: () => null }), /activation ended/u);
  assert.equal(getCapabilitySceneOrigin("hung"), replacement, "the provider that took over stays");
  release();
  assert.equal((await send("DELETE", "/api/capability-packages/hung", { headers: admin })).status, 200);
  await shutDown();
}

/** A package that takes long holds up neither the others nor the chats that use them. */
async function checkSlowPackage() {
  const slow = gate();
  install({ slow: { permissions: ["agent-runtime"] }, chess: { permissions: ["agent-runtime"] } });
  activate.slow = () => slow.held;
  const registry = join(packagesRoot, "installed.json");
  writeFileSync(
    registry,
    readFileSync(registry, "utf8").replaceAll('"status":"active"', '"status":"restart-required"'),
  );
  await boot();
  const shown = JSON.parse((await send("GET", "/api/capability-packages/installed")).text);
  assert.deepEqual(
    shown.map((entry: { status: string; starting?: true }) => [entry.status, entry.starting]),
    [
      ["active", true],
      ["active", true],
    ],
    "a package that waited for this restart is starting",
  );
  await until(async () => (await readiness("chess")) === "ready", "the package behind the slow one");
  assert.equal(await readiness("slow"), "pending");
  slow.release();
  await until(async () => (await readiness("slow")) === "ready", "the slow package");
  delete activate.slow;
  await shutDown();
}

/** A package given up on while its files are checked does not run later. */
async function checkGivenUpBeforeActivate() {
  const check = gate();
  const verify = capabilityPackageManager.verifiedRuntimeFiles.bind(capabilityPackageManager);
  let checking = false;
  let checked: Promise<unknown> | undefined;
  const files = mock.method(capabilityPackageManager, "verifiedRuntimeFiles", async (item: { id: string }) => {
    if (item.id !== "slow") return verify(item);
    checking = true;
    return (checked = check.held.then(() => verify(item)));
  });
  install({ slow: { permissions: ["agent-runtime"] }, after: { permissions: ["agent-runtime"] } });
  mock.timers.enable({ apis: ["setTimeout"] });
  await boot();
  while (!checking) await tick();
  mock.timers.tick(CAPABILITY_START_TIMEOUT_MS);
  mock.timers.reset();
  await until(() => entered.includes("after"), "the package after the slow one");
  check.release();
  await checked;
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.deepEqual(entered, ["after"], "the slow package does not run after it failed");
  files.mock.restore();
  await shutDown();
}

/** Closing the server while a package loads starts nothing further and answers what waits. */
async function checkShutdown() {
  const never = gate();
  install({ stuck: { permissions: ["agent-runtime"], agents: true }, next: { permissions: ["agent-runtime"] } });
  activate.stuck = () => never.held;
  await boot();
  await until(() => entered.includes("stuck"), "activation");
  const held = send("GET", "/api/backup/export-profile", { headers: admin });
  await new Promise((resolve) => setTimeout(resolve, 200));
  const began = performance.now();
  await app.close();
  assert.ok(performance.now() - began < 8_000, "the starting package gets a short bound");
  assert.equal((await held).status, 503);
  assert.deepEqual(entered, ["stuck"], "no further activation starts");
  assert.equal(installed("stuck").status, "active");

  delete activate.stuck;
  await boot();
  const { lastError } = await createAutomaticBackupService(app.db).loadSettings();
  assert.equal(lastError, null, "quitting is not a failed backup");
  await shutDown();
}

/** A closed route table is not the package's fault, and a host without listen keeps its order and its app. */
async function checkHostWithoutListen() {
  const host = { db: undefined } as never;
  const apps: unknown[] = [];
  install({ late: { permissions: [] }, early: { permissions: ["agent-runtime"] } });
  activate.late = (context) => void apps.push(context.app);
  activate.early = () => {
    throw new Error("Capability package early must be restarted before new privileged routes can be activated");
  };
  await runtime.start(host);
  assert.deepEqual(entered, ["late", "early"], "installed order");
  assert.equal(apps[0], host, "the host's own app");
  assert.equal(installed("late").readiness, "ready", "loading is over when start resolves");
  assert.equal(installed("early").status, "active", "a refusal saves no error");
  await runtime.stop();
}

// A failed case leaves its server and timers to the next one otherwise.
const isolated = (run: () => Promise<void>) => async () => {
  try {
    await run();
  } finally {
    mock.timers.reset();
    mock.restoreAll();
    app?.server.closeAllConnections();
    await app?.close();
    app = undefined;
  }
};
try {
  await runNamedCases([
    { name: "the app answers and holds what it must while packages load", run: isolated(checkLoading) },
    { name: "a slow package does not hold up the others", run: isolated(checkSlowPackage) },
    { name: "a package that never finishes is given up on", run: isolated(checkTimeLimit) },
    { name: "a package given up on early does not run later", run: isolated(checkGivenUpBeforeActivate) },
    { name: "closing while a package loads leaves nothing behind", run: isolated(checkShutdown) },
    { name: "a host that never listens loads packages first", run: checkHostWithoutListen },
  ]);
} finally {
  await provider.close();
  await store.remove();
}
