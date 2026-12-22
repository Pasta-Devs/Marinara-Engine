// @ts-check
// The Engine's files in the Android app's own folder, on an emulator (#11270). No npm dependencies. CI runs it
// (.github/workflows/mobile-app.yml) after scripts/perf/setup-android.sh boots the emulator, before the smoke check.
//
//   node mobile/scripts/emulator-device-files.mjs <apk> [--remote http://<an Engine>:7860] [--out <dir>]
//
// It installs the app, clears its data and stays on the app's own page (https://localhost, the connect screen), where
// it loads mobile/core/device-files.mjs and the contract's cases (device-files-cases.mjs) through Chrome DevTools, which
// debug builds open to adb. Then:
// 1. the cases against DeviceFilesPlugin, once with contents as ArrayBuffers and once with base64 strings forced;
// 2. timings: writes and reads of 100 KiB to 20 MiB, and a list of 10,000 files (printed, never pass or fail);
// 3. who reaches the files: paths that try to leave the data folder, links planted with run-as, a frame on the app's
//    own page, and the page of a site the app connects to (and of --remote, a real Engine, when given);
// 4. crash safety: the app is stopped (am force-stop) while it writes, and the file must be the old one or a new one,
//    whole, with no temporary file listed or left after the next start.
// It prints a line per check and writes device-files.json to --out. Page.setBypassCSP lets the connect screen load
// the two modules from blob: addresses; the app's own Content-Security-Policy allows only its own files.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const PACKAGE = "net.marinaraengine.app";
const ACTIVITY = `${PACKAGE}/.MainActivity`;
const DEVTOOLS_PORT = 9334;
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
 * The app's web view through Chrome DevTools. `hosts` are the calls the page may make to this script
 * (window.qcHost(name)), such as breaking the app's writes for a case.
 * @param {Record<string, () => void>} hosts
 */
async function openWebView(hosts) {
  const pid = await waitFor("the app's process", () => adb("shell", "pidof", PACKAGE));
  adb("forward", `tcp:${DEVTOOLS_PORT}`, `localabstract:webview_devtools_remote_${pid}`);
  /** @type {{ type: string, webSocketDebuggerUrl: string }} */
  const target = await waitFor("the web view's page", async () => {
    const pages = await (await fetch(`http://127.0.0.1:${DEVTOOLS_PORT}/json`)).json();
    return pages.find((/** @type {{ type: string }} */ page) => page.type === "page");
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
      const { id, name } = JSON.parse(message.params.payload);
      let failure = null;
      try {
        hosts[name]();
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
        adb("forward", "--remove", `tcp:${DEVTOOLS_PORT}`);
      } catch {
        // The app was stopped and adb dropped the forward with it.
      }
    },
  };
}

/** @typedef {Awaited<ReturnType<typeof openWebView>>} Page */

/** Calls to this script that the cases make from the page: writes fail while files/engine/writing is read-only. */
const hosts = {
  breakWrites: () => asApp(`chmod 500 ${WRITING}`),
  restoreWrites: () => asApp(`chmod 700 ${WRITING}`),
};

/** Starts the app on its own page and loads the two modules into it, as window.qcFiles and window.qcCases. */
async function launch() {
  adb("shell", "am", "start", "-W", "-n", ACTIVITY);
  const page = await openWebView(hosts);
  const ready = () =>
    page.run("location.origin === 'https://localhost' && document.readyState === 'complete' && !window.qcOld");
  await waitFor("the app's own page", ready);
  await page.send("Page.setBypassCSP", { enabled: true });
  await page.run("window.qcOld = true");
  await page.send("Page.reload", { ignoreCache: true });
  await waitFor("the app's own page after a reload", ready);
  await page.send("Runtime.enable");
  await page.send("Runtime.addBinding", { name: "qcHostCall" });
  const loaded = await page.run(`(async () => {
    const load = (source) => import(URL.createObjectURL(new Blob([source], { type: "text/javascript" })));
    window.qcFiles = await load(${JSON.stringify(BACKEND_SOURCE)});
    window.qcCases = await load(${JSON.stringify(CASES_SOURCE)});
    const waiting = new Map();
    let next = 0;
    window.qcHost = (name) => new Promise((resolve, reject) => {
      waiting.set(++next, { resolve, reject });
      window.qcHostCall(JSON.stringify({ id: next, name }));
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
              kinds.heard.add(typeof event.data === "string" ? "string" : event.data.constructor.name);
              listener(event);
            });
          },
        },
      };
    };
    return typeof window.qcFiles.openAppFiles + " " + typeof window.qcCases.runCases;
  })()`);
  assert.equal(loaded, "function function");
  return page;
}

/**
 * Opens a backend in the page as window[name], with contents as base64 when `base64`.
 * @param {Page} page @param {string} name
 */
async function openBackend(page, name, base64 = false) {
  await page.run(`(async () => {
    const watched = window.qcKinds(window.marinaraDeviceFiles);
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

// The run

say(`installing ${apk}`);
adb("install", "-r", apk);
adb("shell", "pm", "clear", PACKAGE);
let page = await launch();
const webView = await page.run("navigator.userAgent");
report.webView = /Chrome\/[\d.]+/.exec(webView)?.[0] ?? webView;
report.android = adb("shell", "getprop", "ro.build.version.release");
say(`Android ${report.android}, ${report.webView}`);

say("the app's own page has the channel's object");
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

say(`the contract's cases, contents as ${report.arrayBuffers ? "ArrayBuffers" : "base64 (the web view's only way)"}`);
/** @param {string} name @param {string} root */
async function cases(name, root) {
  const result = await page.run(`(async () => {
    const lines = [];
    const result = await window.qcCases.runCases(window.${name}, {
      root: ${JSON.stringify(root)},
      breakWrites: async () => { await window.qcHost("breakWrites"); return () => window.qcHost("restoreWrites"); },
      log: (line) => lines.push(line),
    });
    return { ...result, lines };
  })()`);
  for (const line of result.lines) say(`  ${line}`);
  return result;
}
const buffers = await cases("files", "contract-buffers");
const buffersKinds = await kindsOf(page, "files");
say(`  messages sent: ${buffersKinds.sent.join(", ")}; heard: ${buffersKinds.heard.join(", ")}`);
report.cases = { buffers: { ...buffers, kinds: buffersKinds } };
saveReport();

say("the contract's cases, contents as base64 strings (forced, as on a web view without ArrayBuffer messages)");
await openBackend(page, "base64Files", true);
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
    const calls = {
      read: () => backend.read(path),
      write: () => backend.write(path, new TextEncoder().encode("escaped")),
      remove: () => backend.remove(path),
      makeFolder: () => backend.makeFolder(path),
      renameFrom: () => backend.rename(path, "qc-moved"),
      renameTo: () => backend.rename("qc-inside.txt", path),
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

// Calls straight on the channel whose path is not a string: refused, not taken as the name "null" or "7".
const raw = await page.run(`(async () => {
  const channel = window.marinaraDeviceFiles;
  const calls = [
    { op: "write", path: null },
    { op: "write", path: 7 },
    { op: "write" },
    { op: "makeFolder", path: { name: "x" } },
    { op: "rename", path: "qc-inside.txt", to: null },
  ];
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
    channel.postMessage(JSON.stringify({ ...call, id: 1e9 + index }) + (call.op === "write" ? "\\neA==" : "")),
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
  `  calls whose path is not a string: ${raw.answers.map((/** @type {string[]} */ pair) => pair.join(" ")).join(", ")}`,
);
report.rawCalls = raw;
for (const [call, code] of raw.answers) assert.equal(code, "EACCES", `${call} is refused`);
assert.ok(raw.unchanged, "the refused calls left the list as it was");

say("removing a folder that holds links removes the links, never what they point to");
await page.run("window.files.remove('qc-links').then(() => true)");
assert.match(asApp(`ls -a ${DATA}/qc-links 2>&1 || true`), /No such file/, "the folder is gone");
assert.equal(asApp(`cat files/qc-canary.txt files/qc-outside/keep.txt; ls -d ${WRITING}`), `canary\nkeep\n${WRITING}`);

say("a frame of the app's own origin gets no answer, and changes nothing");
const refusedFrames = () =>
  adb("logcat", "-d", "-s", "MarinaraFiles:W").split("Refused a call from a frame").length - 1;
const framesBefore = refusedFrames();
const frame = await page.run(`(async () => {
  const frame = document.createElement("iframe");
  frame.src = "/";
  document.body.append(frame);
  await new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
  const channel = frame.contentWindow.marinaraDeviceFiles;
  if (!channel) return { object: false };
  let answers = 0;
  channel.addEventListener("message", () => answers++);
  channel.postMessage(JSON.stringify({ id: 1, op: "hello" }));
  channel.postMessage(JSON.stringify({ id: 2, op: "list" }));
  channel.postMessage(JSON.stringify({ id: 3, op: "makeFolder", path: "qc-from-a-frame" }));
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
  await waitFor("the app to log the frame's calls as refused", () => refusedFrames() - framesBefore >= 3, 15_000);
}
saveReport();

say("crash safety: the app is stopped while it writes");
/** The names in files/engine/writing. */
const temporaryFiles = () =>
  asApp(`ls -a ${WRITING}`)
    .split(/\s+/)
    .filter((name) => name && name !== "." && name !== "..");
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
  // As the app on the emulator: wait (with shell builtins only) for a write's temporary file, then stop the app.
  const stopper = spawn(ADB, [
    "shell",
    `run-as ${PACKAGE} sh -c 'set -- ${WRITING}/*; until [ -e "$1" ]; do set -- ${WRITING}/*; done; ls -l ${WRITING}'; ` +
      `am force-stop ${PACKAGE}`,
  ]);
  let seen = "";
  stopper.stdout.on("data", (chunk) => (seen += chunk));
  const stopped = new Promise((resolve) => stopper.on("exit", resolve));
  await sleep(1000);
  // Four 20 MiB versions sent back to back, none awaited, so the plugin writes one after another until the stop.
  page
    .run("window.qcVersions.forEach((bytes) => window.files.write('crash/big.bin', bytes).catch(() => {})), true")
    .catch(() => {});
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("the app was not stopped during a write")), 60_000);
  });
  await Promise.race([stopped, late]).finally(() => clearTimeout(timer));
  page.close();
  await waitFor("the app's process to end", () => !adb("shell", `pidof ${PACKAGE} || true`), 30_000);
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

say("a site the app connects to has no channel and cannot reach the app's frames");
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
/** Types an address into the connect screen and connects. @param {string} address */
async function connect(address) {
  await page.run(
    `(() => { const field = document.getElementById('address'); field.value = ${JSON.stringify(address)}; ` +
      "document.querySelector('form').requestSubmit(); return true; })()",
  );
}
await waitFor("the connect screen's form", () => page.run("!document.querySelector('form').hidden"));
// The pages from here on are not the app's: this script's own call (breakWrites) closes before they load.
const { heard: heardBefore, ran: ranBefore } = page.host;
const modeOfWriting = () => asApp(`ls -ld ${WRITING}`).split(/\s+/)[0];
const writingModeBefore = modeOfWriting();
await page.closeHost();
await connect(siteOrigin);
await waitFor(
  "the site's page and its frame",
  () => page.run(`location.origin === ${JSON.stringify(siteOrigin)} && document.readyState === 'complete'`),
  60_000,
);
await sleep(2000);
const engineSide = await page.run(`({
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
    `${engineSide.frame}; its call to this script (${engineSide.runner}) reached this script ${page.host.heard - heardBefore} times and ran ${page.host.ran - ranBefore} host calls, ` +
    `and the temporary folder is ${writingMode}`,
);
assert.equal(engineSide.object, "undefined");
assert.equal(engineSide.bridge, "undefined undefined");
assert.equal(page.host.ran, ranBefore, "a call from the site's page ran nothing in this script");
assert.equal(writingMode, writingModeBefore, "the temporary folder's permissions are as they were");
assert.equal(engineSide.frame, "SecurityError");
report.siteSide = engineSide;
if (values.remote) {
  adb("shell", "am", "start", "-W", "-a", `${PACKAGE}.CHANGE_SERVER`, "-n", ACTIVITY);
  await waitFor("the connect screen", () =>
    page.run("location.origin === 'https://localhost' && !document.querySelector('form').hidden"),
  );
  await connect(values.remote);
  const remoteOrigin = new URL(values.remote).origin;
  await waitFor(
    "the Engine's page",
    () => page.run(`location.origin === ${JSON.stringify(remoteOrigin)} && document.readyState === 'complete'`),
    120_000,
  );
  const engine = await page.run("typeof window.marinaraDeviceFiles + ' ' + location.pathname");
  say(`  on the Engine at ${values.remote}: the object is ${engine}`);
  assert.match(engine, /^undefined /);
  report.engineSide = engine;
}
site.close();
report.finished = new Date().toISOString();
saveReport();
writeFileSync(join(out, "device-files-logcat.txt"), adb("logcat", "-d", "-s", "MarinaraFiles:*", "AndroidRuntime:E"));
page.close();
say("passed");
