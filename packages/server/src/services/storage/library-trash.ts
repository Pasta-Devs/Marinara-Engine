// ──────────────────────────────────────────────
// Recently deleted for Library items (QC panel 7 p2-01, owner's call)
//
// Deleting a character, persona, lorebook or preset moves it to Recently deleted, like a chat: its row gets a
// `deletedAt` and every list and by-id read skips it, while everything it links to (chats that use it, lorebook
// links, avatars, sprites, gallery, entries, sections) stays where it is. Restore clears the mark, so the item comes
// back with its links. Delete now, Empty trash, and the sweep after the chat trash's retention period remove it for
// good through the route that always deleted it (registered here by each route module, since that is where the file
// clean-up lives).
// ──────────────────────────────────────────────
import { MESSAGE_TRASH_RETENTION_DAYS } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { createCharactersStorage } from "./characters.storage.js";
import { createLorebooksStorage } from "./lorebooks.storage.js";
import { createPromptsStorage } from "./prompts.storage.js";

export const LIBRARY_TRASH_KINDS = ["character", "persona", "lorebook", "preset"] as const;
export type LibraryTrashKind = (typeof LIBRARY_TRASH_KINDS)[number];

export function isLibraryTrashKind(value: unknown): value is LibraryTrashKind {
  return typeof value === "string" && (LIBRARY_TRASH_KINDS as readonly string[]).includes(value);
}

/** One row of Recently deleted for a Library item. */
export type LibraryTrashItem = {
  kind: LibraryTrashKind;
  id: string;
  name: string;
  /** The item's picture (avatar or cover), when it has one. */
  imagePath: string | null;
  deletedAt: string;
};

/** Removes one trashed item for good, with its files. Resolves false when the item is not there. */
type LibraryTrashPurger = (id: string) => Promise<boolean>;

/** Purgers by database: characters and personas share one, since both are cards. */
const purgersByDb = new WeakMap<DB, Map<"card" | "lorebook" | "preset", LibraryTrashPurger>>();

export function registerLibraryTrashPurger(db: DB, kind: "card" | "lorebook" | "preset", purge: LibraryTrashPurger) {
  let purgers = purgersByDb.get(db);
  if (!purgers) {
    purgers = new Map();
    purgersByDb.set(db, purgers);
  }
  purgers.set(kind, purge);
}

const purgerKind = (kind: LibraryTrashKind) =>
  kind === "character" || kind === "persona" ? "card" : (kind as "lorebook" | "preset");

function cardName(data: string) {
  try {
    const parsed = JSON.parse(data) as { name?: unknown };
    return typeof parsed?.name === "string" ? parsed.name : "";
  } catch {
    return "";
  }
}

export const LIBRARY_TRASH_RETENTION_MS = MESSAGE_TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export function createLibraryTrash(db: DB) {
  const cards = createCharactersStorage(db);
  const books = createLorebooksStorage(db);
  const presets = createPromptsStorage(db);

  /** Whether `id` is in Recently deleted as `kind`. */
  async function isTrashedAs(kind: LibraryTrashKind, id: string): Promise<boolean> {
    if (kind === "character" || kind === "persona") {
      const card = await cards.getByIdIncludingTrashed(id);
      return !!card?.deletedAt && (card.library === "persona" ? "persona" : "character") === kind;
    }
    if (kind === "lorebook") return !!(await books.getByIdIncludingTrashed(id))?.deletedAt;
    return !!(await presets.getByIdIncludingTrashed(id))?.deletedAt;
  }

  return {
    /** Every Library item in Recently deleted, newest delete first. */
    async list(): Promise<LibraryTrashItem[]> {
      const [cardRows, bookRows, presetRows] = await Promise.all([
        cards.listTrashed(),
        books.listTrashed(),
        presets.listTrashed(),
      ]);
      const items: LibraryTrashItem[] = [
        ...cardRows.map((row) => ({
          kind: (row.library === "persona" ? "persona" : "character") as LibraryTrashKind,
          id: row.id,
          name: cardName(row.data),
          imagePath: row.avatarPath ?? null,
          deletedAt: row.deletedAt as string,
        })),
        ...bookRows.map((row) => ({
          kind: "lorebook" as const,
          id: row.id,
          name: row.name,
          imagePath: row.imagePath ?? null,
          deletedAt: row.deletedAt as string,
        })),
        ...presetRows.map((row) => ({
          kind: "preset" as const,
          id: row.id,
          name: row.name,
          imagePath: row.imagePath ?? null,
          deletedAt: row.deletedAt as string,
        })),
      ];
      return items.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt) || a.name.localeCompare(b.name));
    },

    /** Puts a trashed item back. False when it is not in Recently deleted as that kind. */
    async restore(kind: LibraryTrashKind, id: string): Promise<boolean> {
      if (!(await isTrashedAs(kind, id))) return false;
      if (kind === "character" || kind === "persona") return cards.restoreTrashed(id);
      if (kind === "lorebook") return books.restoreTrashed(id);
      return presets.restoreTrashed(id);
    },

    /** Removes a trashed item for good. False when it is not in Recently deleted as that kind. */
    async purge(kind: LibraryTrashKind, id: string): Promise<boolean> {
      if (!(await isTrashedAs(kind, id))) return false;
      const purge = purgersByDb.get(db)?.get(purgerKind(kind));
      if (!purge) throw new Error(`No delete-for-good is registered for ${kind}`);
      return purge(id);
    },

    /** Removes everything in Recently deleted for good. Returns how many items went. */
    async empty(): Promise<number> {
      let purged = 0;
      for (const item of await this.list()) if (await this.purge(item.kind, item.id)) purged += 1;
      return purged;
    },

    /** Removes items that have been in Recently deleted longer than the retention period. Returns how many. */
    async purgeExpired(nowMs = Date.now()): Promise<number> {
      const expired: Array<[LibraryTrashKind, string]> = [];
      for (const id of await cards.listExpiredTrash(nowMs, LIBRARY_TRASH_RETENTION_MS)) {
        const card = await cards.getByIdIncludingTrashed(id);
        expired.push([card?.library === "persona" ? "persona" : "character", id]);
      }
      for (const id of await books.listExpiredTrash(nowMs, LIBRARY_TRASH_RETENTION_MS)) expired.push(["lorebook", id]);
      for (const id of await presets.listExpiredTrash(nowMs, LIBRARY_TRASH_RETENTION_MS)) expired.push(["preset", id]);
      let purged = 0;
      for (const [kind, id] of expired) {
        try {
          if (await this.purge(kind, id)) purged += 1;
        } catch (error) {
          logger.warn(error, "Could not remove the deleted %s %s for good; the next sweep tries again", kind, id);
        }
      }
      return purged;
    },
  };
}
