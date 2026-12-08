import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  migrateLibraryFolderSchema,
  type LibraryFolderScope,
  type MigrateLibraryFolderInput,
} from "@marinara-engine/shared";
import { regexKeys } from "./use-regex-scripts";
import { toolKeys } from "./use-custom-tools";
import { LIBRARY_LIST_QUERY_OPTIONS } from "../lib/query-client";
import { api } from "../lib/api-client";
import { libraryFolderKeys } from "../lib/library-folder-keys";
import { commitFolderParent, withPendingParents, type PendingFolderMove } from "../lib/folder-tree";

export type { LibraryFolderScope } from "@marinara-engine/shared";
export { libraryFolderKeys } from "../lib/library-folder-keys";

export type LibraryFolder = {
  id: string;
  scope: LibraryFolderScope;
  name: string;
  collapsed: boolean;
  paused?: boolean;
  sortOrder: number;
  /** The folder this one sits inside (#10402); null or absent at the top level. Saved sets never nest. */
  parentId?: string | null;
  itemIds: string[];
  /** The folder icon's colour ("#rrggbb"); null = the theme's own. */
  color?: string | null;
  /** A small picture data URL on the folder's front. */
  cover?: string | null;
  createdAt: string;
  updatedAt: string;
};

const STORAGE_KEY = "marinara-library-folders-v1";
const MAX_MIGRATION_FOLDERS = 1_000;

type LegacyLibraryFolder = MigrateLibraryFolderInput & {
  scope: LibraryFolderScope;
};

function readLegacyFolders(): LegacyLibraryFolder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((folder): LegacyLibraryFolder[] => {
      if (!folder || typeof folder !== "object" || !("scope" in folder)) return [];
      const { scope } = folder;
      if (scope !== "lorebooks" && scope !== "presets" && scope !== "agents") return [];
      const result = migrateLibraryFolderSchema.safeParse(folder);
      return result.success ? [{ ...result.data, scope }] : [];
    });
  } catch {
    return [];
  }
}

function writeLegacyFolders(folders: LegacyLibraryFolder[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(folders));
}

function sortFolders(folders: LibraryFolder[]) {
  return [...folders].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

const migrationPromises = new Map<LibraryFolderScope, Promise<void>>();

function migrateLegacyFolders(scope: LibraryFolderScope) {
  const existingPromise = migrationPromises.get(scope);
  if (existingPromise) return existingPromise;

  const migrationPromise = (async () => {
    const allLegacyFolders = readLegacyFolders();
    const scopedFolders = allLegacyFolders.filter((folder) => folder.scope === scope);
    if (scopedFolders.length === 0) return;
    if (scopedFolders.length > MAX_MIGRATION_FOLDERS) {
      console.warn(
        `Skipping legacy ${scope} folder migration because it exceeds the ${MAX_MIGRATION_FOLDERS}-folder limit.`,
      );
      return;
    }

    await api.post(`/library-folders/${scope}/migrate`, {
      folders: scopedFolders.map(({ id, name, collapsed, sortOrder, itemIds }) => ({
        id,
        name,
        collapsed,
        sortOrder,
        itemIds,
      })),
    });
    try {
      const remainingFolders = readLegacyFolders().filter((folder) => folder.scope !== scope);
      writeLegacyFolders(remainingFolders);
    } catch (error) {
      console.warn("Legacy library folders migrated, but local cleanup failed.", error);
    }
  })().catch((error) => {
    migrationPromises.delete(scope);
    throw error;
  });

  migrationPromises.set(scope, migrationPromise);
  return migrationPromise;
}

export function getNextUnnamedLibraryFolderName(folders: Array<{ name: string }>) {
  const names = new Set(folders.map((folder) => folder.name.toLowerCase()));
  if (!names.has("unnamed")) return "unnamed";
  let index = 2;
  while (names.has(`unnamed ${index}`)) index++;
  return `unnamed ${index}`;
}

/** Mutation key of a scope's folder updates, so useLibraryFolders can show a move while it is saving (#10402). */
const libraryFolderUpdateKey = (scope: LibraryFolderScope) => ["library-folder-update", scope] as const;

export function useLibraryFolders(scope: LibraryFolderScope) {
  const pending = useMutationState({
    filters: { mutationKey: libraryFolderUpdateKey(scope), status: "pending" },
    select: (mutation) => mutation.state.variables as PendingFolderMove,
  });
  return useQuery({
    queryKey: libraryFolderKeys.list(scope),
    queryFn: async () => {
      await migrateLegacyFolders(scope);
      return sortFolders(await api.get<LibraryFolder[]>(`/library-folders/${scope}`));
    },
    // A Library list like the others: every folder edit refetches it.
    ...LIBRARY_LIST_QUERY_OPTIONS,
    select: (folders) => withPendingParents(folders, pending),
  });
}

export function useCreateLibraryFolder(scope: LibraryFolderScope) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; parentId?: string | null }) => {
      return api.post<LibraryFolder>(`/library-folders/${scope}`, data);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: libraryFolderKeys.list(scope) }),
  });
}

export function useUpdateLibraryFolder(scope: LibraryFolderScope) {
  const qc = useQueryClient();
  return useMutation({
    // One at a time per scope, so quick successive moves (#10402) are saved in the order they were made.
    scope: { id: `library-folder-update:${scope}` },
    mutationFn: async ({
      id,
      ...data
    }: {
      id: string;
      name?: string;
      collapsed?: boolean;
      paused?: boolean;
      parentId?: string | null;
      itemIds?: string[];
      color?: string | null;
      cover?: string | null;
      addItemIds?: string[];
      removeItemIds?: string[];
    }) => {
      return api.patch<LibraryFolder>(`/library-folders/${scope}/${id}`, data);
    },
    mutationKey: libraryFolderUpdateKey(scope),
    onSuccess: async (_folder, input) => {
      await commitFolderParent(qc, libraryFolderKeys.list(scope), input);
      return Promise.all([
        qc.invalidateQueries({ queryKey: libraryFolderKeys.list(scope) }),
        scope === "regex" &&
          (input.paused !== undefined || input.itemIds !== undefined || input.parentId !== undefined) &&
          qc.invalidateQueries({ queryKey: regexKeys.all }),
        scope === "functions" &&
          (input.paused !== undefined || input.itemIds !== undefined || input.parentId !== undefined) &&
          qc.invalidateQueries({ queryKey: toolKeys.all }),
      ]);
    },
  });
}

export function useDeleteLibraryFolder(scope: LibraryFolderScope) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/library-folders/${scope}/${id}`);
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: libraryFolderKeys.list(scope) }),
        scope === "regex" && qc.invalidateQueries({ queryKey: regexKeys.all }),
        scope === "functions" && qc.invalidateQueries({ queryKey: toolKeys.all }),
      ]),
  });
}

export function useMoveLibraryItem(scope: LibraryFolderScope) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      itemId,
      itemIds,
      folderId,
    }: {
      itemId?: string;
      itemIds?: string[];
      folderId: string | null;
    }) => {
      const ids = Array.from(new Set(itemIds ?? (itemId ? [itemId] : [])));
      if (ids.length === 0) return;
      await api.post(`/library-folders/${scope}/move`, { itemIds: ids, folderId });
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: libraryFolderKeys.list(scope) }),
        scope === "regex" && qc.invalidateQueries({ queryKey: regexKeys.all }),
        scope === "functions" && qc.invalidateQueries({ queryKey: toolKeys.all }),
      ]),
  });
}
