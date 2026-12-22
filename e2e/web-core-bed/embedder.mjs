// The test bed's embedder for the core's page (#11270), served as the page's embedder.mjs in place of an app's. It
// hands the page what an app would, through the bed's stand-ins (stand-ins.ts, relay.ts): a WebSocket to each, which
// carries strings and ArrayBuffers as the app's web message channels do. The page uses the app's own halves for the
// files (device-files.mjs) and the HTTP (host-http.mjs) on them. Never ships.
import { startCorePage } from "./core-page.mjs";
import { openAppFiles } from "./device-files.mjs";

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

const { core } = startCorePage(
  channel("/bed/relay"),
  (async () => {
    // The app's web view gives its page this object; host-http.mjs reads it as it loads.
    globalThis.marinaraHostHttp = channel("/bed/http");
    const { createHostHttp } = await import("./host-http.mjs");
    const files = await openAppFiles({ channel: channel("/bed/files") });
    // The data folder is the whole tree, so the files the first start needs by hand sit where the core reads them.
    return { settings: { DATA_DIR: "/", LOG_LEVEL: "info" }, http: createHostHttp(), files };
  })(),
);

// The bed's own measuring channel: Node asks for `n` calls of the core's handleRelayed() with no relay between, to set
// against the same calls through the relay, and for the page's memory where the engine reports it.
const measure = channel("/bed/measure");
measure.addEventListener("message", async ({ data }) => {
  const { id, n, path } = JSON.parse(data);
  const served = await core;
  const times = [];
  for (let index = 0; index < n; index += 1) {
    const started = performance.now();
    const answer = await served.handleRelayed({
      method: "GET",
      path,
      headers: [["accept", "application/json"]],
      body: null,
      signal: new AbortController().signal,
    });
    await new Response(answer.body).arrayBuffer();
    times.push(performance.now() - started);
  }
  const memory = /** @type {any} */ (performance).memory;
  measure.postMessage(JSON.stringify({ id, times, usedJSHeapSize: memory?.usedJSHeapSize ?? null }));
});
