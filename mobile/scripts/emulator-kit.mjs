// @ts-check
// What the emulator checks that drive the Engine's core in the Android app share (emulator-core.mjs,
// emulator-channels.mjs, emulator-interface.mjs and emulator-this-phone.mjs): adb, the debug build's driver
// (CoreDriver.java), the app's pages through Chrome DevTools, memory, and a stand-in provider for the core's model
// calls. No npm dependencies.
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { connect } from "node:net";

export const PACKAGE = "net.marinaraengine.app";
export const ACTIVITY = `${PACKAGE}/.MainActivity`;
const DRIVER = "net.marinaraengine.app.core-driver";
export const DRIVER_PORT = 9341;
export const ADB = process.env.ADB ?? "adb";
/** The emulator's name for this machine. */
export const HOST = "10.0.2.2";
/** Where the interface on the phone's core is, unless another app holds the port (InterfaceServer.PORTS). */
export const INTERFACE = "http://127.0.0.1:27860";
/** The cookie that holds the secret of the interface's server (InterfaceServer.java). */
export const SECRET = "marinara_app_interface";

/** @param {number} ms */
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @param {string[]} args */
export const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8", timeout: 120_000, maxBuffer: 64e6 }).trim();
/** @param {number} value */
export const round = (value, places = 1) => Math.round(value * 10 ** places) / 10 ** places;

/**
 * @template T
 * @param {string} what @param {() => T | Promise<T>} test
 * @returns {Promise<NonNullable<T>>}
 */
export async function waitFor(what, test, timeoutMs = 90_000, everyMs = 250) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const value = await test();
      if (value) return /** @type {NonNullable<T>} */ (value);
    } catch (error) {
      lastError = error;
    }
    await sleep(everyMs);
  }
  throw new Error(`Timed out waiting for ${what}${lastError instanceof Error ? ` (${lastError.message})` : ""}`);
}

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

/**
 * A request through the app's relay. Answers the head, the body (unless `discard`) and the driver's trailer.
 * @param {{ method?: string, path: string, headers?: Array<[string, string]>, body?: Buffer | null, discard?: boolean,
 *   readSize?: number, readDelayMs?: number, cancelAfterReads?: number, statsEveryBytes?: number,
 *   timeoutMs?: number }} ask
 * @returns {Promise<{ head: any, body: Buffer, trailer: any, broke: any }>}
 */
export async function request(ask) {
  const { body = null, timeoutMs = 120_000, ...rest } = ask;
  const headers = [...(ask.headers ?? [])];
  if (body) headers.push(["content-length", String(body.length)]);
  const raw = await driverRaw(
    { cmd: "request", method: "GET", ...rest, headers, length: body ? body.length : -1 },
    body ?? undefined,
    timeoutMs,
  );
  let at = 0;
  const line = () => {
    const end = raw.indexOf(10, at);
    if (end < 0) throw new Error(`The driver's answer broke off: ${raw.subarray(at, at + 200).toString()}`);
    const text = raw.subarray(at, end).toString("utf8");
    at = end + 1;
    return JSON.parse(text);
  };
  const head = line();
  if (head.error) return { head, body: Buffer.alloc(0), trailer: null, broke: null };
  /** @type {Buffer[]} */
  const pieces = [];
  let broke = null;
  if (!ask.discard) {
    for (;;) {
      const length = raw.readUInt32BE(at);
      at += 4;
      if (length === 0) break;
      if (length === 0xffffffff) {
        broke = line();
        break;
      }
      pieces.push(raw.subarray(at, at + length));
      at += length;
    }
  }
  return { head, body: Buffer.concat(pieces), trailer: line(), broke };
}

const WEBVIEW_FLAGS = "/data/local/tmp/webview-command-line";

/**
 * Lets the emulator outlive what the app draws: the web view draws its tiles on the processor (its GPU rasterization
 * crashed the emulator's software GPU seconds after the interface's Home), and the screen is halved in each direction
 * with the same page size (a frame of Home took 0.6 s at full size). Call it before the app starts. Both are put back
 * when the script ends. Answers what it set.
 */
export function lightenDrawing() {
  process.on("exit", () => {
    try {
      const settings = `wm size reset; wm density reset; rm -f ${WEBVIEW_FLAGS}`;
      execFileSync(ADB, ["shell", settings], { timeout: 15_000, stdio: "ignore" });
    } catch {
      // The emulator has gone, and its settings with it.
    }
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));
  const [width, height] = (/(\d+)x(\d+)/.exec(adb("shell", "wm", "size")) ?? []).slice(1).map(Number);
  const density = Number(/(\d+)/.exec(adb("shell", "wm", "density"))?.[1]);
  if (!width || !height || !density) throw new Error("The emulator did not give its screen's size and density");
  adb("shell", "wm", "size", `${width / 2}x${height / 2}`);
  adb("shell", "wm", "density", String(density / 2));
  // Read by every web view of an Android made for testing. The app has no such switch.
  adb("shell", `echo 'webview --disable-gpu-rasterization' > ${WEBVIEW_FLAGS}; chmod 644 ${WEBVIEW_FLAGS}`);
  return `${width / 2}x${height / 2}, density ${density / 2}, no GPU rasterization`;
}

/**
 * In an Engine's page from its start: keeps every request's timing, and in `window.qcHome` when the client's Home was
 * drawn (its Home button and text are there, and two frames have gone by).
 * @param {string} origin
 */
export const homeWatch = (origin) => `(() => {
  if (window !== top || location.origin !== ${JSON.stringify(origin)} || "qcHome" in window) return;
  performance.setResourceTimingBufferSize(5000);
  window.qcHome = null;
  const look = () => {
    const home = document.querySelector('[aria-label="Home"]');
    if (!home || (document.getElementById("root")?.innerText.trim().length ?? 0) <= 20) return setTimeout(look, 50);
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => { window.qcHome = Date.now(); })));
  };
  look();
})()`;

/** How many frames the app has drawn. */
export const frames = () =>
  Number(/Total frames rendered: (\d+)/.exec(adb("shell", "dumpsys", "gfxinfo", PACKAGE))?.[1]);

/**
 * Runs `work`, and answers how often the app drew a frame meanwhile, in ms, or null when it drew none.
 * @template T
 * @param {() => Promise<T>} work
 */
export async function whileDrawing(work) {
  const [before, started] = [frames(), Date.now()];
  const result = await work();
  const drawn = frames() - before;
  return { result, frameMs: drawn ? round((Date.now() - started) / drawn) : null };
}

/** Puts something small on a page that turns without end, as a button's spinner does, or takes it away. @param {{ run: (code: string) => Promise<any> }} page @param {boolean} on */
export async function turn(page, on) {
  await page.run(`(() => {
    document.getElementById("qc-turning")?.remove();
    if (!${on}) return true;
    const one = document.createElement("div");
    one.id = "qc-turning";
    Object.assign(one.style, { position: "fixed", top: "50%", left: "50%", width: "24px", height: "24px", zIndex: 9999,
      border: "3px solid #fff", borderTopColor: "transparent", borderRadius: "50%" });
    document.body.append(one);
    one.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 1000, iterations: Infinity });
    return true;
  })()`);
  await sleep(1_000);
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

/** A 10 ms timer on a page that keeps its longest pause since the last reset. */
export const TICKER = `window.qcTicker = (() => {
  let last = performance.now(), worst = 0, count = 0;
  setInterval(() => {
    const now = performance.now();
    worst = Math.max(worst, now - last);
    last = now;
    count += 1;
  }, 10);
  return {
    reset() { worst = 0; count = 0; last = performance.now(); return true; },
    read() { return { worst: Math.round(worst), count }; },
  };
})(), true`;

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

// The stand-in provider

/**
 * An OpenAI-compatible provider on this machine. The tag that comes last in the last user message decides the reply
 * (the Engine joins the user messages that got no reply, so a chat's cancelled turns come before the new one).
 * "[pieces]": 20 pieces 200 ms apart, each " p<index>@<ms since 1970>;". "[endless]": a piece every 150 ms until the
 * core leaves. Anything else: "ok".
 */
export async function startProvider() {
  /** @type {Array<{ prompt: string, startedAt: number, sent: number[], closedAt: number | null, finished: boolean }>} */
  const calls = [];
  const server = createServer(async (request, response) => {
    const path = new URL(request.url ?? "/", "http://provider").pathname;
    let raw = "";
    for await (const part of request) raw += part;
    const call = {
      prompt: "",
      startedAt: Date.now(),
      sent: /** @type {number[]} */ ([]),
      closedAt: /** @type {number | null} */ (null),
      finished: false,
    };
    response.on("close", () => {
      call.closedAt = Date.now();
      call.finished = response.writableFinished;
    });
    if (path.endsWith("/models")) {
      response.writeHead(200, { "content-type": "application/json" });
      return response.end(JSON.stringify({ data: [{ id: "qc-model", context_length: 32_768 }] }));
    }
    if (!path.endsWith("/chat/completions")) return response.writeHead(404).end();
    const body = raw ? JSON.parse(raw) : {};
    const last = [...(body.messages ?? [])]
      .reverse()
      .find((/** @type {{ role?: string }} */ message) => message.role === "user");
    call.prompt = JSON.stringify(last?.content ?? "");
    calls.push(call);
    if (!body.stream) {
      response.writeHead(200, { "content-type": "application/json" });
      return response.end(
        JSON.stringify({
          choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
        }),
      );
    }
    const event = (/** @type {string} */ content, finish = false) =>
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: finish ? {} : { content }, finish_reason: finish ? "stop" : null }] })}\n\n`;
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    response.flushHeaders();
    const endless = call.prompt.lastIndexOf("[endless]");
    const pieces = call.prompt.lastIndexOf("[pieces]");
    if (endless > pieces) {
      for (let index = 0; !response.destroyed; index += 1) {
        const at = Date.now();
        call.sent.push(at);
        response.write(event(` e${index}@${at};`));
        await sleep(150);
      }
      return;
    }
    if (pieces > endless) {
      for (let index = 0; index < 20 && !response.destroyed; index += 1) {
        await sleep(200);
        const at = Date.now();
        call.sent.push(at);
        response.write(event(` p${index}@${at};`));
      }
    } else {
      response.write(event("ok"));
    }
    response.write(event("", true));
    response.end("data: [DONE]\n\n");
  });
  server.listen(0, "0.0.0.0");
  await once(server, "listening");
  const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
  return { port, calls, close: () => (server.closeAllConnections(), server.close()) };
}

/** The median and worst of some numbers. @param {number[]} times */
export const spread = (times) => {
  const sorted = [...times].sort((a, b) => a - b);
  return { median: round(sorted[Math.floor(sorted.length / 2)] ?? NaN), worst: round(sorted.at(-1) ?? NaN) };
};
