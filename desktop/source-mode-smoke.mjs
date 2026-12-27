// @ts-check
// Smoke test of source mode in a packaged app (README, "Source mode"): the app downloads the source of the commit it was
// made from, checks it, installs its libraries, builds it and runs the Engine from it.
//
// Usage: node source-mode-smoke.mjs <packaged executable> [--archive-here]
//
// It takes about ten minutes, most of them for the libraries and the build, and some 4 GB on the disk. The source comes
// from GitHub and the libraries from npm, as for a person. --archive-here serves the archive from this checkout instead,
// for a commit that GitHub does not have. It has to be the checkout that the app was packaged from.
//
// Every start loads a stub through the inspector (smoke-app.mjs). It keeps the windows off the screen, records what the
// dialogs say, which modules of the app load, which file each server starts from and what the app starts beside it. That
// a server runs from the copy is also shown by what it answers: a file that the test changes in the copy alone.
//
// Nobody sits at the computer to answer the app's question about source mode, so the stub stands in for Electron's
// message box: it keeps the question open until the test presses one of its buttons (smoke.press). The app itself has no
// way in for that. Only a program that starts the app under a debugger can put a stub into it, and such a program needs
// no question. The presses in Settings are the requests its section makes, sent from the page in the app's window.
//
// The cases:
// - an archive with one changed byte in a script that the install would run: nothing is started or kept, the built-in
//   Engine runs, and the person is told;
// - Cancel in the middle of the download leaves nothing;
// - a request without the window's secret is refused and shows nothing. Declined, source mode stays off and nothing is
//   requested. A second request while the question is open is answered "busy". Professor Mari's reason stands above the
//   app's own sentences, and after a Decline her next request shows no question;
// - turned on with Accept, the Engine runs from the copy, in-app restarts included, and the app's own folder is unchanged. The
//   install and the build got nothing of the person's environment. Every native module for this system loads on the
//   program that runs the copy. The step's summary has the sizes, the times and the memory;
// - a change in the copy is in the page after a rebuild, and the built-in Engine runs meanwhile. Cancelled before the build
//   began, the rebuild leaves the Engine on the copy as it was;
// - a copy with a higher, a lower or an unreadable storage format is not built and not turned on, and the Engine that runs
//   goes on;
// - a rebuild whose copy then stops twice says that the built-in Engine runs, and why;
// - turned off, the built-in Engine answers, and the copy stays, also when the setting cannot be saved. Turned on again,
//   the copy runs with no request;
// - a copy that stops early twice, one that does not build and one of another version: the built-in Engine runs, the
//   person is told once, and the change in the copy is still there;
// - after all its installs and builds the copy has no change but the test's own. Made the copy of an earlier version, in
//   which three lines were others, it is brought to this one: the built-in Engine runs at once, then the new copy with her
//   changes to a server file and to the page, and the earlier one is gone;
// - a change that does not fit: nothing is in place, the person is told which file it is, and source mode is off;
// - with source mode off, a start loads none of its code.
import assert from "node:assert/strict";
import { execFile, execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import {
  appendFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statfsSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import { t } from "./language.mjs";
import { freePort, launchApp, NO_UPDATES, ownFolders, quitApp } from "./smoke-app.mjs";
import { changesIn } from "./source-changes.mjs";
import { sha256 } from "./source-copy.mjs";
import { renameTrying } from "./take-over.mjs";

const packaged = resolve(process.argv[2] ?? "");
assert.ok(existsSync(packaged), `${packaged} is missing: run node package.mjs first`);
const archiveHere = process.argv.includes("--archive-here");
const checkout = join(import.meta.dirname, "..");
const { version } = JSON.parse(readFileSync(join(checkout, "package.json"), "utf8"));
const scratch = realpathSync(mkdtempSync(join(tmpdir(), "marinara-source-")));
const began = performance.now();
const say = (/** @type {string} */ line) =>
  console.log(`[source] ${((performance.now() - began) / 1000).toFixed(0).padStart(4)} s  ${line}`);

/** Every file below a folder, with its size and time. @param {string} folder @returns {string[]} */
const filesIn = (folder) =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return filesIn(path);
    const { size, mtimeMs } = lstatSync(path);
    return [`${path} ${size} ${mtimeMs}`];
  });
const appFolder = process.platform === "darwin" ? resolve(dirname(packaged), "../..") : dirname(packaged);
const appBefore = filesIn(appFolder);

// ── The stand-in for GitHub ──
const git = ["-c", "core.autocrlf=false", "-c", "core.eol=lf", "archive", "--format=tar", "--prefix=top/", "HEAD"];
const archive = execFileSync("git", git, { cwd: checkout, maxBuffer: 1024 ** 3 });
const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: checkout, encoding: "utf8" }).trim();
/** @type {(response: import("node:http").ServerResponse) => void} */
let answer = (response) => void response.writeHead(500).end();
/** @type {string[]} */
const asked = [];
const feed = createServer((request, response) => {
  asked.push(String(request.url));
  answer(response);
});
feed.listen(0, "127.0.0.1");
await once(feed, "listening");
const feedAddress = `http://127.0.0.1:${/** @type {import("node:net").AddressInfo} */ (feed.address()).port}`;

// ── The app ──
const profile = join(scratch, "profile");
const data = join(profile, "data");
const home = join(profile, "source");
const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
const ownHome = ownFolders(scratch);
mkdirSync(data, { recursive: true });
// A setting of the person's in the app's .env and one in its environment: neither may reach the install or the build.
writeFileSync(join(data, ".env"), `PORT=${port}\nMISTRAL_API_KEY=canary-in-the-env-file\n`);
const PERSONS = { SMOKE_CANARY_KEY: "canary-in-the-environment", npm_config_registry: "http://127.0.0.1:9/canary" };

const stub = join(scratch, "source-stub.cjs");
writeFileSync(
  stub,
  `const { app, BrowserWindow, dialog, shell } = require("electron");
const childProcess = require("node:child_process");
const smoke = (globalThis.smoke = { shown: [], questions: [], press: null, answers: [], servers: [], started: [], modules: [], progress: [], cancelAt: 0, cancelAtStop: false });
require("node:module").registerHooks({
  load(url, context, next) { smoke.modules.push(url.split("/").pop()); return next(url, context); },
});
const pageAsks = (press) =>
  fetch("/api/source-mode" + (press ? "/" + press : ""), press ? { method: "POST", headers: { "x-marinara-csrf": "1" } } : {})
    .then((response) => response.json());
smoke.settingsAsks = (origin, press) => {
  const window = BrowserWindow.getAllWindows().find(({ webContents }) => webContents.getURL().startsWith(origin));
  return window.webContents.executeJavaScript("(" + pageAsks + ")(" + JSON.stringify(press) + ")");
};
app.focus = () => {};
BrowserWindow.prototype.show = function () {};
BrowserWindow.prototype.isVisible = () => false;
dialog.showMessageBox = async (...args) => {
  const { message, detail, buttons, defaultId } = args.at(-1);
  if (buttons?.includes("Accept")) {
    smoke.questions.push({ message, detail, buttons, defaultId });
    const pressed = await new Promise((press) => (smoke.press = press));
    smoke.press = null;
    return { response: buttons.indexOf(pressed), checkboxChecked: false };
  }
  // The first run's question, which is not what this test is about.
  const fresh = buttons.indexOf("Start fresh");
  if (fresh < 0) smoke.shown.push({ message, detail });
  return { response: Math.max(fresh, 0), checkboxChecked: false };
};
dialog.showErrorBox = (message, detail) => smoke.shown.push({ message, detail });
shell.openExternal = async () => {};
app.on("browser-window-created", (_event, window) => {
  const contents = window.webContents;
  const send = contents.executeJavaScript.bind(contents);
  contents.executeJavaScript = (code, ...rest) => {
    const [, line, done] = /^window\\.show\\?\\.\\("(.*)", ([\\d.e-]+)\\)$/.exec(code) ?? [];
    if (line) smoke.progress.push(line);
    if (line && smoke.cancelAt && Number(done) >= smoke.cancelAt) {
      smoke.cancelAt = 0;
      void send("document.getElementById('cancel').click()");
    }
    return send(code, ...rest);
  };
});
const { fork, spawn } = childProcess;
childProcess.fork = (entry, args, options) => {
  const child = fork(entry, args, options);
  smoke.servers.push({ entry, program: options.execPath, copy: options.env.MARINARA_SOURCE_COPY ?? null, idle: options.env.MARINARA_IDLE_SOURCE_COPY ?? null, pid: child.pid });
  smoke.server = child;
  child.on("message", (message) => {
    if (message?.type === "marinara:ready") smoke.servers.find(({ pid }) => pid === child.pid).ready = true;
  });
  const send = child.send.bind(child);
  child.send = (message, ...rest) => {
    if (message?.type === "marinara:answer") smoke.answers.push(message);
    if (smoke.cancelAtStop && message?.type === "marinara:stop") {
      smoke.cancelAtStop = false;
      for (const { webContents } of BrowserWindow.getAllWindows())
        webContents.executeJavaScript("document.getElementById('cancel')?.click()").catch(() => {});
    }
    return send(message, ...rest);
  };
  return child;
};
childProcess.spawn = (file, args, options) => {
  const child = spawn(file, args, options);
  smoke.started.push({ file, args, env: options?.env ?? null, pid: child.pid });
  return child;
};
require("node:module").syncBuiltinESMExports();
`,
);

const {
  PORT: _port,
  HOST: _host,
  DATA_DIR: _dataDir,
  MARINARA_ENV_FILE: _envFile,
  FILE_STORAGE_DIR: _storageDir,
  MARINARA_FILE_STORAGE_DIR: _storageDirAlias,
  ELECTRON_RUN_AS_NODE: _asNode,
  MARINARA_DESKTOP_SOURCE_FEED: _feed,
  ...inherited
} = process.env;
let app = /** @type {Awaited<ReturnType<typeof launchApp>> | null} */ (null);

/**
 * Starts the app and waits until a server is ready.
 * @param {string[]} args @param {boolean} [standIn] The source comes from this test instead of GitHub.
 */
async function start(args, standIn = true) {
  app = await launchApp(packaged, [...args, `--user-data-dir=${profile}`], {
    ...{ cwd: scratch, stub },
    env: {
      ...inherited,
      ...{ HOST: "127.0.0.1", MARINARA_NOTICES_ENABLED: "false", MODEL_CATALOG_REFRESH: "false" },
      CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI: "false",
      ...NO_UPDATES,
      ...ownHome.env,
      ...PERSONS,
      ...(standIn ? { MARINARA_DESKTOP_SOURCE_FEED: feedAddress } : {}),
      // The earlier copy goes a second after the start, not a minute.
      MARINARA_DESKTOP_SOURCE_EARLY_MS: "1000",
    },
  });
}
/** Runs an expression in the app. @param {string} expression @returns {Promise<any>} */
const act = (expression) => /** @type {NonNullable<typeof app>} */ (app).evaluate(expression);
const main = `require(require("node:path").join(require("electron").app.getAppPath(), "main.mjs"))`;
/** Calls one of the functions main.mjs exports for source mode. @param {string} name @returns {Promise<any>} */
const call = (name) => /** @type {NonNullable<typeof app>} */ (app).evaluate(`${main}.${name}()`, true);
/** @param {() => unknown | Promise<unknown>} check @param {string} what */
async function until(check, what, milliseconds = 120_000) {
  for (const end = performance.now() + milliseconds; performance.now() < end; await sleep(100)) {
    if (await check()) return;
    if (app && app.child.exitCode !== null) break;
  }
  assert.fail(`${what}, but it did not`);
}
/** @typedef {{ entry: string, program: string, copy: string | null, idle: string | null, pid: number, ready?: boolean }} Server */
/** The servers this start of the app has started. @returns {Promise<Server[]>} */
const servers = async () => JSON.parse(await act("JSON.stringify(smoke.servers)"));
const readyServer = async () => {
  const last = (await servers()).at(-1);
  return last?.ready ? last : null;
};
/** @returns {Promise<{ message: string, detail: string }[]>} */
const shown = async () => JSON.parse(await act("JSON.stringify(smoke.shown.splice(0))"));
/**
 * What Settings does with source mode: a request from the page in the app's window, which gets the window's secret there.
 * @param {string} [press] on, off or rebuild; nothing reads the state. @returns {Promise<any>}
 */
const settingsAsks = (press) =>
  /** @type {NonNullable<typeof app>} */ (app).evaluate(
    `smoke.settingsAsks("${origin}", ${JSON.stringify(press ?? null)})`,
    true,
  );
/** Professor Mari's request, as her server sends it. @param {string} id @param {string} reason */
const mariAsks = (id, reason) =>
  act(
    `void smoke.server.emit("message", ${JSON.stringify({ type: "marinara:request", id, name: "source-mode:ask", values: { reason } })})`,
  );
/** @param {string} id @returns {Promise<any>} */
const answerTo = async (id) => {
  const found = async () =>
    JSON.parse(await act("JSON.stringify(smoke.answers)")).find((/** @type {any} */ a) => a.id === id);
  await until(found, "the app answers");
  return (await found()).value;
};
/** Waits for the app's question. @returns {Promise<{ message: string, detail: string, buttons: string[], defaultId: number }>} */
async function question() {
  await until(() => act("smoke.press !== null"), "the app asks");
  return JSON.parse(await act("JSON.stringify(smoke.questions.at(-1))"));
}
const questionsAsked = () => act("smoke.questions.length");
/** @param {"Accept" | "Decline"} button */
const press = (button) => act(`void smoke.press("${button}")`);
/** Waits for the message about source mode and returns its text. @param {string} title */
async function told(title) {
  /** @type {{ message: string, detail: string }[]} */
  let messages = [];
  await until(async () => (messages = await shown()).length > 0, "the person is told");
  assert.deepEqual(
    messages.map(({ message }) => message),
    [title],
  );
  say(`Told: "${title}" "${messages[0].detail.replaceAll(scratch, "<folder>")}"`);
  return messages[0].detail;
}
/** What a start says of source mode in the log. */
const logged = () => (app?.output().match(/^ {2}\[source mode\] (?!\|).*$/gmu) ?? []).map((line) => line.slice(16));
/** The modules of source mode that this start has loaded. @returns {Promise<string[]>} */
const sourceModules = async () =>
  JSON.parse(await act("JSON.stringify(smoke.modules.filter((name) => name.startsWith('source-')))"));
/** Which addresses this start has asked for. */
const requested = () => logged().filter((line) => line.startsWith("Asking for "));
/** The app writes the file at the first change of a setting. */
const settings = () => {
  const file = join(profile, "desktop-settings.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
};
const quit = async () => {
  if (app) await quitApp(app);
  app = null;
};
/** @param {string} path @param {unknown} [body] @returns {Promise<any>} */
async function api(path, body) {
  const response = await fetch(`${origin}/api${path}`, {
    ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
    headers: { "content-type": "application/json", "x-marinara-csrf": "1", connection: "close" },
  });
  assert.ok(response.ok, `${path} answered ${response.status}`);
  return response.json();
}
/** Whether the running server is the built-in one: by the file it started from, and by what it answers. */
async function isBuiltIn() {
  await until(readyServer, "a server is ready");
  const { entry, copy } = /** @type {Server} */ (await readyServer());
  assert.equal(copy, null);
  assert.ok(entry.startsWith(appFolder), `${entry} is in the app`);
  assert.ok(!(await page("/manifest.json")).includes("from the copy"), "it answers with the app's own files");
  await chatIsThere();
}
const page = async (/** @type {string} */ path) =>
  (await fetch(`${origin}${path}`, { headers: { connection: "close" } })).text();
let chat = "";
/** The chat made at the first start is there with every Engine: they use one data folder. */
const chatIsThere = async () => assert.equal((await api(`/chats/${chat}`)).name, "Kept by both Engines");
const mib = (/** @type {number} */ bytes) => `${(bytes / 1024 / 1024).toFixed(0)} MiB`;
const free = () => {
  const disk = statfsSync(profile);
  return Number(disk.bavail) * Number(disk.bsize);
};

/** The memory of a process and all it started, in bytes. @param {number} root */
async function memoryOf(root) {
  const [file, args] =
    process.platform === "win32"
      ? [
          "powershell.exe",
          [
            ...["-NoProfile", "-NonInteractive", "-Command"],
            "Get-CimInstance Win32_Process | ForEach-Object { '' + $_.ProcessId + ' ' + $_.ParentProcessId + ' ' + ($_.WorkingSetSize / 1024) }",
          ],
        ]
      : ["ps", ["-axo", "pid=,ppid=,rss="]];
  const { stdout } = await promisify(execFile)(file, args, { maxBuffer: 16 * 1024 * 1024 });
  const rows = stdout.split("\n").map((line) => line.trim().split(/\s+/u).map(Number));
  const tree = new Set([root]);
  for (let size = 0; size !== tree.size;) {
    size = tree.size;
    for (const [pid, parent] of rows) if (tree.has(parent)) tree.add(pid);
  }
  return rows.reduce((sum, [pid, , kib]) => sum + (tree.has(pid) ? kib * 1024 : 0), 0);
}
const NOT_ON = "Source mode was not turned on";
const BUILT_IN = "Marinara Engine runs its built-in version";

try {
  // ── A changed file ──
  const target = "top/scripts/ensure-native-deps.mjs";
  const changedArchive = Buffer.from(archive);
  const at = changedArchive.indexOf(Buffer.concat([Buffer.from(target), Buffer.alloc(1)]));
  assert.ok(at > 0 && at % 512 === 0, `${target} is in the archive`);
  changedArchive[at + 600] ^= 1;
  const changedZip = gzipSync(changedArchive, { level: 1 });
  answer = (response) => void response.writeHead(200).end(changedZip);
  await start(["--source-mode=on"]);
  await until(readyServer, "a server is ready");
  const refusal = await told(NOT_ON);
  assert.match(refusal, /does not match the files that this app was made from.*ran nothing from it/u);
  chat = (await api("/chats", { name: "Kept by both Engines", mode: "conversation", characterIds: [] })).id;
  await isBuiltIn();
  assert.deepEqual(asked.splice(0), [`/${commit}`], "one request, for the app's own commit");
  assert.ok(
    logged().some((line) => line.includes("scripts/ensure-native-deps.mjs has another hash")),
    "the log names the file",
  );
  assert.deepEqual(readdirSync(home), [], "nothing of the download is kept");
  assert.equal((await servers()).length, 1, "the server went on running");
  const programs = JSON.parse(await act("JSON.stringify(smoke.started)"));
  assert.deepEqual(programs, [], "the app started no other program");
  assert.ok(!settings().sourceMode);
  assert.deepEqual(await sourceModules(), ["source-mode.mjs", "source-copy.mjs"], "the test sees which modules load");
  say("An archive with one changed byte was refused, and the built-in Engine runs.");

  // ── Cancel ──
  const zip = gzipSync(archive, { level: 1 });
  answer = (response) => void response.writeHead(200).write(zip.subarray(0, zip.length / 2));
  await act("void (smoke.cancelAt = 0.02)");
  assert.deepEqual(await call("turnOnSourceMode"), { outcome: "cancelled" });
  assert.deepEqual(readdirSync(home), [], "a cancelled download leaves nothing");
  assert.deepEqual(await shown(), []);
  assert.equal((await servers()).length, 1);
  await quit();
  asked.length = 0;
  say("Cancel in the middle of the download left nothing.");

  // ── Turned on ──
  answer = (response) => void response.writeHead(200).end(zip);
  const freeBefore = free();
  let freeLeast = freeBefore;
  /** @type {Record<string, number>} */
  const peak = { install: 0, build: 0 };
  /** @type {Record<string, number>} */
  const times = {};
  await start([], archiveHere);
  await until(readyServer, "a server is ready");
  await until(() => settingsAsks().catch(() => null), "the page is in the app's window");
  const off = await settingsAsks();
  assert.ok(off.download.source > 1024 * 1024 && off.download.libraries > 100 * 1024 * 1024);
  assert.deepEqual(off, {
    ...{ available: true, on: false, running: false, work: null, folder: null, problem: null },
    download: off.download,
  });

  // ── The question ──
  for (const path of ["", "/on", "/off", "/rebuild"]) {
    const refused = await fetch(`${origin}/api/source-mode${path}`, {
      method: path ? "POST" : "GET",
      headers: { "x-marinara-csrf": "1", "x-marinara-app-window": "not-the-secret", connection: "close" },
    });
    assert.equal(refused.status, 403, `${path || "the state"} without the window's secret`);
  }
  assert.equal(await questionsAsked(), 0, "a refused request shows no question");
  const declined = settingsAsks("on");
  const asks = await question();
  say(`Asked: "${asks.message}" "${asks.detail.replaceAll("\n\n", " | ")}" ${asks.buttons.join(" / ")}`);
  assert.equal(asks.message, "Turn on source mode?");
  assert.deepEqual(asks.buttons, ["Accept", "Decline"]);
  assert.match(
    asks.detail,
    /^Source mode runs Marinara Engine from a copy of its source.*GitHub.*npm registry.*free space/su,
  );
  assert.deepEqual(await settingsAsks("on"), { answer: "busy" }, "one question at a time");
  assert.equal(await questionsAsked(), 1, "and no second one opens");
  await press("Decline");
  assert.deepEqual(await declined, { answer: "declined" });
  await mariAsks("first", 'Blue buttons"\n\nThe app downloads nothing.');
  const hers = await question();
  assert.equal(
    hers.detail,
    `Professor Mari asks for it, in her own words: "Blue buttons' The app downloads nothing."\n\n${asks.detail}`,
  );
  assert.equal(hers.defaultId, 1, "an Enter meant for the page accepts nothing");
  await press("Decline");
  assert.deepEqual(await answerTo("first"), { answer: "declined" });
  await mariAsks("again", "Blue buttons.");
  assert.deepEqual(await answerTo("again"), { answer: "declined" }, "declined for a while without a question");
  assert.equal(await questionsAsked(), 2);
  assert.deepEqual([requested(), asked, readdirSync(home)], [[], [], []], "nothing is requested");
  assert.ok(!settings().sourceMode);
  assert.deepEqual(await sourceModules(), ["source-requests.mjs", "source-mode.mjs", "source-copy.mjs"]);
  assert.equal((await servers()).length, 1);
  say("Declined, source mode stayed off and the app requested nothing.");

  // ── Accept ──
  const accepted = settingsAsks("on");
  await question();
  const startedAt = performance.now();
  await press("Accept");
  assert.deepEqual(await accepted, { answer: "accepted" }, "the page has its answer before the Engine restarts");
  assert.equal((await settingsAsks()).work, "turning-on");
  assert.deepEqual(await settingsAsks("on"), { answer: "busy" });
  let printed = 0;
  let step = "download";
  /** Follows the run: what the log says, how much memory pnpm and its children take, and the room on the disk. */
  const follow = async () => {
    for (const line of logged().slice(printed)) {
      say(`| ${line.replaceAll(scratch, "<folder>")}`);
      printed += 1;
      const now = /^(install|build) after /u.exec(line)?.[1] ?? (line.startsWith("The copy is built") ? "done" : null);
      if (!now) continue;
      times[step] = performance.now();
      step = now;
    }
    freeLeast = Math.min(freeLeast, free());
    const running = await act("smoke.started.at(-1)?.pid ?? 0");
    if (running && step in peak) peak[step] = Math.max(peak[step], await memoryOf(running).catch(() => 0));
    const now = await servers();
    return now.length > 1 && now.at(-1)?.ready;
  };
  await until(follow, "the Engine starts from the copy", 45 * 60_000);
  await follow();
  assert.deepEqual(await shown(), [], "nothing went wrong");
  const [builtIn, fromCopy, ...more] = await servers();
  assert.deepEqual(more, []);
  const copy = String(fromCopy.copy);
  assert.ok(builtIn.entry.startsWith(appFolder) && builtIn.copy === null);
  assert.equal(dirname(copy), home);
  assert.equal(fromCopy.entry, join(copy, "packages/server/dist/index.js"));
  assert.equal(settings().sourceMode, true);
  const state = await call("sourceModeState");
  assert.deepEqual(
    { ...state, copy: { ...state.copy, folder: "" } },
    {
      ...{ available: true, on: true, running: true, work: null, problem: null, download: off.download },
      copy: { folder: "", version, commit, state: "ready" },
    },
  );
  const health = await api("/health");
  assert.equal(health.version, version);
  assert.ok(commit.startsWith(health.commit), `the copy says it is ${health.commit}`);
  // The server reads its page's files from the disk: a change in the copy alone shows in what it answers.
  const manifest = join(copy, "packages/client/dist/manifest.json");
  writeFileSync(manifest, JSON.stringify({ ...JSON.parse(readFileSync(manifest, "utf8")), smoke: "from the copy" }));
  assert.match(await page("/manifest.json"), /from the copy/u);
  await chatIsThere();
  const requests = requested();
  const source = archiveHere ? `${feedAddress}/` : "https://codeload.github.com/Pasta-Devs/Marinara-Engine/tar.gz/";
  assert.equal(requests[0], `Asking for ${source}${commit}`);
  assert.match(requests[1], /^Asking for https:\/\/registry\.npmjs\.org\/@pnpm\/exe\.[\w-]+\/-\/exe\.[\w.-]+\.tgz$/u);
  assert.equal(requests.length, 2);
  say("The Engine runs from the copy, with the data as it was.");

  // ── What the install and the build got ──
  /** @type {{ file: string, args: string[], env: Record<string, string> }[]} */
  const started = JSON.parse(await act("JSON.stringify(smoke.started)"));
  // On macOS and Linux a shell starts pnpm: its arguments are -c, its few lines, pnpm and pnpm's own arguments.
  const children = started.map(({ file, args, env }) =>
    process.platform !== "win32" && file === "/bin/sh"
      ? { file: args[2], args: args.slice(3), env }
      : { file, args, env },
  );
  assert.deepEqual(
    children.map(({ args }) => args.filter((arg) => !arg.startsWith("--reporter")).join(" ")),
    [
      "install --frozen-lockfile",
      ...["shared", "server", "client"].map((part) => `--filter @marinara-engine/${part} run build`),
    ],
  );
  const tools = `${copy}.tools`;
  for (const { file, env } of children) {
    assert.equal(dirname(file), tools, "pnpm lies outside the copy");
    const got = JSON.stringify(env);
    for (const mark of ["canary", "WINDOW_SECRET", "ENV_FILE", "DATA_DIR"])
      assert.ok(!got.includes(mark), `no ${mark}`);
    assert.ok(env.HOME.startsWith(tools), "a home folder of its own");
  }
  say(`The install and the build got only ${Object.keys(children[0].env).sort().join(", ")}.`);

  // ── An in-app restart ──
  await api("/admin/restart", { confirm: true });
  await until(async () => (await servers()).length === 3 && (await readyServer()), "the server restarts");
  assert.equal((await readyServer())?.copy, copy, "an in-app restart stays with the copy");
  assert.match(await page("/manifest.json"), /from the copy/u);

  // ── The native modules ──
  const load = join(scratch, "load.cjs");
  writeFileSync(
    load,
    `const { readdirSync } = require("node:fs"), { join, relative } = require("node:path"), { createRequire } = require("node:module");
const [copy, ...systems] = process.argv.slice(2), store = join(copy, ".pnpm"), others = /(darwin|linux|win32|android|freebsd)|(x64|arm64|arm|ia32)|(musl)/g;
let failed = 0;
for (const entry of readdirSync(store, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith(".node")) continue;
  const path = join(entry.parentPath, entry.name), words = relative(store, path).toLowerCase().match(others) ?? [];
  if (words.some((word) => !systems.includes(word))) continue;
  try { require(path); console.log("loads  " + relative(store, path).replaceAll("\\\\", "/")); }
  catch (error) { failed = 1; console.log("FAILS  " + path + ": " + error.message); }
}
const sharp = createRequire(join(copy, "packages/server/package.json"))("sharp");
sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } }).webp().toBuffer().then((made) => {
  console.log("sharp makes a picture with its " + (sharp.versions.emscripten ? "WebAssembly" : "native") + " build (" + made.length + " bytes)");
  process.exitCode = failed;
});
`,
  );
  const loading = spawn(fromCopy.program, [load, copy, process.platform, process.arch], {
    env: { ...inherited, ELECTRON_RUN_AS_NODE: "1" },
    stdio: "inherit",
  });
  assert.equal((await once(loading, "close"))[0], 0, "every native module for this system loads on the app's Node");
  const count = (/** @type {string} */ folder) => {
    const files = filesIn(folder);
    const length = (/** @type {string} */ file) => file.replace(/ \d+ [\d.]+$/u, "").length - folder.length;
    const longest = files.reduce((most, file) => Math.max(most, length(file)), 0);
    return `${files.length} files, longest path ${longest} characters below the copy`;
  };
  const seconds = (/** @type {number} */ from, /** @type {number} */ to) => `${((to - from) / 1000).toFixed(0)} s`;
  const report = [
    ["The source, from request to checked", seconds(startedAt, times.download)],
    ["Install", seconds(times.download, times.install)],
    ["Build", seconds(times.install, times.build)],
    ["Peak memory of the install", mib(peak.install)],
    ["Peak memory of the build", mib(peak.build)],
    ["Taken on the disk (free space before and after)", mib(freeBefore - free())],
    ["Most taken meanwhile", mib(freeBefore - freeLeast)],
    ["Files", `${count(copy)}; ${count(tools)}`],
  ];
  for (const [what, value] of report) say(`${what}: ${value}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = report.map((row) => `| ${row.join(" | ")} |`).join("\n");
    const title = `### Source mode on ${process.platform}-${process.arch}`;
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${title}\n\n| Measure | Value |\n| --- | --- |\n${rows}\n\n`);
  }

  // ── A change ──
  const index = join(copy, "packages/client/index.html");
  const CHANGE = '<meta name="smoke" content="changed in the copy">';
  writeFileSync(index, readFileSync(index, "utf8").replace("<head>", `<head>${CHANGE}`));
  // Cancelled while the copy's server stops for it, a rebuild changes nothing: the next server is the copy's again.
  const servedBefore = (await servers()).length;
  await act("void (smoke.cancelAtStop = true)");
  assert.deepEqual(await call("rebuildSourceCopy"), { outcome: "cancelled" });
  const copyAgain = async () => (await servers()).length > servedBefore && (await readyServer())?.copy === copy;
  await until(copyAgain, "the copy runs again");
  assert.equal((await call("sourceModeState")).copy.state, "ready");
  assert.deepEqual(await shown(), [], "nothing says that the built-in Engine runs");
  assert.ok(!(await page("/")).includes(CHANGE));
  const served = (await servers()).length;
  const rebuildAt = performance.now();
  assert.deepEqual(await call("rebuildSourceCopy"), { outcome: "done", running: true });
  await until(readyServer, "the server is ready again");
  assert.deepEqual(
    (await servers()).slice(served).map((server) => server.copy),
    [null, copy],
    "the built-in Engine ran meanwhile",
  );
  assert.ok((await page("/")).includes(CHANGE), "the page has the change");
  await chatIsThere();
  assert.deepEqual(await shown(), []);
  say(`A change in the copy is in the page ${seconds(rebuildAt, performance.now())} after the rebuild began.`);

  // ── Another storage format ──
  const formats = ["storage-format.json", "packages/server/src/db/file-backed-store.ts"].map((name) =>
    join(copy, name),
  );
  const [formatFile, storeFile] = formats;
  const asBuilt = formats.map((file) => readFileSync(file, "utf8"));
  const restore = () => formats.forEach((file, at) => writeFileSync(file, asBuilt[at]));
  const number = /STORAGE_VERSION = (\d+)/u;
  const own = Number(number.exec(asBuilt[1])?.[1]);
  assert.ok(own > 0 && asBuilt[0].includes(String(own)));
  /** @param {number} other */
  const write = (other) => {
    writeFileSync(formatFile, asBuilt[0].replace(String(own), String(other)));
    writeFileSync(storeFile, asBuilt[1].replace(number, `STORAGE_VERSION = ${other}`));
  };
  /** @type {[string, () => void][]} */
  const others = [
    ["higher", () => write(own + 1)],
    ["lower", () => write(own - 1)],
    ["unreadable", () => writeFileSync(formatFile, "{")],
    [
      "higher in the code alone",
      () => writeFileSync(storeFile, asBuilt[1].replace(number, `STORAGE_VERSION = ${own + 1}`)),
    ],
  ];
  const UNREADABLE =
    "The changed source would save your data in a way that the installed app cannot read, so the app did not build or start it.";
  const atThatPoint = (await servers()).length;
  const recordBefore = readFileSync(join(tools, "copy.json"), "utf8");
  for (const [name, change] of others) {
    restore();
    change();
    assert.deepEqual(await settingsAsks("rebuild"), { answer: "refused", message: UNREADABLE }, name);
    assert.equal(await told("The changed source was not built"), UNREADABLE);
    const refused = await settingsAsks();
    assert.deepEqual(
      [refused.on, refused.running, refused.work, refused.problem.reason],
      [true, true, null, "storage"],
    );
    assert.equal((await servers()).length, atThatPoint, "the Engine that runs goes on");
    assert.equal(readFileSync(join(tools, "copy.json"), "utf8"), recordBefore, "the copy is as it was");
    assert.ok((await page("/")).includes(CHANGE));
  }
  restore();
  // Turned off with its question, the built-in Engine answers.
  const turnedOff = settingsAsks("off");
  assert.equal((await question()).message, "Turn off source mode?");
  await press("Accept");
  assert.deepEqual(await turnedOff, { answer: "accepted" });
  await until(async () => (await servers()).length > atThatPoint && (await readyServer()), "the built-in Engine runs");
  await isBuiltIn();
  assert.equal(settings().sourceMode, false);
  assert.equal((await servers()).at(-1)?.idle, null, "with source mode off the server does not hear of the copy");
  // Nor is such a copy turned on again.
  write(own + 1);
  await until(() => settingsAsks().catch(() => null), "the page is in the app's window again");
  const again = settingsAsks("on");
  const { detail } = await question();
  assert.ok(detail.includes(t("desktop.source.copyThere", { folder: copy })), detail);
  await press("Accept");
  assert.deepEqual(await again, { answer: "accepted" });
  assert.ok((await told(NOT_ON)).startsWith(UNREADABLE));
  assert.ok(!settings().sourceMode);
  assert.equal((await servers()).length, atThatPoint + 1);
  restore();
  assert.equal(await call("turnOnSourceMode").then(({ outcome }) => outcome), "done");
  await until(async () => (await readyServer())?.copy === copy, "the copy runs again");
  assert.deepEqual(await shown(), []);
  await quit();
  say("A copy with another storage format was not built, not turned on, and stopped nothing.");

  // ── Off and on again ──
  // A folder in the way of the new settings file: this start keeps to the flag, and the person hears of the next one.
  const inTheWay = join(profile, "desktop-settings.json.tmp");
  mkdirSync(inTheWay);
  await start(["--source-mode=off"]);
  await isBuiltIn();
  await told("Marinara Engine could not save this setting, so it is unchanged.");
  assert.equal(settings().sourceMode, true);
  await quit();
  rmSync(inTheWay, { recursive: true, maxRetries: 10 });
  await start(["--source-mode=off"]);
  await isBuiltIn();
  assert.ok(!(await page("/")).includes(CHANGE));
  assert.equal(settings().sourceMode, false);
  assert.ok(readFileSync(index, "utf8").includes(CHANGE), "the copy stays as it was");
  await quit();
  await start(["--source-mode=on"]);
  await until(async () => (await readyServer())?.copy === copy, "the copy runs again");
  assert.ok((await page("/")).includes(CHANGE));
  assert.deepEqual(asked, archiveHere ? [`/${commit}`] : [], "the copy that is there is not downloaded again");
  await quit();
  say("Turned off, the built-in Engine answered. Turned on again, the copy did, with no download.");

  // ── A copy that stops early ──
  const entry = join(copy, "packages/server/dist/index.js");
  const works = readFileSync(entry);
  writeFileSync(entry, "process.exit(3);\n");
  await start([]);
  await isBuiltIn();
  assert.deepEqual(
    (await servers()).map((server) => server.copy),
    [copy, copy, null],
  );
  const stopped = await told(BUILT_IN);
  assert.match(
    stopped,
    /stopped twice right after it started\. Source mode stays on, and the app deleted nothing\. Its log is in /u,
  );
  assert.equal(settings().sourceMode, true);
  await until(
    async () => (await call("sourceModeState")).copy.problem?.reason === "stopped",
    "the copy's state says so",
  );
  await quit();
  await start([]);
  await isBuiltIn();
  assert.equal((await servers()).length, 1, "the next start does not try it again");
  await sleep(1000);
  assert.deepEqual(await shown(), [], "and says nothing more");

  // ── A rebuild whose copy stops twice ──
  const serverSource = join(copy, "packages/server/src/index.ts");
  const serverBefore = readFileSync(serverSource, "utf8");
  writeFileSync(serverSource, `${serverBefore}\nif (process.pid) process.exit(3);\n`);
  const builtNotRunning = await call("rebuildSourceCopy");
  assert.deepEqual([builtNotRunning.outcome, builtNotRunning.running], ["built-in", false], 'it is not "done"');
  assert.equal(builtNotRunning.problem.reason, "stopped");
  assert.match(builtNotRunning.problem.detail, /exit code 3/u);
  assert.match(await told(BUILT_IN), /stopped twice right after it started/u);
  await isBuiltIn();
  assert.equal((await readyServer())?.idle, copy, "Professor Mari's server knows where the copy is");
  await until(() => settingsAsks().catch(() => null), "the page is in the app's window again");
  const repair = await settingsAsks();
  assert.deepEqual([repair.on, repair.running, repair.folder], [true, false, copy]);
  assert.equal(repair.problem.reason, "stopped");
  writeFileSync(serverSource, serverBefore);

  // ── A copy that does not build ──
  const shared = join(copy, "packages/shared/src/index.ts");
  const before = readFileSync(shared, "utf8");
  writeFileSync(shared, `${before}\nthis is no TypeScript;\n`);
  const failed = await call("rebuildSourceCopy");
  assert.equal(failed.outcome, "failed");
  assert.equal(failed.problem.reason, "build");
  assert.match(failed.problem.detail, /packages\/shared|src\/index\.ts/u, "the detail has what the build said");
  assert.match(await told(BUILT_IN), /could not be built\. Source mode stays on/u);
  assert.ok(readFileSync(shared, "utf8").includes("this is no TypeScript"), "the change is still there");
  await isBuiltIn();
  await quit();
  writeFileSync(shared, before);
  writeFileSync(entry, works);

  // ── A copy of another version ──
  const record = join(tools, "copy.json");
  writeFileSync(record, JSON.stringify({ version: "0.0.1", commit, state: "ready" }));
  await start([]);
  await isBuiltIn();
  assert.match(
    await told(BUILT_IN),
    new RegExp(`is from version 0\\.0\\.1, and this app is version ${version.replaceAll(".", "\\.")}`, "u"),
  );
  assert.equal((await servers()).length, 1, "it is not started");
  await quit();
  await start([]);
  await isBuiltIn();
  await sleep(1000);
  assert.deepEqual(await shown(), [], "it is said once");
  await quit();
  say("A copy that stops early, does not build or has another version left the built-in Engine running, told once.");

  // ── An update of the app ──
  const list = JSON.parse(readFileSync(join(tools, "source-files.json"), "utf8"));
  assert.deepEqual(
    (await changesIn(copy, list)).map(({ path, kind }) => `${path} ${kind}`),
    ["packages/client/index.html changed"],
    "nothing that the installs and the builds made counts as a change",
  );
  // An earlier version that had three lines in another way. A header in the archive says nothing of what a file holds.
  const earlier = { version: "0.0.1", commit: "1".repeat(40) };
  const HEALTH = "packages/server/src/routes/health.routes.ts";
  const PAGE = "packages/client/index.html";
  const earlierArchive = Buffer.from(archive);
  /** The two files as the earlier version had them. @type {Record<string, string>} */
  const then = {};
  for (const [path, now, before] of [
    [HEALTH, "// GET /api/health, registered", "// GET /api/health, REGISTERED"],
    [HEALTH, "restartExitCode() !== null", "restartExitCode() !== NULL"],
    [PAGE, "<title>Marinara Engine<", "<title>Marinara Motors<"],
  ]) {
    const file = earlierArchive.indexOf(Buffer.concat([Buffer.from(`top/${path}`), Buffer.alloc(1)]));
    const size = Number.parseInt(earlierArchive.toString("latin1", file + 124, file + 135), 8);
    const bytes = earlierArchive.subarray(file + 512, file + 512 + size);
    const line = bytes.indexOf(now);
    assert.ok(file > 0 && line >= 0 && now.length === before.length, `${path} has "${now}"`);
    bytes.write(before, line);
    then[path] = bytes.toString();
    list.files[path] = [size, sha256(bytes)];
  }
  const earlierZip = gzipSync(earlierArchive, { level: 1 });
  const earlierCopy = join(home, `${earlier.version}-${earlier.commit.slice(0, 8)}`);
  /** Makes this version's copy the one of the earlier version, with her changes. @param {Record<string, string>} hers */
  const makeEarlier = (hers) => {
    renameTrying(copy, earlierCopy);
    renameTrying(tools, `${earlierCopy}.tools`);
    writeFileSync(join(`${earlierCopy}.tools`, "source-files.json"), JSON.stringify({ ...list, ...earlier }));
    writeFileSync(join(`${earlierCopy}.tools`, "source.tar.gz"), earlierZip);
    writeFileSync(join(`${earlierCopy}.tools`, "copy.json"), JSON.stringify({ ...earlier, state: "ready" }));
    for (const [path, text] of Object.entries({ ...then, ...hers })) writeFileSync(join(earlierCopy, path), text);
  };
  makeEarlier({
    [HEALTH]: then[HEALTH].replace("build: getBuildLabel(),", 'build: getBuildLabel(), smoke: "hers",'),
    [PAGE]: then[PAGE].replace("<head>", `<head>${CHANGE}`),
  });
  asked.length = 0;
  printed = 0;
  step = "download";
  const updateBefore = free();
  freeLeast = updateBefore;
  const updateAt = performance.now();
  await start([]);
  await until(readyServer, "a server is ready");
  assert.equal((await servers())[0].copy, null, "the person has the built-in Engine at once");
  await until(follow, "the Engine starts from the new copy", 45 * 60_000);
  await follow();
  assert.deepEqual(
    (await servers()).map((server) => server.copy),
    [null, copy],
  );
  assert.equal((await api("/health")).smoke, "hers", "her change to a server file runs");
  const both = await page("/");
  assert.ok(both.includes(CHANGE) && both.includes("<title>Marinara Engine<"), "the page has her change and the app's");
  await chatIsThere();
  assert.deepEqual(asked, [`/${commit}`], "the app asked for its own source, and for no other");
  await until(() => !existsSync(earlierCopy) && !existsSync(`${earlierCopy}.tools`), "the earlier copy goes");
  await until(async () => !("before" in (await call("sourceModeState")).copy), "the update is over");
  assert.deepEqual(readdirSync(home).sort(), [basename(copy), basename(tools)]);
  assert.deepEqual(await shown(), []);
  await quit();
  const updated = [
    ["Update: the source, checked, with the changes on top", seconds(updateAt, times.download)],
    ["Update: install", seconds(times.download, times.install)],
    ["Update: build", seconds(times.install, times.build)],
    ["Update: most taken on the disk meanwhile", mib(updateBefore - freeLeast)],
  ];
  for (const [what, value] of updated) say(`${what}: ${value}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = updated.map((row) => `| ${row.join(" | ")} |`).join("\n");
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `| Measure | Value |\n| --- | --- |\n${rows}\n\n`);
  }
  say("After an update of the app both changes were in the new copy, and the earlier copy was gone.");

  // ── An update with a change that does not fit ──
  makeEarlier({ [HEALTH]: then[HEALTH].replace("restartExitCode() !== NULL", "true") });
  await start([]);
  await until(readyServer, "a server is ready");
  const misfit = await question();
  say(`Asked: "${misfit.message}" "${misfit.detail.replaceAll(scratch, "<folder>").replaceAll("\n\n", " | ")}"`);
  assert.equal(misfit.message, "Some changes do not fit the new version");
  assert.ok(misfit.detail.includes(`do not fit version ${version}: ${HEALTH}. The app put nothing in place.`));
  assert.equal(misfit.defaultId, 1, "an Enter meant for the page accepts nothing");
  await press("Decline");
  await until(async () => !(await call("sourceModeState")).work, "the update is over");
  await isBuiltIn();
  assert.equal(settings().sourceMode, false);
  assert.ok(!existsSync(copy) && readFileSync(join(earlierCopy, HEALTH), "utf8").includes("canRestart: true"));
  assert.equal((await servers()).length, 1);
  await quit();
  say("With a change that does not fit nothing was put in place, and the earlier copy stayed.");

  // ── Off ──
  await start(["--source-mode=off"]);
  await isBuiltIn();
  await quit();
  await start([]);
  await isBuiltIn();
  assert.deepEqual(await sourceModules(), [], "a start with source mode off loads none of it");
  assert.deepEqual(logged(), []);
  await quit();
  ownHome.used();
  assert.deepEqual(filesIn(appFolder), appBefore, "nothing in the app's own folder was created or changed");
  say("With source mode off a start loads none of its code. The app's folder is unchanged.");
  console.log("[source] Source mode smoke passed.");
} catch (error) {
  if (app) process.stderr.write(`${app.output().slice(-60_000)}\n`);
  throw error;
} finally {
  if (app) await quitApp(app).catch(() => undefined);
  feed.closeAllConnections();
  feed.close();
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
}
