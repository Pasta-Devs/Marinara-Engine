// ──────────────────────────────────────────────
// Storage: Chat Folders
// ──────────────────────────────────────────────
import { eq } from "../../db/file-query.js";
import type { CreateChatFolderInput, UpdateFolderInput } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { chatFolders, chats } from "../../db/schema/index.js";
import { newId, now } from "../../utils/id-generator.js";
import { assertFolderNesting, parentAfterRemoval } from "./folder-nesting.js";

export function createChatFoldersStorage(db: DB) {
  return {
    async list() {
      return db.select().from(chatFolders).orderBy(chatFolders.sortOrder);
    },

    async getById(id: string) {
      const rows = await db.select().from(chatFolders).where(eq(chatFolders.id, id));
      return rows[0] ?? null;
    },

    async create(input: CreateChatFolderInput) {
      const id = newId();
      const timestamp = now();
      // Shift existing folders down and place new folder at the top.
      // Atomic so a partial failure can't leave the sort_order column in a
      // half-shifted state with no new folder.
      const parentId = input.parentId ?? null;
      await db.transaction(async (tx) => {
        const existing = await tx.select().from(chatFolders);
        // A chat folder nests only inside a folder of its own mode (#10402).
        if (parentId)
          assertFolderNesting(
            existing.filter((folder) => folder.mode === input.mode),
            null,
            parentId,
          );
        for (const folder of existing) {
          await tx
            .update(chatFolders)
            .set({ sortOrder: folder.sortOrder + 1 })
            .where(eq(chatFolders.id, folder.id));
        }
        await tx.insert(chatFolders).values({
          id,
          name: input.name,
          mode: input.mode,
          color: input.color ?? "",
          sortOrder: 0,
          collapsed: "false",
          parentId,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      });
      return this.getById(id);
    },

    async update(id: string, data: UpdateFolderInput) {
      // One transaction, so the parent checked is the one saved.
      await db.transaction(async (tx) => {
        if (data.parentId !== undefined) {
          const folders = await tx.select().from(chatFolders);
          const mode = folders.find((folder) => folder.id === id)?.mode;
          assertFolderNesting(
            folders.filter((folder) => folder.mode === mode),
            id,
            data.parentId,
          );
        }
        await tx
          .update(chatFolders)
          .set({
            ...(data.name !== undefined && { name: data.name }),
            ...(data.color !== undefined && { color: data.color }),
            ...(data.sortOrder !== undefined && { sortOrder: data.sortOrder }),
            ...(data.collapsed !== undefined && { collapsed: data.collapsed ? "true" : "false" }),
            ...(data.parentId !== undefined && { parentId: data.parentId }),
            updatedAt: now(),
          })
          .where(eq(chatFolders.id, id));
      });
      return this.getById(id);
    },

    /** Delete a folder. Its chats and subfolders move to its parent (#10402), or to the top level when it had none. */
    async remove(id: string) {
      await db.transaction(async (tx) => {
        const folders = await tx.select().from(chatFolders);
        const removed = folders.find((folder) => folder.id === id);
        if (!removed) return;
        const parentId = parentAfterRemoval(
          folders.filter((folder) => folder.id !== id && folder.mode === removed.mode),
          removed,
        );
        await tx.update(chats).set({ folderId: parentId }).where(eq(chats.folderId, id));
        await tx.update(chatFolders).set({ parentId, updatedAt: now() }).where(eq(chatFolders.parentId, id));
        await tx.delete(chatFolders).where(eq(chatFolders.id, id));
      });
    },

    async reorder(orderedIds: string[]) {
      // Atomic: a partial failure mid-loop would leave the folder list with
      // mixed sort orders. Folder counts are O(dozens) per user, well below
      // the size that would make a single storage operation excessively large.
      const timestamp = now();
      await db.transaction(async (tx) => {
        for (let index = 0; index < orderedIds.length; index++) {
          await tx
            .update(chatFolders)
            .set({ sortOrder: index, updatedAt: timestamp })
            .where(eq(chatFolders.id, orderedIds[index]!));
        }
      });
    },
  };
}
