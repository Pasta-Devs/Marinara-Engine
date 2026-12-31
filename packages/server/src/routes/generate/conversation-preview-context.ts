import {
  collectDeferredRelocationConditionOperands,
  normalizeGroupChatMode,
  type WrapFormat,
} from "@marinara-engine/shared";

import { resolveStoryClockSource } from "../../services/conversation/story-clock.js";
import { storyLinkOf } from "../../services/conversation/story-link.js";
import { characterNameLookup, describeRoleplayDmThread } from "../../services/conversation/roleplay-dm-thread.js";
import { resolveConversationTimeZone, toZonedWallClockDate } from "../../services/conversation/timezone.js";
import {
  buildStoryCommandsPreview,
  isConversationCommandEnabled,
} from "../../services/generation/conversation-command-runtime.js";
import {
  relocationKeyForOperand,
  replaceConversationContextMacro,
  resolveConversationContextMacroSlots,
} from "../../services/generation/conversation-context-macros.js";
import type { GenerationPromptMessage } from "../../services/generation/prompt-message-scope.js";
import { hostsLiveRoom } from "../../services/multiplayer/generation-policy.js";
import type { createAgentsStorage } from "../../services/storage/agents.storage.js";
import type { createCharactersStorage } from "../../services/storage/characters.storage.js";
import type { createChatsStorage } from "../../services/storage/chats.storage.js";
import type { createGameStateStorage } from "../../services/storage/game-state.storage.js";
import { buildConversationCurrentContextBlock } from "./conversation-context-block.js";
import { resolveConversationConnectedChatContext } from "./conversation-connected-context.js";
import { resolveConversationPromptCharacters } from "./conversation-presence-runtime.js";

type ChatsStorage = ReturnType<typeof createChatsStorage>;
type PreviewChat = NonNullable<Awaited<ReturnType<ChatsStorage["getById"]>>>;

/**
 * What Peek Prompt and the dry run show of a Conversation's surroundings, read as the live route reads them: the story
 * it belongs to with the text it answers (#10961), the story commands, and the context block with the time (#11182).
 * A hosted room's replies get no story, so its preview shows none.
 */
export async function resolveConversationPreviewContext(args: {
  chat: PreviewChat;
  chatMeta: Record<string, unknown>;
  characterIds: string[];
  /** The character this preview is for, in an Individual group. */
  primaryCharacterId?: string | null;
  /** The whole chat, with a message the preview adds: it decides whether the chat is on the story's time. */
  messages: Awaited<ReturnType<ChatsStorage["listMessages"]>>;
  /** The history the prompt sends. */
  promptHistory: Array<{ role: string }>;
  personaName: string;
  userMessage?: string | null;
  chats: ChatsStorage;
  chars: ReturnType<typeof createCharactersStorage>;
  gameStateStore: ReturnType<typeof createGameStateStorage>;
  agentsStore: ReturnType<typeof createAgentsStorage>;
  impersonate?: boolean;
  /** The user's status and activity a send carries, when the preview has them. */
  userStatus?: string | null;
  userActivity?: string | null;
  wrapFormat: WrapFormat;
  /** Tokens for the linked chat's messages, as the reply gives them. */
  messageBudget?: number;
}): Promise<{
  connectedChatBlock: string | null;
  storyCommands: string | null;
  contextBlock: string;
  /** Where [influence] and [note] go, for a preview that builds the whole commands list as a send does. */
  commandStory: Awaited<ReturnType<typeof resolveConversationConnectedChatContext>>["commandStory"];
  roleplayDmThread: Awaited<ReturnType<typeof describeRoleplayDmThread>>;
}> {
  const { chat, chatMeta, chats, chars, personaName, wrapFormat } = args;
  const inRoom = hostsLiveRoom(chatMeta);
  const storyLink = inRoom ? null : storyLinkOf({ ...chat, mode: "conversation", metadata: chatMeta });
  const roleplayDmThread = inRoom
    ? null
    : await describeRoleplayDmThread({
        conversation: chat,
        messages: args.messages,
        getChat: (id) => chats.getById(id),
        characterName: characterNameLookup(chars),
      });
  const { connectedChatBlock, commandStory, storyTime, connectedChatBlocksByCharacterId } =
    await resolveConversationConnectedChatContext({
      chatId: chat.id,
      characterIds: args.characterIds,
      repliesIndividually: normalizeGroupChatMode(chatMeta.groupChatMode) === "individual",
      connectedChatId: storyLink?.storyChatId ?? null,
      storyKind: storyLink?.kind,
      messages: args.messages,
      roleplayDmThread,
      sceneEnabled: chatMeta.characterCommands !== false && isConversationCommandEnabled(chatMeta, "scene"),
      chatMeta,
      personaName,
      chats,
      chars,
      gameStateStore: args.gameStateStore,
      agentsStore: args.agentsStore,
      impersonate: args.impersonate,
      wrapFormat,
      messageBudget: args.messageBudget,
    });

  const nowInstant = new Date();
  const promptTimeZone = resolveConversationTimeZone(chatMeta);
  const contextBlock = buildConversationCurrentContextBlock({
    nowInstant,
    promptTimeZone,
    convoCharInfo: await resolveConversationPromptCharacters({
      characterIds: args.characterIds,
      chars,
      ...(await chats.resolveConversationPresenceState(chat.id)),
      actualNow: nowInstant,
      promptNow: toZonedWallClockDate(nowInstant, promptTimeZone),
    }),
    finalMessages: args.promptHistory,
    personaName,
    // A preview has no live presence of the user, so it shows them online, as a reply does by default.
    userMessage: args.userMessage,
    userStatus: args.userStatus ?? null,
    userActivity: args.userActivity ?? null,
    followsStoryTime: !inRoom && (await resolveStoryClockSource(chat, chatMeta, chats)) !== null,
    storyTime,
    primaryCharacterId: args.primaryCharacterId,
    wrapFormat,
  });

  return {
    connectedChatBlock:
      (args.primaryCharacterId && connectedChatBlocksByCharacterId.get(args.primaryCharacterId)) || connectedChatBlock,
    storyCommands: buildStoryCommandsPreview({
      story: commandStory,
      answersRoleplayText: !!roleplayDmThread,
      chatMeta,
      personaName,
      wrapFormat,
    }),
    contextBlock,
    commandStory,
    roleplayDmThread,
  };
}

/** A `{{#if context}}` block waits for the context block, as in the live route. */
export const isContextConditionOperand = (operand: string) => relocationKeyForOperand(operand) === "context";

/**
 * Puts the context block where the Conversation prompt asks for it with `{{context}}`, and says whether it did: if not,
 * it goes last. A `{{#if context}}` block counts as placed; its own decode fills it.
 */
export function placeConversationPreviewContext(
  messages: GenerationPromptMessage[],
  args: { template: string; rendered: string; contextBlock: string },
): boolean {
  replaceConversationContextMacro(messages, "context", args.contextBlock);
  return (
    resolveConversationContextMacroSlots(args.template).context ||
    collectDeferredRelocationConditionOperands(args.rendered).some(isContextConditionOperand)
  );
}
