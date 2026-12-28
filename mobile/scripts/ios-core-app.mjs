// @ts-check
// Opens the core's page of the iPhone app for a check and runs scripts in it: the real app on a simulator, through its
// test driver (DebugDriver.swift), or on a Mac without Xcode the same Swift package with a small host for the page
// (ios/App/EngineCore/Mac/main.swift), which this compiles. Both answer the same requests (CoreDriver.swift). No npm
// dependencies.
import { execFile, execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { FIRST_START_LAUNCH_ARGUMENTS } from "../../scripts/first-start-terms.mjs";

const BUNDLE = "net.marinaraengine.app";
const mobile = join(dirname(fileURLToPath(import.meta.url)), "..");

/** @param {number} ms */
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {string} command @param {string[]} args @param {NodeJS.ProcessEnv} [env] @returns {Promise<string>} */
export const sh = (command, args, env = process.env) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { encoding: "utf8", timeout: 180_000, maxBuffer: 256e6, env }, (error, stdout) =>
      error ? reject(error) : resolve(stdout.trim()),
    );
  });

/**
 * Starts the installed app with its test driver on `port`, past its very first screen, and ends the one that runs. Now and then simctl starts nothing
 * right after the app was ended while it wrote ("did not return a process handle", "No such process"), and does so the
 * next time. So that answer alone is tried again. Each failed try is printed, with what the simulator's log says about
 * the app: an app that started and ended by itself shows there.
 * @param {string} device @param {number} port
 */
export async function launchApp(device, port) {
  const settings = { ...process.env, SIMCTL_CHILD_MARINARA_DRIVER_PORT: String(port) };
  for (let attempt = 1; ; attempt += 1) {
    try {
      const app = [device, BUNDLE, ...FIRST_START_LAUNCH_ARGUMENTS];
      return await sh("xcrun", ["simctl", "launch", "--terminate-running-process", ...app], settings);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      if (!text.includes("No such process")) throw error;
      console.log(`simctl started no app (try ${attempt} of 4): ${text}`);
      const about = ["--last", "30s", "--style", "compact", "--predicate", `eventMessage CONTAINS "${BUNDLE}"`];
      const log = await sh("xcrun", ["simctl", "spawn", device, "log", "show", ...about]).catch(String);
      for (const line of log.split("\n").slice(-40)) console.log(`  ${line.slice(0, 300)}`);
      if (attempt === 4) throw error;
      await sleep(3_000);
    }
  }
}

/** A port of this Mac's that nothing listens on. @returns {Promise<number>} */
export const freePort = () =>
  new Promise((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = /** @type {import("node:net").AddressInfo} */ (probe.address());
      probe.close(() => resolve(port));
    });
  });

/** @template T @param {string} what @param {() => T | Promise<T>} test @returns {Promise<NonNullable<T>>} */
export async function waitFor(what, test, timeoutMs = 60_000) {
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

/** Compiles the package and its Mac host, and gives the program's path. @param {string} scratch */
function compileForMac(scratch) {
  const core = join(mobile, "ios/App/EngineCore");
  const sources = readdirSync(join(core, "Sources/EngineCore")).map((file) => join(core, "Sources/EngineCore", file));
  // Command Line Tools updated over an older install keep its module.modulemap beside the same module's new file, and
  // then nothing that uses Foundation compiles. An empty file in its place, for this compiler run alone, cures it.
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
  const program = join(scratch, "core-mac");
  const files = [...sources, join(core, "Mac/main.swift"), "-o", program];
  execFileSync("swiftc", [...overlay, "-DDEBUG", "-module-name", "EngineCoreMac", ...files], { stdio: "inherit" });
  return program;
}

/**
 * Installs and starts the app, or its stand-in on this Mac when there is no `device`. `embedder` is the script the
 * core's page loads (embedder.mjs): it may import from ./core/ and ./scripts/, and puts what the check calls on
 * globalThis under `ready`. Neither is for a check that opens the app's own core (ios-interface.mjs).
 * @param {{ device?: string, app?: string, embedder?: string, ready?: string, env?: Record<string, string> }} options
 *   env: more settings for the stand-in
 */
export async function openCoreApp({ device, app, embedder = "", ready = "", env = {} }) {
  const scratch = mkdtempSync(join(tmpdir(), "ios-core-app-"));
  const port = await freePort();
  /** @type {import("node:child_process").ChildProcess | undefined} */
  let stand;
  process.once("exit", () => {
    stand?.kill("SIGKILL");
    rmSync(scratch, { recursive: true, force: true });
    // After a failed check too: the UI tests start with an app that was never opened. When it fails, simctl's own line
    // says so and nothing is thrown over the check's result.
    if (device) {
      spawnSync("xcrun", ["simctl", "uninstall", device, BUNDLE], { stdio: ["ignore", "ignore", "inherit"] });
    }
  });

  /** @param {string} path @param {object} [body] @returns {Promise<any>} */
  const driver = async (path, body) => {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Connection: "close" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(280_000),
    });
    const answer = await response.json();
    if (answer.error) throw new Error(answer.error);
    return answer;
  };
  /**
   * Runs a function body in the core's page and gives its value, through JSON. What it works on goes in `given`, which
   * the driver hands to the page as data and the body finds under that name. No value belongs in the body's text: see
   * run() in ios-device-files.mjs.
   * @param {string} script @param {unknown[]} [given] @returns {Promise<any>}
   */
  const run = async (script, given = []) => {
    const { value } = await driver("/core/js", {
      script: `return JSON.stringify(await (async (given) => { ${script} })(JSON.parse(given)))`,
      given: JSON.stringify(given),
    });
    return typeof value === "string" ? JSON.parse(value) : undefined;
  };

  // Where the page's files are: on a simulator in the app's own temporary folder, which the app can surely read.
  let pages = scratch;
  // Where the app keeps the Engine's files.
  let data = join(scratch, "engine");
  /** What the stand-in printed. @type {string[]} */
  const printed = [];
  const program = device ? "" : compileForMac(scratch);
  const start = async () => {
    if (device) {
      await launchApp(device, port);
    } else {
      stand = spawn(program, {
        env: { ...process.env, ...env, MARINARA_DRIVER_PORT: String(port), MARINARA_FOLDER: data },
        stdio: ["ignore", "pipe", "inherit"],
      });
      stand.stdout?.on("data", (chunk) => printed.push(...String(chunk).trim().split("\n")));
    }
    // Not /core/state, whose first request opens the Engine's files: a start that is timed must do that itself.
    await waitFor("the app's test driver", () => fetch(`http://127.0.0.1:${port}/state`).then(() => true));
  };
  if (device) {
    await sh("xcrun", ["simctl", "uninstall", device, BUNDLE]).catch(() => "");
    await sh("xcrun", ["simctl", "install", device, String(app)]);
    const container = await sh("xcrun", ["simctl", "get_app_container", device, BUNDLE, "data"]);
    pages = join(container, "tmp");
    data = join(container, "Library/Application Support/engine");
  }
  await start();

  /** The log of the app's launches before this one, which each keeps only while it runs. @type {string[]} */
  const before = [];
  /** This launch's, as it was last read. @type {string[]} */
  let seen = [];
  /** @returns {Promise<string[]>} */
  const lines = async () => (seen = device ? (await driver("/state")).lines : printed);
  /** The app's log from its first launch on; of one that has ended, what was last read. @returns {Promise<string[]>} */
  const log = async () => [...before, ...(await lines().catch(() => seen))];

  return {
    driver,
    run,
    /** The folder of the Engine's files, which this script can read. */
    data,
    /** Ends the app, as iOS or a person would, and starts it anew on the same files. */
    async restart() {
      if (device) before.splice(0, before.length, ...(await log()), "The app starts again");
      seen = [];
      const ended = stand && once(stand, "exit");
      stand?.kill("SIGKILL");
      await ended;
      await start();
    },
    /** The app's own log so far: on a simulator, this launch's. */
    lines,
    log,
    /** The process ids of the app and of the core's page. @returns {Promise<{ app: number, page: number }>} */
    processes: () => driver("/core/state"),
    /** Opens the core's page, new, and waits until the embedder is ready. @param {(html: string) => string} [change] the page's HTML */
    async open(change = (html) => html) {
      const folder = mkdtempSync(join(pages, "page-"));
      for (const name of ["core", "scripts"]) cpSync(join(mobile, name), join(folder, name), { recursive: true });
      writeFileSync(join(folder, "index.html"), change(readFileSync(join(mobile, "core/index.html"), "utf8")));
      writeFileSync(join(folder, "embedder.mjs"), embedder);
      await driver("/core/start", { folder });
      await waitFor("the core's page", () =>
        run(`return location.pathname === "/index.html" && ${ready} !== undefined`),
      );
    },
  };
}

/**
 * Makes a simulator stop the pages' processes as a phone does. Its iOS decides about them as a phone's (the log's
 * "Suspending task." and "Resuming task.") but may not touch WebKit's processes ("pid_suspend() failed with error 1:
 * Operation not permitted"), so a page would run on where a phone's stands still. This stops and continues them in its
 * place.
 * @param {string} device
 * @param {number} app the app's process: iOS names it in the line of each process it stops with the app
 */
export async function stopPagesLikeAPhone(device, app) {
  const predicate = 'process == "runningboardd" AND eventMessage ENDSWITH "ing task."';
  const log = spawn(
    "xcrun",
    ["simctl", "spawn", device, "log", "stream", "--style", "compact", "--predicate", predicate],
    {
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  /** When iOS stopped a process (`runs` false) or let it go on, the app's own among them. @type {{ pid: number, runs: boolean, at: number }[]} */
  const changes = [];
  /** @param {number} pid @param {NodeJS.Signals} signal */
  const send = (pid, signal) => {
    try {
      process.kill(pid, signal);
    } catch {
      // It ended.
    }
  };
  /** The processes that this stopped and has not let go on. @type {Set<number>} */
  const held = new Set();
  const goOn = () => held.forEach((pid) => send(pid, "SIGCONT"));
  const ofTheApp = new RegExp(`:${app}[)\\]]`);
  const lines = createInterface({ input: log.stdout }).on("line", (line) => {
    const [, pid, what] = /:(\d+)\] (Suspending|Resuming) task\.$/.exec(line) ?? [];
    if (!pid || !ofTheApp.test(line)) return;
    changes.push({ pid: Number(pid), runs: what === "Resuming", at: Date.parse(line.slice(0, 23).replace(" ", "T")) });
    if (!line.includes("com.apple.WebKit.")) return;
    send(Number(pid), what === "Resuming" ? "SIGCONT" : "SIGSTOP");
    if (what === "Resuming") held.delete(Number(pid));
    else held.add(Number(pid));
  });
  process.once("exit", goOn);
  const end = () => {
    // First, as a line that is here already would stop a page again.
    lines.close();
    log.kill();
    goOn();
  };
  await Promise.race([
    once(log.stdout, "data", { signal: AbortSignal.timeout(60_000) }),
    once(log, "exit").then(([code]) => {
      throw new Error(`The simulator's log ended at once (${code})`);
    }),
  ]).catch((error) => {
    end();
    throw error;
  });
  return {
    /** The first time after `since` that iOS stopped a process, in ms from then, or null. @param {number} pid @param {number} since */
    stoppedAfter: (pid, since) => {
      const stop = changes.find((one) => one.pid === pid && !one.runs && one.at >= since);
      return stop ? stop.at - since : null;
    },
    end,
  };
}

/** A process's memory as iOS counts it (phys_footprint) in MiB, or null when macOS does not let this script look. @param {number} pid */
export async function footprint(pid) {
  for (const [command, ...args] of [["footprint"], ["sudo", "-n", "footprint"]]) {
    const text = await sh(String(command), [...args, "-p", String(pid)]).catch(() => "");
    const [, size, unit] = /Footprint:\s*([\d.]+)\s*(KB|MB|GB)/i.exec(text) ?? [];
    if (size && unit)
      return (
        Math.round(Number(size) * { KB: 1 / 1024, MB: 1, GB: 1024 }[/** @type {"KB"} */ (unit.toUpperCase())] * 10) / 10
      );
  }
  return null;
}
