// @ts-check
// How long a message between the Engine's core and the Android app waits for the app's UI thread (#11270), on an
// emulator, over each of the two roads its channels have, and who may open a socket. No npm dependencies. CI runs it
// (.github/workflows/mobile-app.yml) after emulator-core.mjs.
//
//   node mobile/scripts/emulator-channels.mjs <debug apk> [--out <dir>]
//
// The core's three channels to the app go over sockets of its worker (CoreSockets.java), or over the web view's message
// listeners, which are called on the UI thread and may answer only from it, where a socket does not open. A stand-in
// core in the page's worker (emulator-channels-page.mjs) reads a stream over the app's HTTP and streams an answer
// through the relay, a message every 20 ms on each, and calls the app's files, each call 20 ms after the last one's
// answer. All go at once, over the core page's real modules, first on the listeners and then on the sockets:
// - with nothing else going on;
// - while the UI thread is held for 2 seconds, three times;
// - while a script on the connect screen runs for 2 seconds, three times: the app's web views share one renderer
//   process, and pages in it share its main thread;
// - while something turns on the connect screen, which makes Android draw frame after frame.
// It fails when a message on a socket waits for the held UI thread or the running script, and when one on a listener
// does not wait for the UI thread, since the hold then measured nothing.
// Then it takes 20 MiB through the relay each way, and tries to open sockets as another app on the phone would
// (emulator-sockets.mjs).
// With `adb shell setprop debug.marinara.sockets off` it runs the listeners' part alone and checks that the app has no
// socket server.
// emulator-interface.mjs times a request and a backup of the real core with something turning on Home.
// The other numbers are reported and fail nothing. They come from an emulator on a PC processor, drawn as in
// emulator-interface.mjs: they compare the roads with each other. It prints a table and writes channels.json to --out.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  adb,
  clockOffset,
  driver,
  forwardDriver,
  HOST,
  lightenDrawing,
  openPage,
  PACKAGE,
  ready,
  request,
  round,
  SOCKETS,
  sleep,
  spread,
  startApp,
  state,
  turn,
  waitFor,
  whileDrawing,
} from "./emulator-kit.mjs";
import { strangers } from "./emulator-sockets.mjs";

const CORE_ORIGIN = "https://marinara-core.invalid";
const APP_ORIGIN = "https://localhost";
/** How long each part measures, and how long the UI thread or a script is held. */
const PART_MS = 14_000;
const HOLD_MS = 2_000;
const HOLDS = 3;
/**
 * The longest a message on a socket may take while the UI thread or a script is held. One that waited for it takes the
 * whole hold, so this is half of that: a slow runner took a quarter of a second once (#11421).
 */
const MOST_MS = HOLD_MS / 2;
const TWENTY_MIB = 20 << 20;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string", default: "/tmp/mobile-qc" } },
});
const [apk] = positionals;
if (!apk) throw new Error("Usage: emulator-channels.mjs <debug apk> [--out <dir>]");
const out = values.out ?? "/tmp/mobile-qc";
mkdirSync(out, { recursive: true });

const say = (/** @type {string} */ text) => console.log(`[channels] ${text}`);
const note = (/** @type {string} */ text) => console.log(`[channels]   ${text}`);
/** @type {Record<string, any>} */
const report = { started: new Date().toISOString(), partMs: PART_MS, holdMs: HOLD_MS };

/** The time every 20 ms, for as long as the app reads. */
const server = createServer((_, response) => {
  response.writeHead(200, { "content-type": "text/plain" });
  const timer = setInterval(() => response.write(`${Date.now()};`), 20);
  response.on("close", () => clearInterval(timer));
}).listen(0, "0.0.0.0");
await once(server, "listening");
const serverPort = /** @type {import("node:net").AddressInfo} */ (server.address()).port;

/** The page half, whose imports the app serves at the core's origin. */
const PAGE = readFileSync(new URL("./emulator-channels-page.mjs", import.meta.url), "utf8")
  .replaceAll('from "../core/', `from "${CORE_ORIGIN}/`)
  .replaceAll('from "../connect/', `from "${CORE_ORIGIN}/connect/`);

/** What is timed, by the name it has in the report, and how the table calls it. */
const WAYS = {
  file: "A file call, there and back",
  http: "A piece of a provider's reply",
  relay: "A piece of an answer to the interface",
};
/** The roads, by the driver's names for them. */
const ROADS = /** @type {const} */ ({ listener: "the web view's listener", socket: "a socket" });
/** @typedef {Record<string, Array<[number, number]>>} Waits when each message was sent, on the device's clock, and how long it took */

/**
 * One part: everything timed for PART_MS while `work` runs, which starts after 2 seconds.
 * @template T
 * @param {() => Promise<T>} work @returns {Promise<{ waits: Waits, result: T }>}
 */
async function measure(work) {
  const offset = (await clockOffset()).offset;
  const answering = request({ path: `/${PART_MS}` });
  await sleep(2_000);
  const result = await work();
  const { head, body, trailer } = await answering;
  assert.equal(head.status, 200, JSON.stringify(head));
  assert.equal(trailer.error, null, trailer.error);
  const text = body.toString("latin1");
  const line = text.indexOf("\n");
  const { fileCalls, httpPieces } = JSON.parse(text.slice(line + 1));
  // Each time in the answer reached the app with the read that held its last byte.
  /** @type {Array<[number, number]>} */
  const relay = [];
  let read = 0;
  let bytes = trailer.reads[0][1];
  for (let at = 0; at < line; at = text.indexOf(";", at) + 1) {
    const end = text.indexOf(";", at);
    while (bytes <= end) bytes += trailer.reads[++read][1];
    const sent = Number(text.slice(at, end));
    relay.push([sent, trailer.reads[read][0] - sent]);
  }
  /** @type {(pairs: number[][], shift?: number) => Array<[number, number]>} */
  const between = (pairs, shift = 0) => pairs.map(([sent = NaN, came = NaN]) => [sent + shift, came - sent - shift]);
  const waits = {
    file: between(fileCalls),
    http: between(httpPieces, offset),
    relay,
  };
  for (const [way, list] of Object.entries(waits)) assert.ok(list.length > 20, `${way} was timed (${list.length})`);
  return { waits, result };
}

/** @param {Waits} waits */
const spreads = (waits) =>
  Object.fromEntries(Object.entries(waits).map(([way, list]) => [way, spread(list.map(([, ms]) => ms))]));
/**
 * The longest wait of a message sent in each hold, or just before it.
 * @param {Waits} waits @param {Array<{ from: number, to: number }>} holds
 */
const duringHolds = (waits, holds) =>
  Object.fromEntries(
    Object.entries(waits).map(([way, list]) => [
      way,
      holds.map(({ from, to }) => {
        const sent = list.filter(([at]) => at >= from - 100 && at <= to);
        return sent.length ? round(Math.max(...sent.map(([, ms]) => ms))) : null;
      }),
    ]),
  );

/** Starts the checks' page anew, with the stand-in core on one road. @param {keyof typeof ROADS} road */
async function standIn(road) {
  startApp("--es", "core", "stop");
  await waitFor("the last core to go", async () => !(await state()).core, 20_000);
  const { now } = await state();
  startApp("--es", "core", "check");
  const core = await openPage(`${CORE_ORIGIN}/check.html`, 9347);
  // Without the page's policy it takes this script's module as a blob.
  await core.send("Page.setBypassCSP", { enabled: true });
  await core.run("window.qcOld = true");
  await core.send("Page.reload", { ignoreCache: true });
  await waitFor("the checks' page again", () => core.run("document.readyState === 'complete' && !window.qcOld"));
  await core.run(`(async () => {
    const address = URL.createObjectURL(new Blob([${JSON.stringify(PAGE)}], { type: "text/javascript" }));
    return (await import(address)).openChannels(address, "http://${HOST}:${serverPort}/", ${road === "socket"});
  })()`);
  await ready(now, 30_000);
  return core;
}

/** The four parts and 20 MiB each way, on one road. @param {keyof typeof ROADS} road */
async function measureOn(road) {
  /** @type {Record<string, any>} */
  const found = {};
  say(`on ${ROADS[road]}: nothing else going on`);
  {
    const { waits } = await measure(async () => undefined);
    found.still = spreads(waits);
    note(JSON.stringify(found.still));
    const { roads } = await state();
    assert.deepEqual(roads, { relay: road, files: road, http: road }, "the road each channel took");
  }

  say(`on ${ROADS[road]}: the UI thread held for ${HOLD_MS} ms, ${HOLDS} times`);
  {
    const { waits, result } = await measure(async () => {
      const holds = [];
      for (let index = 0; index < HOLDS; index += 1) {
        holds.push(await driver({ cmd: "hold", ms: HOLD_MS }));
        await sleep(1_500);
      }
      return holds;
    });
    for (const { from, to } of result) assert.ok(to - from >= HOLD_MS, "the UI thread was held");
    found.uiThreadHeld = duringHolds(waits, result);
    note(JSON.stringify(found.uiThreadHeld));
  }

  say(`on ${ROADS[road]}: a script on the connect screen running for ${HOLD_MS} ms, ${HOLDS} times`);
  {
    const { waits, result } = await measure(async () => {
      const holds = [];
      for (let index = 0; index < HOLDS; index += 1) {
        holds.push(
          await app.run(
            `(() => { const from = Date.now(); while (Date.now() - from < ${HOLD_MS}); return { from, to: Date.now() }; })()`,
          ),
        );
        await sleep(1_500);
      }
      return holds;
    });
    found.scriptRunning = duringHolds(waits, result);
    note(JSON.stringify(found.scriptRunning));
  }

  say(`on ${ROADS[road]}: something turning on the connect screen`);
  {
    await turn(app, true);
    const { waits, result } = await measure(() => whileDrawing(() => sleep(6_000)));
    await turn(app, false);
    found.turning = { frameMs: result.frameMs, ...spreads(waits) };
    note(JSON.stringify(found.turning));
  }

  say(`on ${ROADS[road]}: 20 MiB each way, nothing else going on`);
  {
    const relay = (/** @type {object} */ ask) => driver({ cmd: "bench", count: 3, ...ask });
    const down = await relay({ method: "POST", path: "/take", bytes: TWENTY_MIB });
    const up = await relay({ path: `/send/${TWENTY_MIB}` });
    found.twentyMiB = { toTheApp: Math.round(up.medianMs), fromTheApp: Math.round(down.medianMs) };
    note(JSON.stringify(found.twentyMiB));
  }
  return found;
}

say(`installing ${apk}`);
adb("install", "-r", apk);
adb("shell", "pm", "clear", PACKAGE);
report.screen = lightenDrawing();
startApp("--es", "core", "check");
forwardDriver();
// However this ends, the app ends too.
process.on("exit", () => adb("shell", "am", "force-stop", PACKAGE));
const app = await openPage(`${APP_ORIGIN}/`, 9346);
await waitFor("the connect screen", () => app.run("document.readyState === 'complete'"));
report.webView = (await state()).webView;
note(`Android System WebView ${report.webView}`);

/** The page asks as the core's does (android-sockets.mjs). @param {Awaited<ReturnType<typeof standIn>>} core */
const invite = (core) =>
  core.run(`import("${CORE_ORIGIN}/android-sockets.mjs").then((m) => m.askForSockets(marinaraDeviceFiles))`);

/** @type {Partial<Record<keyof typeof ROADS, Awaited<ReturnType<typeof measureOn>>>>} */
const roads = {};
report.roads = roads;
{
  const core = await standIn("listener");
  roads.listener = await measureOn("listener");
  // The listeners need no hold to be trusted, but the sockets' numbers do: these show that it holds the UI thread.
  for (const [way, longest] of Object.entries(roads.listener.uiThreadHeld)) {
    for (const ms of longest) assert.ok(ms > MOST_MS, `on a listener, ${way} waited for the held UI thread (${ms} ms)`);
  }
  if (!SOCKETS) assert.equal(await invite(core), null, "with the sockets off the app has no server for them");
  core.close();
}
if (SOCKETS) {
  const core = await standIn("socket");
  roads.socket = await measureOn("socket");
  for (const [what, found] of [
    ["the held UI thread", roads.socket.uiThreadHeld],
    ["a script on another page", roads.socket.scriptRunning],
  ]) {
    for (const [way, longest] of Object.entries(found)) {
      for (const ms of longest)
        assert.ok(ms !== null && ms < MOST_MS, `on a socket, ${way} does not wait for ${what} (${ms} ms)`);
    }
  }
  say("who may open a socket, tried from outside the app");
  report.strangers = await strangers(() => invite(core));
  for (const [what, answer] of Object.entries(report.strangers)) note(`${what}: ${answer}`);
  // The stand-in core's own sockets ended with the first new secret, and it goes on over the listeners.
  await waitFor(
    "the stand-in core on the listeners",
    async () => {
      const now = await state();
      return now.state === "ready" && now.roads.relay === "listener";
    },
    10_000,
  );
  const { head, body } = await request({ path: "/1000" });
  assert.equal(head.status, 200, JSON.stringify(head));
  assert.ok(JSON.parse(body.toString("latin1").split("\n")[1] ?? "").fileCalls.length > 5, "its files answer");
  assert.deepEqual((await state()).roads, { relay: "listener", files: "listener", http: "listener" });
  note("the core whose sockets ended goes on over the listeners");
  core.close();
}
app.close();

startApp("--es", "core", "stop");
await sleep(1_000);
server.closeAllConnections();
server.close();
report.finished = new Date().toISOString();
writeFileSync(join(out, "channels.json"), `${JSON.stringify(report, null, 2)}\n`);

const pair = (/** @type {ReturnType<typeof spread>} */ one) => `${one.median} / ${one.worst}`;
const all = (/** @type {Array<number | null>} */ list) => list.map((ms) => ms ?? "none sent").join(", ");
console.log(
  `\n| A message's wait, in ms | Road | Still: median / longest | UI thread held ${HOLD_MS}: longest in each | ` +
    `A script running ${HOLD_MS}: longest in each | Something turning: median / longest |`,
);
console.log("| --- | --- | --- | --- | --- | --- |");
for (const [way, name] of Object.entries(WAYS)) {
  for (const [road, one] of Object.entries(roads)) {
    console.log(
      `| ${name} | ${road} | ${pair(one.still[way])} | ${all(one.uiThreadHeld[way])} | ` +
        `${all(one.scriptRunning[way])} | ${pair(one.turning[way])} |`,
    );
  }
}
const frame = Object.entries(roads).map(([road, one]) => `${one.turning.frameMs} ms (${road})`);
console.log(`\nA frame while something turned: every ${frame.join(", ")}`);
console.log("\n| 20 MiB through the relay, in ms (median of three) | To the app | From the app |\n| --- | --- | --- |");
for (const [road, { twentyMiB }] of Object.entries(roads))
  console.log(`| ${road} | ${twentyMiB.toTheApp} | ${twentyMiB.fromTheApp} |`);
if (report.strangers) {
  console.log("\n| Another program on the phone, with | The app's answer |\n| --- | --- |");
  for (const [what, answer] of Object.entries(report.strangers)) console.log(`| ${what} | ${answer} |`);
}
say("passed");
process.exit(0);
