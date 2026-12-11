import {
  discardLorebookImage,
  embedLorebookImages,
  readLorebookImageDataUrl,
  saveLorebookImage,
  LOREBOOK_IMAGE_MAX_BYTES,
  LOREBOOK_EXPORT_IMAGE_MAX_BYTES,
} from "../services/lorebook/lorebook-images.js";
// ──────────────────────────────────────────────
// Routes: Lorebooks
// ──────────────────────────────────────────────
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { DECISION_SETTINGS_KEYS } from "../services/decision/decision-default.js";
import {
  cachedPromptDecisionAnswers,
  createLorebookDecisionResolver,
  latestTurnDecisionId,
  promptDecisionCacheKey,
} from "../services/decision/prompt-decisions.js";
import type { FastifyInstance } from "fastify";
import type { DB } from "../db/connection.js";
import { eq } from "../db/file-query.js";
import { lorebookEntries } from "../db/schema/index.js";
import { existsSync } from "fs";
import { mkdir, readFile, writeFile } from "fs/promises";
import { extname, join } from "path";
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
  BUILTIN_EMBEDDING_CONNECTION_ID,
  LOCAL_SIDECAR_CONNECTION_ID,
  canReparentFolder,
  estimateTextTokens,
  expandLorebookIncludes,
  exportLorebookText,
  parseLorebookDecisionActivation,
  stripMacroComments,
  type CreateLorebookEntryInput,
  type LorebookEntryTimingState,
  type Lorebook,
  type LorebookEntry,
  type LorebookFolder,
} from "@marinara-engine/shared";
import type { ExportEnvelope } from "@marinara-engine/shared";
import { setLorebooksEnabledSchema, type SetLorebooksEnabledResult } from "@marinara-engine/shared";
import { createLorebooksStorage } from "../services/storage/lorebooks.storage.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import { personaPromptFields, resolveChatUserIdentity } from "../services/chat-user-identity.js";
import { createGameStateStorage } from "../services/storage/game-state.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { filterRelevantLorebooks, processLorebooks } from "../services/lorebook/index.js";
import { runLorebookTestScan } from "../services/lorebook/test-scan.js";
import { loadLorebookIncludesFor } from "../services/prompt/macro-context.js";
import { listLorebookActivationStats } from "../services/lorebook/activation-stats.js";
import {
  buildLorebookEntryEmbeddingText,
  buildLorebookSemanticEmbeddingsById,
} from "../services/lorebook/embeddings.js";
import { resolveOwnerSpatialProjection } from "../services/spatial-context/projection.js";
import { resolveLorebookScopeExclusions } from "../services/lorebook/game-lorebook-scope.js";
import { capabilityPromptLocation } from "../services/generation/capability-prompt-runtime.js";
import {
  buildPromptMacroContext,
  resolveMacrosWithVariableSnapshot,
  resolvePromptIdleDuration,
  setLorebookEntryCounts,
} from "../services/prompt/index.js";
import { parseGameStateRow, resolveVisibleGameStateAnchor } from "./generate/generate-route-utils.js";
import { cardPromptText } from "../services/prompt/card-text.js";
import {
  syncCharacterBookFromLorebook,
  clearCharacterEmbeddedLorebook,
  resolveEmbeddedCharacterId,
  stPosition,
  stSelectiveLogic,
} from "../services/lorebook/character-book-sync.js";
import { getLocalSidecarProvider, LOCAL_SIDECAR_MODEL } from "../services/llm/local-sidecar.js";
import { isEmbeddingVector } from "../services/llm/embedding-vector.js";
import {
  createMemoryRecallEmbeddingSpaceId,
  formatMemoryRecallEmbeddingTexts,
  readDefaultEmbeddingConnectionId,
  resolveDefaultEmbeddingSource,
  resolveMemoryRecallEmbeddingSource,
  resolvePseudoEmbeddingSource,
} from "../services/memory-recall-embedding.js";
import { sidecarModelService } from "../services/sidecar/sidecar-model.service.js";
import { normalizeTimestampOverrides } from "../services/import/import-timestamps.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { uniqueExportName } from "../utils/export-stream.js";
import { extensionFromImageMime, isAllowedImageBuffer, resolveInside, toSafeExportName } from "../utils/security.js";
import { parseLibraryPageQuery } from "../utils/list-pagination.js";
import { createSeededRandom } from "../services/lorebook/seeded-random.js";
import { lorebookTextRoutes } from "./lorebook-text.routes.js";
import AdmZip from "adm-zip";
import { notFound } from "../utils/not-found.js";
import { registerLibraryTrashPurger } from "../services/storage/library-trash.js";

const LOREBOOK_IMAGES_DIR = join(DATA_DIR, "lorebooks", "images");
/** Pasted test text is capped; the scanner only looks at recent context anyway. */
const LOREBOOK_TEST_MAX_TEXT = 200_000;
/** Request cap for the test route: room for the capped text in any encoding, far below the upload limit. */
const LOREBOOK_TEST_BODY_LIMIT = 1024 * 1024;

function parseCsvQuery(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

type ExportFormat = "native" | "compatible";
type EntryTransferOperation = "copy" | "move";

function parseImageUpload(image: string): { buffer: Buffer; hintedExt: string } {
  let base64 = image;
  let hintedExt = "png";
  if (base64.startsWith("data:")) {
    const match = base64.match(/^data:image\/([\w.+-]+);base64,/i);
    if (match?.[1]) {
      hintedExt = match[1].replace("+xml", "");
      base64 = base64.slice(base64.indexOf(",") + 1);
    }
  }
  return { buffer: Buffer.from(base64, "base64"), hintedExt };
}

function getSafeLorebookImagePath(filename: string): string | null {
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) return null;
  try {
    return resolveInside(LOREBOOK_IMAGES_DIR, filename);
  } catch {
    return null;
  }
}

function resolveExportFormat(query: unknown, fallback: ExportFormat = "native"): ExportFormat {
  const raw = query && typeof query === "object" ? (query as Record<string, unknown>).format : undefined;
  return raw === "compatible" ? "compatible" : fallback;
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      return value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function stRole(value: unknown): number {
  return value === "user" ? 1 : value === "assistant" ? 2 : 0;
}

function resolveScanGenerationTriggers(mode: unknown): string[] {
  const modeTrigger = mode === "game" ? "game" : typeof mode === "string" && mode.trim() ? mode.trim() : "roleplay";
  return Array.from(new Set(["test_scan", modeTrigger, "chat"]));
}

type CachedLorebookScanEntry = {
  id: string;
  /** Absent on scans compacted by the opt-in LOREBOOK_COMPACT_STORED_SCANS; the stored entry text is shown instead. */
  content?: string;
  matchedKeys: string[];
  activationSources: string[];
  matchType?: "keyword" | "semantic" | "constant" | "sticky";
  semanticScore?: number;
  /** A compacted scan drops `content` here when the entry has a stored row; that row supplies the text. */
  providerEntry?: Pick<LorebookEntry, "id" | "lorebookId" | "name" | "order" | "keys" | "constant" | "selective"> & {
    content?: string;
  };
};

type CachedLorebookScan = {
  activatedEntries: CachedLorebookScanEntry[];
  budgetSkippedEntries: Array<Record<string, unknown>>;
  chanceSkippedEntries: Array<Record<string, unknown>>;
  totalTokensEstimate: number;
  totalEntries: number;
};

function parseRecord(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function normalizeCachedLorebookScan(raw: unknown): CachedLorebookScan | null {
  const value = parseRecord(raw);
  if (
    !Object.prototype.hasOwnProperty.call(value, "activatedEntries") &&
    !Object.prototype.hasOwnProperty.call(value, "budgetSkippedEntries")
  ) {
    return null;
  }

  const activatedEntries = Array.isArray(value.activatedEntries)
    ? value.activatedEntries.flatMap((entry): CachedLorebookScanEntry[] => {
        const candidate = parseRecord(entry);
        if (typeof candidate.id !== "string") return [];
        const provider = parseRecord(candidate.providerEntry);
        const providerEntry: CachedLorebookScanEntry["providerEntry"] =
          provider.id === candidate.id &&
          typeof provider.lorebookId === "string" &&
          typeof provider.name === "string" &&
          (provider.content === undefined || typeof provider.content === "string") &&
          typeof provider.order === "number" &&
          Number.isFinite(provider.order) &&
          Array.isArray(provider.keys) &&
          provider.keys.every((key) => typeof key === "string") &&
          typeof provider.constant === "boolean" &&
          typeof provider.selective === "boolean"
            ? {
                id: candidate.id,
                lorebookId: provider.lorebookId,
                name: provider.name,
                ...(typeof provider.content === "string" ? { content: provider.content } : {}),
                order: provider.order,
                keys: provider.keys,
                constant: provider.constant,
                selective: provider.selective,
              }
            : undefined;
        return [
          {
            id: candidate.id,
            ...(providerEntry ? { providerEntry } : {}),
            ...(typeof candidate.content === "string" ? { content: candidate.content } : {}),
            matchedKeys: Array.isArray(candidate.matchedKeys)
              ? candidate.matchedKeys.filter((key): key is string => typeof key === "string")
              : [],
            activationSources: Array.isArray(candidate.activationSources)
              ? candidate.activationSources.filter((source): source is string => typeof source === "string")
              : [],
            ...(candidate.matchType === "keyword" ||
            candidate.matchType === "semantic" ||
            candidate.matchType === "constant" ||
            candidate.matchType === "sticky"
              ? { matchType: candidate.matchType }
              : {}),
            ...(typeof candidate.semanticScore === "number" && Number.isFinite(candidate.semanticScore)
              ? { semanticScore: candidate.semanticScore }
              : {}),
          },
        ];
      })
    : [];

  const budgetSkippedEntries = Array.isArray(value.budgetSkippedEntries)
    ? value.budgetSkippedEntries.flatMap((entry): Array<Record<string, unknown>> => {
        const candidate = parseRecord(entry);
        return typeof candidate.id === "string" ? [candidate] : [];
      })
    : [];

  const chanceSkippedEntries = Array.isArray(value.chanceSkippedEntries)
    ? value.chanceSkippedEntries.flatMap((entry): Array<Record<string, unknown>> => {
        const candidate = parseRecord(entry);
        return typeof candidate.id === "string" ? [candidate] : [];
      })
    : [];

  const totalTokensEstimate =
    typeof value.totalTokensEstimate === "number" && Number.isFinite(value.totalTokensEstimate)
      ? value.totalTokensEstimate
      : estimateTextTokens(activatedEntries.map((entry) => entry.content).join(""));
  const totalEntries =
    typeof value.totalEntries === "number" && Number.isFinite(value.totalEntries)
      ? value.totalEntries
      : activatedEntries.length;

  return {
    activatedEntries,
    budgetSkippedEntries,
    chanceSkippedEntries,
    totalTokensEstimate,
    totalEntries,
  };
}

function selectMessagesForLastGenerationScan<T extends { role: string }>(messages: T[]): T[] {
  let lastGeneratedIndex = -1;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]!;
    if (message.role === "assistant" || message.role === "narrator") {
      lastGeneratedIndex = index;
      break;
    }
  }
  if (lastGeneratedIndex < 0) return messages;
  return messages.slice(0, lastGeneratedIndex);
}

function stringifyForSeed(value: unknown): string {
  try {
    const replacer = (_key: string, item: unknown): unknown => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return item;
      const record = item as Record<string, unknown>;
      return Object.keys(record)
        .sort()
        .reduce<Record<string, unknown>>((sorted, key) => {
          sorted[key] = record[key];
          return sorted;
        }, {});
    };
    return JSON.stringify(value ?? null, replacer) ?? "null";
  } catch {
    return "null";
  }
}

function buildCompatibleLorebookExport(lb: Record<string, unknown>, entries: Array<Record<string, unknown>>) {
  const exportedEntries = Object.fromEntries(
    entries.map((entry, index) => [
      String(index),
      {
        uid: index,
        key: asStringArray(entry.keys),
        keysecondary: asStringArray(entry.secondaryKeys),
        comment: String(entry.name ?? `Entry ${index + 1}`),
        description: String(entry.description ?? ""),
        content: String(entry.content ?? ""),
        disable: entry.enabled === false,
        constant: entry.constant === true,
        selective: entry.selective === true,
        selectiveLogic: stSelectiveLogic(entry.selectiveLogic),
        order: Number(entry.order ?? 100),
        position: stPosition(entry.position),
        outletName: String(entry.outletName ?? ""),
        depth: Number(entry.depth ?? 4),
        // SillyTavern reads probability only with useProbability on, and expects a number (100 = always).
        probability: typeof entry.probability === "number" ? entry.probability : 100,
        useProbability: typeof entry.probability === "number",
        scanDepth: entry.scanDepth ?? null,
        matchWholeWords: entry.matchWholeWords === true,
        caseSensitive: entry.caseSensitive === true,
        role: stRole(entry.role),
        group: String(entry.group ?? ""),
        groupWeight: entry.groupWeight ?? null,
        sticky: entry.sticky ?? null,
        cooldown: entry.cooldown ?? null,
        delay: entry.delay ?? null,
        ephemeral: entry.ephemeral ?? null,
        locked: entry.locked === true,
        useRegex: entry.useRegex === true,
        regex: entry.useRegex === true,
        preventRecursion: entry.preventRecursion === true,
        excludeRecursion: entry.excludeRecursion === true,
        delayUntilRecursion: entry.delayUntilRecursion === true,
        vectorized: entry.excludeFromVectorization !== true,
        extensions: { marinaraImages: entry.images ?? [] },
        // Marinara extension, ignored by SillyTavern and read back on import (#6570).
        ...parseLorebookDecisionActivation(entry),
      },
    ]),
  );

  return {
    name: String(lb.name ?? "Lorebook"),
    extensions: {
      marinara: {
        exportedAt: new Date().toISOString(),
        source: "Marinara Engine compatibility export",
      },
    },
    entries: exportedEntries,
  };
}

function buildTransferredEntryInput(
  entry: LorebookEntry,
  targetLorebookId: string,
  order: number,
): CreateLorebookEntryInput {
  return {
    lorebookId: targetLorebookId,
    name: entry.name,
    content: entry.content,
    images: entry.images ?? [],
    description: entry.description,
    keys: entry.keys,
    secondaryKeys: entry.secondaryKeys,
    enabled: entry.enabled,
    constant: entry.constant,
    selective: entry.selective,
    selectiveLogic: entry.selectiveLogic,
    probability: entry.probability,
    scanDepth: entry.scanDepth,
    matchWholeWords: entry.matchWholeWords,
    caseSensitive: entry.caseSensitive,
    useRegex: entry.useRegex,
    characterFilterMode: entry.characterFilterMode,
    characterFilterIds: entry.characterFilterIds,
    characterTagFilterMode: entry.characterTagFilterMode,
    characterTagFilters: entry.characterTagFilters,
    generationTriggerFilterMode: entry.generationTriggerFilterMode,
    generationTriggerFilters: entry.generationTriggerFilters,
    additionalMatchingSources: entry.additionalMatchingSources,
    position: entry.position,
    outletName: entry.outletName,
    depth: entry.depth,
    order,
    role: entry.role,
    sticky: entry.sticky,
    cooldown: entry.cooldown,
    delay: entry.delay,
    ephemeral: entry.ephemeral,
    group: entry.group,
    groupWeight: entry.groupWeight,
    folderId: null,
    preventRecursion: entry.preventRecursion,
    excludeRecursion: entry.excludeRecursion,
    delayUntilRecursion: entry.delayUntilRecursion,
    excludeFromVectorization: entry.excludeFromVectorization,
    locked: entry.locked,
    tag: entry.tag,
    relationships: entry.relationships,
    dynamicState: entry.dynamicState,
    activationConditions: entry.activationConditions,
    schedule: entry.schedule,
    decisionStatement: entry.decisionStatement,
    decisionMode: entry.decisionMode,
  };
}

export async function lorebooksRoutes(app: FastifyInstance) {
  const storage = createLorebooksStorage(app.db);

  // Markdown / CSV import and export (/import-text, /:id/import-text, /:id/export-text).
  await app.register(lorebookTextRoutes);

  // ── Lorebooks CRUD ──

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

  app.get<{ Params: { filename: string } }>("/images/file/:filename", async (req, reply) => {
    const filepath = getSafeLorebookImagePath(req.params.filename);
    if (!filepath || !existsSync(filepath)) return notFound(reply, "Image not found");

    const buffer = await readFile(filepath);
    const imageInfo = isAllowedImageBuffer(buffer, extname(req.params.filename));
    if (!imageInfo) return notFound(reply, "Image not found");

    return reply
      .header("Content-Type", imageInfo.mimeType)
      .header("Cache-Control", "public, max-age=31536000, immutable")
      .send(buffer);
  });

  app.get<{ Params: { filename: string } }>("/entry-images/:filename", async (req, reply) => {
    const data = await readLorebookImageDataUrl(`/api/lorebooks/entry-images/${req.params.filename}`);
    if (!data) return notFound(reply, "Image not found");
    const separator = data.indexOf(",");
    return reply
      .header("Content-Type", data.slice(5, data.indexOf(";")))
      .header("Cache-Control", "private, max-age=31536000, immutable")
      .header("X-Content-Type-Options", "nosniff")
      .send(Buffer.from(data.slice(separator + 1), "base64"));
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
    return app.db.transaction(async (tx) => {
      const storage = createLorebooksStorage(tx);
      const result: SetLorebooksEnabledResult = { changedIds: [], unchangedIds: [], missingIds: [] };
      for (const id of ids) {
        const lorebook = await storage.getById(id);
        if (!lorebook) {
          result.missingIds.push(id);
          continue;
        }
        if (lorebook.enabled === enabled) {
          result.unchangedIds.push(id);
          continue;
        }
        const updated = await storage.update(id, { enabled });
        if (!updated) {
          result.missingIds.push(id);
          continue;
        }
        await syncCharacterBookFromLorebook(tx, id, { throwOnError: true });
        result.changedIds.push(id);
      }
      return result;
    });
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
    await mkdir(LOREBOOK_IMAGES_DIR, { recursive: true });
    const filename = `lorebook-${req.params.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const filepath = resolveInside(LOREBOOK_IMAGES_DIR, filename);
    await writeFile(filepath, buffer);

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

  // ── Export ──

  app.get<{ Params: { id: string }; Querystring: { format?: ExportFormat } }>("/:id/export", async (req, reply) => {
    const lb = (await storage.getById(req.params.id)) as Record<string, unknown> | null;
    if (!lb) return notFound(reply, "Lorebook not found");
    const entries = await embedLorebookImages(
      (await storage.listEntries(req.params.id)) as Array<Record<string, unknown>>,
    );
    const folders = await storage.listFolders(req.params.id);
    const format = resolveExportFormat(req.query);
    if (format === "compatible") {
      return reply
        .header(
          "Content-Disposition",
          `attachment; filename="${encodeURIComponent(String(lb.name || "lorebook"))}.json"`,
        )
        .send(buildCompatibleLorebookExport(lb, entries));
    }
    const envelope: ExportEnvelope = {
      type: "marinara_lorebook",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: { lorebook: lb, entries, folders },
    };
    return reply
      .header(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(String(lb.name || "lorebook"))}.marinara.json"`,
      )
      .send(envelope);
  });

  app.post("/export-bulk", async (req, reply) => {
    const { ids, format = "native" } = req.body as {
      ids?: string[];
      format?: ExportFormat | "markdown" | "csv";
    };
    if (!Array.isArray(ids) || ids.length === 0) {
      return reply.status(400).send({ error: "ids array is required" });
    }

    const zip = new AdmZip();
    const usedNames = new Set<string>();
    const exportBudget = { remainingBytes: LOREBOOK_EXPORT_IMAGE_MAX_BYTES };
    let exportedCount = 0;
    for (const id of ids) {
      const lb = (await storage.getById(id)) as Record<string, unknown> | null;
      if (!lb) continue;
      const safeStem = toSafeExportName(String(lb.name || "lorebook"), `lorebook-${exportedCount + 1}`);
      if (format === "markdown" || format === "csv") {
        const entries = (await storage.listEntries(id)) as LorebookEntry[];
        const folders = (await storage.listFolders(id)) as LorebookFolder[];
        const text = exportLorebookText(format, { name: String(lb.name ?? ""), entries, folders });
        const content = format === "csv" ? `\uFEFF${text}` : text;
        zip.addFile(
          uniqueExportName(usedNames, safeStem, format === "csv" ? "csv" : "md"),
          Buffer.from(content, "utf-8"),
        );
        exportedCount++;
        continue;
      }
      const entries = await embedLorebookImages(
        (await storage.listEntries(id)) as Array<Record<string, unknown>>,
        exportBudget,
      );
      const folders = await storage.listFolders(id);
      if (format === "compatible") {
        zip.addFile(
          uniqueExportName(usedNames, safeStem, "json"),
          Buffer.from(JSON.stringify(buildCompatibleLorebookExport(lb, entries), null, 2), "utf-8"),
        );
        exportedCount++;
        continue;
      }
      const envelope: ExportEnvelope = {
        type: "marinara_lorebook",
        version: 1,
        exportedAt: new Date().toISOString(),
        data: { lorebook: lb, entries, folders },
      };
      zip.addFile(
        uniqueExportName(usedNames, safeStem, "marinara.json"),
        Buffer.from(JSON.stringify(envelope, null, 2), "utf-8"),
      );
      exportedCount++;
    }

    if (exportedCount === 0) {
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
      .send(zip.toBuffer());
  });

  // ── Entries CRUD ──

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
        const created = await createLorebooksStorage(tx).createEntry(input);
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

  // ── Bulk operations ──

  app.post<{ Params: { id: string } }>("/:id/entries/bulk", async (req, reply) => {
    try {
      const body = req.body as { entries: unknown[] };
      const entries = (body.entries ?? []).map((e: unknown) => {
        const { lorebookId, ...rest } = createLorebookEntrySchema.parse({
          ...(e as Record<string, unknown>),
          lorebookId: req.params.id,
        });
        return rest;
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

    const sourceLorebook = await storage.getById(req.params.id);
    if (!sourceLorebook) return notFound(reply, "Source lorebook not found");
    const targetLorebook = await storage.getById(targetLorebookId);
    if (!targetLorebook) return notFound(reply, "Target lorebook not found");

    const sourceEntries: LorebookEntry[] = [];
    for (const entryId of entryIds) {
      const entry = (await storage.getEntry(entryId)) as LorebookEntry | null;
      if (entry?.lorebookId === req.params.id) sourceEntries.push(entry);
    }
    if (sourceEntries.length === 0) {
      return notFound(reply, "No matching entries found in the source lorebook");
    }

    const created: LorebookEntry[] = [];
    const transfer = async (tx: DB) => {
      const transactionalStorage = createLorebooksStorage(tx);
      // Read again after admission: queued edits must not be replaced by stale copies.
      sourceEntries.length = 0;
      for (const entryId of entryIds) {
        const entry = (await transactionalStorage.getEntry(entryId)) as LorebookEntry | null;
        if (entry?.lorebookId === req.params.id) sourceEntries.push(entry);
      }
      if (!sourceEntries.length || !(await transactionalStorage.getById(targetLorebookId))) {
        throw Object.assign(new Error("Source entries or target lorebook no longer exist"), { statusCode: 409 });
      }
      const targetEntries = (await transactionalStorage.listEntries(targetLorebookId)) as LorebookEntry[];
      const maxTargetOrder = targetEntries.reduce((max, entry) => Math.max(max, entry.order ?? 0), 0);
      for (const [index, entry] of sourceEntries.entries()) {
        const transferred = (await transactionalStorage.createEntry(
          buildTransferredEntryInput(entry, targetLorebookId, maxTargetOrder + (index + 1) * 10),
        )) as LorebookEntry | null;
        if (!transferred) throw new Error("Failed to create transferred lorebook entry");
        created.push(transferred);
      }
      if (operation === "move") {
        for (const entry of sourceEntries) {
          await tx.delete(lorebookEntries).where(eq(lorebookEntries.id, entry.id));
        }
        await syncCharacterBookFromLorebook(tx, req.params.id, { throwOnError: true });
      }
      await syncCharacterBookFromLorebook(tx, targetLorebookId, { throwOnError: true });
      return operation === "move" ? sourceEntries.map((entry) => entry.id) : [];
    };
    if (operation === "move") {
      // Acquire chat metadata queues BEFORE the transaction, matching ordinary deletion.
      // Copies, removals and reference cleanup roll back together on any failure.
      await createChatsStorage(app.db).pruneLorebookChatMetadata(transfer);
    } else {
      await app.db.transaction(transfer);
    }

    return {
      operation,
      sourceLorebookId: req.params.id,
      targetLorebookId,
      requested: entryIds.length,
      transferred: sourceEntries.length,
      created,
    };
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

  // ── Folders ──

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

  // ── Search ──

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

  // ── Active entries (for prompt injection) ──

  app.get("/active/entries", async () => {
    return storage.listActiveEntries();
  });

  // ── Fill in {{include::...}} in a message the user is sending (#7607) ──
  // Only the includes: the client then fills in every other macro, the included entry's too, so a
  // {{random}} in the entry is rolled once and stored. Comments go first, as in resolveMacros.

  app.post<{ Body: { text?: unknown; chatId?: unknown } }>("/expand-includes", async (req, reply) => {
    const text = req.body?.text;
    if (typeof text !== "string") return reply.status(400).send({ error: "text must be a string" });
    const chatId = typeof req.body?.chatId === "string" && req.body.chatId ? req.body.chatId : undefined;
    const includes = await loadLorebookIncludesFor(app.db, chatId, [text]);
    return { text: includes ? expandLorebookIncludes(stripMacroComments(text), includes) : text };
  });

  // ── Scan chat for activated entries ──

  app.get<{ Params: { chatId: string } }>("/scan/:chatId", async (req) => {
    const { chatId } = req.params;
    const chatsStorage = createChatsStorage(app.db);
    const chatMessages = await chatsStorage.listMessages(chatId);
    // CONST entries activate regardless of message content, so the scan
    // must run even when the chat has no messages.

    // Load chat to get characterIds and activeLorebookIds from metadata
    const chat = await chatsStorage.getById(chatId);
    let characterIds: string[] = [];
    let personaId: string | null = null;
    let identityForScan: Awaited<ReturnType<typeof resolveChatUserIdentity>> = null;
    let activeLorebookIds: string[] = [];
    let chatMeta: Record<string, unknown> = {};
    if (chat) {
      try {
        identityForScan = await resolveChatUserIdentity(createCharactersStorage(app.db), chat);
        personaId = identityForScan?.source === "persona" ? identityForScan.id : null;
        if (identityForScan?.source === "character") characterIds.push(identityForScan.id);
      } catch {
        /* ignore */
      }
      try {
        const chatCharacterIds =
          typeof chat.characterIds === "string"
            ? JSON.parse(chat.characterIds)
            : ((chat.characterIds as string[]) ?? []);
        characterIds = [...characterIds, ...chatCharacterIds];
      } catch {
        /* ignore */
      }
      try {
        chatMeta =
          typeof chat.metadata === "string"
            ? JSON.parse(chat.metadata)
            : ((chat.metadata as Record<string, unknown>) ?? {});
        activeLorebookIds = Array.isArray(chatMeta.activeLorebookIds) ? chatMeta.activeLorebookIds : [];
      } catch {
        /* ignore */
      }
    }

    const lorebookNameById = new Map(
      ((await storage.list()) as unknown as Array<{ id: string; name: string }>).map((book) => [book.id, book.name]),
    );

    const latestGeneratedMessage = (() => {
      for (let index = chatMessages.length - 1; index >= 0; index--) {
        const message = chatMessages[index]!;
        if (message.role === "assistant" || message.role === "narrator") return message;
      }
      return null;
    })();
    if (latestGeneratedMessage) {
      let cachedScan: CachedLorebookScan | null = null;
      try {
        const swipes = await chatsStorage.getSwipes(latestGeneratedMessage.id);
        const activeSwipe = swipes.find((swipe: any) => swipe.index === latestGeneratedMessage.activeSwipeIndex);
        cachedScan = normalizeCachedLorebookScan(parseRecord(activeSwipe?.extra).lorebookScan);
      } catch {
        cachedScan = null;
      }
      cachedScan ??= normalizeCachedLorebookScan(parseRecord(latestGeneratedMessage.extra).lorebookScan);

      if (cachedScan) {
        // Entries stored without text (opt-in LOREBOOK_COMPACT_STORED_SCANS) fall back to the entry's stored text.
        const resolvedContentById = new Map<string, string>();
        for (const entry of cachedScan.activatedEntries)
          if (entry.content !== undefined) resolvedContentById.set(entry.id, entry.content);
        const matchedKeysById = new Map(cachedScan.activatedEntries.map((entry) => [entry.id, entry.matchedKeys]));
        const matchTypeById = new Map(cachedScan.activatedEntries.map((entry) => [entry.id, entry.matchType]));
        const semanticScoreById = new Map(cachedScan.activatedEntries.map((entry) => [entry.id, entry.semanticScore]));
        const activationSourcesById = new Map(
          cachedScan.activatedEntries.map((entry) => [entry.id, entry.activationSources]),
        );
        const providerEntryById = new Map(
          cachedScan.activatedEntries.flatMap((entry) =>
            entry.providerEntry ? [[entry.id, entry.providerEntry] as const] : [],
          ),
        );
        const activeEntries =
          cachedScan.activatedEntries.length > 0
            ? await Promise.all(
                cachedScan.activatedEntries.map(async (entry) => {
                  const provider = providerEntryById.get(entry.id);
                  if (provider?.content !== undefined) return provider;
                  // A compacted provider entry keeps the provider's name and order; the stored row has its text.
                  // With no stored row there is no text left, so the entry stays out.
                  const stored = await storage.getEntry(entry.id);
                  return stored && provider ? { ...stored, name: provider.name, order: provider.order } : stored;
                }),
              ).then((entries) => entries.filter(Boolean))
            : [];

        return {
          entries: activeEntries.map((e) => ({
            id: (e as Record<string, unknown>).id,
            name: (e as Record<string, unknown>).name,
            content:
              resolvedContentById.get(String((e as Record<string, unknown>).id)) ??
              (e as Record<string, unknown>).content,
            keys: (e as Record<string, unknown>).keys,
            lorebookId: (e as Record<string, unknown>).lorebookId,
            order: (e as Record<string, unknown>).order,
            constant: (e as Record<string, unknown>).constant,
            lorebookName: lorebookNameById.get(String((e as Record<string, unknown>).lorebookId)) ?? "Unknown lorebook",
            selective: (e as Record<string, unknown>).selective === true,
            matchedKeys: matchedKeysById.get(String((e as Record<string, unknown>).id)) ?? [],
            matchType: matchTypeById.get(String((e as Record<string, unknown>).id)),
            semanticScore: semanticScoreById.get(String((e as Record<string, unknown>).id)),
            activationSources: activationSourcesById.get(String((e as Record<string, unknown>).id)) ?? [],
          })),
          totalTokens: cachedScan.totalTokensEstimate,
          totalEntries: cachedScan.totalEntries,
          budgetSkippedEntries: cachedScan.budgetSkippedEntries,
          chanceSkippedEntries: cachedScan.chanceSkippedEntries,
        };
      }
    }

    const ownerSpatialProjection = await resolveOwnerSpatialProjection(chatId, {}, chatMeta);
    const lorebookScopeExclusions = resolveLorebookScopeExclusions(chat?.mode, chatMeta, {
      chatId: chat?.id,
      currentLocation: capabilityPromptLocation(ownerSpatialProjection, chat?.mode ?? ""),
    });
    const scanSourceMessages = selectMessagesForLastGenerationScan(chatMessages);
    const scanMessages = scanSourceMessages.map((m) => ({
      role: (m.role === "narrator" ? "system" : m.role) as string,
      content: typeof m.content === "string" ? m.content : "",
    }));
    const lastInput = [...scanMessages].reverse().find((message) => message.role === "user")?.content;
    const gameStateForScan =
      chat?.mode === "game"
        ? await (async () => {
            try {
              const visibleAnchor = resolveVisibleGameStateAnchor(chatMessages);
              const row = await createGameStateStorage(app.db).getForGeneration(chatId, {
                preferLatestVisible: true,
                visibleAnchor,
              });
              return row
                ? (parseGameStateRow(row as Record<string, unknown>) as unknown as Record<string, unknown>)
                : null;
            } catch {
              return null;
            }
          })()
        : null;

    const lorebookMacroResolvers = await (async () => {
      try {
        let personaName = "User";
        let personaDescription = "";
        let personaFields: {
          example?: string;
          phoneticName?: string;
          personality?: string;
          scenario?: string;
          backstory?: string;
          appearance?: string;
          publicFace?: string;
          outfit?: string;
          currentWardrobe?: string;
          wardrobeTriggers?: string;
        } = {};
        if (identityForScan) {
          personaName = identityForScan.name || personaName;
          personaDescription = cardPromptText(identityForScan.description);
          personaFields = personaPromptFields(identityForScan);
        }
        const macroContext = await buildPromptMacroContext({
          db: app.db,
          characterIds,
          personaName,
          personaDescription,
          personaFields,
          variables: {},
          lastInput,
          chatId,
          lastGenerationType: "lorebook_scan",
          idleDuration: resolvePromptIdleDuration(scanSourceMessages),
        });
        // Decision-activated entries (#6570) read the answers the scanned turn already
        // has; this preview never asks the Decision model.
        const decisionModelId =
          (await createAppSettingsStorage(app.db).get(DECISION_SETTINGS_KEYS.localDefault)) ??
          (await createConnectionsStorage(app.db).getDefaultForDecision())?.id ??
          null;
        return {
          resolveContent: (value: string, lorebookEntryCounts?: Readonly<Record<string, number>>) => {
            setLorebookEntryCounts(macroContext, lorebookEntryCounts);
            return resolveMacrosWithVariableSnapshot(value, macroContext);
          },
          resolveDecisions: createLorebookDecisionResolver({
            macroContext,
            limit: Number.POSITIVE_INFINITY,
            answer: async (plan) =>
              cachedPromptDecisionAnswers(
                plan,
                promptDecisionCacheKey(chatId, latestTurnDecisionId(scanSourceMessages), decisionModelId),
              ),
          }),
        };
      } catch {
        return undefined;
      }
    })();

    const entryStateOverrides =
      (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) &&
      typeof (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) === "object"
        ? ((chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) as Record<
            string,
            { ephemeral?: number | null; enabled?: boolean }
          >)
        : undefined;
    const entryTimingStates =
      (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) &&
      typeof (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) === "object"
        ? ((chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) as Record<
            string,
            LorebookEntryTimingState
          >)
        : undefined;
    const scanGenerationTriggers = resolveScanGenerationTriggers(chat?.mode);
    const previewRandom = createSeededRandom(
      [
        chatId,
        personaId ?? "",
        characterIds.join(","),
        activeLorebookIds.join(","),
        scanGenerationTriggers.join(","),
        stringifyForSeed(entryStateOverrides),
        stringifyForSeed(entryTimingStates),
        scanMessages.map((message) => `${message.role}\u001e${message.content}`).join("\u001f"),
      ].join("\u001d"),
    );
    const lorebookScopeFilters = {
      chatId,
      characterIds,
      personaId,
      activeLorebookIds,
      excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
      excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
    };
    let chatEmbedding: number[] | null = null;
    let semanticEmbeddingsByLorebookId: Map<string, number[] | number[][] | null> | undefined;
    let semanticSimilarityBaseline = 0;
    let semanticEmbeddingSpaceId: string | null = null;
    try {
      const activeEntries = (await storage.listActiveEntries(lorebookScopeFilters)) as unknown as LorebookEntry[];
      if (activeEntries.some((entry) => Array.isArray(entry.embedding) && entry.embedding.length > 0)) {
        const allLorebooks = (await storage.list()) as unknown as Lorebook[];
        const relevantLorebooks = filterRelevantLorebooks(allLorebooks, lorebookScopeFilters) as Lorebook[];
        const embeddingSource = await resolveMemoryRecallEmbeddingSource(app.db, {
          chatMetadata: chatMeta,
          connectionId: typeof chat?.connectionId === "string" ? chat.connectionId : null,
        });
        const semanticEmbeddings = await buildLorebookSemanticEmbeddingsById({
          lorebooks: relevantLorebooks,
          entries: activeEntries,
          scanMessages,
          embeddingSource,
        });
        chatEmbedding = semanticEmbeddings.defaultEmbedding;
        semanticEmbeddingsByLorebookId = semanticEmbeddings.embeddingsByLorebookId;
        semanticSimilarityBaseline = semanticEmbeddings.similarityBaseline;
        semanticEmbeddingSpaceId = semanticEmbeddings.embeddingSpaceId;
      }
    } catch (err) {
      logger.debug(err, "[lorebooks] Semantic scan preview failed; falling back to keyword-only preview");
    }

    const result = await processLorebooks(app.db, scanMessages, gameStateForScan, {
      chatId,
      characterIds,
      personaId,
      activeLorebookIds,
      excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
      excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
      capabilityProvider: lorebookScopeExclusions.capabilityProvider,
      chatEmbedding,
      semanticEmbeddingsByLorebookId,
      semanticEmbeddingSpaceId,
      semanticSimilarityBaseline,
      forcedEntryIds: chat?.mode === "conversation" ? [] : (ownerSpatialProjection?.lorebookEntryIds ?? []),
      tokenBudget: typeof chatMeta.lorebookTokenBudget === "number" ? chatMeta.lorebookTokenBudget : undefined,
      entryStateOverrides,
      entryTimingStates,
      previewOnly: true,
      generationTriggers: scanGenerationTriggers,
      resolveContent: lorebookMacroResolvers?.resolveContent,
      resolveDecisions: lorebookMacroResolvers?.resolveDecisions,
      random: previewRandom,
    });

    const resolvedContentById = new Map(result.activatedEntries.map((entry) => [entry.id, entry.content]));
    const matchedKeysById = new Map(result.activatedEntries.map((entry) => [entry.id, entry.matchedKeys]));
    const matchTypeById = new Map(result.activatedEntries.map((entry) => [entry.id, entry.matchType]));
    const semanticScoreById = new Map(result.activatedEntries.map((entry) => [entry.id, entry.semanticScore]));

    // Fetch full entry data for the activated IDs
    const activationSourcesById = new Map(result.activatedEntries.map((entry) => [entry.id, entry.activationSources]));
    const providerEntryById = new Map(
      result.activatedEntries.flatMap((entry) => (entry.providerEntry ? [[entry.id, entry.providerEntry]] : [])),
    );
    const activeEntries =
      result.activatedEntryIds.length > 0
        ? await Promise.all(
            result.activatedEntryIds.map(async (id) => providerEntryById.get(id) ?? (await storage.getEntry(id))),
          ).then((entries) => entries.filter(Boolean))
        : [];

    return {
      entries: activeEntries.map((e) => ({
        id: (e as Record<string, unknown>).id,
        name: (e as Record<string, unknown>).name,
        content:
          resolvedContentById.get(String((e as Record<string, unknown>).id)) ?? (e as Record<string, unknown>).content,
        keys: (e as Record<string, unknown>).keys,
        lorebookId: (e as Record<string, unknown>).lorebookId,
        order: (e as Record<string, unknown>).order,
        constant: (e as Record<string, unknown>).constant,
        selective: (e as Record<string, unknown>).selective === true,
        matchedKeys: matchedKeysById.get(String((e as Record<string, unknown>).id)) ?? [],
        lorebookName: lorebookNameById.get(String((e as Record<string, unknown>).lorebookId)) ?? "Unknown lorebook",
        matchType: matchTypeById.get(String((e as Record<string, unknown>).id)),
        semanticScore: semanticScoreById.get(String((e as Record<string, unknown>).id)),
        activationSources: activationSourcesById.get(String((e as Record<string, unknown>).id)) ?? [],
      })),
      totalTokens: result.totalTokensEstimate,
      totalEntries: result.totalEntries,
      budgetSkippedEntries: result.budgetSkippedEntries,
    };
  });

  // ── Test tool: which entries of this lorebook would fire on some text, and why ──

  app.post<{ Params: { id: string }; Body: { text?: unknown; chatId?: unknown } }>(
    "/:id/test",
    { bodyLimit: LOREBOOK_TEST_BODY_LIMIT },
    async (req, reply) => {
      const lorebook = (await storage.getById(req.params.id)) as unknown as Lorebook | null;
      if (!lorebook) return notFound(reply, "Lorebook not found");
      const chatId = typeof req.body?.chatId === "string" && req.body.chatId.trim() ? req.body.chatId.trim() : null;
      const text = typeof req.body?.text === "string" ? req.body.text.slice(0, LOREBOOK_TEST_MAX_TEXT) : "";

      let messages: Array<{ role: string; content: string }> = [];
      let activeCharacterIds: string[] = [];
      let activeCharacterTags: string[] = [];
      let generationTriggers = ["chat"];
      if (chatId) {
        const chatsStorage = createChatsStorage(app.db);
        const chat = await chatsStorage.getById(chatId);
        if (!chat) return notFound(reply, "Chat not found");
        messages = (await chatsStorage.listMessages(chatId)).map((message) => ({
          role: message.role === "narrator" ? "system" : String(message.role),
          content: typeof message.content === "string" ? message.content : "",
        }));
        activeCharacterIds = asStringArray(chat.characterIds);
        const characterRows = await createCharactersStorage(app.db).getByIds(activeCharacterIds);
        activeCharacterTags = characterRows.flatMap((row) => {
          const data = parseRecord(row.data);
          return Array.isArray(data.tags) ? data.tags.filter((tag): tag is string => typeof tag === "string") : [];
        });
        generationTriggers = resolveScanGenerationTriggers(chat.mode).filter((trigger) => trigger !== "test_scan");
      } else if (text.trim()) {
        messages = [{ role: "user", content: text }];
      }

      const [storedEntries, folders] = await Promise.all([
        storage.listEntries(lorebook.id),
        storage.listFolders(lorebook.id),
      ]);
      // #9999: against a chat, agent lore reads as that chat's swipes read it, as in generation.
      const entries = chatId ? await storage.withActiveSwipes(storedEntries) : storedEntries;
      return runLorebookTestScan({
        lorebook,
        entries: entries as unknown as LorebookEntry[],
        folders: folders as unknown as LorebookFolder[],
        messages,
        activeCharacterIds,
        activeCharacterTags,
        generationTriggers,
      });
    },
  );

  // ── Activation statistics (counted during real generations) ──

  app.get<{ Params: { id: string } }>("/:id/activation-stats", async (req, reply) => {
    const lorebook = await storage.getById(req.params.id);
    if (!lorebook) return notFound(reply, "Lorebook not found");
    const entries = (await storage.listEntries(req.params.id)) as unknown as Array<{ id: string }>;
    return listLorebookActivationStats(
      app.db,
      entries.map((entry) => entry.id),
    );
  });

  // ── Vector status: entries whose vectors came from a model other than the Embeddings default ──
  // Chats that use the default skip those entries when matching by meaning, so the editor offers a re-vectorize.
  app.get<{ Params: { id: string } }>("/:id/vector-status", async (req, reply) => {
    const lorebook = await storage.getById(req.params.id);
    if (!lorebook) return notFound(reply, "Lorebook not found");
    const defaultConnectionId = await readDefaultEmbeddingConnectionId(app.db);
    const defaultSource = defaultConnectionId ? await resolveDefaultEmbeddingSource(app.db) : null;
    if (!defaultConnectionId || !defaultSource?.spaceId) return { defaultSource: null, staleCount: 0 };
    const entries = (await storage.listEntries(req.params.id)) as Array<Record<string, unknown>>;
    const staleCount =
      (lorebook as Record<string, unknown>).excludeFromVectorization === true
        ? 0
        : entries.filter(
            (entry) =>
              entry.excludeFromVectorization !== true &&
              Array.isArray(entry.embedding) &&
              entry.embedding.length > 0 &&
              entry.embeddingSpaceId !== defaultSource.spaceId,
          ).length;
    return {
      defaultSource: { connectionId: defaultConnectionId, model: defaultSource.model ?? defaultSource.label },
      staleCount,
    };
  });

  // ── Vectorize: generate embeddings for all entries in a lorebook ──

  app.post<{ Params: { id: string } }>("/:id/vectorize", async (req, reply) => {
    // `model` is still accepted from older clients but ignored: the server resolves it below.
    const body = req.body as { connectionId: string; model?: string; onlyMissing?: boolean };
    if (!body.connectionId) {
      return reply.status(400).send({ error: "connectionId is required" });
    }
    const useLocalSidecar = body.connectionId === LOCAL_SIDECAR_CONNECTION_ID;
    const useBuiltinEmbedding = body.connectionId === BUILTIN_EMBEDDING_CONNECTION_ID;

    const connStorage = createConnectionsStorage(app.db);
    const conn = useLocalSidecar || useBuiltinEmbedding ? null : await connStorage.getWithKey(body.connectionId);
    if (!useLocalSidecar && !useBuiltinEmbedding && !conn) {
      return notFound(reply, "Connection not found");
    }
    // Resolve the source the way chat-time semantic matching does (Embedding Connection override
    // included), so stored entry vectors and query vectors land in the same embedding space.
    const remoteSource = useBuiltinEmbedding
      ? (resolvePseudoEmbeddingSource(BUILTIN_EMBEDDING_CONNECTION_ID, true) ?? null)
      : conn
        ? await resolveMemoryRecallEmbeddingSource(app.db, { activeConnection: conn }, true)
        : null;
    if (!useLocalSidecar && !remoteSource?.spaceId) {
      return reply.status(400).send({
        error: useBuiltinEmbedding
          ? "Download the built-in embedding model first (Connections, On this device)."
          : "No usable embedding source for this connection. Set an embedding model, or check its Embedding Connection.",
      });
    }

    const allEntries = await storage.listEntries(req.params.id);
    if (!allEntries.length) return { vectorized: 0, total: 0, skipped: 0 };
    const lorebook = (await storage.getById(req.params.id)) as Record<string, unknown> | null;
    if (lorebook?.excludeFromVectorization === true) {
      return reply.status(409).send({
        error: "Enable Lorebook vectors and save the Lorebook before vectorizing its entries.",
      });
    }
    const vectorizableEntries = allEntries.filter(
      (entry) => !(entry as Record<string, unknown>).excludeFromVectorization,
    );
    if (vectorizableEntries.length === 0) {
      return reply.status(409).send({
        error: "Every entry is excluded from vectorization. Include at least one entry before vectorizing.",
      });
    }
    // #9960: a stored vector that is not a flat list of numbers (an earlier [[...]] from a URL without /v1) counts
    // as missing, so Vectorize missing entries replaces it.
    const entries = body.onlyMissing
      ? vectorizableEntries.filter((entry) => !isEmbeddingVector((entry as Record<string, unknown>).embedding))
      : vectorizableEntries;
    if (!entries.length) return { vectorized: 0, total: allEntries.length, skipped: allEntries.length };

    const sidecarProfileModel = sidecarModelService.getConfiguredModelRef() ?? LOCAL_SIDECAR_MODEL;
    const embeddingSpaceId =
      remoteSource?.spaceId ??
      createMemoryRecallEmbeddingSpaceId("sidecar", sidecarProfileModel, sidecarModelService.getResolvedBackend());
    const embedDocuments = async (batchTexts: string[]): Promise<number[][]> => {
      if (!remoteSource) {
        return getLocalSidecarProvider().embed(
          formatMemoryRecallEmbeddingTexts(batchTexts, sidecarProfileModel, "document"),
          LOCAL_SIDECAR_MODEL,
        );
      }
      // The shared source formats the input profile itself, and throws the provider's error for the reply below.
      const embeddings = await remoteSource.embed(batchTexts, undefined, "document");
      if (!embeddings) {
        throw new Error(`Embedding request through ${remoteSource.label} failed. Check the server log for details.`);
      }
      return embeddings;
    };

    const texts = (entries as LorebookEntry[]).map(buildLorebookEntryEmbeddingText);
    const existingVectorEntries = body.onlyMissing
      ? (vectorizableEntries as Array<Record<string, unknown>>).filter((entry) => isEmbeddingVector(entry.embedding))
      : [];
    const existingEmbeddingDimension = Array.isArray(existingVectorEntries[0]?.embedding)
      ? existingVectorEntries[0].embedding.length
      : null;
    const hasUnknownEmbeddingSpace = existingVectorEntries.some(
      (entry) => typeof entry.embeddingSpaceId !== "string" || !entry.embeddingSpaceId.trim(),
    );
    const hasDifferentEmbeddingSpace = existingVectorEntries.some(
      (entry) => entry.embeddingSpaceId !== embeddingSpaceId,
    );
    if (hasUnknownEmbeddingSpace || hasDifferentEmbeddingSpace) {
      return reply.status(409).send({
        error:
          "The existing vectors use an unknown or different embedding provider, model, or input profile. Use Re-vectorize all entries before switching embedding sources.",
      });
    }

    // Keep requests small enough for local embedding providers.
    const BATCH_SIZE = 10;
    let vectorized = 0;
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batchTexts = texts.slice(i, i + BATCH_SIZE);
      const batchEntries = entries.slice(i, i + BATCH_SIZE);
      let embeddings: number[][];
      try {
        embeddings = await embedDocuments(batchTexts);
      } catch (error) {
        logger.warn(error, "[lorebooks] Embedding batch failed");
        return reply.status(502).send({
          error: error instanceof Error ? error.message : "Lorebook embedding request failed",
        });
      }
      const usableEmbeddingCount = embeddings.filter(isEmbeddingVector).length;
      if (embeddings.length !== batchTexts.length || usableEmbeddingCount !== batchTexts.length) {
        return reply.status(502).send({
          error: `Lorebook embedding request returned ${usableEmbeddingCount}/${batchTexts.length} usable vectors.`,
        });
      }
      const batchEmbeddingDimension = embeddings.find((embedding) => embedding.length > 0)?.length ?? null;
      if (
        existingEmbeddingDimension &&
        batchEmbeddingDimension &&
        existingEmbeddingDimension !== batchEmbeddingDimension
      ) {
        return reply.status(409).send({
          error:
            "Embedding dimensions changed. Use Re-vectorize all entries instead of only missing entries before switching embedding models.",
        });
      }
      for (let j = 0; j < batchEntries.length; j++) {
        const entry = batchEntries[j] as Record<string, unknown>;
        if (embeddings[j]) {
          await storage.updateEntryEmbedding(entry.id as string, embeddings[j]!, embeddingSpaceId);
          vectorized++;
        }
      }
    }

    return { vectorized, total: allEntries.length, skipped: allEntries.length - entries.length };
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
