// File-Native Storage
//
// Marinara stores user data as JSON table snapshots under DATA_DIR/storage.
// This in-memory table store persists dirty tables back to those files.
import { sleep } from "../utils/sleep.js";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  closeSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  readSync,
  renameSync,
  rmSync,
  statfsSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { chmod, copyFile, open, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { sha256Hex } from "../utils/sha256.js";
import { createConnection, createServer, type Server, type Socket } from "node:net";
import { dirname, join, resolve, sep } from "node:path";
import { hostname, networkInterfaces, uptime } from "node:os";
import { AsyncLocalStorage } from "node:async_hooks";
import {
  matchesAllCardSearchTags,
  STORAGE_MIGRATION_NOTICE_SETTINGS_KEY,
  type StorageMigrationNotice,
} from "@marinara-engine/shared";
import { logger } from "../lib/logger.js";
import {
  getFileStorageDir,
  getMaxResidentChatUnits,
  residentChatEvictionDisabledByConfig,
  getWindowsBootIdCachePath,
  isStorageSkipUnchangedWritesEnabled,
  isStorageYieldingSerializeEnabled,
  isWindowsBootIdCacheEnabled,
} from "../config/runtime-config.js";
import { logRateLimited, takeRateLimitedSlot } from "../lib/log-rate-limit.js";
import { cachedBootId } from "./writer-boot-id-cache.js";
import * as schema from "./schema/index.js";
import { inArray, isFileCondition, isFileOrdering, type FileCondition, type FileOrdering } from "./file-query.js";
import { migrateLegacyNoodleAccountRow } from "./noodle-platform-migration.js";
import { migrateLegacyNoodlePostAccessRow } from "./noodle-access-migration.js";
import { migrateRetiredChatModeRow, RETIRED_CHAT_MODE_TABLES } from "./retired-chat-mode-migration.js";
import { migrateLegacyPersonaRow, personaRowNeedsCardMigration } from "./persona-card-migration.js";
import {
  LEGACY_PERSONA_TABLE_NAMES,
  legacyPersonaTables,
  type LegacyPersonaTableName,
} from "./legacy-persona-tables.js";
import {
  findPersonaLibraryCollision,
  isSameMovedRow,
  mapLegacyPersonaRow,
  PERSONA_LIBRARY_MERGE_MARKER,
} from "./persona-library-migration.js";
import { assertFreeSpaceForMigration } from "./migration-free-space.js";
import {
  getFileTableConfig,
  FileUniqueConstraintError,
  isFileColumn,
  isFileTable,
  type AnyFileColumn,
  type AnyFileTable,
  type FileColumnValue,
} from "./file-schema.js";
import { parseJsonRecord } from "../utils/large-json.js";

type Row = any;
type Table = AnyFileTable;
type Column = AnyFileColumn;
type Projection = Record<string, unknown>;
type Condition = FileCondition | undefined;
type Ordering = FileOrdering | Column;
type ProjectedRow<TProjection extends Projection> = {
  [TKey in keyof TProjection]: FileColumnValue<TProjection[TKey]>;
};

type ColumnMeta = {
  key: string;
  dbName: string;
  column: Column;
  primary: boolean;
  hasDefault: boolean;
  defaultValue: unknown;
};

type TableMeta = {
  name: string;
  table: Table;
  columns: ColumnMeta[];
  byKey: Map<string, ColumnMeta>;
  byDbName: Map<string, ColumnMeta>;
  primaryKey: string | null;
  uniqueConstraints: Array<{ keys: string[]; when?: (row: Row) => boolean }>;
};

type RowContext = {
  rows: Record<string, Row>;
  baseTable: string;
  joined: boolean;
};

type JoinSpec = {
  table: TableMeta;
  condition: Condition;
};

type TableSnapshotManifest = {
  version: number;
  savedAt: string;
  backend: "file-native";
  tables: Record<string, number>;
  /** Shard-file count per sharded table — human diagnostics only, never read back. */
  shards?: Record<string, number>;
};

type StorageWriterLeaseRecord = {
  version: 1 | 2 | 3 | 4;
  pid: number;
  hostId: string | null;
  scopeId?: string;
  bootId?: string;
  pidNamespace?: string;
  hostname: string;
  token: string;
  acquiredAt: string;
};

type WriterLeaseLiveness = { server: Server; sockets: Set<Socket>; scopeId: string };
type ActiveStorageWriterLease = { path: string; token: string; liveness: WriterLeaseLiveness | null };

type FileTransactionContext = {
  snapshots: Map<string, Row[]>;
  dirtyTables: Set<string>;
  /** Shard keys written during this transaction, for the durable-rollback re-add (#4708). */
  dirtyShards: Map<string, Set<string>>;
  /**
   * Healing marks created by LAZY UNIT LOADS that ran inside this
   * transaction (#5606). Loads are not transaction mutations — their rows
   * deliberately survive a rollback via the snapshot mirror — but their
   * dirty keys lived only in the live maps, which rollback restores from the
   * pre-transaction snapshot. That stranded the paired stale-file marks:
   * the next flush would rewrite a stray-holding file canonically while the
   * stray rows' own shard was skipped as clean, erasing their only on-disk
   * copy. Rollback re-merges these so a stale mark never reaches a flush
   * without the dirty keys it was created with.
   */
  loadHealDirtyShards: Map<string, Set<string>>;
  loadHealDirtyTables: Set<string>;
  flushed: boolean;
};

const PRIVATE_DIRECTORY_MODE = 0o700;
const PRIVATE_FILE_MODE = 0o600;

function hardenPrivateStorageTree(rootDir: string) {
  if (process.platform === "win32") return;
  const pending = [rootDir];
  const failures: Error[] = [];
  const applyPrivateMode = (path: string, mode: number) => {
    try {
      if ((statSync(path).mode & 0o077) !== 0) chmodSync(path, mode);
      if ((statSync(path).mode & 0o077) !== 0) throw new Error("group or other permission bits remain set");
    } catch (error) {
      try {
        if ((statSync(path).mode & 0o077) === 0) return;
      } catch {
        // Retain the original permission failure below.
      }
      failures.push(new Error(`Could not apply private permissions to ${path}`, { cause: error }));
    }
  };
  while (pending.length > 0) {
    const current = pending.pop()!;
    applyPrivateMode(current, PRIVATE_DIRECTORY_MODE);
    let entries: import("node:fs").Dirent[];
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch (error) {
      failures.push(new Error(`Could not inspect storage directory ${current}`, { cause: error }));
      continue;
    }
    for (const entry of entries) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) pending.push(path);
      else if (entry.isFile() || (entry.isSocket() && path === writerLeaseLivenessPath(writerLeasePath(rootDir)))) {
        applyPrivateMode(path, PRIVATE_FILE_MODE);
      } else failures.push(new Error(`Storage contains an unsupported filesystem entry: ${path}`));
    }
  }
  if (failures.length > 0) {
    throw new AggregateError(failures, "[file-storage] Private storage permissions could not be established");
  }
}

export type QuarantinedStorageTable = {
  table: string;
  files: Array<{
    from: string;
    to: string;
  }>;
};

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
   * Reads synchronously, so awaiting it lets no timer or flush run between the listing and the read.
   */
  read: () => Promise<unknown>;
  /** The same as read(), but the file is read off the event loop, for scans over large shards that need no such guarantee. */
  readInBackground: () => Promise<unknown>;
};

export type FileNativeStoreController = {
  flush: () => Promise<void>;
  close: () => Promise<void>;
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
   * beside profileTableObjects in backup.routes.ts for why.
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
   */
  registerTables: (tables: readonly unknown[]) => void;
};

export type FileNativeDB = {
  select: {
    (): SelectFromBuilder<undefined>;
    <TProjection extends Projection>(projection: TProjection): SelectFromBuilder<TProjection>;
  };
  count: (table: Table, condition?: Condition) => number;
  insert: (table: Table) => InsertBuilder;
  update: (table: Table) => UpdateSetBuilder;
  delete: (table: Table) => DeleteBuilder;
  transaction: <T>(fn: (tx: FileNativeDB) => Promise<T> | T) => Promise<T>;
  /** Reads inside `fn` see committed rows and wait for neither a transaction nor a disk flush. */
  readCommitted: <T>(fn: () => Promise<T> | T) => Promise<T>;
  _fileStore: FileNativeStoreController;
};

export type FileNativeStoreTestHooks = {
  beforeTableWrite?: (table: string, serializedRows: string) => Promise<void> | void;
  /**
   * Called instead of a disk write when a flush finds the serialized content
   * identical to what this process last wrote to that still-unchanged file.
   * `beforeTableWrite` still runs first, so failure-injection hooks keep firing.
   */
  onTableWriteSkipped?: (table: string) => void;
  writerLeaseScopeId?: string;
  writerLeaseBootId?: string;
  /** Overrides this process's machine ID hash; null simulates a failed probe (#7801). */
  writerLeaseHostId?: string | null;
  /**
   * Overrides the filesystem check behind writerLeaseStorageIsMachineLocal (#5744). When set, that
   * proof also replaces the Windows proof on win32.
   */
  writerLeaseStorageIsMachineLocal?: boolean;
  /** Overrides the platform whose storage proof applies; "win32" selects the Windows proof (#7801). */
  writerLeasePlatform?: NodeJS.Platform;
  /** Overrides fs.realpathSync.native in the Windows storage proof (#7801). */
  writerLeaseRealpath?: (path: string) => string;
  /** Overrides the Windows drive type probe; null simulates a failed or timed-out probe (#7801). */
  writerLeaseDriveType?: (driveRoot: string) => string | null;
  /** Overrides the PID namespace recorded in and compared against the lease (#5744). */
  writerLeasePidNamespace?: string;
  /**
   * Regression seam (#5631): runs after a plain (non-transaction) write has
   * cleared the write gate, before its mutation applies. Lets a regression
   * place the apply at a chosen point relative to a transaction's lifecycle
   * — the one-tick scheduling freedom the gate race exposed, made
   * deterministic. Never invoked for transaction-context writes.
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
  set: (patch: Row) => UpdateWhereBuilder;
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

// Exported so regressions can pin behavior against the CURRENT version
// without chasing literals on every bump. Must equal root storage-format.json
// (the launcher-format-guard regression pins the pairing).
// Format 8 protects MMD avatar configurations: released format-7 builds reject the new kind and
// could overwrite that owner's avatar.json. Existing rows and avatar files need no conversion.
// Format 9 protects connection account links and their credentials. Older builds discard
// accountId, icon and imageInput when rewriting model rows; no row conversion is needed.
// Format 10 protects GLB and FBX avatar configurations: format-9 builds reject the new kind and could
// overwrite that owner's avatar.json. Existing rows and avatar files need no conversion.
// Format 11 moves persona authored fields into a CharacterData card in `data` (like characters);
// older builds would read personas as empty. Rows are converted on load; shards copied to .pre-v11.
// Format 12 files personas in `characters` (`library: "persona"`) with their versions, gallery and groups
// in the character tables (#10015). The legacy persona tables are merged once at load and their
// directories kept as `tables/<name>.pre-v12`; format-11 builds would not see the personas at all.
// Format 13 keeps chat summary entries in `chat_summary_entries`, one row per entry, instead of the chat row's
// metadata (#10629). Rows move at startup (summary-entries-migration.ts); a format-12 build would show the compiled
// summary as one made-up entry, and an entry edited there would come back twice.
export const STORAGE_VERSION = 13;
export const STORAGE_WRITER_LEASE_FILENAME = ".writer-lease";
export const STORAGE_WRITER_OWNER_FILENAME = "owner.json";
export const STORAGE_WRITER_LIVENESS_FILENAME = "live.sock";
const SAVE_DEBOUNCE_MS = 750;
const SAFETY_SAVE_MS = 10_000;

// The persona tables are retired in format 12 (RETIRED_FILE_BACKED_TABLES): still loaded so their rows
// can be merged into the character tables. No comment goes inside the list: the launcher regression
// parses it by commas.
const BUILT_IN_FILE_BACKED_TABLES = [
  // Saves write tables in this order. Summary entries go before chats: a chat row that no longer holds its
  // summaryEntries (#10629) must never reach disk before the rows that now hold them.
  "chat_summary_entries",
  "chats",
  "messages",
  "message_swipes",
  "conversation_call_sessions",
  "conversation_call_messages",
  "conversation_call_sounds",
  "characters",
  "character_card_versions",
  "personas",
  "persona_card_versions",
  "character_groups",
  "persona_groups",
  "noodle_accounts",
  "noodle_posts",
  "noodle_account_subscriptions",
  "noodle_post_unlocks",
  "noodle_interactions",
  "noodler_creator_reply_claims",
  "noodler_prepared_posts",
  "noodler_automatic_attempts",
  "noodler_reserve_state",
  "noodler_fan_activity_state",
  "noodle_activity_digests",
  "noodle_refresh_runs",
  "slurp_accounts",
  "slurp_posts",
  "slurp_account_subscriptions",
  "slurp_post_unlocks",
  "slurp_interactions",
  "slurp_creator_reply_claims",
  "slurp_prepared_posts",
  "slurp_automatic_attempts",
  "slurp_reserve_state",
  "slurp_fan_activity_state",
  "slurp_activity_digests",
  "slurp_refresh_runs",
  "lorebooks",
  "lorebook_character_links",
  "lorebook_persona_links",
  "lorebook_folders",
  "lorebook_entries",
  "lorebook_entry_activation_stats",
  "prompt_presets",
  "prompt_groups",
  "prompt_sections",
  "choice_blocks",
  "api_connections",
  "connection_accounts",
  "assets",
  "agent_configs",
  "agent_runs",
  "agent_memory",
  "custom_tools",
  "game_state_snapshots",
  "spatial_context_snapshots",
  "capability_documents",
  "game_engine_state",
  "game_checkpoints",
  "game_scene_videos",
  "game_turn_storyboards",
  "game_turn_storyboard_keyframes",
  "game_dice_pools",
  "game_world_snapshots",
  "game_rulesets",
  "game_ruleset_catalogs",
  "game_tile_packs",
  "game_creature_packs",
  "game_board_packs",
  "game_worlds",
  "regex_scripts",
  "chat_images",
  "character_images",
  "persona_images",
  "gallery_folders",
  "global_images",
  "custom_emojis",
  "custom_stickers",
  "ooc_influences",
  "conversation_notes",
  "message_trash",
  "memory_chunks",
  "advanced_memory_records",
  "chat_folders",
  "api_connection_folders",
  "custom_themes",
  "app_settings",
  "achievement_unlocks",
  "chat_presets",
  "prompt_overrides",
  "installed_extensions",
  "library_folders",
  "mari_instructions",
  "mari_workspace_context",
] as const;

/**
 * The Engine's own tables keep their literal-union type so CASCADES and other
 * table-name constants stay compile-checked. The runtime list is a widened copy
 * because capability packages register their own tables into a live store
 * (registerTables): every consumer that walks "all file-backed tables" — the
 * flush loop, the manifest, the Mari db tooling — must see them, and an
 * `as const` tuple could never grow.
 */
type FileBackedTable = (typeof BUILT_IN_FILE_BACKED_TABLES)[number];
/**
 * The registry itself. Module-private because the ONLY sanctioned way to grow
 * it is registerTables, which validates the name and updates every companion
 * registry in the same breath; an outside push would land a name in the flush
 * loop with no metadata and no shard classification.
 */
const fileBackedTables: string[] = [...BUILT_IN_FILE_BACKED_TABLES];
export const FILE_BACKED_TABLES: readonly string[] = fileBackedTables;

/**
 * Tables an older storage format wrote and this one only reads, once, to merge them elsewhere
 * (format 12: the persona family into the character tables). They stay registered so the normal
 * per-file recovery loads them, and are empty in memory after initialize(). Nothing at runtime
 * reads or writes them; tooling that lists tables (Mari's db CLI, exports) skips them.
 */
export const RETIRED_FILE_BACKED_TABLES: ReadonlySet<string> = new Set<string>(LEGACY_PERSONA_TABLE_NAMES);

// #5302: every file-backed table uses the existing crash-safe shard pipeline.
// Order remains significant for messages/swipes because swipe ownership is
// resolved through the parent-message index.
export const SHARDED_TABLES: readonly string[] = FILE_BACKED_TABLES;

/**
 * Child tables group by their stable owner. Every unlisted table uses its
 * declared primary key, which is the explicit one-record-per-key strategy.
 */
const SHARD_KEY_COLUMNS: Record<string, string> = {
  messages: "chatId",
  conversation_call_sessions: "chatId",
  conversation_call_messages: "chatId",
  character_card_versions: "characterId",
  persona_card_versions: "personaId",
  noodle_posts: "authorAccountId",
  noodle_account_subscriptions: "creatorAccountId",
  noodle_post_unlocks: "postId",
  noodle_interactions: "postId",
  noodler_creator_reply_claims: "postId",
  noodler_prepared_posts: "creatorAccountId",
  slurp_posts: "authorAccountId",
  slurp_account_subscriptions: "creatorAccountId",
  slurp_post_unlocks: "postId",
  slurp_interactions: "postId",
  slurp_creator_reply_claims: "postId",
  slurp_prepared_posts: "creatorAccountId",
  lorebook_character_links: "lorebookId",
  lorebook_persona_links: "lorebookId",
  lorebook_folders: "lorebookId",
  lorebook_entries: "lorebookId",
  lorebook_entry_activation_stats: "lorebookId",
  prompt_groups: "presetId",
  prompt_sections: "presetId",
  choice_blocks: "presetId",
  agent_runs: "chatId",
  agent_memory: "chatId",
  game_state_snapshots: "chatId",
  spatial_context_snapshots: "chatId",
  game_engine_state: "chatId",
  game_checkpoints: "chatId",
  game_scene_videos: "chatId",
  game_turn_storyboards: "chatId",
  game_turn_storyboard_keyframes: "storyboardId",
  game_dice_pools: "chatId",
  game_world_snapshots: "chatId",
  chat_images: "chatId",
  character_images: "characterId",
  persona_images: "personaId",
  ooc_influences: "targetChatId",
  conversation_notes: "targetChatId",
  message_trash: "chatId",
  memory_chunks: "chatId",
  advanced_memory_records: "chatId",
  chat_summary_entries: "chatId",
  mari_workspace_context: "chatId",
};
// Deliberately mutable, unlike the arrays it mirrors: SHARDED_TABLES aliases
// FILE_BACKED_TABLES, so a registered table becomes "sharded" by array identity
// the instant it is pushed. If this set were the module-load snapshot it once
// was, the load, flush and delete paths would each classify that same table
// differently. Registration writes both, together, or neither.
const SHARDED_TABLE_SET = new Set<string>(SHARDED_TABLES);

/**
 * Chat-unit lazy tier (#5592). These tables no longer load at boot:
 * their rows enter memory one CHAT UNIT at a time — every table's shard for a
 * given chatId loads together, on first touch, and stays for the process
 * lifetime (no eviction in this phase). Loading whole units at once is what
 * keeps intra-chat cascades and the messages<->message_swipes coupling total
 * over resident rows.
 *
 * Membership rule: exactly the chatId-keyed tables (targetChatId for the two
 * cross-chat inbox tables) plus message_swipes, whose shard resolves through
 * the parent-message index. Everything else — including tables sharded by
 * characterId/lorebookId/presetId/storyboardId and every table with a unique
 * key beyond its primary key — stays fully resident so cross-shard uniqueness
 * and non-chat cascades keep today's behavior.
 *
 * MARINARA_EAGER_STORAGE=1 empties the tier and restores the eager boot as a
 * field escape hatch.
 */
const LAZY_UNIT_TABLES: ReadonlySet<string> =
  process.env.MARINARA_EAGER_STORAGE === "1" || process.env.MARINARA_EAGER_STORAGE === "true"
    ? new Set()
    : new Set([
        "messages",
        "message_swipes",
        "memory_chunks",
        "advanced_memory_records",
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
const LAZY_UNIT_LOAD_ORDER: readonly string[] = [...LAZY_UNIT_TABLES];

/** How long a whole-table lease may sit unused before releaseIdleTableLeases gives it back. */
const TABLE_LEASE_IDLE_RELEASE_MS = 5 * 60_000;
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
function logStorageStep(kind: "load" | "save", key: string, ms: number, fields: () => Record<string, unknown>) {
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

/**
 * Shard for child rows whose parent is unknown (orphans in corrupt installs).
 * Chosen to encode to itself for a readable filename; a real owner key equal
 * to this string would merely share the file — rows carry their own keys, so
 * grouping and loading stay unambiguous.
 */
const UNASSIGNED_SHARD_KEY = "orphaned-rows";

/** Sentinel file marking an in-progress monolith->shard migration (#4708). */
const SHARD_MIGRATION_SENTINEL = ".migrating";

const WINDOWS_RESERVED_BASENAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

/**
 * Encodes an ownership key into a safe filename component. This is a
 * SECURITY boundary, not cosmetics: profile import accepts arbitrary ids, so
 * a crafted id must never become a path escape. Every byte outside
 * [a-z0-9-] is percent-encoded — UPPERCASE INCLUDED, because NTFS and APFS
 * are case-insensitive and two ids differing only in case must never share a
 * file; overlong or Windows-reserved results fall back to a hash form.
 * Filenames are containers only — rows carry their own keys — so the encoding
 * never needs decoding.
 */
export function encodeShardKey(rawKey: string): string {
  if (!rawKey) return UNASSIGNED_SHARD_KEY;
  let encoded = "";
  for (const byte of Buffer.from(rawKey, "utf8")) {
    const char = String.fromCharCode(byte);
    encoded += /[a-z0-9-]/.test(char) ? char : `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
  }
  const upper = encoded.toUpperCase();
  if (encoded.length > 120 || WINDOWS_RESERVED_BASENAMES.has(upper) || encoded.endsWith(".") || encoded.endsWith(" ")) {
    return `%h${sha256Hex(rawKey).slice(0, 32)}`;
  }
  return encoded;
}

/**
 * Best-effort inverse of encodeShardKey, to name the chat of a shard file found
 * on disk (#5613); loading never needs it, since rows carry their own keys.
 * Returns null for anything the percent form cannot round-trip: the `%h` hash
 * fallback, and any name outside the encoder's output grammar. Note the
 * deliberate ambiguity of the UNASSIGNED shard: both the empty key and a
 * literal "orphaned-rows" id encode to the same filename, and this returns the
 * literal.
 */
function decodeShardKey(encoded: string): string | null {
  if (!encoded || encoded.startsWith("%h")) return null;
  const bytes: number[] = [];
  for (let i = 0; i < encoded.length;) {
    const char = encoded[i]!;
    if (char === "%") {
      const hex = encoded.slice(i + 1, i + 3);
      if (!/^[0-9A-F]{2}$/.test(hex)) return null;
      bytes.push(Number.parseInt(hex, 16));
      i += 3;
    } else {
      if (!/[a-z0-9-]/.test(char)) return null;
      bytes.push(char.charCodeAt(0));
      i += 1;
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

const FILE_BACKED_TABLE_SET = new Set<string>(FILE_BACKED_TABLES);
const isWindows = process.platform === "win32";
const warnedFlushFailures = new Set<string>();

function migrateFileBackedRow(table: string, row: Row): Row {
  if (table === "noodle_accounts") return migrateLegacyNoodleAccountRow(row);
  if (table === "noodle_posts") return migrateLegacyNoodlePostAccessRow(row);
  if ((RETIRED_CHAT_MODE_TABLES as readonly string[]).includes(table)) return migrateRetiredChatModeRow(row);
  if (table === "personas") return migrateLegacyPersonaRow(row);
  return row;
}

function fileBackedRowNeedsMigration(table: string, row: Row): boolean {
  if (row.mode === "visual_novel" && (RETIRED_CHAT_MODE_TABLES as readonly string[]).includes(table)) return true;
  if (table === "noodle_accounts") return row.platform === undefined;
  if (table === "noodle_posts") {
    return (row.access !== "public" && row.access !== "locked") || "ppvPrice" in row || "ppv_price" in row;
  }
  if (table === "personas") return personaRowNeedsCardMigration(row);
  return false;
}

// Parent→child delete graph. Exported as the single source of truth: the Mari
// DB CLI (services/mari-db) consumes it for cascade deletes and its
// dangling-reference validator, so every new relation added here reaches both.
/**
 * Tables whose rows are claims against a provider budget: a commit that survives in memory
 * but not on disk would hand back capacity that was already spent, so these flush durably
 * at commit instead of on the batched timer.
 */
const DURABLE_ON_COMMIT_TABLES = new Set<string>([
  "noodler_automatic_attempts",
  "noodler_creator_reply_claims",
  "noodler_reserve_state",
  "noodler_prepared_posts",
  "noodler_fan_activity_state",
  "slurp_automatic_attempts",
  "slurp_creator_reply_claims",
  "slurp_reserve_state",
  "slurp_prepared_posts",
  "slurp_fan_activity_state",
]);

/**
 * Anchor prefix an experience-state import stamps on a row whose exported anchor is not a
 * message of the DESTINATION chat (#5405) — a campaign replayed into a different chat, or one
 * whose anchor message was deleted before the re-import.
 *
 * Two properties make it load-bearing rather than cosmetic:
 *   - The `messages -> game_engine_state` cascade below matches on `messageId` ALONE, never
 *     scoped by chatId. Storing the caller-supplied id verbatim would let the SOURCE chat's
 *     message deletions silently destroy the imported campaign in the destination chat.
 *     A prefixed id can never equal a real `messages.id`, so no cascade can ever match it.
 *   - The row is still perfectly usable: the experience-state GET falls back to the latest
 *     committed/latest row when the visible anchor has no save of its own, which is exactly
 *     how an imported campaign becomes playable.
 * These anchors are therefore DANGLING BY DESIGN, which is why the
 * `game_engine_state.messageId` cascade is listed in CASCADE_DANGLING_EXEMPT_PREFIXES below —
 * otherwise `mari db validate` would report every imported row as an integrity error.
 */
export const IMPORTED_GAME_ENGINE_ANCHOR_PREFIX = "imported:";

/**
 * Child references that are DANGLING BY DESIGN and must not be reported as integrity errors.
 * Keyed by `<child table>.<child key>` of the CASCADES entry they exempt; a ref starting with
 * the mapped prefix is skipped by the dangling-reference walks in `MariDbService.validate` and
 * `validateTouchedRows`. Keep this list tiny — the default must stay "a dangling ref is a bug".
 */
export const CASCADE_DANGLING_EXEMPT_PREFIXES: Readonly<Record<string, string>> = {
  "game_engine_state.messageId": IMPORTED_GAME_ENGINE_ANCHOR_PREFIX,
};

export const CASCADES: Array<{ parent: FileBackedTable; child: FileBackedTable; parentKey: string; childKey: string }> =
  [
    {
      parent: "noodle_accounts",
      child: "noodle_account_subscriptions",
      parentKey: "id",
      childKey: "viewerAccountId",
    },
    {
      parent: "noodle_accounts",
      child: "noodle_account_subscriptions",
      parentKey: "id",
      childKey: "creatorAccountId",
    },
    { parent: "noodle_accounts", child: "noodle_post_unlocks", parentKey: "id", childKey: "viewerAccountId" },
    { parent: "noodle_accounts", child: "noodle_accounts", parentKey: "id", childKey: "noodleAccountId" },
    { parent: "noodle_accounts", child: "noodle_posts", parentKey: "id", childKey: "authorAccountId" },
    { parent: "noodle_posts", child: "noodle_post_unlocks", parentKey: "id", childKey: "postId" },
    { parent: "noodle_posts", child: "noodle_interactions", parentKey: "id", childKey: "postId" },
    { parent: "noodle_posts", child: "noodler_creator_reply_claims", parentKey: "id", childKey: "postId" },
    {
      parent: "noodle_accounts",
      child: "noodler_creator_reply_claims",
      parentKey: "id",
      childKey: "creatorAccountId",
    },
    { parent: "noodle_accounts", child: "noodler_prepared_posts", parentKey: "id", childKey: "creatorAccountId" },
    {
      parent: "slurp_accounts",
      child: "slurp_account_subscriptions",
      parentKey: "id",
      childKey: "viewerAccountId",
    },
    {
      parent: "slurp_accounts",
      child: "slurp_account_subscriptions",
      parentKey: "id",
      childKey: "creatorAccountId",
    },
    { parent: "slurp_accounts", child: "slurp_post_unlocks", parentKey: "id", childKey: "viewerAccountId" },
    { parent: "slurp_accounts", child: "slurp_accounts", parentKey: "id", childKey: "slurpSourceAccountId" },
    { parent: "slurp_accounts", child: "slurp_posts", parentKey: "id", childKey: "authorAccountId" },
    { parent: "slurp_posts", child: "slurp_post_unlocks", parentKey: "id", childKey: "postId" },
    { parent: "slurp_posts", child: "slurp_interactions", parentKey: "id", childKey: "postId" },
    { parent: "slurp_posts", child: "slurp_creator_reply_claims", parentKey: "id", childKey: "postId" },
    {
      parent: "slurp_interactions",
      child: "slurp_interactions",
      parentKey: "id",
      childKey: "parentInteractionId",
    },
    {
      parent: "slurp_interactions",
      child: "slurp_creator_reply_claims",
      parentKey: "id",
      childKey: "parentInteractionId",
    },
    {
      parent: "slurp_interactions",
      child: "slurp_creator_reply_claims",
      parentKey: "id",
      childKey: "replyInteractionId",
    },
    {
      parent: "slurp_accounts",
      child: "slurp_creator_reply_claims",
      parentKey: "id",
      childKey: "creatorAccountId",
    },
    { parent: "slurp_accounts", child: "slurp_prepared_posts", parentKey: "id", childKey: "creatorAccountId" },
    { parent: "chats", child: "messages", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "conversation_call_sessions", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "conversation_call_messages", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "agent_runs", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "agent_memory", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "chat_images", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "memory_chunks", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "advanced_memory_records", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "chat_summary_entries", parentKey: "id", childKey: "chatId" },
    // #5073: a Mari workspace chat's attached context is scoped to it and must
    // not outlive it (a leaked shard + stale injection into a reused chat id).
    { parent: "chats", child: "mari_workspace_context", parentKey: "id", childKey: "chatId" },
    // The influences/notes schemas declare onDelete: cascade on BOTH chat
    // FKs, but the graph never carried them — the rows outlived their chats
    // (invisible inside the old monolith; a permanent leaked shard file once
    // the tables sharded, and stale injections if a chat id is ever reused).
    { parent: "chats", child: "ooc_influences", parentKey: "id", childKey: "sourceChatId" },
    { parent: "chats", child: "ooc_influences", parentKey: "id", childKey: "targetChatId" },
    { parent: "chats", child: "conversation_notes", parentKey: "id", childKey: "sourceChatId" },
    { parent: "chats", child: "conversation_notes", parentKey: "id", childKey: "targetChatId" },
    { parent: "chats", child: "message_trash", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_state_snapshots", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "spatial_context_snapshots", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_engine_state", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_checkpoints", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_scene_videos", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_turn_storyboards", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_dice_pools", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_world_snapshots", parentKey: "id", childKey: "chatId" },
    {
      parent: "game_turn_storyboards",
      child: "game_turn_storyboard_keyframes",
      parentKey: "id",
      childKey: "storyboardId",
    },
    { parent: "messages", child: "message_swipes", parentKey: "id", childKey: "messageId" },
    // Game rows must not outlive their message: mirrors the application-level
    // cleanup in chats.storage.ts deleteGameStateForMessages(), which deletes
    // checkpoints (by snapshotId and messageId), snapshots, and engine state
    // whenever messages are removed.
    { parent: "messages", child: "game_state_snapshots", parentKey: "id", childKey: "messageId" },
    { parent: "messages", child: "spatial_context_snapshots", parentKey: "id", childKey: "messageId" },
    { parent: "messages", child: "game_checkpoints", parentKey: "id", childKey: "messageId" },
    // A pool row is the record of what ONE turn was dealt. A rewind that removes the
    // message removes the turn, so the row must go with it: left behind, it would be the
    // "latest" row the next turn refills from, and the chat would resume from a queue
    // belonging to a turn that no longer exists.
    { parent: "messages", child: "game_dice_pools", parentKey: "id", childKey: "messageId" },
    // Matched on messageId ALONE — never scoped by chatId. See
    // IMPORTED_GAME_ENGINE_ANCHOR_PREFIX above for why the experience-state import must not
    // store a foreign chat's message ids verbatim, and for its validate() exemption.
    { parent: "messages", child: "game_engine_state", parentKey: "id", childKey: "messageId" },
    { parent: "game_state_snapshots", child: "game_checkpoints", parentKey: "id", childKey: "snapshotId" },
    { parent: "conversation_call_sessions", child: "conversation_call_messages", parentKey: "id", childKey: "callId" },
    { parent: "characters", child: "character_card_versions", parentKey: "id", childKey: "characterId" },
    { parent: "characters", child: "character_images", parentKey: "id", childKey: "characterId" },
    { parent: "lorebooks", child: "lorebook_character_links", parentKey: "id", childKey: "lorebookId" },
    { parent: "lorebooks", child: "lorebook_persona_links", parentKey: "id", childKey: "lorebookId" },
    { parent: "lorebooks", child: "lorebook_folders", parentKey: "id", childKey: "lorebookId" },
    { parent: "lorebooks", child: "lorebook_entries", parentKey: "id", childKey: "lorebookId" },
    { parent: "lorebook_entries", child: "lorebook_entry_activation_stats", parentKey: "id", childKey: "entryId" },
    { parent: "prompt_presets", child: "prompt_groups", parentKey: "id", childKey: "presetId" },
    { parent: "prompt_presets", child: "prompt_sections", parentKey: "id", childKey: "presetId" },
    { parent: "prompt_presets", child: "choice_blocks", parentKey: "id", childKey: "presetId" },
    { parent: "agent_configs", child: "agent_runs", parentKey: "id", childKey: "agentConfigId" },
    { parent: "agent_configs", child: "agent_memory", parentKey: "id", childKey: "agentConfigId" },
  ];

const SET_NULL_RELATIONS: Array<{
  parent: FileBackedTable;
  child: FileBackedTable;
  parentKey: string;
  childKey: string;
}> = [
  { parent: "chat_images", child: "game_turn_storyboard_keyframes", parentKey: "id", childKey: "chatImageId" },
  {
    parent: "game_scene_videos",
    child: "game_turn_storyboard_keyframes",
    parentKey: "id",
    childKey: "sceneVideoId",
  },
  {
    parent: "spatial_context_snapshots",
    child: "game_checkpoints",
    parentKey: "id",
    childKey: "spatialSnapshotId",
  },
];

const tableMetasByObject = new WeakMap<object, TableMeta>();
const columnMetasByObject = new WeakMap<object, ColumnMeta>();
const tableMetasByName = new Map<string, TableMeta>();

/** Live lookup, so consumers that snapshot the schema at load still see package tables registered later. */
export function getRegisteredFileTable(name: string): Table | undefined {
  return tableMetasByName.get(name)?.table;
}

function tableNameOf(table: Table): string {
  return getFileTableConfig(table).name;
}

/**
 * Table names become filesystem paths (`tables/<name>.json`, `tables/<name>/`)
 * with no further escaping anywhere in this file, so this is the ONLY thing
 * standing between a package-declared name and an arbitrary write outside the
 * data directory. Allow exactly what the Engine's own names already look like:
 * lowercase snake_case, no dots, no separators, no traversal, and short enough
 * that `<name>.json` plus a shard filename stays inside path limits. Windows
 * reserved basenames are excluded because Windows blocks them with any
 * extension. Returns null when the name is acceptable.
 */
function fileBackedTableNameRejection(name: string): string | null {
  if (typeof name !== "string" || name.length === 0) return "table name is empty";
  if (name.length > 64) return "table name is longer than 64 characters";
  if (!/^[a-z][a-z0-9_]*$/.test(name)) return "table name must match /^[a-z][a-z0-9_]*$/";
  if (WINDOWS_RESERVED_BASENAMES.has(name.toUpperCase())) return "table name is reserved by Windows";
  return null;
}

/** Shared shape work for schema-declared and package-registered tables alike;
 *  the unique-constraint validation is the part neither may skip. */
function buildFileTableMetadata(table: AnyFileTable, name: string): TableMeta {
  const tableConfig = getFileTableConfig(table);
  const columns: ColumnMeta[] = tableConfig.columns.map((column) => ({
    key: column.key,
    dbName: column.name,
    column,
    primary: column.primary,
    hasDefault: column.hasDefault,
    defaultValue: column.defaultValue,
  }));
  const meta: TableMeta = {
    name,
    table,
    columns,
    byKey: new Map(columns.map((column) => [column.key, column])),
    byDbName: new Map(columns.map((column) => [column.dbName, column])),
    primaryKey: columns.find((column) => column.primary)?.key ?? null,
    uniqueConstraints: tableConfig.uniqueConstraints.map((constraint) => ({
      keys: [...constraint.keys],
      when: constraint.when,
    })),
  };
  for (const constraint of meta.uniqueConstraints) {
    if (constraint.keys.length === 0 || constraint.keys.some((key) => !meta.byKey.has(key))) {
      throw new Error(`[file-storage] Invalid unique key metadata for ${name}: ${constraint.keys.join(", ")}`);
    }
  }
  return meta;
}

function buildTableMetadata() {
  for (const candidate of [...Object.values(schema), ...Object.values(legacyPersonaTables)]) {
    if (!isFileTable(candidate)) continue;
    const table = candidate;
    const name = tableNameOf(table);
    if (!FILE_BACKED_TABLE_SET.has(name)) continue;
    const meta = buildFileTableMetadata(table, name);
    tableMetasByObject.set(table, meta);
    tableMetasByName.set(name, meta);
    for (const column of meta.columns) {
      columnMetasByObject.set(column.column, column);
    }
  }

  const missing = FILE_BACKED_TABLES.filter((table) => !tableMetasByName.has(table));
  if (missing.length > 0) {
    throw new Error(`[file-storage] Missing schema metadata for: ${missing.join(", ")}`);
  }
}

buildTableMetadata();

function warnFlushFailure(kind: "file" | "directory", path: string, err: unknown) {
  const key = `${kind}:${path}`;
  if (warnedFlushFailures.has(key)) {
    logger.debug(err, "[file-storage] Failed to fsync %s %s", kind, path);
    return;
  }
  warnedFlushFailures.add(key);
  logger.warn(
    err,
    "[file-storage] Failed to fsync %s %s; crash recovery may rely on the operating system write cache.",
    kind,
    path,
  );
}

async function flushFile(path: string) {
  let handle: import("node:fs/promises").FileHandle | null = null;
  try {
    // Windows FlushFileBuffers requires a writable file handle. Opening the
    // just-written snapshot with r+ keeps fsync effective there without
    // truncating or rewriting the file.
    handle = await open(path, "r+");
    await handle.sync();
  } catch (err) {
    // Best effort only. Some mobile filesystems reject fsync for app data.
    warnFlushFailure("file", path, err);
  } finally {
    if (handle !== null) {
      try {
        await handle.close();
      } catch {
        /* ignore */
      }
    }
  }
}

async function flushDirectory(path: string) {
  if (isWindows) {
    // Node cannot open/flush directory handles on Windows. File handles are
    // still flushed above; the directory metadata flush remains POSIX-only.
    return;
  }

  let handle: import("node:fs/promises").FileHandle | null = null;
  try {
    handle = await open(path, "r");
    await handle.sync();
  } catch (err) {
    // Directory fsync is best effort across filesystems/platforms.
    warnFlushFailure("directory", path, err);
  } finally {
    if (handle !== null) {
      try {
        await handle.close();
      } catch {
        /* ignore */
      }
    }
  }
}

function looksNulFilled(path: string): boolean {
  // Cheap heuristic: a hard-crash-corrupted file shows up as NUL bytes from
  // byte 0, or as 0 length if the truncate landed but no writes flushed.
  // JSON tables/manifests always start with a printable character ([ or {),
  // so either case means the file is unusable as a backup source.
  let fd: number | null = null;
  try {
    fd = openSync(path, "r");
    const buf = Buffer.alloc(1);
    const bytesRead = readSync(fd, buf, 0, 1, 0);
    if (bytesRead === 0) return true;
    return buf[0] === 0;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

/**
 * UTF-16 code units per write when sliced saves are on. Encoding a whole large shard in one writeFile call blocked
 * the event loop for about 240 ms on a 100 MB chat (#10574); a slice this size encodes in a few milliseconds.
 */
const WRITE_SLICE_CHARS = 2 * 1024 * 1024;

/**
 * Cuts text into slices of at most `sliceChars` code units (one more when a cut would split a surrogate pair, so
 * an emoji never turns into two replacement characters). Joined, the slices are exactly `content`.
 * ponytail: the first cut still flattens the serializer's concatenated string in one step (about 100 ms for a
 * 100 MB shard). Serializing straight into slice-sized chunks would remove that; worth it only for bigger chats.
 */
function* textWriteSlices(content: string, sliceChars = WRITE_SLICE_CHARS): Generator<string> {
  let start = 0;
  while (start < content.length) {
    let end = Math.min(content.length, start + sliceChars);
    const last = content.charCodeAt(end - 1);
    if (end < content.length && last >= 0xd800 && last <= 0xdbff) end += 1;
    yield content.slice(start, end);
    start = end;
  }
}

async function atomicWriteFile(path: string, content: string, options: { refreshBackup?: boolean } = {}) {
  mkdirSync(dirname(path), { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
  const tmpPath = `${path}.tmp-${process.pid}-${Date.now()}`;
  const refreshBackup = options.refreshBackup ?? true;
  try {
    // Refresh the .bak via tmp + fsync + rename so a hard crash mid-write
    // can't leave both main and backup zero-filled (NTFS allocates blocks
    // and updates metadata before the cache manager flushes data).
    //
    // Skip the refresh when either:
    //   1. Caller opted out (refreshBackup=false): this write is repairing a
    //      file just recovered from .bak, so the still-corrupt primary is not
    //      valid backup input.
    //   2. The existing main is NUL-corrupted: copying garbage over a valid
    //      .bak would destroy the recovery source.
    if (refreshBackup && existsSync(path) && !looksNulFilled(path)) {
      const bakPath = `${path}.bak`;
      const bakTmpPath = `${bakPath}.tmp-${process.pid}-${Date.now()}`;
      try {
        await copyFile(path, bakTmpPath);
        if (process.platform !== "win32") await chmod(bakTmpPath, PRIVATE_FILE_MODE);
        await flushFile(bakTmpPath);
        await rename(bakTmpPath, bakPath);
        await flushDirectory(dirname(bakPath));
      } catch (err) {
        try {
          if (existsSync(bakTmpPath)) await unlink(bakTmpPath);
        } catch {
          /* ignore */
        }
        logger.error(
          err,
          "[file-storage] Failed to refresh backup durably; backup may be stale and unusable for crash recovery (path=%s)",
          bakPath,
        );
      }
    }
    // Sliced: writeFile encodes and writes one slice at a time and awaits each write, so other requests run between.
    const data =
      isStorageYieldingSerializeEnabled() && content.length > WRITE_SLICE_CHARS ? textWriteSlices(content) : content;
    await writeFile(tmpPath, data, { mode: PRIVATE_FILE_MODE });
    await flushFile(tmpPath);
    await rename(tmpPath, path);
    await flushDirectory(dirname(path));
  } catch (err) {
    try {
      if (existsSync(tmpPath)) await unlink(tmpPath);
    } catch {
      /* ignore */
    }
    throw err;
  }
}

type ParseResult<T> = {
  value: T;
  recoveredFromBackup: boolean;
  recoveredFromFallback: boolean;
  unreadablePaths: string[];
};

type QuarantinedFile = QuarantinedStorageTable["files"][number];

function describeStaleness(mainPath: string, backupPath: string): string {
  try {
    const mainMs = statSync(mainPath).mtimeMs;
    const bakMs = statSync(backupPath).mtimeMs;
    const deltaMs = Math.max(0, mainMs - bakMs);
    if (deltaMs < 1000) return "less than a second";
    const seconds = Math.floor(deltaMs / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ${minutes % 60}m`;
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  } catch {
    return "unknown";
  }
}

function corruptionTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function quarantinePath(path: string, timestamp: string) {
  let candidate = `${path}.corrupt-${timestamp}`;
  let suffix = 1;
  while (existsSync(candidate)) {
    suffix += 1;
    candidate = `${path}.corrupt-${timestamp}-${suffix}`;
  }
  return candidate;
}

async function quarantineUnrecoverableFiles(paths: string[], context: string): Promise<QuarantinedFile[]> {
  const timestamp = corruptionTimestamp();
  const quarantined: QuarantinedFile[] = [];
  const uniquePaths = [...new Set(paths)];
  for (const from of uniquePaths) {
    if (!existsSync(from)) continue;
    const to = quarantinePath(from, timestamp);
    try {
      await rename(from, to);
      quarantined.push({ from, to });
    } catch (err) {
      logger.error(
        err,
        "[file-storage] Failed to quarantine unrecoverable %s file %s; leaving it in place.",
        context,
        from,
      );
    }
  }
  return quarantined;
}

function isRowRecord(value: unknown): value is Row {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** unlink that tolerates ONLY a missing file; every other failure propagates. */
async function unlinkIgnoringMissing(path: string) {
  try {
    await unlink(path);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") throw err;
  }
}

/**
 * Copy a shard's primary and .bak byte-for-byte to `.pre-v11` before the format-11 rewrite.
 * Never clobbers: an identical copy (a crash before the first flush) is skipped, a different
 * one gets a timestamped name. Returns the copies made.
 */
/** What one shard file costs on disk at least: one allocation block. */
const MIGRATION_SHARD_FILE_MIN_BYTES = 4096;

/** The size of the larger of the given files that exist (0 when none does). */
function existingFileBytes(...paths: string[]): number {
  let bytes = 0;
  for (const path of paths) {
    try {
      bytes = Math.max(bytes, statSync(path).size);
    } catch {
      // Missing or unreadable: the loader reports it; it adds nothing to write.
    }
  }
  return bytes;
}

async function preserveMalformedRowSource(path: string, table: string): Promise<QuarantinedFile[]> {
  if (!existsSync(path)) return [];
  const to = quarantinePath(path, corruptionTimestamp());
  try {
    await copyFile(path, to);
    if (process.platform !== "win32") await chmod(to, PRIVATE_FILE_MODE);
    return [{ from: path, to }];
  } catch (err) {
    logger.error(
      err,
      "[file-storage] Failed to preserve table %s source %s before removing malformed rows.",
      table,
      path,
    );
    return [];
  }
}

/**
 * Synchronous twins of the two quarantine helpers above, for the lazy
 * unit-load path (#5592): shard loading happens inside synchronous
 * query evaluation (count/select/update/delete are sync up to their builder
 * boundary), so the recovery pipeline it reuses cannot await.
 */
function quarantineUnrecoverableFilesSync(paths: string[], context: string): QuarantinedFile[] {
  const timestamp = corruptionTimestamp();
  const quarantined: QuarantinedFile[] = [];
  for (const from of [...new Set(paths)]) {
    if (!existsSync(from)) continue;
    const to = quarantinePath(from, timestamp);
    try {
      renameSync(from, to);
      quarantined.push({ from, to });
    } catch (err) {
      logger.error(
        err,
        "[file-storage] Failed to quarantine unrecoverable %s file %s; leaving it in place.",
        context,
        from,
      );
    }
  }
  return quarantined;
}

function preserveMalformedRowSourceSync(path: string, table: string): QuarantinedFile[] {
  if (!existsSync(path)) return [];
  const to = quarantinePath(path, corruptionTimestamp());
  try {
    copyFileSync(path, to);
    if (process.platform !== "win32") chmodSync(to, PRIVATE_FILE_MODE);
    return [{ from: path, to }];
  } catch (err) {
    logger.error(
      err,
      "[file-storage] Failed to preserve table %s source %s before removing malformed rows.",
      table,
      path,
    );
    return [];
  }
}

/**
 * Reads and parses one JSON file with .bak fallback. `validateRoot` extends
 * "unreadable" from "does not parse" to "parses to the wrong shape" (#5601):
 * a shard file whose root is valid JSON but not an array used to load as
 * ZERO rows with no error, no quarantine, and a valid .bak sitting unused —
 * the rows silently vanished. A failed validation now throws inside the same
 * read step, so the existing recovery ladder (backup fallback, then
 * fallback-with-unreadablePaths for the quarantine machinery downstream)
 * applies to shape corruption identically.
 */
function parseJsonFile<T>(path: string, fallback: T, validateRoot?: (value: unknown) => boolean): ParseResult<T> {
  const read = (filePath: string): T => {
    const value = JSON.parse(readFileSync(filePath, "utf8")) as T;
    if (validateRoot && !validateRoot(value)) {
      throw new Error(`Valid JSON with an unexpected root shape in ${filePath}`);
    }
    return value;
  };
  if (!existsSync(path)) {
    const backupPath = `${path}.bak`;
    if (existsSync(backupPath)) {
      try {
        const value = read(backupPath);
        logger.warn(
          "[file-storage] %s is missing; recovering from %s. A fresh primary snapshot will be written on next save.",
          path,
          backupPath,
        );
        return {
          value,
          recoveredFromBackup: true,
          recoveredFromFallback: false,
          unreadablePaths: [],
        };
      } catch (backupErr) {
        logger.error(
          backupErr,
          "[file-storage] %s is missing and backup %s could not be used; continuing with fallback data.",
          path,
          backupPath,
        );
        return {
          value: fallback,
          recoveredFromBackup: false,
          recoveredFromFallback: true,
          unreadablePaths: [backupPath],
        };
      }
    }
    return { value: fallback, recoveredFromBackup: false, recoveredFromFallback: false, unreadablePaths: [] };
  }
  try {
    return {
      value: read(path),
      recoveredFromBackup: false,
      recoveredFromFallback: false,
      unreadablePaths: [],
    };
  } catch (err) {
    const backupPath = `${path}.bak`;
    if (existsSync(backupPath)) {
      const staleness = describeStaleness(path, backupPath);
      try {
        const value = read(backupPath);
        logger.error(
          err,
          "[file-storage] %s is corrupt; recovering from %s (backup is %s older). Edits made since the backup are unrecoverable.",
          path,
          backupPath,
          staleness,
        );
        return {
          value,
          recoveredFromBackup: true,
          recoveredFromFallback: false,
          unreadablePaths: [],
        };
      } catch (backupErr) {
        logger.error(
          err,
          "[file-storage] %s is corrupt and backup %s could not be used (backup is %s older); continuing with fallback data. Data in the primary and backup files is unrecoverable.",
          path,
          backupPath,
          staleness,
        );
        logger.error(backupErr, "[file-storage] Backup %s parse failure while recovering %s.", backupPath, path);
        return {
          value: fallback,
          recoveredFromBackup: false,
          recoveredFromFallback: true,
          unreadablePaths: [path, backupPath],
        };
      }
    }
    logger.error(
      err,
      "[file-storage] %s is corrupt and no usable backup exists; continuing with fallback data. Data in this file is unrecoverable.",
      path,
    );
    return { value: fallback, recoveredFromBackup: false, recoveredFromFallback: true, unreadablePaths: [path] };
  }
}

function tableFilePath(rootDir: string, table: string) {
  return join(rootDir, "tables", `${table}.json`);
}

/** Thrown when on-disk data was written by a newer storage format (#4708). */
export class StorageFormatTooNewError extends Error {
  readonly onDiskVersion: number;
  readonly supportedVersion: number;

  constructor(onDiskVersion: number, supportedVersion: number) {
    super(
      `This data directory was written by storage format ${onDiskVersion}, but this build supports up to ` +
        `format ${supportedVersion}. Update Marinara Engine (or restore a matching backup) instead of ` +
        `running an older build against newer data.`,
    );
    this.name = "StorageFormatTooNewError";
    this.onDiskVersion = onDiskVersion;
    this.supportedVersion = supportedVersion;
  }
}

export class StorageWriterLeaseError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "StorageWriterLeaseError";
  }
}

function shardDirPath(rootDir: string, table: string) {
  return join(rootDir, "tables", table);
}

function shardFilePath(rootDir: string, table: string, encodedKey: string) {
  return join(shardDirPath(rootDir, table), `${encodedKey}.json`);
}

/** Shard data files only — never .bak/.tmp/.corrupt/.pre-shard/sentinel/artifact names. */
function isShardDataFileName(name: string) {
  return /^[^.][^\\/]*\.json$/.test(name);
}

/**
 * Shard primaries to load, including bak-only shards: a crash can leave a
 * shard with its primary gone but its `.bak` intact, and readdir would never
 * surface it — the per-file recovery in parseJsonFile only helps files we ask
 * it about (#4708).
 */
function discoverShardPrimaries(entries: string[]): string[] {
  const primaries = new Set(entries.filter(isShardDataFileName));
  for (const name of entries) {
    if (!name.endsWith(".json.bak")) continue;
    const primary = name.slice(0, -".bak".length);
    if (isShardDataFileName(primary)) primaries.add(primary);
  }
  return [...primaries].sort();
}

function manifestPath(rootDir: string) {
  return join(rootDir, "manifest.json");
}

function writerLeasePath(rootDir: string) {
  return join(rootDir, STORAGE_WRITER_LEASE_FILENAME);
}

function writerLeaseOwnerPath(path: string) {
  return join(path, STORAGE_WRITER_OWNER_FILENAME);
}

function writerLeaseLivenessPath(path: string) {
  return join(path, STORAGE_WRITER_LIVENESS_FILENAME);
}

const CURRENT_HOSTNAME = hostname();
const CURRENT_LEGACY_HOST_ID = (() => {
  const machineId = ["/etc/machine-id", "/var/lib/dbus/machine-id"].flatMap((path) => {
    try {
      return [readFileSync(path, "utf8").trim()];
    } catch {
      return [];
    }
  })[0];
  const macs = Object.values(networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .map((entry) => entry.mac.toLowerCase())
    .filter((mac) => mac !== "00:00:00:00:00:00")
    .sort();
  if (!machineId && macs.length === 0) return null;
  return sha256Hex([CURRENT_HOSTNAME, machineId ?? "", ...macs].join("\n"));
})();

function readStableMachineId() {
  if (process.platform === "darwin") {
    try {
      const output = execFileSync("/usr/sbin/ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 1_000,
        maxBuffer: 64 * 1024,
      });
      return output.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/)?.[1] ?? null;
    } catch {
      return null;
    }
  }

  if (process.platform === "win32") {
    const executable = process.env.SystemRoot ? join(process.env.SystemRoot, "System32", "reg.exe") : "reg.exe";
    // The first reg.exe launch in a process can take about 2 s on some
    // machines, while later ones take milliseconds. Without a machine ID this
    // process cannot prove that a crashed writer's lease is its own (#7801),
    // so a timed-out probe gets one retry.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const output = execFileSync(
          executable,
          ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"],
          {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
            timeout: 2_000,
            maxBuffer: 64 * 1024,
            windowsHide: true,
          },
        );
        return output.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i)?.[1]?.trim() ?? null;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ETIMEDOUT") return null;
      }
    }
    return null;
  }

  return (
    ["/etc/machine-id", "/var/lib/dbus/machine-id"].flatMap((path) => {
      try {
        return [readFileSync(path, "utf8").trim()];
      } catch {
        return [];
      }
    })[0] ?? null
  );
}

function readBootId() {
  if (process.platform === "linux" || process.platform === "android") {
    try {
      return readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim() || null;
    } catch {
      return null;
    }
  }
  if (process.platform === "win32") {
    // The PowerShell probe below blocks startup for about 1.5 to 2 s on every
    // launch. Opt-in (STORAGE_CACHE_WINDOWS_BOOT_ID): reuse its exact output
    // for the rest of this OS boot, cached inside DATA_DIR.
    if (isWindowsBootIdCacheEnabled()) {
      return cachedBootId(getWindowsBootIdCachePath(), Date.now() - uptime() * 1000, probeWindowsBootId);
    }
    return probeWindowsBootId();
  }
  return null;
}

/** Exact LastBootUpTime string; its format must never change (writer leases compare it). */
function probeWindowsBootId(): string | null {
  try {
    const executable = process.env.SystemRoot
      ? join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
      : "powershell.exe";
    const output = execFileSync(
      executable,
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().ToString('o')",
      ],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 2_000,
        maxBuffer: 8 * 1024,
        // Without this, a server started without a console (tray app,
        // shortcut, service) flashes a PowerShell window on every boot.
        windowsHide: true,
      },
    );
    return output.trim() || null;
  } catch {
    return null;
  }
}

// Windows prints LastBootUpTime from the current clock minus uptime, so one
// boot can print values seconds apart once the clock is corrected (#7801).
// Counting close values as one boot only skips the boot proof: the PID checks
// still decide, so a wider window never reclaims a lease whose writer is alive.
const WINDOWS_BOOT_ID_TOLERANCE_MS = 5 * 60_000;
const WINDOWS_BOOT_ID_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/u;

/** Whether a lease's recorded boot id names the same OS boot as `current`. */
export function writerLeaseBootIdsMatch(
  recorded: string | undefined,
  current: string,
  platform: NodeJS.Platform = process.platform,
) {
  if (recorded === current) return true;
  if (platform !== "win32" || !recorded) return false;
  if (!WINDOWS_BOOT_ID_PATTERN.test(recorded) || !WINDOWS_BOOT_ID_PATTERN.test(current)) return false;
  const recordedMs = Date.parse(recorded);
  const currentMs = Date.parse(current);
  return (
    Number.isFinite(recordedMs) &&
    Number.isFinite(currentMs) &&
    Math.abs(recordedMs - currentMs) <= WINDOWS_BOOT_ID_TOLERANCE_MS
  );
}

const CURRENT_HOST_ID = (() => {
  const machineId = readStableMachineId();
  if (!machineId) return null;
  return sha256Hex(`marinara-writer-lease-v2\n${process.platform}\n${machineId.toLowerCase()}`);
})();
const CURRENT_BOOT_ID = readBootId();
// PID liveness and start-time checks only mean something inside one PID
// namespace: sibling containers on the same host cannot see each other's
// processes. The lease records the writer's namespace so a later reader can
// tell whether those checks apply to it (#5744). The kernel can hand a freed
// namespace inode number to a new namespace, but only after the old one and
// every process in it are gone, so a matching value never describes a writer
// that is still alive somewhere else.
const CURRENT_PID_NAMESPACE = (() => {
  if (process.platform !== "linux" && process.platform !== "android") return null;
  try {
    return readlinkSync("/proc/self/ns/pid") || null;
  } catch {
    return null;
  }
})();
const CURRENT_CLOCK_TICKS_PER_SECOND = (() => {
  if (process.platform !== "linux" && process.platform !== "android") return null;
  try {
    const ticks = Number(execFileSync("getconf", ["CLK_TCK"], { encoding: "utf8", timeout: 1_000 }).trim());
    return Number.isSafeInteger(ticks) && ticks > 0 ? ticks : null;
  } catch {
    return null;
  }
})();

function writerLeaseBelongsToCurrentHost(record: StorageWriterLeaseRecord, hostId: string | null) {
  if (record.version === 2 || record.version === 4) {
    return Boolean(hostId && record.hostId === hostId);
  }
  if (CURRENT_LEGACY_HOST_ID && record.hostId === CURRENT_LEGACY_HOST_ID) return true;

  // Version 1 used every visible MAC address in its fingerprint. On macOS,
  // VPN and virtual interfaces can change that list between launches. The
  // hostname fallback is intentionally limited to legacy macOS leases; v2
  // leases always require the stable platform UUID above.
  return process.platform === "darwin" && record.hostname === CURRENT_HOSTNAME;
}

async function startWriterLeaseLiveness(
  path: string,
  token: string,
  scopeId: string | null,
): Promise<WriterLeaseLiveness | null> {
  if (process.platform === "win32" || !scopeId) return null;

  const socketPath = writerLeaseLivenessPath(path);
  // Unix socket paths allow 107 bytes on Linux/Android, 103 on macOS.
  // The default Termux install needs 101; reject oversized paths before
  // Node can silently truncate them.
  const maxPathBytes = process.platform === "linux" || process.platform === "android" ? 107 : 103;
  if (Buffer.byteLength(socketPath) > maxPathBytes) return null;

  // Container PID namespaces can reuse the same internal PID after a recreation.
  // A socket on the shared data mount remains reachable while its writer lives,
  // and the kernel drops the listener even when that container is force-killed.
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
    socket.end(token);
  });
  try {
    await new Promise<void>((resolveListen, rejectListen) => {
      const onError = (error: Error) => rejectListen(error);
      server.once("error", onError);
      server.listen(socketPath, () => {
        server.off("error", onError);
        resolveListen();
      });
    });
  } catch (error) {
    rmSync(socketPath, { force: true });
    logger.debug(
      { err: error, path: socketPath },
      "[file-storage] Writer lease socket is unavailable; a stale writer lease may require manual recovery.",
    );
    return null;
  }

  server.on("error", (error) => {
    logger.error(error, "[file-storage] Writer lease socket failed");
  });
  server.unref();
  return { server, sockets, scopeId };
}

async function stopWriterLeaseLiveness(liveness: WriterLeaseLiveness | null) {
  if (!liveness) return;
  for (const socket of liveness.sockets) socket.destroy();
  await new Promise<void>((resolveClose, rejectClose) => {
    liveness.server.close((error) => {
      if (error && (error as NodeJS.ErrnoException).code !== "ERR_SERVER_NOT_RUNNING") rejectClose(error);
      else resolveClose();
    });
  });
}

async function probeWriterLeaseLiveness(path: string, token: string): Promise<"active" | "stale" | "uncertain"> {
  if (process.platform === "win32") return "uncertain";

  return new Promise((resolveProbe) => {
    let response = "";
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const socket = createConnection(writerLeaseLivenessPath(path));
    const finish = (result: "active" | "stale" | "uncertain") => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      socket.destroy();
      resolveProbe(result);
    };
    timeout = setTimeout(() => finish("uncertain"), 1_000);
    timeout.unref();

    socket.setEncoding("utf8");
    socket.on("data", (chunk) => {
      response += chunk;
      if (response.length > 128) finish("uncertain");
    });
    socket.on("end", () => finish(response === token ? "active" : "uncertain"));
    socket.on("error", (error) => {
      const code = (error as NodeJS.ErrnoException).code;
      finish(code === "ECONNREFUSED" ? "stale" : "uncertain");
    });
  });
}

class WriterLeasePendingError extends Error {}

const WRITER_LEASE_RETRY_DELAY_MS = 10;

function invalidWriterLeaseError(path: string, cause: unknown) {
  return new StorageWriterLeaseError(
    `The storage writer lease at ${path} is incomplete or invalid. Stop every Marinara Engine process using this data directory, remove only that lease directory, then retry.`,
    { cause },
  );
}

function parseWriterLease(path: string): { raw: string; record: StorageWriterLeaseRecord } {
  let raw: string;
  try {
    raw = readFileSync(writerLeaseOwnerPath(path), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new WriterLeasePendingError(`The storage writer lease at ${path} has no owner record yet.`);
    }
    throw new StorageWriterLeaseError(`Could not read the storage writer lease at ${path}.`, { cause: err });
  }
  try {
    const record = JSON.parse(raw) as StorageWriterLeaseRecord;
    if (
      (record.version !== 1 && record.version !== 2 && record.version !== 3 && record.version !== 4) ||
      !Number.isSafeInteger(record.pid) ||
      record.pid <= 0 ||
      (record.hostId !== null && typeof record.hostId !== "string") ||
      (record.version === 3 && (typeof record.scopeId !== "string" || record.scopeId.length === 0)) ||
      (record.version === 4 && (typeof record.bootId !== "string" || record.bootId.length === 0)) ||
      (record.pidNamespace !== undefined && typeof record.pidNamespace !== "string") ||
      typeof record.hostname !== "string" ||
      typeof record.token !== "string" ||
      typeof record.acquiredAt !== "string"
    ) {
      throw new Error("invalid lease fields");
    }
    return { raw, record };
  } catch (err) {
    throw invalidWriterLeaseError(path, err);
  }
}

function pidDefinitelyExited(pid: number) {
  try {
    process.kill(pid, 0);
    return false;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "ESRCH";
  }
}

export function linuxProcessStartTimeMs(startTicks: number, bootTimeSeconds: number, ticksPerSecond: number) {
  if (
    !Number.isFinite(startTicks) ||
    !Number.isFinite(bootTimeSeconds) ||
    !Number.isSafeInteger(ticksPerSecond) ||
    ticksPerSecond <= 0
  ) {
    return null;
  }
  return bootTimeSeconds * 1_000 + (startTicks / ticksPerSecond) * 1_000;
}

/** Program names a Marinara writer runs as on Windows: node.exe, or whatever runs this server. */
const WINDOWS_WRITER_PROGRAMS = new Set(
  ["node.exe", process.execPath.split(/[\\/]/u).pop() ?? ""].map((name) => name.toLowerCase()).filter(Boolean),
);

/**
 * Windows answer for "is the process now holding this PID still the writer?". Windows hands freed
 * PIDs out again quickly, often to a service. Get-Process cannot read a service's StartTime
 * without admin rights and throws, so a crashed writer whose PID went to a service kept its lease
 * until a reboot: every launch said "Another Marinara Engine process (PID ...) may be using" with
 * nothing of ours running. Win32_Process gives any process's name and creation time to a normal
 * user. "other-program": the PID now runs something that cannot be a Marinara server. "newer":
 * it started after the lease. "gone": it exited between the two checks.
 */
function probeWindowsPidOwner(record: StorageWriterLeaseRecord, leaseTime: number) {
  const executable = process.env.SystemRoot
    ? join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    : "powershell.exe";
  const run = (command: string) =>
    execFileSync(executable, ["-NoProfile", "-NonInteractive", "-Command", command], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      // Only reached when a lease exists and its PID is alive, so a slow cold PowerShell start
      // (common right after a crash, while antivirus is busy) is worth waiting for.
      timeout: 10_000,
      maxBuffer: 8 * 1024,
      windowsHide: true,
    }).trim();
  try {
    const output = run(
      `$p = Get-CimInstance Win32_Process -Filter "ProcessId=${record.pid}" -ErrorAction Stop; ` +
        `if ($p) { $p.Name + '|' + $p.CreationDate.ToUniversalTime().ToString('o') }`,
    );
    if (!output) return "gone" as const;
    const separator = output.lastIndexOf("|");
    const name = output.slice(0, separator).trim().toLowerCase();
    const processTime = Date.parse(output.slice(separator + 1));
    if (separator > 0 && name && !WINDOWS_WRITER_PROGRAMS.has(name)) return "other-program" as const;
    if (Number.isFinite(leaseTime) && Number.isFinite(processTime) && processTime > leaseTime + 1_000)
      return "newer" as const;
    return null;
  } catch {
    // CIM unavailable: fall back to the older probe, which still works for our own processes.
  }
  try {
    const processTime = Date.parse(
      run(`(Get-Process -Id ${record.pid} -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')`),
    );
    return Number.isFinite(leaseTime) && Number.isFinite(processTime) && processTime > leaseTime + 1_000
      ? ("newer" as const)
      : null;
  } catch {
    return null;
  }
}

/**
 * Returns why the lease's PID no longer belongs to its writer, or null when that can't be shown.
 * An unreadable acquiredAt only rules out the start-time comparison: the Windows program-name
 * check doesn't depend on it.
 */
function pidWasReused(
  record: StorageWriterLeaseRecord,
  options: { programOnly?: boolean } = {},
): "newer" | "other-program" | "gone" | null {
  const leaseTime = Date.parse(record.acquiredAt);

  if (process.platform === "win32") {
    const owner = probeWindowsPidOwner(record, leaseTime);
    // The program check holds even under the weaker Windows storage proof: a PID now running some
    // other program is not a Marinara writer, whatever else is uncertain.
    if (options.programOnly) return owner === "other-program" || owner === "gone" ? owner : null;
    return owner;
  }
  // The program check is Windows-only; elsewhere programOnly callers keep the lease.
  if (options.programOnly || !Number.isFinite(leaseTime)) return null;

  if (process.platform === "linux" || process.platform === "android") {
    try {
      const stat = readFileSync(`/proc/${record.pid}/stat`, "utf8");
      const startTicks = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]);
      const bootTime = Number(readFileSync("/proc/stat", "utf8").match(/^btime (\d+)$/m)?.[1]);
      if (!CURRENT_CLOCK_TICKS_PER_SECOND) return null;
      const processTime = linuxProcessStartTimeMs(startTicks, bootTime, CURRENT_CLOCK_TICKS_PER_SECOND);
      return processTime !== null && processTime > leaseTime + 1_000 ? "newer" : null;
    } catch {
      return null;
    }
  }

  return null;
}

function isTermuxPrivateHomeStorage(rootDir: string) {
  if (process.platform !== "android" || !process.env.HOME) return false;
  try {
    const home = realpathSync(resolve(process.env.HOME));
    const storage = realpathSync(resolve(rootDir));
    return storage === home || storage.startsWith(`${home}${sep}`);
  } catch {
    return false;
  }
}

// Filesystem magic numbers (linux/magic.h) of single-host filesystems: ones
// that are only ever mounted by the one kernel holding their block device or
// memory. A lease directory on one of these cannot be reached by a second
// machine at the same time, so a writer that left a lease there necessarily
// ran on this host. Network and cluster filesystems, FUSE mounts, and anything
// unrecognised are deliberately absent: an unknown type keeps the
// manual-recovery behavior. The one shape this cannot see is a non-cluster
// filesystem on a multi-attached block device (shared SAN LUN, multi-attach
// cloud volume) mounted read-write by two hosts at once; that setup corrupts
// the filesystem itself and is outside what any of these proofs cover.
const MACHINE_LOCAL_FILESYSTEM_MAGICS = new Set<number>([
  0xef53, // ext2 / ext3 / ext4
  0x58465342, // xfs
  0x9123683e, // btrfs
  0xf2f52010, // f2fs
  0x2fc12fc1, // zfs
  0xca451a4e, // bcachefs
  0x794c7630, // overlayfs
  0x01021994, // tmpfs
  0x858458f6, // ramfs
  0xe0f5e1e2, // erofs
  0x73717368, // squashfs
  0x5346544e, // ntfs / ntfs3
  0x2011bab0, // exfat
  0x4d44, // msdos / vfat
  0x3153464a, // jfs
]);

/**
 * Whether the storage directory sits on a filesystem that no other machine can
 * mount concurrently. A writer lease whose record carries `hostId: null` was
 * written by a process that could not read a stable machine ID — every Docker
 * and Podman container, and Linux hosts without /etc/machine-id — so the host
 * comparison can never match it. When the storage is machine-local, that
 * writer provably ran here and the same staleness proofs as a same-host lease
 * apply (#5744). The same holds when this process is the one without an ID
 * (#7801). Only Linux and Android expose the statfs magic reliably; Windows
 * uses writerLeaseWindowsStorageIsMachineLocal instead, and other platforms
 * keep the strict path.
 */
export function writerLeaseStorageIsMachineLocal(rootDir: string) {
  if (process.platform !== "linux" && process.platform !== "android") return false;
  try {
    // `>>> 0` recovers the unsigned magic from a possibly sign-extended statfs
    // `type`; magics at or above 0x80000000 (btrfs, f2fs, erofs, ...) need it.
    return MACHINE_LOCAL_FILESYSTEM_MAGICS.has(Number(statfsSync(rootDir).type) >>> 0);
  } catch {
    return false;
  }
}

// Windows exposes no filesystem magic, so its proof asks for the drive type
// (#7801). DriveType prints an enum name (Fixed, Network, Removable, CDRom,
// Ram, NoRootDirectory, Unknown), which is never localized. The answer is
// cached per drive for the life of the process, failures included.
const windowsDriveTypes = new Map<string, string | null>();

function probeWindowsDriveType(driveRoot: string): string | null {
  try {
    const executable = process.env.SystemRoot
      ? join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
      : "powershell.exe";
    const output = execFileSync(
      executable,
      ["-NoProfile", "-NonInteractive", "-Command", `[System.IO.DriveInfo]::new('${driveRoot}').DriveType`],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 5_000,
        maxBuffer: 8 * 1024,
        windowsHide: true,
      },
    );
    return output.trim() || null;
  } catch (err) {
    logger.warn(err, "[file-storage] Could not read the drive type of %s; treating it as shared storage.", driveRoot);
    return null;
  }
}

function cachedWindowsDriveType(driveRoot: string) {
  if (!windowsDriveTypes.has(driveRoot)) windowsDriveTypes.set(driveRoot, probeWindowsDriveType(driveRoot));
  return windowsDriveTypes.get(driveRoot) ?? null;
}

/**
 * Whether a Windows storage directory sits on a fixed disk of this machine
 * (#7801). The path is resolved first, so a mapped network drive or a link to
 * a share shows up as the UNC path it really is. Only a resolved `X:\` path
 * on a Fixed drive counts: UNC and volume GUID paths, network, removable,
 * optical, RAM and unknown drives, and any failed or timed-out probe do not.
 * The caller asks only when a lease blocks startup, never at module load.
 */
export function writerLeaseWindowsStorageIsMachineLocal(
  rootDir: string,
  realpath: (path: string) => string = realpathSync.native,
  driveType: (driveRoot: string) => string | null = cachedWindowsDriveType,
) {
  try {
    let storage = realpath(rootDir);
    // `\\?\C:\...` is a drive path; `\\?\UNC\server\share\...` is a share.
    if (storage.startsWith("\\\\?\\")) storage = storage.slice(4);
    const drive = /^([a-z]):\\/iu.exec(storage)?.[1];
    if (!drive) return false;
    return driveType(`${drive.toUpperCase()}:\\`) === "Fixed";
  } catch {
    return false;
  }
}

/**
 * Whether a lease was written by a native Windows process on a machine with
 * our name. Only probeWindowsBootId writes a LastBootUpTime boot id, while a
 * Linux writer reaching the same disk (WSL, Docker Desktop, a VM share)
 * records a UUID boot id and a PID namespace. The Windows storage proof
 * covers only these records: the boot and PID checks it unlocks say nothing
 * about a writer in another kernel or on another PC using a share (#7801).
 */
function writerLeaseWrittenByWindowsHere(record: StorageWriterLeaseRecord) {
  return (
    record.version === 4 &&
    WINDOWS_BOOT_ID_PATTERN.test(record.bootId ?? "") &&
    record.pidNamespace === undefined &&
    record.scopeId === undefined &&
    record.hostname === CURRENT_HOSTNAME
  );
}

function fileStoreManifestExists(rootDir: string) {
  return existsSync(manifestPath(rootDir));
}

function tableSnapshotsExist(rootDir: string) {
  return existsSync(join(rootDir, "tables"));
}

function defaultForColumn(column: ColumnMeta) {
  if (column.hasDefault) return typeof column.defaultValue === "function" ? column.defaultValue() : column.defaultValue;
  return null;
}

/**
 * Columns whose JSON-array-of-floats string values are held in memory as
 * Float64Array (#5592). Embeddings are the single largest block in a
 * heavy profile's heap: an ~8 KB one-byte string per chunk becomes ~6 KB of
 * off-V8-heap ArrayBuffer, and recall consumes the parsed vector directly
 * instead of JSON.parsing every chunk per query. On disk nothing changes —
 * rows are serialized back to the exact original text (packVectorValue packs
 * only when the round trip is byte-identical), so this needs no
 * STORAGE_VERSION bump and no migration.
 */
const VECTOR_TEXT_COLUMNS: Record<string, ReadonlySet<string>> = {
  memory_chunks: new Set(["embedding"]),
  advanced_memory_records: new Set(["embedding"]),
  lorebook_entries: new Set(["embedding"]),
};

function packVectorValue(value: unknown): unknown {
  if (typeof value !== "string" || value.length < 2 || value.charCodeAt(0) !== 91 /* "[" */) return value;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length === 0) return value;
    // Pack only when re-serialization is byte-identical, so a flush can never
    // rewrite a stored value — non-canonical text (e.g. "1.0") stays a string.
    // The parsed array is checked, not the packed vector: a number copies into
    // a Float64Array exactly, so both serialize to the same text, and this
    // skips copying every vector back out into an array just to stringify it.
    if (JSON.stringify(parsed) !== value) return value;
    const vector = new Float64Array(parsed.length);
    for (let index = 0; index < parsed.length; index += 1) {
      const entry: unknown = parsed[index];
      if (typeof entry !== "number") return value;
      vector[index] = entry;
    }
    return vector;
  } catch {
    return value;
  }
}

function unpackVectorValue(value: unknown): unknown {
  if (value instanceof Float64Array) return JSON.stringify(Array.from(value));
  return value;
}

/**
 * Serialize rows for a shard/table file, restoring packed vector columns to
 * their original strings. A packed Float64Array would otherwise stringify as
 * an index-keyed object and corrupt the shard. Tables without vector columns
 * pass through with zero copying.
 */
function serializeTableRows(table: string, rows: Row[]): string {
  const vectorColumns = VECTOR_TEXT_COLUMNS[table];
  if (!vectorColumns) return JSON.stringify(rows);
  return JSON.stringify(
    rows.map((row) => {
      for (const key of vectorColumns) {
        if (row[key] instanceof Float64Array) return unpackVectorColumns(table, { ...row });
      }
      return row;
    }),
  );
}

/**
 * Longest stretch (ms) the flush serializer runs before yielding the event
 * loop. JSON.stringify of a large chat shard is one synchronous call (about
 * 90 ms for a 9.5 MB shard on a desktop), which stalls every HTTP request and
 * stream chunk for the duration of each flush during generation.
 */
const SERIALIZE_YIELD_BUDGET_MS = 12;

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/**
 * Byte-identical to serializeTableRows, but serializes row by row and yields
 * to the event loop whenever a slice exceeds SERIALIZE_YIELD_BUDGET_MS, so a
 * large shard no longer blocks requests while it is flushed. Small shards
 * finish inside one slice and never yield. The content fingerprint is hashed
 * incrementally in the same slices. Safe to interleave: the caller hands over
 * a private bucket array and stored rows are immutable (every mutation
 * replaces the object).
 */
async function serializeTableRowsYielding(
  table: string,
  rows: Row[],
  withFingerprint = true,
): Promise<{ text: string; fingerprint: string | null }> {
  const vectorColumns = VECTOR_TEXT_COLUMNS[table];
  const hash = withFingerprint ? createHash("sha1") : null;
  let text = "[";
  hash?.update(text);
  let sliceStart = performance.now();
  for (let index = 0; index < rows.length; index++) {
    let row = rows[index]!;
    if (vectorColumns) {
      for (const key of vectorColumns) {
        if (row[key] instanceof Float64Array) {
          row = unpackVectorColumns(table, { ...row });
          break;
        }
      }
    }
    // JSON.stringify(array) renders an unserializable element as null.
    const part = (index > 0 ? "," : "") + (JSON.stringify(row) ?? "null");
    text += part;
    hash?.update(part);
    if (performance.now() - sliceStart >= SERIALIZE_YIELD_BUDGET_MS) {
      await yieldToEventLoop();
      sliceStart = performance.now();
    }
  }
  text += "]";
  if (!hash) return { text, fingerprint: null };
  hash.update("]");
  return { text, fingerprint: `${text.length}:${hash.digest("hex")}` };
}

/** Serializer internals, exported only so regressions can compare them byte for byte. */
export const storageSerializationForTests = { serializeTableRows, serializeTableRowsYielding, textWriteSlices };

/** Same fingerprint format as serializeTableRowsYielding, for small payloads. */
function contentFingerprint(content: string): string {
  return `${content.length}:${createHash("sha1").update(content).digest("hex")}`;
}

/**
 * What this process last wrote durably to a snapshot path: the content
 * fingerprint plus the file's size and mtime right after the rename, so a
 * file changed or removed behind the store's back is never treated as current.
 */
type WrittenFileFingerprint = { fingerprint: string; size: number; mtimeMs: number };

function fileStillMatches(path: string, written: WrittenFileFingerprint): boolean {
  try {
    const stats = statSync(path);
    return stats.isFile() && stats.size === written.size && stats.mtimeMs === written.mtimeMs;
  } catch {
    // Missing or unreadable: not a match, so the flush writes it again.
    return false;
  }
}

function normalizeRow(meta: TableMeta, row: Row) {
  const vectorColumns = VECTOR_TEXT_COLUMNS[meta.name];
  const normalized: Row = {};
  for (const column of meta.columns) {
    if (Object.prototype.hasOwnProperty.call(row, column.key)) {
      normalized[column.key] = row[column.key] ?? null;
    } else if (Object.prototype.hasOwnProperty.call(row, column.dbName)) {
      normalized[column.key] = row[column.dbName] ?? null;
    } else {
      normalized[column.key] = defaultForColumn(column);
    }
    if (vectorColumns?.has(column.key)) {
      normalized[column.key] = packVectorValue(normalized[column.key]);
    }
  }
  return normalized;
}

function prepareInsertRow(meta: TableMeta, row: Row) {
  const normalized = normalizeRow(meta, row);
  for (const key of Object.keys(row)) {
    if (!meta.byKey.has(key) && !meta.byDbName.has(key)) {
      normalized[key] = row[key];
    }
  }
  return normalized;
}

function normalizeConflictTargets(target: unknown) {
  const targets = Array.isArray(target) ? target : target ? [target] : [];
  return targets.map((entry) => getColumnMeta(entry)?.key).filter((entry): entry is string => Boolean(entry));
}

function findMatchingRowIndex(rows: Row[], row: Row, columns: string[]) {
  return rows.findIndex((existing) => columns.every((column) => existing[column] === row[column]));
}

function declaredUniqueConstraints(meta: TableMeta) {
  return [...(meta.primaryKey ? [{ keys: [meta.primaryKey] }] : []), ...meta.uniqueConstraints] as Array<{
    keys: string[];
    when?: (row: Row) => boolean;
  }>;
}

function findUniqueViolation(meta: TableMeta, rows: Row[], row: Row, excludedIndex = -1) {
  for (const constraint of declaredUniqueConstraints(meta)) {
    if (constraint.when && !constraint.when(row)) continue;
    const duplicateIndex = rows.findIndex(
      (existing, index) =>
        index !== excludedIndex &&
        (!constraint.when || constraint.when(existing)) &&
        constraint.keys.every((key) => existing[key] === row[key]),
    );
    if (duplicateIndex !== -1) return constraint;
  }
  return null;
}

function assertUniqueRow(meta: TableMeta, rows: Row[], row: Row, excludedIndex = -1) {
  const violation = findUniqueViolation(meta, rows, row, excludedIndex);
  if (violation) throw new FileUniqueConstraintError(meta.name, violation.keys);
}

/**
 * Hash index over a table's unique keys, so a batch insert checks each new row in O(1) instead of
 * scanning every resident row. The linear scan made bulk imports quadratic: a SillyTavern import of
 * a few thousand chats spent nearly all of its time comparing each new message against every
 * message already in memory, and looked hung.
 *
 * An index belongs to one table array. Every mutation installs a new array, so a cached index is
 * looked up by array identity and is moved to the next array only by the insert that built it.
 * The length and end-row checks below catch the rare in-place refill of an array (load merges into
 * a transaction snapshot), and a miss simply rebuilds.
 */
type UniqueRowIndex = {
  constraints: Array<{ keys: string[]; when?: (row: Row) => boolean; seen: Set<string> }>;
  length: number;
  first: Row | undefined;
  last: Row | undefined;
};

const uniqueRowIndexes = new WeakMap<Row[], UniqueRowIndex>();

/** Primitive values only, matching the === comparison of the linear scan. Null for anything else. */
function uniqueRowKey(row: Row, keys: string[]): string | null {
  let key = "";
  for (const column of keys) {
    const value = row[column];
    if (value !== null && (typeof value === "object" || typeof value === "function")) return null;
    if (typeof value === "number" && Number.isNaN(value)) return null;
    key += `${typeof value}:${String(value)}\u0001`;
  }
  return key;
}

function buildUniqueRowIndex(meta: TableMeta, rows: Row[]): UniqueRowIndex | null {
  const constraints: UniqueRowIndex["constraints"] = [];
  for (const constraint of declaredUniqueConstraints(meta)) {
    const seen = new Set<string>();
    for (const row of rows) {
      if (constraint.when && !constraint.when(row)) continue;
      const key = uniqueRowKey(row, constraint.keys);
      if (key === null) return null;
      seen.add(key);
    }
    constraints.push({ keys: constraint.keys, when: constraint.when, seen });
  }
  return { constraints, length: rows.length, first: rows[0], last: rows[rows.length - 1] };
}

/** Takes the cached index for `rows` (removing it from the cache), or builds one. */
function takeUniqueRowIndex(meta: TableMeta, rows: Row[]): UniqueRowIndex | null {
  const cached = uniqueRowIndexes.get(rows);
  uniqueRowIndexes.delete(rows);
  if (cached && cached.length === rows.length && cached.first === rows[0] && cached.last === rows[rows.length - 1]) {
    return cached;
  }
  return buildUniqueRowIndex(meta, rows);
}

/** Adds a row's keys, or throws without adding anything when one is already taken. False: not indexable. */
function addToUniqueRowIndex(meta: TableMeta, index: UniqueRowIndex, row: Row): boolean {
  const keys: Array<string | null> = [];
  for (const constraint of index.constraints) {
    if (constraint.when && !constraint.when(row)) {
      keys.push(null);
      continue;
    }
    const key = uniqueRowKey(row, constraint.keys);
    if (key === null) return false;
    if (constraint.seen.has(key)) throw new FileUniqueConstraintError(meta.name, constraint.keys);
    keys.push(key);
  }
  index.constraints.forEach((constraint, position) => {
    const key = keys[position];
    if (key != null) constraint.seen.add(key);
  });
  return true;
}

function cacheUniqueRowIndex(rows: Row[], index: UniqueRowIndex) {
  index.length = rows.length;
  index.first = rows[0];
  index.last = rows[rows.length - 1];
  uniqueRowIndexes.set(rows, index);
}

/**
 * Update-path check for many changed rows at once: one counting pass instead of a scan per row.
 * A changed row violates a constraint when its key occurs more than once in the new array (itself
 * plus another), which is exactly what the per-row scan with excludedIndex finds.
 */
function assertUniqueChangedRows(meta: TableMeta, rows: Row[], changedIndexes: number[]) {
  if (changedIndexes.length < 16) {
    for (const index of changedIndexes) assertUniqueRow(meta, rows, rows[index]!, index);
    return;
  }
  for (const constraint of declaredUniqueConstraints(meta)) {
    const counts = new Map<string, number>();
    let indexable = true;
    for (const row of rows) {
      if (constraint.when && !constraint.when(row)) continue;
      const key = uniqueRowKey(row, constraint.keys);
      if (key === null) {
        indexable = false;
        break;
      }
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    if (!indexable) {
      for (const index of changedIndexes) assertUniqueRow(meta, rows, rows[index]!, index);
      return;
    }
    for (const index of changedIndexes) {
      const row = rows[index]!;
      if (constraint.when && !constraint.when(row)) continue;
      const key = uniqueRowKey(row, constraint.keys);
      if (key !== null && (counts.get(key) ?? 0) > 1) throw new FileUniqueConstraintError(meta.name, constraint.keys);
    }
  }
}

function cloneRow(row: Row) {
  return { ...row };
}

/**
 * In-session resident order for lazy-table rows: createdAt only, with ties
 * comparing EQUAL — a stable sort (and the tie-aware insert placement) then
 * preserves insertion order among same-timestamp rows, which consumers rely
 * on (experience-state import writes several rows in one millisecond and
 * resolves ties to the first-inserted row). Unit reloads read one shard
 * file, whose array order IS the flushed resident order, so an evict/reload
 * round trip keeps orderBy-less query results identical, ties included.
 * Boot's eager loader keeps its own (createdAt, primaryKey) comparator: it
 * concatenates MANY shards, where the id tiebreak buys cross-shard
 * determinism — restart tie order is unchanged from released behavior.
 */
function compareRowOrder(a: Row, b: Row) {
  return String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? ""));
}

/**
 * Where `row` goes in rows kept in compareRowOrder: after every row that sorts at or before it.
 * Newest-last is the usual case and costs one comparison. Otherwise a binary search: the old scan
 * walked back from the end, which made importing old chats (SillyTavern history with past dates)
 * compare each new message against nearly every message already loaded.
 */
function upperBoundInRowOrder(rows: Row[], row: Row, low = 0): number {
  let high = rows.length;
  if (high === low || compareRowOrder(rows[high - 1]!, row) <= 0) return high;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (compareRowOrder(rows[middle]!, row) <= 0) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * The same order as inserting `added` one at a time with upperBoundInRowOrder (ties keep existing
 * rows first, then `added` in its own order), in one pass: one binary search per new row and one
 * copy of the array, instead of a splice that moves the whole tail for every row.
 */
function mergeInCanonicalOrder(rows: Row[], added: Row[]): Row[] {
  const sorted = added
    .map((row, index) => ({ row, index }))
    .sort((a, b) => compareRowOrder(a.row, b.row) || a.index - b.index)
    .map((entry) => entry.row);
  const last = rows[rows.length - 1];
  if (last === undefined || compareRowOrder(last, sorted[0]!) <= 0) {
    for (const row of sorted) rows.push(row);
    return rows;
  }
  const segments: Row[][] = [];
  let start = 0;
  for (const row of sorted) {
    const position = upperBoundInRowOrder(rows, row, start);
    if (position > start) segments.push(rows.slice(start, position));
    segments.push([row]);
    start = position;
  }
  if (start < rows.length) segments.push(rows.slice(start));
  // concat takes the segments as call arguments; keep each call well under the argument limit.
  let merged: Row[] = [];
  for (let index = 0; index < segments.length; index += 10_000) {
    merged = merged.concat(...segments.slice(index, index + 10_000));
  }
  return merged;
}

function getMeta(table: Table | string) {
  const tableName = typeof table === "string" ? table : tableNameOf(table);
  // Downloaded capability bundles carry their own file-table instances.
  // Keep object identity as the fast path, then resolve only registered Engine
  // table names so package-owned storage code can use the same file-native DB.
  const meta =
    typeof table === "string"
      ? tableMetasByName.get(table)
      : (tableMetasByObject.get(table) ?? tableMetasByName.get(tableName));
  if (!meta) {
    throw new Error(`[file-storage] Unsupported table: ${tableName}`);
  }
  return meta;
}

export type FileTableShardStrategy =
  | { kind: "parent"; column: string }
  | { kind: "primary-key"; column: string }
  | { kind: "message-parent"; column: "messageId" };

const fileTableShardStrategies = new Map<FileBackedTable, FileTableShardStrategy>();

export function getFileTableShardStrategy(table: FileBackedTable): FileTableShardStrategy {
  const cached = fileTableShardStrategies.get(table);
  if (cached) return cached;

  let strategy: FileTableShardStrategy;
  if (table === "message_swipes") {
    strategy = { kind: "message-parent", column: "messageId" };
  } else {
    const configuredColumn = SHARD_KEY_COLUMNS[table];
    const meta = getMeta(table);
    if (configuredColumn) {
      if (!meta.byKey.has(configuredColumn)) {
        throw new Error(`[file-storage] ${table} has no shard-key column named ${configuredColumn}`);
      }
      strategy = { kind: "parent", column: configuredColumn };
    } else {
      const primaryKey = meta.primaryKey;
      if (!primaryKey) throw new Error(`[file-storage] ${table} has no stable shard key`);
      strategy = { kind: "primary-key", column: primaryKey };
    }
  }
  fileTableShardStrategies.set(table, strategy);
  return strategy;
}

function getColumnMeta(column: unknown): ColumnMeta | null {
  if (!isFileColumn(column)) return null;
  const direct = columnMetasByObject.get(column);
  if (direct) return direct;
  if (!column.table) return null;
  let tableMeta = tableMetasByObject.get(column.table);
  if (!tableMeta) {
    tableMeta = tableMetasByName.get(tableNameOf(column.table));
  }
  return tableMeta?.byDbName.get(column.name) ?? null;
}

function isColumn(value: unknown): value is Column {
  return Boolean(getColumnMeta(value));
}

function valueForColumn(ctx: RowContext, column: Column) {
  const meta = getColumnMeta(column);
  if (!meta) return undefined;
  if (!column.table) return undefined;
  const tableName = tableNameOf(column.table);
  return ctx.rows[tableName]?.[meta.key];
}

function resolveValue(value: unknown, ctx: RowContext): unknown {
  if (isColumn(value)) return valueForColumn(ctx, value);
  if (Array.isArray(value)) return value.map((entry) => resolveValue(entry, ctx));
  return value;
}

function compareValues(left: unknown, right: unknown) {
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left ?? "").localeCompare(String(right ?? ""));
}

function matchesLike(value: unknown, pattern: unknown) {
  // SQL-LIKE semantics: % and _ match across newlines too ([\s\S], not dot) — `.`
  // without the s flag silently failed on multi-line values, which broke substring
  // searches over comment fields and, worse, let a crafted multi-line value escape
  // a notLike() namespace boundary (a non-match inverts to true).
  const escaped = String(pattern ?? "")
    // Escape every regex metacharacter, including * and ? — in SQL LIKE only % and _ are wildcards,
    // so * and ? are literals; leaving them unescaped made "*" throw and "a*b"/"a?b" match non-literally.
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/%/g, "[\\s\\S]*")
    .replace(/_/g, "[\\s\\S]");
  return new RegExp(`^${escaped}$`, "i").test(String(value ?? ""));
}

/**
 * Membership sets resolved once per condition object (#5592). The
 * per-row form re-materialized the values array and ran Array.includes for
 * EVERY scanned row — O(rows x values) plus one array allocation per row, the
 * quadratic factor behind the #3402 post-generation stall. Entries that are
 * neither columns nor arrays are exactly the ones resolveValue returns
 * unchanged, so their resolved set is row-independent and cacheable. Condition
 * objects are created fresh by file-query.ts and never mutated, which makes
 * the WeakMap key stable even for module-scope conditions.
 */
const membershipSetCache = new WeakMap<object, Set<unknown>>();

function membershipSet(condition: { values: unknown[] }): Set<unknown> | null {
  const cached = membershipSetCache.get(condition);
  if (cached) return cached;
  for (const entry of condition.values) {
    if (isColumn(entry) || Array.isArray(entry)) return null;
  }
  const set = new Set(condition.values);
  membershipSetCache.set(condition, set);
  return set;
}

/**
 * The equality between a column of the table being joined and a column of a
 * table already in the context, if the join condition carries one.
 */
function equiJoinKey(
  condition: Condition,
  joinTable: string,
  boundTables: ReadonlySet<string>,
): { probe: Column; buildKey: string } | null {
  // Rejoining a table replaces its row in the context; it is not a bound probe.
  if (boundTables.has(joinTable)) return null;
  if (!condition || !isFileCondition(condition)) return null;
  if (condition.kind === "file-logical") {
    if (condition.operator !== "and") return null;
    for (const entry of condition.conditions) {
      const key = equiJoinKey(entry, joinTable, boundTables);
      if (key) return key;
    }
    return null;
  }
  if (condition.kind !== "file-comparison" || condition.operator !== "eq") return null;
  const sides = [condition.left, condition.right];
  for (const [side, other] of [sides, [sides[1], sides[0]]]) {
    if (!isColumn(side) || !isColumn(other) || !side.table || !other.table) continue;
    if (tableNameOf(side.table) !== joinTable || !boundTables.has(tableNameOf(other.table))) continue;
    const meta = getColumnMeta(side);
    if (meta) return { probe: other, buildKey: meta.key };
  }
  return null;
}

/**
 * Rows of the joined table worth testing against each context. With an
 * equality key the rows are bucketed by that column once, so a join costs
 * one lookup per context instead of one pass over the whole table; the full
 * join condition is still evaluated on every candidate. Without a key every
 * row is a candidate.
 */
function joinCandidates(
  join: JoinSpec,
  joinRows: readonly Row[],
  boundTables: ReadonlySet<string>,
): (ctx: RowContext) => readonly Row[] {
  const key = equiJoinKey(join.condition, join.table.name, boundTables);
  if (!key) return () => joinRows;
  const buckets = new Map<unknown, Row[]>();
  for (const row of joinRows) {
    const value = row[key.buildKey];
    if (typeof value === "number" && Number.isNaN(value)) continue;
    const bucket = buckets.get(value);
    if (bucket) bucket.push(row);
    else buckets.set(value, [row]);
  }
  const none: Row[] = [];
  return (ctx) => buckets.get(valueForColumn(ctx, key.probe)) ?? none;
}

function evaluateCondition(condition: Condition, ctx: RowContext): boolean {
  if (!condition) return true;
  if (!isFileCondition(condition)) return false;

  if (condition.kind === "file-logical") {
    return condition.operator === "and"
      ? condition.conditions.every((entry) => evaluateCondition(entry, ctx))
      : condition.conditions.some((entry) => evaluateCondition(entry, ctx));
  }
  if (condition.kind === "file-null-check") {
    const value = resolveValue(condition.value, ctx);
    return condition.operator === "is-null" ? value == null : value != null;
  }
  if (condition.kind === "file-membership") {
    const value = resolveValue(condition.value, ctx);
    // Set.has and Array.includes both compare with SameValueZero, so the fast
    // path is behavior-identical; the per-row path remains for the (currently
    // unused) case of column- or array-valued membership entries.
    const set = membershipSet(condition);
    if (set) return condition.operator === "in" ? set.has(value) : !set.has(value);
    const values = condition.values.map((entry) => resolveValue(entry, ctx));
    return condition.operator === "in" ? values.includes(value) : !values.includes(value);
  }
  if (condition.kind === "file-pattern") {
    const matched = matchesLike(resolveValue(condition.value, ctx), resolveValue(condition.pattern, ctx));
    return condition.negate ? !matched : matched;
  }
  if (condition.kind === "file-string-nonblank") {
    const value = resolveValue(condition.value, ctx);
    return typeof value === "string" && value.trim().length > 0;
  }
  if (condition.kind === "file-json-flags-not-true") {
    const record = parseJsonRecord(resolveValue(condition.value, ctx));
    return condition.flags.every((flag) => record[flag] !== true);
  }
  if (condition.kind === "file-json-string-array-contains-all") {
    let value = resolveValue(condition.value, ctx);
    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
      } catch {
        return false;
      }
    }
    if (condition.property !== undefined) {
      value =
        value && typeof value === "object" && !Array.isArray(value)
          ? (value as Record<string, unknown>)[condition.property]
          : undefined;
    }
    return matchesAllCardSearchTags(value, condition.terms);
  }

  const left = resolveValue(condition.left, ctx);
  const right = resolveValue(condition.right, ctx);
  if (condition.operator === "eq") return left === right;
  if (condition.operator === "ne") {
    if (right == null) return left != null;
    return left !== right;
  }
  const comparison = compareValues(left, right);
  if (condition.operator === "lt") return comparison < 0;
  if (condition.operator === "lte") return comparison <= 0;
  if (condition.operator === "gt") return comparison > 0;
  return comparison >= 0;
}

function orderSpec(ordering: Ordering, ctx: RowContext): { value: unknown; direction: "asc" | "desc" } {
  if (isColumn(ordering)) {
    return { value: resolveValue(ordering, ctx), direction: "asc" };
  }
  if (isFileOrdering(ordering)) {
    return { value: resolveValue(ordering.value, ctx), direction: ordering.direction };
  }
  return { value: undefined, direction: "asc" };
}

/** Restore packed vector columns to their original string form on a row copy. */
function unpackVectorColumns(table: string, row: Row): Row {
  const vectorColumns = VECTOR_TEXT_COLUMNS[table];
  if (!vectorColumns) return row;
  for (const key of vectorColumns) {
    if (row[key] instanceof Float64Array) row[key] = unpackVectorValue(row[key]);
  }
  return row;
}

function projectRow(ctx: RowContext, projection?: Projection) {
  if (!projection) {
    // Unprojected selects are the compatibility surface (backup export,
    // mari-db raw reads, generic row consumers): they receive the original
    // string form. Projected selects keep the packed Float64Array — the fast
    // path memory recall reads (#5592).
    if (ctx.joined) {
      return Object.fromEntries(
        Object.entries(ctx.rows).map(([table, row]) => [table, unpackVectorColumns(table, cloneRow(row))]),
      );
    }
    return unpackVectorColumns(ctx.baseTable, cloneRow(ctx.rows[ctx.baseTable] ?? {}));
  }

  const output: Row = {};
  for (const [key, value] of Object.entries(projection)) {
    output[key] = resolveValue(value, ctx);
  }
  return output;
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

class FileTableStore {
  private tables = new Map<string, Row[]>();
  private dirtyTables = new Set<string>();
  /**
   * Pending shard keys (RAW keys, not encoded) per sharded table (#4708).
   * Parallel to dirtyTables — NEVER encoded into it: the transaction context's
   * table-name set doubles as the rollback-snapshot key set, and a synthetic
   * "messages/<id>" entry there would restore a phantom table over the real one.
   */
  private dirtyShards = new Map<string, Set<string>>();
  /** messageId -> chatId, so swipe writes resolve their shard in O(1) (#4708). */
  private messageShardIndex = new Map<string, string>();
  /** ENCODED shard filenames known on disk, so the flush never stats clean shards. */
  private knownShardFiles = new Map<string, Set<string>>();
  /**
   * ENCODED filenames of physical shard files found at load holding rows that
   * belong to OTHER shards. Logical-key dirtying alone never touches such a
   * file (the flush writes the rows' real shards and skips this one), so it
   * would reintroduce its stray rows on every startup. The next flush
   * rewrites each canonically or deletes it; cleared per table afterwards.
   */
  private staleShardFiles = new Map<string, Set<string>>();
  /**
   * Tables whose in-memory rows are the complete row set (#5592).
   * Today every table is fully resident from boot, so this always contains
   * every table and the flush's "dirty key with no rows means the shard was
   * emptied" inference below stays valid. A future partial-residency mode
   * (#5592) must remove evicted tables from this set BEFORE dropping
   * rows — the shard-deletion gate in saveShardedTable refuses to unlink files
   * for tables not in it, because "no resident rows" would no longer prove
   * "emptied by deletes". Any skipped key must then be re-queued as dirty so a
   * later flush resolves it once residency is restored.
   */
  private fullyResidentTables = new Set<string>(FILE_BACKED_TABLES.filter((table) => !LAZY_UNIT_TABLES.has(table)));
  /**
   * Chat units whose shards are resident across every lazy table (#5592). A unit loads whole — messages before message_swipes, mirroring
   * boot order — and never unloads in this phase. The unassigned pseudo-unit
   * is loaded at boot: orphan-row healing (reindexMovedMessages) requires the
   * orphan swipes resident, and the shard is pathological-tiny by design.
   */
  private loadedUnits = new Set<string>();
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
  private lazyDiscoveredShards = new Map<string, Set<string>>();
  /**
   * Physical shard files (encoded names) that hold MESSAGES rows belonging to
   * a different unit than the file itself, keyed by the OWNING unit (#5592). The eager loader saw misfiled rows because it
   * read every file; per-unit loading must know where a unit's strays
   * physically live, or a chatId/id-scoped query for the owning unit loads
   * only the unit's own file and the misfiled row stays invisible until its
   * host unit happens to load. Built during the boot harvest (which already
   * parses every messages shard) and consumed on the owning unit's load.
   */
  private messageStrayFilesByUnit = new Map<string, Set<string>>();
  /**
   * Shard files already read by loadShardFileSync, per table. Files load at
   * most once by design; this set makes that structural (a stray-holding file
   * can be reached via its own unit, another unit's transitive pull, a lease,
   * or the stray index) instead of relying on callers to dedup — a re-read
   * would spuriously stale-mark the file via the duplicate-drop path.
   */
  private loadedShardEncodings = new Map<string, Set<string>>();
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
  /** Last time an unbounded query needed a whole lazy table resident (see releaseIdleTableLeases). */
  private lastUnboundedLeaseUse = 0;
  /** One pending deferred flush that lets read-only loads and idle leases shrink memory too. */
  private residencyTrimTimer: ReturnType<typeof setTimeout> | null = null;
  private residencyTrimDue = 0;
  /** Running scanLazyTablesByChat calls, and whether a write moved a lazy row to another chat meanwhile. */
  private activeLazyScans = 0;
  private lazyScanRowMoved = false;
  private unitLastTouch = new Map<string, number>();
  /**
   * messageIds of swipes currently resolving to the unassigned shard. When
   * such a message is later INSERTED, its swipes silently regroup into the
   * chat's shard, so BOTH swipe files must be dirtied (see
   * reindexMovedMessages). Kept tiny — usually empty — so the check costs
   * nothing on the ordinary insert path.
   */
  private orphanSwipeMessageIds = new Set<string>();
  /** Manifest version read by the pre-migration gate; feeds the #4756 notice. */
  private preMigrationManifestVersion: number | null = null;
  /** Tables migrated monolith -> shards THIS boot; feeds the #4756 notice. */
  private migratedTables: string[] = [];
  /** Tables whose rows were rewritten into a new row format THIS boot (format 11: personas). */
  private convertedTables: string[] = [];
  private shardDirsCreated = new Set<string>();
  /** Monotonic per-table write counters (#4705); bumped in markDirty, never rolled back. */
  private tableWriteGenerations = new Map<string, number>();
  private backupRecoveredPaths = new Set<string>();
  /**
   * Last durable write per snapshot path (shards and manifest). A flush whose
   * serialized content matches, while the file on disk still has the recorded
   * size and mtime, skips the tmp + fsync + rename and the .bak refresh: a
   * dirty mark that changed nothing (an update that set the same values, a
   * re-marked shard) no longer rewrites a multi-megabyte chat.
   */
  private writtenFingerprints = new Map<string, WrittenFileFingerprint>();
  private dirty = false;
  private activeFlush: Promise<void> | null = null;
  private lastFlushError: unknown = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private safetyTimer: ReturnType<typeof setTimeout> | null = null;
  private beforeExitHandler: (() => void) | null = null;
  // Rollback state for the active transaction lives in this AsyncLocalStorage so
  // it is bound to the transaction's own async call path. Writes from other
  // async call paths wait for the transaction to finish and are therefore never
  // captured by (or reverted with) its rollback snapshots.
  private readonly txContext = new AsyncLocalStorage<FileTransactionContext>();
  /** Set inside readCommitted: rows() then hides the open transaction's uncommitted rows. */
  private readonly committedReadContext = new AsyncLocalStorage<true>();
  private transactionQueue: Promise<void> = Promise.resolve();
  private activeTransactionCount = 0;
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
  private quarantinedTables: QuarantinedStorageTable[] = [];
  private writerLease: ActiveStorageWriterLease | null = null;
  private writesClosed = false;
  private closePromise: Promise<void> | null = null;

  constructor(
    private readonly rootDir: string,
    private readonly testHooks?: FileNativeStoreTestHooks,
  ) {
    for (const table of FILE_BACKED_TABLES) {
      this.tables.set(table, []);
    }
  }

  private async acquireWriterLease() {
    const path = writerLeasePath(this.rootDir);
    const writerBootId = this.testHooks?.writerLeaseBootId ?? CURRENT_BOOT_ID;
    // Container PID reuse and Android's restricted process visibility can
    // make PID ownership uncertain. Reuse the kernel-owned socket proof,
    // scoped to this boot; Termux enables it only for its app-private HOME.
    const useLiveness =
      (process.platform === "linux" && process.env.MARINARA_DOCKER === "true") ||
      isTermuxPrivateHomeStorage(this.rootDir);
    const writerScopeId =
      this.testHooks?.writerLeaseScopeId ??
      (useLiveness && writerBootId ? sha256Hex(`marinara-writer-lease-boot\n${writerBootId}`) : null);
    const writerPidNamespace = this.testHooks?.writerLeasePidNamespace ?? CURRENT_PID_NAMESPACE;
    const writerHostId =
      this.testHooks?.writerLeaseHostId !== undefined ? this.testHooks.writerLeaseHostId : CURRENT_HOST_ID;
    const writerPlatform = this.testHooks?.writerLeasePlatform ?? process.platform;
    for (let attempt = 0; attempt < 10; attempt++) {
      const token = crypto.randomUUID();
      let created = false;
      try {
        mkdirSync(path, { mode: PRIVATE_DIRECTORY_MODE });
        created = true;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "EEXIST") {
          throw new StorageWriterLeaseError(`Could not acquire the storage writer lease at ${path}.`, {
            cause: err,
          });
        }
      }

      if (created) {
        const liveness = await startWriterLeaseLiveness(path, token, writerScopeId);
        try {
          const record: StorageWriterLeaseRecord = {
            version: writerBootId ? 4 : liveness ? 3 : 2,
            pid: process.pid,
            hostId: writerHostId,
            ...(liveness ? { scopeId: liveness.scopeId } : {}),
            ...(writerBootId ? { bootId: writerBootId } : {}),
            ...(writerPidNamespace ? { pidNamespace: writerPidNamespace } : {}),
            hostname: CURRENT_HOSTNAME,
            token,
            acquiredAt: new Date().toISOString(),
          };
          writeFileSync(writerLeaseOwnerPath(path), JSON.stringify(record, null, 2), {
            encoding: "utf8",
            flag: "wx",
            mode: PRIVATE_FILE_MODE,
          });
          this.writerLease = { path, token, liveness };
          return;
        } catch (err) {
          try {
            await stopWriterLeaseLiveness(liveness).catch(() => undefined);
          } finally {
            rmSync(path, { recursive: true, force: true });
          }
          throw new StorageWriterLeaseError(`Could not acquire the storage writer lease at ${path}.`, {
            cause: err,
          });
        }
      }

      let existing: ReturnType<typeof parseWriterLease>;
      try {
        existing = parseWriterLease(path);
      } catch (err) {
        if (err instanceof WriterLeasePendingError) {
          if (attempt < 9) {
            await sleep(WRITER_LEASE_RETRY_DELAY_MS);
            continue;
          }
          throw invalidWriterLeaseError(path, err);
        }
        throw err;
      }

      let staleReason: "boot" | "liveness" | "pid" | "pid-reused" | null = null;
      let pidOwner: ReturnType<typeof pidWasReused> = null;
      // Same-host proof, in order of strength: the recorded machine ID matches
      // ours; the storage is Termux's app-private HOME; or one side could not
      // identify its machine (the writer left hostId null, #5744, or this
      // process could not read its own ID, #7801) and the lease sits on
      // storage only this machine can mount. A lease that names a machine
      // other than our known one never qualifies for the storage-based proof.
      // On Windows that storage is a Fixed drive, and the lease must come from
      // a native Windows writer with our machine name (#7801).
      let hostProof: "host-id" | "termux-home" | "local-storage" | "windows-local-storage" | null = null;
      if (writerLeaseBelongsToCurrentHost(existing.record, writerHostId)) hostProof = "host-id";
      else if (isTermuxPrivateHomeStorage(this.rootDir)) hostProof = "termux-home";
      else if (existing.record.hostId === null || writerHostId === null) {
        const storageIsMachineLocal = this.testHooks?.writerLeaseStorageIsMachineLocal;
        if (writerPlatform === "win32" && storageIsMachineLocal === undefined) {
          if (
            writerLeaseWrittenByWindowsHere(existing.record) &&
            writerLeaseWindowsStorageIsMachineLocal(
              this.rootDir,
              this.testHooks?.writerLeaseRealpath,
              this.testHooks?.writerLeaseDriveType,
            )
          ) {
            hostProof = "windows-local-storage";
          }
        } else if (storageIsMachineLocal ?? writerLeaseStorageIsMachineLocal(this.rootDir)) {
          hostProof = "local-storage";
        }
      }
      const sameHost = hostProof !== null;
      // A machine-ID or Termux proof comes from a native process, so it shares
      // our PID namespace. The storage-based proof also covers sibling
      // containers on this host, whose PIDs are invisible to each other, so
      // the PID checks below additionally require the lease to record our own
      // namespace; older or foreign-namespace records rely on the boot and
      // liveness proofs alone (#5744). Windows has no PID namespaces, and its
      // storage proof accepts only native Windows writers, so there the PID
      // checks apply directly (#7801).
      const pidProofUsable =
        hostProof !== "local-storage" ||
        (writerPidNamespace !== null && existing.record.pidNamespace === writerPidNamespace);
      if (
        existing.record.version === 4 &&
        sameHost &&
        writerBootId &&
        !writerLeaseBootIdsMatch(existing.record.bootId, writerBootId, writerPlatform)
      ) {
        staleReason = "boot";
      } else if (existing.record.version === 3 || (existing.record.version === 4 && existing.record.scopeId)) {
        // A socket refusal is proof only within the same host kernel. Shared
        // network storage may expose the socket path to a different machine.
        if (
          writerScopeId &&
          existing.record.scopeId === writerScopeId &&
          (await probeWriterLeaseLiveness(path, existing.record.token)) === "stale"
        ) {
          staleReason = "liveness";
        }
      } else if (sameHost && pidProofUsable) {
        if (pidDefinitelyExited(existing.record.pid)) staleReason = "pid";
        // On the Windows storage proof a live PID keeps the lease even if it
        // may have been reused (#7801), unless it now runs a different program.
        else {
          pidOwner = pidWasReused(existing.record, { programOnly: hostProof === "windows-local-storage" });
          if (pidOwner) staleReason = "pid-reused";
        }
      }
      if (!staleReason) {
        throw new StorageWriterLeaseError(
          `Another Marinara Engine process (PID ${existing.record.pid}, host ${existing.record.hostname}) may be using ${this.rootDir}. ` +
            `Close it before retrying. If it no longer exists, verify every process is stopped and remove only ${path}.`,
        );
      }

      const stalePath = `${path}.stale-${token}`;
      try {
        renameSync(path, stalePath);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") continue;
        throw new StorageWriterLeaseError(`Could not safely reclaim the exited writer's lease at ${path}.`, {
          cause: err,
        });
      }
      let moved: ReturnType<typeof parseWriterLease>;
      try {
        moved = parseWriterLease(stalePath);
      } catch (err) {
        if (!existsSync(path)) renameSync(stalePath, path);
        throw err;
      }
      if (moved.raw !== existing.raw || moved.record.token !== existing.record.token) {
        if (!existsSync(path)) renameSync(stalePath, path);
        throw new StorageWriterLeaseError(`The storage writer lease at ${path} changed during stale recovery.`);
      }
      rmSync(stalePath, { recursive: true });
      logger.warn(
        { previousPid: existing.record.pid, path, staleReason, pidOwner, hostProof },
        staleReason === "boot"
          ? "[file-storage] Reclaimed the writer lease after detecting that the previous owner belonged to an earlier boot."
          : staleReason === "liveness"
            ? "[file-storage] Reclaimed the writer lease after confirming the previous owner was no longer listening."
            : pidOwner === "newer"
              ? "[file-storage] Reclaimed the writer lease after confirming its recorded PID belongs to a newer process."
              : pidOwner === "other-program"
                ? "[file-storage] Reclaimed the writer lease after confirming its recorded PID now runs a different program."
                : "[file-storage] Reclaimed the writer lease after confirming its same-host PID exited.",
      );
    }
    throw new StorageWriterLeaseError(`The storage writer lease at ${path} changed repeatedly; retry startup.`);
  }

  private async releaseWriterLease() {
    const active = this.writerLease;
    if (!active) return;
    await stopWriterLeaseLiveness(active.liveness);
    if (!existsSync(active.path)) {
      logger.warn({ path: active.path }, "[file-storage] The writer lease was already removed.");
      this.writerLease = null;
      return;
    }
    let current: ReturnType<typeof parseWriterLease>;
    try {
      current = parseWriterLease(active.path);
    } catch (err) {
      if (err instanceof WriterLeasePendingError) throw invalidWriterLeaseError(active.path, err);
      throw err;
    }
    if (current.record.token !== active.token) {
      throw new StorageWriterLeaseError(`The storage writer lease at ${active.path} belongs to another process.`);
    }
    const releasedPath = `${active.path}.released-${active.token}`;
    try {
      renameSync(active.path, releasedPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        this.writerLease = null;
        return;
      }
      throw err;
    }
    let moved: ReturnType<typeof parseWriterLease>;
    try {
      moved = parseWriterLease(releasedPath);
    } catch (err) {
      if (!existsSync(active.path)) renameSync(releasedPath, active.path);
      throw err;
    }
    if (moved.record.token !== active.token) {
      if (!existsSync(active.path)) renameSync(releasedPath, active.path);
      throw new StorageWriterLeaseError(`The storage writer lease at ${active.path} changed during release.`);
    }
    rmSync(releasedPath, { recursive: true });
    this.writerLease = null;
  }

  async initialize() {
    // Structural soundness gate for the lazy tier (#5592): per-unit
    // uniqueness validation is only complete for constraints whose scope is
    // covered by the loaded units — which holds for primary keys (per-row)
    // but NOT for declared uniqueBy constraints, whose scope is the whole
    // table. Every lazy table is PK-only today; adding one with uniqueBy
    // would let cross-unit violations slip past assertUniqueRow silently, so
    // refuse to boot rather than corrupt quietly.
    for (const table of LAZY_UNIT_TABLES) {
      const meta = getMeta(table);
      if (meta.uniqueConstraints.length > 0) {
        throw new Error(
          `[file-storage] Lazy unit table ${table} declares uniqueBy constraints; ` +
            `per-unit loading cannot enforce table-wide uniqueness. Remove it from LAZY_UNIT_TABLES.`,
        );
      }
    }
    mkdirSync(this.rootDir, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    await this.acquireWriterLease();
    try {
      hardenPrivateStorageTree(this.rootDir);

      // Refuse newer-format data BEFORE any migration side effect: the
      // migration renames monoliths and writes shard files, which must never
      // happen in a directory this build cannot read (#4708).
      this.assertStorageFormatSupported();

      await this.migrateShardedTables();

      if (fileStoreManifestExists(this.rootDir) || tableSnapshotsExist(this.rootDir)) {
        await this.loadFileSnapshots();
      }

      // Format 12 (#10015): fold the loaded legacy persona tables into the character tables.
      await this.mergeLegacyPersonaTables();

      // AFTER the load (the row must land in the loaded table) and BEFORE the
      // startup flush persists it alongside the migrated shards.
      this.recordMigrationNotice();

      if (this.dirty || this.dirtyTables.size > 0) {
        await this.flush(true);
      }

      this.installAutosave();
      logger.info(`[file-storage] Using file-native storage at ${this.rootDir}`);
    } catch (err) {
      // A failed start (a merge flush, say) must not write after the lease is gone: close writes, drop the
      // pending timers, and publish closePromise first, so a debounced flush waiting on the failed one joins
      // this cleanup instead of retrying. Then drain any flush still running and release the lease.
      this.writesClosed = true;
      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
      }
      if (this.residencyTrimTimer) {
        clearTimeout(this.residencyTrimTimer);
        this.residencyTrimTimer = null;
      }
      const cleanup = (async () => {
        while (this.activeFlush) await this.activeFlush;
        await this.releaseWriterLease();
      })();
      this.closePromise = cleanup.catch(() => undefined);
      try {
        await cleanup;
      } catch (releaseError) {
        throw new AggregateError([err, releaseError], "Storage initialization and writer-lease cleanup failed");
      }
      throw err;
    }
  }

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

  /**
   * One-way monolith -> per-chat-shard migration (#4708), classified per
   * table into five states. The renamed `.pre-shard` files ARE the automatic
   * backup: preserved byte-for-byte, exactly once, never auto-deleted. A
   * sentinel file makes crash-recovery decidable — without it, "monolith and
   * shards both exist" is ambiguous between a crashed migration (monolith
   * authoritative) and a downgrade artifact (shards authoritative, monolith
   * quarantined, NEVER merged: the two sides forked and any merge order is a
   * guess).
   */
  private async migrateShardedTables() {
    // Message id -> chatId mapping for grouping swipes. Populated by the
    // messages migration when it runs this boot; rebuilt from the already-
    // migrated message shards when only the swipes migration remains (a crash
    // exactly between the two tables).
    const migrationIndex = new Map<string, string>();
    let expectedTableCounts: Record<string, number> = {};
    try {
      expectedTableCounts =
        parseJsonFile<TableSnapshotManifest | null>(manifestPath(this.rootDir), null).value?.tables ?? {};
    } catch {
      // The full loader reports manifest corruption later. Recovery here is
      // intentionally limited to a trustworthy positive row count.
    }
    // One check for every monolith still on disk, before the first table moves: refusing a later
    // table after an earlier one migrated would leave a half-sharded directory under the old
    // manifest version, which an older build's downgrade guard still accepts.
    const pendingMonolithBytes = SHARDED_TABLES.reduce((sum, table) => {
      const path = tableFilePath(this.rootDir, table);
      return sum + existingFileBytes(path, `${path}.bak`);
    }, 0);
    if (pendingMonolithBytes > 0) {
      assertFreeSpaceForMigration(this.rootDir, pendingMonolithBytes, "the table layout");
    }
    for (const table of SHARDED_TABLES) {
      const monolithPath = tableFilePath(this.rootDir, table);
      const monolithBak = `${monolithPath}.bak`;
      let monolithPresent = existsSync(monolithPath) || existsSync(monolithBak);
      const dir = shardDirPath(this.rootDir, table);
      const shardDirPresent = existsSync(dir);
      const sentinelPath = join(dir, SHARD_MIGRATION_SENTINEL);
      const sentinelPresent = shardDirPresent && existsSync(sentinelPath);
      const shardPrimaries = shardDirPresent
        ? discoverShardPrimaries(
            (() => {
              try {
                return readdirSync(dir);
              } catch {
                return [] as string[];
              }
            })(),
          )
        : [];
      const manifestRowCount = expectedTableCounts[table];
      const expectedRowCount =
        typeof manifestRowCount === "number" && Number.isSafeInteger(manifestRowCount) && manifestRowCount > 0
          ? manifestRowCount
          : 0;

      // A copied/restored profile can retain the byte-for-byte pre-shard
      // backup while losing the shard directory itself. Recover only when the
      // manifest proves rows are expected and there are zero shard files;
      // partial shard sets are ambiguous and must never be auto-merged.
      if (!monolithPresent && shardPrimaries.length === 0 && expectedRowCount > 0) {
        const preservedSource = [`${monolithPath}.pre-shard`, `${monolithBak}.pre-shard`].find((path) =>
          existsSync(path),
        );
        if (preservedSource) {
          await copyFile(preservedSource, monolithPath);
          if (process.platform !== "win32") await chmod(monolithPath, PRIVATE_FILE_MODE);
          monolithPresent = true;
          logger.warn(
            "[file-storage] Restoring %s from its preserved pre-shard backup because the manifest expects %d rows but no shard files exist",
            table,
            expectedRowCount,
          );
        }
      }

      if (!monolithPresent) {
        if (sentinelPresent) {
          // The renames completed but the crash hit before the sentinel was
          // removed — the shards are complete.
          await unlink(sentinelPath).catch(() => undefined);
        }
        if (table === "messages" && shardDirPresent && this.swipesMigrationPending()) {
          // Keep the index available ONLY when the swipes migration still has
          // to run this boot (a crash exactly between the two tables). On a
          // normal sharded boot this would re-read every message shard that
          // loadFileSnapshots is about to read anyway, doubling startup work.
          this.buildMigrationIndexFromShards(dir, migrationIndex);
        }
        continue; // fresh install or normal sharded boot
      }

      if (shardDirPresent) {
        // "Downgrade artifact" requires ACTUAL shard data. The migration
        // itself creates monolith+dir with no sentinel for one syscall
        // (mkdir before the sentinel write) — a crash there must classify as
        // a crashed migration, or the monolith would be quarantined in favor
        // of an EMPTY shard dir.
        const hasShardData = shardPrimaries.length > 0;
        if (sentinelPresent || !hasShardData) {
          logger.warn(
            "[file-storage] A previous %s shard migration did not complete; retrying from the untouched monolith",
            table,
          );
          // Remove only the incomplete migration artifacts (shard data files,
          // their .bak/.tmp companions, and the sentinel). Quarantine files
          // (.corrupt-*) in this directory are user-recovery data the store
          // never deletes on its own — a blanket rmSync would break that.
          let leftovers: string[] = [];
          try {
            leftovers = readdirSync(dir);
          } catch {
            /* dir vanished — nothing to clean */
          }
          for (const name of leftovers) {
            if (
              isShardDataFileName(name) ||
              name.endsWith(".json.bak") ||
              name.includes(".tmp-") ||
              name === SHARD_MIGRATION_SENTINEL
            ) {
              rmSync(join(dir, name), { force: true });
            }
          }
        } else {
          // Downgrade artifact: a pre-shard build recreated a monolith while
          // the shards kept living. The shards are authoritative.
          const stamp = new Date().toISOString().replace(/[:.]/g, "-");
          const files: Array<{ from: string; to: string }> = [];
          for (const path of [monolithPath, monolithBak]) {
            if (!existsSync(path)) continue;
            const to = `${path}.post-downgrade-${stamp}`;
            await rename(path, to);
            files.push({ from: path, to });
          }
          this.quarantinedTables.push({ table, files });
          logger.error(
            { table, files },
            "[file-storage] Found a %s monolith alongside shards (written by an older build after the shard " +
              "migration). The shards are authoritative; the conflicting monolith was quarantined, never merged. " +
              "Recover any rows it holds manually if needed.",
            table,
          );
          if (table === "messages" && this.swipesMigrationPending()) {
            this.buildMigrationIndexFromShards(shardDirPath(this.rootDir, table), migrationIndex);
          }
          continue;
        }
      }

      await this.migrateMonolithToShards(table, monolithPath, monolithBak, dir, sentinelPath, migrationIndex);
    }
  }

  /**
   * True while the message_swipes monolith (or its .bak) is still on disk —
   * the only state in which the swipes migration can run this boot and need
   * the messageId -> chatId index. SHARDED_TABLES orders messages first, so
   * nothing has consumed the monolith yet when this is checked.
   */
  private swipesMigrationPending() {
    const swipesMonolith = tableFilePath(this.rootDir, "message_swipes");
    return existsSync(swipesMonolith) || existsSync(`${swipesMonolith}.bak`);
  }

  /** Rebuilds the messageId -> chatId migration index from existing shard files. */
  private buildMigrationIndexFromShards(dir: string, index: Map<string, string>) {
    let entries: string[] = [];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const fileName of discoverShardPrimaries(entries)) {
      for (const candidate of [join(dir, fileName), join(dir, `${fileName}.bak`)]) {
        try {
          const rows = JSON.parse(readFileSync(candidate, "utf8"));
          if (!Array.isArray(rows)) break;
          for (const row of rows) {
            if (isRowRecord(row) && typeof row.id === "string" && typeof row.chatId === "string") {
              index.set(row.id, row.chatId);
            }
          }
          break;
        } catch {
          /* try the .bak; fully unreadable shards are handled by the load pipeline */
        }
      }
    }
  }

  private async migrateMonolithToShards(
    table: string,
    monolithPath: string,
    monolithBak: string,
    dir: string,
    sentinelPath: string,
    migrationIndex: Map<string, string>,
  ) {
    const meta = getMeta(table);
    // The shards hold the monolith's rows again; they are new files, so atomicWriteFile writes no
    // .bak beside them, and the monolith itself is only renamed. Checked before the sentinel: a
    // refusal leaves the directory exactly as it was. The exact check, per shard file, follows
    // once the rows are grouped.
    const monolithBytes = existingFileBytes(monolithPath, monolithBak);
    assertFreeSpaceForMigration(this.rootDir, monolithBytes, `the ${table} table`);
    mkdirSync(dir, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    await writeFile(sentinelPath, new Date().toISOString(), { encoding: "utf8", mode: PRIVATE_FILE_MODE });

    // The monolith loads through the exact pipeline the flat loader uses, so
    // .bak recovery, malformed-row quarantine, and normalizeRow all apply.
    const {
      value: rows,
      recoveredFromBackup,
      recoveredFromFallback,
      unreadablePaths,
    } = parseJsonFile<Row[]>(monolithPath, [], Array.isArray);
    if (recoveredFromFallback && unreadablePaths.length > 0) {
      // Neither the monolith nor its backup was usable (unparseable, or a
      // valid-JSON non-array root — #5601). Quarantine them BEFORE the empty
      // shard set lands: the tail rename would otherwise file corrupt bytes
      // under the innocuous .pre-shard name and the table would come up
      // empty with no signal to the user about why.
      const files = await quarantineUnrecoverableFiles(unreadablePaths, `table ${table} monolith`);
      if (files.length > 0) this.quarantinedTables.push({ table, files });
      logger.error(
        { table, files: files.map((file) => file.to) },
        "[file-storage] Monolith for %s was unrecoverable from primary and backup; quarantined the corrupt files and sharded an empty table. Preserved files require manual recovery.",
        table,
      );
    }
    const parsedRows = Array.isArray(rows) ? rows : [];
    const source = parsedRows.filter(isRowRecord);
    const malformedRowCount = parsedRows.length - source.length;
    if (malformedRowCount > 0) {
      const sourcePath = recoveredFromBackup && existsSync(monolithBak) ? monolithBak : monolithPath;
      const files = await preserveMalformedRowSource(sourcePath, table);
      if (files.length > 0) this.quarantinedTables.push({ table, files });
      logger.error(
        { table, malformedRowCount },
        "[file-storage] Skipped malformed rows while sharding %s; the source file is preserved for manual recovery.",
        table,
      );
    }
    const normalized = source.map((row) => normalizeRow(meta, migrateFileBackedRow(table, row)));

    const rowsByShard = new Map<string, Row[]>();
    for (const row of normalized) {
      // Migration-time twin of shardKeyForRow: it runs BEFORE the load builds
      // messageShardIndex, so swipes resolve through the migrationIndex the
      // messages pass populated instead.
      let key: string;
      if (table === "message_swipes") {
        key = migrationIndex.get(row.messageId) ?? UNASSIGNED_SHARD_KEY;
      } else {
        const value = row[getFileTableShardStrategy(table as FileBackedTable).column];
        key = typeof value === "string" && value ? value : UNASSIGNED_SHARD_KEY;
        if (table === "messages" && typeof row.id === "string" && typeof row.chatId === "string") {
          // Canonical key, never "": swipes must resolve to the same raw key
          // their parent grouped under.
          migrationIndex.set(row.id, key);
        }
      }
      const bucket = rowsByShard.get(key);
      if (bucket) bucket.push(row);
      else rowsByShard.set(key, [row]);
    }
    // Every shard file takes at least one disk block, so many small rows can need far more than
    // the monolith's own size. Refuse before any shard write, and take back the
    // sentinel and the empty directory this call made, so the next start begins from scratch.
    try {
      assertFreeSpaceForMigration(
        this.rootDir,
        monolithBytes + rowsByShard.size * MIGRATION_SHARD_FILE_MIN_BYTES,
        `the ${table} table`,
      );
    } catch (error) {
      rmSync(sentinelPath, { force: true });
      try {
        // Only the empty directory this call made; never anything that landed in it.
        if (readdirSync(dir).length === 0) rmSync(dir, { recursive: true });
      } catch {
        // Not empty or already gone: the sentinel-less directory is harmless to the next start.
      }
      throw error;
    }
    // Persona rows were converted to the format-11 card above. As on the sharded path, raise the
    // manifest first so a crash before the flush can't leave them under a manifest an older build
    // accepts. The untouched monolith becomes `.pre-shard` below, so no `.pre-v11` copy is needed.
    // Raised to 11, the shape of the rows written here, not to 12: the format-12 merge raises again
    // only after its collision check, so a blocked merge still leaves a directory format 11 opens.
    if (table === "personas" && normalized.length > 0) await this.raiseManifestVersionBeforeRewrite(11);
    if (
      table === "personas" &&
      source.some((row) => fileBackedRowNeedsMigration(table, row)) &&
      !this.convertedTables.includes(table)
    ) {
      this.convertedTables.push(table);
    }
    for (const [key, shardRows] of rowsByShard) {
      await atomicWriteFile(
        shardFilePath(this.rootDir, table, encodeShardKey(key)),
        serializeTableRows(table, shardRows),
        {
          refreshBackup: true,
        },
      );
    }

    // Only after EVERY shard write: rename the monolith and its .bak aside.
    // The .bak rename is the whole point — the store's fallback loader would
    // otherwise let a downgraded build silently resurrect stale history. The
    // renamed files are the user's automatic pre-migration backup.
    // ORDER MATTERS: the .bak goes first. A crash between the renames then
    // leaves the FRESH primary discoverable for the retry; the reverse order
    // would leave only the one-flush-stale .bak, and the retry would rebuild
    // the shards from it — silently losing the newest messages.
    for (const path of [monolithBak, monolithPath]) {
      if (!existsSync(path)) continue;
      // Never clobber an existing .pre-shard: a later re-migration (after an
      // unshard round trip) would otherwise silently replace the pristine
      // pre-migration original with a rebuilt monolith — the docs promise
      // these files are never deleted by the Engine. Subsequent copies get
      // the timestamped form, matching the .post-downgrade-/.post-unshard-
      // convention.
      const preferred = `${path}.pre-shard`;
      const target = existsSync(preferred) ? `${preferred}-${corruptionTimestamp()}` : preferred;
      await rename(path, target);
    }
    await unlink(sentinelPath).catch(() => undefined);
    // Land the current-version manifest on the next flush.
    this.dirty = true;
    this.migratedTables.push(table);
    logger.info(
      "[file-storage] Sharded %s: %d rows into %d ownership files (originals preserved as .pre-shard)",
      table,
      normalized.length,
      rowsByShard.size,
    );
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
      // Re-merge healing marks created by lazy unit loads inside the
      // transaction (#5606): the loads' rows survive the rollback (the
      // snapshot mirror), and their stale-file marks were never rolled back
      // — restoring the pre-tx dirty maps alone would strand those marks
      // without their paired dirty keys, letting the next flush rewrite a
      // stray-holding file canonically while the strays' own shard is
      // skipped as clean, erasing their only on-disk copy.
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

  private async waitForTransactions(): Promise<void> {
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
   * Snapshot a table's current rows the first time the active transaction mutates
   * it, so a rollback can restore just that table. No-op outside a transaction
   * context (so concurrent non-transactional writes are not captured) or after
   * the table has already been snapshotted this transaction. Must be called
   * BEFORE the in-place mutation so the snapshot captures the pre-mutation state.
   */
  /**
   * Mirrors a LOAD-created healing mark into the active transaction so a
   * rollback can re-merge it (#5606) — see FileTransactionContext.
   */
  /**
   * The transaction context a LOAD-side effect must mirror into: the caller's
   * own (in-context loads) or the active transaction's (loads performed by a
   * concurrent request while a transaction is open, #5651).
   */
  private loadEffectTransactionContext(): FileTransactionContext | null {
    return this.txContext.getStore() ?? (this.activeTransactionCount > 0 ? this.activeTransactionContext : null);
  }

  private recordLoadHealMarks(table: string, keys?: Iterable<string>) {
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
  ): SelectFromBuilder<TProjection> {
    return {
      from: (table) => new SelectQuery(this, getMeta(table), projection) as never,
    };
  }

  /**
   * Single-table WHERE evaluation shared by count() and the no-join select path
   * (#5592). One RowContext is reused across the whole scan: the
   * evaluator reads it synchronously and never retains the reference, so
   * per-row context allocation — previously two objects for EVERY row of the
   * table before any filtering — only happens for rows that match, in the
   * callers that need real contexts downstream.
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
    let count = 0;
    for (const _row of this.matchingRows(meta, condition)) count += 1;
    return count;
  }

  insert(table: Table): InsertBuilder {
    const meta = getMeta(table);
    return {
      values: (rows) => {
        // Without `set`, a conflicting row is skipped and the existing row kept.
        const runInsert = (onConflict?: { target: unknown; set?: Row }) =>
          executable(async () => {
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
            // Pointer copy, not per-row clones (#5592): row objects
            // are immutable once installed — every mutation path REPLACES a
            // row — so sharing them between the old and new arrays is safe,
            // and the old O(rows) object-clone per insert was the largest
            // remaining per-write allocation spike on big tables (#4730).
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
                  candidate[column?.key ?? key] = resolveValue(value, ctx);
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
          executable(async () => {
            await this.waitForWritableTurn();
            this.assertWritable();
            this.ensureQueryScopeLoaded(meta, condition);
            const target = this.rows(meta.name);
            const changedIndexes: number[] = [];
            const nextRows = target.map((row, index) => {
              const ctx = this.contextForRow(meta, row);
              if (!evaluateCondition(condition, ctx)) return row;
              const candidate = cloneRow(row);
              for (const [key, value] of Object.entries(patch)) {
                const column = meta.byKey.get(key) ?? meta.byDbName.get(key);
                candidate[column?.key ?? key] = resolveValue(value, ctx);
              }
              changedIndexes.push(index);
              return candidate;
            });
            if (changedIndexes.length > 0) {
              assertUniqueChangedRows(meta, nextRows, changedIndexes);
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
      executable(async () => {
        await this.waitForWritableTurn();
        this.assertWritable();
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
    // out resumes on a one-hop microtask chain, while this flush's wake from
    // waitForTransactions is two-hop: the queued transaction can activate
    // BEFORE this continuation runs. The pendingTransactionFlush handoff
    // rescues that ordering while the store is open (the finally starts a
    // flush that installs activeFlush synchronously), but the handoff is
    // deliberately skipped once writesClosed — a check-once wait here then
    // ran saveFileSnapshots concurrently with the freshly activated
    // transaction's callback during shutdown, persisting uncommitted rows
    // whose dirty marks the rollback erased.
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
    this.dirty = false;
    // Snapshot the dirty set and reset it BEFORE the async write. saveFileSnapshots
    // now yields the event loop, so a markDirty() that interleaves during the I/O
    // must be recorded for the NEXT flush instead of being erased by a post-await
    // clear() — the synchronous version had a zero-width window here.
    const dirtyTables = this.dirtyTables;
    this.dirtyTables = new Set();
    const dirtyShards = this.dirtyShards;
    this.dirtyShards = new Map();
    // The stale-file marks are captured IN THE SAME swap as the dirty keys
    // (#5592): every stale mark is created in the same synchronous
    // block that dirties the marked file's re-homed row keys, so a flush that
    // sees the mark is guaranteed to also see those keys and write the rows'
    // canonical shards BEFORE the stale file is unlinked. Reading the live
    // map from inside saveShardedTable instead let a lazy unit load — which
    // can run during this flush's own awaited writes — add a mark whose
    // paired dirty keys this flush never captured, and the stale-cleanup pass
    // then deleted a freshly loaded shard file (and its .bak) while its rows
    // existed only in memory.
    const staleShards = this.staleShardFiles;
    this.staleShardFiles = new Map();
    // Same capture rule for the backup-recovery markers: a lazy unit load
    // during this flush's awaited writes can recover a shard from .bak and
    // mark its corrupt primary. The old whole-set clear() at the end of
    // saveFileSnapshots would destroy that mark before the shard was ever
    // written, and the NEXT flush would then refresh the valid .bak from the
    // still-corrupt primary — leaving no usable recovery source if the
    // healing write failed. Marks travel with the batch that consumes them.
    const recoveredPaths = this.backupRecoveredPaths;
    this.backupRecoveredPaths = new Set();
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

  close() {
    if (this.closePromise) return this.closePromise;
    this.writesClosed = true;
    this.closePromise = this.finishClose();
    return this.closePromise;
  }

  private async finishClose() {
    if (this.residencyTrimTimer) {
      clearTimeout(this.residencyTrimTimer);
      this.residencyTrimTimer = null;
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.safetyTimer) {
      clearInterval(this.safetyTimer);
      this.safetyTimer = null;
    }
    if (this.beforeExitHandler) {
      process.off("beforeExit", this.beforeExitHandler);
      this.beforeExitHandler = null;
    }
    try {
      await this.transactionQueue;
      if (this.activeFlush) await this.activeFlush;
      while (this.dirty || this.dirtyTables.size > 0) {
        await this.flush(true, false, true);
        if (this.lastFlushError) throw this.lastFlushError;
      }
    } catch (err) {
      try {
        await this.releaseWriterLease();
      } catch (releaseError) {
        throw new AggregateError([err, releaseError], "Storage shutdown and writer-lease release both failed");
      }
      throw err;
    }
    await this.releaseWriterLease();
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
   * Known constraint: the registries this writes (tableMetasByName,
   * FILE_BACKED_TABLE_SET, SHARDED_TABLE_SET) are process-global, as the
   * Engine's own table metadata already is. A registered name therefore
   * outlives the store that registered it, so a later store built in the same
   * process — a different storage directory, say — sees the name at boot and
   * loads it from its own directory, finding nothing. That degrades to an
   * empty table rather than to corruption or a cross-directory read, and
   * production runs one store per process, so it is accepted here rather than
   * threading instance-scoped registries through getMeta and every lookup that
   * calls it. Tests that construct more than one store must use distinct table
   * names, or a name registered by an earlier case makes a later one pass
   * without exercising this method at all. Per-instance registries are the
   * correct fix if the Engine ever runs several stores at once.
   */
  registerTables(tables: readonly unknown[]) {
    for (const candidate of tables) {
      if (!isFileTable(candidate)) {
        logger.warn("[file-storage] Ignored a package table registration that is not a file table definition.");
        continue;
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
        continue;
      }
      // The one non-negotiable check. tableFilePath/shardDirPath join this name
      // straight into the storage tree with no sanitisation; that was safe only
      // while every name came from the Engine's own hardcoded allowlist. A
      // package-supplied "../../.ssh/authorized_keys" would otherwise be a write
      // primitive outside the data directory.
      const rejection = fileBackedTableNameRejection(name);
      if (rejection) {
        logger.error({ table: name }, "[file-storage] Rejected package table registration: %s", rejection);
        continue;
      }
      if (tableMetasByName.has(name)) {
        // Idempotent by design (re-registration on package reload) and a hard
        // shadowing guard: the first definition of a name — always the Engine's
        // own, since those are built at module load — keeps the name. Silently
        // redefining it would repoint live queries at foreign column metadata.
        const existing = tableMetasByName.get(name)!;
        if (existing.table !== candidate) {
          logger.warn(
            { table: name },
            "[file-storage] A table named %s is already registered; keeping the existing definition.",
            name,
          );
        }
        continue;
      }
      let meta: TableMeta;
      try {
        meta = buildFileTableMetadata(candidate, name);
      } catch (err) {
        logger.error(err, "[file-storage] Package table %s has invalid metadata and was not registered.", name);
        continue;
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
        continue;
      }

      tableMetasByObject.set(candidate, meta);
      tableMetasByName.set(name, meta);
      for (const column of meta.columns) columnMetasByObject.set(column.column, column);
      fileBackedTables.push(name);
      FILE_BACKED_TABLE_SET.add(name);
      SHARDED_TABLE_SET.add(name);
      // Never lazy: the lazy tier is keyed on chat units, which a package table
      // has no part in. Fully resident is also what saveShardedTable's
      // shard-deletion gate requires before it will unlink an emptied shard.
      this.fullyResidentTables.add(name);
      this.tables.set(name, this.loadRegisteredTableRows(meta));
      logger.info(
        { table: name, rows: this.tables.get(name)?.length ?? 0 },
        "[file-storage] Registered package table.",
      );
    }
  }

  /**
   * Reads a newly registered table's existing shards. Deliberately thinner than
   * the boot loader: the self-heal machinery there (re-home detection, duplicate
   * arbitration, malformed-row quarantine) exists to repair histories of format
   * migrations and interrupted flushes that a table the Engine has never written
   * cannot have. Corrupt-file recovery still applies, because that comes from
   * parseJsonFile and applies to any file on disk.
   */
  private loadRegisteredTableRows(meta: TableMeta): Row[] {
    const dir = shardDirPath(this.rootDir, meta.name);
    let entries: string[] = [];
    try {
      entries = readdirSync(dir);
    } catch {
      return []; // no shard dir yet — first run with this package installed
    }
    const known = new Set<string>();
    const rows: Row[] = [];
    const recoveredKeys = new Set<string>();
    const staleFiles = new Set<string>();
    for (const fileName of discoverShardPrimaries(entries)) {
      const encoded = fileName.slice(0, -".json".length);
      const path = join(dir, fileName);
      const { value, recoveredFromBackup, recoveredFromFallback, unreadablePaths } = parseJsonFile<Row[]>(
        path,
        [],
        Array.isArray,
      );
      const usable = (Array.isArray(value) ? value : []).filter(isRowRecord);
      const skipped = (Array.isArray(value) ? value.length : 0) - usable.length;
      const normalized = usable.map((row) => normalizeRow(meta, row));
      // Neither primary nor backup could be read. The rows are gone either way,
      // so the only remaining question is whether the bytes survive for someone
      // to inspect — quarantine MOVES them aside, which also stops the next
      // flush from overwriting the evidence. Must happen before the repair
      // marks below: a file that has been moved away needs neither.
      let quarantinedAway = false;
      if (recoveredFromFallback && unreadablePaths.length > 0) {
        const files = quarantineUnrecoverableFilesSync(unreadablePaths, `table ${meta.name} shard ${encoded}`);
        if (files.length > 0) {
          this.quarantinedTables.push({ table: meta.name, files });
          quarantinedAway = files.some((file) => file.from === path);
          logger.error(
            { table: meta.name, shard: encoded, files },
            "[file-storage] Shard was unrecoverable from primary and backup; quarantined corrupt files. Preserved files require manual recovery.",
          );
        }
      }
      if (recoveredFromBackup || recoveredFromFallback || skipped > 0) {
        // Same self-heal contract the boot loader honours: the in-memory rows
        // are now the good copy, so rewrite this shard from memory on the next
        // flush, with .bak refresh suppressed for that write so a corrupt
        // primary is never copied over the recovery source.
        this.backupRecoveredPaths.add(path);
        this.dirty = true;
        this.dirtyTables.add(meta.name);
        for (const row of normalized) recoveredKeys.add(this.shardKeyForRow(meta.name, row));
        // A shard that recovered to NO usable rows yields no key to dirty, and a
        // flush only visits shards by key — so the corrupt pair would survive
        // every boot, be re-recovered, and re-log forever. Mark the physical
        // FILE stale instead, exactly as the boot loader does for a primary
        // recovered from a valid-but-empty backup: the flush then deletes it
        // (zero-row shards are deleted by design) or rewrites it canonically.
        if (normalized.length === 0 && !quarantinedAway) staleFiles.add(encoded);
      }
      if (skipped > 0) {
        // The next flush rewrites this shard from the normalized rows, so the
        // malformed entries are about to be overwritten. Copy the source aside
        // first, exactly as the boot loader does: without a readable .bak there
        // is otherwise no copy of the dropped package data left anywhere.
        const sourcePath = recoveredFromBackup && existsSync(`${path}.bak`) ? `${path}.bak` : path;
        const files = preserveMalformedRowSourceSync(sourcePath, meta.name);
        if (files.length > 0) this.quarantinedTables.push({ table: meta.name, files });
        logger.warn(
          { table: meta.name, shard: fileName, skipped, preservedFiles: files.map((file) => file.to) },
          "[file-storage] Skipped malformed rows in a package table shard and preserved the source file.",
        );
      }
      rows.push(...normalized);
      // Known only when the primary actually sits on disk, same rule as the
      // boot loader: counting a quarantined shard would report a phantom file.
      if (!quarantinedAway && existsSync(path)) known.add(encoded);
    }
    this.knownShardFiles.set(meta.name, known);
    if (entries.length > 0) this.shardDirsCreated.add(meta.name);
    if (recoveredKeys.size > 0) {
      const dirty = this.dirtyShards.get(meta.name) ?? new Set<string>();
      for (const key of recoveredKeys) dirty.add(key);
      this.dirtyShards.set(meta.name, dirty);
    }
    if (staleFiles.size > 0) {
      const stale = this.staleShardFiles.get(meta.name) ?? new Set<string>();
      for (const encoded of staleFiles) stale.add(encoded);
      this.staleShardFiles.set(meta.name, stale);
    }
    return rows;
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
        this.ensureUnitsLoaded(batch);
        // Loading can uncover misfiled rows (they pin units), and a write between batches can move
        // a row to another chat. Either way batches could miss or repeat rows: the caller then
        // discards what it got and reads those tables whole.
        if (this.lazyScanUnsafe() || this.lazyScanRowMoved) return new Set();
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
        await visit(rowsByTable);
        await this.trimResidentChatUnits(Number.MAX_SAFE_INTEGER);
      }
      return this.lazyScanRowMoved ? new Set() : scanned;
    } finally {
      this.activeLazyScans -= 1;
    }
  }

  async peekShardFiles(
    table: string,
    options: { chatId?: string; skip?: ReadonlySet<string> } = {},
  ): Promise<PeekedShardFile[]> {
    const dir = shardDirPath(this.rootDir, table);
    let entries: string[];
    if (options.chatId !== undefined) {
      const primary = `${encodeShardKey(options.chatId)}.json`;
      entries = [primary, `${primary}.bak`].filter((entry) => existsSync(join(dir, entry)));
    } else {
      try {
        entries = readdirSync(dir);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw err;
      }
    }
    const listed = new Set(entries);
    const skipped = new Set([...(options.skip ?? [])].map((key) => `${encodeShardKey(key)}.json`));
    return discoverShardPrimaries(entries)
      .filter((primary) => !skipped.has(primary))
      .map((primary) => {
        const name = primary.slice(0, -".json".length);
        const decoded = options.chatId ?? decodeShardKey(name);
        const backupOnly = !listed.has(primary);
        const path = join(dir, backupOnly ? `${primary}.bak` : primary);
        return {
          name,
          // A name that does not round-trip would point the loader at a different file.
          chatId: decoded !== null && encodeShardKey(decoded) === name ? decoded : null,
          backupOnly,
          read: async () => JSON.parse(readFileSync(path, "utf8")) as unknown,
          readInBackground: async () => JSON.parse(await readFile(path, "utf8")) as unknown,
        };
      });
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
  private shardKeysForRows(table: string, rows: Iterable<Row>): Set<string> {
    const keys = new Set<string>();
    for (const row of rows) keys.add(this.shardKeyForRow(table, row));
    return keys;
  }

  /**
   * Raw shard key for one row — the single source of truth for how a table's
   * rows map to ownership files. Child tables use SHARD_KEY_COLUMNS; standalone
   * tables use their primary key; message swipes resolve through their parent.
   */
  private shardKeyForRow(table: string, row: Row): string {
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
  private rebuildMessageShardIndex() {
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
            // reachable when its unit loads, exactly like the eager loader's
            // un-indexed rows only resolved through residency.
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

  /** Bytes on disk of a chat unit's shard files, for the load timing line only. */
  private unitShardBytes(encoded: string): number {
    let bytes = 0;
    for (const table of LAZY_UNIT_LOAD_ORDER) {
      if (!this.lazyDiscoveredShards.get(table)?.has(encoded)) continue;
      try {
        bytes += statSync(shardFilePath(this.rootDir, table, encoded)).size;
      } catch {
        // A shard gone since discovery adds nothing.
      }
    }
    return bytes;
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
    for (const key of requested) this.unitLastTouch.set(key, ++this.unitTouchCounter);
    const queue = requested.filter((key) => !this.loadedUnits.has(key));
    if (queue.length === 0) return;
    while (queue.length > 0) {
      const key = queue.shift()!;
      if (this.loadedUnits.has(key)) continue;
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
    const cap = getMaxResidentChatUnits();
    if (cap > 0 && this.loadedUnits.size > cap) this.scheduleResidencyTrim(RESIDENCY_TRIM_DELAY_MS);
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
    this.scheduleResidencyTrim(TABLE_LEASE_IDLE_RELEASE_MS + 1_000);
    logger.info("[file-storage] Lazy table %s is now fully resident (unbounded access)", meta.name);
  }

  /**
   * Reads, recovers, and normalizes ONE shard file — the same per-file
   * pipeline the eager boot loop runs, in synchronous form. Healing marks
   * (recovered/malformed/migrated/foreign rows) are recorded here, at load
   * time, because boot never parses lazy shards: a dirty key for a unit that
   * is only now becoming resident can flush safely, where a boot-time mark
   * for an unloaded unit could not.
   */
  private loadShardFileSync(table: string, encoded: string): Row[] {
    const alreadyRead = this.loadedShardEncodings.get(table) ?? new Set<string>();
    this.loadedShardEncodings.set(table, alreadyRead);
    if (alreadyRead.has(encoded)) return [];
    alreadyRead.add(encoded);
    const meta = getMeta(table);
    const known = this.knownShardFiles.get(table) ?? new Set<string>();
    this.knownShardFiles.set(table, known);
    const path = shardFilePath(this.rootDir, table, encoded);
    const { value, recoveredFromBackup, recoveredFromFallback, unreadablePaths } = parseJsonFile<Row[]>(
      path,
      [],
      Array.isArray,
    );
    const parsedRows = Array.isArray(value) ? value : [];
    const source = parsedRows.filter(isRowRecord);
    const malformedRowCount = parsedRows.length - source.length;
    if (malformedRowCount > 0 && source.length === 0) {
      const files = quarantineUnrecoverableFilesSync([path, `${path}.bak`], `table ${table} shard ${encoded}`);
      if (files.length > 0) {
        this.quarantinedTables.push({ table, files });
        this.tableWriteGenerations.set(table, (this.tableWriteGenerations.get(table) ?? 0) + 1);
      }
      logger.error(
        { table, shard: encoded, malformedRowCount, preservedFiles: files.map((file) => file.to) },
        "[file-storage] Shard contained only malformed rows; quarantined its files for manual recovery.",
      );
      if (!existsSync(path)) {
        known.delete(encoded);
        return [];
      }
    }
    if (malformedRowCount > 0) {
      const sourcePath = recoveredFromBackup && existsSync(`${path}.bak`) ? `${path}.bak` : path;
      const files = preserveMalformedRowSourceSync(sourcePath, table);
      if (files.length > 0) this.quarantinedTables.push({ table, files });
      logger.error(
        { table, file: sourcePath, malformedRowCount, preservedFiles: files.map((file) => file.to) },
        "[file-storage] Skipped malformed shard rows and preserved the source file for manual recovery.",
      );
      this.backupRecoveredPaths.add(path);
    }
    const needsRowMigration = source.some((row) => fileBackedRowNeedsMigration(table, row));
    const normalized = source.map((row) => normalizeRow(meta, migrateFileBackedRow(table, row)));
    if (recoveredFromFallback && unreadablePaths.length > 0) {
      const files = quarantineUnrecoverableFilesSync(unreadablePaths, `table ${table} shard ${encoded}`);
      if (files.length > 0) {
        this.quarantinedTables.push({ table, files });
        this.tableWriteGenerations.set(table, (this.tableWriteGenerations.get(table) ?? 0) + 1);
        if (files.some((file) => file.from === path)) known.delete(encoded);
        logger.error(
          { table, shard: encoded, files },
          "[file-storage] Shard was unrecoverable from primary and backup; quarantined corrupt files. Preserved files require manual recovery.",
        );
      }
    }
    if (normalized.length > 0) {
      const needsRepair = recoveredFromBackup || recoveredFromFallback || malformedRowCount > 0 || needsRowMigration;
      const rowKeys = this.shardKeysForRows(table, normalized);
      const holdsForeignRows = [...rowKeys].some((rawKey) => encodeShardKey(rawKey) !== encoded);
      if (needsRepair) this.backupRecoveredPaths.add(path);
      if (needsRepair || holdsForeignRows) {
        this.dirty = true;
        this.dirtyTables.add(table);
        this.recordLoadHealMarks(table, rowKeys);
        const set = this.dirtyShards.get(table) ?? new Set<string>();
        for (const rawKey of rowKeys) set.add(rawKey);
        this.dirtyShards.set(table, set);
      }
      if (holdsForeignRows) {
        const stale = this.staleShardFiles.get(table) ?? new Set<string>();
        stale.add(encoded);
        this.staleShardFiles.set(table, stale);
        logger.warn(
          { table, shard: encoded },
          "[file-storage] Shard file holds rows belonging to other shards; it will be rewritten canonically on the next flush.",
        );
      }
    } else if (recoveredFromBackup) {
      // Corrupt primary over a valid but EMPTY .bak: mark the file stale so
      // the flush deletes the pair instead of re-recovering it forever.
      this.dirty = true;
      this.dirtyTables.add(table);
      this.recordLoadHealMarks(table);
      const stale = this.staleShardFiles.get(table) ?? new Set<string>();
      stale.add(encoded);
      this.staleShardFiles.set(table, stale);
    }
    return normalized;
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
   * but one id set, one sort and one install at the end. Leasing a whole table (a backup, a
   * search across every chat) merged file by file used to rebuild the id set and re-sort every
   * resident row once per file, which grew with the square of the library size.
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
      // call argument, which overflows the call stack past ~100k rows — and
      // that throw landed AFTER the length = 0 truncation, leaving an empty
      // rollback snapshot that a later rollback installed as the live table.
      const mirrored = snapshot.map(swapReplaced).concat(addedRows).sort(compareRows);
      snapshot.length = 0;
      for (const row of mirrored) snapshot.push(row);
    }
    if (table === "messages") this.reindexMovedMessages(addedRows.concat([...replacements.values()]));
    return allKeys;
  }

  // Unit eviction (#5592)

  /**
   * Same safety argument as the flush-tail sweep: it runs right after a successful flush, and the
   * sweep itself still skips units with pending marks and bails while a flush or transaction is
   * active. A configured cap below `keep` wins, and MARINARA_MAX_RESIDENT_CHATS=0 turns it off.
   */
  async trimResidentChatUnits(keep: number) {
    await this.flush(true, true);
    if (residentChatEvictionDisabledByConfig()) return;
    const configured = getMaxResidentChatUnits();
    this.maybeEvictUnits(Math.max(2, configured > 0 ? Math.min(configured, keep) : keep));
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
   * has needed the whole table for TABLE_LEASE_IDLE_RELEASE_MS. A lease used to last until restart,
   * so one backup kept the entire library in memory for the rest of the session and the next big
   * allocation ran Node out of heap. Rows of chats that are loaded stay; every other chat goes back
   * to loading on first touch, exactly as after boot. Runs only from the flush tail (same safety
   * argument as maybeEvictUnits) and skips a table that still has unsaved marks. Installs with
   * corruption-healing state (strays, pinned units) keep their leases: those interact with the
   * read-once file set in ways this release does not reason about.
   */
  private releaseIdleTableLeases() {
    if (LAZY_UNIT_TABLES.size === 0 || this.writesClosed) return;
    if (this.activeFlush || this.activeTransactionCount > 0 || this.txContext.getStore()) return;
    if (getMaxResidentChatUnits() === 0) return; // MARINARA_MAX_RESIDENT_CHATS=0: load and keep
    const leased = LAZY_UNIT_LOAD_ORDER.filter((table) => this.fullyResidentTables.has(table));
    if (leased.length === 0) return;
    const idleMs = Date.now() - this.lastUnboundedLeaseUse;
    if (idleMs < TABLE_LEASE_IDLE_RELEASE_MS) {
      this.scheduleResidencyTrim(TABLE_LEASE_IDLE_RELEASE_MS - idleMs + 1_000);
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
   * scope-resolvable conjunct), never to data loss.
   */
  private maybeEvictUnits(cap = getMaxResidentChatUnits()) {
    if (LAZY_UNIT_TABLES.size === 0 || this.writesClosed) return;
    if (cap === 0) return;
    if (this.activeFlush || this.activeTransactionCount > 0 || this.txContext.getStore()) return;
    const evictable = [...this.loadedUnits].filter((key) => !this.pinnedUnits.has(key));
    if (evictable.length <= cap) return;
    evictable.sort((a, b) => (this.unitLastTouch.get(a) ?? 0) - (this.unitLastTouch.get(b) ?? 0));
    let excess = evictable.length - cap;
    let evicted = 0;
    for (const key of evictable) {
      if (excess <= 0) break;
      if (this.unitHasPendingState(key)) continue;
      this.evictUnit(key);
      excess -= 1;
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
      // would corrupt the rollback state and any in-flight write. This was
      // the store's last in-place mutator.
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

  /**
   * Persists the one-time post-migration notice (#4756) as an app_settings
   * row so the client can explain what just happened. Durable across
   * restarts — a headless first boot cannot lose it. An unacknowledged
   * notice from an earlier migration is merged (its original fromFormat and
   * table list win) rather than overwritten; an acknowledged (empty) value
   * is replaced only when a NEW migration ran this boot. Fresh installs
   * migrate nothing and never write one.
   */
  private recordMigrationNotice() {
    if (this.migratedTables.length === 0 && this.convertedTables.length === 0) return;
    const rows = this.tables.get("app_settings") ?? [];
    const existing = rows.find((row) => row.key === STORAGE_MIGRATION_NOTICE_SETTINGS_KEY);
    let fromFormat = this.preMigrationManifestVersion;
    let tables = [...this.migratedTables];
    let converted = [...this.convertedTables];
    const mergeStrings = (prior: unknown, current: string[]) =>
      Array.isArray(prior)
        ? [...new Set([...prior.filter((entry): entry is string => typeof entry === "string"), ...current])]
        : current;
    if (existing && typeof existing.value === "string" && existing.value) {
      try {
        const prior = JSON.parse(existing.value) as {
          fromFormat?: unknown;
          migratedTables?: unknown;
          convertedTables?: unknown;
        };
        // The ORIGINAL fromFormat wins the merge — including an explicit null
        // (no manifest existed); only an absent/invalid property falls back
        // to this boot's value.
        if (prior.fromFormat === null || typeof prior.fromFormat === "number") fromFormat = prior.fromFormat;
        tables = mergeStrings(prior.migratedTables, tables);
        converted = mergeStrings(prior.convertedTables, converted);
      } catch {
        /* unparseable prior value -> replace it */
      }
    }
    const notice: StorageMigrationNotice = {
      fromFormat,
      toFormat: STORAGE_VERSION,
      migratedTables: tables,
      convertedTables: converted,
      migratedAt: new Date().toISOString(),
    };
    const value = JSON.stringify(notice);
    const updatedAt = new Date().toISOString();
    let noticeRow: Row;
    if (existing) {
      noticeRow = existing;
      noticeRow.value = value;
      noticeRow.updatedAt = updatedAt;
    } else {
      noticeRow = { key: STORAGE_MIGRATION_NOTICE_SETTINGS_KEY, value, updatedAt };
      rows.push(noticeRow);
      this.tables.set("app_settings", rows);
    }
    this.markDirty("app_settings", this.shardKeysForRows("app_settings", [noticeRow]));
  }

  /**
   * Forward version gate, run before the shard migration: a manifest written
   * by a NEWER storage format means this build cannot read the directory, so
   * it must not mutate it either. An unparseable or absent manifest falls
   * through to the existing recovery paths — loadFileSnapshots re-checks the
   * version with full .bak recovery.
   */
  /**
   * Format 11 rewrites persona shards that a format-10 build reads as empty. The manifest is
   * written last in a flush, so a flush failing after the persona shards would leave format-11
   * rows under a format-10 manifest that the downgrade guards approve. Raise the version first;
   * every other manifest field is left for the flush to rewrite.
   */
  private async raiseManifestVersionBeforeRewrite(version = STORAGE_VERSION) {
    const path = manifestPath(this.rootDir);
    // A crash can leave only manifest.json.bak, and the format guards read the version from it.
    // parseJsonFile recovers it the same way, and the raised version lands in a fresh primary.
    let value: TableSnapshotManifest | null = null;
    if (existsSync(path) || existsSync(`${path}.bak`)) {
      try {
        value = parseJsonFile<TableSnapshotManifest | null>(path, null).value;
      } catch {
        value = null;
      }
    }
    if (value && typeof value === "object" && typeof value.version === "number" && value.version >= version) return;
    // No usable manifest (the loader recovers that from the table files): write one anyway, so no
    // rewritten file sits under a missing version guard an older build would accept. The loader
    // repairs its table counts.
    const base = value && typeof value === "object" ? value : { savedAt: new Date().toISOString(), tables: {} };
    await atomicWriteFile(path, JSON.stringify({ backend: "file-native", ...base, version }, null, 2));
  }

  private assertStorageFormatSupported() {
    const path = manifestPath(this.rootDir);
    // A crash can leave only manifest.json.bak — parseJsonFile recovers the
    // version from it, so the gate must not short-circuit on a missing
    // primary alone.
    if (!existsSync(path) && !existsSync(`${path}.bak`)) return;
    let version: unknown;
    try {
      version = parseJsonFile<TableSnapshotManifest | null>(path, null).value?.version;
    } catch {
      return;
    }
    // Captured for the post-migration notice (#4756): this is the last read
    // of the PRE-migration manifest, so it is the only place the "migrated
    // from format N" value exists.
    if (typeof version === "number") this.preMigrationManifestVersion = version;
    if (typeof version === "number" && version > STORAGE_VERSION) {
      throw new StorageFormatTooNewError(version, STORAGE_VERSION);
    }
  }

  /**
   * Format 12 (#10015): personas move into `characters` (`library: "persona"`), their versions,
   * gallery and groups into the character tables, ids unchanged. Order, so every crash point is safe:
   *  1. a true id collision blocks before anything is written (the directory still opens in format 11);
   *  2. free space for the new shards is checked;
   *  3. the manifest is raised to 12, so no older build reads the half-moved state;
   *  4. the rows are written into the character tables and flushed durably;
   *  5. the merged keys are recorded in a marker; a later boot that still finds a legacy directory
   *     (a rename that failed) skips those rows instead of overwriting newer edits;
   *  6. the legacy directories are renamed to `tables/<name>.pre-v12`.
   * A crash between 4 and 5 re-runs the merge: the rows found in the character tables are this
   * merge's own (`isSameMovedRow`) and are overwritten with the same values.
   */
  private async mergeLegacyPersonaTables() {
    const markerPath = join(this.rootDir, PERSONA_LIBRARY_MERGE_MARKER);
    const merged = new Set<string>();
    // Without a marker this merge wrote (missing or unreadable), which rows were merged is unknown, so a
    // legacy row whose persona is already in the character tables is taken as merged: an edit made after
    // the merge must never be overwritten by the old row. A resumed merge loses nothing by it, since the
    // rows it wrote before stopping are the legacy rows themselves.
    let markerUnknown = !existsSync(markerPath);
    if (!markerUnknown) {
      try {
        const marker = JSON.parse(readFileSync(markerPath, "utf8")) as unknown;
        const keys = marker && typeof marker === "object" ? (marker as { keys?: unknown }).keys : undefined;
        // Only a marker this merge wrote counts: an object whose keys are all strings.
        if (!Array.isArray(keys) || !keys.every((key) => typeof key === "string")) {
          throw new Error("The persona merge marker has no valid key list");
        }
        for (const key of keys) merged.add(key);
      } catch (err) {
        markerUnknown = true;
        logger.warn(err, "[file-storage] Unreadable persona merge marker; only legacy rows not yet moved are merged");
      }
    }
    const pending: Partial<Record<LegacyPersonaTableName, Row[]>> = {};
    let pendingCount = 0;
    for (const table of LEGACY_PERSONA_TABLE_NAMES) {
      // A row without an id can be neither moved nor referenced; it stays in the .pre-v12 copy.
      const rows = (this.tables.get(table) ?? []).filter((row) => {
        if (typeof row.id !== "string" || row.id === "") return false;
        const key = `${table}:${row.id}`;
        if (merged.has(key)) return false;
        if (markerUnknown && this.alreadyMovedPersonaRow(table, row)) {
          // Recorded as merged, so the marker this run writes keeps it from being replayed later.
          merged.add(key);
          return false;
        }
        return true;
      });
      pending[table] = rows;
      pendingCount += rows.length;
    }

    if (pendingCount > 0) {
      const collision = findPersonaLibraryCollision(pending, (table) => this.tables.get(table) ?? []);
      if (collision) throw collision;

      const moves = LEGACY_PERSONA_TABLE_NAMES.flatMap((table) =>
        (pending[table] ?? []).map((row) => ({
          key: `${table}:${String(row.id)}`,
          ...mapLegacyPersonaRow(table, row),
        })),
      );
      // Each new shard is written beside its .bak.
      const bytes = moves.reduce((sum, move) => sum + 2 * Buffer.byteLength(JSON.stringify(move.row)), 0);
      assertFreeSpaceForMigration(
        this.rootDir,
        bytes + moves.length * 2 * MIGRATION_SHARD_FILE_MIN_BYTES,
        "your personas",
      );
      await this.raiseManifestVersionBeforeRewrite();

      this.clearRetiredTables();
      for (const move of moves) {
        const row = normalizeRow(getMeta(move.table), move.row);
        const rows = this.tables.get(move.table) ?? [];
        const index = rows.findIndex((existing) => existing.id === row.id);
        if (index >= 0) rows[index] = row;
        else rows.push(row);
        this.tables.set(move.table, rows);
        this.markDirty(move.table, this.shardKeysForRows(move.table, [row]));
      }
      await this.flush(true, true);
      for (const move of moves) merged.add(move.key);
      await atomicWriteFile(
        markerPath,
        JSON.stringify({ mergedAt: new Date().toISOString(), keys: [...merged].sort() }, null, 2),
      );
      // Its own notice key: the format-11 "personas" text describes .pre-v11 copies this merge doesn't make.
      this.convertedTables = this.convertedTables.filter((table) => table !== "personas");
      if (!this.convertedTables.includes("persona_library")) this.convertedTables.push("persona_library");
      logger.info(
        { personas: pending.personas?.length ?? 0, rows: moves.length },
        "[file-storage] Moved personas into the character library (storage format 12)",
      );
    }

    this.clearRetiredTables();
    for (const table of LEGACY_PERSONA_TABLE_NAMES) await this.retireLegacyTableDirectory(table);
  }

  /**
   * Without a trusted marker: whether this legacy row is already in the character tables as the row the
   * merge writes. A character with the same id is not, so it still blocks the start as a collision.
   */
  private alreadyMovedPersonaRow(table: LegacyPersonaTableName, row: Row) {
    const mapped = mapLegacyPersonaRow(table, row);
    const existing = (this.tables.get(mapped.table) ?? []).find((candidate) => candidate.id === row.id);
    return !!existing && isSameMovedRow(mapped.table, existing, mapped.row);
  }

  /** Empty the retired tables in memory and drop every pending write for them. */
  private clearRetiredTables() {
    for (const table of RETIRED_FILE_BACKED_TABLES) {
      this.tables.set(table, []);
      this.dirtyTables.delete(table);
      this.dirtyShards.delete(table);
      this.staleShardFiles.delete(table);
      this.knownShardFiles.set(table, new Set());
    }
  }

  /** Keep a merged legacy table's files as `tables/<name>.pre-v12` (or drop an empty directory). */
  private async retireLegacyTableDirectory(table: LegacyPersonaTableName) {
    const dir = shardDirPath(this.rootDir, table);
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    this.shardDirsCreated.delete(table);
    try {
      if (entries.length === 0) {
        rmSync(dir, { recursive: true });
        return;
      }
      let target = `${dir}.pre-v12`;
      if (existsSync(target)) target = `${target}-${corruptionTimestamp()}`;
      await rename(dir, target);
      logger.info({ table, to: target }, "[file-storage] Kept the format-11 %s files for manual recovery", table);
    } catch (err) {
      // The marker already records these rows as merged, so a directory left behind is only clutter.
      logger.warn(err, "[file-storage] Could not set aside the merged %s directory; it is ignored from now on", table);
    }
  }

  private async loadFileSnapshots() {
    // The manifest is recoverable from on-disk table files, so a corrupted
    // manifest (e.g. both manifest.json and manifest.json.bak nulled by a
    // hard crash mid-write) shouldn't block startup. Table files recover from
    // .bak when possible, then fall back to [] only when both files are
    // unreadable so startup can still reach the UI.
    let needsManifestRewrite = false;
    let declaredTableCounts: Record<string, number> | undefined;
    try {
      const path = manifestPath(this.rootDir);
      const result = parseJsonFile<TableSnapshotManifest | null>(path, null);
      // Forward version gate: refuse to load data written by a NEWER storage
      // format instead of silently misreading it. Honest scope note: this only
      // protects downgrades ONTO this build and later — the pre-#4708 builds
      // never read the version at all, which is why the primary downgrade
      // guard lives in the launcher/updater.
      const manifestVersion = result.value?.version;
      declaredTableCounts = result.value?.tables;
      if (typeof manifestVersion === "number" && manifestVersion > STORAGE_VERSION) {
        throw new StorageFormatTooNewError(manifestVersion, STORAGE_VERSION);
      }
      // Any manifest whose version is not exactly STORAGE_VERSION must be
      // rewritten promptly — stale (a crash between the migration and its
      // first flush leaves sharded data under a version-2 manifest), absent
      // (tables exist but manifest.json was lost), or non-numeric. The
      // launcher/updater downgrade guard trusts manifest.version, and a
      // lagging or missing value would let it approve a downgrade onto data
      // the older build cannot read (#4708).
      needsManifestRewrite =
        result.recoveredFromBackup || result.recoveredFromFallback || manifestVersion !== STORAGE_VERSION;
      if (result.recoveredFromBackup || result.recoveredFromFallback) {
        this.backupRecoveredPaths.add(path);
      }
    } catch (err) {
      if (err instanceof StorageFormatTooNewError) throw err;
      logger.error(
        err,
        "[file-storage] Manifest unparseable from primary and backup; continuing with empty manifest. A fresh one will be written on next save. (path=%s)",
        manifestPath(this.rootDir),
      );
      needsManifestRewrite = true;
    }
    if (needsManifestRewrite) {
      // Force a manifest rewrite on next save so the corrupt main file gets
      // replaced rather than persistently triggering the .bak fallback path.
      this.dirty = true;
    }

    const counts: Record<string, number> = {};
    for (const table of FILE_BACKED_TABLES) {
      if (SHARDED_TABLE_SET.has(table)) continue; // loaded below via shard discovery (#4708)
      const meta = getMeta(table);
      const path = tableFilePath(this.rootDir, table);
      const {
        value: rows,
        recoveredFromBackup,
        recoveredFromFallback,
        unreadablePaths,
      } = parseJsonFile<Row[]>(path, [], Array.isArray);
      const parsedRows = Array.isArray(rows) ? rows : [];
      const source = parsedRows.filter(isRowRecord);
      const malformedRowCount = parsedRows.length - source.length;
      if (malformedRowCount > 0) {
        const sourcePath = recoveredFromBackup && existsSync(`${path}.bak`) ? `${path}.bak` : path;
        const files = await preserveMalformedRowSource(sourcePath, table);
        if (files.length > 0) this.quarantinedTables.push({ table, files });
        logger.error(
          { table, file: sourcePath, malformedRowCount, preservedFiles: files.map((file) => file.to) },
          "[file-storage] Skipped malformed table rows and preserved the source file for manual recovery.",
        );
        this.backupRecoveredPaths.add(path);
        this.dirtyTables.add(table);
        this.dirty = true;
      }
      const normalized = source.map((row) => normalizeRow(meta, migrateFileBackedRow(table, row)));
      this.tables.set(table, normalized);
      counts[table] = normalized.length;
      if (source.some((row) => row.mode === "visual_novel")) {
        // Persist the normalized mode so the rewrite happens once, not on every boot.
        this.dirtyTables.add(table);
        this.dirty = true;
      }
      const needsMigration = source.some((row) => fileBackedRowNeedsMigration(table, row));
      if (needsMigration) {
        // Persist the renamed keys on the next flush, alongside the `visibility` /
        // `publicAccountId` rollback mirrors the migration deliberately retains.
        this.dirtyTables.add(table);
        this.dirty = true;
      }
      if (recoveredFromBackup || recoveredFromFallback) {
        this.backupRecoveredPaths.add(path);
        // Same self-heal: rewrite the corrupt main file from in-memory data on
        // the next flush, while suppressing .bak refresh for that write so a
        // corrupt primary is never copied over the recovery source.
        this.dirtyTables.add(table);
        this.dirty = true;
      }
      if (recoveredFromFallback && unreadablePaths.length > 0) {
        const files = await quarantineUnrecoverableFiles(unreadablePaths, `table ${table}`);
        if (files.length > 0) {
          this.quarantinedTables.push({ table, files });
          logger.error(
            { table, files },
            "[file-storage] Table %s was unrecoverable from primary and backup; quarantined corrupt files and started the table empty. Preserved files require manual recovery.",
            table,
          );
        }
      }
    }

    // Sharded tables (#4708): discover shards by directory listing — readdir
    // also surfaces orphaned shards whose chat no longer exists, which the
    // chats-driven alternative would strand forever. Per-shard recovery uses
    // the exact per-file pipeline the flat loop uses (.bak fallback, malformed
    // row quarantine, normalizeRow). Order matters: messages first, so the
    // messageId->chatId shard index exists before message_swipes resolves
    // against it — enforced structurally here rather than by the declaration
    // order of FILE_BACKED_TABLES (#5592).
    const shardLoadOrder = ["messages", ...SHARDED_TABLES.filter((table) => table !== "messages")];
    for (const table of shardLoadOrder) {
      const meta = getMeta(table);
      const dir = shardDirPath(this.rootDir, table);
      let entries: string[] = [];
      try {
        entries = readdirSync(dir);
      } catch {
        /* no shard dir yet — fresh install or pre-migration */
      }
      const dataFiles = discoverShardPrimaries(entries);
      if (LAZY_UNIT_TABLES.has(table)) {
        // Lazy tier (#5592): boot DISCOVERS shards without loading
        // them. Rows enter memory per chat unit on first touch, through the
        // same per-file recovery pipeline the eager path runs below — which
        // is also when self-heal marks are recorded, since a boot-time dirty
        // key for a unit that is not resident could never flush safely.
        // Quarantines are the exception: pure renames need no dirty key, so
        // the messages harvest performs them exactly like the eager loop.
        const present = new Set(entries);
        const discovered = new Set<string>();
        const known = new Set<string>();
        for (const fileName of dataFiles) {
          const encoded = fileName.slice(0, -".json".length);
          discovered.add(encoded);
          if (present.has(fileName)) known.add(encoded);
        }
        if (table === "messages") {
          // Harvest the COMPLETE messageId -> chatId map: swipe shard
          // resolution and query scoping consult it for messages in unloaded
          // chats, so it must cover every shard even though no rows stay
          // resident. Same precedent as buildMigrationIndexFromShards; rows
          // are dropped right after the ids are read.
          for (const fileName of dataFiles) {
            const encoded = fileName.slice(0, -".json".length);
            const path = join(dir, fileName);
            const { value, recoveredFromFallback, unreadablePaths } = parseJsonFile<Row[]>(path, [], Array.isArray);
            const parsedRows = Array.isArray(value) ? value : [];
            const usableRows = parsedRows.filter(isRowRecord);
            if (parsedRows.length > 0 && usableRows.length === 0) {
              const files = quarantineUnrecoverableFilesSync([path, `${path}.bak`], `table ${table} shard ${encoded}`);
              if (files.length > 0) this.quarantinedTables.push({ table, files });
              logger.error(
                { table, shard: encoded, malformedRowCount: parsedRows.length, preservedFiles: files.map((f) => f.to) },
                "[file-storage] Shard contained only malformed rows; quarantined its files for manual recovery.",
              );
              if (!existsSync(path)) {
                known.delete(encoded);
                discovered.delete(encoded);
                continue;
              }
            }
            if (recoveredFromFallback && unreadablePaths.length > 0) {
              const files = quarantineUnrecoverableFilesSync(unreadablePaths, `table ${table} shard ${encoded}`);
              if (files.length > 0) {
                this.quarantinedTables.push({ table, files });
                logger.error(
                  { table, shard: encoded, files },
                  "[file-storage] Shard was unrecoverable from primary and backup; quarantined corrupt files. Preserved files require manual recovery.",
                );
                if (files.some((file) => file.from === path)) known.delete(encoded);
                if (!existsSync(path) && !existsSync(`${path}.bak`)) discovered.delete(encoded);
              }
            }
            for (const row of usableRows) {
              if (typeof row.id !== "string") continue;
              // The eager loader normalized rows before indexing, which also
              // accepted the column's dbName form — a hand-edited or
              // externally produced shard may carry `chat_id`. A row whose
              // chatId is unusable still gets an index entry (its owning unit
              // is the unassigned shard, same rule as shardKeyForRow), so the
              // index is total over every string-id row on disk and an
              // id-scope miss EXACTLY means "no such message anywhere".
              const chatId = typeof row.chatId === "string" ? row.chatId : row.chat_id;
              const owningKey = typeof chatId === "string" && chatId ? chatId : UNASSIGNED_SHARD_KEY;
              this.messageShardIndex.set(row.id, owningKey);
              // A row filed in another unit's shard would be invisible to its
              // owning unit's loads — record where it physically lives.
              if (encodeShardKey(owningKey) !== encoded) {
                const strayFiles = this.messageStrayFilesByUnit.get(owningKey) ?? new Set<string>();
                strayFiles.add(encoded);
                this.messageStrayFilesByUnit.set(owningKey, strayFiles);
              }
            }
          }
          counts[table] = this.messageShardIndex.size;
        }
        this.tables.set(table, []);
        this.knownShardFiles.set(table, known);
        this.lazyDiscoveredShards.set(table, discovered);
        if (entries.length > 0) this.shardDirsCreated.add(table);
        continue;
      }
      const known = new Set<string>();
      const combined: Row[] = [];
      // Which physical file each row came from (encoded name) — the dedup
      // below needs it to prefer the canonical copy of a duplicated id.
      const rowSource = new Map<Row, string>();
      for (const fileName of dataFiles) {
        const encoded = fileName.slice(0, -".json".length);
        const path = join(dir, fileName);
        const {
          value: rows,
          recoveredFromBackup,
          recoveredFromFallback,
          unreadablePaths,
        } = parseJsonFile<Row[]>(path, [], Array.isArray);
        const parsedRows = Array.isArray(rows) ? rows : [];
        const source = parsedRows.filter(isRowRecord);
        const malformedRowCount = parsedRows.length - source.length;
        if (malformedRowCount > 0 && source.length === 0) {
          // EVERY row is malformed — the shard holds nothing usable.
          // Quarantine the files outright (move, not copy): a copy-preserved
          // zombie would reload, re-preserve, and re-log on every startup,
          // because saveShardedTable's zero-row delete only reaches shards
          // with dirty keys and an empty shard never produces one.
          const files = await quarantineUnrecoverableFiles([path, `${path}.bak`], `table ${table} shard ${encoded}`);
          if (files.length > 0) this.quarantinedTables.push({ table, files });
          logger.error(
            { table, shard: encoded, malformedRowCount, preservedFiles: files.map((file) => file.to) },
            "[file-storage] Shard contained only malformed rows; quarantined its files for manual recovery.",
          );
          // Fully quarantined -> not a known shard. If the primary rename
          // failed it is still on disk, so fall through to the copy-preserve
          // path below rather than lose the file.
          if (!existsSync(path)) continue;
        }
        if (malformedRowCount > 0) {
          const sourcePath = recoveredFromBackup && existsSync(`${path}.bak`) ? `${path}.bak` : path;
          const files = await preserveMalformedRowSource(sourcePath, table);
          if (files.length > 0) this.quarantinedTables.push({ table, files });
          logger.error(
            { table, file: sourcePath, malformedRowCount, preservedFiles: files.map((file) => file.to) },
            "[file-storage] Skipped malformed shard rows and preserved the source file for manual recovery.",
          );
          this.backupRecoveredPaths.add(path);
        }
        // Pre-format-11 persona rows convert in memory only: the format-12 merge moves them into the
        // character tables and keeps this whole directory as `.pre-v12`, original bytes included.
        const needsRowMigration = source.some((row) => fileBackedRowNeedsMigration(table, row));
        const normalized = source.map((row) => normalizeRow(meta, migrateFileBackedRow(table, row)));
        combined.push(...normalized);
        for (const row of normalized) rowSource.set(row, encoded);
        let quarantinedAway = false;
        if (recoveredFromFallback && unreadablePaths.length > 0) {
          const files = await quarantineUnrecoverableFiles(unreadablePaths, `table ${table} shard ${encoded}`);
          if (files.length > 0) {
            this.quarantinedTables.push({ table, files });
            quarantinedAway = files.some((file) => file.from === path);
            logger.error(
              { table, shard: encoded, files },
              "[file-storage] Shard was unrecoverable from primary and backup; quarantined corrupt files. Preserved files require manual recovery.",
            );
          }
        }
        // A shard is "known" only when its primary actually sits on disk: a
        // bak-only shard whose backup was just quarantined has NO file left,
        // and counting it would report a phantom shard in the manifest.
        if (!quarantinedAway && existsSync(path)) known.add(encoded);
        if (normalized.length > 0) {
          const needsRepair =
            recoveredFromBackup || recoveredFromFallback || malformedRowCount > 0 || needsRowMigration;
          const rowKeys = this.shardKeysForRows(table, normalized);
          // A file holding any row whose key does not encode back to the
          // file's own name (hand-edits, stray re-home copies) can never be
          // healed by logical-key dirtying alone: the flush writes the row's
          // REAL shard and skips this physical file, reintroducing the stray
          // rows on every startup. Mark the FILE stale so the flush rewrites
          // it canonically or deletes it.
          const holdsForeignRows = [...rowKeys].some((rawKey) => encodeShardKey(rawKey) !== encoded);
          if (needsRepair) this.backupRecoveredPaths.add(path);
          if (needsRepair || holdsForeignRows) {
            // Self-heal: rewrite from memory on the next flush. The raw keys
            // come from the rows (filenames may be hash forms), and EVERY
            // row's key is dirtied — a recovered file can hold rows for
            // several shards, and dirtying only the first row's key would
            // leave the other destinations stale. Swipes resolve through the
            // message index, which exists because messages load before swipes
            // in SHARDED_TABLES order.
            this.dirty = true;
            this.dirtyTables.add(table);
            const set = this.dirtyShards.get(table) ?? new Set<string>();
            for (const rawKey of rowKeys) set.add(rawKey);
            this.dirtyShards.set(table, set);
          }
          if (holdsForeignRows) {
            const stale = this.staleShardFiles.get(table) ?? new Set<string>();
            stale.add(encoded);
            this.staleShardFiles.set(table, stale);
            logger.warn(
              { table, shard: encoded },
              "[file-storage] Shard file holds rows belonging to other shards; it will be rewritten canonically on the next flush.",
            );
          }
        } else if (recoveredFromBackup) {
          // A corrupt primary recovered from a VALID but EMPTY .bak: there
          // are no row keys to dirty, so mark the FILE stale — the flush
          // removes the corrupt primary and its backup (zero-row shards are
          // deleted by design), instead of re-recovering it every boot.
          this.dirty = true;
          this.dirtyTables.add(table);
          const stale = this.staleShardFiles.get(table) ?? new Set<string>();
          stale.add(encoded);
          this.staleShardFiles.set(table, stale);
        }
      }
      // Belt-and-braces: the monolith preserved one global insertion order;
      // concatenated shards interleave differently. Normalize the order so
      // consumers without an explicit orderBy see a deterministic sequence.
      combined.sort(
        (a, b) =>
          String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")) ||
          String(meta.primaryKey ? a[meta.primaryKey] : "").localeCompare(
            String(meta.primaryKey ? b[meta.primaryKey] : ""),
          ),
      );
      // Duplicate primary keys across shards (a stale copy left by an
      // interrupted re-home, or hand-edited files) must not survive into
      // memory. Among copies of one id, a copy living in its CANONICAL shard
      // file beats a foreign copy regardless of sort position — the store
      // last wrote the canonical file authoritatively, and letting a stale
      // foreign copy win would replace the canonical row during
      // self-healing. Equal canonicality keeps the sort-first copy. Losers
      // are dropped and their shards dirtied so the next flush rewrites the
      // stale copies away.
      const logicalKeyOf = (row: Row) => this.shardKeyForRow(table, row);
      const isCanonical = (row: Row) => encodeShardKey(logicalKeyOf(row)) === rowSource.get(row);
      const keptIndexById = new Map<string, number>();
      const deduped: Row[] = [];
      const duplicateShardKeys = new Set<string>();
      let duplicateCount = 0;
      for (const row of combined) {
        const id = meta.primaryKey && typeof row[meta.primaryKey] === "string" ? row[meta.primaryKey] : null;
        if (id && keptIndexById.has(id)) {
          duplicateCount++;
          const keptIndex = keptIndexById.get(id)!;
          const kept = deduped[keptIndex]!;
          let loser = row;
          if (isCanonical(row) && !isCanonical(kept)) {
            deduped[keptIndex] = row;
            loser = kept;
          }
          duplicateShardKeys.add(logicalKeyOf(loser));
          continue;
        }
        if (id) keptIndexById.set(id, deduped.length);
        deduped.push(row);
      }
      if (duplicateCount > 0) {
        logger.warn(
          { table, duplicateCount },
          "[file-storage] Dropped duplicate %s rows found across shards; the affected shards will be rewritten.",
          table,
        );
        this.dirty = true;
        this.dirtyTables.add(table);
        const set = this.dirtyShards.get(table) ?? new Set<string>();
        for (const key of duplicateShardKeys) set.add(key);
        this.dirtyShards.set(table, set);
      }
      this.tables.set(table, deduped);
      counts[table] = deduped.length;
      this.knownShardFiles.set(table, known);
      if (entries.length > 0) this.shardDirsCreated.add(table);
      if (table === "messages") this.rebuildMessageShardIndex();
    }
    if (declaredTableCounts) {
      const mismatches = FILE_BACKED_TABLES.flatMap((table) => {
        // Lazy tables have no boot row count to compare (#5592) —
        // their manifest entry is either the harvested message-index size or
        // absent, and either way the diagnostic is meaningless here.
        if (LAZY_UNIT_TABLES.has(table)) return [];
        const declared = declaredTableCounts?.[table];
        const actual = counts[table] ?? 0;
        if (declared === undefined && actual === 0) return [];
        return typeof declared === "number" && declared === actual ? [] : [{ table, declared, actual }];
      });
      if (mismatches.length > 0) {
        logger.warn(
          { mismatches: mismatches.slice(0, 25), mismatchCount: mismatches.length },
          "[file-storage] Manifest table counts differ from loaded rows; preserving all rows and repairing diagnostics.",
        );
        this.dirty = true;
      }
    }
    // The unassigned pseudo-unit loads eagerly (#5592): orphan-row
    // healing needs the orphan swipes resident (the adoption path in
    // reindexMovedMessages), and the shard is pathological-tiny by design.
    // This also transitively pulls in any unit whose rows were mis-filed into
    // the orphan shard, restoring the eager loader's self-heal for them.
    if (LAZY_UNIT_TABLES.size > 0) this.ensureUnitsLoaded([UNASSIGNED_SHARD_KEY]);
    logger.info({ tables: counts }, `[file-storage] Loaded file-native data from ${this.rootDir}`);
  }

  /**
   * Persists one sharded table (#4708): only dirty shards and shards whose
   * file is not yet on disk are written — zero existsSync calls for clean
   * shards, which is the entire point on a 750ms flush cadence. Shards whose
   * row count reached zero are deleted (file and .bak) rather than written as
   * [], so deleted chats leave no permanent litter. Returns the shard-file
   * count for the manifest diagnostics.
   */
  private async saveShardedTable(
    table: string,
    rows: Row[],
    dirtyKeys: Set<string>,
    stale: Set<string> | undefined,
    recoveredPaths: ReadonlySet<string>,
  ): Promise<number> {
    const known = this.knownShardFiles.get(table) ?? new Set<string>();
    this.knownShardFiles.set(table, known);
    // Nothing dirty and nothing to repair: skip the O(rows) regroup — this
    // runs for every sharded table on each flush, so an unrelated write must
    // not scan every stored row on the 750ms flush cadence.
    if (dirtyKeys.size === 0 && (!stale || stale.size === 0)) {
      return known.size;
    }
    const rowsByShard = new Map<string, Row[]>();
    for (const row of rows) {
      const key = this.shardKeyForRow(table, row);
      const bucket = rowsByShard.get(key);
      if (bucket) bucket.push(row);
      else rowsByShard.set(key, [row]);
    }
    if (!this.shardDirsCreated.has(table)) {
      mkdirSync(shardDirPath(this.rootDir, table), { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
      this.shardDirsCreated.add(table);
    }
    // Stale physical files (foreign-row holders found at load): force a
    // canonical rewrite when an in-memory shard still maps to the name; the
    // rest are deleted AFTER the write loop, so a crash mid-flush leaves
    // duplicates (healed by the next load) rather than rows that exist only
    // in memory. The marks arrive as flush-captured state (swapped out of the
    // live map together with the dirty keys they were created alongside);
    // a failed flush re-merges them and retries.
    let effectiveDirty = dirtyKeys;
    const encodedToKey = new Map<string, string>();
    if (stale && stale.size > 0) {
      effectiveDirty = new Set(dirtyKeys);
      for (const key of rowsByShard.keys()) encodedToKey.set(encodeShardKey(key), key);
      for (const encoded of stale) {
        const key = encodedToKey.get(encoded);
        if (key !== undefined) effectiveDirty.add(key);
      }
    }
    for (const [key, shardRows] of rowsByShard) {
      const encoded = encodeShardKey(key);
      if (!effectiveDirty.has(key) && known.has(encoded)) continue;
      // With skip-unchanged off and yielding set to false this is the plain
      // serializeTableRows + atomicWriteFile it always was.
      const saveStartedAt = performance.now();
      const skipUnchanged = isStorageSkipUnchangedWritesEnabled();
      let text: string;
      let fingerprint: (() => string) | null = null;
      if (isStorageYieldingSerializeEnabled()) {
        const serialized = await serializeTableRowsYielding(table, shardRows, skipUnchanged);
        text = serialized.text;
        if (serialized.fingerprint !== null) {
          const digest = serialized.fingerprint;
          fingerprint = () => digest;
        }
      } else {
        text = serializeTableRows(table, shardRows);
      }
      const path = shardFilePath(this.rootDir, table, encoded);
      await this.writeSnapshotFile(path, text, fingerprint ?? (() => contentFingerprint(text)), {
        recoveredFromBackup: recoveredPaths.has(path),
        hookLabel: `${table}/${encoded}`,
        skipUnchanged,
      });
      logStorageStep("save", `${table}/${key}`, performance.now() - saveStartedAt, () => ({ chars: text.length }));
      known.add(encoded);
      // Register the shard in the lazy discovery index too (#5592):
      // discovery was boot-only, which was invisible while units never
      // unloaded — but an EVICTED unit reloads through this index, and a
      // chat created after boot would otherwise reload permanently empty.
      if (LAZY_UNIT_TABLES.has(table)) {
        const discovered = this.lazyDiscoveredShards.get(table) ?? new Set<string>();
        discovered.add(encoded);
        this.lazyDiscoveredShards.set(table, discovered);
      }
    }
    if (stale && stale.size > 0) {
      for (const encoded of stale) {
        if (encodedToKey.has(encoded)) continue; // rewritten canonically above
        // Residency evidence for the stale unlink (#5592), mirroring the
        // zero-row gate below: a stale mark is created by READING the file,
        // so its encoding must still be in the read-once set — if eviction
        // cleared it (or a mark ever arrived without a read), the mark's
        // rows may no longer be resident and deleting the file plus its .bak
        // would destroy their only copy. Requeue the mark instead.
        if (!this.fullyResidentTables.has(table) && !this.loadedShardEncodings.get(table)?.has(encoded)) {
          logger.warn(
            { table, shard: encoded },
            "[file-storage] Stale shard file is no longer resident; deferring its rewrite until it reloads.",
          );
          const requeued = this.staleShardFiles.get(table) ?? new Set<string>();
          requeued.add(encoded);
          this.staleShardFiles.set(table, requeued);
          continue;
        }
        const path = shardFilePath(this.rootDir, table, encoded);
        // Only a MISSING file is an acceptable unlink outcome: any other
        // failure (EBUSY/EPERM from a scanner holding the handle) must
        // propagate so the flush error path keeps the dirty/stale marks and
        // retries — swallowing it would let `known` claim the file is gone
        // while its rows reload on the next restart.
        this.writtenFingerprints.delete(path);
        await unlinkIgnoringMissing(path);
        await unlinkIgnoringMissing(`${path}.bak`);
        known.delete(encoded);
        this.lazyDiscoveredShards.get(table)?.delete(encoded);
      }
    }
    for (const key of effectiveDirty) {
      if (rowsByShard.has(key)) continue;
      // A dirty key with no rows in the regroup means the shard was emptied
      // by deletes ONLY when its rows were resident to begin with — full
      // table residency, or that unit loaded (#5592). Positive
      // evidence, not inference from absence: without it, an unloaded unit's
      // shard would be indistinguishable from an emptied one, and unlinking
      // here would destroy its file and backup. A dirty key for an unloaded
      // unit should not occur; requeue it defensively (into the LIVE dirty
      // map — flush swapped it out before this ran) so the mark survives
      // until the unit loads instead of being silently dropped.
      // Deliberately WITHOUT restoring this.dirty/dirtyTables: the mark is
      // vacuous by construction (every mutation path loads its unit first, so
      // an unloaded unit has no in-memory changes to persist), and setting
      // the flags here would make the safety timer re-run this no-op every
      // cycle and turn finishClose's drain-until-clean loop into a shutdown
      // hang. The next flush from any real cause re-captures the key via the
      // dirtyShards swap; dropping it at process exit loses nothing.
      if (!this.fullyResidentTables.has(table) && !this.loadedUnits.has(key)) {
        logger.warn(
          { table, shardKey: key },
          "[file-storage] Dirty shard key belongs to an unloaded unit; deferring its flush until the unit loads.",
        );
        const requeued = this.dirtyShards.get(table) ?? new Set<string>();
        requeued.add(key);
        this.dirtyShards.set(table, requeued);
        continue;
      }
      const encoded = encodeShardKey(key);
      if (!known.has(encoded)) continue;
      const path = shardFilePath(this.rootDir, table, encoded);
      this.writtenFingerprints.delete(path);
      await unlinkIgnoringMissing(path);
      await unlinkIgnoringMissing(`${path}.bak`);
      known.delete(encoded);
      this.lazyDiscoveredShards.get(table)?.delete(encoded);
    }
    // The processed marks were swapped out of the live map by flush(); marks
    // added DURING this flush (lazy unit loads) sit in the live map and keep
    // their files untouched until the next flush captures them together with
    // their paired dirty keys. A failed flush re-merges the captured marks.
    return known.size;
  }

  private async saveFileSnapshots(
    dirtyTables: Set<string>,
    dirtyShards: Map<string, Set<string>>,
    staleShards: Map<string, Set<string>>,
    recoveredPaths: ReadonlySet<string>,
  ) {
    mkdirSync(join(this.rootDir, "tables"), { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    const tables: Record<string, number> = {};
    const shards: Record<string, number> = {};

    for (const table of FILE_BACKED_TABLES) {
      const rows = this.rows(table);
      if (LAZY_UNIT_TABLES.has(table) && !this.fullyResidentTables.has(table)) {
        // Partial residency makes rows.length a lie (#5592). The
        // messages count is recoverable from the complete shard index; the
        // other lazy tables' totals are simply unknown and stay out of the
        // manifest — the boot mismatch walk skips lazy tables to match.
        if (table === "messages") tables[table] = this.messageShardIndex.size;
      } else {
        tables[table] = rows.length;
      }
      if (SHARDED_TABLE_SET.has(table)) {
        // Sharded tables never touch the flat path — leaving them in this
        // loop's recreate-if-missing branch would silently regrow a full
        // monolith on the very next flush (#4708).
        shards[table] = await this.saveShardedTable(
          table,
          rows,
          dirtyShards.get(table) ?? new Set(),
          staleShards.get(table),
          recoveredPaths,
        );
        continue;
      }
      const path = tableFilePath(this.rootDir, table);
      if (dirtyTables.has(table) || !existsSync(path)) {
        // Kept as the plain full rewrite (no skip, no yield): every built-in
        // table is sharded, so this path has no fingerprint to trust.
        const serializedRows = serializeTableRows(table, rows);
        await this.testHooks?.beforeTableWrite?.(table, serializedRows);
        this.writtenFingerprints.delete(path);
        await atomicWriteFile(path, serializedRows, { refreshBackup: !recoveredPaths.has(path) });
      }
    }

    const manifest: TableSnapshotManifest = {
      version: STORAGE_VERSION,
      savedAt: new Date().toISOString(),
      backend: "file-native",
      tables,
      shards,
    };
    const path = manifestPath(this.rootDir);
    const serializedManifest = JSON.stringify(manifest, null, 2);
    // savedAt changes on every flush, so the fingerprint covers everything
    // EXCEPT it: a flush that changed no shard list keeps the manifest file
    // (and its fsyncs) untouched. Nothing reads savedAt back.
    const { savedAt: _savedAt, ...manifestIdentity } = manifest;
    await this.writeSnapshotFile(path, serializedManifest, () => contentFingerprint(JSON.stringify(manifestIdentity)), {
      recoveredFromBackup: recoveredPaths.has(path),
      skipUnchanged: isStorageSkipUnchangedWritesEnabled(),
    });
    // No whole-set clear: the captured marks die with this batch on success,
    // and marks added DURING this flush (lazy unit loads recovering shards
    // from .bak) stay in the live set for the flush that writes them.
  }

  /**
   * Durable snapshot write. With `skipUnchanged` off (the default) this is
   * exactly the atomicWriteFile call it replaces. With it on
   * (STORAGE_SKIP_UNCHANGED_WRITES), the disk is skipped entirely when the
   * content fingerprint matches this process's last durable write to `path`
   * and the file still carries that write's size and mtime. Crash safety is
   * unchanged: a real write still goes through atomicWriteFile (.bak refresh,
   * tmp, fsync, rename), and a skipped write leaves the already-durable
   * identical file. A path recovered from .bak this flush is never skipped:
   * its primary is the corrupt copy that must be repaired.
   */
  private async writeSnapshotFile(
    path: string,
    content: string,
    fingerprint: () => string,
    options: { recoveredFromBackup: boolean; hookLabel?: string; skipUnchanged: boolean },
  ): Promise<void> {
    const { recoveredFromBackup, hookLabel, skipUnchanged } = options;
    if (hookLabel !== undefined) await this.testHooks?.beforeTableWrite?.(hookLabel, content);
    // Forget the old record BEFORE writing: a failed or partial write (or a
    // write made while the setting was off) must never leave a fingerprint
    // vouching for content that is not on disk.
    const previous = this.writtenFingerprints.get(path);
    this.writtenFingerprints.delete(path);
    if (!skipUnchanged) {
      await atomicWriteFile(path, content, { refreshBackup: !recoveredFromBackup });
      return;
    }
    const current = fingerprint();
    if (!recoveredFromBackup && previous && previous.fingerprint === current && fileStillMatches(path, previous)) {
      this.writtenFingerprints.set(path, previous);
      if (hookLabel !== undefined) this.testHooks?.onTableWriteSkipped?.(hookLabel);
      return;
    }
    await atomicWriteFile(path, content, { refreshBackup: !recoveredFromBackup });
    try {
      const stats = statSync(path);
      this.writtenFingerprints.set(path, { fingerprint: current, size: stats.size, mtimeMs: stats.mtimeMs });
    } catch (err) {
      // Non-fatal: no record only means the next flush writes this file again.
      logRateLimited(
        "warn",
        "file-storage.fingerprint-stat",
        err,
        "[file-storage] Could not record the written fingerprint for %s",
        path,
      );
    }
  }

  private installAutosave() {
    this.safetyTimer = setInterval(() => {
      void this.flush();
    }, SAFETY_SAVE_MS);
    this.safetyTimer.unref();

    this.beforeExitHandler = () => {
      void this.flush();
    };
    process.on("beforeExit", this.beforeExitHandler);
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
      contexts = [...contexts].sort((left, right) => {
        for (const ordering of this.orderings) {
          const leftSpec = orderSpec(ordering, left);
          const rightSpec = orderSpec(ordering, right);
          const comparison = compareValues(leftSpec.value, rightSpec.value);
          if (comparison !== 0) return leftSpec.direction === "desc" ? -comparison : comparison;
        }
        return 0;
      });
    }

    if (this.rowOffset > 0) contexts = contexts.slice(this.rowOffset);
    if (this.rowLimit !== null) contexts = contexts.slice(0, this.rowLimit);
    return contexts.map((ctx) => projectRow(ctx, this.projection));
  }

  then<TResult1 = Row[], TResult2 = never>(
    onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

export async function createFileNativeDB(testHooks?: FileNativeStoreTestHooks): Promise<FileNativeDB> {
  const rootDir = getFileStorageDir();
  const store = new FileTableStore(rootDir, testHooks);
  await store.initialize();

  const controller: FileNativeStoreController = {
    rootDir,
    flush: () => store.flush(true, true),
    close: () => store.close(),
    getQuarantinedTables: () => store.getQuarantinedTables(),
    getTableWriteGeneration: (table) => store.getTableWriteGeneration(table),
    registerTables: (tables) => store.registerTables(tables),
    getResidentChatUnits: () => store.getResidentChatUnits(),
    trimResidentChatUnits: (keep) => store.trimResidentChatUnits(keep),
    scanLazyTablesByChat: (tables, visit) => store.scanLazyTablesByChat(tables, visit),
    peekShardFiles: (table, options) => store.peekShardFiles(table, options),
    getFullyResidentLazyTables: () => store.getFullyResidentLazyTables(),
    inTransaction: () => store.inTransaction(),
    getResidentLazyRows: (table) => store.getResidentLazyRows(table),
    getStorageStats: () => store.getStorageStats(),
    ...(testHooks
      ? { markShardDirty: (table: string, shardKeys: Iterable<string>) => store.markDirty(table, shardKeys) }
      : {}),
  };

  let db: FileNativeDB;
  db = {
    select: store.select.bind(store) as FileNativeDB["select"],
    count: store.count.bind(store),
    insert: (table) => store.insert(table),
    update: (table) => store.update(table),
    delete: (table) => store.delete(table),
    transaction: (fn) => store.transaction(fn, db),
    readCommitted: (fn) => store.readCommitted(fn),
    _fileStore: controller,
  };
  return db;
}
