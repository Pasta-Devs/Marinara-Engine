// ──────────────────────────────────────────────
// Nested sidebar folders (#10402): the checks every folder storage runs before it saves a parent
// (library folders, character and persona groups, chat folders, connection folders).
// ──────────────────────────────────────────────
import { canNestFolder, folderNestMessage, type FolderTreeItem } from "@marinara-engine/shared";

/** A refused nesting: the route answers 400 with its message (middleware/error-handler reads statusCode). */
export class FolderNestingError extends Error {
  readonly statusCode = 400;
}

/**
 * Throws FolderNestingError unless `folderId` (null: a folder about to be created) may sit inside `parentId` (null:
 * the top level). `folders` are the folders it may nest among: one scope, library or chat mode.
 */
export function assertFolderNesting(
  folders: readonly FolderTreeItem[],
  folderId: string | null,
  parentId: string | null,
): void {
  const result = canNestFolder(folders, folderId, parentId);
  if (!result.ok) throw new FolderNestingError(folderNestMessage(result.reason));
}

/**
 * Where a removed folder's contents go: its parent, when that folder still exists among `folders`, else the top
 * level (null).
 */
export function parentAfterRemoval(folders: readonly FolderTreeItem[], removed: FolderTreeItem): string | null {
  const parentId = removed.parentId ?? null;
  return parentId && parentId !== removed.id && folders.some((folder) => folder.id === parentId) ? parentId : null;
}
