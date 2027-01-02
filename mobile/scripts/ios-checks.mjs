// @ts-check
// Runs the iPhone and iPad checks on this Mac as the ios-simulator job of .github/workflows/mobile-app.yml does: it reads
// the job from that file and runs its run blocks in their order. mobile/README.md, "Run the check on your Mac", says how
// to use it. No npm dependencies: the Ruby that comes with macOS reads the YAML.
//
//   pnpm --dir mobile check:ios [--skip-builds] [name ...]
//   pnpm --dir mobile check:ios --list
//
// What GitHub's runner gives the job comes from here: a folder (mobile/ios/local-checks), the files for GITHUB_ENV and
// the like, and two simulators. A second process, this file with --clean-up, holds the lock that lets one run at a time
// use the Mac. It creates the simulators, and is told of every process group and folder of the run. It removes them all
// when this process ends, in whatever way: it reads a pipe that macOS then closes.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { connect } from "node:net";
import { homedir, networkInterfaces, tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { sleep } from "./ios-core-app.mjs";

/**
 * @typedef {{ name: string, id?: string, if?: string, run?: string, env?: Record<string, unknown>,
 *   "timeout-minutes"?: number }} Step
 * @typedef {{ env: Record<string, unknown>, steps: Step[], "timeout-minutes": number }} Job
 * @typedef {{ done: string, commit: string, env: Record<string, string>, wrote: string[] }} Build what a build step left:
 *   when it was done, or nothing when it failed, what it added to the environment, and its files in the run's folder
 */

const self = fileURLToPath(import.meta.url);
const root = join(dirname(self), "../..");
const workflow = ".github/workflows/mobile-app.yml";
const folder = join(root, "mobile/ios/local-checks");
const LOCK = "/tmp/marinara-ios-checks.lock";
/** A file that this puts into the data of each simulator it creates, by which it knows them later. */
const MARK = "marinara-engine-check";

const simctl = (/** @type {string[]} */ ...args) =>
  execFileSync("xcrun", ["simctl", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

if (process.argv[2] === "--clean-up") {
  await cleanUp();
  process.exit();
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { list: { type: "boolean", default: false }, "skip-builds": { type: "boolean", default: false } },
});

// The job

/** @param {string} message @returns {never} */
function stop(message) {
  console.error(message);
  process.exit(1);
}
/** @type {Job} */
const job = JSON.parse(
  execFileSync("ruby", ["-ryaml", "-rjson", "-e", "puts YAML.load_file(ARGV[0])['jobs']['ios'].to_json", workflow], {
    cwd: root,
    encoding: "utf8",
  }),
);
const steps = job.steps.filter((step) => step.run);
for (const step of steps) {
  const known = ["name", "id", "if", "run", "env", "timeout-minutes"];
  const other = Object.keys(step).filter((key) => !known.includes(key));
  if (other.length > 0) stop(`${basename(self)} does not know "${other.join('", "')}" of the step "${step.name}".`);
}
const isBuild = (/** @type {Step} */ step) => step.id?.startsWith("build-") ?? false;
const isCheck = (/** @type {Step} */ step) => step.id?.startsWith("check-") ?? false;
/** What a person types for a step. @param {Step} step */
const shortName = (step) => step.id?.replace(/^check-/, "") ?? "";

/** What came of the steps so far, for the conditions and the expressions of the ones after them. */
let failed = false;
/** @type {Record<string, { outcome: string, outputs: Record<string, string> }>} */
const results = Object.fromEntries(
  steps.filter((step) => step.id).map((step) => [step.id, { outcome: "skipped", outputs: {} }]),
);
/** The steps' environment, to which each step can add. @type {Record<string, string>} */
const env = {};

/**
 * Whether a step's `if` holds, for the conditions the job uses. GitHub runs the job's parts side by side, each on a Mac of
 * its own. This Mac is every part, so a step of any part runs.
 * @param {string} [condition]
 */
function holds(condition = "success()") {
  const text = condition
    .replace(/^\$\{\{(.*)\}\}$/s, "$1")
    .replace(/matrix\.part [!=]= '[\w-]+'/g, "true")
    .trim();
  const terms = /(always|success|cancelled)\(\)/.test(text) ? text : `success() && ${text}`;
  return terms
    .split("&&")
    .map((part) => {
      const term = part.trim();
      if (["always()", "!cancelled()", "true"].includes(term)) return true;
      if (term === "success()") return !failed;
      const step = results[/^steps\.([\w-]+)\.outcome == 'success'$/.exec(term)?.[1] ?? ""];
      if (!step) throw new Error(`${basename(self)} cannot read the condition "${condition}".`);
      return step.outcome === "success";
    })
    .every(Boolean);
}

/** A text of the job with its expressions filled in. @param {unknown} text @returns {string} */
const fill = (text) =>
  String(text).replace(/\$\{\{(.*?)\}\}/gs, (whole, /** @type {string} */ expression) => {
    const [context, ...path] = expression.trim().split(".");
    /** @type {string | undefined} */
    let value;
    if (context === "env") value = env[path.join(".")];
    if (context === "github" && path[0] === "workspace") value = root;
    if (context === "steps" && path[1] === "outputs") value = results[String(path[0])]?.outputs[String(path[2])];
    if (value === undefined) throw new Error(`${basename(self)} cannot read the expression "${whole}".`);
    return value;
  });

for (const [name, value] of Object.entries(job.env)) env[name] = fill(value);

if (values.list) {
  for (const step of steps) {
    holds(step.if);
    for (const value of Object.values(step.env ?? {})) fill(value);
    fill(step.run);
  }
  const line = (/** @type {Step} */ step) => console.log(`  ${shortName(step).padEnd(16)}  ${step.name}`);
  console.log("Checks:");
  steps.filter(isCheck).forEach(line);
  console.log("Builds, which --skip-builds leaves out unless you name them:");
  steps.filter(isBuild).forEach(line);
  process.exit();
}

/** @param {string} name */
const named = (name) =>
  steps.find((step) => (isBuild(step) || isCheck(step)) && shortName(step) === name) ??
  stop(`There is no check or build called "${name}". This lists them: pnpm --dir mobile check:ios --list`);
const wanted = new Set(positionals.map(named));
const someChecks = [...wanted].some(isCheck);
/** Whether this run leaves a step out, as nobody asked for it. @param {Step} step */
const leftOut = (step) =>
  !wanted.has(step) && ((isBuild(step) && values["skip-builds"]) || (isCheck(step) && someChecks));

// The Mac

if (process.platform !== "darwin") stop("The iPhone and iPad checks run on a Mac with Xcode.");
/** @type {{ identifier: string, version: string, platform?: string }[]} */
let runtimes = [];
try {
  runtimes = JSON.parse(simctl("list", "runtimes", "available", "-j")).runtimes;
} catch {
  stop(
    "The checks need Xcode. Install it, open it once, and choose it with: sudo xcode-select -s /Applications/Xcode.app",
  );
}
const ios = runtimes
  .filter(({ identifier }) => identifier.includes(".iOS-"))
  .sort((a, b) => a.version.localeCompare(b.version, "en", { numeric: true }));
const runtime = ios.find(({ identifier }) => identifier.endsWith(`.${env.IOS_RUNTIME}`)) ?? ios.at(-1);
if (!runtime) stop("Xcode has no iOS simulator yet. Install one with: xcodebuild -downloadPlatform iOS");
const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const xcode = execFileSync("xcodebuild", ["-version"], { encoding: "utf8" }).split("\n")[0];

// The lock, and the process that holds it and cleans up

const keeper = spawn("lockf", ["-s", LOCK, process.execPath, self, "--clean-up"], {
  detached: true,
  stdio: ["pipe", "pipe", "inherit"],
});
const keeperGone = once(keeper, "exit");
const lines = createInterface({ input: keeper.stdout })[Symbol.asyncIterator]();
/** The second process's next line, or nothing once it has ended. @returns {Promise<string | undefined>} */
const hear = async () => (await lines.next()).value;
keeper.stdin.on("error", () => {});
const tell = (/** @type {string} */ line) => keeper.stdin.write(`${line}\n`);
let ready = false;
let interrupted = false;
for (const signal of /** @type {const} */ (["SIGINT", "SIGTERM", "SIGHUP"])) {
  process.on(signal, () => {
    if (!ready) {
      // Still waiting for another run, so there is nothing to clean up.
      keeper.kill();
      process.exit(130);
    }
    if (!interrupted) console.log("\nInterrupted. Deleting the simulators and stopping what this run started.");
    interrupted = true;
    keeper.stdin.end();
  });
}
const waiting = setTimeout(() => {
  console.log("Another run of these checks is using this Mac. This one waits until it has ended (Ctrl-C gives up).");
}, 1_000);
if ((await hear()) !== "ready") stop(`Could not take the lock ${LOCK}.`);
clearTimeout(waiting);
ready = true;
// A Mac that sleeps would stop the checks half-way.
spawn("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore" });

// What earlier builds left

const buildsFile = join(folder, "builds.json");
/** @type {Record<string, Build>} */
const builds = values["skip-builds"] && existsSync(buildsFile) ? JSON.parse(readFileSync(buildsFile, "utf8")) : {};
const missing = steps.filter((step) => isBuild(step) && leftOut(step) && !builds[String(step.id)]?.done);
if (missing.length > 0) {
  const names = missing.map(({ id }) => id).join(", ");
  stop(`--skip-builds needs the builds of an earlier run, and these are not there: ${names}. Run without it once.`);
}

const saveBuilds = () => writeFileSync(buildsFile, JSON.stringify(builds, null, 2));
// For this user alone: the logs hold the password of the run's Engine.
mkdirSync(folder, { recursive: true, mode: 0o700 });
saveBuilds();

// What GitHub's runner gives the job

const kept = new Set([basename(buildsFile), ...Object.values(builds).flatMap(({ wrote }) => wrote)]);
for (const name of readdirSync(folder)) {
  if (!kept.has(name)) rmSync(join(folder, name), { recursive: true, force: true });
}
const logs = join(folder, "logs");
mkdirSync(logs);
const summary = join(folder, "summary.md");
writeFileSync(summary, "");
// Outside the checkout, whose path can be too long for a socket in the temporary folder.
const temporary = mkdtempSync(join(realpathSync(tmpdir()), "ios-checks-"));
tell(`folder ${temporary}`);

const addresses = Object.values(networkInterfaces()).flatMap((all) => all ?? []);
const hosts = ["::1", ...addresses.filter(({ family }) => family === "IPv4").map(({ address }) => address)];
/** Whether something answers at a port of this Mac. @param {number} port */
const isTaken = async (port) => {
  for (const host of hosts) {
    const socket = connect({ port, host });
    const answers = await new Promise((resolve) => {
      socket.once("connect", () => resolve(true)).once("error", () => resolve(false));
    });
    socket.destroy();
    if (answers) return true;
  }
  return false;
};
/** The Engine's port. The sites and the test driver use some of the ten after it. */
let port = 17860;
while ((await Promise.all(Array.from({ length: 11 }, (_, index) => isTaken(port + index)))).some(Boolean)) port += 20;
/** The simulators' names by the job's names for them. @type {Record<string, string>} */
const simulators = {};
for (const key of ["IPHONE_NAME", "IPAD_NAME"]) {
  tell(`create ${runtime.identifier} ${env[key]}`);
  const name = await hear();
  if (interrupted) {
    await keeperGone;
    process.exit(130);
  }
  simulators[key] = name ?? stop(`Could not create the simulator ${env[key]}.`);
}
// From here to the first step nothing waits, so an interrupt is noticed there.
/** @type {Record<string, string>} */
const mac = {
  ...simulators,
  IOS_RUNTIME: String(runtime.identifier.split(".").at(-1)),
  QC_PORT: String(port),
  QC_OUT: join(folder, "mobile-qc"),
  RUNNER_TEMP: folder,
  TMPDIR: temporary,
  GITHUB_STEP_SUMMARY: summary,
  // pnpm asks nothing and changes no lockfile, as on GitHub.
  CI: "true",
  // The Engine would otherwise read, or make, the checkout's .env.
  MARINARA_ENV_FILE: join(folder, "engine.env"),
};
// Nothing else of the shell's environment: it can hold API keys and settings of the developer's own Engine.
delete env.DEVELOPER_DIR;
for (const name of ["PATH", "HOME", "USER", "LOGNAME", "SHELL", "LANG", "DEVELOPER_DIR", "pnpm_config_store_dir"]) {
  const value = process.env[name];
  if (value) env[name] = value;
}
Object.assign(env, mac);

console.log(
  `${xcode} and ${runtime.identifier.split(".").at(-1)}. GitHub's job uses ${job.env.DEVELOPER_DIR} and ${job.env.IOS_RUNTIME}.`,
);
console.log(`The Engine's port is ${port}. Each step's output is in ${logs}`);
if (spawnSync("pgrep", ["-x", "Simulator"]).status === 0) {
  console.log(
    "The Simulator app is open. If iphone fails for want of the on-screen keyboard, close the app and try again.",
  );
}
for (const step of steps.filter((step) => isBuild(step) && leftOut(step))) {
  const build = /** @type {Build} */ (builds[String(step.id)]);
  Object.assign(env, build.env);
  console.log(`Skipped: ${step.name} (done ${build.done} at ${build.commit}, the checkout is at ${commit})`);
}

// The steps

/** The lines NAME=value that a step wrote for the ones after it. @param {string} file @returns {Record<string, string>} */
const readLines = (file) =>
  Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [, name, value] = /^([\w-]+)=(.*)$/.exec(line) ?? [];
        if (!name) throw new Error(`${basename(self)} cannot read this line that a step wrote: ${line}`);
        return [name, value];
      }),
  );

/**
 * Whether any process of a group is left. With a signal, it sends that too.
 * @param {number} group @param {NodeJS.Signals | 0} [signal]
 */
function alive(group, signal = 0) {
  try {
    process.kill(-group, signal);
    return true;
  } catch {
    return false;
  }
}

/** A process group, and the ones that its programs made: pnpm gives each script a group. @param {number} group */
function groupsOf(group) {
  const processes = execFileSync("ps", ["-axo", "pid=,ppid=,pgid="], { encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => {
      const [pid = 0, parent = 0, own = 0] = line.trim().split(/\s+/).map(Number);
      return { pid, parent, own };
    });
  const groups = new Set([group]);
  for (let before = 0; before !== groups.size;) {
    before = groups.size;
    const members = new Set(processes.filter(({ own }) => groups.has(own)).map(({ pid }) => pid));
    // Groups 0 and 1 are the system's.
    for (const { parent, own } of processes) if (own > 1 && members.has(parent)) groups.add(own);
  }
  return [...groups];
}

/**
 * Ends process groups, first asking and then not, and gives the ones that are still there.
 * @param {number[]} groups @param {number} seconds how long they get
 */
async function end(groups, seconds) {
  let left = [...new Set(groups.flatMap(groupsOf))];
  for (const [signal, wait] of /** @type {const} */ ([
    ["SIGTERM", seconds],
    ["SIGKILL", 5],
  ])) {
    left = left.filter((group) => alive(group, signal));
    for (let tenths = 0; tenths < wait * 10 && left.length > 0; tenths += 1) {
      await sleep(100);
      left = left.filter((group) => alive(group));
    }
  }
  return left;
}

/** Runs a step's script as GitHub does, in a process group of its own. @param {Step} step @param {string} log */
async function runStep(step, log) {
  const files = { GITHUB_ENV: `${log}.env`, GITHUB_OUTPUT: `${log}.output` };
  for (const file of Object.values(files)) writeFileSync(file, "");
  const script = `${log}.sh`;
  writeFileSync(script, fill(step.run));
  const own = Object.fromEntries(Object.entries(step.env ?? {}).map(([name, value]) => [name, fill(value)]));
  const output = openSync(log, "w");
  const child = spawn("bash", ["--noprofile", "--norc", "-eo", "pipefail", script], {
    cwd: root,
    env: { ...env, ...own, ...files },
    detached: true,
    stdio: ["ignore", output, output],
  });
  const group = Number(child.pid);
  tell(`group ${group}`);
  closeSync(output);
  const minutes = step["timeout-minutes"] ?? job["timeout-minutes"];
  /** @type {Promise<unknown> | undefined} */
  let late;
  const timer = setTimeout(() => {
    late = end([group], 5);
  }, minutes * 60_000);
  const [code] = await once(child, "exit");
  clearTimeout(timer);
  await late;
  // The Engine and the stand-in sites go on after their step. A group that is empty is nobody's.
  if (alive(group)) for (const other of groupsOf(group)) tell(`group ${other}`);
  else tell(`gone ${group}`);
  const added = readLines(files.GITHUB_ENV);
  Object.assign(env, added);
  if (step.id)
    results[step.id] = { outcome: code === 0 ? "success" : "failure", outputs: readLines(files.GITHUB_OUTPUT) };
  return { result: code === 0 ? "passed" : late ? `failed: not done after ${minutes} minutes` : "failed", added };
}

const length = (/** @type {number} */ ms) => {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
};
/** @type {string[]} */
const table = [];
const started = Date.now();
for (const [index, step] of steps.entries()) {
  if (interrupted) break;
  if (leftOut(step)) continue;
  if (!holds(step.if)) {
    table.push(`${"skipped".padEnd(12)} ${step.name} (a step before it failed)`);
    continue;
  }
  const log = join(logs, `${String(index + 1).padStart(2, "0")}-${step.id ?? "step"}.log`);
  const before = new Set(readdirSync(folder));
  const build = { done: "", commit, env: {}, wrote: builds[String(step.id)]?.wrote ?? [] };
  const note = (/** @type {Partial<Build>} */ news) => {
    if (!isBuild(step)) return;
    builds[String(step.id)] = Object.assign(build, news);
    saveBuilds();
  };
  note({});
  process.stdout.write(`${step.name} ... `);
  const start = Date.now();
  const { result, added } = await runStep(step, log);
  note({ wrote: [...build.wrote, ...readdirSync(folder).filter((name) => !before.has(name))] });
  if (interrupted) break;
  const took = length(Date.now() - start);
  console.log(`${result} (${took})`);
  table.push(`${took.padEnd(12)} ${step.name}: ${result}`);
  if (result !== "passed") {
    failed = true;
    console.log(readFileSync(log, "utf8").trimEnd().split("\n").slice(-60).join("\n").replace(/^/gm, "  | "));
    console.log(`  The whole output: ${log}`);
  } else {
    note({ done: new Date().toLocaleString("sv"), env: added });
  }
}

keeper.stdin.end();
const [left] = await keeperGone;
const numbers = readFileSync(summary, "utf8");
if (!interrupted && numbers) console.log(`\nThe checks' own numbers:\n\n${numbers}`);
console.log(`\n${table.join("\n")}`);
if (left !== 0) {
  failed = true;
  console.log("\nSomething of this run is left on this Mac. The lines above say what.");
}
console.log(`\n${interrupted ? "Interrupted" : failed ? "Failed" : "Passed"} after ${length(Date.now() - started)}.`);
console.log(`Screenshots and the Engine's log: ${mac.QC_OUT}`);
process.exit(interrupted ? 130 : failed ? 1 : 0);

/**
 * The second process, which takes one line for each thing: `create <runtime> <device type>` for a simulator, whose name
 * it answers, `group <id>` and `folder <path>` for what the first process made, and `gone <id>` for a group that has
 * ended. It removes them all once the first process closes the pipe or is gone, and ends with an error when it cannot.
 */
async function cleanUp() {
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => {});
  // The first process and the terminal may be gone, and then nobody reads this.
  for (const stream of [process.stdout, process.stderr]) stream.on("error", () => {});
  const wrong = (/** @type {unknown} */ problem) => {
    console.error(String(problem instanceof Error ? problem.message : problem).trim());
    process.exitCode = 1;
  };
  const remove = (/** @type {string} */ udid) => {
    const { status } = spawnSync("xcrun", ["simctl", "delete", udid], { stdio: ["ignore", "ignore", "inherit"] });
    if (status !== 0) wrong(`Could not delete the simulator ${udid}.`);
    rmSync(join(homedir(), "Library/Logs/CoreSimulator", udid), { recursive: true, force: true });
  };
  // This has the lock, so a marked simulator that is there now is of a run that a restart of the Mac cut off.
  /** @type {{ udid: string, dataPath: string }[]} */
  const all = Object.values(JSON.parse(simctl("list", "devices", "-j")).devices).flat();
  for (const { udid, dataPath } of all) if (existsSync(join(dataPath, MARK))) remove(udid);

  /** @type {Set<string>} */
  const simulators = new Set();
  /** @type {Set<string>} */
  const folders = new Set();
  /** @type {Set<number>} */
  const groups = new Set();
  const create = (/** @type {string} */ runtime, /** @type {string} */ type) => {
    const name = `Marinara Engine check, ${type}`;
    const udid = simctl("create", name, type, runtime);
    simulators.add(udid);
    const data = join(homedir(), "Library/Developer/CoreSimulator/Devices", udid, "data");
    writeFileSync(join(data, MARK), "");
    // A new simulator speaks this Mac's language, and the UI tests look for the system's English labels.
    const settings = join(data, "Library/Preferences/.GlobalPreferences.plist");
    execFileSync("plutil", ["-replace", "AppleLanguages", "-json", '["en-US"]', settings]);
    execFileSync("plutil", ["-replace", "AppleLocale", "-string", "en_US", settings]);
    return name;
  };
  console.log("ready");
  try {
    for await (const line of createInterface({ input: process.stdin })) {
      const [, kind, value = ""] = /^(\w+) (.+)$/.exec(line) ?? [];
      if (kind === "folder") folders.add(value);
      if (kind === "group") groups.add(Number(value));
      if (kind === "gone") groups.delete(Number(value));
      const [runtime = "", ...type] = value.split(" ");
      if (kind === "create") console.log(create(runtime, type.join(" ")));
    }
  } catch (error) {
    wrong(error);
  }
  for (const group of await end([...groups], 10)) wrong(`Could not end the process group ${group}.`);
  for (const udid of simulators) remove(udid);
  for (const path of folders) rmSync(path, { recursive: true, force: true });
}
