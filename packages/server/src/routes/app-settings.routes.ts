import type { FastifyInstance } from "fastify";
import {
  ADULT_CONFIRMED_SETTINGS_KEY,
  CHAT_SUMMARY_PROMPT_SETTINGS_KEY,
  SCENE_SUMMARY_PROMPT_SETTINGS_KEY,
  isProfessorMariSeenRunSettingsKey,
  TRANSLATOR_DEFAULTS_SETTINGS_KEY,
  CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY,
  DEFAULT_EMBEDDING_CONNECTION_SETTINGS_KEY,
  EMPTY_IMPERSONATE_PROMPT_TEMPLATE_CATALOG,
  IMPERSONATE_PROMPT_TEMPLATES_SETTINGS_KEY,
  HOME_CUSTOM_WIDGETS_SETTINGS_KEY,
  homeCustomWidgetCatalogSchema,
  STORAGE_MIGRATION_NOTICE_SETTINGS_KEY,
  TERMS_OF_USE_SETTINGS_KEY,
  VIDEO_GENERATION_SETTINGS_KEY,
  NANOGPT_PLAN_BADGES_SETTINGS_KEY,
  OUTSIDE_READS_SETTINGS_KEY,
  PRICE_CATALOG_SETTINGS_KEY,
  appSettingsUpdateSchema,
  FEATURE_SETTINGS_KEY,
  featureSettingsSchema,
  FEATURE_MODEL_CONNECTIONS_SETTINGS_KEY,
  featureModelConnectionsSchema,
  IMAGE_READING_SETTINGS_KEY,
  imageReadingSettingsSchema,
  type ImageReadingSettings,
  type FeatureModelConnections,
  type FeatureSettingsResponse,
  impersonatePromptTemplateCatalogSchema,
  PUSH_NOTIFICATION_SETTINGS_KEY,
  pushNotificationSettingsUpdateSchema,
  getChatWindowDefaultSettingsKey,
  BUILTIN_EMBEDDING_CONNECTION_ID,
  LOCAL_SIDECAR_CONNECTION_ID,
  isChatProvider,
  parseChatWindowDefault,
} from "@marinara-engine/shared";
import { z } from "zod";
import { logger } from "../lib/logger.js";
import {
  HomeWidgetCatalogConflictError,
  readHomeWidgetCatalog,
  replaceHomeWidgetCatalog,
} from "../services/home-widget-catalog.service.js";
import { withLongTermMemoryEmbeddingChange } from "../services/generation/long-term-memory-runtime.js";
import {
  readDefaultEmbeddingConnectionId,
  resetMemoryRecallVectorizerCache,
} from "../services/memory-recall-embedding.js";
import { localModels } from "../services/sidecar/local-models.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import {
  maskChatMetadataSecrets,
  resolveChatMetadataSecretPlaceholders,
  sealChatMetadataSecrets,
} from "../utils/stored-secrets.js";
import { initializeChatWindowDefaults } from "../services/storage/chat-window-defaults.js";
import { readFeatureModelConnections } from "../services/storage/feature-model-connections.js";
import { readImageReadingSettings, writeImageReadingSettings } from "../services/storage/image-reading-settings.js";
import { featureSettingsResponse, loadFeatureSettings } from "../services/features/feature-settings.js";
import { loadMediaQueueUiSettings } from "../services/image/image-generation-queue.js";
import { PUSH_NOTIFICATION_SETTINGS_RATE_LIMIT, PUSH_NOTIFICATION_TEST_RATE_LIMIT } from "../middleware/rate-limit.js";
import { loadGeneratedImageFormatUiSettings } from "../services/image/generated-image-format.js";
import { notFound } from "../utils/not-found.js";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import {
  PushNotificationSettingsError,
  readPushNotificationSettings,
  sendTestPushNotification,
  writePushNotificationSettings,
} from "../services/push-notifications.js";

const ALLOWED_KEYS = new Set([
  "ui",
  // "Things to try" progress, so every device shows the same count and next steps (QC panel 4 #43).
  "things_to_try_progress",
  "mari-season-halloween",
  "mari-season-newyearseve",
  "mari-season-newyearsday",
  TRANSLATOR_DEFAULTS_SETTINGS_KEY,
  CHAT_SUMMARY_PROMPT_SETTINGS_KEY,
  SCENE_SUMMARY_PROMPT_SETTINGS_KEY,
  CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY,
  STORAGE_MIGRATION_NOTICE_SETTINGS_KEY,
  ADULT_CONFIRMED_SETTINGS_KEY,
  TERMS_OF_USE_SETTINGS_KEY,
  VIDEO_GENERATION_SETTINGS_KEY,
  OUTSIDE_READS_SETTINGS_KEY,
  getChatWindowDefaultSettingsKey("conversation"),
  getChatWindowDefaultSettingsKey("roleplay"),
  getChatWindowDefaultSettingsKey("game"),
]);

/**
 * Once: the NanoGPT plan badge and price list choices become the one outside-reads switch. Either old "on" turns
 * it on (balance reads join it); either old "off" keeps it off without asking again; unset stays unset.
 */
export async function migrateOutsideReadsSetting(storage: {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
}): Promise<void> {
  if ((await storage.get(OUTSIDE_READS_SETTINGS_KEY)) !== null) return;
  const old = [await storage.get(NANOGPT_PLAN_BADGES_SETTINGS_KEY), await storage.get(PRICE_CATALOG_SETTINGS_KEY)];
  if (old.includes("on")) await storage.set(OUTSIDE_READS_SETTINGS_KEY, "on");
  else if (old.includes("off")) await storage.set(OUTSIDE_READS_SETTINGS_KEY, "off");
}

function parseRecord(raw: unknown): Record<string, unknown> | null {
  try {
    const parsed: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function maskTranslatorDefaults(value: string | null): string | null {
  const settings = value ? parseRecord(value) : null;
  return settings ? JSON.stringify(maskChatMetadataSecrets(settings)) : value;
}

const isAllowedSettingsKey = (key: string) => ALLOWED_KEYS.has(key) || isProfessorMariSeenRunSettingsKey(key);

export async function appSettingsRoutes(app: FastifyInstance) {
  await initializeChatWindowDefaults(app.db);
  const storage = createAppSettingsStorage(app.db);
  await migrateOutsideReadsSetting(storage);
  // Prime the in-memory feature switches; storage writes keep them current from here on.
  await loadFeatureSettings(storage);
  await loadMediaQueueUiSettings(storage);
  await loadGeneratedImageFormatUiSettings(storage);

  app.get(`/${FEATURE_SETTINGS_KEY}`, (): FeatureSettingsResponse => featureSettingsResponse());

  // Replaces the whole object: omit a key to return it to its default (off).
  app.put(`/${FEATURE_SETTINGS_KEY}`, async (req): Promise<FeatureSettingsResponse> => {
    const settings = featureSettingsSchema.parse(req.body ?? {});
    await storage.set(FEATURE_SETTINGS_KEY, JSON.stringify(settings));
    return featureSettingsResponse();
  });

  app.get(`/${FEATURE_MODEL_CONNECTIONS_SETTINGS_KEY}`, (): Promise<FeatureModelConnections> =>
    readFeatureModelConnections(app.db),
  );

  // Merges the sent fields into the stored choices. An id that is not a chat Model or a choice of that
  // field (local sidecar, "mari" = same as Prof. Mari, "random") is stored as null, so a stale browser value
  // cannot block the other fields.
  app.put(`/${FEATURE_MODEL_CONNECTIONS_SETTINGS_KEY}`, async (req): Promise<FeatureModelConnections> => {
    const input = featureModelConnectionsSchema.partial().parse(req.body);
    const connections = createConnectionsStorage(app.db);
    const choices: Record<keyof FeatureModelConnections, string[]> = {
      mariConnectionId: [LOCAL_SIDECAR_CONNECTION_ID],
      omnibarAsideConnectionId: [LOCAL_SIDECAR_CONNECTION_ID, "mari"],
      impersonateConnectionId: [LOCAL_SIDECAR_CONNECTION_ID, "random"],
      // The local model cannot read images.
      visionConnectionId: [],
      scheduleConnectionId: [LOCAL_SIDECAR_CONNECTION_ID, "random"],
      mariFallbackConnectionId: [],
      omnibarAsideFallbackConnectionId: [],
      impersonateFallbackConnectionId: [],
      visionFallbackConnectionId: [],
      scheduleFallbackConnectionId: [],
    };
    const changes: Partial<FeatureModelConnections> = {};
    for (const [key, id] of Object.entries(input) as Array<[keyof FeatureModelConnections, string | null]>) {
      const row = id && !choices[key].includes(id) ? await connections.getById(id) : null;
      changes[key] = id && (choices[key].includes(id) || (row && isChatProvider(row.provider))) ? id : null;
    }
    // Transactions run one at a time, so an overlapping save of another field is not lost.
    await app.db.transaction(async () => {
      const settings = { ...(await readFeatureModelConnections(app.db)), ...changes };
      await storage.set(FEATURE_MODEL_CONNECTIONS_SETTINGS_KEY, JSON.stringify(settings));
    });
    return readFeatureModelConnections(app.db);
  });

  // The Image reading prompt, request and limits. Loading them here also hands them to the captioning runtime.
  await readImageReadingSettings(app.db).catch(() => undefined);
  app.get(`/${IMAGE_READING_SETTINGS_KEY}`, (): Promise<ImageReadingSettings> => readImageReadingSettings(app.db));
  app.put(`/${IMAGE_READING_SETTINGS_KEY}`, async (req): Promise<ImageReadingSettings> =>
    writeImageReadingSettings(app.db, imageReadingSettingsSchema.partial().parse(req.body)),
  );

  app.get(`/${HOME_CUSTOM_WIDGETS_SETTINGS_KEY}`, () => readHomeWidgetCatalog(app.db));

  app.put(`/${HOME_CUSTOM_WIDGETS_SETTINGS_KEY}`, async (req, reply) => {
    const requestedCatalog = homeCustomWidgetCatalogSchema.parse(req.body);
    try {
      return await replaceHomeWidgetCatalog(app.db, requestedCatalog.revision, requestedCatalog.widgets);
    } catch (error) {
      if (error instanceof HomeWidgetCatalogConflictError) {
        const catalog = await readHomeWidgetCatalog(app.db);
        return reply.status(409).send({ error: error.message, catalog });
      }
      throw error;
    }
  });

  app.get(`/${IMPERSONATE_PROMPT_TEMPLATES_SETTINGS_KEY}`, async () => {
    const value = await storage.get(IMPERSONATE_PROMPT_TEMPLATES_SETTINGS_KEY);
    if (!value) return EMPTY_IMPERSONATE_PROMPT_TEMPLATE_CATALOG;
    try {
      return impersonatePromptTemplateCatalogSchema.parse(JSON.parse(value));
    } catch (error) {
      logger.warn(error, "Ignoring invalid stored impersonate prompt template catalog");
      return EMPTY_IMPERSONATE_PROMPT_TEMPLATE_CATALOG;
    }
  });

  app.put(`/${IMPERSONATE_PROMPT_TEMPLATES_SETTINGS_KEY}`, async (req) => {
    const catalog = impersonatePromptTemplateCatalogSchema.parse(req.body);
    await storage.set(IMPERSONATE_PROMPT_TEMPLATES_SETTINGS_KEY, JSON.stringify(catalog));
    return catalog;
  });

  app.get(`/${DEFAULT_EMBEDDING_CONNECTION_SETTINGS_KEY}`, async () => ({
    connectionId: await readDefaultEmbeddingConnectionId(app.db),
  }));

  // null clears the default. Its own route so the id is checked and Long-term memory re-indexes.
  app.put(`/${DEFAULT_EMBEDDING_CONNECTION_SETTINGS_KEY}`, async (req, reply) => {
    const { connectionId } = z.object({ connectionId: z.string().trim().min(1).nullable() }).parse(req.body);
    if (connectionId === BUILTIN_EMBEDDING_CONNECTION_ID && !localModels.embedding.getActiveModel()) {
      return reply.status(400).send({ error: "Download the built-in embedding model first" });
    }
    if (
      connectionId &&
      connectionId !== LOCAL_SIDECAR_CONNECTION_ID &&
      connectionId !== BUILTIN_EMBEDDING_CONNECTION_ID
    ) {
      const connection = await createConnectionsStorage(app.db).getWithKey(connectionId);
      if (!connection) return reply.status(400).send({ error: "Connection not found" });
      // A connection with no embedding source of its own would leave the default silently unused.
      if (!connection.embeddingModel?.trim() && !connection.embeddingConnectionId?.trim()) {
        return reply.status(400).send({ error: "That connection has no embedding model" });
      }
    }
    return withLongTermMemoryEmbeddingChange(app.db, reply, async () => {
      if (connectionId) await storage.set(DEFAULT_EMBEDDING_CONNECTION_SETTINGS_KEY, connectionId);
      else await storage.remove(DEFAULT_EMBEDDING_CONNECTION_SETTINGS_KEY);
      resetMemoryRecallVectorizerCache();
      return { connectionId };
    });
  });

  // Push notifications send chat notices to an address the owner picks, and the topic lets anyone read
  // them, so every route here is privileged like custom tool webhooks.
  app.get(
    `/${PUSH_NOTIFICATION_SETTINGS_KEY}`,
    { config: { rateLimit: PUSH_NOTIFICATION_SETTINGS_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Push notifications" })) return;
      return readPushNotificationSettings(app.db);
    },
  );

  app.put(
    `/${PUSH_NOTIFICATION_SETTINGS_KEY}`,
    { config: { rateLimit: PUSH_NOTIFICATION_SETTINGS_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Push notifications" })) return;
      try {
        return await writePushNotificationSettings(app.db, pushNotificationSettingsUpdateSchema.parse(req.body ?? {}));
      } catch (error) {
        if (error instanceof PushNotificationSettingsError) return reply.status(400).send({ error: error.message });
        throw error;
      }
    },
  );

  // A new topic: phones subscribed to the old one stop getting notices.
  app.post(
    `/${PUSH_NOTIFICATION_SETTINGS_KEY}/topic`,
    { config: { rateLimit: PUSH_NOTIFICATION_SETTINGS_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Push notifications" })) return;
      return writePushNotificationSettings(app.db, {}, { rotateTopic: true });
    },
  );

  app.post(
    `/${PUSH_NOTIFICATION_SETTINGS_KEY}/test`,
    { config: { rateLimit: PUSH_NOTIFICATION_TEST_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Push notifications" })) return;
      try {
        await sendTestPushNotification(await readPushNotificationSettings(app.db));
        return { ok: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn("[push] Test notification failed: %s", message);
        return reply.status(error instanceof PushNotificationSettingsError ? 400 : 502).send({ error: message });
      }
    },
  );

  app.get<{ Params: { key: string } }>("/:key", async (req, reply) => {
    if (!isAllowedSettingsKey(req.params.key)) {
      return notFound(reply, "Unknown settings key");
    }
    const value = await storage.get(req.params.key);
    // The translator defaults can hold a DeepL key: the response only says one is saved.
    if (req.params.key === TRANSLATOR_DEFAULTS_SETTINGS_KEY) return { value: maskTranslatorDefaults(value) };
    return { value };
  });

  app.put<{ Params: { key: string }; Querystring: { fromChatId?: string } }>("/:key", async (req, reply) => {
    if (!isAllowedSettingsKey(req.params.key)) {
      return notFound(reply, "Unknown settings key");
    }
    const input = appSettingsUpdateSchema.parse(req.body);
    if (req.params.key.startsWith("chat-window-default-")) {
      const favorite = parseChatWindowDefault(input.value);
      if (favorite === null && input.value.trim() !== "null") {
        return reply.status(400).send({ error: "Invalid chat window default" });
      }
      // Store only layout, hint and scoped regex preferences, never chat-specific content sent alongside them.
      input.value = JSON.stringify(favorite);
    }
    if (req.params.key === TRANSLATOR_DEFAULTS_SETTINGS_KEY && input.value) {
      // Saved from a chat's settings: the mask stands for that chat's key (`?fromChatId=`), else the saved default's.
      const fromChatId = typeof req.query?.fromChatId === "string" ? req.query.fromChatId : "";
      const chat = fromChatId ? await createChatsStorage(app.db).getById(fromChatId) : null;
      const settings = parseRecord(input.value);
      if (settings) {
        resolveChatMetadataSecretPlaceholders(
          settings,
          chat ? parseRecord(chat.metadata) : null,
          parseRecord(await storage.get(TRANSLATOR_DEFAULTS_SETTINGS_KEY)),
        );
        input.value = JSON.stringify(sealChatMetadataSecrets(settings));
      }
      await storage.set(req.params.key, input.value);
      return { value: maskTranslatorDefaults(input.value) };
    }
    await storage.set(req.params.key, input.value);
    return { value: input.value };
  });
}
