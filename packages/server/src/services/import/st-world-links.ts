// ──────────────────────────────────────────────
// SillyTavern lorebook links: a card's World Info book, a persona's book, extra books per character and the
// books on for every chat. SillyTavern links them by the book's name; here a lorebook links by id, so an import
// finds the lorebook of that name and links it.
// ──────────────────────────────────────────────
import type { DB } from "../../db/connection.js";
import { normalizeTextForMatch } from "@marinara-engine/shared";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";

type LorebookRow = { id: string; name: string; characterIds: string[]; personaIds: string[]; isGlobal: boolean };

/**
 * A book's name as SillyTavern refers to it: its file name, so a trailing ".json" does not count. Case, spaces,
 * dashes and underscores do not count either, so a file saved as "saltmarsh-world-info" links to a card that names
 * "Saltmarsh World Info".
 */
export function stBookKey(name: unknown): string {
  return typeof name === "string"
    ? normalizeTextForMatch(name.replace(/\.json$/i, "").replace(/[-_]+/gu, " ")).trim()
    : "";
}

/** A name taken from a file name: "st-preset-storyteller" reads "st preset storyteller". Other names are kept. */
export function nameFromFileName(fileName: string): string {
  const name = fileName.replace(/\.json$/i, "").trim();
  return /\s/u.test(name) ? name : name.replace(/[-_]+/gu, " ").trim() || name;
}

/**
 * The name a book linked to a card's World Info should carry: a book named from its file ("saltmarsh-world-info")
 * or written all in lower case takes the name the card gives it ("Saltmarsh World Info"); other names are kept.
 */
export function stLinkedBookName(bookName: string, cardWorldName: string): string {
  const fromFile = (/[-_]/u.test(bookName) && !/\s/u.test(bookName.trim())) || bookName === bookName.toLowerCase();
  return fromFile && cardWorldName.trim() && stBookKey(bookName) === stBookKey(cardWorldName)
    ? cardWorldName.trim()
    : bookName;
}

/** The World Info book a card names (`data.extensions.world`), or "" when it names none. */
export function stCardWorldName(card: unknown): string {
  if (!card || typeof card !== "object") return "";
  const record = card as Record<string, unknown>;
  const inner = record.data && typeof record.data === "object" ? (record.data as Record<string, unknown>) : record;
  const extensions =
    inner.extensions && typeof inner.extensions === "object" ? (inner.extensions as Record<string, unknown>) : {};
  return typeof extensions.world === "string" ? extensions.world.trim() : "";
}

/** The name of the lorebook a card carries inside it (`character_book.name`), or "". */
export function stCardEmbeddedBookName(card: unknown): string {
  if (!card || typeof card !== "object") return "";
  const record = card as Record<string, unknown>;
  const inner = record.data && typeof record.data === "object" ? (record.data as Record<string, unknown>) : record;
  const book = inner.character_book;
  return book && typeof book === "object" && typeof (book as Record<string, unknown>).name === "string"
    ? ((book as Record<string, unknown>).name as string).trim()
    : "";
}

/**
 * Lorebooks by SillyTavern name, read once. When two share a name, the one this import made wins (`preferIds`),
 * else the newest.
 */
export async function createSTLorebookLinker(db: DB, preferIds: Iterable<string> = []) {
  const storage = createLorebooksStorage(db);
  const preferred = new Set(preferIds);
  const rows = (await storage.list()) as unknown as Array<LorebookRow & { updatedAt?: string }>;
  const byName = new Map<string, LorebookRow & { updatedAt?: string }>();
  for (const row of rows) {
    const key = stBookKey(row.name);
    if (!key) continue;
    const current = byName.get(key);
    const better =
      !current ||
      (preferred.has(row.id) && !preferred.has(current.id)) ||
      (preferred.has(row.id) === preferred.has(current.id) && (row.updatedAt ?? "") > (current.updatedAt ?? ""));
    if (better) byName.set(key, row);
  }

  return {
    find(name: string) {
      return byName.get(stBookKey(name)) ?? null;
    },
    /** Links the book to the character; the book's name when it is linked now or already was, else null. */
    async linkCharacter(name: string, characterId: string) {
      const book = byName.get(stBookKey(name));
      if (!book) return null;
      const linkedName = stLinkedBookName(book.name, name);
      if (!book.characterIds.includes(characterId) || linkedName !== book.name) {
        book.characterIds = [...new Set([...book.characterIds, characterId])];
        book.name = linkedName;
        await storage.update(book.id, { characterIds: book.characterIds, name: linkedName });
      }
      return book.name;
    },
    async linkPersona(name: string, personaId: string) {
      const book = byName.get(stBookKey(name));
      if (!book) return null;
      if (!book.personaIds.includes(personaId)) {
        book.personaIds = [...book.personaIds, personaId];
        await storage.update(book.id, { personaIds: book.personaIds });
      }
      return book.name;
    },
    /** Turns the book on in one chat, as SillyTavern's chat lorebook (`chat_metadata.world_info`) is. */
    async linkChat(name: string, chatId: string) {
      const book = byName.get(stBookKey(name));
      if (!book) return null;
      await createChatsStorage(db).patchMetadata(chatId, (current) => {
        const active = Array.isArray(current.activeLorebookIds) ? (current.activeLorebookIds as unknown[]) : [];
        return active.includes(book.id) ? {} : { activeLorebookIds: [...active, book.id] };
      });
      return book.name;
    },
    /** Turns the book on for every chat, as SillyTavern's globally selected books are. */
    async makeGlobal(name: string) {
      const book = byName.get(stBookKey(name));
      if (!book) return null;
      if (!book.isGlobal) {
        book.isGlobal = true;
        await storage.update(book.id, { isGlobal: true });
      }
      return book.name;
    },
  };
}

/** Links the characters whose card names this book as their World Info. Returns their names. */
export async function linkSTBookToCards(db: DB, lorebookId: string, bookName: string): Promise<string[]> {
  const key = stBookKey(bookName);
  if (!key) return [];
  const characters = createCharactersStorage(db);
  const storage = createLorebooksStorage(db);
  const linked: string[] = [];
  const ids: string[] = [];
  let worldName = "";
  for (const row of (await characters.list()) as Array<{ id: string; data: string }>) {
    let card: unknown;
    try {
      card = JSON.parse(row.data);
    } catch {
      continue;
    }
    if (stBookKey(stCardWorldName(card)) !== key) continue;
    ids.push(row.id);
    worldName ||= stCardWorldName(card);
    linked.push(String((card as { name?: unknown }).name ?? ""));
  }
  if (ids.length === 0) return [];
  const book = await storage.getById(lorebookId);
  if (!book) return [];
  const current = (book as { characterIds?: string[] }).characterIds ?? [];
  const name = stLinkedBookName(String((book as { name?: unknown }).name ?? bookName), worldName);
  await storage.update(lorebookId, { characterIds: [...new Set([...current, ...ids])], name });
  return linked;
}
