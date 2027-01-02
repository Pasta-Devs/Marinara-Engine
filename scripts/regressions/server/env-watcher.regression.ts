// #4707: the .env hot-reload watcher must not stat-poll every 2s — it now
// uses an event-driven directory watch (30s stat-poll only as a fallback) and
// honors MARINARA_ENV_WATCH=0. These regressions drive the REAL watcher
// against a temp env file and pin:
//   - event-driven latency (a change lands in well under the old 2s poll,
//     proving the fs.watch path is active rather than the fallback),
//   - atomic-replace survival (rename-over-the-file, which detaches naive
//     file-level watchers — the reason the watch targets the parent dir),
//   - the disappeared-file cleanup path,
//   - stop() actually stopping,
//   - the MARINARA_ENV_WATCH opt-out with reloadNow() still working.
// A reload also leaves the running server's folders alone (#11270). The store opens its folder once, so until a restart
// everything else must keep answering with that folder: Professor Mari's journal and queued messages, the profile
// backup, the roots pictures are served from. Each case runs in a server process of its own, whose .env gives the
// folders at its start.
// regression-layout: source-path the server processes import these modules; no source is read as text.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { runNamedCases } from "../fixtures/named-cases.js";

const PROBE_KEY = "MARINARA_ENV_WATCHER_REGRESSION_PROBE";
const tempDir = mkdtempSync(join(tmpdir(), "marinara-env-watcher-"));
const envPath = join(tempDir, ".env");
const originalEnvFile = process.env.MARINARA_ENV_FILE;
const originalEnvWatch = process.env.MARINARA_ENV_WATCH;
process.env.MARINARA_ENV_FILE = envPath;
delete process.env.MARINARA_ENV_WATCH;
delete process.env[PROBE_KEY];

function restoreEnv(key: string, original: string | undefined) {
  if (original === undefined) delete process.env[key];
  else process.env[key] = original;
}

const { ENV_WATCH_DEBOUNCE_MS, ENV_WATCH_FALLBACK_POLL_MS, isEnvWatchDisabled, resolveEnvWatchMode, runEnvReload } =
  await import("../../../packages/server/src/config/env-watcher.js");
const { startEnvWatcher } = await import("../../../packages/server/src/platform/env-file-watcher.js");
const { logger } = await import("../../../packages/server/src/lib/logger.js");

// Importing env-watcher pulls in runtime-config, whose import-time load
// AUTO-CREATES the env file (ensureEnvFileExists writes a header). Remove it
// so the missing-file branch below genuinely runs — without this, the
// "created .env" case would silently degrade into an in-place overwrite.
if (existsSync(envPath)) unlinkSync(envPath);

const serverRequire = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const tsx = pathToFileURL(serverRequire.resolve("tsx/esm")).href;
const server = (path: string) => JSON.stringify(new URL(`../../../packages/server/src/${path}`, import.meta.url).href);

/**
 * What a server process with an open store does and answers, once at its start and once after each edit of its .env
 * (null deletes the file). `saved` is the store's folder on the disk that holds the record written after that edit.
 */
const SERVER_WITH_OPEN_STORE = `
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const { runEnvReload } = await import(${server("config/env-watcher.ts")});
const { getDataDir, getFileStorageDir } = await import(${server("config/runtime-config.ts")});
const { closeDB, flushDB, getDB } = await import(${server("db/connection.ts")});
const { createAppSettingsStorage } = await import(${server("services/storage/app-settings.storage.ts")});
const { mariDbJournalDir } = await import(${server("platform/mari-journal-files.ts")});
const { getMariPendingDir } = await import(${server("platform/mari-pending-files.ts")});
const { resolveBackupDir } = await import(${server("platform/backup/profile-archive.ts")});
const { envFile, stores, edits } = JSON.parse(process.env.FOLDER_CASE);
const settings = createAppSettingsStorage(await getDB());
const holds = (folder, text) => {
  try {
    return readdirSync(folder, { recursive: true, withFileTypes: true }).some(
      (entry) => entry.isFile() && readFileSync(join(entry.parentPath, entry.name), "utf8").includes(text),
    );
  } catch {
    return false;
  }
};
const answers = [];
const answer = async () => {
  const record = "folder-probe-" + process.pid + "-" + answers.length + "-";
  await settings.set(record, "saved");
  await flushDB();
  answers.push({
    saved: stores.filter((store) => holds(join(store, "tables"), record)),
    data: getDataDir(),
    store: getFileStorageDir(),
    journal: mariDbJournalDir(),
    queued: getMariPendingDir(),
    backup: resolveBackupDir(getDataDir(), "storage"),
    probe: process.env.${PROBE_KEY} ?? null,
  });
};
await answer();
for (const text of edits) {
  if (text === null) rmSync(envFile);
  else writeFileSync(envFile, text, "utf8");
  runEnvReload();
  await answer();
}
await closeDB();
console.log("ANSWERS " + JSON.stringify(answers));
process.exit(0);
`;

type Answer = { probe: string | null } & Record<"data" | "store" | "journal" | "queued" | "backup", string> & {
    saved: string[];
  };

/** Runs `script` in a server process of its own that starts with the settings in `envFile`, and returns its answers. */
function inServer<T>(script: string, envFile: string, folderCase: object = {}): T {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    MARINARA_ENV_FILE: envFile,
    FOLDER_CASE: JSON.stringify(folderCase),
  };
  for (const key of ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "MARINARA_PACKAGED_APP", PROBE_KEY]) {
    delete env[key];
  }
  const child = spawnSync(process.execPath, ["--import", tsx, "--input-type=module", "-"], {
    env,
    input: script,
    encoding: "utf8",
    timeout: 60_000,
  });
  const line = child.stdout.split("\n").find((entry) => entry.startsWith("ANSWERS "));
  assert.ok(line, `The server process gave no answers (exit ${child.status}):\n${child.stdout}\n${child.stderr}`);
  return JSON.parse(line.slice("ANSWERS ".length)) as T;
}

/** Opens the store that `envFile` names, applies the edits to the file and returns the answers. */
const runServer = (envFile: string, stores: string[], edits: Array<string | null>) =>
  inServer<Answer[]>(SERVER_WITH_OPEN_STORE, envFile, { envFile, stores, edits });

/** The folders a server that starts now on `envFile` would open. */
const foldersAtStart = (envFile: string) =>
  inServer<[string, string]>(
    `const { getDataDir, getFileStorageDir } = await import(${server("config/runtime-config.ts")});
console.log("ANSWERS " + JSON.stringify([getDataDir(), getFileStorageDir()]));
process.exit(0);`,
    envFile,
  );

/** Every folder a server answers with when `store` is open and `data` is its data folder. */
const foldersIn = (data: string, store: string, probe: string | null = null): Answer => ({
  saved: [store],
  data,
  store,
  journal: join(store, "journal"),
  queued: join(store, "mari-pending"),
  backup: store,
  probe,
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(predicate: () => boolean, timeoutMs: number): Promise<number> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (predicate()) return Date.now() - startedAt;
    await sleep(50);
  }
  return -1;
}

try {
  // ── Opt-out parsing ──
  assert.equal(isEnvWatchDisabled(undefined), false, "unset keeps the watcher on");
  assert.equal(isEnvWatchDisabled("1"), false, "1 keeps the watcher on");
  assert.equal(isEnvWatchDisabled("yes"), false, "unrecognized values keep the watcher on");
  assert.equal(isEnvWatchDisabled("0"), true, "0 disables");
  assert.equal(isEnvWatchDisabled("false"), true, "false disables");
  assert.equal(isEnvWatchDisabled(" OFF "), true, "off disables (trimmed, case-insensitive)");
  assert.equal(isEnvWatchDisabled("no"), true, "no disables");
  assert.equal(resolveEnvWatchMode(undefined), "watch", "default mode is event-driven watching");
  assert.equal(resolveEnvWatchMode("1"), "watch", "explicit on is event-driven watching");
  assert.equal(resolveEnvWatchMode(" POLL "), "poll", "poll forces the stat-poll path (trimmed, case-insensitive)");
  assert.equal(resolveEnvWatchMode("0"), "off", "0 resolves to off");

  // ── #4707 contract: the fallback poll is human-timescale, not 2s ──
  assert.ok(
    ENV_WATCH_FALLBACK_POLL_MS >= 30_000,
    "the stat-poll fallback must not reintroduce a high-frequency idle timer",
  );

  // ── Live cycle on the real watcher (env file does not exist yet) ──
  const watcher = startEnvWatcher();
  try {
    await sleep(ENV_WATCH_DEBOUNCE_MS);

    assert.equal(existsSync(envPath), false, "precondition: the env file must NOT exist before the creation test");
    writeFileSync(envPath, `${PROBE_KEY}=alpha\n`);
    const createLatency = await waitFor(() => process.env[PROBE_KEY] === "alpha", 10_000);
    assert.notEqual(createLatency, -1, "a created .env is picked up");
    // Event-driven means debounce + slack. The ceiling scales with the
    // debounce constant, carries CI headroom, and sits far below both the
    // waitFor budget above and the 30s fallback poll — so it can actually
    // fire, and a pass still proves events (not polling) drove the pickup.
    const eventLatencyCeilingMs = Math.max(2_000, ENV_WATCH_DEBOUNCE_MS * 20);
    assert.ok(
      createLatency < eventLatencyCeilingMs,
      `pickup latency ${createLatency}ms is not event-driven (ceiling ${eventLatencyCeilingMs}ms; fallback is ${ENV_WATCH_FALLBACK_POLL_MS}ms)`,
    );

    writeFileSync(envPath, `${PROBE_KEY}=beta\n`);
    assert.notEqual(
      await waitFor(() => process.env[PROBE_KEY] === "beta", 10_000),
      -1,
      "an in-place edit is picked up",
    );

    // Atomic replace: editors write a new inode and rename it over the file.
    // A file-level watcher detaches here; the directory watch must survive.
    const stagedPath = join(tempDir, ".env.tmp-swap");
    writeFileSync(stagedPath, `${PROBE_KEY}=gamma\n`);
    renameSync(stagedPath, envPath);
    assert.notEqual(
      await waitFor(() => process.env[PROBE_KEY] === "gamma", 10_000),
      -1,
      "an atomic replace (rename over the env file) is picked up",
    );

    unlinkSync(envPath);
    assert.notEqual(
      await waitFor(() => process.env[PROBE_KEY] === undefined, 10_000),
      -1,
      "deleting the .env clears the keys it had loaded",
    );

    watcher.stop();
    writeFileSync(envPath, `${PROBE_KEY}=after-stop\n`);
    await sleep(ENV_WATCH_DEBOUNCE_MS * 4);
    assert.equal(process.env[PROBE_KEY], undefined, "a stopped watcher no longer applies changes");
    unlinkSync(envPath);
  } finally {
    watcher.stop();
  }

  // ── Disabled mode: no watching, but manual reload still works ──
  process.env.MARINARA_ENV_WATCH = "0";
  const disabled = startEnvWatcher();
  try {
    writeFileSync(envPath, `${PROBE_KEY}=epsilon\n`);
    await sleep(ENV_WATCH_DEBOUNCE_MS * 4);
    assert.equal(process.env[PROBE_KEY], undefined, "a disabled watcher applies nothing on its own");
    const diff = disabled.reloadNow();
    assert.ok(diff && diff.added.includes(PROBE_KEY), "manual reloadNow still reads the file while disabled");
    assert.equal(process.env[PROBE_KEY], "epsilon", "manual reload applied the value");
  } finally {
    disabled.stop();
    restoreEnv("MARINARA_ENV_WATCH", originalEnvWatch);
  }

  // ── A reload leaves the folders a running server uses alone (#11270) ──
  const caseFolder = (name: string) => {
    const root = join(tempDir, name);
    mkdirSync(root, { recursive: true });
    return { envFile: join(root, ".env"), data: join(root, "data"), at: (folder: string) => join(root, folder) };
  };
  await runNamedCases([
    {
      name: "a changed folder line is logged once, and not when it is what the server started with again",
      run: () => {
        const warned: string[] = [];
        const warn = logger.warn;
        logger.warn = ((...parts: unknown[]) => void warned.push(parts.join(" "))) as typeof logger.warn;
        const warningsFor = (text: string) => {
          writeFileSync(envPath, text, "utf8");
          warned.length = 0;
          runEnvReload();
          return warned.filter((line) => line.includes("FILE_STORAGE_DIR")).length;
        };
        try {
          // This process started without an .env.
          assert.equal(warningsFor(`FILE_STORAGE_DIR=${join(tempDir, "one")}\n`), 1, "an added line");
          assert.equal(warningsFor(`FILE_STORAGE_DIR=${join(tempDir, "one")}\n${PROBE_KEY}=1\n`), 0, "another setting");
          assert.equal(warningsFor(`FILE_STORAGE_DIR=${join(tempDir, "two")}\n`), 1, "a changed line");
          assert.equal(warningsFor(""), 0, "no line, as at the start");
        } finally {
          logger.warn = warn;
        }
      },
    },
    {
      name: "a changed, removed or deleted FILE_STORAGE_DIR line moves nothing until a restart",
      run: () => {
        const { envFile, data, at } = caseFolder("file-storage-dir");
        const [first, second] = [at("first-store"), at("second-store")];
        const changed = `DATA_DIR=${data}\nFILE_STORAGE_DIR=${second}\n${PROBE_KEY}=1\n`;
        writeFileSync(envFile, `DATA_DIR=${data}\nFILE_STORAGE_DIR=${first}\n`, "utf8");
        const answers = runServer(envFile, [first, second], [changed, `DATA_DIR=${data}\n`, null, changed]);
        assert.deepEqual(answers, [
          foldersIn(data, first),
          foldersIn(data, first, "1"),
          foldersIn(data, first),
          foldersIn(data, first),
          foldersIn(data, first, "1"),
        ]);
        assert.deepEqual(foldersAtStart(envFile), [data, second], "a restart applies the changed line");
      },
    },
    {
      name: "a changed DATA_DIR line moves neither the data nor the store inside it until a restart",
      run: () => {
        const { envFile, at } = caseFolder("data-dir");
        const [first, second] = [at("first-data"), at("second-data")];
        const stores = [join(first, "storage"), join(second, "storage")];
        writeFileSync(envFile, `DATA_DIR=${first}\n`, "utf8");
        const answers = runServer(envFile, stores, [null, `DATA_DIR=${second}\n${PROBE_KEY}=1\n`]);
        assert.deepEqual(answers, [
          foldersIn(first, stores[0]!),
          foldersIn(first, stores[0]!),
          foldersIn(first, stores[0]!, "1"),
        ]);
        assert.deepEqual(foldersAtStart(envFile), [second, stores[1]], "a restart applies the changed line");
      },
    },
    {
      name: "the older name MARINARA_FILE_STORAGE_DIR follows the same rule, also when the current name is added",
      run: () => {
        const { envFile, data, at } = caseFolder("older-name");
        const [first, second] = [at("first-store"), at("second-store")];
        writeFileSync(envFile, `DATA_DIR=${data}\nMARINARA_FILE_STORAGE_DIR=${first}\n`, "utf8");
        const answers = runServer(
          envFile,
          [first, second],
          [
            `DATA_DIR=${data}\nMARINARA_FILE_STORAGE_DIR=${second}\n`,
            `DATA_DIR=${data}\nMARINARA_FILE_STORAGE_DIR=${first}\nFILE_STORAGE_DIR=${second}\n`,
          ],
        );
        assert.deepEqual(answers, [foldersIn(data, first), foldersIn(data, first), foldersIn(data, first)]);
      },
    },
  ]);

  console.info("Env watcher regressions passed.");
} finally {
  delete process.env[PROBE_KEY];
  restoreEnv("MARINARA_ENV_FILE", originalEnvFile);
  restoreEnv("MARINARA_ENV_WATCH", originalEnvWatch);
  rmSync(tempDir, { recursive: true, force: true });
}
