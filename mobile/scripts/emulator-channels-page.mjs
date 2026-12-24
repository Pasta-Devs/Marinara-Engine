// @ts-check
// What emulator-channels.mjs runs in the core's web view, on the debug build's check page: the core page's own path for
// all three channels, with a stand-in core that times them. The page half (openChannels) gives the web view's objects to
// the real modules and starts this same module as its worker, as core-page.mjs starts core-worker.mjs; the worker half
// answers a request with a stream that carries the time every 20 ms, while it calls the app's files and reads a stream
// over the app's HTTP. Every message so takes the way the core's own take: worker, page, app. The script loads this file
// as a blob, with the two folders below replaced by the addresses the app serves them at.
import { hostCoreWorker, serveCoreWorker } from "../core/core-hop.mjs";
import { openAppFiles } from "../core/device-files.mjs";
import { createHostHttp } from "../connect/host-http.mjs";

/** @typedef {import("../core/core-hop.mjs").HandOver} HandOver */

const EVERY_MS = 20;
/** How long after a port's last message its answers may still come: longer than any wait measured. */
const LEAVE_MS = 3_000;
const FILE = "qc-channels.bin";
const PIECE = 64 * 1024;
/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** `left` zeros, 64 KiB each time more are asked for. @param {number} left */
const zeros = (left) =>
  new ReadableStream({
    pull(controller) {
      if (left <= 0) return controller.close();
      controller.enqueue(new Uint8Array(Math.min(PIECE, left)));
      left -= PIECE;
    },
  });

/**
 * The page half. `address` is this module's own, `server` a stream of times on the runner. Ports that the app posts
 * (ChannelProbe.java) are timed for `ms`: one here, on the page's main thread, one in the worker.
 * @param {string} address @param {string} server @param {number} ms
 */
export async function openChannels(address, server, ms) {
  const scope = /** @type {any} */ (globalThis);
  const worker = new Worker(address, { type: "module" });
  hostCoreWorker({
    port: scope.marinaraCoreRelay,
    worker,
    policy: "",
    handOver: { settings: { SERVER: server }, http: createHostHttp(), files: await openAppFiles() },
    onState: () => undefined,
    whyStopped: (event) => String(event.message),
  });
  addEventListener("message", ({ data, ports, source, origin }) => {
    if (typeof data !== "string" || !data.startsWith("qc-port-") || !ports[0]) return;
    // What tells the app's message from one another window sent.
    scope.qcPortSender = { source: source === null ? "null" : "a window", origin };
    if (data === "qc-port-page") scope.qcPort = timePort(ports[0], ms);
    else worker.postMessage({ t: "qcPort", port: ports[0], ms }, [ports[0]]);
  });
  return true;
}

/**
 * A port's messages for `ms`: each sent here with the time and echoed by the app, [sent, read by the app, back], and
 * each the app posted on its own, [posted, arrived].
 * @param {MessagePort} port @param {number} ms
 */
async function timePort(port, ms) {
  /** @type {number[][]} */
  const echoes = [];
  /** @type {number[][]} */
  const pushes = [];
  port.onmessage = ({ data }) => {
    const [kind, ...times] = String(data).split(" ");
    (kind === "echo" ? echoes : pushes).push([...times.map(Number), Date.now()]);
  };
  const timer = setInterval(() => port.postMessage(String(Date.now())), EVERY_MS);
  await sleep(ms);
  clearInterval(timer);
  await sleep(LEAVE_MS);
  return { echoes, pushes };
}

/** Reads part of a small file again and again: [asked, answered]. @param {HandOver["files"]} files @param {number} until */
async function timeFiles(files, until) {
  const calls = [];
  while (Date.now() < until) {
    const asked = Date.now();
    await files.readPart(FILE, 0, 1024);
    calls.push([asked, Date.now()]);
    await sleep(EVERY_MS);
  }
  return calls;
}

/** Reads the server's stream of times: [sent on the server's clock, arrived]. @param {HandOver["http"]} http @param {string} server @param {number} until */
async function timeHttp(http, server, until) {
  const stop = new AbortController();
  const { body } = await http.request({
    url: server,
    method: "GET",
    headers: [],
    body: null,
    connectTo: null,
    headersTimeoutMs: 0,
    idleTimeoutMs: 0,
    signal: stop.signal,
  });
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const pieces = [];
  let text = "";
  while (Date.now() < until) {
    const { done, value } = await reader.read();
    if (done) break;
    const arrived = Date.now();
    const times = (text + decoder.decode(value, { stream: true })).split(";");
    text = times.pop() ?? "";
    for (const sent of times) pieces.push([Number(sent), arrived]);
  }
  stop.abort();
  return pieces;
}

// The worker half.
const scope = /** @type {any} */ (globalThis);
if (typeof scope.WorkerGlobalScope === "function" && scope instanceof scope.WorkerGlobalScope) {
  /** @type {ReturnType<typeof timePort> | null} */
  let port = null;
  scope.addEventListener("message", (/** @type {MessageEvent} */ { data }) => {
    if (data.t === "qcPort") port = timePort(data.port, data.ms);
  });
  serveCoreWorker(scope, async ({ handOver }) => {
    const { settings, files, http } = await handOver;
    const encoder = new TextEncoder();
    await files.write(FILE, new Uint8Array(1024));
    return {
      flush: async () => undefined,
      close: async () => undefined,
      /**
       * GET /<ms>: the time every 20 ms for that long, then a line with what was timed meanwhile. GET /send/<bytes>: that
       * many bytes. POST /take: reads its body.
       */
      handleRelayed: async (
        /** @type {{ path: string, body: ReadableStream<Uint8Array> | null }} */ { path, body: upload },
      ) => ({
        status: 200,
        statusText: "OK",
        headers: [],
        body: path.startsWith("/send/")
          ? zeros(Number(path.slice(6)))
          : new ReadableStream({
              async start(controller) {
                if (upload) {
                  const reader = upload.getReader();
                  while (!(await reader.read()).done);
                  return controller.close();
                }
                const until = Date.now() + Number(path.slice(1));
                const ticks = setInterval(() => controller.enqueue(encoder.encode(`${Date.now()};`)), EVERY_MS);
                const timed = Promise.all([timeFiles(files, until), timeHttp(http, String(settings.SERVER), until)]);
                await sleep(until - Date.now());
                clearInterval(ticks);
                const [fileCalls, httpPieces] = await timed;
                controller.enqueue(encoder.encode(`\n${JSON.stringify({ fileCalls, httpPieces, port: await port })}`));
                port = null;
                controller.close();
              },
            }),
      }),
    };
  });
}
