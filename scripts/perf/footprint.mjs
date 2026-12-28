#!/usr/bin/env node
// Footprint (#11270): start-up time, memory and idle CPU of the Engine's processes, so the desktop app can be judged
// against what the Engine costs today. See "Footprint" in scripts/perf/README.md.
//
//   node scripts/perf/footprint.mjs server  [--idle 30] [--json FILE] [--data-dir DIR]
//   node scripts/perf/footprint.mjs browser [--idle 30] [--json FILE] [--data-dir DIR]
//   node scripts/perf/footprint.mjs tree --pid PID [--idle 30] [--json FILE]
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import { join, posix, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ACCEPTED_TERMS, TERMS_STORAGE_KEY } from "../first-start-terms.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SERVER_ROOT = join(ROOT, "packages", "server");
const SERVER_ENTRY = join(SERVER_ROOT, "dist", "index.js");
const CLIENT_INDEX = join(ROOT, "packages", "client", "dist", "index.html");
const KIB = 1024;
const MIB = 1024 * 1024;
const USAGE = `Usage:
  node scripts/perf/footprint.mjs server  [--idle SECONDS] [--json FILE] [--data-dir DIR]
  node scripts/perf/footprint.mjs browser [--idle SECONDS] [--json FILE] [--data-dir DIR]
  node scripts/perf/footprint.mjs tree --pid PID [--idle SECONDS] [--json FILE]`;

// Memory fields a process record can carry, in the order the table shows them. Each platform fills its own.
const METRICS = {
  pss: "PSS: proportional set size from /proc/PID/smaps_rollup. A page shared by n processes counts 1/n in each, so totals add up.",
  rss: "RSS: resident size. A shared page counts in full in every process that maps it, so a total over several processes reads high.",
  footprint:
    "phys footprint: what macOS charges the process (Activity Monitor's Memory column), from footprint(1). Totals add up.",
  workingSet: "working set: resident pages. Like RSS, shared pages count in every process.",
  privateBytes: "private bytes: memory committed to the process alone (Task Manager's Commit size).",
};

/** A `ps` CPU time ("1-02:03:04", "319:41.62", "00:00:01.50") in milliseconds. */
export function parseCpuTime(text) {
  const [days, clock] = text.includes("-") ? text.split("-") : ["0", text];
  const seconds = clock.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  return Math.round((Number(days) * 86_400 + seconds) * 1000);
}

/** `ps -A -o pid=,ppid=,rss=,time=,comm=` (macOS). RSS is in KiB; the command comes last because it can hold spaces. */
export function parsePsListing(text) {
  const processes = [];
  for (const line of text.split("\n")) {
    const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(.*\S)\s*$/u.exec(line);
    if (!match) continue;
    processes.push({
      pid: Number(match[1]),
      ppid: Number(match[2]),
      name: posix.basename(match[5]),
      rss: Number(match[3]) * KIB,
      cpuMs: parseCpuTime(match[4]),
    });
  }
  return processes;
}

/** /proc/PID/status: name, parent and resident size (kernel threads have no VmRSS). */
export function parseProcStatus(text) {
  const field = (name) => new RegExp(`^${name}:\\s*(.*)$`, "mu").exec(text)?.[1];
  return {
    name: field("Name") ?? "?",
    ppid: Number(field("PPid")),
    rss: Number.parseInt(field("VmRSS") ?? "0", 10) * KIB,
  };
}

/** User plus system CPU from /proc/PID/stat, in clock ticks. The name in parentheses can hold spaces and parentheses. */
export function parseProcStatTicks(text) {
  const fields = text.slice(text.lastIndexOf(")") + 2).split(" ");
  return Number(fields[11]) + Number(fields[12]);
}

/** The Pss line of /proc/PID/smaps_rollup in bytes, or null without one. */
export function parseSmapsRollupPss(text) {
  const kib = /^Pss:\s+(\d+) kB$/mu.exec(text)?.[1];
  return kib === undefined ? null : Number(kib) * KIB;
}

/** Get-CimInstance Win32_Process as JSON: sizes in bytes, CPU times in 100 ns units. One process comes as an object. */
export function parseWindowsProcesses(json) {
  const rows = JSON.parse(json);
  return (Array.isArray(rows) ? rows : [rows]).map((row) => ({
    pid: row.ProcessId,
    ppid: row.ParentProcessId,
    name: row.Name ?? "?",
    workingSet: Number(row.WorkingSetSize ?? 0),
    privateBytes: Number(row.PrivatePageCount ?? 0),
    cpuMs: Math.round((Number(row.KernelModeTime ?? 0) + Number(row.UserModeTime ?? 0)) / 10_000),
  }));
}

/** `footprint -j` output as a map from pid to physical footprint in bytes. */
export function parseFootprintJson(json) {
  return new Map(JSON.parse(json).processes.map((entry) => [entry.pid, entry.footprint]));
}

/** The root and every process below it, parents before children; empty when the root is not in the listing. */
export function processTree(processes, rootPid) {
  const children = new Map();
  for (const proc of processes) children.set(proc.ppid, [...(children.get(proc.ppid) ?? []), proc]);
  const root = processes.find((proc) => proc.pid === rootPid);
  if (!root) return [];
  const tree = [root];
  const seen = new Set([rootPid]);
  for (let index = 0; index < tree.length; index++) {
    for (const child of children.get(tree[index].pid) ?? []) {
      if (seen.has(child.pid)) continue;
      seen.add(child.pid);
      tree.push(child);
    }
  }
  return tree;
}

/** Each memory metric that every process has, summed. */
function memoryTotals(processes) {
  const totals = {};
  for (const metric of Object.keys(METRICS)) {
    if (processes.length === 0 || !processes.every((proc) => typeof proc[metric] === "number")) continue;
    totals[metric] = processes.reduce((sum, proc) => sum + proc[metric], 0);
  }
  return totals;
}

/**
 * One group of processes at ready and after the idle period: counts, memory totals, and CPU used between the two
 * listings as a percentage of one core. A process that started during the period counts all of its CPU time, and so
 * does one whose counter went down (another process took the pid). One that exited before the second listing drops out.
 */
export function summarizeGroup(ready, idle, elapsedMs) {
  const cpuAtReady = new Map(ready.map((proc) => [proc.pid, proc.cpuMs]));
  const cpuUsed = (proc) => {
    const before = cpuAtReady.get(proc.pid) ?? 0;
    return proc.cpuMs >= before ? proc.cpuMs - before : proc.cpuMs;
  };
  const cpuPercent = (proc) => (cpuUsed(proc) / elapsedMs) * 100;
  const round = (value) => Math.round(value * 100) / 100;
  return {
    atReady: { processes: ready.length, memory: memoryTotals(ready) },
    afterIdle: { processes: idle.length, memory: memoryTotals(idle) },
    idleCpuPercent: round(idle.reduce((sum, proc) => sum + cpuPercent(proc), 0)),
    processes: idle.map((proc) => ({ ...proc, idleCpuPercent: round(cpuPercent(proc)) })),
  };
}

// Linux reads /proc itself: slim containers often have no ps.
function linuxListing() {
  const processes = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/u.test(entry)) continue;
    try {
      const status = parseProcStatus(readFileSync(`/proc/${entry}/status`, "utf8"));
      processes.push({ pid: Number(entry), ...status, cpuMs: 0 });
    } catch {
      // The process exited while the folder was read.
    }
  }
  return processes;
}

let clockTicks;
function addLinuxDetails(processes) {
  try {
    clockTicks ??= Number(execFileSync("getconf", ["CLK_TCK"], { encoding: "utf8" }).trim()) || 100;
  } catch {
    clockTicks = 100;
  }
  for (const proc of processes) {
    try {
      proc.cpuMs = Math.round((parseProcStatTicks(readFileSync(`/proc/${proc.pid}/stat`, "utf8")) * 1000) / clockTicks);
      const pss = parseSmapsRollupPss(readFileSync(`/proc/${proc.pid}/smaps_rollup`, "utf8"));
      if (pss !== null) proc.pss = pss;
    } catch {
      // Not readable (another user's process, or it exited): the record keeps RSS only, and PSS drops from the totals.
    }
  }
}

function addMacFootprints(processes, tempDir) {
  if (processes.length === 0) return;
  const file = join(tempDir, "footprint.json");
  try {
    const pids = processes.flatMap((proc) => ["--pid", String(proc.pid)]);
    execFileSync("footprint", ["--noCategories", "-f", "bytes", "-j", file, ...pids], { stdio: "ignore" });
    const footprints = parseFootprintJson(readFileSync(file, "utf8"));
    for (const proc of processes) if (footprints.has(proc.pid)) proc.footprint = footprints.get(proc.pid);
  } catch {
    // No footprint tool (or it failed): RSS stays the only metric.
  }
}

/** Lists every process once and returns the tree under each root, with this platform's memory and CPU fields. */
function snapshot(roots, tempDir) {
  const at = performance.now();
  let listing;
  if (process.platform === "win32") {
    const command =
      "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,WorkingSetSize,PrivatePageCount,KernelModeTime,UserModeTime | ConvertTo-Json -Compress";
    listing = parseWindowsProcesses(
      execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], {
        encoding: "utf8",
        maxBuffer: 64 * MIB,
        windowsHide: true,
      }),
    );
  } else if (process.platform === "linux") {
    listing = linuxListing();
  } else {
    listing = parsePsListing(
      execFileSync("ps", ["-A", "-o", "pid=,ppid=,rss=,time=,comm="], { encoding: "utf8", maxBuffer: 64 * MIB }),
    );
  }
  const groups = Object.fromEntries(Object.entries(roots).map(([name, pid]) => [name, processTree(listing, pid)]));
  const members = Object.values(groups).flat();
  if (process.platform === "linux") addLinuxDetails(members);
  if (process.platform === "darwin") addMacFootprints(members, tempDir);
  return { at, groups };
}

async function freePort() {
  const server = createServer();
  await new Promise((done, fail) => server.once("error", fail).listen(0, "127.0.0.1", done));
  const { port } = server.address();
  await new Promise((done) => server.close(done));
  return port;
}

/**
 * Starts the built server on `dataDir` and resolves once it says it is ready. `own` takes the function that stops it;
 * `nodeArgs` go to Node before the server's file (startup-history.mjs loads its timings that way).
 */
export async function startServer(dataDir, envFile, own, nodeArgs = []) {
  if (!existsSync(SERVER_ENTRY)) throw new Error(`No server build at ${SERVER_ENTRY}. Run pnpm build first.`);
  const port = await freePort();
  const started = performance.now();
  // Production settings as the launchers use them. LOG_LEVEL=info (request lines off) and JSON lines only so this
  // script can read the server's own start-up timeline; the default level, warn, does not print it. A storage folder or
  // certificate from the shell would send the run to someone's real data or to https, so those are dropped.
  const child = spawn(process.execPath, [...nodeArgs, SERVER_ENTRY], {
    cwd: SERVER_ROOT,
    stdio: ["ignore", "pipe", "inherit", "ipc"],
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOST: "127.0.0.1",
      PORT: String(port),
      DATA_DIR: dataDir,
      FILE_STORAGE_DIR: undefined,
      MARINARA_FILE_STORAGE_DIR: undefined,
      SSL_CERT: undefined,
      SSL_KEY: undefined,
      MARINARA_ENV_FILE: envFile,
      LOG_LEVEL: "info",
      LOG_FORMAT: "json",
      LOG_DISABLE_REQUEST_LOGGING: "true",
    },
  });
  let timeline = null;
  createInterface({ input: child.stdout }).on("line", (line) => {
    if (!line.includes('"startup.ready"')) return;
    try {
      const { elapsedMs, slowest } = JSON.parse(line);
      timeline = { elapsedMs, slowest };
    } catch {
      // Not a JSON line.
    }
  });
  const exited = new Promise((done) => child.once("exit", done));
  own(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill("SIGTERM");
    const timer = setTimeout(() => child.kill("SIGKILL"), 15_000);
    await exited;
    clearTimeout(timer);
  });
  await new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error("The server was not ready within 3 minutes")), 180_000);
    child.on("message", (message) => {
      if (message?.type !== "marinara:ready") return;
      clearTimeout(timer);
      done();
    });
    void exited.then((code) => {
      clearTimeout(timer);
      fail(new Error(`The server exited (code ${code}) before it was ready`));
    });
  });
  const readyMs = Math.round(performance.now() - started);
  return { child, pid: child.pid, port, started, readyMs, timeline: () => timeline };
}

/** A new install opens the language screen and not the app. This answers it with English and keeps every other setting. */
async function skipLanguageScreen(settings) {
  const { value } = await (await fetch(settings)).json();
  const current = value ? JSON.parse(value) : { firstStartLanguage: "ask" };
  if (current.firstStartLanguage !== "ask") return;
  const saved = await fetch(settings, {
    method: "PUT",
    headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
    body: JSON.stringify({ value: JSON.stringify({ ...current, firstStartLanguage: "done" }) }),
  });
  if (!saved.ok) throw new Error(`The settings could not be saved (${saved.status})`);
}

async function openBrowser(url, own) {
  if (!existsSync(CLIENT_INDEX)) throw new Error(`No client build at ${CLIENT_INDEX}. Run pnpm build first.`);
  const { chromium } = await import("@playwright/test");
  const started = performance.now();
  // The full Chromium build in its new headless mode, which keeps a real browser's process layout. launchServer
  // gives the browser's pid; a plain launch() hides it. Signals are main's: Playwright's own Ctrl+C handler exits
  // before the server is stopped.
  const server = await chromium.launchServer({
    channel: "chromium",
    headless: true,
    handleSIGINT: false,
    handleSIGTERM: false,
    handleSIGHUP: false,
  });
  let browser;
  own(async () => {
    await browser?.close().catch(() => {});
    await server.close();
  });
  browser = await chromium.connect(server.wsEndpoint());
  const page = await browser.newPage();
  // In this browser alone, because the data folder may be somebody's own.
  await page.addInitScript(([key, answer]) => localStorage.setItem(key, answer), [TERMS_STORAGE_KEY, ACCEPTED_TERMS]);
  await page.goto(url, { waitUntil: "load" });
  // The app itself, and not a screen before it.
  await page.locator('[data-component="AppShell"]').waitFor();
  // The first screen fetches its data after load; stop waiting after 15 s if the page keeps polling.
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  return { pid: server.process().pid, loadMs: Math.round(performance.now() - started) };
}

export function machine() {
  let system = `${os.type()} ${os.release()}`;
  try {
    if (process.platform === "darwin") {
      system = `macOS ${execFileSync("sw_vers", ["-productVersion"], { encoding: "utf8" }).trim()}`;
    } else if (process.platform === "linux") {
      system = /^PRETTY_NAME="?(.*?)"?$/mu.exec(readFileSync("/etc/os-release", "utf8"))?.[1] ?? system;
    } else {
      system = os.version();
    }
  } catch {
    // Keep the kernel name and release.
  }
  const cpus = os.cpus();
  return {
    os: system,
    arch: process.arch,
    cpu: cpus[0]?.model.trim() ?? "?",
    cores: cpus.length,
    memoryBytes: os.totalmem(),
    node: process.version,
  };
}

export function commit() {
  try {
    return execFileSync("git", ["rev-parse", "--short=10", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

const mib = (bytes) => (bytes === undefined ? "n/a" : `${(bytes / MIB).toFixed(1)} MiB`);
const ms = (value) => `${value.toLocaleString("en-US")} ms`;

export function table(rows, leftColumns) {
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)));
  return rows
    .map((row) =>
      row
        .map((cell, column) => (column < leftColumns ? cell.padEnd(widths[column]) : cell.padStart(widths[column])))
        .join("  ")
        .trimEnd(),
    )
    .join("\n");
}

export function formatReport(report) {
  const { machine: host, metrics, groups, startup } = report;
  const idle = `${report.idleSeconds} s`;
  const lines = [
    `Marinara Engine footprint: ${report.mode} mode`,
    `Machine: ${host.os} ${host.arch}, ${host.cpu} (${host.cores} cores), ${(host.memoryBytes / 1024 / MIB).toFixed(0)} GiB RAM, Node ${host.node}`,
    `Build: ${report.version}${report.commit ? `, commit ${report.commit}` : ""}`,
    ...metrics.map((metric) => `Memory, ${METRICS[metric]}`),
  ];
  if (startup?.serverReadyMs !== undefined) {
    const timeline = startup.serverTimeline;
    const slowest = timeline?.slowest
      ?.slice(0, 3)
      .map((phase) => `${phase.stage} ${ms(phase.selfMs)}`)
      .join(", ");
    lines.push(
      `Server ready in ${ms(startup.serverReadyMs)} (spawn to its ready message)` +
        (timeline ? `; its own timeline: ready at ${ms(timeline.elapsedMs)} of uptime, slowest steps ${slowest}` : ""),
    );
  }
  if (startup?.pageLoadMs !== undefined) {
    lines.push(`Page loaded in ${ms(startup.pageLoadMs)} (browser launch to the page's load and network idle)`);
  }
  const count = (group) =>
    group.atReady.processes === group.afterIdle.processes
      ? String(group.afterIdle.processes)
      : `${group.atReady.processes} then ${group.afterIdle.processes}`;
  const label = (metric) => METRICS[metric].split(":")[0];
  // Tree mode has no start-up to wait for: its first listing is taken when the script starts.
  const first = report.mode === "tree" ? "at start" : "at ready";
  lines.push(
    "",
    table(
      [
        [
          "group",
          "processes",
          ...metrics.flatMap((metric) => [`${label(metric)} ${first}`, `${label(metric)} after ${idle}`]),
          "idle CPU",
        ],
        ...Object.entries(groups).map(([name, group]) => [
          name,
          count(group),
          ...metrics.flatMap((metric) => [mib(group.atReady.memory[metric]), mib(group.afterIdle.memory[metric])]),
          `${group.idleCpuPercent.toFixed(2)}%`,
        ]),
      ],
      1,
    ),
    "",
    `By process, after ${idle} (idle CPU is a percentage of one core):`,
    table(
      [
        ["group", "pid", "name", ...metrics.map(label), "idle CPU"],
        ...Object.entries(groups)
          .filter(([name]) => name !== "total")
          .flatMap(([name, group]) =>
            group.processes.map((proc) => [
              name,
              String(proc.pid),
              proc.name.slice(0, 48),
              ...metrics.map((metric) => mib(proc[metric])),
              `${proc.idleCpuPercent.toFixed(2)}%`,
            ]),
          ),
      ],
      3,
    ),
  );
  return lines.join("\n");
}

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      idle: { type: "string", default: "30" },
      json: { type: "string" },
      pid: { type: "string" },
      "data-dir": { type: "string" },
      help: { type: "boolean" },
    },
  });
  const mode = positionals[0];
  const idleSeconds = Number(values.idle);
  const rootPid = Number(values.pid);
  if (
    values.help ||
    !["server", "browser", "tree"].includes(mode) ||
    !(idleSeconds >= 1 && idleSeconds * 1000 <= 2 ** 31 - 1) || // setTimeout's longest delay
    (mode === "tree" && !Number.isSafeInteger(rootPid))
  ) {
    (values.help ? process.stdout : process.stderr).write(`${USAGE}\n`);
    process.exitCode = values.help ? 0 : 1;
    return;
  }

  const version = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
  const report = { mode, version, commit: commit(), machine: machine(), idleSeconds };
  const tempDir = mkdtempSync(join(os.tmpdir(), "marinara-footprint-"));
  // What the script starts (newest first) and its temporary folder go once: at the end, on an error, or on Ctrl+C, a
  // kill or a closed terminal. In tree mode the measured process is not the script's, so it keeps running.
  const stops = [];
  const own = (stop) => stops.unshift(stop);
  let cleanedUp;
  const cleanUp = () =>
    (cleanedUp ??= (async () => {
      // A stop registered while another runs still runs, and one that fails does not keep the rest from running.
      while (stops.length > 0) {
        const stop = stops.shift();
        await stop().catch((error) => process.stderr.write(`Cleanup failed: ${error.message}\n`));
      }
      rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    })());
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.once(signal, () => void cleanUp().finally(() => process.exit(128 + os.constants.signals[signal])));
  }
  let server;
  try {
    const roots = {};
    if (mode === "tree") {
      roots.tree = rootPid;
    } else {
      process.stderr.write("Starting the server...\n");
      server = await startServer(
        values["data-dir"] ? resolve(values["data-dir"]) : join(tempDir, "data"),
        join(tempDir, ".env"),
        own,
      );
      roots.server = server.pid;
      report.startup = { serverReadyMs: server.readyMs };
      if (mode === "browser") {
        process.stderr.write("Opening the app in headless Chromium...\n");
        await skipLanguageScreen(`http://127.0.0.1:${server.port}/api/app-settings/ui`);
        const browser = await openBrowser(`http://127.0.0.1:${server.port}/`, own);
        roots.browser = browser.pid;
        report.startup.pageLoadMs = browser.loadMs;
      }
    }
    const ready = snapshot(roots, tempDir);
    if (ready.groups.tree?.length === 0) throw new Error(`No running process has pid ${rootPid}.`);
    process.stderr.write(`Idling for ${idleSeconds} s...\n`);
    await new Promise((done) => setTimeout(done, idleSeconds * 1000));
    const idle = snapshot(roots, tempDir);
    const elapsedMs = idle.at - ready.at;
    report.groups = Object.fromEntries(
      Object.keys(roots).map((name) => [name, summarizeGroup(ready.groups[name], idle.groups[name], elapsedMs)]),
    );
    if (Object.keys(roots).length > 1) {
      report.groups.total = summarizeGroup(
        Object.values(ready.groups).flat(),
        Object.values(idle.groups).flat(),
        elapsedMs,
      );
    }
    const groups = Object.values(report.groups);
    report.metrics = Object.keys(METRICS).filter((metric) =>
      groups.every((group) => metric in group.atReady.memory && metric in group.afterIdle.memory),
    );
    if (server) report.startup.serverTimeline = server.timeline();
  } finally {
    await cleanUp();
  }

  process.stdout.write(`${formatReport(report)}\n`);
  if (values.json) writeFileSync(values.json, `${JSON.stringify(report, null, 2)}\n`, "utf8");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`Footprint failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
