import {
  getConversationSentInfluences,
  getRoleplayConnectedInfluences,
  getRoleplayStoryInfluence,
  type ConversationSentInfluence,
} from "@marinara-engine/shared";

import { logger } from "../../lib/logger.js";
import { parseJsonRecord } from "../../utils/large-json.js";

export interface InfluenceLifecycleStore {
  getById(chatId: string): Promise<{
    id: string;
    mode?: string | null;
    connectedChatId?: string | null;
  } | null>;
  getMessage(id: string): Promise<{
    id: string;
    chatId: string;
    role: string;
    extra?: unknown;
  } | null>;
  getSwipes(messageId: string): Promise<Array<{ id: string; index: number; extra?: unknown }>>;
  listMessages(chatId: string): Promise<
    Array<{
      id: string;
      chatId: string;
      role: string;
      extra?: unknown;
    }>
  >;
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

/**
 * Remove one influence everywhere it lives: the `ooc_influences` queue row, the Roleplay `From your texts`
 * story card, the Conversation message's `sentInfluences` entry, and (by default) any Roleplay reply's
 * saved `connectedInfluences` history across all swipes.
 */
export async function removeInfluenceEverywhere(
  chats: InfluenceLifecycleStore,
  options: RemoveInfluenceOptions,
): Promise<{ removed: boolean; affectedChatIds: string[] }> {
  const { influenceId, skipStoryCardMessageId = null, stripConnectedHistory = true } = options;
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

  if (existingRow) {
    await chats.deleteInfluence(influenceId, existingRow.targetChatId);
    affected.add(existingRow.targetChatId);
    affected.add(existingRow.sourceChatId);
    removed = true;
  } else if (targetChatId) {
    // Still issue a unit-scoped delete in case a caller passed targetChatId for a row already cleared elsewhere.
    await chats.deleteInfluence(influenceId, targetChatId);
  }

  if (targetChatId) {
    const targetMessages = await chats.listMessages(targetChatId);
    const storyCardIds: string[] = [];
    const connectedCandidateIds: string[] = [];

    for (const message of targetMessages) {
      if (!extraMentionsId(message.extra, influenceId)) continue;
      const extra = parseJsonRecord(message.extra);
      const story = getRoleplayStoryInfluence(extra);
      if (story?.influenceId === influenceId) {
        if (!sourceChatId) sourceChatId = story.sourceChatId;
        if (!sourceMessageId && story.sourceMessageId) sourceMessageId = story.sourceMessageId;
        if (message.id !== skipStoryCardMessageId) storyCardIds.push(message.id);
        continue;
      }
      if (stripConnectedHistory && getRoleplayConnectedInfluences(extra).some((item) => item.id === influenceId)) {
        connectedCandidateIds.push(message.id);
      }
    }

    if (storyCardIds.length > 0) {
      await chats.removeMessages(storyCardIds, targetChatId);
      affected.add(targetChatId);
      removed = true;
    }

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

  if (!row) {
    const targetMessages = await chats.listMessages(chatId);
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
      if (getRoleplayConnectedInfluences(extra).some((item) => item.id === influenceId)) {
        foundOnTargetMessage = true;
        break;
      }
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
  });
  return { found: true, affectedChatIds: result.affectedChatIds };
}

/** Clear every pending influence targeting `targetChatId`, along with its sister cards in both chats. */
export async function clearPendingInfluencesForChat(
  chats: InfluenceLifecycleStore,
  targetChatId: string,
): Promise<{ deletedCount: number; affectedChatIds: string[] }> {
  const pending = await chats.listPendingInfluences(targetChatId);
  const affected = new Set<string>();
  for (const row of pending) {
    const result = await removeInfluenceEverywhere(chats, {
      influenceId: row.id,
      targetChatId: row.targetChatId,
      sourceChatId: row.sourceChatId,
      sourceMessageId: row.anchorMessageId ?? null,
      stripConnectedHistory: false,
    });
    for (const id of result.affectedChatIds) affected.add(id);
  }
  return { deletedCount: pending.length, affectedChatIds: [...affected] };
}

/**
 * Cascade influence cleanup after one or more messages in `chatId` are deleted:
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
        for (const row of pending) {
          const result = await removeInfluenceEverywhere(chats, {
            influenceId: row.id,
            targetChatId: row.targetChatId,
            sourceChatId: chatId,
            sourceMessageId: null,
            stripConnectedHistory: false,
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
    for (const row of pending) {
      const result = await removeInfluenceEverywhere(chats, {
        influenceId: row.id,
        targetChatId: row.targetChatId,
        sourceChatId,
        sourceMessageId: messageId,
        stripConnectedHistory: false,
      });
      cancelledCount += 1;
      for (const id of result.affectedChatIds) affected.add(id);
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

/** Cancel still-pending influences that were sent by deleted Conversation swipe(s). */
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
      const row = await chats.getInfluenceById(sent.influenceId, sent.targetChatId);
      if (!row || row.consumed !== "false") continue;
      const result = await removeInfluenceEverywhere(chats, {
        influenceId: row.id,
        targetChatId: row.targetChatId,
        sourceChatId,
        sourceMessageId: messageId,
        stripConnectedHistory: false,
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
