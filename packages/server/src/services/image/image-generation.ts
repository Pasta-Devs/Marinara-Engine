// Service: Image Generation
// Calls image generation APIs (OpenAI DALL-E, Pollinations, Stability, etc.)
// based on a user's configured image_generation connection.

import { mediaJobStarted, runAsMediaJob } from "../background-work.js";
import { cancelComfyUiPromptOnAbort, COMFYUI_SUBMIT_CANCEL_WAIT_MS } from "./comfyui-cancel.js";
import { decryptCustomHeaders } from "../../utils/stored-secrets.js";
import { sleep } from "../../utils/sleep.js";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { sha256Hex } from "../../utils/sha256.js";
import { crc32Buffer } from "../../utils/crc32.js";
import { inflateRawSync, inflateZlibSync } from "../../platform/zlib.js";
import { openWebSocketWithHeaders } from "../../platform/http-client.js";
import { newId } from "../../utils/id-generator.js";
import {
  CODEX_IMAGE_MODEL,
  COMFYUI_PLACEHOLDER_REFERENCE_BASE64,
  SPICYAPI_IMAGE_MODELS,
  buildComfyUiLoraWorkflowReplacements,
  DEFAULT_AUTOMATIC1111_DEFAULTS,
  DEFAULT_COMFYUI_DEFAULTS,
  DEFAULT_NOVELAI_DEFAULTS,
  novelAiRecommendedSettings,
  mergeNegativePrompt,
  mergePromptPrefix,
  imageConnectionMakesAnimatedGif,
  imageEditValidationError,
  imageServiceEnd,
  imageServiceEndMessage,
  isOpenAIGptImageModel,
  isOpenRouterTransparentImageModel,
  isOpenAIGptImage2Model,
  isOpenAIGptImage25Model,
  OPENAI_GIF_MAX_FRAMES,
  resolveImageBackend,
  resolveOpenAIGifAnimation,
  supportsOpenAITransparentBackground,
  resolveOpenAIImageQuality,
  type Automatic1111Defaults,
  type ComfyUiDefaults,
  type ImageGenerationDefaultsProfile,
  type NovelAiDefaults,
  type SceneIllustrationCharacterPrompt,
  NOVELAI_TRANSPARENCY_TAGS,
  fitResolution,
  base64ByteLength,
  utf8ByteLength,
} from "@marinara-engine/shared";
import { requireProviderPermission } from "../connections/provider-permission.js";
import { requestEndpoint } from "../storage/connection-accounts.storage.js";
import {
  isNativeNovelAiHost,
  resolveNovelAiCharacterPromptLimit,
  supportsNovelAiCharacterPrompts,
} from "./character-prompts.js";
import {
  getComfyUiGenTimeoutSetting,
  getImageGenMaxResponseBytesSetting,
  getImageGenTimeoutMs,
  isImageLocalUrlsEnabled,
} from "../../config/runtime-config.js";
import {
  mediaProviderLaneGapMs,
  mediaProviderLaneKey,
  runInMediaProviderLane,
  runMediaGenerationRequest,
} from "./image-generation-queue.js";
import { runSharedGpuTurn } from "../generation/shared-gpu-turns.js";
import { generateRunPodComfyUI } from "./runpod-comfyui.service.js";
import { GenerationTimeoutError } from "../../lib/app-error.js";
import { debugJson, logger, logDebugOverride } from "../../lib/logger.js";
import {
  normalizeLoopbackUrl,
  parseImageDataUrl,
  resolveInside,
  safeFetch,
  type SafeFetchOptions,
  validateOutboundUrl,
} from "../../utils/security.js";
import { notifyGenerationFallback } from "../generation/fallback-notification.js";
import {
  isConnectionAdmissionFailure,
  splitConnectionAttemptAcrossFallback,
  type ConnectionAttemptOutcome,
  withConnectionAdmission,
} from "../generation/connection-admission.js";
import {
  COMFYUI_MAX_REFERENCE_IMAGES,
  comfyWorkflowTakesReference,
  findMissingComfyReferenceSlots,
  numberedComfyReferencePlaceholder,
  type ComfyReferencePlaceholderBase,
} from "./comfyui-reference-placeholders.js";
import { fetchComfyUi } from "./comfyui-routes.js";
import { buildVeniceApiUrl, buildVeniceImageRequest, parseVeniceImageResponse } from "./venice-image.js";
import { buildZaiImageRequest, buildZaiImageUrl, parseZaiImageUrl } from "./zai-image.js";
import { buildFalImageUrl } from "./fal-image.js";
import {
  SPICYAPI_MAX_INLINE_IMAGE_BYTES,
  assertSpicyApiModelId,
  buildSpicyApiImageInput,
  buildSpicyApiUrl,
  closestShape,
  fitsSpicyApiInlineLimit,
  parseSpicyApiTask,
  readSpicyApiMessage,
  trimSpicyApiReferences,
} from "./spicyapi-image.js";
import {
  atlasCloudImageModelTakesReference,
  buildAtlasCloudImageRequest,
  runAtlasCloudPrediction,
} from "../media/atlas-cloud.js";
import { fetchAtlasCloudModelSchema } from "../media/atlas-cloud-video-schema.js";
import { generateToAPIsImage, isToAPIsMediaUrl, ToAPIsSubmittedTaskError } from "../media/toapis-media.js";
import { formatGeneratedImageForStorage } from "./generated-image-format.js";
import { galleryImageDestination, type SavedImageGenResult } from "./generated-image-files.js";
import { temporaryPathFor } from "../../platform/atomic-write.js";
import { openMediaStore } from "../../platform/media-store.js";
import { withGeneratedImageFiles } from "../../platform/generated-image-staging.js";
import { findGeminiImageData, MAX_GEMINI_IMAGE_RESPONSE_BYTES, streamGeminiImage } from "./gemini-image-stream.js";
import { requestedImageTier } from "./image-sizing.js";
import { keptModelList, MODEL_LIST_TIMEOUT_MS, untilAborted } from "../media/kept-model-list.js";
import {
  OPENAI_CHATGPT_CODEX_BASE_URL,
  buildOpenAIChatGPTHeaders,
  getOpenAIChatGPTAuth,
} from "../llm/openai-chatgpt-auth.js";
import { isRecord } from "../../utils/large-json.js";
import { readImageDimensions } from "../../utils/image-metadata.js";
import { getSharp } from "../../utils/sharp.js";
import { withoutSharpError } from "./sharp-runtime.js";

async function resizeBase64ToExactSize(b64: string, width: number, height: number): Promise<string> {
  const sharpFn = await getSharp();
  if (!sharpFn) return b64;
  try {
    const buf = Buffer.from(b64, "base64");
    const out = await sharpFn(buf).resize(width, height, { fit: "cover", position: "attention" }).png().toBuffer();
    return out.toString("base64");
  } catch (err) {
    logger.warn(err, "[image-gen] init image resize failed, sending original");
    return b64;
  }
}

/**
 * A cut-out keeps its old backdrop's colour in its see-through pixels, and a service that reads only the colours draws
 * with it (#12295). Give those pixels `fill` instead (0 black, 255 white); they stay see-through. A picture without
 * any, or one that can't be read, comes back byte for byte.
 */
export async function fillSeeThroughPixels(reference: string, fill: 0 | 255): Promise<string> {
  const sharpFn = await getSharp();
  if (!sharpFn) return reference;
  try {
    const start = reference.indexOf(",") + 1;
    const source = Buffer.from(reference.slice(start), "base64");
    const options = { limitInputPixels: NOVELAI_REFERENCE_MAX_INPUT_PIXELS };
    if (!(await sharpFn(source, options).metadata()).hasAlpha) return reference;
    const { data, info } = await sharpFn(source, options).autoOrient().raw().toBuffer({ resolveWithObject: true });
    let changed = false;
    for (let pixel = 0; pixel < data.length; pixel += 4) {
      if (data[pixel + 3] !== 0) continue;
      if (data[pixel] === fill && data[pixel + 1] === fill && data[pixel + 2] === fill) continue;
      data[pixel] = data[pixel + 1] = data[pixel + 2] = fill;
      changed = true;
    }
    if (!changed) return reference;
    const png = await sharpFn(data, { raw: info }).png().toBuffer();
    return `${start ? "data:image/png;base64," : ""}${png.toString("base64")}`;
  } catch (err) {
    logger.warn(err, "[image-gen] Could not clear a reference's see-through pixels, sending it as it is");
    return reference;
  }
}

/** The request with `fillSeeThroughPixels` run once on each picture it sends. */
async function withFilledReferences(request: ImageGenRequest, fill: 0 | 255): Promise<ImageGenRequest> {
  const { referenceImage, referenceImages, sourceImage } = request;
  const pictures = new Set([referenceImage, sourceImage, ...(referenceImages ?? [])].filter((picture) => !!picture));
  const filled = new Map(
    await Promise.all(
      [...pictures].map(async (picture) => [picture, await fillSeeThroughPixels(picture!, fill)] as const),
    ),
  );
  return {
    ...request,
    referenceImage: filled.get(referenceImage) ?? referenceImage,
    referenceImages: referenceImages?.map((picture) => filled.get(picture) ?? picture),
    sourceImage: filled.get(sourceImage) ?? sourceImage,
  };
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Strip HTML tags and collapse whitespace — keeps error messages readable when APIs return HTML error pages. */
function sanitizeErrorText(text: string): string {
  if (!text.includes("<")) return text.slice(0, 300);
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

import type {
  ImageGenRequest,
  ImageGenResult,
  NovelAiReferenceRole,
  NovelAiReferenceType,
} from "@marinara-engine/shared";
export type { ImageGenRequest, ImageGenResult } from "@marinara-engine/shared";

type ReferencePictureTarget = { model: string; baseUrl: string; comfyWorkflow: string };

/** What a NovelAI connection with no model set draws with. */
const NOVELAI_DEFAULT_MODEL = "nai-diffusion-4-5-full";

/** A ComfyUI file-name slot, which SwarmUI workflows can't fill. */
const SWARMUI_FILE_NAME_SLOT = /%reference_image_name(?:_0[1-4])?%/;

const openAITakesReference = ({ model }: ReferencePictureTarget) => isOpenAIGptImageModel(model);

/**
 * Whether each image backend sends the reference picture to the model, as its generate function below
 * does; a function where that depends on the model, the base URL or the workflow. A backend that sends
 * only the prompt turns an edit into a new picture.
 */
const REFERENCE_PICTURE_SUPPORT: Readonly<Record<string, boolean | ((target: ReferencePictureTarget) => boolean)>> = {
  // Only GPT Image models go to /images/edits; the others are asked for a new picture.
  openai: openAITakesReference,
  codex_chatgpt: true,
  arli: true,
  // NanoGPT's model list decides per request; generateNanoGPT refuses an edit for a model with no picture input.
  nanogpt: true,
  openrouter: true,
  pollinations: false,
  // The v1 API is text-to-image only.
  stability: ({ baseUrl }) => !isStabilityV1Base(baseUrl),
  togetherai: false,
  // NovelAI's own host takes references on V4.5 and V5 only; a proxy gets them through chat completions.
  novelai: ({ baseUrl, model }) =>
    !isNativeNovelAiHost(imageHostname(baseUrl)) || isNovelAiPreciseReferenceModel(model || NOVELAI_DEFAULT_MODEL),
  horde: false,
  xai: true,
  venice: false,
  zai: false,
  fal: false,
  // The model's input schema decides, and it is read only when the picture is asked for, so
  // generateSpicyApi refuses an edit itself when the model has no picture input.
  spicyapi: true,
  atlas: ({ model }) => atlasCloudImageModelTakesReference(model),
  // ComfyUI's built-in workflow is text-to-image; a workflow needs a reference placeholder.
  comfyui: ({ comfyWorkflow }) => comfyWorkflowTakesReference(comfyWorkflow),
  // SwarmUI takes pictures as prompt images, or in a workflow through %reference_image% only
  // (buildSwarmUiGenerationBody refuses a workflow with any file-name slot).
  swarmui: ({ comfyWorkflow }) =>
    !comfyWorkflow.trim() ||
    (comfyWorkflowTakesReference(comfyWorkflow, ["reference_image"]) && !SWARMUI_FILE_NAME_SLOT.test(comfyWorkflow)),
  automatic1111: true,
  runpod_comfyui: ({ comfyWorkflow }) => comfyWorkflowTakesReference(comfyWorkflow),
  gemini_image: true,
};

function imageHostname(baseUrl: string): string {
  try {
    return new URL(baseUrl).hostname;
  } catch {
    return "";
  }
}

/** Shown when an edit is asked of an image connection that would draw a new picture instead. */
export const IMAGE_EDIT_UNSUPPORTED_MESSAGE =
  "This image connection can't edit pictures. Choose one that accepts a reference picture.";

/** Shown when an edit's picture is too large for the image connection, which does take pictures. */
export const IMAGE_EDIT_REFERENCE_TOO_LARGE_MESSAGE =
  "The picture is too large for this image connection to edit. Use a smaller picture or another connection.";

/** Whether an image connection, given as generateImage receives it, sends a reference picture to its model. */
export function imageConnectionTakesReferencePicture(connection: {
  source: string;
  baseUrl: string;
  serviceHint: string;
  model?: string;
  comfyWorkflow?: string;
}): boolean {
  const backend = resolveImageBackend(connection.source, connection.baseUrl, connection.serviceHint, connection.model);
  // Any other backend is called as OpenAI, like the default case of generateImage.
  const support = REFERENCE_PICTURE_SUPPORT[backend] ?? openAITakesReference;
  return typeof support === "boolean"
    ? support
    : support({
        model: connection.model?.trim() ?? "",
        baseUrl: connection.baseUrl,
        comfyWorkflow: connection.comfyWorkflow ?? "",
      });
}

/** The most reference pictures any image connection takes; the generate functions cap each backend lower. */
export const MAX_REFERENCE_PICTURES = 16;
const XAI_MAX_REFERENCE_PICTURES = 3;
/** OpenRouter's Images API while its model list can't be read; its GPT Image models take them all. */
const OPENROUTER_IMAGES_API_MAX_REFERENCE_PICTURES = 1;

/** How many numbered reference slots a ComfyUI workflow fills in order, the plain slot counting as the first. */
function comfyWorkflowReferenceSlotCount(
  workflowText: string,
  baseNames: readonly ComfyReferencePlaceholderBase[] = ["reference_image", "reference_image_name"],
): number {
  let count = 0;
  while (
    count < COMFYUI_MAX_REFERENCE_IMAGES &&
    baseNames.some(
      (baseName) =>
        workflowText.includes(numberedComfyReferencePlaceholder(baseName, count)) ||
        (count === 0 && workflowText.includes(`%${baseName}%`)),
    )
  ) {
    count++;
  }
  return count;
}

/**
 * How many reference pictures each backend's generate function sends, where that is fewer than
 * MAX_REFERENCE_PICTURES; a function where it depends on the model or the workflow.
 */
const REFERENCE_PICTURE_LIMIT: Readonly<Record<string, number | ((target: ReferencePictureTarget) => number)>> = {
  xai: XAI_MAX_REFERENCE_PICTURES,
  nanogpt: 3,
  arli: 1,
  stability: 1,
  atlas: 1,
  automatic1111: 1,
  // OpenRouter's images API takes many pictures for GPT Image only; its chat route takes them all.
  openrouter: ({ model }) =>
    usesOpenRouterImagesApi(model) && !isOpenRouterGptImageModel(normalizeOpenRouterImagesApiModel(model) ?? "")
      ? OPENROUTER_IMAGES_API_MAX_REFERENCE_PICTURES
      : MAX_REFERENCE_PICTURES,
  comfyui: ({ comfyWorkflow }) => comfyWorkflowReferenceSlotCount(comfyWorkflow),
  runpod_comfyui: ({ comfyWorkflow }) => comfyWorkflowReferenceSlotCount(comfyWorkflow),
  swarmui: ({ comfyWorkflow }) =>
    comfyWorkflow.trim()
      ? comfyWorkflowReferenceSlotCount(comfyWorkflow, ["reference_image"])
      : COMFYUI_MAX_REFERENCE_IMAGES,
};

/**
 * How many reference pictures an image connection sends to its model: 0 when it draws from the prompt
 * alone. Pictures past this are not sent. SpicyAPI's own model may take fewer; it is read only at send time.
 */
export function imageConnectionReferencePictureLimit(
  connection: Parameters<typeof imageConnectionTakesReferencePicture>[0],
): number {
  if (!imageConnectionTakesReferencePicture(connection)) return 0;
  const backend = resolveImageBackend(connection.source, connection.baseUrl, connection.serviceHint, connection.model);
  const limit = REFERENCE_PICTURE_LIMIT[backend] ?? MAX_REFERENCE_PICTURES;
  return typeof limit === "number"
    ? limit
    : limit({
        model: connection.model?.trim() ?? "",
        baseUrl: connection.baseUrl,
        comfyWorkflow: connection.comfyWorkflow ?? "",
      });
}

/**
 * How many of a request's pictures, from the first, the model copies a person's look from. A service that isn't here
 * is 0, so the prompt still describes everyone: Arli, Stability and the A1111 API start the drawing from the picture,
 * Atlas Cloud's models redraw it, a ComfyUI or SwarmUI workflow does with it what it was made for, and NanoGPT and
 * SpicyAPI say only when asked for the picture whether the model takes one.
 */
const LIKENESS_PICTURE_LIMITS: Readonly<Record<string, (target: ReferencePictureTarget) => number>> = {
  openai: ({ baseUrl }) => (isToAPIsMediaUrl(baseUrl) ? 1 : MAX_REFERENCE_PICTURES),
  codex_chatgpt: () => MAX_REFERENCE_PICTURES,
  gemini_image: () => MAX_REFERENCE_PICTURES,
  // A proxy's model may be any NovelAI one, so only NovelAI's own host counts.
  novelai: ({ baseUrl }) => (isNativeNovelAiHost(imageHostname(baseUrl)) ? MAX_REFERENCE_PICTURES : 0),
  openrouter: ({ model, baseUrl }) =>
    keptOpenRouterImageModel(baseUrl, model)?.maxReferences ??
    (usesOpenRouterImagesApi(model) && !isOpenRouterGptImageModel(normalizeOpenRouterImagesApiModel(model) ?? "")
      ? OPENROUTER_IMAGES_API_MAX_REFERENCE_PICTURES
      : MAX_REFERENCE_PICTURES),
  xai: () => XAI_MAX_REFERENCE_PICTURES,
};

type ImageServiceConnection = Parameters<typeof imageConnectionTakesReferencePicture>[0];

/** `LIKENESS_PICTURE_LIMITS` for an image connection, given as generateImage receives it. */
export function likenessPictureLimit(connection: ImageServiceConnection): number {
  if (!imageConnectionTakesReferencePicture(connection)) return 0;
  const backend = resolveImageBackend(connection.source, connection.baseUrl, connection.serviceHint, connection.model);
  return (
    LIKENESS_PICTURE_LIMITS[backend]?.({
      model: connection.model?.trim() ?? "",
      baseUrl: connection.baseUrl,
      comfyWorkflow: connection.comfyWorkflow ?? "",
    }) ?? 0
  );
}

/** Whether every picture asked of this image connection goes with its NovelAI style picture. */
export function imageConnectionSendsStylePicture(
  connection: ImageServiceConnection,
  imageDefaults: ImageGenRequest["imageDefaults"],
): boolean {
  const backend = resolveImageBackend(connection.source, connection.baseUrl, connection.serviceHint, connection.model);
  return (
    backend === "novelai" &&
    isNativeNovelAiHost(imageHostname(connection.baseUrl)) &&
    !!novelAiStylePicture(connection.model || NOVELAI_DEFAULT_MODEL, resolveNovelAiDefaults({ imageDefaults }))
  );
}

/** Shown when a GIF is asked of an image connection that can't make one. */
export const IMAGE_ANIMATION_UNSUPPORTED_MESSAGE =
  "This image connection can't make GIFs. Use GPT Image 2.6 Flare or Sunburst on an OpenAI connection.";

/** Shown when a GIF request carries a picture: OpenAI makes GIFs from text only. */
export const IMAGE_ANIMATION_REFERENCE_MESSAGE =
  "A GIF is drawn from the prompt alone, so it can't start from a picture.";

/** Shown when a GIF request comes back as a still, which is never saved in its place. */
export const IMAGE_ANIMATION_STILL_MESSAGE = "The image service sent back a still picture instead of a GIF.";

export class NovelAiEditInputError extends Error {}

const NOVELAI_EDIT_NATIVE_ONLY_MESSAGE = "Image-to-image and inpainting edits require a native NovelAI connection.";

/** A GIF request generateImage refuses before any paid call; routes answer it with 400 and its `code`. */
export class ImageAnimationUnsupportedError extends Error {
  readonly code = "animation-unsupported";
}

// The connection rule lives in shared so client gates ask the same question.
export { imageConnectionMakesAnimatedGif };

/** Default 30-minute timeout for image generation API calls (overridable via env). */
const IMAGE_GEN_TIMEOUT = getImageGenTimeoutMs();
const COMFYUI_GEN_TIMEOUT_SECONDS = Number(getComfyUiGenTimeoutSetting() ?? 2400);
export function resolveComfyUiImageGenerationTimeoutMs(
  imageTimeoutMs = IMAGE_GEN_TIMEOUT,
  comfyUiTimeoutSeconds = COMFYUI_GEN_TIMEOUT_SECONDS,
): number {
  return Math.max(imageTimeoutMs, comfyUiTimeoutSeconds * 1000);
}

/**
 * Identify the physical image endpoint an admission slot belongs to. RunPod connections share
 * one API base URL and select the actual endpoint with a separate id, so the base URL alone
 * would make two independent endpoints contend for a single slot. Every other backend's base
 * URL already is the physical target, and a stale `imageEndpointId` left on an imported or
 * copied connection must not split one ComfyUI/A1111 endpoint into separate slots.
 */
export function imageAdmissionKey(normalizedBaseUrl: string, resolvedSource: string, imageEndpointId?: string): string {
  if (resolvedSource === "runpod_comfyui") {
    const endpointId = imageEndpointId?.trim();
    return endpointId ? `${normalizedBaseUrl}#${endpointId}` : normalizedBaseUrl;
  }
  // OpenAI-compatible backends accept the origin, the `/v1` form, and the full endpoint path as
  // spellings of one endpoint, so the base URL alone would let work under one spelling ignore
  // foreground work recorded under another. Key on the URL the request actually goes to.
  if (resolvedSource === "openai") return openAIImagesUrl(normalizedBaseUrl, "generations");
  if (resolvedSource === "nanogpt") return nanoGPTImagesUrl(normalizedBaseUrl);
  return normalizedBaseUrl;
}

type GalleryImageTarget = {
  chatId: string;
  options: SaveImageToDiskOptions;
  savedPath?: string;
};

type SaveProviderImageFile = (
  writeImage: (stagePath: () => string) => Promise<string>,
  signal: AbortSignal,
) => Promise<SavedImageGenResult>;

export async function generateImage(
  source: string,
  baseUrl: string,
  apiKey: string,
  serviceHint: string,
  request: ImageGenRequest,
): Promise<ImageGenResult> {
  const result = await runAsMediaJob("image-generation", { using: request.model, signal: request.signal }, (signal) =>
    generateImageResult(source, baseUrl, apiKey, serviceHint, signal ? { ...request, signal } : request),
  );
  if ("base64" in result) return result;
  throw new Error("A file-backed result requires a gallery save destination");
}

export class ImageFileOutputRequiredError extends Error {
  readonly code = "IMAGE_FILE_OUTPUT_REQUIRED";

  constructor() {
    super(
      "This action requires an inline image and cannot request native Gemini 4K. Choose 2K or generate from the gallery.",
    );
    this.name = "ImageFileOutputRequiredError";
  }
}

/** Save generated images without forcing file-backed provider output through base64. */
export async function generateAndSaveGalleryImage(
  chatId: string,
  source: string,
  baseUrl: string,
  apiKey: string,
  serviceHint: string,
  request: ImageGenRequest,
  options: SaveImageToDiskOptions = {},
): Promise<SavedImageGenResult> {
  const target: GalleryImageTarget = { chatId, options };
  try {
    const result = await runAsMediaJob(
      "image-generation",
      { using: request.model, chatId, signal: request.signal },
      (signal) => {
        if (signal) request = { ...request, signal };
        return generateImageResult(source, baseUrl, apiKey, serviceHint, request, target);
      },
    );
    if ("filePath" in result) {
      request.signal?.throwIfAborted();
      return result;
    }
    const { base64, ...image } = result;
    request.signal?.throwIfAborted();
    return { ...image, filePath: saveImageToDisk(chatId, base64, image.ext, options) };
  } catch (error) {
    if (target.savedPath) {
      try {
        removeSavedImageFromDisk(target.savedPath);
      } catch (cleanupError) {
        logger.warn(cleanupError, "[image-gen] Could not remove a generated gallery image");
      }
    }
    throw error;
  }
}

/**
 * Generate an image using the configured image generation connection.
 * Returns the buffered image or saves to a caller-provided gallery destination.
 *
 * Self-wrapped in the global media-generation concurrency ceiling (#5097), the
 * way generateVideo already is, so EVERY image path is capped at this single
 * point — game assets, sprites, avatars, storyboards, Mari images — instead of
 * relying on per-caller wiring. Callers that additionally wrap in
 * runImageGenerationRequest for the per-connection FIFO pass taskTakesPermit, so
 * the shared GPU turn is waited for here before any permit is taken. (A wrapper
 * that does take a permit is still safe from deadlock: the nested acquire re-uses
 * it through the AsyncLocalStorage re-entrancy guard.) Batch/automatic work
 * (admissionMode "background") never occupies the last permit ahead of
 * interactive requests.
 *
 * With "Queue media generation requests" on, every call also waits its turn in
 * the provider lane for this endpoint and API key (#7662), so agents, trackers,
 * capability packages and routes all share one line per provider account.
 * Only the primary attempt holds the lane and permit: the fallback connection
 * queues after both are released, so opposite fallbacks never wait on each other.
 */
async function generateImageResult(
  source: string,
  baseUrl: string,
  apiKey: string,
  serviceHint: string,
  request: ImageGenRequest,
  target?: GalleryImageTarget,
): Promise<ImageGenResult | SavedImageGenResult> {
  const resolvedSource = resolveImageBackend(source, baseUrl, serviceHint, request.model);
  const normalizedBaseUrl = normalizeImageUrl(baseUrl);
  const editError = imageEditValidationError(
    { source, baseUrl: normalizedBaseUrl, serviceHint, model: request.model },
    request,
  );
  if (editError) throw new NovelAiEditInputError(editError);
  if (request.editMode && !request.sourceImage?.trim()) {
    throw new NovelAiEditInputError("Image edit requires a source image.");
  }
  if (request.animation) {
    // Refused before any queue slot or paid call. An empty reference list or field is no picture.
    if (!imageConnectionMakesAnimatedGif({ source, baseUrl, serviceHint, model: request.model })) {
      throw new ImageAnimationUnsupportedError(IMAGE_ANIMATION_UNSUPPORTED_MESSAGE);
    }
    if (openAIReferenceImages(request).length > 0 || request.referenceIsCanvas === true) {
      throw new ImageAnimationUnsupportedError(IMAGE_ANIMATION_REFERENCE_MESSAGE);
    }
  }
  // Providers without native captions still need the identities and current outfits
  // the prompt writer put there, including when a NovelAI request falls back.
  const flattenedPrompt =
    request.characterPrompts?.length &&
    !(resolvedSource === "novelai" && supportsNovelAiCharacterPrompts({ baseUrl, model: request.model }))
      ? [request.prompt, ...request.characterPrompts.map((entry) => `${entry.name}: ${entry.prompt}`)].join("\n\n")
      : undefined;
  const comfyUiTimeout =
    resolvedSource === "comfyui" || resolvedSource === "swarmui" || resolvedSource === "runpod_comfyui";
  const generationTimeoutMs = comfyUiTimeout ? resolveComfyUiImageGenerationTimeoutMs() : IMAGE_GEN_TIMEOUT;
  // Primary plus fallback is one logical attempt, booked once here and reported once below with
  // the outcome of the whole chain. Only the outermost call owns this: the recursive fallback
  // call receives a mode that takes a slot without booking anything.
  const { primaryMode, fallbackMode, settle } = splitConnectionAttemptAcrossFallback(
    request.admissionMode ?? { kind: "foreground" },
  );
  let outcome: ConnectionAttemptOutcome = "failed";
  let toAPIsSubmissionStarted = false;
  let streamedResponseAccepted = false;

  try {
    const nativeGemini =
      resolvedSource === "gemini_image" ? prepareGeminiNativeRequest(normalizedBaseUrl, request) : null;
    if (nativeGemini?.requests4K && !target) throw new ImageFileOutputRequiredError();
    const streamTarget = nativeGemini?.requests4K ? target : undefined;
    const saveProviderFile: SaveProviderImageFile | undefined = streamTarget
      ? async (writeImage, signal) => {
          streamedResponseAccepted = true;
          return withGeneratedImageFiles(async (files) => {
            const path = await writeImage(files.stagePath);
            const saved = await files.save(
              path,
              streamTarget.chatId,
              streamTarget.options,
              signal,
              request.preserveProviderOutput === true,
            );
            streamTarget.savedPath = saved.filePath;
            return saved;
          });
        }
      : undefined;
    const deadlineOptions = {
      signal: request.signal,
      waitForWorker: Boolean(streamTarget),
      // The ComfyUI-family deadline is the larger of both limits: name the row that supplied it.
      timeoutSetting:
        comfyUiTimeout && COMFYUI_GEN_TIMEOUT_SECONDS * 1000 > IMAGE_GEN_TIMEOUT
          ? ("comfyui" as const)
          : ("images" as const),
    };
    const physicalRequest = () =>
      withImageGenerationDeadline(deadlineOptions, generationTimeoutMs, async (signal) => {
        mediaJobStarted();
        requireProviderPermission(
          requestEndpoint({
            provider: "image_generation",
            imageGenerationSource: resolvedSource,
            baseUrl: normalizedBaseUrl,
          }),
        );
        const allowLocalUrls =
          request.allowLocalUrls ?? (await shouldAllowLocalUrlsForImageConnection(normalizedBaseUrl, resolvedSource));
        const scopedRequest = {
          // Black on NovelAI, as its own client sends them; white elsewhere, for models that ignore transparency.
          ...(await withFilledReferences(request, resolvedSource === "novelai" ? 0 : 255)),
          prompt: flattenedPrompt ?? request.prompt,
          characterPrompts: flattenedPrompt ? undefined : request.characterPrompts,
          fallback: undefined,
          signal,
          allowLocalUrls,
          privateImageResultOrigin: allowLocalUrls ? imageProviderOrigin(normalizedBaseUrl) : undefined,
        };

        switch (resolvedSource) {
          case "codex_chatgpt":
            return generateChatGPTImage(scopedRequest);
          case "arli":
            return generateArli(normalizedBaseUrl, apiKey, scopedRequest);
          case "nanogpt":
            return generateNanoGPT(normalizedBaseUrl, apiKey, scopedRequest);
          case "openrouter":
            return generateOpenRouter(normalizedBaseUrl, apiKey, scopedRequest);
          case "pollinations":
            return generatePollinations(scopedRequest);
          case "stability":
            return generateStability(normalizedBaseUrl, apiKey, scopedRequest);
          case "togetherai":
            return generateTogetherAI(normalizedBaseUrl, apiKey, scopedRequest);
          case "novelai":
            return generateNovelAI(normalizedBaseUrl, apiKey, scopedRequest);
          case "horde":
            return generateHorde(normalizedBaseUrl, apiKey, scopedRequest);
          case "xai":
            return generateXAI(normalizedBaseUrl, apiKey, scopedRequest);
          case "venice":
            return generateVenice(normalizedBaseUrl, apiKey, scopedRequest);
          case "zai":
            return generateZai(normalizedBaseUrl, apiKey, scopedRequest);
          case "fal":
            return generateFal(normalizedBaseUrl, apiKey, scopedRequest);
          case "spicyapi":
            return generateSpicyApi(normalizedBaseUrl, apiKey, scopedRequest);
          case "atlas":
            return generateAtlasCloudImage(normalizedBaseUrl, apiKey, scopedRequest);
          case "comfyui":
            return generateComfyUI(normalizedBaseUrl, scopedRequest, apiKey);
          case "swarmui":
            return generateSwarmUI(normalizedBaseUrl, apiKey, scopedRequest);
          case "runpod_comfyui": {
            const endpointId = scopedRequest.imageEndpointId || "";
            if (!endpointId) {
              throw new Error(
                "RunPod ComfyUI requires an endpoint ID. " +
                  "Enter your RunPod endpoint ID in the Endpoint ID field (e.g. 'abc123def456').",
              );
            }
            return generateRunPodComfyUI(normalizedBaseUrl, endpointId, apiKey, scopedRequest);
          }
          case "automatic1111":
            return generateAutomatic1111(normalizedBaseUrl, scopedRequest, serviceHint, apiKey);
          case "gemini_image":
            return generateGeminiImage(normalizedBaseUrl, apiKey, scopedRequest, nativeGemini, saveProviderFile);
          case "openai":
          default:
            return generateOpenAI(normalizedBaseUrl, apiKey, scopedRequest, () => {
              toAPIsSubmissionStarted = true;
            });
        }
      }).catch((error: unknown) => {
        // What a service that ended still answers says little about why, so the error does.
        const serviceEnd = imageServiceEnd(resolvedSource, normalizedBaseUrl);
        if (!serviceEnd?.ended || request.signal?.aborted) throw error;
        throw new Error(imageServiceEndMessage(serviceEnd), { cause: error });
      });
    // Admit on the resolved endpoint rather than a connection id: every caller reaches this
    // function, but only some have a connection row in scope, and foreground work that
    // registers nothing would let background preparation start on top of it.
    // ponytail: image work keys on the endpoint URL while text work keys on the connection
    // id, so the two do not hold each other off on a connection used for both. Unify the
    // key if that overlap ever shows up in practice.
    // The provider lane comes first, then the shared GPU turn, then the global permit and the
    // connection admission, so requests waiting their turn at one account or on a busy shared
    // GPU never hold permits or admission other providers could use. The turn sits outside the
    // request deadline, so waiting for it costs no render time.
    const admissionKey = imageAdmissionKey(normalizedBaseUrl, resolvedSource, request.imageEndpointId);
    const requestWithPermit = () =>
      runMediaGenerationRequest({
        connectionKey: `image:${baseUrl || source}`,
        queue: false,
        signal: request.signal,
        priority: request.admissionMode?.kind === "background" ? "background" : "foreground",
        aroundPermit: (work) => runSharedGpuTurn("media", normalizedBaseUrl, work, request.signal),
        task: () => withConnectionAdmission(admissionKey, primaryMode, physicalRequest),
      });
    const primaryResult = await runInMediaProviderLane({
      laneKey: mediaProviderLaneKey(admissionKey, apiKey),
      gapMs: mediaProviderLaneGapMs(resolvedSource),
      signal: request.signal,
      // Take the single large-file turn before the shared media permit, even if provider queuing is off.
      task: streamTarget
        ? () =>
            runMediaGenerationRequest({
              connectionKey: "gallery:file-backed-image",
              queue: true,
              taskTakesPermit: true,
              signal: request.signal,
              task: requestWithPermit,
            })
        : requestWithPermit,
    });
    if ("filePath" in primaryResult) {
      outcome = "completed";
      return {
        ...primaryResult,
        ...(flattenedPrompt ? { effectivePrompt: primaryResult.effectivePrompt ?? flattenedPrompt } : {}),
      };
    }
    // A still is never saved as a GIF. It was paid for, so the attempt failed and a fallback that makes GIFs may run.
    // The bytes decide: a provider's label can be wrong either way.
    if (request.animation && detectImageMimeType(primaryResult.base64) !== "image/gif") {
      throw new Error(IMAGE_ANIMATION_STILL_MESSAGE);
    }
    outcome = "completed";
    const storedResult = request.preserveProviderOutput
      ? primaryResult
      : await formatGeneratedImageForStorage(primaryResult);
    const dimensions =
      typeof storedResult.base64 === "string"
        ? await readImageDimensions(Buffer.from(storedResult.base64, "base64"))
        : null;
    return {
      ...storedResult,
      ...dimensions,
      ...(flattenedPrompt ? { effectivePrompt: storedResult.effectivePrompt ?? flattenedPrompt } : {}),
    };
  } catch (error) {
    const fallback = request.fallback;
    // Reading or saving a successful response must not submit another paid generation.
    if (
      streamedResponseAccepted ||
      error instanceof ToAPIsSubmittedTaskError ||
      error instanceof NovelAiEditInputError
    ) {
      throw error;
    }
    // The deadline races the worker, so it can arrive before the worker wraps its aborted task.
    if (error instanceof ImageGenerationDeadlineError && toAPIsSubmissionStarted) {
      throw new ToAPIsSubmittedTaskError(error);
    }
    if (!fallback || request.signal?.aborted || isConnectionAdmissionFailure(error)) throw error;
    if ((request.editMode || request.seedOverride !== undefined) && imageEditValidationError(fallback, request)) {
      logger.warn(
        error,
        "[illustrator-fallback] Primary %s failed; skipped incompatible fallback connection %s",
        request.editMode ? "edit" : "seed-reuse generation",
        fallback.connectionId,
      );
      throw error;
    }
    // An edit drawn without its picture is a new picture, so a fallback that drops the picture is not tried.
    if (request.referenceIsCanvas && !imageConnectionTakesReferencePicture(fallback)) {
      logger.warn(
        error,
        "[illustrator-fallback] Primary image edit failed; skipped fallback connection %s, which can't take a reference picture",
        fallback.connectionId,
      );
      throw error;
    }
    if (request.animation && !imageConnectionMakesAnimatedGif(fallback)) {
      logger.warn(
        error,
        "[illustrator-fallback] Primary GIF failed; skipped fallback connection %s, which can't make GIFs",
        fallback.connectionId,
      );
      throw error;
    }
    logger.warn(
      error,
      "[illustrator-fallback] Primary image generation failed; retrying with connection %s (%s)",
      fallback.connectionId,
      fallback.model,
    );
    try {
      await (request.onFallback ?? notifyGenerationFallback)({
        category: "illustrator",
        connectionId: fallback.connectionId,
        connectionName: fallback.connectionName,
        model: fallback.model,
      });
    } catch (noticeError) {
      logger.warn(noticeError, "[illustrator-fallback] Failed to report fallback activation");
    }
    const result = await generateImageResult(
      fallback.source,
      fallback.baseUrl,
      fallback.apiKey,
      fallback.serviceHint,
      {
        ...request,
        fallback: undefined,
        admissionMode: fallbackMode,
        prompt: fallback.prompt ?? request.prompt,
        negativePrompt:
          fallback.negativePrompt === null ? undefined : (fallback.negativePrompt ?? request.negativePrompt),
        model: fallback.model,
        imageEndpointId: fallback.imageEndpointId,
        comfyWorkflow: fallback.comfyWorkflow,
        imageDefaults: fallback.imageDefaults,
        quality: fallback.quality,
        allowLocalUrls: undefined,
      },
      target,
    );
    outcome = "completed";
    return {
      ...result,
      effectiveConnection: {
        connectionId: fallback.connectionId,
        connectionName: fallback.connectionName,
        provider: fallback.provider,
        model: fallback.model,
      },
      effectivePrompt: result.effectivePrompt ?? fallback.prompt ?? request.prompt,
      effectiveNegativePrompt:
        result.effectiveNegativePrompt ??
        (fallback.negativePrompt === null ? undefined : (fallback.negativePrompt ?? request.negativePrompt)),
    };
  } finally {
    await settle(outcome);
  }
}

import type { SaveImageToDiskOptions } from "@marinara-engine/shared";

/**
 * Save a generated image to the gallery directory on disk.
 * Returns a path relative to data/gallery/.
 */
export function saveImageToDisk(
  chatId: string,
  base64: string,
  ext: string,
  options: SaveImageToDiskOptions = {},
): string {
  const detectedMime = detectImageMimeType(base64);
  const effectiveExt = (detectedMime ? imageExtensionFromMimeType(detectedMime) : null) ?? ext;
  const { filePath } = galleryImageDestination(chatId, effectiveExt, options);
  openMediaStore("gallery").writeSync(filePath, Buffer.from(base64, "base64"));
  return filePath;
}

export function removeSavedImageFromDisk(filePath: string): void {
  openMediaStore("gallery").removeSync(filePath);
}

import type { StagedGalleryImage } from "@marinara-engine/shared";

/** Noodle's staged images, inside the gallery folder so a promotion is a rename. */
const NOODLE_STAGING_FOLDER = ".staging/noodle";

/**
 * Staged files only survive the writing process if it was killed between writing the image and
 * promoting or compensating it. Nothing can reference them, so a startup sweep reclaims the space.
 */
export function sweepStagedImages(): number {
  const gallery = openMediaStore("gallery");
  let removed = 0;
  try {
    for (const entry of gallery.listSync(NOODLE_STAGING_FOLDER)) {
      if (!entry.endsWith(".tmp")) continue;
      try {
        if (gallery.removeSync(`${NOODLE_STAGING_FOLDER}/${entry}`)) removed += 1;
      } catch {
        /* best-effort sweep */
      }
    }
  } catch {
    /* no staging directory yet */
  }
  return removed;
}

/** Stage provider output without making it visible in the gallery. */
export function stageImageToDisk(chatId: string, base64: string, ext: string): StagedGalleryImage {
  const detectedMime = detectImageMimeType(base64);
  const effectiveExt = (detectedMime ? imageExtensionFromMimeType(detectedMime) : null) ?? ext;
  const gallery = openMediaStore("gallery");
  const filename = `${newId()}.${effectiveExt}`;
  const relativePath = `${chatId}/${filename}`;
  // Refuses a chat id that leads out of the gallery before anything is written.
  gallery.pathOf(relativePath);
  // Refuses an extension that leads out of the staging folder, where the startup sweep could not reclaim the file.
  resolveInside(gallery.pathOf(NOODLE_STAGING_FOLDER), filename);
  const stagedPath = temporaryPathFor(`${NOODLE_STAGING_FOLDER}/${filename}`);
  try {
    gallery.writeSync(stagedPath, Buffer.from(base64, "base64"));
  } catch (error) {
    try {
      if (gallery.existsSync(stagedPath)) gallery.removeSync(stagedPath);
    } catch {
      /* best-effort cleanup */
    }
    throw error;
  }

  return {
    filePath: relativePath,
    promote() {
      gallery.moveSync(stagedPath, relativePath);
    },
    compensate() {
      for (const path of [stagedPath, relativePath]) {
        try {
          if (gallery.existsSync(path)) gallery.removeSync(path);
        } catch {
          /* best-effort compensation */
        }
      }
    },
  };
}

// Provider Implementations

const DEFAULT_MAX_IMAGE_RESPONSE_BYTES = 30 * 1024 * 1024;
const configuredMaxImageResponseBytes = getImageGenMaxResponseBytesSetting();
// A blank, zero, or malformed value must not disable the cap.
const MAX_IMAGE_RESPONSE_BYTES =
  Number.isFinite(configuredMaxImageResponseBytes) && configuredMaxImageResponseBytes > 0
    ? configuredMaxImageResponseBytes
    : DEFAULT_MAX_IMAGE_RESPONSE_BYTES;
const SWARMUI_MAX_TRACKED_IMAGES = 16;
const LOCAL_IMAGE_BACKENDS = new Set(["comfyui", "swarmui", "automatic1111"]);
const NANOGPT_REFERENCE_IMAGE_LIMIT = 3;
const NANOGPT_MAX_REQUEST_BYTES = 4 * 1024 * 1024;

class ImageGenerationDeadlineError extends GenerationTimeoutError {
  constructor(timeoutMs: number, setting: "images" | "comfyui") {
    super("Image generation", timeoutMs, { task: "image", setting });
    this.name = "ImageGenerationDeadlineError";
  }
}

function withImageGenerationDeadline<T>(
  request: { signal?: AbortSignal; waitForWorker: boolean; timeoutSetting: "images" | "comfyui" },
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const abortFromRequest = () => controller.abort(request.signal?.reason);
  if (request.signal?.aborted) {
    controller.abort(request.signal.reason);
  } else {
    request.signal?.addEventListener("abort", abortFromRequest, { once: true });
  }

  let timeout: ReturnType<typeof setTimeout> | null = null;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      const error = new ImageGenerationDeadlineError(timeoutMs, request.timeoutSetting);
      controller.abort(error);
      if (!request.waitForWorker) reject(error);
    }, timeoutMs);
    timeout.unref?.();
  });

  const work = run(controller.signal);
  // File-backed work must close and clean up staging before its place in the queue is released.
  const result = request.waitForWorker
    ? work.then(
        (value) => {
          throwIfAborted(controller.signal);
          return value;
        },
        (error: unknown) => {
          throwIfAborted(controller.signal);
          throw error;
        },
      )
    : Promise.race([work, deadline]);
  return result.finally(() => {
    request.signal?.removeEventListener("abort", abortFromRequest);
    if (timeout) clearTimeout(timeout);
  });
}

function imageRequestSignal(request: Pick<ImageGenRequest, "signal">): AbortSignal {
  return request.signal ?? AbortSignal.timeout(IMAGE_GEN_TIMEOUT);
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  if (signal.reason instanceof Error) throw signal.reason;
  throw new Error("Image generation aborted");
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      throwIfAborted(signal);
    } catch (err) {
      reject(err);
      return;
    }

    let timeout: ReturnType<typeof setTimeout> | null = null;
    const onAbort = () => {
      if (timeout) clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);
      reject(signal?.reason instanceof Error ? signal.reason : new Error("Image generation aborted"));
    };
    const cleanup = () => {
      if (timeout) clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);
    };
    timeout = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    timeout.unref?.();
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function normalizeImageUrl(url: string | URL): string {
  try {
    return normalizeLoopbackUrl(url);
  } catch {
    return url.toString();
  }
}

function imageProviderOrigin(baseUrl: string): string | undefined {
  try {
    return new URL(normalizeImageUrl(baseUrl)).origin;
  } catch {
    return undefined;
  }
}

async function shouldAllowLocalUrlsForImageConnection(baseUrl: string, resolvedSource: string): Promise<boolean> {
  if (isImageLocalUrlsEnabled() || LOCAL_IMAGE_BACKENDS.has(resolvedSource)) return true;

  try {
    await validateOutboundUrl(baseUrl, {
      allowLoopback: true,
      allowedProtocols: ["https:", "http:"],
    });
    return false;
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    return /private|loopback|local|reserved/i.test(message);
  }
}

type ImageFetchOptions = {
  allowLocal?: boolean;
  allowLoopback?: boolean;
  allowedOrigins?: string[];
  agentOptions?: SafeFetchOptions["agentOptions"];
  keepAliveInitialDelayMs?: number;
  streamMaxResponseBytes?: number;
};

function imageFetch(url: string | URL, init?: RequestInit, options: ImageFetchOptions = {}) {
  return safeFetch(url, {
    ...(init ?? {}),
    policy: {
      allowLocal: options.allowLocal ?? isImageLocalUrlsEnabled(),
      allowLoopback: options.allowLoopback ?? true,
      allowedOrigins: options.allowedOrigins,
      allowedProtocols: ["https:", "http:"],
      flagName: "IMAGE_LOCAL_URLS_ENABLED",
    },
    // The request deadline must not be cut short by Undici's five-minute idle timeout.
    agentOptions: {
      headersTimeout: IMAGE_GEN_TIMEOUT,
      bodyTimeout: IMAGE_GEN_TIMEOUT,
      ...options.agentOptions,
    },
    keepAliveInitialDelayMs: options.keepAliveInitialDelayMs,
    maxResponseBytes: options.streamMaxResponseBytes ?? MAX_IMAGE_RESPONSE_BYTES,
    bufferResponse: options.streamMaxResponseBytes === undefined,
    decodeCompressedResponse: true,
  }).catch((err: unknown) => {
    // No `cause`: route error formatters append cause.message and would print the limit twice.
    if (err instanceof Error && err.message.startsWith("Outbound response exceeded")) {
      throw new Error(
        `${err.message}. Raise IMAGE_GEN_MAX_RESPONSE_BYTES in .env and restart Marinara to accept larger images.`,
      );
    }
    throw err;
  });
}

function localImageBackendFetch(
  url: string | URL,
  init?: RequestInit,
  options: {
    timeoutMs?: number;
    keepAliveInitialDelayMs?: number;
    /** Extra headers for user-run backends behind auth or routing proxies. Explicit init headers win. */
    headers?: Record<string, string>;
  } = {},
) {
  const timeoutMs = options.timeoutMs ?? resolveComfyUiImageGenerationTimeoutMs();
  return imageFetch(url, withLocalBackendHeaders(init, options.headers), {
    allowLocal: true,
    agentOptions: { bodyTimeout: timeoutMs, headersTimeout: timeoutMs },
    keepAliveInitialDelayMs: options.keepAliveInitialDelayMs,
  });
}

/**
 * Extra headers for a user-run local backend: the connection's non-secret custom
 * headers plus `Authorization` from its API key (a bare token is sent as Bearer;
 * a value that already carries a scheme, such as `Basic ...`, is sent as-is).
 * Call-site headers such as Content-Type are never overridden here.
 */
export function resolveLocalBackendHeaders(
  apiKey: string,
  customHeaders?: Record<string, string> | null,
): Record<string, string> {
  // Saved header values are stored encrypted; send the real values (and never a mask).
  const headers: Record<string, string> = { ...(decryptCustomHeaders(customHeaders) ?? {}) };
  const token = apiKey.trim();
  if (token) headers.Authorization = /\s/.test(token) ? token : `Bearer ${token}`;
  return headers;
}

/** Merge extra local-backend headers under the call's own headers. */
function withLocalBackendHeaders(
  init: RequestInit | undefined,
  extra: Record<string, string> | undefined,
): RequestInit | undefined {
  if (!extra || Object.keys(extra).length === 0) return init;
  const headers = new Headers(init?.headers);
  for (const [name, value] of Object.entries(extra)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return { ...init, headers };
}

// The fewest pixels sent to GPT Image 2 and 2.5; a smaller request is scaled up in its own shape.
// 2.5 accepts 655,360, but below OpenAI's recommended 1024x1536 the ~1 MP sizes packages ask for
// (768x1344) draw small figures with broken hands and limbs.
export const OPENAI_GPT_IMAGE_2_MIN_PIXELS = 1024 * 1024;
export const OPENAI_GPT_IMAGE_25_MIN_PIXELS = 1024 * 1536;
const OPENAI_GPT_IMAGE_2_SIZE_MULTIPLE = 32;

function roundUpToMultiple(value: number, multiple: number): number {
  return Math.ceil(value / multiple) * multiple;
}

function openAIGptImage2Size(width: number, height: number): string {
  const requestedPixels = width * height;
  if (requestedPixels >= OPENAI_GPT_IMAGE_2_MIN_PIXELS) return `${width}x${height}`;

  const scale = Math.sqrt(OPENAI_GPT_IMAGE_2_MIN_PIXELS / Math.max(1, requestedPixels));
  const scaledWidth = roundUpToMultiple(width * scale, OPENAI_GPT_IMAGE_2_SIZE_MULTIPLE);
  const scaledHeight = roundUpToMultiple(height * scale, OPENAI_GPT_IMAGE_2_SIZE_MULTIPLE);
  return `${scaledWidth}x${scaledHeight}`;
}

function openAIGptImage25Size(
  width: number,
  height: number,
  minPixels = OPENAI_GPT_IMAGE_25_MIN_PIXELS,
  maxPixels = 8_294_400,
): string {
  // https://developers.openai.com/api/docs/guides/image-generation#size-and-quality-options
  const maxEdge = 3840;
  width = Number.isFinite(width) && width > 0 ? width : 1024;
  height = Number.isFinite(height) && height > 0 ? height : 1024;
  const ratio = Math.max(1 / 3, Math.min(3, width / height));
  if (
    width % 16 === 0 &&
    height % 16 === 0 &&
    width <= maxEdge &&
    height <= maxEdge &&
    width / height === ratio &&
    width * height >= minPixels &&
    width * height <= maxPixels
  )
    return `${width}x${height}`;

  const pixels = Math.max(minPixels, Math.min(width * height, maxPixels, maxEdge ** 2 / Math.max(ratio, 1 / ratio)));
  let outputWidth = Math.min(maxEdge, roundUpToMultiple(Math.sqrt(pixels * ratio), 16));
  let outputHeight = Math.min(maxEdge, roundUpToMultiple(Math.sqrt(pixels / ratio), 16));
  // Rounding up can cross the total-pixel ceiling by one row or column.
  while (outputWidth * outputHeight > maxPixels) {
    if (outputWidth >= outputHeight) outputWidth -= 16;
    else outputHeight -= 16;
  }
  return `${outputWidth}x${outputHeight}`;
}

// GPT Image 2.5's smallest request, which 2.6 GIF frames use.
const OPENAI_GIF_FRAME_PIXELS = 655_360;

/**
 * One GIF frame's size: the smallest valid frame in the requested shape (816x816 square, 608x1088 portrait).
 * ponytail: OpenAI doesn't publish a GIF request's pixel budget, so frames are the API minimum and there are at
 * most 12. Upgrade path: size frames as budget / frameCount once the budget is published.
 */
export function openAIGifFrameSize(width?: number, height?: number): string {
  const w = width && Number.isFinite(width) && width > 0 ? width : 1024;
  const h = height && Number.isFinite(height) && height > 0 ? height : 1024;
  const scale = Math.sqrt(OPENAI_GIF_FRAME_PIXELS / (w * h));
  return openAIGptImage25Size(
    w * scale,
    h * scale,
    OPENAI_GIF_FRAME_PIXELS,
    Math.floor(8_294_400 / OPENAI_GIF_MAX_FRAMES),
  );
}

function openAIImageSize(request: ImageGenRequest): string {
  const width = request.width ?? 1024;
  const height = request.height ?? 1024;
  const requested = `${width}x${height}`;
  const model = request.model?.trim() ?? "";
  const ratio = width / Math.max(1, height);

  if (/dall-e-2/i.test(model)) {
    return width === height && [256, 512, 1024].includes(width) ? requested : "1024x1024";
  }

  if (/dall-e-3/i.test(model)) {
    if (ratio > 1.12) return "1792x1024";
    if (ratio < 0.88) return "1024x1792";
    return "1024x1024";
  }

  if (isOpenAIGptImage25Model(model)) return openAIGptImage25Size(width, height);
  if (isOpenAIGptImage2Model(model)) {
    return openAIGptImage2Size(width, height);
  }
  if (model && !isOpenAIGptImageModel(model)) return requested;

  // GPT Image models reject small custom dimensions such as 1024x576.
  // Use the closest supported canvas and let callers crop/resize if needed.
  if (ratio > 1.12) return "1536x1024";
  if (ratio < 0.88) return "1024x1536";
  return "1024x1024";
}

const XAI_IMAGE_ASPECT_RATIOS = [
  ["1:1", 1],
  ["16:9", 16 / 9],
  ["9:16", 9 / 16],
  ["4:3", 4 / 3],
  ["3:4", 3 / 4],
  ["3:2", 3 / 2],
  ["2:3", 2 / 3],
  ["2:1", 2],
  ["1:2", 1 / 2],
  ["19.5:9", 19.5 / 9],
  ["9:19.5", 9 / 19.5],
  ["20:9", 20 / 9],
  ["9:20", 9 / 20],
] as const;

function xAIImageAspectRatio(width?: number, height?: number): string {
  if (!width || !height) return "auto";
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error(`xAI image generation requires positive width and height values, got ${width}x${height}`);
  }

  const ratio = width / height;
  return XAI_IMAGE_ASPECT_RATIOS.reduce((best, candidate) =>
    Math.abs(candidate[1] - ratio) < Math.abs(best[1] - ratio) ? candidate : best,
  )[0];
}

function imageDataUrlFromReference(reference: string): string {
  const trimmed = reference.trim();
  if (trimmed.startsWith("data:")) return trimmed;
  const base64 = trimmed.replace(/\s+/g, "");
  return `data:${detectImageMimeType(base64) ?? "image/png"};base64,${base64}`;
}

function detectImageMimeType(base64: string): string | null {
  const bytes = Buffer.from(base64.slice(0, 64), "base64");
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return "image/bmp";
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = bytes.subarray(8, 12).toString("ascii").toLowerCase();
    if (brand.startsWith("avif") || brand.startsWith("avis")) return "image/avif";
  }
  return null;
}

function imageExtensionFromMimeType(mimeType: string): string {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  if (mimeType.includes("gif")) return "gif";
  if (mimeType.includes("avif")) return "avif";
  if (mimeType.includes("bmp")) return "bmp";
  return "png";
}

function normalizeImageMimeType(mimeType: string | null | undefined): string | null {
  const normalized = mimeType?.split(";")[0]?.trim().toLowerCase().replace("image/jpg", "image/jpeg") ?? "";
  return /^(?:image\/png|image\/jpeg|image\/webp|image\/gif|image\/avif|image\/bmp)$/.test(normalized)
    ? normalized
    : null;
}

function imageResultMetadata(
  filename: string,
  contentType: string | null,
  base64: string,
): Pick<ImageGenResult, "mimeType" | "ext"> {
  const normalizedContentType = contentType?.toLowerCase() ?? "";
  const normalizedFilename = filename.toLowerCase();

  if (
    normalizedContentType.includes("jpeg") ||
    normalizedContentType.includes("jpg") ||
    /\.jpe?g(?:$|[?#])/i.test(normalizedFilename)
  ) {
    return { mimeType: "image/jpeg", ext: "jpg" };
  }
  if (normalizedContentType.includes("webp") || /\.webp(?:$|[?#])/i.test(normalizedFilename)) {
    return { mimeType: "image/webp", ext: "webp" };
  }
  if (normalizedContentType.includes("gif") || /\.gif(?:$|[?#])/i.test(normalizedFilename)) {
    return { mimeType: "image/gif", ext: "gif" };
  }
  if (normalizedContentType.includes("avif") || /\.avif(?:$|[?#])/i.test(normalizedFilename)) {
    return { mimeType: "image/avif", ext: "avif" };
  }
  if (normalizedContentType.includes("bmp") || /\.bmp(?:$|[?#])/i.test(normalizedFilename)) {
    return { mimeType: "image/bmp", ext: "bmp" };
  }

  const detectedMimeType = detectImageMimeType(base64) ?? normalizeImageMimeType(contentType) ?? "image/png";
  return { mimeType: detectedMimeType, ext: imageExtensionFromMimeType(detectedMimeType) };
}

function decodeImageDataUrl(imageUrl: string): ImageGenResult {
  const dataUrl = parseImageDataUrl(imageUrl);
  if (!dataUrl) {
    throw new Error("Generated image data URL was not a supported image format");
  }

  const declaredMimeType = dataUrl.mimeType;
  const encoded = dataUrl.encoded.replace(/\s+/g, "");
  const unpadded = encoded.replace(/=+$/, "");
  if (!unpadded || encoded.length - unpadded.length > 2 || /[^A-Za-z0-9+/]/.test(unpadded)) {
    throw new Error("Generated image data URL was not valid base64 image data");
  }

  const buffer = Buffer.from(encoded, "base64");
  if (buffer.byteLength === 0) {
    throw new Error("Generated image data URL was empty");
  }

  const base64 = buffer.toString("base64");
  const mimeType = detectImageMimeType(base64) || declaredMimeType;
  return { base64, mimeType, ext: imageExtensionFromMimeType(mimeType) };
}

/**
 * A provider's `b64_json`-style field as an image. Some fill it with a whole data URL (xAI's generations endpoint
 * returns `data:image/jpeg;base64,…`), and few say the type, so a data URL is decoded as one and bare base64 is typed
 * by its bytes, as PNG only when they match no known format.
 */
function imageResultFromBase64Field(value: string): ImageGenResult {
  if (value.trim().startsWith("data:")) return decodeImageDataUrl(value);
  const mimeType = detectImageMimeType(value) ?? "image/png";
  return { base64: value, mimeType, ext: imageExtensionFromMimeType(mimeType) };
}

function nanoGPTImagesUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  try {
    const parsed = new URL(trimmed);
    const path = parsed.pathname.replace(/\/+$/, "");
    if (path.endsWith("/images/generations")) {
      // Keep user-supplied full endpoint URLs, but normalize the legacy /api/v1 prefix below.
    } else if (path === "" || path === "/" || path.endsWith("/api")) {
      parsed.pathname = "/v1/images/generations";
    } else if (path.endsWith("/api/v1")) {
      parsed.pathname = `${path.slice(0, -"/api/v1".length)}/v1/images/generations`;
    } else if (path.endsWith("/v1")) {
      parsed.pathname = `${path}/images/generations`;
    } else {
      parsed.pathname = `${path}/images/generations`;
    }
    parsed.pathname = parsed.pathname.replace(/\/api\/v1\/images\/generations$/, "/v1/images/generations");
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return `${trimmed}/images/generations`;
  }
}

/** The address as typed, with `/images/<endpoint>` on its path (`/v1/images/<endpoint>` on a bare origin) and its query kept. */
function openAIImagesUrl(baseUrl: string, endpoint: "generations" | "edits"): string {
  const targetPath = `/images/${endpoint}`;
  try {
    const parsed = new URL(baseUrl);
    let path = parsed.pathname.replace(/\/+$/, "");
    const host = parsed.hostname;
    // NanoGPT's account address ends in /api/v1 or /api, but its OpenAI-style images API is at /v1
    // (/api/v1/images is a different API). Every other host keeps the path as typed.
    if (host === "nano-gpt.com" || host.endsWith(".nano-gpt.com")) path = path.replace(/\/api(?:\/v1)?$/, "/v1");
    if (/\/images\/(?:generations|edits|variations)$/i.test(path)) {
      parsed.pathname = path.replace(/\/images\/(?:generations|edits|variations)$/i, targetPath);
    } else {
      parsed.pathname = `${path || "/v1"}${targetPath}`;
    }
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return `${baseUrl.replace(/\/+$/, "")}${targetPath}`;
  }
}

function openAIReferenceImages(request: ImageGenRequest): string[] {
  const references = request.referenceImages?.length
    ? request.referenceImages
    : request.referenceImage
      ? [request.referenceImage]
      : [];
  return references
    .map((reference) => reference.trim())
    .filter(Boolean)
    .slice(0, 16);
}

function normalizeBase64ImagePayload(value: string, label = "Reference image"): string {
  const compact = value.replace(/\s+/g, "");
  const unpadded = compact.replace(/=+$/, "");
  if (!unpadded || /[^A-Za-z0-9+/]/.test(unpadded)) {
    throw new Error(`${label} was not valid base64 image data`);
  }

  const remainder = unpadded.length % 4;
  if (remainder === 1) {
    throw new Error(`${label} was not valid base64 image data`);
  }

  return `${unpadded}${"=".repeat(remainder === 0 ? 0 : 4 - remainder)}`;
}

function decodeReferenceImage(reference: string): { base64: string; mimeType: string; ext: string } {
  const dataUrl = parseImageDataUrl(reference);
  if (dataUrl) {
    const base64 = normalizeBase64ImagePayload(dataUrl.encoded);
    return { base64, mimeType: dataUrl.mimeType, ext: imageExtensionFromMimeType(dataUrl.mimeType) };
  }

  const base64 = normalizeBase64ImagePayload(reference);
  const mimeType = detectImageMimeType(base64) ?? "image/png";
  return { base64, mimeType, ext: imageExtensionFromMimeType(mimeType) };
}

async function readOpenAIImageResult(
  resp: Response,
  request: ImageGenRequest,
  operation: "generation" | "edit",
  provider = "OpenAI",
): Promise<ImageGenResult> {
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    throw new Error(`${provider} image ${operation} failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const data = (await resp.json()) as {
    data?: Array<{ b64_json?: string; image_base64?: string; url?: string; revised_prompt?: string }>;
  };
  const item = data.data?.[0];
  const b64 = item?.b64_json ?? item?.image_base64;
  if (!b64 && item?.url) return downloadImageUrl(item.url, request.privateImageResultOrigin, request.signal);
  if (!b64) {
    const fields = item
      ? Object.keys(item).join(", ")
      : data && typeof data === "object"
        ? Object.keys(data).join(", ")
        : "none";
    throw new Error(`No image data in ${provider} response (fields: ${fields || "none"})`);
  }

  return imageResultFromBase64Field(b64);
}

async function downloadImageUrl(
  imageUrl: string,
  privateProviderOrigin?: string,
  signal?: AbortSignal,
): Promise<ImageGenResult> {
  if (imageUrl.trim().startsWith("data:")) {
    return decodeImageDataUrl(imageUrl);
  }

  const resultPolicy = await resolveImageResultUrlPolicy(imageUrl, privateProviderOrigin);
  const normalizedImageUrl = resultPolicy.url;
  const imgResp = await imageFetch(
    normalizedImageUrl,
    { signal: imageRequestSignal({ signal }) },
    {
      allowLocal: resultPolicy.allowLocal,
      allowLoopback: resultPolicy.allowLoopback,
      allowedOrigins: resultPolicy.allowedOrigins,
    },
  );
  return imageResultFromDownload(imgResp, normalizedImageUrl);
}

async function imageResultFromDownload(imgResp: Response, normalizedImageUrl: string): Promise<ImageGenResult> {
  if (!imgResp.ok) {
    throw new Error(`Failed to download generated image (${imgResp.status})`);
  }

  const arrayBuffer = await imgResp.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString("base64");

  // The bytes decide, as for data URLs; the header and the URL's text only type bytes that match no known format.
  let mimeType = detectImageMimeType(base64);
  if (!mimeType) {
    const contentType = imgResp.headers.get("content-type") ?? "";
    mimeType = normalizeImageMimeType(contentType) ?? "image/png";
    if (contentType.includes("jpeg") || contentType.includes("jpg") || normalizedImageUrl.match(/\.jpe?g/i)) {
      mimeType = "image/jpeg";
    } else if (contentType.includes("webp") || normalizedImageUrl.match(/\.webp/i)) {
      mimeType = "image/webp";
    } else if (contentType.includes("gif") || normalizedImageUrl.match(/\.gif/i)) {
      mimeType = "image/gif";
    } else if (contentType.includes("avif") || normalizedImageUrl.match(/\.avif/i)) {
      mimeType = "image/avif";
    } else if (contentType.includes("bmp") || normalizedImageUrl.match(/\.bmp/i)) {
      mimeType = "image/bmp";
    }
  }

  return { base64, mimeType, ext: imageExtensionFromMimeType(mimeType) };
}

export type ImageResultUrlPolicy = {
  url: string;
  allowLocal: boolean;
  allowLoopback: boolean;
  allowedOrigins?: string[];
};

/**
 * Public provider results retain ordinary CDN redirect support. Private
 * results are accepted only from the exact configured provider origin.
 */
export async function resolveImageResultUrlPolicy(
  imageUrl: string,
  privateProviderOrigin?: string,
): Promise<ImageResultUrlPolicy> {
  const normalizedImageUrl = normalizeImageUrl(imageUrl);
  try {
    await validateOutboundUrl(normalizedImageUrl, {
      allowLocal: false,
      allowLoopback: false,
      allowedProtocols: ["https:", "http:"],
    });
    return {
      url: normalizedImageUrl,
      allowLocal: false,
      allowLoopback: false,
    };
  } catch (publicPolicyError) {
    let allowedOrigin: string | undefined;
    let resultOrigin: string | undefined;
    try {
      allowedOrigin = privateProviderOrigin ? new URL(normalizeImageUrl(privateProviderOrigin)).origin : undefined;
      resultOrigin = new URL(normalizedImageUrl).origin;
    } catch {
      throw publicPolicyError;
    }
    if (!allowedOrigin || resultOrigin !== allowedOrigin) throw publicPolicyError;
    return {
      url: normalizedImageUrl,
      allowLocal: true,
      allowLoopback: true,
      allowedOrigins: [allowedOrigin],
    };
  }
}

function openAITextPrompt(request: ImageGenRequest): string {
  const prompt = request.prompt.trim();
  const negativePrompt = request.negativePrompt?.trim();
  if (!negativePrompt) return prompt;
  return `${prompt}\n\nDo not include: ${negativePrompt}.`;
}

async function fetchImageWithSizeFallback(
  url: string,
  apiKey: string,
  requestBody: string,
  request: ImageGenRequest,
): Promise<Response> {
  const init = {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: requestBody,
    signal: imageRequestSignal(request),
  };
  const policy = { allowLocal: request.allowLocalUrls };
  const response = await imageFetch(url, init, policy);
  if (response.status !== 400) return response;

  const error = (await response
    .clone()
    .json()
    .catch(() => null)) as { message?: unknown; error?: { message?: unknown } } | null;
  const message = error?.message ?? error?.error?.message;
  // ponytail: only explicit FLUX.2 validation bounds are understood here. Extend this
  // when another provider needs it; advertised NanoGPT limits can exceed its backend's.
  if (typeof message !== "string" || !/validation errors? for Flux2/i.test(message)) return response;
  const body = JSON.parse(requestBody) as Record<string, unknown>;
  const size = typeof body.size === "string" ? /^(\d+)x(\d+)$/.exec(body.size) : null;
  if (!size) return response;
  const width = Number(size[1]);
  const height = Number(size[2]);
  let scale = 1;
  for (const match of message.matchAll(
    /\b(width|height)\s*\n\s*Input should be less than or equal to (\d+) \[type=less_than_equal/g,
  )) {
    scale = Math.min(scale, Number(match[2]) / (match[1] === "width" ? width : height));
  }
  if (!Number.isFinite(scale) || scale <= 0 || scale >= 1) return response;
  // FLUX.2 accepts multiples of 16 with a minimum dimension of 64. Keep the shape.
  const nextWidth = Math.floor((width * scale) / 16) * 16;
  const nextHeight = Math.floor((height * scale) / 16) * 16;
  if (nextWidth < 64 || nextHeight < 64) return response;
  const nextSize = `${nextWidth}x${nextHeight}`;
  logger.warn("[image-gen] Retrying rejected FLUX.2 size %s as %s", body.size, nextSize);
  // One retry after a validation rejection, on the same endpoint and deadline.
  return imageFetch(url, { ...init, body: JSON.stringify({ ...body, size: nextSize }) }, policy);
}

/** Format only the log copy; provider payloads and prompt text remain untouched. */
function imagePayloadForLog(payload: unknown) {
  return debugJson(payload, (key, value: unknown) => {
    const normalizedKey = key.replace(/[_-]/g, "");
    // Keep diagnostic token limits/counts, while hiding actual token credentials.
    if (/(secret|password|apikey|authorization|cookie|credential|token$)/i.test(normalizedKey)) {
      return "[REDACTED]";
    }
    if (value instanceof Blob) return `[file: ${value.type || "unknown"}, ${value.size} bytes]`;
    if (typeof value !== "string" || /prompt|^(?:text|content)$/i.test(key)) return value;
    const trimmed = value.trim();
    const mediaType = /^data:([^;,]+)/i.exec(trimmed)?.[1] ?? detectImageMimeType(trimmed);
    if (mediaType) return `[redacted ${mediaType}: ${trimmed.length} encoded characters]`;
    // Form fields and ComfyUI workflows can contain serialized objects with the same secrets.
    if (/^[{[]/.test(trimmed)) {
      try {
        return JSON.parse(trimmed) as unknown;
      } catch {
        // Ordinary non-JSON parameter text remains useful in diagnostics.
      }
    }
    return value;
  });
}

function withImageCustomParameters(
  request: ImageGenRequest,
  body: Record<string, unknown>,
  debugMessage?: string,
): Record<string, unknown> {
  const custom = request.imageDefaults?.customParameters;
  // Request-body fields only: never spread these into fetch options or headers.
  const merged = custom && Object.keys(custom).length ? { ...body, ...custom } : body;
  if (merged === body && !debugMessage) return body;
  logDebugOverride(
    request.debugMode === true,
    debugMessage ?? "[debug/image] final custom request payload:\n%s",
    imagePayloadForLog(merged),
  );
  return merged;
}

// GenerationInputStable in Horde's own schema: these are the job fields it reads at the root. Everything else a user
// writes in Custom Parameters is a sampling setting, and Horde reads those only inside `params` (extra_texts is one
// of them). allow_unsafe_ipaddr left the schema but stays here so an older Horde still receives it where it looks.
const HORDE_BODY_KEYS = new Set([
  "prompt",
  "params",
  "nsfw",
  "censor_nsfw",
  "trusted_workers",
  "slow_workers",
  "extra_slow_workers",
  "workers",
  "worker_blacklist",
  "models",
  "source_processing",
  "source_image",
  "source_mask",
  "extra_source_images",
  "r2",
  "shared",
  "disable_batching",
  "allow_unsafe_ipaddr",
  "allow_downgrade",
  "validated_backends",
  "proxied_account",
  "style",
  "template_fields",
  "webhook",
  "dry_run",
  "replacement_filter",
]);

/**
 * AI Horde reads sampling settings (clip_skip, sampler_name, karras, hires_fix, …) only inside
 * `params`. Spreading custom parameters onto the request root silently drops them: the worker then
 * runs the model at default settings, which paints noise for checkpoints that require clip_skip 2.
 * Only the job-level fields Horde genuinely reads stay at the top; everything else is nested.
 */
function withHordeCustomParameters(request: ImageGenRequest, body: Record<string, unknown>): Record<string, unknown> {
  const custom = request.imageDefaults?.customParameters;
  if (!custom || !Object.keys(custom).length) return body;

  // Request-body fields only: never spread these into fetch options or headers.
  const merged: Record<string, unknown> = { ...body };
  const params: Record<string, unknown> = isRecord(body.params) ? { ...body.params } : {};
  const customParams = isRecord(custom.params) ? custom.params : null;

  for (const [key, value] of Object.entries(custom)) {
    if (key === "params") continue;
    if (HORDE_BODY_KEYS.has(key)) merged[key] = value;
    else params[key] = value;
  }
  if (customParams) Object.assign(params, customParams);
  merged.params = params;

  logDebugOverride(
    request.debugMode === true,
    "[debug/image] final custom request payload:\n%s",
    imagePayloadForLog(merged),
  );
  return merged;
}

function hasCustomImageSize(request: ImageGenRequest): boolean {
  const custom = request.imageDefaults?.customParameters;
  if (!custom) return false;
  const configs = [custom, custom.image_config, custom.imageConfig, custom.response_format];
  for (const key of ["generation_config", "generationConfig"]) {
    const config = custom[key];
    if (isRecord(config)) configs.push(config.image_config, config.imageConfig);
  }
  return configs.some(
    (config) =>
      isRecord(config) &&
      Object.keys(config).some((key) =>
        /^(?:width|height|size|imageSize|image_size|aspectRatio|aspect_ratio|resolution|output_size|output_width|output_height)$/i.test(
          key,
        ),
      ),
  );
}

function applyImageCustomFormParameters(request: ImageGenRequest, body: FormData): void {
  const custom = request.imageDefaults?.customParameters;
  if (!custom || !Object.keys(custom).length) return;
  for (const [key, value] of Object.entries(custom)) {
    body.set(key, typeof value === "string" ? value : JSON.stringify(value));
  }
  logDebugOverride(
    request.debugMode === true,
    "[debug/image] final custom form payload:\n%s",
    imagePayloadForLog([...body.entries()].map(([key, value]) => ({ [key]: value }))),
  );
}

/** Appended to a GIF request's prompt. */
export const OPENAI_GIF_LOOP_PROMPT =
  "Animate this as a short, seamless looping GIF: small motion, the same subject and framing in every frame, the last frame flowing back into the first.";

// Custom parameters a GIF request can't take: OpenAI refuses streaming, partial images, custom compression and the
// prompt rewriter with output_format "gif", and a GIF has no transparent background or URL response.
const OPENAI_GIF_UNSUPPORTED_FIELDS = [
  "background",
  "output_compression",
  "stream",
  "partial_images",
  "response_format",
  "prompt_rewriter",
];

async function generateOpenAI(
  baseUrl: string,
  apiKey: string,
  request: ImageGenRequest,
  onToAPIsSubmissionStart?: () => void,
): Promise<ImageGenResult> {
  if (isToAPIsMediaUrl(baseUrl)) {
    return generateToAPIsImage(
      baseUrl,
      apiKey,
      { ...request, prompt: openAITextPrompt(request) },
      openAIReferenceImages(request).map(decodeReferenceImage),
      MAX_IMAGE_RESPONSE_BYTES,
      onToAPIsSubmissionStart,
    );
  }
  const usesGptImageApi = isOpenAIGptImageModel(request.model);
  const references = openAIReferenceImages(request);
  const prompt = openAITextPrompt(request);

  // generateImage lets only GPT Image 2.6 without a picture through. GIFs come from /generations only.
  if (request.animation) {
    const { frameCount, frameDurationMs } = resolveOpenAIGifAnimation(request.animation);
    const custom = request.imageDefaults?.customParameters;
    // Set again over the connection's custom parameters, so they can't change the model or the frame budget.
    const fixed: Record<string, unknown> = {
      model: request.model,
      n: 1,
      size: openAIGifFrameSize(request.width, request.height),
      output_format: "gif",
      frame_count: frameCount,
      frame_duration_ms: frameDurationMs,
    };
    // A custom quality wins, as on stills, but only a level 2.6 lists goes out. "auto" (the connection's default)
    // and anything else leave the field off, so the API default applies.
    const quality = resolveOpenAIImageQuality(custom?.quality ?? request.quality, request.model);
    if (quality !== "auto") fixed.quality = quality;
    // Complexity and other custom parameters pass through.
    const body: Record<string, unknown> = {
      prompt: `${prompt}\n\n${OPENAI_GIF_LOOP_PROMPT}`,
      ...custom,
    };
    // A raw custom quality is replaced by the checked one above, or dropped with it.
    for (const key of [...OPENAI_GIF_UNSUPPORTED_FIELDS, "quality"]) delete body[key];
    Object.assign(body, fixed);
    logDebugOverride(
      request.debugMode === true,
      "[debug/image/openai] GIF request payload:\n%s",
      imagePayloadForLog(body),
    );
    const resp = await fetchImageWithSizeFallback(
      openAIImagesUrl(baseUrl, "generations"),
      apiKey,
      JSON.stringify(body),
      request,
    );
    return readOpenAIImageResult(resp, request, "generation");
  }

  if (usesGptImageApi && references.length > 0) {
    const formData = new FormData();
    formData.append("prompt", prompt);
    formData.append("n", "1");
    formData.append("size", openAIImageSize(request));
    formData.append("output_format", "png");
    if (request.quality) formData.append("quality", resolveOpenAIImageQuality(request.quality, request.model));
    if (request.transparentBackground && supportsOpenAITransparentBackground(request.model)) {
      formData.append("background", "transparent");
    }
    if (request.model) formData.append("model", request.model);

    references.forEach((reference, index) => {
      const decoded = decodeReferenceImage(reference);
      formData.append(
        "image[]",
        new Blob([Buffer.from(decoded.base64, "base64")], { type: decoded.mimeType }),
        `reference-${index + 1}.${decoded.ext}`,
      );
    });

    applyImageCustomFormParameters(request, formData);
    const resp = await imageFetch(
      openAIImagesUrl(baseUrl, "edits"),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: formData,
        signal: imageRequestSignal(request),
      },
      { allowLocal: request.allowLocalUrls },
    );

    return readOpenAIImageResult(resp, request, "edit");
  }

  const url = openAIImagesUrl(baseUrl, "generations");
  const body: Record<string, unknown> = {
    prompt,
    n: 1,
    size: openAIImageSize(request),
  };
  if (request.model) body.model = request.model;
  if (usesGptImageApi) {
    // GPT Image models return base64 image data from the Images API without the
    // legacy DALL-E `response_format` toggle. `output_format` controls PNG/JPEG/WebP.
    body.output_format = "png";
    if (request.quality) body.quality = resolveOpenAIImageQuality(request.quality, request.model);
    if (request.transparentBackground && supportsOpenAITransparentBackground(request.model)) {
      body.background = "transparent";
    }
  } else {
    body.response_format = "b64_json";
  }

  const resp = await fetchImageWithSizeFallback(
    url,
    apiKey,
    JSON.stringify(withImageCustomParameters(request, body)),
    request,
  );

  return readOpenAIImageResult(resp, request, "generation");
}

// ponytail: ChatGPT's image endpoint does not reliably keep the requested `size` (a square
// request came back portrait in the contributor's tests), so the wanted shape is also stated in
// the prompt. Remove this once the endpoint honors `size`.
function chatGPTCanvasHint(request: ImageGenRequest, hasReferences: boolean): string | null {
  const { width, height } = request;
  if (!(width && height && Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0)) {
    return null;
  }
  let divisor = width;
  let rest = height;
  while (rest) [divisor, rest] = [rest, divisor % rest];
  const shape = width === height ? "square" : width < height ? "portrait" : "landscape";
  const target = `Target canvas: ${shape}, ${width / divisor}:${height / divisor} aspect ratio (nominal size ${width} x ${height} pixels).`;
  // An in-place edit's reference already is this canvas; asking for a new composition redraws the picture.
  if (hasReferences && request.referenceIsCanvas) return target;
  return [
    ...(hasReferences
      ? ["Do not inherit the canvas dimensions or aspect ratio of the attached reference images."]
      : []),
    target,
    "Compose the final image for this aspect ratio.",
  ].join("\n");
}

/**
 * Image generation with the ChatGPT plan behind the local `codex login`, through the same
 * endpoint Codex's own image tool uses. The login token only ever goes to that fixed endpoint;
 * the connection's API key and base URL are not used. `fetchImpl` is replaceable for tests.
 */
export async function generateChatGPTImage(
  request: ImageGenRequest,
  fetchImpl: typeof imageFetch = imageFetch,
): Promise<ImageGenResult> {
  const auth = await getOpenAIChatGPTAuth();
  const references = openAIReferenceImages(request);
  const endpoint = references.length > 0 ? "edits" : "generations";
  const model = request.model?.trim() || CODEX_IMAGE_MODEL;
  const canvasHint = chatGPTCanvasHint(request, references.length > 0);
  const body = withImageCustomParameters(request, {
    ...(references.length > 0
      ? {
          images: references.map((reference) => {
            const decoded = decodeReferenceImage(reference);
            return { image_url: `data:${decoded.mimeType};base64,${decoded.base64}` };
          }),
        }
      : {}),
    model,
    prompt: canvasHint ? `${openAITextPrompt(request)}\n\n${canvasHint}` : openAITextPrompt(request),
    background: request.transparentBackground ? "transparent" : "opaque",
    quality: "auto",
    size: openAIImageSize({ ...request, model }),
  });
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/chatgpt] final request payload:\n%s",
    imagePayloadForLog(body),
  );
  const resp = await fetchImpl(
    `${OPENAI_CHATGPT_CODEX_BASE_URL}/images/${endpoint}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.accessToken}`,
        ...buildOpenAIChatGPTHeaders(auth),
        "x-codex-image-turn-id": crypto.randomUUID(),
      },
      body: JSON.stringify(body),
      signal: imageRequestSignal(request),
    },
    { allowLocal: false, allowLoopback: false, allowedOrigins: [OPENAI_CHATGPT_CODEX_BASE_URL] },
  );
  if (resp.status === 401) {
    throw new Error(
      "ChatGPT did not accept the Codex login. Run `codex login` again on the computer running Marinara.",
    );
  }
  return readOpenAIImageResult(resp, request, endpoint === "edits" ? "edit" : "generation", "ChatGPT");
}

function xAIImagesUrl(baseUrl: string, endpoint: "generations" | "edits"): string {
  return openAIImagesUrl(baseUrl, endpoint);
}

function xAIReferenceImages(request: ImageGenRequest): string[] {
  return openAIReferenceImages(request).slice(0, XAI_MAX_REFERENCE_PICTURES);
}

/** The references as data URLs, made smaller where together they'd pass NanoGPT's request limit, so none is left out. */
async function fitNanoGPTReferences(body: Record<string, unknown>, references: string[]): Promise<string[]> {
  const dataUrls = references.map(imageDataUrlFromReference);
  // 1 KB for the field's name, quotes and commas.
  const room = NANOGPT_MAX_REQUEST_BYTES - utf8ByteLength(JSON.stringify(body)) - 1024;
  if (dataUrls.reduce((total, dataUrl) => total + dataUrl.length, 0) <= room) return dataUrls;
  const share = Math.floor(room / dataUrls.length);
  // Base64 is 4 characters for 3 bytes, after a short prefix.
  const maxBytes = Math.floor((share - 64) / 4) * 3;
  return Promise.all(
    dataUrls.map(async (dataUrl) =>
      dataUrl.length <= share ? dataUrl : ((await shrinkReference(dataUrl, maxBytes, "nanogpt")) ?? dataUrl),
    ),
  );
}

function serializeNanoGPTImageRequest(
  body: Record<string, unknown>,
  references: string[],
  customParameters?: Record<string, unknown>,
): string {
  const dataUrls = references.map(imageDataUrlFromReference);
  const selected: string[] = [];
  let serialized = JSON.stringify({ ...body, ...customParameters });

  for (const dataUrl of dataUrls) {
    const candidateReferences = [...selected, dataUrl];
    const candidate = {
      ...body,
      ...(candidateReferences.length === 1
        ? { imageDataUrl: candidateReferences[0] }
        : { imageDataUrls: candidateReferences }),
      ...customParameters,
    };
    const candidateSerialized = JSON.stringify(candidate);
    if (utf8ByteLength(candidateSerialized) > NANOGPT_MAX_REQUEST_BYTES) continue;
    selected.push(dataUrl);
    serialized = candidateSerialized;
  }

  if (dataUrls.length > 0 && selected.length === 0) {
    throw new Error(
      "NanoGPT reference image is too large for its 4 MB request limit. Compress or resize the reference and retry.",
    );
  }
  if (selected.length < dataUrls.length) {
    logger.warn(
      "[image-gen/nanogpt] Reduced reference images from %d to %d to stay within the 4 MB request limit",
      dataUrls.length,
      selected.length,
    );
  }
  if (utf8ByteLength(serialized) > NANOGPT_MAX_REQUEST_BYTES) {
    throw new Error("NanoGPT image request exceeds its 4 MB limit. Shorten the prompt or reduce image inputs.");
  }
  return serialized;
}

function xAIImageInput(reference: string): { type: "image_url"; url: string } {
  const decoded = decodeReferenceImage(reference);
  return {
    type: "image_url",
    url: `data:${decoded.mimeType};base64,${decoded.base64}`,
  };
}

async function generateXAI(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  const references = xAIReferenceImages(request);
  const endpoint = references.length > 0 ? "edits" : "generations";
  const body: Record<string, unknown> = {
    prompt: request.prompt,
    n: 1,
    aspect_ratio: xAIImageAspectRatio(request.width, request.height),
  };
  if (
    /^grok-imagine-image(?:$|[-.])/i.test(request.model ?? "") &&
    requestedImageTier(request.width, request.height) !== "1K"
  )
    body.resolution = "2k";
  if (request.model) body.model = request.model;
  if (references.length === 0) {
    body.response_format = "b64_json";
  } else if (references.length === 1) {
    body.image = xAIImageInput(references[0]!);
  } else {
    body.images = references.map(xAIImageInput);
  }

  const resp = await imageFetch(
    xAIImagesUrl(baseUrl, endpoint),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(withImageCustomParameters(request, body)),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    const operation = endpoint === "edits" ? "edit" : "generation";
    throw new Error(`xAI image ${operation} failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const data = (await resp.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
  const result = data.data?.[0];
  if (result?.b64_json) return imageResultFromBase64Field(result.b64_json);
  if (result?.url) return downloadImageUrl(result.url, request.privateImageResultOrigin, request.signal);

  throw new Error("No image data in xAI response");
}

async function generateVenice(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  const body = withImageCustomParameters(request, buildVeniceImageRequest(request));
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/venice] final request payload:\n%s",
    imagePayloadForLog(body),
  );
  const resp = await imageFetch(
    buildVeniceApiUrl(baseUrl, "image/generate"),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  const responseText = await resp.text();
  if (!resp.ok) {
    throw new Error(`Venice image generation failed (${resp.status}): ${sanitizeErrorText(responseText)}`);
  }

  let response: unknown;
  try {
    response = JSON.parse(responseText);
  } catch {
    throw new Error("Venice image generation returned invalid JSON");
  }
  return parseVeniceImageResponse(response);
}

async function generateZai(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  const body = withImageCustomParameters(request, buildZaiImageRequest(request));
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/zai] final request payload:\n%s",
    imagePayloadForLog(body),
  );
  const resp = await imageFetch(
    buildZaiImageUrl(baseUrl),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  const responseText = await resp.text();
  if (!resp.ok) {
    throw new Error(`Z.AI image generation failed (${resp.status}): ${sanitizeErrorText(responseText)}`);
  }

  let response: unknown;
  try {
    response = JSON.parse(responseText);
  } catch {
    throw new Error("Z.AI image generation returned invalid JSON");
  }
  return downloadImageUrl(parseZaiImageUrl(response), request.privateImageResultOrigin, request.signal);
}

const FAL_TIERED_ASPECT_RATIOS = ["21:9", "16:9", "3:2", "4:3", "5:4", "1:1", "4:5", "3:4", "2:3", "9:16"];

async function generateFal(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  if (!apiKey.trim()) throw new Error("fal.ai requires an API key");
  const numImages = request.imageDefaults?.customParameters?.num_images;
  if (numImages !== undefined && numImages !== 1) {
    throw new Error("fal.ai image generation supports exactly one output per request");
  }
  const width = request.width || 1024;
  const height = request.height || 1024;
  // FLUX 3.1 and Nano Banana 3 have no `image_size` input: they take a shape and a size name, spelled 2k and 2K.
  const tieredModel = /^(blackforestlabs\/flux-3\.1|google\/nano-banana-3)(?:\/|$)/i.exec(request.model?.trim() ?? "");
  const tier = requestedImageTier(width, height);
  const body = withImageCustomParameters(request, {
    prompt: request.negativePrompt?.trim()
      ? `${request.prompt.trim()}\n\nDo not include: ${request.negativePrompt.trim()}.`
      : request.prompt.trim(),
    ...(tieredModel
      ? {
          aspect_ratio: closestShape(FAL_TIERED_ASPECT_RATIOS, width, height),
          resolution: /^google/i.test(tieredModel[1]!) ? tier : tier.toLowerCase(),
        }
      : { image_size: { width, height }, num_images: 1 }),
  });
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/fal] final request payload:\n%s",
    imagePayloadForLog(body),
  );
  const resp = await imageFetch(
    buildFalImageUrl(baseUrl, request.model),
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${apiKey}` },
      body: JSON.stringify(body),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );
  const responseText = await resp.text();
  if (!resp.ok) {
    throw new Error(`fal.ai image generation failed (${resp.status}): ${sanitizeErrorText(responseText)}`);
  }
  let response: { images?: { url?: unknown }[] };
  try {
    response = JSON.parse(responseText);
  } catch {
    throw new Error("fal.ai image generation returned invalid JSON");
  }
  const url = response?.images?.[0]?.url;
  if (typeof url !== "string" || !url.trim()) throw new Error("fal.ai response did not contain an image URL");
  return downloadImageUrl(url.trim(), request.privateImageResultOrigin, request.signal);
}

const SPICYAPI_POLL_INTERVAL_MS = 2_000;
/** About two minutes of busy or unavailable status replies in a row before giving up on the task. */
const SPICYAPI_MAX_TRANSIENT_POLL_FAILURES = 60;
const SPICYAPI_FAILED_STATES = new Set(["failed", "canceled", "expired"]);
const SPICYAPI_CREATE_ATTEMPTS = 3;

/** A picture's data URL as a WebP of at most `maxBytes`; null when that is not possible. */
async function shrinkReference(reference: string, maxBytes: number, service: string): Promise<string | null> {
  const sharpFn = await getSharp();
  if (sharpFn) {
    try {
      const source = Buffer.from(reference.slice(reference.indexOf(",") + 1), "base64");
      for (const [edge, quality] of [
        [2048, 85],
        [1536, 80],
        [1024, 75],
        [768, 70],
      ] as const) {
        // Resizing turns see-through pixels black, so they get the white backdrop here.
        const shrunk: Buffer = await sharpFn(source)
          .flatten({ background: "#ffffff" })
          .resize(edge, edge, { fit: "inside", withoutEnlargement: true })
          .webp({ quality })
          .toBuffer();
        if (shrunk.length <= maxBytes) return `data:image/webp;base64,${shrunk.toString("base64")}`;
      }
    } catch (err) {
      logger.warn(err, "[image-gen/%s] Could not shrink a reference image", service);
    }
  }
  return null;
}

/** Re-encode a reference SpicyAPI would refuse inline as a smaller WebP; null when that is not possible. */
async function fitSpicyApiReference(reference: unknown): Promise<unknown> {
  if (typeof reference !== "string" || fitsSpicyApiInlineLimit(reference)) return reference;
  // ponytail: checks type and bytes only, so an under-1 MB reference over SpicyAPI's 8 MP pixel cap still gets
  // its 400 reply. Upgrade: read the size with sharp metadata and shrink those references too.
  const shrunk = await shrinkReference(reference, SPICYAPI_MAX_INLINE_IMAGE_BYTES, "spicyapi");
  if (shrunk) return shrunk;
  logger.warn("[image-gen/spicyapi] Skipped a reference image over SpicyAPI's 1 MB inline limit");
  return null;
}

/** Shrink or drop inline references so the task meets SpicyAPI's per-image and per-request limits. */
async function fitSpicyApiReferences(body: { input: Record<string, unknown> }): Promise<void> {
  const { input } = body;
  if (Array.isArray(input.image_urls)) {
    const fitted = (await Promise.all(input.image_urls.map(fitSpicyApiReference))).filter((ref) => ref !== null);
    if (fitted.length) input.image_urls = fitted;
    else delete input.image_urls;
  } else if (input.image_url !== undefined) {
    input.image_url = await fitSpicyApiReference(input.image_url);
    if (input.image_url === null) delete input.image_url;
  }
  const dropped = trimSpicyApiReferences(body);
  if (dropped) {
    logger.warn("[image-gen/spicyapi] Dropped %d reference image(s) to stay within the 2 MB request limit", dropped);
  }
}

/**
 * A dropped connection leaves it unknown whether SpicyAPI accepted the task. Resending with the same
 * Idempotency-Key returns the original task instead of creating and billing a second one.
 */
async function createSpicyApiTask(
  url: string,
  init: RequestInit & { signal: AbortSignal },
  fetchPolicy: ImageFetchOptions,
): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await imageFetch(url, init, fetchPolicy);
    } catch (err) {
      if (init.signal.aborted || attempt >= SPICYAPI_CREATE_ATTEMPTS) throw err;
      logger.warn(err, "[image-gen/spicyapi] Task request lost its connection; resending with the same key");
      await sleepWithAbort(SPICYAPI_POLL_INTERVAL_MS, init.signal);
    }
  }
}

async function readSpicyApiJson(resp: Response, operation: string): Promise<unknown> {
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(
      `SpicyAPI ${operation} failed (${resp.status}): ${sanitizeErrorText(readSpicyApiMessage(text) ?? text)}`,
    );
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`SpicyAPI ${operation} returned invalid JSON`);
  }
}

async function generateSpicyApi(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  if (!apiKey.trim()) throw new Error("SpicyAPI requires an API key");
  const model = assertSpicyApiModelId(request.model?.trim() || SPICYAPI_IMAGE_MODELS[0]!.id);
  const headers = { Authorization: `Bearer ${apiKey}` };
  const fetchPolicy = { allowLocal: request.allowLocalUrls };
  const signal = imageRequestSignal(request);

  // Each model declares its own inputs; read them first so only accepted fields are sent.
  const modelInfo = await readSpicyApiJson(
    await imageFetch(buildSpicyApiUrl(baseUrl, `models/${model}`), { headers, signal }, fetchPolicy),
    "model lookup",
  );
  const inputSchema = (modelInfo as { data?: { inputSchema?: unknown } } | null)?.data?.inputSchema;
  const modelInput = buildSpicyApiImageInput(inputSchema, {
    prompt: request.prompt,
    negativePrompt: request.negativePrompt,
    width: request.width,
    height: request.height,
    referenceImages: openAIReferenceImages(request).map(imageDataUrlFromReference),
  });
  // Read from the model's schema, before custom parameters, so a custom picture field can't pass for one.
  const takesPicture = modelInput.image_urls !== undefined || modelInput.image_url !== undefined;
  const input = withImageCustomParameters(request, modelInput);
  const body = { model, input };
  await fitSpicyApiReferences(body);
  // Checked before the task is made, so a model without a picture input never bills a redrawn edit. A model
  // that takes one but lost every reference to the size limits gets a size error instead.
  if (
    request.referenceIsCanvas &&
    (!takesPicture || (input.image_urls === undefined && input.image_url === undefined))
  ) {
    throw new Error(takesPicture ? IMAGE_EDIT_REFERENCE_TOO_LARGE_MESSAGE : IMAGE_EDIT_UNSUPPORTED_MESSAGE);
  }
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/spicyapi] final request payload:\n%s",
    imagePayloadForLog(body),
  );

  // `wait` holds the request open until the task finishes (up to 50 seconds), so most images need no polling.
  const created = await createSpicyApiTask(
    buildSpicyApiUrl(baseUrl, "jobs/createTask", { wait: "50" }),
    {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify(body),
      signal,
    },
    fetchPolicy,
  );
  let task = parseSpicyApiTask(await readSpicyApiJson(created, "image generation"));
  if (!task.taskId) throw new Error("SpicyAPI image generation response did not include a task ID");
  const pollUrl = buildSpicyApiUrl(baseUrl, "jobs/recordInfo", { taskId: task.taskId });
  let transientFailures = 0;
  while (task.state !== "succeeded" || (!task.imageUrl && task.pending)) {
    if (!task.state) throw new Error("SpicyAPI task status did not include a state");
    if (SPICYAPI_FAILED_STATES.has(task.state)) {
      throw new Error(`SpicyAPI image generation ${task.state}${task.error ? `: ${task.error}` : ""}`);
    }
    await sleepWithAbort(SPICYAPI_POLL_INTERVAL_MS, signal);
    const polled = await imageFetch(pollUrl, { headers, signal }, fetchPolicy).catch((err: unknown) => {
      if (signal.aborted) throw err;
      return null;
    });
    // A busy, briefly unavailable or dropped connection must not abandon a task that is already paid for.
    if (!polled || polled.status === 429 || polled.status >= 500) {
      await polled?.body?.cancel().catch(() => undefined);
      if (++transientFailures >= SPICYAPI_MAX_TRANSIENT_POLL_FAILURES) {
        throw new Error(
          `SpicyAPI task status kept failing (${polled?.status ?? "connection lost"}); task ${task.taskId}`,
        );
      }
      continue;
    }
    transientFailures = 0;
    task = parseSpicyApiTask(await readSpicyApiJson(polled, "task status"));
  }
  if (!task.imageUrl) throw new Error("SpicyAPI image generation finished without an image URL");
  // Result links are signed; the API key must never be sent with the download.
  return downloadImageUrl(task.imageUrl, request.privateImageResultOrigin, request.signal);
}

async function generateAtlasCloudImage(
  baseUrl: string,
  apiKey: string,
  request: ImageGenRequest,
): Promise<ImageGenResult> {
  const model = request.model ?? "";
  const body = withImageCustomParameters(
    request,
    buildAtlasCloudImageRequest(
      {
        model,
        prompt: request.prompt,
        width: request.width,
        height: request.height,
        referenceImages: openAIReferenceImages(request).map(imageDataUrlFromReference),
      },
      await fetchAtlasCloudModelSchema(model, request.signal),
    ),
  );
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/atlas-cloud] final request payload:\n%s",
    imagePayloadForLog(body),
  );
  const outputUrl = await runAtlasCloudPrediction({
    baseUrl,
    apiKey,
    kind: "image",
    body,
    signal: imageRequestSignal(request),
  });
  return downloadImageUrl(outputUrl, request.privateImageResultOrigin, request.signal);
}

/** What NanoGPT's image model list says one model takes. */
interface NanoGPTImageModel {
  /** Named sizes such as `1k` or `1.5k`, for a model that takes those instead of pixel sizes. */
  tiers: string[];
  aspectRatios: string[];
  maxInputImages: number;
  /** Set only when the list says it; most models don't. */
  negativePrompt?: boolean;
}

// #8022's contract, used when the list can't be read.
const NANOGPT_NANO_BANANA_21: NanoGPTImageModel = {
  tiers: ["1k", "2k"],
  aspectRatios: ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9", "1:4", "4:1", "1:8", "8:1"],
  maxInputImages: NANOGPT_REFERENCE_IMAGE_LIMIT,
};
/** Endpoint and model pairs that answered that they take no negative prompt. */
const nanoGPTModelsWithoutNegativePrompt = new Set<string>();

function readNanoGPTImageModel(entry: Record<string, unknown>): NanoGPTImageModel {
  const params = isRecord(entry.supported_parameters) ? entry.supported_parameters : {};
  const strings = (value: unknown) =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  const resolutions = strings(params.resolutions);
  // A model that lists pixel sizes keeps getting the requested WxH, which NanoGPT accepts beyond the list.
  // ponytail: only named `Nk` sizes are read. Models that list presets or ratios as sizes (`square_hd`, `16:9`)
  // still get WxH; read those here when one of them is reported failing.
  const pixelSize = (value: string) => /^\d+\s*[x*]\s*\d+$/i.test(value);
  const namedSize = (value: string) => /^\d+(?:\.\d+)?k$/i.test(value);
  // A list that mixes ratios or presets in with named sizes (Seedream 5) and has no aspect_ratio has no way to say
  // the shape beside a named size, so such a model keeps WxH too rather than coming back square.
  const shapeInSizes = resolutions.some((value) => !pixelSize(value) && !namedSize(value));
  const tiers =
    resolutions.some(pixelSize) || (shapeInSizes && !strings(params.aspect_ratio).length)
      ? []
      : resolutions.filter(namedSize);
  const takesImages =
    (isRecord(entry.capabilities) && entry.capabilities.image_to_image === true) ||
    (isRecord(entry.architecture) && strings(entry.architecture.input_modalities).includes("image"));
  const maxInputImages =
    typeof params.max_input_images === "number"
      ? Math.max(0, Math.floor(params.max_input_images))
      : takesImages
        ? NANOGPT_REFERENCE_IMAGE_LIMIT
        : 0;
  return {
    tiers,
    aspectRatios: strings(params.aspect_ratio),
    maxInputImages,
    ...(typeof params.negative_prompt === "boolean" ? { negativePrompt: params.negative_prompt } : {}),
  };
}

const nanoGPTModelLists = keptModelList("image-gen/nanogpt", readNanoGPTImageModel);

function requestImageModelList(url: string, apiKey: string, request: ImageGenRequest): Promise<Response> {
  return imageFetch(
    url,
    { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(MODEL_LIST_TIMEOUT_MS) },
    { allowLocal: request.allowLocalUrls },
  );
}

/**
 * NanoGPT documents `GET /v1/image-models?detailed=true` as the place to read each model's sizes and picture
 * inputs, and asks clients to cache it. A list that can't be read leaves requests as they were.
 */
function nanoGPTImageModels(
  imagesUrl: string,
  apiKey: string,
  request: ImageGenRequest,
): Promise<Map<string, NanoGPTImageModel> | null> {
  const listUrl = new URL(imagesUrl);
  if (!listUrl.pathname.endsWith("/images/generations")) return Promise.resolve(null);
  listUrl.pathname = listUrl.pathname.replace(/\/images\/generations$/, "/image-models");
  listUrl.search = "?detailed=true";
  return nanoGPTModelLists.load(listUrl.toString(), (url) => requestImageModelList(url, apiKey, request));
}

/** The smallest named size that covers the longer side (`1k` is 1024 pixels), else the largest. */
function nanoGPTSizeTier(tiers: string[], width: number, height: number): string {
  const longest = Math.max(width, height);
  const sorted = [...tiers].sort((a, b) => parseFloat(a) - parseFloat(b));
  return sorted.find((tier) => parseFloat(tier) * 1024 >= longest) ?? sorted[sorted.length - 1]!;
}

async function generateNanoGPT(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  const url = nanoGPTImagesUrl(baseUrl);
  const width = request.width ?? 1024;
  const height = request.height ?? 1024;
  const model = request.model?.trim().toLowerCase() ?? "";
  // Anima takes `1k`/`1.5k` and Chroma takes no pictures (#9560): each model gets what the list says it takes.
  const listed = model
    ? (await untilAborted(nanoGPTImageModels(url, apiKey, request), request.signal))?.get(model)
    : undefined;
  const accepts = listed ?? (model === "nano-banana-2.1" ? NANOGPT_NANO_BANANA_21 : undefined);
  const isGptImage = isOpenAIGptImageModel(request.model);
  const tiers = isGptImage ? [] : (accepts?.tiers ?? []);
  const size = isGptImage
    ? openAIImageSize(request)
    : tiers.length
      ? nanoGPTSizeTier(tiers, width, height)
      : `${width}x${height}`;
  const body: Record<string, unknown> = {
    prompt: request.prompt,
    n: 1,
    size,
    response_format: "url",
  };
  // Send the shape separately when NanoGPT advertises that field, including its fixed-tier models.
  const aspectRatio = isGptImage ? null : closestShape(accepts?.aspectRatios ?? [], width, height);
  if (aspectRatio) body.aspect_ratio = aspectRatio;
  if (request.model) body.model = request.model;
  const withoutNegativeKey = `${url}\n${model}`;
  if (request.negativePrompt) body.negative_prompt = request.negativePrompt;

  const allReferences = openAIReferenceImages(request);
  const referenceLimit = Math.min(NANOGPT_REFERENCE_IMAGE_LIMIT, accepts?.maxInputImages ?? Infinity);
  // An edit the model can't take a picture for would be billed as a new picture.
  if (request.referenceIsCanvas && allReferences.length && !referenceLimit) {
    throw new Error(IMAGE_EDIT_UNSUPPORTED_MESSAGE);
  }
  const references = await fitNanoGPTReferences(
    { ...body, ...request.imageDefaults?.customParameters },
    allReferences.slice(0, referenceLimit),
  );
  if (references.length < Math.min(allReferences.length, NANOGPT_REFERENCE_IMAGE_LIMIT)) {
    logger.warn(
      "[image-gen/nanogpt] %s takes %d reference image(s); sending %d of %d",
      request.model,
      referenceLimit,
      references.length,
      allReferences.length,
    );
  }
  if (request.model?.toLowerCase().includes("flux-kontext")) {
    body.kontext_max_mode = true;
  }
  let sentNegativePrompt = false;
  const send = () => {
    const customParameters = { ...request.imageDefaults?.customParameters };
    // A model that refuses a negative prompt gets none, not even from the connection's custom parameters.
    if (accepts?.negativePrompt === false || nanoGPTModelsWithoutNegativePrompt.has(withoutNegativeKey)) {
      delete body.negative_prompt;
      delete customParameters.negative_prompt;
    }
    sentNegativePrompt = "negative_prompt" in body || "negative_prompt" in customParameters;
    const requestBody = serializeNanoGPTImageRequest(body, references, customParameters);
    logDebugOverride(
      request.debugMode === true,
      "[debug/image/nanogpt] final request payload:\n%s",
      imagePayloadForLog(requestBody),
    );
    return fetchImageWithSizeFallback(url, apiKey, requestBody, request);
  };

  let resp = await send();
  // The list doesn't say which models refuse a negative prompt (Chroma, Qwen Image 3 Uncensored), and
  // NanoGPT rejects the whole request for one, so drop it, retry once and remember the model.
  if (resp.status === 400 && sentNegativePrompt) {
    const errText = await resp
      .clone()
      .text()
      .catch(() => "");
    if (/negative[_ ]prompt/i.test(errText) && /(?:not|no longer) support|unsupported/i.test(errText)) {
      nanoGPTModelsWithoutNegativePrompt.add(withoutNegativeKey);
      logger.warn("[image-gen/nanogpt] %s takes no negative prompt; retrying without it", request.model);
      resp = await send();
    }
  }

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    throw new Error(`NanoGPT image generation failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const responseText = await resp.text();
  let data: {
    data?: Array<{ b64_json?: string; image_base64?: string; url?: string; image_url?: string }>;
  };
  try {
    data = JSON.parse(responseText) as typeof data;
  } catch {
    throw new Error(`NanoGPT image generation returned invalid JSON (${sanitizeErrorText(responseText)})`);
  }
  const result = data.data?.[0];
  const base64Result = result?.b64_json ?? result?.image_base64;
  if (base64Result) {
    if (base64Result.trim().startsWith("data:")) return decodeImageDataUrl(base64Result);
    const base64 = normalizeBase64ImagePayload(base64Result, "NanoGPT image response");
    const mimeType = detectImageMimeType(base64);
    if (!mimeType) throw new Error("NanoGPT image response did not contain recognized image bytes");
    return { base64, mimeType, ext: imageExtensionFromMimeType(mimeType) };
  }
  const resultUrl = result?.url ?? result?.image_url;
  if (resultUrl) return downloadImageUrl(resultUrl, request.privateImageResultOrigin, request.signal);

  const fields = result
    ? Object.keys(result).join(", ")
    : data && typeof data === "object"
      ? Object.keys(data).join(", ")
      : "none";
  logDebugOverride(request.debugMode === true, "[debug/image/nanogpt] response fields: %s", fields || "none");
  throw new Error(`No image data in NanoGPT response (fields: ${fields || "none"})`);
}

async function generatePollinations(request: ImageGenRequest): Promise<ImageGenResult> {
  const params = new URLSearchParams({
    width: String(request.width ?? 1024),
    height: String(request.height ?? 1024),
    nologo: "true",
    seed: String(Math.floor(Math.random() * 1e9)),
  });
  if (request.negativePrompt) params.set("negative", request.negativePrompt);

  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(request.prompt)}?${params}`;
  const resp = await imageFetch(url, { signal: imageRequestSignal(request) });

  if (!resp.ok) {
    throw new Error(`Pollinations image generation failed (${resp.status})`);
  }

  const arrayBuffer = await resp.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString("base64");

  return { base64, mimeType: "image/jpeg", ext: "jpg" };
}

const HORDE_ANON_API_KEY = "0000000000";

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
    apikey: apiKey.trim() || HORDE_ANON_API_KEY,
    "Client-Agent": "Marinara-Engine",
  };
}

function hordePrompt(request: ImageGenRequest): string {
  const prompt = request.prompt.trim();
  const negativePrompt = request.negativePrompt?.trim();
  return negativePrompt ? `${prompt} ### ${negativePrompt}` : prompt;
}

async function readHordeJson<T>(resp: Response, fallback: string): Promise<T> {
  const text = await resp.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`${fallback}: ${sanitizeErrorText(text)}`);
  }
}

async function generateHorde(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  const body: Record<string, unknown> = {
    prompt: hordePrompt(request),
    params: {
      n: 1,
      width: request.width ?? 512,
      height: request.height ?? 512,
      steps: 30,
      cfg_scale: 7,
      sampler_name: "k_euler",
    },
  };
  if (request.model) body.models = [request.model];

  const startResp = await imageFetch(
    buildHordeUrl(baseUrl, "generate/async"),
    {
      method: "POST",
      headers: hordeHeaders(apiKey),
      body: JSON.stringify(withHordeCustomParameters(request, body)),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  if (!startResp.ok) {
    const errText = await startResp.text().catch(() => "Unknown error");
    throw new Error(`Horde image generation failed (${startResp.status}): ${sanitizeErrorText(errText)}`);
  }

  const start = await readHordeJson<{ id?: string }>(startResp, "Could not parse Horde generation response");
  const jobId = start.id?.trim();
  if (!jobId) throw new Error("Horde image generation did not return a job id");

  const maxAttempts = Math.max(1, Math.ceil(IMAGE_GEN_TIMEOUT / 2000));
  let completed = false;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const checkResp = await imageFetch(
      buildHordeUrl(baseUrl, `generate/check/${encodeURIComponent(jobId)}`),
      {
        headers: hordeHeaders(apiKey),
        signal: imageRequestSignal(request),
      },
      { allowLocal: request.allowLocalUrls },
    );

    if (!checkResp.ok) {
      const errText = await checkResp.text().catch(() => "Unknown error");
      throw new Error(`Horde image generation check failed (${checkResp.status}): ${sanitizeErrorText(errText)}`);
    }

    const check = await readHordeJson<{ done?: boolean; is_possible?: boolean; faulted?: boolean }>(
      checkResp,
      "Could not parse Horde generation check response",
    );
    if (check.is_possible === false || check.faulted) {
      throw new Error("Horde image generation could not be completed by available workers");
    }
    if (check.done) {
      completed = true;
      break;
    }
    await sleep(2000);
  }

  if (!completed) {
    throw new Error("Horde image generation timed out before the worker finished");
  }

  const statusResp = await imageFetch(
    buildHordeUrl(baseUrl, `generate/status/${encodeURIComponent(jobId)}`),
    {
      headers: hordeHeaders(apiKey),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  if (!statusResp.ok) {
    const errText = await statusResp.text().catch(() => "Unknown error");
    throw new Error(`Horde image generation status failed (${statusResp.status}): ${sanitizeErrorText(errText)}`);
  }

  const status = await readHordeJson<{ generations?: Array<{ img?: string; censored?: boolean }> }>(
    statusResp,
    "Could not parse Horde generation status response",
  );
  const generation = status.generations?.find((item) => item.img);
  if (!generation?.img) throw new Error("No image data in Horde response");
  if (generation.censored) throw new Error("Horde image generation was censored by the worker");

  const image = generation.img.trim();
  if (image.startsWith("data:")) return decodeImageDataUrl(image);
  if (/^https?:\/\//i.test(image)) {
    return downloadImageUrl(image, request.privateImageResultOrigin, request.signal);
  }

  const mimeType = detectImageMimeType(image) ?? "image/png";
  return { base64: image, mimeType, ext: imageExtensionFromMimeType(mimeType) };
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

export function isStabilityV1Base(baseUrl: string): boolean {
  try {
    const parts = new URL(baseUrl).pathname.split("/").filter(Boolean);
    return parts.includes("v1") && !parts.includes("v2beta");
  } catch {
    return /\/v1(?:\/|$)/i.test(baseUrl) && !/\/v2beta(?:\/|$)/i.test(baseUrl);
  }
}

function normalizeStabilitySd3Model(model?: string): string {
  const raw = model?.trim() || "sd3.5-large";
  const lower = raw.toLowerCase();
  if (lower === "sd3-large") return "sd3.5-large";
  if (lower === "sd3-large-turbo") return "sd3.5-large-turbo";
  if (lower === "sd3-medium") return "sd3.5-medium";
  return raw;
}

function resolveStabilityV2Endpoint(baseUrl: string, request: ImageGenRequest): { url: string; model: string | null } {
  const hasReference = Boolean(request.referenceImage || request.referenceImages?.length);
  const model = request.model?.trim().toLowerCase() ?? "";

  if (!hasReference && (model === "stable-image-ultra" || model === "ultra")) {
    return { url: buildStabilityUrl(baseUrl, "v2beta/stable-image/generate/ultra"), model: null };
  }

  if (!hasReference && (model === "stable-image-core" || model === "core")) {
    return { url: buildStabilityUrl(baseUrl, "v2beta/stable-image/generate/core"), model: null };
  }

  return {
    url: buildStabilityUrl(baseUrl, "v2beta/stable-image/generate/sd3"),
    model: normalizeStabilitySd3Model(request.model),
  };
}

function stabilityAspectRatio(width?: number, height?: number): string | null {
  if (!width || !height) return null;
  const ratio = width / height;
  const candidates = [
    ["21:9", 21 / 9],
    ["16:9", 16 / 9],
    ["3:2", 3 / 2],
    ["5:4", 5 / 4],
    ["1:1", 1],
    ["4:5", 4 / 5],
    ["2:3", 2 / 3],
    ["9:16", 9 / 16],
    ["9:21", 9 / 21],
  ] as const;
  return candidates.reduce((best, candidate) =>
    Math.abs(candidate[1] - ratio) < Math.abs(best[1] - ratio) ? candidate : best,
  )[0];
}

function normalizeStabilityV1Engine(model?: string): string {
  const raw = model?.trim() ?? "";
  const lower = raw.toLowerCase();
  if (!raw || lower.startsWith("sd3") || lower.startsWith("stable-image") || lower.includes("/")) {
    return "stable-diffusion-xl-1024-v1-0";
  }
  return raw;
}

async function generateStability(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  if (isStabilityV1Base(baseUrl)) {
    return generateStabilityV1(baseUrl, apiKey, request);
  }

  const endpoint = resolveStabilityV2Endpoint(baseUrl, request);
  const formData = new FormData();
  formData.append("prompt", request.prompt);
  if (request.negativePrompt) formData.append("negative_prompt", request.negativePrompt);
  if (endpoint.model) formData.append("model", endpoint.model);
  const hasReference = Boolean(request.referenceImage || request.referenceImages?.length);
  const aspectRatio = stabilityAspectRatio(request.width, request.height);
  if (aspectRatio && !hasReference) formData.append("aspect_ratio", aspectRatio);
  const reference = request.referenceImage || request.referenceImages?.[0];
  if (reference) {
    // A reference arrives as a data URL (packages send `data:image/png;base64,…`) or as bare base64. Decoding the
    // whole data URL as base64 turned its `data:…;base64,` header into garbage bytes, so Stability got a broken
    // picture instead of the reference.
    const decoded = decodeReferenceImage(reference);
    formData.append(
      "image",
      new Blob([Buffer.from(decoded.base64, "base64")], { type: decoded.mimeType }),
      `reference.${decoded.ext}`,
    );
    formData.append("strength", "0.5");
    formData.append("mode", "image-to-image");
  }
  formData.append("output_format", "png");
  applyImageCustomFormParameters(request, formData);

  const resp = await imageFetch(
    endpoint.url,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "image/*",
      },
      body: formData,
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    throw new Error(`Stability image generation failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const arrayBuffer = await resp.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString("base64");

  return { base64, mimeType: "image/png", ext: "png" };
}

async function generateStabilityV1(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  const engine = normalizeStabilityV1Engine(request.model);
  const url = buildStabilityUrl(baseUrl, `v1/generation/${engine}/text-to-image`);
  const textPrompts: Array<{ text: string; weight: number }> = [{ text: request.prompt, weight: 1 }];
  if (request.negativePrompt) textPrompts.push({ text: request.negativePrompt, weight: -1 });

  const body = {
    text_prompts: textPrompts,
    cfg_scale: 7,
    height: request.height ?? 1024,
    width: request.width ?? 1024,
    samples: 1,
    steps: 30,
  };

  const resp = await imageFetch(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      body: JSON.stringify(withImageCustomParameters(request, body)),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    throw new Error(`Stability image generation failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const data = (await resp.json()) as { artifacts?: Array<{ base64?: string }> };
  const base64 = data.artifacts?.find((artifact) => artifact.base64)?.base64;
  if (!base64) throw new Error("No image data in Stability response");

  return { base64, mimeType: "image/png", ext: "png" };
}

async function generateTogetherAI(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  const url = openAIImagesUrl(baseUrl, "generations");
  const body: Record<string, unknown> = {
    prompt: request.prompt,
    model: request.model || "black-forest-labs/FLUX.1-schnell-Free",
    n: 1,
    width: request.width ?? 1024,
    height: request.height ?? 1024,
    response_format: "b64_json",
  };
  if (request.negativePrompt) body.negative_prompt = request.negativePrompt;

  const resp = await imageFetch(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(withImageCustomParameters(request, body)),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    throw new Error(`Together AI image generation failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const data = (await resp.json()) as { data: Array<{ b64_json: string }> };
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) throw new Error("No image data in Together AI response");

  return imageResultFromBase64Field(b64);
}

export function buildArliImageUrl(baseUrl: string, endpoint: "txt2img" | "img2img"): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  try {
    const parsed = new URL(trimmed);
    const path = parsed.pathname.replace(/\/+$/, "");
    if (/\/(?:txt2img|img2img)$/i.test(path)) {
      parsed.pathname = path.replace(/\/(?:txt2img|img2img)$/i, `/${endpoint}`);
    } else if (path === "" || path === "/") {
      parsed.pathname = `/v1/${endpoint}`;
    } else {
      parsed.pathname = `${path}/${endpoint}`;
    }
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return `${trimmed}/${endpoint}`;
  }
}

export function buildArliImageRequest(request: ImageGenRequest): Record<string, unknown> {
  const model = request.model?.trim();
  if (!model) throw new Error("Arli.ai image generation requires a model");

  const defaults = resolveAutomatic1111Defaults(request);
  const body: Record<string, unknown> = {
    sd_model_checkpoint: model,
    prompt: mergePromptPrefix(defaults.promptPrefix, request.prompt),
    negative_prompt: mergeNegativePrompt(defaults.negativePromptPrefix, request.negativePrompt),
    width: request.width ?? 512,
    height: request.height ?? 768,
    steps: defaults.steps,
    sampler_name: defaults.sampler || DEFAULT_AUTOMATIC1111_DEFAULTS.sampler,
    cfg_scale: defaults.cfgScale,
    seed: resolveSeed(request.imageDefaults),
    batch_size: 1,
    stream: false,
  };
  if (defaults.clipSkip) body.clip_skip = defaults.clipSkip;

  const reference = request.referenceImage ?? request.referenceImages?.[0];
  if (reference) {
    body.init_images = [decodeReferenceImage(reference).base64];
    body.denoising_strength = defaults.denoisingStrength;
  }
  return body;
}

async function generateArli(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  if (!apiKey.trim()) throw new Error("Arli.ai image generation requires an API key");
  const body = withImageCustomParameters(request, buildArliImageRequest(request));
  const useImg2Img = Array.isArray(body.init_images);
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/arli] final request payload:\n%s",
    imagePayloadForLog(body),
  );
  const resp = await imageFetch(
    buildArliImageUrl(baseUrl, useImg2Img ? "img2img" : "txt2img"),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    throw new Error(`Arli.ai image generation failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const data = (await resp.json()) as { images?: string[] };
  const image = data.images?.[0];
  if (!image) throw new Error("No image data in Arli.ai response");
  if (image.trim().startsWith("data:")) return decodeImageDataUrl(image);
  const base64 = normalizeBase64ImagePayload(image, "Arli.ai image response");
  const mimeType = detectImageMimeType(base64) ?? "image/png";
  return { base64, mimeType, ext: imageExtensionFromMimeType(mimeType) };
}

const NOVELAI_V4_PROMPT_HINT =
  "NovelAI V4/V4.5 prompts support roughly 512 T5 tokens and reject most Unicode prompt characters; try a shorter ASCII prompt without emoji or non-Latin text.";
const NOVELAI_V5_PROMPT_HINT =
  "NovelAI V5 prompts support up to 1471 tokens (Full) or 703 tokens (Curated) and accept Unicode text including Japanese and Chinese; try a shorter prompt.";
const NOVELAI_SIZE_MULTIPLE = 64;
const NOVELAI_MIN_DIMENSION = 64;
const NOVELAI_MAX_DIMENSION = 2048;
const NOVELAI_MAX_PIXELS = 1024 * 1024;
const NOVELAI_REFERENCE_MAX_INPUT_PIXELS = 32_000_000;
const NOVELAI_DIRECTOR_REFERENCE_SIZES = [
  { width: 1024, height: 1536 },
  { width: 1536, height: 1024 },
  { width: 1472, height: 1472 },
] as const;
/**
 * V5's reference buckets, as NovelAI's own client lists them: about one megapixel each, for every height from 1024 to
 * 4096 px in 64 px steps with the widest 64 px multiple under 1024×1024 pixels, and the same turned on its side.
 */
const NOVELAI_V5_REFERENCE_BUCKETS = Array.from({ length: 49 }, (_, index) => 1024 + index * 64).flatMap((height) => {
  const width = Math.floor((1024 * 1024) / height / NOVELAI_SIZE_MULTIPLE) * NOVELAI_SIZE_MULTIPLE;
  return width === height
    ? [{ width, height }]
    : [
        { width, height },
        { width: height, height: width },
      ];
});
const NOVELAI_REFERENCE_CACHE_HMAC_KEY = randomBytes(32);

function clampNovelAiDimension(value: number): number {
  const rounded = Math.round(value / NOVELAI_SIZE_MULTIPLE) * NOVELAI_SIZE_MULTIPLE;
  return Math.max(NOVELAI_MIN_DIMENSION, Math.min(NOVELAI_MAX_DIMENSION, rounded));
}

export function clampNovelAiCanvasSize(rawWidth: number, rawHeight: number): { width: number; height: number } {
  const safeWidth = Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : NOVELAI_MIN_DIMENSION;
  const safeHeight = Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : NOVELAI_MIN_DIMENSION;
  // Apply one shared scale factor before rounding to 64 px multiples so oversized non-square
  // sources keep their aspect ratio instead of collapsing to a square.
  const scale = Math.min(
    NOVELAI_MAX_DIMENSION / safeWidth,
    NOVELAI_MAX_DIMENSION / safeHeight,
    Math.sqrt(NOVELAI_MAX_PIXELS / (safeWidth * safeHeight)),
    1,
  );
  if (scale < 1) {
    const width = Math.max(
      NOVELAI_MIN_DIMENSION,
      Math.min(NOVELAI_MAX_DIMENSION, Math.floor((safeWidth * scale) / NOVELAI_SIZE_MULTIPLE) * NOVELAI_SIZE_MULTIPLE),
    );
    const height = Math.max(
      NOVELAI_MIN_DIMENSION,
      Math.min(NOVELAI_MAX_DIMENSION, Math.floor((safeHeight * scale) / NOVELAI_SIZE_MULTIPLE) * NOVELAI_SIZE_MULTIPLE),
    );
    return { width, height };
  }

  const width = clampNovelAiDimension(safeWidth);
  const height = clampNovelAiDimension(safeHeight);
  if (width * height <= NOVELAI_MAX_PIXELS) return { width, height };

  return {
    width: Math.max(NOVELAI_MIN_DIMENSION, Math.floor(safeWidth / NOVELAI_SIZE_MULTIPLE) * NOVELAI_SIZE_MULTIPLE),
    height: Math.max(NOVELAI_MIN_DIMENSION, Math.floor(safeHeight / NOVELAI_SIZE_MULTIPLE) * NOVELAI_SIZE_MULTIPLE),
  };
}

export function detectNovelAiSubjectCount(prompt: string): number | null {
  const [baseFragment = ""] = prompt.split("|", 1);
  const subjectTokens = baseFragment.matchAll(/\b(\d+)\s*(?:girls?|boys?|others?)\b/gi);
  let tokenCount = 0;
  for (const match of subjectTokens) tokenCount += Number.parseInt(match[1] ?? "0", 10);
  if (tokenCount > 0) return tokenCount;

  const pipeSegments = prompt
    .split("|")
    .map((segment) => segment.trim())
    .filter(Boolean);
  return pipeSegments.length > 1 ? pipeSegments.length - 1 : null;
}

export function resolveNovelAiSize(
  request: ImageGenRequest,
  prompt = request.prompt,
  defaults: NovelAiDefaults = resolveNovelAiDefaults(request),
): { width: number; height: number } {
  // A caller that chose the size on purpose (Professor Mari's --width/--height) keeps it.
  if (defaults.dynamicResolutionBySubjectCount && !request.keepRequestedSize) {
    const subjectCount = detectNovelAiSubjectCount(prompt);
    if (subjectCount === 1) return { width: 832, height: 1216 };
    if (subjectCount === 2) return { width: 1024, height: 1024 };
    if (subjectCount !== null && subjectCount >= 3) return { width: 1216, height: 832 };
  }

  return clampNovelAiCanvasSize(request.width ?? 832, request.height ?? 1216);
}

/** Resolve the native NovelAI request size from scene content only, excluding the connection Prompt Prefix. */
export function resolveNovelAiRequestSize(
  request: ImageGenRequest,
  defaults: NovelAiDefaults = resolveNovelAiDefaults(request),
): { width: number; height: number } {
  const model = request.model || "nai-diffusion-4-5-full";
  const scenePrompt = isNovelAiV4Model(model)
    ? sanitizeNovelAiV4Prompt(request.prompt, isNovelAiV5Model(model))
    : request.prompt;
  return resolveNovelAiSize(request, scenePrompt, defaults);
}

export function resolveNovelAiStyleReferenceSecondaryStrength(fidelity: number): number {
  return 1 - Math.max(0, Math.min(1, fidelity));
}

export function resolveNovelAiInpaintingModel(model: string): string {
  const trimmed = model.trim() || "nai-diffusion-4-5-full";
  if (/-inpainting$/i.test(trimmed)) return trimmed;
  if (/^nai-diffusion-4-curated-preview$/i.test(trimmed)) return "nai-diffusion-4-curated-inpainting";
  return `${trimmed}-inpainting`;
}

function isNovelAiV4Model(model: string): boolean {
  return /^nai-diffusion-(?:4(?:-(?:curated-preview|curated|full))?|4-5(?:-(?:curated|full))?|5(?:-(?:curated|full(?:-medium)?))?)(?:-inpainting)?$/i.test(
    model.trim(),
  );
}

function isNovelAiV5Model(model: string): boolean {
  return /^nai-diffusion-5(?:-(?:curated|full(?:-medium)?))?(?:-inpainting)?$/i.test(model.trim());
}

/**
 * NovelAI V5 draws real alpha when the prompt carries its transparency tags. A request that asks for a see-through
 * picture gets those tags (unless they are already there), and the negative prompt loses any term that would
 * cancel them, such as "fake transparency". Other models and opaque requests are left as they are.
 */
export function withNovelAiTransparencyTags(
  prompt: string,
  negativePrompt: string,
  model: string,
  transparentBackground: boolean | undefined,
): { prompt: string; negativePrompt: string } {
  if (!transparentBackground || !isNovelAiV5Model(model)) return { prompt, negativePrompt };
  const missing = NOVELAI_TRANSPARENCY_TAGS.split(",")
    .map((tag) => tag.trim())
    .filter((tag) => !prompt.toLowerCase().includes(tag.toLowerCase()));
  const tagged = missing.length ? [prompt.trimEnd(), missing.join(", ")].filter(Boolean).join(", ") : prompt;
  const cleanedNegative = negativePrompt
    .split(",")
    .filter((term) => !/transparen|\balpha\b/i.test(term))
    .join(",")
    .replace(/^\s+/, "");
  return { prompt: tagged, negativePrompt: cleanedNegative };
}

/** NovelAI's "background dataset" tag, which works on V4.5 and later and must open the base prompt. */
export const NOVELAI_BACKGROUND_DATASET_TAG = "background dataset";

/** Start a background picture with NovelAI's dataset tag when the model's "Background dataset" option is on. */
export function withNovelAiBackgroundDataset(
  prompt: string,
  model: string,
  sceneBackground: boolean | undefined,
  enabled: boolean,
): string {
  if (
    !sceneBackground ||
    !enabled ||
    !/^nai-diffusion-(?:4-5|5)(?:-(?:curated|full(?:-medium)?))?(?:-inpainting)?$/i.test(model.trim())
  ) {
    return prompt;
  }
  const rest = prompt.trimStart();
  if (rest.toLowerCase().startsWith(NOVELAI_BACKGROUND_DATASET_TAG)) return prompt;
  return rest ? `${NOVELAI_BACKGROUND_DATASET_TAG}, ${rest}` : NOVELAI_BACKGROUND_DATASET_TAG;
}

/** Precise Reference ships on V4.5 and V5. */
function isNovelAiPreciseReferenceModel(model: string): boolean {
  return /^nai-diffusion-(?:4-5|5)(?:-(?:curated|full(?:-medium)?))?(?:-inpainting)?$/i.test(model.trim());
}

/** The connection's style picture, when this model takes one and the reference budget leaves it room. */
function novelAiStylePicture(model: string, defaults: NovelAiDefaults): string | null {
  return isNovelAiPreciseReferenceModel(model) && defaults.referenceBudget !== 0 ? defaults.styleReferenceImage : null;
}

/** Normalize the edit source canvas and optional 8x8 binary infill mask to matching PNG dimensions. */
export async function prepareNovelAiEditInputs(
  sourceImage: string,
  maskImage?: string,
): Promise<{ width: number; height: number; imageBase64: string; maskBase64?: string }> {
  return prepareImageEditInputs(sourceImage, maskImage, "novelai");
}

/** Share decoding, safety limits and binary masks; preserve each backend's canvas and mask granularity. */
async function prepareImageEditInputs(
  sourceImage: string,
  maskImage: string | undefined,
  backend: "novelai" | "automatic1111" | "drawthings",
): Promise<{ width: number; height: number; imageBase64: string; maskBase64?: string }> {
  let sourceBuffer: Buffer;
  try {
    sourceBuffer = Buffer.from(decodeReferenceImage(sourceImage).base64, "base64");
  } catch (err) {
    const detail = err instanceof Error ? ` ${err.message}` : "";
    throw new NovelAiEditInputError(`Edit source image could not be decoded.${detail}`);
  }

  const sharpFn = await getSharp();
  if (!sharpFn) {
    throw new Error(
      "Image editing requires server image preprocessing, but the optional sharp dependency is unavailable.",
    );
  }

  let metadata: { width?: number; height?: number };
  try {
    metadata = await sharpFn(sourceBuffer, { limitInputPixels: NOVELAI_REFERENCE_MAX_INPUT_PIXELS }).metadata();
  } catch (err) {
    const detail = err instanceof Error ? ` ${err.message}` : "";
    throw new NovelAiEditInputError(`Edit source image could not be read.${detail}`);
  }
  if (!metadata.width || !metadata.height) {
    throw new NovelAiEditInputError("Edit source image dimensions could not be read.");
  }

  const canvasStep = backend === "drawthings" ? 64 : 8;
  const canvasMin = backend === "drawthings" ? 128 : 64;
  const canvasMax = backend === "drawthings" ? 8192 : Infinity;
  const canvasScale = Math.min(1, canvasMax / Math.max(metadata.width, metadata.height));
  const size =
    backend === "novelai"
      ? clampNovelAiCanvasSize(metadata.width, metadata.height)
      : {
          width: Math.min(
            canvasMax,
            Math.max(canvasMin, Math.round((metadata.width * canvasScale) / canvasStep) * canvasStep),
          ),
          height: Math.min(
            canvasMax,
            Math.max(canvasMin, Math.round((metadata.height * canvasScale) / canvasStep) * canvasStep),
          ),
        };
  let preparedSource: Buffer;
  try {
    preparedSource = await sharpFn(sourceBuffer, {
      limitInputPixels: NOVELAI_REFERENCE_MAX_INPUT_PIXELS,
    })
      .resize(size.width, size.height, { fit: "fill" })
      .png()
      .toBuffer();
  } catch (err) {
    const detail = err instanceof Error ? ` ${err.message}` : "";
    throw new NovelAiEditInputError(`Source image could not be processed.${detail}`);
  }

  if (maskImage === undefined) {
    return {
      width: size.width,
      height: size.height,
      imageBase64: preparedSource.toString("base64"),
    };
  }

  let maskBuffer: Buffer;
  try {
    maskBuffer = Buffer.from(decodeReferenceImage(maskImage).base64, "base64");
  } catch (err) {
    const detail = err instanceof Error ? ` ${err.message}` : "";
    throw new NovelAiEditInputError(`Inpainting mask could not be decoded.${detail}`);
  }

  const blockSize = backend === "novelai" ? 8 : 1;
  const gridW = Math.max(1, Math.floor(size.width / blockSize));
  const gridH = Math.max(1, Math.floor(size.height / blockSize));
  let fullMask: { data: Buffer; info: { channels: number } };
  try {
    fullMask = await sharpFn(maskBuffer, { limitInputPixels: NOVELAI_REFERENCE_MAX_INPUT_PIXELS })
      .resize(size.width, size.height, { fit: "fill" })
      .flatten({ background: { r: 0, g: 0, b: 0 } })
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
  } catch (err) {
    const detail = err instanceof Error ? ` ${err.message}` : "";
    throw new NovelAiEditInputError(`Inpainting mask could not be processed.${detail}`);
  }

  const channels = Math.max(1, fullMask.info.channels || 1);
  const pixelCount = gridW * gridH;
  const binary = Buffer.alloc(pixelCount);
  let hasWhitePixel = false;
  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      let paintedBlock = false;
      const baseY = gy * blockSize;
      const baseX = gx * blockSize;
      for (let dy = 0; dy < blockSize && !paintedBlock; dy++) {
        const rowOffset = (baseY + dy) * size.width;
        for (let dx = 0; dx < blockSize; dx++) {
          const luma = fullMask.data[(rowOffset + baseX + dx) * channels] ?? 0;
          if (luma > 155) {
            paintedBlock = true;
            break;
          }
        }
      }
      const blockIndex = gy * gridW + gx;
      if (paintedBlock) {
        binary[blockIndex] = 255;
        hasWhitePixel = true;
      } else {
        binary[blockIndex] = 0;
      }
    }
  }
  if (!hasWhitePixel) {
    throw new NovelAiEditInputError("Inpainting mask is empty. Paint over an area of the image to edit.");
  }

  const preparedMask: Buffer = await sharpFn(binary, {
    raw: { width: gridW, height: gridH, channels: 1 },
  })
    .resize(size.width, size.height, { fit: "fill", kernel: "nearest" })
    .png()
    .toBuffer();

  return {
    width: size.width,
    height: size.height,
    imageBase64: preparedSource.toString("base64"),
    maskBase64: preparedMask.toString("base64"),
  };
}

type NovelAiReference = { image: string; role?: NovelAiReferenceRole };

/** The request's pictures in send order, each with its role (`referenceRoles`, index-aligned with `referenceImages`). */
function collectNovelAiReferences(request: ImageGenRequest): NovelAiReference[] {
  const entries: Array<{ image: unknown; role?: NovelAiReferenceRole | null }> = [
    { image: request.referenceImage },
    ...(request.referenceImages ?? []).map((image, index) => ({ image, role: request.referenceRoles?.[index] })),
  ];
  return entries
    .filter(
      (entry): entry is { image: string; role?: NovelAiReferenceRole | null } =>
        typeof entry.image === "string" && entry.image.trim().length > 0,
    )
    .filter((entry, index, all) => all.findIndex((other) => other.image === entry.image) === index)
    .slice(0, 16)
    .map((entry, index) => {
      try {
        return { image: decodeReferenceImage(entry.image).base64, ...(entry.role ? { role: entry.role } : {}) };
      } catch (err) {
        const detail = err instanceof Error ? ` ${err.message}` : "";
        throw new Error(
          `NovelAI reference image ${index + 1} could not be read as valid image data. Upload a PNG, JPEG, WebP, or valid image data URL.${detail}`,
        );
      }
    });
}

function collectNovelAiReferenceImages(request: ImageGenRequest): string[] {
  return collectNovelAiReferences(request).map((reference) => reference.image);
}

/**
 * The V5 Precise Reference caption for one character picture. NovelAI's names flip between the types: Character &
 * Style is `character&style` with "Prefer same outfit" on and `…_anyoutfit` off, while Character is
 * `character_mainoutfit` on and plain `character` off. Outfit (`costume`) has no outfit box. A picture without a
 * role gets Character & Style, outfit on; `preferReferenceOutfit: false` turns the box off for every picture. With
 * the box off, a picture without a role is a likeness the prompt dresses (the avatar route's outfits, agent
 * packages' characters), so it follows the connection's type as an identity picture does (Agents #2719).
 */
export function resolveNovelAiReferenceCaption(
  role: NovelAiReferenceRole | undefined,
  referenceType: NovelAiReferenceType,
  preferReferenceOutfit?: boolean,
): string {
  if (role === "outfit-only") return "costume";
  if (!role && preferReferenceOutfit !== false) return "character&style";
  const outfitOn = role === "outfit" && preferReferenceOutfit !== false;
  if (referenceType === "character") return outfitOn ? "character_mainoutfit" : "character";
  return outfitOn ? "character&style" : "character&style_anyoutfit";
}

function selectNovelAiDirectorReferenceSize(width: number, height: number): { width: number; height: number } {
  const ratio = width / height;
  return NOVELAI_DIRECTOR_REFERENCE_SIZES.reduce((best, candidate) => {
    const bestDistance = Math.abs(best.width / best.height - ratio);
    const candidateDistance = Math.abs(candidate.width / candidate.height - ratio);
    return candidateDistance < bestDistance ? candidate : best;
  }, NOVELAI_DIRECTOR_REFERENCE_SIZES[0]);
}

/** The V5 bucket nearest the picture's aspect ratio, compared as NovelAI's client does (by log ratio). */
function selectNovelAiV5ReferenceBucket(width: number, height: number): { width: number; height: number } {
  const ratio = Math.log(width / height);
  return NOVELAI_V5_REFERENCE_BUCKETS.reduce((best, candidate) =>
    Math.abs(ratio - Math.log(candidate.width / candidate.height)) <
    Math.abs(ratio - Math.log(best.width / best.height))
      ? candidate
      : best,
  );
}

/**
 * Fit each reference to what the model reads: V4.5 lays it on black at one of its three sizes; V5 fills its nearest
 * bucket, cropping the overflow from the centre and keeping any transparency, as NovelAI's client does.
 */
async function prepareNovelAiDirectorReferenceImages(referenceImages: string[], v5 = false): Promise<string[]> {
  if (referenceImages.length === 0) return [];

  const sharpFn = await getSharp();
  if (!sharpFn) {
    throw withoutSharpError(
      "Sending pictures to NovelAI as references",
      "NovelAI precise reference images require server image preprocessing, but the optional sharp dependency is unavailable.",
    );
  }

  return Promise.all(
    referenceImages.map(async (reference, index) => {
      try {
        const buffer = Buffer.from(reference, "base64");
        const metadata = await sharpFn(buffer, { limitInputPixels: NOVELAI_REFERENCE_MAX_INPUT_PIXELS }).metadata();
        if (!metadata.width || !metadata.height) {
          throw new Error("image dimensions could not be read");
        }
        const size = v5
          ? selectNovelAiV5ReferenceBucket(metadata.width, metadata.height)
          : selectNovelAiDirectorReferenceSize(metadata.width, metadata.height);
        const resized = await sharpFn(buffer, { limitInputPixels: NOVELAI_REFERENCE_MAX_INPUT_PIXELS })
          .flatten(v5 ? false : { background: "#000000" })
          .resize(
            size.width,
            size.height,
            v5 ? { fit: "cover", position: "centre" } : { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 1 } },
          )
          .png()
          .toBuffer();
        return resized.toString("base64");
      } catch (err) {
        const detail = err instanceof Error ? ` ${err.message}` : "";
        throw new Error(`NovelAI reference image ${index + 1} could not be prepared for precise reference.${detail}`);
      }
    }),
  );
}

function novelAiReferenceCacheKey(referenceBase64: string): string {
  return createHmac("sha256", NOVELAI_REFERENCE_CACHE_HMAC_KEY).update(referenceBase64).digest("hex");
}

function buildNovelAiReferenceFormData(body: Record<string, unknown>, directorReferenceImages: string[]): FormData {
  const multipartBody = structuredClone(body) as Record<string, unknown>;
  const parameters =
    multipartBody.parameters && typeof multipartBody.parameters === "object" && !Array.isArray(multipartBody.parameters)
      ? (multipartBody.parameters as Record<string, unknown>)
      : {};

  parameters.director_reference_images_cached = directorReferenceImages.map((reference, index) => {
    const partName = `director_ref_${index}`;
    return {
      cache_secret_key: novelAiReferenceCacheKey(reference),
      data: partName,
    };
  });
  delete parameters.director_reference_images;

  const formData = new FormData();
  for (let index = 0; index < directorReferenceImages.length; index++) {
    formData.append(
      `director_ref_${index}`,
      new Blob([Buffer.from(directorReferenceImages[index]!, "base64")], { type: "image/png" }),
    );
  }
  formData.append("request", new Blob([JSON.stringify(multipartBody)], { type: "application/json" }));
  return formData;
}

function cloneNovelAiRequestForMetadata(body: Record<string, unknown>): Record<string, unknown> {
  const metadataBody = structuredClone(body) as Record<string, unknown>;
  const parameters =
    metadataBody.parameters && typeof metadataBody.parameters === "object" && !Array.isArray(metadataBody.parameters)
      ? (metadataBody.parameters as Record<string, unknown>)
      : null;
  if (parameters) {
    if (Array.isArray(parameters.director_reference_images)) {
      parameters.director_reference_images = parameters.director_reference_images.map(() => "[omitted]");
    }
    if (Array.isArray(parameters.reference_image_multiple)) {
      parameters.reference_image_multiple = parameters.reference_image_multiple.map(() => "[omitted]");
    }
    if (typeof parameters.image === "string") {
      parameters.image = "[omitted]";
    }
    if (typeof parameters.mask === "string") {
      parameters.mask = "[omitted]";
    }
  }
  return metadataBody;
}

/** Inspector text follows the final provider payload, including native character captions. */
export function getNovelAiDisplayPrompt(body: Record<string, unknown>): string {
  const parameters = isRecord(body.parameters) ? body.parameters : {};
  const v4Prompt = isRecord(parameters.v4_prompt) ? parameters.v4_prompt : {};
  const caption = isRecord(v4Prompt.caption) ? v4Prompt.caption : {};
  const base = typeof caption.base_caption === "string" ? caption.base_caption : body.input;
  const characters = Array.isArray(caption.char_captions) ? caption.char_captions : [];
  return [
    typeof base === "string" ? base : "",
    ...characters.flatMap((entry) =>
      isRecord(entry) && typeof entry.char_caption === "string" ? [entry.char_caption] : [],
    ),
  ]
    .filter((part) => part.trim())
    .join(" | ");
}

/** A whitespace run holding a line break becomes one "\n"; `\s*\n\s*` backtracked quadratically on long runs. */
function sanitizeNovelAiV4Prompt(value: string, allowUnicode = false): string {
  return value
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .normalize(allowUnicode ? "NFC" : "NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, allowUnicode ? "$&" : " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s+/g, (run) => (run.includes("\n") ? "\n" : run))
    .trim();
}

function prepareNovelAiPrompt(value: string, fieldName: string, model: string): string {
  if (!isNovelAiV4Model(model)) return value;

  const sanitized = sanitizeNovelAiV4Prompt(value, isNovelAiV5Model(model));
  if (value.trim() && !sanitized) {
    throw new Error(
      `NovelAI ${fieldName} contains only unsupported ${isNovelAiV5Model(model) ? "V5" : "V4/V4.5"} prompt characters. ${isNovelAiV5Model(model) ? NOVELAI_V5_PROMPT_HINT : NOVELAI_V4_PROMPT_HINT}`,
    );
  }
  return sanitized;
}

type PreparedNovelAiCharacterPrompt = {
  prompt: string;
  negativePrompt: string;
  center: { x: number; y: number };
  hasPosition: boolean;
};

function clampNovelAiCharacterCoordinate(value: unknown, fallback: number): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(1, Math.max(0, numeric));
}

function defaultNovelAiCharacterCenter(index: number, total: number): { x: number; y: number } {
  if (total <= 1) return { x: 0.5, y: 0.5 };
  if (total <= 3) return { x: (index + 1) / (total + 1), y: 0.5 };

  const columns = 3;
  const rows = Math.ceil(total / columns);
  const row = Math.floor(index / columns);
  const rowStart = row * columns;
  const rowCount = Math.min(columns, total - rowStart);
  const column = index - rowStart;
  return {
    x: (column + 1) / (rowCount + 1),
    y: (row + 1) / (rows + 1),
  };
}

function prepareNovelAiCharacterPrompts(
  prompts: SceneIllustrationCharacterPrompt[] | undefined,
  model: string,
): PreparedNovelAiCharacterPrompt[] {
  const candidates = (prompts ?? [])
    .filter((entry) => entry && typeof entry.prompt === "string" && entry.prompt.trim().length > 0)
    .slice(0, resolveNovelAiCharacterPromptLimit(model));

  return candidates
    .map((entry, index) => {
      const fallbackCenter = defaultNovelAiCharacterCenter(index, candidates.length);
      const prompt = prepareNovelAiPrompt(entry.prompt, `character prompt ${index + 1}`, model);
      if (!prompt) return null;
      return {
        prompt,
        negativePrompt: prepareNovelAiPrompt(
          typeof entry.negativePrompt === "string" ? entry.negativePrompt : "",
          `character negative prompt ${index + 1}`,
          model,
        ),
        center: {
          x: clampNovelAiCharacterCoordinate(entry.position?.x, fallbackCenter.x),
          y: clampNovelAiCharacterCoordinate(entry.position?.y, fallbackCenter.y),
        },
        hasPosition: Number.isFinite(entry.position?.x) && Number.isFinite(entry.position?.y),
      };
    })
    .filter((entry): entry is PreparedNovelAiCharacterPrompt => Boolean(entry));
}

export function buildNovelAiV4CharacterPromptPayload(
  prompts: SceneIllustrationCharacterPrompt[] | undefined,
  model: string,
): {
  captions: Array<{ char_caption: string; centers: Array<{ x: number; y: number }> }>;
  negativeCaptions: Array<{ char_caption: string; centers: Array<{ x: number; y: number }> }>;
  useCoords: boolean;
} {
  if (!isNovelAiV4Model(model)) return { captions: [], negativeCaptions: [], useCoords: false };
  const prepared = prepareNovelAiCharacterPrompts(prompts, model);
  return {
    captions: prepared.map((entry) => ({ char_caption: entry.prompt, centers: [entry.center] })),
    negativeCaptions: prepared.map((entry) => ({
      char_caption: entry.negativePrompt,
      centers: [entry.center],
    })),
    // Without a writer position NovelAI places the characters itself; V4/4.5 snap to a 5x5 grid anyway (#10018).
    useCoords: prepared.some((entry) => entry.hasPosition),
  };
}

export const PROVIDER_BUSY_RETRY_DELAYS_MS = [2_000, 4_000] as const;

/**
 * NovelAI answers 429 while another generation on the account is still running
 * ("Concurrent generation is locked"), including ones started outside Marinara.
 * Wait and retry a couple of times instead of failing the image; the caller
 * still holds its provider lane, so nothing else in Marinara jumps ahead.
 */
export async function retryOnProviderBusy(
  send: () => Promise<Response>,
  signal?: AbortSignal,
  delaysMs: readonly number[] = PROVIDER_BUSY_RETRY_DELAYS_MS,
): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    const resp = await send();
    if (resp.status !== 429 || attempt >= delaysMs.length || signal?.aborted) return resp;
    const delayMs = delaysMs[attempt] ?? 0;
    await resp.body?.cancel().catch(() => undefined);
    logger.warn("[image] Provider is busy (429); retrying in %dms", delayMs);
    // Re-checks the signal first: an abort while the body was cancelled must not wait.
    await sleepWithAbort(delayMs, signal);
  }
}

async function generateNovelAI(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  // Only use the native NovelAI API format when hitting the actual NovelAI domain.
  // Proxies (linkapi.ai, etc.) expose OpenAI-compatible chat completions that return
  // image URLs in markdown format (![image](url)).
  const nativeUrl = new URL(baseUrl);
  const isNativeNovelAI = isNativeNovelAiHost(nativeUrl.hostname);
  if (!isNativeNovelAI) {
    if (request.editMode) throw new NovelAiEditInputError(NOVELAI_EDIT_NATIVE_ONLY_MESSAGE);
    return generateViaChatCompletions(baseUrl, apiKey, request);
  }

  if (nativeUrl.protocol !== "https:") {
    throw new Error("Native NovelAI image connections require HTTPS.");
  }
  const url = `${baseUrl.replace(/\/+$/, "")}/ai/generate-image`;
  const baseModel = request.model || NOVELAI_DEFAULT_MODEL;
  const editMode = request.editMode;
  const requestModel = editMode === "infill" ? resolveNovelAiInpaintingModel(baseModel) : baseModel;
  const isV4 = isNovelAiV4Model(baseModel);
  const isV5 = isNovelAiV5Model(baseModel);
  const settings = resolveNovelAiDefaults(request);
  // NovelAI fixes these settings for Medium effort and takes no Undesired Content of one's own with it.
  const isMediumEffort = /^nai-diffusion-5-full-medium(?:-inpainting)?$/i.test(baseModel.trim());
  const { sampler, noiseSchedule, promptGuidanceRescale, undesiredContentPreset } = DEFAULT_NOVELAI_DEFAULTS;
  const defaults = isMediumEffort
    ? { ...settings, steps: null, sampler, noiseSchedule, promptGuidanceRescale, undesiredContentPreset }
    : settings;
  const transparency = withNovelAiTransparencyTags(
    withNovelAiBackgroundDataset(
      mergePromptPrefix(defaults.promptPrefix, request.prompt),
      baseModel,
      request.sceneBackground,
      defaults.backgroundDataset,
    ),
    isMediumEffort ? "" : mergeNegativePrompt(defaults.negativePromptPrefix, request.negativePrompt),
    baseModel,
    request.transparentBackground,
  );
  const prompt = prepareNovelAiPrompt(transparency.prompt, "prompt", baseModel);
  const negativePrompt = prepareNovelAiPrompt(transparency.negativePrompt, "negative prompt", baseModel);
  const explicitSeedOverride = readValidSeedNumber(request.seedOverride);
  const seed = explicitSeedOverride ?? resolveSeed(request.imageDefaults);

  let editInputs: Awaited<ReturnType<typeof prepareNovelAiEditInputs>> | null = null;
  let styleReferenceImage: string | undefined;
  let directorReferenceImages: string[] = [];
  let characterReferences: NovelAiReference[] = [];
  if (editMode) {
    if (!request.sourceImage?.trim()) {
      throw new NovelAiEditInputError("Image edit requires a source image.");
    }
    if (editMode === "infill" && !request.maskImage?.trim()) {
      throw new NovelAiEditInputError("Inpainting requires a painted mask.");
    }
    editInputs = await prepareNovelAiEditInputs(
      request.sourceImage,
      editMode === "infill" ? request.maskImage : undefined,
    );
  } else {
    // The connection's reference budget (#10227) caps every sender, the style reference included. Chat callers fit
    // their pictures to it by priority first; this keeps the rest (game mode, agent packages, a fallback) inside it.
    const budget = defaults.referenceBudget;
    const stylePicture = novelAiStylePicture(baseModel, defaults);
    styleReferenceImage = stylePicture
      ? collectNovelAiReferenceImages({
          ...request,
          referenceImage: await fillSeeThroughPixels(stylePicture, 0),
          referenceImages: [],
        })[0]
      : undefined;
    const collected = collectNovelAiReferences(request).filter((reference) => reference.image !== styleReferenceImage);
    const room = Math.max(0, Math.min(budget ?? 16, 16) - (styleReferenceImage ? 1 : 0));
    if (budget !== null && collected.length > room) {
      logger.debug(
        "[novelai] Reference budget %d: sending %d of %d reference picture(s)%s",
        budget,
        room,
        collected.length,
        styleReferenceImage ? " plus the style reference" : "",
      );
    }
    characterReferences = collected.slice(0, room);
    const characterReferenceImages = characterReferences.map((reference) => reference.image);
    let referenceImages = styleReferenceImage
      ? [styleReferenceImage, ...characterReferenceImages]
      : characterReferenceImages;
    if (referenceImages.length > 0 && !isNovelAiPreciseReferenceModel(baseModel)) {
      // Older models have no Precise Reference: render without the references rather than fail the illustration.
      logger.warn(
        "[novelai] Dropping %d reference image(s): precise reference requires a V4.5 or V5 model, got %s",
        referenceImages.length,
        baseModel,
      );
      referenceImages = [];
    }
    directorReferenceImages = await prepareNovelAiDirectorReferenceImages(referenceImages, isV5);
  }

  const characterPromptPayload = buildNovelAiV4CharacterPromptPayload(
    isMediumEffort
      ? request.characterPrompts?.map((character) => ({ ...character, negativePrompt: "" }))
      : request.characterPrompts,
    baseModel,
  );
  const size = editInputs
    ? { width: editInputs.width, height: editInputs.height }
    : resolveNovelAiRequestSize(request, defaults);

  // A connection that leaves Steps or Prompt guidance unset sends NovelAI's own default for the model.
  const recommended = novelAiRecommendedSettings(baseModel);
  const parameters: Record<string, unknown> = {
    width: size.width,
    height: size.height,
    n_samples: 1,
    ucPreset: defaults.undesiredContentPreset,
    negative_prompt: negativePrompt,
    seed,
    scale: defaults.promptGuidance ?? recommended.promptGuidance,
    steps: defaults.steps ?? recommended.steps,
    sampler: defaults.sampler,
  };
  if (defaults.noiseSchedule) {
    parameters.noise_schedule = defaults.noiseSchedule;
  }
  // As NovelAI's client sends them for Euler Ancestral on a scheduled noise (not "native"): its corrected sampling.
  if (defaults.sampler === "k_euler_ancestral" && defaults.noiseSchedule && defaults.noiseSchedule !== "native") {
    parameters.deliberate_euler_ancestral_bug = false;
    parameters.prefer_brownian = true;
  }
  if (isV4) {
    parameters.cfg_rescale = defaults.promptGuidanceRescale;
  }

  if (isV4) {
    parameters.params_version = 3;
    parameters.v4_prompt = {
      caption: { base_caption: prompt, char_captions: characterPromptPayload.captions },
      use_coords: characterPromptPayload.useCoords,
      use_order: true,
    };
    parameters.v4_negative_prompt = {
      caption: { base_caption: negativePrompt, char_captions: characterPromptPayload.negativeCaptions },
      use_coords: characterPromptPayload.useCoords,
      use_order: true,
    };
  }
  if (isV4) {
    parameters.reference_image_multiple = [];
    parameters.reference_information_extracted_multiple = [];
    parameters.reference_strength_multiple = [];
  }
  if (directorReferenceImages.length > 0) {
    const styleReferenceOffset = styleReferenceImage ? 1 : 0;
    parameters.director_reference_images = directorReferenceImages;
    // V5 picks the type and "Prefer same outfit" per picture (resolveNovelAiReferenceCaption); V4.5 has only
    // Character & Style.
    const characterCaption = (index: number) =>
      isV5
        ? resolveNovelAiReferenceCaption(
            characterReferences[index - styleReferenceOffset]?.role,
            defaults.referenceType,
            request.preferReferenceOutfit,
          )
        : "character&style";
    parameters.director_reference_descriptions = directorReferenceImages.map((_, index) => ({
      caption: { base_caption: index < styleReferenceOffset ? "style" : characterCaption(index), char_captions: [] },
      legacy_uc: false,
    }));
    parameters.director_reference_information_extracted = directorReferenceImages.map(() => 1);
    // V5's strength runs to 5, V4.5's to 1.
    const referenceStrength = isV5 ? defaults.referenceStrength : Math.min(defaults.referenceStrength, 1);
    parameters.director_reference_strength_values = directorReferenceImages.map((_, index) =>
      index < styleReferenceOffset ? defaults.styleReferenceStrength : referenceStrength,
    );
    // V5 has no Fidelity: NovelAI's client sends it as 1, a secondary strength of 0.
    parameters.director_reference_secondary_strength_values = directorReferenceImages.map((_, index) =>
      index < styleReferenceOffset && !isV5
        ? resolveNovelAiStyleReferenceSecondaryStrength(defaults.styleReferenceFidelity)
        : 0,
    );
  }
  if (editMode === "img2img" && editInputs) {
    const strength = Math.round(Math.min(0.99, Math.max(0.01, request.strength ?? 0.7)) * 1000) / 1000;
    const noise = Math.round(Math.min(0.99, Math.max(0, request.noise ?? 0)) * 1000) / 1000;
    parameters.image = editInputs.imageBase64;
    parameters.strength = strength;
    parameters.noise = noise;
    parameters.extra_noise_seed = seed;
    parameters.color_correct = true;
  } else if (editMode === "infill" && editInputs) {
    const strength = Math.round(Math.min(1, Math.max(0.01, request.strength ?? 1)) * 1000) / 1000;
    parameters.image = editInputs.imageBase64;
    parameters.mask = editInputs.maskBase64;
    parameters.add_original_image = request.addOriginalImage ?? true;
    parameters.strength = strength;
    parameters.noise = 0;
    parameters.extra_noise_seed = seed;
    parameters.color_correct = true;
    parameters.img2img = {
      strength,
      noise: 0,
      extra_noise_seed: seed,
      color_correct: true,
    };
  }

  const rawBody = withImageCustomParameters(request, {
    input: prompt,
    model: requestModel,
    action: editMode ?? "generate",
    parameters,
    use_new_shared_trial: true,
  });
  const customBodyParams =
    rawBody.parameters && typeof rawBody.parameters === "object" && !Array.isArray(rawBody.parameters)
      ? (rawBody.parameters as Record<string, unknown>)
      : {};
  const mergedBodyParams: Record<string, unknown> = { ...parameters, ...customBodyParams };
  const finalSeed = explicitSeedOverride ?? readValidSeedNumber(mergedBodyParams.seed) ?? seed;
  const finalWidth =
    typeof mergedBodyParams.width === "number" && Number.isFinite(mergedBodyParams.width)
      ? mergedBodyParams.width
      : size.width;
  const finalHeight =
    typeof mergedBodyParams.height === "number" && Number.isFinite(mergedBodyParams.height)
      ? mergedBodyParams.height
      : size.height;
  const body: Record<string, unknown> = editMode
    ? {
        ...rawBody,
        model: requestModel,
        action: editMode,
        parameters: {
          ...mergedBodyParams,
          width: size.width,
          height: size.height,
          seed: finalSeed,
          image: editInputs!.imageBase64,
          strength: parameters.strength,
          noise: parameters.noise,
          color_correct: true,
          extra_noise_seed: finalSeed,
          ...(editMode === "infill"
            ? {
                mask: editInputs!.maskBase64,
                add_original_image: parameters.add_original_image,
                img2img: {
                  strength: parameters.strength,
                  noise: 0,
                  extra_noise_seed: finalSeed,
                  color_correct: true,
                },
              }
            : {}),
        },
      }
    : {
        ...rawBody,
        parameters: {
          ...mergedBodyParams,
          seed: finalSeed,
          width: finalWidth,
          height: finalHeight,
        },
      };
  const requestSize = editInputs ? size : { width: finalWidth, height: finalHeight };
  const metadataBody = cloneNovelAiRequestForMetadata(body);
  const effectivePrompt = getNovelAiDisplayPrompt(body);
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/novelai] action=%s model=%s request:\n%s",
    String(body.action ?? "generate"),
    String(body.model ?? requestModel),
    debugJson(metadataBody),
  );

  const hasReferences = directorReferenceImages.length > 0;
  const resp = await retryOnProviderBusy(
    () =>
      imageFetch(
        url,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            ...(hasReferences ? {} : { "Content-Type": "application/json" }),
          },
          body: hasReferences ? buildNovelAiReferenceFormData(body, directorReferenceImages) : JSON.stringify(body),
          signal: imageRequestSignal(request),
        },
        { allowLocal: request.allowLocalUrls, allowedOrigins: [nativeUrl.origin] },
      ),
    imageRequestSignal(request),
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    const hint = isV4 ? ` ${isV5 ? NOVELAI_V5_PROMPT_HINT : NOVELAI_V4_PROMPT_HINT}` : "";
    const referenceDetail = hasReferences ? ` with ${directorReferenceImages.length} precise reference image(s)` : "";
    throw new Error(
      `NovelAI image generation failed (${resp.status})${referenceDetail}: ${sanitizeErrorText(errText)}${hint}`,
    );
  }

  // NovelAI returns a zip file containing the image
  const arrayBuffer = await resp.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  // Check if response is a zip (PK signature) — extract using the central directory
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const extracted = extractFirstFileFromZip(bytes);
    if (extracted) {
      const imageBytes = appendNovelAiGenerationMetadata(Buffer.from(extracted), metadataBody);
      const base64 = imageBytes.toString("base64");
      return {
        base64,
        mimeType: "image/png",
        ext: "png",
        effectivePrompt,
        seed: finalSeed,
        requestSize,
      };
    }
  }

  // Check if it's a PNG directly
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    const imageBytes = appendNovelAiGenerationMetadata(Buffer.from(bytes), metadataBody);
    const base64 = imageBytes.toString("base64");
    return {
      base64,
      mimeType: "image/png",
      ext: "png",
      effectivePrompt,
      seed: finalSeed,
      requestSize,
    };
  }

  // Try parsing as JSON (some proxies return JSON with base64)
  try {
    const text = new TextDecoder().decode(bytes);
    const json = JSON.parse(text);
    const b64 = json.data?.[0]?.b64_json ?? json.output?.[0] ?? json.image;
    if (b64) {
      return {
        base64: b64,
        mimeType: "image/png",
        ext: "png",
        effectivePrompt,
        seed: finalSeed,
        requestSize,
      };
    }
  } catch {
    /* not JSON */
  }

  throw new Error("Could not parse NovelAI image response");
}

const NOVELAI_PNG_METADATA_MAX_CHUNK_BYTES = 256 * 1024;
const NOVELAI_PNG_METADATA_MAX_TOTAL_BYTES = 512 * 1024;

function readValidSeedNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffffff ? value : null;
}

function decodePngTextChunk(
  chunkType: string,
  data: Buffer,
  maxBytes: number,
): { keyword: string; text: string; byteLength: number } | null {
  if (maxBytes <= 0) return null;
  const keywordEnd = data.indexOf(0);
  if (keywordEnd <= 0) return null;
  const keyword = data.subarray(0, keywordEnd).toString("latin1");
  if (keyword !== "marinara_novelai_request" && keyword !== "Comment") return null;

  if (chunkType === "tEXt") {
    const payload = data.subarray(keywordEnd + 1);
    if (payload.length > maxBytes) return null;
    return { keyword, text: payload.toString("utf8"), byteLength: payload.length };
  }
  if (chunkType === "zTXt") {
    if (keywordEnd + 2 > data.length || data[keywordEnd + 1] !== 0) return null;
    try {
      const inflated = inflateZlibSync(data.subarray(keywordEnd + 2), maxBytes);
      if (inflated.length > maxBytes) return null;
      return { keyword, text: inflated.toString("utf8"), byteLength: inflated.length };
    } catch {
      return null;
    }
  }
  if (chunkType === "iTXt") {
    if (keywordEnd + 3 > data.length) return null;
    const compressionFlag = data[keywordEnd + 1];
    const compressionMethod = data[keywordEnd + 2];
    const languageEnd = data.indexOf(0, keywordEnd + 3);
    if (languageEnd === -1) return null;
    const translatedEnd = data.indexOf(0, languageEnd + 1);
    if (translatedEnd === -1) return null;
    const payload = data.subarray(translatedEnd + 1);
    if (compressionFlag === 1) {
      if (compressionMethod !== 0) return null;
      try {
        const inflated = inflateZlibSync(payload, maxBytes);
        if (inflated.length > maxBytes) return null;
        return { keyword, text: inflated.toString("utf8"), byteLength: inflated.length };
      } catch {
        return null;
      }
    }
    if (compressionFlag !== 0 || payload.length > maxBytes) return null;
    return { keyword, text: payload.toString("utf8"), byteLength: payload.length };
  }
  return null;
}

/** Read the generation seed from Marinara or native NovelAI PNG text chunks when present. */
export function readNovelAiPngSeed(png: Buffer): number | null {
  if (png.length < 8 || png.subarray(0, 8).compare(PNG_SIGNATURE) !== 0) return null;
  let offset = 8;
  let fallbackCommentSeed: number | null = null;
  let remainingBudget = NOVELAI_PNG_METADATA_MAX_TOTAL_BYTES;

  while (offset + 12 <= png.length) {
    const chunkLen = png.readUInt32BE(offset);
    if (chunkLen > png.length - offset - 12) break;
    const chunkType = png.subarray(offset + 4, offset + 8).toString("ascii");
    const data = png.subarray(offset + 8, offset + 8 + chunkLen);
    offset += 12 + chunkLen;

    if (chunkType === "iTXt" || chunkType === "tEXt" || chunkType === "zTXt") {
      if (remainingBudget <= 0) continue;
      const decoded = decodePngTextChunk(
        chunkType,
        data,
        Math.min(NOVELAI_PNG_METADATA_MAX_CHUNK_BYTES, remainingBudget),
      );
      if (!decoded) continue;
      remainingBudget -= decoded.byteLength;
      if (decoded.keyword === "marinara_novelai_request") {
        try {
          const parsed = JSON.parse(decoded.text) as { request?: { parameters?: { seed?: unknown } } };
          const seed = readValidSeedNumber(parsed?.request?.parameters?.seed);
          if (seed !== null) return seed;
        } catch {
          // Malformed metadata chunk; keep scanning fallback chunks.
        }
      } else if (decoded.keyword === "Comment" && fallbackCommentSeed === null) {
        try {
          const parsed = JSON.parse(decoded.text) as { seed?: unknown };
          const seed = readValidSeedNumber(parsed?.seed);
          if (seed !== null) fallbackCommentSeed = seed;
        } catch {
          // Non-JSON PNG Comment chunk.
        }
      }
    } else if (chunkType === "IEND") {
      break;
    }
  }

  return fallbackCommentSeed;
}

function appendNovelAiGenerationMetadata(image: Buffer, body: Record<string, unknown>): Buffer {
  try {
    const metadata = JSON.stringify({
      source: "marinara-engine",
      provider: "novelai",
      request: body,
    });
    return injectPngTextChunk(image, "marinara_novelai_request", metadata);
  } catch {
    return image;
  }
}

function injectPngTextChunk(png: Buffer, keyword: string, text: string): Buffer {
  if (png.subarray(0, 8).compare(PNG_SIGNATURE) !== 0) {
    throw new Error("Invalid PNG signature");
  }

  const textChunk = buildPngChunk("iTXt", buildPngInternationalTextData(keyword, text));
  const parts: Buffer[] = [PNG_SIGNATURE];
  let offset = 8;
  let inserted = false;

  while (offset < png.length) {
    const chunkLen = png.readUInt32BE(offset);
    const chunkType = png.subarray(offset + 4, offset + 8).toString("ascii");
    const totalChunkSize = 4 + 4 + chunkLen + 4;
    const chunkBuf = png.subarray(offset, offset + totalChunkSize);

    if (chunkType === "IDAT" && !inserted) {
      parts.push(textChunk);
      inserted = true;
    }
    parts.push(chunkBuf);
    offset += totalChunkSize;
  }

  if (!inserted) {
    parts.splice(parts.length - 1, 0, textChunk);
  }

  return Buffer.concat(parts);
}

function buildPngInternationalTextData(keyword: string, text: string): Buffer {
  return Buffer.concat([Buffer.from(keyword, "latin1"), Buffer.from([0, 0, 0, 0, 0]), Buffer.from(text, "utf8")]);
}

function buildPngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32Buffer(Buffer.concat([typeBytes, data])));
  return Buffer.concat([length, typeBytes, data, crc]);
}

/**
 * Extract the first file from a zip archive.
 * Uses the central directory (at the end of the zip) to get reliable offset/size,
 * since local file headers may have zeroed-out sizes when a data descriptor is used.
 */
export const MAX_NOVELAI_ZIP_OUTPUT_BYTES = 64 * 1024 * 1024;

function readZipUint32Le(zip: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 4 > zip.length) return null;
  return new DataView(zip.buffer, zip.byteOffset, zip.byteLength).getUint32(offset, true);
}

export function extractFirstFileFromZip(
  zip: Uint8Array,
  maxOutputBytes = MAX_NOVELAI_ZIP_OUTPUT_BYTES,
): Uint8Array | null {
  if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes < 1) return null;
  // Find End of Central Directory record (search backwards for signature 0x06054b50)
  let eocdOffset = -1;
  for (let i = zip.length - 22; i >= 0; i--) {
    if (zip[i] === 0x50 && zip[i + 1] === 0x4b && zip[i + 2] === 0x05 && zip[i + 3] === 0x06) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return null;
  if (eocdOffset + 19 >= zip.length) return null;

  // Read first central directory entry offset
  const cdOffset = readZipUint32Le(zip, eocdOffset + 16);
  if (cdOffset === null) return null;

  // Parse central directory entry for the first file
  const cd = cdOffset;
  if (cd + 46 > zip.length) return null;
  if (zip[cd] !== 0x50 || zip[cd + 1] !== 0x4b || zip[cd + 2] !== 0x01 || zip[cd + 3] !== 0x02) return null;

  const method = zip[cd + 10]! | (zip[cd + 11]! << 8);
  const compSize = readZipUint32Le(zip, cd + 20);
  const uncompSize = readZipUint32Le(zip, cd + 24);
  const localHeaderOffset = readZipUint32Le(zip, cd + 42);
  if (compSize === null || uncompSize === null || localHeaderOffset === null) return null;
  if (uncompSize > maxOutputBytes) return null;

  // Skip past local file header to reach data
  const lh = localHeaderOffset;
  if (lh + 30 > zip.length) return null;
  if (zip[lh] !== 0x50 || zip[lh + 1] !== 0x4b || zip[lh + 2] !== 0x03 || zip[lh + 3] !== 0x04) return null;
  const lhFnLen = zip[lh + 26]! | (zip[lh + 27]! << 8);
  const lhExtraLen = zip[lh + 28]! | (zip[lh + 29]! << 8);
  const dataStart = lh + 30 + lhFnLen + lhExtraLen;

  const dataSize = method === 0 ? uncompSize : compSize;
  if (dataStart + dataSize > zip.length) return null;
  if (method === 0) {
    // Stored (no compression)
    if (compSize !== uncompSize) return null;
    return zip.slice(dataStart, dataStart + uncompSize);
  }

  if (method === 8) {
    // Deflate
    const compressed = zip.slice(dataStart, dataStart + compSize);
    try {
      const inflated = inflateRawSync(Buffer.from(compressed), Math.max(1, Math.min(maxOutputBytes, uncompSize)));
      if (inflated.length !== uncompSize || inflated.length > maxOutputBytes) return null;
      return inflated;
    } catch {
      // Malformed or unsupported deflate data
      return null;
    }
  }

  // Unsupported compression method
  return null;
}

function chatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  try {
    const url = new URL(trimmed);
    const path = url.pathname.replace(/\/+$/, "");
    if (!path.endsWith("/chat/completions")) {
      url.pathname =
        path.endsWith("/v1") || path.endsWith("/api/v1") ? `${path}/chat/completions` : `${path}/chat/completions`;
    }
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return `${trimmed}/chat/completions`;
  }
}

function buildChatImageMessageContent(request: ImageGenRequest): string | Array<Record<string, unknown>> {
  const refImages = request.referenceImages ?? (request.referenceImage ? [request.referenceImage] : []);
  const prompt = request.negativePrompt
    ? `${request.prompt}\n\nAvoid in the image: ${request.negativePrompt}`
    : request.prompt;
  if (refImages.length > 0) {
    const parts: Array<Record<string, unknown>> = refImages.map((b64) => ({
      type: "image_url",
      image_url: { url: imageDataUrlFromReference(b64) },
    }));
    parts.push({ type: "text", text: prompt });
    return parts;
  }
  return prompt;
}

// A chat-completions provider that returns the finished image inline puts megabytes of base64 in `content`, so no
// pattern below may repeat over the body: V8's regexp interpreter recurses once per matched character and a large
// image ended in "Maximum call stack size exceeded" (#9060). The scans are indexOf-driven and linear instead.
const INLINE_IMAGE_DATA_URL_HEADER_RE = /data:image\/(?:png|jpe?g|webp|gif);base64,/gi;
const IMAGE_URL_SCHEME_RE = /https?:\/\//gi;
const IMAGE_EXTENSION_RE = /\.(?:png|jpe?g|webp|gif)/gi;
const NON_BASE64_RE = /[^A-Za-z0-9+/=]/g;
const WHITESPACE_RE = /\s/g;

/** The first inline image data URL in `content`, ending where its base64 body ends. */
function findInlineImageDataUrl(content: string): string | null {
  INLINE_IMAGE_DATA_URL_HEADER_RE.lastIndex = 0;
  for (
    let header = INLINE_IMAGE_DATA_URL_HEADER_RE.exec(content);
    header;
    header = INLINE_IMAGE_DATA_URL_HEADER_RE.exec(content)
  ) {
    const bodyStart = header.index + header[0].length;
    NON_BASE64_RE.lastIndex = bodyStart;
    const invalid = NON_BASE64_RE.exec(content);
    const bodyEnd = invalid ? invalid.index : content.length;
    // A bare header without a body is not an image.
    if (bodyEnd > bodyStart) return content.slice(header.index, bodyEnd);
  }
  return null;
}

/** The target of the first `![label](target)` in `content`. */
function findMarkdownImageUrl(content: string): string | null {
  for (let start = content.indexOf("!["); start >= 0; start = content.indexOf("![", start + 2)) {
    const labelEnd = content.indexOf("]", start + 2);
    if (labelEnd < 0) return null; // No later label can close either.
    if (content[labelEnd + 1] !== "(") continue;
    const urlEnd = content.indexOf(")", labelEnd + 2);
    if (urlEnd < 0) return null;
    // An empty target is not an image.
    if (urlEnd > labelEnd + 2) return content.slice(labelEnd + 2, urlEnd);
  }
  return null;
}

/** The first bare image URL in `content`, up to the last image extension in its token. */
function findBareImageUrl(content: string): string | null {
  // A match cannot cross whitespace, so only a scheme start inside the current token can still match.
  IMAGE_URL_SCHEME_RE.lastIndex = 0;
  for (let scheme = IMAGE_URL_SCHEME_RE.exec(content); scheme; scheme = IMAGE_URL_SCHEME_RE.exec(content)) {
    const tokenStart = scheme.index + scheme[0].length;
    WHITESPACE_RE.lastIndex = tokenStart;
    const whitespace = WHITESPACE_RE.exec(content);
    const tokenEnd = whitespace ? whitespace.index : content.length;
    // `\S+\.<ext>` is greedy, so the match ends at the last image extension in the token; `\S+` needs a character.
    IMAGE_EXTENSION_RE.lastIndex = tokenStart;
    let extensionEnd = -1;
    for (
      let extension = IMAGE_EXTENSION_RE.exec(content);
      extension && extension.index + extension[0].length <= tokenEnd;
      extension = IMAGE_EXTENSION_RE.exec(content)
    ) {
      if (extension.index > tokenStart) extensionEnd = extension.index + extension[0].length;
    }
    if (extensionEnd > 0) return content.slice(scheme.index, extensionEnd);
    // Nothing later in this token can match either, so the next candidate starts after it.
    if (tokenEnd >= content.length) return null;
    IMAGE_URL_SCHEME_RE.lastIndex = tokenEnd;
  }
  return null;
}

function extractImageUrlFromMessage(message: unknown): string | null {
  if (!message || typeof message !== "object") return null;
  const record = message as Record<string, unknown>;
  const images = Array.isArray(record.images) ? record.images : [];
  for (const image of images) {
    if (!image || typeof image !== "object") continue;
    const imageRecord = image as Record<string, unknown>;
    const snake = imageRecord.image_url;
    if (snake && typeof snake === "object" && typeof (snake as Record<string, unknown>).url === "string") {
      return (snake as { url: string }).url;
    }
    const camel = imageRecord.imageUrl;
    if (camel && typeof camel === "object" && typeof (camel as Record<string, unknown>).url === "string") {
      return (camel as { url: string }).url;
    }
    if (typeof imageRecord.url === "string") return imageRecord.url;
  }

  const content = typeof record.content === "string" ? record.content : "";
  return findMarkdownImageUrl(content) ?? findInlineImageDataUrl(content) ?? findBareImageUrl(content);
}

const IMAGE_ASPECT_RATIOS = ["21:9", "16:9", "3:2", "5:4", "4:3", "1:1", "3:4", "4:5", "2:3", "9:16"];
const EXTENDED_GEMINI_IMAGE_ASPECT_RATIOS = [...IMAGE_ASPECT_RATIOS, "1:4", "4:1", "1:8", "8:1"];

function imageAspectRatio(model: string, width?: number, height?: number): string | null {
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) return null;
  const extended = /(?:^|\/)(?:gemini-3\.1-flash-image|(?:gemini-)?nano-banana-(?:2(?:\.1)?|3))(?:-preview)?$/i.test(
    model,
  );
  return closestShape(extended ? EXTENDED_GEMINI_IMAGE_ASPECT_RATIOS : IMAGE_ASPECT_RATIOS, width, height);
}

function isOpenRouterNanoBananaModel(model: string): boolean {
  const lower = model.trim().toLowerCase();
  return lower.includes("nano-banana") || /^google\/gemini-(?:2\.5-flash-image|3(?:\.1)?-.*-image)/u.test(lower);
}

function isOpenRouterGptImageModel(model: string): boolean {
  return model.trim().toLowerCase().startsWith("openai/gpt-image-");
}

function openRouterImageAspectRatio(model: string | undefined, width?: number, height?: number): string | null {
  const normalizedModel = model?.trim() ?? "";
  if (isOpenRouterGptImageModel(normalizedModel)) {
    const resolvedWidth = width ?? 1024;
    const resolvedHeight = height ?? 1024;
    const ratio = resolvedWidth / Math.max(1, resolvedHeight);
    return ratio >= 1.2 ? "3:2" : ratio <= 0.8 ? "2:3" : "1:1";
  }
  return imageAspectRatio(normalizedModel, width, height);
}

function geminiImageSupportsTiers(model: string): boolean {
  return (
    !/-lite(?:$|-)/i.test(model) &&
    /(?:^|\/)(?:gemini-3(?:\.1)?-(?:flash-image|pro-image)|gemini-nano-banana-(?:2\.1|3)|nano-banana-(?:2|3|pro))(?:$|[-.])/i.test(
      model,
    )
  );
}

/**
 * OpenRouter only routes to endpoints that emit every requested modality, and
 * most of its image models return image only. Default to image-only; opt in to
 * text for the few families that also return it.
 */
export function openRouterModalities(model?: string): string[] {
  const lower = model?.trim().toLowerCase() ?? "";
  const emitsText =
    /^google\/gemini-(?:.*-image|nano-banana-)/.test(lower) ||
    /^openai\/gpt-5.*-image/.test(lower) ||
    lower.startsWith("openrouter/auto");
  return emitsText ? ["image", "text"] : ["image"];
}

/** What OpenRouter's Images API list says one model takes. */
interface OpenRouterImageModel {
  resolutions: string[];
  aspectRatios: string[];
  maxReferences: number;
  /** Set when the model can draw a see-through background. */
  transparent: boolean;
  outputFormats: string[];
  /** A model that also writes text answers chat completions too. */
  writesText: boolean;
}

function readOpenRouterImageModel(entry: Record<string, unknown>): OpenRouterImageModel | null {
  const { supported_parameters: params, architecture } = entry;
  if (!isRecord(params)) return null;
  const values = (name: string) => {
    const param = params[name];
    const listed = isRecord(param) && Array.isArray(param.values) ? param.values : [];
    return listed.filter((value): value is string => typeof value === "string");
  };
  const references = isRecord(params.input_references) ? params.input_references.max : 0;
  return {
    resolutions: values("resolution"),
    aspectRatios: values("aspect_ratio"),
    maxReferences: typeof references === "number" ? references : 0,
    transparent: values("background").includes("transparent"),
    outputFormats: values("output_format"),
    writesText:
      isRecord(architecture) &&
      Array.isArray(architecture.output_modalities) &&
      architecture.output_modalities.includes("text"),
  };
}

const openRouterImageModels = keptModelList("image-gen/openrouter", readOpenRouterImageModel);

function keptOpenRouterImageModel(baseUrl: string, model: string): OpenRouterImageModel | undefined {
  const id = normalizeOpenRouterImagesApiModel(model)?.toLowerCase() ?? "";
  return openRouterImageModels.kept(`${openRouterImagesUrl(baseUrl)}/models`)?.get(id);
}

/** Whether the model draws a see-through background: as its list entry says, or by name when there is none. */
function drawsOpenRouterTransparency(model: string, listed: OpenRouterImageModel | undefined): boolean {
  return listed ? listed.transparent : isOpenRouterTransparentImageModel(model);
}

/** Models known to need the Images API, for when OpenRouter's list can't be read. */
export function usesOpenRouterImagesApi(model?: string): boolean {
  const lower = normalizeOpenRouterImagesApiModel(model)?.toLowerCase() ?? "";
  return (
    lower.startsWith("krea/") ||
    lower.startsWith("bytedance-seed/seedream-") ||
    lower.startsWith("openai/gpt-image-") ||
    lower === "qwen/qwen-image-3" ||
    lower === "meta/muse-image"
  );
}

export function openRouterImagesUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  try {
    const url = new URL(trimmed);
    const path = url.pathname.replace(/\/+$/, "");
    if (/\/chat\/completions$/i.test(path)) {
      url.pathname = path.replace(/\/chat\/completions$/i, "/images");
    } else if (!/\/images$/i.test(path)) {
      url.pathname =
        path === "" || path === "/" ? "/api/v1/images" : path.endsWith("/api") ? `${path}/v1/images` : `${path}/images`;
    }
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return `${trimmed}/images`;
  }
}

function normalizeOpenRouterImagesApiModel(model?: string): string | undefined {
  const trimmed = model?.trim();
  if (!trimmed) return undefined;
  return /^gpt-image-/i.test(trimmed) ? `openai/${trimmed.toLowerCase()}` : trimmed;
}

export function buildOpenRouterImagesRequest(
  request: ImageGenRequest,
  listed?: OpenRouterImageModel,
): Record<string, unknown> {
  const prompt = request.negativePrompt
    ? `${request.prompt}\n\nAvoid in the image: ${request.negativePrompt}`
    : request.prompt;
  const model = normalizeOpenRouterImagesApiModel(request.model) ?? "krea/krea-2-medium";
  const isGptImage = isOpenRouterGptImageModel(model);
  const body: Record<string, unknown> = { model, prompt };
  const tier = requestedImageTier(request.width, request.height);
  if (listed) {
    const resolution = fitResolution(tier, listed.resolutions);
    if (resolution) body.resolution = resolution;
  } else if (!isGptImage) {
    const takesTiers = /^(?:bytedance-seed\/seedream-4\.5(?:-|$))/i.test(model) || geminiImageSupportsTiers(model);
    body.resolution = takesTiers ? tier : "1K";
  }
  if (isGptImage && request.quality) body.quality = resolveOpenAIImageQuality(request.quality, model);
  if (request.transparentBackground && (isGptImage || drawsOpenRouterTransparency(model, listed))) {
    body.background = "transparent";
    // JPEG has no transparency, and a model may draw it by default.
    if (listed ? listed.outputFormats.includes("png") : !isGptImage) body.output_format = "png";
  }
  const aspectRatio =
    listed && !isGptImage
      ? closestShape(listed.aspectRatios, request.width || 1024, request.height || 1024)
      : openRouterImageAspectRatio(model, request.width, request.height);
  if (aspectRatio) body.aspect_ratio = aspectRatio;

  const references = request.referenceImages ?? (request.referenceImage ? [request.referenceImage] : []);
  const maxReferences =
    listed?.maxReferences ?? (isGptImage ? MAX_REFERENCE_PICTURES : OPENROUTER_IMAGES_API_MAX_REFERENCE_PICTURES);
  if (references.length > 0 && maxReferences > 0) {
    const maxReferenceBytes = 64 * 1024 * 1024;
    let referenceBytes = 0;
    body.input_references = references.slice(0, maxReferences).flatMap((reference) => {
      const trimmed = reference.trim();
      const base64 = trimmed.startsWith("data:") ? trimmed.slice(trimmed.indexOf(",") + 1) : trimmed;
      const decodedBytes = base64ByteLength(base64.replace(/\s+/g, ""));
      if (referenceBytes + decodedBytes > maxReferenceBytes) return [];
      referenceBytes += decodedBytes;
      return [{ type: "image_url", image_url: { url: imageDataUrlFromReference(reference) } }];
    });
  }
  return body;
}

async function generateOpenRouterImageApi(
  baseUrl: string,
  apiKey: string,
  request: ImageGenRequest,
  listed?: OpenRouterImageModel,
): Promise<ImageGenResult> {
  const body = withImageCustomParameters(request, buildOpenRouterImagesRequest(request, listed));
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/openrouter-images] final request payload:\n%s",
    imagePayloadForLog(body),
  );
  const resp = await imageFetch(
    openRouterImagesUrl(baseUrl),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    throw new Error(`OpenRouter Images API failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const data = (await resp.json()) as {
    data?: Array<{ b64_json?: string; image_base64?: string; url?: string; media_type?: string }>;
  };
  const result = data.data?.[0];
  const base64 = result?.b64_json ?? result?.image_base64;
  if (base64) {
    const mimeType = normalizeImageMimeType(result?.media_type) ?? detectImageMimeType(base64) ?? "image/png";
    return { base64, mimeType, ext: imageExtensionFromMimeType(mimeType) };
  }
  if (result?.url) return downloadImageUrl(result.url, request.privateImageResultOrigin, request.signal);
  throw new Error("No image data in OpenRouter Images API response");
}

async function generateOpenRouter(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  const model = request.model?.trim() || "google/gemini-2.5-flash-image";
  const listUrl = `${openRouterImagesUrl(baseUrl)}/models`;
  await untilAborted(
    openRouterImageModels.load(listUrl, (url) => requestImageModelList(url, apiKey, request)),
    request.signal,
  );
  const listed = keptOpenRouterImageModel(baseUrl, model);
  // An edit the model can't take a picture for would be billed as a new picture.
  if (listed?.maxReferences === 0 && request.referenceIsCanvas) throw new Error(IMAGE_EDIT_UNSUPPORTED_MESSAGE);
  // Every listed model takes the Images API, and only that one gives a see-through background. Without one asked for,
  // a connection whose custom parameters may be written for chat completions keeps them, and so does a model that also
  // writes text and never draws a see-through background.
  const hasCustomParameters = Object.keys(request.imageDefaults?.customParameters ?? {}).length > 0;
  if (
    usesOpenRouterImagesApi(request.model) ||
    (request.transparentBackground && drawsOpenRouterTransparency(model, listed)) ||
    (listed && !hasCustomParameters && (!listed.writesText || listed.transparent))
  )
    return generateOpenRouterImageApi(baseUrl, apiKey, request, listed);

  const body: Record<string, unknown> = {
    model,
    messages: [{ role: "user", content: buildChatImageMessageContent(request) }],
    modalities: openRouterModalities(model),
    stream: false,
  };
  const aspectRatio = openRouterImageAspectRatio(model, request.width, request.height);
  if (aspectRatio) {
    body.image_config = {
      aspect_ratio: aspectRatio,
      ...(isOpenRouterNanoBananaModel(model) && geminiImageSupportsTiers(model)
        ? { image_size: requestedImageTier(request.width, request.height) }
        : {}),
    };
  }
  const finalBody = withImageCustomParameters(request, body);
  if (isRecord(body.image_config) && isRecord(finalBody.image_config)) {
    finalBody.image_config = { ...body.image_config, ...finalBody.image_config };
  }

  const resp = await imageFetch(
    chatCompletionsUrl(baseUrl),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(finalBody),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    // Only retry an explicit endpoint rejection, never a generation/auth/rate-limit failure.
    if (
      (resp.status === 400 || resp.status === 404) &&
      /image generation model.*cannot be used with.*chat\/completions/is.test(errText) &&
      errText.includes("/api/v1/images")
    ) {
      return generateOpenRouterImageApi(baseUrl, apiKey, request, listed);
    }
    throw new Error(`OpenRouter image generation failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  // Some OpenRouter image models (e.g. raw provider passthrough) return the
  // image bytes directly instead of a chat-completions JSON envelope. Sniff
  // the content-type and the first bytes before deciding how to parse.
  const contentType = resp.headers.get("content-type") ?? "";
  const buffer = Buffer.from(await resp.arrayBuffer());
  const isImageContentType = contentType.startsWith("image/");
  const isAvifLike =
    buffer.length >= 12 &&
    buffer[4] === 0x66 &&
    buffer[5] === 0x74 &&
    buffer[6] === 0x79 &&
    buffer[7] === 0x70 &&
    ["avif", "avis"].some((brand) => buffer.subarray(8, 12).toString("ascii").toLowerCase().startsWith(brand));
  const looksLikeImageBytes =
    buffer.length >= 4 &&
    ((buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) || // PNG
      (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) || // JPEG
      (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) || // GIF
      (buffer[0] === 0x42 && buffer[1] === 0x4d) || // BMP
      isAvifLike ||
      (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46)); // RIFF/WEBP

  if (isImageContentType || looksLikeImageBytes) {
    const base64 = buffer.toString("base64");
    let mimeType = detectImageMimeType(base64);
    if (!mimeType) mimeType = normalizeImageMimeType(contentType);
    if (!mimeType) mimeType = "image/png";
    return { base64, mimeType, ext: imageExtensionFromMimeType(mimeType) };
  }

  let data: { choices?: Array<{ message?: unknown; finish_reason?: string }>; error?: unknown };
  try {
    data = JSON.parse(buffer.toString("utf8")) as typeof data;
  } catch {
    throw new Error(
      `OpenRouter returned unparseable response (content-type: ${contentType || "unknown"}, first 80 bytes hex: ${buffer.subarray(0, 80).toString("hex")})`,
    );
  }
  if (data.error) {
    throw new Error(`OpenRouter returned an error: ${JSON.stringify(data.error).slice(0, 400)}`);
  }
  const choice = data.choices?.[0];
  const message = choice?.message;
  const imageUrl = extractImageUrlFromMessage(message);
  if (!imageUrl) {
    logger.warn(
      "[image-gen] OpenRouter response had no extractable image. model=%s finish_reason=%s shape=%s",
      request.model ?? "(default)",
      choice?.finish_reason ?? "(none)",
      JSON.stringify(message ?? data).slice(0, 800),
    );
    const content =
      message && typeof message === "object" && typeof (message as Record<string, unknown>).content === "string"
        ? ((message as Record<string, string>).content ?? "")
        : "";
    const messageKeys =
      message && typeof message === "object"
        ? Object.keys(message as Record<string, unknown>).join(",")
        : "(no message)";
    throw new Error(
      `No image data in OpenRouter response (finish_reason=${choice?.finish_reason ?? "none"}, message keys=[${messageKeys}], content="${content.slice(0, 200)}")`,
    );
  }

  return downloadImageUrl(imageUrl, request.privateImageResultOrigin, request.signal);
}

function geminiNativeImageEndpoint(baseUrl: string, request: ImageGenRequest) {
  const url = new URL(baseUrl);
  const model = request.model?.trim().replace(/^models\//, "");
  if (!model || !/^(?:gemini|nano-banana)-[\w.-]+$/i.test(model)) return null;
  const path = url.pathname.replace(/\/+$/, "");
  const explicit = /\/v1(?:beta)?\/models\/[^/]+:generateContent$/i.test(path);
  const linkApi = /^(?:(?:www|api|hk)\.)?linkapi\.ai$/i.test(url.hostname);
  const google = url.hostname === "generativelanguage.googleapis.com";
  const nativeBase = (google || linkApi) && path === "/v1beta";
  const defaultBase = path === "" || path === "/v1" || (google && path === "/v1beta/openai");
  // Existing custom parameters on a compatibility connection are written for Chat Completions.
  if (
    !explicit &&
    !nativeBase &&
    (!defaultBase || Object.keys(request.imageDefaults?.customParameters ?? {}).length || (!google && !linkApi))
  )
    return null;
  if (!explicit && url.protocol !== "https:") return null;
  const root = explicit ? path.replace(/\/models\/[^/]+:generateContent$/i, "") : "/v1beta";
  url.pathname = `${root}/models/${encodeURIComponent(model)}:generateContent`;
  url.search = "";
  url.hash = "";
  return { url, model, compatibilityFallback: linkApi && !explicit && !nativeBase };
}

function prepareGeminiNativeRequest(baseUrl: string, request: ImageGenRequest) {
  const endpoint = geminiNativeImageEndpoint(baseUrl, request);
  if (!endpoint) return null;
  const aspectRatio = imageAspectRatio(endpoint.model, request.width, request.height);
  const {
    generationConfig: camelConfig,
    generation_config: snakeConfig,
    ...customBody
  } = request.imageDefaults?.customParameters ?? {};
  const custom = camelConfig ?? snakeConfig;
  const { imageConfig: camelImage, image_config: snakeImage, ...customConfig } = isRecord(custom) ? custom : {};
  const customImage = isRecord(camelImage) ? camelImage : isRecord(snakeImage) ? snakeImage : {};
  const generationConfig = {
    ...(customConfig.response_modalities === undefined ? { responseModalities: ["IMAGE", "TEXT"] } : {}),
    ...customConfig,
    imageConfig: {
      ...(aspectRatio && customImage.aspect_ratio === undefined ? { aspectRatio } : {}),
      ...(aspectRatio && customImage.image_size === undefined && geminiImageSupportsTiers(endpoint.model)
        ? { imageSize: requestedImageTier(request.width, request.height) }
        : {}),
      ...customImage,
    },
  };
  const outputFormat = customConfig.responseFormat ?? customConfig.response_format;
  const outputImage = isRecord(outputFormat) && isRecord(outputFormat.image) ? outputFormat.image : undefined;
  const formatSize = outputImage?.imageSize ?? outputImage?.image_size;
  const size = customImage.image_size ?? generationConfig.imageConfig.imageSize;
  return { endpoint, generationConfig, customBody, requests4K: size === "4K" || formatSize === "IMAGE_SIZE_FOUR_K" };
}

async function generateGeminiImage(
  baseUrl: string,
  apiKey: string,
  request: ImageGenRequest,
  native: ReturnType<typeof prepareGeminiNativeRequest>,
  saveProviderFile?: SaveProviderImageFile,
): Promise<ImageGenResult | SavedImageGenResult> {
  const generateCompatible = () => {
    const aspectRatio = imageAspectRatio(request.model ?? "", request.width, request.height);
    const prompt =
      aspectRatio && !hasCustomImageSize(request)
        ? `${request.prompt}\n\nCompose the image in a ${aspectRatio} aspect ratio.`
        : request.prompt;
    return generateViaChatCompletions(baseUrl, apiKey, { ...request, prompt });
  };
  if (!native) return generateCompatible();

  const prompt = request.negativePrompt
    ? `${request.prompt}\n\nAvoid in the image: ${request.negativePrompt}`
    : request.prompt;
  const parts = [
    ...openAIReferenceImages(request).map((reference) => {
      const { mimeType, base64 } = decodeReferenceImage(reference);
      return { inlineData: { mimeType, data: base64 } };
    }),
    { text: prompt },
  ];
  const { endpoint, customBody, generationConfig } = native;
  const signal = imageRequestSignal(request);
  const body = { contents: [{ role: "user", parts }], ...customBody, generationConfig };
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/gemini] final request payload:\n%s",
    imagePayloadForLog(body),
  );
  const resp = await imageFetch(
    endpoint.url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(body),
      signal,
    },
    {
      allowLocal: request.allowLocalUrls,
      allowedOrigins: [endpoint.url.origin],
      streamMaxResponseBytes: saveProviderFile ? MAX_GEMINI_IMAGE_RESPONSE_BYTES : undefined,
    },
  );
  if (!resp.ok) {
    if (endpoint.compatibilityFallback && (resp.status === 404 || resp.status === 405)) {
      await resp.body?.cancel().catch(() => undefined);
      return generateCompatible();
    }
    const error = await (saveProviderFile ? readGeminiStreamError(resp) : resp.text()).catch(() => "Unknown error");
    throw new Error(`Gemini image generation failed (${resp.status}): ${sanitizeErrorText(error)}`);
  }
  if (saveProviderFile) {
    const responseBody = resp.body;
    try {
      return await saveProviderFile(async (stagePath) => {
        if (!responseBody) throw new Error("No image data in Gemini response");
        return streamGeminiImage(responseBody, stagePath, signal);
      }, signal);
    } finally {
      await responseBody?.cancel().catch(() => undefined);
    }
  }
  const image = findGeminiImageData((await resp.json()) as Parameters<typeof findGeminiImageData>[0]);
  if (!image) throw new Error("No image data in Gemini response");
  return imageResultFromBase64Field(image);
}

async function readGeminiStreamError(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return response.statusText;
  const decoder = new TextDecoder();
  let remaining = 2048;
  let text = "";
  try {
    while (remaining > 0) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value.subarray(0, remaining), { stream: true });
      remaining -= value.byteLength;
    }
    return text + decoder.decode() || response.statusText;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/** Compatibility endpoints may return the generated image as a markdown link. */
async function generateViaChatCompletions(
  baseUrl: string,
  apiKey: string,
  request: ImageGenRequest,
): Promise<ImageGenResult> {
  const url = chatCompletionsUrl(baseUrl);
  const messageContent = buildChatImageMessageContent(request);

  const resp = await imageFetch(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(
        withImageCustomParameters(
          request,
          {
            model: request.model || "nai-diffusion-4-5-full",
            messages: [{ role: "user", content: messageContent }],
            stream: false,
            temperature: 0.7,
          },
          "[debug/image/chat-completions] final request payload:\n%s",
        ),
      ),
      signal: imageRequestSignal(request),
    },
    { allowLocal: request.allowLocalUrls },
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    throw new Error(`Image generation via chat completions failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const data = (await resp.json()) as {
    choices?: Array<{ message?: unknown }>;
  };
  const message = data.choices?.[0]?.message;
  const imageUrl = extractImageUrlFromMessage(message);

  if (!imageUrl) {
    const content =
      message && typeof message === "object" && typeof (message as Record<string, unknown>).content === "string"
        ? ((message as Record<string, string>).content ?? "")
        : "";
    throw new Error(`No image URL found in proxy response: ${content.slice(0, 200)}`);
  }

  return downloadImageUrl(imageUrl, request.privateImageResultOrigin, request.signal);
}

// ComfyUI

/** Default minimal txt2img workflow for ComfyUI. */
const DEFAULT_COMFYUI_WORKFLOW: Record<string, unknown> = {
  "3": {
    class_type: "KSampler",
    inputs: {
      seed: "%seed%",
      steps: 20,
      cfg: 7,
      sampler_name: "euler_ancestral",
      scheduler: "normal",
      denoise: 1,
      model: ["4", 0],
      positive: ["6", 0],
      negative: ["7", 0],
      latent_image: ["5", 0],
    },
  },
  "4": {
    class_type: "CheckpointLoaderSimple",
    inputs: { ckpt_name: "%model%" },
  },
  "5": {
    class_type: "EmptyLatentImage",
    inputs: { width: "%width%", height: "%height%", batch_size: 1 },
  },
  "6": {
    class_type: "CLIPTextEncode",
    inputs: { text: "%prompt%", clip: ["4", 1] },
  },
  "7": {
    class_type: "CLIPTextEncode",
    inputs: { text: "%negative_prompt%", clip: ["4", 1] },
  },
  "8": {
    class_type: "VAEDecode",
    inputs: { samples: ["3", 0], vae: ["4", 2] },
  },
  "9": {
    class_type: "SaveImage",
    inputs: { filename_prefix: "marinara", images: ["8", 0] },
  },
};

const COMFYUI_OUTPUT_FILE_KEYS = ["gifs", "images"] as const;

interface ComfyUiOutputFile {
  filename: string;
  subfolder?: string;
  type?: string;
}

interface ComfyUiNodeOutput {
  images?: ComfyUiOutputFile[];
  gifs?: ComfyUiOutputFile[];
}

interface ComfyUiHistoryEntry {
  outputs?: Record<string, ComfyUiNodeOutput>;
  status?: Record<string, unknown>;
}

function collectComfyUiErrorFragments(value: unknown, fragments: string[] = []): string[] {
  if (typeof value === "string") {
    const clean = value.trim();
    if (clean) fragments.push(clean);
    return fragments;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    fragments.push(String(value));
    return fragments;
  }
  if (Array.isArray(value)) {
    for (const entry of value) collectComfyUiErrorFragments(entry, fragments);
    return fragments;
  }
  if (!isRecord(value)) return fragments;

  for (const key of ["exception_message", "message", "error", "details", "traceback"]) {
    collectComfyUiErrorFragments(value[key], fragments);
  }
  collectComfyUiErrorFragments(value.node_errors, fragments);
  return fragments;
}

function formatComfyUiError(value: unknown): string {
  const fragments = collectComfyUiErrorFragments(value);
  if (fragments.length > 0) return sanitizeErrorText(fragments.join("; "));
  try {
    const json = JSON.stringify(value);
    return typeof json === "string" ? sanitizeErrorText(json) : "";
  } catch {
    return "";
  }
}

function getComfyUiStatusError(status: unknown): string | null {
  if (!isRecord(status)) return null;
  const statusStr = typeof status.status_str === "string" ? status.status_str.toLowerCase() : "";
  if (statusStr !== "error") return null;
  return formatComfyUiError(status.messages ?? status);
}

function isComfyUiStatusComplete(status: unknown): boolean {
  if (!isRecord(status)) return false;
  const statusStr = typeof status.status_str === "string" ? status.status_str.toLowerCase() : "";
  return status.completed === true || statusStr === "success";
}

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

function resolveSeed(profile: ImageGenerationDefaultsProfile | null | undefined): number {
  return typeof profile?.seed === "number" && profile.seed >= 0 ? profile.seed : randomSeed();
}

export function resolveNovelAiDefaults(request: Pick<ImageGenRequest, "imageDefaults">): NovelAiDefaults {
  if (request.imageDefaults?.service === "novelai" && request.imageDefaults.novelai) {
    return { ...DEFAULT_NOVELAI_DEFAULTS, ...request.imageDefaults.novelai };
  }
  return DEFAULT_NOVELAI_DEFAULTS;
}

function resolveAutomatic1111Defaults(request: ImageGenRequest): Automatic1111Defaults {
  if (request.imageDefaults?.service === "automatic1111" && request.imageDefaults.automatic1111) {
    return request.imageDefaults.automatic1111;
  }
  return DEFAULT_AUTOMATIC1111_DEFAULTS;
}

function resolveComfyUiDefaults(request: ImageGenRequest): ComfyUiDefaults {
  if (request.imageDefaults?.service === "comfyui" && request.imageDefaults.comfyui) {
    return request.imageDefaults.comfyui;
  }
  return DEFAULT_COMFYUI_DEFAULTS;
}

function buildDefaultComfyUiWorkflow(defaults: ComfyUiDefaults): Record<string, unknown> {
  const workflow = JSON.parse(JSON.stringify(DEFAULT_COMFYUI_WORKFLOW)) as Record<string, unknown>;
  const samplerInputs = ((workflow["3"] as Record<string, unknown>)?.inputs ?? {}) as Record<string, unknown>;
  samplerInputs.steps = defaults.steps;
  samplerInputs.cfg = defaults.cfgScale;
  samplerInputs.sampler_name = defaults.sampler || DEFAULT_COMFYUI_DEFAULTS.sampler;
  samplerInputs.scheduler = defaults.scheduler || DEFAULT_COMFYUI_DEFAULTS.scheduler;
  samplerInputs.denoise = defaults.denoisingStrength;
  return workflow;
}

function replaceComfyUiPlaceholders(value: unknown, replacements: Record<string, string | number>): unknown {
  if (typeof value === "string") {
    const exactReplacement = replacements[value];
    if (exactReplacement !== undefined) return exactReplacement;

    return Object.entries(replacements).reduce(
      (resolved, [placeholder, replacement]) => resolved.replaceAll(placeholder, String(replacement)),
      value,
    );
  }

  if (Array.isArray(value)) {
    return value.map((item) => replaceComfyUiPlaceholders(item, replacements));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, replaceComfyUiPlaceholders(entry, replacements)]),
    );
  }

  return value;
}

async function uploadComfyReferenceImage(
  base: string,
  reference: string,
  signal?: AbortSignal,
  extraHeaders?: Record<string, string>,
): Promise<string> {
  const decoded = decodeReferenceImage(reference);
  const imageBytes = Buffer.from(decoded.base64, "base64");
  const hash = sha256Hex(imageBytes).slice(0, 16);
  const filename = `marinara-ref-${hash}.${decoded.ext}`;

  const formData = new FormData();
  formData.append("image", new Blob([imageBytes], { type: decoded.mimeType }), filename);
  formData.append("overwrite", "true");

  const resp = await fetchComfyUi(base, "/upload/image", (url) =>
    localImageBackendFetch(
      url,
      {
        method: "POST",
        body: formData,
        signal: imageRequestSignal({ signal }),
      },
      { headers: extraHeaders },
    ),
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    throw new Error(`ComfyUI reference image upload failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const result = (await resp.json()) as { name?: string };
  if (!result.name) {
    throw new Error("ComfyUI did not return a filename for the uploaded reference image");
  }
  return result.name;
}

function collectComfyReferenceImages(request: ImageGenRequest, defaults: ComfyUiDefaults): string[] {
  const references = [request.referenceImage, ...(request.referenceImages ?? [])]
    .filter((reference): reference is string => typeof reference === "string" && reference.trim().length > 0)
    .filter((reference, index, all) => all.indexOf(reference) === index)
    .slice(0, COMFYUI_MAX_REFERENCE_IMAGES);
  if (references.length > 0) return references;
  return defaults.uploadPlaceholderOnMissingReference ? [COMFYUI_PLACEHOLDER_REFERENCE_BASE64] : [];
}

async function generateComfyUI(baseUrl: string, request: ImageGenRequest, apiKey = ""): Promise<ImageGenResult> {
  const base = baseUrl.replace(/\/+$/, "");
  const extraHeaders = resolveLocalBackendHeaders(apiKey, request.imageDefaults?.customHeaders);
  const defaults = resolveComfyUiDefaults(request);
  const seed = resolveSeed(request.imageDefaults);
  const prompt = mergePromptPrefix(defaults.promptPrefix, request.prompt || "");
  const negativePrompt = mergeNegativePrompt(defaults.negativePromptPrefix, request.negativePrompt);

  // Parse custom workflow or use default
  let workflow: Record<string, unknown>;
  if (request.comfyWorkflow) {
    try {
      workflow = JSON.parse(request.comfyWorkflow) as Record<string, unknown>;
    } catch {
      throw new Error("Invalid ComfyUI workflow JSON");
    }
  } else {
    workflow = buildDefaultComfyUiWorkflow(defaults);
  }

  const replacements: Record<string, string | number> = {
    "%prompt%": prompt,
    "%negative_prompt%": negativePrompt,
    "%width%": request.width ?? 512,
    "%height%": request.height ?? 768,
    "%seed%": seed,
    "%steps%": defaults.steps,
    "%cfg%": defaults.cfgScale,
    "%cfg_scale%": defaults.cfgScale,
    "%scale%": defaults.cfgScale,
    "%sampler%": defaults.sampler,
    "%scheduler%": defaults.scheduler,
    "%denoise%": defaults.denoisingStrength,
    "%denoising_strength%": defaults.denoisingStrength,
    "%clip_skip%": defaults.clipSkip ?? 0,
  };
  Object.assign(replacements, buildComfyUiLoraWorkflowReplacements(defaults.loras));
  if (request.model) {
    replacements["%model%"] = request.model;
  }
  const workflowJson = JSON.stringify(workflow);
  const references = collectComfyReferenceImages(request, defaults);
  let placeholderUploadedName: string | undefined;
  for (let i = 0; i < references.length; i++) {
    const reference = references[i]!;
    const referenceBase64 = decodeReferenceImage(reference).base64;
    const imagePlaceholder = numberedComfyReferencePlaceholder("reference_image", i);
    const namePlaceholder = numberedComfyReferencePlaceholder("reference_image_name", i);

    replacements[imagePlaceholder] = referenceBase64;
    if (i === 0) replacements["%reference_image%"] = referenceBase64;

    if (workflowJson.includes(namePlaceholder) || (i === 0 && workflowJson.includes("%reference_image_name%"))) {
      const uploadedName = await uploadComfyReferenceImage(base, reference, request.signal, extraHeaders);
      if (reference === COMFYUI_PLACEHOLDER_REFERENCE_BASE64) placeholderUploadedName = uploadedName;
      replacements[namePlaceholder] = uploadedName;
      if (i === 0) replacements["%reference_image_name%"] = uploadedName;
    }
  }
  if (defaults.uploadPlaceholderOnMissingReference) {
    for (const index of findMissingComfyReferenceSlots(workflowJson, "reference_image", references.length)) {
      const placeholder = numberedComfyReferencePlaceholder("reference_image", index);
      logger.debug("Backfilled ComfyUI reference slot %s with the placeholder image", placeholder);
      replacements[placeholder] = COMFYUI_PLACEHOLDER_REFERENCE_BASE64;
    }
    for (const index of findMissingComfyReferenceSlots(workflowJson, "reference_image_name", references.length)) {
      const placeholder = numberedComfyReferencePlaceholder("reference_image_name", index);
      placeholderUploadedName ??= await uploadComfyReferenceImage(
        base,
        COMFYUI_PLACEHOLDER_REFERENCE_BASE64,
        request.signal,
        extraHeaders,
      );
      logger.debug("Backfilled ComfyUI reference slot %s with the uploaded placeholder", placeholder);
      replacements[placeholder] = placeholderUploadedName;
    }
  }
  const resolvedWorkflow = replaceComfyUiPlaceholders(workflow, replacements);

  // Queue the workflow. The prompt's id is ours (ComfyUI 0.3.57 and later keep it), so Stop can cancel a prompt
  // ComfyUI accepted before its answer arrived.
  const sendToComfy = (url: string, init: RequestInit) => localImageBackendFetch(url, init, { headers: extraHeaders });
  const ownPromptId = randomUUID();
  const queueJson = await cancelComfyUiPromptOnAbort(
    request.signal,
    base,
    ownPromptId,
    sendToComfy,
    async () => {
      const response = await fetchComfyUi(base, "/prompt", (url) =>
        sendToComfy(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: resolvedWorkflow, prompt_id: ownPromptId }),
          signal: imageRequestSignal(request),
        }),
      );
      if (!response.ok) {
        const errText = await response.text().catch(() => "Unknown error");
        throw new Error(`ComfyUI queue failed (${response.status}): ${sanitizeErrorText(errText)}`);
      }
      return (await response.json().catch(() => null)) as Record<string, unknown> | null;
    },
    { waitForQueueMs: COMFYUI_SUBMIT_CANCEL_WAIT_MS },
  );
  const promptId = typeof queueJson?.prompt_id === "string" ? queueJson.prompt_id.trim() : "";
  if (!promptId) {
    const details = formatComfyUiError(queueJson);
    throw new Error(`ComfyUI queue did not return a prompt_id${details ? `: ${details}` : ""}`);
  }

  // Poll for completion. Default is longer than most image requests so slow/editing workflows can finish.
  const pollTimeoutMs = Math.max(1000, COMFYUI_GEN_TIMEOUT_SECONDS * 1000);
  const pollStartedAt = Date.now();
  // Stop cancels the render in ComfyUI too, not only this wait for it.
  return cancelComfyUiPromptOnAbort(request.signal, base, promptId, sendToComfy, async () => {
    while (Date.now() - pollStartedAt < pollTimeoutMs) {
      await sleepWithAbort(1000, request.signal);

      const historyResp = await fetchComfyUi(base, `/history/${promptId}`, (url) =>
        localImageBackendFetch(url, { signal: imageRequestSignal(request) }, { headers: extraHeaders }),
      );
      if (!historyResp.ok) continue;

      const history = (await historyResp.json()) as Record<string, ComfyUiHistoryEntry>;

      const entry = history[promptId];
      const statusError = getComfyUiStatusError(entry?.status);
      if (statusError) throw new Error(`ComfyUI workflow failed: ${statusError}`);
      if (!entry?.outputs) {
        if (isComfyUiStatusComplete(entry?.status)) {
          throw new Error("ComfyUI workflow completed without image outputs.");
        }
        continue;
      }

      // Video Helper Suite's Video Combine reports animated WebP files as "gifs".
      for (const outputKey of COMFYUI_OUTPUT_FILE_KEYS) {
        for (const nodeOutput of Object.values(entry.outputs)) {
          const outputFiles = nodeOutput[outputKey];
          if (outputFiles && outputFiles.length > 0) {
            const img = outputFiles[0]!;
            const params = new URLSearchParams({
              filename: img.filename,
              subfolder: img.subfolder || "",
              type: img.type || "output",
            });

            const imgResp = await fetchComfyUi(base, `/view?${params}`, (url) =>
              localImageBackendFetch(url, { signal: imageRequestSignal(request) }, { headers: extraHeaders }),
            );
            if (!imgResp.ok) {
              throw new Error(`ComfyUI image fetch failed (${imgResp.status})`);
            }

            const arrayBuffer = await imgResp.arrayBuffer();
            const base64 = Buffer.from(arrayBuffer).toString("base64");
            const { mimeType, ext } = imageResultMetadata(img.filename, imgResp.headers.get("content-type"), base64);
            return { base64, mimeType, ext };
          }
        }
      }

      if (isComfyUiStatusComplete(entry.status)) {
        throw new Error("ComfyUI workflow completed without image outputs.");
      }
    }

    throw new GenerationTimeoutError("ComfyUI generation", pollTimeoutMs, { task: "image", setting: "comfyui" });
  });
}

// SwarmUI

export function swarmUiHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = apiKey.trim();
  if (token) headers.Cookie = `swarm_token=${encodeURIComponent(token)}`;
  return headers;
}

function swarmUiApiError(value: unknown): string | null {
  if (!isRecord(value)) return null;
  const error = typeof value.error === "string" ? value.error.trim() : "";
  const errorId = typeof value.error_id === "string" ? value.error_id.trim() : "";
  if (!error && !errorId) return null;
  return sanitizeErrorText(error || errorId);
}

async function createSwarmUiSession(base: string, apiKey: string, request: ImageGenRequest): Promise<string> {
  const extraHeaders = resolveLocalBackendHeaders(apiKey, request.imageDefaults?.customHeaders);
  const response = await localImageBackendFetch(`${base}/API/GetNewSession`, {
    method: "POST",
    headers: { ...extraHeaders, ...swarmUiHeaders(apiKey) },
    body: "{}",
    signal: imageRequestSignal(request),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`SwarmUI session request failed (${response.status}): ${sanitizeErrorText(text)}`);
  }

  let result: unknown;
  try {
    result = JSON.parse(text) as unknown;
  } catch {
    throw new Error("SwarmUI session request returned invalid JSON");
  }
  const apiError = swarmUiApiError(result);
  if (apiError) throw new Error(`SwarmUI API error: ${apiError}`);
  const sessionId = isRecord(result) && typeof result.session_id === "string" ? result.session_id.trim() : "";
  if (!sessionId) throw new Error("SwarmUI did not return a session_id");
  return sessionId;
}

export function buildSwarmUiGenerationBody(request: ImageGenRequest, sessionId: string): Record<string, unknown> {
  const defaults = resolveComfyUiDefaults(request);
  const seed = resolveSeed(request.imageDefaults);
  const prompt = mergePromptPrefix(defaults.promptPrefix, request.prompt || "");
  const negativePrompt = mergeNegativePrompt(defaults.negativePromptPrefix, request.negativePrompt);
  const model = request.model?.trim();
  const body: Record<string, unknown> = {
    session_id: sessionId,
    images: 1,
    donotsave: defaults.saveToBackend !== true,
    prompt,
    negativeprompt: negativePrompt,
    width: request.width ?? 512,
    height: request.height ?? 768,
    seed,
    steps: defaults.steps,
    cfgscale: defaults.cfgScale,
    sampler: defaults.sampler,
    scheduler: defaults.scheduler,
  };
  if (model) body.model = model;

  const workflowText = request.comfyWorkflow?.trim();
  if (!workflowText) {
    const loras = defaults.loras.filter((lora) => lora.model.trim());
    if (loras.length > 0) {
      body.loras = loras.map((lora) => lora.model).join(",");
      body.loraweights = loras.map((lora) => lora.strength).join(",");
    }
    const references = collectComfyReferenceImages(request, defaults);
    if (references.length > 0) {
      body.promptimages = references
        .map((reference) => {
          const { base64, mimeType } = decodeReferenceImage(reference);
          return `data:${mimeType};base64,${base64}`;
        })
        .join("|");
    }
    return body;
  }
  if (SWARMUI_FILE_NAME_SLOT.test(workflowText)) {
    throw new Error(
      "SwarmUI workflows must use %reference_image% placeholders; backend-local filename placeholders cannot be distributed safely.",
    );
  }

  let workflow: Record<string, unknown>;
  try {
    workflow = JSON.parse(workflowText) as Record<string, unknown>;
  } catch {
    throw new Error("Invalid ComfyUI workflow JSON");
  }
  const replacements: Record<string, string | number> = {
    "%prompt%": prompt,
    "%negative_prompt%": negativePrompt,
    "%width%": request.width ?? 512,
    "%height%": request.height ?? 768,
    "%seed%": seed,
    "%steps%": defaults.steps,
    "%cfg%": defaults.cfgScale,
    "%cfg_scale%": defaults.cfgScale,
    "%scale%": defaults.cfgScale,
    "%sampler%": defaults.sampler,
    "%scheduler%": defaults.scheduler,
    "%denoise%": defaults.denoisingStrength,
    "%denoising_strength%": defaults.denoisingStrength,
    "%clip_skip%": defaults.clipSkip ?? 0,
  };
  Object.assign(replacements, buildComfyUiLoraWorkflowReplacements(defaults.loras));
  if (model) replacements["%model%"] = model;

  const references = collectComfyReferenceImages(request, defaults);
  for (let index = 0; index < references.length; index++) {
    const base64 = decodeReferenceImage(references[index]!).base64;
    replacements[numberedComfyReferencePlaceholder("reference_image", index)] = base64;
    if (index === 0) replacements["%reference_image%"] = base64;
  }
  if (defaults.uploadPlaceholderOnMissingReference) {
    for (const index of findMissingComfyReferenceSlots(workflowText, "reference_image", references.length)) {
      replacements[numberedComfyReferencePlaceholder("reference_image", index)] = COMFYUI_PLACEHOLDER_REFERENCE_BASE64;
    }
  }

  body.comfyworkflowraw = JSON.stringify(replaceComfyUiPlaceholders(workflow, replacements));
  return body;
}

function redactSwarmUiWorkflowImages(workflowText: string, request: ImageGenRequest): string {
  const imageValues = [
    COMFYUI_PLACEHOLDER_REFERENCE_BASE64,
    ...collectComfyReferenceImages(request, resolveComfyUiDefaults(request)).map(
      (reference) => decodeReferenceImage(reference).base64,
    ),
  ];
  return [...new Set(imageValues)].reduce(
    (redacted, image) =>
      redacted.replaceAll(image, `[redacted image: ${Buffer.from(image, "base64").byteLength} bytes]`),
    workflowText,
  );
}

async function generateSwarmUiImageReference(
  base: string,
  apiKey: string,
  body: Record<string, unknown>,
  signal: AbortSignal,
  customHeaders?: Record<string, string>,
): Promise<string> {
  const socketUrl = new URL(`${base}/API/GenerateText2ImageWS`);
  if (socketUrl.protocol === "https:") socketUrl.protocol = "wss:";
  else if (socketUrl.protocol === "http:") socketUrl.protocol = "ws:";
  else throw new Error(`SwarmUI requires an HTTP or HTTPS base URL, received ${socketUrl.protocol}`);
  await validateOutboundUrl(socketUrl, {
    allowLocal: true,
    allowedProtocols: ["wss:", "ws:"],
    flagName: "IMAGE_LOCAL_URLS_ENABLED",
  });

  return new Promise<string>((resolve, reject) => {
    const images = new Map<number, string>();
    const discarded = new Set<number>();
    const socket = openWebSocketWithHeaders(socketUrl, {
      ...resolveLocalBackendHeaders(apiKey, customHeaders),
      ...swarmUiHeaders(apiKey),
    });
    let settled = false;

    const closeSocket = () => {
      try {
        socket.close();
      } catch {
        // The connection may have failed before the opening handshake completed.
      }
    };
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", abort);
      closeSocket();
      if (error) {
        reject(error);
        return;
      }
      const image = [...images.entries()]
        .filter(([index]) => !discarded.has(index))
        .sort(([left], [right]) => left - right)[0]?.[1];
      if (!image) {
        reject(new Error("SwarmUI completed without an image output"));
        return;
      }
      resolve(image);
    };
    const abort = () => {
      finish(signal.reason instanceof Error ? signal.reason : new Error("SwarmUI generation aborted"));
    };

    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) {
      abort();
      return;
    }

    socket.addEventListener("open", () => {
      if (!settled) socket.send(JSON.stringify(body));
    });
    socket.addEventListener("message", (event) => {
      if (typeof event.data !== "string") {
        finish(new Error("SwarmUI generation returned a non-text WebSocket message"));
        return;
      }
      if (utf8ByteLength(event.data) > MAX_IMAGE_RESPONSE_BYTES) {
        finish(new Error("SwarmUI generation returned an oversized WebSocket message"));
        return;
      }
      let message: unknown;
      try {
        message = JSON.parse(event.data) as unknown;
      } catch {
        finish(new Error("SwarmUI generation returned invalid JSON"));
        return;
      }
      const apiError = swarmUiApiError(message);
      if (apiError) {
        finish(new Error(`SwarmUI API error: ${apiError}`));
        return;
      }
      if (!isRecord(message)) return;
      if (typeof message.image === "string" && message.image.trim()) {
        const index = Number.parseInt(String(message.batch_index ?? images.size), 10);
        const resolvedIndex = Number.isNaN(index) ? images.size : index;
        if (!images.has(resolvedIndex) && images.size >= SWARMUI_MAX_TRACKED_IMAGES) {
          finish(new Error("SwarmUI generation returned too many image messages"));
          return;
        }
        images.set(resolvedIndex, message.image.trim());
      }
      if (Array.isArray(message.discard_indices)) {
        for (const index of message.discard_indices) {
          if (typeof index === "number" && Number.isInteger(index)) discarded.add(index);
        }
      }
      if (message.socket_intention === "close") finish();
    });
    socket.addEventListener("error", () => finish(new Error("SwarmUI WebSocket connection failed")));
    socket.addEventListener("close", () => {
      if (!settled) finish(images.size > 0 ? undefined : new Error("SwarmUI WebSocket closed before completion"));
    });
  });
}

async function generateSwarmUI(baseUrl: string, apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  const base = baseUrl.replace(/\/+$/, "");
  const sessionId = await createSwarmUiSession(base, apiKey, request);
  const body = buildSwarmUiGenerationBody(request, sessionId);
  const debugBody: Record<string, unknown> = { ...body, session_id: "[session]" };
  if (debugBody.promptimages) debugBody.promptimages = "[reference images]";
  if (typeof debugBody.comfyworkflowraw === "string") {
    debugBody.comfyworkflowraw = redactSwarmUiWorkflowImages(debugBody.comfyworkflowraw, request);
  }
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/swarmui] final request payload:\n%s",
    imagePayloadForLog(debugBody),
  );
  const imageReference = await generateSwarmUiImageReference(
    base,
    apiKey,
    body,
    imageRequestSignal(request),
    request.imageDefaults?.customHeaders,
  );
  if (imageReference.startsWith("data:")) return decodeImageDataUrl(imageReference);
  const imageUrl = new URL(imageReference, `${base}/`);
  // A saved image on the SwarmUI server sits behind the same auth as its API; any
  // other origin keeps the headerless result-URL policy so credentials stay home.
  if (imageUrl.origin !== new URL(base).origin) {
    return downloadImageUrl(imageUrl.toString(), request.privateImageResultOrigin, request.signal);
  }
  const response = await localImageBackendFetch(
    imageUrl,
    { headers: swarmUiHeaders(apiKey), signal: imageRequestSignal(request) },
    { headers: resolveLocalBackendHeaders(apiKey, request.imageDefaults?.customHeaders) },
  );
  return imageResultFromDownload(response, imageUrl.toString());
}

// AUTOMATIC1111 / SD Web UI / Forge

async function generateAutomatic1111(
  baseUrl: string,
  request: ImageGenRequest,
  serviceHint?: string,
  apiKey = "",
): Promise<ImageGenResult> {
  const base = baseUrl.replace(/\/+$/, "");
  const isDrawThings = serviceHint?.trim().toLowerCase() === "drawthings";
  const defaults = resolveAutomatic1111Defaults(request);
  const editInputs = request.editMode
    ? await prepareImageEditInputs(
        request.sourceImage!,
        request.maskImage,
        isDrawThings ? "drawthings" : "automatic1111",
      )
    : null;
  const useImg2Img = !!(editInputs || request.referenceImage || request.referenceImages?.length);

  const body: Record<string, unknown> = {
    prompt: mergePromptPrefix(defaults.promptPrefix, request.prompt),
    negative_prompt: mergeNegativePrompt(defaults.negativePromptPrefix, request.negativePrompt),
    width: editInputs?.width ?? request.width ?? 512,
    height: editInputs?.height ?? request.height ?? 768,
    steps: defaults.steps,
    seed: readValidSeedNumber(request.seedOverride) ?? resolveSeed(request.imageDefaults),
    sampler_name: defaults.sampler || DEFAULT_AUTOMATIC1111_DEFAULTS.sampler,
  };

  if (isDrawThings) {
    // Draw Things' /sdapi/v1/txt2img diverges from A1111: it uses `guidance_scale`
    // (not `cfg_scale`), `batch_count` (not `n_iter`/`batch_size`), and rejects
    // unknown keys like `override_settings`, `scheduler`, and `restore_faces`.
    // Model / LoRA selection is driven by the Draw Things UI state, not the request.
    body.guidance_scale = defaults.cfgScale;
    body.batch_count = 1;
  } else {
    body.cfg_scale = defaults.cfgScale;
    body.batch_size = 1;
    body.n_iter = 1;
    body.restore_faces = defaults.restoreFaces;
    if (request.model) {
      // llama-swap-compatible SDAPI routers need a top-level model id before
      // A1111/Forge receive the request. Keep override_settings for native
      // checkpoint switching below.
      body.model = request.model;
    }
    if (defaults.scheduler) {
      body.scheduler = defaults.scheduler;
    }
    const overrideSettings: Record<string, unknown> = {};
    if (request.model) {
      overrideSettings.sd_model_checkpoint = request.model;
    }
    if (defaults.clipSkip) {
      overrideSettings.CLIP_stop_at_last_layers = defaults.clipSkip;
    }
    if (Object.keys(overrideSettings).length > 0) {
      body.override_settings = overrideSettings;
    }
  }

  if (useImg2Img) {
    const rawInit =
      editInputs?.imageBase64 ??
      decodeReferenceImage((request.referenceImage ?? request.referenceImages?.[0]) as string).base64;
    // Draw Things rejects img2img if init_images dimensions don't match the requested
    // width/height exactly. A1111/Forge auto-resize internally; Draw Things does not.
    const initImage = isDrawThings
      ? await resizeBase64ToExactSize(rawInit, body.width as number, body.height as number)
      : rawInit;
    // A resize above turns see-through pixels black.
    body.init_images = [await fillSeeThroughPixels(initImage, 255)];
    body.denoising_strength = editInputs ? (request.strength ?? 0.7) : defaults.denoisingStrength;
    if (editInputs?.maskBase64) {
      body.mask = editInputs.maskBase64;
      body.inpainting_mask_invert = 0;
      body.inpaint_full_res = false;
      body.mask_blur = 0;
    }
  }

  const endpoint = useImg2Img ? `${base}/sdapi/v1/img2img` : `${base}/sdapi/v1/txt2img`;
  const label = isDrawThings ? "Draw Things" : "AUTOMATIC1111";
  logDebugOverride(
    request.debugMode === true,
    "[debug/image/automatic1111] final request payload:\n%s",
    imagePayloadForLog({
      ...body,
      ...(body.init_images ? { init_images: "[source image]" } : {}),
      ...(body.mask ? { mask: "[mask image]" } : {}),
    }),
  );

  const resp = await localImageBackendFetch(
    endpoint,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: imageRequestSignal(request),
    },
    { headers: resolveLocalBackendHeaders(apiKey, request.imageDefaults?.customHeaders) },
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "Unknown error");
    throw new Error(`${label} generation failed (${resp.status}): ${sanitizeErrorText(errText)}`);
  }

  const data = (await resp.json()) as { images?: string[] };
  const b64 = data.images?.[0];
  if (!b64) {
    const hint = isDrawThings ? " (check that a model is selected in Draw Things and the API server port matches)" : "";
    throw new Error(`No image data in ${label} response${hint}`);
  }

  return {
    base64: b64,
    mimeType: "image/png",
    ext: "png",
    ...(editInputs ? { requestSize: { width: editInputs.width, height: editInputs.height } } : {}),
  };
}
