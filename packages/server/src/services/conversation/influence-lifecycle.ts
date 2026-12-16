import {
  getConversationSentInfluences,
  getRoleplayConnectedInfluences,
  getRoleplayStoryInfluence,
  type ConversationSentInfluence,
} from "@marinara-engine/shared";

import { logger } from "../../lib/logger.js";
import { parseJsonRecord } from "../../utils/large-json.js";

type StoredMessage = {
  id: string;
  chatId: string;
  role: string;
  extra?: unknown;
};

type StoredSwipe = {
  id: string;
  messageId: string;
  index: number;
  extra?: unknown;
};

export interface InfluenceLifecycleStore {
  getById(chatId: string): Promise<{
    id: string;
    mode?: string | null;
    connectedChatId?: string | null;
  } | null>;
  getMessage(id: string): Promise<StoredMessage | null>;
  getSwipes(messageId: string): Promise<Array<{ id: string; index: number; extra?: unknown }>>;
  listSwipesByMessageIds(messageIds: string[]): Promise<StoredSwipe[]>;
  listMessages(chatId: string): Promise<StoredMessage[]>;
  removeMessages(ids: string[], chatId?: string): Promise<unknown>;
  updateMessageExtraAcrossSwipes(
    id: string,
    update: (existing: Record<string, unknown>) => Record<string, unknown> | null,
  ): Promise<boolean>;
  listPendingInfluences(targetChatId: string): Promise<
    Array<{
      id: string;
      sourceChatId: string;
      targetChatId: string;
      anchorMessageId?: string | null;
      consumed: string;
    }>
  >;
  getInfluenceById(
    id: string,
    targetChatId?: string,
  ): Promise<{
    id: string;
    sourceChatId: string;
    targetChatId: string;
    anchorMessageId?: string | null;
    consumed: string;
  } | null>;
  listPendingInfluencesByAnchor(
    targetChatId: string,
    sourceChatId: string,
    anchorMessageId: string,
  ): Promise<
    Array<{
      id: string;
      sourceChatId: string;
      targetChatId: string;
      anchorMessageId?: string | null;
      consumed: string;
    }>
  >;
  deleteInfluence(id: string, targetChatId?: string): Promise<unknown>;
  deletePendingInfluence(id: string, targetChatId?: string): Promise<boolean>;
}

export interface RemoveInfluenceOptions {
  influenceId: string;
  targetChatId?: string | null;
  sourceChatId?: string | null;
  sourceMessageId?: string | null;
  /** Skip deleting this Roleplay story-card message id (e.g. caller is already deleting it). */
  skipStoryCardMessageId?: string | null;
  /** Also remove the influence from any Roleplay reply's saved `connectedInfluences` history (default true). */
  stripConnectedHistory?: boolean;
  /**
   * When true, atomically delete the `ooc_influences` row only while it is still pending (`consumed === "false"`).
   * If another turn already consumed it, leave its story cards and history untouched.
   */
  pendingOnly?: boolean;
  /** Optional pre-fetched target messages list to avoid rescanning when clearing a batch. */
  prefetchedTargetMessages?: StoredMessage[];
}

function stripSentInfluenceFromExtra(
  existing: Record<string, unknown>,
  influenceId: string,
): Record<string, unknown> | null {
  const current = getConversationSentInfluences(existing);
  const next = current.filter((item) => item.influenceId !== influenceId);
  if (next.length === current.length) return null;
  return {
    sentInfluences: next,
    ...(existing.commandOnly === true && !existing.sceneRequest && next.length === 0 ? { hiddenFromUser: true } : {}),
  };
}

function stripConnectedInfluenceFromExtra(
  existing: Record<string, unknown>,
  influenceId: string,
): Record<string, unknown> | null {
  const current = getRoleplayConnectedInfluences(existing);
  const next = current.filter((item) => item.id !== influenceId);
  if (next.length === current.length) return null;
  return { connectedInfluences: next };
}

function extraMentionsId(extra: unknown, id: string): boolean {
  if (typeof extra === "string") return extra.includes(id);
  if (!extra || typeof extra !== "object") return false;
  try {
    return JSON.stringify(extra).includes(id);
  } catch {
    return false;
  }
}

/** Find every Roleplay message carrying `influenceId` in `connectedInfluences`, including on inactive swipes. */
async function findConnectedInfluenceMessageIds(
  chats: Pick<InfluenceLifecycleStore, "listSwipesByMessageIds">,
  targetMessages: StoredMessage[],
  influenceId: string,
): Promise<string[]> {
  const matched = new Set<string>();
  const assistantIds: string[] = [];

  for (const message of targetMessages) {
    if (message.role !== "assistant") continue;
    assistantIds.push(message.id);
    if (
      extraMentionsId(message.extra, influenceId) &&
      getRoleplayConnectedInfluences(parseJsonRecord(message.extra)).some((item) => item.id === influenceId)
    ) {
      matched.add(message.id);
    }
  }

  const uncheckedAssistantIds = assistantIds.filter((id) => !matched.has(id));
  if (uncheckedAssistantIds.length > 0) {
    const swipes = await chats.listSwipesByMessageIds(uncheckedAssistantIds);
    for (const swipe of swipes) {
      if (matched.has(swipe.messageId)) continue;
      if (
        extraMentionsId(swipe.extra, influenceId) &&
        getRoleplayConnectedInfluences(parseJsonRecord(swipe.extra)).some((item) => item.id === influenceId)
      ) {
        matched.add(swipe.messageId);
      }
    }
  }

  return [...matched];
}

/**
 * Remove one influence everywhere it lives: the `ooc_influences` queue row, the Roleplay `From your texts`
 * story card, the Conversation message's `sentInfluences` entry, and (by default) any Roleplay reply's
 * saved `connectedInfluences` history across all swipes.
 *
 * Ordering:
 * - `pendingOnly: true`: atomically delete the pending `ooc_influences` row FIRST so a concurrently consumed
 *   influence never loses its cards or history.
 * - Explicit delete (`pendingOnly: false`): remove sister cards and extras FIRST and delete the `ooc_influences`
 *   row LAST so any mid-way write failure keeps the influence identifiable on retry from the same chat.
 */
export async function removeInfluenceEverywhere(
  chats: InfluenceLifecycleStore,
  options: RemoveInfluenceOptions,
): Promise<{ removed: boolean; affectedChatIds: string[] }> {
  const {
    influenceId,
    skipStoryCardMessageId = null,
    stripConnectedHistory = true,
    pendingOnly = false,
    prefetchedTargetMessages,
  } = options;
  let targetChatId = options.targetChatId ?? null;
  let sourceChatId = options.sourceChatId ?? null;
  let sourceMessageId = options.sourceMessageId ?? null;

  const existingRow = targetChatId
    ? await chats.getInfluenceById(influenceId, targetChatId)
    : await chats.getInfluenceById(influenceId);

  if (existingRow) {
    targetChatId = targetChatId ?? existingRow.targetChatId;
    sourceChatId = sourceChatId ?? existingRow.sourceChatId;
    sourceMessageId = sourceMessageId ?? existingRow.anchorMessageId ?? null;
  }

  if (!targetChatId && sourceChatId) {
    const sourceChat = await chats.getById(sourceChatId);
    if (typeof sourceChat?.connectedChatId === "string") targetChatId = sourceChat.connectedChatId;
  }
  if (!sourceChatId && targetChatId) {
    const targetChat = await chats.getById(targetChatId);
    if (typeof targetChat?.connectedChatId === "string") sourceChatId = targetChat.connectedChatId;
  }

  const affected = new Set<string>();
  let removed = false;

  if (pendingOnly) {
    const deletedPending = await chats.deletePendingInfluence(
      influenceId,
      existingRow?.targetChatId ?? targetChatId ?? undefined,
    );
    if (!deletedPending) {
      return { removed: false, affectedChatIds: [] };
    }
    if (existingRow) {
      affected.add(existingRow.targetChatId);
      affected.add(existingRow.sourceChatId);
    } else if (targetChatId) {
      affected.add(targetChatId);
    }
    removed = true;
  }

  if (targetChatId) {
    const targetMessages = prefetchedTargetMessages ?? (await chats.listMessages(targetChatId));
    const storyCardIds: string[] = [];

    for (const message of targetMessages) {
      if (!extraMentionsId(message.extra, influenceId)) continue;
      const extra = parseJsonRecord(message.extra);
      const story = getRoleplayStoryInfluence(extra);
      if (story?.influenceId === influenceId) {
        if (!sourceChatId) sourceChatId = story.sourceChatId;
        if (!sourceMessageId && story.sourceMessageId) sourceMessageId = story.sourceMessageId;
        if (message.id !== skipStoryCardMessageId) storyCardIds.push(message.id);
      }
    }

    if (storyCardIds.length > 0) {
      await chats.removeMessages(storyCardIds, targetChatId);
      affected.add(targetChatId);
      removed = true;
    }

    if (stripConnectedHistory) {
      const connectedCandidateIds = await findConnectedInfluenceMessageIds(chats, targetMessages, influenceId);
      for (const messageId of connectedCandidateIds) {
        const changed = await chats.updateMessageExtraAcrossSwipes(messageId, (extra) =>
          stripConnectedInfluenceFromExtra(extra, influenceId),
        );
        if (changed) {
          affected.add(targetChatId);
          removed = true;
        }
      }
    }
  }

  if (sourceChatId) {
    const candidateSourceMessageIds: string[] = [];
    if (sourceMessageId) {
      candidateSourceMessageIds.push(sourceMessageId);
    } else {
      const sourceMessages = await chats.listMessages(sourceChatId);
      for (const message of sourceMessages) {
        if (extraMentionsId(message.extra, influenceId)) {
          candidateSourceMessageIds.push(message.id);
        }
      }
    }

    for (const messageId of candidateSourceMessageIds) {
      const changed = await chats.updateMessageExtraAcrossSwipes(messageId, (extra) =>
        stripSentInfluenceFromExtra(extra, influenceId),
      );
      if (changed) {
        affected.add(sourceChatId);
        removed = true;
      }
    }
  }

  if (!pendingOnly) {
    if (existingRow) {
      await chats.deleteInfluence(influenceId, existingRow.targetChatId);
      affected.add(existingRow.targetChatId);
      affected.add(existingRow.sourceChatId);
      removed = true;
    } else if (targetChatId) {
      await chats.deleteInfluence(influenceId, targetChatId);
    }
  }

  return { removed, affectedChatIds: [...affected] };
}

/**
 * Scoped delete for `DELETE /api/chats/:id/influences/:influenceId`.
 * Authorizes against `:id` as either the target chat (Roleplay/Game) or the source chat (Conversation)
 * so one chat cannot delete an unrelated chat's influence by guessing an id.
 */
export async function deleteInfluenceForChat(
  chats: InfluenceLifecycleStore,
  chatId: string,
  influenceId: string,
  requestedSourceMessageId?: string | null,
): Promise<{ found: boolean; affectedChatIds: string[] }> {
  const chat = await chats.getById(chatId);
  if (!chat) return { found: false, affectedChatIds: [] };

  if (chat.mode === "conversation") {
    let matchedMessageId: string | null = null;
    let matchedTargetChatId: string | null = null;

    const connectedRow =
      typeof chat.connectedChatId === "string" ? await chats.getInfluenceById(influenceId, chat.connectedChatId) : null;
    const ownedConnectedRow = connectedRow && connectedRow.sourceChatId === chatId ? connectedRow : null;

    const hintMessageId = requestedSourceMessageId ?? ownedConnectedRow?.anchorMessageId ?? null;
    if (hintMessageId) {
      const message = await chats.getMessage(hintMessageId);
      if (message && message.chatId === chatId) {
        const match = await findSentInfluenceOnMessage(chats, message.id, message.extra, influenceId);
        if (match) {
          matchedMessageId = message.id;
          matchedTargetChatId = match.targetChatId;
        }
      }
    }

    if (!matchedMessageId) {
      const messages = await chats.listMessages(chatId);
      for (const message of messages) {
        if (message.role !== "assistant" || !extraMentionsId(message.extra, influenceId)) continue;
        const match = getConversationSentInfluences(parseJsonRecord(message.extra)).find(
          (item) => item.influenceId === influenceId,
        );
        if (match) {
          matchedMessageId = message.id;
          matchedTargetChatId = match.targetChatId;
          break;
        }
      }
    }

    const row =
      ownedConnectedRow ??
      (matchedTargetChatId ? await chats.getInfluenceById(influenceId, matchedTargetChatId) : null);
    const ownedRow = row && row.sourceChatId === chatId ? row : null;

    if (!matchedMessageId && !ownedRow) {
      return { found: false, affectedChatIds: [] };
    }

    const result = await removeInfluenceEverywhere(chats, {
      influenceId,
      sourceChatId: chatId,
      sourceMessageId: matchedMessageId ?? ownedRow?.anchorMessageId ?? null,
      targetChatId: matchedTargetChatId ?? ownedRow?.targetChatId ?? null,
      stripConnectedHistory: true,
    });
    return { found: true, affectedChatIds: result.affectedChatIds };
  }

  // Target chat side (Roleplay or Game).
  const row = await chats.getInfluenceById(influenceId, chatId);
  let storySourceChatId: string | null = null;
  let storySourceMessageId: string | null = null;
  let foundOnTargetMessage = false;
  let targetMessages: StoredMessage[] | undefined;

  if (!row) {
    targetMessages = await chats.listMessages(chatId);
    for (const message of targetMessages) {
      if (!extraMentionsId(message.extra, influenceId)) continue;
      const extra = parseJsonRecord(message.extra);
      const story = getRoleplayStoryInfluence(extra);
      if (story?.influenceId === influenceId) {
        foundOnTargetMessage = true;
        storySourceChatId = story.sourceChatId;
        storySourceMessageId = story.sourceMessageId;
        break;
      }
    }
    if (!foundOnTargetMessage) {
      const connectedMatches = await findConnectedInfluenceMessageIds(chats, targetMessages, influenceId);
      foundOnTargetMessage = connectedMatches.length > 0;
    }
  }

  if (!row && !foundOnTargetMessage) {
    return { found: false, affectedChatIds: [] };
  }

  const result = await removeInfluenceEverywhere(chats, {
    influenceId,
    targetChatId: chatId,
    sourceChatId: row?.sourceChatId ?? storySourceChatId,
    sourceMessageId: row?.anchorMessageId ?? storySourceMessageId,
    stripConnectedHistory: true,
    prefetchedTargetMessages: targetMessages,
  });
  return { found: true, affectedChatIds: result.affectedChatIds };
}

/**
 * Clear every still-pending influence targeting `targetChatId`, along with its sister cards in both chats.
 * Loads the target transcript once for the whole batch and checks pending status atomically per row so
 * concurrently consumed influences are never erased.
 */
export async function clearPendingInfluencesForChat(
  chats: InfluenceLifecycleStore,
  targetChatId: string,
): Promise<{ deletedCount: number; affectedChatIds: string[] }> {
  const pending = await chats.listPendingInfluences(targetChatId);
  if (pending.length === 0) return { deletedCount: 0, affectedChatIds: [] };

  const targetMessages = await chats.listMessages(targetChatId);
  const affected = new Set<string>();
  let deletedCount = 0;

  for (const row of pending) {
    const result = await removeInfluenceEverywhere(chats, {
      influenceId: row.id,
      targetChatId: row.targetChatId,
      sourceChatId: row.sourceChatId,
      sourceMessageId: row.anchorMessageId ?? null,
      stripConnectedHistory: false,
      pendingOnly: true,
      prefetchedTargetMessages: targetMessages,
    });
    if (result.removed) {
      deletedCount += 1;
      for (const id of result.affectedChatIds) affected.add(id);
    }
  }
  return { deletedCount, affectedChatIds: [...affected] };
}

/**
 * Cascade influence cleanup before one or more messages in `chatId` are deleted:
 * - Deleting a Roleplay `From your texts` card removes its queued row, sister `Passed to` card, and saved
 *   `connectedInfluences` history.
 * - Deleting a Conversation assistant message removes any still-pending influences anchored on it (and their
 *   sister Roleplay story cards), leaving already-consumed story history intact.
 */
export async function cleanupDeletedMessagesInfluences(
  chats: InfluenceLifecycleStore,
  chatId: string,
  deletedMessages: Array<{
    id: string;
    role: string;
    extra?: unknown;
    sentTargetChatIds?: string[];
  }>,
): Promise<string[]> {
  if (deletedMessages.length === 0) return [];
  const chat = await chats.getById(chatId);
  const affected = new Set<string>();

  for (const message of deletedMessages) {
    const extra = parseJsonRecord(message.extra);
    const story = getRoleplayStoryInfluence(extra);
    if (story) {
      const result = await removeInfluenceEverywhere(chats, {
        influenceId: story.influenceId,
        targetChatId: chatId,
        sourceChatId: story.sourceChatId,
        sourceMessageId: story.sourceMessageId,
        skipStoryCardMessageId: message.id,
        stripConnectedHistory: true,
      });
      for (const id of result.affectedChatIds) affected.add(id);
      continue;
    }

    if (chat?.mode === "conversation" && message.role === "assistant") {
      const targetChatIds = new Set<string>(message.sentTargetChatIds ?? []);
      if (typeof chat.connectedChatId === "string") targetChatIds.add(chat.connectedChatId);
      for (const sent of getConversationSentInfluences(extra)) {
        targetChatIds.add(sent.targetChatId);
      }

      for (const targetChatId of targetChatIds) {
        const pending = await chats.listPendingInfluencesByAnchor(targetChatId, chatId, message.id);
        if (pending.length === 0) continue;
        const targetMessages = await chats.listMessages(targetChatId);
        for (const row of pending) {
          const result = await removeInfluenceEverywhere(chats, {
            influenceId: row.id,
            targetChatId: row.targetChatId,
            sourceChatId: chatId,
            sourceMessageId: null,
            stripConnectedHistory: false,
            pendingOnly: true,
            prefetchedTargetMessages: targetMessages,
          });
          for (const id of result.affectedChatIds) affected.add(id);
        }
      }
    }
  }

  return [...affected];
}

/**
 * Before a regenerated Conversation reply runs its new side effects, cancel any still-pending influences
 * created by previous swipes of that same message so regenerating never stacks duplicates.
 * Already-consumed influences stay untouched.
 */
export async function cancelPendingInfluencesForRegeneratedMessage(
  chats: InfluenceLifecycleStore,
  sourceChatId: string,
  messageId: string,
): Promise<{ cancelledCount: number; affectedChatIds: string[] }> {
  const sourceChat = await chats.getById(sourceChatId);
  const targetChatIds = new Set<string>();
  if (typeof sourceChat?.connectedChatId === "string") targetChatIds.add(sourceChat.connectedChatId);

  const message = await chats.getMessage(messageId);
  if (message) {
    for (const sent of getConversationSentInfluences(parseJsonRecord(message.extra))) {
      targetChatIds.add(sent.targetChatId);
    }
  }
  const swipes = await chats.getSwipes(messageId);
  for (const swipe of swipes) {
    for (const sent of getConversationSentInfluences(parseJsonRecord(swipe.extra))) {
      targetChatIds.add(sent.targetChatId);
    }
  }

  const affected = new Set<string>();
  let cancelledCount = 0;

  for (const targetChatId of targetChatIds) {
    const pending = await chats.listPendingInfluencesByAnchor(targetChatId, sourceChatId, messageId);
    if (pending.length === 0) continue;
    const targetMessages = await chats.listMessages(targetChatId);
    for (const row of pending) {
      const result = await removeInfluenceEverywhere(chats, {
        influenceId: row.id,
        targetChatId: row.targetChatId,
        sourceChatId,
        sourceMessageId: messageId,
        stripConnectedHistory: false,
        pendingOnly: true,
        prefetchedTargetMessages: targetMessages,
      });
      if (result.removed) {
        cancelledCount += 1;
        for (const id of result.affectedChatIds) affected.add(id);
      }
    }
  }

  if (cancelledCount > 0) {
    logger.info(
      "[commands] Cancelled %d pending influence(s) from regenerated message %s in chat %s",
      cancelledCount,
      messageId,
      sourceChatId,
    );
  }

  return { cancelledCount, affectedChatIds: [...affected] };
}

/** Cancel still-pending influences that were sent by deleted Conversation swipe(s), matched by stable influenceId. */
export async function cleanupDeletedSwipePendingInfluences(
  chats: InfluenceLifecycleStore,
  sourceChatId: string,
  messageId: string,
  deletedSwipes: Array<{ extra?: unknown }>,
): Promise<string[]> {
  const affected = new Set<string>();
  const seen = new Set<string>();

  for (const swipe of deletedSwipes) {
    for (const sent of getConversationSentInfluences(parseJsonRecord(swipe.extra))) {
      if (seen.has(sent.influenceId)) continue;
      seen.add(sent.influenceId);
      const result = await removeInfluenceEverywhere(chats, {
        influenceId: sent.influenceId,
        targetChatId: sent.targetChatId,
        sourceChatId,
        sourceMessageId: messageId,
        stripConnectedHistory: false,
        pendingOnly: true,
      });
      for (const id of result.affectedChatIds) affected.add(id);
    }
  }

  return [...affected];
}

/** Collect every `targetChatId` referenced by `sentInfluences` across a message and its swipes before deletion. */
export async function collectMessageSentInfluenceTargets(
  chats: Pick<InfluenceLifecycleStore, "getSwipes">,
  message: { id: string; role: string; extra?: unknown },
): Promise<string[]> {
  if (message.role !== "assistant") return [];
  const targets = new Set<string>();
  for (const sent of getConversationSentInfluences(parseJsonRecord(message.extra))) {
    targets.add(sent.targetChatId);
  }
  for (const swipe of await chats.getSwipes(message.id)) {
    for (const sent of getConversationSentInfluences(parseJsonRecord(swipe.extra))) {
      targets.add(sent.targetChatId);
    }
  }
  return [...targets];
}

async function findSentInfluenceOnMessage(
  chats: Pick<InfluenceLifecycleStore, "getSwipes">,
  messageId: string,
  messageExtra: unknown,
  influenceId: string,
): Promise<ConversationSentInfluence | null> {
  const direct = getConversationSentInfluences(parseJsonRecord(messageExtra)).find(
    (item) => item.influenceId === influenceId,
  );
  if (direct) return direct;
  const swipes = await chats.getSwipes(messageId);
  for (const swipe of swipes) {
    const match = getConversationSentInfluences(parseJsonRecord(swipe.extra)).find(
      (item) => item.influenceId === influenceId,
    );
    if (match) return match;
  }
  return null;
}
