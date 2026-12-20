// Admin runtime diagnostics: GET /api/admin/runtime-diagnostics is privileged,
// never cached, carries counts and states only (no row content, no stored
// secrets) and adds what /api/health leaves out: storage residency and whether
// each capability package runtime is actually live. /api/health itself stays
// public for probes, but its local model and GPU section only goes to callers
// who could open the app.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-runtime-diagnostics-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
process.env.DISABLE_REQUEST_LOGGING = "true";
process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";
delete process.env.ADMIN_SECRET;
delete process.env.BASIC_AUTH_USER;
delete process.env.BASIC_AUTH_PASS;

const SECRET = "sk-regression-diagnostics-secret-0000";
const ROW_TEXT = "diagnostics fixture value that must never leave the store";
const MODEL_FILE = "marker-private-model.gguf";
mkdirSync(join(dataDir, "models"), { recursive: true });
writeFileSync(join(dataDir, MODEL_FILE), Buffer.alloc(1024));
writeFileSync(
  join(dataDir, "models", "sidecar-config.json"),
  JSON.stringify({ externalModelPath: join(dataDir, MODEL_FILE), backend: "llama_cpp" }),
);

try {
  const diagnostics = await import("../../packages/server/src/lib/runtime-diagnostics.js");

  // 1. Package runtime state: the registry status alone can read "active" for a
  //    server package whose runtime is not running.
  {
    const { derivePackageRuntimeState } = diagnostics;
    const base = { status: "active", readiness: "pending", hasServer: true, live: false, activationFailed: false };
    assert.equal(derivePackageRuntimeState({ ...base, activationFailed: true }), "failed", "recorded failure");
    assert.equal(derivePackageRuntimeState(base), "pending", "not live and no failure yet: still activating");
    assert.equal(derivePackageRuntimeState({ ...base, live: true, readiness: "ready" }), "active");
    assert.equal(derivePackageRuntimeState({ ...base, hasServer: false, live: null }), "active", "client-only");
    assert.equal(derivePackageRuntimeState({ ...base, status: "restart-required" }), "restart-required");
    assert.equal(derivePackageRuntimeState({ ...base, status: "error" }), "failed");
    assert.equal(derivePackageRuntimeState({ ...base, live: true, readiness: "error" }), "failed");
  }

  // 2. Before storage opens the storage section says so instead of throwing.
  assert.deepEqual(diagnostics.collectStorageDiagnostics(), { open: false });

  const { buildApp } = await import("../../packages/server/src/app.js");
  const { getDB, getFileStoreStats } = await import("../../packages/server/src/db/connection.js");
  const { createFileNativeDB } = await import("../../packages/server/src/db/file-backed-store.js");
  const { appSettings } = await import("../../packages/server/src/db/schema/index.js");
  const { selectStorageBannerState } =
    await import("../../packages/client/src/components/diagnostics/storage-health-banner.js");
  const { capabilityPackageManager } =
    await import("../../packages/server/src/services/capability-packages/package-manager.service.js");
  const { capabilityModuleRuntime } =
    await import("../../packages/server/src/services/capability-packages/capability-module-runtime.service.js");
  const app = await buildApp();
  try {
    await app.ready();
    const db = await getDB();
    await db.insert(appSettings).values({
      key: "diagnostics-fixture",
      value: `${ROW_TEXT} ${SECRET}`,
      updatedAt: new Date().toISOString(),
    });

    // 3. The store reports counts only.
    const stats = getFileStoreStats();
    assert.ok(stats, "stats are available while storage is open");
    assert.ok((stats.tables.app_settings?.rows ?? 0) >= 1, "row counts reflect writes");
    assert.equal(typeof stats.residentChatUnits, "number");
    assert.ok(!JSON.stringify(stats).includes(ROW_TEXT), "stats never carry row content");

    // 4. The route: privileged, no-store, and free of row content and secrets.
    const response = await app.inject({ method: "GET", url: "/api/admin/runtime-diagnostics" });
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.equal(response.headers["ratelimit-limit"], "30", "the route has its own rate limit, not the default bucket");
    assert.ok(!response.body.includes(SECRET), "stored secrets never appear in diagnostics");
    assert.ok(!response.body.includes(ROW_TEXT), "row content never appears in diagnostics");
    const body = response.json();
    assert.equal(typeof body.generatedAt, "string");
    assert.equal(body.process.pid, process.pid);
    assert.equal(typeof body.process.uptimeSeconds, "number");
    assert.equal(body.storage.open, true);
    assert.ok(body.storage.residentRows >= 1);
    assert.ok(Array.isArray(body.storage.dirtyTables));
    assert.equal("tables" in body.storage, false, "per-table detail stays out of the reply");
    assert.ok(body.capabilityPackages.counts && Array.isArray(body.capabilityPackages.packages));
    for (const key of ["version", "build", "memory", "sidecars"]) {
      assert.equal(key in body, false, `${key} is served by /api/health, not repeated here`);
    }

    // 5. A request from outside the trusted network is refused by the privileged gate.
    const remote = await app.inject({
      method: "GET",
      url: "/api/admin/runtime-diagnostics",
      remoteAddress: "203.0.113.7",
    });
    assert.ok(remote.statusCode >= 400, `remote diagnostics must be refused (got ${remote.statusCode})`);

    // 6. /api/health tells a stranger only that the server is up. Version, OS, local model file names and GPU
    //    details only reach this machine or a signed-in caller.
    const health = async (headers: Record<string, string> = {}, remoteAddress = "127.0.0.1") => {
      const reply = await app.inject({ method: "GET", url: "/api/health", remoteAddress, headers });
      assert.equal(reply.statusCode, 200, reply.body);
      const parsed = reply.json();
      assert.equal(parsed.status, "ok");
      return parsed;
    };
    const local = await health();
    assert.equal(typeof local.version, "string");
    assert.equal(typeof local.build, "string");
    assert.equal(local.sidecars?.slots?.[0]?.model, MODEL_FILE, "this machine sees its own model slots");
    assert.equal(local.storage?.status, "ok", "healthy storage status reaches signed-in /api/health");
    assert.equal(local.storage?.lastFlushError, null);
    assert.deepEqual(local.storage?.quarantinedTables, []);
    assert.equal(selectStorageBannerState(local.storage), null, "healthy storage shows no banner");
    for (const [label, auth] of [
      ["no sign-in configured", null],
      ["sign-in configured", { BASIC_AUTH_USER: "owner", BASIC_AUTH_PASS: "correct-horse-battery" }],
    ] as const) {
      if (auth) Object.assign(process.env, auth);
      try {
        const stranger = await health({}, "203.0.113.7");
        assert.deepEqual(stranger, { status: "ok" }, `${label}: a stranger only learns the server is up`);
        if (auth) {
          const basic = `Basic ${Buffer.from(`${auth.BASIC_AUTH_USER}:${auth.BASIC_AUTH_PASS}`).toString("base64")}`;
          const signedIn = await health({ authorization: basic }, "203.0.113.7");
          assert.equal(typeof signedIn.version, "string", "a signed-in browser keeps the version");
          assert.equal(signedIn.sidecars?.slots?.[0]?.model, MODEL_FILE, "a signed-in browser keeps its diagnostics");
          assert.equal(signedIn.storage?.status, "ok", "a signed-in browser sees storage health");
        }
      } finally {
        delete process.env.BASIC_AUTH_USER;
        delete process.env.BASIC_AUTH_PASS;
      }
    }

    // An Android install with a local secret keeps the details from on-device apps that lack it.
    const androidSecret = "a".repeat(64);
    process.env.MARINARA_ANDROID_SECRET = androidSecret;
    try {
      assert.deepEqual(
        await health(),
        { status: "ok" },
        "a device-local caller without the Android secret gets only status",
      );
      const androidApp = await health({ "x-marinara-android-secret": androidSecret });
      assert.equal(typeof androidApp.version, "string", "the Android app keeps the details");
    } finally {
      delete process.env.MARINARA_ANDROID_SECRET;
    }

    // 7. A package whose activation failed shows as failed, with the time of
    //    the failure, even when the registry still reads "active".
    const manager = capabilityPackageManager as unknown as Record<string, unknown>;
    const runtime = capabilityModuleRuntime as unknown as {
      activateOne: (...args: unknown[]) => Promise<void>;
    };
    const saved = {
      installed: manager.installed,
      markRuntimeReadiness: manager.markRuntimeReadiness,
      markRuntimeStatus: manager.markRuntimeStatus,
      runtimeBlockReason: manager.runtimeBlockReason,
    };
    const fixture = {
      id: "pkg-broken",
      version: "1.0.0",
      manifest: { entrypoints: { server: "server.mjs" } },
      installedAt: new Date().toISOString(),
      status: "active",
      error: null,
      readiness: "pending",
      readinessError: null,
      legacy: false,
    };
    try {
      manager.markRuntimeReadiness = async () => undefined;
      manager.markRuntimeStatus = async () => undefined;
      manager.runtimeBlockReason = () => "blocked for regression";
      await runtime.activateOne(app, { installed: fixture }, false, false);
      const recorded = capabilityModuleRuntime.runtimeState().activationErrors["pkg-broken"];
      assert.equal(recorded?.message, "blocked for regression");
      manager.installed = async () => [fixture];
      const packages = await diagnostics.collectCapabilityPackageDiagnostics();
      assert.deepEqual(packages.counts, { active: 0, failed: 1, "restart-required": 0, pending: 0 });
      assert.equal(packages.packages[0]?.state, "failed");
      assert.equal(packages.packages[0]?.live, false);
      assert.equal(packages.packages[0]?.error, "blocked for regression");
      assert.equal(packages.packages[0]?.lastActivationFailureAt, recorded?.at);
    } finally {
      Object.assign(manager, saved);
    }

    // 8. #10340: failed disk flush surfaces lastFlushError and clears on recovery;
    //    quarantined startup tables surface in storage health and client banner state.
    {
      const savedStorageDir = process.env.FILE_STORAGE_DIR;
      const enospcDir = mkdtempSync(join(tmpdir(), "marinara-storage-health-enospc-"));
      let failWrites = false;
      try {
        process.env.FILE_STORAGE_DIR = enospcDir;
        const testDb = await createFileNativeDB({
          beforeTableWrite: () => {
            if (failWrites) {
              const err = Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" });
              throw err;
            }
          },
        });
        try {
          failWrites = true;
          await testDb.insert(appSettings).values({
            key: "enospc-check",
            value: "unsaved-value",
            updatedAt: new Date().toISOString(),
          });
          await assert.rejects(() => testDb._fileStore.flush(), /ENOSPC/);
          const failedStats = testDb._fileStore.getStorageStats?.();
          assert.ok(failedStats?.lastFlushError?.includes("ENOSPC"), "failed flush records ENOSPC");
          assert.ok((failedStats?.dirtyTables.length ?? 0) >= 1, "failed flush keeps dirty tables");

          const flushBanner = selectStorageBannerState({
            status: "error",
            lastFlushError: failedStats!.lastFlushError,
            dirtyTableCount: failedStats!.dirtyTables.length,
            quarantinedTables: [],
          });
          assert.equal(flushBanner?.kind, "flush-error");
          assert.equal(flushBanner?.dismissible, false, "flush failure banner stays up until saves succeed");
          assert.ok(flushBanner?.error.includes("ENOSPC"));

          failWrites = false;
          await testDb._fileStore.flush();
          const recoveredStats = testDb._fileStore.getStorageStats?.();
          assert.equal(recoveredStats?.lastFlushError, null, "successful flush clears lastFlushError");
          assert.equal(
            selectStorageBannerState({
              status: "ok",
              lastFlushError: recoveredStats!.lastFlushError,
              dirtyTableCount: recoveredStats!.dirtyTables.length,
              quarantinedTables: [],
            }),
            null,
            "recovered storage clears the banner",
          );
        } finally {
          failWrites = false;
          await testDb._fileStore.close();
        }
      } finally {
        process.env.FILE_STORAGE_DIR = savedStorageDir;
        rmSync(enospcDir, { recursive: true, force: true });
      }

      // Unreadable primary + .bak on startup is quarantined and surfaced to the banner.
      const corruptDir = mkdtempSync(join(tmpdir(), "marinara-storage-health-corrupt-"));
      try {
        process.env.FILE_STORAGE_DIR = corruptDir;
        const initDb = await createFileNativeDB();
        await initDb._fileStore.flush();
        await initDb._fileStore.close();

        const tablesDir = join(corruptDir, "tables");
        mkdirSync(tablesDir, { recursive: true });
        writeFileSync(join(tablesDir, "app_settings.json"), "{corrupt json");
        writeFileSync(join(tablesDir, "app_settings.json.bak"), "{also corrupt");
        rmSync(join(tablesDir, "app_settings"), { recursive: true, force: true });

        const recoveredDb = await createFileNativeDB();
        try {
          const quarantined = [...new Set(recoveredDb._fileStore.getQuarantinedTables().map((e) => e.table))].sort();
          assert.ok(quarantined.includes("app_settings"), `expected app_settings quarantined, got ${quarantined}`);
          const qBanner = selectStorageBannerState({
            status: "degraded",
            lastFlushError: null,
            dirtyTableCount: 0,
            quarantinedTables: quarantined,
          });
          assert.equal(qBanner?.kind, "quarantined");
          assert.deepEqual(qBanner?.quarantinedTables, quarantined);
        } finally {
          await recoveredDb._fileStore.close();
        }
      } finally {
        process.env.FILE_STORAGE_DIR = savedStorageDir;
        rmSync(corruptDir, { recursive: true, force: true });
      }

      // When both flush failure and quarantined tables exist, flush failure takes priority and stays non-dismissible.
      const combined = selectStorageBannerState({
        status: "error",
        lastFlushError: "ENOSPC: no space left on device",
        dirtyTableCount: 2,
        quarantinedTables: ["messages", "chats", "messages"],
      });
      assert.equal(combined?.kind, "flush-error");
      assert.equal(combined?.dismissible, false);
      assert.deepEqual(combined?.quarantinedTables, ["chats", "messages"]);

      // /api/health flush errors keep codes/syscalls but never leak filesystem paths.
      assert.equal(
        diagnostics.sanitizeStorageHealthError("ENOSPC: no space left on device, write"),
        "ENOSPC: no space left on device, write",
      );
      const openErr = diagnostics.sanitizeStorageHealthError(
        "EACCES: permission denied, open '/Users/alice/Marinara/data/storage/tables/chats.json.tmp'",
      );
      assert.equal(openErr, "EACCES: permission denied, open");
      assert.ok(!openErr.includes("/Users/alice"));
      const renameErr = diagnostics.sanitizeStorageHealthError(
        "EPERM: operation not permitted, rename 'C:\\Users\\Alice\\data\\a.tmp' -> 'C:\\Users\\Alice\\data\\a.json'",
      );
      assert.equal(renameErr, "EPERM: operation not permitted, rename");
      assert.ok(!renameErr.includes("C:\\Users"));
      const bareErr = diagnostics.sanitizeStorageHealthError("Write failed on /var/lib/marinara/storage/chats.json");
      assert.ok(!bareErr.includes("/var/lib/marinara"));
    }
  } finally {
    await app.close();
  }
  assert.equal(getFileStoreStats(), null, "stats are gone once storage closes");
  console.info("Runtime diagnostics regression passed.");
} finally {
  rmSync(dataDir, { recursive: true, force: true });
}
