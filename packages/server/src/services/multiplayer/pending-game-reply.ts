import type { DB } from "../../db/connection.js";
import { createChatsStorage, withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import type { RoomGenerationPolicy } from "./generation-policy.js";
import { record } from "./room-projection.js";

type Store = ReturnType<typeof createChatsStorage>;
export interface PendingGameReply {
  roomId: string;
  epoch: string;
  messageId: string;
  content: string;
  players: Array<{ id: string; name: string; isHost: boolean; classic?: unknown }>;
}

// Commit the exact reply and the players the GM saw together. A kick revokes
// access immediately but cannot redirect a welcome to the next owner of a name.
export function saveRoomGameReply<T extends { savedMsg: { id: string }; fullResponse: string }>(
  db: DB,
  policy: RoomGenerationPolicy,
  save: (chats: Store, tx: DB) => Promise<T>,
) {
  const { chatId, roomId, epoch } = policy;
  return withChatMetadataPatchQueue(chatId, () =>
    db.transaction(async (tx) => {
      const chats = createChatsStorage(tx);
      const saved = await save(chats, tx);
      const pending: PendingGameReply = {
        roomId,
        epoch,
        messageId: saved.savedMsg.id,
        content: saved.fullResponse,
        players: policy.participants.map((p) => ({
          id: p.id,
          name: p.character ?? p.persona.name,
          isHost: p.isHost,
          classic: p.persona.classic,
        })),
      };
      if (
        !(await chats.patchMetadata(
          chatId,
          { multiplayerGamePending: pending },
          {
            metadataQueueHeld: true,
            allowRoomKeys: ["multiplayerGamePending"],
          },
        ))
      )
        throw new Error("The shared Game no longer exists.");
      return saved;
    }),
  );
}

export function pendingGameReply(metadata: Record<string, unknown>) {
  const room = record(metadata.multiplayer);
  const pending = metadata.multiplayerGamePending as PendingGameReply | undefined;
  if (pending && pending.roomId === room.roomId && pending.epoch === room.epoch) return pending;
}

export async function savedGameMessage(store: Store, chatId: string, pending: PendingGameReply) {
  const message = await store.getMessage(pending.messageId);
  // The host can edit the displayed text and the generation pipeline can
  // correct inventory results. Neither may replace the GM's pending commands.
  return message?.chatId === chatId && message.role === "assistant"
    ? { id: pending.messageId, content: pending.content }
    : null;
}
