// @ts-check
// How long a message between the Engine's core and the Android app waits for the app's UI thread (#11270), on an
// emulator. No npm dependencies. CI runs it (.github/workflows/mobile-app.yml) after emulator-core.mjs.
//
//   node mobile/scripts/emulator-channels.mjs <debug apk> [--out <dir>]
//
// The app's three channels to the core's page are called on the UI thread and may answer only from it. This measures
// what that costs, and what web message ports with their callback on a thread of their own would cost in their place
// (ChannelProbe.java opens two beside the channels, one kept on the page's main thread and one handed to its worker).
// A stand-in core in the page's worker (emulator-channels-page.mjs) calls the app's files, reads a stream over the app's
// HTTP and streams an answer through the relay, all at once, a message every 20 ms, over the core page's real modules:
// - with nothing else going on;
// - while the UI thread is held for 2 seconds, three times;
// - while a script on the connect screen runs for 2 seconds, three times: the app's web views share one renderer
//   process, and pages in it share its main thread;
// - while something turns on the connect screen, which makes Android draw frame after frame.
// Then it opens the Engine's interface on the real core, and times a request through the relay and messages to the UI
// thread with something turning on Home and with nothing.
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
  deviceNow,
  driver,
  forwardDriver,
  frames,
  HOST,
  lightenDrawing,
  openPage,
  PACKAGE,
  ready,
  request,
  round,
  sleep,
  spread,
  startApp,
  state,
  waitFor,
} from "./emulator-kit.mjs";

const CORE_ORIGIN = "https://marinara-core.invalid";
const APP_ORIGIN = "https://localhost";
const INTERFACE = "http://127.0.0.1:27860";
/** How long each part measures, and how long the UI thread or a script is held. */
const PART_MS = 14_000;
const HOLD_MS = 2_000;
const HOLDS = 3;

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

/** Runs `work`, and answers how often the app drew a frame meanwhile, in ms, or null when it drew none. @param {() => Promise<any>} work */
async function whileDrawing(work) {
  const [before, started] = [frames(), Date.now()];
  const result = await work();
  const drawn = frames() - before;
  return { result, frameMs: drawn ? round((Date.now() - started) / drawn) : null };
}

/** Something small that turns on a page without end, as a button's spinner does, and what stops it. */
const TURN = `(() => {
  const one = document.createElement("div");
  one.id = "qc-turning";
  Object.assign(one.style, { position: "fixed", top: "50%", left: "50%", width: "24px", height: "24px", zIndex: 9999,
    border: "3px solid #fff", borderTopColor: "transparent", borderRadius: "50%" });
  document.body.append(one);
  one.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 1000, iterations: Infinity });
  return true;
})()`;
const STILL = `document.getElementById("qc-turning").remove(), true`;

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
  await app.run(TURN);
  await sleep(1_000);
  const { waits, result } = await measure(() => whileDrawing(() => driver({ cmd: "posts", ms: 6_000 })));
  await app.run(STILL);
  report.turning = { frameMs: result.frameMs, ...spreads(waits) };
  report.turning.ordinaryPost = spread(result.result.ordinary);
  report.turning.asynchronousPost = spread(result.result.asynchronous);
  note(JSON.stringify(report.turning));
}
core.close();
app.close();

say("the Engine's interface on the real core: Home still, then with something turning on it");
{
  const after = await deviceNow();
  startApp("--es", "core", "interface");
  await ready(after);
  const home = await openPage(`${INTERFACE}/`, 9346);
  await waitFor(
    "the interface's Home",
    () =>
      home.run(
        `Boolean(document.querySelector('[aria-label="Home"]')) && (document.getElementById("root")?.innerText.trim().length ?? 0) > 20`,
      ),
    120_000,
  );
  await sleep(5_000);
  const sample = async () => {
    const { result: posts, frameMs } = await whileDrawing(() => driver({ cmd: "posts", ms: 6_000 }));
    const health = await driver({
      cmd: "bench",
      path: "/api/health",
      count: 20,
      headers: [["accept", "application/json"]],
    });
    return {
      frameMs,
      ordinaryPost: spread(posts.ordinary),
      asynchronousPost: spread(posts.asynchronous),
      request: spread(health.times),
    };
  };
  // Home's own decorations move until 30 seconds without input: stopped here, so that "still" is still.
  await home.run(`(() => {
    const one = document.createElement("style");
    one.textContent = "* { animation: none !important; transition: none !important; }";
    document.head.append(one);
    return true;
  })()`);
  await sleep(1_000);
  report.homeStill = await sample();
  await home.run(TURN);
  await sleep(1_000);
  report.homeTurning = await sample();
  await home.run(STILL);
  note(`still: ${JSON.stringify(report.homeStill)}`);
  note(`turning: ${JSON.stringify(report.homeTurning)}`);
  home.close();
}

startApp("--es", "core", "stop");
await sleep(1_000);
adb("shell", "am", "force-stop", PACKAGE);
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
console.log("\n| Home on the real core, in ms: median / longest | Still | Something turning |\n| --- | --- | --- |");
console.log(`| A frame every | ${report.homeStill.frameMs ?? "none drawn"} | ${report.homeTurning.frameMs} |`);
for (const [key, name] of [
  ["request", "GET /api/health through the relay"],
  ["ordinaryPost", "An ordinary message to the UI thread"],
  ["asynchronousPost", "An asynchronous message to the UI thread"],
]) {
  console.log(`| ${name} | ${pair(report.homeStill[key])} | ${pair(report.homeTurning[key])} |`);
}
say("measured");
process.exit(0);
