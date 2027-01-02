import {
  getVideoGenTimeoutMs,
  getVideoReferencePublicBaseUrl,
  isDebugAgentsEnabled,
  readPositiveIntervalEnv,
} from "../../config/runtime-config.js";
import { saveGameSceneVideo } from "../../platform/game-scene-video-files.js";
import { newId } from "../../utils/id-generator.js";
import { trimmedStringOrNull as readString } from "../../utils/large-json.js";
import { GenerationTimeoutError } from "../../lib/app-error.js";
import { debugJson, logger, logDebugOverride } from "../../lib/logger.js";
import { publicHttpsFetch, safeFetch } from "../../utils/security.js";
import { notifyGenerationFallback } from "../generation/fallback-notification.js";
import {
  mediaProviderLaneKey,
  runInMediaProviderLane,
  runMediaGenerationRequest,
} from "../image/image-generation-queue.js";
import { runSharedGpuTurn } from "../generation/shared-gpu-turns.js";
import {
  fillSeeThroughPixels,
  fitNanoGPTReferences,
  NANOGPT_MAX_REQUEST_BYTES,
  resolveLocalBackendHeaders,
} from "../image/image-generation.js";
import {
  COMFY_CHARACTER_SLOTS,
  COMFY_LAST_FRAME_SLOT,
  COMFYUI_MAX_REFERENCE_IMAGES,
  comfyVideoPictures,
  comfyWorkflowTakesReference,
  numberedComfyReferencePlaceholder,
} from "../image/comfyui-reference-placeholders.js";
import { fetchComfyUi } from "../image/comfyui-routes.js";
import { buildAtlasCloudVideoRequest, runAtlasCloudPrediction } from "../media/atlas-cloud.js";
import {
  adaptAtlasCloudVideoRequest,
  atlasCloudVideoPictures,
  fetchAtlasCloudModelSchema,
} from "../media/atlas-cloud-video-schema.js";
import {
  keptModelList,
  MODEL_LIST_MAX_BYTES,
  MODEL_LIST_TIMEOUT_MS,
  modelListEntries,
  untilAborted,
} from "../media/kept-model-list.js";
import { generateToAPIsVideo, isToAPIsMediaUrl, ToAPIsSubmittedTaskError } from "../media/toapis-media.js";
import {
  buildComfyUiLoraWorkflowReplacements,
  DEFAULT_GOOGLE_VIDEO_MODEL,
  fitVideoDuration,
  fitResolution,
  getKlingVideoModelLimits,
  getOpenRouterVideoModelLimits,
  isAtHost,
  recordOrEmpty as asRecord,
} from "@marinara-engine/shared";

import type {
  VideoReferenceImage,
  VideoReferencePublicUploadExpiry,
  VideoReferencePublicUploadOptions,
  LtxDirectorPromptInput,
  VideoGenerationRequest,
  VideoGenerationResult,
  VideoModelLimits,
} from "@marinara-engine/shared";
import { requireProviderPermission } from "../connections/provider-permission.js";
import { requestEndpoint } from "../storage/connection-accounts.storage.js";
import {
  delayWithSignal,
  downloadHostedVideo,
  formatProviderError,
  hostedVideoJsonHeaders,
  isMp4Buffer,
  joinHostedVideoUrl,
  MAX_VIDEO_API_RESPONSE_BYTES,
  MAX_VIDEO_RESPONSE_BYTES,
  mp4Result,
  stripDataUrl,
} from "./hosted-video-request.js";
import { fitKlingPicture, generateKlingVideo } from "./kling-video.js";
import { characterPictureNote, withPictureNote, XAI_PROMPT_MAX_LENGTH } from "./prompt-context.js";
export type {
  VideoReferenceImage,
  VideoReferencePublicUploadOptions,
  VideoGenerationRequest,
} from "@marinara-engine/shared";
export { removeSavedVideoFromDisk } from "../../platform/game-scene-video-files.js";

const VIDEO_GEN_TIMEOUT = getVideoGenTimeoutMs();
const MAX_VIDEO_JSON_RESPONSE_BYTES = Math.ceil((MAX_VIDEO_RESPONSE_BYTES * 4) / 3) + 1024 * 1024;
const DEFAULT_XAI_VIDEO_MODEL = "grok-imagine-video-1.5";
const DEFAULT_OPENROUTER_VIDEO_MODEL = "google/veo-3.1";
const DEFAULT_ATLAS_CLOUD_VIDEO_MODEL = "google/veo3.1/text-to-video";
const DEFAULT_SEEDANCE_VIDEO_MODEL = "seedance-2-0";
const DEFAULT_GOOGLE_VEO_RESOLUTION = "720p";
const DEFAULT_XAI_VIDEO_RESOLUTION = "720p";
const DEFAULT_SEEDANCE_VIDEO_RESOLUTION = "720p";
const LITTERBOX_UPLOAD_URL = "https://litterbox.catbox.moe/resources/internals/api.php";
const LITTERBOX_EXPIRY_VALUES = new Set<VideoReferencePublicUploadExpiry>(["1h", "12h", "24h", "72h"]);

const GOOGLE_VEO_POLL_INTERVAL_MS = readPositiveIntervalEnv("GOOGLE_VEO_VIDEO_POLL_INTERVAL_MS", 10_000);
const XAI_POLL_INTERVAL_MS = readPositiveIntervalEnv("XAI_VIDEO_POLL_INTERVAL_MS", 5_000);
const OPENROUTER_POLL_INTERVAL_MS = readPositiveIntervalEnv("OPENROUTER_VIDEO_POLL_INTERVAL_MS", 10_000);
const NANOGPT_POLL_INTERVAL_MS = readPositiveIntervalEnv("NANOGPT_VIDEO_POLL_INTERVAL_MS", 5_000);
const SEEDANCE_POLL_INTERVAL_MS = readPositiveIntervalEnv("SEEDANCE_VIDEO_POLL_INTERVAL_MS", 10_000);

/** What a model takes beside the first frame of a clip. */
interface VideoPictureLimits {
  /** Whether the clip can end on a picture. */
  lastFrame: boolean;
  /** How many pictures of people go along with the first frame, without and with a last frame. */
  people: number;
  peopleWithLastFrame: number;
  /** The longest clip with any of these, where that is shorter than without. */
  maxSeconds?: number;
}

const FIRST_FRAME_ONLY: VideoPictureLimits = { lastFrame: false, people: 0, peopleWithLastFrame: 0 };
/** Gemini Omni's limit for a clip between two pictures or with pictures of people, whichever service runs it. */
const GEMINI_OMNI_PICTURES_MAX_SECONDS = 10;
/** Six pictures in all. Google documents a last frame and pictures of people only apart from each other. */
const GEMINI_OMNI_PICTURES: VideoPictureLimits = {
  lastFrame: true,
  people: 5,
  peopleWithLastFrame: 0,
  maxSeconds: GEMINI_OMNI_PICTURES_MAX_SECONDS,
};
/** docs.x.ai: only Grok Imagine Video 1.5 itself takes a last frame and references beside the first frame. */
const XAI_PICTURES_MODEL = /^grok-imagine-video-1\.5(?:-preview|-2026-05-30)?$/i;
const XAI_PICTURES: VideoPictureLimits = { lastFrame: true, people: 14, peopleWithLastFrame: 14 };
const XAI_PICTURES_RESOLUTIONS = ["480p", "720p"];

/** NanoGPT's models that take pictures of people beside a clip's frames, and how each wants to be asked. */
const NANOGPT_PEOPLE_MODELS = new Map([
  [
    "pruna-ai/p-video-2-pro/text-to-video",
    {
      people: 8,
      peopleWithLastFrame: 7,
      modeField: "generation_mode",
      // Its description names no tag, so these are plain words.
      tag: (index: number) => `reference image ${index + 1}`,
    },
  ],
  ["kling-4.0", { people: 9, peopleWithLastFrame: 0, modeField: "mode", tag: (index: number) => `@Image${index + 2}` }],
]);

type GoogleVeoImageEncoding = "inlineData" | "bytesBase64Encoded";
type GoogleVeoResolution = "720p" | "1080p";
type GoogleVeoDuration = 4 | 6 | 8;

class VideoGenerationDeadlineError extends GenerationTimeoutError {
  constructor(timeoutMs: number) {
    super("Video generation", timeoutMs, { task: "video", setting: "video" });
    this.name = "VideoGenerationDeadlineError";
  }
}

export async function generateVideo(
  source: string,
  baseUrl: string,
  apiKey: string,
  serviceHint: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  // The request deadline begins when the queued task starts; queue wait time is
  // governed separately by the shared media-generation queue. The provider lane
  // (#7662) comes first, so its waiters hold neither a connection turn nor a permit. The shared
  // GPU turn comes after the connection's queue and before the permit, so a clip waiting on a
  // busy shared GPU holds no permit, and one queued behind its connection holds no GPU turn.
  // Video lanes are their own keyspace: a minutes-long video must not hold up images.
  // Only the primary attempt holds the lane and permit: the fallback connection
  // queues after both are released, so a fallback never waits on another lane
  // while holding capacity that lane's request needs.
  try {
    return await runInMediaProviderLane({
      laneKey: mediaProviderLaneKey(`video:${resolveVideoService(source, serviceHint)}:${baseUrl.trim()}`, apiKey),
      signal: request.signal,
      task: () =>
        runMediaGenerationRequest({
          connectionKey: request.connectionKey ?? `${serviceHint || source}:${baseUrl}`,
          queue: request.queue === true,
          signal: request.signal,
          aroundPermit: (work) => runSharedGpuTurn("media", baseUrl, work, request.signal),
          task: () => generatePrimaryVideo(source, baseUrl, apiKey, serviceHint, { ...request, fallback: undefined }),
        }),
    });
  } catch (error) {
    const fallback = request.fallback;
    if (error instanceof ToAPIsSubmittedTaskError) throw error;
    if (!fallback || request.signal?.aborted) throw error;
    logger.warn(
      error,
      "[video-fallback] Primary video generation failed; retrying with connection %s (%s)",
      fallback.connectionId,
      fallback.model,
    );
    try {
      await (request.onFallback ?? notifyGenerationFallback)({
        category: "video",
        connectionId: fallback.connectionId,
        connectionName: fallback.connectionName,
        model: fallback.model,
      });
    } catch (noticeError) {
      logger.warn(noticeError, "[video-fallback] Failed to report fallback activation");
    }
    return generateVideo(fallback.source, fallback.baseUrl, fallback.apiKey, fallback.serviceHint, {
      ...request,
      fallback: undefined,
      model: fallback.model,
      comfyWorkflow: fallback.comfyWorkflow,
      comfyLoras: fallback.comfyLoras,
      customHeaders: fallback.customHeaders,
      atlasModelOptions: fallback.atlasModelOptions,
      fps: fallback.fps,
      connectionKey: fallback.connectionId,
    });
  }
}

function resolveVideoService(source: string, serviceHint: string): string {
  return normalizeVideoService(source) === "swarmui" || normalizeVideoService(source) === "nanogpt"
    ? normalizeVideoService(source)
    : normalizeVideoService(serviceHint || source);
}

/**
 * Whether a video connection, given as generateVideo receives it, sends a reference picture to its model. Only a
 * workflow without a slot for one is known not to: an Atlas Cloud model's schema is read when the clip is made.
 */
export function videoConnectionTakesReferencePicture(connection: {
  source: string;
  serviceHint: string;
  comfyWorkflow?: string;
}): boolean {
  const service = resolveVideoService(connection.source, connection.serviceHint);
  if (service !== "comfyui" && service !== "swarmui") return true;
  return comfyWorkflowTakesReference(
    connection.comfyWorkflow ?? "",
    service === "swarmui" ? ["reference_image"] : undefined,
  );
}

/**
 * What a connection's model takes beside a clip's first frame. Both generateVideo and `readVideoModelFit` read it here.
 * OpenRouter, NanoGPT and Atlas Cloud publish it for each model; a ComfyUI workflow says it with its slots.
 */
async function readVideoPictureLimits(
  service: string,
  baseUrl: string,
  apiKey: string,
  request: Pick<VideoGenerationRequest, "comfyWorkflow" | "lastFrameImage" | "model" | "publicReferenceUpload">,
): Promise<VideoPictureLimits> {
  const model = request.model?.trim() ?? "";
  if (runsGeminiOmni(service, model)) return GEMINI_OMNI_PICTURES;
  const maxSeconds = /gemini-omni/i.test(model) ? GEMINI_OMNI_PICTURES_MAX_SECONDS : undefined;
  switch (service) {
    case "google_veo":
      return { ...FIRST_FRAME_ONLY, lastFrame: true };
    case "xai":
      return XAI_PICTURES_MODEL.test(model || DEFAULT_XAI_VIDEO_MODEL) ? XAI_PICTURES : FIRST_FRAME_ONLY;
    case "openrouter": {
      const listed = (await fetchOpenRouterVideoModels(baseUrl, apiKey))?.get(
        (model || DEFAULT_OPENROUTER_VIDEO_MODEL).toLowerCase(),
      );
      const lastFrame = !listed || listed.pictures === "first_and_last_frame";
      return { ...FIRST_FRAME_ONLY, lastFrame, maxSeconds };
    }
    case "nanogpt": {
      const listed = (await loadNanoGptVideoModels(baseUrl, apiKey))?.get(model.toLowerCase());
      const { people, peopleWithLastFrame } = NANOGPT_PEOPLE_MODELS.get(model.toLowerCase()) ?? FIRST_FRAME_ONLY;
      return { lastFrame: listed?.lastFrame === true, people, peopleWithLastFrame, maxSeconds };
    }
    case "atlas": {
      const schema = await fetchAtlasCloudModelSchema(model || DEFAULT_ATLAS_CLOUD_VIDEO_MODEL);
      return schema ? { ...atlasCloudVideoPictures(model, schema), maxSeconds } : FIRST_FRAME_ONLY;
    }
    case "seedance":
      // Seedance reads pictures by public link only: one the picture has, or the temporary upload's.
      return {
        ...FIRST_FRAME_ONLY,
        lastFrame:
          !isToAPIsMediaUrl(baseUrl) &&
          (request.publicReferenceUpload?.enabled === true || !!request.lastFrameImage?.url?.trim()),
      };
    case "kling": {
      const limits = getKlingVideoModelLimits(model);
      const pictures = limits?.picturesWithPeople ?? 0;
      return {
        lastFrame: limits?.lastFrame !== false,
        people: Math.max(0, pictures - 1),
        peopleWithLastFrame: Math.max(0, pictures - 2),
      };
    }
    case "comfyui":
    case "swarmui":
      return comfyVideoPictures(request.comfyWorkflow ?? "", service === "swarmui");
    default:
      return FIRST_FRAME_ONLY;
  }
}

/**
 * The request with only the pictures its model takes, so that the clip is made where some can't go along. The last frame
 * goes before pictures of people. Pictures of people are fitted to what Kling's models read, whichever service runs them.
 */
async function keepPicturesTheModelTakes(
  service: string,
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationRequest> {
  const { lastFrameImage, characterImages = [], model } = request;
  if (!lastFrameImage && characterImages.length === 0) return request;
  const limits = request.referenceImage
    ? await untilAborted(readVideoPictureLimits(service, baseUrl, apiKey, request), request.signal)
    : FIRST_FRAME_ONLY;
  const lastFrame = limits.lastFrame ? lastFrameImage : null;
  const people = characterImages.slice(0, lastFrame ? limits.peopleWithLastFrame : limits.people);
  if (lastFrameImage && !lastFrame) {
    logger.info("[video-gen/%s] %s can't end this clip on a picture, so it goes out without one", service, model);
  }
  if (people.length < characterImages.length) {
    logger.info(
      "[video-gen/%s] %s takes %d of this clip's %d character pictures; the others are left out",
      service,
      model,
      people.length,
      characterImages.length,
    );
  }
  return {
    ...request,
    lastFrameImage: lastFrame,
    characterImages: /kling/i.test(model ?? "") ? await Promise.all(people.map(fitKlingPicture)) : people,
    ...((lastFrame || people.length > 0) && limits.maxSeconds
      ? { durationSeconds: Math.min(limits.maxSeconds, request.durationSeconds) }
      : {}),
  };
}

/**
 * What the connection's own model makes of a clip that starts from a picture, read where generateVideo reads it when the
 * clip is made: the seconds it gives for the ones asked for, whether the picture is the clip's first frame, and which
 * other pictures go along. OpenRouter, NanoGPT and Atlas Cloud publish this for each model.
 */
export async function readVideoModelFit(connection: {
  source: string;
  serviceHint: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  comfyWorkflow?: string;
  publicReferenceUpload?: VideoReferencePublicUploadOptions | null;
}): Promise<{
  fitSeconds: (seconds: number) => number;
  startsFromPicture: boolean;
  pictures: VideoPictureLimits;
}> {
  const { baseUrl, apiKey, model } = connection;
  const service = resolveVideoService(connection.source, connection.serviceHint);
  const pictures = await readVideoPictureLimits(service, baseUrl, apiKey, connection);
  if (service === "openrouter") {
    const listed = (await fetchOpenRouterVideoModels(baseUrl, apiKey))?.get(model.trim().toLowerCase());
    const durations = openRouterVideoLimits(baseUrl, model)?.durations ?? [];
    return {
      fitSeconds: (seconds) => fitVideoDuration(seconds, durations),
      startsFromPicture: listed?.pictures !== "reference" && listed?.pictures !== "none",
      pictures,
    };
  }
  if (service === "atlas") {
    const schema = await fetchAtlasCloudModelSchema(model);
    const requestBody = (durationSeconds: number) => {
      const input = {
        model,
        prompt: "",
        durationSeconds,
        aspectRatio: "16:9",
        referenceImageDataUrl: "data:",
      } as const;
      return schema ? adaptAtlasCloudVideoRequest(input, schema).body : buildAtlasCloudVideoRequest(input);
    };
    return {
      // A model without a length to choose has its own, which its schema doesn't say.
      fitSeconds: (seconds) => Number(requestBody(seconds).duration ?? seconds),
      startsFromPicture: ["image", "image_url", "images"].some((key) => key in requestBody(1)),
      pictures,
    };
  }
  return {
    fitSeconds: (seconds) => seconds,
    startsFromPicture: videoConnectionTakesReferencePicture(connection),
    pictures,
  };
}

async function generatePrimaryVideo(
  source: string,
  baseUrl: string,
  apiKey: string,
  serviceHint: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  const resolvedService = resolveVideoService(source, serviceHint);
  requireProviderPermission(
    requestEndpoint({ provider: "video_generation", videoGenerationSource: resolvedService, baseUrl }),
  );
  request = await keepPicturesTheModelTakes(resolvedService, baseUrl, apiKey, request);
  // A cut-out avatar or sprite starts the clip on white, not on the colour its old backdrop left behind (#12295).
  // ponytail: Seedance downloads a picture with a public link itself, as saved; upload the filled copy if it matters.
  const fill = async <T extends VideoReferenceImage>(image: T): Promise<T> => ({
    ...image,
    base64: await fillSeeThroughPixels(image.base64, 255),
  });
  const [referenceImage, lastFrameImage, characterImages] = await Promise.all([
    request.referenceImage && fill(request.referenceImage),
    request.lastFrameImage && fill(request.lastFrameImage),
    Promise.all((request.characterImages ?? []).map(fill)),
  ]);
  request = { ...request, referenceImage, lastFrameImage, characterImages };
  if (runsGeminiOmni(resolvedService, request.model)) {
    return await withVideoGenerationDeadline(request.signal, VIDEO_GEN_TIMEOUT, (signal) =>
      generateGeminiOmniVideo(baseUrl, apiKey, { ...request, signal }),
    );
  }
  if (resolvedService === "google_veo") {
    return await withVideoGenerationDeadline(request.signal, VIDEO_GEN_TIMEOUT, (signal) =>
      generateGoogleVeoVideo(baseUrl, apiKey, { ...request, signal }),
    );
  }
  if (resolvedService === "xai") {
    return await withVideoGenerationDeadline(request.signal, VIDEO_GEN_TIMEOUT, (signal) =>
      generateXaiVideo(baseUrl, apiKey, { ...request, signal }),
    );
  }
  if (resolvedService === "openrouter") {
    return await withVideoGenerationDeadline(request.signal, VIDEO_GEN_TIMEOUT, (signal) =>
      generateOpenRouterVideo(baseUrl, apiKey, { ...request, signal }),
    );
  }
  if (resolvedService === "nanogpt") {
    return await withVideoGenerationDeadline(request.signal, VIDEO_GEN_TIMEOUT, (signal) =>
      generateNanoGptVideo(baseUrl, apiKey, { ...request, signal }),
    );
  }
  if (resolvedService === "atlas") {
    return await withVideoGenerationDeadline(request.signal, VIDEO_GEN_TIMEOUT, (signal) =>
      generateAtlasCloudVideo(baseUrl, apiKey, { ...request, signal }),
    );
  }
  if (resolvedService === "seedance") {
    return await withVideoGenerationDeadline(request.signal, VIDEO_GEN_TIMEOUT, (signal) =>
      generateSeedanceVideo(baseUrl, apiKey, { ...request, signal }),
    );
  }
  if (resolvedService === "kling") {
    return await withVideoGenerationDeadline(request.signal, VIDEO_GEN_TIMEOUT, (signal) =>
      generateKlingVideo(baseUrl, apiKey, { ...request, signal }),
    );
  }
  if (resolvedService === "comfyui") {
    return await withVideoGenerationDeadline(request.signal, VIDEO_GEN_TIMEOUT, (signal) =>
      generateComfyUiVideo(baseUrl, { ...request, signal }, apiKey),
    );
  }
  if (resolvedService === "swarmui") {
    return await withVideoGenerationDeadline(request.signal, VIDEO_GEN_TIMEOUT, (signal) =>
      generateSwarmUiVideo(baseUrl, apiKey, { ...request, signal }),
    );
  }
  throw new Error(`Unsupported video generation service: ${resolvedService || serviceHint || source}`);
}

export function resolveVideoReferencePublicUploadOptions(
  enabled: boolean,
  seedanceDefaults:
    | {
        temporaryPublicReferenceUploadEnabled?: boolean | null;
        temporaryPublicReferenceUploadExpiry?: string | null;
      }
    | null
    | undefined,
): VideoReferencePublicUploadOptions | null {
  if (!enabled || !seedanceDefaults?.temporaryPublicReferenceUploadEnabled) return null;
  return {
    enabled: true,
    expiry: normalizeReferenceUploadExpiry(seedanceDefaults.temporaryPublicReferenceUploadExpiry),
  };
}

/** Omni also runs what was saved as a Veo connection once it has no Veo model: Google serves none any more. */
export function runsGeminiOmni(service: string, model: string | null | undefined): boolean {
  return (
    service === "gemini_omni" ||
    (service === "google_veo" && /^(?:models\/)?gemini-omni-/i.test(model?.trim() || DEFAULT_GOOGLE_VIDEO_MODEL))
  );
}

export function resolveVideoRequestDuration(
  source: string,
  serviceHint: string,
  request: Pick<VideoGenerationRequest, "durationSeconds" | "referenceImage" | "resolution"> & { model?: string },
): number {
  const resolvedService = normalizeVideoService(serviceHint || source);
  const durationSeconds = Math.max(1, Math.trunc(request.durationSeconds));
  if (runsGeminiOmni(resolvedService, request.model)) {
    return normalizeGeminiOmniDuration(durationSeconds);
  }
  if (resolvedService === "google_veo") {
    return normalizeGoogleVeoDuration(
      durationSeconds,
      !!request.referenceImage,
      normalizeGoogleVeoResolution(request.resolution),
    );
  }
  if (resolvedService === "xai") {
    return Math.min(15, durationSeconds);
  }
  if (resolvedService === "seedance") {
    return Math.min(15, Math.max(4, durationSeconds));
  }
  if (resolvedService === "kling") {
    return fitVideoDuration(durationSeconds, getKlingVideoModelLimits(request.model ?? "")?.durations ?? []);
  }
  if (resolvedService === "atlas") {
    return Math.min(60, durationSeconds);
  }
  return durationSeconds;
}

export async function saveVideoToDisk(chatId: string, base64: string): Promise<string> {
  const buffer = Buffer.from(base64, "base64");
  if (!isMp4Buffer(buffer)) throw new Error("Provider returned data that is not a valid MP4 file");
  return saveGameSceneVideo(chatId, `${newId()}.mp4`, buffer);
}

export function normalizeVideoService(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (
    !normalized ||
    normalized === "google_ai_studio" ||
    normalized === "google-ai-studio" ||
    normalized === "omni" ||
    normalized === "gemini" ||
    normalized === "gemini-omni"
  ) {
    return "gemini_omni";
  }
  if (normalized === "google_veo" || normalized === "google-veo" || normalized === "veo") {
    return "google_veo";
  }
  if (normalized === "grok" || normalized === "xai" || normalized === "x-ai" || normalized === "grok-imagine") {
    return "xai";
  }
  if (normalized === "openrouter" || normalized === "open-router") {
    return "openrouter";
  }
  if (normalized === "nanogpt" || normalized === "nano-gpt") {
    return "nanogpt";
  }
  if (normalized === "atlas" || normalized === "atlas-cloud" || normalized === "atlascloud") {
    return "atlas";
  }
  if (normalized === "seedance" || normalized === "seedance2" || normalized === "seedance-2") {
    return "seedance";
  }
  if (normalized === "kling" || normalized === "klingai" || normalized === "kling-ai") {
    return "kling";
  }
  if (normalized === "comfyui" || normalized === "comfy-ui") {
    return "comfyui";
  }
  if (normalized === "swarmui" || normalized === "swarm-ui") {
    return "swarmui";
  }
  return normalized;
}

type ComfyUiOutputKey = "gifs" | "images";

interface ComfyUiOutputFile {
  filename: string;
  subfolder?: string;
  type?: string;
}

interface ComfyUiHistoryEntry {
  outputs?: Record<string, Partial<Record<ComfyUiOutputKey, ComfyUiOutputFile[]>>>;
  status?: Record<string, unknown>;
}

function replaceComfyUiVideoPlaceholders(value: unknown, replacements: Record<string, string | number>): unknown {
  if (typeof value === "string") {
    const exact = replacements[value];
    if (exact !== undefined) return exact;
    return Object.entries(replacements).reduce(
      (resolved, [placeholder, replacement]) => resolved.replaceAll(placeholder, String(replacement)),
      value,
    );
  }
  if (Array.isArray(value)) return value.map((entry) => replaceComfyUiVideoPlaceholders(entry, replacements));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, replaceComfyUiVideoPlaceholders(entry, replacements)]),
    );
  }
  return value;
}

export function resolveLtxDirectorPromptInput(
  request: Pick<VideoGenerationRequest, "prompt" | "ltxDirectorPrompt">,
): LtxDirectorPromptInput {
  return {
    globalPrompt: request.ltxDirectorPrompt?.globalPrompt.trim() || request.prompt,
    localPrompts: request.ltxDirectorPrompt?.localPrompts.trim() || "",
    segmentLengths: request.ltxDirectorPrompt?.segmentLengths.trim() || "",
  };
}

function normalizeComfyUiVideoFps(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(1, Math.min(120, Math.round(value))) : 16;
}

function resolveComfyUiVideoFrameLength(durationSeconds: number, fps?: number): number {
  return Math.max(1, Math.round(durationSeconds * normalizeComfyUiVideoFps(fps)));
}

export function resolveComfyUiVideoWorkflowPlaceholders(
  workflow: unknown,
  request: Pick<
    VideoGenerationRequest,
    "prompt" | "model" | "durationSeconds" | "ltxDirectorPrompt" | "comfyLoras" | "fps"
  >,
  runtime: {
    seed: number;
    width: number;
    height: number;
    referenceImageName?: string;
    referenceImageBase64?: string;
    /** What goes into the slots for the last frame and for pictures of people, by placeholder. */
    otherPictures?: Record<string, string>;
  },
): unknown {
  const ltxDirectorPrompt = resolveLtxDirectorPromptInput(request);
  const fps = normalizeComfyUiVideoFps(request.fps);
  const replacements: Record<string, string | number> = {
    "%prompt%": request.prompt,
    "%width%": runtime.width,
    "%height%": runtime.height,
    "%seed%": runtime.seed,
    "%length%": resolveComfyUiVideoFrameLength(request.durationSeconds, fps),
    "%length_s%": request.durationSeconds,
    "%fps%": fps,
    "%duration_seconds%": request.durationSeconds,
    "%global_prompt%": ltxDirectorPrompt.globalPrompt,
    "%local_prompts%": ltxDirectorPrompt.localPrompts,
    "%segment_lengths%": ltxDirectorPrompt.segmentLengths,
  };
  Object.assign(replacements, buildComfyUiLoraWorkflowReplacements(request.comfyLoras));
  if (request.model?.trim()) replacements["%model%"] = request.model.trim();
  if (runtime.referenceImageName) {
    replacements["%reference_image_name%"] = runtime.referenceImageName;
    for (let index = 0; index < COMFYUI_MAX_REFERENCE_IMAGES; index += 1) {
      replacements[numberedComfyReferencePlaceholder("reference_image_name", index)] = runtime.referenceImageName;
    }
  }
  if (runtime.referenceImageBase64) {
    replacements["%reference_image%"] = runtime.referenceImageBase64;
    for (let index = 0; index < COMFYUI_MAX_REFERENCE_IMAGES; index += 1) {
      replacements[numberedComfyReferencePlaceholder("reference_image", index)] = runtime.referenceImageBase64;
    }
  }
  return replaceComfyUiVideoPlaceholders(workflow, { ...replacements, ...runtime.otherPictures });
}

/**
 * The picture for each slot a workflow has beside the first frame. A slot without a picture of its own gets the nearest
 * there is, so the workflow works for every clip: the last frame is then the first, a person the last of the people.
 */
function comfyOtherPictures(request: VideoGenerationRequest) {
  const { referenceImage, lastFrameImage, characterImages = [] } = request;
  if (!referenceImage) return [];
  return [
    { slot: COMFY_LAST_FRAME_SLOT, picture: lastFrameImage ?? referenceImage },
    ...COMFY_CHARACTER_SLOTS.map((slot, index) => ({
      slot,
      picture: characterImages[Math.min(index, characterImages.length - 1)] ?? referenceImage,
    })),
  ].filter(({ slot }) => request.comfyWorkflow?.includes(slot.data) || request.comfyWorkflow?.includes(slot.name));
}

function comfyUiVideoFetch(
  url: string | URL,
  init?: RequestInit,
  extraHeaders?: Record<string, string>,
  maxResponseBytes = MAX_VIDEO_API_RESPONSE_BYTES,
) {
  let mergedInit = init;
  if (extraHeaders && Object.keys(extraHeaders).length > 0) {
    const headers = new Headers(init?.headers);
    for (const [name, value] of Object.entries(extraHeaders)) {
      if (!headers.has(name)) headers.set(name, value);
    }
    mergedInit = { ...init, headers };
  }
  return safeFetch(url, {
    ...(mergedInit ?? {}),
    policy: {
      allowLocal: true,
      allowLoopback: true,
      allowedProtocols: ["https:", "http:"],
    },
    // ComfyUI may hold POST /prompt until the render finishes (a render gate), so Undici's
    // five-minute default would fail any video whose render passes it.
    agentOptions: { headersTimeout: VIDEO_GEN_TIMEOUT, bodyTimeout: VIDEO_GEN_TIMEOUT },
    maxResponseBytes,
    decodeCompressedResponse: true,
  });
}

async function uploadComfyUiVideoReference(
  baseUrl: string,
  reference: VideoReferenceImage,
  signal?: AbortSignal,
  extraHeaders?: Record<string, string>,
): Promise<string> {
  const imageBytes = Buffer.from(stripDataUrl(reference.base64), "base64");
  const extension = reference.mimeType === "image/jpeg" ? "jpg" : "png";
  const filename = `marinara-video-reference-${newId()}.${extension}`;
  const formData = new FormData();
  formData.append("image", new Blob([imageBytes], { type: reference.mimeType }), filename);
  formData.append("overwrite", "true");
  const response = await fetchComfyUi(baseUrl, "/upload/image", (url) =>
    comfyUiVideoFetch(url, { method: "POST", body: formData, signal }, extraHeaders),
  );
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`ComfyUI reference image upload failed (${response.status}): ${formatProviderError(text)}`);
  }
  let result: unknown;
  try {
    result = JSON.parse(text) as unknown;
  } catch {
    throw new Error("ComfyUI reference image upload returned invalid JSON");
  }
  const uploadedName = readString(asRecord(result).name);
  if (!uploadedName) throw new Error("ComfyUI did not return a filename for the uploaded reference image");
  return uploadedName;
}

function comfyUiWorkflowStatusError(status: unknown): string | null {
  const record = asRecord(status);
  if (readString(record.status_str)?.toLowerCase() !== "error") return null;
  const details = record.messages ?? record;
  try {
    return formatProviderError(JSON.stringify(details));
  } catch {
    return "Unknown workflow error";
  }
}

function isComfyUiWorkflowComplete(status: unknown): boolean {
  const record = asRecord(status);
  return record.completed === true || readString(record.status_str)?.toLowerCase() === "success";
}

function collectComfyUiVideoFiles(entry: ComfyUiHistoryEntry): ComfyUiOutputFile[] {
  if (!entry.outputs) return [];
  const files: ComfyUiOutputFile[] = [];
  for (const output of Object.values(entry.outputs)) {
    for (const key of ["gifs", "images"] as const) {
      for (const file of output[key] ?? []) {
        if (typeof file?.filename === "string" && file.filename.toLowerCase().endsWith(".mp4")) files.push(file);
      }
    }
  }
  return files;
}

function swarmUiVideoHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = apiKey.trim();
  if (token) headers.Cookie = `swarm_token=${encodeURIComponent(token)}`;
  return headers;
}

function swarmUiVideoApiError(value: unknown): string | null {
  const record = asRecord(value);
  const error = readString(record.error);
  const errorId = readString(record.error_id);
  return error || errorId;
}

async function createSwarmUiVideoSession(
  baseUrl: string,
  apiKey: string,
  signal?: AbortSignal,
  customHeaders?: Record<string, string>,
): Promise<string> {
  const extraHeaders = resolveLocalBackendHeaders(apiKey, customHeaders);
  const response = await comfyUiVideoFetch(`${baseUrl}/API/GetNewSession`, {
    method: "POST",
    headers: { ...extraHeaders, ...swarmUiVideoHeaders(apiKey) },
    body: "{}",
    signal,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`SwarmUI session request failed (${response.status}): ${formatProviderError(text)}`);
  }
  let result: unknown;
  try {
    result = JSON.parse(text) as unknown;
  } catch {
    throw new Error("SwarmUI session request returned invalid JSON");
  }
  const apiError = swarmUiVideoApiError(result);
  if (apiError) throw new Error(`SwarmUI API error: ${apiError}`);
  const sessionId = readString(asRecord(result).session_id);
  if (!sessionId) throw new Error("SwarmUI did not return a session_id");
  return sessionId;
}

export function buildSwarmUiVideoGenerationBody(
  request: VideoGenerationRequest,
  sessionId: string,
  seed = Math.floor(Math.random() * 2 ** 32),
): Record<string, unknown> {
  const workflowText = request.comfyWorkflow?.trim();
  if (!workflowText) throw new Error("SwarmUI video generation requires an API-format workflow");
  if (/%(?:reference_image_name(?:_0[1-4])?|last_frame_image_name|character_image_name_0[1-4])%/.test(workflowText)) {
    throw new Error(
      "SwarmUI workflows must use %reference_image%, %last_frame_image% and %character_image_01% placeholders, not the _name ones; backend-local filenames cannot be distributed safely.",
    );
  }
  let workflow: unknown;
  try {
    workflow = JSON.parse(workflowText) as unknown;
  } catch {
    throw new Error("Invalid SwarmUI video workflow JSON");
  }

  const landscape =
    request.resolution === "480p"
      ? { width: 832, height: 480 }
      : request.resolution === "1080p"
        ? { width: 1920, height: 1080 }
        : { width: 1280, height: 720 };
  const dimensions = request.aspectRatio === "9:16" ? { width: landscape.height, height: landscape.width } : landscape;
  const resolvedWorkflow = resolveComfyUiVideoWorkflowPlaceholders(workflow, request, {
    seed,
    width: dimensions.width,
    height: dimensions.height,
    referenceImageBase64: request.referenceImage ? stripDataUrl(request.referenceImage.base64) : undefined,
    otherPictures: Object.fromEntries(
      comfyOtherPictures(request).map(({ slot, picture }) => [slot.data, stripDataUrl(picture.base64)]),
    ),
  });
  return {
    session_id: sessionId,
    images: 1,
    donotsave: true,
    prompt: request.prompt,
    width: dimensions.width,
    height: dimensions.height,
    seed,
    ...(request.model?.trim() ? { model: request.model.trim() } : {}),
    comfyworkflowraw: JSON.stringify(resolvedWorkflow),
  };
}

export function parseSwarmUiVideoReference(value: unknown): string {
  const apiError = swarmUiVideoApiError(value);
  if (apiError) throw new Error(`SwarmUI API error: ${apiError}`);
  const outputs = asRecord(value).images;
  if (!Array.isArray(outputs)) throw new Error("SwarmUI did not return an images array");
  const video = outputs.find(
    (candidate): candidate is string =>
      typeof candidate === "string" &&
      (candidate.trim().toLowerCase().split(/[?#]/u, 1)[0]?.endsWith(".mp4") === true ||
        candidate.trim().toLowerCase().startsWith("data:video/mp4")),
  );
  if (!video) throw new Error("SwarmUI completed without an MP4 video output");
  return video.trim();
}

async function generateSwarmUiVideo(
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  const base = baseUrl.replace(/\/+$/, "");
  const extraHeaders = resolveLocalBackendHeaders(apiKey, request.customHeaders);
  const sessionId = await createSwarmUiVideoSession(base, apiKey, request.signal, request.customHeaders);
  const body = buildSwarmUiVideoGenerationBody(request, sessionId);
  const debugBody: Record<string, unknown> = { ...body, session_id: "[session]" };
  for (const image of [request.referenceImage, request.lastFrameImage, ...(request.characterImages ?? [])]) {
    if (!image || typeof debugBody.comfyworkflowraw !== "string") continue;
    debugBody.comfyworkflowraw = debugBody.comfyworkflowraw.replaceAll(
      stripDataUrl(image.base64),
      "[redacted reference image]",
    );
  }
  logDebugOverride(
    request.debugMode === true || isDebugAgentsEnabled(),
    "[video-gen/swarmui] final request payload:\n%s",
    debugJson(debugBody),
  );

  const response = await comfyUiVideoFetch(
    `${base}/API/GenerateText2Image`,
    {
      method: "POST",
      headers: { ...extraHeaders, ...swarmUiVideoHeaders(apiKey) },
      body: JSON.stringify(body),
      signal: request.signal,
    },
    undefined,
    MAX_VIDEO_JSON_RESPONSE_BYTES,
  );
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`SwarmUI video generation failed (${response.status}): ${formatProviderError(text)}`);
  }
  let result: unknown;
  try {
    result = JSON.parse(text) as unknown;
  } catch {
    throw new Error("SwarmUI video generation returned invalid JSON");
  }
  const videoReference = parseSwarmUiVideoReference(result);
  let videoBuffer: Buffer;
  if (videoReference.startsWith("data:video/mp4")) {
    videoBuffer = Buffer.from(stripDataUrl(videoReference), "base64");
  } else {
    const videoUrl = new URL(videoReference, `${base}/`);
    if (videoUrl.origin !== new URL(base).origin) {
      throw new Error("SwarmUI returned a video URL outside the configured server");
    }
    const videoResponse = await comfyUiVideoFetch(
      videoUrl,
      {
        headers: { ...extraHeaders, ...swarmUiVideoHeaders(apiKey) },
        signal: request.signal,
      },
      undefined,
      MAX_VIDEO_RESPONSE_BYTES,
    );
    if (!videoResponse.ok) throw new Error(`SwarmUI video fetch failed (${videoResponse.status})`);
    videoBuffer = Buffer.from(await videoResponse.arrayBuffer());
  }
  return mp4Result(videoBuffer, "SwarmUI returned a non-MP4 video output");
}

async function generateComfyUiVideo(
  baseUrl: string,
  request: VideoGenerationRequest,
  apiKey = "",
): Promise<VideoGenerationResult> {
  const extraHeaders = resolveLocalBackendHeaders(apiKey, request.customHeaders);
  const workflowText = request.comfyWorkflow?.trim();
  if (!workflowText) throw new Error("ComfyUI video generation requires an API-format workflow");
  let workflow: unknown;
  try {
    workflow = JSON.parse(workflowText) as unknown;
  } catch {
    throw new Error("Invalid ComfyUI video workflow JSON");
  }

  const base = baseUrl.replace(/\/+$/, "");
  const landscape =
    request.resolution === "480p"
      ? { width: 832, height: 480 }
      : request.resolution === "1080p"
        ? { width: 1920, height: 1080 }
        : { width: 1280, height: 720 };
  const dimensions = request.aspectRatio === "9:16" ? { width: landscape.height, height: landscape.width } : landscape;
  const uploadedNames = new Map<string, string>();
  const upload = async (picture: VideoReferenceImage): Promise<string> => {
    const known = uploadedNames.get(picture.base64);
    if (known) return known;
    const name = await uploadComfyUiVideoReference(base, picture, request.signal, extraHeaders);
    uploadedNames.set(picture.base64, name);
    return name;
  };
  let referenceImageName: string | undefined;
  const referenceImageNamePlaceholders = [
    "%reference_image_name%",
    ...Array.from({ length: COMFYUI_MAX_REFERENCE_IMAGES }, (_, index) =>
      numberedComfyReferencePlaceholder("reference_image_name", index),
    ),
  ];
  if (
    request.referenceImage &&
    referenceImageNamePlaceholders.some((placeholder) => workflowText.includes(placeholder))
  ) {
    referenceImageName = await upload(request.referenceImage);
  }
  const otherPictures: Record<string, string> = {};
  for (const { slot, picture } of comfyOtherPictures(request)) {
    otherPictures[slot.data] = stripDataUrl(picture.base64);
    if (workflowText.includes(slot.name)) otherPictures[slot.name] = await upload(picture);
  }
  const resolvedWorkflow = resolveComfyUiVideoWorkflowPlaceholders(workflow, request, {
    seed: Math.floor(Math.random() * 2 ** 32),
    width: dimensions.width,
    height: dimensions.height,
    referenceImageName,
    referenceImageBase64: request.referenceImage ? stripDataUrl(request.referenceImage.base64) : undefined,
    otherPictures,
  });
  if (["%global_prompt%", "%local_prompts%", "%segment_lengths%"].some((value) => workflowText.includes(value))) {
    const ltxDirectorPrompt = resolveLtxDirectorPromptInput(request);
    logDebugOverride(
      request.debugMode === true || isDebugAgentsEnabled(),
      "[video-gen/comfyui] LTX Director duration_seconds=%d duration_frames=%d reference_image=%s\nglobal_prompt:\n%s\nlocal_prompts:\n%s\nsegment_lengths=%s",
      request.durationSeconds,
      resolveComfyUiVideoFrameLength(request.durationSeconds, request.fps),
      referenceImageName ?? "(none)",
      ltxDirectorPrompt.globalPrompt,
      ltxDirectorPrompt.localPrompts,
      JSON.stringify(ltxDirectorPrompt.segmentLengths),
    );
  }

  const queueResponse = await fetchComfyUi(base, "/prompt", (url) =>
    comfyUiVideoFetch(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: resolvedWorkflow }),
        signal: request.signal,
      },
      extraHeaders,
    ),
  );
  const queueText = await queueResponse.text();
  if (!queueResponse.ok) {
    throw new Error(`ComfyUI video queue failed (${queueResponse.status}): ${formatProviderError(queueText)}`);
  }
  let queued: unknown;
  try {
    queued = JSON.parse(queueText) as unknown;
  } catch {
    throw new Error("ComfyUI video queue returned invalid JSON");
  }
  const promptId = readString(asRecord(queued).prompt_id);
  if (!promptId) throw new Error(`ComfyUI video queue did not return a prompt_id: ${formatProviderError(queueText)}`);
  logDebugOverride(
    request.debugMode === true || isDebugAgentsEnabled(),
    "[video-gen/comfyui] queued prompt_id=%s",
    promptId,
  );

  while (true) {
    await delayWithSignal(1000, request.signal);
    const historyResponse = await fetchComfyUi(base, `/history/${encodeURIComponent(promptId)}`, (url) =>
      comfyUiVideoFetch(url, { signal: request.signal }, extraHeaders, MAX_VIDEO_JSON_RESPONSE_BYTES),
    );
    if (!historyResponse.ok) continue;
    const history = (await historyResponse.json()) as Record<string, ComfyUiHistoryEntry>;
    const entry = history[promptId];
    const statusError = comfyUiWorkflowStatusError(entry?.status);
    if (statusError) throw new Error(`ComfyUI video workflow failed: ${statusError}`);
    const output = collectComfyUiVideoFiles(entry ?? ({} as ComfyUiHistoryEntry))[0];
    if (output) {
      const params = new URLSearchParams({
        filename: output.filename,
        subfolder: output.subfolder || "",
        type: output.type || "output",
      });
      const videoResponse = await fetchComfyUi(base, `/view?${params}`, (url) =>
        comfyUiVideoFetch(url, { signal: request.signal }, extraHeaders, MAX_VIDEO_RESPONSE_BYTES),
      );
      if (!videoResponse.ok) throw new Error(`ComfyUI video fetch failed (${videoResponse.status})`);
      return mp4Result(Buffer.from(await videoResponse.arrayBuffer()), "ComfyUI returned a non-MP4 video output");
    }
    if (isComfyUiWorkflowComplete(entry?.status)) {
      throw new Error("ComfyUI video workflow completed without an MP4 output");
    }
  }
}

/** Gemini Omni's answer when it refuses what a request holds or its clip fails. */
class GeminiOmniNoClipError extends Error {}

async function generateGeminiOmniVideo(
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  try {
    return await requestGeminiOmniVideo(baseUrl, apiKey, request);
  } catch (err) {
    // Google may refuse a picture of a person that it takes as a first frame.
    if (!(err instanceof GeminiOmniNoClipError) || !request.characterImages?.length) throw err;
    logger.warn(err, "[video-gen/gemini-omni] No clip with the character pictures; asking once more without them");
    return requestGeminiOmniVideo(baseUrl, apiKey, { ...request, characterImages: [] });
  }
}

async function requestGeminiOmniVideo(
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  if (!apiKey.trim()) throw new Error("Gemini Omni requires a Google AI Studio API key");
  const endpoint = buildGeminiInteractionsUrl(baseUrl);
  const model = request.model?.trim() || DEFAULT_GOOGLE_VIDEO_MODEL;
  const { referenceImage, lastFrameImage, characterImages: people = [] } = request;
  const note = [
    (lastFrameImage || people.length > 0) && "Image 1 is the first frame.",
    lastFrameImage && "Image 2 is the last frame.",
    characterPictureNote(people, (index) => `Image ${index + 2}`),
  ]
    .filter(Boolean)
    .join(" ");
  const input = referenceImage
    ? [
        ...[referenceImage, ...(lastFrameImage ? [lastFrameImage] : []), ...people].map((image) => ({
          type: "image",
          data: stripDataUrl(image.base64),
          mime_type: image.mimeType,
        })),
        { type: "text", text: withPictureNote(request.prompt, note) },
      ]
    : request.prompt;

  const body = {
    model,
    input,
    response_format: {
      type: "video",
      aspect_ratio: request.aspectRatio,
      duration: `${normalizeGeminiOmniDuration(request.durationSeconds)}s`,
      resolution: request.resolution === "1080p" ? "1080p" : "720p",
      // Google puts only clips up to 4 MB in the answer itself. Another address may not serve files, so it is not asked.
      ...(isAtHost(endpoint, "googleapis.com") ? { delivery: "uri" } : {}),
    },
    // With pictures of people, Google works out what each picture is for from the prompt.
    ...(people.length > 0
      ? {}
      : { generation_config: { video_config: { task: referenceImage ? "image_to_video" : "text_to_video" } } }),
  };
  logDebugOverride(
    request.debugMode === true || isDebugAgentsEnabled(),
    "[video-gen/gemini-omni] final request payload:\n%s",
    debugJson({
      ...body,
      input: Array.isArray(input)
        ? input.map((part) => ("data" in part ? { ...part, data: "[redacted reference image]" } : part))
        : input,
    }),
  );

  const res = await publicHttpsFetch(
    endpoint,
    {
      method: "POST",
      headers: hostedVideoJsonHeaders("x-goog-api-key", apiKey),
      body: JSON.stringify(body),
      signal: request.signal,
    },
    MAX_VIDEO_RESPONSE_BYTES,
  );

  const text = await res.text();
  if (!res.ok) {
    const error = googleVideoError("Gemini Omni", endpoint, model, res.status, text);
    // A wrong key, a rate limit or an outage is no answer to the pictures.
    throw res.status === 400 ? new GeminiOmniNoClipError(error.message) : error;
  }

  let json: unknown;
  try {
    json = JSON.parse(text) as unknown;
  } catch {
    throw new Error(`Gemini Omni returned non-JSON response: ${text.slice(0, 300)}`);
  }

  const video = extractMp4(json);
  if (video) {
    return mp4Result(Buffer.from(stripDataUrl(video), "base64"), "Gemini Omni returned a non-MP4 video payload");
  }
  const uri = findGeminiOmniVideoUri(json);
  if (!uri) {
    logger.debug("[video-gen/gemini-omni] response without MP4: %s", text.slice(0, 2000));
    throw new GeminiOmniNoClipError("Gemini Omni response did not include a video/mp4 payload");
  }
  return downloadGeminiOmniVideo(uri, endpoint, apiKey, request.signal);
}

function findGeminiOmniVideoUri(value: unknown): string | null {
  const root = asRecord(value);
  const steps = Array.isArray(root.steps) ? root.steps : [];
  const parts = steps.flatMap((step) => {
    const content = asRecord(step).content;
    return Array.isArray(content) && asRecord(step).type !== "user_input" ? content : [];
  });
  return (
    [root.output_video, ...parts.map(asRecord).filter((part) => part.type === "video")]
      .map((part) => readString(asRecord(part).uri))
      .find((uri) => uri !== null) ?? null
  );
}

/** Downloads a clip Gemini Omni left in the Files API, once Google has finished writing it. */
async function downloadGeminiOmniVideo(
  uri: string,
  interactionsUrl: string,
  apiKey: string,
  signal: AbortSignal | undefined,
): Promise<VideoGenerationResult> {
  const auth = { "x-goog-api-key": apiKey };
  const fileId = uri.match(/(?:^|\/)files\/([\w-]+)/)?.[1];
  if (!fileId) return downloadHostedVideo(uri, "Gemini Omni", signal);
  // Built from the connection's own address, so the key goes nowhere else.
  const fileUrl = interactionsUrl.replace(/\/interactions\/?$/i, `/files/${fileId}`);
  while (true) {
    const res = await publicHttpsFetch(
      fileUrl,
      { method: "GET", headers: hostedVideoJsonHeaders("x-goog-api-key", apiKey), signal },
      MAX_VIDEO_API_RESPONSE_BYTES,
    );
    const text = await res.text();
    if (!res.ok) throw new Error(`Gemini Omni clip check returned ${res.status}: ${formatProviderError(text)}`);
    let file: Record<string, unknown>;
    try {
      file = asRecord(JSON.parse(text) as unknown);
    } catch {
      throw new Error(`Gemini Omni clip check returned non-JSON response: ${text.slice(0, 300)}`);
    }
    if (file.state === "FAILED") {
      throw new GeminiOmniNoClipError(`Gemini Omni could not finish the clip: ${formatOperationError(file.error)}`);
    }
    if (file.state !== "PROCESSING") break;
    await delayWithSignal(GOOGLE_VEO_POLL_INTERVAL_MS, signal);
  }
  return downloadHostedVideo(`${fileUrl}:download?alt=media`, "Gemini Omni", signal, auth);
}

/** Google's answer for a model it switched off is only "not found", so this one names the model to use instead. */
function googleVideoError(provider: string, endpoint: string, model: string, status: number, text: string): Error {
  // Every Veo model and the first Omni preview are gone from the Gemini API (ai.google.dev/gemini-api/docs/deprecations).
  const switchedOff = /^(?:models\/)?(?:veo-|gemini-omni-flash-preview$)/i.test(model);
  if (switchedOff && (status === 400 || status === 404) && isAtHost(endpoint, "googleapis.com")) {
    return new Error(
      `Google switched off ${model}. Open this connection and choose ${DEFAULT_GOOGLE_VIDEO_MODEL} as its model.`,
    );
  }
  return new Error(`${provider} returned ${status}: ${formatProviderError(text)}`);
}

async function generateGoogleVeoVideo(
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  if (!apiKey.trim()) throw new Error("Google Veo requires a Google AI Studio API key");
  const model = request.model?.trim() || DEFAULT_GOOGLE_VIDEO_MODEL;
  const endpoint = buildGoogleVeoPredictUrl(baseUrl, model);
  const resolution = normalizeGoogleVeoResolution(request.resolution);
  const durationSeconds = normalizeGoogleVeoDuration(request.durationSeconds, !!request.referenceImage, resolution);

  let start = await startGoogleVeoGeneration(
    endpoint,
    apiKey,
    buildGoogleVeoStartBody(request, durationSeconds, resolution, "inlineData"),
    request.signal,
  );

  if (!start.ok && request.referenceImage && shouldRetryGoogleVeoBytesPayload(start.status, start.text)) {
    logger.info(
      "[video-gen/google-veo] Retrying model %s with bytesBase64Encoded image payload after inlineData was rejected",
      model,
    );
    start = await startGoogleVeoGeneration(
      endpoint,
      apiKey,
      buildGoogleVeoStartBody(request, durationSeconds, resolution, "bytesBase64Encoded"),
      request.signal,
    );
  }

  if (!start.ok) {
    throw googleVideoError("Google Veo", endpoint, model, start.status, start.text);
  }
  let startJson: unknown;
  try {
    startJson = JSON.parse(start.text) as unknown;
  } catch {
    throw new Error(`Google Veo returned non-JSON response: ${start.text.slice(0, 300)}`);
  }
  const operationName = readString(asRecord(startJson).name);
  if (!operationName) {
    throw new Error("Google Veo response did not include an operation name");
  }
  const pollUrl = buildGoogleVeoOperationUrl(baseUrl, operationName);

  while (true) {
    await delayWithSignal(GOOGLE_VEO_POLL_INTERVAL_MS, request.signal);
    const polled = await publicHttpsFetch(
      pollUrl,
      {
        method: "GET",
        headers: hostedVideoJsonHeaders("x-goog-api-key", apiKey),
        signal: request.signal,
      },
      MAX_VIDEO_API_RESPONSE_BYTES,
    );
    const pollText = await polled.text();
    if (!polled.ok) {
      throw new Error(`Google Veo polling returned ${polled.status}: ${formatProviderError(pollText)}`);
    }
    let pollJson: unknown;
    try {
      pollJson = JSON.parse(pollText) as unknown;
    } catch {
      throw new Error(`Google Veo polling returned non-JSON response: ${pollText.slice(0, 300)}`);
    }
    const pollRecord = asRecord(pollJson);
    if (pollRecord.done !== true) continue;
    const operationError = pollRecord.error;
    if (operationError) {
      throw new Error(`Google Veo generation failed: ${formatOperationError(operationError)}`);
    }
    const inlineVideo = extractMp4(pollJson);
    if (inlineVideo) {
      return mp4Result(Buffer.from(stripDataUrl(inlineVideo), "base64"), "Google Veo returned a non-MP4 video payload");
    }
    const videoUri = findVideoUri(pollJson);
    if (!videoUri) {
      const reason = summarizeGoogleVeoMissingVideoReason(pollJson);
      // Poll bodies can echo the prompt: their size at warn, the body at debug.
      logger.warn({ bodyLength: pollText.length }, "[video-gen/google-veo] completed response without video URI");
      logger.debug("[video-gen/google-veo] completed response body: %s", pollText.slice(0, 2000));
      throw new Error(
        reason
          ? `Google Veo completed without a downloadable video: ${reason}`
          : "Google Veo response did not include a downloadable video",
      );
    }
    return downloadHostedVideo(videoUri, "Google Veo", request.signal, { "x-goog-api-key": apiKey });
  }
}

async function generateXaiVideo(
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  if (!apiKey.trim()) throw new Error("xAI video generation requires an xAI API key");
  const model = request.model?.trim() || DEFAULT_XAI_VIDEO_MODEL;
  const startUrl = buildXaiVideosUrl(baseUrl, "videos/generations");
  const people = request.characterImages ?? [];
  const resolution = request.resolution || DEFAULT_XAI_VIDEO_RESOLUTION;
  const body: Record<string, unknown> = {
    model,
    // The first frame is <IMAGE_0>.
    prompt: withPictureNote(
      request.prompt,
      characterPictureNote(people, (index) => `<IMAGE_${index + 1}>`),
      XAI_PROMPT_MAX_LENGTH,
    ),
    duration: Math.min(15, Math.max(1, Math.trunc(request.durationSeconds))),
    aspect_ratio: request.aspectRatio,
    resolution:
      request.lastFrameImage || people.length > 0 ? fitResolution(resolution, XAI_PICTURES_RESOLUTIONS) : resolution,
  };
  if (request.referenceImage) {
    body.image = { url: referenceImageToDataUri(request.referenceImage) };
  }
  if (request.lastFrameImage) body.last_frame = { url: referenceImageToDataUri(request.lastFrameImage) };
  if (people.length > 0) body.reference_images = people.map((image) => ({ url: referenceImageToDataUri(image) }));
  logDebugOverride(
    request.debugMode === true || isDebugAgentsEnabled(),
    "[video-gen/xai] final request payload:\n%s",
    debugJson({
      ...body,
      ...(body.image ? { image: "[redacted reference image]" } : {}),
      ...(body.last_frame ? { last_frame: "[redacted reference image]" } : {}),
      ...(body.reference_images ? { reference_images: "[redacted reference images]" } : {}),
    }),
  );

  const started = await publicHttpsFetch(
    startUrl,
    {
      method: "POST",
      headers: hostedVideoJsonHeaders("Authorization", apiKey),
      body: JSON.stringify(body),
      signal: request.signal,
    },
    MAX_VIDEO_API_RESPONSE_BYTES,
  );

  const startText = await started.text();
  if (!started.ok) {
    throw new Error(`xAI video generation returned ${started.status}: ${formatProviderError(startText)}`);
  }
  let startJson: unknown;
  try {
    startJson = JSON.parse(startText) as unknown;
  } catch {
    throw new Error(`xAI video generation returned non-JSON response: ${startText.slice(0, 300)}`);
  }
  const startRecord = asRecord(startJson);
  const requestId = readString(startRecord.request_id);
  if (!requestId) {
    throw new Error("xAI video generation response did not include a request_id");
  }

  const pollUrl = buildXaiVideosUrl(baseUrl, `videos/${encodeURIComponent(requestId)}`);
  while (true) {
    await delayWithSignal(XAI_POLL_INTERVAL_MS, request.signal);
    const polled = await publicHttpsFetch(
      pollUrl,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: request.signal,
      },
      MAX_VIDEO_API_RESPONSE_BYTES,
    );
    const pollText = await polled.text();
    if (!polled.ok) {
      throw new Error(`xAI video polling returned ${polled.status}: ${formatProviderError(pollText)}`);
    }
    let pollJson: unknown;
    try {
      pollJson = JSON.parse(pollText) as unknown;
    } catch {
      throw new Error(`xAI video polling returned non-JSON response: ${pollText.slice(0, 300)}`);
    }
    const pollRecord = asRecord(pollJson);
    const status = readString(pollRecord.status)?.toLowerCase();
    if (status === "done") {
      const video = pollRecord.video;
      const url = video && typeof video === "object" ? readString((video as Record<string, unknown>).url) : null;
      if (!url) throw new Error("xAI video response did not include a video URL");
      return downloadHostedVideo(url, "xAI", request.signal);
    }
    if (status === "failed" || status === "expired") {
      throw new Error(`xAI video generation ${status}`);
    }
    if (status && status !== "pending") {
      logger.debug("[video-gen/xai] continuing after unknown status: %s", status);
    }
  }
}

interface OpenRouterVideoModel {
  id: string;
  name: string;
  limits: VideoModelLimits;
  aspectRatios: string[];
  /** How the model takes a picture: as the first (and last) frame, only as a reference, or not at all. */
  pictures: "first_frame" | "first_and_last_frame" | "reference" | "none";
  /** Whether sound can be switched off. A model without the switch refuses a request that has it. */
  soundSwitch: boolean;
}

const readStrings = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** Null for a model that works on a clip or a voice recording of the person's own, which a scene has not got. */
function readOpenRouterVideoModel(entry: Record<string, unknown>): OpenRouterVideoModel | null {
  const id = readString(entry.id);
  if (!id || readStrings(entry.required_input_modalities).some((input) => input !== "text" && input !== "image")) {
    return null;
  }
  const modality = (list: unknown, type: string) =>
    Array.isArray(list) ? list.map(asRecord).find((item) => item.type === type) : undefined;
  const frames = readStrings(entry.supported_frame_images);
  const output = modality(entry.output_modalities, "video");
  return {
    id,
    name: readString(entry.name) ?? id,
    limits: {
      durations: (Array.isArray(entry.supported_durations) ? entry.supported_durations : [])
        // -1 lets the model choose.
        .filter((seconds): seconds is number => typeof seconds === "number" && seconds > 0)
        .sort((a, b) => a - b),
      resolutions: readStrings(entry.supported_resolutions),
    },
    aspectRatios: readStrings(entry.supported_aspect_ratios),
    pictures: frames.includes("first_frame")
      ? frames.includes("last_frame")
        ? "first_and_last_frame"
        : "first_frame"
      : modality(entry.input_modalities, "image")
        ? "reference"
        : "none",
    soundSwitch: !output || "generate_audio" in asRecord(output.supported_parameters),
  };
}

const openRouterVideoModels = keptModelList("video-gen/openrouter", readOpenRouterVideoModel);
const openRouterVideoListUrl = (baseUrl: string) => buildOpenRouterVideosUrl(baseUrl, "videos/models");

/** OpenRouter's own list of video models, or null when it can't be read. */
export async function fetchOpenRouterVideoModels(
  baseUrl: string,
  apiKey: string,
  refresh = false,
): Promise<Map<string, OpenRouterVideoModel> | null> {
  return openRouterVideoModels.load(
    openRouterVideoListUrl(baseUrl),
    (url) =>
      publicHttpsFetch(
        url,
        {
          method: "GET",
          headers: hostedVideoJsonHeaders("Authorization", apiKey),
          signal: AbortSignal.timeout(MODEL_LIST_TIMEOUT_MS),
        },
        MODEL_LIST_MAX_BYTES,
      ),
    refresh,
  );
}

/** The lengths and sizes of an OpenRouter video model: from its list once that has been read, else the built-in ones. */
export function openRouterVideoLimits(baseUrl: string, model: string): VideoModelLimits | null {
  const listed = openRouterVideoModels.kept(openRouterVideoListUrl(baseUrl))?.get(model.trim().toLowerCase());
  return listed?.limits ?? getOpenRouterVideoModelLimits(model);
}

async function generateOpenRouterVideo(
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  if (!apiKey.trim()) throw new Error("OpenRouter video generation requires an OpenRouter API key");
  const model = request.model?.trim() || DEFAULT_OPENROUTER_VIDEO_MODEL;
  const listed = (await untilAborted(fetchOpenRouterVideoModels(baseUrl, apiKey), request.signal))?.get(
    model.toLowerCase(),
  );
  const limits = listed?.limits ?? getOpenRouterVideoModelLimits(model);
  const startUrl = buildOpenRouterVideosUrl(baseUrl, "videos");
  const body: Record<string, unknown> = {
    model,
    prompt: request.prompt,
    duration: fitVideoDuration(Math.max(1, Math.trunc(request.durationSeconds)), limits?.durations ?? []),
  };
  if (!listed?.aspectRatios.length || listed.aspectRatios.includes(request.aspectRatio)) {
    body.aspect_ratio = request.aspectRatio;
  }
  if (!listed || listed.soundSwitch) body.generate_audio = false;
  const resolution = request.resolution ?? (limits ? "720p" : undefined);
  if (resolution) {
    // Only MiniMax takes 768p, and its list says so.
    body.resolution = fitResolution(
      resolution,
      limits?.resolutions ?? (resolution === "768p" ? ["720p"] : [resolution]),
    );
  }
  const pictures = listed?.pictures ?? "first_and_last_frame";
  const picture = (image: VideoReferenceImage) => ({
    type: "image_url",
    image_url: { url: referenceImageToDataUri(image) },
  });
  if (request.referenceImage && pictures === "reference") {
    body.input_references = [picture(request.referenceImage)];
  } else if (request.referenceImage && pictures !== "none") {
    body.frame_images = [
      { ...picture(request.referenceImage), frame_type: "first_frame" },
      ...(request.lastFrameImage && pictures === "first_and_last_frame"
        ? [{ ...picture(request.lastFrameImage), frame_type: "last_frame" }]
        : []),
    ];
  } else if (request.referenceImage) {
    logger.warn("[video-gen/openrouter] %s takes no picture; making the clip from the prompt alone", model);
  }

  logDebugOverride(
    request.debugMode === true || isDebugAgentsEnabled(),
    "[video-gen/openrouter] final request payload:\n%s",
    debugJson({
      ...body,
      ...(body.frame_images ? { frame_images: "[redacted reference images]" } : {}),
      ...(body.input_references ? { input_references: "[redacted reference images]" } : {}),
    }),
  );

  const started = await publicHttpsFetch(
    startUrl,
    {
      method: "POST",
      headers: hostedVideoJsonHeaders("Authorization", apiKey),
      body: JSON.stringify(body),
      signal: request.signal,
    },
    MAX_VIDEO_API_RESPONSE_BYTES,
  );

  const startText = await started.text();
  if (!started.ok) {
    throw new Error(`OpenRouter video generation returned ${started.status}: ${formatProviderError(startText)}`);
  }
  let startJson: unknown;
  try {
    startJson = JSON.parse(startText) as unknown;
  } catch {
    throw new Error(`OpenRouter video generation returned non-JSON response: ${startText.slice(0, 300)}`);
  }
  const startRecord = asRecord(startJson);
  const jobId = readString(startRecord.id);
  const pollingReference =
    readString(startRecord.polling_url) ?? (jobId ? buildOpenRouterVideosUrl(baseUrl, `videos/${jobId}`) : null);
  if (!jobId || !pollingReference) {
    throw new Error("OpenRouter video generation response did not include a job id");
  }
  let pollingUrl: URL;
  try {
    pollingUrl = new URL(pollingReference, startUrl);
  } catch {
    throw new Error("OpenRouter video generation returned an invalid polling URL");
  }
  if (pollingUrl.origin !== new URL(startUrl).origin || pollingUrl.username || pollingUrl.password) {
    throw new Error("OpenRouter video polling URL must use the configured API origin without credentials");
  }

  while (true) {
    await delayWithSignal(OPENROUTER_POLL_INTERVAL_MS, request.signal);
    const polled = await publicHttpsFetch(
      pollingUrl,
      {
        method: "GET",
        headers: hostedVideoJsonHeaders("Authorization", apiKey),
        signal: request.signal,
      },
      MAX_VIDEO_API_RESPONSE_BYTES,
    );
    const pollText = await polled.text();
    if (!polled.ok) {
      throw new Error(`OpenRouter video polling returned ${polled.status}: ${formatProviderError(pollText)}`);
    }
    let pollJson: unknown;
    try {
      pollJson = JSON.parse(pollText) as unknown;
    } catch {
      throw new Error(`OpenRouter video polling returned non-JSON response: ${pollText.slice(0, 300)}`);
    }
    const pollRecord = asRecord(pollJson);
    const status = readString(pollRecord.status)?.toLowerCase();
    if (status === "completed") {
      const url = readFirstString(pollRecord.unsigned_urls) ?? buildOpenRouterContentUrl(baseUrl, jobId);
      return downloadOpenRouterVideo(url, apiKey, request.signal, startUrl);
    }
    if (status === "failed" || status === "cancelled" || status === "expired") {
      const error = readString(pollRecord.error);
      throw new Error(`OpenRouter video generation ${status}${error ? `: ${error}` : ""}`);
    }
    if (status && status !== "pending" && status !== "in_progress") {
      logger.debug("[video-gen/openrouter] continuing after unknown status: %s", status);
    }
  }
}

export function parseNanoGptVideoModels(value: unknown): Array<{ id: string; name: string }> {
  const seen = new Set<string>();
  const models: Array<{ id: string; name: string }> = [];
  for (const record of modelListEntries(value) ?? []) {
    const id = readString(record.id) ?? readString(record.model);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    models.push({ id, name: readString(record.name) ?? readString(record.displayName) ?? id });
  }
  return models;
}

function requestNanoGptVideoModels(baseUrl: string, apiKey: string, signal?: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (apiKey.trim()) headers["x-api-key"] = apiKey.trim();
  return publicHttpsFetch(
    nanoGptVideoListUrl(baseUrl),
    {
      method: "GET",
      headers,
      signal,
    },
    MODEL_LIST_MAX_BYTES,
  );
}

function nanoGptVideoListUrl(baseUrl: string): string {
  const url = new URL(buildNanoGptVideoUrl(baseUrl, "v1/video-models"));
  url.searchParams.set("detailed", "true");
  return url.toString();
}

/** What NanoGPT lists for each video model. Its sizes are plain values or the options of a menu. */
const nanoGptVideoModels = keptModelList("video-gen/nanogpt", (entry) => {
  const supported = asRecord(entry.supported_parameters);
  const parameters = asRecord(supported.parameters);
  const { enum: values, options } = asRecord(parameters.resolution);
  return {
    resolutions: readStrings(values ?? (Array.isArray(options) ? options.map((option) => asRecord(option).value) : [])),
    // Each model has its own name for the field, and this one as another name where it takes the picture itself.
    lastFrame: Object.entries(parameters).some(
      ([name, field]) =>
        name === "lastImageDataUrl" || readStrings(asRecord(field).aliases).includes("lastImageDataUrl"),
    ),
    promptMaxLength: typeof supported.max_prompt_characters === "number" ? supported.max_prompt_characters : null,
  };
});

const loadNanoGptVideoModels = (baseUrl: string, apiKey: string) =>
  nanoGptVideoModels.load(nanoGptVideoListUrl(baseUrl), () =>
    requestNanoGptVideoModels(baseUrl, apiKey, AbortSignal.timeout(MODEL_LIST_TIMEOUT_MS)),
  );

export async function fetchNanoGptVideoModels(
  baseUrl: string,
  apiKey: string,
  signal?: AbortSignal,
): Promise<Array<{ id: string; name: string }>> {
  const response = await requestNanoGptVideoModels(baseUrl, apiKey, signal);
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`NanoGPT video model discovery returned ${response.status}: ${formatProviderError(text)}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(text) as unknown;
  } catch {
    throw new Error(`NanoGPT video model discovery returned non-JSON response: ${text.slice(0, 300)}`);
  }
  return parseNanoGptVideoModels(json);
}

async function generateNanoGptVideo(
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  if (!apiKey.trim()) throw new Error("NanoGPT video generation requires a NanoGPT API key");
  const model = request.model?.trim();
  if (!model) throw new Error("NanoGPT video generation requires a selected video model");

  const { referenceImage, lastFrameImage, characterImages: people = [] } = request;
  const listed =
    request.resolution || lastFrameImage || people.length > 0
      ? (await untilAborted(loadNanoGptVideoModels(baseUrl, apiKey), request.signal))?.get(model.toLowerCase())
      : undefined;
  let body: Record<string, unknown> = {
    model,
    prompt: request.prompt,
    duration: `${Math.max(1, Math.trunc(request.durationSeconds))}s`,
    aspect_ratio: request.aspectRatio,
  };
  if (request.resolution) {
    body.resolution =
      fitResolution(request.resolution, listed?.resolutions ?? []) ??
      (request.resolution === "768p" ? "720p" : request.resolution);
  }
  const firstFrameOnly = referenceImage ? { ...body, imageDataUrl: referenceImageToDataUri(referenceImage) } : body;
  const asksForPeople = people.length > 0 ? NANOGPT_PEOPLE_MODELS.get(model.toLowerCase()) : undefined;
  if (asksForPeople) {
    body.prompt = withPictureNote(
      request.prompt,
      characterPictureNote(people, asksForPeople.tag),
      listed?.promptMaxLength,
    );
    body[asksForPeople.modeField] = "reference-to-video";
  }
  if (referenceImage && (lastFrameImage || asksForPeople)) {
    const pictures = [referenceImage, ...(lastFrameImage ? [lastFrameImage] : []), ...people];
    // Kling reads only JPEG and PNG.
    const [first, ...others] = await fitNanoGPTReferences(body, pictures.map(referenceImageToDataUri), "jpeg");
    body.imageDataUrl = first;
    if (lastFrameImage) body.lastImageDataUrl = others.shift();
    if (asksForPeople) body.referenceImages = others;
    if (Buffer.byteLength(JSON.stringify(body)) > NANOGPT_MAX_REQUEST_BYTES) {
      if (lastFrameImage && asksForPeople) {
        logger.warn("[video-gen/nanogpt] Together the pictures pass NanoGPT's 4 MB limit; leaving the people out");
        return generateNanoGptVideo(baseUrl, apiKey, { ...request, characterImages: [] });
      }
      logger.warn("[video-gen/nanogpt] Together the pictures pass NanoGPT's 4 MB limit; sending the first frame alone");
      body = firstFrameOnly;
    }
  } else {
    body = firstFrameOnly;
  }
  logDebugOverride(
    request.debugMode === true || isDebugAgentsEnabled(),
    "[video-gen/nanogpt] final request payload:\n%s",
    debugJson({
      ...body,
      ...(body.imageDataUrl ? { imageDataUrl: "[redacted reference image]" } : {}),
      ...(body.lastImageDataUrl ? { lastImageDataUrl: "[redacted reference image]" } : {}),
      ...(body.referenceImages ? { referenceImages: "[redacted reference images]" } : {}),
    }),
  );

  const started = await publicHttpsFetch(
    buildNanoGptVideoUrl(baseUrl, "generate-video"),
    {
      method: "POST",
      headers: hostedVideoJsonHeaders("x-api-key", apiKey),
      body: JSON.stringify(body),
      signal: request.signal,
    },
    MAX_VIDEO_API_RESPONSE_BYTES,
  );
  const startText = await started.text();
  if (!started.ok) {
    throw new Error(`NanoGPT video generation returned ${started.status}: ${formatProviderError(startText)}`);
  }
  let startJson: unknown;
  try {
    startJson = JSON.parse(startText) as unknown;
  } catch {
    throw new Error(`NanoGPT video generation returned non-JSON response: ${startText.slice(0, 300)}`);
  }
  const startRecord = asRecord(startJson);
  const startData = asRecord(startRecord.data);
  const requestId =
    readString(startRecord.runId) ??
    readString(startRecord.id) ??
    readString(startData.runId) ??
    readString(startData.id);
  if (!requestId) throw new Error("NanoGPT video generation response did not include a run id");

  const pollUrl = new URL(buildNanoGptVideoUrl(baseUrl, "video/status"));
  pollUrl.searchParams.set("requestId", requestId);
  while (true) {
    await delayWithSignal(NANOGPT_POLL_INTERVAL_MS, request.signal);
    const polled = await publicHttpsFetch(
      pollUrl.toString(),
      {
        method: "GET",
        headers: hostedVideoJsonHeaders("x-api-key", apiKey),
        signal: request.signal,
      },
      MAX_VIDEO_API_RESPONSE_BYTES,
    );
    const pollText = await polled.text();
    if (!polled.ok) {
      throw new Error(`NanoGPT video polling returned ${polled.status}: ${formatProviderError(pollText)}`);
    }
    let pollJson: unknown;
    try {
      pollJson = JSON.parse(pollText) as unknown;
    } catch {
      throw new Error(`NanoGPT video polling returned non-JSON response: ${pollText.slice(0, 300)}`);
    }
    const pollRecord = asRecord(pollJson);
    const data = asRecord(pollRecord.data);
    const status = (readString(data.status) ?? readString(pollRecord.status))?.toUpperCase();
    if (status === "COMPLETED") {
      const url = findVideoUri(data.output) ?? findVideoUri(pollRecord.output);
      if (!url) throw new Error("NanoGPT completed without a downloadable video URL");
      return downloadHostedVideo(url, "NanoGPT", request.signal);
    }
    if (status === "FAILED" || status === "CANCELED" || status === "CANCELLED") {
      const reason =
        readString(data.userFriendlyError) ??
        readString(data.error) ??
        readString(data.message) ??
        readString(pollRecord.error);
      throw new Error(`NanoGPT video generation ${status.toLowerCase()}${reason ? `: ${reason}` : ""}`);
    }
    if (status && status !== "IN_QUEUE" && status !== "IN_PROGRESS" && status !== "PENDING") {
      logger.debug("[video-gen/nanogpt] continuing after unknown status: %s", status);
    }
  }
}

async function generateSeedanceVideo(
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  if (isToAPIsMediaUrl(baseUrl)) return generateToAPIsVideo(baseUrl, apiKey, request, MAX_VIDEO_RESPONSE_BYTES);
  if (!apiKey.trim()) throw new Error("Seedance video generation requires a Seedance API key");
  const model = request.model?.trim() || DEFAULT_SEEDANCE_VIDEO_MODEL;
  const startUrl = buildSeedanceUrl(baseUrl, "v1/videos/generations");
  const imageUrls = await seedanceReferenceImageUrls(request);
  const duration = Math.min(15, Math.max(4, Math.trunc(request.durationSeconds)));
  const body: Record<string, unknown> = {
    model,
    input: {
      prompt: request.prompt,
      generation_type: imageUrls.length > 0 ? "image-to-video" : "text-to-video",
      duration,
      aspect_ratio: request.aspectRatio,
      resolution: request.resolution || DEFAULT_SEEDANCE_VIDEO_RESOLUTION,
      generate_audio: false,
      watermark: false,
      web_search: false,
      return_last_frame: false,
      seed: -1,
      ...(imageUrls.length > 0 ? { image_urls: imageUrls } : {}),
    },
  };

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (attempt > 1) {
      logger.warn("[video-gen/seedance] Retrying failed generation after opaque provider task failure");
    }
    const started = await publicHttpsFetch(
      startUrl,
      {
        method: "POST",
        headers: hostedVideoJsonHeaders("Authorization", apiKey),
        body: JSON.stringify(body),
        signal: request.signal,
      },
      MAX_VIDEO_API_RESPONSE_BYTES,
    );

    const startText = await started.text();
    if (!started.ok) {
      throw new Error(`Seedance video generation returned ${started.status}: ${formatProviderError(startText)}`);
    }
    let startJson: unknown;
    try {
      startJson = JSON.parse(startText) as unknown;
    } catch {
      throw new Error(`Seedance video generation returned non-JSON response: ${startText.slice(0, 300)}`);
    }
    const taskId = readSeedanceTaskId(startJson);
    if (!taskId) {
      throw new Error("Seedance video generation response did not include a taskId");
    }

    const pollUrl = buildSeedanceUrl(baseUrl, `v1/tasks/${encodeURIComponent(taskId)}`);
    while (true) {
      await delayWithSignal(SEEDANCE_POLL_INTERVAL_MS, request.signal);
      const polled = await publicHttpsFetch(
        pollUrl,
        {
          method: "GET",
          headers: hostedVideoJsonHeaders("Authorization", apiKey),
          signal: request.signal,
        },
        MAX_VIDEO_API_RESPONSE_BYTES,
      );
      const pollText = await polled.text();
      if (!polled.ok) {
        throw new Error(`Seedance video polling returned ${polled.status}: ${formatProviderError(pollText)}`);
      }
      let pollJson: unknown;
      try {
        pollJson = JSON.parse(pollText) as unknown;
      } catch {
        throw new Error(`Seedance video polling returned non-JSON response: ${pollText.slice(0, 300)}`);
      }
      const status = readSeedanceStatus(pollJson);
      if (status && ["completed", "succeeded", "success", "done"].includes(status)) {
        const url = findVideoUri(pollJson);
        if (!url) {
          logger.warn({ bodyLength: pollText.length }, "[video-gen/seedance] completed response without video URL");
          logger.debug("[video-gen/seedance] completed response body: %s", pollText.slice(0, 2000));
          throw new Error("Seedance response did not include a downloadable video");
        }
        const auth = isTrustedSeedanceDownloadOrigin(url, baseUrl) ? { Authorization: `Bearer ${apiKey}` } : undefined;
        return downloadHostedVideo(url, "Seedance", request.signal, auth);
      }
      if (status && ["failed", "error", "cancelled", "canceled", "expired"].includes(status)) {
        const errorMessage = formatSeedanceOperationError(pollJson);
        logger.warn(
          "[video-gen/seedance] task %s failed attempt %d/%d status=%s reason=%s response=%s",
          taskId,
          attempt,
          maxAttempts,
          status,
          errorMessage,
          compactJsonForLog(pollJson, 2000),
        );
        if (attempt < maxAttempts && isRetryableSeedanceTaskFailure(status, errorMessage)) {
          break;
        }
        throw new Error(`Seedance video generation ${status}: ${errorMessage}`);
      }
      if (status && !["pending", "queued", "processing", "running", "in_progress"].includes(status)) {
        logger.debug("[video-gen/seedance] continuing after unknown status: %s", status);
      }
    }
  }

  throw new Error("Seedance video generation failed after retrying an opaque provider task failure");
}

async function generateAtlasCloudVideo(
  baseUrl: string,
  apiKey: string,
  request: VideoGenerationRequest,
): Promise<VideoGenerationResult> {
  const { referenceImage, lastFrameImage, characterImages: people = [] } = request;
  // Atlas Cloud numbers the pictures with the frames first.
  const firstPerson = lastFrameImage ? 3 : 2;
  const requestInput = {
    model: request.model?.trim() || DEFAULT_ATLAS_CLOUD_VIDEO_MODEL,
    prompt: withPictureNote(
      request.prompt,
      characterPictureNote(people, (index) => `@image_${firstPerson + index}`),
    ),
    durationSeconds: request.durationSeconds,
    aspectRatio: request.aspectRatio,
    resolution: request.resolution === "768p" ? undefined : request.resolution,
    referenceImageDataUrl: referenceImage ? referenceImageToDataUri(referenceImage) : undefined,
    lastFrameImageDataUrl: lastFrameImage ? referenceImageToDataUri(lastFrameImage) : undefined,
    characterImageDataUrls: people.map(referenceImageToDataUri),
    modelOptions: request.atlasModelOptions,
  };
  // Atlas Cloud models do not share one input shape; fit the request to the model's published schema when it has one.
  const schema = await fetchAtlasCloudModelSchema(requestInput.model, request.signal);
  const adapted = schema ? adaptAtlasCloudVideoRequest(requestInput, schema) : null;
  // Without a schema there is nothing to check the user's options against, so they are sent as chosen.
  const body = adapted?.body ?? { ...request.atlasModelOptions, ...buildAtlasCloudVideoRequest(requestInput) };
  if (adapted && adapted.adjustments.length > 0) {
    // A dropped illustration changes what the user gets back, so it is a warning rather than routine fitting.
    logger[adapted.referenceImageDropped ? "warn" : "info"](
      "[video-gen/atlas-cloud] fitted request to %s: %s",
      requestInput.model,
      adapted.adjustments.join("; "),
    );
  }
  logDebugOverride(request.debugMode === true, "[video-gen/atlas-cloud] final request payload:\n%s", debugJson(body));
  const outputUrl = await runAtlasCloudPrediction({
    baseUrl,
    apiKey,
    kind: "video",
    body,
    signal: request.signal,
  });
  let sameOrigin: boolean;
  try {
    sameOrigin = new URL(outputUrl).origin === new URL(baseUrl).origin;
  } catch {
    throw new Error("Atlas Cloud returned an invalid video URL");
  }
  return downloadHostedVideo(
    outputUrl,
    "Atlas Cloud",
    request.signal,
    sameOrigin ? { Authorization: `Bearer ${apiKey}` } : undefined,
  );
}

function withVideoGenerationDeadline<T>(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const onAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal?.aborted) {
    controller.abort(externalSignal.reason);
  }
  const timeout = setTimeout(() => controller.abort(new VideoGenerationDeadlineError(timeoutMs)), timeoutMs);
  if (externalSignal?.aborted) {
    controller.abort(externalSignal.reason);
  } else {
    externalSignal?.addEventListener("abort", onAbort, { once: true });
  }
  return run(controller.signal).finally(() => {
    clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", onAbort);
  });
}

function buildGeminiInteractionsUrl(baseUrl: string): string {
  const fallback = "https://generativelanguage.googleapis.com/v1beta";
  const raw = (baseUrl || fallback).trim().replace(/\/+$/, "") || fallback;
  try {
    const url = new URL(raw);
    if (!/\/interactions\/?$/i.test(url.pathname)) {
      url.pathname = `${url.pathname.replace(/\/+$/, "")}/interactions`;
    }
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return `${fallback}/interactions`;
  }
}

function buildGoogleVeoPredictUrl(baseUrl: string, model: string): string {
  return buildGoogleVeoUrl(baseUrl, `models/${encodeURIComponent(model)}:predictLongRunning`);
}

function buildGoogleVeoOperationUrl(baseUrl: string, operationName: string): string {
  if (/^https:\/\//i.test(operationName)) return operationName;
  return buildGoogleVeoUrl(baseUrl, operationName);
}

function buildGoogleVeoUrl(baseUrl: string, path: string): string {
  return joinHostedVideoUrl(baseUrl, "https://generativelanguage.googleapis.com/v1beta", /\/models(?:\/.*)?$/i, path);
}

function buildXaiVideosUrl(baseUrl: string, path: string): string {
  return joinHostedVideoUrl(baseUrl, "https://api.x.ai/v1", /\/videos(?:\/.*)?$/i, path);
}

function buildOpenRouterVideosUrl(baseUrl: string, path: string): string {
  return joinHostedVideoUrl(baseUrl, "https://openrouter.ai/api/v1", /\/videos(?:\/.*)?$/i, path);
}

function buildOpenRouterContentUrl(baseUrl: string, jobId: string): string {
  const url = new URL(buildOpenRouterVideosUrl(baseUrl, `videos/${encodeURIComponent(jobId)}/content`));
  url.searchParams.set("index", "0");
  return url.toString();
}

export function buildNanoGptVideoUrl(baseUrl: string, path: string): string {
  const fallback = "https://nano-gpt.com/api";
  const raw = (baseUrl || fallback).trim().replace(/\/+$/, "") || fallback;
  try {
    const url = new URL(raw);
    const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.protocol !== "https:" || (hostname !== "nano-gpt.com" && !hostname.endsWith(".nano-gpt.com"))) {
      throw new Error("NanoGPT video connections must use an official nano-gpt.com HTTPS endpoint");
    }
    const root = url.pathname.replace(/\/+$/, "").replace(/\/v1$/i, "");
    url.pathname = `${root}/${path.replace(/^\/+/, "")}`;
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("NanoGPT video connections")) throw error;
    throw new Error(`Invalid NanoGPT base URL: ${baseUrl}`);
  }
}

function buildSeedanceUrl(baseUrl: string, path: string): string {
  const fallback = "https://api.seedance2.ai";
  const configured = baseUrl.trim();
  const raw = (configured || fallback).replace(/\/+$/, "");
  try {
    const url = new URL(raw);
    const root = url.pathname.replace(/\/+$/, "").replace(/\/v1(?:\/.*)?$/i, "");
    url.pathname = `${root}/${path.replace(/^\/+/, "")}`;
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    throw new Error(`Invalid Seedance base URL: ${baseUrl}`);
  }
}

function isTrustedSeedanceDownloadOrigin(url: string, baseUrl: string): boolean {
  try {
    const parsed = new URL(url);
    const configured = new URL(buildSeedanceUrl(baseUrl, "v1/tasks/origin-check"));
    return parsed.origin === configured.origin;
  } catch {
    return false;
  }
}

async function downloadOpenRouterVideo(
  url: string,
  apiKey: string,
  signal: AbortSignal | undefined,
  apiUrl: string,
): Promise<VideoGenerationResult> {
  let target: URL;
  try {
    target = new URL(url, apiUrl);
  } catch {
    throw new Error("OpenRouter video generation returned an invalid content URL");
  }
  if (target.username || target.password) {
    throw new Error("OpenRouter video content URL must not contain credentials");
  }
  const auth = target.origin === new URL(apiUrl).origin ? { Authorization: `Bearer ${apiKey}` } : undefined;
  return downloadHostedVideo(target, "OpenRouter", signal, auth);
}

function referenceImageToDataUri(image: VideoReferenceImage): string {
  return `data:${image.mimeType};base64,${stripDataUrl(image.base64)}`;
}

async function seedanceReferenceImageUrls(request: VideoGenerationRequest): Promise<string[]> {
  if (!request.referenceImage) return [];
  const firstFrame = await seedanceReferenceImageUrl(
    request.referenceImage,
    "first frame",
    request.publicReferenceUpload,
    request.signal,
  );
  if (!request.lastFrameImage) {
    return [firstFrame];
  }
  if (videoReferenceImagesMatch(request.referenceImage, request.lastFrameImage)) return [firstFrame, firstFrame];
  const lastFrame = await seedanceReferenceImageUrl(
    request.lastFrameImage,
    "last frame",
    request.publicReferenceUpload,
    request.signal,
  );
  return [firstFrame, lastFrame];
}

async function seedanceReferenceImageUrl(
  image: VideoReferenceImage,
  label: string,
  publicUpload: VideoGenerationRequest["publicReferenceUpload"],
  signal: AbortSignal | undefined,
): Promise<string> {
  const raw = image.url?.trim();
  if (raw) {
    if (/^https:\/\//i.test(raw)) return raw;
    if (/^http:\/\//i.test(raw)) {
      let message = `Seedance ${label} reference URL must be public HTTPS.`;
      try {
        const parsed = new URL(raw);
        message = `Seedance ${label} reference URL must be public HTTPS, but Marinara resolved ${parsed.protocol}//${parsed.host}.`;
      } catch {
        // Keep the generic message for malformed URLs.
      }
      throw new Error(message);
    }
    const publicBaseUrl = getVideoReferencePublicBaseUrl();
    if (publicBaseUrl) {
      try {
        const resolved = new URL(raw, publicBaseUrl);
        if (resolved.protocol === "https:") return resolved.toString();
      } catch {
        // Fall through to the setup error below.
      }
    }
  }

  // Single upload fallback for both the raw-URL and no-URL paths.
  const uploaded = await maybeUploadSeedanceReferenceImage(image, label, publicUpload, signal);
  if (uploaded) return uploaded;

  if (!raw) {
    throw new Error(
      `Seedance ${label} reference has no public HTTPS URL. ` +
        "Converted images, such as WebP illustrations prepared as PNG, require Upload Seedance reference frames temporarily " +
        "to be enabled in this video generation connection, even when VIDEO_REFERENCE_PUBLIC_BASE_URL is configured. " +
        "Alternatively, select a PNG/JPEG illustration with a publicly reachable HTTPS URL.",
    );
  }

  throw new Error(
    `Seedance image-to-video references require a publicly reachable HTTPS image URL for the ${label}. ` +
      "Expose Marinara through a public HTTPS tunnel such as Cloudflare Tunnel or ngrok, then set " +
      "VIDEO_REFERENCE_PUBLIC_BASE_URL to that origin, or turn on Upload Seedance reference frames temporarily " +
      "in this video generation connection before generating first/last-frame Seedance clips.",
  );
}

async function maybeUploadSeedanceReferenceImage(
  image: VideoReferenceImage,
  label: string,
  publicUpload: VideoGenerationRequest["publicReferenceUpload"],
  signal: AbortSignal | undefined,
): Promise<string | null> {
  if (!publicUpload?.enabled) return null;
  const expiry = normalizeReferenceUploadExpiry(publicUpload.expiry);
  const base64 = stripDataUrl(image.base64);
  const buffer = Buffer.from(base64, "base64");
  if (buffer.length === 0) {
    throw new Error(`Seedance ${label} reference image could not be uploaded because it is empty.`);
  }

  const filename = `marinara-seedance-${label.replace(/\s+/g, "-")}-${Date.now()}${imageExtension(image.mimeType)}`;
  const upload = buildMultipartFormDataBody({
    fields: {
      reqtype: "fileupload",
      time: expiry,
    },
    file: {
      fieldName: "fileToUpload",
      filename,
      contentType: image.mimeType,
      data: buffer,
    },
  });

  logger.warn("[video-gen/seedance] Uploading %s reference image to a temporary public URL for %s", label, expiry);
  const res = await publicHttpsFetch(
    LITTERBOX_UPLOAD_URL,
    {
      method: "POST",
      headers: upload.headers,
      body: upload.body,
      signal,
    },
    4096,
  );
  const text = (await res.text()).trim();
  if (!res.ok) {
    throw new Error(`Temporary Seedance reference upload returned ${res.status}: ${formatProviderError(text)}`);
  }
  if (!/^https:\/\//i.test(text)) {
    throw new Error(`Temporary Seedance reference upload did not return an HTTPS URL: ${formatProviderError(text)}`);
  }
  return text;
}

function buildMultipartFormDataBody(input: {
  fields: Record<string, string>;
  file: {
    fieldName: string;
    filename: string;
    contentType: string;
    data: Buffer;
  };
}): { body: Buffer; headers: Record<string, string> } {
  const boundary = `----MarinaraEngine${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const chunks: Buffer[] = [];
  const appendText = (value: string) => chunks.push(Buffer.from(value, "utf8"));

  for (const [name, value] of Object.entries(input.fields)) {
    appendText(`--${boundary}\r\n`);
    appendText(`Content-Disposition: form-data; name="${escapeMultipartToken(name)}"\r\n\r\n`);
    appendText(`${value}\r\n`);
  }

  appendText(`--${boundary}\r\n`);
  appendText(
    `Content-Disposition: form-data; name="${escapeMultipartToken(input.file.fieldName)}"; filename="${escapeMultipartToken(input.file.filename)}"\r\n`,
  );
  appendText(`Content-Type: ${input.file.contentType}\r\n\r\n`);
  chunks.push(input.file.data);
  appendText(`\r\n--${boundary}--\r\n`);

  const body = Buffer.concat(chunks);
  return {
    body,
    headers: {
      "Content-Type": `multipart/form-data; boundary=${boundary}`,
      "Content-Length": String(body.length),
    },
  };
}

function escapeMultipartToken(value: string): string {
  return value.replace(/[\r\n"]/g, "_");
}

function normalizeReferenceUploadExpiry(
  value: VideoReferencePublicUploadOptions["expiry"],
): VideoReferencePublicUploadExpiry {
  return LITTERBOX_EXPIRY_VALUES.has(value as VideoReferencePublicUploadExpiry)
    ? (value as VideoReferencePublicUploadExpiry)
    : "12h";
}

function imageExtension(mimeType: VideoReferenceImage["mimeType"]): ".jpg" | ".png" {
  return mimeType === "image/jpeg" ? ".jpg" : ".png";
}

function videoReferenceImagesMatch(first: VideoReferenceImage, second: VideoReferenceImage): boolean {
  if (first.url && second.url && first.url === second.url) return true;
  return first.mimeType === second.mimeType && stripDataUrl(first.base64) === stripDataUrl(second.base64);
}

function buildGoogleVeoStartBody(
  request: VideoGenerationRequest,
  durationSeconds: GoogleVeoDuration,
  resolution: GoogleVeoResolution,
  imageEncoding: GoogleVeoImageEncoding,
): {
  instances: Array<Record<string, unknown>>;
  parameters: {
    aspectRatio: VideoGenerationRequest["aspectRatio"];
    durationSeconds: GoogleVeoDuration;
    resolution: GoogleVeoResolution;
  };
} {
  const instance: Record<string, unknown> = { prompt: request.prompt };
  if (request.referenceImage) {
    instance.image = googleVeoImage(request.referenceImage, imageEncoding);
    instance.lastFrame = googleVeoImage(request.lastFrameImage ?? request.referenceImage, imageEncoding);
  }
  return {
    instances: [instance],
    parameters: {
      aspectRatio: request.aspectRatio,
      durationSeconds,
      resolution,
    },
  };
}

async function startGoogleVeoGeneration(
  endpoint: string,
  apiKey: string,
  body: unknown,
  signal: AbortSignal | undefined,
): Promise<{ ok: boolean; status: number; text: string }> {
  const started = await publicHttpsFetch(
    endpoint,
    {
      method: "POST",
      headers: hostedVideoJsonHeaders("x-goog-api-key", apiKey),
      body: JSON.stringify(body),
      signal,
    },
    MAX_VIDEO_API_RESPONSE_BYTES,
  );
  return {
    ok: started.ok,
    status: started.status,
    text: await started.text(),
  };
}

function shouldRetryGoogleVeoBytesPayload(status: number, text: string): boolean {
  return (
    status === 400 &&
    /inline\s*data/i.test(text) &&
    /not supported|isn't supported|is not supported|remove it/i.test(text)
  );
}

function googleVeoImage(
  image: VideoReferenceImage,
  encoding: GoogleVeoImageEncoding,
): { inlineData: { mimeType: string; data: string } } | { bytesBase64Encoded: string; mimeType: string } {
  if (encoding === "bytesBase64Encoded") {
    return {
      bytesBase64Encoded: stripDataUrl(image.base64),
      mimeType: image.mimeType,
    };
  }
  return {
    inlineData: {
      mimeType: image.mimeType,
      data: stripDataUrl(image.base64),
    },
  };
}

function normalizeGeminiOmniDuration(value: number): number {
  return Math.min(15, Math.max(3, Math.trunc(value)));
}

function normalizeGoogleVeoResolution(value: VideoGenerationRequest["resolution"]): GoogleVeoResolution {
  return value === "1080p" ? "1080p" : DEFAULT_GOOGLE_VEO_RESOLUTION;
}

function normalizeGoogleVeoDuration(
  value: number,
  hasReferenceImage: boolean,
  resolution: GoogleVeoResolution,
): GoogleVeoDuration {
  if (hasReferenceImage || resolution === "1080p") return 8;
  if (value <= 5) return 4;
  if (value <= 7) return 6;
  return 8;
}

function extractMp4(value: unknown): string | null {
  const found = findContentRecord(value);
  if (!found) return null;
  return (
    readString(found.data) ??
    readString(found.base64) ??
    readString(found.base64_data) ??
    readString(found.videoBytes) ??
    readString(found.video_bytes) ??
    readString(found.bytesBase64Encoded) ??
    null
  );
}

function findVideoUri(value: unknown, depth = 0): string | null {
  if (depth > 8 || value === null || value === undefined) return null;
  if (typeof value === "string") {
    return /^https?:\/\//i.test(value.trim()) ? value.trim() : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findVideoUri(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const uri =
    readString(record.uri) ??
    readString(record.url) ??
    readString(record.downloadUri) ??
    readString(record.download_uri) ??
    readString(record.fileUri) ??
    readString(record.file_uri);
  if (uri) return uri;
  for (const key of [
    "response",
    "data",
    "results",
    "output",
    "outputs",
    "videos",
    "videoUrls",
    "video_urls",
    "generateVideoResponse",
    "generatedSamples",
    "generatedVideos",
    "video",
    "file",
  ]) {
    const found = findVideoUri(record[key], depth + 1);
    if (found) return found;
  }
  return null;
}

function findContentRecord(value: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 8 || value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findContentRecord(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const type = readString(record.type)?.toLowerCase();
  const mimeType = (readString(record.mime_type) ?? readString(record.mimeType) ?? "").toLowerCase();
  const hasData =
    typeof record.data === "string" ||
    typeof record.base64 === "string" ||
    typeof record.base64_data === "string" ||
    typeof record.videoBytes === "string" ||
    typeof record.video_bytes === "string" ||
    typeof record.bytesBase64Encoded === "string";
  if (hasData && (type === "video" || mimeType === "video/mp4" || mimeType === "")) {
    return record;
  }
  const inlineData = record.inline_data ?? record.inlineData;
  if (inlineData) {
    const found = findContentRecord(inlineData, depth + 1);
    if (found) return found;
  }
  for (const key of [
    "response",
    "generateVideoResponse",
    "generatedSamples",
    "generatedVideos",
    "video",
    "inline_data",
    "inlineData",
    "steps",
    "content",
    "parts",
    "output_video",
    "outputVideo",
  ]) {
    const found = findContentRecord(record[key], depth + 1);
    if (found) return found;
  }
  return null;
}

function summarizeGoogleVeoMissingVideoReason(value: unknown): string | null {
  const reasons = new Set<string>();
  collectGoogleVeoReasonStrings(value, reasons);
  return [...reasons].slice(0, 5).join("; ") || null;
}

function collectGoogleVeoReasonStrings(value: unknown, reasons: Set<string>, depth = 0): void {
  if (depth > 8 || value === null || value === undefined || reasons.size >= 8) return;
  if (Array.isArray(value)) {
    for (const item of value) collectGoogleVeoReasonStrings(item, reasons, depth + 1);
    return;
  }
  if (typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  for (const key of [
    "raiMediaFilteredReasons",
    "filteredReasons",
    "blockReason",
    "blockedReason",
    "finishReason",
    "message",
    "reason",
  ]) {
    const raw = record[key];
    if (typeof raw === "string" && raw.trim()) reasons.add(`${key}: ${raw.trim().slice(0, 300)}`);
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (typeof item === "string" && item.trim()) reasons.add(`${key}: ${item.trim().slice(0, 300)}`);
        else collectGoogleVeoReasonStrings(item, reasons, depth + 1);
      }
    }
  }
  for (const key of [
    "response",
    "generateVideoResponse",
    "generatedSamples",
    "generatedVideos",
    "safetyRatings",
    "promptFeedback",
    "error",
    "metadata",
  ]) {
    collectGoogleVeoReasonStrings(record[key], reasons, depth + 1);
  }
}

function readFirstString(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  for (const item of value) {
    const text = readString(item);
    if (text) return text;
  }
  return null;
}

function readSeedanceTaskId(value: unknown): string | null {
  const root = asRecord(value);
  const data = asRecord(root.data);
  return (
    readString(root.taskId) ??
    readString(root.task_id) ??
    readString(root.id) ??
    readString(data.taskId) ??
    readString(data.task_id) ??
    readString(data.id)
  );
}

function readSeedanceStatus(value: unknown): string | null {
  const root = asRecord(value);
  const data = asRecord(root.data);
  return (
    (
      readString(root.status) ??
      readString(root.state) ??
      readString(data.status) ??
      readString(data.state) ??
      readString(data.task_status)
    )?.toLowerCase() ?? null
  );
}

function formatOperationError(value: unknown): string {
  if (!value) return "Unknown operation error";
  if (typeof value === "string") return value.slice(0, 500);
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const message = readString(record.message);
    const code = readString(record.code);
    if (message && code) return `${message} (${code})`;
    if (message) return message;
  }
  return (JSON.stringify(value) ?? String(value)).slice(0, 500);
}

function formatSeedanceOperationError(value: unknown): string {
  const root = asRecord(value);
  const data = asRecord(root.data);
  const candidates: unknown[] = [
    root.error,
    root.failed_reason,
    root.failedReason,
    root.failure_reason,
    root.failureReason,
    root.error_message,
    root.errorMessage,
    root.message,
    root.reason,
    root.raiMediaFilteredReasons,
    root.rai_media_filtered_reasons,
    data.error,
    data.failed_reason,
    data.failedReason,
    data.failure_reason,
    data.failureReason,
    data.failed_message,
    data.failedMessage,
    data.error_message,
    data.errorMessage,
    data.message,
    data.reason,
    data.raiMediaFilteredReasons,
    data.rai_media_filtered_reasons,
  ];
  for (const candidate of candidates) {
    const message = formatOperationError(candidate);
    if (message && message !== "Unknown operation error") return message;
  }
  return "Unknown operation error";
}

function isRetryableSeedanceTaskFailure(status: string, message: string): boolean {
  return (status === "failed" || status === "error") && message.trim().toLowerCase() === "unknown operation error";
}

function compactJsonForLog(value: unknown, maxLength: number): string {
  try {
    return JSON.stringify(value).replace(/\s+/g, " ").slice(0, maxLength);
  } catch {
    return String(value).replace(/\s+/g, " ").slice(0, maxLength);
  }
}
