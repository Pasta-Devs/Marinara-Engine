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
//   or cannot read a message: the worker is stopped and every exchange in flight ends. The page stays like that until
//   the app starts the core again;
// - first checks that the web view is not older than the floor the on-device core needs (belowFloor()), and refuses
//   with a plain line that says what to do (strings.mjs) when it is, as the core would otherwise throw somewhere or
//   not load at all. The apps check their web view before they offer to run the Engine on the device; this is the
//   second line.
// It exposes nothing else: no global, no other script, nothing drawn, and nothing reaches the core but the worker's
// messages. Its content security policy (index.html) lets it load scripts and its worker from its own origin and
// nothing else.

import { hostCoreWorker } from "./core-hop.mjs";
import { serveCore } from "./relay-protocol.mjs";
import { FLOOR, format, strings, tooOld } from "./strings.mjs";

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
 * The settings both apps hand over; the others stay at the core's defaults. Both are about a profile as JSON, which the
 * core holds whole, several times over, while it writes and reads a ZIP a piece at a time.
 * - A profile whose JSON would be larger than the first goes out as a ZIP, which the client offers then. A fresh install's
 *   39 MiB took the core's page to 1.6 GiB on an iPhone and added 0.5 GiB to the web views' process on Android, and a
 *   phone short of memory may end either for that.
 * - A profile whose JSON is larger than the second is not imported. One of 226 MiB ended the web views' process on
 *   Android (#11560). The client refuses it first, before it reads the file, by the same number
 *   (PHONE_PROFILE_JSON_LIMIT_BYTES in packages/client/src/lib/phone-app.ts).
 */
export const APP_SETTINGS = {
  PROFILE_EXPORT_JSON_LIMIT_BYTES: String(8 * 1024 * 1024),
  PROFILE_IMPORT_JSON_LIMIT_BYTES: String(32 * 1024 * 1024),
};

/**
 * Starts the page: serves the relay over `port` at once, and starts the core once the hand-over arrives. Returns what
 * the embedder's own script may ask of the core: the test bed times requests with no relay between.
 * @param {Port} port the page's end of the relay's port
 * @param {HandOver | Promise<HandOver>} handOver
 * @param {{ sockets?: Promise<import("./android-sockets.mjs").Invitation | null> }} [options] sockets: the Android app's
 *   answer about its sockets (android-sockets.mjs)
 */
export function startCorePage(port, handOver, { sockets } = {}) {
  const line = document.getElementById("state");
  /** @param {string} text */
  const show = (text) => {
    if (line) line.textContent = text;
  };
  /** @type {(state: CoreState, reason?: string) => void} */
  const onState = (state, reason) => {
    const after = `${Math.round(performance.now())} ms after the page opened`;
    if (state === "ready") show(`The Engine's core is ready (${after}).`);
    else if (state === "failed") show(`The Engine's core stopped: ${reason} (${after}).`);
    else show("The Engine's core is starting.");
  };

  /** Answers every request 503 with why, as a core that cannot start does. @param {string} reason */
  const refuse = (reason) => {
    serveCore(port, { core: Promise.reject(new Error(reason)), onState });
    return { timeDirect: () => Promise.reject(new Error(reason)) };
  };
  const old = belowFloor(globalThis);
  if (old) return refuse(old);

  /** @param {string} said */
  const notLoaded = (said) => `The core's worker did not load: ${said}`;
  /** @type {Worker} */
  let worker;
  try {
    worker = new Worker(new URL(CORE_WORKER, import.meta.url), { type: "module", name: "Marinara Engine core" });
  } catch (error) {
    // A web view may refuse at once, with a SecurityError, rather than with the worker's error event.
    return refuse(notLoaded(error instanceof Error ? error.message : String(error)));
  }
  const hosted = hostCoreWorker({
    port,
    worker,
    handOver,
    onState,
    sockets,
    policy: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute("content") ?? "",
    whyStopped: (event, started) =>
      started
        ? `The core's worker stopped: ${event.message || "it failed"}`
        : notLoaded(event.message || "its script failed to load"),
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

/**
 * Why this web view is older than the floor the on-device core needs (FLOOR, "floor" in scripts/web-core-features.json),
 * as the page tells a person, or "" when it is not. It looks for the features that mark the floor, AbortSignal.any and
 * AbortSignal.timeout and a module worker, and where the web view is Chromium's, at its major version.
 * @param {any} scope the page's global, or a stand-in for one
 */
export function belowFloor(scope) {
  const userAgent = String(scope.navigator?.userAgent ?? "");
  const lacks = [];
  if (typeof scope.AbortSignal?.any !== "function") lacks.push("AbortSignal.any");
  if (typeof scope.AbortSignal?.timeout !== "function") lacks.push("AbortSignal.timeout");
  if (!startsModuleWorkers(scope)) lacks.push("module workers");
  if (lacks.length > 0) return tooOld(userAgent, format(strings.lacks, { features: lacks.join(", ") }));
  const version = Number(/Chrome\/(\d+)/u.exec(userAgent)?.[1] ?? Infinity);
  if (version < Number(FLOOR.webview)) return tooOld(userAgent, format(strings.version, { version }));
  return "";
}

/**
 * Whether the web view starts a worker as a module: one that can reads `type` from the options it is given. The address
 * does not parse, so no worker starts and nothing is fetched or refused.
 * @param {any} scope
 */
function startsModuleWorkers(scope) {
  if (typeof scope.Worker !== "function") return false;
  let read = false;
  const options = {
    get type() {
      read = true;
      return "module";
    },
  };
  try {
    new scope.Worker("http://[", options).terminate();
  } catch {
    // What an address that does not parse throws, after the options were read.
  }
  return read;
}
