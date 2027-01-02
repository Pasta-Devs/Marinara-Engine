import { z } from "zod";
import type {
  CapabilityGalleryImageAnimationInput,
  CapabilityVideoConnectionInfo,
  VideoCharacterImage,
  VideoGenerationResult,
  VideoReferenceImage,
} from "@marinara-engine/shared";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import type { DB } from "../../db/connection.js";
import { logDebugOverride, logger } from "../../lib/logger.js";
import { normalizeVideoPromptInstructionsText } from "../generation/image-prompt-instructions.js";
import { resolveVideoConnectionFallback } from "../generation/media-connection-fallback.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { ChatVideoError, toVideoReferenceImage } from "../video/chat-video-generation.js";
import { resolveGameVideoRuntime, type GameVideoRuntime } from "../video/game-video-runtime.js";
import { resolveSceneVideoPrompt } from "../video/scene-video-prompt-review.js";
import { generateVideo, readVideoModelFit, resolveVideoRequestDuration } from "../video/video-generation.js";
import { maxImageBytes, readGalleryReferenceImage } from "../../platform/capability-gallery-reference-image.js";

const SHORTEST_REQUEST_SECONDS = 1;
const LONGEST_REQUEST_SECONDS = 60;
const LONGEST_PROMPT = 20_000;
const MOST_CHARACTER_PICTURES = 10;

const pictureSchema = z.string().trim().min(1);
const inputSchema = z.object({
  connectionId: z.string().trim().min(1).max(200),
  galleryImageId: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(1).max(LONGEST_PROMPT),
  durationSeconds: z.number().int().min(SHORTEST_REQUEST_SECONDS).max(LONGEST_REQUEST_SECONDS).optional(),
  aspectRatio: z.enum(["16:9", "9:16"]).optional(),
  loop: z.boolean().default(false),
  lastFrameImage: pictureSchema.optional(),
  characterImages: z
    .array(z.object({ name: z.string().trim().min(1), image: pictureSchema }))
    .max(MOST_CHARACTER_PICTURES)
    .default([]),
  debugMode: z.boolean().default(false),
  signal: z.instanceof(AbortSignal).optional(),
});

async function readVideoConnection(connections: ReturnType<typeof createConnectionsStorage>, connectionId: string) {
  const connection = await connections.getWithKey(connectionId);
  if (!connection) throw new ChatVideoError(404, "Video generation connection not found");
  if (connection.provider !== "video_generation")
    throw new ChatVideoError(400, "The selected connection is not a video generation connection.");
  return connection;
}

/** A picture a package sent along with the gallery one. The clip is made without one that can't be read or is too large. */
async function readSentPicture(picture: string, kind: string): Promise<VideoReferenceImage | null> {
  try {
    const base64 = picture.replace(/^data:[^,]+,/u, "");
    if ((base64.length / 4) * 3 > maxImageBytes) throw new ChatVideoError(400, "The picture is over 20 MB.");
    return await toVideoReferenceImage(base64);
  } catch (err) {
    logger.warn(err, "[capability-gallery-animation] Left out a %s that can't go with this clip", kind);
    return null;
  }
}

/** The length to ask the service for, for a clip of `seconds` that starts from a picture. */
function resolveClipSeconds(runtime: GameVideoRuntime, seconds: number, referenceImage: VideoReferenceImage): number {
  return resolveVideoRequestDuration(runtime.source, runtime.serviceHint, {
    durationSeconds: runtime.fitDuration(seconds),
    model: runtime.model,
    referenceImage,
    resolution: runtime.resolution,
  });
}

/** What a saved connection makes of animateCapabilityGalleryImage's requests; its key, address and model stay here. */
export async function describeCapabilityVideoConnection(
  db: DB,
  connectionId: string,
): Promise<CapabilityVideoConnectionInfo> {
  const id = inputSchema.shape.connectionId.parse(connectionId);
  const connection = await readVideoConnection(createConnectionsStorage(db), id);
  const model = await readVideoModelFit(resolveGameVideoRuntime(connection));
  // Only now, because the lookup above may have brought newer limits for the model than the built-in ones.
  const runtime = resolveGameVideoRuntime(connection);
  const clipSeconds = (seconds: number) =>
    model.fitSeconds(resolveClipSeconds(runtime, seconds, { base64: "", mimeType: "image/png" }));
  const maxSeconds = clipSeconds(LONGEST_REQUEST_SECONDS);
  return {
    minSeconds: clipSeconds(SHORTEST_REQUEST_SECONDS),
    maxSeconds,
    promptMaxLength: Math.min(runtime.promptLimits.finalPrompt ?? LONGEST_PROMPT, LONGEST_PROMPT),
    startsFromPicture: model.startsFromPicture,
    endsOnPicture: model.pictures.lastFrame,
    characterPictures: Math.min(model.pictures.people, MOST_CHARACTER_PICTURES),
    maxSecondsWithPictures: Math.min(maxSeconds, model.pictures.maxSeconds ?? maxSeconds),
    instructions: normalizeVideoPromptInstructionsText(connection.videoPromptInstructions),
  };
}

/** Resolve host-owned credentials and artwork; packages receive only the generated MP4 bytes. */
export async function animateCapabilityGalleryImage(
  db: DB,
  value: CapabilityGalleryImageAnimationInput,
  generate: typeof generateVideo = generateVideo,
): Promise<VideoGenerationResult> {
  const input = inputSchema.parse(value);
  input.signal?.throwIfAborted();
  const connections = createConnectionsStorage(db);
  const runtime = resolveGameVideoRuntime(await readVideoConnection(connections, input.connectionId));
  const referenceImage = await readGalleryReferenceImage(db, input, runtime);
  const lastFrameImage = input.lastFrameImage
    ? await readSentPicture(input.lastFrameImage, "last frame")
    : input.loop
      ? referenceImage
      : null;
  const characterImages: VideoCharacterImage[] = [];
  for (const { name, image } of input.characterImages) {
    const picture = await readSentPicture(image, "character picture");
    if (picture) characterImages.push({ ...picture, name });
  }
  input.signal?.throwIfAborted();
  const durationSeconds = resolveClipSeconds(
    runtime,
    input.durationSeconds ?? runtime.activeDefaults.durationSeconds,
    referenceImage,
  );
  const prompt = resolveSceneVideoPrompt({
    generatedPrompt: input.prompt,
    maxPromptLength: runtime.promptLimits.finalPrompt,
  });
  logDebugOverride(
    input.debugMode || isDebugAgentsEnabled(),
    "[debug/capability-gallery-animation] Prompt sent to video provider:\n%s",
    prompt,
  );
  return generate(runtime.source, runtime.baseUrl, runtime.apiKey, runtime.serviceHint, {
    prompt,
    model: runtime.model,
    durationSeconds,
    aspectRatio: input.aspectRatio ?? runtime.activeDefaults.aspectRatio,
    resolution: runtime.resolution,
    comfyWorkflow: runtime.comfyWorkflow,
    comfyLoras: runtime.comfyLoras,
    customHeaders: runtime.customHeaders,
    fps: runtime.comfyFps,
    atlasModelOptions: runtime.atlasModelOptions,
    publicReferenceUpload: runtime.publicReferenceUpload,
    referenceImage,
    ...(lastFrameImage ? { lastFrameImage } : {}),
    ...(characterImages.length > 0 ? { characterImages } : {}),
    queue: true,
    connectionKey: input.connectionId,
    signal: input.signal,
    debugMode: input.debugMode,
    fallback: await resolveVideoConnectionFallback(connections, input.connectionId),
  });
}
