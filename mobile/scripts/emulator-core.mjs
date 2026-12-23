// @ts-check
// The Engine's core inside the Android app (#11270), on an emulator. No npm dependencies. CI runs it
// (.github/workflows/mobile-app.yml) after scripts/perf/setup-android.sh boots the emulator, before the smoke check.
//
//   node mobile/scripts/emulator-core.mjs <debug apk> [--out <dir>] [--timer-minutes 6]
//
// It starts the core in the app's debug build (adb shell am start ... --es core start, src/debug/CoreEntry.java) and
// drives it through the app's own relay (CoreRelay.java) from the debug build's driver (CoreDriver.java, a local socket
// reached through adb forward), as the interface's requests will go. It reads the core's page and the connect screen
// through Chrome DevTools, which debug builds open to adb, and a stand-in provider on this machine (reached at 10.0.2.2)
// answers the core's model calls. It checks, in this order:
// - the app's memory with the connect screen alone; a WebView floor above the installed version refuses the core;
// - the first start to ready, with the longest pause of a 10 ms timer on the connect screen meanwhile; the three
//   channels' objects on no page but the core's, and gone from its window once the embedder took them;
// - GET /api/health; a character made with JSON and read back; 20 MiB up and down, hashed on both sides, with the
//   connect screen's longest pause during the upload; 200 requests one after another and 50 at once; an error answer
//   the driver leaves unread let go;
// - a reply streamed from the stand-in provider through the app's HTTP, with each piece's delay; a cancel in mid-stream
//   reaching the provider; a reload of the core's page failing what was in flight, and loading only the app's files;
// - the memory with the core ready and idle; a 100 ms timer on the core's page for --timer-minutes with the connect
//   screen in front;
// - Home: the flush on pause, and how long the page runs after; a change, Home, then am kill, and again with am
//   force-stop: the change is there after the next start; the renderer ended: the core answers again;
// - a second start; base64 text in place of ArrayBuffers: the same bodies and the streamed reply;
// - the checks' page (check.html): a hello with another version refused with both named; the injected object takes a
//   "close" listener; the network block; frames that get no answer; a 300 MiB answer read slowly while the relay
//   holds at most its window; then the core stopped.
// The numbers come from an emulator on a PC processor: they compare runs with each other, not a phone's speed. It
// prints a line per check and a table, and writes core.json to --out.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { connect, createServer as createTcpServer } from "node:net";
import { join } from "node:path";
import { parseArgs } from "node:util";

const PACKAGE = "net.marinaraengine.app";
const ACTIVITY = `${PACKAGE}/.MainActivity`;
const CORE_ORIGIN = "https://marinara-core.invalid";
const APP_ORIGIN = "https://localhost";
const DRIVER = "net.marinaraengine.app.core-driver";
const DRIVER_PORT = 9341;
const CORE_DEVTOOLS_PORT = 9342;
const APP_DEVTOOLS_PORT = 9343;
const ADB = process.env.ADB ?? "adb";
/** The emulator's name for this machine. */
const HOST = "10.0.2.2";
const MIB = 1 << 20;
/** The protocol's window: answer pieces the relay asks ahead (CoreRelay.ANSWER_WINDOW) of at most 64 KiB. */
const RELAY_WINDOW_BYTES = 16 * 64 * 1024;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string", default: "/tmp/mobile-qc" },
    "timer-minutes": { type: "string", default: "6" },
  },
});
const [apk] = positionals;
if (!apk) throw new Error("Usage: emulator-core.mjs <debug apk> [--out <dir>] [--timer-minutes 6]");
const out = values.out ?? "/tmp/mobile-qc";
const timerMinutes = Number(values["timer-minutes"]);
mkdirSync(out, { recursive: true });

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @param {string[]} args */
const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8", timeout: 120_000, maxBuffer: 64e6 }).trim();
const say = (/** @type {string} */ text) => console.log(`[core] ${text}`);
const note = (/** @type {string} */ text) => console.log(`[core]   ${text}`);
/** @type {Record<string, any>} */
const report = { started: new Date().toISOString() };
/** Checks that failed without stopping the run, so its numbers still come; the run fails at its end. */
/** @type {string[]} */
const failures = [];
/** @param {boolean} ok @param {string} what */
const soft = (ok, what) => {
  if (!ok) {
    failures.push(what);
    note(`FAILED: ${what}`);
  }
};
/** What the core's page wrote to its console, and its uncaught errors, from DevTools: core-console.txt. */
/** @type {string[]} */
const coreConsole = [];
const saveReport = () => {
  writeFileSync(join(out, "core.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(out, "core-console.txt"), `${coreConsole.join("\n")}\n`);
};
/** What the relay, the page and the stand-in provider say now, for a check that went wrong. @param {string} what */
async function diagnose(what) {
  const found = {
    what,
    stats: await driver({ cmd: "stats" }).catch((/** @type {Error} */ error) => error.message),
    state: await state().catch((/** @type {Error} */ error) => error.message),
    providerCalls: provider.calls.slice(-5).map((call) => ({
      prompt: call.prompt.slice(0, 40),
      startedAt: call.startedAt,
      sent: call.sent.length,
      closedAt: call.closedAt,
      finished: call.finished,
    })),
  };
  if (found.state && typeof found.state === "object") delete found.state.events;
  note(`what the app says now: ${JSON.stringify(found)}`);
  (report.diagnostics ??= []).push(found);
  saveReport();
}
/** @param {Uint8Array | string} bytes */
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** @param {number} value */
const round = (value, places = 1) => Math.round(value * 10 ** places) / 10 ** places;
/** @param {string} name */
const screenshot = (name) =>
  writeFileSync(
    join(out, `core-${name}.png`),
    execFileSync(ADB, ["exec-out", "screencap", "-p"], { maxBuffer: 64e6, timeout: 60_000 }),
  );

/**
 * @template T
 * @param {string} what @param {() => T | Promise<T>} test
 * @returns {Promise<NonNullable<T>>}
 */
async function waitFor(what, test, timeoutMs = 90_000, everyMs = 250) {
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
function driverRaw(command, body, timeoutMs = 120_000) {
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
async function driver(command) {
  const answer = (await driverRaw(command, undefined, 30_000)).toString("utf8").trim();
  if (!answer) throw new Error(`The driver gave no answer to ${command.cmd}`);
  return JSON.parse(answer);
}

/**
 * A request through the app's relay. Answers the head, the body (unless `discard`) and the driver's trailer.
 * @param {{ method?: string, path: string, headers?: Array<[string, string]>, body?: Buffer | null, discard?: boolean,
 *   readSize?: number, readDelayMs?: number, cancelAfterReads?: number, statsEveryBytes?: number,
 *   timeoutMs?: number }} ask
 * @returns {Promise<{ head: any, body: Buffer, trailer: any, broke: any }>}
 */
async function request(ask) {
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

/** A JSON request; answers the status and the parsed body. @param {string} method @param {string} path @param {unknown} [json] */
async function api(method, path, json) {
  const answer = await request({
    method,
    path,
    headers: [
      ["accept", "application/json"],
      ...(json === undefined ? [] : /** @type {Array<[string, string]>} */ ([["content-type", "application/json"]])),
    ],
    body: json === undefined ? null : Buffer.from(JSON.stringify(json)),
  });
  if (answer.head.error) throw new Error(`${method} ${path}: ${answer.head.error}`);
  // A change's answer ends only once its save is written: one that broke off after its status was not saved.
  if (answer.broke) throw new Error(`${method} ${path} broke off: ${answer.broke.error}`);
  const text = answer.body.toString("utf8");
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: answer.head.status, json: parsed, trailer: answer.trailer };
}

const state = () => driver({ cmd: "state" });
/** The device's clock (ms since it booted), which the driver's times use. */
const deviceNow = async () => /** @type {number} */ ((await state()).now);
/**
 * Waits for a core started at `after` or later (the device's clock) to say ready, and answers the driver's state
 * then. The intent reaches a running activity after `am start` returns, so the last start's state may be read first.
 */
const ready = (after = 0, timeoutMs = 120_000) =>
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
async function clockOffset() {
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
const startApp = (...extras) => adb("shell", "am", "start", "-W", "-n", ACTIVITY, ...extras);
const pidOf = () => {
  try {
    return adb("shell", "pidof", PACKAGE);
  } catch {
    return "";
  }
};
const forwardDriver = () => adb("forward", `tcp:${DRIVER_PORT}`, `localabstract:${DRIVER}`);

// DevTools

/**
 * Whether `url` is at `place`: the same origin, and a path that starts with `place`'s path.
 * @param {string} url @param {string} place
 */
function isAt(url, place) {
  if (!URL.canParse(url)) return false;
  const [here, there] = [new URL(url), new URL(place)];
  return here.origin === there.origin && here.pathname.startsWith(there.pathname);
}

/**
 * The page at an address starting with `origin` in the app's web views, through Chrome DevTools on its own local
 * port; not the page `notId`, one that is going.
 * @param {string} origin @param {number} port @param {string} [notId]
 */
async function openPage(origin, port, notId) {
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
      { expression, contextId, returnByValue: true, awaitPromise: true },
      timeoutMs,
    );
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  if (isAt(origin, CORE_ORIGIN)) {
    listeners.push((message) => {
      const at = new Date().toISOString();
      if (message.method === "Runtime.consoleAPICalled") {
        const args = message.params.args.map((/** @type {any} */ arg) => arg.value ?? arg.description ?? "");
        coreConsole.push(`${at} ${message.params.type} ${args.join(" ")}`.slice(0, 2_000));
      } else if (message.method === "Runtime.exceptionThrown") {
        const details = message.params.exceptionDetails;
        coreConsole.push(`${at} uncaught ${details?.exception?.description ?? details?.text}`.slice(0, 2_000));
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
async function hasPage(origin, port) {
  const pid = pidOf();
  if (!pid) return false;
  adb("forward", `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  return pages.some(
    (/** @type {{ type: string, url: string }} */ page) => page.type === "page" && isAt(page.url, origin),
  );
}

/** A 10 ms timer on a page that keeps its longest pause since the last reset. */
const TICKER = `window.qcTicker = (() => {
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

/** The objects of the core's channels that a page has. */
const OBJECTS = `["marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp"].filter((name) => name in window)`;

// Memory

/** A process's total PSS in MiB. @param {string} which a package or a pid */
function pssMiB(which) {
  const dump = adb("shell", "dumpsys", "meminfo", which);
  const kib = Number(/TOTAL PSS:\s+(\d+)/.exec(dump)?.[1] ?? /\n\s*TOTAL\s+(\d+)/.exec(dump)?.[1]);
  return Math.round(kib / 1024);
}

/** The WebView renderer processes running now (the app's web views share one), by pid and name. */
function renderers() {
  return adb("shell", "ps", "-A", "-o", "PID,NAME")
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([, name]) => name?.includes("sandboxed_process"))
    .map(([pid, name]) => ({ pid, name }));
}

/** The app's process and its renderer, in MiB of total PSS. */
function memory() {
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
async function startProvider() {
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

/**
 * When each " p<index>@<ms>;" of a streamed answer reached the app's driver, on the device's clock: the core's answer
 * is SSE token events, whose text is cut anywhere, so the text is rebuilt event by event and a piece counts from the
 * read that held the event completing it.
 * @param {Buffer} body @param {Array<[number, number]>} reads [device ms, bytes] per read
 */
function pieceArrivals(body, reads) {
  /** @type {Map<number, number>} */
  const arrived = new Map();
  const text = body.toString("utf8");
  let rebuilt = "";
  let offset = 0;
  for (const block of text.split("\n\n")) {
    offset += Buffer.byteLength(block) + 2;
    const data = /^data: (.*)$/m.exec(block)?.[1];
    if (!data) continue;
    let event;
    try {
      event = JSON.parse(data);
    } catch {
      continue;
    }
    if (event.type !== "token" || typeof event.data !== "string") continue;
    rebuilt += event.data;
    for (const match of rebuilt.matchAll(/p(\d+)@(\d+);/g)) {
      const index = Number(match[1]);
      if (arrived.has(index)) continue;
      let covered = 0;
      const read = reads.find(([, bytes]) => (covered += bytes) >= offset - 2);
      if (read) arrived.set(index, read[0]);
    }
  }
  return arrived;
}

/** The median and worst of some numbers. @param {number[]} times */
const spread = (times) => {
  const sorted = [...times].sort((a, b) => a - b);
  return { median: round(sorted[Math.floor(sorted.length / 2)] ?? NaN), worst: round(sorted.at(-1) ?? NaN) };
};

// The run

const provider = await startProvider();
say(`stand-in provider on this machine at port ${provider.port}; the emulator reaches it at ${HOST}`);
say(`installing ${apk}`);
adb("install", "-r", apk);
adb("shell", "pm", "clear", PACKAGE);
report.android = adb("shell", "getprop", "ro.build.version.release");

say("the app with the connect screen alone");
startApp();
forwardDriver();
let app = await openPage(APP_ORIGIN, APP_DEVTOOLS_PORT);
await waitFor("the connect screen", () => app.run("document.readyState === 'complete'"));
const before = await state();
report.webView = before.webView;
report.arrayBufferFeature = before.arrayBufferFeature;
say(`Android ${report.android}, Android System WebView ${before.webView}`);
assert.equal(before.core, false, "no core before it is asked for");
assert.deepEqual(await app.run(OBJECTS), [], "the connect screen has none of the channels' objects");
await sleep(30_000);
report.memoryConnectScreen = memory();
note(`after 30 s: app ${report.memoryConnectScreen.app} MiB + renderer ${report.memoryConnectScreen.renderer} MiB`);

say("a WebView floor above the installed version: the core is not started, and says why");
{
  const major = Number(/^(\d+)/.exec(before.webView)?.[1]);
  assert.ok(major >= 124, `the installed WebView is at the floor or above (${before.webView})`);
  startApp("--es", "core", "start", "--ei", "coreFloor", String(major + 1));
  const refused = await waitFor("the refusal", async () => (await state()).refused);
  note(`floor ${major + 1}: ${refused.refusal}, installed ${refused.installed}`);
  assert.equal(refused.refusal, "WEBVIEW_TOO_OLD");
  assert.equal(refused.installed, before.webView);
  assert.equal((await state()).core, false, "no core");
  assert.equal(await hasPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT), false, "no core page");
  report.floorRefusal = refused;
}

say("the first start, from the intent to ready, with a 10 ms timer on the connect screen");
await app.run(TICKER);
{
  await app.run("qcTicker.reset()");
  const after = await deviceNow();
  const asked = Date.now();
  startApp("--es", "core", "start");
  const now = await ready(after);
  const seen = Date.now() - asked;
  const pause = await app.run("qcTicker.read()");
  report.firstStart = {
    intentToReadyMs: now.readyAt - now.startedAt,
    amStartToReadySeenMs: seen,
    connectScreenLongestPauseMs: pause.worst,
    buffers: now.buffers,
  };
  note(
    `ready ${report.firstStart.intentToReadyMs} ms after the intent arrived (${seen} ms from am start, polled); ` +
      `the connect screen's 10 ms timer paused at most ${pause.worst} ms; ArrayBuffers: ${now.buffers}`,
  );
  assert.equal(now.buffers, before.arrayBufferFeature);
}

say("the channels' objects: on no page of Capacitor's web view, and gone from the core page's window");
let core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
{
  assert.deepEqual(await app.run(OBJECTS), [], "the connect screen has none");
  assert.deepEqual(await core.run(OBJECTS), [], "the embedder took all three off the core page's window");
  const line = await core.run("document.getElementById('state')?.textContent");
  note(`the core page says: ${line}`);
  assert.match(line, /ready/);
  assert.equal(await core.run("location.href"), `${CORE_ORIGIN}/index.html`);
}

say("GET /api/health");
{
  const health = await api("GET", "/api/health");
  assert.equal(health.status, 200, JSON.stringify(health));
  note(`200 ${JSON.stringify(health.json).slice(0, 120)}`);
}

say("a character made with a JSON POST and read back");
/** @type {string} */
let characterId;
{
  const made = await api("POST", "/api/characters", {
    data: { name: "Ada QC", first_mes: "", description: "Made by the emulator check." },
  });
  assert.equal(made.status, 200, JSON.stringify(made.json));
  characterId = made.json.id;
  const read = await api("GET", `/api/characters/${characterId}`);
  assert.equal(read.status, 200);
  const data = typeof read.json.data === "string" ? JSON.parse(read.json.data) : read.json.data;
  assert.equal(data.name, "Ada QC");
  assert.equal(data.description, "Made by the emulator check.");
  note(`made ${characterId} and read it back`);
}

/** 20 MiB up as a chat message and down again; with `pauses`, the connect screen's longest pause during the upload. */
async function twentyMiB(/** @type {string} */ label) {
  const chat = await api("POST", "/api/chats", {
    name: `Twenty MiB ${label}`,
    mode: "roleplay",
    characterIds: [characterId],
  });
  assert.equal(chat.status, 200, JSON.stringify(chat.json));
  const line = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
  const content = Array.from({ length: (20 * MIB) / 64 }, (_, index) =>
    `${index.toString(36)}|${line}`.slice(0, 64),
  ).join("");
  const body = Buffer.from(JSON.stringify({ role: "user", content }));
  // The connect screen may be a new page since the timer went on (a process killed, the renderer ended).
  await app.run(`window.qcTicker ? true : (${TICKER})`);
  await app.run("qcTicker.reset()");
  const up = await request({
    method: "POST",
    path: `/api/chats/${chat.json.id}/messages`,
    headers: [["content-type", "application/json"]],
    body,
  });
  const pause = await app.run("qcTicker.read()");
  assert.equal(up.head.status, 200, JSON.stringify(up.head));
  assert.equal(up.trailer.error, null, "the upload's answer ended once its save was written");
  assert.equal(up.trailer.sentSha256, sha256(body), "the app sent the bytes this script gave it");
  const down = await request({
    path: `/api/chats/${chat.json.id}/messages`,
    headers: [["accept", "application/json"]],
  });
  assert.equal(down.head.status, 200);
  assert.equal(down.trailer.sha256, sha256(down.body), "this script got the bytes the app read");
  const rows = JSON.parse(down.body.toString("utf8"));
  const back =
    rows.find((/** @type {{ content: string }} */ row) => row.content.length === content.length)?.content ?? "";
  assert.equal(sha256(back), sha256(content), "the message came back whole");
  const removed = await api("DELETE", `/api/chats/${chat.json.id}?force=true`);
  const result = {
    upMs: Math.round(up.trailer.ms),
    upMiBps: round(body.length / MIB / (up.trailer.ms / 1000)),
    downMs: Math.round(down.trailer.ms),
    downMiBps: round(down.body.length / MIB / (down.trailer.ms / 1000)),
    downBytes: down.body.length,
    connectScreenLongestPauseMs: pause.worst,
    deleted: removed.status,
  };
  note(
    `${label}: up ${result.upMs} ms (${result.upMiBps} MiB/s), down ${result.downMs} ms (${result.downMiBps} MiB/s), ` +
      `same SHA-256 on both sides; the connect screen paused at most ${pause.worst} ms during the upload`,
  );
  return result;
}

say("20 MiB up and the same down, hashed on both sides");
report.twentyMiB = await twentyMiB("ArrayBuffers");

say("200 requests one after another, and 50 at once (timed in the app, no adb between)");
{
  const one = await driver({
    cmd: "bench",
    path: "/api/health",
    count: 200,
    parallel: 1,
    headers: [["accept", "application/json"]],
  });
  const many = await driver({
    cmd: "bench",
    path: "/api/health",
    count: 50,
    parallel: 50,
    headers: [["accept", "application/json"]],
  });
  assert.ok(!one.error && !many.error, JSON.stringify({ one: one.error, many: many.error }));
  report.health200 = {
    medianMs: round(one.medianMs, 2),
    worstMs: round(one.worstMs, 2),
    wallMs: Math.round(one.wallMs),
  };
  report.health50AtOnce = {
    medianMs: round(many.medianMs, 2),
    worstMs: round(many.worstMs, 2),
    wallMs: Math.round(many.wallMs),
  };
  note(`one after another: median ${report.health200.medianMs} ms, worst ${report.health200.worstMs} ms`);
  note(
    `50 at once: median ${report.health50AtOnce.medianMs} ms, worst ${report.health50AtOnce.worstMs} ms, all in ${report.health50AtOnce.wallMs} ms`,
  );
  // A bench stops at an error status without reading the answer: the driver closes it, so the relay holds none of it.
  const before = (await driver({ cmd: "stats" })).relayHeldBytes;
  await assert.rejects(driver({ cmd: "bench", path: "/api/qc-no-such-route", count: 1, parallel: 1 }), /no answer/);
  await sleep(1_000);
  const held = (await driver({ cmd: "stats" })).relayHeldBytes;
  assert.equal(
    held,
    before,
    `the relay let go of an answer the bench did not read (holds ${held} bytes, ${before} before)`,
  );
}

say("a reply streamed from the stand-in provider through the app's HTTP");
/** @type {string} */
let chatId;
/** @type {string} */
let connectionId;
{
  const connection = await api("POST", "/api/connections", {
    name: "Emulator check provider",
    provider: "custom",
    baseUrl: `http://${HOST}:${provider.port}/v1`,
    apiKey: "qc-not-a-key",
    model: "qc-model",
  });
  assert.equal(connection.status, 200, JSON.stringify(connection.json));
  connectionId = connection.json.id;
  const chat = await api("POST", "/api/chats", {
    name: "Streamed",
    mode: "roleplay",
    characterIds: [characterId],
    connectionId,
  });
  assert.equal(chat.status, 200, JSON.stringify(chat.json));
  chatId = chat.json.id;
}

/** Streams a reply of 20 pieces 200 ms apart and answers each piece's delay from the provider to the app. */
async function streamed(/** @type {string} */ label) {
  const { offset, rtt } = await clockOffset();
  const calls = provider.calls.length;
  const answer = await request({
    method: "POST",
    path: "/api/generate",
    headers: [
      ["content-type", "application/json"],
      ["accept", "text/event-stream"],
    ],
    body: Buffer.from(JSON.stringify({ chatId, userMessage: "[pieces] go" })),
  });
  assert.equal(answer.head.status, 200, JSON.stringify(answer.head));
  const call = provider.calls.slice(calls).find((entry) => entry.prompt.includes("[pieces]"));
  assert.ok(call, "the provider was asked");
  const arrived = pieceArrivals(answer.body, answer.trailer.reads);
  /** @type {number[]} */
  const delays = [];
  call.sent.forEach((sentAt, index) => {
    const at = arrived.get(index);
    if (at !== undefined) delays.push(at - offset - sentAt);
  });
  assert.equal(delays.length, 20, `every piece arrived (${delays.length})`);
  const result = { ...spread(delays), delaysMs: delays.map((delay) => Math.round(delay)), clockRttMs: rtt };
  note(
    `${label}: each piece's delay from the provider to the app: median ${result.median} ms, worst ${result.worst} ms (clock found to ±${Math.ceil(rtt / 2)} ms)`,
  );
  note(`  ${result.delaysMs.join(", ")}`);
  return result;
}
report.streamedReply = await streamed("ArrayBuffers");

say("a cancel in mid-stream reaches the provider");
/**
 * Answers how long after the app's cancel the provider saw its request end. Through the raw route, which stops its
 * provider call when its client leaves: a chat's generation keeps running for a client that left, by design
 * (run-generation.ts), and only POST /api/generate/abort stops it.
 */
async function cancelMidStream() {
  const { offset } = await clockOffset();
  const calls = provider.calls.length;
  const answer = await request({
    method: "POST",
    path: "/api/generate/raw",
    headers: [["content-type", "application/json"]],
    body: Buffer.from(
      JSON.stringify({ connectionId, streaming: true, messages: [{ role: "user", content: "[endless] go" }] }),
    ),
    cancelAfterReads: 6,
  });
  assert.equal(answer.head.status, 200);
  const call = await waitFor("the provider's call", () =>
    provider.calls.slice(calls).find((entry) => entry.prompt.includes("[endless]")),
  );
  await waitFor("the provider to see its request end", () => call.closedAt !== null, 15_000);
  const cancelledAt = answer.trailer.cancelledAt - offset;
  return { ms: Math.round(/** @type {number} */ (call.closedAt) - cancelledAt), piecesSent: call.sent.length };
}
report.cancel = await cancelMidStream();
note(`the provider saw its request end ${report.cancel.ms} ms after the app cancelled`);
assert.ok(report.cancel.ms < 5_000);

say("a reload of the core's page fails what was in flight, and the page and its worker load only the app's own files");
{
  /** What the page asked for, and what the core's worker did, which DevTools shows as a target of its own. */
  /** @type {string[]} */
  const loaded = [];
  /** @type {string[]} */
  const workerLoaded = [];
  core.on((message) => {
    if (message.method === "Network.requestWillBeSent") {
      (message.sessionId ? workerLoaded : loaded).push(message.params.request.url);
    }
    if (message.method === "Target.attachedToTarget" && message.params.targetInfo.type === "worker") {
      // The worker waits for this, so its first request is seen too.
      const { sessionId } = message.params;
      void core
        .send("Network.enable", {}, 30_000, sessionId)
        .finally(() => core.send("Runtime.runIfWaitingForDebugger", {}, 30_000, sessionId))
        .catch((/** @type {Error} */ error) => note(`attaching to the core's worker failed: ${error.message}`));
    }
  });
  await core.send("Network.enable");
  await core.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  const calls = provider.calls.length;
  const inFlight = request({
    method: "POST",
    path: "/api/generate",
    headers: [["content-type", "application/json"]],
    body: Buffer.from(JSON.stringify({ chatId, userMessage: "[endless] reload" })),
    discard: true,
  });
  const call = await waitFor("the provider's call", () =>
    provider.calls.slice(calls).find((entry) => entry.prompt.includes("[endless] reload")),
  );
  await waitFor("pieces", () => call.sent.length >= 3);
  await core.send("Page.reload", { ignoreCache: true });
  const ended = await inFlight;
  note(`the exchange in flight: ${ended.trailer?.error ?? ended.head.error}`);
  assert.match(String(ended.trailer?.error ?? ended.head.error), /loaded again/);
  await ready();
  await waitFor("the provider to see its request end", () => call.closedAt !== null, 15_000);
  await sleep(500);
  const others = [...loaded, ...workerLoaded].filter((url) => !url.startsWith(`${CORE_ORIGIN}/`));
  report.reload = { requests: loaded.length, workerRequests: workerLoaded.length, notTheAppsOwn: others };
  note(
    `the page asked for ${loaded.length} addresses and its worker for ${workerLoaded.length}, all at ${CORE_ORIGIN}/ ` +
      `(${others.length} others)`,
  );
  assert.deepEqual(others, []);
  assert.ok(loaded.some((url) => url.endsWith("/core-page.mjs")));
  assert.ok(
    workerLoaded.some((url) => url.endsWith("/web-core/core-entry.js")),
    JSON.stringify(workerLoaded),
  );
  core.close();
  core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
  assert.equal((await api("GET", "/api/health")).status, 200);
}
saveReport();

say("memory with the core ready and idle for 30 s");
await sleep(30_000);
report.memoryCoreIdle = memory();
note(
  `app ${report.memoryCoreIdle.app} MiB + renderer ${report.memoryCoreIdle.renderer} MiB (connect screen alone: ${report.memoryConnectScreen.total} MiB)`,
);

say(`a 100 ms timer on the core's page for ${timerMinutes} minutes, the connect screen in front`);
{
  await core.run(`window.qcTimer = (() => {
    const minutes = [];
    let last = performance.now();
    const started = last;
    setInterval(() => {
      const now = performance.now();
      const minute = Math.floor((now - started) / 60000);
      minutes[minute] ??= { ticks: 0, worstLateMs: 0 };
      minutes[minute].ticks += 1;
      minutes[minute].worstLateMs = Math.max(minutes[minute].worstLateMs, Math.round(now - last - 100));
      last = now;
    }, 100);
    return { read: () => minutes, visible: () => document.visibilityState };
  })(), true`);
  assert.equal(await core.run("document.visibilityState"), "visible", "the engine counts the core page as visible");
  screenshot("1-connect-screen-with-core");
  await sleep(timerMinutes * 60_000 + 2_000);
  const minutes = await core.run("qcTimer.read()");
  const worst = Math.max(...minutes.map((/** @type {{ worstLateMs: number }} */ minute) => minute.worstLateMs));
  report.timer = {
    minutes: timerMinutes,
    worstLateMs: worst,
    perMinute: minutes,
    visibility: await core.run("qcTimer.visible()"),
  };
  note(
    `worst lateness ${worst} ms; by minute: ${minutes.map((/** @type {{ ticks: number, worstLateMs: number }} */ minute) => `${minute.ticks} ticks, ${minute.worstLateMs} ms`).join("; ")}`,
  );
  // Throttled to a second, a 100 ms timer is only 900 ms late, but ticks 60 times a minute in place of about 600.
  const ticks = Array.from({ length: timerMinutes }, (_, minute) => minutes[minute]?.ticks ?? 0);
  assert.ok(
    worst < 1_000 && ticks.every((count) => count >= 500),
    `the core page's timers were never throttled to a second (worst lateness ${worst} ms; ticks a minute ${ticks.join(", ")})`,
  );
}
saveReport();

say("Home: the core writes on pause, and its page runs on for a while");
{
  await core.run(`window.qcTicks = []; setInterval(() => qcTicks.push(Date.now()), 100); true`);
  await sleep(1_000);
  const homeAt = await core.run("Date.now()");
  const paused = await home();
  await sleep(60_000);
  const alive = pidOf() !== "";
  startApp();
  await sleep(2_000);
  const [readAt, ticks] = await core.run("[Date.now(), qcTicks]");
  // From Home to the read after the app came back: a page that stopped before its first tick, or never ticked again,
  // shows as one long gap from Home.
  const after = [homeAt, ...ticks.filter((/** @type {number} */ tick) => tick >= homeAt), readAt];
  /** @type {number[]} */
  const gaps = after.slice(1).map((/** @type {number} */ tick, /** @type {number} */ index) => tick - after[index]);
  const firstLong = gaps.findIndex((gap) => gap > 5_000);
  report.background = {
    pauseFlushMs: paused.lastFlushMs,
    pauseFlushError: paused.lastFlushError,
    processAliveAfter60s: alive,
    ranAfterHomeMs: firstLong < 0 ? null : after[firstLong] - homeAt,
    longestGapMs: Math.max(0, ...gaps),
    medianGapMs: spread(gaps).median,
  };
  note(
    `the pause's flush took ${paused.lastFlushMs} ms; the page ticked every ${report.background.medianGapMs} ms (median) after Home, ` +
      (firstLong < 0
        ? `and never stopped for over 5 s in 60 s (longest gap ${report.background.longestGapMs} ms)`
        : `then stopped ${report.background.ranAfterHomeMs} ms after Home for ${gaps[firstLong]} ms`),
  );
  assert.ok(paused.lastFlushMs >= 0, `the pause's flush completed (${paused.lastFlushError})`);
}

/** Presses Home and answers the driver's state once the pause's flush has completed. */
async function home() {
  const { now: asked } = await state();
  adb("shell", "input", "keyevent", "KEYCODE_HOME");
  return waitFor(
    "the pause's flush",
    async () => {
      const now = await state();
      return now.lastFlushStartedAt >= asked && now.lastFlushMs !== -1 && now;
    },
    15_000,
    50,
  );
}

/**
 * A change, Home, the app's process killed (`how`), then the next start: the change is there.
 * @param {string} how @param {string[]} kill
 */
async function changeHomeKill(how, kill) {
  const marker = `QC ${how} ${Date.now()}`;
  const made = await api("POST", "/api/lorebooks", { name: marker });
  assert.equal(made.status, 200, JSON.stringify(made.json));
  const paused = await home();
  const changeFlushMs = paused.changeFlushMs;
  await waitFor(
    "the app's process to end",
    () => {
      if (pidOf() === "") return true;
      adb("shell", ...kill);
      return false;
    },
    30_000,
    1_000,
  );
  app.close();
  core.close();
  const asked = Date.now();
  startApp("--es", "core", "start");
  forwardDriver();
  const now = await ready();
  const read = await api("GET", `/api/lorebooks/${made.json.id}`);
  const kept = read.status === 200 && read.json?.name === marker;
  const onDisk = adb("shell", `run-as ${PACKAGE} sh -c 'grep -rl "${marker}" files/engine/data | head -3'`);
  note(
    `${how}: the change's answer took ${round(made.trailer.ms)} ms, ${round(changeFlushMs)} ms of it its flush; ` +
      `the pause's flush ${paused.lastFlushMs} ms; after the kill, ` +
      `ready ${now.readyAt - now.processStartedAt} ms after the process started (${Date.now() - asked} ms from am start); ` +
      `the change is ${kept ? "there" : "LOST"}; in ${onDisk.split("\n")[0]}`,
  );
  soft(kept, `the change made before ${how} is there`);
  app = await openPage(APP_ORIGIN, APP_DEVTOOLS_PORT);
  core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
  return {
    changeAnswerMs: round(made.trailer.ms),
    changeFlushMs: round(changeFlushMs),
    pauseFlushMs: paused.lastFlushMs,
    coldStartToReadyMs: now.readyAt - now.processStartedAt,
    intentToReadyMs: now.readyAt - now.startedAt,
    kept,
    file: onDisk.split("\n")[0],
  };
}

say("a change, Home, am kill, start again: the change is there");
report.amKill = await changeHomeKill("am kill", ["am", "kill", PACKAGE]);
say("a change, Home, am force-stop, start again: the change is there");
report.forceStop = await changeHomeKill("am force-stop", ["am", "force-stop", PACKAGE]);
saveReport();

say("the renderer ends: every exchange fails, both web views are made again, and the core answers again");
{
  const marker = `QC renderer ${Date.now()}`;
  const calls = provider.calls.length;
  const inFlight = request({
    method: "POST",
    path: "/api/generate",
    headers: [["content-type", "application/json"]],
    body: Buffer.from(JSON.stringify({ chatId, userMessage: "[endless] renderer" })),
    discard: true,
  });
  const call = await waitFor("the provider's call", () =>
    provider.calls.slice(calls).find((entry) => entry.prompt.includes("[endless] renderer")),
  );
  await waitFor("pieces", () => call.sent.length >= 2);
  // A change, and the renderer ended as soon as its answer is back.
  const made = await api("POST", "/api/lorebooks", { name: marker });
  assert.equal(made.status, 200);
  const pid = pidOf();
  const after = await deviceNow();
  const killed = await driver({ cmd: "killRenderer" });
  const endedAt = Date.now();
  assert.equal(killed.terminated, true, JSON.stringify(killed));
  const ended = await inFlight;
  note(`the exchange in flight: ${ended.trailer?.error ?? ended.head.error}`);
  assert.ok(ended.trailer?.error ?? ended.head.error, "the exchange in flight failed");
  app.close();
  core.close();
  const now = await ready(after);
  const back = Date.now() - endedAt;
  assert.equal(pidOf(), pid, "the app's process lived on");
  assert.ok(
    now.events.some(
      (/** @type {{ event: string, detail?: string }} */ entry) =>
        entry.event === "created" && entry.detail === "made again",
    ),
    "the activity was made again",
  );
  const read = await api("GET", `/api/lorebooks/${made.json.id}`);
  app = await openPage(APP_ORIGIN, APP_DEVTOOLS_PORT);
  core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
  await waitFor("the connect screen again", () => app.run("document.readyState === 'complete'"));
  screenshot("2-after-renderer-ended");
  report.rendererEnded = {
    readyAgainMs: back,
    providerSawEnd: call.closedAt !== null,
    changeMadeJustBeforeKept: read.status === 200 && read.json?.name === marker,
  };
  note(
    `the core answered again ${back} ms after the renderer ended; the change made just before it is ` +
      `${report.rendererEnded.changeMadeJustBeforeKept ? "there" : "LOST"}; the connect screen is back`,
  );
  soft(report.rendererEnded.changeMadeJustBeforeKept, "the change made just before the renderer ended is there");
}
saveReport();

say("a second start of the core, with data");
{
  const after = await deviceNow();
  const asked = Date.now();
  startApp("--es", "core", "restart");
  const now = await ready(after);
  report.secondStart = { intentToReadyMs: now.readyAt - now.startedAt, amStartToReadySeenMs: Date.now() - asked };
  note(`ready ${report.secondStart.intentToReadyMs} ms after the intent`);
}

say("base64 text in place of ArrayBuffers on every channel");
{
  const after = await deviceNow();
  startApp("--es", "core", "restart", "--ez", "coreText", "true");
  const now = await ready(after);
  assert.equal(now.buffers, false, "the channels carry text");
  core.close();
  core = await openPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT);
  assert.equal((await api("GET", "/api/health")).status, 200);
  report.text = { twentyMiB: await twentyMiB("text") };
  try {
    report.text.streamedReply = await streamed("text");
  } catch (error) {
    soft(false, `the streamed reply with base64 text: ${error instanceof Error ? error.message : error}`);
    await diagnose("the streamed reply with base64 text");
  }
  const back = await deviceNow();
  startApp("--es", "core", "restart");
  await ready(back);
}
saveReport();

say("the checks' page: the protocol's edges, the network block, frames, and a 300 MiB answer read slowly");
core.close();
startApp("--es", "core", "check");
core = await openPage(`${CORE_ORIGIN}/check.html`, CORE_DEVTOOLS_PORT);
await waitFor("the checks' page", () =>
  core.run("location.pathname === '/check.html' && document.readyState === 'complete'"),
);
{
  assert.deepEqual(await core.run(OBJECTS), ["marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp"]);
  // The page's port is this object, which takes a "close" listener without throwing (and never calls it).
  const close = await core.run(
    `(() => { try { marinaraCoreRelay.addEventListener("close", () => {}); return "taken"; } catch (error) { return String(error); } })()`,
  );
  note(`the injected object and a "close" listener: ${close}`);
  assert.equal(close, "taken");

  // A hello with another version.
  const answered = await core.run(`new Promise((resolve) => {
    marinaraCoreRelay.addEventListener("message", (event) => typeof event.data === "string" && resolve(event.data));
    marinaraCoreRelay.postMessage(JSON.stringify({ t: "hello", version: 2 }));
    setTimeout(() => resolve(null), 5000);
  })`);
  assert.deepEqual(JSON.parse(answered), { t: "hello", version: 1 }, "the app answered with its own version");
  const refused = await state();
  const failed = await request({ path: "/api/health" });
  note(`state ${refused.state}: ${refused.reason}; a request: ${failed.head.error}`);
  assert.equal(refused.state, "failed");
  for (const text of [refused.reason, failed.head.error]) assert.match(String(text), /version 2 .*speaks 1/);
  report.versionRefused = { reason: refused.reason, request: failed.head.error };
}

/** Reloads the checks' page and waits for the new one. */
async function reloadCheckPage() {
  await core.run("window.qcOld = true");
  await core.send("Page.reload", { ignoreCache: true });
  await waitFor("the checks' page again", () => core.run("document.readyState === 'complete' && !window.qcOld"));
}

// The network block, with the page's own policy lifted, so the web view's guards are what stands.
await core.send("Page.setBypassCSP", { enabled: true });
await reloadCheckPage();
{
  const net = await startNetProbe();
  const cases = await core.run(`(async () => {
    const outcome = async (run) => {
      try {
        const response = await run();
        return response && typeof response.status === "number" ? "status " + response.status : "loaded";
      } catch (error) {
        return "failed: " + error.name;
      }
    };
    const image = (src) => new Promise((resolve) => {
      const picture = new Image();
      picture.onload = () => resolve("loaded");
      picture.onerror = () => resolve("failed");
      picture.src = src;
      setTimeout(() => resolve("no answer"), 5000);
    });
    // https: a page's http request would be stopped as mixed content before the network block is reached.
    const probe = ${JSON.stringify(`https://${HOST}:${net.port}`)};
    return {
      ownPage: await outcome(() => fetch("/index.html")),
      ownBundle: await outcome(() => fetch("/web-core/shipped.json")),
      missing: await outcome(() => fetch("/no-such-file")),
      post: await outcome(() => fetch("/index.html", { method: "POST", body: "x" })),
      outside: await outcome(() => fetch("/web-core/../../AndroidManifest.xml")),
      network: await outcome(() => fetch(probe + "/fetch")),
      networkNoCors: await outcome(() => fetch(probe + "/no-cors", { mode: "no-cors" })),
      networkHttp: await outcome(() => fetch(${JSON.stringify(`http://${HOST}:${net.port}`)} + "/http")),
      image: await image(probe + "/image.png"),
      module: await outcome(() => import(probe + "/module.mjs")),
      capacitor: await outcome(() => fetch("https://localhost/")),
      web: await outcome(() => fetch("https://example.com/")),
    };
  })()`);
  await sleep(1_000);
  note(JSON.stringify(cases));
  report.network = { ...cases, probeConnections: net.connections() };
  note(`connections that reached this machine: ${net.connections()}`);
  net.close();
  assert.equal(cases.ownPage, "status 200");
  assert.equal(cases.ownBundle, "status 200");
  assert.equal(cases.missing, "status 404");
  assert.equal(cases.post, "status 405");
  assert.notEqual(cases.outside, "status 200");
  assert.notEqual(cases.capacitor, "status 200");
  assert.equal(net.connections(), 0, "no connection reached this machine");
  for (const name of ["network", "networkNoCors", "networkHttp", "image", "module", "web"]) {
    soft(!["loaded", "status 200"].includes(cases[name]), `the network block: ${name} ${cases[name]}`);
  }
}

// Frames: a frame of the core's origin has the objects, and none of the three answers it; a frame of another origin.
{
  await core.run(`(() => {
    for (const src of ["/check.html", "https://other.invalid/"]) {
      const frame = document.createElement("iframe");
      frame.src = src;
      document.body.append(frame);
    }
    return true;
  })()`);
  await sleep(3_000);
  const probe = `(async () => {
    const names = ["marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp"].filter((name) => name in window);
    const answers = {};
    for (const name of names) {
      answers[name] = 0;
      window[name].addEventListener("message", () => (answers[name] += 1));
    }
    window.marinaraCoreRelay?.postMessage(JSON.stringify({ t: "hello", version: 1 }));
    window.marinaraDeviceFiles?.postMessage(JSON.stringify({ id: 1, op: "hello" }));
    window.marinaraDeviceFiles?.postMessage(JSON.stringify({ id: 2, op: "makeFolder", path: "qc-from-a-frame" }));
    window.marinaraHostHttp?.postMessage(JSON.stringify({ t: "hello" }));
    await new Promise((resolve) => setTimeout(resolve, 3000));
    return { origin: location.origin, names, answers };
  })()`;
  const same = await core.inFrame(CORE_ORIGIN, probe);
  const other = await core
    .inFrame("https://other.invalid", probe)
    .catch((/** @type {Error} */ error) => ({ error: error.message }));
  // Still the main frame's refusal of version 2: a frame's hello would have made the relay take that frame.
  const after = await Promise.race([request({ path: "/api/health" }), sleep(10_000).then(() => null)]);
  note(`a frame of ${CORE_ORIGIN}: ${JSON.stringify(same)}`);
  note(`a frame of https://other.invalid: ${JSON.stringify(other)}`);
  report.frames = { same, other };
  soft(same !== null, "a frame of the core's origin loaded");
  for (const [name, count] of Object.entries(same?.answers ?? {})) soft(count === 0, `${name} answered a frame`);
  for (const [name, count] of Object.entries(other?.answers ?? {}))
    soft(count === 0, `${name} answered a frame of another origin`);
  soft(
    /version 2/.test(String(after?.head.error)),
    `the frame's hello did not reach the relay (a request: ${after ? JSON.stringify(after.head) : "no answer in 10 s"})`,
  );
  const made = adb(
    "shell",
    `run-as ${PACKAGE} sh -c 'ls files/engine/data 2>/dev/null | grep -c qc-from-a-frame || true'`,
  );
  soft(made.trim() === "0", "a frame's makeFolder made nothing");
}

/**
 * A port on this machine that counts every connection made to it, for the network block: a TLS handshake or an http
 * request reaching it shows a load went to the network, whatever the page then makes of the answer.
 */
async function startNetProbe() {
  let connections = 0;
  /** @type {Set<import("node:net").Socket>} */
  const open = new Set();
  const server = createTcpServer((socket) => {
    connections += 1;
    open.add(socket);
    socket.on("close", () => open.delete(socket));
    socket.on("error", () => undefined);
    socket.end();
  });
  server.listen(0, "0.0.0.0");
  await once(server, "listening");
  const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
  return {
    port,
    connections: () => connections,
    close: () => {
      for (const socket of open) socket.destroy();
      server.close();
    },
  };
}

/** Serves a fake core on the checks' page whose /big answers `size` bytes, made as the relay asks for them. */
const FAKE_CORE = (/** @type {number} */ size) => `(async () => {
  const { serveCore } = await import("/relay-protocol.mjs");
  const piece = new Uint8Array(256 * 1024).map((_, index) => (index * 7 + 3) & 255);
  const core = {
    async handleRelayed(request) {
      let sent = 0;
      return {
        status: 200,
        statusText: "OK",
        headers: [["content-type", "application/octet-stream"], ["content-length", String(${size})]],
        body: new ReadableStream({
          pull(controller) {
            if (sent >= ${size}) return controller.close();
            const part = piece.subarray(0, Math.min(piece.length, ${size} - sent));
            sent += part.length;
            controller.enqueue(part.slice());
          },
        }, { highWaterMark: 0 }),
      };
    },
    async flush() {},
  };
  window.qcServed = serveCore(marinaraCoreRelay, { core: Promise.resolve(core) });
  return true;
})()`;

/** Reads a `size` answer of the fake core slowly through the relay and answers what was held meanwhile. */
async function slowBig(/** @type {string} */ label, /** @type {number} */ size, /** @type {number} */ delayMs) {
  await core.run(FAKE_CORE(size));
  // Not ready(): the page before this one was refused (failed) until the fake core's hello.
  await waitFor("the fake core", async () => (await state()).state === "ready", 30_000, 100);
  /** @type {Array<{ at: number } & ReturnType<typeof memory>>} */
  const samples = [];
  const started = Date.now();
  const reading = request({
    path: "/big",
    discard: true,
    readSize: 64 * 1024,
    readDelayMs: delayMs,
    statsEveryBytes: 32 * MIB,
    timeoutMs: 900_000,
  });
  let done = false;
  void reading.finally(() => (done = true));
  const baseline = memory();
  while (!done) {
    await sleep(5_000);
    if (!done) samples.push({ at: Math.round((Date.now() - started) / 1000), ...memory() });
  }
  const { head, trailer } = await reading;
  assert.equal(head.status, 200);
  assert.equal(trailer.error, null, trailer.error);
  assert.equal(trailer.bytes, size, "the whole answer arrived");
  const pageHeld = Math.max(
    0,
    ...trailer.stats.map((/** @type {{ peakHeldBytes: number }} */ entry) => entry.peakHeldBytes),
  );
  const relayHeld = Math.max(
    trailer.maxRelayHeldBytes,
    ...trailer.stats.map((/** @type {{ relayPeakHeldBytes: number }} */ entry) => entry.relayPeakHeldBytes),
  );
  const result = {
    mib: size / MIB,
    seconds: round(trailer.ms / 1000),
    mibPerSecond: round(size / MIB / (trailer.ms / 1000)),
    relayHeldMaxBytes: relayHeld,
    pageHeldMaxBytes: pageHeld,
    javaHeapGrowthMiB: round((trailer.javaHeapMax - trailer.javaHeapBefore) / MIB),
    memoryBefore: baseline,
    memorySamples: samples,
  };
  note(
    `${label}: ${result.mib} MiB in ${result.seconds} s (${result.mibPerSecond} MiB/s, read in 64 KiB pieces ${delayMs} ms apart); ` +
      `the relay held at most ${relayHeld} bytes (its window: ${RELAY_WINDOW_BYTES}), the page ${pageHeld}; ` +
      `the app's Java heap grew ${result.javaHeapGrowthMiB} MiB; memory (app + renderer, MiB): ${baseline.total} before, ` +
      `${samples.map((sample) => sample.total).join(", ")} during`,
  );
  assert.ok(relayHeld <= RELAY_WINDOW_BYTES, "the relay held no more than its window");
  assert.ok(pageHeld <= 2 * MIB, "the page held no more than a read beyond its piece");
  assert.ok(Math.max(...samples.map((sample) => sample.total)) - baseline.total < 96, "the app's memory stayed flat");
  return result;
}

say("300 MiB read slowly through the relay, ArrayBuffers");
await reloadCheckPage();
report.slowRead = await slowBig("ArrayBuffers", 300 * MIB, 5);
saveReport();

say("64 MiB read slowly through the relay, base64 text");
const bufferPage = core.id;
core.close();
startApp("--es", "core", "check", "--ez", "coreText", "true");
core = await openPage(`${CORE_ORIGIN}/check.html`, CORE_DEVTOOLS_PORT, bufferPage);
await waitFor("the checks' page", () =>
  core.run("location.pathname === '/check.html' && document.readyState === 'complete'"),
);
report.slowReadText = await slowBig("text", 64 * MIB, 5);

say("the core stopped: its web view goes");
core.close();
startApp("--es", "core", "stop");
await waitFor("the core's page to go", async () => !(await hasPage(CORE_ORIGIN, CORE_DEVTOOLS_PORT)), 15_000);
assert.equal((await state()).core, false);
assert.ok(await hasPage(APP_ORIGIN, APP_DEVTOOLS_PORT), "the connect screen stays");

say("nothing about a request is in the app's log");
{
  const log = adb("logcat", "-d");
  const leaked = ["qc-not-a-key", "[pieces] go"].filter((text) => log.includes(text));
  assert.deepEqual(leaked, [], "the log holds no key and no message");
}

report.finished = new Date().toISOString();
saveReport();
app.close();
provider.close();
adb("forward", "--remove", `tcp:${DRIVER_PORT}`);

const table = [
  ["Android System WebView", report.webView],
  [
    "Memory, connect screen alone (app + renderer)",
    `${report.memoryConnectScreen.app} + ${report.memoryConnectScreen.renderer} MiB`,
  ],
  ["Memory, core ready and idle 30 s", `${report.memoryCoreIdle.app} + ${report.memoryCoreIdle.renderer} MiB`],
  ["First start, intent to ready", `${report.firstStart.intentToReadyMs} ms`],
  ["Second start, intent to ready", `${report.secondStart.intentToReadyMs} ms`],
  ["Cold start after am kill, process start to ready", `${report.amKill.coldStartToReadyMs} ms`],
  [
    "Connect screen's longest pause (10 ms timer), core starting",
    `${report.firstStart.connectScreenLongestPauseMs} ms`,
  ],
  ["Connect screen's longest pause, 20 MiB upload", `${report.twentyMiB.connectScreenLongestPauseMs} ms`],
  ["20 MiB up / down, ArrayBuffers", `${report.twentyMiB.upMs} / ${report.twentyMiB.downMs} ms`],
  ["20 MiB up / down, base64 text", `${report.text.twentyMiB.upMs} / ${report.text.twentyMiB.downMs} ms`],
  ["GET /api/health ×200 in a row, median / worst", `${report.health200.medianMs} / ${report.health200.worstMs} ms`],
  [
    "GET /api/health ×50 at once, median / worst",
    `${report.health50AtOnce.medianMs} / ${report.health50AtOnce.worstMs} ms`,
  ],
  [
    "Streamed piece delay, ArrayBuffers, median / worst",
    `${report.streamedReply.median} / ${report.streamedReply.worst} ms`,
  ],
  [
    "Streamed piece delay, base64 text, median / worst",
    report.text.streamedReply
      ? `${report.text.streamedReply.median} / ${report.text.streamedReply.worst} ms`
      : "failed",
  ],
  ["Cancel to the provider seeing the end", `${report.cancel.ms} ms`],
  [
    "A change's answer (POST /api/lorebooks), of it the flush",
    `${report.amKill.changeAnswerMs} ms, ${report.amKill.changeFlushMs} ms`,
  ],
  ["Flush on pause", `${report.amKill.pauseFlushMs} ms`],
  [
    "Page after Home",
    report.background.ranAfterHomeMs === null
      ? `ran all 60 s (median tick ${report.background.medianGapMs} ms)`
      : `stopped after ${report.background.ranAfterHomeMs} ms`,
  ],
  ["Renderer ended to the core answering again", `${report.rendererEnded.readyAgainMs} ms`],
  [`100 ms timer over ${timerMinutes} min, worst lateness`, `${report.timer.worstLateMs} ms`],
  [
    "300 MiB read slowly: relay / page held at most",
    `${report.slowRead.relayHeldMaxBytes} / ${report.slowRead.pageHeldMaxBytes} bytes`,
  ],
];
console.log("\n| Emulator check | Number |\n| --- | --- |");
for (const [name, value] of table) console.log(`| ${name} | ${value} |`);
report.failures = failures;
saveReport();
if (failures.length) {
  say(`failed: ${failures.join("; ")}`);
  process.exit(1);
}
say("passed");
process.exit(0);
