import {
  decodeEncodedSpeakerTags,
  normalizeTextForMatch,
  parseNamePrefixFormat,
  parseSpeakerTags,
} from "@marinara-engine/shared";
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

/**
 * Whether a saved Conversation reply has a part in someone else's name. A Merged reply is saved under the chat's first
 * character with no other mark, so once the chat replies individually only this tells it from that character's own.
 * A tag with a name nobody in the chat has now (renamed, or gone) counts as someone else's.
 */
export function hasPartBySomeoneElse(
  content: string,
  characterId: string | null | undefined,
  characterIdByName: ReadonlyMap<string, string>,
): boolean {
  // Tag names count also from a tag the model left open. Without a complete tag, "Name:" lines mark the parts.
  const knownNames = new Set(characterIdByName.keys());
  const names = [...decodeEncodedSpeakerTags(content).matchAll(/<speaker="([^"]+)">/gu)].map(([, name]) =>
    name!.trim(),
  );
  if (!parseSpeakerTags(content, knownNames)) {
    for (const { speaker } of parseNamePrefixFormat(content, knownNames) ?? []) if (speaker) names.push(speaker);
  }
  return names.some((name) => name && characterIdByName.get(normalizeTextForMatch(name)) !== characterId);
}
