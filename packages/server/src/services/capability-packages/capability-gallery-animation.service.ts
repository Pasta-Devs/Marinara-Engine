import { z } from "zod";
import type { CapabilityGalleryImageAnimationInput, VideoGenerationResult } from "@marinara-engine/shared";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import type { DB } from "../../db/connection.js";
import { logDebugOverride } from "../../lib/logger.js";
import { resolveVideoConnectionFallback } from "../generation/media-connection-fallback.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { ChatVideoError } from "../video/chat-video-generation.js";
import { resolveGameVideoRuntime } from "../video/game-video-runtime.js";
import { resolveSceneVideoPrompt } from "../video/scene-video-prompt-review.js";
import { generateVideo, resolveVideoRequestDuration } from "../video/video-generation.js";
import { readGalleryReferenceImage } from "../../platform/capability-gallery-reference-image.js";

const inputSchema = z.object({
  connectionId: z.string().trim().min(1).max(200),
  galleryImageId: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(1).max(20_000),
  durationSeconds: z.number().int().min(1).max(60).optional(),
  aspectRatio: z.enum(["16:9", "9:16"]).optional(),
  loop: z.boolean().default(false),
  debugMode: z.boolean().default(false),
  signal: z.instanceof(AbortSignal).optional(),
});

/** Resolve host-owned credentials and artwork; packages receive only the generated MP4 bytes. */
export async function animateCapabilityGalleryImage(
  db: DB,
  value: CapabilityGalleryImageAnimationInput,
  generate: typeof generateVideo = generateVideo,
): Promise<VideoGenerationResult> {
  const input = inputSchema.parse(value);
  input.signal?.throwIfAborted();
  const connections = createConnectionsStorage(db);
  const connection = await connections.getWithKey(input.connectionId);
  if (!connection) throw new ChatVideoError(404, "Video generation connection not found");
  if (connection.provider !== "video_generation")
    throw new ChatVideoError(400, "The selected connection is not a video generation connection.");
  const runtime = resolveGameVideoRuntime(connection);
  const referenceImage = await readGalleryReferenceImage(db, input, runtime);
  input.signal?.throwIfAborted();
  const durationSeconds = resolveVideoRequestDuration(runtime.source, runtime.serviceHint, {
    durationSeconds: Math.min(
      runtime.maxDurationSeconds,
      Math.max(runtime.minDurationSeconds, input.durationSeconds ?? runtime.activeDefaults.durationSeconds),
    ),
    referenceImage,
    resolution: runtime.resolution,
  });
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
