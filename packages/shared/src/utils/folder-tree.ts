// ──────────────────────────────────────────────
// Sidebar folder trees (#10402): folders of the sidebar panels and pickers nest through `parentId`
// (library folders, character and persona groups, chat folders, connection folders). The server checks
// every nesting with canNestFolder; the client reads the tree through folderParents, which shows a folder
// whose parent is missing or part of a loop at the top level, so a bad row never hides a folder.
// Lorebook entry folders keep their own helpers (lorebook-folder-tree.ts).
// ──────────────────────────────────────────────

/** The deepest a sidebar folder may sit: a top-level folder is level 1. */
export const MAX_FOLDER_DEPTH = 6;

export type FolderTreeItem = { id: string; parentId?: string | null };

export type FolderNestResult = { ok: true } | { ok: false; reason: "missing" | "self" | "inside" | "depth" };

/** Each folder's parent as shown: null at the top level, and for a parent that is missing or in a loop. */
export function folderParents(folders: readonly FolderTreeItem[]): Map<string, string | null> {
  const stored = new Map(folders.map((folder) => [folder.id, folder.parentId ?? null]));
  const parents = new Map<string, string | null>();
  for (const folder of folders) {
    const parentId = stored.get(folder.id) ?? null;
    if (!parentId || !stored.has(parentId)) {
      parents.set(folder.id, null);
      continue;
    }
    // A folder whose chain of parents comes back to it is in a loop, and shows at the top level. A folder whose chain
    // runs into a loop it is not part of keeps its parent: that loop's folders show at the top level themselves.
    const seen = new Set<string>();
    let at: string | null = parentId;
    while (at && stored.has(at) && at !== folder.id && !seen.has(at)) {
      seen.add(at);
      at = stored.get(at) ?? null;
    }
    parents.set(folder.id, at === folder.id ? null : parentId);
  }
  return parents;
}

/** The folder's parent, grandparent and so on up to the top, nearest first. */
export function folderAncestorIds(parents: ReadonlyMap<string, string | null>, id: string): string[] {
  const ancestors: string[] = [];
  for (let at = parents.get(id) ?? null; at && !ancestors.includes(at); at = parents.get(at) ?? null) {
    ancestors.push(at);
  }
  return ancestors;
}

/** How deep the folder sits: 1 at the top level. */
export function folderDepth(parents: ReadonlyMap<string, string | null>, id: string): number {
  return folderAncestorIds(parents, id).length + 1;
}

/** The folders directly inside each folder (the top level under null), in the given order. */
export function folderChildren<T extends FolderTreeItem>(folders: readonly T[]): Map<string | null, T[]> {
  const parents = folderParents(folders);
  const children = new Map<string | null, T[]>();
  for (const folder of folders) {
    const parentId = parents.get(folder.id) ?? null;
    const siblings = children.get(parentId);
    if (siblings) siblings.push(folder);
    else children.set(parentId, [folder]);
  }
  return children;
}

/** Every folder inside the given ones, at any depth (the given ones not included unless one is inside another). */
export function folderDescendantIds(folders: readonly FolderTreeItem[], ids: Iterable<string>): Set<string> {
  const children = folderChildren(folders);
  const found = new Set<string>();
  const queue = [...ids];
  while (queue.length) {
    for (const child of children.get(queue.pop()!) ?? []) {
      if (found.has(child.id)) continue;
      found.add(child.id);
      queue.push(child.id);
    }
  }
  return found;
}

/** The given folders and every folder inside them. */
export function withFolderDescendants(folders: readonly FolderTreeItem[], ids: Iterable<string>): Set<string> {
  const given = [...ids];
  return new Set([...given, ...folderDescendantIds(folders, given)]);
}

/** How many levels the folder and the folders inside it take: 1 for a folder with no subfolders. */
function subtreeHeight(children: ReadonlyMap<string | null, readonly FolderTreeItem[]>, id: string): number {
  let height = 1;
  const queue: Array<[string, number]> = [[id, 1]];
  const seen = new Set<string>();
  while (queue.length) {
    const [at, level] = queue.pop()!;
    if (seen.has(at)) continue;
    seen.add(at);
    height = Math.max(height, level);
    for (const child of children.get(at) ?? []) queue.push([child.id, level + 1]);
  }
  return height;
}

/**
 * Whether `folderId` may move under `parentId` (null: the top level). Refused when either folder is missing, when
 * the parent is the folder itself or one of its subfolders, and when the folder or a subfolder of it would end up
 * deeper than `maxDepth`. `folderId` may be a folder not saved yet (a new one), which has no subfolders.
 */
export function canNestFolder(
  folders: readonly FolderTreeItem[],
  folderId: string | null,
  parentId: string | null,
  maxDepth = MAX_FOLDER_DEPTH,
): FolderNestResult {
  const known = new Set(folders.map((folder) => folder.id));
  if (folderId !== null && !known.has(folderId)) return { ok: false, reason: "missing" };
  let parentDepth = 0;
  if (parentId !== null) {
    if (!known.has(parentId)) return { ok: false, reason: "missing" };
    if (parentId === folderId) return { ok: false, reason: "self" };
    const parents = folderParents(folders);
    if (folderId !== null && folderAncestorIds(parents, parentId).includes(folderId)) {
      return { ok: false, reason: "inside" };
    }
    parentDepth = folderDepth(parents, parentId);
  }
  // A top-level target still counts the folder's own levels, so a smaller maxDepth refuses a too-tall subtree.
  const height = folderId === null ? 1 : subtreeHeight(folderChildren(folders), folderId);
  return parentDepth + height > maxDepth ? { ok: false, reason: "depth" } : { ok: true };
}

/** The message a refused nesting answers with (server errors and client toasts). */
export function folderNestMessage(reason: Exclude<FolderNestResult, { ok: true }>["reason"]): string {
  switch (reason) {
    case "missing":
      return "That folder no longer exists.";
    case "self":
      return "A folder cannot go inside itself.";
    case "inside":
      return "A folder cannot go inside one of its own subfolders.";
    case "depth":
      return `Folders can nest up to ${MAX_FOLDER_DEPTH} levels deep.`;
  }
}
