import {
  formatRoleplayPersonaDmText,
  getRoleplayPersonaDm,
  normalizeGroupChatMode,
  type RoleplayCommandActivity,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import {
  getMessageHiddenFromAICharacterIds,
  isMessageHiddenFromAI,
  parseExtra,
} from "../../routes/generate/generate-route-utils.js";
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
  personaCharacterId?: unknown;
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
  removeMessage(id: string): Promise<unknown>;
  create(input: {
    name: string;
    mode: string;
    characterIds: string[];
    groupId: string | null;
    personaId: string | null;
    personaCharacterId?: string | null;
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
    // A refusal (a target this command may not reach) is no server fault: a warn line, no stack.
    if (err instanceof PersonaDmError) logger.warn("[commands] Roleplay DM refused: %s", err.message);
    else logger.error(err, "[commands] Roleplay DM creation failed");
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

/**
 * Puts the Roleplay message a DM answers into the DM chat once, as a "From <roleplay>" context card (system row)
 * rather than a copy in the user's name, which read as if the user had typed it there (#10820). Rows from before that
 * are user rows with the same roleplayDmSource* extras, so they still count as the copy and a swipe adds no second one.
 */
async function ensureRoleplayContextCard(
  chats: ChatsStore,
  args: {
    targetChatId: string;
    roleplayChat: ChatRow;
    sourceMessageId: string;
    sourceText: string;
    /** Who wrote the source row: the model is told the player wrote it only when the player did. */
    sourceRole: "user" | "assistant";
    /** Null for a text to everyone in the linked chat. */
    targetCharId: string | null;
    dedupePerTarget: boolean;
    /** The source row's `/hide N Name` list: the copy stays hidden from them in the Conversation too. */
    hiddenFromAICharacterIds?: string[];
    /** False when the caller records the activity itself, once its whole send has stood. */
    recordActivity?: boolean;
  },
) {
  const targetMessages = await chats.listMessages(args.targetChatId);
  const alreadyMirrored = targetMessages.some((message) => {
    const extra = parseExtra(message.extra) as Record<string, unknown>;
    if (
      extra.roleplayDmSourceChatId !== args.roleplayChat.id ||
      extra.roleplayDmSourceUserMessageId !== args.sourceMessageId
    ) {
      return false;
    }
    return !args.dedupePerTarget || extra.roleplayDmTargetCharacterId === args.targetCharId;
  });
  if (alreadyMirrored) return null;

  // The tag goes in with the row: an untagged system row would reach the model as a plain instruction.
  const contextMsg = await chats.createMessage({
    chatId: args.targetChatId,
    role: "system",
    characterId: null,
    content: args.sourceText,
    extra: {
      roleplayDmSourceChatId: args.roleplayChat.id,
      roleplayDmSourceUserMessageId: args.sourceMessageId,
      roleplayDmTargetCharacterId: args.targetCharId,
      roleplayDmContext: {
        sourceChatId: args.roleplayChat.id,
        sourceChatName: args.roleplayChat.name ?? null,
        sourceUserMessageId: args.sourceMessageId,
        sourceRole: args.sourceRole,
      },
      ...(args.hiddenFromAICharacterIds?.length ? { hiddenFromAICharacterIds: args.hiddenFromAICharacterIds } : {}),
    },
  });
  // The user did act, in the Roleplay.
  if (args.recordActivity !== false) recordUserActivity(args.targetChatId);
  return contextMsg;
}

/** The Roleplay's linked Conversation, or null when it has none. */
async function linkedConversationOf(chats: ChatsStore, roleplayChatId: string): Promise<ChatRow | null> {
  const roleplay = await chats.getById(roleplayChatId);
  const connectedId = typeof roleplay?.connectedChatId === "string" ? roleplay.connectedChatId : null;
  const connected = connectedId ? await chats.getById(connectedId) : null;
  // A stale pointer: the Conversation was relinked to another Roleplay since, so it isn't this story's chat anymore.
  return connected?.mode === "conversation" && connected.connectedChatId === roleplayChatId ? connected : null;
}

/** The 1:1 "DM with <name>" chat this Roleplay already opened with the character, or a new one. */
async function findOrCreateRoleplayDmChat(
  chats: ChatsStore,
  args: { roleplayChat: ChatRow; targetCharId: string; targetName: string; linkedChatId: string | null },
): Promise<{ chat: ChatRow; created: boolean }> {
  const existing = (await chats.list()).find((candidate) => {
    if (candidate.mode !== "conversation" || candidate.id === args.roleplayChat.id) return false;
    // A DM thread later linked to the Roleplay is the shared chat now, not a private one.
    if (candidate.id === args.linkedChatId) return false;
    // Linked to any Roleplay (another one too), it generates with that story: not a private thread anymore.
    if (typeof candidate.connectedChatId === "string" && candidate.connectedChatId) return false;
    const meta = parseExtra(candidate.metadata) as Record<string, unknown>;
    if (meta.dmOriginChatId !== args.roleplayChat.id) return false;
    if (typeof meta.dmTargetCharacterId === "string" && meta.dmTargetCharacterId !== args.targetCharId) return false;
    // Private means one-to-one: a thread someone added characters to is a group now, so a new chat starts.
    const ids = parseChatCharacterIdsForDm(candidate.characterIds);
    return ids.length === 1 && ids[0] === args.targetCharId;
  });
  if (existing) return { chat: existing, created: false };
  const chat = await chats.create({
    name: `DM with ${args.targetName}`,
    mode: "conversation",
    characterIds: [args.targetCharId],
    groupId: null,
    personaId: typeof args.roleplayChat.personaId === "string" ? args.roleplayChat.personaId : null,
    personaCharacterId:
      typeof args.roleplayChat.personaCharacterId === "string" ? args.roleplayChat.personaCharacterId : null,
    promptPresetId: null,
    connectionId: typeof args.roleplayChat.connectionId === "string" ? args.roleplayChat.connectionId : null,
  });
  if (!chat) throw new Error("Failed to create DM conversation");
  return { chat, created: true };
}

export class PersonaDmError extends Error {}

/** The longest text a player can send with /dm; longer is refused rather than cut. */
export const PERSONA_DM_MAX_LENGTH = 4000;

/**
 * The player texts a character from a Roleplay (/dm, #10937). The text goes to the linked Conversation, or with
 * `private` (or no linked chat) to a 1:1 chat with the character, after a "From <roleplay>" card with the latest
 * narrator reply. The Roleplay gets a row with the text in the narrator's bracket form; nothing is generated here,
 * the client asks for the character's reply.
 */
export async function sendPersonaRoleplayDm(args: {
  chats: ChatsStore;
  roleplayChatId: string;
  /** Null texts everyone in the linked Conversation (no one picked): the group replies as usual. */
  characterId: string | null;
  characterName: string;
  personaName: string;
  message: string;
  private?: boolean;
  /** Who sent it, as user messages keep it (`personaSnapshot`), so a later persona change doesn't rename it. */
  personaSnapshot?: Record<string, unknown> | null;
}) {
  // The player typed it: a leading "[12:34]" is theirs, not a copied prompt timestamp.
  const text = args.message.trim();
  if (!text) throw new PersonaDmError("message is required");
  if (text.length > PERSONA_DM_MAX_LENGTH) throw new PersonaDmError("message is too long");
  const roleplayChat = await args.chats.getById(args.roleplayChatId);
  if (!roleplayChat || roleplayChat.mode !== "roleplay") throw new PersonaDmError("Roleplay chat not found");

  // The linked Conversation, if the character is in it: only its characters can answer there. Otherwise the text
  // goes to the private chat, the same silent fallback as having no link.
  const linkedRow = await linkedConversationOf(args.chats, roleplayChat.id);
  const linkedId = linkedRow?.id ?? null;
  const characterId = args.characterId;
  // No character: the text goes to the linked chat for everyone, never to a private chat.
  if (characterId === null) {
    if (!linkedRow) throw new PersonaDmError("This Roleplay has no linked chat");
    if (args.private) throw new PersonaDmError("A private text needs a character");
  }
  const linkedCast = linkedRow ? parseChatCharacterIdsForDm(linkedRow.characterIds) : [];
  const inLinkedCast = !!linkedRow && (characterId === null || linkedCast.includes(characterId));
  // Checked here, where the text is written, as well as in the route: the cast can change in between.
  if (
    characterId !== null &&
    !inLinkedCast &&
    !parseChatCharacterIdsForDm(roleplayChat.characterIds).includes(characterId)
  ) {
    throw new PersonaDmError("That character is not in this Roleplay or its linked chat");
  }
  // Read before a chat is created for this send: a failed read then leaves nothing to clean up.
  const roleplayMessages = await args.chats.listMessages(roleplayChat.id);
  const storySoFar = [...roleplayMessages].reverse().find(
    (message) =>
      message.role === "assistant" &&
      !isMessageHiddenFromAI(message) &&
      // To everyone, the card carries the source's hidden list and the prompt filter applies it per character.
      (characterId === null || !getMessageHiddenFromAICharacterIds(message).includes(characterId)),
  );
  const storyText =
    storySoFar && typeof storySoFar.id === "string"
      ? stripConversationPromptTimestamps(String(storySoFar.content ?? ""))
          .trim()
          .slice(0, 4000)
      : "";

  const linkedChat = args.private ? null : linkedRow;
  let targetChat: ChatRow;
  let created = false;
  if (linkedChat && inLinkedCast) {
    targetChat = linkedChat;
  } else {
    // Only reached with a character: everyone needs the linked chat, checked above.
    ({ chat: targetChat, created } = await findOrCreateRoleplayDmChat(args.chats, {
      roleplayChat,
      targetCharId: characterId!,
      targetName: args.characterName,
      linkedChatId: linkedId,
    }));
  }

  // Private: the text didn't go to the linked chat, asked for or as the fallback.
  const isPrivate = targetChat.id !== linkedId;
  let sent: Awaited<ReturnType<ChatsStore["createMessage"]>>;
  let newCard: Awaited<ReturnType<typeof ensureRoleplayContextCard>> = null;
  try {
    if (isPrivate) {
      await args.chats.patchMetadata(targetChat.id, {
        dmOriginChatId: roleplayChat.id,
        dmOriginChatName: roleplayChat.name ?? null,
        dmTargetCharacterId: characterId,
        roleplayDmThread: true,
      });
    }
    if (storyText) {
      newCard = await ensureRoleplayContextCard(args.chats, {
        targetChatId: targetChat.id,
        roleplayChat,
        sourceMessageId: storySoFar!.id as string,
        sourceText: storyText,
        sourceRole: "assistant",
        targetCharId: characterId,
        dedupePerTarget: isPrivate,
        hiddenFromAICharacterIds: getMessageHiddenFromAICharacterIds(storySoFar!),
        recordActivity: false,
      });
    }
    // The row says where it came from, so the Conversation reads the exchange as texting from the story (#10825).
    sent = await args.chats.createMessage({
      chatId: targetChat.id,
      role: "user",
      characterId: null,
      // In a linked chat with several characters, "@Name" is what the group's mention logic reads to ping just them.
      content: !isPrivate && characterId !== null && linkedCast.length > 1 ? `@${args.characterName} ${text}` : text,
      extra: {
        roleplayDmOrigin: {
          sourceChatId: roleplayChat.id,
          sourceMessageId: typeof storySoFar?.id === "string" ? storySoFar.id : null,
          fromPersona: true,
          characterId,
        },
        ...(args.personaSnapshot ? { personaSnapshot: args.personaSnapshot } : {}),
      },
    });
    // An empty write fails here, inside the cleanup, like a thrown one.
    if (typeof sent?.id !== "string") throw new Error("Failed to save the DM");
  } catch (error) {
    // Nothing reaches the chat without the text: drop a story card this send added to an existing chat too.
    if (created) await args.chats.remove(targetChat.id).catch(() => undefined);
    else if (typeof newCard?.id === "string") await args.chats.removeMessage(newCard.id).catch(() => undefined);
    throw error;
  }
  if (typeof sent?.id !== "string") throw new Error("Failed to save the DM");

  // The text and the card are one send: without the card the player can't see or delete the text from the story, so a
  // failed card takes the text (and what this send added with it) back out.
  let storyRow: Awaited<ReturnType<ChatsStore["createMessage"]>> = null;
  let receiptError: unknown = null;
  try {
    storyRow = await args.chats.createMessage({
      chatId: roleplayChat.id,
      role: "system",
      characterId: null,
      content: formatRoleplayPersonaDmText(args.personaName, args.characterName, text),
      extra: {
        roleplayPersonaDm: {
          chatId: targetChat.id,
          messageId: sent.id,
          characterId,
          characterName: args.characterName,
          private: isPrivate,
        },
      },
    });
  } catch (error) {
    receiptError = error;
  }
  if (typeof storyRow?.id !== "string") {
    // A write that threw after its row went in leaves a card for a text that is taken back below.
    const halfWritten = (await args.chats.listMessages(roleplayChat.id).catch(() => [])).find(
      (message) => getRoleplayPersonaDm(parseExtra(message.extra) as Record<string, unknown>)?.messageId === sent.id,
    );
    if (typeof halfWritten?.id === "string") await args.chats.removeMessage(halfWritten.id).catch(() => undefined);
    if (created) await args.chats.remove(targetChat.id).catch(() => undefined);
    else {
      await args.chats.removeMessage(sent.id).catch(() => undefined);
      if (typeof newCard?.id === "string") await args.chats.removeMessage(newCard.id).catch(() => undefined);
    }
    throw receiptError ?? new Error("Failed to save the DM");
  }
  // Only now: a send taken back above leaves no user turn for the check-ins to answer.
  recordUserActivity(targetChat.id);
  logger.info(
    "[commands] Persona DM to %s posted to %s chat %s from roleplay %s",
    args.characterName,
    isPrivate ? "private" : "linked",
    targetChat.id,
    roleplayChat.id,
  );
  // Who answers, as the chat's group mode says: the texted character in a 1:1 chat or in Individual mode, the
  // usual speakers of a Merged group.
  const severalInChat = parseChatCharacterIdsForDm(targetChat.characterIds).length > 1;
  const individual = normalizeGroupChatMode(parseExtra(targetChat.metadata).groupChatMode) === "individual";
  return {
    chatId: targetChat.id,
    chatName: targetChat.name ?? `DM with ${args.characterName}`,
    created,
    linked: !isPrivate,
    replyFor: characterId === null || (severalInChat && !individual) ? null : characterId,
    messageId: sent.id,
    storyMessageId: storyRow.id,
  };
}

/** A row that is half of a persona DM pair: the Roleplay's "You texted" card or the text it points at. */
export function isPersonaDmPairRow(extraValue: unknown): boolean {
  const extra = parseExtra(extraValue) as Record<string, unknown>;
  return getRoleplayPersonaDm(extra) !== null || parseExtra(extra.roleplayDmOrigin).fromPersona === true;
}

/**

 * Deleting one half of a persona DM (#10937) deletes the other: the "You texted" card in the Roleplay and the text in
 * the chat it went to. Character replies and "From" story cards stay. Returns the partner rows to delete, which the
 * caller removes through each chat's own delete path (Advanced Memory trims a Roleplay's summaries with it).
 */
export async function findPersonaDmPartners(
  chats: ChatsStore,
  chatId: string,
  deleted: Array<{ id: string; extra: unknown }>,
): Promise<Array<{ chatId: string; messageId: string }>> {
  const partners = new Map<string, { chatId: string; messageId: string }>();
  for (const row of deleted) {
    const extra = parseExtra(row.extra) as Record<string, unknown>;
    const receipt = getRoleplayPersonaDm(extra);
    if (receipt) {
      const targetRow = (await chats.listMessages(receipt.chatId)).find((message) => message.id === receipt.messageId);
      const origin = parseExtra(parseExtra(targetRow?.extra).roleplayDmOrigin) as Record<string, unknown>;
      // A branched copy of the Roleplay points at the original's text: that one is not this chat's to delete.
      if (targetRow && origin.fromPersona === true && origin.sourceChatId === chatId) {
        partners.set(receipt.messageId, { chatId: receipt.chatId, messageId: receipt.messageId });
      }
    }
    const origin = parseExtra(extra.roleplayDmOrigin) as Record<string, unknown>;
    if (origin.fromPersona === true && typeof origin.sourceChatId === "string") {
      const card = (await chats.listMessages(origin.sourceChatId)).find((message) => {
        const found = getRoleplayPersonaDm(parseExtra(message.extra) as Record<string, unknown>);
        return found?.messageId === row.id && found.chatId === chatId;
      });
      if (typeof card?.id === "string") {
        partners.set(card.id, { chatId: origin.sourceChatId, messageId: card.id });
      }
    }
  }
  return [...partners.values()];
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

  // The DM below then makes the character the last speaker, as before.
  const ensureSourceContextMessage = async (targetChatId: string, dedupePerTarget: boolean) => {
    if (typeof sourceUserMessage?.id !== "string" || !sourceUserText) return null;
    return ensureRoleplayContextCard(args.chats, {
      targetChatId,
      roleplayChat: { ...args.sourceChat, id: args.chatId },
      sourceMessageId: sourceUserMessage.id,
      sourceText: sourceUserText,
      sourceRole: "user",
      targetCharId,
      dedupePerTarget,
      hiddenFromAICharacterIds: getMessageHiddenFromAICharacterIds(sourceUserMessage),
    });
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

  const linkedRow = await linkedConversationOf(args.chats, args.chatId);
  const linkedConversationId = linkedRow?.id ?? null;
  // `to="private"` skips the linked Conversation for a 1:1 chat with the character (#10937), for the story's people
  // only: a private text to a library character outside both casts fails (the activity says so), and is not sent to
  // the shared chat instead.
  const inStoryCast =
    parseChatCharacterIdsForDm(args.sourceChat.characterIds).includes(targetCharId) ||
    (linkedRow ? parseChatCharacterIdsForDm(linkedRow.characterIds).includes(targetCharId) : false);
  // `to` is new with #10937, so it refuses a stranger with or without a (possibly stale) link: no legacy to keep.
  // A stale link (the Conversation was relinked elsewhere) is no licence for a stranger's private thread either.
  const staleLink =
    !linkedRow && typeof args.sourceChat.connectedChatId === "string" && !!args.sourceChat.connectedChatId;
  if ((command.to === "private" || staleLink) && !inStoryCast) {
    throw new PersonaDmError("private DM target is not in the story or its linked chat");
  }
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

  const { chat: targetChat, created: createdNewChat } = await findOrCreateRoleplayDmChat(args.chats, {
    roleplayChat: { ...args.sourceChat, id: args.chatId },
    targetCharId,
    targetName,
    linkedChatId: linkedConversationId,
  });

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
