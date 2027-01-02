// Game: what each person remembers (game-memories.ts). Memories are read again from the Game Master's replies each
// time, in turn order, with the game day each reply was told on; the player's Journal edits are laid over them.
import {
  gameMemoriesAfterReplies,
  gameMemoryBook,
  gameMemoryEdits,
  type GameMemoryBook,
  type GameMemoryTelling,
} from "@marinara-engine/shared";
import { parseJsonRecord } from "../../utils/large-json.js";
import { isGameMasterReply } from "./game-market.service.js";

/** The message extra that keeps the game day a Game Master reply was told on. */
export const GAME_DAY_EXTRA = "gameDay";

/** What each Game Master reply told, oldest first. A reply being regenerated is left out (its telling is the one
 *  being replaced); a reply being continued is read and nothing after it. */
export function gameMemoryTellings(
  messages: ReadonlyArray<{ id?: string; role: string; content: unknown; extra?: unknown }>,
  boundary: { replacingMessageId?: string | null; continuingMessageId?: string | null } = {},
): GameMemoryTelling[] {
  const replaced = boundary.replacingMessageId
    ? messages.findIndex((message) => message.id === boundary.replacingMessageId)
    : -1;
  const continued = boundary.continuingMessageId
    ? messages.findIndex((message) => message.id === boundary.continuingMessageId)
    : -1;
  const end = replaced >= 0 ? replaced : continued >= 0 ? continued + 1 : messages.length;
  const tellings: GameMemoryTelling[] = [];
  messages.slice(0, end).forEach((message, index) => {
    const { id, extra } = message;
    if (!isGameMasterReply(message) || !/\[remember:/iu.test(message.content)) return;
    const day = parseJsonRecord(extra)[GAME_DAY_EXTRA];
    tellings.push({
      id: id ?? `m${index}`,
      content: message.content,
      ...(typeof day === "number" && Number.isFinite(day) ? { day } : {}),
    });
  });
  return tellings;
}

/** Everyone's memories as the game has them now: the ones carried from earlier sessions, this session's replies and
 *  the player's edits. */
export function readGameMemories(
  meta: Record<string, unknown>,
  messages: ReadonlyArray<{ id?: string; role: string; content: unknown; extra?: unknown }>,
  boundary: { replacingMessageId?: string | null; continuingMessageId?: string | null } = {},
): GameMemoryBook {
  return gameMemoriesAfterReplies(gameMemoryBook(meta), gameMemoryTellings(messages, boundary), gameMemoryEdits(meta));
}
