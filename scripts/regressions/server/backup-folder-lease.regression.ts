// POST /api/backup copies the data folders. It must leave out the live writer lease: its owner.json blocks
// startup when restored on another host (#6083), and on Docker/Termux its live socket made cp fail outright. The
// message index a start keeps is left out too: the store makes it again from the message files.
// Deleting a backup folder removes only a folder inside the backups folder. A backup that fails midway leaves nothing,
// what a stopped one left is removed by the next, and its own files are on disk before the folder gets its name.
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import fs, { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";

// A Unix socket path must stay short (about 104 bytes on macOS), so storage lives under /tmp off Windows.
const storageRoot = await mkdtemp(join(process.platform === "win32" ? tmpdir() : "/tmp", "mbl-"));
const storageDir = join(storageRoot, "storage");
process.env.FILE_STORAGE_DIR = storageDir;
const app = Fastify();
const socketServer = createServer();
let closeDb: (() => Promise<void>) | undefined;
try {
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
  if (process.platform !== "win32") {
    // Docker and Termux keep a liveness socket here; Node's cp refuses to copy sockets.
    await new Promise<void>((resolve, reject) => {
      socketServer.once("error", reject);
      socketServer.listen(join(lease, "live.sock"), resolve);
    });
  }

  const response = await app.inject({ method: "POST", url: "/api/backup" });
  assert.equal(response.statusCode, 200, response.body);
  const backupDir = join(process.env.DATA_DIR!, "backups", response.json().backupName);
  assert.ok(existsSync(join(backupDir, "storage")), "storage is still copied");
  assert.equal(existsSync(join(backupDir, "storage", ".writer-lease")), false, "the writer lease is left out");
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

  // A copy that fails after the profile ZIP and one folder are written: the request fails, and neither the list nor
  // the backups folder shows a trace of it. A folder an older version made is listed whatever it holds.
  const backups = join(process.env.DATA_DIR!, "backups");
  const listed = async () =>
    ((await app.inject({ method: "GET", url: "/api/backup" })).json() as Array<{ name: string }>).map(
      ({ name }) => name,
    );
  await mkdir(join(process.env.DATA_DIR!, "avatars"), { recursive: true });
  await writeFile(join(process.env.DATA_DIR!, "avatars", "ada.png"), "picture");
  await mkdir(join(backups, "marinara-backup-2026-01-02_03-04-05"));
  const originalCp = fs.cp;
  let copies = 0;
  Object.assign(fs, {
    cp: async (...args: Parameters<typeof originalCp>) => {
      if (++copies === 2) throw Object.assign(new Error("no space left on device"), { code: "ENOSPC" });
      return originalCp(...args);
    },
  });
  syncBuiltinESMExports();
  const failed = await app.inject({ method: "POST", url: "/api/backup" });
  Object.assign(fs, { cp: originalCp });
  syncBuiltinESMExports();
  assert.equal(failed.statusCode, 500, failed.body);
  assert.match(failed.json().message, /no space left/u);
  assert.deepEqual(await listed(), ["marinara-backup-2026-01-02_03-04-05"], "a failed backup is not listed");
  assert.deepEqual(readdirSync(backups), ["marinara-backup-2026-01-02_03-04-05"], "a failed backup leaves nothing");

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
  if (socketServer.listening) await new Promise((resolve) => socketServer.close(resolve));
  await app.close();
  await closeDb?.();
  await rm(storageRoot, { recursive: true, force: true });
}
