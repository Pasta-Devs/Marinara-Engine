// @ts-check
// How long a message between the Engine's core and the Android app waits for the app's UI thread (#11270), on an
// emulator. No npm dependencies. CI runs it (.github/workflows/mobile-app.yml) after emulator-core.mjs.
//
//   node mobile/scripts/emulator-channels.mjs <debug apk> [--out <dir>]
//
// The app's three channels to the core's page are called on the UI thread and may answer only from it. This measures
// what that costs, and what web message ports with their callback on a thread of their own would cost in their place
// (ChannelProbe.java opens two beside the channels, one kept on the page's main thread and one handed to its worker).
// A stand-in core in the page's worker (emulator-channels-page.mjs) reads a stream over the app's HTTP and streams an
// answer through the relay, a message every 20 ms on each, and calls the app's files, each call 20 ms after the last
// one's answer. All go at once, over the core page's real modules:
// - with nothing else going on;
// - while the UI thread is held for 2 seconds, three times;
// - while a script on the connect screen runs for 2 seconds, three times: the app's web views share one renderer
//   process, and pages in it share its main thread;
// - while something turns on the connect screen, which makes Android draw frame after frame.
// Beside them, at the same time, it times a socket on 127.0.0.1 between the app and a worker of a web view of its own
// (emulator-sockets.mjs), then 20 MiB over it, what opening it costs, what becomes of it while the app is away, and who
// may reach it.
// emulator-interface.mjs times a request to the real core with something turning on Home.
// It reports. It fails only when it could not measure: how long is too long is for the change that shortens a wait.
// The numbers come from an emulator on a PC processor, drawn as in emulator-interface.mjs: they compare the ways with
// each other. It prints a table and writes channels.json to --out.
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
  request,
  round,
  sleep,
  spread,
  startApp,
  state,
  turn,
  waitFor,
  whileDrawing,
} from "./emulator-kit.mjs";
import { openSockets, SOCKET_WAYS, socketLines } from "./emulator-sockets.mjs";

const CORE_ORIGIN = "https://marinara-core.invalid";
const APP_ORIGIN = "https://localhost";
/** How long each part measures, and how long the UI thread or a script is held. */
const PART_MS = 14_000;
const HOLD_MS = 2_000;
const HOLDS = 3;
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

/** Each way a message goes, by the name it has in the report, and how the table calls it. */
const WAYS = {
  file: "A file call, there and back",
  http: "A piece of a provider's reply",
  relay: "A piece of an answer to the interface",
  portPageToApp: "Port on the page's main thread: page to app",
  portAppToPage: "Port on the page's main thread: app to page",
  portWorkerToApp: "Port in the core's worker: worker to app",
  portAppToWorker: "Port in the core's worker: app to worker",
  ...SOCKET_WAYS,
};
/** @typedef {Record<string, Array<[number, number]>>} Waits when each message was sent, on the device's clock, and how long it took */

/**
 * One part: everything timed for PART_MS while `work` runs, which starts after 2 seconds.
 * @template T
 * @param {() => Promise<T>} work @returns {Promise<{ waits: Waits, result: T }>}
 */
async function measure(work) {
  const offset = (await clockOffset()).offset;
  report.portFeatures = await driver({ cmd: "ports", ms: PART_MS });
  await sleep(300);
  const overSockets = sockets.time(PART_MS);
  const answering = request({ path: `/${PART_MS}` });
  await sleep(2_000);
  const result = await work();
  const { head, body, trailer } = await answering;
  assert.equal(head.status, 200, JSON.stringify(head));
  assert.equal(trailer.error, null, trailer.error);
  const text = body.toString("latin1");
  const line = text.indexOf("\n");
  const { fileCalls, httpPieces, port: inWorker } = JSON.parse(text.slice(line + 1));
  const onPage = await core.run("globalThis.qcPort");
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
    portPageToApp: between(onPage.echoes),
    portAppToPage: between(onPage.pushes),
    portWorkerToApp: between(inWorker.echoes),
    portAppToWorker: between(inWorker.pushes),
    ...(await overSockets),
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

say(`installing ${apk}`);
adb("install", "-r", apk);
adb("shell", "pm", "clear", PACKAGE);
report.screen = lightenDrawing();
startApp("--es", "core", "check");
forwardDriver();
const app = await openPage(`${APP_ORIGIN}/`, 9346);
await waitFor("the connect screen", () => app.run("document.readyState === 'complete'"));
const core = await openPage(`${CORE_ORIGIN}/check.html`, 9347);
// Without the page's policy it takes this script's module as a blob.
await core.send("Page.setBypassCSP", { enabled: true });
await core.run("window.qcOld = true");
await core.send("Page.reload", { ignoreCache: true });
await waitFor("the checks' page again", () => core.run("document.readyState === 'complete' && !window.qcOld"));
report.webView = (await state()).webView;
await core.run(`(async () => {
  const address = URL.createObjectURL(new Blob([${JSON.stringify(PAGE)}], { type: "text/javascript" }));
  return (await import(address)).openChannels(address, "http://${HOST}:${serverPort}/", ${PART_MS});
})()`);
await waitFor("the stand-in core", async () => (await state()).state === "ready", 30_000);
// However this ends, the app and with it the socket probe's server end too.
process.on("exit", () => adb("shell", "am", "force-stop", PACKAGE));
const sockets = await openSockets();

say("nothing else going on");
{
  const { waits } = await measure(async () => undefined);
  report.still = spreads(waits);
  report.portMessage = await core.run("globalThis.qcPortSender");
  note(`Android System WebView ${report.webView}; ports: ${JSON.stringify(report.portFeatures)}`);
  note(`the message that brings a port, as the page sees it: ${JSON.stringify(report.portMessage)}`);
  note(JSON.stringify(report.still));
}

say(`the UI thread held for ${HOLD_MS} ms, ${HOLDS} times`);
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
  report.uiThreadHeld = duringHolds(waits, result);
  note(JSON.stringify(report.uiThreadHeld));
}

say(`a script on the connect screen running for ${HOLD_MS} ms, ${HOLDS} times`);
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
  report.scriptRunning = duringHolds(waits, result);
  note(JSON.stringify(report.scriptRunning));
}

say("something turning on the connect screen");
{
  await turn(app, true);
  const { waits, result } = await measure(() => whileDrawing(() => sleep(6_000)));
  await turn(app, false);
  report.turning = { frameMs: result.frameMs, ...spreads(waits) };
  note(JSON.stringify(report.turning));
}

const socketsStarted = Date.now();
say("20 MiB each way, nothing else going on");
{
  const relay = (/** @type {object} */ ask) => driver({ cmd: "bench", count: 3, ...ask });
  const up = await relay({ method: "POST", path: "/take", bytes: TWENTY_MIB });
  const down = await relay({ path: `/send/${TWENTY_MIB}` });
  report.twentyMiB = {
    relayUp: Math.round(up.medianMs),
    relayDown: Math.round(down.medianMs),
    ...(await sockets.throughput()),
  };
  note(JSON.stringify(report.twentyMiB));
}

say("a socket on 127.0.0.1: opening it, leaving the app, and who may reach it");
report.sockets = {
  // Android picks the ports of outgoing connections from this range, so nothing here may count on one in it.
  outgoingPorts: adb("shell", "cat /proc/sys/net/ipv4/ip_local_port_range 2>&1 || true").replace(/\s+/g, " to "),
  opening: await sockets.opening(HOLD_MS),
  away: await sockets.away(),
  strangers: await sockets.strangers(),
  reach: await sockets.reach(),
};
await sockets.close();
report.sockets.seconds = Math.round((Date.now() - socketsStarted) / 1000);
note(`the ports Android gives to outgoing connections: ${report.sockets.outgoingPorts}`);
note(`the parts about the socket alone took ${report.sockets.seconds} s`);
core.close();
app.close();

startApp("--es", "core", "stop");
await sleep(1_000);
server.closeAllConnections();
server.close();
report.finished = new Date().toISOString();
writeFileSync(join(out, "channels.json"), `${JSON.stringify(report, null, 2)}\n`);

const pair = (/** @type {ReturnType<typeof spread>} */ one) => `${one.median} / ${one.worst}`;
console.log(
  `\n| A message's wait, in ms | Still: median / longest | UI thread held ${HOLD_MS}: longest in each | ` +
    `A script running ${HOLD_MS}: longest in each | Something turning (a frame every ${report.turning.frameMs}): median / longest |`,
);
console.log("| --- | --- | --- | --- | --- |");
for (const [way, name] of Object.entries(WAYS)) {
  const [held, script] = [report.uiThreadHeld[way], report.scriptRunning[way]].map((all) =>
    all.map((/** @type {number | null} */ ms) => ms ?? "none sent").join(", "),
  );
  console.log(`| ${name} | ${pair(report.still[way])} | ${held} | ${script} | ${pair(report.turning[way])} |`);
}
const { twentyMiB } = report;
console.log("\n| 20 MiB in 64 KiB pieces, in ms (median of three) | To the app | From the app |\n| --- | --- | --- |");
console.log(`| Through the relay, to a stand-in core | ${twentyMiB.relayDown} | ${twentyMiB.relayUp} |`);
console.log(`| WebSocket in a worker | ${twentyMiB.socketUp} | ${twentyMiB.socketDown} |`);
console.log(`| fetch in a worker | ${twentyMiB.fetchUp} | ${twentyMiB.fetchDown} |\n`);
for (const line of socketLines(report.sockets)) console.log(line.startsWith("|") || !line ? line : `- ${line.trim()}`);
say("measured");
process.exit(0);
