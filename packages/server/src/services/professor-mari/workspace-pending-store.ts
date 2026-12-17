// Professor Mari: messages queued while she works
// One JSON file per chat under DATA_DIR/storage/mari-pending. Attachments can be 20 MB each, so this stays out
// of chat metadata (every chat load would pay for it) and out of a table. Her file tools and shell cannot reach
// the folder: workspacePathAccessPolicy calls it forbidden. Nothing here is a "held" flag; a pending message
// with no run going is held by definition, so a restart leaves them waiting and nothing auto-sends.
// platform/mari-pending-files.ts reads and writes the files.
import type { MariPendingMessage, MariPendingMessageSummary } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import {
  pendingFilePath,
  pendingFileSignature,
  readPendingFile,
  removePendingFile,
  writePendingFile,
} from "../../platform/mari-pending-files.js";
import {
  canSteer,
  isPendingMessage,
  MAX_PENDING_MESSAGES_PER_CHAT,
  MariPendingStoreError,
  summarizePending,
} from "./workspace-pending-queue.js";

export { getMariPendingDir } from "../../platform/mari-pending-files.js";
export {
  drainPendingMessages,
  isSafePendingChatId,
  MAX_PENDING_MESSAGES_PER_CHAT,
  MariPendingStoreError,
  type MariPromptOutcome,
} from "./workspace-pending-queue.js";

// Writes for one chat run one at a time, so two quick adds never read the same list and drop one.
const chains = new Map<string, Promise<unknown>>();

function serialized<T>(chatId: string, task: () => Promise<T>): Promise<T> {
  const run = (chains.get(chatId) ?? Promise.resolve()).then(task, task);
  const tail = run.catch(() => undefined);
  chains.set(chatId, tail);
  void tail.then(() => {
    if (chains.get(chatId) === tail) chains.delete(chatId);
  });
  return run;
}

async function readList(path: string): Promise<MariPendingMessage[]> {
  // An unreadable file throws rather than read as empty: the next write would replace messages that are only briefly
  // unreadable.
  const raw = await readPendingFile(path);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPendingMessage) : [];
  } catch (err) {
    logger.warn(err, "[professor-mari] The queued messages at %s are unreadable; treating them as empty", path);
    return [];
  }
}

async function writeList(path: string, list: MariPendingMessage[]) {
  if (list.length === 0) {
    await removePendingFile(path);
    return;
  }
  await writePendingFile(path, JSON.stringify(list));
}

export async function listPending(chatId: string): Promise<MariPendingMessage[]> {
  const path = pendingFilePath(chatId);
  return serialized(chatId, () => readList(path));
}

export async function addPending(
  chatId: string,
  input: Pick<MariPendingMessage, "text"> &
    Partial<Pick<MariPendingMessage, "attachments" | "references" | "context" | "steer" | "mariPresetId">>,
): Promise<MariPendingMessage> {
  const path = pendingFilePath(chatId);
  return serialized(chatId, async () => {
    const list = await readList(path);
    if (list.length >= MAX_PENDING_MESSAGES_PER_CHAT) {
      throw new MariPendingStoreError(
        "limit",
        `You can queue up to ${MAX_PENDING_MESSAGES_PER_CHAT} messages for Professor Mari. Send or remove one first.`,
      );
    }
    const message: MariPendingMessage = {
      id: crypto.randomUUID(),
      text: input.text,
      createdAt: new Date().toISOString(),
      attachments: input.attachments ?? [],
      references: input.references ?? [],
      ...(input.context ? { context: input.context } : {}),
      ...(input.mariPresetId ? { mariPresetId: input.mariPresetId } : {}),
      ...(input.steer && canSteer(input) ? { steer: true } : {}),
    };
    await writeList(path, [...list, message]);
    return message;
  });
}

/** Whether a Send now message is waiting for her next step. Asked every step, so it reads the file only once it changes. */
type SteerFilter = (row: Pick<MariPendingMessage, "mariPresetId" | "context">) => boolean;

export async function hasPendingSteers(chatId: string, eligible?: SteerFilter): Promise<boolean> {
  return (await listPendingSummaries(chatId)).some(
    (message) => message.steer && !message.held && (!eligible || eligible(message)),
  );
}

/** Takes every Send now message that is not held, oldest first: they reach her together at one step. */
export async function takePendingSteers(chatId: string, eligible?: SteerFilter): Promise<MariPendingMessage[]> {
  const path = pendingFilePath(chatId);
  return serialized(chatId, async () => {
    const list = await readList(path);
    const steers = list.filter((message) => message.steer && !message.held && (!eligible || eligible(message)));
    if (steers.length === 0) return [];
    await writeList(
      path,
      list.filter((message) => !steers.includes(message)),
    );
    return steers;
  });
}

/** Send now on a waiting row. False when it is gone, held, or carries more than words; nothing changes then. */
export async function promotePendingToSteer(chatId: string, id: string): Promise<boolean> {
  const path = pendingFilePath(chatId);
  return serialized(chatId, async () => {
    const list = await readList(path);
    const found = list.find((message) => message.id === id);
    if (!found || found.held || !canSteer(found)) return false;
    await writeList(
      path,
      list.map((message) => (message === found ? { ...message, steer: true } : message)),
    );
    return true;
  });
}

/** Removes one message by id; null when it is already gone. */
export async function removePending(chatId: string, id: string): Promise<MariPendingMessage | null> {
  return takePending(chatId, id);
}

/** Takes the oldest message that is not held out of the queue, or null when there is none. */
export async function takeNextPending(chatId: string): Promise<MariPendingMessage | null> {
  const path = pendingFilePath(chatId);
  return serialized(chatId, async () => {
    const list = await readList(path);
    const next = list.find((message) => !message.held);
    if (!next) return null;
    await writeList(
      path,
      list.filter((message) => message !== next),
    );
    return next;
  });
}

/**
 * A new send begins: what still waits was held back by something earlier, and stays until its own Send. `exceptIds`
 * is what the client queued after you pressed Send. Everything else is held, even a row the client never saw: the
 * safe side, since a held message only needs a click.
 */
export async function holdPending(chatId: string, exceptIds: readonly string[] = []): Promise<void> {
  const path = pendingFilePath(chatId);
  const covers = (message: MariPendingMessage) => !exceptIds.includes(message.id);
  return serialized(chatId, async () => {
    const list = await readList(path);
    if (!list.some((message) => !message.held && covers(message))) return;
    await writeList(
      path,
      list.map((message) => (covers(message) ? { ...message, held: true } : message)),
    );
  });
}

/** Takes one message by id, whatever its place in the queue; null when it is gone. */
export async function takePending(chatId: string, id: string): Promise<MariPendingMessage | null> {
  const path = pendingFilePath(chatId);
  return serialized(chatId, async () => {
    const list = await readList(path);
    const found = list.find((message) => message.id === id) ?? null;
    if (!found) return null;
    await writeList(
      path,
      list.filter((message) => message.id !== id),
    );
    return found;
  });
}

/** Puts a taken message back in its typed place: the drain lost the race for the slot and must not lose it. */
export async function restorePending(chatId: string, message: MariPendingMessage): Promise<void> {
  const path = pendingFilePath(chatId);
  return serialized(chatId, async () => {
    const list = await readList(path);
    const later = list.findIndex((other) => other.createdAt > message.createdAt);
    const at = later === -1 ? list.length : later;
    await writeList(path, [...list.slice(0, at), message, ...list.slice(at)]);
  });
}

/** Empties the queue and hands everything back, attachments included (Stop returns it to the composer). */
export async function clearPending(chatId: string): Promise<MariPendingMessage[]> {
  const path = pendingFilePath(chatId);
  return serialized(chatId, async () => {
    const list = await readList(path);
    await writeList(path, []);
    return list;
  });
}

// /status polls this. A queue with big attachments is not parsed again until its file changes.
const summaryCache = new Map<string, { mtimeMs: number; size: number; summaries: MariPendingMessageSummary[] }>();

/** The list as summaries for /status. An absent file costs one stat; an unchanged one costs a stat too. */
export async function listPendingSummaries(chatId: string): Promise<MariPendingMessageSummary[]> {
  const path = pendingFilePath(chatId);
  let stats;
  try {
    stats = await pendingFileSignature(path);
  } catch {
    summaryCache.delete(chatId);
    return [];
  }
  const cached = summaryCache.get(chatId);
  if (cached && cached.mtimeMs === stats.mtimeMs && cached.size === stats.size) return cached.summaries;
  const summaries = (await listPending(chatId)).map(summarizePending);
  summaryCache.set(chatId, { mtimeMs: stats.mtimeMs, size: stats.size, summaries });
  return summaries;
}

/** Deletes a chat's file. Best effort for the caller: a chat delete never fails on this. */
export async function deletePendingForChat(chatId: string): Promise<void> {
  const path = pendingFilePath(chatId);
  return serialized(chatId, () => removePendingFile(path));
}
