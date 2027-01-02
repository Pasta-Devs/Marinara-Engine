import {
  discardLorebookImage,
  readLorebookImageDataUrl,
  saveLorebookImage,
  LOREBOOK_IMAGE_MAX_BYTES,
} from "../services/lorebook/lorebook-images.js";
import type { FastifyInstance } from "fastify";
import { logger } from "../lib/logger.js";
import { validationDetails } from "../middleware/error-handler.js";
import {
  createLorebookSchema,
  updateLorebookSchema,
  createLorebookEntrySchema,
  updateLorebookEntrySchema,
  bulkUpdateLorebookEntriesSchema,
  lorebookBulkEditSchema,
  lorebookBulkDeleteSchema,
  createLorebookFolderSchema,
  updateLorebookFolderSchema,
  canReparentFolder,
  expandLorebookIncludes,
  stripMacroComments,
  type LorebookEntry,
  type LorebookFolder,
  base64ToBytes,
} from "@marinara-engine/shared";
import { setLorebooksEnabledSchema, withoutDefaultedPosition } from "@marinara-engine/shared";
import { createLorebooksStorage } from "../services/storage/lorebooks.storage.js";
import { loadLorebookIncludesFor } from "../services/prompt/macro-context.js";
import { listLorebookActivationStats } from "../services/lorebook/activation-stats.js";
import {
  syncCharacterBookFromLorebook,
  clearCharacterEmbeddedLorebook,
  resolveEmbeddedCharacterId,
} from "../services/lorebook/character-book-sync.js";
import { normalizeTimestampOverrides } from "../services/import/import-timestamps.js";
import { openMediaStore } from "../platform/media-store.js";
import { sendStoredPicture } from "../utils/media-file-security.js";
import { extensionFromImageMime, isAllowedImageBuffer } from "../utils/security.js";
import { parseImageUpload } from "../utils/image-sniffing.js";
import { parseLibraryPageQuery } from "../utils/list-pagination.js";
import { lorebookTextRoutes } from "./lorebook-text.routes.js";
import { notFound } from "../utils/not-found.js";
import { exportLorebook, exportLorebooksZip, type ExportFormat } from "../services/lorebook/lorebook-export.js";
import {
  setLorebooksEnabled,
  transferLorebookEntries,
  type EntryTransferOperation,
} from "../services/lorebook/lorebook-bulk-actions.js";
import { scanChatLorebooks, testLorebook } from "../services/lorebook/lorebook-chat-scan.js";
import { readLorebookVectorStatus, vectorizeLorebook } from "../services/lorebook/lorebook-vectors.js";
import { registerLibraryTrashPurger } from "../services/storage/library-trash.js";
import {
  generateLorebookEntry,
  lorebookEntryGenerationSchema,
} from "../services/generation/lorebook-entry-generation.js";
import { runEditorWand } from "./editor-wand.js";

const lorebookImages = openMediaStore("lorebookImages");
/** Pasted test text is capped; the scanner only looks at recent context anyway. */
const LOREBOOK_TEST_MAX_TEXT = 200_000;
/** Request cap for the test and wand routes: room for the capped text in any encoding, far below the upload limit. */
const LOREBOOK_TEST_BODY_LIMIT = 1024 * 1024;

function parseCsvQuery(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function resolveExportFormat(query: unknown, fallback: ExportFormat = "native"): ExportFormat {
  const raw = query && typeof query === "object" ? (query as Record<string, unknown>).format : undefined;
  return raw === "compatible" ? "compatible" : fallback;
}

export async function lorebooksRoutes(app: FastifyInstance) {
  const storage = createLorebooksStorage(app.db);

  // Markdown / CSV import and export (/import-text, /:id/import-text, /:id/export-text).
  await app.register(lorebookTextRoutes);

  // Lorebooks CRUD

  app.get("/", async (req) => {
    const query = req.query as Record<string, string>;
    const page = parseLibraryPageQuery(query);
    if (page.hasPaging) {
      return storage.listPage({
        limit: page.limit,
        offset: page.offset,
        search: page.search,
        sort: page.sort,
        category: query.category,
        active:
          query.active === "true"
            ? {
                lorebookIds: parseCsvQuery(query.activeLorebookIds),
                characterIds: parseCsvQuery(query.characterIds),
                personaId: query.personaId || null,
                chatId: query.chatId || null,
              }
            : undefined,
      });
    }
    if (query.category) return storage.listByCategory(query.category);
    if (query.characterId) return storage.listByCharacter(query.characterId);
    if (query.personaId) return storage.listByPersona(query.personaId);
    if (query.chatId) return storage.listByChat(query.chatId);
    return storage.list();
  });

  app.get<{ Params: { filename: string } }>("/images/file/:filename", (req, reply) =>
    sendStoredPicture(reply, lorebookImages, req.params.filename),
  );

  app.get<{ Params: { filename: string } }>("/entry-images/:filename", async (req, reply) => {
    const data = await readLorebookImageDataUrl(`/api/lorebooks/entry-images/${req.params.filename}`);
    if (!data) return notFound(reply, "Image not found");
    const separator = data.indexOf(",");
    return reply
      .header("Content-Type", data.slice(5, data.indexOf(";")))
      .header("Cache-Control", "private, max-age=31536000, immutable")
      .header("X-Content-Type-Options", "nosniff")
      .send(base64ToBytes(data.slice(separator + 1)));
  });

  // A reference picture that belongs to no lorebook entry: wardrobe items store the returned path in their card
  // (#10096). Same store, checks and limits as entry pictures; nothing is attached here.
  app.post("/entry-images", async (req, reply) => {
    const file = await req.file({ limits: { fileSize: LOREBOOK_IMAGE_MAX_BYTES, files: 1 } });
    if (!file) return reply.status(400).send({ error: "No image uploaded" });
    const buffer = await file.toBuffer();
    if (file.file.truncated) return reply.status(413).send({ error: "Reference image must be no larger than 5 MB" });
    try {
      return await saveLorebookImage(buffer);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Reference images must"))
        return reply.status(400).send({ error: error.message });
      throw error;
    }
  });

  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const lb = await storage.getById(req.params.id);
    if (!lb) return notFound(reply, "Lorebook not found");
    return lb;
  });

  app.post("/", async (req) => {
    const input = createLorebookSchema.parse(req.body);
    const body = req.body as Record<string, unknown>;
    return storage.create(
      input,
      normalizeTimestampOverrides({
        createdAt: body.createdAt,
        updatedAt: body.updatedAt,
      }),
    );
  });

  app.patch<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const input = updateLorebookSchema.parse(req.body);
    const updated = await app.db.transaction(async (tx) => {
      const updated = await createLorebooksStorage(tx).update(req.params.id, input);
      if (updated) await syncCharacterBookFromLorebook(tx, req.params.id, { throwOnError: true });
      return updated;
    });
    if (!updated) return notFound(reply, "Lorebook not found");
    return updated;
  });

  app.post("/bulk-enabled", async (req, reply) => {
    const parsed = setLorebooksEnabledSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? "Invalid request" });
    }
    const { ids, enabled } = parsed.data;
    return setLorebooksEnabled(app.db, ids, enabled);
  });

  app.post<{ Params: { id: string } }>("/:id/image", async (req, reply) => {
    const lorebook = await storage.getById(req.params.id);
    if (!lorebook) return notFound(reply, "Lorebook not found");

    const body = req.body as { image?: string };
    if (!body.image) return reply.status(400).send({ error: "No image data provided" });

    const { buffer, hintedExt } = parseImageUpload(body.image);
    const imageInfo = isAllowedImageBuffer(buffer, `.${hintedExt}`);
    if (!imageInfo) return reply.status(400).send({ error: "Unsupported or invalid lorebook image" });

    const ext = extensionFromImageMime(imageInfo.mimeType);
    const filename = `lorebook-${req.params.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    await lorebookImages.write(filename, buffer);

    // A new picture starts uncropped.
    const updated = await storage.update(req.params.id, {
      imagePath: `/api/lorebooks/images/file/${filename}`,
      imageCrop: null,
    });
    if (!updated) return notFound(reply, "Lorebook not found");
    return updated;
  });

  // Delete: the book goes to Recently deleted with its entries and links (QC panel 7 p2-01). Removing it for good is
  // the trash's own route, which runs purgeLorebook.
  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    await storage.trash(req.params.id);
    return reply.status(204).send();
  });

  registerLibraryTrashPurger(app.db, "lorebook", async (id) => {
    if (!(await storage.getByIdIncludingTrashed(id))?.deletedAt) return false;
    // Resolve the embedding character BEFORE removal — once the row is gone we
    // can no longer recover it, and the character still holds a pointer at
    // extensions.importMetadata.embeddedLorebook that needs clearing alongside
    // the V2 character_book mirror. Resolve via the authoritative forward
    // pointer (not the lorebook's alphabetically-first link) so a book embedded
    // into a non-first-linked character is cleared from the right card.
    const linkedCharacterId = await resolveEmbeddedCharacterId(app.db, id);

    await storage.remove(id);

    if (linkedCharacterId) {
      await clearCharacterEmbeddedLorebook(app.db, linkedCharacterId, id);
    }
    return true;
  });

  // Export

  app.get<{ Params: { id: string }; Querystring: { format?: ExportFormat } }>("/:id/export", async (req, reply) => {
    const exported = await exportLorebook(app.db, req.params.id, resolveExportFormat(req.query));
    if (!exported) return notFound(reply, "Lorebook not found");
    return reply
      .header(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(exported.name)}.${exported.extension}"`,
      )
      .send(exported.body);
  });

  app.post("/export-bulk", async (req, reply) => {
    const { ids, format = "native" } = req.body as {
      ids?: string[];
      format?: ExportFormat | "markdown" | "csv";
    };
    if (!Array.isArray(ids) || ids.length === 0) {
      return reply.status(400).send({ error: "ids array is required" });
    }

    const zip = await exportLorebooksZip(app.db, ids, format);
    if (!zip) {
      return notFound(reply, "No lorebooks found for the provided ids");
    }

    const zipPrefix =
      format === "compatible"
        ? "compatible"
        : format === "markdown"
          ? "markdown"
          : format === "csv"
            ? "csv"
            : "marinara";
    return reply
      .header("Content-Type", "application/zip")
      .header("Content-Disposition", `attachment; filename="${zipPrefix}-lorebooks.zip"`)
      .send(zip);
  });

  // Entries CRUD

  app.get<{ Params: { id: string }; Querystring: { sourceMessageId?: string | string[] } }>(
    "/:id/entries",
    async (req) => {
      const entries = await storage.listEntries(req.params.id);
      // Entry→source linkage exposure (the UI's "purge lore from deleted
      // message" flow): filter to agent-authored entries whose current
      // content was extracted from the given message.
      const source = req.query.sourceMessageId;
      const sourceMessageId = (Array.isArray(source) ? source[0] : source)?.trim();
      if (!sourceMessageId) return entries;
      return entries.filter(
        (entry) =>
          Array.isArray(entry.sourceMessageRefs) && entry.sourceMessageRefs.some((ref) => ref.id === sourceMessageId),
      );
    },
  );

  app.get<{ Params: { id: string; entryId: string } }>("/:id/entries/:entryId", async (req, reply) => {
    const entry = (await storage.getEntry(req.params.entryId)) as LorebookEntry | null;
    if (!entry) return notFound(reply, "Entry not found");
    return entry;
  });

  app.post<{ Params: { id: string } }>("/:id/entries", async (req, reply) => {
    const input = createLorebookEntrySchema.parse({
      ...(req.body as Record<string, unknown>),
      lorebookId: req.params.id,
    });
    for (const image of input.images ?? []) {
      if (!(await readLorebookImageDataUrl(image.path)))
        return reply.status(400).send({ error: "Reference image not found" });
    }
    try {
      return await app.db.transaction(async (tx) => {
        const created = await createLorebooksStorage(tx).createEntry(withoutDefaultedPosition(input, req.body));
        await syncCharacterBookFromLorebook(tx, req.params.id, { throwOnError: true });
        return created;
      });
    } catch (err) {
      if (err instanceof Error && err.message === "folderId does not belong to this lorebook") {
        return reply.status(400).send({ error: err.message });
      }
      throw err;
    }
  });

  app.patch<{ Params: { id: string } }>("/:id/entries/bulk", async (req, reply) => {
    const input = bulkUpdateLorebookEntriesSchema.parse(req.body);
    try {
      return await app.db.transaction(async (tx) => {
        const result = await createLorebooksStorage(tx).bulkUpdateEntries(req.params.id, input.entryIds, input.changes);
        await syncCharacterBookFromLorebook(tx, req.params.id, { throwOnError: true });
        return result;
      });
    } catch (err) {
      if (err instanceof Error && err.message === "One or more selected entries do not belong to this lorebook") {
        return reply.status(400).send({ error: err.message });
      }
      throw err;
    }
  });

  app.patch<{ Params: { id: string; entryId: string } }>("/:id/entries/:entryId", async (req, reply) => {
    const input = updateLorebookEntrySchema.parse(req.body);
    if (input.images !== undefined) {
      const entry = (await storage.getEntry(req.params.entryId)) as LorebookEntry | null;
      if (!entry || entry.lorebookId !== req.params.id) return notFound(reply, "Entry not found");
      for (const image of input.images) {
        if (!(await readLorebookImageDataUrl(image.path)))
          return reply.status(400).send({ error: "Reference image not found" });
      }
    }
    try {
      const updated = await app.db.transaction(async (tx) => {
        const updated = await createLorebooksStorage(tx).updateEntry(req.params.entryId, input);
        if (updated) await syncCharacterBookFromLorebook(tx, req.params.id, { throwOnError: true });
        return updated;
      });
      if (!updated) return notFound(reply, "Entry not found");
      return updated;
    } catch (err) {
      if (err instanceof Error && err.message === "folderId does not belong to this lorebook") {
        return reply.status(400).send({ error: err.message });
      }
      throw err;
    }
  });

  app.delete<{ Params: { lorebookId: string; entryId: string } }>(
    "/:lorebookId/entries/:entryId",
    async (req, reply) => {
      await storage.removeEntry(req.params.entryId, (tx) =>
        syncCharacterBookFromLorebook(tx, req.params.lorebookId, { throwOnError: true }),
      );
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { id: string; entryId: string } }>("/:id/entries/:entryId/images", async (req, reply) => {
    const entry = (await storage.getEntry(req.params.entryId)) as LorebookEntry | null;
    if (!entry || entry.lorebookId !== req.params.id) return notFound(reply, "Entry not found");
    if ((entry.images?.length ?? 0) >= 4) return reply.status(400).send({ error: "Maximum 4 images per entry" });
    const file = await req.file({ limits: { fileSize: LOREBOOK_IMAGE_MAX_BYTES, files: 1 } });
    if (!file) return reply.status(400).send({ error: "No image uploaded" });
    const buffer = await file.toBuffer();
    if (file.file.truncated) return reply.status(413).send({ error: "Reference image must be no larger than 5 MB" });
    let image;
    try {
      image = await saveLorebookImage(buffer);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Reference images must"))
        return reply.status(400).send({ error: error.message });
      throw error;
    }
    let attached = false;
    try {
      const updated = await app.db.transaction(async (tx) => {
        const updated = await createLorebooksStorage(tx).appendEntryImage(req.params.entryId, req.params.id, image);
        if (updated) await syncCharacterBookFromLorebook(tx, req.params.id, { throwOnError: true });
        return updated;
      });
      if (!updated) return notFound(reply, "Entry not found");
      attached = true;
      return updated;
    } catch (error) {
      if (error instanceof Error && error.message === "Maximum 4 images per entry")
        return reply.status(400).send({ error: error.message });
      throw error;
    } finally {
      if (!attached)
        await discardLorebookImage(image).catch((cleanupError: unknown) =>
          logger.warn(cleanupError, "Failed to remove an unattached lorebook image"),
        );
    }
  });

  // Bulk operations

  app.post<{ Params: { id: string } }>("/:id/entries/bulk", async (req, reply) => {
    try {
      const body = req.body as { entries: unknown[] };
      const entries = (body.entries ?? []).map((e: unknown) => {
        const { lorebookId, ...rest } = createLorebookEntrySchema.parse({
          ...(e as Record<string, unknown>),
          lorebookId: req.params.id,
        });
        return withoutDefaultedPosition(rest, e);
      });
      for (const entry of entries)
        for (const image of entry.images ?? []) {
          if (!(await readLorebookImageDataUrl(image.path)))
            return reply.status(400).send({ error: "Reference image not found" });
        }
      return await app.db.transaction(async (tx) => {
        const result = await createLorebooksStorage(tx).bulkCreateEntries(req.params.id, entries);
        await syncCharacterBookFromLorebook(tx, req.params.id, { throwOnError: true });
        return result;
      });
    } catch (err) {
      if (err instanceof Error && err.message === "folderId does not belong to this lorebook") {
        return reply.status(400).send({ error: err.message });
      }
      throw err;
    }
  });

  /** Bulk editor: field changes plus key add/remove across many entries, all or nothing. */
  app.post<{ Params: { id: string } }>("/:id/entries/bulk-edit", async (req, reply) => {
    const parsed = lorebookBulkEditSchema.safeParse(req.body);
    if (!parsed.success) {
      const [issue] = validationDetails(parsed.error.issues);
      return reply.status(400).send({ error: issue?.message ?? "Invalid request" });
    }
    if (!(await storage.getById(req.params.id))) return notFound(reply, "Lorebook not found");
    try {
      return await app.db.transaction(async (tx) => {
        const result = await createLorebooksStorage(tx).bulkEditEntries(req.params.id, parsed.data);
        if (result.updated > 0) await syncCharacterBookFromLorebook(tx, req.params.id, { throwOnError: true });
        return result;
      });
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message === "One or more selected entries do not belong to this lorebook" ||
          err.message === "folderId does not belong to this lorebook")
      ) {
        return reply.status(400).send({ error: err.message });
      }
      throw err;
    }
  });

  /** Bulk editor: delete many entries of this lorebook in one pass. Unknown ids are ignored. */
  app.post<{ Params: { id: string } }>("/:id/entries/bulk-delete", async (req, reply) => {
    const parsed = lorebookBulkDeleteSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? "Invalid request" });
    if (!(await storage.getById(req.params.id))) return notFound(reply, "Lorebook not found");
    const result = await storage.bulkRemoveEntries(req.params.id, parsed.data.entryIds, (tx) =>
      syncCharacterBookFromLorebook(tx, req.params.id, { throwOnError: true }),
    );
    return result;
  });

  app.post<{ Params: { id: string } }>("/:id/entries/transfer", async (req, reply) => {
    const body = req.body as {
      entryIds?: unknown;
      targetLorebookId?: unknown;
      operation?: unknown;
    };
    const entryIds = Array.isArray(body.entryIds)
      ? Array.from(new Set(body.entryIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)))
      : [];
    const targetLorebookId = typeof body.targetLorebookId === "string" ? body.targetLorebookId.trim() : "";
    const operation: EntryTransferOperation = body.operation === "move" ? "move" : "copy";

    if (entryIds.length === 0) {
      return reply.status(400).send({ error: "entryIds array is required" });
    }
    if (!targetLorebookId) {
      return reply.status(400).send({ error: "targetLorebookId is required" });
    }
    if (operation === "move" && targetLorebookId === req.params.id) {
      return reply.status(400).send({ error: "Choose a different lorebook to move entries" });
    }

    const outcome = await transferLorebookEntries(app.db, req.params.id, entryIds, targetLorebookId, operation);
    if (!outcome.ok) return reply.status(outcome.status).send({ error: outcome.error });
    return outcome.result;
  });

  app.put<{ Params: { id: string } }>("/:id/entries/reorder", async (req, reply) => {
    const body = req.body as { entryIds?: unknown; folderId?: unknown };
    const entryIds = Array.isArray(body.entryIds)
      ? body.entryIds.filter((id): id is string => typeof id === "string")
      : [];
    if (entryIds.length === 0) {
      return reply.status(400).send({ error: "entryIds array is required" });
    }
    // folderId scopes the reorder to a single container:
    //   undefined → legacy behaviour (renumber every entry in the lorebook)
    //   null      → root-level entries only
    //   string    → entries inside that folder only
    let folderId: string | null | undefined;
    if (body.folderId === null) folderId = null;
    else if (typeof body.folderId === "string") folderId = body.folderId;
    else folderId = undefined;
    return storage.reorderEntries(req.params.id, entryIds, folderId);
  });

  // Folders

  app.get<{ Params: { id: string } }>("/:id/folders", async (req) => {
    return storage.listFolders(req.params.id);
  });

  app.post<{ Params: { id: string } }>("/:id/folders", async (req, reply) => {
    const input = createLorebookFolderSchema.parse(req.body);
    if (input.parentFolderId !== null) {
      // Nesting under a parent: the parent must exist in this lorebook. A brand-new
      // folder has no descendants, so a missing/foreign parent is the only risk
      // here — the full descendant-cycle check runs on move (PATCH) below.
      const parent = await storage.getFolder(input.parentFolderId, req.params.id);
      if (!parent) {
        return reply.status(400).send({ error: "Parent folder not found in this lorebook" });
      }
    }
    return storage.createFolder(req.params.id, input);
  });

  app.patch<{ Params: { id: string; folderId: string } }>("/:id/folders/:folderId", async (req, reply) => {
    const input = updateLorebookFolderSchema.parse(req.body);
    // Re-parenting: validate against the lorebook's folder set (no self-parent,
    // same lorebook, no descendant cycle) before persisting.
    if (input.parentFolderId !== undefined) {
      const folders = (await storage.listFolders(req.params.id)) as LorebookFolder[];
      const check = canReparentFolder(folders, req.params.folderId, input.parentFolderId);
      if (!check.ok) {
        return reply.status(400).send({ error: check.reason });
      }
    }
    // Scope by lorebookId so /lorebooks/A/folders/B can't update folder B if
    // it actually belongs to lorebook X.
    const updated = await storage.updateFolder(req.params.folderId, input, req.params.id);
    if (!updated) return notFound(reply, "Folder not found");
    return updated;
  });

  app.delete<{ Params: { id: string; folderId: string }; Querystring: { cascade?: string } }>(
    "/:id/folders/:folderId",
    async (req, reply) => {
      // Scope by lorebookId so a request to /lorebooks/A/folders/B cannot
      // reach a folder belonging to lorebook X and reparent its entries.
      // `?cascade=true` deletes the folder's whole subtree instead of promoting it.
      const cascade = req.query.cascade === "true";
      await storage.removeFolder(req.params.folderId, req.params.id, cascade);
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { id: string; folderId: string } }>("/:id/folders/:folderId/clone", async (req, reply) => {
    // Deep-clone the folder, its entries, and its whole sub-folder subtree into
    // the same lorebook. Scoped by lorebookId so /lorebooks/A/folders/B can't
    // clone a folder that belongs to lorebook X.
    const existing = await storage.getFolder(req.params.folderId, req.params.id);
    if (!existing) return notFound(reply, "Folder not found");
    const created = await storage.cloneFolder(req.params.folderId, req.params.id);
    return reply.status(201).send(created);
  });

  app.put<{ Params: { id: string } }>("/:id/folders/reorder", async (req, reply) => {
    const body = req.body as { folderIds?: unknown };
    const folderIds = Array.isArray(body.folderIds)
      ? body.folderIds.filter((id): id is string => typeof id === "string")
      : [];
    if (folderIds.length === 0) {
      return reply.status(400).send({ error: "folderIds array is required" });
    }
    return storage.reorderFolders(req.params.id, folderIds);
  });

  // Search

  app.get("/search/entries", async (req) => {
    const { q: query = "", limit } = req.query as Record<string, unknown>;
    // A repeated parameter arrives as an array; only a single text value is a query.
    if (typeof query !== "string" || !query || (limit !== undefined && typeof limit !== "string")) return [];
    const matches = await storage.searchEntries(query);
    // Optional, for callers that show a few hits (the omnibar); absent keeps every match.
    const cap = limit ? Math.min(Math.max(parseInt(limit, 10) || 0, 1), 50) : matches.length;
    return matches.slice(0, cap);
  });

  // Picked entries by id, without reading every book they might be in (#9645). Only entries play would
  // read come back: an off entry, folder or book is left out. Slim rows, for pickers that list picks.
  app.post("/entries/eligible", async (req, reply) => {
    const ids = (req.body as { ids?: unknown } | null)?.ids;
    if (!Array.isArray(ids) || ids.length > 500 || !ids.every((id) => typeof id === "string")) {
      return reply.status(400).send({ error: "ids must be a list of at most 500 entry ids" });
    }
    const entries = await storage.listEligibleEntriesByIds(ids as string[], { unlimited: true });
    return entries.map((entry) => ({
      id: entry.id,
      lorebookId: entry.lorebookId,
      name: entry.name,
      enabled: entry.enabled,
      constant: entry.constant,
      order: entry.order,
    }));
  });

  // Fill in {{include::...}} in a message the user is sending (#7607)
  // Only the includes: the client then fills in every other macro, the included entry's too, so a
  // {{random}} in the entry is rolled once and stored. Comments go first, as in resolveMacros.

  app.post<{ Body: { text?: unknown; chatId?: unknown } }>("/expand-includes", async (req, reply) => {
    const text = req.body?.text;
    if (typeof text !== "string") return reply.status(400).send({ error: "text must be a string" });
    const chatId = typeof req.body?.chatId === "string" && req.body.chatId ? req.body.chatId : undefined;
    const includes = await loadLorebookIncludesFor(app.db, chatId, [text]);
    return { text: includes ? expandLorebookIncludes(stripMacroComments(text), includes) : text };
  });

  app.get<{ Params: { chatId: string } }>("/scan/:chatId", async (req) => scanChatLorebooks(app.db, req.params.chatId));

  // Test tool: which entries of this lorebook would fire on some text, and why

  app.post<{ Params: { id: string }; Body: { text?: unknown; chatId?: unknown } }>(
    "/:id/test",
    { bodyLimit: LOREBOOK_TEST_BODY_LIMIT },
    async (req, reply) => {
      const chatId = typeof req.body?.chatId === "string" && req.body.chatId.trim() ? req.body.chatId.trim() : null;
      const text = typeof req.body?.text === "string" ? req.body.text.slice(0, LOREBOOK_TEST_MAX_TEXT) : "";
      const outcome = await testLorebook(app.db, req.params.id, chatId, text);
      if (!outcome.ok) return reply.status(outcome.status).send({ error: outcome.error });
      return outcome.result;
    },
  );

  // The entry wand: writes the content of the editor's draft, and primary keys when it has none. Saves nothing.
  app.post<{ Params: { id: string; entryId: string }; Body: unknown }>(
    "/:id/entries/:entryId/generate",
    { bodyLimit: LOREBOOK_TEST_BODY_LIMIT },
    async (req, reply) => {
      const parsed = lorebookEntryGenerationSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply
          .status(400)
          .send({ error: "Invalid lorebook entry generation request", issues: parsed.error.issues });
      }
      return runEditorWand(reply, "Lorebook entry generation", (signal) =>
        generateLorebookEntry(app.db, req.params.id, req.params.entryId, parsed.data, signal),
      );
    },
  );

  // Activation statistics (counted during real generations)

  app.get<{ Params: { id: string } }>("/:id/activation-stats", async (req, reply) => {
    const lorebook = await storage.getById(req.params.id);
    if (!lorebook) return notFound(reply, "Lorebook not found");
    const entries = (await storage.listEntries(req.params.id)) as unknown as Array<{ id: string }>;
    return listLorebookActivationStats(
      app.db,
      entries.map((entry) => entry.id),
    );
  });

  // Vector status: entries whose vectors came from a model other than the Embeddings default
  // Chats that use the default skip those entries when matching by meaning, so the editor offers a re-vectorize.
  app.get<{ Params: { id: string } }>("/:id/vector-status", async (req, reply) => {
    const status = await readLorebookVectorStatus(app.db, req.params.id);
    if (!status) return notFound(reply, "Lorebook not found");
    return status;
  });

  // Vectorize: generate embeddings for all entries in a lorebook

  app.post<{ Params: { id: string } }>("/:id/vectorize", async (req, reply) => {
    // `model` is still accepted from older clients but ignored: the server resolves it below.
    const body = req.body as { connectionId: string; model?: string; onlyMissing?: boolean };
    if (!body.connectionId) {
      return reply.status(400).send({ error: "connectionId is required" });
    }
    const outcome = await vectorizeLorebook(app.db, req.params.id, body);
    if (!outcome.ok) return reply.status(outcome.status).send({ error: outcome.error });
    return outcome.result;
  });

  app.delete<{ Params: { id: string } }>("/:id/vectors", async (req, reply) => {
    const lorebook = await storage.getById(req.params.id);
    if (!lorebook) return notFound(reply, "Lorebook not found");

    const entries = (await storage.listEntries(req.params.id)) as Array<Record<string, unknown>>;
    const cleared = entries.filter((entry) => Array.isArray(entry.embedding) && entry.embedding.length > 0).length;
    await storage.clearEntryEmbeddings(req.params.id);
    return { cleared, total: entries.length };
  });
}
