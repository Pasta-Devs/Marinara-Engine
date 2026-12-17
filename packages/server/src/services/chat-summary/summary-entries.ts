// A chat's summary entries: reading them with its metadata, adding one that hides its messages, and editing them.
import { maskChatRowSecrets } from "../../utils/stored-secrets.js";
import {
  appendChatSummaryEntryToMetadata,
  compileChatSummaryEntries,
  normalizeChatSummaryPrivateNotes,
  createChatSummaryEntry,
  getChatSummaryMessageIdsToUnhideAfterDelete,
  normalizeChatSummaryEntries,
  normalizeAdvancedMemorySettings,
  summariesPatchSchema,
  type ChatSummaryEntry,
} from "@marinara-engine/shared";
import { withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import { newId } from "../../utils/id-generator.js";
import {
  capSummarizedHistory,
  claimReclaimedSummaryHiding,
  planSummaryEntryHiding,
  selectSummaryRangeMessages,
  parseExtra,
  resolveRoleplaySummaryTail,
  isMessageHiddenFromAI,
  chatHistoryDropStep,
} from "../../routes/generate/generate-route-utils.js";
import { ChatRequestError } from "../chats/chat-request-error.js";
import { normalizeChatForResponse, type ChatsStorage } from "../chats/chat-records.js";

export function throwIfChatSummaryAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw signal.reason instanceof Error ? signal.reason : new Error("Chat summary cancelled");
  }
}

export type SummaryEntriesPatchBody =
  | { operation: "replace"; entry: Partial<ChatSummaryEntry> & { id: string; content: string } }
  | { operation: "delete"; entryId?: string; entryIds?: string[] }
  | { operation: "toggle"; entryId?: string; entryIds?: string[]; enabled: boolean }
  | { operation: "reorder"; entryIds: string[] };

/** Summary-entry helpers bound to one chats storage, as the chat routes and services share them. */
export function createChatSummaryEntries(storage: ChatsStorage) {
  /**
   * A chat's metadata with its summary entries, which live in their own table (#10629). Only replies that show or
   * change a chat's summaries carry them; the rest leave the key out, which the client reads as "unchanged".
   */
  const metaWithSummaryEntries = async (chat: { id: string; metadata: unknown }) => {
    const meta = parseExtra(chat.metadata) as Record<string, unknown>;
    meta.summaryEntries = await storage.getSummaryEntries(chat.id, chat.metadata);
    return meta;
  };
  /** A chat row whose metadata carries its summary entries again, for the responses the Summaries panel reads. */
  const withSummaryEntries = async <T extends { id: string; metadata: string } | null | undefined>(chat: T) => {
    if (!chat) return chat;
    return { ...chat, metadata: JSON.stringify(await metaWithSummaryEntries(chat)) };
  };

  /**
   * Append a summary entry and recompile the prompt-facing summary without replacing concurrent metadata
   * changes. When the chat hides summarized messages, the entry's messages (minus the protected tail) are
   * hidden first, along with older summarized messages that have aged out of the tail since (their entries
   * own those). Hiding and the entry write share the per-chat queue with deletion, so neither can
   * interleave between them, and a failed write unhides again. `chatId` keys that queue.
   */
  const appendSummaryEntryHidingMessages = async (
    chatId: string,
    entry: Partial<ChatSummaryEntry> & { content: string; messageIds: string[] },
    options: { signal?: AbortSignal; metadata?: Record<string, unknown> } = {},
  ) => {
    const checkAborted = () => {
      if (options.signal) throwIfChatSummaryAborted(options.signal);
    };
    let hideMessageIds: string[] = [];
    let appended = null as ReturnType<typeof appendChatSummaryEntryToMetadata> | null;
    const updatedChat = await withChatMetadataPatchQueue(chatId, async () => {
      checkAborted();
      const [latestChat, latestMessages] = await Promise.all([storage.getById(chatId), storage.listMessages(chatId)]);
      if (!latestChat) return null;
      checkAborted();
      const latestMeta = await metaWithSummaryEntries(latestChat);
      // A repeated save of the same new entry (say, a retried request) finds it already written.
      const alreadySaved =
        !!entry.id &&
        normalizeChatSummaryEntries(latestMeta.summaryEntries, {
          legacySummary: typeof latestMeta.summary === "string" ? latestMeta.summary : null,
        }).some((existing) => existing.id === entry.id);
      if (alreadySaved) return withSummaryEntries(latestChat);
      const plannedEntries = normalizeChatSummaryEntries(latestMeta.summaryEntries, {
        legacySummary: typeof latestMeta.summary === "string" ? latestMeta.summary : null,
      });
      const hidePlan =
        latestMeta.hideSummarisedMessages === true
          ? planSummaryEntryHiding({
              messages: latestMessages,
              entries: plannedEntries,
              entryMessageIds: entry.messageIds,
              tail: resolveRoleplaySummaryTail(latestMeta.summaryTailMessages),
              historyDropStep: chatHistoryDropStep(latestMeta),
            })
          : null;
      checkAborted();
      hideMessageIds =
        hidePlan && hidePlan.allIds.length > 0
          ? await storage.bulkSetHiddenFromAI(
              chatId,
              hidePlan.allIds,
              true,
              {},
              { respectManualIds: new Set(hidePlan.reclaimByEntry.flat()) },
            )
          : [];
      const flipped = new Set(hideMessageIds);
      const entryHiddenMessageIds = (hidePlan?.entryHideIds ?? []).filter((id) => flipped.has(id));

      try {
        const updated = await storage.patchMetadata(
          chatId,
          (freshMeta) => {
            checkAborted();
            const now = new Date().toISOString();
            // Older entries take the messages hidden for them before the append prunes old automated entries,
            // so an entry that now owns a hidden message is kept.
            const claimedMeta = hidePlan
              ? {
                  ...freshMeta,
                  summaryEntries: claimReclaimedSummaryHiding(
                    normalizeChatSummaryEntries(freshMeta.summaryEntries, {
                      legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
                    }),
                    plannedEntries,
                    hidePlan,
                    hideMessageIds,
                    now,
                  ),
                }
              : freshMeta;
            appended = appendChatSummaryEntryToMetadata(
              claimedMeta,
              {
                ...entry,
                ...(entryHiddenMessageIds.length > 0 ? { hiddenMessageIds: entryHiddenMessageIds } : {}),
                createdAt: entry.createdAt ?? now,
                updatedAt: now,
              },
              { createId: newId, now },
            );
            return { summary: appended.summary, summaryEntries: appended.entries, ...options.metadata };
          },
          { metadataQueueHeld: true, withSummaryEntries: true },
        );
        if (!updated && hideMessageIds.length > 0) {
          await storage.bulkSetHiddenFromAI(chatId, hideMessageIds, false);
        }
        return maskChatRowSecrets(await withSummaryEntries(updated));
      } catch (err) {
        if (hideMessageIds.length > 0) {
          await storage.bulkSetHiddenFromAI(chatId, hideMessageIds, false);
        }
        throw err;
      }
    });
    return { updatedChat, hideMessageIds, appended };
  };
  return { metaWithSummaryEntries, withSummaryEntries, appendSummaryEntryHidingMessages };
}

/** Merges day and week summaries entry by entry, so concurrent edits keep each other's days. */
export async function patchConversationSummaries(storage: ChatsStorage, chatId: string, body: unknown) {
  const parsed = summariesPatchSchema.safeParse(body);
  if (!parsed.success) {
    throw new ChatRequestError(400, { error: "Invalid summaries payload", issues: parsed.error.issues });
  }
  const updated = await storage.patchMetadata(chatId, (current) => ({
    daySummaries: {
      ...((current.daySummaries as Record<string, unknown>) ?? {}),
      ...(parsed.data.daySummaries ?? {}),
    },
    weekSummaries: {
      ...((current.weekSummaries as Record<string, unknown>) ?? {}),
      ...(parsed.data.weekSummaries ?? {}),
    },
  }));
  if (!updated) throw new ChatRequestError(404, { error: "Chat not found" });
  return normalizeChatForResponse(updated);
}

export async function patchChatSummaryEntries(storage: ChatsStorage, chatId: string, body: SummaryEntriesPatchBody) {
  const { metaWithSummaryEntries, withSummaryEntries, appendSummaryEntryHidingMessages } =
    createChatSummaryEntries(storage);
  let deleteEntryIds: string[] = [];
  if (!body || typeof body !== "object" || !("operation" in body)) {
    throw new ChatRequestError(400, { error: "Invalid summary entry operation" });
  }
  if (body.operation === "replace") {
    if (
      !body.entry ||
      typeof body.entry.id !== "string" ||
      !body.entry.id.trim() ||
      typeof body.entry.content !== "string" ||
      (!body.entry.content.trim() && normalizeChatSummaryPrivateNotes(body.entry.privateNotes).length === 0)
    ) {
      throw new ChatRequestError(400, { error: "replace requires entry.id and entry.content or private notes" });
    }
  } else if (body.operation === "delete") {
    const requestedIds = Array.isArray(body.entryIds) ? body.entryIds : [body.entryId];
    if (
      requestedIds.length === 0 ||
      !requestedIds.every((id) => typeof id === "string" && id.trim()) ||
      new Set(requestedIds).size !== requestedIds.length
    ) {
      throw new ChatRequestError(400, { error: "delete requires entryId or unique entryIds" });
    }
    deleteEntryIds = requestedIds as string[];
  } else if (body.operation === "toggle") {
    const ids = body.entryIds ?? [body.entryId];
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      !ids.every((id) => typeof id === "string" && id.trim()) ||
      new Set(ids).size !== ids.length ||
      typeof body.enabled !== "boolean"
    ) {
      throw new ChatRequestError(400, { error: "toggle requires entryId or unique entryIds and enabled" });
    }
  } else if (body.operation === "reorder") {
    if (
      !Array.isArray(body.entryIds) ||
      body.entryIds.length === 0 ||
      !body.entryIds.every((id) => typeof id === "string" && id.trim()) ||
      new Set(body.entryIds).size !== body.entryIds.length
    ) {
      throw new ChatRequestError(400, { error: "reorder requires unique entryIds" });
    }
  } else {
    throw new ChatRequestError(400, { error: "Unsupported summary entry operation" });
  }

  // A new entry written for a message range covers and hides that range exactly as Generate does.
  const rangeEntry = body.operation === "replace" && body.entry.sourceMode === "range" ? body.entry : null;
  if (rangeEntry) {
    const chat = await storage.getById(chatId);
    if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
    const meta = await metaWithSummaryEntries(chat);
    const existingEntries = normalizeChatSummaryEntries(meta.summaryEntries, {
      legacySummary: typeof meta.summary === "string" ? meta.summary : null,
    });
    if (!existingEntries.some((entry) => entry.id === rangeEntry.id)) {
      const { rangeStartIndex, rangeEndIndex } = rangeEntry;
      if (
        !Number.isInteger(rangeStartIndex) ||
        !Number.isInteger(rangeEndIndex) ||
        rangeStartIndex! < 1 ||
        rangeEndIndex! < 1
      ) {
        throw new ChatRequestError(400, {
          error: "Summary ranges need positive whole message numbers",
          code: "invalid",
        });
      }
      const selection = selectSummaryRangeMessages(
        await storage.listMessages(chatId),
        rangeStartIndex! - 1,
        rangeEndIndex! - 1,
      );
      if ("error" in selection) throw new ChatRequestError(400, { error: selection.error, code: selection.code });
      const { hiddenMessageIds: _hiddenMessageIds, ...entry } = rangeEntry;
      const { updatedChat } = await appendSummaryEntryHidingMessages(chatId, {
        ...entry,
        messageCount: selection.messages.length,
        rangeStartIndex: selection.rangeStartIndex,
        rangeEndIndex: selection.rangeEndIndex,
        messageIds: selection.messages.map((message) => message.id),
      });
      if (!updatedChat) throw new ChatRequestError(404, { error: "Chat not found" });
      return normalizeChatForResponse(updatedChat);
    }
  }

  let reorderConflict = false;
  const updated = await storage.patchMetadata(
    chatId,
    async (freshMeta) => {
      const entries = normalizeChatSummaryEntries(freshMeta.summaryEntries, {
        legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
      });
      let nextEntries: ChatSummaryEntry[];

      if (body.operation === "replace") {
        const now = new Date().toISOString();
        const existing = entries.find((entry) => entry.id === body.entry.id);
        const replacement = createChatSummaryEntry(
          {
            ...existing,
            ...body.entry,
            id: body.entry.id,
            content: body.entry.content,
            updatedAt: now,
            createdAt: existing?.createdAt ?? body.entry.createdAt ?? now,
          },
          { createId: newId, now },
        );
        nextEntries = entries.some((entry) => entry.id === replacement.id)
          ? entries.map((entry) => (entry.id === replacement.id ? replacement : entry))
          : [...entries, replacement];
      } else if (body.operation === "delete") {
        const deletedIds = new Set(deleteEntryIds);
        // Restore visibility from the same serialized metadata snapshot we
        // remove from. Unhiding first leaves a benign visible+summarised state
        // if the later metadata write fails, never hidden messages with no
        // retained summary to justify them.
        const toUnhide = getChatSummaryMessageIdsToUnhideAfterDelete(entries, deletedIds);
        if (toUnhide.length > 0) {
          await storage.bulkSetHiddenFromAI(chatId, toUnhide, false);
        }
        nextEntries = entries.filter((entry) => !deletedIds.has(entry.id));
      } else if (body.operation === "toggle") {
        const now = new Date().toISOString();
        const toggledIds = new Set(body.entryIds ?? [body.entryId]);
        nextEntries = entries.map((entry) =>
          toggledIds.has(entry.id) ? { ...entry, enabled: body.enabled, updatedAt: now } : entry,
        );
      } else if (body.operation === "reorder") {
        const entriesById = new Map(entries.map((entry) => [entry.id, entry]));
        if (body.entryIds.length !== entries.length || body.entryIds.some((id) => !entriesById.has(id))) {
          reorderConflict = true;
          nextEntries = entries;
        } else {
          nextEntries = body.entryIds.map((id) => entriesById.get(id)!);
        }
      } else {
        nextEntries = entries;
      }

      return {
        summaryEntries: nextEntries,
        summary: compileChatSummaryEntries(nextEntries),
      };
    },
    { withSummaryEntries: true },
  );

  if (reorderConflict) {
    throw new ChatRequestError(409, { error: "Summary entries changed before they could be reordered" });
  }
  if (!updated) throw new ChatRequestError(404, { error: "Chat not found" });
  return normalizeChatForResponse(await withSummaryEntries(updated));
}

export async function chatSummaryBacklog(storage: ChatsStorage, chatId: string) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  const chatMeta = parseExtra(chat.metadata) as Record<string, unknown>;
  if (chat.mode !== "roleplay" || normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled) {
    return { backlog: 0 };
  }
  const messages = await storage.listMessages(chatId);
  let start = messages.length - 1;
  while (start > 0 && parseExtra(messages[start]!.extra).isConversationStart !== true) start--;
  const history = messages.slice(Math.max(0, start)).filter((message) => !isMessageHiddenFromAI(message));
  chatMeta.summaryEntries = await storage.getSummaryEntries(chat.id, chat.metadata);
  return { backlog: capSummarizedHistory(history, chatMeta).backlog };
}
