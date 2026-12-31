// Which image connection a chat gallery picture uses, what its model accepts, and the refusal the gallery services
// throw for their routes to answer.
import { resolveImageBackend, type ChatImageGenerationRecord } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { resolveNovelAiCharacterPromptLimit, supportsNovelAiCharacterPrompts } from "../image/character-prompts.js";
import { resolveIllustratorImageConnectionId } from "../generation/illustrator-background-generation.js";
import { resolveReferenceImageConnection } from "../generation/media-connection-fallback.js";
import { logger } from "../../lib/logger.js";
import { parseJsonRecord, trimmedStringOrNull } from "../../utils/large-json.js";
import { resolveSelfieImageConnectionId, selfieFollowsImagesDefault } from "@marinara-engine/shared";

export class GalleryImageRequestError extends Error {
  constructor(
    readonly statusCode: 400 | 404 | 500 | 502,
    message: string,
  ) {
    super(message);
    this.name = "GalleryImageRequestError";
  }
}

export async function resolveGalleryImageConnection(db: DB, chatMode: string, metadata: Record<string, unknown>) {
  const agents = createAgentsStorage(db);
  const connections = createConnectionsStorage(db);
  const illustrator = await agents.getByType("illustrator").catch((err) => {
    logger.warn(err, "[gallery/generate-image] Failed to read Illustrator settings");
    return null;
  });
  // Conversation has no Illustrator: its pictures use the chat's image connection, as `/selfie` does.
  const configuredId =
    chatMode === "conversation"
      ? (trimmedStringOrNull(metadata.imageGenConnectionId) ?? "")
      : resolveIllustratorImageConnectionId(
          chatMode,
          metadata,
          parseJsonRecord(illustrator?.settings).imageConnectionId,
        );
  let connection = configuredId ? await connections.getWithKey(configuredId) : null;
  if (configuredId && connection?.provider !== "image_generation") {
    connection = null;
  }
  if (configuredId && !connection) {
    logger.warn(
      "[gallery/generate-image] Image connection %s could not be resolved; using the default Images connection",
      configuredId,
    );
  }
  connection ??= await connections.getDefaultForImageGeneration();
  return { connection, connections };
}

export function resolveGalleryImageTarget(connection: {
  model: string | null;
  baseUrl: string | null;
  imageGenerationSource?: string | null;
  imageService?: string | null;
}) {
  const imageModel = connection.model || "";
  const imageSource = connection.imageGenerationSource || imageModel;
  return {
    imageModel,
    imageBaseUrl: connection.baseUrl || "https://image.pollinations.ai",
    imageSource,
    imageServiceHint: connection.imageService || imageSource,
  };
}

export function resolveGalleryCaptionLimit({
  imageModel,
  imageBaseUrl,
  imageSource,
  imageServiceHint,
}: ReturnType<typeof resolveGalleryImageTarget>): number {
  return supportsNovelAiCharacterPrompts({ baseUrl: imageBaseUrl, model: imageModel }) &&
    resolveImageBackend(imageSource, imageBaseUrl, imageServiceHint, imageModel) === "novelai"
    ? resolveNovelAiCharacterPromptLimit(imageModel)
    : 0;
}

export function galleryCaptionLimitError(limit: number, count: number): string | null {
  return limit > 0 && count > limit
    ? `This NovelAI model accepts up to ${limit} character prompts. Clear the extra character prompts or select another image model.`
    : null;
}

/** What a regenerate knows about the picture it draws again: who drew it, and the reference pictures it sends. */
export type RegeneratedPicture = Partial<Pick<ChatImageGenerationRecord, "connectionId" | "references">>;

function sendsReferences(references: RegeneratedPicture["references"]): boolean {
  return (
    !!references &&
    (references.characterIds.length > 0 ||
      !!references.personaId ||
      !!references.locationImageId ||
      !!references.lorebookImagePaths?.length ||
      !!references.wardrobeImagePaths?.length)
  );
}

/**
 * The connection that draws a picture again: the picked one, else the one that drew it, both as they are (#12129: the
 * record already names the connection for pictures with references). Only without either is it chosen like a new
 * picture's, so one that sends references goes to the connection the chat's names for them.
 */
export async function resolveRegenerationImageConnection(
  db: DB,
  connections: ReturnType<typeof createConnectionsStorage>,
  chatMode: string,
  metadata: Record<string, unknown>,
  selectedId: string | undefined,
  picture: RegeneratedPicture | null | undefined,
) {
  const preferredId = selectedId ?? picture?.connectionId;
  const preferred = preferredId ? await connections.getWithKey(preferredId) : null;
  if (preferred?.provider === "image_generation") return preferred;
  if (selectedId) return null;

  // Conversation selfies use the image connection configured for the chat.
  const conversationId =
    chatMode === "conversation"
      ? resolveSelfieImageConnectionId(
          metadata,
          selfieFollowsImagesDefault(metadata) ? (await connections.getDefaultForImageGeneration())?.id : null,
        ) || null
      : null;
  const conversation = conversationId ? await connections.getWithKey(conversationId) : null;
  const inherited =
    conversation?.provider === "image_generation"
      ? conversation
      : (await resolveGalleryImageConnection(db, chatMode, metadata)).connection;
  return inherited && sendsReferences(picture?.references)
    ? resolveReferenceImageConnection(connections, inherited)
    : inherited;
}
