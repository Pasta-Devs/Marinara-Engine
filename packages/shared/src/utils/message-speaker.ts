/** Who a transcript or prompt says wrote a Narrator message. */
export const NARRATOR_SPEAKER_NAME = "Narrator";

type SpeakerMessage = { role?: unknown; characterId?: unknown; extra?: unknown };

function speakerExtra(extra: unknown): Record<string, unknown> {
  if (typeof extra !== "string") return extra && typeof extra === "object" ? (extra as Record<string, unknown>) : {};
  // Most saved messages hold neither key, so a long chat is not parsed again for its speakers.
  if (!extra.includes("mergedRosterCharacterIds") && !extra.includes("speakerOverride")) return {};
  try {
    const parsed: unknown = JSON.parse(extra);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The speaker chosen by hand with Change speaker, or null when the message keeps the one it was written with. */
export function messageSpeakerOverride(extra: unknown): "character" | "narrator" | null {
  const { speakerOverride } = speakerExtra(extra);
  return speakerOverride === "character" || speakerOverride === "narrator" ? speakerOverride : null;
}

/**
 * Whether the Narrator said this message, whatever the chat's group mode is now (#11890): a `narrator` row, such as
 * a scene's description, or a reply written in Merged mode. A Merged reply is saved under the chat's first character, so its `characterId` does not
 * name its speaker; the roster it was written with (`mergedRosterCharacterIds`) marks it. `extra` is the shown swipe's,
 * as an object or as saved JSON.
 *
 * ponytail: a Merged reply saved before #8762 has no roster and looks like its first character's own reply. Change
 * speaker corrects one by hand; there is nothing saved to tell them apart by.
 */
export function isNarratorMessage(message: SpeakerMessage): boolean {
  if (message.role === "narrator") return true;
  if (message.role !== "assistant") return false;
  const extra = speakerExtra(message.extra);
  if (extra.speakerOverride === "narrator") return true;
  if (extra.speakerOverride === "character") return false;
  return Array.isArray(extra.mergedRosterCharacterIds) && extra.mergedRosterCharacterIds.length > 0;
}

/** The character who said this message, or null when the Narrator or nobody in particular did. */
export function messageSpeakerId(message: SpeakerMessage): string | null {
  const { characterId } = message;
  return typeof characterId === "string" && characterId && !isNarratorMessage(message) ? characterId : null;
}
