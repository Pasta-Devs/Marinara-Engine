// @ts-check
// The Engine's core inside the Android app (#11270), on an emulator. No npm dependencies. CI runs it
// (.github/workflows/mobile-app.yml) after scripts/perf/setup-android.sh boots the emulator, before the smoke check.
//
//   node mobile/scripts/emulator-core.mjs <debug apk> [--out <dir>] [--timer-minutes 6]
//
// It starts the core in the app's debug build (adb shell am start ... --es core start, src/debug/CoreEntry.java) and
// drives it through the app's own relay (CoreRelay.java) from the debug build's driver (CoreDriver.java, a local socket
// reached through adb forward), as the interface's requests will go. It reads the core's page and the connect screen
// through Chrome DevTools, which debug builds open to adb, and a stand-in provider on this machine (reached at 10.0.2.2)
// answers the core's model calls. It checks, in this order:
// - the app's memory with the connect screen alone; a WebView floor above the installed version refuses the core;
// - the first start to ready, with the longest pause of a 10 ms timer on the connect screen meanwhile; the three
//   channels' objects on no page but the core's, and gone from its window once the embedder took them;
// - GET /api/health; a character made with JSON and read back; 20 MiB up and down, hashed on both sides, with the
//   connect screen's longest pause during the upload; 200 requests one after another and 50 at once; an error answer
//   the driver leaves unread let go;
// - a reply streamed from the stand-in provider through the app's HTTP, with each piece's delay; a cancel in mid-stream
//   reaching the provider; custom tools that run a script (script-cases.mjs), off until their switch is on: one for each
//   way a script ends, with the core answering meanwhile; a reload of the core's page failing what was in flight, and
//   loading only the app's files;
// - the three channels on sockets (CoreSockets.java), still so after the timer below, Home and a reload; the one address
//   the page's content security policy then has more, and that the page and its worker reach no other;
// - the memory with the core ready and idle; a 100 ms timer on the core's page for --timer-minutes with the connect
//   screen in front;
// - Home: the flush on pause, and how long the page runs after; Home with a reply in hand: the app finishes it behind a
//   service (BackgroundWork.java), which goes with its wake lock as the reply ends, when the app opens again, when the
//   renderer ends and when a save waits for a page that never comes back, and which an idle app never starts; a change,
//   Home, then am kill, and again with am force-stop: the change is there after the next start; the renderer ended: the
//   core answers again;
// - the sockets ended while changes are made and a reply streams: what was in flight fails but a flush, which is asked
//   again, every change that was answered is there once, and the core goes on over the web view's listeners without a
//   new start; the app stops the core with a change unsaved, and the sockets end while the core's answer to that last
//   flush is held back: the change is there after the next start;
// - 20 starts in a row, each ending the core before it, in one process of the app;
// - a second start; base64 text in place of ArrayBuffers: the same bodies and the streamed reply;
// - the checks' page (check.html): a hello with another version refused with both named; the injected object takes a
//   "close" listener; the network block; frames that get no answer; a 300 MiB answer read slowly while the relay
//   holds at most its window; a write that the storage refuses while a change is open; then the core stopped.
// With `adb shell setprop debug.marinara.sockets off` it runs on the listeners alone and leaves out the sockets' parts.
// The numbers come from an emulator on a PC processor: they compare runs with each other, not a phone's speed. It
// prints a line per check and a table, and writes core.json to --out.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer as createTcpServer } from "node:net";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  adb,
  ADB,
  clockOffset,
  deviceNow,
  driver,
  DRIVER_PORT,
  forwardDriver,
  hasPage,
  HOST,
  installApp,
  isAt,
  memory,
  openPage as openAppPage,
  PACKAGE,
  pidOf,
  ready,
  readyAgain,
  request,
  ROAD,
  round,
  sleep,
  SOCKETS,
  spread,
  startApp,
  startProvider,
  state,
  TICKER,
  waitFor,
} from "./emulator-kit.mjs";
import { runScriptCases, scriptsOn, turnScriptsOn } from "./script-cases.mjs";

const CORE_ORIGIN = "https://marinara-core.invalid";
const APP_ORIGIN = "https://localhost";
const CORE_DEVTOOLS_PORT = 9342;
const APP_DEVTOOLS_PORT = 9343;
const MIB = 1 << 20;
/** The protocol's window: answer pieces the relay asks ahead (CoreRelay.ANSWER_WINDOW) of at most 64 KiB. */
const RELAY_WINDOW_BYTES = 16 * 64 * 1024;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string", default: "/tmp/mobile-qc" },
    "timer-minutes": { type: "string", default: "6" },
  },
});
const [apk] = positionals;
if (!apk) throw new Error("Usage: emulator-core.mjs <debug apk> [--out <dir>] [--timer-minutes 6]");
const out = values.out ?? "/tmp/mobile-qc";
const timerMinutes = Number(values["timer-minutes"]);
mkdirSync(out, { recursive: true });

const say = (/** @type {string} */ text) => console.log(`[core] ${text}`);
const note = (/** @type {string} */ text) => console.log(`[core]   ${text}`);
/** @type {Record<string, any>} */
const report = { started: new Date().toISOString() };
/** Checks that failed without stopping the run, so its numbers still come; the run fails at its end. */
/** @type {string[]} */
const failures = [];
/** @param {boolean} ok @param {string} what */
const soft = (ok, what) => {
  if (!ok) {
    failures.push(what);
    note(`FAILED: ${what}`);
  }
};
/** What the core's page wrote to its console, and its uncaught errors, from DevTools: core-console.txt. */
/** @type {string[]} */
const coreConsole = [];
/** @param {string} origin @param {number} port @param {string} [notId] */
const openPage = (origin, port, notId) =>
  openAppPage(origin, port, notId, isAt(origin, CORE_ORIGIN) ? coreConsole : undefined);
const saveReport = () => {
  writeFileSync(join(out, "core.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(out, "core-console.txt"), `${coreConsole.join("\n")}\n`);
};
/** What the relay, the page and the stand-in provider say now, for a check that went wrong. @param {string} what */
async function diagnose(what) {
  const found = {
    what,
    stats: await driver({ cmd: "stats" }).catch((/** @type {Error} */ error) => error.message),
    state: await state().catch((/** @type {Error} */ error) => error.message),
    providerCalls: provider.calls.slice(-5).map((call) => ({
      prompt: call.prompt.slice(0, 40),
      startedAt: call.startedAt,
      sent: call.sent.length,
      closedAt: call.closedAt,
      finished: call.finished,
    })),
  };
  if (found.state && typeof found.state === "object") delete found.state.events;
  note(`what the app says now: ${JSON.stringify(found)}`);
  (report.diagnostics ??= []).push(found);
  saveReport();
}
/** @param {Uint8Array | string} bytes */
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** @param {string} name */
const screenshot = (name) =>
  writeFileSync(
    join(out, `core-${name}.png`),
    execFileSync(ADB, ["exec-out", "screencap", "-p"], { maxBuffer: 64e6, timeout: 60_000 }),
  );

// Requests through the driver

/** A JSON request; answers the status and the parsed body. @param {string} method @param {string} path @param {unknown} [json] */
async function api(method, path, json) {
  const answer = await request({
    method,
    path,
    headers: [
      ["accept", "application/json"],
      ...(json === undefined ? [] : /** @type {Array<[string, string]>} */ ([["content-type", "application/json"]])),
    ],
    body: json === undefined ? null : Buffer.from(JSON.stringify(json)),
  });
  if (answer.head.error) throw new Error(`${method} ${path}: ${answer.head.error}`);
  // A change's answer ends only once its save is written: one that broke off after its status was not saved.
  if (answer.broke) throw new Error(`${method} ${path} broke off: ${answer.broke.error}`);
  const text = answer.body.toString("utf8");
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: answer.head.status, json: parsed, trailer: answer.trailer };
}

/** The road each channel of the running core took; the HTTP takes one with its first request. @param {string} when */
async function onRoad(when, road = ROAD) {
  const { roads } = await state();
  note(`${when}: the relay over ${roads.relay}, the files over ${roads.files}, the HTTP over ${roads.http}`);
  assert.deepEqual([roads.relay, roads.files, roads.http ?? road], [road, road, road], `the channels' roads ${when}`);
}

// DevTools

/**
 * Keeps the core's answers to a flush from its sockets until its page goes, so that every flush the app asks over them
 * is still open when they end. Answers a function that says how many it has kept back.
 * @param {boolean} [hello] keeps back its hello over the page as well, so that the page never comes back once they end
 */
async function holdFlushes(hello = false) {
  let worker = "";
  core.on((message) => {
    if (message.method === "Target.attachedToTarget" && message.params.targetInfo.type === "worker")
      worker = message.params.sessionId;
  });
  await core.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await waitFor("the core's worker", () => worker);
  /** @param {string} expression */
  const run = async (expression) =>
    (await core.send("Runtime.evaluate", { expression, returnByValue: true }, 30_000, worker)).result.value;
  await run(`(() => {
    const { send } = WebSocket.prototype;
    self.qcHeld = 0;
    WebSocket.prototype.send = function (message) {
      if (typeof message === "string" && message.startsWith('{"t":"flushed"')) self.qcHeld += 1;
      else send.call(this, message);
    };
    const { postMessage } = MessagePort.prototype;
    if (${hello}) MessagePort.prototype.postMessage = function (message, ...rest) {
      if (!String(message).startsWith('{"t":"hello"')) postMessage.call(this, message, ...rest);
    };
  })()`);
  return () => run("self.qcHeld");
}

/** The objects of the core's channels that a page has. */
const OBJECTS = `["marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp"].filter((name) => name in window)`;

/**
 * When each " p<index>@<ms>;" of a streamed answer reached the app's driver, on the device's clock: the core's answer
 * is SSE token events, whose text is cut anywhere, so the text is rebuilt event by event and a piece counts from the
 * read that held the event completing it.
 * @param {Buffer} body @param {Array<[number, number]>} reads [device ms, bytes] per read
 */
function pieceArrivals(body, reads) {
  /** @type {Map<number, number>} */
  const arrived = new Map();
  const text = body.toString("utf8");
  let rebuilt = "";
  let offset = 0;
  for (const block of text.split("\n\n")) {
    offset += Buffer.byteLength(block) + 2;
    const data = /^data: (.*)$/m.exec(block)?.[1];
    if (!data) continue;
    let event;
    try {
      event = JSON.parse(data);
    } catch {
      continue;
    }
    if (event.type !== "token" || typeof event.data !== "string") continue;
    rebuilt += event.data;
    for (const match of rebuilt.matchAll(/p(\d+)@(\d+);/g)) {
      const index = Number(match[1]);
      if (arrived.has(index)) continue;
      let covered = 0;
      const read = reads.find(([, bytes]) => (covered += bytes) >= offset - 2);
      if (read) arrived.set(index, read[0]);
    }
  }
  return arrived;
}

// The run

const provider = await startProvider();
say(`stand-in provider on this machine at port ${provider.port}; the emulator reaches it at ${HOST}`);
say(`installing ${apk}`);
await installApp(apk);
report.android = adb("shell", "getprop", "ro.build.version.release");

say("the app with the connect screen alone");
startApp();
forwardDriver();
let app = await openPage(APP_ORIGIN, APP_DEVTOOLS_PORT);
await waitFor("the connect screen", () => app.run("document.readyState === 'complete'"));
const before = await state();
report.webView = before.webView;
report.arrayBufferFeature = before.arrayBufferFeature;
say(`Android ${report.android}, Android System WebView ${before.webView}`);
assert.equal(before.core, false, "no core before it is asked for");
assert.deepEqual(await app.run(OBJECTS), [], "the connect screen has none of the channels' objects");
await sleep(30_000);
report.memoryConnectScreen = memory();
note(`after 30 s: app ${report.memoryConnectScreen.app} MiB + renderer ${report.memoryConnectScreen.renderer} MiB`);

say("a WebView floor above the installed version: the core is not started, and says why");
{
  const major = Number(/^(\d+)/.exec(before.webView)?.[1]);
  assert.ok(major >= 124, `the installed WebView is at the floor or above (${before.webView})`);
  startApp("--es", "core", "start", "--ei", "coreFloor", String(major + 1));
  const refused = await waitFor("the refusal", async () => (await state()).refused);
  note(`floor ${major + 1}: ${refused.refusal}, installed ${refused.installed}`);
  assert.equal(refused.refusal, "WEBVIEW_TOO_OLD");
  assert.equal(refused.installed, before.webView);
  assert.equal((await state()).core, false, "no core");
  assert.equal(await hasPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT), false, "no core page");
  report.floorRefusal = refused;
}

say("the first start, from the intent to ready, with a 10 ms timer on the connect screen");
await app.run(TICKER);
{
  await app.run("qcTicker.reset()");
  const after = await deviceNow();
  const asked = Date.now();
  startApp("--es", "core", "start");
  const now = await ready(after);
  const seen = Date.now() - asked;
  const pause = await app.run("qcTicker.read()");
  report.firstStart = {
    intentToReadyMs: now.readyAt - now.startedAt,
    amStartToReadySeenMs: seen,
    connectScreenLongestPauseMs: pause.worst,
    buffers: now.buffers,
  };
  note(
    `ready ${report.firstStart.intentToReadyMs} ms after the intent arrived (${seen} ms from am start, polled); ` +
      `the connect screen's 10 ms timer paused at most ${pause.worst} ms; ArrayBuffers: ${now.buffers}`,
  );
  assert.equal(now.buffers, before.arrayBufferFeature);
}

say("the channels' objects: on no page of Capacitor's web view, and gone from the core page's window");
let core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
{
  assert.deepEqual(await app.run(OBJECTS), [], "the connect screen has none");
  assert.deepEqual(await core.run(OBJECTS), [], "the embedder took all three off the core page's window");
  const line = await core.run("document.getElementById('state')?.textContent");
  note(`the core page says: ${line}`);
  assert.match(line, /ready/);
  assert.equal(await core.run("location.href"), `${CORE_ORIGIN}/index.html`);
}

say("GET /api/health");
{
  const health = await api("GET", "/api/health");
  assert.equal(health.status, 200, JSON.stringify(health));
  note(`200 ${JSON.stringify(health.json).slice(0, 120)}`);
}

say("a character made with a JSON POST and read back");
/** @type {string} */
let characterId;
{
  const made = await api("POST", "/api/characters", {
    data: { name: "Ada QC", first_mes: "", description: "Made by the emulator check." },
  });
  assert.equal(made.status, 200, JSON.stringify(made.json));
  characterId = made.json.id;
  const read = await api("GET", `/api/characters/${characterId}`);
  assert.equal(read.status, 200);
  const data = typeof read.json.data === "string" ? JSON.parse(read.json.data) : read.json.data;
  assert.equal(data.name, "Ada QC");
  assert.equal(data.description, "Made by the emulator check.");
  note(`made ${characterId} and read it back`);
}

/** 20 MiB up as a chat message and down again; with `pauses`, the connect screen's longest pause during the upload. */
async function twentyMiB(/** @type {string} */ label) {
  const chat = await api("POST", "/api/chats", {
    name: `Twenty MiB ${label}`,
    mode: "roleplay",
    characterIds: [characterId],
  });
  assert.equal(chat.status, 200, JSON.stringify(chat.json));
  const line = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
  const content = Array.from({ length: (20 * MIB) / 64 }, (_, index) =>
    `${index.toString(36)}|${line}`.slice(0, 64),
  ).join("");
  const body = Buffer.from(JSON.stringify({ role: "user", content }));
  // The connect screen may be a new page since the timer went on (a process killed, the renderer ended).
  await app.run(`window.qcTicker ? true : (${TICKER})`);
  await app.run("qcTicker.reset()");
  const up = await request({
    method: "POST",
    path: `/api/chats/${chat.json.id}/messages`,
    headers: [["content-type", "application/json"]],
    body,
  });
  const pause = await app.run("qcTicker.read()");
  assert.equal(up.head.status, 200, JSON.stringify(up.head));
  assert.equal(up.trailer.error, null, "the upload's answer ended once its save was written");
  assert.equal(up.trailer.sentSha256, sha256(body), "the app sent the bytes this script gave it");
  const down = await request({
    path: `/api/chats/${chat.json.id}/messages`,
    headers: [["accept", "application/json"]],
  });
  assert.equal(down.head.status, 200);
  assert.equal(down.trailer.sha256, sha256(down.body), "this script got the bytes the app read");
  const rows = JSON.parse(down.body.toString("utf8"));
  const back =
    rows.find((/** @type {{ content: string }} */ row) => row.content.length === content.length)?.content ?? "";
  assert.equal(sha256(back), sha256(content), "the message came back whole");
  const removed = await api("DELETE", `/api/chats/${chat.json.id}?force=true`);
  const result = {
    upMs: Math.round(up.trailer.ms),
    upMiBps: round(body.length / MIB / (up.trailer.ms / 1000)),
    downMs: Math.round(down.trailer.ms),
    downMiBps: round(down.body.length / MIB / (down.trailer.ms / 1000)),
    downBytes: down.body.length,
    connectScreenLongestPauseMs: pause.worst,
    deleted: removed.status,
  };
  note(
    `${label}: up ${result.upMs} ms (${result.upMiBps} MiB/s), down ${result.downMs} ms (${result.downMiBps} MiB/s), ` +
      `same SHA-256 on both sides; the connect screen paused at most ${pause.worst} ms during the upload`,
  );
  return result;
}

say("20 MiB up and the same down, hashed on both sides");
report.twentyMiB = await twentyMiB("ArrayBuffers");

say("200 requests one after another, and 50 at once (timed in the app, no adb between)");
{
  const one = await driver({
    cmd: "bench",
    path: "/api/health",
    count: 200,
    parallel: 1,
    headers: [["accept", "application/json"]],
  });
  const many = await driver({
    cmd: "bench",
    path: "/api/health",
    count: 50,
    parallel: 50,
    headers: [["accept", "application/json"]],
  });
  assert.ok(!one.error && !many.error, JSON.stringify({ one: one.error, many: many.error }));
  report.health200 = {
    medianMs: round(one.medianMs, 2),
    worstMs: round(one.worstMs, 2),
    wallMs: Math.round(one.wallMs),
  };
  report.health50AtOnce = {
    medianMs: round(many.medianMs, 2),
    worstMs: round(many.worstMs, 2),
    wallMs: Math.round(many.wallMs),
  };
  note(`one after another: median ${report.health200.medianMs} ms, worst ${report.health200.worstMs} ms`);
  note(
    `50 at once: median ${report.health50AtOnce.medianMs} ms, worst ${report.health50AtOnce.worstMs} ms, all in ${report.health50AtOnce.wallMs} ms`,
  );
  // A bench stops at an error status without reading the answer: the driver closes it, so the relay holds none of it.
  const before = (await driver({ cmd: "stats" })).relayHeldBytes;
  await assert.rejects(driver({ cmd: "bench", path: "/api/qc-no-such-route", count: 1, parallel: 1 }), /no answer/);
  await sleep(1_000);
  const held = (await driver({ cmd: "stats" })).relayHeldBytes;
  assert.equal(
    held,
    before,
    `the relay let go of an answer the bench did not read (holds ${held} bytes, ${before} before)`,
  );
}

say("a reply streamed from the stand-in provider through the app's HTTP");
/** @type {string} */
let chatId;
/** @type {string} */
let connectionId;
{
  const connection = await api("POST", "/api/connections", {
    name: "Emulator check provider",
    provider: "custom",
    baseUrl: `http://${HOST}:${provider.port}/v1`,
    apiKey: "qc-not-a-key",
    model: "qc-model",
  });
  assert.equal(connection.status, 200, JSON.stringify(connection.json));
  connectionId = connection.json.id;
  const chat = await api("POST", "/api/chats", {
    name: "Streamed",
    mode: "roleplay",
    characterIds: [characterId],
    connectionId,
  });
  assert.equal(chat.status, 200, JSON.stringify(chat.json));
  chatId = chat.json.id;
}

/** Streams a reply of 20 pieces 200 ms apart and answers each piece's delay from the provider to the app. */
async function streamed(/** @type {string} */ label) {
  const { offset, rtt } = await clockOffset();
  const calls = provider.calls.length;
  const answer = await request({
    method: "POST",
    path: "/api/generate",
    headers: [
      ["content-type", "application/json"],
      ["accept", "text/event-stream"],
    ],
    body: Buffer.from(JSON.stringify({ chatId, userMessage: "[pieces] go" })),
  });
  assert.equal(answer.head.status, 200, JSON.stringify(answer.head));
  const call = provider.calls.slice(calls).find((entry) => entry.prompt.includes("[pieces]"));
  assert.ok(call, "the provider was asked");
  const arrived = pieceArrivals(answer.body, answer.trailer.reads);
  /** @type {number[]} */
  const delays = [];
  call.sent.forEach((sentAt, index) => {
    const at = arrived.get(index);
    if (at !== undefined) delays.push(at - offset - sentAt);
  });
  assert.equal(delays.length, 20, `every piece arrived (${delays.length})`);
  const result = { ...spread(delays), delaysMs: delays.map((delay) => Math.round(delay)), clockRttMs: rtt };
  note(
    `${label}: each piece's delay from the provider to the app: median ${result.median} ms, worst ${result.worst} ms (clock found to ±${Math.ceil(rtt / 2)} ms)`,
  );
  note(`  ${result.delaysMs.join(", ")}`);
  return result;
}
report.streamedReply = await streamed("ArrayBuffers");
await onRoad("after a reply");

say("a cancel in mid-stream reaches the provider");
/**
 * Answers how long after the app's cancel the provider saw its request end. Through the raw route, which stops its
 * provider call when its client leaves: a chat's generation keeps running for a client that left, by design
 * (run-generation.ts), and only POST /api/generate/abort stops it.
 */
async function cancelMidStream() {
  const { offset } = await clockOffset();
  const calls = provider.calls.length;
  const answer = await request({
    method: "POST",
    path: "/api/generate/raw",
    headers: [["content-type", "application/json"]],
    body: Buffer.from(
      JSON.stringify({ connectionId, streaming: true, messages: [{ role: "user", content: "[endless] go" }] }),
    ),
    cancelAfterReads: 6,
  });
  assert.equal(answer.head.status, 200);
  const call = await waitFor("the provider's call", () =>
    provider.calls.slice(calls).find((entry) => entry.prompt.includes("[endless]")),
  );
  await waitFor("the provider to see its request end", () => call.closedAt !== null, 15_000);
  const cancelledAt = answer.trailer.cancelledAt - offset;
  return { ms: Math.round(/** @type {number} */ (call.closedAt) - cancelledAt), piecesSent: call.sent.length };
}
report.cancel = await cancelMidStream();
note(`the provider saw its request end ${report.cancel.ms} ms after the app cancelled`);
assert.ok(report.cancel.ms < 5_000);

say("custom tools that run a script: off at first, then one for each way a script ends");
await turnScriptsOn(api);
report.scripts = await runScriptCases({
  api,
  generate: async (body) => {
    const answer = await request({
      method: "POST",
      path: "/api/generate",
      headers: [["content-type", "application/json"]],
      body: Buffer.from(JSON.stringify(body)),
    });
    assert.equal(answer.head.status, 200, JSON.stringify(answer.head));
    assert.equal(answer.broke, null, "the chat's answer broke off");
    return answer.body.toString("utf8");
  },
  connectionId,
  characterId,
  note,
});

say("a reload of the core's page fails what was in flight, and the page and its worker load only the app's own files");
{
  /** What the page asked for, and what the core's worker did, which DevTools shows as a target of its own. */
  /** @type {string[]} */
  const loaded = [];
  /** @type {string[]} */
  const workerLoaded = [];
  let worker = "";
  core.on((message) => {
    if (message.method === "Network.requestWillBeSent") {
      (message.sessionId ? workerLoaded : loaded).push(message.params.request.url);
    }
    if (message.method === "Target.attachedToTarget" && message.params.targetInfo.type === "worker") {
      // The worker waits for this, so its first request is seen too.
      const { sessionId } = message.params;
      worker = sessionId;
      void core
        .send("Network.enable", {}, 30_000, sessionId)
        .finally(() => core.send("Runtime.runIfWaitingForDebugger", {}, 30_000, sessionId))
        .catch((/** @type {Error} */ error) => note(`attaching to the core's worker failed: ${error.message}`));
    }
  });
  await core.send("Network.enable");
  await core.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  const calls = provider.calls.length;
  const inFlight = request({
    method: "POST",
    path: "/api/generate",
    headers: [["content-type", "application/json"]],
    body: Buffer.from(JSON.stringify({ chatId, userMessage: "[endless] reload" })),
    discard: true,
  });
  const call = await waitFor("the provider's call", () =>
    provider.calls.slice(calls).find((entry) => entry.prompt.includes("[endless] reload")),
  );
  await waitFor("pieces", () => call.sent.length >= 3);
  const reloadedAt = await deviceNow();
  await core.send("Page.reload", { ignoreCache: true });
  const ended = await inFlight;
  note(`the exchange in flight: ${ended.trailer?.error ?? ended.head.error}`);
  assert.match(String(ended.trailer?.error ?? ended.head.error), /loaded again/);
  await readyAgain(reloadedAt);
  await waitFor("the provider to see its request end", () => call.closedAt !== null, 15_000);
  await sleep(500);
  const others = [...loaded, ...workerLoaded].filter((url) => !url.startsWith(`${CORE_ORIGIN}/`));
  report.reload = { requests: loaded.length, workerRequests: workerLoaded.length, notTheAppsOwn: others };
  note(
    `the page asked for ${loaded.length} addresses and its worker for ${workerLoaded.length}, all at ${CORE_ORIGIN}/ ` +
      `(${others.length} others)`,
  );
  assert.deepEqual(others, []);
  assert.ok(loaded.some((url) => url.endsWith("/core-page.mjs")));
  assert.ok(
    workerLoaded.some((url) => url.endsWith("/web-core/core-entry.js")),
    JSON.stringify(workerLoaded),
  );
  if (SOCKETS) await reach(worker);
  core.close();
  core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
  assert.equal((await api("GET", "/api/health")).status, 200);
  await onRoad("after the reload");
}
saveReport();

/**
 * What the core page's content security policy lets the page and its worker (a DevTools session) reach: the policy that
 * mobile/core/index.html writes with the address of the app's socket server added, and nothing else. The web view's own
 * block on the network does not stop a WebSocket in every version (CoreView.java).
 * @param {string} worker
 */
async function reach(worker) {
  const policyOf = (/** @type {string} */ html) =>
    /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1] ?? "";
  const written = policyOf(readFileSync(new URL("../core/index.html", import.meta.url), "utf8"));
  const served = await core.run(`document.querySelector('meta[http-equiv="Content-Security-Policy"]').content`);
  const own = / (ws:\/\/127\.0\.0\.1:\d+)/.exec(served)?.[1] ?? "";
  note(`the page's policy: ${served}`);
  assert.equal(
    served,
    written.replace("connect-src 'self'", `connect-src 'self' ${own}`),
    "the page's policy has one address more than the one it is built with",
  );
  const header = await core.run(
    `fetch("/core-worker.mjs").then((response) => response.headers.get("content-security-policy"))`,
  );
  assert.equal(header, served, "the worker's script comes with the page's policy");

  const net = await startNetProbe();
  // The same port on the phone's own 127.0.0.1, which adb carries here.
  adb("reverse", `tcp:${net.port}`, `tcp:${net.port}`);
  try {
    adb("shell", `echo | nc -w 1 127.0.0.1 ${net.port} || true`);
    await waitFor("a connection of the shell's to arrive", () => net.connections() > 0, 10_000);
    const before = net.connections();
    const tries = {
      own: `${own}/files`,
      otherPort: `ws://127.0.0.1:${net.port}/files`,
      ownByName: `${own.replace("127.0.0.1", "localhost")}/files`,
      otherMachine: `wss://${HOST}:${net.port}/`,
      otherMachinePlain: `ws://${HOST}:${net.port}/`,
      fetchOwn: `${own.replace("ws:", "http:")}/files`,
      fetchOtherPort: `http://127.0.0.1:${net.port}/`,
    };
    const expression = `(async () => {
      const socket = (address) => new Promise((resolve) => {
        try {
          const one = new WebSocket(address);
          one.onopen = () => (resolve("open"), one.close());
          one.onerror = () => resolve("refused");
          setTimeout(() => resolve("no answer"), 5000);
        } catch (error) {
          resolve("refused: " + error.name);
        }
      });
      const answers = {};
      for (const [name, address] of Object.entries(${JSON.stringify(tries)})) {
        answers[name] = name.startsWith("fetch")
          ? await fetch(address, { mode: "no-cors" }).then(() => "answered", (error) => "refused: " + error.name)
          : await socket(address);
      }
      return answers;
    })()`;
    const ask = { expression, returnByValue: true, awaitPromise: true };
    const [fromPage, fromWorker] = [
      await core.run(expression),
      (await core.send("Runtime.evaluate", ask, 60_000, worker)).result.value,
    ];
    await sleep(1_000);
    note(`from the page: ${JSON.stringify(fromPage)}`);
    note(`from its worker: ${JSON.stringify(fromWorker)}`);
    note(`connections that reached another port or machine: ${net.connections() - before}`);
    report.reach = { policy: served, fromPage, fromWorker, reached: net.connections() - before };
    for (const { own: opened, ...others } of [fromPage, fromWorker]) {
      // It opens, and says nothing more without the secret.
      assert.equal(opened, "open", "the app's own server is reached");
      for (const [name, answer] of Object.entries(others)) assert.match(answer, /^refused/, `${name}: ${answer}`);
    }
    assert.equal(net.connections(), before, "nothing else was reached");
  } finally {
    adb("reverse", "--remove", `tcp:${net.port}`);
    net.close();
  }
}

say("memory with the core ready and idle for 30 s");
await sleep(30_000);
report.memoryCoreIdle = memory();
note(
  `app ${report.memoryCoreIdle.app} MiB + renderer ${report.memoryCoreIdle.renderer} MiB (connect screen alone: ${report.memoryConnectScreen.total} MiB)`,
);

say(`a 100 ms timer on the core's page for ${timerMinutes} minutes, the connect screen in front`);
{
  await core.run(`window.qcTimer = (() => {
    const minutes = [];
    let last = performance.now();
    const started = last;
    setInterval(() => {
      const now = performance.now();
      const minute = Math.floor((now - started) / 60000);
      minutes[minute] ??= { ticks: 0, worstLateMs: 0 };
      minutes[minute].ticks += 1;
      minutes[minute].worstLateMs = Math.max(minutes[minute].worstLateMs, Math.round(now - last - 100));
      last = now;
    }, 100);
    return { read: () => minutes, visible: () => document.visibilityState };
  })(), true`);
  assert.equal(await core.run("document.visibilityState"), "visible", "the engine counts the core page as visible");
  screenshot("1-connect-screen-with-core");
  await sleep(timerMinutes * 60_000 + 2_000);
  const minutes = await core.run("qcTimer.read()");
  const worst = Math.max(...minutes.map((/** @type {{ worstLateMs: number }} */ minute) => minute.worstLateMs));
  report.timer = {
    minutes: timerMinutes,
    worstLateMs: worst,
    perMinute: minutes,
    visibility: await core.run("qcTimer.visible()"),
  };
  note(
    `worst lateness ${worst} ms; by minute: ${minutes.map((/** @type {{ ticks: number, worstLateMs: number }} */ minute) => `${minute.ticks} ticks, ${minute.worstLateMs} ms`).join("; ")}`,
  );
  // Throttled to a second, a 100 ms timer is only 900 ms late, but ticks 60 times a minute in place of about 600.
  const ticks = Array.from({ length: timerMinutes }, (_, minute) => minutes[minute]?.ticks ?? 0);
  assert.ok(
    worst < 1_000 && ticks.every((count) => count >= 500),
    `the core page's timers were never throttled to a second (worst lateness ${worst} ms; ticks a minute ${ticks.join(", ")})`,
  );
}
await onRoad("after the timer");
saveReport();

say("Home: the core writes on pause, and its page runs on for a while");
{
  await core.run(`window.qcTicks = []; setInterval(() => qcTicks.push(Date.now()), 100); true`);
  await sleep(1_000);
  const homeAt = await core.run("Date.now()");
  const paused = await home();
  await sleep(60_000);
  const alive = pidOf() !== "";
  startApp();
  await sleep(2_000);
  const [readAt, ticks] = await core.run("[Date.now(), qcTicks]");
  // From Home to the read after the app came back: a page that stopped before its first tick, or never ticked again,
  // shows as one long gap from Home.
  const after = [homeAt, ...ticks.filter((/** @type {number} */ tick) => tick >= homeAt), readAt];
  /** @type {number[]} */
  const gaps = after.slice(1).map((/** @type {number} */ tick, /** @type {number} */ index) => tick - after[index]);
  const firstLong = gaps.findIndex((gap) => gap > 5_000);
  report.background = {
    pauseFlushMs: paused.lastFlushMs,
    pauseFlushError: paused.lastFlushError,
    processAliveAfter60s: alive,
    ranAfterHomeMs: firstLong < 0 ? null : after[firstLong] - homeAt,
    longestGapMs: Math.max(0, ...gaps),
    medianGapMs: spread(gaps).median,
  };
  note(
    `the pause's flush took ${paused.lastFlushMs} ms; the page ticked every ${report.background.medianGapMs} ms (median) after Home, ` +
      (firstLong < 0
        ? `and never stopped for over 5 s in 60 s (longest gap ${report.background.longestGapMs} ms)`
        : `then stopped ${report.background.ranAfterHomeMs} ms after Home for ${gaps[firstLong]} ms`),
  );
  assert.ok(paused.lastFlushMs >= 0, `the pause's flush completed (${paused.lastFlushError})`);
  assert.equal((await api("GET", "/api/health")).status, 200);
  await onRoad("after 60 s behind Home");
}

/** What keeps the app going behind another one: its foreground service and its wake lock. */
const keeping = () => ({
  service: /isForeground=true/.test(adb("shell", "dumpsys", "activity", "services", `${PACKAGE}/.WorkService`)),
  awake: adb("shell", "dumpsys", "power").includes("'MarinaraEngine:reply'"),
});
/** @param {string} what @param {boolean} kept @param {number} timeoutMs */
const keeps = (what, kept, timeoutMs) =>
  waitFor(
    what,
    () => {
      const { service, awake } = keeping();
      return service === kept && awake === kept;
    },
    timeoutMs,
    500,
  );
/** Asks for a reply of so many seconds, and leaves the app once the provider writes it. @param {number} seconds */
async function leaveWithReply(seconds) {
  const calls = provider.calls.length;
  const asked = request({
    method: "POST",
    path: "/api/generate",
    headers: [["content-type", "application/json"]],
    body: Buffer.from(JSON.stringify({ chatId, userMessage: `behind Home [for ${seconds}]` })),
    discard: true,
  }).catch((/** @type {Error} */ error) => ({ trailer: { error: error.message } }));
  const call = await waitFor("the provider's call", () => provider.calls[calls], 30_000, 50);
  await waitFor("the reply's first pieces", () => call.sent.length > 2, 10_000, 50);
  await home();
  const away = Date.now();
  await keeps("the service and its wake lock", true, 5_000);
  return { asked, call, away };
}

say("Home with a reply in hand: the app finishes it, and keeps nothing running afterwards");
{
  // Longer than Android 15 leaves the connections of an app behind another one, which is about five seconds.
  const seconds = 20;
  const { asked, call, away } = await leaveWithReply(seconds);
  const { trailer } = await asked;
  const wholeMs = Date.now() - away;
  assert.deepEqual([trailer.error, call.finished], [null, true], "the reply came whole while the app was away");
  await keeps("the service and its wake lock to go after the reply", false, 20_000);
  const goneMs = Date.now() - away - wholeMs;
  const saved = adb(
    "shell",
    `run-as ${PACKAGE} sh -c 'grep -rl "the end of ${seconds} s" files/engine/data | head -1'`,
  );
  assert.ok(saved, "the whole reply is on the phone while the app is still away");

  startApp();
  const back = await leaveWithReply(8);
  startApp();
  await keeps("the service and its wake lock to go as the app opens again", false, 5_000);
  assert.deepEqual([(await back.asked).trailer.error, back.call.finished], [null, true], "the reply went on");

  const cut = await leaveWithReply(30);
  const killedAt = await deviceNow();
  await driver({ cmd: "killRenderer" });
  await keeps("the service and its wake lock to go with the renderer", false, 5_000);
  await cut.asked;
  startApp();
  await ready(killedAt);
  app.close();
  core.close();
  app = await openPage(APP_ORIGIN, APP_DEVTOOLS_PORT);
  core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);

  let stuckMs = null;
  if (SOCKETS) {
    // The write after a change is on its way when the socket closes, and the page never says hello over the listener.
    const held = await holdFlushes(true);
    const change = request({
      method: "POST",
      path: "/api/lorebooks",
      headers: [["content-type", "application/json"]],
      body: Buffer.from(JSON.stringify({ name: "QC stuck" })),
      discard: true,
    });
    await waitFor("the answer to the write held back", async () => (await held()) > 0, 15_000, 20);
    adb("shell", "input", "keyevent", "KEYCODE_HOME");
    await keeps("the service and its wake lock", true, 10_000);
    const stuckAt = Date.now();
    await driver({ cmd: "endSockets" });
    const failed = await change;
    assert.ok(failed.trailer?.error ?? failed.head.error, "the change failed for its caller");
    // The 30 seconds a request waits for a page, and the 5 that the app's own last write may take.
    await keeps("the service and its wake lock to go though the page never came back", false, 50_000);
    stuckMs = Date.now() - stuckAt;
    note(`a write whose page never came back held the service for ${stuckMs} ms`);
    core.close();
    const after = await deviceNow();
    startApp("--es", "core", "restart");
    await ready(after);
    core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
  }

  // Nothing in hand for more than the pause that ends the work.
  await sleep(6_000);
  await home();
  const seen = [];
  for (let look = 0; look < 8; look += 1) {
    await sleep(500);
    seen.push(keeping());
  }
  assert.ok(!seen.some((one) => one.service || one.awake), "an idle app starts no service and holds no wake lock");
  startApp();
  report.behindHome = {
    seconds,
    wholeAfterHomeMs: wholeMs,
    keptAfterTheReplyMs: goneMs,
    keptWithoutThePageMs: stuckMs,
  };
  note(`a reply of ${seconds} s was whole ${wholeMs} ms after Home, and the service went ${goneMs} ms later`);
  await sleep(1_000);
}

/** Presses Home and answers the driver's state once the pause's flush has completed. */
async function home() {
  const { now: asked } = await state();
  adb("shell", "input", "keyevent", "KEYCODE_HOME");
  return waitFor(
    "the pause's flush",
    async () => {
      const now = await state();
      return now.lastFlushStartedAt >= asked && now.lastFlushMs !== -1 && now;
    },
    15_000,
    50,
  );
}

/**
 * A change, Home, the app's process killed (`how`), then the next start: the change is there.
 * @param {string} how @param {string[]} kill
 */
async function changeHomeKill(how, kill) {
  const marker = `QC ${how} ${Date.now()}`;
  const made = await api("POST", "/api/lorebooks", { name: marker });
  assert.equal(made.status, 200, JSON.stringify(made.json));
  const paused = await home();
  const changeFlushMs = paused.changeFlushMs;
  await waitFor(
    "the app's process to end",
    () => {
      if (pidOf() === "") return true;
      adb("shell", ...kill);
      return false;
    },
    30_000,
    1_000,
  );
  app.close();
  core.close();
  const asked = Date.now();
  startApp("--es", "core", "start");
  forwardDriver();
  const now = await ready();
  const read = await api("GET", `/api/lorebooks/${made.json.id}`);
  const kept = read.status === 200 && read.json?.name === marker;
  const onDisk = adb("shell", `run-as ${PACKAGE} sh -c 'grep -rl "${marker}" files/engine/data | head -3'`);
  note(
    `${how}: the change's answer took ${round(made.trailer.ms)} ms, ${round(changeFlushMs)} ms of it its flush; ` +
      `the pause's flush ${paused.lastFlushMs} ms; after the kill, ` +
      `ready ${now.readyAt - now.processStartedAt} ms after the process started (${Date.now() - asked} ms from am start); ` +
      `the change is ${kept ? "there" : "LOST"}; in ${onDisk.split("\n")[0]}`,
  );
  soft(kept, `the change made before ${how} is there`);
  app = await openPage(APP_ORIGIN, APP_DEVTOOLS_PORT);
  core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
  return {
    changeAnswerMs: round(made.trailer.ms),
    changeFlushMs: round(changeFlushMs),
    pauseFlushMs: paused.lastFlushMs,
    coldStartToReadyMs: now.readyAt - now.processStartedAt,
    intentToReadyMs: now.readyAt - now.startedAt,
    kept,
    file: onDisk.split("\n")[0],
  };
}

say("a change, Home, am kill, start again: the change is there");
report.amKill = await changeHomeKill("am kill", ["am", "kill", PACKAGE]);
say("a change, Home, am force-stop, start again: the change is there");
report.forceStop = await changeHomeKill("am force-stop", ["am", "force-stop", PACKAGE]);
assert.equal(await scriptsOn(api), true, "the switch for script tools is still on after the next start");
saveReport();

say("the renderer ends: every exchange fails, both web views are made again, and the core answers again");
{
  const marker = `QC renderer ${Date.now()}`;
  const calls = provider.calls.length;
  const inFlight = request({
    method: "POST",
    path: "/api/generate",
    headers: [["content-type", "application/json"]],
    body: Buffer.from(JSON.stringify({ chatId, userMessage: "[endless] renderer" })),
    discard: true,
  });
  const call = await waitFor("the provider's call", () =>
    provider.calls.slice(calls).find((entry) => entry.prompt.includes("[endless] renderer")),
  );
  await waitFor("pieces", () => call.sent.length >= 2);
  // A change, and the renderer ended as soon as its answer is back.
  const made = await api("POST", "/api/lorebooks", { name: marker });
  assert.equal(made.status, 200);
  const pid = pidOf();
  const after = await deviceNow();
  const killed = await driver({ cmd: "killRenderer" });
  const endedAt = Date.now();
  assert.equal(killed.terminated, true, JSON.stringify(killed));
  const ended = await inFlight;
  note(`the exchange in flight: ${ended.trailer?.error ?? ended.head.error}`);
  assert.ok(ended.trailer?.error ?? ended.head.error, "the exchange in flight failed");
  app.close();
  core.close();
  const now = await ready(after);
  const back = Date.now() - endedAt;
  assert.equal(pidOf(), pid, "the app's process lived on");
  assert.ok(
    now.events.some(
      (/** @type {{ event: string, detail?: string }} */ entry) =>
        entry.event === "created" && entry.detail === "made again",
    ),
    "the activity was made again",
  );
  const read = await api("GET", `/api/lorebooks/${made.json.id}`);
  app = await openPage(APP_ORIGIN, APP_DEVTOOLS_PORT);
  core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
  await waitFor("the connect screen again", () => app.run("document.readyState === 'complete'"));
  screenshot("2-after-renderer-ended");
  report.rendererEnded = {
    readyAgainMs: back,
    providerSawEnd: call.closedAt !== null,
    changeMadeJustBeforeKept: read.status === 200 && read.json?.name === marker,
  };
  note(
    `the core answered again ${back} ms after the renderer ended; the change made just before it is ` +
      `${report.rendererEnded.changeMadeJustBeforeKept ? "there" : "LOST"}; the connect screen is back`,
  );
  soft(report.rendererEnded.changeMadeJustBeforeKept, "the change made just before the renderer ended is there");
  await onRoad("after the renderer ended");
}
saveReport();

if (SOCKETS) {
  say("the sockets end while changes are made and a reply streams: nothing answered is lost, nothing is made twice");
  const ends = [];
  for (let round = 0; round < 5; round += 1) {
    const after = await deviceNow();
    startApp("--es", "core", "restart");
    const started = await ready(after);
    await onRoad(`round ${round + 1}`);
    const calls = provider.calls.length;
    const streaming = request({
      method: "POST",
      path: "/api/generate/raw",
      headers: [["content-type", "application/json"]],
      body: Buffer.from(
        JSON.stringify({ connectionId, streaming: true, messages: [{ role: "user", content: "[endless] sockets" }] }),
      ),
      discard: true,
    });
    const call = await waitFor("the provider's call", () =>
      provider.calls.slice(calls).find((entry) => entry.prompt.includes("[endless] sockets")),
    );
    await waitFor("pieces", () => call.sent.length >= 2);
    const marker = `QC sockets ${round} ${Date.now()}`;
    /** @type {Array<{ name: string, id: string | null, error: string | null }>} */
    const changes = [];
    let ended = false;
    const changing = (async () => {
      for (let left = 3; left > 0;) {
        if (ended) left -= 1;
        const name = `${marker} #${changes.length}`;
        try {
          const made = await api("POST", "/api/lorebooks", { name });
          assert.equal(made.status, 200, JSON.stringify(made.json));
          changes.push({ name, id: made.json.id, error: null });
        } catch (error) {
          changes.push({ name, id: null, error: error instanceof Error ? error.message : String(error) });
        }
      }
    })();
    await waitFor("changes", () => changes.length >= 3, 30_000, 5);
    await sleep(Math.random() * 60);
    const { now: endedOnDevice } = await driver({ cmd: "clock" });
    await driver({ cmd: "endSockets", pause: true });
    ended = true;
    const endedAt = Date.now();
    await changing;
    const reply = await streaming;
    await waitFor("the provider to see its request end", () => call.closedAt !== null, 15_000);
    const failed = changes.filter((change) => change.error);
    const now = await ready();
    assert.equal(now.startedAt, started.startedAt, "the core was not started again");
    /** @type {{ id: string, name: string }[]} */
    const books = (await api("GET", "/api/lorebooks")).json;
    for (const { name, id, error } of changes) {
      const found = books.filter((book) => book.name === name);
      if (id) assert.deepEqual([name, found.map((book) => book.id)], [name, [id]], "an answered change is there once");
      else assert.ok(found.length <= 1, `a change that failed (${error}) was not made twice`);
    }
    assert.ok(reply.trailer?.error ?? reply.head.error, "the reply in flight failed");
    // As the app pauses or ends: the core still has its saves, so the flush is asked of it again.
    const paused = await waitFor("the flush asked as the sockets ended", async () => {
      const one = await state();
      return one.lastFlushStartedAt >= endedOnDevice && one.lastFlushMs !== -1 && one;
    });
    assert.ok(paused.lastFlushMs >= 0, `a flush outlives the socket it went over (${paused.lastFlushError})`);
    // At most the change in flight, and the next when it came before the core had said hello again.
    assert.ok(failed.length <= 2, `the changes went on (${failed.length} of ${changes.length} failed)`);
    await onRoad("after the sockets ended", "listener");
    ends.push({
      changes: changes.length,
      failed: failed.map(({ name, error }) => ({ error, there: books.some((book) => book.name === name) })),
      reply: reply.trailer?.error ?? reply.head.error,
      flushMs: paused.lastFlushMs,
      providerSawEndMs: /** @type {number} */ (call.closedAt) - endedAt,
    });
    note(
      `round ${round + 1}: ${changes.length} changes, ${failed.length} failed (${failed.map((one) => one.error).join("; ") || "none"}); ` +
        `the reply: ${ends.at(-1)?.reply}; a flush asked just before took ${paused.lastFlushMs} ms`,
    );
    // The changes are on disk, as files of the app's own.
    const last = changes.filter((change) => change.id).at(-1);
    const onDisk = adb("shell", `run-as ${PACKAGE} sh -c 'grep -rl "${last?.name}" files/engine/data | head -1'`);
    assert.ok(onDisk, "the last answered change is on disk");
  }
  report.socketsEnded = ends;
  // What the core read back came from its memory: the same after a start from the files alone.
  const kept = (await api("GET", "/api/lorebooks")).json.map((/** @type {{ id: string }} */ book) => book.id).sort();
  await changeHomeKill("am force-stop after the sockets ended", ["am", "force-stop", PACKAGE]);
  const read = (await api("GET", "/api/lorebooks")).json.map((/** @type {{ id: string }} */ book) => book.id);
  assert.deepEqual(
    kept.filter((/** @type {string} */ id) => !read.includes(id)),
    [],
    "every change is in the files",
  );

  say(
    "the app stops the core while a change is unsaved, and the sockets end under that last flush: the change is there",
  );
  const chat = await api("POST", "/api/chats", { name: "Stopped", mode: "roleplay", characterIds: [characterId] });
  assert.equal(chat.status, 200, JSON.stringify(chat.json));
  const path = `/api/chats/${chat.json.id}/messages`;
  const stops = [];
  for (let round = 0; round < 3; round += 1) {
    const marker = `QC stopped ${round} ${Date.now()}`;
    const held = await holdFlushes();
    // One flush to see that its answer is held. The app has it open, with its own last one, when the sockets end.
    void driver({ cmd: "flush" }).catch(() => undefined);
    await waitFor("the answer to a flush held back", async () => (await held()) > 0, 15_000, 20);
    core.close();
    // Before the request, so that the app's whole wait for the flush counts.
    const askedAt = Date.now();
    const made = await request({
      method: "POST",
      path,
      headers: [["content-type", "application/json"]],
      body: Buffer.from(JSON.stringify({ role: "user", content: `${marker} ${"x".repeat(2 * MIB)}` })),
      discard: true,
      stopAtHead: true,
    });
    assert.equal(made.head.status, 200, JSON.stringify(made.head));
    await waitFor("the core's page to go", async () => !(await hasPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT)), 15_000, 50);
    const goneMs = Date.now() - askedAt;
    assert.equal((await state()).core, false, "the core has stopped");
    const onDisk = adb("shell", `run-as ${PACKAGE} sh -c 'grep -rl "${marker}" files/engine/data | head -1'`);
    const after = await deviceNow();
    startApp("--es", "core", "start");
    await ready(after);
    await onRoad(`the start after stop ${round + 1}`);
    const messages = (await api("GET", path)).json;
    const found = messages.filter((/** @type {{ content: string }} */ one) => one.content.startsWith(marker)).length;
    core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
    stops.push({ goneMs, onDisk, found });
    note(
      `stop ${round + 1}: the core's page went ${goneMs} ms after the change was sent; it is ${found === 1 ? "there" : `there ${found} times`}, in ${onDisk || "no file"}`,
    );
    assert.ok(onDisk, "the change is on disk once the core has gone");
    assert.equal(found, 1, "the next start reads it, once");
    // CoreView's FLUSH_MS: the flush was answered over the listener, not given up on.
    assert.ok(goneMs < 5_000, `the core went when its saves were written (${goneMs} ms)`);
  }
  report.socketsEndedAtStop = stops;
}
saveReport();

say("the core starts again 20 times in one process");
{
  // Each start ends the core before it, whose page may still be sending: CoreView.release() has how that crashed the
  // app at one start in eight.
  const pid = pidOf();
  const took = [];
  for (let round = 0; round < 20; round += 1) {
    const after = await deviceNow();
    startApp("--es", "core", "restart");
    const now = await ready(after);
    took.push(now.readyAt - now.startedAt);
    await sleep(Math.random() * 300);
  }
  assert.equal(pidOf(), pid, "the app's process is the one it was");
  report.startsInARow = spread(took);
  note(`from the intent to ready: median ${report.startsInARow.median} ms, longest ${report.startsInARow.worst} ms`);
}
saveReport();

say("a second start of the core, with data");
{
  const after = await deviceNow();
  const asked = Date.now();
  startApp("--es", "core", "restart");
  const now = await ready(after);
  report.secondStart = { intentToReadyMs: now.readyAt - now.startedAt, amStartToReadySeenMs: Date.now() - asked };
  note(`ready ${report.secondStart.intentToReadyMs} ms after the intent`);
}

say("base64 text in place of ArrayBuffers on every channel");
{
  const after = await deviceNow();
  startApp("--es", "core", "restart", "--ez", "coreText", "true");
  const now = await ready(after);
  assert.equal(now.buffers, false, "the channels carry text");
  await onRoad("with text", "listener");
  core.close();
  core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
  assert.equal((await api("GET", "/api/health")).status, 200);
  report.text = { twentyMiB: await twentyMiB("text") };
  try {
    report.text.streamedReply = await streamed("text");
  } catch (error) {
    soft(false, `the streamed reply with base64 text: ${error instanceof Error ? error.message : error}`);
    await diagnose("the streamed reply with base64 text");
  }
  const back = await deviceNow();
  startApp("--es", "core", "restart");
  await ready(back);
  await onRoad("after the next start");
}
saveReport();

say("the checks' page: the protocol's edges, the network block, frames, and a 300 MiB answer read slowly");
core.close();
startApp("--es", "core", "check");
core = await openPage(`${CORE_ORIGIN}/check.html`, CORE_DEVTOOLS_PORT);
await waitFor("the checks' page", () =>
  core.run("location.pathname === '/check.html' && document.readyState === 'complete'"),
);
{
  assert.deepEqual(await core.run(OBJECTS), ["marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp"]);
  // The page's port is this object, which takes a "close" listener without throwing (and never calls it).
  const close = await core.run(
    `(() => { try { marinaraCoreRelay.addEventListener("close", () => {}); return "taken"; } catch (error) { return String(error); } })()`,
  );
  note(`the injected object and a "close" listener: ${close}`);
  assert.equal(close, "taken");

  // A hello with another version.
  const answered = await core.run(`new Promise((resolve) => {
    marinaraCoreRelay.addEventListener("message", (event) => typeof event.data === "string" && resolve(event.data));
    marinaraCoreRelay.postMessage(JSON.stringify({ t: "hello", version: 2 }));
    setTimeout(() => resolve(null), 5000);
  })`);
  assert.deepEqual(JSON.parse(answered), { t: "hello", version: 1 }, "the app answered with its own version");
  const refused = await state();
  const failed = await request({ path: "/api/health" });
  note(`state ${refused.state}: ${refused.reason}; a request: ${failed.head.error}`);
  assert.equal(refused.state, "failed");
  for (const text of [refused.reason, failed.head.error]) assert.match(String(text), /version 2 .*speaks 1/);
  report.versionRefused = { reason: refused.reason, request: failed.head.error };
}

/** Reloads the checks' page and waits for the new one. */
async function reloadCheckPage() {
  await core.run("window.qcOld = true");
  await core.send("Page.reload", { ignoreCache: true });
  await waitFor("the checks' page again", () => core.run("document.readyState === 'complete' && !window.qcOld"));
}

// The network block, with the page's own policy lifted, so the web view's guards are what stands.
await core.send("Page.setBypassCSP", { enabled: true });
await reloadCheckPage();
{
  const net = await startNetProbe();
  const cases = await core.run(`(async () => {
    const outcome = async (run) => {
      try {
        const response = await run();
        return response && typeof response.status === "number" ? "status " + response.status : "loaded";
      } catch (error) {
        return "failed: " + error.name;
      }
    };
    const image = (src) => new Promise((resolve) => {
      const picture = new Image();
      picture.onload = () => resolve("loaded");
      picture.onerror = () => resolve("failed");
      picture.src = src;
      setTimeout(() => resolve("no answer"), 5000);
    });
    // https: a page's http request would be stopped as mixed content before the network block is reached.
    const probe = ${JSON.stringify(`https://${HOST}:${net.port}`)};
    return {
      ownPage: await outcome(() => fetch("/index.html")),
      ownBundle: await outcome(() => fetch("/web-core/shipped.json")),
      missing: await outcome(() => fetch("/no-such-file")),
      post: await outcome(() => fetch("/index.html", { method: "POST", body: "x" })),
      outside: await outcome(() => fetch("/web-core/../../AndroidManifest.xml")),
      network: await outcome(() => fetch(probe + "/fetch")),
      networkNoCors: await outcome(() => fetch(probe + "/no-cors", { mode: "no-cors" })),
      networkHttp: await outcome(() => fetch(${JSON.stringify(`http://${HOST}:${net.port}`)} + "/http")),
      image: await image(probe + "/image.png"),
      module: await outcome(() => import(probe + "/module.mjs")),
      capacitor: await outcome(() => fetch("https://localhost/")),
      web: await outcome(() => fetch("https://example.com/")),
    };
  })()`);
  await sleep(1_000);
  note(JSON.stringify(cases));
  report.network = { ...cases, probeConnections: net.connections() };
  note(`connections that reached this machine: ${net.connections()}`);
  net.close();
  assert.equal(cases.ownPage, "status 200");
  assert.equal(cases.ownBundle, "status 200");
  assert.equal(cases.missing, "status 404");
  assert.equal(cases.post, "status 405");
  assert.notEqual(cases.outside, "status 200");
  assert.notEqual(cases.capacitor, "status 200");
  assert.equal(net.connections(), 0, "no connection reached this machine");
  for (const name of ["network", "networkNoCors", "networkHttp", "image", "module", "web"]) {
    soft(!["loaded", "status 200"].includes(cases[name]), `the network block: ${name} ${cases[name]}`);
  }
}

// Frames: a frame of the core's origin has the objects, and none of the three answers it; a frame of another origin.
{
  await core.run(`(() => {
    for (const src of ["/check.html", "https://other.invalid/"]) {
      const frame = document.createElement("iframe");
      frame.src = src;
      document.body.append(frame);
    }
    return true;
  })()`);
  await sleep(3_000);
  const probe = `(async () => {
    const names = ["marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp"].filter((name) => name in window);
    const answers = {};
    for (const name of names) {
      answers[name] = 0;
      window[name].addEventListener("message", () => (answers[name] += 1));
    }
    window.marinaraCoreRelay?.postMessage(JSON.stringify({ t: "hello", version: 1 }));
    window.marinaraDeviceFiles?.postMessage(JSON.stringify({ id: 1, op: "hello" }));
    window.marinaraDeviceFiles?.postMessage(JSON.stringify({ id: 2, op: "makeFolder", path: "qc-from-a-frame" }));
    window.marinaraDeviceFiles?.postMessage(JSON.stringify({ id: 0, op: "sockets" }));
    window.marinaraHostHttp?.postMessage(JSON.stringify({ t: "hello" }));
    await new Promise((resolve) => setTimeout(resolve, 3000));
    return { origin: location.origin, names, answers };
  })()`;
  const same = await core.inFrame(CORE_ORIGIN, probe);
  const other = await core
    .inFrame("https://other.invalid", probe)
    .catch((/** @type {Error} */ error) => ({ error: error.message }));
  // Still the main frame's refusal of version 2: a frame's hello would have made the relay take that frame.
  const after = await Promise.race([request({ path: "/api/health" }), sleep(10_000).then(() => null)]);
  note(`a frame of ${CORE_ORIGIN}: ${JSON.stringify(same)}`);
  note(`a frame of https://other.invalid: ${JSON.stringify(other)}`);
  report.frames = { same, other };
  soft(same !== null, "a frame of the core's origin loaded");
  for (const [name, count] of Object.entries(same?.answers ?? {})) soft(count === 0, `${name} answered a frame`);
  for (const [name, count] of Object.entries(other?.answers ?? {}))
    soft(count === 0, `${name} answered a frame of another origin`);
  soft(
    /version 2/.test(String(after?.head.error)),
    `the frame's hello did not reach the relay (a request: ${after ? JSON.stringify(after.head) : "no answer in 10 s"})`,
  );
  const made = adb(
    "shell",
    `run-as ${PACKAGE} sh -c 'ls files/engine/data 2>/dev/null | grep -c qc-from-a-frame || true'`,
  );
  soft(made.trim() === "0", "a frame's makeFolder made nothing");
}

/**
 * A port on this machine that counts every connection made to it, for the network block: a TLS handshake or an http
 * request reaching it shows a load went to the network, whatever the page then makes of the answer.
 */
async function startNetProbe() {
  let connections = 0;
  /** @type {Set<import("node:net").Socket>} */
  const open = new Set();
  const server = createTcpServer((socket) => {
    connections += 1;
    open.add(socket);
    socket.on("close", () => open.delete(socket));
    socket.on("error", () => undefined);
    socket.end();
  });
  server.listen(0, "0.0.0.0");
  await once(server, "listening");
  const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
  return {
    port,
    connections: () => connections,
    close: () => {
      for (const socket of open) socket.destroy();
      server.close();
    },
  };
}

/**
 * Serves a fake core on the checks' page, over a socket where the app has a server for one. Its /big answers `size`
 * bytes, made as the relay asks for them. Its /short answers one byte, and so does its /held, whose answer ends when the
 * check runs what it put in qcEnds. Its next flush says what the check put in qcRefused, once, as the core's does.
 */
const FAKE_CORE = (/** @type {number} */ size) => `(async () => {
  const { askForSockets, openSockets } = await import("/android-sockets.mjs");
  const invitation = await askForSockets(marinaraDeviceFiles);
  const port = (invitation && (await openSockets(invitation)).relay) ?? marinaraCoreRelay;
  const { serveCore } = await import("/relay-protocol.mjs");
  const piece = new Uint8Array(256 * 1024).map((_, index) => (index * 7 + 3) & 255);
  window.qcEnds = [];
  window.qcRefused = null;
  const core = {
    async handleRelayed(request) {
      if (request.path !== "/big") {
        const body = new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(1));
            if (request.path === "/held") qcEnds.push(() => controller.close());
            else controller.close();
          },
        });
        return { status: 200, statusText: "OK", headers: [], body };
      }
      let sent = 0;
      return {
        status: 200,
        statusText: "OK",
        headers: [["content-type", "application/octet-stream"], ["content-length", String(${size})]],
        body: new ReadableStream({
          pull(controller) {
            if (sent >= ${size}) return controller.close();
            const part = piece.subarray(0, Math.min(piece.length, ${size} - sent));
            sent += part.length;
            controller.enqueue(part.slice());
          },
        }, { highWaterMark: 0 }),
      };
    },
    async flush() {
      const refused = qcRefused;
      qcRefused = null;
      if (refused) throw new Error(refused);
    },
  };
  window.qcServed = serveCore(port, { core: Promise.resolve(core) });
  return true;
})()`;

/** Reads a `size` answer of the fake core slowly through the relay and answers what was held meanwhile. */
async function slowBig(/** @type {string} */ label, /** @type {number} */ size, /** @type {number} */ delayMs) {
  await core.run(FAKE_CORE(size));
  // Not ready(): the page before this one was refused (failed) until the fake core's hello.
  await waitFor("the fake core", async () => (await state()).state === "ready", 30_000, 100);
  /** @type {Array<{ at: number } & ReturnType<typeof memory>>} */
  const samples = [];
  const started = Date.now();
  const reading = request({
    path: "/big",
    discard: true,
    readSize: 64 * 1024,
    readDelayMs: delayMs,
    statsEveryBytes: 32 * MIB,
    timeoutMs: 900_000,
  });
  let done = false;
  void reading.finally(() => (done = true));
  const baseline = memory();
  while (!done) {
    await sleep(5_000);
    if (!done) samples.push({ at: Math.round((Date.now() - started) / 1000), ...memory() });
  }
  const { head, trailer } = await reading;
  assert.equal(head.status, 200);
  assert.equal(trailer.error, null, trailer.error);
  assert.equal(trailer.bytes, size, "the whole answer arrived");
  const pageHeld = Math.max(
    0,
    ...trailer.stats.map((/** @type {{ peakHeldBytes: number }} */ entry) => entry.peakHeldBytes),
  );
  const relayHeld = Math.max(
    trailer.maxRelayHeldBytes,
    ...trailer.stats.map((/** @type {{ relayPeakHeldBytes: number }} */ entry) => entry.relayPeakHeldBytes),
  );
  const result = {
    mib: size / MIB,
    seconds: round(trailer.ms / 1000),
    mibPerSecond: round(size / MIB / (trailer.ms / 1000)),
    relayHeldMaxBytes: relayHeld,
    pageHeldMaxBytes: pageHeld,
    javaHeapGrowthMiB: round((trailer.javaHeapMax - trailer.javaHeapBefore) / MIB),
    memoryBefore: baseline,
    memorySamples: samples,
  };
  note(
    `${label}: ${result.mib} MiB in ${result.seconds} s (${result.mibPerSecond} MiB/s, read in 64 KiB pieces ${delayMs} ms apart); ` +
      `the relay held at most ${relayHeld} bytes (its window: ${RELAY_WINDOW_BYTES}), the page ${pageHeld}; ` +
      `the app's Java heap grew ${result.javaHeapGrowthMiB} MiB; memory (app + renderer, MiB): ${baseline.total} before, ` +
      `${samples.map((sample) => sample.total).join(", ")} during`,
  );
  assert.ok(relayHeld <= RELAY_WINDOW_BYTES, "the relay held no more than its window");
  assert.ok(pageHeld <= 2 * MIB, "the page held no more than a read beyond its piece");
  assert.ok(Math.max(...samples.map((sample) => sample.total)) - baseline.total < 96, "the app's memory stayed flat");
  return result;
}

/**
 * A write that the storage refuses while a change and a read are open, on the fake core's page: the change ends as not
 * saved, whichever flush heard of it. The read does not, nor a change that starts later.
 */
async function refusedWrites() {
  const short = (/** @type {string} */ method) => request({ method, path: "/short" });
  const NO_ROOM = "No space left on the phone";
  /** @type {Record<string, () => Promise<unknown>>} */
  const flushes = {
    "the flush after another change": async () =>
      assert.equal((await short("POST")).broke?.error, `The Engine's core could not write the change: ${NO_ROOM}`),
    "a flush of the page's own": async () => {
      await core.run(`qcServed.flush("hidden").catch(() => true)`);
      // The page's messages come in order: with this answer the app has that flush's too.
      await short("GET");
    },
    "a flush the app asks for": async () => assert.equal((await driver({ cmd: "flush" })).error, NO_ROOM),
  };
  /** @type {Record<string, any>} */
  const found = {};
  for (const [whose, flush] of Object.entries(flushes)) {
    const open = ["POST", "GET"].map((method) => request({ method, path: "/held" }));
    await waitFor("both requests to reach the core", () => core.run("qcEnds.length === 2"), 15_000, 50);
    await core.run(`(qcRefused = ${JSON.stringify(NO_ROOM)}, true)`);
    await flush();
    const later = await short("POST");
    await core.run("(qcEnds.splice(0).forEach((end) => end()), true)");
    const answers = [...(await Promise.all(open)), later];
    const [change, read, after] = answers.map(({ head, broke }) => head.error ?? broke?.error ?? "whole");
    found[whose] = { change, read, later: after };
    note(`${whose} heard of it: ${JSON.stringify(found[whose])}`);
    soft(/could not write the change/.test(change), `the open change is not called saved when ${whose} hears of it`);
    soft(read === "whole" && after === "whole", `a read, and a later change, end well when ${whose} hears of it`);
  }
  return found;
}

say("300 MiB read slowly through the relay, ArrayBuffers");
await reloadCheckPage();
report.slowRead = await slowBig("ArrayBuffers", 300 * MIB, 5);
assert.equal((await state()).roads.relay, ROAD, "the road that answer took");
saveReport();

say("a write that the storage refuses while a change is open");
report.refusedWrites = await refusedWrites();
saveReport();

say("64 MiB read slowly through the relay, base64 text");
const bufferPage = core.id;
core.close();
startApp("--es", "core", "check", "--ez", "coreText", "true");
core = await openPage(`${CORE_ORIGIN}/check.html`, CORE_DEVTOOLS_PORT, bufferPage);
await waitFor("the checks' page", () =>
  core.run("location.pathname === '/check.html' && document.readyState === 'complete'"),
);
report.slowReadText = await slowBig("text", 64 * MIB, 5);

say("the core stopped: its web view goes");
core.close();
startApp("--es", "core", "stop");
await waitFor("the core's page to go", async () => !(await hasPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT)), 15_000);
assert.equal((await state()).core, false);
assert.ok(await hasPage(APP_ORIGIN, APP_DEVTOOLS_PORT), "the connect screen stays");

say("nothing about a request is in the app's log");
{
  const log = adb("logcat", "-d");
  const leaked = ["qc-not-a-key", "[pieces] go"].filter((text) => log.includes(text));
  assert.deepEqual(leaked, [], "the log holds no key and no message");
}

report.finished = new Date().toISOString();
saveReport();
app.close();
provider.close();
adb("forward", "--remove", `tcp:${DRIVER_PORT}`);

const table = [
  ["Android System WebView", report.webView],
  [
    "Memory, connect screen alone (app + renderer)",
    `${report.memoryConnectScreen.app} + ${report.memoryConnectScreen.renderer} MiB`,
  ],
  ["Memory, core ready and idle 30 s", `${report.memoryCoreIdle.app} + ${report.memoryCoreIdle.renderer} MiB`],
  ["First start, intent to ready", `${report.firstStart.intentToReadyMs} ms`],
  ["Second start, intent to ready", `${report.secondStart.intentToReadyMs} ms`],
  ["Cold start after am kill, process start to ready", `${report.amKill.coldStartToReadyMs} ms`],
  [
    "Connect screen's longest pause (10 ms timer), core starting",
    `${report.firstStart.connectScreenLongestPauseMs} ms`,
  ],
  ["Connect screen's longest pause, 20 MiB upload", `${report.twentyMiB.connectScreenLongestPauseMs} ms`],
  ["20 MiB up / down, ArrayBuffers", `${report.twentyMiB.upMs} / ${report.twentyMiB.downMs} ms`],
  ["20 MiB up / down, base64 text", `${report.text.twentyMiB.upMs} / ${report.text.twentyMiB.downMs} ms`],
  ["GET /api/health ×200 in a row, median / worst", `${report.health200.medianMs} / ${report.health200.worstMs} ms`],
  [
    "GET /api/health ×50 at once, median / worst",
    `${report.health50AtOnce.medianMs} / ${report.health50AtOnce.worstMs} ms`,
  ],
  [
    "Streamed piece delay, ArrayBuffers, median / worst",
    `${report.streamedReply.median} / ${report.streamedReply.worst} ms`,
  ],
  [
    "Streamed piece delay, base64 text, median / worst",
    report.text.streamedReply
      ? `${report.text.streamedReply.median} / ${report.text.streamedReply.worst} ms`
      : "failed",
  ],
  ["The road the core's channels took", ROAD],
  ["Cancel to the provider seeing the end", `${report.cancel.ms} ms`],
  [
    "A change's answer (POST /api/lorebooks), of it the flush",
    `${report.amKill.changeAnswerMs} ms, ${report.amKill.changeFlushMs} ms`,
  ],
  ["Flush on pause", `${report.amKill.pauseFlushMs} ms`],
  [
    "Page after Home",
    report.background.ranAfterHomeMs === null
      ? `ran all 60 s (median tick ${report.background.medianGapMs} ms)`
      : `stopped after ${report.background.ranAfterHomeMs} ms`,
  ],
  [
    `A reply of ${report.behindHome.seconds} s behind Home: whole after, service gone after that`,
    `${report.behindHome.wholeAfterHomeMs} ms, ${report.behindHome.keptAfterTheReplyMs} ms`,
  ],
  ["Renderer ended to the core answering again", `${report.rendererEnded.readyAgainMs} ms`],
  [`100 ms timer over ${timerMinutes} min, worst lateness`, `${report.timer.worstLateMs} ms`],
  [
    "300 MiB read slowly: relay / page held at most",
    `${report.slowRead.relayHeldMaxBytes} / ${report.slowRead.pageHeldMaxBytes} bytes`,
  ],
];
console.log("\n| Emulator check | Number |\n| --- | --- |");
for (const [name, value] of table) console.log(`| ${name} | ${value} |`);
report.failures = failures;
saveReport();
if (failures.length) {
  say(`failed: ${failures.join("; ")}`);
  process.exit(1);
}
say("passed");
process.exit(0);
