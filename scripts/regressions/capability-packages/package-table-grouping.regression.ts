// A package table registered with `groupRows` keeps its rows in 32 append-only files instead of one per row
// (#12231). The risks are all in losing rows: the conversion, a crash or failed write at any step, a damaged file,
// and backups that copy the folder meanwhile.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { open as openFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

process.env.LOG_LEVEL = "silent";
// A crash child works in its parent's folder.
const temp = process.env.GROUPING_CHILD ? null : makeTempStore("grouping");
const sandbox = temp?.dir ?? "";

const { fileTable, integer, text } = await import("../../../packages/server/src/db/file-schema.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { createFileNativeDB, fileNativeDBForStore, STORAGE_VERSION } =
  await import("../../../packages/server/src/db/file-backed-store.js");
const { FileTableDiskStore, StorageFormatTooNewError } =
  await import("../../../packages/server/src/platform/file-table-disk.js");
const { GroupedTableFiles, rowGroup, groupFileName } =
  await import("../../../packages/server/src/platform/grouped-table-files.js");
const { drain } = await import("../../../packages/server/src/db/file-table-rows.js");
const { whileCopyingStorage } = await import("../../../packages/server/src/db/storage-copy-hold.js");
const { setMigrationFreeSpaceProbeForTests } = await import("../../../packages/server/src/db/migration-free-space.js");
const { writeStoredZipArchive } = await import("../../../packages/server/src/platform/backup/stored-zip.js");
const { encodeShardKey } = await import("../../../packages/server/src/platform/shard-file-names.js");
const { collectDirectoryZipSources, writeFullBackupArchive } =
  await import("../../../packages/server/src/platform/backup/profile-archive.js");
const { createBackupFolder } = await import("../../../packages/server/src/platform/backup/backup-route-files.js");
const { getBackupsRoot } = await import("../../../packages/server/src/platform/backup/backups-folder.js");
const { openZipArchive } = await import("../../../packages/server/src/lib/zip-reader.js");

type Hooks = NonNullable<Parameters<typeof createFileNativeDB>[0]>;
type DB = Awaited<ReturnType<typeof createFileNativeDB>>;

const define = (name: string) => fileTable(name, { id: text("id").primaryKey(), body: text("body").notNull() });
type Notes = ReturnType<typeof define>;

const folder = (dir: string, table: string) => join(dir, "tables", table);
const listed = (dir: string, table: string) => (existsSync(folder(dir, table)) ? readdirSync(folder(dir, table)) : []);
const rowFiles = (dir: string, table: string) => listed(dir, table).filter((name) => /\.json(\.bak)?$/.test(name));
const groupFiles = (dir: string, table: string) => listed(dir, table).filter((name) => name.startsWith("group_"));
const isConverted = (dir: string, table: string) =>
  listed(dir, table).includes("layout.marker") && rowFiles(dir, table).length === 0;

async function until(condition: () => boolean, what: string) {
  for (let tries = 0; !condition(); tries += 1) {
    assert.ok(tries < 2000, `timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function open(dir: string, hooks?: Hooks): Promise<DB> {
  process.env.FILE_STORAGE_DIR = dir;
  return createFileNativeDB(hooks);
}

async function contents(db: DB, table: Notes) {
  const rows = (await db.select().from(table)) as Array<{ id: string; body: string }>;
  return Object.fromEntries(rows.map((row) => [row.id, row.body]).sort());
}

const set = (db: DB, table: Notes, id: string, body: string) => db.update(table).set({ body }).where(eq(table.id, id));
const drop = (db: DB, table: Notes, id: string) => db.delete(table).where(eq(table.id, id));

/** A per-row table with 40 rows, saved and closed, as an Engine before this change left it. */
async function perRowTable(dir: string, name: string) {
  const table = define(name);
  const db = await open(dir);
  await db._fileStore.registerTables([table]);
  for (let i = 0; i < 40; i += 1) await db.insert(table).values({ id: `row-${i}`, body: `body ${i}` });
  await db._fileStore.close();
  return table;
}
const fortyRows = () => Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`row-${i}`, `body ${i}`]).sort());

/** Edits, an insert and deletes, and what the table must hold after them. */
async function change(db: DB, table: Notes, tag: string) {
  await set(db, table, "row-1", `edited ${tag}`);
  await db.insert(table).values({ id: `new-${tag}`, body: tag });
  await drop(db, table, "row-2");
  await db._fileStore.flush();
}
function changed(rows: Record<string, string>, tag: string) {
  const next: Record<string, string> = { ...rows, "row-1": `edited ${tag}`, [`new-${tag}`]: tag };
  delete next["row-2"];
  return Object.fromEntries(Object.entries(next).sort());
}

/** The table as a new process reads it: under a name this one never registered. No file holds the name. */
let reads = 0;
async function readTable(dir: string, name: string, option?: boolean, deleted?: string) {
  const as = `${name}_read${(reads += 1)}`;
  renameSync(folder(dir, name), folder(dir, as));
  const table = define(as);
  const db = await open(dir);
  await db._fileStore.registerTables([table], { groupRows: option });
  if (option) await until(() => isConverted(dir, as), "the conversion");
  if (deleted) await until(() => !existsSync(join(folder(dir, as), deleted)), "the leftover to go");
  const rows = await contents(db, table);
  await db._fileStore.close();
  renameSync(folder(dir, as), folder(dir, name));
  return rows;
}

// ---- child processes: a fresh table registry, and a process that can die ----
const child = process.env.GROUPING_CHILD;
if (child) {
  const { mode, dir, name, option, crashAt, deleted, andConvert } = JSON.parse(child) as {
    mode: "crash";
    dir: string;
    name: string;
    option?: boolean;
    crashAt?: number;
    deleted?: string;
    andConvert?: boolean;
  };
  const table = define(name);
  if (mode === "crash") {
    let steps = 0;
    let edited = false;
    const db: DB = await open(dir, {
      beforeTableWrite: async (label) => {
        if (!label.startsWith(`${name}/`) && !label.startsWith(`${name}.json`)) return;
        if (!label.includes(":") && !label.startsWith(`${name}.json`)) return; // a row file's own save
        steps += 1;
        if (steps === crashAt) process.exit(3);
        // Once, while the group files are being written: changes the switch has to carry over.
        if (!edited && label.endsWith(":rewrite")) {
          edited = true;
          await change(db, table, "mid");
          writeFileSync(join(dir, "edited"), "");
        }
      },
    });
    await db._fileStore.registerTables([table], { groupRows: true });
    await until(() => isConverted(dir, name), "the conversion");
    await db._fileStore.close();
    process.stdout.write(`\nRESULT ${steps}\n`);
  }
  process.exit(0);
}

function spawn(options: Record<string, unknown>) {
  const run = spawnSync(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url)], {
    env: { ...process.env, GROUPING_CHILD: JSON.stringify(options) },
    encoding: "utf8",
  });
  const result = /\nRESULT (.*)\n/.exec(run.stdout)?.[1];
  if (run.status !== 3) assert.equal(run.status, 0, run.stderr);
  return result === undefined ? null : JSON.parse(result);
}

async function unchangedWithoutOption() {
  const dir = join(sandbox, "plain");
  await perRowTable(dir, "package_grouping_plain");
  assert.equal(rowFiles(dir, "package_grouping_plain").length, 40, "one file per row");
  assert.deepEqual(groupFiles(dir, "package_grouping_plain"), []);
  assert.ok(!existsSync(join(dir, "tables", "package_grouping_plain.json.pre-v14")));
}

async function converts() {
  const dir = join(sandbox, "convert");
  const name = "package_grouping_convert";
  const table = await perRowTable(dir, name);
  // A column this package version does not declare, and a row without a text key.
  const file = join(folder(dir, name), "row-3.json");
  const [row] = JSON.parse(readFileSync(file, "utf8")) as Array<Record<string, unknown>>;
  writeFileSync(file, JSON.stringify([{ ...row, later_column: "kept" }]));

  const manifests = ["manifest.json", "manifest.json.bak"].map((copy) => join(dir, copy));
  for (const path of manifests) writeFileSync(path, JSON.stringify({ version: 13, tables: {} }));
  let versions: number[] = [];
  const db = await open(dir, {
    beforeTableWrite: (label) => {
      if (versions.length === 0 && label.endsWith(".jsonl:rewrite")) {
        versions = manifests.map((path) => (JSON.parse(readFileSync(path, "utf8")) as { version: number }).version);
      }
    },
  });
  await db._fileStore.registerTables([table], { groupRows: true });
  await until(() => isConverted(dir, name), "the conversion");
  assert.deepEqual(versions, [14, 14], "no older build accepts the folder once a group file exists");
  assert.equal(groupFiles(dir, name).length, 64, "32 files and their .bak");
  assert.deepEqual(await contents(db, table), fortyRows());
  await db._fileStore.close();
  const reopened = await open(dir);
  const ids = ((await reopened.select().from(table)) as Array<{ id: string }>).map((row) => row.id);
  assert.deepEqual(ids, [...ids].sort(), "rows load in key order, as the row files do");
  await reopened._fileStore.close();
  const next = await open(dir);
  const archive = readFileSync(join(dir, "tables", `${name}.json.pre-v14`), "utf8");
  assert.match(archive, /"later_column":"kept"/, "the archive keeps the rows as they were on disk");
  assert.equal((JSON.parse(archive) as unknown[]).length, 40);

  await change(next, table, "after");
  await next._fileStore.close();
  assert.equal(rowFiles(dir, name).length, 0);
  assert.deepEqual(await readTable(dir, name), changed(fortyRows(), "after"), "read without the option");
  assert.deepEqual(await readTable(dir, name), changed(fortyRows(), "after"));
  assert.equal(rowFiles(dir, name).length, 0, "a grouped folder stays grouped without the option");

  // Restore: an emptied folder with the archive in it.
  rmSync(folder(dir, name), { recursive: true });
  mkdirSync(folder(dir, name));
  cpSync(join(dir, "tables", `${name}.json.pre-v14`), join(folder(dir, name), "restored_archive.json"));
  assert.deepEqual(await readTable(dir, name), fortyRows(), "the archive restores the table");
}

async function leftoversBesideMarker() {
  const dir = join(sandbox, "leftovers");
  const name = "package_grouping_leftovers";
  const table = await perRowTable(dir, name);
  const kept = join(sandbox, "row-2.json");
  cpSync(join(folder(dir, name), "row-2.json"), kept);
  const db = await open(dir);
  await db._fileStore.registerTables([table], { groupRows: true });
  await until(() => isConverted(dir, name), "the conversion");
  await drop(db, table, "row-2");
  await db._fileStore.close();

  const leftover = join(folder(dir, name), "row-2.json");
  cpSync(kept, leftover);
  utimesSync(leftover, new Date(0), new Date(0));
  const read = await readTable(dir, name, false, "row-2.json");
  assert.equal(read["row-2"], undefined, "a leftover does not bring a row back");

  cpSync(kept, leftover);
  utimesSync(leftover, new Date(Date.now() + 60_000), new Date(Date.now() + 60_000));
  assert.equal((await readTable(dir, name))["row-2"], undefined, "a newer row file is not read");
  assert.ok(existsSync(leftover), "and is kept");
}

async function survivesCrashAtEveryStep() {
  const name = "package_grouping_crash";
  const template = join(sandbox, "crash-template");
  await perRowTable(template, name);

  const whole = join(sandbox, "crash-whole");
  cpSync(template, whole, { recursive: true });
  const steps = spawn({ mode: "crash", dir: whole, name }) as number;
  // archive, 64 group writes, the switch's appends and syncs, the marker twice
  assert.ok(steps >= 1 + 64 + 2, `the conversion has ${steps} steps`);
  // The archive, the first group file between its copies, one in the middle, the switch and the marker's copy.
  for (const crashAt of [1, 3, 34, 66, 67, 68, steps - 1, steps]) {
    const dir = join(sandbox, `crash-${crashAt}`);
    cpSync(template, dir, { recursive: true });
    spawn({ mode: "crash", dir, name, crashAt });
    const expected = existsSync(join(dir, "edited")) ? changed(fortyRows(), "mid") : fortyRows();
    const rows = await readTable(dir, name);
    assert.deepEqual(await readTable(dir, name, true), rows, "converting changed the rows");
    assert.deepEqual(rows, expected, `rows after a crash at step ${crashAt}`);
  }
}

async function failedConversionKeepsSaving() {
  for (const failing of ["group_0005.jsonl:rewrite", "no free space"]) {
    const name = `package_grouping_full_${failing.length}`;
    const dir = join(sandbox, name);
    const table = await perRowTable(dir, name);
    let failed = false;
    if (failing === "no free space") {
      setMigrationFreeSpaceProbeForTests(() => {
        failed = true;
        return 0;
      });
    }
    const db = await open(dir, {
      beforeTableWrite: (label) => {
        if (label !== `${name}/${failing}`) return;
        failed = true;
        throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
      },
    });
    await db._fileStore.registerTables([table], { groupRows: true });
    await until(() => failed && groupFiles(dir, name).length === 0, "the conversion to give up");
    await change(db, table, "full");
    await db._fileStore.close();
    setMigrationFreeSpaceProbeForTests(null);
    assert.deepEqual(groupFiles(dir, name), [], "the partial files are removed");
    assert.ok(!listed(dir, name).includes("layout.marker"));
    assert.deepEqual(await readTable(dir, name), changed(fortyRows(), "full"));
    assert.deepEqual(await readTable(dir, name, true), changed(fortyRows(), "full"), "next start");
  }
}

async function closeStopsConversion() {
  const dir = join(sandbox, "close");
  const name = "package_grouping_close";
  const table = await perRowTable(dir, name);
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let reached = false;
  const db = await open(dir, {
    beforeTableWrite: async (label) => {
      if (label !== `${name}/group_0000.jsonl:rewrite`) return;
      reached = true;
      await held;
    },
  });
  await db._fileStore.registerTables([table], { groupRows: true });
  await until(() => reached, "the first group file");
  await set(db, table, "row-1", "last words");
  const closing = db._fileStore.close();
  release();
  await closing;
  assert.ok(!listed(dir, name).includes("layout.marker"), "close does not finish the conversion");
  assert.equal(rowFiles(dir, name).filter((file) => file.endsWith(".json")).length, 40);
  assert.equal((await readTable(dir, name))["row-1"], "last words");

  // Every row then deleted, with the unfinished group files still there: they must not come back.
  assert.ok(groupFiles(dir, name).length > 0);
  for (const file of rowFiles(dir, name)) rmSync(join(folder(dir, name), file));
  assert.deepEqual(await readTable(dir, name), {});
}

async function waitsForBackups() {
  const dir = join(sandbox, "backup");
  const name = "package_grouping_backup";
  const table = await perRowTable(dir, name);
  let release!: () => void;
  const copying = whileCopyingStorage(() => new Promise<void>((resolve) => (release = resolve)));
  const db = await open(dir);
  await db._fileStore.registerTables([table], { groupRows: true });
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.deepEqual(groupFiles(dir, name), [], "no conversion while a backup copies");
  assert.equal(rowFiles(dir, name).filter((file) => file.endsWith(".json")).length, 40);
  release();
  await copying;
  await until(() => isConverted(dir, name), "the conversion");

  // A ZIP takes a group file as it is when opened, although it grew since the files were listed.
  const sources = await collectDirectoryZipSources(folder(dir, name), "tables");
  const busiest = groupFileName(rowGroup("row-1"));
  await set(db, table, "row-1", "grown");
  await db._fileStore.flush();
  const size = statSync(join(folder(dir, name), busiest)).size;
  const out = join(sandbox, "backup.zip");
  const omitted: string[] = [];
  await writeStoredZipArchive(out, sources, {
    skipFailedFileEntries: true,
    onOmittedEntry: (entry) => omitted.push(entry),
  });
  assert.deepEqual(omitted, [], "no table file is left out");
  assert.ok(readFileSync(out).includes(readFileSync(join(folder(dir, name), busiest)).subarray(0, size)));
  await db._fileStore.close();
}

async function downgradeIsRefused() {
  const dir = join(sandbox, "downgrade");
  const name = "package_grouping_downgrade";
  const table = define(name);
  const db = await open(dir);
  await db._fileStore.registerTables([table], { groupRows: true });
  await db.insert(table).values({ id: "a", body: "b" });
  await db._fileStore.close();
  assert.ok(listed(dir, name).includes("layout.marker"), "a new table is grouped from its first save");
  assert.equal(rowFiles(dir, name).length, 0);
  assert.equal(STORAGE_VERSION, 14);
  for (const gone of [null, "manifest.json"]) {
    if (gone) rmSync(join(dir, gone));
    const older = new FileTableDiskStore(dir, 13);
    await assert.rejects(() => older.initialize(), StorageFormatTooNewError);
  }
}

async function failedWritesAreRetried() {
  const dir = join(sandbox, "failing");
  const name = "package_grouping_failing";
  const table = define(name);
  let fail: string | null = null;
  const writes: string[] = [];
  const db = await open(dir, {
    beforeTableWrite: (label) => {
      if (!label.startsWith(`${name}/group_`)) return;
      writes.push(label);
      if (fail && label.endsWith(fail)) {
        fail = null;
        throw Object.assign(new Error("injected"), { code: "EIO" });
      }
    },
  });
  await db._fileStore.registerTables([table], { groupRows: true });
  const expected: Record<string, string> = {};
  for (let i = 0; i < 20; i += 1) await db.insert(table).values({ id: `k${i}`, body: (expected[`k${i}`] = "v") });
  await db._fileStore.flush();
  for (const failing of [".jsonl:append", ".jsonl:sync", ".bak:append", ".bak:sync"]) {
    fail = failing;
    await set(db, table, "k1", (expected.k1 = failing));
    await assert.rejects(() => db._fileStore.flush(), /injected/);
    writes.length = 0;
    await db._fileStore.flush();
    assert.ok(
      writes.every((label) => label.endsWith(":rewrite")),
      `after a failed ${failing} the file is rewritten, never appended to`,
    );
  }

  // A manifest that keeps failing must not make the retries grow the files.
  const manifest = join(dir, "manifest.json");
  rmSync(manifest);
  mkdirSync(manifest);
  await set(db, table, "k1", (expected.k1 = "manifest"));
  const bytes = () =>
    groupFiles(dir, name).reduce((sum, file) => sum + statSync(join(folder(dir, name), file)).size, 0);
  await assert.rejects(() => db._fileStore.flush());
  const once = bytes();
  for (let i = 0; i < 5; i += 1) await assert.rejects(() => db._fileStore.flush());
  assert.equal(bytes(), once);
  rmSync(manifest, { recursive: true });

  // A file is rewritten rather than grown past twice its live rows, or 64 KB.
  const file = join(folder(dir, name), groupFileName(rowGroup("k1")));
  let largest = 0;
  for (let i = 0; i < 40; i += 1) {
    await set(db, table, "k1", (expected.k1 = `${i}`.padEnd(5000, "x")));
    await db._fileStore.flush();
    largest = Math.max(largest, statSync(file).size);
  }
  assert.ok(largest <= 64 * 1024 && largest > 32 * 1024, `the file peaked at ${largest} bytes`);

  // A rolled back transaction that had forced a save is written back.
  await assert.rejects(() =>
    db.transaction(async (tx) => {
      await tx.update(table).set({ body: "rolled back" }).where(eq(table.id, "k2"));
      await tx.delete(table).where(eq(table.id, "k3"));
      await tx.insert(table).values({ id: "k99", body: "rolled back" });
      await db._fileStore.flush();
      throw new Error("abort");
    }),
  );
  await db._fileStore.close();
  assert.deepEqual(await readTable(dir, name), Object.fromEntries(Object.entries(expected).sort()));
}

async function survivesCutAndDamagedFiles() {
  const dir = join(sandbox, "damage");
  mkdirSync(dir);
  const files = () => new GroupedTableFiles(dir, "package_grouping_damage", "id");
  // Keys of one group, so that one pair of files holds everything.
  const keys = Array.from({ length: 400 }, (_, i) => `k${i}`)
    .filter((key) => rowGroup(key) === 0)
    .slice(0, 6);
  const [a, b, c, d, e, f] = keys as [string, string, string, string, string, string];
  const primary = join(dir, groupFileName(0));
  const backup = `${primary}.bak`;
  const row = (id: string, body: string) => ({ id, body });
  const read = (store = files()) => Object.fromEntries(drain(store.load([])).map((r) => [r.id, r.body]));

  const store = files();
  await store.save(
    [a, b, c, d].map((id) => row(id, "old")),
    new Set([a, b, c, d]),
  );
  const before = readFileSync(primary);
  await store.save([row(a, "old"), row(b, "new"), row(d, "old"), row(e, "new")], new Set([b, c, e]));
  const after = readFileSync(primary);
  const old = { [a]: "old", [b]: "old", [c]: "old", [d]: "old" };

  // An append cut at every byte, before the second copy was touched: the lines that arrived whole count.
  for (let cut = before.length; cut <= after.length; cut += 1) {
    writeFileSync(primary, after.subarray(0, cut));
    writeFileSync(backup, before);
    // A line missing only its newline is whole: its checksum says so.
    const arrived = after.subarray(before.length, cut).toString().split("\n").length - 1;
    const whole = arrived + (cut > before.length && after[cut] === 10 ? 1 : 0);
    const expected: Record<string, unknown> = { ...old };
    if (whole >= 1) expected[b] = "new";
    if (whole >= 2) delete expected[c];
    if (whole >= 3) expected[e] = "new";
    const held = files();
    assert.deepEqual(read(held), expected, `cut at byte ${cut}`);
    await held.save(
      Object.entries(expected)
        .map(([id, body]) => row(id, body as string))
        .concat(row(f, "next")),
      new Set([f]),
    );
    assert.deepEqual(read(), { ...expected, [f]: "next" }, `saved after a cut at byte ${cut}`);
  }

  const full = { [a]: "old", [b]: "new", [d]: "old", [e]: "new" };
  const damage = (path: string, line: number) => {
    const lines = readFileSync(path, "utf8").split("\n");
    lines[line] = `damaged ${lines[line]}`;
    writeFileSync(path, lines.join("\n"));
  };
  for (const path of [primary, backup]) {
    writeFileSync(primary, after);
    writeFileSync(backup, after);
    damage(path, 2);
    assert.deepEqual(read(), full, "one damaged copy loses nothing");
  }
  writeFileSync(primary, after);
  writeFileSync(backup, after);
  damage(primary, 2);
  damage(backup, 3);
  assert.deepEqual(read(), full, "damage in different lines of both loses nothing");
  writeFileSync(primary, after);
  writeFileSync(backup, after);
  damage(primary, 2);
  damage(backup, 2);
  const quarantined: Parameters<InstanceType<typeof GroupedTableFiles>["load"]>[0] = [];
  drain(files().load(quarantined));
  assert.ok(quarantined.length > 0, "a line no copy can replace leaves a copy of the file");

  // Deleted before a rewrite that only reached the first copy: the older copy must not bring the row back.
  // A cut tail makes the next save rewrite, which leaves no record of the delete.
  writeFileSync(primary, Buffer.concat([after, Buffer.from("cut")]));
  writeFileSync(backup, after);
  const rewriting = files();
  drain(rewriting.load([]));
  await rewriting.save([row(a, "old"), row(b, "new"), row(e, "new")], new Set([d]));
  writeFileSync(backup, after);
  assert.deepEqual(read(), { [a]: "old", [b]: "new", [e]: "new" });
}

async function keepsRowsWithoutTextKeys() {
  const dir = join(sandbox, "numbers");
  const name = "package_grouping_numbers";
  const table = fileTable(name, { id: integer("id").primaryKey(), body: text("body").notNull() });
  const db = await open(dir);
  await db._fileStore.registerTables([table], { groupRows: true });
  for (let id = 0; id < 30; id += 1) await db.insert(table).values({ id, body: `n${id}` });
  await db._fileStore.flush();
  await db.delete(table).where(eq(table.id, 3));
  await db._fileStore.close();
  assert.ok(listed(dir, name).includes("orphaned-rows.json"));
  const again = await open(dir);
  assert.equal((await again.select().from(table)).length, 29);
  await again._fileStore.close();

  const emptyDir = join(sandbox, "empty-key");
  const notes = define("package_grouping_empty_key");
  const first = await open(emptyDir);
  await first._fileStore.registerTables([notes], { groupRows: true });
  await first.insert(notes).values({ id: "", body: "no key" });
  await first.insert(notes).values({ id: "a", body: "keyed" });
  await first._fileStore.close();
  const second = await open(emptyDir);
  assert.deepEqual(await contents(second, notes), { "": "no key", a: "keyed" });
  await second._fileStore.close();
}

/** ZIP and folder backups taken while rows change, during the conversion and after it, each restored and read. */
async function backupsRestore() {
  const dir = join(sandbox, "restore", "storage");
  const name = "package_grouping_restore";
  const table = await perRowTable(dir, name);
  process.env.DATA_DIR = join(sandbox, "restore");
  const db = await open(dir);
  await db._fileStore.registerTables([table], { groupRows: true });
  let running = true;
  const load = (async () => {
    for (let n = 0; running; n += 1) {
      // Until the switch the rows are files of their own, and a ZIP leaves out any whose size changes meanwhile,
      // grouped or not. So the value keeps its length until the table is grouped.
      const body = isConverted(dir, name)
        ? `#${n}-grown-${"x".repeat(n % 50)}`
        : "#".padEnd(`body ${n % 40}`.length, "-");
      await set(db, table, `row-${n % 40}`, body);
      await db._fileStore.flush();
    }
  })();

  const restored: string[] = [];
  const backUp = async (label: string) => {
    const backup = await createBackupFolder(db as never, label);
    const fromFolder = join(sandbox, `${label}-folder`);
    cpSync(join(getBackupsRoot(), backup, "storage"), fromFolder, { recursive: true });
    const zip = join(sandbox, `${label}.zip`);
    mkdirSync(join(sandbox, `${label}-work`));
    await writeFullBackupArchive(db as never, zip, label, join(sandbox, `${label}-work`));
    const fromZip = join(sandbox, `${label}-zip`);
    for (const entry of openZipArchive(readFileSync(zip)).getEntries()) {
      const path = /\/storage\/(.+)$/.exec(entry.entryName)?.[1];
      if (!path || entry.isDirectory) continue;
      mkdirSync(dirname(join(fromZip, path)), { recursive: true });
      writeFileSync(join(fromZip, path), entry.read(64 * 1024 * 1024));
    }
    restored.push(fromFolder, fromZip);
  };
  await backUp("during");
  await until(() => isConverted(dir, name), "the conversion");
  await backUp("after");
  running = false;
  await load;
  await db._fileStore.close();

  for (const copy of restored) {
    const rows = await readTable(copy, name);
    assert.equal(Object.keys(rows).length, 40, `every row is in ${basename(copy)}`);
    for (const [id, body] of Object.entries(rows)) {
      assert.ok(body === `body ${id.slice(4)}` || body.startsWith("#"), `${id} holds a value it had: ${body}`);
    }
  }
}

async function waitsForPhoneFiles() {
  const dir = join(sandbox, "phone");
  const name = "package_grouping_phone";
  const table = define(name);
  const db = await open(dir);
  await db._fileStore.registerTables([table], { groupRows: true });
  await db.insert(table).values({ id: "a", body: "b" });
  await db._fileStore.close();
  const damaged = groupFileName(rowGroup("a"));

  for (const broken of [false, true]) {
    // A name this process has not registered, so that registering it is what reads the files.
    const fresh = `${name}_${broken ? "cut" : "whole"}`;
    cpSync(folder(dir, name), folder(dir, fresh), { recursive: true });
    if (broken) appendFileSync(join(folder(dir, fresh), damaged), "cut");
    const waited: string[] = [];
    class WaitingStore extends FileTableDiskStore {
      protected override waitForShardFiles = async (refs: ReadonlyArray<{ name: string; file?: string }>) => {
        waited.push(...refs.map((ref) => ref.file ?? `${ref.name}.json`));
      };
    }
    const store = new WaitingStore(dir, STORAGE_VERSION);
    await store.initialize();
    const opened = fileNativeDBForStore(store, dir);
    waited.length = 0;
    await opened._fileStore.registerTables([define(fresh)]);
    await store.close();
    assert.ok(waited.includes(damaged), "the group file is waited for");
    assert.equal(waited.includes(`${damaged}.bak`), broken, ".bak is fetched only when it is needed");
  }
}

/** A table of 40 rows that has been converted and closed. */
async function groupedTable(dir: string, name: string) {
  const table = await perRowTable(dir, name);
  const db = await open(dir);
  await db._fileStore.registerTables([table], { groupRows: true });
  await until(() => isConverted(dir, name), "the conversion");
  await db._fileStore.close();
  return table;
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 500));

async function registeredTwiceConvertsOnce() {
  const dir = join(sandbox, "twice");
  const name = "package_grouping_twice";
  const table = await perRowTable(dir, name);
  let rewrites = 0;
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const db = await open(dir, {
    beforeTableWrite: async (label) => {
      if (label === `${name}/group_0000.jsonl:rewrite` && (rewrites += 1) === 2) await held;
    },
  });
  await db._fileStore.registerTables([table], { groupRows: true });
  await db._fileStore.registerTables([table], { groupRows: true });
  await until(() => isConverted(dir, name), "the conversion");
  await pause();
  await change(db, table, "twice");
  release();
  await pause();
  await db._fileStore.close();
  assert.deepEqual(await readTable(dir, name), changed(fortyRows(), "twice"));
}

async function savesWithoutFsync() {
  const dir = join(sandbox, "nosync");
  const names = ["package_grouping_nosync", "package_grouping_nosync_later"] as const;
  const tables = names.map(define);
  const db = await open(dir);
  await db._fileStore.registerTables(tables, { groupRows: true });
  for (const table of tables) await db.insert(table).values({ id: "a", body: "first" });
  await db._fileStore.flush();
  const handle = await openFile(join(dir, "manifest.json"));
  const proto = Object.getPrototypeOf(handle) as { sync(): Promise<void> };
  await handle.close();
  const sync = proto.sync;
  proto.sync = async () => {
    throw Object.assign(new Error("fsync not supported"), { code: "EINVAL" });
  };
  try {
    for (const table of tables) await set(db, table, "a", "second");
    await db._fileStore.flush();
    for (const table of tables) await set(db, table, "a", "last");
    await db._fileStore.close();
  } finally {
    proto.sync = sync;
  }
  for (const name of names) assert.deepEqual(await readTable(dir, name), { a: "last" });
}

async function closeSavesBeforeTheArchive() {
  const dir = join(sandbox, "close-archive");
  const name = "package_grouping_close_archive";
  const table = await perRowTable(dir, name);
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let reached = false;
  const db = await open(dir, {
    beforeTableWrite: async (label) => {
      if (label !== `${name}.json.pre-v14`) return;
      reached = true;
      await held;
    },
  });
  await db._fileStore.registerTables([table], { groupRows: true });
  await until(() => reached, "the archive");
  await set(db, table, "row-1", "last words");
  const closing = db._fileStore.close();
  const file = join(folder(dir, name), "row-1.json");
  await until(() => readFileSync(file, "utf8").includes("last words"), "the edit, while the archive is written");
  release();
  await closing;
  assert.ok(!listed(dir, name).includes("layout.marker"));
}

/** An emptied table folder with a copy of an archive in it, under a name nothing has registered. */
function restoreInto(sub: string, rows: Record<string, string> = fortyRows()) {
  const dir = join(sandbox, sub);
  const name = `package_grouping_${sub.replaceAll("-", "_")}`;
  mkdirSync(folder(dir, name), { recursive: true });
  const archive = join(folder(dir, name), "restored_archive.json");
  writeFileSync(archive, JSON.stringify(Object.entries(rows).map(([id, body]) => ({ id, body }))));
  return { dir, name, archive, table: define(name) };
}

async function restoresAnArchiveIntoGroups() {
  for (const option of [false, true]) {
    const { dir, name, archive, table } = restoreInto(`restore-groups-${option}`);
    // What the folder holds when the process dies just before a write.
    const snapshots = new Map<string, string>();
    const db = await open(dir, {
      beforeTableWrite: (label) => {
        for (const file of ["group_0016.jsonl", "layout.marker", "layout.marker.bak"]) {
          if (label !== `${name}/${file}:rewrite` || snapshots.has(file)) continue;
          snapshots.set(file, join(dir, "..", `${name}-at-${file}`));
          cpSync(folder(dir, name), folder(snapshots.get(file)!, name), { recursive: true });
        }
      },
    });
    await db._fileStore.registerTables([table], option ? { groupRows: true } : undefined);
    await set(db, table, "row-1", "edited");
    await drop(db, table, "row-2");
    await drop(db, table, "row-4");
    await db.insert(table).values({ id: "row-4", body: "again" });
    await db._fileStore.flush();
    assert.ok(listed(dir, name).includes("layout.marker"), "the save returns with the marker there");
    await until(() => !existsSync(archive), "the archive to go");
    await db._fileStore.close();
    assert.equal(rowFiles(dir, name).length, 0, "no row files are written");
    const expected: Record<string, string> = { ...fortyRows(), "row-1": "edited", "row-4": "again" };
    delete expected["row-2"];
    assert.deepEqual(await readTable(dir, name), expected);
    for (const file of ["group_0016.jsonl", "layout.marker"]) {
      assert.deepEqual(await readTable(snapshots.get(file)!, name), fortyRows(), `the archive, before ${file}`);
    }
    const marked = snapshots.get("layout.marker.bak")!;
    // Waits until the copy beside the marker has been set aside.
    assert.deepEqual(await readTable(marked, name, false, "restored_archive.json"), expected, "after the marker");
    assert.ok(
      listed(marked, name).some((file) => file.startsWith("restored_archive.json.unused-")),
      "an archive left beside the marker is set aside",
    );
  }
}

function noKeyCanNameTheArchive() {
  for (const key of ["restored_archive", "a_b".repeat(60), "CON", "con", "a".repeat(121)]) {
    assert.ok(!encodeShardKey(key).includes("_"));
  }
  for (let code = 0; code < 0x3000; code += 1) {
    const key = String.fromCharCode(code);
    assert.ok(!encodeShardKey(key).includes("_"));
    const plain = /^[a-z0-9-]$/.test(key);
    assert.equal(encodeShardKey(key) === key, plain, `only a key that needs no encoding is its own name: ${code}`);
  }
  assert.notEqual(encodeShardKey("con"), "con");
  assert.notEqual(encodeShardKey("a".repeat(121)), "a".repeat(121));
}

async function restoreSurvivesARollback() {
  const { dir, name, table } = restoreInto("restore-rollback");
  const db = await open(dir);
  await assert.rejects(() =>
    db.transaction(async () => {
      await db._fileStore.registerTables([table]);
      throw new Error("abort");
    }),
  );
  await drop(db, table, "row-2");
  await db._fileStore.flush();
  await db._fileStore.close();
  const expected: Record<string, string> = fortyRows();
  delete expected["row-2"];
  assert.deepEqual(await readTable(dir, name), expected);
}

async function setsAsideAnArchiveBesideRows() {
  const { dir, name, archive, table } = restoreInto("restore-beside", { "row-1": "old", "row-9": "old" });
  writeFileSync(join(folder(dir, name), "row-1.json"), JSON.stringify([{ id: "row-1", body: "kept" }]));
  const db = await open(dir);
  await db._fileStore.registerTables([table]);
  assert.deepEqual(await contents(db, table), { "row-1": "kept" });
  assert.ok(!existsSync(archive), "renamed before registerTables returns");
  assert.ok(listed(dir, name).some((file) => file.startsWith("restored_archive.json.unused-")));
  await drop(db, table, "row-1");
  await db._fileStore.close();
  assert.deepEqual(await readTable(dir, name), {}, "an ignored archive does not bring rows back");
}

async function restoresALargeArchiveWithoutRowFiles() {
  const rows = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`row-${i}`, `body ${i}`]));
  const { dir, name, archive, table } = restoreInto("restore-large", rows);
  const writes: string[] = [];
  const db = await open(dir, { beforeTableWrite: (label) => void writes.push(label) });
  await db._fileStore.registerTables([table]);
  await db._fileStore.flush();
  await until(() => !existsSync(archive), "the archive to go");
  await db._fileStore.close();
  assert.equal(writes.filter((label) => label.startsWith(`${name}/`)).length, 66, "32 groups twice and the marker");
  assert.equal(listed(dir, name).length, 66);
}

/** Rows without a text key all live in one file, which a whole table can be in. */
async function loadsAWholeTableWithoutTextKeys() {
  const dir = join(sandbox, "many-orphans");
  const name = "package_grouping_many_orphans";
  mkdirSync(folder(dir, name), { recursive: true });
  writeFileSync(join(folder(dir, name), "layout.marker"), "{}");
  writeFileSync(
    join(folder(dir, name), "orphaned-rows.json"),
    JSON.stringify(Array.from({ length: 200_000 }, (_, id) => ({ id, body: "" }))),
  );
  const table = fileTable(name, { id: integer("id").primaryKey(), body: text("body").notNull() });
  const db = await open(dir);
  await db._fileStore.registerTables([table]);
  assert.equal((await db.select().from(table)).length, 200_000);
  await db._fileStore.close();
}

async function setsAsideDamagedRowsWithoutTextKeys() {
  const dir = join(sandbox, "damaged-orphans");
  const name = "package_grouping_damaged_orphans";
  mkdirSync(folder(dir, name), { recursive: true });
  for (const file of ["layout.marker", "orphaned-rows.json", "orphaned-rows.json.bak"]) {
    writeFileSync(join(folder(dir, name), file), "{damaged");
  }
  const db = await open(dir);
  await db._fileStore.registerTables([define(name)]);
  await db._fileStore.close();
  assert.equal(listed(dir, name).filter((file) => file.includes(".corrupt")).length, 2);
}

async function repairsRowsWithoutTextKeysFromTheirBackup() {
  const dir = join(sandbox, "recovered-orphans");
  const name = "package_grouping_recovered_orphans";
  mkdirSync(folder(dir, name), { recursive: true });
  writeFileSync(join(folder(dir, name), "layout.marker"), "{}");
  const primary = join(folder(dir, name), "orphaned-rows.json");
  const kept = '[{"id":"","body":"kept"}]';
  writeFileSync(primary, "{damaged");
  writeFileSync(`${primary}.bak`, kept);
  const db = await open(dir);
  await db._fileStore.registerTables([define(name)]);
  await db._fileStore.close();
  assert.equal(readFileSync(`${primary}.bak`, "utf8"), kept, "the damaged primary is not copied over it");
  assert.match(readFileSync(primary, "utf8"), /"kept"/, "repaired without an edit");
}

async function readsTheOtherCopyAfterARewriteStoppedBetweenThem() {
  const dir = join(sandbox, "same-size");
  mkdirSync(dir);
  let stop = false;
  const files = () =>
    new GroupedTableFiles(dir, "package_grouping_same_size", "id", (label) => {
      if (stop && label.endsWith(".bak:rewrite")) throw new Error("stopped");
    });
  const [a, b] = Array.from({ length: 400 }, (_, i) => `k${i}`).filter((key) => rowGroup(key) === 0) as [
    string,
    string,
  ];
  const rows = (body: string) => [{ id: a, body }];
  const primary = join(dir, groupFileName(0));
  await files().save(rows("old"), new Set([a]));
  // One line of the same length, so without the padding the two copies would be the same size.
  stop = true;
  await assert.rejects(() => files().writeAll(rows("new"), async () => true), /stopped/);
  stop = false;
  assert.notEqual(statSync(primary).size, statSync(`${primary}.bak`).size);
  const again = files();
  drain(again.load([]));
  await again.save([...rows("new"), { id: b, body: "later" }], new Set([b]));
  rmSync(primary);
  assert.deepEqual(
    Object.fromEntries(drain(files().load([])).map((row) => [row.id, row.body])),
    { [a]: "new", [b]: "later" },
    "the .bak was brought up to date",
  );
}

/** A file system without fsync can leave a rewritten file cut anywhere, also between two of its lines. */
async function keepsTheOlderRowsWhenARewrittenFileIsCut() {
  const dir = join(sandbox, "cut-rewrite");
  mkdirSync(dir);
  const files = new GroupedTableFiles(dir, "package_grouping_cut_rewrite", "id");
  const keys = Array.from({ length: 400 }, (_, i) => `k${i}`).filter((key) => rowGroup(key) === 0);
  const rows = keys.slice(0, 3).map((id) => ({ id, body: "old" }));
  const primary = join(dir, groupFileName(0));
  await files.writeAll(rows, async () => true);
  const later = new GroupedTableFiles(dir, "package_grouping_cut_rewrite", "id", (label) => {
    if (label.endsWith("group_0000.jsonl.bak:rewrite")) throw new Error("stopped");
  });
  drain(later.load([]));
  // A fourth row moves `upTo` past what the older copy is complete to.
  await assert.rejects(() => later.writeAll([...rows, { id: keys[3]!, body: "new" }], async () => true), /stopped/);
  const text = readFileSync(primary, "utf8");
  // The first line and one row, cut at a line's end and then inside the next line.
  const end = text.indexOf("\n", text.indexOf("\n") + 1) + 1;
  for (const length of [end, end + 5]) {
    writeFileSync(primary, text.slice(0, length));
    const loaded = drain(new GroupedTableFiles(dir, "package_grouping_cut_rewrite", "id").load([]));
    assert.deepEqual(loaded.map((row) => row.id).sort(), keys.slice(0, 3).sort(), `cut at ${length}`);
  }
}

/** Without fsync a rewritten file can also keep its length and lose its end to zero bytes, or match the .bak's size. */
async function readsTheBackupWhenARewrittenFileIsNotAllThere() {
  // Keys of one length, so that equally many lines are equally many bytes.
  const [a, b, c, d, e] = Array.from({ length: 2000 }, (_, i) => `k${1000 + i}`).filter((key) => rowGroup(key) === 0);
  const row = (id: string | undefined) => ({ id: id!, body: "old" });
  const old = [a, b, c].map(row);
  for (const damage of ["zeroes", "same size"]) {
    const dir = join(sandbox, `not-whole-${damage.replace(" ", "-")}`);
    mkdirSync(dir);
    const table = "package_grouping_not_whole";
    const primary = join(dir, groupFileName(0));
    await new GroupedTableFiles(dir, table, "id").save(old, new Set([a!, b!, c!]));
    const later = new GroupedTableFiles(dir, table, "id", (label) => {
      if (label.endsWith("group_0000.jsonl.bak:rewrite")) throw new Error("stopped");
    });
    drain(later.load([]));
    await assert.rejects(() => later.writeAll([row(d), row(e), ...old], async () => true), /stopped/);
    const bytes = readFileSync(primary);
    // The first line and the rows of d, e and a.
    let end = 0;
    for (let line = 0; line < 4; line += 1) end = bytes.indexOf(10, end) + 1;
    if (damage === "zeroes") writeFileSync(primary, Buffer.from(bytes).fill(0, end - 5));
    else {
      writeFileSync(primary, bytes.subarray(0, end));
      assert.equal(statSync(primary).size, statSync(`${primary}.bak`).size);
    }
    const loaded = new GroupedTableFiles(dir, table, "id");
    const found = drain(loaded.load([])).map((stored) => stored.id as string);
    assert.deepEqual(
      [a, b, c].filter((key) => !found.includes(key!)),
      [],
      `${damage}: every row saved before is there`,
    );
    assert.ok(loaded.needsRewrite, "and the group is written again");
  }
}

/** A rewrite that drops a row and stops before the .bak. Returns the files, and what a load finds. */
async function droppedBeforeTheBackup(sub: string, added: number) {
  const [a, b, c] = Array.from({ length: 400 }, (_, i) => `k${i}`).filter((key) => rowGroup(key) === 0);
  const dir = join(sandbox, sub);
  mkdirSync(dir);
  const table = "package_grouping_dropped";
  const row = (id: string | undefined) => ({ id: id!, body: "old" });
  await new GroupedTableFiles(dir, table, "id").save([row(a), row(b)], new Set([a!, b!]));
  const later = new GroupedTableFiles(dir, table, "id", (label) => {
    if (label.endsWith("group_0000.jsonl.bak:rewrite")) throw new Error("stopped");
  });
  drain(later.load([]));
  const rows = [row(a), ...[row(c)].slice(0, added)];
  await assert.rejects(() => later.writeAll(rows, async () => true), /stopped/);
  const load = () =>
    drain(new GroupedTableFiles(dir, table, "id").load([]))
      .map((stored) => stored.id as string)
      .sort();
  return { primary: join(dir, groupFileName(0)), load, kept: rows.map((kept) => kept.id).sort() };
}

async function keepsARowDroppedByARewriteThatStopped() {
  const { load, kept } = await droppedBeforeTheBackup("dropped", 0);
  assert.deepEqual(load(), kept);
}

async function keepsADroppedRowGoneWhenALaterLineIsDamaged() {
  // With a row added too, so that `upTo` moves whatever a rewrite that only drops rows does.
  const { primary, load, kept } = await droppedBeforeTheBackup("dropped-damaged", 1);
  appendFileSync(primary, "damaged line\n");
  assert.deepEqual(load(), kept);
}

/** A host that waits for its files can refuse to read one that is intact. */
async function keepsRowsWithoutTextKeysWhenAReadIsRefused() {
  class WaitingStore extends FileTableDiskStore {
    protected override waitForShardFiles = async () => {};
  }
  const readFile = fs.readFileSync;
  for (const copies of [1, 2]) {
    const dir = join(sandbox, `refused-${copies}`);
    const name = `package_grouping_refused_${copies}`;
    mkdirSync(folder(dir, name), { recursive: true });
    writeFileSync(join(folder(dir, name), "layout.marker"), "{}");
    const primary = join(folder(dir, name), "orphaned-rows.json");
    const contentsOf = { [primary]: '[{"id":"","body":"newer"}]', [`${primary}.bak`]: '[{"id":"","body":"older"}]' };
    for (const [path, text] of Object.entries(contentsOf)) writeFileSync(path, text);
    const store = new WaitingStore(dir, STORAGE_VERSION);
    await store.initialize();
    const db = fileNativeDBForStore(store, dir);
    const table = define(name);
    const refused = Object.keys(contentsOf).slice(0, copies);
    fs.readFileSync = ((path: string, ...rest: []) => {
      if (refused.includes(path)) throw Object.assign(new Error("read refused"), { code: "EACCES" });
      return readFile(path, ...rest);
    }) as typeof readFile;
    syncBuiltinESMExports();
    try {
      await assert.rejects(async () => db._fileStore.registerTables([table]), /read refused/);
    } finally {
      fs.readFileSync = readFile;
      syncBuiltinESMExports();
    }
    for (const [path, text] of Object.entries(contentsOf)) assert.equal(readFileSync(path, "utf8"), text);
    await db._fileStore.registerTables([table]);
    assert.deepEqual(await contents(db, table), { "": "newer" });
    await store.close();
  }
}

async function keepsBothCopiesWhenNeitherCanBeTrusted() {
  const dir = join(sandbox, "one-unreadable");
  const name = "package_grouping_one_unreadable";
  await groupedTable(dir, name);
  const fresh = `${name}_fresh`;
  renameSync(folder(dir, name), folder(dir, fresh));
  const primary = join(folder(dir, fresh), groupFileName(rowGroup("row-1")));
  rmSync(primary);
  mkdirSync(primary);
  const damaged = `damaged line\n${readFileSync(`${primary}.bak`, "utf8")}`;
  writeFileSync(`${primary}.bak`, damaged);
  const db = await open(dir);
  await assert.rejects(async () => db._fileStore.registerTables([define(fresh)]), /EISDIR/);
  await db._fileStore.close();
  assert.equal(readFileSync(`${primary}.bak`, "utf8"), damaged);

  // The same with a copy that is cut short, not damaged.
  const cut = damaged.slice("damaged line\n".length, -20);
  writeFileSync(`${primary}.bak`, cut);
  assert.throws(() => drain(new GroupedTableFiles(join(folder(dir, fresh)), fresh, "id").load([])), /EISDIR/);
  assert.equal(readFileSync(`${primary}.bak`, "utf8"), cut);
}

async function removesALeftConversionFile() {
  const dir = join(sandbox, "converting-left");
  const name = "package_grouping_converting_left";
  await groupedTable(dir, name);
  writeFileSync(join(folder(dir, name), "layout.converting"), "");
  await readTable(dir, name, false, "layout.converting");
  assert.ok(!listed(dir, name).includes("layout.converting"));
}

async function readsPastAnUnreadableCopy() {
  const dir = join(sandbox, "unreadable");
  const name = "package_grouping_unreadable";
  const table = await groupedTable(dir, name);
  const primary = join(folder(dir, name), groupFileName(rowGroup("row-1")));
  rmSync(primary);
  mkdirSync(primary);
  const db = await open(dir);
  await db._fileStore.registerTables([table]);
  rmSync(primary, { recursive: true });
  assert.deepEqual(await contents(db, table), fortyRows());
  await db._fileStore.close();
  assert.ok(statSync(primary).isFile(), "and the copy is written again");
}

async function repairsADamagedGroupOnce() {
  const dir = join(sandbox, "repair");
  const name = "package_grouping_repair";
  const table = await groupedTable(dir, name);
  const primary = join(folder(dir, name), groupFileName(rowGroup("row-1")));
  for (const path of [primary, `${primary}.bak`]) writeFileSync(path, `damaged line\n${readFileSync(path, "utf8")}`);
  const copies = () => listed(dir, name).filter((file) => file.includes(".corrupt")).length;
  const start = async () => {
    const db = await open(dir);
    await db._fileStore.registerTables([table]);
    assert.deepEqual(await contents(db, table), fortyRows());
    await db._fileStore.close();
    return copies();
  };
  const first = await start();
  assert.ok(first > 0);
  assert.equal(await start(), first, "no more copies at the next start");
  assert.ok(!readFileSync(primary, "utf8").includes("damaged line"));
}

/** A row file the disk will not remove, after the switch. */
async function keepsGroupFilesWhenDeletionFails() {
  const dir = join(sandbox, "undeletable");
  const name = "package_grouping_undeletable";
  const table = await perRowTable(dir, name);
  mkdirSync(join(folder(dir, name), "row-5.json.bak"), { recursive: true });
  const db = await open(dir);
  await db._fileStore.registerTables([table], { groupRows: true });
  await until(() => listed(dir, name).includes("layout.marker"), "the switch");
  await pause();
  await db._fileStore.close();
  assert.equal(groupFiles(dir, name).length, 64);
}

async function keepsRowOrder() {
  const dir = join(sandbox, "order");
  const name = "package_grouping_order";
  const table = define(name);
  const db = await open(dir);
  await db._fileStore.registerTables([table]);
  for (const id of ["b", "a", "B", "a-1"]) await db.insert(table).values({ id, body: id });
  await db._fileStore.close();
  // Each read is of a name this process has not registered, so it takes the path a package's first start does.
  const read = async (from: string, as: string, options?: { groupRows: true }) => {
    cpSync(folder(dir, from), folder(dir, as), { recursive: true });
    const copy = define(as);
    const store = await open(dir);
    await store._fileStore.registerTables([copy], options);
    const ids = ((await store.select().from(copy)) as Array<{ id: string }>).map((row) => row.id);
    if (options) await until(() => isConverted(dir, as), "the conversion");
    await store._fileStore.close();
    return ids;
  };
  const perRow = await read(name, `${name}_per`);
  await read(name, `${name}_converting`, { groupRows: true });
  assert.deepEqual(await read(`${name}_converting`, `${name}_grouped`), perRow);
}

/** Runs `work` with a clock that ends every read stretch after one step, and `during` at each pause. */
async function atEveryPause(work: () => unknown, during: () => unknown) {
  const now = performance.now;
  let clock = 0;
  let pauses = 0;
  let done = false;
  const ran: unknown[] = [];
  performance.now = () => (clock += 1000);
  const beat = () =>
    setImmediate(() => {
      if (done) return;
      pauses += 1;
      ran.push(during());
      beat();
    });
  try {
    const working = work();
    beat();
    await working;
  } finally {
    done = true;
    performance.now = now;
  }
  await Promise.all(ran);
  return pauses;
}

/** A grouped or per-row folder copied under a name this process has not registered, so registering it reads it. */
function unread(dir: string, from: string) {
  const name = `${from}_unread${(reads += 1)}`;
  cpSync(folder(dir, from), folder(dir, name), { recursive: true });
  return { name, table: define(name) };
}

const snapshot = (dir: string, name: string) =>
  listed(dir, name)
    .sort()
    .map((file) => `${file}:${readFileSync(join(folder(dir, name), file), "utf8")}`);

async function pausesOnlyWithTheOption() {
  const dir = join(sandbox, "paused");
  const name = "package_grouping_paused";
  await perRowTable(dir, name);
  const db = await open(dir);
  const plain = unread(dir, name);
  assert.equal(db._fileStore.registerTables([plain.table]), undefined, "without the option it stays synchronous");
  const { table, name: as } = unread(dir, name);
  let early = 0;
  const pauses = await atEveryPause(
    () => db._fileStore.registerTables([table], { groupRows: true }),
    () => {
      try {
        void db.select().from(table);
      } catch {
        early += 1;
      }
    },
  );
  assert.ok(pauses >= 40, `a pause between row files, got ${pauses}`);
  assert.ok(early >= 40, "the table is not usable before it has all its rows");
  assert.deepEqual(await contents(db, table), fortyRows());
  await until(() => isConverted(dir, as), "the conversion");
  await db._fileStore.close();

  // A large group file is paused inside, not only between files.
  const large = await open(dir);
  await large._fileStore.registerTables([define("package_grouping_large")], { groupRows: true });
  const many = define("package_grouping_large");
  for (let i = 0; i < 8000; i += 1) await large.insert(many).values({ id: `row-${i}`, body: "x" });
  await large._fileStore.close();
  const again = await open(dir);
  const copy = unread(dir, "package_grouping_large");
  const inside = await atEveryPause(
    () => again._fileStore.registerTables([copy.table], { groupRows: true }),
    () => {},
  );
  assert.ok(inside > 100, `pauses inside the 32 group files, got ${inside}`);
  assert.equal((await again.select().from(copy.table)).length, 8000);
  await again._fileStore.close();
}

async function keepsItsOwnListOfTables() {
  const dir = join(sandbox, "list");
  await perRowTable(dir, "package_grouping_list");
  const copy = unread(dir, "package_grouping_list");
  const db = await open(dir);
  const list = [copy.table];
  const registration = db._fileStore.registerTables(list, { groupRows: true });
  list.length = 0;
  await registration;
  assert.deepEqual(await contents(db, copy.table), fortyRows());
  await db._fileStore.close();
}

async function aPlainCallTakesTheNameDuringAPause() {
  const dir = join(sandbox, "taken");
  const name = "package_grouping_taken";
  await perRowTable(dir, name);
  const copy = unread(dir, name);
  const db = await open(dir);
  let taken = false;
  await atEveryPause(
    () => db._fileStore.registerTables([copy.table], { groupRows: true }),
    async () => {
      if (taken) return;
      taken = true;
      db._fileStore.registerTables([copy.table]);
      await db.insert(copy.table).values({ id: "meanwhile", body: "kept" });
    },
  );
  assert.equal((await contents(db, copy.table)).meanwhile, "kept", "the paused read must not replace the rows");
  await db._fileStore.close();
}

async function twoCallsTakeTurns() {
  const dir = join(sandbox, "turns");
  const name = "package_grouping_turns";
  await perRowTable(dir, name);
  const copy = unread(dir, name);
  const other = define(copy.name);
  const db = await open(dir);
  await atEveryPause(
    () =>
      Promise.all([
        db._fileStore.registerTables([copy.table], { groupRows: true }),
        db._fileStore.registerTables([other], { groupRows: true }),
      ]),
    () => {},
  );
  assert.deepEqual(await contents(db, copy.table), fortyRows());
  await db._fileStore.close();
}

async function aFlushDuringAPauseLosesNoRepair() {
  const dir = join(sandbox, "untouched");
  const name = "package_grouping_untouched";
  await perRowTable(dir, name);
  // One primary is cut, so the read recovers it from its .bak and has something to repair.
  cpSync(join(folder(dir, name), "row-1.json"), join(folder(dir, name), "row-1.json.bak"));
  writeFileSync(join(folder(dir, name), "row-1.json"), "[{");
  const copy = unread(dir, name);
  const db = await open(dir);
  await atEveryPause(
    () => db._fileStore.registerTables([copy.table], { groupRows: true }),
    async () => {
      let registered = true;
      try {
        void db.select().from(copy.table);
      } catch {
        registered = false;
      }
      if (registered) return;
      await db.transaction(async () => {});
      await db._fileStore.flush();
    },
  );
  assert.deepEqual(await contents(db, copy.table), fortyRows());
  await db._fileStore.flush();
  assert.equal(
    readFileSync(join(folder(dir, copy.name), "row-1.json"), "utf8"),
    readFileSync(join(folder(dir, copy.name), "row-1.json.bak"), "utf8"),
    "a flush during a pause must not use up the repair the read left for later",
  );
  await db._fileStore.close();
}

async function closeEndsAPausedRead() {
  const dir = join(sandbox, "closed");
  const name = "package_grouping_closed";
  await perRowTable(dir, name);
  const copy = unread(dir, name);
  const before = snapshot(dir, copy.name);
  const db = await open(dir);
  let closing: Promise<void> | undefined;
  let registration: Promise<unknown> | undefined;
  await atEveryPause(
    () =>
      (registration = assert.rejects(
        db._fileStore.registerTables([copy.table], { groupRows: true }) as Promise<void>,
        /closing or closed/,
      )),
    () => (closing ??= db._fileStore.close()),
  );
  await registration;
  await closing;
  assert.deepEqual(snapshot(dir, copy.name), before);
  assert.ok(!existsSync(join(dir, ".writer-lease")), "the lease is released");
}

async function conversionWaitsForTheRead() {
  const dir = join(sandbox, "held");
  await perRowTable(dir, "package_grouping_held_a");
  await perRowTable(dir, "package_grouping_held_b");
  const first = unread(dir, "package_grouping_held_a");
  const second = unread(dir, "package_grouping_held_b");
  const db = await open(dir);
  let converting = 0;
  await atEveryPause(
    () => db._fileStore.registerTables([first.table, second.table], { groupRows: true }),
    () => {
      try {
        void db.select().from(second.table);
      } catch {
        converting += listed(dir, first.name).includes("layout.converting") ? 1 : 0;
        converting += groupFiles(dir, first.name).length;
      }
    },
  );
  assert.equal(converting, 0, "no conversion while a later table is still being read");
  await until(() => isConverted(dir, second.name), "the conversions");
  await db._fileStore.close();
}

async function aFailedReadKeepsEarlierTablesGrouped() {
  const dir = join(sandbox, "failed-read");
  await perRowTable(dir, "package_grouping_good");
  const good = unread(dir, "package_grouping_good");
  const bad = define("package_grouping_bad");
  mkdirSync(folder(dir, "package_grouping_bad"), { recursive: true });
  writeFileSync(join(folder(dir, "package_grouping_bad"), "restored_archive.json"), "[");
  const db = await open(dir);
  await assert.rejects(
    db._fileStore.registerTables([good.table, bad], { groupRows: true }) as Promise<void>,
    /not valid JSON/,
  );
  assert.throws(() => db.select().from(bad));
  await until(() => isConverted(dir, good.name), "the earlier table's conversion");
  await db._fileStore.close();
}

try {
  await runNamedCases(
    [
      unchangedWithoutOption,
      converts,
      leftoversBesideMarker,
      survivesCrashAtEveryStep,
      failedConversionKeepsSaving,
      closeStopsConversion,
      waitsForBackups,
      downgradeIsRefused,
      failedWritesAreRetried,
      survivesCutAndDamagedFiles,
      keepsRowsWithoutTextKeys,
      backupsRestore,
      waitsForPhoneFiles,
      registeredTwiceConvertsOnce,
      savesWithoutFsync,
      closeSavesBeforeTheArchive,
      noKeyCanNameTheArchive,
      restoresAnArchiveIntoGroups,
      restoreSurvivesARollback,
      setsAsideAnArchiveBesideRows,
      restoresALargeArchiveWithoutRowFiles,
      loadsAWholeTableWithoutTextKeys,
      keepsBothCopiesWhenNeitherCanBeTrusted,
      setsAsideDamagedRowsWithoutTextKeys,
      repairsRowsWithoutTextKeysFromTheirBackup,
      readsTheOtherCopyAfterARewriteStoppedBetweenThem,
      keepsTheOlderRowsWhenARewrittenFileIsCut,
      readsTheBackupWhenARewrittenFileIsNotAllThere,
      keepsARowDroppedByARewriteThatStopped,
      keepsADroppedRowGoneWhenALaterLineIsDamaged,
      keepsRowsWithoutTextKeysWhenAReadIsRefused,
      removesALeftConversionFile,
      readsPastAnUnreadableCopy,
      repairsADamagedGroupOnce,
      keepsGroupFilesWhenDeletionFails,
      keepsRowOrder,
      pausesOnlyWithTheOption,
      aPlainCallTakesTheNameDuringAPause,
      keepsItsOwnListOfTables,
      twoCallsTakeTurns,
      aFlushDuringAPauseLosesNoRepair,
      closeEndsAPausedRead,
      conversionWaitsForTheRead,
      aFailedReadKeepsEarlierTablesGrouped,
    ].map((run) => ({ name: run.name, run })),
  );
} finally {
  await temp!.remove();
}
