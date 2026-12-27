// @ts-check
// Smoke test of the packaged app's updates (updates.mjs, README "Updates"), against a stand-in for the Engine's releases
// on this computer. It never asks GitHub, and it installs nothing: the round trips are in install-smoke.mjs.
//
// Usage: node update-smoke.mjs <packaged executable>
//
// Every start loads a stub through the inspector (smoke-app.mjs). It answers the dialogs and records what they say,
// keeps the windows off the screen while the app takes them for visible, moves the app's clock, and records a page the
// app opens in the browser. It checks:
// - what an update may come from, which version counts as newer, and the update file rewritten after signing;
// - the automatic check: one request at each start, with no cookie and no id, nothing on the screen when it fails (no
//   release files, garbage, an error, a rate limit, a dropped connection), none a day later, none at a start with the
//   switch off or when it is turned off before the server is ready, none when it is turned on while the app runs, and
//   no second one when someone asked before the server was ready;
// - "Check for updates now", which answers each of those in words;
// - the notice of an AppImage that started without Chromium's sandbox, which offers the download page too: once on Linux,
//   and never when the sandbox is on, for another kind of install or on another system. Only its starts have
//   --no-sandbox;
// - the notice: the tray entry names the version, one question for each version and only over a visible window, nothing
//   downloaded before the click, and the download page for a copy that cannot replace itself;
// - a download that fails or is cancelled: a wrong hash, an update file that names another file, another version or no
//   hash, a redirect to another server, Cancel. The server keeps running, and nothing is left;
// - the install, on a copy of the app that is made to look installed: refused while the data folder is being moved or
//   when the server does not stop cleanly, and after a clean stop handed to the system's own way of changing the app
//   (on Linux the new AppImage starts; macOS and Windows refuse the test's file, and the app comes back). The chat made
//   before is there after each of them;
// - data that an update would delete: an update is refused while the data is in the program's folder or in the folder
//   for downloads, by what the running server said it opened, also when the .env changed between the app's reading of it
//   and the server's and changed back since; no update either while the server has not said it. The same for a folder of
//   the data or of the store that is a link into one of those folders. A start leaves data in the folder for downloads
//   alone, and Move data folder does not put any there.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import { t } from "./language.mjs";
import { freePort, launchApp, ownFolders, quitApp } from "./smoke-app.mjs";
import {
  DOWNLOAD_PAGE,
  installerName,
  isNewer,
  mayAsk,
  releasesAddress,
  RELEASES,
  updateFileName,
} from "./updates.mjs";

const packaged = resolve(process.argv[2] ?? "");
assert.ok(existsSync(packaged), `${packaged} is missing: run node package.mjs first`);
const desktop = import.meta.dirname;
const { version: running } = JSON.parse(readFileSync(join(desktop, "../package.json"), "utf8"));
const scratch = realpathSync(mkdtempSync(join(tmpdir(), "marinara-update-smoke-")));
const newer = "99.0.0";
const updateFile = updateFileName();
/** The file the app downloads on this system. */
const extension = process.platform === "win32" ? "exe" : process.platform === "darwin" ? "zip" : "AppImage";

// ── What needs no app ──
{
  const local = "http://127.0.0.1:7000/";
  assert.equal(releasesAddress(undefined), RELEASES);
  assert.equal(releasesAddress("http://127.0.0.1:7000/anything?here"), local);
  assert.equal(releasesAddress("http://[::1]:7000"), "http://[::1]:7000/");
  for (const refused of [
    "http://localhost:7000/",
    "https://127.0.0.1:7000/",
    "http://127.0.0.1.example.com/",
    "http://127.0.0.1@example.com/",
    "http://0.0.0.0:7000/",
    "http://192.168.1.2/",
    "https://example.com/",
    "file:///tmp/",
    "nonsense",
    "",
  ]) {
    assert.equal(releasesAddress(refused), RELEASES, `${refused} is no stand-in for the releases`);
  }
  for (const [address, may] of /** @type {[string, boolean][]} */ ([
    [`${RELEASES}latest/download/latest.yml`, true],
    ["https://release-assets.githubusercontent.com/github-production-release-asset/1", true],
    ["https://github.com/someone/else/releases/latest/download/latest.yml", false],
    ["http://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/latest.yml", false],
    ["http://release-assets.githubusercontent.com/1", false],
    ["https://githubusercontent.com.example.com/1", false],
    ["https://evilgithubusercontent.com/1", false],
    [local, false],
  ])) {
    assert.equal(mayAsk(RELEASES, address), may, address);
  }
  assert.ok(mayAsk(local, `${local}latest/download/latest.yml`));
  assert.ok(!mayAsk(local, "http://127.0.0.1:7001/"));
  assert.ok(!mayAsk(local, "https://release-assets.githubusercontent.com/1"));
  for (const [found, now, is] of /** @type {[string, string, boolean][]} */ ([
    ["2.5.5", "2.5.4", true],
    ["2.10.0", "2.9.9", true],
    ["2.5.4", "2.5.4", false],
    ["2.5.3", "2.5.4", false],
    ["1.9.9", "2.0.0", false],
    ["2.6.0", "2.6.0-beta.1", true],
    ["2.5.9", "2.6.0-beta.1", false],
  ])) {
    assert.equal(isNewer(found, now), is, `${found} against ${now}`);
  }
  assert.deepEqual(
    [
      ["win32", "x64"],
      ["darwin", "arm64"],
      ["darwin", "x64"],
      ["linux", "x64"],
    ].map(([platform, arch]) => updateFileName(platform, arch)),
    ["latest.yml", "latest-arm64-mac.yml", "latest-x64-mac.yml", "latest-linux.yml"],
  );

  // The Windows update file after signing: it no longer fits until the script rewrites it.
  const folder = join(scratch, "signed");
  mkdirSync(folder);
  const setup = installerName(running, "exe", "win32", "x64");
  const unsigned = randomBytes(100_000);
  writeFileSync(join(folder, "latest.yml"), feedFile(running, setup, unsigned));
  writeFileSync(join(folder, setup), Buffer.concat([unsigned, randomBytes(9_000)]));
  const script = (/** @type {string[]} */ ...args) =>
    spawnSync(process.execPath, [join(desktop, "update-file.mjs"), folder, ...args], { encoding: "utf8" });
  assert.match(
    script("--check").stderr,
    /the size of Marinara-Engine-/u,
    "the file from before signing fails the check",
  );
  const rewritten = script();
  assert.equal(rewritten.status, 0, rewritten.stderr);
  assert.equal(script("--check").status, 0, "the rewritten file passes the check");
  assert.ok(existsSync(join(folder, `${setup}.blockmap`)), "the signed installer has its block map");
  writeFileSync(join(folder, setup), Buffer.concat([unsigned, randomBytes(9_000)]));
  assert.match(script("--check").stderr, /the hash of Marinara-Engine-/u, "a changed installer fails the check");
  console.log(
    "[update] Only GitHub's releases or this computer count, and the signed installer's update file fits it.",
  );
}

/**
 * An update file as electron-builder writes it.
 * @param {string} version @param {string} name @param {Buffer} bytes
 */
function feedFile(version, name, bytes) {
  const sha512 = createHash("sha512").update(bytes).digest("base64");
  return [
    `version: ${version}`,
    "files:",
    `  - url: ${name}`,
    `    sha512: ${sha512}`,
    `    size: ${bytes.length}`,
    `path: ${name}`,
    `sha512: ${sha512}`,
    "releaseDate: '2026-12-23T00:00:00.000Z'",
    "",
  ].join("\n");
}

// ── The stand-in for the releases ──
/** @type {{ path: string, headers: import("node:http").IncomingHttpHeaders }[]} */
const requests = [];
/**
 * What it answers: a body, or a function that answers by itself. Everything else is 404, as in a release without
 * update files.
 * @type {Map<string, string | Buffer | ((response: import("node:http").ServerResponse) => void)>}
 */
const routes = new Map();
const feed = createServer((request, response) => {
  // electron-updater adds ?noCache=<random> to an update file's address, which GitHub ignores.
  const { pathname: path } = new URL(String(request.url), "http://127.0.0.1");
  requests.push({ path, headers: request.headers });
  const answer = routes.get(path);
  if (typeof answer === "function") return answer(response);
  response.statusCode = answer === undefined ? 404 : 200;
  response.setHeader("content-type", "application/octet-stream");
  response.setHeader("content-length", Buffer.byteLength(answer ?? ""));
  response.end(answer);
});
feed.listen(0, "127.0.0.1");
await once(feed, "listening");
const address = /** @type {import("node:net").AddressInfo} */ (feed.address());
/** The newest release's update file, which is what a check asks for. */
const newestPage = `/latest/download/${updateFile}`;
/** The paths asked for since the last call. */
const asked = () => requests.splice(0).map(({ path }) => path);

/** Puts a release into the stand-in: its update file as the newest one and under its tag, and its installer. */
function release(/** @type {string} */ version, /** @type {Buffer} */ bytes) {
  routes.clear();
  const name = installerName(version, extension);
  routes.set(newestPage, feedFile(version, name, bytes));
  routes.set(`/download/v${version}/${updateFile}`, feedFile(version, name, bytes));
  routes.set(`/download/v${version}/${name}`, bytes);
  return { tagFile: `/download/v${version}/${updateFile}`, file: `/download/v${version}/${name}`, name };
}

// ── The app ──
const profile = join(scratch, "profile");
const data = join(profile, "data");
mkdirSync(data, { recursive: true });
const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
writeFileSync(join(data, ".env"), `PORT=${port}\n`);
/** A stand-in for the running AppImage; the app replaces it. */
const appImage = join(scratch, "apps", "Marinara Engine.AppImage");
mkdirSync(dirname(appImage));
writeFileSync(appImage, "the old version");
const ownHome = ownFolders(scratch);

const stub = join(scratch, "update-stub.cjs");
writeFileSync(
  stub,
  `const { app, BrowserWindow, dialog, shell } = require("electron");
const childProcess = require("node:child_process");
const fs = require("node:fs");
const smoke = (globalThis.smoke = {
  answers: JSON.parse(process.env.SMOKE_ANSWERS), shown: [], opened: [], visible: true, clock: 0, timers: [], servers: 0, pick: null, kill: false,
  unlock: null, cancelAt: null, menuWhileDownloading: null, envForServer: null, readies: 0, ready: (message) => message,
  hold: Boolean(process.env.SMOKE_HOLD_READY), held: null,
});
// To look for a new version again while it runs, the app would need a timer. None of its others waits a minute or more, so
// the test notes each one that does, moves the clock and runs them.
for (const set of ["setInterval", "setTimeout"]) {
  const real = globalThis[set];
  globalThis[set] = (run, wait, ...rest) => {
    if (wait >= 60000) smoke.timers.push(() => run(...rest));
    return real(run, wait, ...rest);
  };
}
const { now } = Date;
Date.now = () => now() + smoke.clock;
app.focus = () => {};
const onScreen = new WeakSet();
BrowserWindow.prototype.show = function () { onScreen.add(this); if (smoke.visible) this.emit("show"); };
BrowserWindow.prototype.isVisible = function () { return smoke.visible && onScreen.has(this); };
dialog.showMessageBox = async (...args) => {
  const { message, detail, buttons, defaultId, cancelId } = args.at(-1);
  const answer = smoke.answers.shift();
  smoke.shown.push({ message, detail, buttons, defaultId, answer });
  return { response: answer === undefined ? (cancelId ?? 0) : buttons.indexOf(answer), checkboxChecked: false };
};
dialog.showOpenDialog = () => new Promise((done) => { smoke.pick = () => done({ canceled: true, filePaths: [] }); });
dialog.showErrorBox = (message, detail) => smoke.shown.push({ message, detail });
shell.openExternal = async (url) => void smoke.opened.push(url);
// The new AppImage must not wait for a debugger too.
const { spawn } = childProcess;
childProcess.spawn = (file, args, options) =>
  spawn(file, args.filter((arg) => !arg.startsWith("--inspect")), options);
app.on("browser-window-created", (_event, window) => {
  const contents = window.webContents;
  const send = contents.executeJavaScript.bind(contents);
  contents.executeJavaScript = (code, ...rest) => {
    if (code.startsWith("window.show") && smoke.cancelAt) {
      smoke.cancelAt = null;
      smoke.progress = code;
      void send("document.getElementById('cancel').click()");
    }
    return send(code, ...rest);
  };
});
// The server: how often it started and said it is ready, what the app hears then and whether that waits until the test
// calls smoke.held, a stop that kills it (it then says nothing about its saves), a folder that is writable again before
// the next one starts, and a .env that changes after the app read it and before the server does.
const { fork } = childProcess;
childProcess.fork = (...args) => {
  if (smoke.unlock) fs.chmodSync(smoke.unlock, 0o755);
  smoke.unlock = null;
  if (smoke.envForServer) fs.writeFileSync(...smoke.envForServer);
  smoke.envForServer = null;
  smoke.servers += 1;
  const child = fork(...args);
  const emit = child.emit.bind(child);
  child.emit = (event, message, ...rest) => {
    if (event !== "message" || message?.type !== "marinara:ready") return emit(event, message, ...rest);
    if (smoke.hold) {
      smoke.hold = false;
      smoke.held = () => void child.emit(event, message, ...rest);
      return true;
    }
    const heard = emit(event, smoke.ready(message), ...rest);
    smoke.readies += 1;
    return heard;
  };
  const send = child.send.bind(child);
  child.send = (message, ...rest) => {
    if (!smoke.kill || message?.type !== "marinara:stop") return send(message, ...rest);
    smoke.kill = false;
    return child.kill("SIGKILL");
  };
  return child;
};
if (process.env.SMOKE_INSTALLED) {
  // Looks installed: a signed macOS app, and the Windows installer's program. An AppImage is told by its variables.
  const { readFileSync, existsSync } = fs;
  fs.readFileSync = (path, ...rest) => {
    const read = readFileSync(path, ...rest);
    if (path !== require("node:path").join(app.getAppPath(), "package.json")) return read;
    return JSON.stringify({ ...JSON.parse(String(read)), marinaraSigned: true });
  };
  fs.existsSync = (path) => String(path).endsWith("Uninstall Marinara Engine.exe") || existsSync(path);
}
require("node:module").syncBuiltinESMExports();
`,
);

const {
  PORT: _port,
  HOST: _host,
  DATA_DIR: _dataDir,
  MARINARA_ENV_FILE: _envFile,
  APPIMAGE: _appImage,
  APPDIR: _appDir,
  ELECTRON_RUN_AS_NODE: _asNode,
  ...inherited
} = process.env;
let app = /** @type {Awaited<ReturnType<typeof launchApp>> | null} */ (null);

/**
 * Starts the app and waits for its server.
 * @param {Parameters<typeof launch>[0]} [options]
 */
async function start(options) {
  await launch(options);
  await until(serverUp, "the server answers");
}

/**
 * holdReady: the app does not hear that its server is ready until the test calls smoke.held.
 * @param {{ args?: string[], installed?: boolean, answers?: string[], profile?: string, holdReady?: boolean }} [options]
 */
async function launch({ args = [], installed = false, answers = [], profile: folder = profile, holdReady } = {}) {
  app = await launchApp(packaged, [...args, `--user-data-dir=${folder}`], {
    ...{ cwd: scratch, stub },
    env: {
      ...inherited,
      HOST: "127.0.0.1",
      MARINARA_NOTICES_ENABLED: "false",
      MODEL_CATALOG_REFRESH: "false",
      CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI: "false",
      MARINARA_DESKTOP_UPDATE_FEED: `http://127.0.0.1:${address.port}`,
      ...ownHome.env,
      SMOKE_ANSWERS: JSON.stringify(answers),
      ...(holdReady ? { SMOKE_HOLD_READY: "1" } : {}),
      ...(installed ? { SMOKE_INSTALLED: "1", APPIMAGE: appImage, APPDIR: dirname(packaged) } : {}),
    },
  });
  return app;
}

async function serverUp() {
  return fetch(`${origin}/api/health`).then(
    ({ status }) => status === 200 || status === 503,
    () => false,
  );
}

/** Runs an expression in the app. @param {string} expression @returns {Promise<any>} */
const act = (expression) => /** @type {NonNullable<typeof app>} */ (app).evaluate(expression);
/** @param {() => boolean | Promise<boolean>} check @param {string} what */
async function until(check, what, milliseconds = 60_000) {
  const ended = () => app !== null && app.child.exitCode !== null;
  for (const end = performance.now() + milliseconds; performance.now() < end && !ended();) {
    if (await check()) return;
    await sleep(20);
  }
  const shown = await app?.evaluate("JSON.stringify(smoke.shown)").catch(() => "");
  assert.fail(`${what}, but it did not. Shown: ${shown}. Requests: ${asked().join(", ")}\n${app?.output()}`);
}

const trayItem = (/** @type {string} */ id) =>
  `require(require("node:path").join(require("electron").app.getAppPath(), "main.mjs")).trayMenu.getMenuItemById("${id}")`;
/** Clicks an entry of the tray menu. */
const click = (/** @type {string} */ id) => act(`void ${trayItem(id)}.click()`);
/** An entry's label, whether it can be clicked and whether it is checked, or null when it is not there. */
const entry = (/** @type {string} */ id) =>
  act(`((item) => item && { label: item.label, enabled: item.enabled, checked: item.checked })(${trayItem(id)})`);
/** What the dialogs said since the last call. @returns {Promise<{ message: string, detail: string, buttons: string[], defaultId: number, answer?: string }[]>} */
const shown = async () => JSON.parse(await act("JSON.stringify(smoke.shown.splice(0))"));
/** Waits for the next dialog and returns it, once the app has taken in its answer. */
async function nextDialog() {
  let dialog = null;
  const shift = async () => (dialog = JSON.parse(await act("JSON.stringify(smoke.shown.shift() ?? null)"))) !== null;
  await until(shift, "a dialog shows");
  // The inspector can run a line in the middle of the app's own code: the app finishes that first. After Install and
  // restart it may be gone already.
  await app?.evaluate("new Promise((done) => setTimeout(done, 20))", true).catch(() => undefined);
  return /** @type {any} */ (dialog);
}
const logged = () => (app?.output().match(/^ {2}\[update\].*$/gmu) ?? []).length;
/** Moves the app's clock on and runs what the app would run by then, and gives a request the time to arrive. */
async function later(/** @type {number} */ hours) {
  await act(`void (smoke.clock += ${hours} * 3600000, smoke.timers.forEach((run) => run()))`);
  await sleep(500);
}
const settings = () => JSON.parse(readFileSync(join(profile, "desktop-settings.json"), "utf8"));
const quit = async () => {
  if (app) await quitApp(app);
  app = null;
};

const csrf = { "content-type": "application/json", "x-marinara-csrf": "1" };
/** @param {string} path @param {unknown} [body] @returns {Promise<any>} */
async function api(path, body) {
  const response = await fetch(`${origin}/api${path}`, {
    ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
    // A server that restarted closed the kept-alive connections of the last one.
    headers: { ...csrf, connection: "close" },
  });
  assert.ok(response.ok, `${path} answered ${response.status}: ${await response.clone().text()}`);
  return response.json();
}
const checkFailed = "Marinara Engine could not check for updates";
const available = `Marinara Engine ${newer} is available`;
const notUpdated = "Marinara Engine was not updated";

try {
  // ── The check ──
  await start({ answers: ["Start fresh"] });
  await until(() => requests.length > 0, "the app checks once its server is ready");
  const [first] = requests;
  assert.equal(first.headers["user-agent"], `MarinaraEngine/${running}`);
  assert.deepEqual(
    Object.keys(first.headers).filter((name) => /cookie|id|token|auth/u.test(name)),
    [],
    "the request carries no cookie, id or key",
  );
  console.log(`[update] The check sent GET ${first.path} with ${JSON.stringify(first.headers)}`);
  await until(() => logged() >= 2, "the failed check is logged");
  assert.match(String(app?.output()), /\[update\] Failed \(no-files\)/u);
  assert.deepEqual(asked(), [newestPage], "one request");
  assert.equal(
    (await shown()).length,
    1,
    "a release without update files shows nothing after the first run's question",
  );
  const chat = await api("/chats", { name: "Kept over an update", mode: "conversation", characterIds: [] });
  await api(`/chats/${chat.id}/messages`, { role: "user", content: "Written before the update." });

  await later(23);
  assert.deepEqual(asked(), [], "no second check within a day");
  await quit();
  const old = "0.0.1";
  for (const [what, answer, sentence] of /** @type {const} */ ([
    ["no update files", undefined, /The newest release has no update file for this app\./u],
    ["garbage", randomBytes(2_000), /update file could not be read/u],
    ["a page", "<!doctype html><title>Sign in to this Wi-Fi</title>", /update file could not be read/u],
    ["a pre-release", feedFile("99.0.0-beta.1", "x", Buffer.from("x")), /update file could not be read/u],
    ["a rate limit", 429, t("desktop.update.busy")],
    ["a refusal", 403, t("desktop.update.busy")],
    ["an error", 503, /GitHub answered with an error/u],
    ["a dropped connection", 0, /GitHub could not be reached/u],
    ["the running version", feedFile(running, "x", Buffer.from("x")), /and the newest release is/u],
    ["an older version", feedFile(old, "x", Buffer.from("x")), /and the newest release is 0\.0\.1/u],
  ])) {
    routes.clear();
    if (typeof answer === "number") {
      routes.set(newestPage, (response) => {
        if (answer === 0) return void response.socket?.destroy();
        response.writeHead(answer).end();
      });
    } else if (answer !== undefined) routes.set(newestPage, /** @type {string | Buffer} */ (answer));
    await start();
    // The first line names the stand-in.
    await until(() => logged() >= 2, `the check at the start meets ${what} and logs it`);
    // Chromium sends a request again on its own when a kept-alive connection closes without an answer.
    assert.deepEqual([...new Set(asked())], [newestPage], `one check at the start (${what})`);
    await later(25);
    assert.deepEqual(asked(), [], `no check a day later (${what})`);
    assert.equal(await act("smoke.timers.length"), 0, `no timer runs after the check (${what})`);
    assert.deepEqual(await shown(), [], `the automatic check shows nothing (${what})`);
    await click("check-now");
    const dialog = await nextDialog();
    assert.equal(asked().length > 0, true, "Check for updates now asks at once");
    const upToDate = sentence instanceof RegExp && /newest release is/u.test(sentence.source);
    assert.equal(dialog.message, upToDate ? "Marinara Engine is up to date" : checkFailed);
    if (typeof sentence === "string") assert.equal(dialog.detail, sentence, what);
    else assert.match(dialog.detail, sentence, what);
    assert.equal(await entry("update"), null, `no update is offered (${what})`);
    assert.ok(await serverUp());
    await quit();
  }
  console.log("[update] A check that fails says so only to someone who asked, and an older version is not offered.");

  // Someone asks before the app hears that its server is ready: the check at the start is not made as well.
  await launch({ holdReady: true });
  await until(() => act("smoke.held !== null"), "the server says it is ready");
  await click("check-now");
  assert.equal((await nextDialog()).message, "Marinara Engine is up to date");
  assert.deepEqual(asked(), [newestPage], "one request, for the person who asked");
  await act("smoke.held()");
  await until(() => logged() >= 2, "the app hears it and names the stand-in, after the line of the check");
  await sleep(500);
  assert.deepEqual(asked(), [], "no check at the start after that one");
  await quit();

  // ── The switch ──
  release(newer, Buffer.from("not to be asked for"));
  await launch({ installed: true, holdReady: true });
  await until(() => act("smoke.held !== null"), "the server says it is ready");
  assert.equal((await entry("check-for-updates")).checked, true, "the automatic check starts on");
  await click("check-for-updates");
  assert.equal(settings().checkForUpdates, false, "the switch is saved");
  await act("smoke.held()");
  await until(() => logged() > 0, "the app hears it and names the stand-in");
  await later(25);
  assert.deepEqual(asked(), [], "the check that had not started is not made");
  assert.equal(await act("smoke.timers.length"), 0, "no timer runs with the switch off");
  await quit();

  await start({ installed: true });
  await until(async () => (await entry("check-now")) !== null, "the tray menu is there");
  await sleep(5_000);
  assert.deepEqual(asked(), [], "with the switch off the app asks for nothing");
  assert.equal(await act("smoke.timers.length"), 0);
  await click("check-now");
  const byHand = await nextDialog();
  assert.equal(byHand.message, available);
  assert.deepEqual(byHand.buttons, ["Install and restart", "Later"]);
  assert.equal((await entry("update")).label, `Update to Marinara Engine ${newer}…`);
  assert.deepEqual(asked(), [newestPage], "Check for updates now asks, and downloads nothing");
  await click("check-for-updates");
  assert.equal(settings().checkForUpdates, true);
  await later(25);
  assert.deepEqual(asked(), [], "turned on while the app runs, it counts from the next start");
  assert.equal(await act("smoke.timers.length"), 0, "no timer runs with the switch on either");
  await quit();
  console.log("[update] With the switch off the stand-in got no request until Check for updates now.");

  // ── An AppImage without Chromium's sandbox ──
  const linux = process.platform === "linux";
  const appImageWithout = { installed: true, args: ["--no-sandbox"], answers: ["Open the download page"] };
  for (const [what, options, tells] of /** @type {[string, Parameters<typeof start>[0], boolean][]} */ ([
    ["an AppImage with the sandbox", { installed: true }, false],
    ["another install with --no-sandbox", { args: ["--no-sandbox"] }, false],
    ["an AppImage without the sandbox", appImageWithout, linux],
    ["its next start", appImageWithout, false],
  ])) {
    const next = what === "its next start";
    if (!next) writeFileSync(join(profile, "desktop-settings.json"), JSON.stringify({ checkForUpdates: false }));
    await start(options);
    if (tells) {
      const { message, detail, buttons, defaultId } = await nextDialog();
      assert.equal(message, "Marinara Engine runs without the sandbox on this system");
      assert.match(detail, /The \.deb file from the download page keeps the sandbox/u);
      assert.deepEqual(buttons, ["Open the download page", "OK"]);
      assert.equal(defaultId, 1, "an Enter meant for the page picks OK");
      await until(() => act("smoke.opened.length > 0"), "the download page opens");
    } else {
      const loaded = "require('electron').BrowserWindow.getAllWindows().some((each) => !each.webContents.isLoading())";
      await until(() => act(loaded), "the window has its page");
      await sleep(1_000);
    }
    assert.deepEqual(await shown(), [], `${what}: nothing else is said`);
    assert.deepEqual(await act("smoke.opened"), tells ? [DOWNLOAD_PAGE] : [], what);
    assert.equal(settings().sandboxNoticeShown === true, linux && (tells || next), `${what}: whether it is recorded`);
    await quit();
  }
  console.log(`[update] The notice about the sandbox: ${linux ? "once, for the AppImage without it" : "never here"}.`);

  // ── The notice ──
  rmSync(join(profile, "desktop-settings.json"));
  asked();
  await start({ args: ["--hidden"] });
  await until(async () => (await entry("update")) !== null, "a hidden start puts the new version into the tray menu");
  await sleep(1_000);
  assert.deepEqual(await shown(), [], "a hidden start asks nothing");
  assert.deepEqual(asked(), [newestPage], "and downloads nothing");
  await quit();

  await start();
  const question = await nextDialog();
  assert.equal(question.message, available, "the window's first question is about the new version");
  assert.deepEqual(question.buttons, ["Open the download page", "Later"], "a copy that cannot replace itself");
  assert.equal(question.defaultId, 1, "an Enter meant for the page picks Later");
  assert.match(question.detail, /cannot replace itself/u);
  assert.equal(settings().updateAskedFor, newer, "the answer is saved");
  await quit();
  await start();
  await until(() => logged() >= 2, "the check at the next start");
  await sleep(500);
  assert.deepEqual(await shown(), [], "the same version is not asked about again");
  await quit();

  // The window is minimized before the answer comes.
  release("99.0.1", Buffer.from("newer still"));
  const newest = routes.get(newestPage);
  /** @type {import("node:http").ServerResponse[]} */
  const waiting = [];
  routes.set(newestPage, (response) => void waiting.push(response));
  await start();
  await until(() => waiting.length > 0, "the check at the start after that");
  await act("smoke.visible = false");
  for (const response of waiting) response.end(newest);
  await until(() => logged() >= 2, "the check gets its answer");
  await sleep(500);
  assert.deepEqual(await shown(), [], "nor is a new one asked about without a window");
  assert.equal((await entry("update")).label, "Update to Marinara Engine 99.0.1…");
  await act(
    "((window) => { smoke.visible = true; window.emit('show'); window.emit('show'); })(require('electron').BrowserWindow.getAllWindows()[0])",
  );
  assert.equal((await nextDialog()).message, "Marinara Engine 99.0.1 is available", "a question once the window shows");
  assert.deepEqual(await shown(), [], "and only one");
  await act('smoke.answers = ["Open the download page"]');
  await click("update");
  assert.equal((await nextDialog()).defaultId, 0, "the tray entry asks again");
  await until(() => act("smoke.opened.length > 0"), "the download page opens");
  assert.deepEqual(await act("smoke.opened"), [DOWNLOAD_PAGE]);
  assert.deepEqual([...new Set(asked())], [newestPage], "nothing was downloaded");
  await quit();
  console.log(
    "[update] One question for each version, only over a visible window, and nothing downloaded before a click.",
  );

  // ── A download that does not become an update ──
  // On Linux this is the new AppImage: a script that notes how it was started.
  const startedAs = join(scratch, "new-version-started.txt");
  const good =
    process.platform === "linux"
      ? Buffer.from(
          `#!/bin/sh\nprintf '%s\\n' "$0" "$@" > '${startedAs}.part'\nmv '${startedAs}.part' '${startedAs}'\n`,
        )
      : randomBytes(3_000_000);
  const { tagFile, file, name } = release(newer, good);
  const [leftover, own] = ["abc123", "notes"].map((end) => join(dirname(appImage), `.marinara-update-${end}`));
  for (const [folder, content] of [
    [leftover, "new.AppImage"],
    [own, "notes.txt"],
  ]) {
    mkdirSync(folder);
    writeFileSync(join(folder, content), "");
  }
  await start({ installed: true });
  await until(() => !existsSync(leftover), "a copy that an update left beside the AppImage is removed");
  assert.deepEqual(readdirSync(own), ["notes.txt"], "a folder with something else in it stays");
  rmSync(own, { recursive: true });
  assert.equal((await nextDialog()).buttons[0], "Install and restart");
  const { downloads } = ownHome;
  const pending = join(downloads, "pending");
  const beside = () => readdirSync(dirname(appImage)).filter((each) => each.startsWith("."));
  const install = async () => {
    await act('smoke.answers = ["Install and restart"]');
    await click("update");
    assert.equal((await nextDialog()).message, available);
  };
  /** The app is as it was: the same server, the tray entry back, the data folder free to move, no download left. */
  const untouched = async (/** @type {number} */ servers) => {
    assert.deepEqual(await shown(), [], "nothing else is said");
    assert.equal(await act("smoke.servers"), servers, "the server was not stopped");
    assert.ok(await serverUp());
    assert.equal((await entry("update")).label, `Update to Marinara Engine ${newer}…`);
    assert.equal((await entry("move-data-folder")).enabled, true);
    const left = existsSync(pending) ? readdirSync(pending) : [];
    assert.deepEqual([...left, ...beside()], [], "no download is left");
    assert.equal(readFileSync(appImage, "utf8"), "the old version");
  };
  const elsewhere = createServer((_request, response) => {
    elsewhereAsked += 1;
    response.writeHead(200, { "content-type": "application/octet-stream" }).end(good);
  });
  let elsewhereAsked = 0;
  elsewhere.listen(0, "127.0.0.1");
  await once(elsewhere, "listening");
  const other = `http://127.0.0.1:${/** @type {import("node:net").AddressInfo} */ (elsewhere.address()).port}`;
  for (const [what, set, sentence] of /** @type {[string, () => void, RegExp][]} */ ([
    ["a wrong hash", () => routes.set(file, randomBytes(good.length)), /did not match the file that was released/u],
    ["half a file", () => routes.set(file, good.subarray(0, good.length >> 1)), /did not match the file/u],
    ["no file", () => routes.delete(file), /has no update file for this app/u],
    ["no update file", () => routes.delete(tagFile), /has no update file for this app/u],
    ["garbage", () => routes.set(tagFile, "files: [}"), /update file could not be read/u],
    [
      "a file on another server",
      () => routes.set(tagFile, feedFile(newer, `${other}/${name}`, good)),
      /update file could not be read/u,
    ],
    [
      "another file name",
      () => routes.set(tagFile, feedFile(newer, name.replace(newer, "99.0.1"), good)),
      /update file could not be read/u,
    ],
    ["another version", () => routes.set(tagFile, feedFile("99.0.1", name, good)), /update file could not be read/u],
    [
      "no hash",
      () => routes.set(tagFile, feedFile(newer, name, good).replaceAll(/sha512: .*/gu, "sha512: ''")),
      /update file could not be read/u,
    ],
    [
      "a redirect to another server",
      () => routes.set(file, (response) => void response.writeHead(302, { location: `${other}/${name}` }).end()),
      /GitHub answered with an error/u,
    ],
  ])) {
    release(newer, good);
    set();
    await install();
    const dialog = await nextDialog();
    assert.equal(dialog.message, notUpdated, what);
    assert.match(dialog.detail, sentence, what);
    assert.match(dialog.detail, /You still have .*, and nothing in it was changed\.$/u);
    await untouched(1);
  }
  assert.equal(elsewhereAsked, 0, "no request reached another server");
  elsewhere.close();

  // Cancel, while GitHub does not answer.
  release(newer, good);
  let silent = false;
  routes.set(tagFile, () => void (silent = true));
  await install();
  await until(() => silent, "the update file is asked for");
  await act(`void require("electron").BrowserWindow.getAllWindows().forEach((window) =>
    window.webContents.executeJavaScript("document.getElementById('cancel')?.click()"))`);
  assert.match((await nextDialog()).detail, /^The download was cancelled\./u);
  await untouched(1);

  // Cancel, once the window shows how much has arrived.
  release(newer, good);
  /** @type {import("node:http").ServerResponse | null} */
  let half = null;
  routes.set(file, (response) => {
    half = response;
    response.writeHead(200, { "content-length": 5_000_000 });
    response.write(randomBytes(1_000_000));
    // electron-updater reports the progress once a second, when something arrives.
    const more = setInterval(() => response.write(randomBytes(1_000)), 200);
    response.on("close", () => clearInterval(more));
  });
  await install();
  await until(() => half !== null, "the download starts");
  assert.equal((await entry("update")).label, `Updating to Marinara Engine ${newer}`);
  for (const id of ["update", "check-now", "move-data-folder"]) {
    assert.equal((await entry(id)).enabled, false, `${id} waits for the update`);
  }
  await act("smoke.cancelAt = 'now'");
  const cancelled = await nextDialog();
  assert.equal(cancelled.message, notUpdated);
  assert.match(cancelled.detail, /^The download was cancelled\./u);
  assert.match(await act("smoke.progress"), /[\d.]+ [KM]B of 4\.8 MB downloaded/u, "the window showed the progress");
  await untouched(1);
  console.log("[update] A bad or cancelled download leaves the running app as it was, with a sentence that says why.");

  // ── The stop before an install ──
  release(newer, good);
  await click("move-data-folder");
  await until(() => act("smoke.pick !== null"), "the picker for the data folder is open");
  await install();
  const moving = await nextDialog();
  assert.equal(moving.message, notUpdated);
  assert.match(moving.detail, /moving the data folder/u);
  asked();
  await act("smoke.pick()");
  await untouched(1);

  await act("smoke.kill = true");
  await install();
  const killed = await nextDialog();
  assert.equal(killed.message, notUpdated);
  assert.match(killed.detail, /server did not stop cleanly/u, "a server that was killed");
  assert.equal(await act("smoke.servers"), 2, "the server runs again");
  assert.equal(readFileSync(appImage, "utf8"), "the old version");
  assert.deepEqual(beside(), []);
  let kept = 1;
  if (process.platform !== "win32") {
    // The disk refuses the last save: the server exits as after a clean stop, and only its own record tells.
    const storage = join(data, "storage");
    const folders = readdirSync(storage, { recursive: true, encoding: "utf8" });
    const messages = folders.find((path) => basename(path) === "messages");
    assert.ok(messages, `the store keeps the messages in a folder: ${folders.join(", ")}`);
    const locked = join(storage, messages);
    chmodSync(locked, 0o555);
    await act(`smoke.unlock = ${JSON.stringify(locked)}`);
    await api(`/chats/${chat.id}/messages`, { role: "user", content: "The disk refuses this one." });
    await install();
    const refused = await nextDialog();
    assert.match(refused.detail, /server did not stop cleanly/u, "a last save that the disk refused");
    assert.equal(await act("smoke.servers"), 3);
    await until(serverUp, "the server runs again");
    const left = (await api(`/chats/${chat.id}/messages`)).map((/** @type {any} */ { content }) => content);
    assert.equal(left[0], "Written before the update.", "what was saved before is there");
    kept = left.length;
  }
  console.log("[update] No install while the data folder moves, or after a stop that did not save everything.");

  // ── The install ──
  await api(`/chats/${chat.id}/messages`, { role: "user", content: "Saved by the stop before the install." });
  kept += 1;
  await install();
  await afterInstall(kept);
  await quit();

  // A server that cannot open the data, because a newer version wrote it: the update is what helps.
  const manifest = join(data, "storage", "manifest.json");
  const format = readFileSync(manifest, "utf8");
  writeFileSync(manifest, JSON.stringify({ ...JSON.parse(format), version: 9_999 }));
  writeFileSync(appImage, "the old version");
  rmSync(startedAs, { force: true });
  await start({ installed: true });
  assert.equal((await fetch(`${origin}/api/health`)).status, 503, "the server explains that it cannot open the data");
  await until(async () => (await entry("update")) !== null, "the check finds the new version there too");
  await install();
  await afterInstall(0);
  await quit();
  console.log("[update] The update starts after the server's clean stop, and the chat is there after it.");

  // ── Data that an update would delete ──
  // A server that has its store in the program's folder, which an update replaces, though its .env names no place there
  // any more.
  writeFileSync(manifest, format);
  const inProgram = join(dirname(packaged), "update-smoke-store");
  const env = readFileSync(join(data, ".env"), "utf8");
  const envNaming = (/** @type {string} */ store) => `${env}FILE_STORAGE_DIR=${store.replaceAll("\\", "/")}\n`;
  const offered = async () => {
    await until(async () => (await entry("update")) !== null, "the check finds the new version");
    asked();
  };
  writeFileSync(join(data, ".env"), envNaming(inProgram));
  try {
    await start({ installed: true });
    writeFileSync(join(data, ".env"), env);
    await offered();
    await install();
    await refusedFor(/is inside the app's own program folder/u);
    await quit();

    // The same, though the app never read a .env that names the folder: that one was there only while the server read it.
    await start({ installed: true });
    await offered();
    await act(`smoke.envForServer = ${JSON.stringify([join(data, ".env"), envNaming(inProgram)])}`);
    await restartServer();
    writeFileSync(join(data, ".env"), env);
    const hidden = await api("/chats", { name: "In the program's folder", mode: "conversation", characterIds: [] });
    await api(`/chats/${hidden.id}/messages`, { role: "user", content: "Only here." });
    const before = await settled(inProgram);
    assert.ok(before.size > 5, `the server has its store in ${inProgram}: ${[...before.keys()].join(", ")}`);
    await install();
    const dialog = await refusedFor(/is inside the app's own program folder/u);
    const store = realpathSync(inProgram);
    assert.ok(dialog.detail.startsWith(`${store} is inside`), `it names the folder ${store}: ${dialog.detail}`);
    assert.deepEqual(await settled(inProgram), before, "every file of the store is what it was");
    console.log(
      `[update] The .env named the folder only while the server read it. ${dialog.message}: ${dialog.detail}`,
    );

    // A server that does not say what it opened, as an older one, and one that never says it is ready.
    for (const ready of ["({ folders, ...message }) => message", "() => null"]) {
      await act(`void (smoke.ready = ${ready})`);
      await restartServer();
      await install();
      await refusedFor(/has not said where it keeps your data/u);
    }

    await act("void (smoke.ready = (message) => message)");
    await restartServer();

    // A link that leads nowhere counts by the place it names, where the server could still make something. One that
    // cannot be followed stops an update too, because the app cannot tell what is behind it.
    const byHandMade = join(data, "pictures");
    link(join(inProgram, "gone"), byHandMade);
    await install();
    const broken = await refusedFor(/is inside the app's own program folder/u);
    assert.ok(broken.detail.startsWith(`${byHandMade} is a link to ${join(inProgram, "gone")}, which`), broken.detail);
    unlinkSync(byHandMade);
    if (process.platform !== "win32") {
      const locked = join(scratch, "locked");
      mkdirSync(join(locked, "pictures"), { recursive: true });
      link(join(locked, "pictures"), byHandMade);
      chmodSync(locked, 0);
      try {
        // Also as the server starts: the reason goes away with the link, and the update below goes on in this same run.
        await restartServer();
        await install();
        const unread = await refusedFor(/could not see where every link in your data leads/u);
        assert.ok(unread.detail.includes(byHandMade), `it names the link: ${unread.detail}`);
        console.log(`[update] A link that cannot be followed. ${unread.message}: ${unread.detail}`);
      } finally {
        chmodSync(locked, 0o700);
      }
      unlinkSync(byHandMade);
    }

    // The report of the server that runs now counts: this one has everything outside, so the update goes on. So do links
    // to another disk, connected or not.
    const otherDisk = join(scratch, "other disk");
    mkdirSync(otherDisk);
    link(otherDisk, byHandMade);
    link(join(scratch, "not connected"), join(data, "videos"));
    writeFileSync(appImage, "the old version");
    rmSync(startedAs, { force: true });
    await install();
    await afterInstall(kept);
    await quit();
  } finally {
    rmSync(inProgram, { recursive: true, force: true, maxRetries: 10 });
  }
  for (const name of ["pictures", "videos"]) unlinkSync(join(data, name));
  console.log(
    "[update] No update while the server's data is in the program's own folder, or while it does not say where.",
  );

  // Links from the data into those folders. First one to the program's folder: from the store on Windows, with the chats
  // behind it. On macOS and Linux the server opens no store that has a link in it (hardenPrivateStorageTree).
  const backgrounds = join(data, "backgrounds");
  const linked = process.platform === "win32" ? join(data, "storage", "tables") : backgrounds;
  try {
    moveBehindLink(linked, inProgram);
    await start({ installed: true });
    await offered();
    const before = await settled(inProgram);
    assert.ok(before.size > 0, "there are files behind the link");
    await install();
    const { message, detail } = await refusedFor(/is inside the app's own program folder/u);
    assert.ok(detail.startsWith(`${linked} is a link to ${realpathSync.native(inProgram)}, which`), detail);
    assert.deepEqual(await settled(inProgram), before, "every file behind the link is what it was");
    await quit();
    unlinkSync(linked);
    cpSync(inProgram, linked, { recursive: true });
    console.log(`[update] The data has a link into the program's folder. ${message}: ${detail}`);
  } finally {
    rmSync(inProgram, { recursive: true, force: true, maxRetries: 10 });
  }
  // Then pictures, behind a link to the folder that the updater empties, and the app too once it has started.
  moveBehindLink(backgrounds, pending);
  const pictures = await settled(pending);
  assert.ok(pictures.size > 0, "there are pictures behind the link");
  await start({ installed: true });
  await offered();
  assert.deepEqual(await settled(pending), pictures, "a start leaves the pictures behind the link alone");
  await install();
  const { detail } = await refusedFor(/, where the app downloads updates and deletes files\. /u);
  assert.ok(detail.startsWith(`${backgrounds} is a link to ${realpathSync.native(pending)}, which`), detail);
  assert.deepEqual(await settled(pending), pictures, "every picture is what it was");
  await quit();
  unlinkSync(backgrounds);
  rmSync(pending, { recursive: true });
  console.log(`[update] The data has a link into the folder for downloads. ${detail}`);

  // The store in the folder for downloads, which someone put there by hand.
  mkdirSync(pending, { recursive: true });
  const inDownloads = join(pending, "update-smoke-store");
  writeFileSync(join(data, ".env"), envNaming(inDownloads));
  await start({ installed: true });
  await offered();
  const byHandThere = await settled(inDownloads);
  assert.ok(byHandThere.size > 5, `a start leaves the store alone: ${[...byHandThere.keys()].join(", ")}`);
  await install();
  await refusedFor(/, where the app downloads updates and deletes files\. /u);
  assert.deepEqual(await settled(inDownloads), byHandThere, "every file of the store is what it was");
  await quit();
  // The same folder once nothing uses it, as an old data folder that was moved out of there and kept.
  writeFileSync(join(data, ".env"), env);
  const unused = await settled(inDownloads);
  await start({ installed: true });
  await offered();
  await install();
  await refusedFor(/deletes files\. Move it to another place, or delete it/u);
  assert.deepEqual(await settled(inDownloads), unused, "a folder that is not in use stays too");
  await quit();
  rmSync(pending, { recursive: true });

  // Move data folder does not put it there.
  for (const to of [pending, join(downloads, "Marinara Engine Data")]) {
    const move = await launch({ args: [`--move-data-to=${to}`] });
    await until(async () => move.output().includes("[ERROR]") || (await serverUp()), "the app refuses the move");
    // The app waits for the inspector's connection before it exits.
    move.socket.close();
    const ended = await Promise.race([move.closed, sleep(20_000, "still running", { ref: false })]);
    assert.equal(ended, 2, `a move into ${to} is refused:\n${move.output()}`);
    assert.match(move.output(), /, where the app downloads updates and deletes files\. /u);
    assert.equal(existsSync(to), false, "nothing is made there");
    app = null;
  }
  assert.ok(existsSync(manifest), "the data is where it was");
  console.log(
    "[update] Data in the folder for downloads stays, stops an update, and Move data folder puts none there.",
  );

  /** Makes a link to a folder: a junction on Windows, which needs no administrator. */
  function link(/** @type {string} */ to, /** @type {string} */ at) {
    symlinkSync(to, at, "junction");
  }

  /** Moves a folder of the data to another place and leaves a link to it, as someone short of room does. */
  function moveBehindLink(/** @type {string} */ folder, /** @type {string} */ to) {
    cpSync(folder, to, { recursive: true });
    rmSync(folder, { recursive: true, maxRetries: 10 });
    link(to, folder);
  }

  /** Restarts the server the way Settings → Advanced does, and waits until the app heard that it is ready. */
  async function restartServer() {
    const readies = await act("smoke.readies");
    await api("/admin/restart", { confirm: true });
    await until(async () => (await act("smoke.readies")) > readies, "the server starts again");
  }

  /** The next dialog says that there is no update, for this reason, and nothing was downloaded. @param {RegExp} reason */
  async function refusedFor(reason) {
    const dialog = await nextDialog();
    assert.equal(dialog.message, notUpdated);
    assert.match(dialog.detail, reason);
    assert.deepEqual(asked(), [], "nothing is downloaded");
    return dialog;
  }

  /**
   * Every file of a store with the hash of its contents, once the server has written what it still had to: twice the
   * same, over more than the five seconds after which it writes its message index.
   */
  async function settled(/** @type {string} */ folder) {
    const read = () => {
      /** @type {Map<string, string>} */
      const files = new Map();
      for (const name of readdirSync(folder, { recursive: true, encoding: "utf8" }).sort()) {
        const path = join(folder, name);
        // A file that goes away meanwhile is one the server is still writing.
        if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) continue;
        files.set(name, createHash("sha256").update(readFileSync(path)).digest("hex"));
      }
      return files;
    };
    for (let last = read(); ;) {
      await sleep(6_000);
      const now = read();
      if (isDeepStrictEqual(now, last)) return now;
      last = now;
    }
  }

  /**
   * What each system does with the test's file. On Linux it is the new AppImage and starts, and the old app is started
   * again here. macOS's updater refuses it (the app is not signed), and Windows does not start it: the app says so and
   * its server comes back.
   * @param {number} messages What the chat has then; 0 when the server cannot open the data.
   */
  async function afterInstall(messages) {
    if (process.platform === "linux") {
      const { closed, socket } = /** @type {NonNullable<typeof app>} */ (app);
      const gone = sleep(60_000, "still running", { ref: false });
      // The app waits for the inspector's connection before it exits.
      await until(() => existsSync(appImage) && readFileSync(appImage).equals(good), "the new AppImage is in place");
      socket.close();
      assert.notEqual(await Promise.race([closed, gone]), "still running", "the old version ended");
      app = null;
      await until(() => existsSync(startedAs), "the new version started");
      const [started, ...args] = readFileSync(startedAs, "utf8").trim().split("\n");
      assert.equal(started, appImage, "under the old file's name");
      assert.ok(args.includes(`--user-data-dir=${profile}`), "with the old version's arguments");
      assert.deepEqual(beside(), [], "no copy is left beside it");
      if (messages === 0) return;
      await start();
    } else {
      const dialog = await nextDialog();
      assert.equal(dialog.message, notUpdated);
      assert.match(dialog.detail, /^The update failed: /u);
      console.log(`[update] ${process.platform} refused the test's file: ${dialog.detail}`);
      if (messages === 0) return;
      await until(serverUp, "the server runs again");
    }
    const contents = (await api(`/chats/${chat.id}/messages`)).map((/** @type {any} */ { content }) => content);
    assert.equal(contents.length, messages, `the chat has its ${messages} messages: ${contents.join(" | ")}`);
    assert.equal(contents[0], "Written before the update.");
    assert.equal(contents.at(-1), "Saved by the stop before the install.");
  }
  console.log("[update] Update smoke passed.");
} catch (error) {
  if (app) process.stderr.write(`${app.output()}\n`);
  throw error;
} finally {
  app?.child.kill("SIGKILL");
  feed.closeAllConnections();
  feed.close();
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
