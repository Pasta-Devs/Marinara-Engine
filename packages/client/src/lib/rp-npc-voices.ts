import {
  trimmedStringOrNull,
  type ChatMetadata,
  type GameNpcVoice,
  type PresentCharacter,
} from "@marinara-engine/shared";
import { normalizeTTSCharacterName } from "./tts-dialogue";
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
