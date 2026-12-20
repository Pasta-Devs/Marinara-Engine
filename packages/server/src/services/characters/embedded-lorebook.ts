// A character card's own lorebook (`data.character_book`, #10173): importing it as a linked lorebook, and embedding a
// linked character lorebook into the card so it exports with it. Moved out of routes/characters.routes.ts (#10605).
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { createCharactersStorage, withCharacterUpdateQueue } from "../storage/characters.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { importSTLorebook } from "../import/st-lorebook.importer.js";
import {
  embedLorebookIntoCharacter,
  getEmbeddedLorebookId,
  syncCharacterBookFromLorebook,
} from "../lorebook/character-book-sync.js";
import { refuse } from "./card-refusal.js";

/** The card's own lorebook changed between the route's read and the import's commit (#10173). */
class CardBookChangedError extends Error {}

/** Import the card's embedded lorebook as a lorebook linked to the card, or refresh the one it was imported as. */
export async function importEmbeddedLorebook(db: DB, id: string) {
  const storage = createCharactersStorage(db);
  // Lock order (#10173): chat metadata queues (a reimport takes them all), then the card's update queue, then the
  // import's transaction. A package holding a chat lock may be waiting on the card queue (updateCharacterExtensions),
  // so the card queue is never held while waiting for the chat queues. The card is read before the locks; under
  // them, beforeCommit checks that its book is unchanged, and the import starts over with the newer book if not.
  for (let attempt = 1; ; attempt++) {
    const char = await storage.getById(id);
    if (!char) return refuse(404, "Character not found");

    const charData = JSON.parse(char.data) as Record<string, unknown>;
    const book = charData.character_book as { entries?: unknown[] } | null | undefined;
    const entries = Array.isArray(book?.entries) ? book.entries : [];
    if (entries.length === 0) {
      return refuse(400, "Character does not have an embedded lorebook");
    }
    const bookAsRead = JSON.stringify(book ?? null);

    const extensions =
      charData.extensions && typeof charData.extensions === "object"
        ? (charData.extensions as Record<string, unknown>)
        : {};
    const importMetadata =
      extensions.importMetadata && typeof extensions.importMetadata === "object"
        ? (extensions.importMetadata as Record<string, unknown>)
        : {};
    const embeddedLorebookMetadata =
      importMetadata.embeddedLorebook && typeof importMetadata.embeddedLorebook === "object"
        ? (importMetadata.embeddedLorebook as Record<string, unknown>)
        : {};

    const pointerAsRead =
      typeof embeddedLorebookMetadata.lorebookId === "string" ? embeddedLorebookMetadata.lorebookId : null;

    let result: Awaited<ReturnType<typeof importSTLorebook>>;
    try {
      result = await importSTLorebook(
        // The card book's own settings (description, scan depth, token budget, recursion) come along.
        { ...book, name: String(charData.name ?? "Character Lorebook"), entries },
        db,
        {
          characterId: id,
          allowLocalImagePaths: true,
          namePrefix: String(charData.name ?? "Character"),
          existingLorebookId: pointerAsRead,
          aroundTransaction: (run) => withCharacterUpdateQueue(id, run),
          beforeCommit: async (tx, result) => {
            // Under the card queue (see above): the card as it is now, which no queued save can change before commit.
            const txCharacters = createCharactersStorage(tx);
            const fresh = await txCharacters.getById(id);
            if (!fresh) throw new Error("Character no longer exists");
            const freshData = JSON.parse(fresh.data) as Record<string, unknown>;
            const freshExtensions =
              freshData.extensions && typeof freshData.extensions === "object"
                ? ({ ...(freshData.extensions as Record<string, unknown>) } as Record<string, unknown>)
                : {};
            const freshImportMetadata =
              freshExtensions.importMetadata && typeof freshExtensions.importMetadata === "object"
                ? (freshExtensions.importMetadata as Record<string, unknown>)
                : {};
            const freshEmbedded =
              freshImportMetadata.embeddedLorebook && typeof freshImportMetadata.embeddedLorebook === "object"
                ? (freshImportMetadata.embeddedLorebook as Record<string, unknown>)
                : {};
            // The book and the pointer as the route read them: a different lorebook with the same content would pass
            // a book-only check, and the import would point the card back at the lorebook it read.
            const freshPointer = typeof freshEmbedded.lorebookId === "string" ? freshEmbedded.lorebookId : null;
            if (JSON.stringify(freshData.character_book ?? null) !== bookAsRead || freshPointer !== pointerAsRead) {
              throw new CardBookChangedError();
            }
            freshExtensions.importMetadata = {
              ...freshImportMetadata,
              embeddedLorebook: { ...freshEmbedded, hasEmbeddedLorebook: true, lorebookId: result.lorebookId },
            };

            const updated = await txCharacters.update(id, { extensions: freshExtensions as any });

            if (!updated) throw new Error("Character no longer exists");
            await syncCharacterBookFromLorebook(tx, result.lorebookId, { throwOnError: true });
          },
        },
      );
    } catch (error) {
      if (!(error instanceof CardBookChangedError)) throw error;
      if (attempt >= 3) {
        return refuse(409, "The character's lorebook kept changing during the import; try again");
      }
      continue;
    }

    return {
      success: true,
      lorebookId: result.lorebookId,
      entriesImported: result.entriesImported,
      reimported: result.reimported ?? false,
    };
  }
}

/**
 * Embed a standalone/linked character lorebook INTO this character's card
 * (data.character_book) so it exports with the card — the inverse of the
 * import above. Writes the lorebook's current entries and the forward
 * pointer; future /lorebooks edits then keep the embedded copy in sync.
 */
export async function embedLorebookInCard(db: DB, id: string, body: { lorebookId?: string } | undefined) {
  const storage = createCharactersStorage(db);
  const lorebooksStorage = createLorebooksStorage(db);
  const lorebookId = typeof body?.lorebookId === "string" ? body.lorebookId.trim() : "";
  if (!lorebookId) return refuse(400, "lorebookId is required");

  const char = await storage.getById(id);
  if (!char) return refuse(404, "Character not found");

  const lorebook = (await lorebooksStorage.getById(lorebookId)) as Record<string, unknown> | null;
  if (!lorebook) return refuse(404, "Lorebook not found");

  // A character card only carries a character-scoped book. Persona
  // lorebooks are identified by persona links and have no card slot.
  const personaIds = Array.isArray(lorebook.personaIds) ? (lorebook.personaIds as unknown[]) : [];
  if (
    personaIds.length > 0 ||
    typeof lorebook.personaId === "string" ||
    (typeof lorebook.category === "string" && lorebook.category !== "character")
  ) {
    return refuse(400, "Only character lorebooks can be embedded into a character card.");
  }

  // A card has a single character_book slot. Allow only when the slot is
  // empty or already belongs to this lorebook (refresh); never clobber a
  // different embedded book or an unpointered baked snapshot.
  const charData = JSON.parse(char.data) as Record<string, unknown>;
  const currentEmbeddedId = getEmbeddedLorebookId(charData);
  const hasBook = charData.character_book !== null && charData.character_book !== undefined;
  const slotBelongsToThis = currentEmbeddedId === lorebookId;
  const slotEmpty = !currentEmbeddedId && !hasBook;
  if (!slotBelongsToThis && !slotEmpty) {
    return refuse(409, "This character already has an embedded lorebook. Remove it first, then embed this one.");
  }

  // Ensure the book is linked to this character so it auto-activates and
  // stays live-syncable — additively (union), never replacing other links.
  const linkedIds = Array.isArray(lorebook.characterIds) ? (lorebook.characterIds as string[]) : [];
  const linkAdded = !linkedIds.includes(id);
  if (linkAdded) {
    await lorebooksStorage.update(lorebookId, {
      characterIds: Array.from(new Set([...linkedIds, id])),
    });
  }

  let result: Awaited<ReturnType<typeof embedLorebookIntoCharacter>>;
  try {
    result = await embedLorebookIntoCharacter(db, id, lorebookId);
  } catch (err) {
    if (linkAdded) {
      try {
        await lorebooksStorage.update(lorebookId, { characterIds: linkedIds });
      } catch (rollbackErr) {
        logger.error(rollbackErr, "Failed to roll back lorebook link after embedded lorebook write failed");
      }
    }
    throw err;
  }
  return {
    success: true,
    lorebookId,
    entriesEmbedded: result.entriesEmbedded,
    refreshed: result.refreshed,
    characterBook: result.characterBook,
  };
}
