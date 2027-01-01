// The file-native store without the disk: the tables in memory, the query builders, transactions, cascades and which
// chats are resident. Nothing here imports a Node module. platform/file-table-disk.ts extends FileTableStore with the
// loads, saves, storage-format migrations and the writer lease; file-backed-store.ts opens the store and re-exports
// these names.
import { logger } from "../lib/logger.js";
import { getChatResidencyPolicy, getMaxResidentChatUnits, isEagerStorageEnabled } from "../config/runtime-config.js";
import { takeRateLimitedSlot } from "../lib/log-rate-limit.js";
import { inArray, isFileCondition, type FileCondition } from "./file-query.js";
import { migrateLegacyNoodleAccountRow } from "./noodle-platform-migration.js";
import { migrateLegacyNoodlePostAccessRow } from "./noodle-access-migration.js";
import { migrateRetiredChatModeRow, RETIRED_CHAT_MODE_TABLES } from "./retired-chat-mode-migration.js";
import { migrateLegacyPersonaRow, personaRowNeedsCardMigration } from "./persona-card-migration.js";
import { isFileTable, type FileColumnValue } from "./file-schema.js";
import type { QuarantinedStorageTable } from "../platform/durable-file.js";
import { StorageWriterLeaseError, type WriterLeaseTestHooks } from "../platform/writer-lease.js";
import { createAsyncContext } from "../platform/async-context.js";
import { decodeShardKey, encodeShardKey } from "../platform/shard-file-names.js";
import { ShardFilesNotReadyError, type ShardFileNeeds, type ShardFileRef } from "./shard-file-wait.js";
import {
  addToUniqueRowIndex,
  assertUniqueChangedRows,
  assertUniqueRow,
  buildFileTableMetadata,
  cacheUniqueRowIndex,
  CASCADES,
  cloneRow,
  compareRowOrder,
  compareValues,
  DURABLE_ON_COMMIT_TABLES,
  evaluateCondition,
  FILE_BACKED_TABLES,
  fileBackedTableNameRejection,
  findMatchingRowIndex,
  findUniqueViolation,
  getColumnMeta,
  getFileTableShardStrategy,
  getMeta,
  getRegisteredFileTable,
  isColumn,
  joinCandidates,
  mergeInCanonicalOrder,
  normalizeConflictTargets,
  orderSpec,
  prepareInsertRow,
  projectRow,
  registerFileTableMetadata,
  residentValue,
  resolveValue,
  SET_NULL_RELATIONS,
  SHARDED_TABLE_SET,
  tableNameOf,
  takeUniqueRowIndex,
  UNASSIGNED_SHARD_KEY,
  unpackVectorColumns,
  upperBoundInRowOrder,
  type ColumnMeta,
  type Condition,
  type FileBackedTable,
  type FileTableShardStrategy,
  type JoinSpec,
  type Ordering,
  type Projection,
  type SelectOptions,
  type Row,
  type RowContext,
  type Table,
  type TableMeta,
  drain,
} from "./file-table-rows.js";

type ProjectedRow<TProjection extends Projection> = {
  [TKey in keyof TProjection]: FileColumnValue<TProjection[TKey]>;
};

type FileTransactionContext = {
  snapshots: Map<string, Row[]>;
  dirtyTables: Set<string>;
  /** Shard keys written during this transaction, for the durable-rollback re-add (#4708). */
  dirtyShards: Map<string, Set<string>>;
  /**
   * Healing marks created by LAZY UNIT LOADS that ran inside this
   * transaction (#5606). Loads are not transaction mutations — their rows
   * deliberately survive a rollback via the snapshot mirror — but rollback
   * restores the live dirty maps from the pre-transaction snapshot. Without
   * these, the next flush would rewrite a stray-holding file canonically while
   * the stray rows' own shard was skipped as clean, erasing their only on-disk
   * copy. Rollback re-merges them, so a stale mark never reaches a flush
   * without the dirty keys it was created with.
   */
  loadHealDirtyShards: Map<string, Set<string>>;
  loadHealDirtyTables: Set<string>;
  flushed: boolean;
};

/** One load round under waitForShardFiles: the files it waited for and what has to wait for the next round. */
type ShardFileRound = {
  /** shardFileKey of every file the round waited for. */
  files: ReadonlySet<string>;
  deferredUnits: Set<string>;
  deferredTables: Set<string>;
  /** The unit or whole table being read and its files in read order, to undo a round that throws part-way. */
  reading: { unit: string | null; table: string | null; files: ShardFileRef[] } | null;
};

const shardFileKey = (file: ShardFileRef) => `${file.table}/${file.name}`;

/** How often one operation is retried after waiting for the files it named, before the error reaches its caller. */
const SHARD_FILE_RETRY_LIMIT = 10;

/** Counts-only view of the live store, for the admin runtime diagnostics endpoint. */
export type FileStoreStats = {
  tables: Record<string, { rows: number; lazy: boolean; fullyResident: boolean }>;
  residentChatUnits: number;
  dirtyTables: string[];
  lastFlushError: string | null;
  quarantinedTables: number;
};

/** One shard file of a table as it is on disk, from peekShardFiles. */
export type PeekedShardFile = {
  /** The file's name without its extension, shared by its .bak: encodeShardKey of the chat id. */
  name: string;
  /** The chat the file belongs to, or null when its name cannot say (a hashed long id, or a name the store does not write). */
  chatId: string | null;
  /** Only the .bak is on disk, left by an interrupted flush; read() parses the .bak. */
  backupOnly: boolean;
  /**
   * Parses the file and returns its JSON root as stored, with no row checks or migrations. Rejects when unreadable.
   * Reads synchronously, so awaiting it lets no timer or flush run between the listing and the read. On a host with
   * waitForShardFiles it waits for the file first, and a flush can run during that wait.
   */
  read: () => Promise<unknown>;
  /** The same as read(), but the file is read off the event loop, for scans over large shards that need no such guarantee. */
  readInBackground: () => Promise<unknown>;
};

/** With `groupRows`, the longest a package table read runs before it lets other work in. */
const PACKAGE_READ_STRETCH_MS = 10;

export type RegisterTablesOptions = {
  /**
   * Keep these tables' rows in a fixed number of files (#12231). A folder that already is stays so without it.
   * A package that passes this must await registerTables: it answers a promise on a computer too, and the read pauses.
   */
  groupRows?: boolean;
};

export type FileNativeStoreController = {
  flush: () => Promise<void>;
  close: () => Promise<void>;
  /**
   * Writes what this start learned from the message files to the file the next start reads in their place
   * (platform/message-index-cache.ts), when that file lacks some of it. Once per start, after the server answers. It
   * never rejects: without the file, the next start reads every message file.
   */
  saveMessageIndexCache: () => Promise<void>;
  rootDir: string;
  getQuarantinedTables: () => QuarantinedStorageTable[];
  /** Chat units currently resident under lazy loading (#5592) — diagnostics and regression introspection. */
  getResidentChatUnits: () => ReadonlySet<string>;
  /**
   * Flushes, then keeps at most `keep` clean chat units resident (least recently used go first).
   * For long write-only runs such as a bulk import, which otherwise keep every chat they wrote in
   * memory until the process exits. A no-op for tables already fully resident.
   */
  trimResidentChatUnits: (keep: number) => Promise<void>;
  /**
   * Reads every row of the given lazy tables a few chats at a time, letting each batch leave memory
   * before the next loads, so a backup no longer needs the whole library in memory at once. Rows
   * arrive exactly as an unprojected select returns them. Returns the tables it covered; any other
   * table (not lazy, already fully resident, or an install with misfiled rows) is the caller's to
   * read with a plain select. An empty result after rows were visited means the scan could not be
   * trusted (misfiled rows found while loading, or a write moved a row to another chat): discard
   * what was visited and read every table with a plain select.
   */
  scanLazyTablesByChat: (
    tables: readonly string[],
    visit: (rowsByTable: ReadonlyMap<string, Record<string, unknown>[]>) => Promise<void>,
  ) => Promise<ReadonlySet<string>>;
  /**
   * A table's shard files read straight off disk, to look at chats without loading them: no chat
   * becomes resident, and nothing is written, recovered, quarantined or migrated. With `chatId`,
   * that chat's file (none when it has no file); without, every shard file of the table, sorted by
   * name. A file whose primary is gone but whose .bak remains is listed as `backupOnly`. A primary
   * that cannot be parsed is not swapped for its .bak: read() rejects, and recovery is left to the
   * loader. Files of chats in `skip` are left out. Disk holds the current rows only for chats that
   * are not resident, in a lazy table that is not fully resident. Async for backends whose file
   * API is; listing here is synchronous, so awaiting it never lets timers or flushes run.
   */
  peekShardFiles: (
    table: string,
    options?: { chatId?: string; skip?: ReadonlySet<string> },
  ) => Promise<PeekedShardFile[]>;
  /**
   * Lazy tables that an unscopable query permanently converted to fully resident
   * (#5611) — diagnostics and regression introspection. Empty is the healthy state.
   */
  getFullyResidentLazyTables: () => ReadonlySet<string>;
  /**
   * True on a transaction's own async path (its callback and everything it awaits). Writes from other paths wait for
   * the transaction to finish, so code there must not wait on a lock whose holder may be one of those writes: take
   * such locks (the character update queue, #10173) before the transaction, never inside it.
   */
  inTransaction: () => boolean;
  /**
   * Run `fn` outside any transaction's async context, for starting a timer or background job from inside a write:
   * otherwise it inherits the context, and its own transactions would look nested and skip the queue.
   */
  outsideTransaction: <T>(fn: () => T) => T;
  /**
   * Snapshot of every in-memory row of one table across all resident units
   * (#5613) — for cross-chat scans that must see rows the condition language
   * cannot address (null/malformed owner keys in the UNASSIGNED unit). The
   * row objects are shared and must be treated as immutable.
   */
  getResidentLazyRows: (table: string) => ReadonlyArray<Record<string, unknown>>;
  /**
   * Marks shard keys dirty without touching LRU state. Present ONLY when the
   * store was created with test hooks — production controllers never expose
   * an arbitrary dirty-mark mutation.
   */
  markShardDirty?: (table: string, shardKeys: Iterable<string>) => void;
  /**
   * Monotonic per-table change counter (#4705): bumped on writes, load-created
   * repairs and rollback, so pollers can skip work when a table hasn't changed.
   * Deliberately NOT rolled back on transaction rollback — a spurious wake is
   * safe, a missed one is not. 0 = never changed in this process.
   */
  getTableWriteGeneration: (table: string) => number;
  /**
   * Cheap read-only counters for the admin runtime diagnostics endpoint:
   * in-memory row counts per table (resident rows only for lazy tables),
   * resident chat units, pending dirty tables and the last flush failure.
   * Optional so hand-built controllers in tests stay valid.
   */
  getStorageStats?: () => FileStoreStats;
  /**
   * Adds capability-package-owned file tables to the live store: host
   * integration for downloaded packages that declare their own storage.
   * Packages activate after initialize(), so this integrates
   * a table into an already-running store rather than at boot. Names that fail
   * validation, or that a table already claims, are skipped and logged — one bad
   * package table must never abort host startup.
   *
   * Registered tables persist exactly like the Engine's own — they flush, they
   * appear in the snapshot manifest, and a full data-directory backup captures
   * them. They are deliberately NOT part of profile export/import; see the note
   * beside profileTableObjects in services/backup/profile-rows.ts for why.
   *
   * KNOWN CONSTRAINT — the registries are PROCESS-GLOBAL, not per store. A name
   * registered here stays in tableMetasByName/FILE_BACKED_TABLES for the life of
   * the process, so a store constructed later against a DIFFERENT storage
   * directory already knows the name and boot-loads it from its own directory,
   * where it finds nothing. That degrades to an empty table, never to corruption
   * or a cross-directory read. It is accepted because production runs one store
   * per process, and because the alternative — instance registries — means
   * threading them through getMeta() and the whole module-level lookup surface.
   * Per-instance registration is the correct fix if the Engine ever runs more
   * than one store at a time. Until then: a test that constructs several stores
   * MUST give each scenario a distinct table name, or its second store will
   * silently exercise the boot loader instead of this method.
   *
   * Await it: with waitForShardFiles (the phone apps) or with `groupRows` it answers a promise, and the tables are
   * there once that resolves. Otherwise it registers them before it returns and answers undefined.
   */
  registerTables: (tables: readonly unknown[], options?: RegisterTablesOptions) => void | Promise<void>;
};

export type FileNativeDB = {
  select: {
    (projection?: undefined, options?: SelectOptions): SelectFromBuilder<undefined>;
    <TProjection extends Projection>(projection: TProjection): SelectFromBuilder<TProjection>;
  };
  /**
   * How many rows match. Read it with `await`, never `.then()`: with waitForShardFiles it is a promise that waits for
   * the files, and on Node, which counts at once, it is the number itself. Typed as a promise on both hosts, so using
   * a count as a number without `await` does not compile, instead of going wrong on the phone alone.
   */
  count: (table: Table, condition?: Condition) => PromiseLike<number>;
  insert: (table: Table) => InsertBuilder;
  update: (table: Table) => UpdateSetBuilder;
  delete: (table: Table) => DeleteBuilder;
  transaction: <T>(fn: (tx: FileNativeDB) => Promise<T> | T) => Promise<T>;
  /** Reads inside `fn` see committed rows and wait for neither a transaction nor a disk flush. */
  readCommitted: <T>(fn: () => Promise<T> | T) => Promise<T>;
  _fileStore: FileNativeStoreController;
};

export type FileNativeStoreTestHooks = WriterLeaseTestHooks & {
  beforeTableWrite?: (table: string, serializedRows: string) => Promise<void> | void;
  /**
   * Called instead of a disk write when a flush finds the serialized content
   * identical to what this process last wrote to that still-unchanged file.
   * `beforeTableWrite` still runs first, so failure-injection hooks keep firing.
   */
  onTableWriteSkipped?: (table: string) => void;
  /**
   * Regression seam (#5631): runs after a plain (non-transaction) write has
   * cleared the write gate, before its mutation applies. Lets a regression
   * place the apply at a chosen point relative to a transaction's lifecycle.
   * Never invoked for transaction-context writes.
   */
  afterWritableTurn?: () => Promise<void> | void;
};

type SelectFromBuilder<TProjection extends Projection | undefined> = {
  from: <TTable extends Table>(
    table: TTable,
  ) => SelectQueryBuilder<TProjection extends Projection ? ProjectedRow<TProjection> : TTable["$inferSelect"]>;
};

type SelectQueryBuilder<TResult> = PromiseLike<TResult[]> & {
  innerJoin: (table: Table, condition: Condition) => SelectQueryBuilder<any>;
  where: (condition: Condition) => SelectQueryBuilder<TResult>;
  orderBy: (...orderings: Ordering[]) => SelectQueryBuilder<TResult>;
  limit: (limit: number) => SelectQueryBuilder<TResult>;
  offset: (offset: number) => SelectQueryBuilder<TResult>;
  run: () => Promise<TResult[]>;
};

type InsertBuilder = {
  values: (rows: Row | Row[]) => InsertValuesBuilder;
};

type UpdateSetBuilder = {
  set: (patch: Row | ((row: Readonly<Row>) => Row | null)) => UpdateWhereBuilder;
};

type UpdateWhereBuilder = Executable<void> & {
  where: (condition: Condition) => Executable<void>;
};

type DeleteBuilder = Executable<void> & {
  where: (condition: Condition) => Executable<void>;
};

type Executable<T> = PromiseLike<T> & {
  run: () => Promise<T>;
  catch: Promise<T>["catch"];
  finally: Promise<T>["finally"];
};

/** Every insert resolves to the number of rows it added; a row a conflict updated isn't counted. */
type InsertValuesBuilder = Executable<number> & {
  onConflictDoUpdate: (config: { target: unknown; set: Row }) => Executable<number>;
  /**
   * Skips a row that clashes with an existing one on `target` or on any unique constraint, leaving
   * the existing row as it is. Resolves to the number of rows inserted.
   */
  onConflictDoNothing: (config: { target: unknown }) => Executable<number>;
};

const SAVE_DEBOUNCE_MS = 750;

/**
 * Chat-unit lazy tier (#5592). These tables do not load at boot: their rows
 * enter memory one CHAT UNIT at a time — every table's shard for a given
 * chatId loads together, on first touch, and leaves together when the unit is
 * evicted. Loading whole units at once is what keeps intra-chat cascades and
 * the messages<->message_swipes coupling total over resident rows.
 *
 * Membership rule: exactly the chatId-keyed tables (targetChatId for the two
 * cross-chat inbox tables) plus message_swipes, whose shard resolves through
 * the parent-message index. chat_summary_entries has a chatId too but stays
 * resident, so that reading every chat's summaries loads no chat's messages.
 * Everything else — including tables sharded by
 * characterId/lorebookId/presetId/storyboardId and every table with a unique
 * key beyond its primary key — stays fully resident so cross-shard uniqueness
 * and non-chat cascades see every row.
 *
 * MARINARA_EAGER_STORAGE=1 empties the tier and restores the eager boot as a
 * field escape hatch.
 */
export const LAZY_UNIT_TABLES: ReadonlySet<string> = isEagerStorageEnabled()
  ? new Set()
  : new Set([
      "messages",
      "message_swipes",
      "memory_chunks",
      "advanced_memory_records",
      "chat_summary_embeddings",
      "agent_runs",
      "agent_memory",
      "chat_images",
      "game_state_snapshots",
      "spatial_context_snapshots",
      "game_engine_state",
      "game_checkpoints",
      "game_scene_videos",
      "game_turn_storyboards",
      "game_dice_pools",
      "game_world_snapshots",
      "mari_workspace_context",
      "ooc_influences",
      "conversation_notes",
      "message_trash",
      "conversation_call_sessions",
      "conversation_call_messages",
    ]);

/**
 * Per-unit load order (#5592): Set iteration preserves the declaration
 * order above, which lists messages before message_swipes for the same reason
 * boot's shardLoadOrder does — a swipe's shard key resolves through its parent
 * message, so within one unit the messages shard must land first.
 */
export const LAZY_UNIT_LOAD_ORDER: readonly string[] = [...LAZY_UNIT_TABLES];

/** Give back unused whole-table leases and, with the default limit, idle chats. */
const RESIDENCY_IDLE_RELEASE_MS = 5 * 60_000;
/** Keep a pair of chats in memory for switching and operations that use both. */
const MIN_RESIDENT_CHATS = 2;
/** Chats per batch when a backup reads the lazy tables chat by chat. */
const LAZY_SCAN_BATCH_UNITS = 16;
/** Delay before a read that pushed residency past the cap gets its eviction sweep. */
const RESIDENCY_TRIM_DELAY_MS = 2_000;
/** A chat load or shard save at least this long is logged above debug (#10574). */
const SLOW_STORAGE_STEP_MS = 500;

/**
 * One line per chat load or shard save, so a slow one shows in the log. A load reads and parses synchronously and
 * blocks every request while it runs, so a slow load logs at warn. A save yields while sliced saves are on, so a slow
 * one logs at info. Under SLOW_STORAGE_STEP_MS both stay at debug; above it, one line per key per minute. The level
 * and the rate limit are checked before fields() runs, because the load fields stat the chat's files.
 */
export function logStorageStep(kind: "load" | "save", key: string, ms: number, fields: () => Record<string, unknown>) {
  const elapsedMs = Math.round(ms);
  if (elapsedMs >= SLOW_STORAGE_STEP_MS) {
    const level = kind === "load" ? "warn" : "info";
    // A line the level hides must not use up the key's slot for the minute.
    if (!logger.isLevelEnabled(level)) return;
    const suppressed = takeRateLimitedSlot(`file-storage.slow-${kind}:${key}`);
    if (suppressed === null) return;
    logger[level](
      {
        event: `storage.${kind}`,
        key,
        elapsedMs,
        ...fields(),
        ...(suppressed > 0 ? { suppressedRepeats: suppressed } : {}),
      },
      kind === "load"
        ? "[file-storage] Loading chat %s took %d ms; other requests waited meanwhile"
        : "[file-storage] Saving %s took %d ms",
      key,
      elapsedMs,
    );
  } else if (logger.isLevelEnabled("debug")) {
    logger.debug(
      { event: `storage.${kind}`, key, elapsedMs, ...fields() },
      "[file-storage] %s %s in %d ms",
      kind === "load" ? "Loaded chat" : "Saved",
      key,
      elapsedMs,
    );
  }
}

/**
 * Whether a table is in the lazy per-chat residency TIER in this process
 * (false for every table under MARINARA_EAGER_STORAGE). This is static tier
 * membership only — a lazy table can still have been converted to fully
 * resident at runtime by an unscopable query, in which case memory (not the
 * shard files) is the truth. Callers that read shard files from disk directly
 * (#5612) must check BOTH: this predicate AND the store controller's
 * getFullyResidentLazyTables().
 */
export function isLazyUnitTable(table: string): boolean {
  return LAZY_UNIT_TABLES.has(table);
}

export function migrateFileBackedRow(table: string, row: Row): Row {
  if (table === "noodle_accounts") return migrateLegacyNoodleAccountRow(row);
  if (table === "noodle_posts") return migrateLegacyNoodlePostAccessRow(row);
  if ((RETIRED_CHAT_MODE_TABLES as readonly string[]).includes(table)) return migrateRetiredChatModeRow(row);
  if (table === "personas") return migrateLegacyPersonaRow(row);
  return row;
}

export function fileBackedRowNeedsMigration(table: string, row: Row): boolean {
  if (row.mode === "visual_novel" && (RETIRED_CHAT_MODE_TABLES as readonly string[]).includes(table)) return true;
  if (table === "noodle_accounts") return row.platform === undefined;
  if (table === "noodle_posts") {
    return (row.access !== "public" && row.access !== "locked") || "ppvPrice" in row || "ppv_price" in row;
  }
  if (table === "personas") return personaRowNeedsCardMigration(row);
  return false;
}

function executable<T>(operation: () => T | Promise<T>): Executable<T> {
  let promise: Promise<T> | null = null;
  const getPromise = () => {
    promise ??= Promise.resolve().then(operation);
    return promise;
  };
  return {
    run: getPromise,
    then: (onfulfilled, onrejected) => getPromise().then(onfulfilled, onrejected),
    catch: (onrejected) => getPromise().catch(onrejected),
    finally: (onfinally) => getPromise().finally(onfinally),
  };
}

export abstract class FileTableStore {
  protected tables = new Map<string, Row[]>();
  protected dirtyTables = new Set<string>();
  /**
   * Pending shard keys (RAW keys, not encoded) per sharded table (#4708).
   * Parallel to dirtyTables — NEVER encoded into it: the transaction context's
   * table-name set doubles as the rollback-snapshot key set, and a synthetic
   * "messages/<id>" entry there would restore a phantom table over the real one.
   */
  protected dirtyShards = new Map<string, Set<string>>();
  /** messageId -> chatId, so swipe writes resolve their shard in O(1) (#4708). */
  protected messageShardIndex = new Map<string, string>();
  /**
   * ENCODED filenames of physical shard files found at load holding rows that
   * belong to OTHER shards. Logical-key dirtying alone never touches such a
   * file (the flush writes the rows' real shards and skips this one), so it
   * would reintroduce its stray rows on every startup. The next flush
   * rewrites each canonically or deletes it; cleared per table afterwards.
   */
  protected staleShardFiles = new Map<string, Set<string>>();
  /**
   * Tables whose in-memory rows are the complete row set (#5592): every table
   * outside the lazy tier, and a lazy table while an unbounded query's lease on
   * it lasts. "Dirty key with no rows means the shard was emptied" holds only
   * for these tables and for loaded units, so the shard-deletion gate in
   * saveShardedTable refuses to unlink any other file and re-queues the key as
   * dirty. A table must leave this set BEFORE its rows drop.
   */
  protected fullyResidentTables = new Set<string>(FILE_BACKED_TABLES.filter((table) => !LAZY_UNIT_TABLES.has(table)));
  /**
   * Chat units whose shards are resident across every lazy table (#5592). A
   * unit loads whole — messages before message_swipes, mirroring boot order —
   * and evictUnit unloads it whole. The unassigned pseudo-unit is loaded at
   * boot and stays: orphan-row healing (reindexMovedMessages) requires the
   * orphan swipes resident, and the shard is pathological-tiny by design.
   */
  protected loadedUnits = new Set<string>();
  /**
   * Primary keys whose RESIDENT copy came from a foreign shard file (#5592) — per table. The eager loader's dedup rule is "the canonical
   * file's copy beats a stray copy"; under per-file loading the stray can
   * arrive first, so its ids are marked here and the canonical file's copy
   * replaces them when it loads. Every load operation is synchronous and
   * pulls a stray's canonical unit in transitively, so no write can observe
   * the stray copy in between; an entry only outlives its operation when the
   * canonical file does not exist at all (the stray holds the only copy).
   */
  private strayResidentIds = new Map<string, Set<string>>();
  /**
   * Every shard discovered for a lazy table at boot (#5592),
   * INCLUDING bak-only leftovers whose primary vanished in a crash — the
   * per-unit load index. Distinct from knownShardFiles, which keeps its
   * "primary physically on disk" meaning for the manifest and the flush
   * skip-set: counting a bak-only shard there would report a phantom.
   */
  protected lazyDiscoveredShards = new Map<string, Set<string>>();
  /**
   * Physical shard files (encoded names) that hold MESSAGES rows belonging to
   * a different unit than the file itself, keyed by the OWNING unit (#5592). The eager loader saw misfiled rows because it
   * read every file; per-unit loading must know where a unit's strays
   * physically live, or a chatId/id-scoped query for the owning unit loads
   * only the unit's own file and the misfiled row stays invisible until its
   * host unit happens to load. Built during the boot harvest (which already
   * parses every messages shard) and consumed on the owning unit's load.
   */
  protected messageStrayFilesByUnit = new Map<string, Set<string>>();
  /**
   * Shard files already read by loadShardFileSync, per table. Files load at
   * most once by design; this set makes that structural (a stray-holding file
   * can be reached via its own unit, another unit's transitive pull, a lease,
   * or the stray index) instead of relying on callers to dedup — a re-read
   * would spuriously stale-mark the file via the duplicate-drop path.
   */
  protected loadedShardEncodings = new Map<string, Set<string>>();
  /**
   * Units excluded from eviction (#5592). Seeded with the unassigned
   * pseudo-unit (orphan healing needs it resident) and extended with any unit
   * involved in a corruption-healing event (strays, duplicates, canonical
   * replacements) — those interact with per-file read-once state in ways
   * eviction should never have to reason about, and they exist only on
   * corrupt installs, so pinning costs nothing.
   */
  private pinnedUnits = new Set<string>([UNASSIGNED_SHARD_KEY]);
  /** Monotonic access clock for LRU eviction (#5592). */
  private unitTouchCounter = 0;
  /** The caps asked for by the trimResidentChatUnits calls still waiting on their flushes. */
  private waitingTrimCaps: number[] = [];
  /** Last time an unbounded query needed a whole lazy table resident (see releaseIdleTableLeases). */
  private lastUnboundedLeaseUse = 0;
  /** One pending deferred flush that lets read-only loads and idle leases shrink memory too. */
  protected residencyTrimTimer: ReturnType<typeof setTimeout> | null = null;
  private residencyTrimDue = 0;
  /** Running scanLazyTablesByChat calls, and whether a write moved a lazy row to another chat meanwhile. */
  private activeLazyScans = 0;
  private lazyScanRowMoved = false;
  private unitLastTouch = new Map<string, { order: number; at: number }>();
  /**
   * messageIds of swipes currently resolving to the unassigned shard. When
   * such a message is later INSERTED, its swipes silently regroup into the
   * chat's shard, so BOTH swipe files must be dirtied (see
   * reindexMovedMessages). Kept tiny — usually empty — so the check costs
   * nothing on the ordinary insert path.
   */
  private orphanSwipeMessageIds = new Set<string>();
  /** Monotonic per-table write counters (#4705); bumped in markDirty, never rolled back. */
  protected tableWriteGenerations = new Map<string, number>();
  protected backupRecoveredPaths = new Set<string>();
  protected dirty = false;
  protected activeFlush: Promise<void> | null = null;
  protected lastFlushError: unknown = null;
  protected debounceTimer: ReturnType<typeof setTimeout> | null = null;
  // Rollback state for the active transaction lives in this AsyncLocalStorage so
  // it is bound to the transaction's own async call path. Writes from other
  // async call paths wait for the transaction to finish and are therefore never
  // captured by (or reverted with) its rollback snapshots.
  private readonly txContext = createAsyncContext<FileTransactionContext>();
  /** Set inside readCommitted: rows() then hides the open transaction's uncommitted rows. */
  private readonly committedReadContext = createAsyncContext<true>();
  protected transactionQueue: Promise<void> = Promise.resolve();
  protected activeTransactionCount = 0;
  /**
   * The running transaction's context (#5651). The queue admits at most one
   * transaction, so a single reference suffices. Lazy loads triggered by
   * CONCURRENT requests run outside the transaction's AsyncLocalStorage
   * context but still splice rows into live tables the transaction may have
   * snapshotted - the snapshot mirror and load-heal marks must reach this
   * context regardless of who performed the load, or a rollback erases the
   * loaded rows while loadedUnits still says they are resident.
   */
  private activeTransactionContext: FileTransactionContext | null = null;
  // Transactions that have taken their queue slot but not yet incremented
  // activeTransactionCount (they are awaiting the previous transaction or an
  // in-flight flush). The plain-write gate honors this too (#5631): a write
  // passing the gate in that window could apply after the transaction's
  // first-mutation snapshot and be silently erased by a rollback.
  private pendingTransactionCount = 0;
  private transactionIdleWaiters = new Set<() => void>();
  private pendingTransactionFlush = false;
  protected quarantinedTables: QuarantinedStorageTable[] = [];
  protected writesClosed = false;
  protected closePromise: Promise<void> | null = null;
  /** The load round in progress, only ever set inside loadWithShardFiles (so never without waitForShardFiles). */
  private shardFileRound: ShardFileRound | null = null;
  /**
   * Chats whose rows are partly in memory while the chat is not loaded: a round read another chat's file that held
   * some of their rows (strays), and their own files have not been read yet, or a round failed part-way through them.
   * A flush loads them before it takes its batch, because writing such a chat's shard now would replace its file
   * with those rows alone. Always empty without waitForShardFiles, where one synchronous load pulls them in at once.
   */
  private unitsAwaitingFiles = new Set<string>();
  /** With waitForShardFiles, ends when the last registerTables call does: the next one starts reading after it. */
  private packageTablesTurn: Promise<void> = Promise.resolve();

  constructor(protected readonly testHooks?: FileNativeStoreTestHooks) {
    for (const table of FILE_BACKED_TABLES) {
      this.tables.set(table, []);
    }
  }

  // The disk work, in platform/file-table-disk.ts.
  /** Writes the dirty tables and shards a flush captured, then the manifest. */
  protected abstract saveFileSnapshots(
    dirtyTables: Set<string>,
    dirtyShards: Map<string, Set<string>>,
    staleShards: Map<string, Set<string>>,
    recoveredPaths: ReadonlySet<string>,
  ): Promise<void>;
  /** Reads one shard file of a table, at most once while it is resident, and records its healing marks. */
  protected abstract loadShardFileSync(table: string, encoded: string): Row[];
  /** Bytes on disk of a chat unit's shard files, for the load timing line only. */
  protected abstract unitShardBytes(encoded: string): number;
  /** The shard files a package table has on disk, for the wait before they are read. */
  protected abstract packageTableFiles(table: string): ShardFileRef[];
  /**
   * Reads a package table's existing shards just before the table is registered. With waitForShardFiles, a file that
   * cannot be read throws before anything is changed.
   */
  protected abstract loadRegisteredTableRows(meta: TableMeta): Generator<void, Row[]>;
  /**
   * The wait before a chat's first read, for hosts whose file reads are asynchronous (the phone apps, #11270). Node
   * and FileTableDiskStore leave it undefined, and then every load reads synchronously: each place that uses it is
   * skipped when it is undefined.
   *
   * Resolve once every listed shard file can be read synchronously (its primary and its `.bak`, which the read falls
   * back to), or is known to be absent. The store reads them in the synchronous stretch right after the promise
   * resolves and waits again before any later read, so the bytes may be dropped once read. Reject only when the files
   * cannot be fetched at all: a missing or unreadable file is not a rejection, the synchronous read reports it as it
   * does on Node. A synchronous read of a shard file that was not made readable must throw ShardFilesNotReadyError.
   */
  protected waitForShardFiles?(files: readonly ShardFileRef[]): Promise<void>;

  rows(table: Table | string) {
    const name = getMeta(table).name;
    // Plain writes wait for transactions, so the open transaction's first-mutation snapshot is the committed table.
    if (this.committedReadContext.getStore() && !this.txContext.getStore()) {
      const committed = this.activeTransactionContext?.snapshots.get(name);
      if (committed) return committed;
    }
    return this.tables.get(name) ?? [];
  }

  /**
   * Runs `fn` reading only committed rows, without waiting for an open transaction or a disk flush: a table the
   * open transaction has changed reads as it was before that transaction. Code that runs inside the transaction
   * still sees its own writes.
   */
  async readCommitted<T>(fn: () => Promise<T> | T): Promise<T> {
    return await this.committedReadContext.run(true, fn);
  }

  async transaction<T>(fn: (tx: FileNativeDB) => Promise<T> | T, tx: FileNativeDB): Promise<T> {
    // Copy-on-write rollback, isolated to this transaction's async context:
    // instead of cloning every table up front (O(total rows) per call, on the
    // per-turn setMemories hot path), snapshot each table only on its first
    // mutation by THIS transaction and restore only those. Other writes wait for
    // this transaction, then run against its committed or restored state.
    if (this.txContext.getStore()) {
      // Nested call: run inside the outer transaction's context so the whole
      // nest rolls back together; the outermost owns snapshot/restore.
      return await fn(tx);
    }
    this.assertWritable();

    let releaseTransaction!: () => void;
    const previousTransaction = this.transactionQueue;
    this.transactionQueue = new Promise<void>((resolve) => {
      releaseTransaction = resolve;
    });
    // Close the plain-write gate atomically with queue admission (#5631):
    // without the pending count, a write could pass waitForWritableTurn
    // during the awaits below (activeTransactionCount still 0), apply after
    // this transaction's first-mutation snapshot, and vanish on rollback.
    this.pendingTransactionCount++;
    let ctx!: FileTransactionContext;
    let dirtySnapshot!: boolean;
    let dirtyTablesSnapshot!: Set<string>;
    let dirtyShardsSnapshot!: Map<string, Set<string>>;
    try {
      await previousTransaction;
      // Loop, not check-once (#5652): two flushes can be parked on the same
      // activeFlush with the second subscribed first. When it resolves, that
      // flush's recursion re-enters before this continuation resumes, sees no
      // active transaction, captures the dirty set, and installs a NEW
      // activeFlush - a single consumed check would sail past it and run the
      // callback concurrently with its I/O, letting saveFileSnapshots persist
      // uncommitted rows that a rollback then leaves on disk with no dirty
      // mark. The recursing flush assigns activeFlush synchronously before
      // its first await, so a re-check after every wake always observes it.
      while (this.activeFlush) await this.activeFlush;
      ctx = {
        snapshots: new Map<string, Row[]>(),
        dirtyTables: new Set<string>(),
        dirtyShards: new Map<string, Set<string>>(),
        loadHealDirtyShards: new Map<string, Set<string>>(),
        loadHealDirtyTables: new Set<string>(),
        flushed: false,
      };
      dirtySnapshot = this.dirty;
      dirtyTablesSnapshot = new Set(this.dirtyTables);
      // Deep copy — a shallow one would let in-transaction writes mutate the
      // snapshot's Sets and corrupt the rollback state (#4708).
      dirtyShardsSnapshot = new Map([...this.dirtyShards].map(([table, keys]) => [table, new Set(keys)]));
      // Handoff is synchronous, so the combined gate count never dips to zero
      // between reservation and activation. Nothing after the increment can
      // throw inside this try, so the reservation can never leak.
      this.activeTransactionCount++;
      this.activeTransactionContext = ctx;
      this.pendingTransactionCount--;
    } catch (err) {
      this.pendingTransactionCount--;
      releaseTransaction();
      throw err;
    }

    try {
      const result = await this.txContext.run(ctx, () => fn(tx));
      // Flush on commit only for tables whose durability the caller reasons about across a
      // crash (attempt claims must never be replayed as free budget). Everything else keeps
      // the batched flush: this runs on hot per-turn paths like setMemories.
      if ([...ctx.dirtyTables].some((table) => DURABLE_ON_COMMIT_TABLES.has(table))) {
        await this.txContext.run(ctx, () => this.flush(true, true));
      }
      return result;
    } catch (err) {
      for (const tableName of ctx.dirtyTables) {
        const snapshot = ctx.snapshots.get(tableName);
        if (snapshot) this.tables.set(tableName, snapshot);
        // Restoring rows is itself a visible mutation, so it must bump the
        // write generation (#4705): a reader that sampled DURING the
        // transaction may have stored a generation derived from uncommitted
        // rows — without this bump, that stale conclusion would match the
        // live generation after rollback and never be re-examined.
        this.tableWriteGenerations.set(tableName, (this.tableWriteGenerations.get(tableName) ?? 0) + 1);
      }
      this.dirty = dirtySnapshot;
      this.dirtyTables = dirtyTablesSnapshot;
      this.dirtyShards = dirtyShardsSnapshot;
      // Re-merge the healing marks of lazy unit loads that ran inside the
      // transaction (#5606): their rows and stale-file marks survive the
      // rollback, so the paired dirty keys must too (see
      // FileTransactionContext.loadHealDirtyShards).
      if (ctx.loadHealDirtyTables.size > 0) {
        this.dirty = true;
        for (const table of ctx.loadHealDirtyTables) this.dirtyTables.add(table);
        for (const [table, keys] of ctx.loadHealDirtyShards) {
          const set = this.dirtyShards.get(table) ?? new Set<string>();
          for (const key of keys) set.add(key);
          this.dirtyShards.set(table, set);
        }
      }
      // Rollback restored the full messages array — the shard index must
      // match the restored rows, not the rolled-back ones (#4708).
      if (ctx.dirtyTables.has("messages")) this.rebuildMessageShardIndex();
      // Same for the orphan markers: a rolled-back parent insert consumed a
      // marker via reindexMovedMessages, and a rolled-back swipe insert may
      // have added one. Rebuild from the restored rows against the rebuilt
      // index, or a later real parent insert would not dirty the unassigned
      // swipe shard.
      if (ctx.dirtyTables.has("messages") || ctx.dirtyTables.has("message_swipes")) {
        this.rebuildOrphanSwipeMessageIds();
      }
      if (ctx.flushed) {
        this.dirty = true;
        for (const tableName of ctx.dirtyTables) this.dirtyTables.add(tableName);
        // Disk was already touched mid-transaction: the affected shards must
        // be rewritten from the restored rows too (#4708).
        for (const [table, keys] of ctx.dirtyShards) {
          const set = this.dirtyShards.get(table) ?? new Set<string>();
          for (const key of keys) set.add(key);
          this.dirtyShards.set(table, set);
        }
        try {
          await this.txContext.run(ctx, () => this.flush(true, true));
        } catch (rollbackError) {
          throw new AggregateError([err, rollbackError], "File-storage transaction and durable rollback both failed");
        }
      }
      throw err;
    } finally {
      this.activeTransactionCount--;
      if (this.activeTransactionContext === ctx) this.activeTransactionContext = null;
      if (this.activeTransactionCount === 0) {
        for (const resolve of this.transactionIdleWaiters) resolve();
        this.transactionIdleWaiters.clear();
      }
      releaseTransaction();
      if (this.pendingTransactionFlush) {
        this.pendingTransactionFlush = false;
        if (!this.writesClosed) void this.flush();
      }
    }
  }

  protected async waitForTransactions(): Promise<void> {
    if (this.activeTransactionCount === 0) return;
    await new Promise<void>((resolve) => this.transactionIdleWaiters.add(resolve));
  }

  private async waitForWritableTurn(): Promise<void> {
    this.assertWritable();
    if (this.txContext.getStore()) return;
    // Loop: a wake at activeTransactionCount === 0 can still land inside
    // another transaction's reservation window (#5631), so re-check both
    // counters after every wait. The idle waiters only fire on active-count
    // transitions, so the pending-only case waits on the transaction queue
    // instead (resolved when the queued transaction fully finishes).
    while (this.activeTransactionCount > 0 || this.pendingTransactionCount > 0) {
      if (this.activeTransactionCount > 0) {
        await this.waitForTransactions();
      } else {
        await this.transactionQueue;
      }
    }
    await this.testHooks?.afterWritableTurn?.();
  }

  private assertWritable() {
    if (this.writesClosed && !this.txContext.getStore()) {
      throw new StorageWriterLeaseError("File-native storage is closing or closed and cannot accept writes.");
    }
  }

  /**
   * The transaction context a LOAD-side effect must mirror into: the caller's
   * own (in-context loads) or the active transaction's (loads performed by a
   * concurrent request while a transaction is open, #5651).
   */
  private loadEffectTransactionContext(): FileTransactionContext | null {
    return this.txContext.getStore() ?? (this.activeTransactionCount > 0 ? this.activeTransactionContext : null);
  }

  /**
   * Mirrors a LOAD-created healing mark into the active transaction so a
   * rollback can re-merge it (#5606) — see FileTransactionContext.
   */
  protected recordLoadHealMarks(table: string, keys?: Iterable<string>) {
    this.tableWriteGenerations.set(table, (this.tableWriteGenerations.get(table) ?? 0) + 1);
    const ctx = this.loadEffectTransactionContext();
    if (!ctx) return;
    ctx.loadHealDirtyTables.add(table);
    if (keys) {
      const set = ctx.loadHealDirtyShards.get(table) ?? new Set<string>();
      for (const key of keys) set.add(key);
      ctx.loadHealDirtyShards.set(table, set);
    }
  }

  /**
   * Snapshot a table's current rows the first time the active transaction mutates
   * it, so a rollback can restore just that table. No-op outside a transaction
   * context (so concurrent non-transactional writes are not captured) or after
   * the table has already been snapshotted this transaction. Must be called
   * BEFORE the in-place mutation so the snapshot captures the pre-mutation state.
   */
  private recordTxMutation(tableName: string) {
    const ctx = this.txContext.getStore();
    if (!ctx) return;
    if (ctx.dirtyTables.has(tableName)) return;
    const currentRows = this.tables.get(tableName);
    // Shallow copy is a full rollback snapshot because row objects are
    // immutable (#5592): mutations replace rows in NEW arrays, so
    // the referenced objects cannot change under the snapshot.
    ctx.snapshots.set(tableName, currentRows ? currentRows.slice() : []);
    ctx.dirtyTables.add(tableName);
  }

  select<TProjection extends Projection | undefined = undefined>(
    projection?: TProjection,
    options?: SelectOptions,
  ): SelectFromBuilder<TProjection> {
    return {
      from: (table) => new SelectQuery(this, getMeta(table), projection, options) as never,
    };
  }

  /**
   * Single-table WHERE evaluation shared by count() and the no-join select path
   * (#5592). One RowContext is reused across the whole scan: the evaluator reads
   * it synchronously and never retains the reference, so only rows that match
   * cost a context, in the callers that need real contexts downstream.
   */
  *matchingRows(meta: TableMeta, condition: Condition | undefined): IterableIterator<Row> {
    this.ensureQueryScopeLoaded(meta, condition);
    const ctx: RowContext = { rows: {}, baseTable: meta.name, joined: false };
    for (const row of this.rows(meta.name)) {
      ctx.rows[meta.name] = row;
      if (evaluateCondition(condition, ctx)) yield row;
    }
  }

  count(table: Table, condition?: Condition) {
    const meta = getMeta(table);
    // Without waitForShardFiles this counts at once and returns the number (#11389).
    return this.runWithShardFiles(() => {
      let count = 0;
      for (const _row of this.matchingRows(meta, condition)) count += 1;
      return count;
    });
  }

  insert(table: Table): InsertBuilder {
    const meta = getMeta(table);
    return {
      values: (rows) => {
        // Without `set`, a conflicting row is skipped and the existing row kept.
        const runInsert = (onConflict?: { target: unknown; set?: Row }) =>
          this.writeOperation(async () => {
            await this.waitForWritableTurn();
            this.assertWritable();
            const conflictColumns = normalizeConflictTargets(onConflict?.target);
            const inputRows = Array.isArray(rows) ? rows : [rows];
            // Normalize ONCE, before unit selection: raw input may carry
            // dbName-form keys (chat_id), which shardKeyForRow cannot read —
            // scoping from raw rows would load the unassigned unit instead of
            // the destination chat and the duplicate scan below would miss
            // that chat's on-disk rows. Preparing here also keeps
            // function-valued column defaults generated exactly once.
            const preparedRows = inputRows.map((input) => prepareInsertRow(meta, input));
            // Load the destination units BEFORE the duplicate/uniqueness scan
            // (#5592): onConflict matching and assertUniqueRow are
            // only sound against the unit's full row set. A key with no shard
            // on disk (a brand-new chat) is simply marked loaded.
            if (LAZY_UNIT_TABLES.has(meta.name) && !this.fullyResidentTables.has(meta.name)) {
              const destinationKeys = this.shardKeysForRows(meta.name, preparedRows);
              // Primary-key uniqueness is table-wide, not per-unit. For
              // messages the complete harvest index can name the unit that
              // already owns an incoming id — load it too, so the duplicate
              // scan and conflict matching see the existing row exactly as
              // the eager store did (id-preserving chat imports are the
              // realistic cross-unit collision source).
              if (meta.name === "messages") {
                for (const row of preparedRows) {
                  if (typeof row.id !== "string") continue;
                  const owner = this.messageShardIndex.get(row.id);
                  if (owner !== undefined) destinationKeys.add(owner);
                }
              }
              this.ensureUnitsLoaded(destinationKeys);
            }
            const target = this.rows(meta.name);
            // Pointer copy, not per-row clones (#5592, #4730): row objects
            // are immutable once installed — every mutation path REPLACES a
            // row — so sharing them between the old and new arrays is safe.
            let nextRows = target.slice();
            const affectedRows: Row[] = [];
            let inserted = 0;
            // Lazy-table rows waiting to be merged into canonical order in one pass (see
            // mergeInCanonicalOrder). Only used while the hash index answers uniqueness, since the
            // scan fallback and conflict matching must see every row already placed.
            const isLazyTable = LAZY_UNIT_TABLES.has(meta.name);
            let pendingLazyRows: Row[] = [];
            const placePendingLazyRows = () => {
              if (pendingLazyRows.length === 0) return;
              nextRows = mergeInCanonicalOrder(nextRows, pendingLazyRows);
              pendingLazyRows = [];
            };
            // Plain inserts check uniqueness through the hash index; upserts keep the scan, since a
            // conflict update rewrites an existing row's keys in place.
            let uniqueIndex = onConflict ? null : takeUniqueRowIndex(meta, target);
            for (const row of preparedRows) {
              const conflictKeys =
                conflictColumns.length > 0 ? conflictColumns : meta.primaryKey ? [meta.primaryKey] : [];
              const duplicateIndex = onConflict ? findMatchingRowIndex(nextRows, row, conflictKeys) : -1;
              // Like SQL's ON CONFLICT DO NOTHING without a target: a row that clashes with an
              // existing one on its key or any unique constraint is skipped, not an error.
              if (
                onConflict &&
                !onConflict.set &&
                (duplicateIndex !== -1 || findUniqueViolation(meta, nextRows, row))
              ) {
                continue;
              }
              if (onConflict && duplicateIndex !== -1) {
                if (!onConflict.set) continue;
                const existing = nextRows[duplicateIndex]!;
                const ctx = this.contextForRow(meta, existing);
                const candidate = cloneRow(existing);
                for (const [key, value] of Object.entries(onConflict.set)) {
                  const column = meta.byKey.get(key) ?? meta.byDbName.get(key);
                  candidate[column?.key ?? key] = residentValue(meta, column?.key ?? key, resolveValue(value, ctx));
                }
                assertUniqueRow(meta, nextRows, candidate, duplicateIndex);
                // Conflict updates can move a row's shard key (profile import
                // rewrites arbitrary columns) — dirty BOTH the old and new
                // shard or the old file keeps a stale duplicate (#4708).
                affectedRows.push(existing, candidate);
                this.noteLazyRowMove(meta.name, existing, candidate);
                nextRows[duplicateIndex] = candidate;
              } else {
                if (!uniqueIndex || !addToUniqueRowIndex(meta, uniqueIndex, row)) {
                  uniqueIndex = null;
                  placePendingLazyRows();
                  assertUniqueRow(meta, nextRows, row);
                }
                affectedRows.push(row);
                inserted += 1;
                if (isLazyTable && uniqueIndex) {
                  pendingLazyRows.push(row);
                } else if (isLazyTable) {
                  // Keep lazy tables in canonical order at insert time — an
                  // appended row would re-sort on the next unit reload, and
                  // orderBy-less queries must not change results with
                  // residency history (#5592).
                  nextRows.splice(upperBoundInRowOrder(nextRows, row), 0, row);
                } else {
                  nextRows.push(row);
                }
              }
            }
            placePendingLazyRows();
            // Every row was skipped: nothing changed, so nothing to dirty.
            if (affectedRows.length === 0 && preparedRows.length > 0) return 0;
            // With waitForShardFiles, a conflict update that moves a row into an unloaded chat stops here, before
            // anything changes, so the retry can wait for that chat's files; the load below then finds it in memory.
            if (this.waitForShardFiles && LAZY_UNIT_TABLES.has(meta.name) && !this.fullyResidentTables.has(meta.name)) {
              this.requireNoShardFileWait(this.shardKeysForRows(meta.name, affectedRows), []);
            }
            this.recordTxMutation(meta.name);
            this.tables.set(meta.name, nextRows);
            if (uniqueIndex) cacheUniqueRowIndex(nextRows, uniqueIndex);
            if (SHARDED_TABLE_SET.has(meta.name)) {
              const shardKeys = this.shardKeysForRows(meta.name, affectedRows);
              // A conflict update can MOVE a row's shard key (profile import
              // rewrites arbitrary columns): the destination unit must be
              // resident before its key is flushed (#5592).
              if (LAZY_UNIT_TABLES.has(meta.name) && !this.fullyResidentTables.has(meta.name)) {
                this.ensureUnitsLoaded(shardKeys);
              }
              if (meta.name === "messages") {
                this.reindexMovedMessages(affectedRows);
              }
              this.markDirty(meta.name, shardKeys);
            } else {
              this.markDirty(meta.name);
            }
            return inserted;
          });
        const builder = runInsert() as InsertValuesBuilder;
        builder.onConflictDoUpdate = (config) => runInsert(config);
        builder.onConflictDoNothing = (config) => runInsert({ target: config.target });
        return builder;
      },
    };
  }

  update(table: Table): UpdateSetBuilder {
    const meta = getMeta(table);
    return {
      set: (patch) => {
        const runUpdate = (condition?: Condition) =>
          this.writeOperation(async () => {
            await this.waitForWritableTurn();
            this.assertWritable();
            this.ensureQueryScopeLoaded(meta, condition);
            const target = this.rows(meta.name);
            const changedIndexes: number[] = [];
            const nextRows = target.map((row, index) => {
              const ctx = this.contextForRow(meta, row);
              if (!evaluateCondition(condition, ctx)) return row;
              const rowPatch = typeof patch === "function" ? patch(row) : patch;
              if (!rowPatch) return row;
              const candidate = cloneRow(row);
              for (const [key, value] of Object.entries(rowPatch)) {
                const column = meta.byKey.get(key) ?? meta.byDbName.get(key);
                candidate[column?.key ?? key] = residentValue(meta, column?.key ?? key, resolveValue(value, ctx));
              }
              changedIndexes.push(index);
              return candidate;
            });
            if (changedIndexes.length > 0) {
              assertUniqueChangedRows(meta, nextRows, changedIndexes);
              // With waitForShardFiles, an update that moves rows into an unloaded chat stops here, before anything
              // changes, so the retry can wait for that chat's files; the load below then finds it in memory.
              if (
                this.waitForShardFiles &&
                LAZY_UNIT_TABLES.has(meta.name) &&
                !this.fullyResidentTables.has(meta.name)
              ) {
                const movedRows = changedIndexes.flatMap((index) => [target[index]!, nextRows[index]!]);
                this.requireNoShardFileWait(this.shardKeysForRows(meta.name, movedRows), []);
              }
              this.recordTxMutation(meta.name);
              this.tables.set(meta.name, nextRows);
              if (SHARDED_TABLE_SET.has(meta.name)) {
                const affectedRows: Row[] = [];
                for (const index of changedIndexes) {
                  affectedRows.push(target[index]!, nextRows[index]!);
                  this.noteLazyRowMove(meta.name, target[index]!, nextRows[index]!);
                }
                const shardKeys = this.shardKeysForRows(meta.name, affectedRows);
                // An update that rewrites the shard column moves rows into a
                // unit that may not be resident yet (#5592).
                if (LAZY_UNIT_TABLES.has(meta.name) && !this.fullyResidentTables.has(meta.name)) {
                  this.ensureUnitsLoaded(shardKeys);
                }
                if (meta.name === "messages") {
                  this.reindexMovedMessages(affectedRows);
                }
                this.markDirty(meta.name, shardKeys);
              } else {
                this.markDirty(meta.name);
              }
            }
          });
        const builder = runUpdate() as UpdateWhereBuilder;
        builder.where = (condition) => runUpdate(condition);
        return builder;
      },
    };
  }

  delete(table: Table): DeleteBuilder {
    const meta = getMeta(table);
    const runDelete = (condition?: Condition) =>
      this.writeOperation(async () => {
        await this.waitForWritableTurn();
        this.assertWritable();
        // The cascades below load chats after the first row is gone, where nothing can wait. With waitForShardFiles,
        // everything the whole delete loads must be in memory before it starts; otherwise it stops here unchanged.
        if (this.waitForShardFiles) this.requireDeleteLoaded(meta, condition);
        this.deleteWhere(meta, condition);
      });
    const builder = runDelete() as DeleteBuilder;
    builder.where = (condition) => runDelete(condition);
    return builder;
  }

  async flush(force = false, throwOnError = false, allowClosed = false) {
    const transactionContext = this.txContext.getStore();
    if (this.writesClosed && !transactionContext && !allowClosed) this.assertWritable();
    // Loop, not check-once — the mirror image of transaction()'s activeFlush
    // wait (#5652). A transaction queued behind the one this flush is waiting
    // out can activate BEFORE this continuation runs. The pendingTransactionFlush
    // handoff covers that while the store is open, but it is deliberately skipped
    // once writesClosed: a check-once wait would then run saveFileSnapshots
    // concurrently with that transaction's callback during shutdown, persisting
    // uncommitted rows whose dirty marks its rollback erased.
    while (this.activeTransactionCount > 0 && !(force && transactionContext)) {
      this.pendingTransactionFlush = true;
      if (transactionContext) return;
      await this.waitForTransactions();
    }
    if (transactionContext && force) transactionContext.flushed = true;
    if (this.activeFlush) {
      await this.activeFlush;
      // An admitted flush joins shutdown's drain instead of starting a new flush after close.
      if (this.closePromise && !allowClosed && !transactionContext) {
        const activeFlushError = this.lastFlushError;
        await this.closePromise;
        if (throwOnError && activeFlushError) throw activeFlushError;
        return;
      }
      if (this.dirty || this.dirtyTables.size > 0) await this.flush(force, throwOnError, allowClosed);
      else if (throwOnError && this.lastFlushError) throw this.lastFlushError;
      return;
    }
    if (!force && !this.dirty && this.dirtyTables.size === 0) return;
    // With waitForShardFiles, a chat can be partly in memory between two load rounds. Writing its shard now would
    // replace its file with those rows alone, so it loads first, and the flush starts over: the wait may have let a
    // transaction or another flush begin.
    if (this.waitForShardFiles && this.unitsStillAwaitingFiles().length > 0) {
      try {
        await this.loadWithShardFiles({ units: this.unitsStillAwaitingFiles(), tables: [] });
      } catch (err) {
        this.lastFlushError = err;
        logger.error(err, "[file-storage] Could not load chats that are partly in memory; nothing was written");
        if (throwOnError) throw err;
        return;
      }
      // close() may have begun during the wait: join its drain, as a flush that waited for activeFlush does above.
      if (this.closePromise && !allowClosed && !transactionContext) {
        await this.closePromise;
        return;
      }
      await this.flush(force, throwOnError, allowClosed);
      return;
    }
    this.dirty = false;
    // Snapshot the dirty set and reset it BEFORE the async write. saveFileSnapshots
    // yields the event loop, so a markDirty() that interleaves during the I/O
    // must be recorded for the NEXT flush instead of being erased by a post-await
    // clear().
    const dirtyTables = this.dirtyTables;
    this.dirtyTables = new Set();
    const dirtyShards = this.dirtyShards;
    this.dirtyShards = new Map();
    // The stale-file marks are captured IN THE SAME swap as the dirty keys
    // (#5592): every stale mark is created in the same synchronous
    // block that dirties the marked file's re-homed row keys, so a flush that
    // sees the mark is guaranteed to also see those keys and write the rows'
    // canonical shards BEFORE the stale file is unlinked. Read from the live map
    // inside saveShardedTable, they could include one a lazy unit load added
    // during this flush's own awaited writes: the stale-cleanup pass would then
    // delete a freshly loaded shard file (and its .bak) while its rows existed
    // only in memory, because this flush never captured their dirty keys.
    const staleShards = this.staleShardFiles;
    this.staleShardFiles = new Map();
    // Same capture rule for the backup-recovery markers: a lazy unit load
    // during this flush's awaited writes can recover a shard from .bak and
    // mark its corrupt primary. Clearing the whole set after the write would
    // destroy that mark before the shard was ever written, and the NEXT flush
    // would refresh the valid .bak from the still-corrupt primary — leaving no
    // usable recovery source if the healing write failed. Marks travel with the
    // batch that consumes them.
    const recoveredPaths = this.backupRecoveredPaths;
    this.backupRecoveredPaths = new Set();
    if (this.waitForShardFiles) this.holdBackUnbackedMarks(dirtyShards, staleShards);
    const flush = (async () => {
      try {
        await this.saveFileSnapshots(dirtyTables, dirtyShards, staleShards, recoveredPaths);
        this.lastFlushError = null;
      } catch (err) {
        this.lastFlushError = err;
        this.dirty = true;
        // Re-mark the tables we failed to persist so they retry on the next flush
        // (without clobbering any tables marked dirty during the failed write).
        for (const table of dirtyTables) this.dirtyTables.add(table);
        for (const [table, keys] of dirtyShards) {
          const set = this.dirtyShards.get(table) ?? new Set<string>();
          for (const key of keys) set.add(key);
          this.dirtyShards.set(table, set);
        }
        for (const [table, encodings] of staleShards) {
          const set = this.staleShardFiles.get(table) ?? new Set<string>();
          for (const encoded of encodings) set.add(encoded);
          this.staleShardFiles.set(table, set);
        }
        for (const path of recoveredPaths) this.backupRecoveredPaths.add(path);
        logger.error(err, "[file-storage] Failed to persist file-native storage");
      }
    })();
    this.activeFlush = flush;
    try {
      await flush;
    } finally {
      if (this.activeFlush === flush) this.activeFlush = null;
    }
    // Eviction runs only here — the tail of the flush that actually wrote —
    // see maybeEvictUnits for why this is the one safe trigger point.
    if (!this.lastFlushError) {
      this.releaseIdleTableLeases();
      this.maybeEvictUnits();
    }
    if (throwOnError && this.lastFlushError) throw this.lastFlushError;
  }

  getQuarantinedTables() {
    return this.quarantinedTables.map((entry) => ({
      table: entry.table,
      files: entry.files.map((file) => ({ ...file })),
    }));
  }

  getTableWriteGeneration(table: string): number {
    return this.tableWriteGenerations.get(table) ?? 0;
  }

  /**
   * Registers capability-package tables against the running store. Everything a
   * boot-loaded table gets, a registered one must get too — metadata, a row
   * container, its rows read off disk, membership in the flush loop and in the
   * manifest — because the alternative is a table that accepts writes and
   * silently loses them.
   *
   * Registered tables are SHARDED, like every Engine table (SHARDED_TABLES
   * aliases FILE_BACKED_TABLES, so pushing a name makes it sharded whether we
   * want it or not). Making them flat would mean opting a new table into the
   * store's least-exercised path and would still leave the alias lying about
   * them. One file per primary key, the default strategy for a table with no
   * SHARD_KEY_COLUMNS entry.
   *
   * Failures are per-table and non-fatal: a package with one malformed table
   * definition must not take the host down with it.
   *
   * Known constraint: the registries this writes are process-global, so a
   * registered name outlives the store that registered it. See
   * FileNativeStoreController.registerTables.
   *
   * Without waitForShardFiles and `groupRows` this is synchronous and answers undefined: packages built for older
   * Engines call it without `await`. With the step (the phone apps) or the option it answers a promise, which resolves once every table is
   * registered with its rows in memory. A name enters a registry only with its rows, so a flush meanwhile knows
   * nothing of the table and writes nothing over its files. When a table's files cannot be read, the promise rejects
   * with the error of that read, its name stays unregistered and its files stay as they were; the tables before it in
   * the list are registered and those after it are not, as when the synchronous call throws.
   *
   * A caller that does not await the promise goes on before its tables are there. Until they are, every query on one
   * throws "Unsupported table", which loses nothing, and a failed read reaches only the host's unhandled rejections.
   */
  registerTables(tables: readonly unknown[], options?: RegisterTablesOptions): void | Promise<void> {
    if (this.waitForShardFiles || options?.groupRows) return this.registerTablesInTurn(tables, options);
    for (const candidate of tables) {
      const meta = this.newPackageTable(candidate);
      if (meta) drain(this.addPackageTable(meta));
    }
  }

  /** Background work on table folders starts only after `turn`, and close() waits for it. */
  protected holdStorageWork(_turn: Promise<void>): void {}

  /** The `groupRows` option: a host that keeps files starts converting these tables' folders. */
  protected groupPackageTables(_tables: readonly unknown[]): void {}

  /** The `.bak` files a registration has to read besides the primaries, on a host that waits for its files. */
  protected packageTableBackups(_table: string): ShardFileRef[] {
    return [];
  }

  /**
   * registerTables as a promise: with waitForShardFiles, or with `groupRows`. The checks run in the
   * caller's own stretch. Calls then take turns, so of two that bring one name the first call's definition gets it.
   */
  private async registerTablesInTurn(tables: readonly unknown[], options?: RegisterTablesOptions): Promise<void> {
    tables = [...tables]; // The turn reads the list later; the caller may change its array meanwhile.
    const accepted = new Set(tables.filter((candidate) => this.newPackageTable(candidate)));
    const turn = this.packageTablesTurn.then(async () => {
      for (const candidate of tables) {
        this.assertStillOpen();
        if (accepted.has(candidate)) await this.addPackageTableInTurn(candidate);
        // Table by table, so a failed read leaves the earlier tables grouped and no long stretch of listings.
        if (options?.groupRows) {
          this.groupPackageTables([candidate]);
          if (!this.waitForShardFiles) await new Promise((resolve) => setImmediate(resolve));
        }
      }
    });
    this.packageTablesTurn = turn.catch(() => undefined);
    this.holdStorageWork(this.packageTablesTurn);
    return turn;
  }

  private async addPackageTableInTurn(candidate: unknown): Promise<void> {
    // Checked again: an earlier table of this call or of the one before may have taken the name.
    const meta = this.newPackageTable(candidate);
    if (!meta) return;
    if (this.waitForShardFiles) {
      const files = this.packageTableFiles(meta.name);
      if (files.length > 0) await this.waitForShardFiles(files);
      const backups = this.packageTableBackups(meta.name);
      if (backups.length > 0) await this.waitForShardFiles([...files, ...backups]);
      this.assertStillOpen();
      // The same synchronous stretch as the end of the wait, in which the files can be read.
      if (this.newPackageTable(candidate)) drain(this.addPackageTable(meta));
      return;
    }
    const steps = this.addPackageTable(meta);
    let since = performance.now();
    while (!steps.next().done) {
      if (performance.now() - since < PACKAGE_READ_STRETCH_MS) continue;
      await new Promise((resolve) => setImmediate(resolve));
      since = performance.now();
      this.assertStillOpen();
      // A plain call registered the name during the pause: this read is dropped before it changes anything.
      if (getRegisteredFileTable(meta.name)) {
        this.newPackageTable(candidate); // Logs a definition that differs.
        return;
      }
    }
  }

  private assertStillOpen() {
    if (this.writesClosed) {
      throw new StorageWriterLeaseError("File-native storage is closing or closed and cannot register tables.");
    }
  }

  /** The metadata of a package table that can be registered now, or null, with the reason logged. */
  private newPackageTable(candidate: unknown): TableMeta | null {
    if (!isFileTable(candidate)) {
      logger.warn("[file-storage] Ignored a package table registration that is not a file table definition.");
      return null;
    }
    // isFileTable only proves the metadata symbol is present, not that it
    // holds a usable object. A package-supplied value carrying a null or
    // malformed metadata makes tableNameOf throw, so read the name inside the
    // guard too: one bad definition must be skipped, not abort the loop and
    // strand every later table in the same package.
    let name: string;
    try {
      name = tableNameOf(candidate);
    } catch (err) {
      logger.error(err, "[file-storage] Ignored a package table registration with unreadable metadata.");
      return null;
    }
    // The one non-negotiable check. tableFilePath/shardDirPath join this name
    // straight into the storage tree with no sanitisation, so a package-supplied
    // "../../.ssh/authorized_keys" would otherwise be a write primitive outside
    // the data directory.
    const rejection = fileBackedTableNameRejection(name);
    if (rejection) {
      logger.error({ table: name }, "[file-storage] Rejected package table registration: %s", rejection);
      return null;
    }
    const existing = getRegisteredFileTable(name);
    if (existing) {
      // Idempotent by design (re-registration on package reload) and a hard
      // shadowing guard: the first definition of a name — always the Engine's
      // own, since those are built at module load — keeps the name. Silently
      // redefining it would repoint live queries at foreign column metadata.
      if (existing !== candidate) {
        logger.warn(
          { table: name },
          "[file-storage] A table named %s is already registered; keeping the existing definition.",
          name,
        );
      }
      return null;
    }
    let meta: TableMeta;
    try {
      meta = buildFileTableMetadata(candidate, name);
    } catch (err) {
      logger.error(err, "[file-storage] Package table %s has invalid metadata and was not registered.", name);
      return null;
    }
    if (!meta.primaryKey) {
      // Registered tables shard by primary key (no SHARD_KEY_COLUMNS entry),
      // so a keyless table would register cleanly and then throw "no stable
      // shard key" on its first insert — long after the package author could
      // connect the failure to the definition. Refuse it here, before the name
      // enters any registry.
      logger.error(
        { table: name },
        "[file-storage] Rejected package table registration: table has no primary key column",
      );
      return null;
    }
    return meta;
  }

  /** Registers a table newPackageTable allowed. It enters the registries after the last yield, with all its rows. */
  private *addPackageTable(meta: TableMeta): Generator<void, void> {
    const { name, table } = meta;
    // First: a table must never be in a registry with its rows unread, or a save would write over them.
    const rows = yield* this.loadRegisteredTableRows(meta);
    registerFileTableMetadata(table, name, meta);
    // Never lazy: the lazy tier is keyed on chat units, which a package table
    // has no part in. Fully resident is also what saveShardedTable's
    // shard-deletion gate requires before it will unlink an emptied shard.
    this.fullyResidentTables.add(name);
    this.tables.set(name, rows);
    logger.info({ table: name, rows: rows.length }, "[file-storage] Registered package table.");
  }

  contextForRow(meta: TableMeta, row: Row): RowContext {
    return {
      rows: { [meta.name]: row },
      baseTable: meta.name,
      joined: false,
    };
  }

  getResidentChatUnits(): ReadonlySet<string> {
    // Snapshot, not the live Set: this is a diagnostics surface, and a
    // caller casting away the readonly type must not be able to corrupt the
    // store's residency bookkeeping.
    return new Set(this.loadedUnits);
  }

  inTransaction(): boolean {
    return this.txContext.getStore() !== undefined;
  }

  outsideTransaction<T>(fn: () => T): T {
    return this.txContext.exit(fn);
  }

  getFullyResidentLazyTables(): ReadonlySet<string> {
    // Same snapshot rule as getResidentChatUnits. Eager tables live in
    // fullyResidentTables from construction, so report only the lazy tier —
    // an entry here means an unscopable query leased the whole table (#5611).
    const leased = new Set<string>();
    for (const table of this.fullyResidentTables) {
      if (LAZY_UNIT_TABLES.has(table)) leased.add(table);
    }
    return leased;
  }

  getStorageStats(): FileStoreStats {
    // Counts only: no row data leaves the store, and nothing is loaded from disk.
    const tables: FileStoreStats["tables"] = {};
    for (const [name, rows] of this.tables) {
      tables[name] = {
        rows: rows.length,
        lazy: LAZY_UNIT_TABLES.has(name),
        fullyResident: this.fullyResidentTables.has(name),
      };
    }
    const flushError = this.lastFlushError;
    return {
      tables,
      residentChatUnits: this.loadedUnits.size,
      dirtyTables: [...this.dirtyTables].sort(),
      lastFlushError: flushError ? (flushError instanceof Error ? flushError.message : String(flushError)) : null,
      quarantinedTables: this.quarantinedTables.length,
    };
  }

  async scanLazyTablesByChat(
    tables: readonly string[],
    visit: (rowsByTable: ReadonlyMap<string, Row[]>) => Promise<void>,
  ): Promise<ReadonlySet<string>> {
    const scanned = new Set(
      tables.filter((table) => LAZY_UNIT_TABLES.has(table) && !this.fullyResidentTables.has(table)),
    );
    if (scanned.size === 0 || this.lazyScanUnsafe()) return new Set();
    await this.flush(true, true);
    const units = new Set<string>([...this.loadedUnits, ...this.pinnedUnits]);
    for (const table of LAZY_UNIT_LOAD_ORDER) {
      for (const encoded of this.lazyDiscoveredShards.get(table) ?? []) {
        const key = decodeShardKey(encoded);
        // A hashed file name (a very long chat id) cannot name its chat: read those tables whole.
        if (key === null) return new Set();
        units.add(key);
      }
    }
    const strategies = new Map(
      [...scanned].map((table) => [table, getFileTableShardStrategy(table as FileBackedTable)] as const),
    );
    const ordered = [...units];
    this.activeLazyScans += 1;
    if (this.activeLazyScans === 1) this.lazyScanRowMoved = false;
    try {
      for (let start = 0; start < ordered.length; start += LAZY_SCAN_BATCH_UNITS) {
        const batch = new Set(ordered.slice(start, start + LAZY_SCAN_BATCH_UNITS));
        // Loads the batch and takes its rows in one synchronous stretch; with waitForShardFiles, after waiting for
        // the batch's files, so nothing can evict a chat of it in between.
        const readBatch = () => {
          this.ensureUnitsLoaded(batch);
          // Loading can uncover misfiled rows (they pin units), and a write between batches can move
          // a row to another chat. Either way batches could miss or repeat rows: the caller then
          // discards what it got and reads those tables whole.
          if (this.lazyScanUnsafe() || this.lazyScanRowMoved) return null;
          const rowsByTable = new Map<string, Row[]>();
          for (const table of scanned) {
            // A lease taken by another request mid-scan holds the whole table, so read only this batch.
            const strategy = strategies.get(table)!;
            rowsByTable.set(
              table,
              (this.tables.get(table) ?? [])
                .filter((row) => batch.has(this.unitKeyOfRowForEviction(strategy, row)))
                .map((row) => unpackVectorColumns(table, cloneRow(row))),
            );
          }
          return rowsByTable;
        };
        const rowsByTable = this.waitForShardFiles ? await this.runWithShardFiles(readBatch) : readBatch();
        if (!rowsByTable) return new Set();
        await visit(rowsByTable);
        await this.trimResidentChatUnits(Number.MAX_SAFE_INTEGER);
      }
      return this.lazyScanRowMoved ? new Set() : scanned;
    } finally {
      this.activeLazyScans -= 1;
    }
  }

  /** Corruption-healing state (misfiled rows, pinned units) that per-chat reading cannot account for. */
  private lazyScanUnsafe() {
    if (this.pinnedUnits.size > 1 || this.messageStrayFilesByUnit.size > 0) return true;
    for (const ids of this.strayResidentIds.values()) if (ids.size > 0) return true;
    return false;
  }

  /** Flags a running chat-by-chat scan when a write moves a lazy row from one chat to another. */
  private noteLazyRowMove(table: string, before: Row, after: Row) {
    if (this.activeLazyScans === 0 || !LAZY_UNIT_TABLES.has(table)) return;
    const strategy = getFileTableShardStrategy(table as FileBackedTable);
    if (this.unitKeyOfRowForEviction(strategy, before) !== this.unitKeyOfRowForEviction(strategy, after)) {
      this.lazyScanRowMoved = true;
    }
  }

  getResidentLazyRows(table: string): ReadonlyArray<Row> {
    // Every row of the table currently in memory, whatever unit it belongs to
    // (#5613): the condition language can only address rows by column values,
    // which cannot express "any row in this unit" for rows whose owner key is
    // null or malformed — those live in the pinned UNASSIGNED unit and would
    // otherwise be unreachable without a whole-table lease. The array is a
    // snapshot; the row objects are shared, which is safe because rows are
    // immutable once stored (#4730 — every mutation replaces).
    return [...(this.tables.get(table) ?? [])];
  }

  markDirty(table: string, shardKeys?: Iterable<string>) {
    // The generation stays keyed on the BARE logical table name for every
    // shard write — the #4705 contract ("something in this table changed")
    // must not become shard-scoped.
    this.tableWriteGenerations.set(table, (this.tableWriteGenerations.get(table) ?? 0) + 1);
    this.dirty = true;
    this.dirtyTables.add(table);
    if (shardKeys) {
      const set = this.dirtyShards.get(table) ?? new Set<string>();
      for (const key of shardKeys) set.add(key);
      this.dirtyShards.set(table, set);
      const ctx = this.txContext.getStore();
      if (ctx) {
        const ctxSet = ctx.dirtyShards.get(table) ?? new Set<string>();
        for (const key of shardKeys) ctxSet.add(key);
        ctx.dirtyShards.set(table, ctxSet);
      }
    }
    if (this.debounceTimer) return;
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.flush();
    }, SAVE_DEBOUNCE_MS);
    this.debounceTimer.unref?.();
  }

  /**
   * Shard keys for a set of rows of a sharded table (#4708). An orphan row
   * (no usable chatId, or a swipe with no parent message) lands in the
   * reserved unassigned shard rather than vanishing on the next flush.
   */
  protected shardKeysForRows(table: string, rows: Iterable<Row>): Set<string> {
    const keys = new Set<string>();
    for (const row of rows) keys.add(this.shardKeyForRow(table, row));
    return keys;
  }

  /**
   * Raw shard key for one row — the single source of truth for how a table's
   * rows map to ownership files. Child tables use SHARD_KEY_COLUMNS; standalone
   * tables use their primary key; message swipes resolve through their parent.
   */
  protected shardKeyForRow(table: string, row: Row): string {
    if (table === "message_swipes") {
      const chatId = this.messageShardIndex.get(row.messageId);
      // Deliberate side effect: every path that resolves a swipe's shard
      // funnels through here (load, insert, update, self-heal, dedup), so
      // this is the single point that learns a swipe is currently orphaned —
      // the knowledge reindexMovedMessages needs when the parent arrives
      // later.
      if (chatId === undefined && typeof row.messageId === "string") {
        this.orphanSwipeMessageIds.add(row.messageId);
      }
      return chatId ?? UNASSIGNED_SHARD_KEY;
    }
    const value = row[getFileTableShardStrategy(table as FileBackedTable).column];
    return typeof value === "string" && value ? value : UNASSIGNED_SHARD_KEY;
  }

  /**
   * Updates the message shard index for written message rows and, when a
   * message MOVED between chats (profile-import upserts can rewrite chatId),
   * dirties the swipes' OLD and NEW shards too. Swipe rows regroup by the
   * live index at flush time — without this, both swipe files would stay
   * clean while the rows changed buckets, duplicating or dropping them.
   */
  private reindexMovedMessages(affectedRows: Row[]) {
    const movedSwipeShards = new Set<string>();
    for (const row of affectedRows) {
      if (typeof row.id !== "string" || typeof row.chatId !== "string") continue;
      const previous = this.messageShardIndex.get(row.id);
      // A first-time index entry is also a "move" when the message ADOPTS
      // orphan swipes: they regroup from the unassigned shard into the chat's
      // shard, and the unassigned file would otherwise keep its stale copies.
      // Set.delete doubles as the membership test and the cleanup.
      // Canonical key, never "": every index consumer compares raw keys, so
      // "" and UNASSIGNED_SHARD_KEY must not alias the same shard file.
      const canonical = row.chatId || UNASSIGNED_SHARD_KEY;
      const adoptsOrphans = previous === undefined && this.orphanSwipeMessageIds.delete(row.id);
      if ((previous !== undefined && previous !== canonical) || adoptsOrphans) {
        if (this.activeLazyScans > 0) this.lazyScanRowMoved = true;
        movedSwipeShards.add(previous ?? UNASSIGNED_SHARD_KEY);
        movedSwipeShards.add(canonical);
      }
      this.messageShardIndex.set(row.id, canonical);
    }
    if (movedSwipeShards.size > 0) {
      const hasSwipes = (this.tables.get("message_swipes") ?? []).length > 0;
      if (hasSwipes) this.markDirty("message_swipes", movedSwipeShards);
    }
  }

  /** Rebuilds the orphan-swipe markers from the current rows (rollback path). */
  private rebuildOrphanSwipeMessageIds() {
    this.orphanSwipeMessageIds.clear();
    for (const row of this.tables.get("message_swipes") ?? []) {
      if (typeof row.messageId === "string" && !this.messageShardIndex.has(row.messageId)) {
        this.orphanSwipeMessageIds.add(row.messageId);
      }
    }
  }

  /**
   * Rebuilds the messageId -> chatId index from the current messages rows.
   * Under lazy units (#5592) the index is COMPLETE — harvested from
   * every shard at boot — while the rows are partial, so a full clear would
   * destroy the entries for unloaded chats and misroute their swipes to the
   * unassigned shard. Only the loaded units' entries are rebuilt: every
   * mutation the rollback path reverts touched resident rows (the write hooks
   * load a unit before any write), so unloaded entries are exactly the
   * harvested truth and must survive untouched.
   */
  protected rebuildMessageShardIndex() {
    if (this.fullyResidentTables.has("messages")) {
      this.messageShardIndex.clear();
    } else {
      for (const [id, chatId] of this.messageShardIndex) {
        if (this.loadedUnits.has(chatId)) this.messageShardIndex.delete(id);
      }
    }
    for (const row of this.tables.get("messages") ?? []) {
      if (typeof row.id === "string" && typeof row.chatId === "string") {
        this.messageShardIndex.set(row.id, row.chatId || UNASSIGNED_SHARD_KEY);
      }
    }
  }

  // Waiting for shard files before the first read (#11270). Everything in this section runs only when
  // waitForShardFiles is defined: each caller checks it first.

  /** executable() for a write: it gets the body itself without waitForShardFiles. */
  private writeOperation<T>(operation: () => Promise<T>): Executable<T> {
    return executable(this.waitForShardFiles ? () => this.retryWhenShardFilesReady(operation) : operation);
  }

  /** Runs a synchronous read that may load chats: called directly without waitForShardFiles, retried with it. */
  runWithShardFiles<T>(operation: () => T): T | Promise<T> {
    if (!this.waitForShardFiles) return operation();
    return this.retryWhenShardFilesReady(operation);
  }

  /**
   * Runs `operation`, and when it stops on files it has to wait for (a ShardFilesNotReadyError that names them),
   * loads them and runs it again from the start. Anything else, including a ShardFilesNotReadyError that names
   * nothing (a file read the host was not asked to prepare), reaches the caller. Running again is safe because an
   * operation stops before its first change: reads and the first load of a write come first, and insert, update and
   * delete check every chat they load later (requireNoShardFileWait, requireDeleteLoaded) before they change a row.
   */
  private async retryWhenShardFilesReady<T>(operation: () => T | Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      let needs: ShardFileNeeds;
      try {
        return await operation();
      } catch (err) {
        const retry =
          err instanceof ShardFilesNotReadyError &&
          (err.needs.units.length > 0 || err.needs.tables.length > 0) &&
          attempt <= SHARD_FILE_RETRY_LIMIT;
        if (!retry) throw err;
        needs = err.needs;
      }
      await this.loadWithShardFiles(needs);
    }
  }

  /**
   * Loads the chats and whole lazy tables in `needs`, in rounds. A round waits for every file it is about to read,
   * then runs the ordinary synchronous loaders with nothing in between, so another operation sees a chat either not
   * loaded or loaded whole. A chat whose rows turn up in another chat's file (strays) is loaded in the next round,
   * where Node's loader takes it in the same pass; until then a flush loads it first (unitsAwaitingFiles).
   */
  protected async loadWithShardFiles(needs: ShardFileNeeds): Promise<void> {
    const waitForShardFiles = this.waitForShardFiles;
    if (!waitForShardFiles) throw new Error("loadWithShardFiles needs waitForShardFiles");
    let units: Iterable<string> = needs.units;
    let tables: Iterable<string> = needs.tables;
    let previousRound = "";
    for (;;) {
      const pendingTables = [...new Set(tables)].filter(
        (table) => LAZY_UNIT_TABLES.has(table) && !this.fullyResidentTables.has(table),
      );
      const pendingUnits = [...new Set(units)].filter((key) => !this.loadedUnits.has(key));
      if (pendingTables.length === 0 && pendingUnits.length === 0) return;
      const files = new Map<string, ShardFileRef>();
      const pendingFiles = [
        ...pendingTables.flatMap((table) => this.tableShardFiles(table)),
        ...pendingUnits.flatMap((key) => this.unitShardFiles(key)),
      ];
      for (const file of pendingFiles) files.set(shardFileKey(file), file);
      // A round that would repeat the last one exactly has nothing new to wait for: stop instead of looping.
      const thisRound = JSON.stringify([[...pendingTables].sort(), [...pendingUnits].sort(), [...files.keys()].sort()]);
      if (thisRound === previousRound) {
        throw new ShardFilesNotReadyError(
          `[file-storage] Shard files were waited for but could not be loaded: ${[...files.keys()].join(", ")}`,
        );
      }
      previousRound = thisRound;
      if (files.size > 0) await waitForShardFiles.call(this, [...files.values()]);
      const round: ShardFileRound = {
        files: new Set(files.keys()),
        deferredUnits: new Set(),
        deferredTables: new Set(),
        reading: null,
      };
      this.shardFileRound = round;
      try {
        for (const table of pendingTables) this.ensureTableLoaded(table);
        round.reading = null;
        if (pendingUnits.length > 0) this.ensureUnitsLoaded(pendingUnits);
      } catch (err) {
        this.undoFailedRound(round);
        throw err;
      } finally {
        this.shardFileRound = null;
      }
      units = round.deferredUnits;
      tables = round.deferredTables;
    }
  }

  /**
   * After a round threw part-way. The unit or table it was reading is not marked loaded, and the file whose read
   * failed is marked unread again, so the next load reads it instead of skipping it: a skipped file would leave the
   * chat loaded with rows missing, and a flush would then write that chat's shard without them. For a table the
   * rows read so far were never merged, so all of its files are marked unread. Rows already merged stay, and every
   * chat that now has rows in memory without being loaded waits in unitsAwaitingFiles, which a flush loads first.
   */
  private undoFailedRound(round: ShardFileRound) {
    const reading = round.reading;
    if (reading?.unit != null) {
      this.loadedUnits.delete(reading.unit);
      // Files load in this order and are marked read before they are parsed: the last one marked is the one that threw.
      for (let index = reading.files.length - 1; index >= 0; index -= 1) {
        const file = reading.files[index]!;
        if (this.loadedShardEncodings.get(file.table)?.delete(file.name)) break;
      }
    } else if (reading?.table != null) {
      for (const file of reading.files) this.loadedShardEncodings.get(file.table)?.delete(file.name);
    }
    for (const table of LAZY_UNIT_LOAD_ORDER) {
      if (this.fullyResidentTables.has(table)) continue;
      const strategy = getFileTableShardStrategy(table as FileBackedTable);
      for (const row of this.tables.get(table) ?? []) {
        const key = this.unitKeyOfRowForEviction(strategy, row);
        if (!this.loadedUnits.has(key)) this.unitsAwaitingFiles.add(key);
      }
    }
  }

  /** The files ensureUnitsLoaded would read for this chat now, in the order it reads them. */
  private unitShardFiles(key: string): ShardFileRef[] {
    const encoded = encodeShardKey(key);
    const files: ShardFileRef[] = [];
    for (const table of LAZY_UNIT_LOAD_ORDER) {
      if (this.fullyResidentTables.has(table)) continue;
      if (!this.lazyDiscoveredShards.get(table)?.has(encoded)) continue;
      if (this.loadedShardEncodings.get(table)?.has(encoded)) continue;
      files.push({ table, name: encoded });
    }
    const strayFiles = this.messageStrayFilesByUnit.get(key);
    if (strayFiles && !this.fullyResidentTables.has("messages")) {
      const read = this.loadedShardEncodings.get("messages");
      for (const strayEncoded of strayFiles) {
        if (!read?.has(strayEncoded)) files.push({ table: "messages", name: strayEncoded });
      }
    }
    return files;
  }

  /** The files ensureTableLoaded would read for this table now, in the order it reads them. */
  private tableShardFiles(table: string): ShardFileRef[] {
    const read = this.loadedShardEncodings.get(table);
    return [...(this.lazyDiscoveredShards.get(table) ?? [])]
      .filter((encoded) => !read?.has(encoded))
      .map((encoded) => ({ table, name: encoded }));
  }

  /** Throws the chats and lazy tables among these that still have files to read; returns when there are none. */
  private requireNoShardFileWait(units: Iterable<string>, tables: Iterable<string>) {
    const neededUnits = [...new Set(units)].filter(
      (key) => !this.loadedUnits.has(key) && this.unitShardFiles(key).length > 0,
    );
    const neededTables = [...new Set(tables)].filter(
      (table) =>
        LAZY_UNIT_TABLES.has(table) && !this.fullyResidentTables.has(table) && this.tableShardFiles(table).length > 0,
    );
    if (neededUnits.length === 0 && neededTables.length === 0) return;
    throw new ShardFilesNotReadyError(
      `[file-storage] Shard files must be waited for before they are read (chats: ${neededUnits.join(", ") || "none"}; tables: ${neededTables.join(", ") || "none"})`,
      { units: neededUnits, tables: neededTables },
    );
  }

  /** In ensureUnitsLoaded's loop: whether this chat may be read now. Only called with waitForShardFiles. */
  private unitFilesWaitedFor(key: string): boolean {
    const files = this.unitShardFiles(key);
    const round = this.shardFileRound;
    if (!round) {
      if (files.length > 0) this.requireNoShardFileWait([key], []);
    } else if (files.every((file) => round.files.has(shardFileKey(file)))) {
      round.reading = { unit: key, table: null, files };
    } else {
      // A file this round did not wait for: a stray chat found in a file just read, or a file written since the wait.
      round.deferredUnits.add(key);
      this.unitsAwaitingFiles.add(key);
      return false;
    }
    this.unitsAwaitingFiles.delete(key);
    return true;
  }

  /** In ensureTableLoaded: whether this whole table may be read now. Only called with waitForShardFiles. */
  private tableFilesWaitedFor(table: string): boolean {
    const files = this.tableShardFiles(table);
    const round = this.shardFileRound;
    if (!round) {
      if (files.length > 0) this.requireNoShardFileWait([], [table]);
      return true;
    }
    if (!files.every((file) => round.files.has(shardFileKey(file)))) {
      round.deferredTables.add(table);
      return false;
    }
    round.reading = { unit: null, table, files };
    return true;
  }

  /**
   * A delete loads chats for its cascades and set-null relations after its first rows are gone, where nothing can
   * wait. So with waitForShardFiles, before anything is deleted, this walks the same relations as deleteWhere over
   * the rows in memory and throws whatever is still on disk; the retry loads it and the delete runs again. The walk
   * can only name more than deleteWhere loads (it changes no rows), never less, while it follows deleteWhere,
   * applySetNullRelations and applyCascades step for step. A chat not yet in memory hides its own children, so a
   * deep cascade can take one retry per level.
   */
  private requireDeleteLoaded(meta: TableMeta, condition: Condition | undefined) {
    const units = new Set<string>();
    const tables = new Set<string>();
    this.collectDeleteLoads(meta, condition, false, units, tables, new Map());
    this.requireNoShardFileWait(units, tables);
  }

  private collectDeleteLoads(
    meta: TableMeta,
    condition: Condition | undefined,
    unitsPreloaded: boolean,
    units: Set<string>,
    tables: Set<string>,
    walked: Map<string, Set<Row>>,
  ) {
    // deleteWhere: ensureQueryScopeLoaded unless the cascade preloaded the units.
    if (!unitsPreloaded && LAZY_UNIT_TABLES.has(meta.name) && !this.fullyResidentTables.has(meta.name)) {
      const scope = this.unitScopeForCondition(meta, condition);
      if (scope === null) tables.add(meta.name);
      else for (const key of scope) units.add(key);
    }
    // Rows another branch of the walk already deletes are gone by the time this one runs.
    const seen = walked.get(meta.name) ?? new Set<Row>();
    walked.set(meta.name, seen);
    const deleted: Row[] = [];
    for (const row of this.rows(meta.name)) {
      if (seen.has(row) || !evaluateCondition(condition, this.contextForRow(meta, row))) continue;
      seen.add(row);
      deleted.push(row);
    }
    if (deleted.length === 0) return;
    const parentTable = meta.name as FileBackedTable;
    for (const relation of SET_NULL_RELATIONS) {
      if (relation.parent !== parentTable) continue;
      const child = getMeta(relation.child).name;
      if (LAZY_UNIT_TABLES.has(child) && !this.fullyResidentTables.has(child)) {
        for (const key of this.unitKeysOfParentRows(parentTable, deleted)) units.add(key);
      }
    }
    // applyCascades
    for (const cascade of CASCADES) {
      if (cascade.parent !== parentTable) continue;
      const childMeta = getMeta(cascade.child);
      const childColumn = childMeta.byKey.get(cascade.childKey)?.column;
      if (!childColumn) continue;
      let childUnitsPreloaded = false;
      if (
        LAZY_UNIT_TABLES.has(childMeta.name) &&
        !this.fullyResidentTables.has(childMeta.name) &&
        FileTableStore.CASCADE_INTRA_UNIT_CHILD_KEYS.has(cascade.childKey) &&
        LAZY_UNIT_TABLES.has(parentTable)
      ) {
        for (const key of this.unitKeysOfParentRows(parentTable, deleted)) units.add(key);
        childUnitsPreloaded = true;
      }
      const deletedValues = new Set(deleted.map((row) => row[cascade.parentKey]));
      const childCondition = inArray(childColumn, Array.from(deletedValues));
      this.collectDeleteLoads(childMeta, childCondition, childUnitsPreloaded, units, tables, walked);
    }
  }

  /**
   * Flush, with waitForShardFiles: whether chats are left partly in memory by a load still in progress (a stray
   * found, its own files not read yet) or by a failed one. Those must load before a flush takes its batch.
   */
  private unitsStillAwaitingFiles(): string[] {
    for (const key of this.unitsAwaitingFiles) if (this.loadedUnits.has(key)) this.unitsAwaitingFiles.delete(key);
    return [...this.unitsAwaitingFiles];
  }

  /**
   * Flush, with waitForShardFiles, right after it takes its batch: marks the batch cannot back with rows in memory
   * go back to the live maps, for the flush after their chat loads. A dirty key of a chat that is not loaded, and a
   * stale mark on a file that is not read, both in a lazy table that is not fully resident. Without the step such
   * marks are empty by construction (the save path requeues them); with it, a chat loading during this flush's
   * writes could otherwise make one look like a chat emptied by deletes, and its file would be removed.
   */
  private holdBackUnbackedMarks(dirtyShards: Map<string, Set<string>>, staleShards: Map<string, Set<string>>) {
    for (const [table, keys] of dirtyShards) {
      if (!LAZY_UNIT_TABLES.has(table) || this.fullyResidentTables.has(table)) continue;
      for (const key of keys) {
        if (this.loadedUnits.has(key)) continue;
        keys.delete(key);
        const live = this.dirtyShards.get(table) ?? new Set<string>();
        live.add(key);
        this.dirtyShards.set(table, live);
      }
    }
    for (const [table, encodings] of staleShards) {
      if (!LAZY_UNIT_TABLES.has(table) || this.fullyResidentTables.has(table)) continue;
      const read = this.loadedShardEncodings.get(table);
      for (const encoded of encodings) {
        if (read?.has(encoded)) continue;
        encodings.delete(encoded);
        const live = this.staleShardFiles.get(table) ?? new Set<string>();
        live.add(encoded);
        this.staleShardFiles.set(table, live);
      }
    }
  }

  // Lazy chat-unit loading (#5592)

  /** Unit key a shard-column VALUE resolves to — mirrors shardKeyForRow. */
  private unitKeyForShardValue(value: unknown): string {
    return typeof value === "string" && value ? value : UNASSIGNED_SHARD_KEY;
  }

  /**
   * Static unit scope of a WHERE condition against one lazy table: the set of
   * unit keys that could possibly hold matching rows, or null when the
   * condition cannot bound them (the caller must then make the whole table
   * resident). Soundness rule: returning a set S asserts that NO row outside
   * the units in S can satisfy the condition — over-approximating is safe,
   * under-approximating silently hides rows.
   *
   * Resolution classes:
   *  - DIRECT: eq/inArray/is-null on the table's own shard column, with
   *    literal operands.
   *  - PARENT-MAPPED (message_swipes): literal messageIds resolve through the
   *    COMPLETE messageId->chatId index (harvested at boot, maintained on
   *    every insert); an id absent from the index has no parent anywhere, so
   *    its swipes can only live in the unassigned shard.
   *  - MESSAGES-PK: eq/inArray on messages.id resolves through the same
   *    complete index; an absent id matches nothing in ANY unit.
   *  - PK-PROBE (other tables): eq/inArray on the primary key scopes to the
   *    resident rows' units only when EVERY listed id is already resident —
   *    a miss may sit in an unloaded unit, so the probe abstains.
   *
   * Logical combinators follow evaluateCondition exactly: an empty AND
   * matches every row (logical() filters undefined conjuncts and
   * `.every([]) === true`), so it must widen to null, while an empty OR
   * matches nothing and narrows to the empty set.
   */
  private unitScopeForCondition(meta: TableMeta, condition: Condition): Set<string> | null {
    if (!condition || !isFileCondition(condition)) return null;
    if (condition.kind === "file-logical") {
      if (condition.operator === "or") {
        const union = new Set<string>();
        if (condition.conditions.length === 0) return union;
        for (const entry of condition.conditions) {
          const scope = this.unitScopeForCondition(meta, entry);
          if (scope === null) return null;
          for (const key of scope) union.add(key);
        }
        return union;
      }
      let intersection: Set<string> | null = null;
      for (const entry of condition.conditions) {
        const scope = this.unitScopeForCondition(meta, entry);
        if (scope === null) continue;
        if (intersection === null) intersection = new Set(scope);
        else for (const key of intersection) if (!scope.has(key)) intersection.delete(key);
      }
      return intersection;
    }

    const strategy = getFileTableShardStrategy(meta.name as FileBackedTable);
    const shardColumn = meta.byKey.get(strategy.column) ?? meta.byDbName.get(strategy.column) ?? null;
    const primaryColumn = meta.primaryKey ? (meta.byKey.get(meta.primaryKey) ?? null) : null;
    const columnAndLiterals = (left: unknown, right: unknown): { column: ColumnMeta; literal: unknown } | null => {
      const leftMeta = getColumnMeta(left);
      const rightMeta = getColumnMeta(right);
      if (leftMeta && !rightMeta) return { column: leftMeta, literal: right };
      if (rightMeta && !leftMeta) return { column: rightMeta, literal: left };
      return null;
    };
    const keysForLiterals = (column: ColumnMeta, literals: unknown[]): Set<string> | null => {
      if (column === shardColumn) {
        if (strategy.kind === "message-parent") {
          const keys = new Set<string>();
          for (const literal of literals) {
            if (typeof literal !== "string") keys.add(UNASSIGNED_SHARD_KEY);
            else keys.add(this.messageShardIndex.get(literal) ?? UNASSIGNED_SHARD_KEY);
          }
          return keys;
        }
        return new Set(literals.map((literal) => this.unitKeyForShardValue(literal)));
      }
      if (primaryColumn && column === primaryColumn) {
        if (meta.name === "messages") {
          const keys = new Set<string>();
          let unresolved: Set<unknown> | null = null;
          for (const literal of literals) {
            if (typeof literal !== "string") continue; // no message anywhere carries this id
            const chatId = this.messageShardIndex.get(literal);
            if (chatId !== undefined) keys.add(chatId);
            else (unresolved ??= new Set()).add(literal);
          }
          if (unresolved) {
            // An id the complete harvest missed is either deleted (matches
            // nothing anywhere) or a row whose chatId the harvest could not
            // read (hand-edited shard). The resident probe covers the second
            // case once such a row's unit has loaded; a probe miss safely
            // stays out of scope — the row, if it exists at all, only becomes
            // reachable when its unit loads.
            for (const row of this.rows(meta.name)) {
              if (unresolved.has(row.id)) {
                keys.add(this.shardKeyForRow(meta.name, row));
                unresolved.delete(row.id);
                if (unresolved.size === 0) break;
              }
            }
          }
          return keys;
        }
        // PK-probe: sound only when every id is already resident.
        const wanted = new Set(literals);
        const keys = new Set<string>();
        let found = 0;
        for (const row of this.rows(meta.name)) {
          const id = meta.primaryKey ? row[meta.primaryKey] : undefined;
          if (wanted.has(id)) {
            wanted.delete(id);
            found += 1;
            keys.add(this.shardKeyForRow(meta.name, row));
            if (wanted.size === 0) break;
          }
        }
        return found === literals.length ? keys : null;
      }
      return null;
    };

    if (condition.kind === "file-comparison" && condition.operator === "eq") {
      const resolved = columnAndLiterals(condition.left, condition.right);
      if (!resolved) return null;
      return keysForLiterals(resolved.column, [resolved.literal]);
    }
    if (condition.kind === "file-membership" && condition.operator === "in") {
      const columnMeta = getColumnMeta(condition.value);
      if (!columnMeta) return null;
      for (const entry of condition.values) if (isColumn(entry) || Array.isArray(entry)) return null;
      return keysForLiterals(columnMeta, condition.values);
    }
    if (condition.kind === "file-null-check" && condition.operator === "is-null") {
      const columnMeta = getColumnMeta(condition.value);
      if (columnMeta && columnMeta === shardColumn && strategy.kind !== "message-parent") {
        return new Set([UNASSIGNED_SHARD_KEY]);
      }
      return null;
    }
    return null;
  }

  /**
   * Query/write hook: make every unit a condition could match resident before
   * the table is scanned. Unbounded conditions lease the whole table.
   */
  ensureQueryScopeLoaded(meta: TableMeta, condition: Condition) {
    if (!LAZY_UNIT_TABLES.has(meta.name)) return;
    if (this.fullyResidentTables.has(meta.name)) {
      // A whole-table read keeps its lease warm. Scoped reads are not checked here: resolving their
      // scope can mark orphans, and after a release they simply load their own chat again.
      if (!condition) this.lastUnboundedLeaseUse = Date.now();
      return;
    }
    const scope = this.unitScopeForCondition(meta, condition);
    if (scope === null) {
      this.ensureTableLoaded(meta.name);
      return;
    }
    if (scope.size > 0) this.ensureUnitsLoaded(scope);
  }

  /**
   * Loads whole chat units: for each key, every lazy table's shard for that
   * key enters memory together, messages first. A key with no shard files is
   * still marked loaded — that is how brand-new chats become writable. Stray
   * rows found in a unit's files but belonging to OTHER units (interrupted
   * re-homes, hand edits) pull those units in transitively, so the resident
   * set never holds a partial unit.
   */
  ensureUnitsLoaded(keys: Iterable<string>) {
    if (LAZY_UNIT_TABLES.size === 0) return;
    const requested = [...new Set(keys)];
    // Touch EVERY requested key — including already-loaded ones — before the
    // residency filter, or the hottest chats would look coldest to the LRU
    // sweep (#5592).
    const at = Date.now();
    for (const key of requested) this.unitLastTouch.set(key, { order: ++this.unitTouchCounter, at });
    const queue = requested.filter((key) => !this.loadedUnits.has(key));
    if (queue.length === 0) return;
    // With waitForShardFiles, a load outside loadWithShardFiles stops here, before marking anything, unless none of
    // these chats has a file to read; inside it, a chat whose files the round did not wait for is left for the next.
    if (this.waitForShardFiles && !this.shardFileRound) this.requireNoShardFileWait(queue, []);
    while (queue.length > 0) {
      const key = queue.shift()!;
      if (this.loadedUnits.has(key)) continue;
      if (this.waitForShardFiles && !this.unitFilesWaitedFor(key)) continue;
      // Mark first: strays pointing back at this unit must not re-enqueue it.
      this.loadedUnits.add(key);
      const encoded = encodeShardKey(key);
      const loadStartedAt = performance.now();
      let loadedRows = 0;
      for (const table of LAZY_UNIT_LOAD_ORDER) {
        if (this.fullyResidentTables.has(table)) continue;
        if (!this.lazyDiscoveredShards.get(table)?.has(encoded)) continue;
        const rows = this.loadShardFileSync(table, encoded);
        loadedRows += rows.length;
        if (rows.length === 0) continue;
        for (const strayKey of this.mergeLoadedRows(table, rows, encoded)) {
          if (!this.loadedUnits.has(strayKey)) queue.push(strayKey);
        }
      }
      // Misfiled rows OWNED by this unit but living in other units' files
      // (harvest-indexed): load those files too, so the unit's row set is as
      // complete as the eager loader's. Their host units join the queue via
      // the transitive stray pull, keeping the no-partial-units invariant.
      const strayFiles = this.messageStrayFilesByUnit.get(key);
      if (strayFiles && !this.fullyResidentTables.has("messages")) {
        // The entry is deliberately KEPT (#5592): it is the only record
        // of where this unit's misfiled rows physically live, and a reload
        // after eviction needs it again. Re-reads are deduped by the
        // read-once set, so repeated consumption is idempotent. Units in a
        // stray relationship are pinned non-evictable regardless.
        this.pinnedUnits.add(key);
        for (const strayEncoded of strayFiles) {
          const rows = this.loadShardFileSync("messages", strayEncoded);
          loadedRows += rows.length;
          if (rows.length === 0) continue;
          for (const strayKey of this.mergeLoadedRows("messages", rows, strayEncoded)) {
            if (!this.loadedUnits.has(strayKey)) queue.push(strayKey);
          }
        }
      }
      logStorageStep("load", key, performance.now() - loadStartedAt, () => ({
        rows: loadedRows,
        bytes: this.unitShardBytes(encoded),
      }));
    }
    // Eviction only runs at the tail of a flush, and a read-only sweep (row previews, a chat list
    // with message glimpses) never flushes, so it could leave every chat it touched resident.
    const { limit, releaseIdle } = getChatResidencyPolicy();
    if (limit > 0 && this.loadedUnits.size > limit) this.scheduleResidencyTrim(RESIDENCY_TRIM_DELAY_MS);
    else if (releaseIdle && this.loadedUnits.size > MIN_RESIDENT_CHATS)
      this.scheduleResidencyTrim(RESIDENCY_IDLE_RELEASE_MS);
  }

  /**
   * Runs one forced flush later, so the flush tail's eviction sweep and idle-lease release also
   * cover memory that reads (not writes) brought in. The flush itself is the existing safe trigger
   * point; nothing is evicted from here directly.
   */
  private scheduleResidencyTrim(delayMs: number) {
    if (this.writesClosed || LAZY_UNIT_TABLES.size === 0) return;
    const due = Date.now() + delayMs;
    // An earlier request replaces a later one (a lease timer must not hold back an over-cap trim);
    // the flush tail re-arms the lease check if the lease is still too young to release.
    if (this.residencyTrimTimer) {
      if (this.residencyTrimDue <= due) return;
      clearTimeout(this.residencyTrimTimer);
    }
    this.residencyTrimDue = due;
    // Outside any transaction's async context: a timer inherits it, and a flush that thinks it runs
    // inside a transaction neither evicts nor releases.
    this.residencyTrimTimer = this.txContext.exit(() =>
      setTimeout(() => {
        this.residencyTrimTimer = null;
        if (this.writesClosed) return;
        void this.flush(true).catch(() => {});
      }, delayMs),
    );
    this.residencyTrimTimer.unref?.();
  }

  /**
   * Full-table lease: makes one lazy table entirely resident (backup export,
   * cross-unit predicates, unbounded scans). Idempotent; per-unit loading
   * skips leased tables afterwards. Units are NOT marked loaded here — their
   * other tables stay on disk.
   */
  ensureTableLoaded(table: Table | string) {
    const meta = getMeta(table);
    if (!LAZY_UNIT_TABLES.has(meta.name) || this.fullyResidentTables.has(meta.name)) return;
    if (this.waitForShardFiles && !this.tableFilesWaitedFor(meta.name)) return;
    const discovered = this.lazyDiscoveredShards.get(meta.name);
    if (discovered && discovered.size > 0) {
      // loadShardFileSync's read-once set is the authoritative skip check —
      // it also covers files pulled in transitively (stray holders), which
      // an encoding of loadedUnits would miss.
      const alreadyRead = this.loadedShardEncodings.get(meta.name);
      const shards: Array<{ rows: Row[]; encoded: string }> = [];
      for (const encoded of [...discovered]) {
        if (alreadyRead?.has(encoded)) continue;
        const rows = this.loadShardFileSync(meta.name, encoded);
        if (rows.length > 0) shards.push({ rows, encoded });
      }
      if (shards.length > 0) this.mergeLoadedShards(meta.name, shards);
    }
    this.fullyResidentTables.add(meta.name);
    this.lastUnboundedLeaseUse = Date.now();
    this.scheduleResidencyTrim(RESIDENCY_IDLE_RELEASE_MS + 1_000);
    logger.info("[file-storage] Lazy table %s is now fully resident (unbounded access)", meta.name);
  }

  /**
   * Merges freshly loaded rows into a lazy table's resident array. The
   * resident copy wins every primary-key collision — it is either the
   * canonical unit's copy or a newer in-memory write, and the incoming
   * duplicate is a stray file copy that the stale-file rewrite will clear.
   * The merged array is re-sorted with boot's comparator so consumers without
   * an orderBy keep seeing one deterministic sequence, and an active
   * transaction's snapshot receives the same rows — loaded data is not a
   * mutation and must survive a rollback.
   *
   * Returns the incoming rows' unit keys so the caller can pull stray units
   * in transitively.
   */
  private mergeLoadedRows(table: string, incoming: Row[], sourceEncoded: string): Set<string> {
    return this.mergeLoadedShards(table, [{ rows: incoming, encoded: sourceEncoded }]);
  }

  /**
   * mergeLoadedRows for several shard files of one table at once, with the same per-file rules,
   * but one id set, one sort and one install at the end. Merging file by file would rebuild the id
   * set and re-sort every resident row once per file, so leasing a whole table (a backup, a search
   * across every chat) would grow with the square of the library size.
   */
  private mergeLoadedShards(table: string, shards: Array<{ rows: Row[]; encoded: string }>): Set<string> {
    const meta = getMeta(table);
    const resident = this.tables.get(table) ?? [];
    const primaryKey = meta.primaryKey;
    const residentIds = primaryKey
      ? new Set(resident.map((row) => row[primaryKey]).filter((id) => typeof id === "string"))
      : null;
    let strayIds = this.strayResidentIds.get(table);
    const added: Row[] = [];
    const replacements = new Map<string, Row>();
    const allKeys = new Set<string>();
    for (const { rows: incoming, encoded: sourceEncoded } of shards) {
      let strayFoundThisMerge = false;
      let replacedThisMerge = 0;
      let duplicateCount = 0;
      // Every row's raw shard key is collected in this one pass and encoded once per distinct key: rows in one
      // file nearly all share their chat's key, and encodeShardKey costs about 2.5 µs per call (64 ms for a
      // 25,000-row chat, #10577).
      const encodedByRawKey = new Map<string, string>();
      for (const row of incoming) {
        const id = primaryKey && typeof row[primaryKey] === "string" ? (row[primaryKey] as string) : null;
        const rawKey = this.shardKeyForRow(table, row);
        let encoded = encodedByRawKey.get(rawKey);
        if (encoded === undefined) {
          encoded = encodeShardKey(rawKey);
          encodedByRawKey.set(rawKey, encoded);
        }
        const isCanonical = encoded === sourceEncoded;
        if (id && residentIds) {
          if (residentIds.has(id)) {
            if (isCanonical && strayIds?.has(id)) {
              // The resident copy is a stray from a foreign file; the canonical
              // file's copy wins, mirroring the eager loader's dedup rule.
              replacements.set(id, row);
              replacedThisMerge += 1;
              strayIds.delete(id);
            } else {
              duplicateCount += 1;
            }
            continue;
          }
          residentIds.add(id);
          if (!isCanonical) {
            strayFoundThisMerge = true;
            // One Set per table, reused across the whole merge: allocating a
            // fresh Set per stray row would overwrite the map entry and forget
            // every stray id but the last, letting a stale stray copy beat its
            // canonical row when the canonical file loads.
            strayIds ??= new Set<string>();
            strayIds.add(id);
            this.strayResidentIds.set(table, strayIds);
          }
        }
        added.push(row);
      }
      if (duplicateCount > 0) {
        // The dropped copies live in THIS file; rewrite it from memory so they
        // do not resurface on the next boot.
        logger.warn(
          { table, shard: sourceEncoded, duplicateCount },
          "[file-storage] Dropped duplicate %s rows already resident in memory; the shard file will be rewritten.",
          table,
        );
        this.dirty = true;
        this.dirtyTables.add(table);
        this.recordLoadHealMarks(table);
        const stale = this.staleShardFiles.get(table) ?? new Set<string>();
        stale.add(sourceEncoded);
        this.staleShardFiles.set(table, stale);
      }
      if (replacedThisMerge > 0 && duplicateCount === 0) {
        this.tableWriteGenerations.set(table, (this.tableWriteGenerations.get(table) ?? 0) + 1);
      }
      for (const key of encodedByRawKey.keys()) allKeys.add(key);
      // A merge that saw any corruption-healing event (dropped duplicates,
      // canonical replacements, stray rows) pins every involved unit against
      // eviction (#5592): these states interweave per-file read-once
      // bookkeeping across units, and they only occur on corrupt installs.
      // Pin on events observed in THIS merge only: testing the accumulated
      // table-wide stray set here would let a single misfiled row pin every
      // unit loaded afterwards, silently disabling the eviction cap on the
      // corrupt installs it most needs to protect.
      if (duplicateCount > 0 || replacedThisMerge > 0 || strayFoundThisMerge) {
        for (const key of encodedByRawKey.keys()) {
          if (!this.pinnedUnits.has(key)) {
            this.pinnedUnits.add(key);
            logger.warn(
              { table, unit: key },
              "[file-storage] Unit pinned non-evictable after a corruption-healing merge; it stays resident for this process.",
            );
          }
        }
      }
    }
    if (added.length === 0 && replacements.size === 0) return allKeys;
    const compareRows = compareRowOrder;
    const swapReplaced = (row: Row) => {
      const id = primaryKey && typeof row[primaryKey] === "string" ? (row[primaryKey] as string) : null;
      return (id && replacements.get(id)) || row;
    };
    // A stray added from one file can be replaced by its canonical copy from a later file in the same batch.
    const addedRows = replacements.size > 0 ? added.map(swapReplaced) : added;
    const merged = resident.map(swapReplaced).concat(addedRows).sort(compareRows);
    this.tables.set(table, merged);
    const ctx = this.loadEffectTransactionContext();
    const snapshot = ctx?.snapshots.get(table);
    if (snapshot) {
      // References, not clones: rows are immutable once installed. Build the
      // merged array fully BEFORE touching the snapshot, and refill with a
      // loop rather than push(...mirrored): a spread passes every row as a
      // call argument, which overflows the call stack past ~100k rows. A
      // throw after the length = 0 truncation would leave an empty rollback
      // snapshot for a later rollback to install as the live table.
      const mirrored = snapshot.map(swapReplaced).concat(addedRows).sort(compareRows);
      snapshot.length = 0;
      for (const row of mirrored) snapshot.push(row);
    }
    if (table === "messages") this.reindexMovedMessages(addedRows.concat([...replacements.values()]));
    return allKeys;
  }

  // Unit eviction (#5592)

  /**
   * Every flush-tail sweep, the one safe trigger point, uses `keep` until the flushes this awaits are
   * done, so the last of them ends with a sweep at `keep`. A sweep run here after the await could find
   * the next flush already running and skip: a flush call that waited on ours starts it as soon as
   * ours ends, before this method resumes (#11290). A configured cap below `keep` wins, and
   * MARINARA_MAX_RESIDENT_CHATS=0 turns it off.
   */
  async trimResidentChatUnits(keep: number) {
    const cap = Math.max(MIN_RESIDENT_CHATS, keep);
    this.waitingTrimCaps.push(cap);
    try {
      await this.flush(true, true);
    } finally {
      this.waitingTrimCaps.splice(this.waitingTrimCaps.indexOf(cap), 1);
    }
  }

  /**
   * Unit key of a row WITHOUT shardKeyForRow's orphan-marker side effect —
   * the eviction sweep must never inject orphan marks while bucketing.
   */
  private unitKeyOfRowForEviction(strategy: FileTableShardStrategy, row: Row): string {
    if (strategy.kind === "message-parent") {
      const messageId = row.messageId;
      const chatId = typeof messageId === "string" ? this.messageShardIndex.get(messageId) : undefined;
      return chatId ?? UNASSIGNED_SHARD_KEY;
    }
    const value = row[strategy.column];
    return typeof value === "string" && value ? value : UNASSIGNED_SHARD_KEY;
  }

  /** True while any live persistence mark still names the unit. */
  private unitHasPendingState(key: string): boolean {
    const encoded = encodeShardKey(key);
    for (const table of LAZY_UNIT_LOAD_ORDER) {
      if (this.fullyResidentTables.has(table)) continue;
      if (this.dirtyShards.get(table)?.has(key)) return true;
      if (this.staleShardFiles.get(table)?.has(encoded)) return true;
    }
    return false;
  }

  /**
   * Gives back a whole-table lease (a backup, an export, a search across every chat) once nothing
   * has needed the whole table for RESIDENCY_IDLE_RELEASE_MS. A lease that lasted until restart
   * would keep the entire library in memory after one backup, and the next big allocation could run
   * Node out of heap. Rows of chats that are loaded stay; every other chat goes back to loading on
   * first touch, exactly as after boot. Runs only from the flush tail (same safety argument as
   * maybeEvictUnits) and skips a table that still has unsaved marks. Installs with corruption-healing
   * state (strays, pinned units) keep their leases: those interact with the read-once file set in
   * ways this release does not reason about.
   */
  private releaseIdleTableLeases() {
    if (LAZY_UNIT_TABLES.size === 0 || this.writesClosed) return;
    if (this.activeFlush || this.activeTransactionCount > 0 || this.txContext.getStore()) return;
    if (getMaxResidentChatUnits() === 0) return; // MARINARA_MAX_RESIDENT_CHATS=0: load and keep
    const leased = LAZY_UNIT_LOAD_ORDER.filter((table) => this.fullyResidentTables.has(table));
    if (leased.length === 0) return;
    const idleMs = Date.now() - this.lastUnboundedLeaseUse;
    if (idleMs < RESIDENCY_IDLE_RELEASE_MS) {
      this.scheduleResidencyTrim(RESIDENCY_IDLE_RELEASE_MS - idleMs + 1_000);
      return;
    }
    if (this.pinnedUnits.size > 1 || this.messageStrayFilesByUnit.size > 0) return;
    const keepUnits = new Set([...this.loadedUnits, ...this.pinnedUnits]);
    const keepEncodings = new Set([...keepUnits].map((key) => encodeShardKey(key)));
    let released = 0;
    for (const table of leased) {
      if (this.dirtyTables.has(table) || (this.dirtyShards.get(table)?.size ?? 0) > 0) continue;
      if ((this.staleShardFiles.get(table)?.size ?? 0) > 0) continue;
      if ((this.strayResidentIds.get(table)?.size ?? 0) > 0) continue;
      const strategy = getFileTableShardStrategy(table as FileBackedTable);
      const kept = (this.tables.get(table) ?? []).filter((row) =>
        keepUnits.has(this.unitKeyOfRowForEviction(strategy, row)),
      );
      // Out of the fully-resident set BEFORE rows drop: the shard-deletion gate relies on it.
      this.fullyResidentTables.delete(table);
      this.tables.set(table, kept);
      const read = this.loadedShardEncodings.get(table);
      if (read) {
        for (const encoded of [...read]) if (!keepEncodings.has(encoded)) read.delete(encoded);
      }
      released += 1;
    }
    if (released > 0) {
      logger.info(
        "[file-storage] Released %d idle full-table lease(s); %d chat(s) stay in memory",
        released,
        this.loadedUnits.size,
      );
    }
  }

  /**
   * LRU sweep over resident chat units, run ONLY from the tail of a
   * successful flush. That trigger point carries the safety argument:
   * (a) no flush is in flight, so no captured mark batch is invisible to the
   * pending-state gate; (b) every synchronous mutate-then-markDirty stretch
   * has completed — a sweep inside ensureUnitsLoaded could run BETWEEN a
   * write installing rows and its markDirty call and evict unflushed data;
   * (c) the just-flushed state means a clean unit is genuinely durable.
   * Multi-call storage flows can still lose a unit between their awaited
   * steps — that degrades to a reload (their write conditions carry a
   * scope-resolvable conjunct), never to data loss. The cap is the configured
   * one, read at each sweep, or the lowest one a still-waiting
   * trimResidentChatUnits call asked for when that is lower.
   */
  private maybeEvictUnits() {
    if (LAZY_UNIT_TABLES.size === 0 || this.writesClosed) return;
    if (this.activeFlush || this.activeTransactionCount > 0 || this.txContext.getStore()) return;
    const { limit: configured, releaseIdle } = getChatResidencyPolicy();
    if (configured === 0) return; // MARINARA_MAX_RESIDENT_CHATS=0: load and keep
    const cap = Math.min(configured, ...this.waitingTrimCaps);
    const evictable = [...this.loadedUnits].filter((key) => !this.pinnedUnits.has(key));
    if (evictable.length <= (releaseIdle ? MIN_RESIDENT_CHATS : cap)) return;
    evictable.sort((a, b) => (this.unitLastTouch.get(a)?.order ?? 0) - (this.unitLastTouch.get(b)?.order ?? 0));
    const now = Date.now();
    let evicted = 0;
    for (const [index, key] of evictable.entries()) {
      if (evictable.length - evicted <= cap) {
        if (!releaseIdle || index >= evictable.length - MIN_RESIDENT_CHATS) break;
        // The oldest remaining chat may have been used again since the timer was set.
        const idleMs = Math.max(0, now - (this.unitLastTouch.get(key)?.at ?? 0));
        if (idleMs < RESIDENCY_IDLE_RELEASE_MS) {
          this.scheduleResidencyTrim(RESIDENCY_IDLE_RELEASE_MS - idleMs);
          break;
        }
      }
      if (this.unitHasPendingState(key)) continue;
      this.evictUnit(key);
      evicted += 1;
    }
    if (evicted > 0) {
      logger.debug("[file-storage] Evicted %d chat unit(s); %d remain resident", evicted, this.loadedUnits.size);
    }
  }

  /**
   * Drops one clean unit's rows from every non-leased lazy table and clears
   * exactly the state a reload needs fresh. Fully synchronous; arrays are
   * REPLACED, never spliced, because captured references escape across
   * awaits (flush regroups, join scans). The complete messageShardIndex, the
   * discovery index, knownShardFiles, and all persistence marks are
   * deliberately untouched — they describe the disk, not residency.
   */
  private evictUnit(key: string) {
    const encoded = encodeShardKey(key);
    for (const table of LAZY_UNIT_LOAD_ORDER) {
      if (this.fullyResidentTables.has(table)) continue;
      const rows = this.tables.get(table);
      if (rows && rows.length > 0) {
        const strategy = getFileTableShardStrategy(table as FileBackedTable);
        const kept: Row[] = [];
        const dropped: Row[] = [];
        for (const row of rows) {
          (this.unitKeyOfRowForEviction(strategy, row) === key ? dropped : kept).push(row);
        }
        if (dropped.length > 0) {
          this.tables.set(table, kept);
          const strayIds = this.strayResidentIds.get(table);
          const primaryKey = getMeta(table).primaryKey;
          if (strayIds && primaryKey) {
            for (const row of dropped) {
              const id = row[primaryKey];
              if (typeof id === "string") strayIds.delete(id);
            }
          }
        }
      }
      // Un-mark ONLY the unit's own file so the reload re-reads it; files of
      // OTHER units (stray hosts) keep their read-once mark — units entangled
      // with such files are pinned and never reach this method.
      this.loadedShardEncodings.get(table)?.delete(encoded);
    }
    this.loadedUnits.delete(key);
    this.unitLastTouch.delete(key);
  }

  private deleteWhere(meta: TableMeta, condition?: Condition, options?: { unitsPreloaded?: boolean }) {
    // unitsPreloaded: an intra-unit cascade already loaded every unit its
    // parent rows live in, and the child key (messageId/snapshotId/callId) is
    // one the scope extractor cannot resolve — skipping the hook avoids a
    // pointless whole-table lease on every message delete (#5592).
    if (!options?.unitsPreloaded) this.ensureQueryScopeLoaded(meta, condition);
    const target = this.rows(meta.name);
    const kept: Row[] = [];
    const deleted: Row[] = [];
    target.forEach((row) => {
      if (evaluateCondition(condition, this.contextForRow(meta, row))) {
        deleted.push(row);
      } else {
        kept.push(row);
      }
    });
    if (deleted.length === 0) return;
    this.recordTxMutation(meta.name);
    this.tables.set(meta.name, kept);
    if (SHARDED_TABLE_SET.has(meta.name)) {
      this.markDirty(meta.name, this.shardKeysForRows(meta.name, deleted));
    } else {
      this.markDirty(meta.name);
    }
    this.applySetNullRelations(meta.name as FileBackedTable, deleted);
    this.applyCascades(meta.name as FileBackedTable, deleted);
    // Prune the shard index only AFTER cascades: the nested swipe deletion
    // resolves its shard through the parent entries being removed here (#4708).
    if (meta.name === "messages") {
      for (const row of deleted) {
        if (typeof row.id === "string") this.messageShardIndex.delete(row.id);
      }
    }
  }

  /**
   * Chat units the deleted PARENT rows live in (#5592) — the hint
   * that lets intra-unit cascades and set-null relations reach a lazy child
   * without leasing its whole table. Sound because every hinted relation is
   * intra-unit by construction: a child row referencing parent P carries P's
   * own chatId (the mirror cleanup in chats.storage relies on the same
   * invariant). Only meaningful when the parent's shard key IS the chat unit
   * key — the caller restricts usage to those parents.
   */
  private unitKeysOfParentRows(parentTable: FileBackedTable, deletedRows: Row[]): Set<string> {
    return this.shardKeysForRows(parentTable, deletedRows);
  }

  private applySetNullRelations(parentTable: FileBackedTable, deletedRows: Row[]) {
    for (const relation of SET_NULL_RELATIONS.filter((entry) => entry.parent === parentTable)) {
      const childMeta = getMeta(relation.child);
      // The scan below only sees resident rows. Every set-null parent
      // (chat_images, game_scene_videos, spatial_context_snapshots) shards by
      // chatId, and its child rows live in the same chat unit — load those
      // units so the resident scan is complete (#5592).
      if (LAZY_UNIT_TABLES.has(childMeta.name) && !this.fullyResidentTables.has(childMeta.name)) {
        this.ensureUnitsLoaded(this.unitKeysOfParentRows(parentTable, deletedRows));
      }
      const deletedValues = new Set(deletedRows.map((row) => row[relation.parentKey]));
      const changedRows: Row[] = [];
      // Copy-on-write, never in-place: resident row objects are IMMUTABLE
      // once installed (#5592) — transaction snapshots and the
      // flush's captured arrays hold references to them, so mutating one
      // would corrupt the rollback state and any in-flight write.
      const target = this.rows(childMeta.name);
      let nextRows: Row[] | null = null;
      for (let index = 0; index < target.length; index++) {
        const row = target[index]!;
        if (row[relation.childKey] != null && deletedValues.has(row[relation.childKey])) {
          if (changedRows.length === 0) this.recordTxMutation(childMeta.name);
          nextRows ??= target.slice();
          const replacement = { ...row, [relation.childKey]: null };
          nextRows[index] = replacement;
          changedRows.push(replacement);
        }
      }
      if (nextRows) this.tables.set(childMeta.name, nextRows);
      if (changedRows.length > 0) {
        // A sharded child needs its shard keys, like every other mutation
        // path — a bare markDirty leaves dirtyShards empty and the flush
        // never writes the null-out to disk (#4708).
        if (SHARDED_TABLE_SET.has(childMeta.name)) {
          this.markDirty(childMeta.name, this.shardKeysForRows(childMeta.name, changedRows));
        } else {
          this.markDirty(childMeta.name);
        }
      }
    }
  }

  /**
   * Cascade child keys that are intra-unit references from a chat-keyed lazy
   * parent (#5592): the child rows live in the SAME chat units as the
   * deleted parent rows, so loading the parents' units and scanning resident
   * rows is complete — where the scope extractor would otherwise lease the
   * child's whole table on every message delete. The remaining lazy-child
   * cascades (chatId/targetChatId resolve directly; sourceChatId and
   * agentConfigId genuinely span units and must lease) go through the normal
   * deleteWhere hook.
   */
  private static readonly CASCADE_INTRA_UNIT_CHILD_KEYS = new Set(["messageId", "snapshotId", "callId"]);

  private applyCascades(parentTable: FileBackedTable, deletedRows: Row[]) {
    for (const cascade of CASCADES.filter((entry) => entry.parent === parentTable)) {
      const childMeta = getMeta(cascade.child);
      const deletedValues = new Set(deletedRows.map((row) => row[cascade.parentKey]));
      const childColumn = childMeta.byKey.get(cascade.childKey)?.column;
      if (childColumn) {
        let unitsPreloaded = false;
        if (
          LAZY_UNIT_TABLES.has(childMeta.name) &&
          !this.fullyResidentTables.has(childMeta.name) &&
          FileTableStore.CASCADE_INTRA_UNIT_CHILD_KEYS.has(cascade.childKey) &&
          LAZY_UNIT_TABLES.has(parentTable)
        ) {
          this.ensureUnitsLoaded(this.unitKeysOfParentRows(parentTable, deletedRows));
          unitsPreloaded = true;
        }
        this.deleteWhere(childMeta, inArray(childColumn, Array.from(deletedValues)), { unitsPreloaded });
      } else {
        const err = new Error(`Cascade child column ${cascade.child}.${cascade.childKey} is not registered`);
        logger.error(
          { err, parent: parentTable, parentKey: cascade.parentKey, child: cascade.child, childKey: cascade.childKey },
          "[file-storage] Cascade configuration is invalid; child rows were not deleted",
        );
      }
    }
  }
}

class SelectQuery implements SelectQueryBuilder<any> {
  private joins: JoinSpec[] = [];
  private condition: Condition;
  private orderings: Ordering[] = [];
  private rowLimit: number | null = null;
  private rowOffset = 0;

  constructor(
    private readonly store: FileTableStore,
    private readonly fromMeta: TableMeta,
    private readonly projection?: Projection,
    private readonly options?: SelectOptions,
  ) {}

  innerJoin(table: Table, condition: Condition) {
    this.joins.push({ table: getMeta(table), condition });
    return this;
  }

  where(condition: Condition) {
    this.condition = condition;
    return this;
  }

  orderBy(...orderings: Ordering[]) {
    this.orderings = orderings;
    return this;
  }

  limit(limit: number) {
    this.rowLimit = limit;
    return this;
  }

  offset(offset: number) {
    this.rowOffset = offset;
    return this;
  }

  async run() {
    // Without waitForShardFiles this calls read() at once and returns its rows.
    return this.store.runWithShardFiles(() => this.read());
  }

  private read() {
    // No-join fast path (#5592): filter raw rows through the shared
    // scan and build contexts only for matches. Joined queries keep the eager
    // context array below — the join loop needs a context per base row.
    if (this.joins.length === 0) {
      const matched: RowContext[] = [];
      for (const row of this.store.matchingRows(this.fromMeta, this.condition)) {
        matched.push(this.store.contextForRow(this.fromMeta, row));
      }
      return this.finish(matched);
    }
    // Joined queries scope each lazy table against the combined WHERE + join
    // conditions (#5592). The AND extractor ignores conjuncts it
    // cannot resolve (column-to-column join predicates, other tables'
    // columns), so each lazy table is bounded by whatever conjuncts name its
    // OWN shard column or primary key — the shipped joins all carry one, e.g.
    // eq(agentRuns.chatId, X) — and a table nothing bounds is leased whole.
    const combined: Condition = {
      kind: "file-logical",
      operator: "and",
      conditions: [this.condition, ...this.joins.map((join) => join.condition)].filter(
        (entry): entry is FileCondition => entry !== undefined,
      ),
    };
    this.store.ensureQueryScopeLoaded(this.fromMeta, combined);
    for (const join of this.joins) this.store.ensureQueryScopeLoaded(join.table, combined);
    let contexts = this.store.rows(this.fromMeta.name).map((row) => this.store.contextForRow(this.fromMeta, row));

    const boundTables = new Set([this.fromMeta.name]);
    for (const join of this.joins) {
      const joinedContexts: RowContext[] = [];
      const joinRows = this.store.rows(join.table.name);
      const candidatesFor = joinCandidates(join, joinRows, boundTables);
      for (const ctx of contexts) {
        for (const row of candidatesFor(ctx)) {
          const candidate: RowContext = {
            rows: { ...ctx.rows, [join.table.name]: row },
            baseTable: ctx.baseTable,
            joined: true,
          };
          if (evaluateCondition(join.condition, candidate)) {
            joinedContexts.push(candidate);
          }
        }
      }
      contexts = joinedContexts;
      boundTables.add(join.table.name);
    }

    contexts = contexts.filter((ctx) => evaluateCondition(this.condition, ctx));
    return this.finish(contexts);
  }

  /** Ordering, offset/limit, and projection shared by both run() paths. */
  private finish(contexts: RowContext[]) {
    if (this.orderings.length > 0) {
      const orderings = this.orderings.map(orderSpec);
      contexts = [...contexts].sort((left, right) => {
        for (const { read, direction } of orderings) {
          const comparison = compareValues(read(left), read(right));
          if (comparison !== 0) return direction === "desc" ? -comparison : comparison;
        }
        return 0;
      });
    }

    if (this.rowOffset > 0) contexts = contexts.slice(this.rowOffset);
    if (this.rowLimit !== null) contexts = contexts.slice(0, this.rowLimit);
    return contexts.map((ctx) => projectRow(ctx, this.projection, this.options));
  }

  then<TResult1 = Row[], TResult2 = never>(
    onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.run().then(onfulfilled, onrejected);
  }
}
