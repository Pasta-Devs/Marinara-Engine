// ──────────────────────────────────────────────
// Nested sidebar folders (#10402): the tree every sidebar panel and picker draws from a flat folder list.
// Folders carry `parentId`; packages/shared utils/folder-tree.ts holds the rules (six levels at most, never inside
// itself or a subfolder of its own) and shows a folder whose parent is missing or in a loop at the top level.
// ──────────────────────────────────────────────
import type { CSSProperties } from "react";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  canNestFolder,
  folderAncestorIds,
  folderChildren,
  folderParents,
  MAX_FOLDER_DEPTH,
  withFolderDescendants,
  type FolderTreeItem,
} from "@marinara-engine/shared";
import { translate } from "../localization/i18n";

export { MAX_FOLDER_DEPTH, withFolderDescendants };

export type FolderTree<F extends FolderTreeItem> = {
  /** The top-level folders, sorted. */
  roots: F[];
  /** The folders directly inside one, sorted. */
  childrenOf: (id: string) => F[];
  /** How many levels down a folder sits: 0 at the top level. */
  depthOf: (id: string) => number;
  /** The folder a folder sits inside as shown (null at the top level). */
  parentOf: (id: string) => string | null;
  /** The folder and every folder inside it, at any depth. */
  subtreeOf: (id: string) => Set<string>;
};

/**
 * The tree of `folders`. `sortSiblings` orders every level the way the panel orders its folders (it receives a copy
 * and may sort it in place); without it, siblings keep the order they were given in.
 */
export function folderTree<F extends FolderTreeItem>(
  folders: readonly F[],
  sortSiblings: (siblings: F[]) => F[] = (siblings) => siblings,
): FolderTree<F> {
  const parents = folderParents(folders);
  const children = folderChildren(folders);
  const sorted = new Map<string | null, F[]>();
  const sortedChildren = (id: string | null) => {
    let list = sorted.get(id);
    if (!list) {
      list = sortSiblings([...(children.get(id) ?? [])]);
      sorted.set(id, list);
    }
    return list;
  };
  return {
    roots: sortedChildren(null),
    childrenOf: (id) => sortedChildren(id),
    depthOf: (id) => folderAncestorIds(parents, id).length,
    parentOf: (id) => parents.get(id) ?? null,
    subtreeOf: (id) => withFolderDescendants(folders, [id]),
  };
}

export type FolderRow<F> = { folder: F; depth: number };

/**
 * The folders in tree order (each folder, then the folders inside it), with their depth (0 at the top level). A folder
 * `isOpen` says is closed keeps its subfolders out.
 */
export function folderTreeRows<F extends FolderTreeItem>(
  tree: FolderTree<F>,
  isOpen: (id: string) => boolean = () => true,
): FolderRow<F>[] {
  const rows: FolderRow<F>[] = [];
  const visit = (folder: F, depth: number) => {
    rows.push({ folder, depth });
    if (isOpen(folder.id)) for (const child of tree.childrenOf(folder.id)) visit(child, depth + 1);
  };
  for (const root of tree.roots) visit(root, 0);
  return rows;
}

/** "Heroes › Knights": the folder's name after the names of the folders it sits inside. */
export function folderPathLabel<F extends FolderTreeItem & { name: string }>(
  folders: readonly F[],
  id: string,
  separator = " › ",
): string {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const parents = folderParents(folders);
  return [...folderAncestorIds(parents, id).reverse(), id]
    .map((at) => byId.get(at)?.name ?? "")
    .filter(Boolean)
    .join(separator);
}

/** The indent of a row `depth` levels down (0 at the top level): 0.75rem a level. */
export function folderIndentStyle(depth: number): CSSProperties | undefined {
  return depth > 0 ? { paddingInlineStart: `${depth * 0.75}rem` } : undefined;
}

/**
 * Whether `folderId` (null: a new folder) may go inside `parentId` (null: the top level). A refusal shows a toast
 * that says why, so every panel answers a drag or a Move the same way.
 */
export function checkFolderNest(
  folders: readonly FolderTreeItem[],
  folderId: string | null,
  parentId: string | null,
): boolean {
  const result = canNestFolder(folders, folderId, parentId);
  if (!result.ok) {
    toast.error(
      result.reason === "depth"
        ? translate("ui.folders.nestTooDeep", { max: MAX_FOLDER_DEPTH })
        : result.reason === "missing"
          ? translate("ui.folders.nestMissing")
          : translate("ui.folders.nestInsideItself"),
    );
  }
  return result.ok;
}

/**
 * The folders `folderId` may move into, in tree order with their path labels: every folder but itself, its subfolders,
 * its current parent and those it would pass six levels in.
 */
export function folderNestTargets<F extends FolderTreeItem & { name: string }>(
  folders: readonly F[],
  folderId: string,
): Array<{ id: string; name: string }> {
  const tree = folderTree(folders);
  const current = tree.parentOf(folderId);
  return folderTreeRows(tree)
    .filter(({ folder }) => folder.id !== current && canNestFolder(folders, folderId, folder.id).ok)
    .map(({ folder }) => ({ id: folder.id, name: folderPathLabel(folders, folder.id) }));
}

/** The folders as a flat list for a Move to folder choice: tree order, each named by its path. */
export function folderMoveOptions<F extends FolderTreeItem & { name: string }>(
  folders: readonly F[],
  sortSiblings?: (siblings: F[]) => F[],
): Array<{ id: string; name: string }> {
  return folderTreeRows(folderTree(folders, sortSiblings)).map(({ folder }) => ({
    id: folder.id,
    name: folderPathLabel(folders, folder.id),
  }));
}

/**
 * Moves `ids` into `parentId` (null: the top level) with `save`, skipping folders already there. When the rules
 * forbid any of the moves, it saves none, shows checkFolderNest's toast and answers false; otherwise true (also when
 * every folder was already there). The parents a drag or a Move folder choice hands a panel.
 */
export function nestFolders(
  folders: readonly FolderTreeItem[],
  ids: readonly string[],
  parentId: string | null,
  save: (id: string, parentId: string | null) => void,
): boolean {
  const parents = folderParents(folders);
  const moving = ids.filter((id) => (parents.get(id) ?? null) !== parentId);
  if (!moving.every((id) => checkFolderNest(folders, id, parentId))) return false;
  for (const id of moving) save(id, parentId);
  return true;
}

/** A folder update the server has not answered yet: `parentId` is set when it moves the folder. */
export type PendingFolderMove = { id: string; parentId?: string | null };

/**
 * The folder list as a panel shows it while moves are being saved: each moving folder under the parent of its latest
 * pending move. A second drag or Move made before the server answers therefore sees where the first one put the
 * folder. Nothing is written to the cache, so a refetch keeps the pending parents and a failed move simply stops
 * showing: the folder is back under the server's parent, however many overlapping moves failed. The folder list hooks
 * read their pending updates with useMutationState and pass them here (character groups do the same with
 * applyGroupEdits).
 */
export function withPendingParents<F extends FolderTreeItem>(folders: F[], pending: readonly PendingFolderMove[]): F[] {
  const parents = new Map<string, string | null>();
  for (const move of pending) if (move.parentId !== undefined) parents.set(move.id, move.parentId);
  if (!parents.size) return folders;
  return folders.map((folder) => (parents.has(folder.id) ? { ...folder, parentId: parents.get(folder.id)! } : folder));
}

/**
 * Writes a saved move into the cached list, so the folder does not flash back to its old parent before the refetch. A
 * list read already under way is cancelled first: its answer predates the save and would put the old parent back.
 */
export async function commitFolderParent(qc: QueryClient, queryKey: QueryKey, move: PendingFolderMove): Promise<void> {
  if (move.parentId === undefined) return;
  const parentId = move.parentId;
  await qc.cancelQueries({ queryKey });
  qc.setQueryData<FolderTreeItem[]>(queryKey, (list) =>
    list?.map((folder) => (folder.id === move.id ? { ...folder, parentId } : folder)),
  );
}
