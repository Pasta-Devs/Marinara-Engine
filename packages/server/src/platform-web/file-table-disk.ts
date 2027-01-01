// platform/file-table-disk.ts for the phone build (#11270): the same table store, its loading, saving, recovery and
// migrations unchanged, made to wait for the files it reads synchronously. The phone's files (device-files.ts) hold
// a file's bytes only while it was made readable, so:
// - initialize() makes readable, for as long as it runs, every file it reads synchronously: the manifest and its
//   .bak, the whole-table files and the monoliths a migration still has to split (every .json and .json.bak directly
//   in tables/), the shard files of the tables that are not lazy, the persona merge marker, the message index an
//   earlier start kept (message-index-cache.ts), and every file it writes meanwhile (a migration reads back what it
//   wrote). The message shards that index does not cover are read one at a time through the wait below, except while a
//   message_swipes monolith waits for its migration, which reads every message shard at once; then they are readable
//   for the whole start;
// - waitForShardFiles makes a chat's shard files readable (each primary and its .bak) and lets them go once the
//   store has read them, in the synchronous stretch after the wait. The next wait fetches only after that, so waits
//   made one after another hold one wait's files at a time, however fast the storage answers.
// A synchronous read of a shard file that was not made readable throws FileNotReadyError, a ShardFilesNotReadyError.
import type * as Platform from "../platform/file-table-disk.js";
import * as NodeDisk from "../platform/file-table-disk.js";
import { LAZY_UNIT_TABLES } from "../db/file-table-store.js";
import { SHARDED_TABLES } from "../db/file-table-rows.js";
import type { ShardFileRef } from "../db/shard-file-wait.js";
import { GROUP_FILE_NAME } from "../platform/grouped-table-files.js";
import { PERSONA_LIBRARY_MERGE_MARKER } from "../db/persona-library-migration.js";
import { MESSAGE_INDEX_CACHE_FILENAME } from "../platform/message-index-cache.js";
import { findInfo, makeReadable, namesIn } from "./device-files.js";
import { join } from "./node/path.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./file-table-disk.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const StorageFormatTooNewError = NodeDisk.StorageFormatTooNewError;
export const storageSerializationForTests = NodeDisk.storageSerializationForTests;

const isJsonOrBackup = (name: string) => name.endsWith(".json") || name.endsWith(".json.bak");
/** A package table's grouped files (grouped-table-files.ts), read at startup when its table is already known. */
const isGroupedTableFile = (name: string) => GROUP_FILE_NAME.test(name) || name.startsWith("layout.");

/** The .json and .json.bak files directly in `folder`, none when it is missing. */
function jsonFilesIn(folder: string): string[] {
  if (!findInfo(folder)?.folder) return [];
  return namesIn(folder).flatMap(({ name, folder: isFolder }) =>
    !isFolder && (isJsonOrBackup(name) || isGroupedTableFile(name)) ? [join(folder, name)] : [],
  );
}

/** Every file initialize() reads synchronously, found by recording its reads in each kind of start. */
function startupFiles(rootDir: string): string[] {
  const tables = join(rootDir, "tables");
  const swipesMigrationPending = ["message_swipes.json", "message_swipes.json.bak"].some((name) =>
    findInfo(join(tables, name)),
  );
  return [
    join(rootDir, "manifest.json"),
    join(rootDir, "manifest.json.bak"),
    join(rootDir, PERSONA_LIBRARY_MERGE_MARKER),
    ...(LAZY_UNIT_TABLES.has("messages") ? [join(rootDir, MESSAGE_INDEX_CACHE_FILENAME)] : []),
    ...jsonFilesIn(tables),
    ...SHARDED_TABLES.filter(
      (table) => !LAZY_UNIT_TABLES.has(table) || (table === "messages" && swipesMigrationPending),
    ).flatMap((table) => jsonFilesIn(join(tables, table))),
  ];
}

export class FileTableDiskStore extends NodeDisk.FileTableDiskStore {
  private readonly storageRoot: string;
  /** Resolves once the last wait's files are let go. */
  private released: Promise<void> = Promise.resolve();

  constructor(...args: ConstructorParameters<typeof NodeDisk.FileTableDiskStore>) {
    super(...args);
    this.storageRoot = args[0];
  }

  override async initialize() {
    const lease = await makeReadable(startupFiles(this.storageRoot), { alsoWritesUnder: this.storageRoot });
    try {
      await super.initialize();
    } finally {
      lease.release();
    }
  }

  protected override async waitForShardFiles(files: readonly ShardFileRef[]): Promise<void> {
    const paths = files.flatMap(({ table, name, file }) => {
      if (file) return [join(this.storageRoot, "tables", table, file)];
      const primary = join(this.storageRoot, "tables", table, `${name}.json`);
      return [primary, `${primary}.bak`];
    });
    // Start-up's message index waits for one shard after another. Storage that answers before the timer below runs
    // would otherwise have every shard's bytes fetched before the first is let go.
    await this.released;
    const lease = await makeReadable(paths);
    // The store reads the files in the synchronous stretch after this resolves; a timer runs after that stretch.
    this.released = new Promise((resolve) =>
      setTimeout(() => {
        lease.release();
        resolve();
      }, 0),
    );
  }
}
