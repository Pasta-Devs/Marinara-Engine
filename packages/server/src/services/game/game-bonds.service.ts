// Game: how the party members and the player get on (game-bonds.ts), for the Journal. The Game Master's replies move
// bonds with [bond: ...] and are read again each time, so a swipe or a regenerated reply takes its own change back; a
// party turn's tags are kept in the game's metadata when the turn is made.
import { gameBondBook, gameBondPairs, gameBondsAfterReplies, type GameBondPair } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { isGameMasterReply } from "./game-market.service.js";
import { gamePartyNames } from "./reputation.service.js";

/** The player's character's name, when the game has a persona. */
async function gamePlayerName(db: DB, chatId: string, meta: Record<string, unknown>): Promise<string | null> {
  const setup = meta.gameSetupConfig as { personaId?: unknown } | undefined;
  if (typeof setup?.personaId !== "string" || !setup.personaId) return null;
  try {
    const persona = (await createCharactersStorage(db).getPersona(setup.personaId, chatId)) as {
      data?: { name?: unknown };
      name?: unknown;
    } | null;
    const name = persona?.data?.name ?? persona?.name;
    return typeof name === "string" && name.trim() ? name.trim() : null;
  } catch {
    return null;
  }
}

/** Every pair of the party and the player with something between them, the strongest first. */
export async function readGameBondPairs(
  db: DB,
  chatId: string,
  meta: Record<string, unknown>,
): Promise<GameBondPair[]> {
  const player = await gamePlayerName(db, chatId, meta);
  const names = [...gamePartyNames(meta), ...(player ? [player] : [])];
  if (names.length < 2) return [];
  const replies = (await createChatsStorage(db).listMessages(chatId))
    .filter(isGameMasterReply)
    .map((message) => message.content);
  return gameBondPairs(gameBondsAfterReplies(gameBondBook(meta), replies, names), names);
}
