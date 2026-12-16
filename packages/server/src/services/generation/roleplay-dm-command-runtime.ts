import type { RoleplayCommandActivity } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { parseExtra, isMessageHiddenFromAI } from "../../routes/generate/generate-route-utils.js";
import { recordAssistantActivity, recordUserActivity } from "../conversation/autonomous.service.js";
import type { CharacterCommand, DirectMessageCommand } from "../conversation/character-commands.js";
import { stripConversationPromptTimestamps } from "../conversation/transcript-sanitize.js";
import { parseChatCharacterIdsForDm } from "./roleplay-dm-utils.js";

type ChatRow = {
  id: string;
  name?: string | null;
  mode?: string | null;
  metadata?: unknown;
  characterIds?: unknown;
  personaId?: unknown;
  connectionId?: unknown;
  connectedChatId?: unknown;
};

type MessageRow = {
  id?: unknown;
  role?: unknown;
  content?: unknown;
  extra?: unknown;
};

type ChatsStore = {
  getById(id: string): Promise<ChatRow | null>;
  list(): Promise<ChatRow[]>;
  listMessages(chatId: string): Promise<MessageRow[]>;
  create(input: {
    name: string;
    mode: string;
    characterIds: string[];
    groupId: string | null;
    personaId: string | null;
    promptPresetId: string | null;
    connectionId: string | null;
  }): Promise<ChatRow | null>;
  createMessage(input: {
    chatId: string;
    role: string;
    characterId: string | null;
    content: string;
    extra?: unknown;
    // createdAt is part of the contract so adapters cannot silently omit the
    // timestamp the lastMessageRole ordering guard depends on.
  }): Promise<{ id?: unknown; createdAt: string } | null>;
  updateMessageExtra(id: string, partial: Record<string, unknown>): Promise<unknown>;
  patchRoleplayCommandActivity(
    id: string,
    swipeIndex: number,
    update: (activity: RoleplayCommandActivity[]) => RoleplayCommandActivity[] | null,
  ): Promise<unknown>;
  patchMetadata(id: string, patch: Record<string, unknown>): Promise<unknown>;
  markAutonomousUnread(id: string, input: { characterId: string }): Promise<unknown>;
  remove(id: string): Promise<unknown>;
};

function messageTimestampMsOf(message: unknown): number | undefined {
  const createdAt = (message as { createdAt?: unknown } | null | undefined)?.createdAt;
  if (typeof createdAt !== "string" || !createdAt) return undefined;
  const timestampMs = new Date(createdAt).getTime();
  // NaN would silently fail the ordering comparison and leave the role on
  // "user" after an assistant DM; an unparseable timestamp must behave like
  // an absent one (last-writer-wins).
  return Number.isFinite(timestampMs) ? timestampMs : undefined;
}

export async function handleRoleplayDmCommand(args: {
  command: CharacterCommand;
  chatId: string;
  sourceChat: ChatRow;
  messageId?: string | null;
  allChatMessages: MessageRow[];
  chats: ChatsStore;
  sendAssistantAction: (data: Record<string, unknown>) => void;
}): Promise<boolean> {
  if (args.command.type !== "dm") return false;
  const command = args.command as DirectMessageCommand;

  try {
    await runRoleplayDmCommand(command, args);
  } catch (err) {
    logger.error(err, "[commands] Roleplay DM creation failed");
    await patchDmActivity(args.chats, command, (item) => ({ ...item, error: "roleplay.commands.errors.dmFailed" }));
    // The reply was already sent; this tells the client its notice changed.
    args.sendAssistantAction({ action: "dm_failed", chatId: args.chatId, sourceChatId: args.chatId });
  }

  return true;
}

/** Change this DM's own saved activity record, found by the place the generate route gave it. */
async function patchDmActivity(
  chats: ChatsStore,
  command: DirectMessageCommand,
  change: (item: RoleplayCommandActivity) => RoleplayCommandActivity,
): Promise<void> {
  const target = command.roleplayActivityTarget;
  if (!target) return;
  try {
    await chats.patchRoleplayCommandActivity(target.messageId, target.swipeIndex, (activity) => {
      const item = activity[target.activityIndex];
      // An edit or a swipe since then may have moved it: change only the record that is still this DM.
      if (item?.command.type !== "dm" || (command.raw !== undefined && item.raw !== command.raw)) return null;
      return activity.map((entry, index) => (index === target.activityIndex ? change(entry) : entry));
    });
  } catch (error) {
    logger.warn(error, "[commands] Could not record the Roleplay DM on message %s", target.messageId);
  }
}

async function runRoleplayDmCommand(
  command: DirectMessageCommand,
  args: Parameters<typeof handleRoleplayDmCommand>[0],
): Promise<void> {
  const messageText = stripConversationPromptTimestamps(command.message).trim().slice(0, 4000);
  const targetCharId = command.resolvedCharacterId ?? null;
  const targetName = command.resolvedCharacterName ?? command.character.trim();

  if (!targetCharId) {
    logger.warn('[commands] DM target character "%s" not found', command.character);
    return;
  }
  if (!messageText) return;

  const sourceUserMessage = [...args.allChatMessages]
    .reverse()
    .find((message) => message.role === "user" && !isMessageHiddenFromAI(message));
  const sourceUserText = sourceUserMessage
    ? stripConversationPromptTimestamps(String(sourceUserMessage.content ?? ""))
        .trim()
        .slice(0, 4000)
    : "";

  // The DM chat keeps the Roleplay message the DM answers, as a context card (system row) rather than a copy in the
  // user's name, which read as if the user had typed it there (#10820). Rows from before that are user rows with the
  // same roleplayDmSource* extras, so they still count as the copy and a swipe adds no second one.
  const ensureSourceContextMessage = async (targetChatId: string, dedupePerTarget: boolean) => {
    if (!sourceUserMessage?.id || !sourceUserText) return null;

    const targetMessages = await args.chats.listMessages(targetChatId);
    const alreadyMirrored = targetMessages.some((message) => {
      const extra = parseExtra(message.extra) as Record<string, unknown>;
      if (
        extra.roleplayDmSourceChatId !== args.chatId ||
        extra.roleplayDmSourceUserMessageId !== sourceUserMessage.id
      ) {
        return false;
      }
      return !dedupePerTarget || extra.roleplayDmTargetCharacterId === targetCharId;
    });
    if (alreadyMirrored) return null;

    // The tag goes in with the row: an untagged system row would reach the model as a plain instruction.
    const contextMsg = await args.chats.createMessage({
      chatId: targetChatId,
      role: "system",
      characterId: null,
      content: sourceUserText,
      extra: {
        roleplayDmSourceChatId: args.chatId,
        roleplayDmSourceUserMessageId: sourceUserMessage.id,
        roleplayDmTargetCharacterId: targetCharId,
        roleplayDmContext: {
          sourceChatId: args.chatId,
          sourceChatName: args.sourceChat.name ?? null,
          sourceUserMessageId: sourceUserMessage.id,
        },
      },
    });
    // The user did act, in the Roleplay; the DM below then makes the character the last speaker, as before.
    recordUserActivity(targetChatId);
    return contextMsg;
  };

  // The DM row says where it came from, so the Conversation can tell a reply thread to a Roleplay DM (#10825).
  const dmOrigin = {
    roleplayDmOrigin: { sourceChatId: args.chatId, sourceMessageId: args.messageId || null },
  };
  // Written only with a real message to point at; the Roleplay's card opens it.
  const recordDelivery = async (deliveredChatId: string, dmMessageId: unknown) => {
    if (typeof dmMessageId !== "string" || !dmMessageId) return;
    await patchDmActivity(args.chats, command, (item) => ({
      ...item,
      dm: { chatId: deliveredChatId, messageId: dmMessageId, characterName: targetName, characterId: targetCharId },
    }));
  };

  const freshChat = await args.chats.getById(args.chatId);
  const connectedId = typeof freshChat?.connectedChatId === "string" ? freshChat.connectedChatId : null;
  const connectedChat = connectedId ? await args.chats.getById(connectedId) : null;
  const linkedConversationId = connectedChat?.mode === "conversation" ? connectedChat.id : null;

  // `to="private"` skips the linked Conversation for a 1:1 chat with the character (#10937).
  if (linkedConversationId && command.to !== "private") {
    const contextMessage = await ensureSourceContextMessage(linkedConversationId, false);
    const dmMessage = await args.chats.createMessage({
      chatId: linkedConversationId,
      role: "assistant",
      characterId: targetCharId,
      content: messageText,
      extra: dmOrigin,
    });
    recordAssistantActivity(linkedConversationId, targetCharId, messageTimestampMsOf(dmMessage));
    if (dmMessage) {
      await args.chats.markAutonomousUnread(linkedConversationId, { characterId: targetCharId }).catch((error) => {
        logger.warn(error, "[commands] Could not mark Roleplay DM unread for chat %s", linkedConversationId);
      });
    }

    await recordDelivery(linkedConversationId, dmMessage?.id);
    args.sendAssistantAction({
      action: "dm_posted",
      chatId: linkedConversationId,
      mode: "conversation",
      characterName: targetName,
      sourceChatId: args.chatId,
      sourceMessageId: args.messageId || null,
      sourceUserMessageId: sourceUserMessage?.id ?? null,
      contextMessageId: contextMessage?.id ?? null,
      messageId: dmMessage?.id ?? null,
    });
    logger.info(
      '[commands] Roleplay DM from "%s" posted to linked conversation %s from chat %s',
      targetName,
      linkedConversationId,
      args.chatId,
    );
    return;
  }

  const allChatsList = await args.chats.list();
  const existingDmChat = allChatsList.find((candidate) => {
    if (candidate.mode !== "conversation" || candidate.id === args.chatId) return false;
    const meta = parseExtra(candidate.metadata) as Record<string, unknown>;
    if (meta.dmOriginChatId !== args.chatId) return false;
    if (typeof meta.dmTargetCharacterId === "string" && meta.dmTargetCharacterId !== targetCharId) return false;
    return parseChatCharacterIdsForDm(candidate.characterIds).includes(targetCharId);
  });

  const createdNewChat = !existingDmChat;
  const targetChat =
    existingDmChat ??
    (await args.chats.create({
      name: `DM with ${targetName}`,
      mode: "conversation",
      characterIds: [targetCharId],
      groupId: null,
      personaId: typeof args.sourceChat.personaId === "string" ? args.sourceChat.personaId : null,
      promptPresetId: null,
      connectionId: typeof args.sourceChat.connectionId === "string" ? args.sourceChat.connectionId : null,
    }));
  if (!targetChat) throw new Error("Failed to create DM conversation");

  let contextMessage: Awaited<ReturnType<ChatsStore["createMessage"]>> | null = null;
  let dmMessage: Awaited<ReturnType<ChatsStore["createMessage"]>> | null = null;
  try {
    await args.chats.patchMetadata(targetChat.id, {
      dmOriginChatId: args.chatId,
      dmOriginChatName: args.sourceChat.name ?? null,
      dmOriginMessageId: args.messageId || null,
      dmSourceUserMessageId: sourceUserMessage?.id ?? null,
      dmTargetCharacterId: targetCharId,
      roleplayDmThread: true,
    });
    contextMessage = await ensureSourceContextMessage(targetChat.id, true);
    dmMessage = await args.chats.createMessage({
      chatId: targetChat.id,
      role: "assistant",
      characterId: targetCharId,
      content: messageText,
      extra: dmOrigin,
    });
    recordAssistantActivity(targetChat.id, targetCharId, messageTimestampMsOf(dmMessage));
    if (dmMessage) {
      await args.chats.markAutonomousUnread(targetChat.id, { characterId: targetCharId }).catch((error) => {
        logger.warn(error, "[commands] Could not mark Roleplay DM unread for chat %s", targetChat.id);
      });
    }
  } catch (dmWriteErr) {
    if (createdNewChat) {
      try {
        await args.chats.remove(targetChat.id);
        logger.warn("[commands] Removed incomplete Roleplay DM conversation %s after failed setup", targetChat.id);
      } catch (cleanupErr) {
        logger.error(cleanupErr, "[commands] Failed to remove incomplete Roleplay DM conversation %s", targetChat.id);
      }
    }
    throw dmWriteErr;
  }

  await recordDelivery(targetChat.id, dmMessage?.id);
  args.sendAssistantAction({
    action: createdNewChat ? "chat_created" : "dm_posted",
    chatId: targetChat.id,
    chatName: targetChat.name ?? `DM with ${targetName}`,
    mode: "conversation",
    characterName: targetName,
    sourceChatId: args.chatId,
    sourceMessageId: args.messageId || null,
    sourceUserMessageId: sourceUserMessage?.id ?? null,
    contextMessageId: contextMessage?.id ?? null,
    messageId: dmMessage?.id ?? null,
  });
  logger.info(
    createdNewChat
      ? '[commands] Roleplay DM conversation created with "%s" (%s) from chat %s'
      : '[commands] Roleplay DM from "%s" reused conversation %s from chat %s',
    targetName,
    targetChat.id,
    args.chatId,
  );
}
