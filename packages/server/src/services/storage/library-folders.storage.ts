import {
  withFolderDescendants,
  type CreateLibraryFolderInput,
  type LibraryFolderScope,
  type MigrateLibraryFoldersInput,
  type MoveLibraryItemsInput,
  type UpdateLibraryFolderInput,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { eq, inArray } from "../../db/file-query.js";
import { libraryFolders, lorebooks, promptPresets } from "../../db/schema/index.js";
import { newId, now } from "../../utils/id-generator.js";
import { assertFolderNesting, parentAfterRemoval } from "./folder-nesting.js";

type LibraryFolderRow = typeof libraryFolders.$inferSelect;

/** A lorebook id sits in the Lorebooks panel's folders and in saved lorebook sets. */
export const LOREBOOK_ITEM_SCOPES: readonly LibraryFolderScope[] = ["lorebooks", "lorebook-sets"];

/**
 * The items a paused folder holds (regex scripts, functions): a paused folder also pauses the items of every folder
 * inside it (#10402).
 */
export function pausedFolderItemIds(folders: ReadonlyArray<ReturnType<typeof mapFolder>>): Set<string> {
  const paused = withFolderDescendants(
    folders,
    folders.filter((folder) => folder.paused).map((folder) => folder.id),
  );
  return new Set(folders.filter((folder) => paused.has(folder.id)).flatMap((folder) => folder.itemIds));
}

/** Saved lorebook sets are lists, not folders: they never nest (#10402). */
const nests = (scope: LibraryFolderScope) => scope !== "lorebook-sets";

function parseItemIds(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function mapFolder(row: LibraryFolderRow) {
  return {
    id: row.id,
    scope: row.scope as LibraryFolderScope,
    name: row.name,
    collapsed: row.collapsed === "true",
    paused: row.paused === "true",
    sortOrder: row.sortOrder,
    parentId: row.parentId ?? null,
    itemIds: parseItemIds(row.itemIds),
    color: row.color ?? null,
    cover: row.cover ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createLibraryFoldersStorage(db: DB) {
  const listRows = (scope: LibraryFolderScope) =>
    db.select().from(libraryFolders).where(eq(libraryFolders.scope, scope)).orderBy(libraryFolders.sortOrder);

  return {
    listRows,

    async list(scope: LibraryFolderScope) {
      return (await listRows(scope)).map(mapFolder);
    },

    async getById(scope: LibraryFolderScope, id: string) {
      const rows = await db.select().from(libraryFolders).where(eq(libraryFolders.id, id));
      const row = rows.find((candidate) => candidate.scope === scope);
      return row ? mapFolder(row) : null;
    },

    async create(scope: LibraryFolderScope, input: CreateLibraryFolderInput) {
      const id = newId();
      const timestamp = now();
      const parentId = nests(scope) ? (input.parentId ?? null) : null;
      // One transaction, so the parent checked is the one the new folder is saved under.
      await db.transaction(async (tx) => {
        const existing = await createLibraryFoldersStorage(tx).listRows(scope);
        if (parentId) assertFolderNesting(existing, null, parentId);
        const nextSortOrder = existing.reduce((maximum, folder) => Math.max(maximum, folder.sortOrder), -1) + 1;
        await tx.insert(libraryFolders).values({
          id,
          scope,
          name: input.name,
          collapsed: "false",
          sortOrder: nextSortOrder,
          parentId,
          itemIds: "[]",
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      });
      return this.getById(scope, id);
    },

    async update(scope: LibraryFolderScope, id: string, input: UpdateLibraryFolderInput) {
      // One transaction, so concurrent adds and removals each apply to the list the other one wrote.
      return db.transaction(async (tx) => {
        const folders = createLibraryFoldersStorage(tx);
        const existing = await folders.getById(scope, id);
        if (!existing) return null;
        const parentId = nests(scope) ? input.parentId : undefined;
        if (parentId !== undefined) assertFolderNesting(await folders.listRows(scope), id, parentId);
        let itemIds = input.itemIds;
        if (input.addItemIds || input.removeItemIds) {
          const removing = new Set(input.removeItemIds);
          const kept = (itemIds ?? existing.itemIds).filter((itemId) => !removing.has(itemId));
          itemIds = [...new Set([...kept, ...(input.addItemIds ?? [])])];
        }
        // A saved set keeps only lorebooks that exist, so a client still holding a deleted one can't put it back.
        if (scope === "lorebook-sets" && itemIds?.length) {
          const rows = await tx.select({ id: lorebooks.id }).from(lorebooks).where(inArray(lorebooks.id, itemIds));
          const existingIds = new Set(rows.map((book) => book.id));
          itemIds = itemIds.filter((itemId) => existingIds.has(itemId));
        }
        await tx
          .update(libraryFolders)
          .set({
            ...(input.name !== undefined && { name: input.name }),
            ...(input.collapsed !== undefined && { collapsed: input.collapsed ? "true" : "false" }),
            ...((scope === "regex" || scope === "functions") &&
              input.paused !== undefined && { paused: String(input.paused) }),
            ...(input.sortOrder !== undefined && { sortOrder: input.sortOrder }),
            ...(parentId !== undefined && { parentId }),
            ...(itemIds !== undefined && { itemIds: JSON.stringify(itemIds) }),
            ...(input.color !== undefined && { color: input.color }),
            ...(input.cover !== undefined && { cover: input.cover }),
            updatedAt: now(),
          })
          .where(eq(libraryFolders.id, id));
        return folders.getById(scope, id);
      });
    },

    /** A new folder with these items in it. It starts closed, so a pack of hundreds doesn't fill the list. */
    async createFilled(scope: LibraryFolderScope, name: string, itemIds: string[]) {
      return db.transaction(async (tx) => {
        const folders = createLibraryFoldersStorage(tx);
        const folder = await folders.create(scope, { name });
        return folders.update(scope, folder!.id, { itemIds, collapsed: true });
      });
    },

    /** Puts new items in the folder with this name, which stays open or closed. Without one, makes it. */
    async addToNamed(scope: LibraryFolderScope, name: string, itemIds: string[]) {
      return db.transaction(async (tx) => {
        const folders = createLibraryFoldersStorage(tx);
        const named = (await folders.list(scope)).find((folder) => folder.name === name);
        if (!named) return folders.createFilled(scope, name, itemIds);
        return folders.update(scope, named.id, { addItemIds: itemIds });
      });
    },

    /**
     * Delete a folder. Its subfolders and items move to its parent (#10402), or to the top level when it had none;
     * nothing inside it is deleted.
     */
    async remove(scope: LibraryFolderScope, id: string) {
      return db.transaction(async (tx) => {
        const rows = await createLibraryFoldersStorage(tx).listRows(scope);
        const existing = rows.find((folder) => folder.id === id);
        if (!existing) return false;
        const others = rows.filter((folder) => folder.id !== id);
        const parentId = nests(scope) ? parentAfterRemoval(others, existing) : null;
        const timestamp = now();
        for (const child of others.filter((folder) => folder.parentId === id)) {
          await tx
            .update(libraryFolders)
            .set({ parentId, updatedAt: timestamp })
            .where(eq(libraryFolders.id, child.id));
        }
        const parent = parentId ? others.find((folder) => folder.id === parentId) : undefined;
        const moving = parseItemIds(existing.itemIds);
        if (parent && moving.length) {
          const itemIds = [...new Set([...parseItemIds(parent.itemIds), ...moving])];
          await tx
            .update(libraryFolders)
            .set({ itemIds: JSON.stringify(itemIds), updatedAt: timestamp })
            .where(eq(libraryFolders.id, parent.id));
        }
        await tx.delete(libraryFolders).where(eq(libraryFolders.id, id));
        return true;
      });
    },

    async removeItemReferences(scope: LibraryFolderScope | readonly LibraryFolderScope[], itemIds: string[]) {
      const removingIds = new Set(itemIds);
      if (removingIds.size === 0) return 0;

      const scopes: LibraryFolderScope[] = typeof scope === "string" ? [scope] : [...scope];
      const rows = await db.select().from(libraryFolders).where(inArray(libraryFolders.scope, scopes));

      const timestamp = now();
      let removedCount = 0;

      for (const folder of rows) {
        const currentIds = parseItemIds(folder.itemIds);
        const nextIds = currentIds.filter((id) => !removingIds.has(id));

        if (nextIds.length === currentIds.length) continue;

        removedCount += currentIds.length - nextIds.length;

        await db
          .update(libraryFolders)
          .set({
            itemIds: JSON.stringify(nextIds),
            updatedAt: timestamp,
          })
          .where(eq(libraryFolders.id, folder.id));
      }

      return removedCount;
    },

    async moveItems(scope: LibraryFolderScope, input: MoveLibraryItemsInput) {
      const movingIds = new Set(input.itemIds);
      const timestamp = now();
      return db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(libraryFolders)
          .where(eq(libraryFolders.scope, scope))
          .orderBy(libraryFolders.sortOrder);
        if (input.folderId !== null && !rows.some((folder) => folder.id === input.folderId)) return false;

        for (const folder of rows) {
          const currentIds = parseItemIds(folder.itemIds);
          const nextIds = currentIds.filter((id) => !movingIds.has(id));
          if (folder.id === input.folderId) nextIds.push(...input.itemIds);
          if (folder.id !== input.folderId && nextIds.length === currentIds.length) continue;
          await tx
            .update(libraryFolders)
            .set({ itemIds: JSON.stringify(nextIds), updatedAt: timestamp })
            .where(eq(libraryFolders.id, folder.id));
        }
        return true;
      });
    },

    async pruneMissingLorebookItemIds() {
      return db.transaction(async (tx) => {
        const existingIds = new Set((await tx.select({ id: lorebooks.id }).from(lorebooks)).map((book) => book.id));
        const folders = await tx
          .select({ itemIds: libraryFolders.itemIds })
          .from(libraryFolders)
          .where(inArray(libraryFolders.scope, [...LOREBOOK_ITEM_SCOPES]));
        const missingIds = new Set<string>();
        for (const folder of folders) {
          for (const id of parseItemIds(folder.itemIds)) {
            if (!existingIds.has(id)) missingIds.add(id);
          }
        }
        if (missingIds.size === 0) return 0;

        await createLibraryFoldersStorage(tx).removeItemReferences(LOREBOOK_ITEM_SCOPES, [...missingIds]);

        return missingIds.size;
      });
    },

    async pruneMissingPresetItemIds() {
      return db.transaction(async (tx) => {
        const existingIds = new Set(
          (await tx.select({ id: promptPresets.id }).from(promptPresets)).map((preset) => preset.id),
        );
        const folders = await tx
          .select({ itemIds: libraryFolders.itemIds })
          .from(libraryFolders)
          .where(eq(libraryFolders.scope, "presets"));
        const missingIds = new Set<string>();
        for (const folder of folders) {
          for (const id of parseItemIds(folder.itemIds)) {
            if (!existingIds.has(id)) missingIds.add(id);
          }
        }
        if (missingIds.size === 0) return 0;

        await createLibraryFoldersStorage(tx).removeItemReferences("presets", [...missingIds]);

        return missingIds.size;
      });
    },

    async migrate(scope: LibraryFolderScope, input: MigrateLibraryFoldersInput) {
      const existing = await listRows(scope);
      if (existing.length > 0 || input.folders.length === 0) {
        return { imported: false, folders: existing.map(mapFolder) };
      }

      const timestamp = now();
      await db.transaction(async (tx) => {
        for (const folder of input.folders) {
          await tx.insert(libraryFolders).values({
            id: folder.id,
            scope,
            name: folder.name,
            collapsed: folder.collapsed ? "true" : "false",
            paused: String((scope === "regex" || scope === "functions") && folder.paused === true),
            sortOrder: folder.sortOrder,
            itemIds: JSON.stringify(folder.itemIds),
            createdAt: timestamp,
            updatedAt: timestamp,
          });
        }
      });
      return { imported: true, folders: (await listRows(scope)).map(mapFolder) };
    },
  };
}
