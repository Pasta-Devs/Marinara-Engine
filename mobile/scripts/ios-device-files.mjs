// @ts-check
// The Engine's files in the iPhone app's own folder (#11270), through the core's page: the app's real storage, scheme
// handler and page half (ios/App/EngineCore/, core/ios-app.mjs, core/ios-files.mjs). No npm dependencies.
//
//   node mobile/scripts/ios-device-files.mjs --device <a booted simulator> --app <debug App.app> [--out <dir>]
//   node mobile/scripts/ios-device-files.mjs --mac [--folder <an empty folder>] [--out <dir>]
//
// The first form is the Mobile App workflow's, before the UI tests: it installs the app, drives it through its test
// driver (DebugDriver.swift, CoreDriver.swift) and deletes it at the end. The simulator shares this Mac's network and
// disk, so the script reads and changes the app's folder directly. The second needs only the Command Line Tools: it
// compiles the package with a small host (EngineCore/Mac/main.swift) and runs all but what needs the app itself.
//
// 1. The app's copy of the page is the repository's (simulator). ios-interface.mjs opens it, with the real core.
// 2. The contract's cases (device-files-cases.mjs), and calls while a folder's sync fails.
// 3. Times and memory: whole files, a list of 10,000 files, 200 MiB in parts and a copy, checked with SHA-256. Printed,
//    never pass or fail.
// 4. Paths and links that lead out of the data folder, and calls the page's half would not send.
// 5. The page's process ended, and the app's process ended while it writes: the file is the old one or a new one,
//    whole, and no temporary file is left after the next start.
// 6. Who reaches the files: frames in the core's page, the interface's pages, Safari and other apps (simulator).
import assert from "node:assert/strict";
import { execFile, execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  cpSync,
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { pattern } from "./device-files-cases.mjs";
import { launchApp } from "./ios-core-app.mjs";
import { fillParts, TOTAL } from "./ios-files-page.mjs";

const { values } = parseArgs({
  options: {
    device: { type: "string" },
    app: { type: "string" },
    mac: { type: "boolean", default: false },
    folder: { type: "string" },
    out: { type: "string", default: join(tmpdir(), "mobile-qc") },
  },
});
if (!values.mac && !(values.device && values.app)) {
  throw new Error("Usage: ios-device-files.mjs --device <udid> --app <App.app>, or --mac [--folder <dir>]");
}
const BUNDLE = "net.marinaraengine.app";
// The tenth port after the Engine's, as in the UI tests.
const PORT = Number(process.env.QC_PORT || 7860) + 10;
const DRIVER = `http://127.0.0.1:${PORT}`;
const MiB = 2 ** 20;
const mobile = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = values.out;
mkdirSync(out, { recursive: true });
const scratch = mkdtempSync(join(tmpdir(), "ios-device-files-"));

const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
const say = (/** @type {string} */ text) => console.log(`[ios-files] ${text}`);
const round = (/** @type {number} */ value) => Math.round(value * 10) / 10;
/**
 * What a command prints. When it fails, the error has what it printed until then, as `stdout`.
 * @param {string} command @param {string[]} args @param {NodeJS.ProcessEnv} [env] @returns {Promise<string>}
 */
const sh = (command, args, env = process.env) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { encoding: "utf8", timeout: 180_000, maxBuffer: 64e6, env }, (error, stdout) =>
      error ? reject(Object.assign(error, { stdout })) : resolve(stdout.trim()),
    );
  });
const simctl = (/** @type {string[]} */ ...args) => sh("xcrun", ["simctl", ...args]);
/** @type {Record<string, unknown>} */
const report = { started: new Date().toISOString() };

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
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${what}${lastError instanceof Error ? ` (${lastError.message})` : ""}`);
}

// The app and its test driver

/** @param {string} path @param {object} [body] @returns {Promise<any>} */
async function driver(path, body) {
  const response = await fetch(DRIVER + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", Connection: "close" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(280_000),
  });
  const answer = await response.json();
  if (answer.error) throw new Error(answer.error);
  return answer;
}

/**
 * Runs a function body in a page of the app and returns its value, through JSON. What it works on goes in `given`, which
 * the driver hands to the page as data and the body finds under that name. Do not write JSON into the body's text:
 * CodeQL's js/bad-code-sanitization follows JSON.stringify into text that is code, and with that text it never finished.
 * @param {string} path @param {object} target @param {string} script @param {unknown[]} [given]
 */
async function run(path, target, script, given = []) {
  const { value } = await driver(path, {
    ...target,
    script: `return JSON.stringify(await (async (given) => { ${script} })(JSON.parse(given)))`,
    given: JSON.stringify(given),
  });
  return typeof value === "string" ? JSON.parse(value) : undefined;
}

/** Calls one of the check's functions in the core's page (ios-files-page.mjs). @param {string} name @param {unknown[]} args @returns {Promise<any>} */
const qc = (name, ...args) =>
  run("/core/js", {}, "const [name, ...args] = given; return qc[name](...args)", [name, ...args]);

/** The app's own log. On a Mac, what its stand-in printed. @type {string[]} */
const macLines = [];
const logged = async (/** @type {string} */ text) => {
  const lines = values.mac ? macLines : /** @type {string[]} */ ((await driver("/state")).lines);
  return lines.filter((line) => line.includes(text)).length;
};

/** @type {import("node:child_process").ChildProcess | undefined} */
let macApp;
/** The folder that holds the Engine's data in this run, and the writes under way beside it. */
let data = "";
const writing = () => join(dirname(data), "writing");
const temporaryFiles = () => readdirSync(writing());
/** The app's process, from its driver. */
let pid = 0;

async function launch() {
  if (values.mac) {
    macApp = spawn(join(scratch, "core-mac"), {
      env: {
        ...process.env,
        MARINARA_DRIVER_PORT: String(PORT),
        MARINARA_FOLDER: values.folder ?? join(scratch, "engine"),
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    macApp.stdout?.on("data", (chunk) => macLines.push(...String(chunk).trim().split("\n")));
  } else {
    await launchApp(String(values.device), PORT);
  }
  // Any answer will do: the core's page is not started yet.
  await waitFor("the app's test driver", () => fetch(`${DRIVER}/core/state`).then(() => true));
}

/** Starts the core's page from `folder` and learns where the app keeps the data. @param {string} folder */
async function start(folder) {
  await driver("/core/start", { folder });
  const state = await waitFor("the core's page", async () => {
    const now = await driver("/core/state");
    return !now.loading && now.address === "marinara-core://app/index.html" ? now : null;
  });
  data = state.data;
  pid = state.app;
}

/** Where the check's pages are: on a simulator in the app's own temporary folder, which the app can surely read. */
let pages = scratch;
/**
 * Stands in for the core's bundle: it uses the files and the encryption it is given, tries both without a key and says
 * what it got.
 */
const STAND_IN_CORE = `let files, secrets;
export const provideHostSettings = () => {};
export const provideHostHttp = () => {};
export const provideShippedFiles = () => {};
export const provideScriptWorker = () => {};
export const provideHostSecrets = (given) => void (secrets = given);
export const openDeviceFiles = (given) => void (files = given);
export async function startCore() {
  await files.write("qc-worker.bin", new Uint8Array(100000).fill(7));
  const back = await files.read("qc-worker.bin");
  await files.remove("qc-worker.bin");
  const direct = await fetch("marinara-core://app/files/list", { method: "POST" });
  const text = "sk-made-up \\u00fcn\\u00efcode ".repeat(500);
  const sealed = secrets.seal(text);
  const [nonce, , tag] = sealed.split(":").map((part) => part.length / 2);
  const opened = [
    secrets.open(sealed) === text,
    secrets.open(sealed.replace(/.$/, (last) => (last === "0" ? "1" : "0"))) === null,
    secrets.derive("a purpose").length === 32,
  ];
  const began = performance.now();
  for (let count = 0; count < 200; count += 1) secrets.seal("sk-" + count);
  const each = ((performance.now() - began) / 200).toFixed(2);
  const secret = await fetch("marinara-core://app/secrets/seal?length=1", { method: "POST", body: "x" });
  throw new Error("the stand-in read " + back.length + " bytes, and without the key got " + direct.status +
    ". Its secret opened: " + opened + ", with " + [nonce, tag] + " bytes beside the text, " +
    each + " ms each, and without the key got " + secret.status);
}
`;
/** The page's files with the check's embedder, in the folders they have in the repository. */
function checkPage(/** @type {string} */ name, /** @type {(html: string) => string} */ change = (html) => html) {
  const folder = join(pages, name);
  cpSync(join(mobile, "core"), join(folder, "core"), { recursive: true });
  mkdirSync(join(folder, "scripts"));
  for (const file of ["device-files-cases.mjs", "ios-files-page.mjs"]) {
    cpSync(join(mobile, "scripts", file), join(folder, "scripts", file));
  }
  writeFileSync(join(folder, "index.html"), change(readFileSync(join(mobile, "core/index.html"), "utf8")));
  writeFileSync(join(folder, "embedder.mjs"), 'import "./scripts/ios-files-page.mjs";\n');
  mkdirSync(join(folder, "core/web-core"));
  writeFileSync(join(folder, "core/web-core/shipped.json"), "{}");
  writeFileSync(join(folder, "core/web-core/core-entry.js"), STAND_IN_CORE);
  return folder;
}
async function open(folder = join(pages, "page")) {
  await start(folder);
  await waitFor("the check's page", () => run("/core/js", {}, "return typeof globalThis.qc === 'object'"));
}

if (values.mac) {
  const core = join(mobile, "ios/App/EngineCore");
  const sources = readdirSync(join(core, "Sources/EngineCore")).map((file) => join(core, "Sources/EngineCore", file));
  // See compileForMac() in ios-core-app.mjs.
  const tools = "/Library/Developer/CommandLineTools/usr/include/swift";
  const overlay = [];
  if (existsSync(join(tools, "module.modulemap")) && existsSync(join(tools, "bridging.modulemap"))) {
    writeFileSync(join(scratch, "empty.modulemap"), "");
    const file = {
      name: join(tools, "module.modulemap"),
      type: "file",
      "external-contents": join(scratch, "empty.modulemap"),
    };
    writeFileSync(join(scratch, "overlay.yaml"), JSON.stringify({ version: 0, roots: [file] }));
    overlay.push("-vfsoverlay", join(scratch, "overlay.yaml"));
  }
  const files = [...sources, join(core, "Mac/main.swift")];
  execFileSync(
    "swiftc",
    [...overlay, "-DDEBUG", "-module-name", "EngineCoreMac", ...files, "-o", join(scratch, "core-mac")],
    {
      stdio: "inherit",
    },
  );
} else {
  say("the app: its copy of the core's page, and what it claims from the system");
  const app = String(values.app);
  // As build-ios-core.mjs writes it: the page's files, the iPhone's embedder under the page's name for it, and the bundle.
  const names = readdirSync(join(mobile, "core")).filter((name) => !name.startsWith("android-"));
  const inApp = (/** @type {string} */ name) => (name === "ios-embedder.mjs" ? "embedder.mjs" : name);
  assert.deepEqual(
    readdirSync(join(app, "core")).sort(),
    [...names.map(inApp), "web-core"].sort(),
    "the app holds every file of the page",
  );
  for (const file of names) {
    assert.deepEqual(
      readFileSync(join(app, "core", inApp(file))),
      readFileSync(join(mobile, "core", file)),
      `${file} in the app`,
    );
  }
  const plist = JSON.parse(await sh("plutil", ["-convert", "json", "-o", "-", join(app, "Info.plist")]));
  for (const name of ["CFBundleURLTypes", "UIFileSharingEnabled", "LSSupportsOpeningDocumentsInPlace"]) {
    assert.equal(plist[name], undefined, `Info.plist has no ${name}`);
  }
  await simctl("uninstall", String(values.device), BUNDLE).catch(() => "");
  await simctl("install", String(values.device), app);
  pages = join(await simctl("get_app_container", String(values.device), BUNDLE, "data"), "tmp");
}
process.once("exit", () => {
  macApp?.kill("SIGKILL");
  rmSync(scratch, { recursive: true, force: true });
  // After a failed check too: the UI tests start with an app that was never opened.
  if (!values.mac) execFileSync("xcrun", ["simctl", "uninstall", String(values.device), BUNDLE], { stdio: "ignore" });
});

checkPage("page");
await launch();
await open();
say(`the data is in ${data}`);
if (!values.mac) {
  assert.equal(realpathSync(data), join(realpathSync(dirname(pages)), "Library/Application Support/engine/data"));
}

// 2. The contract

/** Runs `work` in the page while this script does what the page asks for. @template T @param {Promise<T>} work */
async function helping(work) {
  let running = true;
  const helper = (async () => {
    while (running) {
      const asked = await qc("asked");
      if (asked === "breakWrites") {
        // Writes and copies fail while engine/writing is read-only, and part writes while the data and all in it is.
        chmodSync(writing(), 0o500);
        execFileSync("chmod", ["-R", "u-w", data]);
      } else if (asked === "restoreWrites") {
        execFileSync("chmod", ["-R", "u+w", data]);
        chmodSync(writing(), 0o700);
      }
      if (asked) await qc("answered");
      else await sleep(20);
    }
  })();
  return work.finally(async () => {
    running = false;
    await helper;
  });
}

say("the contract's cases against the app's storage");
const cases = await helping(qc("cases", "contract"));
for (const line of cases.lines) say(`  ${line}`);
report.cases = cases;
assert.deepEqual(cases.failed, [], "every case passes");
assert.deepEqual(cases.skipped, [], "no case was skipped");
assert.ok(cases.passed.length >= 20, "all the cases ran");

say("calls that fail because only the sync of a folder does change nothing");
await run(
  "/core/js",
  {},
  `await qc.files.makeFolder("sync"); await qc.files.makeFolder("sync/folder");
   const bytes = Uint8Array.from({ length: 200000 }, (_, at) => (at * 31 + 7 + (at >> 13)) & 255);
   await qc.files.write("sync/old", bytes); await qc.files.write("sync/other", new Uint8Array(50));
   await qc.files.write("sync/folder/in", new Uint8Array(5))`,
);
const beforeSync = await qc("snapshot");
await driver("/core/files-fault", { folderSync: true });
const unsynced = await qc("withoutFolderSync");
await driver("/core/files-fault", {});
say(`  ${JSON.stringify(unsynced.codes)}`);
assert.deepEqual(new Set(Object.values(unsynced.codes)), new Set(["EIO"]), "each call fails");
assert.ok(unsynced.kept, "the old file still holds its old bytes");
assert.deepEqual(unsynced.left, beforeSync, "nothing was made, changed or removed");
assert.deepEqual(temporaryFiles(), [], "no temporary file is left");
await run("/core/js", {}, `await qc.files.remove("sync"); await qc.files.remove("contract")`);

// 3. Times and memory

/** @param {number[]} times */
function spread(times) {
  const sorted = [...times].sort((a, b) => a - b);
  return {
    median: round(sorted[Math.floor(sorted.length / 2)]),
    min: round(sorted[0]),
    max: round(sorted.at(-1) ?? 0),
  };
}
const sizeName = (/** @type {number} */ size) => (size >= MiB ? `${size / MiB} MiB` : `${size / 1024} KiB`);
/** @type {Record<string, unknown>} */
const timings = (report.timings = {});
/** @param {string} what @param {number[]} times */
function timed(what, times) {
  const { median, min, max } = (timings[what] = spread(times));
  say(`  ${what}: ${median} ms (min ${min}, max ${max}, ${times.length} runs)`);
}
/** @param {string} path @returns {Promise<string>} */
const hashOf = (path) =>
  new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(join(data, path), { highWaterMark: 4 * MiB })
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")));
  });

say(`times (numbers only, no pass or fail; ${values.mac ? "this Mac" : "a simulator"} on a Mac's processor and disk)`);
for (const size of [100 * 1024, MiB, 5 * MiB, 20 * MiB]) {
  const { write, read } = await qc("whole", size, 7);
  timed(`write ${sizeName(size)}`, write);
  timed(`read ${sizeName(size)}`, read);
}
for (let index = 0; index < 10_000; index++) {
  if (index < 20) mkdirSync(join(data, `many/d${index}`), { recursive: true });
  writeFileSync(join(data, `many/d${index % 20}/f-${index}.json`), `{"index":${index}}`);
}
const listing = await qc("listing", 5);
assert.equal(listing.count, 10_000, "the list holds the 10,000 files");
timed("list 10,000 files", listing.times);
await run("/core/js", {}, `await qc.files.remove("many")`);

const wanted = createHash("sha256");
for (let at = 0; at < TOTAL; at += 4 * MiB) wanted.update(fillParts(new Uint8Array(4 * MiB), at));
const partsHash = wanted.digest("hex");
for (const size of [64 * 1024, MiB, 4 * MiB]) {
  const write = [];
  const read = [];
  for (let turn = 0; turn < 3; turn++) {
    write.push(await qc("writeParts", "big.bin", size));
    if (turn === 0) assert.equal(await hashOf("big.bin"), partsHash, `200 MiB in ${sizeName(size)} parts: SHA-256`);
    read.push(await qc("readParts", "big.bin", size));
  }
  timed(`write 200 MiB in ${sizeName(size)} parts, one sync`, write);
  timed(`read 200 MiB in ${sizeName(size)} parts`, read);
}
const copies = [];
for (let turn = 0; turn < 3; turn++) copies.push(await qc("copy", "big.bin", "copy.bin"));
assert.equal(await hashOf("copy.bin"), partsHash, "the copy: SHA-256");
await qc("writeParts", "big.bin", 4 * MiB);
timed("copy 200 MiB", copies);

/** A process's memory as iOS counts it (phys_footprint), in MiB, or null when macOS does not let this script look. @param {number} id */
async function footprint(id) {
  for (const command of [["footprint"], ["sudo", "-n", "footprint"]]) {
    const text = await sh(command[0], [...command.slice(1), "-p", String(id)]).catch(() => "");
    const match = /Footprint:\s*([\d.]+)\s*(KB|MB|GB)/i.exec(text);
    if (match)
      return round(Number(match[1]) * { KB: 1 / 1024, MB: 1, GB: 1024 }[/** @type {"KB"} */ (match[2].toUpperCase())]);
  }
  return null;
}
const processes = { app: pid, page: (await driver("/core/state")).page };
const sample = async () => {
  const [app, page] = await Promise.all([footprint(processes.app), footprint(processes.page)]);
  return { app, page };
};
/** @type {Record<string, unknown>} */
const memory = (report.memory = {});
/** @type {[string, unknown[]][]} */
const MEMORY_WORK = [
  ["write and read 20 MiB whole", ["whole", 20 * MiB, 1]],
  ["write 200 MiB in 1 MiB parts and sync", ["writeParts", "copy.bin", MiB]],
  ["read 200 MiB in 1 MiB parts", ["readParts", "big.bin", MiB]],
  ["copy 200 MiB", ["copy", "big.bin", "copy.bin"]],
];
say("memory in MiB (footprint): before, the most while it ran, after");
for (const [what, call] of MEMORY_WORK) {
  const before = await sample();
  /** @type {Awaited<ReturnType<typeof sample>>[]} */
  const during = [];
  let running = true;
  const sampler = (async () => {
    while (running) during.push(await sample());
  })();
  const rounds = await qc("repeat", 8, ...call).finally(() => (running = false));
  await sampler;
  await sleep(1000);
  const after = await sample();
  const most = (/** @type {"app" | "page"} */ name) => Math.max(...during.map((at) => at[name] ?? NaN));
  memory[what] = { rounds, samples: during.length, before, most: { app: most("app"), page: most("page") }, after };
  const line = (/** @type {"app" | "page"} */ name) => `${name} ${before[name]}, ${most(name)}, ${after[name]}`;
  say(`  ${what}, ${rounds} times, ${during.length} samples: ${line("app")}; ${line("page")}`);
}
await run("/core/js", {}, `await qc.files.remove("big.bin"); await qc.files.remove("copy.bin")`);

// 4. Paths and links

say("paths and links that lead out of the data folder are refused, and change nothing");
const outside = join(dirname(dirname(data)), "qc-outside");
mkdirSync(outside);
writeFileSync(join(outside, "keep.txt"), "keep\n");
writeFileSync(join(data, "qc-inside.txt"), "inside\n");
const links = join(data, "qc-links");
mkdirSync(links);
for (const [name, target] of [
  ["out-file", "../../../qc-outside/keep.txt"],
  ["out-dir", "../../../qc-outside"],
  ["writing", "../../writing"],
  ["in-file", "../qc-inside.txt"],
  ["in-dir", "."],
  ["absolute", "/private/tmp"],
  ["nowhere", "../missing"],
]) {
  symlinkSync(target, join(links, name));
}
const PATHS = [
  ...["../x", "../writing/w0", "../../qc-outside/keep.txt", `${data}/qc-inside.txt`, "/etc/hosts", "/a", "a/../../x"],
  ...["qc-links/../../x", "a/../b", "./a", "a/./b", "a//b", "a/", "", ".", "..", "a\0b", "\0", "x\ud800y", "\udc00"],
  // An accent right after the "/" is one character with it to Swift, which must not hide what follows.
  "a/\u0301/../../../x",
  // Links planted in the data folder: never followed, whether they lead out or not, nor written through or replaced.
  ...["out-file", "out-dir", "out-dir/keep.txt", "out-dir/new.txt", "writing", "writing/w0", "in-file", "in-dir"].map(
    (name) => `qc-links/${name}`,
  ),
  ...["qc-links/in-dir/new.txt", "qc-links/absolute/x", "qc-links/nowhere"],
];
const outsideNow = () => execFileSync("ls", ["-lAR", outside, writing(), links], { encoding: "utf8" });
const [outsideBefore, listBefore] = [outsideNow(), await qc("snapshot")];
const answers = await qc("refusals", PATHS);
const allowed = answers.filter((/** @type {{ code: string }} */ answer) => answer.code !== "EACCES");
say(`  ${answers.length - allowed.length} of ${answers.length} calls refused with EACCES`);
report.refusals = { calls: answers.length, allowed };
assert.deepEqual(allowed, [], "every path that leaves the data folder or passes a link is refused with EACCES");
assert.equal(outsideNow(), outsideBefore, "nothing outside the data folder and no link changed");
assert.deepEqual(await qc("snapshot"), listBefore, "the list is as it was");
assert.deepEqual(
  listBefore.map((/** @type {unknown[]} */ entry) => entry[0]),
  ["qc-inside.txt", "qc-links"],
  "links are not listed",
);

/** @type {Record<string, string>} */
const RAW = {
  "write?path=qc-inside.txt": "EINVAL",
  "write?path=qc-inside.txt&length=2": "EIO",
  "writePart?path=qc-inside.txt&position=0&length=0": "EIO",
  "write?length=1": "EACCES",
  "write?path=&length=1": "EACCES",
  "write?path=..%2Fx&length=1": "EACCES",
  "write?path=%2E%2E/x&length=1": "EACCES",
  "write?path=x%ED%A0%80y&length=1": "EACCES",
  "write?path=x%FFy&length=1": "EACCES",
  "makeFolder?to=x": "EACCES",
  "rename?path=qc-inside.txt": "EACCES",
  "copy?to=x": "EACCES",
  "copy?path=qc-inside.txt&to=qc-links%2Fin-file": "EACCES",
  "readPart?path=qc-inside.txt&position=-1&length=1": "EINVAL",
  "readPart?path=qc-inside.txt&position=1.5&length=1": "EINVAL",
  "readPart?path=qc-inside.txt&position=%30&length=1": "EINVAL",
  "readPart?path=qc-inside.txt&position=9007199254740992&length=1": "EINVAL",
  "readPart?path=qc-inside.txt&position=99999999999999999999&length=1": "EINVAL",
  "readPart?path=qc-inside.txt&position=0": "EINVAL",
  "readPart?position=-1&length=1": "EINVAL",
  "writePart?path=qc-inside.txt&position=9007199254740991&length=1": "EINVAL",
  "writePart?path=qc-inside.txt&length=1": "EINVAL",
  "setSize?path=qc-inside.txt&size=1e3": "EINVAL",
  "chmod?path=qc-inside.txt": "EINVAL",
  "": "EINVAL",
};
const raw = await qc(
  "raw",
  Object.keys(RAW).map((call) => `files/${call}`),
);
say(
  `  calls the page's half would not send: ${Object.keys(RAW)
    .map((call, at) => `${call} ${raw[at]}`)
    .join(", ")}`,
);
assert.deepEqual(raw, Object.values(RAW));
assert.deepEqual(await qc("snapshot"), listBefore, "the list is as it was");
assert.equal(readFileSync(join(data, "qc-inside.txt"), "utf8"), "inside\n");
await run("/core/js", {}, `await qc.files.remove("qc-links")`);
assert.ok(!existsSync(links), "the folder of links is gone");
assert.equal(readFileSync(join(outside, "keep.txt"), "utf8"), "keep\n", "what the links pointed to is there");
assert.equal(readFileSync(join(data, "qc-inside.txt"), "utf8"), "inside\n");
rmSync(outside, { recursive: true });

// 5. A process that ends

say("the page's process ends: the app loads the page again, with a new key, and the files are there");
const oldKey = await run("/core/js", {}, "return qc.key");
process.kill((await driver("/core/state")).page, "SIGKILL");
await waitFor("the page after its process ended", () =>
  run("/core/js", {}, "return typeof globalThis.qc === 'object' && qc.key !== given[0]", [oldKey]),
);
assert.deepEqual(await qc("snapshot"), [["qc-inside.txt", false, 7]]);

say("the app's process ends while it writes 20 MiB files");
/** @type {{ version: number, left: string[], size: number }[]} */
const stops = [];
// The stop comes as the first, the second and the third of the versions is being written. A file's bytes are written
// within milliseconds, so those stops may all come after the last byte. In the fourth round each write waits with half
// of its bytes in the file, and the stop comes there.
for (const [stop, nth] of [1, 2, 3, 2].entries()) {
  const paused = stop === 3;
  if (paused) await driver("/core/files-fault", { write: true });
  await run(
    "/core/js",
    {},
    `await qc.files.makeFolder("crash");
     const { pattern } = await import("marinara-core://app/scripts/device-files-cases.mjs");
     await qc.files.write("crash/big.bin", pattern(${20 * MiB}, ${nth}))`,
  );
  assert.deepEqual(temporaryFiles(), [], "no temporary file before the writes");
  // A process of its own, so that it sees the temporary file as soon as the app makes it. When it looks too late and a
  // file is whole or gone, the next one will do.
  const watcher = spawn(process.execPath, [
    "-e",
    `const { readdirSync, statSync } = require("node:fs");
     const [folder, pid, nth, half] = process.argv.slice(1);
     const seen = new Set();
     console.log("watching");
     const end = Date.now() + 60000;
     const size = (name) => statSync(folder + "/" + name, { throwIfNoEntry: false })?.size;
     while (Date.now() < end) {
       const names = readdirSync(folder);
       for (const name of names) seen.add(name);
       if (seen.size < nth || (half > 0 && !names.some((name) => size(name) === Number(half)))) continue;
       process.kill(Number(pid), "SIGKILL");
       process.exit(0);
     }
     process.exit(1);`,
    writing(),
    String(pid),
    String(nth),
    String(paused ? 10 * MiB : 0),
  ]);
  const ended = new Promise((resolve) => watcher.on("exit", resolve));
  await new Promise((resolve) => watcher.stdout.once("data", resolve));
  // The page writes until the stop, so a watcher that a busy runner holds up still gets its file. The call stays open
  // meanwhile: a Mac's WebKit suspends a page off the screen that nothing talks to.
  const wrote = await qc("stream").catch(String);
  if ((await ended) !== 0) assert.fail(`The app was not stopped while it wrote: ${wrote}`);
  await waitFor("the app's process to end", async () => (await sh("ps", ["-p", String(pid)]).catch(() => "")) === "");
  const left = temporaryFiles();
  const size = left.length ? Number(await sh("stat", ["-f", "%z", join(writing(), left[0])])) : 0;
  await launch();
  await open();
  const version = await qc("version", nth);
  const was = version === 0 ? "the old one" : version ? `new version ${version}` : "NEITHER";
  say(
    `  stop ${stop + 1}: it left ${left.length ? `${left.join(", ")} with ${size} of ${20 * MiB} bytes` : "no temporary file"}. ` +
      `After the restart the file is ${was}, whole, and engine/writing holds ${temporaryFiles().length} files`,
  );
  stops.push({ version, left, size });
  assert.notEqual(version, null, "the file is the old one or a new one, whole");
  assert.deepEqual(temporaryFiles(), [], "the start emptied engine/writing");
  assert.deepEqual(await qc("snapshot"), [
    ["crash", true, 0],
    ["crash/big.bin", false, 20 * MiB],
    ["qc-inside.txt", false, 7],
  ]);
}
report.stops = stops;
assert.equal(stops[3].left.length, 1);
assert.equal(stops[3].size, 10 * MiB, "the last stop left a file with half of its bytes");
await run("/core/js", {}, `await qc.files.remove("crash")`);

// 6. Who reaches the files

/** @type {Map<string, Record<string, string>>} */
const told = new Map();
/** What a page asked for: the addresses this script's site was asked for. @type {string[]} */
const asked = [];
/** The same with the time, and what each page said while it ran: for a page that never tells its results. @type {string[]} */
const seen = [];
const saw = (/** @type {string} */ text) => seen.push(`${new Date().toISOString().slice(11, 23)} ${text}`);
/** The pages whose script has run. @type {Set<string>} */
const ran = new Set();
/**
 * What a page without the key tries, as a function's text: calls that list, make and write, and other kinds of request.
 * @param {string} key the real key, for a page in another web view
 * @param {boolean} [frames] whether to try a frame, over which Safari may put up a message of its own
 * @param {(text: string) => void} [step] hears of each try as it starts and as it ends
 */
async function attempts(key, frames = true, step = () => {}) {
  const base = "marinara-core://app/files/";
  /** @param {string} address @param {RequestInit} [init] */
  const call = async (address, init) => {
    const answer = await fetch(base + address, { method: "POST", ...init });
    return `status ${answer.status} ${answer.type}, ${(await answer.text()).length} characters`;
  };
  /** @param {string} name */
  const load = (name) =>
    new Promise((resolve) => {
      const element = /** @type {HTMLImageElement} */ (document.createElement(name));
      element.onload = () => resolve("loaded");
      element.onerror = () => resolve("failed");
      setTimeout(() => resolve("nothing after 3 s"), 3000);
      element.src = `${base}list`;
      document.body.append(element);
    });
  /** @type {Record<string, () => Promise<unknown>>} */
  const ways = {
    "a fetch": () => call("list"),
    "a no-cors POST": () => call("makeFolder?path=qc-from-elsewhere", { mode: "no-cors" }),
    "a no-cors write": () => call("write?path=qc-inside.txt&length=7", { mode: "no-cors", body: "changed" }),
    "a fetch with a guessed key": () => call("list", { headers: { "X-Marinara-Key": "0".repeat(64) } }),
    "a fetch with the real key": () => call("list", { headers: { "X-Marinara-Key": key } }),
    "an image": () => load("img"),
    "a frame": () => load("iframe"),
    "the page's own file": async () => (await fetch("marinara-core://app/index.html")).status,
  };
  if (!key) delete ways["a fetch with the real key"];
  if (!frames) delete ways["a frame"];
  /** @type {Record<string, string>} */
  const results = {};
  for (const [name, way] of Object.entries(ways)) {
    step(`${name} starts`);
    results[name] = await way().then(String, (error) => `${error.name}: ${error.message}`);
    step(`${name} ended: ${results[name]}`);
  }
  return results;
}
const site = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://site");
  asked.push(url.pathname + url.search);
  if (request.method !== "POST") saw(`asked for ${request.url}`);
  if (request.method === "POST") {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const who = String(url.searchParams.get("who"));
      ran.add(who);
      saw(`${who} at ${url.pathname}: ${body}`);
      if (url.pathname === "/told") told.set(who, JSON.parse(body));
      response.writeHead(204).end();
    });
    return;
  }
  if (url.pathname === "/api/health")
    return void response.writeHead(200, { "Content-Type": "application/json" }).end("{}");
  response.writeHead(200, { "Content-Type": "text/html" }).end(
    `<!doctype html><title>a site</title><p>A site that stands in for an Engine and for another app's page.</p><script>
      const who = new URLSearchParams(location.search).get("who");
      const tell = (path, body) => fetch(path + "?who=" + who, { method: "POST", mode: "no-cors", body });
      const step = (text) =>
        void tell("/step", Math.round(performance.now()) + " ms, " + document.visibilityState + ", " + text).catch(() => {});
      if (who) {
        step("the script runs");
        document.addEventListener("visibilitychange", () => step("the visibility changed"));
        addEventListener("pagehide", () => step("the page goes"));
        if (who === "safari") setInterval(() => step("still running"), 10000);
        (${attempts.toString()})("", who !== "safari", step).then((results) => tell("/told", JSON.stringify(results)));
      }
    </script>`,
  );
});
await new Promise((resolve) => site.listen(0, "127.0.0.1", () => resolve(undefined)));
const siteOrigin = `http://127.0.0.1:${/** @type {import("node:net").AddressInfo} */ (site.address()).port}`;
/** @type {Record<string, unknown>} */
const reached = (report.reached = {});
/** What the disk holds: only the file the check put there, as it was. */
function untouched(/** @type {string} */ who) {
  assert.deepEqual(readdirSync(data), ["qc-inside.txt"], `${who} made nothing`);
  assert.equal(readFileSync(join(data, "qc-inside.txt"), "utf8"), "inside\n", `${who} changed nothing`);
}
const REFUSED = "Refused a call from outside the core page's main frame";

say("the core's page: its key is taken, it stays at its address, and a frame of its own origin gets nothing");
assert.equal(await qc("again"), "refused, key undefined");
const worker = await qc("startCore");
say(`  the core's worker, with a stand-in for the core: "${worker}"`);
assert.match(worker, /the stand-in read 100000 bytes, and without the key got 403/);
assert.match(worker, /Its secret opened: true,true,true, with 12,16 bytes beside .*, and without the key got 403/);
const refusedNavigations = await logged("Refused a navigation");
assert.equal(await qc("leave", `${siteOrigin}/left`), "marinara-core://app/index.html");
const kept = (await logged("Refused a navigation")) - refusedNavigations;
say(`  five ways to leave the page and one new window: ${kept} refusals in the app's log, and the page is still there`);
assert.ok(kept >= 4, "the app refused the navigations");
let refusedCalls = await logged(REFUSED);
const ownFrame = await qc("ownFrame");
say(`  a frame of the page's own origin: ${JSON.stringify(ownFrame)}`);
assert.deepEqual(ownFrame, { key: "undefined", answers: [403, 403, 403] });
assert.equal(await logged(REFUSED), refusedCalls + 3);
reached.ownFrame = ownFrame;
untouched("The frame");

say("frames in the core's page without its content security policy, which refuses every frame");
await open(checkPage("no-policy", (html) => html.replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/, "")));
assert.equal(await run("/core/js", {}, "return document.querySelectorAll('meta[http-equiv]').length"), 0);
const early = await qc("frames", [`${siteOrigin}/?who=early`, ""], ["/index.html", ""]);
say(`  the app lets the page load no frame: ${early.join("; ")}`);
assert.ok(!asked.some((address) => address.includes("early")), "the other site was not asked for the frame");
await driver("/core/frames", {});
refusedCalls = await logged(REFUSED);
const frames = await qc(
  "frames",
  [`${siteOrigin}/?who=frame`, ""],
  [`${siteOrigin}/?who=sandboxed`, "allow-scripts"],
  ["/index.html", ""],
);
say(`  with that rule taken away too: ${frames.join("; ")}`);
assert.match(frames[2], /^loaded, at marinara-core:\/\/app\/index\.html, key undefined, files undefined$/);
for (const who of ["frame", "sandboxed"]) {
  const results = await waitFor(`the ${who} frame's attempts`, () => told.get(who), 60_000);
  say(`  another origin's frame (${who}): ${JSON.stringify(results)}`);
  for (const [way, answer] of Object.entries(results)) {
    if (way !== "the page's own file") assert.doesNotMatch(answer, /status 200/, `${way} from the ${who} frame`);
  }
  reached[who] = results;
}
const refusedFrames = (await logged(REFUSED)) - refusedCalls;
say(`  the app refused ${refusedFrames} calls that reached it from the frames`);
assert.ok(refusedFrames >= 4, "the frames' calls reached the app, which refused them");
untouched("A frame");

if (!values.mac) {
  /** No request got an answer. A frame may say it loaded when it holds nothing, so it does not count. @param {Record<string, string>} results @param {string} who */
  const noAnswer = (results, who) => {
    for (const [way, answer] of Object.entries(results)) {
      if (way !== "a frame") assert.doesNotMatch(answer, /status|^200$|loaded/, `${way} from ${who}`);
    }
  };
  const key = await run("/core/js", {}, "return qc.key");
  /** @param {string} target @param {string} name */
  const interfacePage = async (target, name) => {
    const results = await run("/js", { target }, `return (${attempts.toString()})(given[0])`, [key]);
    say(`  ${name}: ${JSON.stringify(results)}`);
    noAnswer(results, name);
    reached[name] = results;
  };
  say("the interface's pages have no way to the scheme, even with the key");
  refusedCalls = await logged(REFUSED);
  await waitFor("the connect screen", () =>
    run("/js", { target: "connect" }, "return Boolean(document.documentElement.dataset.view)"),
  );
  await interfacePage("connect", "the connect screen");
  await run(
    "/js",
    { target: "connect" },
    `document.getElementById("address").value = "${siteOrigin}"; document.querySelector("form").requestSubmit()`,
  );
  await waitFor("the stand-in Engine's page", () =>
    run(
      "/js",
      { target: "engine" },
      `return location.origin === "${siteOrigin}" && document.readyState === "complete"`,
    ),
  );
  await interfacePage("engine", "an Engine's page");
  assert.equal(await logged(REFUSED), refusedCalls, "no request of theirs reached the app");
  assert.equal((await qc("snapshot")).length, 1, "the core's page, under the Engine's, still reaches the files");
  untouched("An interface page");

  say("Safari and other apps cannot open the scheme");
  const opened = await simctl("openurl", String(values.device), "marinara-core://app/files/list").then(
    () => "opened",
    (error) => String(error.message).split("\n").slice(1).join(" ").trim().slice(0, 200),
  );
  say(`  simctl openurl marinara-core://app/files/list: ${opened}`);
  assert.notEqual(opened, "opened");
  // Now and then simctl opens the address without an error, and no page comes, also when Safari has asked for it: a
  // Safari that has just started loads its tabs again when its content filter is there, and that drops a page still on
  // its way. So the address is sent again every 20 s until the page's script runs. The counts say how far it came.
  let sends = 0;
  let sentAt = 0;
  let refused = "";
  const send = () => {
    sends += 1;
    sentAt = Date.now();
    saw("the address sent to Safari");
    return simctl("openurl", String(values.device), `${siteOrigin}/?who=safari`);
  };
  const counts = () =>
    `the address sent ${sends} times${refused}, the page asked for ${asked.filter((address) => address === "/?who=safari").length} times, its script ${ran.has("safari") ? "ran" : "never ran"}`;
  /** Keeps what tells why no page told its results: the screen, what the site saw, and Safari's part of the system's log. */
  const keepSafari = async () => {
    const device = String(values.device);
    const files = ["png", "txt", "log"].map((type) => join(out, `ios-files-safari.${type}`));
    say("  the end of what the site saw, for Safari:");
    for (const line of seen.filter((line) => /safari/i.test(line)).slice(-20)) say(`    ${line}`);
    writeFileSync(files[1], `${seen.join("\n")}\n`);
    const failure = (/** @type {Error} */ error) => String(error.message).slice(0, 500);
    say(`  the screen: ${await simctl("io", device, "screenshot", files[0]).then(() => files[0], failure)}`);
    // The second half is what the system says of the same processes: that it suspends one, or that one has ended.
    const ofSafari =
      'process == "MobileSafari" OR process BEGINSWITH "com.apple.WebKit" OR ' +
      '(process == "runningboardd" AND (eventMessage CONTAINS "mobilesafari" OR eventMessage CONTAINS "WebKit"))';
    const options = ["--last", "4m", "--info", "--style", "compact", "--predicate", ofSafari];
    const log = await simctl("spawn", device, "log", "show", ...options).catch(
      (/** @type {Error & { stdout: string }} */ error) => `${error.stdout}\n${failure(error)}`,
    );
    writeFileSync(files[2], log);
    say(`  all that the site saw: ${files[1]}, and Safari's log: ${files[2]}`);
  };
  await send();
  /** @type {Promise<unknown>} */
  let sending = Promise.resolve();
  const safari = await waitFor(
    "a page in Safari",
    () => {
      // Not waited for: a send that hangs or fails must not hold up the results of an earlier one.
      if (!ran.has("safari") && Date.now() - sentAt >= 20_000)
        sending = Promise.all([sending, send().catch((error) => (refused = ` (the last error: ${error.message})`))]);
      const results = told.get("safari");
      if (!results) throw new Error(counts());
      return results;
    },
    120_000,
  ).catch(async (error) => {
    await keepSafari().catch((problem) => say(`  could not keep all of it: ${problem.message}`));
    throw error;
  });
  // A send that is still under way would open Safari again, over the app of the next check.
  await sending;
  say(`  a page in Safari (${counts()}): ${JSON.stringify(safari)}`);
  noAnswer(safari, "Safari");
  reached.safari = safari;
  untouched("Safari");
  await simctl("terminate", String(values.device), "com.apple.mobilesafari").catch(() => "");
}
site.close();
report.finished = new Date().toISOString();
writeFileSync(join(out, "ios-device-files.json"), `${JSON.stringify(report, null, 2)}\n`);
say("passed");
process.exit(0);
