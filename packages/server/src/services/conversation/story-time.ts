// The Roleplay's time in its DM chats (#11157): what the tracker's clock shows, and for how long the next messages of a
// chat still go by it, which the chat's presence window shows (#11182).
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

export type ConversationStoryTime = {
  now: string | null;
  /** How many more rounds go by this time, with the one still being answered. */
  roundsLeft: number;
  /** How many are left from when the Roleplay hears what came of the texts; null once it has. */
  roundsOnceHeard: number | null;
};

/** Whether a Conversation's next message is on its Roleplay's time, for how long, and what time that is; null if not. */
export async function readConversationStoryTime(args: {
  chat: NonNullable<Awaited<ReturnType<ReturnType<typeof createChatsStorage>["getById"]>>>;
  chatMeta: Record<string, unknown>;
  chats: ReturnType<typeof createChatsStorage>;
  gameStates: ReturnType<typeof createGameStateStorage>;
}): Promise<ConversationStoryTime | null> {
  const { chat, chatMeta, chats } = args;
  const link = hostsLiveRoom(chatMeta) ? null : storyLinkOf(chat);
  if (!link) return null;
  const roleplay = await chats.getById(link.storyChatId);
  if (roleplay?.mode !== "roleplay") return null;
  if (link.kind === "linked" && !roleplayLinkIsInWorld(roleplay, chat)) return null;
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
