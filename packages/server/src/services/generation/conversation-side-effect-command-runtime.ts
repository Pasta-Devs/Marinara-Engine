import { currentRoomGeneration } from "../multiplayer/generation-policy.js";
import { storyLinkOf } from "../conversation/story-link.js";
import { getConversationSentInfluences, normalizeGroupChatMode, normalizeTextForMatch } from "@marinara-engine/shared";

import { logger } from "../../lib/logger.js";
import { withCharacterUpdateQueue } from "../storage/characters.storage.js";
import { stripConversationPromptTimestamps } from "../conversation/transcript-sanitize.js";
import {
  type CharacterCommand,
  type InfluenceCommand,
  type MemoryCommand,
  type NoteCommand,
} from "../conversation/character-commands.js";

type CharactersStore = {
  getById(id: string): Promise<{ data: unknown } | null>;
  list(): Promise<Array<{ id: string; data: unknown }>>;
  /** The chat's own cards from either library (#10015). Optional for test stores. */
  getByIds?(ids: string[]): Promise<Array<{ id: string; data: unknown }>>;
  update(id: string, data: Record<string, unknown>): Promise<unknown>;
};

type ChatsStore = {
  getById(id: string): Promise<{
    connectedChatId?: unknown;
    characterIds?: unknown;
    name?: unknown;
    mode?: unknown;
    metadata?: unknown;
  } | null>;
  /** Puts the influence's card in the Roleplay story. Optional for test stores. */
  createMessage?(input: {
    chatId: string;
    role: "system";
    characterId: null;
    content: string;
    extra: Record<string, unknown>;
  }): Promise<unknown>;
  /** Records on the sending message what it passed on, for its card. Optional for test stores. */
  updateMessageExtra?(
    id: string,
    update: (existing: Record<string, unknown>) => Record<string, unknown> | null,
  ): Promise<unknown>;
  createInfluence(
    sourceChatId: string,
    targetChatId: string,
    content: string,
    anchorMessageId?: string,
  ): Promise<unknown>;
  createNote(sourceChatId: string, targetChatId: string, content: string, anchorMessageId?: string): Promise<unknown>;
  patchMetadata?(
    chatId: string,
    updater: (metadata: Record<string, unknown>) => Record<string, unknown>,
    opts?: { allowRoomKeys?: readonly ["multiplayerCharacterMemories"] },
  ): Promise<unknown>;
};

function parseIdList(value: unknown): string[] {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string" && id.length > 0) : [];
}

type CharacterMemory = {
  from: string;
  fromCharId: string;
  summary: string;
  createdAt: string;
};

export async function handleConversationSideEffectCommand(args: {
  command: CharacterCommand;
  characterId: string | null;
  chatId: string;
  messageId?: string | null;
  chars: CharactersStore;
  chats: ChatsStore;
}): Promise<boolean> {
  const room = currentRoomGeneration();
  if (room?.signal?.aborted) return false;
  if (
    room &&
    (args.chatId !== room.chatId ||
      !args.characterId ||
      !room.characterIds.includes(args.characterId) ||
      args.command.type !== "memory")
  )
    return false;
  if (args.command.type === "memory") {
    await handleMemoryCommand(args.command as MemoryCommand, args);
    return true;
  }
  if (args.command.type === "influence") {
    await handleInfluenceCommand(args.command as InfluenceCommand, args);
    return true;
  }
  if (args.command.type === "note") {
    await handleNoteCommand(args.command as NoteCommand, args);
    return true;
  }
  return false;
}

async function handleMemoryCommand(
  command: MemoryCommand,
  args: Parameters<typeof handleConversationSideEffectCommand>[0],
): Promise<void> {
  const targetName = normalizeTextForMatch(command.target);

  const srcCharRow = args.characterId ? await args.chars.getById(args.characterId) : null;
  const srcCharData = parseRecord(srcCharRow?.data);
  const srcCharName = typeof srcCharData?.name === "string" && srcCharData.name.trim() ? srcCharData.name : "Unknown";

  const room = currentRoomGeneration();
  if (room) {
    if (!args.chats.patchMetadata || command.summary.length > 4_000) return;
    const matches = (
      await Promise.all(
        room.characterIds.map(async (id) => {
          const row = await args.chars.getById(id);
          const data = parseRecord(row?.data);
          return data && typeof data.name === "string" && normalizeTextForMatch(data.name) === targetName ? id : null;
        }),
      )
    ).filter((id): id is string => id !== null);
    if (matches.length !== 1) return;
    const targetId = matches[0]!;
    await args.chats.patchMetadata(
      args.chatId,
      (metadata) => {
        const active = parseRecord(metadata.multiplayer);
        if (active?.status !== "active" || active.epoch !== room.epoch) return {};
        const allMemories = parseRecord(metadata.multiplayerCharacterMemories) ?? {};
        const previous = Array.isArray(allMemories[targetId]) ? (allMemories[targetId] as unknown[]) : [];
        const memories = [
          ...previous.slice(-11),
          {
            from: srcCharName,
            fromCharId: args.characterId,
            summary: command.summary,
            createdAt: new Date().toISOString(),
          },
        ];
        return { multiplayerCharacterMemories: { ...allMemories, [targetId]: memories } };
      },
      { allowRoomKeys: ["multiplayerCharacterMemories"] },
    );
    return;
  }

  // The library plus this chat's cast, so a cast card moved to Personas can still receive the memory.
  let allCharsList = await args.chars.list();
  if (args.chars.getByIds) {
    const listed = new Set(allCharsList.map((character) => character.id));
    const castIds = parseIdList((await args.chats.getById(args.chatId))?.characterIds);
    const unlisted = castIds.filter((id) => !listed.has(id));
    if (unlisted.length > 0) allCharsList.push(...(await args.chars.getByIds(unlisted)));
    // The chat's own cast first, so a same-name card elsewhere in the library never takes its memory.
    const cast = new Set(castIds);
    allCharsList = [
      ...allCharsList.filter((character) => cast.has(character.id)),
      ...allCharsList.filter((character) => !cast.has(character.id)),
    ];
  }
  const targetChar = allCharsList.find((character) => {
    const data = parseRecord(character.data);
    return typeof data?.name === "string" && normalizeTextForMatch(data.name) === targetName;
  });

  if (!targetChar) {
    logger.warn('[commands] Memory target character "%s" not found', command.target);
    return;
  }

  const targetData = parseRecord(targetChar.data) ?? {};
  // Re-read and write on the card's update queue: the list above can be stale, and a card save that lands
  // between this read and the write would otherwise be overwritten.
  await withCharacterUpdateQueue(targetChar.id, async () => {
    const latest = await args.chars.getById(targetChar.id);
    if (!latest) return;
    const latestData = parseRecord(latest.data) ?? {};
    const extensions = { ...(parseRecord(latestData.extensions) ?? {}) };
    const memories = Array.isArray(extensions.characterMemories)
      ? ([...extensions.characterMemories] as CharacterMemory[])
      : [];

    memories.push({
      from: srcCharName,
      fromCharId: args.characterId ?? "",
      summary: command.summary,
      createdAt: new Date().toISOString(),
    });

    extensions.characterMemories = memories;
    await args.chars.update(targetChar.id, { extensions });
  });

  const targetDisplayName =
    typeof targetData.name === "string" && targetData.name.trim() ? targetData.name : targetChar.id;
  logger.info(
    '[commands] Memory created: "%s" -> "%s" (summaryLength=%d)',
    srcCharName,
    targetDisplayName,
    command.summary.length,
  );
}

/**
 * Where a Conversation's `<influence>` and `<note>` go (#10961): its linked chat, or for a private "DM with X" chat the
 * Roleplay that opened it. Null when it has neither, or when a private chat's Roleplay is gone.
 */
async function storyTargetOf(
  args: Parameters<typeof handleConversationSideEffectCommand>[0],
): Promise<{ chat: Awaited<ReturnType<ChatsStore["getById"]>>; targetId: string } | null> {
  const freshChat = await args.chats.getById(args.chatId);
  const link = storyLinkOf(freshChat ? { ...freshChat, mode: "conversation" } : null);
  if (!link) return null;
  if (link.kind === "private") {
    const roleplay = await args.chats.getById(link.storyChatId);
    if (roleplay?.mode !== "roleplay") return null;
  }
  return { chat: freshChat, targetId: link.storyChatId };
}

async function handleInfluenceCommand(
  command: InfluenceCommand,
  args: Parameters<typeof handleConversationSideEffectCommand>[0],
): Promise<void> {
  const story = await storyTargetOf(args);
  if (!story) {
    logger.warn("[commands] Influence command used but no connected chat");
    return;
  }
  const { chat: freshChat, targetId: connectedId } = story;

  const influenceContent = stripConversationPromptTimestamps(command.content);
  if (!influenceContent) return;

  const influenceId = await args.chats.createInfluence(
    args.chatId,
    connectedId,
    influenceContent,
    args.messageId ?? undefined,
  );
  const target = typeof influenceId === "string" ? await args.chats.getById(connectedId) : null;
  if (typeof influenceId === "string" && target?.mode === "roleplay" && args.chats.createMessage) {
    // Its card stands in the story from now on, under the reply it follows (#10825). The model gets the influence
    // from the reply that uses it, so the row stays out of the prompt.
    try {
      // A Merged group chat's texts are the whole chat's: its card names the chat, not the one who replied (#10961).
      const merged =
        parseIdList(freshChat?.characterIds).length > 1 &&
        normalizeGroupChatMode(parseRecord(freshChat?.metadata)?.groupChatMode) !== "individual";
      const sender = args.characterId && !merged ? await args.chars.getById(args.characterId) : null;
      const senderName = sender ? parseRecord(sender.data)?.name : null;
      await args.chats.createMessage({
        chatId: connectedId,
        role: "system",
        characterId: null,
        content: influenceContent,
        extra: {
          hiddenFromAI: true,
          roleplayStoryInfluence: {
            influenceId,
            sourceChatId: args.chatId,
            sourceChatName: typeof freshChat?.name === "string" && freshChat.name.trim() ? freshChat.name : null,
            sourceMessageId: args.messageId ?? null,
            characterId: args.characterId ?? null,
            characterName: typeof senderName === "string" && senderName.trim() ? senderName : null,
            // Who may read the card in other chats: this chat's cast now, not whoever joins it later.
            participantIds: parseIdList(freshChat?.characterIds),
          },
        },
      });
    } catch (error) {
      // The influence is queued either way; only its card in the story is missing.
      logger.warn(
        { err: error, chatId: connectedId },
        "[commands] Could not add the influence card to the roleplay story",
      );
    }
  }
  if (args.messageId && typeof influenceId === "string" && args.chats.updateMessageExtra) {
    const sent = {
      influenceId,
      targetChatId: connectedId,
      targetChatName: typeof target?.name === "string" && target.name.trim() ? target.name : null,
      content: influenceContent,
    };
    // The message shows a "Passed to" card. A reply that only passed something on stops being hidden for it; its
    // command text stays out of view (#10825).
    await args.chats.updateMessageExtra(args.messageId, (existing) => ({
      sentInfluences: [...getConversationSentInfluences(existing), sent],
      ...(existing.commandOnly === true && existing.hiddenFromUser === true ? { hiddenFromUser: false } : {}),
    }));
  }
  logger.info(
    "[commands] OOC influence queued for connected chat %s (contentLength=%d)",
    connectedId,
    influenceContent.length,
  );
}

async function handleNoteCommand(
  command: NoteCommand,
  args: Parameters<typeof handleConversationSideEffectCommand>[0],
): Promise<void> {
  const story = await storyTargetOf(args);
  if (!story) {
    logger.warn("[commands] Note command used but no connected chat");
    return;
  }
  const connectedId = story.targetId;

  const noteContent = stripConversationPromptTimestamps(command.content);
  if (!noteContent) return;

  await args.chats.createNote(args.chatId, connectedId, noteContent, args.messageId ?? undefined);
  logger.info(
    "[commands] Conversation note saved for connected chat %s (contentLength=%d)",
    connectedId,
    noteContent.length,
  );
}

function parseRecord(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}
