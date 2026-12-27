// Downloading a backup or a profile export: the server prepares the file as a job, the Settings panel polls its status
// and hands the browser a one-time link, and the file downloads once. Closing the server removes every job's temporary
// files, also those of a job that is still being written, and a job nobody fetched goes after an hour. What a run left
// that could not remove them goes when the server starts, and nothing else does (#11731). A backup made right after
// a write holds that row in its storage files, and leaves out the message index a start keeps in the storage folder. A
// profile that its export does not fit gets an answer that names what does (#11684). When two pages wait for one file,
// the page that comes second hears that the file was handed over. The Settings panel side and the HEAD rule read source.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import AdmZip from "adm-zip";
import syncFs, { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import fs, { mkdir, mkdtemp, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { mock } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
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
import { createCharactersStorage } from "../../../packages/server/src/services/storage/characters.storage.js";
import { ProfileArchiveTooLargeError } from "../../../packages/server/src/platform/backup/stored-zip.js";
import {
  createTemporaryArchivePath,
  removeLeftoverDownloads,
} from "../../../packages/server/src/platform/backup/backup-route-files.js";
import {
  backupDownload,
  createDownloadJobs,
  type DownloadContent,
} from "../../../packages/server/src/services/backup/backup-downloads.js";
import { logger } from "../../../packages/server/src/lib/logger.js";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
// Its own temporary folder: a start of the server removes folders from it, and other regressions make theirs meanwhile.
const temporaryRoot = await mkdtemp(join(tmpdir(), "marinara-backup-handoff-"));
for (const name of ["TMPDIR", "TEMP", "TMP"]) process.env[name] = temporaryRoot;
process.once("exit", () => rmSync(temporaryRoot, { recursive: true, force: true }));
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
// Both buttons wait for their file with this helper.
const waitSource = readFileSync(join(repositoryRoot, "packages/client/src/lib/prepared-download.ts"), "utf8");
assert.match(handlerSource, /prepareDownload\("\/backup\/download\/start"\)/u);
assert.match(waitSource, /\/backup\/download\/status\/\$\{encodeURIComponent\(started\.jobId\)\}/u);
// Both open their link with this helper, which tells an editor with unsaved edits that the page stays (#11731).
const saveSource = readFileSync(join(repositoryRoot, "packages/client/src/lib/file-download.ts"), "utf8");
assert.match(handlerSource, /await savePreparedFile\(status\.downloadUrl, status\.filename\)/u);
assert.match(saveSource, /openingDownload = true;[^}]*window\.location\.assign\(url\);\s*\}/u);
for (const source of [handlerSource, waitSource]) {
  assert.doesNotMatch(source, /\.blob\(\)|createObjectURL|showSaveFilePicker/u, "the page never holds the file");
}

// The page's wait for either file, with a made-up server: a lost answer and a full minute (429) do not end it, and a job
// that is gone does. e2e/settings-consolidation.e2e.ts presses the button.
{
  const page = globalThis as unknown as { window?: unknown; fetch: typeof fetch };
  const [window, realFetch] = [page.window, page.fetch];
  const waits: number[] = [];
  const asked: string[] = [];
  let answers: Array<() => Response> = [];
  page.window = {
    localStorage: { getItem: () => null, removeItem: () => {} },
    setTimeout: (done: () => void, ms: number) => {
      waits.push(ms);
      setImmediate(done);
    },
  };
  page.fetch = async (url, init) => {
    asked.push(`${init?.method ?? "GET"} ${String(url)}`);
    const answer = answers.shift()!();
    // The page's own requests wait out a full minute (429) and ask again.
    if (answer.status === 429) setImmediate(() => mock.timers.tick(20_000));
    return answer;
  };
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const { prepareDownload } = await import("../../../packages/client/src/lib/prepared-download.js");
    const started = () => Response.json({ jobId: "job/1", status: "preparing" }, { status: 202 });
    const ready = { status: "ready", filename: "marinara-profile.zip", downloadUrl: "/api/backup/download/file/1" };
    answers = [
      started,
      () => {
        throw new TypeError("Failed to fetch");
      },
      () => Response.json({ error: "Too many requests" }, { status: 429 }),
      () => Response.json({ status: "preparing" }),
      () => Response.json({ status: "preparing" }),
      () => Response.json(ready),
    ];
    assert.deepEqual(await prepareDownload("/backup/export-profile/start?format=zip"), ready);
    assert.deepEqual(waits, [500, 1_000, 2_000, 4_000], "fewer than 60 requests a minute for two files at once");
    assert.equal(asked[0], "POST /api/backup/export-profile/start?format=zip");
    assert.ok(asked.slice(1).every((request) => request === "GET /api/backup/download/status/job%2F1"));

    answers = [started, () => Response.json({ error: "Download not found or expired" }, { status: 404 })];
    await assert.rejects(prepareDownload("/backup/download/start"), /not found or expired/u);

    const handedOver = { status: "handed-over", filename: "marinara-profile.zip" };
    for (const path of ["/backup/export-profile/start?format=zip", "/backup/download/start"]) {
      answers = [started, () => Response.json(handedOver)];
      assert.deepEqual(
        await prepareDownload(path),
        handedOver,
        "a file another page fetched ends the wait, not in error",
      );
    }
  } finally {
    mock.timers.reset();
    page.window = window;
    page.fetch = realFetch;
  }
}

// Each job prepares its archive in its own temporary folder.
const jobFolders = (prefix = "marinara-backup-download-") =>
  readdirSync(tmpdir()).filter((name) => name.startsWith(prefix));
/** Removing a folder is not awaited where a reply or a timer starts it. */
const waitUntilGone = async (path: string, message: string) => {
  for (let attempt = 0; attempt < 200 && existsSync(path); attempt += 1) {
    await new Promise((done) => setTimeout(done, 25));
  }
  assert.equal(existsSync(path), false, message);
};

// A job nobody fetches, with the clock moved by hand. One download of a kind is prepared at a time.
{
  const folders: string[] = [];
  mock.timers.enable({ apis: ["setInterval", "Date"], now: Date.now() });
  const jobs = createDownloadJobs();
  try {
    let finish = () => {};
    let held = new Promise<void>((done) => (finish = done));
    const content = (change: Partial<DownloadContent> = {}): DownloadContent => ({
      kind: "profile",
      format: "zip",
      feature: "Profile export",
      folderPrefix: "marinara-export-job-",
      filename: "export.zip",
      contentType: "application/zip",
      write: async (filePath, folder) => {
        folders.push(folder);
        await writeFile(filePath, "an export");
        await held;
      },
      ...change,
    });
    const [first, together] = await Promise.all([jobs.start(content()), jobs.start(content())]);
    assert.equal(first?.status, "preparing");
    assert.deepEqual(together, first, "two requests at the same moment share one export");
    assert.deepEqual(await jobs.start(content()), first, "a second start joins the export being prepared");
    assert.equal(await jobs.start(content({ format: "native" })), null, "another format waits its turn");
    const backup = await jobs.start(content({ kind: "backup", format: undefined }));
    assert.ok(backup && backup.jobId !== first!.jobId, "a backup and an export can be prepared together");

    mock.timers.tick(2 * 60 * 60 * 1_000);
    assert.ok(folders.every(existsSync), "a job that is still preparing keeps its folder however long it takes");
    finish();
    await Promise.all([jobs.get(first!.jobId)!.workPromise, jobs.get(backup.jobId)!.workPromise]);
    assert.equal(jobs.get(first!.jobId)?.status, "ready");
    assert.equal(jobs.get(first!.jobId)?.size, "an export".length);
    mock.timers.tick(55 * 60 * 1_000);
    assert.ok(
      jobs.get(first!.jobId) && folders.every(existsSync),
      "a finished file waits almost an hour to be fetched",
    );
    mock.timers.tick(10 * 60 * 1_000);
    assert.equal(jobs.get(first!.jobId), undefined, "a file nobody fetched is given up after an hour");
    for (const folder of folders) await waitUntilGone(folder, "and its folder is removed");

    const failed = await jobs.start(
      content({
        write: async (filePath, folder) => {
          folders.push(folder);
          await writeFile(filePath, "half an exp");
          throw new Error("no space left on device");
        },
      }),
    );
    await jobs.get(failed!.jobId)!.workPromise;
    assert.equal(jobs.get(failed!.jobId)?.status, "failed");
    assert.equal(existsSync(folders.at(-1)!), false, "a failed preparation leaves no file behind");

    held = Promise.resolve();
    const next = await jobs.start(content({ format: "native" }));
    assert.equal(next?.status, "preparing", "a failure frees the next export");

    await jobs.get(next!.jobId)!.workPromise;
    jobs.release(next!.jobId);
    assert.equal(jobs.get(next!.jobId), undefined, "a file is handed over once");
    assert.equal(jobs.handedOver(next!.jobId)?.filename, "export.zip", "and a page that still waits for it hears so");
    mock.timers.tick(65 * 60 * 1_000);
    assert.equal(jobs.handedOver(next!.jobId), undefined, "for an hour");
    assert.ok(existsSync(folders.at(-1)!), "its folder belongs to the reply, which can send a large file for longer");
    await rm(folders.at(-1)!, { recursive: true });
  } finally {
    await jobs.close();
    mock.timers.reset();
  }
  assert.deepEqual(folders.filter(existsSync), [], "closing the server removes every job's folder");
}

// A stop has 8 seconds, and a large file takes longer to write: closing ends without waiting for it (#11731).
{
  const jobs = createDownloadJobs();
  let folder = "";
  const neverWritten: DownloadContent["write"] = async (filePath, inFolder) => {
    folder = inFolder;
    await writeFile(filePath, "half a backup");
    await new Promise(() => {});
  };
  await jobs.start({ ...backupDownload({} as Parameters<typeof backupDownload>[0]), write: neverWritten });
  let limit: NodeJS.Timeout | undefined;
  const closed = await Promise.race([
    jobs.close().then(() => true),
    new Promise<boolean>((done) => (limit = setTimeout(done, 5_000, false))),
  ]);
  clearTimeout(limit);
  assert.ok(closed, "closing does not wait for a file that is still being written");
  assert.equal(existsSync(folder), false, "and removes what was written of it");
}

const { getDB, closeDB, flushDB } = await import("../../../packages/server/src/db/connection.js");

// What an earlier run left goes when the server starts, and only that (#11731).
{
  const serverRequire = createRequire(join(repositoryRoot, "packages/server/package.json"));
  const source = (path: string) =>
    JSON.stringify(pathToFileURL(join(repositoryRoot, "packages/server/src/services/backup", path)).href);
  /** Another Engine on this computer that is writing a backup and a profile export, and the two folders it writes in. */
  const otherEngine = async () => {
    const tsx = pathToFileURL(serverRequire.resolve("tsx/esm")).href;
    const child = spawn(process.execPath, ["--import", tsx, "--input-type=module", "-"], {
      stdio: ["pipe", "pipe", "inherit"],
    });
    const exited = once(child, "exit");
    child.stdin.end(`
      import { writeFile } from "node:fs/promises";
      import { backupDownload, createDownloadJobs } from ${source("backup-downloads.ts")};
      import { profileExportDownload } from ${source("profile-export.ts")};
      const jobs = createDownloadJobs();
      const write = async (filePath, folder) => {
        await writeFile(filePath, "half a file");
        console.log("WRITING " + folder);
        await new Promise(() => {});
      };
      setInterval(() => {}, 1_000);
      for (const content of [backupDownload({}), profileExportDownload({}, "zip")]) {
        await jobs.start({ ...content, write });
      }
    `);
    const folders: string[] = [];
    for await (const line of createInterface({ input: child.stdout })) {
      if (line.startsWith("WRITING ")) folders.push(line.slice("WRITING ".length));
      if (folders.length === 2) break;
    }
    assert.equal(folders.length, 2, "the other Engine writes two files");
    const stop = async () => {
      child.kill("SIGKILL");
      await exited;
    };
    return { folders, stop };
  };
  const startServer = async () => {
    const server = Fastify();
    server.decorate("db", await getDB());
    await server.register(backupRoutes, { prefix: "/api/backup" });
    await server.ready();
    await server.close();
  };
  /** A folder with a file in it, last changed two days ago unless it is `fresh`. */
  const makeFolder = async (path: string, fresh = false) => {
    await mkdir(path);
    await writeFile(join(path, "archive.zip"), "an archive");
    const before = new Date(Date.now() - 2 * 24 * 60 * 60 * 1_000);
    if (!fresh) await utimes(path, before, before);
    return path;
  };
  const outside = await mkdtemp(join(dirname(temporaryRoot), "marinara-backup-outside-"));
  const engines = await Promise.all([otherEngine(), otherEngine()]);
  const jobs = createDownloadJobs();
  const removeNow = fs.rm;
  try {
    const [stopped, running] = engines;
    await stopped!.stop();
    const [left] = stopped!.folders;
    assert.equal(dirname(left!), temporaryRoot);
    await writeFile(join(outside, "keep.txt"), "a person's file");
    // "junction" needs no extra rights on Windows and means nothing elsewhere.
    await symlink(outside, join(left!, "a-link"), "junction");
    const withoutLetters = left!.slice(0, -6);
    const link = `${withoutLetters}aLink1`;
    await symlink(outside, link, "junction");
    const file = `${withoutLetters}aFile1`;
    await writeFile(file, "a file with a folder's name");

    const beforeOwners = await makeFolder(join(temporaryRoot, "marinara-backup-download-Abc123"));
    const kept = [
      link,
      file,
      // From 2.5.4 or before, whose folders don't say whose they are: it may still run.
      await makeFolder(join(temporaryRoot, "marinara-profile-export-Abc123"), true),
      // From another computer or container that uses the same temporary folder.
      await makeFolder(left!.replace(/-[0-9a-f]{8}-\w{6}$/u, "-00000000-Abc123"), true),
      // Not a prepared download's name.
      await makeFolder(left!.replace("backup-download", "backup-downloads")),
      await makeFolder(`${left}-copy`),
      await makeFolder(join(temporaryRoot, `my-${basename(left!)}`)),
      await makeFolder(join(temporaryRoot, "marinara-backup-download-")),
      await makeFolder(join(temporaryRoot, "marinara-profile-tables-Abc123")),
      ...running!.folders,
    ];
    assert.equal(new Set(kept).size, kept.length);
    // This run's own: a file that waits to be fetched, and an upload that is being imported.
    const content = { ...backupDownload(await getDB()), write: (path: string) => writeFile(path, "a backup") };
    const { jobId: readyJobId } = (await jobs.start(content))!;
    await jobs.get(readyJobId)!.workPromise;
    const upload = await createTemporaryArchivePath("marinara-profile-import-", "profile.zip");
    kept.push(jobs.get(readyJobId)!.tempDir, upload.dir);

    await startServer();
    for (const folder of [...stopped!.folders, beforeOwners]) {
      assert.equal(existsSync(folder), false, `${basename(folder)}, from an earlier run, is removed`);
    }
    for (const path of kept) assert.ok(existsSync(path), `${basename(path)} is left alone`);
    assert.equal(readFileSync(join(outside, "keep.txt"), "utf8"), "a person's file", "no link is followed");
    assert.equal(readFileSync(jobs.get(readyJobId)!.archivePath, "utf8"), "a backup", "a file can still be fetched");

    // The second Engine has ended too. One of its folders can't be removed, which does not stop the start.
    await running!.stop();
    const [stuck, other] = running!.folders;
    const warned = mock.method(logger, "warn", () => {});
    Object.assign(fs, {
      rm: async (...args: Parameters<typeof removeNow>) => {
        if (args[0] === stuck) throw Object.assign(new Error("EBUSY: resource busy or locked"), { code: "EBUSY" });
        return removeNow(...args);
      },
    });
    syncBuiltinESMExports();
    await startServer();
    assert.deepEqual([existsSync(stuck!), existsSync(other!)], [true, false], "the others are removed all the same");
    assert.equal(warned.mock.calls.filter(({ arguments: line }) => line.includes(basename(stuck!))).length, 1);
    warned.mock.restore();
    Object.assign(fs, { rm: removeNow });
    syncBuiltinESMExports();
    // Another account's folder has another owner. Windows has no such ids, and gives each account a temporary folder.
    if (process.getuid) {
      const account = process.getuid();
      const someoneElse = mock.method(process, "getuid", () => account + 1);
      await startServer();
      someoneElse.mock.restore();
      assert.ok(existsSync(stuck!), "another account's folder is left alone");
    }
    await startServer();
    assert.equal(existsSync(stuck!), false, "a later start tries again");

    // Containers of the same name can share a mounted temporary folder, and none sees the processes of another.
    const { readlinkSync, statSync } = syncFs;
    const system = process.platform;
    const first = () => "pid:[1]";
    const second = () => "pid:[2]";
    const unreadable = (): string => {
      throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
    };
    const enter = (container: () => string) => {
      Object.assign(syncFs, { readlinkSync: container, statSync: (path: string) => ({ dev: path === "/" ? 1 : 2 }) });
      syncBuiltinESMExports();
    };
    try {
      Object.defineProperty(process, "platform", { value: "linux" });
      for (const [made, started, stays] of [
        [first, second, true],
        [first, unreadable, true],
        [unreadable, second, true],
        [unreadable, unreadable, true],
        [first, first, false],
      ] as const) {
        enter(made);
        const { dir } = await createTemporaryArchivePath("marinara-backup-download-", "archive.zip");
        // The same folder by a process that is not running here.
        const theirs = dir.replace(`-${process.pid}-`, `-${/-(\d+)-/u.exec(left!)![1]}-`);
        await fs.rename(dir, theirs);
        enter(started);
        await removeLeftoverDownloads();
        assert.equal(existsSync(theirs), stays, `a folder of ${made.name} when ${started.name} starts`);
        await rm(theirs, { recursive: true, force: true });
      }
    } finally {
      Object.defineProperty(process, "platform", { value: system });
      Object.assign(syncFs, { readlinkSync, statSync });
      syncBuiltinESMExports();
    }
  } finally {
    Object.assign(fs, { rm: removeNow });
    syncBuiltinESMExports();
    await jobs.close();
    await Promise.all(engines.map(({ stop }) => stop()));
    await rm(outside, { recursive: true, force: true });
    for (const name of readdirSync(temporaryRoot))
      await rm(join(temporaryRoot, name), { recursive: true, force: true });
  }
}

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

  type Status = {
    status: string;
    filename?: string;
    size?: number;
    downloadUrl?: string;
    error?: string;
    code?: string;
    fallbackFormat?: string;
  };
  const finishedStatus = async (startedJobId: string) => {
    let status: Status = { status: "preparing" };
    for (let attempt = 0; attempt < 400 && status.status === "preparing"; attempt += 1) {
      if (attempt > 0) await new Promise((done) => setTimeout(done, 50));
      const response = await app.inject({
        method: "GET",
        url: `/api/backup/download/status/${encodeURIComponent(startedJobId)}`,
      });
      assert.equal(response.statusCode, 200, response.body);
      status = response.json();
    }
    return status;
  };

  const started = await app.inject({ method: "POST", url: "/api/backup/download/start" });
  assert.equal(started.statusCode, 202, started.body);
  const { jobId: startedJobId } = started.json() as { jobId: string };
  const status = await finishedStatus(startedJobId);
  assert.equal(status.status, "ready", JSON.stringify(status));
  assert.ok(status.downloadUrl, "a ready job gives the browser its download link");

  const file = await app.inject({ method: "GET", url: status.downloadUrl });
  assert.equal(file.statusCode, 200, file.body);
  assert.equal(file.headers["content-type"], "application/zip");
  assert.equal(file.rawPayload.subarray(0, 2).toString("latin1"), "PK", "the download is a ZIP archive");
  const again = await app.inject({ method: "GET", url: status.downloadUrl });
  assert.equal(again.statusCode, 404, "a prepared backup downloads only once");
  assert.deepEqual(
    await finishedStatus(startedJobId),
    { status: "handed-over", filename: status.filename },
    "another page that still waits for the backup hears that it was handed over",
  );

  // Export Profile takes the same path. Its three files hold what the one request for the whole file answers with.
  const db = await getDB();
  await createCharactersStorage(db).create({ name: "Ada" } as Parameters<
    ReturnType<typeof createCharactersStorage>["create"]
  >[0]);
  await mkdir(join(getDataDir(), "gallery"), { recursive: true });
  await writeFile(join(getDataDir(), "gallery", "picture.png"), Buffer.alloc(70_000, 7));
  const startExport = (format: string, headers: Record<string, string> = {}) =>
    app.inject({ method: "POST", url: `/api/backup/export-profile/start?format=${format}`, headers });
  const readExport = (format: string) =>
    app.inject({ method: "GET", url: `/api/backup/export-profile?format=${format}` });
  const withoutTime = (json: string) => json.replace(/"exportedAt": ?"[^"]*"/gu, "");
  const contents = (format: string, bytes: Buffer): unknown =>
    format === "native"
      ? withoutTime(bytes.toString("utf8"))
      : new AdmZip(bytes)
          .getEntries()
          .map((entry): [string, string] => [entry.entryName, withoutTime(entry.getData().toString("latin1"))])
          .sort(([a], [b]) => (a < b ? -1 : 1));
  for (const [format, filename, contentType] of [
    ["native", "marinara-profile.json", "application/json; charset=utf-8"],
    ["compatible", "marinara-compatible-export.zip", "application/zip"],
    ["zip", "marinara-profile.zip", "application/zip"],
  ] as const) {
    const folders = new Set(jobFolders("marinara-profile-export-"));
    const exportStarted = await startExport(format);
    assert.equal(exportStarted.statusCode, 202, exportStarted.body);
    const exportStatus = await finishedStatus((exportStarted.json() as { jobId: string }).jobId);
    assert.equal(exportStatus.status, "ready", JSON.stringify(exportStatus));
    assert.equal(exportStatus.filename, filename);
    // Another regression's exports can be among the new folders, so this one's is found by what it holds.
    const written = jobFolders("marinara-profile-export-").flatMap((name) => {
      if (folders.has(name)) return [];
      try {
        return [{ folder: name, bytes: readFileSync(join(tmpdir(), name, filename)) }];
      } catch {
        return [];
      }
    });
    const download = await app.inject({ method: "GET", url: exportStatus.downloadUrl! });
    assert.equal(download.statusCode, 200, download.body);
    assert.equal(download.headers["content-type"], contentType);
    assert.equal(download.headers["content-disposition"], `attachment; filename="${filename}"`);
    assert.equal(download.headers["content-length"], String(exportStatus.size));
    const onDisk = written.find(({ bytes }) => bytes.equals(download.rawPayload));
    assert.ok(onDisk, `the ${format} download is the file the job wrote, byte for byte`);
    assert.equal((await app.inject({ method: "GET", url: exportStatus.downloadUrl! })).statusCode, 404, "once");
    // Over plain HTTP from another device, a browser sends no Sec-Fetch-Mode.
    for (const headers of [{ "sec-fetch-mode": "navigate" }, { accept: "text/html,application/xhtml+xml,*/*;q=0.8" }]) {
      const opened = await app.inject({ method: "GET", url: exportStatus.downloadUrl!, headers });
      assert.deepEqual([opened.statusCode, opened.body], [204, ""], "a page that opens a used link stays as it is");
    }
    assert.deepEqual(
      await finishedStatus((exportStarted.json() as { jobId: string }).jobId),
      { status: "handed-over", filename },
      "another page that still waits for the export hears that it was handed over",
    );
    await waitUntilGone(join(tmpdir(), onDisk.folder), "a sent export leaves no temporary folder");

    const whole = await readExport(format);
    assert.equal(whole.statusCode, 200, whole.body);
    assert.equal(whole.headers["content-disposition"], `attachment; filename="${filename}"`);
    const expected = contents(format, whole.rawPayload);
    assert.deepEqual(contents(format, onDisk.bytes), expected, `the ${format} export holds the same either way`);
    assert.ok(JSON.stringify(expected).includes("Ada"));
  }

  // From another device only the admin secret starts an export or reads its status. The link is enough for the file,
  // but not with another token.
  const access = { BASIC_AUTH_USER: "mari", BASIC_AUTH_PASS: "secret", ADMIN_SECRET: "admin-secret" };
  const environment = Object.fromEntries(Object.keys(access).map((key) => [key, process.env[key]]));
  Object.assign(process.env, access);
  try {
    const visitor = {
      host: "127.0.0.1:7860",
      "x-forwarded-for": "203.0.113.66",
      authorization: `Basic ${Buffer.from("mari:secret").toString("base64")}`,
    };
    const owner = { ...visitor, "x-admin-secret": access.ADMIN_SECRET };
    assert.equal((await startExport("zip", visitor)).statusCode, 403, "an export needs privileged access");
    const remote = await startExport("zip", owner);
    assert.equal(remote.statusCode, 202, remote.body);
    const { jobId: remoteJobId } = remote.json() as { jobId: string };
    const { downloadUrl } = await finishedStatus(remoteJobId);
    const get = (url: string, headers: Record<string, string>) => app.inject({ method: "GET", url, headers });
    assert.equal((await get(`/api/backup/download/status/${remoteJobId}`, visitor)).statusCode, 403);
    assert.equal((await get(`/api/backup/download/file/${remoteJobId}`, visitor)).statusCode, 403, "no token");
    assert.equal(
      (await get(buildPreparedBackupDownloadUrl(remoteJobId, "wrong"), visitor)).statusCode,
      403,
      "a wrong token does not fetch the export",
    );
    assert.equal((await get(downloadUrl!, visitor)).statusCode, 200, "and does not use up the right one");
    assert.notEqual((await get(downloadUrl!, visitor)).statusCode, 200, "a used link fetches nothing");
    assert.equal(
      (await get(`/api/backup/download/status/${remoteJobId}`, visitor)).statusCode,
      403,
      "nor does its status answer without the secret",
    );
  } finally {
    for (const [key, value] of Object.entries(environment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }

  // A profile that is too large for JSON is offered as a ZIP, in the job as in the one request.
  process.env.PROFILE_EXPORT_JSON_LIMIT_BYTES = "1000";
  try {
    const whole = await readExport("native");
    assert.equal(whole.statusCode, 413, whole.body);
    const refused = await finishedStatus(((await startExport("native")).json() as { jobId: string }).jobId);
    const answer = whole.json() as { code: string; message: string; fallbackFormat: string };
    assert.equal(answer.code, "PROFILE_EXPORT_JSON_TOO_LARGE");
    assert.equal(answer.fallbackFormat, "zip");
    assert.deepEqual(
      [refused.status, refused.code, refused.error, refused.fallbackFormat],
      ["failed", answer.code, answer.message, answer.fallbackFormat],
    );
  } finally {
    delete process.env.PROFILE_EXPORT_JSON_LIMIT_BYTES;
  }

  // A caller that leaves while its whole export is written: nothing sends that file, so its folder goes at once.
  {
    const folders = new Set(readdirSync(tmpdir()));
    let reached = () => {};
    let go = () => {};
    const writing = new Promise<void>((done) => (reached = done));
    const held = new Promise<void>((done) => (go = done));
    app.db = Object.create(db, {
      _fileStore: {
        value: {
          scanLazyTablesByChat: async (
            ...args: Parameters<NonNullable<typeof db._fileStore>["scanLazyTablesByChat"]>
          ) => {
            reached();
            await held;
            return db._fileStore!.scanLazyTablesByChat(...args);
          },
        },
      },
    });
    try {
      const origin = await app.listen({ port: 0, host: "127.0.0.1" });
      const leaving = new AbortController();
      const left = fetch(`${origin}/api/backup/export-profile?format=zip`, { signal: leaving.signal });
      await writing;
      const [folder, ...others] = readdirSync(tmpdir()).filter((name) => !folders.has(name));
      assert.ok(folder?.startsWith("marinara-profile-export-"), folder);
      assert.deepEqual(others, [], "all its temporary files are in that folder, which the next start would remove");
      leaving.abort();
      await assert.rejects(left);
      await new Promise((done) => setTimeout(done, 100));
      go();
      await waitUntilGone(join(tmpdir(), folder), "an export whose caller left is removed once it is written");
    } finally {
      go();
      app.db = db;
    }
  }

  // A profile with more files than a profile ZIP can list is told of the backup, whose list may be longer. The real
  // limit takes about 80,000 files, so the first read of the archive throws the writer's error here.
  app.db = Object.create(db, {
    _fileStore: {
      value: {
        scanLazyTablesByChat: async () => {
          throw new ProfileArchiveTooLargeError("Profile archive central directory is too large");
        },
      },
    },
  });
  try {
    const whole = await readExport("zip");
    assert.equal(whole.statusCode, 413, whole.body);
    const refused = await finishedStatus(((await startExport("zip")).json() as { jobId: string }).jobId);
    assert.deepEqual([refused.status, refused.code], ["failed", "PROFILE_EXPORT_TOO_LARGE"]);
    assert.match(refused.error!, /too many files.*Download Backup/u);
    assert.equal((whole.json() as { message: string }).message, refused.error);
  } finally {
    app.db = db;
  }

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
  "closing the server removes the temporary folder of a job that is being prepared",
);

console.log("Backup download handoff regression passed.");
