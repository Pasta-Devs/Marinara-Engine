import "./platform/compromised-certificate-authorities.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app.js";
import { logCoreReady, logCoreStorage, startCoreBackgroundWork } from "./core-startup.js";
import { StorageWriterLeaseError } from "./db/file-backed-store.js";
import { logger } from "./lib/logger.js";
import { serveStorageBlocked, storageBlockedReason } from "./platform/storage-blocked-server.js";
import { startup } from "./lib/startup-timeline.js";
import { startFreezeDetector, stopFreezeDetector } from "./lib/freeze-detector.js";
import { finalizeSessionExit, noteSessionExitKind, startSessionPostmortem } from "./platform/session-postmortem.js";
import { armShutdownDeadline } from "./platform/shutdown-deadline.js";
import {
  createShutdownSignalController,
  installShutdownSignalHandlers,
  openedFolders,
  runtimeStopBudgetFor,
  shutdownDeadlinesFor,
} from "./platform/shutdown-signals.js";
import { setRuntimeStopBudgetMs } from "./lib/shutdown-steps.js";
import { setRestartHandler } from "./platform/server-restart.js";
import { isSharpLoaderRejection } from "./services/image/sharp-runtime.js";
import { flushDB, getFileStoreStats } from "./db/connection.js";
import {
  getHost,
  getPort,
  getServerProtocol,
  isShutdownEarlyFlushEnabled,
  loadTlsOptions,
} from "./config/runtime-config.js";
import { logCsrfTrustSummary } from "./middleware/csrf-protection.js";
import { dockerTrustWarning, getPasswordlessPeers, isLoopbackBind } from "./middleware/ip-allowlist.js";
import { enableLoginSetupCode } from "./config/login-credential.js";
import { startEnvWatcher } from "./platform/env-file-watcher.js";
import { migrateTaskbarShortcuts } from "./platform/taskbar-shortcut-migration.js";
import { getHostCapabilities } from "./platform/host.js";
import { localModels } from "./services/sidecar/local-models.js";
import { capabilityModuleRuntime } from "./services/capability-packages/capability-module-runtime.service.js";
import { startRuntimeMemoryMonitor } from "./platform/runtime-memory.js";

function isAddressInUseError(err: unknown): err is NodeJS.ErrnoException {
  return err instanceof Error && "code" in err && err.code === "EADDRINUSE";
}

function scheduleTaskbarShortcutMigration() {
  const timeout = setTimeout(() => {
    const installDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
    void migrateTaskbarShortcuts(installDir).catch((err) => {
      logger.warn({ err }, "taskbar shortcut migration skipped");
    });
  }, 1_000);
  timeout.unref?.();
}

function logFatalProcessError(reason: unknown, message: string): void {
  if (reason instanceof Error) {
    logger.fatal(reason, message);
    return;
  }

  logger.fatal({ reason }, message);
}

function stopDevelopmentWatcherAfterLeaseConflict(error: unknown): void {
  if (!(error instanceof StorageWriterLeaseError) || !process.argv.includes("--marinara-dev-watch")) return;
  const watcher = process.ppid;
  if (watcher <= 1) return;
  // The watcher answers by ending this process at once, so it is asked last: when the process exits, after the logger's
  // own exit listener (lib/logger.ts) has got the line that names the conflict out.
  process.once("exit", () => {
    // It may have ended by itself in the meantime, and this process then has another parent.
    if (process.ppid !== watcher) return;
    try {
      process.kill(watcher, "SIGTERM");
    } catch (signalError) {
      if ((signalError as NodeJS.ErrnoException).code !== "ESRCH") {
        logger.warn(signalError, "[startup] Could not stop the development watcher after a writer lease conflict");
      }
    }
  });
}

async function main() {
  const tls = await startup.phase("config.tls", () => loadTlsOptions());
  await logCoreStorage();
  let app: Awaited<ReturnType<typeof buildApp>>;
  try {
    app = await startup.phase("app.build", () => buildApp(tls ?? undefined));
  } catch (err) {
    const blocked = storageBlockedReason(err);
    if (!blocked) throw err;
    await serveStorageBlocked(blocked, tls);
    return;
  }
  const envWatcher = startEnvWatcher();
  const protocol = tls ? "https" : getServerProtocol();
  const port = getPort();
  const host = getHost();
  let isShuttingDown = false;
  let stopRuntimeMemoryMonitor: () => void = () => undefined;
  let stopModelCatalogRefresh: () => void = () => undefined;

  const reapSidecar = () => {
    localModels.killForProcessExit();
  };

  process.once("exit", reapSidecar);
  // #5506 diagnostics: stamp how this session ended. Every deliberate ending
  // reaches process "exit" (signal shutdown, in-app update, Advanced Settings
  // restart, a fatal crash); an external SIGKILL reaches nothing, which is
  // precisely the signal the postmortem reports at the next startup.
  process.once("exit", (code) => {
    finalizeSessionExit(code);
  });
  process.on("uncaughtException", (err) => {
    logFatalProcessError(err, "[process] Uncaught exception; reaping sidecar before exit");
    noteSessionExitKind("crash");
    reapSidecar();
    process.exit(1);
  });
  process.on("unhandledRejection", (reason) => {
    if (isSharpLoaderRejection(reason)) {
      logger.warn(
        reason as Error,
        "[image] sharp's image runtime failed to start; image processing stays off until dependencies are reinstalled",
      );
      return;
    }
    logFatalProcessError(reason, "[process] Unhandled rejection; reaping sidecar before exit");
    noteSessionExitKind("crash");
    reapSidecar();
    process.exit(1);
  });

  const shutdown = async (signal: NodeJS.Signals | "restart", exitCode = 0) => {
    if (isShuttingDown) {
      logger.warn("Received %s while shutdown is already in progress", signal);
      return;
    }

    isShuttingDown = true;
    logger.info("Received %s; shutting down Marinara Engine", signal);
    // #5506 diagnostics: name an in-app restart so the next startup reports it instead of an external kill.
    if (signal === "restart") noteSessionExitKind("restart");
    // #5838: bound the whole close - sever connections at 4 s, force-exit at
    // 8 s - so a supervisor's stop window (earlyoom ~10 s, Docker 10 s) never
    // expires on a connection-wait and escalates to a write-dropping SIGKILL.
    // A Windows console close gets a tighter budget (see shutdownDeadlinesFor);
    // every other signal keeps the defaults above.
    // A restart stops like a supervisor's SIGTERM, then exits with the code that brings the server back.
    const stopSignal = signal === "restart" ? "SIGTERM" : signal;
    armShutdownDeadline(app, signal, { ...shutdownDeadlinesFor(stopSignal), exitCode });
    setRuntimeStopBudgetMs(runtimeStopBudgetFor(stopSignal));

    // Opt-in (SHUTDOWN_EARLY_FLUSH): start writing pending saves now, while
    // app.close() may still be waiting on open connections; the store close
    // inside onClose writes the rest.
    if (isShutdownEarlyFlushEnabled()) {
      // The store already logs a failed flush at error level, and the store close retries it.
      void flushDB().catch(() => {});
    }

    try {
      envWatcher.stop();
      stopRuntimeMemoryMonitor();
      stopFreezeDetector();
      stopModelCatalogRefresh();
      await app.close();
      // closeDB() only logs a last save the disk refused, and the store is left open then. That stop is not "clean": the
      // desktop app reads the record before it installs an update (desktop/updates.mjs).
      if (getFileStoreStats()) noteSessionExitKind("forced");
      logger.info("Shutdown complete");
      process.exit(exitCode);
    } catch (err) {
      logger.fatal(err, "Shutdown failed");
      process.exit(1);
    }
  };

  // Same signals and repeat handling as before by default. Opt-in:
  // SHUTDOWN_WINDOWS_CONSOLE_SIGNALS adds Ctrl+Break and the console close on
  // Windows, SHUTDOWN_FORCE_EXIT_ON_REPEAT lets a deliberate second Ctrl+C
  // force the exit.
  setRestartHandler((exitCode) => void shutdown("restart", exitCode));
  installShutdownSignalHandlers(
    createShutdownSignalController({
      onShutdown: (signal) => {
        void shutdown(signal);
      },
    }),
  );

  try {
    await startup.phase("http.listen", () => app.listen({ port, host }));
    logger.info(`Marinara Engine server listening on ${protocol}://${host}:${port}`);
    logCoreReady();
    startFreezeDetector();
    startSessionPostmortem();
    stopRuntimeMemoryMonitor = startRuntimeMemoryMonitor();
    logCsrfTrustSummary();
    // The bound address, not HOST: a DNS name in HOST hides a Tailscale bind.
    const bound = app.server.address();
    const boundHost = bound && typeof bound === "object" ? bound.address : host;
    const passwordlessPeers = getPasswordlessPeers(boundHost);
    if (passwordlessPeers.length > 0) {
      logger.warn(
        "[access] These visitors get in without a password: %s. See Settings → Advanced → Access and docs/REMOTE_ACCESS.md.",
        passwordlessPeers.join(", "),
      );
      const dockerWarning = dockerTrustWarning(passwordlessPeers);
      if (dockerWarning) logger.warn(dockerWarning);
    }
    if (!isLoopbackBind(boundHost)) enableLoginSetupCode();
    // It points the Windows shortcuts at a checkout's launcher, which the packaged app does not have.
    if (getHostCapabilities().sourceCheckout) scheduleTaskbarShortcutMigration();
    stopModelCatalogRefresh = startCoreBackgroundWork(app);
    // The platform launcher opens its browser only after this child has finished
    // loading configuration, registering routes and binding the listener.
    if (process.connected) {
      // Packages still load behind a ready server, and the desktop app treats a copy that stops meanwhile as one
      // that never started. "loaded" follows.
      const ready = { type: "marinara:ready", loading: true, ...openedFolders(app.db._fileStore.rootDir) };
      process.send?.(ready, (error: Error | null) => {
        if (error) logger.warn(error, "[startup] Could not notify the launcher of readiness");
      });
      void capabilityModuleRuntime.waitForPackages(null).then(
        () => process.connected && process.send?.({ type: "marinara:loaded" }),
        () => undefined,
      );
    }
  } catch (err) {
    if (isShuttingDown) {
      logger.info("Startup interrupted by shutdown");
      return;
    }

    if (isAddressInUseError(err)) {
      logger.fatal(
        err,
        "Port %d is already in use. Marinara Engine could not start. Close the app using that port or set PORT to another value, for example PORT=7869 bash ./start.sh on macOS/Linux or set PORT=7869 && start.bat in Windows cmd.",
        port,
      );
    } else {
      logger.fatal(err);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  const stage = startup.stageOf(err);
  logger.fatal(
    { err, event: "startup.failed", stage },
    "[startup] Unhandled error during server bootstrap (in %s)",
    stage ?? "unknown step",
  );
  stopDevelopmentWatcherAfterLeaseConflict(err);
  process.exit(1);
});
