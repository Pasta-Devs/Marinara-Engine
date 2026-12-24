// @ts-check
// The Engine's files in the Android app's own folder, on an emulator (#11270). No npm dependencies. CI runs it
// (.github/workflows/mobile-app.yml) after scripts/perf/setup-android.sh boots the emulator, before the smoke check.
//
//   node mobile/scripts/emulator-device-files.mjs <apk> [--remote http://<an Engine>:7860] [--out <dir>]
//
// It installs the app, clears its data and starts the core's web view on the debug build's check page
// (https://marinara-core.invalid/check.html, adb shell am start ... --es core check, src/debug/), where it loads
// mobile/core/device-files.mjs and the contract's cases (device-files-cases.mjs) through Chrome DevTools, which debug
// builds open to adb. The files go over a socket of the page's (CoreSockets.java), as the core's do, or over the web
// view's object when the sockets are off (adb shell setprop debug.marinara.sockets off). Then:
// 1. the cases against DeviceFilesPlugin, over the socket, over the web view's object with contents as ArrayBuffers, and
//    over that object with base64 strings forced;
// 2. timings: writes and reads of 100 KiB to 20 MiB, and a list of 10,000 files (printed, never pass or fail);
// 3. parts and copies: 200 MiB written and read in parts of 64 KiB, 1 MiB and 4 MiB, a sync after every part write
//    against one at the end, a copy by the app against one through the page, setting a size, what opening the file on
//    every call costs, and the app's memory by process meanwhile (dumpsys meminfo; printed, never pass or fail, but the
//    bytes are checked by SHA-256 on the device and part by part in the page, never 200 MiB at once in the page);
// 4. who reaches the files: paths that try to leave the data folder, links planted with run-as, a frame of the core's
//    origin, the connect screen, and the page of a site the app connects to (and of --remote, a real Engine, when
//    given), in Capacitor's web view;
// 5. sockets that end while calls are under way, 20 times: each call is made exactly once, and the files go on over the
//    web view's object;
// 6. crash safety: the app's process is ended while it writes, and the file must be the old one or a new one, whole, and
//    while it copies, and the target must be the old one, none, or the whole copy, with no temporary file listed or left
//    after the next start.
// It prints a line per check and writes device-files.json to --out. Page.setBypassCSP lets the check page load the
// two modules from blob: addresses; the page's own Content-Security-Policy allows only the app's own files.
import assert from "node:assert/strict";
import { execFile, execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { pattern } from "./device-files-cases.mjs";
import { driver, forwardDriver, ROAD, SOCKETS } from "./emulator-kit.mjs";

const PACKAGE = "net.marinaraengine.app";
const ACTIVITY = `${PACKAGE}/.MainActivity`;
/** The core's own web view (CoreView.java), where the channel is, and Capacitor's, where the connect screen is. */
const CORE_ORIGIN = "https://marinara-core.invalid";
const APP_ORIGIN = "https://localhost";
const ADB = process.env.ADB ?? "adb";
const DATA = "files/engine/data";
const WRITING = "files/engine/writing";
const here = dirname(fileURLToPath(import.meta.url));
const BACKEND_SOURCE = readFileSync(join(here, "../core/device-files.mjs"), "utf8");
const CASES_SOURCE = readFileSync(join(here, "device-files-cases.mjs"), "utf8");
const MiB = 2 ** 20;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    remote: { type: "string" },
    out: { type: "string", default: "/tmp/mobile-qc" },
  },
});
const [apk] = positionals;
if (!apk) throw new Error("Usage: emulator-device-files.mjs <apk> [--remote <url>] [--out <dir>]");
const out = values.out ?? "/tmp/mobile-qc";
mkdirSync(out, { recursive: true });

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @param {string[]} args */
const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8", timeout: 120_000, maxBuffer: 64e6 }).trim();
/** adb without blocking this script, for sampling memory while the page works. @param {string[]} args */
const adbLater = (...args) =>
  new Promise((resolve, reject) =>
    execFile(ADB, args, { encoding: "utf8", timeout: 60_000, maxBuffer: 64e6 }, (error, stdout) =>
      error ? reject(error) : resolve(String(stdout)),
    ),
  );
/** A shell command as the app (run-as), in its data folder (/data/data/<app>). @param {string} command */
const asApp = (command) => adb("shell", `run-as ${PACKAGE} sh -c ${JSON.stringify(command)}`).replace(/\r\n/g, "\n");
const say = (/** @type {string} */ text) => console.log(`[device-files] ${text}`);
/** @type {Record<string, unknown>} */
const report = { started: new Date().toISOString() };
const saveReport = () => writeFileSync(join(out, "device-files.json"), `${JSON.stringify(report, null, 2)}\n`);

/**
 * @template T
 * @param {string} what @param {() => T | Promise<T>} test
 * @returns {Promise<NonNullable<T>>}
 */
async function waitFor(what, test, timeoutMs = 90_000) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const value = await test();
      if (value) return /** @type {NonNullable<T>} */ (value);
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw new Error(`Timed out waiting for ${what}${lastError instanceof Error ? ` (${lastError.message})` : ""}`);
}

/**
 * The page at `origin` in the app's web views through Chrome DevTools, on a local port of its own. `hosts` are the
 * calls the page may make to this script (window.qcHost(name)), such as breaking the app's writes for a case.
 * @param {Record<string, (folder: string) => void>} hosts @param {string} origin @param {number} port
 */
async function openWebView(hosts, origin = CORE_ORIGIN, port = 9334) {
  const pid = await waitFor("the app's process", () => adb("shell", "pidof", PACKAGE));
  adb("forward", `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
  /** @type {{ type: string, webSocketDebuggerUrl: string }} */
  const target = await waitFor(`the page at ${origin}`, async () => {
    const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    return pages.find(
      (/** @type {{ type: string, url: string }} */ page) =>
        page.type === "page" && URL.canParse(page.url) && new URL(page.url).origin === origin,
    );
  });
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  /** @type {Map<number, (message: any) => void>} */
  const pending = new Map();
  let nextId = 0;
  /** @param {string} method @param {object} params @returns {Promise<any>} */
  const send = (method, params = {}, timeoutMs = 600_000) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} got no answer`));
      }, timeoutMs);
      pending.set(id, (message) => {
        clearTimeout(timer);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  /** @param {string} expression */
  const run = async (expression, timeoutMs = 600_000) => {
    const { result, exceptionDetails } = await send(
      "Runtime.evaluate",
      { expression, returnByValue: true, awaitPromise: true },
      timeoutMs,
    );
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  /** Whether the page is still the app's, so its calls to this script run. `heard` counts calls, `ran` those that ran. */
  const host = { open: true, heard: 0, ran: 0 };
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    if (message.method === "Runtime.bindingCalled" && message.params.name === "qcHostCall") {
      host.heard += 1;
      if (!host.open) return;
      host.ran += 1;
      const { id, name, folder } = JSON.parse(message.params.payload);
      let failure = null;
      try {
        hosts[name](folder);
      } catch (error) {
        failure = error instanceof Error ? error.message : String(error);
      }
      void run(`window.qcHostAnswer(${id}, ${JSON.stringify(failure)})`);
      return;
    }
    const settle = pending.get(message.id);
    pending.delete(message.id);
    if (typeof settle === "function") settle(message);
  };
  // The app was stopped: every call still waiting fails now rather than at its time limit.
  socket.onclose = () => {
    for (const settle of pending.values()) settle({ error: { message: "the web view went away" } });
    pending.clear();
  };
  return {
    send,
    run,
    host,
    /** Before the web view leaves the app's page: no later page's call reaches this script. */
    async closeHost() {
      host.open = false;
      // On the emulator's WebView 124 a later page still has the function after removeBinding, and DevTools still
      // reports its calls, so the flag above is what keeps them from running.
      await send("Runtime.removeBinding", { name: "qcHostCall" });
    },
    close() {
      socket.close();
      try {
        adb("forward", "--remove", `tcp:${port}`);
      } catch {
        // The app was stopped and adb dropped the forward with it.
      }
    },
  };
}

/** @typedef {Awaited<ReturnType<typeof openWebView>>} Page */

/**
 * Calls to this script that the cases make from the page: writes and copies fail while files/engine/writing is
 * read-only, and part writes while the data folder and everything in it is. The sync of a folder of the data folder fails
 * while the app may change it and not open it: the change is made, and then the call is refused.
 */
const hosts = {
  breakWrites: () => asApp(`chmod 500 ${WRITING} && chmod -R u-w ${DATA}`),
  restoreWrites: () => asApp(`chmod -R u+w ${DATA} && chmod 700 ${WRITING}`),
  breakFolderSync: (/** @type {string} */ folder) => asApp(`chmod 300 ${inData(folder)}`),
  // What a folder's refused remove took out of the data folder waits in files/engine/writing for the next start.
  restoreFolderSync: (/** @type {string} */ folder) => asApp(`chmod 700 ${inData(folder)} && rm -rf ${WRITING}/*`),
};
/** A folder the cases made, as a shell command names it. @param {string} folder */
function inData(folder) {
  assert.match(folder, /^[a-z0-9-]+(?:\/[a-z0-9-]+)+$/);
  return `${DATA}/${folder}`;
}

/** Starts the core's check page and loads the two modules into it, as window.qcFiles and window.qcCases. */
async function launch() {
  adb("shell", "am", "start", "-W", "-n", ACTIVITY, "--es", "core", "check");
  const page = await openWebView(hosts);
  const ready = () =>
    page.run("location.pathname === '/check.html' && document.readyState === 'complete' && !window.qcOld");
  await waitFor("the core's check page", ready);
  await page.send("Page.setBypassCSP", { enabled: true });
  await page.run("window.qcOld = true");
  await page.send("Page.reload", { ignoreCache: true });
  await waitFor("the core's check page after a reload", ready);
  await page.send("Runtime.enable");
  await page.send("Runtime.addBinding", { name: "qcHostCall" });
  const loaded = await page.run(`(async () => {
    const load = (source) => import(URL.createObjectURL(new Blob([source], { type: "text/javascript" })));
    window.qcFiles = await load(${JSON.stringify(BACKEND_SOURCE)});
    window.qcCases = await load(${JSON.stringify(CASES_SOURCE)});
    window.qcSockets = await import("${CORE_ORIGIN}/android-sockets.mjs");
    // Where the core's files go: a socket, or the web view's object when the app has no server.
    window.qcOpenSocket = async () => {
      const invitation = await window.qcSockets.askForSockets(window.marinaraDeviceFiles);
      return invitation && (await window.qcSockets.openSockets(invitation)).files;
    };
    window.qcChannel = (await window.qcOpenSocket()) ?? window.marinaraDeviceFiles;
    const waiting = new Map();
    let next = 0;
    window.qcHost = (name, folder) => new Promise((resolve, reject) => {
      waiting.set(++next, { resolve, reject });
      window.qcHostCall(JSON.stringify({ id: next, name, folder }));
    });
    window.qcHostAnswer = (id, failure) => {
      const call = waiting.get(id);
      waiting.delete(id);
      if (failure) call.reject(new Error(failure));
      else call.resolve();
    };
    // A channel that notes what kind of message carried each call and answer, around the web view's object.
    window.qcKinds = (channel) => {
      const kinds = { sent: new Set(), heard: new Set() };
      return {
        kinds,
        channel: {
          postMessage(message) {
            kinds.sent.add(typeof message === "string" ? "string" : message.constructor.name);
            channel.postMessage(message);
          },
          addEventListener(type, listener) {
            channel.addEventListener(type, (event) => {
              if (type === "message") kinds.heard.add(typeof event.data === "string" ? "string" : event.data.constructor.name);
              listener(event);
            });
          },
        },
      };
    };
    return typeof window.qcFiles.openAppFiles + " " + typeof window.qcCases.runCases;
  })()`);
  assert.equal(loaded, "function function");
  assert.equal(await page.run("window.qcChannel !== window.marinaraDeviceFiles"), SOCKETS, "the files have a socket");
  return page;
}

/**
 * Opens a backend in the page as window[name], with contents as base64 when `base64`, over the road the core takes or
 * the web view's object.
 * @param {Page} page @param {string} name
 */
async function openBackend(page, name, base64 = false, channel = "window.qcChannel") {
  await page.run(`(async () => {
    const watched = window.qcKinds(${channel});
    window.${name} = await window.qcFiles.openAppFiles({ channel: watched.channel, base64: ${base64} });
    window.${name}Kinds = watched.kinds;
    return true;
  })()`);
}

/** The kinds of message that carried a backend's calls and answers so far. @param {Page} page @param {string} name */
const kindsOf = (page, name) =>
  page.run(`({ sent: [...window.${name}Kinds.sent].sort(), heard: [...window.${name}Kinds.heard].sort() })`);

// A tar archive of many small files, unpacked into the data folder through run-as, for the list's timing.

/** @param {string} name @param {Buffer | null} data */
function tarEntry(name, data) {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, "utf8");
  header.write(data ? "0000600\0" : "0000700\0", 100);
  header.write("0000000\0", 108);
  header.write("0000000\0", 116);
  header.write(`${(data?.length ?? 0).toString(8).padStart(11, "0")}\0`, 124);
  header.write(
    `${Math.floor(Date.now() / 1000)
      .toString(8)
      .padStart(11, "0")}\0`,
    136,
  );
  header.fill(" ", 148, 156);
  header.write(data ? "0" : "5", 156);
  header.write("ustar\0", 257);
  header.write("00", 263);
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
  if (!data) return [header];
  const padding = (512 - (data.length % 512)) % 512;
  return [header, data, Buffer.alloc(padding)];
}

/** @param {string} root @param {number} count files in 20 folders */
function manyFiles(root, count) {
  const parts = [...tarEntry(`${root}/`, null)];
  for (let folder = 0; folder < 20; folder++) parts.push(...tarEntry(`${root}/d${folder}/`, null));
  for (let index = 0; index < count; index++) {
    const contents = Buffer.from(`{"index":${index},"text":"${"x".repeat(index % 200)}"}`);
    parts.push(...tarEntry(`${root}/d${index % 20}/f-${index}.json`, contents));
  }
  parts.push(Buffer.alloc(1024));
  return Buffer.concat(parts);
}

/** Median, min and max of a list of times in ms. @param {number[]} times */
function spread(times) {
  const sorted = [...times].sort((a, b) => a - b);
  const round = (/** @type {number} */ value) => Math.round(value * 10) / 10;
  return {
    median: round(sorted[Math.floor(sorted.length / 2)]),
    min: round(sorted[0]),
    max: round(sorted.at(-1) ?? 0),
  };
}

// Parts, copies and memory

const TOTAL = 200 * MiB;
const BLOCK = pattern(65536, 21);
/** @param {number} size */
const sizeName = (size) => (size >= MiB ? `${size / MiB} MiB` : `${size / 1024} KiB`);

/**
 * Fills `bytes` with what the measurement's file holds from `position`: the same 64 KiB `block` again and again, each
 * copy starting with its number, so a part in the wrong place shows. `position` and the length are multiples of 64 KiB.
 * The page runs this function too.
 * @param {Uint8Array} bytes @param {number} position @param {Uint8Array} block
 */
function fillParts(bytes, position, block) {
  for (let at = 0; at < bytes.length; at += 65536) {
    bytes.set(block, at);
    const number = (position + at) / 65536;
    bytes[at] = number & 255;
    bytes[at + 1] = (number >> 8) & 255;
    bytes[at + 2] = (number >> 16) & 255;
    bytes[at + 3] = 0xa5;
  }
  return bytes;
}

/**
 * The SHA-256 of `total` bytes of the measurement's file, with zeros from `zerosFrom` on (a multiple of 4 MiB).
 * @param {number} total
 */
function expectedHash(total, zerosFrom = total) {
  const hash = createHash("sha256");
  const piece = new Uint8Array(4 * MiB);
  for (let at = 0; at < total; at += piece.length) {
    hash.update(at < zerosFrom ? fillParts(piece, at, BLOCK) : new Uint8Array(piece.length));
  }
  return hash.digest("hex");
}

/** A file's SHA-256 as the device computes it, or "missing". @param {string} path in the data folder */
const deviceHash = (path) =>
  asApp(`if [ -e ${DATA}/${path} ]; then sha256sum ${DATA}/${path}; else echo missing; fi`).split(/\s+/)[0];

/** The app's own process and its web view's renderer, by pid. */
function appProcesses() {
  /** @type {{ pid: string, name: string }[]} */
  const found = [];
  for (const line of adb("shell", "ps", "-A", "-o", "PID,NAME").split("\n").slice(1)) {
    const [pid, name = ""] = line.trim().split(/\s+/);
    if (name === PACKAGE) found.push({ pid, name: "app" });
    else if (/webview.*sandboxed_process/.test(name)) found.push({ pid, name: `renderer ${pid}` });
  }
  return found;
}

/**
 * What dumpsys meminfo gives a process, in MiB: its PSS and RSS, and the Java heap's PSS.
 * @param {string} pid
 */
async function memoryOf(pid) {
  const text = await adbLater("shell", "dumpsys", "meminfo", pid);
  const field = (/** @type {RegExp} */ regex) => Math.round(Number(regex.exec(text)?.[1] ?? NaN) / 102.4) / 10;
  return { pss: field(/TOTAL PSS:\s+(\d+)/), rss: field(/TOTAL RSS:\s+(\d+)/), javaHeap: field(/Java Heap:\s+(\d+)/) };
}

/** @typedef {Awaited<ReturnType<typeof memoryOf>>} Memory */

/**
 * Runs `work` while dumpsys samples each process over and over: their memory before, the most during, and a second
 * after it ended.
 * @template T
 * @param {{ pid: string, name: string }[]} processes @param {() => Promise<T>} work
 */
async function whileSampling(processes, work) {
  const sample = async () => {
    /** @type {Record<string, Memory>} */
    const all = {};
    for (const { pid, name } of processes) all[name] = await memoryOf(pid);
    return all;
  };
  const before = await sample();
  let running = true;
  /** @type {Record<string, Memory>[]} */
  const during = [];
  const sampler = (async () => {
    while (running) during.push(await sample());
  })();
  const result = await work().finally(() => (running = false));
  await sampler;
  await sleep(1000);
  const after = await sample();
  /** @type {Record<string, { before: Memory, most: Memory, after: Memory }>} */
  const memory = {};
  for (const { name } of processes) {
    const most = (/** @type {keyof Memory} */ key) => Math.max(...during.map((all) => all[name][key]));
    memory[name] = {
      before: before[name],
      most: { pss: most("pss"), rss: most("rss"), javaHeap: most("javaHeap") },
      after: after[name],
    };
  }
  return { result, memory, samples: during.length };
}

// The run

say(`installing ${apk}`);
adb("install", "-r", apk);
adb("shell", "pm", "clear", PACKAGE);
let page = await launch();
const webView = await page.run("navigator.userAgent");
report.webView = /Chrome\/[\d.]+/.exec(webView)?.[0] ?? webView;
report.android = adb("shell", "getprop", "ro.build.version.release");
say(`Android ${report.android}, ${report.webView}`);

say("the core's web view has the channel's object");
assert.equal(await page.run("typeof window.marinaraDeviceFiles"), "object");
// Whether this web view sends ArrayBuffers in messages (WEB_MESSAGE_ARRAY_BUFFER), as the plugin's hello says.
report.arrayBuffers = await page.run(`new Promise((resolve) => {
  const channel = window.marinaraDeviceFiles;
  const id = 1e9;
  const listener = (event) => {
    if (typeof event.data !== "string" || !event.data.startsWith("{")) return;
    const answer = JSON.parse(event.data);
    if (answer.id === id) resolve(answer.buffers);
  };
  channel.addEventListener("message", listener);
  channel.postMessage(JSON.stringify({ id, op: "hello" }));
})`);
say(`  the web view ${report.arrayBuffers ? "sends" : "does not send"} ArrayBuffers in messages`);
await openBackend(page, "files");
forwardDriver();

say(
  `the contract's cases over ${SOCKETS ? "a socket" : "the web view's object"}, contents as ` +
    (report.arrayBuffers ? "ArrayBuffers" : "base64 (the web view's only way)"),
);
/** @param {string} name @param {string} root */
async function cases(name, root) {
  const result = await page.run(`(async () => {
    const lines = [];
    const result = await window.qcCases.runCases(window.${name}, {
      root: ${JSON.stringify(root)},
      breakWrites: async () => { await window.qcHost("breakWrites"); return () => window.qcHost("restoreWrites"); },
      breakFolderSync: async (folder) => {
        await window.qcHost("breakFolderSync", folder);
        return () => window.qcHost("restoreFolderSync", folder);
      },
      log: (line) => lines.push(line),
    });
    return { ...result, lines };
  })()`);
  for (const line of result.lines) say(`  ${line}`);
  return result;
}
const buffers = await cases("files", "contract-buffers");
assert.equal((await driver({ cmd: "state" })).roads.files, ROAD, "the road the files took");
const buffersKinds = await kindsOf(page, "files");
say(`  messages sent: ${buffersKinds.sent.join(", ")}; heard: ${buffersKinds.heard.join(", ")}`);
report.cases = { buffers: { ...buffers, kinds: buffersKinds } };
saveReport();

if (SOCKETS) {
  say("the contract's cases over the web view's object, which the files fall back to");
  await openBackend(page, "objectFiles", false, "window.marinaraDeviceFiles");
  const object = await cases("objectFiles", "contract-object");
  assert.equal((await driver({ cmd: "state" })).roads.files, "listener", "the road these took");
  /** @type {any} */ (report.cases).object = { ...object, kinds: await kindsOf(page, "objectFiles") };
  assert.deepEqual(object.failed, [], "every case passes over the web view's object");
  assert.deepEqual(object.skipped, [], "no case was skipped");
}

say("the contract's cases, contents as base64 strings (forced, as on a web view without ArrayBuffer messages)");
await openBackend(page, "base64Files", true, "window.marinaraDeviceFiles");
const base64 = await cases("base64Files", "contract-base64");
const base64Kinds = await kindsOf(page, "base64Files");
say(`  messages sent: ${base64Kinds.sent.join(", ")}; heard: ${base64Kinds.heard.join(", ")}`);
/** @type {any} */ (report.cases).base64 = { ...base64, kinds: base64Kinds };
saveReport();
assert.deepEqual(buffers.failed, [], "every case passes with ArrayBuffers");
assert.deepEqual(base64.failed, [], "every case passes with base64");
assert.deepEqual([...buffers.skipped, ...base64.skipped], [], "no case was skipped");
if (report.arrayBuffers) {
  assert.ok(
    buffersKinds.sent.includes("ArrayBuffer") && buffersKinds.heard.includes("ArrayBuffer"),
    "ArrayBuffers both ways",
  );
}
assert.deepEqual(base64Kinds.sent, ["string"], "only strings were sent with base64 forced");
assert.deepEqual(base64Kinds.heard, ["string"], "only strings came back with base64 forced");

say("timings (numbers only, no pass or fail; an emulator on a PC processor)");
/** @type {Record<string, unknown>} */
const timings = {};
for (const [name, label] of [
  ["files", "ArrayBuffer"],
  ["base64Files", "base64"],
]) {
  for (const size of [100 * 1024, MiB, 5 * MiB, 20 * MiB]) {
    const times = await page.run(`(async () => {
      const backend = window.${name};
      const bytes = window.qcCases.pattern(${size}, 5);
      await backend.makeFolder("timing").catch(() => {});
      const write = [], read = [];
      for (let round = 0; round < 5; round++) {
        let start = performance.now();
        await backend.write("timing/file.bin", bytes);
        write.push(performance.now() - start);
        start = performance.now();
        const back = await backend.read("timing/file.bin");
        read.push(performance.now() - start);
        if (back.byteLength !== bytes.byteLength) throw new Error("the read is " + back.byteLength + " bytes");
      }
      return { write, read };
    })()`);
    const shown = size >= MiB ? `${size / MiB} MiB` : `${size / 1024} KiB`;
    for (const [call, list] of [
      ["write", times.write],
      ["read", times.read],
    ]) {
      const { median, min, max } = (timings[`${label} ${call} ${shown}`] = spread(list));
      say(`  ${label} ${call} ${shown}: ${median} ms (min ${min}, max ${max}, 5 runs)`);
    }
  }
}
await page.run("window.files.remove('timing').then(() => true)");
const unpack = () =>
  execFileSync(ADB, ["exec-in", "run-as", PACKAGE, "tar", "-xf", "-", "-C", DATA], {
    input: manyFiles("bench", 10_000),
    timeout: 600_000,
  });
const onDevice = () => Number(asApp(`find ${DATA}/bench -type f | wc -l`));
const started = Date.now();
unpack();
// adb can return before the device holds every file (once the list found 9,871 of 10,000): wait for the rest, and
// unpack again if they stop coming, so the list is measured against a full folder.
let held = onDevice();
for (let tries = 1; held < 10_000 && tries <= 20; tries++) {
  if (tries === 10) unpack();
  await sleep(1000);
  held = onDevice();
}
say(`  (unpacked 10,000 files in 20 folders through run-as in ${Date.now() - started} ms; the device holds ${held})`);
assert.equal(held, 10_000, "the device holds the 10,000 files");
const listing = await page.run(`(async () => {
  const times = [];
  let count = 0;
  for (let round = 0; round < 5; round++) {
    const start = performance.now();
    const entries = [...(await window.files.list())];
    times.push(performance.now() - start);
    count = entries.filter((entry) => entry.path.startsWith("bench/") && !entry.folder).length;
  }
  const start = performance.now();
  await window.files.remove("bench");
  return { times, count, remove: performance.now() - start };
})()`);
assert.equal(listing.count, 10_000, "the list holds the 10,000 files");
const listed = (timings["list 10,000 files"] = spread(listing.times));
timings["remove a folder of 10,000 files"] = Math.round(listing.remove);
say(`  list of 10,000 files: ${listed.median} ms (min ${listed.min}, max ${listed.max}, 5 runs)`);
say(`  remove of the folder that holds them: ${Math.round(listing.remove)} ms`);
report.timings = timings;
saveReport();

say("parts and copies of 200 MiB (numbers only, no pass or fail; an emulator on a PC processor)");
// Times count only the waits for the app, not the page making or checking the bytes.
await page.run(`(() => {
  const fillParts = ${fillParts.toString()};
  const block = window.qcCases.pattern(65536, 21);
  const time = async (call) => {
    const start = performance.now();
    await call();
    return performance.now() - start;
  };
  window.qcParts = {
    // A new file written part by part, synced after every part or once at the end.
    async write(backend, path, size, syncEach) {
      await window.files.remove(path).catch(() => {});
      const part = new Uint8Array(size);
      let ms = 0;
      for (let at = 0; at < ${TOTAL}; at += size) {
        fillParts(part, at, block);
        ms += await time(() => backend.writePart(path, at, part));
        if (syncEach) ms += await time(() => backend.sync(path));
      }
      if (!syncEach) ms += await time(() => backend.sync(path));
      return ms;
    },
    // Read part by part, each part checked against what it should hold.
    async read(backend, path, size) {
      const want = new Uint8Array(size);
      let ms = 0;
      let wrong = null;
      for (let at = 0; at < ${TOTAL}; at += size) {
        let bytes = new Uint8Array(0);
        ms += await time(async () => {
          bytes = await backend.readPart(path, at, size);
        });
        if (wrong !== null) continue;
        fillParts(want, at, block);
        if (bytes.length !== size) wrong = at + " (" + bytes.length + " bytes)";
        else for (let index = 0; index < size; index++) {
          if (bytes[index] !== want[index]) {
            wrong = String(at + index);
            break;
          }
        }
      }
      return { ms, wrong };
    },
    async copy(path, to) {
      await window.files.remove(to).catch(() => {});
      return time(() => window.files.copy(path, to));
    },
    // The same copy through the page: a part read and a part write of each piece, and one sync.
    async copyThrough(path, to, size) {
      await window.files.remove(to).catch(() => {});
      return time(async () => {
        for (let at = 0; at < ${TOTAL}; at += size) {
          await window.files.writePart(to, at, await window.files.readPart(path, at, size));
        }
        await window.files.sync(to);
      });
    },
    setSize: async (path, size) => [
      await time(() => window.files.setSize(path, size)),
      await time(() => window.files.sync(path)),
    ],
    // A call again and again until the seconds are up, so the memory samples fall while it runs.
    async repeat(seconds, call) {
      const end = performance.now() + seconds * 1000;
      let rounds = 0;
      do {
        await call();
        rounds += 1;
      } while (performance.now() < end);
      return rounds;
    },
  };
  return window.files.makeFolder("perf").then(() => true);
})()`);
/** @type {Record<string, unknown>} */
const parts = {};
const RATE = (/** @type {number} */ ms) => Math.round((TOTAL / MiB / (ms / 1000)) * 10) / 10;
/** Prints and keeps a measurement's spread and its rate. @param {string} what @param {number[]} times */
function partsTiming(what, times) {
  const { median, min, max } = spread(times);
  parts[what] = { median, min, max, runs: times.length, mibPerSecond: RATE(median) };
  say(`  ${what}: ${median} ms, ${RATE(median)} MiB/s (min ${min}, max ${max}, ${times.length} runs)`);
  return median;
}
const partsHash = expectedHash(TOTAL);
const PART_SIZES = [64 * 1024, MiB, 4 * MiB];
/** @type {[string, boolean][]} */
const SYNCS = [
  ["synced after every part", true],
  ["synced once at the end", false],
];
/** @type {Map<string, number[]>} */
const writeTimes = new Map();
const writeName = (/** @type {number} */ size, /** @type {string} */ sync) =>
  `write 200 MiB in ${sizeName(size)} parts, ${sync}`;
// Three rounds of all six, so a slow minute of the emulator falls on each alike.
for (let round = 0; round < 3; round++) {
  for (const size of PART_SIZES) {
    for (const [sync, each] of SYNCS) {
      const ms = await page.run(`window.qcParts.write(window.files, "perf/big.bin", ${size}, ${each})`);
      writeTimes.set(writeName(size, sync), [...(writeTimes.get(writeName(size, sync)) ?? []), ms]);
      if (round === 0) assert.equal(deviceHash("perf/big.bin"), partsHash, `${writeName(size, sync)}: SHA-256`);
    }
  }
}
for (const [what, times] of writeTimes) partsTiming(what, times);
for (const size of PART_SIZES) {
  const every = spread(writeTimes.get(writeName(size, SYNCS[0][0])) ?? []).median;
  const once = spread(writeTimes.get(writeName(size, SYNCS[1][0])) ?? []).median;
  const more = Math.round((every / once - 1) * 100);
  parts[`sync of every ${sizeName(size)} part over one sync`] = `${more}%`;
  say(`  syncing every ${sizeName(size)} part takes ${more}% longer than syncing once at the end`);
}
for (const size of PART_SIZES) {
  const times = [];
  for (let round = 0; round < 3; round++) {
    const { ms, wrong } = await page.run(`window.qcParts.read(window.files, "perf/big.bin", ${size})`);
    assert.equal(wrong, null, `reading 200 MiB in ${sizeName(size)} parts: the first wrong byte`);
    times.push(ms);
  }
  partsTiming(`read 200 MiB in ${sizeName(size)} parts`, times);
}
const base64Write = await page.run(`window.qcParts.write(window.base64Files, "perf/base64.bin", ${MiB}, false)`);
assert.equal(deviceHash("perf/base64.bin"), partsHash, "the part writes in base64: SHA-256");
const base64Read = await page.run(`window.qcParts.read(window.base64Files, "perf/base64.bin", ${MiB})`);
assert.equal(base64Read.wrong, null, "the part reads in base64: the first wrong byte");
partsTiming("base64: write 200 MiB in 1 MiB parts, synced once at the end", [base64Write]);
partsTiming("base64: read 200 MiB in 1 MiB parts", [base64Read.ms]);
await page.run(`window.files.remove("perf/base64.bin").then(() => true)`);
const appCopies = [];
const pageCopies = [];
for (let round = 0; round < 3; round++) {
  appCopies.push(await page.run(`window.qcParts.copy("perf/big.bin", "perf/copy.bin")`));
  pageCopies.push(await page.run(`window.qcParts.copyThrough("perf/big.bin", "perf/page-copy.bin", ${20 * MiB})`));
}
assert.equal(deviceHash("perf/copy.bin"), partsHash, "the app's copy: SHA-256");
assert.equal(deviceHash("perf/page-copy.bin"), partsHash, "the copy through the page: SHA-256");
partsTiming("copy 200 MiB in the app (copy)", appCopies);
partsTiming("copy 200 MiB through the page (20 MiB part reads and part writes, one sync)", pageCopies);
/** @type {[number, string, number | null][]} */
const SIZES = [
  [100 * MiB, "200 MiB to 100 MiB", null],
  [TOTAL, "100 MiB to 200 MiB", 100 * MiB],
  [TOTAL, "200 MiB to the same", null],
  [0, "200 MiB to 0", null],
  [TOTAL, "0 to 200 MiB", 0],
];
for (const [size, what, zerosFrom] of SIZES) {
  const [set, sync] = (await page.run(`window.qcParts.setSize("perf/copy.bin", ${size})`)).map(
    (/** @type {number} */ ms) => Math.round(ms * 10) / 10,
  );
  parts[`set the size from ${what}`] = { set, sync };
  say(`  set the size from ${what}: ${set} ms, then the sync ${sync} ms`);
  if (zerosFrom !== null) assert.equal(deviceHash("perf/copy.bin"), expectedHash(TOTAL, zerosFrom), `${what}: zeros`);
}
if (report.arrayBuffers) {
  // Opening, checking and closing the file on every part write, against a call that touches no file: the same
  // message sent straight on the channel, 1,000 times each, taking turns.
  const perCall = await page.run(`(async () => {
    const channel = window.qcChannel;
    const encoder = new TextEncoder();
    const waiting = new Map();
    let id = 2e9;
    const listener = ({ data }) => {
      if (typeof data !== "string" || !data.startsWith("{")) return;
      const header = JSON.parse(data);
      const answered = waiting.get(header.id);
      waiting.delete(header.id);
      answered?.(header);
    };
    channel.addEventListener("message", listener);
    const call = async (header, bytes) => {
      const head = encoder.encode(JSON.stringify({ ...header, id: ++id }));
      const message = new Uint8Array(4 + head.length + bytes.length);
      new DataView(message.buffer).setUint32(0, head.length);
      message.set(head, 4);
      message.set(bytes, 4 + head.length);
      const start = performance.now();
      const answer = await new Promise((resolve) => {
        waiting.set(id, resolve);
        channel.postMessage(message.buffer);
      });
      if (answer.error) throw new Error(answer.error + ": " + answer.message);
      return performance.now() - start;
    };
    const part = { op: "writePart", path: "perf/tiny.bin", position: 0 };
    const kinds = {
      "hello, which touches no file": [{ op: "hello" }, new Uint8Array(1)],
      "a 1-byte part write": [part, new Uint8Array(1)],
      "a 64 KiB part write": [part, new Uint8Array(65536)],
      "a sync after it": [{ op: "sync", path: "perf/tiny.bin" }, new Uint8Array(1)],
    };
    const times = Object.fromEntries(Object.keys(kinds).map((kind) => [kind, []]));
    for (let round = 0; round < 1100; round++) {
      for (const [kind, [header, bytes]] of Object.entries(kinds)) {
        const ms = await call(header, bytes);
        if (round >= 100) times[kind].push(ms);
      }
    }
    channel.removeEventListener?.("message", listener);
    return times;
  })()`);
  /** @type {Record<string, number>} */
  const means = {};
  for (const [kind, times] of Object.entries(perCall)) {
    const list = /** @type {number[]} */ (times);
    means[kind] = Math.round((list.reduce((sum, ms) => sum + ms, 0) / list.length) * 1000) / 1000;
    const { median } = spread(list);
    say(`  ${kind}: ${means[kind]} ms on average, ${median} ms median (1,000 calls)`);
  }
  const opening = Math.round((means["a 1-byte part write"] - means["hello, which touches no file"]) * 1000);
  parts["per call"] = { means, partWriteOverHello: `${opening} µs` };
  say(`  a 1-byte part write takes ${opening} µs longer than hello on average: opening, checking and closing the file`);
}
const processes = appProcesses();
say(`  memory by process, PSS in MiB (dumpsys meminfo): ${processes.map((item) => item.name).join(", ")}`);
/** @type {[string, string][]} */
const MEMORY_WORK = [
  ["write 200 MiB in 1 MiB parts and sync", `window.qcParts.write(window.files, "perf/memory.bin", ${MiB}, false)`],
  ["read 200 MiB in 1 MiB parts", `window.qcParts.read(window.files, "perf/big.bin", ${MiB})`],
  ["copy 200 MiB in the app", `window.qcParts.copy("perf/big.bin", "perf/memory.bin")`],
  ["copy 200 MiB through the page", `window.qcParts.copyThrough("perf/big.bin", "perf/memory.bin", ${20 * MiB})`],
  [
    "set the size of 200 MiB to 0 and back",
    `window.files.setSize("perf/memory.bin", 0).then(() => window.files.setSize("perf/memory.bin", ${TOTAL}))`,
  ],
];
/** @type {Record<string, unknown>} */
const memory = {};
for (const [what, expression] of MEMORY_WORK) {
  const sampled = await whileSampling(processes, () => page.run(`window.qcParts.repeat(3, () => ${expression})`));
  memory[what] = { rounds: sampled.result, samples: sampled.samples, byProcess: sampled.memory };
  const line = Object.entries(sampled.memory)
    .map(([name, { before, most, after }]) => {
      const heap = name === "app" ? ` (Java heap ${before.javaHeap}, ${most.javaHeap}, ${after.javaHeap})` : "";
      return `${name} ${before.pss} before, ${most.pss} at most, ${after.pss} after${heap}`;
    })
    .join("; ");
  say(`  ${what}, ${sampled.result} times in 3 s, ${sampled.samples} samples while it ran: ${line}`);
}
parts.memory = memory;
await page.run(`Promise.all(["memory", "copy", "page-copy", "tiny"].map((name) =>
  window.files.remove("perf/" + name + ".bin").catch(() => {}))).then(() => true)`);
report.parts = parts;
saveReport();

say("paths that try to leave the data folder are refused, and change nothing");
asApp(
  "mkdir -p files/qc-outside && echo canary > files/qc-canary.txt && echo keep > files/qc-outside/keep.txt && " +
    `mkdir -p ${DATA}/qc-links && echo inside > ${DATA}/qc-inside.txt && cd ${DATA}/qc-links && ` +
    "ln -s ../../../qc-canary.txt out-file && ln -s ../../../qc-outside out-dir && ln -s ../../writing writing && " +
    "ln -s ../qc-inside.txt in-file && ln -s ../../../../shared_prefs prefs && ln -s /data/local/tmp absolute",
);
const outside = () => asApp(`cat files/qc-canary.txt files/qc-outside/keep.txt; ls -a files files/engine ${WRITING}`);
const outsideBefore = outside();
const refusedPaths = [
  "../x",
  "../writing/w0",
  "../../qc-canary.txt",
  "../../../shared_prefs/host.xml",
  "/data/data/net.marinaraengine.app/files/qc-canary.txt",
  "/data/local/tmp/x",
  "/etc/hosts",
  "a/../../x",
  "qc-links/../../x",
  "a/../b",
  "./a",
  "a/./b",
  "a//b",
  "a/",
  "/a",
  "",
  ".",
  "..",
  "a\u0000b",
  "\u0000",
  "x\ud800y",
  "\udc00",
  // Links planted in the data folder: to a file and a folder outside it, to the temporary folder, to a file inside it
  // and to an absolute path. Never followed, whether they lead out or not.
  "qc-links/out-file",
  "qc-links/out-dir",
  "qc-links/out-dir/keep.txt",
  "qc-links/out-dir/new.txt",
  "qc-links/writing",
  "qc-links/writing/w0",
  "qc-links/in-file",
  "qc-links/prefs",
  "qc-links/absolute/x",
];
const access = await page.run(`(async () => {
  const backend = window.files;
  const paths = ${JSON.stringify(refusedPaths)};
  const answers = [];
  const codeOf = async (call) => { try { await call; return "done"; } catch (error) { return error.code ?? "no code"; } };
  const before = JSON.stringify([...(await backend.list())].map((entry) => [entry.path, entry.folder, entry.size]).sort());
  for (const path of paths) {
    const escaped = new TextEncoder().encode("escaped");
    const calls = {
      read: () => backend.read(path),
      readPart: () => backend.readPart(path, 0, 10),
      write: () => backend.write(path, escaped),
      writePart: () => backend.writePart(path, 0, escaped),
      setSize: () => backend.setSize(path, 0),
      sync: () => backend.sync(path),
      remove: () => backend.remove(path),
      makeFolder: () => backend.makeFolder(path),
      renameFrom: () => backend.rename(path, "qc-moved"),
      renameTo: () => backend.rename("qc-inside.txt", path),
      copyFrom: () => backend.copy(path, "qc-copied"),
      copyTo: () => backend.copy("qc-inside.txt", path),
    };
    for (const [call, run] of Object.entries(calls)) answers.push({ path, call, code: await codeOf(run()) });
  }
  const after = JSON.stringify([...(await backend.list())].map((entry) => [entry.path, entry.folder, entry.size]).sort());
  const listed = [...(await backend.list())].map((entry) => entry.path).filter((path) => path.startsWith("qc-"));
  const inside = new TextDecoder().decode(await backend.read("qc-inside.txt"));
  return { answers, unchanged: before === after, listed, inside };
})()`);
const notRefused = access.answers.filter((/** @type {{ code: string }} */ answer) => answer.code !== "EACCES");
say(`  ${access.answers.length - notRefused.length} of ${access.answers.length} calls refused with EACCES`);
for (const answer of notRefused)
  say(`  NOT REFUSED: ${answer.call} ${JSON.stringify(answer.path)} answered ${answer.code}`);
say(`  listed: ${JSON.stringify(access.listed)}`);
report.access = { ...access, answers: undefined, refused: access.answers.length - notRefused.length, notRefused };
assert.deepEqual(notRefused, [], "every path that leaves the data folder or passes a link is refused with EACCES");
assert.ok(access.unchanged, "the refused calls left the list as it was");
assert.deepEqual(access.listed.sort(), ["qc-inside.txt", "qc-links"], "links are never listed");
assert.equal(access.inside, "inside\n");
assert.equal(outside(), outsideBefore, "nothing outside the data folder changed");

// Calls straight on the channel whose path is not a string: refused, not taken as the name "null" or "7". And numbers
// the page's half would not send: refused with EINVAL before the path is looked at.
/** @type {[object, string][]} */
const RAW_CALLS = [
  [{ op: "write", path: null }, "EACCES"],
  [{ op: "write", path: 7 }, "EACCES"],
  [{ op: "write" }, "EACCES"],
  [{ op: "makeFolder", path: { name: "x" } }, "EACCES"],
  [{ op: "rename", path: "qc-inside.txt", to: null }, "EACCES"],
  [{ op: "readPart", path: null, position: 0, length: 1 }, "EACCES"],
  [{ op: "writePart", path: 7, position: 0 }, "EACCES"],
  [{ op: "setSize", size: 0 }, "EACCES"],
  [{ op: "sync", path: null }, "EACCES"],
  [{ op: "sync", path: "../../writing" }, "EACCES"],
  [{ op: "copy", path: "qc-inside.txt", to: null }, "EACCES"],
  [{ op: "copy", path: null, to: "qc-copied" }, "EACCES"],
  [{ op: "readPart", path: "qc-inside.txt", position: -1, length: 1 }, "EINVAL"],
  [{ op: "readPart", path: "qc-inside.txt", position: 1.5, length: 1 }, "EINVAL"],
  [{ op: "readPart", path: "qc-inside.txt", position: "0", length: 1 }, "EINVAL"],
  [{ op: "readPart", path: "qc-inside.txt", position: 2 ** 53, length: 1 }, "EINVAL"],
  [{ op: "readPart", path: "qc-inside.txt", position: 0 }, "EINVAL"],
  [{ op: "readPart", path: null, position: -1, length: 1 }, "EINVAL"],
  [{ op: "writePart", path: "qc-inside.txt", position: Number.MAX_SAFE_INTEGER }, "EINVAL"],
  [{ op: "writePart", path: "qc-inside.txt", position: null }, "EINVAL"],
  [{ op: "setSize", path: "qc-inside.txt", size: -5 }, "EINVAL"],
  [{ op: "setSize", path: "qc-inside.txt", size: 1e300 }, "EINVAL"],
];
const raw = await page.run(`(async () => {
  const channel = window.qcChannel;
  const calls = ${JSON.stringify(RAW_CALLS.map(([call]) => call))};
  const listed = async () => JSON.stringify([...(await window.files.list())].map((entry) => entry.path).sort());
  const before = await listed();
  const answers = new Map();
  const listener = ({ data }) => {
    try {
      const header = JSON.parse(data);
      if (header.id >= 1e9) answers.set(header.id, header.error ?? "done");
    } catch {}
  };
  channel.addEventListener("message", listener);
  calls.forEach((call, index) =>
    channel.postMessage(JSON.stringify({ ...call, id: 1e9 + index }) + (call.op.startsWith("write") ? "\\neA==" : "")),
  );
  const end = Date.now() + 15000;
  while (answers.size < calls.length && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 50));
  channel.removeEventListener?.("message", listener);
  return {
    answers: calls.map((call, index) => [JSON.stringify(call), answers.get(1e9 + index) ?? "no answer"]),
    unchanged: before === (await listed()),
  };
})()`);
say(
  `  calls whose path is not a string or whose numbers are not whole: ${raw.answers.map((/** @type {string[]} */ pair) => pair.join(" ")).join(", ")}`,
);
report.rawCalls = raw;
for (const [index, [call, code]] of raw.answers.entries())
  assert.equal(code, RAW_CALLS[index][1], `${call} is refused`);
assert.ok(raw.unchanged, "the refused calls left the list as it was");

say("removing a folder that holds links removes the links, never what they point to");
await page.run("window.files.remove('qc-links').then(() => true)");
assert.match(asApp(`ls -a ${DATA}/qc-links 2>&1 || true`), /No such file/, "the folder is gone");
assert.equal(asApp(`cat files/qc-canary.txt files/qc-outside/keep.txt; ls -d ${WRITING}`), `canary\nkeep\n${WRITING}`);

say("a frame of the core's origin gets no answer, and changes nothing");
const refusedFrames = () =>
  adb("logcat", "-d", "-s", "MarinaraFiles:W").split("Refused a call from a frame").length - 1;
const framesBefore = refusedFrames();
const frame = await page.run(`(async () => {
  const frame = document.createElement("iframe");
  frame.src = "/check.html";
  document.body.append(frame);
  await new Promise((resolve) => {
    frame.addEventListener("load", resolve, { once: true });
    setTimeout(resolve, 5000);
  });
  const channel = frame.contentWindow?.marinaraDeviceFiles;
  if (!channel) return { object: false };
  let answers = 0;
  channel.addEventListener("message", () => answers++);
  channel.postMessage(JSON.stringify({ id: 1, op: "hello" }));
  channel.postMessage(JSON.stringify({ id: 2, op: "list" }));
  channel.postMessage(JSON.stringify({ id: 3, op: "makeFolder", path: "qc-from-a-frame" }));
  // The socket server's port and secret, which would let the frame open a socket.
  channel.postMessage(JSON.stringify({ id: 0, op: "sockets" }));
  await new Promise((resolve) => setTimeout(resolve, 3000));
  frame.remove();
  const made = [...(await window.files.list())].some((entry) => entry.path === "qc-from-a-frame");
  return { object: true, answers, made };
})()`);
say(`  the frame ${frame.object ? "has" : "does not have"} the object; answers: ${frame.answers ?? 0}`);
report.frame = { ...frame, refusedInLog: refusedFrames() - framesBefore };
if (frame.object) {
  assert.equal(frame.answers, 0, "no answer to a frame");
  assert.equal(frame.made, false, "a frame's makeFolder made nothing");
  await waitFor("the app to log the frame's calls as refused", () => refusedFrames() - framesBefore >= 4, 15_000);
}
saveReport();

if (SOCKETS) {
  say("sockets that end while calls are under way, 20 times: every call is made once");
  // Odd rounds write 8 MiB a time, so that ends fall inside a message and inside the app's write, even ones 100 bytes.
  /** @type {{ sizes: number, calls: number, afterTheEnd: string[] }[]} */
  const ends = [];
  for (let round = 0; round < 20; round++) {
    const size = round % 2 ? 8 * MiB : 100;
    const root = `ends-${round}`;
    const work = page.run(`(async () => {
      const object = await window.qcFiles.openAppFiles({ channel: window.marinaraDeviceFiles });
      // What the app said of the call that had no answer when the socket closed.
      const afterTheEnd = [];
      const moved = async (call) => {
        const ran = await object.moved(call).catch((error) => {
          afterTheEnd.push(String(error));
          throw error;
        });
        afterTheEnd.push(ran ? "it had run" : "it had not run");
        return ran;
      };
      const socket = await window.qcOpenSocket();
      let open = true;
      socket.addEventListener("close", () => (open = false));
      const files = await window.qcSockets.filesOverSocket(socket, { ...object, moved });
      await files.makeFolder("${root}");
      window.qcEnding = ${round};
      let calls = 1;
      let step = 0;
      // Each step fails when a call before it was lost or made twice: a folder made twice exists, one renamed or
      // removed twice is missing.
      for (let left = 3; left > 0; step += 1) {
        if (!open) left -= 1;
        await files.makeFolder("${root}/new");
        await files.write("${root}/new/file", new Uint8Array(${size}).fill(step));
        await files.rename("${root}/new", "${root}/" + step);
        if (step) await files.remove("${root}/" + (step - 1));
        calls += step ? 4 : 3;
      }
      const listed = [...(await files.list())].filter((entry) => entry.path.startsWith("${root}"));
      const held = await files.read("${root}/" + (step - 1) + "/file");
      const right = held.length === ${size} && held.every((byte) => byte === ((step - 1) & 255));
      await files.remove("${root}");
      return { calls, right, last: step - 1, listed: listed.map((entry) => entry.path).sort(), afterTheEnd };
    })()`);
    await Promise.race([work, waitFor("the calls to begin", () => page.run(`window.qcEnding === ${round}`), 30_000)]);
    await sleep(20 + Math.random() * 300);
    await driver({ cmd: "endSockets" });
    const { calls, right, last, listed, afterTheEnd } = await work;
    assert.deepEqual(listed, [root, `${root}/${last}`, `${root}/${last}/file`], "what the calls leave, and no more");
    assert.ok(right, "the last write is whole");
    assert.equal(afterTheEnd.length, 1, "one call had no answer when the socket ended");
    ends.push({ sizes: size, calls, afterTheEnd });
  }
  assert.equal(
    (await driver({ cmd: "state" })).roads.files,
    "listener",
    "the files went on over the web view's object",
  );
  const of = (/** @type {string} */ what) => ends.filter(({ afterTheEnd }) => afterTheEnd[0] === what).length;
  say(
    `  ${ends.reduce((sum, { calls }) => sum + calls, 0)} calls, none lost and none made twice; of the call each end cut ` +
      `off, the app said ${of("it had run")} times that it had run and ${of("it had not run")} times that it had not`,
  );
  report.ends = ends;
  saveReport();
  await page.run("window.qcOpenSocket().then((socket) => ((window.qcChannel = socket), true))");
  await openBackend(page, "files");
}

say("crash safety: the app is stopped while it writes");
/** The names in files/engine/writing. */
const temporaryFiles = () =>
  asApp(`ls -a ${WRITING}`)
    .split(/\s+/)
    .filter((name) => name && name !== "." && name !== "..");
/**
 * Runs `expression` in the page without waiting for it, and stops the app as soon as a temporary file appears in
 * files/engine/writing: a shell on the device, as the app, waits for one with builtins only and ends the app's process
 * at once. am force-stop, which takes longer to start than a fast machine takes to write 20 MiB, then stops what is left
 * of the app, so Android does not start it again. Returns `ls -l` of the folder between the two.
 * @param {string} expression
 */
async function stopWhile(expression) {
  const pid = adb("shell", "pidof", PACKAGE);
  assert.match(pid, /^\d+$/, "the app has one process of that name");
  const stopper = spawn(ADB, [
    "shell",
    `run-as ${PACKAGE} sh -c 'set -- ${WRITING}/*; until [ -e "$1" ]; do set -- ${WRITING}/*; done; ` +
      `kill -9 ${pid}; ls -l ${WRITING}'; am force-stop ${PACKAGE}`,
  ]);
  let seen = "";
  stopper.stdout.on("data", (chunk) => (seen += chunk));
  const stopped = new Promise((resolve) => stopper.on("exit", resolve));
  await sleep(1000);
  page.run(expression).catch(() => {});
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("the app was not stopped while it wrote")), 60_000);
  });
  await Promise.race([stopped, late]).finally(() => clearTimeout(timer));
  page.close();
  await waitFor("the app's process to end", () => !adb("shell", `pidof ${PACKAGE} || true`), 30_000);
  return seen.trim();
}
/** @type {{ round: number, matched: number | null, size: number, stoppedMidWrite: boolean }[]} */
const crashes = [];
for (const round of [1, 2, 3]) {
  // The old file: a pattern. The new versions: every byte the version's number, so a part of one shows.
  await page.run(`(async () => {
    await window.files.makeFolder("crash").catch(() => {});
    await window.files.write("crash/big.bin", window.qcCases.pattern(${20 * MiB}, ${round}));
    window.qcVersions = [1, 2, 3, 4].map((version) => new Uint8Array(${20 * MiB}).fill(version));
    return true;
  })()`);
  assert.deepEqual(temporaryFiles(), [], "no temporary file before the writes");
  // Four 20 MiB versions sent back to back, none awaited, so the plugin writes one after another until the stop.
  const seen = await stopWhile(
    "window.qcVersions.forEach((bytes) => window.files.write('crash/big.bin', bytes).catch(() => {})), true",
  );
  const left = temporaryFiles();
  page = await launch();
  await openBackend(page, "files");
  const after = await page.run(`(async () => {
    const bytes = await window.files.read("crash/big.bin");
    const old = window.qcCases.pattern(${20 * MiB}, ${round});
    let matched = null;
    if (bytes.length === old.length && old.every((byte, index) => bytes[index] === byte)) matched = 0;
    else if (bytes.length === ${20 * MiB} && [1, 2, 3, 4].includes(bytes[0]) && bytes.every((byte) => byte === bytes[0]))
      matched = bytes[0];
    const listed = [...(await window.files.list())].filter((entry) => entry.path.startsWith("crash"));
    return { size: bytes.length, matched, listed: listed.map((entry) => [entry.path, entry.size]) };
  })()`);
  const leftAfterStart = temporaryFiles();
  const was = after.matched === 0 ? "the old one" : after.matched ? `new version ${after.matched}` : "NEITHER";
  say(
    `  round ${round}: stopped while ${seen.trim().split("\n").slice(1).join("; ")} was being written; ` +
      `${left.length ? `the stop left ${left.join(", ")} in the temporary folder` : "the stop came between writes"}. ` +
      `After the restart the file is ${was}, whole (${after.size} bytes), and the temporary folder holds ${leftAfterStart.length} files`,
  );
  crashes.push({
    round,
    writing: seen.trim(),
    leftByStop: left,
    ...after,
    leftAfterStart,
    stoppedMidWrite: left.length > 0,
  });
  assert.notEqual(after.matched, null, "the file is the old one or a new one, whole");
  assert.deepEqual(after.listed, [
    ["crash", 0],
    ["crash/big.bin", 20 * MiB],
  ]);
  assert.deepEqual(leftAfterStart, [], "the start cleared the temporary folder");
}
assert.ok(
  crashes.some((crash) => crash.stoppedMidWrite),
  "at least one stop came in the middle of a write (it left a temporary file)",
);
report.crashes = crashes;
saveReport();

say("crash safety: the app is stopped while it copies 200 MiB");
const oldTarget = pattern(MiB, 9);
const oldTargetHash = createHash("sha256").update(oldTarget).digest("hex");
/** @type {Record<string, unknown>[]} */
const copyCrashes = [];
for (const round of [1, 2, 3]) {
  // Rounds 1 and 3 copy over an old file, round 2 to a name with nothing there.
  const over = round !== 2;
  await page.run(`(async () => {
    await window.files.remove("perf/target.bin").catch(() => {});
    if (${over}) await window.files.write("perf/target.bin", window.qcCases.pattern(${MiB}, 9));
    return true;
  })()`);
  assert.deepEqual(temporaryFiles(), [], "no temporary file before the copies");
  // Three copies sent back to back, none awaited.
  const seen = await stopWhile(
    "[1, 2, 3].forEach(() => window.files.copy('perf/big.bin', 'perf/target.bin').catch(() => {})), true",
  );
  const left = temporaryFiles();
  const target = deviceHash("perf/target.bin");
  const source = deviceHash("perf/big.bin");
  page = await launch();
  await openBackend(page, "files");
  const listed = await page.run(`(async () => [...(await window.files.list())]
    .filter((entry) => entry.path.startsWith("perf"))
    .map((entry) => [entry.path, entry.size])
    .sort(([a], [b]) => (a < b ? -1 : 1)))()`);
  const leftAfterStart = temporaryFiles();
  const was =
    target === partsHash
      ? "the whole copy"
      : target === oldTargetHash
        ? "the old file"
        : target === "missing"
          ? "none"
          : "NEITHER";
  say(
    `  round ${round}: stopped while ${seen.split("\n").slice(1).join("; ")} was being written; ` +
      `${left.length ? `the stop left ${left.join(", ")} in the temporary folder` : "the stop came between copies"}. ` +
      `After the restart the target is ${was}, and the temporary folder holds ${leftAfterStart.length} files`,
  );
  copyCrashes.push({
    round,
    over,
    writing: seen,
    leftByStop: left,
    was,
    listed,
    leftAfterStart,
    stoppedMidCopy: left.length > 0,
  });
  assert.ok(
    was === "the whole copy" || was === (over ? "the old file" : "none"),
    "the target is the old one, none or the copy",
  );
  assert.equal(source, partsHash, "the copy's source is as it was");
  const size = was === "the whole copy" ? TOTAL : was === "the old file" ? MiB : null;
  assert.deepEqual(listed, [
    ["perf", 0],
    ["perf/big.bin", TOTAL],
    ...(size === null ? [] : [["perf/target.bin", size]]),
  ]);
  assert.deepEqual(leftAfterStart, [], "the start cleared the temporary folder");
}
assert.ok(
  copyCrashes.some((crash) => crash.stoppedMidCopy),
  "at least one stop came in the middle of a copy (it left a temporary file)",
);
report.copyCrashes = copyCrashes;
await page.run("window.files.remove('perf').then(() => true)");
saveReport();

say("the connect screen and a site the app connects to have no channel, nor do the app's frames in the site");
const site = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://site").pathname;
  if (path === "/api/health") return response.writeHead(200, { "Content-Type": "application/json" }).end("{}");
  response
    .writeHead(200, { "Content-Type": "text/html" })
    .end('<!doctype html><p>a site that stands in for an Engine</p><iframe src="https://localhost/"></iframe>');
});
await new Promise((resolve) => site.listen(0, "127.0.0.1", () => resolve(undefined)));
site.unref();
const sitePort = /** @type {import("node:net").AddressInfo} */ (site.address()).port;
// The device's own loopback, carried to this computer by adb, so a phone on USB reaches the site as an emulator does.
adb("reverse", `tcp:${sitePort}`, `tcp:${sitePort}`);
process.once("exit", () => {
  try {
    adb("reverse", "--remove", `tcp:${sitePort}`);
  } catch {
    // The device is gone, and the rule with it.
  }
});
const siteOrigin = `http://127.0.0.1:${sitePort}`;
// Capacitor's web view: the connect screen, then the sites. It never had the debug binding of the core's page.
const ui = await openWebView({}, APP_ORIGIN, 9335);
await waitFor("the connect screen", () =>
  ui.run("document.readyState === 'complete' && !!document.querySelector('form')"),
);
const onConnectScreen = await ui.run(
  "['marinaraDeviceFiles', 'marinaraHostHttp', 'marinaraCoreRelay'].filter((name) => name in window)",
);
say(
  `  the connect screen has ${onConnectScreen.length ? onConnectScreen.join(", ") : "none of the channels' objects"}`,
);
assert.deepEqual(onConnectScreen, [], "the connect screen has no channel's object");
report.connectScreen = onConnectScreen;
/** Types an address into the connect screen and connects. @param {string} address */
async function connect(address) {
  await ui.run(
    `(() => { const field = document.getElementById('address'); field.value = ${JSON.stringify(address)}; ` +
      "document.querySelector('form').requestSubmit(); return true; })()",
  );
}
await waitFor("the connect screen", () => ui.run("Boolean(document.documentElement.dataset.view)"));
// The core's page keeps its call to this script (breakWrites) no longer.
const { heard: heardBefore, ran: ranBefore } = page.host;
const modeOfWriting = () => asApp(`ls -ld ${WRITING}`).split(/\s+/)[0];
const writingModeBefore = modeOfWriting();
await page.closeHost();
await connect(siteOrigin);
await waitFor(
  "the site's page and its frame",
  () => ui.run(`location.origin === ${JSON.stringify(siteOrigin)} && document.readyState === 'complete'`),
  60_000,
);
await sleep(2000);
const engineSide = await ui.run(`({
  object: typeof window.marinaraDeviceFiles,
  bridge: typeof window.androidBridge + " " + typeof window.Capacitor,
  runner: (() => {
    try {
      window.qcHostCall(JSON.stringify({ id: 1, name: "breakWrites" }));
      return "called";
    } catch (error) {
      return error.name;
    }
  })(),
  frame: (() => {
    try {
      return typeof document.querySelector("iframe").contentWindow.marinaraDeviceFiles;
    } catch (error) {
      return error.name;
    }
  })(),
})`);
await sleep(1500);
const writingMode = modeOfWriting();
say(
  `  on ${siteOrigin}: the object is ${engineSide.object}, the bridge ${engineSide.bridge}, the app's frame gives ` +
    `${engineSide.frame}; its call to this script (${engineSide.runner}) reached this script ${page.host.heard - heardBefore + ui.host.heard} times and ran ${page.host.ran - ranBefore + ui.host.ran} host calls, ` +
    `and the temporary folder is ${writingMode}`,
);
assert.equal(engineSide.object, "undefined");
assert.equal(engineSide.bridge, "undefined undefined");
assert.equal(page.host.ran + ui.host.ran, ranBefore, "a call from the site's page ran nothing in this script");
assert.equal(writingMode, writingModeBefore, "the temporary folder's permissions are as they were");
assert.equal(engineSide.frame, "SecurityError");
report.siteSide = engineSide;
if (values.remote) {
  adb("shell", "am", "start", "-W", "-a", `${PACKAGE}.CHANGE_SERVER`, "-n", ACTIVITY);
  await waitFor("the connect screen", () =>
    ui.run("location.origin === 'https://localhost' && Boolean(document.documentElement.dataset.view)"),
  );
  await connect(values.remote);
  const remoteOrigin = new URL(values.remote).origin;
  await waitFor(
    "the Engine's page",
    () => ui.run(`location.origin === ${JSON.stringify(remoteOrigin)} && document.readyState === 'complete'`),
    120_000,
  );
  const engine = await ui.run(
    "['marinaraDeviceFiles', 'marinaraHostHttp', 'marinaraCoreRelay'].filter((name) => name in window).join(',') + ' ' + location.pathname",
  );
  say(
    `  on the Engine at ${values.remote}: the channels' objects: "${engine.split(" ")[0]}" (none), at ${engine.split(" ")[1]}`,
  );
  assert.match(engine, /^ \//);
  report.engineSide = engine;
}
site.close();
report.finished = new Date().toISOString();
saveReport();
writeFileSync(join(out, "device-files-logcat.txt"), adb("logcat", "-d", "-s", "MarinaraFiles:*", "AndroidRuntime:E"));
ui.close();
page.close();
say("passed");
