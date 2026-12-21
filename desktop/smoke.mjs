// @ts-check
// The desktop app's smoke test. It starts the shell with a hidden window, a temporary data folder and a free port,
// waits for the client to render, checks /api/health, that a server-side Personal Extension runs in its OS sandbox on
// the app's Node and answers (macOS and Linux; Windows has no sandbox for them), that other sites open in the system
// browser, that a second copy hands over to the first and exits, and that the window follows an in-app restart onto a
// new PORT from .env. Then it proves that quitting keeps pending writes: it creates a chat and closes the window at
// once, while the store still holds the save in its debounce, starts the app again and reads the chat back. Last, a
// restart onto an unusable PORT must quit the app with its error. Exits non-zero on any failure.
//
// node smoke.mjs runs the checkout's build (pnpm build first). node smoke.mjs --packaged <executable> runs a packaged
// app (package.mjs) the same way, with its user-data folder in a temporary folder, and also checks that its native
// modules and local model runtimes load (native-modules.mjs), that the server offers to download Claude Code, which
// the app does not carry, and starts no download by itself, that on Windows and Linux the spell-checker keeps the
// system's language (on Linux the app runs in Italian, which has no Chromium language file in the app), that its
// data, .env and log are in that user-data folder, that the app starts
// while its log file cannot be opened, that a full log keeps taking lines until it can rotate, that the update check
// reports an install that is not a git checkout, that TLS files named by relative paths in its .env are read from the
// .env's folder by the server and by the window (when openssl can make a certificate), and that nothing inside the
// app's folder was created or changed. Put the packaged folder outside the repository, so a path into the checkout
// fails. The executable can be an AppImage: the app then starts through its launcher, and the files are read from a
// mount of it. Every start must keep Chromium's sandbox, which a launcher could turn off with --no-sandbox.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  appendFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { _electron as electron } from "playwright-core";

const desktop = import.meta.dirname;
const packagedAt = process.argv.indexOf("--packaged");
const packaged = packagedAt === -1 ? null : resolve(process.argv[packagedAt + 1] ?? "");
/** @type {string} Outside Electron, the electron package exports the path of its binary. */
const electronPath = packaged ?? createRequire(import.meta.url)("electron");
// An AppImage prints where it mounted itself and keeps the mount until it is stopped.
const appImageMount = packaged?.endsWith(".AppImage")
  ? spawn(packaged, ["--appimage-mount"], { stdio: ["ignore", "pipe", "inherit"] })
  : null;
// The packaged app's folder (the .app bundle on macOS, an AppImage's mount) and the resources folder that holds the
// Engine.
const appFolder = appImageMount
  ? String((await once(appImageMount.stdout, "data"))[0]).trim()
  : packaged
    ? process.platform === "darwin"
      ? resolve(packaged, "../../..")
      : dirname(packaged)
    : null;
const root = appFolder
  ? join(appFolder, ...(process.platform === "darwin" ? ["Contents", "Resources"] : ["resources"]))
  : join(desktop, "..");
for (const file of ["packages/server/dist/index.js", "packages/client/dist/index.html"]) {
  if (!existsSync(join(root, file))) {
    process.stderr.write(
      packaged
        ? `Missing ${file} in ${root}. Is ${packaged} a packaged Marinara Engine (node package.mjs)?\n`
        : `Missing ${file}. Build Marinara Engine first: pnpm build (in ${root})\n`,
    );
    appImageMount?.kill();
    process.exit(1);
  }
}

/** @returns {Promise<number>} */
const freePort = () =>
  new Promise((done, fail) => {
    const probe = createServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => done(typeof address === "object" && address ? address.port : 0));
    });
  });

const scratch = mkdtempSync(join(tmpdir(), "marinara-desktop-smoke-"));
const profile = join(scratch, "profile");
let origin = `http://127.0.0.1:${await freePort()}`;
// A packaged app keeps its data and .env in its user-data folder; the checkout's build gets them from the environment.
const dataDir = join(packaged ? profile : scratch, "data");
const envFile = packaged ? join(dataDir, ".env") : join(scratch, ".env");
// A packaged app's log, which becomes server.log.1 at main.mjs's LOG_LIMIT_BYTES.
const logFile = join(dataDir, "logs", "server.log");
const LOG_LIMIT_BYTES = 10 * 1024 * 1024;
// PORT comes from the .env file, not the environment: the in-app restart below changes it.
mkdirSync(dataDir, { recursive: true });
writeFileSync(envFile, `PORT=${new URL(origin).port}\n`);
// TLS comes from the .env file only: the packaged run turns it on there.
const {
  PORT: _port,
  DATA_DIR: _dataDir,
  MARINARA_ENV_FILE: _envFile,
  SSL_CERT: _sslCert,
  SSL_KEY: _sslKey,
  ...inherited
} = process.env;
const env = {
  ...inherited,
  // A packaged app carries no Claude Code: the computer's own one stays out of the test, so it shows what the app
  // does on a computer without one. On Linux it runs in Italian, a language it carries no Chromium language file for.
  ...(packaged
    ? {
        LOG_LEVEL: "info",
        CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI: "false",
        ...(process.platform === "linux" ? { LANGUAGE: "it", LANG: "it_IT.UTF-8" } : {}),
      }
    : { DATA_DIR: dataDir, MARINARA_ENV_FILE: envFile }),
  HOST: "127.0.0.1",
  AUTO_CREATE_DEFAULT_CONNECTION: "false",
  // The first step of the gate that lets this test add a Personal Extension (runServerExtension).
  ENABLE_EXTERNAL_EXTENSIONS: "true",
  // A notices lookup still waiting on DNS holds the server's exit (#8947).
  MARINARA_NOTICES_ENABLED: "false",
  UPDATES_APPLY_DISABLED: "true",
};

const appArgs = [...(packaged ? [] : [desktop]), "--hidden", `--user-data-dir=${profile}`];
// Run outside the checkout, so a packaged app that reaches into it fails.
const appCwd = packaged ? scratch : desktop;

/**
 * Every file and folder below a folder, with each file's size and modification time, to tell whether anything inside
 * it changed. Links are not followed.
 * @param {string} folder
 * @param {Map<string, string>} [entries]
 */
function snapshot(folder, entries = new Map()) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) snapshot(path, entries.set(path, "folder"));
    else {
      const stat = lstatSync(path);
      entries.set(path, `${stat.size} ${stat.mtimeMs}`);
    }
  }
  return entries;
}
const appFolderBefore = appFolder ? snapshot(appFolder) : null;
/** @type {import("playwright-core").ElectronApplication | undefined} */
let app;
/** The app's output (its server's log too), shown when a step fails. */
let output = "";
/** @type {Promise<number | null>} */
let exited = Promise.resolve(null);

/** Starts the app and waits until its window shows the rendered client; returns the window's page. */
async function launch() {
  output = "";
  app = await electron.launch({
    executablePath: electronPath,
    args: appArgs,
    cwd: appCwd,
    env,
    // Without it Playwright adds --no-sandbox on Linux; the app runs with Chromium's sandbox, as it does normally.
    chromiumSandbox: true,
    timeout: 120_000,
  });
  const child = app.process();
  for (const stream of [child.stdout, child.stderr]) stream?.on("data", (chunk) => (output += chunk));
  // "close", not "exit": it comes after the app's output has been read to the end.
  exited = new Promise((done) => child.once("close", (code) => done(code)));
  const page = await app.firstWindow({ timeout: 120_000 });
  assert.equal(new URL(page.url()).origin, origin, "the window shows the server's own address");
  // A hidden window gets no animation frames, so poll on a timer.
  await page.waitForFunction(() => (document.getElementById("root")?.childElementCount ?? 0) > 0, null, {
    polling: 250,
    timeout: 120_000,
  });
  assert.equal(
    await app.evaluate(({ app: shell }) => shell.commandLine.hasSwitch("no-sandbox")),
    false,
    "the window runs in Chromium's sandbox (the app did not start with --no-sandbox)",
  );
  return page;
}

/** Closes the window the way a person does, and waits until the app and its server have exited. */
async function closeWindow() {
  await app?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close()).catch(() => undefined);
  const code = await Promise.race([exited, sleep(20_000, "still running")]);
  assert.equal(code, 0, "the app exits with 0 once its server has shut down gracefully");
  app = undefined;
  await assert.rejects(fetch(`${origin}/api/health`), "no server is left on the port");
}

const headers = { "content-type": "application/json", "x-marinara-csrf": "1" };

/**
 * Restarts the server the way Settings → Advanced does, from the window's page, which also reaches a server on TLS
 * with a certificate only the window trusts.
 * @param {import("playwright-core").Page} page
 */
async function restartInApp(page) {
  const restart = await page.evaluate(async (requestHeaders) => {
    const response = await fetch("/api/admin/restart", {
      method: "POST",
      headers: requestHeaders,
      body: JSON.stringify({ confirm: true }),
    });
    return { status: response.status, text: await response.text() };
  }, headers);
  assert.equal(restart.status, 202, `the in-app restart answered ${restart.status}: ${restart.text}`);
}

/**
 * Sends one request to the server's API and returns its JSON answer, failing on an error status.
 * @param {string} path
 * @param {string} [method]
 * @param {unknown} [body]
 * @returns {Promise<any>}
 */
async function api(path, method = "GET", body = undefined) {
  const response = await fetch(`${origin}/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.ok(response.ok, `${method} ${path} answered ${response.status}: ${await response.clone().text()}`);
  return response.json();
}

const EXTENSION_NAME = "Desktop smoke extension";
// It asks the server for a value through its storage, then logs it with what it found about the process it runs in.
const EXTENSION_SOURCE = `
  const host = globalThis.constructor.constructor("return process")();
  const saved = await marinara.storage.patch({ asked: 6 * 7 });
  let envReadable = true;
  try { host.getBuiltinModule("node:fs").readFileSync(${JSON.stringify(envFile)}); } catch { envReadable = false; }
  marinara.log.warn("desktop smoke answer", {
    answer: saved.asked,
    electron: typeof host.versions.electron,
    permissionModel: typeof host.permission?.has,
    envReadable,
  });
`;

/**
 * Adds and approves a server-side Personal Extension, the way a person does after turning on External Extensions,
 * and waits for its answer in the server console (Settings → Advanced). It must run on the app's own Node in its OS
 * sandbox: Electron's Node, Node's permission model on, and the .env out of reach. Windows has no sandbox for them.
 */
async function runServerExtension() {
  const policy = await api("/personal-extensions/policy");
  if (process.platform === "win32") {
    assert.equal(policy.serverSandboxAvailable, false, "Windows has no sandbox for server-side extensions");
    console.log("[smoke] Skipped the server-side Personal Extension: Windows has no sandbox for them.");
    return;
  }
  assert.ok(policy.serverSandboxAvailable, `the extension sandbox is unavailable: ${policy.serverSandboxReason}`);
  await api("/personal-extensions/policy/external", "PATCH", { enabled: true });
  const draft = await api("/personal-extensions", "POST", {
    name: EXTENSION_NAME,
    runtime: "server",
    serverJs: EXTENSION_SOURCE,
  });
  const approved = await api(`/personal-extensions/${draft.id}/approve`, "POST", {
    contentHash: draft.contentHash,
    acknowledgeSandboxedCode: true,
  });
  assert.equal(approved.serverStatus, "running", `the extension did not start: ${approved.serverError}`);
  let answer;
  for (let waited = 0; answer === undefined && waited < 15_000; waited += 250) {
    const { entries } = await api("/admin/logs");
    answer = entries.find((/** @type {any} */ entry) => entry.fields?.extensionName === EXTENSION_NAME)?.fields.args[1];
    if (answer === undefined) await sleep(250);
  }
  assert.deepEqual(
    answer,
    { answer: 42, electron: "string", permissionModel: "function", envReadable: false },
    "the extension ran on Electron's Node in its sandbox and answered",
  );
  console.log("[smoke] A server-side Personal Extension ran in its sandbox on the app's Node and answered.");
}

/**
 * Turns on TLS with relative paths in the packaged app's .env and restarts. The server must read the files from the
 * .env's folder, and the window must trust the same certificate (desktop/main.mjs), or the page never renders. The
 * certificate comes from openssl; without it the step is skipped.
 * @param {import("playwright-core").Page} page
 */
async function useTlsFromRelativePaths(page) {
  const tls = join(dataDir, "tls");
  mkdirSync(tls, { recursive: true });
  const request = ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1"];
  const made = spawnSync("openssl", [...request, "-keyout", join(tls, "key.pem"), "-out", join(tls, "cert.pem")], {
    encoding: "utf8",
    timeout: 60_000,
  });
  if (made.error || made.status !== 0) {
    console.log(`[smoke] Skipped TLS from relative paths: openssl failed. ${made.error ?? made.stderr}`);
    return;
  }
  const tlsPort = await freePort();
  writeFileSync(envFile, `PORT=${tlsPort}\nSSL_CERT=tls/cert.pem\nSSL_KEY=tls/key.pem\n`);
  await restartInApp(page);
  origin = `https://127.0.0.1:${tlsPort}`;
  for (let waited = 0; new URL(page.url()).origin !== origin && waited < 60_000; waited += 250) await sleep(250);
  assert.equal(new URL(page.url()).origin, origin, "the window follows the server onto TLS");
  await page.waitForFunction(() => (document.getElementById("root")?.childElementCount ?? 0) > 0, null, {
    polling: 250,
    timeout: 60_000,
  });
  const health = await page.evaluate(async () => (await fetch("/api/health")).status);
  assert.equal(health, 200, "the server answers on TLS");
  console.log(
    "[smoke] TLS files named relative to the .env's folder: the server serves them and the window trusts them.",
  );
}

try {
  if (packaged) {
    const check = spawnSync(packaged, [join(desktop, "native-modules.mjs"), root], {
      cwd: appCwd,
      env: { ...env, ELECTRON_RUN_AS_NODE: "1" },
      encoding: "utf8",
      timeout: 180_000,
    });
    process.stdout.write(check.stdout ?? "");
    assert.equal(check.status, 0, `native modules failed to load:\n${check.stderr}${check.error ?? ""}`);
    console.log("[smoke] The server's native modules load on the packaged app's Node.");
  }

  // A log file that cannot be opened (a folder in its place) must not keep the packaged app from starting.
  if (packaged) mkdirSync(logFile, { recursive: true });
  const page = await launch();
  const health = await fetch(`${origin}/api/health`);
  assert.equal(health.status, 200);
  assert.equal(/** @type {{ status?: string }} */ (await health.json()).status, "ok");
  console.log(`[smoke] The window rendered the client from ${origin} and /api/health answered ok.`);
  await runServerExtension();

  if (packaged) {
    // The server offers to download Claude Code, with its size and checked against the hash its build wrote, and
    // starts no download by itself: only a person's test or message does (checked again at the end).
    const claudeCode = await api("/connections/claude-code");
    assert.equal(claudeCode.state, "missing", `Claude Code: ${JSON.stringify(claudeCode)}`);
    assert.ok(claudeCode.sizeBytes > 0, "the server knows the download's size");
    console.log("[smoke] The app carries no Claude Code; the server offers to download it and has not started.");
  }

  if (packaged && process.platform !== "darwin") {
    // Chromium runs in English where the app has no language file for the system's language (on Linux, Italian), and
    // the spell-checker keeps the system's language (main.mjs).
    const languages = await app?.evaluate(({ app: shell, session }) => ({
      locale: shell.getLocale(),
      system: shell.getPreferredSystemLanguages()[0] ?? "",
      spelling: session.defaultSession.getSpellCheckerLanguages(),
    }));
    const base = (/** @type {string} */ code) => code.toLowerCase().split(/[-_]/u)[0];
    if (process.platform === "linux") {
      assert.equal(base(languages?.system ?? ""), "it", `the system's language is Italian: ${languages?.system}`);
      assert.equal(base(languages?.locale ?? ""), "en", `Chromium runs in English: ${languages?.locale}`);
    }
    assert.equal(
      base(languages?.spelling[0] ?? ""),
      base(languages?.system ?? ""),
      `the spell-checker checks ${languages?.system}: ${languages?.spelling}`,
    );
    console.log(`[smoke] Chromium runs in ${languages?.locale}; the spell-checker checks ${languages?.spelling}.`);
  }

  if (packaged) {
    // From here the app's lines reach the log file again (checked at the end).
    rmSync(logFile, { recursive: true, maxRetries: 10 });
    // A failed GitHub lookup answers 502 with the same install fields.
    const updates = /** @type {{ installType?: string, applyUnavailableReason?: string }} */ (
      await (await fetch(`${origin}/api/updates/check`)).json()
    );
    assert.equal(updates.installType, "standalone", "the packaged app is not a git install");
    assert.equal(updates.applyUnavailableReason, "unsupported-install", "it cannot update itself yet");
    console.log("[smoke] The update check reports an install that is not a git checkout.");
  }

  // The listener is in place before the second copy starts.
  await app?.evaluate(({ app: shell }) => {
    /** @type {any} */ (globalThis).handedOver = new Promise((done) => shell.once("second-instance", () => done(true)));
  });
  const second = spawn(electronPath, appArgs, { cwd: appCwd, env, stdio: "ignore" });
  const secondCode = await Promise.race([
    new Promise((done) => second.once("exit", done)),
    sleep(30_000, "still running"),
  ]);
  if (secondCode === "still running") second.kill("SIGKILL");
  assert.equal(secondCode, 0, "a second copy exits at once");
  const handedOver = await Promise.race([
    app?.evaluate(() => /** @type {any} */ (globalThis).handedOver),
    sleep(10_000, "no word"),
  ]);
  assert.equal(handedOver, true, "the first copy heard from the second");
  assert.equal((await fetch(`${origin}/api/health`)).status, 200, "the first copy's server still answers");
  console.log("[smoke] A second copy handed over to the open one and exited.");

  // A new window and a link to another site go to the system browser (recorded here, not opened); the window stays.
  await app?.evaluate(({ shell }) => {
    /** @type {string[]} */
    const opened = [];
    /** @type {any} */ (globalThis).openedOutside = opened;
    shell.openExternal = async (url) => void opened.push(url);
  });
  await page.evaluate(() => {
    window.open("https://example.org/new-window");
    location.href = "https://example.com/elsewhere";
  });
  /** @type {string[]} */
  let opened = [];
  for (let waited = 0; opened.length < 2 && waited < 10_000; waited += 100) {
    await sleep(100);
    opened = (await app?.evaluate(() => /** @type {any} */ (globalThis).openedOutside)) ?? [];
  }
  assert.deepEqual(opened.sort(), ["https://example.com/elsewhere", "https://example.org/new-window"]);
  assert.equal(new URL(page.url()).origin, origin, "the window stays on the server's address");
  assert.equal(app?.windows().length, 1, "no second window opened");
  console.log("[smoke] Another site and a new window went to the system browser; the window stayed on the app.");

  // PORT changes in .env, then an in-app restart: the server comes back on the new port and the window follows it.
  const before = origin;
  const newPort = await freePort();
  writeFileSync(envFile, `PORT=${newPort}\n`);
  await restartInApp(page);
  origin = `http://127.0.0.1:${newPort}`;
  for (let waited = 0; new URL(page.url()).origin !== origin && waited < 60_000; waited += 250) await sleep(250);
  assert.equal(new URL(page.url()).origin, origin, "the window follows the server to its new port");
  assert.equal((await fetch(`${origin}/api/health`)).status, 200, "the restarted server answers on the new port");
  await assert.rejects(fetch(`${before}/api/health`), "nothing is left on the old port");
  console.log("[smoke] After PORT changed and an in-app restart, the window followed the server to the new port.");

  const created = await fetch(`${origin}/api/chats`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name: "Desktop smoke chat", mode: "conversation", characterIds: [] }),
  });
  assert.ok(created.ok, `creating a chat answered ${created.status}: ${await created.clone().text()}`);
  const { id } = /** @type {{ id: string }} */ (await created.json());
  // At once: the store writes a change 750 ms after it, so the save is still pending when the quit starts.
  await closeWindow();
  console.log("[smoke] Closed the window right after creating a chat; the app and its server exited cleanly.");

  // A full log whose rotation fails (a folder in server.log.1's place) keeps taking lines, and rotates once it can.
  if (packaged) {
    appendFileSync(logFile, Buffer.alloc(LOG_LIMIT_BYTES, "\n"));
    mkdirSync(`${logFile}.1`);
  }
  const reopened = await launch();
  const reread = await fetch(`${origin}/api/chats/${id}`, { headers });
  assert.equal(reread.status, 200, "the chat made before the quit is still there after a new start");
  assert.equal(/** @type {{ name?: string }} */ (await reread.json()).name, "Desktop smoke chat");
  console.log("[smoke] After a new start the chat was still there.");
  if (packaged) rmSync(`${logFile}.1`, { recursive: true, maxRetries: 10 });

  if (packaged) await useTlsFromRelativePaths(reopened);

  // A restart onto a PORT that cannot be used: the app says so and quits instead of staying open without a server.
  writeFileSync(envFile, "PORT=65536\n");
  await restartInApp(reopened);
  const code = await Promise.race([exited, sleep(20_000, "still running")]);
  assert.equal(code, 1, "the app quits with 1 when a restart finds an unusable PORT");
  assert.match(output, /PORT 65536 do not make a valid address/u);
  app = undefined;
  console.log("[smoke] A restart onto an unusable PORT was reported and the app quit.");

  if (appFolder && appFolderBefore) {
    const storage = join(dataDir, "storage");
    assert.ok(existsSync(storage) && readdirSync(storage).length > 0, `the data is in ${dataDir}`);
    assert.ok(existsSync(envFile), `the .env is in ${dataDir}`);
    assert.ok(!existsSync(join(dataDir, "sidecar-runtime", "claude-code")), "nothing started a Claude Code download");
    const rotated = `${logFile}.1`;
    assert.ok(existsSync(rotated) && lstatSync(rotated).isFile(), "the full log became server.log.1");
    const logFiles = [rotated, logFile].filter((file) => existsSync(file));
    // This test made the logs folder, with the usual permissions, before the app's first start.
    if (process.platform !== "win32") {
      for (const path of [dirname(logFile), ...logFiles]) {
        assert.equal(lstatSync(path).mode & 0o077, 0, `${path} is private to its owner`);
      }
    }
    const log = logFiles.map((file) => readFileSync(file, "utf8")).join("");
    assert.match(log, /"bootId"/u, "the server's own lines reach the log file");
    assert.match(log, /PORT 65536 do not make a valid address/u, "the app's own messages reach the log file");
    const after = snapshot(appFolder);
    const changed = [...new Set([...appFolderBefore.keys(), ...after.keys()])].filter(
      (path) => appFolderBefore.get(path) !== after.get(path),
    );
    assert.deepEqual(changed, [], "nothing inside the app's folder was created, changed or removed");
    console.log(`[smoke] The data, .env and log are in ${profile}, and the app's folder is unchanged.`);
  }
  console.log("[smoke] Desktop smoke passed.");
} catch (error) {
  process.exitCode = 1;
  console.error(error);
  console.error(`[smoke] The app's output:\n${output}`);
} finally {
  if (app) {
    const closing = app.close().catch(() => undefined);
    if ((await Promise.race([closing, sleep(20_000, "still running")])) === "still running")
      app.process().kill("SIGKILL");
  }
  appImageMount?.kill();
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  // Playwright's connection can keep this process alive after a failure.
  process.exit();
}
