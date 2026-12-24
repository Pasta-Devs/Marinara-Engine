#!/usr/bin/env node
// Start-up with large chat histories (#11270): how long the Engine takes from its start to the first answered
// GET /api/chats on data folders of three sizes, on a computer (the built server on Node) and as the phone build (the
// core's worker in the on-device test bed, in Chromium and in WebKit), and what of that goes into listing files, and
// into reading, parsing and indexing the `messages` files, or the index an earlier start kept of them. See "Start-up
// with large chat histories" in scripts/perf/README.md.
//
//   node scripts/perf/startup-history.mjs [--size small,medium,large] [--on node,chromium,webkit] [--runs 5]
//                                         [--folder DIR] [--keep] [--json FILE]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { buildCoreBundle, CORE_BUNDLE, now, startBed } from "../../e2e/web-core-bed/bed.ts";
import { commit, machine, startServer, table } from "./footprint.mjs";
import { SIZES } from "./startup-history-data.mjs";

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const TARGETS = ["node", "chromium", "webkit"];
const USAGE = `Usage: node scripts/perf/startup-history.mjs [--size small,medium,large] [--on node,chromium,webkit]
         [--runs 5] [--folder DIR] [--keep] [--json FILE]`;
/** What a start keeps of the `messages` files for the next one (packages/server/src/platform/message-index-cache.ts). */
const KEPT_INDEX = "storage/message-index-cache.json";
/** Beside the name of a target: its starts that found the index. */
const WITH_INDEX = ", with the index";
/** The parts of a start, in the order the table shows them. */
const PARTS = {
  totalMs: "total",
  listingMs: "listing",
  readMs: "reading",
  parseMs: "parsing",
  indexMs: "indexing",
  restMs: "the rest",
};
const MB = 1e6;

/**
 * The phone's storage as a folder on this computer: the test bed's own keeps every file in memory, which a large
 * history does not fit. It counts the time its reads of `messages` files take, so the rest of the wait is the relay's.
 * Nothing is synced to disk and a write is not all or nothing: the folders are made up, and a start writes next to
 * nothing. Any program on this computer can reach the bed's socket, so no path leads out of the folder.
 */
export class FolderBackend {
  messages = { files: 0, bytes: 0, ms: 0 };
  #root;
  constructor(root) {
    this.#root = fs.realpathSync(root);
  }
  #at(path) {
    const asked = resolve(this.#root, path);
    const found = join(fs.realpathSync(dirname(asked)), basename(asked));
    const link = fs.lstatSync(found, { throwIfNoEntry: false })?.isSymbolicLink();
    if (link || !found.startsWith(this.#root + sep)) {
      throw Object.assign(new Error(`EACCES: ${path} is not in the data folder`), { code: "EACCES" });
    }
    return found;
  }
  async list() {
    const entries = [];
    const walk = (folder, prefix) => {
      for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
        if (!entry.isFile() && !entry.isDirectory()) continue;
        const { size, mtimeMs } = fs.statSync(join(folder, entry.name));
        const path = prefix + entry.name;
        entries.push({ path, folder: entry.isDirectory(), size: entry.isFile() ? size : 0, mtimeMs });
        if (entry.isDirectory()) walk(join(folder, entry.name), `${path}/`);
      }
    };
    walk(this.#root, "");
    return entries;
  }
  async read(path) {
    const began = performance.now();
    const bytes = fs.readFileSync(this.#at(path));
    if (path.startsWith("storage/tables/messages/")) {
      this.messages.files += 1;
      this.messages.bytes += bytes.byteLength;
      this.messages.ms += performance.now() - began;
    }
    return bytes;
  }
  async readPart(path, position, length) {
    return this.#opened(path, "r", (file) => {
      const bytes = Buffer.alloc(Math.min(length, Math.max(0, fs.fstatSync(file).size - position)));
      return bytes.subarray(0, fs.readSync(file, bytes, 0, bytes.byteLength, position));
    });
  }
  async write(path, bytes) {
    fs.writeFileSync(this.#at(path), bytes);
  }
  async writePart(path, position, bytes) {
    const { O_RDWR, O_CREAT } = fs.constants;
    this.#opened(path, O_RDWR | O_CREAT, (file) => {
      for (let done = 0; done < bytes.byteLength;) {
        done += fs.writeSync(file, bytes, done, bytes.byteLength - done, position + done);
      }
    });
  }
  async setSize(path, size) {
    fs.truncateSync(this.#at(path), size);
  }
  async sync(path) {
    fs.statSync(this.#at(path));
  }
  async copy(from, to) {
    fs.copyFileSync(this.#at(from), this.#at(to));
  }
  async remove(path) {
    fs.rmSync(this.#at(path), { recursive: true });
  }
  async rename(from, to) {
    fs.renameSync(this.#at(from), this.#at(to));
  }
  async makeFolder(path) {
    if (!fs.statSync(this.#at(path), { throwIfNoEntry: false })?.isDirectory()) fs.mkdirSync(this.#at(path));
  }
  #opened(path, flags, use) {
    const file = fs.openSync(this.#at(path), flags);
    try {
      return use(file);
    } finally {
      fs.closeSync(file);
    }
  }
}

/** The files and bytes of every table, and of the whole data folder, with the .bak copies apart. */
async function survey(dataDir) {
  const folder = { files: 0, bytes: 0, tables: {} };
  for (const { path, folder: isFolder, size } of await new FolderBackend(dataDir).list()) {
    if (isFolder) continue;
    folder.files += 1;
    folder.bytes += size;
    const table = /^storage\/tables\/([^/]+)\//u.exec(path)?.[1];
    if (!table) continue;
    const of = (folder.tables[table] ??= { files: 0, bytes: 0, backups: 0, backupBytes: 0 });
    const backup = path.endsWith(".bak");
    of[backup ? "backups" : "files"] += 1;
    of[backup ? "backupBytes" : "bytes"] += size;
  }
  return folder;
}

/**
 * The most memory the processes have held so far, the largest of them: the physical footprint on macOS, the resident
 * size on Linux. Null elsewhere.
 */
function peakMemory(pids, tempDir) {
  let peak = null;
  for (const pid of pids) {
    try {
      if (process.platform === "darwin") {
        const file = join(tempDir, "footprint.json");
        execFileSync("footprint", ["--noCategories", "-f", "bytes", "-j", file, "--pid", String(pid)], {
          stdio: "ignore",
        });
        const [found] = JSON.parse(fs.readFileSync(file, "utf8")).processes;
        peak = Math.max(peak, found.auxiliary.phys_footprint_peak);
      } else if (process.platform === "linux") {
        const status = fs.readFileSync(`/proc/${pid}/status`, "utf8");
        peak = Math.max(peak, Number(/^VmHWM:\s+(\d+) kB$/mu.exec(status)[1]) * 1024);
      }
    } catch {
      // The process ended, or the platform has no such tool.
    }
  }
  return peak;
}

/** The pids of the browsers' page processes. On macOS WebKit's are no children of the browser's. */
function pageProcesses() {
  if (process.platform === "win32") return [];
  const listing = execFileSync("ps", ["-A", "-ww", "-o", "pid=,command="], { encoding: "utf8", maxBuffer: 64 * MB });
  return listing
    .split("\n")
    .filter((line) => /--type=renderer|WebKit\.WebContent|(?:WebKit|WPE)WebProcess/u.test(line))
    .map((line) => Number.parseInt(line, 10));
}

async function chatsAnswered(origin, chats) {
  const response = await fetch(`${origin}api/chats`);
  const text = await response.text();
  if (!response.ok) throw new Error(`GET /api/chats answered ${response.status}: ${text.slice(0, 500)}`);
  return () => {
    const answered = JSON.parse(text).length;
    if (answered !== chats) throw new Error(`GET /api/chats answered ${answered} chats of ${chats}`);
  };
}

/** The probes tell the parts of a start by its file calls, so a store that reads its files another way breaks them. */
function allFilesTimed(timed, expected) {
  if (timed !== expected) {
    throw new Error(
      `The timings saw ${timed} messages files read and not ${expected}: the store starts in another way now`,
    );
  }
}

/** Waits for the index, which the Engine writes a few seconds after it answers. */
async function indexKept(dataDir) {
  for (const began = performance.now(); !fs.existsSync(join(dataDir, KEPT_INDEX)); await sleep(100)) {
    if (performance.now() - began > 60_000) throw new Error("The start kept no message index for the next one");
  }
}

/** A start keeps nothing of a message file written less than 3 s before it (SETTLED_FILE_MS in file-table-disk.ts). */
async function messagesSettled(dataDir) {
  const folder = join(dataDir, "storage/tables/messages");
  const newest = Math.max(...fs.readdirSync(folder).map((name) => fs.statSync(join(folder, name)).mtimeMs));
  await sleep(Math.max(0, newest + 4_000 - Date.now()));
}

/** One start of the built server: its process from its start. */
async function startOnNode({ dataDir, chats, filesToRead, keepIndex, tempDir, own }) {
  let stop;
  const { child, pid, port, started, readyMs, timeline } = await startServer(
    dataDir,
    join(tempDir, ".env"),
    (stopServer) => own((stop = stopServer)),
    ["--import", pathToFileURL(here("startup-history-node.mjs")).href],
  );
  const check = await chatsAnswered(`http://127.0.0.1:${port}/`, chats);
  const totalMs = performance.now() - started;
  check();
  const peakBytes = peakMemory([pid], tempDir);
  const { listingMs, loads, reads } = await new Promise((done, fail) => {
    child.on("message", (message) => message?.type === "startup-history" && done(message.record));
    child.once("exit", (code) => fail(new Error(`The server exited (code ${code}) before it told its timings`)));
    // Fails too when the server had exited before this.
    child.send({ type: "startup-history" }, (error) => error && fail(error));
  });
  if (keepIndex) await indexKept(dataDir);
  await stop();
  allFilesTimed(reads.messages?.files, filesToRead);
  const { readMs, parseMs } = reads.messages;
  const indexMs = loads.messages - readMs - parseMs;
  const otherTables = Object.entries(loads)
    .filter(([name]) => name !== "messages")
    .map(([name, ms]) => ({ name, ms }));
  const requestMs = totalMs - readyMs;
  return { totalMs, listingMs, readMs, parseMs, indexMs, requestMs, peakBytes, otherTables, timeline: timeline() };
}

/** One start of the phone build: the core's worker from its start, in a browser of its own. */
async function startOnPhoneBuild({ engine, dataDir, chats, filesToRead, keepIndex, tempDir, own }) {
  const { default: playwright } = await import("@playwright/test");
  const storage = new FolderBackend(dataDir);
  const bed = await startBed({
    clientDist: tempDir,
    storage,
    corePageFiles: {
      "/web-core/core-entry.js": here("startup-history-worker.mjs"),
      "/web-core/core-entry-built.js": CORE_BUNDLE,
    },
  });
  let closed;
  const closeBed = () => (closed ??= bed.close());
  own(closeBed);
  const others = new Set(pageProcesses());
  const browser = await playwright[engine].launch({ handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false });
  let stopped;
  const stop = () => (stopped ??= browser.close().finally(closeBed));
  own(stop);
  const page = await browser.newPage();
  const said = [];
  page.on("console", (message) => message.type() === "error" && said.push(message.text()));
  page.on("pageerror", (error) => said.push(error.message));
  try {
    await page.goto(bed.coreUrl);
    const check = await chatsAnswered(bed.interfaceUrl, chats);
    const answeredAt = now();
    check();
    const peakBytes = peakMemory(
      pageProcesses().filter((pid) => !others.has(pid)),
      tempDir,
    );
    const record = await page.workers()[0].evaluate(() => globalThis.startupHistory);
    // With the index the probe takes every message file read for an opened chat's, and a start here opens none.
    allFilesTimed(record.parsed + (record.reads["messages, chats opened"]?.files ?? 0), filesToRead);
    if (keepIndex) await indexKept(dataDir);
    const { workerBegan, listingMs, parseMs, indexMs, relayMs, backupRelayMs, decodeMs, timeline } = record;
    return {
      totalMs: answeredAt - workerBegan,
      listingMs,
      readMs: record.keptIndexRelayMs + record.harvestMs - parseMs - indexMs,
      parseMs,
      indexMs,
      // Sent before the core was ready, it waited in the relay until then: that wait is the start's, not the request's.
      requestMs: answeredAt - workerBegan - record.readyMs,
      peakBytes,
      // What `reading` is made of. The rest of it is the turn the store waits for between two files.
      reading: { relayMs, backupRelayMs, decodeMs, diskMs: storage.messages.ms },
      otherTables: Object.entries(record.reads).map(([name, { readMs }]) => ({ name, ms: readMs })),
      calls: record.calls,
      timeline,
    };
  } catch (error) {
    throw said.length ? new Error(`${error.message}\nThe core's page said:\n${said.join("\n")}`) : error;
  } finally {
    await stop();
  }
}

const sorted = (values) => [...values].sort((a, b) => a - b);
const median = (values) => sorted(values)[(values.length - 1) >> 1];
const count = (value) => Math.round(value).toLocaleString("en-US");
const megabytes = (bytes) => (bytes === null ? "n/a" : `${count(bytes / MB)} MB`);

/** The report of the runs so far, as text. */
export function formatReport({ machine: host, version, commit: at, runs, sizes }) {
  const lines = [
    `Marinara Engine ${version}${at ? ` (${at})` : ""} on ${host.os} ${host.arch}, ${host.cpu}, Node ${host.node}`,
    "",
    ...Object.entries(sizes).map(([size, { chats, messages, folder, indexBytes }]) => {
      const { files, bytes, backups, backupBytes } = folder.tables.messages;
      return (
        `${size}: ${count(chats)} chats, ${count(messages)} messages; ${count(folder.files)} files, ` +
        `${megabytes(folder.bytes)}; messages: ${files} files, ${megabytes(bytes)}, and ${backups} .bak, ` +
        `${megabytes(backupBytes)}; the index kept of them: ${(indexBytes / MB).toFixed(1)} MB`
      );
    }),
    "",
    `Start to the first answered GET /api/chats, in ms: median / worst of ${runs} ${runs === 1 ? "run" : "runs"}`,
  ];
  const measured = Object.entries(sizes).flatMap(([size, { folder, targets }]) =>
    Object.entries(targets).map(([target, starts]) => ({ size, target, folder, starts })),
  );
  const cell = (values) => `${count(median(values))} / ${count(Math.max(...values))}`;
  lines.push(
    table(
      [
        ["Size", "On", ...Object.values(PARTS)],
        ...measured.map(({ size, target, starts }) => [
          size,
          target,
          ...Object.keys(PARTS).map((part) => cell(starts.map((start) => start[part]))),
        ]),
      ],
      2,
    ),
    "",
    "The most memory the process held, and speeds over the `messages` files (the phone build reads each .bak too)",
    table(
      [
        ["Size", "On", "peak memory", "reading", "parsing", "of reading: relay", "disk", "decoding", "between files"],
        ...measured.map(({ size, target, folder, starts }) => {
          const { bytes, backupBytes } = folder.tables.messages;
          const of = (value) => median(starts.map(value));
          const speed = (amount, ms) => `${count(amount / MB / (ms / 1000))} MB/s`;
          // With the index a start reads none of these files.
          const indexed = target.endsWith(WITH_INDEX);
          const phone = !target.startsWith("node") && !indexed;
          return [
            size,
            target,
            megabytes(starts[0].peakBytes === null ? null : Math.max(...starts.map((start) => start.peakBytes))),
            ...(indexed
              ? ["", ""]
              : [
                  speed(
                    phone ? bytes + backupBytes : bytes,
                    of((start) => start.readMs),
                  ),
                  speed(
                    bytes,
                    of((start) => start.parseMs),
                  ),
                ]),
            ...(phone
              ? [
                  of(({ reading }) => reading.relayMs + reading.backupRelayMs - reading.diskMs),
                  of(({ reading }) => reading.diskMs),
                  of(({ reading }) => reading.decodeMs),
                  of(({ readMs, reading }) => readMs - reading.relayMs - reading.backupRelayMs - reading.decodeMs),
                ].map((ms) => `${count(ms)} ms`)
              : ["", "", "", ""]),
          ];
        }),
      ],
      2,
    ),
  );
  for (const { size, target, starts } of measured) {
    const middle = starts.find((start) => start.totalMs === median(starts.map(({ totalMs }) => totalMs)));
    const steps = middle.timeline?.slowest.map(({ stage, selfMs }) => `${stage} ${count(selfMs)}`) ?? [];
    const tables = [...middle.otherTables].sort((a, b) => b.ms - a.ms).slice(0, 5);
    lines.push(
      "",
      `${size}, ${target}, in the run with the median total, in ms:`,
      `  GET /api/chats itself: ${count(middle.requestMs)}`,
      `  the start's own slowest steps: ${steps.join(", ") || "n/a"}`,
      `  other tables ${target.startsWith("node") ? "loaded" : "read"}: ${tables.map(({ name, ms }) => `${name} ${count(ms)}`).join(", ")}`,
    );
  }
  return lines.join("\n");
}

async function main(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      size: { type: "string", default: Object.keys(SIZES).join() },
      on: { type: "string", default: TARGETS.join() },
      runs: { type: "string", default: "5" },
      folder: { type: "string" },
      keep: { type: "boolean" },
      json: { type: "string" },
      help: { type: "boolean" },
    },
  });
  const chosen = values.size.split(",");
  const targets = values.on.split(",");
  const runs = Number(values.runs);
  const known = chosen.every((size) => Object.hasOwn(SIZES, size)) && targets.every((name) => TARGETS.includes(name));
  if (values.help || !known || !Number.isSafeInteger(runs) || runs < 1) {
    (values.help ? process.stdout : process.stderr).write(`${USAGE}\n`);
    process.exitCode = values.help ? 0 : 1;
    return;
  }
  const say = (text) => process.stderr.write(`${text}\n`);

  const version = JSON.parse(fs.readFileSync(here("../../package.json"), "utf8")).version;
  const report = { version, commit: commit(), machine: machine(), runs, sizes: {} };
  const tempDir = fs.mkdtempSync(join(os.tmpdir(), "marinara-startup-history-"));
  // The bed's interface, which no one opens here.
  fs.writeFileSync(join(tempDir, "index.html"), "<!doctype html>\n");
  const root = values.folder ? resolve(values.folder) : join(tempDir, "folders");
  const stops = [];
  const own = (stop) => stops.unshift(stop);
  /** The folders made here and not yet deleted. */
  const made = new Set();
  let cleanedUp;
  const cleanUp = () =>
    (cleanedUp ??= (async () => {
      for (const stop of stops) await stop().catch((error) => say(`Cleanup failed: ${error.message}`));
      for (const folder of made) fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      if (values.keep && !values.folder) say(`The data folders are in ${root}`);
      else fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    })());
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.once(signal, () => void cleanUp().finally(() => process.exit(128 + os.constants.signals[signal])));
  }

  try {
    if (targets.some((target) => target !== "node")) say(buildCoreBundle());
    for (const size of chosen) {
      const dataDir = join(root, size);
      if (fs.existsSync(dataDir)) say(`Using the ${size} folder already in ${root}`);
      else {
        say(`Making the ${size} folder...`);
        // Under another name until it is whole, so an interrupted one is never measured.
        const unfinished = `${dataDir}.unfinished`;
        made.add(unfinished);
        fs.rmSync(unfinished, { recursive: true, force: true });
        // The server's first start on the empty folder: with none, it would take the chats for a history from before
        // the agents were packages of their own and download all of them.
        fs.mkdirSync(unfinished, { recursive: true });
        let stop;
        await startServer(unfinished, join(tempDir, ".env"), (stopServer) => own((stop = stopServer)));
        await stop();
        execFileSync(process.execPath, [here("startup-history-data.mjs"), size, unfinished], {
          stdio: ["ignore", "ignore", "inherit"],
        });
        fs.renameSync(unfinished, dataDir);
        made.delete(unfinished);
        if (!values.keep) made.add(dataDir);
      }
      const { chats, messages } = SIZES[size];
      const folder = await survey(dataDir);
      const messageFiles = folder.tables.messages.files;
      const keptIndex = join(dataDir, KEPT_INDEX);
      const measured = (report.sizes[size] = { chats, messages, folder, targets: {} });
      for (const target of targets) {
        const startOnce = async (what, filesToRead, keepIndex = false) => {
          const options = { engine: target, dataDir, chats, filesToRead, keepIndex, tempDir, own };
          const start = await (target === "node" ? startOnNode(options) : startOnPhoneBuild(options));
          start.restMs = start.totalMs - start.listingMs - start.readMs - start.parseMs - start.indexMs;
          say(`${size}, ${target}, ${what}: ${count(start.totalMs)} ms`);
          return start;
        };
        const starts = (measured.targets[target] = []);
        // One start more, first and not counted: it copies the Engine's own files into the folder.
        for (let run = 0; run <= runs; run += 1) {
          fs.rmSync(keptIndex, { force: true });
          const start = await startOnce(run ? `run ${run} of ${runs}` : "first start", messageFiles);
          if (run) starts.push(start);
        }
        fs.rmSync(keptIndex, { force: true });
        await messagesSettled(dataDir);
        await startOnce("a start that keeps the index", messageFiles, true);
        measured.indexBytes = fs.statSync(keptIndex).size;
        const indexed = (measured.targets[target + WITH_INDEX] = []);
        for (let run = 1; run <= runs; run += 1) {
          indexed.push(await startOnce(`with the index, run ${run} of ${runs}`, 0));
        }
      }
      if (made.delete(dataDir)) fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  } finally {
    await cleanUp();
  }
  process.stdout.write(`${formatReport(report)}\n`);
  if (values.json) fs.writeFileSync(values.json, `${JSON.stringify(report, null, 2)}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`The measurement failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
