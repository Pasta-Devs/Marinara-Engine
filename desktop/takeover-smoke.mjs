// @ts-check
// The installed app's first run on a packaged app (take-over.mjs, README "First run"): node takeover-smoke.mjs
// <executable>. Only a packaged app has a first run, so this runs on the packaged folder (the Desktop Shell workflow)
// and on the installed app (install-smoke.mjs). Each case starts the app with a user-data folder of its own.
//
// Two old installs are made by running the packaged server as a checkout's server would, through the API: a character
// with an avatar, a persona, a chat with messages, a background and a connection whose API key goes to a stand-in
// provider. One keeps its encryption key in the data folder's key file, the other as ENCRYPTION_KEY in its .env with
// its data folder named by a relative DATA_DIR. After each takeover the app's server must give all of it back, the API
// key included (the stand-in provider receives it), and in every case the old install's folder must be the same file
// by file, contents included, before and after. Every start loads a stub through the inspector before the app's first
// line, which keeps every window hidden. The cases:
// - the dialogs, answered by the stub: Start fresh, then a second start with data that asks nothing; a folder with no data refused, then a copy
//   cancelled from the progress window part-way, which leaves nothing behind, then the whole copy with its notice. The
//   old install there has links out of its data folder, which are left out;
// - --take-over-from: the install with ENCRYPTION_KEY and a relative DATA_DIR; then a DATA_DIR line added to the app's
//   .env, which must not move the data at the reload (a backup made after it lands in the app's data folder) nor at a
//   new start, with a line in the log both times;
// - refused, with nothing copied: no data, a newer storage format, the old server running (its writer lease), an Engine
//   answering on the old install's address, over HTTP and over TLS with its own certificate (skipped without
//   openssl), the app's data folder inside the old one, and not enough room (a sparse file; skipped where the disk
//   cannot make one);
// - an older storage format, taken and brought up to date in the copy while the old folder keeps its format;
// - the app killed part-way through a copy: no half copy in the data folder, and the next start removes the leftover.
//
// Then the same data moves to another folder (move-data.mjs, README "Moving the data folder"). The stub compares the
// folders in the app's own process when a server stops and before the next one starts, so the bytes are read before a
// server changes them. The cases:
// - the tray menu and its dialogs: the current folder refused, a move cancelled from the progress window part-way, then
//   a move into the new folder the app offers in one that is not empty, answered Yes: the data is there byte for byte,
//   links and paths into the old folder point into the new one, the old folder is gone, what its links pointed to is
//   not, and the next start uses the new folder;
// - --move-data-to answered no, with the store outside the data folder: the old folder is unchanged and the store stays;
// - a store behind a link in the data folder, answered yes: the store stays, and the old folder goes;
// - the app killed part-way through the copy: the old folder is unchanged and in force, and the next start removes the
//   copy;
// - every refusal, with nothing copied;
// - a server that does not start on the new folder: the app goes back to the old one, and the copy stays;
// - the app killed once the copy is in place, before the server started on it: the old folder is in force;
// - a question left open after each of two moves: a third move answers for its own folder only, and the next start asks
//   about both old folders; one that cannot all be removed says what is left, one that was written to after the copy
//   says so, and one with a store that another computer may have open stays;
// - a remembered folder that is not there, or is empty: nothing is made at its path, whatever the person chooses.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import {
  appendFileSync,
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { parseEnv } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";

const packaged = resolve(process.argv[2] ?? "");
const appFolder = process.platform === "darwin" ? resolve(packaged, "../../..") : dirname(packaged);
const root = join(appFolder, ...(process.platform === "darwin" ? ["Contents", "Resources"] : ["resources"]));
if (!existsSync(join(root, "packages/server/dist/index.js")) || !existsSync(join(root, "storage-format.json"))) {
  process.stderr.write(
    `${packaged} is not a packaged Marinara Engine (node package.mjs). Usage: node takeover-smoke.mjs <executable>\n`,
  );
  process.exit(1);
}
const knownFormat = /** @type {number} */ (
  JSON.parse(readFileSync(join(root, "storage-format.json"), "utf8")).storageFormat
);
// With its links resolved, as the app sees its user-data folder (macOS's temporary folder is under a link, /var).
const scratch = realpathSync(mkdtempSync(join(tmpdir(), "marinara-takeover-smoke-")));
const icon = readFileSync(join(root, "packages/client/dist/icon-512.png"));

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

const {
  PORT: _port,
  HOST: _host,
  DATA_DIR: _dataDir,
  MARINARA_ENV_FILE: _envFile,
  FILE_STORAGE_DIR: _storageDir,
  MARINARA_FILE_STORAGE_DIR: _storageDirAlias,
  SSL_CERT: _sslCert,
  SSL_KEY: _sslKey,
  ENCRYPTION_KEY: _key,
  ...inherited
} = process.env;
const env = {
  ...inherited,
  HOST: "127.0.0.1",
  LOG_LEVEL: "info",
  AUTO_CREATE_DEFAULT_CONNECTION: "false",
  MARINARA_NOTICES_ENABLED: "false",
  UPDATES_APPLY_DISABLED: "true",
  MODEL_CATALOG_REFRESH: "false",
  CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI: "false",
};
const headers = { "content-type": "application/json", "x-marinara-csrf": "1" };

/**
 * One request to a server's API, failing on an error status.
 * @param {string} origin
 * @param {string} path
 * @param {string} [method]
 * @param {unknown} [body]
 * @returns {Promise<any>}
 */
async function api(origin, path, method = "GET", body = undefined) {
  const response = await request(`${origin}/api${path}`, {
    method,
    headers: body instanceof FormData ? { "x-marinara-csrf": "1" } : headers,
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
  });
  assert.ok(response.ok, `${method} ${path} answered ${response.status}: ${await response.clone().text()}`);
  return response.json();
}

/**
 * fetch, sent again once when it went out on a kept-alive connection that a stopped server had closed: the app's
 * server can listen on the port an old install's server used (PORT comes with the settings).
 * @param {string | URL} url
 * @param {RequestInit} [init]
 */
async function request(url, init) {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (/** @type {any} */ (error)?.cause?.code !== "UND_ERR_SOCKET") throw error;
    return fetch(url, init);
  }
}

/** Waits until a server answers its health check. @param {string} origin */
async function answers(origin, timeout = 120_000) {
  for (const until = Date.now() + timeout; Date.now() < until;) {
    const status = await fetch(`${origin}/api/health`).then(
      (response) => response.status,
      () => 0,
    );
    if (status === 200) return;
    await sleep(250);
  }
  assert.fail(`nothing answered on ${origin}`);
}

// A stand-in for an AI provider: it lists one model and keeps the API key each request brings.
/** @type {string[]} */
const keysSeen = [];
const provider = createHttpServer((request, response) => {
  keysSeen.push(String(request.headers.authorization ?? ""));
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify({ object: "list", data: [{ id: "smoke-model", object: "model" }] }));
});
provider.listen(0, "127.0.0.1");
await once(provider, "listening");
const providerAddress = provider.address();
const providerUrl = `http://127.0.0.1:${typeof providerAddress === "object" && providerAddress ? providerAddress.port : 0}/v1`;

/**
 * An old install as a checkout: its root .env, packages/server and a data folder.
 * @param {string} name
 * @param {(port: number) => string} envText
 * @param {string} [dataDir] the data folder, packages/server/data by default
 */
async function makeCheckout(name, envText, dataDir) {
  const checkout = join(scratch, name);
  mkdirSync(join(checkout, "packages", "server"), { recursive: true });
  writeFileSync(join(checkout, "package.json"), '{ "name": "marinara-engine", "private": true }\n');
  writeFileSync(join(checkout, "packages", "server", "package.json"), '{ "name": "@marinara-engine/server" }\n');
  const port = await freePort();
  writeFileSync(join(checkout, ".env"), envText(port));
  return { checkout, port, dataDir: dataDir ?? join(checkout, "packages", "server", "data") };
}

/**
 * Runs the packaged server on an old install's data and settings, as its own launcher would, and fills it through the
 * API. Returns the running server and what it made.
 * @param {{ checkout: string, port: number, dataDir: string }} old
 */
async function seed(old) {
  const origin = `http://127.0.0.1:${old.port}`;
  let output = "";
  const server = spawn(packaged, [join(root, "packages/server/dist/index.js")], {
    cwd: join(old.checkout, "packages", "server"),
    env: {
      ...env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      // Like the app's own server: no git reads or Windows shortcut work in a folder that is not a real checkout.
      MARINARA_PACKAGED_APP: "true",
      DATA_DIR: old.dataDir,
      MARINARA_ENV_FILE: join(old.checkout, ".env"),
    },
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  });
  for (const stream of [server.stdout, server.stderr]) stream?.on("data", (chunk) => (output += chunk));
  const exited = once(server, "close");
  try {
    await Promise.race([answers(origin), exited.then(() => assert.fail(`the old server stopped:\n${output}`))]);
    return { server, exited, output: () => output, made: await fill(origin) };
  } catch (error) {
    server.kill("SIGKILL");
    throw error;
  }
}

/** Fills an old install through its server's API: what allThere reads back. @param {string} origin */
async function fill(origin) {
  const character = await api(origin, "/characters", "POST", { data: { name: "Smoke Alice", first_mes: "Hello." } });
  await api(origin, `/characters/${character.id}/avatar`, "POST", {
    avatar: `data:image/png;base64,${icon.toString("base64")}`,
  });
  const persona = await api(origin, "/characters", "POST", { library: "persona", data: { name: "Smoke Persona" } });
  const chat = await api(origin, "/chats", "POST", {
    name: "Smoke chat",
    mode: "conversation",
    characterIds: [character.id],
  });
  for (const content of ["The first message.", "The second message."]) {
    await api(origin, `/chats/${chat.id}/messages`, "POST", { role: "user", content });
  }
  const form = new FormData();
  form.append("file", new Blob([icon], { type: "image/png" }), "smoke-background.png");
  await api(origin, "/backgrounds/upload", "POST", form);
  const apiKey = `sk-smoke-${randomBytes(12).toString("hex")}`;
  const connection = await api(origin, "/connections", "POST", {
    name: "Smoke connection",
    provider: "custom",
    baseUrl: providerUrl,
    apiKey,
    model: "smoke-model",
  });
  return {
    character: /** @type {string} */ (character.id),
    persona: /** @type {string} */ (persona.id),
    chat: /** @type {string} */ (chat.id),
    connection: /** @type {string} */ (connection.id),
    apiKey,
  };
}

/** @typedef {Awaited<ReturnType<typeof seed>>["made"]} Made */

/** Stops a seeding server the way the app stops its own, so it writes its saves and lets go of its lease. */
async function stopSeedServer(/** @type {Awaited<ReturnType<typeof seed>>} */ seeded) {
  seeded.server.send({ type: "marinara:stop" });
  if ((await Promise.race([seeded.exited, sleep(20_000, "still running")])) === "still running") {
    seeded.server.kill("SIGKILL");
    assert.fail(`the old server did not stop:\n${seeded.output()}`);
  }
}

/**
 * Every file, link and folder below a folder, files with their size, time and a digest of their bytes, to tell whether
 * anything in it changed.
 * @param {string} top
 * @param {(path: string) => boolean} [leaveOut] relative paths not compared
 */
function contents(top, leaveOut = () => false, at = top, /** @type {Map<string, string>} */ entries = new Map()) {
  for (const entry of readdirSync(at, { withFileTypes: true })) {
    const path = join(at, entry.name);
    const name = relative(top, path);
    if (leaveOut(name)) continue;
    const stats = lstatSync(path);
    if (stats.isSymbolicLink()) entries.set(name, `link to ${readlinkSync(path)}`);
    else if (stats.isDirectory()) contents(top, leaveOut, path, entries.set(name, "folder"));
    else {
      // The sparse file of the room check is too large to read: its size and time tell whether it changed.
      const digest = stats.size > 2 ** 26 ? "" : createHash("sha256").update(readFileSync(path)).digest("hex");
      entries.set(name, `${stats.size} ${stats.mtimeMs} ${stats.mode} ${digest}`);
    }
  }
  return entries;
}

/**
 * Copies an old install for another case, without its links: on Windows a copy follows the junctions the server makes to
 * its own packages, which made thousands of files.
 * @param {string} from
 * @param {string} to
 */
function copyInstall(from, to) {
  cpSync(from, to, { recursive: true, filter: (source) => !lstatSync(source).isSymbolicLink() });
}

/** @param {Map<string, string>} before @param {Map<string, string>} after @param {string} what */
function unchanged(before, after, what) {
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((key) => before.get(key) !== after.get(key));
  assert.deepEqual(changed, [], `${what}: nothing in the old install was created, changed or removed`);
}

/** A user-data folder for one case, with the app's .env naming a free port unless `port` is false. */
async function profileFor(/** @type {string} */ name, { port = true } = {}) {
  const profile = join(scratch, `profile-${name}`);
  const data = join(profile, "data");
  mkdirSync(data, { recursive: true });
  const free = port ? await freePort() : 0;
  if (port) writeFileSync(join(data, ".env"), `PORT=${free}\n`);
  return { profile, data, origin: `http://127.0.0.1:${free}` };
}

/** The app's data folder holds no Engine data and no copy is left beside it. @param {string} data */
function nothingCopied(data) {
  const left = existsSync(data) ? readdirSync(data).filter((name) => ![".env", "logs"].includes(name)) : [];
  assert.deepEqual(left, [], `nothing was copied into ${data}`);
  assert.equal(existsSync(`${data}.incoming`), false, "no copy is left beside the data folder");
}

/**
 * Runs the app until it exits by itself: a refused --take-over-from, or a refused --move-data-to, which asks nothing
 * without --hidden too.
 * @param {string} profile
 * @param {string[]} args
 * @param {Record<string, string>} [extra] more environment
 */
async function runToExit(profile, args, extra = {}) {
  const quiet = args.some((arg) => arg.startsWith("--move-data-to")) ? [] : ["--hidden"];
  const child = spawn(packaged, [...quiet, `--user-data-dir=${profile}`, ...args], {
    cwd: scratch,
    env: { ...env, ...extra },
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) stream?.on("data", (chunk) => (output += chunk));
  const code = await Promise.race([once(child, "close").then(([status]) => status), sleep(60_000, "still running")]);
  if (code === "still running") child.kill("SIGKILL");
  return { code, output };
}

/**
 * Starts the app with Node's inspector paused before its first line, which is where the stub goes in: a
 * packaged app ignores -r and most of NODE_OPTIONS, and the first question comes as soon as the app is ready. The
 * inspector stays connected, to quit the app the way the tray's Quit does.
 * @param {string} profile
 * @param {string[]} args
 * @param {{ env?: Record<string, string> }} [options]
 */
async function launch(profile, args, options = {}) {
  dialogRecord = options.env?.SMOKE_RECORD ?? "";
  appLog = join(profile, "data", "logs", "server.log");
  const child = spawn(packaged, ["--inspect-brk=0", ...args, `--user-data-dir=${profile}`], {
    cwd: scratch,
    env: { ...env, ...options.env },
  });
  let output = "";
  /** @type {Promise<number | null>} */
  const closed = new Promise((done) => child.once("close", (code) => done(code)));
  const inspector = await new Promise((done, fail) => {
    for (const stream of [child.stdout, child.stderr]) {
      stream.on("data", (chunk) => {
        output += chunk;
        const match = /Debugger listening on (ws:\/\/\S+)/u.exec(output);
        if (match) done(match[1]);
      });
    }
    void closed.then(() => fail(new Error(`the app exited before its inspector listened:\n${output}`)));
  });
  const socket = new WebSocket(inspector);
  await once(socket, "open");
  let next = 0;
  /** @type {Map<number, (message: any) => void>} */
  const pending = new Map();
  let paused = () => {};
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    const answered = pending.get(message.id);
    if (typeof answered === "function") answered(message);
    else if (message.method === "Debugger.paused") paused();
  });
  /** @param {string} method @param {object} [params] @returns {Promise<any>} */
  const send = (method, params = {}) =>
    new Promise((done) => {
      const id = ++next;
      pending.set(id, done);
      socket.send(JSON.stringify({ id, method, params }));
    });
  /**
   * Runs an expression in the app's main process, with require. With awaitPromise it waits for the promise the
   * expression gives, which never settles while the app is paused at its first line.
   * @param {string} expression
   */
  const evaluate = async (expression, awaitPromise = false) => {
    const { result, error } = await send("Runtime.evaluate", {
      expression,
      includeCommandLineAPI: true,
      returnByValue: true,
      awaitPromise,
    });
    if (error || result.exceptionDetails)
      throw new Error(`${expression}: ${JSON.stringify(error ?? result.exceptionDetails)}`);
    return result.result.value;
  };
  await send("Debugger.enable");
  const atStart = new Promise((done) => (paused = () => done(undefined)));
  void send("Runtime.runIfWaitingForDebugger");
  await atStart;
  await evaluate(`require(${JSON.stringify(stub)})`);
  await send("Debugger.resume");
  await send("Debugger.disable");
  return { child, output: () => output, closed, evaluate, socket };
}

/**
 * Waits until the app's server answers on its address, or fails when the app exits first.
 * @param {Awaited<ReturnType<typeof launch>>} run
 * @param {string} origin
 */
async function serverAnswers(run, origin, timeout = 120_000) {
  await Promise.race([
    answers(origin, timeout),
    run.closed.then((code) => assert.fail(`the app exited (${code}) before its server answered:\n${run.output()}`)),
  ]);
}

/**
 * Waits until the app's window shows the Engine's page from the server with its app shell rendered, not the recovery
 * page: the window is hidden, but it loads the page, which asks the server for the pictures' thumbnails as it opens.
 * Each poll asks the window's current document and gets no more than 10 seconds for its answer.
 * @param {Awaited<ReturnType<typeof launch>>} run
 * @param {string} origin
 */
async function pageRendered(run, origin) {
  const check = `location.origin === ${JSON.stringify(origin)} && document.querySelector('main[data-component="CenterContent"]') !== null`;
  const expression = `((electron) => {
    const window = electron.BrowserWindow.getAllWindows().find((each) => each.webContents.getURL().startsWith(${JSON.stringify(origin)}));
    if (!window) return "no window there";
    return window.webContents.executeJavaScript(${JSON.stringify(check)}).then((shown) => (shown ? "shown" : "not rendered"), String);
  })(require("electron"))`;
  const deadline = Date.now() + 120_000;
  const left = () => Math.max(0, deadline - Date.now());
  let state = "not asked";
  while (left() > 0) {
    state = await Promise.race([run.evaluate(expression, true), sleep(Math.min(10_000, left()), "no answer in time")]);
    if (state === "shown") return;
    await sleep(Math.min(500, left()));
  }
  assert.fail(`the window did not render the Engine's page from ${origin} (${state})`);
}

/** Quits the app the way the tray's Quit does. @param {Awaited<ReturnType<typeof launch>>} run */
async function quit(run) {
  await run.evaluate("void require('electron').app.quit()").catch(() => undefined);
  // An app with an inspector session waits for it to close before it exits.
  run.socket.close();
  if ((await Promise.race([run.closed, sleep(30_000, "still running")])) === "still running") {
    run.child.kill("SIGKILL");
    assert.fail(`the app did not quit:\n${run.output()}`);
  }
}

/**
 * Everything the old install had, read back through the app's server: the character with its avatar, the persona,
 * the chat's messages, the background, and the connection's API key, which the server must decrypt to send it to the
 * stand-in provider.
 * @param {string} origin
 * @param {Made} made
 */
async function allThere(origin, made) {
  const card = (/** @type {any} */ found) => (typeof found.data === "string" ? JSON.parse(found.data) : found.data);
  const character = await api(origin, `/characters/${made.character}`);
  assert.equal(card(character).name, "Smoke Alice");
  assert.ok(character.avatarPath, "the character keeps its avatar");
  const avatar = await request(new URL(character.avatarPath, origin));
  assert.equal(avatar.status, 200, `the avatar ${character.avatarPath} is served`);
  assert.ok(Buffer.from(await avatar.arrayBuffer()).length > 0);
  const persona = await api(origin, `/characters/${made.persona}`);
  assert.equal(card(persona).name, "Smoke Persona");
  const messages = /** @type {{ content: string }[]} */ (await api(origin, `/chats/${made.chat}/messages`));
  assert.deepEqual(
    messages.map((message) => message.content),
    ["The first message.", "The second message."],
  );
  const backgrounds = JSON.stringify(await api(origin, "/backgrounds"));
  assert.ok(backgrounds.includes("smoke-background"), `the background is listed: ${backgrounds.slice(0, 300)}`);
  keysSeen.length = 0;
  await api(origin, `/connections/${made.connection}/models?refresh=true`);
  assert.ok(keysSeen.includes(`Bearer ${made.apiKey}`), `the saved API key reached the provider: ${keysSeen}`);
}

/**
 * Every file and link below a folder with a digest of its bytes or its target. The stub runs it in the app too.
 * @param {string} top
 */
function digests(top) {
  /** @type {Record<string, string>} */
  const found = {};
  const look = (/** @type {string} */ at) => {
    for (const name of readdirSync(at)) {
      const path = join(at, name);
      const stats = lstatSync(path);
      if (stats.isDirectory()) look(path);
      else {
        found[relative(top, path).replaceAll("\\", "/")] = stats.isSymbolicLink()
          ? `link to ${readlinkSync(path)}`
          : createHash("sha256").update(readFileSync(path)).digest("hex");
      }
    }
  };
  if (existsSync(top)) look(top);
  return found;
}

/**
 * The stub that answers the dialogs in the app's own process, in order, and records what they showed. It keeps every
 * window hidden, and with SMOKE_CANCEL it clicks the progress window's Cancel once the window shows 20 files copied. It
 * reads that from the progress the app sends the window, so it adds no work while the app copies. With SMOKE_WATCH, a
 * list of folders, it records their digests before each start of the server and right after each stop. A server on the
 * folder SMOKE_BROKEN names ends at once, and the app stops for good before it starts one on the folder SMOKE_HANG
 * names, for the test to kill it there.
 */
const stub = join(scratch, "dialog-stub.cjs");
writeFileSync(
  stub,
  `const { app, BrowserWindow, dialog } = require("electron");
const childProcess = require("node:child_process");
const { createHash } = require("node:crypto");
const { appendFileSync, existsSync, lstatSync, readdirSync, readFileSync, readlinkSync } = require("node:fs");
const { join, relative } = require("node:path");
${digests}
const watched = JSON.parse(process.env.SMOKE_WATCH || "[]");
const watch = (server, dataDir) =>
  watched.length > 0 &&
  record({ server, dataDir, folders: Object.fromEntries(watched.map((folder) => [folder, digests(folder)])) });
const { fork } = childProcess;
childProcess.fork = (file, args, options) => {
  const { DATA_DIR } = options.env;
  watch("starts", DATA_DIR);
  if (DATA_DIR === process.env.SMOKE_HANG) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
  const child = fork(DATA_DIR === process.env.SMOKE_BROKEN ? file + ".missing" : file, args, options);
  child.once("close", () => watch("stopped", DATA_DIR));
  return child;
};
require("node:module").syncBuiltinESMExports();
const answers = JSON.parse(process.env.SMOKE_ANSWERS || "[]");
const record = (entry) =>
  process.env.SMOKE_RECORD && appendFileSync(process.env.SMOKE_RECORD, JSON.stringify(entry) + "\\n");
const data = () => join(app.getPath("userData"), "data");
const state = () => ({ copy: existsSync(data() + ".incoming"), storage: existsSync(join(data(), "storage")) });
BrowserWindow.prototype.show = function () {};
app.focus = () => {};
dialog.showMessageBox = async (...args) => {
  const options = args.at(-1);
  const answer = answers.shift();
  const { message, detail, buttons, defaultId } = options;
  record({ message, detail, buttons, defaultId, answer, ...state() });
  return { response: options.buttons.indexOf(answer), checkboxChecked: false };
};
dialog.showOpenDialog = async (...args) => {
  const answer = answers.shift();
  record({ message: args.at(-1).title, defaultPath: args.at(-1).defaultPath, answer, ...state() });
  return { canceled: !answer, filePaths: answer ? [answer] : [] };
};
dialog.showErrorBox = (message, detail) => record({ message, detail });
let cancelled = !process.env.SMOKE_CANCEL;
app.on("browser-window-created", (_event, window) => {
  const contents = window.webContents;
  const send = contents.executeJavaScript.bind(contents);
  contents.executeJavaScript = (code, ...rest) => {
    const shown = /\\((\\d[\\d,]*) of [\\d,]+ files\\)/u.exec(code);
    const copied = shown ? Number(shown[1].replaceAll(",", "")) : 0;
    if (!cancelled && copied >= 20) {
      cancelled = true;
      record({ cancelledAt: copied });
      void send("document.getElementById('cancel').click()");
    }
    return send(code, ...rest);
  };
});
`,
);

/**
 * Starts the app through the dialogs, answered in order; returns what it showed.
 * @param {string} profile
 * @param {string[]} answers
 * @param {Record<string, string>} [extra]
 */
async function launchWithDialogs(profile, answers, extra = {}) {
  const record = join(profile, "dialogs.jsonl");
  rmSync(record, { force: true });
  const run = await launch(profile, [], {
    env: { SMOKE_ANSWERS: JSON.stringify(answers), SMOKE_RECORD: record, ...extra },
  });
  /** @returns {any[]} */
  const shown = () =>
    existsSync(record)
      ? readFileSync(record, "utf8")
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line))
      : [];
  return { ...run, shown };
}

/** Sets the storage format an old store says it has, in its manifest and its backup. */
function setFormat(/** @type {string} */ storage, /** @type {number} */ version) {
  for (const name of ["manifest.json", "manifest.json.bak"]) {
    const file = join(storage, name);
    if (!existsSync(file)) continue;
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), version }, null, 2));
  }
}

/** @type {Awaited<ReturnType<typeof seed>>[]} */
const seedServers = [];
/** @type {Awaited<ReturnType<typeof launch>> | null} */
let running = null;
/** Where the last app started through the dialogs records them. */
let dialogRecord = "";
/** The last app's log, which keeps what it printed even when it ended before its output arrived. */
let appLog = "";

try {
  // ── The old installs ──
  const encryptionKey = randomBytes(32).toString("hex");
  const a = await makeCheckout(
    "old-a",
    (port) =>
      `PORT=${port}\nPROVIDER_LOCAL_URLS_ENABLED=true\nNODE_ENV=development\nIMPORT_ALLOWED_ROOTS=imports\n` +
      "FFMPEG_PATH=ffmpeg\nU2NET_PATH=data/models/u2net\nMARINARA_SMOKE_NOTE='A note # with a hash'\n",
  );
  const seededA = await seed(a);
  seedServers.push(seededA);
  assert.ok(existsSync(join(a.dataDir, ".encryption-key")), "the first old install keeps its key in its data folder");

  // Refused while the old server runs: its writer lease is live. Its saves are waited for, so the old folder stays
  // still while it is compared.
  {
    const { profile, data } = await profileFor("running");
    const leaveOut = (/** @type {string} */ name) => name.includes(".writer-lease");
    let before = contents(a.checkout, leaveOut);
    for (let waited = 0; waited < 30_000; waited += 2000) {
      await sleep(2000);
      const now = contents(a.checkout, leaveOut);
      if (JSON.stringify([...now]) === JSON.stringify([...before])) break;
      before = now;
    }
    const { code, output } = await runToExit(profile, [`--take-over-from=${a.checkout}`]);
    assert.equal(code, 2, `a running old Engine is refused:\n${output}`);
    assert.match(output, /Marinara Engine is still running with the data in/u);
    nothingCopied(data);
    unchanged(before, contents(a.checkout, leaveOut), "running");
    console.log("[takeover] The old server running was refused by its writer lease; nothing was copied.");
  }
  await stopSeedServer(seededA);
  assert.equal(existsSync(join(a.dataDir, "storage", ".writer-lease")), false, "the old server let go of its data");

  const b = await makeCheckout(
    "old-b",
    (port) =>
      `PORT=${port}\nENCRYPTION_KEY=${encryptionKey}\nDATA_DIR=../../../old-b-data\nPROVIDER_LOCAL_URLS_ENABLED=true\n`,
    join(scratch, "old-b-data"),
  );
  const seededB = await seed(b);
  seedServers.push(seededB);
  await stopSeedServer(seededB);
  assert.equal(existsSync(join(b.dataDir, ".encryption-key")), false, "the second old install keeps its key in .env");

  // The install the dialogs copy: the first one, with many small files, so the copy can be cancelled part-way, and
  // links out of its data folder.
  const f = join(scratch, "old-f");
  copyInstall(a.checkout, f);
  const fData = join(f, "packages", "server", "data");
  for (let folder = 0; folder < 40; folder++) {
    mkdirSync(join(fData, "smoke-bulk", String(folder)), { recursive: true });
    for (let file = 0; file < 100; file++) {
      writeFileSync(join(fData, "smoke-bulk", String(folder), `${file}.bin`), randomBytes(64 * 1024));
    }
  }
  const outside = join(scratch, "outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "secret.txt"), "Not part of the data.\n");
  symlinkSync(outside, join(fData, "outside-folder"), process.platform === "win32" ? "junction" : "dir");
  if (process.platform !== "win32") symlinkSync(join(outside, "secret.txt"), join(fData, "outside-file.txt"));

  // ── The dialogs: Start fresh, then a later start that asks nothing ──
  {
    const { profile, data, origin } = await profileFor("fresh");
    const first = (running = await launchWithDialogs(profile, ["Start fresh"]));
    await serverAnswers(first, origin);
    assert.deepEqual(
      first.shown().map((entry) => entry.answer),
      ["Start fresh"],
    );
    assert.ok(existsSync(join(data, "storage")), "a fresh start makes its own store");
    await quit(first);
    const second = (running = await launchWithDialogs(profile, []));
    await serverAnswers(second, origin);
    assert.deepEqual(second.shown(), [], "a start with data asks nothing");
    await quit(second);
    running = null;
    console.log("[takeover] Start fresh started an empty Engine; the next start asked nothing.");
  }

  // ── The dialogs: a folder without data, a cancelled copy, then the whole copy ──
  {
    const { profile, data, origin } = await profileFor("dialogs");
    const empty = join(scratch, "empty");
    mkdirSync(empty);
    const before = contents(f);
    /** @type {Map<string, { bytes: number, files: number }>} */
    const folders = new Map();
    for (const [name, value] of before) {
      const [folder] = relative(fData, join(f, name)).split(sep);
      const bytes = Number(value.split(" ")[0]);
      if (folder === ".." || !Number.isFinite(bytes)) continue;
      const sum = folders.get(folder) ?? { bytes: 0, files: 0 };
      folders.set(folder, { bytes: sum.bytes + bytes, files: sum.files + 1 });
    }
    const largest = [...folders].sort(([, one], [, other]) => other.bytes - one.bytes).slice(0, 4);
    console.log(
      `[takeover] The dialogs copy ${[...folders.values()].reduce((total, { files }) => total + files, 0)} files; ` +
        `the largest: ${largest.map(([folder, { bytes, files }]) => `${folder} (${files} files, ${(bytes / 2 ** 20).toFixed(1)} MiB)`).join(", ")}.`,
    );
    const run = (running = await launchWithDialogs(
      profile,
      ["Bring my data", empty, "Choose another folder", f, "Copy", "Bring my data", f, "Copy", "OK"],
      { SMOKE_CANCEL: "1" },
    ));
    // Two copies of a few hundred MB, the second whole: Windows runners take minutes over them.
    await serverAnswers(run, origin, 360_000);
    // The notice comes once the server is ready.
    for (let waited = 0; run.shown().length < 10 && waited < 30_000; waited += 100) await sleep(100);
    const shown = run.shown();
    const messages = shown.map((entry) => entry.message ?? `cancelled at ${entry.cancelledAt} files`);
    assert.deepEqual(messages, [
      "Do you already use Marinara Engine on this computer?",
      "Choose your Marinara Engine folder",
      "Marinara Engine cannot copy this data",
      "Choose your Marinara Engine folder",
      "Copy this data into the app?",
      messages[5],
      "Do you already use Marinara Engine on this computer?",
      "Choose your Marinara Engine folder",
      "Copy this data into the app?",
      "Your data is in the app",
    ]);
    assert.ok(shown[5].cancelledAt >= 20, `the copy was cancelled part-way: ${messages[5]}`);
    assert.match(shown[2].detail, /There is no Marinara Engine data in/u);
    assert.equal(shown[3].defaultPath, empty, "the picker opens where the person was");
    assert.match(shown[4].detail, /Links are left out, because the app never follows one: outside-f/u);
    assert.doesNotMatch(shown[4].detail, /No encryption key/u);
    // The question after the cancelled copy: nothing was left, beside or in the data folder.
    assert.equal(shown[6].copy, false, "a cancelled copy is removed");
    assert.equal(shown[6].storage, false, "a cancelled copy never reaches the data folder");
    assert.match(shown[9].detail, /did not change|was not changed/u);
    assert.match(shown[9].detail, /IMPORT_ALLOWED_ROOTS/u, "the notice names settings that still use the old install");
    await allThere(origin, seededA.made);
    await pageRendered(run, origin);
    assert.ok(existsSync(join(data, "smoke-bulk", "39", "99.bin")), "every file was copied");
    assert.equal(existsSync(join(data, "outside-folder")), false, "a link out of the data folder is left out");
    assert.equal(existsSync(join(data, "outside-file.txt")), false, "a link to a file is left out");
    const settings = parseEnv(readFileSync(join(data, ".env"), "utf8"));
    assert.equal(settings.PORT, new URL(origin).port, "the app's own .env line wins");
    assert.equal(settings.PROVIDER_LOCAL_URLS_ENABLED, "true");
    assert.equal(settings.NODE_ENV, undefined, "NODE_ENV is the app's");
    assert.equal(settings.IMPORT_ALLOWED_ROOTS, join(f, "imports"), "a relative path is made absolute");
    assert.equal(settings.FFMPEG_PATH, "ffmpeg", "a program on PATH stays as it is");
    assert.equal(settings.U2NET_PATH, join(data, "models", "u2net"), "a path into the old data names the copy");
    assert.equal(settings.MARINARA_SMOKE_NOTE, "A note # with a hash", "a value with spaces and # reads back");
    assert.match(running.output(), /Links left out: outside-f/u);
    await quit(running);
    running = null;
    unchanged(before, contents(f), "the dialogs");
    console.log(
      `[takeover] Through the dialogs: no data refused; a copy cancelled after ${shown[5].cancelledAt} files ` +
        "left nothing; the copy has it all, the links out of the data folder were left out, and the window rendered " +
        "the Engine's page.",
    );
  }

  // ── --take-over-from: ENCRYPTION_KEY in .env, a relative DATA_DIR, then a DATA_DIR line in the app's .env ──
  {
    const { profile, data } = await profileFor("cli", { port: false });
    const origin = `http://127.0.0.1:${b.port}`;
    const before = contents(b.checkout);
    const beforeData = contents(b.dataDir);
    running = await launch(profile, ["--hidden", `--take-over-from=${b.checkout}`]);
    await serverAnswers(running, origin);
    await allThere(origin, seededB.made);
    const settings = parseEnv(readFileSync(join(data, ".env"), "utf8"));
    assert.equal(settings.ENCRYPTION_KEY, encryptionKey, "the encryption key is brought");
    assert.equal(settings.PORT, String(b.port), "PORT comes as it was");
    assert.equal(settings.DATA_DIR, undefined, "DATA_DIR is not brought");
    const [, brought, leftOut] =
      /Settings brought from .*?\.env: ([^;]*); left out: ([^.]*)\./u.exec(running.output()) ?? [];
    assert.deepEqual(brought?.split(", ").sort(), ["ENCRYPTION_KEY", "PORT", "PROVIDER_LOCAL_URLS_ENABLED"]);
    assert.equal(leftOut, "DATA_DIR");

    // A DATA_DIR line in the app's .env: the reload ignores it, so a backup made after it is in the app's data.
    const first = await api(origin, "/backup", "POST", {});
    const elsewhere = join(scratch, "data-elsewhere");
    appendFileSync(join(data, ".env"), `DATA_DIR=${elsewhere}\nDESKTOP_SMOKE_PROBE=1\n`);
    // The warning comes a moment after the reload's own line.
    const reloaded = () =>
      [/DESKTOP_SMOKE_PROBE/u, /the DATA_DIR line in .* is ignored/u].every((line) =>
        line.test(running?.output() ?? ""),
      );
    for (let waited = 0; !reloaded() && waited < 20_000; waited += 100) await sleep(100);
    assert.match(running.output(), /DESKTOP_SMOKE_PROBE/u, "the settings reloaded");
    assert.match(running.output(), /the DATA_DIR line in .* is ignored/u, "the log says the line is ignored");
    const second = await api(origin, "/backup", "POST", {});
    const listed = JSON.stringify(await api(origin, "/backup"));
    for (const backup of [first.backupName, second.backupName]) {
      assert.ok(listed.includes(backup), `${backup} is listed after the reload: ${listed}`);
      assert.ok(existsSync(join(data, "backups", backup)), `${backup} is in the app's data folder`);
    }
    assert.equal(existsSync(elsewhere), false, "nothing went to the folder the line names");
    await quit(running);
    const again = (running = await launch(profile, ["--hidden"]));
    await serverAnswers(again, origin);
    assert.match(again.output(), /the DATA_DIR line in .* is ignored/u, "a new start says so too");
    await allThere(origin, seededB.made);
    assert.equal(existsSync(elsewhere), false, "nothing went to the folder the line names at a new start");
    await quit(again);
    running = null;
    unchanged(before, contents(b.checkout), "--take-over-from (the checkout)");
    unchanged(beforeData, contents(b.dataDir), "--take-over-from (the data folder DATA_DIR names)");
    console.log(
      "[takeover] --take-over-from brought ENCRYPTION_KEY and the data a relative DATA_DIR named; a DATA_DIR line in " +
        `the app's .env moved nothing at a reload or a new start. The log: ${/\[env\] The desktop app[^"\n]*/u.exec(again.output())?.[0]}`,
    );
  }

  // ── Refused, with nothing copied ──
  /**
   * @param {string} name
   * @param {string} folder what the app is asked to copy
   * @param {RegExp} message
   * @param {object} [options]
   * @param {string} [options.compare] the folder that must not change, `folder` by default
   * @param {(path: string) => boolean} [options.leaveOut]
   * @param {string} [options.profile]
   * @param {Record<string, string>} [options.env] more environment for the app
   * @param {string} [options.ownEnv] lines added to the app's .env
   */
  const refused = async (name, folder, message, options = {}) => {
    const compare = options.compare ?? folder;
    const { profile, data } = options.profile
      ? { profile: options.profile, data: join(options.profile, "data") }
      : await profileFor(name);
    if (options.ownEnv) appendFileSync(join(data, ".env"), options.ownEnv);
    const before = contents(compare, options.leaveOut);
    const { code, output } = await runToExit(profile, [`--take-over-from=${folder}`], options.env);
    assert.equal(code, 2, `${name} is refused with exit code 2:\n${output}`);
    assert.match(output, message);
    nothingCopied(data);
    unchanged(before, contents(compare, options.leaveOut), name);
    console.log(`[takeover] Refused (${name}): ${output.match(message)?.[0]}`);
  };
  await refused("no data", join(scratch, "empty"), /There is no Marinara Engine data in/u);

  // A store that FILE_STORAGE_DIR puts outside the data folder: the server would never open a copy in it.
  const notHere = /--take-over-from works only in the installed app/u;
  const store = join(scratch, "store-elsewhere");
  await refused("FILE_STORAGE_DIR in the environment", a.checkout, notHere, { env: { FILE_STORAGE_DIR: store } });
  await refused("FILE_STORAGE_DIR in the app's .env", a.checkout, notHere, { ownEnv: `FILE_STORAGE_DIR=${store}\n` });
  // The server's dotenv also reads "KEY: value".
  await refused("FILE_STORAGE_DIR with a colon in the app's .env", a.checkout, notHere, {
    ownEnv: `FILE_STORAGE_DIR: ${store}\n`,
  });
  assert.equal(existsSync(store), false, "nothing was copied into the store FILE_STORAGE_DIR names");
  // A crash between the copy's two renames left the app's .env set aside: it comes back before the first run turns
  // itself off for the store.
  {
    const profile = join(scratch, "profile-set-aside");
    const setAside = join(profile, "data.previous");
    mkdirSync(setAside, { recursive: true });
    writeFileSync(join(setAside, ".env"), "MARINARA_SMOKE_NOTE=kept\n");
    await refused("a store elsewhere after a crash between the renames", a.checkout, notHere, {
      profile,
      env: { FILE_STORAGE_DIR: store },
    });
    assert.equal(readFileSync(join(profile, "data", ".env"), "utf8"), "MARINARA_SMOKE_NOTE=kept\n");
    assert.equal(existsSync(setAside), false, "data.previous is gone once its settings are back");
  }

  const newer = join(scratch, "old-newer-data");
  copyInstall(a.dataDir, newer);
  setFormat(join(newer, "storage"), knownFormat + 1);
  await refused(
    "a newer storage format",
    newer,
    new RegExp(`storage format ${knownFormat + 1}\\), and this app reads format ${knownFormat}`, "u"),
  );

  const answering = join(scratch, "old-answering");
  copyInstall(a.checkout, answering);
  const healthPort = await freePort();
  writeFileSync(join(answering, ".env"), `PORT=${healthPort}\n`);
  const fakeEngine = createHttpServer((_request, response) => {
    response.setHeader("content-type", "application/json");
    response.end('{ "status": "ok" }');
  }).listen(healthPort, "127.0.0.1");
  await once(fakeEngine, "listening");
  await refused("an Engine answering", answering, new RegExp(`answering at http://127\\.0\\.0\\.1:${healthPort}`, "u"));
  fakeEngine.close();

  // The same over TLS, with a certificate made for another name: the app trusts the old install's own certificate.
  const tls = join(answering, "tls");
  mkdirSync(tls);
  const request = ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=marinara.invalid"];
  const openssl = spawnSync("openssl", [...request, "-keyout", join(tls, "key.pem"), "-out", join(tls, "cert.pem")], {
    timeout: 60_000,
  });
  if (openssl.error || openssl.status !== 0) console.log("[takeover] Skipped the TLS address check: openssl failed.");
  else {
    const tlsPort = await freePort();
    writeFileSync(join(answering, ".env"), `PORT=${tlsPort}\nSSL_CERT=tls/cert.pem\nSSL_KEY=tls/key.pem\n`);
    const options = { cert: readFileSync(join(tls, "cert.pem")), key: readFileSync(join(tls, "key.pem")) };
    const fakeTlsEngine = createHttpsServer(options, (_request, response) => {
      response.setHeader("content-type", "application/json");
      response.end('{ "status": "ok" }');
    }).listen(tlsPort, "127.0.0.1");
    await once(fakeTlsEngine, "listening");
    await refused(
      "an Engine answering with TLS",
      answering,
      new RegExp(`answering at https://127\\.0\\.0\\.1:${tlsPort}`, "u"),
    );
    fakeTlsEngine.close();
  }

  const holder = join(scratch, "old-holds-the-app");
  copyInstall(a.dataDir, holder);
  const inside = join(holder, "profile");
  await refused("the app's data inside the old data", holder, /are the same folder, or one is inside the other/u, {
    profile: inside,
    leaveOut: (path) => path === "profile" || path.startsWith(`profile${process.platform === "win32" ? "\\" : "/"}`),
  });

  const full = join(scratch, "old-too-large");
  copyInstall(a.dataDir, full);
  const huge = join(full, "huge.bin");
  writeFileSync(huge, "");
  const sparse = process.platform !== "win32" || spawnSync("fsutil", ["sparse", "setflag", huge]).status === 0;
  let made = false;
  try {
    if (sparse) truncateSync(huge, 2 ** 42);
    made = sparse;
  } catch {
    // The disk would have to hold it.
  }
  if (made) await refused("not enough room", full, /The copy needs .* of free space/u);
  else console.log("[takeover] Skipped the room check: this disk cannot make a sparse file.");
  rmSync(full, { recursive: true, force: true });

  // ── An older storage format: taken, and brought up to date in the copy only ──
  {
    const older = join(scratch, "old-older");
    copyInstall(a.checkout, older);
    const olderData = join(older, "packages", "server", "data");
    setFormat(join(olderData, "storage"), knownFormat - 1);
    const before = contents(older);
    const { profile, data, origin } = await profileFor("older");
    // The data folder itself is chosen: the settings come from the checkout it is in.
    running = await launch(profile, ["--hidden", `--take-over-from=${olderData}`]);
    await serverAnswers(running, origin);
    await allThere(origin, seededA.made);
    assert.match(running.output(), /Settings brought from .*old-older/u);
    await quit(running);
    running = null;
    assert.equal(JSON.parse(readFileSync(join(data, "storage", "manifest.json"), "utf8")).version, knownFormat);
    assert.equal(
      JSON.parse(readFileSync(join(olderData, "storage", "manifest.json"), "utf8")).version,
      knownFormat - 1,
    );
    unchanged(before, contents(older), "an older storage format");
    console.log(
      `[takeover] Format ${knownFormat - 1} was copied and brought to ${knownFormat}; the old folder kept ${knownFormat - 1}.`,
    );
  }

  // ── The app killed part-way through the copy, then the next start ──
  {
    const { profile, data, origin } = await profileFor("killed");
    const before = contents(f);
    running = await launch(profile, ["--hidden", `--take-over-from=${f}`]);
    const killed = running;
    const copy = `${data}.incoming`;
    const copied = () => {
      try {
        return readdirSync(join(copy, "smoke-bulk"), { recursive: true }).length;
      } catch {
        return 0;
      }
    };
    for (let waited = 0; copied() < 300 && waited < 60_000; waited += 5) await sleep(5);
    killed.child.kill("SIGKILL");
    await Promise.race([killed.closed, sleep(20_000)]);
    running = null;
    assert.ok(existsSync(copy), "the killed copy is left beside the data folder");
    assert.equal(existsSync(join(data, "storage")), false, "no half copy is in the data folder");
    running = await launch(profile, ["--hidden", `--take-over-from=${f}`]);
    await serverAnswers(running, origin);
    assert.match(running.output(), /Removed an unfinished copy/u);
    await allThere(origin, seededA.made);
    await quit(running);
    running = null;
    unchanged(before, contents(f), "a killed copy");
    console.log(
      "[takeover] A copy killed part-way left nothing in the data folder; the next start removed it and copied.",
    );
  }

  // ── Moving the data folder ──
  const places = join(scratch, "places");
  mkdirSync(places);
  const settingsOf = (/** @type {string} */ profile) => {
    const file = join(profile, "desktop-settings.json");
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  };
  const notLogs = (/** @type {string} */ name) => name === "logs" || name.startsWith(`logs${sep}`);
  /** Waits for a line of the app, or for a server that names its data folder. @param {RegExp | { usesFolder: string }} line */
  const says = async (line, timeout = 60_000) => {
    const there = () => {
      const output = running?.output() ?? "";
      return line instanceof RegExp
        ? line.test(output)
        : output.includes(`DATA_DIR=${JSON.stringify(line.usesFolder).slice(1, -1)}"`);
    };
    for (let waited = 0; !there() && waited < timeout; waited += 100) await sleep(100);
    assert.ok(there(), `the app says ${line instanceof RegExp ? line : `that it uses ${line.usesFolder}`}`);
  };
  /**
   * A profile whose data folder holds the first old install's data, or the data in `source`, which moves there.
   * @param {string} name
   * @param {{ source?: string, settings?: string }} [options] settings: more lines for its .env
   */
  const profileWithData = async (name, { source, settings = "" } = {}) => {
    const made = await profileFor(name);
    const port = readFileSync(join(made.data, ".env"), "utf8");
    if (source) {
      rmSync(made.data, { recursive: true });
      renameSync(source, made.data);
    } else copyInstall(a.dataDir, made.data);
    writeFileSync(join(made.data, ".env"), `${port}PROVIDER_LOCAL_URLS_ENABLED=true\n${settings}`);
    return made;
  };
  /**
   * Two folders hold the same files: not compared are the log, which the app goes on writing, the packages' runtime
   * copies, which are not moved, and what `except` names.
   * @param {Record<string, string>} one
   * @param {Record<string, string>} other
   * @param {string} what
   * @param {string[]} [except]
   */
  const same = (one, other, what, except = []) => {
    const left = (/** @type {string} */ name) =>
      /^(?:logs|capability-runtime-snapshots)\//u.test(name) ||
      /^capability-packages\/(?:[^/]+\/)?node_modules$/u.test(name) ||
      except.includes(name);
    const names = [...new Set([...Object.keys(one), ...Object.keys(other)])].filter((name) => !left(name));
    assert.ok(names.length > 10, `${what}: there are files to compare`);
    assert.deepEqual(
      names.filter((name) => one[name] !== other[name]),
      [],
      what,
    );
  };

  // The tray menu and its dialogs, with many small files, links and paths in the .env.
  /** Where the data of the move answered Yes is, for the next case. */
  let bulk = "";
  {
    const { profile, data, origin } = await profileWithData("move", { source: fData });
    const link = process.platform === "win32" ? "junction" : "dir";
    symlinkSync(join(data, "smoke-bulk", "0"), join(data, "inside-folder"), link);
    const imports = `${join(data, "smoke-bulk")},imports,../data/imports`;
    appendFileSync(
      join(data, ".env"),
      `# A note of mine\nU2NET_PATH='${join(data, "models", "u2net")}'\nIMPORT_ALLOWED_ROOTS='${imports}'\n` +
        "SSL_KEY=../key.pem\n",
    );
    const full = join(places, "not-empty");
    mkdirSync(full);
    writeFileSync(join(full, "mine.txt"), "Not the app's.\n");
    const chosen = join(places, "chosen");
    mkdirSync(chosen);
    const to = join(full, "Marinara Engine Data");
    const openMove = () =>
      run.evaluate(
        `((main) => void require(main).trayMenu.getMenuItemById("move-data-folder").click())(require("node:path").join(require("electron").app.getAppPath(), "main.mjs"))`,
      );
    const run = (running = await launchWithDialogs(
      profile,
      [...[data, "Choose another folder", chosen, "Move"], ...[full, "Make the folder", "Move", "Yes"]],
      { SMOKE_CANCEL: "1", SMOKE_WATCH: JSON.stringify([data, to]) },
    ));
    await serverAnswers(run, origin);
    assert.equal(await run.evaluate("process.env.DATA_DIR ?? null"), null, "a restart would not take the folder along");
    await openMove();
    await says(/The move was cancelled\. The unfinished copy was removed\./u, 120_000);
    assert.deepEqual(readdirSync(chosen), [], "a cancelled move leaves the chosen folder empty");
    assert.deepEqual(readdirSync(places).sort(), ["chosen", "not-empty"], "no copy is left beside the chosen folder");
    assert.equal(settingsOf(profile).move, undefined);
    assert.equal(settingsOf(profile).dataDir, undefined, "the old folder stays in force");
    // The server is back on the old folder before the next try.
    const starts = () => run.shown().filter((entry) => entry.server === "starts");
    for (let waited = 0; starts().length < 2 && waited < 60_000; waited += 100) await sleep(100);
    await serverAnswers(run, origin);
    await openMove();
    await says(/Removed the old folder/u, 360_000);
    const shown = run.shown();
    assert.deepEqual(
      shown.filter((entry) => entry.message).map((entry) => entry.message),
      [
        "Choose where Marinara Engine keeps its data",
        "Marinara Engine cannot move its data there",
        "Choose where Marinara Engine keeps its data",
        "Move the data folder?",
        "Choose where Marinara Engine keeps its data",
        "Make a new folder for the data?",
        "Move the data folder?",
        "Do you want to remove the old folder?",
      ],
    );
    const [refusal, , offer, plan, question] = shown.filter((entry) => entry.buttons);
    assert.match(refusal.detail, /are the same folder, or one is inside the other/u);
    assert.ok(offer.detail.includes(`${full} is not empty`) && offer.detail.endsWith(to), offer.detail);
    assert.match(plan.detail, /The data folder has links, and what they point to outside it stays where it is: /u);
    assert.deepEqual(question.buttons, ["Yes", "No"]);
    assert.equal(question.buttons[question.defaultId], "No", "No is the default");
    assert.ok(question.detail.includes(`The old folder is ${data} (`), question.detail);
    assert.ok(!question.detail.includes("changed after the copy"), question.detail);

    // The folders as they were when each server stopped and before the next one started.
    const [, stopped, back, stoppedAgain, onNew] = shown.filter((entry) => entry.server);
    assert.deepEqual([back.dataDir, onNew.dataDir], [data, to]);
    same(stopped.folders[data], back.folders[data], "a cancelled move changes nothing in the old folder");
    same(stoppedAgain.folders[data], onNew.folders[data], "a move changes nothing in the old folder");
    same(onNew.folders[data], onNew.folders[to], "the new folder holds the old one's bytes", [".env", "inside-folder"]);

    await serverAnswers(run, origin);
    await allThere(origin, seededA.made);
    await pageRendered(run, origin);
    assert.equal(existsSync(data), false, "Yes removes the old folder");
    assert.equal(existsSync(join(data, "..", "desktop-settings.json")), true, "and nothing beside it");
    assert.equal(readFileSync(join(outside, "secret.txt"), "utf8"), "Not part of the data.\n", "nor behind its links");
    assert.equal(readFileSync(join(full, "mine.txt"), "utf8"), "Not the app's.\n");
    assert.equal(realpathSync(join(to, "outside-folder")), realpathSync(outside), "a link out of the folder is kept");
    assert.equal(realpathSync(join(to, "inside-folder")), realpathSync(join(to, "smoke-bulk", "0")));
    const envText = readFileSync(join(to, ".env"), "utf8");
    assert.match(envText, /^# A note of mine$/mu, "the .env keeps its other lines");
    const settings = parseEnv(envText);
    assert.equal(settings.U2NET_PATH, join(to, "models", "u2net"), "a path into the old folder names the new one");
    assert.equal(
      settings.IMPORT_ALLOWED_ROOTS,
      `${join(to, "smoke-bulk")},imports,${join(to, "imports")}`,
      "a relative path stays, unless it has the old folder's name in it",
    );
    assert.equal(
      settings.SSL_KEY,
      join(profile, "key.pem"),
      "a relative path out of the old folder stays the same file",
    );
    assert.deepEqual([settingsOf(profile).dataDir, settingsOf(profile).oldDataDirs], [to, []]);
    assert.match(
      readFileSync(join(to, "logs", "server.log"), "utf8"),
      /Removed the old folder/u,
      "the log moved along",
    );
    await quit(run);
    const again = (running = await launchWithDialogs(profile, []));
    await serverAnswers(again, origin);
    await allThere(origin, seededA.made);
    assert.deepEqual(again.shown(), [], "the next start asks nothing");
    assert.equal(existsSync(data), false, "the next start uses the new folder");
    await quit(again);
    running = null;
    bulk = to;
    console.log(
      `[move] Through the tray menu: a move cancelled after ${shown.find((entry) => entry.cancelledAt)?.cancelledAt} ` +
        "files left nothing; the next one moved every byte, removed the old folder after Yes, and the app starts there.",
    );
  }

  // --move-data-to, answered no, with the store outside the data folder and a Python environment in it.
  {
    const { profile, data, origin } = await profileWithData("move-no", { settings: "FILE_STORAGE_DIR=../store\n" });
    const store = join(profile, "store");
    renameSync(join(data, "storage"), store);
    const python = join("sidecar-runtime", "smoke", "pyvenv.cfg");
    mkdirSync(dirname(join(data, python)), { recursive: true });
    const pythonIn = (/** @type {string} */ folder) =>
      `home = ${join(folder, "python", "bin")}\nversion_info = 3.12\n` +
      `command = ${process.execPath} -m venv ${join(folder, "venv")}\n`;
    writeFileSync(join(data, python), pythonIn(data));
    // The .env can be a link to another file in the folder. On Windows making one needs an administrator.
    const linked = process.platform !== "win32";
    if (linked) {
      renameSync(join(data, ".env"), join(data, "settings.env"));
      symlinkSync("settings.env", join(data, ".env"));
    }
    const launcher = join("background-remover", ".venv", "bin", "backgroundremover");
    mkdirSync(dirname(join(data, launcher)), { recursive: true });
    writeFileSync(join(data, launcher), `#!${join(data, "background-remover", ".venv", "bin", "python")}\n`);
    const before = contents(data, notLogs);
    const to = join(places, "no");
    running = await launch(profile, ["--hidden", `--move-data-to=${to}`, "--remove-old-data=no"]);
    await serverAnswers(running, origin);
    await says(/The old folder stays where it is\. It is in /u);
    assert.ok(running.output().includes(`in ${store}. It stays there.`), "the store outside is named before the copy");
    unchanged(before, contents(data, notLogs), "a move answered no");
    await allThere(origin, seededA.made);
    await quit(running);
    assert.equal(parseEnv(readFileSync(join(to, ".env"), "utf8")).FILE_STORAGE_DIR, store);
    assert.equal(lstatSync(join(to, ".env")).isSymbolicLink(), linked, "a linked .env is still a link");
    assert.equal(existsSync(join(to, launcher)), false, "a launcher with the old folder's path in it is left out");
    assert.equal(existsSync(join(to, "storage")), false, "the store did not move");
    assert.equal(readFileSync(join(to, python), "utf8"), pythonIn(to), "a Python environment names the new folder");
    assert.deepEqual([settingsOf(profile).dataDir, settingsOf(profile).oldDataDirs], [to, []]);
    running = await launch(profile, ["--hidden"]);
    await serverAnswers(running, origin);
    await says({ usesFolder: to });
    await quit(running);
    running = null;
    unchanged(before, contents(data, notLogs), "a new start after a move answered no");
    console.log(
      "[move] Answered no: the old folder is unchanged, the store outside it stayed, the app uses the new one.",
    );
  }

  // The store behind a link: the new folder's link leads to the same one, which stays when the old folder goes.
  {
    const { profile, data, origin } = await profileWithData("move-link");
    const store = join(profile, "store");
    renameSync(join(data, "storage"), store);
    symlinkSync(store, join(data, "storage"), process.platform === "win32" ? "junction" : "dir");
    const to = join(places, "link");
    running = await launch(profile, ["--hidden", `--move-data-to=${to}`, "--remove-old-data=yes"]);
    await serverAnswers(running, origin);
    await says(/Removed the old folder/u);
    assert.equal(existsSync(data), false);
    assert.equal(realpathSync(join(to, "storage")), realpathSync(store));
    await allThere(origin, seededA.made);
    await quit(running);
    running = null;
    console.log("[move] A store behind a link stayed where it is, and the old folder was removed.");
  }

  // The app killed part-way through the copy, then the next start.
  {
    const { profile, data, origin } = await profileWithData("move-killed", { source: bulk });
    const before = contents(data, notLogs);
    const to = join(places, "killed");
    const copies = () => readdirSync(places).filter((name) => /^killed\.incoming-[0-9a-f]{12}$/u.test(name));
    running = await launch(profile, ["--hidden", `--move-data-to=${to}`, "--remove-old-data=yes"]);
    const killed = running;
    const copied = () => {
      try {
        return readdirSync(join(places, copies()[0], "smoke-bulk"), { recursive: true }).length;
      } catch {
        return 0;
      }
    };
    for (let waited = 0; copied() < 300 && waited < 60_000; waited += 5) await sleep(5);
    killed.child.kill("SIGKILL");
    await Promise.race([killed.closed, sleep(20_000)]);
    running = null;
    assert.equal(copies().length, 1, "the killed copy is left beside the new place");
    const notMine = join(places, "killed.incoming");
    mkdirSync(notMine);
    assert.equal(existsSync(to), false, "no half copy is in the new place");
    unchanged(before, contents(data, notLogs), "a killed move");
    running = await launch(profile, ["--hidden"]);
    await serverAnswers(running, origin);
    await says(/The app closed before the move to .* was finished\. .* The unfinished copy was removed\./u);
    assert.deepEqual(copies(), [], "the next start removes the copy");
    assert.equal(existsSync(notMine), true, "and no other folder");
    rmSync(notMine, { recursive: true });
    assert.equal(existsSync(to), false);
    assert.deepEqual([settingsOf(profile).dataDir, settingsOf(profile).move], [undefined, undefined]);
    await allThere(origin, seededA.made);
    await quit(running);
    running = null;
    console.log("[move] A move killed part-way left the old folder unchanged; the next start used it and cleaned up.");
  }

  // Refused, with nothing copied; then a server that does not start on the new folder.
  {
    const { profile, data, origin } = await profileWithData("move-refused");
    /**
     * @param {string} name
     * @param {string} to
     * @param {RegExp} message
     * @param {Record<string, string>} [extra] more environment for the app
     */
    const notMoved = async (name, to, message, extra) => {
      const before = contents(data, notLogs);
      const { code, output } = await runToExit(profile, [`--move-data-to=${to}`, "--remove-old-data=yes"], extra);
      assert.equal(code, 2, `${name} is refused with exit code 2:\n${output}`);
      assert.match(output, message);
      unchanged(before, contents(data, notLogs), name);
      const { move, dataDir } = settingsOf(profile);
      assert.deepEqual([move, dataDir], [undefined, undefined], `${name}: the old folder stays in force`);
      assert.deepEqual(
        readdirSync(places).filter((entry) => entry.includes(".incoming")),
        [],
      );
      console.log(`[move] Refused (${name}): ${output.match(message)?.[0]}`);
    };
    const overlaps = /are the same folder, or one is inside the other/u;
    await notMoved("the current folder", data, overlaps);
    await notMoved("a folder inside the current one", join(data, "inside"), overlaps);
    await notMoved("a folder around the current one", profile, overlaps);
    await notMoved("a folder that is not empty", outside, /is not empty, .* a new one there: .*Marinara Engine Data/u);
    await notMoved("the program folder", join(root, "data"), /is inside the app's own program folder/u);
    await notMoved("a folder that cannot be made", join(places, "nowhere", "new"), /cannot make a folder in/u);
    if (process.platform !== "win32" && process.getuid?.() !== 0) {
      const locked = join(places, "locked");
      mkdirSync(locked, { mode: 0o555 });
      await notMoved("a folder that cannot be written", join(locked, "new"), /cannot make a folder in .*EACCES/u);
    }
    const free = join(places, "refused");
    const notHere = /--move-data-to works only in the installed app/u;
    // Nothing is asked with no data to move either.
    const fresh = await runToExit((await profileFor("move-fresh")).profile, ["--move-data-to="]);
    assert.equal(fresh.code, 2, fresh.output);
    assert.match(fresh.output, /--move-data-to needs a folder/u);
    await notMoved("DATA_DIR in the environment", free, notHere, { DATA_DIR: data });
    await notMoved("a store in the data folder named in the environment", free, /FILE_STORAGE_DIR is set to /u, {
      FILE_STORAGE_DIR: join(data, "storage"),
    });
    const huge = join(data, "huge.bin");
    writeFileSync(huge, "");
    const sparse = process.platform !== "win32" || spawnSync("fsutil", ["sparse", "setflag", huge]).status === 0;
    let made = false;
    try {
      if (sparse) truncateSync(huge, 2 ** 42);
      made = sparse;
    } catch {
      // The disk would have to hold it.
    }
    if (made) await notMoved("not enough room", free, /The copy needs .* of free space there, and that disk has /u);
    else console.log("[move] Skipped the room check: this disk cannot make a sparse file.");
    rmSync(huge);

    running = await launch(profile, ["--hidden", `--move-data-to=${free}`, "--remove-old-data=yes"], {
      env: { SMOKE_BROKEN: free },
    });
    await serverAnswers(running, origin);
    await says(/Marinara Engine went back to the old data folder\. Its server did not start on the new folder\./u);
    await allThere(origin, seededA.made);
    await quit(running);
    running = null;
    assert.ok(existsSync(join(free, "storage", "manifest.json")), "the copy stays for the person to look at");
    const { move, dataDir, oldDataDirs } = settingsOf(profile);
    assert.deepEqual([move, dataDir, oldDataDirs], [undefined, undefined, undefined], "the old folder is in force");
    console.log("[move] A server that did not start on the new folder sent the app back to the old one.");

    // Killed once the copy is in place, before the server started on it.
    const before = contents(data, notLogs);
    const whole = join(places, "whole");
    const killed = await launch(profile, ["--hidden", `--move-data-to=${whole}`], { env: { SMOKE_HANG: whole } });
    for (let waited = 0; !existsSync(whole) && waited < 60_000; waited += 100) await sleep(100);
    await sleep(500);
    killed.child.kill("SIGKILL");
    await Promise.race([killed.closed, sleep(20_000)]);
    unchanged(before, contents(data, notLogs), "a kill before the server started on the new folder");
    assert.equal(settingsOf(profile).dataDir, undefined, "the old folder is still in force");
    running = await launch(profile, ["--hidden"]);
    await serverAnswers(running, origin);
    await says(/The app closed before the move to .* was finished\. .* The copy is in .*, and you can delete it\./u);
    await says({ usesFolder: data });
    await quit(running);
    assert.ok(existsSync(join(whole, "storage", "manifest.json")), "a whole copy is not removed");
    assert.equal(settingsOf(profile).move, undefined);
    console.log("[move] Killed before the server started on the new folder: the next start used the old one.");

    if (process.platform !== "win32") {
      const own = join(data, ".env");
      const text = readFileSync(own, "utf8");
      writeFileSync(join(profile, "shared.env"), `${text}FILE_STORAGE_DIR=${join(data, "storage")}\n`);
      rmSync(own);
      symlinkSync(join("..", "shared.env"), own);
      const linked = await runToExit(profile, [`--move-data-to=${join(places, "linked")}`]);
      assert.equal(linked.code, 1, linked.output);
      assert.match(
        linked.output,
        /the \.env is a link to .*shared\.env, and FILE_STORAGE_DIR in it would name another/u,
      );
      assert.equal(existsSync(join(places, "linked")), false);
      rmSync(own);
      writeFileSync(own, text);
    }

    // An empty folder that is there already, and the question left open after two moves. A third move answers for its
    // own folder only; the next start asks about the others. One that cannot be emptied stays, with what is in it
    // (Windows and root can remove it), and so does one whose store another computer's Engine has open.
    const open = join(places, "open");
    mkdirSync(open);
    const locked = join(data, "backgrounds");
    const lock = process.platform !== "win32" && process.getuid?.() !== 0;
    const lockedFiles = Object.keys(digests(locked)).length;
    if (lock) chmodSync(locked, 0o555);
    const third = join(places, "third");
    const last = join(places, "last");
    for (const to of [open, third, last]) {
      const answer = to === last ? ["--remove-old-data=yes"] : [];
      running = await launch(profile, ["--hidden", `--move-data-to=${to}`, ...answer]);
      await serverAnswers(running, origin);
      await says(to === last ? /Removed the old folder/u : /The server is ready on /u);
      await quit(running);
    }
    const oldFolders = () => settingsOf(profile).oldDataDirs.map((/** @type {any} */ old) => old.folder);
    assert.equal(settingsOf(profile).dataDir, last);
    assert.deepEqual(oldFolders(), [data, open], "the command line answers for the folder it moved from");
    assert.equal(existsSync(third), false);
    writeFileSync(join(data, "later.txt"), "Written after the copy.\n");
    const lease = join(open, "storage", ".writer-lease");
    mkdirSync(lease);
    const elsewhere = { pid: process.pid, hostId: "another computer", acquiredAt: "2020-01-01T00:00:00.000Z" };
    writeFileSync(join(lease, "owner.json"), JSON.stringify(elsewhere));
    const asks = (running = await launchWithDialogs(profile, ["Yes", ...(lock ? ["OK"] : []), "Yes", "OK"]));
    await serverAnswers(asks, origin);
    const all = lock ? 4 : 3;
    for (let waited = 0; asks.shown().length < all && waited < 60_000; waited += 100) await sleep(100);
    const questions = asks.shown().filter((entry) => entry.message === "Do you want to remove the old folder?");
    assert.equal(questions.length, 2, "each old folder has its question");
    [data, open].forEach((old, at) => assert.ok(questions[at].detail.includes(`The old folder is ${old} (`)));
    const newer = questions.map((entry) => entry.detail.includes("A file in it changed after the copy was made"));
    assert.deepEqual(newer, [true, false], "only a folder written to since the copy says so");
    assert.equal(asks.shown()[all - 1].message, "The old folder was not removed");
    assert.deepEqual(oldFolders(), [open], "a store that another computer may have open is not removed");
    assert.ok(existsSync(join(open, "storage", "manifest.json")));
    if (lock) {
      const { message, detail } = asks.shown()[1];
      assert.equal(message, "Part of the old folder could not be removed");
      assert.ok(detail.startsWith(`${lockedFiles} files (`) && detail.includes(` are still in ${data}. `), detail);
      assert.deepEqual(readdirSync(data), ["backgrounds"], "everything else is removed");
      chmodSync(locked, 0o755);
    } else assert.equal(existsSync(data), false);
    await allThere(origin, seededA.made);
    const { hostId } = JSON.parse(readFileSync(join(last, "storage", ".writer-lease", "owner.json"), "utf8"));
    await quit(asks);

    // The lease folder without its file, then with one that has no token: an Engine that has just begun to take the
    // store, which the old folder's .env names. The app's own store is named in its environment, which says nothing
    // about that Engine.
    rmSync(lease, { recursive: true });
    appendFileSync(join(open, ".env"), "FILE_STORAGE_DIR=own-store\n");
    const ownLease = join(open, "own-store", ".writer-lease");
    mkdirSync(ownLease, { recursive: true });
    for (const record of [null, { ...elsewhere, hostId }]) {
      if (record) writeFileSync(join(ownLease, "owner.json"), JSON.stringify(record));
      const unread = (running = await launchWithDialogs(profile, ["Yes", "OK"], {
        FILE_STORAGE_DIR: join(last, "storage"),
      }));
      await serverAnswers(unread, origin);
      for (let waited = 0; unread.shown().length < 2 && waited < 60_000; waited += 100) await sleep(100);
      assert.equal(unread.shown()[1]?.message, "The old folder was not removed");
      assert.deepEqual(oldFolders(), [open], "a lease that does not say whose it is keeps the folder too");
      assert.ok(existsSync(join(open, "storage", "manifest.json")));
      await quit(unread);
    }

    // The lease that a crash on this computer left does not keep it, nor does a store with two names.
    symlinkSync(join(open, "storage"), join(open, "alias"), process.platform === "win32" ? "junction" : "dir");
    appendFileSync(join(open, ".env"), "FILE_STORAGE_DIR=alias\n");
    mkdirSync(lease);
    writeFileSync(join(lease, "owner.json"), JSON.stringify({ ...elsewhere, hostId, token: "a crash" }));
    const removes = (running = await launchWithDialogs(profile, ["Yes"]));
    await serverAnswers(removes, origin);
    await says(/Removed the old folder/u);
    assert.equal(existsSync(open), false);
    assert.deepEqual(oldFolders(), []);
    await allThere(origin, seededA.made);
    await quit(removes);
    running = null;
    console.log("[move] Questions left open came back at the next start, and what could not be removed was named.");
  }

  // The remembered folder is not there at start.
  {
    const { profile, data, origin } = await profileWithData("gone");
    const drive = join(scratch, "unplugged");
    const gone = join(drive, "data");
    const remember = (/** @type {string} */ dataDir) =>
      writeFileSync(join(profile, "desktop-settings.json"), JSON.stringify({ dataDir }));
    const question = "Marinara Engine cannot find its data folder";
    remember(gone);
    const { code, output } = await runToExit(profile, []);
    assert.equal(code, 2, output);
    assert.ok(output.includes(`${question}. The app keeps its data in ${gone}. It is not there.`), output);
    assert.equal(existsSync(drive), false, "nothing is made at the missing folder's path");

    // Quit, on the empty folder a drive's mount point leaves.
    mkdirSync(gone, { recursive: true });
    const quits = (running = await launchWithDialogs(profile, ["Try again", "Quit"]));
    for (let waited = 0; quits.shown().length < 2 && waited < 60_000; waited += 100) await sleep(100);
    quits.socket.close();
    assert.equal(await Promise.race([quits.closed, sleep(30_000, "still running")]), 0);
    assert.deepEqual(
      quits.shown().map((entry) => entry.message),
      [question, question],
    );
    const [{ detail, buttons }] = quits.shown();
    assert.ok(detail.includes(`${gone}. It holds no data.`), detail);
    assert.ok(detail.includes(`The default folder, ${data}, holds whatever was left there, possibly nothing.`), detail);
    assert.deepEqual(buttons, ["Try again", "Choose where it is now", "Use the default folder", "Quit"]);
    assert.deepEqual(readdirSync(gone), [], "nothing is made in the empty folder");
    rmSync(drive, { recursive: true });

    // Choose where it is now: a folder without data is refused first, also when the environment names the store.
    const found = join(places, "found");
    copyInstall(data, found);
    for (const store of ["", join(profile, "store")]) {
      if (store) renameSync(join(found, "storage"), store);
      remember(gone);
      const chooses = (running = await launchWithDialogs(
        profile,
        [...["Choose where it is now", outside, "Back"], ...["Choose where it is now", found]],
        store ? { FILE_STORAGE_DIR: store } : {},
      ));
      await serverAnswers(chooses, origin);
      await allThere(origin, seededA.made);
      assert.equal(chooses.shown()[2].message, "This is not the data folder");
      assert.equal(settingsOf(profile).dataDir, found);
      await quit(chooses);
    }

    remember(gone);
    const defaults = (running = await launchWithDialogs(profile, ["Use the default folder"]));
    await serverAnswers(defaults, origin);
    await says({ usesFolder: data });
    assert.equal(settingsOf(profile).dataDir, undefined);
    await quit(defaults);
    running = null;
    assert.equal(existsSync(drive), false, "nothing is made at the missing folder's path");
    console.log("[move] A remembered folder that was not there: nothing was made at its path, and each choice worked.");
  }
  console.log("[takeover] Takeover smoke passed.");
} catch (error) {
  process.exitCode = 1;
  console.error(error);
  if (running) {
    // An app whose server stopped says why and quits: give it a moment, so its output ends with that.
    running.socket.close();
    const code = await Promise.race([running.closed, sleep(5_000, "still running")]);
    // The server's request lines are left out, which keeps the rest readable.
    const lines = running.output().split("\n");
    const kept = lines.filter((line) => !line.startsWith('{"level":30')).slice(-80);
    console.error(`[takeover] The app's output (exit: ${code}; ${lines.length} lines, requests left out):`);
    console.error(kept.join("\n"));
    if (existsSync(dialogRecord)) console.error(`[takeover] Its dialogs:\n${readFileSync(dialogRecord, "utf8")}`);
    // Its log keeps the app's last lines even when its output was cut off; with requests, it shows what came last.
    if (existsSync(appLog)) {
      console.error(
        `[takeover] The last lines of its log:\n${readFileSync(appLog, "utf8").split("\n").slice(-25).join("\n")}`,
      );
    }
  }
} finally {
  if (running && running.child.exitCode === null) {
    running.socket.close();
    running.child.kill("SIGKILL");
    await Promise.race([running.closed, sleep(10_000)]);
  }
  for (const seeded of seedServers) if (seeded.server.exitCode === null) seeded.server.kill("SIGKILL");
  provider.close();
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  // process.exit drops what a pipe has not taken yet, which cut a failure's output short on Linux.
  for (const stream of [process.stdout, process.stderr]) await new Promise((done) => stream.write("", done));
  process.exit();
}
