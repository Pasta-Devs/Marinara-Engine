import { isNarratorMessage, messageSpeakerOverride } from "@marinara-engine/shared";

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
