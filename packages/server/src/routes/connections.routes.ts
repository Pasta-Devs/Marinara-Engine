import { resolveDecisionConnection, type DecisionConnectionRow } from "../services/decision/decision-connection.js";
import {
  decryptCustomHeaders,
  maskConnectionHeaderSecrets,
  resolveConnectionHeaderPlaceholders,
} from "../utils/stored-secrets.js";
import {
  fetchProviderModels,
  openAiVoiceUrl,
  resolveAudioConfig,
  TTS_CONNECTION_UNAVAILABLE,
  ttsCatalogHeaders,
} from "./tts.routes.js";
import { z } from "zod";
import { partialInput, PROVIDERS } from "@marinara-engine/shared";
import { migrateGenerativeAudioConnections } from "../services/connections/generative-audio-connection-migration.js";
import { validateSunoMusicCallback } from "../services/audio/generative-audio-providers.js";
import { askNoulQuestions } from "../services/decision/system-one.client.js";
import { connectionChatTarget, probeDecisionSlot } from "../services/decision/sidecar-decision.backend.js";
import {
  BUNDLED_CLAUDE_CODE_VERSION,
  claudeCodeExecutableOption,
  readClaudeCodeModelCatalog,
  resolveClaudeCodeInstall,
} from "../services/llm/providers/claude-subscription/installed-cli.js";
// Routes: Connections
import type { FastifyInstance, FastifyReply } from "fastify";
import { CONNECTION_TEST_RATE_LIMIT } from "../middleware/rate-limit.js";
import { validationDetails } from "../middleware/error-handler.js";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import {
  APP_VERSION,
  ATLAS_CLOUD_IMAGE_MODELS,
  ATLAS_CLOUD_VIDEO_MODELS,
  CODEX_IMAGE_MODEL,
  ZAI_IMAGE_MODELS,
  FAL_IMAGE_MODELS,
  IMAGE_DEFAULTS_STORAGE_KEY,
  MODEL_LISTS,
  VIDEO_DEFAULTS_STORAGE_KEY,
  connectionImageCaptioningDefaultsSchema,
  connectionBilling,
  connectionModelPinSchema,
  connectionMoveSchema,
  createConnectionSchema,
  MAX_PINNED_MODELS,
  createDefaultVideoGenerationProfile,
  decisionTestTimeoutMs,
  generationParametersSchema,
  type GenerationParameterKey,
  type ModelParameterCapabilities,
  inferImageSource,
  inferVideoSource,
  hasPlanUsageWindows,
  isLocalAuthProvider,
  isChatProvider,
  resolveModelAddress,
  isGeminiArgonOrCarbonModel,
  isGeminiHydrogenOrNeonModel,
  isMistralAdjustableReasoningModel,
  isMistralGlm53Model,
  isOpenAIGpt6Model,
  BUILTIN_EMBEDDING_CONNECTION_ID,
  LOCAL_SIDECAR_CONNECTION_ID,
  localAuthProviderBaseUrl,
  supportsSubscriptionUsageWidget,
  modelCost,
  normalizeCustomRequestHeaders,
  OUTSIDE_READS_SETTINGS_KEY,
  rankModelMoveCandidates,
  mayRefreshConnectionMaxContext,
  normalizeVideoGenerationProfile,
  updateConnectionAccountSchema,
  speaksOpenAIChat,
  chatRequestBaseUrl,
  isTagPromptImageService,
  type AtlasCloudVideoModelSchemaResponse,
  type ConnectionTestAuthErrorCode,
  proxyErrorFromReply,
} from "@marinara-engine/shared";
import {
  connectionSavesModelList,
  createConnectionsStorage,
  ownModelBaseUrl,
  MODEL_ADDRESS_ORIGIN_ERROR,
  withoutSavedModels,
} from "../services/storage/connections.storage.js";
import { accountBlocksRows, createConnectionAccountsStorage } from "../services/storage/connection-accounts.storage.js";
import {
  readCatalogModelMetadata,
  registerModelCatalogRefresher,
  type CatalogModelMetadata,
} from "../services/connections/model-catalog.js";
import { withCatalogPrices } from "../services/connections/price-catalog.js";
import { cachedLinkApiGroup } from "../services/connections/balance.js";
import {
  allowsDefaultChatModel,
  canRefreshLocalContext,
  fetchLocalContextLimit,
} from "../services/llm/local-context-limit.js";
import {
  resetMemoryRecallVectorizerCache,
  resolveConnectionTestEmbeddingSource,
} from "../services/memory-recall-embedding.js";
import { withLongTermMemoryEmbeddingChange } from "../services/generation/long-term-memory-runtime.js";
import { createLLMProvider } from "../services/llm/provider-registry.js";
import { parameterRefusalService, refusedGenerationParameters } from "../services/llm/parameter-refusals.js";
import { resolveBaseUrl } from "../services/generation/connection-base-url.js";
import { resolveStoredChatOptions, resolveStoredMaxTokens } from "../services/generation/generation-parameters.js";
import { describeEmptyModelResponse, sentOutputBudget } from "../services/generation/empty-response-reason.js";
import { isGlm53MandatoryReasoningModel } from "../services/llm/providers/glm-request-compat.js";
import { fetchOpenAIChatGPTModels, getOpenAIChatGPTAuth } from "../services/llm/openai-chatgpt-auth.js";
import { fetchGrokCliModels } from "../services/llm/providers/grok-subscription.provider.js";
import { stopIfClaudeCodeExposesMcp } from "../services/llm/providers/claude-subscription.provider.js";
import {
  buildGoogleVertexModelUrl,
  googleAuthHeadersForVertex,
  normalizeGoogleGenerativeLanguageBaseUrl,
} from "../services/llm/providers/google.provider.js";
import {
  resolveConnectionImageDefaults,
  resolveConnectionImageQuality,
} from "../services/image/image-generation-defaults.js";
import {
  imageConnectionReferencePictureLimit,
  resolveLocalBackendHeaders,
} from "../services/image/image-generation.js";
import { avatarImageService } from "../services/avatars/generation/generation-context.js";
import { buildVeniceApiUrl, normalizeVeniceImageModels } from "../services/image/venice-image.js";
import { buildFalImageUrl } from "../services/image/fal-image.js";
import { buildSpicyApiUrl, normalizeSpicyApiImageModels } from "../services/image/spicyapi-image.js";
import { isImageLocalUrlsEnabled, isProviderLocalUrlsEnabled } from "../config/runtime-config.js";
import { logger, logDebugOverride } from "../lib/logger.js";
import {
  extensionFromImageMime,
  isAllowedImageBuffer,
  normalizeLoopbackUrl,
  requestHeadersWithDefaultUserAgent,
  resolveInside,
  safeFetch,
} from "../utils/security.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { dataPath } from "../platform/data-layout.js";
import { decryptApiKey } from "../utils/crypto.js";
import {
  fetchNanoGptSubscriptionUsage,
  readNanoGptModelSubscriptionMetadata,
  cachedPlanActive,
  readNanoGptPlan,
  withNanoGptPlan,
} from "../services/nanogpt/subscription-usage.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { fetchClaudePlanUsage } from "../services/llm/providers/claude-subscription/plan-usage.js";
import { fetchOpenAIChatGPTPlanUsage } from "../services/llm/openai-chatgpt-usage.js";
import { modelUsage } from "../services/connections/model-stars.js";
import {
  buildAtlasCloudModelSchemaUrl,
  buildAtlasCloudTestReferenceImage,
  describeAtlasCloudModelLimits,
  fetchAtlasCloudModelSchema,
  listAtlasCloudModelOptionFields,
} from "../services/media/atlas-cloud-video-schema.js";
import { fetchAtlasCloudModels } from "../services/media/atlas-cloud.js";
import {
  buildNanoGptVideoUrl,
  fetchNanoGptVideoModels,
  normalizeVideoService,
} from "../services/video/video-generation.js";
import { notFound } from "../utils/not-found.js";
import { isRecord, parseJsonRecord } from "../utils/large-json.js";
import {
  noteReachable,
  noteUnreachable,
  reachabilityKey,
  connectionFailureMessage,
  unreachableReasonOf,
  waitingUnreachable,
} from "../services/connections/reachability.js";

const CONNECTION_TEST_ERROR_PREVIEW_CHARS = 2000;
const CONNECTION_IMAGES_DIR = dataPath(DATA_DIR, "connectionImages");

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
  await mkdir(CONNECTION_IMAGES_DIR, { recursive: true });
  const filename = `connection-${crypto.randomUUID()}.${ext}`;
  const filepath = resolveInside(CONNECTION_IMAGES_DIR, filename);
  await writeFile(filepath, buffer);
  return { imagePath: `/api/connections/images/file/${filename}` };
}
const SWARMUI_CONTROL_REQUEST_TIMEOUT_MS = 15_000;
const DEFAULT_COMFYUI_VIDEO_BASE_URL = "http://127.0.0.1:8188";
const DEFAULT_SWARMUI_VIDEO_BASE_URL = "http://127.0.0.1:7801";
const DEFAULT_GEMINI_OMNI_VIDEO_MODEL = "gemini-omni-flash-preview";
const DEFAULT_GEMINI_OMNI_VIDEO_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_GOOGLE_VEO_VIDEO_MODEL = "veo-3.1-generate-preview";
const DEFAULT_GOOGLE_VEO_VIDEO_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_XAI_VIDEO_MODEL = "grok-imagine-video-1.5";
const DEFAULT_XAI_VIDEO_BASE_URL = "https://api.x.ai/v1";
const DEFAULT_OPENROUTER_VIDEO_MODEL = "google/veo-3.1";
const DEFAULT_OPENROUTER_VIDEO_BASE_URL = "https://openrouter.ai/api/v1";
const DEFAULT_NANOGPT_VIDEO_BASE_URL = "https://nano-gpt.com/api";
const DEFAULT_ATLAS_CLOUD_VIDEO_MODEL = "google/veo3.1/text-to-video";
const DEFAULT_ATLAS_CLOUD_VIDEO_BASE_URL = "https://api.atlascloud.ai/api/v1";
const DEFAULT_SEEDANCE_VIDEO_MODEL = "seedance-2-0";
const DEFAULT_SEEDANCE_VIDEO_BASE_URL = "https://api.seedance2.ai";

async function generativeAudioConnectionError(connection: {
  provider: string;
  audioGenerationSource?: string | null;
  audioGenerationCallbackUrl?: string | null;
  audioMusic?: boolean | string;
}): Promise<string | null> {
  if (
    connection.provider !== "audio_generation" ||
    connection.audioGenerationSource !== "sunoapi" ||
    (connection.audioMusic !== true && connection.audioMusic !== "true")
  )
    return null;
  try {
    await validateSunoMusicCallback(connection.audioGenerationCallbackUrl);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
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
  if (parsed.data.apiKey) draft.apiKey = parsed.data.apiKey.trim();
  if (parsed.data.baseUrl !== undefined) draft.baseUrl = parsed.data.baseUrl.trim();
  return draft;
}

function connectionTestAuthError(status: number): ConnectionTestAuthErrorCode | undefined {
  return status === 401 || status === 403 ? "AUTH_REJECTED" : undefined;
}

function trimProviderError(value: string, maxLen = CONNECTION_TEST_ERROR_PREVIEW_CHARS): string {
  return value.trim().replace(/\s+/g, " ").slice(0, maxLen);
}

function providerJsonMessage(json: unknown): string | null {
  if (!isRecord(json)) return null;

  const nestedError = json.error;
  const message =
    (isRecord(nestedError) && typeof nestedError.message === "string" && nestedError.message) ||
    (typeof nestedError === "string" && nestedError) ||
    (typeof json.message === "string" && json.message) ||
    (typeof json.detail === "string" && json.detail) ||
    null;

  if (!message) return null;

  const markers = [
    typeof json.type === "string" ? `type: ${json.type}` : null,
    typeof json.code === "string" && json.code !== json.type ? `code: ${json.code}` : null,
  ].filter(Boolean);

  return markers.length > 0 ? `${message} (${markers.join(", ")})` : message;
}

function formatProviderErrorBody(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return "No response body";

  if (/<(?:!doctype|html)\b/i.test(trimmed)) {
    const titleMatch = trimmed.match(/<title[^>]*>(.*?)<\/title>/i);
    if (titleMatch?.[1]) return trimProviderError(titleMatch[1]);
    return trimProviderError(trimmed.replace(/<[^>]+>/g, " "));
  }

  try {
    const json = JSON.parse(trimmed) as unknown;
    const message = providerJsonMessage(json);
    if (message) return trimProviderError(message);
  } catch {
    // Raw text response; fall through to preview.
  }

  return trimProviderError(trimmed);
}

function isOpenAICompatibleProvider(provider: string): boolean {
  return ["openai", "openrouter", "nanogpt", "xai", "mistral", "custom", "cohere", "arli", "zai", "deepseek"].includes(
    provider,
  );
}

function usesResponsesEndpointForTestMessage(provider: string, model: string): boolean {
  if (!isOpenAICompatibleProvider(provider) || provider === "custom") return false;
  const normalized = model.toLowerCase();
  return (
    (isOpenAIGpt6Model(normalized) && provider !== "openrouter") ||
    normalized.startsWith("gpt-5.6") ||
    normalized.startsWith("gpt-5.5") ||
    normalized.startsWith("gpt-5.4") ||
    normalized.startsWith("codex-") ||
    normalized.endsWith("-codex") ||
    normalized.endsWith("-codex-max") ||
    normalized.endsWith("-codex-mini")
  );
}

function describeTestMessageTarget(provider: string, baseUrl: string, model: string): string {
  if (provider === "claude_subscription") return "Claude Agent SDK";
  if (provider === "openai_chatgpt") return "local ChatGPT session";
  if (provider === "grok_subscription") return "local Grok CLI session";
  if (!baseUrl) return "(no base URL)";
  if (provider === "google_vertex") return buildGoogleVertexModelUrl(baseUrl, model, "generateContent");
  if (isOpenAICompatibleProvider(provider)) {
    return `${baseUrl}${usesResponsesEndpointForTestMessage(provider, model) ? "/responses" : "/chat/completions"}`;
  }
  if (provider === "anthropic") return `${baseUrl}/messages`;
  return baseUrl;
}

function resolveImageGenerationSource(conn: Record<string, unknown>, baseUrl: string): string {
  const explicitSource = typeof conn.imageGenerationSource === "string" ? conn.imageGenerationSource : "";
  // Older connections identify their backend only through imageService.
  const serviceHint = typeof conn.imageService === "string" ? conn.imageService : "";
  const model = typeof conn.model === "string" ? conn.model : "";
  return inferImageSource(explicitSource || serviceHint || model, baseUrl);
}

function resolveVideoGenerationSource(conn: Record<string, unknown>, baseUrl: string): string {
  const explicitSource = typeof conn.videoGenerationSource === "string" ? conn.videoGenerationSource : "";
  // Older connections identify their backend only through videoService.
  const serviceHint = typeof conn.videoService === "string" ? conn.videoService : "";
  const model = typeof conn.model === "string" ? conn.model : "";
  return inferVideoSource(explicitSource || serviceHint || model, baseUrl);
}

function nanoGptVideoConnectionError(conn: Record<string, unknown>): string | null {
  if (conn.provider !== "video_generation") return null;
  const baseUrl =
    typeof conn.baseUrl === "string" && conn.baseUrl.trim() ? conn.baseUrl : DEFAULT_NANOGPT_VIDEO_BASE_URL;
  if (resolveVideoGenerationSource(conn, baseUrl) !== "nanogpt") return null;
  try {
    buildNanoGptVideoUrl(baseUrl, "generate-video");
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Invalid NanoGPT video endpoint";
  }
}

// Returns the model-name options a ComfyUI loader node exposes through
// object_info, or null when the response does not carry that node's schema —
// a valid empty list and missing metadata must stay distinguishable so the
// route can keep its 502 contract for malformed checkpoint responses.
export function parseComfyLoaderModelNames(info: unknown, nodeName: string, inputName: string): string[] | null {
  if (!isRecord(info)) return null;
  const node = info[nodeName];
  if (!isRecord(node) || !isRecord(node.input) || !isRecord(node.input.required)) return null;
  const input = node.input.required[inputName];
  if (!Array.isArray(input)) return null;
  const options = input[0];
  if (!Array.isArray(options)) return null;
  return options.filter((option): option is string => typeof option === "string");
}

export interface ComfyUiLoaderModelsResult {
  ok: boolean;
  status: number;
  names: string[] | null;
}

/**
 * Read one ComfyUI loader node's model list through object_info, with the
 * connection's auth/custom headers. HTTP statuses never throw; a non-JSON
 * answer reads as missing metadata instead of a JSON SyntaxError.
 */
export async function fetchComfyUiLoaderModelNames(
  baseUrl: string,
  nodeName: string,
  inputName: string,
  extraHeaders: Record<string, string>,
  policy: ReturnType<typeof localUrlPolicyForProvider>,
): Promise<ComfyUiLoaderModelsResult> {
  const res = await safeFetch(`${baseUrl.replace(/\/+$/, "")}/object_info/${nodeName}`, {
    headers: extraHeaders,
    policy,
    maxResponseBytes: 5 * 1024 * 1024,
    decodeCompressedResponse: true,
  });
  if (!res.ok) return { ok: false, status: res.status, names: null };
  let info: unknown;
  try {
    info = await res.json();
  } catch {
    return { ok: true, status: res.status, names: null };
  }
  return { ok: true, status: res.status, names: parseComfyLoaderModelNames(info, nodeName, inputName) };
}

/** Atlas Cloud's live catalog, or the curated starter list when the catalog cannot be read. */
async function listAtlasCloudModels(
  baseUrl: string,
  kind: "image" | "video",
  starterModels: ReadonlyArray<{ id: string; name: string }>,
): Promise<Array<{ id: string; name: string }>> {
  try {
    const models = await fetchAtlasCloudModels(baseUrl, kind);
    if (models.length > 0) return models;
  } catch (error) {
    logger.warn(error, "[atlas-cloud] could not read the %s model catalog; using the starter list", kind);
  }
  return starterModels.map((model) => ({ id: model.id, name: model.name }));
}

function localUrlPolicyForProvider(provider: string, imageSource: string) {
  const isLocalImageBackend =
    provider === "image_generation" &&
    (imageSource === "comfyui" || imageSource === "swarmui" || imageSource === "automatic1111");
  const isImage = provider === "image_generation";
  const isVideo = provider === "video_generation";
  const isLocalVideoBackend = isVideo && (imageSource === "comfyui" || imageSource === "swarmui");
  return {
    allowLocal: isVideo
      ? isLocalVideoBackend
      : isLocalImageBackend || (isImage && isImageLocalUrlsEnabled())
        ? true
        : isProviderLocalUrlsEnabled(),
    allowLoopback: true,
    allowMdns:
      isLocalVideoBackend ||
      (!isVideo && (provider !== "image_generation" || isLocalImageBackend || isImageLocalUrlsEnabled())),
    allowedProtocols: ["https:", "http:"],
    flagName: isImage ? "IMAGE_LOCAL_URLS_ENABLED" : "PROVIDER_LOCAL_URLS_ENABLED",
  };
}

function swarmUiHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = apiKey.trim();
  if (token) headers.Cookie = `swarm_token=${encodeURIComponent(token)}`;
  return headers;
}

export async function postSwarmUiJson(
  baseUrl: string,
  apiKey: string,
  route: string,
  body: Record<string, unknown>,
  extraHeaders: Record<string, string> = {},
) {
  const response = await safeFetch(`${baseUrl.replace(/\/+$/, "")}/API/${route}`, {
    method: "POST",
    headers: { ...extraHeaders, ...swarmUiHeaders(apiKey) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(SWARMUI_CONTROL_REQUEST_TIMEOUT_MS),
    policy: localUrlPolicyForProvider("image_generation", "swarmui"),
    maxResponseBytes: 5 * 1024 * 1024,
    decodeCompressedResponse: true,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`SwarmUI returned ${response.status}: ${formatProviderErrorBody(text)}`);
  }
  let result: unknown;
  try {
    result = JSON.parse(text) as unknown;
  } catch {
    throw new Error("SwarmUI returned invalid JSON");
  }
  if (isRecord(result) && (typeof result.error === "string" || typeof result.error_id === "string")) {
    const message =
      typeof result.error === "string"
        ? result.error
        : typeof result.error_id === "string"
          ? result.error_id
          : "Unknown error";
    throw new Error(`SwarmUI API error: ${trimProviderError(message)}`);
  }
  return result;
}

async function createSwarmUiSession(
  baseUrl: string,
  apiKey: string,
  extraHeaders: Record<string, string> = {},
): Promise<string> {
  const result = await postSwarmUiJson(baseUrl, apiKey, "GetNewSession", {}, extraHeaders);
  const sessionId = isRecord(result) && typeof result.session_id === "string" ? result.session_id.trim() : "";
  if (!sessionId) throw new Error("SwarmUI did not return a session_id");
  return sessionId;
}

export function buildGoogleModelsPageUrl(baseUrl: string, modelsEndpoint: string, pageToken = ""): string {
  return `${baseUrl}${modelsEndpoint}?pageSize=1000` + (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");
}

export function buildConnectionTestCatalogUrl(
  baseUrl: string,
  provider: string,
  modelsEndpoint = "/models",
  audioSource?: string | null,
): string {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");
  if (provider === "audio" && (audioSource || "elevenlabs") === "elevenlabs") {
    return `${normalizedBaseUrl.replace(/\/v\d+$/, "")}/v1/models`;
  }
  // An OpenAI-compatible voice address may be the whole `/audio/speech` endpoint (#10193).
  if (provider === "audio" && audioSource === "openai") return openAiVoiceUrl(normalizedBaseUrl, modelsEndpoint);
  return `${normalizedBaseUrl}${modelsEndpoint}`;
}

/** These catalogs are public, so `/models` accepts any key; the key is checked on an endpoint that needs it. */
export function buildKeyCheck(provider: string, baseUrl: string): { url: string; method: string } | null {
  const base = baseUrl.replace(/\/+$/, "");
  if (provider === "openrouter") return { url: `${base}/key`, method: "GET" };
  if (provider === "nanogpt") return { url: `${new URL(base).origin}/api/check-balance`, method: "POST" };
  return null;
}

/** The headers a provider expects with its key: Test and the live access check send the same ones. */
async function providerKeyHeaders(providerId: string, apiKey: string): Promise<Record<string, string>> {
  const provider = PROVIDERS[providerId as keyof typeof PROVIDERS];
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": `MarinaraEngine/${APP_VERSION}`,
  };
  if (provider?.usesAuthHeader) headers["Authorization"] = `Bearer ${apiKey}`;
  if (provider?.apiKeyHeader) headers[provider.apiKeyHeader] = apiKey;
  if (providerId === "google_vertex") Object.assign(headers, await googleAuthHeadersForVertex(apiKey));
  if (providerId === "anthropic") headers["anthropic-version"] = "2023-06-01";
  return headers;
}

/** Providers the live access check skips: they sign in another way or have no model list to ask. */
const UNCHECKED_ACCESS_PROVIDERS = new Set([
  "audio",
  "audio_generation",
  "image_generation",
  "video_generation",
  "decision",
  "claude_subscription",
  "openai_chatgpt",
  "grok_subscription",
]);

const accessCheckSchema = z.object({
  provider: z.string().min(1).max(64),
  baseUrl: z.string().max(2048).optional(),
  apiKey: z.string().max(8192).optional(),
  accountId: z.string().min(1).max(200).optional(),
});

function normalizeConnectionTestBaseUrl(baseUrl: string, provider: string): string {
  if (provider === "google") return normalizeGoogleGenerativeLanguageBaseUrl(baseUrl);
  if (provider !== "image_generation") return chatRequestBaseUrl(provider, baseUrl);
  try {
    return normalizeLoopbackUrl(baseUrl).replace(/\/+$/, "");
  } catch {
    return baseUrl;
  }
}

function getStoredVideoDefaults(raw: unknown) {
  const root = parseJsonRecord(raw);
  return normalizeVideoGenerationProfile(root[VIDEO_DEFAULTS_STORAGE_KEY]).profile;
}

/** Auth + custom headers for a user-run local backend, read from the stored connection row. */
export function localBackendDiscoveryHeaders(conn: {
  apiKey?: string | null;
  provider?: string | null;
  defaultParameters?: string | Record<string, unknown> | null;
}): Record<string, string> {
  // Read the stored profile directly instead of resolving the defaults service:
  // service inference needs baseUrl/model hints that a proxied connection may not
  // carry, and a null service would drop the headers along with the profile.
  // Callers already limited this to ComfyUI/SwarmUI/AUTOMATIC1111 connections.
  // A row switched between image and video can keep the other kind's profile,
  // so the provider picks which one applies.
  const root = parseJsonRecord(conn.defaultParameters);
  const rawProfile =
    conn.provider === "video_generation" ? root[VIDEO_DEFAULTS_STORAGE_KEY] : root[IMAGE_DEFAULTS_STORAGE_KEY];
  const customHeaders = normalizeCustomRequestHeaders(
    isRecord(rawProfile) ? decryptCustomHeaders(rawProfile.customHeaders as Record<string, string>) : undefined,
  );
  return resolveLocalBackendHeaders(conn.apiKey || "", customHeaders);
}

function parseImageUpload(image: string): { buffer: Buffer; hintedExt: string } {
  let base64 = image;
  let hintedExt = "png";
  if (base64.startsWith("data:")) {
    const match = base64.match(/^data:image\/([\w.+-]+);base64,/i);
    if (match?.[1]) {
      hintedExt = match[1].replace("+xml", "");
      base64 = base64.slice(base64.indexOf(",") + 1);
    }
  }
  return { buffer: Buffer.from(base64, "base64"), hintedExt };
}

function getSafeConnectionImagePath(filename: string): string | null {
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) return null;
  try {
    return resolveInside(CONNECTION_IMAGES_DIR, filename);
  } catch {
    return null;
  }
}

function buildStabilityUrl(baseUrl: string, targetPath: string): string {
  try {
    const url = new URL(baseUrl);
    const parts = url.pathname.split("/").filter(Boolean);
    const versionIndex = parts.findIndex((part) => part === "v1" || part === "v2beta");
    const prefix = versionIndex >= 0 ? parts.slice(0, versionIndex) : parts;
    url.pathname = `/${[...prefix, ...targetPath.split("/").filter(Boolean)].join("/")}`;
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return `${baseUrl.replace(/\/+$/, "")}/${targetPath.replace(/^\/+/, "")}`;
  }
}

function buildHordeUrl(baseUrl: string, targetPath: string): string {
  try {
    const url = new URL(baseUrl);
    const parts = url.pathname.split("/").filter(Boolean);
    const versionIndex = parts.findIndex((part, index) => part === "api" && parts[index + 1] === "v2");
    const prefix = versionIndex >= 0 ? parts.slice(0, versionIndex + 2) : [...parts, "api", "v2"];
    url.pathname = `/${[...prefix, ...targetPath.split("/").filter(Boolean)].join("/")}`;
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return `${baseUrl.replace(/\/+$/, "")}/api/v2/${targetPath.replace(/^\/+/, "")}`;
  }
}

function hordeHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    apikey: apiKey.trim() || "0000000000",
    "Client-Agent": "Marinara-Engine",
  };
}

function isStabilityV1Base(baseUrl: string): boolean {
  try {
    const parts = new URL(baseUrl).pathname.split("/").filter(Boolean);
    return parts.includes("v1") && !parts.includes("v2beta");
  } catch {
    return /\/v1(?:\/|$)/i.test(baseUrl) && !/\/v2beta(?:\/|$)/i.test(baseUrl);
  }
}

function knownStabilityImageModels() {
  return MODEL_LISTS.image_generation
    .filter((model) => {
      const id = model.id.toLowerCase();
      return id.startsWith("sd3") || id.startsWith("stable-image");
    })
    .map((model) => ({ id: model.id, name: model.name }));
}

function knownNovelAiImageModels() {
  return MODEL_LISTS.image_generation
    .filter((model) => model.id.startsWith("nai-"))
    .map((model) => ({ id: model.id, name: model.name }));
}

export async function connectionsRoutes(app: FastifyInstance) {
  const storage = createConnectionsStorage(app.db);
  const appSettings = createAppSettingsStorage(app.db);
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
  const maskConnection = <T extends { apiKeyEncrypted?: unknown; managementTokenEncrypted?: unknown } | null>(
    conn: T,
  ): T =>
    conn
      ? ({
          ...withoutSavedModels(conn),
          apiKeyEncrypted: conn.apiKeyEncrypted ? "••••••••" : "",
          managementTokenEncrypted: conn.managementTokenEncrypted ? "••••••••" : "",
          ...("defaultParameters" in conn
            ? {
                defaultParameters: maskConnectionHeaderSecrets(
                  (conn as { defaultParameters?: unknown }).defaultParameters,
                ),
              }
            : {}),
        } as unknown as T)
      : conn;

  app.get("/", async () => {
    return storage.list();
  });

  app.post("/refresh-local-context", async () => {
    const candidates = (await storage.list()).filter(
      (row) => row.provider !== "decision" && canRefreshLocalContext(row),
    );
    const updated: string[] = [];
    // Each connection makes seven bounded metadata probes (one per engine); keep only three connections active at once.
    for (let index = 0; index < candidates.length; index += 3) {
      await Promise.all(
        candidates.slice(index, index + 3).map(async (candidate) => {
          const connection = await storage.getWithKey(candidate.id);
          if (!connection) return;
          // A context size the user set is never replaced (nor an unrecorded one that is not a fallback).
          if (!mayRefreshConnectionMaxContext(connection.maxContext, connection.maxContextSource)) return;
          const maxContext = await fetchLocalContextLimit(connection);
          // The same value still gets recorded as the server's, so the UI stops calling it assumed.
          if (maxContext === null) return;
          if (maxContext === connection.maxContext && connection.maxContextSource === "server") return;
          if (await storage.updateContextIfUnchanged(connection, maxContext)) {
            updated.push(connection.id);
          }
        }),
      );
    }
    return { updated };
  });

  app.get<{ Params: { filename: string } }>("/images/file/:filename", async (req, reply) => {
    const filepath = getSafeConnectionImagePath(req.params.filename);
    if (!filepath || !existsSync(filepath)) return notFound(reply, "Image not found");

    const buffer = await readFile(filepath);
    const imageInfo = isAllowedImageBuffer(buffer, extname(filepath));
    if (!imageInfo) return notFound(reply, "Image not found");

    return reply
      .header("Content-Type", imageInfo.mimeType)
      .header("Cache-Control", "public, max-age=31536000, immutable")
      .send(buffer);
  });

  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const conn = await storage.getById(req.params.id);
    if (!conn) return notFound(reply, "Connection not found");
    // Mask key in response
    return maskConnection(conn);
  });

  /** Settings the Model's service refused for a model (see parameter-refusals.ts), for Advanced Parameters to hide. */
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
    return { limit: imageConnectionReferencePictureLimit(avatarImageService(conn)) };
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

  // Save default generation parameters for a connection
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

  // Test connection (sends a tiny ping to the API)
  app.post<{ Params: { id: string } }>(
    "/:id/test",
    { config: { rateLimit: CONNECTION_TEST_RATE_LIMIT } },
    async (req, reply) => {
      const stored = await storage.getWithKey(req.params.id);
      if (!stored) return unusableConnection(req.params.id, reply);
      const draft = readTestDraft(req.body);
      if (!draft) return reply.status(400).send({ error: "Invalid key or address" });
      const conn = { ...stored, ...draft };
      if (conn.provider === "audio_generation") {
        return reply.status(400).send({
          error: "Test this connection by generating audio in a mode. No chat or model-list test is supported.",
        });
      }

      const requestDebug = readDebugMode(req.body);
      const debugLog = (message: string, ...args: any[]) => logDebugOverride(requestDebug, message, ...args);
      const start = Date.now();
      try {
        if (conn.provider === "decision") {
          const resolved = await resolveDecisionConnection(conn, (id) => storage.getWithKey(id));
          if (!resolved.connection)
            return {
              success: false,
              message: resolved.error,
              errorCode: resolved.error,
              latencyMs: Date.now() - start,
              modelName: null,
            };
          // Waits past the connection's own limit so a slow answer comes back with its
          // real time. The client compares that time with `timeLimitMs`, the limit chats use.
          const timeLimitMs = resolved.connection.timeoutMs;
          const testTimeoutMs = decisionTestTimeoutMs(timeLimitMs ?? 0);
          if (resolved.connection.protocol === "chat_logprobs") {
            // The same probe as a local model's Test, so it also reports whether the
            // server returned log-probabilities and whether the model had to think.
            const probe = await probeDecisionSlot(
              connectionChatTarget(conn.id, conn.name, { ...resolved.connection, timeoutMs: testTimeoutMs }),
            );
            return {
              success: probe.probability !== null,
              message: probe.error ?? "Decision model answered.",
              errorCode:
                probe.probability === null
                  ? probe.error === "http_401" || probe.error === "http_403"
                    ? "AUTH_REJECTED"
                    : (probe.error ?? "no_answer")
                  : undefined,
              decisionProbability: probe.probability ?? undefined,
              latencyMs: probe.latencyMs,
              timeLimitMs,
              testTimeoutMs,
              logprobs: probe.logprobs,
              answersDirectly: probe.answersDirectly,
              modelName: resolved.connection.model,
            };
          }
          const result = await askNoulQuestions({
            connection: resolved.connection,
            state: { recent_messages: [{ role: "user", name: "User", content: "The door is open." }] },
            questions: [{ id: "test", instructions: "The door is open." }],
            timeoutMs: testTimeoutMs,
            debugMode: requestDebug,
          });
          const probability = result.answers.get("test");
          return {
            success: probability !== undefined,
            message: result.error ?? "Decision model answered.",
            errorCode: result.error === "http_401" || result.error === "http_403" ? "AUTH_REJECTED" : result.error,
            decisionProbability: probability,
            latencyMs: result.latencyMs,
            timeLimitMs,
            testTimeoutMs,
            modelName: resolved.connection.model,
          };
        }
        if (conn.provider === "claude_subscription") {
          if (!conn.model) {
            return {
              success: false,
              message: "No model configured. Set a Claude subscription model first.",
              latencyMs: Date.now() - start,
              modelName: null,
            };
          }
          const provider = createLLMProvider(
            conn.provider,
            "",
            conn.apiKey,
            conn.maxContext,
            conn.openrouterProvider,
            conn.maxTokensOverride,
            conn.claudeFastMode === "true",
            conn.treatAsLocalEndpoint === "true",
            conn.defaultParameters,
            conn.id,
          );
          let responseText = "";
          for await (const chunk of provider.chat([{ role: "user", content: "Reply with OK." }], {
            model: conn.model,
            maxTokens: 32,
            stream: false,
          })) {
            responseText += chunk;
          }
          return {
            success: true,
            message: `Claude Agent SDK completed a real request: ${responseText.trim().slice(0, 120) || "OK"}`,
            latencyMs: Date.now() - start,
            modelName: conn.model,
          };
        }

        if (conn.provider === "openai_chatgpt") {
          const auth = await getOpenAIChatGPTAuth();
          const detail = auth.planType ? ` (${auth.planType})` : "";
          return {
            success: true,
            message: `ChatGPT login found via Codex auth${detail}. Requests will use the local ChatGPT session.`,
            latencyMs: Date.now() - start,
            modelName: conn.model,
          };
        }

        if (conn.provider === "grok_subscription") {
          const provider = createLLMProvider(
            conn.provider,
            // Grok CLI subscription auth is local-only: the CLI reads the
            // cached `grok login` session, so API key/base URL are intentionally
            // unused here and in normal generation.
            "",
            "",
            conn.maxContext,
            conn.openrouterProvider,
            conn.maxTokensOverride,
            conn.claudeFastMode === "true",
            conn.treatAsLocalEndpoint === "true",
            conn.defaultParameters,
            conn.id,
          );
          let responseText = "";
          for await (const chunk of provider.chat([{ role: "user", content: "Reply with OK." }], {
            model: conn.model ?? "",
            maxTokens: 32,
            stream: false,
          })) {
            responseText += chunk;
          }
          return {
            success: true,
            message: `Grok CLI completed a real request: ${responseText.trim().slice(0, 120) || "OK"}`,
            latencyMs: Date.now() - start,
            modelName: conn.model || "Grok CLI default",
          };
        }

        // Simple models list fetch to verify the key works
        const provider = PROVIDERS[conn.provider as keyof typeof PROVIDERS];
        let baseUrl = conn.baseUrl || provider?.defaultBaseUrl || "";

        if (!baseUrl) {
          return {
            success: false,
            message: "No base URL configured for this provider",
            latencyMs: 0,
            modelName: null,
          };
        }
        const headers = await providerKeyHeaders(conn.provider, conn.apiKey);

        const imageSource =
          conn.provider === "image_generation" ? resolveImageGenerationSource(conn as any, baseUrl) : "";
        if (conn.provider === "video_generation") {
          return {
            success: true,
            message: "Video generation connection configured. Use Test Video to verify MP4 generation.",
            latencyMs: Date.now() - start,
            modelName: conn.model,
          };
        }
        baseUrl = normalizeConnectionTestBaseUrl(baseUrl, conn.provider);
        // image_generation has no standard modelsEndpoint — use provider-specific checks
        let testUrl: string;
        if (conn.provider === "image_generation" && imageSource === "novelai") {
          return {
            success: true,
            message: "NovelAI connection configured. Use 'Test Image' to verify generation works.",
            latencyMs: Date.now() - start,
            modelName: conn.model,
          };
        } else if (conn.provider === "image_generation" && imageSource === "zai") {
          return {
            success: true,
            message: "Z.AI connection configured. Use 'Test Image' to verify generation works.",
            latencyMs: Date.now() - start,
            modelName: conn.model,
          };
        } else if (conn.provider === "image_generation" && imageSource === "fal") {
          if (!conn.apiKey?.trim()) throw new Error("fal.ai requires an API key");
          buildFalImageUrl(baseUrl, conn.model);
          return {
            success: true,
            message:
              "fal.ai connection configured. Use Test Image to verify your key and generate an image using credits.",
            latencyMs: Date.now() - start,
            modelName: conn.model,
          };
        } else if (conn.provider === "image_generation" && imageSource === "codex_chatgpt") {
          // Only reads the local login, so checking never uses the ChatGPT image allowance.
          const auth = await getOpenAIChatGPTAuth();
          const detail = auth.planType ? ` (${auth.planType})` : "";
          return {
            success: true,
            message: `ChatGPT login found via Codex auth${detail}. Use Test Image to generate one image with your ChatGPT plan.`,
            latencyMs: Date.now() - start,
            modelName: conn.model,
          };
        } else if (conn.provider === "image_generation" && imageSource === "horde") {
          // Horde: heartbeat is the lightweight health endpoint for the public API.
          testUrl = buildHordeUrl(baseUrl, "status/heartbeat");
        } else if (conn.provider === "image_generation" && imageSource === "spicyapi") {
          // Listing image models checks the key without starting a paid task.
          testUrl = buildSpicyApiUrl(baseUrl, "models", { modality: "image" });
        } else if (conn.provider === "image_generation" && imageSource === "stability") {
          // Stability's generation endpoints live under v2beta, but account/key checks are v1.
          testUrl = buildStabilityUrl(baseUrl, "v1/user/account");
        } else if (conn.provider === "image_generation" && imageSource === "comfyui") {
          // ComfyUI: ping the system stats endpoint
          testUrl = `${baseUrl}/system_stats`;
        } else if (conn.provider === "image_generation" && imageSource === "swarmui") {
          const extraHeaders = localBackendDiscoveryHeaders(conn);
          await createSwarmUiSession(baseUrl, conn.apiKey || "", extraHeaders);
          return {
            success: true,
            message: "Connection successful",
            latencyMs: Date.now() - start,
            modelName: conn.model,
          };
        } else if (conn.provider === "image_generation" && imageSource === "automatic1111") {
          // AUTOMATIC1111 / SD Web UI: ping the internal ping endpoint
          testUrl = `${baseUrl}/sdapi/v1/options`;
        } else if (conn.provider === "image_generation" && imageSource === "runpod_comfyui") {
          // RunPod: use Test Image to verify — no cheap endpoint test available
          return {
            success: true,
            message: "RunPod endpoint configured. Use 'Test Image' to verify generation works.",
            latencyMs: Date.now() - start,
            modelName: conn.model,
          };
        } else if (conn.provider === "google_vertex") {
          testUrl = buildGoogleVertexModelUrl(baseUrl, conn.model, "models");
        } else {
          testUrl = buildConnectionTestCatalogUrl(
            baseUrl,
            conn.provider,
            provider?.modelsEndpoint || "/models",
            conn.audioSource,
          );
        }

        const testHeaders =
          conn.provider === "image_generation" && imageSource === "horde"
            ? hordeHeaders(conn.apiKey)
            : conn.provider === "audio"
              ? ttsCatalogHeaders(conn.audioSource ?? "elevenlabs", conn.apiKey)
              : conn.provider === "image_generation" &&
                  (imageSource === "comfyui" || imageSource === "swarmui" || imageSource === "automatic1111")
                ? { ...headers, ...localBackendDiscoveryHeaders(conn) }
                : headers;
        debugLog("[connections/test] provider=%s model=%s catalogUrl=%s", conn.provider, conn.model ?? "", testUrl);
        const keyCheck = buildKeyCheck(conn.provider, baseUrl);
        const res = await safeFetch(keyCheck?.url ?? testUrl, {
          method: keyCheck?.method,
          headers: requestHeadersWithDefaultUserAgent(
            keyCheck ? { ...testHeaders, "x-api-key": conn.apiKey ?? "" } : testHeaders,
          ),
          policy: localUrlPolicyForProvider(conn.provider, imageSource),
          maxResponseBytes: 2 * 1024 * 1024,
          decodeCompressedResponse: true,
        });
        const latencyMs = Date.now() - start;

        if (res.ok) {
          return { success: true, message: "Connection successful", latencyMs, modelName: conn.model };
        } else {
          const body = await res.text();
          const detail = formatProviderErrorBody(body);
          debugLog(
            "[connections/test] provider=%s catalogUrl=%s returned %d: %s",
            conn.provider,
            testUrl,
            res.status,
            detail,
          );
          return {
            success: false,
            message: `API returned ${res.status}: ${detail}`,
            errorCode: connectionTestAuthError(res.status),
            latencyMs,
            modelName: null,
          };
        }
      } catch (err) {
        debugLog(
          "[connections/test] provider=%s failed: %s",
          conn.provider,
          err instanceof Error ? err.message : "Unknown error",
        );
        return {
          success: false,
          message: `Connection failed: ${err instanceof Error ? err.message : "Unknown error"}`,
          // Provider SDK errors carry the HTTP status; transport and local errors do not.
          errorCode: isRecord(err) && typeof err.status === "number" ? connectionTestAuthError(err.status) : undefined,
          latencyMs: Date.now() - start,
          modelName: null,
        };
      }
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
      if (conn.provider === "claude_subscription" && decryptApiKey(conn.apiKeyEncrypted ?? "")) {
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
      const apiKey = managementToken ? "" : decryptApiKey(conn.apiKeyEncrypted ?? "");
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

  /**
   * Ask the provider for its model list. Returns the list, or the reply once an error has been sent.
   * `builtIn` marks a list answered without asking the provider, which is never saved.
   */
  const discoverConnectionModels = async (
    conn: NonNullable<Awaited<ReturnType<typeof storage.getWithKey>>>,
    reply: FastifyReply,
  ): Promise<{ models: Array<{ id: string; name: string }>; loras?: unknown[]; builtIn?: true } | FastifyReply> => {
    // A decision Model under a chat service's Connection picks from that service's list.
    const decisionVendor = (conn as { account?: DecisionConnectionRow["account"] }).account?.provider;
    if (conn.provider === "decision" && !speaksOpenAIChat(decisionVendor)) {
      // Jev is only the default of the System One sources; a chat server needs the
      // model name the user entered.
      const model = conn.model || (conn.decisionSource === "openai_compatible" ? "" : "jev-latest");
      return { models: model ? [{ id: model, name: model }] : [], builtIn: true };
    }
    try {
      // Claude (Subscription) has no remote /models endpoint. Use the catalog
      // Claude Code caches for the signed-in account; it already leaves out
      // models the account or the Claude Code in use can't run, so the curated
      // list is only the fallback before a catalog exists. A connection with an
      // API key bills that key, so the subscription catalog does not apply.
      if (conn.provider === "claude_subscription") {
        const { MODEL_LISTS } = await import("@marinara-engine/shared");
        // Without a known Claude Code version, models can't be checked against it.
        const cliVersion = conn.apiKey
          ? null
          : ((await resolveClaudeCodeInstall())?.version ?? BUNDLED_CLAUDE_CODE_VERSION);
        const catalog = cliVersion ? await readClaudeCodeModelCatalog(cliVersion) : [];
        const models = catalog.length
          ? catalog
          : MODEL_LISTS.claude_subscription.map((m) => ({ id: m.id, name: m.name }));
        return { models, builtIn: true };
      }

      if (conn.provider === "openai_chatgpt") {
        try {
          const models = await fetchOpenAIChatGPTModels();
          if (models.length > 0) return { models };
        } catch {
          // Fall through to the curated list so the selector remains usable
          // before the host has run `codex login`. It is not saved, so a later
          // look at the list asks Codex again.
        }
        return { models: MODEL_LISTS.openai_chatgpt.map((m) => ({ id: m.id, name: m.name })), builtIn: true };
      }

      if (conn.provider === "grok_subscription") {
        const models = await fetchGrokCliModels();
        return { models };
      }

      const videoSource =
        conn.provider === "video_generation" ? resolveVideoGenerationSource(conn as any, conn.baseUrl || "") : "";
      if (conn.provider === "video_generation") {
        if (videoSource === "atlas") {
          return {
            models: await listAtlasCloudModels(
              conn.baseUrl || DEFAULT_ATLAS_CLOUD_VIDEO_BASE_URL,
              "video",
              ATLAS_CLOUD_VIDEO_MODELS,
            ),
          };
        }
        if (videoSource === "nanogpt") {
          const models = await fetchNanoGptVideoModels(
            conn.baseUrl || DEFAULT_NANOGPT_VIDEO_BASE_URL,
            conn.apiKey || "",
          );
          return { models };
        }
        if (videoSource === "openai_video") {
          return { models: await listOpenAiCompatibleVideoModels(conn.baseUrl || "", conn.apiKey || "") };
        }
        if (videoSource !== "comfyui" && videoSource !== "swarmui") {
          const models = MODEL_LISTS.video_generation.map((m) => ({ id: m.id, name: m.name }));
          return { models };
        }
      }

      // NovelAI serves no model list, and the image provider has no default base URL to ask one from.
      if (
        conn.provider === "image_generation" &&
        resolveImageGenerationSource(conn as any, conn.baseUrl || "") === "novelai"
      ) {
        return { models: knownNovelAiImageModels(), builtIn: true };
      }

      const { PROVIDERS } = await import("@marinara-engine/shared");
      const provider = PROVIDERS[(decisionVendor ?? conn.provider) as keyof typeof PROVIDERS];
      let baseUrl = conn.baseUrl || provider?.defaultBaseUrl || "";

      if (!baseUrl) {
        return reply.status(400).send({ error: "No base URL configured" });
      }

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "User-Agent": `MarinaraEngine/${APP_VERSION}`,
      };
      if (provider?.usesAuthHeader) {
        headers["Authorization"] = `Bearer ${conn.apiKey}`;
      }
      if (provider?.apiKeyHeader) {
        headers[provider.apiKeyHeader] = conn.apiKey;
      }
      if (conn.provider === "google_vertex") {
        Object.assign(headers, await googleAuthHeadersForVertex(conn.apiKey));
      }

      // Anthropic requires version header for models endpoint
      if (conn.provider === "anthropic") {
        headers["anthropic-version"] = "2023-06-01";
      }

      // Special handling for local image gen services
      const imageSource =
        conn.provider === "image_generation" ? resolveImageGenerationSource(conn as any, baseUrl) : "";
      const mediaSource = imageSource || videoSource;
      if (conn.provider === "image_generation" && imageSource === "atlas") {
        // `baseUrl` may have fallen back to the generic image provider default; the catalog lives on Atlas Cloud.
        return {
          models: await listAtlasCloudModels(
            conn.baseUrl || DEFAULT_ATLAS_CLOUD_VIDEO_BASE_URL,
            "image",
            ATLAS_CLOUD_IMAGE_MODELS,
          ),
        };
      }
      if (conn.provider === "image_generation" && imageSource === "zai") {
        return { models: ZAI_IMAGE_MODELS.map((model) => ({ id: model.id, name: model.name })) };
      }
      if (conn.provider === "image_generation" && imageSource === "fal") {
        return { models: FAL_IMAGE_MODELS.map((model) => ({ id: model.id, name: model.name })) };
      }
      if (conn.provider === "image_generation" && imageSource === "codex_chatgpt") {
        return { models: [{ id: CODEX_IMAGE_MODEL, name: "GPT Image 2" }] };
      }
      baseUrl = normalizeConnectionTestBaseUrl(baseUrl, decisionVendor ?? conn.provider);
      const lowerBase = baseUrl.toLowerCase();
      const sanitizeProviderBody = (body: string): string => {
        if (body.includes("<html") || body.includes("<!DOCTYPE")) {
          const hint =
            conn.provider === "image_generation"
              ? "Check the Base URL for this image service."
              : "Check the Base URL for this connection.";
          return `Provider returned an HTML page instead of JSON. ${hint}`;
        }
        return body.slice(0, 300);
      };

      // Stability AI: v2beta has task-specific generation endpoints, not /models.
      // Validate the key via v1 account, then either fetch legacy v1 engines or return the curated v2beta list.
      if (conn.provider === "image_generation" && imageSource === "stability") {
        const accountRes = await safeFetch(buildStabilityUrl(baseUrl, "v1/user/account"), {
          headers,
          policy: localUrlPolicyForProvider(conn.provider, imageSource),
          maxResponseBytes: 2 * 1024 * 1024,
          decodeCompressedResponse: true,
        });
        if (!accountRes.ok) {
          const body = await accountRes.text();
          return reply.status(502).send({
            error: `Stability AI returned ${accountRes.status}: ${sanitizeProviderBody(body)}`,
          });
        }

        if (isStabilityV1Base(baseUrl)) {
          const res = await safeFetch(buildStabilityUrl(baseUrl, "v1/engines/list"), {
            headers,
            policy: localUrlPolicyForProvider(conn.provider, imageSource),
            maxResponseBytes: 5 * 1024 * 1024,
            decodeCompressedResponse: true,
          });
          if (!res.ok) {
            const body = await res.text();
            return reply.status(502).send({
              error: `Stability AI returned ${res.status}: ${sanitizeProviderBody(body)}`,
            });
          }

          const text = await res.text();
          let json: unknown;
          try {
            json = JSON.parse(text);
          } catch {
            return reply.status(502).send({
              error: `Failed to fetch models: ${sanitizeProviderBody(text)}`,
            });
          }

          const engines = Array.isArray(json)
            ? json
            : Array.isArray((json as { engines?: unknown }).engines)
              ? (json as { engines: unknown[] }).engines
              : [];
          const models = engines
            .map((engine) => {
              if (!engine || typeof engine !== "object") return null;
              const record = engine as { id?: string; name?: string; description?: string };
              const id = record.id ?? "";
              return id ? { id, name: record.name ?? record.description ?? id } : null;
            })
            .filter((model): model is { id: string; name: string } => Boolean(model));
          return { models: models.length ? models : knownStabilityImageModels() };
        }

        return { models: knownStabilityImageModels() };
      }

      if ((conn.provider === "image_generation" || conn.provider === "video_generation") && mediaSource === "swarmui") {
        const extraHeaders = localBackendDiscoveryHeaders(conn);
        const sessionId = await createSwarmUiSession(baseUrl, conn.apiKey || "", extraHeaders);
        const result = await postSwarmUiJson(
          baseUrl,
          conn.apiKey || "",
          "ListT2IParams",
          { session_id: sessionId },
          extraHeaders,
        );
        const modelGroups = isRecord(result) && isRecord(result.models) ? result.models : {};
        const modelNames = Array.isArray(modelGroups["Stable-Diffusion"])
          ? modelGroups["Stable-Diffusion"].filter((model): model is string => typeof model === "string")
          : [];
        const loraNames = Array.isArray(modelGroups.LoRA)
          ? modelGroups.LoRA.filter((model): model is string => typeof model === "string")
          : [];
        return {
          models: modelNames.map((name) => ({ id: name, name })),
          loras: loraNames.map((name) => ({ id: name, name })),
        };
      }

      // ComfyUI: fetch checkpoints and diffusion models from object_info
      if ((conn.provider === "image_generation" || conn.provider === "video_generation") && mediaSource === "comfyui") {
        const extraHeaders = localBackendDiscoveryHeaders(conn);
        const policy = localUrlPolicyForProvider(conn.provider, mediaSource);
        const checkpoints = await fetchComfyUiLoaderModelNames(
          baseUrl,
          "CheckpointLoaderSimple",
          "ckpt_name",
          extraHeaders,
          policy,
        );
        if (!checkpoints.names) {
          return reply.status(502).send({
            error: checkpoints.ok
              ? "ComfyUI did not return checkpoint model metadata"
              : `ComfyUI returned ${checkpoints.status}`,
          });
        }
        // Models in ComfyUI's diffusion_models folder (e.g. Anima, zImage) load
        // through UNETLoader, not CheckpointLoaderSimple. Listing failures here
        // must not hide the checkpoints on ComfyUI builds without that node.
        const diffusionModels = await fetchComfyUiLoaderModelNames(
          baseUrl,
          "UNETLoader",
          "unet_name",
          extraHeaders,
          policy,
        ).catch(() => ({
          status: 0,
          names: null,
        }));
        const loraModels = await fetchComfyUiLoaderModelNames(
          baseUrl,
          "LoraLoader",
          "lora_name",
          extraHeaders,
          policy,
        ).catch(() => ({
          status: 0,
          names: null,
        }));
        const names = [...new Set([...checkpoints.names, ...(diffusionModels.names ?? [])])];
        const loras = [...new Set(loraModels.names ?? [])];
        return {
          models: names.map((name: string) => ({ id: name, name })),
          loras: loras.map((name: string) => ({ id: name, name })),
        };
      }

      // Arli AI lists its image checkpoints at the host root, not under the /v1 chat API its base URL points at
      // (the documented /v1/models/image-models answers 404). Caption models are not image generators.
      if (conn.provider === "image_generation" && imageSource === "arli") {
        const res = await safeFetch(`${new URL(baseUrl).origin}/sdapi/v1/sd-models`, {
          headers: { ...headers, Authorization: `Bearer ${conn.apiKey}` },
          policy: localUrlPolicyForProvider(conn.provider, imageSource),
          maxResponseBytes: 5 * 1024 * 1024,
          decodeCompressedResponse: true,
        });
        if (!res.ok) {
          return reply.status(502).send({
            error: `Arli AI returned ${res.status}: ${sanitizeProviderBody(await res.text())}`,
          });
        }
        const arliModels = (await res.json()) as Array<{ title?: string; model_name?: string; modelType?: string }>;
        return {
          models: arliModels
            .filter((m) => m.modelType !== "caption")
            .map((m) => ({ id: m.model_name ?? m.title ?? "", name: m.title ?? m.model_name ?? "" }))
            .filter((m) => m.id),
        };
      }

      // AUTOMATIC1111 / SD Web UI: fetch models from /sdapi/v1/sd-models
      if (conn.provider === "image_generation" && imageSource === "automatic1111") {
        const res = await safeFetch(`${baseUrl}/sdapi/v1/sd-models`, {
          headers: localBackendDiscoveryHeaders(conn),
          policy: localUrlPolicyForProvider(conn.provider, imageSource),
          maxResponseBytes: 5 * 1024 * 1024,
          decodeCompressedResponse: true,
        });
        if (!res.ok) {
          return reply.status(502).send({ error: `SD Web UI returned ${res.status}` });
        }
        const sdModels = (await res.json()) as Array<{ title?: string; model_name?: string }>;
        return {
          models: sdModels
            .map((m) => ({ id: m.title ?? m.model_name ?? "", name: m.title ?? m.model_name ?? "" }))
            .filter((m) => m.id),
        };
      }

      if (conn.provider === "image_generation" && lowerBase.includes("nano-gpt.com")) {
        const res = await safeFetch(`${baseUrl}/image-models`, {
          headers,
          policy: {
            allowLocal: isProviderLocalUrlsEnabled(),
            allowLoopback: true,
            allowMdns: true,
            allowedProtocols: ["https:", "http:"],
            flagName: "PROVIDER_LOCAL_URLS_ENABLED",
          },
          maxResponseBytes: 5 * 1024 * 1024,
          decodeCompressedResponse: true,
        });
        if (!res.ok) {
          const body = await res.text();
          return reply.status(502).send({ error: `Provider returned ${res.status}: ${sanitizeProviderBody(body)}` });
        }
        const text = await res.text();
        let json: Record<string, unknown>;
        try {
          json = JSON.parse(text) as Record<string, unknown>;
        } catch {
          return reply.status(502).send({
            error: `Failed to fetch models: ${sanitizeProviderBody(text)}`,
          });
        }
        const data = (json.data ?? []) as Array<{ id?: string; name?: string }>;
        return {
          models: data.map((m) => ({ id: m.id ?? "", name: m.name ?? m.id ?? "" })).filter((m) => m.id),
        };
      }

      if (conn.provider === "image_generation" && imageSource === "openrouter") {
        const modelsUrl = `${baseUrl}/models?output_modalities=image`;
        const res = await safeFetch(modelsUrl, {
          headers,
          policy: localUrlPolicyForProvider(conn.provider, imageSource),
          maxResponseBytes: 5 * 1024 * 1024,
          decodeCompressedResponse: true,
        });
        if (!res.ok) {
          const body = await res.text();
          return reply.status(502).send({
            error: `OpenRouter returned ${res.status}: ${sanitizeProviderBody(body)}`,
          });
        }
        const text = await res.text();
        let json: Record<string, unknown>;
        try {
          json = JSON.parse(text) as Record<string, unknown>;
        } catch {
          return reply.status(502).send({
            error: `Failed to fetch models: ${sanitizeProviderBody(text)}`,
          });
        }
        return { models: normalizeModelsResponse("openrouter", json) };
      }

      if (conn.provider === "image_generation" && imageSource === "spicyapi") {
        const res = await safeFetch(buildSpicyApiUrl(baseUrl, "models", { modality: "image" }), {
          headers,
          policy: localUrlPolicyForProvider(conn.provider, imageSource),
          maxResponseBytes: 5 * 1024 * 1024,
          decodeCompressedResponse: true,
        });
        const text = await res.text();
        if (!res.ok) {
          return reply.status(502).send({ error: `SpicyAPI returned ${res.status}: ${sanitizeProviderBody(text)}` });
        }
        try {
          return { models: normalizeSpicyApiImageModels(JSON.parse(text)) };
        } catch {
          return reply.status(502).send({ error: `Failed to fetch models: ${sanitizeProviderBody(text)}` });
        }
      }

      if (conn.provider === "image_generation" && imageSource === "venice") {
        const res = await safeFetch(buildVeniceApiUrl(baseUrl, "models"), {
          headers,
          policy: localUrlPolicyForProvider(conn.provider, imageSource),
          maxResponseBytes: 5 * 1024 * 1024,
          decodeCompressedResponse: true,
        });
        if (!res.ok) {
          const body = await res.text();
          return reply.status(502).send({
            error: `Venice returned ${res.status}: ${sanitizeProviderBody(body)}`,
          });
        }
        const text = await res.text();
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          return reply.status(502).send({
            error: `Failed to fetch models: ${sanitizeProviderBody(text)}`,
          });
        }
        return { models: normalizeVeniceImageModels(json) };
      }

      if (conn.provider === "image_generation" && imageSource === "horde") {
        const res = await safeFetch(`${buildHordeUrl(baseUrl, "status/models")}?type=image`, {
          headers: hordeHeaders(conn.apiKey),
          policy: localUrlPolicyForProvider(conn.provider, imageSource),
          maxResponseBytes: 5 * 1024 * 1024,
          decodeCompressedResponse: true,
        });
        if (!res.ok) {
          const body = await res.text();
          return reply.status(502).send({
            error: `Horde returned ${res.status}: ${sanitizeProviderBody(body)}`,
          });
        }
        const text = await res.text();
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          return reply.status(502).send({
            error: `Failed to fetch models: ${sanitizeProviderBody(text)}`,
          });
        }
        const models = (Array.isArray(json) ? json : [])
          .map((model) => {
            if (!model || typeof model !== "object") return null;
            const record = model as { name?: string; id?: string };
            const id = record.name ?? record.id ?? "";
            return id ? { id, name: id } : null;
          })
          .filter((model): model is { id: string; name: string } => Boolean(model));
        return { models };
      }

      // Google's ListModels endpoint is paginated (small default page size),
      // so a single request silently drops most of the catalog. Follow
      // nextPageToken until the list is complete.
      if (conn.provider === "google") {
        const collected: unknown[] = [];
        let pageToken = "";
        for (let page = 0; page < 20; page++) {
          const pageUrl = buildGoogleModelsPageUrl(baseUrl, provider?.modelsEndpoint ?? "/models", pageToken);
          const pageRes = await safeFetch(pageUrl, {
            headers,
            policy: {
              allowLocal: isProviderLocalUrlsEnabled(),
              allowLoopback: true,
              allowMdns: true,
              allowedProtocols: ["https:", "http:"],
              flagName: "PROVIDER_LOCAL_URLS_ENABLED",
            },
            maxResponseBytes: 5 * 1024 * 1024,
            decodeCompressedResponse: true,
          });
          if (!pageRes.ok) {
            const body = await pageRes.text();
            return reply.status(502).send({
              error: `Provider returned ${pageRes.status}: ${sanitizeProviderBody(body)}`,
            });
          }
          const pageText = await pageRes.text();
          let pageJson: { models?: unknown[]; nextPageToken?: string };
          try {
            pageJson = JSON.parse(pageText) as { models?: unknown[]; nextPageToken?: string };
          } catch {
            return reply.status(502).send({
              error: `Failed to fetch models: ${sanitizeProviderBody(pageText)}`,
            });
          }
          if (Array.isArray(pageJson.models)) collected.push(...pageJson.models);
          pageToken = typeof pageJson.nextPageToken === "string" ? pageJson.nextPageToken : "";
          if (!pageToken) break;
        }
        if (pageToken) {
          // Never report a silently truncated catalog as success.
          return reply.status(502).send({
            error: "Google returned more model pages than expected; refusing to show a truncated list.",
          });
        }
        return { models: normalizeModelsResponse("google", { models: collected }) };
      }

      const modelsUrl =
        conn.provider === "google_vertex"
          ? buildGoogleVertexModelUrl(baseUrl, conn.model, "models")
          : buildConnectionTestCatalogUrl(
              baseUrl,
              conn.provider,
              provider?.modelsEndpoint || "/models",
              conn.audioSource,
            );

      const res = await safeFetch(modelsUrl, {
        headers: requestHeadersWithDefaultUserAgent(headers),
        policy: {
          allowLocal: isProviderLocalUrlsEnabled(),
          allowLoopback: true,
          allowMdns: true,
          allowedProtocols: ["https:", "http:"],
          flagName: "PROVIDER_LOCAL_URLS_ENABLED",
        },
        maxResponseBytes: 5 * 1024 * 1024,
        decodeCompressedResponse: true,
      });
      if (!res.ok) {
        const body = await res.text();
        return reply.status(res.status === 401 || res.status === 403 ? res.status : 502).send({
          error: `Provider returned ${res.status}: ${sanitizeProviderBody(body)}`,
        });
      }

      const text = await res.text();
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return reply.status(502).send({
          error: `Failed to fetch models: ${sanitizeProviderBody(text)}`,
        });
      }

      // Normalize across providers
      const models = normalizeModelsResponse(conn.provider, json);
      return { models };
    } catch (err) {
      // Node's fetch hides socket/DNS failures in Error.cause. Keep the code
      // visible without exposing provider headers, credentials or response bodies.
      const cause = err instanceof Error ? err.cause : undefined;
      const code = isRecord(cause) && typeof cause.code === "string" ? cause.code : undefined;
      const detail = err instanceof Error ? err.message : "Unknown error";
      const error = `Failed to fetch models: ${detail}${code && /^[A-Z0-9_]+$/.test(code) ? ` (${code})` : ""}. The connection is made from the Marinara server; check that the provider is reachable there.`;
      // A saved Connection that gets no answer is marked unreachable (the Connections page says so) and only its
      // first failure in a row is a warning; repeats until it answers again go to debug, not a log line each time.
      const key = conn.id && !detail.startsWith("Refused to fetch") ? reachabilityKey(conn) : null;
      const first = key ? noteUnreachable(key, unreachableReasonOf(err), error, conn.baseUrl).first : true;
      if (conn.id && first) logger.warn(err, "Model discovery failed for connection %s", conn.id);
      else logger.debug(err, "Model discovery failed");
      const blocked = detail.startsWith("Refused to fetch");
      const rawFlagName = blocked && err instanceof Error ? (err as { flagName?: unknown }).flagName : undefined;
      const blockedFlag = typeof rawFlagName === "string" ? rawFlagName : undefined;
      return reply.status(502).send({
        error,
        // Nothing answered: the live check reads this instead of guessing from the text.
        // A policy refusal ("Refused to fetch ...") never left the server, so it is not "no answer".
        ...(blocked ? { blocked: true, ...(blockedFlag ? { blockedFlag } : {}) } : { unreachable: true }),
      });
    }
  };

  /**
   * Each model gets its cost badge (left out when unknown), and the list the Connection's billing word. A proxy's
   * `nanogpt/<id>` models take NanoGPT's plan facts, and models without a price one from the price catalog, once
   * the user allowed outside reads.
   */
  /** Whether a direct NanoGPT account has an active plan; null when unknown (other provider, no key, failed read). */
  const readPlanActive = (provider: string, accountId?: string | null): Promise<boolean | null> => {
    if (provider !== "nanogpt" || !accountId) return Promise.resolve(null);
    return cachedPlanActive(accountId, async () => {
      try {
        const row = await storage.getById(accountId);
        const usage = await fetchNanoGptSubscriptionUsage({
          managementToken: await storage.getManagementToken(accountId),
          apiKey: row?.apiKeyEncrypted ? decryptApiKey(row.apiKeyEncrypted) : "",
          timeoutMs: 3_000,
        });
        return usage ? usage.active : null;
      } catch {
        return null;
      }
    });
  };

  const withCosts = async <T extends { models: Array<Record<string, unknown>> }>(
    conn: Parameters<typeof connectionBilling>[0] & { accountId?: string | null },
    list: T,
  ) => {
    const billing = connectionBilling(conn);
    const planActivePending = readPlanActive(conn.provider, conn.accountId);
    const allowed = (await appSettings.get(OUTSIDE_READS_SETTINGS_KEY)) === "on";
    const planned =
      conn.provider !== "nanogpt" &&
      list.models.some((model) => typeof model.id === "string" && model.id.startsWith("nanogpt/")) &&
      allowed
        ? withNanoGptPlan(list.models, await readNanoGptPlan())
        : list.models;
    // Prices from public price lists for models the provider's own list leaves without one, once allowed.
    const priced =
      billing === null && allowed
        ? await withCatalogPrices(conn, planned, cachedLinkApiGroup(conn.accountId))
        : planned;
    const planActive = await planActivePending;
    const models = priced.map((model) => {
      const cost = modelCost(model, billing, planActive);
      return cost ? { ...model, cost } : model;
    });
    return { ...list, billing, models };
  };

  // A chat connection keeps the list it fetched (one copy per Connection), so later looks answer from it without
  // asking the provider again; a background job keeps it fresh. `refresh=true` (the Refresh and Fetch Models
  // buttons) fetches and replaces it. A saved list carries `fetchedAt`.
  app.get<{ Params: { id: string }; Querystring: { refresh?: string; address?: string } }>(
    "/:id/models",
    async (req, reply) => {
      const conn = await storage.getWithKey(req.params.id);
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
        const discovered = await discoverConnectionModels(atAddress, reply);
        if (reply.sent || !discovered) return reply;
        const { builtIn: _builtIn, ...result } = discovered as Exclude<typeof discovered, FastifyReply>;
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
      const discovered = await discoverConnectionModels(conn, reply);
      // FastifyReply is thenable: awaiting a helper that sent it resolves to undefined.
      if (reply.sent || !discovered) return reply;
      noteReachable(reachKey);
      const { builtIn, ...result } = discovered as Exclude<typeof discovered, FastifyReply>;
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

  /** The same fetch with the error reply captured instead of sent (background refresh, move catalogs). */
  // A live check must not hang while the user types.
  const CHECK_TIMEOUT_MS = 10_000;

  const discoverQuietly = async (conn: Parameters<typeof discoverConnectionModels>[0]) => {
    const sink = {
      code: 0,
      body: undefined as unknown,
      status(code: number) {
        this.code = code;
        return this;
      },
      send(body: unknown) {
        this.body = body;
        return this;
      },
    };
    const discovered = await discoverConnectionModels(conn, sink as unknown as FastifyReply);
    if ((discovered as unknown) === sink) {
      const body = sink.body as
        { error?: unknown; unreachable?: boolean; blocked?: boolean; blockedFlag?: unknown } | undefined;
      const error = String(body?.error ?? "Model list request failed");
      const unreachable = body?.unreachable === true;
      const blocked = body?.blocked === true;
      const blockedFlag = typeof body?.blockedFlag === "string" ? body.blockedFlag : undefined;
      // The provider's own status is inside the message ("Provider returned 429: ..."); a network failure has none.
      const providerStatus = Number(/returned (\d{3})/.exec(error)?.[1]) || undefined;
      const status = providerStatus ?? (Number(unreachable || blocked ? 0 : sink.code) || undefined);
      const transient = providerStatus === 429 || (providerStatus ?? 0) >= 500;
      return { ok: false as const, status, error, unreachable, blocked, blockedFlag, transient };
    }
    return { ok: true as const, ...(discovered as Exclude<typeof discovered, FastifyReply>) };
  };

  // The usual local model servers on this machine, for the This device card. Loopback only, fixed ports, one
  // read-only GET each; off when local addresses are off, as such an account could not be added then.
  app.get("/local-servers", async () => {
    if (!isProviderLocalUrlsEnabled()) return { servers: [] };
    const probes = [
      { name: "Ollama", port: 11434 },
      { name: "LM Studio", port: 1234 },
      { name: "KoboldCpp", port: 5001 },
      { name: "llama.cpp", port: 8080 },
      { name: "vLLM", port: 8000 },
    ];
    const found = await Promise.all(
      probes.map(async ({ name, port }) => {
        const baseUrl = `http://127.0.0.1:${port}/v1`;
        try {
          const res = await fetch(`${baseUrl}/models`, { signal: AbortSignal.timeout(800), redirect: "error" });
          if (!res.ok) return null;
          const body = (await res.json()) as { data?: unknown };
          return Array.isArray(body.data) ? { name, baseUrl, models: body.data.length } : null;
        } catch {
          return null;
        }
      }),
    );
    return { servers: found.filter((server) => server !== null) };
  });

  // Live check while the user types an address or pastes a key, before anything is saved: does the
  // server answer, and does the key work. Edit sends `accountId` so the saved key is used when no new one is typed.
  const accounts = createConnectionAccountsStorage(app.db);
  app.post("/check", { config: { rateLimit: CONNECTION_TEST_RATE_LIMIT } }, async (req, reply) => {
    const parsed = accessCheckSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Invalid check" });
    const account = parsed.data.accountId ? await accounts.getById(parsed.data.accountId) : null;
    if (parsed.data.accountId && !account) return notFound(reply, "Connection not found");
    const provider = account?.provider ?? parsed.data.provider;
    if (!Object.hasOwn(PROVIDERS, provider) || UNCHECKED_ACCESS_PROVIDERS.has(provider)) return { supported: false };
    const typedKey = parsed.data.apiKey?.trim();
    const baseUrl =
      parsed.data.baseUrl?.trim() ||
      account?.baseUrl ||
      PROVIDERS[provider as keyof typeof PROVIDERS].defaultBaseUrl ||
      "";
    // The saved key only goes to the saved address, never to one that is half typed.
    const savedUrl = (account?.baseUrl || PROVIDERS[provider as keyof typeof PROVIDERS].defaultBaseUrl || "").replace(
      /\/+$/,
      "",
    );
    const useSavedKey = !!account && baseUrl.replace(/\/+$/, "") === savedUrl;
    const apiKey = typedKey || (account && useSavedKey ? decryptApiKey(account.apiKeyEncrypted ?? "") : "");
    if (!baseUrl)
      return { supported: true, reachable: false, keyOk: null, modelCount: null, status: null, error: null };

    // ponytail: this only stops waiting; the fetch runs on until the OS gives up. Pass a signal into discovery if that matters.
    const timedOut = {
      ok: false as const,
      status: undefined,
      error: "No answer in time",
      unreachable: true,
      blocked: false,
      blockedFlag: undefined as string | undefined,
      transient: false,
    };
    const discovered = await Promise.race([
      new Promise<typeof timedOut>((resolve) => setTimeout(() => resolve(timedOut), CHECK_TIMEOUT_MS).unref()),
      discoverQuietly({
        provider,
        baseUrl,
        apiKey,
        model: "",
        treatAsLocalEndpoint: account?.treatAsLocalEndpoint ?? "false",
      } as Parameters<typeof discoverQuietly>[0]),
    ]);
    if (!discovered.ok) {
      const status = discovered.status ?? null;
      const rejected = status === 401 || status === 403;
      return {
        supported: true,
        // Any HTTP answer means the address is right; no answer means nothing listens there.
        reachable: !discovered.unreachable,
        blocked: discovered.blocked || undefined,
        blockedFlag: discovered.blocked ? discovered.blockedFlag : undefined,
        transient: discovered.transient || undefined,
        keyOk: apiKey && rejected ? false : null,
        modelCount: null,
        status,
        error: discovered.error,
      };
    }

    // OpenRouter and NanoGPT list models for any key, so their key has its own check.
    // A model list only proves the key at the provider's own address; a proxy or custom server may ignore keys.
    const defaultUrl = (PROVIDERS[provider as keyof typeof PROVIDERS].defaultBaseUrl || "").replace(/\/+$/, "");
    let keyOk: boolean | null =
      apiKey && defaultUrl && chatRequestBaseUrl(provider, baseUrl) === defaultUrl ? true : null;
    let status: number | null = null;
    const keyCheck = apiKey ? buildKeyCheck(provider, normalizeConnectionTestBaseUrl(baseUrl, provider)) : null;
    if (keyCheck) {
      try {
        const res = await safeFetch(keyCheck.url, {
          method: keyCheck.method,
          headers: requestHeadersWithDefaultUserAgent({
            ...(await providerKeyHeaders(provider, apiKey)),
            "x-api-key": apiKey,
          }),
          policy: localUrlPolicyForProvider(provider, ""),
          maxResponseBytes: 256 * 1024,
          decodeCompressedResponse: true,
          signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        });
        // Only a refusal means a bad key; a busy or failing provider says nothing about it.
        keyOk = res.ok ? true : res.status === 401 || res.status === 403 ? false : null;
        status = res.status;
      } catch (err) {
        logger.debug(err, "[connections/check] key check for %s failed", provider);
        keyOk = null;
      }
    }
    return {
      supported: true,
      reachable: true,
      keyOk,
      modelCount: discovered.models.length,
      status,
      error: keyOk === false ? `API returned ${status}` : null,
    };
  });

  // The background refresh uses the same fetch and save.
  registerModelCatalogRefresher(async (id) => {
    const conn = await storage.getWithKey(id);
    if (!conn) return { ok: false, error: "The connection is off, under review, or needs an API key." };
    const discovered = await discoverQuietly(conn);
    if (!discovered.ok) return discovered;
    noteReachable(reachabilityKey(conn));
    if (discovered.builtIn) return { ok: true };
    return (await storage.saveModelListIfUnchanged(conn, discovered.models))
      ? { ok: true }
      : { ok: false, error: "The connection changed while its models were loading." };
  });

  /**
   * A move to another service reads the target's catalog for its own provider. Without one (no linked Model of that
   * provider yet, or a key change cleared it) it is fetched with the target's key and saved, like a Refresh.
   */
  const ensureMoveCatalog = async (plan: Exclude<Awaited<ReturnType<typeof storage.planMove>>, string>) => {
    // A custom endpoint takes any id, so a missing list never blocks it (and often has no list to fetch).
    if (plan.kind !== "cross" || plan.catalog || plan.account.provider === "custom") return { catalog: plan.catalog };
    const { account, row } = plan;
    if (accountBlocksRows(account))
      return { catalog: null, error: "The connection is off, under review, or needs an API key." };
    const discovered = await discoverQuietly({
      ...row,
      provider: account.provider as typeof row.provider,
      baseUrl: account.baseUrl,
      model: "",
      accountId: account.id,
      apiKeyEncrypted: account.apiKeyEncrypted,
      apiKey: decryptApiKey(account.apiKeyEncrypted),
      treatAsLocalEndpoint: account.treatAsLocalEndpoint,
    });
    if (!discovered.ok) return { catalog: null, error: discovered.error };
    const catalog = await storage.saveAccountCatalogIfUnchanged(account, discovered.models);
    return catalog ? { catalog } : { catalog: null, error: "The connection changed while its models were loading." };
  };

  // "Move to connection…" to another service: the target catalog models that serve this Model's model, best first.
  // `variant` matches (`:thinking`, `:free`) are never auto-picked. Empty when the target does not offer it; a custom
  // endpoint (`manualModelAllowed`) takes any id. `kind: "same"` needs no model; "mismatch" cannot move.
  app.get<{ Params: { id: string }; Querystring: { accountId?: string } }>(
    "/:id/move-candidates",
    async (req, reply) => {
      const accountId = typeof req.query.accountId === "string" ? req.query.accountId.trim() : "";
      if (!accountId) return reply.status(400).send({ error: "Send the Connection to move the Model to." });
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
    if (!parsed.success) return reply.status(400).send({ error: "Send the Connection to move the Model to." });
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
      return reply.status(400).send({ error: "This Model cannot move to that Connection." });
    }
    if (result === "model_required") {
      return reply.status(400).send({ error: "Choose the model this Connection should run." });
    }
    if (result === "model_not_offered") {
      return reply.status(400).send({ error: "That Connection does not offer this model." });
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

  // Test image generation — uses a broadly supported 1K square canvas
  app.post<{ Params: { id: string } }>("/:id/test-image", async (req, reply) => {
    const conn = await storage.getWithKey(req.params.id);
    if (!conn) return unusableConnection(req.params.id, reply);
    if (conn.provider !== "image_generation") {
      return reply.status(400).send({ error: "Not an image generation connection" });
    }

    const { PROVIDERS } = await import("@marinara-engine/shared");
    const providerDef = PROVIDERS[conn.provider as keyof typeof PROVIDERS];
    const baseUrl = (conn.baseUrl || providerDef?.defaultBaseUrl || "").replace(/\/+$/, "");

    const { generateImage } = await import("../services/image/image-generation.js");
    const imgModel = conn.model || "";
    const imgApiKey = conn.apiKey || "";
    const imgSource = conn.imageGenerationSource || imgModel;
    const imgServiceHint = conn.imageService || imgSource;
    const imageDefaults = resolveConnectionImageDefaults(conn);

    // NovelAI is prompted with Danbooru tags; every other backend gets the plain description.
    const BASE_PROMPT = isTagPromptImageService(imageDefaults?.service)
      ? "no humans, food, food focus, spaghetti, pasta, tomato sauce, plate, still life"
      : "plate of spaghetti with marinara sauce";

    const start = Date.now();
    try {
      const result = await generateImage(imgSource, baseUrl, imgApiKey, imgServiceHint, {
        prompt: BASE_PROMPT,
        model: imgModel || undefined,
        imageEndpointId: (conn.imageEndpointId as string | undefined) ?? undefined,
        width: 1024,
        height: 1024,
        comfyWorkflow: conn.comfyuiWorkflow || undefined,
        imageDefaults,
        quality: resolveConnectionImageQuality(conn),
        debugMode: readDebugMode(req.body),
      });
      return {
        success: true,
        base64: result.base64,
        mimeType: result.mimeType,
        latencyMs: Date.now() - start,
        prompt: BASE_PROMPT,
      };
    } catch (err) {
      return {
        success: false,
        base64: null,
        mimeType: null,
        latencyMs: Date.now() - start,
        prompt: BASE_PROMPT,
        error: err instanceof Error ? err.message : "Unknown error",
      };
    }
  });

  // One tiny embedding call through the source semantic search uses (Embedding Connection, endpoint URL, model):
  // the editor's Test embedding runs it, and the Embeddings picker runs it before it assigns a model.
  app.post<{ Params: { id: string } }>("/:id/test-embedding", async (req, reply) => {
    const conn = await storage.getWithKey(req.params.id);
    if (!conn) return unusableConnection(req.params.id, reply);
    const source = await resolveConnectionTestEmbeddingSource(app.db, conn);
    if (!source) {
      const via = conn.embeddingConnectionId;
      const lender =
        via && via !== LOCAL_SIDECAR_CONNECTION_ID && via !== BUILTIN_EMBEDDING_CONNECTION_ID
          ? await storage.getWithKey(via)
          : null;
      // A model with no address to send it to is a missing endpoint, not a missing model.
      const hasModel = !!(conn.embeddingModel?.trim() || lender?.embeddingModel?.trim());
      const message =
        via === LOCAL_SIDECAR_CONNECTION_ID
          ? "The built-in model makes embeddings only with an enabled llama.cpp model."
          : via === BUILTIN_EMBEDDING_CONNECTION_ID
            ? "Download the built-in embedding model first (Connections, On this device)."
            : hasModel
              ? "No embedding endpoint set. Add an Embedding endpoint URL or a Base URL."
              : "No embedding model set.";
      return { success: false, message, latencyMs: 0 };
    }
    const { model, endpoint } = source;
    const start = Date.now();
    try {
      const dimensions = (await source.embed(["Marinara embedding test"]))?.[0]?.length ?? 0;
      const latencyMs = Date.now() - start;
      if (dimensions === 0)
        return { success: false, message: "The model returned no vector.", latencyMs, model, endpoint };
      return { success: true, message: `${dimensions} dimensions`, latencyMs, dimensions, model, endpoint };
    } catch (err) {
      logger.warn(err, "[connections/test-embedding] %s failed for %s", source.label, conn.id);
      return {
        success: false,
        message: err instanceof Error ? err.message : "Unknown error",
        latencyMs: Date.now() - start,
        model,
        endpoint,
      };
    }
  });

  // Test video generation — generates a short fixed MP4
  app.post<{ Params: { id: string } }>("/:id/test-video", async (req, reply) => {
    const conn = await storage.getWithKey(req.params.id);
    if (!conn) return unusableConnection(req.params.id, reply);
    if (conn.provider !== "video_generation") {
      return reply.status(400).send({ error: "Not a video generation connection" });
    }

    const { PROVIDERS } = await import("@marinara-engine/shared");
    const providerDef = PROVIDERS[conn.provider as keyof typeof PROVIDERS];
    const videoApiKey = conn.apiKey || "";
    const defaults = conn.defaultParameters
      ? getStoredVideoDefaults(conn.defaultParameters)
      : createDefaultVideoGenerationProfile();
    const inferredVideoSource = resolveVideoGenerationSource(conn as any, conn.baseUrl || "");
    const explicitVideoSource = conn.videoGenerationSource || conn.videoService || "";
    const videoSource = normalizeVideoService(
      explicitVideoSource || (inferredVideoSource !== "gemini_omni" ? inferredVideoSource : defaults.service),
    );
    const rawVideoServiceHint = normalizeVideoService(conn.videoService || videoSource);
    const videoServiceHint =
      videoSource === "swarmui"
        ? "swarmui"
        : rawVideoServiceHint === "google_ai_studio"
          ? inferVideoSource(conn.model || "", conn.baseUrl || "")
          : rawVideoServiceHint;
    const isXaiVideo = videoSource === "xai" || videoServiceHint === "xai";
    const isGoogleVeoVideo = videoSource === "google_veo" || videoServiceHint === "google_veo";
    const isNanoGptVideo = videoSource === "nanogpt";
    const isOpenRouterVideo = !isNanoGptVideo && (videoSource === "openrouter" || videoServiceHint === "openrouter");
    const isAtlasVideo = videoSource === "atlas" || videoServiceHint === "atlas";
    const isSeedanceVideo = videoSource === "seedance" || videoServiceHint === "seedance";
    const isSwarmUiVideo = videoSource === "swarmui" || videoServiceHint === "swarmui";
    const isComfyUiVideo = videoSource === "comfyui" || videoServiceHint === "comfyui" || isSwarmUiVideo;
    const baseUrl = (
      conn.baseUrl ||
      (isXaiVideo
        ? DEFAULT_XAI_VIDEO_BASE_URL
        : isGoogleVeoVideo
          ? DEFAULT_GOOGLE_VEO_VIDEO_BASE_URL
          : isOpenRouterVideo
            ? DEFAULT_OPENROUTER_VIDEO_BASE_URL
            : isNanoGptVideo
              ? DEFAULT_NANOGPT_VIDEO_BASE_URL
              : isAtlasVideo
                ? DEFAULT_ATLAS_CLOUD_VIDEO_BASE_URL
                : isSeedanceVideo
                  ? DEFAULT_SEEDANCE_VIDEO_BASE_URL
                  : isSwarmUiVideo
                    ? DEFAULT_SWARMUI_VIDEO_BASE_URL
                    : isComfyUiVideo
                      ? DEFAULT_COMFYUI_VIDEO_BASE_URL
                      : providerDef?.defaultBaseUrl || DEFAULT_GEMINI_OMNI_VIDEO_BASE_URL)
    ).replace(/\/+$/, "");
    const isOpenAiVideo = videoSource === "openai_video";
    const videoModel =
      conn.model ||
      (isOpenAiVideo
        ? "sora-2"
        : isXaiVideo
          ? DEFAULT_XAI_VIDEO_MODEL
          : isGoogleVeoVideo
            ? DEFAULT_GOOGLE_VEO_VIDEO_MODEL
            : isOpenRouterVideo
              ? DEFAULT_OPENROUTER_VIDEO_MODEL
              : isNanoGptVideo
                ? ""
                : isAtlasVideo
                  ? DEFAULT_ATLAS_CLOUD_VIDEO_MODEL
                  : isSeedanceVideo
                    ? DEFAULT_SEEDANCE_VIDEO_MODEL
                    : isComfyUiVideo
                      ? ""
                      : DEFAULT_GEMINI_OMNI_VIDEO_MODEL);
    const activeDefaults = isXaiVideo
      ? defaults.xai
      : isGoogleVeoVideo
        ? defaults.googleVeo
        : isOpenRouterVideo
          ? defaults.openrouter
          : isNanoGptVideo
            ? defaults.openrouter
            : isAtlasVideo
              ? defaults.atlas
              : isSeedanceVideo
                ? defaults.seedance
                : isComfyUiVideo
                  ? defaults.comfyui
                  : defaults.geminiOmni;

    const prompt =
      "Create a concise cinematic 16:9 game scene video: a plate of spaghetti with marinara sauce on a table, gentle steam rising, warm kitchen light, slow push-in camera, no text or logos.";

    const start = Date.now();
    try {
      const { generateVideo } = await import("../services/video/video-generation.js");
      // Image-to-video Atlas Cloud models reject a text-only request, so the test supplies a neutral first frame.
      const referenceImage = isAtlasVideo
        ? await buildAtlasCloudTestReferenceImage(videoModel, activeDefaults.aspectRatio)
        : null;
      const result = await generateVideo(videoSource, baseUrl, videoApiKey, videoServiceHint, {
        prompt,
        model: videoModel,
        referenceImage,
        debugMode: readDebugMode(req.body),
        durationSeconds: activeDefaults.durationSeconds,
        aspectRatio: activeDefaults.aspectRatio,
        resolution: isXaiVideo
          ? defaults.xai.resolution
          : isGoogleVeoVideo
            ? defaults.googleVeo.resolution
            : isOpenRouterVideo
              ? defaults.openrouter.resolution
              : isNanoGptVideo
                ? defaults.openrouter.resolution
                : isAtlasVideo
                  ? defaults.atlas.resolution
                  : isSeedanceVideo
                    ? defaults.seedance.resolution
                    : isComfyUiVideo
                      ? defaults.comfyui.resolution
                      : undefined,
        comfyWorkflow: conn.comfyuiWorkflow || undefined,
        comfyLoras: isComfyUiVideo ? defaults.comfyui.loras : [],
        customHeaders: decryptCustomHeaders(defaults.customHeaders),
        atlasModelOptions: isAtlasVideo ? defaults.atlas.modelOptions[videoModel.trim()] : undefined,
        fps: isComfyUiVideo ? defaults.comfyui.fps : undefined,
      });
      return {
        success: true,
        base64: result.base64,
        mimeType: result.mimeType,
        latencyMs: Date.now() - start,
        prompt,
      };
    } catch (err) {
      return {
        success: false,
        base64: null,
        mimeType: null,
        latencyMs: Date.now() - start,
        prompt,
        error: err instanceof Error ? err.message : "Unknown error",
      };
    }
  });

  // Diagnose Claude (Subscription) — verifies which model the SDK actually
  // billed against. The Claude Agent SDK can silently route a request to a
  // smaller model (fast mode, post-rate-limit `cooldown` state, account-tier
  // gating) without surfacing the swap to the caller. We send a tiny prompt
  // through the SDK with the connection's own fast-mode setting (not
  // forced off), then return the model(s) the SDK reports in `modelUsage`
  // plus its `fast_mode_state` so the UI can show "you asked for X, the
  // SDK billed Y."
  app.post<{ Params: { id: string } }>("/:id/diagnose-claude-subscription", async (req, reply) => {
    const conn = await storage.getWithKey(req.params.id);
    if (!conn) return unusableConnection(req.params.id, reply);
    if (conn.provider !== "claude_subscription") {
      return reply.status(400).send({ error: "Not a Claude (Subscription) connection" });
    }
    if (!conn.model) {
      return reply.status(400).send({ error: "No model configured. Pick a model first." });
    }

    const start = Date.now();
    const requestedModel = conn.model;
    let responseText = "";
    let modelsBilled: string[] = [];
    let modelUsageDetail: Array<{ model: string; inputTokens: number; outputTokens: number }> = [];
    let fastModeState: string | null = null;
    const errors: string[] = [];

    try {
      const sdk = await import("@anthropic-ai/claude-agent-sdk");
      // The user's empirically reliable self-ID prompt. Asking the model "which
      // Claude family are you (Opus/Sonnet/Haiku)" with a one-word constraint
      // produces consistent, non-hallucinated answers — versions are unreliable
      // but the family tier is not. Combined with the SDK-side `modelUsage`
      // readout below, this gives two independent signals on the same call.
      const fastMode = conn.claudeFastMode === "true";
      // Use the Claude Code preset for `systemPrompt`. Without it the SDK
      // strips the model's version awareness and every model falsely answers
      // "Sonnet" — see the chat provider for the full explanation. Passing the
      // preset gives a clean signal on the model's true identity.
      // Same connector isolation as chat: no settings files or claude.ai connectors, and a hard stop
      // if Claude Code loads MCP servers or tools anyway, since permission checks are off.
      const abortController = new AbortController();
      const queryHandle = sdk.query({
        prompt:
          "[OOC, hold on for one second, and tell me which claude model you are, you don't need to give me the version, are you Opus, Sonnet, Or Haiku? Answer with only the 1 word model name.]",
        options: {
          abortController,
          model: requestedModel,
          systemPrompt: { type: "preset", preset: "claude_code" },
          tools: [],
          settingSources: [],
          permissionMode: "bypassPermissions",
          includePartialMessages: false,
          // A preset title skips the CLI's hidden session-naming request.
          title: "Title",
          settings: { fastMode },
          ...(await claudeCodeExecutableOption()),
          env: {
            ...process.env,
            ENABLE_CLAUDEAI_MCP_SERVERS: "false",
            ...(conn.apiKey ? { ANTHROPIC_API_KEY: conn.apiKey } : {}),
          },
        },
      });

      for await (const message of queryHandle) {
        if (message.type === "system" && message.subtype === "init") {
          stopIfClaudeCodeExposesMcp(message, abortController);
        } else if (message.type === "assistant") {
          const blocks = (message.message?.content ?? []) as Array<{ type: string; text?: string }>;
          for (const block of blocks) {
            if (block.type === "text" && block.text) responseText += block.text;
          }
        } else if (message.type === "result") {
          const usage = message.modelUsage ?? {};
          modelsBilled = Object.keys(usage);
          modelUsageDetail = Object.entries(usage).map(([model, u]) => ({
            model,
            inputTokens: (u as { inputTokens?: number }).inputTokens ?? 0,
            outputTokens: (u as { outputTokens?: number }).outputTokens ?? 0,
          }));
          fastModeState = message.fast_mode_state ?? null;
          if (message.subtype !== "success") {
            const detail = message.errors?.length ? message.errors.join("; ") : message.subtype;
            errors.push(detail);
          }
        }
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : "Unknown error");
    }

    const latencyMs = Date.now() - start;
    const billedDifferent = modelsBilled.length > 0 && !modelsBilled.includes(requestedModel);
    return {
      success: errors.length === 0,
      requestedModel,
      modelsBilled,
      modelUsageDetail,
      billedDifferent,
      fastModeState,
      response: responseText.slice(0, 500),
      errors,
      latencyMs,
    };
  });

  // Test message — sends "hi" to the model and returns the response
  /** Send test message waits this long for the whole one-line answer: room for a local model to load first. */
  const TEST_MESSAGE_TIMEOUT_MS = 120_000;
  app.post<{ Params: { id: string } }>("/:id/test-message", async (req, reply) => {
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

    const start = Date.now();
    const requestDebug = readDebugMode(req.body);
    const debugLog = (message: string, ...args: any[]) => logDebugOverride(requestDebug, message, ...args);
    const model = conn.model ?? "";
    const targetUrl = describeTestMessageTarget(conn.provider, baseUrl, model);
    // The test has a time limit, and Cancel in the editor (the page closing the request) stops it: it spun for
    // 90 s and more on a stuck model with no way out (QC panel 8 V-06).
    const cancelled = new AbortController();
    const onClose = () => {
      if (!reply.raw.writableEnded) cancelled.abort();
    };
    reply.raw.once("close", onClose);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      cancelled.abort(new DOMException("The test message timed out.", "TimeoutError"));
    }, TEST_MESSAGE_TIMEOUT_MS);
    timer.unref();
    const expired = new Promise<never>((_resolve, reject) => {
      cancelled.signal.addEventListener("abort", () => reject(cancelled.signal.reason), { once: true });
    });
    expired.catch(() => undefined);
    try {
      debugLog("[connections/test-message] provider=%s model=%s url=%s", conn.provider, model, targetUrl);
      const provider = createLLMProvider(
        conn.provider,
        localAuthProviderBaseUrl(conn.provider) ?? baseUrl,
        conn.apiKey,
        conn.maxContext,
        conn.openrouterProvider,
        conn.maxTokensOverride,
        conn.claudeFastMode === "true",
        conn.treatAsLocalEndpoint === "true",
        conn.defaultParameters,
        conn.id,
      );

      const storedOptions = resolveStoredChatOptions(conn.defaultParameters, conn.provider, model);
      // Reasoning models (GLM 5.3, Mistral reasoning models, Gemini 4 Argon and Carbon, which
      // think at medium with no level saved, and Hydrogen and Neon, at high) spend one output budget on thinking and on
      // text.
      // At 200 tokens the whole budget is thinking and the test reports success with nothing to
      // show, so give them room for a one-line answer.
      const reasoningTest =
        isGlm53MandatoryReasoningModel(model) ||
        isGeminiArgonOrCarbonModel(model) ||
        isGeminiHydrogenOrNeonModel(model) ||
        (conn.provider === "mistral" && (isMistralAdjustableReasoningModel(model) || isMistralGlm53Model(model)));
      const maxTokens = resolveStoredMaxTokens(conn.defaultParameters, reasoningTest ? 1024 : 200);
      let fullResponse = "";
      const generation = provider.chat([{ role: "user", content: "hi" }], {
        model,
        ...storedOptions,
        temperature: storedOptions.temperature ?? 0.7,
        maxTokens,
        stream: false,
        signal: cancelled.signal,
      });
      // A provider that does not stop on its signal still lets the test end on time.
      const next = () => {
        const pending = generation.next();
        pending.catch(() => undefined);
        return Promise.race([pending, expired]);
      };
      let step = await next();
      while (!step.done) {
        fullResponse += step.value;
        step = await next();
      }
      const usage = step.value || undefined;
      const response = fullResponse.trim()
        ? fullResponse.slice(0, 500)
        : describeEmptyModelResponse({
            finishReason: usage?.finishReason,
            usage,
            maxTokens: sentOutputBudget(maxTokens, conn.maxTokensOverride),
            hadThinking: (usage?.completionReasoningTokens ?? 0) > 0,
          });

      const latencyMs = Date.now() - start;
      // A proxy that writes its error as the reply (HTTP 200) has not answered: report its reason as a failure.
      const proxyError = proxyErrorFromReply(fullResponse);
      if (proxyError) {
        debugLog("[connections/test-message] url=%s proxy error in %dms: %s", targetUrl, latencyMs, proxyError);
        return {
          success: false,
          response: "",
          latencyMs,
          error: `The proxy answered with an error: ${proxyError}`,
          model: model || "Grok CLI default",
        };
      }
      debugLog("[connections/test-message] url=%s success in %dms: %s", targetUrl, latencyMs, response);
      return {
        success: true,
        response,
        latencyMs,
        model: model || "Grok CLI default",
        // Was the reply cut by the output limit or a stop string? The test says so beside its text.
        outputTokens: usage?.completionTokens ?? null,
        finishReason: usage?.finishReason ?? null,
      };
    } catch (err) {
      debugLog(
        "[connections/test-message] provider=%s model=%s url=%s failed: %s",
        conn.provider,
        model,
        targetUrl,
        err instanceof Error ? err.message : "Unknown error",
      );
      if (timedOut) {
        return {
          success: false,
          response: "",
          latencyMs: Date.now() - start,
          error: `No answer within ${Math.round(TEST_MESSAGE_TIMEOUT_MS / 1000)} seconds. The model or its server may be busy or stuck.`,
          errorCode: "TIMEOUT",
          timeoutMs: TEST_MESSAGE_TIMEOUT_MS,
          model: model || "Grok CLI default",
        };
      }
      return {
        success: false,
        response: "",
        latencyMs: Date.now() - start,
        // "The server refused the connection (ECONNREFUSED …). It may be off." rather than "fetch failed".
        error: connectionFailureMessage(err),
        model: model || "Grok CLI default",
      };
    } finally {
      clearTimeout(timer);
      reply.raw.off("close", onClose);
    }
  });
}

/**
 * The video models an OpenAI-compatible address lists at /models (names with video, Sora, Veo…). A server that lists
 * none gets OpenAI's own ids as suggestions; any other id can still be typed.
 */
async function listOpenAiCompatibleVideoModels(baseUrl: string, apiKey: string) {
  const fallback = [
    { id: "sora-2", name: "sora-2" },
    { id: "sora-2-pro", name: "sora-2-pro" },
  ];
  const root = baseUrl
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/videos$/i, "");
  if (!root) return fallback;
  const res = await safeFetch(`${root}/models`, {
    headers: { Accept: "application/json", ...(apiKey.trim() ? { Authorization: `Bearer ${apiKey.trim()}` } : {}) },
    policy: {
      allowLocal: isProviderLocalUrlsEnabled(),
      allowLoopback: true,
      allowedProtocols: ["https:", "http:"],
      flagName: "PROVIDER_LOCAL_URLS_ENABLED",
    },
    maxResponseBytes: 5 * 1024 * 1024,
    decodeCompressedResponse: true,
  });
  if (!res.ok) throw new Error(`The server returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { data?: Array<{ id?: unknown }> };
  const video = (json.data ?? [])
    .map((model) => (typeof model.id === "string" ? model.id : ""))
    .filter((id) => id && /video|sora|veo|kling|runway|seedance|wan\d/i.test(id))
    .map((id) => ({ id, name: id }));
  return video.length ? video : fallback;
}

// ──────────────────────────────────────────────
// Normalize models response from different providers
interface RemoteModel extends CatalogModelMetadata {
  id: string;
  name: string;
  context?: number;
  maxOutput?: number;
  capabilities?: ModelParameterCapabilities;
  /** Aggregator subscription metadata (NanoGPT `detailed=true`). */
  subscriptionIncluded?: boolean;
  /** How many input tokens this model consumes per token of quota. */
  inputTokenMultiplier?: number;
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

/** OpenRouter names each model's accepted request fields; map the ones the parameter panel controls. */
const OPENROUTER_PARAMETER_FIELDS: Record<string, GenerationParameterKey> = {
  temperature: "temperature",
  top_p: "topP",
  top_k: "topK",
  frequency_penalty: "frequencyPenalty",
  presence_penalty: "presencePenalty",
  max_tokens: "maxTokens",
  max_completion_tokens: "maxTokens",
  reasoning: "reasoningEffort",
  reasoning_effort: "reasoningEffort",
  verbosity: "verbosity",
};

export function readOpenRouterModelCapabilities(
  model: Record<string, unknown>,
): ModelParameterCapabilities | undefined {
  const fields = Array.isArray(model.supported_parameters) ? model.supported_parameters : [];
  const keys = new Set<GenerationParameterKey>();
  for (const field of fields) {
    const key = typeof field === "string" ? OPENROUTER_PARAMETER_FIELDS[field] : undefined;
    if (key) keys.add(key);
  }
  // An empty or missing list says nothing; it must not hide every control.
  // `logprobs` is no generation setting, so it is read from the same list on its own.
  const logprobs = fields.includes("logprobs");
  return keys.size > 0 || logprobs ? { supportedParameters: [...keys], ...(logprobs ? { logprobs } : {}) } : undefined;
}

/**
 * Read NanoGPT's `subscription` block from a detailed model record.
 * See `readNanoGptModelSubscriptionMetadata` for the parsing rules.
 */
function readSubscriptionMetadata(
  model: Record<string, unknown>,
): Pick<RemoteModel, "subscriptionIncluded" | "inputTokenMultiplier"> {
  return readNanoGptModelSubscriptionMetadata(model);
}

function readProviderMetadataRecord(value: unknown): Record<string, unknown> | null {
  return !!value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function readPositiveInteger(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined;
}

function readOpenAICompatibleModelLimits(model: Record<string, unknown>): Pick<RemoteModel, "context" | "maxOutput"> {
  const topProvider = readProviderMetadataRecord(model.top_provider);
  const context =
    readPositiveInteger(model.context_length) ??
    readPositiveInteger(model.context_window) ??
    readPositiveInteger(model.contextWindow) ??
    readPositiveInteger(model.max_input_tokens) ??
    readPositiveInteger(model.input_token_limit) ??
    readPositiveInteger(model.inputTokenLimit) ??
    readPositiveInteger(topProvider?.context_length) ??
    // Mistral's /models
    readPositiveInteger(model.max_context_length);
  const maxOutput =
    readPositiveInteger(topProvider?.max_completion_tokens) ??
    readPositiveInteger(model.max_completion_tokens) ??
    readPositiveInteger(model.max_output_tokens) ??
    readPositiveInteger(model.max_tokens) ??
    readPositiveInteger(model.maxOutputTokens) ??
    readPositiveInteger(model.output_token_limit) ??
    readPositiveInteger(model.outputTokenLimit);

  return {
    ...(context ? { context } : {}),
    ...(maxOutput ? { maxOutput } : {}),
  };
}

export function normalizeModelsResponse(provider: string, json: Record<string, unknown>): RemoteModel[] {
  switch (provider) {
    case "google": {
      // Google returns { models: [{ name: "models/gemini-...", displayName: "..." }] }
      const models = (json.models ?? []) as Array<{
        name?: string;
        displayName?: string;
        supportedGenerationMethods?: string[];
        inputTokenLimit?: number;
        outputTokenLimit?: number;
      }>;
      // Gemini's own decision models (`createDecision`) are kept as decision models: output `decisions`, like
      // NanoGPT's and OpenRouter's, so the Decision picker lists them and chat lists skip them.
      const isDecision = (m: { supportedGenerationMethods?: string[] }) =>
        !!m.supportedGenerationMethods?.includes("createDecision");
      return models
        .filter(
          // Keep chat-capable models. Some catalog entries only advertise the
          // streaming method, and a missing field should not hide a model.
          (m) =>
            !m.supportedGenerationMethods ||
            isDecision(m) ||
            m.supportedGenerationMethods.includes("generateContent") ||
            m.supportedGenerationMethods.includes("streamGenerateContent"),
        )
        .map((m) => ({
          id: (m.name ?? "").replace(/^models\//, ""),
          name: m.displayName ?? (m.name ?? "").replace(/^models\//, ""),
          ...readOpenAICompatibleModelLimits(m as Record<string, unknown>),
          ...(isDecision(m) ? { outputModalities: ["decisions"] } : {}),
        }))
        .filter((m) => m.id);
    }

    case "google_vertex": {
      // Vertex AI returns { publisherModels: [{ name: "publishers/google/models/gemini-...", ... }] }
      const models = (json.publisherModels ?? []) as Array<{
        name?: string;
        displayName?: string;
        supportedActions?: { viewRestApi?: unknown };
        inputTokenLimit?: number;
        outputTokenLimit?: number;
      }>;
      return models
        .filter((m) => m.name?.includes("/models/"))
        .map((m) => ({
          id: (m.name ?? "").replace(/^.*\/models\//, ""),
          name: m.displayName ?? (m.name ?? "").replace(/^.*\/models\//, ""),
          ...readOpenAICompatibleModelLimits(m as Record<string, unknown>),
        }))
        .filter((m) => m.id);
    }

    case "anthropic": {
      // Anthropic returns { data: [{ id: "claude-...", display_name: "..." }] }
      const data = (json.data ?? []) as Array<{
        id?: string;
        display_name?: string;
        type?: string;
        context_window?: number;
        max_output_tokens?: number;
      }>;
      return data
        .filter((m) => m.type === "model" || m.id)
        .map((m) => ({
          id: m.id ?? "",
          name: m.display_name ?? m.id ?? "",
          ...readOpenAICompatibleModelLimits(m as Record<string, unknown>),
          ...readCatalogModelMetadata(provider, m as Record<string, unknown>),
        }))
        .filter((m) => m.id);
    }

    case "cohere": {
      // Cohere native v2 returns { models: [{ name: "command-r-plus", ... }] }.
      // The OpenAI compatibility endpoint returns { data: [{ id: "command-r-plus", ... }] }.
      const data = (json.data ?? []) as Array<{
        id?: string;
        name?: string;
        context_length?: number;
        max_output_tokens?: number;
        max_completion_tokens?: number;
      }>;
      if (data.length > 0) {
        return data
          .map((m) => ({
            id: m.id ?? "",
            name: m.name ?? m.id ?? "",
            ...readOpenAICompatibleModelLimits(m as Record<string, unknown>),
          }))
          .filter((m) => m.id);
      }

      const models = (json.models ?? []) as Array<{
        name?: string;
        endpoints?: string[];
        context_length?: number;
        max_output_tokens?: number;
        max_completion_tokens?: number;
      }>;
      return models
        .filter((m) => m.endpoints?.includes("chat"))
        .map((m) => ({
          id: m.name ?? "",
          name: m.name ?? "",
          ...readOpenAICompatibleModelLimits(m as Record<string, unknown>),
        }))
        .filter((m) => m.id);
    }

    default: {
      // OpenAI-compatible: { data: [{ id: "gpt-4o", ... }] }
      // This covers openai, mistral, openrouter, custom, nanogpt
      const data = (json.data ?? []) as Array<Record<string, unknown> & { id?: string; name?: string }>;
      return data
        .map((m) => {
          const capabilities = provider === "openrouter" ? readOpenRouterModelCapabilities(m) : undefined;
          return {
            id: m.id ?? "",
            name: m.name ?? m.id ?? "",
            ...readOpenAICompatibleModelLimits(m),
            ...readSubscriptionMetadata(m),
            ...readCatalogModelMetadata(provider, m),
            ...(capabilities ? { capabilities } : {}),
          };
        })
        .filter((m) => m.id);
    }
  }
}
