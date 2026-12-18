import {
  gameInventoryBagKey,
  isJsonRecord,
  multiplayerGameSheetSchema,
  type MultiplayerGameSheet,
  type MultiplayerStoredRoom,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { sha256Base64Url } from "../../utils/sha256.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { record } from "./room-projection.js";
import { MultiplayerError } from "./room-store.js";

/** A sheet and its bag must agree on one seated player and one bound card. */
export function roomGameCard(room: MultiplayerStoredRoom, metadata: Record<string, unknown>, participantId: string) {
  const owners = room.participants.filter((player) => player.id === participantId);
  const participant = owners[0];
  if (owners.length !== 1 || !participant || participant.joinsNextRound) return;
  const key = gameInventoryBagKey(participant.persona.name);
  const sameName = (name: unknown) => typeof name === "string" && gameInventoryBagKey(name) === key;
  const cards = Array.isArray(metadata.gameCharacterCards) ? metadata.gameCharacterCards.filter(isJsonRecord) : [];
  const matches = cards.filter((card) => card.multiplayerParticipantId === participantId || sameName(card.name));
  const card = matches[0];
  if (
    !key ||
    !card ||
    matches.length !== 1 ||
    card.multiplayerParticipantId !== participantId ||
    !sameName(card.name) ||
    room.participants.some((player) => player.id !== participantId && sameName(player.persona.name)) ||
    room.characters.some((character) => sameName(character.name))
  )
    return;
  return { participant, card };
}

/** A matching name alone grants no access. The host edits cards on the existing Game screen. */
export function projectRoomGameSheet(
  metadata: Record<string, unknown>,
  participantId: string,
): { version: string; sheet: MultiplayerGameSheet } | undefined {
  const room = record(metadata.multiplayer) as unknown as MultiplayerStoredRoom;
  if (room.version !== 1 || room.role !== "host" || room.status !== "active") return;
  const owner = roomGameCard(room, metadata, participantId);
  if (owner?.participant.isHost !== false) return;
  // Older cards may lack these fields. A malformed or oversized field must never be
  // replaced with a truncated version simply because the guest edited another field.
  const { shortDescription = "", class: className = "", abilities = [], strengths = [], weaknesses = [] } = owner.card;
  const parsed = multiplayerGameSheetSchema.safeParse({
    shortDescription,
    class: className,
    abilities,
    strengths,
    weaknesses,
  });
  if (!parsed.success) return;
  const sheet = parsed.data;
  return { version: sha256Base64Url(JSON.stringify(sheet)), sheet };
}

/** Called under the room store's metadata queue and transaction, together with the action receipt. */
export async function editRoomGameSheet(
  db: DB,
  chatId: string,
  participantId: string,
  version: string,
  sheet: MultiplayerGameSheet,
): Promise<void> {
  const chats = createChatsStorage(db);
  const chat = await chats.getById(chatId);
  if (chat?.mode !== "game") throw new MultiplayerError("restricted-command");
  const metadata = record(chat.metadata);
  const current = projectRoomGameSheet(metadata, participantId);
  const cards = metadata.gameCharacterCards;
  if (!current || !Array.isArray(cards)) throw new MultiplayerError("restricted-command");
  if (version !== current.version) throw new MultiplayerError("stale-action");
  const parsed = multiplayerGameSheetSchema.safeParse(sheet);
  if (!parsed.success) throw new MultiplayerError("invalid-message");
  const fields = parsed.data;
  fields.shortDescription = fields.shortDescription.trim();
  fields.class = fields.class.trim();
  const gameCharacterCards = cards.map((card) =>
    isJsonRecord(card) && card.multiplayerParticipantId === participantId ? { ...card, ...fields } : card,
  );
  await chats.patchMetadata(chatId, { gameCharacterCards }, { metadataQueueHeld: true });
}
