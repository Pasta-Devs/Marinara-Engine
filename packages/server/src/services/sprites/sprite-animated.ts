// Animated sprite expressions
// Short expression clips drawn with a video connection and turned into looping GIF sprites with ffmpeg.
import {
  base64ToBytes,
  bytesToBase64,
  clampVideoDuration,
  createDefaultVideoGenerationProfile,
  inferVideoSource,
  normalizeVideoGenerationProfile,
  normalizeVideoGenerationUserSettings,
  VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MAX,
  VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MIN,
  VIDEO_DEFAULTS_STORAGE_KEY,
  VIDEO_GENERATION_SETTINGS_KEY,
} from "@marinara-engine/shared";
import { execFile } from "node:child_process";
import { writeFile, rm, readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { getFfmpegCommandSetting, getSpriteAnimatedFfmpegTimeoutMs } from "../../config/runtime-config.js";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { isAllowedImageBuffer } from "../../utils/security.js";
import { decryptCustomHeaders } from "../../utils/stored-secrets.js";
import { resolveVideoConnectionFallback } from "../generation/media-connection-fallback.js";
import { findExecutableOnPath } from "../image/background-remover.service.js";
import { getSharp } from "../image/sharp-runtime.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { createPromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import {
  generateVideo,
  resolveVideoReferencePublicUploadOptions,
  type VideoReferenceImage,
} from "../video/video-generation.js";
import { extractBase64ImageData, normalizeLocalImagePath, resolveReferenceImageBase64 } from "./sprite-files.js";
import { withSpriteGenerationDeadline, type ConnectionsStorage, type StoredConnection } from "./sprite-generation.js";
import {
  ANIMATED_EXPRESSION_ASPECT_RATIO,
  animatedSpritePromptReviewId,
  buildAnimatedExpressionPrompt,
  readSpritePromptOverrides,
  withVideoNegativePrompt,
  type SpriteGenerateAnimatedBody,
} from "./sprite-prompts.js";

const execFileAsync = promisify(execFile);

const ANIMATED_EXPRESSION_GIF_WIDTH = 512;
const ANIMATED_EXPRESSION_GIF_FPS = 12;
const ANIMATED_EXPRESSION_FFMPEG_TIMEOUT_MS = getSpriteAnimatedFfmpegTimeoutMs();

type VideoGenerationConnection = {
  id: string;
  baseUrl?: string | null;
  apiKey?: string | null;
  model?: string | null;
  videoGenerationSource?: string | null;
  videoService?: string | null;
  comfyuiWorkflow?: string | null;
  defaultParameters?: string | null;
};

function getStoredVideoDefaults(raw: unknown) {
  const root = parseJsonRecord(raw);
  return normalizeVideoGenerationProfile(root[VIDEO_DEFAULTS_STORAGE_KEY]).profile;
}

function resolveVideoConnection(connection: VideoGenerationConnection) {
  const videoDefaults = connection.defaultParameters
    ? getStoredVideoDefaults(connection.defaultParameters)
    : createDefaultVideoGenerationProfile();
  const explicitVideoSource = connection.videoGenerationSource || connection.videoService || "";
  const source =
    explicitVideoSource ||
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
  const isXaiVideo = source === "xai" || serviceHint === "xai";
  const isGoogleVeoVideo = source === "google_veo" || serviceHint === "google_veo";
  const isNanoGptVideo = source === "nanogpt";
  const isOpenRouterVideo = !isNanoGptVideo && (source === "openrouter" || serviceHint === "openrouter");
  const isAtlasVideo = source === "atlas" || serviceHint === "atlas";
  const isSeedanceVideo = source === "seedance" || serviceHint === "seedance";
  const isSwarmUiVideo = source === "swarmui" || serviceHint === "swarmui";
  const isComfyUiVideo = source === "comfyui" || serviceHint === "comfyui" || isSwarmUiVideo;
  return {
    source,
    serviceHint,
    baseUrl:
      connection.baseUrl ||
      (isXaiVideo
        ? "https://api.x.ai/v1"
        : isGoogleVeoVideo
          ? "https://generativelanguage.googleapis.com/v1beta"
          : isNanoGptVideo
            ? "https://nano-gpt.com/api"
            : isOpenRouterVideo
              ? "https://openrouter.ai/api/v1"
              : isAtlasVideo
                ? "https://api.atlascloud.ai/api/v1"
                : isSeedanceVideo
                  ? "https://api.seedance2.ai"
                  : isSwarmUiVideo
                    ? "http://127.0.0.1:7801"
                    : isComfyUiVideo
                      ? "http://127.0.0.1:8188"
                      : "https://generativelanguage.googleapis.com/v1beta"),
    model:
      connection.model ||
      (isXaiVideo
        ? "grok-imagine-video-1.5"
        : isGoogleVeoVideo
          ? "veo-3.1-generate-preview"
          : isNanoGptVideo
            ? ""
            : isOpenRouterVideo
              ? "google/veo-3.1"
              : isAtlasVideo
                ? "google/veo3.1/text-to-video"
                : isSeedanceVideo
                  ? "seedance-2-0"
                  : isComfyUiVideo
                    ? ""
                    : "gemini-omni-flash-preview"),
    resolution: isXaiVideo
      ? videoDefaults.xai.resolution
      : isGoogleVeoVideo
        ? videoDefaults.googleVeo.resolution
        : isNanoGptVideo
          ? videoDefaults.openrouter.resolution
          : isOpenRouterVideo
            ? videoDefaults.openrouter.resolution
            : isAtlasVideo
              ? videoDefaults.atlas.resolution
              : isSeedanceVideo
                ? videoDefaults.seedance.resolution
                : isComfyUiVideo
                  ? videoDefaults.comfyui.resolution
                  : undefined,
    comfyWorkflow: connection.comfyuiWorkflow || undefined,
    comfyLoras: isComfyUiVideo ? videoDefaults.comfyui.loras : [],
    comfyFps: isComfyUiVideo ? videoDefaults.comfyui.fps : undefined,
    customHeaders: decryptCustomHeaders(videoDefaults.customHeaders),
    atlasModelOptions: isAtlasVideo
      ? videoDefaults.atlas.modelOptions[connection.model?.trim() || "google/veo3.1/text-to-video"]
      : undefined,
    publicReferenceUpload: resolveVideoReferencePublicUploadOptions(isSeedanceVideo, videoDefaults.seedance),
  };
}

export function resolveFfmpegCommand(): string {
  const configured = getFfmpegCommandSetting();
  if (configured) return configured;
  const found = findExecutableOnPath("ffmpeg");
  if (found) return found;
  throw new Error(
    "Animated expression GIF conversion requires ffmpeg. Install ffmpeg and make it available on PATH, or set FFMPEG_PATH.",
  );
}

async function convertMp4ToGif(input: Buffer): Promise<Buffer> {
  const ffmpeg = resolveFfmpegCommand();
  const tempDir = await mkdtemp(join(tmpdir(), "marinara-animated-expression-"));
  const inputPath = join(tempDir, "input.mp4");
  const palettePath = join(tempDir, "palette.png");
  const outputPath = join(tempDir, "output.gif");
  try {
    await writeFile(inputPath, input);
    await execFileAsync(
      ffmpeg,
      [
        "-y",
        "-i",
        inputPath,
        "-vf",
        `fps=${ANIMATED_EXPRESSION_GIF_FPS},scale=${ANIMATED_EXPRESSION_GIF_WIDTH}:-1:flags=lanczos,palettegen=max_colors=96`,
        palettePath,
      ],
      { timeout: ANIMATED_EXPRESSION_FFMPEG_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024 },
    );
    await execFileAsync(
      ffmpeg,
      [
        "-y",
        "-i",
        inputPath,
        "-i",
        palettePath,
        "-filter_complex",
        `fps=${ANIMATED_EXPRESSION_GIF_FPS},scale=${ANIMATED_EXPRESSION_GIF_WIDTH}:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3`,
        "-loop",
        "0",
        outputPath,
      ],
      { timeout: ANIMATED_EXPRESSION_FFMPEG_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024 },
    );
    return await readFile(outputPath);
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function resolveVideoReferenceImage(input?: string): Promise<VideoReferenceImage | null> {
  const base64 = resolveReferenceImageBase64(input);
  if (!base64) return null;
  const trimmedInput = input?.trim() ?? "";
  const normalizedInputPath = normalizeLocalImagePath(trimmedInput);
  const referenceUrl = /^https?:\/\//i.test(trimmedInput)
    ? trimmedInput
    : normalizedInputPath.startsWith("/api/") || normalizedInputPath.startsWith("/sprites/")
      ? normalizedInputPath
      : null;
  const buffer = base64ToBytes(extractBase64ImageData(base64));
  const info = isAllowedImageBuffer(buffer);
  if (info?.mimeType === "image/png" || info?.mimeType === "image/jpeg") {
    return { base64: bytesToBase64(buffer), mimeType: info.mimeType, url: referenceUrl };
  }
  if (info) {
    const sharp = await getSharp();
    const png = await sharp(buffer, { limitInputPixels: false }).png().toBuffer();
    return { base64: bytesToBase64(png), mimeType: "image/png", url: referenceUrl };
  }
  return null;
}

/** The video prompts an animated expression request would send, one per expression, for the user to review first.
 *  `body.appearance` must not be blank (the route checks it). */
export async function previewAnimatedExpressionPrompts(
  db: DB,
  body: SpriteGenerateAnimatedBody,
  expressions: string[],
) {
  const videoSettings = normalizeVideoGenerationUserSettings(
    await createAppSettingsStorage(db).get(VIDEO_GENERATION_SETTINGS_KEY),
  );
  const durationSeconds = clampVideoDuration(
    body.durationSeconds,
    videoSettings.animatedExpressionClipDurationSeconds,
    VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MIN,
    VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MAX,
  );
  const promptOverridesStorage = createPromptOverridesStorage(db);
  const promptOverrides = readSpritePromptOverrides(body.promptOverrides);
  const appearance = body.appearance!.trim();
  const items = await Promise.all(
    expressions.map(async (expression) => {
      const prompt = await buildAnimatedExpressionPrompt({
        promptOverridesStorage,
        promptOverrides,
        appearance,
        expression,
        durationSeconds,
        noBackground: body.noBackground === true || body.nativeTransparentPng === true,
      });
      return {
        id: animatedSpritePromptReviewId(expression),
        kind: "sprite",
        title: `Animated expression: ${expression.replace(/_/g, " ")}`,
        prompt: prompt.prompt,
        negativePrompt: prompt.negativePrompt,
        width: ANIMATED_EXPRESSION_GIF_WIDTH,
        height: Math.round((ANIMATED_EXPRESSION_GIF_WIDTH * 16) / 9),
      };
    }),
  );
  return { items };
}

/** Reads what an animated expression request needs and returns its generation, which runs under the sprite
 *  deadline. `body.appearance` must not be blank (the route checks it). */
export async function prepareAnimatedExpressions(
  db: DB,
  body: SpriteGenerateAnimatedBody,
  conn: StoredConnection,
  connections: ConnectionsStorage,
  expressions: string[],
) {
  const videoSettings = normalizeVideoGenerationUserSettings(
    await createAppSettingsStorage(db).get(VIDEO_GENERATION_SETTINGS_KEY),
  );
  const durationSeconds = clampVideoDuration(
    body.durationSeconds,
    videoSettings.animatedExpressionClipDurationSeconds,
    VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MIN,
    VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MAX,
  );
  const promptOverridesStorage = createPromptOverridesStorage(db);
  const promptOverrides = readSpritePromptOverrides(body.promptOverrides);
  const appearance = body.appearance!.trim();
  const rawRefs = body.referenceImages?.length
    ? body.referenceImages
    : body.referenceImage
      ? [body.referenceImage]
      : [];
  let referenceImage: VideoReferenceImage | null = null;
  for (const ref of rawRefs) {
    referenceImage = await resolveVideoReferenceImage(ref);
    if (referenceImage) break;
  }
  const resolved = resolveVideoConnection(conn as unknown as VideoGenerationConnection);
  const videoFallback = await resolveVideoConnectionFallback(connections, conn.id);

  return () =>
    withSpriteGenerationDeadline(
      (async () => {
        const cells: Array<{ expression: string; base64: string; mimeType: "image/gif" }> = [];
        const failedExpressions: Array<{ expression: string; error: string }> = [];

        for (const expression of expressions) {
          try {
            const prompt = await buildAnimatedExpressionPrompt({
              promptOverridesStorage,
              promptOverrides,
              appearance,
              expression,
              durationSeconds,
              noBackground: body.noBackground === true || body.nativeTransparentPng === true,
            });
            const video = await generateVideo(
              resolved.source,
              resolved.baseUrl,
              (conn as VideoGenerationConnection).apiKey || "",
              resolved.serviceHint,
              {
                prompt: withVideoNegativePrompt(prompt),
                model: resolved.model,
                durationSeconds,
                aspectRatio: ANIMATED_EXPRESSION_ASPECT_RATIO,
                resolution: resolved.resolution,
                comfyWorkflow: resolved.comfyWorkflow,
                comfyLoras: resolved.comfyLoras,
                customHeaders: resolved.customHeaders,
                fps: resolved.comfyFps,
                atlasModelOptions: resolved.atlasModelOptions,
                referenceImage,
                publicReferenceUpload: resolved.publicReferenceUpload,
                fallback: videoFallback,
              },
            );
            const gif = await convertMp4ToGif(Buffer.from(video.base64, "base64"));
            cells.push({
              expression,
              base64: bytesToBase64(gif),
              mimeType: "image/gif",
            });
          } catch (expressionErr: any) {
            const msg = String(expressionErr?.message || "Generation failed")
              .replace(/<[^>]*>/g, "")
              .slice(0, 300);
            logger.warn(expressionErr, 'Animated expression "%s" generation failed; skipping', expression);
            failedExpressions.push({ expression, error: msg });
          }
        }

        if (cells.length === 0) {
          const allFailedError = new Error("All animated expression generations failed");
          (allFailedError as Error & { failedExpressions?: typeof failedExpressions }).failedExpressions =
            failedExpressions;
          throw allFailedError;
        }

        return {
          sheetBase64: "",
          cells,
          ...(failedExpressions.length > 0 ? { failedExpressions } : {}),
        };
      })(),
    );
}
