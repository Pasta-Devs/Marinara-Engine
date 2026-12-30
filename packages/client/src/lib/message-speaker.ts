import {
  decodeEncodedSpeakerTags,
  isNarratorMessage,
  messageSpeakerOverride,
  normalizeTextForMatch,
  parseNamePrefixFormat,
  parseSpeakerTags,
} from "@marinara-engine/shared";

/**
 * Whether the chat draws this message as the Narrator's, with the group's avatars. A Merged chat draws every reply that
 * way, also the ones saved without a mark, unless Change speaker gave one to a character. Any other chat asks the
 * message itself (#11890).
 */
export function showsAsNarrator(
  message: { role: string; characterId?: string | null; extra?: unknown },
  groupChatMode: string | undefined,
  characterCount: number,
): boolean {
  if (message.role === "user") return false;
  if (groupChatMode === "merged" && characterCount > 1) return messageSpeakerOverride(message.extra) !== "character";
  return message.role === "assistant" && isNarratorMessage(message);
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
