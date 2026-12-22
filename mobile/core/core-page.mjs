// @ts-check
// The core's page (#11270): the page an app runs the Engine's core in, apart from the interface. index.html loads one
// script, embedder.mjs, which whoever embeds the page supplies: an app's passes its plugins' halves (device-files.mjs,
// the HTTP's host-http.mjs and the relay's port), the test bed's passes stand-ins (e2e/web-core-bed/). It calls
// startCorePage() once. The page then:
// - answers the relay over its port at once (relay-protocol.mjs), and holds every request until the core is ready;
// - loads the core bundle (web-core/core-entry.js, built by scripts/build-web-core.mjs), hands it the settings, the
//   HTTP, the files and the files the Engine ships with, which it reads from beside the bundle (web-core/shipped.json
//   and web-core/shipped/, the build's own folder), and starts it, or answers every request with why it could not;
// - writes every pending save when the relay asks, and when the page is hidden or unloaded, since a phone may end the
//   app right after;
// - shows its state on one line for a person debugging, and tells the relay the same.
// It exposes nothing else: no global, no other script, nothing drawn; startCorePage() returns the core to the embedder's
// script alone. Its content security policy (index.html) lets it
// load scripts from its own origin and nothing else.

import { serveCore } from "./relay-protocol.mjs";

/**
 * @typedef {import("./relay-protocol.mjs").Port} Port
 * @typedef {import("./relay-protocol.mjs").ServedCore} ServedCore
 * @typedef {object} HandOver what the core needs from the app (packages/server/src/core-entry.ts)
 * @property {Record<string, string>} settings the names and text values a .env holds (platform-web/host-settings.ts)
 * @property {{ resolve(hostname: string): Promise<unknown>, request(request: any): Promise<unknown> }} http
 *   the app's HTTP (platform-web/host-http.ts)
 * @property {import("./device-files.mjs").DeviceFileBackend} files the app's storage for the data folder
 *   (platform-web/device-files.ts)
 */

/** Where the core bundle is, beside this page, and the files the Engine ships with beside it (scripts/build-web-core.mjs). */
const CORE_BUNDLE = "./web-core/core-entry.js";
const SHIPPED_LIST = "./web-core/shipped.json";
const SHIPPED_FOLDER = "./web-core/shipped/";
/** The server's folder, which a relative DATA_DIR is inside, and the core's data folder when the settings name none. */
const SERVER_FOLDER = "/packages/server";
const DATA_FOLDER = `${SERVER_FOLDER}/data`;

/**
 * The data folder to open the files at: the one the core reads DATA_DIR as (getDataDir() in config/runtime-config.ts),
 * which it checks at start. A blank DATA_DIR names none, and a relative one is inside the server's folder;
 * openDeviceFiles() resolves the "." and ".." in it.
 * @param {Record<string, string>} settings
 */
export function dataFolderOf(settings) {
  const named = settings.DATA_DIR?.trim();
  if (!named) return DATA_FOLDER;
  return named.startsWith("/") ? named : `${SERVER_FOLDER}/${named}`;
}

/**
 * Starts the page: serves the relay over `port` at once, and starts the core once the hand-over arrives. Returns the
 * core as it starts, for the embedder's own script on this page (the test bed times handleRelayed() with it); nothing
 * else on the page can reach it.
 * @param {Port} port the page's end of the relay's port
 * @param {HandOver | Promise<HandOver>} handOver
 * @returns {{ core: Promise<ServedCore> }}
 */
export function startCorePage(port, handOver) {
  const line = document.getElementById("state");
  const opened = performance.now();
  /** @param {string} text */
  const show = (text) => {
    if (line) line.textContent = text;
  };

  /** @type {Promise<ServedCore>} */
  const core = (async () => {
    const { settings, http, files } = await handOver;
    /** @type {any} */
    const entry = await import(/* @vite-ignore */ CORE_BUNDLE);
    entry.provideHostSettings(settings);
    entry.provideHostHttp(http);
    entry.provideShippedFiles({ manifest: await fetchOwn(SHIPPED_LIST, "json"), read: readShipped });
    await entry.openDeviceFiles(files, dataFolderOf(settings));
    return entry.startCore();
  })();

  const served = serveCore(port, {
    core,
    onState(state, reason) {
      const after = `${Math.round(performance.now() - opened)} ms after the page opened`;
      if (state === "ready") show(`The Engine's core is ready (${after}).`);
      else if (state === "failed") show(`The Engine's core stopped: ${reason} (${after}).`);
      else show("The Engine's core is starting.");
    },
  });
  port.addEventListener("close", () => served.close("The relay's port closed"));

  /** @param {string} cause */
  const flush = (cause) =>
    served.flush(cause).then(
      () => show(`Saved when the page was ${cause}.`),
      (/** @type {Error} */ error) => show(`Saving when the page was ${cause} failed: ${error.message}`),
    );
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush("hidden");
  });
  addEventListener("pagehide", () => void flush("unloaded"));
  return { core };
}

/**
 * One of the app's own files beside this page, as JSON or bytes; a missing one is an error that names it.
 * @param {string} address @param {"json" | "bytes"} as
 */
async function fetchOwn(address, as) {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`The app's file ${address} answered ${response.status}`);
  return as === "json" ? response.json() : new Uint8Array(await response.arrayBuffer());
}

/** A shipped file's bytes, by its path in shipped.json. @param {string} path */
function readShipped(path) {
  return fetchOwn(SHIPPED_FOLDER + path.split("/").map(encodeURIComponent).join("/"), "bytes");
}
