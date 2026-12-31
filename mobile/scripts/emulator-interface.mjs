// @ts-check
// The Engine's own interface on the core in the Android app (#11270), on an emulator. No npm dependencies. CI runs it
// (.github/workflows/mobile-app.yml) after emulator-core.mjs, which checks the core and its relay without an interface.
//
//   node mobile/scripts/emulator-interface.mjs <debug apk> [--out <dir>]
//
// It opens the interface in the app's debug build (adb shell am start ... --es core interface,
// src/debug/CoreEntry.java) and drives the real client through Chrome DevTools, which debug builds open to adb; a
// stand-in provider on this machine (reached at 10.0.2.2) answers the core's model calls. mobile/README.md, "Testing
// the interface", describes the checks.
//
// The numbers come from an emulator on a PC processor, with the drawing made lighter (lightenDrawing in
// emulator-kit.mjs): they compare runs with each other, not a phone's speed.
// It prints a line per check and writes interface.json, the pages' console and screenshots to --out.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { connect } from "node:net";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  adb,
  ADB,
  allowLocalNetwork,
  answerQuestion,
  asked,
  ASKS_TO_NOTIFY,
  clockOffset,
  closeWelcomes,
  driver,
  forwardDriver,
  frames,
  homeWatch,
  HOST,
  installApp,
  INTERFACE,
  lightenDrawing,
  memory,
  openPage,
  PACKAGE,
  passFirstStart,
  pidOf,
  ready,
  renderers,
  replyNotifications,
  round,
  ROAD,
  screenTree,
  SECRET,
  sendAddress,
  sendMessage,
  sleep,
  SOCKETS,
  spread,
  startApp,
  startProvider,
  state,
  turn,
  waitFor,
  whileDrawing,
} from "./emulator-kit.mjs";
import {
  answerNo,
  api,
  arrived,
  avatar,
  click,
  clickThrough,
  delays,
  gaps,
  js,
  MESSAGE_BOX,
  NOTIFICATION_TEXTS,
  openReplySwitch,
  replyOnScreen,
  replySwitch,
  STREAM,
  tapReplySwitch,
  twentyMiB,
  twoStreams,
} from "./interface-cases.mjs";

const APP_ORIGIN = "https://localhost";
const DEVTOOLS_PORT = 9344;
/** This machine's end of the interface's server, for requests written by hand. */
const RAW_PORT = 9345;
/** Where the computer's Engine whose profile the app takes listens on this machine, for as long as it writes one. */
const ENGINE_PORT = 9346;
/**
 * A port of the emulator's 127.0.0.1 behind which this machine listens, as another app on the phone would. Below the
 * range Android gives to outgoing connections (32768 up; emulator-channels.mjs prints it), where one may hold it.
 */
const OTHER_PORT = 26300;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string", default: "/tmp/mobile-qc" } },
});
const [apk] = positionals;
if (!apk) throw new Error("Usage: emulator-interface.mjs <debug apk> [--out <dir>]");
const out = values.out ?? "/tmp/mobile-qc";
mkdirSync(out, { recursive: true });

const say = (/** @type {string} */ text) => console.log(`[interface] ${text}`);
const note = (/** @type {string} */ text) => console.log(`[interface]   ${text}`);
/** @type {Record<string, any>} */
const report = { started: new Date().toISOString() };
/** Checks that failed without stopping the run, so its numbers still come; the run fails at its end. */
/** @type {string[]} */
const failures = [];
/** @param {boolean} ok @param {string} what */
const soft = (ok, what) => {
  if (ok) return;
  failures.push(what);
  note(`FAILED: ${what}`);
};
/** @type {string[]} */
const consoleLines = [];
/** API answers of 400 and more, and requests that failed, by step. @type {Array<{ step: string, text: string }>} */
const refusedAnswers = [];
let step = "start";
const save = () => {
  writeFileSync(join(out, "interface.json"), `${JSON.stringify({ ...report, refusedAnswers, failures }, null, 2)}\n`);
  writeFileSync(join(out, "interface-console.txt"), `${consoleLines.join("\n")}\n`);
};
/** @param {string} name */
const screenshot = (name) =>
  writeFileSync(
    join(out, `interface-${name}.png`),
    execFileSync(ADB, ["exec-out", "screencap", "-p"], { maxBuffer: 64e6, timeout: 60_000 }),
  );

/** @typedef {Awaited<ReturnType<typeof openPage>>} Page */

/** The page's DevTools, with what it says and what it is refused kept. @param {string} origin */
async function attach(origin) {
  const page = await openPage(origin, DEVTOOLS_PORT, undefined, consoleLines);
  /** @type {Map<string, string>} */
  const asked = new Map();
  page.on((message) => {
    const { method, params } = message;
    if (method === "Network.requestWillBeSent") {
      asked.set(params.requestId, `${params.request.method} ${params.request.url.replace(INTERFACE, "")}`);
    } else if (method === "Network.responseReceived" && params.response.status >= 400) {
      refusedAnswers.push({ step, text: `${params.response.status} ${asked.get(params.requestId)}`.slice(0, 200) });
    } else if (method === "Network.loadingFailed" && !params.canceled) {
      refusedAnswers.push({ step, text: `${params.errorText} ${asked.get(params.requestId)}`.slice(0, 200) });
    }
  });
  await page.send("Network.enable");
  await page.send("Page.enable");
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: homeWatch(INTERFACE) });
  await page.run(`${homeWatch(INTERFACE)}, true`);
  return page;
}

/** The device's wall clock when the interface's Home was drawn. @param {Page} page */
const homeDrawn = (page) => waitFor("the interface's Home", () => page.run("window.qcHome"), 120_000, 100);

/** How long the client's first 16 API requests waited, and how many of its own files it read. @param {Page} page */
async function startRequests(page) {
  const answers = `performance.getEntriesByType("resource").filter((entry) => entry.name.includes("/api/")).length`;
  await waitFor("the client's first 16 API answers", async () => (await page.run(answers)) >= 16, 30_000);
  const entries = await page.run(`performance.getEntriesByType("resource").map((entry) => ({
    path: entry.name.startsWith(location.origin) ? entry.name.slice(location.origin.length) : entry.name,
    asked: entry.startTime, sent: entry.requestStart, first: entry.responseStart, end: entry.responseEnd }))`);
  const calls = entries
    .filter((/** @type {{ path: string }} */ entry) => entry.path.startsWith("/api/"))
    .sort((/** @type {{ asked: number }} */ a, /** @type {{ asked: number }} */ b) => a.asked - b.asked);
  const first = calls.slice(0, 16);
  const waited = spread(first.map((/** @type {any} */ call) => call.sent - call.asked));
  const answered = spread(first.map((/** @type {any} */ call) => call.first - call.sent));
  const all = spread(calls.map((/** @type {any} */ call) => call.sent - call.asked));
  return {
    apiRequests: calls.length,
    ownFiles: entries.length - calls.length,
    firstAskedAtMs: round(first[0]?.asked ?? NaN),
    first16WaitedForAConnectionMs: waited,
    first16AnsweredAfterMs: answered,
    everyApiRequestWaitedMs: all,
    slowest: [...calls]
      .sort((a, b) => b.end - b.asked - (a.end - a.asked))
      .slice(0, 5)
      .map((call) => `${call.path.slice(0, 80)} ${round(call.sent - call.asked)} + ${round(call.end - call.sent)} ms`),
  };
}

/** Whether an app's screen is the one in front. @param {string} name the app's package */
const inFront = (name) =>
  new RegExp(`(?:topResumedActivity=|mResumedActivity: )ActivityRecord\\{[^}]* ${name.replaceAll(".", "\\.")}/`).test(
    adb("shell", "dumpsys", "activity", "activities"),
  );

/** The device's elapsed clock and wall clock at one moment. */
async function clocks() {
  const { wall, now } = await driver({ cmd: "clock" });
  return { toElapsed: now - wall };
}

/** The secret's cookie as the page's cookie store holds it, or undefined. @param {Page} page */
async function secretCookie(page) {
  const { cookies } = await page.send("Network.getCookies", { urls: [`${INTERFACE}/`] });
  return cookies.find((/** @type {{ name: string }} */ cookie) => cookie.name === SECRET);
}

/** How many of the app's log lines hold a text. @param {string} text */
const logged = (text) => adb("logcat", "-d", "-s", "MarinaraHost:I").split(text).length - 1;

/** The files in the emulator's Downloads folder. */
const downloads = () =>
  adb("shell", "ls -1 /sdcard/Download/")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
/**
 * Taps a view of a native layout, found by its resource id or another attribute, once it shows. Android's own "isn't
 * responding" dialog, which a busy emulator may show for another app, is told to wait first.
 * @param {string} value @param {string} [attribute]
 */
async function tapView(value, attribute = "resource-id") {
  await waitFor(
    `the view ${value}`,
    () => {
      const xml = adb("shell", "rm -f /sdcard/qc.xml; uiautomator dump /sdcard/qc.xml >/dev/null; cat /sdcard/qc.xml");
      const tap = (/** @type {string} */ name, /** @type {string} */ by) => {
        const bounds = new RegExp(`${by}="${name}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`).exec(xml);
        if (!bounds) return false;
        const [left = 0, top = 0, right = 0, bottom = 0] = bounds.slice(1).map(Number);
        adb("shell", "input", "tap", String((left + right) >> 1), String((top + bottom) >> 1));
        return true;
      };
      return !tap("android:id/aerr_wait", "resource-id") && tap(value, attribute);
    },
    60_000,
    1_000,
  );
}
/** Waits for a file whose name matches to be whole in Downloads, reads it and closes the app's dialog. @param {RegExp} name */
async function savedFile(name) {
  let before = -1;
  const file = await waitFor(
    `a file like ${name} in Downloads`,
    () => {
      const found = downloads().find((entry) => name.test(entry));
      if (!found) return false;
      const size = Number(adb("shell", `stat -c %s '/sdcard/Download/${found}'`));
      const still = size > 0 && size === before;
      before = size;
      return still && found;
    },
    180_000,
    2_000,
  );
  const bytes = execFileSync(ADB, ["exec-out", `cat '/sdcard/Download/${file}'`], { maxBuffer: 256e6 });
  // Convert the device timestamp (date, time with nanoseconds, UTC offset) to the host clock.
  const [day, time = "", zone] = adb("shell", `stat -c %y '/sdcard/Download/${file}'`).split(" ");
  const writtenAt = Date.parse(`${day}T${time.slice(0, 12)}${zone}`) - offset;
  screenshot("saved-dialog");
  await tapView("android:id/button2");
  adb("shell", `rm -f '/sdcard/Download/${file}'`);
  return { file, bytes, writtenAt };
}

/**
 * What a profile holds: each table's rows, and each file's bytes in base64 by its path. A ZIP has a list of both, and
 * each is there as it says.
 * @param {Buffer} bytes @returns {{ tables: Record<string, any[]>, files: Record<string, string> }}
 */
function profileIn(bytes) {
  const folder = join(out, "profile");
  const zipped = bytes[0] === 0x50;
  if (zipped) {
    writeFileSync(`${folder}.zip`, bytes);
    execFileSync("unzip", ["-qq", `${folder}.zip`, "-d", folder]);
  }
  try {
    const profile = JSON.parse((zipped ? readFileSync(join(folder, "marinara-profile.json")) : bytes).toString("utf8"));
    assert.equal(profile.type, "marinara_profile");
    const held = profile.data.fileStorage;
    /** @type {Record<string, any[]>} */
    const tables = {};
    for (const [name, table] of Object.entries(held.tables)) {
      const lines = zipped ? readFileSync(join(folder, table.path), "utf8").split("\n").filter(Boolean) : [];
      tables[name] = zipped ? lines.map((line) => JSON.parse(line)) : table;
      if (zipped) assert.equal(lines.length, table.count, name);
    }
    /** @type {Record<string, string>} */
    const files = {};
    for (const { path, size, data } of held.files) {
      files[path] = zipped ? readFileSync(join(folder, path)).toString("base64") : data;
      assert.equal(Buffer.byteLength(files[path] ?? "", "base64"), size, path);
    }
    return { tables, files };
  } finally {
    rmSync(folder, { recursive: true, force: true });
    rmSync(`${folder}.zip`, { force: true });
  }
}

/** The names whose values differ, or that only one of the two has. @param {Record<string, unknown>} one @param {Record<string, unknown>} other */
const unlike = (one, other) => Object.keys({ ...one, ...other }).filter((name) => js(one[name]) !== js(other[name]));

/** Bytes written by hand to the interface's server; answers everything it sent until it closed or went quiet. @param {string} text */
const raw = (text, quietMs = 5_000) =>
  new Promise((resolve, reject) => {
    const socket = connect(RAW_PORT, "127.0.0.1", () => socket.write(text));
    let answer = "";
    socket.setTimeout(quietMs, () => socket.destroy());
    socket.on("data", (part) => (answer += part.toString("latin1")));
    socket.on("error", reject);
    socket.on("close", () => resolve(answer));
  });

/** Processor time a process has used, by thread name, in ms. @param {string} pid */
function processorTime(pid) {
  /** @type {Map<string, number>} */
  const threads = new Map();
  for (const line of adb("shell", `cat /proc/${pid}/task/*/stat 2>/dev/null; true`).split("\n")) {
    const parts = /^\d+ \((.*)\) \S (.*)$/.exec(line.trim());
    if (!parts?.[1] || !parts[2]) continue;
    const fields = parts[2].split(" ");
    // utime and stime, fields 14 and 15 of proc(5), in hundredths of a second.
    threads.set(parts[1], (threads.get(parts[1]) ?? 0) + (Number(fields[10]) + Number(fields[11])) * 10);
  }
  return threads;
}
/** @param {Map<string, number>} before @param {Map<string, number>} after */
function usedBetween(before, after) {
  const used = [...after].map(([name, ms]) => /** @type {const} */ ([name, ms - (before.get(name) ?? 0)]));
  return {
    ms: used.reduce((sum, [, ms]) => sum + ms, 0),
    most: used
      .filter(([, ms]) => ms > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, ms]) => `${name} ${ms} ms`),
  };
}

/** Requests that reached the emulator's other port, and their cookies. */
const otherPort = { seen: /** @type {string[]} */ ([]) };
const other = createServer((request, response) => {
  otherPort.seen.push(`${request.method} ${request.url}${request.headers.cookie ? " WITH A COOKIE" : ""}`);
  response.writeHead(200, { "content-type": "text/html", "access-control-allow-origin": "*" }).end("other");
});
other.on("upgrade", (request, socket) => {
  otherPort.seen.push(`WebSocket ${request.url}${request.headers.cookie ? " WITH A COOKIE" : ""}`);
  socket.destroy();
});
await new Promise((resolve) => other.listen(0, "0.0.0.0", () => resolve(undefined)));
const otherHostPort = /** @type {import("node:net").AddressInfo} */ (other.address()).port;
/** Another site, as the emulator reaches this machine. */
const SITE = `http://${HOST}:${otherHostPort}`;

/** One part of the check. A part that fails lets the others run, and the run fails at its end. @param {string} name @param {string} title @param {() => Promise<void>} run */
async function part(name, title, run) {
  step = name;
  say(title);
  try {
    await run();
  } catch (error) {
    failures.push(`${name}: ${error instanceof Error ? error.message : error}`);
    note(`FAILED: ${error instanceof Error ? error.stack : error}`);
    try {
      screenshot(`failed-${name.replaceAll(" ", "-")}`);
      note(js(await state()));
      page.close();
      startApp("--es", "core", "interface");
      page = await attach(`${INTERFACE}/`);
    } catch {
      // Without the app, or without its interface, nothing else can be checked.
      fail();
    }
  }
  save();
}
/** Ends the run with what failed. @returns {never} */
function fail() {
  save();
  console.error(`::error::${failures.length} checks failed: ${failures.join("; ")}`);
  process.exit(1);
}

// The run

const provider = await startProvider();
// Before the app's first start: the Engine that a person moves from is the older one, and an import goes by that where
// both have a Default settings profile.
say("a computer's Engine writes a profile");
const written = await profileOfComputer();
say(`installing ${apk}`);
await installApp(apk);
// Asked for by the app's own dialog on a phone; the smoke check goes through that dialog.
adb("shell", "pm", "grant", PACKAGE, "android.permission.RECORD_AUDIO");
allowLocalNetwork();
adb("logcat", "-c");
report.screen = lightenDrawing();

startApp();
forwardDriver();
let page = await attach(`${APP_ORIGIN}/`);
await passFirstStart(page);
await waitFor("the connect screen", () => page.run("document.readyState === 'complete'"));
report.webView = (await state()).webView;
const offset = (await clockOffset()).offset;
let firstSecret = "";
await part("first start", "the first start, on empty files, from the connect screen", async () => {
  startApp("--es", "core", "interface");
  const drawn = await homeDrawn(page);
  const now = await ready();
  const { toElapsed } = await clocks();
  report.firstStart = {
    intentToHomeMs: Math.round(drawn + toElapsed - now.startedAt),
    intentToCoreReadyMs: now.readyAt - now.startedAt,
    pageToHomeMs: Math.round(drawn - (await page.run("performance.timeOrigin"))),
    ...(await startRequests(page)),
  };
  screenshot("1-home-first-start");
  assert.equal(now.interface, INTERFACE, "the interface is at its fixed port");
  note(JSON.stringify(report.firstStart));
  const secret = await secretCookie(page);
  assert.ok(secret, "the secret's cookie is in the web view");
  firstSecret = secret.value;
});

let connectionId = "";
let adaId = "";
let chatId = "";
/** @param {string} name @returns {Promise<string>} */
async function makeChat(name) {
  const chat = await api(page, "POST", "/api/chats", {
    name,
    mode: "roleplay",
    characterIds: [adaId],
    connectionId,
  });
  assert.equal(chat.status, 200, js(chat.json));
  return chat.json.id;
}
await part("data", "a connection to the stand-in provider, a character and a chat", async () => {
  const connection = await api(page, "POST", "/api/connections", {
    name: "QC provider",
    provider: "custom",
    baseUrl: `http://${HOST}:${provider.port}/v1`,
    apiKey: "qc-not-a-key",
    model: "qc-model",
  });
  assert.equal(connection.status, 200, js(connection.json));
  const character = await api(page, "POST", "/api/characters", { data: { name: "Ada" } });
  assert.equal(character.status, 200, js(character.json));
  connectionId = connection.json.id;
  adaId = character.json.id;
  chatId = await makeChat("QC chat");
  await page.run("localStorage.removeItem('marinara-active-chat-id'), true");
});

await part("cold start", "a cold start with data: the process anew", async () => {
  assert.ok(await click(page, "Skip tutorial"), "the first start shows the tutorial");
  await waitFor("the question after the tutorial", () => answerNo(page));
  // As a person leaves: the app goes to the background, and its process ends later.
  adb("shell", "input", "keyevent", "KEYCODE_HOME");
  await sleep(6_000);
  page.close();
  adb("shell", "am", "force-stop", PACKAGE);
  startApp("--es", "core", "interface");
  forwardDriver();
  page = await attach(`${INTERFACE}/`);
  const drawn = await homeDrawn(page);
  const now = await ready();
  const { toElapsed } = await clocks();
  report.coldStart = {
    processToHomeMs: Math.round(drawn + toElapsed - now.processStartedAt),
    intentToHomeMs: Math.round(drawn + toElapsed - now.startedAt),
    intentToCoreReadyMs: now.readyAt - now.startedAt,
    pageToHomeMs: Math.round(drawn - (await page.run("performance.timeOrigin"))),
    ...(await startRequests(page)),
  };
  screenshot("2-home-cold-start");
  note(JSON.stringify(report.coldStart));
  const secret = await secretCookie(page);
  assert.ok(secret && secret.value !== firstSecret, "a new process has a new secret");
  soft(!(await click(page, "Skip tutorial")), "the client's settings outlived the process");
});

await part(
  "warm start",
  "leaving for the connect screen, and a warm start: the core runs, the interface opens again",
  async () => {
    startApp("-a", `${PACKAGE}.CHANGE_SERVER`);
    await waitFor("the connect screen", () => page.run(`location.origin === ${js(APP_ORIGIN)}`));
    assert.equal(await secretCookie(page), undefined, "the secret has left the web view with the interface");
    assert.equal((await state()).interface, null);
    await sleep(2_000);
    const { toElapsed } = await clocks();
    const entries = (await state()).events.length;
    startApp("--es", "core", "interface");
    const drawn = await waitFor("the interface's Home", async () => {
      if ((await page.run("location.origin")) !== INTERFACE) return false;
      return page.run("window.qcHome");
    });
    const now = await state();
    assert.ok(
      !now.events.slice(entries).some((/** @type {{ event: string }} */ event) => event.event === "start"),
      "the core that ran went on",
    );
    report.warmStart = {
      intentToHomeMs: Math.round(drawn + toElapsed - now.interfaceAt),
      pageToHomeMs: Math.round(drawn - (await page.run("performance.timeOrigin"))),
      historyLength: await page.run("history.length"),
      ...(await startRequests(page)),
    };
    note(JSON.stringify(report.warmStart));
  },
);

await part("idle", "Home with nothing happening", async () => {
  await sleep(5_000);
  await closeWelcomes(page);
  await click(page, "Close chats");
  await sleep(1_000);
  screenshot("3-home-idle");
  report.idle = {
    animations:
      await page.run(`[...new Set(document.getAnimations().filter((one) => one.playState === "running").map((one) =>
      (one.animationName ?? one.constructor.name) + " on " + (one.effect?.target?.className?.toString().slice(0, 80) ?? "")))]`),
    serviceWorkers: await page.run("navigator.serviceWorker.getRegistrations().then((all) => all.length)"),
  };
  // DevTools away: its own traffic is not the app's.
  page.close();
  // The client's decorative loops rest after 30 seconds without input (IDLE_REST_MS in packages/client/src/App.tsx).
  await sleep(40_000);
  report.idle.memory = memory();
  const app = pidOf();
  const drawing = renderers().map((process) => process.pid);
  const pids = [app, ...drawing];
  const [before, framesBefore] = [pids.map(processorTime), frames()];
  const started = Date.now();
  await sleep(60_000);
  const after = pids.map(processorTime);
  const seconds = (Date.now() - started) / 1000;
  const used = pids.map((_, index) => usedBetween(before[index] ?? new Map(), after[index] ?? new Map()));
  report.idle.minute = {
    seconds: round(seconds),
    app: used[0],
    renderer: used.slice(1),
    framesDrawn: frames() - framesBefore,
    percentOfOneCore: round(used.reduce((sum, one) => sum + one.ms, 0) / (seconds * 10)),
  };
  note(JSON.stringify(report.idle));
  page = await attach(`${INTERFACE}/`);
});

// On the core's sockets a request does not wait for the UI thread, which draws the page; on the web view's listeners each
// of its messages does (emulator-channels.mjs).
await part("turning", "the same Home still, then with something turning on it: a request to the core", async () => {
  const sample = async () => {
    const { result, frameMs } = await whileDrawing(async () => ({
      health: await driver({ cmd: "bench", path: "/api/health", count: 20, headers: [["accept", "application/json"]] }),
      posts: await driver({ cmd: "posts", ms: 3_000 }),
    }));
    return { frameMs, requestMs: spread(result.health.times), messageToUiThreadMs: spread(result.posts.waits) };
  };
  const still = await sample();
  await turn(page, true);
  const turning = await sample();
  await turn(page, false);
  const { roads } = await state();
  report.turning = { still, turning, roads };
  note(JSON.stringify(report.turning));
  assert.deepEqual([roads.relay, roads.files], [ROAD, ROAD], "the roads the core's channels took");
});

await part("chat", "in the client: a chat whose reply streams in from the provider", async () => {
  await page.run(`localStorage.setItem("marinara-active-chat-id", ${js(chatId)}), true`);
  await page.send("Page.reload");
  await waitFor("the chat's message box", () => page.run(`Boolean(${MESSAGE_BOX}?.offsetParent)`));
  await closeWelcomes(page);
  await page.run(`${MESSAGE_BOX}.focus(), true`);
  await page.send("Input.insertText", { text: "Hi Ada [pieces]" });
  report.clientReply = await replyOnScreen(page);
  screenshot("4-chat-reply");
  note(`the reply grew on screen in ${report.clientReply.statesOnScreen} steps over ${report.clientReply.overMs} ms`);
  soft(
    report.clientReply.statesOnScreen >= 15 && report.clientReply.overMs >= 3_000,
    "the reply streamed in on screen",
  );
});

await part("streams", "a reply's pieces as they reach the page: 20, sent 200 ms apart", async () => {
  await page.run(STREAM);
  const one = await makeChat("QC stream");
  const framesBefore = frames();
  const stream = await page.run(`qcStream(${js(one)}, "[pieces]")`);
  assert.equal(arrived(stream), 20, js(stream));
  report.stream = {
    firstPieceAfterSendingItMs: round(delays(stream, offset)[0] ?? NaN),
    delayMs: spread(delays(stream, offset)),
    gapMs: spread(gaps(stream)),
    gapsMs: gaps(stream),
    askedToFirstPieceMs: stream.pieces[0].at - stream.started,
    framesDrawn: frames() - framesBefore,
    overMs: stream.ended - stream.started,
  };
  note(JSON.stringify(report.stream));
});

// The app tells the page's script that the person is away and back (engine_page.js), beside the engine's own events.
await part("away", "a reply with the app behind Home, and back: the page's scripts hear of each once", async () => {
  const chat = await makeChat("QC away");
  const calls = provider.calls.length;
  await page.run(`(() => {
    window.qcSight = [document.visibilityState];
    document.addEventListener("visibilitychange", () => qcSight.push(document.visibilityState));
    window.qcAway = qcStream(${js(chat)}, "away [for 8]");
  })(), true`);
  const call = await waitFor("the provider's call", () => provider.calls[calls], 30_000, 50);
  await waitFor("the reply's first pieces", () => call.sent.length > 2, 10_000, 50);
  /** The page has heard of `last`, and of nothing more a second later. @param {string[]} before @param {string} last */
  const hears = async (before, last) => {
    await waitFor(`the page to hear that it is ${last}`, () => page.run(`qcSight.length > ${before.length}`), 30_000);
    await sleep(1_000);
    assert.deepEqual(await page.run("[...qcSight, document.hidden]"), [...before, last, last === "hidden"]);
  };
  adb("shell", "input", "keyevent", "KEYCODE_HOME");
  await hears(["visible"], "hidden");
  startApp();
  await hears(["visible", "hidden"], "visible");
  await page.run("qcAway.then(() => true)");
});

const ADAS = { title: "New message from Ada", text: "Open Marinara to read it.", tag: `marinara-chat-${chatId}` };
await part(
  "notifications",
  "a reply that is ready: Android's question, the app in front, and off the screen",
  async () => {
    await openReplySwitch(page);
    await sleep(1_000);
    assert.equal(asked(), false, "nothing has asked yet");
    const before = await replySwitch(page);
    assert.deepEqual([before.on, before.permission], [false, ASKS_TO_NOTIFY ? "default" : "granted"]);
    await tapReplySwitch(page);
    if (ASKS_TO_NOTIFY) {
      await waitFor("Android's question", asked, 20_000);
      screenshot("notifications-question");
      await answerQuestion(true);
    }
    await waitFor("the client to say that they are on", async () =>
      (await replySwitch(page)).notices.some((/** @type {string} */ one) => one.includes(NOTIFICATION_TEXTS.on)),
    );
    const after = await replySwitch(page);
    assert.deepEqual([after.on, after.permission], [true, "granted"]);
    screenshot("notifications-switch");
    await click(page, "Close panel");
    await page.run(`(() => {
    window.qcStays = true;
    const look = () => document.visibilityState + (document.hasFocus() ? ", with the focus" : ", without the focus");
    window.qcLooks = [look()];
    setInterval(() => { if (qcLooks.at(-1) !== look()) qcLooks.push(look()); }, 200);
  })(), true`);

    // In front the client asks for none. The app shows none either when a page asks.
    await (
      await sendMessage(page, provider, "in front [for 2]")
    )();
    await page.run(`MarinaraAndroid.showNotification("In front", "line", "qc-front"), true`);
    await sleep(1_000);
    assert.deepEqual(replyNotifications(), [], "none with the app in front");

    const behindHome = await sendMessage(page, provider, "behind Home [for 6]");
    adb("shell", "input", "keyevent", "KEYCODE_HOME");
    await behindHome();
    assert.deepEqual(replyNotifications(), [ADAS], "one for the reply that ended behind Home");
    adb("shell", "cmd", "statusbar", "expand-notifications");
    await waitFor("the notification on the screen", () => screenTree().includes(ADAS.title), 20_000);
    await sleep(1_000);
    screenshot("notification");
    await tapView(ADAS.title, "text");
    await waitFor("the app in front after a tap on it", () => inFront(PACKAGE), 20_000);
    assert.equal(await page.run("window.qcStays"), true, "the page is where it was");
    await waitFor("Android to take the notification away", () => replyNotifications().length === 0, 10_000);

    const locked = await sendMessage(page, provider, "behind the lock [for 6]");
    adb("shell", "input", "keyevent", "KEYCODE_SLEEP");
    try {
      await locked();
      assert.deepEqual(replyNotifications(), [ADAS], "one for the reply that ended with the screen off");
      // The page asks for more than the app gives: a text of its own, a long title over two lines, one tag three times, and
      // more than ten notifications in a minute.
      await page.run(`(() => {
      for (let index = 0; index < 20; index += 1) {
        const title = "Two\\nlines\\u202e" + "x".repeat(200);
        MarinaraAndroid.showNotification(title, "What the message says", "qc-" + Math.max(index, 2));
      }
    })(), true`);
      await sleep(3_000);
      const most = replyNotifications();
      note(js(most.map((one) => one.tag)));
      assert.equal(most.filter((one) => one.tag === "qc-2").length, 1, "the same tag has one place");
      assert.ok(most.length > 2 && most.length <= 8, "and of twenty there are a few");
      assert.ok(
        most.every((one) => one.text === ADAS.text),
        "the app writes the line itself",
      );
      assert.equal(most.find((one) => one.tag === "qc-2")?.title, `Two lines ${"x".repeat(200)}`.slice(0, 100));
    } finally {
      adb("shell", "input", "keyevent", "KEYCODE_WAKEUP");
      adb("shell", "wm", "dismiss-keyguard");
    }
    startApp();
    await waitFor("the app in front again", () => inFront(PACKAGE), 20_000);
    report.notifications = { asks: ASKS_TO_NOTIFY, looks: await page.run("qcLooks") };
    note(js(report.notifications));
  },
);

await part("two streams", "two replies at once, and other requests between", async () => {
  report.twoStreams = await twoStreams(page, await makeChat("QC stream A"), await makeChat("QC stream B"));
  note(JSON.stringify(report.twoStreams));
  assert.deepEqual(report.twoStreams.pieces, [20, 20]);
  soft(report.twoStreams.otherRequests.count >= 20, "other requests were answered while two replies streamed");
});

await part("20 MiB", "20 MiB up and down", async () => {
  const big = await makeChat("Twenty MiB");
  report.twentyMiB = { ...(await twentyMiB(page, big)), relay: await driver({ cmd: "stats" }) };
  note(JSON.stringify(report.twentyMiB));
  assert.equal((await api(page, "DELETE", `/api/chats/${big}?force=true`)).status, 204);
});

await part("avatar", "in the client: a picture goes up as Ada's avatar, and comes back", async () => {
  const bytes = await avatar(page, adaId);
  await sleep(1_500);
  screenshot("5-avatar");
  note(`${bytes} bytes up and back`);
});

await part(
  "saves",
  "in the client: a backup through its link that works once, and a profile as a ZIP and as JSON, saved to Downloads",
  async () => {
    const place = await page.run("location.href");
    // Without the sockets every file the core reads or writes passes through the app's UI thread. CI's emulator draws a
    // frame in 100 ms and more on its processor and holds that thread meanwhile, so the button's spinner would make a
    // backup take minutes, and stands still for it. With them it turns, and so does something else, however short a time
    // the backup takes.
    if (SOCKETS) await turn(page, true);
    else {
      await page.run(`(() => {
        const still = document.createElement("style");
        still.id = "qc-still";
        still.textContent = "* { animation: none !important; }";
        document.head.append(still);
        return true;
      })()`);
    }
    await clickThrough(page, "More", "Settings", "Data", "Backup & restore", "Download backup");
    const asked = Date.now();
    const { result: backup, frameMs } = await whileDrawing(() => savedFile(/^marinara-backup-.*\.zip$/));
    const savedAfterMs = Math.round(backup.writtenAt - asked);
    assert.equal(backup.bytes.subarray(0, 4).toString("latin1"), "PK\x03\x04", "the backup is a ZIP");
    const path = join(out, "backup.zip");
    writeFileSync(path, backup.bytes);
    const listed = execFileSync("unzip", ["-Z1", path], { maxBuffer: 64e6 }).toString().split("\n").length;
    rmBackup(path);
    assert.equal(await page.run("location.href"), place, "the interface stays where it was");
    // With the game assets the Engine ships, a profile is above the size for JSON (APP_SETTINGS in core/core-page.mjs), so
    // the client offers a ZIP. Without them it leaves as JSON, and the ZIP held all of that. The core lists its files as
    // it starts, and copies the assets there only once.
    await clickThrough(page, "Export profile", "Marinara native", "Export ZIP");
    const zip = await savedFile(/^marinara-profile.*\.zip$/);
    const find = `run-as ${PACKAGE} find files/engine/data/game-assets -type f`;
    const gameAssets = adb("shell", find).split(/\r?\n/);
    const before = (await state()).startedAt;
    adb("shell", `${find} ! -name '.*' -delete`);
    startApp("--es", "core", "restart");
    await ready(before + 1);
    await clickThrough(page, "Export profile", "Marinara native");
    const json = await savedFile(/^marinara-profile.*\.json$/);
    const [large, small] = [profileIn(zip.bytes), profileIn(json.bytes)];
    assert.ok(js(small.tables.characters).includes("Ada"), "the profile has Ada");
    assert.ok(/p19@\d+;/.test(js(small.tables.messages)), "and her chat");
    assert.deepEqual(unlike(large.tables, small.tables), [], "tables that differ between the ZIP and the JSON");
    const isGameAsset = (/** @type {string} */ path) => path.startsWith("game-assets/");
    const others = unlike(large.files, small.files).filter((path) => !isGameAsset(path));
    assert.deepEqual(others, [], "other files that differ between the ZIP and the JSON");
    const zipped = Object.keys(large.files).filter(isGameAsset);
    assert.deepEqual(
      zipped.map((path) => `files/engine/data/${path}`).sort(),
      gameAssets.sort(),
      "the ZIP's game assets",
    );
    if (SOCKETS) await turn(page, false);
    else await page.run(`document.getElementById("qc-still").remove(), true`);
    report.saves = {
      backup: {
        name: backup.file,
        bytes: backup.bytes.length,
        entries: listed,
        spinner: SOCKETS ? "turning" : "still",
        frameMs,
        savedAfterMs,
      },
      profile: {
        zip: { name: zip.file, bytes: zip.bytes.length, gameAssets: zipped.length },
        json: { name: json.file, bytes: json.bytes.length, files: Object.keys(small.files).length },
      },
    };
    note(JSON.stringify(report.saves));
  },
);

/** @param {string} path */
function rmBackup(path) {
  execFileSync("rm", ["-f", path]);
}

/**
 * A profile ZIP written by the Engine a computer runs, with a little of what a person has. It runs from this
 * repository's build, on a folder of its own, and ends before this answers.
 */
async function profileOfComputer() {
  const root = resolve(import.meta.dirname, "../..");
  assert.ok(existsSync(join(root, "packages/server/dist/index.js")), "pnpm build at the root comes first");
  const data = resolve(out, "computer");
  rmSync(data, { recursive: true, force: true });
  mkdirSync(join(data, "fonts"), { recursive: true });
  writeFileSync(join(data, "fonts", "Made Up.ttf"), "not a font, and copied as it is");
  const engine = spawn(process.execPath, ["packages/server/dist/index.js"], {
    cwd: root,
    stdio: ["ignore", "ignore", "ignore", "ipc"],
    env: {
      PATH: process.env.PATH,
      HOME: data,
      DATA_DIR: data,
      // Its own, as the checkout's .env may name another storage folder.
      MARINARA_ENV_FILE: join(data, ".env"),
      HOST: "127.0.0.1",
      PORT: String(ENGINE_PORT),
      NODE_ENV: "production",
      AUTO_OPEN_BROWSER: "false",
    },
  });
  const ended = once(engine, "exit");
  try {
    const origin = `http://127.0.0.1:${ENGINE_PORT}`;
    // Its own word that it listens: what answers at the port may be another Engine, with a person's data in it.
    await Promise.race([
      once(engine, "message", { signal: AbortSignal.timeout(120_000) }),
      ended.then(([code]) => assert.fail(`the computer's Engine ended as it started (${code})`)),
    ]);
    /** @param {string} path @param {object | FormData} body @returns {Promise<any>} */
    const post = async (path, body, method = "POST") => {
      const form = body instanceof FormData;
      const answer = await fetch(`${origin}/api${path}`, {
        method,
        headers: { origin, "x-marinara-csrf": "1", ...(form ? {} : { "content-type": "application/json" }) },
        body: form ? body : js(body),
      });
      const text = await answer.text();
      assert.ok(answer.ok, `${path}: ${answer.status} ${text}`);
      return JSON.parse(text);
    };
    const pixel = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );
    const character = await post("/characters", { data: { name: "Bram", description: "äöü 日本語 🌊" } });
    await post(`/characters/${character.id}/avatar`, { avatar: `data:image/png;base64,${pixel.toString("base64")}` });
    const connection = await post("/connections", {
      name: "Computer's provider",
      provider: "custom",
      baseUrl: "http://127.0.0.1:9/v1",
      apiKey: "qc-not-a-key",
      model: "qc-model",
      isDefault: true,
    });
    const chat = await post("/chats", {
      name: "From the computer",
      mode: "roleplay",
      characterIds: [character.id],
      connectionId: connection.id,
    });
    const line = await post(`/chats/${chat.id}/messages`, {
      role: "assistant",
      characterId: character.id,
      content: "The lamp turns. äöü 日本語 🌊",
    });
    await post(`/chats/${chat.id}/messages/${line.id}/swipes`, { content: "The lamp stands still." });
    await post(`/chats/${chat.id}/branch`, { upToMessageId: line.id, branchName: "What if" });
    const picture = new FormData();
    picture.append("file", new Blob([pixel], { type: "image/png" }), "pier.png");
    await post(`/gallery/${chat.id}/upload`, picture);
    const book = await post("/lorebooks", { name: "The pier", characterIds: [character.id] });
    await post(`/lorebooks/${book.id}/entries`, { name: "Lamp", content: "It turns.", keys: ["lamp"] });
    const preset = await post("/prompts", { name: "QC preset" });
    await post(`/prompts/${preset.id}/set-default`, {});
    const settings = await post("/chat-presets", { name: "QC settings", mode: "roleplay" });
    await post(`/chat-presets/${settings.id}/set-active`, {});
    const theme = await post("/themes", { name: "QC theme", css: ":root { --primary: #336699; }" });
    await post("/themes/active", { id: theme.id }, "PUT");
    await post("/custom-tools", {
      name: "qc_hook",
      description: "QC",
      executionType: "webhook",
      webhookUrl: "https://qc.invalid",
    });
    await post("/professor-mari/workspace/instructions", {
      name: "QC",
      content: "QC",
      persistent: true,
      enabled: true,
    });
    // The game assets that the Engine ships are most of a new profile, and the app has them already.
    rmSync(join(data, "game-assets"), { recursive: true, force: true });
    const answer = await fetch(`${origin}/api/backup/export-profile?format=zip`);
    assert.equal(answer.status, 200, "the computer's Engine exports a ZIP");
    return Buffer.from(await answer.arrayBuffer());
  } finally {
    engine.kill();
    await ended;
    rmSync(data, { recursive: true, force: true });
  }
}

/** Something of each thing that profileOfComputer() made, as the profile holds it: a text of its row, or its file's path. */
const MADE = {
  rows: {
    characters: "Bram",
    api_connections: "Computer's provider",
    chats: "What if",
    messages: "The lamp stands still.",
    message_swipes: "The lamp turns.",
    chat_images: ".png",
    lorebooks: "The pier",
    lorebook_entries: "It turns.",
    prompt_presets: "QC preset",
    chat_presets: "QC settings",
    custom_themes: "QC theme",
    custom_tools: "qc_hook",
    mari_instructions: "QC",
  },
  files: [/^fonts\/Made Up\.ttf$/u, /^avatars\/.+\.png$/u, /^gallery\/.+\.png$/u],
};
/** What an import leaves switched off or takes out, by table (services/backup/profile-import-security.ts). */
const LEFT_OFF = {
  api_connections: { profileImportReviewRequired: "true", isDefault: "false" },
  connection_accounts: { profileImportReviewRequired: "true" },
  custom_themes: { isActive: "false" },
  custom_tools: { enabled: "false", webhookUrl: null },
  mari_instructions: { enabled: 0, persistent: 0 },
};

await part("move", "in the client: a profile that a computer's Engine wrote, from Downloads into the app", async () => {
  const name = "profile-of-a-computer.zip";
  writeFileSync(join(out, name), written);
  adb("push", join(out, name), `/sdcard/Download/${name}`);
  rmBackup(join(out, name));
  // As for a file that a browser saved, so that the picker lists it.
  adb("shell", "content call --method scan_volume --uri content://media --arg external_primary");
  await clickThrough(page, "More", "Settings", "Data", "Backup & restore", "Import profile");
  await tapView(name, "text");
  const asked = Date.now();
  await waitFor("the import's question", () =>
    page.run(`(() => {
      const dialog = [...document.querySelectorAll("[role=dialog], [role=alertdialog]")].at(-1);
      const yes = [...(dialog?.querySelectorAll("button") ?? [])].find((one) => one.innerText.trim() === "Import");
      yes?.click();
      return Boolean(yes);
    })()`),
  );
  const said = await waitFor(
    "the import's end",
    () =>
      page.run(`[...document.querySelectorAll("[role=status]")].map((one) => one.innerText)
        .find((text) => /^Profile import (?:complete|failed)/u.test(text))`),
    120_000,
  );
  assert.match(said, /^Profile import complete with warnings/u);
  const tookMs = Date.now() - asked;
  adb("shell", `rm -f '/sdcard/Download/${name}'`);

  const held = profileIn(written);
  // Everything below goes by what the profile holds, and would pass over what is missing there.
  for (const [table, text] of Object.entries(MADE.rows)) {
    assert.ok(js(held.tables[table] ?? []).includes(text), `the profile has the computer's ${table}: ${text}`);
  }
  for (const path of MADE.files) {
    assert.ok(
      Object.keys(held.files).some((one) => path.test(one)),
      `the profile has the computer's file ${path}`,
    );
  }
  const folder = join(out, "phone");
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  // exec-out puts what a command says about errors into its data. The Engine may rename a file just then, and tar's word
  // on the missing name would break the archive.
  const data = `run-as ${PACKAGE} tar -c -C files/engine/data --exclude backups --exclude game-assets . 2>/dev/null`;
  execFileSync("tar", ["-x", "-C", folder], {
    input: execFileSync(ADB, ["exec-out", data], { maxBuffer: 256e6, stdio: ["ignore", "pipe", "ignore"] }),
  });
  try {
    /** @param {string} table @returns {any[]} */
    const rowsOf = (table) =>
      globSync(join(folder, "storage/tables", table, "**/*.json")).flatMap((file) =>
        JSON.parse(readFileSync(file, "utf8")),
      );
    /** @type {string[]} */
    const wrong = [];
    let rows = 0;
    for (const [table, from] of Object.entries(held.tables)) {
      const here = new Map(rowsOf(table).map((row) => [row.id ?? row.key, row]));
      for (const row of from) {
        rows += 1;
        const id = row.id ?? row.key;
        const expected = { ...row, .../** @type {Record<string, object>} */ (LEFT_OFF)[table] };
        // The computer's copy of the preset that the Engine ships becomes a preset of the person's own.
        if (table === "prompt_presets" && row.systemKey) expected.systemKey = "";
        const got = here.get(id);
        const other = Object.keys(expected).filter((key) => js(expected[key] ?? null) !== js(got?.[key] ?? null));
        if (other.length > 0) wrong.push(`${table} ${id}: ${got ? other.join(", ") : "is not there"}`);
      }
    }
    for (const [path, data] of Object.entries(held.files)) {
      const file = join(folder, path);
      if (!existsSync(file) || readFileSync(file).toString("base64") !== data) wrong.push(path);
    }
    assert.deepEqual(wrong, [], "what differs between the computer's profile and the app's folder");
    // Those rows kept their marks, so a mark on nothing else means that the app's own preset and settings profiles gave
    // theirs up (#11559).
    const starred = rowsOf("prompt_presets").filter((row) => row.isDefault === "true");
    assert.deepEqual(
      starred.map((row) => row.name),
      ["QC preset"],
      "the default preset is the computer's",
    );
    for (const mark of ["isDefault", "isActive"]) {
      const marked = (/** @type {any[]} */ all) => all.flatMap((row) => (row[mark] === "true" ? [row.id] : [])).sort();
      const theirs = marked(held.tables.chat_presets);
      assert.ok(theirs.length > 0, `the computer's settings profiles: ${mark}`);
      assert.deepEqual(marked(rowsOf("chat_presets")), theirs, `the settings profiles are the computer's: ${mark}`);
    }
    report.move = { bytes: written.length, rows, files: Object.keys(held.files).length, tookMs };
    note(JSON.stringify(report.move));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

await part("the app around the page", "the bars' colours, the microphone, a link to another site, Back", async () => {
  soft(logged("The Engine page is dark") >= 1, "the page told the app that it is dark");
  await page.run(
    `document.querySelector("meta[name=theme-color]").content = document.body.style.background = "#ffffff", true`,
  );
  await waitFor("the app to hear that the page is light", () => logged("The Engine page is light") >= 1, 15_000);
  const microphone = await page.run(`Promise.race([
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => (stream.getTracks().forEach((one) => one.stop()), "allowed"), (error) => error.name),
    new Promise((resolve) => setTimeout(resolve, 15000, "no answer")),
  ])`);
  // An emulator without a sound device answers NotFoundError or NotReadableError once the app has said yes.
  soft(
    microphone !== "NotAllowedError" && microphone !== "no answer",
    `the interface may use the microphone (${microphone})`,
  );
  const place = await page.run("location.href");
  await page.run(`location.href = ${js(`${SITE}/outside`)}, true`);
  await waitFor("the browser in front", () => inFront("com.android.chrome"), 30_000);
  adb("shell", "am", "force-stop", "com.android.chrome");
  startApp();
  await waitFor("the app back in front", () => inFront(PACKAGE), 30_000);
  assert.equal(await page.run("location.href"), place, "the interface stayed");
  const secret = (await secretCookie(page))?.value;
  let backs = 0;
  for (; inFront(PACKAGE) && backs < 15; backs += 1) {
    assert.equal(await page.run("location.origin"), INTERFACE, "Back never leads to the connect screen");
    adb("shell", "input", "keyevent", "KEYCODE_BACK");
    await sleep(2_500);
  }
  soft(!inFront(PACKAGE), "Back leaves the app at the end of the interface's history");
  // An activity that adb started, rather than the launcher, ends there and the core with it, but the process stays: the
  // server is still open, at the same address and with the same secret.
  const app = pidOf();
  page.close();
  startApp("--es", "core", "interface");
  await waitFor("the app back in front", () => inFront(PACKAGE), 30_000);
  assert.equal(pidOf(), app, "the process stayed");
  page = await attach(`${INTERFACE}/`);
  await homeDrawn(page);
  assert.equal((await secretCookie(page))?.value, secret, "the process has one secret");
  report.around = { microphone, backs };
  note(`microphone: ${microphone}; the link opened in the browser; Back ${backs} times left the app`);
});

await part("YouTube", "YouTube's player names the app, and its messages come and go", async () => {
  // DevTools plays YouTube: a player that says what it was told and what it hears.
  const app = `https://${PACKAGE}`;
  const player = `<script>
    const to = new URLSearchParams(location.search).get("origin");
    parent.postMessage(document.referrer, to);
    onmessage = ({ data, origin }) => parent.postMessage(data + " from " + origin, to);
  </script>`;
  /** @type {Array<{ url: string, headers: Record<string, string> }>} */
  const asked = [];
  page.on(({ method, params }) => {
    if (method !== "Fetch.requestPaused" || !params.request.url.startsWith("https://www.youtube.com/")) return;
    asked.push(params.request);
    void page
      .send("Fetch.fulfillRequest", {
        requestId: params.requestId,
        responseCode: 200,
        responseHeaders: [{ name: "Content-Type", value: "text/html" }],
        body: Buffer.from(player).toString("base64"),
      })
      .catch(() => {});
  });
  await page.send("Fetch.enable", { patterns: [{ urlPattern: "https://www.youtube.com/*" }] });
  // The frame as YouTubePlayer.tsx makes it.
  const heard = await page.run(`new Promise((resolve) => {
    const frame = document.createElement("iframe");
    const heard = [];
    addEventListener("message", ({ source, origin, data }) => {
      if (source !== frame.contentWindow) return;
      heard.push([data, origin]);
      if (heard.length === 1) return source.postMessage("play", origin);
      frame.remove();
      resolve(heard);
    });
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.src = ${js(`${app}/embed/?rel=0&origin=${encodeURIComponent(app)}`)};
    document.body.append(frame);
    setTimeout(resolve, 20_000, heard);
  })`);
  await page.send("Fetch.disable");
  report.youTube = { asked: asked.map(({ url, headers }) => ({ url, referer: headers.Referer })), heard };
  note(js(report.youTube));
  assert.deepEqual(report.youTube, {
    asked: [{ url: `https://www.youtube.com/embed/?rel=0&origin=${encodeURIComponent(app)}`, referer: `${app}/` }],
    heard: [
      [`${app}/`, app],
      [`play from ${app}`, app],
    ],
  });
});

await part("guards", "the guards: who the server answers", async () => {
  adb("forward", `tcp:${RAW_PORT}`, `tcp:${new URL(INTERFACE).port}`);
  const here = new URL(INTERFACE).host;
  const secret = await secretCookie(page);
  assert.ok(secret);
  assert.deepEqual([secret.httpOnly, secret.sameSite, secret.session], [true, "Strict", true]);
  assert.ok(!(await page.run("document.cookie")).includes(SECRET), "no script of the page reads the secret");
  const cookie = `Cookie: ${SECRET}=${secret.value}\r\n`;
  const get = (/** @type {string} */ headers, path = "/api/health") =>
    raw(`GET ${path} HTTP/1.1\r\n${headers}Connection: close\r\n\r\n`);
  const allowed = await get(`Host: ${here}\r\n${cookie}`);
  assert.match(allowed, /^HTTP\/1\.1 200 [\s\S]*"status":"ok"/, "with the secret and the exact Host it answers");
  const refusedEmpty = "HTTP/1.1 403 Refused\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
  const wrong = {
    "no secret": `Host: ${here}\r\n`,
    "a wrong secret": `Host: ${here}\r\nCookie: ${SECRET}=${"0".repeat(64)}\r\n`,
    "the first process's secret": `Host: ${here}\r\nCookie: ${SECRET}=${firstSecret}\r\n`,
    "the Host localhost": `Host: localhost:${new URL(INTERFACE).port}\r\n${cookie}`,
    "a Host without the port": `Host: 127.0.0.1\r\n${cookie}`,
    "a name a site points here": `Host: evil.example:${new URL(INTERFACE).port}\r\n${cookie}`,
    "two Hosts": `Host: ${here}\r\nHost: ${here}\r\n${cookie}`,
    "no Host": cookie,
  };
  for (const [what, headers] of Object.entries(wrong)) assert.equal(await get(headers), refusedEmpty, what);
  assert.equal(await raw("hello\r\n\r\n"), refusedEmpty, "what is not HTTP");
  report.guards = { emptyRefusals: [...Object.keys(wrong), "what is not HTTP"] };
  note(`an empty 403 each: ${report.guards.emptyRefusals.join(", ")}`);

  // A changing request that has the secret but says it comes from another origin's page: the core's own check.
  const before = (await api(page, "GET", "/api/lorebooks")).json.length;
  const body = js({ name: "From another origin" });
  const forged = await raw(
    `POST /api/lorebooks HTTP/1.1\r\nHost: ${here}\r\n${cookie}Origin: https://evil.example\r\nSec-Fetch-Site: cross-site\r\n` +
      `Content-Type: application/json\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n${body}`,
  );
  assert.match(forged, /^HTTP\/1\.1 403 [\s\S]*CSRF_CROSS_SITE/, "the core sees the Origin the server received");
  assert.equal((await api(page, "GET", "/api/lorebooks")).json.length, before);

  const port = Number(new URL(INTERFACE).port).toString(16).toUpperCase().padStart(4, "0");
  const listening = adb("shell", "cat /proc/net/tcp /proc/net/tcp6")
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter((fields) => fields[3] === "0A" && fields[1]?.endsWith(`:${port}`))
    .map((fields) => fields[1]);
  // Android opens the socket as IPv6 and binds it to 127.0.0.1 written as an IPv6 address.
  assert.deepEqual(
    listening,
    [`0000000000000000FFFF00000100007F:${port}`],
    "the server listens on 127.0.0.1 and nowhere else",
  );
  adb("forward", "--remove", `tcp:${RAW_PORT}`);
});

await part(
  "ports",
  "the guards: no request of the page reaches another port of this device, and no other origin's frame gets in",
  async () => {
    adb("reverse", `tcp:${OTHER_PORT}`, `tcp:${otherHostPort}`);
    adb("forward", `tcp:${RAW_PORT}`, `tcp:${OTHER_PORT}`);
    assert.match(await raw("GET /control HTTP/1.0\r\n\r\n"), /other$/, "the other port answers on the device");
    adb("forward", "--remove", `tcp:${RAW_PORT}`);
    assert.deepEqual(otherPort.seen.splice(0), ["GET /control"]);
    const elsewhere = [
      `127.0.0.1:${OTHER_PORT}`,
      `localhost:${OTHER_PORT}`,
      `127.0.0.2:${OTHER_PORT}`,
      `[::1]:${OTHER_PORT}`,
    ];
    // Every way a page has to ask: its answers do not matter, only what arrives.
    const tryAll = `(async () => {
    const soon = (work) => Promise.race([work, new Promise((resolve) => setTimeout(resolve, 3000, "quiet"))]);
    const element = (name, set) => soon(new Promise((resolve) => {
      const one = document.createElement(name);
      one.onload = () => resolve("loaded");
      one.onerror = () => resolve("refused");
      set(one);
      document.body.append(one);
    }));
    const found = {};
    for (const host of ${js(elsewhere)}) {
      const at = "http://" + host;
      found[host] = {
        fetch: await soon(fetch(at + "/fetch", { mode: "no-cors", credentials: "include" }).then((answer) => answer.type, () => "refused")),
        post: await soon(fetch(at + "/post", { method: "POST", mode: "no-cors", credentials: "include", body: "x" }).then((answer) => answer.type, () => "refused")),
        beacon: navigator.sendBeacon(at + "/beacon", "x"),
        image: await element("img", (one) => (one.src = at + "/image")),
        script: await element("script", (one) => (one.src = at + "/script")),
        style: await element("link", (one) => { one.rel = "stylesheet"; one.href = at + "/style"; }),
        frame: await element("iframe", (one) => (one.src = at + "/frame")),
      };
    }
    return found;
  })()`;
    const socket = `Promise.race([new Promise((resolve) => {
    let one;
    try { one = new WebSocket("ws://127.0.0.1:${OTHER_PORT}/socket"); } catch { return resolve("refused"); }
    one.onopen = () => resolve("open");
    one.onerror = () => resolve("failed");
  }), new Promise((resolve) => setTimeout(resolve, 3000, "quiet"))])`;
    // An https site that sends the page on to the other port. DevTools plays the site: it needs no certificate.
    const redirects = `(async () => {
    const image = new Image();
    const soon = (work) => Promise.race([work, new Promise((resolve) => setTimeout(resolve, 3000, "quiet"))]);
    return {
      fetch: await soon(fetch("https://redirect.invalid/fetch", { mode: "no-cors", credentials: "include" }).then((answer) => answer.type, () => "refused")),
      image: await soon(new Promise((resolve) => { image.onload = () => resolve("loaded"); image.onerror = () => resolve("refused"); image.src = "https://redirect.invalid/image"; })),
    };
  })()`;
    await page.send("Fetch.enable", { patterns: [{ urlPattern: "https://redirect.invalid/*" }] });
    page.on((message) => {
      if (message.method !== "Fetch.requestPaused") return;
      void page
        .send("Fetch.fulfillRequest", {
          requestId: message.params.requestId,
          responseCode: 302,
          responseHeaders: [
            {
              name: "Location",
              value: `http://127.0.0.1:${OTHER_PORT}/redirected${new URL(message.params.request.url).pathname}`,
            },
          ],
        })
        .catch(() => {});
    });

    await page.run(tryAll);
    await page.run(socket);
    await page.run(redirects);
    await sleep(1_000);
    const withPolicy = otherPort.seen.splice(0);

    // Again without the page's content security policy: the app's own refusals alone, then what only the policy stops.
    await page.send("Page.setBypassCSP", { enabled: true });
    // The old page still answers for a moment, and its Home must not count: it has the policy.
    await page.run("window.qcHome = null");
    await page.send("Page.reload");
    await homeDrawn(page);
    await page.run(tryAll);
    await sleep(1_000);
    const byTheApp = otherPort.seen.splice(0);
    await page.run(socket);
    await page.run(redirects);
    await sleep(1_000);
    const onlyThePolicy = otherPort.seen.splice(0);
    Object.assign(report.guards, { otherPort: { withPolicy, byTheApp, onlyThePolicy } });
    note(
      `the other port saw ${withPolicy.length} requests; ${byTheApp.length} with the page's policy off; ` +
        `a WebSocket and a redirect, which only the policy stops: ${onlyThePolicy.join(", ") || "nothing"}`,
    );
    assert.deepEqual(withPolicy, [], "no request reached another port of this device");
    assert.deepEqual(byTheApp, [], "the app's refusals stop every element and fetch on their own");

    // A frame of another site inside the interface (only possible with the policy off).
    // Each request's address and the status the server gave it, which DevTools tells also of an answer the frame may not
    // have.
    /** @type {Map<string, string>} */
    const addresses = new Map();
    /** @type {Map<string, number>} */
    const statuses = new Map();
    /** @type {string[]} */
    const withheld = [];
    page.on(({ method, params }) => {
      if (method === "Network.requestWillBeSent") addresses.set(params.requestId, params.request.url);
      else if (method === "Network.responseReceivedExtraInfo") statuses.set(params.requestId, params.statusCode);
      else if (method === "Network.requestWillBeSentExtraInfo") {
        for (const one of params.associatedCookies ?? []) {
          if (one.cookie.name === SECRET && one.blockedReasons.length) withheld.push(...one.blockedReasons);
        }
      }
    });
    await page.run(`new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.onload = () => resolve(true);
    frame.src = ${js(`${SITE}/other-origin`)};
    document.body.append(frame);
  })`);
    const books = (await api(page, "GET", "/api/lorebooks")).json.length;
    const inFrame = await page.inFrame(
      `${SITE}/other-origin`,
      `(async () => {
      const tries = {};
      tries.get = await fetch(${js(`${INTERFACE}/api/health?from-frame`)}, { mode: "no-cors", credentials: "include" }).then((answer) => answer.type, () => "failed");
      tries.read = await fetch(${js(`${INTERFACE}/api/health?read-from-frame`)}, { credentials: "include" }).then((answer) => answer.status, () => "failed");
      tries.post = await fetch(${js(`${INTERFACE}/api/lorebooks?from-frame`)}, { method: "POST", mode: "no-cors", credentials: "include", body: ${js(js({ name: "From a frame" }))} }).then((answer) => answer.type, () => "failed");
      tries.channels = ["marinaraAppChannel", "MarinaraAndroid", "marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp", "Capacitor", "androidBridge"].filter((name) => name in window);
      return tries;
    })()`,
    );
    await sleep(1_000);
    const seen = [...addresses]
      .filter(([, url]) => url.includes("from-frame"))
      .map(([id, url]) => ({ url: url.replace(INTERFACE, ""), status: statuses.get(id) }));
    report.guards.otherOriginFrame = { inFrame, answers: seen, cookieWithheld: [...new Set(withheld)] };
    note(`another origin's frame: ${js(report.guards.otherOriginFrame)}`);
    assert.ok(inFrame, "the other origin's frame loaded");
    assert.ok(seen.length >= 3 && seen.every(({ status }) => status === 403), "every request of the frame got 403");
    assert.deepEqual(inFrame.channels, [], "the frame has no channel of the app's");
    assert.equal((await api(page, "GET", "/api/lorebooks")).json.length, books, "and changed nothing");
    await page.send("Page.setBypassCSP", { enabled: false });
    adb("reverse", "--remove", `tcp:${OTHER_PORT}`);

    const channels = await page.run(`({
    objects: ["marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp", "Capacitor", "androidBridge"].filter((name) => name in window),
  })`);
    assert.deepEqual(channels.objects, [], "the interface has none of the core's channels, and not the app's bridge");
  },
);

await part("renderer", "the renderer ended: the interface comes back on the same address, with its chat", async () => {
  await page.run(`localStorage.setItem("marinara-active-chat-id", ${js(chatId)}), true`);
  const [startedAt, before] = [Date.now(), (await state()).startedAt];
  assert.equal((await driver({ cmd: "killRenderer" })).terminated, true);
  page.close();
  await ready(before + 1);
  page = await attach(`${INTERFACE}/`);
  await waitFor("the chat again", () =>
    page.run(
      `/p19@\\d+;/.test([...document.querySelectorAll(".mari-message-content")].map((one) => one.textContent).join(""))`,
    ),
  );
  report.rendererEnded = { chatBackAfterMs: Date.now() - startedAt };
  await sleep(1_500);
  screenshot("6-after-renderer-ended");
  note(`the chat was back ${report.rendererEnded.chatBackAfterMs} ms later`);
});

await part(
  "another Engine",
  "an activity that ended with the interface open, then an Engine at another port of this phone",
  async () => {
    adb("reverse", `tcp:${OTHER_PORT}`, `tcp:${otherHostPort}`);
    assert.ok(await secretCookie(page));
    page.close();
    for (let backs = 0; inFront(PACKAGE) && backs < 15; backs += 1) {
      adb("shell", "input", "keyevent", "KEYCODE_BACK");
      await sleep(2_500);
    }
    const app = pidOf();
    startApp();
    page = await openPage(`${APP_ORIGIN}/`, DEVTOOLS_PORT);
    assert.equal(pidOf(), app, "the process stayed");
    otherPort.seen.splice(0);
    await sendAddress(page, `127.0.0.1:${OTHER_PORT}`);
    await waitFor("the other Engine's page", () => page.run(`location.port === "${OTHER_PORT}"`), 30_000);
    await sleep(1_000);
    report.guards = { ...report.guards, anotherEngineSaw: otherPort.seen.splice(0) };
    note(`the other port saw ${report.guards.anotherEngineSaw.join(", ")}`);
    assert.ok(report.guards.anotherEngineSaw.includes("GET /"));
    assert.ok(!js(report.guards.anotherEngineSaw).includes("COOKIE"), "it never got the secret");
  },
);

say("what the interface was refused on the way");
const refused = refusedAnswers.filter((one) => one.step !== "ports");
for (const line of new Set(refused.map((one) => `${one.step}: ${one.text}`))) note(line);

startApp("--es", "core", "stop");
await sleep(1_000);
page.close();
adb("shell", "am", "force-stop", PACKAGE);
provider.close();
other.closeAllConnections();
other.close();
report.finished = new Date().toISOString();
save();
if (failures.length) fail();
say("passed");
