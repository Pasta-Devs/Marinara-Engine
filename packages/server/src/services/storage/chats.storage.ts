import { isDeepStrictEqual } from "../../platform/deep-equal.js";
import {
  assertRoomRepliesRemovable,
  currentRoomGeneration,
  resolveRoomGenerationPolicy,
} from "../multiplayer/generation-policy.js";
import { hasChatMetadataSecretMask, sealChatMetadataSecrets } from "../../utils/stored-secrets.js";
import { isRecord, parseJsonRecord } from "../../utils/large-json.js";
import {
  eq,
  ne,
  desc,
  and,
  gt,
  gte,
  lt,
  lte,
  or,
  inArray,
  isNull,
  isNotNull,
  jsonFlagsNotTrue,
  like,
  stringIsNonBlank,
} from "../../db/file-query.js";
import type { DB } from "../../db/connection.js";
import { compareValues } from "../../db/file-table-rows.js";
import {
  chats,
  messages,
  messageTrash,
  messageSwipes,
  gameStateSnapshots,
  spatialContextSnapshots,
  gameCheckpoints,
  gameEngineState,
  chatImages,
  gameSceneVideos,
  gameDicePools,
  gameWorldSnapshots,
  gameTurnStoryboardKeyframes,
  gameTurnStoryboards,
  oocInfluences,
  conversationNotes,
  agentRuns,
  agentMemory,
  memoryChunks,
  chatSummaryEntries,
  conversationCallSessions,
  conversationCallMessages,
  lorebookEntries,
  promptPresets,
} from "../../db/schema/index.js";
import { newId, now } from "../../utils/id-generator.js";
import { parseSourceMessageRefs } from "./lorebook-provenance.js";
import { removeSwipeKeyedRows } from "./swipe-state.js";
import { bumpChatMessageCount, refreshChatMessageCounts } from "./chat-message-counts.js";
import { openMediaStore } from "../../platform/media-store.js";
import { removeChatGameSceneVideos } from "../../platform/game-scene-video-files.js";
import {
  getRoleplayCommandActivity,
  reanchorRoleplayCommandActivity,
  settleRoleplayMasks,
  TRANSLATOR_DEFAULTS_SETTINGS_KEY,
  normalizeTranslatorSettings,
  getChatWindowDefaultSettingsKey,
  parseChatWindowDefault,
  readGameInventoryTurn,
  gameMemoryEditsAfterSwipeRemoval,
  PROFESSOR_MARI_ID,
  type CreateChatInput,
  type Chat,
  type CreateMessageInput,
  type MariPresetId,
  type RoleplayCommandActivity,
  resolveScopedRegexMode,
} from "@marinara-engine/shared";
import { prepareRoleplayInterruption } from "../generation/roleplay-interrupt.js";
import { prepareUserRoleplayCommands } from "../generation/roleplay-commands.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import { createCharactersStorage } from "./characters.storage.js";
import {
  ensureTimestampAfter,
  latestTrustedTimestamp,
  normalizeTimestampOverrides,
  type TimestampOverrides,
} from "../import/import-timestamps.js";
import { type CharacterSchedules, type WeekSchedule } from "../conversation/schedule.service.js";
import type { ConversationStatusOverride, SourceMessageRef } from "@marinara-engine/shared";
import {
  MESSAGE_MARK_EXTRA_KEYS,
  MESSAGE_TRASH_RETENTION_DAYS,
  lorebookTimingChangeIds,
  pickLorebookTimingChanges,
  readLorebookRuntimeState,
  redoChatVariableChanges,
  redoLorebookTimingChanges,
  undoChatVariableChanges,
  undoLorebookTimingChanges,
} from "@marinara-engine/shared";
import { resolveConversationTimeZone } from "../conversation/timezone.js";
import { parseConversationStatusOverrides } from "../generation/conversation-context-utils.js";
import { logger } from "../../lib/logger.js";
import { logRateLimited } from "../../lib/log-rate-limit.js";
import { isLorebookScanCompactionEnabled } from "../../config/runtime-config.js";
import {
  compactLorebookScanInExtra,
  lorebookScanHasContent,
  serializedExtraMayHoldFullLorebookScan,
} from "../lorebook/lorebook-scan-compaction.js";
import { galleryFileHasReferences, unlinkGalleryFileIfUnreferenced } from "../image/gallery-file-lifecycle.js";

import { createAppSettingsStorage } from "./app-settings.storage.js";

const gallery = openMediaStore("gallery");

/** Deletes the chat's gallery folder. One that cannot be seen is skipped, as the existence check before it did. */
async function removeChatGalleryFolder(chatId: string): Promise<void> {
  if (gallery.existsSync(chatId)) await gallery.remove(chatId);
}

export type MetadataPatch = Record<string, unknown>;
export type MetadataUpdater = (current: MetadataPatch) => MetadataPatch | Promise<MetadataPatch>;

// ── Summary entries (#10629) ─────────────────────────────────────────────────
// A chat's summary entries live in `chat_summary_entries`, one row per entry, not in the stored metadata: on a long
// chat they were most of the chat row, which every metadata save rewrote and every boot parsed. The metadata writes
// below never store the key. A write that carries it replaces the chat's rows; a write without it leaves them alone.

const SUMMARY_ENTRIES_KEY = "summaryEntries";

/** Told the chat id after a write changed its summary entries (#10957: vectorize on save). Must not throw or wait. */
const summaryEntriesListeners = new Set<(chatId: string) => void>();
export function onSummaryEntriesChanged(listener: (chatId: string) => void): () => void {
  summaryEntriesListeners.add(listener);
  return () => summaryEntriesListeners.delete(listener);
}
/** Call once the transaction that changed a chat's summary entries has committed. */
export function notifySummaryEntriesChanged(chatId: string): void {
  for (const listener of summaryEntriesListeners) listener(chatId);
}

/**
 * Remove `summaryEntries` from a metadata object (mutates it). Returns the entries it carried, `null` to clear them,
 * or `undefined` when it carried no key (or `undefined`), which leaves the stored rows alone.
 */
export function takeSummaryEntries(metadata: MetadataPatch): unknown[] | null | undefined {
  if (!Object.hasOwn(metadata, SUMMARY_ENTRIES_KEY)) return undefined;
  const value = metadata[SUMMARY_ENTRIES_KEY];
  delete metadata[SUMMARY_ENTRIES_KEY];
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value : null;
}

function summaryEntryId(entry: unknown): string | null {
  return isRecord(entry) && typeof entry.id === "string" && entry.id ? entry.id : null;
}

/**
 * Combine stored rows with entries still found in a chat row's metadata: a chat the startup move missed, or one an
 * older build wrote to after a downgrade. The metadata copy is the newer one for ids in both; the rest follow in order.
 * An entry without an id that is already stored is not added twice, so a move cut short can run again.
 */
export function mergeSummaryEntryLists(stored: readonly unknown[], fromMetadata: readonly unknown[]): unknown[] {
  const newer = new Map<string, unknown>();
  for (const entry of fromMetadata) {
    const id = summaryEntryId(entry);
    if (id) newer.set(id, entry);
  }
  const replaced = new Set<string>();
  const merged = stored.map((entry) => {
    const id = summaryEntryId(entry);
    if (!id || !newer.has(id)) return entry;
    replaced.add(id);
    return newer.get(id);
  });
  const storedWithoutId = new Set(
    stored.filter((entry) => !summaryEntryId(entry)).map((entry) => JSON.stringify(entry)),
  );
  for (const entry of fromMetadata) {
    const id = summaryEntryId(entry);
    if (id ? !replaced.has(id) : !storedWithoutId.has(JSON.stringify(entry))) merged.push(entry);
  }
  return merged;
}

/**
 * A chat row's stored metadata text with its summary entries put back (#10629), for callers that pass chat rows on as
 * text (capability packages read `metadata.summaryEntries`). Entries are stored as JSON text, so they are spliced in
 * rather than parsed; a row that still holds the key itself goes through the merge instead. No entries, no key.
 */
export function metadataTextWithSummaryEntries(metadata: string, entryTexts: readonly string[] | undefined): string {
  if (!entryTexts?.length) return metadata;
  const body = metadata.trimEnd();
  if (body.endsWith("}") && !body.includes(`"${SUMMARY_ENTRIES_KEY}"`)) {
    const open = body.slice(0, -1).trimEnd();
    return `${open}${open.endsWith("{") ? "" : ","}"${SUMMARY_ENTRIES_KEY}":[${entryTexts.join(",")}]}`;
  }
  const parsed = parseMetadata(metadata);
  const stored = entryTexts.flatMap((text) => {
    try {
      return [JSON.parse(text) as unknown];
    } catch {
      return [];
    }
  });
  const left = parsed[SUMMARY_ENTRIES_KEY];
  return JSON.stringify({
    ...parsed,
    [SUMMARY_ENTRIES_KEY]: Array.isArray(left) ? mergeSummaryEntryLists(stored, left) : stored,
  });
}
type RoomMetadataKey =
  "multiplayerGamePending" | "multiplayerCharacterMemories" | "multiplayerGameAppliedMessages" | "multiplayerGameTurn";

function protectRoomMetadata(patch: MetadataPatch, allowed: readonly RoomMetadataKey[] = []): void {
  for (const key of Object.keys(patch)) {
    if (key.startsWith("multiplayer") && !allowed.includes(key as RoomMetadataKey)) delete patch[key];
  }
}
export type ChatDeleteGuardResult = { allowed: true } | { allowed: false; reason: string };

function lorebookEntryStateRemovalPatch(metadata: MetadataPatch, entryIds: ReadonlySet<string>): MetadataPatch {
  const patch: MetadataPatch = {};
  for (const key of [
    "entryStateOverrides",
    "entryTimingStates",
    "lorebookEntryStateOverrides",
    "lorebookEntryTimingStates",
  ]) {
    const value = metadata[key];
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    if (!Object.keys(value).some((id) => entryIds.has(id))) continue;
    patch[key] = Object.fromEntries(Object.entries(value).filter(([id]) => !entryIds.has(id)));
  }
  return patch;
}

const metadataPatchQueues = new Map<string, Promise<void>>();
const messageExtraPatchQueues = new Map<string, Promise<void>>();

/**
 * Opt-in stored lorebook scan compaction (LOREBOOK_COMPACT_STORED_SCANS, see lorebook-scan-compaction.ts), per chat:
 * `keep` is the newest message whose scans keep their entry text, `pending` the messages still to compact and
 * `swept` whether this process has already checked the rest of the chat once.
 */
type LorebookScanCompactionState = {
  keep: string | null;
  /** Message order (createdAt, then id) of `keep`, so an older message saved later cannot take its place. */
  keepOrder: { createdAt: string; id: string } | null;
  pending: Set<string>;
  swept: boolean;
  running: Promise<void> | null;
};
const lorebookScanCompactionStates = new WeakMap<object, Map<string, LorebookScanCompactionState>>();
const runningLorebookScanCompactions = new Set<Promise<void>>();

/** True when `a` sorts at or after `b` in the store's message order (createdAt, ties by id). */
function isAtOrAfterInMessageOrder(a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) {
  return a.createdAt > b.createdAt || (a.createdAt === b.createdAt && a.id >= b.id);
}

/** Assistant and narrator messages are the ones whose scan Active Context and agent retries read. */
function isGeneratedMessageRole(role: unknown): boolean {
  return role === "assistant" || role === "narrator";
}

/**
 * Resolves once every scheduled background lorebook scan compaction has finished. Used by tests; shutdown does not
 * wait for it (each row update is atomic, and a compaction cut short is redone by the next save in that chat).
 */
export async function settleLorebookScanCompactions(): Promise<void> {
  while (runningLorebookScanCompactions.size > 0) await Promise.allSettled([...runningLorebookScanCompactions]);
}

/**
 * LOCK ORDER (#5599/#5600): the message patch queue is always acquired
 * BEFORE the store's transaction slot — updateMessageContent takes the queue
 * and then opens db.transaction, and the delete paths hold the queue across
 * plain writes that wait out active transactions. A db.transaction callback
 * must therefore NEVER call a queue-taking message API (updateMessageContent,
 * updateMessageExtra, add/remove/setActiveSwipe, removeMessage(s), ...) —
 * that is the reverse order and deadlocks the whole store with no timeout.
 * Same discipline as the experience-lock → metadata-queue order documented
 * further down. The queues are not reentrant either.
 */
async function withPatchQueue<T>(
  queues: Map<string, Promise<void>>,
  key: string,
  operation: () => Promise<T>,
): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve();
  const queued = previous.catch(() => undefined).then(operation);
  const queuedVoid = queued.then(
    () => undefined,
    () => undefined,
  );
  queues.set(key, queuedVoid);

  try {
    return await queued;
  } finally {
    if (queues.get(key) === queuedVoid) {
      queues.delete(key);
    }
  }
}

/**
 * Serialize one operation against MANY keys' queues at once (#5599: a bulk
 * delete must be ordered against every affected message's in-flight edits).
 * The shared gate is installed on every key synchronously before any await,
 * so two concurrent multi-acquires order themselves strictly — the second
 * finds the first's gate among its predecessors — and a cycle cannot form.
 */
async function withPatchQueues<T>(
  queues: Map<string, Promise<void>>,
  keys: string[],
  operation: () => Promise<T>,
): Promise<T> {
  const uniqueKeys = [...new Set(keys)];
  const previous = uniqueKeys.map((key) => queues.get(key) ?? Promise.resolve());
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  for (const key of uniqueKeys) queues.set(key, gate);

  try {
    await Promise.all(previous.map((tail) => tail.catch(() => undefined)));
    return await operation();
  } finally {
    release();
    for (const key of uniqueKeys) {
      if (queues.get(key) === gate) queues.delete(key);
    }
  }
}

export async function withChatMetadataPatchQueue<T>(chatId: string, operation: () => Promise<T>): Promise<T> {
  return withPatchQueue(metadataPatchQueues, chatId, operation);
}

/** Acquire message queues before the transaction, including messages added while waiting. */
export async function withChatMessagePatchTransaction<T>(
  db: DB,
  chatId: string,
  operation: (tx: DB) => Promise<T>,
): Promise<T> {
  for (;;) {
    const ids = (await db.select({ id: messages.id }).from(messages).where(eq(messages.chatId, chatId))).map(
      (row) => row.id,
    );
    const locked = new Set(ids);
    const result = await withPatchQueues(messageExtraPatchQueues, ids, () =>
      db.transaction(async (tx) => {
        const current = await tx.select({ id: messages.id }).from(messages).where(eq(messages.chatId, chatId));
        if (current.some((row) => !locked.has(row.id))) return null;
        return { value: await operation(tx) };
      }),
    );
    if (result) return result.value;
  }
}

/**
 * One transaction that rewrites chat metadata, run while every chat's metadata queue is held: a patchMetadata that
 * read a chat before it would otherwise write its stale merge over the rewrite. Queues before the transaction, the
 * order patchMetadata uses; a chat created while the queues were awaited is not held, so they are taken again.
 */
export async function withAllChatMetadataQueues<T>(
  db: DB,
  operation: (tx: DB) => Promise<T>,
  /** Wraps the transaction inside the queues: a caller's own lock goes here, after the chat metadata queues. */
  aroundTransaction: <R>(run: () => Promise<R>) => Promise<R> = (run) => run(),
): Promise<T> {
  for (;;) {
    const lockedIds = new Set((await db.select({ id: chats.id }).from(chats)).map((chat) => chat.id));
    const result = await withPatchQueues(metadataPatchQueues, [...lockedIds], () =>
      aroundTransaction(() =>
        db.transaction(async (tx) => {
          if ((await tx.select({ id: chats.id }).from(chats)).some((chat) => !lockedIds.has(chat.id))) return null;
          return { value: await operation(tx) };
        }),
      ),
    );
    if (result) return result.value;
  }
}

export async function withMessageExtraPatchQueue<T>(messageId: string, operation: () => Promise<T>): Promise<T> {
  return withPatchQueue(messageExtraPatchQueues, messageId, operation);
}

/** One swipe selection per chat at a time: which telling is shown and the inventory that follows it
 *  are read and changed together. Taken by the swipe routes, Mari's swipe restore and a reroll's swipe
 *  save with its lorebook timing (#10188), always before every other lock (setActiveSwipe's own queue,
 *  then the metadata queue), so it cannot close a cycle. The one holder that waits on a generation, a
 *  swipe delete waiting for a stopped one, gives up after a deadline and refuses the delete. */
const swipeSelectionQueues = new Map<string, Promise<void>>();
export async function withChatSwipeSelectionQueue<T>(chatId: string, operation: () => Promise<T>): Promise<T> {
  return withPatchQueue(swipeSelectionQueues, chatId, operation);
}

function parseMetadata(raw: unknown): MetadataPatch {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? (parsed as MetadataPatch) : {};
    } catch {
      return {};
    }
  }
  return typeof raw === "object" ? (raw as MetadataPatch) : {};
}

function mergeConversationStatusOverrides(current: unknown, incoming: unknown): unknown {
  if (incoming === null) return null;
  if (incoming === undefined) return current;
  if (isRecord(current) && isRecord(incoming)) {
    const merged = { ...current, ...incoming };
    // Strip null tombstones (explicit deletion signals from the client)
    for (const key of Object.keys(merged)) {
      if (merged[key] === null) delete merged[key];
    }
    return merged;
  }
  return incoming;
}

export function exclusiveMemoryRecallPatch(current: MetadataPatch, patch: MetadataPatch): MetadataPatch {
  // Explicit enables switch modes in the same queued write. Unrelated saves and
  // disables preserve the other mode, and switching never discards prepared memory.
  // A bulk patch enabling both retains generation's existing Advanced precedence.
  if (patch.advancedMemory === current.advancedMemory && patch.enableMemoryRecall === current.enableMemoryRecall) {
    return patch; // An updater spreading unchanged settings is not an explicit mode choice.
  }
  if (isRecord(patch.advancedMemory) && patch.advancedMemory.enabled === true) {
    return { ...patch, enableMemoryRecall: false };
  }
  const advancedMemory = Object.hasOwn(patch, "advancedMemory") ? patch.advancedMemory : current.advancedMemory;
  if (patch.enableMemoryRecall === true && isRecord(advancedMemory) && advancedMemory.enabled === true) {
    return { ...patch, advancedMemory: { ...advancedMemory, enabled: false } };
  }
  return patch;
}

function mergeMetadataPatch(current: MetadataPatch, patch: MetadataPatch): MetadataPatch {
  const merged = { ...current, ...patch };
  if (Object.prototype.hasOwnProperty.call(patch, "conversationStatusOverrides")) {
    merged.conversationStatusOverrides = mergeConversationStatusOverrides(
      current.conversationStatusOverrides,
      patch.conversationStatusOverrides,
    );
  }
  return merged;
}

// Per-chat write ordering (#5406)
// A game-surface Experience keeps its save in two stores: the per-anchor game_engine_state row (the
// authority, rewinds with the story) and a top-level chat-metadata key it maintains as a boot cache
// (chat-global, never rewinds). A client has to be able to tell "metadata is ahead because the last
// session degraded to metadata-only writes" from "the row is behind because the player swiped
// back", or a degraded session's play is lost.
//
// Both paths draw from one counter: `chats.writeOrdinalCounter`. Every allocation is a
// read-and-bump of that column performed INSIDE the per-chat metadata patch queue
// (`withChatMetadataPatchQueue`), which is what makes the sequence monotonic even though the two
// writers hold different locks — the experience-state route holds its own per-chat write lock and
// then calls `allocateWriteOrdinal`, which takes the metadata queue on top. The lock order is
// always experience-lock -> metadata-queue and never the reverse, so there is no deadlock, and
// because every allocation funnels through the one queue no two writes can read the same counter
// value. Crashing between an allocation and the write it stamps burns an ordinal; the contract is
// strict ordering, not density, so gaps are fine.
//
// The counter is not trusted on its own, because a metadata blob (mirror included) can be MOVED
// into a chat that never allocated those ordinals — branching, a game "Next Session" carry, a
// restored backup. Every allocation therefore floors the counter by the ordinals the chat's own
// mirror already carries (`writeOrdinalFloor`), and the branch seam additionally raises the
// counter above every engine-row ordinal it copied.

/** Engine-owned metadata key holding `{ "<top-level metadata key>": <write ordinal> }` (#5406). */
export const METADATA_WRITE_ORDINALS_KEY = "metadataWriteOrdinals";

/** Read a stored mirror defensively — it can predate #5406 or have been clobbered by a
 *  whole-blob `updateMetadata`, and only positive safe integers are usable ordinals. */
function readOrdinalMirror(value: unknown): Map<string, number> {
  const entries = new Map<string, number>();
  if (!isRecord(value)) return entries;
  for (const [key, ordinal] of Object.entries(value)) {
    if (key === METADATA_WRITE_ORDINALS_KEY) continue;
    if (typeof ordinal === "number" && Number.isSafeInteger(ordinal) && ordinal > 0) entries.set(key, ordinal);
  }
  return entries;
}

/**
 * The value this chat's next ordinal must beat: its counter, floored by every ordinal its
 * metadata mirror already carries.
 *
 * The mirror can sit ABOVE the counter, because a metadata blob can be *moved* into a chat whose
 * counter never handed those values out (a branch, a session carry, a restored backup). Allocating
 * below a live stamp would make a brand-new write compare as older than a stale one for the rest of
 * that key's life, so BOTH allocators floor here rather than trusting the counter alone.
 */
function writeOrdinalFloor(counter: unknown, metadata: MetadataPatch | null | undefined): number {
  let floor = typeof counter === "number" && Number.isSafeInteger(counter) && counter > 0 ? counter : 0;
  for (const ordinal of readOrdinalMirror(metadata?.[METADATA_WRITE_ORDINALS_KEY]).values()) {
    if (ordinal > floor) floor = ordinal;
  }
  return floor;
}

/** The chat's next write ordinal: one past {@link writeOrdinalFloor}. */
function nextWriteOrdinal(counter: unknown, metadata?: MetadataPatch | null): number {
  return writeOrdinalFloor(counter, metadata) + 1;
}

/**
 * Cap on how much of one metadata value is serialized for change detection. Past it the
 * comparison degrades to reference identity: a multi-megabyte `gameMap` would otherwise be
 * stringified twice on every patch (once for the pre-updater snapshot, once for the merged
 * value) purely to decide whether to move an ordinal.
 *
 * The trade that buys: an oversize value re-sent as a fresh but equal object is counted as a write
 * (harmless over-stamping), and an oversize value mutated in place is NOT seen. Ordering by
 * metadata is a boot cache for packages that keep their save small; a package that wants a
 * multi-megabyte value ordered should split the ordered part out.
 */
const ORDINAL_DIFF_MAX_CHARS = 32_768;

/** Bail-out token thrown from the bounded serializer's replacer. */
const ORDINAL_DIFF_TOO_LARGE = Symbol("ordinal-diff-too-large");

/** Fingerprint standing for "this key is absent", distinct from every JSON serialization. */
const ORDINAL_DIFF_ABSENT = "\u0000absent";

/**
 * Fingerprint one metadata value for change detection, or null when it cannot be compared by
 * value — too large (see {@link ORDINAL_DIFF_MAX_CHARS}) or unserializable (cyclic). The replacer
 * charges every visited node against the budget and bails out, so an oversize value costs a
 * partial walk rather than a full stringify.
 */
function fingerprintMetadataValue(value: unknown): string | null {
  if (value === undefined) return ORDINAL_DIFF_ABSENT;
  let budget = ORDINAL_DIFF_MAX_CHARS;
  try {
    return (
      JSON.stringify(value, (_key, nested: unknown) => {
        budget -= typeof nested === "string" ? nested.length + 2 : 8;
        if (budget < 0) throw ORDINAL_DIFF_TOO_LARGE;
        return nested;
      }) ?? ORDINAL_DIFF_ABSENT
    );
  } catch {
    return null;
  }
}

/**
 * Fingerprint the top-level metadata values an updater could mutate IN PLACE, for the "before"
 * side of {@link metadataValueChanged}. Only object-valued keys need it: a primitive cannot be
 * mutated through the shallow copy the updater receives, so `current[key]` still holds its
 * pre-updater value afterwards and can be fingerprinted lazily.
 */
function fingerprintMetadata(current: MetadataPatch): Map<string, string | null> {
  const fingerprints = new Map<string, string | null>();
  for (const key of Object.keys(current)) {
    const value = current[key];
    if (value !== null && typeof value === "object") fingerprints.set(key, fingerprintMetadataValue(value));
  }
  return fingerprints;
}

/**
 * Did this patch actually write a new value for the key? Stamping a key whose value did not move
 * would falsely advance the ordinal of a package's untouched key — precisely the bogus "metadata
 * is newer" reading that clobbers a good save — so the `{ ...current, changedKey }` updater shape
 * used throughout this file must leave every other key alone.
 *
 * `beforeFingerprint` is captured BEFORE a function updater runs. Comparing against the live
 * `current[key]` afterwards is blind to an updater that mutates a nested value IN PLACE (the tool
 * runtime hands a shallow copy of the live metadata to package-supplied code, so `current[key]`
 * and `merged[key]` are then the same, already-mutated object and every value comparison agrees
 * they match).
 *
 * When either side is un-fingerprintable (oversize, or cyclic) the test degrades to reference
 * identity, in-place blind spot included. See {@link ORDINAL_DIFF_MAX_CHARS} for why that is the
 * right trade.
 */
function metadataValueChanged(beforeFingerprint: string | null, beforeValue: unknown, after: unknown): boolean {
  const afterFingerprint = fingerprintMetadataValue(after);
  if (beforeFingerprint !== null && afterFingerprint !== null) return beforeFingerprint !== afterFingerprint;
  return !Object.is(beforeValue, after);
}

/**
 * Strip the engine-owned mirror out of an incoming patch, so a caller on the metadata PATCH path
 * cannot forge or freeze the ordering: on that path ordinals are only ever server-assigned, and
 * function updaters that spread `current` would otherwise write the mirror back verbatim.
 *
 * This is a property of the queued patch path only. Whole-blob writers (`updateMetadata`, the
 * capability persistence host) rewrite the mirror as part of the blob they carry — see the
 * `updateMetadata` doc comment for why that is in scope.
 */
function stripOrdinalMirrorKey(patch: MetadataPatch): MetadataPatch {
  if (!Object.prototype.hasOwnProperty.call(patch, METADATA_WRITE_ORDINALS_KEY)) return patch;
  const { [METADATA_WRITE_ORDINALS_KEY]: _discarded, ...rest } = patch;
  return rest;
}

type OrdinalStamp = { ordinal: number; mirror: Record<string, number> };

/**
 * Allocate one ordinal for this patch and stamp it onto every top-level key the patch actually
 * changed. All keys in one patch share the ordinal because they were written in the same atomic
 * row update — there is no meaningful order among them. Returns null when nothing changed, so a
 * no-op patch neither burns an ordinal nor rewrites the mirror.
 *
 * `before` is the fingerprint snapshot taken before a function updater ran, or null for a literal
 * patch object (which cannot have mutated `current`, so its live values are still trustworthy).
 */
function stampMetadataWriteOrdinals(
  counter: unknown,
  current: MetadataPatch,
  merged: MetadataPatch,
  patch: MetadataPatch,
  before: Map<string, string | null> | null,
): OrdinalStamp | null {
  const fingerprintBefore = (key: string): string | null =>
    // Not in the snapshot means either "no updater ran" or "a primitive an updater cannot have
    // mutated in place" — in both cases the live value is still the pre-updater one.
    before?.has(key) ? (before.get(key) as string | null) : fingerprintMetadataValue(current[key]);
  const changed = Object.keys(patch).filter(
    (key) =>
      key !== METADATA_WRITE_ORDINALS_KEY && metadataValueChanged(fingerprintBefore(key), current[key], merged[key]),
  );
  if (changed.length === 0) return null;

  const ordinal = nextWriteOrdinal(counter, current);
  const mirror = readOrdinalMirror(current[METADATA_WRITE_ORDINALS_KEY]);
  for (const key of changed) mirror.set(key, ordinal);
  // Drop ordinals for keys the merged metadata no longer carries (a patch value of `undefined`
  // is how callers delete): there is nothing left to order, and this keeps the mirror bounded
  // by the live key set instead of growing with every key the chat has ever held.
  for (const key of [...mirror.keys()]) if (merged[key] === undefined) mirror.delete(key);
  // fromEntries, not literal assignment: a metadata key of "__proto__" must land as an own
  // data property rather than reaching the prototype setter.
  return { ordinal, mirror: Object.fromEntries(mirror) };
}

/** Apply a stamp to the merged metadata in place. */
function applyOrdinalStamp(merged: MetadataPatch, stamp: OrdinalStamp | null): void {
  if (!stamp) return;
  if (Object.keys(stamp.mirror).length > 0) merged[METADATA_WRITE_ORDINALS_KEY] = stamp.mirror;
  else delete merged[METADATA_WRITE_ORDINALS_KEY];
}

function hasExchangeRunsSinceUserMessage(metadata: unknown): boolean {
  let parsed: unknown = metadata;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return false;
    }
  }
  const value = (parsed as { autonomousExchangeRunsSinceUserMessage?: unknown } | null)
    ?.autonomousExchangeRunsSinceUserMessage;
  return typeof value === "number" && value > 0;
}

function readUnreadCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function readCharacterIds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && id.trim().length > 0) : [];
}

function hasConversationSchedules(value: unknown): value is CharacterSchedules {
  return !!value && typeof value === "object" && Object.keys(value as Record<string, unknown>).length > 0;
}

/** Reuse character-owned routines unless this chat explicitly disables them. */
function areConversationSchedulesEnabled(meta: MetadataPatch): boolean {
  return meta.conversationSchedulesEnabled !== false;
}

/** Resolved presence state for one chat, read from the character cards it uses. */
export type ConversationPresenceState = {
  schedules: CharacterSchedules;
  statusOverrides: Record<string, ConversationStatusOverride>;
};

/** Cheap structural compare, so a resolve that changes nothing skips the metadata write. */
function sameOverrides(current: unknown, next: Record<string, ConversationStatusOverride>): boolean {
  const currentMap = isRecord(current) ? current : {};
  const keys = Object.keys(next);
  if (keys.length !== Object.keys(currentMap).length) return false;
  return keys.every((key) => JSON.stringify(currentMap[key]) === JSON.stringify(next[key]));
}

function sameSchedules(a: CharacterSchedules, b: CharacterSchedules): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => b[key] !== undefined && JSON.stringify(a[key]) === JSON.stringify(b[key]));
}

/** Read one `extensions` field off a serialized character card. */
function readCardExtension(rawData: unknown, key: string): unknown {
  if (typeof rawData !== "string") return undefined;
  try {
    const parsed = JSON.parse(rawData) as { extensions?: Record<string, unknown> };
    return parsed?.extensions?.[key];
  } catch {
    return undefined;
  }
}

/** A card imported from SillyTavern with "Character only" regex scripts asks its chats to run them (Exclusive). */
function readCardScopedRegexMode(rawData: unknown): "exclusive" | null {
  const importMetadata = readCardExtension(rawData, "importMetadata");
  return isRecord(importMetadata) && importMetadata.scopedRegexMode === "exclusive" ? "exclusive" : null;
}

function readCharacterSchedule(rawData: unknown): WeekSchedule | null {
  const schedule = readCardExtension(rawData, "conversationSchedule");
  return isValidLegacySchedule(schedule) ? schedule : null;
}

/**
 * A manual presence override belongs to the character, so it applies in every
 * Conversation chat. `null` on the card means the user cleared it.
 */
function readCharacterStatusOverride(rawData: unknown): ConversationStatusOverride | null {
  const override = readCardExtension(rawData, "conversationStatusOverride");
  if (!override || typeof override !== "object" || Array.isArray(override)) return null;
  const typed = override as Record<string, unknown>;
  const validStatus =
    typed.status === "online" || typed.status === "idle" || typed.status === "dnd" || typed.status === "offline";
  if (!validStatus || typeof typed.createdAt !== "string" || typed.createdAt.length === 0) return null;
  return override as ConversationStatusOverride;
}

function isValidLegacyStatusOverride(value: unknown): value is ConversationStatusOverride {
  if (!isRecord(value)) return false;
  const status = value.status;
  return (
    (status === "online" || status === "idle" || status === "dnd" || status === "offline") &&
    typeof value.createdAt === "string" &&
    value.createdAt.length > 0
  );
}

function isValidLegacySchedule(value: unknown): value is WeekSchedule {
  if (!isRecord(value) || typeof value.weekStart !== "string" || !isRecord(value.days)) return false;
  if (
    typeof value.inactivityThresholdMinutes !== "number" ||
    !Number.isFinite(value.inactivityThresholdMinutes) ||
    value.inactivityThresholdMinutes < 0 ||
    typeof value.talkativeness !== "number" ||
    !Number.isFinite(value.talkativeness) ||
    value.talkativeness < 0 ||
    value.talkativeness > 100
  ) {
    return false;
  }
  return Object.values(value.days).every(
    (day) =>
      Array.isArray(day) &&
      day.every(
        (block) =>
          (isRecord(block) &&
            typeof block.time === "string" &&
            typeof block.activity === "string" &&
            block.status === "online") ||
          block.status === "idle" ||
          block.status === "dnd" ||
          block.status === "offline",
      ),
  );
}

export function parseCharacterIds(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === "string" && id.length > 0);
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string" && id.length > 0) : [];
  } catch {
    return [];
  }
}

function firstScheduleWeekStart(schedules: CharacterSchedules): string | undefined {
  return Object.values(schedules).find((schedule): schedule is WeekSchedule => !!schedule)?.weekStart;
}

function resolveTimestamps(overrides?: TimestampOverrides | null) {
  const normalized = normalizeTimestampOverrides(overrides);
  const createdAt = normalized?.createdAt ?? now();
  return {
    createdAt,
    updatedAt: normalized?.updatedAt ?? createdAt,
  };
}

/** Serialize optional JSON columns while preserving already-encoded metadata. */
function serializeJsonField(value: unknown, fallback: Record<string, unknown>) {
  if (value === undefined || value === null) return JSON.stringify(fallback);
  return typeof value === "string" ? value : JSON.stringify(value);
}

/**
 * A user message saved from now on holds the text as typed, so the client draws it through Only Display and Both
 * regex scripts. Older messages lack the flag: those scripts were already written into their text when sent.
 */
function withUserDisplayRegexFlag(role: string, extra: Record<string, unknown>): Record<string, unknown> {
  if (role !== "user" || Object.prototype.hasOwnProperty.call(extra, "displayRegexAtRender")) return extra;
  return { ...extra, displayRegexAtRender: true };
}

function freshSwipeMessageExtra(value: unknown): Record<string, unknown> {
  const current = parseJsonRecord(value);
  const next: Record<string, unknown> = {
    displayText: null,
    isGenerated: typeof current.isGenerated === "boolean" ? current.isGenerated : true,
    tokenCount: null,
    generationInfo: null,
  };

  for (const key of [
    "hiddenFromAI",
    "hiddenFromAICharacterIds",
    "autoVisibility",
    "visibilityManual",
    "hiddenFromUser",
    "isConversationStart",
    "conversationStartForCharacterIds",
    "reactions",
    "personaSnapshot",
    // An earlier part of a reply split at a scene break stays one (#7481).
    "continuesAfterSceneBreak",
    "displayRegexAtRender",
    ...MESSAGE_MARK_EXTRA_KEYS,
  ]) {
    if (current.commandOnly === true && (key === "hiddenFromAI" || key === "hiddenFromUser")) continue;
    if (Object.prototype.hasOwnProperty.call(current, key)) {
      next[key] = current[key];
    }
  }

  return next;
}

function isUsableTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

export function parseMessageCursor(before?: string): { createdAt: string; id: string } | null {
  if (!before) return null;
  const separatorIndex = before.indexOf("|");
  if (separatorIndex <= 0 || separatorIndex === before.length - 1) return null;
  const createdAt = before.slice(0, separatorIndex);
  if (!isUsableTimestamp(createdAt)) return null;
  let id: string;
  try {
    id = decodeURIComponent(before.slice(separatorIndex + 1));
  } catch {
    return null;
  }
  if (!id.trim() || id.length > 512) return null;
  return {
    createdAt,
    id,
  };
}

export class InvalidMessageCursorError extends Error {
  constructor() {
    super("Invalid message cursor");
    this.name = "InvalidMessageCursorError";
  }
}

type Interruption = NonNullable<RoleplayCommandActivity["interruption"]>;

export class RoleplayInterruptionConflictError extends Error {}

/** Receipts are imported message data; never trust an unchecked target or snapshot. */
export function readRoleplayInterruption(value: unknown): Interruption | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Interruption;
  return typeof item.targetMessageId === "string" &&
    Number.isSafeInteger(item.targetSwipeIndex) &&
    item.targetSwipeIndex >= 0 &&
    (item.targetSwipeId === undefined || typeof item.targetSwipeId === "string") &&
    typeof item.originalContent === "string" &&
    typeof item.interruptedContent === "string" &&
    item.originalContent !== item.interruptedContent
    ? item
    : null;
}

async function invalidateMemoryChunksFrom(db: DB, chatId: string, createdAt: string) {
  await db
    .delete(memoryChunks)
    .where(
      and(
        eq(memoryChunks.chatId, chatId),
        isNull(memoryChunks.sourceChatId),
        gt(memoryChunks.lastMessageAt, createdAt),
      ),
    );
  await db
    .delete(memoryChunks)
    .where(
      and(
        eq(memoryChunks.chatId, chatId),
        isNull(memoryChunks.sourceChatId),
        eq(memoryChunks.lastMessageAt, createdAt),
      ),
    );
}

/**
 * Count swipes per message id, scoped to the requested messages. The store resolves the membership
 * set once per condition (#3402), so this is O(totalSwipes + ids): it walks every swipe row, but
 * nonmatching rows are not materialized or handed back (#5592).
 */
async function countSwipesByMessageId(db: DB, ids: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (ids.length === 0) return counts;
  const rows = await db
    .select({ messageId: messageSwipes.messageId })
    .from(messageSwipes)
    .where(inArray(messageSwipes.messageId, ids));
  for (const row of rows) {
    counts.set(row.messageId, (counts.get(row.messageId) ?? 0) + 1);
  }
  return counts;
}

/** Create the chat storage facade used by routes and importers. */
type AgentLoreProvenance = Pick<
  typeof lorebookEntries.$inferSelect,
  "sourceMessageRefs" | "previousContent" | "previousSourceMessageRefs" | "previousSourceAgentId"
> &
  Partial<Pick<typeof lorebookEntries.$inferSelect, "previousKeys" | "previousTag" | "previousDescription">>;

/**
 * What deleting the sources `isDeleted` names does to one agent-authored lorebook entry (the
 * rules are on cascadeAgentLorebookEntriesForMessages): null when it is untouched, "delete", or
 * the columns written. Message-trash restore runs the same rule to tell whether an entry is
 * still as the delete left it.
 */
export function agentLoreCascadeChange(entry: AgentLoreProvenance, isDeleted: (ref: SourceMessageRef) => boolean) {
  const currentHit = parseSourceMessageRefs(entry.sourceMessageRefs).some(isDeleted);
  const snapshotPoisoned = parseSourceMessageRefs(entry.previousSourceMessageRefs).some(isDeleted);
  if (!currentHit && !snapshotPoisoned) return null;
  const clearedSnapshot = {
    previousContent: null,
    previousSourceMessageRefs: null,
    previousSourceAgentId: null,
    previousKeys: null,
    previousTag: null,
    previousDescription: null,
  };
  if (!currentHit) return clearedSnapshot;
  if (snapshotPoisoned || typeof entry.previousContent !== "string") return "delete" as const;
  return {
    content: entry.previousContent,
    // #9999: the snapshot's keys, tag and description go back with its content (older snapshots have none and keep
    // the entry's).
    ...(typeof entry.previousKeys === "string" ? { keys: entry.previousKeys } : {}),
    ...(typeof entry.previousTag === "string" ? { tag: entry.previousTag } : {}),
    ...(typeof entry.previousDescription === "string" ? { description: entry.previousDescription } : {}),
    embedding: null,
    embeddingSpaceId: null,
    sourceMessageRefs: entry.previousSourceAgentId ? (entry.previousSourceMessageRefs ?? "[]") : "[]",
    sourceAgentId: entry.previousSourceAgentId ?? null,
    ...clearedSnapshot,
  };
}

/**
 * #9999: what deleting swipe `index` of `messageId` does to one agent-authored entry. Lore that swipe wrote goes as a
 * deleted message's does (agentLoreCascadeChange), and refs to the later swipes follow them down by one, since the
 * remaining swipes are renumbered.
 */
export function agentLoreSwipeRemovalChange(entry: AgentLoreProvenance, messageId: string, index: number) {
  const change = agentLoreCascadeChange(entry, (ref) => ref.id === messageId && ref.swipeIndex === index);
  if (change === "delete") return change;
  const shift = <T extends string | null>(value: T): T | string => {
    const refs = parseSourceMessageRefs(value);
    if (!refs.some((ref) => ref.id === messageId && ref.swipeIndex !== null && ref.swipeIndex > index)) return value;
    return JSON.stringify(
      refs.map((ref) =>
        ref.id === messageId && ref.swipeIndex !== null && ref.swipeIndex > index
          ? { ...ref, swipeIndex: ref.swipeIndex - 1 }
          : ref,
      ),
    );
  };
  const next = { ...entry, ...change };
  const sourceMessageRefs = shift(next.sourceMessageRefs);
  const previousSourceMessageRefs = shift(next.previousSourceMessageRefs);
  if (
    !change &&
    sourceMessageRefs === entry.sourceMessageRefs &&
    previousSourceMessageRefs === entry.previousSourceMessageRefs
  ) {
    return null;
  }
  return { ...change, sourceMessageRefs, previousSourceMessageRefs };
}

export function createChatsStorage(db: DB) {
  // Characters are read and written through their own storage, never the table: a package bundles this file, and
  // its overlay answers that storage from the live Engine (Pasta-Devs/Marinara-Engine#9035).
  const characterStorage = createCharactersStorage(db);
  let chatLastMessageAtBackfilled = false;
  let chatLastMessageAtBackfillPromise: Promise<void> | null = null;

  type MessageRow = typeof messages.$inferSelect;
  const readMessage = async (id: string) => (await db.select().from(messages).where(eq(messages.id, id)))[0] ?? null;
  const readSwipes = (id: string) =>
    db.select().from(messageSwipes).where(eq(messageSwipes.messageId, id)).orderBy(messageSwipes.index);

  // Chat-variable changes (#6923) and lorebook timing changes (#10188) a reply's shown swipe made, collected while its
  // swipe leaves or returns to the screen and replayed once the message queues are released. Only the swipe on screen
  // holds its values in place; a hidden swipe's changes were already undone.
  // ponytail: two deletes running at the same moment can undo in the wrong order and leave a deleted
  // reply's value. The UI deletes one at a time and bulk deletes undo in one sorted batch; if this ever
  // matters, hold the message and metadata queues together in one fixed order for delete and replay.
  type VariableChanges = {
    chatId: string;
    messageId: string;
    createdAt: string;
    index: number;
    changes: unknown;
    lorebookTiming?: unknown;
  };
  type VariableReplay = { undo: VariableChanges[]; redo: VariableChanges[] };
  const newVariableReplay = (): VariableReplay => ({ undo: [], redo: [] });
  // Each undo then meets the values the next newer reply left.
  const newestFirst = (a: VariableChanges, b: VariableChanges) =>
    // Replies that share a time follow the transcript, which orders them by id (`listMessages`).
    b.createdAt.localeCompare(a.createdAt) || b.messageId.localeCompare(a.messageId) || b.index - a.index;
  /** One replay per chat: every undo newest first, then the redos in the order they were shown. */
  function variableReplaysByChat(replay: VariableReplay) {
    const chatIds = new Set([...replay.undo, ...replay.redo].map((entry) => entry.chatId));
    return [...chatIds].map((chatId) => {
      const undo = replay.undo.filter((entry) => entry.chatId === chatId).sort(newestFirst);
      const redo = replay.redo.filter((entry) => entry.chatId === chatId);
      return {
        chatId,
        undo: undo.map((entry) => entry.changes),
        redo: redo.map((entry) => entry.changes),
        lorebookUndo: undo.map((entry) => entry.lorebookTiming),
        lorebookRedo: redo.map((entry) => entry.lorebookTiming),
      };
    });
  }

  /** `persona`: a character's or narrator's message, whose own whispers may go to the chat's persona. */
  async function userRoleplayPreparer(chatId: string, persona = false) {
    const [chat] = await db.select().from(chats).where(eq(chats.id, chatId)).limit(1);
    if (chat?.mode !== "roleplay") return null;
    const ids = parseCharacterIds(chat.characterIds);
    const rows = ids.length ? await characterStorage.getByIds(ids) : [];
    const roster = rows.flatMap((row) => {
      const name = parseJsonRecord(row.data).name;
      return typeof name === "string" ? [{ id: row.id, name }] : [];
    });
    const metadata = parseJsonRecord(chat.metadata);
    // The same identity and "User" fallback a generated reply's whispers resolve against.
    const identity = persona ? await resolveChatUserIdentity(characterStorage, chat) : null;
    const recipientPersona = persona ? { id: identity?.id ?? "user", name: identity?.name ?? "User" } : undefined;
    return (content: string, extra: unknown) =>
      prepareUserRoleplayCommands({
        content,
        extra: parseJsonRecord(extra),
        metadata,
        characters: roster,
        persona: recipientPersona,
      });
  }

  let scanCompactionByChat = lorebookScanCompactionStates.get(db);
  if (!scanCompactionByChat) {
    scanCompactionByChat = new Map();
    lorebookScanCompactionStates.set(db, scanCompactionByChat);
  }
  const scanCompactionStates = scanCompactionByChat;

  /**
   * Opt-in (LOREBOOK_COMPACT_STORED_SCANS): `messageId` just saved a scan with entry text. Call it inside that
   * message's patch queue. When it is an assistant or narrator message (what Active Context and agent retries read),
   * its row and all its swipes keep their text, so swiping back on the newest message still shows the text that
   * built each swipe, and the previous newest message is queued for compaction. A scan saved on any other message
   * (an impersonated user turn) is compacted and never replaces the kept message. The compaction runs in the
   * background, one message queue at a time, never on the caller's save path. A generated message older than the
   * kept one (a scan saved later on an earlier turn) is compacted too: only the newest message by order keeps text.
   */
  function noteLorebookScanSaved(chatId: string, messageId: string, role: string, createdAt: string, scan: unknown) {
    if (!isLorebookScanCompactionEnabled() || !lorebookScanHasContent(scan)) return;
    let state = scanCompactionStates.get(chatId);
    if (!state) {
      state = { keep: null, keepOrder: null, pending: new Set(), swept: false, running: null };
      scanCompactionStates.set(chatId, state);
    }
    const order = { createdAt, id: messageId };
    if (isGeneratedMessageRole(role) && (!state.keepOrder || isAtOrAfterInMessageOrder(order, state.keepOrder))) {
      if (state.keep && state.keep !== messageId) state.pending.add(state.keep);
      state.pending.delete(messageId);
      state.keep = messageId;
      state.keepOrder = order;
    } else if (state.keep !== messageId) {
      state.pending.add(messageId);
    }
    if (state.running) return;
    const running = runLorebookScanCompaction(chatId, state);
    state.running = running;
    runningLorebookScanCompactions.add(running);
    void running.finally(() => runningLorebookScanCompactions.delete(running));
  }

  /**
   * A deleted kept message no longer marks the newest generated message: forget it and sweep again on the next save,
   * so a scan on the message that is newest now is kept instead of compared against the deleted one.
   */
  function forgetDeletedLorebookScanKeep(messageIds: readonly string[]) {
    const deleted = new Set(messageIds);
    for (const state of scanCompactionStates.values()) {
      if (!state.keep || !deleted.has(state.keep)) continue;
      state.keep = null;
      state.keepOrder = null;
      state.swept = false;
    }
    for (const state of scanCompactionStates.values()) for (const id of deleted) state.pending.delete(id);
  }

  async function runLorebookScanCompaction(chatId: string, state: LorebookScanCompactionState) {
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      if (!state.swept) {
        // First save in this chat since start: queue every older message that still stores a full scan. Later saves
        // only queue the previous newest message, so this read happens once per chat per process.
        const rows = await db
          .select({ id: messages.id, role: messages.role, createdAt: messages.createdAt, extra: messages.extra })
          .from(messages)
          .where(eq(messages.chatId, chatId));
        // Keep the newest assistant/narrator message (ties by id, like the store's message order), so a scan saved
        // on an impersonated turn or on an older generated message before this sweep cannot compact it.
        let newest: (typeof rows)[number] | null = null;
        for (const row of rows) {
          if (!isGeneratedMessageRole(row.role)) continue;
          if (!newest || isAtOrAfterInMessageOrder(row, newest)) newest = row;
        }
        if (newest && (!state.keepOrder || isAtOrAfterInMessageOrder(newest, state.keepOrder))) {
          if (state.keep && state.keep !== newest.id) state.pending.add(state.keep);
          state.keep = newest.id;
          state.keepOrder = { createdAt: newest.createdAt, id: newest.id };
        }
        const ids = rows.map((row) => row.id);
        const swipeRows =
          ids.length > 0
            ? await db
                .select({ messageId: messageSwipes.messageId, extra: messageSwipes.extra })
                .from(messageSwipes)
                .where(inArray(messageSwipes.messageId, ids))
            : [];
        for (const row of rows) if (serializedExtraMayHoldFullLorebookScan(row.extra)) state.pending.add(row.id);
        for (const row of swipeRows)
          if (serializedExtraMayHoldFullLorebookScan(row.extra)) state.pending.add(row.messageId);
        state.swept = true;
      }
      while (state.pending.size > 0) {
        const messageId = state.pending.values().next().value as string;
        state.pending.delete(messageId);
        await withPatchQueue(messageExtraPatchQueues, messageId, () => compactMessageLorebookScans(messageId, state));
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    } catch (error) {
      // Not fatal: a scan that keeps its text is still valid, and the next save in this chat retries the sweep.
      state.swept = false;
      logRateLimited(
        "warn",
        "chats.lorebook-scan-compaction",
        error,
        "[chats] Could not compact older lorebook scans for chat %s",
        chatId,
      );
    } finally {
      state.running = null;
    }
  }

  async function compactMessageLorebookScans(messageId: string, state: LorebookScanCompactionState) {
    // Checked inside the message queue: a message that became the newest again keeps its text.
    if (messageId === state.keep) return;
    const message = await readMessage(messageId);
    if (!message) return;
    const compacted = compactLorebookScanInExtra(parseJsonRecord(message.extra));
    if (compacted)
      await db
        .update(messages)
        .set({ extra: JSON.stringify(compacted) })
        .where(eq(messages.id, messageId));
    for (const swipe of await readSwipes(messageId)) {
      const compactedSwipe = compactLorebookScanInExtra(parseJsonRecord(swipe.extra));
      if (compactedSwipe)
        await db
          .update(messageSwipes)
          .set({ extra: JSON.stringify(compactedSwipe) })
          .where(eq(messageSwipes.id, swipe.id));
    }
  }
  const receipts = (extra: unknown) =>
    getRoleplayCommandActivity(parseJsonRecord(extra)).flatMap((activity) => {
      const receipt = readRoleplayInterruption(activity.interruption);
      return activity.command.type === "interrupt" && receipt && !activity.deleted && !activity.error ? [receipt] : [];
    });

  // Use the existing multi-key queue before the transaction, never nest queue-taking APIs.
  // All swipe targets are locked because selecting another swipe can change the predecessor.
  async function withInterruptionQueue<T>(
    ids: string[],
    operation: (locked: Set<string>) => Promise<T>,
    targets: string[] = [],
  ): Promise<T> {
    const keys = new Set([...ids, ...targets]);
    const advancementChats = new Set<string>();
    // Keep bulk deletion bounded to two scoped reads per pass, including chats with no commands.
    const readTargetIds = async () => {
      const [owners, swipes] = await Promise.all([
        db.select({ extra: messages.extra, chatId: messages.chatId }).from(messages).where(inArray(messages.id, ids)),
        db.select({ extra: messageSwipes.extra }).from(messageSwipes).where(inArray(messageSwipes.messageId, ids)),
      ]);
      if ([...owners, ...swipes].some((row) => parseJsonRecord(row.extra).rulesetAdvancement)) {
        for (const owner of owners) advancementChats.add(owner.chatId);
      }
      return [...owners, ...swipes].flatMap((row) => receipts(row.extra).map((receipt) => receipt.targetMessageId));
    };
    for (const targetId of await readTargetIds()) keys.add(targetId);
    let retry = false;
    const metadataKeys = [...advancementChats];
    // Advancement follows metadata -> message queues -> transaction, like a player sheet edit.
    const result = await withPatchQueues(metadataPatchQueues, metadataKeys, () =>
      withPatchQueues(messageExtraPatchQueues, [...keys], async () => {
        for (const targetId of await readTargetIds()) {
          if (!keys.has(targetId)) {
            keys.add(targetId);
            retry = true;
          }
        }
        if ([...advancementChats].some((id) => !metadataKeys.includes(id))) retry = true;
        return retry ? undefined : db.transaction(() => operation(keys));
      }),
    );
    // A queued commit may have added a receipt after the first read. Reacquire all keys together.
    return retry ? withInterruptionQueue(ids, operation, [...keys]) : (result as T);
  }

  async function precedingActualMessage(owner: MessageRow) {
    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.chatId, owner.chatId))
      .orderBy(messages.createdAt, messages.id);
    const index = rows.findIndex((row) => row.id === owner.id);
    return (
      rows
        .slice(0, index)
        .reverse()
        .find((row) => {
          const extra = parseJsonRecord(row.extra);
          return (
            (row.role === "user" || row.role === "assistant") &&
            extra.commandOnly !== true &&
            extra.roleplayPrivateOnly !== true
          );
        }) ?? null
    );
  }

  async function writeOwnerExtra(owner: MessageRow, swipeIndex: number, extra: Record<string, unknown>) {
    const swipe = (await readSwipes(owner.id)).find((row) => row.index === swipeIndex);
    if (!swipe) throw new RoleplayInterruptionConflictError("The response swipe no longer exists.");
    await db
      .update(messageSwipes)
      .set({ extra: JSON.stringify({ ...parseJsonRecord(swipe.extra), ...extra }) })
      .where(eq(messageSwipes.id, swipe.id));
    if (owner.activeSwipeIndex === swipeIndex)
      await db
        .update(messages)
        .set({ extra: JSON.stringify({ ...parseJsonRecord(owner.extra), ...extra }) })
        .where(eq(messages.id, owner.id));
    noteLorebookScanSaved(owner.chatId, owner.id, owner.role, owner.createdAt, extra.lorebookScan);
  }

  async function changeInterruptionTarget(
    owner: MessageRow,
    receipt: Interruption,
    restore: boolean,
    locked: Set<string>,
    signal?: AbortSignal,
  ) {
    if (!locked.has(receipt.targetMessageId))
      throw new RoleplayInterruptionConflictError("The interrupted message changed. Try again.");
    const target = await readMessage(receipt.targetMessageId);
    if (!target || target.chatId !== owner.chatId || target.id === owner.id)
      throw new RoleplayInterruptionConflictError("The interrupted message no longer exists in this chat.");
    const swipe = (await readSwipes(target.id)).find((row) =>
      receipt.targetSwipeId ? row.id === receipt.targetSwipeId : row.index === receipt.targetSwipeIndex,
    );
    if (!swipe) throw new RoleplayInterruptionConflictError("The interrupted swipe no longer exists.");
    const active = target.activeSwipeIndex === swipe.index;
    if (!restore && (!active || (await precedingActualMessage(owner))?.id !== target.id))
      throw new RoleplayInterruptionConflictError("The preceding message or its selected swipe changed.");
    const current = active ? target.content : swipe.content;
    const expected = restore ? receipt.interruptedContent : receipt.originalContent;
    const content = restore ? receipt.originalContent : receipt.interruptedContent;
    if (current === content) return null;
    if (current !== expected || swipe.content !== expected)
      throw new RoleplayInterruptionConflictError("The interrupted message was edited; its changes were preserved.");
    if (signal?.aborted)
      throw new RoleplayInterruptionConflictError("Interruption was not applied because generation was cancelled.");
    await db.update(messageSwipes).set({ content }).where(eq(messageSwipes.id, swipe.id));
    if (active) await db.update(messages).set({ content }).where(eq(messages.id, target.id));
    await invalidateMemoryChunksFrom(db, target.chatId, target.createdAt);
    return active ? readMessage(target.id) : null;
  }

  /**
   * Per-swipe state that changes other rows while its swipe is on screen (#10178). A reply's shown swipe is `hidden`
   * when it leaves the screen (switched away, a new swipe added, deleted, or its message deleted) and `shown` when it
   * comes back (switched to, or moved up after a delete). Every swipe operation walks this one list inside its
   * message queues and transaction, so a new kind of such state is added here once instead of in each operation.
   * Rows keyed by swipe follow `SWIPE_KEYED_TABLES` instead.
   */
  type ShownSwipeContext = {
    locked: Set<string>;
    excluded?: ReadonlySet<string>;
    /** Collects the chat-variable changes to replay once the message queues are released (`replayShownSwipeVariables`). */
    variables?: VariableReplay;
  };
  type ShownSwipeHandler = {
    name: string;
    /** `restore` true takes the shown swipe's change back, false makes it again. Returns the messages it changed. */
    reconcile: (owner: MessageRow, restore: boolean, context: ShownSwipeContext) => Promise<MessageRow[]>;
  };
  const shownSwipeHandlers: ShownSwipeHandler[] = [
    {
      name: "ruleset advancement",
      async reconcile(owner, restore, { excluded }) {
        if (!parseJsonRecord(owner.extra).rulesetAdvancement) return [];
        const { reconcileGameRulesetAdvancement } = await import("../game/ruleset-sheet-turn.service.js");
        await reconcileGameRulesetAdvancement(db, owner, restore, excluded);
        return [];
      },
    },
    {
      name: "roleplay interruptions",
      async reconcile(owner, restore, { locked }) {
        const changed: MessageRow[] = [];
        for (const receipt of receipts(owner.extra)) {
          if (receipt.restored) continue;
          try {
            const target = await changeInterruptionTarget(owner, receipt, restore, locked);
            if (target) changed.push(target);
          } catch (error) {
            if (!(error instanceof RoleplayInterruptionConflictError)) throw error;
            logger.debug(
              { messageId: owner.id, targetMessageId: receipt.targetMessageId },
              "[interrupt] Preserved a changed interruption target",
            );
          }
        }
        return changed;
      },
    },
    {
      // A reply takes the chat-variable changes it made with it when its swipe leaves the screen (#6923), and makes
      // them again when it comes back. Only recorded here: the replay patches chat metadata, whose queue must not be
      // taken inside the message queues. The message row's extra is the shown swipe's (switching copies it back).
      // Adding a swipe passes no collector: the regenerate that adds one starts from the values before the reply and
      // saves them itself (`chatMacroVariables` in generate.routes.ts), and a swipe added by hand keeps them as they are.
      name: "chat variables",
      async reconcile(owner, restore, { variables }) {
        if (!variables) return [];
        // The shown swipe's row holds the same record (generate writes both); it is the fallback when the message
        // row lacks it, and what trash restore and branching read.
        const changes =
          parseJsonRecord(owner.extra).macroVariableChanges ??
          parseJsonRecord((await readSwipes(owner.id)).find((swipe) => swipe.index === owner.activeSwipeIndex)?.extra)
            .macroVariableChanges;
        if (!changes) return [];
        const record = {
          chatId: owner.chatId,
          messageId: owner.id,
          createdAt: owner.createdAt,
          index: owner.activeSwipeIndex,
          changes,
        };
        (restore ? variables.undo : variables.redo).push(record);
        return [];
      },
    },
    {
      // Lorebook timing (sticky, cooldown, delay, ephemeral) follows the shown swipe the same way (#10188), through the
      // same collector and for the same reason. Adding a swipe passes none: the reroll that adds one writes the timing
      // itself once its swipe is saved (`createLorebookTurn` in lorebook-generation-runtime.ts). Generate writes the
      // record on the message row and the swipe row together.
      name: "lorebook timing",
      async reconcile(owner, restore, { variables }) {
        const lorebookTiming = parseJsonRecord(owner.extra).lorebookTimingChanges;
        if (!variables || !lorebookTiming) return [];
        (restore ? variables.undo : variables.redo).push({
          chatId: owner.chatId,
          messageId: owner.id,
          createdAt: owner.createdAt,
          index: owner.activeSwipeIndex,
          changes: undefined,
          lorebookTiming,
        });
        return [];
      },
    },
  ];

  async function reconcileShownSwipe(
    owner: MessageRow | null,
    restore: boolean,
    context: ShownSwipeContext,
  ): Promise<MessageRow[]> {
    if (!owner) return [];
    const changed: MessageRow[] = [];
    for (const handler of shownSwipeHandlers) changed.push(...(await handler.reconcile(owner, restore, context)));
    return changed;
  }
  /** The shown swipe of `owner` leaves the screen: take back what it changed. */
  const hideShownSwipe = (owner: MessageRow | null, context: ShownSwipeContext) =>
    reconcileShownSwipe(owner, true, context);
  /** The shown swipe of `owner` is on screen again: make its changes again. */
  const showShownSwipe = (owner: MessageRow | null, context: ShownSwipeContext) =>
    reconcileShownSwipe(owner, false, context);

  async function hasGameDeletePayload(chatId: string): Promise<boolean> {
    const existingMessage = await db
      .select({ id: messages.id })
      .from(messages)
      .where(eq(messages.chatId, chatId))
      .limit(1);
    if (existingMessage.length > 0) return true;
    const existingSnapshot = await db
      .select({ id: gameStateSnapshots.id })
      .from(gameStateSnapshots)
      .where(eq(gameStateSnapshots.chatId, chatId))
      .limit(1);
    if (existingSnapshot.length > 0) return true;
    const existingCheckpoint = await db
      .select({ id: gameCheckpoints.id })
      .from(gameCheckpoints)
      .where(eq(gameCheckpoints.chatId, chatId))
      .limit(1);
    if (existingCheckpoint.length > 0) return true;
    const existingImage = await db
      .select({ id: chatImages.id })
      .from(chatImages)
      .where(eq(chatImages.chatId, chatId))
      .limit(1);
    if (existingImage.length > 0) return true;
    const existingVideo = await db
      .select({ id: gameSceneVideos.id })
      .from(gameSceneVideos)
      .where(eq(gameSceneVideos.chatId, chatId))
      .limit(1);
    if (existingVideo.length > 0) return true;
    const existingStoryboard = await db
      .select({ id: gameTurnStoryboards.id })
      .from(gameTurnStoryboards)
      .where(eq(gameTurnStoryboards.chatId, chatId))
      .limit(1);
    return existingStoryboard.length > 0;
  }

  async function isProtectedGameDeleteTarget(chat: {
    id: string;
    mode: string | null;
    metadata: unknown;
  }): Promise<boolean> {
    if (chat.mode !== "game") return false;
    const meta = parseMetadata(chat.metadata);
    const hasGameId = typeof meta.gameId === "string" && meta.gameId.trim().length > 0;
    return hasGameId || (await hasGameDeletePayload(chat.id));
  }

  async function checkDeleteTargets(
    rows: Array<{ id: string; mode: string | null; metadata: unknown }>,
    options: { force?: boolean },
    reason: string,
  ): Promise<ChatDeleteGuardResult> {
    if (options.force) return { allowed: true };
    for (const chat of rows) {
      if (await isProtectedGameDeleteTarget(chat)) {
        return { allowed: false, reason };
      }
    }
    return { allowed: true };
  }

  /**
   * `chatIds` scopes every messageId-keyed condition to the owning chats so the lazy store (#5592)
   * loads only those chat units instead of leasing each game table whole. Callers pass the chatIds
   * of the messages being removed (they read the rows first); omitting it leaves the conditions
   * unscoped.
   */
  async function deleteGameStateForMessages(messageIds: string[], chatIds?: string[]) {
    const ids = Array.from(new Set(messageIds.filter(Boolean)));
    if (ids.length === 0) return;
    const ownerChatIds = Array.from(new Set((chatIds ?? []).filter(Boolean)));
    // A game row whose chatId disagrees with its message's chat (corrupt
    // cross-chat ref) is skipped by the scoped form; the store-level cascade
    // accepts the same corner and such rows are cleaned when their unit loads.
    const chatScoped = (chatColumn: Parameters<typeof inArray>[0], condition: ReturnType<typeof inArray>) =>
      ownerChatIds.length > 0 ? and(condition, inArray(chatColumn, ownerChatIds)) : condition;

    const CHUNK = 500;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      const snapshots = await db
        .select({ id: gameStateSnapshots.id })
        .from(gameStateSnapshots)
        .where(chatScoped(gameStateSnapshots.chatId, inArray(gameStateSnapshots.messageId, chunk)));
      const snapshotIds = snapshots.map((row) => row.id).filter(Boolean);

      for (let j = 0; j < snapshotIds.length; j += CHUNK) {
        const snapshotChunk = snapshotIds.slice(j, j + CHUNK);
        await db
          .delete(gameCheckpoints)
          .where(chatScoped(gameCheckpoints.chatId, inArray(gameCheckpoints.snapshotId, snapshotChunk)));
      }
      await db
        .delete(gameCheckpoints)
        .where(chatScoped(gameCheckpoints.chatId, inArray(gameCheckpoints.messageId, chunk)));
      await db
        .delete(gameStateSnapshots)
        .where(chatScoped(gameStateSnapshots.chatId, inArray(gameStateSnapshots.messageId, chunk)));
      await db
        .delete(spatialContextSnapshots)
        .where(chatScoped(spatialContextSnapshots.chatId, inArray(spatialContextSnapshots.messageId, chunk)));
      await db
        .delete(gameEngineState)
        .where(chatScoped(gameEngineState.chatId, inArray(gameEngineState.messageId, chunk)));
      // A dice-pool row is the record of what one turn was dealt. Left behind after a
      // rewind it becomes the "latest" row the next turn refills from, so the chat would
      // resume from a queue belonging to a turn that no longer exists.
      await db.delete(gameDicePools).where(chatScoped(gameDicePools.chatId, inArray(gameDicePools.messageId, chunk)));
    }
  }

  /**
   * Cascade message deletions into agent-authored lorebook entries, so the "facts" of a deleted
   * turn don't go on steering later generations.
   *
   * Entries carry sourceMessageRefs ({ id, swipeIndex } of the turn their
   * CURRENT content was extracted from) and a depth-1 pre-write snapshot
   * (previousContent/previousSourceMessageRefs, taken on every agent rewrite).
   * For each agent-authored entry whose current refs mention a removed
   * message:
   *   - a snapshot whose own refs survive the batch → revert to it (an
   *     in-place rewrite is undone, like addSwipe's outgoing-swipe backfill);
   *   - otherwise → remove the entry: a keeper create has nothing to revert
   *     to, and lore whose source turn is gone must not steer prompts.
   * A snapshot whose refs are in the SAME batch is discarded first, so the
   * entry deletes instead of reverting to lore whose source is also gone.
   * Entries that never mention a removed message — and manual entries
   * (sourceAgentId NULL; a human edit takes ownership) — are untouched.
   *
   * Return removed IDs so callers can prune metadata after releasing the transaction.
   */
  async function cascadeAgentLorebookEntriesForMessages(messageIds: string[]): Promise<string[]> {
    const deletedIds = new Set(messageIds.filter(Boolean));
    if (deletedIds.size === 0) return [];
    return applyAgentLoreChanges((entry) => agentLoreCascadeChange(entry, (ref) => deletedIds.has(ref.id)));
  }

  /** Writes `changeFor` of each agent-authored entry (see agentLoreCascadeChange); returns the removed ids. */
  async function applyAgentLoreChanges(
    changeFor: (
      entry: AgentLoreProvenance,
    ) => ReturnType<typeof agentLoreCascadeChange> | ReturnType<typeof agentLoreSwipeRemovalChange>,
  ): Promise<string[]> {
    const candidates = await db
      .select({
        id: lorebookEntries.id,
        content: lorebookEntries.content,
        sourceMessageRefs: lorebookEntries.sourceMessageRefs,
        previousContent: lorebookEntries.previousContent,
        previousSourceMessageRefs: lorebookEntries.previousSourceMessageRefs,
        previousSourceAgentId: lorebookEntries.previousSourceAgentId,
        previousKeys: lorebookEntries.previousKeys,
        previousTag: lorebookEntries.previousTag,
        previousDescription: lorebookEntries.previousDescription,
      })
      .from(lorebookEntries)
      .where(isNotNull(lorebookEntries.sourceAgentId));

    const removed: string[] = [];
    for (const entry of candidates) {
      const change = changeFor(entry);
      if (!change) continue;
      if (change === "delete") {
        await db.delete(lorebookEntries).where(eq(lorebookEntries.id, entry.id));
        removed.push(entry.id);
      } else {
        await db
          .update(lorebookEntries)
          .set("content" in change ? { ...change, updatedAt: now() } : change)
          .where(eq(lorebookEntries.id, entry.id));
      }
    }
    return removed;
  }

  async function moveChatTimeForward(chatId: string, column: "lastMessageAt" | "updatedAt", time: string) {
    const earlier = or(isNull(chats[column]), lte(chats[column], time));
    await db
      .update(chats)
      .set({ [column]: time })
      .where(and(eq(chats.id, chatId), earlier));
  }

  async function readLatestMessageAt(chatId: string): Promise<string | null> {
    const rows = await db
      .select({ createdAt: messages.createdAt })
      .from(messages)
      .where(eq(messages.chatId, chatId))
      .orderBy(desc(messages.createdAt))
      .limit(1);
    return rows[0]?.createdAt ?? null;
  }

  async function refreshChatLastMessageAt(chatId: string): Promise<string | null> {
    const lastMessageAt = await readLatestMessageAt(chatId);
    await db.update(chats).set({ lastMessageAt }).where(eq(chats.id, chatId));
    // Every delete path comes through here: the chat lists' Messages count follows.
    await refreshChatMessageCounts(db, chatId);
    return lastMessageAt;
  }

  async function ensureChatLastMessageAtBackfilled() {
    if (chatLastMessageAtBackfilled) return;
    chatLastMessageAtBackfillPromise ??= (async () => {
      const chatRows = await db.select({ id: chats.id, lastMessageAt: chats.lastMessageAt }).from(chats);
      const missingChatIds = new Set(
        chatRows
          .filter((chat) => !isUsableTimestamp(chat.lastMessageAt))
          .map((chat) => chat.id)
          .filter((id): id is string => typeof id === "string" && id.length > 0),
      );
      if (missingChatIds.size === 0) {
        chatLastMessageAtBackfilled = true;
        return;
      }

      // Per-chat lookups instead of one global messages sweep: under lazy
      // chat units (#5592) the sweep would make every chat's messages
      // resident just to backfill the few legacy rows missing lastMessageAt,
      // while eq(chatId) loads only the chats that actually need it.
      for (const chatId of missingChatIds) {
        const lastMessageAt = await readLatestMessageAt(chatId);
        if (lastMessageAt === null) continue;
        await db.update(chats).set({ lastMessageAt }).where(eq(chats.id, chatId));
      }
      chatLastMessageAtBackfilled = true;
    })().finally(() => {
      chatLastMessageAtBackfillPromise = null;
    });
    await chatLastMessageAtBackfillPromise;
  }

  /**
   * Read the character-owned schedules for `characterIds`. The character card is
   * the single source of truth; chats only cache a resolved copy in
   * `metadata.characterSchedules`.
   *
   * Last week's schedule is returned as-is. Days are keyed by weekday, so it
   * still yields a usable routine, and dropping it here would both blank the
   * panel and hide the staleness from the `needsRefresh` signal that drives
   * regeneration — the schedule would then stay empty forever.
   */
  async function collectConversationSchedules(characterIds: string[]): Promise<CharacterSchedules> {
    const wanted = Array.from(new Set(characterIds));
    const collected: CharacterSchedules = {};
    if (wanted.length === 0) return collected;

    const rows = await characterStorage.getByIds(wanted);
    for (const row of rows) {
      const schedule = readCharacterSchedule(row.data);
      if (schedule) collected[row.id] = schedule;
    }

    return collected;
  }

  /**
   * "exclusive" when a card in the chat asks for its scoped regex scripts (see readCardScopedRegexMode) and the
   * chat's prompt preset would leave them off.
   */
  async function cardScopedRegexMode(characterIds: string[], promptPresetId: string | null | undefined) {
    const wanted = Array.from(new Set(characterIds));
    if (wanted.length === 0) return null;
    const rows = await characterStorage.getByIds(wanted);
    if (!rows.some((row) => readCardScopedRegexMode(row.data))) return null;
    if (promptPresetId) {
      const preset = (
        await db
          .select({ scopedRegexMode: promptPresets.scopedRegexMode })
          .from(promptPresets)
          .where(eq(promptPresets.id, promptPresetId))
      )[0];
      if (resolveScopedRegexMode(preset?.scopedRegexMode) !== "disabled") return null;
    }
    return "exclusive" as const;
  }

  /** Copy one chat-cached value onto a card that has no such extension yet. True when it was written. */
  async function hoistCardExtension(characterId: string, key: string, value: unknown): Promise<boolean> {
    try {
      const result = await characterStorage.updateExtensions(
        characterId,
        { [key]: value },
        { onlyMissingKeys: true, versionSource: "legacy-chat-hoist" },
      );
      return (result?.changedKeys.length ?? 0) > 0;
    } catch (error) {
      // An unreadable card stays as it is, the way the hoist always left it.
      if (!(error instanceof SyntaxError)) {
        logger.warn(error, "[chats] Could not hoist a chat-cached %s onto character %s", key, characterId);
        return false;
      }
      // Parse errors can quote private card text; log only a fixed category.
      logger.debug(
        {
          event: "storage.legacy-chat-hoist",
          characterId,
          key,
          errorCategory: "invalid-json",
          outcome: "skipped",
        },
        "Could not hoist a chat-cached value onto a card",
      );
      return false;
    }
  }

  /**
   * Legacy hoist: chats used to own `characterSchedules`. Copy any chat-cached
   * schedule up to a character that has none yet, so pre-existing routines
   * survive the move to character-owned storage. One-way and idempotent.
   */
  async function hoistLegacyChatSchedules(
    cachedSchedules: CharacterSchedules,
    activeCharacterIds: readonly string[],
  ): Promise<boolean> {
    const activeIds = new Set(activeCharacterIds);
    const characterIds = Object.keys(cachedSchedules).filter((characterId) => activeIds.has(characterId));
    if (characterIds.length === 0) return false;

    let hoisted = false;
    for (const characterId of characterIds) {
      const schedule = cachedSchedules[characterId];
      if (!isValidLegacySchedule(schedule)) continue;
      const didHoist = await hoistCardExtension(characterId, "conversationSchedule", schedule);
      hoisted ||= didHoist;
    }
    return hoisted;
  }

  /**
   * Legacy hoist for manual presence overrides, which used to be chat-scoped.
   * Only fills a card that has never carried an override, so a cleared override
   * (`null` on the card) is not resurrected by a stale chat cache.
   */
  async function hoistLegacyChatOverrides(
    cachedOverrides: unknown,
    activeCharacterIds: readonly string[],
  ): Promise<void> {
    if (!isRecord(cachedOverrides)) return;
    const activeIds = new Set(activeCharacterIds);
    const characterIds = Object.keys(cachedOverrides).filter((characterId) => activeIds.has(characterId));
    if (characterIds.length === 0) return;

    for (const characterId of characterIds) {
      const override = cachedOverrides[characterId];
      if (!isValidLegacyStatusOverride(override)) continue;
      await hoistCardExtension(characterId, "conversationStatusOverride", override);
    }
  }

  async function collectConversationPresence(
    characterIds: string[],
  ): Promise<{ schedules: CharacterSchedules; overrides: Record<string, ConversationStatusOverride | null> }> {
    const wanted = Array.from(new Set(characterIds));
    const schedules: CharacterSchedules = {};
    const overrides: Record<string, ConversationStatusOverride | null> = {};
    if (wanted.length === 0) return { schedules, overrides };
    const rows = await characterStorage.getByIds(wanted);
    for (const row of rows) {
      const schedule = readCharacterSchedule(row.data);
      if (schedule) schedules[row.id] = schedule;
      overrides[row.id] = readCharacterStatusOverride(row.data);
    }
    return { schedules, overrides };
  }

  async function cleanupChatGallery(chatId: string): Promise<void> {
    const chatGalleryFiles = await db
      .select({ filePath: chatImages.filePath })
      .from(chatImages)
      .where(eq(chatImages.chatId, chatId));

    await db.delete(chatImages).where(eq(chatImages.chatId, chatId));
    for (const image of chatGalleryFiles) {
      await unlinkGalleryFileIfUnreferenced({ db, filePath: image.filePath });
    }

    const localPathPrefix = `${chatId}/`;
    const hasSharedLocalFile = (
      await Promise.all(
        chatGalleryFiles
          .filter((image) => image.filePath.replace(/\\/g, "/").startsWith(localPathPrefix))
          .map((image) => galleryFileHasReferences(db, image.filePath)),
      )
    ).some(Boolean);
    if (!hasSharedLocalFile) await removeChatGalleryFolder(chatId);
  }

  async function removeChatDatabaseRecords(database: DB, chatId: string): Promise<string[]> {
    await database.delete(agentRuns).where(eq(agentRuns.chatId, chatId));
    await database.delete(agentMemory).where(eq(agentMemory.chatId, chatId));
    await database.delete(gameCheckpoints).where(eq(gameCheckpoints.chatId, chatId));
    await database.delete(gameStateSnapshots).where(eq(gameStateSnapshots.chatId, chatId));
    await database.delete(spatialContextSnapshots).where(eq(spatialContextSnapshots.chatId, chatId));
    await database.delete(gameEngineState).where(eq(gameEngineState.chatId, chatId));
    await database.delete(conversationCallMessages).where(eq(conversationCallMessages.chatId, chatId));
    await database.delete(conversationCallSessions).where(eq(conversationCallSessions.chatId, chatId));
    const storyboards = await database
      .select({ id: gameTurnStoryboards.id })
      .from(gameTurnStoryboards)
      .where(eq(gameTurnStoryboards.chatId, chatId));
    for (const storyboard of storyboards) {
      await database
        .delete(gameTurnStoryboardKeyframes)
        .where(eq(gameTurnStoryboardKeyframes.storyboardId, storyboard.id));
    }
    await database.delete(gameTurnStoryboards).where(eq(gameTurnStoryboards.chatId, chatId));
    await database.delete(gameSceneVideos).where(eq(gameSceneVideos.chatId, chatId));
    await database.delete(gameDicePools).where(eq(gameDicePools.chatId, chatId));
    await database.delete(gameWorldSnapshots).where(eq(gameWorldSnapshots.chatId, chatId));
    const galleryFiles = await database
      .select({ filePath: chatImages.filePath })
      .from(chatImages)
      .where(eq(chatImages.chatId, chatId));
    await database.delete(chatImages).where(eq(chatImages.chatId, chatId));
    await database.delete(chats).where(eq(chats.id, chatId));
    return galleryFiles.map((image) => image.filePath);
  }

  async function cleanupDeletedChatFiles(chatId: string, galleryFilePaths: string[]): Promise<void> {
    for (const filePath of galleryFilePaths) {
      try {
        await unlinkGalleryFileIfUnreferenced({ db, filePath });
      } catch (error) {
        logger.warn(error, "Failed to remove gallery file after deleting chat %s", chatId);
      }
    }

    const localPathPrefix = `${chatId}/`;
    const hasSharedLocalFile = (
      await Promise.all(
        galleryFilePaths
          .filter((filePath) => filePath.replace(/\\/g, "/").startsWith(localPathPrefix))
          .map(async (filePath) => {
            try {
              return await galleryFileHasReferences(db, filePath);
            } catch (error) {
              logger.warn(error, "Failed to check gallery references after deleting chat %s", chatId);
              return true;
            }
          }),
      )
    ).some(Boolean);
    const removals = [
      ...(hasSharedLocalFile ? [] : [() => removeChatGalleryFolder(chatId)]),
      () => removeChatGameSceneVideos(chatId),
    ];
    for (const remove of removals) {
      try {
        await remove();
      } catch (error) {
        logger.warn(error, "Failed to remove files after deleting chat %s", chatId);
      }
    }
  }

  /** The chats deleted together with this one (a group's branches share one deletedAt), or just it. */
  async function trashBatchOf(id: string) {
    const [chat] = await db.select().from(chats).where(eq(chats.id, id));
    if (!chat?.deletedAt) return [];
    if (!chat.groupId) return [chat];
    return db
      .select()
      .from(chats)
      .where(and(eq(chats.groupId, chat.groupId), eq(chats.deletedAt, chat.deletedAt)));
  }

  return {
    /** Every chat that isn't in Recently deleted. */
    async list() {
      await ensureChatLastMessageAtBackfilled();
      return db.select().from(chats).where(isNull(chats.deletedAt)).orderBy(desc(chats.updatedAt));
    },

    /** Every chat, Recently deleted ones too: for passes that keep stored references in step (renames, cleanups). */
    async listIncludingTrashed() {
      await ensureChatLastMessageAtBackfilled();
      return db.select().from(chats).orderBy(desc(chats.updatedAt));
    },

    /** Chats in Recently deleted, newest delete first. */
    async listTrashed() {
      return db.select().from(chats).where(isNotNull(chats.deletedAt)).orderBy(desc(chats.deletedAt));
    },

    /**
     * Move chats to Recently deleted. Their messages and everything else stay until they are purged. A partner chat
     * stops pointing at a trashed chat (the trashed chat keeps its own pointer, so a restore can relink them).
     */
    async trash(ids: string[], deletedAt = now()) {
      if (ids.length === 0) return;
      const rows = await db
        .select({ id: chats.id, connectedChatId: chats.connectedChatId })
        .from(chats)
        .where(and(inArray(chats.id, ids), isNull(chats.deletedAt)));
      for (const row of rows) {
        await db.update(chats).set({ deletedAt }).where(eq(chats.id, row.id));
        if (typeof row.connectedChatId === "string" && row.connectedChatId) {
          await db
            .update(chats)
            .set({ connectedChatId: null })
            .where(and(eq(chats.id, row.connectedChatId), eq(chats.connectedChatId, row.id)));
        }
      }
    },

    /**
     * Bring a chat back from Recently deleted, with the branches deleted together with it. A link to a partner
     * chat comes back when the partner is still there and not linked to another chat. Returns the restored ids.
     */
    async restoreTrashed(id: string): Promise<string[]> {
      const batch = await trashBatchOf(id);
      for (const chat of batch) {
        await db.update(chats).set({ deletedAt: null }).where(eq(chats.id, chat.id));
        const partnerId = typeof chat.connectedChatId === "string" ? chat.connectedChatId : null;
        if (!partnerId) continue;
        const [partner] = await db.select().from(chats).where(eq(chats.id, partnerId));
        if (partner && !partner.deletedAt && (!partner.connectedChatId || partner.connectedChatId === chat.id)) {
          await db.update(chats).set({ connectedChatId: chat.id }).where(eq(chats.id, partnerId));
        } else {
          await db.update(chats).set({ connectedChatId: null }).where(eq(chats.id, chat.id));
        }
      }
      return batch.map((chat) => chat.id);
    },

    /** Remove a chat in Recently deleted for good, with the branches deleted together with it. */
    async purgeTrashed(id: string): Promise<string[]> {
      const batch = await trashBatchOf(id);
      for (const chat of batch) await this.remove(chat.id);
      return batch.map((chat) => chat.id);
    },

    /** Remove chats that have been in Recently deleted longer than the retention period. Returns how many. */
    async purgeExpiredTrash(nowMs = Date.now()): Promise<number> {
      const cutoff = new Date(nowMs - MESSAGE_TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
      const expired = await db
        .select({ id: chats.id })
        .from(chats)
        .where(and(isNotNull(chats.deletedAt), lt(chats.deletedAt, cutoff)));
      for (const { id } of expired) await this.remove(id);
      return expired.length;
    },

    async listRecent(limit: number, offset = 0) {
      return db
        .select()
        .from(chats)
        .where(isNull(chats.deletedAt))
        .orderBy(desc(chats.updatedAt), desc(chats.id))
        .offset(Math.max(0, Math.floor(offset)))
        .limit(Math.max(1, Math.min(100, Math.floor(limit))));
    },

    async getById(id: string) {
      const rows = await db.select().from(chats).where(eq(chats.id, id));
      return rows[0] ?? null;
    },

    /**
     * Stored summary entry texts by chat, each chat's in order (#10629); only `chatId`'s when given. The table is not
     * lazy, so this reads memory and loads no chat's messages.
     */
    async summaryEntryTexts(chatId?: string): Promise<Map<string, string[]>> {
      const columns = {
        chatId: chatSummaryEntries.chatId,
        position: chatSummaryEntries.position,
        entry: chatSummaryEntries.entry,
      };
      const rows = chatId
        ? await db.select(columns).from(chatSummaryEntries).where(eq(chatSummaryEntries.chatId, chatId))
        : await db.select(columns).from(chatSummaryEntries);
      rows.sort((a, b) => a.position - b.position);
      const byChat = new Map<string, string[]>();
      for (const row of rows) {
        const texts = byChat.get(row.chatId);
        if (texts) texts.push(row.entry);
        else byChat.set(row.chatId, [row.entry]);
      }
      return byChat;
    },

    /** A chat's summary entries in stored order (#10629), with any still left in its metadata merged in. */
    async getSummaryEntries(chatId: string, metadata?: unknown, conn: DB = db): Promise<unknown[]> {
      const rows = await conn
        .select({ position: chatSummaryEntries.position, entry: chatSummaryEntries.entry })
        .from(chatSummaryEntries)
        .where(eq(chatSummaryEntries.chatId, chatId));
      const stored = rows
        .sort((a, b) => a.position - b.position)
        .flatMap((row) => {
          try {
            return [JSON.parse(row.entry) as unknown];
          } catch {
            return [];
          }
        });
      const left = metadata === undefined ? undefined : parseMetadata(metadata)[SUMMARY_ENTRIES_KEY];
      return Array.isArray(left) ? mergeSummaryEntryLists(stored, left) : stored;
    },

    /**
     * Replace a chat's summary entries (#10629). Writes nothing when they are unchanged. Resolves to whether it wrote;
     * the caller notifies listeners once its transaction has committed (`notifySummaryEntriesChanged`).
     */
    async replaceSummaryEntries(chatId: string, entries: readonly unknown[], conn: DB = db): Promise<boolean> {
      const next = entries.filter((entry) => entry !== undefined).map((entry) => JSON.stringify(entry));
      const rows = await conn
        .select({ position: chatSummaryEntries.position, entry: chatSummaryEntries.entry })
        .from(chatSummaryEntries)
        .where(eq(chatSummaryEntries.chatId, chatId));
      rows.sort((a, b) => a.position - b.position);
      if (rows.length === next.length && rows.every((row, index) => row.entry === next[index])) return false;
      // One transaction: a failed insert puts the old rows back, and two replacements never leave two lists.
      await conn.transaction(async () => {
        await conn.delete(chatSummaryEntries).where(eq(chatSummaryEntries.chatId, chatId));
        if (next.length > 0) {
          await conn
            .insert(chatSummaryEntries)
            .values(next.map((entry, position) => ({ id: newId(), chatId, position, entry })));
        }
      });
      return true;
    },

    /**
     * Settle the summary part of a chat row write: `incoming` is what the write carried (see `takeSummaryEntries`),
     * `left` what the stored row still held. A row never keeps the key, so entries left in it move to the rows here.
     * Run it in the same transaction as the row write (see `writeRowWithSummaryEntries`).
     */
    async writeSummaryEntries(
      chatId: string,
      incoming: unknown[] | null | undefined,
      left: unknown[] | null | undefined,
    ): Promise<boolean> {
      if (incoming !== undefined) return this.replaceSummaryEntries(chatId, incoming ?? []);
      if (left?.length)
        return this.replaceSummaryEntries(chatId, mergeSummaryEntryLists(await this.getSummaryEntries(chatId), left));
      return false;
    },

    /**
     * A chat row write that may settle summary entries (#10629). `incoming` is what the write carried (see
     * `takeSummaryEntries`); `rowHeldEntries` says the caller's copy of the row still held some. Then the entries and
     * the row are written in one transaction: a failure rolls both back, a flush never saves one without the other, and
     * two writers never interleave. Entries left in the row are read again inside it, since another writer may have
     * moved them meanwhile (a row never gets the key back, so a copy without it stays right). A write that leaves the
     * entries alone stays a plain row write, so settings saves pay nothing.
     */
    async writeRowWithSummaryEntries<T>(
      chatId: string,
      incoming: unknown[] | null | undefined,
      rowHeldEntries: boolean,
      writeRow: () => PromiseLike<T>,
    ): Promise<T> {
      if (incoming === undefined && !rowHeldEntries) return writeRow();
      let changed = false;
      const result = await db.transaction(async () => {
        const [row] = await db.select({ metadata: chats.metadata }).from(chats).where(eq(chats.id, chatId));
        changed = await this.writeSummaryEntries(chatId, incoming, takeSummaryEntries(parseMetadata(row?.metadata)));
        return writeRow();
      });
      if (changed) notifySummaryEntriesChanged(chatId);
      return result;
    },

    async create(
      input: Omit<CreateChatInput, "personaCharacterId"> & { personaCharacterId?: string | null },
      timestampOverrides?: TimestampOverrides | null,
    ) {
      const id = newId();
      const timestamp = resolveTimestamps(timestampOverrides);
      const recentConversation =
        input.mode === "conversation"
          ? (
              await db
                .select({ metadata: chats.metadata })
                .from(chats)
                .where(eq(chats.mode, "conversation"))
                .orderBy(desc(chats.updatedAt))
                .limit(1)
            )[0]
          : undefined;
      const conversationTimeZone = recentConversation
        ? resolveConversationTimeZone(parseMetadata(recentConversation.metadata))
        : undefined;
      const inheritedSchedules =
        input.mode === "conversation" ? await collectConversationSchedules(input.characterIds) : {};
      const appSettings = createAppSettingsStorage(db);
      const windowDefault = parseChatWindowDefault(await appSettings.get(getChatWindowDefaultSettingsKey(input.mode)));
      const metadata: MetadataPatch = {
        ...normalizeTranslatorSettings(await appSettings.get(TRANSLATOR_DEFAULTS_SETTINGS_KEY)),
        summary: null,
        tags: [],
        enableAgents: true,
        agentOverrides: {},
        activeAgentIds: [],
        activeToolIds: [],
        // Missing means a pre-window chat whose toolbar needs migrating; null selects the new defaults.
        windowLayout: null,
        ...windowDefault,
      };
      if (hasConversationSchedules(inheritedSchedules)) {
        metadata.conversationSchedulesEnabled = true;
        metadata.characterSchedules = inheritedSchedules;
        const scheduleWeekStart = firstScheduleWeekStart(inheritedSchedules);
        if (scheduleWeekStart) metadata.scheduleWeekStart = scheduleWeekStart;
      }
      if (conversationTimeZone) metadata.conversationTimeZone = conversationTimeZone;
      if (metadata.scopedRegexMode == null) {
        const cardRegexMode = await cardScopedRegexMode(input.characterIds, input.promptPresetId);
        if (cardRegexMode) metadata.scopedRegexMode = cardRegexMode;
      }
      // A chat from a New chat launcher is a draft until its setup finishes (see discard-unfinished-setup).
      if (input.setupPending) metadata.setupPending = true;
      await db.insert(chats).values({
        id,
        name: input.name,
        mode: input.mode,
        characterIds: JSON.stringify(input.characterIds),
        groupId: input.groupId ?? null,
        personaId: input.personaCharacterId ? null : (input.personaId ?? null),
        personaCharacterId: input.personaCharacterId ?? null,
        promptPresetId: input.promptPresetId,
        connectionId: input.connectionId,
        metadata: JSON.stringify(sealChatMetadataSecrets(metadata)),
        lastMessageAt: null,
        messageCount: 0,
        createdAt: timestamp.createdAt,
        updatedAt: timestamp.updatedAt,
      });
      return this.getById(id);
    },

    /**
     * Resolve this chat's presence state from the character cards, which own
     * both the schedule and the manual status override, and refresh the chat's
     * cached copies. Overrides resolve even when this chat has schedules
     * switched off — the opt-out is about routines, not manual availability.
     */
    async resolveConversationPresenceState(id: string): Promise<ConversationPresenceState> {
      const chat = await this.getById(id);
      if (!chat || chat.mode !== "conversation") return { schedules: {}, statusOverrides: {} };

      const meta = parseMetadata(chat.metadata);
      const characterIds = parseCharacterIds(chat.characterIds);

      if (meta.multiplayer || meta.multiplayerSetup === true) {
        const overrides = parseConversationStatusOverrides(meta.conversationStatusOverrides);
        return {
          schedules: await this.resolveConversationSchedules(id),
          statusOverrides: Object.fromEntries(Object.entries(overrides).filter(([key]) => characterIds.includes(key))),
        };
      }

      // Hoist before the opt-in gate, so a chat that is switched off does not
      // strand the only copy of a pre-existing schedule in its metadata.
      if (hasConversationSchedules(meta.characterSchedules)) {
        await hoistLegacyChatSchedules(meta.characterSchedules, characterIds);
      }
      if (isRecord(meta.conversationStatusOverrides) && Object.keys(meta.conversationStatusOverrides).length > 0) {
        await hoistLegacyChatOverrides(meta.conversationStatusOverrides, characterIds);
      }

      const presence = await collectConversationPresence(characterIds);
      const cardOverrides = presence.overrides;
      const statusOverrides: Record<string, ConversationStatusOverride> = {};
      for (const [characterId, override] of Object.entries(cardOverrides)) {
        if (override) statusOverrides[characterId] = override;
      }
      const cachedOverrides = isRecord(meta.conversationStatusOverrides)
        ? Object.fromEntries(Object.entries(meta.conversationStatusOverrides).filter(([, value]) => value != null))
        : {};
      if (!sameOverrides(cachedOverrides, statusOverrides)) {
        const staleKeys = isRecord(meta.conversationStatusOverrides)
          ? Object.keys(meta.conversationStatusOverrides).filter((key) => !(key in cardOverrides))
          : [];
        await this.patchMetadata(
          id,
          {
            conversationStatusOverrides: {
              ...cardOverrides,
              ...Object.fromEntries(staleKeys.map((key) => [key, null])),
            },
          },
          { touchUpdatedAt: false },
        );
      }

      const schedules = await this.resolveConversationSchedules(id);
      return { schedules, statusOverrides };
    },

    /** Schedule half of {@link resolveConversationPresenceState}. */
    async resolveConversationSchedules(id: string): Promise<CharacterSchedules> {
      const chat = await this.getById(id);
      if (!chat || chat.mode !== "conversation") return {};

      const meta = parseMetadata(chat.metadata);
      if (!areConversationSchedulesEnabled(meta)) return {};

      const characterIds = parseCharacterIds(chat.characterIds);
      const currentSchedules = hasConversationSchedules(meta.characterSchedules) ? meta.characterSchedules : {};

      // Shared rooms own their cached routines. Resolving one must neither read
      // a later private-card update nor hoist room changes back into that card.
      if (meta.multiplayer || meta.multiplayerSetup === true) {
        return Object.fromEntries(Object.entries(currentSchedules).filter(([key]) => characterIds.includes(key)));
      }

      // The character card is the source of truth; the chat map is a cache that
      // can be stale or hold a schedule the character has since replaced.
      const freshSchedules = await collectConversationSchedules(characterIds);
      const nextSchedules: CharacterSchedules = {};
      for (const characterId of characterIds) {
        const schedule = freshSchedules[characterId];
        if (schedule) nextSchedules[characterId] = schedule;
      }
      if (sameSchedules(currentSchedules, nextSchedules)) return currentSchedules;
      if (!hasConversationSchedules(nextSchedules)) {
        await this.patchMetadata(id, { characterSchedules: {}, scheduleWeekStart: null }, { touchUpdatedAt: false });
        return {};
      }
      const scheduleWeekStart = firstScheduleWeekStart(nextSchedules);
      await this.patchMetadata(
        id,
        {
          characterSchedules: nextSchedules,
          ...(scheduleWeekStart ? { scheduleWeekStart } : {}),
        },
        { touchUpdatedAt: false },
      );

      return nextSchedules;
    },

    async update(
      id: string,
      data: Partial<CreateChatInput> & { folderId?: string | null; sortOrder?: number },
      opts?: { tx?: Pick<DB, "select" | "update"> },
    ) {
      const conn = opts?.tx ?? db;
      const identityUpdate =
        data.personaId === undefined && data.personaCharacterId === undefined
          ? {}
          : data.personaCharacterId
            ? { personaId: null, personaCharacterId: data.personaCharacterId }
            : { personaId: data.personaId ?? null, personaCharacterId: null };
      await conn
        .update(chats)
        .set({
          ...(data.name !== undefined && { name: data.name }),
          ...(data.mode !== undefined && { mode: data.mode }),
          ...(data.characterIds !== undefined && { characterIds: JSON.stringify(data.characterIds) }),
          ...(data.groupId !== undefined && { groupId: data.groupId }),
          ...identityUpdate,
          ...(data.promptPresetId !== undefined && { promptPresetId: data.promptPresetId }),
          ...(data.connectionId !== undefined && { connectionId: data.connectionId }),
          ...(data.folderId !== undefined && { folderId: data.folderId }),
          ...(data.sortOrder !== undefined && { sortOrder: data.sortOrder }),
          updatedAt: now(),
        })
        .where(eq(chats.id, id));
      // Caller-level read; uses outer db so it reads committed state when no
      // tx is in flight, or the in-flight tx state when one is provided.
      const rows = await conn.select().from(chats).where(eq(chats.id, id));
      return rows[0] ?? null;
    },

    /**
     * A new reply that is not a new message (a regenerated swipe, a continued reply) is activity too: the chat's
     * last-activity time moves, so Recent lists order it as they would a new message (QC7 p5-10).
     */
    async markReplyActivity(id: string) {
      const rows = await db.select({ lastMessageAt: chats.lastMessageAt }).from(chats).where(eq(chats.id, id));
      if (!rows[0]) return;
      const timestamp = ensureTimestampAfter(now(), rows[0].lastMessageAt);
      await db.update(chats).set({ lastMessageAt: timestamp, updatedAt: timestamp }).where(eq(chats.id, id));
    },

    async touch(id: string, opts?: { tx?: Pick<DB, "select" | "update"> }) {
      const conn = opts?.tx ?? db;
      await conn.update(chats).set({ updatedAt: now() }).where(eq(chats.id, id));
      const rows = await conn.select().from(chats).where(eq(chats.id, id));
      return rows[0] ?? null;
    },

    /**
     * Set the folder assignment for a chat, propagating to every branch that
     * shares its groupId. The sidebar collapses each group to a single visible
     * row whose folder is read from whichever branch is currently the
     * representative — so when one branch is created or deleted and the rep
     * shifts, every branch must already carry the same folderId or the whole
     * tree falls back to Uncategorized.
     *
     * Sibling branches are updated without bumping updatedAt so categorizing
     * a chat doesn't silently reorder its branch history.
     */
    async setFolderForChat(chatId: string, folderId: string | null, opts?: { tx?: Pick<DB, "select" | "update"> }) {
      const conn = opts?.tx ?? db;
      const rows = await conn.select().from(chats).where(eq(chats.id, chatId));
      const chat = rows[0];
      if (!chat) return null;
      if (chat.groupId) {
        await conn.update(chats).set({ folderId }).where(eq(chats.groupId, chat.groupId));
        await conn.update(chats).set({ updatedAt: now() }).where(eq(chats.id, chatId));
      } else {
        await conn.update(chats).set({ folderId, updatedAt: now() }).where(eq(chats.id, chatId));
      }
      const updated = await conn.select().from(chats).where(eq(chats.id, chatId));
      return updated[0] ?? null;
    },

    /**
     * Archive or unarchive a chat. It applies to every branch that shares its groupId, as a folder does, because the
     * chat list shows a group as one row. updatedAt stays, so the chat keeps its place when it comes back.
     */
    async setArchivedForChat(chatId: string, archived: boolean) {
      const rows = await db.select().from(chats).where(eq(chats.id, chatId));
      const chat = rows[0];
      if (!chat) return null;
      const archivedAt = archived ? (chat.archivedAt ?? now()) : null;
      await db
        .update(chats)
        .set({ archivedAt })
        .where(chat.groupId ? eq(chats.groupId, chat.groupId) : eq(chats.id, chatId));
      const updated = await db.select().from(chats).where(eq(chats.id, chatId));
      return updated[0] ?? null;
    },

    /** List all chats belonging to a group. */
    async listByGroup(groupId: string, options: { includeTrashed?: boolean } = {}) {
      await ensureChatLastMessageAtBackfilled();
      return db
        .select()
        .from(chats)
        .where(and(eq(chats.groupId, groupId), options.includeTrashed ? undefined : isNull(chats.deletedAt)))
        .orderBy(desc(chats.updatedAt));
    },

    async canDeleteChat(id: string, options: { force?: boolean } = {}): Promise<ChatDeleteGuardResult> {
      const rows = await db
        .select({ id: chats.id, mode: chats.mode, metadata: chats.metadata })
        .from(chats)
        .where(eq(chats.id, id))
        .limit(1);
      return checkDeleteTargets(
        rows,
        options,
        "Refusing to hard-delete a game campaign without explicit confirmation.",
      );
    },

    async canDeleteGroup(groupId: string, options: { force?: boolean } = {}): Promise<ChatDeleteGuardResult> {
      const rows = await db
        .select({ id: chats.id, mode: chats.mode, metadata: chats.metadata })
        .from(chats)
        .where(eq(chats.groupId, groupId));
      return checkDeleteTargets(
        rows,
        options,
        "Refusing to hard-delete a game campaign group without explicit confirmation.",
      );
    },

    /**
     * Whole-blob metadata replace, outside the patch queue and NOT write-ordinal stamped (#5406).
     *
     * Most live callers pass `{ ...freshMeta, changedKey }`, so a key written through this path
     * keeps whatever ordinal it already had and reads as OLDER than it is. That is tolerable only
     * because every key a capability package can order against is reachable solely through the chat
     * metadata PATCH route, which goes through `patchMetadata`.
     *
     * The rule that follows: a key that becomes package-ordered must never be written here. Move
     * the write to `patchMetadata` rather than adding a caller on this path.
     *
     * The capability persistence host (`updateChatMetadata` / `updateChatActivity` in
     * capability-persistence.service.ts) writes whole metadata blobs the same unstamped way and is
     * in the same category: it carries the mirror through untouched rather than restamping.
     */
    async updateMetadata(id: string, metadata: Record<string, unknown>) {
      const room = currentRoomGeneration();
      if (room) {
        // A model/agent's old snapshot must never restore an ended room or overwrite its coordinator.
        return this.patchMetadata(id, () => metadata, {
          withSummaryEntries: Object.hasOwn(metadata, SUMMARY_ENTRIES_KEY),
        });
      }
      const stored = parseMetadata((await this.getById(id))?.metadata);
      const next = { ...metadata };
      const incoming = takeSummaryEntries(next);
      const rowHeldEntries = !!takeSummaryEntries(stored)?.length;
      await this.writeRowWithSummaryEntries(id, incoming, rowHeldEntries, () =>
        db
          .update(chats)
          .set({
            metadata: JSON.stringify(
              sealChatMetadataSecrets(next, hasChatMetadataSecretMask(metadata) ? stored : null),
            ),
            updatedAt: now(),
          })
          .where(eq(chats.id, id)),
      );
      return this.getById(id);
    },

    /**
     * Allocate the chat's next write ordinal (#5406) — the shared sequence behind both
     * `game_engine_state.writeOrdinal` and `metadata.metadataWriteOrdinals`. Returns null only
     * when the chat no longer exists.
     *
     * The read-and-bump runs inside the per-chat metadata patch queue so it serializes against
     * every other allocation, including the ones `patchMetadata` performs inline. Callers that
     * already hold that queue MUST pass `metadataQueueHeld` — the queue is not reentrant.
     * Callers holding a different per-chat lock (the experience-state write lock) may call this
     * directly: the lock order is always their-lock -> metadata-queue, never the reverse.
     *
     * The counter alone is not the floor: the metadata mirror can carry higher ordinals, see
     * `writeOrdinalFloor`.
     */
    async allocateWriteOrdinal(id: string, opts: { metadataQueueHeld?: boolean } = {}): Promise<number | null> {
      const allocate = async () => {
        const [row] = await db
          .select({ writeOrdinalCounter: chats.writeOrdinalCounter, metadata: chats.metadata })
          .from(chats)
          .where(eq(chats.id, id));
        if (!row) return null;
        const ordinal = nextWriteOrdinal(row.writeOrdinalCounter, parseMetadata(row.metadata));
        // Counter only — allocating an ordinal is not a user-visible chat edit, so it must not
        // reorder the chat list the way a touched updatedAt would.
        await db.update(chats).set({ writeOrdinalCounter: ordinal }).where(eq(chats.id, id));
        return ordinal;
      };
      return opts.metadataQueueHeld ? allocate() : withChatMetadataPatchQueue(id, allocate);
    },

    /**
     * Raise a chat's write-ordinal counter to at least `floor`, never lowering it (#5406).
     * Chat branching copies the source chat's metadata verbatim — mirror included — and its
     * engine rows with their ordinals, so the branch must also inherit a counter above all of
     * them, or its first allocation would sit below the values it just copied and invert the
     * ordering for the branch's whole life. Idempotent.
     *
     * Like its siblings this runs inside the per-chat metadata patch queue, so a caller that
     * already holds the queue MUST pass `metadataQueueHeld` — the queue is not reentrant and
     * would otherwise deadlock silently.
     */
    async raiseWriteOrdinalFloor(
      id: string,
      floor: number | null | undefined,
      opts: { metadataQueueHeld?: boolean } = {},
    ): Promise<void> {
      if (typeof floor !== "number" || !Number.isSafeInteger(floor) || floor <= 0) return;
      const raise = async () => {
        const [row] = await db
          .select({ writeOrdinalCounter: chats.writeOrdinalCounter })
          .from(chats)
          .where(eq(chats.id, id));
        if (!row) return;
        const current = row.writeOrdinalCounter;
        if (typeof current === "number" && current >= floor) return;
        await db.update(chats).set({ writeOrdinalCounter: floor }).where(eq(chats.id, id));
      };
      if (opts.metadataQueueHeld) await raise();
      else await withChatMetadataPatchQueue(id, raise);
    },

    async patchMetadata(
      id: string,
      patchOrUpdater: MetadataPatch | MetadataUpdater,
      opts: {
        touchUpdatedAt?: boolean;
        metadataQueueHeld?: boolean;
        allowRoomKeys?: readonly RoomMetadataKey[];
        /** Synchronous side effects after a successful row write, while the metadata queue is still held. */
        afterWrite?: (previous: MetadataPatch, saved: MetadataPatch, chatMode: string) => void;
        /**
         * Hand an updater `current` with the chat's summary entries (#10629), which the row no longer holds. An updater
         * that returns `summaryEntries` must set this: without it, it would rebuild them from an empty list.
         */
        withSummaryEntries?: boolean;
      } = {},
    ) {
      const applyPatch = async () => {
        const existing = await this.getById(id);
        if (!existing) return null;

        const current = parseMetadata(existing.metadata);
        const leftSummaryEntries = takeSummaryEntries(current);
        const room = currentRoomGeneration();
        if (room) {
          if (id !== room.chatId) throw new Error("Shared-room generation cannot modify another chat.");
          resolveRoomGenerationPolicy(id, current, [], room);
        }
        // #5406: fingerprint BEFORE the updater runs. `{ ...current }` is a shallow copy, so an
        // updater that mutates a nested value in place mutates `current`'s value too and the
        // post-hoc comparison would see two identical objects and skip the stamp.
        const before = typeof patchOrUpdater === "function" ? fingerprintMetadata(current) : null;
        const raw =
          typeof patchOrUpdater !== "function"
            ? patchOrUpdater
            : await patchOrUpdater(
                opts.withSummaryEntries
                  ? {
                      ...current,
                      [SUMMARY_ENTRIES_KEY]: await this.getSummaryEntries(id, {
                        [SUMMARY_ENTRIES_KEY]: leftSummaryEntries,
                      }),
                    }
                  : { ...current },
              );
        // A copy: the summary entries come off it, and a plain patch is the caller's object.
        const patch = { ...exclusiveMemoryRecallPatch(current, stripOrdinalMirrorKey(room ? { ...raw } : raw)) };
        if (room) {
          room.signal?.throwIfAborted();
          protectRoomMetadata(patch, opts.allowRoomKeys);
        }
        const incomingSummaryEntries = takeSummaryEntries(patch);
        if (incomingSummaryEntries !== undefined && typeof patchOrUpdater === "function" && !opts.withSummaryEntries) {
          throw new Error("A metadata updater that returns summaryEntries needs withSummaryEntries (#10629).");
        }
        const merged = mergeMetadataPatch(current, patch);
        // Explicitly detaching a pinned book resets its chat-local entry state.
        // Temporary exclusions retain it so disabling/re-enabling a book is reversible.
        if (Array.isArray(patch.activeLorebookIds) && Array.isArray(current.activeLorebookIds)) {
          const attachedBookIds = patch.activeLorebookIds;
          const removedBookIds = current.activeLorebookIds.filter((bookId) => !attachedBookIds.includes(bookId));
          if (removedBookIds.length > 0) {
            const entries = await db
              .select({ id: lorebookEntries.id })
              .from(lorebookEntries)
              .where(inArray(lorebookEntries.lorebookId, removedBookIds));
            const cleanup = lorebookEntryStateRemovalPatch(merged, new Set(entries.map((entry) => entry.id)));
            Object.assign(patch, cleanup);
            Object.assign(merged, cleanup);
          }
        }
        // #5406: allocate inline rather than through allocateWriteOrdinal — the queue is
        // already held here, and folding the counter into the same row update makes the stamp
        // and the counter bump one atomic write, so a crash can never leave a mirror entry
        // whose ordinal the counter never advanced past.
        const stamp = stampMetadataWriteOrdinals(existing.writeOrdinalCounter, current, merged, patch, before);
        applyOrdinalStamp(merged, stamp);

        await this.writeRowWithSummaryEntries(id, incomingSummaryEntries, !!leftSummaryEntries?.length, () =>
          db
            .update(chats)
            .set({
              metadata: JSON.stringify(sealChatMetadataSecrets(merged, current)),
              ...(stamp && { writeOrdinalCounter: stamp.ordinal }),
              ...(opts.touchUpdatedAt !== false && { updatedAt: now() }),
            })
            .where(eq(chats.id, id)),
        );
        opts.afterWrite?.(current, merged, existing.mode);
        return this.getById(id);
      };
      return opts.metadataQueueHeld ? applyPatch() : withChatMetadataPatchQueue(id, applyPatch);
    },

    /**
     * Patch metadata and the denormalized `characterIds` column together inside a single per-chat
     * critical section. Both columns are written in one row update under the same metadata patch queue
     * as `patchMetadata`, so a concurrent metadata-queued writer can neither interleave between the two
     * writes nor leave `characterIds` reflecting an older party than the queued-final metadata. The
     * updater receives the fresh metadata and returns the metadata patch plus the `characterIds` array
     * to mirror; the reloaded chat returned reflects both writes. Used by the game party handlers.
     */
    async patchMetadataWithCharacterIds(
      id: string,
      updater: (
        current: MetadataPatch,
      ) =>
        | { metadata: MetadataPatch; characterIds: string[] }
        | Promise<{ metadata: MetadataPatch; characterIds: string[] }>,
      opts: { touchUpdatedAt?: boolean; metadataQueueHeld?: boolean } = {},
    ) {
      const apply = async () => {
        const existing = await this.getById(id);
        if (!existing) return null;

        const current = parseMetadata(existing.metadata);
        const leftSummaryEntries = takeSummaryEntries(current);
        const room = currentRoomGeneration();
        if (room) {
          if (id !== room.chatId) throw new Error("Shared-room generation cannot modify another chat.");
          resolveRoomGenerationPolicy(id, current, [], room);
        }
        const before = fingerprintMetadata(current);
        const { metadata: raw, characterIds } = await updater({ ...current });
        const patch = { ...exclusiveMemoryRecallPatch(current, stripOrdinalMirrorKey(room ? { ...raw } : raw)) };
        if (takeSummaryEntries(patch) !== undefined) {
          throw new Error("Party updates cannot change summaryEntries (#10629).");
        }
        if (room) {
          if (characterIds.some((characterId) => !room.characterIds.includes(characterId)))
            throw new Error("The character is not approved for this room.");
          room.signal?.throwIfAborted();
          protectRoomMetadata(patch);
        }
        const merged = mergeMetadataPatch(current, patch);
        const stamp = stampMetadataWriteOrdinals(existing.writeOrdinalCounter, current, merged, patch, before);
        applyOrdinalStamp(merged, stamp);

        await this.writeRowWithSummaryEntries(id, undefined, !!leftSummaryEntries?.length, () =>
          db
            .update(chats)
            .set({
              metadata: JSON.stringify(sealChatMetadataSecrets(merged, current)),
              characterIds: JSON.stringify(characterIds),
              ...(stamp && { writeOrdinalCounter: stamp.ordinal }),
              ...(opts.touchUpdatedAt !== false && { updatedAt: now() }),
            })
            .where(eq(chats.id, id)),
        );
        return this.getById(id);
      };
      // The caller may already hold the queue (a checkpoint load takes it before opening the
      // transaction that also saves the world snapshot), and the queue is not reentrant.
      return opts.metadataQueueHeld ? apply() : withChatMetadataPatchQueue(id, apply);
    },

    async markAutonomousUnread(id: string, input?: { characterId?: string | null; count?: number }) {
      const timestamp = now();
      return this.patchMetadata(id, (current) => {
        const increment = Math.max(1, Math.floor(input?.count ?? 1));
        const currentCount = readUnreadCount(current.autonomousUnreadCount);
        const characterIds = new Set(readCharacterIds(current.autonomousUnreadCharacterIds));
        if (input?.characterId) characterIds.add(input.characterId);

        return {
          ...current,
          autonomousUnreadCount: currentCount + increment,
          autonomousUnreadCharacterIds: Array.from(characterIds),
          autonomousUnreadAt: timestamp,
        };
      });
    },

    async clearAutonomousUnread(id: string) {
      return this.patchMetadata(
        id,
        (current) => {
          if (
            current.autonomousUnreadCount === undefined &&
            current.autonomousUnreadCharacterIds === undefined &&
            current.autonomousUnreadAt === undefined &&
            current.autonomousExchangeRunsUnseen === undefined
          ) {
            return current;
          }

          // Opening the chat also lets paused Character Exchanges go on (#10835).
          return {
            autonomousUnreadCount: undefined,
            autonomousUnreadCharacterIds: undefined,
            autonomousUnreadAt: undefined,
            autonomousExchangeRunsUnseen: undefined,
          };
        },
        { touchUpdatedAt: false },
      );
    },

    async pruneLorebookChatMetadata(
      remove: (tx: DB) => Promise<string[]>,
      lorebookId?: string,
      options: { aroundTransaction?: <R>(run: () => Promise<R>) => Promise<R> } = {},
    ) {
      // Deletion and metadata cleanup roll back together.
      await withAllChatMetadataQueues(
        db,
        async (tx) => {
          const allChats = await db.select().from(chats);
          const removedEntryIds = new Set(await remove(tx));
          for (const chat of allChats) {
            const metadata = parseMetadata(chat.metadata);
            const hasBook =
              lorebookId &&
              ["activeLorebookIds", "excludedLorebookIds"].some(
                (key) => Array.isArray(metadata[key]) && metadata[key].includes(lorebookId),
              );
            if (!hasBook && Object.keys(lorebookEntryStateRemovalPatch(metadata, removedEntryIds)).length === 0)
              continue;

            await this.patchMetadata(
              chat.id,
              (current) => {
                const patch = lorebookEntryStateRemovalPatch(current, removedEntryIds);
                if (lorebookId) {
                  for (const key of ["activeLorebookIds", "excludedLorebookIds"]) {
                    if (Array.isArray(current[key])) patch[key] = current[key].filter((id) => id !== lorebookId);
                  }
                }
                return patch;
              },
              { metadataQueueHeld: true },
            );
          }
        },
        options.aroundTransaction,
      );
    },

    async remove(id: string) {
      const galleryFilePaths = await db.transaction((tx) => removeChatDatabaseRecords(tx, id));
      await cleanupDeletedChatFiles(id, galleryFilePaths);
    },

    /** Compare and remove inside one transaction so messages/settings cannot race cancellation. */
    async removeEmptySetupChat(
      id: string,
      initial: Pick<Chat, "id" | "createdAt" | "name" | "mode" | "connectionId" | "promptPresetId"> & {
        metadata: Record<string, unknown>;
        personaId?: string | null;
        personaCharacterId?: string | null;
        characterIds?: string[] | string | null;
      },
    ): Promise<boolean> {
      const initialCast = JSON.stringify(parseCharacterIds(initial.characterIds ?? []));
      const galleryFilePaths = await db.transaction(async (tx) => {
        const [chat] = await tx.select().from(chats).where(eq(chats.id, id)).limit(1);
        if (
          !chat ||
          initial.id !== id ||
          chat.createdAt !== initial.createdAt ||
          chat.name !== initial.name ||
          chat.mode !== initial.mode ||
          chat.connectionId !== initial.connectionId ||
          (chat.personaId ?? null) !== (initial.personaId ?? null) ||
          (chat.personaCharacterId ?? null) !== (initial.personaCharacterId ?? null) ||
          JSON.stringify(parseCharacterIds(chat.characterIds)) !== initialCast ||
          chat.groupId ||
          chat.folderId ||
          chat.connectedChatId ||
          chat.sortOrder ||
          !isDeepStrictEqual(parseMetadata(chat.metadata), JSON.parse(JSON.stringify(initial.metadata)))
        )
          return null;
        // The wizard auto-selects the built-in prompt preset without user input.
        if (chat.promptPresetId !== initial.promptPresetId) {
          if (initial.promptPresetId || !chat.promptPresetId) return null;
          const [preset] = await tx
            .select()
            .from(promptPresets)
            .where(eq(promptPresets.id, chat.promptPresetId))
            .limit(1);
          if (preset?.isDefault !== "true") return null;
        }
        // Empty means no durable content, including imported memory or restorable deleted messages.
        if (chat.mode === "game" ? await isProtectedGameDeleteTarget(chat) : await hasGameDeletePayload(id))
          return null;
        for (const table of [memoryChunks, agentMemory, messageTrash, chatSummaryEntries]) {
          const rows = await tx.select({ id: table.id }).from(table).where(eq(table.chatId, id)).limit(1);
          if (rows.length) return null;
        }
        return removeChatDatabaseRecords(tx, id);
      });
      if (!galleryFilePaths) return false;
      await cleanupDeletedChatFiles(id, galleryFilePaths);
      return true;
    },

    /**
     * Removes a New chat whose setup never finished, checking and deleting in one transaction so a message that
     * lands meanwhile is never deleted with it. "kept" means it has something worth keeping (a message the player
     * wrote, a built game, memories, restorable deleted messages, a link to another chat); "none" means it is not a
     * draft this call may remove. A draft kept for later ("Setup not finished"), or one whose setup marked choices in
     * it (`setupHasInput`), is removed only by the player's own Discard (`explicit`).
     */
    async removeUnfinishedSetupChat(id: string, options: { explicit: boolean }): Promise<"deleted" | "kept" | "none"> {
      let outcome: "deleted" | "kept" | "none" = "none";
      const galleryFilePaths = await db.transaction(async (tx) => {
        const [chat] = await tx.select().from(chats).where(eq(chats.id, id)).limit(1);
        if (!chat) return null;
        const meta = parseMetadata(chat.metadata);
        const pending = meta.setupPending === true;
        const keptForLater = meta.setupUnfinished === true;
        if (!options.explicit && (!pending || meta.setupHasInput === true)) return null;
        if (!pending && !keptForLater) return null;
        outcome = "kept";
        const status = typeof meta.gameSessionStatus === "string" ? meta.gameSessionStatus : null;
        if (chat.mode === "game" && status && status !== "setup") return null;
        if (chat.groupId || chat.connectedChatId) return null;
        const written = await tx
          .select({ id: messages.id })
          .from(messages)
          .where(
            chat.mode === "game" ? eq(messages.chatId, id) : and(eq(messages.chatId, id), eq(messages.role, "user")),
          )
          .limit(1);
        if (written.length) return null;
        for (const table of [memoryChunks, agentMemory, messageTrash]) {
          const rows = await tx.select({ id: table.id }).from(table).where(eq(table.chatId, id)).limit(1);
          if (rows.length) return null;
        }
        outcome = "deleted";
        return removeChatDatabaseRecords(tx, id);
      });
      if (galleryFilePaths) await cleanupDeletedChatFiles(id, galleryFilePaths);
      return outcome;
    },

    /** Atomically remove a marked Roleplay DM thread only while it is still empty. */
    async removeEmptyRoleplayDmChat(id: string): Promise<boolean> {
      const galleryFilePaths = await db.transaction(async (tx) => {
        const rows = await tx.select().from(chats).where(eq(chats.id, id)).limit(1);
        const chat = rows[0];
        if (!chat) return null;
        const metadata = parseMetadata(chat.metadata);
        if (metadata.roleplayDmThread !== true && typeof metadata.dmOriginChatId !== "string") return null;
        const existingMessages = await tx
          .select({ id: messages.id })
          .from(messages)
          .where(eq(messages.chatId, id))
          .limit(1);
        if (existingMessages.length > 0) return null;
        return removeChatDatabaseRecords(tx, id);
      });
      if (!galleryFilePaths) return false;
      await cleanupDeletedChatFiles(id, galleryFilePaths);
      return true;
    },

    /** Delete all chats in a group (all branches). */
    async removeGroup(groupId: string) {
      const groupChats = await db.select({ id: chats.id }).from(chats).where(eq(chats.groupId, groupId));
      for (const chat of groupChats) {
        await db.delete(agentRuns).where(eq(agentRuns.chatId, chat.id));
        await db.delete(agentMemory).where(eq(agentMemory.chatId, chat.id));
        await db.delete(gameCheckpoints).where(eq(gameCheckpoints.chatId, chat.id));
        await db.delete(gameStateSnapshots).where(eq(gameStateSnapshots.chatId, chat.id));
        await db.delete(spatialContextSnapshots).where(eq(spatialContextSnapshots.chatId, chat.id));
        await db.delete(gameEngineState).where(eq(gameEngineState.chatId, chat.id));
        await db.delete(conversationCallMessages).where(eq(conversationCallMessages.chatId, chat.id));
        await db.delete(conversationCallSessions).where(eq(conversationCallSessions.chatId, chat.id));
        const storyboards = await db
          .select({ id: gameTurnStoryboards.id })
          .from(gameTurnStoryboards)
          .where(eq(gameTurnStoryboards.chatId, chat.id));
        for (const storyboard of storyboards) {
          await db
            .delete(gameTurnStoryboardKeyframes)
            .where(eq(gameTurnStoryboardKeyframes.storyboardId, storyboard.id));
        }
        await db.delete(gameTurnStoryboards).where(eq(gameTurnStoryboards.chatId, chat.id));
        await db.delete(gameSceneVideos).where(eq(gameSceneVideos.chatId, chat.id));
        await db.delete(gameDicePools).where(eq(gameDicePools.chatId, chat.id));
        await db.delete(gameWorldSnapshots).where(eq(gameWorldSnapshots.chatId, chat.id));
        await cleanupChatGallery(chat.id);
        await removeChatGameSceneVideos(chat.id);
      }

      await db.delete(chats).where(eq(chats.groupId, groupId));
    },

    // Messages

    /** When the user last wrote in a chat (ISO), or null. A Conversation following a Roleplay's time counts it as contact. */
    async latestUserMessageAt(chatId: string): Promise<string | null> {
      const rows = await db
        .select({ createdAt: messages.createdAt })
        .from(messages)
        .where(and(eq(messages.chatId, chatId), eq(messages.role, "user")))
        .orderBy(desc(messages.createdAt))
        .limit(1);
      return rows[0]?.createdAt ?? null;
    },

    async lastContactByCharacter(chatId: string): Promise<Record<string, string>> {
      // Aggregate in JS because the file-native query builder intentionally
      // exposes only row selection, filtering, ordering, and pagination.
      // created_at is a TEXT (ISO) column, so lexicographic `>` is chronological.
      const rows = await db
        .select({
          characterId: messages.characterId,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(and(eq(messages.chatId, chatId), isNotNull(messages.characterId)));
      const result: Record<string, string> = {};
      for (const row of rows) {
        const characterId = row.characterId;
        const createdAt = row.createdAt;
        if (!characterId || !createdAt) continue;
        if (!result[characterId] || createdAt > result[characterId]) {
          result[characterId] = createdAt;
        }
      }
      return result;
    },

    async countMessages(chatId: string): Promise<number> {
      const count = await db.count(messages, eq(messages.chatId, chatId));
      // The open chat counts itself: a list count that drifted (a write path that missed it) is put right here.
      const rows = await db
        .select({ messageCount: chats.messageCount })
        .from(chats)
        .where(eq(chats.id, chatId))
        .limit(1);
      if (rows[0] && rows[0].messageCount !== count) await refreshChatMessageCounts(db, chatId);
      return count;
    },

    async hasGameDeletePayload(chatId: string): Promise<boolean> {
      return hasGameDeletePayload(chatId);
    },

    /** Each message's id, role and speaker for these chats, in transcript order, without its text. */
    async listMessageOutlines(chatIds: string[]) {
      if (chatIds.length === 0) return [];
      return db
        .select({
          id: messages.id,
          chatId: messages.chatId,
          role: messages.role,
          characterId: messages.characterId,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(inArray(messages.chatId, chatIds))
        .orderBy(messages.createdAt, messages.id);
    },

    async getMessageContents(ids: string[]) {
      const rows = ids.length
        ? await db
            .select({ id: messages.id, content: messages.content, extra: messages.extra })
            .from(messages)
            .where(inArray(messages.id, ids))
        : [];
      return new Map(rows.map((row) => [row.id, row]));
    },

    /** Call while holding the edited question's patch queue. Only the confirmed replies may follow it. */
    async matchesMariTurn(chatId: string, questionId: string, replyIds: readonly string[]) {
      const rows = await db
        .select({ id: messages.id, role: messages.role, characterId: messages.characterId })
        .from(messages)
        .where(eq(messages.chatId, chatId))
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(replyIds.length + 1);
      return (
        rows[replyIds.length]?.id === questionId &&
        replyIds.every((id, index) => {
          const row = rows[replyIds.length - 1 - index];
          return row?.id === id && row.role === "assistant" && row.characterId === PROFESSOR_MARI_ID;
        })
      );
    },

    async listMessages(chatId: string) {
      const rows = await db
        .select()
        .from(messages)
        .where(eq(messages.chatId, chatId))
        .orderBy(messages.createdAt, messages.id);
      const decorated = rows.map((m, index) => ({ ...m, rowid: index + 1 }));
      const countMap = await countSwipesByMessageId(
        db,
        decorated.map((m) => m.id),
      );
      return decorated.map((m) => ({ ...m, swipeCount: countMap.get(m.id) ?? 0 }));
    },

    /**
     * Paginated: returns the latest `limit` messages (optionally before a cursor). It reads committed rows
     * without queueing behind an open transaction or a disk flush in progress; that wait held a Game chat's
     * first page (#10105). A transaction that later rolls back never shows in a page or rejects its cursor.
     * ponytail: like listMessages and countMessages, it is not one snapshot, so a write that lands between
     * its steps can shift rowid. If a caller ever needs exact rowids, count and read the page in one
     * synchronous pass.
     */
    async listMessagesPaginated(chatId: string, limit: number, before?: string) {
      const cursor = parseMessageCursor(before);
      if (before && !cursor) throw new InvalidMessageCursorError();
      return db.readCommitted(async () => {
        const chatCondition = eq(messages.chatId, chatId);
        const cursorBoundary = cursor
          ? or(
              lt(messages.createdAt, cursor.createdAt),
              and(eq(messages.createdAt, cursor.createdAt), lt(messages.id, cursor.id)),
            )
          : undefined;
        if (
          cursor &&
          (await db.count(
            messages,
            and(chatCondition, eq(messages.createdAt, cursor.createdAt), eq(messages.id, cursor.id)),
          )) !== 1
        ) {
          throw new InvalidMessageCursorError();
        }
        const pageCondition = cursorBoundary ? and(chatCondition, cursorBoundary) : chatCondition;
        const upperRowid = await db.count(messages, pageCondition);
        const rowsDescending = await db
          .select()
          .from(messages)
          .where(pageCondition)
          .orderBy(desc(messages.createdAt), desc(messages.id))
          .limit(Math.max(1, Math.floor(limit)));
        const reversed = rowsDescending.reverse().map((message, index) => ({
          ...message,
          rowid: upperRowid - rowsDescending.length + index + 1,
        }));
        const countMap = await countSwipesByMessageId(
          db,
          reversed.map((m) => m.id),
        );
        return reversed.map((m) => ({ ...m, swipeCount: countMap.get(m.id) ?? 0 }));
      });
    },

    /** The newest shown messages, without cursors or swipe metadata. With `wordlessAnchors`, also the hidden anchors
     *  of Game turns that stopped while still thinking, so a room can say such a turn told nothing (their content is
     *  never shown). Those anchors don't count toward `limit`: only the ones among the shown messages kept are
     *  added. */
    async listMessagePreviews(chatId: string, limit: number, options: { wordlessAnchors?: boolean } = {}) {
      const max = Math.max(1, Math.floor(limit));
      const rows = await db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.chatId, chatId),
            ne(messages.role, "system"),
            stringIsNonBlank(messages.content),
            jsonFlagsNotTrue(messages.extra, ["hiddenFromUser", "commandOnly"]),
          ),
        )
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(max);
      rows.reverse();
      if (!options.wordlessAnchors) return rows;
      // A full window starts at its oldest shown row; an anchor before it belongs to history that was cut.
      const oldest = rows.length === max ? rows[0] : undefined;
      const shown = new Set(rows.map((row) => row.id));
      const anchors = (
        await db
          .select()
          .from(messages)
          .where(
            and(
              eq(messages.chatId, chatId),
              ne(messages.role, "system"),
              like(messages.extra, '%"gameBrokenTurn":"wordless"%'),
              oldest ? gte(messages.createdAt, oldest.createdAt) : undefined,
            ),
          )
          .orderBy(desc(messages.createdAt), desc(messages.id))
          .limit(max)
      ).filter((row) => !shown.has(row.id));
      if (!anchors.length) return rows;
      // The same order the query gives (createdAt, then id, both compared as the database compares them).
      return [...rows, ...anchors].sort((a, b) => compareValues(a.createdAt, b.createdAt) || compareValues(a.id, b.id));
    },

    async getMessage(id: string) {
      const rows = await db.select().from(messages).where(eq(messages.id, id));
      return rows[0] ?? null;
    },

    /** The time for a message that is saved later (#12184): after all there are now, before the next one. */
    async reserveMessageTime(chatId: string, candidate: string): Promise<string> {
      const chat = await this.getById(chatId);
      const time = ensureTimestampAfter(candidate, chat?.lastMessageAt);
      await moveChatTimeForward(chatId, "lastMessageAt", time);
      return time;
    },

    async createMessage(input: CreateMessageInput, timestampOverrides?: TimestampOverrides | null) {
      const prepare = input.role === "user" ? await userRoleplayPreparer(input.chatId) : null;
      const prepared = prepare?.(input.content, input.extra);
      const content = prepared?.content ?? input.content;
      const extra = withUserDisplayRegexFlag(input.role, prepared?.extra ?? parseJsonRecord(input.extra));
      const id = newId();
      const resolvedTimestamp = resolveTimestamps(timestampOverrides).createdAt;
      const explicitTimestamp = normalizeTimestampOverrides(timestampOverrides)?.createdAt;
      const chatRows = await db
        .select({ lastMessageAt: chats.lastMessageAt })
        .from(chats)
        .where(eq(chats.id, input.chatId))
        .limit(1);
      const timestamp = explicitTimestamp
        ? resolvedTimestamp
        : ensureTimestampAfter(resolvedTimestamp, chatRows[0]?.lastMessageAt);
      await db.insert(messages).values({
        id,
        chatId: input.chatId,
        role: input.role,
        characterId: input.characterId,
        content,
        activeSwipeIndex: 0,
        extra: JSON.stringify({
          ...extra,
          displayText: null,
          isGenerated: input.role !== "user",
          tokenCount: null,
          generationInfo: null,
        }),
        createdAt: timestamp,
      });
      // Create the initial swipe (index 0)
      await db.insert(messageSwipes).values({
        id: newId(),
        messageId: id,
        index: 0,
        content,
        extra: JSON.stringify(extra),
        createdAt: timestamp,
      });
      if (explicitTimestamp) {
        // A message placed above a newer one (an answer saved late, #12184) is not the chat's latest activity.
        await moveChatTimeForward(input.chatId, "lastMessageAt", timestamp);
        await moveChatTimeForward(input.chatId, "updatedAt", timestamp);
      } else {
        await db
          .update(chats)
          .set({ lastMessageAt: timestamp, updatedAt: timestamp })
          .where(eq(chats.id, input.chatId));
      }
      await bumpChatMessageCount(db, input.chatId);
      // Writing in the chat lets Character Exchanges that hit their cap go on (#10835). Every live user message
      // comes through here, whichever route sent it.
      // The count is read inside the metadata queue: an opener saved just before this message must not survive the
      // reset. Not awaited, because some callers save messages while they hold that queue and would wait on
      // themselves. The message is already saved, so a failed reset only logs: throwing here would invite a retry
      // that saves it twice.
      if (input.role === "user") {
        void this.patchMetadata(
          input.chatId,
          // The key stays in a literal so the metadata-namespace guard can read it.
          (current) => ({
            autonomousExchangeRunsSinceUserMessage: hasExchangeRunsSinceUserMessage(current)
              ? undefined
              : current.autonomousExchangeRunsSinceUserMessage,
          }),
          { touchUpdatedAt: false },
        ).catch((error: unknown) => {
          logger.warn(error, "[chats] Failed to reset Character Exchange runs for chat %s", input.chatId);
        });
      }
      return this.getMessage(id);
    },

    /**
     * Bulk-insert messages in a single transaction. Much faster than one-by-one
     * createMessage calls (especially on Windows/NTFS where each transaction fsync is expensive).
     *
     * Callers may pass `createdAt`, message `extra`, `activeSwipeIndex`,
     * and either the first swipe's `swipeExtra` or the full `swipes` list
     * when cloning/importing existing transcripts so attachments, persona
     * snapshots, hidden context flags, alternate swipes, and original
     * timestamps survive the copy.
     *
     * Returns the created message IDs in input order and updates chat.updatedAt once after the batch.
     */
    async createMessagesBatch(
      chatId: string,
      inputs: Array<
        Omit<CreateMessageInput, "chatId"> & {
          createdAt?: string | null;
          extra?: unknown;
          activeSwipeIndex?: number;
          swipeExtra?: unknown;
          swipes?: Array<{
            index: number;
            content: string;
            extra?: unknown;
            createdAt?: string | null;
          }>;
        }
      >,
      timestampOverrides?: TimestampOverrides | null,
    ) {
      if (inputs.length === 0) return [];
      const prepareUser = inputs.some((input) => input.role === "user") ? await userRoleplayPreparer(chatId) : null;
      const msgRows: (typeof messages.$inferInsert)[] = [];
      const swipeRows: (typeof messageSwipes.$inferInsert)[] = [];
      const createdIds: string[] = [];
      const batchTimestamps = resolveTimestamps(timestampOverrides);
      const baseTime = Date.parse(batchTimestamps.createdAt);
      const safeBaseTime = Number.isNaN(baseTime) ? Date.now() : baseTime;
      const createdTimestamps: string[] = [];

      for (let idx = 0; idx < inputs.length; idx++) {
        const input = inputs[idx]!;
        const id = newId();
        createdIds.push(id);
        const explicitTimestamp = normalizeTimestampOverrides({
          createdAt: input.createdAt,
          updatedAt: input.createdAt,
        })?.createdAt;
        const timestamp = explicitTimestamp ?? new Date(safeBaseTime + idx).toISOString();
        createdTimestamps.push(timestamp);
        const fallbackExtra = {
          displayText: null,
          isGenerated: input.role !== "user",
          tokenCount: null,
          generationInfo: null,
        };
        const prepared = input.role === "user" ? prepareUser?.(input.content, input.extra ?? fallbackExtra) : null;
        msgRows.push({
          id,
          chatId,
          role: input.role,
          characterId: input.characterId,
          content: prepared?.content ?? input.content,
          activeSwipeIndex: input.activeSwipeIndex ?? 0,
          extra: serializeJsonField(prepared?.extra ?? input.extra, fallbackExtra),
          createdAt: timestamp,
        });
        const inputSwipes = input.swipes?.length
          ? [...input.swipes].sort((a, b) => a.index - b.index)
          : [
              {
                index: 0,
                content: input.content,
                extra: input.swipeExtra,
                createdAt: timestamp,
              },
            ];
        for (const swipe of inputSwipes) {
          const preparedSwipe =
            input.role === "user"
              ? prepareUser?.(
                  swipe.content,
                  swipe.index === (input.activeSwipeIndex ?? 0)
                    ? { ...parseJsonRecord(swipe.extra), ...parseJsonRecord(input.extra) }
                    : swipe.extra,
                )
              : null;
          swipeRows.push({
            id: newId(),
            messageId: id,
            index: swipe.index,
            content: preparedSwipe?.content ?? swipe.content,
            extra: serializeJsonField(preparedSwipe?.extra ?? swipe.extra, {}),
            createdAt: normalizeTimestampOverrides({ createdAt: swipe.createdAt })?.createdAt ?? timestamp,
          });
        }
      }

      const lastTimestamp = latestTrustedTimestamp(createdTimestamps) ?? batchTimestamps.updatedAt;

      // Batch large imports to bound the amount of work performed per write.
      const CHUNK = 500;
      for (let i = 0; i < msgRows.length; i += CHUNK) {
        await db.insert(messages).values(msgRows.slice(i, i + CHUNK));
      }
      for (let i = 0; i < swipeRows.length; i += CHUNK) {
        await db.insert(messageSwipes).values(swipeRows.slice(i, i + CHUNK));
      }
      await db
        .update(chats)
        .set({ lastMessageAt: lastTimestamp, updatedAt: lastTimestamp })
        .where(eq(chats.id, chatId));
      await refreshChatMessageCounts(db, chatId);
      return createdIds;
    },

    /** Save the response receipt and its reversible predecessor edit as one durable write. */
    async commitRoleplayInterruption(args: {
      messageId: string;
      swipeIndex: number;
      extraUpdate: Record<string, unknown>;
      target: { id: string; activeSwipeIndex: number; content: string } | null;
      signal?: AbortSignal;
    }) {
      return withInterruptionQueue(
        [args.messageId],
        async (locked) => {
          const owner = await readMessage(args.messageId);
          if (!owner || owner.activeSwipeIndex !== args.swipeIndex)
            throw new RoleplayInterruptionConflictError("The response changed before its interruption could be saved.");
          const chat = await db.select().from(chats).where(eq(chats.id, owner.chatId)).limit(1);
          const activity = getRoleplayCommandActivity(args.extraUpdate).map((item) => ({ ...item }));
          let interruptedMessage: MessageRow | null = null;
          let attempted = false;
          for (const item of activity) {
            if (item.command.type !== "interrupt" || item.error || item.deleted || item.interruption) continue;
            try {
              if (args.signal?.aborted)
                throw new RoleplayInterruptionConflictError(
                  "Interruption was not applied because generation was cancelled.",
                );
              if (attempted)
                throw new RoleplayInterruptionConflictError("Only one interruption is allowed per response.");
              attempted = true;
              if (chat[0]?.mode !== "roleplay" || owner.role !== "assistant")
                throw new RoleplayInterruptionConflictError(
                  "Interruptions are only available for Roleplay character responses.",
                );
              const target = await precedingActualMessage(owner);
              if (
                !args.target ||
                !target ||
                target.id !== args.target.id ||
                target.activeSwipeIndex !== args.target.activeSwipeIndex ||
                target.content !== args.target.content
              )
                throw new RoleplayInterruptionConflictError(
                  "The preceding message changed before the interruption was saved.",
                );
              const targetExtra = parseJsonRecord(target.extra);
              if (
                targetExtra.hiddenFromAI === true ||
                (Array.isArray(targetExtra.hiddenFromAICharacterIds) &&
                  (owner.characterId
                    ? targetExtra.hiddenFromAICharacterIds.includes(owner.characterId)
                    : targetExtra.hiddenFromAICharacterIds.length > 0))
              )
                throw new RoleplayInterruptionConflictError("The preceding message is hidden from this character.");
              const prepared = prepareRoleplayInterruption(target.content, item.command.part);
              if (!prepared.ok) throw new RoleplayInterruptionConflictError(prepared.error);
              const swipe = (await readSwipes(target.id)).find((row) => row.index === target.activeSwipeIndex);
              if (!swipe || swipe.content !== target.content)
                throw new RoleplayInterruptionConflictError("The preceding message's swipe changed.");
              const receipt: Interruption = {
                targetMessageId: target.id,
                targetSwipeIndex: target.activeSwipeIndex,
                targetSwipeId: swipe.id,
                originalContent: target.content,
                interruptedContent: prepared.content,
              };
              interruptedMessage = await changeInterruptionTarget(owner, receipt, false, locked, args.signal);
              item.interruption = receipt;
            } catch (error) {
              if (!(error instanceof RoleplayInterruptionConflictError)) throw error;
              item.error = error.message;
            }
          }
          await writeOwnerExtra(owner, args.swipeIndex, { ...args.extraUpdate, roleplayCommandActivity: activity });
          return { message: await readMessage(owner.id), interruptedMessage };
        },
        args.target ? [args.target.id] : [],
      );
    },

    async restoreRoleplayInterruption(
      messageId: string,
      options: { swipeIndex?: number; activityIndex?: number; permanent?: boolean } = {},
    ) {
      return withInterruptionQueue([messageId], async (locked) => {
        const owner = await readMessage(messageId);
        if (!owner) return { message: null, restoredMessages: [] };
        if (options.swipeIndex !== undefined && options.swipeIndex !== owner.activeSwipeIndex)
          throw new RoleplayInterruptionConflictError("The selected response swipe changed.");
        const activity = getRoleplayCommandActivity(parseJsonRecord(owner.extra)).map((item) => ({ ...item }));
        const restoredMessages: MessageRow[] = [];
        for (let index = 0; index < activity.length; index++) {
          if (options.activityIndex !== undefined && options.activityIndex !== index) continue;
          const item = activity[index]!;
          const receipt = readRoleplayInterruption(item.interruption);
          if (item.command.type !== "interrupt" || !receipt || item.error || item.deleted || receipt.restored) continue;
          const restored = await changeInterruptionTarget(owner, receipt, true, locked);
          if (restored) restoredMessages.push(restored);
          if (options.permanent) {
            const swipe = (await readSwipes(receipt.targetMessageId)).find((row) =>
              receipt.targetSwipeId ? row.id === receipt.targetSwipeId : row.index === receipt.targetSwipeIndex,
            );
            item.interruption = {
              ...receipt,
              targetSwipeIndex: swipe?.index ?? receipt.targetSwipeIndex,
              restored: true,
            };
          }
        }
        if (options.permanent) {
          const selected = options.activityIndex === undefined ? null : activity[options.activityIndex];
          if (!selected || selected.command.type !== "interrupt" || !readRoleplayInterruption(selected.interruption))
            throw new RoleplayInterruptionConflictError("The interruption record no longer exists.");
          await writeOwnerExtra(owner, owner.activeSwipeIndex, { roleplayCommandActivity: activity });
        }
        return { message: await readMessage(messageId), restoredMessages };
      });
    },

    /** Reapply only the still-selected receipt after a cancelled or failed reroll. */
    async reconcileRoleplayInterruption(messageId: string) {
      return withInterruptionQueue([messageId], async (locked) => {
        const changed = await showShownSwipe(await readMessage(messageId), { locked });
        return { message: await readMessage(messageId), interruptedMessage: changed.at(-1) ?? null };
      });
    },

    /** Normalize stable swipe IDs before a copy assigns new IDs or resolves exported macros. */
    async prepareRoleplayInterruptionExtraForCopy(
      extra: Record<string, unknown>,
      resolveContent?: (content: string, target: MessageRow) => string,
    ) {
      const activity = getRoleplayCommandActivity(extra);
      if (!activity.some((item) => readRoleplayInterruption(item.interruption))) return extra;
      return {
        ...extra,
        roleplayCommandActivity: await Promise.all(
          activity.map(async (item) => {
            const receipt = readRoleplayInterruption(item.interruption);
            if (!receipt) return item;
            const target = await readMessage(receipt.targetMessageId);
            const swipe = target
              ? (await readSwipes(target.id)).find((row) =>
                  receipt.targetSwipeId ? row.id === receipt.targetSwipeId : row.index === receipt.targetSwipeIndex,
                )
              : null;
            if (!target || !swipe)
              return {
                ...item,
                error: "The original interrupted swipe no longer exists.",
                interruption: { ...receipt, restored: true },
              };
            return {
              ...item,
              interruption: {
                ...receipt,
                targetSwipeIndex: swipe.index,
                originalContent: resolveContent
                  ? resolveContent(receipt.originalContent, target)
                  : receipt.originalContent,
                interruptedContent: resolveContent
                  ? resolveContent(receipt.interruptedContent, target)
                  : receipt.interruptedContent,
              },
            };
          }),
        ),
      };
    },

    /** Branch/JSONL copies retain receipts while replacing chat-local message/swipe identities. */
    async remapRoleplayInterruptionTargets(
      chatId: string,
      messageIdMap: ReadonlyMap<string, string>,
      swipeIndexMaps?: ReadonlyMap<string, ReadonlyMap<number, number>>,
    ) {
      const rows = await this.listMessages(chatId);
      const swipesByMessageId = await this.getSwipesByMessageId(rows.map((row) => row.id));
      for (const owner of rows) {
        for (const swipe of swipesByMessageId.get(owner.id) ?? []) {
          const extra = {
            ...parseJsonRecord(swipe.extra),
            ...(swipe.index === owner.activeSwipeIndex ? parseJsonRecord(owner.extra) : {}),
          };
          const activity = getRoleplayCommandActivity(extra).map((item) => ({ ...item }));
          let changed = false;
          for (const item of activity) {
            const receipt = readRoleplayInterruption(item.interruption);
            if (!receipt) continue;
            changed = true;
            const targetId = messageIdMap.get(receipt.targetMessageId);
            const swipeIndexes = swipeIndexMaps?.get(receipt.targetMessageId);
            const targetSwipeIndex = swipeIndexes
              ? swipeIndexes.get(receipt.targetSwipeIndex)
              : receipt.targetSwipeIndex;
            const targetSwipe =
              targetId && targetSwipeIndex !== undefined
                ? swipesByMessageId.get(targetId)?.find((row) => row.index === targetSwipeIndex)
                : null;
            item.interruption = {
              ...receipt,
              targetMessageId: targetId ?? receipt.targetMessageId,
              targetSwipeIndex: targetSwipeIndex ?? receipt.targetSwipeIndex,
              targetSwipeId: targetSwipe?.id,
            };
            if (!targetId || !targetSwipe) {
              item.interruption.restored = true;
              item.error = "The original interrupted message was not included in this copy.";
            }
          }
          if (changed)
            await this.updateMessageExtraForSwipe(owner.id, swipe.index, { roleplayCommandActivity: activity });
        }
      }
    },

    /**
     * `authored`: a person typed this text in the editor, so Roleplay private tags in it become
     * commands on any message. Generated rewrites never reinterpret model text as typed tags.
     */
    async updateMessageContent(
      id: string,
      content: string,
      options: { authored?: boolean; mariPresetId?: MariPresetId; mariReplyIds?: string[] } = {},
    ) {
      return withPatchQueue(messageExtraPatchQueues, id, async () => {
        const existing = await this.getMessage(id);
        const prepare =
          existing && (existing.role === "user" || options.authored)
            ? // Only a typed whisper or mask needs the persona, so other edits skip its lookup.
              await userRoleplayPreparer(
                existing.chatId,
                existing.role !== "user" && /\[(?:whisper|mask)/iu.test(content),
              )
            : null;
        const prepared = prepare?.(content, existing?.extra);
        content = prepared?.content ?? content;
        // Inline whispers keep their place when the text around them changes. Each saved list moves from the
        // text it was anchored to. Commands typed into this edit come last and already point into the new text.
        const typedCount = prepared
          ? getRoleplayCommandActivity(prepared.extra).length -
            getRoleplayCommandActivity(parseJsonRecord(existing?.extra)).length
          : 0;
        const mariEditRevision = existing?.role === "user" && options.mariPresetId ? newId() : undefined;
        const editedExtra = (extra: Record<string, unknown>, before: string) => {
          // Save both copies together. Keep Retry available until a replacement commits.
          if (mariEditRevision) {
            extra = { ...extra, mariPresetId: options.mariPresetId, mariEditRevision, mariFailedReplacement: null };
            // A closed tab or a refused connection can interrupt Edit and Resend before its prompt arrives.
            if (options.mariReplyIds) {
              extra.mariRunError = { message: "The edited message hasn't been sent yet." };
              extra.mariFailedReplacement = { editRevision: mariEditRevision, replyIds: options.mariReplyIds };
            }
          }
          const activity = getRoleplayCommandActivity(extra);
          if (!existing || !activity.some((item) => item.contentOffset !== undefined)) return extra;
          if (before === content && typedCount <= 0) return extra;
          const kept = activity.length - Math.max(0, typedCount);
          const edited = [
            ...(before === content
              ? activity.slice(0, kept)
              : reanchorRoleplayCommandActivity(before, content, activity.slice(0, kept))),
            ...activity.slice(kept),
          ];
          // A person who removes a masked phrase removes its mask. A rewrite may bring the phrase back, so it doesn't.
          return { ...extra, roleplayCommandActivity: prepared ? settleRoleplayMasks(content, edited) : edited };
        };

        // Conversation-mode prompt history prefers `conversationCommandContent` (the raw
        // reply before command stripping) over `content`, so a rewrite of the visible text
        // must also drop the stale raw copy or the edit never reaches the model. Command-only
        // anchors keep theirs: their `content` is empty by design and the raw copy is the
        // message's only text. Written directly rather than via updateMessageExtra, which
        // shares this queue key and would deadlock.
        const existingExtra = parseJsonRecord(existing?.extra);
        const clearCommandContent =
          typeof existingExtra.conversationCommandContent === "string" &&
          existingExtra.conversationCommandContent.trim() !== "" &&
          existingExtra.commandOnly !== true &&
          content !== (existing?.content ?? "");

        const messagePatch: Record<string, unknown> = { content };
        const messageExtra = editedExtra(prepared?.extra ?? existingExtra, existing?.content ?? "");
        if (prepared || clearCommandContent || messageExtra !== existingExtra) {
          messagePatch.extra = JSON.stringify({
            ...messageExtra,
            ...(clearCommandContent ? { conversationCommandContent: null } : {}),
          });
        }
        // One transaction around the messages row and its swipe mirror (#5600): the store defers
        // flushes while a transaction is active, so a crash or badly timed flush can't persist the
        // edit on the message while the active swipe still holds the pre-edit text.
        return db.transaction(async () => {
          if (
            options.mariReplyIds &&
            (!existing || !(await this.matchesMariTurn(existing.chatId, id, options.mariReplyIds)))
          ) {
            return null;
          }
          await db.update(messages).set(messagePatch).where(eq(messages.id, id));
          if (existing) {
            await invalidateMemoryChunksFrom(db, existing.chatId, existing.createdAt);
          }
          // Also sync the edit to the active swipe row so it persists across swipe switches.
          const msg = await this.getMessage(id);
          if (msg) {
            const swipes = await this.getSwipes(id);
            const activeSwipe = swipes.find((s: any) => s.index === msg.activeSwipeIndex);
            if (activeSwipe) {
              const swipePatch: Record<string, unknown> = { content };
              // With typed commands the swipe takes the message's list, anchored to the message's text;
              // otherwise it keeps its own list, anchored to its own text.
              const swipeBase = { ...parseJsonRecord(activeSwipe.extra), ...prepared?.extra };
              const swipeExtra = editedExtra(
                swipeBase,
                prepared || typeof activeSwipe.content !== "string" ? (existing?.content ?? "") : activeSwipe.content,
              );
              if (prepared || swipeExtra !== swipeBase) swipePatch.extra = JSON.stringify(swipeExtra);
              if (clearCommandContent) {
                // Clear only a raw copy this swipe itself carries, and never a
                // command-only carrier's.
                if (
                  typeof swipeExtra.conversationCommandContent === "string" &&
                  swipeExtra.conversationCommandContent.trim() !== "" &&
                  swipeExtra.commandOnly !== true
                ) {
                  swipePatch.extra = JSON.stringify({ ...swipeExtra, conversationCommandContent: null });
                }
              }
              await db
                .update(messageSwipes)
                .set(swipePatch)
                .where(and(eq(messageSwipes.messageId, id), eq(messageSwipes.id, activeSwipe.id)));
            }
          }
          return msg;
        });
      });
    },

    /** Save a context flag, every swipe mirror and its automatic cutoff in one transaction. */
    async updateMessageExtraWithContextStart(
      id: string,
      partial: Record<string, unknown>,
      sharedExtra: Record<string, unknown>,
      swipeIndex?: number,
      opts: { metadataQueueHeld?: boolean } = {},
    ) {
      const owner = await readMessage(id);
      if (!owner) return null;
      // Summary hiding already takes metadata before message queues. Acquire both
      // before the transaction, and never call a queue-taking writer inside it.
      const apply = () =>
        withMessageExtraPatchQueue(id, async () => {
          const updated = await db.transaction(async () => {
            const msg = await readMessage(id);
            if (!msg || msg.chatId !== owner.chatId) return null;
            const swipes = await readSwipes(id);
            if (swipeIndex !== undefined && !swipes.some((swipe) => swipe.index === swipeIndex)) return null;
            const previousExtra = parseJsonRecord(msg.extra);
            await db
              .update(messages)
              .set({
                extra: JSON.stringify({
                  ...previousExtra,
                  ...(swipeIndex === undefined || swipeIndex === msg.activeSwipeIndex ? partial : {}),
                  ...sharedExtra,
                }),
              })
              .where(eq(messages.id, id));
            for (const swipe of swipes) {
              await db
                .update(messageSwipes)
                .set({
                  extra: JSON.stringify({
                    ...parseJsonRecord(swipe.extra),
                    ...(swipe.index === (swipeIndex ?? msg.activeSwipeIndex) ? partial : {}),
                    ...sharedExtra,
                  }),
                })
                .where(eq(messageSwipes.id, swipe.id));
            }
            await this.patchMetadata(
              msg.chatId,
              (metadata) => {
                if (!Object.prototype.hasOwnProperty.call(partial, "isConversationStart")) return {};
                const state = parseJsonRecord(metadata.advancedMemoryState);
                if (!Array.isArray(state.contextStarts) || !state.contextStarts.length) return {};
                // A new manual shared flag replaces the automatic window. Unchecking
                // the automatic flag itself clears it through this same control.
                const contextStarts =
                  partial.isConversationStart === true && previousExtra.isConversationStart !== true
                    ? []
                    : state.contextStarts.filter((raw) => {
                        const start = parseJsonRecord(raw);
                        return start.messageId !== id && start.sceneStartMessageId !== id;
                      });
                if (contextStarts.length === state.contextStarts.length) return {};
                return {
                  advancedMemoryState: {
                    ...state,
                    contextStarts,
                    contextStartRevision:
                      (typeof state.contextStartRevision === "number" && Number.isFinite(state.contextStartRevision)
                        ? state.contextStartRevision
                        : 0) + 1,
                  },
                };
              },
              { touchUpdatedAt: false, metadataQueueHeld: true },
            );
            return this.getMessage(id);
          });
          if (updated) noteLorebookScanSaved(updated.chatId, id, updated.role, updated.createdAt, partial.lorebookScan);
          return updated;
        });
      return opts.metadataQueueHeld ? apply() : withChatMetadataPatchQueue(owner.chatId, apply);
    },

    /**
     * Change who said a saved reply (#11891): a character, or null for the Narrator. A message has one speaker, so every
     * swipe it has follows, also one another speaker wrote; a swipe generated later belongs to whoever writes it. The
     * Narrator is recorded beside `characterId`, which regeneration still needs, and a Merged reply's saved roster stays.
     */
    async setMessageSpeaker(id: string, speaker: { characterId: string; characterName: string } | null) {
      const characterId = speaker?.characterId ?? null;
      return withMessageExtraPatchQueue(id, async () => {
        return db.transaction(async () => {
          const msg = await readMessage(id);
          if (!msg) return null;
          const patchExtra = (value: unknown) => {
            const extra = parseJsonRecord(value);
            const hiddenFrom = extra.hiddenFromAICharacterIds;
            return JSON.stringify({
              ...extra,
              speakerOverride: characterId ? "character" : "narrator",
              // A character always reads their own words, so a message is never hidden from the one who now says it.
              ...(characterId && Array.isArray(hiddenFrom)
                ? { hiddenFromAICharacterIds: hiddenFrom.filter((hiddenId) => hiddenId !== characterId) }
                : {}),
              // Each version of a reply to a /dm keeps who its story card says answered.
              ...(speaker && extra.roleplayDmReplyCard
                ? { roleplayDmReplyCard: { ...parseJsonRecord(extra.roleplayDmReplyCard), ...speaker } }
                : {}),
            });
          };
          await db
            .update(messages)
            .set({ extra: patchExtra(msg.extra), ...(characterId ? { characterId, role: "assistant" } : {}) })
            .where(eq(messages.id, id));
          for (const swipe of await readSwipes(id)) {
            await db
              .update(messageSwipes)
              .set({ extra: patchExtra(swipe.extra) })
              .where(eq(messageSwipes.id, swipe.id));
          }
          await invalidateMemoryChunksFrom(db, msg.chatId, msg.createdAt);
          return this.getMessage(id);
        });
      });
    },

    /**
     * Merges `partial` into the message's extra (and its active swipe's). A function builds the partial from the
     * extra as it is inside the message's patch queue, the one version selection also holds; null writes nothing.
     */
    async updateMessageExtra(
      id: string,
      update: Record<string, unknown> | ((existing: Record<string, unknown>) => Record<string, unknown> | null),
    ) {
      return withPatchQueue(messageExtraPatchQueues, id, async () => {
        const msg = await this.getMessage(id);
        if (!msg) return null;
        const existing = parseJsonRecord(msg.extra);
        const partial = typeof update === "function" ? update(existing) : update;
        if (!partial) return msg;
        const merged = { ...existing, ...partial };
        await db
          .update(messages)
          .set({ extra: JSON.stringify(merged) })
          .where(eq(messages.id, id));

        const swipes = await this.getSwipes(id);
        const activeSwipe = swipes.find((s: any) => s.index === msg.activeSwipeIndex);
        if (activeSwipe) {
          const swipeExtra = parseJsonRecord(activeSwipe.extra);
          await db
            .update(messageSwipes)
            .set({ extra: JSON.stringify({ ...swipeExtra, ...partial }) })
            .where(and(eq(messageSwipes.messageId, id), eq(messageSwipes.id, activeSwipe.id)));
        }
        noteLorebookScanSaved(msg.chatId, id, msg.role, msg.createdAt, partial.lorebookScan);

        return this.getMessage(id);
      });
    },

    /**
     * Apply a patch function to every swipe of `id` and to the message row itself under one hold of its patch queue.
     * Used when removing a record (such as an influence id) that may be replicated across swipes.
     */
    async updateMessageExtraAcrossSwipes(
      id: string,
      update: (existing: Record<string, unknown>) => Record<string, unknown> | null,
    ): Promise<boolean> {
      return withPatchQueue(messageExtraPatchQueues, id, async () => {
        const msg = await this.getMessage(id);
        if (!msg) return false;
        let changed = false;

        const swipes = await this.getSwipes(id);
        for (const swipe of swipes) {
          const swipeExtra = parseJsonRecord(swipe.extra);
          const partial = update(swipeExtra);
          if (!partial) continue;
          await db
            .update(messageSwipes)
            .set({ extra: JSON.stringify({ ...swipeExtra, ...partial }) })
            .where(and(eq(messageSwipes.messageId, id), eq(messageSwipes.id, swipe.id)));
          changed = true;
        }

        const msgExtra = parseJsonRecord(msg.extra);
        const msgPartial = update(msgExtra);
        if (msgPartial) {
          await db
            .update(messages)
            .set({ extra: JSON.stringify({ ...msgExtra, ...msgPartial }) })
            .where(eq(messages.id, id));
          changed = true;
        }

        return changed;
      });
    },

    /**
     * Merge partial data into a specific swipe and mirror it to the message only if that swipe is active. A function
     * builds the partial inside the message's patch queue from the swipe's extra as saved now (the message's while
     * that swipe is shown); null writes nothing.
     */
    async updateMessageExtraForSwipe(
      id: string,
      swipeIndex: number,
      update: Record<string, unknown> | ((existing: Record<string, unknown>) => Record<string, unknown> | null),
      expectedContent?: string,
      opts: { messageQueueHeld?: boolean } = {},
    ) {
      const apply = async () => {
        const msg = await this.getMessage(id);
        if (!msg) return null;
        const swipes = await this.getSwipes(id);
        const targetSwipe = swipes.find((s: any) => s.index === swipeIndex);
        if (!targetSwipe) return null;

        const swipeExtra = parseJsonRecord(targetSwipe.extra);
        // A delayed automatic translation must not replace an edit or a translation the user hid.
        if (
          expectedContent !== undefined &&
          (targetSwipe.content !== expectedContent || swipeExtra.translationHidden === true)
        )
          return null;
        const msgExtra = parseJsonRecord(msg.extra);
        // A function reads each row's own extra, so neither copy loses what only it holds.
        const partial = typeof update === "function" ? update(swipeExtra) : update;
        if (!partial) return msg;
        await db
          .update(messageSwipes)
          .set({ extra: JSON.stringify({ ...swipeExtra, ...partial }) })
          .where(and(eq(messageSwipes.messageId, id), eq(messageSwipes.id, targetSwipe.id)));
        noteLorebookScanSaved(msg.chatId, id, msg.role, msg.createdAt, partial.lorebookScan);

        const messagePartial =
          msg.activeSwipeIndex !== swipeIndex ? null : typeof update === "function" ? update(msgExtra) : partial;
        if (messagePartial) {
          await db
            .update(messages)
            .set({ extra: JSON.stringify({ ...msgExtra, ...messagePartial }) })
            .where(eq(messages.id, id));
        }

        return this.getMessage(id);
      };
      return opts.messageQueueHeld ? apply() : withPatchQueue(messageExtraPatchQueues, id, apply);
    },

    /**
     * Change one swipe's command activity against what is saved right now, in the message's extra queue. The array
     * is written whole, so a read taken before a slow call would undo any change made during it. `update` returns
     * the new array, or null to leave it as it is.
     */
    async patchRoleplayCommandActivity(
      id: string,
      swipeIndex: number,
      update: (activity: RoleplayCommandActivity[]) => RoleplayCommandActivity[] | null,
    ) {
      return withPatchQueue(messageExtraPatchQueues, id, async () => {
        const swipe = (await this.getSwipes(id)).find((row: any) => row.index === swipeIndex);
        if (!swipe) return null;
        const next = update(getRoleplayCommandActivity(parseJsonRecord(swipe.extra)));
        if (!next) return null;
        return this.updateMessageExtraForSwipe(
          id,
          swipeIndex,
          { roleplayCommandActivity: next, roleplayPrivateCommands: null, roleplayDocuments: null },
          undefined,
          { messageQueueHeld: true },
        );
      });
    },

    /** Atomically claim a marker in one swipe's extra data. */
    async claimMessageExtraForSwipe(id: string, swipeIndex: number, key: string, value: unknown) {
      return withMessageExtraPatchQueue(id, async () => {
        const msg = await this.getMessage(id);
        if (!msg) return false;
        const swipes = await this.getSwipes(id);
        const targetSwipe = swipes.find((swipe: any) => swipe.index === swipeIndex);
        if (!targetSwipe) return false;
        const swipeExtra = parseJsonRecord(targetSwipe.extra);
        if (swipeExtra[key] && typeof swipeExtra[key] === "object") return false;
        await db
          .update(messageSwipes)
          .set({ extra: JSON.stringify({ ...swipeExtra, [key]: value }) })
          .where(and(eq(messageSwipes.messageId, id), eq(messageSwipes.id, targetSwipe.id)));
        if (msg.activeSwipeIndex === swipeIndex) {
          const messageExtra = parseJsonRecord(msg.extra);
          await db
            .update(messages)
            .set({ extra: JSON.stringify({ ...messageExtra, [key]: value }) })
            .where(eq(messages.id, id));
        }
        return true;
      });
    },

    /**
     * Bulk-set hiddenFromAI on many messages at once.
     * Reuses updateMessageExtra() for each message (read-parse-merge-write) and
     * syncs the flag to every swipe row so it survives setActiveSwipe() overwrites.
     *
     * Returns the ids this call actually flipped INTO the target state — the
     * messages whose hidden flag, read immediately before the write (no provider
     * or network call in between), differed from `hidden`. Callers that record
     * ownership of a hide (e.g. a summary entry's `hiddenMessageIds`) use this
     * return so ownership is sourced from the mutation itself, never from a stale
     * pre-mutation snapshot. The request is scoped to this chat; use `.length` for
     * a count of changed messages.
     */
    async bulkSetHiddenFromAI(
      chatId: string,
      messageIds: string[],
      hidden: boolean,
      /** Extra fields saved with the flag, e.g. a user's `visibilityManual` choice (#7192). */
      extra: Record<string, unknown> = {},
      /**
       * When hiding, these messages stay shown if the user showed them by hand (`visibilityManual`), checked
       * under the write lock so a choice made after the caller planned still wins.
       */
      options: { respectManualIds?: ReadonlySet<string> } = {},
    ): Promise<string[]> {
      if (messageIds.length === 0) return [];
      const uniqueIds = Array.from(new Set(messageIds));
      const extraEntries = Object.entries(extra);
      const patchExtraJson = (rawExtra: unknown): { next: string; hiddenChanged: boolean } | null => {
        const previous = parseJsonRecord(rawExtra);
        const hiddenChanged = (previous.hiddenFromAI === true) !== hidden;
        const extraChanged = extraEntries.some(([key, value]) =>
          value === undefined ? Object.prototype.hasOwnProperty.call(previous, key) : previous[key] !== value,
        );
        if (!hiddenChanged && !extraChanged && previous.hiddenFromAI === hidden) return null;
        return {
          next: JSON.stringify({ ...previous, ...extra, hiddenFromAI: hidden }),
          hiddenChanged,
        };
      };
      // Match ordinary message writers: acquire queues before opening the transaction.
      // Single-pass bulk updates avoid O(N^2) table copies on large chats (#10850) while
      // keeping atomic rollback across messages and their swipes.
      return withPatchQueues(messageExtraPatchQueues, uniqueIds, () =>
        db.transaction(async (tx) => {
          const flipped: string[] = [];
          const matchedIds: string[] = [];
          await tx
            .update(messages)
            .set((row: Readonly<Record<string, unknown>>) => {
              const id = typeof row.id === "string" ? row.id : "";
              if (
                hidden &&
                id &&
                options.respectManualIds?.has(id) &&
                parseJsonRecord(row.extra).visibilityManual === true
              ) {
                return null;
              }
              if (id) matchedIds.push(id);
              const patched = patchExtraJson(row.extra);
              if (!patched) return null;
              if (patched.hiddenChanged && id) flipped.push(id);
              return { extra: patched.next };
            })
            .where(and(eq(messages.chatId, chatId), inArray(messages.id, uniqueIds)));
          if (matchedIds.length > 0) {
            await tx
              .update(messageSwipes)
              .set((row: Readonly<Record<string, unknown>>) => {
                const patched = patchExtraJson(row.extra);
                return patched ? { extra: patched.next } : null;
              })
              .where(inArray(messageSwipes.messageId, matchedIds));
          }
          return flipped;
        }),
      );
    },

    /**
     * Aggregate historical persona attribution summaries for all user messages in a chat.
     */
    async getPersonaAttributionsSummary(chatId: string) {
      const userRows = await db
        .select({ id: messages.id, extra: messages.extra })
        .from(messages)
        .where(and(eq(messages.chatId, chatId), eq(messages.role, "user")));

      let unassignedCount = 0;
      const identityMap = new Map<
        string,
        {
          personaId: string;
          source: "persona" | "character";
          name: string;
          avatarUrl?: string | null;
          count: number;
        }
      >();

      for (const row of userRows) {
        const extra = parseJsonRecord(row.extra);
        const snapshot = extra.personaSnapshot as
          | {
              personaId?: unknown;
              source?: unknown;
              name?: unknown;
              avatarUrl?: unknown;
            }
          | null
          | undefined;

        const personaId = typeof snapshot?.personaId === "string" ? snapshot.personaId.trim() : "";
        if (!personaId) {
          unassignedCount++;
          continue;
        }

        const source = snapshot?.source === "character" ? ("character" as const) : ("persona" as const);
        const name = typeof snapshot?.name === "string" && snapshot.name.trim() ? snapshot.name.trim() : "You";
        const avatarUrl = typeof snapshot?.avatarUrl === "string" ? snapshot.avatarUrl : null;
        // By card id alone: a card moved to the other library (#10015) is one group, whichever library each
        // message was sent from.
        const key = personaId;

        const existing = identityMap.get(key);
        if (existing) {
          existing.count++;
          if (!existing.avatarUrl && avatarUrl) existing.avatarUrl = avatarUrl;
        } else {
          identityMap.set(key, {
            personaId,
            source,
            name,
            avatarUrl,
            count: 1,
          });
        }
      }

      return {
        unassignedCount,
        allUserMessageCount: userRows.length,
        identities: Array.from(identityMap.values()),
      };
    },

    /**
     * Bulk-reassign or clear historical persona snapshots on user messages and their swipes.
     */
    async reassignMessagePersonaSnapshots(
      chatId: string,
      filter: {
        scope: "unassigned" | "persona" | "all";
        sourcePersonaId?: string;
        /** Accepted from older clients, unused: a card id names one card in either library (#10015). */
        sourcePersonaSource?: "persona" | "character";
      },
      targetSnapshot: Record<string, unknown> | null,
    ): Promise<{ updatedCount: number; messageIds: string[] }> {
      const userRows = await db
        .select({ id: messages.id, extra: messages.extra })
        .from(messages)
        .where(and(eq(messages.chatId, chatId), eq(messages.role, "user")));

      const matchesScope = (row: { extra: unknown }) => {
        const extra = parseJsonRecord(row.extra);
        const snapshot = extra.personaSnapshot as
          | {
              personaId?: unknown;
              source?: unknown;
            }
          | null
          | undefined;
        const personaId = typeof snapshot?.personaId === "string" ? snapshot.personaId.trim() : "";

        if (filter.scope === "unassigned") return !personaId;
        // By card id alone, like the summary's groups: a moved card's messages carry both sources (#10015).
        if (filter.scope === "persona") return personaId === filter.sourcePersonaId;
        return filter.scope === "all";
      };
      const matchingIds: string[] = [];

      for (const row of userRows) {
        if (matchesScope(row)) matchingIds.push(row.id);
      }

      if (matchingIds.length === 0) {
        return { updatedCount: 0, messageIds: [] };
      }

      return withPatchQueues(messageExtraPatchQueues, matchingIds, async () => {
        const freshRows = await db
          .select({ id: messages.id, extra: messages.extra })
          .from(messages)
          .where(inArray(messages.id, matchingIds));
        const inScopeIds = freshRows.filter(matchesScope).map((row) => row.id);
        if (inScopeIds.length === 0) {
          return { updatedCount: 0, messageIds: [] };
        }
        const userRowsById = new Map(freshRows.map((row) => [row.id, row]));
        const swipes = await this.listSwipesByMessageIds(inScopeIds);
        const swipesByMessageId = new Map<string, typeof swipes>();
        for (const swipe of swipes) {
          parseJsonRecord(swipe.extra);
          const messageSwipesForId = swipesByMessageId.get(swipe.messageId) ?? [];
          messageSwipesForId.push(swipe);
          swipesByMessageId.set(swipe.messageId, messageSwipesForId);
        }
        const backups = new Map(
          inScopeIds.map((id) => {
            const row = userRowsById.get(id)!;
            const messageExtra = parseJsonRecord(row.extra);
            return [
              id,
              {
                messagePersonaSnapshot: messageExtra.personaSnapshot,
                swipes: (swipesByMessageId.get(id) ?? []).map((swipe) => ({
                  index: swipe.index,
                  personaSnapshot: parseJsonRecord(swipe.extra).personaSnapshot,
                })),
              },
            ] as const;
          }),
        );
        const updateMessageSnapshot = async (id: string, personaSnapshot: unknown) => {
          const row = await db.select({ extra: messages.extra }).from(messages).where(eq(messages.id, id)).limit(1);
          const existing = parseJsonRecord(row[0]?.extra);
          await db
            .update(messages)
            .set({ extra: JSON.stringify({ ...existing, personaSnapshot }) })
            .where(eq(messages.id, id));
        };
        const updateSwipeSnapshot = async (messageId: string, index: number, personaSnapshot: unknown) => {
          const rows = await db
            .select({ id: messageSwipes.id, extra: messageSwipes.extra })
            .from(messageSwipes)
            .where(and(eq(messageSwipes.messageId, messageId), eq(messageSwipes.index, index)))
            .limit(1);
          const row = rows[0];
          if (!row) return;
          const existing = parseJsonRecord(row.extra);
          await db
            .update(messageSwipes)
            .set({ extra: JSON.stringify({ ...existing, personaSnapshot }) })
            .where(and(eq(messageSwipes.messageId, messageId), eq(messageSwipes.id, row.id)));
        };
        const touchedIds = new Set<string>();

        try {
          for (const id of inScopeIds) {
            touchedIds.add(id);
            await updateMessageSnapshot(id, targetSnapshot);
            for (const swipe of swipesByMessageId.get(id) ?? []) {
              await updateSwipeSnapshot(id, swipe.index, targetSnapshot);
            }
          }
        } catch (err) {
          const rollbackErrors: unknown[] = [];
          for (const id of touchedIds) {
            const backup = backups.get(id);
            if (!backup) continue;
            try {
              await updateMessageSnapshot(id, backup.messagePersonaSnapshot);
            } catch (rollbackError) {
              rollbackErrors.push(rollbackError);
              logger.error(rollbackError, "reassignMessagePersonaSnapshots: failed to restore message %s", id);
            }
            for (const swipe of backup.swipes) {
              try {
                await updateSwipeSnapshot(id, swipe.index, swipe.personaSnapshot);
              } catch (rollbackError) {
                rollbackErrors.push(rollbackError);
                logger.error(
                  rollbackError,
                  "reassignMessagePersonaSnapshots: failed to restore swipe %s[%d]",
                  id,
                  swipe.index,
                );
              }
            }
          }
          if (rollbackErrors.length > 0) {
            throw new AggregateError(
              [err, ...rollbackErrors],
              `reassignMessagePersonaSnapshots failed and rollback failed for ${rollbackErrors.length} writes`,
            );
          }
          throw err;
        }

        return {
          updatedCount: inScopeIds.length,
          messageIds: inScopeIds,
        };
      });
    },

    /** Atomically append an attachment to a message's extra JSON field. */
    async appendMessageAttachment(id: string, attachment: Record<string, unknown>) {
      return withPatchQueue(messageExtraPatchQueues, id, async () => {
        const msg = await this.getMessage(id);
        if (!msg) return null;
        const existing = parseJsonRecord(msg.extra);
        const attachments = Array.isArray(existing.attachments) ? existing.attachments : [];
        const merged = { ...existing, attachments: [...attachments, attachment] };
        await db
          .update(messages)
          .set({ extra: JSON.stringify(merged) })
          .where(eq(messages.id, id));
        return this.getMessage(id);
      });
    },

    /** Append an attachment to the message mirror only when the expected swipe is still active. */
    async appendMessageAttachmentForActiveSwipe(id: string, swipeIndex: number, attachment: Record<string, unknown>) {
      return withPatchQueue(messageExtraPatchQueues, id, async () => {
        const msg = await this.getMessage(id);
        if (!msg || (msg.activeSwipeIndex ?? 0) !== swipeIndex) return null;
        const existing = parseJsonRecord(msg.extra);
        const attachments = Array.isArray(existing.attachments) ? existing.attachments : [];
        const merged = { ...existing, attachments: [...attachments, attachment] };
        await db
          .update(messages)
          .set({ extra: JSON.stringify(merged) })
          .where(and(eq(messages.id, id), eq(messages.activeSwipeIndex, swipeIndex)));
        const next = await this.getMessage(id);
        return next && (next.activeSwipeIndex ?? 0) === swipeIndex ? next : null;
      });
    },

    async removeMessage(id: string) {
      // Serialized on the same per-message queue as every other message
      // mutation (#5599): an in-flight edit either completes before the
      // delete or starts after it and sees a consistent world, instead of
      // having its writes silently vanish mid-flight into a 404.
      const variables = newVariableReplay();
      const removedEntries = await withInterruptionQueue([id], async (locked) => {
        const existing = await this.getMessage(id);
        if (existing) assertRoomRepliesRemovable(parseMetadata((await this.getById(existing.chatId))?.metadata), [id]);
        await hideShownSwipe(existing, { locked, variables });
        if (existing) await deleteGameStateForMessages([id], [existing.chatId]);
        await db.delete(messages).where(eq(messages.id, id));
        if (existing) {
          const removed = await cascadeAgentLorebookEntriesForMessages([id]);
          await invalidateMemoryChunksFrom(db, existing.chatId, existing.createdAt);
          await refreshChatLastMessageAt(existing.chatId);
          return removed;
        }
        return [];
      });
      forgetDeletedLorebookScanKeep([id]);
      if (removedEntries.length > 0) await this.pruneLorebookChatMetadata(async (_tx) => removedEntries);
      await this.replayShownSwipeVariables(variables);
    },

    /**
     * Take back the chat-variable changes `undo` recorded, then apply `redo`'s (#6923): a reply
     * that is deleted or swapped for another swipe takes its changes with it. A value someone
     * changed since, the user or a later reply, stays as it is.
     */
    async replayVariableChanges(
      chatId: string,
      undo: unknown[],
      redo: unknown[] = [],
      options: { metadataQueueHeld?: boolean } = {},
    ) {
      if (!undo.some(Boolean) && !redo.some(Boolean)) return;
      await this.patchMetadata(
        chatId,
        (current) => ({
          macroVariables: redoChatVariableChanges(undoChatVariableChanges(current.macroVariables, undo), redo),
        }),
        { touchUpdatedAt: false, ...options },
      );
    },

    /**
     * Take back the lorebook timing `undo` recorded, then apply `redo`'s (#10188), the way `replayVariableChanges`
     * does for chat variables. An entry deleted or turned off since is left out of the redo, as a scan's save leaves
     * it out (`persistLorebookRuntimeState`).
     *
     * `whileShown`: replay only while that swipe is the one shown, and say whether it was. The check and the write
     * share one hold of the metadata queue. A swipe switch, swipe delete or message delete changes the message first
     * and replays its timing under that queue afterwards: one that changed the message before the check finds the
     * swipe no longer shown, and one that changes it after replays on top of this write.
     */
    async replayLorebookTimingChanges(
      chatId: string,
      undo: unknown[],
      redo: unknown[] = [],
      options: { metadataQueueHeld?: boolean; whileShown?: { messageId: string; swipeIndex: number } } = {},
    ): Promise<boolean> {
      const { whileShown, ...patchOptions } = options;
      if (!undo.some(Boolean) && !redo.some(Boolean)) return true;
      const ids = lorebookTimingChangeIds(redo);
      const live = new Set(
        ids.length
          ? (
              await db
                .select({ id: lorebookEntries.id, enabled: lorebookEntries.enabled })
                .from(lorebookEntries)
                .where(inArray(lorebookEntries.id, ids))
            )
              .filter((entry) => entry.enabled === "true")
              .map((entry) => entry.id)
          : [],
      );
      const liveRedo = redo.map((record) =>
        record ? pickLorebookTimingChanges(record, (id) => live.has(id)) : record,
      );
      const replay = (metadataQueueHeld?: boolean) =>
        this.patchMetadata(
          chatId,
          (current) => {
            const state = redoLorebookTimingChanges(
              undoLorebookTimingChanges(readLorebookRuntimeState(current), undo),
              liveRedo,
            );
            return { entryTimingStates: state.entryTimingStates, entryStateOverrides: state.entryStateOverrides };
          },
          { touchUpdatedAt: false, ...patchOptions, ...(metadataQueueHeld ? { metadataQueueHeld } : {}) },
        );
      if (!whileShown) {
        await replay();
        return true;
      }
      const replayWhileShown = async () => {
        if ((await readMessage(whileShown.messageId))?.activeSwipeIndex !== whileShown.swipeIndex) return false;
        await replay(true);
        return true;
      };
      return patchOptions.metadataQueueHeld ? replayWhileShown() : withChatMetadataPatchQueue(chatId, replayWhileShown);
    },

    /** Replay what the shown-swipe handlers collected, once the message queues are released. */
    async replayShownSwipeVariables(replay: VariableReplay) {
      for (const { chatId, undo, redo, lorebookUndo, lorebookRedo } of variableReplaysByChat(replay)) {
        await this.replayVariableChanges(chatId, undo, redo);
        await this.replayLorebookTimingChanges(chatId, lorebookUndo, lorebookRedo);
      }
    },

    async removeMessages(
      ids: string[],
      chatId?: string,
      beforeDelete?: (rows: MessageRow[]) => Promise<void>,
      relatedMessageIds: string[] = [],
    ) {
      if (ids.length === 0) return;
      const earliestByChat = new Map<string, string>();
      const removedEntryIds: string[] = [];
      const variables = newVariableReplay();
      const finishDeletion = async () => {
        forgetDeletedLorebookScanKeep(ids);
        if (removedEntryIds.length > 0) await this.pruneLorebookChatMetadata(async (_tx) => removedEntryIds);
        for (const [affectedChatId, createdAt] of earliestByChat) {
          await invalidateMemoryChunksFrom(db, affectedChatId, createdAt);
          await refreshChatLastMessageAt(affectedChatId);
        }
        await this.replayShownSwipeVariables(variables);
      };
      // Replacing one confirmed turn requires a single beforeDelete callback and transaction.
      const CHUNK = relatedMessageIds.length ? ids.length : 500;
      try {
        for (let i = 0; i < ids.length; i += CHUNK) {
          const chunk = ids.slice(i, i + CHUNK);
          let chunkVariables = newVariableReplay();
          // Per-chunk queue acquisition (#5599): each message's delete is
          // ordered against its in-flight edits; cross-chunk atomicity was
          // never promised by this bulk path.
          const removed = await withInterruptionQueue(
            chunk,
            async (locked) => {
              chunkVariables = newVariableReplay();
              const condition = chatId
                ? and(inArray(messages.id, chunk), eq(messages.chatId, chatId))
                : inArray(messages.id, chunk);
              const existingRows = await db.select().from(messages).where(condition);
              // The reply and marker are saved together. Recheck under this deletion's
              // transaction before any swipe, advancement or tracker changes are undone.
              const owners = new Set(existingRows.map((row) => row.chatId));
              for (const owner of owners)
                assertRoomRepliesRemovable(parseMetadata((await this.getById(owner))?.metadata), ids);
              // Recovery snapshots share the deletion's queues and transaction, so queued edits
              // are captured and a failed delete cannot leave a second copy in the trash.
              await beforeDelete?.(existingRows);
              // Undo newest effects first when a whole interrupted exchange is removed. Only rows whose shown swipe
              // changed something are read again, so a long history delete stays one scan.
              const excludedAdvancementMessages = new Set<string>();
              // Chat-variable records can sit on the shown swipe's row alone; one read per chunk finds those.
              const shownIndexById = new Map(existingRows.map((row) => [row.id, row.activeSwipeIndex]));
              const variablesOnSwipe = new Set(
                (
                  await db
                    .select()
                    .from(messageSwipes)
                    .where(inArray(messageSwipes.messageId, [...shownIndexById.keys()]))
                )
                  .filter(
                    (swipe) =>
                      swipe.index === shownIndexById.get(swipe.messageId) &&
                      parseJsonRecord(swipe.extra).macroVariableChanges,
                  )
                  .map((swipe) => swipe.messageId),
              );
              for (const row of existingRows
                .filter((row) => {
                  const extra = parseJsonRecord(row.extra);
                  return (
                    extra.rulesetAdvancement ||
                    extra.macroVariableChanges ||
                    extra.lorebookTimingChanges ||
                    variablesOnSwipe.has(row.id) ||
                    receipts(row.extra).some((receipt) => !receipt.restored)
                  );
                })
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))) {
                await hideShownSwipe(await readMessage(row.id), {
                  locked,
                  excluded: excludedAdvancementMessages,
                  variables: chunkVariables,
                });
                excludedAdvancementMessages.add(row.id);
              }
              await deleteGameStateForMessages(
                existingRows.map((row) => row.id),
                existingRows.map((row) => row.chatId),
              );
              await db.delete(messages).where(condition);
              // Cascade only the ids this scoped deletion actually removed — a
              // requested id excluded by the chatId filter (or nonexistent) keeps
              // its message, so its lore must keep its anchors too.
              return {
                rows: existingRows,
                // ponytail: one lore scan per 500-message chunk keeps deletion atomic;
                // index source refs if large history deletions outgrow this path.
                entryIds: await cascadeAgentLorebookEntriesForMessages(existingRows.map((row) => row.id)),
              };
            },
            relatedMessageIds,
          );
          // Forget a deleted kept message now, so saves made while later chunks run are not compared against it.
          forgetDeletedLorebookScanKeep(removed.rows.map((row) => row.id));
          removedEntryIds.push(...removed.entryIds);
          // Kept only once the chunk committed: a chunk that rolled back deleted nothing to undo.
          variables.undo.push(...chunkVariables.undo);
          for (const row of removed.rows) {
            const current = earliestByChat.get(row.chatId);
            if (!current || row.createdAt < current) earliestByChat.set(row.chatId, row.createdAt);
          }
        }
      } catch (error) {
        await finishDeletion().catch((cleanupError) => {
          logger.error(cleanupError, "Failed to clean up lore after partial message deletion");
        });
        throw error;
      }
      await finishDeletion();
    },

    async getSwipes(messageId: string) {
      return db.select().from(messageSwipes).where(eq(messageSwipes.messageId, messageId)).orderBy(messageSwipes.index);
    },

    /**
     * Read swipe rows for a message set. Scoped via `inArray`, which the store
     * now evaluates against a per-condition Set (#3402's cost is gone), so only
     * the matching rows are cloned instead of every swipe in the install
     * (#5592).
     */
    async listSwipesByMessageIds(messageIds: string[]) {
      if (messageIds.length === 0) return [];
      return db.select().from(messageSwipes).where(inArray(messageSwipes.messageId, messageIds));
    },

    /**
     * The swipes of many messages from one read, each list in index order like getSwipes. A getSwipes per
     * message scans every swipe each time, so whole-chat copies and exports grew with the square of their length (#7445).
     */
    async getSwipesByMessageId(messageIds: string[]) {
      const grouped = new Map<string, (typeof messageSwipes.$inferSelect)[]>();
      for (const swipe of await this.listSwipesByMessageIds(messageIds)) {
        const list = grouped.get(swipe.messageId);
        if (list) list.push(swipe);
        else grouped.set(swipe.messageId, [swipe]);
      }
      for (const list of grouped.values()) list.sort((left, right) => left.index - right.index);
      return grouped;
    },

    async addSwipe(messageId: string, content: string, silent?: boolean) {
      return withInterruptionQueue([messageId], async (locked) => {
        if (!silent) await hideShownSwipe(await readMessage(messageId), { locked });
        const existing = await this.getSwipes(messageId);
        const nextIndex = existing.length;
        const msg = await this.getMessage(messageId);
        const retainedExtra = msg ? freshSwipeMessageExtra(msg.extra) : {};
        const prepare = msg?.role === "user" ? await userRoleplayPreparer(msg.chatId) : null;
        const prepared = prepare?.(content, retainedExtra);
        content = prepared?.content ?? content;
        const nextExtra = prepared?.extra ?? retainedExtra;

        // Backfill: save current message extra onto the currently-active swipe
        // so its thinking/generationInfo isn't lost when we switch away
        // (skip when silent — greeting swipes don't need backfill)
        if (!silent && msg) {
          const msgExtra = parseJsonRecord(msg.extra);
          const activeSwipe = existing.find((s: any) => s.index === msg.activeSwipeIndex);
          if (activeSwipe) {
            await db
              .update(messageSwipes)
              .set({ extra: JSON.stringify(msgExtra) })
              .where(and(eq(messageSwipes.messageId, messageId), eq(messageSwipes.id, activeSwipe.id)));
          }
        }

        const id = newId();
        await db.insert(messageSwipes).values({
          id,
          messageId,
          index: nextIndex,
          content,
          extra: JSON.stringify(nextExtra),
          createdAt: now(),
        });

        // When silent, only insert the swipe row without switching the active index.
        if (!silent) {
          await db
            .update(messages)
            .set({ activeSwipeIndex: nextIndex, content, extra: JSON.stringify(nextExtra) })
            .where(eq(messages.id, messageId));
          if (msg) {
            await invalidateMemoryChunksFrom(db, msg.chatId, msg.createdAt);
          }
        }
        return { id, index: nextIndex };
      });
    },

    /** `followInventory: false` only for putting a swipe back after its inventory could not follow. */
    async setActiveSwipe(
      messageId: string,
      index: number,
      options: { followInventory?: boolean; onlyFrom?: number } = {},
    ) {
      let variables = newVariableReplay();
      let from: number | null = null;
      const message = await withInterruptionQueue([messageId], async (locked) => {
        const swipes = await this.getSwipes(messageId);
        const target = swipes.find((s: any) => s.index === index);
        if (!target) return null;
        const shown = await readMessage(messageId);
        // A put-back leaves a swipe someone picked or added since alone.
        if (options.onlyFrom !== undefined && (shown?.activeSwipeIndex ?? 0) !== options.onlyFrom) return null;
        from = shown?.activeSwipeIndex ?? null;
        // Picking the swipe already shown changes nothing, so its variables are left as they are.
        variables = newVariableReplay();
        const context = { locked, variables: shown?.activeSwipeIndex !== index ? variables : undefined };
        await hideShownSwipe(shown, context);

        // Before switching, save current message content and extra onto the outgoing swipe.
        const msg = await this.getMessage(messageId);
        if (msg) {
          const msgExtra = parseJsonRecord(msg.extra);
          const outgoingSwipe = swipes.find((s: any) => s.index === msg.activeSwipeIndex);
          if (outgoingSwipe) {
            // The hide above undid a record only the swipe's row held; keep it there so showing it again redoes it.
            const swipeVariables = parseJsonRecord(outgoingSwipe.extra).macroVariableChanges;
            if (msgExtra.macroVariableChanges == null && swipeVariables != null)
              msgExtra.macroVariableChanges = swipeVariables;
            await db
              .update(messageSwipes)
              .set({ content: msg.content, extra: JSON.stringify(msgExtra) })
              .where(and(eq(messageSwipes.messageId, messageId), eq(messageSwipes.id, outgoingSwipe.id)));
          }
        }

        // Sync the target swipe's extra onto the message.
        const swipeExtra = parseJsonRecord(target.extra);
        await db
          .update(messages)
          .set({
            activeSwipeIndex: index,
            content: target.content,
            extra: JSON.stringify(swipeExtra),
          })
          .where(eq(messages.id, messageId));
        if (msg) {
          await invalidateMemoryChunksFrom(db, msg.chatId, msg.createdAt);
        }
        await showShownSwipe(await readMessage(messageId), context);
        return this.getMessage(messageId);
      });
      if (!message) return null;
      await this.replayShownSwipeVariables(variables);
      if (options.followInventory === false || from === null || from === index) return message;
      // A Game Mode inventory follows the telling that is shown, as long as nothing changed it since the telling
      // left it (#6774). Only a game that remembers this turn has anything to switch.
      try {
        const { switchGameInventoryTelling } = await import("../game/game-inventory.service.js");
        const turn = readGameInventoryTurn(
          parseMetadata((await this.getById(message.chatId))?.metadata).gameInventoryTurn,
        );
        // Null when the stacks changed since that telling: then they are left as the player has them, on purpose.
        if (turn?.messageId === messageId) await switchGameInventoryTelling(db, message.chatId, messageId, from, index);
      } catch (err) {
        // The inventory could not follow, so the telling is put back rather than shown without it, unless the
        // player has picked another one since, which is theirs to keep.
        logger.error(err, "[chats] Could not switch the inventory to swipe %d of %s", index, messageId);
        await this.setActiveSwipe(messageId, from, { followInventory: false, onlyFrom: index }).catch((restoreErr) => {
          logger.error(restoreErr, "[chats] Could not put swipe %s back", messageId);
        });
        throw err;
      }
      return message;
    },

    async removeSwipe(messageId: string, index: number) {
      let variables = newVariableReplay();
      const removed = await withInterruptionQueue([messageId], async (locked) => {
        variables = newVariableReplay();
        const msg = await this.getMessage(messageId);
        if (!msg) return null;

        const swipes = await this.getSwipes(messageId);
        const target = swipes.find((s: any) => s.index === index);
        if (!target || swipes.length <= 1) return null;

        const remaining = swipes.filter((s: any) => s.index !== index);
        const currentExtra = parseJsonRecord(msg.extra);

        const activeSwipeRemoved = msg.activeSwipeIndex === index;
        if (activeSwipeRemoved) await hideShownSwipe(msg, { locked, variables });
        let nextActiveSwipeIndex = msg.activeSwipeIndex;
        let nextContent = msg.content;
        let nextExtra = currentExtra;

        if (msg.activeSwipeIndex > index) {
          nextActiveSwipeIndex = msg.activeSwipeIndex - 1;
        } else if (msg.activeSwipeIndex === index) {
          nextActiveSwipeIndex = Math.min(index, remaining.length - 1);
          const replacement = remaining[index] ?? remaining[remaining.length - 1];
          if (replacement) {
            nextContent = replacement.content;
            nextExtra = parseJsonRecord(replacement.extra);
          }
        }

        await db
          .delete(messageSwipes)
          .where(and(eq(messageSwipes.messageId, messageId), eq(messageSwipes.id, target.id)));

        const swipesToShift = await db
          .select()
          .from(messageSwipes)
          .where(and(eq(messageSwipes.messageId, messageId), gt(messageSwipes.index, index)));
        for (const swipe of swipesToShift) {
          await db
            .update(messageSwipes)
            .set({ index: swipe.index - 1 })
            .where(and(eq(messageSwipes.messageId, messageId), eq(messageSwipes.id, swipe.id)));
        }

        // Every row saved for this swipe goes, and the later swipes' rows move down with their swipes.
        await removeSwipeKeyedRows(db, msg.chatId, messageId, index);
        // #9999: agent lore follows the renumbering too. What the deleted swipe wrote reverts or goes, as for a deleted
        // message, and refs to the later swipes move down with them. Lore this chat's trash keeps from earlier message
        // deletes takes the same change (only a row that names this message can hold its lore), so a restore brings
        // back nothing from this swipe and nothing under a stale index.
        // ponytail: another chat's trash can hold this message's lore too (agent books can be shared); it is left as
        // it is, since reading it means loading every chat's trash. Restoring it puts back only lore the book still
        // has as that delete left it, so at worst its older version is lost. A trash index by message would cover it.
        const removedLore = await applyAgentLoreChanges((entry) =>
          agentLoreSwipeRemovalChange(entry, messageId, index),
        );
        const trashRows = await db
          .select()
          .from(messageTrash)
          .where(and(eq(messageTrash.chatId, msg.chatId), like(messageTrash.snapshot, `%${messageId}%`)));
        for (const row of trashRows) {
          let snapshot: { lore?: Array<{ entry?: AgentLoreProvenance }> } | null;
          try {
            snapshot = JSON.parse(row.snapshot);
          } catch {
            continue;
          }
          if (!Array.isArray(snapshot?.lore)) continue;
          let changed = false;
          const lore = snapshot.lore.flatMap((item): unknown[] => {
            const change = item?.entry ? agentLoreSwipeRemovalChange(item.entry, messageId, index) : null;
            if (!change) return [item];
            changed = true;
            return change === "delete" ? [] : [{ ...item, entry: { ...item.entry, ...change } }];
          });
          if (!changed) continue;
          await db
            .update(messageTrash)
            .set({ snapshot: JSON.stringify({ ...snapshot, lore: lore.length > 0 ? lore : undefined }) })
            .where(eq(messageTrash.id, row.id));
        }

        await db
          .update(messages)
          .set({
            activeSwipeIndex: nextActiveSwipeIndex,
            content: nextContent,
            extra: JSON.stringify(nextExtra),
          })
          .where(eq(messages.id, messageId));
        if (activeSwipeRemoved) {
          await invalidateMemoryChunksFrom(db, msg.chatId, msg.createdAt);
          await showShownSwipe(await readMessage(messageId), { locked, variables });
        }
        return { message: await this.getMessage(messageId), removedLore, wasShown: activeSwipeRemoved };
      });
      // The swipe is gone once the transaction commits: a failed metadata prune leaves only per-chat entry states for
      // entries that no longer exist (read past as missing), so it must not stop the variable replay or fail the delete.
      if (removed?.removedLore.length) {
        try {
          await this.pruneLorebookChatMetadata(async (_tx) => removed.removedLore);
        } catch (error) {
          logger.warn(
            error,
            "[chats] Could not prune chat metadata for lore removed with swipe %d of %s",
            index,
            messageId,
          );
        }
      }
      if (!removed?.message) return null;
      // Nor may a failed replay: a delete reported as failed would be retried and take the next swipe.
      await this.replayShownSwipeVariables(variables).catch((error) =>
        logger.error(error, "[chats] Could not replay the chat variables for swipe %d of %s", index, messageId),
      );
      // A game's record of this turn's tellings (#6774) is counted as the message's swipes are. The swipe is gone
      // either way, so a failure here drops the record rather than leave it pointing at the wrong tellings.
      const chatId = removed.message.chatId;
      try {
        const { removeGameInventoryTelling } = await import("../game/game-inventory.service.js");
        const shown = removed.message.activeSwipeIndex ?? 0;
        await removeGameInventoryTelling(db, chatId, messageId, index, removed.wasShown, shown);
      } catch (err) {
        logger.error(err, "[chats] Could not update the inventory for swipe %d of %s", index, messageId);
        // Without the record a later telling adds on top instead of starting the turn again, which is how every
        // turn behaved before it; stale indexes could show the wrong telling's stacks.
        await this.patchMetadata(chatId, { gameInventoryTurn: null }).catch((clearErr) =>
          logger.error(clearErr, "[chats] Could not drop the inventory record of %s", messageId),
        );
      }
      // The player's memory edits name a reply's swipe (game-memories.ts) and move with the swipes too.
      await this.patchMetadata(
        chatId,
        (current) => {
          const edits = current.gameMemoryEdits;
          if (!edits || typeof edits !== "object" || Array.isArray(edits)) return {};
          const next = gameMemoryEditsAfterSwipeRemoval(edits as Record<string, unknown>, messageId, index);
          return next ? { gameMemoryEdits: { ...next } } : {};
        },
        { touchUpdatedAt: false },
      ).catch((err) =>
        logger.error(err, "[chats] Could not move the memory edits for swipe %d of %s", index, messageId),
      );
      return removed.message;
    },

    /** Merge partial data into a swipe's extra JSON field. */
    async updateSwipeExtra(messageId: string, swipeIndex: number, partial: Record<string, unknown>) {
      return withPatchQueue(messageExtraPatchQueues, messageId, async () => {
        const swipes = await this.getSwipes(messageId);
        const target = swipes.find((s: any) => s.index === swipeIndex);
        if (!target) return;
        const existing = parseJsonRecord(target.extra);
        await db
          .update(messageSwipes)
          .set({ extra: JSON.stringify({ ...existing, ...partial }) })
          .where(and(eq(messageSwipes.messageId, messageId), eq(messageSwipes.id, target.id)));
      });
    },

    /**
     * Atomically append an attachment to a swipe's extra JSON field. Returns false when that swipe (or its message)
     * no longer exists, so nothing was written.
     */
    async appendSwipeAttachment(
      messageId: string,
      swipeIndex: number,
      attachment: Record<string, unknown>,
    ): Promise<boolean> {
      return withPatchQueue(messageExtraPatchQueues, messageId, async () => {
        const swipes = await this.getSwipes(messageId);
        const target = swipes.find((s: any) => s.index === swipeIndex);
        if (!target) return false;
        const existing = typeof target.extra === "string" ? JSON.parse(target.extra) : (target.extra ?? {});
        const attachments = Array.isArray(existing.attachments) ? existing.attachments : [];
        const merged = { ...existing, attachments: [...attachments, attachment] };
        await db
          .update(messageSwipes)
          .set({ extra: JSON.stringify(merged) })
          .where(and(eq(messageSwipes.messageId, messageId), eq(messageSwipes.id, target.id)));
        return true;
      });
    },

    // Chat Connections

    /** Bidirectionally link two chats. */
    async connectChats(chatIdA: string, chatIdB: string) {
      const timestamp = now();
      await db.update(chats).set({ connectedChatId: chatIdB, updatedAt: timestamp }).where(eq(chats.id, chatIdA));
      await db.update(chats).set({ connectedChatId: chatIdA, updatedAt: timestamp }).where(eq(chats.id, chatIdB));
    },

    /** Remove the bidirectional link for a chat (and its partner). */
    async disconnectChat(chatId: string) {
      const chat = await this.getById(chatId);
      if (!chat) return;
      const parsed = typeof chat.connectedChatId === "string" ? chat.connectedChatId : null;
      const timestamp = now();
      await db.update(chats).set({ connectedChatId: null, updatedAt: timestamp }).where(eq(chats.id, chatId));
      if (parsed) {
        await db.update(chats).set({ connectedChatId: null, updatedAt: timestamp }).where(eq(chats.id, parsed));
      }
    },

    // OOC Influences

    /** Create a queued influence from a conversation → its connected roleplay. */
    async createInfluence(sourceChatId: string, targetChatId: string, content: string, anchorMessageId?: string) {
      const id = newId();
      await db.insert(oocInfluences).values({
        id,
        sourceChatId,
        targetChatId,
        content,
        anchorMessageId: anchorMessageId ?? null,
        consumed: "false",
        createdAt: now(),
      });
      return id;
    },

    async listPendingInfluences(targetChatId: string) {
      return db
        .select()
        .from(oocInfluences)
        .where(and(eq(oocInfluences.targetChatId, targetChatId), eq(oocInfluences.consumed, "false")))
        .orderBy(oocInfluences.createdAt);
    },

    /** Look up one influence row by id, scoped to targetChatId when known so sharded storage stays unit-scoped. */
    async getInfluenceById(id: string, targetChatId?: string) {
      const condition = targetChatId
        ? and(eq(oocInfluences.targetChatId, targetChatId), eq(oocInfluences.id, id))
        : eq(oocInfluences.id, id);
      const [row] = await db.select().from(oocInfluences).where(condition);
      return row ?? null;
    },

    /** Get unconsumed influences anchored on a specific Conversation message. */
    async listPendingInfluencesByAnchor(targetChatId: string, sourceChatId: string, anchorMessageId: string) {
      return db
        .select()
        .from(oocInfluences)
        .where(
          and(
            eq(oocInfluences.targetChatId, targetChatId),
            eq(oocInfluences.sourceChatId, sourceChatId),
            eq(oocInfluences.anchorMessageId, anchorMessageId),
            eq(oocInfluences.consumed, "false"),
          ),
        )
        .orderBy(oocInfluences.createdAt);
    },

    /** Delete one influence row by id, scoped to targetChatId when known. */
    async deleteInfluence(id: string, targetChatId?: string) {
      const condition = targetChatId
        ? and(eq(oocInfluences.targetChatId, targetChatId), eq(oocInfluences.id, id))
        : eq(oocInfluences.id, id);
      await db.delete(oocInfluences).where(condition);
    },

    /**
     * Atomically delete an influence only while it is still pending (`consumed === "false"`).
     * Returns true if a pending row was deleted, false if it was already consumed or gone.
     */
    async deletePendingInfluence(id: string, targetChatId?: string): Promise<boolean> {
      return db.transaction(async () => {
        const condition = targetChatId
          ? and(
              eq(oocInfluences.targetChatId, targetChatId),
              eq(oocInfluences.id, id),
              eq(oocInfluences.consumed, "false"),
            )
          : and(eq(oocInfluences.id, id), eq(oocInfluences.consumed, "false"));
        const [row] = await db.select({ id: oocInfluences.id }).from(oocInfluences).where(condition);
        if (!row) return false;
        await db.delete(oocInfluences).where(condition);
        return true;
      });
    },

    /**
     * Mark an influence as consumed after it's been injected. The
     * targetChatId keeps the write's unit scope resolvable when the row's
     * unit is not resident (#5592) — the caller always has it.
     */
    async markInfluenceConsumed(id: string, targetChatId?: string) {
      const condition = targetChatId
        ? and(eq(oocInfluences.targetChatId, targetChatId), eq(oocInfluences.id, id))
        : eq(oocInfluences.id, id);
      await db.update(oocInfluences).set({ consumed: "true" }).where(condition);
    },

    /** Delete all influences associated with a chat (as source or target). */
    async deleteInfluencesForChat(chatId: string) {
      await db.delete(oocInfluences).where(eq(oocInfluences.sourceChatId, chatId));
      await db.delete(oocInfluences).where(eq(oocInfluences.targetChatId, chatId));
    },

    // Conversation Notes

    /** Create a durable note from a conversation → its connected roleplay. It stays until the user clears it. */
    async createNote(sourceChatId: string, targetChatId: string, content: string, anchorMessageId?: string) {
      const id = newId();
      await db.insert(conversationNotes).values({
        id,
        sourceChatId,
        targetChatId,
        content,
        anchorMessageId: anchorMessageId ?? null,
        createdAt: now(),
      });

      return id;
    },

    /** List all durable notes targeting a chat, oldest first (for stable prompt ordering).
     *  `id` secondary sort gives deterministic ordering when timestamps tie (e.g. multiple
     *  `<note>` tags emitted in a single character response within one millisecond). */
    async listNotes(targetChatId: string) {
      return db
        .select()
        .from(conversationNotes)
        .where(eq(conversationNotes.targetChatId, targetChatId))
        .orderBy(conversationNotes.createdAt, conversationNotes.id);
    },

    async deleteNoteForChat(targetChatId: string, id: string) {
      await db
        .delete(conversationNotes)
        .where(and(eq(conversationNotes.targetChatId, targetChatId), eq(conversationNotes.id, id)));
    },

    async clearNotes(targetChatId: string) {
      await db.delete(conversationNotes).where(eq(conversationNotes.targetChatId, targetChatId));
    },

    /** Delete all notes associated with a chat (as source or target). */
    async deleteNotesForChat(chatId: string) {
      await db.delete(conversationNotes).where(eq(conversationNotes.sourceChatId, chatId));
      await db.delete(conversationNotes).where(eq(conversationNotes.targetChatId, chatId));
    },
  };
}
