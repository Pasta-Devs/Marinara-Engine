import { z } from "zod";
import type {
  CapabilityGalleryImageAnimationInput,
  CapabilityVideoConnectionInfo,
  VideoGenerationResult,
  VideoReferenceImage,
} from "@marinara-engine/shared";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import type { DB } from "../../db/connection.js";
import { logDebugOverride } from "../../lib/logger.js";
import { normalizeVideoPromptInstructionsText } from "../generation/image-prompt-instructions.js";
import { resolveVideoConnectionFallback } from "../generation/media-connection-fallback.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { ChatVideoError } from "../video/chat-video-generation.js";
import { resolveGameVideoRuntime, type GameVideoRuntime } from "../video/game-video-runtime.js";
import { resolveSceneVideoPrompt } from "../video/scene-video-prompt-review.js";
import { generateVideo, readVideoModelFit, resolveVideoRequestDuration } from "../video/video-generation.js";
import { readGalleryReferenceImage } from "../../platform/capability-gallery-reference-image.js";

const SHORTEST_REQUEST_SECONDS = 1;
const LONGEST_REQUEST_SECONDS = 60;
const LONGEST_PROMPT = 20_000;

const inputSchema = z.object({
  connectionId: z.string().trim().min(1).max(200),
  galleryImageId: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(1).max(LONGEST_PROMPT),
  durationSeconds: z.number().int().min(SHORTEST_REQUEST_SECONDS).max(LONGEST_REQUEST_SECONDS).optional(),
  aspectRatio: z.enum(["16:9", "9:16"]).optional(),
  loop: z.boolean().default(false),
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
  return {
    minSeconds: clipSeconds(SHORTEST_REQUEST_SECONDS),
    maxSeconds: clipSeconds(LONGEST_REQUEST_SECONDS),
    promptMaxLength: Math.min(runtime.promptLimits.finalPrompt ?? LONGEST_PROMPT, LONGEST_PROMPT),
    startsFromPicture: model.startsFromPicture,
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
    ...(input.loop ? { lastFrameImage: referenceImage } : {}),
    queue: true,
    connectionKey: input.connectionId,
    signal: input.signal,
    debugMode: input.debugMode,
    fallback: await resolveVideoConnectionFallback(connections, input.connectionId),
  });
}
