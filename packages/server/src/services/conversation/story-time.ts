// The Roleplay's time in its DM chats (#11157): what the tracker's clock shows, and for how long the next messages of a
// chat still go by it, which the chat's presence window shows (#11182).
import type { ConversationStoryTime } from "@marinara-engine/shared";
import { parseGameStateRow, resolveVisibleGameStateAnchor } from "../../routes/generate/generate-route-utils.js";
import { hostsLiveRoom } from "../multiplayer/generation-policy.js";
import type { createChatsStorage } from "../storage/chats.storage.js";
import type { createGameStateStorage } from "../storage/game-state.storage.js";
import { readStoryLoop, roleplayLinkIsInWorld } from "./roleplay-dm-thread.js";
import { storyLinkOf } from "./story-link.js";

/** The time and date a Roleplay's tracker shows, or null when it shows neither. */
export function storyClockNow(state: { time?: string | null; date?: string | null } | null): string | null {
  return [state?.time, state?.date].filter(Boolean).join(", ") || null;
}

type ChatsStore = ReturnType<typeof createChatsStorage>;
type ChatRow = NonNullable<Awaited<ReturnType<ChatsStore["getById"]>>>;

/** The Roleplay whose story a Conversation's texts are part of, or null. */
async function storyRoleplayOf(chat: ChatRow, chatMeta: Record<string, unknown>, chats: ChatsStore) {
  const link = hostsLiveRoom(chatMeta) ? null : storyLinkOf(chat);
  const roleplay = link && (await chats.getById(link.storyChatId));
  if (roleplay?.mode !== "roleplay") return null;
  return link!.kind === "private" || roleplayLinkIsInWorld(roleplay, chat) ? roleplay : null;
}

/** Whether the last of these messages is answered on the Roleplay's time, as the reply's prompt has it. */
export async function isAnsweredOnStoryTime(args: {
  chat: ChatRow;
  chatMeta: Record<string, unknown>;
  messages: Parameters<typeof readStoryLoop>[0]["messages"];
  chats: ChatsStore;
}): Promise<boolean> {
  const { messages, chats } = args;
  const roleplay = await storyRoleplayOf(args.chat, args.chatMeta, chats);
  if (!roleplay || !readStoryLoop({ messages, roleplayChatId: roleplay.id, roleplayMessages: [] }).open) return false;
  const roleplayMessages = await chats.listMessages(roleplay.id);
  return readStoryLoop({ messages, roleplayChatId: roleplay.id, roleplayMessages }).open;
}

/** Whether a Conversation's next message is on its Roleplay's time, for how long, and what time that is; null if not. */
export async function readConversationStoryTime(args: {
  chat: ChatRow;
  chatMeta: Record<string, unknown>;
  chats: ChatsStore;
  gameStates: ReturnType<typeof createGameStateStorage>;
}): Promise<ConversationStoryTime | null> {
  const { chat, chats } = args;
  const roleplay = await storyRoleplayOf(chat, args.chatMeta, chats);
  if (!roleplay) return null;
  const messages = await chats.listMessages(chat.id);
  // This answers a poll: the Roleplay's messages can only end the loop sooner, so read them only while there is one.
  if (readStoryLoop({ messages, roleplayChatId: roleplay.id, roleplayMessages: [] }).roundsLeft === 0) return null;
  const roleplayMessages = await chats.listMessages(roleplay.id);
  const { roundsLeft, roundsOnceHeard } = readStoryLoop({ messages, roleplayChatId: roleplay.id, roleplayMessages });
  if (roundsLeft === 0) return null;
  const state = await args.gameStates.getForGeneration(roleplay.id, {
    preferLatestVisible: true,
    visibleAnchor: resolveVisibleGameStateAnchor(roleplayMessages),
  });
  return {
    now: storyClockNow(state ? parseGameStateRow(state as Record<string, unknown>) : null),
    roundsLeft,
    roundsOnceHeard,
  };
}
