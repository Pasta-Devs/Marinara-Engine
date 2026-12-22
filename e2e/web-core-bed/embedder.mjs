// The test bed's embedder for the core's page (#11270), served as the page's embedder.mjs in place of an app's. It
// hands the page what an app would, through the bed's stand-ins (stand-ins.ts, relay.ts): a WebSocket to each, which
// carries strings and ArrayBuffers as the app's web message channels do. The page uses the app's own halves for the
// files (device-files.mjs) and the HTTP (host-http.mjs) on them. Never ships.
import { answerFiles } from "./core-hop.mjs";
import { startCorePage } from "./core-page.mjs";
import { openAppFiles } from "./device-files.mjs";
import { countTransfers } from "./transfers.mjs";

// The page's main thread, from before the core starts: its longest block since the bed last asked. Chromium reports
// long tasks (50 ms and over); in every engine a 10 ms timer's worst lateness shows shorter ones too.
const blocks = { longTaskMs: 0, timerLateMs: 0 };
const longTasks = globalThis.PerformanceObserver?.supportedEntryTypes?.includes("longtask") ?? false;
if (longTasks) {
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) blocks.longTaskMs = Math.max(blocks.longTaskMs, entry.duration);
  }).observe({ type: "longtask", buffered: true });
}
let due = performance.now() + 10;
setInterval(() => {
  const at = performance.now();
  blocks.timerLateMs = Math.max(blocks.timerLateMs, at - due);
  due = at + 10;
}, 10);

/** A WebSocket to the bed's server, with the port's shape. Messages sent before it opens wait for it. */
function channel(path) {
  const socket = new WebSocket(new URL(path, location.href.replace(/^http/u, "ws")));
  socket.binaryType = "arraybuffer";
  const queued = [];
  socket.addEventListener("open", () => {
    for (const message of queued.splice(0)) socket.send(message);
  });
  return {
    postMessage(message) {
      if (socket.readyState === WebSocket.OPEN) socket.send(message);
      else queued.push(message);
    },
    addEventListener(type, listener) {
      socket.addEventListener(type, listener);
    },
  };
}

/** @type {Promise<import("./device-files.mjs").DeviceFileBackend>} */
let files;
const page = startCorePage(
  channel("/bed/relay"),
  (async () => {
    // The app's web view gives its page this object; host-http.mjs reads it as it loads.
    globalThis.marinaraHostHttp = channel("/bed/http");
    const { createHostHttp } = await import("./host-http.mjs");
    files = openAppFiles({ channel: channel("/bed/files") });
    // No DATA_DIR: the data folder is where the core page puts it on a phone.
    return { settings: { LOG_LEVEL: "info" }, http: createHostHttp(), files: await files };
  })(),
);

/**
 * The same file calls on the page and through a worker that holds the core's worker's half of the files
 * (hop-worker.mjs), each `n` times, in ms, one after the other call by call; and the buffers each side sent with how
 * many it left detached.
 * @param {Array<{ name: string, op: string, args: unknown[], size?: number, n: number }>} calls
 */
async function timeHop(calls) {
  const backend = /** @type {any} */ (await files);
  const worker = new Worker(new URL("./hop-worker.mjs", import.meta.url), { type: "module" });
  const hop = new MessageChannel();
  const pageSent = countTransfers(hop.port1);
  answerFiles(hop.port1, backend);
  /** @param {object} message @param {Transferable[]} [transfer] @returns {Promise<any>} */
  const ask = (message, transfer = []) =>
    new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onerror = (event) => reject(new Error(event.message || "The hop's worker failed"));
      worker.postMessage(message, transfer);
    });
  try {
    worker.postMessage({ files: hop.port2 }, [hop.port2]);
    /** @type {Record<string, number[]>} */
    const onPage = {};
    /** @type {Record<string, number[]>} */
    const throughWorker = {};
    for (const call of calls) {
      const { name, op, args, size, n } = call;
      onPage[name] = [];
      for (let index = 0; index < n; index += 1) {
        const bytes = size ? new Uint8Array(size).fill(index + 1) : null;
        const begun = performance.now();
        await backend[op](...args, ...(bytes ? [bytes] : []));
        onPage[name].push(performance.now() - begun);
      }
      throughWorker[name] = (await ask({ call })).times;
    }
    const { transfers } = await ask({ done: true });
    const { sent, detached } = pageSent;
    return { onPage, throughWorker, transfers: { page: { sent, detached }, worker: transfers } };
  } finally {
    worker.terminate();
    hop.port1.close();
  }
}

// The bed's own measuring channel: Node asks for calls of the core with no relay between, to set against the same
// calls through the relay, for the page's longest main-thread block, and for file calls through a worker.
const measure = channel("/bed/measure");
measure.addEventListener("message", async ({ data }) => {
  const question = JSON.parse(data);
  let answer;
  if (question.kind === "block") {
    answer = { ...blocks, longTasks };
    blocks.longTaskMs = 0;
    blocks.timerLateMs = 0;
  } else if (question.kind === "hop") answer = await timeHop(question.calls);
  else answer = await page.timeDirect(question.n, question.path);
  measure.postMessage(JSON.stringify({ ...answer, id: question.id }));
});
