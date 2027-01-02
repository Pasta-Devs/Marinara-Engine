// Branching a chat: a copy up to a chosen message, in the same group, carrying what the story had at that point.
import { logger } from "../../lib/logger.js";
import {
  gameMemoryId,
  gameMemoryMessageId,
  isJsonRecord,
  compileChatSummaryEntries,
  chatSummaryEntriesWithin,
  PLACEHOLDER_BRANCH_NAME,
  planBranchNumbers,
  normalizeChatSummaryEntries,
  normalizeWorldCustomFields,
  parseTrackerFieldLocks,
  parseTrackerHiddenFields,
  readGameInventoryTurn,
  undoChatVariableChanges,
} from "@marinara-engine/shared";
import { readRoleplayInterruption, withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import { refreshChatMessageCounts } from "../storage/chat-message-counts.js";
import { createGameEngineStateStorage } from "../storage/game-engine-state.storage.js";
import { CYA_NAMESPACE } from "../game/cya-rules.js";
import { createGameWorldSnapshotsStorage } from "../storage/game-world-snapshots.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { copyChatImageVersionsForBranch } from "../image/chat-image-variants.js";
import { notifyLongTermMemoryChatBranched } from "../generation/long-term-memory-runtime.js";
import { parseStoredRulesetLive, parseStoredRulesetClocks } from "../storage/game-state.storage.js";
import { formatOwnerSpatialBreadcrumb, resolveOwnerSpatialProjection } from "../spatial-context/projection.js";
import { createSpatialContextStorage } from "../storage/spatial-context.storage.js";
import { restoreBranchHudLists, trimJournalForBranch } from "../game/branch-state.js";
import type { Journal } from "../game/journal.service.js";
import { createAdvancedMemoryService } from "../advanced-memory.js";
import { copyAdvancedMemoryRecords, remapAdvancedMemoryMetadata } from "../advanced-memory-transfer.js";
import { newId } from "../../utils/id-generator.js";
import { resolveBranchName } from "../chat-branch-name.js";
import { ChatRequestError } from "./chat-request-error.js";
import type { DB } from "../../db/connection.js";
import { parseExportMetadata, sanitizeBranchedMessageExtra } from "./chat-export.js";
import {
  parseChatMetadata,
  parseSnapshotJson,
  normalizeChatForResponse,
  resolveChatCharacterIds,
  type ChatsStorage,
} from "./chat-records.js";

/**
 * Store the numbers of a group's unnamed branches that don't have one yet (from before stable numbers), so the
 * next delete or branch can't shift them. Returns the number a new branch of this group gets.
 */
export async function keepBranchNumbers(storage: ChatsStorage, groupId: string, excludeChatId?: string) {
  // Branches in Recently deleted keep their numbers too, so one restored later never shares a number.
  const rows = (await storage.listByGroup(groupId, { includeTrashed: true })).filter((row) => row.id !== excludeChatId);
  const plan = planBranchNumbers(
    rows.map((row) => ({ id: row.id, createdAt: row.createdAt, metadata: parseChatMetadata(row.metadata) })),
  );
  for (const { id, branchNumber } of plan.unsaved) {
    await storage.patchMetadata(id, { branchNumber }, { touchUpdatedAt: false });
  }
  return plan.next;
}

export async function branchChat(db: DB, storage: ChatsStorage, chatId: string, requestBody: unknown) {
  // A Choose Your Action fight pays out of the bags with each step: both are read at one point.
  const { sourceChat, fights } = await withChatMetadataPatchQueue(chatId, async () => {
    const chat = await storage.getById(chatId);
    const rows = chat?.mode === "game" ? await createGameEngineStateStorage(db).listForChat(chatId, CYA_NAMESPACE) : [];
    return { sourceChat: chat, fights: rows };
  });
  if (!sourceChat) throw new ChatRequestError(404, { error: "Chat not found" });

  const sourceMeta =
    typeof sourceChat.metadata === "string" ? JSON.parse(sourceChat.metadata) : (sourceChat.metadata ?? {});
  const advancedMemoryTransfer =
    sourceChat.mode === "roleplay" ? await createAdvancedMemoryService(db).exportTransferRecords(sourceChat.id) : [];
  const isSceneChat =
    sourceMeta.sceneStatus === "active" || !!sourceMeta.sceneOriginChatId || !!sourceMeta.scenePackageOrigin;
  if (isSceneChat) {
    throw new ChatRequestError(400, { error: "Scene chats cannot be branched" });
  }

  const { upToMessageId, branchName: requestedBranchName } = (requestBody ?? {}) as {
    upToMessageId?: string;
    branchName?: unknown;
  };

  // Summary ownership, messages and swipes are read together under the queue the manual hides hold, so a hide
  // that lands in between can't be undone in the copy by a stale ownership snapshot.
  const { sourceSummaryEntries, msgs, swipesByMessageId } = await withChatMetadataPatchQueue(
    sourceChat.id,
    async () => {
      const fresh = (await storage.getById(sourceChat.id)) ?? sourceChat;
      const entries = normalizeChatSummaryEntries(await storage.getSummaryEntries(sourceChat.id, fresh.metadata), {
        legacySummary: typeof sourceMeta.summary === "string" ? sourceMeta.summary : null,
      });
      const messages = await storage.listMessages(chatId);
      const swipes = await storage.getSwipesByMessageId(messages.map((msg) => msg.id));
      return { sourceSummaryEntries: entries, msgs: messages, swipesByMessageId: swipes };
    },
  );
  if (upToMessageId && !msgs.some((msg) => msg.id === upToMessageId)) {
    throw new ChatRequestError(404, { error: "Cutoff message not found in source chat" });
  }

  // Create group membership under the same source queue used by failed-copy cleanup.
  const branch = await withChatMetadataPatchQueue(sourceChat.id, async () => {
    const current = await storage.getById(sourceChat.id);
    if (!current) return null;
    const createdGroup = !current.groupId;
    const groupId = current.groupId || newId();
    if (createdGroup) await storage.update(sourceChat.id, { groupId });

    // Create a new chat as a branch. Keep the main thread/chat name stable and
    // store the per-branch display label in metadata instead.
    const newChat = await storage.create({
      name: sourceChat.name,
      mode: sourceChat.mode as "conversation" | "roleplay" | "game",
      characterIds: (() => {
        try {
          return JSON.parse(sourceChat.characterIds as string);
        } catch {
          return [];
        }
      })(),
      groupId,
      personaId: sourceChat.personaId,
      personaCharacterId: sourceChat.personaCharacterId ?? null,
      promptPresetId: sourceChat.promptPresetId,
      connectionId: sourceChat.connectionId,
    });
    return { groupId, createdGroup, newChat };
  });
  if (!branch?.newChat) throw new ChatRequestError(500, { error: "Failed to create branch" });
  const { groupId, createdGroup, newChat } = branch;
  const cleanupIncompleteBranch = async () => {
    try {
      await storage.remove(newChat.id);
    } catch (cleanupErr) {
      logger.error(cleanupErr, "Failed to remove incomplete chat branch after copy failed");
    }
    if (createdGroup) {
      try {
        await withChatMetadataPatchQueue(sourceChat.id, async () => {
          const current = await storage.getById(sourceChat.id);
          const remainingGroupChats = await storage.listByGroup(groupId, { includeTrashed: true });
          if (current?.groupId === groupId && remainingGroupChats.every((chat) => chat.id === sourceChat.id)) {
            await storage.update(sourceChat.id, { groupId: null });
          }
        });
      } catch (restoreErr) {
        logger.error(restoreErr, "Failed to restore source chat grouping after branch copy failed");
      }
    }
  };
  // A branched game plays in the same world: its snapshot comes with it. A branch that
  // cannot take it is not left behind without its world.
  try {
    await createGameWorldSnapshotsStorage(db).copy(sourceChat.id, newChat.id);
  } catch (err) {
    await cleanupIncompleteBranch();
    throw err;
  }

  // Copy metadata (preset, lorebooks, agents, persona settings, etc.) from source chat
  // but keep branch labels separate from the stable thread name.
  let settingsToKeep = { ...sourceMeta };
  for (const key of ["summary", "summaryEntries", "lastAutomaticSummaryMessageId", "daySummaries", "weekSummaries"]) {
    delete settingsToKeep[key];
  }
  delete settingsToKeep.gameNarrationIndex;
  delete settingsToKeep.gameNarrationMessageId;
  const sourceCutoffIndex = upToMessageId ? msgs.findIndex((msg) => msg.id === upToMessageId) : msgs.length - 1;
  const sourceMessagesToCopy = msgs.slice(0, sourceCutoffIndex + 1);
  const copiedSourceMessageIds = new Set(sourceMessagesToCopy.map((msg) => msg.id));
  const firstOmittedMessage = msgs[sourceCutoffIndex + 1];
  // The branch starts from the chat variables at its cutoff (#8990): undo what the omitted
  // replies' shown swipes changed, newest first, as deleting them would.
  const omittedMessages = msgs.slice(sourceCutoffIndex + 1);
  const omittedVariableChanges = omittedMessages
    .map((msg) => {
      const shown = swipesByMessageId.get(msg.id)?.find((swipe) => swipe.index === msg.activeSwipeIndex);
      return parseExportMetadata(shown?.extra).macroVariableChanges;
    })
    .reverse();
  if (omittedVariableChanges.some(Boolean)) {
    settingsToKeep.macroVariables = undoChatVariableChanges(sourceMeta.macroVariables, omittedVariableChanges);
  }
  if (sourceChat.mode === "game" && firstOmittedMessage) {
    if (settingsToKeep.gameJournal) {
      settingsToKeep.gameJournal = trimJournalForBranch(
        settingsToKeep.gameJournal as Journal,
        copiedSourceMessageIds,
        firstOmittedMessage.createdAt as string,
      );
    }
    settingsToKeep.gameWidgetState = restoreBranchHudLists(sourceMeta, sourceMessagesToCopy);
  }
  const inheritedSourceEntries = chatSummaryEntriesWithin(
    sourceSummaryEntries,
    copiedSourceMessageIds,
    sourceMessagesToCopy.length,
  );
  const inheritedHiddenIds = new Set(
    inheritedSourceEntries.flatMap((entry) => entry.hiddenMessageIds ?? entry.messageIds ?? []),
  );
  // Like deleting an entry, a dropped entry shows only what it hid itself, so a covered
  // message hidden by hand stays hidden in the branch.
  const droppedHiddenIds = new Set(
    sourceSummaryEntries
      .filter((entry) => !inheritedSourceEntries.some((inherited) => inherited.id === entry.id))
      .flatMap((entry) => entry.hiddenMessageIds ?? []),
  );

  // Copy messages from source chat, preserving every swipe and the active index.
  // Preserve each message's original createdAt timestamp so ordering and
  // display times remain identical to the source chat.
  const sourceToBranchedMessageId = new Map<string, string>();
  const sourceToCopiedSwipeIndexes = new Map<string, Map<number, number>>();
  const copiedSourceMessages: typeof msgs = [];
  const copiedMessageInputs: Parameters<typeof storage.createMessagesBatch>[1] = [];

  for (const msg of sourceMessagesToCopy) {
    const swipes = swipesByMessageId.get(msg.id) ?? [];
    const messageExtra = await storage.prepareRoleplayInterruptionExtraForCopy(
      sanitizeBranchedMessageExtra(parseExportMetadata(msg.extra)),
    );
    const clearSummaryHidden = droppedHiddenIds.has(msg.id) && !inheritedHiddenIds.has(msg.id);
    if (clearSummaryHidden && messageExtra.hiddenFromAI === true) {
      delete messageExtra.hiddenFromAI;
    }
    const activeSwipeIndex =
      Number.isInteger(msg.activeSwipeIndex) && msg.activeSwipeIndex >= 0 ? msg.activeSwipeIndex : 0;
    const copiedSwipes =
      swipes.length > 0
        ? await Promise.all(
            swipes.map(
              async (swipe: { index: number; content: string; extra?: unknown; createdAt?: string | null }) => {
                const swipeExtra = await storage.prepareRoleplayInterruptionExtraForCopy(
                  sanitizeBranchedMessageExtra(parseExportMetadata(swipe.extra)),
                );
                if (clearSummaryHidden && swipeExtra.hiddenFromAI === true) delete swipeExtra.hiddenFromAI;
                const extra = swipe.index === activeSwipeIndex ? { ...swipeExtra, ...messageExtra } : swipeExtra;
                return {
                  index: swipe.index,
                  content: swipe.index === activeSwipeIndex ? msg.content : swipe.content,
                  extra,
                  createdAt: swipe.createdAt ?? null,
                };
              },
            ),
          )
        : [];
    // The selected message row is authoritative even if its older swipe history is incomplete.
    if (!copiedSwipes.some((swipe) => swipe.index === activeSwipeIndex))
      copiedSwipes.push({
        index: activeSwipeIndex,
        content: msg.content,
        extra: messageExtra,
        createdAt: msg.createdAt as string,
      });
    const activeSwipe = copiedSwipes.find((swipe) => swipe.index === activeSwipeIndex)!;
    const copiedActiveSwipeIndex = activeSwipe?.index ?? 0;

    copiedMessageInputs.push({
      role: msg.role as "user" | "assistant" | "system" | "narrator",
      characterId: msg.characterId,
      content: activeSwipe?.content ?? msg.content,
      extra: activeSwipe?.extra ?? messageExtra,
      activeSwipeIndex: copiedActiveSwipeIndex,
      swipes: copiedSwipes,
      createdAt: msg.createdAt as string,
    });
    copiedSourceMessages.push(msg);
  }

  // A branch ending before the interrupting response keeps the full preceding message.
  // Copy only; never restore or otherwise mutate the source chat while branching.
  for (const omittedMessage of omittedMessages) {
    const omittedActivity = (
      await storage.prepareRoleplayInterruptionExtraForCopy(parseExportMetadata(omittedMessage.extra))
    ).roleplayCommandActivity;
    if (Array.isArray(omittedActivity))
      for (const item of omittedActivity) {
        const receipt = readRoleplayInterruption(item?.interruption);
        if (!receipt || receipt.restored || item.deleted || item.error) continue;
        const copiedIndex = copiedSourceMessages.findIndex((message) => message.id === receipt.targetMessageId);
        const copied = copiedMessageInputs[copiedIndex];
        if (!copied) continue;
        const swipe = copied.swipes?.find((candidate) => candidate.index === receipt.targetSwipeIndex);
        if (swipe?.content === receipt.interruptedContent) {
          swipe.content = receipt.originalContent;
          if (copied.activeSwipeIndex === swipe.index && copied.content === receipt.interruptedContent)
            copied.content = receipt.originalContent;
        }
      }
  }
  // Swipe navigation and later additions use dense indexes. Keep source indexes for snapshots and receipts.
  copiedMessageInputs.forEach((copied, index) => {
    const swipeIndexes = new Map<number, number>();
    copied.swipes
      ?.sort((left, right) => left.index - right.index)
      .forEach((swipe, copiedIndex) => {
        swipeIndexes.set(swipe.index, copiedIndex);
        swipe.index = copiedIndex;
      });
    copied.activeSwipeIndex = swipeIndexes.get(copied.activeSwipeIndex ?? 0) ?? 0;
    sourceToCopiedSwipeIndexes.set(copiedSourceMessages[index]!.id, swipeIndexes);
  });
  try {
    await copyChatImageVersionsForBranch(
      db,
      sourceChat.id,
      newChat.id,
      copiedMessageInputs
        .flatMap((message) => [message.extra, ...(message.swipes ?? []).map((swipe) => swipe.extra)])
        .filter((extra): extra is Record<string, unknown> => !!extra && typeof extra === "object"),
    );
  } catch (error) {
    await cleanupIncompleteBranch();
    throw error;
  }
  const branchedMessageIds = await storage.createMessagesBatch(newChat.id, copiedMessageInputs);
  copiedSourceMessages.forEach((msg, index) => {
    const branchedId = branchedMessageIds[index];
    if (branchedId) sourceToBranchedMessageId.set(msg.id, branchedId);
  });
  await storage.remapRoleplayInterruptionTargets(newChat.id, sourceToBranchedMessageId, sourceToCopiedSwipeIndexes);
  const forkSourceMessage = copiedSourceMessages.at(-1);

  if (sourceChat.mode === "game" && settingsToKeep.gameJournal) {
    const journal = settingsToKeep.gameJournal as Journal;
    settingsToKeep.gameJournal = {
      ...journal,
      entries: journal.entries.map((entry) => ({
        ...entry,
        ...(entry.sourceMessageId && sourceToBranchedMessageId.has(entry.sourceMessageId)
          ? { sourceMessageId: sourceToBranchedMessageId.get(entry.sourceMessageId) }
          : {}),
      })),
    };
  }

  const inheritedEntries = inheritedSourceEntries.map((entry) => ({
    ...entry,
    messageIds: entry.messageIds!.map((id) => sourceToBranchedMessageId.get(id)!).filter(Boolean),
    ...(entry.hiddenMessageIds
      ? {
          hiddenMessageIds: entry.hiddenMessageIds.map((id) => sourceToBranchedMessageId.get(id)!).filter(Boolean),
        }
      : {}),
  }));
  const inheritedAutomaticEntry = inheritedEntries.some((entry) => entry.origin === "automated");
  const inheritedLastAutomaticSummaryMessageId =
    inheritedAutomaticEntry && typeof sourceMeta.lastAutomaticSummaryMessageId === "string"
      ? sourceToBranchedMessageId.get(sourceMeta.lastAutomaticSummaryMessageId)
      : undefined;
  const branchCharacterIds = resolveChatCharacterIds(newChat.characterIds);
  settingsToKeep = remapAdvancedMemoryMetadata(settingsToKeep, sourceToBranchedMessageId, branchCharacterIds, true);
  // A memory edit names its reply and swipe (game-memories.ts): the branch's copies have new ids and swipe places.
  // An edit of a memory carried from an earlier session names a reply of that session and is kept as it is; an edit
  // of a reply past the branch point is dropped with the reply.
  if (isJsonRecord(settingsToKeep.gameMemoryEdits)) {
    const sessionMessageIds = new Set(msgs.map((msg) => msg.id));
    const edits: Record<string, unknown> = {};
    for (const [id, edit] of Object.entries(settingsToKeep.gameMemoryEdits)) {
      const messageId = gameMemoryMessageId(id);
      if (!messageId || !sessionMessageIds.has(messageId)) {
        edits[id] = edit;
        continue;
      }
      const [swipe, index] = id.slice(messageId.length + 1).split(":");
      const branched = sourceToBranchedMessageId.get(messageId);
      const copiedSwipe = sourceToCopiedSwipeIndexes.get(messageId)?.get(Number(swipe)) ?? Number(swipe);
      if (branched) edits[gameMemoryId(branched, copiedSwipe, Number(index))] = edit;
    }
    settingsToKeep = { ...settingsToKeep, gameMemoryEdits: edits };
  }
  // A game's record of one turn's tellings (#6774) follows the copied turn and its swipe indexes.
  const inventoryTurn = readGameInventoryTurn(settingsToKeep.gameInventoryTurn);
  const branchedInventoryTurnId = inventoryTurn && sourceToBranchedMessageId.get(inventoryTurn.messageId);
  if (branchedInventoryTurnId) {
    const swipeIndexes = sourceToCopiedSwipeIndexes.get(inventoryTurn.messageId)!;
    settingsToKeep.gameInventoryTurn = {
      ...inventoryTurn,
      messageId: branchedInventoryTurnId,
      swipes: Object.fromEntries(
        Object.entries(inventoryTurn.swipes).flatMap(([index, stacks]) => {
          const copiedIndex = swipeIndexes.get(Number(index));
          return copiedIndex === undefined ? [] : [[String(copiedIndex), stacks]];
        }),
      ),
    };
  } else delete settingsToKeep.gameInventoryTurn;
  // A fight still on is found by the message that started it: the copied one. Without it, a Choose Your Action fight has nowhere to be.
  const fight = settingsToKeep.gameCombatState as { startMessageId?: unknown } | null | undefined;
  if (fight && typeof fight.startMessageId === "string") {
    const startMessageId = sourceToBranchedMessageId.get(fight.startMessageId);
    if (startMessageId) settingsToKeep.gameCombatState = { ...fight, startMessageId };
    else if ((fight as { combatStyle?: unknown }).combatStyle === "cya") {
      settingsToKeep.gameCombatState = null;
      if (settingsToKeep.gameActiveState === "combat") settingsToKeep.gameActiveState = "exploration";
    }
  }
  const cast = settingsToKeep.gameCyaCast as { anchor?: unknown } | null | undefined;
  if (cast && typeof cast.anchor === "string") {
    const anchor = sourceToBranchedMessageId.get(cast.anchor);
    if (anchor) settingsToKeep.gameCyaCast = { ...cast, anchor };
    else delete settingsToKeep.gameCyaCast;
  }
  // #5406: `settingsToKeep` is the source metadata verbatim, which carries its
  // `metadataWriteOrdinals` mirror. Inherit the source's write-ordinal counter too, or the
  // branch's first allocation would come in BELOW the stamps it just copied and invert the
  // "which store is newer" comparison for the life of the branch. Raised before the metadata
  // write so no interleaved allocation can slip in under the floor. This snapshot can already
  // be stale by the time the engine rows are copied further down, so the copy loop raises the
  // floor a second time against what it actually copied.
  await storage.raiseWriteOrdinalFloor(newChat.id, sourceChat.writeOrdinalCounter);
  // Its own number, one past every number in the group, kept for good (the source's was copied above).
  const branchNumber = await keepBranchNumbers(storage, groupId, newChat.id);
  // A name picked when branching (#10882) is made unique among the group; without one the branch shows its
  // number. One branch at a time per group reads the taken names, so two branches made at once cannot both keep
  // the same name. The key is not a chat id, so this never waits on a chat's own metadata writes.
  await withChatMetadataPatchQueue(`branch-name:${groupId}`, async () => {
    let branchName = PLACEHOLDER_BRANCH_NAME;
    if (typeof requestedBranchName === "string" && requestedBranchName.trim()) {
      let takenNames: string[] = [];
      try {
        takenNames = (await storage.listByGroup(groupId))
          .filter((chat) => chat.id !== newChat.id)
          .map((chat) => {
            const siblingName = parseChatMetadata(chat.metadata).branchName;
            return typeof siblingName === "string" && siblingName.trim() ? siblingName : chat.name;
          });
      } catch (err) {
        // The name is a label: a failed lookup must not fail the branch, it only skips the suffix.
        logger.warn(err, "Failed to read sibling branch names while branching chat");
      }
      branchName = resolveBranchName(requestedBranchName, takenNames);
    }
    await storage.updateMetadata(newChat.id, {
      ...settingsToKeep,
      branchName,
      branchNumber,
      branchParentChatId: sourceChat.id,
      branchParentMessageId: forkSourceMessage?.id ?? null,
      branchMessageId: forkSourceMessage ? (sourceToBranchedMessageId.get(forkSourceMessage.id) ?? null) : null,
      summary: compileChatSummaryEntries(inheritedEntries),
      summaryEntries: inheritedEntries,
      ...(inheritedLastAutomaticSummaryMessageId
        ? { lastAutomaticSummaryMessageId: inheritedLastAutomaticSummaryMessageId }
        : {}),
    });
  });
  try {
    await createCharactersStorage(db).copyCardFieldAlternativePicks(sourceChat.id, newChat.id);
  } catch (err) {
    // The branch itself is whole; only its alternative picks fall back to the original fields.
    logger.error(err, "Failed to copy Card Field Alternative picks while branching chat");
  }
  // Count the branch now that it knows its fork, so the list never shows it uncounted.
  await refreshChatMessageCounts(db, newChat.id);
  // Fix updatedAt: createMessage sets the chat's updatedAt to each message's
  // (preserved) timestamp, so after the loop the branched chat's updatedAt is
  // the last source message's original time. Reset it to now so the branch
  // appears at the top of the chat list as a freshly created chat.
  // Also inherit the source chat's folder so the branch stays inside the
  // same categorization tree (the new branch becomes the most-recently-
  // updated row in its group, so the sidebar reads its folderId).
  await storage.update(newChat.id, { folderId: sourceChat.folderId ?? null });

  // Copy tracker snapshots from the source chat for every copied message.
  // Each snapshot is keyed by (chatId, messageId, swipeIndex), so we must re-associate
  // them to the new branch's message IDs. Copying all snapshots (not just the latest)
  // ensures that branching a branch at an earlier point finds the correct tracker state
  // for that specific message, not just the latest snapshot in the source chat.
  try {
    if (sourceChat.mode === "roleplay") {
      const copiedMemoryRecordIds = await copyAdvancedMemoryRecords({
        db,
        chatId: newChat.id,
        records: advancedMemoryTransfer,
        // A prefix branch may have recovered an interrupted source. Its older derived
        // memories must fail the existing digest check instead of being revalidated.
        sourceMessages: msgs.map((message, index) => ({
          ...message,
          content: copiedMessageInputs[index]?.content ?? message.content,
        })),
        messageIds: sourceToBranchedMessageId,
        characterIds: branchCharacterIds,
        metadata: { ...settingsToKeep, summaryEntries: inheritedEntries },
        reopenSceneAtMessageId: firstOmittedMessage ? forkSourceMessage?.id : undefined,
      });
      await createAdvancedMemoryService(db).restoreBranchState(
        newChat.id,
        sourceChat.id,
        sourceToBranchedMessageId,
        copiedMemoryRecordIds,
      );
    }
    const spatialStore = createSpatialContextStorage();
    const spatialBootstrap = await spatialStore.getBootstrap(chatId);
    if (spatialBootstrap) {
      await spatialStore.replaceBootstrap({
        chatId: newChat.id,
        currentLocationId: spatialBootstrap.currentLocationId,
        definitionRevision: spatialBootstrap.definitionRevision,
        source: "branch_copy",
        transitionCommandId: null,
        transitionPayloadHash: null,
      });
    }

    const { createGameStateStorage } = await import("../storage/game-state.storage.js");
    const gameStateStore = createGameStateStorage(db);
    const gameEngineStore =
      sourceChat.mode === "game" || sourceChat.mode === "conversation"
        ? (await import("../storage/game-engine-state.storage.js")).createGameEngineStateStorage(db)
        : null;

    // Helpers to create snapshots re-keyed for the new branch.
    const copySnapshot = async (
      snapshot: NonNullable<Awaited<ReturnType<typeof gameStateStore.getByChatAndMessage>>>,
      targetMessageId: string,
      targetSwipeIndex: number,
    ) => {
      try {
        const overrides = parseSnapshotJson<Record<string, string> | null>(snapshot.manualOverrides, null);
        const ownerSpatialProjection = await resolveOwnerSpatialProjection(
          newChat.id,
          {
            exactAnchor: { messageId: targetMessageId, swipeIndex: targetSwipeIndex },
          },
          sourceMeta,
        );
        if (overrides && ownerSpatialProjection?.ownerMode === "game") {
          delete overrides.location;
        }
        await gameStateStore.create(
          {
            chatId: newChat.id,
            messageId: targetMessageId,
            swipeIndex: targetSwipeIndex,
            date: (snapshot.date as string) ?? null,
            time: (snapshot.time as string) ?? null,
            location:
              ownerSpatialProjection?.ownerMode === "game"
                ? formatOwnerSpatialBreadcrumb(ownerSpatialProjection)
                : ((snapshot.location as string) ?? null),
            weather: (snapshot.weather as string) ?? null,
            temperature: (snapshot.temperature as string) ?? null,
            worldCustomFields: normalizeWorldCustomFields(parseSnapshotJson(snapshot.worldCustomFields, [])),
            presentCharacters: parseSnapshotJson(snapshot.presentCharacters, []),
            recentEvents: parseSnapshotJson(snapshot.recentEvents, []),
            playerStats: parseSnapshotJson(snapshot.playerStats, null),
            personaStats: parseSnapshotJson(snapshot.personaStats, null),
            personaPools: parseSnapshotJson(snapshot.personaPools, null),
            fieldLocks: parseTrackerFieldLocks(snapshot.fieldLocks),
            hiddenTrackerFields: parseTrackerHiddenFields(snapshot.hiddenTrackerFields),
            // A branch is a new chat, so there is no row to inherit from: without this a branched
            // game would start with every pool full again.
            rulesetLive: parseStoredRulesetLive(snapshot.rulesetLive),
            rulesetClocks: parseStoredRulesetClocks(snapshot.rulesetClocks),
            committed: (snapshot.committed as any) === 1,
          } as any,
          overrides,
        );
      } catch (err) {
        logger.error(err, "Failed to copy tracker snapshot while branching chat");
        throw err;
      }
    };
    // #5406: highest ordinal this branch actually copied onto its own engine rows. The
    // pre-metadata floor above was read from a counter snapshot taken before any of the copy
    // work, so a source-chat experience save landing mid-branch produces a copied row whose
    // ordinal is ABOVE that floor — and the branch's first allocation would then duplicate it.
    // Tracked live here and applied once after the copy loop.
    let maxCopiedWriteOrdinal = 0;
    const copyEngineSnapshot = async (
      snapshot: NonNullable<Awaited<ReturnType<NonNullable<typeof gameEngineStore>["getByChatAndMessage"]>>>,
      targetMessageId: string,
      targetSwipeIndex: number,
    ) => {
      if (!gameEngineStore) return;
      if (typeof snapshot.writeOrdinal === "number" && snapshot.writeOrdinal > maxCopiedWriteOrdinal) {
        maxCopiedWriteOrdinal = snapshot.writeOrdinal;
      }
      await gameEngineStore.create({
        chatId: newChat.id,
        messageId: targetMessageId,
        swipeIndex: targetSwipeIndex,
        gameType: snapshot.gameType,
        schemaVersion: snapshot.schemaVersion,
        state: snapshot.state,
        committed: (snapshot.committed as any) === 1,
        // #5406: keep the source ordinal verbatim. The branch inherits the source's whole
        // metadata blob (mirror included) AND, via the raiseWriteOrdinalFloor calls, a counter
        // above everything it copied — so this is the same counter space, and the copied rows
        // and the copied mirror stay in exactly the order they had in the source. Re-allocating
        // here instead would reorder the copies against a mirror that was NOT re-stamped.
        writeOrdinal: snapshot.writeOrdinal,
      });
    };

    if (sourceToBranchedMessageId.size > 0) {
      for (const srcMsg of copiedSourceMessages) {
        const branchedMsgId = sourceToBranchedMessageId.get(srcMsg.id);
        if (!branchedMsgId) continue;
        const swipeIndexes = sourceToCopiedSwipeIndexes.get(srcMsg.id) ?? new Map([[srcMsg.activeSwipeIndex ?? 0, 0]]);
        for (const [sourceSwipeIndex, swipeIndex] of swipeIndexes) {
          const spatialSnapshot = await spatialStore.getByAnchor(chatId, srcMsg.id, sourceSwipeIndex);
          if (spatialSnapshot) {
            await spatialStore.create({
              chatId: newChat.id,
              messageId: branchedMsgId,
              swipeIndex,
              currentLocationId: spatialSnapshot.currentLocationId,
              definitionRevision: spatialSnapshot.definitionRevision,
              source: "branch_copy",
              transitionCommandId: null,
              transitionPayloadHash: null,
            });
          }
          const snapshot = await gameStateStore.getByChatAndMessage(chatId, srcMsg.id, sourceSwipeIndex);
          if (snapshot) {
            await copySnapshot(snapshot, branchedMsgId, swipeIndex);
          }
          if (gameEngineStore) {
            // One anchor can hold a row per gameType writer (a turn-game AND an
            // Experience, #5102) — branching must copy every one, not limit(1).
            const engineSnapshots = await gameEngineStore.listByChatAndMessage(chatId, srcMsg.id, sourceSwipeIndex);
            // Reads are newest-first; replay oldest-first so the source-effective row wins dedupe.
            for (const engineSnapshot of engineSnapshots.reverse()) {
              if (engineSnapshot.gameType !== CYA_NAMESPACE)
                await copyEngineSnapshot(engineSnapshot, branchedMsgId, swipeIndex);
            }
            // As read with the chat above, whatever was loaded or played since.
            for (const fight of fights)
              if (fight.messageId === srcMsg.id && fight.swipeIndex === sourceSwipeIndex)
                await copyEngineSnapshot(fight, branchedMsgId, swipeIndex);
          }
        }
      }
    }

    // Also copy the bootstrap snapshot (messageId: "") if one exists.
    // This is created when state is set manually before any generation and
    // must be handled even when the source chat contains no messages.
    const bootstrap = await gameStateStore.getByChatAndMessage(chatId, "", 0);
    if (bootstrap) {
      await copySnapshot(bootstrap, "", 0);
    }
    if (gameEngineStore) {
      const engineBootstraps = await gameEngineStore.listByChatAndMessage(chatId, "", 0);
      // Preserve the same effective row when a legacy anchor contains history.
      for (const engineBootstrap of engineBootstraps.reverse()) {
        await copyEngineSnapshot(engineBootstrap, "", 0);
      }
    }
    // #5406: re-floor against what was really copied, now that every row is in. Without this
    // the branch's first allocation can collide with a row copied after the earlier snapshot
    // was taken, handing the same ordinal to two rows in one counter space.
    await storage.raiseWriteOrdinalFloor(newChat.id, maxCopiedWriteOrdinal);
  } catch (err) {
    await cleanupIncompleteBranch();
    throw err;
  }

  await notifyLongTermMemoryChatBranched({ chatId: newChat.id, parentChatId: sourceChat.id });

  // Return the fully-updated chat (including copied metadata)
  const branchedChat = await storage.getById(newChat.id);
  return branchedChat ? normalizeChatForResponse(branchedChat) : branchedChat;
}
