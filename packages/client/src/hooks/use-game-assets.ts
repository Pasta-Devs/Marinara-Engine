// ──────────────────────────────────────────────
// Hook: Game Assets Browser
// ──────────────────────────────────────────────
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { encodeAssetPath } from "../components/game-assets/encode-asset-path";
import { HOST_DEVICE_FILE_MANAGER_MESSAGE, HostDeviceFileManagerError, isHostDeviceBrowser } from "../lib/host-device";
import { toast } from "sonner";
import { clearAssetMeaningMatches, setAssetMeaningMatchEnabled } from "../lib/asset-fuzzy-match";

/**
 * Single node in the game-assets folder tree.
 */
export interface TreeNode {
  /** File or folder name */
  name: string;
  /** Relative path from game-assets root */
  path: string;
  /** "folder" or "file" */
  type: "folder" | "file";
  /** Child nodes (folders only) */
  children?: TreeNode[];
  /** Lower-case extension including dot (e.g. ".png") */
  ext?: string;
  /** Optional user-edited description */
  description?: string;
  /** File size in bytes */
  size?: number;
  /** ISO 8601 modification timestamp */
  modified?: string;
  /** True if this folder was created by the seed script (bundled default assets) */
  native?: boolean;
}

export interface GameAssetEntry {
  tag: string;
  category: string;
  subcategory: string;
  name: string;
  path: string;
  ext: string;
  /** A generated clip's prompt, or another note kept for the file. */
  description?: string;
}

export interface GameAssetManifest {
  scannedAt: string;
  count: number;
  assets: Record<string, GameAssetEntry>;
  byCategory: Record<string, GameAssetEntry[]>;
}

/** TanStack Query key factory for game-assets queries. */
export const gameAssetKeys = {
  all: ["game-assets"] as const,
  manifest: () => [...gameAssetKeys.all, "manifest"] as const,
  tree: () => [...gameAssetKeys.all, "tree"] as const,
  content: (path: string) => [...gameAssetKeys.all, "content", path] as const,
  info: (path: string) => [...gameAssetKeys.all, "info", path] as const,
  meaningMatch: () => [...gameAssetKeys.all, "meaning-match"] as const,
};

/** Fetch the server-owned tag manifest used by Game playback surfaces. */
export function useGameAssetManifest() {
  return useQuery({
    queryKey: gameAssetKeys.manifest(),
    queryFn: () => api.get<GameAssetManifest>("/game-assets/manifest"),
    staleTime: 30_000,
  });
}

/** "Match assets by meaning" (#10013): off by default, since the first match vectorizes the whole library. */
export function useAssetMeaningMatch() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: gameAssetKeys.meaningMatch(),
    queryFn: async () => {
      const enabled = (await api.get<{ enabled: boolean }>("/game-assets/meaning-match")).enabled === true;
      setAssetMeaningMatchEnabled(enabled);
      return enabled;
    },
    staleTime: 5 * 60_000,
  });
  const save = useMutation({
    mutationFn: (enabled: boolean) => api.put<{ enabled: boolean }>("/game-assets/meaning-match", { enabled }),
    onSuccess: (response) => {
      setAssetMeaningMatchEnabled(response.enabled === true);
      qc.setQueryData(gameAssetKeys.meaningMatch(), response.enabled === true);
    },
  });
  return { enabled: query.data === true, loaded: query.isSuccess, save };
}

/**
 * Fetch the full game-assets folder tree.
 * @returns TanStack Query result wrapping the root {@link TreeNode}
 */
export function useGameAssetTree() {
  return useQuery({
    queryKey: gameAssetKeys.tree(),
    queryFn: () => api.get<TreeNode>("/game-assets/tree"),
    staleTime: 0,
  });
}

/**
 * Create a new folder inside game-assets.
 * Invalidates the tree query on success.
 */
export function useCreateGameAssetFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => api.post("/game-assets/folders", { path }),
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.all }),
  });
}

/**
 * Delete an empty folder (or recursively with `recursive: true`).
 * Invalidates the tree query on success.
 */
export function useDeleteGameAssetFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, recursive }: { path: string; recursive?: boolean }) =>
      api.delete(`/game-assets/folders/${encodeAssetPath(path)}${recursive ? "?recursive=true" : ""}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.all }),
  });
}

/**
 * Rename a file in place.
 * Invalidates the tree query on success.
 */
export function useRenameGameAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, newName }: { path: string; newName: string }) =>
      api.post("/game-assets/rename", { path, newName }),
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.all }),
  });
}

/**
 * Move a single file to a different folder.
 * Invalidates the tree query on success.
 */
export function useMoveGameAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, targetFolder }: { path: string; targetFolder: string }) =>
      api.post("/game-assets/move", { path, targetFolder }),
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.all }),
  });
}

/**
 * Copy a single file to a different folder.
 * Invalidates the tree query on success.
 */
export function useCopyGameAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, targetFolder }: { path: string; targetFolder: string }) =>
      api.post("/game-assets/copy", { path, targetFolder }),
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.all }),
  });
}

/**
 * Delete a single file.
 * Invalidates the tree query on success.
 */
export function useDeleteGameAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => api.delete(`/game-assets/file/${encodeAssetPath(path)}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.all }),
  });
}

/**
 * Open the game-assets directory (or a subfolder) in the OS file manager.
 */
export function useOpenGameAssetsFolder() {
  return useMutation({
    mutationFn: (subfolder?: string) => {
      if (!isHostDeviceBrowser()) {
        toast.info(HOST_DEVICE_FILE_MANAGER_MESSAGE);
        throw new HostDeviceFileManagerError();
      }
      return api.post("/game-assets/open-folder", { subfolder });
    },
  });
}

/**
 * Trigger a server-side rescan of the game-assets directory.
 * Invalidates the tree query on success.
 */
export function useRescanGameAssets() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post("/game-assets/rescan"),
    onSuccess: () => {
      clearAssetMeaningMatches();
      return qc.invalidateQueries({ queryKey: gameAssetKeys.all });
    },
  });
}

/**
 * Upload a file via multipart form-data.
 *
 * `category` and `subcategory` must be appended before `file`
 * in the FormData because the server multipart parser expects
 * them in that order.
 *
 * Invalidates the tree query on success.
 */
export function useUploadGameAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, category, subcategory }: { file: File; category: string; subcategory: string }) => {
      const formData = new FormData();
      formData.append("category", category);
      formData.append("subcategory", subcategory);
      formData.append("file", file);
      return api.upload("/game-assets/upload", formData);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.all }),
  });
}

/**
 * Update the description stored in `meta.json` for a folder.
 * Invalidates the tree query on success.
 */
export function useUpdateFolderDescription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, description }: { path: string; description: string }) =>
      api.patch("/game-assets/folders/description", { path, description }),
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.tree() }),
  });
}

/**
 * Fetch the text content of an editable file.
 * @param path - Relative file path
 * @returns TanStack Query result wrapping `{ content: string }`
 */
export function useGameAssetFileContent(path: string) {
  return useQuery({
    queryKey: gameAssetKeys.content(path),
    queryFn: () => api.get<{ content: string }>(`/game-assets/file-content/${encodeAssetPath(path)}`),
    enabled: !!path,
  });
}

/**
 * Save text content back to a file.
 * Writes the saved text into the content query, then refreshes it and the tree.
 */
/** The newest save started for each file, so an older save that answers last does not put its text back. */
const latestFileSave = new Map<string, number>();
let fileSaveCount = 0;

export function useSaveGameAssetFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, content }: { path: string; content: string }) =>
      api.put(`/game-assets/file-content/${encodeAssetPath(path)}`, { content }),
    onMutate: ({ path }) => {
      const save = ++fileSaveCount;
      latestFileSave.set(path, save);
      return { save };
    },
    onSettled: (_data, _error, { path }, context) => {
      if (context && latestFileSave.get(path) === context.save) latestFileSave.delete(path);
    },
    onSuccess: (_, vars, context) => {
      // What was saved is the file now: an open editor stops showing unsaved changes at once, not after the
      // refetch lands (the Save button and the leave question read it).
      if (context && latestFileSave.get(vars.path) === context.save)
        qc.setQueryData<{ content: string }>(gameAssetKeys.content(vars.path), { content: vars.content });
      qc.invalidateQueries({ queryKey: gameAssetKeys.content(vars.path) });
      qc.invalidateQueries({ queryKey: gameAssetKeys.tree() });
    },
  });
}

/**
 * Fetch metadata (size, dimensions, format, dates) for a file.
 * @param path - Relative file path
 * @returns TanStack Query result wrapping file info object
 */
export function useGameAssetFileInfo(path: string) {
  return useQuery({
    queryKey: gameAssetKeys.info(path),
    queryFn: () =>
      api.get<{
        name: string;
        size: number;
        width?: number;
        height?: number;
        format?: string;
        modified: string;
        created: string;
      }>(`/game-assets/file-info/${encodeAssetPath(path)}`),
    enabled: !!path,
    staleTime: 30000,
  });
}

// ── Bulk operations ──

/**
 * Move multiple files to a target folder in a single request.
 * Returns `{ succeeded, failed, targetFolder }` so the UI can report
 * per-file success or failure.
 * Invalidates the tree query on success.
 */
export function useMoveGameAssetsBulk() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ paths, targetFolder }: { paths: string[]; targetFolder: string }) =>
      api.post<{ succeeded: string[]; failed: { path: string; error: string }[]; targetFolder: string }>(
        "/game-assets/move-bulk",
        { paths, targetFolder },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.all }),
  });
}

/**
 * Copy multiple files to a target folder in a single request.
 * Returns `{ succeeded, failed, targetFolder }`.
 * Invalidates the tree query on success.
 */
export function useCopyGameAssetsBulk() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ paths, targetFolder }: { paths: string[]; targetFolder: string }) =>
      api.post<{ succeeded: string[]; failed: { path: string; error: string }[]; targetFolder: string }>(
        "/game-assets/copy-bulk",
        { paths, targetFolder },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.all }),
  });
}

/**
 * Delete multiple files in a single request.
 * Returns `{ succeeded, failed }`.
 * Invalidates the tree query on success.
 */
export function useDeleteGameAssetsBulk() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (paths: string[]) =>
      api.post<{ succeeded: string[]; failed: { path: string; error: string }[] }>("/game-assets/delete-bulk", {
        paths,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: gameAssetKeys.all }),
  });
}
