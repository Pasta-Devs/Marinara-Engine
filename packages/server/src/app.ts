// ──────────────────────────────────────────────
// Fastify App Factory
// ──────────────────────────────────────────────
import Fastify, { type FastifyBaseLogger } from "fastify";
import { holdInjectUntilRegistered } from "./lib/fastify-inject-gate.js";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { getDB, closeDB, type DB } from "./db/connection.js";
import { getRuntimeStopBudgetMs, runShutdownStepsWithin } from "./lib/shutdown-steps.js";
import { registerRoutes } from "./routes/index.js";
import { errorHandler } from "./middleware/error-handler.js";
import { ipAllowlistHook } from "./middleware/ip-allowlist.js";
import { basicAuthHook, isBasicAuthSatisfied } from "./middleware/basic-auth.js";
import { csrfProtectionHook } from "./middleware/csrf-protection.js";
import { HEALTH_RATE_LIMIT, rateLimitHook } from "./middleware/rate-limit.js";
import { securityHeadersHook } from "./middleware/security-headers.js";
import { compressJsonHook } from "./middleware/compress-json.js";
import { seedDefaultPreset } from "./db/seed.js";
import { seedProfessorMari } from "./db/seed-mari.js";
import { seedDefaultConnection } from "./db/seed-connection.js";
import { linkConnectionAccounts } from "./services/storage/connection-accounts.storage.js";
import { starSavedModels } from "./services/connections/model-stars.js";
import { seedDefaultBackgrounds } from "./db/seed-backgrounds.js";
import { seedDefaultGameAssets } from "./db/seed-game-assets.js";
import { seedDefaultRegexScripts } from "./db/seed-regex.js";
import { buildAssetManifest, ensureAssetDirs } from "./services/game/asset-manifest.service.js";
import { recoverGalleryImages } from "./services/storage/gallery-recovery.js";
import { sweepAbandonedGeneratedImages } from "./services/image/generated-image-files.js";
import { createLibraryFoldersStorage } from "./services/storage/library-folders.storage.js";
import { reconcileCardLibraryFolders } from "./services/storage/card-library-folders.js";
import { migrateCharacterExtendedDescriptionsToLorebooks } from "./services/lorebook/extended-descriptions-migration.js";
import { migrateTtsSettingsToAudioConnection } from "./services/connections/tts-audio-connection-migration.js";
import { migrateGenerativeAudioConnections } from "./services/connections/generative-audio-connection-migration.js";
import { migrateTripoConnectionsToApiKey } from "./services/avatars/generation/tripo-key.js";
import { migrateLegacyDefaultAgentPrompts } from "./services/agents/default-prompt-migration.js";
import { APP_VERSION, resetTurnGameRegistry } from "@marinara-engine/shared";
import { existsSync } from "fs";
import { join, resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { getBuildCommit, getBuildLabel } from "./config/build-info.js";
import { buildStorageHealthSection } from "./lib/runtime-diagnostics.js";
import {
  getNodeEnv,
  isRequestLoggingDisabled,
  isAutoCreateDefaultConnectionDisabled,
  getFileStorageDir,
} from "./config/runtime-config.js";
import { corsDelegate } from "./config/cors-config.js";
import { decisionProcessService } from "./services/sidecar/decision-process.service.js";
import { sidecarProcessService } from "./services/sidecar/sidecar-process.service.js";
import { utilitySidecarService } from "./services/utility-sidecar/utility-sidecar.service.js";
import { builtinEmbeddingService } from "./services/sidecar/builtin-embedding.service.js";
import { builtinTtsService } from "./services/sidecar/builtin-tts.service.js";
import { startServerAutonomousScheduler } from "./services/conversation/server-autonomous-scheduler.service.js";
import { createMultiplayerAutonomyAdapter, type MultiplayerAutonomyService } from "./services/multiplayer/autonomy.js";
import { preparePersonalExtensionTrust } from "./services/setup/personal-extension-trust.js";
import { personalServerExtensionRuntime } from "./services/extensions/personal-server-extension-runtime.js";
import { runWithGenerationFallbackNotifier } from "./services/generation/fallback-notification.js";
import { createReplyFallbackNotifier } from "./routes/generate/fallback-notification.js";
import { initializeCapabilityAgentRegistry } from "./services/capability-packages/capability-agent-registry.service.js";
import { capabilityPackageManager } from "./services/capability-packages/package-manager.service.js";
import { warmOfficialAgentCatalogKnowledge } from "./services/professor-mari/official-agent-knowledge.js";
import { capabilityModuleRuntime } from "./services/capability-packages/capability-module-runtime.service.js";
import { migrateLegacyCapabilities } from "./services/capability-packages/legacy-capability-migration.js";
import { createClientNotFoundHandler, createClientStaticOptions } from "./config/client-static-config.js";
import { hostValidationHook } from "./middleware/host-validation.js";
import {
  androidLocalAuthHook,
  androidLocalLoginRoute,
  isAndroidLocalAuthSatisfied,
} from "./middleware/android-local-auth.js";
import { arch, platform, release } from "node:os";
import { execFileSync } from "node:child_process";
import { getRuntimeMemorySnapshot } from "./utils/runtime-memory.js";
import { getLastFreeze } from "./lib/freeze-detector.js";
import { buildSidecarHealthSection } from "./services/sidecar/sidecar-slot-report.js";
import { getPreviousSessionStatus, getUncleanExitHistory } from "./lib/session-postmortem.js";
import { followLogLevel, logger, prettyLogs, protectTerminalLogger } from "./lib/logger.js";
import { isRestartPending, restartExitCode } from "./lib/server-restart.js";
import { flushLorebookActivationStats } from "./services/lorebook/activation-stats.js";
import { logRateLimited } from "./lib/log-rate-limit.js";
import { genRequestId, registerRequestLogging, RequestLogController } from "./lib/request-logging.js";
import { startup } from "./lib/startup-timeline.js";
import { openCodeSessionHook } from "./utils/opencode-session.js";
import { isApiRequest } from "./utils/api-request.js";
import { startMessageTrashMaintenance, sweepExpiredMessageTrash } from "./services/storage/message-trash.storage.js";
import { createLibraryTrash } from "./services/storage/library-trash.js";
import { createChatsStorage } from "./services/storage/chats.storage.js";

const isLite = process.env.MARINARA_LITE === "true" || process.env.MARINARA_LITE === "1";
const MAX_UPLOAD_BYTES = 256 * 1024 * 1024;

function resolveServerOs(): string {
  const hostPlatform = platform();
  const hostRelease = release();
  const hostArch = arch();
  if (hostPlatform === "darwin") {
    try {
      const version = execFileSync("sw_vers", ["-productVersion"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 2_000,
      }).trim();
      return `macOS ${version || hostRelease} (${hostArch})`;
    } catch {
      return `macOS ${hostRelease} (${hostArch})`;
    }
  }
  if (hostPlatform === "win32") return `Windows ${hostRelease} (${hostArch})`;
  if (hostPlatform === "android" || process.env.PREFIX?.includes("com.termux")) {
    return `Android / Termux ${hostRelease} (${hostArch})`;
  }
  if (hostPlatform === "linux") return `Linux ${hostRelease} (${hostArch})`;
  return `${hostPlatform} ${hostRelease} (${hostArch})`;
}

const SERVER_OS = resolveServerOs();

export async function buildApp(https?: { cert: Buffer; key: Buffer }) {
  const hadUserStateBeforeStartup = existsSync(join(getFileStorageDir(), "manifest.json"));
  const logController = new RequestLogController({ disableRequestLogging: isRequestLoggingDisabled() });
  const app = Fastify({
    // Restart has its own bounded fallback; normal shutdown must not interrupt active generations.
    forceCloseConnections: false,
    // Request lines go through the shared logger (lib/logger.ts), so they carry the
    // same bootId, serializers and context fields as every other server line.
    loggerInstance: logger as FastifyBaseLogger,
    logController,
    genReqId: genRequestId,
    bodyLimit: MAX_UPLOAD_BYTES, // General-route default; transfer routes opt into streamed or unbounded imports.
    ...(https && { https }),
  });
  // app.log shares the shared logger's stream, which logger.ts already protects; this
  // is a no-op then and only matters if Fastify is ever given its own stream again.
  protectTerminalLogger(app.log, prettyLogs);
  // Hold internal inject() calls until every route, hook and package is registered (see fastify-inject-gate.ts).
  const releaseInjectGate = holdInjectUntilRegistered(app);
  const stopFollowingLogLevel = followLogLevel(app.log);
  app.addHook("onClose", async () => stopFollowingLogLevel());
  // requestId on every line of a request, echoed as x-request-id.
  registerRequestLogging(app, logController);

  // Runs before host validation so its 421 refusals also carry the security headers.
  app.addHook("onRequest", securityHeadersHook);

  // Reject attacker-controlled DNS names before CORS or loopback trust can
  // treat a rebound browser request as same-origin local traffic.
  app.addHook("onRequest", hostValidationHook);

  // ── Plugins ──
  // CORS uses a per-request delegator so the trusted set is re-read each
  // request (CORS_ORIGINS hot-reloads in ~2s without a restart) AND so
  // same-origin requests (Origin matches the request's Host header) are
  // auto-allowed regardless of configuration. @fastify/cors expects the
  // delegator to be returned from a factory function passed as the plugin
  // options. See cors-config.ts.
  await app.register(cors, () => corsDelegate);

  await app.register(multipart, {
    limits: {
      fileSize: MAX_UPLOAD_BYTES,
    },
  });

  // ── Storage ──
  const db = await startup.phase("storage.open", () => getDB());
  app.decorate("db", db);
  let stopMessageTrashMaintenance: (() => Promise<void>) | undefined;
  app.addHook("onClose", async () => {
    await stopMessageTrashMaintenance?.();
    try {
      // Same concurrent stops as before, now named and bounded: a runtime
      // whose stop() hangs must not keep closeDB() from flushing before the
      // shutdown force-exit deadline.
      const { failed, timedOut, records } = await runShutdownStepsWithin([
        { name: "capabilityModuleRuntime", run: () => capabilityModuleRuntime.stop() },
        { name: "personalExtensions", run: () => personalServerExtensionRuntime.stop() },
        { name: "sidecar", run: () => sidecarProcessService.stop() },
        // Separate processes with their own stops: shutting down the main sidecar does
        // not end them, and a Python model loader left behind keeps its GPU memory.
        { name: "decisionSidecar", run: () => decisionProcessService.stop() },
        { name: "utilitySidecar", run: () => utilitySidecarService.stop() },
        { name: "builtinEmbedding", run: () => builtinEmbeddingService.stop() },
        { name: "builtinTts", run: () => builtinTtsService.unload() },
        { name: "lorebookActivationStats", run: () => flushLorebookActivationStats() },
      ]);
      for (const { name, reason, elapsedMs } of failed) {
        app.log.error(
          { err: reason, stage: name, elapsedMs },
          "Failed to stop server runtime service %s during shutdown",
          name,
        );
      }
      for (const record of records) {
        if (record.outcome === "ok" && record.elapsedMs > 1_000) {
          app.log.warn(
            { stage: record.stage, elapsedMs: record.elapsedMs },
            "[shutdown] %s took %d ms to stop",
            record.stage,
            record.elapsedMs,
          );
        }
      }
      if (timedOut.length > 0) {
        app.log.warn(
          { stages: timedOut, timeoutMs: getRuntimeStopBudgetMs() },
          "[shutdown] %s did not stop within the shutdown budget; closing storage anyway",
          timedOut.join(", "),
        );
      }
    } finally {
      await closeDB();
    }
  });

  // Existing installations retain their selected capabilities. Downloadable
  // package updates are offered in the client and never applied at startup.
  if (getNodeEnv() !== "test") {
    try {
      const removedCorePackages = await capabilityPackageManager.pruneNonDownloadableCorePackages();
      if (removedCorePackages.length > 0) {
        app.log.info("Removed obsolete downloadable copies of core features: %s", removedCorePackages.join(", "));
      }
      await migrateLegacyCapabilities(db, hadUserStateBeforeStartup);
      const noodleMigration =
        await capabilityPackageManager.migrateExtractedNoodleAvailability(hadUserStateBeforeStartup);
      if ("pending" in noodleMigration && noodleMigration.pending) {
        app.log.debug("Optional Noodle package is not in the active catalog yet; migration remains pending");
      } else if (noodleMigration.migrated) {
        app.log.info("Installed the optional Noodle package for an upgraded profile");
      }
    } catch (error) {
      app.log.warn(error, "Optional package availability migration did not complete; it will retry next startup");
    }
    warmOfficialAgentCatalogKnowledge();
  }
  resetTurnGameRegistry();

  // ── Seed defaults ──
  await startup.phase("seed.preset", () => seedDefaultPreset(db));
  await startup.phase("seed.mari", () => seedProfessorMari(db));
  if (isAutoCreateDefaultConnectionDisabled()) {
    app.log.info("Skipping default OpenRouter Free connection seed because AUTO_CREATE_DEFAULT_CONNECTION is disabled");
  } else {
    await startup.phase("seed.connection", () => seedDefaultConnection(db));
  }
  try {
    // Unlinked Models still work on their own copied credentials, so a failed link must not stop the boot.
    await startup.phase("migrate.connection-accounts", () => linkConnectionAccounts(db));
  } catch (error) {
    app.log.warn(error, "Connection account linking did not complete; it will retry next startup");
  }
  try {
    await startup.phase("migrate.model-stars", () => starSavedModels(db));
  } catch (error) {
    app.log.warn(error, "Starring saved models did not complete; it will retry next startup");
  }
  await startup.phase("seed.regex", () => seedDefaultRegexScripts(db));
  await startup.phase("migrate.extended-descriptions", () => migrateCharacterExtendedDescriptionsToLorebooks(db));
  try {
    const removedFolderIds = await startup.phase("migrate.lorebook-folder-references", () =>
      createLibraryFoldersStorage(db).pruneMissingLorebookItemIds(),
    );
    if (removedFolderIds > 0) app.log.info("Removed %d missing lorebook ID(s) from library folders", removedFolderIds);
  } catch (error) {
    app.log.warn(error, "Lorebook folder cleanup did not complete; it will retry next startup");
  }
  try {
    const removedPresetFolderIds = await startup.phase("migrate.preset-folder-references", () =>
      createLibraryFoldersStorage(db).pruneMissingPresetItemIds(),
    );
    if (removedPresetFolderIds > 0)
      app.log.info("Removed %d missing preset ID(s) from library folders", removedPresetFolderIds);
  } catch (error) {
    app.log.warn(error, "Preset folder cleanup did not complete; it will retry next startup");
  }
  try {
    // A card move that stopped between its folder rename and its library write (#10015, D4a).
    await startup.phase("migrate.card-library-folders", () => reconcileCardLibraryFolders(db));
  } catch (error) {
    app.log.warn(error, "Card folder repair did not complete; it will retry next startup");
  }
  try {
    await startup.phase("migrate.tts-audio", () => migrateTtsSettingsToAudioConnection(db));
  } catch (error) {
    app.log.warn(error, "TTS audio-connection migration did not complete; it will retry next startup");
  }
  try {
    await startup.phase("migrate.generative-audio", () => migrateGenerativeAudioConnections(db));
  } catch (error) {
    app.log.warn(error, "Generative audio-connection migration did not complete; it will retry next startup");
  }
  try {
    await startup.phase("migrate.tripo-key", () => migrateTripoConnectionsToApiKey(db));
  } catch (error) {
    app.log.warn(error, "Tripo connection migration did not complete; it will retry next startup");
  }
  await startup.phase("seed.backgrounds", () => seedDefaultBackgrounds());
  // Guarded like the asset scan below: the seed runs again next boot, while a failed boot costs the user everything.
  try {
    await startup.phase("seed.game-assets", () => seedDefaultGameAssets());
  } catch (error) {
    logger.warn(error, "[seed] Default game assets were not fully installed; the seed runs again next boot");
  }

  // ── Ensure default asset directories exist, then build manifest ──
  // Guarded like the post-activation rescan below: the manifest is rebuilt on the next rescan or upload, while a failed
  // boot costs the user everything.
  try {
    await startup.phase("assets.manifest", () => {
      ensureAssetDirs();
      buildAssetManifest();
    });
  } catch (error) {
    logger.warn(
      error,
      "[game-assets] Startup asset scan failed; the asset manifest may be stale until the next rescan",
    );
  }

  // ── Recover orphaned gallery images (files on disk without DB records) ──
  await startup.phase("gallery.recover", async () => {
    await sweepAbandonedGeneratedImages();
    await recoverGalleryImages(db);
  });

  // Legacy extension payloads and any out-of-band code changes are retained as
  // disabled drafts. Execution always requires approval of the exact hash.
  const personalExtensionTrust = await startup.phase("extensions.trust", () => preparePersonalExtensionTrust(db));
  if (personalExtensionTrust.legacyRecordsQuarantined > 0) {
    app.log.info(
      "Quarantined %d legacy extension record(s) as Personal Extension drafts",
      personalExtensionTrust.legacyRecordsQuarantined,
    );
  }
  if (personalExtensionTrust.changedRecordsDisabled > 0) {
    app.log.warn(
      "Disabled %d Personal Extension record(s) because stored code changed outside the approval flow",
      personalExtensionTrust.changedRecordsDisabled,
    );
  }

  // Share the originating chat session with nested provider calls and retries.
  app.addHook("preHandler", openCodeSessionHook);

  // Keep fallback reporting attached to the originating request even when
  // generation passes through nested services. Streamed routes emit an SSE
  // event; ordinary requests expose a response header consumed by the client.
  app.addHook("preHandler", (_request, reply, done) => {
    runWithGenerationFallbackNotifier(createReplyFallbackNotifier(reply), done);
  });

  // ── IP Allowlist ──
  app.addHook("onRequest", ipAllowlistHook);

  // ── Lightweight API abuse throttling ──
  app.addHook("onRequest", rateLimitHook);

  // ── HTTP Basic Auth ──
  app.addHook("onRequest", basicAuthHook);

  // ── CSRF / Origin protection for unsafe requests ──
  app.addHook("onRequest", csrfProtectionHook);

  // APK-managed Termux installs use a per-install secret so unrelated Android
  // apps cannot inherit the server's ordinary loopback trust.
  app.addHook("onRequest", androidLocalAuthHook);

  // ── Prevent caching of API JSON responses ──
  // Without explicit Cache-Control, browsers apply heuristic caching which
  // can return stale data when React Query refetches after mutations.
  // This caused messages to vanish after generation because the refetch
  // returned a cached response without the newly saved message.
  app.addHook("onSend", async (req, reply, payload) => {
    if (isApiRequest(req) && !reply.hasHeader("Cache-Control")) {
      reply.header("Cache-Control", "no-store");
    }
    return payload;
  });

  // ── Compress API JSON (never SSE or file streams) ──
  app.addHook("onSend", compressJsonHook);

  // ── Error Handler ──
  app.setErrorHandler(errorHandler);

  // API file routes use reply.sendFile even when the client build is absent.
  // Decorate once without exposing a static route; production assets register below.
  await app.register(fastifyStatic, { serve: false });

  // ── Routes ──
  await startup.phase("routes.register", async () => {
    await registerRoutes(app);
    await androidLocalLoginRoute(app);
  });

  // Trusted downloaded server capabilities register while Fastify is still mutable.
  await startup.phase("capabilities.start", () => capabilityModuleRuntime.start(app));
  // A package can install its own art during activate(), which runs AFTER the boot-time scan above, so
  // without this its assets stay invisible to everything reading the manifest until the NEXT restart.
  // Idempotent — the same scan the upload routes already re-run. Guarded because it walks files a package
  // just wrote: a stale manifest costs that package its art, failing to boot costs the user everything.
  try {
    buildAssetManifest();
  } catch (error) {
    app.log.warn({ err: error }, "[capability] post-activation asset rescan failed; manifest may be stale");
  }
  await startup.phase("extensions.start", () => personalServerExtensionRuntime.start(db));
  // Server-backed agent definitions are visible only after their runtime reaches
  // functional readiness. Packages without a server entrypoint remain available
  // as soon as their verified files are installed.
  await startup.phase("capabilities.agents", () => initializeCapabilityAgentRegistry());
  await startup.phase("migrate.agent-prompts", () => migrateLegacyDefaultAgentPrompts(db));

  // ── Server-side autonomous conversation scheduler ──
  startServerAutonomousScheduler(
    app,
    createMultiplayerAutonomyAdapter(
      () => (app as unknown as { multiplayer?: MultiplayerAutonomyService }).multiplayer,
    ),
  );

  // Expired trash in chats that are never reopened still needs to be removed.
  // Cold trash shards load only when expired; wait for active cleanup before closing the DB.
  // Chats in Recently deleted past the same retention period are removed for good on the same sweep.
  const messageTrashMaintenance = startMessageTrashMaintenance(
    async () => {
      const messages = await sweepExpiredMessageTrash(db);
      const deletedChats = await createChatsStorage(db).purgeExpiredTrash();
      // Library items in Recently deleted (QC panel 7 p2-01) share the chats' retention period.
      const deletedItems = await createLibraryTrash(db).purgeExpired();
      return { purged: messages.purged + deletedChats + deletedItems };
    },
    {
      info: (purged) => app.log.info("Purged %d expired message trash entries and deleted chats", purged),
      warn: (error) =>
        app.log.warn({ err: error }, "Expired message trash cleanup failed; it will retry on the next sweep"),
    },
  );
  stopMessageTrashMaintenance = messageTrashMaintenance.stop;

  // ── Sidecar bootstrap (background, skipped in lite mode) ──
  if (!isLite) {
    void sidecarProcessService
      .syncForCurrentConfig({ suppressKnownFailure: true, allowRuntimeInstall: false })
      .catch((error) => {
        app.log.warn({ err: error }, "sidecar bootstrap failed");
      });
  }

  // ── Serve client build in production ──
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const clientDist = resolve(__dirname, "..", "..", "client", "dist");
  const clientIndex = resolve(clientDist, "index.html");
  if (existsSync(clientIndex)) {
    await app.register(fastifyStatic, createClientStaticOptions(clientDist));

    // Only navigation falls back to HTML; missing modules must remain a 404.
    app.setNotFoundHandler(createClientNotFoundHandler(clientIndex));
  } else {
    app.log.warn(
      "Client build entry not found at %s; serving API only. Run `pnpm build` to build the frontend.",
      clientIndex,
    );
  }

  // ── Health Check ──
  app.get("/api/health", { config: { rateLimit: HEALTH_RATE_LIMIT } }, async (request, reply) => {
    // The restart sheet counts any answer after this as the new server.
    if (isRestartPending()) return reply.status(503).send({ status: "restarting" });
    // The probe is exempt from sign-in, so a caller who could not open the app itself (this machine,
    // a trusted network, or a signed-in browser) only learns that the server is up.
    if (!isBasicAuthSatisfied(request) || !isAndroidLocalAuthSatisfied(request)) return { status: "ok" };
    const commit = getBuildCommit();
    let capabilityPackages: Awaited<ReturnType<typeof capabilityPackageManager.diagnostics>> | null = null;
    try {
      capabilityPackages = await capabilityPackageManager.diagnostics();
    } catch (error) {
      // The client polls health; one line a minute is enough for a lasting failure.
      logRateLimited("warn", "health.capability-packages", error, "Capability package diagnostics are unavailable");
    }
    // A slot service that throws must not take the health endpoint down with it: this
    // response is also the freeze detector's signal and an uptime check's target.
    let sidecars: ReturnType<typeof buildSidecarHealthSection> | null = null;
    try {
      sidecars = buildSidecarHealthSection();
    } catch (error) {
      logRateLimited("warn", "health.sidecars", error, "Sidecar health diagnostics are unavailable");
    }
    let storage: ReturnType<typeof buildStorageHealthSection> | null = null;
    try {
      storage = buildStorageHealthSection();
    } catch (error) {
      logRateLimited("warn", "health.storage", error, "Storage health diagnostics are unavailable");
    }
    return {
      status: "ok",
      // Settings disables Restart Server when nothing would start this server again.
      canRestart: restartExitCode() !== null,
      version: APP_VERSION,
      commit,
      build: getBuildLabel(),
      serverOs: SERVER_OS,
      memory: getRuntimeMemorySnapshot(),
      // Termux background-reliability telemetry (#5655/#5656): the launcher
      // exports its wake-lock outcome, and the freeze detector records the
      // most recent host-suspension it observed. Null on non-Termux hosts.
      wakeLock: process.env.MARINARA_WAKE_LOCK_STATUS || null,
      lastFreeze: getLastFreeze(),
      // #5506 diagnostics: how the PREVIOUS session ended. An external kill
      // (phantom process killer, battery manager, reboot) leaves no in-process
      // trace, so the next startup's heartbeat postmortem is the witness.
      // Tri-state by design: "unknown" is reported honestly rather than being
      // collapsed into a clean shutdown nobody observed.
      previousSession: getPreviousSessionStatus(),
      uncleanExitCount: getUncleanExitHistory().length,
      timestamp: new Date().toISOString(),
      capabilityPackages: {
        status: capabilityPackages
          ? capabilityPackages.every((item) => item.ready || item.status === "restart-required")
            ? "ok"
            : "degraded"
          : "error",
        packages: capabilityPackages ?? [],
      },
      // What the local model slots cost on the server's own GPU. The report's existing
      // GPU line is the *browser's* card, which says nothing about the machine running
      // the sidecars when the client is a phone or another PC. Served from a cached
      // probe: this endpoint is also the freeze detector's signal and must never wait
      // on nvidia-smi, so a probe that has not finished yet reports itself as pending.
      sidecars,
      storage,
    };
  });

  releaseInjectGate();
  return app;
}

// Type augmentation so routes can access `fastify.db`
declare module "fastify" {
  interface FastifyInstance {
    db: DB;
  }
}
