// Tables a job may change without saving anything: a tracker backfill (#11942) runs the trackers over old messages with
// the storages and result handlers of a retry, and only its end result may reach the chat.
import type { DB } from "./connection.js";
import { FILE_BACKED_TABLES, tableNameOf, type Row, type Table } from "./file-table-rows.js";
import { FileTableStore } from "./file-table-store.js";

/** The table store without its disk half: nothing is loaded, nothing is written. */
class MemoryTableStore extends FileTableStore {
  constructor() {
    super();
    for (const table of FILE_BACKED_TABLES) this.fullyResidentTables.add(table);
  }
  override markDirty() {}
  protected async saveFileSnapshots() {}
  protected loadShardFileSync(): Row[] {
    return [];
  }
  protected unitShardBytes() {
    return 0;
  }
  protected packageTableFiles() {
    return [];
  }
  protected *loadRegisteredTableRows(): Generator<void, Row[]> {
    return [];
  }
}

/**
 * `db` with `scratchTables` kept apart: they start empty, live in memory and go away with the returned object. Every
 * other table is read and written in `db` as usual. A join must not mix the two.
 */
export function withScratchTables(db: DB, scratchTables: readonly Table[]): DB {
  const memory = new MemoryTableStore();
  const memoryDb = memory as unknown as Pick<DB, "select" | "count" | "insert" | "update" | "delete">;
  const names = new Set(scratchTables.map(tableNameOf));
  const storeOf = (table: Table) => (names.has(tableNameOf(table)) ? memoryDb : db);
  const scratch: DB = {
    ...db,
    select: ((projection, options) => ({
      from: (table: Table) => storeOf(table).select(projection, options).from(table),
    })) as DB["select"],
    count: ((table, condition) => storeOf(table).count(table, condition)) as DB["count"],
    insert: (table) => storeOf(table).insert(table),
    update: (table) => storeOf(table).update(table),
    delete: (table) => storeOf(table).delete(table),
    transaction: (fn) => db.transaction(() => memory.transaction(fn, scratch)),
    readCommitted: (fn) => db.readCommitted(() => memory.readCommitted(fn)),
  };
  return scratch;
}
