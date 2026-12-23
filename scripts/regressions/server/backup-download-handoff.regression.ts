// Downloading a backup: the server prepares the archive as a job, the Settings panel polls its status and hands the
// browser a one-time link, and the file downloads once. Closing the server while a job is still preparing waits for
// it, then removes its temporary files. A backup made right after a write holds that row in its storage files, and
// leaves out the message index a start keeps in the storage folder. The Settings panel side and the HEAD rule read
// source.
import assert from "node:assert/strict";
import AdmZip from "adm-zip";
import { readdirSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import {
  backupRoutes,
  buildPreparedBackupDownloadUrl,
  isPreparedBackupDownloadTokenValid,
} from "../../../packages/server/src/routes/backup.routes.js";
import { writeFullBackupArchive } from "../../../packages/server/src/platform/backup/profile-archive.js";
import { getFileStorageDir } from "../../../packages/server/src/config/runtime-config.js";
import { getDataDir } from "../../../packages/server/src/utils/data-dir.js";
import { createAppSettingsStorage } from "../../../packages/server/src/services/storage/app-settings.storage.js";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const jobId = "job/id";
const token = "token+value";

assert.equal(buildPreparedBackupDownloadUrl(jobId, token), "/api/backup/download/file/job%2Fid?token=token%2Bvalue");
assert.equal(isPreparedBackupDownloadTokenValid(token, token), true);
assert.equal(isPreparedBackupDownloadTokenValid(token, "wrong-token"), false);
assert.equal(isPreparedBackupDownloadTokenValid(token, undefined), false);

const settingsPanelSource = readFileSync(
  join(repositoryRoot, "packages/client/src/components/panels/SettingsPanel.tsx"),
  "utf8",
);
const backupRoutesSource = readFileSync(join(repositoryRoot, "packages/server/src/routes/backup.routes.ts"), "utf8");
assert.match(
  backupRoutesSource,
  /"\/download\/file\/:jobId",\s*\{ exposeHeadRoute: false,/u,
  "HEAD requests must not consume the one-time prepared backup job",
);
const handlerStart = settingsPanelSource.indexOf("const handleCreateBackup = async () =>");
const handlerEnd = settingsPanelSource.indexOf("const { data: backups }", handlerStart);
assert.ok(handlerStart >= 0 && handlerEnd > handlerStart);
const handlerSource = settingsPanelSource.slice(handlerStart, handlerEnd);
assert.match(handlerSource, /\/backup\/download\/status\/\$\{encodeURIComponent\(started\.jobId\)\}/u);
assert.match(handlerSource, /window\.location\.assign\(status\.downloadUrl\)/u);
assert.doesNotMatch(handlerSource, /\.blob\(\)|createObjectURL|showSaveFilePicker/u);

// Each job prepares its archive in its own temporary folder.
const jobFolders = () => readdirSync(tmpdir()).filter((name) => name.startsWith("marinara-backup-download-"));
const { getDB, closeDB, flushDB } = await import("../../../packages/server/src/db/connection.js");
const app = Fastify();
let preparingFolder: string | undefined;
try {
  app.decorate("db", await getDB());
  await app.register(backupRoutes, { prefix: "/api/backup" });
  await app.ready();

  // The store writes rows to disk on a timer, so a backup started right after a write must flush it first. The
  // profile tables in the archive read rows from memory; the raw storage files show whether the row reached disk.
  const probeDir = await mkdtemp(join(tmpdir(), "marinara-backup-flush-"));
  try {
    const db = await getDB();
    const settings = createAppSettingsStorage(db);
    await settings.set("backup-flush-probe-earlier", "already on disk");
    await flushDB();
    const marker = `backup-flush-probe-${Date.now()}`;
    await settings.set(marker, "written just before the backup");
    const index = "message-index-cache.json";
    const backgrounds = join(getDataDir(), "backgrounds");
    await mkdir(backgrounds, { recursive: true });
    for (const path of [join(getFileStorageDir(), index), join(getFileStorageDir(), `${index}.tmp-1-1`)]) {
      await writeFile(path, "{}");
    }
    await writeFile(join(backgrounds, index), "{}");
    const probeArchive = join(probeDir, "probe.zip");
    await writeFullBackupArchive(db, probeArchive, "probe", probeDir);
    const entries = new AdmZip(probeArchive).getEntries();
    assert.deepEqual(
      entries.map(({ entryName }) => entryName).filter((name) => name.includes(index)),
      [`probe/backgrounds/${index}`],
      "the message index is left out, and only in the storage folder",
    );
    const storageEntries = entries.filter((entry) => entry.entryName.startsWith("probe/storage/"));
    assert.ok(storageEntries.length > 0, "a full backup copies the storage folder");
    assert.ok(
      storageEntries.some((entry) => entry.getData().toString("utf8").includes(marker)),
      "a row written just before a full backup is in the backup's storage files",
    );
  } finally {
    await rm(probeDir, { recursive: true, force: true });
  }

  const started = await app.inject({ method: "POST", url: "/api/backup/download/start" });
  assert.equal(started.statusCode, 202, started.body);
  const { jobId: startedJobId } = started.json() as { jobId: string };
  let status: { status: string; downloadUrl?: string; error?: string } = { status: "preparing" };
  for (let attempt = 0; attempt < 400 && status.status === "preparing"; attempt += 1) {
    if (attempt > 0) await new Promise((done) => setTimeout(done, 50));
    const response = await app.inject({
      method: "GET",
      url: `/api/backup/download/status/${encodeURIComponent(startedJobId)}`,
    });
    assert.equal(response.statusCode, 200, response.body);
    status = response.json();
  }
  assert.equal(status.status, "ready", JSON.stringify(status));
  assert.ok(status.downloadUrl, "a ready job gives the browser its download link");

  const file = await app.inject({ method: "GET", url: status.downloadUrl });
  assert.equal(file.statusCode, 200, file.body);
  assert.equal(file.headers["content-type"], "application/zip");
  assert.equal(file.rawPayload.subarray(0, 2).toString("latin1"), "PK", "the download is a ZIP archive");
  const again = await app.inject({ method: "GET", url: status.downloadUrl });
  assert.equal(again.statusCode, 404, "a prepared backup downloads only once");

  // Only this job's folder counts: another download on this machine can add or remove folders with the same prefix.
  const foldersBefore = new Set(jobFolders());
  const preparing = await app.inject({ method: "POST", url: "/api/backup/download/start" });
  assert.equal(preparing.statusCode, 202, preparing.body);
  assert.equal((preparing.json() as { status: string }).status, "preparing");
  const newFolders = jobFolders().filter((name) => !foldersBefore.has(name));
  assert.equal(newFolders.length, 1, `the preparing job made one temporary folder: ${newFolders.join(", ")}`);
  preparingFolder = newFolders[0];
} finally {
  await app.close();
  await closeDB();
}
assert.equal(
  jobFolders().includes(preparingFolder!),
  false,
  "closing the server waits for the preparing job, then removes its temporary folder",
);

console.log("Backup download handoff regression passed.");
