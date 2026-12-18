import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  createGroupSchema,
  updateGroupSchema,
  createPersonaGroupSchema,
  updatePersonaGroupSchema,
  PROFESSOR_MARI_ID,
  GREETING_IMAGE_BAKE_MAX_PER_REQUEST,
  recordOrEmpty,
} from "@marinara-engine/shared";
import type { CardLibrary } from "@marinara-engine/shared";
import {
  createCharactersStorage,
  UnreadableCardVersionError,
  withCardUpdateQueue,
  withPersonaUpdateQueue,
} from "../services/storage/characters.storage.js";
import { createCharacterCatalog } from "../services/storage/character-catalog.js";
import { registerLibraryTrashPurger } from "../services/storage/library-trash.js";
import { cardSpriteExportSize, copyCardSprites } from "../platform/card-media-files.js";
import { spriteDirectory } from "../services/sprites/sprite-catalog.js";
import { embeddedBookInStep } from "../services/lorebook/character-book-sync.js";
import { personaWriteFromEncoded } from "../services/personas/persona-card-storage.js";
import { createCharacterGalleryStorage } from "../services/storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../services/storage/persona-gallery.storage.js";
import { readGalleryTagPayload } from "../services/image/gallery-tag-payload.js";
import { GREETING_IMAGE_BAKE_RATE_LIMIT } from "../middleware/rate-limit.js";
import {
  ConversationCallVideoClipAvatarMismatchError,
  ConversationCallVideoClipNotFoundError,
  ConversationCallVideoClipTrimError,
  ConversationCallVideoClipUploadError,
  ConversationCallVideoGenerationInProgressError,
  deleteConversationCallCharacterVideoClip,
  deleteConversationCallCustomVideoClip,
  updateConversationCallCharacterVideoClipTrim,
  updateConversationCallCustomVideoClipTrim,
  uploadConversationCallCharacterVideoClip,
} from "../services/conversation/call-character-videos.service.js";
import { streamExportZip, toByteStream } from "../utils/export-stream.js";
import { sendValidatedMediaFile } from "../utils/media-file-security.js";
import { logger } from "../lib/logger.js";
import { parseLibraryPageQuery } from "../utils/list-pagination.js";
import {
  CARD_FIELD_OUTPUT_LIMIT,
  cardFieldGenerationSchema,
  generateCardField,
} from "../services/generation/card-field-generation.js";
import { generateWardrobeItem, wardrobeItemGenerationSchema } from "../services/generation/wardrobe-item-generation.js";
import { clearEmbeddedLorebookFromCharacter } from "../services/lorebook/character-book-sync.js";
import { createReplyFallbackNotifier } from "./generate/fallback-notification.js";
import { AvatarStorageError } from "../services/avatars/storage.js";
import { entityImageEditRoutes } from "./entity-image-edit.routes.js";
import { notFound } from "../utils/not-found.js";
import { CardFolderConflictError } from "../services/storage/card-library-folders.js";
import {
  ALLOWED_GALLERY_EXTS,
  isMultipartFileTruncated,
  isUnsafePathSegment,
  labelFromUploadedClipFilename,
  readMultipartStringField,
  uploadExtension,
} from "../platform/card-media-files.js";
import { CardRefusal } from "../services/characters/card-refusal.js";
import { parseTrackerCardColorsWrite } from "../services/characters/card-extensions.js";
import {
  createCard,
  createPersonaCard,
  deleteCard,
  purgeCard,
  personaApi,
  saveCard,
  updatePersonaCard,
  uploadCardAvatar,
  uploadPersonaAvatar,
  writeCardTrackerCardColors,
  writePersonaTrackerCardColors,
} from "../services/characters/card-writes.js";
import {
  bakeGreetingImages,
  deleteCardGalleryImage,
  getCardGalleryImage,
  listCardClips,
  listCardGallery,
  openCardGalleryPicture,
  openUploadedVideo,
  parseConversationCallClipKind,
  readCharacterDisplayName,
  removeCardSceneClip,
  removeUploadedVideo,
  replaceCardGalleryImage,
  restoreCardGalleryOriginal,
  saveCardGalleryUpload,
  saveUploadedVideo,
  useGalleryImageAsAvatar,
} from "../services/characters/card-media.js";
import {
  describeAvatarPromptWriter,
  generateAvatarImage,
  previewAvatarGeneration,
  type AvatarGenerationBody,
} from "../services/characters/avatar-generation.js";
import {
  generateCharacterSummary,
  generateConvoProfileText,
  runEditorGeneration,
  type CharacterSummaryRequest,
  type ConvoProfileRequest,
  type EditorGenerationConnection,
} from "../services/characters/card-text-generation.js";
import { bulkEditCardTags, findDuplicateCards } from "../services/characters/card-library-maintenance.js";
import { embedLorebookInCard, importEmbeddedLorebook } from "../services/characters/embedded-lorebook.js";
import {
  buildCardPngBuffer,
  cardBulkExport,
  cardExportDownload,
  personaBulkExport,
  personaExportDownload,
  streamNativeExport,
  type CardBulkExportFormat,
  type CardExportDownload,
  type ExportFormat,
} from "../services/characters/card-export.js";

const ALLOWED_GALLERY_VIDEO_EXTS = new Set([".mp4", ".webm", ".mov"]);
const CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES = 250 * 1024 * 1024;
const ALLOWED_CALL_VIDEO_CLIP_UPLOAD_EXTS = new Set([".mp4"]);
const renameCardVersionSchema = z.object({ version: z.string().trim().min(1).max(100) });
const bakeGreetingImagesSchema = z.object({
  urls: z.array(z.string()).min(1).max(GREETING_IMAGE_BAKE_MAX_PER_REQUEST),
  bakedImages: z
    .array(z.object({ url: z.string(), file: z.string().min(1).max(255) }))
    .max(GREETING_IMAGE_BAKE_MAX_PER_REQUEST)
    .default([]),
});
type UploadedMultipartFile = NonNullable<Awaited<ReturnType<FastifyRequest["file"]>>>;

/** The service's answer, or its refusal sent with the status and body the route answered with before (#10605). */
function answer<T>(reply: FastifyReply, result: T | CardRefusal) {
  return result instanceof CardRefusal ? reply.status(result.status).send(result.body) : result;
}

/** A single card download: the Content-Disposition name first, then the Compatible card or the native stream. */
async function sendCardExport(reply: FastifyReply, file: CardExportDownload) {
  reply.header("Content-Disposition", `attachment; filename="${file.filename}"`);
  if ("compatible" in file) return reply.send(file.compatible);
  const nativeExport = await file.native();
  return reply.type("application/json; charset=utf-8").send(toByteStream(streamNativeExport(nativeExport)));
}

class CallVideoClipUploadTooLargeError extends Error {
  constructor() {
    super("Video call clip uploads must be 250 MB or smaller.");
  }
}

async function readCallVideoClipUploadBuffer(data: UploadedMultipartFile) {
  try {
    const buffer = await data.toBuffer();
    if (buffer.length > CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES || isMultipartFileTruncated(data)) {
      throw new CallVideoClipUploadTooLargeError();
    }
    return buffer;
  } catch (error) {
    if (error instanceof CallVideoClipUploadTooLargeError) throw error;
    if (isMultipartFileTruncated(data) || (error as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
      throw new CallVideoClipUploadTooLargeError();
    }
    throw error;
  }
}

function isRouteTrimSecondValue(value: unknown): value is number | null | undefined {
  return value === undefined || value === null || (typeof value === "number" && Number.isFinite(value));
}

/** One door onto the card media routes: the card door (`/:id/...`) or the persona door (`/personas/:id/...`). */
type CardDoor = {
  prefix: "" | "/personas";
  /** "persona" on the persona door: a card in another library is "not found" there (today's getPersona guard). */
  library?: "persona";
  /** What the door passed where the twins differ only by "character" vs "persona". */
  kind: "character" | "persona";
  notFound: "Character not found" | "Persona not found";
  /** `/api/characters/${id}` or `/api/characters/personas/${id}`: the URL base inside answers. */
  urlBase: (id: string) => string;
};

export async function charactersRoutes(app: FastifyInstance) {
  await entityImageEditRoutes(app);
  const storage = createCharactersStorage(app.db);
  const catalog = createCharacterCatalog(app.db);
  const characterGallery = createCharacterGalleryStorage(app.db);
  const personaGallery = createPersonaGalleryStorage(app.db);

  // Characters

  /**
   * The card library a list route reads (#10015): `?library=persona` lists persona cards through the same
   * routes as characters. Missing means "character", so callers from before D4 see no change. Anything else is
   * refused, never silently read as the character library.
   */
  function readLibraryQuery(value: unknown, reply: FastifyReply): CardLibrary | null {
    if (value === undefined || value === "character") return "character";
    if (value === "persona") return "persona";
    void reply.code(400).send({ error: 'library must be "character" or "persona"' });
    return null;
  }

  app.get<{
    Querystring: {
      library?: string;
      includeBuiltIn?: string;
      limit?: string;
      offset?: string;
      search?: string;
      sort?: string;
      favoriteFilter?: string;
    };
  }>("/", async (req, reply) => {
    const library = readLibraryQuery(req.query.library, reply);
    if (!library) return reply;
    // #9114: every response is one bounded page. The unpaged branch returned the whole library as a single
    // JSON string, and a 21k-card library passed V8's string ceiling, so the request failed with an
    // invalid-length error before any bytes were written. Callers that want the library drain the pages.
    return storage.listPage({
      library,
      includeBuiltIn: req.query.includeBuiltIn === "true",
      ...parseLibraryPageQuery(req.query),
    });
  });

  app.get<{
    Querystring: {
      library?: string;
      includeBuiltIn?: string;
      limit?: string;
      offset?: string;
      search?: string;
      sort?: string;
      favoriteFilter?: string;
      tag?: string | string[];
      tagMode?: string;
      excludeTag?: string | string[];
      tagMatch?: string;
      untagged?: string;
      searchIn?: string;
      folder?: string;
      view?: string;
    };
  }>("/catalog", async (req, reply) => {
    const library = readLibraryQuery(req.query.library, reply);
    if (!library) return reply;
    const page = parseLibraryPageQuery(req.query);
    const list = (value: string | string[] | undefined) => (value === undefined ? [] : [value].flat());
    const folder = typeof req.query.folder === "string" ? req.query.folder : undefined;
    // The open folders of a nested tree (#10402) come as one comma-separated list of ids.
    if (folder?.includes(",") && folder.split(",").some((id) => !id || id === "none" || id === "any"))
      return reply.code(400).send({ error: 'folder must be "none", "any", or one or more comma-separated folder ids' });
    return catalog.list({
      library,
      view: req.query.view === "summary" ? "summary" : undefined,
      includeBuiltIn: req.query.includeBuiltIn === "true",
      limit: page.limit,
      offset: page.offset,
      search: page.search,
      sort: page.sort,
      favoriteFilter: page.favoriteFilter,
      tags: list(req.query.tag),
      tagMode: req.query.tagMode === "all" ? "all" : "any",
      excludeTags: list(req.query.excludeTag),
      tagMatch: req.query.tagMatch === "all" ? "all" : "any",
      untagged: req.query.untagged === "true",
      searchIn: req.query.searchIn === "names" || req.query.searchIn === "descriptions" ? req.query.searchIn : "all",
      folder,
    });
  });

  app.get<{ Querystring: { includeBuiltIn?: string; library?: string } }>("/catalog/tags", async (req, reply) => {
    const library = readLibraryQuery(req.query.library, reply);
    if (!library) return reply;
    return catalog.tags(req.query.includeBuiltIn === "true", library);
  });

  app.get<{ Querystring: { includeBuiltIn?: string } }>("/catalog/tag-counts", async (req) =>
    catalog.tagCounts(req.query.includeBuiltIn === "true"),
  );

  app.post<{ Body: { ids?: unknown } }>("/summaries", async (req) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((id): id is string => typeof id === "string") : [];
    return storage.listSummariesByIds(ids);
  });

  // Library maintenance: duplicate finder and bulk tag edits

  app.get("/duplicates", async () => findDuplicateCards(app.db));

  app.post("/bulk-tags", async (req, reply) => answer(reply, await bulkEditCardTags(app.db, req.body, req.log)));

  // The editor wands (card fields, wardrobe items #10461) use the summary connection policy, without saving the
  // generated draft. A closed request aborts the model call; the client words the output-limit error itself.
  const runEditorWand = async (
    kind: "character" | "persona",
    id: string,
    reply: FastifyReply,
    label: string,
    run: (connection: EditorGenerationConnection, signal: AbortSignal) => Promise<unknown>,
  ) => {
    const controller = new AbortController();
    const onClose = () => {
      if (!reply.raw.writableFinished) controller.abort(new Error(`${label} cancelled`));
    };
    reply.raw.once("close", onClose);
    if (reply.raw.destroyed) onClose();
    try {
      const body = await runEditorGeneration(app.db, kind, id, controller.signal, run);
      if (body instanceof CardRefusal) return answer(reply, body);
      return reply.send(body);
    } catch (error) {
      if (controller.signal.aborted || reply.raw.destroyed) return;
      logger.error(error, `${label} failed`);
      const code = (error as { code?: unknown } | null)?.code;
      return reply.status(502).send({
        error: error instanceof Error ? error.message : `${label} failed`,
        ...(code === CARD_FIELD_OUTPUT_LIMIT ? { code } : {}),
      });
    } finally {
      reply.raw.off("close", onClose);
    }
  };

  for (const kind of ["character", "persona"] as const) {
    const prefix = kind === "persona" ? "/personas/:id" : "/:id";
    app.post<{ Params: { id: string }; Body: unknown }>(`${prefix}/card-field/generate`, async (req, reply) => {
      const parsed = cardFieldGenerationSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: "Invalid card field generation request", issues: parsed.error.issues });
      }
      return runEditorWand(kind, req.params.id, reply, "Card field generation", async (connection, signal) => ({
        text: await generateCardField({ kind, entityId: req.params.id, ...parsed.data, connection, signal }),
      }));
    });
    app.post<{ Params: { id: string }; Body: unknown }>(`${prefix}/wardrobe-item/generate`, async (req, reply) => {
      const parsed = wardrobeItemGenerationSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply
          .status(400)
          .send({ error: "Invalid wardrobe item generation request", issues: parsed.error.issues });
      }
      return runEditorWand(kind, req.params.id, reply, "Wardrobe item generation", (connection, signal) =>
        generateWardrobeItem({ kind, entityId: req.params.id, request: parsed.data, connection, signal }),
      );
    });
  }

  app.post<{ Params: { id: string }; Body: CharacterSummaryRequest }>("/:id/summary/generate", async (req, reply) =>
    answer(reply, await generateCharacterSummary(app.db, req.params.id, req.body)),
  );

  /** Generates an editable Conversation profile field from character-card data. */
  app.post<{ Params: { id: string }; Body: ConvoProfileRequest }>("/:id/convo-profile/generate", async (req, reply) =>
    answer(reply, await generateConvoProfileText(app.db, req.params.id, req.body)),
  );

  app.get<{ Querystring: { connectionId?: string; promptModeId?: string } }>(
    "/avatar-generation/prompt-writer",
    async (req, reply) =>
      answer(reply, await describeAvatarPromptWriter(app.db, req.query.connectionId, req.query.promptModeId)),
  );

  app.post("/avatar-generation/preview", async (req, reply) =>
    answer(reply, await previewAvatarGeneration(app.db, req.body as AvatarGenerationBody)),
  );

  app.post("/avatar-generation", async (req, reply) =>
    answer(
      reply,
      await generateAvatarImage(app.db, req.body as AvatarGenerationBody, createReplyFallbackNotifier(reply)),
    ),
  );

  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const char = await storage.getById(req.params.id);
    if (!char) return notFound(reply, "Character not found");
    return char;
  });

  /**
   * Move a card to the other library (#10015). It keeps its id, history, gallery and chats; the
   * library lists it in the new place. Professor Mari stays a character.
   */
  app.post<{ Params: { id: string }; Body: { library?: unknown } }>("/:id/move", async (req, reply) => {
    const library = req.body?.library;
    if (library !== "character" && library !== "persona") {
      return reply.code(400).send({ error: 'library must be "character" or "persona"' });
    }
    if (req.params.id === PROFESSOR_MARI_ID) {
      return reply.code(400).send({ error: "Professor Mari stays in the character library." });
    }
    try {
      const moved = await withPersonaUpdateQueue(req.params.id, () =>
        storage.moveCardToLibrary(req.params.id, library),
      );
      if (!moved) return notFound(reply, "Card not found");
      return moved;
    } catch (error) {
      if (error instanceof CardFolderConflictError || error instanceof AvatarStorageError) {
        return reply.code(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.get<{ Params: { id: string } }>("/:id/versions", async (req, reply) => {
    const char = await storage.getById(req.params.id);
    if (!char) return notFound(reply, "Character not found");
    return storage.listVersions(req.params.id);
  });

  app.post<{ Params: { id: string; versionId: string } }>("/:id/versions/:versionId/restore", async (req, reply) => {
    // On the card's queue: a save that read the card before the restore can't write over it afterwards.
    let restored;
    try {
      restored = await withCardUpdateQueue(req.params.id, () =>
        storage.restoreVersion(req.params.id, req.params.versionId),
      );
    } catch (error) {
      if (error instanceof UnreadableCardVersionError) return reply.status(409).send({ error: error.message });
      throw error;
    }
    if (!restored) return notFound(reply, "Character version not found");
    return restored;
  });

  /**
   * Create a card in either library (#10015, one door). `library: "persona"` starts from every persona default and
   * runs the persona codec, as `POST /personas` does; colours are checked for both libraries.
   */
  app.post("/", async (req, reply) => answer(reply, await createCard(app.db, req.body)));

  app.patch<{ Params: { id: string } }>("/:id", async (req, reply) =>
    answer(reply, await saveCard(app.db, req.params.id, req.body)),
  );

  app.patch<{ Params: { id: string } }>("/:id/tracker-card-colors", async (req, reply) => {
    const write = parseTrackerCardColorsWrite(req.body);
    if ("error" in write) return reply.status(400).send(write);
    const updated = await writeCardTrackerCardColors(app.db, req.params.id, write);
    if (!updated) return notFound(reply, "Character not found");
    return updated;
  });

  registerLibraryTrashPurger(app.db, "card", (id) => purgeCard(app.db, id));

  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const { id } = req.params;
    if (isUnsafePathSegment(id)) {
      return reply.status(400).send({ error: "Invalid character ID" });
    }
    if (id === PROFESSOR_MARI_ID) {
      return reply.status(403).send({ error: "Professor Mari is a built-in character and cannot be deleted" });
    }
    if (!(await deleteCard(app.db, id))) return notFound(reply, "Character not found");
    return reply.status(204).send();
  });

  // Character Gallery

  // Every character's pictures labeled "background", in one request, for the background library.
  app.get("/gallery/backgrounds", async () => {
    const images = await characterGallery.listByCustomKind("background");
    return images.map((img) => ({
      id: img.id,
      characterId: img.characterId,
      customName: img.customName ?? null,
      url: `/api/characters/${img.characterId}/gallery/file/${encodeURIComponent(img.filePath.split("/").pop()!)}`,
    }));
  });

  /**
   * The media routes of a card (gallery, clips, uploaded videos, saved versions), registered once per door
   * (#10015, one door). The door decides the answer's shape (its id field, URLs and "not found" text); the
   * behaviour is one. The persona door keeps its guard: a card filed in another library is not found there.
   */
  function registerCardMediaRoutes(door: CardDoor) {
    const { prefix, kind } = door;
    const persona = door.library === "persona";
    const label = persona ? "Persona" : "Character";
    const versionNotFound = `${label} version not found`;
    const cardOf = (id: string) => (persona ? storage.getPersona(id) : storage.getById(id));
    const gallery = persona ? personaGallery : characterGallery;

    app.get<{ Params: { id: string } }>(`${prefix}/:id/card-field-chats`, async (req, reply) => {
      if (!(await cardOf(req.params.id))) return notFound(reply, door.notFound);
      return storage.listCardFieldChats(req.params.id);
    });

    app.delete<{ Params: { id: string; versionId: string } }>(
      `${prefix}/:id/versions/:versionId`,
      async (req, reply) => {
        const deleted = persona
          ? await storage.deletePersonaVersion(req.params.id, req.params.versionId)
          : await storage.deleteVersion(req.params.id, req.params.versionId);
        if (!deleted) return notFound(reply, versionNotFound);
        return reply.status(204).send();
      },
    );

    app.patch<{ Params: { id: string; versionId: string } }>(
      `${prefix}/:id/versions/:versionId`,
      async (req, reply) => {
        const { version } = renameCardVersionSchema.parse(req.body);
        const renamed = persona
          ? await storage.renamePersonaVersion(req.params.id, req.params.versionId, version)
          : await storage.renameVersion(req.params.id, req.params.versionId, version);
        if (!renamed) return notFound(reply, versionNotFound);
        return renamed;
      },
    );

    app.post<{ Params: { id: string } }>(`${prefix}/:id/versions/reset`, async (req, reply) => {
      if (persona) {
        const reset = await withCardUpdateQueue(req.params.id, () => storage.resetPersonaVersions(req.params.id));
        if (!reset) return notFound(reply, door.notFound);
        return personaApi(reset);
      }
      const reset = await withCardUpdateQueue(req.params.id, () => storage.resetVersions(req.params.id));
      if (!reset) return notFound(reply, door.notFound);
      return reset;
    });

    app.get<{ Params: { id: string } }>(`${prefix}/:id/gallery`, async (req, reply) => {
      if (!(await cardOf(req.params.id))) return notFound(reply, door.notFound);
      return listCardGallery(app.db, kind, req.params.id, door.urlBase(req.params.id));
    });

    app.get<{ Params: { id: string } }>(`${prefix}/:id/gallery/clips`, async (req, reply) => {
      const card = await cardOf(req.params.id);
      if (!card) return notFound(reply, door.notFound);
      return listCardClips(app.db, kind, req.params.id, card, label);
    });

    app.post<{ Params: { id: string } }>(`${prefix}/:id/gallery/clips/upload`, async (req, reply) => {
      const { id } = req.params;
      const card = await cardOf(id);
      if (!card) return notFound(reply, door.notFound);

      const data = await req.file({ limits: { fileSize: CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES } });
      if (!data) {
        return reply.status(400).send({ error: "No file uploaded" });
      }

      const ext = uploadExtension(data.filename);
      if (!ALLOWED_CALL_VIDEO_CLIP_UPLOAD_EXTS.has(ext)) {
        return reply.status(400).send({ error: "Video call clips must be MP4 files." });
      }

      let buffer: Buffer;
      try {
        buffer = await readCallVideoClipUploadBuffer(data);
      } catch (error) {
        if (error instanceof CallVideoClipUploadTooLargeError) {
          return reply.status(413).send({ error: error.message });
        }
        throw error;
      }
      if (buffer.length > CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES) {
        return reply.status(413).send({ error: "Video call clip uploads must be 250 MB or smaller." });
      }

      const fields = data.fields as Record<string, unknown>;
      const requestedKind = readMultipartStringField(fields, "kind");
      const clipKind = requestedKind ? parseConversationCallClipKind(requestedKind) : null;
      if (requestedKind && !clipKind) {
        return reply.status(400).send({ error: "Invalid call clip kind" });
      }

      const cardName = readCharacterDisplayName(card.data, label);
      const clipLabel = readMultipartStringField(fields, "label") || labelFromUploadedClipFilename(data.filename);
      try {
        return await uploadConversationCallCharacterVideoClip({
          characterId: id,
          characterName: cardName,
          avatarPath: card.avatarPath ?? null,
          buffer,
          label: clipLabel,
          kind: clipKind,
        });
      } catch (error) {
        if (error instanceof ConversationCallVideoClipUploadError) {
          return reply.status(400).send({ error: error.message });
        }
        if (error instanceof ConversationCallVideoGenerationInProgressError) {
          return reply.status(409).send({ error: error.message });
        }
        throw error;
      }
    });

    app.patch<{ Params: { id: string; clipId: string } }>(
      `${prefix}/:id/gallery/clips/:clipId/trim`,
      async (req, reply) => {
        const { id, clipId } = req.params;
        const card = await cardOf(id);
        if (!card) return notFound(reply, door.notFound);

        const cardName = readCharacterDisplayName(card.data, label);
        const body = recordOrEmpty(req.body);
        const { trimStartSeconds, trimEndSeconds } = body;
        if (!isRouteTrimSecondValue(trimStartSeconds) || !isRouteTrimSecondValue(trimEndSeconds)) {
          return reply.status(400).send({ error: "Clip trim values must be numbers, null, or omitted" });
        }

        try {
          if (clipId.startsWith("call:")) {
            const clipKind = parseConversationCallClipKind(clipId.slice("call:".length));
            if (!clipKind) return reply.status(400).send({ error: "Invalid call clip kind" });
            return await updateConversationCallCharacterVideoClipTrim({
              characterId: id,
              characterName: cardName,
              avatarPath: card.avatarPath ?? null,
              kind: clipKind,
              trimStartSeconds,
              trimEndSeconds,
            });
          }

          if (clipId.startsWith("custom-call:")) {
            const customClipId = clipId.slice("custom-call:".length);
            if (!/^[A-Za-z0-9_-]{6,80}$/.test(customClipId)) {
              return reply.status(400).send({ error: "Invalid custom clip id" });
            }
            return await updateConversationCallCustomVideoClipTrim({
              characterId: id,
              characterName: cardName,
              avatarPath: card.avatarPath ?? null,
              clipId: customClipId,
              trimStartSeconds,
              trimEndSeconds,
            });
          }
        } catch (error) {
          if (error instanceof ConversationCallVideoClipNotFoundError) {
            return notFound(reply, error.message);
          }
          if (error instanceof ConversationCallVideoClipTrimError) {
            return reply.status(400).send({ error: error.message });
          }
          if (error instanceof ConversationCallVideoClipAvatarMismatchError) {
            return reply.status(409).send({ error: error.message });
          }
          if (error instanceof ConversationCallVideoGenerationInProgressError) {
            return reply.status(409).send({ error: error.message });
          }
          throw error;
        }

        return reply.status(400).send({ error: "Unsupported clip type" });
      },
    );

    app.delete<{ Params: { id: string; clipId: string } }>(
      `${prefix}/:id/gallery/clips/:clipId`,
      async (req, reply) => {
        const { id, clipId } = req.params;
        const card = await cardOf(id);
        if (!card) return notFound(reply, door.notFound);

        const cardName = readCharacterDisplayName(card.data, label);

        if (clipId.startsWith("call:")) {
          const clipKind = parseConversationCallClipKind(clipId.slice("call:".length));
          if (!clipKind) return reply.status(400).send({ error: "Invalid call clip kind" });

          try {
            await deleteConversationCallCharacterVideoClip({
              characterId: id,
              characterName: cardName,
              avatarPath: card.avatarPath ?? null,
              kind: clipKind,
            });
          } catch (error) {
            if (error instanceof ConversationCallVideoGenerationInProgressError) {
              return reply.status(409).send({ error: error.message });
            }
            throw error;
          }
          return { success: true };
        }

        if (clipId.startsWith("custom-call:")) {
          const customClipId = clipId.slice("custom-call:".length);
          if (!/^[A-Za-z0-9_-]{6,80}$/.test(customClipId)) {
            return reply.status(400).send({ error: "Invalid custom clip id" });
          }
          let deleted = false;
          try {
            deleted = await deleteConversationCallCustomVideoClip({
              characterId: id,
              characterName: cardName,
              avatarPath: card.avatarPath ?? null,
              clipId: customClipId,
            });
          } catch (error) {
            if (error instanceof ConversationCallVideoGenerationInProgressError) {
              return reply.status(409).send({ error: error.message });
            }
            throw error;
          }
          if (!deleted) return notFound(reply, "Clip not found");
          return { success: true };
        }

        if (clipId.startsWith("scene:")) {
          const sceneVideoId = clipId.slice("scene:".length);
          if (!sceneVideoId) return reply.status(400).send({ error: "Invalid scene clip id" });
          if (!(await removeCardSceneClip(app.db, id, sceneVideoId))) return notFound(reply, "Clip not found");
          return { success: true };
        }

        if (clipId.startsWith("uploaded:")) {
          const deleted = await removeUploadedVideo(app.db, id, clipId);
          if (!deleted) return notFound(reply, "Clip not found");
          return { success: true };
        }

        return reply.status(400).send({ error: "Unsupported clip type" });
      },
    );

    app.post<{ Params: { id: string } }>(`${prefix}/:id/gallery/videos/upload`, async (req, reply) => {
      const { id } = req.params;
      if (!(await cardOf(id))) return notFound(reply, door.notFound);

      const data = await req.file({ limits: { fileSize: CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES } });
      if (!data) {
        return reply.status(400).send({ error: "No file uploaded" });
      }

      const ext = uploadExtension(data.filename);
      if (!ALLOWED_GALLERY_VIDEO_EXTS.has(ext)) {
        data.file.resume();
        return reply.status(400).send({ error: `Unsupported video type: ${ext}` });
      }

      return answer(reply, await saveUploadedVideo(app.db, kind, id, data, door.notFound));
    });

    app.get<{ Params: { id: string; filename: string } }>(
      `${prefix}/:id/gallery/videos/file/:filename`,
      async (req, reply) => {
        const { id, filename } = req.params;
        if (isUnsafePathSegment(id) || isUnsafePathSegment(filename)) {
          return reply.status(400).send({ error: "Invalid path" });
        }

        const video = await openUploadedVideo(app.db, id, filename);
        if (!video) return notFound(reply, "Not found");

        return sendValidatedMediaFile(reply, video, { method: req.method, rangeHeader: req.headers.range });
      },
    );

    app.post<{ Params: { id: string } }>(`${prefix}/:id/gallery/upload`, async (req, reply) => {
      const { id } = req.params;
      if (!(await cardOf(id))) return notFound(reply, door.notFound);

      const data = await req.file({ limits: { fileSize: CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES, fieldSize: 3_200_000 } });
      if (!data) {
        return reply.status(400).send({ error: "No file uploaded" });
      }

      const ext = uploadExtension(data.filename);
      if (!ALLOWED_GALLERY_EXTS.has(ext)) {
        return reply.status(400).send({ error: `Unsupported file type: ${ext}` });
      }

      return answer(reply, await saveCardGalleryUpload(app.db, kind, id, data, ext, door.urlBase(id)));
    });

    app.get<{ Params: { id: string; filename: string } }>(
      `${prefix}/:id/gallery/file/:filename`,
      async (req, reply) => {
        const { id, filename } = req.params;
        if (isUnsafePathSegment(id) || isUnsafePathSegment(filename)) {
          return reply.status(400).send({ error: "Invalid path" });
        }

        const picture = await openCardGalleryPicture(app.db, id, filename, (req.query as { w?: string }).w);
        if (!picture) return notFound(reply, "Not found");

        return sendValidatedMediaFile(reply, picture, {
          method: req.method,
          rangeHeader: req.headers.range,
        });
      },
    );

    app.delete<{ Params: { id: string; imageId: string } }>(`${prefix}/:id/gallery/:imageId`, async (req, reply) => {
      const { id, imageId } = req.params;
      if (!(await deleteCardGalleryImage(app.db, kind, id, imageId))) {
        return notFound(reply, "Not found");
      }
      return { success: true };
    });

    app.post<{ Params: { id: string; imageId: string } }>(`${prefix}/:id/gallery/:imageId/avatar`, async (req, reply) =>
      answer(reply, await useGalleryImageAsAvatar(app.db, kind, req.params.id, req.params.imageId, door.notFound)),
    );

    app.patch<{
      Params: { id: string; imageId: string };
      Body: { customKind?: string | null; customName?: string | null; width?: number; height?: number };
    }>(`${prefix}/:id/gallery/:imageId/tag`, async (req, reply) => {
      const { id, imageId } = req.params;
      if (!(await getCardGalleryImage(app.db, kind, id, imageId))) {
        return notFound(reply, "Not found");
      }
      const tag = readGalleryTagPayload(req.body, { allowBackground: true });
      if ("error" in tag) return reply.status(400).send({ error: tag.error });
      return gallery.setTag(imageId, tag.patch);
    });

    app.post<{ Params: { id: string; imageId: string } }>(
      `${prefix}/:id/gallery/:imageId/replace`,
      async (req, reply) => {
        const { id, imageId } = req.params;
        const image = await getCardGalleryImage(app.db, kind, id, imageId);
        if (!image) return notFound(reply, "Not found");
        return answer(
          reply,
          await replaceCardGalleryImage(app.db, kind, id, image, door.urlBase(id), () =>
            req.file({ limits: { fileSize: CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES } }),
          ),
        );
      },
    );

    app.post<{ Params: { id: string; imageId: string } }>(
      `${prefix}/:id/gallery/:imageId/restore-original`,
      async (req, reply) => {
        const { id, imageId } = req.params;
        const image = await getCardGalleryImage(app.db, kind, id, imageId);
        if (!image) return notFound(reply, "Not found");
        return answer(reply, await restoreCardGalleryOriginal(app.db, kind, id, image, door.urlBase(id)));
      },
    );
  }

  registerCardMediaRoutes({
    prefix: "",
    kind: "character",
    notFound: "Character not found",
    urlBase: (id) => `/api/characters/${id}`,
  });
  registerCardMediaRoutes({
    prefix: "/personas",
    library: "persona",
    kind: "persona",
    notFound: "Persona not found",
    urlBase: (id) => `/api/characters/personas/${id}`,
  });

  // Saves web images from the greetings into the gallery, only when the user
  // asks (#7221). The editor then points the greetings at the saved copies.
  app.post<{ Params: { id: string } }>(
    "/:id/gallery/bake",
    { config: { rateLimit: GREETING_IMAGE_BAKE_RATE_LIMIT } },
    async (req, reply) => {
      const { urls, bakedImages } = bakeGreetingImagesSchema.parse(req.body ?? {});
      const char = await storage.getById(req.params.id);
      if (!char) return notFound(reply, "Character not found");
      return bakeGreetingImages(app.db, char, urls, bakedImages);
    },
  );

  // Duplicate
  /** Duplicate a card in its own library (#10015, one door): a persona card copies the way `/personas/:id/duplicate` does. */
  app.post<{ Params: { id: string } }>("/:id/duplicate", async (req, reply) => {
    const card = await storage.getById(req.params.id);
    if (!card) return notFound(reply, "Character not found");
    if (card.library === "persona") {
      const copy = await storage.duplicatePersona(card.id);
      return copy ? storage.getById(copy.id) : notFound(reply, "Character not found");
    }
    const result = await storage.duplicateCharacter(req.params.id);
    if (!result) return notFound(reply, "Character not found");
    try {
      await copyCardSprites(spriteDirectory(req.params.id), spriteDirectory(result.id));
    } catch (err) {
      logger.warn(err, "Duplicated character %s without its sprites", req.params.id);
    }
    return result;
  });

  // Export

  /** A card exports in its own library's format (#10015, one door), so it imports back into the same library. */
  app.get<{ Params: { id: string }; Querystring: { format?: ExportFormat } }>("/:id/export", async (req, reply) => {
    const char = await storage.getById(req.params.id);
    if (!char) return notFound(reply, "Character not found");
    return sendCardExport(reply, await cardExportDownload(app.db, char, req.query.format === "compatible"));
  });

  app.post("/export-bulk", async (req, reply) => {
    const {
      ids,
      format = "native",
      includeSprites = false,
    } = req.body as { ids?: string[]; format?: CardBulkExportFormat; includeSprites?: boolean };
    if (!Array.isArray(ids) || ids.length === 0) {
      return reply.status(400).send({ error: "ids array is required" });
    }

    const zip = await cardBulkExport(app.db, ids, format, includeSprites === true);
    if (!zip) {
      return notFound(reply, "No characters found for the provided ids");
    }

    return reply
      .header("Content-Type", "application/zip")
      .header("Content-Disposition", `attachment; filename="${zip.zipName}"`)
      .send(streamExportZip(zip.files));
  });

  app.post<{ Params: { id: string } }>("/:id/embedded-lorebook/import", async (req, reply) =>
    answer(reply, await importEmbeddedLorebook(app.db, req.params.id)),
  );

  // Whether the card's embedded book matches its Lorebooks copy, for the editor's state line (panel 4 #49).
  app.get<{ Params: { id: string } }>("/:id/embedded-lorebook/status", async (req) => {
    return (await embeddedBookInStep(app.db, req.params.id)) ?? { lorebookId: null, inStep: true };
  });

  // Remove the embedded lorebook from this character's card: drop
  // data.character_book and the embeddedLorebook pointer. The user-initiated
  // inverse of embed/import; the linked standalone lorebook (if any) is kept.
  // Whether the card's embedded book matches its Lorebooks copy, for the editor's state line (panel 4 #49).
  app.get<{ Params: { id: string } }>("/:id/embedded-lorebook/status", async (req) => {
    return (await embeddedBookInStep(app.db, req.params.id)) ?? { lorebookId: null, inStep: true };
  });

  app.delete<{ Params: { id: string } }>("/:id/embedded-lorebook", async (req, reply) => {
    const cleared = await clearEmbeddedLorebookFromCharacter(app.db, req.params.id);
    if (!cleared) return notFound(reply, "Character not found");
    return { success: true };
  });

  // Embed a standalone/linked character lorebook INTO this character's card
  // (data.character_book) so it exports with the card — the inverse of the
  // import above.
  app.post<{ Params: { id: string }; Body: { lorebookId?: string } }>(
    "/:id/embedded-lorebook/embed",
    async (req, reply) => answer(reply, await embedLorebookInCard(app.db, req.params.id, req.body)),
  );

  // Export as PNG

  /** What the sprites would add to a Compatible PNG: the export window shows it next to "Include sprites". */
  app.get<{ Params: { id: string } }>("/:id/export-png/sprites", async (req, reply) => {
    const char = await storage.getById(req.params.id);
    if (!char) return notFound(reply, "Character not found");
    return cardSpriteExportSize(spriteDirectory(char.id));
  });

  app.get<{ Params: { id: string }; Querystring: { sprites?: string } }>("/:id/export-png", async (req, reply) => {
    const char = await storage.getById(req.params.id);
    if (!char) return notFound(reply, "Character not found");

    const built = await buildCardPngBuffer(char, undefined, { includeSprites: req.query.sprites === "1" });
    if ("limitExceeded" in built) {
      return reply.status(413).send({ error: "Sprite collection exceeds compatible PNG export limits" });
    }

    const safeName = encodeURIComponent(built.name);
    return reply
      .header("Content-Type", "image/png")
      .header("Content-Disposition", `attachment; filename="${safeName}.png"`)
      .send(built.buffer);
  });

  // Avatar Upload

  app.post<{ Params: { id: string } }>("/:id/avatar", async (req, reply) =>
    answer(reply, await uploadCardAvatar(app.db, req.params.id, req.body)),
  );

  app.delete<{ Params: { id: string } }>("/:id/avatar", async (req, reply) => {
    const { id } = req.params;
    const char = await storage.getById(id);
    if (!char) return notFound(reply, "Character not found");

    const updated = await withCardUpdateQueue(id, () => storage.updateAvatar(id, null, { clearCrop: true }));
    return updated ?? notFound(reply, "Character not found");
  });

  // Personas

  app.get<{ Querystring: { limit?: string; offset?: string; search?: string; sort?: string } }>(
    "/personas/list",
    async (req) => {
      const page = parseLibraryPageQuery(req.query);
      if (page.hasPaging) {
        const result = await storage.listPersonasPage({
          limit: page.limit,
          offset: page.offset,
          search: page.search,
          sort: page.sort,
        });
        return { ...result, items: result.items.map(personaApi) };
      }
      return (await storage.listPersonas()).map(personaApi);
    },
  );

  // Compatibility for older clients; there is no global Persona selection.
  app.get("/personas/active", async () => null);

  app.get<{ Params: { id: string } }>("/personas/:id", async (req, reply) => {
    const persona = await storage.getPersona(req.params.id);
    if (!persona) return notFound(reply, "Persona not found");
    return personaApi(persona);
  });

  app.get<{ Params: { id: string } }>("/personas/:id/versions", async (req, reply) => {
    const persona = await storage.getPersona(req.params.id);
    if (!persona) return notFound(reply, "Persona not found");
    return storage.listPersonaVersions(req.params.id);
  });

  app.post<{ Params: { id: string; versionId: string } }>(
    "/personas/:id/versions/:versionId/restore",
    async (req, reply) => {
      let restored;
      try {
        restored = await withCardUpdateQueue(req.params.id, () =>
          storage.restorePersonaVersion(req.params.id, req.params.versionId),
        );
      } catch (error) {
        if (error instanceof UnreadableCardVersionError) return reply.status(409).send({ error: error.message });
        throw error;
      }
      if (!restored) return notFound(reply, "Persona version not found");
      return personaApi(restored);
    },
  );

  app.post("/personas", async (req, reply) => answer(reply, await createPersonaCard(app.db, req.body)));

  app.patch<{ Params: { id: string } }>("/personas/:id", async (req, reply) =>
    answer(reply, await updatePersonaCard(app.db, req.params.id, req.body)),
  );

  app.patch<{ Params: { id: string } }>("/personas/:id/tracker-card-colors", async (req, reply) => {
    const write = parseTrackerCardColorsWrite(req.body);
    if ("error" in write) return reply.status(400).send(write);
    const updated = await writePersonaTrackerCardColors(app.db, req.params.id, write);
    if (!updated) return notFound(reply, "Persona not found");
    return personaApi(updated);
  });

  app.post<{ Params: { id: string } }>("/personas/:id/avatar", async (req, reply) =>
    answer(reply, await uploadPersonaAvatar(app.db, req.params.id, req.body)),
  );

  app.delete<{ Params: { id: string } }>("/personas/:id/avatar", async (req, reply) => {
    // ponytail: clear the card reference and retain files for frozen chat identities.
    // Reclaim them only after checking current, historical and trashed references.
    const updated = await withPersonaUpdateQueue(req.params.id, () =>
      storage.updatePersona(req.params.id, personaWriteFromEncoded({ avatarPath: null, avatarCrop: "" }), {
        versionReason: "Avatar removal",
      }),
    );
    if (!updated) return notFound(reply, "Persona not found");
    return personaApi(updated);
  });

  app.put("/personas/:id/activate", async (_req, reply) =>
    reply
      .status(410)
      .send({ error: "Global active personas have been retired. Select a persona in the chat instead." }),
  );

  app.delete<{ Params: { id: string } }>("/personas/:id", async (req, reply) => {
    const { id } = req.params;
    if (isUnsafePathSegment(id)) {
      return reply.status(400).send({ error: "Invalid persona id" });
    }
    if (!(await deleteCard(app.db, id, "persona"))) return notFound(reply, "Persona not found");
    return reply.status(204).send();
  });

  app.post<{ Params: { id: string } }>("/personas/:id/duplicate", async (req, reply) => {
    const result = await storage.duplicatePersona(req.params.id);
    if (!result) return notFound(reply, "Persona not found");
    return personaApi(result);
  });

  // Persona Export

  app.get<{ Params: { id: string }; Querystring: { format?: ExportFormat } }>(
    "/personas/:id/export",
    async (req, reply) => {
      const persona = await storage.getPersona(req.params.id);
      if (!persona) return notFound(reply, "Persona not found");
      return sendCardExport(reply, await personaExportDownload(app.db, persona, req.query.format === "compatible"));
    },
  );

  app.post("/personas/export-bulk", async (req, reply) => {
    const {
      ids,
      format = "native",
      includeSprites = false,
    } = req.body as { ids?: string[]; format?: CardBulkExportFormat; includeSprites?: boolean };
    if (!Array.isArray(ids) || ids.length === 0) {
      return reply.status(400).send({ error: "ids array is required" });
    }

    const zip = await personaBulkExport(app.db, ids, format, includeSprites === true);
    if (!zip) {
      return notFound(reply, "No personas found for the provided ids");
    }

    return reply
      .header("Content-Type", "application/zip")
      .header("Content-Disposition", `attachment; filename="${zip.zipName}"`)
      .send(streamExportZip(zip.files));
  });

  // Character Groups

  app.get<{ Querystring: { library?: string } }>("/groups/list", async (req, reply) => {
    const library = readLibraryQuery(req.query.library, reply);
    if (!library) return reply;
    return storage.listGroups({ library });
  });

  app.get<{ Params: { id: string } }>("/groups/:id", async (req, reply) => {
    const group = await storage.getGroupById(req.params.id);
    if (!group) return notFound(reply, "Group not found");
    return group;
  });

  app.post("/groups", async (req) => {
    const input = createGroupSchema.parse(req.body);
    return storage.createGroup(input.name, input.description ?? "", input.characterIds ?? [], input.parentId ?? null);
  });

  app.patch<{ Params: { id: string } }>("/groups/:id", async (req) => {
    const input = updateGroupSchema.parse(req.body);
    return storage.updateGroup(req.params.id, input);
  });

  app.delete<{ Params: { id: string } }>("/groups/:id", async (req, reply) => {
    await storage.removeGroup(req.params.id);
    return reply.status(204).send();
  });

  // Persona Groups

  app.get("/persona-groups/list", async () => {
    return storage.listPersonaGroups();
  });

  app.get<{ Params: { id: string } }>("/persona-groups/:id", async (req, reply) => {
    const group = await storage.getPersonaGroupById(req.params.id);
    if (!group) return notFound(reply, "Persona group not found");
    return group;
  });

  app.post("/persona-groups", async (req) => {
    const input = createPersonaGroupSchema.parse(req.body);
    return storage.createPersonaGroup(
      input.name,
      input.description ?? "",
      input.personaIds ?? [],
      input.parentId ?? null,
    );
  });

  app.patch<{ Params: { id: string } }>("/persona-groups/:id", async (req) => {
    const input = updatePersonaGroupSchema.parse(req.body);
    return storage.updatePersonaGroup(req.params.id, input);
  });

  app.delete<{ Params: { id: string } }>("/persona-groups/:id", async (req, reply) => {
    await storage.removePersonaGroup(req.params.id);
    return reply.status(204).send();
  });
}
