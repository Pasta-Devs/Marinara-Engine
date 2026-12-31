import { decryptCustomHeaders } from "../../utils/stored-secrets.js";
import {
  DEFAULT_GOOGLE_VIDEO_MODEL,
  DEFAULT_KLING_VIDEO_BASE_URL,
  DEFAULT_KLING_VIDEO_MODEL,
  VIDEO_DEFAULTS_STORAGE_KEY,
  createDefaultVideoGenerationProfile,
  fitVideoDuration,
  getKlingVideoModelLimits,
  inferVideoSource,
  resolveKlingVideoModelDefaults,
  resolveOpenRouterVideoModelDefaults,
  normalizeVideoGenerationProfile,
  type VideoAspectRatio,
  type VideoGenerationDefaultsProfile,
  type VideoResolution,
} from "@marinara-engine/shared";
import {
  openRouterVideoLimits,
  resolveVideoReferencePublicUploadOptions,
  runsGeminiOmni,
  type VideoReferencePublicUploadOptions,
} from "./video-generation.js";
import { getSceneVideoPromptLimits, type SceneVideoPromptLimits } from "./prompt-context.js";
import { parseJsonRecord } from "../../utils/large-json.js";

const DEFAULT_GEMINI_OMNI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_GOOGLE_VEO_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_XAI_VIDEO_MODEL = "grok-imagine-video-1.5";
const DEFAULT_XAI_VIDEO_BASE_URL = "https://api.x.ai/v1";
const DEFAULT_OPENROUTER_VIDEO_MODEL = "google/veo-3.1";
const DEFAULT_OPENROUTER_VIDEO_BASE_URL = "https://openrouter.ai/api/v1";
const DEFAULT_NANOGPT_VIDEO_BASE_URL = "https://nano-gpt.com/api";
const DEFAULT_ATLAS_CLOUD_VIDEO_MODEL = "google/veo3.1/text-to-video";
const DEFAULT_ATLAS_CLOUD_VIDEO_BASE_URL = "https://api.atlascloud.ai/api/v1";
const DEFAULT_SEEDANCE_VIDEO_MODEL = "seedance-2-0";
const DEFAULT_SEEDANCE_VIDEO_BASE_URL = "https://api.seedance2.ai";
const DEFAULT_COMFYUI_VIDEO_BASE_URL = "http://127.0.0.1:8188";
const DEFAULT_SWARMUI_VIDEO_BASE_URL = "http://127.0.0.1:7801";

interface VideoRuntimeConnection {
  baseUrl?: string | null;
  apiKey?: string | null;
  model?: string | null;
  defaultParameters?: unknown;
  videoGenerationSource?: string | null;
  videoService?: string | null;
  comfyuiWorkflow?: string | null;
}

interface ActiveVideoDefaults {
  durationSeconds: number;
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
  fps?: number;
}

export interface GameVideoRuntime {
  source: string;
  serviceHint: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  comfyWorkflow?: string;
  comfyLoras: VideoGenerationDefaultsProfile["comfyui"]["loras"];
  comfyFps?: number;
  /** Non-secret extra HTTP headers for local-backend requests (ComfyUI, SwarmUI). */
  customHeaders?: Record<string, string>;
  /** Model-specific Atlas Cloud inputs saved for the connection's selected model. */
  atlasModelOptions?: Record<string, unknown>;
  resolution?: VideoResolution;
  promptLimits: SceneVideoPromptLimits;
  /** The length the model makes for the one asked for. */
  fitDuration: (seconds: number) => number;
  publicReferenceUpload: VideoReferencePublicUploadOptions | null;
  activeDefaults: ActiveVideoDefaults;
  videoDefaults: VideoGenerationDefaultsProfile;
  hasStoredDefaults: boolean;
}

export function resolveGameVideoRuntime(connection: VideoRuntimeConnection): GameVideoRuntime {
  const defaultsRoot = parseJsonRecord(connection.defaultParameters);
  const hasStoredDefaults = Object.prototype.hasOwnProperty.call(defaultsRoot, VIDEO_DEFAULTS_STORAGE_KEY);
  const videoDefaults = hasStoredDefaults
    ? normalizeVideoGenerationProfile(defaultsRoot[VIDEO_DEFAULTS_STORAGE_KEY]).profile
    : createDefaultVideoGenerationProfile();
  const explicitSource = connection.videoGenerationSource || connection.videoService || "";
  const source =
    explicitSource ||
    (videoDefaults.service !== "gemini_omni"
      ? videoDefaults.service
      : inferVideoSource(connection.model || "", connection.baseUrl || ""));
  const rawServiceHint = connection.videoService || source;
  const serviceHint =
    source === "swarmui"
      ? "swarmui"
      : rawServiceHint === "google_ai_studio"
        ? inferVideoSource(connection.model || "", connection.baseUrl || "")
        : rawServiceHint;
  const isXai = source === "xai" || serviceHint === "xai";
  const isGeminiOmni = source === "gemini_omni" || serviceHint === "gemini_omni";
  const isGoogleVeo = source === "google_veo" || serviceHint === "google_veo";
  const isNanoGpt = source === "nanogpt";
  const isOpenRouter = !isNanoGpt && (source === "openrouter" || serviceHint === "openrouter");
  const isAtlas = source === "atlas" || serviceHint === "atlas";
  const isSeedance = source === "seedance" || serviceHint === "seedance";
  const isKling = source === "kling" || serviceHint === "kling";
  const isSwarmUi = source === "swarmui" || serviceHint === "swarmui";
  const isComfyUi = source === "comfyui" || serviceHint === "comfyui" || isSwarmUi;
  const openRouterLimits = isOpenRouter
    ? openRouterVideoLimits(
        connection.baseUrl || DEFAULT_OPENROUTER_VIDEO_BASE_URL,
        connection.model || DEFAULT_OPENROUTER_VIDEO_MODEL,
      )
    : null;
  if (isOpenRouter || isNanoGpt) {
    videoDefaults.openrouter = resolveOpenRouterVideoModelDefaults(
      isNanoGpt ? "" : (connection.model ?? ""),
      videoDefaults.openrouter,
      openRouterLimits,
    );
  }
  const klingLimits = isKling ? getKlingVideoModelLimits(connection.model ?? "") : null;
  if (isKling) videoDefaults.kling = resolveKlingVideoModelDefaults(connection.model ?? "", videoDefaults.kling);
  const activeDefaults = isXai
    ? videoDefaults.xai
    : isGoogleVeo
      ? videoDefaults.googleVeo
      : isNanoGpt
        ? videoDefaults.openrouter
        : isOpenRouter
          ? videoDefaults.openrouter
          : isAtlas
            ? videoDefaults.atlas
            : isSeedance
              ? videoDefaults.seedance
              : isKling
                ? videoDefaults.kling
                : isComfyUi
                  ? videoDefaults.comfyui
                  : videoDefaults.geminiOmni;
  const resolution = isXai
    ? videoDefaults.xai.resolution
    : isGoogleVeo
      ? videoDefaults.googleVeo.resolution
      : isNanoGpt
        ? videoDefaults.openrouter.resolution
        : isOpenRouter
          ? videoDefaults.openrouter.resolution
          : isAtlas
            ? videoDefaults.atlas.resolution
            : isSeedance
              ? videoDefaults.seedance.resolution
              : isKling
                ? videoDefaults.kling.resolution
                : isComfyUi
                  ? videoDefaults.comfyui.resolution
                  : videoDefaults.geminiOmni.resolution;
  const runsOmni =
    activeDefaults === videoDefaults.geminiOmni || (isGoogleVeo && runsGeminiOmni("google_veo", connection.model));
  const listedDurations = openRouterLimits?.durations ?? klingLimits?.durations ?? [];
  const minDurationSeconds = listedDurations[0] ?? (runsOmni ? 3 : isGoogleVeo || isSeedance ? 4 : 1);
  const maxDurationSeconds = listedDurations.at(-1) ?? (isXai || isSeedance || runsOmni ? 15 : isGoogleVeo ? 8 : 60);

  return {
    source,
    serviceHint,
    baseUrl:
      connection.baseUrl ||
      (isXai
        ? DEFAULT_XAI_VIDEO_BASE_URL
        : isGoogleVeo
          ? DEFAULT_GOOGLE_VEO_BASE_URL
          : isNanoGpt
            ? DEFAULT_NANOGPT_VIDEO_BASE_URL
            : isOpenRouter
              ? DEFAULT_OPENROUTER_VIDEO_BASE_URL
              : isAtlas
                ? DEFAULT_ATLAS_CLOUD_VIDEO_BASE_URL
                : isSeedance
                  ? DEFAULT_SEEDANCE_VIDEO_BASE_URL
                  : isKling
                    ? DEFAULT_KLING_VIDEO_BASE_URL
                    : isSwarmUi
                      ? DEFAULT_SWARMUI_VIDEO_BASE_URL
                      : isComfyUi
                        ? DEFAULT_COMFYUI_VIDEO_BASE_URL
                        : DEFAULT_GEMINI_OMNI_BASE_URL),
    apiKey: connection.apiKey || "",
    model:
      connection.model ||
      (isXai
        ? DEFAULT_XAI_VIDEO_MODEL
        : isGoogleVeo
          ? DEFAULT_GOOGLE_VIDEO_MODEL
          : isNanoGpt
            ? ""
            : isOpenRouter
              ? DEFAULT_OPENROUTER_VIDEO_MODEL
              : isAtlas
                ? DEFAULT_ATLAS_CLOUD_VIDEO_MODEL
                : isSeedance
                  ? DEFAULT_SEEDANCE_VIDEO_MODEL
                  : isKling
                    ? DEFAULT_KLING_VIDEO_MODEL
                    : isComfyUi
                      ? ""
                      : DEFAULT_GOOGLE_VIDEO_MODEL),
    comfyWorkflow: connection.comfyuiWorkflow || undefined,
    comfyLoras: isComfyUi ? videoDefaults.comfyui.loras : [],
    comfyFps: isComfyUi ? videoDefaults.comfyui.fps : undefined,
    customHeaders: decryptCustomHeaders(videoDefaults.customHeaders),
    atlasModelOptions: isAtlas
      ? videoDefaults.atlas.modelOptions[connection.model?.trim() || DEFAULT_ATLAS_CLOUD_VIDEO_MODEL]
      : undefined,
    resolution,
    promptLimits: isKling
      ? { ...getSceneVideoPromptLimits(false, true), finalPrompt: klingLimits?.promptMaxLength ?? null }
      : getSceneVideoPromptLimits(isXai, isGeminiOmni || runsOmni),
    fitDuration: (seconds) =>
      fitVideoDuration(
        Math.min(maxDurationSeconds, Math.max(minDurationSeconds, Math.trunc(seconds))),
        listedDurations,
      ),
    publicReferenceUpload: resolveVideoReferencePublicUploadOptions(isSeedance, videoDefaults.seedance),
    activeDefaults,
    videoDefaults,
    hasStoredDefaults,
  };
}
