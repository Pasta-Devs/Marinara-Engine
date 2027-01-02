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
/** The message extra that keeps where the party stood on the map, and the game week, when a Game Master reply was
 *  told: the next turn reads an arrival and a new week against it. */
export const GAME_TURN_EXTRA = "gameTurnTold";
/** The minutes a reply's turn put on the clock, so a time-of-day label read from that reply does not count them again. */
export const GAME_TURN_MINUTES_EXTRA = "gameTurnMinutes";

/** What each Game Master reply told, oldest first. A reply being regenerated is left out (its telling is the one
 *  being replaced); a reply being continued is read and nothing after it. */
export function gameMemoryTellings(
  messages: ReadonlyArray<{
    id?: string;
    role: string;
    content: unknown;
    extra?: unknown;
    activeSwipeIndex?: number | null;
  }>,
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
    const { id, extra, activeSwipeIndex } = message;
    if (!isGameMasterReply(message) || !/\[remember:/iu.test(message.content)) return;
    const day = parseJsonRecord(extra)[GAME_DAY_EXTRA];
    tellings.push({
      id: id ?? `m${index}`,
      swipe: typeof activeSwipeIndex === "number" ? activeSwipeIndex : 0,
      content: message.content,
      ...(typeof day === "number" && Number.isFinite(day) ? { day } : {}),
    });
  });
  return tellings;
}

/** What the last Game Master reply before this turn kept in its extra. Replies without that extra (a fight summary,
 *  a reply saved before it existed) are skipped. A reply being regenerated, and everything after it, is left out, so
 *  a regeneration reads the turn before it again; a reply being continued is read, since it told this turn already. */
export function lastGameMasterReplyExtra(
  messages: ReadonlyArray<{ id?: string; role: string; content: unknown; extra?: unknown }>,
  boundary: { replacingMessageId?: string | null; continuingMessageId?: string | null } = {},
): Record<string, unknown> | null {
  const replaced = boundary.replacingMessageId
    ? messages.findIndex((message) => message.id === boundary.replacingMessageId)
    : -1;
  const continued = boundary.continuingMessageId
    ? messages.findIndex((message) => message.id === boundary.continuingMessageId)
    : -1;
  const end = replaced >= 0 ? replaced : continued >= 0 ? continued + 1 : messages.length;
  for (let index = end - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    const { extra } = message;
    if (!isGameMasterReply(message)) continue;
    const told = parseJsonRecord(extra);
    if (told[GAME_TURN_EXTRA] !== undefined) return told;
  }
  return null;
}

/** Everyone's memories as the game has them now: the ones carried from earlier sessions, this session's replies and
 *  the player's edits. */
export function readGameMemories(
  meta: Record<string, unknown>,
  messages: Parameters<typeof gameMemoryTellings>[0],
  boundary: { replacingMessageId?: string | null; continuingMessageId?: string | null } = {},
): GameMemoryBook {
  return gameMemoriesAfterReplies(gameMemoryBook(meta), gameMemoryTellings(messages, boundary), gameMemoryEdits(meta));
}
