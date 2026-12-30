import { decryptCustomHeaders } from "../../utils/stored-secrets.js";
import {
  inferImageSource,
  inferVideoSource,
  normalizeVideoGenerationProfile,
  VIDEO_DEFAULTS_STORAGE_KEY,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { avatarImageService } from "../avatars/generation/generation-context.js";
import { imageConnectionTakesReferencePicture, type ImageGenRequest } from "../image/image-generation.js";
import { resolveConnectionImageDefaults, resolveConnectionImageQuality } from "../image/image-generation-defaults.js";
import type { VideoGenerationRequest } from "../video/video-generation.js";
import { resolveBaseUrl } from "./connection-base-url.js";

const DEFAULT_ATLAS_CLOUD_VIDEO_MODEL = "google/veo3.1/text-to-video";

type ImageFallbackStore = {
  getFallbackForImageGeneration(): Promise<any | null>;
};

type VideoFallbackStore = {
  getFallbackForVideoGeneration(): Promise<any | null>;
};

function resolveConnectionVideoDefaults(connection: { defaultParameters?: unknown }) {
  let root = connection.defaultParameters;
  if (typeof root === "string") {
    try {
      root = JSON.parse(root) as unknown;
    } catch {
      return null;
    }
  }
  if (!root || typeof root !== "object" || Array.isArray(root)) return null;
  return normalizeVideoGenerationProfile((root as Record<string, unknown>)[VIDEO_DEFAULTS_STORAGE_KEY]).profile;
}

export async function resolveImageConnectionFallback(
  connections: ImageFallbackStore,
  primaryConnectionId: string | null | undefined,
): Promise<NonNullable<ImageGenRequest["fallback"]> | undefined> {
  const connection = await connections.getFallbackForImageGeneration();
  if (!connection || connection.id === primaryConnectionId) return undefined;
  const baseUrl = resolveBaseUrl(connection);
  if (!baseUrl) return undefined;
  const model = String(connection.model ?? "").trim();
  const imageGenerationSource = String(connection.imageGenerationSource ?? "").trim();
  const imageService = String(connection.imageService ?? "").trim();
  const explicitSource = imageGenerationSource || imageService;
  const source = explicitSource || inferImageSource(model, baseUrl);
  return {
    connectionId: connection.id,
    connectionName: String(connection.name ?? "").trim() || connection.id,
    provider: String(connection.provider ?? "image_generation"),
    source: model || source,
    baseUrl,
    apiKey: connection.apiKey || "",
    serviceHint: String(connection.imageService ?? connection.imageGenerationSource ?? source),
    model,
    imageEndpointId: connection.imageEndpointId || undefined,
    comfyWorkflow: connection.comfyuiWorkflow || undefined,
    imageDefaults: resolveConnectionImageDefaults(connection),
    quality: resolveConnectionImageQuality(connection),
    ...(imageGenerationSource ? { imageGenerationSource } : {}),
    ...(imageService ? { imageService } : {}),
  };
}

/** Whether a saved connection makes pictures and sends reference pictures to its model. */
export function drawsWithReferencePictures(connection: any): boolean {
  return (
    connection?.provider === "image_generation" && imageConnectionTakesReferencePicture(avatarImageService(connection))
  );
}

type NamesReferenceConnection = {
  id?: string | null;
  name?: string | null;
  imageReferenceConnectionId?: string | null;
};
type KeyedConnections = { getWithKey(id: string): Promise<any | null> };

/** The other connection `connection` names for reference pictures, while that one may be used and takes them. */
export async function usableReferenceConnection(
  connections: KeyedConnections,
  connection: NamesReferenceConnection,
): Promise<any | null> {
  const targetId = connection.imageReferenceConnectionId;
  if (!targetId || targetId === connection.id) return null;
  const target = await connections.getWithKey(targetId);
  return drawsWithReferencePictures(target) ? target : null;
}

/**
 * The connection that draws a request with reference pictures: the one `connection` names for them, or `connection`
 * itself when it names none or one that can't. One step only, the other connection's own choice is never followed.
 * Ask before the prompt is compiled: the drawing connection's model, defaults, style, fallback and name all apply.
 */
export async function resolveReferenceImageConnection<T extends NamesReferenceConnection>(
  connections: KeyedConnections,
  connection: T,
): Promise<T> {
  const target = await usableReferenceConnection(connections, connection);
  if (target) return target;
  const targetId = connection.imageReferenceConnectionId;
  if (targetId && targetId !== connection.id) {
    logger.warn(
      "[image] Connection %s keeps its pictures with references: the connection set for them can't be used or takes none",
      connection.name || connection.id,
    );
  }
  return connection;
}

export async function resolveVideoConnectionFallback(
  connections: VideoFallbackStore,
  primaryConnectionId: string | null | undefined,
): Promise<NonNullable<VideoGenerationRequest["fallback"]> | undefined> {
  const connection = await connections.getFallbackForVideoGeneration();
  if (!connection || connection.id === primaryConnectionId) return undefined;
  const baseUrl = resolveBaseUrl(connection);
  if (!baseUrl) return undefined;
  const model = String(connection.model ?? "").trim();
  const explicitSource = String(connection.videoGenerationSource ?? connection.videoService ?? "").trim();
  const source = explicitSource || inferVideoSource(model, baseUrl);
  const videoDefaults = resolveConnectionVideoDefaults(connection);
  const comfyDefaults = videoDefaults?.comfyui;
  return {
    connectionId: connection.id,
    connectionName: String(connection.name ?? "").trim() || connection.id,
    source,
    baseUrl,
    apiKey: connection.apiKey || "",
    serviceHint:
      source === "swarmui" ? "swarmui" : String(connection.videoService ?? connection.videoGenerationSource ?? source),
    model,
    comfyWorkflow: connection.comfyuiWorkflow || undefined,
    comfyLoras: comfyDefaults?.loras ?? [],
    customHeaders: decryptCustomHeaders(videoDefaults?.customHeaders),
    fps: comfyDefaults?.fps,
    // An Atlas Cloud request with no model runs the default model, so its saved options apply.
    atlasModelOptions: videoDefaults?.atlas.modelOptions[model || DEFAULT_ATLAS_CLOUD_VIDEO_MODEL],
  };
}
