// @ts-check
// The Engine's own interface on the core in the Android app (#11270), on an emulator. No npm dependencies. CI runs it
// (.github/workflows/mobile-app.yml) after emulator-core.mjs, which checks the core and its relay without an interface.
//
//   node mobile/scripts/emulator-interface.mjs <debug apk> [--out <dir>]
//
// It opens the interface in the app's debug build (adb shell am start ... --es core interface, src/debug/CoreEntry.java)
// and drives the real client through Chrome DevTools, which debug builds open to adb; a stand-in provider on this
// machine (reached at 10.0.2.2) answers the core's model calls. It checks, in this order:
// - the first start on empty files, a cold start with data, and a warm one with the core running: the time to Home
//   drawn, and how long the client's first API requests waited for a connection;
// - leaving for the connect screen takes the secret out of the web view, and a new process makes a new one;
// - at Home with nothing happening: memory, then the processor time of a minute and what used it;
// - in the client: a chat whose reply streams in from the provider, a picture that goes up and comes back, a backup
//   (the link that works once) and a profile saved to Downloads, the system bars' colours, the microphone, a link to
//   another site, Back;
// - a reply's pieces as they reach the page; two replies at once with other requests between; 20 MiB up and down;
// - the guards: no secret, a wrong Host and their like get an empty 403; the server listens on 127.0.0.1 alone; a
//   request to another port of this device leaves the app from no element, frame, redirect or WebSocket; a frame of
//   another origin gets 403; a changing request from another origin is refused by the core; no channel of the core's;
// - the renderer ended: the interface comes back on the same address with its chat;
// - an activity that ended with the interface open, then an Engine at another port of this phone, which never gets the
//   secret.
// For the emulator's sake alone, the web view draws its tiles on the processor (its GPU rasterization crashed the
// emulator's software GPU seconds after Home) and the screen is halved in each direction with the same page size (a
// frame of Home took 0.6 s at full size). Both are put back at the end. The numbers come from an emulator on a PC
// processor: they compare runs with each other, not a phone's speed.
// It prints a line per check and writes interface.json, the pages' console and screenshots to --out.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { connect } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  adb,
  ADB,
  clockOffset,
  driver,
  forwardDriver,
  HOST,
  memory,
  openPage,
  PACKAGE,
  pidOf,
  ready,
  renderers,
  round,
  sleep,
  spread,
  startApp,
  startProvider,
  state,
  TICKER,
  waitFor,
} from "./emulator-kit.mjs";

const APP_ORIGIN = "https://localhost";
/** Where the interface is unless another app holds the port (InterfaceServer.PORTS). */
const INTERFACE = "http://127.0.0.1:27860";
const SECRET = "marinara_app_interface";
const DEVTOOLS_PORT = 9344;
/** This machine's end of the interface's server, for requests written by hand. */
const RAW_PORT = 9345;
/** A port of the emulator's 127.0.0.1 behind which this machine listens, as another app on the phone would. */
const OTHER_PORT = 46300;
const WEBVIEW_FLAGS = "/data/local/tmp/webview-command-line";
const MIB = 1 << 20;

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
/** @param {unknown} value */
const js = (value) => JSON.stringify(value);

/**
 * In the interface's page from its start: keeps every request's timing, and when the client's Home was drawn (its Home
 * button and text are there, and two frames have gone by).
 */
const WATCH = `(() => {
  if (window !== top || location.origin !== ${js(INTERFACE)} || "qcHome" in window) return;
  performance.setResourceTimingBufferSize(5000);
  window.qcHome = null;
  const look = () => {
    const home = document.querySelector('[aria-label="Home"]');
    if (!home || (document.getElementById("root")?.innerText.trim().length ?? 0) <= 20) return setTimeout(look, 50);
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => { window.qcHome = Date.now(); })));
  };
  look();
})()`;

/** In the interface's page: a reply asked for as the client asks, with when each of its pieces reached the page. */
const STREAM = `window.qcStream = async (chatId, userMessage) => {
  const started = Date.now();
  const answer = await fetch("/api/generate", {
    method: "POST",
    headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
    body: JSON.stringify({ chatId, userMessage }),
  });
  const reader = answer.body.getReader();
  const decoder = new TextDecoder();
  let left = "", text = "";
  const pieces = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const at = Date.now();
    left += decoder.decode(value, { stream: true });
    for (let end; (end = left.indexOf("\\n\\n")) >= 0; left = left.slice(end + 2)) {
      const data = /^data: (.*)$/m.exec(left.slice(0, end))?.[1];
      try {
        const event = JSON.parse(data);
        if (event.type === "token") text += event.data;
      } catch {}
    }
    for (const [, index, sent] of text.matchAll(/p(\\d+)@(\\d+);/g)) pieces[index] ??= { sent: Number(sent), at };
  }
  return { status: answer.status, started, ended: Date.now(), pieces };
}, true`;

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
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
  await page.run(`${WATCH}, true`);
  return page;
}

/** A request of the page's own to the Engine, as JSON. @param {Page} page @param {string} method @param {string} path @param {unknown} [body] */
const api = (page, method, path, body) =>
  page.run(`fetch(${js(path)}, {
    method: ${js(method)},
    headers: { "x-marinara-csrf": "1"${body === undefined ? "" : ', "content-type": "application/json"'} },
    body: ${body === undefined ? "undefined" : js(js(body))},
  }).then(async (answer) => {
    const text = await answer.text();
    try { return { status: answer.status, json: JSON.parse(text) }; } catch { return { status: answer.status, json: text }; }
  })`);

/** Clicks the first control in sight whose name begins with `name`. @param {Page} page @param {string} name */
const click = (page, name) =>
  page.run(`(() => {
    const controls = [...document.querySelectorAll("button, [role=button], [role=menuitem], [role=tab], a")];
    const found = controls.find((control) => control.offsetParent &&
      (control.getAttribute("aria-label") || control.innerText).trim().startsWith(${js(name)}));
    found?.click();
    return Boolean(found);
  })()`);
/** @param {Page} page @param {string[]} names */
async function clickThrough(page, ...names) {
  for (const name of names) await waitFor(`the button ${name}`, () => click(page, name), 30_000);
}

/** Closes what the client shows a person once: the tutorial, then a note about the version or the season. @param {Page} page */
async function closeWelcomes(page) {
  for (let round = 0; round < 3; round += 1) {
    for (const name of ["Skip Tutorial", "Got it"]) await click(page, name);
    await sleep(700);
  }
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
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
 * Taps a view of the app's native layout, found by its resource id, once it shows. Android's own "isn't responding"
 * dialog, which a busy emulator may show for another app, is told to wait first.
 * @param {string} id
 */
async function tapView(id) {
  await waitFor(
    `the view ${id}`,
    () => {
      const xml = adb("shell", "rm -f /sdcard/qc.xml; uiautomator dump /sdcard/qc.xml >/dev/null; cat /sdcard/qc.xml");
      const tap = (/** @type {string} */ name) => {
        const bounds = new RegExp(`resource-id="${name}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`).exec(
          xml,
        );
        if (!bounds) return false;
        const [left = 0, top = 0, right = 0, bottom = 0] = bounds.slice(1).map(Number);
        adb("shell", "input", "tap", String((left + right) >> 1), String((top + bottom) >> 1));
        return true;
      };
      return !tap("android:id/aerr_wait") && tap(id);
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
  screenshot("saved-dialog");
  await tapView("android:id/button2");
  adb("shell", `rm -f '/sdcard/Download/${file}'`);
  return { file, bytes };
}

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

/** How many frames the app has drawn. */
const frames = () => Number(/Total frames rendered: (\d+)/.exec(adb("shell", "dumpsys", "gfxinfo", PACKAGE))?.[1]);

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
say(`installing ${apk}`);
adb("install", "-r", apk);
adb("shell", "pm", "clear", PACKAGE);
// Asked for by the app's own dialog on a phone; the smoke check goes through that dialog.
adb("shell", "pm", "grant", PACKAGE, "android.permission.RECORD_AUDIO");
adb("logcat", "-c");
process.on("exit", () => {
  try {
    const settings = `wm size reset; wm density reset; rm -f ${WEBVIEW_FLAGS}`;
    execFileSync(ADB, ["shell", settings], { timeout: 15_000, stdio: "ignore" });
  } catch {
    // The emulator has gone, and its settings with it.
  }
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));
{
  const [width, height] = (/(\d+)x(\d+)/.exec(adb("shell", "wm", "size")) ?? []).slice(1).map(Number);
  const density = Number(/(\d+)/.exec(adb("shell", "wm", "density"))?.[1]);
  assert.ok(width && height && density);
  adb("shell", "wm", "size", `${width / 2}x${height / 2}`);
  adb("shell", "wm", "density", String(density / 2));
  // Read by every web view of an Android made for testing. The app has no such switch.
  adb("shell", `echo 'webview --disable-gpu-rasterization' > ${WEBVIEW_FLAGS}; chmod 644 ${WEBVIEW_FLAGS}`);
  report.screen = `${width / 2}x${height / 2}, density ${density / 2}, no GPU rasterization`;
}

startApp();
forwardDriver();
let page = await attach(`${APP_ORIGIN}/`);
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
  assert.ok(await click(page, "Skip Tutorial"), "the first start shows the tutorial");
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
  soft(!(await click(page, "Skip Tutorial")), "the client's settings outlived the process");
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

await part("chat", "in the client: a chat whose reply streams in from the provider", async () => {
  await page.run(`localStorage.setItem("marinara-active-chat-id", ${js(chatId)}), true`);
  await page.send("Page.reload");
  const box = "document.querySelector('textarea.mari-chat-input-textarea')";
  await waitFor("the chat's message box", () => page.run(`Boolean(${box}?.offsetParent)`));
  await closeWelcomes(page);
  await page.run(`${box}.focus(), true`);
  await page.send("Input.insertText", { text: "Hi Ada [pieces]" });
  await page.run(`(() => {
    window.qcReply = [];
    setInterval(() => {
      const text = [...document.querySelectorAll(".mari-message-content")].map((one) => one.textContent).join("|");
      if (qcReply.at(-1)?.text !== text) qcReply.push({ text, at: Date.now() });
    }, 30);
    return true;
  })()`);
  await clickThrough(page, "Send");
  await waitFor("the whole reply", () => page.run(`/p19@\\d+;/.test(window.qcReply.at(-1)?.text ?? "")`), 60_000);
  const seen = await page.run("qcReply");
  const grew = seen.filter((/** @type {{ text: string }} */ one) => /p\d/.test(one.text));
  report.clientReply = { statesOnScreen: grew.length, overMs: grew.at(-1).at - grew[0].at };
  screenshot("4-chat-reply");
  note(`the reply grew on screen in ${grew.length} steps over ${report.clientReply.overMs} ms`);
  soft(grew.length >= 15 && report.clientReply.overMs >= 3_000, "the reply streamed in on screen");
});

const delays = (/** @type {{ pieces: Array<{ sent: number, at: number }> }} */ stream) =>
  stream.pieces.map(({ sent, at }) => at - (sent + offset));
/** A piece that never came leaves a hole in the list. */
const arrived = (/** @type {{ pieces: unknown[] }} */ stream) => stream.pieces.filter(Boolean).length;
const gaps = (/** @type {{ pieces: Array<{ at: number }> }} */ stream) =>
  stream.pieces.slice(1).map(({ at }, index) => at - (stream.pieces[index]?.at ?? NaN));
await part("streams", "a reply's pieces as they reach the page: 20, sent 200 ms apart", async () => {
  await page.run(STREAM);
  const one = await makeChat("QC stream");
  const framesBefore = frames();
  const stream = await page.run(`qcStream(${js(one)}, "[pieces]")`);
  assert.equal(arrived(stream), 20, js(stream));
  report.stream = {
    firstPieceAfterSendingItMs: round(delays(stream)[0] ?? NaN),
    delayMs: spread(delays(stream)),
    gapMs: spread(gaps(stream)),
    gapsMs: gaps(stream),
    askedToFirstPieceMs: stream.pieces[0].at - stream.started,
    framesDrawn: frames() - framesBefore,
    overMs: stream.ended - stream.started,
  };
  note(JSON.stringify(report.stream));
});

await part("two streams", "two replies at once, and other requests between", async () => {
  const [a, b] = [await makeChat("QC stream A"), await makeChat("QC stream B")];
  const both = await page.run(`(async () => {
    let open = true;
    const streams = Promise.all([qcStream(${js(a)}, "[pieces] A"), qcStream(${js(b)}, "[pieces] B")]).finally(() => (open = false));
    const times = [], refused = [];
    while (open) {
      for (const path of ["/api/health", "/api/chats?limit=20"]) {
        const started = performance.now();
        const answer = await fetch(path);
        await answer.arrayBuffer();
        if (answer.ok) times.push(performance.now() - started);
        else refused.push(answer.status + " " + path);
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return { streams: await streams, times, refused };
  })()`);
  report.twoStreams = {
    gapMs: both.streams.map((/** @type {any} */ stream) => spread(gaps(stream))),
    pieces: both.streams.map(arrived),
    otherRequests: { count: both.times.length, ...spread(both.times) },
  };
  note(JSON.stringify(report.twoStreams));
  assert.deepEqual(report.twoStreams.pieces, [20, 20]);
  assert.deepEqual(both.refused, []);
  soft(report.twoStreams.otherRequests.count >= 20, "other requests were answered while two replies streamed");
});

await part("20 MiB", "20 MiB up and down", async () => {
  const big = await makeChat("Twenty MiB");
  await page.run(TICKER);
  const moved = await page.run(`(async () => {
    const digest = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].join();
    const line = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
    const content = Array.from({ length: ${20 * MIB} / 64 }, (_, index) => (index.toString(36) + "|" + line).slice(0, 64)).join("");
    const body = JSON.stringify({ role: "user", content });
    qcTicker.reset();
    let started = performance.now();
    const posted = await fetch(${js(`/api/chats/${big}/messages`)}, {
      method: "POST", headers: { "content-type": "application/json", "x-marinara-csrf": "1" }, body });
    await posted.arrayBuffer();
    const upMs = performance.now() - started;
    const upPause = qcTicker.read().worst;
    started = performance.now();
    const answer = await fetch(${js(`/api/chats/${big}/messages`)});
    const bytes = await answer.arrayBuffer();
    const downMs = performance.now() - started;
    const back = JSON.parse(new TextDecoder().decode(bytes)).find((row) => row.content.length === content.length)?.content ?? "";
    return { posted: posted.status, got: answer.status, upMs, downMs, upPause, bytes: bytes.byteLength, same: (await digest(back)) === (await digest(content)) };
  })()`);
  assert.deepEqual([moved.posted, moved.got, moved.same], [200, 200, true], js(moved));
  report.twentyMiB = {
    upMs: Math.round(moved.upMs),
    downMs: Math.round(moved.downMs),
    interfacePausedMs: moved.upPause,
    relay: await driver({ cmd: "stats" }),
  };
  note(JSON.stringify(report.twentyMiB));
  assert.equal((await api(page, "DELETE", `/api/chats/${big}?force=true`)).status, 204);
});

await part("avatar", "in the client: a picture goes up as Ada's avatar, and comes back", async () => {
  const picture = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "../../packages/client/public/favicon.png"),
  );
  await clickThrough(page, "More", "Characters");
  await waitFor("Ada in the list", () =>
    page.run(`(() => {
      const card = [...document.querySelectorAll('[data-drag-kind="character"]')].find((one) => one.textContent.includes("Ada"));
      card?.click();
      return Boolean(card);
    })()`),
  );
  await waitFor("the avatar's upload button", () =>
    page.run(
      `[...document.querySelectorAll("button")].some((one) => one.offsetParent && /Upload avatar/.test(one.innerText))`,
    ),
  );
  // The client opens a file picker; the picture goes into its input here in the picker's place.
  await page.run(`(async () => {
    const open = HTMLInputElement.prototype.click;
    let input;
    HTMLInputElement.prototype.click = function () { if (this.type === "file") input = this; else open.call(this); };
    [...document.querySelectorAll("button")].find((one) => one.offsetParent && /Upload avatar/.test(one.innerText)).click();
    for (let tries = 0; !input && tries < 50; tries += 1) await new Promise((resolve) => setTimeout(resolve, 100));
    HTMLInputElement.prototype.click = open;
    const files = new DataTransfer();
    files.items.add(new File([Uint8Array.from(atob(${js(picture.toString("base64"))}), (one) => one.charCodeAt(0))], "ada.png", { type: "image/png" }));
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  })()`);
  const back = await waitFor("the avatar's address", async () => {
    const { json } = await api(page, "GET", `/api/characters/${adaId}`);
    return /\/api\/avatars\/file\/[^"?]+/.exec(js(json))?.[0];
  });
  const sum = await page.run(
    `fetch(${js(back)}).then(async (answer) => [answer.status, btoa(String.fromCharCode(...new Uint8Array(await answer.arrayBuffer())))])`,
  );
  assert.equal(sum[0], 200);
  assert.ok(Buffer.from(sum[1], "base64").equals(picture), "the picture comes back as it went up");
  await sleep(1_500);
  screenshot("5-avatar");
  note(`${picture.length} bytes up and back`);
});

await part(
  "saves",
  "in the client: a backup through its link that works once, and a profile, saved to Downloads",
  async () => {
    const place = await page.run("location.href");
    // Every file the core reads or writes passes through the app's UI thread. This emulator draws a frame in 100 ms and
    // more on its processor and holds that thread meanwhile, so the button's spinner would make a backup take minutes.
    await page.run(`(() => {
      const still = document.createElement("style");
      still.id = "qc-still";
      still.textContent = "* { animation: none !important; }";
      document.head.append(still);
      return true;
    })()`);
    await clickThrough(page, "More", "Settings", "Data", "Backup & Restore", "Download Backup");
    const asked = Date.now();
    const backup = await savedFile(/^marinara-backup-.*\.zip$/);
    const savedAfterMs = Date.now() - asked;
    assert.equal(backup.bytes.subarray(0, 4).toString("latin1"), "PK\x03\x04", "the backup is a ZIP");
    const path = join(out, "backup.zip");
    writeFileSync(path, backup.bytes);
    const listed = execFileSync("unzip", ["-Z1", path], { maxBuffer: 64e6 }).toString().split("\n").length;
    rmBackup(path);
    assert.equal(await page.run("location.href"), place, "the interface stays where it was");
    await clickThrough(page, "Export Profile", "Marinara Native");
    const profile = await savedFile(/^marinara-profile.*\.json$/);
    assert.ok(JSON.parse(profile.bytes.toString("utf8")), "the profile is JSON");
    await page.run(`document.getElementById("qc-still").remove(), true`);
    report.saves = {
      backup: { name: backup.file, bytes: backup.bytes.length, entries: listed, savedAfterMs },
      profile: { name: profile.file, bytes: profile.bytes.length },
    };
    note(JSON.stringify(report.saves));
  },
);

/** @param {string} path */
function rmBackup(path) {
  execFileSync("rm", ["-f", path]);
}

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
      tries.channels = ["marinaraAppChannel", "marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp", "Capacitor", "androidBridge"].filter((name) => name in window);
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
    await waitFor("the connect screen", () =>
      page.run(`(() => {
      const field = document.getElementById("address");
      if (!field || document.readyState !== "complete") return false;
      field.value = "127.0.0.1:${OTHER_PORT}";
      field.form.requestSubmit();
      return true;
    })()`),
    );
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
