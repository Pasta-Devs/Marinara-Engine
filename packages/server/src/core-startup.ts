// The core's start-up, one sequence for both hosts (#11270). A computer runs it on Fastify: app.ts builds the app
// around it and index.ts serves it. The phone app runs it on the host router: core-entry.ts. Each function takes the
// app in the shape both offer and runs its steps in the order a computer has always run them, and the host calls them
// in this order, with its own lines between them:
//
//   const core = beginCoreStart();        before the host makes its app
//   await openCore(app, core);            storage, migrations, seeds, the core's hooks and error handler
//   await registerCoreRoutes(app, ...);   the route table, and the host's own routes in the same phase
//   await startCoreServices(app, core);   packages, extensions, agents, the scheduler, trash maintenance
//   registerHealthRoute(app);             GET /api/health (routes/health.routes.ts)
//
// and once the core answers: logCoreReady() and startCoreBackgroundWork(app). What stays with a computer's host is
// Fastify itself and what serves the network: request logging, security headers, host validation, CORS, multipart,
// the address allowlist, rate limits, the login gates, CSRF, compressed replies, static files and the client build.
// Fastify runs the hooks of one type in the order they were added, so a host adds its own hooks of a type the core
// also adds (onSend) after the call that adds the core's. Nothing here imports Fastify at run time.
import type { FastifyInstance } from "fastify";
import { getDB, closeDB } from "./db/connection.js";
import { getRuntimeStopBudgetMs, runShutdownStepsWithin } from "./lib/shutdown-steps.js";
import { registerRoutes } from "./routes/index.js";
import { errorHandler } from "./middleware/error-handler.js";
import { seedDefaultPreset } from "./db/seed.js";
import { seedProfessorMari } from "./db/seed-mari.js";
import { seedDefaultConnection } from "./db/seed-connection.js";
import { linkConnectionAccounts } from "./services/storage/connection-accounts.storage.js";
import { starSavedModels } from "./services/connections/model-stars.js";
import { tellPermissionRefusals } from "./services/connections/provider-permission.js";
import { seedDefaultBackgrounds } from "./platform/seed-backgrounds.js";
import { seedDefaultGameAssets } from "./platform/seed-game-assets.js";
import { seedDefaultRegexScripts } from "./db/seed-regex.js";
import { assetFoldersStamp, buildAssetManifest, ensureAssetDirs } from "./services/game/asset-manifest.service.js";
import { recoverGalleryImages } from "./services/storage/gallery-recovery.js";
import { sweepAbandonedGeneratedImages } from "./platform/generated-image-staging.js";
import { createLibraryFoldersStorage } from "./services/storage/library-folders.storage.js";
import { reconcileCardLibraryFolders } from "./platform/card-folder-moves.js";
import { moveSummaryEntriesOutOfChatRows } from "./db/summary-entries-migration.js";
import { saveLinkedRoleplayChoices } from "./db/linked-roleplay-in-story-migration.js";
import { migrateCharacterExtendedDescriptionsToLorebooks } from "./services/lorebook/extended-descriptions-migration.js";
import { migrateTtsSettingsToAudioConnection } from "./services/connections/tts-audio-connection-migration.js";
import { migrateGenerativeAudioConnections } from "./services/connections/generative-audio-connection-migration.js";
import { migrateTripoConnectionsToApiKey } from "./services/avatars/generation/tripo-key.js";
import { migrateLegacyDefaultAgentPrompts } from "./services/agents/default-prompt-migration.js";
import { resetTurnGameRegistry } from "@marinara-engine/shared";
import { join } from "./platform/host-path.js";
import {
  getNodeEnv,
  isAutoCreateDefaultConnectionDisabled,
  getFileStorageDir,
  logStorageDiagnostics,
} from "./config/runtime-config.js";
import { getHostCapabilities } from "./platform/host.js";
import { pathExists } from "./platform/files.js";
import { localModels } from "./services/sidecar/local-models.js";
import { startServerAutonomousScheduler } from "./services/conversation/server-autonomous-scheduler.service.js";
import { createMultiplayerAutonomyAdapter, type MultiplayerAutonomyService } from "./services/multiplayer/autonomy.js";
import { preparePersonalExtensionTrust } from "./services/setup/personal-extension-trust.js";
import { personalServerExtensionRuntime } from "./services/extensions/personal-server-extension-runtime.js";
import { runWithGenerationFallbackNotifier } from "./services/generation/fallback-notification.js";
import { createReplyFallbackNotifier } from "./routes/generate/fallback-notification.js";
import {
  initializeCapabilityAgentRegistry,
  refreshCapabilityAgentRegistry,
} from "./services/capability-packages/capability-agent-registry.service.js";
import { capabilityPackageManager } from "./services/capability-packages/package-manager.service.js";
import { warmOfficialAgentCatalogKnowledge } from "./services/professor-mari/official-agent-knowledge.js";
import {
  capabilityModuleRuntime,
  type CreatePackageApp,
} from "./services/capability-packages/capability-module-runtime.service.js";
import { acceptAnyBodyOnWebRoutes } from "./services/capability-packages/capability-route-registration.service.js";
import { migrateLegacyCapabilities } from "./services/capability-packages/legacy-capability-migration.js";
import { logger } from "./lib/logger.js";
import { flushLorebookActivationStats } from "./services/lorebook/activation-stats.js";
import { flushCustomToolStats } from "./services/tools/custom-tool-stats.js";
import { startup } from "./lib/startup-timeline.js";
import { openCodeSessionHook } from "./utils/opencode-session.js";
import { isApiRequest } from "./utils/api-request.js";
import { startMessageTrashMaintenance, sweepExpiredMessageTrash } from "./services/storage/message-trash.storage.js";
import { createLibraryTrash } from "./services/storage/library-trash.js";
import { createChatsStorage } from "./services/storage/chats.storage.js";
import { startModelCatalogRefresh } from "./services/connections/model-catalog.js";

/** The largest upload a route takes unless it sets its own limit: Fastify's bodyLimit and multipart's fileSize. */
export const MAX_UPLOAD_BYTES = 256 * 1024 * 1024;

const hasLocalModels = getHostCapabilities().localModels;

/** What one start carries from step to step. */
export type CoreStart = {
  hadUserStateBeforeStartup: boolean;
  /** Set once trash maintenance runs; the stop steps wait for it. */
  stopMessageTrashMaintenance?: () => Promise<void>;
  stopAutonomousScheduler?: () => void;
};

/** Before the host makes its app: whether the data folder already held a profile, and local models' runtime. */
export function beginCoreStart(): CoreStart {
  const hadUserStateBeforeStartup = pathExists(join(getFileStorageDir(), "manifest.json"));
  // Local models' runtime folder and the GPU probe their page shows. Skipped on a host without
  // local models (the Lite build).
  if (hasLocalModels) localModels.start();
  return { hadUserStateBeforeStartup };
}

/**
 * Storage and the steps that stop the core when the app closes, the package and data migrations, the seeds, the asset
 * scan, gallery recovery and extension trust; then the core's own hooks (the chat session, the fallback notifier, the
 * no-store header) and the error handler.
 */
export async function openCore(app: FastifyInstance, core: CoreStart): Promise<void> {
  const { hadUserStateBeforeStartup } = core;
  const db = await startup.phase("storage.open", () => getDB());
  app.decorate("db", db);
  app.addHook("onClose", async () => {
    core.stopAutonomousScheduler?.();
    await core.stopMessageTrashMaintenance?.();
    try {
      // Same concurrent stops as before, now named and bounded: a runtime
      // whose stop() hangs must not keep closeDB() from flushing before the
      // shutdown force-exit deadline.
      const { failed, timedOut, records } = await runShutdownStepsWithin([
        { name: "capabilityModuleRuntime", run: () => capabilityModuleRuntime.stop() },
        { name: "personalExtensions", run: () => personalServerExtensionRuntime.stop() },
        ...localModels.shutdownSteps(),
        { name: "lorebookActivationStats", run: () => flushLorebookActivationStats() },
        { name: "customToolStats", run: () => flushCustomToolStats() },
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
    // A card move that stopped between its folder rename and its library write (#10015).
    await startup.phase("migrate.card-library-folders", () => reconcileCardLibraryFolders(db));
  } catch (error) {
    app.log.warn(error, "Card folder repair did not complete; it will retry next startup");
  }
  try {
    // Chat summary entries kept in chat metadata move to their own table (#10629).
    await startup.phase("migrate.summary-entries", () => moveSummaryEntriesOutOfChatRows(db));
  } catch (error) {
    app.log.warn(error, "Moving chat summary entries did not complete; it will retry next startup");
  }
  try {
    // Links between a Roleplay and a Conversation from before they had their own choice (#11192).
    await startup.phase("migrate.linked-roleplay-in-story", () => saveLinkedRoleplayChoices(db));
  } catch (error) {
    app.log.warn(error, "Saving the choice of older Roleplay links did not complete; it will retry next startup");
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

  // Ensure default asset directories exist, then build manifest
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

  // Recover orphaned gallery images (files on disk without DB records)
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

  addCoreReplyHooks(app);
}

/** The core's own hooks and error handler, on the app and on each instance a package's routes run on. */
export function addCoreReplyHooks(app: FastifyInstance): void {
  // Share the originating chat session with nested provider calls and retries.
  app.addHook("preHandler", openCodeSessionHook);

  // Keep fallback reporting attached to the originating request even when
  // generation passes through nested services. Streamed routes emit an SSE
  // event; ordinary requests expose a response header consumed by the client.
  app.addHook("preHandler", (_request, reply, done) => {
    runWithGenerationFallbackNotifier(createReplyFallbackNotifier(reply), done);
  });

  tellPermissionRefusals(app);

  // Prevent caching of API JSON responses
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

  app.setErrorHandler(errorHandler);
}

/** The route table, in the routes.register phase, then `hostRoutes`: the host's own, such as a computer's login page. */
export async function registerCoreRoutes(
  app: FastifyInstance,
  hostRoutes?: (app: FastifyInstance) => Promise<void>,
): Promise<void> {
  await startup.phase("routes.register", async () => {
    await registerRoutes(app);
    await hostRoutes?.(app);
  });
}

/**
 * The package runtime and its asset rescan, the server extensions, the agent registry and the agent prompt
 * migration, the autonomous scheduler, trash maintenance and, on a host with local models, the chat model.
 *
 * A host that listens passes `background`: the packages are only marked as starting here and load once the
 * server listens. The phone has no listen and loads them here, before it is ready.
 */
export async function startCoreServices(
  app: FastifyInstance,
  core: CoreStart,
  background?: { createPackageApp: CreatePackageApp },
): Promise<void> {
  const { db } = app;
  // Trusted downloaded server capabilities register while Fastify is still mutable. Packages' web routes take a body of
  // any type through one parser, added first because Fastify takes none once it has started (Capability API 1.868).
  acceptAnyBodyOnWebRoutes(app);
  // A package can install its own art during activate(), which runs AFTER the boot-time scan above, so
  // without a rescan its assets stay invisible to everything reading the manifest until the NEXT restart.
  // Idempotent — the same scan the upload routes already re-run. Guarded because it walks files a package
  // just wrote: a stale manifest costs that package its art, failing to boot costs the user everything.
  const rescanAssets = () => {
    try {
      buildAssetManifest();
    } catch (error) {
      app.log.warn({ err: error }, "[capability] post-activation asset rescan failed; manifest may be stale");
    }
  };
  const startExtensions = () => startup.phase("extensions.start", () => personalServerExtensionRuntime.start(db));
  // Server-backed agent definitions are visible only after their runtime reaches
  // functional readiness. Packages without a server entrypoint remain available
  // as soon as their verified files are installed. While packages load in the
  // background they are listed from the start.
  const startAgents = async () => {
    await startup.phase("capabilities.agents", () => initializeCapabilityAgentRegistry());
    await startup.phase("migrate.agent-prompts", () => migrateLegacyDefaultAgentPrompts(db));
  };
  const startMaintenance = () => {
    core.stopAutonomousScheduler = startServerAutonomousScheduler(
      app,
      createMultiplayerAutonomyAdapter(
        () => (app as unknown as { multiplayer?: MultiplayerAutonomyService }).multiplayer,
      ),
    ).stop;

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
    core.stopMessageTrashMaintenance = messageTrashMaintenance.stop;
  };
  // Sidecar bootstrap (background, skipped on a host without local models)
  const startChatModel = () => {
    if (!hasLocalModels) return;
    void localModels.startChatModel().catch((error) => {
      app.log.warn({ err: error }, "sidecar bootstrap failed");
    });
  };

  if (!background) {
    await startup.phase("capabilities.start", () => capabilityModuleRuntime.start(app));
    rescanAssets();
    await startExtensions();
    await startAgents();
    startMaintenance();
    startChatModel();
    return;
  }

  await startup.phase("capabilities.mark", async () => {
    await capabilityModuleRuntime.prepare(background.createPackageApp);
    await initializeCapabilityAgentRegistry();
  });
  // Extensions and the chat model use nothing from packages, so they start as early as before. A chat on
  // the local model then works while packages load.
  await startExtensions();
  startChatModel();
  // Before any package runs, so a folder it adds counts as a change. Without packages nothing compares it.
  let assets = capabilityModuleRuntime.startingPackages().length > 0 ? await assetFoldersStamp() : "";
  const loadPackages = async () => {
    const afterPackage = async () => {
      await refreshCapabilityAgentRegistry();
      const before = assets;
      assets = await assetFoldersStamp();
      if (assets !== before) rescanAssets();
    };
    try {
      await capabilityModuleRuntime.load(app, afterPackage);
    } catch (error) {
      app.log.error(error, "Capability packages did not finish loading");
    }
    // The migration, the scheduler (its turns go through agents) and the trash sweep (its deletes reach
    // package tables) need every package.
    if (capabilityModuleRuntime.isStopping) return;
    await startAgents();
    if (!capabilityModuleRuntime.isStopping) startMaintenance();
  };
  // Not awaited: the server answers while packages load.
  app.server.once("listening", () => {
    void loadPackages().catch((error) => app.log.error(error, "Startup after package loading failed"));
  });
}

/** The storage.diagnostics phase: the data folders, logged before the app is built. */
export function logCoreStorage(): Promise<void> {
  return startup.phase("storage.diagnostics", () => logStorageDiagnostics());
}

/** The ready line, once the core answers requests: the boot's time and its slowest steps. */
export function logCoreReady(): void {
  const ready = startup.summary();
  logger.info(ready, "[startup] Ready in %d ms", ready.elapsedMs);
}

/** How long the message index waits after the core answers, so the app's first screen has the storage to itself. */
const MESSAGE_INDEX_SAVE_DELAY_MS = 5_000;

/**
 * The background work both hosts run once the core answers: keeping the message index for the next start, once, and the
 * daily model list refresh. Returns its stop.
 */
export function startCoreBackgroundWork(app: FastifyInstance): () => void {
  const messageIndexSave = setTimeout(
    () => void app.db._fileStore.saveMessageIndexCache(),
    MESSAGE_INDEX_SAVE_DELAY_MS,
  );
  messageIndexSave.unref();
  const stopModelCatalogRefresh = startModelCatalogRefresh(app.db);
  return () => {
    clearTimeout(messageIndexSave);
    stopModelCatalogRefresh();
  };
}
