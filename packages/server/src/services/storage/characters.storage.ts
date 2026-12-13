// Storage: Characters, Personas & Groups
//
// Both card libraries live in `characters` (`library: "character" | "persona"`), with their saved
// versions in `character_card_versions` and their groups in `character_groups` (#10015). The persona
// methods below are the persona library's view of those tables: library-scoped, and shaped as the
// persona API always answered (flat version snapshots, `personaIds` groups, `isActive: "false"`).
// ──────────────────────────────────────────────
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  jsonStringArrayContainsAll,
  like,
  lt,
  ne,
  or,
} from "../../db/file-query.js";
import {
  completePersonaRow,
  personaRowFromStored,
  storedCardBase,
  storedPersonaFromRow,
  type PersonaStorageRow,
  type StoredPersonaRow,
} from "../personas/persona-card-storage.js";
import { cardFromPersonaSnapshot } from "../../db/persona-library-migration.js";
import type { DB } from "../../db/connection.js";
import type { PersonaFlatWriteFields } from "@marinara-engine/shared";
import {
  characters,
  chats,
  characterCardVersions,
  characterGroups,
  lorebooks,
  lorebookCharacterLinks,
  regexScripts,
  lorebookPersonaLinks,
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
  bumpCardVersion,
  normalizeCardFieldAlternatives,
  applyCardWardrobe,
  readChatWardrobePick,
  cardEntityBelongsToChat,
  unassignCardFieldAlternatives,
  withoutScheduleRunState,
  referencedBakedGreetingImages,
  characterBookSchema,
  characterExtensionsSchema,
  cardFromPersona,
  parseCardData,
  personaFromCard,
  type AuthoredPersona,
  type CardLibrary,
  type CharacterData,
  type PersonaCardSnapshot,
  type UpdateCharacterInput,
} from "@marinara-engine/shared";
import { normalizeTimestampOverrides, type TimestampOverrides } from "../import/import-timestamps.js";
import { toPaginatedList } from "../../utils/list-pagination.js";
import { withAvatarFileLifecycleLock } from "../image/avatar-file-lifecycle.js";
import { withCardLock } from "./card-library-folders.js";
import { moveCardFolders } from "../../platform/card-folder-moves.js";
import { assertFolderNesting, parentAfterRemoval } from "./folder-nesting.js";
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
    conversationScheduleLinks: _scheduleLinks,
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

function personaVersionedContent(data: PersonaCardSnapshot) {
  const { personaVersion: _version, versioningEnabled: _versioningEnabled, ...content } = data;
  return content;
}

function personaVersionedContentChanged(current: PersonaCardSnapshot, next: PersonaCardSnapshot) {
  return JSON.stringify(personaVersionedContent(current)) !== JSON.stringify(personaVersionedContent(next));
}

export { bumpCardVersion };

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

/**
 * Extension keys whose value is one whole setting, for either library: a write replaces it instead of merging into
 * it, so a key dropped from it (a ruleset sheet, a tracker paint field, a status bar) is really gone. `null` clears.
 */
export const WHOLE_VALUE_CARD_EXTENSIONS = [
  "trackerCardColors",
  "personaStats",
  "rpgStats",
  "rulesetSheets",
  "classic",
  "combatIcon",
  "avatarCrop",
  "conversationSchedule",
] as const;

/** A saved version whose stored JSON can't be read (the format-12 migration kept such rows as they were). */
export class UnreadableCardVersionError extends Error {
  readonly statusCode = 409;
  constructor() {
    super("This saved version can't be read, so it can't be restored.");
    this.name = "UnreadableCardVersionError";
  }
}

/**
 * A saved version's card, or null when its stored JSON is not a readable card: an object with a string name (restore
 * trims it). Other fields may be missing, as in older snapshots.
 */
function readableVersionCard(text: string): CharacterData | null {
  try {
    const parsed = JSON.parse(text) as unknown;
    return isRecord(parsed) && typeof parsed.name === "string" ? parseCardData(parsed) : null;
  } catch {
    return null;
  }
}

/**
 * A stored version's text with a new label, the rest kept as stored (no read-time defaults), or undefined when the
 * text is not a JSON object: an unreadable version keeps its text, and only its label changes.
 */
function relabelledVersionText(text: string | undefined, versionLabel: string): string | undefined {
  try {
    const parsed = JSON.parse(text ?? "") as unknown;
    return isRecord(parsed) ? JSON.stringify({ ...parsed, character_version: versionLabel }) : undefined;
  } catch {
    return undefined;
  }
}

/** A blank version label counts as "1.0", as a persona's always did. */
export function cardVersionLabel(version: unknown): string {
  return typeof version === "string" && version.trim() ? version.trim() : "1.0";
}
const defaultCharacterExtensions = characterExtensionsSchema.parse({});
const defaultCharacterBook = characterBookSchema.parse({});

function mergeCharacterData(
  current: CharacterData,
  data: CharacterDataUpdate,
  options?: { mergeExtensions?: boolean },
): CharacterData {
  const merged = { ...current, ...data } as CharacterData;
  if ((options?.mergeExtensions ?? true) !== false && isRecord(data.extensions)) {
    const patch = data.extensions as Record<string, unknown>;
    const extensions = mergeNestedRecord(
      isRecord(current.extensions) ? current.extensions : defaultCharacterExtensions,
      patch,
    );
    for (const key of WHOLE_VALUE_CARD_EXTENSIONS) {
      if (!Object.hasOwn(patch, key)) continue;
      if (patch[key] === null) delete extensions[key];
      else extensions[key] = patch[key];
    }
    // Conversation behavior merges sparsely (the update schema allows a partial one); null clears it.
    if (patch.convoBehavior === null) delete extensions.convoBehavior;
    merged.extensions = extensions as CharacterData["extensions"];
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
export type PersonaStorageWriteFields = PersonaFlatWriteFields;
/** Lists and name lookups default to the character library; by-id reads never filter. */
const DEFAULT_LIBRARY: CardLibrary = "character";
type CharacterListPageOptions = {
  /** Which library to list; defaults to "character". */
  library?: CardLibrary;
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

/** A stored persona: record metadata plus its authored card, parsed. */
export type PersonaCardRow = Omit<StoredPersonaRow, "data"> & { data: CharacterData };

/**
 * What a persona create or update writes. `data` merges a card patch into the card the way a
 * character update does (records merge per key, `undefined` removes one). `persona` replaces
 * decoded persona fields one by one, the persona editor's PATCH semantics, so a status bar or
 * sheet left out of `personaStats` is gone afterwards.
 */
export type PersonaCardWrite = {
  data?: Record<string, unknown>;
  persona?: Partial<AuthoredPersona>;
  comment?: string;
  avatarPath?: string | null;
};

const PERSONA_LIBRARY: CardLibrary = "persona";

/** A persona-library `characters` row as the persona card row. Personas have no active flag on the card. */
export function personaCardRowFromStored(stored: typeof characters.$inferSelect): PersonaCardRow {
  return {
    id: stored.id,
    data: parseCardData(stored.data),
    comment: stored.comment ?? "",
    avatarPath: stored.avatarPath ?? null,
    isActive: "false",
    embedding: stored.embedding ?? null,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
  };
}

/** The flat serialized persona view of a card row: the REST, backup and version-history projection. */
export function flatPersonaRow(row: PersonaCardRow): PersonaStorageRow {
  return personaRowFromStored({ ...row, data: JSON.stringify(row.data) });
}

function personaSnapshot(row: PersonaCardRow): PersonaCardSnapshot {
  return buildPersonaSnapshot(flatPersonaRow(row));
}

/**
 * A saved persona version as the persona API shows it. Versions are stored as cards, like a
 * character's; the persona version list has always shown the flat snapshot.
 */
export function personaVersionFromStored(row: typeof characterCardVersions.$inferSelect) {
  let data: PersonaCardSnapshot;
  try {
    data = personaSnapshot({
      id: row.characterId,
      data: parseCardData(row.data),
      comment: row.comment ?? "",
      avatarPath: row.avatarPath ?? null,
      isActive: "false",
      embedding: null,
      createdAt: row.createdAt,
      updatedAt: row.createdAt,
    });
  } catch {
    data = normalizePersonaSnapshot({} as PersonaCardSnapshot);
  }
  return {
    id: row.id,
    personaId: row.characterId,
    data,
    comment: row.comment ?? "",
    avatarPath: row.avatarPath ?? null,
    version: row.version ?? "",
    source: row.source ?? "manual",
    reason: row.reason ?? "",
    createdAt: row.createdAt,
  };
}

/** A persona-library group as the persona API shows it (`personaIds`, no avatar). */
function personaGroupFromStored(row: typeof characterGroups.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    personaIds: row.characterIds ?? "[]",
    color: row.color ?? null,
    cover: row.cover ?? null,
    parentId: row.parentId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const isPersonaCard = (id: string) => and(eq(characters.id, id), eq(characters.library, PERSONA_LIBRARY));

/** A card that is not in Recently deleted (QC panel 7 p2-01). Every list and by-id read takes it. */
const notTrashed = () => isNull(characters.deletedAt);

/** The library a stored group row is filed in (a missing or unknown value is "character"). */
const libraryOf = (value: string | null | undefined): CardLibrary =>
  value === PERSONA_LIBRARY ? PERSONA_LIBRARY : DEFAULT_LIBRARY;

/** The groups of one library: a group nests only inside a group of its own library (#10402). */
const groupsIn = (database: DB, library: CardLibrary) =>
  database.select().from(characterGroups).where(eq(characterGroups.library, library));

/** A group's member ids; [] for a list that does not parse. */
function groupMemberIds(value: string | null | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(value ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}
const isPersonaGroup = (id: string) => and(eq(characterGroups.id, id), eq(characterGroups.library, PERSONA_LIBRARY));

/** The card a new persona starts from: every persona default, as the flat create path wrote it. */
export function emptyPersonaCard(): CharacterData {
  return parseCardData(storedPersonaFromRow(completePersonaRow({ id: "", createdAt: "", updatedAt: "" })).data);
}

/**
 * Apply a write to a persona card. The result runs through the persona codec with the merged card
 * as base, so stats, aliases and colors stay valid and greetings, lore and foreign extensions survive.
 */
export function nextPersonaCard(
  current: CharacterData,
  write: Pick<PersonaCardWrite, "data" | "persona">,
): CharacterData {
  const merged = write.data
    ? parseCardData(mergeNestedRecord(current as unknown as Record<string, unknown>, write.data))
    : parseCardData(current);
  const authored = { ...personaFromCard(merged), ...write.persona };
  // The JSON round trip drops keys the codec set to undefined, as the stored text would.
  return JSON.parse(JSON.stringify(cardFromPersona(authored, merged))) as CharacterData;
}

/** A persona card without a version label reads as 1.0, as the flat create path stored it. */
function withPersonaVersion(card: CharacterData): CharacterData {
  return typeof card.character_version === "string" && card.character_version.trim()
    ? card
    : { ...card, character_version: "1.0" };
}

function writeSetsPersonaVersion(write: PersonaCardWrite) {
  return (
    (!!write.persona && Object.hasOwn(write.persona, "personaVersion")) ||
    (!!write.data && Object.hasOwn(write.data, "character_version"))
  );
}

/** Read every persona as its card row, newest first. */
async function selectPersonaCardRows(database: DB) {
  const rows = await database
    .select()
    .from(characters)
    .where(and(eq(characters.library, PERSONA_LIBRARY), notTrashed()))
    .orderBy(desc(characters.updatedAt));
  return rows.map(personaCardRowFromStored);
}

/** Read one persona as its card row, with no chat alternatives applied. A character card is not a persona. */
async function selectPersonaCardRow(database: DB, id: string) {
  const rows = await database
    .select()
    .from(characters)
    .where(and(isPersonaCard(id), notTrashed()));
  return rows[0] ? personaCardRowFromStored(rows[0]) : null;
}

/** Read a card of either library as a persona card row (a chat's persona that moved to the character library). */
async function selectCardAsPersonaRow(database: DB, id: string) {
  const rows = await database
    .select()
    .from(characters)
    .where(and(eq(characters.id, id), notTrashed()));
  return rows[0] ? personaCardRowFromStored(rows[0]) : null;
}

/** Read one persona as its flat view. Version restore and reset work on the flat snapshot format. */
async function selectPersonaRow(database: DB, id: string) {
  const row = await selectPersonaCardRow(database, id);
  return row ? flatPersonaRow(row) : null;
}

/** Write a card row back as the stored row. */
async function writePersonaCardRow(database: DB, row: PersonaCardRow) {
  await database
    .update(characters)
    .set({
      data: JSON.stringify(row.data),
      comment: row.comment ?? "",
      avatarPath: row.avatarPath ?? null,
      embedding: row.embedding ?? null,
      updatedAt: row.updatedAt,
    })
    .where(isPersonaCard(row.id));
}

/**
 * The whole card a saved persona version holds, when it holds more than its flat fields (#10015); null
 * when it is exactly the card rebuilt from them. Versions migrated from format 11 are such rebuilds, so they
 * carry no card-only data, and a restore must keep the current card's card-only fields instead of blanking them.
 */
function fullCardOfPersonaVersion(row: typeof characterCardVersions.$inferSelect): CharacterData | null {
  let stored: CharacterData;
  try {
    stored = normalizeCharacterData(parseCharacterData(row.data));
  } catch {
    // An unreadable version (kept as-is by the format-12 migration) restores its flat snapshot only.
    return null;
  }
  const snapshot = personaVersionFromStored(row).data as unknown as Record<string, unknown>;
  const rebuilt = normalizeCharacterData(
    parseCharacterData(cardFromPersonaSnapshot(snapshot, row.characterId, row.createdAt)),
  );
  return sameIgnoringEmpty(rebuilt, stored) ? null : stored;
}

/** Deep equality where null, "", [] and {} all count as empty, so a round trip that writes null as "" still matches. */
function sameIgnoringEmpty(a: unknown, b: unknown): boolean {
  const empty = (value: unknown) =>
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length === 0);
  if (empty(a) && empty(b)) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => sameIgnoringEmpty(item, b[i]))
    );
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((key) =>
      sameIgnoringEmpty((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    );
  }
  return a === b;
}

/** Write a full flat persona view back, overlaying the stored card so extensions it does not carry survive. */
async function writePersonaRow(database: DB, row: PersonaStorageRow) {
  const [current] = await database.select().from(characters).where(isPersonaCard(row.id));
  const stored = storedPersonaFromRow(row, storedCardBase(current?.data));
  await database
    .update(characters)
    .set({
      data: stored.data,
      comment: stored.comment ?? "",
      avatarPath: stored.avatarPath ?? null,
      embedding: stored.embedding ?? null,
      updatedAt: stored.updatedAt,
    })
    .where(isPersonaCard(row.id));
}

/** Insert a new persona card. */
async function insertPersonaCard(
  database: DB,
  values: {
    id: string;
    data: CharacterData;
    comment: string;
    avatarPath: string | null;
    createdAt: string;
    updatedAt: string;
  },
) {
  await database.insert(characters).values({
    id: values.id,
    data: JSON.stringify(values.data),
    comment: values.comment,
    avatarPath: values.avatarPath,
    spriteFolderPath: null,
    library: PERSONA_LIBRARY,
    embedding: null,
    createdAt: values.createdAt,
    updatedAt: values.updatedAt,
  });
}

/** The chat a card is projected for: its id picks Card Field Alternatives, its metadata the wardrobe (#10061). */
type ProjectionChat = { id: string; metadata: unknown };

/** Card Field Alternatives first, then what the chat wears, so an Appearance alternative is the wardrobe's base. */
function projectCardForChat<T extends Record<string, unknown>>(
  data: T,
  chat: ProjectionChat,
  kind: "character" | "persona",
  entityId: string,
): T {
  return applyCardWardrobe(
    applyCharacterCardFieldAlternatives(data, chat.id),
    readChatWardrobePick(chat.metadata, kind, entityId),
  );
}

function personaWithChatAlternatives(row: PersonaCardRow, chat: ProjectionChat | undefined): PersonaCardRow {
  if (!chat) return row;
  const data = projectCardForChat(row.data as unknown as Record<string, unknown>, chat, "persona", row.id);
  return data === (row.data as unknown) ? row : { ...row, data: data as unknown as CharacterData };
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
    wardrobe: persona.wardrobe ?? '{"items":[]}',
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
    wardrobe: data.wardrobe ?? '{"items":[]}',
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
    version: cardVersionLabel(currentData.character_version),
    source: options?.source ?? "manual",
    reason: options?.reason ?? "",
    createdAt: options?.createdAt ?? existing.updatedAt ?? now(),
  });
  return id;
}

async function insertPersonaVersionSnapshot(database: DB, existing: PersonaCardRow, options?: VersionSnapshotOptions) {
  const id = newId();
  await database.insert(characterCardVersions).values({
    id,
    characterId: existing.id,
    data: JSON.stringify(existing.data),
    comment: existing.comment ?? "",
    avatarPath: existing.avatarPath ?? null,
    version: personaSnapshot(existing).personaVersion ?? "",
    source: options?.source ?? "manual",
    reason: options?.reason ?? "",
    createdAt: options?.createdAt ?? existing.updatedAt ?? now(),
  });
  return id;
}

// One queue per card for read-modify-write saves, whichever library the card is in and whichever route family
// writes it (character routes, persona routes, the capability host, Professor Mari commands), so two writers of
// the same card can't interleave and drop a change. A card keeps its id when it moves library, so the queue must
// not depend on it.
//
// Lock order: this queue first, then `withCardLock` / the avatar file lock, then a storage transaction. Never call a
// queued storage method (e.g. `updateExtensions`) from inside a callback on the same id: it would wait on itself.
const cardUpdateQueues = new Map<string, Promise<unknown>>();

export function withCardUpdateQueue<T>(id: string, update: () => Promise<T>): Promise<T> {
  const previous = cardUpdateQueues.get(id);
  const next = previous ? previous.catch(() => undefined).then(update) : update();
  cardUpdateQueues.set(id, next);
  void next
    .finally(() => {
      if (cardUpdateQueues.get(id) === next) cardUpdateQueues.delete(id);
    })
    .catch(() => undefined);
  return next;
}

/** The card queue, under the name the character routes and services use. */
export const withCharacterUpdateQueue = withCardUpdateQueue;
/** The card queue, under the name the persona routes use. */
export const withPersonaUpdateQueue = withCardUpdateQueue;

export function createCharactersStorage(db: DB) {
  /**
   * Delete a group of `library`. Its subgroups and members move to its parent (#10402), or to the top level when it
   * had none; no card is deleted.
   */
  async function removeGroupIn(library: CardLibrary, id: string) {
    await db.transaction(async (tx) => {
      const groups = await groupsIn(tx, library);
      const removed = groups.find((group) => group.id === id);
      if (!removed) return;
      const others = groups.filter((group) => group.id !== id);
      const parentId = parentAfterRemoval(others, removed);
      const timestamp = now();
      for (const child of others.filter((group) => group.parentId === id)) {
        await tx
          .update(characterGroups)
          .set({ parentId, updatedAt: timestamp })
          .where(eq(characterGroups.id, child.id));
      }
      const parent = parentId ? others.find((group) => group.id === parentId) : undefined;
      const members = groupMemberIds(removed.characterIds);
      if (parent && members.length) {
        const merged = [...new Set([...groupMemberIds(parent.characterIds), ...members])];
        await tx
          .update(characterGroups)
          .set({ characterIds: JSON.stringify(merged), updatedAt: timestamp })
          .where(eq(characterGroups.id, parent.id));
      }
      await tx.delete(characterGroups).where(eq(characterGroups.id, id));
    });
  }

  async function moveCardToLibraryLocked(id: string, library: CardLibrary) {
    const [current] = await db.select().from(characters).where(eq(characters.id, id));
    if (!current) return null;
    const from = (current.library === PERSONA_LIBRARY ? PERSONA_LIBRARY : DEFAULT_LIBRARY) as CardLibrary;
    if (from === library) return current;
    const undoFolders = await moveCardFolders(id, from, library);
    try {
      await db.transaction(async (tx) => {
        await tx.update(characters).set({ library, updatedAt: now() }).where(eq(characters.id, id));
        const groups = await tx.select().from(characterGroups).where(eq(characterGroups.library, from));
        for (const group of groups) {
          let memberIds: string[];
          try {
            memberIds = JSON.parse(group.characterIds) as string[];
          } catch {
            continue;
          }
          if (!Array.isArray(memberIds) || !memberIds.includes(id)) continue;
          await tx
            .update(characterGroups)
            .set({ characterIds: JSON.stringify(memberIds.filter((memberId) => memberId !== id)), updatedAt: now() })
            .where(eq(characterGroups.id, group.id));
        }
      });
    } catch (error) {
      // Put the folders back, so they still match the library the card is filed in.
      await undoFolders();
      throw error;
    }
    const [moved] = await db.select().from(characters).where(eq(characters.id, id));
    return moved ?? null;
  }
  async function eligibleChat(chatId: string | undefined, kind: "character" | "persona", entityId: string) {
    if (!chatId) return undefined;
    const rows = await db.select().from(chats).where(eq(chats.id, chatId));
    return rows[0] && cardEntityBelongsToChat(rows[0], kind, entityId) ? rows[0] : undefined;
  }
  /**
   * The role a card plays in a chat (#10015, one door): "persona" when it is the player, "character" when it is in the
   * cast; undefined when it doesn't play there. A moved card keeps its place, so the role, not the library, decides.
   */
  async function cardRoleInChat(chatId: string | undefined, entityId: string) {
    if (!chatId) return undefined;
    const [chat] = await db.select().from(chats).where(eq(chats.id, chatId));
    if (!chat) return undefined;
    if (cardEntityBelongsToChat(chat, "persona", entityId)) return { chat, kind: "persona" as const };
    if (cardEntityBelongsToChat(chat, "character", entityId)) return { chat, kind: "character" as const };
    return undefined;
  }
  return {
    /** The chats a card plays in, as cast member or player: the ones its Card Field Alternatives can be used in. */
    async listCardFieldChats(entityId: string) {
      const rows = await db.select().from(chats);
      return rows
        .filter(
          (chat) =>
            cardEntityBelongsToChat(chat, "character", entityId) || cardEntityBelongsToChat(chat, "persona", entityId),
        )
        .map(({ id, name }) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    },
    // Characters

    /** Every card in one library (default "character"). Look a card up by id with `getById`, which never filters. */
    async list(options: { library?: CardLibrary } = {}) {
      return db
        .select()
        .from(characters)
        .where(and(eq(characters.library, options.library ?? DEFAULT_LIBRARY), notTrashed()))
        .orderBy(desc(characters.updatedAt));
    },

    /**
     * One library's cards plus the named ids from either library (#10015). A chat's cast keeps a card
     * that was moved to the other library, so lookups over a chat's cards pass its ids here.
     */
    async listIncluding(ids: readonly string[], options: { library?: CardLibrary } = {}) {
      const rows = await this.list(options);
      const listed = new Set(rows.map((row) => row.id));
      const extra = await this.getByIds(ids.filter((id) => !listed.has(id)));
      return [...rows, ...extra];
    },

    async listPage(options: CharacterListPageOptions) {
      const clauses = [eq(characters.library, options.library ?? DEFAULT_LIBRARY), notTrashed()];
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
      const rows = await db
        .select()
        .from(characters)
        .where(and(inArray(characters.id, uniqueIds), notTrashed()));
      return rows.map(getCharacterSummaryFromRow);
    },

    async getByIds(ids: string[]) {
      const uniqueIds = Array.from(new Set(ids.filter((id) => id.trim().length > 0)));
      if (uniqueIds.length === 0) return [];
      const rows = await db
        .select()
        .from(characters)
        .where(and(inArray(characters.id, uniqueIds), notTrashed()));
      const rowsById = new Map(rows.map((row) => [row.id, row]));
      return uniqueIds.flatMap((id) => {
        const row = rowsById.get(id);
        return row ? [row] : [];
      });
    },

    async getById(id: string, chatId?: string) {
      const rows = await db
        .select()
        .from(characters)
        .where(and(eq(characters.id, id), notTrashed()));
      const row = rows[0];
      if (!row || !chatId) return row ?? null;
      const role = await cardRoleInChat(chatId, id);
      if (!role) return row;
      try {
        const data = parseCharacterData(row.data);
        const projected = projectCardForChat(data, role.chat, role.kind, id);
        return projected === data ? row : { ...row, data: JSON.stringify(projected) };
      } catch (error) {
        if (takeRateLimitedSlot(`storage.card-field-alternatives:${role.kind}:${id}`) !== null) {
          // JSON parse errors can quote private card text; log only fixed categories.
          logger.debug(
            {
              event: "storage.card-field-alternatives",
              kind: role.kind,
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
      // An unreadable saved version lists as an empty card, as the persona list always showed it.
      const saved = rows.map((row, index) => ({
        ...row,
        data: readableVersionCard(row.data) ?? parseCardData(null),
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
          version: cardVersionLabel(currentData.character_version),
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
      const card = readableVersionCard(row.data);
      return {
        ...row,
        readable: card !== null,
        data: card ?? parseCardData(null),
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
      library: CardLibrary = DEFAULT_LIBRARY,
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
          library,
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
         * "Save version" in the card editor (Ctrl+Shift+S): the one write that raises the card's public version number,
         * even with nothing else changed. Save, autosaves, avatar uploads, agents, imports, exports and syncs keep the
         * number as it is (QC panel 6, p3-06/p6-13).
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
      // Read, snapshot and write in one transaction, as a persona save always did: no other write lands between
      // the read and the write, and a stop after the version snapshot leaves no orphan version behind.
      return db.transaction(async () => {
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
        // Labels compare as shown: a blank label reads "1.0", so sending "" for "1.0" is no new version.
        const requestedVersionChanged =
          Object.hasOwn(data, "character_version") &&
          cardVersionLabel(merged.character_version) !== cardVersionLabel(currentData.character_version);
        // Save version raises the number unless the same write types one itself. With versioning off the number
        // stays as it is, as the editor's Version field does.
        const bumpedVersion =
          options?.bumpVersion && !requestedVersionChanged && characterVersioningEnabled(merged)
            ? bumpCardVersion(cardVersionLabel(currentData.character_version))
            : null;
        const versionBumped =
          bumpedVersion !== null && bumpedVersion !== cardVersionLabel(currentData.character_version);
        const shouldSnapshot =
          !options?.skipVersionSnapshot &&
          characterVersioningEnabled(merged) &&
          (versionedContentChanged || requestedVersionChanged || versionBumped);
        if (shouldSnapshot) {
          await this.createVersionSnapshot(id, {
            source: options?.versionSource ?? "manual",
            reason: options?.versionReason ?? "",
            // Timestamp the snapshot with when the card being replaced was last
            // saved (its own edit time), not when this newer save happens, so a
            // restored version keeps its real date in history (#4040).
            createdAt: existing.updatedAt ?? options?.updatedAt ?? null,
          });
        }
        if (versionBumped) merged = { ...merged, character_version: bumpedVersion };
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
      });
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

    /**
     * Give `toChatId` the Card Field Alternative picks of `fromChatId`, on characters and personas alike. Picks live
     * on the cards, so a branch (a new chat id) would otherwise read every field as the original.
     */
    async copyCardFieldAlternativePicks(fromChatId: string, toChatId: string) {
      const rows = await db.select({ id: characters.id, data: characters.data }).from(characters);
      // A card the source chat picked on names its id, so the substring test skips parsing every other card.
      for (const { id } of rows.filter((row) => row.data.includes(fromChatId))) {
        await withCharacterUpdateQueue(id, async () => {
          const existing = await this.getById(id);
          if (!existing) return;
          const extensions = parseCharacterData(existing.data).extensions ?? {};
          const alternatives = normalizeCardFieldAlternatives(extensions.cardFieldAlternatives);
          if (!alternatives.some((alternative) => alternative.chatIds.includes(fromChatId))) return;
          const cardFieldAlternatives = alternatives.map((alternative) =>
            alternative.chatIds.includes(fromChatId)
              ? { ...alternative, chatIds: [...alternative.chatIds, toChatId] }
              : alternative,
          );
          // Only this key is sent: `update` merges it into the card it reads in its own transaction, so a save that
          // skips the card queue (an avatar set by Professor Mari) keeps its changes.
          await this.update(id, { extensions: { cardFieldAlternatives } } as CharacterDataUpdate, undefined, {
            skipVersionSnapshot: true,
            versionSource: "extensions",
          });
        });
      }
    },

    /**
     * Point the card at another avatar file (or none). With `clearCrop`, the saved crop goes too: it was framed for the
     * old picture, and a card without an avatar keeps none.
     */
    async updateAvatar(id: string, avatarPath: string | null, options: { clearCrop?: boolean } = {}) {
      return withAvatarFileLifecycleLock(() =>
        db.transaction(async (tx) => {
          const rows = await tx.select().from(characters).where(eq(characters.id, id));
          const existing = rows[0];
          if (!existing) return null;
          let currentData = normalizeCharacterData(parseCharacterData(existing.data));
          const changed = existing.avatarPath !== avatarPath;
          const clearCrop = !!options.clearCrop && currentData.extensions?.avatarCrop !== undefined;
          if (clearCrop) {
            const { avatarCrop: _crop, ...extensions } = currentData.extensions;
            currentData = { ...currentData, extensions: extensions as CharacterData["extensions"] };
          }
          const versioningEnabled = characterVersioningEnabled(currentData);
          if (changed && versioningEnabled) {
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
              // A new avatar keeps the card's version number: only a deliberate Save raises it.
              ...(clearCrop ? { data: JSON.stringify(currentData) } : {}),
              updatedAt: now(),
            })
            .where(eq(characters.id, id));
          const updatedRows = await tx.select().from(characters).where(eq(characters.id, id));
          return updatedRows[0] ?? null;
        }),
      );
    },

    async restoreVersion(characterId: string, versionId: string) {
      const [card] = await db
        .select({ library: characters.library })
        .from(characters)
        .where(eq(characters.id, characterId));
      // A persona card restores the way it always did: a version rebuilt from an old flat persona snapshot overlays
      // only the persona's fields, so greetings, lorebook and foreign extensions the version never held stay.
      if (card?.library === PERSONA_LIBRARY) {
        return (await this.restorePersonaVersion(characterId, versionId)) ? this.getById(characterId) : null;
      }
      const version = await this.getVersionById(characterId, versionId);
      if (!version) return null;
      if (!version.readable) throw new UnreadableCardVersionError();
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
      const where = and(eq(characterCardVersions.characterId, characterId), eq(characterCardVersions.id, versionId));
      const [stored] = await db.select().from(characterCardVersions).where(where);
      if (!stored) return null;
      const data = relabelledVersionText(stored.data, versionLabel);
      await db
        .update(characterCardVersions)
        .set({ version: versionLabel, ...(data !== undefined && { data }) })
        .where(where);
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

    /**
     * Delete a card from either library (#10015, one door). A card can be a cast member in one chat and the player in
     * another, so this clears both roles' traces: lorebook links of both kinds, chat member lists, Game party slots and
     * every group. A chat that played it keeps its player field and falls back to no persona. Returns whether a card
     * was deleted.
     */
    // ── Recently deleted (QC panel 7 p2-01) ──
    // A deleted card keeps its row, files and every link (chats, lorebooks, groups, regex, gallery), so Restore puts
    // it back as it was. Lists and by-id reads skip it meanwhile; `remove` takes it away for good.

    /** A card whether or not it is in Recently deleted: for the trash's own restore and delete-for-good. */
    async getByIdIncludingTrashed(id: string) {
      const [row] = await db.select().from(characters).where(eq(characters.id, id));
      return row ?? null;
    },

    /** Cards in Recently deleted, newest delete first. */
    async listTrashed() {
      return db.select().from(characters).where(isNotNull(characters.deletedAt)).orderBy(desc(characters.deletedAt));
    },

    /** Move a card to Recently deleted. False when it is unknown or already there. */
    async trash(id: string, deletedAt = now()) {
      const [row] = await db
        .select({ id: characters.id })
        .from(characters)
        .where(and(eq(characters.id, id), notTrashed()));
      if (!row) return false;
      await db.update(characters).set({ deletedAt }).where(eq(characters.id, id));
      return true;
    },

    /** Bring a card back from Recently deleted. False when it is not there. */
    async restoreTrashed(id: string) {
      const [row] = await db
        .select({ id: characters.id })
        .from(characters)
        .where(and(eq(characters.id, id), isNotNull(characters.deletedAt)));
      if (!row) return false;
      await db.update(characters).set({ deletedAt: null }).where(eq(characters.id, id));
      return true;
    },

    /** Ids of cards in Recently deleted longer than `retentionMs` before `nowMs`. */
    async listExpiredTrash(nowMs: number, retentionMs: number) {
      const cutoff = new Date(nowMs - retentionMs).toISOString();
      const rows = await db
        .select({ id: characters.id })
        .from(characters)
        .where(and(isNotNull(characters.deletedAt), lt(characters.deletedAt, cutoff)));
      return rows.map((row) => row.id);
    },

    async remove(id: string) {
      return db.transaction(async (tx) => {
        const [existing] = await tx.select({ id: characters.id }).from(characters).where(eq(characters.id, id));
        if (!existing) return false;
        const [characterLinks, personaLinks, legacyLorebooks] = await Promise.all([
          tx.select().from(lorebookCharacterLinks).where(eq(lorebookCharacterLinks.characterId, id)),
          tx.select().from(lorebookPersonaLinks).where(eq(lorebookPersonaLinks.personaId, id)),
          tx
            .select()
            .from(lorebooks)
            .where(or(eq(lorebooks.characterId, id), eq(lorebooks.personaId, id))),
        ]);
        await tx.delete(lorebookCharacterLinks).where(eq(lorebookCharacterLinks.characterId, id));
        await tx.delete(lorebookPersonaLinks).where(eq(lorebookPersonaLinks.personaId, id));
        const affectedLorebookIds = new Set([
          ...characterLinks.map((link) => link.lorebookId),
          ...personaLinks.map((link) => link.lorebookId),
          ...legacyLorebooks.map((lorebook) => lorebook.id),
        ]);
        for (const lorebookId of affectedLorebookIds) {
          const [remainingCharacterLinks, remainingPersonaLinks, lorebookRows] = await Promise.all([
            tx
              .select()
              .from(lorebookCharacterLinks)
              .where(eq(lorebookCharacterLinks.lorebookId, lorebookId))
              .orderBy(asc(lorebookCharacterLinks.createdAt)),
            tx
              .select()
              .from(lorebookPersonaLinks)
              .where(eq(lorebookPersonaLinks.lorebookId, lorebookId))
              .orderBy(asc(lorebookPersonaLinks.createdAt)),
            tx.select().from(lorebooks).where(eq(lorebooks.id, lorebookId)),
          ]);
          const lorebook = lorebookRows[0];
          if (!lorebook) continue;
          // An owner column that named the deleted card takes the first remaining link. One that names another card
          // stays: it may be a legacy owner with no link row, and the column is its only ownership record.
          const characterId =
            lorebook.characterId === id ? (remainingCharacterLinks[0]?.characterId ?? null) : lorebook.characterId;
          const personaId =
            lorebook.personaId === id ? (remainingPersonaLinks[0]?.personaId ?? null) : lorebook.personaId;
          const becameUnowned = !characterId && !personaId && !lorebook.chatId && lorebook.isGlobal !== "true";
          await tx
            .update(lorebooks)
            .set({
              characterId,
              personaId,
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
            setup?.gmCharacterId !== id &&
            metadata.gameGmCharacterId !== id
          )
            continue;
          if (partyIds.includes(id)) metadata.gamePartyCharacterIds = partyIds.filter((memberId) => memberId !== id);
          if (setup && setupPartyIds.includes(id))
            setup.partyCharacterIds = setupPartyIds.filter((memberId) => memberId !== id);
          if (setup?.gmCharacterId === id) setup.gmCharacterId = null;
          // Dropped, not nulled: readers take a present top-level key over the set-up's GM.
          if (metadata.gameGmCharacterId === id) delete metadata.gameGmCharacterId;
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
        return true;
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
        // Shared plans and link stamps name the source's partners; the copy plans its own.
        if (isRecord(sourceExtensions.conversationSchedule)) {
          sourceExtensions.conversationSchedule = withoutScheduleRunState(sourceExtensions.conversationSchedule);
        }
        sourceData.extensions = sourceExtensions;
        await db.insert(characters).values({
          id: newCharId,
          data: JSON.stringify(sourceData),
          comment: source.comment ?? "",
          avatarPath: source.avatarPath,
          spriteFolderPath: source.spriteFolderPath,
          // A copy stays in its source's library.
          library: source.library,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        return this.getById(newCharId);
      });
    },

    // Personas
    // Persona methods take and return card rows (`{ id, data: CharacterData, comment, avatarPath, ... }`),
    // like characters. The flat `Persona` is a projection made at the REST boundary (`flatPersonaRow`).

    async listPersonas(chatId?: string): Promise<PersonaCardRow[]> {
      const rows = await selectPersonaCardRows(db);
      if (!chatId) return rows;
      const [chat] = await db.select().from(chats).where(eq(chats.id, chatId));
      if (!chat) return rows;
      return rows.map((row) =>
        cardEntityBelongsToChat(chat, "persona", row.id) ? personaWithChatAlternatives(row, chat) : row,
      );
    },

    async listPersonasPage(options: PersonaListPageOptions) {
      // `name` and the other searched fields live inside `data`, so search and sort run on the flat view.
      const matching = (await selectPersonaCardRows(db))
        .map((row) => ({ row, flat: flatPersonaRow(row) }))
        .filter(({ flat }) => personaMatchesSearch(flat, options.search));
      // Estimate each row once, not on every comparison.
      const tokenEstimates = isTokenSort(options.sort)
        ? new Map(matching.map(({ flat }) => [flat.id, estimatePersonaTokens(flat)]))
        : undefined;
      const compare = comparePersonaRows(options.sort, tokenEstimates);
      const rows = matching.sort((a, b) => compare(a.flat, b.flat)).map(({ row }) => row);
      return toPaginatedList(
        rows.slice(options.offset, options.offset + options.limit + 1),
        options.limit,
        options.offset,
      );
    },

    /**
     * One persona. With a chat whose persona this card is, a card moved to the character library still
     * resolves, so the chat keeps its persona after a Move (#10015). Without a chat, only personas.
     */
    async getPersona(id: string, chatId?: string): Promise<PersonaCardRow | null> {
      const chat = await eligibleChat(chatId, "persona", id);
      const row = (await selectPersonaCardRow(db, id)) ?? (chat ? await selectCardAsPersonaRow(db, id) : null);
      return row ? personaWithChatAlternatives(row, chat) : null;
    },

    async listPersonaVersions(personaId: string) {
      const current = await this.getPersona(personaId);
      // Saved versions of a character card are not a persona's.
      if (!current) return [];
      const rows = await db
        .select()
        .from(characterCardVersions)
        .where(eq(characterCardVersions.characterId, personaId))
        .orderBy(desc(characterCardVersions.createdAt));
      const saved = rows.map((row, index) => ({
        ...personaVersionFromStored(row),
        revision: rows.length - index,
        isCurrent: false,
      }));
      const currentData = personaSnapshot(current);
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
      if (!(await selectPersonaCardRow(db, personaId))) return null;
      const rows = await db
        .select()
        .from(characterCardVersions)
        .where(and(eq(characterCardVersions.characterId, personaId), eq(characterCardVersions.id, versionId)));
      return rows[0] ? personaVersionFromStored(rows[0]) : null;
    },

    async createPersonaVersionSnapshot(
      personaId: string,
      options?: { source?: string; reason?: string; createdAt?: string | null },
    ) {
      const existing = await selectPersonaCardRow(db, personaId);
      if (!existing) return null;
      const id = await insertPersonaVersionSnapshot(db, existing, options);
      return this.getPersonaVersionById(personaId, id);
    },

    /**
     * Create a persona from a write onto the empty persona card. Pass card fields as `data`
     * (`{ name, description, extensions: { appearance } }`) or decoded persona fields as `persona`.
     */
    async createPersona(
      write: PersonaCardWrite,
      options?: { timestampOverrides?: TimestampOverrides | null; _avatarLifecycleLocked?: boolean },
    ): Promise<PersonaCardRow | null> {
      if (write.avatarPath && !options?._avatarLifecycleLocked) {
        return withAvatarFileLifecycleLock(() =>
          this.createPersona(write, { ...options, _avatarLifecycleLocked: true }),
        );
      }
      const id = newId();
      const timestamp = resolveTimestamps(options?.timestampOverrides);
      const data = withPersonaVersion(nextPersonaCard(emptyPersonaCard(), write));
      await insertPersonaCard(db, {
        id,
        data,
        comment: write.comment ?? "",
        avatarPath: write.avatarPath ?? null,
        createdAt: timestamp.createdAt,
        updatedAt: timestamp.updatedAt,
      });
      return this.getPersona(id);
    },

    /** Delete a persona card through the one card delete (`remove`); a card in the character library stays. */
    async removePersona(id: string) {
      if (!(await selectPersonaCardRow(db, id))) return false;
      return this.remove(id);
    },

    async duplicatePersona(id: string) {
      return withAvatarFileLifecycleLock(async () => {
        const source = await selectPersonaCardRow(db, id);
        if (!source) return null;
        const newPId = newId();
        const timestamp = now();
        // The copy keeps the whole card, foreign extensions included, but owns no gallery sheet
        // and none of the source chats' field alternatives.
        const name = typeof source.data.name === "string" ? source.data.name : "";
        const data = withPersonaVersion(
          nextPersonaCard(source.data, {
            persona: {
              name: `${name || "Persona"} (Copy)`,
              cardFieldAlternatives: unassignCardFieldAlternatives(source.data.extensions?.cardFieldAlternatives),
              characterSheetImageId: null,
              useCharacterSheetAsReference: false,
            },
          }),
        );
        // Shared plans and link stamps name the source's partners; the copy plans its own.
        if (isRecord(data.extensions?.conversationSchedule)) {
          data.extensions.conversationSchedule = withoutScheduleRunState(
            data.extensions.conversationSchedule,
          ) as typeof data.extensions.conversationSchedule;
        }
        await insertPersonaCard(db, {
          id: newPId,
          data,
          comment: source.comment ?? "",
          avatarPath: source.avatarPath,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        return this.getPersona(newPId);
      });
    },

    async updatePersona(
      id: string,
      write: PersonaCardWrite,
      options?: {
        versionSource?: string | null;
        versionReason?: string | null;
        skipVersionSnapshot?: boolean;
        /** Save version: the one write that raises the persona's version number (see `update`). */
        bumpVersion?: boolean;
        /** Internal recursion guard for avatar-reference lifecycle serialization. */
        _avatarLifecycleLocked?: boolean;
      },
    ): Promise<PersonaCardRow | null> {
      if (write.avatarPath !== undefined && !options?._avatarLifecycleLocked) {
        return withAvatarFileLifecycleLock(() =>
          this.updatePersona(id, write, { ...options, _avatarLifecycleLocked: true }),
        );
      }
      const persistUpdate = async (database: DB) => {
        const current = await selectPersonaCardRow(database, id);
        if (!current) return null;
        const next: PersonaCardRow = {
          ...current,
          data: nextPersonaCard(current.data, write),
          comment: write.comment !== undefined ? write.comment : (current.comment ?? ""),
          avatarPath: write.avatarPath !== undefined ? write.avatarPath : current.avatarPath,
          updatedAt: now(),
        };
        const currentData = personaSnapshot(current);
        const nextData = personaSnapshot(next);
        const versionedContentChanged =
          personaVersionedContentChanged(currentData, nextData) ||
          next.comment !== (current.comment ?? "") ||
          next.avatarPath !== current.avatarPath;
        const requestedVersionChanged =
          writeSetsPersonaVersion(write) && nextData.personaVersion !== currentData.personaVersion;
        const bumpedVersion =
          options?.bumpVersion && !requestedVersionChanged && nextData.versioningEnabled !== "false"
            ? bumpCardVersion(currentData.personaVersion)
            : null;
        const versionBumped = bumpedVersion !== null && bumpedVersion !== currentData.personaVersion;
        const shouldSnapshot =
          !options?.skipVersionSnapshot &&
          nextData.versioningEnabled !== "false" &&
          (versionedContentChanged || requestedVersionChanged || versionBumped);
        if (shouldSnapshot) {
          await insertPersonaVersionSnapshot(database, current, {
            source: options?.versionSource ?? "manual",
            reason: options?.versionReason ?? "",
            // Keep the replaced card's own edit time in history (#4040).
            createdAt: current.updatedAt ?? null,
          });
        }
        if (versionBumped) next.data = { ...next.data, character_version: bumpedVersion };
        await writePersonaCardRow(database, next);
        return selectPersonaCardRow(database, id);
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
        const existingCard = await selectPersonaCardRow(tx, personaId);
        if (!existingCard) return false;
        const existing = flatPersonaRow(existingCard);
        const currentSnapshot = buildPersonaSnapshot(existing);
        // A version that holds the whole card restores it whole, card-only fields included.
        const [storedVersion] = await tx
          .select()
          .from(characterCardVersions)
          .where(and(eq(characterCardVersions.id, versionId), eq(characterCardVersions.characterId, personaId)));
        // Deleted since it was read above: nothing to restore.
        if (!storedVersion) return false;
        // Restoring an unreadable version would write an empty persona over this one.
        if (!readableVersionCard(storedVersion.data)) throw new UnreadableCardVersionError();
        const fullCard = fullCardOfPersonaVersion(storedVersion);
        const alreadyMatches =
          !personaSnapshotChanged(currentSnapshot, data) &&
          (!fullCard || !characterDataChanged(normalizeCharacterData(existingCard.data), fullCard)) &&
          (existing.comment ?? "") === (version.comment ?? "") &&
          (existing.avatarPath ?? null) === (version.avatarPath ?? null);
        if (!alreadyMatches) {
          await insertPersonaVersionSnapshot(tx, existingCard, {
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
          wardrobe: data.wardrobe ?? '{"items":[]}',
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
        if (fullCard) {
          await tx
            .update(characters)
            .set({ data: JSON.stringify(fullCard) })
            .where(isPersonaCard(personaId));
        }
        return true;
      });
      if (!ok) return null;
      return this.getPersona(personaId);
    },

    async deletePersonaVersion(personaId: string, versionId: string) {
      const version = await this.getPersonaVersionById(personaId, versionId);
      if (!version) return false;
      await db
        .delete(characterCardVersions)
        .where(and(eq(characterCardVersions.characterId, personaId), eq(characterCardVersions.id, versionId)));
      return true;
    },

    async renamePersonaVersion(personaId: string, versionId: string, versionLabel: string) {
      const version = await this.getPersonaVersionById(personaId, versionId);
      if (!version) return null;
      // The stored version is a card; its label is the card's character_version. Only the label changes,
      // so card fields the flat persona snapshot doesn't carry are kept as stored.
      const where = and(eq(characterCardVersions.characterId, personaId), eq(characterCardVersions.id, versionId));
      const [stored] = await db.select().from(characterCardVersions).where(where);
      // An unreadable version keeps its text: rebuilding it from the empty projection would make it restorable.
      const data = relabelledVersionText(stored?.data, versionLabel);
      await db
        .update(characterCardVersions)
        .set({ version: versionLabel, ...(data !== undefined && { data }) })
        .where(where);
      return this.getPersonaVersionById(personaId, versionId);
    },

    async resetPersonaVersions(personaId: string) {
      const reset = await db.transaction(async (tx) => {
        const existing = await selectPersonaRow(tx, personaId);
        if (!existing) return false;
        await tx.delete(characterCardVersions).where(eq(characterCardVersions.characterId, personaId));
        await writePersonaRow(tx, { ...existing, personaVersion: "1.0", updatedAt: now() });
        return true;
      });
      if (!reset) return null;
      return this.getPersona(personaId);
    },

    // Library moves

    /**
     * File a card in the other library (#10015; `POST /api/characters/:id/move`). The card keeps its
     * id, versions, gallery and chats; it leaves the old library's groups, and the folders kept per library
     * (avatar models, uploaded gallery videos) move with it. A stop between the folder rename and the library
     * write is repaired at the next start (`reconcileCardLibraryFolders`). Returns the moved row, or null when
     * no card has that id.
     */
    async moveCardToLibrary(id: string, library: CardLibrary) {
      if (id === PROFESSOR_MARI_ID) throw new Error("Professor Mari stays in the character library.");
      // Folder writers resolve their folder from the card's library under the same lock.
      return withCardLock(id, () => moveCardToLibraryLocked(id, library));
    },

    // Character Groups

    async listGroups(options: { library?: CardLibrary } = {}) {
      return db
        .select()
        .from(characterGroups)
        .where(eq(characterGroups.library, options.library ?? DEFAULT_LIBRARY))
        .orderBy(desc(characterGroups.updatedAt));
    },

    async getGroupById(id: string) {
      const rows = await db.select().from(characterGroups).where(eq(characterGroups.id, id));
      return rows[0] ?? null;
    },

    async createGroup(name: string, description: string, characterIds: string[] = [], parentId: string | null = null) {
      const id = newId();
      const timestamp = now();
      // One transaction, so the parent checked is the one the group is saved under (#10402).
      await db.transaction(async (tx) => {
        if (parentId) assertFolderNesting(await groupsIn(tx, DEFAULT_LIBRARY), null, parentId);
        await tx.insert(characterGroups).values({
          id,
          name,
          description,
          characterIds: JSON.stringify(characterIds),
          library: DEFAULT_LIBRARY,
          parentId,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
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
        parentId?: string | null;
      },
    ) {
      const update = async () => {
        const existing = await this.getGroupById(id);
        if (!existing) return null;
        await db.transaction(async (tx) => {
          if (updates.parentId !== undefined) {
            assertFolderNesting(await groupsIn(tx, libraryOf(existing.library)), id, updates.parentId);
          }
          await tx
            .update(characterGroups)
            .set({
              ...(updates.name !== undefined && { name: updates.name }),
              ...(updates.description !== undefined && { description: updates.description }),
              ...(updates.characterIds !== undefined && { characterIds: JSON.stringify(updates.characterIds) }),
              ...(updates.avatarPath !== undefined && { avatarPath: updates.avatarPath }),
              ...(updates.color !== undefined && { color: updates.color }),
              ...(updates.cover !== undefined && { cover: updates.cover }),
              ...(updates.parentId !== undefined && { parentId: updates.parentId }),
              updatedAt: now(),
            })
            .where(eq(characterGroups.id, id));
        });
        return this.getGroupById(id);
      };
      return updates.avatarPath !== undefined ? withAvatarFileLifecycleLock(update) : update();
    },

    async removeGroup(id: string) {
      const existing = await this.getGroupById(id);
      if (existing) await removeGroupIn(libraryOf(existing.library), id);
    },

    // Persona Groups

    async listPersonaGroups() {
      const rows = await db
        .select()
        .from(characterGroups)
        .where(eq(characterGroups.library, PERSONA_LIBRARY))
        .orderBy(desc(characterGroups.updatedAt));
      return rows.map(personaGroupFromStored);
    },

    async getPersonaGroupById(id: string) {
      const rows = await db.select().from(characterGroups).where(isPersonaGroup(id));
      return rows[0] ? personaGroupFromStored(rows[0]) : null;
    },

    async createPersonaGroup(
      name: string,
      description: string,
      personaIds: string[] = [],
      parentId: string | null = null,
    ) {
      const id = newId();
      const timestamp = now();
      await db.transaction(async (tx) => {
        if (parentId) assertFolderNesting(await groupsIn(tx, PERSONA_LIBRARY), null, parentId);
        await tx.insert(characterGroups).values({
          id,
          name,
          description,
          avatarPath: null,
          characterIds: JSON.stringify(personaIds),
          library: PERSONA_LIBRARY,
          parentId,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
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
        parentId?: string | null;
      },
    ) {
      const existing = await this.getPersonaGroupById(id);
      if (!existing) return null;
      await db.transaction(async (tx) => {
        if (updates.parentId !== undefined) {
          assertFolderNesting(await groupsIn(tx, PERSONA_LIBRARY), id, updates.parentId);
        }
        await tx
          .update(characterGroups)
          .set({
            ...(updates.name !== undefined && { name: updates.name }),
            ...(updates.description !== undefined && { description: updates.description }),
            ...(updates.personaIds !== undefined && { characterIds: JSON.stringify(updates.personaIds) }),
            ...(updates.color !== undefined && { color: updates.color }),
            ...(updates.cover !== undefined && { cover: updates.cover }),
            ...(updates.parentId !== undefined && { parentId: updates.parentId }),
            updatedAt: now(),
          })
          .where(isPersonaGroup(id));
      });
      return this.getPersonaGroupById(id);
    },

    async removePersonaGroup(id: string) {
      if (await this.getPersonaGroupById(id)) await removeGroupIn(PERSONA_LIBRARY, id);
    },
  };
}
