import type { FastifyRequest } from "fastify";
import type { DB } from "../../db/connection.js";
import { createChatsStorage, withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import { assertSoloGameSettled, type PendingGameReply, type RoomGenerationPolicy } from "./generation-policy.js";
import { record } from "./room-projection.js";
export { pendingGameReply } from "./generation-policy.js";

type Store = ReturnType<typeof createChatsStorage>;

/** Solo play also writes through Game routes that do not generate a reply. */
export async function guardSoloGameWrite(request: FastifyRequest) {
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") return;
  const chatId = record(request.params).chatId ?? record(request.body).chatId;
  if (typeof chatId !== "string") return;
  const chat = await createChatsStorage(request.server.db).getById(chatId);
  if (chat?.mode === "game") assertSoloGameSettled(record(chat.metadata));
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

export async function savedGameMessage(store: Store, chatId: string, pending: PendingGameReply) {
  const message = await store.getMessage(pending.messageId);
  // The host can edit the displayed text and the generation pipeline can
  // correct inventory results. Neither may replace the GM's pending commands.
  return message?.chatId === chatId && message.role === "assistant"
    ? { id: pending.messageId, content: pending.content }
    : null;
}
