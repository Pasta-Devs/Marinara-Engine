// @ts-check
// The core's page (#11270): the page an app runs the Engine's core in, apart from the interface. index.html loads one
// script, embedder.mjs, which whoever embeds the page supplies: an app's passes its plugins' halves (device-files.mjs,
// the HTTP's host-http.mjs and the relay's port), the test bed's passes stand-ins (e2e/web-core-bed/). It calls
// startCorePage() once. The page then:
// - starts the core in a module worker of its own (core-worker.mjs), so that nothing the core does holds the page's
//   main thread, which on Android the interface's page shares (#11330). The core, the relay's protocol
//   (relay-protocol.mjs) and every body run there, and the worker reads the files the Engine ships with itself;
// - passes the relay's messages to the worker and back, at once, and answers the worker's calls of the app's files and
//   HTTP, which only a page holds (core-hop.mjs);
// - writes every pending save when the relay asks, and when the page is hidden or unloaded, since a phone may end the
//   app right after;
// - shows its state on one line for a person debugging, and tells the relay the same;
// - answers every request 503 with the reason when the core cannot start, and when its worker does not load, throws
//   or cannot read a message: the worker is stopped, every exchange in flight ends, and the app's relay reloads the
//   page to start again.
// It exposes nothing else: no global, no other script, nothing drawn, and nothing reaches the core but the worker's
// messages. Its content security policy (index.html) lets it load scripts and its worker from its own origin and
// nothing else.

import { hostCoreWorker } from "./core-hop.mjs";

/**
 * @typedef {import("./relay-protocol.mjs").Port} Port
 * @typedef {import("./relay-protocol.mjs").CoreState} CoreState
 * @typedef {import("./core-hop.mjs").HandOver} HandOver what the core needs from the app (packages/server/src/core-entry.ts):
 *   `settings`, the names and text values a .env holds (platform-web/host-settings.ts); `http`, the app's HTTP
 *   (platform-web/host-http.ts); `files`, the app's storage for the data folder (platform-web/device-files.ts)
 */

/** The core's worker, beside this page. */
const CORE_WORKER = "./core-worker.mjs";

/**
 * Starts the page: serves the relay over `port` at once, and starts the core once the hand-over arrives. Returns what
 * the embedder's own script may ask of the core: the test bed times requests with no relay between.
 * @param {Port} port the page's end of the relay's port
 * @param {HandOver | Promise<HandOver>} handOver
 */
export function startCorePage(port, handOver) {
  const line = document.getElementById("state");
  const opened = performance.now();
  /** @param {string} text */
  const show = (text) => {
    if (line) line.textContent = text;
  };
  /** @type {(state: CoreState, reason?: string) => void} */
  const onState = (state, reason) => {
    const after = `${Math.round(performance.now() - opened)} ms after the page opened`;
    if (state === "ready") show(`The Engine's core is ready (${after}).`);
    else if (state === "failed") show(`The Engine's core stopped: ${reason} (${after}).`);
    else show("The Engine's core is starting.");
  };

  const worker = new Worker(new URL(CORE_WORKER, import.meta.url), { type: "module", name: "Marinara Engine core" });
  const hosted = hostCoreWorker({
    port,
    worker,
    handOver,
    onState,
    policy: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute("content") ?? "",
    whyStopped: (event, started) =>
      started
        ? `The core's worker stopped: ${event.message || "it failed"}`
        : `The core's worker did not load: ${event.message || "its script failed to load"}`,
  });

  /** @param {string} cause */
  const flush = (cause) =>
    hosted.flush(cause).then(
      () => show(`Saved when the page was ${cause}.`),
      (/** @type {Error} */ error) => show(`Saving when the page was ${cause} failed: ${error.message}`),
    );
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush("hidden");
  });
  addEventListener("pagehide", () => void flush("unloaded"));
  return { timeDirect: hosted.timeDirect };
}
