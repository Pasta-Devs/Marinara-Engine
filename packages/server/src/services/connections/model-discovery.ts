// Model discovery: asking a provider for its model list
// Each provider and media service lists its models its own way; a failure comes back as the status and body
// `GET /:id/models` answers with. Also the local model server probe for the This device card (#10605).
import {
  APP_VERSION,
  ATLAS_CLOUD_IMAGE_MODELS,
  ATLAS_CLOUD_VIDEO_MODELS,
  CODEX_IMAGE_MODEL,
  FAL_IMAGE_MODELS,
  KLING_VIDEO_MODELS,
  MODEL_LISTS,
  XAI_SPEECH_MODELS,
  ZAI_IMAGE_MODELS,
  isEndingOpenAiTtsModel,
  isMistralBaseUrl,
  isNanoGptBaseUrl,
  listsVoicesPerModel,
  speaksOpenAIChat,
} from "@marinara-engine/shared";
import { isProviderLocalUrlsEnabled } from "../../config/runtime-config.js";
import { logger } from "../../lib/logger.js";
import { getHostCapabilities } from "../../platform/host.js";
import { errorMessageWithReason, isRefusedHeaderValue } from "../../utils/error-reason.js";
import { isRecord } from "../../utils/large-json.js";
import { requestHeadersWithDefaultUserAgent, safeFetch } from "../../utils/security.js";
import { fetchSpeechModels, SpeechListError } from "../audio/tts-provider.js";
import type { DecisionConnectionRow } from "../decision/decision-connection.js";
import { fetchComfyUi } from "../image/comfyui-routes.js";
import { buildSpicyApiUrl, normalizeSpicyApiImageModels } from "../image/spicyapi-image.js";
import { buildHordeUrl, buildStabilityUrl, hordeHeaders, isStabilityV1Base } from "../image/image-generation.js";
import { buildVeniceApiUrl, normalizeVeniceImageModels } from "../image/venice-image.js";
import { fetchOpenAIChatGPTModels } from "../llm/openai-chatgpt-auth.js";
import {
  BUNDLED_CLAUDE_CODE_VERSION,
  readClaudeCodeModelCatalog,
  resolveClaudeCodeInstall,
} from "../llm/providers/claude-subscription/installed-cli.js";
import { buildGoogleVertexModelUrl, googleAuthHeadersForVertex } from "../llm/providers/google.provider.js";
import { fetchGrokCliModels } from "../llm/providers/grok-subscription.provider.js";
import { fetchAtlasCloudModels } from "../media/atlas-cloud.js";
import type { createConnectionsStorage } from "../storage/connections.storage.js";
import { fetchNanoGptVideoModels, fetchOpenRouterVideoModels } from "../video/video-generation.js";
import { normalizeModelsResponse } from "./model-catalog.js";
import { noteUnreachable, reachabilityKey, unreachableReasonOf } from "./reachability.js";
import {
  DEFAULT_ATLAS_CLOUD_VIDEO_BASE_URL,
  DEFAULT_NANOGPT_VIDEO_BASE_URL,
  DEFAULT_OPENROUTER_VIDEO_BASE_URL,
  buildConnectionTestCatalogUrl,
  createSwarmUiSession,
  localBackendDiscoveryHeaders,
  localUrlPolicyForProvider,
  normalizeConnectionTestBaseUrl,
  postSwarmUiJson,
  resolveImageGenerationSource,
  resolveVideoGenerationSource,
} from "./provider-requests.js";

/** A saved connection with its key decrypted, as `getWithKey` returns it. */
export type KeyedConnection = NonNullable<
  Awaited<ReturnType<ReturnType<typeof createConnectionsStorage>["getWithKey"]>>
>;

/** A model list request that failed: the status and body `GET /:id/models` answers with. */
export interface ModelDiscoveryFailure {
  failure: {
    status: number;
    body: { error: string; unreachable?: boolean; blocked?: boolean; blockedFlag?: string };
    /** The provider's own HTTP status, when it answered. Kept outside `body` so it never reaches the client. */
    providerStatus?: number;
  };
}

const discoveryFailure = (status: number, body: ModelDiscoveryFailure["failure"]["body"]): ModelDiscoveryFailure => ({
  failure: { status, body },
});

/** A 502 where the provider itself answered with `status`. */
const providerFailure = (status: number, error: string): ModelDiscoveryFailure => ({
  failure: { status: 502, body: { error }, providerStatus: status },
});

/** A rejected key keeps the provider's own 401/403 so the client can act on it. */
const modelListFailure = (status: number, error: string): ModelDiscoveryFailure =>
  status === 401 || status === 403
    ? { failure: { status, body: { error }, providerStatus: status } }
    : providerFailure(status, error);

/** How long one provider's catalog may take across its requests before the provider reads as stalled. */
const DISCOVERY_DEADLINE_MS = 20_000;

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
  signal?: AbortSignal,
): Promise<ComfyUiLoaderModelsResult> {
  const res = await fetchComfyUi(baseUrl, `/object_info/${nodeName}`, (url) =>
    safeFetch(url, {
      headers: extraHeaders,
      policy,
      signal,
      maxResponseBytes: 5 * 1024 * 1024,
      decodeCompressedResponse: true,
    }),
  );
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

export function buildGoogleModelsPageUrl(
  baseUrl: string,
  modelsEndpoint: string,
  pageToken = "",
  pageSize = 1000,
): string {
  return (
    `${baseUrl}${modelsEndpoint}?pageSize=${pageSize}` +
    (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "")
  );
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

/** The speech models a service lists apart, as catalog entries that only make audio. */
async function speechCatalog(baseUrl: string, apiKey: string) {
  const speech = await fetchSpeechModels(baseUrl, apiKey);
  return speech.map(({ id, name }) => ({ id, name, outputModalities: ["audio"] }));
}

/**
 * Ask the provider for its model list. Returns the list, or the failure the route answers with.
 * `builtIn` marks a list answered without asking the provider, which is never saved.
 */
export async function discoverConnectionModels(
  conn: KeyedConnection,
): Promise<{ models: Array<{ id: string; name: string }>; loras?: unknown[]; builtIn?: true } | ModelDiscoveryFailure> {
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
    // list is only the fallback without a catalog from the last two weeks. A
    // connection with an API key bills that key, so the subscription catalog
    // does not apply.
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
        const models = await fetchNanoGptVideoModels(conn.baseUrl || DEFAULT_NANOGPT_VIDEO_BASE_URL, conn.apiKey || "");
        return { models };
      }
      if (videoSource === "openai_video") {
        return { models: await listOpenAiCompatibleVideoModels(conn.baseUrl || "", conn.apiKey || "") };
      }
      if (videoSource === "openrouter") {
        const listed = await fetchOpenRouterVideoModels(
          conn.baseUrl || DEFAULT_OPENROUTER_VIDEO_BASE_URL,
          conn.apiKey || "",
          true,
        );
        if (listed?.size) {
          return { models: [...listed.values()].map(({ id, name, limits }) => ({ id, name, videoLimits: limits })) };
        }
      }
      if (videoSource === "kling") return { models: KLING_VIDEO_MODELS.map((m) => ({ id: m.id, name: m.name })) };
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
      return discoveryFailure(400, { error: "No base URL configured" });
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
      Object.assign(headers, await googleAuthHeadersForVertex(conn.apiKey, baseUrl));
    }

    // Anthropic requires version header for models endpoint
    if (conn.provider === "anthropic") {
      headers["anthropic-version"] = "2023-06-01";
    }

    // Special handling for local image gen services
    const imageSource = conn.provider === "image_generation" ? resolveImageGenerationSource(conn as any, baseUrl) : "";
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
        return providerFailure(
          accountRes.status,
          `Stability AI returned ${accountRes.status}: ${sanitizeProviderBody(body)}`,
        );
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
          return providerFailure(res.status, `Stability AI returned ${res.status}: ${sanitizeProviderBody(body)}`);
        }

        const text = await res.text();
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          return discoveryFailure(502, {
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
      const signal = AbortSignal.timeout(DISCOVERY_DEADLINE_MS);
      const checkpoints = await fetchComfyUiLoaderModelNames(
        baseUrl,
        "CheckpointLoaderSimple",
        "ckpt_name",
        extraHeaders,
        policy,
        signal,
      );
      if (!checkpoints.names) {
        return checkpoints.ok
          ? discoveryFailure(502, { error: "ComfyUI did not return checkpoint model metadata" })
          : providerFailure(checkpoints.status, `ComfyUI returned ${checkpoints.status}`);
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
        signal,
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
        signal,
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
        return providerFailure(res.status, `Arli AI returned ${res.status}: ${sanitizeProviderBody(await res.text())}`);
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
        return providerFailure(res.status, `SD Web UI returned ${res.status}`);
      }
      const sdModels = (await res.json()) as Array<{ title?: string; model_name?: string }>;
      return {
        models: sdModels
          .map((m) => ({ id: m.title ?? m.model_name ?? "", name: m.title ?? m.model_name ?? "" }))
          .filter((m) => m.id),
      };
    }

    if (conn.provider === "image_generation" && isNanoGptBaseUrl(baseUrl)) {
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
        return providerFailure(res.status, `Provider returned ${res.status}: ${sanitizeProviderBody(body)}`);
      }
      const text = await res.text();
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return discoveryFailure(502, {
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
        return providerFailure(res.status, `OpenRouter returned ${res.status}: ${sanitizeProviderBody(body)}`);
      }
      const text = await res.text();
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return discoveryFailure(502, {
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
        return providerFailure(res.status, `SpicyAPI returned ${res.status}: ${sanitizeProviderBody(text)}`);
      }
      try {
        return { models: normalizeSpicyApiImageModels(JSON.parse(text)) };
      } catch {
        return discoveryFailure(502, { error: `Failed to fetch models: ${sanitizeProviderBody(text)}` });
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
        return providerFailure(res.status, `Venice returned ${res.status}: ${sanitizeProviderBody(body)}`);
      }
      const text = await res.text();
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        return discoveryFailure(502, {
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
        return providerFailure(res.status, `Horde returned ${res.status}: ${sanitizeProviderBody(body)}`);
      }
      const text = await res.text();
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        return discoveryFailure(502, {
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
    if (conn.provider === "google" || conn.provider === "google_vertex") {
      const vertex = conn.provider === "google_vertex";
      const collected: unknown[] = [];
      const signal = AbortSignal.timeout(DISCOVERY_DEADLINE_MS);
      let pageToken = "";
      for (let page = 0; page < 20; page++) {
        const pageUrl = vertex
          ? buildGoogleModelsPageUrl(buildGoogleVertexModelUrl(baseUrl, "", "models"), "", pageToken, 100)
          : buildGoogleModelsPageUrl(baseUrl, provider?.modelsEndpoint ?? "/models", pageToken);
        const pageRes = await safeFetch(pageUrl, {
          headers,
          policy: {
            allowLocal: isProviderLocalUrlsEnabled(),
            allowLoopback: true,
            allowMdns: true,
            allowedProtocols: ["https:", "http:"],
            flagName: "PROVIDER_LOCAL_URLS_ENABLED",
          },
          signal,
          maxResponseBytes: 5 * 1024 * 1024,
          decodeCompressedResponse: true,
        });
        if (!pageRes.ok) {
          // Vertex refuses every API key here, also one that works for replies.
          if (vertex && pageRes.status === 401 && "x-goog-api-key" in headers) {
            return { models: MODEL_LISTS.google_vertex.map((m) => ({ id: m.id, name: m.name })), builtIn: true };
          }
          const body = await pageRes.text();
          return providerFailure(pageRes.status, `Provider returned ${pageRes.status}: ${sanitizeProviderBody(body)}`);
        }
        const pageText = await pageRes.text();
        let pageJson: { models?: unknown[]; publisherModels?: unknown[]; nextPageToken?: string };
        try {
          pageJson = JSON.parse(pageText) as typeof pageJson;
        } catch {
          return discoveryFailure(502, {
            error: `Failed to fetch models: ${sanitizeProviderBody(pageText)}`,
          });
        }
        const listed = vertex ? pageJson.publisherModels : pageJson.models;
        if (Array.isArray(listed)) collected.push(...listed);
        pageToken = typeof pageJson.nextPageToken === "string" ? pageJson.nextPageToken : "";
        if (!pageToken) break;
      }
      if (pageToken) {
        // Never report a silently truncated catalog as success.
        return discoveryFailure(502, {
          error: "Google returned more model pages than expected; refusing to show a truncated list.",
        });
      }
      return { models: normalizeModelsResponse(conn.provider, { [vertex ? "publisherModels" : "models"]: collected }) };
    }

    // A voice Model at NanoGPT or OpenRouter picks from its speech models; `/models` lists none of them (#11356).
    if (conn.provider === "audio" && listsVoicesPerModel(baseUrl)) {
      try {
        return { models: await speechCatalog(baseUrl, conn.apiKey) };
      } catch (error) {
        if (error instanceof SpeechListError) return modelListFailure(error.status, error.message);
        throw error;
      }
    }

    const modelsUrl = buildConnectionTestCatalogUrl(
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
      return modelListFailure(res.status, `Provider returned ${res.status}: ${sanitizeProviderBody(body)}`);
    }

    const text = await res.text();
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return discoveryFailure(502, {
        error: `Failed to fetch models: ${sanitizeProviderBody(text)}`,
      });
    }

    const mistralVoice = conn.provider === "audio" && isMistralBaseUrl(baseUrl);
    const models = normalizeModelsResponse(conn.provider, json).filter(
      (model) =>
        !isEndingOpenAiTtsModel(baseUrl, model.id) &&
        // Mistral lists every model together; a voice Model picks from the ones that speak.
        (!mistralVoice || !!model.outputModalities?.includes("speech")),
    );
    // NanoGPT and OpenRouter list their speech models apart, so Voice found none in the account's list (#11356).
    if (conn.provider === "nanogpt" || conn.provider === "openrouter") {
      try {
        if (listsVoicesPerModel(baseUrl)) models.push(...(await speechCatalog(baseUrl, conn.apiKey)));
      } catch (error) {
        logger.warn(error, "[%s] could not read the speech model list", conn.provider);
      }
    }
    // None of xAI's lists names its speech model, so Voice found nothing in the account's list (#11370).
    if (conn.provider === "xai") {
      const listed = new Set(models.map((model) => model.id));
      for (const { id, name } of XAI_SPEECH_MODELS) {
        if (!listed.has(id)) models.push({ id, name, outputModalities: ["audio"] });
      }
    }
    return { models };
  } catch (err) {
    // The request was never sent, so nothing says that the provider is out of reach.
    if (isRefusedHeaderValue(err)) {
      logger.warn(err, "Model discovery was not sent for connection %s", conn.id ?? "(unsaved)");
      return discoveryFailure(502, { error: `Failed to fetch models: ${errorMessageWithReason(err)}` });
    }
    // Node's fetch hides socket/DNS failures in Error.cause. Keep the code (or without one the reason, see
    // error-reason.ts) visible without exposing provider headers, credentials or response bodies.
    const cause = err instanceof Error ? err.cause : undefined;
    const code =
      isRecord(cause) && typeof cause.code === "string" && /^[A-Z0-9_]+$/.test(cause.code) ? cause.code : undefined;
    const detail = err instanceof Error ? err.message : "Unknown error";
    // Only the phone app cannot start programs: there the Engine runs on the phone, so no server is named. The app's
    // code is the nearest of Node's and its message says more, such as which permission to allow, so a phone shows both.
    const onPhone = !getHostCapabilities().childProcesses;
    const said = onPhone
      ? errorMessageWithReason(err).replace(/\.$/u, "")
      : code
        ? detail
        : errorMessageWithReason(err);
    const advice = onPhone
      ? "The connection is made from this device; check that the provider is reachable from it."
      : "The connection is made from the Marinara server; check that the provider is reachable there.";
    const error = `Failed to fetch models: ${said}${code ? ` (${code})` : ""}. ${advice}`;
    // A saved Connection that gets no answer is marked unreachable (the Connections page says so) and only its
    // first failure in a row is a warning; repeats until it answers again go to debug, not a log line each time.
    const key = conn.id && !detail.startsWith("Refused to fetch") ? reachabilityKey(conn) : null;
    const first = key ? noteUnreachable(key, unreachableReasonOf(err), error, conn.baseUrl).first : true;
    if (conn.id && first) logger.warn(err, "Model discovery failed for connection %s", conn.id);
    else logger.debug(err, "Model discovery failed");
    const blocked = detail.startsWith("Refused to fetch");
    const rawFlagName = blocked && err instanceof Error ? (err as { flagName?: unknown }).flagName : undefined;
    const blockedFlag = typeof rawFlagName === "string" ? rawFlagName : undefined;
    return discoveryFailure(502, {
      error,
      // Nothing answered: the live check reads this instead of guessing from the text.
      // A policy refusal ("Refused to fetch ...") never left the server, so it is not "no answer".
      ...(blocked ? { blocked: true, ...(blockedFlag ? { blockedFlag } : {}) } : { unreachable: true }),
    });
  }
}

/** The same fetch with a failure read into the result (background refresh, move catalogs, live check). */
export async function discoverQuietly(conn: Parameters<typeof discoverConnectionModels>[0]) {
  const discovered = await discoverConnectionModels(conn);
  if ("failure" in discovered) {
    const { status: code, body, providerStatus } = discovered.failure;
    const error = String(body?.error ?? "Model list request failed");
    const unreachable = body?.unreachable === true;
    const blocked = body?.blocked === true;
    const blockedFlag = typeof body?.blockedFlag === "string" ? body.blockedFlag : undefined;
    const status = providerStatus ?? (Number(unreachable || blocked ? 0 : code) || undefined);
    const transient = providerStatus === 429 || (providerStatus ?? 0) >= 500;
    return { ok: false as const, status, error, unreachable, blocked, blockedFlag, transient };
  }
  return { ok: true as const, ...discovered };
}

// The usual local model servers on this machine, for the This device card. Loopback only, fixed ports, one
// read-only GET each; off when local addresses are off, as such an account could not be added then.
export async function probeLocalModelServers() {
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
