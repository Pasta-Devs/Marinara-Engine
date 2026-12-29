// Roleplay whispers to the user's persona in a reading (#11880). Each is read where the character wrote it, by the
// message's own speaker and in a whisper. A whisper between characters is never read: the chat keeps it behind Reveal
// a secret, so a voice must not say it.
import {
  getRoleplayCommandContentOffset,
  getRoleplayWhispers,
  type RoleplayWhisperRecipient,
} from "@marinara-engine/shared";
import { parseMessageExtraRecord } from "./chat-message-extra";
import { placeRoleplaySoundCues } from "./roleplay-tts-sounds";

/** A whisper line's place: where it is in the text as read, and its place in the message's command activity. */
export type RoleplayWhisperPlace = { offset: number; index: number };
export type RoleplayPersonaWhisper = RoleplayWhisperPlace & { text: string };

/** Whether a whisper is to the user's persona, so the chat shows it at once. */
export function isRoleplayWhisperToPersona(recipient: RoleplayWhisperRecipient, personaId?: string | null): boolean {
  return recipient.kind === "persona" && recipient.id === (personaId ?? "user");
}

/** The whispers of a Roleplay reply that a reading of `text` (the message as read) includes, in order. */
export function roleplayPersonaWhispers(
  text: string,
  message: { role: string; extra?: unknown },
  personaId?: string | null,
): RoleplayPersonaWhisper[] {
  if (message.role === "user") return [];
  return getRoleplayWhispers(parseMessageExtraRecord(message.extra))
    .flatMap(({ activity, command, index, recipient }) =>
      isRoleplayWhisperToPersona(recipient, personaId)
        ? [{ offset: getRoleplayCommandContentOffset(text, activity), index, text: command.text }]
        : [],
    )
    .sort((a, b) => a.offset - b.offset || a.index - b.index);
}

/** The lines that read `text` with each whisper's own lines at its place, as a sound cue is placed (#10011). */
export function placeRoleplayWhispers<T extends { text: string; whisper?: RoleplayWhisperPlace }>(
  lines: readonly T[],
  text: string,
  whispers: readonly RoleplayPersonaWhisper[],
  read: (whisper: RoleplayPersonaWhisper) => T[],
): T[] {
  const { lines: placed, indexes } = placeRoleplaySoundCues(lines, text, whispers);
  const whispersAt = (lineIndex: number) =>
    whispers.flatMap((whisper, index) => (indexes[index] === lineIndex ? read(whisper) : []));
  return [...placed.flatMap((line, index) => [...whispersAt(index), line]), ...whispersAt(placed.length)];
}
