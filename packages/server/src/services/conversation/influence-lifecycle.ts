import {
  getConversationSentInfluences,
  getRoleplayConnectedInfluences,
  getRoleplayStoryInfluence,
  type ConversationSentInfluence,
} from "@marinara-engine/shared";

import { logger } from "../../lib/logger.js";
import { storyChatIdOf, storyLinkOf } from "./story-link.js";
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
    metadata?: unknown;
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
  /**
   * When true, remove only records local to the originating chat (used when deleting a copied card in a branched
   * chat so the original linked chats and live `ooc_influences` row stay untouched).
   */
  localOnly?: boolean;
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
 * Verify whether a target chat (Roleplay/Game) owns the sister `sentInfluences` receipt on `sourceChatId`
 * (guards against branched Roleplay chats that copied `roleplayStoryInfluence` pointing to the original Conversation).
 */
async function sourceReceiptBelongsToTarget(
  chats: Pick<InfluenceLifecycleStore, "getMessage" | "getSwipes" | "listMessages">,
  sourceChatId: string,
  sourceMessageId: string | null,
  influenceId: string,
  targetChatId: string,
): Promise<boolean> {
  if (sourceMessageId) {
    const message = await chats.getMessage(sourceMessageId);
    if (!message || message.chatId !== sourceChatId) return false;
    const match = await findSentInfluenceOnMessage(chats, message.id, message.extra, influenceId);
    return match?.targetChatId === targetChatId;
  }
  const messages = await chats.listMessages(sourceChatId);
  for (const message of messages) {
    if (message.role !== "assistant" || !extraMentionsId(message.extra, influenceId)) continue;
    const match = getConversationSentInfluences(parseJsonRecord(message.extra)).find(
      (item) => item.influenceId === influenceId,
    );
    if (match) return match.targetChatId === targetChatId;
  }
  return false;
}

/**
 * Verify whether a Conversation message owns the target chat's story card when no `ooc_influences` row exists
 * (guards against branched Conversation chats that copied `sentInfluences` pointing to the original Roleplay).
 */
async function targetCardBelongsToSource(
  chats: Pick<InfluenceLifecycleStore, "listMessages">,
  targetChatId: string,
  influenceId: string,
  sourceChatId: string,
  sourceMessageId: string | null,
): Promise<boolean> {
  const targetMessages = await chats.listMessages(targetChatId);
  for (const message of targetMessages) {
    if (!extraMentionsId(message.extra, influenceId)) continue;
    const story = getRoleplayStoryInfluence(parseJsonRecord(message.extra));
    if (story?.influenceId !== influenceId) continue;
    if (story.sourceChatId !== sourceChatId) return false;
    if (story.sourceMessageId && sourceMessageId && story.sourceMessageId !== sourceMessageId) return false;
    return true;
  }
  return false;
}

/**
 * Remove one influence everywhere it lives: the `ooc_influences` queue row, the Roleplay `From your texts`
 * story card, the Conversation message's `sentInfluences` entry, and (by default) any Roleplay reply's
 * saved `connectedInfluences` history across all swipes.
 *
 * Ordering:
 * - `pendingOnly: true`: atomically delete the pending `ooc_influences` row FIRST so a concurrently consumed
 *   influence never loses its cards or history.
 * - Explicit delete (`pendingOnly: false`): strip `connectedInfluences` and `sentInfluences` FIRST, then delete
 *   target story cards, then delete the `ooc_influences` row LAST so any mid-way write failure (even rowless
 *   deletes after a disconnect) keeps an identifying record on the originating chat for retry.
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
    localOnly = false,
    prefetchedTargetMessages,
  } = options;
  let targetChatId = options.targetChatId ?? null;
  let sourceChatId = options.sourceChatId ?? null;
  let sourceMessageId = options.sourceMessageId ?? null;

  const existingRow = localOnly
    ? null
    : targetChatId
      ? await chats.getInfluenceById(influenceId, targetChatId)
      : await chats.getInfluenceById(influenceId);

  if (existingRow) {
    targetChatId = targetChatId ?? existingRow.targetChatId;
    sourceChatId = sourceChatId ?? existingRow.sourceChatId;
    sourceMessageId = sourceMessageId ?? existingRow.anchorMessageId ?? null;
  }

  if (!localOnly && !targetChatId && sourceChatId) {
    const sourceChat = await chats.getById(sourceChatId);
    // Its link, or for a private DM chat the Roleplay that opened it (#10961).
    targetChatId = storyChatIdOf(sourceChat) ?? targetChatId;
  }
  if (!localOnly && !sourceChatId && targetChatId) {
    const targetChat = await chats.getById(targetChatId);
    if (typeof targetChat?.connectedChatId === "string") sourceChatId = targetChat.connectedChatId;
  }

  const affected = new Set<string>();
  let removed = false;

  if (pendingOnly) {
    if (localOnly) return { removed: false, affectedChatIds: [] };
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

  const targetMessages = targetChatId ? (prefetchedTargetMessages ?? (await chats.listMessages(targetChatId))) : [];
  const storyCardIds: string[] = [];

  if (targetChatId) {
    for (const message of targetMessages) {
      if (!extraMentionsId(message.extra, influenceId)) continue;
      const extra = parseJsonRecord(message.extra);
      const story = getRoleplayStoryInfluence(extra);
      if (story?.influenceId === influenceId) {
        if (!localOnly) {
          if (!sourceChatId) sourceChatId = story.sourceChatId;
          if (!sourceMessageId && story.sourceMessageId) sourceMessageId = story.sourceMessageId;
        }
        if (message.id !== skipStoryCardMessageId) storyCardIds.push(message.id);
      }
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

  // Patch the source Conversation message before removing the target story card so a rowless retry from the target
  // chat still has its story card if the source update fails.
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

  if (targetChatId && storyCardIds.length > 0) {
    await chats.removeMessages(storyCardIds, targetChatId);
    affected.add(targetChatId);
    removed = true;
  }

  if (!pendingOnly && !localOnly) {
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
 * so one chat cannot delete an unrelated chat's influence by guessing an id, and ensures branched copies
 * clean up only local history without mutating the original linked chats.
 */
export async function deleteInfluenceForChat(
  chats: InfluenceLifecycleStore,
  chatId: string,
  influenceId: string,
  requestedSourceMessageId?: string | null,
  options: { pendingOnly?: boolean } = {},
): Promise<{ found: boolean; removed: boolean; affectedChatIds: string[] }> {
  const chat = await chats.getById(chatId);
  if (!chat) return { found: false, removed: false, affectedChatIds: [] };

  if (chat.mode === "conversation") {
    let matchedMessageId: string | null = null;
    let matchedTargetChatId: string | null = null;

    const storyChatId = storyChatIdOf(chat);
    const connectedRow = storyChatId ? await chats.getInfluenceById(influenceId, storyChatId) : null;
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

    const rawTargetRow =
      ownedConnectedRow ??
      (matchedTargetChatId ? await chats.getInfluenceById(influenceId, matchedTargetChatId) : null);
    const ownedRow =
      rawTargetRow &&
      rawTargetRow.sourceChatId === chatId &&
      (!rawTargetRow.anchorMessageId || !matchedMessageId || rawTargetRow.anchorMessageId === matchedMessageId)
        ? rawTargetRow
        : null;

    if (!matchedMessageId && !ownedRow) {
      return { found: false, removed: false, affectedChatIds: [] };
    }

    // Branch safety: if a live row exists for another chat/message, or no live row exists and the target's story
    // card belongs to a different source chat/message, treat this card as local branched history only.
    const foreignRow = rawTargetRow !== null && ownedRow === null;
    const targetOwnsThisSource =
      ownedRow !== null ||
      (!foreignRow &&
        matchedTargetChatId !== null &&
        // A link is proof the story is this chat's; a private chat's origin is copied into its branches, so it is not.
        ((storyLinkOf(chat)?.kind === "linked" && storyChatId === matchedTargetChatId) ||
          (await targetCardBelongsToSource(chats, matchedTargetChatId, influenceId, chatId, matchedMessageId))));

    const result = await removeInfluenceEverywhere(chats, {
      influenceId,
      sourceChatId: chatId,
      sourceMessageId: matchedMessageId ?? ownedRow?.anchorMessageId ?? null,
      targetChatId: targetOwnsThisSource ? (matchedTargetChatId ?? ownedRow?.targetChatId ?? null) : null,
      stripConnectedHistory: targetOwnsThisSource,
      localOnly: !targetOwnsThisSource,
    });
    return { found: true, removed: result.removed, affectedChatIds: result.affectedChatIds };
  }

  // Target chat side (Roleplay or Game).
  const row = await chats.getInfluenceById(influenceId, chatId);
  const pendingOnly = options.pendingOnly === true;
  if (pendingOnly) {
    if (!row) return { found: false, removed: false, affectedChatIds: [] };
    const result = await removeInfluenceEverywhere(chats, {
      influenceId,
      targetChatId: chatId,
      sourceChatId: row.sourceChatId,
      sourceMessageId: row.anchorMessageId ?? null,
      stripConnectedHistory: false,
      pendingOnly: true,
    });
    return { found: true, removed: result.removed, affectedChatIds: result.affectedChatIds };
  }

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
    return { found: false, removed: false, affectedChatIds: [] };
  }

  // Branch safety: when no row exists on `chatId`, only cascade to `storySourceChatId` if that Conversation's
  // `sentInfluences` receipt actually points back to `chatId` (not to an original parent Roleplay chat).
  const sourceMatchesTarget =
    row !== null ||
    (storySourceChatId !== null &&
      (await sourceReceiptBelongsToTarget(chats, storySourceChatId, storySourceMessageId, influenceId, chatId)));

  const result = await removeInfluenceEverywhere(chats, {
    influenceId,
    targetChatId: chatId,
    sourceChatId: sourceMatchesTarget ? (row?.sourceChatId ?? storySourceChatId) : null,
    sourceMessageId: sourceMatchesTarget ? (row?.anchorMessageId ?? storySourceMessageId) : null,
    stripConnectedHistory: true,
    localOnly: !sourceMatchesTarget,
    prefetchedTargetMessages: targetMessages,
  });
  return { found: true, removed: result.removed, affectedChatIds: result.affectedChatIds };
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
 * Cascade influence cleanup inside message deletion before removing rows:
 * - Deleting a Roleplay `From your texts` card removes its queued row, sister `Passed to` card (only when this
 *   chat owns the influence, never from a branched copy), and local `connectedInfluences` history.
 * - Deleting a Conversation assistant message removes any still-pending influences owned by that chat/message
 *   (and their sister Roleplay story cards), leaving already-consumed story history intact.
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
      const row = await chats.getInfluenceById(story.influenceId, chatId);
      const sourceMatchesTarget =
        row !== null ||
        (await sourceReceiptBelongsToTarget(
          chats,
          story.sourceChatId,
          story.sourceMessageId,
          story.influenceId,
          chatId,
        ));
      const result = await removeInfluenceEverywhere(chats, {
        influenceId: story.influenceId,
        targetChatId: chatId,
        sourceChatId: sourceMatchesTarget ? story.sourceChatId : null,
        sourceMessageId: sourceMatchesTarget ? story.sourceMessageId : null,
        skipStoryCardMessageId: message.id,
        stripConnectedHistory: true,
        localOnly: !sourceMatchesTarget,
      });
      for (const id of result.affectedChatIds) affected.add(id);
      continue;
    }

    if (chat?.mode === "conversation" && message.role === "assistant") {
      const targetChatIds = new Set<string>(message.sentTargetChatIds ?? []);
      const storyChatId = storyChatIdOf(chat);
      if (storyChatId) targetChatIds.add(storyChatId);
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
  const storyChatId = storyChatIdOf(sourceChat);
  if (storyChatId) targetChatIds.add(storyChatId);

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

/**
 * Cancel still-pending influences owned by deleted Conversation swipe(s), matched by stable influenceId.
 * Verifies the live row's `sourceChatId` and `anchorMessageId` so deleting a swipe in a branched copy
 * never removes the original linked chat's pending influence.
 */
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
      if (
        !row ||
        row.consumed !== "false" ||
        row.sourceChatId !== sourceChatId ||
        (row.anchorMessageId && row.anchorMessageId !== messageId)
      ) {
        continue;
      }
      const result = await removeInfluenceEverywhere(chats, {
        influenceId: row.id,
        targetChatId: row.targetChatId,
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

/**
 * Batch-collect `targetChatId`s referenced by `sentInfluences` across Conversation assistant messages and
 * their swipes before deletion, using a single `listSwipesByMessageIds` call and skipping non-Conversation chats.
 */
export async function collectMessagesSentInfluenceTargets(
  chats: Pick<InfluenceLifecycleStore, "listSwipesByMessageIds">,
  chatMode: string | null | undefined,
  messages: Array<{ id: string; role: string; extra?: unknown }>,
): Promise<Map<string, string[]>> {
  const byMessageId = new Map<string, Set<string>>();
  if (chatMode !== "conversation") return new Map();

  const assistantIds: string[] = [];
  for (const message of messages) {
    if (message.role !== "assistant") continue;
    assistantIds.push(message.id);
    const targets = new Set<string>();
    for (const sent of getConversationSentInfluences(parseJsonRecord(message.extra))) {
      targets.add(sent.targetChatId);
    }
    byMessageId.set(message.id, targets);
  }

  if (assistantIds.length > 0) {
    for (const swipe of await chats.listSwipesByMessageIds(assistantIds)) {
      const targets = byMessageId.get(swipe.messageId);
      if (!targets) continue;
      for (const sent of getConversationSentInfluences(parseJsonRecord(swipe.extra))) {
        targets.add(sent.targetChatId);
      }
    }
  }

  return new Map([...byMessageId.entries()].map(([id, targets]) => [id, [...targets]]));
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
