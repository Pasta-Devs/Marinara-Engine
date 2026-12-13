// Provider requests: what the model list and the connection tests send a provider
// The addresses and headers they use, the local-address policy, the error text they show, the SwarmUI calls, and the
// default video addresses and models. Moved from routes/connections.routes.ts (#10605).
import {
  IMAGE_DEFAULTS_STORAGE_KEY,
  VIDEO_DEFAULTS_STORAGE_KEY,
  chatRequestBaseUrl,
  inferImageSource,
  inferVideoSource,
  normalizeCustomRequestHeaders,
} from "@marinara-engine/shared";
import { isImageLocalUrlsEnabled, isProviderLocalUrlsEnabled } from "../../config/runtime-config.js";
import { openAiVoiceUrl } from "../../utils/openai-voice-url.js";
import { isRecord, parseJsonRecord } from "../../utils/large-json.js";
import { normalizeLoopbackUrl, safeFetch } from "../../utils/security.js";
import { decryptCustomHeaders } from "../../utils/stored-secrets.js";
import { resolveLocalBackendHeaders } from "../image/image-generation.js";
import { normalizeGoogleGenerativeLanguageBaseUrl } from "../llm/providers/google.provider.js";

const CONNECTION_TEST_ERROR_PREVIEW_CHARS = 2000;

const SWARMUI_CONTROL_REQUEST_TIMEOUT_MS = 15_000;
export const DEFAULT_COMFYUI_VIDEO_BASE_URL = "http://127.0.0.1:8188";
export const DEFAULT_SWARMUI_VIDEO_BASE_URL = "http://127.0.0.1:7801";
export const DEFAULT_GEMINI_OMNI_VIDEO_MODEL = "gemini-omni-flash-preview";
export const DEFAULT_GEMINI_OMNI_VIDEO_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_GOOGLE_VEO_VIDEO_MODEL = "veo-3.1-generate-preview";
export const DEFAULT_GOOGLE_VEO_VIDEO_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_XAI_VIDEO_MODEL = "grok-imagine-video-1.5";
export const DEFAULT_XAI_VIDEO_BASE_URL = "https://api.x.ai/v1";
export const DEFAULT_OPENROUTER_VIDEO_MODEL = "google/veo-3.1";
export const DEFAULT_OPENROUTER_VIDEO_BASE_URL = "https://openrouter.ai/api/v1";
export const DEFAULT_NANOGPT_VIDEO_BASE_URL = "https://nano-gpt.com/api";
export const DEFAULT_ATLAS_CLOUD_VIDEO_MODEL = "google/veo3.1/text-to-video";
export const DEFAULT_ATLAS_CLOUD_VIDEO_BASE_URL = "https://api.atlascloud.ai/api/v1";
export const DEFAULT_SEEDANCE_VIDEO_MODEL = "seedance-2-0";
export const DEFAULT_SEEDANCE_VIDEO_BASE_URL = "https://api.seedance2.ai";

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

export function formatProviderErrorBody(body: string): string {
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

export function resolveImageGenerationSource(conn: Record<string, unknown>, baseUrl: string): string {
  const explicitSource = typeof conn.imageGenerationSource === "string" ? conn.imageGenerationSource : "";
  // Older connections identify their backend only through imageService.
  const serviceHint = typeof conn.imageService === "string" ? conn.imageService : "";
  const model = typeof conn.model === "string" ? conn.model : "";
  return inferImageSource(explicitSource || serviceHint || model, baseUrl);
}

export function resolveVideoGenerationSource(conn: Record<string, unknown>, baseUrl: string): string {
  const explicitSource = typeof conn.videoGenerationSource === "string" ? conn.videoGenerationSource : "";
  // Older connections identify their backend only through videoService.
  const serviceHint = typeof conn.videoService === "string" ? conn.videoService : "";
  const model = typeof conn.model === "string" ? conn.model : "";
  return inferVideoSource(explicitSource || serviceHint || model, baseUrl);
}

export function localUrlPolicyForProvider(provider: string, imageSource: string) {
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

export async function createSwarmUiSession(
  baseUrl: string,
  apiKey: string,
  extraHeaders: Record<string, string> = {},
): Promise<string> {
  const result = await postSwarmUiJson(baseUrl, apiKey, "GetNewSession", {}, extraHeaders);
  const sessionId = isRecord(result) && typeof result.session_id === "string" ? result.session_id.trim() : "";
  if (!sessionId) throw new Error("SwarmUI did not return a session_id");
  return sessionId;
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

export function normalizeConnectionTestBaseUrl(baseUrl: string, provider: string): string {
  if (provider === "google") return normalizeGoogleGenerativeLanguageBaseUrl(baseUrl);
  if (provider !== "image_generation") return chatRequestBaseUrl(provider, baseUrl);
  try {
    return normalizeLoopbackUrl(baseUrl).replace(/\/+$/, "");
  } catch {
    return baseUrl;
  }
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

export function buildStabilityUrl(baseUrl: string, targetPath: string): string {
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

export function buildHordeUrl(baseUrl: string, targetPath: string): string {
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

export function hordeHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    apikey: apiKey.trim() || "0000000000",
    "Client-Agent": "Marinara-Engine",
  };
}
