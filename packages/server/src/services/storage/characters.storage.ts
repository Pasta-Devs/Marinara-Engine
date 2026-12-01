// ──────────────────────────────────────────────
// Storage: Characters, Personas & Groups
// ──────────────────────────────────────────────
import { and, asc, desc, eq, inArray, jsonStringArrayContainsAll, like, ne, or } from "../../db/file-query.js";
import {
  personaRowFromStored,
  storedCardBase,
  storedPersonaFromRow,
  type PersonaStorageRow,
} from "../personas/persona-card-storage.js";
import type { DB } from "../../db/connection.js";
import {
  characters,
  chats,
  characterCardVersions,
  personas,
  personaCardVersions,
  characterGroups,
  personaGroups,
  lorebooks,
  lorebookCharacterLinks,
  regexScripts,
} from "../../db/schema/index.js";
import { newId, now } from "../../utils/id-generator.js";
import {
  PROFESSOR_MARI_ID,
  withoutBlankGreetings,
  parseCardTagSearchTerms,
  matchesAllCardSearchTags,
  compareTokenEstimates,
  estimatePersonaTokens,
  isTokenSort,
  normalizeNameAliases,
  applyCharacterCardFieldAlternatives,
  applyPersonaCardFieldAlternatives,
  cardEntityBelongsToChat,
  unassignCardFieldAlternatives,
  referencedBakedGreetingImages,
  characterBookSchema,
  characterExtensionsSchema,
  type CharacterData,
  type PersonaCardSnapshot,
  type UpdateCharacterInput,
} from "@marinara-engine/shared";
import { normalizeTimestampOverrides, type TimestampOverrides } from "../import/import-timestamps.js";
import { toPaginatedList } from "../../utils/list-pagination.js";
import { withAvatarFileLifecycleLock } from "../image/avatar-file-lifecycle.js";
import { logger } from "../../lib/logger.js";
import { takeRateLimitedSlot } from "../../lib/log-rate-limit.js";
import { isRecord } from "../../utils/large-json.js";

function resolveTimestamps(overrides?: TimestampOverrides | null) {
  const normalized = normalizeTimestampOverrides(overrides);
  const createdAt = normalized?.createdAt ?? now();
  return {
    createdAt,
    updatedAt: normalized?.updatedAt ?? createdAt,
  };
}

function parseCharacterData(data: string): CharacterData {
  return JSON.parse(data) as CharacterData;
}

function parsePersonaSnapshot(data: string): PersonaCardSnapshot {
  return JSON.parse(data) as PersonaCardSnapshot;
}

function characterDataChanged(current: CharacterData, next: CharacterData) {
  return JSON.stringify(current) !== JSON.stringify(next);
}

function characterVersionedContent(data: CharacterData) {
  const { character_version: _version, extensions, ...content } = data;
  const {
    versioningEnabled: _versioningEnabled,
    // Conversation runtime state, not card content. A schedule is regenerated
    // every week and presence changes by the minute, so counting these would
    // bump the card version and snapshot a revision for nothing.
    conversationSchedule: _schedule,
    conversationStatusOverride: _override,
    conversationStatus: _status,
    conversationActivity: _activity,
    ...versionedExtensions
  } = extensions ?? {};
  return { ...content, extensions: versionedExtensions };
}

function characterVersionedContentChanged(current: CharacterData, next: CharacterData) {
  return JSON.stringify(characterVersionedContent(current)) !== JSON.stringify(characterVersionedContent(next));
}

/**
 * The card as it is released: versioned content minus library marks and the picture's framing. A favourite, a tag or
 * a new avatar crop is still kept in history, but only a change to what the card says raises its version number
 * (QC panel 3, p3-04/p3-05). The avatar file itself is compared by the caller, and does not count either.
 */
function characterReleaseContent(data: CharacterData) {
  const { tags: _tags, extensions, ...content } = characterVersionedContent(data);
  const { fav: _fav, avatarCrop: _avatarCrop, ...releaseExtensions } = extensions as Record<string, unknown>;
  return { ...content, extensions: releaseExtensions };
}

function characterReleaseContentChanged(current: CharacterData, next: CharacterData) {
  return JSON.stringify(characterReleaseContent(current)) !== JSON.stringify(characterReleaseContent(next));
}

function personaVersionedContent(data: PersonaCardSnapshot) {
  const { personaVersion: _version, versioningEnabled: _versioningEnabled, ...content } = data;
  return content;
}

function personaVersionedContentChanged(current: PersonaCardSnapshot, next: PersonaCardSnapshot) {
  return JSON.stringify(personaVersionedContent(current)) !== JSON.stringify(personaVersionedContent(next));
}

/** As `characterReleaseContent`: tags and the avatar crop are kept in history but do not raise the version. */
function personaReleaseContentChanged(current: PersonaCardSnapshot, next: PersonaCardSnapshot) {
  const release = (data: PersonaCardSnapshot) => {
    const { tags: _tags, avatarCrop: _avatarCrop, ...content } = personaVersionedContent(data);
    return content;
  };
  return JSON.stringify(release(current)) !== JSON.stringify(release(next));
}

export function bumpCardVersion(version: string): string {
  const trimmedVersion = version.trim();
  const parts = trimmedVersion
    .match(/^\d+(?:\.\d+){1,2}$/u)?.[0]
    .split(".")
    .map(Number);
  if (!parts || parts.some((part) => !Number.isSafeInteger(part))) return trimmedVersion;
  const last = parts.length - 1;
  if (parts[last] === Number.MAX_SAFE_INTEGER) return trimmedVersion;
  parts[last]! += 1;
  return parts.join(".");
}

function characterVersioningEnabled(data: CharacterData): boolean {
  return data.extensions?.versioningEnabled !== false;
}

function normalizeCharacterData(data: CharacterData): CharacterData {
  // An alternate greeting left empty is dropped on save: other apps would show it as a blank swipe (QC panel 3, p3-13).
  data = withoutBlankGreetings(data);
  if (Array.isArray(data.extensions?.bakedGreetingImages)) {
    data = {
      ...data,
      extensions: { ...data.extensions, bakedGreetingImages: referencedBakedGreetingImages(data) },
    };
  }
  const name = data.name.trim();
  return name === data.name ? data : { ...data, name };
}

function personaSnapshotChanged(current: PersonaCardSnapshot, next: PersonaCardSnapshot) {
  return JSON.stringify(current) !== JSON.stringify(next);
}

function mergeNestedRecord(current: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const merged = { ...current };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      delete merged[key];
    } else if (isRecord(value) && isRecord(merged[key])) {
      merged[key] = mergeNestedRecord(merged[key], value);
    } else {
      merged[key] = value;
    }
  }
  return merged;
}

type CharacterDataUpdate = Partial<CharacterData> | UpdateCharacterInput["data"];
const defaultCharacterExtensions = characterExtensionsSchema.parse({});
const defaultCharacterBook = characterBookSchema.parse({});

function mergeCharacterData(
  current: CharacterData,
  data: CharacterDataUpdate,
  options?: { mergeExtensions?: boolean },
): CharacterData {
  const merged = { ...current, ...data } as CharacterData;
  if ((options?.mergeExtensions ?? true) !== false && isRecord(data.extensions)) {
    merged.extensions = mergeNestedRecord(
      isRecord(current.extensions) ? current.extensions : defaultCharacterExtensions,
      data.extensions,
    ) as CharacterData["extensions"];
  }
  if (isRecord(data.character_book)) {
    merged.character_book = mergeNestedRecord(
      isRecord(current.character_book) ? current.character_book : defaultCharacterBook,
      data.character_book,
    ) as unknown as CharacterData["character_book"];
  }

  return normalizeCharacterData(merged);
}

type CharacterRow = typeof characters.$inferSelect;
type CharacterListRow = {
  row: CharacterRow;
  name: string;
  favorite: boolean;
};
/** Flat serialized persona view; on disk the authored fields live in `personas.data`. */
export type { PersonaStorageRow };
/** Serialized Persona fields accepted by the normal create and update paths. */
export type PersonaStorageWriteFields = Pick<
  PersonaStorageRow,
  | "name"
  | "comment"
  | "creator"
  | "personaVersion"
  | "versioningEnabled"
  | "creatorNotes"
  | "phoneticName"
  | "cardFieldAlternatives"
  | "summary"
  | "mes_example"
  | "description"
  | "personality"
  | "scenario"
  | "backstory"
  | "appearance"
  | "publicFace"
  | "imageAppearanceEnabled"
  | "imageAppearance"
  | "imageNegativeTags"
  | "characterSheetImageId"
  | "useCharacterSheetAsReference"
  | "avatarCrop"
  | "nameColor"
  | "dialogueColor"
  | "boxColor"
  | "trackerCardColors"
  | "personaStats"
  | "tags"
  | "savedStatusOptions"
  | "nameAliases"
  | "convoDisplayName"
  | "aboutMe"
  | "convoBehavior"
>;
type CharacterListPageOptions = {
  includeBuiltIn?: boolean;
  limit: number;
  offset: number;
  search?: string;
  sort?: string;
  favoriteFilter?: string;
};
type PersonaListPageOptions = {
  limit: number;
  offset: number;
  search?: string;
  sort?: string;
};

function likePattern(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? `%${trimmed}%` : "";
}

function characterOrder(sort: string | undefined) {
  switch (sort) {
    case "oldest":
      return [asc(characters.createdAt), asc(characters.id)];
    case "newest":
      return [desc(characters.createdAt), asc(characters.id)];
    default:
      return [desc(characters.updatedAt), asc(characters.id)];
  }
}

function readCharacterListRow(row: CharacterRow): CharacterListRow {
  try {
    const parsed = parseCharacterData(row.data);
    return {
      row,
      name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "Unknown",
      favorite: !!parsed.extensions?.fav,
    };
  } catch {
    return { row, name: "Unknown", favorite: false };
  }
}

function sortCharacterRows(rows: CharacterListRow[], sort: string | undefined) {
  switch (sort) {
    case "name-desc":
      return [...rows].sort((a, b) => b.name.localeCompare(a.name) || a.row.id.localeCompare(b.row.id));
    case "name-asc":
      return [...rows].sort((a, b) => a.name.localeCompare(b.name) || a.row.id.localeCompare(b.row.id));
    case "favorites":
      return [...rows].sort((a, b) => {
        const favDiff = Number(b.favorite) - Number(a.favorite);
        if (favDiff !== 0) return favDiff;
        return a.name.localeCompare(b.name) || a.row.id.localeCompare(b.row.id);
      });
    default:
      return rows;
  }
}

/** Flat columns the persona library search matches, as the column-level LIKE did before format 11. */
const PERSONA_SEARCH_COLUMNS = [
  "name",
  "comment",
  "creator",
  "personaVersion",
  "creatorNotes",
  "summary",
  "description",
  "personality",
  "scenario",
  "backstory",
  "appearance",
  "mes_example",
  "tags",
] as const satisfies ReadonlyArray<keyof PersonaStorageRow>;

function personaMatchesSearch(row: PersonaStorageRow, search: string | undefined) {
  const needle = search?.trim().toLowerCase();
  if (!needle) return true;
  if (PERSONA_SEARCH_COLUMNS.some((column) => row[column].toLowerCase().includes(needle))) return true;
  // Other names (#9040) are stored as a JSON array, so match each name rather than the raw column text.
  if (normalizeNameAliases(row.nameAliases).some((alias) => alias.toLowerCase().includes(needle))) return true;
  let tags: unknown;
  try {
    tags = JSON.parse(row.tags);
  } catch {
    return false;
  }
  return matchesAllCardSearchTags(tags, parseCardTagSearchTerms(search ?? ""));
}

function comparePersonaRows(sort: string | undefined, tokenEstimates?: ReadonlyMap<string, number>) {
  const byId = (a: PersonaStorageRow, b: PersonaStorageRow) => a.id.localeCompare(b.id);
  if (isTokenSort(sort)) {
    return (a: PersonaStorageRow, b: PersonaStorageRow) =>
      compareTokenEstimates(sort, tokenEstimates?.get(a.id), tokenEstimates?.get(b.id)) ||
      a.name.localeCompare(b.name) ||
      byId(a, b);
  }
  switch (sort) {
    case "name-desc":
      return (a: PersonaStorageRow, b: PersonaStorageRow) => b.name.localeCompare(a.name) || byId(a, b);
    case "newest":
      return (a: PersonaStorageRow, b: PersonaStorageRow) => b.createdAt.localeCompare(a.createdAt) || byId(a, b);
    case "oldest":
      return (a: PersonaStorageRow, b: PersonaStorageRow) => a.createdAt.localeCompare(b.createdAt) || byId(a, b);
    case "name-asc":
    default:
      return (a: PersonaStorageRow, b: PersonaStorageRow) => a.name.localeCompare(b.name) || byId(a, b);
  }
}

/** Read every persona as its flat view. */
async function selectPersonaRows(database: DB) {
  const rows = await database.select().from(personas).orderBy(desc(personas.updatedAt));
  return rows.map(personaRowFromStored);
}

/** Read one persona as its flat view. */
async function selectPersonaRow(database: DB, id: string) {
  const rows = await database.select().from(personas).where(eq(personas.id, id));
  return rows[0] ? personaRowFromStored(rows[0]) : null;
}

/** Write a full flat persona view back as its stored row. */
async function writePersonaRow(database: DB, row: PersonaStorageRow) {
  // Overlay the stored card so extensions the flat view does not carry survive the save.
  const [current] = await database.select().from(personas).where(eq(personas.id, row.id));
  const base = storedCardBase(current?.data);
  const { id: _id, createdAt: _createdAt, ...stored } = storedPersonaFromRow(row, base);
  await database.update(personas).set(stored).where(eq(personas.id, row.id));
}

function getCharacterSummaryFromRow(row: typeof characters.$inferSelect) {
  try {
    const parsed = parseCharacterData(row.data);
    const extensions =
      parsed.extensions && typeof parsed.extensions === "object" ? (parsed.extensions as Record<string, unknown>) : {};
    return {
      id: row.id,
      name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "Unknown",
      avatarUrl: row.avatarPath ?? null,
      avatarCrop: extensions.avatarCrop ?? null,
      conversationStatus: typeof extensions.conversationStatus === "string" ? extensions.conversationStatus : undefined,
    };
  } catch {
    return {
      id: row.id,
      name: "Unknown",
      avatarUrl: row.avatarPath ?? null,
      avatarCrop: null,
      conversationStatus: undefined,
    };
  }
}

function buildPersonaSnapshot(persona: PersonaStorageRow): PersonaCardSnapshot {
  return {
    name: persona.name ?? "",
    creator: persona.creator ?? "",
    personaVersion: persona.personaVersion?.trim() ? persona.personaVersion : "1.0",
    versioningEnabled: persona.versioningEnabled === "false" ? "false" : "true",
    creatorNotes: persona.creatorNotes ?? "",
    phoneticName: persona.phoneticName ?? "",
    cardFieldAlternatives: persona.cardFieldAlternatives ?? "[]",
    summary: persona.summary ?? "",
    mes_example: persona.mes_example ?? "",
    description: persona.description ?? "",
    personality: persona.personality ?? "",
    scenario: persona.scenario ?? "",
    backstory: persona.backstory ?? "",
    appearance: persona.appearance ?? "",
    publicFace: persona.publicFace ?? "",
    imageAppearanceEnabled: persona.imageAppearanceEnabled ?? "false",
    imageAppearance: persona.imageAppearance ?? "",
    imageNegativeTags: persona.imageNegativeTags ?? "",
    characterSheetImageId: persona.characterSheetImageId ?? "",
    useCharacterSheetAsReference: persona.useCharacterSheetAsReference ?? "false",
    avatarCrop: persona.avatarCrop ?? "",
    nameColor: persona.nameColor ?? "",
    dialogueColor: persona.dialogueColor ?? "",
    boxColor: persona.boxColor ?? "",
    trackerCardColors: persona.trackerCardColors ?? '{"mode":"chat"}',
    personaStats: persona.personaStats ?? "",
    tags: persona.tags ?? "[]",
    savedStatusOptions: persona.savedStatusOptions ?? "[]",
    nameAliases: persona.nameAliases ?? "[]",
    convoDisplayName: persona.convoDisplayName ?? "",
    aboutMe: persona.aboutMe ?? "",
    convoBehavior: persona.convoBehavior ?? "",
  };
}

function mergePersonaSnapshot(
  current: PersonaCardSnapshot,
  updates: Partial<PersonaCardSnapshot>,
): PersonaCardSnapshot {
  return {
    ...current,
    ...updates,
    personaVersion: updates.personaVersion !== undefined ? updates.personaVersion : current.personaVersion,
    versioningEnabled: updates.versioningEnabled !== undefined ? updates.versioningEnabled : current.versioningEnabled,
  };
}

function normalizePersonaSnapshot(data: PersonaCardSnapshot): PersonaCardSnapshot {
  return {
    name: data.name ?? "",
    creator: data.creator ?? "",
    personaVersion: data.personaVersion?.trim() ? data.personaVersion : "1.0",
    versioningEnabled: data.versioningEnabled === "false" ? "false" : "true",
    creatorNotes: data.creatorNotes ?? "",
    phoneticName: data.phoneticName ?? "",
    cardFieldAlternatives: data.cardFieldAlternatives ?? "[]",
    summary: data.summary ?? "",
    mes_example: data.mes_example ?? "",
    description: data.description ?? "",
    personality: data.personality ?? "",
    scenario: data.scenario ?? "",
    backstory: data.backstory ?? "",
    appearance: data.appearance ?? "",
    publicFace: data.publicFace ?? "",
    imageAppearanceEnabled: data.imageAppearanceEnabled ?? "false",
    imageAppearance: data.imageAppearance ?? "",
    imageNegativeTags: data.imageNegativeTags ?? "",
    characterSheetImageId: data.characterSheetImageId ?? "",
    useCharacterSheetAsReference: data.useCharacterSheetAsReference ?? "false",
    avatarCrop: data.avatarCrop ?? "",
    nameColor: data.nameColor ?? "",
    dialogueColor: data.dialogueColor ?? "",
    boxColor: data.boxColor ?? "",
    trackerCardColors: data.trackerCardColors ?? '{"mode":"chat"}',
    personaStats: data.personaStats ?? "",
    tags: data.tags ?? "[]",
    savedStatusOptions: data.savedStatusOptions ?? "[]",
    nameAliases: data.nameAliases ?? "[]",
    convoDisplayName: data.convoDisplayName ?? "",
    aboutMe: data.aboutMe ?? "",
    convoBehavior: data.convoBehavior ?? "",
  };
}

type VersionSnapshotOptions = { source?: string; reason?: string; createdAt?: string | null };

async function insertCharacterVersionSnapshot(database: DB, existing: CharacterRow, options?: VersionSnapshotOptions) {
  const currentData = normalizeCharacterData(parseCharacterData(existing.data));
  const id = newId();
  await database.insert(characterCardVersions).values({
    id,
    characterId: existing.id,
    data: JSON.stringify(currentData),
    comment: existing.comment ?? "",
    avatarPath: existing.avatarPath ?? null,
    version: currentData.character_version ?? "",
    source: options?.source ?? "manual",
    reason: options?.reason ?? "",
    createdAt: options?.createdAt ?? existing.updatedAt ?? now(),
  });
  return id;
}

async function insertPersonaVersionSnapshot(
  database: DB,
  existing: PersonaStorageRow,
  options?: VersionSnapshotOptions,
) {
  const currentData = buildPersonaSnapshot(existing);
  const id = newId();
  await database.insert(personaCardVersions).values({
    id,
    personaId: existing.id,
    data: JSON.stringify(currentData),
    comment: existing.comment ?? "",
    avatarPath: existing.avatarPath ?? null,
    version: currentData.personaVersion ?? "",
    source: options?.source ?? "manual",
    reason: options?.reason ?? "",
    createdAt: options?.createdAt ?? existing.updatedAt ?? now(),
  });
  return id;
}

// One queue per character for read-modify-write saves, shared by the character routes and the capability host
// (api.runtime.resources.updateCharacterExtensions), so a package write and a UI save of the same card can't
// interleave and drop one of them. Never call a queued storage method from inside a callback on the same id: the
// callback would wait on itself.
const characterUpdateQueues = new Map<string, Promise<unknown>>();

export function withCharacterUpdateQueue<T>(id: string, update: () => Promise<T>): Promise<T> {
  const previous = characterUpdateQueues.get(id);
  const next = previous ? previous.catch(() => undefined).then(update) : update();
  characterUpdateQueues.set(id, next);
  void next
    .finally(() => {
      if (characterUpdateQueues.get(id) === next) characterUpdateQueues.delete(id);
    })
    .catch(() => undefined);
  return next;
}

export function createCharactersStorage(db: DB) {
  async function eligibleChat(chatId: string | undefined, kind: "character" | "persona", entityId: string) {
    if (!chatId) return undefined;
    const rows = await db.select().from(chats).where(eq(chats.id, chatId));
    return rows[0] && cardEntityBelongsToChat(rows[0], kind, entityId) ? chatId : undefined;
  }
  return {
    async listCardFieldChats(kind: "character" | "persona", entityId: string) {
      const rows = await db.select().from(chats);
      return rows
        .filter((chat) => cardEntityBelongsToChat(chat, kind, entityId))
        .map(({ id, name }) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    },
    // ── Characters ──

    async list() {
      return db.select().from(characters).orderBy(desc(characters.updatedAt));
    },

    async listPage(options: CharacterListPageOptions) {
      const clauses = [];
      if (!options.includeBuiltIn) clauses.push(ne(characters.id, PROFESSOR_MARI_ID));
      const pattern = likePattern(options.search);
      if (pattern) {
        clauses.push(
          or(
            like(characters.data, pattern),
            like(characters.comment, pattern),
            jsonStringArrayContainsAll(characters.data, parseCardTagSearchTerms(options.search ?? ""), "tags"),
          ),
        );
      }
      const whereClause = clauses.length > 0 ? and(...clauses) : undefined;
      const favoriteFilter =
        options.favoriteFilter === "favorites" || options.favoriteFilter === "non-favorites"
          ? options.favoriteFilter
          : "";
      const needsJsonFilteringOrSort =
        !!favoriteFilter || options.sort === "name-asc" || options.sort === "name-desc" || options.sort === "favorites";
      if (needsJsonFilteringOrSort) {
        const rows = await (whereClause
          ? db
              .select()
              .from(characters)
              .where(whereClause)
              .orderBy(...characterOrder(options.sort))
          : db
              .select()
              .from(characters)
              .orderBy(...characterOrder(options.sort)));
        const annotatedRows = rows.map(readCharacterListRow);
        const filtered =
          favoriteFilter === "favorites"
            ? annotatedRows.filter((row) => row.favorite)
            : favoriteFilter === "non-favorites"
              ? annotatedRows.filter((row) => !row.favorite)
              : annotatedRows;
        const pagedRows = sortCharacterRows(filtered, options.sort)
          .slice(options.offset, options.offset + options.limit + 1)
          .map(({ row }) => row);
        return toPaginatedList(pagedRows, options.limit, options.offset);
      }
      const rows = await (whereClause
        ? db
            .select()
            .from(characters)
            .where(whereClause)
            .orderBy(...characterOrder(options.sort))
            .limit(options.limit + 1)
            .offset(options.offset)
        : db
            .select()
            .from(characters)
            .orderBy(...characterOrder(options.sort))
            .limit(options.limit + 1)
            .offset(options.offset));
      return toPaginatedList(rows, options.limit, options.offset);
    },

    async listSummariesByIds(ids: string[]) {
      const uniqueIds = Array.from(new Set(ids.filter((id) => id.trim().length > 0)));
      if (uniqueIds.length === 0) return [];
      const rows = await db.select().from(characters).where(inArray(characters.id, uniqueIds));
      return rows.map(getCharacterSummaryFromRow);
    },

    async getByIds(ids: string[]) {
      const uniqueIds = Array.from(new Set(ids.filter((id) => id.trim().length > 0)));
      if (uniqueIds.length === 0) return [];
      const rows = await db.select().from(characters).where(inArray(characters.id, uniqueIds));
      const rowsById = new Map(rows.map((row) => [row.id, row]));
      return uniqueIds.flatMap((id) => {
        const row = rowsById.get(id);
        return row ? [row] : [];
      });
    },

    async getById(id: string, chatId?: string) {
      const rows = await db.select().from(characters).where(eq(characters.id, id));
      const row = rows[0];
      if (!row || !chatId) return row ?? null;
      const scope = await eligibleChat(chatId, "character", id);
      if (!scope) return row;
      try {
        const data = parseCharacterData(row.data);
        const projected = applyCharacterCardFieldAlternatives(data, scope);
        return projected === data ? row : { ...row, data: JSON.stringify(projected) };
      } catch (error) {
        if (takeRateLimitedSlot(`storage.card-field-alternatives:character:${id}`) !== null) {
          // JSON parse errors can quote private card text; log only fixed categories.
          logger.debug(
            {
              event: "storage.card-field-alternatives",
              kind: "character",
              entityId: id,
              errorCategory: error instanceof SyntaxError ? "invalid-json" : "projection-failed",
              outcome: "failed",
              suppressed: true,
            },
            "Could not project character card fields; using the stored row",
          );
        }
        return row;
      }
    },

    async listVersions(characterId: string) {
      const [rows, current] = await Promise.all([
        db
          .select()
          .from(characterCardVersions)
          .where(eq(characterCardVersions.characterId, characterId))
          .orderBy(desc(characterCardVersions.createdAt)),
        this.getById(characterId),
      ]);
      const saved = rows.map((row, index) => ({
        ...row,
        data: parseCharacterData(row.data),
        revision: rows.length - index,
        isCurrent: false,
      }));
      if (!current) return saved;
      const currentData = parseCharacterData(current.data);
      return [
        {
          id: `current:${characterId}`,
          characterId,
          data: currentData,
          comment: current.comment ?? "",
          avatarPath: current.avatarPath ?? null,
          version: currentData.character_version ?? "",
          source: "current",
          reason: "",
          createdAt: current.updatedAt,
          revision: saved.length + 1,
          isCurrent: true,
        },
        ...saved,
      ];
    },

    async getVersionById(characterId: string, versionId: string) {
      const rows = await db
        .select()
        .from(characterCardVersions)
        .where(and(eq(characterCardVersions.characterId, characterId), eq(characterCardVersions.id, versionId)));
      const row = rows[0];
      if (!row) return null;
      return {
        ...row,
        data: parseCharacterData(row.data),
      };
    },

    async createVersionSnapshot(
      characterId: string,
      options?: { source?: string; reason?: string; createdAt?: string | null },
    ) {
      const existing = await this.getById(characterId);
      if (!existing) return null;
      const id = await insertCharacterVersionSnapshot(db, existing, options);
      return this.getVersionById(characterId, id);
    },

    async create(
      data: CharacterData,
      avatarPath?: string,
      timestampOverrides?: TimestampOverrides | null,
      comment?: string | null,
    ): Promise<CharacterRow | null> {
      const create = async () => {
        const id = newId();
        const timestamp = resolveTimestamps(timestampOverrides);
        const normalizedData = normalizeCharacterData({
          ...data,
          character_version: data.character_version?.trim() || "1.0",
          extensions: { ...data.extensions, versioningEnabled: data.extensions?.versioningEnabled !== false },
        });
        await db.insert(characters).values({
          id,
          data: JSON.stringify(normalizedData),
          comment: comment ?? "",
          avatarPath: avatarPath ?? null,
          spriteFolderPath: null,
          createdAt: timestamp.createdAt,
          updatedAt: timestamp.updatedAt,
        });
        return this.getById(id);
      };
      return avatarPath ? withAvatarFileLifecycleLock(create) : create();
    },

    async update(
      id: string,
      data: CharacterDataUpdate,
      avatarPath?: string,
      options?: {
        updatedAt?: string | null;
        comment?: string | null;
        versionSource?: string | null;
        versionReason?: string | null;
        skipVersionSnapshot?: boolean;
        /**
         * A deliberate Save (the card editor's Save button): only then does an edit raise the card's public
         * version number. Autosaves, avatar uploads, agents, imports and syncs keep the number as it is.
         */
        bumpVersion?: boolean;
        mergeExtensions?: boolean;
        /** Internal recursion guard for avatar-reference lifecycle serialization. */
        _avatarLifecycleLocked?: boolean;
      },
    ): Promise<CharacterRow | null> {
      if (avatarPath !== undefined && !options?._avatarLifecycleLocked) {
        return withAvatarFileLifecycleLock(() =>
          this.update(id, data, avatarPath, { ...options, _avatarLifecycleLocked: true }),
        );
      }
      const existing = await this.getById(id);
      if (!existing) return null;
      const currentData = parseCharacterData(existing.data);
      let merged = mergeCharacterData(currentData, data, {
        mergeExtensions: options?.mergeExtensions,
      });
      const nextComment = options?.comment !== undefined ? (options.comment ?? "") : (existing.comment ?? "");
      const nextAvatarPath = avatarPath !== undefined ? avatarPath : existing.avatarPath;
      // Storage normalization alone is not an authored card revision.
      const versionedContentChanged =
        characterVersionedContentChanged(normalizeCharacterData(currentData), merged) ||
        nextComment !== (existing.comment ?? "") ||
        nextAvatarPath !== existing.avatarPath;
      const releaseContentChanged =
        characterReleaseContentChanged(normalizeCharacterData(currentData), merged) ||
        nextComment !== (existing.comment ?? "");
      const requestedVersionChanged =
        Object.hasOwn(data, "character_version") && merged.character_version !== currentData.character_version;
      const shouldSnapshot =
        !options?.skipVersionSnapshot &&
        characterVersioningEnabled(merged) &&
        (versionedContentChanged || requestedVersionChanged);
      if (shouldSnapshot) {
        await this.createVersionSnapshot(id, {
          source: options?.versionSource ?? "manual",
          reason: options?.versionReason ?? "",
          // Timestamp the snapshot with when the card being replaced was last
          // saved (its own edit time), not when this newer save happens, so a
          // restored version keeps its real date in history (#4040).
          createdAt: existing.updatedAt ?? options?.updatedAt ?? null,
        });
        if (options?.bumpVersion && releaseContentChanged && !requestedVersionChanged) {
          merged = { ...merged, character_version: bumpCardVersion(currentData.character_version) };
        }
      }
      const updatedAt = normalizeTimestampOverrides({
        createdAt: options?.updatedAt,
        updatedAt: options?.updatedAt,
      })?.updatedAt;
      await db
        .update(characters)
        .set({
          data: JSON.stringify(merged),
          ...(options?.comment !== undefined && { comment: nextComment }),
          ...(avatarPath !== undefined && { avatarPath }),
          updatedAt: updatedAt ?? now(),
        })
        .where(eq(characters.id, id));
      return this.getById(id);
    },

    /**
     * Set top-level keys of `data.extensions` on the character's update queue, with no card version. Each key's value
     * replaces the stored one whole (no nested merge); other keys stay. With
     * `onlyMissingKeys`, a key the card already has (null included) is left alone. Resolves null for an unknown id,
     * else the row and the keys actually written.
     */
    async updateExtensions(
      id: string,
      patch: Record<string, unknown>,
      options: { onlyMissingKeys?: boolean; versionSource?: string } = {},
    ): Promise<{ row: CharacterRow; changedKeys: string[] } | null> {
      return withCharacterUpdateQueue(id, async () => {
        const existing = await this.getById(id);
        if (!existing) return null;
        const current = parseCharacterData(existing.data).extensions;
        const currentExtensions: Record<string, unknown> =
          current && typeof current === "object" && !Array.isArray(current) ? (current as Record<string, unknown>) : {};
        const extensions = Object.fromEntries(
          Object.entries(patch).filter(
            ([key, value]) =>
              (!options.onlyMissingKeys || currentExtensions[key] === undefined) &&
              // An unchanged value is no edit: no save, no new updatedAt.
              JSON.stringify(value) !== JSON.stringify(currentExtensions[key]),
          ),
        );
        const changedKeys = Object.keys(extensions);
        if (changedKeys.length === 0) return { row: existing, changedKeys };
        const row = await this.update(
          id,
          { extensions: { ...currentExtensions, ...extensions } } as CharacterDataUpdate,
          undefined,
          {
            skipVersionSnapshot: true,
            mergeExtensions: false,
            versionSource: options.versionSource ?? "extensions",
          },
        );
        return row ? { row, changedKeys } : null;
      });
    },

    async updateAvatar(id: string, avatarPath: string | null) {
      return withAvatarFileLifecycleLock(() =>
        db.transaction(async (tx) => {
          const rows = await tx.select().from(characters).where(eq(characters.id, id));
          const existing = rows[0];
          if (!existing) return null;
          const currentData = normalizeCharacterData(parseCharacterData(existing.data));
          const versioningEnabled = characterVersioningEnabled(currentData);
          if (existing.avatarPath !== avatarPath && versioningEnabled) {
            await insertCharacterVersionSnapshot(tx, existing, {
              source: "manual",
              reason: avatarPath ? "Avatar update" : "Avatar removed",
            });
          }
          // A new avatar keeps the card's version number: only a deliberate Save raises it.
          await tx
            .update(characters)
            .set({
              avatarPath,
              updatedAt: now(),
            })
            .where(eq(characters.id, id));
          const updatedRows = await tx.select().from(characters).where(eq(characters.id, id));
          return updatedRows[0] ?? null;
        }),
      );
    },

    async restoreVersion(characterId: string, versionId: string) {
      const version = await this.getVersionById(characterId, versionId);
      if (!version) return null;
      // Snapshot the current card and overwrite it atomically, so restoring an
      // older version never permanently discards the newer one and can't leave
      // a half-applied state if interrupted (git-style history, #4040). The
      // snapshot is skipped when the current card already matches the target.
      const ok = await db.transaction(async (tx) => {
        const rows = await tx.select().from(characters).where(eq(characters.id, characterId));
        const existing = rows[0];
        if (!existing) return false;
        const currentData = normalizeCharacterData(parseCharacterData(existing.data));
        const restoredData = normalizeCharacterData(version.data);
        const alreadyMatches =
          !characterDataChanged(currentData, restoredData) &&
          (existing.comment ?? "") === (version.comment ?? "") &&
          (existing.avatarPath ?? null) === (version.avatarPath ?? null);
        if (!alreadyMatches) {
          await tx.insert(characterCardVersions).values({
            id: newId(),
            characterId,
            data: JSON.stringify(currentData),
            comment: existing.comment ?? "",
            avatarPath: existing.avatarPath ?? null,
            version: currentData.character_version ?? "",
            source: "restore",
            reason: "Saved before restoring an earlier version",
            createdAt: existing.updatedAt ?? now(),
          });
        }
        await tx
          .update(characters)
          .set({
            data: JSON.stringify(restoredData),
            comment: version.comment ?? "",
            avatarPath: version.avatarPath ?? null,
            updatedAt: now(),
          })
          .where(eq(characters.id, characterId));
        return true;
      });
      if (!ok) return null;
      return this.getById(characterId);
    },

    async deleteVersion(characterId: string, versionId: string) {
      const version = await this.getVersionById(characterId, versionId);
      if (!version) return false;
      await db
        .delete(characterCardVersions)
        .where(and(eq(characterCardVersions.characterId, characterId), eq(characterCardVersions.id, versionId)));
      return true;
    },

    async renameVersion(characterId: string, versionId: string, versionLabel: string) {
      const version = await this.getVersionById(characterId, versionId);
      if (!version) return null;
      const data = { ...version.data, character_version: versionLabel };
      await db
        .update(characterCardVersions)
        .set({ version: versionLabel, data: JSON.stringify(data) })
        .where(and(eq(characterCardVersions.characterId, characterId), eq(characterCardVersions.id, versionId)));
      return this.getVersionById(characterId, versionId);
    },

    async resetVersions(characterId: string) {
      const reset = await db.transaction(async (tx) => {
        const rows = await tx.select().from(characters).where(eq(characters.id, characterId));
        const existing = rows[0];
        if (!existing) return false;
        const data = normalizeCharacterData({
          ...parseCharacterData(existing.data),
          character_version: "1.0",
        });
        await tx.delete(characterCardVersions).where(eq(characterCardVersions.characterId, characterId));
        await tx
          .update(characters)
          .set({ data: JSON.stringify(data), updatedAt: now() })
          .where(eq(characters.id, characterId));
        return true;
      });
      if (!reset) return null;
      return this.getById(characterId);
    },

    async remove(id: string) {
      await db.transaction(async (tx) => {
        const affectedLorebookLinks = await tx
          .select()
          .from(lorebookCharacterLinks)
          .where(eq(lorebookCharacterLinks.characterId, id));
        const legacyLorebooks = await tx.select().from(lorebooks).where(eq(lorebooks.characterId, id));
        await tx.delete(lorebookCharacterLinks).where(eq(lorebookCharacterLinks.characterId, id));
        const affectedLorebookIds = new Set([
          ...affectedLorebookLinks.map((link) => link.lorebookId),
          ...legacyLorebooks.map((lorebook) => lorebook.id),
        ]);
        for (const lorebookId of affectedLorebookIds) {
          const remainingLinks = await tx
            .select()
            .from(lorebookCharacterLinks)
            .where(eq(lorebookCharacterLinks.lorebookId, lorebookId))
            .orderBy(asc(lorebookCharacterLinks.createdAt));
          const lorebookRows = await tx.select().from(lorebooks).where(eq(lorebooks.id, lorebookId));
          const lorebook = lorebookRows[0];
          const becameUnowned =
            remainingLinks.length === 0 && !lorebook?.personaId && !lorebook?.chatId && lorebook?.isGlobal !== "true";
          await tx
            .update(lorebooks)
            .set({
              characterId: remainingLinks[0]?.characterId ?? null,
              ...(becameUnowned ? { enabled: "false", hiddenFromLibrary: "false" } : {}),
              updatedAt: now(),
            })
            .where(eq(lorebooks.id, lorebookId));
        }
        await tx.delete(characters).where(eq(characters.id, id));
        // Regex scripts scoped to this character go with it (her call, Nov 30: an imported card's scripts were
        // left behind and a re-import doubled them). A script shared with other characters only drops this one;
        // an empty list would make it apply to every chat.
        for (const script of await tx.select().from(regexScripts)) {
          let targets: unknown;
          try {
            targets = JSON.parse(script.targetCharacterIds);
          } catch {
            continue;
          }
          if (!Array.isArray(targets) || !targets.includes(id)) continue;
          const rest = targets.filter((target) => target !== id);
          if (rest.length === 0) await tx.delete(regexScripts).where(eq(regexScripts.id, script.id));
          else
            await tx
              .update(regexScripts)
              .set({ targetCharacterIds: JSON.stringify(rest), updatedAt: now() })
              .where(eq(regexScripts.id, script.id));
        }
        // Every chat, not only Game: otherwise a deleted card's id stays in a Roleplay or
        // Conversation chat's member list and Chat Settings counts it (#6084). The Game
        // party/setup branches below are no-ops for the other modes.
        const memberChats = await tx.select().from(chats);
        for (const chat of memberChats) {
          let memberIds: unknown;
          let metadata: Record<string, unknown>;
          try {
            memberIds = JSON.parse(chat.characterIds);
            metadata = JSON.parse(chat.metadata);
          } catch {
            continue;
          }
          if (!Array.isArray(memberIds) || !metadata || typeof metadata !== "object" || Array.isArray(metadata))
            continue;
          const config = metadata.gameSetupConfig;
          const setup =
            config && typeof config === "object" && !Array.isArray(config)
              ? (config as Record<string, unknown>)
              : undefined;
          const partyIds = Array.isArray(metadata.gamePartyCharacterIds) ? metadata.gamePartyCharacterIds : [];
          const setupPartyIds = Array.isArray(setup?.partyCharacterIds) ? setup.partyCharacterIds : [];
          if (
            !memberIds.includes(id) &&
            !partyIds.includes(id) &&
            !setupPartyIds.includes(id) &&
            setup?.gmCharacterId !== id
          )
            continue;
          if (partyIds.includes(id)) metadata.gamePartyCharacterIds = partyIds.filter((memberId) => memberId !== id);
          if (setup && setupPartyIds.includes(id))
            setup.partyCharacterIds = setupPartyIds.filter((memberId) => memberId !== id);
          if (setup?.gmCharacterId === id) setup.gmCharacterId = null;
          await tx
            .update(chats)
            .set({
              characterIds: JSON.stringify(memberIds.filter((memberId) => memberId !== id)),
              metadata: JSON.stringify(metadata),
              updatedAt: now(),
            })
            .where(eq(chats.id, chat.id));
        }
        const groups = await tx.select().from(characterGroups);
        for (const group of groups) {
          let memberIds: string[];
          try {
            memberIds = typeof group.characterIds === "string" ? (JSON.parse(group.characterIds) as string[]) : [];
          } catch {
            continue;
          }
          if (!Array.isArray(memberIds) || !memberIds.includes(id)) continue;
          await tx
            .update(characterGroups)
            .set({
              characterIds: JSON.stringify(memberIds.filter((characterId) => characterId !== id)),
              updatedAt: now(),
            })
            .where(eq(characterGroups.id, group.id));
        }
      });
    },

    async duplicateCharacter(id: string) {
      return withAvatarFileLifecycleLock(async () => {
        const source = await this.getById(id);
        if (!source) return null;
        const newCharId = newId();
        const timestamp = now();
        const sourceData = JSON.parse(source.data) as Record<string, unknown>;
        const sourceName = typeof sourceData.name === "string" ? sourceData.name.trim() : "";
        sourceData.name = `${sourceName || "Character"} (Copy)`;
        const sourceExtensions =
          sourceData.extensions && typeof sourceData.extensions === "object" && !Array.isArray(sourceData.extensions)
            ? { ...(sourceData.extensions as Record<string, unknown>) }
            : {};
        sourceExtensions.cardFieldAlternatives = unassignCardFieldAlternatives(sourceExtensions.cardFieldAlternatives);
        delete sourceExtensions.characterSheetImageId;
        sourceExtensions.useCharacterSheetAsReference = false;
        sourceData.extensions = sourceExtensions;
        await db.insert(characters).values({
          id: newCharId,
          data: JSON.stringify(sourceData),
          comment: source.comment ?? "",
          avatarPath: source.avatarPath,
          spriteFolderPath: source.spriteFolderPath,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        return this.getById(newCharId);
      });
    },

    // ── Personas ──

    async listPersonas(chatId?: string) {
      const rows = await selectPersonaRows(db);
      if (!chatId) return rows;
      const [chat] = await db.select().from(chats).where(eq(chats.id, chatId));
      if (!chat) return rows;
      return rows.map((row) =>
        cardEntityBelongsToChat(chat, "persona", row.id) ? applyPersonaCardFieldAlternatives(row, chatId) : row,
      );
    },

    async listPersonasPage(options: PersonaListPageOptions) {
      // `name` and the other searched fields live inside `data`, so search and sort run on the flat view.
      const matching = (await selectPersonaRows(db)).filter((row) => personaMatchesSearch(row, options.search));
      // Estimate each row once, not on every comparison.
      const tokenEstimates = isTokenSort(options.sort)
        ? new Map(matching.map((row) => [row.id, estimatePersonaTokens(row)]))
        : undefined;
      const rows = matching.sort(comparePersonaRows(options.sort, tokenEstimates));
      return toPaginatedList(
        rows.slice(options.offset, options.offset + options.limit + 1),
        options.limit,
        options.offset,
      );
    },

    async getPersona(id: string, chatId?: string) {
      const row = await selectPersonaRow(db, id);
      return row ? applyPersonaCardFieldAlternatives(row, await eligibleChat(chatId, "persona", id)) : null;
    },

    async listPersonaVersions(personaId: string) {
      const [rows, current] = await Promise.all([
        db
          .select()
          .from(personaCardVersions)
          .where(eq(personaCardVersions.personaId, personaId))
          .orderBy(desc(personaCardVersions.createdAt)),
        this.getPersona(personaId),
      ]);
      const saved = rows.map((row, index) => ({
        ...row,
        data: parsePersonaSnapshot(row.data),
        revision: rows.length - index,
        isCurrent: false,
      }));
      if (!current) return saved;
      const currentData = buildPersonaSnapshot(current);
      return [
        {
          id: `current:${personaId}`,
          personaId,
          data: currentData,
          comment: current.comment ?? "",
          avatarPath: current.avatarPath ?? null,
          version: currentData.personaVersion ?? "",
          source: "current",
          reason: "",
          createdAt: current.updatedAt,
          revision: saved.length + 1,
          isCurrent: true,
        },
        ...saved,
      ];
    },

    async getPersonaVersionById(personaId: string, versionId: string) {
      const rows = await db
        .select()
        .from(personaCardVersions)
        .where(and(eq(personaCardVersions.personaId, personaId), eq(personaCardVersions.id, versionId)));
      const row = rows[0];
      if (!row) return null;
      return {
        ...row,
        data: parsePersonaSnapshot(row.data),
      };
    },

    async createPersonaVersionSnapshot(
      personaId: string,
      options?: { source?: string; reason?: string; createdAt?: string | null },
    ) {
      const existing = await this.getPersona(personaId);
      if (!existing) return null;
      const id = await insertPersonaVersionSnapshot(db, existing, options);
      return this.getPersonaVersionById(personaId, id);
    },

    async createPersona(
      name: PersonaStorageWriteFields["name"],
      description: PersonaStorageWriteFields["description"],
      avatarPath?: string,
      extra?: Partial<Omit<PersonaStorageWriteFields, "name" | "description">>,
      timestampOverrides?: TimestampOverrides | null,
      _avatarLifecycleLocked = false,
    ): Promise<PersonaStorageRow | null> {
      if (avatarPath && !_avatarLifecycleLocked) {
        return withAvatarFileLifecycleLock(() =>
          this.createPersona(name, description, avatarPath, extra, timestampOverrides, true),
        );
      }
      const id = newId();
      const timestamp = resolveTimestamps(timestampOverrides);
      const row: PersonaStorageRow = {
        id,
        name,
        comment: extra?.comment ?? "",
        creator: extra?.creator ?? "",
        personaVersion: extra?.personaVersion?.trim() ? extra.personaVersion : "1.0",
        versioningEnabled: extra?.versioningEnabled === "false" ? "false" : "true",
        creatorNotes: extra?.creatorNotes ?? "",
        phoneticName: extra?.phoneticName ?? "",
        description,
        cardFieldAlternatives: extra?.cardFieldAlternatives ?? "[]",
        summary: extra?.summary ?? "",
        mes_example: extra?.mes_example ?? "",
        personality: extra?.personality ?? "",
        scenario: extra?.scenario ?? "",
        backstory: extra?.backstory ?? "",
        appearance: extra?.appearance ?? "",
        publicFace: extra?.publicFace ?? "",
        imageAppearanceEnabled: extra?.imageAppearanceEnabled ?? "false",
        imageAppearance: extra?.imageAppearance ?? "",
        imageNegativeTags: extra?.imageNegativeTags ?? "",
        avatarPath: avatarPath ?? null,
        characterSheetImageId: extra?.characterSheetImageId ?? null,
        useCharacterSheetAsReference: extra?.useCharacterSheetAsReference ?? "false",
        avatarCrop: extra?.avatarCrop ?? "",
        isActive: "false",
        nameColor: extra?.nameColor ?? "",
        dialogueColor: extra?.dialogueColor ?? "",
        boxColor: extra?.boxColor ?? "",
        trackerCardColors: extra?.trackerCardColors ?? '{"mode":"chat"}',
        personaStats: extra?.personaStats ?? "",
        tags: extra?.tags ?? "[]",
        savedStatusOptions: extra?.savedStatusOptions ?? "[]",
        nameAliases: extra?.nameAliases ?? "[]",
        convoDisplayName: extra?.convoDisplayName ?? "",
        aboutMe: extra?.aboutMe ?? "",
        convoBehavior: extra?.convoBehavior ?? "",
        embedding: null,
        createdAt: timestamp.createdAt,
        updatedAt: timestamp.updatedAt,
      };
      await db.insert(personas).values(storedPersonaFromRow(row));
      return this.getPersona(id);
    },

    async removePersona(id: string) {
      await db.transaction(async (tx) => {
        await tx.delete(personas).where(eq(personas.id, id));
        const groups = await tx.select().from(personaGroups);
        for (const group of groups) {
          let memberIds: string[];
          try {
            memberIds = JSON.parse(group.personaIds) as string[];
          } catch {
            continue;
          }
          if (!Array.isArray(memberIds) || !memberIds.includes(id)) continue;
          await tx
            .update(personaGroups)
            .set({ personaIds: JSON.stringify(memberIds.filter((personaId) => personaId !== id)), updatedAt: now() })
            .where(eq(personaGroups.id, group.id));
        }
      });
    },

    async duplicatePersona(id: string) {
      return withAvatarFileLifecycleLock(async () => {
        const source = await this.getPersona(id);
        if (!source) return null;
        const newPId = newId();
        const timestamp = now();
        const row: PersonaStorageRow = {
          id: newPId,
          name: `${source.name || "Persona"} (Copy)`,
          comment: source.comment ?? "",
          creator: source.creator ?? "",
          personaVersion: source.personaVersion?.trim() ? source.personaVersion : "1.0",
          versioningEnabled: source.versioningEnabled === "false" ? "false" : "true",
          creatorNotes: source.creatorNotes ?? "",
          phoneticName: source.phoneticName ?? "",
          cardFieldAlternatives: JSON.stringify(unassignCardFieldAlternatives(source.cardFieldAlternatives)),
          summary: source.summary ?? "",
          mes_example: source.mes_example ?? "",
          description: source.description ?? "",
          personality: source.personality ?? "",
          scenario: source.scenario ?? "",
          backstory: source.backstory ?? "",
          appearance: source.appearance ?? "",
          publicFace: source.publicFace ?? "",
          imageAppearanceEnabled: source.imageAppearanceEnabled ?? "false",
          imageAppearance: source.imageAppearance ?? "",
          imageNegativeTags: source.imageNegativeTags ?? "",
          avatarPath: source.avatarPath,
          characterSheetImageId: null,
          useCharacterSheetAsReference: "false",
          avatarCrop: source.avatarCrop ?? "",
          isActive: "false",
          nameColor: source.nameColor ?? "",
          dialogueColor: source.dialogueColor ?? "",
          boxColor: source.boxColor ?? "",
          trackerCardColors: source.trackerCardColors ?? '{"mode":"chat"}',
          personaStats: source.personaStats ?? "",
          tags: source.tags ?? "[]",
          savedStatusOptions: source.savedStatusOptions ?? "[]",
          nameAliases: source.nameAliases ?? "[]",
          convoDisplayName: source.convoDisplayName ?? "",
          aboutMe: source.aboutMe ?? "",
          convoBehavior: source.convoBehavior ?? "",
          embedding: null,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        await db.insert(personas).values(storedPersonaFromRow(row));
        return this.getPersona(newPId);
      });
    },

    async updatePersona(
      id: string,
      updates: Partial<PersonaStorageWriteFields> & { avatarPath?: PersonaStorageRow["avatarPath"] },
      options?: {
        versionSource?: string | null;
        versionReason?: string | null;
        skipVersionSnapshot?: boolean;
        /** A deliberate Save: only then does an edit raise the persona's version number (see `update`). */
        bumpVersion?: boolean;
        /** Internal recursion guard for avatar-reference lifecycle serialization. */
        _avatarLifecycleLocked?: boolean;
      },
    ): Promise<PersonaStorageRow | null> {
      if (updates.avatarPath !== undefined && !options?._avatarLifecycleLocked) {
        return withAvatarFileLifecycleLock(() =>
          this.updatePersona(id, updates, { ...options, _avatarLifecycleLocked: true }),
        );
      }
      const sets: Record<string, unknown> = { updatedAt: now() };
      if (updates.name !== undefined) sets.name = updates.name;
      if (updates.comment !== undefined) sets.comment = updates.comment;
      if (updates.creator !== undefined) sets.creator = updates.creator;
      if (updates.personaVersion !== undefined) sets.personaVersion = updates.personaVersion;
      if (updates.versioningEnabled !== undefined) sets.versioningEnabled = updates.versioningEnabled;
      if (updates.creatorNotes !== undefined) sets.creatorNotes = updates.creatorNotes;
      if (updates.phoneticName !== undefined) sets.phoneticName = updates.phoneticName;
      if (updates.cardFieldAlternatives !== undefined) sets.cardFieldAlternatives = updates.cardFieldAlternatives;
      if (updates.summary !== undefined) sets.summary = updates.summary;
      if (updates.mes_example !== undefined) sets.mes_example = updates.mes_example;
      if (updates.description !== undefined) sets.description = updates.description;
      if (updates.personality !== undefined) sets.personality = updates.personality;
      if (updates.scenario !== undefined) sets.scenario = updates.scenario;
      if (updates.backstory !== undefined) sets.backstory = updates.backstory;
      if (updates.appearance !== undefined) sets.appearance = updates.appearance;
      if (updates.publicFace !== undefined) sets.publicFace = updates.publicFace;
      if (updates.imageAppearanceEnabled !== undefined) sets.imageAppearanceEnabled = updates.imageAppearanceEnabled;
      if (updates.imageAppearance !== undefined) sets.imageAppearance = updates.imageAppearance;
      if (updates.imageNegativeTags !== undefined) sets.imageNegativeTags = updates.imageNegativeTags;
      if (updates.avatarPath !== undefined) sets.avatarPath = updates.avatarPath;
      if (updates.characterSheetImageId !== undefined) sets.characterSheetImageId = updates.characterSheetImageId;
      if (updates.useCharacterSheetAsReference !== undefined) {
        sets.useCharacterSheetAsReference = updates.useCharacterSheetAsReference;
      }
      if (updates.avatarCrop !== undefined) sets.avatarCrop = updates.avatarCrop;
      if (updates.nameColor !== undefined) sets.nameColor = updates.nameColor;
      if (updates.dialogueColor !== undefined) sets.dialogueColor = updates.dialogueColor;
      if (updates.boxColor !== undefined) sets.boxColor = updates.boxColor;
      if (updates.trackerCardColors !== undefined) sets.trackerCardColors = updates.trackerCardColors;
      if (updates.personaStats !== undefined) sets.personaStats = updates.personaStats;
      if (updates.tags !== undefined) sets.tags = updates.tags;
      if (updates.savedStatusOptions !== undefined) sets.savedStatusOptions = updates.savedStatusOptions;
      if (updates.nameAliases !== undefined) sets.nameAliases = updates.nameAliases;
      if (updates.convoDisplayName !== undefined) sets.convoDisplayName = updates.convoDisplayName;
      if (updates.aboutMe !== undefined) sets.aboutMe = updates.aboutMe;
      if (updates.convoBehavior !== undefined) sets.convoBehavior = updates.convoBehavior;
      const persistUpdate = async (database: DB) => {
        const current = await selectPersonaRow(database, id);
        if (!current) return null;
        const currentData = buildPersonaSnapshot(current);
        const nextData = mergePersonaSnapshot(currentData, {
          ...(updates.name !== undefined && { name: updates.name }),
          ...(updates.creator !== undefined && { creator: updates.creator }),
          ...(updates.personaVersion !== undefined && { personaVersion: updates.personaVersion }),
          ...(updates.versioningEnabled !== undefined && { versioningEnabled: updates.versioningEnabled }),
          ...(updates.creatorNotes !== undefined && { creatorNotes: updates.creatorNotes }),
          ...(updates.phoneticName !== undefined && { phoneticName: updates.phoneticName }),
          ...(updates.cardFieldAlternatives !== undefined && { cardFieldAlternatives: updates.cardFieldAlternatives }),
          ...(updates.summary !== undefined && { summary: updates.summary }),
          ...(updates.mes_example !== undefined && { mes_example: updates.mes_example }),
          ...(updates.description !== undefined && { description: updates.description }),
          ...(updates.personality !== undefined && { personality: updates.personality }),
          ...(updates.scenario !== undefined && { scenario: updates.scenario }),
          ...(updates.backstory !== undefined && { backstory: updates.backstory }),
          ...(updates.appearance !== undefined && { appearance: updates.appearance }),
          ...(updates.publicFace !== undefined && { publicFace: updates.publicFace }),
          ...(updates.imageAppearanceEnabled !== undefined && {
            imageAppearanceEnabled: updates.imageAppearanceEnabled,
          }),
          ...(updates.imageAppearance !== undefined && { imageAppearance: updates.imageAppearance }),
          ...(updates.imageNegativeTags !== undefined && { imageNegativeTags: updates.imageNegativeTags }),
          ...(updates.characterSheetImageId !== undefined && {
            characterSheetImageId: updates.characterSheetImageId ?? "",
          }),
          ...(updates.useCharacterSheetAsReference !== undefined && {
            useCharacterSheetAsReference: updates.useCharacterSheetAsReference,
          }),
          ...(updates.avatarCrop !== undefined && { avatarCrop: updates.avatarCrop }),
          ...(updates.nameColor !== undefined && { nameColor: updates.nameColor }),
          ...(updates.dialogueColor !== undefined && { dialogueColor: updates.dialogueColor }),
          ...(updates.boxColor !== undefined && { boxColor: updates.boxColor }),
          ...(updates.trackerCardColors !== undefined && { trackerCardColors: updates.trackerCardColors }),
          ...(updates.personaStats !== undefined && { personaStats: updates.personaStats }),
          ...(updates.tags !== undefined && { tags: updates.tags }),
          ...(updates.savedStatusOptions !== undefined && { savedStatusOptions: updates.savedStatusOptions }),
          ...(updates.nameAliases !== undefined && { nameAliases: updates.nameAliases }),
          ...(updates.convoDisplayName !== undefined && { convoDisplayName: updates.convoDisplayName }),
          ...(updates.aboutMe !== undefined && { aboutMe: updates.aboutMe }),
          ...(updates.convoBehavior !== undefined && { convoBehavior: updates.convoBehavior }),
        });
        const nextComment = updates.comment !== undefined ? updates.comment : (current.comment ?? "");
        const nextAvatarPath = updates.avatarPath !== undefined ? updates.avatarPath : current.avatarPath;
        const versionedContentChanged =
          personaVersionedContentChanged(currentData, nextData) ||
          nextComment !== (current.comment ?? "") ||
          nextAvatarPath !== current.avatarPath;
        const releaseContentChanged =
          personaReleaseContentChanged(currentData, nextData) || nextComment !== (current.comment ?? "");
        const requestedVersionChanged =
          updates.personaVersion !== undefined && nextData.personaVersion !== currentData.personaVersion;
        const shouldSnapshot =
          !options?.skipVersionSnapshot &&
          nextData.versioningEnabled !== "false" &&
          (versionedContentChanged || requestedVersionChanged);
        if (shouldSnapshot) {
          await insertPersonaVersionSnapshot(database, current, {
            source: options?.versionSource ?? "manual",
            reason: options?.versionReason ?? "",
            // Keep the replaced card's own edit time in history (#4040).
            createdAt: current.updatedAt ?? null,
          });
          if (options?.bumpVersion && releaseContentChanged && !requestedVersionChanged) {
            sets.personaVersion = bumpCardVersion(currentData.personaVersion);
          }
        }
        await writePersonaRow(database, { ...current, ...sets } as PersonaStorageRow);
        return selectPersonaRow(database, id);
      };
      // The whole card is rewritten from the row read above, so every update runs in a transaction:
      // two concurrent saves of different fields must not drop each other's change.
      return db.transaction(persistUpdate);
    },

    async restorePersonaVersion(personaId: string, versionId: string) {
      const version = await this.getPersonaVersionById(personaId, versionId);
      if (!version) return null;
      const data = normalizePersonaSnapshot(version.data);
      // Snapshot the current persona and overwrite it atomically, so restoring
      // an older version never discards the newer one and can't leave a
      // half-applied state (#4040). Skip the snapshot when they already match.
      const ok = await db.transaction(async (tx) => {
        const existing = await selectPersonaRow(tx, personaId);
        if (!existing) return false;
        const currentSnapshot = buildPersonaSnapshot(existing);
        const alreadyMatches =
          !personaSnapshotChanged(currentSnapshot, data) &&
          (existing.comment ?? "") === (version.comment ?? "") &&
          (existing.avatarPath ?? null) === (version.avatarPath ?? null);
        if (!alreadyMatches) {
          await tx.insert(personaCardVersions).values({
            id: newId(),
            personaId,
            data: JSON.stringify(currentSnapshot),
            comment: existing.comment ?? "",
            avatarPath: existing.avatarPath ?? null,
            version: currentSnapshot.personaVersion ?? "",
            source: "restore",
            reason: "Saved before restoring an earlier version",
            createdAt: existing.updatedAt ?? now(),
          });
        }
        await writePersonaRow(tx, {
          ...existing,
          name: data.name,
          comment: version.comment ?? "",
          creator: data.creator,
          personaVersion: data.personaVersion,
          versioningEnabled: data.versioningEnabled,
          creatorNotes: data.creatorNotes,
          phoneticName: data.phoneticName ?? "",
          cardFieldAlternatives: data.cardFieldAlternatives ?? "[]",
          summary: data.summary ?? "",
          mes_example: data.mes_example ?? "",
          description: data.description,
          personality: data.personality,
          scenario: data.scenario,
          backstory: data.backstory,
          appearance: data.appearance,
          publicFace: data.publicFace ?? "",
          imageAppearanceEnabled: data.imageAppearanceEnabled ?? "false",
          imageAppearance: data.imageAppearance ?? "",
          imageNegativeTags: data.imageNegativeTags ?? "",
          avatarPath: version.avatarPath ?? null,
          characterSheetImageId: data.characterSheetImageId || null,
          useCharacterSheetAsReference: data.useCharacterSheetAsReference,
          avatarCrop: data.avatarCrop,
          nameColor: data.nameColor,
          dialogueColor: data.dialogueColor,
          boxColor: data.boxColor,
          trackerCardColors: data.trackerCardColors,
          personaStats: data.personaStats,
          tags: data.tags,
          savedStatusOptions: data.savedStatusOptions,
          nameAliases: data.nameAliases ?? "[]",
          convoDisplayName: data.convoDisplayName,
          aboutMe: data.aboutMe,
          convoBehavior: data.convoBehavior,
          updatedAt: now(),
        });
        return true;
      });
      if (!ok) return null;
      return this.getPersona(personaId);
    },

    async deletePersonaVersion(personaId: string, versionId: string) {
      const version = await this.getPersonaVersionById(personaId, versionId);
      if (!version) return false;
      await db
        .delete(personaCardVersions)
        .where(and(eq(personaCardVersions.personaId, personaId), eq(personaCardVersions.id, versionId)));
      return true;
    },

    async renamePersonaVersion(personaId: string, versionId: string, versionLabel: string) {
      const version = await this.getPersonaVersionById(personaId, versionId);
      if (!version) return null;
      const data = { ...version.data, personaVersion: versionLabel };
      await db
        .update(personaCardVersions)
        .set({ version: versionLabel, data: JSON.stringify(data) })
        .where(and(eq(personaCardVersions.personaId, personaId), eq(personaCardVersions.id, versionId)));
      return this.getPersonaVersionById(personaId, versionId);
    },

    async resetPersonaVersions(personaId: string) {
      const reset = await db.transaction(async (tx) => {
        const existing = await selectPersonaRow(tx, personaId);
        if (!existing) return false;
        await tx.delete(personaCardVersions).where(eq(personaCardVersions.personaId, personaId));
        await writePersonaRow(tx, { ...existing, personaVersion: "1.0", updatedAt: now() });
        return true;
      });
      if (!reset) return null;
      return this.getPersona(personaId);
    },

    // ── Character Groups ──

    async listGroups() {
      return db.select().from(characterGroups).orderBy(desc(characterGroups.updatedAt));
    },

    async getGroupById(id: string) {
      const rows = await db.select().from(characterGroups).where(eq(characterGroups.id, id));
      return rows[0] ?? null;
    },

    async createGroup(name: string, description: string, characterIds: string[] = []) {
      const id = newId();
      const timestamp = now();
      await db.insert(characterGroups).values({
        id,
        name,
        description,
        characterIds: JSON.stringify(characterIds),
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      return this.getGroupById(id);
    },

    async updateGroup(
      id: string,
      updates: {
        name?: string;
        description?: string;
        characterIds?: string[];
        avatarPath?: string | null;
        color?: string | null;
        cover?: string | null;
      },
    ) {
      const update = async () => {
        const existing = await this.getGroupById(id);
        if (!existing) return null;
        await db
          .update(characterGroups)
          .set({
            ...(updates.name !== undefined && { name: updates.name }),
            ...(updates.description !== undefined && { description: updates.description }),
            ...(updates.characterIds !== undefined && { characterIds: JSON.stringify(updates.characterIds) }),
            ...(updates.avatarPath !== undefined && { avatarPath: updates.avatarPath }),
            ...(updates.color !== undefined && { color: updates.color }),
            ...(updates.cover !== undefined && { cover: updates.cover }),
            updatedAt: now(),
          })
          .where(eq(characterGroups.id, id));
        return this.getGroupById(id);
      };
      return updates.avatarPath !== undefined ? withAvatarFileLifecycleLock(update) : update();
    },

    async removeGroup(id: string) {
      await db.delete(characterGroups).where(eq(characterGroups.id, id));
    },

    // ── Persona Groups ──

    async listPersonaGroups() {
      return db.select().from(personaGroups).orderBy(desc(personaGroups.updatedAt));
    },

    async getPersonaGroupById(id: string) {
      const rows = await db.select().from(personaGroups).where(eq(personaGroups.id, id));
      return rows[0] ?? null;
    },

    async createPersonaGroup(name: string, description: string, personaIds: string[] = []) {
      const id = newId();
      const timestamp = now();
      await db.insert(personaGroups).values({
        id,
        name,
        description,
        personaIds: JSON.stringify(personaIds),
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      return this.getPersonaGroupById(id);
    },

    async updatePersonaGroup(
      id: string,
      updates: {
        name?: string;
        description?: string;
        personaIds?: string[];
        color?: string | null;
        cover?: string | null;
      },
    ) {
      const existing = await this.getPersonaGroupById(id);
      if (!existing) return null;
      await db
        .update(personaGroups)
        .set({
          ...(updates.name !== undefined && { name: updates.name }),
          ...(updates.description !== undefined && { description: updates.description }),
          ...(updates.personaIds !== undefined && { personaIds: JSON.stringify(updates.personaIds) }),
          ...(updates.color !== undefined && { color: updates.color }),
          ...(updates.cover !== undefined && { cover: updates.cover }),
          updatedAt: now(),
        })
        .where(eq(personaGroups.id, id));
      return this.getPersonaGroupById(id);
    },

    async removePersonaGroup(id: string) {
      await db.delete(personaGroups).where(eq(personaGroups.id, id));
    },
  };
}
