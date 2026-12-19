import {
  STORY_TEXT_ROW_EXTRA,
  formatRoleplayDmReplyText,
  readRoleplayTextEnvelope,
  formatRoleplayPersonaDmText,
  getRoleplayDmReply,
  getRoleplayPersonaDm,
  normalizeGroupChatMode,
  type RoleplayCommandActivity,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { getMessageHiddenFromAICharacterIds, isMessageHiddenFromAI } from "./message-history.js";
import { parseExtra } from "./prompt-attachments.js";
import { getActivityState, recordAssistantActivity, recordUserActivity } from "../conversation/autonomous.service.js";
import type { CharacterCommand, DirectMessageCommand } from "../conversation/character-commands.js";
import { stripConversationPromptTimestamps } from "../conversation/transcript-sanitize.js";
import { linkTakesStoryTexts } from "../conversation/roleplay-dm-thread.js";
import { storyChatIdOf } from "../conversation/story-link.js";
import { parseChatCharacterIdsForDm, readCharacterNameFromRow } from "./roleplay-dm-utils.js";

type ChatRow = {
  id: string;
  name?: string | null;
  mode?: string | null;
  metadata?: unknown;
  characterIds?: unknown;
  personaId?: unknown;
  personaCharacterId?: unknown;
  connectionId?: unknown;
  connectedChatId?: string | null;
};

type MessageRow = {
  id?: unknown;
  role?: unknown;
  characterId?: unknown;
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
  /** Rewrites a reply card when its reply was regenerated. Optional for test stores. */
  updateMessageContent?(id: string, content: string): Promise<unknown>;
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

/**
 * The Roleplay's linked Conversation, or null when it has none. Its characters can be texted either way; the texts go
 * there only with `takesTexts`, and to private chats when the link is out of character (#11192).
 */
async function linkedConversationOf(
  chats: ChatsStore,
  roleplayChatId: string,
): Promise<{ chat: ChatRow; takesTexts: boolean } | null> {
  const roleplay = await chats.getById(roleplayChatId);
  const connectedId = typeof roleplay?.connectedChatId === "string" ? roleplay.connectedChatId : null;
  const connected = connectedId ? await chats.getById(connectedId) : null;
  // A stale pointer: the Conversation was relinked to another Roleplay since, so it isn't this story's chat anymore.
  if (!roleplay || connected?.mode !== "conversation" || connected.connectedChatId !== roleplayChatId) return null;
  return { chat: connected, takesTexts: linkTakesStoryTexts(roleplay, connected) };
}

/**
 * The linked Conversation's name and the names of its characters, for the narrator's dm command: a text from anyone
 * else goes to a private chat, so the narrator should know who is there. Null when every text goes to a private chat:
 * with no link, a stale one or one that is out of character. Undefined when the read failed, so the prompt says nothing about where texts go rather than something wrong.
 */
export async function linkedChatForDmPrompt(
  chats: Pick<ChatsStore, "getById">,
  characters: { getByIds(ids: string[]): Promise<Array<{ id: string; data?: unknown }>> },
  roleplayChatId: string,
): Promise<{ name: string; characterNames: string[] } | null | undefined> {
  // Only a hint for the prompt: a failed read leaves it out rather than failing the reply or the preview.
  try {
    const linked = await linkedConversationOf(chats as ChatsStore, roleplayChatId);
    if (!linked?.takesTexts) return null;
    const rows = await characters.getByIds(parseChatCharacterIdsForDm(linked.chat.characterIds));
    return {
      name: linked.chat.name?.trim() || "Conversation",
      characterNames: rows.map(readCharacterNameFromRow).filter((name) => name.trim().length > 0),
    };
  } catch (error) {
    logger.warn(error, "[commands] Could not read the linked chat for the dm command of %s", roleplayChatId);
    return undefined;
  }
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
 * The player texts a character from a Roleplay (/dm, #10937). The text goes to the linked Conversation when that link is
 * part of the story, or with `private`, no linked chat or an out-of-character one to a 1:1 chat with the character,
 * after a "From <roleplay>" card with the latest narrator reply. The Roleplay gets a row with the text in the narrator's
 * bracket form; nothing is generated here, the client asks for the character's reply.
 *
 * Texting everyone in an out-of-character chat is the exception: that is talk about the story, so it is an ordinary
 * message there (#11192). Nothing marks it as a text, so no card, loop or story prompt can pick it up.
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
  const link = await linkedConversationOf(args.chats, roleplayChat.id);
  const linkedRow = link?.chat ?? null;
  const linkedId = linkedRow?.id ?? null;
  const characterId = args.characterId;
  // No character: the text goes to the linked chat for everyone, never to a private chat.
  if (characterId === null) {
    if (!link) throw new PersonaDmError("This Roleplay has no linked chat");
    if (args.private) throw new PersonaDmError("A private text needs a character");
    if (!link.takesTexts) {
      const sent = await args.chats.createMessage({
        chatId: link.chat.id,
        role: "user",
        characterId: null,
        content: text,
        extra: args.personaSnapshot ? { personaSnapshot: args.personaSnapshot } : {},
      });
      if (typeof sent?.id !== "string") throw new Error("Failed to save the message");
      recordUserActivity(link.chat.id);
      return {
        chatId: link.chat.id,
        chatName: link.chat.name ?? args.characterName,
        created: false,
        linked: true,
        outOfCharacter: true,
        replyFor: null,
        messageId: sent.id,
        storyMessageId: null,
      };
    }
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

  const linkedChat = args.private || !link?.takesTexts ? null : linkedRow;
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
        ...STORY_TEXT_ROW_EXTRA,
        roleplayPersonaDm: {
          chatId: targetChat.id,
          messageId: sent.id,
          characterId,
          characterName: args.characterName,
          private: isPrivate,
          // A text to everyone went to the cast the chat has now; one who joins later never got it.
          ...(characterId === null ? { recipientIds: parseChatCharacterIdsForDm(targetChat.characterIds) } : {}),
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
    outOfCharacter: false,
    replyFor: characterId === null || (severalInChat && !individual) ? null : characterId,
    messageId: sent.id,
    storyMessageId: storyRow.id,
  };
}

/**
 * The reply to a player's /dm comes back to the story (#10961). After a reply is saved in a chat, the first character
 * reply after the player's latest text from a Roleplay becomes a "Text from <name>" card there, or updates the card when
 * that reply was regenerated. Later talk reaches the story with its next turn (story-texts.ts). A text whose "You texted" card was deleted
 * gets no reply card. Returns the Roleplay it wrote to, or null when nothing changed.
 */
export async function syncPersonaDmReplyCard(
  chats: ChatsStore,
  args: {
    chatId: string;
    /** The reply just saved. Only the first reply after the player's text counts, so any other id is a no-op. */
    replyMessageId: string;
    /** Who the player was; when omitted (a swipe picked), the name the text was sent under. */
    personaName?: string;
    /** A saved swipe picked again: its card keeps the audience it was written for, not the chat's cast now. */
    keepAudience?: boolean;
    characterName: (characterId: string) => Promise<string | null>;
  },
): Promise<{ roleplayChatId: string } | null> {
  const rows = await chats.listMessages(args.chatId);
  // The player's text this reply answers is the latest one before it, so regenerating an older reply still finds its own.
  const replyAt = rows.findIndex((row) => row.id === args.replyMessageId);
  if (replyAt < 0) return null;
  let textAt = -1;
  for (let index = replyAt - 1; index >= 0; index--) {
    const origin = parseExtra(parseExtra(rows[index]!.extra).roleplayDmOrigin) as Record<string, unknown>;
    if (rows[index]!.role === "user" && origin.fromPersona === true && typeof origin.sourceChatId === "string") {
      textAt = index;
      break;
    }
  }
  if (textAt < 0) return null;
  const text = rows[textAt]!;
  const roleplayChatId = (parseExtra(parseExtra(text.extra).roleplayDmOrigin) as Record<string, unknown>)
    .sourceChatId as string;
  // A swipe that holds no answer (only commands, or nothing) takes back the card an earlier swipe of it wrote, and so
  // does a reply hidden from the AI: its text must not reach the story through the card. A hidden reply still came, so
  // the text stays answered.
  const requested = rows[replyAt]!;
  const requestedExtra = parseExtra(requested.extra);
  // A text the narrator sent into the thread is never the answer, so hiding or editing it leaves the reply's card be.
  if (requestedExtra.roleplayDmOrigin) return null;
  // A reply stays with the text it answered: once that text is deleted, an older one never takes the reply over. The
  // reply keeps the text's id on its own, written before any card, and its card link names it too.
  const answeredTextId = boundTextIdOf(requestedExtra);
  const hiddenReply = requestedExtra.hiddenFromAI === true;
  // A row answers this text when it has words and isn't saved as the answer to another (deleted) text.
  const answersThis = (row: (typeof rows)[number]) => answersPersonaDmText(row, text.id as string);
  // Only the first answer after the text decides whether it was answered; a later blank reply leaves that alone.
  const ownsAnswer = !rows.slice(textAt + 1, replyAt).some((row) => row.role === "user" || answersThis(row));
  // A real answer after this row, before the player talks again, answers the text whatever this row holds.
  const nextTurnAt = rows.findIndex((row, index) => index > replyAt && row.role === "user");
  const laterAnswer = rows.slice(replyAt + 1, nextTurnAt < 0 ? undefined : nextTurnAt).find(answersThis);
  const answeredLater = !!laterAnswer;
  // A swipe that answered another (deleted) text never answers this one: it takes back a card another swipe of it wrote
  // here, and this text is no longer answered by it.
  // When this row stops being the text's answer, the real answer after it takes the card, with the audience it saved,
  // also when this row's own card was already gone.
  const handOver = async (removed: { roleplayChatId: string } | null) => {
    if (!ownsAnswer || typeof laterAnswer?.id !== "string") return removed;
    const handedOver = await syncPersonaDmReplyCard(chats, {
      ...args,
      replyMessageId: laterAnswer.id,
      keepAudience: true,
    });
    return handedOver ?? removed;
  };
  if (typeof answeredTextId === "string" && answeredTextId !== text.id) {
    if (requested.role !== "assistant" || typeof text.id !== "string") return null;
    return handOver(
      await removeReplyCardOf(chats, {
        roleplayChatId,
        chatId: args.chatId,
        replyMessageId: args.replyMessageId,
        answered: ownsAnswer && !answeredLater ? false : null,
        textId: text.id,
      }),
    );
  }
  const blankReply =
    requestedExtra.commandOnly === true || !stripConversationPromptTimestamps(String(requested.content ?? "")).trim();
  if (requested.role === "assistant" && typeof text.id === "string" && (hiddenReply || blankReply)) {
    if (ownsAnswer && !blankReply && requestedExtra.roleplayPersonaDmTextId !== text.id) {
      await chats.updateMessageExtra(args.replyMessageId, { roleplayPersonaDmTextId: text.id });
    }
    const removed = await removeReplyCardOf(chats, {
      roleplayChatId,
      chatId: args.chatId,
      replyMessageId: args.replyMessageId,
      // A blank first answer means no answer, unless a real one follows it (a reply after a command-only row); a hidden
      // one with text is still an answer, even after a blank swipe.
      answered: !ownsAnswer ? null : !blankReply ? true : answeredLater ? null : false,
      textId: text.id,
      // A hidden answer holds the text's place, so a card an earlier hand-over gave to a later reply goes too.
      wholeText: ownsAnswer && !blankReply,
    });
    // A hidden answer is still the answer and keeps the card's place; a blank one hands it on.
    return blankReply ? handOver(removed) : removed;
  }
  // The first turn after the text: a reply, or the player talking again (then the reply never came first). A row that
  // holds only commands (a <note>) or nothing is no answer, so a real reply after it is the first.
  const next = rows.slice(textAt + 1).find((row) => row.role === "user" || answersThis(row));
  if (!next || next.role !== "assistant" || next.id !== args.replyMessageId || typeof text.id !== "string") return null;
  const reply = stripConversationPromptTimestamps(String(next.content ?? ""))
    .trim()
    .slice(0, PERSONA_DM_MAX_LENGTH);
  if (!reply) return null;
  // Bound to this text before any other write, which may fail, so a saved swipe of it never answers another text later.
  if (requestedExtra.roleplayPersonaDmTextId !== text.id) {
    await chats.updateMessageExtra(args.replyMessageId, { roleplayPersonaDmTextId: text.id });
  }

  const roleplay = await chats.getById(roleplayChatId);
  if (roleplay?.mode !== "roleplay") return null;
  const story = await chats.listMessages(roleplayChatId);
  const textCardRow = story.find((row) => {
    const card = getRoleplayPersonaDm(parseExtra(row.extra) as Record<string, unknown>);
    return card?.chatId === args.chatId && card.messageId === text.id;
  });
  const textCard = textCardRow ? getRoleplayPersonaDm(parseExtra(textCardRow.extra) as Record<string, unknown>) : null;
  if (!textCardRow || !textCard) return null;
  // One card per text. Two syncs racing can both write one; the next sync keeps the first and removes the others.
  const [existing, ...duplicates] = story.filter((row) => {
    const card = getRoleplayDmReply(parseExtra(row.extra) as Record<string, unknown>);
    return card?.chatId === args.chatId && card.personaDmMessageId === text.id;
  });
  for (const duplicate of duplicates) if (typeof duplicate.id === "string") await chats.removeMessage(duplicate.id);
  // A Merged group chat answers in one row that holds every speaker, so its card names the chat, like its influence
  // card (#10961).
  const conversation = await chats.getById(args.chatId);
  const merged =
    parseChatCharacterIdsForDm(conversation?.characterIds).length > 1 &&
    normalizeGroupChatMode(parseExtra(conversation?.metadata).groupChatMode) !== "individual";
  // A saved swipe picked again keeps who answered it and who may read it, whatever the chat became since. Each swipe
  // keeps its own copy next to its card link, which outlives the card when a blank swipe took it back.
  const saved = args.keepAudience
    ? (savedReplyAudience(next.extra) ??
      (existing ? getRoleplayDmReply(parseExtra(existing.extra) as Record<string, unknown>) : null))
    : null;
  const characterId = saved
    ? saved.characterId
    : !merged && typeof next.characterId === "string" && next.characterId
      ? next.characterId
      : null;
  const characterName = saved
    ? saved.characterName
    : merged
      ? conversation?.name?.trim() || textCard.characterName
      : ((characterId ? await args.characterName(characterId) : null) ?? textCard.characterName);
  const personaName =
    args.personaName ??
    readRoleplayTextEnvelope(String(textCardRow.content ?? ""), { to: textCard.characterName })?.from ??
    "the player";
  const content = formatRoleplayDmReplyText(characterName, personaName, reply);
  // A reply hidden from some characters stays hidden from them on its card too (readers check the card's own flags).
  const hiddenFor = Object.prototype.hasOwnProperty.call(parseExtra(next.extra), "hiddenFromAICharacterIds")
    ? { hiddenFromAICharacterIds: getMessageHiddenFromAICharacterIds(next) }
    : {};
  const card = {
    ...hiddenFor,
    roleplayDmReply: {
      chatId: args.chatId,
      messageId: args.replyMessageId,
      personaDmMessageId: text.id,
      characterId,
      characterName,
      private: textCard.private,
      ...(saved
        ? saved.participantIds
          ? { participantIds: saved.participantIds }
          : {}
        : merged
          ? { participantIds: parseChatCharacterIdsForDm(conversation?.characterIds) }
          : {}),
    },
  };
  // The text is answered whether or not its card stays: deleting the card leaves the reply, and the story knows it.
  const markAnswered = async () => {
    if (typeof textCardRow.id === "string" && parseExtra(textCardRow.extra).roleplayPersonaDmAnswered !== true) {
      await chats.updateMessageExtra(textCardRow.id, { roleplayPersonaDmAnswered: true });
    }
  };
  // Before any card write, which may fail: a reply that came is an answer even without its card.
  await markAnswered();
  if (existing && typeof existing.id === "string") {
    const existingReply = getRoleplayDmReply(parseExtra(existing.extra) as Record<string, unknown>);
    // Two swipes with the same words can still differ in who may read them (a Merged cast that changed in between).
    const same =
      existing.content === content &&
      existingReply?.messageId === next.id &&
      JSON.stringify(audienceOf(existingReply)) === JSON.stringify(audienceOf(card.roleplayDmReply)) &&
      (!hiddenFor.hiddenFromAICharacterIds ||
        JSON.stringify(getMessageHiddenFromAICharacterIds(existing)) ===
          JSON.stringify(hiddenFor.hiddenFromAICharacterIds));
    const marked =
      (parseExtra(parseExtra(next.extra).roleplayDmReplyCard) as Record<string, unknown>).messageId === existing.id;
    if ((same && marked) || !chats.updateMessageContent) return duplicates.length > 0 ? { roleplayChatId } : null;
    await chats.updateMessageContent(existing.id, content);
    await chats.updateMessageExtra(existing.id, card);
    await chats.updateMessageExtra(args.replyMessageId, {
      roleplayDmReplyCard: {
        chatId: roleplayChatId,
        messageId: existing.id,
        personaDmMessageId: text.id,
        ...audienceOf(card.roleplayDmReply),
      },
    });
    return { roleplayChatId };
  }
  const created = await chats.createMessage({
    chatId: roleplayChatId,
    role: "system",
    characterId: null,
    content,
    extra: { ...STORY_TEXT_ROW_EXTRA, ...card },
  });
  if (typeof created?.id === "string") {
    await chats.updateMessageExtra(args.replyMessageId, {
      roleplayDmReplyCard: {
        chatId: roleplayChatId,
        messageId: created.id,
        personaDmMessageId: text.id,
        ...audienceOf(card.roleplayDmReply),
      },
    });
  }
  return { roleplayChatId };
}

type ReplyAudience = { characterId: string | null; characterName: string; participantIds?: string[] };

/**
 * A reply that answers a /dm text: an assistant row with words in it, not one holding only commands or nothing. A text
 * the narrator sent into the thread (it carries `roleplayDmOrigin`) is no answer: it has its own card in the Roleplay.
 */
function isPersonaDmAnswerRow(row: { role?: unknown; content?: unknown; extra?: unknown }): boolean {
  const extra = parseExtra(row.extra);
  return (
    row.role === "assistant" &&
    extra.commandOnly !== true &&
    !extra.roleplayDmOrigin &&
    !!stripConversationPromptTimestamps(String(row.content ?? "")).trim()
  );
}

/** A reply that answers this /dm text: it has words, and isn't saved as the answer to another (deleted) text. */
export function answersPersonaDmText(row: { role?: unknown; content?: unknown; extra?: unknown }, textId: string) {
  return (
    isPersonaDmAnswerRow(row) &&
    [undefined, textId].includes(boundTextIdOf(parseExtra(row.extra)) as string | undefined)
  );
}

/** The text a reply answered, as it saved it: on its own row, else in its card link. Undefined when never bound. */
function boundTextIdOf(extra: Record<string, unknown>): unknown {
  return (
    extra.roleplayPersonaDmTextId ??
    (parseExtra(extra.roleplayDmReplyCard) as Record<string, unknown>).personaDmMessageId
  );
}

function audienceOf(card: ReplyAudience): ReplyAudience {
  return {
    characterId: card.characterId,
    characterName: card.characterName,
    ...(card.participantIds ? { participantIds: card.participantIds } : {}),
  };
}

/** Who answered and who may read it, as the reply's swipe saved it next to its card link. */
function savedReplyAudience(extra: unknown): ReplyAudience | null {
  const link = parseExtra(parseExtra(extra).roleplayDmReplyCard) as Record<string, unknown>;
  if (typeof link.characterName !== "string") return null;
  return {
    characterId: typeof link.characterId === "string" ? link.characterId : null,
    characterName: link.characterName,
    ...(Array.isArray(link.participantIds)
      ? { participantIds: link.participantIds.filter((id): id is string => typeof id === "string") }
      : {}),
  };
}

/**
 * Removes the "Text from" card of one reply and sets whether the text counts as answered (null leaves it), also when
 * the player had already deleted the card by hand (that alone leaves it answered). With `wholeText` it removes every
 * card of the text, also one an earlier hand-over gave to a later reply.
 */
async function removeReplyCardOf(
  chats: ChatsStore,
  args: {
    roleplayChatId: string;
    chatId: string;
    replyMessageId: string;
    textId: string;
    answered: boolean | null;
    wholeText?: boolean;
  },
): Promise<{ roleplayChatId: string } | null> {
  const story = await chats.listMessages(args.roleplayChatId);
  const cards = story.filter((row) => {
    const card = getRoleplayDmReply(parseExtra(row.extra) as Record<string, unknown>);
    return (
      card?.chatId === args.chatId &&
      (card.messageId === args.replyMessageId || (args.wholeText === true && card.personaDmMessageId === args.textId))
    );
  });
  for (const card of cards) if (typeof card.id === "string") await chats.removeMessage(card.id);
  const textCard =
    args.answered !== null
      ? story.find((row) => {
          const card = getRoleplayPersonaDm(parseExtra(row.extra) as Record<string, unknown>);
          return card?.chatId === args.chatId && card.messageId === args.textId;
        })
      : undefined;
  const flip =
    typeof textCard?.id === "string" &&
    (parseExtra(textCard.extra).roleplayPersonaDmAnswered === true) !== args.answered;
  if (flip) await chats.updateMessageExtra(textCard!.id as string, { roleplayPersonaDmAnswered: args.answered });
  return cards.length > 0 || flip ? { roleplayChatId: args.roleplayChatId } : null;
}

/**
 * A row that is half of a persona DM pair: the Roleplay's "You texted" card or the text it points at, or the "Text
 * from" card of the reply. Message Trash skips them, since a restored half would be orphaned.
 */
export function isPersonaDmPairRow(extraValue: unknown): boolean {
  const extra = parseExtra(extraValue) as Record<string, unknown>;
  return (
    getRoleplayPersonaDm(extra) !== null ||
    getRoleplayDmReply(extra) !== null ||
    parseExtra(extra.roleplayDmOrigin).fromPersona === true
  );
}

/**
 * Deleting one half of a persona DM (#10937) deletes the other: the "You texted" card in the Roleplay and the text in
 * the chat it went to. The "Text from" card of the reply (#10961) goes with either half, and with the reply itself.
 * Deleting that card leaves the reply. Character replies and "From" story cards stay. Returns the partner rows to delete, which the
 * caller removes through each chat's own delete path (Advanced Memory trims a Roleplay's summaries with it).
 */
export async function findPersonaDmPartners(
  chats: ChatsStore,
  chatId: string,
  deleted: Array<{ id: string; extra: unknown }>,
): Promise<Array<{ chatId: string; messageId: string }>> {
  const partners = new Map<string, { chatId: string; messageId: string }>();
  // A reply whose backlink was never written still has its card in this chat's story, read once after the loop.
  const unmarked = new Set<string>();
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
      // The reply card hangs off this text.
      for (const replyCard of await replyCardsIn(
        chats,
        origin.sourceChatId,
        chatId,
        (reply) => reply.personaDmMessageId === row.id,
      )) {
        partners.set(replyCard, { chatId: origin.sourceChatId, messageId: replyCard });
      }
    }
    if (receipt) {
      for (const replyCard of await replyCardsIn(
        chats,
        chatId,
        receipt.chatId,
        (reply) => reply.personaDmMessageId === receipt.messageId,
      )) {
        partners.set(replyCard, { chatId, messageId: replyCard });
      }
    }
    // A deleted reply takes its card along; the reply row names the card when the card is written.
    const replyCard = parseExtra(extra.roleplayDmReplyCard) as Record<string, unknown>;
    if (typeof replyCard.chatId === "string" && typeof replyCard.messageId === "string") {
      for (const cardId of await replyCardsIn(chats, replyCard.chatId, chatId, (reply) => reply.messageId === row.id)) {
        partners.set(cardId, { chatId: replyCard.chatId, messageId: cardId });
      }
    } else if (!receipt && origin.fromPersona !== true) {
      unmarked.add(row.id);
    }
  }
  const storyChatId = unmarked.size > 0 ? storyChatIdOf(await chats.getById(chatId)) : null;
  if (storyChatId) {
    for (const cardId of await replyCardsIn(chats, storyChatId, chatId, (reply) => unmarked.has(reply.messageId))) {
      partners.set(cardId, { chatId: storyChatId, messageId: cardId });
    }
  }
  return [...partners.values()];
}

/** Ids of the "Text from" cards in a Roleplay that came from one chat and match. */
async function replyCardsIn(
  chats: ChatsStore,
  roleplayChatId: string,
  fromChatId: string,
  matches: (reply: NonNullable<ReturnType<typeof getRoleplayDmReply>>) => boolean,
): Promise<string[]> {
  const ids: string[] = [];
  for (const message of await chats.listMessages(roleplayChatId)) {
    const reply = getRoleplayDmReply(parseExtra(message.extra) as Record<string, unknown>);
    if (reply && reply.chatId === fromChatId && matches(reply) && typeof message.id === "string") ids.push(message.id);
  }
  return ids;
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
      // Recorded once the DM is saved (recordDmActivity), so a failed DM leaves the check-in state alone.
      recordActivity: false,
    });
  };
  // The player's story line first, then the DM: the character is the last speaker, as before.
  const recordDmActivity = (chatId: string, contextMessage: unknown, dmMessage: unknown) => {
    // At the copied line's own time, which is before the DM's: recorded now, it would read as the newer turn. A player
    // message that landed meanwhile is newer still, and stays.
    const copiedAt = messageTimestampMsOf(contextMessage);
    const lastUserAt = getActivityState(chatId)?.lastUserMessageAt;
    if (contextMessage && !(copiedAt !== undefined && lastUserAt !== undefined && lastUserAt >= copiedAt)) {
      recordUserActivity(chatId, { occurredAt: copiedAt });
    }
    recordAssistantActivity(chatId, targetCharId, messageTimestampMsOf(dmMessage));
  };

  // The DM row says where it came from, so the Conversation can tell a reply thread to a Roleplay DM (#10825).
  const dmOrigin = {
    roleplayDmOrigin: { sourceChatId: args.chatId, sourceMessageId: args.messageId || null },
  };
  // Written only with a real message to point at; the Roleplay's card opens it.
  const recordDelivery = async (
    deliveredChatId: string,
    dmMessageId: unknown,
    where: { private?: boolean; groupName?: string },
  ) => {
    if (typeof dmMessageId !== "string" || !dmMessageId) return;
    await patchDmActivity(args.chats, command, (item) => ({
      ...item,
      dm: {
        chatId: deliveredChatId,
        messageId: dmMessageId,
        characterName: targetName,
        characterId: targetCharId,
        ...where,
      },
    }));
  };

  const link = await linkedConversationOf(args.chats, args.chatId);
  const linkedRow = link?.chat ?? null;
  const linkedConversationId = linkedRow?.id ?? null;
  // The Roleplay as it is now: generation read it when the turn began, and its cast or link may have changed since.
  // A failed or empty read fails the DM (the activity says so), as a failed link lookup does: the turn's copy may list
  // a character who has since been removed.
  const roleplayNow = await args.chats.getById(args.chatId);
  if (!roleplayNow) throw new PersonaDmError("the Roleplay is gone");
  // Only the linked Conversation's own characters text there; anyone else in the story texts privately, as the
  // persona's /dm does. Posting a stranger's text in the group showed it under another member's name.
  // `to="private"` skips the linked Conversation for anyone (#10937), and so does an out-of-character link (#11192).
  const inLinkedCast = !!linkedRow && parseChatCharacterIdsForDm(linkedRow.characterIds).includes(targetCharId);
  const inStoryCast = inLinkedCast || parseChatCharacterIdsForDm(roleplayNow.characterIds).includes(targetCharId);
  // A private chat is for the story's people only: a library character outside both casts fails (the activity says
  // so). `to` is new with #10937, so it refuses a stranger with or without a link; so does a linked Roleplay and a
  // stale link (the Conversation was relinked elsewhere). Only an unlinked Roleplay keeps the old open DM.
  const staleLink = !linkedRow && typeof roleplayNow.connectedChatId === "string" && !!roleplayNow.connectedChatId;
  if ((command.to === "private" || staleLink || linkedRow) && !inStoryCast) {
    throw new PersonaDmError("private DM target is not in the story or its linked chat");
  }
  if (linkedRow && linkedConversationId && link?.takesTexts && command.to !== "private" && inLinkedCast) {
    const contextMessage = await ensureSourceContextMessage(linkedConversationId, false);
    const dmMessage = await args.chats
      .createMessage({
        chatId: linkedConversationId,
        role: "assistant",
        characterId: targetCharId,
        content: messageText,
        extra: dmOrigin,
      })
      .catch(async (error: unknown) => {
        // As on the private path: the story line this attempt copied in goes with the failed DM.
        if (typeof contextMessage?.id === "string") {
          await args.chats.removeMessage(contextMessage.id).catch((cleanupErr: unknown) => {
            logger.warn(cleanupErr, "[commands] Could not remove the story line of a failed Roleplay DM");
          });
        }
        throw error;
      });
    recordDmActivity(linkedConversationId, contextMessage, dmMessage);
    if (dmMessage) {
      await args.chats.markAutonomousUnread(linkedConversationId, { characterId: targetCharId }).catch((error) => {
        logger.warn(error, "[commands] Could not mark Roleplay DM unread for chat %s", linkedConversationId);
      });
    }

    const groupName =
      parseChatCharacterIdsForDm(linkedRow.characterIds).length > 1 ? (linkedRow.name?.trim() ?? "") : "";
    await recordDelivery(linkedConversationId, dmMessage?.id, groupName ? { groupName } : {});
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
    recordDmActivity(targetChat.id, contextMessage, dmMessage);
    if (dmMessage) {
      await args.chats.markAutonomousUnread(targetChat.id, { characterId: targetCharId }).catch((error) => {
        logger.warn(error, "[commands] Could not mark Roleplay DM unread for chat %s", targetChat.id);
      });
    }
  } catch (dmWriteErr) {
    // The story line this attempt copied in goes too, so a reused thread keeps no context for a DM that never came.
    // A line written earlier (contextMessage is null then) stays.
    if (!createdNewChat && typeof contextMessage?.id === "string") {
      await args.chats.removeMessage(contextMessage.id).catch((cleanupErr: unknown) => {
        logger.warn(cleanupErr, "[commands] Could not remove the story line of a failed Roleplay DM");
      });
    }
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

  await recordDelivery(targetChat.id, dmMessage?.id, { private: true });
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
