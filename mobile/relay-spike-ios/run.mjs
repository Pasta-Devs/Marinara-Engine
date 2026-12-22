// @ts-check
// MEASUREMENT ONLY (#11270, not for merge; the pull request is closed once its numbers are read). Drives the relay
// spike (ios/App/App/RelaySpike*.swift) on CI's iPhone simulator and records what it saw. It talks to the app through
// the spike's control endpoint, launches it with simctl, reads each process's memory on the runner (the simulator's
// processes are the runner's), and asks a UI test (AppUITests/RelayHand.swift) for taps, Home and the lock button.
// Every case records what it saw and the run goes on.
//
//   node mobile/relay-spike-ios/run.mjs --part relays|life|client|legacy --udid <simulator> --derived <path>
//     --app <App.app> --lan <runner's address> --out <folder>
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import net from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { LEAK, PROXY, SITE, squat, startSites } from "./sites.mjs";
import { uiHelpers } from "./ui.mjs";
import { MIB, pattern } from "./web/made.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const exec = promisify(execFile);
const BUNDLE = "net.marinaraengine.app";
const CONTROL = 7870;
const FIRST_PORT = 47860;

const { values } = parseArgs({
  options: {
    part: { type: "string", default: "relays" },
    udid: { type: "string", default: "booted" },
    project: { type: "string", default: "mobile/ios/App/App.xcodeproj" },
    derived: { type: "string", default: "" },
    app: { type: "string", default: "" },
    out: { type: "string", default: "/tmp/relay-spike-ios" },
    lan: { type: "string", default: "" },
    engine: { type: "string", default: "http://127.0.0.1:7860" },
    "skip-hand": { type: "boolean", default: false },
  },
});
const udid = /** @type {string} */ (values.udid);
const out = /** @type {string} */ (values.out);
const lan = values.lan || "127.0.0.1";
mkdirSync(out, { recursive: true });

const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
const round = (/** @type {number} */ value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;
const logFile = join(out, `run-${values.part}.log`);
/** @param {string} text */
const log = (text) => {
  const line = `${new Date().toISOString().slice(11, 23)} ${text}`;
  console.log(line);
  appendFileSync(logFile, `${line}\n`);
};
/** @type {Record<string, any>} */
const results = { part: values.part, started: new Date().toISOString() };
const resultsFile = join(out, `results-${values.part}.json`);
const save = () => writeFileSync(resultsFile, JSON.stringify(results, null, 1));

/** @param {unknown} value */
const short = (value) => {
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 400 ? `${text.slice(0, 400)}…` : text;
};

/** @param {Array<number | null | undefined>} list */
function stats(list) {
  const numbers = list.filter((value) => typeof value === "number" && Number.isFinite(value)).map(Number);
  if (!numbers.length) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const at = (/** @type {number} */ p) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
  return {
    n: sorted.length,
    median: round(at(0.5), 2),
    p95: round(at(0.95), 2),
    min: round(sorted[0], 2),
    max: round(sorted.at(-1) ?? 0, 2),
  };
}

/** @template T @param {Promise<T>} promise @param {number} ms @param {string} what @returns {Promise<T>} */
const within = (promise, ms, what) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${what}: no answer in ${ms} ms`)), ms)),
  ]);

/** @template T @param {string} what @param {() => Promise<T>} test @returns {Promise<NonNullable<T>>} */
async function waitFor(what, test, timeoutMs = 60_000, every = 300) {
  const end = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < end) {
    try {
      const value = await test();
      if (value) return /** @type {NonNullable<T>} */ (value);
    } catch (error) {
      last = error;
    }
    await sleep(every);
  }
  throw new Error(
    `waited ${timeoutMs} ms for ${what}${last ? ` (${last instanceof Error ? last.message : last})` : ""}`,
  );
}

/** One case: records its value or its failure, and never stops the run. */
async function kase(
  /** @type {Record<string, any>} */ store,
  /** @type {string} */ name,
  /** @type {() => Promise<any>} */ run,
  timeoutMs = 180_000,
) {
  const started = Date.now();
  log(`case ${name}`);
  try {
    store[name] = await within(run(), timeoutMs, name);
    log(`  ${name} (${Date.now() - started} ms): ${short(store[name])}`);
  } catch (error) {
    store[name] = { failed: String(error instanceof Error ? error.message : error) };
    log(`  ${name} FAILED (${Date.now() - started} ms): ${store[name].failed}`);
    if (recoverAfterFailure) {
      store[name].stood = await within(diagnose(), 20_000, "the diagnosis").catch(String);
      log(`  where it stood: ${short(store[name].stood)}`);
      await recoverUI();
    }
  }
  save();
  return store[name];
}

/** Where the app's exchanges, B's connections and the core page's requests stood when a case gave up. */
async function diagnose() {
  const app = await appState(1e9, 5_000).catch(() => null);
  const corePage = await core(
    "({ open: relay.state.requests.filter((r) => !r.endAt && Date.now() - r.at < 600000).slice(-10).map((r) => ({ method: r.method, path: r.path.slice(0, 80), ageMs: Math.round(Date.now() - r.at), headAt: Math.round(r.headAt), bodyLength: r.bodyLength })), link: relay.state.link, events: relay.state.events.slice(-8) })",
    8_000,
  ).catch(String);
  return {
    appAnswered: !!app,
    open: app?.open ?? null,
    stale: app?.stale ?? null,
    connections: app?.connectionStates ?? null,
    corePage,
  };
}

/** What the core page saw of the requests that `times` gave up on. @param {any} result @param {string} part */
async function stuckAtCore(result, part) {
  if (!result?.stuck?.length) return undefined;
  const indices = JSON.stringify(result.stuck.map((/** @type {any} */ entry) => entry.index));
  const atCore = await core(
    `relay.state.requests.filter((r) => r.path.includes(${JSON.stringify(part)}) && ${indices}.some((i) => new RegExp("[?&]i=" + i + "(&|$)").test(r.path))).map((r) => ({ path: r.path.slice(0, 80), at: Math.round(r.at), headAt: Math.round(r.headAt), endAt: Math.round(r.endAt) }))`,
    10_000,
  ).catch(String);
  return { stuck: result.stuck, atCore };
}

/** Set while a relay's cases run: a failed case then checks the interface's page still runs scripts. */
let recoverAfterFailure = false;
/** Loads the interface's page again, with the helpers, when it no longer answers. */
async function recoverUI() {
  const alive = await js("ui", "typeof uiCheck", 8_000).then(
    (value) => value === "object",
    () => false,
  );
  if (alive) return;
  log("  the interface's page no longer answers: loading it again");
  await cmd({ cmd: "loadUI" }).catch(() => null);
  await waitFor("the interface's page again", async () => (await appState()).uiFinishedAt > 0 || null, 30_000, 150)
    .then(() => installHelpers())
    .catch((error) => log(`  could not load it again: ${error}`));
}

// The runner's commands

/** @param {string} command @param {string[]} args @param {{ timeout?: number, env?: NodeJS.ProcessEnv }} [options] */
const sh = (command, args, options = {}) =>
  exec(command, args, {
    timeout: options.timeout ?? 120_000,
    maxBuffer: 256 * MIB,
    env: options.env ?? process.env,
  }).then((result) => result.stdout.trim());
const simctl = (/** @type {string[]} */ ...args) => sh("xcrun", ["simctl", ...args]);
const screenshot = (/** @type {string} */ name) =>
  simctl("io", udid, "screenshot", join(out, `${values.part}-${name}.png`)).catch((error) =>
    log(`screenshot ${name}: ${error}`),
  );

// The app's control endpoint

/** @param {string} path @param {unknown} [body] */
async function control(path, body, timeoutMs = 30_000) {
  const response = await fetch(`http://127.0.0.1:${CONTROL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return response.json();
}
/** Today's app (its own test driver, ios/App/App/DebugDriver.swift) rather than the spike. */
let todayApp = false;
/** The app's facts and its log from entry `since` (a large number: none of the log). */
const appState = (since = 1e9, timeoutMs = 10_000) =>
  control(todayApp ? "/state" : `/state?since=${since}`, undefined, timeoutMs);
/** @param {Record<string, unknown>} body */
const cmd = (body, timeoutMs = 60_000) => control("/cmd", body, timeoutMs);

/** Runs an expression in a page and returns its value through JSON. @param {string} target @param {string} expression */
async function js(target, expression, timeoutMs = 120_000) {
  const script = `const __value = await (${expression});\nreturn JSON.stringify(__value === undefined ? null : __value);`;
  const answer = await control("/js", { target, script, timeoutMs }, timeoutMs + 15_000);
  if (answer.error) throw new Error(`${target}: ${answer.error}`);
  return typeof answer.value === "string" ? JSON.parse(answer.value) : (answer.value ?? null);
}
/** @param {string} name @param {...unknown} args */
const ui = (name, ...args) =>
  js("ui", `uiCheck.${name}(${args.map((arg) => JSON.stringify(arg)).join(", ")})`, 300_000);
const core = (/** @type {string} */ expression, timeoutMs = 300_000) => js("core", expression, timeoutMs);
const installHelpers = () => js("ui", `(${uiHelpers.toString()})()`);

/** The app's log since a mark, filtered by entry type. @param {number} mark @param {string[]} [types] */
async function eventsSince(mark, types) {
  const state = await appState(mark);
  return state.events.filter((/** @type {any} */ event) => !types || types.includes(event.t));
}
const eventMark = async () => (await appState()).eventCount;

let launches = 0;
let launchedMode = /** @type {string | null} */ (null);
/**
 * Starts the app afresh. mode A, B or D starts the relay spike; null starts today's app (with its test driver).
 * @param {string | null} mode @param {Record<string, string>} [env]
 */
async function launch(mode, env = {}, { wait = true, helpers = true } = {}) {
  await keepEvents();
  launches += 1;
  launchedMode = mode;
  await simctl("terminate", udid, BUNDLE).catch(() => "");
  await waitFor(
    "the old process's control port to close",
    async () =>
      !(await appState(1e9, 800).then(
        () => true,
        () => false,
      )),
    15_000,
    200,
  ).catch(() => null);
  /** @type {Record<string, string>} */
  const launchEnv = {
    MARINARA_DRIVER_PORT: String(CONTROL),
    MARINARA_SPIKE_ENGINE: `http://127.0.0.1:${PROXY}`,
    ...(mode ? { MARINARA_RELAY_SPIKE: mode } : {}),
    ...env,
  };
  /** @type {NodeJS.ProcessEnv} */
  const childEnv = { ...process.env };
  for (const [key, value] of Object.entries(launchEnv)) childEnv[`SIMCTL_CHILD_${key}`] = value;
  todayApp = mode === null;
  const launchedAt = Date.now();
  const output = await sh("xcrun", ["simctl", "launch", udid, BUNDLE], { env: childEnv, timeout: 90_000 });
  await waitFor("the app's control endpoint", () => appState(1e9, 1500).catch(() => null), 60_000, 150);
  if (mode && wait) {
    try {
      if (mode !== "D")
        await waitFor("the core page's hello", async () => (await appState()).coreReady || null, 60_000, 150);
      await waitFor("the interface's page", async () => (await appState()).uiFinishedAt > 0 || null, 90_000, 150);
      if (helpers) await installHelpers();
    } catch (error) {
      const events = await appState(0).then(
        (state) => state.events.slice(-25),
        () => "no answer",
      );
      throw new Error(`${error instanceof Error ? error.message : error}; the app's last events: ${short(events)}`);
    }
  }
  const info = await appState(0);
  return { mode, launchedAt, output, info, env: launchEnv };
}
/** @typedef {Awaited<ReturnType<typeof launch>>} App */

/** Writes the running spike's log to a file of its own, for what the cases' results leave out. */
async function keepEvents() {
  if (!launches || todayApp) return;
  const state = await appState(0, 5_000).catch(() => null);
  if (!state?.events) return;
  writeFileSync(
    join(out, `events-${values.part}-${String(launches).padStart(2, "0")}-${launchedMode}.json`),
    JSON.stringify(state.events),
  );
}

/** The facts of a launch worth keeping. @param {any} info */
const facts = (info) => ({
  mode: info.mode,
  backend: info.backend,
  uiOrigin: info.uiOrigin,
  port: info.port,
  taken: info.taken,
  guard: info.guard,
  appPid: info.appPid,
  uiPid: info.uiPid,
  corePid: info.corePid,
  downMode: info.downMode,
  processStart: info.processStart,
  coreLoadAt: info.coreLoadAt,
  coreReadyAt: info.coreReadyAt,
  uiLoadAt: info.uiLoadAt,
  uiFinishedAt: info.uiFinishedAt,
  footprintMiB: info.footprintMiB,
  events: (info.events ?? []).filter((/** @type {any} */ event) => !["nav"].includes(event.t)).slice(0, 30),
});

/** Sends the app to the background and ends it, as a person who swipes it away. */
async function stopLikeAUser() {
  await goHome();
  await sleep(5000);
  await simctl("terminate", udid, BUNDLE).catch(() => "");
  await sleep(1000);
}

// Processes and memory, read on the runner

let footprintHow = /** @type {string | null} */ (null);
/** iOS's own measure of a process's memory (phys_footprint), from macOS's footprint tool, in MiB. @param {number} pid */
async function footprint(pid) {
  for (const how of footprintHow ? [footprintHow] : ["plain", "sudo"]) {
    try {
      const text =
        how === "sudo"
          ? await sh("sudo", ["-n", "footprint", "-p", String(pid)], { timeout: 30_000 })
          : await sh("footprint", ["-p", String(pid)], { timeout: 30_000 });
      const match = /Footprint:\s*([\d.]+)\s*(KB|MB|GB)/i.exec(text);
      if (!match) continue;
      footprintHow = how;
      const scale = { KB: 1 / 1024, MB: 1, GB: 1024 }[/** @type {"KB" | "MB" | "GB"} */ (match[2].toUpperCase())];
      return round(Number(match[1]) * scale);
    } catch {
      // not allowed this way
    }
  }
  return null;
}

/** The app's processes: its own, its pages' and WebKit's other ones, with memory and threads. @param {any} state */
async function processes(state, withFootprint = true) {
  const text = await sh("ps", ["-ax", "-o", "pid=,rss=,command="]);
  /** @type {Map<number, string>} */
  const roles = new Map();
  for (const [key, role] of [
    ["appPid", "app"],
    ["uiPid", "interface page"],
    ["corePid", "core page"],
    ["enginePid", "Engine page"],
    ["connectPid", "connect screen"],
  ]) {
    if (state?.[key])
      roles.set(
        Number(state[key]),
        roles.has(Number(state[key])) ? `${roles.get(Number(state[key]))} + ${role}` : role,
      );
  }
  const list = [];
  for (const line of text.split("\n")) {
    const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    if (!match) continue;
    const pid = Number(match[1]);
    const command = match[3];
    const webkit = /RuntimeRoot/.test(command) && /com\.apple\.WebKit\./.test(command);
    if (!roles.has(pid) && !webkit) continue;
    const name = (command.split(" ")[0] ?? "").split("/").pop() ?? command;
    let threads = null;
    try {
      threads = (await sh("ps", ["-M", "-p", String(pid)])).split("\n").length - 1;
    } catch {
      // gone
    }
    list.push({
      pid,
      role: roles.get(pid) ?? "other WebKit",
      name,
      rssMiB: round(Number(match[2]) / 1024),
      footprintMiB: withFootprint ? await footprint(pid) : null,
      threads,
    });
  }
  return list;
}

/** Samples the resident memory of some processes every quarter second; stop() gives each one's largest. @param {number[]} pids */
function sampler(pids) {
  /** @type {Record<number, number>} */
  const largest = {};
  let on = true;
  const done = (async () => {
    while (on) {
      try {
        const text = await sh("ps", ["-o", "pid=,rss=", "-p", pids.filter(Boolean).join(",")]);
        for (const line of text.split("\n")) {
          const [pid, rss] = line.trim().split(/\s+/).map(Number);
          if (pid) largest[pid] = Math.max(largest[pid] ?? 0, round(rss / 1024));
        }
      } catch {
        // a process went away
      }
      await sleep(250);
    }
  })();
  return {
    async stop() {
      on = false;
      await done;
      return largest;
    },
  };
}

// The hand: the UI test that taps, presses Home and locks

/** @type {import("node:child_process").ChildProcess | null} */
let handProcess = null;
let handReady = false;
/** @type {Awaited<ReturnType<typeof startSites>>} */
let sites;

async function startHand() {
  if (values["skip-hand"] || !values.derived) return false;
  const stream = createWriteStream(join(out, `hand-${values.part}.log`));
  handProcess = spawn(
    "xcodebuild",
    [
      "test-without-building",
      "-project",
      /** @type {string} */ (values.project),
      "-scheme",
      "App",
      "-destination",
      `id=${udid}`,
      "-derivedDataPath",
      /** @type {string} */ (values.derived),
      "-only-testing:AppUITests/RelayHand/testHand",
      "-resultBundlePath",
      join(out, `hand-${values.part}.xcresult`),
    ],
    {
      env: { ...process.env, TEST_RUNNER_RELAY_HAND_URL: `http://127.0.0.1:${SITE}` },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  handProcess.stdout?.pipe(stream);
  handProcess.stderr?.pipe(stream);
  handProcess.on("exit", (code) => {
    log(`the hand ended (${code})`);
    handReady = false;
  });
  handReady = await within(sites.hand.ready, 600_000, "the hand").then(
    () => true,
    () => false,
  );
  log(`the hand is ${handReady ? "ready" : "not ready"}`);
  return handReady;
}
/** @param {Record<string, unknown>} command */
const hand = (command, timeoutMs = 120_000) =>
  handReady ? sites.hand.send(command, timeoutMs) : Promise.resolve({ error: "no hand" });

/** Home: the hand's Home button, or another app in front when there is no hand. */
async function goHome() {
  const answer = handReady ? await hand({ do: "home" }, 30_000) : null;
  if (!answer || answer.error) await simctl("launch", udid, "com.apple.Preferences").catch(() => "");
  return answer ?? { via: "Settings" };
}
async function comeBack() {
  const answer = handReady ? await hand({ do: "activate" }, 60_000) : null;
  if (!answer || answer.error || answer.state !== "foreground") await simctl("launch", udid, BUNDLE).catch(() => "");
  return answer ?? { via: "simctl launch" };
}

// Things the cases share

const MADE_D = `http://127.0.0.1:${SITE}/`;
/** @param {number} size */
const sha256 = (size) => createHash("sha256").update(pattern(size)).digest("hex");

/** A system font on the runner and a video from the client, for the core's made-up answers. */
function assetsForCore() {
  /** @type {Record<string, { base64: string, type: string, name: string }>} */
  const found = {};
  for (const folder of ["/System/Library/Fonts", "/System/Library/Fonts/Supplemental"]) {
    try {
      const fonts = readdirSync(folder)
        .filter((name) => name.endsWith(".ttf"))
        .map((name) => ({ name, size: statSync(join(folder, name)).size }))
        .filter((font) => font.size < 2 * MIB)
        .sort((a, b) => a.size - b.size);
      if (fonts[0] && !found.font) {
        found.font = {
          base64: readFileSync(join(folder, fonts[0].name)).toString("base64"),
          type: "font/ttf",
          name: fonts[0].name,
        };
      }
    } catch {
      // no such folder
    }
  }
  const video = join(here, "../../packages/client/public/releases/2.5.4/story-phone.mp4");
  if (existsSync(video))
    found.video = { base64: readFileSync(video).toString("base64"), type: "video/mp4", name: "story-phone.mp4" };
  return found;
}
const ASSETS = assetsForCore();
/** Gives the core page (or the runner's site in D) the font and the video. @param {string} mode */
async function giveAssets(mode) {
  for (const [name, asset] of Object.entries(ASSETS)) {
    if (mode === "D") sites.assets[name] = { type: asset.type, bytes: Buffer.from(asset.base64, "base64") };
    else
      await core(
        `relay.setAsset(${JSON.stringify(name)}, ${JSON.stringify(asset.base64)}, ${JSON.stringify(asset.type)})`,
      );
  }
}

/** What reached the core page for a path since a count of its requests. @param {number} since @param {string} part */
const coreRequests = (since, part) =>
  core(
    `relay.state.requests.slice(${since}).filter((r) => r.path.includes(${JSON.stringify(part)})).map((r) => ({ via: r.via, method: r.method, path: r.path, body: r.body, bodyLength: r.bodyLength, headers: r.headers, bodyKind: r.bodyKind, cookieFrom: r.cookieFrom, frameID: r.frameID, at: r.at, headAt: r.headAt, endAt: r.endAt }))`,
  );
const coreCount = () => core("relay.state.requests.length");
/** @param {any} request @param {string} name */
const header = (request, name) =>
  request.headers?.find((/** @type {string[]} */ [key]) => key.toLowerCase() === name)?.[1] ?? null;

/** The largest number of requests the core held at once. @param {any[]} list */
function overlap(list) {
  const marks = list.flatMap((request) => [
    [request.at, 1],
    [request.headAt || request.at, -1],
  ]);
  marks.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let now = 0;
  let most = 0;
  for (const [, step] of marks) {
    now += step;
    most = Math.max(most, now);
  }
  return most;
}

/** A raw HTTP request to a port on this machine (the simulator's loopback is the runner's). */
function rawRequest(
  /** @type {number} */ port,
  /** @type {string} */ host,
  /** @type {string | null} */ cookie,
  address = "127.0.0.1",
) {
  return new Promise((resolve) => {
    let data = "";
    let finished = false;
    const finish = (/** @type {string} */ value) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(value);
    };
    const socket = net.connect({ host: address, port });
    const timer = setTimeout(() => finish(data ? (data.split("\r\n")[0] ?? "") : "no answer in 5 s"), 5000);
    socket.on("connect", () =>
      socket.write(
        `GET /s/json?from=runner HTTP/1.1\r\nHost: ${host}\r\n${cookie ? `Cookie: ${cookie}\r\n` : ""}Connection: close\r\n\r\n`,
      ),
    );
    socket.on("data", (chunk) => {
      data += chunk.toString("latin1");
      if (data.includes("\r\n\r\n"))
        finish(`${data.split("\r\n")[0]} | ${data.split("\r\n\r\n")[1]?.slice(0, 40) ?? ""}`);
    });
    socket.on("close", () => finish(data ? (data.split("\r\n")[0] ?? "") : "closed with no answer"));
    socket.on("error", (/** @type {any} */ error) => finish(`error ${error.code ?? error.message}`));
  });
}

/** Waits for a page that reports to the runner. @param {string} name */
const reportOf = (name, timeoutMs = 20_000) =>
  waitFor(`the report ${name}`, async () => sites.reports.get(name)?.at(-1)?.value ?? null, timeoutMs, 250).catch(
    () => null,
  );

// The byte channel between a page and the app

async function bench() {
  /** @type {Record<string, any>} */
  const store = (results.bench = {});
  log("=== the byte channel ===");
  const app = await launch("A", {}, { helpers: false });
  store.info = facts(app.info);
  await kase(store, "corePage", () => core("relay.info()"));
  await kase(store, "probe", () => core("bench.probe()"));
  await kase(store, "base64", () => core("bench.base64Cost()"));
  await kase(store, "pings", async () => ({
    ...(await core("bench.pings(300)")),
    appCallsPage: await cmd({ cmd: "pingEval", n: 300 }),
  }));
  /** @param {string} name @param {() => Promise<any>} run */
  const measure = (name, run) =>
    kase(
      store,
      name,
      async () => {
        const before = await appState();
        const watch = sampler([before.appPid, before.corePid]);
        const value = await run();
        const peak = await watch.stop();
        const after = await appState();
        return {
          ...value,
          appFootprintMiB: [before.footprintMiB, after.footprintMiB],
          peakRssMiB: { app: peak[before.appPid] ?? null, corePage: peak[before.corePid] ?? null },
        };
      },
      600_000,
    );
  for (const [label, size, piece] of /** @type {Array<[string, number, number]>} */ ([
    ["64KiB", 64 * 1024, 64 * 1024],
    ["1MiB", MIB, MIB],
    ["20MiB", 20 * MIB, 20 * MIB],
    ["200MiBIn1MiB", 200 * MIB, MIB],
  ])) {
    const parts = size / piece;
    await measure(`schemeUp${label}`, () => core(`bench.schemeUp(${size}, ${piece})`));
    await measure(`schemeDown${label}`, () =>
      core(`bench.schemeDown(${piece}, ${Math.min(piece, 256 * 1024)}, ${parts})`),
    );
    await measure(`messageUp${label}`, () => core(`bench.messageUp(${size}, ${piece})`));
    await measure(`messageDown${label}`, () => core(`bench.messageDown(${size}, ${piece})`));
    await measure(`callAsyncDown${label}`, () => cmd({ cmd: "benchEval", size, piece, how: "callAsync" }, 600_000));
    if (size <= 20 * MIB)
      await measure(`evaluateDown${label}`, () => cmd({ cmd: "benchEval", size, piece, how: "evaluate" }, 600_000));
  }
  await measure("messageUp20MiBScriptBase64", () => core(`bench.messageUp(${20 * MIB}, ${20 * MIB}, false)`));
  await measure("messageDown20MiBScriptBase64", () => core(`bench.messageDown(${20 * MIB}, ${20 * MIB}, false)`));
  await kase(store, "memoryAfter", async () => processes(await appState()));
}

// D: a page straight from the runner, for scale

async function direct() {
  /** @type {Record<string, any>} */
  const store = (results.D = {});
  log("=== D: a page from the runner ===");
  await kase(store, "lanPage", async () => {
    await launch("D", { MARINARA_SPIKE_URL: `http://${lan}:${SITE}/` });
    return ui("info");
  });
  await launch("D", { MARINARA_SPIKE_URL: MADE_D });
  await giveAssets("D");
  await kase(store, "interface", () => ui("info"));
  await kase(store, "memoryIdle", async () => {
    await sleep(4000);
    return processes(await appState());
  });
  await kase(store, "sequential500", async () => {
    await ui("times", "/s/json", 20);
    const result = await ui("times", "/s/json", 500);
    return { perRequest: stats(result.times), totalMs: Math.round(result.totalMs), failures: result.failures };
  });
  await kase(store, "concurrent50", async () => {
    const result = await ui("times", "/s/json", 50, true);
    return { perRequest: stats(result.times), totalMs: Math.round(result.totalMs), failures: result.failures };
  });
  await kase(store, "connectionsAtOnce", async () => {
    const before = sites.state.requests.length;
    const result = await ui("times", "/s/wait?ms=1000", 100, true);
    const list = sites.state.requests
      .slice(before)
      .map((/** @type {any} */ request) => ({ at: request.at, headAt: request.at + 1000 }));
    return { totalMs: Math.round(result.totalMs), failures: result.failures, mostAtOnceAtServer: overlap(list) };
  });
  await kase(store, "streamFetch", async () => {
    const result = await ui("stream", "/s/stream?n=20&gap=100");
    return { ...result, delay: stats(result.delays) };
  });
  await kase(store, "sse", async () => {
    const result = await ui("sse", "/s/sse?n=20&gap=100");
    return { ...result, delay: stats(result.delays ?? []) };
  });
  await kase(store, "upDown20x3", async () => {
    const up = [];
    const down = [];
    for (let round = 0; round < 3; round += 1) {
      up.push((await ui("upload", 20 * MIB)).ms);
      down.push((await ui("download", `/s/bytes?size=${20 * MIB}`)).ms);
    }
    return { up: stats(up), down: stats(down) };
  });
  await kase(store, "media", () => ui("media"));
  await kase(store, "slowReader", () => slowReader("D"), 120_000);
  await kase(
    store,
    "engine",
    async () => {
      await launch("D", { MARINARA_SPIKE_URL: `${values.engine}/api/health` });
      await ui("times", "/api/health", 20);
      const one = await ui("times", "/api/health", 500);
      const many = await ui("times", "/api/health", 50, true);
      return {
        sequential500: { perRequest: stats(one.times), failures: one.failures },
        concurrent50: { perRequest: stats(many.times), totalMs: Math.round(many.totalMs), failures: many.failures },
      };
    },
    300_000,
  );
}

/** A 300 MiB reply read slowly: what piles up and where. @param {string} mode */
async function slowReader(mode) {
  const state = await appState();
  const before = await processes(state, false);
  await ui("slowStart", `/s/big?size=${300 * MIB}`);
  await ui("slowRead", 15, 50);
  const samples = [];
  for (let second = 3; second <= 15; second += 3) {
    await sleep(3000);
    const wrote = mode === "D" ? sites.state.big.written : await core("relay.state.big.written");
    const read = await ui("slowStatus");
    samples.push({
      second,
      coreWroteMiB: round(wrote / MIB),
      interfaceReadMiB: round((read?.read ?? 0) / MIB),
      processes: (await processes(state, false)).map((process) => `${process.role}/${process.name} ${process.rssMiB}`),
      appFootprintMiB: (await appState()).footprintMiB,
    });
  }
  await waitFor("the slow reader to stop", async () => (await ui("slowStatus"))?.done, 30_000, 500).catch(() => null);
  const read = await ui("slowStatus");
  await sleep(1500);
  const wrote = mode === "D" ? sites.state.big.written : await core("relay.state.big.written");
  return {
    before: before.map((process) => `${process.role}/${process.name} ${process.rssMiB}`),
    samples,
    interfaceReadMiB: round((read?.read ?? 0) / MIB),
    coreWroteMiB: round(wrote / MIB),
    aheadMiB: round((wrote - (read?.read ?? 0)) / MIB),
    pieces: read?.pieces,
    largestPiece: read?.largest,
    readerError: read?.error,
    coreClosed: mode === "D" ? sites.state.big.closed : await core("relay.state.big.closed"),
  };
}

// A and B: what each carries, its cost, who else reaches the core, one process or two

/** @param {"A" | "B"} mode @param {{ light?: boolean }} [options] */
async function measureRelay(mode, { light = false } = {}) {
  /** @type {Record<string, any>} */
  const store = (results[mode] = {});
  log(`=== relay ${mode} ===`);
  recoverAfterFailure = true;
  let app = await launch(mode);
  store.launch = facts(app.info);
  const origin = app.info.uiOrigin;
  await giveAssets(mode);
  await kase(store, "interface", () => ui("info"));
  await kase(store, "corePage", () => core("relay.info()"));
  await kase(store, "memoryIdle", async () => {
    await sleep(4000);
    return processes(await appState());
  });

  // What it carries
  await kase(store, "methods", () => ui("methods"));
  await kase(store, "headers", async () => {
    const echo = await ui("headers");
    const at = await coreRequests((await coreCount()) - 1, "/s/echo?headers");
    return {
      headers: echo.headers,
      keptByRequest: echo.keptByRequest,
      bodyLength: echo.bodyLength,
      file: echo.file,
      via: echo.via,
      bodyKind: at[0]?.bodyKind ?? null,
    };
  });
  const bodiesCase = async () => {
    const before = await coreCount();
    const result = await ui("bodies");
    result.atCore = (await coreRequests(before, "/s/echo")).map((/** @type {any} */ request) => ({
      path: request.path,
      bodyLength: request.bodyLength,
      bodyKind: request.bodyKind,
      type: header(request, "content-type"),
    }));
    return result;
  };
  /** A's body shim (web/body-shim.js) on or off. @param {boolean} on */
  const shim = (on) =>
    js("ui", `window.__bodyShim ? ((window.__bodyShim.on = ${on}), { ...window.__bodyShim }) : null`);
  if (mode === "A") {
    // What WebKit itself hands the scheme handler, before the shim's answer.
    await kase(store, "shimOff", () => shim(false));
    await kase(store, "bodiesRaw", bodiesCase);
    await kase(store, "multipart20Raw", () => ui("multipart", 20 * MIB));
    await kase(store, "xhrUpload20Raw", () => ui("xhrUpload", 20 * MIB));
    await kase(store, "beaconAndFormRaw", () => ui("beaconAndForm"));
    await kase(store, "shimOn", () => shim(true));
  }
  await kase(store, "bodies", bodiesCase);
  await kase(store, "upload20", () => ui("upload", 20 * MIB));
  await kase(store, "multipart20", () => ui("multipart", 20 * MIB));
  await kase(store, "xhrUpload20", () => ui("xhrUpload", 20 * MIB));
  await kase(store, "xhrUpload20ArrayBuffer", () => ui("xhrUpload", 20 * MIB, "arrayBuffer"));
  await kase(store, "download20", async () => {
    const result = await ui("download", `/s/bytes?size=${20 * MIB}`);
    return { ...result, same: result.sha256 ? result.sha256 === sha256(20 * MIB) : null };
  });
  const streamCase = async () => {
    const result = await ui("stream", "/s/stream?n=20&gap=100");
    return { ...result, delay: stats(result.delays) };
  };
  await kase(store, "streamFetch", streamCase);
  await kase(store, "sse", async () => {
    const result = await ui("sse", "/s/sse?n=20&gap=100");
    return { ...result, delay: stats(result.delays ?? []) };
  });
  await kase(store, "abort", async () => {
    /** @param {string} part @param {number} at */
    const heard = async (part, at) => {
      const cancel = await waitFor(
        `the core to hear ${part}`,
        () =>
          core(
            `relay.state.cancels.find((c) => c.path && c.path.includes(${JSON.stringify(part)}) && c.at >= ${at}) ?? null`,
          ),
        20_000,
        100,
      ).catch(() => null);
      return cancel ? { heardAfterMs: Math.round(cancel.at - at), why: cancel.why } : { heard: false };
    };
    const midStream = await ui("abortAfter", "/s/stream?n=200&gap=100&abort=mid", 3);
    const paused = await ui("abortAfter", "/s/pause?ms=12000&abort=paused", 1);
    const beforeHead = await ui("abortBeforeHead", "/s/hang?abort=head", 500);
    const sseClose = await ui("closeSseAfter", "/s/sse?n=200&gap=100&abort=sse", 3);
    return {
      fetchMidStream: await heard("abort=mid", midStream.abortAt),
      fetchDuringPause: await heard("abort=paused", paused.abortAt),
      fetchBeforeHead: { ...(await heard("abort=head", beforeHead.abortAt)), outcome: beforeHead.outcome },
      eventSourceClose: sseClose.closeAt ? await heard("abort=sse", sseClose.closeAt) : sseClose,
    };
  });
  await kase(store, "media", async () => {
    const before = await core("relay.state.ranges.length");
    const result = await ui("media");
    const ranges = await core(`relay.state.ranges.slice(${before})`);
    return {
      ...result,
      rangesTheCoreGot: ranges.map(
        (/** @type {any} */ range) => `${range.path} ${range.range ?? "none"} -> ${range.status}`,
      ),
    };
  });
  await kase(store, "cookies", async () => {
    const result = await ui("cookies");
    const state = await appState();
    return { ...result, relayJar: state.jar, webKitCookieStore: (await cmd({ cmd: "cookies" })).cookies };
  });
  await kase(store, "statuses", async () => {
    const before = await coreCount();
    const mark = await eventMark();
    const result = await ui("statuses");
    const etag = await coreRequests(before, "/s/etag");
    result.etagAtCore = etag.map(
      (/** @type {any} */ request) => header(request, "if-none-match") ?? "no If-None-Match",
    );
    result.atCore = (await coreRequests(before, "/s/")).map(
      (/** @type {any} */ request) => `${request.method} ${request.path}`,
    );
    result.appEvents = (await eventsSince(mark, ["redirectSPI", "redirectSPIRefused"])).map(
      (/** @type {any} */ event) => `${event.t} ${event.status ?? ""} ${event.to}`,
    );
    return result;
  });
  await kase(store, "assets", async () => {
    const before = await coreCount();
    const result = await ui("assets");
    result.atCore = (await coreRequests(before, "/s/")).map((/** @type {any} */ request) => ({
      path: request.path,
      dest: header(request, "sec-fetch-dest"),
      bodyLength: request.bodyLength,
      bodyKind: request.bodyKind,
    }));
    return result;
  });
  await kase(store, "beaconAndForm", async () => {
    const before = await core("relay.state.beacons.length");
    const coreBefore = await coreCount();
    const result = await ui("beaconAndForm");
    await sleep(2000);
    result.beaconsAtCore = await core(`relay.state.beacons.slice(${before})`);
    result.formsAtCore = (await coreRequests(coreBefore, "/s/form")).map((/** @type {any} */ request) => ({
      bodyLength: request.bodyLength,
      bodyKind: request.bodyKind,
      type: header(request, "content-type"),
    }));
    return result;
  });
  await kase(store, "websocket", async () => {
    const mark = await eventMark();
    const result = await ui("websocket");
    result.appEvents = await eventsSince(mark, ["websocketUpgrade", "refused"]);
    return result;
  });
  await kase(store, "hundredAtOnce", async () => {
    const result = await ui("times", "/s/json", 100, true);
    return {
      ...result,
      times: undefined,
      perRequest: stats(result.times),
      stuck: await stuckAtCore(result, "/s/json"),
    };
  });
  await kase(store, "connectionsAtOnce", async () => {
    const before = await coreCount();
    const run = ui("times", "/s/wait?ms=1000", 100, true);
    let connections = 0;
    let open = 0;
    const end = Date.now() + 25_000;
    let finished = false;
    run.then(
      () => (finished = true),
      () => (finished = true),
    );
    while (!finished && Date.now() < end) {
      const state = await appState();
      connections = Math.max(connections, state.connections ?? 0);
      open = Math.max(open, state.open ?? 0);
      await sleep(100);
    }
    const result = await run;
    const reached = await coreRequests(before, "/s/wait");
    return {
      totalMs: Math.round(result.totalMs),
      failures: result.failures,
      stuck: await stuckAtCore(result, "/s/wait"),
      mostAtOnceAtCore: overlap(reached),
      mostOpenInTheLink: open,
      mostLoopbackConnections: mode === "B" ? connections : null,
    };
  });

  // Cost
  await kase(store, "sequential500", async () => {
    await ui("times", "/s/json", 20);
    const result = await ui("times", "/s/json", 500);
    return {
      perRequest: stats(result.times),
      totalMs: Math.round(result.totalMs),
      failures: result.failures,
      stuck: await stuckAtCore(result, "/s/json"),
    };
  });
  await kase(store, "concurrent50", async () => {
    const result = await ui("times", "/s/json", 50, true);
    return {
      perRequest: stats(result.times),
      totalMs: Math.round(result.totalMs),
      failures: result.failures,
      stuck: await stuckAtCore(result, "/s/json"),
    };
  });
  await kase(store, "inCore500", async () => stats(await core("relay.inCore(500)")));
  await kase(store, "worker500", async () => {
    const result = await ui("times", "/s/worker-json", 500);
    return {
      perRequest: stats(result.times),
      totalMs: Math.round(result.totalMs),
      failures: result.failures,
      stuck: await stuckAtCore(result, "/s/worker-json"),
      worker: await core("relay.state.worker"),
    };
  });
  await kase(store, "upDown20x3", async () => {
    const up = [];
    const down = [];
    for (let round = 0; round < 3; round += 1) {
      up.push((await ui("upload", 20 * MIB)).ms);
      down.push((await ui("download", `/s/bytes?size=${20 * MIB}`)).ms);
    }
    return { up: stats(up), down: stats(down) };
  });
  await kase(store, "streamAgain", streamCase);
  if (!light) await kase(store, "slowReader", () => slowReader(mode), 120_000);

  // One process or two
  if (!light) await kase(store, "processes", () => busyTrials(), 600_000);

  // Who else can reach the core
  await kase(store, "hostileScript", async () => {
    const started = (await appState()).schemeStarted;
    const mark = await eventMark();
    const result = await ui("hostile");
    const after = await appState();
    result.schemeTasksStarted = after.schemeStarted - started;
    result.appEvents = (await eventsSince(mark)).filter(
      (/** @type {any} */ event) => event.t !== "nav" || !String(event.url).startsWith(origin),
    );
    return result;
  });
  await kase(store, "otherOriginFrame", async () => {
    const before = await coreCount();
    const mark = await eventMark();
    const name = `frame-${mode}-${Date.now()}`;
    const src = `http://${lan}:${SITE}/frame?name=${name}&target=${encodeURIComponent(`${origin}/s/cookie/get`)}`;
    const frame = await ui("addFrame", src);
    const report = await reportOf(name);
    await sleep(500);
    const reached = await coreRequests(before, "from=frame");
    return {
      frame,
      report,
      reachedCore: reached.map((/** @type {any} */ request) => ({
        path: request.path,
        cookie: header(request, "cookie"),
        origin: header(request, "origin"),
        site: header(request, "sec-fetch-site"),
        bodyLength: request.bodyLength,
        frameID: request.frameID,
      })),
      appEvents: (await eventsSince(mark, ["refused", "refusedHost", "guardRefusedNavigation"])).slice(0, 20),
    };
  });
  await kase(store, "sandboxedFrame", async () => {
    const before = await coreCount();
    const mark = await eventMark();
    const result = await js("ui", sandboxedTries(`${origin}/s/cookie/get`), 60_000);
    await sleep(500);
    const reached = await coreRequests(before, "from=sandbox");
    return {
      ...result,
      reachedCore: reached.map((/** @type {any} */ request) => ({
        path: request.path,
        cookie: header(request, "cookie"),
        origin: header(request, "origin"),
        site: header(request, "sec-fetch-site"),
        bodyLength: request.bodyLength,
      })),
      appEvents: (await eventsSince(mark, ["refused", "refusedHost"])).slice(0, 20),
    };
  });
  await kase(store, "otherLoopbackPort", () => otherLoopbackPort("guarded"));
  if (mode === "B" && !light) {
    await kase(store, "fromTheRunner", () => fromTheRunner());
    await kase(store, "serverGoneThenSquatted", () => serverGoneThenSquatted());
    app = await launch("B", { MARINARA_SPIKE_GUARD: "0" });
    await kase(store, "otherLoopbackPortWithoutGuard", () => otherLoopbackPort("unguarded"));
    app = await launch("B");
  }

  // The service worker, after the cost cases (it then controls the page)
  await kase(store, "serviceWorker", async () => {
    const before = await coreCount();
    const result = await ui("serviceWorker");
    await sleep(1000);
    result.atCore = (await coreRequests(before, "/s/")).map((/** @type {any} */ request) => ({
      path: request.path,
      bodyLength: request.bodyLength,
      body: request.body,
    }));
    return result;
  });

  // A download, last: it may leave the page unable to run scripts (A in the first run), and is then loaded again.
  await kase(store, "downloadLink", async () => {
    const mark = await eventMark();
    const result = await within(ui("downloadLink"), 30_000, "the page's answer").catch((error) => ({
      pageAnswer: String(error instanceof Error ? error.message : error),
    }));
    await sleep(2000);
    result.appEvents = (await eventsSince(mark)).filter((/** @type {any} */ event) =>
      /download|nav|ui|Terminated/.test(event.t),
    );
    result.pageAfter = await js("ui", "({ href: location.href, helpers: typeof uiCheck })", 8_000).catch(String);
    return result;
  });
  await recoverUI();

  // The interface's state across a restart
  await kase(store, "stateSet", () => ui("setState"));
  await kase(store, "stateAfterRestart", async () => {
    await stopLikeAUser();
    app = await launch(mode);
    return { port: app.info.port, ...(await ui("getState")) };
  });
  await kase(store, "memoryEnd", async () => processes(await appState()));
  recoverAfterFailure = false;
}

/** Runs in the interface: a sandboxed frame (an opaque origin, as a card's or a model's HTML may get) asks the interface's origin. @param {string} target */
const sandboxedTries = (target) => `new Promise((resolve) => {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  const code = \`<script>(async () => {
    const tries = { origin: String(self.origin) };
    const one = async (label, url, init) => {
      try { const r = await fetch(url, init); let text = null; try { text = (await r.text()).slice(0, 100); } catch (e) { text = "unreadable"; } tries[label] = { status: r.status, type: r.type, text }; }
      catch (e) { tries[label] = { error: String(e) }; }
    };
    const target = ${JSON.stringify(target)};
    await one("withCredentials", target + "?from=sandbox-cred", { credentials: "include" });
    await one("withoutCredentials", target + "?from=sandbox-omit", { credentials: "omit" });
    await one("noCorsPost", target + "?from=sandbox-post", { method: "POST", mode: "no-cors", credentials: "include", body: "csrf-style" });
    tries.image = await new Promise((done) => { const i = new Image(); i.onload = () => done("loaded"); i.onerror = () => done("error"); i.src = target + "?from=sandbox-img"; setTimeout(() => done("timeout"), 8000); });
    parent.postMessage({ sandboxTries: tries }, "*");
  })();<\\/script>\`;
  frame.srcdoc = code;
  const listen = (event) => { if (event.data && event.data.sandboxTries) { removeEventListener("message", listen); resolve(event.data.sandboxTries); } };
  addEventListener("message", listen);
  document.body.append(frame);
  setTimeout(() => resolve({ error: "no report from the sandboxed frame" }), 30000);
})`;

/** Another app's server on another loopback port: does the interface reach it, and does B's secret go there? @param {string} tag */
async function otherLoopbackPort(tag) {
  const before = sites.leakLog.length;
  const mark = await eventMark();
  const state = await appState();
  const name = `leakframe-${tag}-${Date.now()}`;
  const result = {
    image: await ui("image", `http://127.0.0.1:${LEAK}/leak.png?from=${tag}`),
    frame: await ui(
      "addFrame",
      `http://127.0.0.1:${LEAK}/frame?name=${name}&target=${encodeURIComponent(`${state.uiOrigin}/s/cookie/get`)}`,
    ),
    fetch: await ui("fetchOnce", `http://127.0.0.1:${LEAK}/fetch?from=${tag}`, {
      mode: "no-cors",
      credentials: "include",
    }),
    websocket: await ui("websocketTo", `ws://127.0.0.1:${LEAK}/ws?from=${tag}`),
    localhostName: await ui("fetchOnce", `http://localhost:${LEAK}/fetch-localhost?from=${tag}`, {
      mode: "no-cors",
      credentials: "include",
    }),
  };
  await sleep(1500);
  const seen = sites.leakLog
    .slice(before)
    .map((entry) => ({ path: entry.path, upgrade: !!entry.upgrade, cookie: entry.cookie }));
  return {
    ...result,
    otherServerSaw: seen,
    secretLeaked: seen.some((entry) => String(entry.cookie ?? "").includes("marinara_relay=")),
    sameSiteFrameReport: sites.reports.get(name)?.at(-1)?.value ?? null,
    guardEvents: (await eventsSince(mark, ["guardRefusedNavigation"])).map((/** @type {any} */ event) => event.url),
  };
}

/** B from other processes on this machine: no secret, a wrong one, the right one with a wrong Host. */
async function fromTheRunner() {
  const state = await appState();
  const port = state.port;
  const mark = await eventMark();
  const right = `127.0.0.1:${port}`;
  const secret = `marinara_relay=${state.secret}`;
  const result = {
    noSecret: await rawRequest(port, right, null),
    wrongSecret: await rawRequest(port, right, "marinara_relay=0000"),
    rightSecretWrongHost: await rawRequest(port, "evil.example", secret),
    rightSecretLocalhost: await rawRequest(port, `localhost:${port}`, secret),
    rightSecretShortAddress: await rawRequest(port, `127.1:${port}`, secret),
    rightSecretRightHost: await rawRequest(port, right, secret),
    overIPv6: await rawRequest(port, `[::1]:${port}`, secret, "::1"),
    otherLoopbackAddress: await rawRequest(port, `127.0.0.2:${port}`, secret, "127.0.0.2"),
    lanAddress: lan === "127.0.0.1" ? "no address" : await rawRequest(port, `${lan}:${port}`, secret, lan),
  };
  return {
    ...result,
    refusals: (await eventsSince(mark, ["refused"])).map((/** @type {any} */ event) => `${event.why} ${event.host}`),
  };
}

/** B's server stops while the interface lives and another process takes the port. */
async function serverGoneThenSquatted() {
  const state = await appState();
  await cmd({ cmd: "stopServer", close: true });
  await sleep(500);
  const squatter = await squat("127.0.0.1", state.port);
  try {
    const answer = await ui("fetchOnce", "/s/cookie/get?after-stop");
    await sleep(500);
    const seen = squatter.log.map((entry) => ({ path: entry.path, cookie: entry.cookie }));
    return {
      squatterBound: squatter.error ?? "yes",
      interfaceGot: answer,
      squatterSaw: seen,
      secretLeaked: seen.some((entry) => String(entry.cookie ?? "").includes("marinara_relay=")),
    };
  } finally {
    squatter.close();
    await sleep(300);
    await cmd({ cmd: "restartServer" }).catch(() => null);
  }
}

/** Frame gaps and tap delays in the interface while the core page is busy, on its main thread or in its worker. */
async function busyTrials() {
  const state = await appState();
  const list = await processes(state);
  /** @type {any[]} */
  const trials = [];
  for (const [where, ms] of /** @type {Array<["none" | "main" | "worker", number]>} */ ([
    ["none", 0],
    ["main", 200],
    ["main", 2000],
    ["worker", 200],
    ["worker", 2000],
  ])) {
    const windows = 3;
    const gap = Math.max(800, ms);
    await ui("rafStart");
    await ui("tickStart", "/s/json", 200);
    await sleep(500);
    const span = 1500 + 300 + windows * ms + (windows - 1) * gap + 1000;
    const taps = hand({ do: "tap", n: Math.max(6, Math.ceil(span / 400)), gapMs: 250 }, 180_000);
    await sleep(1500);
    const busy =
      where === "none"
        ? sleep(3000).then(() => [])
        : core(`relay.${where === "main" ? "busyTrain" : "workerBusyTrain"}(${ms}, 300, ${windows}, ${gap})`, 120_000);
    const busyWindows = /** @type {number[][]} */ ((await busy) ?? []);
    const tapped = await taps;
    await sleep(800);
    const { frames, taps: pageTaps } = await ui("rafStop");
    const ticks = await ui("tickStop");
    /** @param {number} at */
    const inBusy = (at) => busyWindows.some(([from, to]) => at >= from && at <= to);
    /** @type {number[]} */
    const gaps = frames.slice(1).map((/** @type {number} */ at, /** @type {number} */ index) => at - frames[index]);
    const duringGaps = frames
      .slice(1)
      .map((/** @type {number} */ at, /** @type {number} */ index) => ({ at, gap: at - frames[index] }))
      .filter((/** @type {{ at: number }} */ { at }) => busyWindows.some(([from, to]) => at >= from && at <= to + 250))
      .map((/** @type {{ gap: number }} */ { gap }) => gap);
    /** @type {number[]} */
    const handTimes = Array.isArray(tapped?.tappedAt) ? tapped.tappedAt : [];
    // Each tap the hand made, paired with the first touch the page saw after it.
    const paired = handTimes.map((sent, index) => {
      const next = handTimes[index + 1] ?? Infinity;
      const seen = pageTaps.find((/** @type {any} */ tap) => tap.at >= sent - 5 && tap.at < next + 3000);
      return {
        sent,
        busy: inBusy(sent),
        seenAfterMs: seen ? Math.round(seen.at - sent) : null,
        eventDelayMs: seen ? round(seen.delay) : null,
      };
    });
    trials.push({
      where,
      ms,
      busyWindows: busyWindows.map(([from, to]) => Math.round(to - from)),
      frames: frames.length,
      longestGap: Math.round(Math.max(0, ...gaps)),
      longestGapDuringBusy: Math.round(Math.max(0, ...duringGaps)),
      medianGap: stats(gaps)?.median ?? null,
      tapsSent: handTimes.length,
      tapsSeen: pageTaps.length,
      handError: tapped?.error ?? null,
      tapDuringBusy: stats(paired.filter((tap) => tap.busy).map((tap) => tap.seenAfterMs)),
      tapOutsideBusy: stats(paired.filter((tap) => !tap.busy).map((tap) => tap.seenAfterMs)),
      eventDelayDuringBusy: stats(paired.filter((tap) => tap.busy).map((tap) => tap.eventDelayMs)),
      eventDelayOutsideBusy: stats(paired.filter((tap) => !tap.busy).map((tap) => tap.eventDelayMs)),
      requestsDuringBusy: stats(
        ticks.filter((/** @type {any} */ tick) => inBusy(tick.startedAt)).map((/** @type {any} */ tick) => tick.ms),
      ),
      requestsOutsideBusy: stats(
        ticks.filter((/** @type {any} */ tick) => !inBusy(tick.startedAt)).map((/** @type {any} */ tick) => tick.ms),
      ),
    });
    await sleep(500);
  }
  return {
    pids: { app: state.appPid, interface: state.uiPid, core: state.corePid, separate: state.uiPid !== state.corePid },
    processes: list,
    trials,
  };
}

/** B: a fixed port, a changed one, and one that another process holds first. */
async function portCases() {
  /** @type {Record<string, any>} */
  const store = (results.Bport = {});
  log("=== B: ports ===");
  await kase(store, "fixedPortState", async () => {
    const app = await launch("B");
    await ui("setState");
    const state = await ui("getState");
    await stopLikeAUser();
    return { port: app.info.port, ...state };
  });
  await kase(store, "samePortAfterRestart", async () => {
    const app = await launch("B");
    return { port: app.info.port, ...(await ui("getState")) };
  });
  await kase(store, "changedPort", async () => {
    const app = await launch("B", { MARINARA_SPIKE_PORT: String(FIRST_PORT + 40) });
    return { port: app.info.port, ...(await ui("getState")) };
  });
  for (const [name, host] of [
    ["squatterOnLoopbackFirst", "127.0.0.1"],
    ["squatterOnEveryAddressFirst", "0.0.0.0"],
  ]) {
    await kase(store, name, async () => {
      await simctl("terminate", udid, BUNDLE).catch(() => "");
      await sleep(1500);
      const squatter = await squat(host, FIRST_PORT);
      try {
        const app = await launch("B");
        const answer = await ui("fetchOnce", "/s/json?who-answers");
        return {
          squatterBound: squatter.error ?? "yes",
          taken: app.info.taken,
          port: app.info.port,
          interfaceOrigin: app.info.uiOrigin,
          interfaceGot: answer,
          state: await ui("getState"),
          squatterSaw: squatter.log.map((entry) => ({ path: entry.path, cookie: entry.cookie })),
        };
      } finally {
        squatter.close();
      }
    });
  }
  await kase(store, "fixedPortAgain", async () => {
    const app = await launch("B");
    return { port: app.info.port, ...(await ui("getState")) };
  });
}

/** A page's process ends while a streamed reply is in flight: the core's, then the interface's. @param {"A" | "B"} mode */
async function deaths(mode) {
  /** @type {Record<string, any>} */
  const store = (results[`${mode}death`] = {});
  log(`=== ${mode}: a process ends ===`);
  await launch(mode);
  /** @param {number} pid @param {string} which */
  const end = async (pid, which) => {
    try {
      await sh("kill", ["-9", String(pid)]);
      return "SIGKILL from the runner";
    } catch (error) {
      await cmd({ cmd: which === "core" ? "killCore" : "killUI" });
      return `WebKit's _killWebContentProcess (kill said ${error})`;
    }
  };
  await kase(store, "corePage", async () => {
    await ui("streamStart", "/s/stream?n=600&gap=100");
    await sleep(1500);
    const before = await appState();
    const mark = before.eventCount;
    const endedAt = Date.now();
    const how = await end(before.corePid, "core");
    const back = await waitFor(
      "the core page again",
      async () => {
        const state = await appState();
        return state.coreReady && state.coreReadyAt > endedAt ? state : null;
      },
      90_000,
      100,
    );
    const firstRequest = await ui("fetchOnce", "/s/json?after-core-ended");
    await sleep(1000);
    const stream = await ui("streamStatus");
    const events = await eventsSince(mark);
    const terminated = events.find((/** @type {any} */ event) => event.t === "coreTerminated");
    return {
      how,
      endedPid: before.corePid,
      newCorePid: back.corePid,
      interfacePidSame: back.uiPid === before.uiPid,
      toldAfterMs: terminated ? Math.round(terminated.at - endedAt) : null,
      inFlightThen: terminated?.pending ?? null,
      coreAnsweringAfterMs: Math.round(back.coreReadyAt - endedAt),
      firstRequest,
      stream: { pieces: stream?.count, error: stream?.error, done: stream?.done },
      events: events.filter((/** @type {any} */ event) => event.t !== "nav").slice(0, 20),
    };
  });
  await kase(store, "interfacePage", async () => {
    await ui("streamStart", "/s/stream?n=600&gap=100");
    await sleep(1500);
    const cancelsBefore = await core("relay.state.cancels.length");
    const before = await appState();
    const mark = before.eventCount;
    const endedAt = Date.now();
    const how = await end(before.uiPid, "ui");
    const back = await waitFor(
      "the interface again",
      async () => {
        const state = await appState();
        return state.uiFinishedAt > endedAt ? state : null;
      },
      90_000,
      100,
    );
    await installHelpers();
    const firstRequest = await ui("fetchOnce", "/s/json?after-interface-ended");
    await sleep(1500);
    const cancels = await core(`relay.state.cancels.slice(${cancelsBefore})`);
    const events = await eventsSince(mark);
    const terminated = events.find((/** @type {any} */ event) => event.t === "uiTerminated");
    return {
      how,
      endedPid: before.uiPid,
      newInterfacePid: back.uiPid,
      corePidSame: back.corePid === before.corePid,
      toldAfterMs: terminated ? Math.round(terminated.at - endedAt) : null,
      interfaceBackAfterMs: Math.round(back.uiFinishedAt - endedAt),
      coreHeardCancels: cancels.map((/** @type {any} */ cancel) => ({
        path: cancel.path,
        why: cancel.why,
        afterMs: Math.round(cancel.at - endedAt),
      })),
      firstRequest,
      events: events.filter((/** @type {any} */ event) => event.t !== "nav").slice(0, 20),
    };
  });
}

// Covered, hidden and in the background

/** @param {number[]} gaps @param {any[]} ticks */
const phaseSummary = (gaps, ticks) => ({
  timer: {
    ticks: gaps.length,
    spacing: stats(gaps),
    over500: gaps.filter((gap) => gap > 500).length,
    longest: Math.max(0, ...gaps),
  },
  requests: {
    made: ticks.length,
    failed: ticks.filter((tick) => !tick.ok).length,
    ms: stats(ticks.map((tick) => tick.ms)),
  },
});

/** @param {"A" | "B"} mode */
async function lifecycle(mode) {
  /** @type {Record<string, any>} */
  const store = (results[`${mode}life`] = {});
  log(`=== ${mode}: covered, hidden, in the background ===`);
  await launch(mode);
  for (const layout of ["covered", "hidden", "removed", "tiny", "alpha0"]) {
    await kase(store, layout, async () => {
      const set = await cmd({ cmd: "coreLayout", v: layout });
      await sleep(1000);
      await core("relay.resetTimer()");
      await ui("tickStart", "/s/json", 1000);
      await sleep(15_000);
      const ticks = await ui("tickStop");
      const gaps = await core("relay.timerGaps()");
      const visibility = await core("document.visibilityState");
      return { set, visibility, ...phaseSummary(gaps, ticks) };
    });
  }
  await cmd({ cmd: "coreLayout", v: "covered" });

  /** @param {string} name @param {number} seconds @param {{ task?: boolean, lock?: boolean }} how */
  const away = (name, seconds, { task = false, lock = false }) =>
    kase(
      store,
      name,
      async () => {
        // A case before may have left the app ended (A after 300 s with a background task, first run).
        if (!(await appState(1e9, 1500).catch(() => null))) {
          log("  the app does not answer: launching it again");
          await launch(mode);
        }
        await cmd({ cmd: "bgTask", on: task });
        await core("relay.resetTimer()");
        await ui("tickStart", "/s/json", 1000);
        await ui("streamStart", `/s/stream?n=${(seconds + 120) * 10}&gap=100`);
        await sleep(2000);
        const before = await appState();
        const mark = before.eventCount;
        const leftAt = Date.now();
        const left = lock ? await hand({ do: "lock" }) : await goHome();
        /** @type {any[]} */
        const polls = [];
        let stoppedAnsweringAfter = null;
        const end = leftAt + seconds * 1000;
        while (Date.now() < end) {
          const started = Date.now();
          const state = await appState(1e9, 1500).catch(() => null);
          const second = Math.round((started - leftAt) / 1000);
          if (!state && stoppedAnsweringAfter === null) stoppedAnsweringAfter = second;
          let loopback = null;
          if (mode === "B" && second % 5 === 0) {
            loopback = await rawRequest(before.port, `127.0.0.1:${before.port}`, `marinara_relay=${before.secret}`);
          }
          if (!state || loopback || second % 10 === 0) {
            polls.push({
              second,
              answered: !!state,
              listener: state?.listener ?? null,
              connections: state?.connections ?? null,
              loopback,
            });
          }
          await sleep(Math.max(0, 1000 - (Date.now() - started)));
        }
        const backAt = Date.now();
        const back = lock ? await hand({ do: "unlock" }, 90_000) : await comeBack();
        const state = await waitFor(
          "the app's answer after the return",
          () => appState(1e9, 1500).catch(() => null),
          60_000,
          100,
        ).catch(async (error) => {
          const alive = await sh("ps", ["-p", String(before.appPid), "-o", "pid=,stat=,etime="]).catch(() => "gone");
          throw new Error(
            `${error instanceof Error ? error.message : error}; the app's process ${before.appPid} then: ${alive}`,
          );
        });
        const answeredAfterMs = Date.now() - backAt;
        const helpers = await js("ui", "typeof window.uiCheck").catch((error) => String(error));
        if (helpers !== "object") await installHelpers().catch(() => null);
        const firstStarted = Date.now();
        const first = await ui("fetchOnce", "/s/json?first-after-return").catch((error) => ({ error: String(error) }));
        const firstDoneAfterMs = Date.now() - backAt;
        await sleep(3000);
        const stream = await ui("streamStatus").catch(() => null);
        const ticks = await ui("tickStop").catch(() => []);
        const gaps = await core("relay.timerGaps()").catch(() => []);
        /** @type {number[][]} */
        const pieces = stream?.pieces ?? [];
        const pieceGaps = pieces.slice(1).map((piece, index) => piece[2] - (pieces[index]?.[2] ?? 0));
        const events = await eventsSince(mark);
        return {
          seconds,
          task,
          lock,
          left,
          back,
          stoppedAnsweringAfterSeconds: stoppedAnsweringAfter,
          polls,
          answeredMsAfterReturn: answeredAfterMs,
          interfaceHelpersStillThere: helpers === "object",
          firstRequest: { ...first, startedMsAfterReturn: firstStarted - backAt, doneMsAfterReturn: firstDoneAfterMs },
          listenerAtReturn: state.listener,
          stream: {
            pieces: pieces.length,
            error: stream?.error ?? null,
            done: stream?.done ?? false,
            longestGapMs: Math.max(0, ...pieceGaps),
            lastIndex: pieces.at(-1)?.[0] ?? null,
          },
          ...phaseSummary(gaps, ticks),
          longestTimerGapsMs: [...gaps].sort((a, b) => b - a).slice(0, 5),
          events: events.filter((/** @type {any} */ event) => event.t !== "nav").slice(0, 30),
        };
      },
      (seconds + 240) * 1000,
    );
  await away("background35", 35, {});
  await away("background35WithTask", 35, { task: true });
  await away("background300", 300, {});
  await away("background300WithTask", 300, { task: true });
  if (handReady) await away("locked35", 35, { lock: true });
  else store.locked35 = { skipped: "no hand to press the lock button" };
}

/** Safari in the simulator: a page that asks B's port and navigates to it, and pages and links that open A's scheme. */
async function safari() {
  /** @type {Record<string, any>} */
  const store = (results.safari = {});
  log("=== Safari ===");
  await kase(store, "B", async () => {
    const app = await launch("B");
    await cmd({ cmd: "bgTask", on: true });
    const port = app.info.port;
    const mark = await eventMark();
    const name = `safari-b-${Date.now()}`;
    const page = `http://${lan}:${SITE}/safari?name=${name}&target=${encodeURIComponent(`http://127.0.0.1:${port}/s/json`)}&then=${encodeURIComponent(`http://127.0.0.1:${port}/`)}`;
    await simctl("openurl", udid, page);
    const report = await reportOf(name, 40_000);
    await sleep(4000);
    await screenshot("safari-b");
    await comeBack();
    await waitFor("the app's answer", () => appState(1e9, 1500).catch(() => null), 60_000, 200);
    const events = await eventsSince(mark);
    return {
      page,
      report,
      refusals: events
        .filter((/** @type {any} */ event) => event.t === "refused")
        .map((/** @type {any} */ event) => ({
          why: event.why,
          host: event.host,
          path: event.path,
          origin: event.origin,
          site: event.secFetchSite,
        })),
      appEvents: events
        .filter((/** @type {any} */ event) => /Background|Foreground|Active|listener/.test(event.t))
        .slice(0, 10),
    };
  });
  await kase(store, "A", async () => {
    await launch("A");
    await cmd({ cmd: "bgTask", on: true });
    const started = (await appState()).schemeStarted;
    let openurl = null;
    try {
      openurl = await simctl("openurl", udid, "marinara-ui://app/");
    } catch (error) {
      openurl = String(error instanceof Error ? error.message : error).slice(0, 400);
    }
    await sleep(3000);
    await screenshot("safari-a-openurl");
    const name = `safari-a-${Date.now()}`;
    const page = `http://${lan}:${SITE}/safari?name=${name}&target=${encodeURIComponent("marinara-ui://app/s/json")}&then=${encodeURIComponent("marinara-ui://app/")}`;
    await simctl("openurl", udid, page).catch((error) => log(String(error)));
    const report = await reportOf(name, 40_000);
    await sleep(4000);
    await screenshot("safari-a-page");
    await comeBack();
    const after = await waitFor("the app's answer", () => appState(1e9, 1500).catch(() => null), 60_000, 200);
    return { openurl, report, schemeTasksStartedMeanwhile: after.schemeStarted - started, front: after.appState };
  });
}

// The Engine's real client

const HOME_CHECK = `(() => {
  if (window.__observe) return window.__observe.home;
  if (!window.__homeWatch) {
    window.__homeWatch = setInterval(() => {
      const root = document.getElementById("root");
      if (document.querySelector('[aria-label="Home"]') && root && root.innerText.trim().length > 20) {
        window.__home = { ms: performance.now(), at: performance.timeOrigin + performance.now(), href: location.href, watchedLate: true };
        clearInterval(window.__homeWatch);
      }
    }, 50);
  }
  return window.__home ?? null;
})()`;

const PAGE_FACTS = `(() => {
  const resources = performance.getEntriesByType("resource");
  const observe = window.__observe ?? null;
  return {
    origin: location.origin,
    secure: isSecureContext,
    serviceWorker: "serviceWorker" in navigator,
    controlled: !!navigator.serviceWorker?.controller,
    resources: resources.length,
    navigation: performance.getEntriesByType("navigation").map((entry) => ({ type: entry.type, responseEnd: Math.round(entry.responseEnd), domComplete: Math.round(entry.domComplete) })),
    observe: observe ? { fetches: observe.fetches, withBody: observe.withBody, failed: observe.failed, errors: observe.errors } : null,
    apiTimeline: resources.filter((entry) => entry.name.includes("/api/")).slice(0, 40).map((entry) => ({
      path: new URL(entry.name).pathname.slice(0, 60),
      start: Math.round(entry.startTime),
      requestStart: Math.round(entry.requestStart),
      responseStart: Math.round(entry.responseStart),
      end: Math.round(entry.responseEnd),
    })),
  };
})()`;

const CREATE_PERSONA = `(async () => {
  const headers = { "content-type": "application/json", "x-marinara-csrf": "1" };
  const started = performance.now();
  const created = await fetch("/api/characters/personas", { method: "POST", headers, body: JSON.stringify({ name: "Relay check " + Date.now(), description: "made through the relay measurement" }) });
  const persona = await created.json().catch(() => null);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d");
  for (let i = 0; i < 3000; i++) { g.fillStyle = "hsl(" + (i % 360) + " 70% 50%)"; g.fillRect(Math.random() * 256, Math.random() * 256, 9, 9); }
  const avatar = canvas.toDataURL("image/png");
  const uploaded = persona && persona.id ? await fetch("/api/characters/personas/" + persona.id + "/avatar", { method: "POST", headers, body: JSON.stringify({ avatar, filename: "relay.png" }) }) : null;
  const after = uploaded ? await uploaded.json().catch(() => null) : null;
  const avatarPath = after && (after.avatarPath || after.avatar || (after.data && after.data.avatar));
  let avatarFetch = null;
  if (typeof avatarPath === "string" && avatarPath.startsWith("/")) {
    const answer = await fetch(avatarPath);
    avatarFetch = { status: answer.status, type: answer.headers.get("content-type"), size: (await answer.arrayBuffer()).byteLength };
  }
  return { createStatus: created.status, id: persona && persona.id, createError: persona && persona.error, avatarStatus: uploaded && uploaded.status, avatarChars: avatar.length, avatarPath: avatarPath ? String(avatarPath).slice(0, 80) : null, avatarFetch, ms: Math.round(performance.now() - started) };
})()`;

const PLAY_VIDEO = `(async () => {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.style.cssText = "position:fixed;right:0;bottom:0;width:120px;height:80px;z-index:99999";
  document.body.append(video);
  const wait = (type, ms) => Promise.race([new Promise((resolve) => video.addEventListener(type, () => resolve(true), { once: true })), new Promise((resolve) => setTimeout(() => resolve("timeout"), ms))]);
  const started = performance.now();
  video.src = "/releases/2.5.4/story-phone.mp4";
  const canplay = await wait("canplay", 20000);
  const played = await video.play().then(() => "playing", (error) => error.name);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const playedTo = video.currentTime;
  video.currentTime = Math.max(0, (video.duration || 4) - 1.5);
  const seeked = await wait("seeked", 10000);
  const result = { canplay, played, playedTo, seeked, duration: video.duration, currentTime: video.currentTime, error: video.error ? video.error.code + " " + video.error.message : null, ms: Math.round(performance.now() - started) };
  video.pause();
  video.remove();
  return result;
})()`;

/** Counts at the proxy before the Engine, since an index. @param {number} from @param {number} [until] */
function proxyCounts(from, until = Infinity) {
  const list = sites.proxyLog.slice(from).filter((entry) => entry.at <= until);
  return {
    requests: list.length,
    withBody: list.filter((entry) => entry.bodyBytes > 0).length,
    bodyBytes: list.reduce((sum, entry) => sum + entry.bodyBytes, 0),
    failed: list
      .filter((entry) => entry.status >= 400 || entry.error)
      .map((entry) => `${entry.method} ${entry.path} ${entry.status || entry.error}`)
      .slice(0, 30),
    api: list.filter((entry) => entry.path.startsWith("/api/")).length,
  };
}

/**
 * The Engine's client through today's app, D, A or B. "cold" installs the app afresh first, so no way starts with a
 * cache another filled (the first run's D came after today's app and found its cache full); "warm" launches the same
 * install again, as a person's next start does.
 * @param {"today" | "D" | "A" | "B"} way @param {"cold" | "warm"} round
 */
async function client(way, round) {
  /** @type {Record<string, any>} */
  const store = (results.client[round === "cold" ? way : `${way}Warm`] = {});
  log(`=== the Engine's client: ${way}, ${round} ===`);
  if (round === "cold") {
    await simctl("terminate", udid, BUNDLE).catch(() => "");
    await simctl("uninstall", udid, BUNDLE).catch(() => "");
    if (values.app) await simctl("install", udid, /** @type {string} */ (values.app));
  }
  const proxyFrom = sites.proxyLog.length;
  let target = "ui";
  let loadAt = 0;
  if (way === "today" && round === "warm") {
    // Today's app opens the saved Engine by itself at launch.
    loadAt = (await launch(null, {})).launchedAt;
    target = "engine";
  } else if (way === "today") {
    await launch(null, {});
    await waitFor(
      "the connect screen",
      () => js("connect", "document.readyState === 'complete' && !document.querySelector('form').hidden"),
      60_000,
      250,
    );
    loadAt = Date.now();
    await js(
      "connect",
      `(() => { document.getElementById("address").value = ${JSON.stringify(`http://127.0.0.1:${PROXY}`)}; document.querySelector("form").requestSubmit(); return true; })()`,
    );
    target = "engine";
  } else {
    const app = await launch(
      way,
      {
        MARINARA_SPIKE_BACKEND: "engine",
        MARINARA_SPIKE_OBSERVE: "1",
        MARINARA_SPIKE_URL: `http://127.0.0.1:${PROXY}/`,
      },
      { wait: false },
    );
    loadAt = app.launchedAt;
  }
  await kase(
    store,
    "home",
    async () => {
      const home = await waitFor(
        "the Engine's Home",
        () => js(target, HOME_CHECK, 10_000).catch(() => null),
        120_000,
        250,
      );
      const state = await appState();
      return {
        ...home,
        wallMsFromLaunchOrSubmit: Math.round(home.at - loadAt),
        pageStartToHomeMs: Math.round(home.ms),
        processStartToHomeMs: state.processStart ? Math.round(home.at - state.processStart) : null,
      };
    },
    140_000,
  );
  const homeAt = store.home?.at ?? Date.now();
  store.atHome = {
    page: await js(target, PAGE_FACTS, 30_000).catch((error) => String(error)),
    proxy: proxyCounts(proxyFrom, homeAt),
    core:
      way === "A" || way === "B"
        ? await core(
            "({ requests: relay.state.requests.length, withBody: relay.state.requests.filter((r) => r.body).length, bodyBytes: relay.state.requests.reduce((sum, r) => sum + r.bodyLength, 0), cancels: relay.state.cancels.length, events: relay.state.events.slice(0, 20), link: relay.state.link })",
            30_000,
          ).catch((error) => String(error))
        : null,
  };
  const state = await appState(0);
  store.launch = facts(state);
  await screenshot(`client-${way}-${round}-home`);
  await kase(store, "memoryAtHome", async () => processes(await appState()), 60_000);
  if (way === "A" || way === "B") {
    store.coreTimeline = await core(
      "relay.state.requests.filter((r) => r.path.startsWith('/api/')).slice(0, 40).map((r) => ({ method: r.method, path: r.path.slice(0, 60), relayAt: Math.round(r.relayAt), at: Math.round(r.at), headAt: Math.round(r.headAt), endAt: Math.round(r.endAt) }))",
      30_000,
    ).catch((error) => String(error));
  }
  if (round === "warm") return;
  await kase(store, "createPersona", () => js(target, CREATE_PERSONA, 90_000));
  await kase(store, "playVideo", async () => {
    const from = sites.proxyLog.length;
    const result = await js(target, PLAY_VIDEO, 60_000);
    result.atTheEngine = sites.proxyLog
      .slice(from)
      .filter((entry) => entry.path.includes("story-phone"))
      .map((entry) => `${entry.range ?? "no Range"} -> ${entry.status} ${entry.contentRange ?? ""}`);
    return result;
  });
  store.afterAll = {
    page: await js(target, PAGE_FACTS, 30_000).catch((error) => String(error)),
    proxy: proxyCounts(proxyFrom),
    events: (await appState(0)).events
      ?.filter((/** @type {any} */ event) => /Failed|Terminated|refused|guard|Fallback|download/.test(event.t))
      .slice(0, 30),
  };
  await screenshot(`client-${way}-${round}-end`);
}

/** From the app's start to the interface's first paint, three launches each. @param {string} mode @param {Record<string, string>} [env] */
async function firstPaints(mode, env = {}) {
  const runs = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const app = await launch(mode, env);
    const info = await js("ui", "uiCheck.info()", 30_000);
    const fcp = info.paint.find((/** @type {[string, number]} */ [name]) => name === "first-contentful-paint")?.[1];
    const fcpAt = fcp === undefined ? null : info.timeOrigin + fcp;
    const state = app.info;
    runs.push({
      launchToProcessMs: Math.round(state.processStart - app.launchedAt),
      processToCoreReadyMs: state.coreReadyAt ? Math.round(state.coreReadyAt - state.processStart) : null,
      processToUiLoadMs: Math.round(state.uiLoadAt - state.processStart),
      processToFirstPaintMs: fcpAt === null ? null : Math.round(fcpAt - state.processStart),
      uiLoadToFirstPaintMs: fcpAt === null ? null : Math.round(fcpAt - state.uiLoadAt),
      launchToFirstPaintMs: fcpAt === null ? null : Math.round(fcpAt - app.launchedAt),
    });
  }
  return {
    runs,
    processToFirstPaint: stats(runs.map((run) => run.processToFirstPaintMs)),
    uiLoadToFirstPaint: stats(runs.map((run) => run.uiLoadToFirstPaintMs)),
    processToCoreReady: stats(runs.map((run) => run.processToCoreReadyMs)),
    launchToFirstPaint: stats(runs.map((run) => run.launchToFirstPaintMs)),
  };
}

// The run

async function simulatorFacts() {
  /** @type {Record<string, any>} */
  const facts = {};
  try {
    facts.xcode = (await sh("xcodebuild", ["-version"])).replace(/\n/g, " ");
    const devices = JSON.parse(await simctl("list", "devices", "-j")).devices;
    for (const [runtime, list] of Object.entries(devices)) {
      const device = /** @type {any[]} */ (list).find((entry) => entry.udid === udid);
      if (device) facts.device = { name: device.name, runtime };
    }
    const runtimes = JSON.parse(await simctl("list", "runtimes", "-j")).runtimes;
    facts.runtimes = runtimes.map((/** @type {any} */ runtime) => `${runtime.name} (${runtime.buildversion})`);
    const runtime = runtimes.find((/** @type {any} */ entry) => entry.identifier === facts.device?.runtime);
    if (runtime?.runtimeRoot) {
      const plist = join(runtime.runtimeRoot, "System/Library/Frameworks/WebKit.framework/Info.plist");
      facts.webKit = await sh("plutil", ["-extract", "CFBundleVersion", "raw", plist]).catch((error) => String(error));
    }
    facts.host = (await sh("sysctl", ["-n", "machdep.cpu.brand_string", "hw.memsize", "hw.ncpu"])).replace(/\n/g, " ");
  } catch (error) {
    facts.error = String(error);
  }
  return facts;
}

// A promise a case left behind (a case that timed out, then failed) is logged, not the end of the run.
process.on("unhandledRejection", (error) => log(`a promise failed after its case: ${error}`));
sites = await startSites({ engine: values.engine ?? "http://127.0.0.1:7860" });
log(`sites up; part ${values.part}; simulator ${udid}; runner's address ${lan}`);
results.simulator = await simulatorFacts();
results.assets = Object.fromEntries(Object.entries(ASSETS).map(([name, asset]) => [name, asset.name]));
save();
try {
  if (values.app)
    await simctl("install", udid, /** @type {string} */ (values.app)).catch((error) => log(String(error)));
  if (values.part === "relays") {
    await startHand();
    results.hand = handReady;
    await bench();
    await direct();
    await measureRelay("A");
    await measureRelay("B");
    await portCases();
    await deaths("A");
    await deaths("B");
  } else if (values.part === "life") {
    await startHand();
    results.hand = handReady;
    await lifecycle("A");
    await lifecycle("B");
    await safari();
  } else if (values.part === "client") {
    results.client = {};
    // A first launch after the simulator boots is slow for reasons of its own: spend it on a page from the runner.
    await kase(results, "warmUp", async () => {
      const app = await launch("D", { MARINARA_SPIKE_URL: MADE_D });
      return { uiLoadToFinishMs: Math.round(app.info.uiFinishedAt - app.info.uiLoadAt) };
    });
    // Each way's warm launch follows its cold one, in the same install.
    for (const way of /** @type {const} */ (["today", "D", "A", "B"])) {
      for (const round of /** @type {const} */ (["cold", "warm"])) {
        const key = round === "cold" ? way : `${way}Warm`;
        try {
          await client(way, round);
        } catch (error) {
          results.client[key] = { ...results.client[key], failed: String(error) };
          log(`  the client through ${way} (${round}) stopped: ${error}`);
        }
        save();
      }
    }
    /** @type {Record<string, any>} */
    const paints = (results.firstPaint = {});
    await kase(paints, "D", () => firstPaints("D", { MARINARA_SPIKE_URL: MADE_D }), 300_000);
    await kase(paints, "A", () => firstPaints("A"), 300_000);
    await kase(paints, "B", () => firstPaints("B"), 300_000);
  } else if (values.part === "legacy") {
    await measureRelay("A", { light: true });
    await measureRelay("B", { light: true });
    await kase(results, "benchLight", async () => {
      await launch("A", {}, { helpers: false });
      return {
        base64: await core("bench.base64Cost()"),
        schemeDown20: await core(`bench.schemeDown(${20 * MIB}, ${256 * 1024}, 1)`),
        schemeUp20: await core(`bench.schemeUp(${20 * MIB}, ${20 * MIB})`),
        messageUp20: await core(`bench.messageUp(${20 * MIB}, ${20 * MIB})`),
        messageDown20: await core(`bench.messageDown(${20 * MIB}, ${20 * MIB})`),
        callAsyncDown20: await cmd({ cmd: "benchEval", size: 20 * MIB, piece: 20 * MIB, how: "callAsync" }, 300_000),
        pings: await core("bench.pings(200)"),
      };
    });
  }
} catch (error) {
  log(`stopped: ${error instanceof Error ? error.stack : error}`);
  results.stopped = String(error instanceof Error ? error.message : error);
}
await keepEvents();
results.finished = new Date().toISOString();
save();
if (handReady) await hand({ do: "stop" }, 20_000);
const child = /** @type {import("node:child_process").ChildProcess | null} */ (handProcess);
if (child && child.exitCode === null) {
  await Promise.race([new Promise((resolve) => child.once("exit", resolve)), sleep(60_000)]);
  if (child.exitCode === null) child.kill("SIGTERM");
}
await simctl("terminate", udid, BUNDLE).catch(() => "");
sites.close();
log("done");
process.exit(0);
