// ──────────────────────────────────────────────
// React Query: Character, Group & Persona hooks
// ──────────────────────────────────────────────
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
import { isSpriteImageFile } from "../lib/sprite-folder-import";
import { chatKeys } from "./use-chats";
import { regexKeys } from "./use-regex-scripts";
import { applyGroupEdits, type CachedGroup, type GroupEdit } from "../lib/character-group-cache";
import {
  personaViewOfCard,
  spriteCatalogSchema,
  normalizeSpriteExpressionLabel,
  stripSpriteNamePrefix,
  type CardLibrary,
  type Character,
  type CharacterSpriteCatalog,
} from "@marinara-engine/shared";
import type { ChatGalleryIndex } from "../lib/card-asset-links";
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
import { personaCacheKeys, syncCachedPersona } from "../lib/persona-cache";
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
export type { GalleryImageUploadInput, GalleryImageUploadMetadata } from "../lib/gallery-image-upload";

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

type TrackerCardPaintConfig = Omit<TrackerCardColorConfig, "statIcons">;

function cleanTrackerCardPaintConfig(config: TrackerCardPaintConfig): TrackerCardPaintConfig {
  const paint = cleanTrackerCardColorConfig(config);
  delete paint.statIcons;
  return paint;
}

export const characterKeys = {
  all: ["characters"] as const,
  list: () => [...characterKeys.all, "list"] as const,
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
      untagged?: boolean;
      searchIn?: "names" | "descriptions";
    } = {},
  ) => [...characterKeys.list(), "page", includeBuiltIn, search, sort, favoriteFilter, filters] as const,
  summariesRoot: () => [...characterKeys.all, "summaries"] as const,
  summaries: (idsKey: string) => [...characterKeys.all, "summaries", idsKey] as const,
  detail: (id: string) => [...characterKeys.all, "detail", id] as const,
  versions: (id: string) => [...characterKeys.detail(id), "versions"] as const,
  gallery: (id: string) => [...characterKeys.all, "gallery", id] as const,
  /** Every character's pictures labeled "background" (the background library's All characters). */
  galleryBackgrounds: () => [...characterKeys.all, "gallery-backgrounds"] as const,
  galleryClips: (id: string) => [...characterKeys.all, "gallery", id, "clips"] as const,
  personaGallery: (id: string) => ["persona-gallery", id] as const,
  personaGalleryClips: (id: string) => ["persona-gallery", id, "clips"] as const,
  personaCallVideos: (id: string) => ["conversation-calls", "persona-videos", id] as const,
  personas: personaCacheKeys.list,
  personaPages: () => [...characterKeys.personas, "page"] as const,
  personaDetail: personaCacheKeys.detail,
  personaVersions: (id: string) => [...characterKeys.personaDetail(id), "versions"] as const,
  groups: ["character-groups"] as const,
  personaGroups: ["persona-groups"] as const,
  personaGroupDetail: (id: string) => ["persona-groups", "detail", id] as const,
};

export type CharacterSummary = {
  id: string;
  name: string;
  avatarUrl: string | null;
  avatarCrop?: unknown;
  conversationStatus?: string;
};

// ── Characters ──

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
  /** Any of these tags. Sent to the server so filters cover cards that are not loaded yet. */
  tags?: string[];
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
  excludeTags: string[];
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
      for (const tag of options.excludeTags) params.append("excludeTag", tag);
      return api.get<CharacterCatalogSummaryPage>(`/characters/catalog?${params.toString()}`, { signal });
    },
    enabled: options.enabled ?? true,
    placeholderData: (previousData, previousQuery) =>
      (previousQuery?.queryKey[4] as typeof options | undefined)?.folder === options.folder ? previousData : undefined,
    staleTime: 5 * 60_000,
  });
}

/** Compact character rows for surfaces that need search and navigation only. */
export function useAllCharacterCatalog(enabled = true) {
  return useQuery({
    queryKey: [...characterKeys.list(), "catalog", "all"] as const,
    queryFn: async ({ signal }) =>
      (await api.get<CharacterCatalogSummaryPage>("/characters/catalog?view=summary", { signal })).items,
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
    queryFn: async ({ signal }) =>
      (
        await collectAllPaginatedItems<CharacterCatalogSummaryEntry>((offset) => {
          const params = new URLSearchParams({
            view: "summary",
            limit: String(LIBRARY_PAGE_SIZE),
            offset: String(offset),
            includeBuiltIn: "true",
          });
          return api.get<CharacterCatalogSummaryPage>(`/characters/catalog?${params.toString()}`, { signal });
        })
      ).map(catalogEntryToCharacterRow),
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
    mutationFn: (data: Record<string, unknown>) => api.post("/characters", data),
    onSuccess: () => {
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
    onSuccess: (updatedCharacter, variables) => {
      const updatedRow = isRecord(updatedCharacter) ? updatedCharacter : null;
      const updatedId = typeof updatedRow?.id === "string" ? updatedRow.id : variables.id;
      if (updatedRow) {
        qc.setQueryData<unknown[] | undefined>(characterKeys.list(), (old) => {
          if (!Array.isArray(old)) return old;

          return old.map((character) => {
            if (!isRecord(character) || character.id !== updatedId) return character;
            return { ...character, ...updatedRow };
          });
        });
        qc.setQueryData(characterKeys.detail(updatedId), (old: unknown) => {
          if (!isRecord(old)) return updatedRow;
          return { ...old, ...updatedRow };
        });
      }
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.summariesRoot() });
      qc.invalidateQueries({ queryKey: characterKeys.detail(updatedId) });
      qc.invalidateQueries({ queryKey: characterKeys.versions(updatedId) });
      // A chat may play this card as its persona after a move to Characters (#10015).
      qc.invalidateQueries({ queryKey: personaCacheKeys.inChat(updatedId), exact: true });
    },
  });
}

export interface CharacterSummaryDraft {
  name?: string;
  description?: string;
  personality?: string;
  scenario?: string;
  backstory?: string;
}

/** Shared by the editor's single Generate action and the library's bulk run. */
export function generateCharacterSummary(id: string, draft?: CharacterSummaryDraft) {
  return api.post<{ summary: string }>(`/characters/${encodeURIComponent(id)}/summary/generate`, {
    debugMode: useUIStore.getState().debugMode,
    draft,
  });
}

export function useGenerateCharacterSummary() {
  return useMutation({
    mutationFn: ({ id, draft }: { id: string; draft?: CharacterSummaryDraft }) => generateCharacterSummary(id, draft),
  });
}

export type CharacterConvoProfileTarget = "aboutMe" | "behavior";

export interface CharacterConvoProfileDraft {
  name?: string;
  description?: string;
  personality?: string;
  scenario?: string;
  backstory?: string;
  appearance?: string;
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

export function useCharacterVersions(id: string | null) {
  return useQuery({
    queryKey: characterKeys.versions(id ?? ""),
    queryFn: () => api.get<CharacterCardVersion[]>(`/characters/${id}/versions`),
    enabled: !!id,
    staleTime: 60_000,
  });
}

export function useRestoreCharacterVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId }: { id: string; versionId: string }) =>
      api.post(`/characters/${id}/versions/${versionId}/restore`, {}),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.detail(variables.id) });
      qc.invalidateQueries({ queryKey: characterKeys.versions(variables.id) });
    },
  });
}

export function useDeleteCharacterVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId }: { id: string; versionId: string }) =>
      api.delete(`/characters/${id}/versions/${versionId}`),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: characterKeys.versions(variables.id) });
    },
  });
}

export function useRenameCharacterVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId, version }: { id: string; versionId: string; version: string }) =>
      api.patch<CharacterCardVersion>(`/characters/${id}/versions/${versionId}`, { version }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: characterKeys.versions(variables.id) });
    },
  });
}

export function useResetCharacterVersions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/characters/${id}/versions/reset`, {}),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.detail(id) });
      qc.invalidateQueries({ queryKey: characterKeys.versions(id) });
    },
  });
}

export function useUploadAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, avatar, data }: { id: string; avatar: string; data?: CharacterData }) =>
      api.post(`/characters/${id}/avatar`, { avatar, ...(data ? { data } : {}) }),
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
      qc.invalidateQueries({ queryKey: chatKeys.all });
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

// ── Character Sprites ──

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

export interface CharacterGalleryImage {
  id: string;
  characterId: string;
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
          const image = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
          });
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
  return useQuery({
    queryKey: characterKeys.gallery(characterId ?? ""),
    queryFn: () => api.get<CharacterGalleryImage[]>(`/characters/${characterId}/gallery`),
    enabled: !!characterId,
    staleTime: 5 * 60_000,
  });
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

export function useCharacterGalleryClips(characterId: string | null) {
  return useQuery({
    queryKey: characterKeys.galleryClips(characterId ?? ""),
    queryFn: () => api.get<CharacterGalleryClipsResponse>(`/characters/${characterId}/gallery/clips`),
    enabled: !!characterId,
    refetchInterval: (query) =>
      query.state.data?.callVideoGenerating || query.state.data?.clips.some((clip) => clip.status === "generating")
        ? 15_000
        : false,
    staleTime: 15_000,
  });
}

export function useGenerateCharacterCallVideoClips(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input?: CharacterCallVideoGenerationInput) =>
      api.post(`/conversation-calls/character-videos/${characterId}/generate`, {
        debugMode: useUIStore.getState().debugMode,
        ...(input?.clipKind ? { clipKind: input.clipKind } : {}),
        ...(input?.clipKinds?.length ? { clipKinds: input.clipKinds } : {}),
        ...(input?.clipCount ? { clipCount: input.clipCount } : {}),
        ...(input?.connectionId ? { connectionId: input.connectionId } : {}),
        ...(input?.includeAvatarReference === false ? { includeAvatarReference: false } : {}),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.galleryClips(characterId) });
      qc.invalidateQueries({ queryKey: ["conversation-calls", "character-videos", characterId] });
    },
  });
}

export function useGenerateCharacterCustomCallVideoClip(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CharacterCallVideoGenerationInput) => {
      if (!input.customClip?.label.trim() || !input.customClip.prompt.trim()) {
        throw new Error("Custom clips need a name and action.");
      }
      return api.post(`/conversation-calls/character-videos/${characterId}/custom/generate`, {
        debugMode: useUIStore.getState().debugMode,
        label: input.customClip.label.trim(),
        prompt: input.customClip.prompt.trim(),
        ...(input.connectionId ? { connectionId: input.connectionId } : {}),
        ...(input.includeAvatarReference === false ? { includeAvatarReference: false } : {}),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.galleryClips(characterId) });
      qc.invalidateQueries({ queryKey: ["conversation-calls", "character-videos", characterId] });
    },
  });
}

export function useGeneratePersonaCallVideoClips(personaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input?: CharacterCallVideoGenerationInput) =>
      api.post(`/conversation-calls/persona-videos/${personaId}/generate`, {
        debugMode: useUIStore.getState().debugMode,
        ...(input?.clipKind ? { clipKind: input.clipKind } : {}),
        ...(input?.clipKinds?.length ? { clipKinds: input.clipKinds } : {}),
        ...(input?.clipCount ? { clipCount: input.clipCount } : {}),
        ...(input?.connectionId ? { connectionId: input.connectionId } : {}),
        ...(input?.includeAvatarReference === false ? { includeAvatarReference: false } : {}),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.personaGalleryClips(personaId) });
      qc.invalidateQueries({ queryKey: characterKeys.personaCallVideos(personaId) });
    },
  });
}

export function useGeneratePersonaCustomCallVideoClip(personaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CharacterCallVideoGenerationInput) => {
      if (!input.customClip?.label.trim() || !input.customClip.prompt.trim()) {
        throw new Error("Custom clips need a name and action.");
      }
      return api.post(`/conversation-calls/persona-videos/${personaId}/custom/generate`, {
        debugMode: useUIStore.getState().debugMode,
        label: input.customClip.label.trim(),
        prompt: input.customClip.prompt.trim(),
        ...(input.connectionId ? { connectionId: input.connectionId } : {}),
        ...(input.includeAvatarReference === false ? { includeAvatarReference: false } : {}),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.personaGalleryClips(personaId) });
      qc.invalidateQueries({ queryKey: characterKeys.personaCallVideos(personaId) });
    },
  });
}

export function useDeleteCharacterGalleryClip(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (clipId: string) =>
      api.delete(`/characters/${characterId}/gallery/clips/${encodeURIComponent(clipId)}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.galleryClips(characterId) });
      qc.invalidateQueries({ queryKey: ["conversation-calls", "character-videos", characterId] });
    },
  });
}

export function useUpdateCharacterGalleryClipTrim(characterId: string) {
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
      api.patch(`/characters/${characterId}/gallery/clips/${encodeURIComponent(clipId)}/trim`, {
        trimStartSeconds,
        trimEndSeconds,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.galleryClips(characterId) });
      qc.invalidateQueries({ queryKey: ["conversation-calls", "character-videos", characterId] });
    },
  });
}

export function useUploadCharacterGalleryClip(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, label, kind }: CharacterGalleryClipUploadInput) => {
      const formData = new FormData();
      formData.append("file", file);
      if (label?.trim()) formData.append("label", label.trim());
      if (kind?.trim()) formData.append("kind", kind.trim());
      return api.upload<CharacterGalleryClipsResponse>(`/characters/${characterId}/gallery/clips/upload`, formData);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.galleryClips(characterId) });
      qc.invalidateQueries({ queryKey: ["conversation-calls", "character-videos", characterId] });
    },
  });
}

export function useUploadCharacterGalleryVideo(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, label }: CharacterGalleryClipUploadInput) => {
      const formData = new FormData();
      formData.append("file", file);
      if (label?.trim()) formData.append("label", label.trim());
      return api.upload<CharacterGalleryClip>(`/characters/${characterId}/gallery/videos/upload`, formData);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.galleryClips(characterId) });
    },
  });
}

export function useUploadCharacterGalleryImage(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: GalleryImageUploadInput) => {
      const files = Array.isArray(input) ? input : input.files;
      const metadata = Array.isArray(input) ? undefined : input;
      const uploads = await Promise.allSettled(
        files.map((file) => {
          const formData = galleryImageUploadForm(file, metadata);
          return api.upload<CharacterGalleryImage>(`/characters/${characterId}/gallery/upload`, formData);
        }),
      );

      const successfulUploads = uploads.filter(
        (result): result is PromiseFulfilledResult<CharacterGalleryImage> => result.status === "fulfilled",
      );

      if (successfulUploads.length !== uploads.length) {
        const failedCount = uploads.length - successfulUploads.length;
        throw new Error(
          failedCount === 1
            ? "One character gallery image failed to upload."
            : `${failedCount} character gallery images failed to upload.`,
        );
      }

      return successfulUploads.map((result) => result.value);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: characterKeys.gallery(characterId) });
      qc.invalidateQueries({ queryKey: characterKeys.galleryBackgrounds() });
    },
  });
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

export function useDeleteCharacterGalleryImage(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (imageId: string) => api.delete(`/characters/${characterId}/gallery/${imageId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.gallery(characterId) });
      qc.invalidateQueries({ queryKey: characterKeys.galleryBackgrounds() });
    },
  });
}

export function useSetCharacterGalleryImageAsAvatar(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (imageId: string) => api.post(`/characters/${characterId}/gallery/${imageId}/avatar`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.detail(characterId) });
      qc.invalidateQueries({ queryKey: characterKeys.list() });
      qc.invalidateQueries({ queryKey: characterKeys.listWithBuiltIns() });
    },
  });
}

export function useTagCharacterGalleryImage(characterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ imageId, patch }: { imageId: string; patch: CustomTagPatch }) =>
      api.patch<CharacterGalleryImage>(`/characters/${characterId}/gallery/${imageId}/tag`, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.gallery(characterId) });
      qc.invalidateQueries({ queryKey: characterKeys.galleryBackgrounds() });
    },
  });
}

// ── Persona Gallery ──

export interface PersonaGalleryImage {
  id: string;
  personaId: string;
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
}

export function usePersonaGalleryImages(personaId: string | null) {
  return useQuery({
    queryKey: characterKeys.personaGallery(personaId ?? ""),
    queryFn: () => api.get<PersonaGalleryImage[]>(`/characters/personas/${personaId}/gallery`),
    enabled: !!personaId,
    staleTime: 5 * 60_000,
  });
}

export function usePersonaGalleryClips(personaId: string | null) {
  return useQuery({
    queryKey: characterKeys.personaGalleryClips(personaId ?? ""),
    queryFn: () => api.get<CharacterGalleryClipsResponse>(`/characters/personas/${personaId}/gallery/clips`),
    enabled: !!personaId,
    staleTime: 15_000,
  });
}

export function useDeletePersonaGalleryClip(personaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (clipId: string) =>
      api.delete(`/characters/personas/${personaId}/gallery/clips/${encodeURIComponent(clipId)}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.personaGalleryClips(personaId) });
    },
  });
}

export function useUploadPersonaGalleryClip(personaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, label, kind }: CharacterGalleryClipUploadInput) => {
      const formData = new FormData();
      formData.append("file", file);
      if (label?.trim()) formData.append("label", label.trim());
      if (kind?.trim()) formData.append("kind", kind.trim());
      return api.upload<CharacterGalleryClipsResponse>(
        `/characters/personas/${personaId}/gallery/clips/upload`,
        formData,
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.personaGalleryClips(personaId) });
      qc.invalidateQueries({ queryKey: characterKeys.personaCallVideos(personaId) });
    },
  });
}

export function useUploadPersonaGalleryVideo(personaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, label }: CharacterGalleryClipUploadInput) => {
      const formData = new FormData();
      formData.append("file", file);
      if (label?.trim()) formData.append("label", label.trim());
      return api.upload<CharacterGalleryClip>(`/characters/personas/${personaId}/gallery/videos/upload`, formData);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.personaGalleryClips(personaId) });
    },
  });
}

export function useUploadPersonaGalleryImage(personaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: GalleryImageUploadInput) => {
      const files = Array.isArray(input) ? input : input.files;
      const metadata = Array.isArray(input) ? undefined : input;
      const uploads = await Promise.allSettled(
        files.map((file) => {
          const formData = galleryImageUploadForm(file, metadata);
          return api.upload<PersonaGalleryImage>(`/characters/personas/${personaId}/gallery/upload`, formData);
        }),
      );

      const successfulUploads = uploads.filter(
        (result): result is PromiseFulfilledResult<PersonaGalleryImage> => result.status === "fulfilled",
      );

      if (successfulUploads.length !== uploads.length) {
        const failedCount = uploads.length - successfulUploads.length;
        throw new Error(
          failedCount === 1
            ? "One persona gallery image failed to upload."
            : `${failedCount} persona gallery images failed to upload.`,
        );
      }

      return successfulUploads.map((result) => result.value);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: characterKeys.personaGallery(personaId) });
    },
  });
}

export function useDeletePersonaGalleryImage(personaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (imageId: string) => api.delete(`/characters/personas/${personaId}/gallery/${imageId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.personaGallery(personaId) });
    },
  });
}

export function useSetPersonaGalleryImageAsAvatar(personaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (imageId: string) => api.post<Persona>(`/characters/personas/${personaId}/gallery/${imageId}/avatar`),
    onSuccess: async (updatedPersona) => {
      await syncCachedPersona(qc, updatedPersona);
      invalidatePersonaPages(qc);
      invalidatePersonaVersions(qc, updatedPersona.id);
    },
  });
}

export function useTagPersonaGalleryImage(personaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ imageId, patch }: { imageId: string; patch: CustomTagPatch }) =>
      api.patch<PersonaGalleryImage>(`/characters/personas/${personaId}/gallery/${imageId}/tag`, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: characterKeys.personaGallery(personaId) });
    },
  });
}

// ── Personas ──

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
 * Every persona, read as cards from the persona library (#10015 D4b) and shown as the flat `Persona` the
 * persona routes answer (`personaViewOfCard` is the same projection the server uses). Same order as before:
 * most recently updated first.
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

export function usePersonaVersions(id: string | null) {
  return useQuery({
    queryKey: characterKeys.personaVersions(id ?? ""),
    queryFn: () => api.get<PersonaCardVersion[]>(`/characters/personas/${id}/versions`),
    enabled: !!id,
    staleTime: 60_000,
  });
}

export function useRestorePersonaVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId }: { id: string; versionId: string }) =>
      api.post<Persona>(`/characters/personas/${id}/versions/${versionId}/restore`, {}),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: characterKeys.personas });
      qc.invalidateQueries({ queryKey: characterKeys.personaDetail(variables.id) });
      qc.invalidateQueries({ queryKey: characterKeys.personaVersions(variables.id) });
    },
  });
}

export function useDeletePersonaVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId }: { id: string; versionId: string }) =>
      api.delete(`/characters/personas/${id}/versions/${versionId}`),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: characterKeys.personaVersions(variables.id) });
    },
  });
}

export function useRenamePersonaVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId, version }: { id: string; versionId: string; version: string }) =>
      api.patch<PersonaCardVersion>(`/characters/personas/${id}/versions/${versionId}`, { version }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: characterKeys.personaVersions(variables.id) });
    },
  });
}

export function useResetPersonaVersions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<Persona>(`/characters/personas/${id}/versions/reset`, {}),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: characterKeys.personas });
      qc.invalidateQueries({ queryKey: characterKeys.personaDetail(id) });
      qc.invalidateQueries({ queryKey: characterKeys.personaVersions(id) });
    },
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
      await syncCachedPersona(qc, updatedPersona);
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
      await syncCachedPersona(qc, updatedPersona);
      invalidatePersonaPages(qc);
      void invalidatePersonaVersions(qc, updatedPersona.id);
    },
  });
}

// ── Character Groups ──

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
    mutationFn: (data: { name: string; description?: string; characterIds?: string[] }) =>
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
    }) => api.patch(`/characters/groups/${id}`, data),
    mutationKey: characterGroupEditKey,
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

// ── Persona Groups ──

export function usePersonaGroups() {
  return useQuery({
    queryKey: characterKeys.personaGroups,
    queryFn: () => api.get<unknown[]>("/characters/persona-groups/list"),
  });
}

export function useCreatePersonaGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; description?: string; personaIds?: string[] }) =>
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
    }) => api.patch(`/characters/persona-groups/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: characterKeys.personaGroups }),
  });
}

export function useDeletePersonaGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/characters/persona-groups/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: characterKeys.personaGroups }),
  });
}

// ── Library maintenance: bulk tags ──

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
