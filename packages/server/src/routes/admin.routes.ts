import type { FastifyInstance, FastifyReply } from "fastify";
import { and, eq, inArray, like, ne } from "../db/file-query.js";
import {
  FEATURE_MODEL_CONNECTIONS_SETTINGS_KEY,
  MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY,
  PROFESSOR_MARI_ID,
  SPEECH_TO_TEXT_SETTINGS_KEY,
  TTS_SETTINGS_KEY,
  providerPermissionAnswerSchema,
  type PhoneSwitches,
  type RestoredStockPreset,
} from "@marinara-engine/shared";
import { DATA_DIR } from "../utils/data-dir.js";
import {
  clearDirectory,
  countDirectoryEntries,
  readExpungeMarker,
  removeExpungeMarker,
  writeExpungeMarker,
} from "../platform/clear-data-files.js";
import { dataPath, type DataFolder } from "../platform/data-layout.js";
import * as schema from "../db/schema/index.js";
import { isStockPresetCustomized } from "../db/seed.js";
import { restoreStockPreset } from "./prompts.routes.js";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import {
  ADMIN_EXPUNGE_RATE_LIMIT,
  STATUS_POLL_RATE_LIMIT,
  ADMIN_RESTART_RATE_LIMIT,
  AVATAR_STORAGE_RATE_LIMIT,
  REQUEST_TIMEOUT_SETTINGS_RATE_LIMIT,
  RUNTIME_DIAGNOSTICS_RATE_LIMIT,
  SERVER_LOGS_RATE_LIMIT,
} from "../middleware/rate-limit.js";
import { bootId, logger } from "../lib/logger.js";
import {
  getRequestTimeoutSettings,
  isCustomToolScriptEnabled,
  isMarinaraNoticesEnabled,
  isModelCatalogRefreshDisabled,
  savePhoneSwitches,
  saveRequestTimeoutSettings,
} from "../config/runtime-config.js";
import { providerPermissions } from "../platform/provider-permissions.js";
import { listAiProviders } from "../services/connections/ai-providers.js";
import { providerHostOf } from "../services/connections/provider-permission.js";
import { isRestartPending, restartExitCode, scheduleRestart } from "../platform/server-restart.js";
import { getServerLogSnapshot } from "../lib/log-buffer.js";
import { collectRuntimeDiagnostics } from "../lib/runtime-diagnostics.js";
import {
  ABANDONED_AVATAR_MIN_AGE_MS,
  collectCharacterAvatarPaths,
  collectPersonaAvatarPaths,
  deleteAbandonedAvatarFiles,
  mutateAvatarReferencesAndCleanup,
  scanAbandonedAvatarFiles,
} from "../services/image/avatar-file-lifecycle.js";
import { removeAvatarOwnersOfType } from "../services/avatars/storage.js";
import { TRIPO_API_KEY_SETTING } from "../services/avatars/generation/tripo-key.js";
import { DELETED_BUILT_IN_REGEXES_KEY } from "../services/storage/regex-scripts.storage.js";
import { LOREBOOK_ITEM_SCOPES } from "../services/storage/library-folders.storage.js";

type ExpungeScope =
  "chats" | "characters" | "personas" | "lorebooks" | "presets" | "connections" | "automation" | "media";

const ALL_EXPUNGE_SCOPES: ExpungeScope[] = [
  "chats",
  "characters",
  "personas",
  "lorebooks",
  "presets",
  "connections",
  "automation",
  "media",
];

/** Rows deleted per step: small enough that one step loads little, large enough that flushes stay few. */
const EXPUNGE_CHAT_CHUNK = 25;
// Once every message is already in memory (a backup just ran), each chunk costs a pass over all of them whatever
// its size, so fewer, bigger chunks finish far sooner and load nothing new.
const EXPUNGE_RESIDENT_CHAT_CHUNK = 250;
const EXPUNGE_ROW_CHUNK = 250;

type ExpungeStep = ExpungeScope | "finishing";

export type ExpungeJobStatus = {
  id: string;
  scopes: ExpungeScope[];
  state: "running" | "done" | "failed";
  /** The category being deleted right now. */
  step: ExpungeStep;
  /** Items done and total in the current step (chats, characters, files...). Total 0 = not counted yet. */
  done: number;
  total: number;
  /** Position of the current step among all steps, for an overall bar. */
  stepIndex: number;
  stepCount: number;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  result: {
    tablesCleared: Record<string, number>;
    filesDeleted: Record<string, number>;
    /** Set when clearing presets restored the built-in one and moved stored selections to new option text. */
    restoredStockPreset?: Pick<RestoredStockPreset, "id" | "choiceRemaps">;
  } | null;
};

/** A clear that started but never finished (the server stopped during it), if any. */
function readInterruptedExpunge(): { scopes: ExpungeScope[]; startedAt: string } | null {
  try {
    const raw = JSON.parse(readExpungeMarker()) as { scopes?: unknown; startedAt?: unknown };
    const scopes = Array.isArray(raw.scopes) ? raw.scopes.filter(isValidScope) : [];
    if (scopes.length === 0) return null;
    return { scopes, startedAt: typeof raw.startedAt === "string" ? raw.startedAt : "" };
  } catch {
    return null;
  }
}

function chunked<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) chunks.push(items.slice(index, index + size));
  return chunks;
}

function isValidScope(scope: unknown): scope is ExpungeScope {
  return typeof scope === "string" && ALL_EXPUNGE_SCOPES.includes(scope as ExpungeScope);
}

export async function adminRoutes(app: FastifyInstance) {
  app.get("/request-timeouts", () => getRequestTimeoutSettings());
  app.put("/request-timeouts", { config: { rateLimit: REQUEST_TIMEOUT_SETTINGS_RATE_LIMIT } }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Request timeout settings" })) return;
    return saveRequestTimeoutSettings(req.body);
  });

  // The switches of a phone's own Engine (#11607). A computer has its .env for them, so it has no such route.
  const save = savePhoneSwitches;
  if (save) {
    const phoneSwitches = (): PhoneSwitches => ({
      notices: isMarinaraNoticesEnabled(),
      modelListRefresh: !isModelCatalogRefreshDisabled(),
      customToolScripts: isCustomToolScriptEnabled(),
    });
    app.get("/phone-switches", phoneSwitches);
    app.put("/phone-switches", { config: { rateLimit: REQUEST_TIMEOUT_SETTINGS_RATE_LIMIT } }, async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Settings of this phone" })) return;
      await save(req.body);
      return phoneSwitches();
    });
  }

  // Which AI providers may get what the person writes (#11270). A computer asks nobody, so it has no such route.
  const permissions = providerPermissions;
  if (permissions) {
    app.get("/provider-permissions", () => listAiProviders(app.db));
    app.put(
      "/provider-permissions",
      { config: { rateLimit: REQUEST_TIMEOUT_SETTINGS_RATE_LIMIT } },
      async (req, reply) => {
        if (!requirePrivilegedAccess(req, reply, { feature: "Settings of this phone" })) return;
        const { host, allowed } = providerPermissionAnswerSchema.parse(req.body);
        if (providerHostOf(`https://${host}`) !== host) return reply.code(400).send({ error: "Unknown provider" });
        await permissions.save(host, allowed);
        return listAiProviders(app.db);
      },
    );
  }

  // Read-only runtime detail for support, beyond what /api/health serves:
  // storage residency and whether each capability package runtime is live.
  // Counts and states only, never row content or settings values.
  app.get("/runtime-diagnostics", { config: { rateLimit: RUNTIME_DIAGNOSTICS_RATE_LIMIT } }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Runtime diagnostics" })) return;
    reply.header("Cache-Control", "no-store");
    return collectRuntimeDiagnostics();
  });

  // The in-app server console (lib/log-buffer.ts). Read-only. Its own polls are not logged
  // (logLevel "silent"), or at LOG_LEVEL=info the console would mostly show itself.
  app.get<{ Querystring: { afterId?: string; limit?: string } }>(
    "/logs",
    { logLevel: "silent", config: { rateLimit: SERVER_LOGS_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Server console" })) return;
      reply.header("Cache-Control", "no-store");
      const afterId = Number(req.query.afterId ?? 0);
      const limit = req.query.limit === undefined ? undefined : Number(req.query.limit);
      // bootId: line ids start over on a restart, so the console needs this to tell a new run from the old one.
      return { ...getServerLogSnapshot(afterId, limit), logLevel: logger.level, bootId };
    },
  );

  app.post<{ Body: { confirm?: boolean } }>(
    "/restart",
    { config: { rateLimit: ADMIN_RESTART_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Server restart" })) return;
      if (req.body?.confirm !== true) {
        return reply.status(400).send({ error: "Must send { confirm: true } to restart the server" });
      }
      if (isRestartPending()) {
        return reply.status(409).send({ error: "Server restart is already scheduled", code: "restart-scheduled" });
      }
      const exitCode = restartExitCode();
      if (exitCode === null) {
        return reply.status(409).send({
          code: "restart-unavailable",
          error:
            "Restart is unavailable for an unmanaged server. Start Marinara with its platform launcher or pnpm start; restart a development watcher from its terminal.",
        });
      }
      logger.info("Server restart requested from Advanced Settings");
      scheduleRestart(exitCode);

      return reply.status(202).send({ status: "restarting", bootId });
    },
  );

  app.get("/avatar-storage/abandoned", { config: { rateLimit: AVATAR_STORAGE_RATE_LIMIT } }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Avatar storage scan" })) return;
    const result = await scanAbandonedAvatarFiles({ db: app.db });
    return { ...result, minimumAgeMinutes: ABANDONED_AVATAR_MIN_AGE_MS / 60_000 };
  });

  app.post<{ Body: { confirm: boolean } }>(
    "/avatar-storage/cleanup",
    { config: { rateLimit: AVATAR_STORAGE_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Avatar storage cleanup" })) return;
      if (req.body?.confirm !== true) {
        return reply.status(400).send({ error: "Must send { confirm: true } to proceed" });
      }
      const result = await deleteAbandonedAvatarFiles({ db: app.db });
      logger.info("Removed %d abandoned avatar files (%d bytes)", result.files, result.bytes);
      return { ...result, minimumAgeMinutes: ABANDONED_AVATAR_MIN_AGE_MS / 60_000 };
    },
  );

  // One clear at a time, run in the background: each category is deleted in small, flushed chunks
  // with progress the client polls, and a marker file records an unfinished clear so running it
  // again finishes the rest. One request for everything would pull every chat's history into memory
  // at once and leave the client on a spinner until it ended or died.
  let expungeJob: ExpungeJobStatus | null = null;

  const runExpungeJob = async (job: ExpungeJobStatus) => {
    const db = app.db;
    const tablesCleared: Record<string, number> = {};
    const filesDeleted: Record<string, number> = {};
    let restoredStockPreset: NonNullable<ExpungeJobStatus["result"]>["restoredStockPreset"];
    const steps: ExpungeStep[] = [...ALL_EXPUNGE_SCOPES.filter((scope) => job.scopes.includes(scope)), "finishing"];
    job.stepCount = steps.length;
    const beginStep = (step: ExpungeStep, total = 0) => {
      job.step = step;
      job.stepIndex = steps.indexOf(step);
      job.done = 0;
      job.total = total;
    };
    // Flush after every chunk: the deletion is durable step by step, memory from the chunk's chat
    // units can be released, and other requests get a turn in between.
    const checkpoint = async () => {
      await db._fileStore.flush();
      await new Promise<void>((resolve) => setImmediate(resolve));
    };
    // Returns whether the delete went through, so a chunk that failed is not counted as cleared.
    const runDelete = async (name: string, task: () => Promise<unknown>) => {
      try {
        const result = await task();
        tablesCleared[name] = (tablesCleared[name] ?? 0) + ((result as { changes?: number } | undefined)?.changes ?? 0);
        return true;
      } catch (err) {
        logger.warn(err, "Could not clear %s", name);
        tablesCleared[name] = tablesCleared[name] ?? 0;
        return false;
      }
    };
    const clearFolders = async (folders: Array<[key: string, folder: DataFolder]>) => {
      let total = 0;
      for (const [, folder] of folders) total += await countDirectoryEntries(dataPath(DATA_DIR, folder));
      job.total = total;
      const base = job.done;
      for (const [key, folder] of folders) {
        const before = job.done;
        const removed = await clearDirectory(dataPath(DATA_DIR, folder), (count) => {
          job.done = before + count;
        });
        job.done = before + removed;
        filesDeleted[key] = (filesDeleted[key] ?? 0) + removed;
      }
      return job.done - base;
    };
    // Avatar models belong to their character or persona, so they go with it (Media & Assets clears them all).
    const removeAvatarModels = async (ownerType: "character" | "persona", keepOwnerIds: string[] = []) => {
      try {
        const removed = await removeAvatarOwnersOfType(ownerType, keepOwnerIds);
        filesDeleted.avatarModels = (filesDeleted.avatarModels ?? 0) + removed;
      } catch (err) {
        logger.warn(err, "Failed to remove the %s avatar models", ownerType);
      }
    };

    if (job.scopes.includes("chats")) {
      const chatIds = (await db.select({ id: schema.chats.id }).from(schema.chats)).map((row) => row.id);
      beginStep("chats", chatIds.length);
      // Chat by chat, not table by table: deleting a chat cascades to its messages, swipes, images,
      // memories and game state while only that chat's files are loaded.
      const residentTables = db._fileStore.getFullyResidentLazyTables();
      const chatsResident = residentTables.has("messages") && residentTables.has("message_swipes");
      for (const chunk of chunked(chatIds, chatsResident ? EXPUNGE_RESIDENT_CHAT_CHUNK : EXPUNGE_CHAT_CHUNK)) {
        const cleared = await runDelete("chats", () =>
          db.delete(schema.chats).where(inArray(schema.chats.id, chunk)).run(),
        );
        if (cleared) tablesCleared.chats = (tablesCleared.chats ?? 0) + chunk.length;
        await checkpoint();
        if (cleared) job.done += chunk.length;
      }
      // Leftovers whose chat was already gone. These are normally empty, so the full scans are cheap now.
      await runDelete("message_swipes", () => db.delete(schema.messageSwipes).run());
      await runDelete("ooc_influences", () => db.delete(schema.oocInfluences).run());
      await runDelete("memory_chunks", () => db.delete(schema.memoryChunks).run());
      await runDelete("chat_summary_entries", () => db.delete(schema.chatSummaryEntries).run());
      await runDelete("chat_summary_embeddings", () => db.delete(schema.chatSummaryEmbeddings).run());
      await runDelete("messages", () => db.delete(schema.messages).run());
      await runDelete("agent_runs", () => db.delete(schema.agentRuns).run());
      await runDelete("agent_memory", () => db.delete(schema.agentMemory).run());
      await runDelete("game_state_snapshots", () => db.delete(schema.gameStateSnapshots).run());
      await runDelete("game_scene_videos", () => db.delete(schema.gameSceneVideos).run());
      await runDelete("chat_images", () => db.delete(schema.chatImages).run());
      await runDelete("chat_folders", () => db.delete(schema.chatFolders).run());
      await checkpoint();
      job.done = 0;
      await clearFolders([
        ["gallery", "gallery"],
        ["gameSceneVideos", "gameSceneVideos"],
      ]);
      job.done = job.total;
    }

    if (job.scopes.includes("characters")) {
      const characterIds = (
        await db
          .select({ id: schema.characters.id })
          .from(schema.characters)
          .where(and(ne(schema.characters.id, PROFESSOR_MARI_ID), eq(schema.characters.library, "character")))
      ).map((row) => row.id);
      beginStep("characters", characterIds.length);
      const cleanup = await mutateAvatarReferencesAndCleanup({
        db,
        collectAvatarPaths: async () => {
          const deletedGroups = await db
            .select({ avatarPath: schema.characterGroups.avatarPath })
            .from(schema.characterGroups)
            .where(eq(schema.characterGroups.library, "character"));
          const characterAvatarPaths = await collectCharacterAvatarPaths(db, characterIds);
          return [...characterAvatarPaths, ...deletedGroups.flatMap((row) => (row.avatarPath ? [row.avatarPath] : []))];
        },
        mutateReferences: async () => {
          await runDelete("character_groups", () =>
            db.delete(schema.characterGroups).where(eq(schema.characterGroups.library, "character")).run(),
          );
          for (const chunk of chunked(characterIds, EXPUNGE_ROW_CHUNK)) {
            const cleared = await runDelete("characters", () =>
              db.delete(schema.characters).where(inArray(schema.characters.id, chunk)).run(),
            );
            if (cleared) tablesCleared.characters = (tablesCleared.characters ?? 0) + chunk.length;
            await checkpoint();
            if (cleared) job.done += chunk.length;
          }
          // Anything added while this ran.
          await runDelete("characters", () =>
            db
              .delete(schema.characters)
              .where(and(ne(schema.characters.id, PROFESSOR_MARI_ID), eq(schema.characters.library, "character")))
              .run(),
          );
        },
        cleanupFiles: !job.scopes.includes("media"),
      });
      filesDeleted.avatars = (filesDeleted.avatars ?? 0) + cleanup.filesDeleted;
      await removeAvatarModels("character", [PROFESSOR_MARI_ID]);
      await checkpoint();
    }

    if (job.scopes.includes("personas")) {
      // Personas are the persona library's cards in `characters` (#10015).
      const isPersona = eq(schema.characters.library, "persona");
      const personaIds = (await db.select({ id: schema.characters.id }).from(schema.characters).where(isPersona)).map(
        (row) => row.id,
      );
      beginStep("personas", personaIds.length);
      const cleanup = await mutateAvatarReferencesAndCleanup({
        db,
        collectAvatarPaths: () => collectPersonaAvatarPaths(db, personaIds),
        mutateReferences: async () => {
          await runDelete("persona_groups", () =>
            db.delete(schema.characterGroups).where(eq(schema.characterGroups.library, "persona")).run(),
          );
          for (const chunk of chunked(personaIds, EXPUNGE_ROW_CHUNK)) {
            const cleared = await runDelete("personas", () =>
              db
                .delete(schema.characters)
                .where(and(isPersona, inArray(schema.characters.id, chunk)))
                .run(),
            );
            if (cleared) tablesCleared.personas = (tablesCleared.personas ?? 0) + chunk.length;
            await checkpoint();
            if (cleared) job.done += chunk.length;
          }
          await runDelete("personas", () => db.delete(schema.characters).where(isPersona).run());
        },
        cleanupFiles: !job.scopes.includes("media"),
      });
      filesDeleted.avatars = (filesDeleted.avatars ?? 0) + cleanup.filesDeleted;
      await removeAvatarModels("persona");
      await checkpoint();
    }

    if (job.scopes.includes("lorebooks")) {
      const lorebookIds = (await db.select({ id: schema.lorebooks.id }).from(schema.lorebooks)).map((row) => row.id);
      beginStep("lorebooks", lorebookIds.length);
      // Deleting a lorebook cascades to its entries, folders and links.
      for (const chunk of chunked(lorebookIds, EXPUNGE_ROW_CHUNK)) {
        const cleared = await runDelete("lorebooks", () =>
          db.delete(schema.lorebooks).where(inArray(schema.lorebooks.id, chunk)).run(),
        );
        if (cleared) tablesCleared.lorebooks = (tablesCleared.lorebooks ?? 0) + chunk.length;
        await checkpoint();
        if (cleared) job.done += chunk.length;
      }
      await runDelete("lorebook_entries", () => db.delete(schema.lorebookEntries).run());
      await runDelete("lorebooks", () => db.delete(schema.lorebooks).run());
      await runDelete("library_folders:lorebooks", () =>
        db
          .delete(schema.libraryFolders)
          .where(inArray(schema.libraryFolders.scope, [...LOREBOOK_ITEM_SCOPES]))
          .run(),
      );
      await checkpoint();
    }

    if (job.scopes.includes("presets")) {
      beginStep("presets");
      const defaultPreset = (
        await db
          .select({ id: schema.promptPresets.id })
          .from(schema.promptPresets)
          .where(eq(schema.promptPresets.isDefault, "true"))
      )[0];
      const stockPreset = (
        await db
          .select({ id: schema.promptPresets.id })
          .from(schema.promptPresets)
          .where(eq(schema.promptPresets.systemKey, MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY))
          .limit(1)
      )[0];
      const stockPresetId = stockPreset?.id;

      await runDelete("prompt_sections", () =>
        stockPresetId
          ? db.delete(schema.promptSections).where(ne(schema.promptSections.presetId, stockPresetId)).run()
          : db.delete(schema.promptSections).run(),
      );
      await runDelete("prompt_groups", () =>
        stockPresetId
          ? db.delete(schema.promptGroups).where(ne(schema.promptGroups.presetId, stockPresetId)).run()
          : db.delete(schema.promptGroups).run(),
      );
      await runDelete("choice_blocks", () =>
        stockPresetId
          ? db.delete(schema.choiceBlocks).where(ne(schema.choiceBlocks.presetId, stockPresetId)).run()
          : db.delete(schema.choiceBlocks).run(),
      );
      await runDelete("prompt_presets", () =>
        stockPresetId
          ? db.delete(schema.promptPresets).where(ne(schema.promptPresets.id, stockPresetId)).run()
          : db.delete(schema.promptPresets).run(),
      );
      if (stockPresetId && defaultPreset && defaultPreset.id !== stockPresetId) {
        await db
          .update(schema.promptPresets)
          .set({ isDefault: "true" })
          .where(eq(schema.promptPresets.id, stockPresetId));
      }
      // The built-in preset stays, back at its defaults if it was edited.
      if (stockPresetId && (await isStockPresetCustomized(db, stockPresetId))) {
        const { choiceRemaps } = await restoreStockPreset(db, stockPresetId);
        if (choiceRemaps.length) restoredStockPreset = { id: stockPresetId, choiceRemaps };
      }
      await runDelete("library_folders:presets", () =>
        db.delete(schema.libraryFolders).where(eq(schema.libraryFolders.scope, "presets")).run(),
      );
      await checkpoint();
    }

    if (job.scopes.includes("connections")) {
      beginStep("connections");
      await runDelete("api_connections", () => db.delete(schema.apiConnections).run());
      await runDelete("connection_accounts", () => db.delete(schema.connectionAccounts).run());
      await runDelete("app_settings", () =>
        db.delete(schema.appSettings).where(eq(schema.appSettings.key, FEATURE_MODEL_CONNECTIONS_SETTINGS_KEY)).run(),
      );
      await runDelete("app_settings", () =>
        db.delete(schema.appSettings).where(eq(schema.appSettings.key, TTS_SETTINGS_KEY)).run(),
      );
      await runDelete("app_settings", () =>
        db.delete(schema.appSettings).where(eq(schema.appSettings.key, SPEECH_TO_TEXT_SETTINGS_KEY)).run(),
      );
      // The Tripo API key was a connection until it moved to the 3D Avatars page, so it is cleared here too.
      await runDelete("app_settings", () =>
        db.delete(schema.appSettings).where(eq(schema.appSettings.key, TRIPO_API_KEY_SETTING)).run(),
      );
      await checkpoint();
    }

    if (job.scopes.includes("automation")) {
      beginStep("automation");
      // agent_runs/agent_memory are per-chat tables: deleting their configs cascades unit by unit
      // instead of loading every chat's runs at once.
      await runDelete("agent_configs", () => db.delete(schema.agentConfigs).run());
      await runDelete("agent_runs", () => db.delete(schema.agentRuns).run());
      await runDelete("agent_memory", () => db.delete(schema.agentMemory).run());
      await runDelete("app_settings:agent_home_widgets", () =>
        db.delete(schema.appSettings).where(like(schema.appSettings.key, "agent_home_widget:%")).run(),
      );
      await runDelete("custom_tools", () => db.delete(schema.customTools).run());
      await runDelete("library_folders:functions", () =>
        db.delete(schema.libraryFolders).where(eq(schema.libraryFolders.scope, "functions")).run(),
      );
      await runDelete("regex_scripts", () => db.delete(schema.regexScripts).run());
      // The built-in scripts come back at the next start, also those the user had deleted.
      await runDelete("app_settings", () =>
        db.delete(schema.appSettings).where(eq(schema.appSettings.key, DELETED_BUILT_IN_REGEXES_KEY)).run(),
      );
      await runDelete("library_folders:regex", () =>
        db.delete(schema.libraryFolders).where(eq(schema.libraryFolders.scope, "regex")).run(),
      );
      await runDelete("custom_themes", () => db.delete(schema.customThemes).run());
      await runDelete("library_folders:agents", () =>
        db.delete(schema.libraryFolders).where(eq(schema.libraryFolders.scope, "agents")).run(),
      );
      await checkpoint();
    }

    if (job.scopes.includes("media")) {
      beginStep("media");
      await runDelete("assets", () => db.delete(schema.assets).run());
      await runDelete("game_scene_videos", () => db.delete(schema.gameSceneVideos).run());
      await runDelete("chat_images", () => db.delete(schema.chatImages).run());
      await checkpoint();
      await clearFolders([
        ["backgrounds", "backgrounds"],
        ["gameSceneVideos", "gameSceneVideos"],
        ["avatars", "avatars"],
        ["sprites", "sprites"],
        ["avatarModels", "avatarModels"],
        ["gallery", "gallery"],
        ["fonts", "fonts"],
        ["knowledgeSources", "knowledgeSources"],
      ]);
    }

    beginStep("finishing");
    await db._fileStore.flush();
    job.result = { tablesCleared, filesDeleted, restoredStockPreset };
  };

  const startExpunge = async (requestedScopes: ExpungeScope[], reply: FastifyReply, background: boolean) => {
    if (requestedScopes.length === 0) {
      return reply.status(400).send({ error: "At least one valid scope is required" });
    }
    if (expungeJob?.state === "running") {
      return reply.status(409).send({ error: "A data clear is already running", job: expungeJob });
    }
    const scopes = ALL_EXPUNGE_SCOPES.filter((scope) => requestedScopes.includes(scope));
    const job: ExpungeJobStatus = {
      id: crypto.randomUUID(),
      scopes,
      state: "running",
      step: scopes[0]!,
      done: 0,
      total: 0,
      stepIndex: 0,
      stepCount: scopes.length + 1,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      error: null,
      result: null,
    };
    expungeJob = job;
    // An earlier unfinished clear is folded into this one: its marker is replaced by the union.
    const interrupted = readInterruptedExpunge();
    const markerScopes = ALL_EXPUNGE_SCOPES.filter(
      (scope) => scopes.includes(scope) || (interrupted?.scopes.includes(scope) ?? false),
    );
    try {
      await writeExpungeMarker(JSON.stringify({ scopes: markerScopes, startedAt: job.startedAt }));
    } catch (err) {
      logger.warn(err, "Could not record the data clear marker");
    }
    logger.info("Clearing data: %s", scopes.join(", "));
    const finished = runExpungeJob(job)
      .then(async () => {
        const leftover = interrupted?.scopes.filter((scope) => !scopes.includes(scope)) ?? [];
        try {
          if (leftover.length > 0) {
            await writeExpungeMarker(
              JSON.stringify({ scopes: leftover, startedAt: interrupted?.startedAt ?? job.startedAt }),
            );
          } else {
            await removeExpungeMarker();
          }
        } catch {
          // The marker only drives a reminder; a stale one is harmless.
        }
        // Only now: while the marker of a finished clear is there, a status request reads it as one that was
        // interrupted, and the next clear takes over its scopes and can lose its own marker to the removal above.
        job.state = "done";
        job.finishedAt = new Date().toISOString();
        logger.info("Data clear finished: %s", scopes.join(", "));
      })
      .catch((err: unknown) => {
        job.state = "failed";
        job.finishedAt = new Date().toISOString();
        job.error = err instanceof Error ? err.message : String(err);
        logger.error(err, "Data clear failed during %s", job.step);
      });
    if (background) return reply.status(202).send({ success: true, job });
    // Callers that predate the background mode get the old answer once everything is gone.
    await finished;
    if (job.state === "failed") return reply.status(500).send({ error: job.error ?? "Data clear failed", job });
    return {
      success: true,
      scopesCleared: scopes,
      tablesCleared: job.result?.tablesCleared ?? {},
      filesDeleted: job.result?.filesDeleted ?? {},
      preserved: { characters: [PROFESSOR_MARI_ID] },
    };
  };

  app.get("/expunge/status", { config: { rateLimit: STATUS_POLL_RATE_LIMIT } }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Admin data expunge" })) return;
    reply.header("Cache-Control", "no-store");
    return {
      job: expungeJob,
      interrupted: expungeJob?.state === "running" ? null : readInterruptedExpunge(),
    };
  });

  // background: true answers at once with the job; progress is at GET /expunge/status.
  app.post<{ Body: { confirm: boolean; scopes?: ExpungeScope[]; background?: boolean } }>(
    "/expunge",
    { config: { rateLimit: ADMIN_EXPUNGE_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Admin data expunge" })) return;
      const { confirm, scopes, background } = req.body as {
        confirm?: boolean;
        scopes?: unknown[];
        background?: unknown;
      };
      if (!confirm) {
        return reply.status(400).send({ error: "Must send { confirm: true } to proceed" });
      }

      const requestedScopes = Array.isArray(scopes) ? scopes.filter(isValidScope) : [];
      return startExpunge(requestedScopes, reply, background === true);
    },
  );

  // Clear all data — compatibility wrapper around scoped expunge.
  app.post<{ Body: { confirm: boolean; background?: boolean } }>(
    "/clear-all",
    { config: { rateLimit: ADMIN_EXPUNGE_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Admin data clearing" })) return;
      const { confirm, background } = req.body as { confirm?: boolean; background?: unknown };
      if (!confirm) {
        return reply.status(400).send({ error: "Must send { confirm: true } to proceed" });
      }
      return startExpunge(ALL_EXPUNGE_SCOPES, reply, background === true);
    },
  );
}
