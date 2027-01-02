// Game: how the party members and the player get on (game-bonds.ts), for the Journal. Bonds are read again from the
// chat each time, in turn order: a Game Master's reply moves them with [bond: ...], and a party turn keeps the [bond:]
// tags it told in its message's extra (its shown text has them taken out). So a swipe, a regenerated reply or a
// deleted turn takes its own change back. A new session starts from the last session's bonds with its turns folded in.
import {
  gameBondBook,
  gameBondPairs,
  gameBondsAfterReplies,
  type GameBondBook,
  type GameBondPair,
  type GameNpc,
  type GameSetupConfig,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { isGameMasterReply } from "./game-market.service.js";
import { buildPartyNpcId, getStoredPartyCharacterIds } from "./game-party-roster.js";
import { isPartyNpcId } from "../generation/game-party-utils.js";

/** The party turn message's extra that keeps the [bond:] tags its turn told. */
export const GAME_BOND_TAGS_EXTRA = "gameBondTags";

/** What each turn told about bonds, oldest first: a Game Master's reply, or the tags a party turn kept. */
export function gameBondTellings(
  messages: ReadonlyArray<{ role: string; content: unknown; extra?: unknown }>,
): string[] {
  const tellings: string[] = [];
  for (const message of messages) {
    if (isGameMasterReply(message)) {
      tellings.push(message.content);
    } else if (message.role === "assistant") {
      const tags = parseJsonRecord(message.extra)[GAME_BOND_TAGS_EXTRA];
      if (typeof tags === "string" && tags) tellings.push(tags);
    }
  }
  return tellings;
}

/** The player's character's name: the chat's player as generation reads it (the chat row, so a persona switch
 *  counts), or none when no player is chosen. */
async function gamePlayerName(db: DB, chatId: string): Promise<string | null> {
  try {
    const chat = await createChatsStorage(db).getById(chatId);
    if (!chat) return null;
    const identity = await resolveChatUserIdentity(createCharactersStorage(db), {
      id: chatId,
      personaId: chat.personaId,
      personaCharacterId: chat.personaCharacterId,
      mode: chat.mode,
    });
    const name = identity?.name?.trim();
    return name ? name : null;
  } catch {
    return null;
  }
}

/** The tellings a Game Master's prompt reads: a reply being regenerated is left out (its telling is the one being
 *  replaced), a reply being continued is read and nothing after it. */
export function gameBondTellingsFor(
  messages: ReadonlyArray<{ id?: string; role: string; content: unknown; extra?: unknown }>,
  boundary: { replacingMessageId?: string | null; continuingMessageId?: string | null } = {},
): string[] {
  const replaced = boundary.replacingMessageId
    ? messages.findIndex((message) => message.id === boundary.replacingMessageId)
    : -1;
  const continued = boundary.continuingMessageId
    ? messages.findIndex((message) => message.id === boundary.continuingMessageId)
    : -1;
  const end = replaced >= 0 ? replaced : continued >= 0 ? continued + 1 : messages.length;
  return gameBondTellings(messages.slice(0, end));
}

/** The party as the game has it now: library characters by their card's name, companions by their tracked name.
 *  A library companion added in a game without a ruleset has no game card, so the roster is read, not the cards. */
async function gamePartyRosterNames(db: DB, chatId: string, meta: Record<string, unknown>): Promise<string[]> {
  let chatCharacterIds: string[] = [];
  try {
    const chat = await createChatsStorage(db).getById(chatId);
    const raw = chat?.characterIds;
    const parsed = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
    if (Array.isArray(parsed)) chatCharacterIds = parsed.filter((id): id is string => typeof id === "string");
  } catch {
    chatCharacterIds = [];
  }
  const setup = (meta.gameSetupConfig ?? {}) as GameSetupConfig;
  const npcs = Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [];
  const chars = createCharactersStorage(db);
  const names: string[] = [];
  for (const id of getStoredPartyCharacterIds(meta, setup, chatCharacterIds)) {
    if (isPartyNpcId(id)) {
      const npc = npcs.find((candidate) => candidate?.name && buildPartyNpcId(candidate.name) === id);
      if (npc?.name) names.push(npc.name);
      continue;
    }
    try {
      const row = await chars.getById(id, chatId);
      const data = (typeof row?.data === "string" ? JSON.parse(row.data) : row?.data) as { name?: unknown } | undefined;
      if (typeof data?.name === "string" && data.name.trim()) names.push(data.name.trim());
    } catch {
      /* a character that cannot be read has no bonds shown */
    }
  }
  return [...new Set(names)];
}

/** Who can have a bond: the party, and the player's character when the game has one. */
export async function gameBondNames(db: DB, chatId: string, meta: Record<string, unknown>): Promise<string[]> {
  const player = await gamePlayerName(db, chatId);
  return [...(await gamePartyRosterNames(db, chatId, meta)), ...(player ? [player] : [])];
}

/** The bonds a new session starts from: the last session's, with what its turns told folded in (the new session's
 *  chat does not hold those turns). */
export async function carriedGameBonds(
  db: DB,
  chatId: string,
  meta: Record<string, unknown>,
  messages: ReadonlyArray<{ role: string; content: unknown; extra?: unknown }>,
): Promise<GameBondBook> {
  return gameBondsAfterReplies(gameBondBook(meta), gameBondTellings(messages), await gameBondNames(db, chatId, meta));
}

/** Every pair of the party and the player with something between them, the strongest first. */
export async function readGameBondPairs(
  db: DB,
  chatId: string,
  meta: Record<string, unknown>,
): Promise<GameBondPair[]> {
  const names = await gameBondNames(db, chatId, meta);
  if (names.length < 2) return [];
  const tellings = gameBondTellings(await createChatsStorage(db).listMessages(chatId));
  return gameBondPairs(gameBondsAfterReplies(gameBondBook(meta), tellings, names), names);
}
