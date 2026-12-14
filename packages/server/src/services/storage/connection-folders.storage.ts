import { eq } from "../../db/file-query.js";
import {
  connectionAccountFolder,
  isAccountCatalogAnchor,
  type CreateConnectionFolderInput,
  type UpdateFolderInput,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { apiConnectionFolders, apiConnections, connectionAccounts } from "../../db/schema/index.js";
import { newId, now } from "../../utils/id-generator.js";
import { assertFolderNesting, parentAfterRemoval } from "./folder-nesting.js";
import { accountAllowsLoadedModel } from "./connection-accounts.storage.js";

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

/**
 * A card whose folder was never chosen follows its first Model (#10799), so renumbering `orderedIds` could put a Model
 * from another folder first and move it. Pin such cards to the folder they show now. With `folderId` (a reorder that
 * also files the rows), a card with a row that changes folder is left alone: its Models dragged into a folder still
 * carry it, as before. `skip` is the card being moved.
 */
async function pinUnplacedCards(
  tx: Tx,
  orderedIds: string[],
  timestamp: string,
  { skip, folderId }: { skip?: string; folderId?: string | null },
) {
  const changesFolder = new Map<string, boolean>();
  for (const id of orderedIds) {
    const [row] = await tx.select().from(apiConnections).where(eq(apiConnections.id, id));
    if (!row?.accountId || row.accountId === skip) continue;
    const moves = folderId !== undefined && (row.folderId ?? null) !== folderId;
    changesFolder.set(row.accountId, (changesFolder.get(row.accountId) ?? false) || moves);
  }
  for (const [otherId, moves] of changesFolder) {
    if (moves) continue;
    const [other] = await tx.select().from(connectionAccounts).where(eq(connectionAccounts.id, otherId));
    if (!other || other.folderId || other.folderSetAt) continue;
    const loadedModel = accountAllowsLoadedModel(other);
    const rows = await tx.select().from(apiConnections).where(eq(apiConnections.accountId, otherId));
    const shown = connectionAccountFolder(
      other,
      rows.filter((row) => !isAccountCatalogAnchor(row, loadedModel)),
    );
    await tx
      .update(connectionAccounts)
      .set({ folderId: shown, folderSetAt: timestamp, updatedAt: timestamp })
      .where(eq(connectionAccounts.id, otherId));
  }
}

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
     * Move an account card (#10799): the account and the Models that follow it go to `folderId`, and `orderedIds`
     * (the target folder's rows in their new order) get their order. A Model follows its card while it sits in the
     * card's folder; one filed in a folder of its own stays there. The catalog anchor, never listed, always follows.
     * One transaction, so a card never lands half-moved. An account without listed Models moves too: its own folder
     * places the card. False when the account is gone, "folder" when the folder is.
     */
    async moveAccount(accountId: string, folderId: string | null, orderedIds: string[]) {
      const timestamp = now();
      return db.transaction(async (tx) => {
        const [account] = await tx.select().from(connectionAccounts).where(eq(connectionAccounts.id, accountId));
        if (!account) return false;
        // Checked inside the transaction, so a folder deleted a moment earlier never gets the card.
        if (folderId && !(await tx.select().from(apiConnectionFolders).where(eq(apiConnectionFolders.id, folderId)))[0])
          return "folder" as const;
        const rows = await tx.select().from(apiConnections).where(eq(apiConnections.accountId, accountId));
        const loadedModel = accountAllowsLoadedModel(account);
        const anchor = (row: (typeof rows)[number]) => isAccountCatalogAnchor(row, loadedModel);
        const from = connectionAccountFolder(
          account,
          rows.filter((row) => !anchor(row)),
        );
        await tx
          .update(connectionAccounts)
          .set({ folderId, folderSetAt: timestamp, updatedAt: timestamp })
          .where(eq(connectionAccounts.id, accountId));
        for (const row of rows) {
          if (!anchor(row) && (row.folderId ?? null) !== from) continue;
          await tx.update(apiConnections).set({ folderId, updatedAt: timestamp }).where(eq(apiConnections.id, row.id));
        }
        await pinUnplacedCards(tx, orderedIds, timestamp, { skip: accountId });
        for (let i = 0; i < orderedIds.length; i++) {
          await tx
            .update(apiConnections)
            .set({ sortOrder: i + 1, updatedAt: timestamp })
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
        await pinUnplacedCards(tx, orderedIds, timestamp, { folderId });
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
