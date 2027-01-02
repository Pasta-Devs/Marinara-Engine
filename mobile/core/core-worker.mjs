// @ts-check
// The core's worker (#11270): the Engine's core, the relay's protocol (relay-protocol.mjs) and every body, off the
// core page's main thread. The page (core-page.mjs) starts it as a module worker from its own origin, passes it the
// relay's messages and answers its calls of the app's files and HTTP (core-hop.mjs). The worker loads the core bundle
// (web-core/core-entry.js, built by scripts/build-web-core.mjs), hands it the settings, the HTTP, the files and the
// files the Engine ships with, which it reads itself from beside the bundle (web-core/shipped.json and
// web-core/shipped/, the build's own folder), so their bytes never cross the page, and starts it. A custom tool's script
// runs in a worker of this one, also from beside the bundle, which the core starts for that script and ends after it.

import { serveCoreWorker } from "./core-hop.mjs";
import { format, strings, tooOld } from "./strings.mjs";

/** @typedef {import("./core-hop.mjs").HandOver} HandOver */

/** Where the core bundle is, beside this worker, and the files the Engine ships with beside it (scripts/build-web-core.mjs). */
const CORE_BUNDLE = "./web-core/core-entry.js";
const SHIPPED_LIST = "./web-core/shipped.json";
const SHIPPED_FOLDER = "./web-core/shipped/";
/** The worker a custom tool's script runs in, which the app serves with the page's policy, like this one. */
const SCRIPT_WORKER = "./web-core/custom-tool-script-worker.js";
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
 * Loads the core bundle while the hand-over comes, then hands the core what it needs and starts it, once it found that
 * it runs under the page's policy and the app's sockets, where it has any, are open (core-hop.mjs).
 * @param {{ handOver: Promise<HandOver>, policy: string, opened?: Promise<unknown> }} started
 */
export async function startCore({ handOver, policy, opened }) {
  await Promise.all([checkPolicy(policy), opened]);
  /** @type {[any, HandOver]} */
  const [entry, { settings, http, files, secretsKey }] = await Promise.all([loadBundle(), handOver]);
  entry.provideHostSettings(settings);
  entry.provideHostHttp(http);
  entry.provideShippedFiles({ manifest: await fetchOwn(SHIPPED_LIST, "json"), read: readShipped });
  entry.provideScriptWorker(
    () => new Worker(new URL(SCRIPT_WORKER, import.meta.url), { type: "module", name: "Marinara Engine script" }),
  );
  if (secretsKey) entry.provideHostSecrets((await import("./ios-secrets.mjs")).openAppSecrets(secretsKey));
  await entry.openDeviceFiles(files, dataFolderOf(settings));
  return entry.startCore();
}

/**
 * Refuses to start the core unless this worker's script came with the page's content security policy. A worker loaded
 * from the page's origin does not take the page's policy, which index.html sets in a meta element: it takes the one its
 * own script came with, in Chromium and WebKit alike, and with none it may load any script and reach any address. So
 * the app serves core-worker.mjs with the page's policy as its Content-Security-Policy header. The script is asked for
 * again here to read that header; the test bed checks that both engines then refuse in the worker what the page
 * refuses (e2e/web-core-bed/device-core.bed.ts).
 * @param {string} policy the page's
 */
export async function checkPolicy(policy) {
  const own = /** @type {{ location: { href: string } }} */ (/** @type {unknown} */ (globalThis)).location.href;
  const header = (await fetch(own, { cache: "no-store" })).headers.get("content-security-policy");
  const words = (/** @type {string | null} */ text) => text?.trim().replace(/\s+/gu, " ");
  if (!policy || words(header) !== words(policy)) {
    throw new Error(
      "The core's worker came without the page's content security policy, so it does not start the core: serve " +
        `core-worker.mjs with the header Content-Security-Policy: ${policy}`,
    );
  }
}

/**
 * The core bundle. One that does not parse or load is told as a web view older than the floor, then what the engine
 * said: a web view that passed the page's check (core-page.mjs) and still cannot run it lacks something else.
 */
async function loadBundle() {
  try {
    return await import(/* @vite-ignore */ CORE_BUNDLE);
  } catch (error) {
    const said = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    throw new Error(tooOld(navigator.userAgent, format(strings.loadFailed, { said })));
  }
}

/**
 * One of the app's own files beside this worker, as JSON or bytes; a missing one is an error that names it.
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

// It starts as the worker loads; imported anywhere else (the checks), it starts nothing.
const scope = /** @type {any} */ (globalThis);
if (typeof scope.WorkerGlobalScope === "function" && scope instanceof scope.WorkerGlobalScope) {
  serveCoreWorker(scope, startCore);
}
