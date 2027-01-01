// The table store's disk work: it loads the table, shard and manifest files at startup and a chat's shards when the
// chat is first touched, saves dirty shards and the manifest, runs the storage-format migrations and holds the writer
// lease. The rows, queries and transactions are in db/file-table-store.ts, which FileTableDiskStore extends;
// db/file-backed-store.ts opens the store and passes it STORAGE_VERSION.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { chmod, copyFile, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { STORAGE_MIGRATION_NOTICE_SETTINGS_KEY, type StorageMigrationNotice } from "@marinara-engine/shared";
import { logger } from "../lib/logger.js";
import { isStorageSkipUnchangedWritesEnabled, isStorageYieldingSerializeEnabled } from "../config/runtime-config.js";
import { logRateLimited } from "../lib/log-rate-limit.js";
import { LEGACY_PERSONA_TABLE_NAMES, type LegacyPersonaTableName } from "../db/legacy-persona-tables.js";
import {
  findPersonaLibraryCollision,
  isSameMovedRow,
  mapLegacyPersonaRow,
  PERSONA_LIBRARY_MERGE_MARKER,
} from "../db/persona-library-migration.js";
import { assertFreeSpaceForMigration } from "../db/migration-free-space.js";
import { isRecord } from "../utils/large-json.js";
import { isPackedVector } from "../utils/packed-vector.js";
import {
  atomicWriteFile,
  corruptionTimestamp,
  hardenPrivateStorageTree,
  parseJsonFile,
  preserveMalformedRowSource,
  preserveMalformedRowSourceSync,
  PRIVATE_DIRECTORY_MODE,
  PRIVATE_FILE_MODE,
  quarantineUnrecoverableFiles,
  quarantineUnrecoverableFilesSync,
  textWriteSlices,
  unlinkIgnoringMissing,
} from "./durable-file.js";
import { acquireWriterLease, releaseWriterLease, type ActiveStorageWriterLease } from "./writer-lease.js";
import {
  MESSAGE_INDEX_CACHE_FILENAME,
  readMessageIndexCache,
  writeMessageIndexCache,
  type FileStamp,
  type HarvestedRows,
  type HarvestedShard,
} from "./message-index-cache.js";
import { decodeShardKey, encodeShardKey } from "./shard-file-names.js";
import type { ShardFileRef } from "../db/shard-file-wait.js";
import { storageCopyRunning, unlessCopyingStorage } from "../db/storage-copy-hold.js";
import {
  CONVERSION_FILE,
  GROUP_COUNT,
  GROUP_FILE_NAME,
  GroupedTableFiles,
  isGroupKey,
  LAYOUT_MARKER_FILES,
} from "./grouped-table-files.js";
import {
  fileBackedRowNeedsMigration,
  FileTableStore,
  LAZY_UNIT_LOAD_ORDER,
  LAZY_UNIT_TABLES,
  logStorageStep,
  migrateFileBackedRow,
  type FileNativeStoreTestHooks,
  type PeekedShardFile,
} from "../db/file-table-store.js";
import {
  FILE_BACKED_TABLES,
  getFileTableShardStrategy,
  getMeta,
  getRegisteredFileTable,
  normalizeRow,
  PACKAGE_TABLE_SET,
  tableNameOf,
  RETIRED_FILE_BACKED_TABLES,
  serializeTableRows,
  SHARDED_TABLE_SET,
  SHARDED_TABLES,
  drain,
  UNASSIGNED_SHARD_KEY,
  unpackVectorColumns,
  VECTOR_TEXT_COLUMNS,
  type FileBackedTable,
  type Row,
  type Table,
  type TableMeta,
} from "../db/file-table-rows.js";

type TableSnapshotManifest = {
  version: number;
  savedAt: string;
  backend: "file-native";
  tables: Record<string, number>;
  /** Shard-file count per sharded table — human diagnostics only, never read back. */
  shards?: Record<string, number>;
};

const SAFETY_SAVE_MS = 10_000;

/** Sentinel file marking an in-progress monolith->shard migration (#4708). */
const SHARD_MIGRATION_SENTINEL = ".migrating";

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

function tableFilePath(rootDir: string, table: string) {
  return join(rootDir, "tables", `${table}.json`);
}

/** The one row file a grouped table keeps: rows without a text key, written whole. */
const ORPHAN_ROWS_FILE = `${UNASSIGNED_SHARD_KEY}.json`;
/**
 * The name the restore steps give a copied archive. No key can have it: encodeShardKey never writes "_".
 * It is read only when the folder has no marker and no row files.
 */
const RESTORED_ARCHIVE_FILE = "restored_archive.json";
/** Row files handled before requests get a turn, and deleted before the next chance for a backup to start. */
const ROW_FILES_PER_STRETCH = 100;
const ROWS_PER_STEP = 1000;

/** How a package table's folder is laid out. The folder decides; `groupRows` only starts a conversion. */
function tableFolderLayout(entries: string[]) {
  const rowFiles = discoverShardPrimaries(entries).filter((name) => name !== ORPHAN_ROWS_FILE);
  const marker = LAYOUT_MARKER_FILES.some((name) => entries.includes(name));
  const groupFiles = entries.some((name) => GROUP_FILE_NAME.test(name));
  // Group files alone, with no conversion under way, lost their marker: they are the rows, not an empty table.
  const archive = entries.includes(RESTORED_ARCHIVE_FILE);
  // Beside a restored archive and nothing else, group files are a restore that did not finish.
  const restore = archive && !marker && rowFiles.length === 0;
  const grouped = restore || marker || (groupFiles && rowFiles.length === 0 && !entries.includes(CONVERSION_FILE));
  return { rowFiles, marker, groupFiles, archive, restore, grouped };
}

/** Read strictly: an archive taken for empty would be written over the table and then deleted. */
function readRestoredArchive(path: string): Row[] {
  const text = readFileSync(path, "utf8");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`${path} is not valid JSON.`, { cause: error });
  }
  if (!Array.isArray(value)) throw new Error(`${path} is not a JSON array of rows.`);
  return value.filter(isRecord) as Row[];
}

/** A JSON array written row by row, so a large table needs no single giant string. */
function* jsonArrayPieces(rows: readonly string[]) {
  yield "[";
  for (let index = 0; index < rows.length; index += 1) yield index > 0 ? `,${rows[index]}` : rows[index]!;
  yield "]";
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

function shardDirPath(rootDir: string, table: string) {
  return join(rootDir, "tables", table);
}

function shardFilePath(rootDir: string, table: string, encodedKey: string) {
  return join(shardDirPath(rootDir, table), `${encodedKey}.json`);
}

/** Shard data files only — never .bak/.tmp/.corrupt/.pre-shard/sentinel/artifact names. */
function isShardDataFileName(name: string) {
  return name !== RESTORED_ARCHIVE_FILE && /^[^.][^\\/]*\.json$/.test(name);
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

function fileStoreManifestExists(rootDir: string) {
  return existsSync(manifestPath(rootDir));
}

function tableSnapshotsExist(rootDir: string) {
  return existsSync(join(rootDir, "tables"));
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
 * large shard does not block requests while it is flushed. Small shards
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
        if (isPackedVector(row[key])) {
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
type WrittenFileFingerprint = FileStamp & { fingerprint: string };

function fileStillMatches(path: string, stamp: FileStamp): boolean {
  try {
    const stats = statSync(path);
    return stats.isFile() && stats.size === stamp.size && stats.mtimeMs === stamp.mtimeMs;
  } catch {
    // Missing or unreadable: not a match, so the flush writes it again.
    return false;
  }
}

/** A file's size and time now, or null when it is missing or its storage reports no time for it. */
function fileStamp(path: string): FileStamp | null {
  try {
    const { size, mtimeMs } = statSync(path);
    return mtimeMs > 0 ? { size, mtimeMs } : null;
  } catch {
    return null;
  }
}

/**
 * How long a message file must have been left alone before the start keeps what it read from it for the next one. A
 * file written again within one step of the file system's clock can keep its time, and its size can come out the same.
 * The coarsest clock in use is FAT's, with steps of 2 s; every later write then lands in a later step.
 */
const SETTLED_FILE_MS = 3_000;

/** The ids in a `messages` file's rows, with the chat that owns each. */
function harvestMessageRows(rows: readonly Row[]): HarvestedRows {
  const ids: string[] = [];
  const owners: Array<[number, string]> = [];
  let lastKey: string | null = null;
  for (const row of rows) {
    if (typeof row.id !== "string") continue;
    // A hand-edited or externally produced shard may carry the
    // column's dbName form, `chat_id`. A row whose chatId is
    // unusable still gets an index entry (its owning unit is the
    // unassigned shard, same rule as shardKeyForRow), so the
    // index is total over every string-id row on disk and an
    // id-scope miss EXACTLY means "no such message anywhere".
    const chatId = typeof row.chatId === "string" ? row.chatId : row.chat_id;
    const owningKey = typeof chatId === "string" && chatId ? chatId : UNASSIGNED_SHARD_KEY;
    if (owningKey !== lastKey) owners.push([ids.length, owningKey]);
    lastKey = owningKey;
    ids.push(row.id);
  }
  return { ids, owners };
}

/** Whether a shard file's text is a list, as parseJsonFile asks of it before it turns to the file's .bak. */
function holdsRows(text: string): boolean {
  try {
    return Array.isArray(JSON.parse(text));
  } catch {
    return false;
  }
}

/**
 * For a waiting host: reads what parseJsonFile will recover from, so that a refused read throws here. Refused
 * inside parseJsonFile, it would count as damage and move both files aside.
 */
function throwIfRefused(path: string) {
  const damaged = !existsSync(path) || !holdsRows(readFileSync(path, "utf8"));
  if (damaged && existsSync(`${path}.bak`)) readFileSync(`${path}.bak`, "utf8");
}

export class FileTableDiskStore extends FileTableStore {
  /** ENCODED shard filenames known on disk, so the flush never stats clean shards. */
  private knownShardFiles = new Map<string, Set<string>>();
  /** Manifest version read by the pre-migration gate; feeds the #4756 notice. */
  private preMigrationManifestVersion: number | null = null;
  /** Tables migrated monolith -> shards THIS boot; feeds the #4756 notice. */
  private migratedTables: string[] = [];
  /** Tables whose rows were rewritten into a new row format THIS boot (format 11: personas). */
  private convertedTables: string[] = [];
  private shardDirsCreated = new Set<string>();
  /**
   * Last durable write per snapshot path (shards and manifest). A flush whose
   * serialized content matches, while the file on disk still has the recorded
   * size and mtime, skips the tmp + fsync + rename and the .bak refresh: a
   * dirty mark that changed nothing (an update that set the same values, a
   * re-marked shard) does not rewrite a multi-megabyte chat.
   */
  private writtenFingerprints = new Map<string, WrittenFileFingerprint>();
  private safetyTimer: ReturnType<typeof setTimeout> | null = null;
  private beforeExitHandler: (() => void) | null = null;
  private writerLease: ActiveStorageWriterLease | null = null;
  /** What this start read or found unchanged in the `messages` files, while the kept message index lacks some of it. */
  private messageIndexToKeep: HarvestedShard[] | null = null;
  private messageIndexSave: Promise<void> | null = null;
  /** Package tables whose group files are the truth (#12231). */
  private grouped = new Map<string, GroupedTableFiles>();
  /** Grouped tables with no marker yet, written before their next group file. */
  private markerPending = new Set<string>();
  /** Tables loaded from a restored archive, which stays the truth until a save has written the marker. */
  private readonly restoring = new Set<string>();
  /**
   * Tables being converted, still saved as row files. `noted` holds every key saved since, to be added to the
   * group files at the switch, which a save does once `ready`.
   */
  private conversions = new Map<string, { files: GroupedTableFiles; noted: Set<string>; ready: boolean }>();
  /** Conversions and leftover deletions, one at a time, in the background. */
  private conversionRun: Promise<void> = Promise.resolve();

  constructor(
    private readonly rootDir: string,
    private readonly storageVersion: number,
    testHooks?: FileNativeStoreTestHooks,
  ) {
    super(testHooks);
  }

  private async acquireWriterLease() {
    this.writerLease = await acquireWriterLease(this.rootDir, this.testHooks);
  }

  private async releaseWriterLease() {
    // Another process may own the folder once the lease is gone.
    await this.messageIndexSave;
    await releaseWriterLease(this.writerLease);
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
        await this.conversionRun;
        await cleanup;
      } catch (releaseError) {
        throw new AggregateError([err, releaseError], "Storage initialization and writer-lease cleanup failed");
      }
      throw err;
    }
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
            if (isRecord(row) && typeof row.id === "string" && typeof row.chatId === "string") {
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
    const source = parsedRows.filter(isRecord);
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
      const saveAll = async () => {
        await this.transactionQueue;
        if (this.activeFlush) await this.activeFlush;
        while (this.dirty || this.dirtyTables.size > 0) {
          await this.flush(true, false, true);
          if (this.lastFlushError) throw this.lastFlushError;
        }
      };
      // Pending rows first: the process may be ended while a conversion finishes its step. The conversion
      // stops after the file it is writing, and nothing may write once the lease is gone.
      try {
        await saveAll();
      } finally {
        await this.conversionRun;
      }
      await saveAll();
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

  /** The names in a sharded table's folder, none before its first shard. */
  private shardDirEntries(table: string): string[] {
    try {
      return readdirSync(shardDirPath(this.rootDir, table));
    } catch {
      return [];
    }
  }

  protected packageTableFiles(table: string): ShardFileRef[] {
    const entries = this.shardDirEntries(table);
    const layout = tableFolderLayout(entries);
    if (layout.grouped) {
      const orphans = discoverShardPrimaries(entries).includes(ORPHAN_ROWS_FILE);
      return [
        ...(orphans ? [{ table, name: UNASSIGNED_SHARD_KEY }] : []),
        ...(layout.restore ? [RESTORED_ARCHIVE_FILE] : entries)
          .filter((file) => file === RESTORED_ARCHIVE_FILE || (file.startsWith("group_") && file.endsWith(".jsonl")))
          .map((file) => ({ table, name: file, file })),
      ];
    }
    return discoverShardPrimaries(entries).map((fileName) => ({
      table,
      name: fileName.slice(0, -".json".length),
    }));
  }

  protected override packageTableBackups(table: string): ShardFileRef[] {
    const layout = tableFolderLayout(this.shardDirEntries(table));
    if (!layout.grouped || layout.restore) return [];
    return this.groupedFiles(table, "")
      .backupsNeeded()
      .map((file) => ({ table, name: file, file }));
  }

  private groupedFiles(table: string, primaryKey: string): GroupedTableFiles {
    const dir = shardDirPath(this.rootDir, table);
    return new GroupedTableFiles(dir, table, primaryKey, this.testHooks?.beforeTableWrite);
  }

  /**
   * Reads a package table's existing shards, before the table is registered. Deliberately thinner than
   * the boot loader: the self-heal machinery there (re-home detection, duplicate
   * arbitration, malformed-row quarantine) exists to repair histories of format
   * migrations and interrupted flushes that a table the Engine has never written
   * cannot have. Corrupt-file recovery still applies, because that comes from
   * parseJsonFile and applies to any file on disk.
   *
   * With waitForShardFiles, a file the host's storage refuses to read, or a damaged file's .bak it refuses, throws out
   * of here before anything is moved or marked. Without the step such a file is recovered from its .bak or moved aside,
   * as a damaged one is with or without it: on a phone the refusal may be over by the next start, and nobody there can
   * put a moved file back.
   */
  protected *loadRegisteredTableRows(meta: TableMeta): Generator<void, Row[]> {
    // Rows, dirty marks and shard bookkeeping change only after the last yield. A dropped read can still leave
    // what it did to files (damaged copies, an archive set aside) and its quarantine entries.
    const dir = shardDirPath(this.rootDir, meta.name);
    const entries = this.shardDirEntries(meta.name);
    yield;
    const layout = tableFolderLayout(entries);
    if (layout.archive && !layout.restore) this.setArchiveAside(meta.name);
    if (layout.grouped) return yield* this.loadGroupedTableRows(meta);
    const primaries = discoverShardPrimaries(entries);
    if (this.waitForShardFiles) {
      for (const fileName of primaries) throwIfRefused(join(dir, fileName));
    }
    const known = new Set<string>();
    const rows: Row[] = [];
    const recoveredKeys = new Set<string>();
    const staleFiles = new Set<string>();
    const healed: string[] = [];
    for (const fileName of primaries) {
      yield;
      const encoded = fileName.slice(0, -".json".length);
      const path = join(dir, fileName);
      const { value, recoveredFromBackup, recoveredFromFallback, unreadablePaths } = parseJsonFile<Row[]>(
        path,
        [],
        Array.isArray,
      );
      const usable = (Array.isArray(value) ? value : []).filter(isRecord);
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
        healed.push(path);
        for (const row of normalized) {
          // shardKeyForRow knows only registered tables; a package table's shard key is its primary key.
          const key = row[meta.primaryKey!];
          recoveredKeys.add(typeof key === "string" && key ? key : UNASSIGNED_SHARD_KEY);
        }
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
    for (const path of healed) this.backupRecoveredPaths.add(path);
    if (healed.length > 0) {
      this.dirty = true;
      this.dirtyTables.add(meta.name);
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

  /** The group files, and the orphaned rows beside them. Row files still there are leftovers, never read. */
  private *loadGroupedTableRows(meta: TableMeta): Generator<void, Row[]> {
    const files = this.groupedFiles(meta.name, meta.primaryKey!);
    const { restore } = tableFolderLayout(this.shardDirEntries(meta.name));
    const stored = restore
      ? readRestoredArchive(join(files.dir, RESTORED_ARCHIVE_FILE))
      : yield* files.load(this.quarantinedTables);
    const rows: Row[] = [];
    for (const row of stored) {
      if (rows.length % ROWS_PER_STEP === 0) yield;
      rows.push(normalizeRow(meta, row));
    }
    yield;
    this.grouped.set(meta.name, files);
    // Damage found by the load is repaired by the next save, not only once a row of the group changes.
    if (restore) this.restoring.add(meta.name);
    // A restore is written without waiting for an edit.
    if (restore || files.needsRewrite) {
      this.dirty = true;
      this.dirtyTables.add(meta.name);
    }
    const orphans = join(files.dir, ORPHAN_ROWS_FILE);
    if (existsSync(orphans) || existsSync(`${orphans}.bak`)) {
      if (this.waitForShardFiles) throwIfRefused(orphans);
      const { value, recoveredFromBackup, recoveredFromFallback, unreadablePaths } = parseJsonFile<Row[]>(
        orphans,
        [],
        Array.isArray,
      );
      // Repaired at the next save, which must not copy the damaged primary over the .bak it was read from.
      if (recoveredFromBackup) {
        this.backupRecoveredPaths.add(orphans);
        this.dirty = true;
        this.dirtyTables.add(meta.name);
        const dirty = this.dirtyShards.get(meta.name) ?? new Set<string>();
        this.dirtyShards.set(meta.name, dirty.add(UNASSIGNED_SHARD_KEY));
      }
      // Both copies damaged: set aside, or the next save would write over them.
      if (recoveredFromFallback && unreadablePaths.length > 0) {
        const kept = quarantineUnrecoverableFilesSync(unreadablePaths, `table ${meta.name} orphaned rows`);
        if (kept.length > 0) this.quarantinedTables.push({ table: meta.name, files: kept });
      }
      // Not spread into push: a whole table's rows overflow the call stack.
      for (const row of value ?? []) if (isRecord(row)) rows.push(normalizeRow(meta, row as Row));
    }
    // Key order, as the row files load: a query without an order must not change with the layout.
    const names = new Map(
      rows.map((row) => {
        const key = row[meta.primaryKey!];
        return [row, `${encodeShardKey(isGroupKey(key) ? key : "")}.json`];
      }),
    );
    rows.sort((a, b) => (names.get(a)! < names.get(b)! ? -1 : names.get(a)! > names.get(b)! ? 1 : 0));
    if (tableFolderLayout(this.shardDirEntries(meta.name)).marker) {
      this.queueStorageWork(meta.name, () => this.deleteRowFiles(meta.name));
    } else if (!restore) {
      this.markerPending.add(meta.name);
    }
    return rows;
  }

  protected override holdStorageWork(turn: Promise<void>) {
    this.conversionRun = this.conversionRun.then(() => turn);
  }

  protected override groupPackageTables(tables: readonly unknown[]) {
    for (const candidate of tables) {
      let name: string;
      try {
        name = tableNameOf(candidate as Table);
      } catch {
        continue; // already reported by the registration
      }
      if (!PACKAGE_TABLE_SET.has(name) || getRegisteredFileTable(name) !== candidate) continue;
      if (!this.tables.has(name) || this.grouped.has(name) || this.conversions.has(name)) continue;
      const layout = tableFolderLayout(this.shardDirEntries(name));
      if (layout.rowFiles.length === 0 && !layout.groupFiles) {
        // Nothing to convert: grouped from the start.
        this.grouped.set(name, this.groupedFiles(name, getMeta(name).primaryKey!));
        this.markerPending.add(name);
      } else {
        this.queueStorageWork(name, () => this.convertTable(name));
      }
    }
  }

  private queueStorageWork(table: string, work: () => Promise<void>) {
    // Outside any transaction of the caller's, and after its synchronous stretch.
    this.outsideTransaction(() => {
      this.conversionRun = this.conversionRun
        .then(() => new Promise<void>((resolve) => setImmediate(resolve)))
        .then(() => (this.writesClosed ? undefined : work()))
        .catch((error: unknown) => {
          logger.warn(
            error,
            "[file-storage] Background work on package table %s failed; it retries next start.",
            table,
          );
        });
    });
  }

  /** Waits for every backup to end. Answers false when the store is closing instead. */
  private async waitForStorageCopies(): Promise<boolean> {
    while (storageCopyRunning() && !this.writesClosed) await new Promise((resolve) => setTimeout(resolve, 100));
    return !this.writesClosed;
  }

  /** Converts a table from one file per row. Until the switch the row files are the truth and saves write them. */
  private async convertTable(table: string) {
    // A second registration queued this before the first conversion switched the table.
    if (this.grouped.has(table)) return;
    if (!(await this.waitForStorageCopies())) return;
    const dir = shardDirPath(this.rootDir, table);
    const { rowFiles } = tableFolderLayout(this.shardDirEntries(table));
    const files = this.groupedFiles(table, getMeta(table).primaryKey!);
    const conversion = { files, noted: new Set<string>(), ready: false };
    try {
      let bytes = 0;
      for (const [index, name] of rowFiles.entries()) {
        // Requests are served while this runs, and a table has a file per row.
        if (index % ROW_FILES_PER_STRETCH === 0) await yieldToEventLoop();
        if (this.writesClosed) return;
        bytes += existingFileBytes(join(dir, name), `${join(dir, name)}.bak`);
      }
      // The archive and both copies of every group go beside the row files.
      assertFreeSpaceForMigration(
        this.rootDir,
        3 * bytes + 2 * GROUP_COUNT * MIGRATION_SHARD_FILE_MIN_BYTES,
        `the ${table} table`,
      );
      // As a save of its own, so no other save writes the manifest at the same time.
      while (this.activeFlush) await this.activeFlush;
      const manifest = this.writeManifestVersionToBothCopies();
      this.activeFlush = manifest
        .catch(() => undefined)
        .finally(() => {
          this.activeFlush = null;
        });
      await manifest;
      mkdirSync(dir, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
      await atomicWriteFile(join(dir, CONVERSION_FILE), "", { refreshBackup: false, requireFlush: true });
      await this.archiveRowFiles(table, rowFiles);

      this.conversions.set(table, conversion);
      // Only committed rows: what changes from here on is noted by the saves.
      while (this.activeFlush || this.activeTransactionCount > 0) {
        await this.activeFlush;
        await this.waitForTransactions();
      }
      const rows = this.rows(table).slice();
      if (!(await files.writeAll(rows, () => this.waitForStorageCopies()))) return;
      conversion.ready = true;
      // A save does the switch. One that can't yet (a backup, a transaction) leaves it to the next.
      while (this.conversions.get(table) === conversion && (await this.waitForStorageCopies())) {
        await this.flush(true, false, true);
        // A save that fails elsewhere keeps the switch from happening: force one only as rarely as saves retry.
        let waited = 0;
        do await new Promise((resolve) => setTimeout(resolve, 100));
        while ((waited += 100) < (this.lastFlushError ? SAFETY_SAVE_MS : 100) && !this.writesClosed);
      }
    } catch (error) {
      // Once switched, the group files are the rows: there is nothing left to abandon.
      if (this.grouped.get(table) !== files) return this.abandonConversion(table, error);
    }
    if (this.grouped.get(table) === files) await this.deleteRowFiles(table);
  }

  private abandonConversion(table: string, error: unknown) {
    this.conversions.delete(table);
    logger.warn(error, "[file-storage] Could not convert package table %s; it keeps one file per row for now.", table);
    const dir = shardDirPath(this.rootDir, table);
    for (const name of this.shardDirEntries(table)) {
      if (GROUP_FILE_NAME.test(name)) rmSync(join(dir, name), { force: true });
    }
    rmSync(join(dir, CONVERSION_FILE), { force: true });
  }

  /** Both copies, so that no older build accepts the folder even if one is lost. */
  private async writeManifestVersionToBothCopies() {
    const path = manifestPath(this.rootDir);
    let held: Partial<TableSnapshotManifest> = {};
    for (const copy of [path, `${path}.bak`]) {
      try {
        held = JSON.parse(await readFile(copy, "utf8")) as TableSnapshotManifest;
        break;
      } catch {
        // Missing or damaged: the other copy, or a fresh manifest the next save fills in.
      }
    }
    const content = JSON.stringify(
      { savedAt: new Date().toISOString(), tables: {}, ...held, backend: "file-native", version: this.storageVersion },
      null,
      2,
    );
    for (const copy of [path, `${path}.bak`]) {
      await atomicWriteFile(copy, content, { refreshBackup: false, requireFlush: true });
    }
  }

  /**
   * Keeps the rows of the row files, as they are on disk, in `<table>.json.pre-v14`. To restore, stop the server,
   * empty the table's folder but keep orphaned-rows.json and orphaned-rows.json.bak, put a copy of the archive in it as restored_archive.json, and start.
   * ponytail: a file is loaded as one string, so an archive over about 512 MB cannot be restored by copying it.
   */
  private async archiveRowFiles(table: string, rowFiles: string[]) {
    const dir = shardDirPath(this.rootDir, table);
    const rows: string[] = [];
    for (const name of rowFiles) {
      if (this.writesClosed) return;
      for (const path of [join(dir, name), `${join(dir, name)}.bak`]) {
        try {
          const value: unknown = JSON.parse(await readFile(path, "utf8"));
          if (!Array.isArray(value)) continue;
          for (const row of value) if (isRecord(row)) rows.push(JSON.stringify(row));
          break;
        } catch {
          // Gone since it was listed, or damaged: the .bak, and failing that the row was never loaded.
        }
      }
    }
    if (rows.length === 0) return;
    const name = `${table}.json.pre-v14`;
    const held = new Set<string>();
    for (const entry of readdirSync(join(this.rootDir, "tables"))) {
      if (!entry.startsWith(name) || entry.includes(".tmp-")) continue;
      // Parsing and writing an archive are each one long step.
      if (this.writesClosed) return;
      try {
        for (const row of JSON.parse(await readFile(join(this.rootDir, "tables", entry), "utf8")) as unknown[]) {
          held.add(JSON.stringify(row));
        }
      } catch (err) {
        logger.warn(err, "[file-storage] Couldn't read the archive %s; keeping it and writing another", entry);
      }
    }
    // An interrupted conversion finds its rows already kept. An archive is never written over.
    if (this.writesClosed || rows.every((row) => held.has(row))) return;
    const path = `${tableFilePath(this.rootDir, table)}.pre-v14`;
    const target = existsSync(path) ? `${path}-${corruptionTimestamp()}` : path;
    await this.testHooks?.beforeTableWrite?.(name, "");
    await atomicWriteFile(target, jsonArrayPieces(rows), { refreshBackup: false, requireFlush: true });
    logger.info("[file-storage] Kept %d rows of %s as they were in %s", rows.length, table, target);
  }

  /**
   * The switch, inside a save with no transaction open: the group files get what was saved since they were
   * written, then the marker. From the marker on they are the truth. False leaves the table as it was.
   */
  private async switchToGroups(table: string, rows: Row[], dirtyKeys: Set<string>): Promise<boolean> {
    const { files, noted } = this.conversions.get(table)!;
    let switched = false;
    await unlessCopyingStorage(async () => {
      try {
        await files.save(rows, new Set(noted));
        await files.writeMarker();
      } catch (error) {
        // A marker on disk makes the group files the truth, and they are complete by then.
        if (!LAYOUT_MARKER_FILES.some((name) => existsSync(join(files.dir, name)))) {
          this.abandonConversion(table, error);
          return;
        }
        logger.warn(error, "[file-storage] Package table %s is converted, but its marker has no second copy", table);
      }
      this.conversions.delete(table);
      this.grouped.set(table, files);
      for (const key of dirtyKeys) if (isGroupKey(key)) dirtyKeys.delete(key);
      rmSync(join(files.dir, CONVERSION_FILE), { force: true });
      switched = true;
      logger.info("[file-storage] Package table %s now keeps its rows in %d files", table, GROUP_COUNT);
    });
    return switched;
  }

  /** Row files beside a marker are leftovers. One newer than the marker was put there by someone, and stays. */
  private async deleteRowFiles(table: string) {
    const dir = shardDirPath(this.rootDir, table);
    // A crash just after the marker leaves this, and it would hide the rows if both markers were lost.
    rmSync(join(dir, CONVERSION_FILE), { force: true });
    const marked = Math.max(...LAYOUT_MARKER_FILES.map((name) => fileStamp(join(dir, name))?.mtimeMs ?? 0));
    const paths: string[] = [];
    let kept = 0;
    for (const [index, name] of tableFolderLayout(this.shardDirEntries(table)).rowFiles.entries()) {
      if (index % ROW_FILES_PER_STRETCH === 0) await yieldToEventLoop();
      if (this.writesClosed) return;
      const pair = [join(dir, name), `${join(dir, name)}.bak`];
      if (marked && pair.some((path) => (fileStamp(path)?.mtimeMs ?? 0) > marked)) {
        kept += 1;
        continue;
      }
      paths.push(...pair);
    }
    if (kept) {
      logger.warn("[file-storage] Kept %d row files of %s that are newer than the converted table.", kept, table);
    }
    for (let start = 0; start < paths.length && (await this.waitForStorageCopies());) {
      await unlessCopyingStorage(async () => {
        for (const path of paths.slice(start, start + ROW_FILES_PER_STRETCH)) await unlinkIgnoringMissing(path);
        start += ROW_FILES_PER_STRETCH;
      });
    }
  }

  /**
   * A copy beside rows is not read. Renamed, so that it can't be restored by itself once the rows are gone: at
   * once, so that a stop can't come first, and from the queue only while a backup copies or after a failure.
   */
  private setArchiveAside(table: string) {
    const path = join(shardDirPath(this.rootDir, table), RESTORED_ARCHIVE_FILE);
    const aside = `${path}.unused-${corruptionTimestamp()}`;
    const warn = () =>
      logger.warn(
        "[file-storage] %s already has rows, so the restored archive was not read and is now %s. To restore it, stop the server and empty the folder first, but keep orphaned-rows.json and orphaned-rows.json.bak.",
        table,
        aside,
      );
    if (!storageCopyRunning()) {
      try {
        renameSync(path, aside);
        return warn();
      } catch {
        // Tried again from the queue, which logs why it can't.
      }
    }
    this.queueStorageWork(table, async () => {
      while (existsSync(path) && (await this.waitForStorageCopies())) {
        if (await unlessCopyingStorage(() => rename(path, aside))) warn();
      }
    });
  }

  /** The archive of a restore this process has finished: the marker makes the group files the truth. */
  private async deleteRestoredArchive(table: string) {
    const path = join(shardDirPath(this.rootDir, table), RESTORED_ARCHIVE_FILE);
    while (await this.waitForStorageCopies()) {
      if (await unlessCopyingStorage(() => unlinkIgnoringMissing(path))) return;
    }
  }

  private async saveGroupedTable(
    table: string,
    rows: Row[],
    dirtyKeys: Set<string>,
    recoveredPaths: ReadonlySet<string>,
  ): Promise<number> {
    const files = this.grouped.get(table)!;
    const restoring = this.restoring.has(table);
    if (dirtyKeys.size === 0 && !files.needsRewrite && !restoring) return GROUP_COUNT;
    if (restoring) {
      await this.writeManifestVersionToBothCopies();
      dirtyKeys.add(UNASSIGNED_SHARD_KEY);
    }
    if (this.markerPending.has(table)) {
      await this.writeManifestVersionToBothCopies();
      await files.writeMarker();
      rmSync(join(files.dir, CONVERSION_FILE), { force: true });
      this.markerPending.delete(table);
    }
    if (dirtyKeys.has(UNASSIGNED_SHARD_KEY)) {
      const orphans = rows.filter((row) => this.shardKeyForRow(table, row) === UNASSIGNED_SHARD_KEY);
      const path = join(files.dir, ORPHAN_ROWS_FILE);
      if (orphans.length > 0) {
        const text = serializeTableRows(table, orphans);
        await this.writeSnapshotFile(path, text, () => contentFingerprint(text), {
          recoveredFromBackup: recoveredPaths.has(path),
          hookLabel: `${table}/${UNASSIGNED_SHARD_KEY}`,
          skipUnchanged: false,
        });
      } else {
        this.writtenFingerprints.delete(path);
        await unlinkIgnoringMissing(path);
        await unlinkIgnoringMissing(`${path}.bak`);
      }
      dirtyKeys.delete(UNASSIGNED_SHARD_KEY);
    }
    if (!restoring) {
      await files.save(rows, dirtyKeys);
      return GROUP_COUNT;
    }
    // Every group whole, then the marker. Until it is there the archive is the truth, and a failure starts over.
    await files.writeAll(rows, async () => true);
    await files.writeMarker();
    this.restoring.delete(table);
    logger.info("[file-storage] Restored package table %s from its archive into %d files", table, GROUP_COUNT);
    dirtyKeys.clear();
    this.queueStorageWork(table, () => this.deleteRestoredArchive(table));
    return GROUP_COUNT;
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
          read: async () => {
            if (this.waitForShardFiles) await this.waitForShardFiles([{ table, name }]);
            return JSON.parse(readFileSync(path, "utf8")) as unknown;
          },
          readInBackground: async () => JSON.parse(await readFile(path, "utf8")) as unknown,
        };
      });
  }

  /** Bytes on disk of a chat unit's shard files, for the load timing line only. */
  protected unitShardBytes(encoded: string): number {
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
   * Reads, recovers, and normalizes ONE shard file — the same per-file
   * pipeline the eager boot loop runs, in synchronous form. Healing marks
   * (recovered/malformed/migrated/foreign rows) are recorded here, at load
   * time, because boot never parses lazy shards: a dirty key for a unit that
   * is only now becoming resident can flush safely, where a boot-time mark
   * for an unloaded unit could not.
   */
  protected loadShardFileSync(table: string, encoded: string): Row[] {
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
    const source = parsedRows.filter(isRecord);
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
      toFormat: this.storageVersion,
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
   * Format 11 rewrites persona shards that a format-10 build reads as empty. The manifest is
   * written last in a flush, so a flush failing after the persona shards would leave format-11
   * rows under a format-10 manifest that the downgrade guards approve. Raise the version first;
   * every other manifest field is left for the flush to rewrite.
   */
  private async raiseManifestVersionBeforeRewrite(version = this.storageVersion) {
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

  /**
   * Forward version gate, run before the shard migration: a manifest written
   * by a NEWER storage format means this build cannot read the directory, so
   * it must not mutate it either. An unparseable or absent manifest falls
   * through to the existing recovery paths — loadFileSnapshots re-checks the
   * version with full .bak recovery.
   */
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
    if (typeof version === "number" && version > this.storageVersion) {
      throw new StorageFormatTooNewError(version, this.storageVersion);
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
      // format instead of silently misreading it. This only protects
      // downgrades ONTO builds since #4708: older ones never read the version
      // at all, which is why the primary downgrade guard lives in the
      // launcher/updater.
      const manifestVersion = result.value?.version;
      declaredTableCounts = result.value?.tables;
      if (typeof manifestVersion === "number" && manifestVersion > this.storageVersion) {
        throw new StorageFormatTooNewError(manifestVersion, this.storageVersion);
      }
      // Any manifest whose version is not exactly STORAGE_VERSION must be
      // rewritten promptly — stale (a crash between the migration and its
      // first flush leaves sharded data under a version-2 manifest), absent
      // (tables exist but manifest.json was lost), or non-numeric. The
      // launcher/updater downgrade guard trusts manifest.version, and a
      // lagging or missing value would let it approve a downgrade onto data
      // the older build cannot read (#4708).
      needsManifestRewrite =
        result.recoveredFromBackup || result.recoveredFromFallback || manifestVersion !== this.storageVersion;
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
      const source = parsedRows.filter(isRecord);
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
      // A package table an earlier store of this process registered, grouped on disk.
      if (PACKAGE_TABLE_SET.has(table) && tableFolderLayout(entries).grouped) {
        if (this.waitForShardFiles) {
          await this.waitForShardFiles([...this.packageTableFiles(table), ...this.packageTableBackups(table)]);
        }
        const rows = drain(this.loadRegisteredTableRows(meta));
        this.tables.set(table, rows);
        counts[table] = rows.length;
        continue;
      }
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
          // are dropped right after the ids are read. A file with the size and
          // time it had when an earlier start read it is not read again: what
          // that start learned is kept in the message index cache (#11270).
          const kept = readMessageIndexCache(
            () => readFileSync(join(this.rootDir, MESSAGE_INDEX_CACHE_FILENAME), "utf8"),
            this.storageVersion,
          );
          const settledBefore = Date.now() - SETTLED_FILE_MS;
          const toKeep: HarvestedShard[] = [];
          let filesRead = 0;
          let learned = false;
          for (const fileName of dataFiles) {
            const encoded = fileName.slice(0, -".json".length);
            const path = join(dir, fileName);
            // Taken before the read and compared after it, so content is never kept under an older file's stamp.
            const stamp = fileStamp(path);
            const keptShard = kept.get(encoded);
            if (stamp && keptShard && stamp.size === keptShard.size && stamp.mtimeMs === keptShard.mtimeMs) {
              this.indexHarvestedRows(encoded, keptShard);
              toKeep.push(keptShard);
              continue;
            }
            filesRead += 1;
            // A host whose reads are asynchronous makes each shard readable first (#11270); Node never waits here.
            if (this.waitForShardFiles) await this.waitForShardFiles([{ table, name: encoded }]);
            const { value, recoveredFromBackup, recoveredFromFallback, unreadablePaths } = parseJsonFile<Row[]>(
              path,
              [],
              Array.isArray,
            );
            const parsedRows = Array.isArray(value) ? value : [];
            const usableRows = parsedRows.filter(isRecord);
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
            const harvested = harvestMessageRows(usableRows);
            this.indexHarvestedRows(encoded, harvested);
            // Kept only when nothing about the file needed repair, so a file that does is read, and repaired, at
            // every start until it is sound.
            const sound = !recoveredFromBackup && !recoveredFromFallback && usableRows.length === parsedRows.length;
            if (sound && stamp && stamp.mtimeMs < settledBefore && fileStillMatches(path, stamp)) {
              toKeep.push({ name: encoded, ...stamp, ...harvested });
              learned = true;
            }
          }
          // Also when a kept file is gone or changed: its entry goes.
          if (learned || toKeep.length !== kept.size) this.messageIndexToKeep = toKeep;
          logger.debug("[file-storage] Read %d of %d message files at start", filesRead, dataFiles.length);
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
        const source = parsedRows.filter(isRecord);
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
      // Concatenated shards interleave rows. Normalize the order so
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
    if (LAZY_UNIT_TABLES.size > 0) {
      if (this.waitForShardFiles) await this.loadWithShardFiles({ units: [UNASSIGNED_SHARD_KEY], tables: [] });
      else this.ensureUnitsLoaded([UNASSIGNED_SHARD_KEY]);
    }
    logger.info({ tables: counts }, `[file-storage] Loaded file-native data from ${this.rootDir}`);
  }

  /**
   * Files one `messages` file's ids in the message index, whether they were just read or kept from an earlier start,
   * and notes the chats whose rows sit in it although they are another chat's.
   */
  private indexHarvestedRows(encoded: string, { ids, owners }: HarvestedRows) {
    for (const [position, [first, owningKey]] of owners.entries()) {
      const end = owners[position + 1]?.[0] ?? ids.length;
      for (let index = first; index < end; index += 1) this.messageShardIndex.set(ids[index]!, owningKey);
      // A row filed in another unit's shard would be invisible to its
      // owning unit's loads — record where it physically lives.
      if (encodeShardKey(owningKey) !== encoded) {
        const strayFiles = this.messageStrayFilesByUnit.get(owningKey) ?? new Set<string>();
        strayFiles.add(encoded);
        this.messageStrayFilesByUnit.set(owningKey, strayFiles);
      }
    }
  }

  /**
   * Keeps what this start learned from the message files for the next one, when the kept file lacks some of it. The
   * host calls it once the server answers (startCoreBackgroundWork), never during the start or a save. It writes the
   * start's own snapshot, not the live index, which changes as people chat. A failed write costs the next start time.
   */
  async saveMessageIndexCache(): Promise<void> {
    const files = this.messageIndexToKeep;
    this.messageIndexToKeep = null;
    if (!files || this.writesClosed) return;
    const startedAt = performance.now();
    this.messageIndexSave = writeMessageIndexCache(
      join(this.rootDir, MESSAGE_INDEX_CACHE_FILENAME),
      this.storageVersion,
      files,
    ).then(
      () => {
        logger.debug(
          "[file-storage] Kept the message index of %d files for the next start in %d ms",
          files.length,
          Math.round(performance.now() - startedAt),
        );
      },
      (err: unknown) => {
        logger.warn(err, "[file-storage] Could not keep the message index; the next start reads every message file");
      },
    );
    await this.messageIndexSave;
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
    if (this.grouped.has(table)) return this.saveGroupedTable(table, rows, dirtyKeys, recoveredPaths);
    const conversion = this.conversions.get(table);
    if (conversion) {
      for (const key of dirtyKeys) conversion.noted.add(key);
      // writesClosed: closing saves row files, and the next start converts again.
      if (conversion.ready && this.activeTransactionCount === 0 && !this.writesClosed) {
        if (await this.switchToGroups(table, rows, dirtyKeys))
          return this.saveGroupedTable(table, rows, dirtyKeys, recoveredPaths);
      }
    }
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
    // With waitForShardFiles, a load round that runs during this flush's writes can bring in a stray row of a chat
    // whose own files load in the next round (#11270). A chat not loaded at this grouping keeps its shard for a later
    // flush, even if it loads before its group is reached: written from this group, its shard would hold the stray
    // alone, and over a shard that only has its .bak left, the next load would read it, not the .bak.
    const unloadedAtGrouping =
      this.waitForShardFiles && LAZY_UNIT_TABLES.has(table) && !this.fullyResidentTables.has(table)
        ? new Set([...rowsByShard.keys()].filter((key) => !this.loadedUnits.has(key)))
        : null;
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
      if (unloadedAtGrouping?.has(key) && !effectiveDirty.has(key)) continue;
      // With skip-unchanged off and yielding set to false this is a plain
      // serializeTableRows + atomicWriteFile.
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
      // Register the shard in the lazy discovery index too (#5592): an
      // EVICTED unit reloads through it, so a chat created after boot
      // would otherwise reload permanently empty.
      if (LAZY_UNIT_TABLES.has(table)) {
        const discovered = this.lazyDiscoveredShards.get(table) ?? new Set<string>();
        discovered.add(encoded);
        this.lazyDiscoveredShards.set(table, discovered);
        // Its rows are in memory, so the file counts as read. Otherwise the next whole-table load reads a chat's first
        // file back and brings back every row deleted since this flush took its rows.
        if (this.fullyResidentTables.has(table) || this.loadedUnits.has(key)) {
          const read = this.loadedShardEncodings.get(table) ?? new Set<string>();
          read.add(encoded);
          this.loadedShardEncodings.set(table, read);
        }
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

  protected async saveFileSnapshots(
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
      version: this.storageVersion,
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
   * a plain atomicWriteFile. With it on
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
