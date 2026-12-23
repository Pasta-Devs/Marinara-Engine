// @ts-check
// What the emulator checks that drive the Engine's core in the Android app share (emulator-core.mjs and
// emulator-interface.mjs): adb, the debug build's driver (CoreDriver.java), the app's pages through Chrome DevTools,
// and memory. What the iPhone's checks use too is in interface-cases.mjs. No npm dependencies.
import { execFileSync } from "node:child_process";
import { connect } from "node:net";
import { round, sleep, spread, startProvider, TICKER, waitFor } from "./interface-cases.mjs";

export { round, sleep, spread, startProvider, TICKER, waitFor };

export const PACKAGE = "net.marinaraengine.app";
export const ACTIVITY = `${PACKAGE}/.MainActivity`;
const DRIVER = "net.marinaraengine.app.core-driver";
export const DRIVER_PORT = 9341;
export const ADB = process.env.ADB ?? "adb";
/** The emulator's name for this machine. */
export const HOST = "10.0.2.2";

/** @param {string[]} args */
export const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8", timeout: 120_000, maxBuffer: 64e6 }).trim();

// The driver

/**
 * One command to the app's driver; `body` follows the command's line. The answer is the whole of what the driver
 * wrote, once it closes the connection.
 * @param {Record<string, unknown>} command @param {Buffer} [body]
 * @returns {Promise<Buffer>}
 */
export function driverRaw(command, body, timeoutMs = 120_000) {
  return new Promise((resolve, reject) => {
    const socket = connect(DRIVER_PORT, "127.0.0.1");
    /** @type {Buffer[]} */
    const parts = [];
    // A request that never ends must not hold the run: the driver cancels it when its connection closes.
    const timer = setTimeout(() => {
      reject(new Error(`The driver's ${command.cmd} ${command.path ?? ""} did not end in ${timeoutMs} ms`));
      socket.destroy();
    }, timeoutMs);
    socket.on("data", (part) => parts.push(part));
    socket.on("error", (error) => (clearTimeout(timer), reject(error)));
    socket.on("close", () => (clearTimeout(timer), resolve(Buffer.concat(parts))));
    socket.write(`${JSON.stringify(command)}\n`);
    if (body) socket.write(body);
  });
}

/** A command that answers one line of JSON. @param {Record<string, unknown>} command @returns {Promise<any>} */
export async function driver(command) {
  const answer = (await driverRaw(command, undefined, 30_000)).toString("utf8").trim();
  if (!answer) throw new Error(`The driver gave no answer to ${command.cmd}`);
  return JSON.parse(answer);
}

export const state = () => driver({ cmd: "state" });
/** The device's clock (ms since it booted), which the driver's times use. */
export const deviceNow = async () => /** @type {number} */ ((await state()).now);
/**
 * Waits for a core started at `after` or later (the device's clock) to say ready, and answers the driver's state
 * then. The intent reaches a running activity after `am start` returns, so the last start's state may be read first.
 */
export const ready = (after = 0, timeoutMs = 120_000) =>
  waitFor(
    "the core to be ready",
    async () => {
      const now = await state();
      if (now.startedAt < after) return false;
      if (now.state === "failed") throw new Error(`The core failed: ${now.reason}`);
      return now.state === "ready" && now;
    },
    timeoutMs,
    100,
  );

/** The device's wall clock minus this machine's, from the driver round trip that took least time. */
export async function clockOffset() {
  let best = { rtt: Infinity, offset: 0 };
  for (let sample = 0; sample < 9; sample += 1) {
    const before = Date.now();
    const { wall } = await driver({ cmd: "clock" });
    const after = Date.now();
    if (after - before < best.rtt) best = { rtt: after - before, offset: wall - (before + after) / 2 };
  }
  return best;
}

/** @param {string[]} extras */
export const startApp = (...extras) => adb("shell", "am", "start", "-W", "-n", ACTIVITY, ...extras);
export const pidOf = () => {
  try {
    return adb("shell", "pidof", PACKAGE);
  } catch {
    return "";
  }
};
export const forwardDriver = () => adb("forward", `tcp:${DRIVER_PORT}`, `localabstract:${DRIVER}`);

// DevTools

/**
 * Whether `url` is at `place`: the same origin, and a path that starts with `place`'s path.
 * @param {string} url @param {string} place
 */
export function isAt(url, place) {
  if (!URL.canParse(url)) return false;
  const [here, there] = [new URL(url), new URL(place)];
  return here.origin === there.origin && here.pathname.startsWith(there.pathname);
}

/**
 * The page at an address starting with `origin` in the app's web views, through Chrome DevTools on its own local
 * port; not the page `notId`, one that is going. What the page writes to its console, and its uncaught errors, go into
 * `lines`.
 * @param {string} origin @param {number} port @param {string} [notId] @param {string[]} [lines]
 */
export async function openPage(origin, port, notId, lines) {
  const pid = await waitFor("the app's process", pidOf);
  adb("forward", `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
  /** @type {{ id: string, url: string, webSocketDebuggerUrl: string }} */
  const target = await waitFor(`a page at ${origin}`, async () => {
    const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    return pages.find(
      (/** @type {{ id: string, type: string, url: string }} */ page) =>
        page.type === "page" && isAt(page.url, origin) && page.id !== notId,
    );
  });
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  /** @type {Map<number, (message: any) => void>} */
  const pending = new Map();
  /** @type {Array<(message: any) => void>} */
  const listeners = [];
  /** Each frame's own script context, by frame id. @type {Map<string, number>} */
  const contexts = new Map();
  let nextId = 0;
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    if (message.method === "Runtime.executionContextCreated") {
      const { id, auxData } = message.params.context;
      if (auxData?.isDefault) contexts.set(auxData.frameId, id);
    }
    if (typeof message.id !== "number") {
      for (const listener of listeners) listener(message);
      return;
    }
    const settle = pending.get(message.id);
    pending.delete(message.id);
    if (typeof settle === "function") settle(message);
  };
  socket.onclose = () => {
    for (const settle of pending.values()) settle({ error: { message: "the page went away" } });
    pending.clear();
  };
  /**
   * A command to the page, or to a target attached to it (`sessionId`, such as the core's worker).
   * @param {string} method @param {object} [params] @param {number} [timeoutMs] @param {string} [sessionId]
   * @returns {Promise<any>}
   */
  const send = (method, params = {}, timeoutMs = 120_000, sessionId = undefined) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} got no answer`));
      }, timeoutMs);
      pending.set(id, (message) => {
        clearTimeout(timer);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  /** @param {string} expression @param {number} [contextId] @returns {Promise<any>} */
  const evaluate = async (expression, contextId, timeoutMs = 120_000) => {
    const { result, exceptionDetails } = await send(
      "Runtime.evaluate",
      // As if the user had tapped, so what a page may do only then (a second download, a history entry) works.
      { expression, contextId, returnByValue: true, awaitPromise: true, userGesture: true },
      timeoutMs,
    );
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  if (lines) {
    listeners.push((message) => {
      const at = new Date().toISOString();
      if (message.method === "Runtime.consoleAPICalled") {
        const args = message.params.args.map((/** @type {any} */ arg) => arg.value ?? arg.description ?? "");
        lines.push(`${at} ${message.params.type} ${args.join(" ")}`.slice(0, 2_000));
      } else if (message.method === "Runtime.exceptionThrown") {
        const details = message.params.exceptionDetails;
        lines.push(`${at} uncaught ${details?.exception?.description ?? details?.text}`.slice(0, 2_000));
      }
    });
  }
  await send("Runtime.enable");
  return {
    id: target.id,
    url: target.url,
    send,
    /** Runs an expression in the main frame. @param {string} expression */
    run: (expression, timeoutMs = 120_000) => evaluate(expression, undefined, timeoutMs),
    /**
     * Runs an expression in the page's own context of the first child frame whose address starts with `start`, or
     * answers null when there is none.
     * @param {string} start @param {string} expression
     */
    async inFrame(start, expression) {
      const { frameTree } = await send("Page.getFrameTree");
      /** @type {Array<{ frame: { id: string, url: string } }>} */
      const children = frameTree.childFrames ?? [];
      const frame = children.map((child) => child.frame).find((child) => isAt(child.url, start));
      if (!frame) return null;
      const context = contexts.get(frame.id);
      if (context === undefined) throw new Error(`No script context for the frame at ${start}`);
      return evaluate(expression, context);
    },
    /** @param {(message: any) => void} listener */
    on: (listener) => listeners.push(listener),
    close() {
      socket.close();
      try {
        adb("forward", "--remove", `tcp:${port}`);
      } catch {
        // The app was stopped and adb dropped the forward with it.
      }
    },
  };
}

/** Whether a page at `origin` is open in the app's web views now. @param {string} origin @param {number} port */
export async function hasPage(origin, port) {
  const pid = pidOf();
  if (!pid) return false;
  adb("forward", `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  return pages.some(
    (/** @type {{ type: string, url: string }} */ page) => page.type === "page" && isAt(page.url, origin),
  );
}

// Memory

/** A process's total PSS in MiB. @param {string} which a package or a pid */
export function pssMiB(which) {
  const dump = adb("shell", "dumpsys", "meminfo", which);
  const kib = Number(/TOTAL PSS:\s+(\d+)/.exec(dump)?.[1] ?? /\n\s*TOTAL\s+(\d+)/.exec(dump)?.[1]);
  return Math.round(kib / 1024);
}

/** The WebView renderer processes running now (the app's web views share one), by pid and name. */
export function renderers() {
  return adb("shell", "ps", "-A", "-o", "PID,NAME")
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([, name]) => name?.includes("sandboxed_process"))
    .map(([pid, name]) => ({ pid, name }));
}

/** The app's process and its renderer, in MiB of total PSS. */
export function memory() {
  const app = pssMiB(PACKAGE);
  const found = renderers();
  const renderer = found.reduce((sum, process) => sum + pssMiB(process.pid), 0);
  return { app, renderer, total: app + renderer, renderers: found.length };
}
