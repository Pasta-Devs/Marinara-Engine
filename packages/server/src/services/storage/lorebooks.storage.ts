import { currentRoomGeneration } from "../multiplayer/generation-policy.js";
// ──────────────────────────────────────────────
// Storage: Lorebooks
// ──────────────────────────────────────────────
import { eq, desc, and, like, inArray, asc, or, isNull, isNotNull, lt } from "../../db/file-query.js";
import type { DB } from "../../db/connection.js";
import {
  lorebooks,
  lorebookCharacterLinks,
  lorebookEntries,
  lorebookFolders,
  lorebookPersonaLinks,
  messages,
} from "../../db/schema/index.js";
import { newId, now } from "../../utils/id-generator.js";
import { isPackedVector, vectorNumbers } from "../../utils/packed-vector.js";
import { defaultNewLorebookExcludeFromVectorization } from "../features/feature-settings.js";
import {
  DEFAULT_LOREBOOK_WRITER_ORDER,
  compareTokenEstimates,
  estimateTextTokens,
  isTokenSort,
  LIMITS,
  createLorebookEntrySchema,
  type LorebookEntryImage,
  type LorebookWriterOrder,
  normalizeLorebookCategory,
  normalizeAvatarCrop,
  type CreateLorebookInput,
  type UpdateLorebookInput,
  type CreateLorebookEntryInput,
  type UpdateLorebookEntryInput,
  type BulkUpdateLorebookEntriesInput,
  type LorebookBulkEdit,
  type LorebookBulkEditResult,
  planLorebookBulkKeyPatches,
  type CreateLorebookFolderInput,
  type LorebookEntry,
  type SourceMessageRef,
  type UpdateLorebookFolderInput,
} from "@marinara-engine/shared";
import {
  collectEffectivelyDisabledFolderIds,
  collectFolderSubtreeIds,
  lorebookLinkedToCards,
  MAX_LOREBOOK_ENTRY_IMAGES,
  lorebookNewEntryPlacementFields,
  parseLorebookDecisionActivation,
  parseLorebookNewEntryPlacement,
} from "@marinara-engine/shared";
import { normalizeTimestampOverrides, type TimestampOverrides } from "../import/import-timestamps.js";
import { toPaginatedList } from "../../utils/list-pagination.js";
import { shortVector } from "../../utils/short-vector.js";
import { createChatsStorage } from "./chats.storage.js";
import { createLibraryFoldersStorage, LOREBOOK_ITEM_SCOPES } from "./library-folders.storage.js";
import {
  agentLoreSwipeState,
  parseSourceMessageRefs,
  sourceRefsHold,
  swipeOverrideFromRefs,
  type AgentLoreSwipeState,
  type SwipeOverride,
} from "./lorebook-provenance.js";
import { createCharactersStorage } from "./characters.storage.js";

function normalizeLorebookEntryLimit(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return LIMITS.LOREBOOK_ENTRY_LIMIT_DEFAULT;
  return Math.max(LIMITS.LOREBOOK_ENTRY_LIMIT_MIN, Math.min(LIMITS.LOREBOOK_ENTRY_LIMIT_MAX, Math.trunc(parsed)));
}

function normalizeNonNegativeLorebookInteger(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.trunc(parsed));
}

function normalizeLorebookMaxRecursionDepth(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return 3;
  return Math.max(1, Math.min(10, Math.trunc(parsed)));
}

function normalizeLorebookVectorQueryDepth(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_DEFAULT;
  return Math.max(0, Math.min(LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_MAX, Math.trunc(parsed)));
}

function normalizeLorebookVectorScoreThreshold(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return LIMITS.LOREBOOK_VECTOR_SCORE_THRESHOLD_DEFAULT;
  return Math.max(0, Math.min(1, parsed));
}

function normalizeLorebookVectorMaxResults(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_DEFAULT;
  return Math.max(
    LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MIN,
    Math.min(LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MAX, Math.trunc(parsed)),
  );
}

function resolveTimestamps(overrides?: TimestampOverrides | null) {
  const normalized = normalizeTimestampOverrides(overrides);
  const createdAt = normalized?.createdAt ?? now();
  return {
    createdAt,
    updatedAt: normalized?.updatedAt ?? createdAt,
  };
}

function uniqueStrings(values: unknown): string[] {
  const raw = Array.isArray(values) ? values : [];
  return Array.from(
    new Set(raw.map((value) => (typeof value === "string" ? value.trim() : "")).filter((value) => value.length > 0)),
  );
}

function resolveLinkIds(arrayValue: unknown, singleValue: unknown): string[] {
  const fromArray = uniqueStrings(arrayValue);
  if (fromArray.length > 0) return fromArray;
  return uniqueStrings(typeof singleValue === "string" ? [singleValue] : []);
}

function parseLorebookScope(value: unknown): { mode: "all" | "disabled" | "specific"; chatIds: string[] } {
  const raw = (() => {
    if (value && typeof value === "object") return value as Record<string, unknown>;
    if (typeof value === "string" && value.trim()) {
      try {
        const parsed = JSON.parse(value);
        return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
      } catch {
        return {};
      }
    }
    return {};
  })();
  const mode = raw.mode === "disabled" || raw.mode === "specific" ? raw.mode : "all";
  return {
    mode,
    chatIds: uniqueStrings(Array.isArray(raw.chatIds) ? raw.chatIds : []),
  };
}

function isLorebookScopeActiveForChat(value: unknown, chatId?: string | null): boolean {
  const scope = parseLorebookScope(value);
  if (scope.mode === "disabled") return false;
  if (scope.mode === "specific") return !!chatId && scope.chatIds.includes(chatId);
  return true;
}

type LorebookScopeFilters = {
  activeLorebookIds?: string[];
  characterIds?: string[];
  personaId?: string | null;
  chatId?: string;
};

type LinkedLorebook = {
  id: string;
};

function activeLorebookMatchesFilters(book: LinkedLorebook, filters: LorebookScopeFilters): boolean {
  return filters.activeLorebookIds?.includes(book.id) === true;
}

/** Parse DB row booleans ("true"/"false") → real booleans and JSON strings → objects. */
function parseLorebookRow(row: Record<string, unknown>) {
  const characterIds = resolveLinkIds(row.characterIds, row.characterId);
  const personaIds = resolveLinkIds(row.personaIds, row.personaId);
  return {
    ...row,
    category: normalizeLorebookCategory(row.category),
    scanDepth: normalizeNonNegativeLorebookInteger(row.scanDepth, 2),
    tokenBudget: normalizeNonNegativeLorebookInteger(row.tokenBudget, 2048),
    recursiveScanning: row.recursiveScanning === "true",
    entryLimit: normalizeLorebookEntryLimit(row.entryLimit),
    maxRecursionDepth: normalizeLorebookMaxRecursionDepth(row.maxRecursionDepth),
    excludeFromVectorization: row.excludeFromVectorization === "true",
    vectorQueryDepth: normalizeLorebookVectorQueryDepth(row.vectorQueryDepth),
    vectorIncludeAssistant: row.vectorIncludeAssistant === "true",
    vectorScoreThreshold: normalizeLorebookVectorScoreThreshold(row.vectorScoreThreshold),
    vectorMaxResults: normalizeLorebookVectorMaxResults(row.vectorMaxResults),
    newEntryPlacement: parseLorebookNewEntryPlacement(row.newEntryPlacement),
    isGlobal: row.isGlobal === "true",
    enabled: row.enabled === "true",
    hiddenFromLibrary: row.hiddenFromLibrary === "true",
    scope: parseLorebookScope(row.scope),
    imagePath: row.imagePath || null,
    imageCrop: normalizeAvatarCrop(row.imageCrop),
    generatedBy: row.generatedBy || null,
    sourceAgentId: row.sourceAgentId || null,
    characterId: characterIds[0] ?? null,
    characterIds,
    personaId: personaIds[0] ?? null,
    personaIds,
    chatId: row.chatId || null,
    tags: JSON.parse((row.tags as string) || "[]"),
  };
}

function serializeImageCrop(value: unknown): string | null {
  const crop = normalizeAvatarCrop(value);
  return crop ? JSON.stringify(crop) : null;
}

function parseStringArray(value: unknown): string[] {
  const normalize = (items: unknown[]) =>
    items
      .map(String)
      .map((item) => item.trim())
      .filter(Boolean);
  if (Array.isArray(value)) return normalize(value);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? normalize(parsed) : [];
  } catch {
    return [];
  }
}

/** Provenance fields accepted on top of the zod-validated create/update inputs. The HTTP schemas deliberately strip these — only server-side agent paths may set attribution. */
export type EntryProvenanceInput = {
  sourceAgentId?: string | null;
  sourceMessageRefs?: SourceMessageRef[];
  /** Repeated tool writes in one turn retain the snapshot taken by its first write. */
  preserveProvenanceSnapshot?: boolean;
  /** #9999: the request's swipe override (a regenerate's message), under the write's own refs. */
  swipeOverride?: SwipeOverride;
};

function serializeMessageRefs(refs: SourceMessageRef[] | undefined): string {
  return JSON.stringify(refs ?? []);
}

function parseEntryRow(row: Record<string, unknown>) {
  const parsed = {
    ...row,
    id: row.id as string,
    enabled: row.enabled === "true",
    constant: row.constant === "true",
    selective: row.selective === "true",
    matchWholeWords: row.matchWholeWords === "true",
    caseSensitive: row.caseSensitive === "true",
    useRegex: row.useRegex === "true",
    locked: row.locked === "true",
    preventRecursion: row.preventRecursion === "true",
    excludeRecursion: row.excludeRecursion === "true",
    delayUntilRecursion: row.delayUntilRecursion === "true",
    excludeFromVectorization: row.excludeFromVectorization === "true",
    // Rows written before #6570 have neither column.
    ...parseLorebookDecisionActivation(row),
    folderId: (row.folderId as string | null | undefined) ?? null,
    keys: parseStringArray(row.keys),
    secondaryKeys: parseStringArray(row.secondaryKeys),
    characterFilterMode: row.characterFilterMode || "any",
    characterFilterIds: parseStringArray(row.characterFilterIds),
    characterTagFilterMode: row.characterTagFilterMode || "any",
    characterTagFilters: parseStringArray(row.characterTagFilters),
    generationTriggerFilterMode: row.generationTriggerFilterMode || "any",
    generationTriggerFilters: parseStringArray(row.generationTriggerFilters),
    additionalMatchingSources: parseStringArray(row.additionalMatchingSources),
    relationships: JSON.parse((row.relationships as string) || "{}"),
    dynamicState: JSON.parse((row.dynamicState as string) || "{}"),
    activationConditions: JSON.parse((row.activationConditions as string) || "[]"),
    schedule: row.schedule ? JSON.parse(row.schedule as string) : null,
    images: JSON.parse((row.images as string) || "[]"),
    // selectEntryRows reads the store's packed vector (#5592); any other
    // unprojected select, and an Engine that predates typedVectors (a package
    // bundles this file), gives the original JSON string. Same numbers either way.
    embedding: isPackedVector(row.embedding)
      ? vectorNumbers(row.embedding)
      : row.embedding
        ? JSON.parse(row.embedding as string)
        : null,
    embeddingSpaceId: (row.embeddingSpaceId as string | null | undefined) ?? null,
    sourceAgentId: (row.sourceAgentId as string | null | undefined) || null,
    sourceMessageRefs: parseSourceMessageRefs(row.sourceMessageRefs),
  };
  // previousContent/previousSourceMessageRefs/previousSourceAgentId are the
  // storage-level depth-1 undo snapshot; they stay internal (the
  // message-delete cascade reads the raw rows) and must not leak into API
  // payloads.
  delete (parsed as Record<string, unknown>).previousContent;
  delete (parsed as Record<string, unknown>).previousSourceMessageRefs;
  delete (parsed as Record<string, unknown>).previousSourceAgentId;
  delete (parsed as Record<string, unknown>).previousKeys;
  delete (parsed as Record<string, unknown>).previousTag;
  delete (parsed as Record<string, unknown>).previousDescription;
  return parsed;
}

/**
 * Whole entry rows for parseEntryRow, with stored vectors as the store holds them. A plain select writes each vector
 * out as text, which parseEntryRow would read back into the same numbers.
 */
function selectEntryRows(db: DB) {
  return db.select(undefined, { typedVectors: true }).from(lorebookEntries);
}

/** Every table listActiveEntries reads. */
const ACTIVE_ENTRY_TABLES = [
  "lorebooks",
  "lorebook_character_links",
  "lorebook_persona_links",
  "lorebook_folders",
  "lorebook_entries",
];

/**
 * The active entries one request has read. Make an empty one per request and hand it to every listActiveEntries call
 * of that request: a call with the filters of the last one gets its list again, unless a table the list comes from was
 * written in between. The entries are then shared, so treat them as read-only.
 */
export type ActiveEntriesRead = {
  key?: string;
  books?: ReadonlyArray<{ id: string; chatId?: string | null; sourceAgentId?: string | null }>;
  entries?: Array<ReturnType<typeof parseEntryRow>>;
};

function parseFolderRow(row: Record<string, unknown>) {
  return {
    ...row,
    enabled: row.enabled === "true",
    parentFolderId: (row.parentFolderId as string | null | undefined) ?? null,
  };
}

type LorebookRow = typeof lorebooks.$inferSelect;
type LorebookListPageOptions = {
  limit: number;
  offset: number;
  search?: string;
  sort?: string;
  category?: string;
  active?: {
    lorebookIds: string[];
    characterIds: string[];
    personaId?: string | null;
    chatId?: string | null;
  };
};

function likePattern(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? `%${trimmed}%` : "";
}

function lorebookOrder(sort: string | undefined) {
  switch (sort) {
    case "name-desc":
      return [desc(lorebooks.name), asc(lorebooks.id)];
    case "newest":
      return [desc(lorebooks.createdAt), asc(lorebooks.id)];
    case "oldest":
      return [asc(lorebooks.createdAt), asc(lorebooks.id)];
    case "name-asc":
    default:
      return [asc(lorebooks.name), asc(lorebooks.id)];
  }
}

function parseCharacterName(row: { data: string }) {
  try {
    const parsed = JSON.parse(row.data) as { name?: unknown };
    return typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "Unknown";
  } catch {
    return "Unknown";
  }
}

type LorebookEntryTotals = Map<string, { count: number; tokens: number }>;
const entryTotalsCache = new WeakMap<DB, { generation: number; totals: LorebookEntryTotals }>();

/**
 * Every book's entry count and estimated tokens (all entries, enabled or not), cached until the entries table
 * is written again so paging a big library does not re-read every entry's text.
 */
async function getLorebookEntryTotals(db: DB): Promise<LorebookEntryTotals> {
  const generation = db._fileStore?.getTableWriteGeneration("lorebook_entries");
  const cached = entryTotalsCache.get(db);
  if (generation !== undefined && cached?.generation === generation) return cached.totals;
  const totals = sumLorebookEntries(
    await db.select({ lorebookId: lorebookEntries.lorebookId, content: lorebookEntries.content }).from(lorebookEntries),
  );
  // A write that landed while reading leaves the stored generation behind, so the next call recomputes.
  if (generation !== undefined) entryTotalsCache.set(db, { generation, totals });
  return totals;
}

function sumLorebookEntries(entryRows: Array<{ lorebookId: string; content: string | null }>): LorebookEntryTotals {
  const totals: LorebookEntryTotals = new Map();
  for (const entry of entryRows) {
    const total = totals.get(entry.lorebookId) ?? { count: 0, tokens: 0 };
    total.count += 1;
    total.tokens += estimateTextTokens(entry.content ?? "");
    totals.set(entry.lorebookId, total);
  }
  return totals;
}

/** Entry totals for just these books; the whole-library pass is only for ranking by size. */
async function getLorebookEntryTotalsFor(db: DB, bookIds: string[]): Promise<LorebookEntryTotals> {
  return sumLorebookEntries(
    await db
      .select({ lorebookId: lorebookEntries.lorebookId, content: lorebookEntries.content })
      .from(lorebookEntries)
      .where(inArray(lorebookEntries.lorebookId, bookIds)),
  );
}

async function hydrateLorebookRows(
  db: DB,
  rows: LorebookRow[],
  options: { includeLinkedNames?: boolean; entryTotals?: LorebookEntryTotals } = {},
) {
  if (rows.length === 0) return [];
  const bookIds = rows.map((row) => row.id);
  const [characterRows, personaRows, entryTotals] = await Promise.all([
    db
      .select()
      .from(lorebookCharacterLinks)
      .where(inArray(lorebookCharacterLinks.lorebookId, bookIds))
      .orderBy(asc(lorebookCharacterLinks.lorebookId), asc(lorebookCharacterLinks.characterId)),
    db
      .select()
      .from(lorebookPersonaLinks)
      .where(inArray(lorebookPersonaLinks.lorebookId, bookIds))
      .orderBy(asc(lorebookPersonaLinks.lorebookId), asc(lorebookPersonaLinks.personaId)),
    options.entryTotals ?? getLorebookEntryTotalsFor(db, bookIds),
  ]);
  const characterIdsByBook = new Map<string, string[]>();
  for (const link of characterRows) {
    const ids = characterIdsByBook.get(link.lorebookId) ?? [];
    ids.push(link.characterId);
    characterIdsByBook.set(link.lorebookId, ids);
  }
  const personaIdsByBook = new Map<string, string[]>();
  for (const link of personaRows) {
    const ids = personaIdsByBook.get(link.lorebookId) ?? [];
    ids.push(link.personaId);
    personaIdsByBook.set(link.lorebookId, ids);
  }
  const characterNameById = new Map<string, string>();
  const personaNameById = new Map<string, string>();
  if (options.includeLinkedNames) {
    const characterIds = Array.from(new Set(characterRows.map((link) => link.characterId)));
    const personaIds = Array.from(new Set(personaRows.map((link) => link.personaId)));
    // Through the characters storage, not the tables: a package bundles this file, and its overlay answers that
    // storage from the live Engine (Pasta-Devs/Marinara-Engine#9035).
    const people = createCharactersStorage(db);
    const [linkedCharacters, linkedPersonas] = await Promise.all([
      people.getByIds(characterIds),
      Promise.all(personaIds.map((personaId) => people.getPersona(personaId))),
    ]);
    for (const character of linkedCharacters) {
      characterNameById.set(character.id, parseCharacterName(character));
    }
    for (const persona of linkedPersonas) {
      if (!persona) continue;
      personaNameById.set(
        persona.id,
        persona.comment ? `${persona.data.name} - ${persona.comment}` : persona.data.name,
      );
    }
  }
  return rows.map((row) => {
    const characterIds = characterIdsByBook.get(row.id) ?? [];
    const personaIds = personaIdsByBook.get(row.id) ?? [];
    const hydratedRow: Record<string, unknown> = {
      ...(row as Record<string, unknown>),
      characterIds,
      personaIds,
      entryCount: entryTotals.get(row.id)?.count ?? 0,
      tokenEstimate: entryTotals.get(row.id)?.tokens ?? 0,
    };
    if (options.includeLinkedNames) {
      hydratedRow.characterNames = characterIds.map((id) => characterNameById.get(id) ?? id);
      hydratedRow.personaNames = personaIds.map((id) => personaNameById.get(id) ?? id);
    }
    return parseLorebookRow(hydratedRow);
  });
}

async function syncLorebookLinks(
  db: Pick<DB, "delete" | "insert">,
  lorebookId: string,
  characterIds: string[],
  personaIds: string[],
) {
  const timestamp = now();
  await db.delete(lorebookCharacterLinks).where(eq(lorebookCharacterLinks.lorebookId, lorebookId));
  await db.delete(lorebookPersonaLinks).where(eq(lorebookPersonaLinks.lorebookId, lorebookId));
  if (characterIds.length > 0) {
    await db.insert(lorebookCharacterLinks).values(
      characterIds.map((characterId) => ({
        id: newId(),
        lorebookId,
        characterId,
        createdAt: timestamp,
      })),
    );
  }
  if (personaIds.length > 0) {
    await db.insert(lorebookPersonaLinks).values(
      personaIds.map((personaId) => ({
        id: newId(),
        lorebookId,
        personaId,
        createdAt: timestamp,
      })),
    );
  }
}

/** A lorebook that is not in Recently deleted (QC panel 7 p2-01). Every list, by-id read and prompt read takes it. */
const notTrashed = () => isNull(lorebooks.deletedAt);

export function createLorebooksStorage(db: DB) {
  const assertFolderBelongsToLorebook = async (lorebookId: string, folderId: string | null | undefined) => {
    if (folderId === null || folderId === undefined) return;
    const folderRows = await db
      .select({ lorebookId: lorebookFolders.lorebookId })
      .from(lorebookFolders)
      .where(eq(lorebookFolders.id, folderId));
    const folderRow = folderRows[0];
    if (!folderRow || folderRow.lorebookId !== lorebookId) {
      throw new Error("folderId does not belong to this lorebook");
    }
  };

  // #9999: active swipe index of each message id (a regenerate keeps the message and switches its swipe).
  const activeSwipesFor = async (ids: Iterable<string>, into = new Map<string, number>()) => {
    const missing = [...new Set(ids)].filter((id) => !into.has(id));
    if (missing.length > 0) {
      const rows = await db
        .select({ id: messages.id, activeSwipeIndex: messages.activeSwipeIndex })
        .from(messages)
        .where(inArray(messages.id, missing));
      for (const row of rows) into.set(row.id, row.activeSwipeIndex ?? 0);
    }
    return into;
  };

  /**
   * #9999: how agent-written entries read for the active swipes; entries that read as current are left out.
   * `swipeOverride` replaces the stored active swipe of the messages it names (see SwipeOverride).
   */
  const readAgentLoreSwipeStates = async (
    entries: ReadonlyArray<{ id: string; sourceMessageRefs?: readonly SourceMessageRef[] | null }>,
    swipeOverride?: SwipeOverride,
  ): Promise<Map<string, AgentLoreSwipeState>> => {
    const states = new Map<string, AgentLoreSwipeState>();
    const attributed = entries.filter((entry) => (entry.sourceMessageRefs?.length ?? 0) > 0);
    if (attributed.length === 0) return states;
    const swipes = await activeSwipesFor(
      attributed.flatMap((entry) => entry.sourceMessageRefs!.map((ref) => ref.id)),
      new Map(swipeOverride),
    );
    const stale = attributed.filter((entry) => !sourceRefsHold(entry.sourceMessageRefs!, swipes));
    if (stale.length === 0) return states;
    const snapshots = new Map(
      (
        await db
          .select({
            id: lorebookEntries.id,
            previousContent: lorebookEntries.previousContent,
            previousSourceMessageRefs: lorebookEntries.previousSourceMessageRefs,
            previousSourceAgentId: lorebookEntries.previousSourceAgentId,
            previousKeys: lorebookEntries.previousKeys,
            previousTag: lorebookEntries.previousTag,
            previousDescription: lorebookEntries.previousDescription,
          })
          .from(lorebookEntries)
          .where(
            inArray(
              lorebookEntries.id,
              stale.map((entry) => entry.id),
            ),
          )
      ).map((row) => [row.id, row]),
    );
    await activeSwipesFor(
      [...snapshots.values()].flatMap((row) =>
        parseSourceMessageRefs(row.previousSourceMessageRefs).map((ref) => ref.id),
      ),
      swipes,
    );
    for (const entry of stale) {
      states.set(entry.id, agentLoreSwipeState(entry.sourceMessageRefs!, snapshots.get(entry.id), swipes));
    }
    return states;
  };

  return {
    // Lorebooks

    async list() {
      const rows = await db.select().from(lorebooks).where(notTrashed()).orderBy(desc(lorebooks.updatedAt));
      const room = currentRoomGeneration();
      const visibleRows = room
        ? rows.filter(
            (book) => !room.signal?.aborted && (book.chatId === room.chatId || room.lorebookIds.includes(book.id)),
          )
        : rows;
      return hydrateLorebookRows(db, visibleRows);
    },

    async listByCategory(category: string) {
      const rows = await db
        .select()
        .from(lorebooks)
        .where(and(eq(lorebooks.category, category), notTrashed()))
        .orderBy(desc(lorebooks.updatedAt));
      return hydrateLorebookRows(db, rows);
    },

    async listPage(options: LorebookListPageOptions) {
      const clauses = [eq(lorebooks.hiddenFromLibrary, "false"), notTrashed()];
      if (options.category) clauses.push(eq(lorebooks.category, options.category));
      const pattern = likePattern(options.search);
      if (pattern) {
        clauses.push(
          or(
            like(lorebooks.name, pattern),
            like(lorebooks.description, pattern),
            like(lorebooks.category, pattern),
            like(lorebooks.tags, pattern),
            like(lorebooks.generatedBy, pattern),
          ),
        );
      }

      if (options.active) {
        clauses.push(eq(lorebooks.enabled, "true"));
        const activeLorebookIds = new Set(options.active.lorebookIds);
        // The chat's cast and player match a book by either link list, like lorebookLinkedToCards: a card moved
        // to the other library keeps its books (#10015). Card ids are unique, so an unmoved card matches as before.
        const cardIds = [
          ...new Set([...options.active.characterIds, options.active.personaId].filter((id): id is string => !!id)),
        ];
        if (cardIds.length > 0) {
          const linkedCharacters = await db
            .select({ lorebookId: lorebookCharacterLinks.lorebookId })
            .from(lorebookCharacterLinks)
            .where(inArray(lorebookCharacterLinks.characterId, cardIds));
          for (const link of linkedCharacters) activeLorebookIds.add(link.lorebookId);
          const linkedPersonas = await db
            .select({ lorebookId: lorebookPersonaLinks.lorebookId })
            .from(lorebookPersonaLinks)
            .where(inArray(lorebookPersonaLinks.personaId, cardIds));
          for (const link of linkedPersonas) activeLorebookIds.add(link.lorebookId);
        }
        const activeClauses = [eq(lorebooks.isGlobal, "true")];
        if (activeLorebookIds.size > 0) activeClauses.push(inArray(lorebooks.id, Array.from(activeLorebookIds)));
        if (cardIds.length > 0) {
          activeClauses.push(inArray(lorebooks.characterId, cardIds));
          activeClauses.push(inArray(lorebooks.personaId, cardIds));
        }
        if (options.active.chatId) activeClauses.push(eq(lorebooks.chatId, options.active.chatId));
        clauses.push(or(...activeClauses));
      }

      const whereClause = clauses.length > 0 ? and(...clauses) : undefined;
      if (isTokenSort(options.sort)) {
        // Size is not a column, so rank every matching book by its estimate, then page the ranked list.
        const sort = options.sort;
        const matching = await (whereClause
          ? db.select().from(lorebooks).where(whereClause)
          : db.select().from(lorebooks));
        const totals = await getLorebookEntryTotals(db);
        const ranked = matching.sort(
          (a, b) =>
            compareTokenEstimates(sort, totals.get(a.id)?.tokens, totals.get(b.id)?.tokens) ||
            a.name.localeCompare(b.name) ||
            a.id.localeCompare(b.id),
        );
        const pageRows = ranked.slice(options.offset, options.offset + options.limit + 1);
        // Each folder's total over its matching books, so folders rank by size before all their books are loaded.
        const matchingIds = new Set(ranked.map((row) => row.id));
        const folderTokenTotals: Record<string, number> = {};
        for (const folder of await createLibraryFoldersStorage(db).list("lorebooks")) {
          folderTokenTotals[folder.id] = folder.itemIds.reduce(
            (total, id) => total + (matchingIds.has(id) ? (totals.get(id)?.tokens ?? 0) : 0),
            0,
          );
        }
        return {
          ...toPaginatedList(pageRows, options.limit, options.offset),
          // Hydrate with the snapshot the ranking used, so a row's count always matches its place in the order.
          items: await hydrateLorebookRows(db, pageRows.slice(0, options.limit), {
            includeLinkedNames: true,
            entryTotals: totals,
          }),
          folderTokenTotals,
        };
      }
      const rows = await (whereClause
        ? db
            .select()
            .from(lorebooks)
            .where(whereClause)
            .orderBy(...lorebookOrder(options.sort))
            .limit(options.limit + 1)
            .offset(options.offset)
        : db
            .select()
            .from(lorebooks)
            .orderBy(...lorebookOrder(options.sort))
            .limit(options.limit + 1)
            .offset(options.offset));
      const items = await hydrateLorebookRows(db, rows.slice(0, options.limit), { includeLinkedNames: true });
      return {
        ...toPaginatedList(rows, options.limit, options.offset),
        items,
      };
    },

    async listByCharacter(characterId: string) {
      const all = (await this.list()) as Array<{ characterIds?: string[]; characterId?: string | null }>;
      return all.filter((row) => row.characterIds?.includes(characterId) || row.characterId === characterId);
    },

    async listByPersona(personaId: string) {
      const all = (await this.list()) as Array<{ personaIds?: string[]; personaId?: string | null }>;
      return all.filter((row) => row.personaIds?.includes(personaId) || row.personaId === personaId);
    },

    async listByChat(chatId: string) {
      const rows = await db
        .select()
        .from(lorebooks)
        .where(and(eq(lorebooks.chatId, chatId), notTrashed()))
        .orderBy(desc(lorebooks.updatedAt));
      return hydrateLorebookRows(db, rows);
    },

    async getById(id: string) {
      const rows = await db
        .select()
        .from(lorebooks)
        .where(and(eq(lorebooks.id, id), notTrashed()));
      return (await hydrateLorebookRows(db, rows))[0] ?? null;
    },

    async create(input: CreateLorebookInput, timestampOverrides?: TimestampOverrides | null) {
      const id = newId();
      const timestamp = resolveTimestamps(timestampOverrides);
      const characterIds = resolveLinkIds(input.characterIds, input.characterId);
      const personaIds = resolveLinkIds(input.personaIds, input.personaId);
      await db.transaction(async (tx) => {
        await tx.insert(lorebooks).values({
          id,
          name: input.name,
          description: input.description ?? "",
          category: input.category ?? "uncategorized",
          imagePath: input.imagePath ?? null,
          imageCrop: serializeImageCrop(input.imageCrop),
          scanDepth: input.scanDepth ?? 2,
          tokenBudget: input.tokenBudget ?? 2048,
          entryLimit: normalizeLorebookEntryLimit(input.entryLimit),
          recursiveScanning: String(input.recursiveScanning ?? false),
          maxRecursionDepth: input.maxRecursionDepth ?? 3,
          excludeFromVectorization: String(
            input.excludeFromVectorization ?? defaultNewLorebookExcludeFromVectorization(),
          ),
          vectorQueryDepth: normalizeLorebookVectorQueryDepth(input.vectorQueryDepth),
          vectorIncludeAssistant: String(input.vectorIncludeAssistant ?? false),
          vectorScoreThreshold: normalizeLorebookVectorScoreThreshold(input.vectorScoreThreshold),
          vectorMaxResults: normalizeLorebookVectorMaxResults(input.vectorMaxResults),
          newEntryPlacement: input.newEntryPlacement ? JSON.stringify(input.newEntryPlacement) : null,
          characterId: characterIds[0] ?? null,
          personaId: personaIds[0] ?? null,
          chatId: input.chatId ?? null,
          isGlobal: String(input.isGlobal ?? false),
          enabled: String(input.enabled ?? true),
          hiddenFromLibrary: String(input.hiddenFromLibrary ?? false),
          scope: JSON.stringify(parseLorebookScope(input.scope)),
          tags: input.tags ? JSON.stringify(input.tags) : "[]",
          generatedBy: input.generatedBy ?? null,
          sourceAgentId: input.sourceAgentId ?? null,
          createdAt: timestamp.createdAt,
          updatedAt: timestamp.updatedAt,
        });
        await syncLorebookLinks(tx, id, characterIds, personaIds);
      });
      return this.getById(id);
    },

    async update(id: string, input: UpdateLorebookInput) {
      const updates: Record<string, unknown> = { updatedAt: now() };
      if (input.name !== undefined) updates.name = input.name;
      if (input.description !== undefined) updates.description = input.description;
      if (input.category !== undefined) updates.category = input.category;
      if (input.imagePath !== undefined) updates.imagePath = input.imagePath;
      // Removing the picture drops its crop; a crop sent with it wins.
      if (input.imageCrop !== undefined) updates.imageCrop = serializeImageCrop(input.imageCrop);
      else if (input.imagePath === null) updates.imageCrop = null;
      if (input.scanDepth !== undefined) updates.scanDepth = input.scanDepth;
      if (input.tokenBudget !== undefined) updates.tokenBudget = input.tokenBudget;
      if (input.entryLimit !== undefined) updates.entryLimit = normalizeLorebookEntryLimit(input.entryLimit);
      if (input.recursiveScanning !== undefined) updates.recursiveScanning = String(input.recursiveScanning);
      if (input.maxRecursionDepth !== undefined) updates.maxRecursionDepth = input.maxRecursionDepth;
      if (input.excludeFromVectorization !== undefined)
        updates.excludeFromVectorization = String(input.excludeFromVectorization);
      if (input.vectorQueryDepth !== undefined)
        updates.vectorQueryDepth = normalizeLorebookVectorQueryDepth(input.vectorQueryDepth);
      if (input.vectorIncludeAssistant !== undefined)
        updates.vectorIncludeAssistant = String(input.vectorIncludeAssistant);
      if (input.vectorScoreThreshold !== undefined)
        updates.vectorScoreThreshold = normalizeLorebookVectorScoreThreshold(input.vectorScoreThreshold);
      if (input.vectorMaxResults !== undefined)
        updates.vectorMaxResults = normalizeLorebookVectorMaxResults(input.vectorMaxResults);
      if (input.newEntryPlacement !== undefined)
        updates.newEntryPlacement = input.newEntryPlacement ? JSON.stringify(input.newEntryPlacement) : null;
      const shouldUpdateCharacterLinks = input.characterIds !== undefined || input.characterId !== undefined;
      const shouldUpdatePersonaLinks = input.personaIds !== undefined || input.personaId !== undefined;
      if (input.chatId !== undefined) updates.chatId = input.chatId;
      if (input.isGlobal !== undefined) updates.isGlobal = String(input.isGlobal);
      if (input.enabled !== undefined) updates.enabled = String(input.enabled);
      if (input.hiddenFromLibrary !== undefined) updates.hiddenFromLibrary = String(input.hiddenFromLibrary);
      if (input.scope !== undefined) updates.scope = JSON.stringify(parseLorebookScope(input.scope));
      if (input.tags !== undefined) updates.tags = JSON.stringify(input.tags);
      if (input.generatedBy !== undefined) updates.generatedBy = input.generatedBy;
      if (input.sourceAgentId !== undefined) updates.sourceAgentId = input.sourceAgentId;

      const updated = await db.transaction(async (tx) => {
        const transactionalUpdates = { ...updates };
        let nextCharacterIds: string[] = [];
        let nextPersonaIds: string[] = [];
        if (shouldUpdateCharacterLinks || shouldUpdatePersonaLinks) {
          const currentRows = await tx.select().from(lorebooks).where(eq(lorebooks.id, id));
          const current = currentRows[0];
          if (!current) return false;
          const currentCharacterLinks = await tx
            .select()
            .from(lorebookCharacterLinks)
            .where(eq(lorebookCharacterLinks.lorebookId, id));
          const currentPersonaLinks = await tx
            .select()
            .from(lorebookPersonaLinks)
            .where(eq(lorebookPersonaLinks.lorebookId, id));
          const currentCharacterIds = resolveLinkIds(
            currentCharacterLinks.map((link) => link.characterId),
            current.characterId,
          );
          const currentPersonaIds = resolveLinkIds(
            currentPersonaLinks.map((link) => link.personaId),
            current.personaId,
          );
          nextCharacterIds = shouldUpdateCharacterLinks
            ? resolveLinkIds(input.characterIds, input.characterId)
            : currentCharacterIds;
          nextPersonaIds = shouldUpdatePersonaLinks
            ? resolveLinkIds(input.personaIds, input.personaId)
            : currentPersonaIds;
          if (shouldUpdateCharacterLinks) transactionalUpdates.characterId = nextCharacterIds[0] ?? null;
          if (shouldUpdatePersonaLinks) transactionalUpdates.personaId = nextPersonaIds[0] ?? null;

          const nextChatId = input.chatId !== undefined ? input.chatId : current.chatId;
          const nextIsGlobal = input.isGlobal !== undefined ? input.isGlobal : current.isGlobal === "true";
          const lostFinalOwner =
            (currentCharacterIds.length > 0 || currentPersonaIds.length > 0) &&
            nextCharacterIds.length === 0 &&
            nextPersonaIds.length === 0 &&
            !nextChatId &&
            !nextIsGlobal;
          if (lostFinalOwner) {
            if (input.enabled === undefined) transactionalUpdates.enabled = "false";
            if (input.hiddenFromLibrary === undefined) transactionalUpdates.hiddenFromLibrary = "false";
          }
        }

        await tx.update(lorebooks).set(transactionalUpdates).where(eq(lorebooks.id, id));
        if (shouldUpdateCharacterLinks || shouldUpdatePersonaLinks) {
          await syncLorebookLinks(tx, id, nextCharacterIds, nextPersonaIds);
        }
        return true;
      });
      if (!updated) return null;
      return this.getById(id);
    },

    // ── Recently deleted (QC panel 7 p2-01) ──
    // A deleted book keeps its row, entries, folders and links (cards, chats, folders, sets), so Restore puts it back
    // as it was. Lists, by-id reads and prompt reads skip it meanwhile; `remove` takes it away for good.

    /** A lorebook whether or not it is in Recently deleted: for the trash's own restore and delete-for-good. */
    async getByIdIncludingTrashed(id: string) {
      const [row] = await db.select().from(lorebooks).where(eq(lorebooks.id, id));
      return row ?? null;
    },

    /** Lorebooks in Recently deleted, newest delete first. */
    async listTrashed() {
      return db.select().from(lorebooks).where(isNotNull(lorebooks.deletedAt)).orderBy(desc(lorebooks.deletedAt));
    },

    /** Move a lorebook to Recently deleted. False when it is unknown or already there. */
    async trash(id: string, deletedAt = now()) {
      const [row] = await db
        .select({ id: lorebooks.id })
        .from(lorebooks)
        .where(and(eq(lorebooks.id, id), notTrashed()));
      if (!row) return false;
      await db.update(lorebooks).set({ deletedAt }).where(eq(lorebooks.id, id));
      return true;
    },

    /** Bring a lorebook back from Recently deleted. False when it is not there. */
    async restoreTrashed(id: string) {
      const [row] = await db
        .select({ id: lorebooks.id })
        .from(lorebooks)
        .where(and(eq(lorebooks.id, id), isNotNull(lorebooks.deletedAt)));
      if (!row) return false;
      await db.update(lorebooks).set({ deletedAt: null }).where(eq(lorebooks.id, id));
      return true;
    },

    /** Ids of lorebooks in Recently deleted longer than `retentionMs` before `nowMs`. */
    async listExpiredTrash(nowMs: number, retentionMs: number) {
      const cutoff = new Date(nowMs - retentionMs).toISOString();
      const rows = await db
        .select({ id: lorebooks.id })
        .from(lorebooks)
        .where(and(isNotNull(lorebooks.deletedAt), lt(lorebooks.deletedAt, cutoff)));
      return rows.map((row) => row.id);
    },

    async remove(id: string) {
      await createChatsStorage(db).pruneLorebookChatMetadata(async (tx) => {
        const entries = await tx
          .select({ id: lorebookEntries.id })
          .from(lorebookEntries)
          .where(eq(lorebookEntries.lorebookId, id));
        await tx.delete(lorebookCharacterLinks).where(eq(lorebookCharacterLinks.lorebookId, id));
        await tx.delete(lorebookPersonaLinks).where(eq(lorebookPersonaLinks.lorebookId, id));
        await tx.delete(lorebooks).where(eq(lorebooks.id, id));
        await createLibraryFoldersStorage(tx).removeItemReferences(LOREBOOK_ITEM_SCOPES, [id]);
        return entries.map((entry) => entry.id);
      }, id);
    },

    // Entries

    async listEntries(lorebookId: string) {
      const rows = await selectEntryRows(db)
        .where(eq(lorebookEntries.lorebookId, lorebookId))
        .orderBy(lorebookEntries.order);
      return rows.map((r) => parseEntryRow(r as Record<string, unknown>));
    },

    /** Count all entries grouped by lorebook ID (for {{lorebooksize::ID}} macro). */
    async countAllEntriesByLorebook(): Promise<Record<string, number>> {
      const rows = await db.select({ lorebookId: lorebookEntries.lorebookId }).from(lorebookEntries);
      const counts: Record<string, number> = {};
      for (const row of rows) {
        const id = row.lorebookId as string;
        counts[id] = (counts[id] ?? 0) + 1;
      }
      return counts;
    },

    /** Get all entries across multiple lorebooks (for prompt injection). */
    async listEntriesByLorebooks(lorebookIds: string[]) {
      if (lorebookIds.length === 0) return [];
      const rows = await selectEntryRows(db)
        .where(inArray(lorebookEntries.lorebookId, lorebookIds))
        .orderBy(lorebookEntries.order);
      return rows.map((r) => parseEntryRow(r as Record<string, unknown>));
    },

    /**
     * Resolve explicitly attached entries without requiring normal character/persona/global scope.
     * Disabled books, entries, folders, chat exclusions, and excluded agent sources still win.
     */
    async listEligibleEntriesByIds(
      entryIds: string[],
      filters?: { excludedLorebookIds?: string[]; excludedSourceAgentIds?: string[]; unlimited?: boolean },
    ): Promise<LorebookEntry[]> {
      const room = currentRoomGeneration();
      if (room?.signal?.aborted) return [];
      const ids = uniqueStrings(entryIds);
      const requestedIds = filters?.unlimited ? ids : ids.slice(0, LIMITS.MAX_LOREBOOK_ENTRIES);
      if (requestedIds.length === 0) return [];

      const entryRows = await selectEntryRows(db).where(
        and(inArray(lorebookEntries.id, requestedIds), eq(lorebookEntries.enabled, "true")),
      );
      if (entryRows.length === 0) return [];

      const candidateBookIds = uniqueStrings(entryRows.map((row) => row.lorebookId));
      const enabledBookRows = await db
        .select()
        .from(lorebooks)
        .where(and(inArray(lorebooks.id, candidateBookIds), eq(lorebooks.enabled, "true"), notTrashed()));
      const enabledBooks = (await hydrateLorebookRows(db, enabledBookRows)) as unknown as Array<{
        id: string;
        sourceAgentId?: string | null;
        chatId?: string | null;
      }>;
      const excludedLorebookIds = new Set(filters?.excludedLorebookIds ?? []);
      const excludedSourceAgentIds = new Set(filters?.excludedSourceAgentIds ?? []);
      const allowedBookIds = new Set(
        enabledBooks
          .filter(
            (book) =>
              (!room ||
                (!room.signal?.aborted && (book.chatId === room.chatId || room.lorebookIds.includes(book.id)))) &&
              !excludedLorebookIds.has(book.id) &&
              !(book.sourceAgentId && excludedSourceAgentIds.has(book.sourceAgentId)),
          )
          .map((book) => book.id),
      );
      if (allowedBookIds.size === 0) return [];

      const folderRows = await db
        .select({
          id: lorebookFolders.id,
          parentFolderId: lorebookFolders.parentFolderId,
          enabled: lorebookFolders.enabled,
        })
        .from(lorebookFolders)
        .where(inArray(lorebookFolders.lorebookId, Array.from(allowedBookIds)));
      const disabledFolderIds = collectEffectivelyDisabledFolderIds(
        folderRows.map((row) => ({
          id: row.id,
          parentFolderId: row.parentFolderId,
          enabled: row.enabled === "true",
        })),
      );
      const requestedOrder = new Map(requestedIds.map((id, index) => [id, index]));
      const parsedEntries = entryRows.map((row) => parseEntryRow(row as Record<string, unknown>)) as Array<
        ReturnType<typeof parseEntryRow> & { id: string; lorebookId: string; folderId: string | null }
      >;
      return parsedEntries
        .filter(
          (entry) =>
            allowedBookIds.has(entry.lorebookId) &&
            (!entry.folderId || !disabledFolderIds.has(entry.folderId as string)),
        )
        .sort(
          (left, right) => (requestedOrder.get(left.id) ?? 0) - (requestedOrder.get(right.id) ?? 0),
        ) as unknown as LorebookEntry[];
    },

    /**
     * Get all enabled entries from lorebooks that are relevant for a given context.
     * A lorebook is relevant if it's enabled AND one of:
     *  - `isGlobal` is true
     *  - Its ID is in `activeLorebookIds`
     *  - Its `characterId` matches one of the chat's active characters
     *  - Its `personaId` matches the chat's active persona
     *  - Its `chatId` matches the current chat
     * When no filters are provided, returns entries from ALL enabled lorebooks (legacy behavior).
     *
     * Folder gate: an entry whose `folderId` points at a disabled folder is
     * excluded here, regardless of the entry's own `enabled` flag. The entry's
     * own flag is preserved in the database — re-enabling the folder restores
     * each entry's previous individual setting. Entries with a NULL `folderId`
     * (root-level entries) are unaffected.
     */
    async listActiveEntries(
      filters?: {
        activeLorebookIds?: string[];
        characterIds?: string[];
        personaId?: string | null;
        chatId?: string;
        excludedLorebookIds?: string[];
        excludedSourceAgentIds?: string[];
      },
      read?: ActiveEntriesRead,
    ) {
      const room = currentRoomGeneration();
      if (room && (room.signal?.aborted || filters?.chatId !== room.chatId)) return [];
      // Taken before the first read, so a write that lands during this one is a different key for the next call.
      const store = db._fileStore;
      const key =
        read && store
          ? JSON.stringify([
              filters && {
                activeLorebookIds: filters.activeLorebookIds,
                characterIds: filters.characterIds,
                personaId: filters.personaId,
                chatId: filters.chatId,
                excludedLorebookIds: filters.excludedLorebookIds,
                excludedSourceAgentIds: filters.excludedSourceAgentIds,
              },
              room && [room.chatId, room.lorebookIds],
              ACTIVE_ENTRY_TABLES.map((table) => store.getTableWriteGeneration(table)),
            ])
          : undefined;
      if (key !== undefined && read?.key === key && read.entries) return read.entries;
      const enabledBookRows = await db
        .select()
        .from(lorebooks)
        .where(and(eq(lorebooks.enabled, "true"), notTrashed()));
      const enabledBooks = (await hydrateLorebookRows(db, enabledBookRows)) as unknown as Array<{
        id: string;
        isGlobal: boolean;
        characterId?: string | null;
        characterIds?: string[];
        personaId?: string | null;
        personaIds?: string[];
        chatId?: string | null;
        scope?: unknown;
        sourceAgentId?: string | null;
        excludeFromVectorization?: boolean;
      }>;

      let relevantBooks = enabledBooks.filter((b) => isLorebookScopeActiveForChat(b.scope, filters?.chatId));
      if (room)
        relevantBooks = relevantBooks.filter(
          (book) => book.chatId === room.chatId || room.lorebookIds.includes(book.id),
        );
      if (filters) {
        const excludedLorebookIds = new Set(filters.excludedLorebookIds ?? []);
        const excludedSourceAgentIds = new Set(filters.excludedSourceAgentIds ?? []);
        relevantBooks = relevantBooks.filter((b) => {
          if (excludedLorebookIds.has(b.id)) return false;
          if (b.sourceAgentId && excludedSourceAgentIds.has(b.sourceAgentId)) return false;
          // Globally active lorebooks bypass all scope filters
          if (b.isGlobal) return true;
          // Explicitly added to this chat.
          if (activeLorebookMatchesFilters(b, filters)) return true;
          // Belongs to one of the active characters or the player, by either link list (#10015)
          if (lorebookLinkedToCards(b, [...(filters.characterIds ?? []), filters.personaId])) return true;
          if (b.chatId && b.chatId === filters.chatId) return true;
          return false;
        });
      }

      const bookIds = relevantBooks.map((b) => b.id);
      if (bookIds.length === 0) {
        if (read) Object.assign(read, { key, books: [], entries: [] });
        return [];
      }
      const excludedVectorBookIds = new Set(
        relevantBooks.filter((book) => book.excludeFromVectorization).map((book) => book.id),
      );

      // Build the *effectively* disabled-folder ID set: a folder is gated if it
      // OR any ancestor is disabled (folders can nest). Fetch all folders for the
      // relevant books and resolve ancestry in memory — per-book folder counts are
      // small and this keeps the existing query shape.
      const folderRows = await db
        .select({
          id: lorebookFolders.id,
          parentFolderId: lorebookFolders.parentFolderId,
          enabled: lorebookFolders.enabled,
        })
        .from(lorebookFolders)
        .where(inArray(lorebookFolders.lorebookId, bookIds));
      const disabledFolderIds = collectEffectivelyDisabledFolderIds(
        folderRows.map((r) => ({ id: r.id, parentFolderId: r.parentFolderId, enabled: r.enabled === "true" })),
      );

      const rows = await selectEntryRows(db)
        .where(and(inArray(lorebookEntries.lorebookId, bookIds), eq(lorebookEntries.enabled, "true")))
        .orderBy(lorebookEntries.order);
      const parsed = rows.map((r) => {
        const entry = parseEntryRow(r as Record<string, unknown>);
        const lorebookId = String((entry as Record<string, unknown>).lorebookId ?? "");
        return excludedVectorBookIds.has(lorebookId) ? { ...entry, excludeFromVectorization: true } : entry;
      });
      const entries =
        disabledFolderIds.size === 0
          ? parsed
          : parsed.filter((e) => !e.folderId || !disabledFolderIds.has(e.folderId as string));
      if (read) Object.assign(read, { key, books: relevantBooks, entries });
      return entries;
    },

    async getEntry(id: string) {
      const rows = await selectEntryRows(db).where(eq(lorebookEntries.id, id));
      const row = rows[0];
      return row ? parseEntryRow(row as Record<string, unknown>) : null;
    },

    async appendEntryImage(id: string, lorebookId: string, image: LorebookEntryImage) {
      const validated = createLorebookEntrySchema.shape.images.parse([image])[0]!;
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(lorebookEntries)
          .where(and(eq(lorebookEntries.id, id), eq(lorebookEntries.lorebookId, lorebookId)));
        if (!row) return false;
        const images = createLorebookEntrySchema.shape.images.parse(JSON.parse(row.images || "[]"));
        if (images.length >= MAX_LOREBOOK_ENTRY_IMAGES)
          throw new Error(`Maximum ${MAX_LOREBOOK_ENTRY_IMAGES} images per entry`);
        await tx
          .update(lorebookEntries)
          .set({ images: JSON.stringify([...images, validated]), updatedAt: now() })
          .where(eq(lorebookEntries.id, id));
        return true;
      });
      return updated ? this.getEntry(id) : null;
    },

    async createEntry(
      input: CreateLorebookEntryInput & EntryProvenanceInput,
      writerOrder?: LorebookWriterOrder,
    ): Promise<ReturnType<typeof parseEntryRow> | null> {
      if (writerOrder === "growing") {
        // Serialize the read and insert with other Growing saves.
        return db.transaction(async (tx) => {
          const [last] = await tx
            .select({ order: lorebookEntries.order })
            .from(lorebookEntries)
            .where(eq(lorebookEntries.lorebookId, input.lorebookId))
            .orderBy(desc(lorebookEntries.order))
            .limit(1);
          // Older imports can contain fractional orders. New entries use whole numbers.
          const order = Math.floor(Number(last?.order ?? 0)) + 1;
          if (!Number.isSafeInteger(order)) throw new Error("No higher entry order is available in this lorebook.");
          return createLorebooksStorage(tx).createEntry({ ...input, order });
        });
      }
      const images = createLorebookEntrySchema.shape.images.parse(input.images ?? []);
      const id = newId();
      const timestamp = now();
      const requestedFolderId = input.folderId ?? null;
      await assertFolderBelongsToLorebook(input.lorebookId, requestedFolderId);
      // Only the placement comes from the lorebook; the order stays with the caller (an agent's New entry order).
      const [book] =
        input.position == null
          ? await db
              .select({ newEntryPlacement: lorebooks.newEntryPlacement })
              .from(lorebooks)
              .where(eq(lorebooks.id, input.lorebookId))
          : [];
      const placed = lorebookNewEntryPlacementFields(book?.newEntryPlacement);
      await db.insert(lorebookEntries).values({
        id,
        lorebookId: input.lorebookId,
        folderId: requestedFolderId,
        name: input.name,
        content: input.content ?? "",
        description: input.description ?? "",
        keys: JSON.stringify(input.keys ?? []),
        secondaryKeys: JSON.stringify(input.secondaryKeys ?? []),
        enabled: String(input.enabled ?? true),
        constant: String(input.constant ?? false),
        selective: String(input.selective ?? false),
        selectiveLogic: input.selectiveLogic ?? "and",
        probability: input.probability ?? null,
        scanDepth: input.scanDepth ?? null,
        matchWholeWords: String(input.matchWholeWords ?? false),
        caseSensitive: String(input.caseSensitive ?? false),
        useRegex: String(input.useRegex ?? false),
        characterFilterMode: input.characterFilterMode ?? "any",
        characterFilterIds: JSON.stringify(input.characterFilterIds ?? []),
        characterTagFilterMode: input.characterTagFilterMode ?? "any",
        characterTagFilters: JSON.stringify(input.characterTagFilters ?? []),
        generationTriggerFilterMode: input.generationTriggerFilterMode ?? "any",
        generationTriggerFilters: JSON.stringify(input.generationTriggerFilters ?? []),
        additionalMatchingSources: JSON.stringify(input.additionalMatchingSources ?? []),
        position: input.position ?? placed.position ?? 0,
        outletName: input.outletName || (placed.outletName ?? ""),
        depth: placed.depth ?? input.depth ?? 0,
        order: writerOrder ?? input.order ?? DEFAULT_LOREBOOK_WRITER_ORDER,
        role: input.role ?? "system",
        sticky: input.sticky ?? null,
        cooldown: input.cooldown ?? null,
        delay: input.delay ?? null,
        ephemeral: input.ephemeral ?? null,
        group: input.group ?? "",
        groupWeight: input.groupWeight ?? null,
        tag: input.tag ?? "",
        relationships: JSON.stringify(input.relationships ?? {}),
        dynamicState: JSON.stringify(input.dynamicState ?? {}),
        activationConditions: JSON.stringify(input.activationConditions ?? []),
        schedule: input.schedule ? JSON.stringify(input.schedule) : null,
        locked: String(input.locked ?? false),
        preventRecursion: String(input.preventRecursion ?? true),
        excludeRecursion: String(input.excludeRecursion ?? false),
        delayUntilRecursion: String(input.delayUntilRecursion ?? false),
        excludeFromVectorization: String(input.excludeFromVectorization ?? false),
        images: JSON.stringify(images),
        ...parseLorebookDecisionActivation(input),
        sourceAgentId: input.sourceAgentId ?? null,
        sourceMessageRefs: serializeMessageRefs(input.sourceMessageRefs),
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      return this.getEntry(id);
    },

    readAgentLoreSwipeStates,

    /**
     * #9999: entries as they read for the chat's active swipes. An agent-written entry from a swipe the chat has left
     * reads as its earlier version when that still holds (its embedding was made from the left version, so it goes)
     * and is dropped when nothing does. Prompts, lore search and Lorebook Keeper's own view of the book all read this.
     */
    async withActiveSwipes<T extends { id: string; sourceMessageRefs?: readonly SourceMessageRef[] | null }>(
      entries: T[],
      swipeOverride?: SwipeOverride,
    ): Promise<T[]> {
      const states = await readAgentLoreSwipeStates(entries, swipeOverride);
      if (states.size === 0) return entries;
      return entries.flatMap((entry) => {
        const state = states.get(entry.id);
        if (!state || state.view === "current") return [entry];
        if (state.view === "hidden") return [];
        return [
          {
            ...entry,
            content: state.content,
            ...(state.keys ? { keys: state.keys } : {}),
            ...(state.tag !== null ? { tag: state.tag } : {}),
            ...(state.description !== null ? { description: state.description } : {}),
            sourceMessageRefs: state.sourceMessageRefs,
            sourceAgentId: state.sourceAgentId,
            embedding: null,
            embeddingSpaceId: null,
          } as T,
        ];
      });
    },

    async updateEntry(
      id: string,
      input: UpdateLorebookEntryInput & EntryProvenanceInput,
      expectedProvenance?: {
        sourceAgentId: string;
        sourceMessageRefs: SourceMessageRef[];
        updatedAt: string;
        content: string;
      },
    ) {
      const updates: Record<string, unknown> = { updatedAt: now() };
      // Must cover EXACTLY the fields buildLorebookEntryEmbeddingText embeds
      // (name, description, keys, secondary keys, content): a field left out
      // here keeps a stale embedding after an edit.
      const shouldClearEmbedding =
        input.name !== undefined ||
        input.description !== undefined ||
        input.content !== undefined ||
        input.keys !== undefined ||
        input.secondaryKeys !== undefined ||
        input.excludeFromVectorization === true;
      if (input.name !== undefined) updates.name = input.name;
      if (input.content !== undefined) updates.content = input.content;
      if (input.description !== undefined) updates.description = input.description;
      if (input.folderId !== undefined) {
        if (input.folderId !== null) {
          // Resolve the entry's lorebook so we can check the folder belongs to
          // the same lorebook. The route layer doesn't carry the lorebookId
          // through the update payload, so we look it up here.
          const entryRows = await db
            .select({ lorebookId: lorebookEntries.lorebookId })
            .from(lorebookEntries)
            .where(eq(lorebookEntries.id, id));
          const entryRow = entryRows[0];
          if (!entryRow) {
            throw new Error("entry not found");
          }
          const folderRows = await db
            .select({ lorebookId: lorebookFolders.lorebookId })
            .from(lorebookFolders)
            .where(eq(lorebookFolders.id, input.folderId));
          const folderRow = folderRows[0];
          if (!folderRow || folderRow.lorebookId !== entryRow.lorebookId) {
            throw new Error("folderId does not belong to this lorebook");
          }
        }
        updates.folderId = input.folderId;
      }
      if (input.keys !== undefined) updates.keys = JSON.stringify(input.keys);
      if (input.secondaryKeys !== undefined) updates.secondaryKeys = JSON.stringify(input.secondaryKeys);
      if (input.enabled !== undefined) updates.enabled = String(input.enabled);
      if (input.constant !== undefined) updates.constant = String(input.constant);
      if (input.selective !== undefined) updates.selective = String(input.selective);
      if (input.selectiveLogic !== undefined) updates.selectiveLogic = input.selectiveLogic;
      if (input.probability !== undefined) updates.probability = input.probability;
      if (input.scanDepth !== undefined) updates.scanDepth = input.scanDepth;
      if (input.matchWholeWords !== undefined) updates.matchWholeWords = String(input.matchWholeWords);
      if (input.caseSensitive !== undefined) updates.caseSensitive = String(input.caseSensitive);
      if (input.useRegex !== undefined) updates.useRegex = String(input.useRegex);
      if (input.characterFilterMode !== undefined) updates.characterFilterMode = input.characterFilterMode;
      if (input.characterFilterIds !== undefined) updates.characterFilterIds = JSON.stringify(input.characterFilterIds);
      if (input.characterTagFilterMode !== undefined) updates.characterTagFilterMode = input.characterTagFilterMode;
      if (input.characterTagFilters !== undefined)
        updates.characterTagFilters = JSON.stringify(input.characterTagFilters);
      if (input.generationTriggerFilterMode !== undefined)
        updates.generationTriggerFilterMode = input.generationTriggerFilterMode;
      if (input.generationTriggerFilters !== undefined)
        updates.generationTriggerFilters = JSON.stringify(input.generationTriggerFilters);
      if (input.additionalMatchingSources !== undefined)
        updates.additionalMatchingSources = JSON.stringify(input.additionalMatchingSources);
      if (input.position !== undefined) updates.position = input.position;
      if (input.outletName !== undefined) updates.outletName = input.outletName;
      if (input.depth !== undefined) updates.depth = input.depth;
      if (input.order !== undefined) updates.order = input.order;
      if (input.role !== undefined) updates.role = input.role;
      if (input.sticky !== undefined) updates.sticky = input.sticky;
      if (input.cooldown !== undefined) updates.cooldown = input.cooldown;
      if (input.delay !== undefined) updates.delay = input.delay;
      if (input.ephemeral !== undefined) updates.ephemeral = input.ephemeral;
      if (input.group !== undefined) updates.group = input.group;
      if (input.groupWeight !== undefined) updates.groupWeight = input.groupWeight;
      if (input.tag !== undefined) updates.tag = input.tag;
      if (input.relationships !== undefined) updates.relationships = JSON.stringify(input.relationships);
      if (input.dynamicState !== undefined) updates.dynamicState = JSON.stringify(input.dynamicState);
      if (input.activationConditions !== undefined)
        updates.activationConditions = JSON.stringify(input.activationConditions);
      if (input.schedule !== undefined) updates.schedule = input.schedule ? JSON.stringify(input.schedule) : null;
      if (input.locked !== undefined) updates.locked = String(input.locked);
      if (input.preventRecursion !== undefined) updates.preventRecursion = String(input.preventRecursion);
      if (input.excludeRecursion !== undefined) updates.excludeRecursion = String(input.excludeRecursion);
      if (input.delayUntilRecursion !== undefined) updates.delayUntilRecursion = String(input.delayUntilRecursion);
      if (input.excludeFromVectorization !== undefined)
        updates.excludeFromVectorization = String(input.excludeFromVectorization);
      if (input.images !== undefined)
        updates.images = JSON.stringify(createLorebookEntrySchema.shape.images.parse(input.images));
      if (input.decisionStatement !== undefined)
        updates.decisionStatement = parseLorebookDecisionActivation(input).decisionStatement;
      if (input.decisionMode !== undefined) updates.decisionMode = parseLorebookDecisionActivation(input).decisionMode;
      if (input.decisionPictures !== undefined)
        updates.decisionPictures = parseLorebookDecisionActivation(input).decisionPictures;
      if (input.decisionMediaWithin !== undefined)
        updates.decisionMediaWithin = parseLorebookDecisionActivation(input).decisionMediaWithin;
      if (shouldClearEmbedding) {
        updates.embedding = null;
        updates.embeddingSpaceId = null;
      }

      // Message provenance. Only server-side agent paths may set attribution —
      // the HTTP schemas strip these fields, so a PATCH from the UI never
      // carries them.
      if (input.sourceAgentId !== undefined) {
        // Agent write: snapshot the immediate pre-write state (depth-1 undo,
        // mirroring addSwipe's outgoing-swipe backfill) and take the new refs.
        // #9999: a write from the refs the entry already has is the same turn's, whichever agent makes it, so the
        // turn's first write keeps the undo; taking the turn's own lore as the undo would lose the version before it.
        if (input.content !== undefined) {
          const current = (await db.select().from(lorebookEntries).where(eq(lorebookEntries.id, id)))[0];
          if (
            current &&
            ((!input.sourceMessageRefs?.length && !input.preserveProvenanceSnapshot) ||
              current.sourceMessageRefs !== serializeMessageRefs(input.sourceMessageRefs))
          ) {
            // #9999: over content from a swipe the chat has left, the snapshot that still holds stays the undo, so
            // the left swipe's lore never becomes what a later delete or swipe switch reverts to (and deleting the
            // message cannot take the older entry with it). Judged by the swipes this write came from, not the one
            // shown now: the user may have swiped back while the agent ran.
            const currentState = (
              await readAgentLoreSwipeStates(
                [{ id, sourceMessageRefs: parseSourceMessageRefs(current.sourceMessageRefs) }],
                swipeOverrideFromRefs(input.sourceMessageRefs, input.swipeOverride),
              )
            ).get(id);
            if (currentState?.view !== "previous") {
              updates.previousContent = current.content;
              updates.previousSourceMessageRefs = current.sourceMessageRefs ?? "[]";
              updates.previousSourceAgentId = current.sourceAgentId ?? null;
              updates.previousKeys = current.keys ?? "[]";
              updates.previousTag = current.tag ?? "";
              updates.previousDescription = current.description ?? "";
            }
          }
        }
        updates.sourceAgentId = input.sourceAgentId;
        updates.sourceMessageRefs = serializeMessageRefs(input.sourceMessageRefs);
      } else if (input.content !== undefined) {
        // Content-bearing write without provenance is a human edit: it takes
        // ownership, so the message-delete cascade must never touch this
        // entry again — and there is nothing agent-made left to revert to.
        updates.sourceAgentId = null;
        updates.sourceMessageRefs = "[]";
        updates.previousContent = null;
        updates.previousSourceMessageRefs = null;
        updates.previousSourceAgentId = null;
        updates.previousKeys = null;
        updates.previousTag = null;
        updates.previousDescription = null;
      }

      await db
        .update(lorebookEntries)
        .set(updates)
        .where(
          expectedProvenance
            ? and(
                eq(lorebookEntries.id, id),
                eq(lorebookEntries.sourceAgentId, expectedProvenance.sourceAgentId),
                eq(lorebookEntries.sourceMessageRefs, serializeMessageRefs(expectedProvenance.sourceMessageRefs)),
                eq(lorebookEntries.updatedAt, expectedProvenance.updatedAt),
                eq(lorebookEntries.content, expectedProvenance.content),
              )
            : eq(lorebookEntries.id, id),
        );
      return this.getEntry(id);
    },

    async bulkUpdateEntries(
      lorebookId: string,
      entryIds: string[],
      changes: BulkUpdateLorebookEntriesInput["changes"],
    ) {
      const uniqueEntryIds = Array.from(new Set(entryIds));
      const rows = await db
        .select({ id: lorebookEntries.id })
        .from(lorebookEntries)
        .where(and(eq(lorebookEntries.lorebookId, lorebookId), inArray(lorebookEntries.id, uniqueEntryIds)));
      if (rows.length !== uniqueEntryIds.length) {
        throw new Error("One or more selected entries do not belong to this lorebook");
      }

      if (changes.folderId !== undefined) {
        await assertFolderBelongsToLorebook(lorebookId, changes.folderId);
      }

      const updates: Record<string, unknown> = { updatedAt: now() };
      if (changes.enabled !== undefined) updates.enabled = String(changes.enabled);
      if (changes.constant !== undefined) updates.constant = String(changes.constant);
      if (changes.selective !== undefined) updates.selective = String(changes.selective);
      if (changes.selectiveLogic !== undefined) updates.selectiveLogic = changes.selectiveLogic;
      if (changes.probability !== undefined) updates.probability = changes.probability;
      if (changes.scanDepth !== undefined) updates.scanDepth = changes.scanDepth;
      if (changes.matchWholeWords !== undefined) updates.matchWholeWords = String(changes.matchWholeWords);
      if (changes.caseSensitive !== undefined) updates.caseSensitive = String(changes.caseSensitive);
      if (changes.useRegex !== undefined) updates.useRegex = String(changes.useRegex);
      if (changes.characterFilterMode !== undefined) updates.characterFilterMode = changes.characterFilterMode;
      if (changes.characterFilterIds !== undefined)
        updates.characterFilterIds = JSON.stringify(changes.characterFilterIds);
      if (changes.characterTagFilterMode !== undefined) updates.characterTagFilterMode = changes.characterTagFilterMode;
      if (changes.characterTagFilters !== undefined)
        updates.characterTagFilters = JSON.stringify(changes.characterTagFilters);
      if (changes.generationTriggerFilterMode !== undefined)
        updates.generationTriggerFilterMode = changes.generationTriggerFilterMode;
      if (changes.generationTriggerFilters !== undefined)
        updates.generationTriggerFilters = JSON.stringify(changes.generationTriggerFilters);
      if (changes.additionalMatchingSources !== undefined)
        updates.additionalMatchingSources = JSON.stringify(changes.additionalMatchingSources);
      if (changes.position !== undefined) updates.position = changes.position;
      if (changes.outletName !== undefined) updates.outletName = changes.outletName;
      if (changes.depth !== undefined) updates.depth = changes.depth;
      if (changes.order !== undefined) updates.order = changes.order;
      if (changes.role !== undefined) updates.role = changes.role;
      if (changes.sticky !== undefined) updates.sticky = changes.sticky;
      if (changes.cooldown !== undefined) updates.cooldown = changes.cooldown;
      if (changes.delay !== undefined) updates.delay = changes.delay;
      if (changes.ephemeral !== undefined) updates.ephemeral = changes.ephemeral;
      if (changes.group !== undefined) updates.group = changes.group;
      if (changes.groupWeight !== undefined) updates.groupWeight = changes.groupWeight;
      if (changes.folderId !== undefined) updates.folderId = changes.folderId;
      if (changes.tag !== undefined) updates.tag = changes.tag;
      if (changes.locked !== undefined) updates.locked = String(changes.locked);
      if (changes.preventRecursion !== undefined) updates.preventRecursion = String(changes.preventRecursion);
      if (changes.excludeRecursion !== undefined) updates.excludeRecursion = String(changes.excludeRecursion);
      if (changes.delayUntilRecursion !== undefined) updates.delayUntilRecursion = String(changes.delayUntilRecursion);
      if (changes.excludeFromVectorization !== undefined)
        updates.excludeFromVectorization = String(changes.excludeFromVectorization);
      if (changes.excludeFromVectorization === true) {
        updates.embedding = null;
        updates.embeddingSpaceId = null;
      }

      await db
        .update(lorebookEntries)
        .set(updates)
        .where(and(eq(lorebookEntries.lorebookId, lorebookId), inArray(lorebookEntries.id, uniqueEntryIds)));
      return { updated: rows.length };
    },

    /**
     * Bulk editor: plain field changes plus per-entry key add/remove, in one
     * transaction so a failure leaves every selected entry as it was. Reads
     * the selection once and writes only rows whose keys actually change.
     */
    async bulkEditEntries(lorebookId: string, edit: LorebookBulkEdit): Promise<LorebookBulkEditResult> {
      const uniqueEntryIds = Array.from(new Set(edit.entryIds));
      return db.transaction(async () => {
        const rows = await db
          .select({ id: lorebookEntries.id, keys: lorebookEntries.keys, secondaryKeys: lorebookEntries.secondaryKeys })
          .from(lorebookEntries)
          .where(and(eq(lorebookEntries.lorebookId, lorebookId), inArray(lorebookEntries.id, uniqueEntryIds)));
        if (rows.length !== uniqueEntryIds.length) {
          throw new Error("One or more selected entries do not belong to this lorebook");
        }

        const setChanges = Object.fromEntries(
          Object.entries(edit.set ?? {}).filter(([, value]) => value !== undefined),
        ) as BulkUpdateLorebookEntriesInput["changes"];
        const changedIds = new Set<string>();
        if (Object.keys(setChanges).length > 0) {
          await this.bulkUpdateEntries(lorebookId, uniqueEntryIds, setChanges);
          for (const id of uniqueEntryIds) changedIds.add(id);
        }

        const patches = planLorebookBulkKeyPatches(
          rows.map((row) => ({
            id: row.id as string,
            keys: parseStringArray(row.keys),
            secondaryKeys: parseStringArray(row.secondaryKeys),
          })),
          edit,
        );
        const timestamp = now();
        for (const patch of patches) {
          // Keys feed the embedding text, so a key change invalidates the stored vector.
          const updates: Record<string, unknown> = { updatedAt: timestamp, embedding: null, embeddingSpaceId: null };
          if (patch.keys) updates.keys = JSON.stringify(patch.keys);
          if (patch.secondaryKeys) updates.secondaryKeys = JSON.stringify(patch.secondaryKeys);
          await db.update(lorebookEntries).set(updates).where(eq(lorebookEntries.id, patch.id));
          changedIds.add(patch.id);
        }
        return { matched: rows.length, updated: changedIds.size };
      });
    },

    /** Delete many entries of one lorebook in a single pass (chat metadata pruned once). */
    async bulkRemoveEntries(lorebookId: string, entryIds: string[], beforeCommit?: (tx: DB) => Promise<unknown>) {
      const uniqueEntryIds = Array.from(new Set(entryIds));
      let deleted = 0;
      await createChatsStorage(db).pruneLorebookChatMetadata(async (tx) => {
        const rows = await tx
          .select({ id: lorebookEntries.id })
          .from(lorebookEntries)
          .where(and(eq(lorebookEntries.lorebookId, lorebookId), inArray(lorebookEntries.id, uniqueEntryIds)));
        const ids = rows.map((row) => row.id as string);
        if (ids.length > 0) {
          await tx
            .delete(lorebookEntries)
            .where(and(eq(lorebookEntries.lorebookId, lorebookId), inArray(lorebookEntries.id, ids)));
        }
        if (ids.length > 0) await beforeCommit?.(tx);
        deleted = ids.length;
        return ids;
      });
      return { deleted };
    },

    /** Update just the embedding vector for an entry. */
    async updateEntryEmbedding(id: string, embedding: number[] | null, embeddingSpaceId: string | null = null) {
      await db
        .update(lorebookEntries)
        .set({
          embedding: embedding ? JSON.stringify(shortVector(embedding)) : null,
          embeddingSpaceId: embedding ? embeddingSpaceId : null,
          updatedAt: now(),
        })
        .where(eq(lorebookEntries.id, id));
    },

    /** Remove every stored embedding vector for entries in one lorebook. */
    async clearEntryEmbeddings(lorebookId: string) {
      await db
        .update(lorebookEntries)
        .set({ embedding: null, embeddingSpaceId: null, updatedAt: now() })
        .where(eq(lorebookEntries.lorebookId, lorebookId));
    },

    /** Bulk create entries (for imports and AI generation). */
    async bulkCreateEntries(lorebookId: string, entries: Omit<CreateLorebookEntryInput, "lorebookId">[]) {
      const results = [];
      for (const entry of entries) {
        await assertFolderBelongsToLorebook(lorebookId, entry.folderId ?? null);
      }
      for (const entry of entries) {
        const result = await this.createEntry({ ...entry, lorebookId });
        results.push(result);
      }
      return results;
    },

    /**
     * Reorder entries inside a single container.
     *
     * `folderId` (undefined = legacy, null = root, string = inside that
     * folder) scopes the reorder so that dragging within one container does
     * not renumber entries in another. When `folderId` is undefined we keep
     * the legacy behavior of renumbering every entry in the lorebook.
     *
     * Renumbering uses (index + 1) * 10 within the container, so each
     * container's order space starts back at 10 — that's intentional and
     * matches the user-facing "each folder is its own container" semantic
     * (a folder at the top can hold high-Order entries without affecting
     * root entries below it).
     */
    async reorderEntries(lorebookId: string, entryIds: string[], folderId?: string | null) {
      const allEntries = (await this.listEntries(lorebookId)) as unknown as Array<Record<string, unknown>>;

      const inScope =
        folderId === undefined
          ? allEntries
          : allEntries.filter((row) => {
              const rowFolder = (row.folderId as string | null | undefined) ?? null;
              return rowFolder === folderId;
            });

      const scopeEntries = inScope.map((row) => ({
        id: String(row.id),
        order: typeof row.order === "number" ? row.order : Number(row.order ?? 0),
      }));
      const orderById = new Map(scopeEntries.map((entry) => [entry.id, entry.order]));
      const scopeIds = new Set(scopeEntries.map((entry) => entry.id));
      const orderedIds = entryIds.filter((id, index, ids) => scopeIds.has(id) && ids.indexOf(id) === index);
      const missingIds = scopeEntries
        .map((entry) => entry.id)
        .filter((id) => !orderedIds.includes(id))
        .sort((leftId, rightId) => (orderById.get(leftId) ?? 0) - (orderById.get(rightId) ?? 0));
      const nextIds = [...orderedIds, ...missingIds];
      const timestamp = now();

      for (const [index, id] of nextIds.entries()) {
        await db
          .update(lorebookEntries)
          .set({ order: (index + 1) * 10, updatedAt: timestamp })
          .where(and(eq(lorebookEntries.id, id), eq(lorebookEntries.lorebookId, lorebookId)));
      }

      return this.listEntries(lorebookId);
    },

    async removeEntry(id: string, beforeCommit?: (tx: DB) => Promise<unknown>) {
      await createChatsStorage(db).pruneLorebookChatMetadata(async (tx) => {
        await tx.delete(lorebookEntries).where(eq(lorebookEntries.id, id));
        await beforeCommit?.(tx);
        return [id];
      });
    },

    // Folders

    async listFolders(lorebookId: string) {
      const rows = await db
        .select()
        .from(lorebookFolders)
        .where(eq(lorebookFolders.lorebookId, lorebookId))
        .orderBy(asc(lorebookFolders.order));
      return rows.map((r) => parseFolderRow(r as Record<string, unknown>));
    },

    /**
     * Look up a folder. When `lorebookId` is provided, the lookup is also
     * scoped to that lorebook — needed because the route layer accepts both
     * `:id` (lorebook) and `:folderId` and the two should always agree.
     * Without this scope, `/lorebooks/A/folders/B` would happily return a
     * folder belonging to lorebook `X`.
     */
    async getFolder(folderId: string, lorebookId?: string) {
      const conditions = lorebookId
        ? and(eq(lorebookFolders.id, folderId), eq(lorebookFolders.lorebookId, lorebookId))
        : eq(lorebookFolders.id, folderId);
      const rows = await db.select().from(lorebookFolders).where(conditions);
      const row = rows[0];
      return row ? parseFolderRow(row as Record<string, unknown>) : null;
    },

    async createFolder(lorebookId: string, input: CreateLorebookFolderInput) {
      const id = newId();
      const timestamp = now();
      // If the caller didn't pass an explicit order, append after existing folders
      // so the new one shows up at the bottom of the folder block by default.
      let order = input.order ?? 0;
      if (input.order === undefined || input.order === 0) {
        const existing = await db
          .select({ order: lorebookFolders.order })
          .from(lorebookFolders)
          .where(eq(lorebookFolders.lorebookId, lorebookId));
        if (existing.length > 0) {
          order = Math.max(...existing.map((r) => r.order ?? 0)) + 10;
        } else {
          order = 10;
        }
      }
      await db.insert(lorebookFolders).values({
        id,
        lorebookId,
        name: input.name,
        enabled: String(input.enabled ?? true),
        // Honors input.parentFolderId (null = root); the route layer validates
        // the parent (exists, same lorebook, no cycle) before calling.
        parentFolderId: input.parentFolderId ?? null,
        order,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      return this.getFolder(id, lorebookId);
    },

    /**
     * Update a folder. `lorebookId` is required so a malicious or buggy
     * caller can't reach folders in a different lorebook by guessing the
     * folder ID; the WHERE clause requires both to match.
     */
    async updateFolder(folderId: string, input: UpdateLorebookFolderInput, lorebookId?: string) {
      const updates: Record<string, unknown> = { updatedAt: now() };
      if (input.name !== undefined) updates.name = input.name;
      if (input.enabled !== undefined) updates.enabled = String(input.enabled);
      if (input.parentFolderId !== undefined) updates.parentFolderId = input.parentFolderId;
      if (input.order !== undefined) updates.order = input.order;
      const whereClause = lorebookId
        ? and(eq(lorebookFolders.id, folderId), eq(lorebookFolders.lorebookId, lorebookId))
        : eq(lorebookFolders.id, folderId);
      await db.update(lorebookFolders).set(updates).where(whereClause);
      return this.getFolder(folderId, lorebookId);
    },

    /**
     * Remove a folder. Entries inside the folder are NOT deleted — their
     * `folderId` is reset to NULL (root level) so the user doesn't lose
     * data when they remove a folder by accident.
     *
     * `lorebookId` scopes the lookup so a request to
     * `/lorebooks/A/folders/B` cannot reach a folder belonging to lorebook
     * `X` and accidentally reparent that other lorebook's entries.
     */
    async removeFolder(folderId: string, lorebookId?: string, cascade = false) {
      const folder = (await this.getFolder(folderId, lorebookId)) as Record<string, unknown> | null;
      if (!folder) return;
      const ownerLorebookId = folder.lorebookId as string;
      // Cascade: delete the folder, every descendant folder, and all their entries.
      if (cascade) {
        await createChatsStorage(db).pruneLorebookChatMetadata(async (tx) => {
          const subtreeIds = collectFolderSubtreeIds(
            (await this.listFolders(ownerLorebookId)) as unknown as Array<{
              id: string;
              parentFolderId: string | null;
            }>,
            folderId,
          );
          const removedEntries = await tx
            .select({ id: lorebookEntries.id })
            .from(lorebookEntries)
            .where(and(eq(lorebookEntries.lorebookId, ownerLorebookId), inArray(lorebookEntries.folderId, subtreeIds)));
          await tx
            .delete(lorebookEntries)
            .where(and(eq(lorebookEntries.lorebookId, ownerLorebookId), inArray(lorebookEntries.folderId, subtreeIds)));
          await tx
            .delete(lorebookFolders)
            .where(and(eq(lorebookFolders.lorebookId, ownerLorebookId), inArray(lorebookFolders.id, subtreeIds)));
          return removedEntries.map((entry) => entry.id);
        });
        return;
      }
      // Entries in this folder fall back to root...
      await db
        .update(lorebookEntries)
        .set({ folderId: null, updatedAt: now() })
        .where(and(eq(lorebookEntries.lorebookId, ownerLorebookId), eq(lorebookEntries.folderId, folderId)));
      // ...and direct child folders are promoted to the top level (not cascade-
      // deleted), so deleting a parent lifts its subtree up one level intact.
      await db
        .update(lorebookFolders)
        .set({ parentFolderId: null, updatedAt: now() })
        .where(and(eq(lorebookFolders.lorebookId, ownerLorebookId), eq(lorebookFolders.parentFolderId, folderId)));
      await db
        .delete(lorebookFolders)
        .where(and(eq(lorebookFolders.id, folderId), eq(lorebookFolders.lorebookId, ownerLorebookId)));
    },

    /** Renumber folders within a lorebook to match `folderIds` left-to-right. */
    async reorderFolders(lorebookId: string, folderIds: string[]) {
      const existing = (await this.listFolders(lorebookId)) as unknown as Array<{ id: string; order: number }>;
      const orderById = new Map(existing.map((f) => [f.id, f.order]));
      const existingIds = new Set(existing.map((f) => f.id));
      const orderedIds = folderIds.filter((id, index, ids) => existingIds.has(id) && ids.indexOf(id) === index);
      const missingIds = existing
        .map((f) => f.id)
        .filter((id) => !orderedIds.includes(id))
        .sort((a, b) => (orderById.get(a) ?? 0) - (orderById.get(b) ?? 0));
      const nextIds = [...orderedIds, ...missingIds];
      const timestamp = now();
      for (const [index, id] of nextIds.entries()) {
        await db
          .update(lorebookFolders)
          .set({ order: (index + 1) * 10, updatedAt: timestamp })
          .where(and(eq(lorebookFolders.id, id), eq(lorebookFolders.lorebookId, lorebookId)));
      }
      return this.listFolders(lorebookId);
    },

    /**
     * Deep-clone a folder into the same lorebook: the folder itself, its entries,
     * and its entire subtree of sub-folders (with their entries). The clone is
     * created as a sibling of the original (same parent); only the root copy is
     * renamed "<name> (copy)" — sub-folders keep their names. Folder and entry
     * order is preserved within each group. Returns the new root folder.
     *
     * Folders are created top-down so each parent exists before its children, and
     * entries are created afterwards so createEntry's "folder must belong to this
     * lorebook" guard passes against the freshly-created folders.
     */
    async cloneFolder(folderId: string, lorebookId: string) {
      const allFolders = (await this.listFolders(lorebookId)) as unknown as Array<{
        id: string;
        name: string;
        enabled: boolean;
        parentFolderId: string | null;
        order: number;
      }>;
      const root = allFolders.find((f) => f.id === folderId);
      if (!root) throw new Error("folder not found");
      const allEntries = (await this.listEntries(lorebookId)) as unknown as Array<
        Record<string, unknown> & { id: string; folderId: string | null; order: number }
      >;

      // Children indexed by parent, each group kept in display order.
      const childrenByParent = new Map<string, typeof allFolders>();
      for (const f of allFolders) {
        if (f.parentFolderId == null) continue;
        const group = childrenByParent.get(f.parentFolderId) ?? [];
        group.push(f);
        childrenByParent.set(f.parentFolderId, group);
      }

      // Depth-first list of the subtree (root first). A seen guard keeps a
      // malformed cycle from looping forever.
      const subtree: typeof allFolders = [];
      const seen = new Set<string>();
      const walk = (f: (typeof allFolders)[number]) => {
        if (seen.has(f.id)) return;
        seen.add(f.id);
        subtree.push(f);
        const kids = (childrenByParent.get(f.id) ?? []).slice().sort((a, b) => a.order - b.order);
        for (const k of kids) walk(k);
      };
      walk(root);

      // Recreate the folders. createFolder appends order, so creating in
      // depth-first order preserves each group's relative ordering.
      const idMap = new Map<string, string>();
      for (const folder of subtree) {
        const isRoot = folder.id === root.id;
        const newParentId = isRoot ? root.parentFolderId : (idMap.get(folder.parentFolderId as string) ?? null);
        const created = (await this.createFolder(lorebookId, {
          name: isRoot ? `${folder.name} (copy)` : folder.name,
          enabled: folder.enabled,
          parentFolderId: newParentId,
        })) as { id: string } | null;
        if (created) idMap.set(folder.id, created.id);
      }

      // Clone each entry into its matching new folder, preserving order. Drop the
      // server-managed fields — createEntry re-derives id/timestamps and embedding
      // is re-derived on demand, mirroring the single-entry duplicate path.
      const subtreeFolderIds = new Set(subtree.map((f) => f.id));
      const entriesToClone = allEntries
        .filter((e) => e.folderId != null && subtreeFolderIds.has(e.folderId))
        .sort((a, b) => a.order - b.order);
      for (const entry of entriesToClone) {
        const newFolderId = idMap.get(entry.folderId as string);
        if (!newFolderId) continue;
        const clone: Record<string, unknown> = { ...entry, lorebookId, folderId: newFolderId };
        delete clone.id;
        delete clone.createdAt;
        delete clone.updatedAt;
        delete clone.embedding;
        // A clone is a user-directed copy: born manual (like imports), never
        // attributed to the original's author or anchored to the original's
        // source messages — otherwise deleting those messages would cascade
        // the clone too.
        delete clone.sourceAgentId;
        delete clone.sourceMessageRefs;
        await this.createEntry(clone as unknown as CreateLorebookEntryInput);
      }

      const newRootId = idMap.get(root.id);
      return newRootId ? this.getFolder(newRootId, lorebookId) : null;
    },

    // Search

    /** Search entries by keyword match in name/content/keys. */
    async searchEntries(query: string) {
      const text = query.trim().toLowerCase();
      if (!text) return [];
      const rows = await db.select(lorebookEntries).from(lorebookEntries).orderBy(lorebookEntries.order);
      const trashedBookIds = new Set(
        (await db.select({ id: lorebooks.id }).from(lorebooks).where(isNotNull(lorebooks.deletedAt))).map(
          (book) => book.id,
        ),
      );
      return rows
        .filter((row) => !trashedBookIds.has(row.lorebookId as string))
        .filter((row) =>
          [row.name, row.content, ...parseStringArray(row.keys)].some(
            (value) => typeof value === "string" && value.toLowerCase().includes(text),
          ),
        )
        .map((row) => parseEntryRow(row as Record<string, unknown>));
    },
  };
}
