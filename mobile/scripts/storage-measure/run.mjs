// MEASUREMENT ONLY (issue #11270, branch chore/phone-storage-measure; not for merge). Where a phone keeps the Engine's
// files, and how the app's web view reads, writes and lists them. No npm dependencies.
//
//   node mobile/scripts/storage-measure/run.mjs <debug apk> [--out dir] [--repeats 5] [--quick] [--no-cold]
//
// It installs the app on the device adb sees, stays on the app's own page (https://localhost, the connect screen),
// and runs page.js there through Chrome DevTools, which debug builds open to adb. It turns off the page's
// Content-Security-Policy for that session (Page.setBypassCSP) so the page can start a worker from a blob and fetch
// the app's files. Results go to <out>/results.json and a markdown summary to stdout. Every test file is removed at the
// end, and the app's data is cleared ("Clear storage") as the last durability check.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const PACKAGE = "net.marinaraengine.app";
const ACTIVITY = `${PACKAGE}/.MainActivity`;
const DEVTOOLS_PORT = 9334;
const ADB = process.env.ADB ?? "adb";
const PAGE_SOURCE = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "page.js"), "utf8");

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string", default: "/tmp/storage-measure" },
    repeats: { type: "string", default: "5" },
    quick: { type: "boolean", default: false },
    "no-cold": { type: "boolean", default: false },
  },
});
const [apk] = positionals;
if (!apk) throw new Error("Usage: run.mjs <apk> [--out dir] [--repeats n] [--quick] [--no-cold]");
const out = values.out ?? "/tmp/storage-measure";
mkdirSync(out, { recursive: true });
const repeats = Number(values.repeats);
const quick = values.quick;
const WAYS = ["A1", "A2", "A3", "A3m", "B1", "B2"];
const LIST_WAYS = ["A1", "A3", "B1", "B2"];
const SIZES = quick ? [102_400, 1_048_576] : [102_400, 1_048_576, 5_242_880, 20_971_520];
const COUNTS = quick ? [1000] : [1000, 10_000, 50_000];
const COLD_COUNT = quick ? 1000 : 10_000;

const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @param {string[]} args */
const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8", timeout: 300_000, maxBuffer: 64e6 }).trim();
const tryAdb = (/** @type {string[]} */ ...args) => {
  try {
    return adb(...args);
  } catch (error) {
    return `failed: ${error instanceof Error ? error.message.split("\n")[0] : error}`;
  }
};
const log = (/** @type {string} */ text) => console.error(`[storage-measure] ${text}`);

async function waitFor(what, test, timeoutMs = 90_000) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const value = await test();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw new Error(`Timed out waiting for ${what}${lastError instanceof Error ? ` (${lastError.message})` : ""}`);
}

/** The app's web view through Chrome DevTools. */
async function openWebView() {
  const pid = await waitFor("the app's process", () => adb("shell", "pidof", PACKAGE));
  // A crashed app answers nothing: watch its process so a call fails at once rather than at its time limit.
  const whileAlive = (promise) => {
    let timer;
    const died = new Promise((_, reject) => {
      timer = setInterval(() => {
        const now = tryAdb("shell", "pidof", PACKAGE);
        if (now !== pid) reject(new Error(`the app's process ${pid} is gone (pidof: ${now})`));
      }, 10_000);
    });
    return Promise.race([promise, died]).finally(() => clearInterval(timer));
  };
  tryAdb("forward", "--remove", `tcp:${DEVTOOLS_PORT}`);
  adb("forward", `tcp:${DEVTOOLS_PORT}`, `localabstract:webview_devtools_remote_${pid}`);
  const target = await waitFor("the web view's page", async () => {
    const pages = await (await fetch(`http://127.0.0.1:${DEVTOOLS_PORT}/json`)).json();
    return pages.find((page) => page.type === "page");
  });
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const pending = new Map();
  let nextId = 0;
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    const settle = pending.get(message.id);
    pending.delete(message.id);
    if (typeof settle === "function") settle(message);
  };
  const send = (method, params = {}, timeoutMs = 60_000) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} got no answer in ${timeoutMs / 1000} s`));
      }, timeoutMs);
      pending.set(id, (message) => {
        clearTimeout(timer);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const run = async (expression, timeoutMs = 60_000) => {
    const { result, exceptionDetails } = await send(
      "Runtime.evaluate",
      { expression, returnByValue: true, awaitPromise: true },
      timeoutMs,
    );
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  return {
    send,
    run,
    /** Calls storageMeasure[name](args) in the page. */
    call: (name, args = {}, timeoutMs = 900_000) =>
      whileAlive(run(`storageMeasure.${name}(${JSON.stringify(args)})`, timeoutMs)),
    close() {
      try {
        socket.close();
      } catch {
        // gone
      }
    },
  };
}

const connectScreenReady = (page) =>
  page.run("location.origin === 'https://localhost' && document.readyState === 'complete' && !!window.Capacitor");

/** Starts the app afresh and loads page.js into its page. Drops the system's file cache first when it can. */
async function launch({ dropCaches = false } = {}) {
  adb("shell", "am", "force-stop", PACKAGE);
  if (dropCaches && root) tryAdb("shell", "sync; echo 3 > /proc/sys/vm/drop_caches");
  adb("shell", "input", "keyevent", "KEYCODE_WAKEUP");
  adb("shell", "am", "start", "-W", "-n", ACTIVITY);
  const page = await openWebView();
  await waitFor("the app's page", () => connectScreenReady(page));
  await page.send("Page.setBypassCSP", { enabled: true });
  await page.send("Page.reload", { ignoreCache: true });
  await sleep(1000);
  await waitFor("the app's page after the reload", () => connectScreenReady(page));
  await page.run(`${PAGE_SOURCE}\n;true`);
  const env = await page.call("init", {}, 60_000);
  return { page, env };
}

// The listing dataset for the app's folder, unpacked from a tar through run-as (a debug build allows it).

function datasetContents(index) {
  const length = 100 + ((index * 37) % 300);
  const base = `{"i":${index},"pad":""}`;
  return `{"i":${index},"pad":"${"x".repeat(length - base.length)}"}`;
}
function datasetPath(root, count, index) {
  const folder = index < count / 2 ? 0 : 1 + (index % 29);
  return `${root}/d${String(folder).padStart(2, "0")}/f-${String(index).padStart(6, "0")}.json`;
}
const datasetBytes = (count) => {
  let total = 0;
  for (let index = 0; index < count; index++) total += datasetContents(index).length;
  return total;
};

function tarEntry(name, data, mtime) {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, "utf8");
  const folder = data === null;
  header.write(folder ? "0000700\0" : "0000600\0", 100);
  header.write("0000000\0", 108);
  header.write("0000000\0", 116);
  const size = folder ? 0 : data.length;
  header.write(`${size.toString(8).padStart(11, "0")}\0`, 124);
  header.write(`${Math.floor(mtime).toString(8).padStart(11, "0")}\0`, 136);
  header.fill(" ", 148, 156);
  header.write(folder ? "5" : "0", 156);
  header.write("ustar\0", 257);
  header.write("00", 263);
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
  if (folder) return [header];
  const padding = (512 - (size % 512)) % 512;
  return padding ? [header, data, Buffer.alloc(padding)] : [header, data];
}

function datasetTar(root, count) {
  const mtime = Date.now() / 1000;
  const parts = [];
  const folders = new Set(["bench/", `${root}/`]);
  for (let index = 0; index < count; index++) folders.add(`${dirname(datasetPath(root, count, index))}/`);
  for (const folder of folders) parts.push(...tarEntry(folder, null, mtime));
  for (let index = 0; index < count; index++) {
    parts.push(...tarEntry(datasetPath(root, count, index), Buffer.from(datasetContents(index)), mtime));
  }
  parts.push(Buffer.alloc(1024));
  return Buffer.concat(parts);
}

// Results

const results = {
  started: new Date().toISOString(),
  options: { repeats, quick, sizes: SIZES, counts: COUNTS },
  device: {},
  env: null,
  tests: [],
  durability: {},
  problems: [],
  crashes: [],
};
const saveResults = () => writeFileSync(join(out, "results.json"), `${JSON.stringify(results, null, 2)}\n`);
function record(entry, extra = {}) {
  const row = { ...entry, ...extra };
  results.tests.push(row);
  const summary = Object.entries(row.samples ?? {})
    .map(([name, list]) => `${name} ${median(list)} ms`)
    .join(", ");
  log(
    `${row.test} ${row.way}${extra.size ? ` ${extra.size}` : ""}${extra.count ? ` ${extra.count}` : ""}: ${row.error ? `ERROR ${row.error.split("\n")[0]}` : summary}`,
  );
  if (row.error) results.problems.push(`${row.test} ${row.way} ${JSON.stringify(extra)}: ${row.error.split("\n")[0]}`);
  saveResults();
}
function median(list) {
  if (!list?.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round(((sorted[middle - 1] + sorted[middle]) / 2) * 100) / 100;
}

/** Runs one test in the page. When it fails outright (the app died), records why and starts the app again. */
async function step(name, args, extra = {}) {
  try {
    record(await page.call(name, args), extra);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    record({ way: args.way ?? "-", test: name, samples: {}, error: message }, extra);
    results.crashes.push({
      test: name,
      args,
      logcat: tryAdb(
        "logcat",
        "-d",
        "-t",
        "2000",
        "AndroidRuntime:E",
        "DEBUG:E",
        "chromium:E",
        "ActivityManager:I",
        "*:S",
      )
        .split("\n")
        .filter((line) => !line.includes("ActivityManager") || /died|crash|kill|low memory|ANR/i.test(line))
        .slice(-80),
    });
    page.close();
    ({ page, env } = await launch());
  }
}

// The run

log(`installing ${apk}`);
// A root shell (emulator images with Google APIs allow one) can drop the system's file cache before a cold listing.
let root = /uid=0/.test(tryAdb("shell", "id"));
if (!root) {
  tryAdb("root");
  await sleep(3000);
  tryAdb("wait-for-device");
  const id = await waitFor(
    "adb after root",
    () => {
      const answer = tryAdb("shell", "id");
      return answer.startsWith("failed") ? null : answer;
    },
    60_000,
  );
  root = /uid=0/.test(id);
}
adb("install", "-r", apk);
adb("shell", "pm", "clear", PACKAGE);
tryAdb("shell", "svc", "power", "stayon", "true");
tryAdb("shell", "settings", "put", "system", "screen_off_timeout", "1800000");
results.device = {
  model: tryAdb("shell", "getprop", "ro.product.model"),
  android: tryAdb("shell", "getprop", "ro.build.version.release"),
  sdk: tryAdb("shell", "getprop", "ro.build.version.sdk"),
  abi: tryAdb("shell", "getprop", "ro.product.cpu.abi"),
  rootShell: root,
  dataFree: tryAdb("shell", "df", "-h", "/data"),
  cpu: tryAdb("shell", "grep -m1 'model name' /proc/cpuinfo; nproc"),
  memory: tryAdb("shell", "grep MemTotal /proc/meminfo"),
};
log(`device ${JSON.stringify(results.device)}`);

let { page, env } = await launch();
results.env = env;
log(`page ${JSON.stringify(env)}`);
saveResults();

results.durability.storageFacts = await page.call("storageFacts", {}, 60_000);
saveResults();

// 1. Listing
for (const count of COUNTS) {
  const rootFolder = `bench/list-${count}`;
  const bytes = datasetBytes(count);
  let start = Date.now();
  try {
    execFileSync(ADB, ["exec-in", "run-as", PACKAGE, "tar", "-xf", "-", "-C", "files"], {
      input: datasetTar(rootFolder, count),
      timeout: 600_000,
      maxBuffer: 64e6,
    });
    log(`unpacked ${count} files into the app's folder in ${Date.now() - start} ms`);
  } catch (error) {
    log(
      `tar through run-as failed (${error instanceof Error ? error.message.split("\n")[0] : error}); writing through FilesPlugin`,
    );
    results.problems.push(`dataset ${count}: tar failed, written through FilesPlugin`);
    await page.call("filesDataset", { root: rootFolder, count });
  }
  start = Date.now();
  const made = await page.call("opfsDataset", { root: rootFolder, count });
  log(`wrote ${count} files into the private file system in ${made.ms} ms`);
  results.tests.push({ way: "B2", test: "makeDataset", count, samples: { write: [made.ms] } });
  for (const way of LIST_WAYS) {
    await step("listing", { way, root: rootFolder, count, bytes, repeats }, { count, cache: "warm" });
  }
  if (count === COLD_COUNT && !values["no-cold"]) {
    // A fresh app process, as at start-up; with a root shell the system's file cache is dropped too.
    for (const way of LIST_WAYS) {
      const samples = [];
      let error = null;
      for (let round = 0; round < repeats; round++) {
        page.close();
        ({ page, env } = await launch({ dropCaches: true }));
        try {
          const result = await page.call("listing", { way, root: rootFolder, count, bytes, repeats: 1, warmup: 0 });
          if (result.error) error = result.error;
          samples.push(...(result.samples.list ?? []));
        } catch (failure) {
          error = failure instanceof Error ? failure.message : String(failure);
        }
      }
      record({ way, test: "list", samples: { list: samples }, error }, { count, cache: root ? "cold" : "new process" });
    }
  }
  await step("removeDataset", { way: "A3", root: rootFolder }, { count });
  await step("removeDataset", { way: "B2", root: rootFolder }, { count });
}

// 2 and 3. Reading and saving
for (const size of SIZES) {
  for (const way of WAYS) await step("readSave", { way, size, repeats }, { size });
}
// 4. Start-up reads
for (const way of WAYS) await step("startup", { way, repeats });
// 5. A picture
for (const way of WAYS) await step("picture", { way, repeats });
// 6. Rename and remove
for (const way of WAYS) await step("renameRemove", { way, repeats });
// 7. Frames
await step("idleFrames", { repeats });
for (const way of WAYS) await step("framesDuring", { way, repeats });

// Cleanup through the ways themselves
results.cleanup = await page.call("cleanup");
log(`left after cleanup: ${JSON.stringify(results.cleanup)}`);
saveResults();

// Durability: where each place is on disk, and what survives what.
const d = results.durability;
const appTree = () =>
  tryAdb(
    "shell",
    `run-as ${PACKAGE} sh -c 'find . -maxdepth 6 | grep -v "^./code_cache" | sort | head -200; du -sk files app_webview cache 2>/dev/null'`,
  );
d.treeBefore = appTree();
const marker = `marker-${Date.now()}`;
await page.call("writeMarkers", marker);
d.treeWithMarkers = appTree();
d.markerFiles = tryAdb(
  "shell",
  `run-as ${PACKAGE} sh -c 'find . -newer files/durability/marker.txt -type f 2>/dev/null | head -50; find . -path "*File System*" -type f | head -40'`,
);
const check = async (label, action) => {
  let actionOutput = "";
  try {
    actionOutput = action();
  } catch (error) {
    actionOutput = `failed: ${error instanceof Error ? error.message.split("\n")[0] : error}`;
  }
  page.close();
  ({ page, env } = await launch());
  const markers = await page.call("readMarkers");
  d[label] = {
    action: actionOutput,
    appFolder: markers.appFolder === marker,
    privateFileSystem: markers.privateFileSystem === marker,
    markers,
  };
  log(`${label}: ${JSON.stringify(d[label])}`);
  saveResults();
};
await check("afterForceStop", () => "am force-stop");
// Settings' Clear cache deletes the app's cache and code_cache folders (PackageManager.deleteApplicationCacheFiles).
// `pm clear --cache-only` does the same where pm has it; elsewhere the folders are emptied by hand.
await check("afterClearCache", () => {
  try {
    const output = adb("shell", "pm", "clear", "--cache-only", PACKAGE);
    if (!/Success/.test(output)) throw new Error(output);
    return `pm clear --cache-only: ${output}`;
  } catch {
    return `by hand: ${tryAdb("shell", `run-as ${PACKAGE} sh -c 'rm -rf cache/* cache/.[!.]* code_cache/*; ls -a cache code_cache'`)}`;
  }
});
await check("afterTrimCaches", () => adb("shell", "pm", "trim-caches", "999G"));
await check("afterUpdate", () => adb("install", "-r", apk));
await check("afterClearStorage", () => adb("shell", "pm", "clear", PACKAGE));
d.storageFactsAfterClear = await page.call("storageFacts", {}, 60_000);
results.leftovers = await page.call("leftovers");
d.treeAtEnd = appTree();
results.finished = new Date().toISOString();
saveResults();
page.close();
tryAdb("forward", "--remove", `tcp:${DEVTOOLS_PORT}`);

// The summary
const lines = [];
const fmt = (list) => {
  if (!list?.length) return "–";
  const sorted = [...list].sort((a, b) => a - b);
  const show = (value) => (value >= 100 ? Math.round(value) : Math.round(value * 10) / 10);
  return `${show(median(list))} (${show(sorted[0])}–${show(sorted.at(-1))})`;
};
const size = (bytes) => (bytes >= 1048576 ? `${bytes / 1048576} MiB` : `${bytes / 1024} KiB`);
const columns = [...WAYS];
lines.push(
  `## Storage measurement (${results.device.model}, Android ${results.device.android}, ${env?.userAgent?.match(/Chrome\/[\d.]+/)?.[0] ?? "?"})`,
);
lines.push("");
lines.push("Median (min–max) in ms over the timed repeats. Emulator numbers: compare the ways with each other only.");
lines.push("");
lines.push(`| Operation | ${columns.join(" | ")} |`);
lines.push(`| --- | ${columns.map(() => "---").join(" | ")} |`);
const rows = new Map();
for (const test of results.tests) {
  for (const [name, list] of Object.entries(test.samples ?? {})) {
    const label = [
      name,
      test.size ? size(test.size) : "",
      test.count ? `${test.count} files` : "",
      test.cache && test.cache !== "warm" ? `(${test.cache})` : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (!rows.has(label)) rows.set(label, {});
    rows.get(label)[test.way] = test.error ? "error" : fmt(list);
  }
}
for (const [label, cells] of rows) {
  lines.push(`| ${label} | ${columns.map((way) => cells[way] ?? cells["-"] ?? "").join(" | ")} |`);
}
lines.push("");
lines.push("Notes:");
for (const way of WAYS) {
  const notes = {};
  for (const test of results.tests) if (test.way === way) Object.assign(notes, test.notes);
  if (Object.keys(notes).length) lines.push(`- ${way}: ${JSON.stringify(notes).slice(0, 600)}`);
}
lines.push("");
lines.push(`Problems: ${results.problems.length ? "" : "none"}`);
for (const problem of results.problems) lines.push(`- ${problem.slice(0, 400)}`);
lines.push("");
lines.push("Durability:");
for (const key of ["afterForceStop", "afterClearCache", "afterTrimCaches", "afterUpdate", "afterClearStorage"]) {
  const entry = d[key];
  if (entry)
    lines.push(
      `- ${key}: app folder ${entry.appFolder ? "kept" : "gone"}, private file system ${entry.privateFileSystem ? "kept" : "gone"} (${String(entry.action).slice(0, 80)})`,
    );
}
lines.push(`- storage: ${JSON.stringify(d.storageFacts)}`);
lines.push(`- leftovers at the end: ${JSON.stringify(results.leftovers)}`);
writeFileSync(join(out, "summary.md"), `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
