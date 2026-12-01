// ──────────────────────────────────────────────
// Server Entry Point
// ──────────────────────────────────────────────
import "./lib/compromised-certificate-authorities.js";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { buildApp } from "./app.js";
import { StorageWriterLeaseError } from "./db/file-backed-store.js";
import { logger } from "./lib/logger.js";
import {
  createStorageBlockedServer,
  storageBlockedReason,
  type StorageBlockedReason,
} from "./lib/storage-blocked-server.js";
import { startup } from "./lib/startup-timeline.js";
import { startFreezeDetector, stopFreezeDetector } from "./lib/freeze-detector.js";
import { finalizeSessionExit, noteSessionExitKind, startSessionPostmortem } from "./lib/session-postmortem.js";
import { armShutdownDeadline } from "./lib/shutdown-deadline.js";
import {
  createShutdownSignalController,
  installShutdownSignalHandlers,
  runtimeStopBudgetFor,
  shutdownDeadlinesFor,
} from "./lib/shutdown-signals.js";
import { setRuntimeStopBudgetMs } from "./lib/shutdown-steps.js";
import { setRestartHandler } from "./lib/server-restart.js";
import { isSharpLoaderRejection } from "./services/image/sharp-runtime.js";
import { flushDB } from "./db/connection.js";
import {
  getHost,
  getPort,
  getServerProtocol,
  isShutdownEarlyFlushEnabled,
  loadTlsOptions,
  logStorageDiagnostics,
} from "./config/runtime-config.js";
import { logCsrfTrustSummary } from "./middleware/csrf-protection.js";
import { dockerTrustWarning, getPasswordlessPeers, isLoopbackBind } from "./middleware/ip-allowlist.js";
import { enableLoginSetupCode } from "./config/login-credential.js";
import { startEnvWatcher } from "./config/env-watcher.js";
import { migrateTaskbarShortcuts } from "./services/setup/taskbar-shortcut-migration.js";
import { sidecarProcessService } from "./services/sidecar/sidecar-process.service.js";
import { startRuntimeMemoryMonitor } from "./utils/runtime-memory.js";
import { startModelCatalogRefresh } from "./services/connections/model-catalog.js";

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
    logger.error(reason, message);
    return;
  }

  logger.error({ reason }, message);
}

function stopDevelopmentWatcherAfterLeaseConflict(error: unknown): void {
  if (!(error instanceof StorageWriterLeaseError) || !process.argv.includes("--marinara-dev-watch")) return;
  if (process.ppid <= 1) return;
  try {
    process.kill(process.ppid, "SIGTERM");
  } catch (signalError) {
    if ((signalError as NodeJS.ErrnoException).code !== "ESRCH") {
      logger.warn(signalError, "[startup] Could not stop the development watcher after a writer lease conflict");
    }
  }
}

/**
 * This build can't open the data directory (newer storage format, or no room to migrate). Answer
 * every request with the reason instead of exiting, so the browser, the Android app and
 * `docker logs` all show it. Storage stays closed; a shutdown signal ends the process.
 */
async function serveStorageBlocked(
  reason: StorageBlockedReason,
  tls: ReturnType<typeof loadTlsOptions>,
): Promise<void> {
  logger.error(
    { event: "startup.storage_blocked", reason: reason.error },
    "[startup] %s Serving this explanation instead of the app until Marinara Engine is updated or restarted.",
    reason.message,
  );
  const server = createStorageBlockedServer(reason, tls);
  const port = getPort();
  const host = getHost();
  try {
    await new Promise<void>((resolveListen, rejectListen) => {
      server.once("error", rejectListen);
      server.listen(port, host, () => {
        server.off("error", rejectListen);
        resolveListen();
      });
    });
  } catch (err) {
    logger.error(err, "[startup] Could not serve the storage explanation on port %d", port);
    process.exit(1);
  }
  logger.warn("[startup] Explaining the storage problem at %s://%s:%d", tls ? "https" : "http", host, port);
  const stop = () => {
    server.close();
    process.exit(1);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  // The launcher opens its browser on ready; here that shows the explanation.
  if (process.connected) process.send?.({ type: "marinara:ready" });
}

async function main() {
  const tls = await startup.phase("config.tls", () => loadTlsOptions());
  await startup.phase("storage.diagnostics", () => logStorageDiagnostics());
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
    sidecarProcessService.killCurrentChildForProcessExit();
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
      logger.info("Shutdown complete");
      process.exit(exitCode);
    } catch (err) {
      logger.error(err, "Shutdown failed");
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
    const ready = startup.summary();
    logger.info(ready, "[startup] Ready in %d ms", ready.elapsedMs);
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
    scheduleTaskbarShortcutMigration();
    stopModelCatalogRefresh = startModelCatalogRefresh(app.db);
    // The platform launcher opens its browser only after this child has finished
    // loading configuration, registering routes and binding the listener.
    if (process.connected) {
      process.send?.({ type: "marinara:ready" }, (error: Error | null) => {
        if (error) logger.warn(error, "[startup] Could not notify the launcher of readiness");
      });
    }
  } catch (err) {
    if (isShuttingDown) {
      logger.info("Startup interrupted by shutdown");
      return;
    }

    if (isAddressInUseError(err)) {
      logger.error(
        err,
        "Port %d is already in use. Marinara Engine could not start. Close the app using that port or set PORT to another value, for example PORT=7869 bash ./start.sh on macOS/Linux or set PORT=7869 && start.bat in Windows cmd.",
        port,
      );
    } else {
      logger.error(err);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  const stage = startup.stageOf(err);
  logger.error(
    { err, event: "startup.failed", stage },
    "[startup] Unhandled error during server bootstrap (in %s)",
    stage ?? "unknown step",
  );
  stopDevelopmentWatcherAfterLeaseConflict(err);
  process.exit(1);
});
