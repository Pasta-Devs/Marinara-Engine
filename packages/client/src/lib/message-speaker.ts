import { isMergedNarratorReply } from "../components/chat/merged-avatar-roster";
import { parseMessageExtraRecord } from "./chat-message-extra";

/** Whether the chat draws this message as the Narrator's, with the group's avatars (see `isMergedNarratorReply`). */
export function showsAsNarrator(
  message: { role: string; characterId?: string | null; extra?: unknown },
  groupChatMode: string | undefined,
  characterCount: number,
): boolean {
  return isMergedNarratorReply({
    groupChatMode,
    isUser: message.role !== "assistant",
    isGroupGreeting: false,
    characterId: message.characterId,
    extra: parseMessageExtraRecord(message.extra),
    memberCount: characterCount,
  });
}
