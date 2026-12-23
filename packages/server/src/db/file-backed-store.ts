// File-Native Storage
//
// Marinara stores user data as JSON table snapshots under DATA_DIR/storage.
// This in-memory table store persists dirty tables back to those files.
// db/file-table-store.ts holds the tables in memory and runs the queries and transactions without importing a Node
// module; platform/file-table-disk.ts extends it with the loads, saves, migrations and the writer lease (#10605). This
// file opens the store, declares STORAGE_VERSION and keeps every name importable from here.
import { getFileStorageDir } from "../config/runtime-config.js";
import { FileTableDiskStore } from "../platform/file-table-disk.js";
import type { FileNativeDB, FileNativeStoreController, FileNativeStoreTestHooks } from "./file-table-store.js";

export {
  isLazyUnitTable,
  type FileNativeDB,
  type FileNativeStoreController,
  type FileNativeStoreTestHooks,
  type FileStoreStats,
  type PeekedShardFile,
} from "./file-table-store.js";
export { ShardFilesNotReadyError, type ShardFileNeeds, type ShardFileRef } from "./shard-file-wait.js";
export { StorageFormatTooNewError, storageSerializationForTests } from "../platform/file-table-disk.js";
export { encodeShardKey } from "../platform/shard-file-names.js";

// The table lists, cascades and row logic live in file-table-rows.ts (#10605); these names stay importable from here.
export {
  FILE_BACKED_TABLES,
  getFileTableShardStrategy,
  IMPORTED_GAME_ENGINE_ANCHOR_PREFIX,
  SHARDED_TABLES,
} from "./file-table-rows.js";

export { MESSAGE_INDEX_CACHE_FILENAME } from "../platform/message-index-cache.js";

// The writer-lease code lives in platform/ (#10605); these names stay importable from here.
export {
  linuxProcessStartTimeMs,
  STORAGE_WRITER_LEASE_FILENAME,
  STORAGE_WRITER_LIVENESS_FILENAME,
  STORAGE_WRITER_OWNER_FILENAME,
  StorageWriterLeaseError,
  writerLeaseBootIdsMatch,
  writerLeaseStorageIsMachineLocal,
  writerLeaseWindowsStorageIsMachineLocal,
} from "../platform/writer-lease.js";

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

export async function createFileNativeDB(testHooks?: FileNativeStoreTestHooks): Promise<FileNativeDB> {
  const rootDir = getFileStorageDir();
  const store = new FileTableDiskStore(rootDir, STORAGE_VERSION, testHooks);
  await store.initialize();
  return fileNativeDBForStore(store, rootDir, testHooks);
}

/**
 * The database object for a store that initialize() has opened. createFileNativeDB uses it; so can a host that
 * opens a FileTableDiskStore subclass of its own, such as one with waitForShardFiles (#11270).
 */
export function fileNativeDBForStore(
  store: FileTableDiskStore,
  rootDir: string,
  testHooks?: FileNativeStoreTestHooks,
): FileNativeDB {
  const controller: FileNativeStoreController = {
    rootDir,
    flush: () => store.flush(true, true),
    close: () => store.close(),
    saveMessageIndexCache: () => store.saveMessageIndexCache(),
    getQuarantinedTables: () => store.getQuarantinedTables(),
    getTableWriteGeneration: (table) => store.getTableWriteGeneration(table),
    registerTables: (tables) => store.registerTables(tables),
    getResidentChatUnits: () => store.getResidentChatUnits(),
    trimResidentChatUnits: (keep) => store.trimResidentChatUnits(keep),
    scanLazyTablesByChat: (tables, visit) => store.scanLazyTablesByChat(tables, visit),
    peekShardFiles: (table, options) => store.peekShardFiles(table, options),
    getFullyResidentLazyTables: () => store.getFullyResidentLazyTables(),
    inTransaction: () => store.inTransaction(),
    outsideTransaction: (fn) => store.outsideTransaction(fn),
    getResidentLazyRows: (table) => store.getResidentLazyRows(table),
    getStorageStats: () => store.getStorageStats(),
    ...(testHooks
      ? { markShardDirty: (table: string, shardKeys: Iterable<string>) => store.markDirty(table, shardKeys) }
      : {}),
  };

  let db: FileNativeDB;
  db = {
    select: store.select.bind(store) as FileNativeDB["select"],
    count: store.count.bind(store) as FileNativeDB["count"],
    insert: (table) => store.insert(table),
    update: (table) => store.update(table),
    delete: (table) => store.delete(table),
    transaction: (fn) => store.transaction(fn, db),
    readCommitted: (fn) => store.readCommitted(fn),
    _fileStore: controller,
  };
  return db;
}
