// Game: the Journal kept on a game's chat (#10605): an entry added, edited or removed, and the Journal read with
// what the party found since brought in.
import { z } from "zod";
import {
  gameRouteJournalEntryBodySchema,
  type GameNpc,
  gameRouteEntryIndexSchema,
  gameRouteJournalEntriesBodySchema,
  gameMemoryEdits,
} from "@marinara-engine/shared";
import { createChatsStorage, withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import { parseMeta } from "./game-chat-records.js";
import {
  type Journal,
  createJournal,
  addLocationEntry,
  addNpcEntry,
  addCombatEntry,
  upsertQuest,
  addInventoryEntry,
  addEventEntry,
  addNoteEntry,
  buildStructuredRecap,
} from "./journal.service.js";
import { GameRouteRefusal } from "./game-request-results.js";
import type { DB } from "../../db/connection.js";
import { createGameMetaLoaders } from "./game-meta-loaders.js";
import { readGameBondPairs } from "./game-bonds.service.js";
import { readGameMemories } from "./game-memories.service.js";

export function createGameJournal(db: DB) {
  const { buildHydratedGameMeta } = createGameMetaLoaders(db);

  const addJournalEntry = async ({ chatId, type, data }: z.infer<typeof gameRouteJournalEntryBodySchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    let journal = (meta.gameJournal as Journal) ?? createJournal();

    switch (type) {
      case "location":
        journal = addLocationEntry(journal, data.location as string, data.description as string);
        break;
      case "npc":
        journal = addNpcEntry(journal, data.npc as GameNpc, data.interaction as string);
        break;
      case "combat":
        journal = addCombatEntry(journal, data.description as string, data.outcome as "victory" | "defeat" | "fled");
        break;
      case "quest":
        journal = upsertQuest(journal, data.quest as Parameters<typeof upsertQuest>[1]);
        break;
      case "item":
        journal = addInventoryEntry(
          journal,
          data.item as string,
          data.action as "acquired" | "used" | "lost" | "removed",
          data.quantity as number,
        );
        break;
      case "event":
        journal = addEventEntry(journal, data.title as string, data.content as string);
        break;
      case "note":
        journal = addNoteEntry(journal, data.title as string, data.content as string, {
          readableType: data.readableType === "book" || data.readableType === "note" ? data.readableType : undefined,
          sourceMessageId: typeof data.sourceMessageId === "string" ? data.sourceMessageId : undefined,
          sourceSegmentIndex: typeof data.sourceSegmentIndex === "number" ? data.sourceSegmentIndex : undefined,
        });
        break;
    }

    await chats.patchMetadata(chatId, () => ({ gameJournal: journal }));

    return { journal };
  };

  // Hydration can discover a new journal entry. Serialize it with pending room replies and tracker edits.
  const readJournal = (chatId: string) =>
    withChatMetadataPatchQueue(chatId, async () => {
      const chats = createChatsStorage(db);
      const chat = await chats.getById(chatId);
      if (!chat) throw new Error("Chat not found");

      const meta = parseMeta(chat.metadata);
      const hydratedMeta = await buildHydratedGameMeta(chatId, meta);
      const originalJournal = (meta.gameJournal as Journal) ?? createJournal();
      const journal = (hydratedMeta.gameJournal as Journal) ?? createJournal();
      if (JSON.stringify(journal) !== JSON.stringify(originalJournal)) {
        const { gameMap, gameMaps, activeGameMapId, gameNpcs } = hydratedMeta;
        await chats.patchMetadata(
          chatId,
          () => ({ gameJournal: journal, gameMap, gameMaps, activeGameMapId, gameNpcs }),
          { metadataQueueHeld: true },
        );
      }
      const sessionNumber = (meta.gameSessionNumber as number) ?? 1;
      const playerNotes = (meta.gamePlayerNotes as string) ?? "";
      const bonds = await readGameBondPairs(db, chatId, meta).catch(() => []);
      const memories = Object.values(readGameMemories(meta, await chats.listMessages(chatId).catch(() => []))).map(
        (person) => ({ ...person, memories: [...person.memories].reverse() }),
      );
      return {
        journal,
        recap: buildStructuredRecap(journal, sessionNumber),
        playerNotes,
        bonds,
        memories,
        memoryEdits: gameMemoryEdits(meta),
      };
    });

  const editJournalEntry = async (
    chatId: string,
    entryIndex: z.infer<typeof gameRouteEntryIndexSchema>,
    { title, content }: z.infer<typeof gameRouteJournalEntriesBodySchema>,
  ) => {
    const chats = createChatsStorage(db);
    let nextJournal: Journal | null = null;
    const updated = await chats.patchMetadata(chatId, (current) => {
      const journal = (current.gameJournal as Journal) ?? createJournal();
      const entry = journal.entries[entryIndex];
      if (!entry) {
        throw Object.assign(new Error("Journal entry not found"), { statusCode: 404 });
      }
      const entries = [...journal.entries];
      entries[entryIndex] = { ...entry, title, content };
      nextJournal = { ...journal, entries };
      return { gameJournal: nextJournal };
    });
    if (!updated || !nextJournal) return new GameRouteRefusal(404, { error: "Chat not found" });

    return { journal: nextJournal };
  };

  const deleteJournalEntry = async (chatId: string, entryIndex: z.infer<typeof gameRouteEntryIndexSchema>) => {
    const chats = createChatsStorage(db);
    let nextJournal: Journal | null = null;
    const updated = await chats.patchMetadata(chatId, (current) => {
      const journal = (current.gameJournal as Journal) ?? createJournal();
      if (!journal.entries[entryIndex]) {
        throw Object.assign(new Error("Journal entry not found"), { statusCode: 404 });
      }
      nextJournal = {
        ...journal,
        entries: journal.entries.filter((_, index) => index !== entryIndex),
      };
      return { gameJournal: nextJournal };
    });
    if (!updated || !nextJournal) return new GameRouteRefusal(404, { error: "Chat not found" });

    return { journal: nextJournal };
  };

  return { addJournalEntry, readJournal, editJournalEntry, deleteJournalEntry };
}
