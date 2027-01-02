import {
  parseCardData,
  trimmedStringOrNull,
  type ChatMetadata,
  type GameNpcVoice,
  type PresentCharacter,
} from "@marinara-engine/shared";
import {
  findTTSCharacterIdBySpeakerName,
  isTTSSpeakerAmbiguous,
  normalizeTTSCharacterName,
  type TTSSpeakerCard,
  type TTSVoicePersona,
} from "./tts-dialogue";
import { parseChatMetadata } from "./chat-display";

type RpNpcIdentity = Pick<PresentCharacter, "characterId" | "idAliases" | "name">;

export type RpNpcVoiceEntry = NonNullable<ChatMetadata["rpNpcVoices"]>[number];

const isText = (value: unknown): value is string => trimmedStringOrNull(value) !== null;
const npcIds = (npc: RpNpcIdentity) =>
  [npc.characterId, ...(Array.isArray(npc.idAliases) ? npc.idAliases : [])].filter(isText);

export function rpVoiceLookup(metadata: unknown, present: readonly RpNpcIdentity[]) {
  const entries = readRpNpcVoices(parseChatMetadata(metadata).rpNpcVoices);
  if (!entries.length) return undefined;
  return (name: string) => resolveRpNpcVoice(entries, present, name).voice;
}

/**
 * Whether one name has stood for different NPCs in this chat, such as two guards in two towns. An older message then
 * needs its own scene to tell which of them speaks; the scene of now would give it the wrong voice.
 */
export function rpNpcNamesRepeat(metadata: unknown, present: readonly RpNpcIdentity[]): boolean {
  const entries = readRpNpcVoices(parseChatMetadata(metadata).rpNpcVoices);
  const keyOf = (npc: { name: string }) => normalizeTTSCharacterName(npc.name);
  return entries.some(
    (entry, index) =>
      entries.some((other, otherIndex) => otherIndex > index && keyOf(other) === keyOf(entry)) ||
      (entry.ids.length > 0 &&
        present.some((npc) => keyOf(npc) === keyOf(entry) && !npcIds(npc).some((id) => entry.ids.includes(id)))),
  );
}

/** Whether playback gives a name to the chat's cards or its persona. It then never looks for an NPC's voice. */
export function isCardSpeaker(
  name: string,
  cards: readonly { id: string; data?: unknown }[],
  persona?: TTSVoicePersona | null,
): boolean {
  const characters = cards.map(({ id, data }) => {
    const { name: cardName, extensions } = parseCardData(data);
    const { convoDisplayName, nameAliases } = extensions as Partial<TTSSpeakerCard>;
    return [id, { name: cardName, convoDisplayName, nameAliases }] as const;
  });
  return (
    Boolean(findTTSCharacterIdBySpeakerName(name, characters, persona)) ||
    isTTSSpeakerAmbiguous(name, characters, persona)
  );
}

/** Validate untrusted chat metadata, dropping malformed entries whole so a bound voice never becomes unbound. */
export function readRpNpcVoices(value: unknown): RpNpcVoiceEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw: unknown): RpNpcVoiceEntry[] => {
    const { ids, name, voice } = (raw ?? {}) as Record<string, unknown>;
    const { id, source } = (voice ?? {}) as Record<string, unknown>;
    if (!Array.isArray(ids) || !ids.every(isText) || !isText(name) || !isText(id) || !isText(source)) return [];
    return [{ ids: [...new Set<string>(ids)], name, voice: { id, source } }];
  });
}

/** Resolve by exact ID, then ID aliases, then an unambiguous name that no other present NPC owns. */
export function resolveRpNpcVoice(
  entries: readonly RpNpcVoiceEntry[],
  present: readonly RpNpcIdentity[],
  target: string | RpNpcIdentity,
): { ambiguous: boolean; voice: GameNpcVoice | null; update: (voice: GameNpcVoice | null) => RpNpcVoiceEntry[] } {
  const label = typeof target === "string" ? target : target.name;
  const key = normalizeTTSCharacterName(label);
  const sameName = (name: string) => Boolean(key) && normalizeTTSCharacterName(name) === key;
  const named = present.filter((other) => sameName(other.name));
  const explicit = typeof target !== "string" && isText(target.characterId) ? target : undefined;
  const npc = explicit ?? (named.length === 1 ? named[0] : undefined);
  const others = present.filter((other) => other.characterId !== npc?.characterId);
  const taken = new Set(others.flatMap((other) => npcIds(other)));
  const ids = npc ? npcIds(npc).filter((id) => id === npc.characterId || !taken.has(id)) : [];
  const free = entries.filter((entry) => !entry.ids.some((id) => taken.has(id)));

  let matches = entries.filter((entry) => npc && entry.ids.includes(npc.characterId));
  if (!matches.length) matches = free.filter((entry) => entry.ids.some((id) => ids.includes(id)));
  if (!matches.length && !others.some((other) => sameName(other.name))) {
    // An identified NPC may only claim a voice that was saved before any ID was known.
    matches = free.filter((entry) => sameName(entry.name) && (!ids.length || !entry.ids.length));
  }
  const ambiguous = (!npc && named.length > 1) || matches.length > 1;
  const match = ambiguous ? undefined : matches[0];

  return {
    ambiguous,
    voice: match?.voice ?? null,
    update: (voice) => {
      if (ambiguous || (voice && !key)) return [...entries];
      if (!voice) return entries.filter((entry) => entry !== match);
      const claimed = new Set(entries.flatMap((entry) => (entry === match ? [] : entry.ids)));
      const next: RpNpcVoiceEntry = {
        ids: [...new Set([...(match?.ids ?? []), ...ids.filter((id) => !claimed.has(id))])],
        name: npc?.name ?? match?.name ?? label.trim(),
        voice,
      };
      return match ? entries.map((entry) => (entry === match ? next : entry)) : [...entries, next];
    },
  };
}
