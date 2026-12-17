import { messages, messageSwipes, gameStateSnapshots } from "../../db/schema/index.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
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
  if (chat) assertSoloGameSettled(record(chat.metadata));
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
      // The chat shard (bag and journal) goes to disk first. Give it enough information
      // to finish the write if the process dies before the other shards reach disk.
      const message = await chats.getMessage(pending.messageId);
      if (message?.chatId !== chatId || message.role !== "assistant") throw new Error("Missing shared Game reply.");
      const swipe = (await chats.getSwipes(message.id)).find((row) => row.index === message.activeSwipeIndex);
      if (!swipe) throw new Error("Missing shared Game swipe.");
      const state = await createGameStateStorage(tx).getByChatAndMessage(chatId, message.id, swipe.index);
      const setPending = async (value: PendingGameReply) => {
        if (
          !(await chats.patchMetadata(
            chatId,
            { multiplayerGamePending: value },
            {
              metadataQueueHeld: true,
              allowRoomKeys: ["multiplayerGamePending"],
            },
          ))
        )
          throw new Error("The shared Game no longer exists.");
      };
      await setPending({ ...pending, writing: { message, swipe, state } });
      await tx._fileStore.flush();
      await setPending(pending);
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

/** Called inside the stop transaction on restart. Never replace a later edit or replay inventory. */
export async function finishRoomReplyWrite(tx: DB, chatId: string, pending: PendingGameReply) {
  if (!pending.writing) return;
  const { message, swipe, state } = pending.writing;
  if (
    message.chatId !== chatId ||
    message.role !== "assistant" ||
    message.id !== pending.messageId ||
    swipe.messageId !== message.id ||
    swipe.index !== message.activeSwipeIndex ||
    (state && (state.chatId !== chatId || state.messageId !== message.id || state.swipeIndex !== swipe.index))
  ) {
    throw new Error("Inconsistent shared Game recovery record.");
  }
  const store = createChatsStorage(tx);
  const existing = await store.getMessage(message.id);
  if (!existing) await tx.insert(messages).values(message);
  else if (existing.chatId !== chatId || existing.role !== "assistant")
    throw new Error("Conflicting shared Game reply.");
  if (!(await store.getSwipes(message.id)).some((row) => row.index === swipe.index))
    await tx.insert(messageSwipes).values(swipe);
  if (state && !(await createGameStateStorage(tx).getByChatAndMessage(chatId, message.id, swipe.index)))
    await tx.insert(gameStateSnapshots).values(state);
  // A second interruption must also leave a recoverable record until the shards are complete.
  await tx._fileStore.flush();
}
