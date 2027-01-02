// Connection tests: Test, the live access check, and the image, embedding, video, message and Claude plan tests
// Each answers with the result the editor shows, success or not. The route keeps the checks that answer 400 or 404.
// Moved from routes/connections.routes.ts (#10605).
import { connectionFailureMessage } from "./reachability.js";
import {
  acceptedReasoning,
  answeringModelId,
  APP_VERSION,
  BUILTIN_EMBEDDING_CONNECTION_ID,
  DEFAULT_GOOGLE_VIDEO_MODEL,
  LOCAL_SIDECAR_CONNECTION_ID,
  MODEL_LISTS,
  PROVIDERS,
  VIDEO_DEFAULTS_STORAGE_KEY,
  chatRequestBaseUrl,
  createDefaultVideoGenerationProfile,
  DEFAULT_KLING_VIDEO_BASE_URL,
  DEFAULT_KLING_VIDEO_MODEL,
  decisionTestTimeoutMs,
  imageServiceEnd,
  imageServiceEndMessage,
  inferVideoSource,
  isGeminiArgonOrCarbonModel,
  supportsGeminiXhighThinking,
  isMistralAdjustableReasoningModel,
  isOpenAIGpt6Model,
  localAuthProviderBaseUrl,
  normalizeVideoGenerationProfile,
  type ConnectionTestAuthErrorCode,
  isTagPromptImageService,
  proxyErrorFromReply,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logDebugOverride, logDebugOverrideError, logger } from "../../lib/logger.js";
import { ttsCatalogHeaders } from "../audio/tts-catalog-headers.js";
import { cleanApiKey, decryptConnectionKey } from "../../utils/crypto.js";
import { errorMessageWithReason } from "../../utils/error-reason.js";
import { isRecord, parseJsonRecord } from "../../utils/large-json.js";
import { requestHeadersWithDefaultUserAgent, safeFetch } from "../../utils/security.js";
import { decryptCustomHeaders } from "../../utils/stored-secrets.js";
import { resolveDecisionConnection } from "../decision/decision-connection.js";
import { connectionChatTarget, probeDecisionSlot } from "../decision/sidecar-decision.backend.js";
import { askNoulQuestions } from "../decision/system-one.client.js";
import { describeEmptyModelResponse, sentOutputBudget } from "../generation/empty-response-reason.js";
import { resolveStoredChatOptions, resolveStoredMaxTokens } from "../generation/generation-parameters.js";
import { fetchComfyUi } from "../image/comfyui-routes.js";
import { buildFalImageUrl } from "../image/fal-image.js";
import { buildHordeUrl, buildStabilityUrl, hordeHeaders } from "../image/image-generation.js";
import { resolveConnectionImageDefaults, resolveConnectionImageQuality } from "../image/image-generation-defaults.js";
import { buildSpicyApiUrl } from "../image/spicyapi-image.js";
import type { LLMUsage } from "../llm/base-provider.js";
import { getOpenAIChatGPTAuth } from "../llm/openai-chatgpt-auth.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import { claudeCodeExecutableOption } from "../llm/providers/claude-subscription/installed-cli.js";
import { claudeCodeEnv } from "../llm/providers/claude-subscription/process-env.js";
import { stopIfClaudeCodeExposesMcp } from "../llm/providers/claude-subscription.provider.js";
import { isGlm53MandatoryReasoningModel } from "../llm/providers/glm-request-compat.js";
import { buildGoogleVertexModelUrl, googleAuthHeadersForVertex } from "../llm/providers/google.provider.js";
import { buildAtlasCloudTestReferenceImage } from "../media/atlas-cloud-video-schema.js";
import { resolveConnectionTestEmbeddingSource } from "../memory-recall-embedding.js";
import type { ConnectionAccountRow } from "../storage/connection-accounts.storage.js";
import type { createConnectionsStorage } from "../storage/connections.storage.js";
import { checkKlingKey, KlingApiError } from "../video/kling-video.js";
import { normalizeVideoService } from "../video/video-generation.js";
import { discoverQuietly, type KeyedConnection } from "./model-discovery.js";
import { isProviderRefused } from "./provider-permission.js";
import {
  DEFAULT_ATLAS_CLOUD_VIDEO_BASE_URL,
  DEFAULT_ATLAS_CLOUD_VIDEO_MODEL,
  DEFAULT_COMFYUI_VIDEO_BASE_URL,
  DEFAULT_GEMINI_OMNI_VIDEO_BASE_URL,
  DEFAULT_GOOGLE_VEO_VIDEO_BASE_URL,
  DEFAULT_NANOGPT_VIDEO_BASE_URL,
  DEFAULT_OPENROUTER_VIDEO_BASE_URL,
  DEFAULT_OPENROUTER_VIDEO_MODEL,
  DEFAULT_SEEDANCE_VIDEO_BASE_URL,
  DEFAULT_SEEDANCE_VIDEO_MODEL,
  DEFAULT_SWARMUI_VIDEO_BASE_URL,
  DEFAULT_XAI_VIDEO_BASE_URL,
  DEFAULT_XAI_VIDEO_MODEL,
  buildConnectionTestCatalogUrl,
  createSwarmUiSession,
  formatProviderErrorBody,
  localBackendDiscoveryHeaders,
  localUrlPolicyForProvider,
  normalizeConnectionTestBaseUrl,
  resolveImageGenerationSource,
  resolveVideoGenerationSource,
} from "./provider-requests.js";

type ConnectionsStorage = ReturnType<typeof createConnectionsStorage>;

function connectionTestAuthError(status: number): ConnectionTestAuthErrorCode | undefined {
  return status === 401 || status === 403 ? "AUTH_REJECTED" : undefined;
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

/**
 * OpenRouter's and NanoGPT's catalogs are public, so `/models` accepts any key; the key is checked on an endpoint that
 * needs it. Vertex's catalog says nothing about the project, location and model of a reply and refuses API keys, so
 * there the check counts the tokens of one word, which is free.
 * https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/get-token-count
 */
export function buildKeyCheck(
  provider: string,
  baseUrl: string,
  model?: string | null,
): { url: string; method: string; body?: string } | null {
  const base = baseUrl.replace(/\/+$/, "");
  if (provider === "google_vertex") {
    return {
      url: buildGoogleVertexModelUrl(base, model || MODEL_LISTS.google_vertex[0]!.id, "countTokens"),
      method: "POST",
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "test" }] }] }),
    };
  }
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
  // The endpoints `buildKeyCheck` asks.
  if (providerId === "openrouter" || providerId === "nanogpt") headers["x-api-key"] = apiKey ?? "";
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

function getStoredVideoDefaults(raw: unknown) {
  const root = parseJsonRecord(raw);
  return normalizeVideoGenerationProfile(root[VIDEO_DEFAULTS_STORAGE_KEY]).profile;
}

// Test connection (sends a tiny ping to the API)
export async function testConnection(storage: ConnectionsStorage, conn: KeyedConnection, requestDebug: boolean) {
  const debugLog = (message: string, ...args: any[]) => logDebugOverride(requestDebug, message, ...args);
  const debugLogError = (err: unknown, message: string, ...args: any[]) =>
    logDebugOverrideError(requestDebug, err, message, ...args);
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

    const imageSource = conn.provider === "image_generation" ? resolveImageGenerationSource(conn as any, baseUrl) : "";
    // A service that ended still answers the key check below.
    const serviceEnd = conn.provider === "image_generation" ? imageServiceEnd(imageSource, baseUrl) : null;
    if (serviceEnd?.ended) {
      return {
        success: false,
        message: imageServiceEndMessage(serviceEnd),
        latencyMs: Date.now() - start,
        modelName: null,
      };
    }
    if (conn.provider === "video_generation") {
      const videoAddress = conn.baseUrl || "";
      if (resolveVideoGenerationSource(conn as any, videoAddress) === "kling") {
        // Kling's account page is free, so this checks the key without making a clip.
        try {
          await checkKlingKey(videoAddress, conn.apiKey || "");
        } catch (err) {
          if (!(err instanceof KlingApiError)) throw err;
          return {
            success: false,
            message: err.message,
            errorCode: connectionTestAuthError(err.status),
            latencyMs: Date.now() - start,
            modelName: null,
          };
        }
        return {
          success: true,
          message: "Kling accepted the API key. Use Test video to make a clip with your units.",
          latencyMs: Date.now() - start,
          modelName: conn.model,
        };
      }
      return {
        success: true,
        message: "Video generation connection configured. Use Test video to verify MP4 generation.",
        latencyMs: Date.now() - start,
        modelName: conn.model,
      };
    }
    baseUrl = normalizeConnectionTestBaseUrl(baseUrl, conn.provider);
    // image_generation has no standard modelsEndpoint — use provider-specific checks
    let testUrl: string;
    let comfyUiRoute: string | undefined;
    if (conn.provider === "image_generation" && imageSource === "novelai") {
      return {
        success: true,
        message: "NovelAI connection configured. Use 'Test image' to verify generation works.",
        latencyMs: Date.now() - start,
        modelName: conn.model,
      };
    } else if (conn.provider === "image_generation" && imageSource === "zai") {
      return {
        success: true,
        message: "Z.AI connection configured. Use 'Test image' to verify generation works.",
        latencyMs: Date.now() - start,
        modelName: conn.model,
      };
    } else if (conn.provider === "image_generation" && imageSource === "fal") {
      if (!conn.apiKey?.trim()) throw new Error("fal.ai requires an API key");
      buildFalImageUrl(baseUrl, conn.model);
      return {
        success: true,
        message: "fal.ai connection configured. Use Test image to verify your key and generate an image using credits.",
        latencyMs: Date.now() - start,
        modelName: conn.model,
      };
    } else if (conn.provider === "image_generation" && imageSource === "codex_chatgpt") {
      // Only reads the local login, so checking never uses the ChatGPT image allowance.
      const auth = await getOpenAIChatGPTAuth();
      const detail = auth.planType ? ` (${auth.planType})` : "";
      return {
        success: true,
        message: `ChatGPT login found via Codex auth${detail}. Use Test image to generate one image with your ChatGPT plan.`,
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
      comfyUiRoute = "/system_stats";
      testUrl = `${baseUrl}/api${comfyUiRoute}`;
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
        message: "RunPod endpoint configured. Use 'Test image' to verify generation works.",
        latencyMs: Date.now() - start,
        modelName: conn.model,
      };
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
    const keyCheck = buildKeyCheck(conn.provider, baseUrl, conn.model);
    if (keyCheck) testUrl = keyCheck.url;
    debugLog("[connections/test] provider=%s model=%s url=%s", conn.provider, conn.model ?? "", testUrl);
    const send = (url: string) =>
      safeFetch(url, {
        method: keyCheck?.method,
        body: keyCheck?.body,
        headers: requestHeadersWithDefaultUserAgent(testHeaders),
        policy: localUrlPolicyForProvider(conn.provider, imageSource),
        maxResponseBytes: 2 * 1024 * 1024,
        decodeCompressedResponse: true,
      });
    const res = comfyUiRoute ? await fetchComfyUi(baseUrl, comfyUiRoute, send) : await send(testUrl);
    const latencyMs = Date.now() - start;

    if (res.ok) {
      const message = ["Connection successful", serviceEnd && imageServiceEndMessage(serviceEnd)]
        .filter(Boolean)
        .join(". ");
      return { success: true, message, latencyMs, modelName: conn.model };
    } else {
      const body = await res.text();
      const detail = formatProviderErrorBody(body);
      debugLog("[connections/test] provider=%s url=%s returned %d: %s", conn.provider, testUrl, res.status, detail);
      return {
        success: false,
        message: `API returned ${res.status}: ${detail}`,
        errorCode: connectionTestAuthError(res.status),
        latencyMs,
        modelName: null,
      };
    }
  } catch (err) {
    debugLogError(err, "[connections/test] provider=%s failed", conn.provider);
    return {
      success: false,
      message: `Connection failed: ${errorMessageWithReason(err)}`,
      // Provider SDK errors carry the HTTP status; transport and local errors do not.
      errorCode: isRecord(err) && typeof err.status === "number" ? connectionTestAuthError(err.status) : undefined,
      latencyMs: Date.now() - start,
      modelName: null,
    };
  }
}

// A live check must not hang while the user types.
const CHECK_TIMEOUT_MS = 10_000;

// Live check while the user types an address or pastes a key, before anything is saved: does the
// server answer, and does the key work. Edit sends `accountId` so the saved key is used when no new one is typed.
export async function checkConnectionAccess(
  check: { provider: string; baseUrl?: string; apiKey?: string },
  account: ConnectionAccountRow | null,
) {
  const provider = account?.provider ?? check.provider;
  if (!Object.hasOwn(PROVIDERS, provider) || UNCHECKED_ACCESS_PROVIDERS.has(provider)) return { supported: false };
  const typedKey = cleanApiKey(check.apiKey ?? "");
  const baseUrl =
    check.baseUrl?.trim() || account?.baseUrl || PROVIDERS[provider as keyof typeof PROVIDERS].defaultBaseUrl || "";
  // The saved key only goes to the saved address, never to one that is half typed.
  const savedUrl = (account?.baseUrl || PROVIDERS[provider as keyof typeof PROVIDERS].defaultBaseUrl || "").replace(
    /\/+$/,
    "",
  );
  const useSavedKey = !!account && baseUrl.replace(/\/+$/, "") === savedUrl;
  const apiKey = typedKey || (account && useSavedKey ? decryptConnectionKey(account.apiKeyEncrypted ?? "") : "");
  if (!baseUrl) return { supported: true, reachable: false, keyOk: null, modelCount: null, status: null, error: null };
  // Nothing goes to a provider the person said no to on a phone, so there is nothing to say about its address.
  if (isProviderRefused(baseUrl)) return { supported: false };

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
  // A provider that refuses its model list may still accept the key for replies (Vertex), so its key check decides.
  const listRefused = !discovered.ok && (discovered.status === 401 || discovered.status === 403);
  const keyCheck =
    apiKey && (discovered.ok || listRefused)
      ? buildKeyCheck(provider, normalizeConnectionTestBaseUrl(baseUrl, provider))
      : null;
  if (!discovered.ok && !keyCheck) {
    const status = discovered.status ?? null;
    return {
      supported: true,
      // Any HTTP answer means the address is right; no answer means nothing listens there.
      reachable: !discovered.unreachable,
      blocked: discovered.blocked || undefined,
      blockedFlag: discovered.blocked ? discovered.blockedFlag : undefined,
      transient: discovered.transient || undefined,
      keyOk: apiKey && listRefused ? false : null,
      modelCount: null,
      status,
      error: discovered.error,
    };
  }

  // OpenRouter, NanoGPT and Vertex have their own check for the key.
  // A model list only proves the key at the provider's own address; a proxy or custom server may ignore keys.
  const defaultUrl = (PROVIDERS[provider as keyof typeof PROVIDERS].defaultBaseUrl || "").replace(/\/+$/, "");
  let keyOk: boolean | null =
    apiKey && defaultUrl && chatRequestBaseUrl(provider, baseUrl) === defaultUrl ? true : null;
  let status: number | null = null;
  if (keyCheck) {
    try {
      const res = await safeFetch(keyCheck.url, {
        method: keyCheck.method,
        body: keyCheck.body,
        headers: requestHeadersWithDefaultUserAgent(await providerKeyHeaders(provider, apiKey)),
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
    modelCount: discovered.ok && !discovered.builtIn ? discovered.models.length : null,
    status,
    error: keyOk === false ? `API returned ${status}` : null,
  };
}

// Test image generation — uses a broadly supported 1K square canvas
export async function testImageGeneration(conn: KeyedConnection, debugMode: boolean) {
  const { PROVIDERS } = await import("@marinara-engine/shared");
  const providerDef = PROVIDERS[conn.provider as keyof typeof PROVIDERS];
  const baseUrl = (conn.baseUrl || providerDef?.defaultBaseUrl || "").replace(/\/+$/, "");

  const { generateImage } = await import("../image/image-generation.js");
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
      debugMode,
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
      error: errorMessageWithReason(err),
    };
  }
}

// One tiny embedding call through the source semantic search uses (Embedding Connection, endpoint URL, model):
// the editor's Test embedding runs it, and the Embeddings picker runs it before it assigns a model.
export async function testEmbedding(db: DB, storage: ConnectionsStorage, conn: KeyedConnection) {
  const source = await resolveConnectionTestEmbeddingSource(db, conn);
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
      message: errorMessageWithReason(err),
      latencyMs: Date.now() - start,
      model,
      endpoint,
    };
  }
}

// Test video generation — generates a short fixed MP4
export async function testVideoGeneration(conn: KeyedConnection, debugMode: boolean) {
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
  const isKlingVideo = videoSource === "kling" || videoServiceHint === "kling";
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
                : isKlingVideo
                  ? DEFAULT_KLING_VIDEO_BASE_URL
                  : isSwarmUiVideo
                    ? DEFAULT_SWARMUI_VIDEO_BASE_URL
                    : isComfyUiVideo
                      ? DEFAULT_COMFYUI_VIDEO_BASE_URL
                      : providerDef?.defaultBaseUrl || DEFAULT_GEMINI_OMNI_VIDEO_BASE_URL)
  ).replace(/\/+$/, "");
  const videoModel =
    conn.model ||
    (isXaiVideo
      ? DEFAULT_XAI_VIDEO_MODEL
      : isGoogleVeoVideo
        ? DEFAULT_GOOGLE_VIDEO_MODEL
        : isOpenRouterVideo
          ? DEFAULT_OPENROUTER_VIDEO_MODEL
          : isNanoGptVideo
            ? ""
            : isAtlasVideo
              ? DEFAULT_ATLAS_CLOUD_VIDEO_MODEL
              : isSeedanceVideo
                ? DEFAULT_SEEDANCE_VIDEO_MODEL
                : isKlingVideo
                  ? DEFAULT_KLING_VIDEO_MODEL
                  : isComfyUiVideo
                    ? ""
                    : DEFAULT_GOOGLE_VIDEO_MODEL);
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
              : isKlingVideo
                ? defaults.kling
                : isComfyUiVideo
                  ? defaults.comfyui
                  : defaults.geminiOmni;

  const prompt =
    "Create a concise cinematic 16:9 game scene video: a plate of spaghetti with marinara sauce on a table, gentle steam rising, warm kitchen light, slow push-in camera, no text or logos.";

  const start = Date.now();
  try {
    const { generateVideo } = await import("../video/video-generation.js");
    // Image-to-video Atlas Cloud models reject a text-only request, so the test supplies a neutral first frame.
    const referenceImage = isAtlasVideo
      ? await buildAtlasCloudTestReferenceImage(videoModel, activeDefaults.aspectRatio)
      : null;
    const result = await generateVideo(videoSource, baseUrl, videoApiKey, videoServiceHint, {
      prompt,
      model: videoModel,
      referenceImage,
      debugMode,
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
                  : isKlingVideo
                    ? defaults.kling.resolution
                    : isComfyUiVideo
                      ? defaults.comfyui.resolution
                      : defaults.geminiOmni.resolution,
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
      error: errorMessageWithReason(err),
    };
  }
}

// Diagnose Claude (Subscription) — verifies which model the SDK actually
// billed against. The Claude Agent SDK can silently route a request to a
// smaller model (fast mode, post-rate-limit `cooldown` state, account-tier
// gating) without surfacing the swap to the caller. We send a tiny prompt
// through the SDK with the connection's own fast-mode setting (not
// forced off), then return the model(s) the SDK reports in `modelUsage`
// plus its `fast_mode_state` so the UI can show "you asked for X, the
// SDK billed Y."
export async function diagnoseClaudeSubscription(conn: KeyedConnection) {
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
          ...claudeCodeEnv("other"),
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
    errors.push(errorMessageWithReason(err));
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
}

// Test message — sends "hi" to the model and returns the response
/** Send test message waits this long for the whole one-line answer: room for a local model to load first. */
export const TEST_MESSAGE_TIMEOUT_MS = 120_000;

/**
 * Sends "hi" to the connection's model. The test has a time limit, and `signal` (the page closing the request,
 * as Cancel does) stops it early: a stuck model would otherwise spin with no limit and no way out.
 */
export async function testChatMessage(
  conn: KeyedConnection,
  baseUrl: string,
  requestDebug: boolean,
  signal?: AbortSignal,
  timeoutMs: number = TEST_MESSAGE_TIMEOUT_MS,
  makeProvider: typeof createLLMProvider = createLLMProvider,
) {
  const start = Date.now();
  const cancelled = new AbortController();
  const onCancel = () => cancelled.abort(signal?.reason);
  if (signal?.aborted) onCancel();
  else signal?.addEventListener("abort", onCancel, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    cancelled.abort(new DOMException("The test message timed out.", "TimeoutError"));
  }, timeoutMs);
  timer.unref?.();
  const expired = new Promise<never>((_resolve, reject) => {
    if (cancelled.signal.aborted) reject(cancelled.signal.reason);
    cancelled.signal.addEventListener("abort", () => reject(cancelled.signal.reason), { once: true });
  });
  expired.catch(() => undefined);
  const debugLog = (message: string, ...args: any[]) => logDebugOverride(requestDebug, message, ...args);
  const debugLogError = (err: unknown, message: string, ...args: any[]) =>
    logDebugOverrideError(requestDebug, err, message, ...args);
  const model = conn.model ?? "";
  const targetUrl = describeTestMessageTarget(conn.provider, baseUrl, model);
  // Closed in the finally when the test ends early, so a provider still holding its connection slot lets it go.
  let generation: AsyncGenerator<string, LLMUsage | void, unknown> | undefined;
  let finished = false;
  try {
    debugLog("[connections/test-message] provider=%s model=%s url=%s", conn.provider, model, targetUrl);
    const provider = makeProvider(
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
    // These models can spend the entire 200-token test budget on thinking. Leave room for a visible reply.
    const reasoningTest =
      acceptedReasoning(conn.provider, model)?.effortOff === false ||
      isGlm53MandatoryReasoningModel(model) ||
      isGeminiArgonOrCarbonModel(model) ||
      supportsGeminiXhighThinking(model) ||
      (conn.provider === "mistral" && isMistralAdjustableReasoningModel(answeringModelId("mistral", model)));
    const maxTokens = resolveStoredMaxTokens(conn.defaultParameters, reasoningTest ? 1024 : 200);
    let fullResponse = "";
    generation = provider.chat([{ role: "user", content: "hi" }], {
      model,
      ...storedOptions,
      temperature: storedOptions.temperature ?? 0.7,
      maxTokens,
      stream: false,
      signal: cancelled.signal,
    });
    // A provider that does not stop on its signal still lets the test end on time.
    const running = generation;
    const next = () => {
      const pending = running.next();
      pending.catch(() => undefined);
      return Promise.race([pending, expired]);
    };
    let step = await next();
    while (!step.done) {
      fullResponse += step.value;
      step = await next();
    }
    finished = true;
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
    debugLogError(
      err,
      "[connections/test-message] provider=%s model=%s url=%s failed",
      conn.provider,
      model,
      targetUrl,
    );
    if (timedOut) {
      return {
        success: false,
        response: "",
        latencyMs: Date.now() - start,
        error: `No answer within ${Math.round(timeoutMs / 1000)} seconds. The model or its server may be busy or stuck.`,
        errorCode: "TIMEOUT" as const,
        timeoutMs,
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
    signal?.removeEventListener("abort", onCancel);
    // An abandoned call (Cancel or timeout) is closed once its pending step settles, without waiting for it here,
    // so its admission slot is released instead of blocking background work on the connection until a restart.
    if (generation && !finished) void generation.return(undefined).catch(() => undefined);
  }
}
