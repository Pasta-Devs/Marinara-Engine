// The table store at work, for scripts/regressions/server/web-core-device-files.regression.ts (#11270). The regression
// runs these on Node with a real folder and, bundled through the phone build's switch, on the phone's files, and
// compares what each wrote and read. Every row carries its own times, and each step ends in a flush, so both sides
// write the same files in the same order; only the manifest's savedAt holds the clock.
import { createFileNativeDB, type FileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import { chats, memoryChunks, messages } from "../../../packages/server/src/db/schema/index.js";

type Row = Record<string, unknown>;

export const CHAT_IDS = ["c1", "c2", "c3", "c4", "chat with spaces/and a slash"];
const at = (minute: number) => `2026-12-21T10:${String(minute).padStart(2, "0")}:00.000Z`;
const chatRow = (id: string, index: number) => ({
  id,
  name: `Chat ${id}`,
  mode: "conversation" as const,
  createdAt: at(index),
  updatedAt: at(index),
});
const messageRow = (chatId: string, index: number, content: string) => ({
  id: `${chatId}-m${index}`,
  chatId,
  role: index % 2 === 0 ? ("assistant" as const) : ("user" as const),
  content,
  createdAt: at(index),
});

export const openStore = (): Promise<FileNativeDB> => createFileNativeDB();

/** Several chats with messages, then edits and deletes, each step flushed; the store is closed at the end. */
export async function writeChats(): Promise<void> {
  const db = await openStore();
  for (const [index, id] of CHAT_IDS.entries()) {
    await db.insert(chats).values(chatRow(id, index));
    for (let message = 1; message <= 4; message += 1) {
      await db.insert(messages).values(messageRow(id, message, `${id} says ${message} ünïcode 🔑`));
    }
  }
  await db.insert(memoryChunks).values({
    id: "chunk-c1",
    chatId: "c1",
    content: "a memory",
    messageCount: 2,
    firstMessageAt: at(1),
    lastMessageAt: at(2),
    createdAt: at(3),
  });
  await db._fileStore.flush();
  await db.update(messages).set({ content: "edited" }).where(eq(messages.id, "c1-m2"));
  await db
    .update(chats)
    .set({ name: "Renamed", updatedAt: at(30) })
    .where(eq(chats.id, "c2"));
  await db._fileStore.flush();
  await db.delete(messages).where(eq(messages.id, "c1-m3"));
  await db.delete(chats).where(eq(chats.id, "c3"));
  await db._fileStore.flush();
  await db.insert(messages).values(messageRow("c4", 9, "a later message"));
  await db._fileStore.flush();
  await db._fileStore.close();
}

const byId = (a: Row, b: Row) => String(a.id).localeCompare(String(b.id));

/** One chat's messages, which loads the chat when it is not in memory. */
export async function chatMessages(db: FileNativeDB, chatId: string): Promise<Row[]> {
  return ((await db.select().from(messages).where(eq(messages.chatId, chatId))) as Row[]).sort(byId);
}

/** Every chat and every chat's messages and memory chunks, as a reopened store reads them; closes the store. */
export async function readAll(): Promise<{ chats: Row[]; messages: Row[]; memoryChunks: Row[] }> {
  const db = await openStore();
  const chatRows = ((await db.select().from(chats)) as Row[]).sort(byId);
  const messageRows: Row[] = [];
  const chunkRows: Row[] = [];
  for (const chat of chatRows) {
    messageRows.push(...(await chatMessages(db, String(chat.id))));
    chunkRows.push(
      ...((await db
        .select()
        .from(memoryChunks)
        .where(eq(memoryChunks.chatId, String(chat.id)))) as Row[]),
    );
  }
  await db._fileStore.close();
  return { chats: chatRows, messages: messageRows, memoryChunks: chunkRows.sort(byId) };
}

/** Adds a message to `chatId` with this build's own table, which a store from the other build would not know. */
export async function addMessage(db: FileNativeDB, id: string, chatId: string, content: string): Promise<void> {
  await db.insert(messages).values({ ...messageRow(chatId, 20, content), id });
}

/** Adds a message to `chatId`, flushes, and leaves the store open for the caller to drop. */
export async function addMessageAndFlush(db: FileNativeDB, chatId: string, content: string): Promise<void> {
  await addMessage(db, `${chatId}-m20`, chatId, content);
  await db._fileStore.flush();
}
