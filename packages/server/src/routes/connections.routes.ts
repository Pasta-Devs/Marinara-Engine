import { noteReachable, reachabilityKey, waitingUnreachable } from "../services/connections/reachability.js";
import { avatarImageService } from "../services/avatars/generation/generation-context.js";
import { imageConnectionReferencePictureLimit } from "../services/image/image-generation.js";
import { resolveConnectionHeaderPlaceholders } from "../utils/stored-secrets.js";
import { fetchProviderModels } from "../services/audio/tts-provider.js";
import { resolveAudioConfig, TTS_CONNECTION_UNAVAILABLE } from "../services/audio/tts-settings.js";
import { z } from "zod";
import { partialInput, resolveModelAddress } from "@marinara-engine/shared";
import { migrateGenerativeAudioConnections } from "../services/connections/generative-audio-connection-migration.js";
// Routes: Connections
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  CONNECTION_TEST_RATE_LIMIT,
  STATUS_POLL_RATE_LIMIT,
  UTILITY_SIDECAR_RATE_LIMIT,
} from "../middleware/rate-limit.js";
import { validationDetails } from "../middleware/error-handler.js";
import {
  IMAGE_DEFAULTS_STORAGE_KEY,
  VIDEO_DEFAULTS_STORAGE_KEY,
  connectionImageCaptioningDefaultsSchema,
  connectionBilling,
  connectionModelPinSchema,
  connectionMoveSchema,
  createConnectionSchema,
  MAX_PINNED_MODELS,
  generationParametersSchema,
  hasPlanUsageWindows,
  isLocalAuthProvider,
  isChatProvider,
  supportsSubscriptionUsageWidget,
  modelCost,
  rankModelMoveCandidates,
  updateConnectionAccountSchema,
  chatRequestBaseUrl,
  type AtlasCloudVideoModelSchemaResponse,
  type ClaudeCodeStatus,
} from "@marinara-engine/shared";
import {
  connectionSavesModelList,
  createConnectionsStorage,
  ownModelBaseUrl,
  MODEL_ADDRESS_ORIGIN_ERROR,
} from "../services/storage/connections.storage.js";
import { createConnectionAccountsStorage, requestEndpoint } from "../services/storage/connection-accounts.storage.js";
import { mayUseConnectionAt } from "../services/connections/provider-permission.js";
import { registerModelCatalogRefresher } from "../services/connections/model-catalog.js";
import {
  generativeAudioConnectionError,
  maskConnection,
  nanoGptVideoConnectionError,
  refreshLocalContextSizes,
} from "../services/connections/connection-records.js";
import {
  checkConnectionAccess,
  diagnoseClaudeSubscription,
  testChatMessage,
  testConnection,
  testEmbedding,
  testImageGeneration,
  testVideoGeneration,
} from "../services/connections/connection-tests.js";
import { discoverConnectionModels, probeLocalModelServers } from "../services/connections/model-discovery.js";
import { createModelListService } from "../services/connections/model-lists.js";
import { allowsDefaultChatModel } from "../services/llm/local-context-limit.js";
import { resetMemoryRecallVectorizerCache } from "../services/memory-recall-embedding.js";
import { withLongTermMemoryEmbeddingChange } from "../services/generation/long-term-memory-runtime.js";
import { parameterRefusalService, refusedGenerationParameters } from "../services/llm/parameter-refusals.js";
import { resolveBaseUrl } from "../services/generation/connection-base-url.js";
import {
  drawsWithReferencePictures,
  usableReferenceConnection,
} from "../services/generation/media-connection-fallback.js";
import { videoConnectionTakesReferences } from "../services/sprites/sprite-animated.js";
import { logger } from "../lib/logger.js";
import { extensionFromImageMime, isAllowedImageBuffer } from "../utils/security.js";
import { parseImageUpload } from "../utils/image-sniffing.js";
import { openMediaStore } from "../platform/media-store.js";
import { sendStoredPicture } from "../utils/media-file-security.js";
import { cleanApiKey, decryptConnectionKey } from "../utils/crypto.js";
import { fetchNanoGptSubscriptionUsage } from "../services/nanogpt/subscription-usage.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { fetchClaudePlanUsage } from "../services/llm/providers/claude-subscription/plan-usage.js";
import {
  asPersonAction,
  claudeCodeStatus,
  claudeSignIn,
  retryClaudeCodeDownload,
} from "../services/llm/providers/claude-subscription/installed-cli.js";
import { isAppWindowRequest } from "../middleware/app-window.js";
import { isLoopbackRequest, isProxiedRequest } from "../middleware/ip-allowlist.js";
import { getHostCapabilities } from "../platform/host.js";
import { fetchOpenAIChatGPTPlanUsage } from "../services/llm/openai-chatgpt-usage.js";
import { modelUsage } from "../services/connections/model-stars.js";
import {
  buildAtlasCloudModelSchemaUrl,
  describeAtlasCloudModelLimits,
  fetchAtlasCloudModelSchema,
  listAtlasCloudModelOptionFields,
} from "../services/media/atlas-cloud-video-schema.js";
import { notFound } from "../utils/not-found.js";
import { isRecord } from "../utils/large-json.js";

const connectionImages = openMediaStore("connectionImages");

/** Store an uploaded picture (`{ image: dataUrl }`) of a Model or Connection; returns its served path. */

export async function saveConnectionImage(
  _id: string,
  body: unknown,
): Promise<{ imagePath: string } | { error: string }> {
  const image = (body as { image?: unknown } | null)?.image;
  if (typeof image !== "string" || !image) return { error: "No image data provided" };

  const { buffer, hintedExt } = parseImageUpload(image);
  const imageInfo = isAllowedImageBuffer(buffer, `.${hintedExt}`);
  if (!imageInfo) return { error: "Unsupported or invalid connection image" };

  const ext = extensionFromImageMime(imageInfo.mimeType);
  const filename = `connection-${crypto.randomUUID()}.${ext}`;
  await connectionImages.write(filename, buffer);
  return { imagePath: `/api/connections/images/file/${filename}` };
}

function readDebugMode(body: unknown): boolean {
  return isRecord(body) && body.debugMode === true;
}

/** A key or address typed in the editor but not saved yet, checked like a save; never logged or returned. */
const testDraftSchema = updateConnectionAccountSchema.pick({ apiKey: true, baseUrl: true });
function readTestDraft(body: unknown) {
  if (!isRecord(body)) return {};
  const parsed = testDraftSchema.safeParse({ apiKey: body.apiKey, baseUrl: body.baseUrl });
  if (!parsed.success) return null;
  const draft: { apiKey?: string; baseUrl?: string } = {};
  if (parsed.data.apiKey) draft.apiKey = cleanApiKey(parsed.data.apiKey);
  if (parsed.data.baseUrl !== undefined) draft.baseUrl = parsed.data.baseUrl.trim();
  return draft;
}

const SIGN_IN_REFUSED =
  "Signing in to Claude from Marinara works only in the desktop app, on its own computer. Run `claude login` on the computer that runs Marinara instead.";

/**
 * Claude (Subscription)'s Claude Code: whether there is one to run here, its download, and signing in to Claude from
 * the connection window. Signing in is offered only in the desktop app, to a request the app's own window made: the
 * browser opens on the server's computer, so a press from anywhere else would open a page nobody sees, and neither a
 * person elsewhere nor another program may change the computer's login. Each sign-in route checks this itself.
 */
export function claudeCodeRoutes(
  app: FastifyInstance,
  { status = claudeCodeStatus, retry = retryClaudeCodeDownload, signIn = claudeSignIn } = {},
) {
  // The window's secret is what proves it. The address and proxy checks stay as a second lock.
  const offered = (req: FastifyRequest) =>
    getHostCapabilities().browserSignIn && isAppWindowRequest(req) && isLoopbackRequest(req) && !isProxiedRequest(req);
  const answer = async (req: FastifyRequest): Promise<ClaudeCodeStatus> => {
    const current = await status();
    return offered(req) && current.state !== "unavailable" ? { ...current, signIn: await signIn.status() } : current;
  };

  // The window polls the status once a second while a download or a sign-in runs; the rest are presses that may
  // download Claude Code or start it.
  const polled = { config: { rateLimit: STATUS_POLL_RATE_LIMIT } };
  const pressed = { config: { rateLimit: UTILITY_SIDECAR_RATE_LIMIT } };

  // Whether Claude (Subscription) has a Claude Code to run on this computer, the download's progress, and the login.
  app.get("/claude-code", polled, (req) => answer(req));

  // Try again after a failed download, from the connection editor.
  app.post("/claude-code/download", pressed, async (req) => {
    const current = await status();
    if (current.state === "failed" || current.state === "missing") await retry();
    return answer(req);
  });

  // A person's press: it may download Claude Code first, as a test does. A second press joins the running sign-in.
  app.post("/claude-code/sign-in", pressed, async (req, reply) => {
    if (!offered(req)) return reply.status(403).send({ error: SIGN_IN_REFUSED });
    asPersonAction(() => signIn.start());
    return answer(req);
  });

  app.post("/claude-code/sign-in/cancel", pressed, async (req, reply) => {
    if (!offered(req)) return reply.status(403).send({ error: SIGN_IN_REFUSED });
    signIn.cancel();
    return answer(req);
  });

  app.addHook("onClose", () => signIn.shutdown());
}

const accessCheckSchema = z.object({
  provider: z.string().min(1).max(64),
  baseUrl: z.string().max(2048).optional(),
  apiKey: z.string().max(8192).optional(),
  accountId: z.string().min(1).max(200).optional(),
});

export async function connectionsRoutes(app: FastifyInstance) {
  const storage = createConnectionsStorage(app.db);
  const appSettings = createAppSettingsStorage(app.db);
  const { readPlanActive, withCosts, ensureMoveCatalog, refreshCatalog } = createModelListService(app.db);
  // `getWithKey` is null for a missing Model and for a blocked one; only the first is "not found".
  const unusableConnection = async (id: string, reply: FastifyReply) =>
    (await storage.getById(id))
      ? reply.status(400).send({ error: "This connection is off, under review, or needs an API key." })
      : notFound(reply, "Connection not found");
  const migrateLegacyAudio = async (provider?: string) => {
    if (provider !== "audio") return;
    try {
      await migrateGenerativeAudioConnections(app.db);
    } catch (error) {
      logger.warn(error, "[migration] Connection saved; deferring its optional music and sound-effect split");
    }
  };

  // An image or video connection says whether it sends reference pictures to its model: only the server knows (its
  // service, model, address and workflow decide), and the picture windows ask before they offer a character sheet
  // (#11975). An image connection that names another one for those pictures takes them when that one does, and says
  // which one draws them (#12129).
  app.get("/", async () =>
    Promise.all(
      (await storage.list()).map(async (conn) => {
        if (conn.provider === "video_generation") {
          return { ...conn, takesReferencePictures: videoConnectionTakesReferences(conn) };
        }
        if (conn.provider !== "image_generation") return conn;
        const itself = drawsWithReferencePictures(conn);
        const other = await usableReferenceConnection(storage, conn);
        return {
          ...conn,
          takesReferencePictures: itself || !!other,
          takesReferencePicturesItself: itself,
          referencePicturesDrawnBy: (other?.id as string | undefined) ?? null,
        };
      }),
    ),
  );

  app.post("/refresh-local-context", async () => refreshLocalContextSizes(storage));

  app.get<{ Params: { filename: string } }>("/images/file/:filename", (req, reply) =>
    sendStoredPicture(reply, connectionImages, req.params.filename),
  );

  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const conn = await storage.getById(req.params.id);
    if (!conn) return notFound(reply, "Connection not found");
    return maskConnection(conn);
  });

  /** Settings the Model's service refused for a model (see parameter-refusals.ts), for Advanced parameters to hide. */
  app.get<{ Params: { id: string }; Querystring: { model?: string } }>(
    "/:id/refused-parameters",
    async (req, reply) => {
      const conn = await storage.getById(req.params.id);
      if (!conn) return notFound(reply, "Connection not found");
      const model = (typeof req.query.model === "string" ? req.query.model : (conn.model ?? "")).trim();
      const providerKind = PARAMETER_REFUSAL_PROVIDER_KINDS.has(conn.provider) ? conn.provider : "custom";
      return {
        parameters: refusedGenerationParameters(parameterRefusalService(providerKind, resolveBaseUrl(conn)), model),
      };
    },
  );

  /** How many reference pictures an image connection sends to its model (0: it draws from the prompt alone). */
  app.get<{ Params: { id: string } }>("/:id/reference-pictures", async (req, reply) => {
    const conn = await storage.getWithKey(req.params.id);
    if (!conn) return notFound(reply, "Connection not found");
    if (conn.provider !== "image_generation") return { limit: 0 };
    // The connection it names for reference pictures draws them, so that one's limit counts (#12129).
    const drawing = (await usableReferenceConnection(storage, conn)) ?? conn;
    return { limit: imageConnectionReferencePictureLimit(avatarImageService(drawing)) };
  });

  app.post("/", async (req, reply) => {
    const body = req.body as Record<string, unknown> | null;
    // Chat rows need a usable explicit model ID; container providers and setup placeholders can omit it.
    if (
      body &&
      isChatProvider(body.provider) &&
      Object.hasOwn(body, "model") &&
      (typeof body.model !== "string" || !body.model.trim())
    ) {
      return reply.status(400).send({ error: "A connection record must include a non-empty model ID." });
    }
    const input = createConnectionSchema.parse(req.body);
    const validationError = nanoGptVideoConnectionError(input) || (await generativeAudioConnectionError(input));
    if (validationError) return reply.status(400).send({ error: validationError });
    return withLongTermMemoryEmbeddingChange(app.db, reply, async () => {
      const created = await storage.create(input);
      await migrateLegacyAudio(created?.provider);
      resetMemoryRecallVectorizerCache();
      return maskConnection(created ? await storage.getById(created.id) : null);
    });
  });

  app.patch<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const data = partialInput(createConnectionSchema).parse(req.body);
    const current = await storage.getById(req.params.id);
    if (!current) return notFound(reply, "Connection not found");
    const merged = { ...current, ...data };
    const validationError = nanoGptVideoConnectionError(merged) || (await generativeAudioConnectionError(merged));
    if (validationError) return reply.status(400).send({ error: validationError });
    // A Model's own address on another server than the row's is refused by storage.update (400).
    return withLongTermMemoryEmbeddingChange(app.db, reply, async () => {
      const updated = await storage.update(req.params.id, data);
      await migrateLegacyAudio(updated?.provider);
      resetMemoryRecallVectorizerCache();
      return maskConnection(updated ? await storage.getById(updated.id) : null);
    });
  });

  app.post<{ Params: { id: string } }>("/:id/image", async (req, reply) => {
    const connection = await storage.getById(req.params.id);
    if (!connection) return notFound(reply, "Connection not found");

    const saved = await saveConnectionImage(req.params.id, req.body);
    if ("error" in saved) return reply.status(400).send(saved);

    const updated = await storage.update(req.params.id, { imagePath: saved.imagePath, icon: null });
    if (!updated) return notFound(reply, "Connection not found");
    return maskConnection(updated);
  });

  app.put<{ Params: { id: string } }>("/:id/default-parameters", async (req, reply) => {
    const conn = await storage.getById(req.params.id);
    if (!conn) return notFound(reply, "Connection not found");
    const raw = req.body;
    if (raw !== null && (typeof raw !== "object" || Array.isArray(raw))) {
      return reply.status(400).send({ error: "Body must be a JSON object or null" });
    }
    let params: Record<string, unknown> | null = null;
    if (raw !== null) {
      const parsed = partialInput(generationParametersSchema).safeParse(raw);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid generation parameters",
          issues: [...validationDetails(parsed.error.issues)],
        });
      }
      params = { ...parsed.data };
      const rawRecord = raw as Record<string, unknown>;
      const imageCaptioningDefaults = connectionImageCaptioningDefaultsSchema.safeParse(rawRecord);
      if (!imageCaptioningDefaults.success) {
        return reply.status(400).send({
          error: "Invalid image captioning defaults",
          issues: imageCaptioningDefaults.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        });
      }
      Object.assign(params, imageCaptioningDefaults.data);
      if (Object.prototype.hasOwnProperty.call(rawRecord, IMAGE_DEFAULTS_STORAGE_KEY)) {
        params[IMAGE_DEFAULTS_STORAGE_KEY] = rawRecord[IMAGE_DEFAULTS_STORAGE_KEY];
      }
      if (Object.prototype.hasOwnProperty.call(rawRecord, VIDEO_DEFAULTS_STORAGE_KEY)) {
        params[VIDEO_DEFAULTS_STORAGE_KEY] = rawRecord[VIDEO_DEFAULTS_STORAGE_KEY];
      }
    }
    // Custom headers sent back masked keep their saved values; the storage encrypts them on write.
    if (params) params = resolveConnectionHeaderPlaceholders(params, conn.defaultParameters);
    return withLongTermMemoryEmbeddingChange(app.db, reply, async () => {
      await storage.updateDefaultParameters(req.params.id, params);
      resetMemoryRecallVectorizerCache();
      return { success: true };
    });
  });

  // What uses a Model, so the delete dialog can say what changes.
  app.get<{ Params: { id: string } }>("/:id/usage", async (req, reply) => {
    const row = await storage.getById(req.params.id);
    if (!row) return notFound(reply, "Connection not found");
    return modelUsage(app.db, row);
  });

  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    await withLongTermMemoryEmbeddingChange(app.db, reply, async () => {
      await storage.remove(req.params.id);
      resetMemoryRecallVectorizerCache();
    });
    return reply.status(204).send();
  });

  // Duplicate a connection (copies everything including the encrypted API key)
  app.post<{ Params: { id: string } }>("/:id/duplicate", async (req, reply) => {
    const result = await storage.duplicate(req.params.id);
    if (!result) return notFound(reply, "Connection not found");
    return maskConnection(result);
  });

  app.post<{ Params: { id: string } }>(
    "/:id/test",
    { config: { rateLimit: CONNECTION_TEST_RATE_LIMIT } },
    async (req, reply) => {
      const stored = await storage.getForKeyCheck(req.params.id);
      // A Decision test asks a question, so it is no key check.
      if (!stored || (stored.provider === "decision" && !mayUseConnectionAt(requestEndpoint(stored)))) {
        return unusableConnection(req.params.id, reply);
      }
      const draft = readTestDraft(req.body);
      if (!draft) return reply.status(400).send({ error: "Invalid key or address" });
      const conn = { ...stored, ...draft };
      if (conn.provider === "audio_generation") {
        return reply.status(400).send({
          error: "Test this connection by generating audio in a mode. No chat or model-list test is supported.",
        });
      }
      // A person pressed Test, so a Claude (Subscription) test may download Claude Code first.
      return asPersonAction(() => testConnection(storage, conn, readDebugMode(req.body)));
    },
  );

  // Atlas Cloud: the selected video model's own inputs, for the connection editor
  app.get<{ Querystring: { model?: string } }>("/atlas-cloud/video-model-schema", async (req, reply) => {
    const model = String(req.query.model ?? "").trim();
    if (!model || model.length > 200 || !buildAtlasCloudModelSchemaUrl(model)) {
      return reply.status(400).send({ error: "Enter an Atlas Cloud model ID such as vendor/model/image-to-video" });
    }
    const schema = await fetchAtlasCloudModelSchema(model);
    const response: AtlasCloudVideoModelSchemaResponse = schema
      ? {
          model,
          available: true,
          fields: listAtlasCloudModelOptionFields(schema),
          limits: describeAtlasCloudModelLimits(schema),
        }
      : { model, available: false, fields: [], limits: null };
    return response;
  });

  // Fetch available models from the provider API
  /**
   * Subscription usage for the usage widget.
   *
   * NanoGPT: prefers the connection's management token (`usage:read`, cannot
   * spend balance) and falls back to the inference API key.
   * Claude (Subscription) and OpenAI (ChatGPT): the plan's 5-hour and weekly
   * windows, limited to the ones the connection has switched on.
   */
  app.get<{ Params: { id: string } }>("/:id/subscription-usage", async (req, reply) => {
    const conn = await storage.getById(req.params.id);
    if (!conn) return notFound(reply, "Connection not found");
    if (!supportsSubscriptionUsageWidget(conn.provider)) {
      return reply.status(400).send({
        error:
          "Subscription usage is only available for NanoGPT, Claude (Subscription) and OpenAI (ChatGPT) connections",
      });
    }
    if (conn.profileImportReviewRequired === "true") {
      return reply.status(409).send({ error: "Review and save this imported connection before reading its usage" });
    }

    if (hasPlanUsageWindows(conn.provider)) {
      // An API key moves a Claude (Subscription) connection to API billing, which has no plan windows.
      if (conn.provider === "claude_subscription" && decryptConnectionKey(conn.apiKeyEncrypted ?? "")) {
        return reply
          .status(400)
          .send({ error: "This connection bills through its API key, so Claude plan limits do not apply to it" });
      }
      try {
        const usage = await (conn.provider === "claude_subscription"
          ? fetchClaudePlanUsage()
          : fetchOpenAIChatGPTPlanUsage());
        const hidden = new Set([
          ...(conn.showUsageFiveHour === "false" ? ["five_hour"] : []),
          ...(conn.showUsageWeekly === "false" ? ["seven_day"] : []),
        ]);
        return { ...usage, windows: usage.windows.filter((window) => !hidden.has(window.id)) };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to read plan usage";
        return reply.status(502).send({ error: message });
      }
    }

    try {
      const managementToken = await storage.getManagementToken(req.params.id);
      const apiKey = managementToken ? "" : decryptConnectionKey(conn.apiKeyEncrypted ?? "");
      if (!managementToken && !apiKey) {
        return reply.status(400).send({ error: "Add an API key or management token to read NanoGPT usage" });
      }
      const usage = await fetchNanoGptSubscriptionUsage({ managementToken, apiKey });
      if (!usage) return reply.status(400).send({ error: "No NanoGPT credential available for usage lookup" });
      return usage;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to read NanoGPT usage";
      return reply.status(502).send({ error: message });
    }
  });

  // A chat connection keeps the list it fetched (one copy per Connection), so later looks answer from it without
  // asking the provider again; a background job keeps it fresh. `refresh=true` (the Refresh and Fetch Models
  // buttons) fetches and replaces it. A saved list carries `fetchedAt`.
  app.get<{ Params: { id: string }; Querystring: { refresh?: string; address?: string } }>(
    "/:id/models",
    async (req, reply) => {
      const conn = await storage.getForKeyCheck(req.params.id);
      if (!conn) return unusableConnection(req.params.id, reply);
      // The editor lists the models at an Own address the user is still typing ("/proxy/openai"): live, never saved,
      // and only on the Connection's own server, since the request carries its key.
      if (req.query.address !== undefined && isChatProvider(conn.provider)) {
        const serverAddress = (conn as { connectionBaseUrl?: string | null }).connectionBaseUrl ?? conn.baseUrl;
        // A repeated ?address= arrives as a list: that's no address.
        const resolved =
          typeof req.query.address === "string" ? resolveModelAddress(req.query.address, serverAddress) : null;
        if (!resolved) return reply.status(400).send({ error: MODEL_ADDRESS_ORIGIN_ERROR });
        const atAddress = { ...conn, baseUrl: resolved };
        const discovered = await discoverConnectionModels(atAddress);
        if ("failure" in discovered) return reply.status(discovered.failure.status).send(discovered.failure.body);
        const { builtIn: _builtIn, ...result } = discovered;
        return withCosts(atAddress, result);
      }
      if (conn.provider === "audio_generation") return { models: [] };
      // Voice catalogs are not at `${baseUrl}/models` (ElevenLabs answers 404), so reuse the TTS lookup.
      if (conn.provider === "audio") {
        const cfg = await resolveAudioConfig(appSettings, storage, conn.id);
        if (cfg.connectionUnavailable) return reply.status(409).send({ error: TTS_CONNECTION_UNAVAILABLE });
        if (cfg.source === "elevenlabs") return fetchProviderModels(cfg);
      }
      // A Model with its own address lists that address live; the Connection's saved catalog is another address's.
      const savesList =
        connectionSavesModelList(conn.provider) && !ownModelBaseUrl((await storage.getById(conn.id)) ?? {});
      if (savesList && req.query.refresh !== "true") {
        const saved = await storage.readCatalog(conn);
        if (saved) return withCosts(conn, saved);
      }
      // A server that gave no answer lately is not asked again until its wait is over; Refresh (Retry) asks now.
      const reachKey = reachabilityKey(conn);
      const waiting = req.query.refresh === "true" ? null : waitingUnreachable(reachKey, conn.baseUrl);
      if (waiting) return reply.status(502).send({ error: waiting.error, unreachable: true });
      const discovered = await discoverConnectionModels(conn);
      if ("failure" in discovered) return reply.status(discovered.failure.status).send(discovered.failure.body);
      noteReachable(reachKey);
      const { builtIn, ...result } = discovered;
      if (!savesList || builtIn) return withCosts(conn, result);
      const saved = await storage.saveModelListIfUnchanged(conn, result.models);
      // The provider, address or key changed while the list loaded, so it may belong to the old settings.
      // Don't hand it out as current; the client asks again.
      if (!saved) {
        return reply.status(409).send({ error: "The connection changed while its models were loading." });
      }
      return withCosts(conn, saved);
    },
  );

  app.get("/local-servers", async () => probeLocalModelServers());

  claudeCodeRoutes(app);

  const accounts = createConnectionAccountsStorage(app.db);
  app.post("/check", { config: { rateLimit: CONNECTION_TEST_RATE_LIMIT } }, async (req, reply) => {
    const parsed = accessCheckSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Invalid check" });
    const account = parsed.data.accountId ? await accounts.getById(parsed.data.accountId) : null;
    if (parsed.data.accountId && !account) return notFound(reply, "Connection not found");
    return checkConnectionAccess(parsed.data, account);
  });

  registerModelCatalogRefresher(refreshCatalog);

  // "Move to connection…" to another service: the target catalog models that serve this Model's model, best first.
  // `variant` matches (`:thinking`, `:free`) are never auto-picked. Empty when the target does not offer it; a custom
  // endpoint (`manualModelAllowed`) takes any id. `kind: "same"` needs no model; "mismatch" cannot move.
  app.get<{ Params: { id: string }; Querystring: { accountId?: string } }>(
    "/:id/move-candidates",
    async (req, reply) => {
      const accountId = typeof req.query.accountId === "string" ? req.query.accountId.trim() : "";
      if (!accountId) return reply.status(400).send({ error: "Send the connection to move the model to." });
      const plan = await storage.planMove(req.params.id, accountId);
      if (plan === "not_found") return notFound(reply, "Model not found");
      if (plan === "account_not_found") return notFound(reply, "Connection not found");
      const billing = connectionBilling(plan.account);
      const planActive = await readPlanActive(plan.account.provider, plan.account.id);
      const { catalog, error: catalogError } = await ensureMoveCatalog(plan);
      const candidates =
        plan.kind === "cross"
          ? rankModelMoveCandidates(plan.row.model, catalog?.models ?? []).map(({ model, match, variant }) => {
              const cost = modelCost(model as Parameters<typeof modelCost>[0], billing, planActive);
              return {
                id: model.id,
                name: model.name,
                ...(typeof model.context === "number" ? { context: model.context } : {}),
                ...(cost ? { cost } : {}),
                match,
                variant,
              };
            })
          : [];
      return {
        kind: plan.kind,
        provider: plan.account.provider,
        manualModelAllowed: plan.kind === "cross" && plan.account.provider === "custom",
        catalogFetchedAt: catalog?.fetchedAt ?? null,
        ...(catalogError ? { catalogError } : {}),
        candidates,
      };
    },
  );

  app.post<{ Params: { id: string } }>("/:id/move", async (req, reply) => {
    const parsed = connectionMoveSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Send the connection to move the model to." });
    const plan = await storage.planMove(req.params.id, parsed.data.accountId);
    if (typeof plan !== "string" && parsed.data.model) {
      const { error } = await ensureMoveCatalog(plan);
      if (error) return reply.status(502).send({ error: `Couldn't load that Connection's models: ${error}` });
    }
    const result = await storage.moveToAccount(req.params.id, parsed.data.accountId, parsed.data.model);
    if (result === "not_found") return notFound(reply, "Model not found");
    if (result === "account_not_found") return notFound(reply, "Connection not found");
    if (result === "review") {
      return reply.status(409).send({ error: "Review this imported Model before you move it." });
    }
    if (result === "mismatch") {
      return reply.status(400).send({ error: "This model cannot move to that connection." });
    }
    if (result === "model_required") {
      return reply.status(400).send({ error: "Choose the model this Connection should run." });
    }
    if (result === "model_not_offered") {
      return reply.status(400).send({ error: "That connection does not offer this model." });
    }
    resetMemoryRecallVectorizerCache();
    return maskConnection(result);
  });

  app.post<{ Params: { id: string } }>("/:id/pinned-models", async (req, reply) => {
    const parsed = connectionModelPinSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Send a model ID and whether it is pinned." });
    const result = await storage.setModelPinned(req.params.id, parsed.data.model, parsed.data.pinned);
    if (result === "not_found") return notFound(reply, "Connection not found");
    if (result === "limit") {
      return reply.status(400).send({ error: `You can pin up to ${MAX_PINNED_MODELS} models per connection.` });
    }
    return result;
  });

  app.post<{ Params: { id: string } }>("/:id/test-image", async (req, reply) => {
    const conn = await storage.getWithKey(req.params.id);
    if (!conn) return unusableConnection(req.params.id, reply);
    if (conn.provider !== "image_generation") {
      return reply.status(400).send({ error: "Not an image generation connection" });
    }
    return testImageGeneration(conn, readDebugMode(req.body));
  });

  app.post<{ Params: { id: string } }>("/:id/test-embedding", async (req, reply) => {
    const conn = await storage.getWithKey(req.params.id);
    if (!conn) return unusableConnection(req.params.id, reply);
    return testEmbedding(app.db, storage, conn);
  });

  app.post<{ Params: { id: string } }>("/:id/test-video", async (req, reply) => {
    const conn = await storage.getWithKey(req.params.id);
    if (!conn) return unusableConnection(req.params.id, reply);
    if (conn.provider !== "video_generation") {
      return reply.status(400).send({ error: "Not a video generation connection" });
    }
    return testVideoGeneration(conn, readDebugMode(req.body));
  });

  app.post<{ Params: { id: string } }>("/:id/diagnose-claude-subscription", async (req, reply) => {
    const conn = await storage.getWithKey(req.params.id);
    if (!conn) return unusableConnection(req.params.id, reply);
    if (conn.provider !== "claude_subscription") {
      return reply.status(400).send({ error: "Not a Claude (Subscription) connection" });
    }
    if (!conn.model) {
      return reply.status(400).send({ error: "No model configured. Pick a model first." });
    }
    return asPersonAction(() => diagnoseClaudeSubscription(conn));
  });

  app.post<{ Params: { id: string } }>(
    "/:id/test-message",
    { config: { rateLimit: CONNECTION_TEST_RATE_LIMIT } },
    async (req, reply) => {
      // Cancel in the editor closes the request: stop the model call with it. Listen from the start, so a Cancel during
      // the setup below is not missed. A close after the reply was sent changes nothing, so the listener can stay.
      const cancelled = new AbortController();
      reply.raw.once("close", () => {
        if (!reply.raw.writableEnded) cancelled.abort();
      });
      // A response already closed before the listener was added never sends close again. Only the response side tells:
      // the request stream is destroyed as soon as its body has been read.
      if (reply.raw.destroyed && !reply.raw.writableEnded) cancelled.abort();
      const conn = await storage.getWithKey(req.params.id);
      if (!conn) return unusableConnection(req.params.id, reply);

      if (
        conn.provider === "image_generation" ||
        conn.provider === "video_generation" ||
        conn.provider === "audio_generation"
      ) {
        return reply.status(400).send({ error: "This provider does not support chat test messages." });
      }

      if (!conn.model && !allowsDefaultChatModel(conn)) {
        return reply.status(400).send({ error: "No model configured. Set a model first." });
      }

      const { PROVIDERS } = await import("@marinara-engine/shared");
      const providerDef = PROVIDERS[conn.provider as keyof typeof PROVIDERS];
      const baseUrl = chatRequestBaseUrl(conn.provider, conn.baseUrl || providerDef?.defaultBaseUrl || "");

      // Local subscription/session providers manage their own endpoint, so skip
      // the baseUrl precondition. Every HTTP provider still requires one.
      if (!baseUrl && !isLocalAuthProvider(conn.provider)) {
        return reply.status(400).send({ error: "No base URL configured" });
      }
      if (cancelled.signal.aborted) return reply;
      return asPersonAction(() => testChatMessage(conn, baseUrl, readDebugMode(req.body), cancelled.signal));
    },
  );
}

/** Providers sent through OpenAIProvider under their own kind (provider-registry.ts); any other text provider is custom. */
const PARAMETER_REFUSAL_PROVIDER_KINDS = new Set([
  "openai",
  "openrouter",
  "nanogpt",
  "xai",
  "mistral",
  "arli",
  "zai",
  "deepseek",
  "cohere",
]);
