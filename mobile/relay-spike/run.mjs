// MEASUREMENT ONLY (relay spike, #11270; not for merge). Measures two ways to carry the interface's HTTP requests to
// the on-device core's page in the Android app: A, interception (InterceptRelay.java), and B, a loopback server
// (LoopbackRelay.java), beside D, a page the interface's web view loads straight from the network (as the client app
// shows a remote Engine today). No npm dependencies. CI runs it (.github/workflows/mobile-relay-measure.yml) after
// scripts/perf/setup-android.sh boots the emulator and an Engine runs on the runner at port 7860.
//
//   node mobile/relay-spike/run.mjs <apk> --part measure [--out dir] [--reboot]
//   node mobile/relay-spike/run.mjs <apk> --part client --relay direct|A|B [--out dir]
//
// The pages are driven through Chrome DevTools, which the debug build opens to adb. Times compare the ways with each
// other on a PC processor; they are not a phone's speed.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pattern, sha256, startCheckServer } from "../scripts/http-check-server.mjs";

const PACKAGE = "net.marinaraengine.app";
const SPIKE = `${PACKAGE}/.relayspike.RelaySpikeActivity`;
const MAIN = `${PACKAGE}/.MainActivity`;
const DEVTOOLS_PORT = 9335;
const ADB = process.env.ADB ?? "adb";
const MIB = 1 << 20;
const HOST = "10.0.2.2";
const ENGINE = `http://${HOST}:7860`;
const FIXED_PORT = 46219;
const LEAK_PORT = 46300;
const DRIVER = "http://127.0.0.1:9515";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    part: { type: "string", default: "measure" },
    relay: { type: "string", default: "A" },
    out: { type: "string", default: "/tmp/relay-spike" },
    reboot: { type: "boolean", default: false },
  },
});
const [apk] = positionals;
if (!apk) throw new Error("Usage: run.mjs <apk> --part measure|client [--relay direct|A|B] [--out dir]");
const out = values.out ?? "/tmp/relay-spike";
mkdirSync(out, { recursive: true });

const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @param {string[]} args */
const adb = (...args) =>
  execFileSync(ADB, args, {
    encoding: "utf8",
    timeout: 90_000,
    maxBuffer: 256 * MIB,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
const shell = (/** @type {string} */ command) => adb("shell", command);
const logFile = join(out, "run.log");
/** @param {string} text */
const log = (text) => {
  const line = `[relay ${new Date().toISOString().slice(11, 19)}] ${text}`;
  console.log(line);
  appendFileSync(logFile, `${line}\n`);
};
/** @type {Record<string, any>} */
const results = { started: new Date().toISOString(), part: values.part };
const save = () =>
  writeFileSync(
    join(out, `results-${values.part}${values.part === "client" ? `-${values.relay}` : ""}.json`),
    JSON.stringify(results, null, 1),
  );
/** @param {string} name */
const screenshot = (name) => {
  try {
    writeFileSync(
      join(out, `${name}.png`),
      execFileSync(ADB, ["exec-out", "screencap", "-p"], { maxBuffer: 64e6, timeout: 30_000 }),
    );
  } catch (error) {
    log(`no screenshot ${name}: ${error instanceof Error ? error.message : error}`);
  }
};
/** Short JSON for the log. @param {unknown} value */
const short = (value) => {
  const text = JSON.stringify(value) ?? "undefined";
  return text.length > 600 ? `${text.slice(0, 600)}…` : text;
};

/**
 * @template T
 * @param {string} what @param {() => T | Promise<T>} test
 * @returns {Promise<NonNullable<T>>}
 */
async function waitFor(what, test, timeoutMs = 60_000, every = 300) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const value = await test();
      if (value) return /** @type {NonNullable<T>} */ (value);
    } catch (error) {
      lastError = error;
    }
    await sleep(every);
  }
  throw new Error(`Timed out waiting for ${what}${lastError instanceof Error ? ` (${lastError.message})` : ""}`);
}

/** @template T @param {Promise<T>} promise @param {number} ms @param {string} what @returns {Promise<T>} */
const within = (promise, ms, what) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} took over ${ms} ms`)), ms)),
  ]);

/** Median, 95th percentile, max and mean of a list of numbers, rounded. @param {number[]} list */
function stats(list) {
  const sorted = list.filter((value) => typeof value === "number" && Number.isFinite(value)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const at = (/** @type {number} */ q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const round = (/** @type {number} */ value) => Math.round(value * 10) / 10;
  return {
    n: sorted.length,
    median: round(at(0.5)),
    p95: round(at(0.95)),
    max: round(sorted[sorted.length - 1]),
    mean: round(sorted.reduce((sum, value) => sum + value, 0) / sorted.length),
  };
}

/**
 * Runs one case into a store, with a time limit; a failure is recorded and the run goes on.
 * @param {Record<string, any>} store @param {string} name @param {() => Promise<any>} run
 */
async function kase(store, name, run, timeoutMs = 180_000) {
  const started = Date.now();
  try {
    store[name] = await within(run(), timeoutMs, name);
    log(`${name} (${Math.round((Date.now() - started) / 1000)} s): ${short(store[name])}`);
  } catch (error) {
    store[name] = { failed: error instanceof Error ? error.message : String(error) };
    log(`${name}: FAILED ${store[name].failed}`);
  }
  save();
  return store[name];
}

// Chrome DevTools

/** @returns {Promise<Array<{ type: string, url: string, webSocketDebuggerUrl: string, description: string }>>} */
const targets = async () =>
  (await fetch(`http://127.0.0.1:${DEVTOOLS_PORT}/json`, { signal: AbortSignal.timeout(4000) })).json();

/** Whether the app's DevTools answers: it does not while Android has the app frozen. */
async function devtoolsAnswers() {
  try {
    await (await fetch(`http://127.0.0.1:${DEVTOOLS_PORT}/json/version`, { signal: AbortSignal.timeout(2000) })).text();
    return true;
  } catch {
    return false;
  }
}

/** @param {string} url @param {string} what */
async function connect(url, what, enableTimeoutMs = 120_000) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error(`DevTools of ${what} did not open`));
  });
  /** @type {Map<number, (message: any) => void>} */
  const pending = new Map();
  /** @type {Map<string, Array<(params: any) => void>>} */
  const listeners = new Map();
  /** @type {Map<string, number>} */
  const contexts = new Map();
  let nextId = 0;
  let open = true;
  socket.onclose = () => {
    open = false;
    for (const settle of pending.values()) settle({ error: { message: `DevTools of ${what} closed` } });
    pending.clear();
  };
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    if (message.method) {
      if (message.method === "Runtime.executionContextCreated") {
        const { id, auxData } = message.params.context;
        if (auxData?.isDefault) contexts.set(auxData.frameId, id);
      }
      for (const listener of listeners.get(message.method) ?? []) listener(message.params);
      return;
    }
    const settle = pending.get(message.id);
    pending.delete(message.id);
    settle?.(message);
  };
  /** @param {string} method @param {object} [params] @returns {Promise<any>} */
  const send = (method, params = {}, timeoutMs = 120_000) =>
    new Promise((resolve, reject) => {
      if (!open) return reject(new Error(`DevTools of ${what} closed`));
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} on ${what} got no answer in ${timeoutMs} ms`));
      }, timeoutMs);
      pending.set(id, (message) => {
        clearTimeout(timer);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  /** @param {string} expression @param {number} [timeoutMs] @param {number} [contextId] */
  const run = async (expression, timeoutMs = 120_000, contextId) => {
    const { result, exceptionDetails } = await send(
      "Runtime.evaluate",
      { expression, contextId, returnByValue: true, awaitPromise: true, userGesture: true },
      timeoutMs,
    );
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  await send("Runtime.enable", {}, enableTimeoutMs).catch((error) => {
    socket.close();
    throw error;
  });
  return {
    what,
    send,
    run,
    alive: () => open,
    /** @param {string} method @param {(params: any) => void} listener */
    on(method, listener) {
      listeners.set(method, [...(listeners.get(method) ?? []), listener]);
    },
    /** Runs in the page's own context of the first frame whose address starts with start. @param {string} start @param {string} expression */
    async inFrame(start, expression, timeoutMs = 60_000) {
      const { frameTree } = await send("Page.getFrameTree");
      /** @type {any[]} */
      const all = [];
      const walk = (/** @type {any} */ node) => {
        for (const child of node.childFrames ?? []) {
          all.push(child.frame);
          walk(child);
        }
      };
      walk(frameTree);
      const frame = all.find((child) => child.url.startsWith(start));
      if (!frame) throw new Error(`No frame at ${start} (frames: ${all.map((child) => child.url).join(", ")})`);
      const context = contexts.get(frame.id);
      if (context === undefined) throw new Error(`No script context for the frame at ${start}`);
      return run(expression, timeoutMs, context);
    },
    close() {
      open = false;
      socket.close();
    },
  };
}
/** @typedef {Awaited<ReturnType<typeof connect>>} Session */

/** @param {(target: { type: string, url: string }) => boolean} predicate @param {string} what */
async function attach(predicate, what, timeoutMs = 60_000) {
  const target = await waitFor(
    what,
    async () => (await targets()).find((page) => page.type === "page" && predicate(page)),
    timeoutMs,
  );
  return connect(target.webSocketDebuggerUrl, what);
}

/**
 * The interface's page: a page target other than the core's, attached to a window. Newer web views list more page
 * targets (some empty, some that never answer), so each candidate gets a short try.
 */
async function attachInterface() {
  /** @type {string[]} */
  const seen = [];
  const end = Date.now() + 60_000;
  while (Date.now() < end) {
    const list = await targets().catch(() => []);
    const candidates = list.filter((target) => {
      if (target.type !== "page" || target.url.startsWith("https://localhost")) return false;
      try {
        return JSON.parse(target.description || "{}").attached === true;
      } catch {
        return false;
      }
    });
    for (const target of candidates) {
      try {
        return await connect(target.webSocketDebuggerUrl, "interface", 10_000);
      } catch (error) {
        seen.push(
          `${target.url.slice(0, 60)} ${target.description}: ${error instanceof Error ? error.message : error}`,
        );
      }
    }
    if (!candidates.length)
      seen.push(
        `no candidate among ${JSON.stringify(list.map((target) => [target.type, target.url.slice(0, 60), target.description]))}`,
      );
    await sleep(500);
  }
  throw new Error(`No interface page answered: ${seen.slice(-6).join(" | ")}`);
}

/** @param {string} pid */
function forward(pid) {
  try {
    adb("forward", "--remove", `tcp:${DEVTOOLS_PORT}`);
  } catch {
    // none yet
  }
  adb("forward", `tcp:${DEVTOOLS_PORT}`, `localabstract:webview_devtools_remote_${pid}`);
}

// The interface's helpers, run in its page through DevTools

function uiHelpers() {
  /** @type {any} */
  const page = window;
  if (page.uiCheck) return "already";
  const now = () => performance.timeOrigin + performance.now();
  const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const hex = (/** @type {ArrayBuffer} */ buffer) =>
    [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const hash = async (/** @type {any} */ bytes) =>
    crypto.subtle ? hex(await crypto.subtle.digest("SHA-256", bytes)) : null;
  const pattern = (/** @type {number} */ size) => {
    const bytes = new Uint8Array(size);
    for (let index = 0; index < size; index += 1) bytes[index] = (index * 7 + 3) & 255;
    return bytes;
  };
  const failed = (/** @type {any} */ error) => ({ error: `${error?.name ?? "Error"}: ${error?.message ?? error}` });
  /** @template T @param {Promise<T>} promise @param {number} ms @param {string} what @returns {Promise<T>} */
  const race = (promise, ms, what) =>
    Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} timed out`)), ms))]);
  const path = (/** @type {string} */ url) => {
    const parsed = new URL(url, location.href);
    return parsed.origin === location.origin ? parsed.pathname + parsed.search : parsed.href;
  };
  /** @type {Record<string, any>} */
  const running = {};
  /** @type {number[]} */
  const frames = [];
  /** @type {any[]} */
  const taps = [];
  /** @type {any} */
  let ticks = null;
  addEventListener(
    "pointerdown",
    (event) => taps.push({ delay: performance.now() - event.timeStamp, at: now(), type: event.pointerType }),
    true,
  );
  const join = (/** @type {string} */ url, /** @type {string} */ extra) =>
    url + (url.includes("?") ? "&" : "?") + extra;

  page.uiCheck = {
    async info() {
      const paint = performance.getEntriesByType("paint").map((entry) => [entry.name, Math.round(entry.startTime)]);
      return {
        origin: location.origin,
        href: location.href,
        secure: isSecureContext,
        subtle: !!crypto.subtle,
        serviceWorker: "serviceWorker" in navigator,
        mediaDevices: !!navigator.mediaDevices,
        getUserMedia: !!navigator.mediaDevices?.getUserMedia,
        storage: !!navigator.storage,
        persisted: await navigator.storage?.persisted?.().catch(() => null),
        quotaMiB: await navigator.storage
          ?.estimate?.()
          .then((estimate) => Math.round((estimate.quota ?? 0) / (1 << 20)))
          .catch(() => null),
        channels: page.uiCheck.channels(),
        shim: !!page.__relayShim,
        paint,
        timeOrigin: performance.timeOrigin,
        userAgent: navigator.userAgent,
      };
    },
    channels() {
      return [
        "marinaraRelayBody",
        "marinaraRelaySpike",
        "marinaraHostHttp",
        "marinaraDeviceFiles",
        "marinaraAppChannel",
        "Capacitor",
        "androidBridge",
      ].filter((name) => name in window);
    },
    /** n requests, one at a time or all at once; each one's time from fetch() to the body read. */
    async times(/** @type {string} */ url, /** @type {number} */ n, concurrent = false) {
      const one = async (/** @type {number} */ index) => {
        const started = performance.now();
        const response = await fetch(join(url, `i=${index}`), { cache: "no-store" });
        await response.text();
        if (!response.ok) throw new Error(`status ${response.status}`);
        return performance.now() - started;
      };
      const started = performance.now();
      if (!concurrent) {
        const times = [];
        for (let index = 0; index < n; index += 1) times.push(await one(index));
        return { times, totalMs: performance.now() - started, failures: 0 };
      }
      const settled = await Promise.allSettled(Array.from({ length: n }, (_, index) => one(index)));
      return {
        times: settled.flatMap((entry) => (entry.status === "fulfilled" ? [entry.value] : [])),
        failures: settled.filter((entry) => entry.status === "rejected").length,
        firstFailure: settled.find((entry) => entry.status === "rejected")?.reason?.message ?? null,
        totalMs: performance.now() - started,
      };
    },
    async fetchOnce(/** @type {string} */ url) {
      const started = performance.now();
      try {
        const response = await fetch(url, { cache: "no-store" });
        const text = await response.text();
        return { ms: performance.now() - started, status: response.status, text: text.slice(0, 120) };
      } catch (error) {
        return { ms: performance.now() - started, ...failed(error) };
      }
    },
    async methods() {
      /** @type {Record<string, any>} */
      const result = {};
      for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
        try {
          const response = await fetch(`/s/echo?m=${method}`, {
            method,
            headers: { "content-type": "application/json" },
            body: method === "GET" ? undefined : JSON.stringify({ hello: method }),
          });
          const echo = await response.json();
          result[method] = {
            status: response.status,
            method: echo.method,
            bodyLength: echo.bodyLength,
            body: echo.bodyText,
          };
        } catch (error) {
          result[method] = failed(error);
        }
      }
      return result;
    },
    async headers() {
      const form = new FormData();
      form.append("a", "1");
      form.append("f", new File(["x"], "x.txt"));
      const response = await fetch("/s/echo?headers", {
        method: "POST",
        body: form,
        headers: { "x-custom": "relay-check" },
      });
      return response.json();
    },
    async upload(/** @type {number} */ size, url = "/s/echo") {
      const bytes = pattern(size);
      const sent = await hash(bytes);
      const started = performance.now();
      const response = await fetch(url, {
        method: "POST",
        body: bytes,
        headers: { "content-type": "application/octet-stream" },
      });
      const echo = await response.json();
      return {
        ms: performance.now() - started,
        status: response.status,
        bodyLength: echo.bodyLength,
        same: sent ? echo.bodySha256 === sent : null,
      };
    },
    async multipart(/** @type {number} */ size) {
      const bytes = pattern(size);
      const sent = await hash(bytes);
      const form = new FormData();
      form.append("note", "multipart");
      form.append("file", new File([bytes], "big.bin", { type: "application/octet-stream" }));
      const started = performance.now();
      const response = await fetch("/s/echo?multipart", { method: "POST", body: form });
      const echo = await response.json();
      return {
        ms: performance.now() - started,
        status: response.status,
        file: echo.file,
        same: echo.file?.sha256 === sent,
        type: echo.headers.find((/** @type {string[]} */ [name]) => name.toLowerCase() === "content-type")?.[1],
      };
    },
    async xhrUpload(/** @type {number} */ size) {
      const bytes = pattern(size);
      const sent = await hash(bytes);
      return race(
        new Promise((resolve) => {
          const request = new XMLHttpRequest();
          /** @type {any[]} */
          const progress = [];
          const started = performance.now();
          let uploadLoad = false;
          request.upload.onprogress = (event) =>
            progress.push({ loaded: event.loaded, total: event.total, at: Math.round(performance.now() - started) });
          request.upload.onload = () => (uploadLoad = true);
          request.onload = () => {
            let echo = null;
            try {
              echo = JSON.parse(request.responseText);
            } catch {
              // not JSON
            }
            resolve({
              ms: performance.now() - started,
              status: request.status,
              progressEvents: progress.length,
              firstProgress: progress[0] ?? null,
              lastProgress: progress.at(-1) ?? null,
              uploadLoad,
              bodyLength: echo?.bodyLength,
              same: sent ? echo?.bodySha256 === sent : null,
            });
          };
          request.onerror = () => resolve({ error: "xhr error", progressEvents: progress.length });
          request.open("POST", "/s/echo?xhr");
          request.setRequestHeader("content-type", "application/octet-stream");
          request.send(new Blob([bytes]));
        }),
        180_000,
        "xhr upload",
      );
    },
    async download(/** @type {string} */ url) {
      const started = performance.now();
      const response = await fetch(url, { cache: "no-store" });
      const buffer = await response.arrayBuffer();
      return {
        ms: performance.now() - started,
        status: response.status,
        size: buffer.byteLength,
        sha256: await hash(buffer),
      };
    },
    /** A streamed reply read with fetch's reader: each record's delay from leaving the core to reaching this page. */
    async stream(/** @type {string} */ url, offset = 0) {
      const started = now();
      const response = await fetch(url, { cache: "no-store" });
      const headAt = now();
      const reader = /** @type {ReadableStream<Uint8Array>} */ (response.body).getReader();
      const decoder = new TextDecoder();
      let rest = "";
      /** @type {number[]} */
      const delays = [];
      /** @type {number[]} */
      const arrivals = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const at = now();
        arrivals.push(at);
        const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
        rest = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const [index = -1, sent = 0] = line.split(" ").map(Number);
          delays[index] = Math.round((at - (sent + offset)) * 10) / 10;
        }
      }
      return {
        status: response.status,
        headMs: Math.round(headAt - started),
        reads: arrivals.length,
        spread: Math.round((arrivals.at(-1) ?? 0) - (arrivals[0] ?? 0)),
        delays,
      };
    },
    sse(/** @type {string} */ url, count = 20, offset = 0) {
      return race(
        new Promise((resolve) => {
          /** @type {number[]} */
          const delays = [];
          const source = new EventSource(url);
          source.onmessage = (event) => {
            const at = now();
            const [index = -1, sent = 0] = String(event.data).split(" ").map(Number);
            delays[index] = Math.round((at - (sent + offset)) * 10) / 10;
            if (delays.filter((delay) => delay !== undefined).length >= count) {
              source.close();
              resolve({ delays });
            }
          };
          source.onerror = () => {
            source.close();
            resolve({ delays, error: "EventSource error", readyState: source.readyState });
          };
        }),
        60_000,
        "EventSource",
      );
    },
    async abortAfter(/** @type {string} */ url, /** @type {number} */ pieces) {
      const controller = new AbortController();
      const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
      const reader = /** @type {ReadableStream<Uint8Array>} */ (response.body).getReader();
      for (let index = 0; index < pieces; index += 1) await reader.read();
      const abortAt = now();
      controller.abort();
      return { abortAt };
    },
    async abortBeforeHead(/** @type {string} */ url, /** @type {number} */ ms) {
      const controller = new AbortController();
      const outcome = fetch(url, { signal: controller.signal }).then(
        (response) => `answered ${response.status}`,
        (error) => error.name,
      );
      await sleep(ms);
      const abortAt = now();
      controller.abort();
      return { abortAt, outcome: await outcome };
    },
    closeSseAfter(/** @type {string} */ url, /** @type {number} */ events) {
      return race(
        new Promise((resolve) => {
          let seen = 0;
          const source = new EventSource(url);
          source.onmessage = () => {
            seen += 1;
            if (seen < events) return;
            const closeAt = now();
            source.close();
            resolve({ closeAt });
          };
          source.onerror = () => resolve({ error: "EventSource error" });
        }),
        30_000,
        "EventSource close",
      );
    },
    async slowStart(/** @type {string} */ url) {
      const response = await fetch(url, { cache: "no-store" });
      running.slow = { reader: /** @type {ReadableStream<Uint8Array>} */ (response.body).getReader(), read: 0 };
      return { status: response.status };
    },
    async slowRead(/** @type {number} */ seconds, /** @type {number} */ gap) {
      const entry = running.slow;
      const end = performance.now() + seconds * 1000;
      let pieces = 0;
      let largest = 0;
      while (performance.now() < end) {
        const { done, value } = await entry.reader.read();
        if (done) break;
        pieces += 1;
        largest = Math.max(largest, value.byteLength);
        entry.read += value.byteLength;
        await sleep(gap);
      }
      await entry.reader.cancel();
      return { read: entry.read, pieces, largest };
    },
    async media() {
      const audio = new Audio();
      const wait = (/** @type {string} */ type, /** @type {number} */ ms) =>
        race(
          new Promise((resolve) => audio.addEventListener(type, () => resolve(true), { once: true })),
          ms,
          type,
        ).catch((error) => String(error.message));
      audio.preload = "auto";
      audio.src = "/s/range.wav";
      const canplay = await wait("canplay", 15_000);
      const played = await audio.play().then(
        () => "playing",
        (error) => `${error.name}`,
      );
      audio.currentTime = 20;
      const seeked = await wait("seeked", 10_000);
      /** @type {Record<string, any>} */
      const result = {
        canplay,
        played,
        seeked,
        duration: audio.duration,
        currentTime: audio.currentTime,
        error: audio.error ? `${audio.error.code} ${audio.error.message}` : null,
      };
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      for (const range of ["bytes=100-199", "bytes=900000-"]) {
        try {
          const ranged = await fetch("/s/range.wav", { headers: { range } });
          result[range] = {
            status: ranged.status,
            length: (await ranged.arrayBuffer()).byteLength,
            contentRange: ranged.headers.get("content-range"),
          };
        } catch (error) {
          result[range] = failed(error);
        }
      }
      return result;
    },
    async cookies() {
      /** @type {Record<string, any>} */
      const result = {};
      result.set = (await fetch("/s/cookie/set")).status;
      result.documentCookie = document.cookie;
      result.coreGot = (await (await fetch("/s/cookie/get")).json()).cookie;
      result.raw = (await fetch("/s/cookie/set?cookie=raw&name=raw")).status;
      result.documentCookieAfterRaw = document.cookie;
      result.coreGotAfterRaw = (await (await fetch("/s/cookie/get")).json()).cookie;
      const repeat = await fetch("/s/repeat");
      result.repeatHeader = repeat.headers.get("x-repeat");
      result.documentCookieAfterRepeat = document.cookie;
      return result;
    },
    async statuses() {
      /** @type {Record<string, any>} */
      const result = {};
      for (const code of [204, 301, 302, 303, 307, 401, 404, 500]) {
        try {
          const response = await fetch(`/s/status?code=${code}`, code === 307 ? { method: "POST", body: "kept" } : {});
          const text = await response.text();
          result[code] = {
            status: response.status,
            redirected: response.redirected,
            url: path(response.url),
            body: text.slice(0, 40),
          };
        } catch (error) {
          result[code] = failed(error);
        }
      }
      try {
        const response = await fetch("/s/status?code=302", { redirect: "manual" });
        result.manual302 = { type: response.type, status: response.status };
      } catch (error) {
        result.manual302 = failed(error);
      }
      try {
        const response = await fetch("/s/status?code=302&reflect=1");
        result.reflect302 = {
          status: response.status,
          redirected: response.redirected,
          url: path(response.url),
          location: response.headers.get("location"),
          body: (await response.text()).slice(0, 40),
        };
      } catch (error) {
        result.reflect302 = failed(error);
      }
      result.frame302 = await new Promise((resolve) => {
        const frame = document.createElement("iframe");
        frame.src = "/s/status?code=302";
        frame.onload = () => {
          try {
            resolve({
              location: path(frame.contentWindow?.location.href ?? ""),
              text: frame.contentDocument?.body.innerText.slice(0, 60),
            });
          } catch (error) {
            resolve(failed(error));
          }
          frame.remove();
        };
        document.body.append(frame);
        setTimeout(() => resolve({ error: "no load" }), 10_000);
      });
      const first = await fetch("/s/etag", { cache: "no-cache" });
      await first.text();
      const second = await fetch("/s/etag", { cache: "no-cache" });
      const secondText = await second.text();
      const explicit = await fetch("/s/etag", { cache: "no-store", headers: { "if-none-match": '"relay-v1"' } });
      result.etag = {
        first: first.status,
        second: second.status,
        secondLength: secondText.length,
        explicit: explicit.status,
      };
      return result;
    },
    async assets() {
      /** @type {Record<string, any>} */
      const result = {};
      result.dynamicImport = await import("/s/module.mjs").then(
        (module) => module.value,
        (error) => failed(error),
      );
      result.dynamicImport2 = await import("/s/dynamic.mjs").then(
        (module) => module.default,
        (error) => failed(error),
      );
      result.moduleScript = await new Promise((resolve) => {
        const script = document.createElement("script");
        script.type = "module";
        script.src = "/s/module.mjs?tag";
        script.onload = () => resolve("loaded");
        script.onerror = () => resolve("error");
        document.head.append(script);
        setTimeout(() => resolve("timeout"), 10_000);
      });
      result.stylesheet = await new Promise((resolve) => {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/s/style.css";
        link.onload = () => resolve(getComputedStyle(document.getElementById("probe") ?? document.body).width);
        link.onerror = () => resolve("error");
        document.head.append(link);
        setTimeout(() => resolve("timeout"), 10_000);
      });
      result.font = await new FontFace("RelayFont", "url(/s/font.ttf)").load().then(
        (font) => font.status,
        (error) => failed(error),
      );
      result.image = await new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(`${image.naturalWidth}x${image.naturalHeight}`);
        image.onerror = () => resolve("error");
        image.src = "/s/image.png";
        setTimeout(() => resolve("timeout"), 10_000);
      });
      result.workerFetch = await new Promise((resolve) => {
        const target = JSON.stringify(`${location.origin}/s/echo?from=worker`);
        const code = `fetch(${target}, { method: "POST", body: "from a worker" }).then((r) => r.json()).then((e) => postMessage({ bodyLength: e.bodyLength, via: e.via }), (e) => postMessage({ error: String(e) }));`;
        const worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
        worker.onmessage = (event) => {
          resolve(event.data);
          worker.terminate();
        };
        worker.onerror = (event) => resolve({ error: event.message });
        setTimeout(() => resolve("timeout"), 15_000);
      });
      try {
        const zipped = await fetch("/s/gzip");
        const text = await zipped.text();
        result.gzip = {
          status: zipped.status,
          length: text.length,
          decoded: text.startsWith("gzip check"),
          encoding: zipped.headers.get("content-encoding"),
        };
      } catch (error) {
        result.gzip = failed(error);
      }
      return result;
    },
    async serviceWorker() {
      if (!navigator.serviceWorker) return { error: "no navigator.serviceWorker" };
      try {
        const registration = await navigator.serviceWorker.register("/s/sw.js", { scope: "/" });
        await race(navigator.serviceWorker.ready, 20_000, "service worker ready");
        if (!navigator.serviceWorker.controller) {
          await race(
            new Promise((resolve) =>
              navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }),
            ),
            8000,
            "controller",
          ).catch(() => null);
        }
        const response = await fetch("/s/sw-proxied");
        const echo = await response.json().catch(() => null);
        return {
          scope: registration.scope,
          controlled: !!navigator.serviceWorker.controller,
          status: response.status,
          via: echo?.via,
          bodyLength: echo?.bodyLength,
          bodyText: echo?.bodyText,
          path: echo?.path,
        };
      } catch (error) {
        return failed(error);
      }
    },
    async beaconAndForm() {
      /** @type {Record<string, any>} */
      const result = {};
      result.beaconString = navigator.sendBeacon("/s/beacon?kind=string", "a beacon body");
      result.beaconBlob = navigator.sendBeacon(
        "/s/beacon?kind=blob",
        new Blob(["a blob beacon"], { type: "text/plain" }),
      );
      for (const enctype of ["multipart/form-data", "application/x-www-form-urlencoded"]) {
        result[enctype] = await new Promise(async (resolve) => {
          const name = `form${Math.random().toString(36).slice(2)}`;
          const frame = document.createElement("iframe");
          frame.name = name;
          document.body.append(frame);
          await sleep(100);
          const form = document.createElement("form");
          form.method = "post";
          form.action = "/s/form";
          form.target = name;
          form.enctype = enctype;
          const field = document.createElement("input");
          field.name = "note";
          field.value = "a form post";
          form.append(field);
          if (enctype === "multipart/form-data") {
            const file = document.createElement("input");
            file.type = "file";
            file.name = "file";
            const transfer = new DataTransfer();
            transfer.items.add(new File([pattern(100_000)], "form.bin"));
            file.files = transfer.files;
            form.append(file);
          }
          document.body.append(form);
          frame.onload = () => {
            try {
              resolve(JSON.parse(frame.contentDocument?.getElementById("echo")?.textContent ?? "null"));
            } catch (error) {
              resolve({ ...failed(error), location: path(frame.contentWindow?.location.href ?? "") });
            }
          };
          form.requestSubmit();
          setTimeout(() => resolve({ error: "no load" }), 15_000);
        });
      }
      result.formFileSha = await hash(pattern(100_000));
      return result;
    },
    async downloadLink() {
      const link = document.createElement("a");
      link.href = "/s/download";
      document.body.append(link);
      link.click();
      await sleep(3000);
      return { location: path(location.href) };
    },
    websocket() {
      return new Promise((resolve) => {
        const started = performance.now();
        const url = `${location.origin.replace(/^http/, "ws")}/s/ws`;
        /** @type {WebSocket} */
        let socket;
        try {
          socket = new WebSocket(url);
        } catch (error) {
          resolve(failed(error));
          return;
        }
        socket.onopen = () => resolve({ opened: true });
        socket.onclose = (event) =>
          resolve({ opened: false, code: event.code, ms: Math.round(performance.now() - started) });
        setTimeout(() => resolve({ timeout: true }), 15_000);
      });
    },
    async setState() {
      localStorage.setItem("relay-state", "kept");
      await new Promise((resolve, reject) => {
        const open = indexedDB.open("relay", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("kv");
        open.onsuccess = () => {
          const transaction = open.result.transaction("kv", "readwrite");
          transaction.objectStore("kv").put("kept", "k");
          transaction.oncomplete = () => {
            open.result.close();
            resolve(undefined);
          };
          transaction.onerror = () => reject(transaction.error);
        };
        open.onerror = () => reject(open.error);
      });
      document.cookie = "relay_doc=kept; Max-Age=31536000; Path=/";
      await fetch("/s/cookie/set?name=keep");
      return page.uiCheck.getState();
    },
    async getState() {
      const stored = await new Promise((resolve) => {
        const open = indexedDB.open("relay", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("kv");
        open.onsuccess = () => {
          try {
            const get = open.result.transaction("kv").objectStore("kv").get("k");
            get.onsuccess = () => {
              resolve(get.result ?? null);
              open.result.close();
            };
            get.onerror = () => resolve("error");
          } catch (error) {
            resolve(String(error));
          }
        };
        open.onerror = () => resolve("error");
      });
      let coreCookie = null;
      try {
        coreCookie = (await (await fetch("/s/cookie/get")).json()).cookie;
      } catch (error) {
        coreCookie = failed(error);
      }
      return {
        origin: location.origin,
        localStorage: localStorage.getItem("relay-state"),
        indexedDB: stored,
        documentCookie: document.cookie,
        coreCookie,
        serviceWorkers: navigator.serviceWorker
          ? (await navigator.serviceWorker.getRegistrations()).map((registration) => registration.scope)
          : null,
        controlled: !!navigator.serviceWorker?.controller,
      };
    },
    rafStart() {
      frames.length = 0;
      taps.length = 0;
      let on = true;
      running.raf = () => (on = false);
      const loop = (/** @type {number} */ time) => {
        if (!on) return;
        frames.push(performance.timeOrigin + time);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      return true;
    },
    rafStop() {
      running.raf?.();
      return { frames: frames.slice(), taps: taps.slice() };
    },
    tapTarget() {
      const rect = (document.getElementById("tap") ?? document.body).getBoundingClientRect();
      return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
    },
    tickStart(url = "/s/json") {
      /** @type {any[]} */
      const list = [];
      ticks = {
        list,
        timer: setInterval(async () => {
          const startedAt = now();
          try {
            const response = await fetch(join(url, `tick=${list.length}`), { cache: "no-store" });
            await response.text();
            list.push({ startedAt: Math.round(startedAt), ms: Math.round(now() - startedAt), ok: response.ok });
          } catch (error) {
            list.push({ startedAt: Math.round(startedAt), ms: Math.round(now() - startedAt), error: String(error) });
          }
        }, 1000),
      };
      return true;
    },
    tickStop() {
      if (!ticks) return [];
      clearInterval(ticks.timer);
      const list = ticks.list;
      ticks = null;
      return list;
    },
    streamStart(/** @type {string} */ url) {
      /** @type {{ pieces: number[][], error: string | null, done: boolean }} */
      const stream = { pieces: [], error: null, done: false };
      running.background = stream;
      fetch(url, { cache: "no-store" })
        .then(async (response) => {
          const reader = /** @type {ReadableStream<Uint8Array>} */ (response.body).getReader();
          const decoder = new TextDecoder();
          let rest = "";
          for (;;) {
            const { done, value } = await reader.read();
            if (done) {
              stream.done = true;
              break;
            }
            const at = now();
            const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
            rest = lines.pop() ?? "";
            for (const line of lines.filter(Boolean)) {
              const [index = -1, sent = 0] = line.split(" ").map(Number);
              stream.pieces.push([index, Math.round(sent), Math.round(at)]);
            }
          }
        })
        .catch((error) => (stream.error = String(error)));
      return true;
    },
    streamStatus() {
      const stream = running.background;
      return stream
        ? { count: stream.pieces.length, error: stream.error, done: stream.done, pieces: stream.pieces }
        : null;
    },
    addFrame(/** @type {string} */ src) {
      return new Promise((resolve) => {
        const frame = document.createElement("iframe");
        frame.src = src;
        frame.onload = () => resolve("loaded");
        frame.onerror = () => resolve("error");
        document.body.append(frame);
        setTimeout(() => resolve("timeout"), 10_000);
      });
    },
    image(/** @type {string} */ src) {
      return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve("loaded");
        image.onerror = () => resolve("error");
        image.src = src;
        setTimeout(() => resolve("timeout"), 10_000);
      });
    },
  };
  return "installed";
}

/** In a frame of another origin inside the interface: requests to the interface's origin. @param {string} target */
const crossOriginTries = (target) => `(async () => {
  const tries = {};
  const one = async (name, init) => {
    try { const r = await fetch(${JSON.stringify(target)} + "?from=" + name, init); tries[name] = { status: r.status, type: r.type }; }
    catch (e) { tries[name] = { error: String(e) }; }
  };
  await one("frameWithCredentials", { credentials: "include" });
  await one("frameWithout", { credentials: "omit" });
  await one("frameNoCorsPost", { method: "POST", mode: "no-cors", credentials: "include", body: "csrf-style" });
  return tries;
})()`;

/** Watches the Engine's page for Home, from the document's start. */
const HOME_OBSERVER = `(() => {
  if (window.top !== window) return;
  const check = () => {
    if (window.__home) return true;
    const root = document.getElementById("root");
    if (document.querySelector('[aria-label="Home"]') && root && root.innerText.trim().length > 20) {
      window.__home = { ms: performance.now(), at: performance.timeOrigin + performance.now(), href: location.href };
      return true;
    }
    return false;
  };
  const timer = setInterval(() => { if (check()) clearInterval(timer); }, 50);
})();`;

// The app

/**
 * Starts the spike's activity afresh and attaches to both pages.
 * @param {string} mode @param {string[]} [extras] @param {{ hold?: boolean, uiReady?: boolean }} [options]
 */
async function launch(mode, extras = [], { hold = false, uiReady = true } = {}) {
  adb("shell", "am", "force-stop", PACKAGE);
  await sleep(500);
  const startedAt = Date.now();
  const amStart = adb(
    "shell",
    "am",
    "start",
    "-W",
    "-n",
    SPIKE,
    "--es",
    "mode",
    mode,
    ...extras,
    ...(hold ? ["--ez", "hold", "true"] : []),
  );
  const pid = await waitFor("the app's process", () => adb("shell", "pidof", PACKAGE), 30_000);
  forward(pid);
  const core = await attach((target) => target.url.startsWith("https://localhost/relay-spike/core.html"), "core page");
  await waitFor("the core page's hello", () => core.run("!!window.relay && relay.state.ready"), 30_000);
  const info = await core.run("relay.command('info')");
  const ui = await attachInterface();
  if (uiReady && !hold) {
    await waitFor(
      "the interface's page",
      () => ui.run(`document.readyState === "complete" && location.href !== "about:blank"`, 5000),
      60_000,
    ).catch(async (error) => {
      const list = await targets().catch(() => []);
      const info = await core.run("relay.command('info')").catch(() => null);
      throw new Error(
        `${error.message}; targets ${JSON.stringify(list.map((target) => [target.type, target.url.slice(0, 80), target.description]))}; app ${JSON.stringify(info)}`,
      );
    });
    await ui.run(`(${uiHelpers.toString()})()`);
  }
  return { mode, core, ui, info, pid, startedAt, amStart, extras };
}
/** @typedef {Awaited<ReturnType<typeof launch>>} App */

/** Brings back the activity that is running (singleTask), without new extras. */
const bringBack = () => adb("shell", "am", "start", "-n", SPIKE);

/** @param {App} app @param {string} name @param {...unknown} args */
const uiCall = (app, name, ...args) =>
  app.ui.run(`uiCheck.${name}(${args.map((arg) => JSON.stringify(arg)).join(", ")})`, 300_000);
/** @param {App} app @param {string} name @param {...unknown} args */
const coreCall = (app, name, ...args) =>
  app.core.run(`relay.${name}(${args.map((arg) => JSON.stringify(arg)).join(", ")})`, 300_000);

/** The app's processes: its own and the web view's renderers, with each one's PSS in MiB. */
function processes() {
  // The web view's renderers run as isolated services bound by the app: dumpsys names their process records.
  const bound = new Set(
    [...shell(`dumpsys activity services ${PACKAGE}`).matchAll(/app=ProcessRecord\{\S+ (\d+):/g)].map(
      (match) => match[1],
    ),
  );
  const rows = shell("ps -A -o PID,RSS,NAME")
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([pid, , name]) => /^\d+$/.test(pid ?? "") && (name?.startsWith(PACKAGE) || bound.has(pid ?? "")));
  return rows.map(([pid, rss, name]) => {
    let pss = null;
    try {
      const dump = shell(`dumpsys meminfo ${pid}`);
      const kib = Number(/TOTAL PSS:\s+(\d+)/.exec(dump)?.[1] ?? /\n\s*TOTAL\s+(\d+)/.exec(dump)?.[1]);
      pss = Math.round((kib / 1024) * 10) / 10;
    } catch {
      // gone
    }
    let threads = null;
    try {
      threads = shell(`ls /proc/${pid}/task | wc -l`);
    } catch {
      // not readable
    }
    return {
      pid: Number(pid),
      name,
      pssMiB: pss,
      rssMiB: Math.round(Number(rss) / 102.4) / 10,
      threads: Number(threads) || null,
    };
  });
}

/** A page's JavaScript heap in MiB. @param {Session} session */
const heapMiB = async (session) => {
  const { usedSize } = await session.send("Runtime.getHeapUsage", {}, 10_000).catch(() => ({ usedSize: NaN }));
  return Math.round((usedSize / MIB) * 10) / 10;
};

/** Sends the app to the background (its onPause writes cookies to disk), waits, then stops it, as a user who swipes it away. */
async function stopLikeAUser(seconds = 5) {
  shell("input keyevent KEYCODE_HOME");
  await sleep(seconds * 1000);
  adb("shell", "am", "force-stop", PACKAGE);
}

/** The page clock minus this machine's, from the DevTools round trip that took least time. @param {Session} session */
async function clockOffset(session) {
  let best = { rtt: Infinity, offset: 0 };
  for (let sample = 0; sample < 9; sample += 1) {
    const before = Date.now();
    const pageNow = await session.run("performance.timeOrigin + performance.now()");
    const after = Date.now();
    if (after - before < best.rtt) best = { rtt: after - before, offset: pageNow - (before + after) / 2 };
  }
  return best;
}

/** What reached the core page for a path since a request count. @param {App} app @param {number} since @param {string} part */
const coreRequests = (app, since, part) =>
  app.core.run(
    `relay.state.requests.slice(${since}).filter((r) => r.path.includes(${JSON.stringify(part)})).map((r) => ({ via: r.via, method: r.method, path: r.path, body: r.body, bodyLength: r.bodyLength, headers: r.headers }))`,
  );
/** @param {App} app */
const requestCount = (app) => app.core.run("relay.state.requests.length");

// A small server on this machine for the other-app cases: it logs what reaches it.
/** @type {Array<{ path: string, headers: Record<string, unknown>, at: number }>} */
const squatterLog = [];
const squatter = createServer((request, response) => {
  squatterLog.push({ path: request.url ?? "", headers: request.headers, at: Date.now() });
  if (request.url?.startsWith("/leak")) {
    response.writeHead(200, { "content-type": "image/png" });
    return response.end(
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64",
      ),
    );
  }
  response.writeHead(200, { "content-type": "text/html", "access-control-allow-origin": "*" });
  response.end("<!doctype html><title>squatter</title><p id=squat>Another app's page on the port</p>");
});
await new Promise((resolve) => squatter.listen(0, "0.0.0.0", () => resolve(undefined)));
const squatterPort = /** @type {import("node:net").AddressInfo} */ (squatter.address()).port;

// The measurement

/** @param {App} app */
async function firstPaint(app) {
  const info = await uiCall(app, "info");
  const fcp = info.paint.find((/** @type {[string, number]} */ [name]) => name === "first-contentful-paint")?.[1];
  const fcpAt = fcp === undefined ? null : info.timeOrigin + fcp;
  return {
    origin: info.origin,
    amStartTotal: Number(/TotalTime: (\d+)/.exec(app.amStart)?.[1] ?? NaN),
    coreReady: app.info.coreReadyAt - app.info.createdAt,
    uiLoadAfterCreate: app.info.uiLoadAt - app.info.createdAt,
    createToFcp: fcpAt === null ? null : Math.round(fcpAt - app.info.createdAt),
    uiLoadToFcp: fcpAt === null ? null : Math.round(fcpAt - app.info.uiLoadAt),
  };
}

/** @param {string} mode @param {string[]} [extras] */
async function firstPaints(mode, extras = []) {
  const runs = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const app = await launch(mode, extras);
    runs.push(await firstPaint(app));
    app.core.close();
    app.ui.close();
  }
  return {
    runs,
    createToFcp: stats(runs.map((run) => run.createToFcp)),
    uiLoadToFcp: stats(runs.map((run) => run.uiLoadToFcp)),
    coreReady: stats(runs.map((run) => run.coreReady)),
  };
}

/** Frame gaps and tap delay while the core page is busy. @param {App} app @param {"main" | "worker" | "none"} where @param {number} ms */
async function busyTrial(app, where, ms) {
  const { x, y } = await uiCall(app, "tapTarget");
  await uiCall(app, "rafStart");
  await sleep(500);
  const busy =
    where === "main"
      ? app.core.run(`relay.busySoon(${ms}, 300)`, 60_000)
      : where === "worker"
        ? app.core.run(`relay.workerBusySoon(${ms}, 300)`, 60_000)
        : Promise.resolve(null);
  await sleep(where === "none" ? 300 : 360);
  const tapSentAt = Date.now();
  const touch = app.ui
    .send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }, 30_000)
    .then(() => app.ui.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, 30_000))
    .catch((error) => String(error));
  const window_ = await busy;
  await touch;
  await sleep(Math.max(500, ms / 2));
  const { frames, taps } = await uiCall(app, "rafStop");
  /** @type {number[]} */
  const gaps = frames.slice(1).map((/** @type {number} */ at, /** @type {number} */ index) => at - frames[index]);
  const from = window_?.startedAt ?? 0;
  const to = window_?.endedAt ?? 0;
  const during = frames
    .slice(1)
    .map((/** @type {number} */ at, /** @type {number} */ index) => ({ at, gap: at - frames[index] }))
    .filter(({ at }) => !window_ || (at >= from && at <= to + 200));
  return {
    where,
    ms,
    busyWindow: window_ ? { startedAt: Math.round(from), lasted: Math.round(to - from) } : null,
    frames: frames.length,
    longestGap: Math.round(Math.max(0, ...gaps)),
    longestGapDuring: Math.round(Math.max(0, ...during.map(({ gap }) => gap))),
    medianGap: stats(gaps)?.median ?? null,
    tap: taps.map((/** @type {any} */ tap) => ({
      delay: Math.round(tap.delay),
      at: Math.round(tap.at),
      type: tap.type,
    })),
    tapSentAt,
  };
}

/** The core's timer and the interface's requests over a phase. @param {App} app @param {number[]} gaps @param {any[]} ticks */
function phaseSummary(gaps, ticks) {
  return {
    timer: {
      ticks: gaps.length,
      spacing: stats(gaps),
      over500: gaps.filter((gap) => gap > 500).length,
      longest: Math.max(0, ...gaps),
    },
    requests: {
      made: ticks.length,
      failed: ticks.filter((tick) => !tick.ok).length,
      ms: stats(ticks.map((tick) => tick.ms)),
    },
  };
}

/** Covered, hidden, in the background, screen off. @param {App} app @param {Record<string, any>} store */
async function lifecycle(app, store) {
  for (const [name, visibility] of [
    ["covered", "visible"],
    ["coreInvisible", "invisible"],
    ["coreGone", "gone"],
  ]) {
    await kase(store, name, async () => {
      await app.core.run(`relay.command('coreView', { v: ${JSON.stringify(visibility)} })`);
      await sleep(1000);
      const description = (await targets()).find((target) =>
        target.url.startsWith("https://localhost/relay-spike"),
      )?.description;
      await coreCall(app, "resetTimer");
      await uiCall(app, "tickStart");
      await sleep(15_000);
      const ticks = await uiCall(app, "tickStop");
      const gaps = await coreCall(app, "timerGaps");
      const visibilityState = await app.core.run("document.visibilityState");
      return { devtools: description, visibilityState, ...phaseSummary(gaps, ticks) };
    });
  }
  await app.core.run(`relay.command('coreView', { v: "visible" })`);

  /** @param {string} name @param {number} seconds @param {"home" | "settings" | "screen"} how */
  const away = (name, seconds, how) =>
    kase(
      store,
      name,
      async () => {
        await coreCall(app, "resetTimer");
        await uiCall(app, "tickStart");
        await uiCall(app, "streamStart", `/s/stream?n=${(seconds + 60) * 10}&gap=100`);
        await sleep(2000);
        const leftAt = Date.now();
        if (how === "screen") {
          shell("input keyevent KEYCODE_SLEEP");
        } else {
          if (how === "settings") adb("shell", "am", "start", "-W", "-a", "android.settings.SETTINGS");
          shell("input keyevent KEYCODE_HOME");
        }
        let frozenAfter = null;
        const end = leftAt + seconds * 1000;
        while (Date.now() < end) {
          if (frozenAfter === null && !(await devtoolsAnswers()))
            frozenAfter = Math.round((Date.now() - leftAt) / 1000);
          await sleep(1000);
        }
        const stillFrozen = !(await devtoolsAnswers());
        const backAt = Date.now();
        if (how === "screen") {
          shell("input keyevent KEYCODE_WAKEUP");
          shell("wm dismiss-keyguard");
        }
        bringBack();
        await waitFor("DevTools after the return", () => devtoolsAnswers(), 60_000, 200);
        const answeredAfter = Date.now() - backAt;
        const first = await uiCall(app, "fetchOnce", "/s/json?first-after-return");
        const firstDoneAfter = Date.now() - backAt;
        await sleep(3000);
        const stream = await uiCall(app, "streamStatus");
        const ticks = await uiCall(app, "tickStop");
        const gaps = await coreCall(app, "timerGaps");
        /** @type {number[][]} */
        const pieces = stream?.pieces ?? [];
        const longestPieceGap = Math.max(
          0,
          ...pieces.slice(1).map((piece, index) => piece[2] - (pieces[index]?.[2] ?? 0)),
        );
        return {
          seconds,
          how,
          frozenAfterSeconds: frozenAfter,
          stillFrozenAtReturn: stillFrozen,
          devtoolsAnsweredMsAfterReturn: answeredAfter,
          firstRequest: { ...first, doneMsAfterReturn: firstDoneAfter },
          stream: {
            pieces: pieces.length,
            error: stream?.error ?? null,
            done: stream?.done ?? false,
            longestGapMs: longestPieceGap,
            lastIndex: pieces.at(-1)?.[0] ?? null,
            longestDelayMs: Math.max(0, ...pieces.map((piece) => piece[2] - piece[1])),
          },
          ...phaseSummary(gaps, ticks),
        };
      },
      (seconds + 150) * 1000,
    );
  await away("background35", 35, "home");
  await away("background35AfterSettings", 35, "settings");
  await away("background300", 300, "home");
  await away("screenOff30", 30, "screen");
}

/** Every case for one relay. @param {"A" | "B"} mode */
async function measureRelay(mode) {
  /** @type {Record<string, any>} */
  const store = (results[mode] = {});
  log(`=== relay ${mode} ===`);
  await kase(store, "firstPaint", () => firstPaints(mode), 240_000);
  let app = await launch(mode);
  store.launchInfo = app.info;
  const fresh = async () => {
    app.core.close();
    app.ui.close();
    app = await launch(mode);
  };
  await kase(store, "interface", () => uiCall(app, "info"));
  await kase(store, "memoryIdle", async () => {
    await sleep(5000);
    return processes();
  });
  if (fontBase64) await app.core.run(`relay.setFont(${JSON.stringify(fontBase64)}, "font/ttf")`);

  // What it carries
  await kase(store, "methods", () => uiCall(app, "methods"));
  await kase(store, "headers", async () => {
    const echo = await uiCall(app, "headers");
    return { headers: echo.headers, keptByRequest: echo.keptByRequest, bodyLength: echo.bodyLength, via: echo.via };
  });
  await kase(store, "upload20", () => uiCall(app, "upload", 20 * MIB));
  await kase(store, "multipart20", () => uiCall(app, "multipart", 20 * MIB));
  await kase(store, "xhrUpload20", () => uiCall(app, "xhrUpload", 20 * MIB));
  await kase(store, "download20", async () => {
    const result = await uiCall(app, "download", `/s/bytes?size=${20 * MIB}`);
    return { ...result, same: result.sha256 === sha256(pattern(20 * MIB)) };
  });
  const streamCase = async () => {
    const result = await uiCall(app, "stream", "/s/stream?n=20&gap=100");
    return { ...result, delay: stats(result.delays) };
  };
  if (mode === "A") {
    await app.core.run(`relay.command('stream', { v: "plain" })`);
    await kase(store, "streamFetchPlain", streamCase);
    await kase(store, "ssePlain", async () => {
      const result = await uiCall(app, "sse", "/s/sse?n=20&gap=100");
      return { ...result, delay: stats(result.delays) };
    });
    await app.core.run(`relay.command('stream', { v: "block" })`);
  }
  await kase(store, "streamFetch", streamCase);
  await kase(store, "sse", async () => {
    const result = await uiCall(app, "sse", "/s/sse?n=20&gap=100");
    return { ...result, delay: stats(result.delays) };
  });
  await kase(store, "abort", async () => {
    /** @param {string} part @param {number} at */
    const heard = async (part, at) => {
      const cancel = await waitFor(
        `the core to hear ${part}`,
        () =>
          app.core.run(
            `relay.state.cancels.find((c) => c.path && c.path.includes(${JSON.stringify(part)}) && c.at >= ${at})`,
          ),
        20_000,
        100,
      ).catch(() => null);
      return cancel ? { heardAfterMs: Math.round(cancel.at - at), why: cancel.why } : { heard: false };
    };
    const midStream = await uiCall(app, "abortAfter", "/s/stream?n=200&gap=100&abort=mid", 3);
    const paused = await uiCall(app, "abortAfter", "/s/pause?ms=12000&abort=paused", 1);
    const beforeHead = await uiCall(app, "abortBeforeHead", "/s/hang?abort=head", 500);
    const sseClose = await uiCall(app, "closeSseAfter", "/s/sse?n=200&gap=100&abort=sse", 3);
    return {
      fetchMidStream: await heard("abort=mid", midStream.abortAt),
      fetchDuringPause: await heard("abort=paused", paused.abortAt),
      fetchBeforeHead: { ...(await heard("abort=head", beforeHead.abortAt)), outcome: beforeHead.outcome },
      eventSourceClose: sseClose.closeAt ? await heard("abort=sse", sseClose.closeAt) : sseClose,
    };
  });
  await kase(store, "media", async () => {
    const before = await app.core.run("relay.state.ranges.length");
    const result = await uiCall(app, "media");
    const ranges = await app.core.run(`relay.state.ranges.slice(${before})`);
    return {
      ...result,
      rangesTheCoreGot: ranges.map((/** @type {any} */ range) => `${range.range ?? "none"} -> ${range.status}`),
    };
  });
  await kase(store, "cookies", () => uiCall(app, "cookies"));
  await kase(store, "statuses", async () => {
    const before = await requestCount(app);
    const eventsBefore = await app.core.run("relay.state.events.length");
    const result = await uiCall(app, "statuses");
    const etag = await coreRequests(app, before, "/s/etag");
    result.etagAtCore = etag.map(
      (/** @type {any} */ request) =>
        request.headers.find((/** @type {string[]} */ [name]) => name.toLowerCase() === "if-none-match")?.[1] ??
        "no If-None-Match",
    );
    result.appEvents = await app.core.run(
      `relay.state.events.slice(${eventsBefore}).filter((e) => e.t === "statusRefused")`,
    );
    return result;
  });
  await kase(store, "assets", async () => {
    const before = await requestCount(app);
    const result = await uiCall(app, "assets");
    result.atCore = (await coreRequests(app, before, "/s/")).map((/** @type {any} */ request) => ({
      path: request.path,
      via: request.via,
      dest:
        request.headers.find((/** @type {string[]} */ [name]) => name.toLowerCase() === "sec-fetch-dest")?.[1] ?? null,
      bodyLength: request.bodyLength,
    }));
    return result;
  });
  await kase(store, "beaconAndForm", async () => {
    const before = await app.core.run("relay.state.beacons.length");
    const result = await uiCall(app, "beaconAndForm");
    await sleep(2000);
    result.beaconsAtCore = await app.core.run(`relay.state.beacons.slice(${before})`);
    return result;
  });
  await kase(store, "downloadLink", async () => {
    const before = await app.core.run("relay.state.events.length");
    const result = await uiCall(app, "downloadLink");
    result.appEvents = await app.core.run(`relay.state.events.slice(${before})`);
    return result;
  });
  await kase(store, "websocket", () => uiCall(app, "websocket"));
  await kase(store, "hundredAtOnce", async () => {
    const result = await uiCall(app, "times", "/s/json", 100, true);
    return { ...result, times: undefined, perRequest: stats(result.times) };
  });
  if (mode === "A") {
    await kase(store, "missedByInterception", async () => {
      const before = await requestCount(app);
      const result = await uiCall(app, "fetchOnce", "/__miss/x");
      return { ...result, reachedCore: (await requestCount(app)) - before };
    });
  }

  // Cost
  await kase(store, "sequential500", async () => {
    await uiCall(app, "times", "/s/json", 20);
    const result = await uiCall(app, "times", "/s/json", 500);
    return { perRequest: stats(result.times), totalMs: Math.round(result.totalMs) };
  });
  await kase(store, "concurrent50", async () => {
    const result = await uiCall(app, "times", "/s/json", 50, true);
    return { perRequest: stats(result.times), totalMs: Math.round(result.totalMs), failures: result.failures };
  });
  await kase(store, "inCore500", async () => stats(await coreCall(app, "inCore", 500)));
  await kase(store, "worker500", async () => {
    const result = await uiCall(app, "times", "/s/worker-json", 500);
    return { perRequest: stats(result.times), totalMs: Math.round(result.totalMs) };
  });
  await kase(store, "upDown20x3", async () => {
    const up = [];
    const down = [];
    for (let round = 0; round < 3; round += 1) {
      up.push((await uiCall(app, "upload", 20 * MIB)).ms);
      down.push((await uiCall(app, "download", `/s/bytes?size=${20 * MIB}`)).ms);
    }
    return { up: stats(up), down: stats(down) };
  });
  await kase(store, "streamAgain", streamCase);
  await kase(store, "slowReader", async () => {
    const before = processes();
    await uiCall(app, "slowStart", `/s/big?size=${300 * MIB}`);
    const reading = uiCall(app, "slowRead", 12, 50);
    const samples = [];
    for (let second = 3; second <= 12; second += 3) {
      await sleep(3000);
      samples.push({
        second,
        coreWroteMiB: Math.round(((await app.core.run("relay.state.big.written")) / MIB) * 10) / 10,
        interfaceHeapMiB: await heapMiB(app.ui),
        coreHeapMiB: await heapMiB(app.core),
        processes: processes().map((process) => ({ name: process.name.slice(0, 60), pssMiB: process.pssMiB })),
      });
    }
    const read = await reading;
    const written = await app.core.run("relay.state.big.written");
    await sleep(2000);
    return {
      before: before.map((process) => ({ name: process.name.slice(0, 60), pssMiB: process.pssMiB })),
      samples,
      interfaceReadMiB: Math.round((read.read / MIB) * 10) / 10,
      coreWroteMiB: Math.round((written / MIB) * 10) / 10,
      aheadMiB: Math.round(((written - read.read) / MIB) * 10) / 10,
      pieces: read.pieces,
      largestPiece: read.largest,
      coreClosed: await app.core.run("relay.state.big.closed"),
    };
  });

  // One thread or two
  await kase(
    store,
    "threads",
    async () => {
      const renderers = processes();
      const trials = [];
      for (const [where, ms] of /** @type {Array<["none" | "main" | "worker", number]>} */ ([
        ["none", 0],
        ["main", 200],
        ["main", 2000],
        ["worker", 200],
        ["worker", 2000],
      ])) {
        trials.push(await busyTrial(app, where, ms));
      }
      let rendererThreads = null;
      try {
        const renderer = renderers.find((process) => /sandboxed/.test(process.name));
        if (renderer)
          rendererThreads = shell(
            `cat /proc/${renderer.pid}/task/*/comm 2>/dev/null | sort | uniq -c | sort -rn | head -12`,
          );
      } catch {
        // not readable
      }
      const targetsNow = (await targets()).map((target) => ({
        url: target.url.slice(0, 60),
        description: target.description,
      }));
      return { processes: renderers, rendererThreads, targets: targetsNow, trials };
    },
    300_000,
  );

  // Who else can reach the core
  await kase(store, "hostileScript", async () => {
    const channels = await uiCall(app, "channels");
    const frame = await uiCall(app, "addFrame", "https://localhost/relay-spike/core.html");
    let frameChannels = null;
    try {
      frameChannels = await app.ui.inFrame(
        "https://localhost",
        `["marinaraRelaySpike", "marinaraHostHttp", "marinaraDeviceFiles", "Capacitor"].filter((n) => n in window)`,
      );
    } catch (error) {
      frameChannels = String(error instanceof Error ? error.message : error);
    }
    const shimHandOver = mode === "A" ? await app.ui.run("typeof window.marinaraRelayBody") : null;
    return { channels, coreFrame: frame, frameChannels, bodyChannelLeftOnWindow: shimHandOver };
  });
  await kase(store, "otherOriginFrame", async () => {
    const before = await requestCount(app);
    const eventsBefore = await app.core.run("relay.state.events.length");
    await uiCall(app, "addFrame", "https://other.localhost/frame");
    const origin = app.info.uiOrigin;
    const tries = await app.ui.inFrame("https://other.localhost", crossOriginTries(`${origin}/s/cookie/get`));
    const reached = await coreRequests(app, before, "from=frame");
    return {
      tries,
      reachedCore: reached.map((/** @type {any} */ request) => ({
        path: request.path,
        cookie: request.headers.find((/** @type {string[]} */ [name]) => name.toLowerCase() === "cookie")?.[1] ?? null,
        origin: request.headers.find((/** @type {string[]} */ [name]) => name.toLowerCase() === "origin")?.[1] ?? null,
        site:
          request.headers.find((/** @type {string[]} */ [name]) => name.toLowerCase() === "sec-fetch-site")?.[1] ??
          null,
        bodyLength: request.bodyLength,
      })),
      refusedByRelay: await app.core.run(
        `relay.state.events.slice(${eventsBefore}).filter((e) => e.t === "refused").map((e) => e.why)`,
      ),
    };
  });
  await kase(store, "otherLoopbackPort", () => otherLoopbackPort(app));
  if (mode === "B") {
    await loopbackOutsiders(app, store);
    await fresh();
    await kase(store, "guardedOtherLoopbackPort", async () => {
      app.core.close();
      app.ui.close();
      app = await launch("B", ["--ez", "guard", "true"]);
      const result = await otherLoopbackPort(app);
      result.guardRefused = await app.core.run(
        `relay.state.events.filter((e) => e.t === "guardRefused").map((e) => e.url)`,
      );
      return result;
    });
    await fresh();
  }

  // Service worker, after the cost cases (it then controls the page)
  await kase(store, "serviceWorker", async () => {
    const before = await requestCount(app);
    const result = await uiCall(app, "serviceWorker");
    await sleep(1000);
    result.atCore = (await coreRequests(app, before, "/s/")).map((/** @type {any} */ request) => ({
      path: request.path,
      via: request.via,
      bodyLength: request.bodyLength,
      body: request.body,
    }));
    const pageFetch = await uiCall(app, "fetchOnce", "/s/json?after-sw");
    const after = await coreRequests(app, before, "after-sw");
    result.pageFetchWhileControlled = { status: pageFetch.status, via: after[0]?.via ?? null };
    return result;
  });

  // The interface's state across a restart
  await kase(store, "stateSet", () => uiCall(app, "setState"));
  await kase(store, "stateAfterRestart", async () => {
    await stopLikeAUser();
    await fresh();
    return uiCall(app, "getState");
  });
  store.launchInfoAfterRestart = app.info;

  // Covered, hidden and in the background
  await fresh();
  await lifecycle(app, store);
  await kase(store, "memoryAfter", async () => processes());
  app.core.close();
  app.ui.close();
}

/** Another app's server on a loopback port: does the interface's cookie (B's secret) go to it? @param {App} app */
async function otherLoopbackPort(app) {
  // Another app's server on a loopback port: does the interface's cookie (B's secret) go to it?
  adb("reverse", `tcp:${LEAK_PORT}`, `tcp:${squatterPort}`);
  try {
    const before = squatterLog.length;
    const image = await uiCall(app, "image", `http://127.0.0.1:${LEAK_PORT}/leak.png`);
    const frame = await uiCall(app, "addFrame", `http://127.0.0.1:${LEAK_PORT}/frame`);
    let fromFrame = null;
    const coreBefore = await requestCount(app);
    try {
      fromFrame = await app.ui.inFrame(
        `http://127.0.0.1:${LEAK_PORT}`,
        crossOriginTries(`${app.info.uiOrigin}/s/cookie/get`),
      );
    } catch (error) {
      fromFrame = String(error instanceof Error ? error.message : error);
    }
    const reached = await coreRequests(app, coreBefore, "from=frame");
    await sleep(500);
    const seen = squatterLog.slice(before).map((entry) => ({ path: entry.path, cookie: entry.headers.cookie ?? null }));
    return {
      image,
      frame,
      squatterSaw: seen,
      secretLeaked: seen.some((entry) => String(entry.cookie ?? "").includes("mr_relay=")),
      fromSameSiteFrame: fromFrame,
      reachedCoreFromSameSiteFrame: reached.length,
    };
  } finally {
    adb("reverse", "--remove", `tcp:${LEAK_PORT}`);
  }
}

/** B's outsiders: other processes on the port, Chrome, a changed port and a squatter. @param {App} app @param {Record<string, any>} store */
async function loopbackOutsiders(app, store) {
  const port = app.info.port;
  await kase(store, "otherProcesses", async () => {
    const { cookies } = await app.ui.send("Network.getCookies", { urls: [app.info.uiOrigin] });
    const secret = cookies.find((/** @type {any} */ cookie) => cookie.name === "mr_relay");
    const eventsBefore = await app.core.run("relay.state.events.length");
    /** @param {string} host @param {string | null} cookie */
    const raw = (host, cookie) => {
      const lines = [
        `GET /s/json?from=adb HTTP/1.1`,
        `Host: ${host}`,
        ...(cookie ? [`Cookie: ${cookie}`] : []),
        "Connection: close",
        "",
        "",
      ];
      const request = lines.join("\\r\\n");
      try {
        const answer = execFileSync(ADB, ["shell", `printf '${request}' | nc -w 5 127.0.0.1 ${port}`], {
          encoding: "utf8",
          timeout: 20_000,
        });
        return answer.split("\n")[0]?.trim() ?? "";
      } catch (error) {
        return `failed: ${/** @type {any} */ (error).stdout?.split("\n")[0] ?? /** @type {any} */ (error).message}`;
      }
    };
    const right = `127.0.0.1:${port}`;
    const result = {
      secretCookie: secret
        ? { httpOnly: secret.httpOnly, sameSite: secret.sameSite, secure: secret.secure, session: secret.session }
        : null,
      noSecret: raw(right, null),
      wrongSecret: raw(right, "mr_relay=0000"),
      rightSecretWrongHost: raw("evil.example:80", `mr_relay=${secret?.value}`),
      rightSecretLocalhost: raw(`localhost:${port}`, `mr_relay=${secret?.value}`),
      rightSecretShortIp: raw(`127.1:${port}`, `mr_relay=${secret?.value}`),
      rightSecretRightHost: raw(right, `mr_relay=${secret?.value}`),
      ipv6: (() => {
        try {
          return execFileSync(
            ADB,
            ["shell", `printf 'GET / HTTP/1.1\\r\\nHost: [::1]:${port}\\r\\n\\r\\n' | nc -w 3 ::1 ${port}`],
            { encoding: "utf8", timeout: 15_000 },
          ).split("\n")[0];
        } catch (error) {
          return `failed: ${/** @type {any} */ (error).message.split("\n")[0]}`;
        }
      })(),
    };
    return {
      ...result,
      refusals: await app.core.run(
        `relay.state.events.slice(${eventsBefore}).filter((e) => e.t === "refused").map((e) => e.why)`,
      ),
    };
  });
  await kase(store, "chrome", async () => {
    const up = await fetch(`${DRIVER}/status`, { signal: AbortSignal.timeout(3000) })
      .then((response) => response.json())
      .catch(() => null);
    if (!up?.value?.ready) return { skipped: "no ChromeDriver on this image" };
    const before = await requestCount(app);
    const eventsBefore = await app.core.run("relay.state.events.length");
    /** @param {string} method @param {string} path @param {unknown} [body] */
    const wd = async (method, path, body) => {
      const response = await fetch(DRIVER + path, {
        method,
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json?.value?.message ?? response.statusText);
      return json.value;
    };
    const { sessionId } = await wd("POST", "/session", {
      capabilities: {
        alwaysMatch: { browserName: "chrome", "goog:chromeOptions": { androidPackage: "com.android.chrome" } },
      },
    });
    try {
      await wd("POST", `/session/${sessionId}/url`, { url: `${checkOrigin}/` });
      const script = `const done = arguments[arguments.length - 1];
        const target = arguments[0];
        Promise.all([
          fetch(target + "?from=chrome", { credentials: "include" }).then((r) => ({ status: r.status }), (e) => ({ error: String(e) })),
          fetch(target + "?from=chrome-nocors", { method: "POST", mode: "no-cors", credentials: "include", body: "x" }).then((r) => ({ type: r.type }), (e) => ({ error: String(e) })),
        ]).then(done);`;
      const fetched = await wd("POST", `/session/${sessionId}/execute/async`, {
        script,
        args: [`http://127.0.0.1:${port}/s/json`],
      });
      await wd("POST", `/session/${sessionId}/url`, { url: `http://127.0.0.1:${port}/` });
      await sleep(1500);
      const navigated = await wd("POST", `/session/${sessionId}/execute/sync`, {
        script:
          "return { href: location.href, text: document.body ? document.body.innerText.slice(0, 120) : null, title: document.title }",
        args: [],
      });
      return {
        fetched,
        navigated,
        reachedCore: (await requestCount(app)) - before,
        refusals: await app.core.run(
          `relay.state.events.slice(${eventsBefore}).filter((e) => e.t === "refused").map((e) => e.why)`,
        ),
      };
    } finally {
      await wd("DELETE", `/session/${sessionId}`).catch(() => null);
      bringBack();
      await waitFor("the app back", () => devtoolsAnswers(), 60_000);
    }
  });
  await kase(store, "serverGoneThenSquatted", async () => {
    // If the app's server ever stops while the interface lives, whoever takes the port is the interface's origin.
    await app.core.run(`relay.command('stopServer')`);
    await sleep(500);
    let reverse = "ok";
    try {
      adb("reverse", `tcp:${port}`, `tcp:${squatterPort}`);
    } catch (error) {
      reverse = String(error instanceof Error ? error.message : error);
    }
    const before = squatterLog.length;
    const answer = await uiCall(app, "fetchOnce", "/s/cookie/get?after-stop");
    await sleep(500);
    const seen = squatterLog.slice(before).map((entry) => ({ path: entry.path, cookie: entry.headers.cookie ?? null }));
    try {
      adb("reverse", "--remove", `tcp:${port}`);
    } catch {
      // gone
    }
    return {
      reverse,
      interfaceGot: answer,
      squatterSaw: seen,
      secretLeaked: seen.some((entry) => String(entry.cookie ?? "").includes("mr_relay=")),
    };
  });
}

/** B with another port: what a taken or changed port does to the interface's state. */
async function portCases() {
  /** @type {Record<string, any>} */
  const store = (results.Bport = {});
  log("=== B: ports ===");
  await kase(store, "fixedPortState", async () => {
    const app = await launch("B");
    await uiCall(app, "setState");
    const state = await uiCall(app, "getState");
    app.core.close();
    app.ui.close();
    await stopLikeAUser();
    return state;
  });
  await kase(store, "samePortAfterRestart", async () => {
    const app = await launch("B");
    const state = await uiCall(app, "getState");
    app.core.close();
    app.ui.close();
    return { port: app.info.port, ...state };
  });
  await kase(store, "changedPort", async () => {
    const app = await launch("B", ["--ei", "port", String(FIXED_PORT + 50)]);
    const state = await uiCall(app, "getState");
    app.core.close();
    app.ui.close();
    return { port: app.info.port, ...state };
  });
  await kase(store, "squatterFirst", async () => {
    adb("shell", "am", "force-stop", PACKAGE);
    adb("reverse", `tcp:${FIXED_PORT}`, `tcp:${squatterPort}`);
    try {
      const before = squatterLog.length;
      const app = await launch("B");
      const taken = app.info.taken;
      const state = await uiCall(app, "getState");
      app.core.close();
      app.ui.close();
      return { taken, port: app.info.port, state, squatterSaw: squatterLog.slice(before).length };
    } finally {
      adb("reverse", "--remove", `tcp:${FIXED_PORT}`);
    }
  });
  await kase(store, "fixedPortAgain", async () => {
    const app = await launch("B");
    const state = await uiCall(app, "getState");
    app.core.close();
    app.ui.close();
    return { port: app.info.port, ...state };
  });
}

/** D: the interface's web view loads pages straight from the runner, for comparison. */
async function direct() {
  /** @type {Record<string, any>} */
  const store = (results.D = {});
  log("=== D: direct ===");
  await kase(store, "firstPaint", () => firstPaints("D", ["--es", "url", `${checkOrigin}/`]), 240_000);
  let app = await launch("D", ["--es", "url", `${ENGINE}/api/health`]);
  await kase(store, "interface", () => uiCall(app, "info"));
  await kase(store, "engineSequential500", async () => {
    await uiCall(app, "times", "/api/health", 20);
    const result = await uiCall(app, "times", "/api/health", 500);
    return { perRequest: stats(result.times), totalMs: Math.round(result.totalMs) };
  });
  await kase(store, "engineConcurrent50", async () => {
    const result = await uiCall(app, "times", "/api/health", 50, true);
    return { perRequest: stats(result.times), totalMs: Math.round(result.totalMs), failures: result.failures };
  });
  app.core.close();
  app.ui.close();
  app = await launch("D", ["--es", "url", `${checkOrigin}/`]);
  await kase(store, "memoryIdle", async () => {
    await sleep(5000);
    return processes();
  });
  await kase(store, "checkSequential500", async () => {
    await uiCall(app, "times", "/api/health", 20);
    const result = await uiCall(app, "times", "/api/health", 500);
    return { perRequest: stats(result.times), totalMs: Math.round(result.totalMs) };
  });
  await kase(store, "streamFetch", async () => {
    const { offset, rtt } = await clockOffset(app.ui);
    const result = await uiCall(app, "stream", "/stream?n=20&gap=100", offset);
    return { ...result, delay: stats(result.delays), clockKnownTo: Math.ceil(rtt / 2) };
  });
  await kase(store, "slowReader", async () => {
    const before = processes();
    await uiCall(app, "slowStart", `/big?size=${300 * MIB}`);
    const reading = uiCall(app, "slowRead", 12, 50);
    const samples = [];
    for (let second = 3; second <= 12; second += 3) {
      await sleep(3000);
      samples.push({
        second,
        serverWroteMiB: Math.round((check.big.written / MIB) * 10) / 10,
        interfaceHeapMiB: await heapMiB(app.ui),
        processes: processes().map((process) => ({ name: process.name.slice(0, 60), pssMiB: process.pssMiB })),
      });
    }
    const read = await reading;
    return {
      before: before.map((process) => ({ name: process.name.slice(0, 60), pssMiB: process.pssMiB })),
      samples,
      interfaceReadMiB: Math.round((read.read / MIB) * 10) / 10,
      serverWroteMiB: Math.round((check.big.written / MIB) * 10) / 10,
      aheadMiB: Math.round(((check.big.written - read.read) / MIB) * 10) / 10,
      pieces: read.pieces,
      largestPiece: read.largest,
    };
  });
  await kase(store, "upDown20x3", async () => {
    const up = [];
    const down = [];
    for (let round = 0; round < 3; round += 1) {
      up.push((await uiCall(app, "upload", 20 * MIB, "/echo")).ms);
      down.push((await uiCall(app, "download", `/bytes?size=${20 * MIB}`)).ms);
    }
    return { up: stats(up), down: stats(down) };
  });
  app.core.close();
  app.ui.close();
}

/** After a restart of the phone: the interface's state under each relay. */
async function rebootCase() {
  /** @type {Record<string, any>} */
  const store = (results.reboot = {});
  log("=== phone restart ===");
  await kase(store, "before", async () => {
    const result = {};
    for (const mode of ["A", "B"]) {
      const app = await launch(mode);
      // @ts-ignore
      result[mode] = await uiCall(app, "setState");
      app.core.close();
      app.ui.close();
      shell("input keyevent KEYCODE_HOME");
      await sleep(10_000);
    }
    return result;
  });
  await kase(
    store,
    "after",
    async () => {
      adb("reboot");
      await sleep(10_000);
      execFileSync(ADB, ["wait-for-device"], { timeout: 240_000 });
      await waitFor("the boot", () => shell("getprop sys.boot_completed") === "1", 240_000, 2000);
      await sleep(10_000);
      shell("input keyevent KEYCODE_WAKEUP");
      shell("wm dismiss-keyguard");
      const result = {};
      for (const mode of ["A", "B"]) {
        const app = await launch(mode);
        // @ts-ignore
        result[mode] = await uiCall(app, "getState");
        app.core.close();
        app.ui.close();
      }
      return result;
    },
    600_000,
  );
}

/** The Engine's real client through one way. @param {string} relay */
async function client(relay) {
  /** @type {Record<string, any>} */
  const store = (results.client = { relay });
  log(`=== the Engine's client: ${relay} ===`);
  /** @type {Session} */
  let page;
  /** @type {Session | null} */
  let core = null;
  const network = {
    requests: 0,
    withBody: 0,
    failed: /** @type {any[]} */ ([]),
    errors: /** @type {any[]} */ ([]),
    statuses: /** @type {Record<string, number>} */ ({}),
    byOrigin: /** @type {Record<string, number>} */ ({}),
  };
  /** Requests sent and not yet finished, by DevTools id: what was still on its way at Home. */
  const pending = new Map();
  /** The first API requests on the device's clock: sent, answered (head) and finished, to set beside the core's. */
  const timeline = new Map();
  /** @param {any} params @param {"head" | "end"} key */
  const mark = (params, key) => {
    const entry = timeline.get(params.requestId);
    if (entry && !entry[key]) entry[key] = Math.round(entry.sent + (params.timestamp - entry.mono) * 1000);
  };
  const settle = (/** @type {any} */ params) => {
    pending.delete(params.requestId);
    mark(params, "end");
  };
  const watch = (/** @type {Session} */ session) => {
    session.on("Network.requestWillBeSent", (params) => {
      if (params.request.url.startsWith("data:") || params.request.url.startsWith("blob:")) return;
      network.requests += 1;
      if (params.request.hasPostData) network.withBody += 1;
      const url = new URL(params.request.url);
      network.byOrigin[url.origin] = (network.byOrigin[url.origin] ?? 0) + 1;
      pending.set(params.requestId, {
        method: params.request.method,
        path: (url.pathname + url.search).slice(0, 80),
        body: Boolean(params.request.hasPostData),
        type: params.type,
        at: Date.now(),
      });
      if (url.pathname.startsWith("/api/") && timeline.size < 60) {
        timeline.set(params.requestId, {
          method: params.request.method,
          path: (url.pathname + url.search).slice(0, 60),
          sent: Math.round(params.wallTime * 1000),
          mono: params.timestamp,
        });
      }
    });
    session.on("Network.loadingFinished", settle);
    session.on("Network.responseReceived", (params) => {
      mark(params, "head");
      const status = String(params.response.status);
      network.statuses[status] = (network.statuses[status] ?? 0) + 1;
      if (params.response.status >= 400 && network.failed.length < 40)
        network.failed.push({ url: params.response.url.slice(0, 120), status: params.response.status });
    });
    session.on("Network.loadingFailed", (params) => {
      settle(params);
      if (network.failed.length < 40)
        network.failed.push({
          id: params.requestId,
          error: params.errorText,
          canceled: params.canceled,
          type: params.type,
        });
    });
    session.on("Runtime.exceptionThrown", (params) => {
      if (network.errors.length < 30)
        network.errors.push(
          String(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text).slice(0, 300),
        );
    });
    session.on("Runtime.consoleAPICalled", (params) => {
      if (params.type === "error" && network.errors.length < 30) {
        network.errors.push(
          params.args
            .map((/** @type {any} */ arg) => String(arg.value ?? arg.description ?? ""))
            .join(" ")
            .slice(0, 300),
        );
      }
    });
  };
  const loadAt = Date.now();
  if (relay === "direct") {
    adb("shell", "am", "start", "-W", "-n", MAIN);
    const pid = await waitFor("the app's process", () => adb("shell", "pidof", PACKAGE), 30_000);
    forward(pid);
    page = await attach((target) => target.url.startsWith("https://localhost"), "the connect screen");
    await waitFor(
      "the connect screen",
      () => page.run("!!document.querySelector('form') && !document.querySelector('form').hidden"),
      60_000,
    );
    await page.send("Page.enable");
    await page.send("Network.enable");
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: HOME_OBSERVER });
    watch(page);
    await page.run(
      `document.getElementById('address').value = ${JSON.stringify(ENGINE)}; document.querySelector('form').requestSubmit(); true`,
    );
  } else {
    const app = await launch(relay, ["--es", "backend", "engine"], { hold: true });
    core = app.core;
    page = app.ui;
    store.info = app.info;
    await page.send("Page.enable");
    await page.send("Network.enable");
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: HOME_OBSERVER });
    watch(page);
    await core.run("relay.command('load')");
  }
  await kase(
    store,
    "home",
    async () => {
      const home = await waitFor("the Engine's Home", () => page.run("window.__home ?? null"), 240_000, 250);
      return { ...home, wallMsFromLoadCommand: Date.now() - loadAt };
    },
    260_000,
  );
  store.networkAtHome = JSON.parse(JSON.stringify(network));
  if (core) {
    store.coreAtHome = await core
      .run(
        "({ requests: relay.state.requests.length, withBody: relay.state.requests.filter((r) => r.body).length, bodyBytes: relay.state.requests.reduce((sum, r) => sum + r.bodyLength, 0), cancels: relay.state.cancels.length, events: relay.state.events.slice(0, 30) })",
      )
      .catch((/** @type {unknown} */ error) => String(error));
  }
  screenshot(`client-${relay}-home`);
  const homeAt = Date.now();
  store.pendingAtHome = {
    count: pending.size,
    withBody: [...pending.values()].filter((request) => request.body).length,
    oldest: [...pending.values()]
      .sort((a, b) => a.at - b.at)
      .slice(0, 12)
      .map((request) => ({ ...request, waitedMs: homeAt - request.at, at: undefined })),
  };
  await sleep(3000);
  if (core) {
    store.coreBodiesAfterHome = await core
      .run(
        "relay.state.requests.filter((r) => r.body).map((r) => ({ method: r.method, path: r.path.slice(0, 80), bodyLength: r.bodyLength, headMs: r.headAt ? Math.round(r.headAt - r.at) : null }))",
      )
      .catch((/** @type {unknown} */ error) => String(error));
    store.coreTimeline = await core
      .run(
        "relay.state.requests.filter((r) => r.path.startsWith('/api/')).slice(0, 60).map((r) => ({ method: r.method, path: r.path.slice(0, 60), relayAt: Math.round(r.relayAt), at: Math.round(r.at), headAt: Math.round(r.headAt), endAt: Math.round(r.endAt) }))",
      )
      .catch((/** @type {unknown} */ error) => String(error));
  }
  store.pageTimeline = [...timeline.values()].map(({ mono, ...entry }) => entry);
  await kase(store, "memoryAtHome", async () => processes(), 30_000);
  // The Engine's Home keeps the emulator's software renderer busy, and the emulator tends to stop about a minute
  // after Home draws. A light page on the same origin (the client's manifest) sends the persona's requests instead.
  await kase(
    store,
    "lightPage",
    async () => {
      const origin = await page.run("location.origin");
      await page.send("Page.navigate", { url: `${origin}/manifest.json` });
      await waitFor(
        "the light page",
        () => page.run("location.pathname === '/manifest.json' && document.readyState === 'complete'"),
        30_000,
        250,
      );
      return origin;
    },
    45_000,
  );
  await kase(store, "createPersona", () =>
    page.run(
      `(async () => {
      const headers = { "content-type": "application/json", "x-marinara-csrf": "1" };
      const started = performance.now();
      const created = await fetch("/api/characters/personas", { method: "POST", headers, body: JSON.stringify({ name: "Relay check " + Date.now(), description: "made through the relay measurement" }) });
      const persona = await created.json().catch(() => null);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const g = canvas.getContext("2d");
      for (let i = 0; i < 3000; i++) { g.fillStyle = "hsl(" + (i % 360) + " 70% 50%)"; g.fillRect(Math.random() * 256, Math.random() * 256, 9, 9); }
      const avatar = canvas.toDataURL("image/png");
      const uploaded = persona && persona.id ? await fetch("/api/characters/personas/" + persona.id + "/avatar", { method: "POST", headers, body: JSON.stringify({ avatar, filename: "relay.png" }) }) : null;
      const after = uploaded ? await uploaded.json().catch(() => null) : null;
      const avatarPath = after && (after.avatarPath || after.avatar || (after.data && after.data.avatar));
      let avatarFetch = null;
      if (typeof avatarPath === "string" && avatarPath.startsWith("/")) {
        const answer = await fetch(avatarPath);
        avatarFetch = { status: answer.status, type: answer.headers.get("content-type"), size: (await answer.arrayBuffer()).byteLength };
      }
      return { createStatus: created.status, id: persona && persona.id, createError: persona && persona.error, avatarStatus: uploaded && uploaded.status, avatarChars: avatar.length, afterKeys: after ? Object.keys(after).slice(0, 20) : null, avatarPath: avatarPath ? String(avatarPath).slice(0, 80) : null, avatarFetch, ms: Math.round(performance.now() - started) };
    })()`,
      60_000,
    ),
  );
  store.networkAfterPersona = JSON.parse(JSON.stringify(network));
  if (core) {
    store.coreAfterPersona = await core
      .run(
        "relay.state.requests.filter((r) => r.body).slice(-5).map((r) => ({ method: r.method, path: r.path.slice(0, 80), bodyLength: r.bodyLength, via: r.via }))",
      )
      .catch((/** @type {unknown} */ error) => String(error));
  }
  await kase(store, "memoryAfterPersona", async () => processes(), 60_000);
  await sleep(10_000);
  screenshot(`client-${relay}-later`);
  await kase(
    store,
    "stillUp",
    async () => ({ devtools: await devtoolsAnswers(), processes: processes().length }),
    30_000,
  );
}

// Main

const check = await startCheckServer();
const checkOrigin = `http://${HOST}:${check.port}`;
log(`check server ${checkOrigin}; squatter on this machine's port ${squatterPort}`);
log(`installing ${apk}`);
adb("install", "-r", apk);
adb("shell", "pm", "clear", PACKAGE);
results.device = {
  release: shell("getprop ro.build.version.release"),
  sdk: shell("getprop ro.build.version.sdk"),
  webView:
    (/versionName=(\S+)/.exec(shell("dumpsys package com.google.android.webview")) ??
      /versionName=(\S+)/.exec(shell("dumpsys package com.android.webview")))?.[1] ?? null,
  cpu: shell("getprop ro.product.cpu.abi"),
};
log(`device ${short(results.device)}`);
save();

/** A system font, served by the core page for the font case. */
let fontBase64 = "";
try {
  const fonts = shell("ls -S -r /system/fonts | grep -i '\\.ttf$' | head -1");
  if (fonts) {
    fontBase64 = execFileSync(ADB, ["exec-out", "cat", `/system/fonts/${fonts}`], {
      maxBuffer: 64 * MIB,
      timeout: 30_000,
    }).toString("base64");
    results.font = { name: fonts, bytes: Math.round((fontBase64.length * 3) / 4) };
  }
} catch (error) {
  results.font = { failed: String(error) };
}

try {
  if (values.part === "client") {
    await client(values.relay ?? "A");
  } else {
    await direct();
    await measureRelay("A");
    await measureRelay("B");
    await portCases();
    if (values.reboot) await rebootCase();
  }
} catch (error) {
  log(`stopped: ${error instanceof Error ? error.stack : error}`);
  results.stopped = String(error instanceof Error ? error.message : error);
}
results.finished = new Date().toISOString();
save();
squatter.close();
check.close();
log("done");
process.exit(0);
