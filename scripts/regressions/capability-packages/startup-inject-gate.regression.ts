import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";
import { runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

// A background task that calls app.inject() while startup is still registering routes used to boot Fastify early.
// Every later capability package then failed with "Root plugin has already booted" and the next addHook threw and
// killed the server. The gate holds such calls until registration has finished.
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";
const store = makeTempStore("startup-inject-gate");
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { holdInjectUntilRegistered, failInjectFastDuring, InjectDuringRegistrationError } =
  await import("../../../packages/server/src/lib/fastify-inject-gate.js");

const app = Fastify();
const release = holdInjectUntilRegistered(app);
app.get("/early", async () => ({ ok: "early" }));

// A background call fires before registration is finished.
const earlyCall = app.inject({ method: "GET", url: "/late" });
await new Promise((resolve) => setTimeout(resolve, 20));

// Registration continues after the early call: this used to throw "already listening/booted".
app.get("/late", async () => ({ ok: "late" }));
app.addHook("onRequest", async () => undefined);
await app.register(async (child) => {
  child.get("/plugin", async () => ({ ok: "plugin" }));
});

release();
const late = await earlyCall;
assert.equal(late.statusCode, 200, "the held request runs after registration and reaches a route added later");
assert.deepEqual(late.json(), { ok: "late" });
assert.equal((await app.inject({ method: "GET", url: "/plugin" })).statusCode, 200, "calls after release run directly");

// Callback style is held too.
const app2 = Fastify();
const release2 = holdInjectUntilRegistered(app2);
const callbackResult = new Promise<number>((resolve, reject) =>
  app2.inject({ method: "GET", url: "/cb" }, (error, response) =>
    error ? reject(error) : resolve(response!.statusCode),
  ),
);
app2.get("/cb", async () => "ok");
release2();
assert.equal(await callbackResult, 200);
await app.close();
await app2.close();

// A held callback-style call whose inject() throws synchronously once released reports the error to its callback
// instead of leaving an unhandled rejection.
const throwing = {
  inject: (..._args: unknown[]) => {
    throw new Error("synchronous inject failure fixture");
  },
};
const releaseThrowing = holdInjectUntilRegistered(
  throwing as unknown as Parameters<typeof holdInjectUntilRegistered>[0],
);
const syncThrow = new Promise<unknown>((resolve) =>
  (throwing.inject as (options: unknown, callback: (error: unknown) => void) => void)({ url: "/x" }, resolve),
);
releaseThrowing();
assert.match(String((await syncThrow) as Error), /synchronous inject failure fixture/u);

// Startup must not hang on a call that registration itself awaits (a capability package awaiting runInternalRoute
// inside activate() or selfCheck()): inside failInjectFastDuring such a call fails at once, promise and callback style.
const app3 = Fastify();
const release3 = holdInjectUntilRegistered(app3);
app3.get("/internal", async () => "ok");
const startedAt = Date.now();
await assert.rejects(
  failInjectFastDuring(() => app3.inject({ method: "GET", url: "/internal" })),
  (error: unknown) => error instanceof InjectDuringRegistrationError,
);
const callbackError = await failInjectFastDuring(
  () => new Promise<unknown>((resolve) => app3.inject({ method: "GET", url: "/internal" }, (error) => resolve(error))),
);
assert.ok(callbackError instanceof InjectDuringRegistrationError);
assert.ok(Date.now() - startedAt < 5_000, "the awaited call fails fast instead of waiting for registration");
// A timer started inside activate() that fires after it returned is held like any background call.
let timerCall: Promise<{ statusCode: number }> | null = null;
await failInjectFastDuring(async () => {
  setTimeout(() => {
    timerCall = app3.inject({ method: "GET", url: "/internal" }) as unknown as Promise<{ statusCode: number }>;
  }, 10);
});
await new Promise((resolve) => setTimeout(resolve, 30));
assert.ok(timerCall, "the timer fired");
app3.get("/after", async () => "after");
release3();
assert.equal((await timerCall!).statusCode, 200);
await app3.close();

// Any other held call gives up after maxHoldMs, so startup fails loudly instead of hanging forever.
const app4 = Fastify();
holdInjectUntilRegistered(app4, { warnAfterMs: 5, maxHoldMs: 20 });
// The gate's timers are unref'd (they must not keep a server alive); keep this script alive until the limit fires.
const keepAlive = setTimeout(() => undefined, 5_000);
await assert.rejects(
  app4.inject({ method: "GET", url: "/never" }) as unknown as Promise<unknown>,
  (error: unknown) => error instanceof InjectDuringRegistrationError,
);
clearTimeout(keepAlive);
await app4.close();

// buildApp installs the gate right after creating the instance and releases it only at the very end: a call a package
// makes while the runtime starts is held until every route is registered, the health route (the last) included.
{
  const { buildApp } = await import("../../../packages/server/src/app.js");
  const { capabilityModuleRuntime } =
    await import("../../../packages/server/src/services/capability-packages/capability-module-runtime.service.js");
  // buildApp() only marks the packages; they load once it listens.
  const prepareRuntime = capabilityModuleRuntime.prepare.bind(capabilityModuleRuntime);
  let heldCall: Promise<{ statusCode: number }> | undefined;
  capabilityModuleRuntime.prepare = async (createPackageApp) => {
    await prepareRuntime(createPackageApp);
    // A package instance's inject() is the app's.
    const packageApp = await createPackageApp!();
    heldCall = packageApp.inject({ method: "GET", url: "/api/health" }) as unknown as typeof heldCall;
  };
  const built = await buildApp();
  capabilityModuleRuntime.prepare = prepareRuntime;
  assert.ok(heldCall, "the packages were marked inside buildApp");
  assert.equal((await heldCall).statusCode, 200, "the call made while packages start waits for the last route");
  await built.close();
}

console.log("startup-inject-gate regression passed");

// A host lifecycle failure must not roll a package back or mark it "error" (that disabled healthy packages for good).
const { capabilityModuleRuntime, isHostLifecycleActivationError } =
  await import("../../../packages/server/src/services/capability-packages/capability-module-runtime.service.js");
const booted = Object.assign(new Error("Root plugin has already booted"), { code: "AVV_ERR_ROOT_PLG_BOOTED" });
const listening = Object.assign(new Error("Fastify instance is already listening. Cannot add route!"), {
  code: "FST_ERR_INSTANCE_ALREADY_LISTENING",
});
assert.equal(isHostLifecycleActivationError(booted), true);
assert.equal(isHostLifecycleActivationError(listening), true);
assert.equal(isHostLifecycleActivationError(new Error("Cannot find module './server.mjs'")), false);

// The rest runs installed packages through the runtime's own start, as buildApp does while it registers routes.
const { capabilityPackageManager } =
  await import("../../../packages/server/src/services/capability-packages/package-manager.service.js");
const { CapabilityHostDependencyError } =
  await import("../../../packages/server/src/platform/capability-native-dependencies.service.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { fileTable, text } = await import("../../../packages/server/src/db/file-schema.js");
const { logger } = await import("../../../packages/server/src/lib/logger.js");

type RuntimeApp = Parameters<typeof capabilityModuleRuntime.start>[0];
type PackageContext = {
  app: RuntimeApp;
  api: {
    registerPrivilegedRoutes(
      routes: (app: { get(path: string, handler: () => Promise<string>): void }) => Promise<void>,
      options: { prefix: string },
    ): Promise<unknown>;
    runInternalRoute(options: { method: "GET"; url: string }): Promise<{ statusCode: number }>;
  };
};
type PackageHooks = {
  activate?: (context: PackageContext) => unknown;
  selfCheck?: (context: PackageContext) => unknown;
};
/** What each installed package does, by "<id>@<version>". Its server.mjs looks itself up here. */
const hooks: Record<string, PackageHooks> = {};
/** The packages whose activate() ran, in order. */
const activated: string[] = [];
(globalThis as { __startupGatePackages?: unknown }).__startupGatePackages = { hooks, activated };

/** Writes one version of a package to the data folder and returns its manifest. */
function writeVersion(id: string, version: string) {
  const name = JSON.stringify(`${id}@${version}`);
  const source = `const { hooks, activated } = globalThis.__startupGatePackages;
export function activate(context) {
  activated.push(${name});
  return hooks[${name}]?.activate?.(context);
}
export const selfCheck = (context) => hooks[${name}]?.selfCheck?.(context);
`;
  const manifest = {
    schemaVersion: 1,
    id,
    name: id,
    version,
    description: "Startup gate fixture",
    engine: { min: "2.3.0", maxExclusive: "3.0.0" },
    kind: ["agent"],
    entrypoints: { server: "server.mjs" },
    permissions: ["routes"],
    restartRequired: false,
    files: [
      {
        path: "server.mjs",
        bytes: Buffer.byteLength(source),
        sha256: createHash("sha256").update(source).digest("hex"),
      },
    ],
  };
  const folder = join(store.dir, "capability-packages", "versions", id, version);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "server.mjs"), source);
  writeFileSync(join(folder, "manifest.json"), JSON.stringify(manifest));
  return manifest;
}

/**
 * Installs these packages in place of the ones before, in this order. Each is at 1.1.0 and waiting for the restart
 * that starts it, with 1.0.0 kept to go back to, as an update leaves it.
 */
function installUpdated(...ids: string[]) {
  activated.length = 0;
  for (const name of Object.keys(hooks)) delete hooks[name];
  const packages = ids.map((id) => ({
    id,
    previousVersion: "1.0.0",
    previousManifest: writeVersion(id, "1.0.0"),
    version: "1.1.0",
    manifest: writeVersion(id, "1.1.0"),
    installedAt: new Date().toISOString(),
    status: "restart-required",
    readiness: "pending",
    error: null,
    legacy: false,
  }));
  writeFileSync(
    join(store.dir, "capability-packages", "installed.json"),
    JSON.stringify({ schemaVersion: 1, packages }),
  );
}

async function installedState(id: string) {
  const found = (await capabilityPackageManager.installed()).find((item) => item.id === id);
  assert.ok(found, `${id} is installed`);
  const { version, previousVersion, status, error } = found;
  return { version, previousVersion, status, error };
}

const activationError = (id: string) => capabilityModuleRuntime.runtimeState().activationErrors[id]?.message;

try {
  await runNamedCases([
    ...(["activate", "selfCheck"] as const).map((step) => ({
      name: `a package whose ${step}() awaits its own route fails at once, and the packages after it still start`,
      async run() {
        installUpdated("waits-for-itself", "healthy");
        let refusal: unknown;
        const callOwnRoute = async ({ api }: PackageContext) => {
          try {
            await api.runInternalRoute({ method: "GET", url: "/api/waits-for-itself/self" });
          } catch (error) {
            refusal = error;
            throw error;
          }
        };
        const registerRoute = ({ api }: PackageContext) =>
          api.registerPrivilegedRoutes(async (routes) => routes.get("/self", async () => "ok"), {
            prefix: "/api/waits-for-itself",
          });
        hooks["waits-for-itself@1.1.0"] =
          step === "activate"
            ? {
                async activate(context) {
                  await registerRoute(context);
                  await callOwnRoute(context);
                },
              }
            : {
                async activate(context) {
                  await registerRoute(context);
                },
                selfCheck: callOwnRoute,
              };
        const app = Fastify();
        // A call that is held instead of refused ends after a second with the gate's other message.
        const release = holdInjectUntilRegistered(app, { maxHoldMs: 1_000 });
        const keepAlive = setTimeout(() => undefined, 60_000);
        try {
          await capabilityModuleRuntime.start(app);
          assert.match(String(refusal), /cannot run while startup is still registering routes/u);
          assert.ok(refusal instanceof InjectDuringRegistrationError);
          assert.equal((await installedState("healthy")).status, "active");
          assert.equal(activated.at(-1), "healthy@1.1.0");
          app.get("/last", async () => "last");
          release();
          assert.equal((await app.inject({ url: "/last" })).statusCode, 200, "registration went on to its end");
        } finally {
          clearTimeout(keepAlive);
          await capabilityModuleRuntime.stop();
          await app.close();
        }
      },
    })),
    ...[
      {
        failure: "a server that has already booted",
        error: /Root plugin has already booted/u,
        tooEarly: true,
        activate: ({ app }: PackageContext) => app.register(async () => undefined),
      },
      {
        failure: "a server that is already listening",
        error: /Fastify instance is already listening/u,
        tooEarly: true,
        activate: ({ app }: PackageContext) => void app.get("/too-late", async () => "late"),
      },
      {
        failure: "an Engine dependency that does not load",
        error: /dependency fixture/u,
        tooEarly: false,
        activate: () => {
          throw new CapabilityHostDependencyError("dependency fixture");
        },
      },
      {
        failure: "a stop during a package's table load",
        error: /closing or closed/u,
        tooEarly: false,
        activate: async () => {
          const db = await createFileNativeDB();
          const table = fileTable("package_startup_gate_stop", { id: text("id").primaryKey() });
          const now = performance.now;
          let clock = 0;
          performance.now = () => (clock += 1000); // Every step of the read ends in a pause.
          try {
            const registered = db._fileStore.registerTables([table], { groupRows: true });
            setImmediate(() => void db._fileStore.close());
            await registered;
          } finally {
            performance.now = now;
          }
        },
      },
    ].map(({ failure, error, tooEarly, activate }) => ({
      name: `${failure} leaves the package as it was, and the next start runs it`,
      async run() {
        installUpdated("updated");
        const before = await installedState("updated");
        assert.deepEqual(before, {
          version: "1.1.0",
          previousVersion: "1.0.0",
          status: "restart-required",
          error: null,
        });
        hooks["updated@1.1.0"] = { activate };
        const warn = mock.method(logger, "warn");
        const logError = mock.method(logger, "error");
        const booted = Fastify();
        await booted.ready();
        try {
          await capabilityModuleRuntime.start(booted);
          assert.deepEqual(activated, ["updated@1.1.0"], "the version before it is not started in its place");
          assert.deepEqual(await installedState("updated"), before, "no rollback and no saved error");
          const shown = (await capabilityPackageManager.installed()).find((item) => item.id === "updated");
          assert.equal(shown?.starting, undefined, "it is not shown as starting for the whole run");
          assert.match(activationError("updated") ?? "it started", error);
          const tooEarlyWarnings = warn.mock.calls.filter(({ arguments: args }) =>
            args.some((arg) => String(arg).includes("the server finished starting too early")),
          );
          assert.equal(tooEarlyWarnings.length, tooEarly ? 1 : 0, "one warning names a server that started too early");
          assert.equal(logError.mock.callCount(), 0, "it is not logged as the package's failure");
          const stopping = warn.mock.calls.filter(({ arguments: args }) => args.includes("the server is stopping"));
          assert.equal(stopping.length, failure.startsWith("a stop") ? 1 : 0);
        } finally {
          warn.mock.restore();
          logError.mock.restore();
          await capabilityModuleRuntime.stop();
          await booted.close();
        }

        delete hooks["updated@1.1.0"];
        const next = Fastify();
        try {
          await capabilityModuleRuntime.start(next);
          assert.deepEqual(await installedState("updated"), { ...before, status: "active" });
          assert.equal(activationError("updated"), undefined);
        } finally {
          await capabilityModuleRuntime.stop();
          await next.close();
        }
      },
    })),
    {
      name: "a package's own failure still takes it back to the version before",
      async run() {
        installUpdated("updated");
        hooks["updated@1.1.0"] = {
          activate() {
            throw new Error("package fixture failure");
          },
        };
        const app = Fastify();
        try {
          await capabilityModuleRuntime.start(app);
          assert.deepEqual(activated, ["updated@1.1.0", "updated@1.0.0"]);
          const { version, status } = await installedState("updated");
          assert.deepEqual({ version, status }, { version: "1.0.0", status: "active" });
        } finally {
          await capabilityModuleRuntime.stop();
          await app.close();
        }
      },
    },
  ]);
} finally {
  await store.remove();
}
