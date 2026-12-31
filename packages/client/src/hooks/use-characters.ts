import {
  useInfiniteQuery,
  useQueries,
  useQuery,
  useMutation,
  useMutationState,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { LIBRARY_LIST_QUERY_OPTIONS } from "../lib/query-client";
import { useMemo } from "react";
import { api, ApiError } from "../lib/api-client";
import { forgetDeletedEditorItem } from "./use-editor-leave-save";
import { closeSpriteGeneratorsFor } from "../components/ui/SpriteGeneratorHost";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { isSpriteImageFile } from "../lib/sprite-folder-import";
import { regexKeys } from "./use-regex-scripts";
import { applyGroupEdits, type CachedGroup, type GroupEdit } from "../lib/character-group-cache";
import {
  cardScheduleFields,
  isJsonRecord,
  parseCardData,
  personaViewOfCard,
  spriteCatalogSchema,
  normalizeSpriteExpressionLabel,
  stripSpriteNamePrefix,
  type CardLibrary,
  type Character,
  type CharacterSpriteCatalog,
} from "@marinara-engine/shared";
import type { ChatGalleryIndex } from "../lib/card-asset-links";
import { translate } from "../localization/i18n";
import { useUIStore } from "../stores/ui.store";
import {
  collectAllPaginatedItems,
  flattenPaginatedItems,
  getNextPageOffset,
  LIBRARY_PAGE_SIZE,
  type PaginatedList,
} from "../lib/list-pagination";
import { achievementKeys, trackAchievementEvent } from "./use-achievements";
import { cleanTrackerCardColorConfig } from "../lib/tracker-card-colors";
import { cardDetailKey, personaCacheKeys, syncCachedPersona } from "../lib/persona-cache";
import { noteMadeInIntroduction } from "../lib/ai-introduction";
import { cardGalleryKeys } from "../lib/query-keys";
import {
  GREETING_IMAGE_BAKE_MAX_PER_REQUEST,
  PROFESSOR_MARI_ID,
  type CharacterData,
  type CharacterCatalogPage,
  type CharacterCatalogTagCounts,
  type CharacterCatalogSummaryEntry,
  type CharacterCatalogSummaryPage,
  type CharacterCardVersion,
  type Persona,
  type PersonaCardVersion,
  type PersonaCreateInput,
  type PersonaUpdateInput,
  type TrackerCardColorConfig,
} from "@marinara-engine/shared";
import type { CustomTagPatch } from "../lib/custom-emoji";
import type { GalleryTagKind } from "@marinara-engine/shared";
import { galleryImageUploadForm, type GalleryImageUploadInput } from "../lib/gallery-image-upload";
import { commitFolderParent, withPendingParents, type PendingFolderMove } from "../lib/folder-tree";
import { readBlobAsDataUrl } from "../lib/read-file";
import { invalidateChatRecords } from "../lib/chat-keys";
export type { GalleryImageUploadMetadata } from "../lib/gallery-image-upload";

type TrackerCardPaintConfig = Omit<TrackerCardColorConfig, "statIcons">;

function cleanTrackerCardPaintConfig(config: TrackerCardPaintConfig): TrackerCardPaintConfig {
  const paint = cleanTrackerCardColorConfig(config);
  delete paint.statIcons;
  return paint;
}

export const characterKeys = {
  all: ["characters"] as const,
  list: () => [...characterKeys.all, "list"] as const,
  schedules: () => [...characterKeys.list(), "schedules"] as const,
  listWithBuiltIns: () => [...characterKeys.all, "list", "with-built-ins"] as const,
  page: (
    includeBuiltIn: boolean,
    search: string,
    sort: string,
    favoriteFilter: string,
    filters: {
      tags?: string[];
      excludeTags?: string[];
      folder?: string;
      tagMatch?: "all";
      tagMode?: "all" | "any";
      untagged?: boolean;
      searchIn?: "names" | "descriptions";
    } = {},
  ) => [...characterKeys.list(), "page", includeBuiltIn, search, sort, favoriteFilter, filters] as const,
  summariesRoot: () => [...characterKeys.all, "summaries"] as const,
  summaries: (idsKey: string) => [...characterKeys.all, "summaries", idsKey] as const,
  detail: cardDetailKey,
  versions: (id: string) => [...characterKeys.detail(id), "versions"] as const,
  gallery: cardGalleryKeys.character,
  galleryBackgrounds: () => cardGalleryKeys.characterBackgrounds,
  galleryClips: (id: string) => [...cardGalleryKeys.character(id), "clips"] as const,
  personaGallery: cardGalleryKeys.persona,
  personaGalleryClips: (id: string) => [...cardGalleryKeys.persona(id), "clips"] as const,
  cardFieldChats: (kind: string, entityId: string | null) => ["card-field-chats", kind, entityId] as const,
  characterCallVideos: (id: string) => ["conversation-calls", "character-videos", id] as const,
  personaCallVideos: (id: string) => ["conversation-calls", "persona-videos", id] as const,
  personas: personaCacheKeys.list,
  personaPages: () => [...characterKeys.personas, "page"] as const,
  personaDetail: personaCacheKeys.detail,
  personaVersions: (id: string) => [...characterKeys.personaDetail(id), "versions"] as const,
  groups: ["character-groups"] as const,
  personaGroups: ["persona-groups"] as const,
};

export type CharacterSummary = {
  id: string;
  name: string;
  avatarUrl: string | null;
  avatarCrop?: unknown;
  conversationStatus?: string;
};

// Characters

type UseCharactersOptions =
  | boolean
  | {
      enabled?: boolean;
      includeBuiltIn?: boolean;
    };

function characterListQuery(includeBuiltIn: boolean) {
  return {
    queryKey: includeBuiltIn ? characterKeys.listWithBuiltIns() : characterKeys.list(),
    // #9114: the route answers one page at a time (a single response of the whole library passed V8's string
    // ceiling on a large library), so the list is drained page by page. The callers see the same full array.
    queryFn: () => fetchAllCharacterPages({ includeBuiltIn }),
    ...LIBRARY_LIST_QUERY_OPTIONS,
  };
}

export function useCharacters(options: UseCharactersOptions = true) {
  const enabled = typeof options === "boolean" ? options : (options.enabled ?? true);
  const includeBuiltIn = typeof options === "object" ? options.includeBuiltIn === true : false;

  return useQuery({ ...characterListQuery(includeBuiltIn), enabled });
}

export function useCharacterPages(options: {
  enabled?: boolean;
  includeBuiltIn?: boolean;
  search?: string;
  sort?: string;
  favoriteFilter?: string;
  /** Included tags. Sent to the server so filters cover cards that are not loaded yet. */
  tags?: string[];
  tagMode?: "all" | "any";
  excludeTags?: string[];
  /** A folder id, or "none" for cards that are in no folder. */
  folder?: string;
  /** "all": cards need every tag in `tags` (default: any of them). */
  tagMatch?: "all";
  /** Only cards without tags. */
  untagged?: boolean;
  /**
   * "names": the search looks at names, other names and tags only (not the card text); "descriptions" also looks at
   * the description, summary and Creator's Notes.
   */
  searchIn?: "names" | "descriptions";
}) {
  const enabled = options.enabled ?? true;
  const includeBuiltIn = options.includeBuiltIn === true;
  const search = (options.search ?? "").trim();
  const sort = options.sort ?? "";
  const favoriteFilter = options.favoriteFilter ?? "";

  return useInfiniteQuery({
    queryKey: characterKeys.page(includeBuiltIn, search, sort, favoriteFilter, {
      tags: options.tags,
      tagMode: options.tagMode,
      excludeTags: options.excludeTags,
      folder: options.folder,
      tagMatch: options.tagMatch,
      untagged: options.untagged,
      searchIn: options.searchIn,
    }),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({
        limit: String(LIBRARY_PAGE_SIZE),
        offset: String(Number(pageParam) || 0),
      });
      if (includeBuiltIn) params.set("includeBuiltIn", "true");
      if (search) params.set("search", search);
      if (sort) params.set("sort", sort);
      if (favoriteFilter) params.set("favoriteFilter", favoriteFilter);
      for (const tag of options.tags ?? []) params.append("tag", tag);
      if (options.tagMode) params.set("tagMode", options.tagMode);
      for (const tag of options.excludeTags ?? []) params.append("excludeTag", tag);
      if (options.folder) params.set("folder", options.folder);
      if (options.tagMatch) params.set("tagMatch", options.tagMatch);
      if (options.untagged) params.set("untagged", "true");
      if (search && options.searchIn) params.set("searchIn", options.searchIn);
      return api.get<CharacterCatalogPage>(`/characters/catalog?${params.toString()}`, { signal });
    },
    getNextPageParam: getNextPageOffset,
    placeholderData: (previousData) => previousData,
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** One slim response for the virtualized Characters panel, independent of full library pages. */
export function useCharacterPanelCatalog(options: {
  search: string;
  sort: string;
  favoriteFilter: string;
  tags: string[];
  tagMode?: "all" | "any";
  excludeTags: string[];
  /** A folder id or several comma-separated (their own cards), "none" (cards in no folder) or "any". */
  folder: string;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: [...characterKeys.list(), "catalog", "summary", options] as const,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ view: "summary", folder: options.folder });
      if (options.search) params.set("search", options.search);
      if (options.sort) params.set("sort", options.sort);
      if (options.favoriteFilter) params.set("favoriteFilter", options.favoriteFilter);
      for (const tag of options.tags) params.append("tag", tag);
      if (options.tagMode) params.set("tagMode", options.tagMode);
      for (const tag of options.excludeTags) params.append("excludeTag", tag);
      return api.get<CharacterCatalogSummaryPage>(`/characters/catalog?${params.toString()}`, { signal });
    },
    enabled: options.enabled ?? true,
    // Opening or closing one of several open folders (#10402) keeps the others' cards on screen while it loads.
    placeholderData: (previousData) => previousData,
    staleTime: 5 * 60_000,
  });
}

/** Every character as a slim catalog row. The summary view ignores paging, so one response holds the whole library. */
export async function fetchAllCharacterCatalog(signal?: AbortSignal, includeBuiltIn = false) {
  const params = new URLSearchParams({ view: "summary" });
  if (includeBuiltIn) params.set("includeBuiltIn", "true");
  return (await api.get<CharacterCatalogSummaryPage>(`/characters/catalog?${params}`, { signal })).items;
}

/** Compact character rows for surfaces that need search and navigation only. */
export function useAllCharacterCatalog(enabled = true) {
  return useQuery({
    queryKey: [...characterKeys.list(), "catalog", "all"] as const,
    queryFn: ({ signal }) => fetchAllCharacterCatalog(signal),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** Shown by the catalog when a card has no summary, creator notes or description. */
const CATALOG_EMPTY_SUMMARY = "No creator notes yet.";

/** A summary catalog entry in the shape of a full character row, holding only what lists read. */
function catalogEntryToCharacterRow(entry: CharacterCatalogSummaryEntry) {
  const extensions: Record<string, unknown> = { fav: entry.favorite, nameAliases: entry.nameAliases };
  if (entry.nameColor) extensions.nameColor = entry.nameColor;
  if (entry.avatarCrop) extensions.avatarCrop = entry.avatarCrop;
  return {
    id: entry.id,
    hasOnboarding: entry.hasOnboarding,
    comment: entry.comment,
    avatarPath: entry.avatarPath,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    data: {
      name: entry.name,
      summary: entry.summary === CATALOG_EMPTY_SUMMARY ? "" : entry.summary,
      tags: entry.tags,
      creator: entry.creator,
      character_version: entry.version,
      extensions,
    },
  };
}

/**
 * Every character as light rows (name, short summary, tags, picture), shaped like `useCharacters()` rows. For
 * search, pickers and name lookups: `useCharacters()` downloads every card's whole text page by page (several MB
 * for a large library, seconds on a tablet), and these surfaces never read it. Never use it to read card text.
 */
export function useCharacterListRows(options: { enabled?: boolean; includeBuiltIn?: boolean } = {}) {
  // One download for both kinds of caller: the built-in Professor Mari is the only difference, so the list without
  // her is the full list minus her. Opening a chat fetched the whole catalog twice, once each way (QC Dec 1 #24).
  return useQuery({
    queryKey: [...characterKeys.list(), "catalog", "rows", true] as const,
    // Drains every catalog page: one page holds at most LIBRARY_PAGE_SIZE characters.
    queryFn: async ({ signal }) => (await fetchAllCharacterCatalog(signal, true)).map(catalogEntryToCharacterRow),
    select: options.includeBuiltIn === true ? undefined : withoutBuiltInCharacters,
    enabled: options.enabled ?? true,
    staleTime: 5 * 60_000,
  });
}

function withoutBuiltInCharacters<T extends { id: string }>(rows: T[]): T[] {
  return rows.filter((row) => row.id !== PROFESSOR_MARI_ID);
}

/**
 * Ids of the characters whose description, summary or Creator's Notes hold the search (names and tags too), read from
 * the server's catalog so the pickers search what the card says without loading every card's text.
 */
export function useCharacterDescriptionMatches(search: string, enabled = true) {
  const query = search.trim();
  return useQuery({
    queryKey: [...characterKeys.list(), "catalog", "description-matches", query] as const,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ view: "summary", search: query, searchIn: "descriptions" });
      const page = await api.get<CharacterCatalogSummaryPage>(`/characters/catalog?${params.toString()}`, { signal });
      return new Set(page.items.map((item) => item.id));
    },
    // Until it answers, the list shows what its own rows match (an older search's matches could be wrong).
    enabled: enabled && query.length > 0,
    staleTime: 5 * 60_000,
  });
}

/** Every tag in the library, so filter chips do not depend on loaded pages. */
export function useCharacterCatalogTags() {
  return useQuery({
    queryKey: [...characterKeys.list(), "catalog", "tags"] as const,
    queryFn: ({ signal }) => api.get<string[]>("/characters/catalog/tags", { signal }),
    staleTime: 5 * 60_000,
  });
}

/** Every tag with its card count, and the untagged and favourite counts, for a tag selector over the whole library. */
export function useCharacterCatalogTagCounts(enabled = true) {
  return useQuery({
    queryKey: [...characterKeys.list(), "catalog", "tag-counts"] as const,
    queryFn: ({ signal }) => api.get<CharacterCatalogTagCounts>("/characters/catalog/tag-counts", { signal }),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function flattenCharacterPages(data: { pages?: Array<PaginatedList<Record<string, unknown>>> } | undefined) {
  return flattenPaginatedItems(data?.pages);
}

/** Every character, page by page (#9114: the route answers one page at a time). */
export function fetchAllCharacterPages<T = Record<string, unknown>>(
  options: {
    includeBuiltIn?: boolean;
    search?: string;
    sort?: string;
    /** Which card library to list; the route defaults to the character library. */
    library?: CardLibrary;
  } = {},
) {
  const includeBuiltIn = options.includeBuiltIn === true;
  const search = (options.search ?? "").trim();
  const sort = options.sort ?? "";

  // ponytail: the drain walks by offset, so a card deleted or restamped while it runs can shift the pages under it.
  // A repeat cannot happen (the ids are deduplicated below); a card skipped by a shift is picked up by the next
  // refetch. The ceiling is that one mid-load write, and the upgrade path is a keyset cursor on updatedAt + id.
  return collectAllPaginatedItems<T>((offset) => {
    const params = new URLSearchParams({
      limit: String(LIBRARY_PAGE_SIZE),
      offset: String(offset),
    });
    if (includeBuiltIn) params.set("includeBuiltIn", "true");
    if (search) params.set("search", search);
    if (sort) params.set("sort", sort);
    if (options.library) params.set("library", options.library);
    return api.get<PaginatedList<T>>(`/characters?${params.toString()}`);
  }).then((rows) => {
    const seen = new Set<unknown>();
    return rows.filter((row) => {
      const id = (row as { id?: unknown }).id;
      return seen.has(id) ? false : (seen.add(id), true);
    });
  });
}

export function useCharacterSummaries(ids: string[], enabled = true) {
  const uniqueIds = Array.from(new Set(ids.filter((id) => id.trim().length > 0))).sort();
  const idsKey = uniqueIds.join(",");

  return useQuery({
    queryKey: characterKeys.summaries(idsKey),
    queryFn: () => api.post<CharacterSummary[]>("/characters/summaries", { ids: uniqueIds }),
    enabled: enabled && uniqueIds.length > 0,
    placeholderData: (previousData) => previousData,
    staleTime: 5 * 60_000,
  });
}

export function useCharacter(id: string | null) {
  return useQuery({
    queryKey: characterKeys.detail(id ?? ""),
    queryFn: () => api.get(`/characters/${id}`),
    enabled: !!id,
    staleTime: 5 * 60_000,
  });
}

export function useCreateCharacter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => api.post<{ id?: string } | undefined>("/characters", data),
    onSuccess: (created) => {
      noteMadeInIntroduction("character", created?.id);
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.summariesRoot() });
      void trackAchievementEvent("library_changed")
        .finally(() => qc.invalidateQueries({ queryKey: achievementKeys.all }))
        .catch(() => undefined);
    },
  });
}

export function useUpdateCharacter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      trackerCardPaint,
      ...data
    }: {
      id: string;
      data?: Record<string, unknown>;
      avatarPath?: string;
      comment?: string;
      versionSource?: string;
      versionReason?: string;
      skipVersionSnapshot?: boolean;
      /** A deliberate Save: the only edit that raises the card's version number. */
      bumpVersion?: boolean;
      trackerCardPaint?: TrackerCardPaintConfig;
    }) =>
      trackerCardPaint !== undefined
        ? api.patch(`/characters/${id}/tracker-card-colors`, {
            paint: cleanTrackerCardPaintConfig(trackerCardPaint),
          })
        : api.patch(`/characters/${id}`, data),
    onSuccess: (updatedCharacter, variables) => reconcileUpdatedCard(qc, updatedCharacter, variables.id),
  });
}

/**
 * Adopts the answer of a card write (`PATCH /characters/:id` or its tracker colours) in either library. A persona
 * card also refreshes the persona caches, which about 20 readers use and Agents packages mirror. Returned to
 * `onSuccess`, so a caller that awaits the save finds them settled.
 */
export async function reconcileUpdatedCard(qc: QueryClient, updatedCharacter: unknown, requestedId: string) {
  const updatedRow = isJsonRecord(updatedCharacter) ? updatedCharacter : null;
  const updatedId = typeof updatedRow?.id === "string" ? updatedRow.id : requestedId;
  const persona = updatedRow?.library === "persona";
  if (updatedRow) {
    // The editor can reopen before the list refreshes. Keep the saved week without retaining the whole card.
    const schedules = persona ? personaCacheKeys.cardRows : characterKeys.schedules();
    if (updatedRow.data && qc.getQueryState(schedules)) {
      await qc.cancelQueries({ queryKey: schedules, exact: true });
      qc.setQueryData<Record<string, unknown>[]>(schedules, (rows) =>
        rows?.map((row) => {
          if (row.id !== updatedId) return row;
          const { name, extensions } = parseCardData(updatedRow.data);
          return {
            id: updatedId,
            name: typeof name === "string" && name.trim() ? name.trim() : row.name,
            avatarPath: updatedRow.avatarPath ?? null,
            extensions: { avatarCrop: extensions.avatarCrop ?? null, ...cardScheduleFields(extensions) },
          };
        }),
      );
    }
    if (!persona) {
      qc.setQueryData<unknown[] | undefined>(characterKeys.list(), (old) => {
        if (!Array.isArray(old)) return old;

        return old.map((character) => {
          if (!isJsonRecord(character) || character.id !== updatedId) return character;
          return { ...character, ...updatedRow };
        });
      });
    }
    qc.setQueryData(characterKeys.detail(updatedId), (old: unknown) => {
      if (!isJsonRecord(old)) return updatedRow;
      return { ...old, ...updatedRow };
    });
  }
  qc.invalidateQueries({ queryKey: characterKeys.summariesRoot() });
  qc.invalidateQueries({ queryKey: characterKeys.detail(updatedId) });
  qc.invalidateQueries({ queryKey: characterKeys.versions(updatedId) });
  if (persona) {
    await syncCachedPersona(qc, personaViewOfCard(updatedRow as unknown as Character));
    void invalidatePersonaPages(qc);
    void invalidatePersonaVersions(qc, updatedId);
    return;
  }
  qc.invalidateQueries({ queryKey: characterKeys.list() });
  // A chat may play this card as its persona after a move to Characters (#10015).
  qc.invalidateQueries({ queryKey: personaCacheKeys.inChat(updatedId), exact: true });
}

export type CharacterConvoProfileTarget = "aboutMe" | "behavior";

export interface CharacterConvoProfileDraft {
  name?: string;
  description?: string;
  personality?: string;
  scenario?: string;
  backstory?: string;
  appearance?: string;
  mes_example?: string;
  convoDisplayName?: string;
  aboutMe?: string;
  behavior?: string;
}

/** Generates one Conversation profile field from the current character card draft. */
export function useGenerateCharacterConvoProfile() {
  return useMutation({
    mutationFn: ({
      id,
      target,
      draft,
    }: {
      id: string;
      target: CharacterConvoProfileTarget;
      draft: CharacterConvoProfileDraft;
    }) =>
      api.post<{ text: string }>(`/characters/${encodeURIComponent(id)}/convo-profile/generate`, {
        target,
        draft,
        debugMode: useUIStore.getState().debugMode,
      }),
  });
}

export function useUploadAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      avatar,
      data,
    }: {
      id: string;
      avatar: string;
      /** Card fields saved with the picture; an `extensions.avatarCrop` here frames the new picture. */
      data?: Omit<Partial<CharacterData>, "extensions"> & { extensions?: Partial<CharacterData["extensions"]> };
    }) => api.post(`/characters/${id}/avatar`, { avatar, ...(data ? { data } : {}) }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.summariesRoot() });
      qc.invalidateQueries({ queryKey: characterKeys.detail(variables.id) });
    },
  });
}

export function useRemoveAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/characters/${id}/avatar`),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.summariesRoot() });
      qc.invalidateQueries({ queryKey: characterKeys.detail(id) });
    },
  });
}

export function useDeleteCharacter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/characters/${id}`),
    onSuccess: (_data, id) => {
      forgetDeletedEditorItem("character", id);
      closeSpriteGeneratorsFor(id);
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.summariesRoot() });
      qc.invalidateQueries({ queryKey: characterKeys.groups });
      // The server takes the card out of every chat's members and Game party.
      invalidateChatRecords(qc);
      // Its scoped regex scripts are deleted with it.
      qc.invalidateQueries({ queryKey: regexKeys.all });
    },
  });
}

export function useDuplicateCharacter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/characters/${id}/duplicate`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.summariesRoot() });
    },
  });
}

// Character Sprites

export interface SpriteInfo {
  expression: string;
  filename: string;
  url: string;
  label?: string;
  folderId?: string | null;
  folderName?: string | null;
}

export type SpriteCleanupEngine = "auto" | "backgroundremover" | "builtin";

export interface SpriteCapabilities {
  imageProcessingAvailable: boolean;
  spriteGenerationAvailable: boolean;
  backgroundRemovalAvailable: boolean;
  reason: string | null;
  backgroundRemover?: {
    engine: SpriteCleanupEngine;
    installed: boolean;
    command: string | null;
    source: "env" | "local" | "path" | null;
    runtimeDir: string;
    reason: string | null;
  };
}

export interface SpriteCleanupResult {
  processed: number;
  failed: Array<{ expression: string; error: string }>;
  backupId?: string | null;
  engine?: SpriteCleanupEngine;
  backgroundRemoverProcessed?: number;
  builtinProcessed?: number;
  sprites: SpriteInfo[];
  error?: string;
}

export interface SpriteCleanupRestoreResult {
  restored: number;
  failed: Array<{ expression: string; error: string }>;
  sprites: SpriteInfo[];
  error?: string;
}

/** A gallery picture of either library; the server adds the owner id (`characterId` or `personaId`). */
export interface CardGalleryImage {
  id: string;
  sourceChatImageId?: string | null;
  variantGroupId?: string | null;
  variantSelected?: number;
  generation?: string | null;
  filePath: string;
  prompt: string;
  provider: string;
  model: string;
  width: number | null;
  height: number | null;
  customKind: GalleryTagKind | null;
  customName: string | null;
  description?: string | null;
  createdAt: string;
  url: string;
  /** Clean up kept the picture this image had before, so "Undo clean up" can put it back. */
  hasCleanUpOriginal?: boolean;
}

export interface CharacterGalleryImage extends CardGalleryImage {
  characterId: string;
}

export interface CharacterGalleryClip {
  id: string;
  source: "conversation-call" | "conversation-call-custom" | "game-scene" | "scene-video" | "uploaded-video";
  label: string;
  prompt: string;
  status: "ready" | "generating" | "error" | "missing";
  url: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  origin?: "generated" | "uploaded" | null;
  durationSeconds: number | null;
  trimStartSeconds?: number | null;
  trimEndSeconds?: number | null;
  aspectRatio: string;
  provider: string;
  model: string;
  chatId: string | null;
  chatName: string | null;
  clipKind: string | null;
}

export interface CharacterGalleryClipsResponse {
  clips: CharacterGalleryClip[];
  callVideoGenerating: boolean;
}

export type CharacterGalleryClipUploadInput = {
  file: File;
  label?: string | null;
  kind?: string | null;
};

export type CharacterCallVideoGenerationInput = {
  clipKind?: string | null;
  clipKinds?: string[] | null;
  clipCount?: number | null;
  connectionId?: string | null;
  includeAvatarReference?: boolean;
  customClip?: {
    label: string;
    prompt: string;
  } | null;
};

export const spriteKeys = {
  list: (characterId: string) => ["sprites", characterId] as const,
  catalog: (characterId: string) => ["sprites", characterId, "catalog"] as const,
  capabilities: () => ["sprites", "capabilities"] as const,
};

export function useSpriteCapabilities() {
  return useQuery({
    queryKey: spriteKeys.capabilities(),
    queryFn: () => api.get<SpriteCapabilities>("/sprites/capabilities"),
    enabled: !RUNS_ON_PHONE, // Nothing there draws a sprite or cuts out a background, so nothing asks.
    staleTime: 5 * 60_000,
  });
}

export function useCharacterSprites(characterId: string | null) {
  return useQuery({
    queryKey: spriteKeys.list(characterId ?? ""),
    queryFn: () => api.get<SpriteInfo[]>(`/sprites/${characterId}`),
    enabled: !!characterId,
  });
}

export function useSpriteCatalog(characterId: string | null) {
  return useQuery({
    queryKey: spriteKeys.catalog(characterId ?? ""),
    queryFn: () => api.get<CharacterSpriteCatalog>(`/sprites/${characterId}/catalog`),
    enabled: !!characterId,
  });
}

export function useMutateSpriteCatalog(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ method, path, body }: { method: "post" | "patch" | "delete"; path: string; body?: unknown }) =>
      api[method]<CharacterSpriteCatalog>(`/sprites/${characterId}/${path}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: spriteKeys.list(characterId) });
    },
  });
}

/** The expression a sprite file imports as: its name without the extension or the character's name in front. */
export function spriteLabelForFile(fileName: string, nameHints: readonly string[], fullBody = false) {
  const handle = fileName.replace(/\.[^.]+$/u, "");
  return normalizeSpriteExpressionLabel(stripSpriteNamePrefix(handle, nameHints), { fullBody });
}

export function useImportSpriteFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      characterId,
      files,
      folderId,
      preserveFolders,
      fullBody,
      onProgress,
      nameHints = [],
    }: {
      characterId: string;
      files: File[];
      folderId: string | null;
      preserveFolders: boolean;
      fullBody: boolean;
      onProgress: (progress: { done: number; total: number }) => void;
      /** The character's names: "wren-happy.png" on Wren becomes the expression "happy" (Nov 30 panel p3-06). */
      nameHints?: readonly string[];
    }) => {
      const manifestFile = files.find((file) => file.name === "catalog.json");
      const manifest = manifestFile
        ? await manifestFile
            .text()
            .then((text) => spriteCatalogSchema.parse(JSON.parse(text)))
            .catch(() => null)
        : null;
      let catalog = await api.get<CharacterSpriteCatalog>(`/sprites/${characterId}/catalog`);
      async function getFolder(
        name: string,
        category: "expressions" | "full-body" = fullBody ? "full-body" : "expressions",
      ) {
        name = name.trim();
        const existing = catalog.folders.find(
          (folder) => folder.name.toLowerCase() === name.toLowerCase() && folder.category === category,
        );
        if (existing) return existing.id;
        catalog = await api.post<CharacterSpriteCatalog>(`/sprites/${characterId}/folders`, {
          name,
          category,
        });
        return catalog.folders.find((folder) => folder.name === name && folder.category === category)!.id;
      }
      if (manifest && preserveFolders)
        for (const folder of manifest.folders) if (folder.category) await getFolder(folder.name, folder.category);
      const images = files.filter(isSpriteImageFile);
      let imported = 0,
        failed = 0;
      let firstError: string | undefined;
      onProgress({ done: 0, total: images.length });
      for (const [index, file] of images.entries()) {
        try {
          const handle = file.name.replace(/\.[^.]+$/u, "");
          const metadata = manifest && Object.hasOwn(manifest.sprites, handle) ? manifest.sprites[handle] : undefined;
          let destination = folderId;
          if (preserveFolders) {
            if (metadata) {
              const sourceFolder = manifest?.folders.find((folder) => folder.id === metadata.folderId);
              destination = sourceFolder
                ? await getFolder(sourceFolder.name, metadata.label.startsWith("full_") ? "full-body" : "expressions")
                : null;
            } else {
              const parts = file.webkitRelativePath.split("/").slice(0, -1);
              if (parts.length) destination = await getFolder(parts.join(" / ").slice(0, 100));
            }
          }
          const image = await readBlobAsDataUrl(file);
          await api.post(`/sprites/${characterId}`, {
            expression: metadata?.label ?? spriteLabelForFile(file.name, nameHints, fullBody),
            image,
            folderId: destination,
          });
          imported++;
        } catch (error) {
          failed++;
          firstError ??= error instanceof Error ? error.message : String(error);
        }
        onProgress({ done: index + 1, total: images.length });
      }
      return { imported, failed, firstError, catalogIgnored: Boolean(manifestFile && !manifest) };
    },
    onSuccess: (_result, input) => qc.invalidateQueries({ queryKey: spriteKeys.list(input.characterId) }),
    onError: (_error, input) => qc.invalidateQueries({ queryKey: spriteKeys.list(input.characterId) }),
  });
}

/**
 * Fetch the small, bounded set of sprite lists used by Home's recent-chat
 * previews without coupling the feed contract to filesystem-backed assets.
 */
const MAX_HOME_SPRITE_PREVIEWS = 6;

export function useCharacterSpritePreviews(characterIds: string[]) {
  const uniqueIds = useMemo(
    () =>
      Array.from(new Set(characterIds.filter((id) => id.trim().length > 0)))
        .sort()
        .slice(0, MAX_HOME_SPRITE_PREVIEWS),
    [characterIds],
  );
  const queries = useQueries({
    queries: uniqueIds.map((characterId) => ({
      queryKey: spriteKeys.list(characterId),
      queryFn: () => api.get<SpriteInfo[]>(`/sprites/${characterId}`),
      staleTime: 5 * 60_000,
    })),
  });

  return useMemo(() => {
    const previews = new Map<string, SpriteInfo[]>();
    uniqueIds.forEach((characterId, index) => {
      previews.set(characterId, queries[index]?.data ?? []);
    });
    return previews;
  }, [queries, uniqueIds]);
}

export function useUploadSprite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      characterId,
      expression,
      image,
      folderId,
    }: {
      characterId: string;
      expression: string;
      image: string;
      folderId?: string | null;
    }) =>
      api.post<SpriteInfo>(`/sprites/${characterId}`, {
        expression,
        image,
        ...(folderId !== undefined ? { folderId } : {}),
      }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: spriteKeys.list(variables.characterId) });
    },
  });
}

export function useDeleteSprite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ characterId, expression }: { characterId: string; expression: string }) =>
      api.delete(`/sprites/${characterId}/${expression}`),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: spriteKeys.list(variables.characterId) });
    },
  });
}

export function useRenameSprite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      characterId,
      expression,
      nextExpression,
    }: {
      characterId: string;
      expression: string;
      nextExpression: string;
    }) =>
      api.patch<SpriteInfo>(`/sprites/${characterId}/${encodeURIComponent(expression)}`, {
        expression: nextExpression,
      }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: spriteKeys.list(variables.characterId) });
    },
  });
}

export function useExportSprites() {
  return useMutation({
    mutationFn: ({
      characterId,
      expressions,
      folderName,
    }: {
      characterId: string;
      expressions: string[];
      folderName: string;
    }) => api.downloadPost(`/sprites/${characterId}/export`, { expressions, folderName }, `${folderName}.zip`),
  });
}

export function useCleanupSavedSprites() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      characterId,
      expressions,
      cleanupStrength = 35,
      engine = "auto",
    }: {
      characterId: string;
      expressions?: string[];
      cleanupStrength?: number;
      engine?: SpriteCleanupEngine;
    }) =>
      api.post<SpriteCleanupResult>(`/sprites/${characterId}/cleanup-saved`, { expressions, cleanupStrength, engine }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: spriteKeys.list(variables.characterId) });
    },
  });
}

export function useRestoreSpriteCleanupBackup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ characterId, backupId }: { characterId: string; backupId: string }) =>
      api.post<SpriteCleanupRestoreResult>(`/sprites/${characterId}/cleanup-restore`, { backupId }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: spriteKeys.list(variables.characterId) });
    },
  });
}

export function useCharacterGalleryImages(characterId: string | null) {
  return useCardGalleryImages<CharacterGalleryImage>("character", characterId);
}

/**
 * Chat-wide gallery filename index for card://self fallback resolution: which
 * chat character owns which gallery filenames, in chat order. Only fetches for
 * group chats (2+ characters) — with a single character the speaker-first
 * rewrite already covers everything. Shares the per-character gallery cache
 * with the editor. Identity is stable between refetches so render memos that
 * depend on it don't churn.
 */
export function useChatGalleryFilenameIndex(characterIds: string[] | undefined): ChatGalleryIndex | null {
  const ids = useMemo(() => characterIds ?? [], [characterIds]);
  const enabled = ids.length >= 2;
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: characterKeys.gallery(id),
      queryFn: () => api.get<CharacterGalleryImage[]>(`/characters/${id}/gallery`),
      enabled,
      staleTime: 5 * 60_000,
    })),
  });
  const idsKey = ids.join(",");
  const dataFingerprint = results.map((r) => r.dataUpdatedAt).join(",");
  return useMemo(() => {
    if (!enabled) return null;
    const byCharacter = new Map<string, Set<string>>();
    let any = false;
    ids.forEach((id, i) => {
      const data = results[i]?.data;
      if (!data) return;
      any = true;
      byCharacter.set(id, new Set(data.map((img) => img.filePath.split("/").pop() ?? "").filter(Boolean)));
    });
    return any ? { order: [...ids], byCharacter } : null;
    // ids/results are captured via idsKey/dataFingerprint so the index identity
    // stays stable between refetches (render memos depend on it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, idsKey, dataFingerprint]);
}

// Card media: gallery images, videos and call clips
// Characters and personas are one stored card, but each library keeps its own media routes and caches (the
// persona gallery is its own storage). These hooks pick both by library, so one gallery component serves either
// editor. The older per-library hook names below are thin wrappers over them.

/** Some of a gallery upload's files failed; the ones that uploaded stay. The UI translates `failedCount`. */
export class CardGalleryUploadError extends Error {
  constructor(
    readonly failedCount: number,
    readonly limitMessage?: string,
  ) {
    super(failedCount === 1 ? "One image failed to upload." : `${failedCount} images failed to upload.`);
    this.name = "CardGalleryUploadError";
  }
}

function cardRoute(library: CardLibrary, id: string) {
  return library === "persona" ? `/characters/personas/${id}` : `/characters/${id}`;
}

export function cardGalleryKey(library: CardLibrary, id: string) {
  return library === "persona" ? characterKeys.personaGallery(id) : characterKeys.gallery(id);
}

export function cardGalleryClipsKey(library: CardLibrary, id: string) {
  return library === "persona" ? characterKeys.personaGalleryClips(id) : characterKeys.galleryClips(id);
}

function cardCallVideosKey(library: CardLibrary, id: string) {
  return library === "persona" ? characterKeys.personaCallVideos(id) : characterKeys.characterCallVideos(id);
}

/** The Clean up button's replace route for one picture. */
export function cardGalleryReplacePath(library: CardLibrary, id: string, imageId: string) {
  return `${cardRoute(library, id)}/gallery/${imageId}/replace`;
}

function invalidateCardGallery(qc: QueryClient, library: CardLibrary, id: string) {
  qc.invalidateQueries({ queryKey: cardGalleryKey(library, id) });
  // Only character pictures feed the background library.
  if (library === "character") qc.invalidateQueries({ queryKey: characterKeys.galleryBackgrounds() });
}

function invalidateCardClips(qc: QueryClient, library: CardLibrary, id: string, { callVideos = true } = {}) {
  qc.invalidateQueries({ queryKey: cardGalleryClipsKey(library, id) });
  if (callVideos) qc.invalidateQueries({ queryKey: cardCallVideosKey(library, id) });
}

export function useCardGalleryImages<T extends CardGalleryImage = CardGalleryImage>(
  library: CardLibrary,
  id: string | null,
) {
  return useQuery({
    queryKey: cardGalleryKey(library, id ?? ""),
    queryFn: () => api.get<T[]>(`${cardRoute(library, id ?? "")}/gallery`),
    enabled: !!id,
    staleTime: 5 * 60_000,
  });
}

export function useUploadCardGalleryImage<T extends CardGalleryImage = CardGalleryImage>(
  library: CardLibrary,
  id: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: GalleryImageUploadInput) => {
      const files = Array.isArray(input) ? input : input.files;
      const metadata = Array.isArray(input) ? undefined : input;
      const uploads = await Promise.allSettled(
        files.map((file) =>
          api.upload<T>(`${cardRoute(library, id)}/gallery/upload`, galleryImageUploadForm(file, metadata)),
        ),
      );

      const successfulUploads = uploads.filter(
        (result): result is PromiseFulfilledResult<Awaited<T>> => result.status === "fulfilled",
      );

      if (successfulUploads.length !== uploads.length) {
        const failedCount = uploads.length - successfulUploads.length;
        for (const result of uploads) {
          if (result.status === "rejected" && result.reason instanceof ApiError && result.reason.status === 413) {
            if (uploads.length === 1) throw result.reason;
            throw new CardGalleryUploadError(failedCount, result.reason.message);
          }
        }
        throw new CardGalleryUploadError(failedCount);
      }

      return successfulUploads.map((result) => result.value);
    },
    onSettled: () => invalidateCardGallery(qc, library, id),
  });
}

export function useDeleteCardGalleryImage(library: CardLibrary, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (imageId: string) => api.delete(`${cardRoute(library, id)}/gallery/${imageId}`),
    onSuccess: () => invalidateCardGallery(qc, library, id),
  });
}

/** The persona route answers with the updated persona (the persona editor adopts it); the character route's answer is unused. */
export function useSetCardGalleryImageAsAvatar<T = unknown>(library: CardLibrary, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (imageId: string) => api.post<T>(`${cardRoute(library, id)}/gallery/${imageId}/avatar`),
    onSuccess: async (updated) => {
      if (library === "persona") {
        const persona = updated as unknown as Persona;
        await syncCachedPersona(qc, persona, { awaitCardRead: true });
        invalidatePersonaPages(qc);
        invalidatePersonaVersions(qc, persona.id);
        return;
      }
      qc.invalidateQueries({ queryKey: characterKeys.detail(id) });
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.listWithBuiltIns() });
    },
  });
}

export function useTagCardGalleryImage<T extends CardGalleryImage = CardGalleryImage>(
  library: CardLibrary,
  id: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ imageId, patch }: { imageId: string; patch: CustomTagPatch }) =>
      api.patch<T>(`${cardRoute(library, id)}/gallery/${imageId}/tag`, patch),
    onSuccess: () => invalidateCardGallery(qc, library, id),
  });
}

export function useCardGalleryClips(library: CardLibrary, id: string | null) {
  return useQuery({
    queryKey: cardGalleryClipsKey(library, id ?? ""),
    queryFn: () => api.get<CharacterGalleryClipsResponse>(`${cardRoute(library, id ?? "")}/gallery/clips`),
    enabled: !!id,
    // Poll while a clip is still generating, so it shows up without a reload.
    refetchInterval: (query) =>
      query.state.data?.callVideoGenerating || query.state.data?.clips.some((clip) => clip.status === "generating")
        ? 15_000
        : false,
    staleTime: 15_000,
  });
}

function cardCallVideosRoute(library: CardLibrary, id: string) {
  return `/conversation-calls/${library === "persona" ? "persona" : "character"}-videos/${id}`;
}

export function useGenerateCardCallVideoClips(library: CardLibrary, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input?: CharacterCallVideoGenerationInput) =>
      api.post(`${cardCallVideosRoute(library, id)}/generate`, {
        debugMode: useUIStore.getState().debugMode,
        ...(input?.clipKind ? { clipKind: input.clipKind } : {}),
        ...(input?.clipKinds?.length ? { clipKinds: input.clipKinds } : {}),
        ...(input?.clipCount ? { clipCount: input.clipCount } : {}),
        ...(input?.connectionId ? { connectionId: input.connectionId } : {}),
        ...(input?.includeAvatarReference === false ? { includeAvatarReference: false } : {}),
      }),
    onSuccess: () => invalidateCardClips(qc, library, id),
  });
}

export function useGenerateCardCustomCallVideoClip(library: CardLibrary, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CharacterCallVideoGenerationInput) => {
      if (!input.customClip?.label.trim() || !input.customClip.prompt.trim()) {
        throw new Error(translate("ui.ui.callclipgenerationmodal.nameAndActionRequired"));
      }
      return api.post(`${cardCallVideosRoute(library, id)}/custom/generate`, {
        debugMode: useUIStore.getState().debugMode,
        label: input.customClip.label.trim(),
        prompt: input.customClip.prompt.trim(),
        ...(input.connectionId ? { connectionId: input.connectionId } : {}),
        ...(input.includeAvatarReference === false ? { includeAvatarReference: false } : {}),
      });
    },
    onSuccess: () => invalidateCardClips(qc, library, id),
  });
}

export function useDeleteCardGalleryClip(library: CardLibrary, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (clipId: string) => api.delete(`${cardRoute(library, id)}/gallery/clips/${encodeURIComponent(clipId)}`),
    onSuccess: () => invalidateCardClips(qc, library, id),
  });
}

export function useUpdateCardGalleryClipTrim(library: CardLibrary, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      clipId,
      trimStartSeconds,
      trimEndSeconds,
    }: {
      clipId: string;
      trimStartSeconds: number | null;
      trimEndSeconds: number | null;
    }) =>
      api.patch(`${cardRoute(library, id)}/gallery/clips/${encodeURIComponent(clipId)}/trim`, {
        trimStartSeconds,
        trimEndSeconds,
      }),
    onSuccess: () => invalidateCardClips(qc, library, id),
  });
}

export function useUploadCardGalleryClip(library: CardLibrary, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, label, kind }: CharacterGalleryClipUploadInput) => {
      const formData = new FormData();
      formData.append("file", file);
      if (label?.trim()) formData.append("label", label.trim());
      if (kind?.trim()) formData.append("kind", kind.trim());
      return api.upload<CharacterGalleryClipsResponse>(`${cardRoute(library, id)}/gallery/clips/upload`, formData);
    },
    onSuccess: () => invalidateCardClips(qc, library, id),
  });
}

export function useUploadCardGalleryVideo(library: CardLibrary, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, label }: CharacterGalleryClipUploadInput) => {
      const formData = new FormData();
      formData.append("file", file);
      if (label?.trim()) formData.append("label", label.trim());
      return api.upload<CharacterGalleryClip>(`${cardRoute(library, id)}/gallery/videos/upload`, formData);
    },
    onSuccess: () => invalidateCardClips(qc, library, id, { callVideos: false }),
  });
}

// Per-library names, kept for the callers that only ever handle one library.

export function useUploadCharacterGalleryImage(characterId: string) {
  return useUploadCardGalleryImage<CharacterGalleryImage>("character", characterId);
}

export type GreetingImageBakeResult = { url: string; file?: string; error?: string };

/** Downloads web images into the character gallery, a few per request; a failed request fails only its own images. */
export function useBakeCharacterGalleryImages(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      urls,
      bakedImages,
    }: {
      urls: string[];
      bakedImages: Array<{ url: string; file: string }>;
    }) => {
      const results: GreetingImageBakeResult[] = [];
      for (let start = 0; start < urls.length; start += GREETING_IMAGE_BAKE_MAX_PER_REQUEST) {
        const batch = urls.slice(start, start + GREETING_IMAGE_BAKE_MAX_PER_REQUEST);
        try {
          const response = await api.post<{ results: GreetingImageBakeResult[] }>(
            `/characters/${characterId}/gallery/bake`,
            {
              urls: batch,
              bakedImages: bakedImages
                .filter((entry) => batch.includes(entry.url))
                .slice(0, GREETING_IMAGE_BAKE_MAX_PER_REQUEST),
            },
          );
          results.push(...response.results);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          results.push(...batch.map((url) => ({ url, error: message })));
        }
      }
      return results;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: characterKeys.gallery(characterId) });
      qc.invalidateQueries({ queryKey: characterKeys.galleryBackgrounds() });
    },
  });
}

export function useSetCharacterGalleryImageAsAvatar(characterId: string) {
  return useSetCardGalleryImageAsAvatar("character", characterId);
}

export function useTagCharacterGalleryImage(characterId: string) {
  return useTagCardGalleryImage<CharacterGalleryImage>("character", characterId);
}

// Persona Gallery

export interface PersonaGalleryImage extends CardGalleryImage {
  personaId: string;
}

export function usePersonaGalleryImages(personaId: string | null) {
  return useCardGalleryImages<PersonaGalleryImage>("persona", personaId);
}

export function useUploadPersonaGalleryImage(personaId: string) {
  return useUploadCardGalleryImage<PersonaGalleryImage>("persona", personaId);
}

export function useSetPersonaGalleryImageAsAvatar(personaId: string) {
  return useSetCardGalleryImageAsAvatar<Persona>("persona", personaId);
}

export function useTagPersonaGalleryImage(personaId: string) {
  return useTagCardGalleryImage<PersonaGalleryImage>("persona", personaId);
}

// Personas

type PersonaSheetUpdateFields = {
  characterSheetImageId?: string | null;
  useCharacterSheetAsReference?: boolean;
  /** Chat assignment edits are not authored revisions. */
  skipVersionSnapshot?: boolean;
};

type PersonaTrackerPortrait = {
  portraitFocusX: number;
  portraitFocusY: number;
  portraitZoom: number;
};

type PersonaUpdateMutationInput = { id: string; bumpVersion?: boolean } & PersonaUpdateInput & PersonaSheetUpdateFields;

type PersonaTrackerCardMutationInput = {
  id: string;
  keepalive?: boolean;
} & (
  | {
      trackerCardPaint: TrackerCardPaintConfig;
      trackerCardPortrait?: never;
    }
  | {
      trackerCardPaint?: never;
      trackerCardPortrait: PersonaTrackerPortrait;
    }
);

function invalidatePersonaPages(qc: QueryClient) {
  return qc.invalidateQueries({ queryKey: characterKeys.personaPages() });
}

function invalidatePersonaVersions(qc: QueryClient, id: string) {
  return qc.invalidateQueries({ queryKey: characterKeys.personaVersions(id), exact: true });
}

/**
 * Every persona, read as cards from the persona library (#10015) and shown as the flat `Persona` the
 * persona routes answer (`personaViewOfCard` is the same projection the server uses). Most recently updated
 * first.
 */
export async function fetchPersonaList(): Promise<Persona[]> {
  const cards = await fetchAllCharacterPages<Character>({ library: "persona" });
  return cards.map(personaViewOfCard);
}

/**
 * One persona card as the flat `Persona`. A card filed in the character library answers 404, as the persona route
 * did, unless `inChat`: a chat's own persona stays its player after the card moved to Characters (#10015).
 */
export async function fetchPersona(id: string, options: { inChat?: boolean } = {}): Promise<Persona> {
  const card = await api.get<Character>(`/characters/${encodeURIComponent(id)}`);
  if (card.library !== "persona" && !options.inChat) throw new ApiError(404, "Persona not found");
  return personaViewOfCard(card);
}

const personaListQuery = {
  queryKey: characterKeys.personas,
  queryFn: fetchPersonaList,
  ...LIBRARY_LIST_QUERY_OPTIONS,
};

export function usePersonas(enabled = true) {
  return useQuery({ ...personaListQuery, enabled });
}

/** Shared time reads every card's links, including links owned by a card filed as a persona. */
export function useScheduleCards(enabled = true, library: CardLibrary = "character") {
  return useQuery({
    queryKey: library === "persona" ? personaCacheKeys.cardRows : characterKeys.schedules(),
    queryFn: ({ signal }) =>
      api.get<Record<string, unknown>[]>(`/characters/catalog/schedules?library=${library}`, { signal }),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/**
 * Waits for the character and persona lists while they are still loading (right after the page
 * opens), so a sent message fills {{char}} and {{user}} with real names, not "Character" and "User".
 */
export async function ensureCharacterAndPersonaLists(qc: QueryClient) {
  await Promise.allSettled([qc.ensureQueryData(characterListQuery(false)), qc.ensureQueryData(personaListQuery)]);
}

export function usePersonaPages(options: { enabled?: boolean; search?: string; sort?: string }) {
  const enabled = options.enabled ?? true;
  const search = (options.search ?? "").trim();
  const sort = options.sort ?? "";

  return useInfiniteQuery({
    queryKey: [...characterKeys.personaPages(), search, sort] as const,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({
        limit: String(LIBRARY_PAGE_SIZE),
        offset: String(Number(pageParam) || 0),
      });
      if (search) params.set("search", search);
      if (sort) params.set("sort", sort);
      return api.get<PaginatedList<Persona>>(`/characters/personas/list?${params.toString()}`);
    },
    getNextPageParam: getNextPageOffset,
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function flattenPersonaPages(data: { pages?: Array<PaginatedList<Persona>> } | undefined) {
  return flattenPaginatedItems(data?.pages);
}

export function fetchAllPersonaPages(options: { search?: string; sort?: string } = {}) {
  const search = (options.search ?? "").trim();
  const sort = options.sort ?? "";

  return collectAllPaginatedItems<Persona>((offset) => {
    const params = new URLSearchParams({
      limit: String(LIBRARY_PAGE_SIZE),
      offset: String(offset),
    });
    if (search) params.set("search", search);
    if (sort) params.set("sort", sort);
    return api.get<PaginatedList<Persona>>(`/characters/personas/list?${params.toString()}`);
  });
}

/** `inChat`: the id is a chat's own persona (`chat.personaId`), found in either library. Editors leave it off. */
export function usePersona(id: string | null, options: { inChat?: boolean } = {}) {
  const inChat = options.inChat === true;
  return useQuery({
    queryKey: inChat ? personaCacheKeys.inChat(id ?? "") : characterKeys.personaDetail(id ?? ""),
    queryFn: () => fetchPersona(id!, { inChat }),
    enabled: !!id,
    retry: false,
    staleTime: 5 * 60_000,
  });
}

export function useCreatePersona() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: PersonaCreateInput) => api.post<Persona>("/characters/personas", data),
    onSuccess: async (createdPersona) => {
      noteMadeInIntroduction("persona", createdPersona.id);
      await syncCachedPersona(qc, createdPersona);
      invalidatePersonaPages(qc);
      void trackAchievementEvent("library_changed")
        .finally(() => qc.invalidateQueries({ queryKey: achievementKeys.all }))
        .catch(() => undefined);
    },
  });
}

export function useUpdatePersona() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...requestedData }: PersonaUpdateMutationInput) =>
      api.patch<Persona>(`/characters/personas/${id}`, requestedData),
    onSuccess: async (updatedPersona) => {
      await syncCachedPersona(qc, updatedPersona);
      invalidatePersonaPages(qc);
      void invalidatePersonaVersions(qc, updatedPersona.id);
    },
  });
}

export function useUpdatePersonaTrackerCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: PersonaTrackerCardMutationInput) => {
      const { id, keepalive } = data;
      return api.patch<Persona>(
        `/characters/personas/${id}/tracker-card-colors`,
        data.trackerCardPaint !== undefined
          ? { paint: cleanTrackerCardPaintConfig(data.trackerCardPaint) }
          : { portrait: data.trackerCardPortrait },
        keepalive ? { keepalive: true } : undefined,
      );
    },
    onSuccess: async (updatedPersona) => {
      await syncCachedPersona(qc, updatedPersona);
      invalidatePersonaPages(qc);
    },
  });
}

// Card versions, both libraries

export function cardVersionsKey(library: CardLibrary, id: string) {
  return library === "persona" ? characterKeys.personaVersions(id) : characterKeys.versions(id);
}

/** Restore and reset change the card itself, so its list and detail caches refresh too. The card read refreshes
 *  for both libraries: it is what an open editor reads. */
function invalidateCardAfterVersionChange(qc: QueryClient, library: CardLibrary, id: string) {
  if (library === "persona") {
    qc.invalidateQueries({ queryKey: characterKeys.personas });
    qc.invalidateQueries({ queryKey: characterKeys.personaDetail(id) });
  } else {
    qc.invalidateQueries({ queryKey: characterKeys.list() });
  }
  qc.invalidateQueries({ queryKey: characterKeys.detail(id) });
  qc.invalidateQueries({ queryKey: cardVersionsKey(library, id) });
}

export function useCardVersions<T = CharacterCardVersion | PersonaCardVersion>(
  library: CardLibrary,
  id: string | null,
) {
  return useQuery({
    queryKey: cardVersionsKey(library, id ?? ""),
    queryFn: () => api.get<T[]>(`${cardRoute(library, id ?? "")}/versions`),
    enabled: !!id,
    staleTime: 60_000,
  });
}

export function useRestoreCardVersion(library: CardLibrary) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId }: { id: string; versionId: string }) =>
      api.post(`${cardRoute(library, id)}/versions/${versionId}/restore`, {}),
    onSuccess: (_data, variables) => invalidateCardAfterVersionChange(qc, library, variables.id),
  });
}

export function useDeleteCardVersion(library: CardLibrary) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId }: { id: string; versionId: string }) =>
      api.delete(`${cardRoute(library, id)}/versions/${versionId}`),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: cardVersionsKey(library, variables.id) });
    },
  });
}

export function useRenameCardVersion(library: CardLibrary) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId, version }: { id: string; versionId: string; version: string }) =>
      api.patch(`${cardRoute(library, id)}/versions/${versionId}`, { version }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: cardVersionsKey(library, variables.id) });
    },
  });
}

export function useResetCardVersions(library: CardLibrary) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`${cardRoute(library, id)}/versions/reset`, {}),
    onSuccess: (_data, id) => invalidateCardAfterVersionChange(qc, library, id),
  });
}

export function useDeletePersona() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/characters/personas/${id}`),
    onSuccess: (_data, id) => {
      forgetDeletedEditorItem("persona", id);
      closeSpriteGeneratorsFor(id);
      qc.invalidateQueries({ queryKey: characterKeys.personas });
      qc.removeQueries({ queryKey: characterKeys.personaDetail(id) });
      qc.removeQueries({ queryKey: characterKeys.detail(id) });
    },
  });
}

export function useDuplicatePersona() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<Persona>(`/characters/personas/${id}/duplicate`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: characterKeys.personas }),
  });
}

export function useUploadPersonaAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, avatar, filename }: { id: string; avatar: string; filename?: string }) =>
      api.post<Persona>(`/characters/personas/${id}/avatar`, { avatar, filename }),
    onSuccess: async (updatedPersona) => {
      await syncCachedPersona(qc, updatedPersona, { awaitCardRead: true });
      invalidatePersonaPages(qc);
      void invalidatePersonaVersions(qc, updatedPersona.id);
    },
  });
}

export function useRemovePersonaAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<Persona>(`/characters/personas/${id}/avatar`),
    onSuccess: async (updatedPersona) => {
      await syncCachedPersona(qc, updatedPersona, { awaitCardRead: true });
      invalidatePersonaPages(qc);
      void invalidatePersonaVersions(qc, updatedPersona.id);
    },
  });
}

// Character Groups

export function useCharacterGroups() {
  const pendingEdits = useMutationState({
    filters: { mutationKey: characterGroupEditKey, status: "pending" },
    select: (mutation) => mutation.state.variables as GroupEdit,
  });
  return useQuery({
    queryKey: characterKeys.groups,
    queryFn: () => api.get<unknown[]>("/characters/groups/list"),
    // Pending folder edits show at once on top of the server list; a failed one just stops showing.
    select: (groups) => (pendingEdits.length ? applyGroupEdits(groups as CachedGroup[], pendingEdits) : groups),
  });
}

// The root list hides folder members and pages carry folder counts, so folder edits refresh both.

/** Mutation key shared by folder updates and deletes, so useCharacterGroups can show them while pending. */
const characterGroupEditKey = ["character-group-edit"] as const;

/** The server accepted the edit: write it into the cache so the folder does not flash back before the refetch. */
function commitGroupEdit(qc: ReturnType<typeof useQueryClient>, edit: GroupEdit) {
  qc.setQueryData<CachedGroup[]>(characterKeys.groups, (old) => (old ? applyGroupEdits(old, [edit]) : old));
}

function invalidateGroupsAndCatalog(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: characterKeys.groups }),
    qc.invalidateQueries({ queryKey: characterKeys.list() }),
  ]);
}

export function useCreateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; description?: string; characterIds?: string[]; parentId?: string | null }) =>
      api.post("/characters/groups", data),
    onSuccess: () => invalidateGroupsAndCatalog(qc),
  });
}

export function useUpdateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...data
    }: {
      id: string;
      name?: string;
      description?: string;
      characterIds?: string[];
      color?: string | null;
      cover?: string | null;
      /** The folder it moves inside (#10402); null: the top level. */
      parentId?: string | null;
    }) => api.patch(`/characters/groups/${id}`, data),
    mutationKey: characterGroupEditKey,
    // One at a time, so each parent move (#10402) is checked against the folders the one before it saved.
    scope: { id: "character-group-updates" },
    // A refused edit just stops showing; refetch so the list matches the server.
    onError: () => invalidateGroupsAndCatalog(qc),
    onSuccess: (_data, edit) => {
      commitGroupEdit(qc, edit);
      return invalidateGroupsAndCatalog(qc);
    },
  });
}

export function useDeleteGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/characters/groups/${id}`),
    mutationKey: characterGroupEditKey,
    // A refused edit just stops showing; refetch so the list matches the server.
    onError: () => invalidateGroupsAndCatalog(qc),
    onSuccess: (_data, id) => {
      commitGroupEdit(qc, id);
      return invalidateGroupsAndCatalog(qc);
    },
  });
}

// Persona Groups

/** Mutation key of persona group updates, so usePersonaGroups can show a move while it is saving (#10402). */
const personaGroupUpdateKey = ["persona-group-update"] as const;

export function usePersonaGroups() {
  const pending = useMutationState({
    filters: { mutationKey: personaGroupUpdateKey, status: "pending" },
    select: (mutation) => mutation.state.variables as PendingFolderMove,
  });
  return useQuery({
    queryKey: characterKeys.personaGroups,
    queryFn: () => api.get<unknown[]>("/characters/persona-groups/list"),
    select: (groups): unknown[] =>
      withPendingParents(groups as Array<{ id: string; parentId?: string | null }>, pending),
  });
}

export function useCreatePersonaGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; description?: string; personaIds?: string[]; parentId?: string | null }) =>
      api.post("/characters/persona-groups", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: characterKeys.personaGroups }),
  });
}

export function useUpdatePersonaGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...data
    }: {
      id: string;
      name?: string;
      description?: string;
      personaIds?: string[];
      color?: string | null;
      cover?: string | null;
      parentId?: string | null;
    }) => api.patch(`/characters/persona-groups/${id}`, data),
    // One at a time, so each parent move (#10402) is checked against the folders the one before it saved.
    scope: { id: "persona-group-updates" },
    mutationKey: personaGroupUpdateKey,
    onSuccess: async (_data, input) => {
      await commitFolderParent(qc, characterKeys.personaGroups, input);
      return qc.invalidateQueries({ queryKey: characterKeys.personaGroups });
    },
  });
}

export function useDeletePersonaGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/characters/persona-groups/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: characterKeys.personaGroups }),
  });
}

// Library maintenance: bulk tags

export function useBulkEditCharacterTags() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      ids: string[];
      add?: string[];
      remove?: string[];
      rename?: Array<{ from: string; to: string }>;
    }) => {
      const merged = { updatedIds: [] as string[], unchangedIds: [] as string[], failedIds: [] as string[] };
      for (let start = 0; start < input.ids.length; start += 5000) {
        const ids = input.ids.slice(start, start + 5000);
        try {
          const result = await api.post<typeof merged>("/characters/bulk-tags", { ...input, ids });
          merged.updatedIds.push(...result.updatedIds);
          merged.unchangedIds.push(...result.unchangedIds);
          merged.failedIds.push(...result.failedIds);
        } catch {
          merged.failedIds.push(...ids);
        }
      }
      return merged;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.summariesRoot() });
      qc.invalidateQueries({ queryKey: [...characterKeys.all, "detail"] });
    },
  });
}

/** The picture of a character's or persona's saved character sheet, from its gallery; null when it has none. */
export function useCharacterSheetImageUrl(
  ownerType: "character" | "persona",
  ownerId: string | null,
  characterSheetImageId: string | null | undefined,
): string | null {
  const sheetId = characterSheetImageId || null;
  const characterImages = useCharacterGalleryImages(ownerType === "character" && sheetId ? ownerId : null);
  const personaImages = usePersonaGalleryImages(ownerType === "persona" && sheetId ? ownerId : null);
  if (!sheetId) return null;
  const images: Array<{ id: string; url: string }> | undefined =
    ownerType === "character" ? characterImages.data : personaImages.data;
  return images?.find((image) => image.id === sheetId)?.url ?? null;
}
