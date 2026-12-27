// Game: the Classic picks on the party's library cards
//
// A character card's Game Mode section holds the starting tree and the stats they are strong and weak
// in (extensions.classic); a persona keeps the same in personaStats.classic. A new Classic progression
// reads them by name, so a game card written before the picks still gets them.
import {
  createMarinaraJoinerProgression,
  gameCardTemperament,
  type gameRouteMarinaraJoinBodySchema,
  marinaraTemperamentForSister,
  normalizeCharacterLookupName,
  partyTemperamentFallback,
  readMarinaraCardProgression,
  readMarinaraStatAmounts,
  type MarinaraPartyTemperament,
  readMarinaraCardClassic,
  type MarinaraCardClassic,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { readPersonaFields } from "@marinara-engine/shared";

/** A persona card row read as its fields (null when missing). */
const personaFieldsOrNull = <T extends Parameters<typeof readPersonaFields>[0]>(row: T | null) =>
  row ? readPersonaFields(row) : null;

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/** The party's Classic card picks by lookup name: the chat's characters and its persona. */
export async function marinaraCardClassicByName(
  db: DB,
  chat: { id?: string; characterIds?: unknown; personaId?: string | null; metadata?: unknown } | null | undefined,
  extraPersonaId?: string | null,
): Promise<Map<string, MarinaraCardClassic>> {
  const out = new Map<string, MarinaraCardClassic>();
  if (!chat) return out;
  // A room guest's picks come with the persona they brought (a guest builds their
  // character as any player would), kept under the game card bound to them.
  const meta = parseJson(chat.metadata) as Record<string, unknown> | undefined;
  const room = meta?.multiplayer as { participants?: unknown } | undefined;
  const cards = Array.isArray(meta?.gameCharacterCards) ? (meta.gameCharacterCards as Record<string, unknown>[]) : [];
  for (const participant of Array.isArray(room?.participants) ? room.participants : []) {
    const seat = participant as { id?: unknown; persona?: { name?: unknown; classic?: unknown } };
    const classic = readMarinaraCardClassic(seat.persona?.classic);
    if (!classic || typeof seat.id !== "string") continue;
    const bound = cards.find((card) => card.multiplayerParticipantId === seat.id);
    const name = typeof bound?.name === "string" ? bound.name : seat.persona?.name;
    if (typeof name === "string" && name.trim()) out.set(normalizeCharacterLookupName(name), classic);
  }
  const storage = createCharactersStorage(db);
  const ids = parseJson(chat.characterIds);
  const characterIds = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  for (const row of await storage.getByIds(characterIds)) {
    const data = parseJson(row.data) as { name?: unknown; extensions?: { classic?: unknown } } | undefined;
    const classic = readMarinaraCardClassic(data?.extensions?.classic);
    if (classic && typeof data?.name === "string") out.set(normalizeCharacterLookupName(data.name), classic);
  }
  const personaId = chat.personaId || extraPersonaId;
  if (personaId) {
    const persona = await storage.getPersona(personaId, chat.id).then(personaFieldsOrNull);
    const stats = parseJson(persona?.personaStats) as { classic?: unknown } | undefined;
    const classic = readMarinaraCardClassic(stats?.classic);
    if (classic && persona?.name) out.set(normalizeCharacterLookupName(persona.name), classic);
  }
  return out;
}

/** The party's library Descriptions by lookup name (characters and persona), for reading temperaments. */
export async function partyLibraryDescriptions(
  db: DB,
  chat: { id?: string; characterIds?: unknown; personaId?: string | null } | null | undefined,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!chat) return out;
  const storage = createCharactersStorage(db);
  const ids = parseJson(chat.characterIds);
  const characterIds = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  for (const row of await storage.getByIds(characterIds)) {
    const data = parseJson(row.data) as { name?: unknown; description?: unknown; personality?: unknown } | undefined;
    if (typeof data?.name !== "string") continue;
    const text = [data.description, data.personality].filter((one) => typeof one === "string" && one.trim()).join("\n");
    if (text) out.set(normalizeCharacterLookupName(data.name), text);
  }
  if (chat.personaId) {
    const persona = await storage.getPersona(chat.personaId, chat.id).then(personaFieldsOrNull);
    const text = [persona?.description, (persona as { personality?: unknown } | undefined)?.personality]
      .filter((one): one is string => typeof one === "string" && Boolean(one.trim()))
      .join("\n");
    if (persona?.name && text) out.set(normalizeCharacterLookupName(persona.name), text);
  }
  return out;
}

/** The same build for a guest whether the host has the Game screen open or stays in the room. */
export function marinaraJoinPatch(
  current: Record<string, unknown>,
  input: ReturnType<typeof gameRouteMarinaraJoinBodySchema.parse>,
  classic?: MarinaraCardClassic,
  participantId?: string,
) {
  const setup = current.gameSetupConfig as { marinaraClasses?: unknown } | null;
  if (setup?.marinaraClasses !== true || current.gameRuleset != null)
    return { refusal: "This game doesn't use MRPG classes." };
  const cards = Array.isArray(current.gameCharacterCards)
    ? (current.gameCharacterCards as Array<Record<string, unknown>>)
    : [];
  const key = normalizeCharacterLookupName(input.name);
  const matches = cards.filter(
    (card) => typeof card.name === "string" && normalizeCharacterLookupName(card.name) === key,
  );
  const card = matches[0];
  if (!card || (participantId && (matches.length !== 1 || card.multiplayerParticipantId !== participantId)))
    return { refusal: "No party member has that name." };
  if (readMarinaraCardProgression(card.marinara)) return { refusal: "This party member already has an MRPG level." };
  const name = String(card.name);
  const growths = readMarinaraStatAmounts(input.growths);
  const stats = readMarinaraStatAmounts(input.stats);
  const had = (gameCardTemperament(card)?.initial ??
    partyTemperamentFallback(input.chatId, name)) as MarinaraPartyTemperament;
  const temperament = marinaraTemperamentForSister(input.sister, had) ?? had;
  // A new game starts everyone at level 1. The GM's level counts once the party is under way.
  const underWay = cards.some((one) => {
    const progression = readMarinaraCardProgression(one.marinara);
    return !!progression && (progression.level > 1 || progression.xp > 0);
  });
  const progression = createMarinaraJoinerProgression({
    gameId: input.chatId,
    card: card as unknown as Parameters<typeof createMarinaraJoinerProgression>[0]["card"],
    temperament,
    ...(classic ? { classic } : {}),
    terms: {
      ...(input.level && underWay ? { level: input.level } : {}),
      ...(growths ? { growths } : {}),
      ...(stats ? { stats } : {}),
    },
  });
  const updated = {
    ...card,
    marinara: progression,
    ...(temperament !== had || !gameCardTemperament(card) ? { temperament, temperamentInitial: temperament } : {}),
  };
  return {
    joined: { name, level: progression.level },
    patch: { gameCharacterCards: cards.map((one) => (one === card ? updated : one)) },
  };
}
