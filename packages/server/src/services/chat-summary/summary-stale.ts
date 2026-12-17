import {
  compileChatSummaryEntries,
  createChatSummaryEntry,
  estimateChatSummaryTokens,
  normalizeChatSummaryEntries,
} from "@marinara-engine/shared";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import type { DB } from "../../db/connection.js";
import { newId } from "../../utils/id-generator.js";
import { computeSummaryMessageRange, isMessageHiddenFromAI } from "../../routes/generate/generate-route-utils.js";
import { ChatRequestError } from "../chats/chat-request-error.js";
import { normalizeChatForResponse, type ChatsStorage } from "../chats/chat-records.js";
import {
  fingerprintSummaryMessages,
  isSummaryEntryStale,
  summaryEntryTextChanged,
  summarySourceFingerprint,
  summarySourceTexts,
  summaryStalenessTracked,
} from "../generation/summary-source-fingerprint.js";
import { withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import { createChatSummaryEntries, throwIfChatSummaryAborted } from "./summary-entries.js";
import { resolveRouteSummaryConnection, summarizeRoleplayMessages } from "./summary-generation.js";

/**
 * The summary entries whose messages changed since they were written (#10996), for the panel's "Messages changed"
 * badge. Entries written before fingerprints get one on this first check and count as current from then on; nobody
 * can tell whether they were edited by hand, so they count as that, and Re-summarize asks before it replaces them. Only
 * Roleplay chats with Advanced Memory off: Advanced Memory owns its summaries.
 */
export async function staleSummaryEntryIds(storage: ChatsStorage, chatId: string) {
  const { metaWithSummaryEntries } = createChatSummaryEntries(storage);
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  const chatMeta = await metaWithSummaryEntries(chat);
  if (!summaryStalenessTracked(chat.mode, chatMeta)) return { staleEntryIds: [] };
  const textById = summarySourceTexts(await storage.listMessages(chatId));
  const legacySummary = typeof chatMeta.summary === "string" ? chatMeta.summary : null;
  let entries = normalizeChatSummaryEntries(chatMeta.summaryEntries, { legacySummary });
  if (entries.some((entry) => !entry.sourceFingerprint && entry.messageIds?.length)) {
    let tracked = true as boolean;
    const updated = await storage.patchMetadata(
      chatId,
      (freshMeta) => {
        // Advanced Memory turned on meanwhile: it owns the summaries now, as if it had been on from the start.
        if (!summaryStalenessTracked(chat.mode, freshMeta)) {
          tracked = false;
          return {};
        }
        let stamped = false;
        const next = normalizeChatSummaryEntries(freshMeta.summaryEntries, {
          legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
        }).map((entry) => {
          if (entry.sourceFingerprint || !entry.messageIds?.length) return entry;
          stamped = true;
          return {
            ...entry,
            sourceFingerprint: summarySourceFingerprint(entry.messageIds, textById),
            editedByHand: true,
          };
        });
        entries = next;
        return stamped ? { summaryEntries: next } : {};
      },
      { touchUpdatedAt: false, withSummaryEntries: true },
    );
    if (!updated) throw new ChatRequestError(404, { error: "Chat not found" });
    if (!tracked) return { staleEntryIds: [] };
  }
  return { staleEntryIds: entries.filter((entry) => isSummaryEntryStale(entry, textById)).map((entry) => entry.id) };
}

/**
 * Write one summary entry again from its own messages (#10996), with the chat's current summary prompt and context
 * sources. The entry keeps its id, place, on/off state and the messages it hid; nothing new is hidden. With private
 * notes on, the reply's notes replace the old ones; with them off, the stored notes stay. An entry that may hold hand
 * edits is replaced only with `handEditConfirmed`, so the user is asked even when the panel's copy is older.
 */
export async function resummarizeSummaryEntry(
  db: DB,
  storage: ChatsStorage,
  chatId: string,
  entryId: string,
  requestBody: unknown,
  signal: AbortSignal,
) {
  const { metaWithSummaryEntries, withSummaryEntries } = createChatSummaryEntries(storage);
  // One turn of the chat's metadata queue for the entries and the messages: a manual Hide from AI releases the
  // summary's claim and sets the message's flag in one turn too, so these reads see a hide whole or not at all.
  const { chat, chatMeta, storedEntries, allMessages } = await withChatMetadataPatchQueue(chatId, async () => {
    const found = await storage.getById(chatId);
    if (!found) throw new ChatRequestError(404, { error: "Chat not found" });
    const meta = await metaWithSummaryEntries(found);
    return {
      chat: found,
      chatMeta: meta,
      storedEntries: normalizeChatSummaryEntries(meta.summaryEntries, {
        legacySummary: typeof meta.summary === "string" ? meta.summary : null,
      }),
      allMessages: await storage.listMessages(chatId),
    };
  });
  if (!summaryStalenessTracked(chat.mode, chatMeta)) {
    throw new ChatRequestError(409, {
      error: "Only Roleplay chats without Advanced Memory can re-summarize an entry",
      code: "unsupported",
    });
  }
  const entry = storedEntries.find((candidate) => candidate.id === entryId);
  if (!entry) throw new ChatRequestError(404, { error: "Summary entry not found" });
  // Absent `hiddenMessageIds` means the entry hid nothing, as the delete path reads an entry's own claim, so a
  // message hidden by hand stays out; known limit: an entry from before `hiddenMessageIds` whose own messages are
  // hidden is refused (`noMessages`) or rewritten from its visible messages.
  const covered = new Set(entry.messageIds ?? []);
  const summaryHidden = new Set(storedEntries.flatMap((candidate) => candidate.hiddenMessageIds ?? []));
  const selectedMessages = allMessages.filter(
    (message) => covered.has(message.id) && (!isMessageHiddenFromAI(message) || summaryHidden.has(message.id)),
  );
  if (selectedMessages.length === 0) {
    throw new ChatRequestError(400, {
      error: "None of this summary's messages are left, or all are hidden from the AI",
      code: "noMessages",
    });
  }
  if (selectedMessages.length > 500) {
    throw new ChatRequestError(400, {
      error: "Summaries of more than 500 messages can't be written again at once",
      code: "tooLarge",
    });
  }
  const body = (requestBody ?? {}) as Record<string, unknown>;
  // A hand edit is replaced only once the user said yes. The panel asks first, but its copy can be older than this
  // one (another tab, or a summary from before tracking): then this answer makes it ask. An entry no status check has
  // stamped yet counts as hand-edited too, as the check would mark it.
  if ((entry.editedByHand || !entry.sourceFingerprint) && body.handEditConfirmed !== true) {
    throw new ChatRequestError(409, { error: "This summary may hold edits made by hand", code: "confirm" });
  }
  const promptTemplateId =
    typeof body.promptTemplateId === "string" && body.promptTemplateId.trim()
      ? body.promptTemplateId.trim()
      : typeof chatMeta.activeSummaryPromptTemplateId === "string" && chatMeta.activeSummaryPromptTemplateId.trim()
        ? chatMeta.activeSummaryPromptTemplateId.trim()
        : null;
  const connection = await resolveRouteSummaryConnection(db, chat, chatMeta);
  if ("error" in connection) throw new ChatRequestError(400, { error: connection.error });
  const range = computeSummaryMessageRange(allMessages, selectedMessages);
  const summarized = await summarizeRoleplayMessages(db, {
    chat,
    chatMeta,
    allMessages,
    selectedMessages,
    rangeStartIndex: range?.startIndex,
    rangeEndIndex: range?.endIndex,
    promptTemplateId,
    connection,
    debugMode: body.debugMode === true || isDebugAgentsEnabled(),
    debugLabel: "resummarize",
    signal,
    excludeEntryId: entry.id,
  });
  if (!summarized) return null;
  if ("error" in summarized) throw new ChatRequestError(500, { error: summarized.error });
  const { parsedSummary, summaryText, privateNotes, privateNotesOn } = summarized;

  // Refusals throw inside the updater, so storage writes nothing and the chat keeps its place among recent chats.
  const updated = await storage.patchMetadata(
    chatId,
    (freshMeta) => {
      throwIfChatSummaryAborted(signal);
      // Advanced Memory turned on while the model wrote: its entries stay as they are.
      if (!summaryStalenessTracked(chat.mode, freshMeta)) {
        throw new ChatRequestError(409, {
          error: "Only Roleplay chats without Advanced Memory can re-summarize an entry",
          code: "unsupported",
        });
      }
      const entries = normalizeChatSummaryEntries(freshMeta.summaryEntries, {
        legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
      });
      const current = entries.find((candidate) => candidate.id === entry.id);
      if (!current) throw new ChatRequestError(404, { error: "Summary entry not found" });
      // Edited or re-covered while the model wrote: the new text would overwrite that change.
      if (
        summaryEntryTextChanged(entry, current) ||
        JSON.stringify(current.messageIds ?? []) !== JSON.stringify(entry.messageIds ?? [])
      ) {
        throw new ChatRequestError(409, {
          error: "This summary changed while it was being written again",
          code: "changed",
        });
      }
      const now = new Date().toISOString();
      const surviving = new Set(selectedMessages.map((message) => message.id));
      const replacement = createChatSummaryEntry(
        {
          ...current,
          title: parsedSummary.title || current.title,
          timeframe: parsedSummary.timeframe || current.timeframe,
          content: summaryText,
          privateNotes: privateNotesOn ? privateNotes : current.privateNotes,
          messageIds: selectedMessages.map((message) => message.id),
          messageCount: selectedMessages.length,
          rangeStartIndex: range?.startIndex ?? current.rangeStartIndex,
          rangeEndIndex: range?.endIndex ?? current.rangeEndIndex,
          hiddenMessageIds: current.hiddenMessageIds?.filter((id) => surviving.has(id)),
          sourceFingerprint: fingerprintSummaryMessages(selectedMessages),
          // Anything kept from before (notes with Private notes off, a title or timeframe the reply left out)
          // may hold a hand edit, so the mark stays with it. An entry no check has stamped counts as marked.
          editedByHand:
            (current.editedByHand || !current.sourceFingerprint) &&
            ((!privateNotesOn && current.privateNotes?.length) ||
              (!parsedSummary.title && current.title) ||
              (!parsedSummary.timeframe && current.timeframe))
              ? true
              : undefined,
          promptTemplateId,
          tokenEstimate: estimateChatSummaryTokens(summaryText),
          updatedAt: now,
        },
        { createId: newId, now },
      );
      const nextEntries = entries.map((candidate) => (candidate.id === entry.id ? replacement : candidate));
      return { summaryEntries: nextEntries, summary: compileChatSummaryEntries(nextEntries) };
    },
    { withSummaryEntries: true },
  );
  if (!updated) throw new ChatRequestError(404, { error: "Chat not found" });
  return normalizeChatForResponse(await withSummaryEntries(updated));
}
