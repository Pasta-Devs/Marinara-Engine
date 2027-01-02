// POST /api/backup copies the data folders. It must leave out the live writer lease: its owner.json blocks
// startup when restored on another host (#6083), and on Docker/Termux its live socket made cp fail outright. So must
// the lease folders that a killed Engine renamed and did not get to delete, which don't stop a start either (#11486).
// The message index a start keeps is left out too: the store makes it again from the message files.
// Files that are being written while a backup runs are in no backup, and one that is deleted meanwhile ends none (#11479).
// Deleting a backup folder removes only a folder inside the backups folder. A backup that fails midway leaves nothing,
// what a stopped one left is removed by the next, and its own files are on disk before the folder gets its name.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import fs, { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";

// A Unix socket path must stay short (about 104 bytes on macOS), so storage lives under /tmp off Windows.
const storageRoot = await mkdtemp(join(process.platform === "win32" ? tmpdir() : "/tmp", "mbl-"));
const storageDir = join(storageRoot, "storage");
process.env.FILE_STORAGE_DIR = storageDir;
const app = Fastify();
const socketServers: Server[] = [];
/** Docker and Termux keep a liveness socket in the lease folder; Node's cp refuses to copy sockets. */
async function addLiveSocket(leaseFolder: string) {
  if (process.platform === "win32") return;
  const server = createServer();
  socketServers.push(server);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(join(leaseFolder, "live.sock"), resolve);
  });
}
let closeDb: (() => Promise<void>) | undefined;
try {
  // What a kill leaves between the lease's rename and its delete. The store starts with these in its folder.
  const leftoverLeases = ["stale", "released"].map((how) => `.writer-lease.${how}-${crypto.randomUUID()}`);
  for (const name of leftoverLeases) {
    await mkdir(join(storageDir, name), { recursive: true });
    await writeFile(join(storageDir, name, "owner.json"), "{}");
    await addLiveSocket(join(storageDir, name));
  }
  const ownNotes = [".writer-lease-notes.txt", ".writer-lease.stale-notes.txt"];
  for (const name of ownNotes) await writeFile(join(storageDir, name), "notes");

  const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
  closeDb = closeDB;
  app.decorate("db", await getDB());
  const { backupRoutes } = await import("../../../packages/server/src/routes/backup.routes.js");
  await app.register(backupRoutes, { prefix: "/api/backup" });
  await app.ready();

  const lease = join(storageDir, ".writer-lease");
  assert.ok(existsSync(join(lease, "owner.json")), "the running store holds its writer lease");
  await mkdir(join(storageDir, "tables", ".writer-lease"), { recursive: true });
  await writeFile(join(storageDir, "tables", ".writer-lease", "keep.json"), "{}");
  await writeFile(join(storageDir, "message-index-cache.json"), "{}");
  // What a write of it leaves there until the file takes its name.
  await writeFile(join(storageDir, "message-index-cache.json.tmp-1-1"), "{");
  await addLiveSocket(lease);

  // Files being written, by the functions the Engine writes them with, each stopped just before the rename that gives
  // it its name: a table, the .bak of another table and a picture. A person's own notes.tmp is not one of them.
  const { atomicWriteFile } = await import("../../../packages/server/src/platform/durable-file.js");
  const { writeFileAtomic } = await import("../../../packages/server/src/platform/atomic-write.js");
  const { writeFullBackupArchive } = await import("../../../packages/server/src/platform/backup/profile-archive.js");
  const dataDir = process.env.DATA_DIR!;
  const settings = join(storageDir, "tables", "app_settings");
  const ada = join(dataDir, "avatars", "ada.png");
  for (const folder of [settings, dirname(ada), join(dataDir, "knowledge-sources")]) {
    await mkdir(folder, { recursive: true });
  }
  await writeFile(join(settings, "ui.json"), "[]");
  await writeFile(join(dataDir, "knowledge-sources", "notes.tmp"), "notes");
  const waiting = [join(settings, "ui.json.bak"), join(settings, "theme.json"), ada];
  const beingWritten: string[] = [];
  const renameNow = fs.rename;
  let finishWriting = () => {};
  const mayFinish = new Promise<void>((resolve) => (finishWriting = resolve));
  Object.assign(fs, {
    rename: async (from: string, to: string) => {
      if (waiting.includes(to)) {
        beingWritten.push(basename(from));
        await mayFinish;
      }
      return renameNow(from, to);
    },
  });
  syncBuiltinESMExports();
  const writes = Promise.all([
    atomicWriteFile(join(settings, "ui.json"), "[]"),
    atomicWriteFile(join(settings, "theme.json"), "[]"),
    writeFileAtomic(ada, "picture"),
  ]);
  while (beingWritten.length < waiting.length) await new Promise((resolve) => setImmediate(resolve));

  const response = await app.inject({ method: "POST", url: "/api/backup" });
  const archive = join(storageRoot, "archive.zip");
  await writeFullBackupArchive(await getDB(), archive, "marinara-backup-probe", storageRoot);
  finishWriting();
  await writes;
  Object.assign(fs, { rename: renameNow });
  syncBuiltinESMExports();
  assert.equal(response.statusCode, 200, response.body);
  const backupDir = join(dataDir, "backups", response.json().backupName);
  const copied = readdirSync(backupDir, { recursive: true }).map((path) => basename(String(path)));
  // The archives store their files' names as they are.
  const archives = [join(backupDir, "marinara-profile.zip"), archive].map((path) => readFileSync(path));
  for (const name of [...beingWritten, ...leftoverLeases]) {
    assert.ok(!copied.includes(name), `${name} is not copied`);
    assert.ok(!archives.some((bytes) => bytes.includes(name)), `${name} is in no archive`);
  }
  assert.ok(copied.includes("ui.json"), "the table that is being replaced is there");
  assert.ok(copied.includes("notes.tmp"), "a person's own .tmp file is there");
  assert.ok(existsSync(join(backupDir, "storage")), "storage is still copied");
  assert.deepEqual(
    readdirSync(join(backupDir, "storage"))
      .filter((name) => name.startsWith(".writer-lease"))
      .sort(),
    ownNotes,
    "the writer lease and its leftovers are left out, and a person's own files with such a name are not",
  );
  for (const name of ownNotes) {
    assert.ok(readFileSync(archive).includes(`marinara-backup-probe/storage/${name}`), `${name} is in the archive`);
  }
  for (const name of leftoverLeases) assert.ok(existsSync(join(storageDir, name)), "a backup deletes no lease folder");
  assert.deepEqual(
    readdirSync(join(backupDir, "storage")).filter((name) => name.startsWith("message-index")),
    [],
    "so is the message index",
  );
  assert.ok(
    existsSync(join(backupDir, "storage", "tables", ".writer-lease", "keep.json")),
    "only the top-level lease is skipped",
  );

  const { removeBackupFolder } = await import("../../../packages/server/src/platform/backup/backup-route-files.js");
  const outside = join(process.env.DATA_DIR!, "outside-backups");
  await mkdir(outside, { recursive: true });
  await assert.rejects(removeBackupFolder(join("..", "outside-backups")), /Invalid backup name/u);
  await assert.rejects(removeBackupFolder(""), /Invalid backup name/u);
  assert.ok(existsSync(outside), "a name leading out of the backups folder deletes nothing");
  assert.ok(existsSync(backupDir), "naming the backups folder itself deletes nothing");
  assert.equal(await removeBackupFolder(response.json().backupName), true, "a backup in the folder is deleted");
  assert.equal(existsSync(backupDir), false);

  // Files and folders deleted while they are being copied. As soon as the first entry of the folder is in the backup,
  // the test deletes the others. The copy waits for the disk before each entry it looks at, and an immediate runs on
  // every turn of the event loop between two waits, so the deletion always comes first.
  const backups = join(dataDir, "backups");
  const live = join(dataDir, "sprites", "live");
  for (const number of [1, 2, 3]) {
    await mkdir(join(live, `folder-${number}`), { recursive: true });
    await writeFile(join(live, `folder-${number}`, "smile.png"), "picture");
    await writeFile(join(live, `file-${number}.png`), "picture");
  }
  const deleted: string[] = [];
  const deleteTheRest = () => {
    const unfinished = readdirSync(backups).find((name) => name.startsWith(".unfinished-marinara-backup-"));
    const copy = unfinished && join(backups, unfinished, "sprites", "live");
    const there = copy && existsSync(copy) ? readdirSync(copy) : [];
    if (there.length === 0) {
      turn = setImmediate(deleteTheRest);
      return;
    }
    for (const name of readdirSync(live).filter((entry) => !there.includes(entry))) {
      rmSync(join(live, name), { recursive: true });
      deleted.push(name);
    }
  };
  let turn = setImmediate(deleteTheRest);
  const during = await app.inject({ method: "POST", url: "/api/backup" });
  clearImmediate(turn);
  assert.equal(during.statusCode, 200, during.body);
  for (const kind of ["file-", "folder-"]) {
    assert.ok(
      deleted.some((name) => name.startsWith(kind)),
      `a ${kind.slice(0, -1)} was deleted during the copy`,
    );
  }
  const duringDir = join(backups, during.json().backupName);
  assert.deepEqual(readdirSync(join(duringDir, "sprites", "live")), readdirSync(live), "what is left is copied");
  assert.ok(existsSync(join(duringDir, "knowledge-sources", "notes.tmp")), "and so are the folders after it");
  assert.equal(await removeBackupFolder(during.json().backupName), true);

  // A copy that fails after the profile ZIP and one folder are written: the request fails, and neither the list nor
  // the backups folder shows a trace of it. A folder an older version made is listed whatever it holds.
  const listed = async () =>
    ((await app.inject({ method: "GET", url: "/api/backup" })).json() as Array<{ name: string }>).map(
      ({ name }) => name,
    );
  await mkdir(join(backups, "marinara-backup-2026-01-02_03-04-05"));
  const failsWith = async (expected: RegExp, why: string) => {
    const failed = await app.inject({ method: "POST", url: "/api/backup" });
    assert.equal(failed.statusCode, 500, `${why}: ${failed.body}`);
    assert.match(failed.json().message, expected, why);
    assert.deepEqual(await listed(), ["marinara-backup-2026-01-02_03-04-05"], `${why}: not listed`);
    assert.deepEqual(readdirSync(backups), ["marinara-backup-2026-01-02_03-04-05"], `${why}: nothing is left`);
  };
  const originalCopyFile = fs.copyFile;
  const beforeAdaIsCopied: Array<[why: string, expected: RegExp, step: (to: string) => void]> = [
    [
      "a full disk",
      /no space left/u,
      () => {
        throw Object.assign(new Error("no space left on device"), { code: "ENOSPC" });
      },
    ],
    // The next two end in ENOENT too, as a deleted picture does.
    ["the unfinished backup is deleted", /ENOENT/u, (to) => rmSync(dirname(to), { recursive: true })],
    ["the whole data folder is gone", /ENOENT/u, () => rmSync(dirname(ada), { recursive: true })],
  ];
  for (const [why, expected, step] of beforeAdaIsCopied) {
    Object.assign(fs, {
      copyFile: async (from: string, to: string) => {
        if (from === ada) step(to);
        return originalCopyFile(from, to);
      },
    });
    syncBuiltinESMExports();
    await failsWith(expected, why);
  }
  Object.assign(fs, { copyFile: originalCopyFile });
  syncBuiltinESMExports();
  await mkdir(dirname(ada));
  await writeFile(ada, "picture");
  // A storage folder that holds the backups folder would be copied into itself without end.
  process.env.FILE_STORAGE_DIR = dataDir;
  await failsWith(/subdirectory of self/u, "a storage folder that holds the backup");
  process.env.FILE_STORAGE_DIR = storageDir;

  // What a stopped backup left is removed by the next one, but not a folder another request is still writing: two
  // backups asked for at once both finish, each under its own name, also when both get to naming at the same moment.
  await mkdir(join(backups, ".unfinished-marinara-backup-0a1b2c3d", "storage"), { recursive: true });
  const originalRename = fs.rename;
  const originalOpen = fs.open;
  const flushed = new Set<string>();
  let naming = 0;
  let bothNaming = () => {};
  const bothAreNaming = new Promise<void>((resolve) => (bothNaming = resolve));
  Object.assign(fs, {
    // The Engine opens a finished file again only to flush it.
    open: (path: string, flags?: string, mode?: number) => {
      if (flags === "r+") flushed.add(path);
      return originalOpen(path, flags, mode);
    },
    rename: async (from: string, to: string) => {
      if (from.includes(".unfinished-marinara-backup-")) {
        const own = ["marinara-profile.zip", "RESTORE.txt"].filter((name) => !flushed.has(join(from, name)));
        assert.deepEqual(own, [], "the profile ZIP and the notes are on disk before the backup is listed");
        if (++naming === 2) bothNaming();
        await bothAreNaming;
      }
      return originalRename(from, to);
    },
  });
  syncBuiltinESMExports();
  const made = await Promise.all([1, 2].map(() => app.inject({ method: "POST", url: "/api/backup" })));
  Object.assign(fs, { open: originalOpen, rename: originalRename });
  syncBuiltinESMExports();
  for (const reply of made) assert.equal(reply.statusCode, 200, reply.body);
  const names = made.map((reply) => reply.json().backupName as string);
  assert.equal(new Set(names).size, 2, `two backups, two names: ${names.join(", ")}`);
  assert.deepEqual(readdirSync(backups).sort(), ["marinara-backup-2026-01-02_03-04-05", ...names].sort());
  for (const name of names) {
    assert.ok(existsSync(join(backups, name, "avatars", "ada.png")), `${name} is complete`);
    assert.equal((await app.inject({ method: "DELETE", url: `/api/backup/${name}` })).statusCode, 200);
  }
  console.info("Backup folder writer-lease regression passed");
} finally {
  for (const server of socketServers) {
    if (server.listening) await new Promise((resolve) => server.close(resolve));
  }
  await app.close();
  await closeDb?.();
  await rm(storageRoot, { recursive: true, force: true });
}
