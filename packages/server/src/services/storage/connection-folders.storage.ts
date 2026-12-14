import { eq } from "../../db/file-query.js";
import type { CreateConnectionFolderInput, UpdateFolderInput } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { apiConnectionFolders, apiConnections, connectionAccounts } from "../../db/schema/index.js";
import { newId, now } from "../../utils/id-generator.js";
import { assertFolderNesting, parentAfterRemoval } from "./folder-nesting.js";

export function createConnectionFoldersStorage(db: DB) {
  return {
    async list() {
      return db.select().from(apiConnectionFolders).orderBy(apiConnectionFolders.sortOrder);
    },

    async getById(id: string) {
      const rows = await db.select().from(apiConnectionFolders).where(eq(apiConnectionFolders.id, id));
      return rows[0] ?? null;
    },

    async create(input: CreateConnectionFolderInput) {
      const id = newId();
      const timestamp = now();
      // Shift existing folders down and place new folder at the top.
      // Atomic so a partial failure can't leave the sort_order column in a
      // half-shifted state with no new folder.
      const parentId = input.parentId ?? null;
      await db.transaction(async (tx) => {
        const existing = await tx.select().from(apiConnectionFolders);
        if (parentId) assertFolderNesting(existing, null, parentId);
        for (const folder of existing) {
          await tx
            .update(apiConnectionFolders)
            .set({ sortOrder: folder.sortOrder + 1 })
            .where(eq(apiConnectionFolders.id, folder.id));
        }
        await tx.insert(apiConnectionFolders).values({
          id,
          name: input.name,
          color: input.color ?? "",
          icon: input.icon ?? null,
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
          assertFolderNesting(await tx.select().from(apiConnectionFolders), id, data.parentId);
        }
        await tx
          .update(apiConnectionFolders)
          .set({
            ...(data.name !== undefined && { name: data.name }),
            ...(data.color !== undefined && { color: data.color }),
            ...(data.icon !== undefined && { icon: data.icon }),
            ...(data.sortOrder !== undefined && { sortOrder: data.sortOrder }),
            ...(data.collapsed !== undefined && { collapsed: data.collapsed ? "true" : "false" }),
            ...(data.parentId !== undefined && { parentId: data.parentId }),
            updatedAt: now(),
          })
          .where(eq(apiConnectionFolders.id, id));
      });
      return this.getById(id);
    },

    /**
     * Delete a folder. Its connections, account cards (#10799) and subfolders move to its parent (#10402), or to the
     * top level when it had none.
     */
    async remove(id: string) {
      await db.transaction(async (tx) => {
        const folders = await tx.select().from(apiConnectionFolders);
        const removed = folders.find((folder) => folder.id === id);
        if (!removed) return;
        const parentId = parentAfterRemoval(
          folders.filter((folder) => folder.id !== id),
          removed,
        );
        await tx.update(apiConnections).set({ folderId: parentId }).where(eq(apiConnections.folderId, id));
        await tx.update(connectionAccounts).set({ folderId: parentId }).where(eq(connectionAccounts.folderId, id));
        await tx
          .update(apiConnectionFolders)
          .set({ parentId, updatedAt: now() })
          .where(eq(apiConnectionFolders.parentId, id));
        await tx.delete(apiConnectionFolders).where(eq(apiConnectionFolders.id, id));
      });
    },

    async reorder(orderedIds: string[]) {
      // Atomic: same rationale as chat-folders reorder — a partial failure
      // would leave the folder list with mixed sort orders.
      const timestamp = now();
      await db.transaction(async (tx) => {
        for (let index = 0; index < orderedIds.length; index++) {
          await tx
            .update(apiConnectionFolders)
            .set({ sortOrder: index, updatedAt: timestamp })
            .where(eq(apiConnectionFolders.id, orderedIds[index]!));
        }
      });
    },

    async moveConnection(connectionId: string, folderId: string | null) {
      await db.update(apiConnections).set({ folderId, updatedAt: now() }).where(eq(apiConnections.id, connectionId));
    },

    /**
     * Move an account card (#10799): the account and every one of its Models go to `folderId`, and `orderedIds` (the
     * target folder's rows in their new order) get their order. One transaction, so a card never lands half-moved.
     * An account without Models moves too: its own folder places the card. False when the account is gone.
     */
    async moveAccount(accountId: string, folderId: string | null, orderedIds: string[]) {
      const timestamp = now();
      return db.transaction(async (tx) => {
        const [account] = await tx.select().from(connectionAccounts).where(eq(connectionAccounts.id, accountId));
        if (!account) return false;
        await tx
          .update(connectionAccounts)
          .set({ folderId, updatedAt: timestamp })
          .where(eq(connectionAccounts.id, accountId));
        await tx
          .update(apiConnections)
          .set({ folderId, updatedAt: timestamp })
          .where(eq(apiConnections.accountId, accountId));
        for (let i = 0; i < orderedIds.length; i++) {
          await tx
            .update(apiConnections)
            .set({ sortOrder: i + 1, folderId, updatedAt: timestamp })
            .where(eq(apiConnections.id, orderedIds[i]!));
        }
        return true;
      });
    },

    async reorderConnections(orderedIds: string[], folderId: string | null) {
      // Atomic: prevents a partial failure from leaving connections with a
      // mix of old and new sort_order / folder_id values within the same
      // logical operation.
      const timestamp = now();
      await db.transaction(async (tx) => {
        for (let i = 0; i < orderedIds.length; i++) {
          await tx
            .update(apiConnections)
            .set({ sortOrder: i + 1, folderId, updatedAt: timestamp })
            .where(eq(apiConnections.id, orderedIds[i]!));
        }
      });
    },
  };
}
