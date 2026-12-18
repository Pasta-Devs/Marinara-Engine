import { messages, messageSwipes, gameStateSnapshots, gameDicePools } from "../../db/schema/index.js";
import {
  createGameDicePoolsStorage,
  gameDicePoolRowId,
  type GameDicePoolRow,
} from "../storage/game-dice-pools.storage.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import type { FastifyRequest } from "fastify";
import type { DB } from "../../db/connection.js";
import { createChatsStorage, withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import {
  assertSoloGameSettled,
  type PendingGameReply,
  type PendingGameFinish,
  type RoomGenerationPolicy,
  type RoomMessageRows,
} from "./generation-policy.js";
import { record } from "./room-projection.js";
export { pendingGameReply, pendingGameWrite } from "./generation-policy.js";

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
export function saveRoomGameReply<T extends { savedMsg: { id: string }; fullResponse: string; dice?: GameDicePoolRow }>(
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
      await setPending({ ...pending, writing: { message, swipe, state, dice: saved.dice } });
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

async function restoreMessage(tx: DB, chatId: string, role: "user" | "assistant", { message, swipe }: RoomMessageRows) {
  if (
    message.chatId !== chatId ||
    message.role !== role ||
    swipe.messageId !== message.id ||
    swipe.index !== message.activeSwipeIndex
  )
    throw new Error("Inconsistent shared Game message.");
  const store = createChatsStorage(tx);
  const existing = await store.getMessage(message.id);
  if (!existing) await tx.insert(messages).values(message);
  else if (existing.chatId !== chatId || existing.role !== role) throw new Error("Conflicting shared Game message.");
  if (!(await store.getSwipes(message.id)).some((row) => row.index === swipe.index))
    await tx.insert(messageSwipes).values(swipe);
}

/** Called inside the stop transaction on restart. Never replace a later edit or replay inventory. */
export async function finishRoomReplyWrite(tx: DB, chatId: string, pending: PendingGameReply) {
  if (!pending.writing) return;
  const { message, swipe, state, dice } = pending.writing;
  if (
    message.id !== pending.messageId ||
    (state && (state.chatId !== chatId || state.messageId !== message.id || state.swipeIndex !== swipe.index)) ||
    (dice &&
      (dice.chatId !== chatId ||
        dice.messageId !== message.id ||
        dice.swipeIndex !== swipe.index ||
        dice.id !== gameDicePoolRowId(chatId, message.id, swipe.index)))
  ) {
    throw new Error("Inconsistent shared Game recovery record.");
  }
  await restoreMessage(tx, chatId, "assistant", pending.writing);
  if (state && !(await createGameStateStorage(tx).getByChatAndMessage(chatId, message.id, swipe.index)))
    await tx.insert(gameStateSnapshots).values(state);
  if (dice && !(await createGameDicePoolsStorage(tx).getForTurn(chatId, message.id, swipe.index)))
    await tx.insert(gameDicePools).values(dice);
  // A second interruption must also leave a recoverable record until the shards are complete.
  await tx._fileStore.flush();
}

export async function flushRoomGameFinish(tx: DB, chatId: string) {
  await tx._fileStore.flush();
  await createChatsStorage(tx).patchMetadata(
    chatId,
    { multiplayerGamePending: null },
    {
      metadataQueueHeld: true,
      allowRoomKeys: ["multiplayerGamePending"],
    },
  );
}

/** Repeated interruptions must leave the same row IDs and weather roll on disk. */
export async function recoverRoomGameFinish(tx: DB, chatId: string, { finishing }: PendingGameFinish) {
  if ("weather" in finishing) {
    const { snapshotId, messageId, weather, temperature } = finishing.weather;
    const states = createGameStateStorage(tx);
    const snapshot = await states.getById(snapshotId, chatId);
    if (!snapshot || snapshot.chatId !== chatId || snapshot.messageId !== messageId)
      throw new Error("Missing shared Game weather snapshot.");
    await states._applyUpdate(snapshot, { weather, temperature });
  } else {
    for (const move of finishing.archive) await restoreMessage(tx, chatId, "user", move);
  }
  await flushRoomGameFinish(tx, chatId);
}
