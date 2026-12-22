// @ts-check
// MEASUREMENT ONLY (#11270, not for merge). The stand-in for the Engine core's page, at marinara-core://app in a web
// view of its own (ios/App/App/RelaySpike.swift). It speaks to the app over the link in RelaySpikeLink.swift: frames
// down a scheme reply that never ends, frames up in POSTs to the same scheme. It answers the interface's requests
// that a relay passes to it with made-up answers (backend=made, ./made.mjs) to measure the relay alone, or passes them
// to the Engine on the runner through the app (backend=engine), so the Engine's real client loads end to end. The
// driver (../run.mjs) reads `window.relay` and calls `window.bench` through the app's control endpoint.
import { MIB, PIECE, made, now, pattern, sleep } from "./made.mjs";

const params = new URLSearchParams(location.search);
const BACKEND = params.get("backend") ?? "made";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** @type {any} */
const page = window;

const state = {
  /** @type {any[]} */ requests: [],
  /** @type {any[]} */ cancels: [],
  /** @type {any[]} */ events: [],
  /** @type {any[]} */ ranges: [],
  /** @type {any[]} */ beacons: [],
  big: { written: 0, closed: false, startedAt: 0 },
  timer: { gaps: /** @type {number[]} */ ([]), last: 0, since: 0 },
  link: { down: "", up: "scheme", upFallback: /** @type {any} */ (null), pings: 0, downBytes: 0, upPosts: 0 },
  startedAt: now(),
  helloAt: 0,
  worker: "",
};
/** @type {Map<number, any>} */
const exchanges = new Map();
/** @type {Record<string, { type: string, bytes: Uint8Array }>} */
const assets = {};

// The 100 ms timer whose real spacing the driver reads while the page is covered, hidden or in the background.
setInterval(() => {
  const at = Date.now();
  if (state.timer.last) state.timer.gaps.push(at - state.timer.last);
  if (state.timer.gaps.length > 20_000) state.timer.gaps.splice(0, 10_000);
  state.timer.last = at;
}, 100);

// Base64, with the engine's own calls where it has them (Safari 18.2 and later) and plain script before that.
/** @type {any} */
const U8 = Uint8Array;
const nativeBase64 = typeof U8.fromBase64 === "function" && typeof U8.prototype.toBase64 === "function";
/** @param {Uint8Array} bytes @param {boolean} [native] */
function toBase64(bytes, native = nativeBase64) {
  if (native) return /** @type {any} */ (bytes).toBase64();
  let binary = "";
  for (let at = 0; at < bytes.byteLength; at += 0x8000) {
    binary += String.fromCharCode.apply(null, /** @type {any} */ (bytes.subarray(at, at + 0x8000)));
  }
  return btoa(binary);
}
/** @param {string} text @param {boolean} [native] @returns {Uint8Array} */
function fromBase64(text, native = nativeBase64) {
  if (native) return U8.fromBase64(text);
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

// The link: frames are u32 length, u8 kind, u32 id, payload.

/** @param {number} kind @param {number} id @param {Uint8Array} payload */
function frame(kind, id, payload) {
  const out = new Uint8Array(9 + payload.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, 5 + payload.byteLength, true);
  view.setUint8(4, kind);
  view.setUint32(5, id, true);
  out.set(payload, 9);
  return out;
}
/** @param {unknown} value */
const jsonBytes = (value) => encoder.encode(JSON.stringify(value));

/** @type {Uint8Array[]} */
const upQueue = [];
let upBusy = false;
const UP_BATCH = MIB;

/** @param {number} kind @param {number} id @param {Uint8Array | unknown} payload */
function sendUp(kind, id, payload) {
  upQueue.push(frame(kind, id, payload instanceof Uint8Array ? payload : jsonBytes(payload)));
  void pumpUp();
}

/** @param {Uint8Array[]} parts */
function concat(parts) {
  const size = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}

/** @param {Uint8Array} body */
async function upViaMessage(body) {
  await page.webkit.messageHandlers.spikeLink.postMessage(toBase64(body));
}

async function pumpUp() {
  if (upBusy) return;
  upBusy = true;
  try {
    while (upQueue.length) {
      /** @type {Uint8Array[]} */
      const batch = [];
      let size = 0;
      while (upQueue.length && (batch.length === 0 || size + upQueue[0].byteLength <= UP_BATCH)) {
        const next = /** @type {Uint8Array} */ (upQueue.shift());
        batch.push(next);
        size += next.byteLength;
      }
      const body = batch.length === 1 ? batch[0] : concat(batch);
      state.link.upPosts += 1;
      if (state.link.up === "scheme") {
        const response = await fetch("/link/up", {
          method: "POST",
          body: /** @type {BodyInit} */ (body),
          cache: "no-store",
        });
        const got = Number(response.headers.get("x-got"));
        if (got !== body.byteLength) {
          // The scheme handler did not get this POST's body: send it, and everything after it, as script messages.
          state.link.up = "message";
          state.link.upFallback = { got, sent: body.byteLength, kind: response.headers.get("x-body-kind") };
          await upViaMessage(body);
        }
      } else {
        await upViaMessage(body);
      }
    }
  } catch (error) {
    state.events.push({ t: "upFailed", error: String(error), at: now() });
  } finally {
    upBusy = false;
  }
}

/** @param {Uint8Array} buffered */
function drain(buffered) {
  let at = 0;
  const view = new DataView(buffered.buffer, buffered.byteOffset, buffered.byteLength);
  while (at + 4 <= buffered.byteLength) {
    const length = view.getUint32(at, true);
    if (at + 4 + length > buffered.byteLength) break;
    const kind = view.getUint8(at + 4);
    const id = view.getUint32(at + 5, true);
    handleFrame(kind, id, buffered.slice(at + 9, at + 4 + length));
    at += 4 + length;
  }
  return buffered.subarray(at);
}

async function openDown() {
  try {
    const response = await fetch("/link/down", { cache: "no-store" });
    const reader = /** @type {ReadableStream<Uint8Array>} */ (response.body).getReader();
    /** @type {Uint8Array} */
    let buffered = new Uint8Array(0);
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      state.link.downBytes += value.byteLength;
      buffered = drain(buffered.byteLength ? concat([buffered, value]) : value);
    }
    state.events.push({ t: "downEnded", at: now() });
  } catch (error) {
    state.events.push({ t: "downFailed", error: String(error), at: now() });
  }
}

/** The app's way down when the scheme's reply does not stream: whole frames in base64. @param {string} text */
page.__linkTake = (text) => {
  state.link.downBytes += text.length;
  drain(fromBase64(text));
};

/** @param {number} kind @param {number} id @param {Uint8Array} payload */
function handleFrame(kind, id, payload) {
  const object = () => JSON.parse(decoder.decode(payload));
  const exchange = exchanges.get(id);
  switch (kind) {
    case 1:
      start(id, object());
      break;
    case 2:
      if (exchange) {
        exchange.record.bodyLength += payload.byteLength;
        exchange.queue.push(payload);
        exchange.bodyWake?.();
        exchange.bodyWake = null;
      }
      break;
    case 3:
      if (exchange) {
        exchange.ended = true;
        exchange.bodyWake?.();
        exchange.bodyWake = null;
      }
      break;
    case 4:
      if (exchange) {
        exchange.credits += object().n;
        exchange.wake?.();
        exchange.wake = null;
      }
      break;
    case 5: {
      const message = object();
      state.cancels.push({ id, why: message.why, relayAt: message.at, at: now(), path: exchange?.record.path });
      if (exchange) {
        exchange.cancelled = true;
        exchange.controller.abort();
        exchange.wake?.();
        exchange.bodyWake?.();
        exchanges.delete(id);
      }
      break;
    }
    case 6: {
      const message = object();
      state.link.pings += 1;
      state.link.down = message.mode;
      state.helloAt = now();
      sendUp(11, 0, { via: message.mode, at: now(), backend: BACKEND, worker: state.worker });
      break;
    }
    default:
      state.events.push({ t: "unknownFrame", kind, at: now() });
  }
}

// The exchanges

/** @param {number} id @param {any} head */
function start(id, head) {
  const url = new URL(head.url);
  /** @type {Array<[string, string]>} */
  const headers = head.headers;
  const record = {
    id,
    via: head.via,
    method: head.method,
    path: url.pathname + url.search,
    headers,
    body: head.body,
    bodyKind: head.bodyKind ?? null,
    cookieFrom: head.cookieFrom ?? null,
    frameID: head.frameID ?? null,
    bodyLength: 0,
    relayAt: head.at,
    at: now(),
    headAt: 0,
    endAt: 0,
  };
  state.requests.push(record);
  if (state.requests.length > 6000) state.requests.splice(0, 3000);
  const exchange = {
    id,
    credits: head.window ?? 16,
    /** @type {(() => void) | null} */ wake: null,
    cancelled: false,
    controller: new AbortController(),
    record,
    /** @type {Uint8Array[]} */ queue: [],
    ended: false,
    /** @type {(() => void) | null} */ bodyWake: null,
  };
  exchanges.set(id, exchange);
  const body = head.body
    ? new ReadableStream(
        {
          async pull(controller) {
            while (!exchange.queue.length && !exchange.ended && !exchange.cancelled) {
              await new Promise((resolve) => (exchange.bodyWake = () => resolve(undefined)));
            }
            const piece = exchange.queue.shift();
            if (piece) {
              controller.enqueue(piece);
              sendUp(16, id, { n: 1 });
            } else if (exchange.ended) controller.close();
            else controller.error(new Error("cancelled"));
          },
        },
        { highWaterMark: 0 },
      )
    : null;
  const request = {
    id,
    method: head.method,
    url,
    headers,
    header: (/** @type {string} */ name) => headers.find(([key]) => key.toLowerCase() === name)?.[1] ?? null,
    body,
    signal: exchange.controller.signal,
    via: head.via,
  };
  const answer = BACKEND === "engine" ? engine(request) : made(request, { state, assets, viaWorker });
  answer.then(
    (reply) => respond(exchange, reply),
    (error) => {
      exchanges.delete(id);
      if (!exchange.cancelled) sendUp(15, id, { message: String(error?.message ?? error) });
    },
  );
}

/** @param {any} body @returns {ReadableStream<Uint8Array>} */
function toStream(body) {
  if (body instanceof ReadableStream) return body;
  const bytes = typeof body === "string" ? encoder.encode(body) : body;
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

/** @param {any} exchange @param {any} reply */
async function respond(exchange, reply) {
  if (exchange.cancelled) return;
  const hasBody = reply.body !== null && reply.body !== undefined;
  sendUp(12, exchange.id, {
    status: reply.status,
    statusText: reply.statusText ?? "",
    headers: reply.headers ?? [],
    body: hasBody,
  });
  exchange.record.headAt = now();
  if (!hasBody) {
    exchanges.delete(exchange.id);
    return;
  }
  const reader = toStream(reply.body).getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      for (let at = 0; at < value.byteLength; at += PIECE) {
        while (exchange.credits <= 0 && !exchange.cancelled) {
          await new Promise((resolve) => (exchange.wake = () => resolve(undefined)));
        }
        if (exchange.cancelled) throw new Error("cancelled");
        exchange.credits -= 1;
        sendUp(13, exchange.id, value.subarray(at, at + PIECE));
      }
    }
    exchange.record.endAt = now();
    sendUp(14, exchange.id, {});
  } catch (error) {
    if (!exchange.cancelled) sendUp(15, exchange.id, { message: String(error) });
    reader.cancel().catch(() => {});
  } finally {
    exchanges.delete(exchange.id);
  }
}

// Passing a request on to the Engine on the runner, through the app (backend=engine).
/** Headers the core's own entry (packages/server/src/core-entry.ts) drops, and the hop's own. */
const DROPPED = new Set([
  "host",
  "origin",
  "referer",
  "sec-fetch-site",
  "sec-fetch-mode",
  "sec-fetch-dest",
  "connection",
  "content-length",
  "transfer-encoding",
  "accept-encoding",
]);
/** @param {string} text */
const utf8Base64 = (text) => toBase64(encoder.encode(text));
/** @param {any} request */
async function engine(request) {
  const body =
    request.body && request.method !== "GET" && request.method !== "HEAD"
      ? new Uint8Array(await new Response(request.body).arrayBuffer())
      : null;
  const headers = request.headers.filter((/** @type {[string, string]} */ [name]) => !DROPPED.has(name.toLowerCase()));
  const response = await fetch(`/pass${request.url.pathname}${request.url.search}`, {
    method: request.method,
    headers: { "x-pass": utf8Base64(JSON.stringify(headers)) },
    body: body && body.byteLength ? body : undefined,
    signal: request.signal,
    cache: "no-store",
  });
  const status = Number(response.headers.get("x-pass-status") ?? 502);
  const passed = JSON.parse(decoder.decode(fromBase64(response.headers.get("x-pass-headers") ?? "W10=")));
  const empty = request.method === "HEAD" || status === 204 || status === 304;
  return { status, headers: passed, body: empty ? null : response.body };
}

// A dedicated worker that answers too, to measure what a request costs that crosses into one, and to keep busy. It
// loads from this page's scheme; when WebKit refuses that, from a blob of the same file.
/** @type {Worker | null} */
let worker = null;
/** @type {Map<number, (value: any) => void>} */
const workerWaiting = new Map();
let workerSeq = 1;
/** @param {string} url @param {string} how */
function startWorker(url, how) {
  return new Promise((resolve) => {
    try {
      const made = new Worker(url, { type: "module" });
      const seq = workerSeq++;
      const timer = setTimeout(() => resolve(null), 5000);
      made.addEventListener("message", ({ data }) => {
        if (data.seq === seq) {
          clearTimeout(timer);
          state.worker = how;
          resolve(made);
        }
        workerWaiting.get(data.seq)?.(data);
        workerWaiting.delete(data.seq);
      });
      made.addEventListener("error", (event) => {
        state.events.push({ t: "workerError", how, message: event.message, at: now() });
        clearTimeout(timer);
        resolve(null);
      });
      made.postMessage({ seq, kind: "hello" });
    } catch (error) {
      state.events.push({ t: "workerFailed", how, error: String(error), at: now() });
      resolve(null);
    }
  });
}
const workerReady = (async () => {
  worker = await startWorker("./core-worker.mjs", "module from the scheme");
  if (!worker) {
    const source = await fetch("./core-worker.mjs").then((response) => response.text());
    const blob = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    worker = await startWorker(blob, "module from a blob");
  }
  if (!worker) state.worker = "none";
})();
/** @param {any} request */
async function viaWorker(request) {
  await workerReady;
  if (!worker) throw new Error("no worker");
  const seq = workerSeq++;
  const head = encoder.encode(JSON.stringify({ method: request.method, path: request.url.pathname }));
  return new Promise((resolve) => {
    workerWaiting.set(seq, (/** @type {any} */ data) =>
      resolve({ status: 200, headers: [["content-type", "application/json"]], body: new Uint8Array(data.body) }),
    );
    /** @type {Worker} */ (worker).postMessage({ seq, kind: "answer", body: head.buffer }, [head.buffer]);
  });
}

/** Keeps this page's main thread busy. @param {number} ms */
function busy(ms) {
  const end = performance.now() + ms;
  let spins = 0;
  while (performance.now() < end) spins += 1;
  return spins;
}

page.relay = {
  state,
  /** The same small answer made in this page, n times: the cost with no relay at all. @param {number} n */
  async inCore(n) {
    const times = [];
    for (let index = 0; index < n; index += 1) {
      const started = performance.now();
      const reply = await made(
        {
          url: new URL("marinara-core://app/s/json"),
          method: "GET",
          headers: [],
          header: () => null,
          body: null,
          signal: new AbortController().signal,
          via: "core",
        },
        { state, assets },
      );
      await new Response(toStream(reply.body)).text();
      times.push(performance.now() - started);
    }
    return times;
  },
  /** Busy for ms after delay, `times` times with `gap` between; resolves with when each ran. */
  async busyTrain(/** @type {number} */ ms, /** @type {number} */ delay, times = 1, gap = 500) {
    await sleep(delay);
    const windows = [];
    for (let index = 0; index < times; index += 1) {
      if (index > 0) await sleep(gap);
      const startedAt = now();
      busy(ms);
      windows.push([startedAt, now()]);
    }
    return windows;
  },
  /** The same, in the dedicated worker. */
  async workerBusyTrain(/** @type {number} */ ms, /** @type {number} */ delay, times = 1, gap = 500) {
    await workerReady;
    if (!worker) return { error: "no worker" };
    const seq = workerSeq++;
    return new Promise((resolve) => {
      workerWaiting.set(seq, (/** @type {any} */ data) => resolve(data.windows));
      /** @type {Worker} */ (worker).postMessage({ seq, kind: "busy", ms, delay, times, gap });
    });
  },
  /** A file the driver hands over (a font, a video). @param {string} name @param {string} base64 @param {string} type */
  setAsset(name, base64, type) {
    assets[name] = { type, bytes: fromBase64(base64, false) };
    return assets[name].bytes.byteLength;
  },
  timerGaps() {
    return state.timer.gaps.slice();
  },
  resetTimer() {
    state.timer.gaps = [];
    state.timer.last = 0;
    state.timer.since = Date.now();
    return true;
  },
  info() {
    return {
      origin: location.origin,
      secure: isSecureContext,
      subtle: !!globalThis.crypto?.subtle,
      nativeBase64,
      worker: state.worker,
      link: state.link,
      visibility: document.visibilityState,
      userAgent: navigator.userAgent,
      startedAt: state.startedAt,
      helloAt: state.helloAt,
      timeOrigin: performance.timeOrigin,
    };
  },
};

// The byte channel's bench: the ways bytes move between this page and the app.
const PART = pattern(MIB);
page.bench = {
  received: 0,
  /** The app calls this with base64 (callAsyncJavaScript or evaluateJavaScript). @param {string} text */
  take(text) {
    const bytes = fromBase64(text);
    page.bench.received += bytes.byteLength;
    return bytes.byteLength;
  },
  /** One reply of `size` bytes from this page's own scheme, or `parts` replies of `size` each. */
  async schemeDown(/** @type {number} */ size, /** @type {number} */ piece, parts = 1) {
    const started = performance.now();
    let bytes = 0;
    let reads = 0;
    let firstByteMs = 0;
    for (let part = 0; part < parts; part += 1) {
      const response = await fetch(`/bench/down?size=${size}&piece=${piece}&part=${part}`, { cache: "no-store" });
      const reader = /** @type {ReadableStream<Uint8Array>} */ (response.body).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!firstByteMs) firstByteMs = performance.now() - started;
        bytes += value.byteLength;
        reads += 1;
      }
    }
    return { ms: performance.now() - started, bytes, reads, firstByteMs };
  },
  /** POSTs of `piece` bytes to this page's own scheme until `size` bytes went up. */
  async schemeUp(/** @type {number} */ size, /** @type {number} */ piece) {
    const body = piece <= MIB ? PART.subarray(0, piece) : pattern(piece);
    const started = performance.now();
    let sent = 0;
    let got = 0;
    /** @type {string | null} */
    let kind = null;
    while (sent < size) {
      const response = await fetch("/bench/up", { method: "POST", body, cache: "no-store" });
      got += Number(response.headers.get("x-got"));
      kind = response.headers.get("x-body-kind");
      sent += piece;
    }
    return { ms: performance.now() - started, sent, got, kind };
  },
  /** Script messages with a reply, carrying base64, until `size` bytes went up. */
  async messageUp(/** @type {number} */ size, /** @type {number} */ piece, native = nativeBase64) {
    const body = piece <= MIB ? PART.subarray(0, piece) : pattern(piece);
    const started = performance.now();
    let sent = 0;
    let got = 0;
    while (sent < size) {
      got += await page.webkit.messageHandlers.spikeBench.postMessage({ op: "up", data: toBase64(body, native) });
      sent += piece;
    }
    return { ms: performance.now() - started, sent, got };
  },
  /** Script messages whose replies carry base64 down, until `size` bytes came. */
  async messageDown(/** @type {number} */ size, /** @type {number} */ piece, native = nativeBase64) {
    const started = performance.now();
    let got = 0;
    while (got < size) {
      const text = await page.webkit.messageHandlers.spikeBench.postMessage({ op: "down", size: piece });
      got += fromBase64(text, native).byteLength;
    }
    return { ms: performance.now() - started, got };
  },
  /** Round trips of a tiny message, each way the page can ask the app. */
  async pings(/** @type {number} */ n) {
    /** @param {() => Promise<unknown>} one */
    const time = async (one) => {
      const times = [];
      for (let index = 0; index < n; index += 1) {
        const started = performance.now();
        await one();
        times.push(performance.now() - started);
      }
      times.sort((a, b) => a - b);
      return { median: times[Math.floor(times.length / 2)], p95: times[Math.floor(times.length * 0.95)] };
    };
    return {
      message: await time(() => page.webkit.messageHandlers.spikeBench.postMessage({ op: "ping" })),
      scheme: await time(() => fetch("/bench/ping", { cache: "no-store" }).then((response) => response.text())),
    };
  },
  /** What a script message makes of binary values. */
  async probe() {
    /** @type {Record<string, any>} */
    const result = {};
    for (const [name, value] of /** @type {Array<[string, unknown]>} */ ([
      ["Uint8Array", new Uint8Array([1, 2, 3, 4])],
      ["ArrayBuffer", new Uint8Array([1, 2, 3, 4]).buffer],
      ["DataView", new DataView(new Uint8Array([1, 2]).buffer)],
    ])) {
      try {
        result[name] = await page.webkit.messageHandlers.spikeBench.postMessage({ op: "probe", value });
      } catch (error) {
        result[name] = { error: String(error) };
      }
    }
    try {
      result.Blob = await page.webkit.messageHandlers.spikeBench.postMessage({ op: "probe", value: new Blob(["x"]) });
    } catch (error) {
      result.Blob = { error: String(error) };
    }
    return result;
  },
  /** Plain-script and native base64 of 1 MiB, each way, in ms. */
  base64Cost() {
    /** @param {() => void} run */
    const time = (run) => {
      const started = performance.now();
      for (let index = 0; index < 5; index += 1) run();
      return (performance.now() - started) / 5;
    };
    const text = toBase64(PART, false);
    return {
      nativeBase64,
      encodeJsMs: time(() => toBase64(PART, false)),
      decodeJsMs: time(() => fromBase64(text, false)),
      encodeNativeMs: nativeBase64 ? time(() => toBase64(PART, true)) : null,
      decodeNativeMs: nativeBase64 ? time(() => fromBase64(text, true)) : null,
    };
  },
};

void openDown();
