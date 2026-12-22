// MEASUREMENT ONLY (relay spike, #11270; not for merge). The stand-in for the Engine core's page, at
// https://localhost/relay-spike/core.html in Capacitor's web view. It speaks to the app over a web message channel of
// its own (CoreLink.java) and answers the interface's requests that a relay passes to it: with answers made up here
// (backend=made), to measure the relay alone, or by passing them to the Engine on the runner through the app's own
// HTTP (backend=engine), to load the Engine's real client end to end. It records what reached it for the driver
// (mobile/relay-spike/run.mjs), which reads `window.relay` through Chrome DevTools.
import { createHostHttp } from "/host-http.mjs";

const params = new URLSearchParams(location.search);
const BACKEND = params.get("backend") ?? "made";
const ENGINE = "http://10.0.2.2:7860";
const PIECE = 64 * 1024;
const MIB = 1 << 20;

/** @type {any} */
const page = window;
const channel = page.marinaraRelaySpike;
delete page.marinaraRelaySpike;

/** Milliseconds since 1970 with the page clock's fraction; the interface's page reads the same clock. */
const now = () => performance.timeOrigin + performance.now();
const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
const encoder = new TextEncoder();

const state = {
  /** @type {any[]} */ requests: [],
  /** @type {any[]} */ cancels: [],
  /** @type {any[]} */ events: [],
  /** @type {any[]} */ ranges: [],
  /** @type {any[]} */ beacons: [],
  big: { written: 0, closed: false, startedAt: 0 },
  timer: { /** @type {number[]} */ gaps: [], last: 0, since: 0 },
  ready: false,
  readyAt: 0,
};
/** @type {Map<number, any>} */
const exchanges = new Map();
/** @type {Map<number, (result: any) => void>} */
const commands = new Map();
let nextCommand = 1;
/** @type {Record<string, { type: string, bytes: Uint8Array }>} */
const assets = {};

const send = (/** @type {Record<string, unknown>} */ message) => channel.postMessage(JSON.stringify(message));

/** Asks the app for something (show or hide a view, its facts). @param {string} cmd @param {Record<string, unknown>} [args] */
function command(cmd, args = {}) {
  const seq = nextCommand++;
  return new Promise((resolve) => {
    commands.set(seq, resolve);
    send({ t: "cmd", seq, cmd, ...args });
  });
}

// The 100 ms timer whose real spacing the measurement reads while the page is covered, hidden or in the background.
setInterval(() => {
  const at = Date.now();
  if (state.timer.last) state.timer.gaps.push(at - state.timer.last);
  if (state.timer.gaps.length > 20_000) state.timer.gaps.splice(0, 10_000);
  state.timer.last = at;
}, 100);

// The answers

/** @param {number} size @param {number} [from] */
function pattern(size, from = 0) {
  const bytes = new Uint8Array(size);
  for (let index = 0; index < size; index += 1) bytes[index] = ((from + index) * 7 + 3) & 255;
  return bytes;
}
const PATTERN_PIECE = pattern(PIECE);

/** @param {Uint8Array} bytes */
async function sha256(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", /** @type {Uint8Array<ArrayBuffer>} */ (bytes)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** @param {number} status @param {unknown} value @param {Array<[string, string]>} [headers] */
const json = (status, value, headers = []) => ({
  status,
  headers: [["content-type", "application/json"], ...headers],
  body: JSON.stringify(value),
});
/** @param {string} type @param {string | Uint8Array} body @param {Array<[string, string]>} [headers] */
const text = (type, body, headers = []) => ({ status: 200, headers: [["content-type", type], ...headers], body });

/** A stream that asks its source for the next piece only when it is read. @param {AsyncIterator<Uint8Array>} source */
const pull = (source) =>
  new ReadableStream(
    {
      async pull(controller) {
        const { done, value } = await source.next();
        if (done) controller.close();
        else controller.enqueue(value);
      },
      async cancel() {
        await source.return?.(undefined);
      },
    },
    { highWaterMark: 0 },
  );

/** The multipart body's first file part, if the body is one. @param {Uint8Array} body @param {string} type */
function filePart(body, type) {
  const boundary = /boundary=("?)([^";]+)\1/.exec(type)?.[2];
  if (!boundary) return null;
  const text = new TextDecoder("latin1").decode(body);
  const headerAt = text.indexOf("filename=");
  if (headerAt < 0) return null;
  const start = text.indexOf("\r\n\r\n", headerAt) + 4;
  const end = text.indexOf(`\r\n--${boundary}`, start);
  return end > start ? body.subarray(start, end) : null;
}

/** 16-bit mono PCM: a WAV file of a tone, for <audio> with Range. */
const WAV = (() => {
  const rate = 16_000;
  const seconds = 30;
  const samples = rate * seconds;
  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (/** @type {number} */ at, /** @type {string} */ value) =>
    [...value].forEach((char, index) => view.setUint8(at + index, char.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, samples * 2, true);
  for (let index = 0; index < samples; index += 1) {
    view.setInt16(44 + index * 2, Math.round(Math.sin((index / rate) * 2 * Math.PI * 440) * 8000), true);
  }
  return bytes;
})();

const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (char) => char.charCodeAt(0),
);

const UI_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Relay spike: interface</title></head>
<body style="margin:0;background:#f4efe6;font:16px sans-serif"><h1 style="margin:16px">The interface's stand-in</h1>
<button id="tap" style="display:block;width:90vw;height:40vh;margin:5vw;font-size:24px">Tap target</button><div id="probe"></div></body></html>`;

const SERVICE_WORKER = `
self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(fetch("/s/json?from=sw-install").then((response) => response.text()));
});
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.pathname === "/s/sw-proxied") {
    event.respondWith(fetch("/s/echo?from=sw", { method: "POST", body: "a body the service worker sent" }));
  }
});`;

/** The made-up answers. @param {any} request */
async function made(request) {
  const { url, method } = request;
  const query = url.searchParams;
  const number = (/** @type {string} */ name, /** @type {number} */ fallback) => Number(query.get(name) ?? fallback);
  switch (url.pathname) {
    case "/":
      return text("text/html; charset=utf-8", UI_HTML);
    case "/s/json":
      return json(200, { ok: true, at: now() });
    case "/s/echo": {
      const receivedAt = now();
      const body = request.body ? new Uint8Array(await new Response(request.body).arrayBuffer()) : new Uint8Array(0);
      const type = request.header("content-type") ?? "";
      const file = filePart(body, type);
      /** Which of the headers a web Request built in this page keeps. */
      const kept = new Request("https://localhost/echo", { headers: request.headers }).headers;
      return json(200, {
        method,
        path: url.pathname + url.search,
        via: request.via,
        headers: request.headers,
        keptByRequest: [...kept.keys()],
        bodyLength: body.byteLength,
        bodySha256: await sha256(body),
        file: file ? { length: file.byteLength, sha256: await sha256(file) } : null,
        bodyText: body.byteLength < 2000 ? new TextDecoder().decode(body) : null,
        receivedAt,
        bodyMs: now() - receivedAt,
      });
    }
    case "/s/form": {
      const body = request.body ? new Uint8Array(await new Response(request.body).arrayBuffer()) : new Uint8Array(0);
      const type = request.header("content-type") ?? "";
      const file = filePart(body, type);
      const summary = {
        method,
        type,
        bodyLength: body.byteLength,
        file: file ? { length: file.byteLength, sha256: await sha256(file) } : null,
        bodyText: body.byteLength < 2000 ? new TextDecoder().decode(body) : null,
      };
      return text("text/html; charset=utf-8", `<pre id="echo">${JSON.stringify(summary)}</pre>`);
    }
    case "/s/beacon": {
      const body = request.body ? new Uint8Array(await new Response(request.body).arrayBuffer()) : new Uint8Array(0);
      state.beacons.push({
        at: now(),
        via: request.via,
        type: request.header("content-type"),
        length: body.byteLength,
        text: new TextDecoder().decode(body.subarray(0, 200)),
      });
      return { status: 204, headers: [], body: null };
    }
    case "/s/stream":
    case "/s/sse": {
      const count = number("n", 20);
      const gap = number("gap", 100);
      const sse = url.pathname === "/s/sse";
      async function* pieces() {
        for (let index = 0; index < count; index += 1) {
          if (index > 0) await sleep(gap);
          if (request.signal.aborted) return;
          const line = `${index} ${now().toFixed(1)}`;
          yield encoder.encode(sse ? `data: ${line}\n\n` : `${line}\n`);
        }
      }
      return {
        status: 200,
        headers: [
          ["content-type", sse ? "text/event-stream" : "text/plain"],
          ["cache-control", "no-store"],
        ],
        body: pull(pieces()),
      };
    }
    case "/s/pause": {
      const ms = number("ms", 10_000);
      async function* pieces() {
        yield encoder.encode("first\n");
        await sleep(ms);
        yield encoder.encode("second\n");
      }
      return { status: 200, headers: [["content-type", "text/plain"]], body: pull(pieces()) };
    }
    case "/s/hang":
      await new Promise((resolve) => request.signal.addEventListener("abort", resolve, { once: true }));
      throw new Error("aborted");
    case "/s/bytes":
    case "/s/big": {
      const size = number("size", MIB);
      const big = url.pathname === "/s/big";
      if (big) Object.assign(state.big, { written: 0, closed: false, startedAt: now() });
      async function* pieces() {
        try {
          for (let at = 0; at < size; at += PIECE) {
            const piece = at + PIECE <= size ? PATTERN_PIECE : PATTERN_PIECE.subarray(0, size - at);
            if (big) state.big.written += piece.byteLength;
            yield piece;
          }
        } finally {
          if (big) state.big.closed = true;
        }
      }
      return {
        status: 200,
        headers: [
          ["content-type", "application/octet-stream"],
          ["content-length", String(size)],
        ],
        body: pull(pieces()),
      };
    }
    case "/s/range.wav": {
      const range = request.header("range");
      const match = range ? /bytes=(\d*)-(\d*)/.exec(range) : null;
      const total = WAV.byteLength;
      if (!match) {
        state.ranges.push({ range: null, status: 200, via: request.via, at: now() });
        return text("audio/wav", WAV, [
          ["accept-ranges", "bytes"],
          ["content-length", String(total)],
        ]);
      }
      const start = match[1] ? Number(match[1]) : total - Number(match[2]);
      const end = match[1] && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      state.ranges.push({ range, status: 206, via: request.via, at: now() });
      return {
        status: 206,
        headers: [
          ["content-type", "audio/wav"],
          ["accept-ranges", "bytes"],
          ["content-range", `bytes ${start}-${end}/${total}`],
          ["content-length", String(end - start + 1)],
        ],
        body: WAV.subarray(start, end + 1),
      };
    }
    case "/s/cookie/set": {
      const secure = url.protocol === "https:" ? "; Secure" : "";
      const name = query.get("name") ?? "relay";
      return json(200, { set: true }, [
        ["set-cookie", `${name}_http=1; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict${secure}`],
        ["set-cookie", `${name}_js=2; Path=/; Max-Age=31536000; SameSite=Lax${secure}`],
      ]);
    }
    case "/s/cookie/get":
      return json(200, { cookie: request.header("cookie") ?? null });
    case "/s/status": {
      const code = number("code", 200);
      const headers = /** @type {Array<[string, string]>} */ ([]);
      if (code >= 300 && code < 400) headers.push(["location", `/s/json?from=${code}`]);
      const empty = code === 204 || code === 304 || (code >= 300 && code < 400);
      return { status: code, headers, body: empty ? null : `status ${code}` };
    }
    case "/s/etag": {
      const tag = '"relay-v1"';
      if (request.header("if-none-match") === tag) return { status: 304, headers: [["etag", tag]], body: null };
      return text("text/plain", "etag body ".repeat(100), [
        ["etag", tag],
        ["cache-control", "no-cache"],
      ]);
    }
    case "/s/repeat":
      return {
        status: 200,
        headers: [
          ["content-type", "text/plain"],
          ["x-repeat", "one"],
          ["x-repeat", "two"],
          ["set-cookie", "rep_a=1; Path=/"],
          ["set-cookie", "rep_b=2; Path=/"],
        ],
        body: "repeated",
      };
    case "/s/gzip": {
      const plain = encoder.encode("gzip check ".repeat(500));
      const packed = new Uint8Array(
        await new Response(new Blob([plain]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer(),
      );
      return text("text/plain", packed, [["content-encoding", "gzip"]]);
    }
    case "/s/module.mjs":
      return text("text/javascript", 'export const value = 42; export const loadedFrom = "module";');
    case "/s/dynamic.mjs":
      return text("text/javascript", 'export default "dynamic";');
    case "/s/style.css":
      return text("text/css", "#probe { width: 123px; height: 7px; }");
    case "/s/font.ttf":
      return assets.font
        ? text(assets.font.type, assets.font.bytes, [["access-control-allow-origin", "*"]])
        : json(404, { error: "no font" });
    case "/s/image.png":
      return text("image/png", PNG);
    case "/s/sw.js":
      return text("text/javascript", SERVICE_WORKER, [["service-worker-allowed", "/"]]);
    case "/s/download":
      return text("text/plain", "a file the relay sent", [["content-disposition", 'attachment; filename="relay.txt"']]);
    case "/s/worker-json":
      return viaWorker(request);
    default:
      return json(404, { error: "not found", path: url.pathname });
  }
}

// A dedicated worker that answers too, to measure what a request costs that crosses into one.
const worker = new Worker("./core-worker.mjs", { type: "module" });
/** @type {Map<number, (value: any) => void>} */
const workerWaiting = new Map();
let workerSeq = 1;
worker.addEventListener("message", ({ data }) => {
  workerWaiting.get(data.seq)?.(data);
  workerWaiting.delete(data.seq);
});
/** @param {any} request */
function viaWorker(request) {
  const seq = workerSeq++;
  const head = encoder.encode(JSON.stringify({ method: request.method, path: request.url.pathname }));
  return new Promise((resolve) => {
    workerWaiting.set(seq, (/** @type {any} */ data) =>
      resolve({ status: 200, headers: [["content-type", "application/json"]], body: new Uint8Array(data.body) }),
    );
    worker.postMessage({ seq, kind: "answer", body: head.buffer }, [head.buffer]);
  });
}

// Passing a request on to the Engine on the runner, through the app's own HTTP.
/** @type {any} */
let hostHttp;
/** Headers the core's own entry (packages/server/src/core-entry.ts) drops, and the hop's own. */
const DROPPED = new Set([
  "host",
  "origin",
  "referer",
  "sec-fetch-site",
  "connection",
  "content-length",
  "transfer-encoding",
  "accept-encoding",
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
]);
/** @param {any} request */
async function engine(request) {
  hostHttp ??= createHostHttp();
  const body = request.body ? new Uint8Array(await new Response(request.body).arrayBuffer()) : null;
  const answer = await hostHttp.request({
    url: ENGINE + request.url.pathname + request.url.search,
    method: request.method,
    headers: request.headers.filter((/** @type {[string, string]} */ [name]) => !DROPPED.has(name.toLowerCase())),
    body,
    connectTo: null,
    headersTimeoutMs: 0,
    idleTimeoutMs: 0,
    signal: request.signal,
  });
  return { status: answer.status, statusText: answer.statusText, headers: answer.headers, body: answer.body };
}

// The channel

/** @param {any} message */
function start(message) {
  const url = new URL(message.url);
  const record = {
    id: message.id,
    via: message.via,
    method: message.method,
    path: url.pathname + url.search,
    headers: message.headers,
    body: message.body,
    bodyLength: 0,
    relayAt: message.at,
    at: now(),
    headAt: 0,
    endAt: 0,
  };
  state.requests.push(record);
  if (state.requests.length > 6000) state.requests.splice(0, 3000);
  const exchange = {
    id: message.id,
    credits: message.window ?? 16,
    /** @type {(() => void) | null} */ wake: null,
    cancelled: false,
    controller: new AbortController(),
    record,
    /** @type {Uint8Array[]} */ queue: [],
    ended: false,
    /** @type {(() => void) | null} */ bodyWake: null,
  };
  exchanges.set(message.id, exchange);
  const body = message.body
    ? new ReadableStream(
        {
          async pull(controller) {
            while (!exchange.queue.length && !exchange.ended && !exchange.cancelled) {
              await new Promise((resolve) => (exchange.bodyWake = () => resolve(undefined)));
            }
            const piece = exchange.queue.shift();
            if (piece) {
              controller.enqueue(piece);
              send({ t: "bodyPull", id: exchange.id, n: 1 });
            } else if (exchange.ended) controller.close();
            else controller.error(new Error("cancelled"));
          },
        },
        { highWaterMark: 0 },
      )
    : null;
  /** @type {Array<[string, string]>} */
  const headers = message.headers;
  const request = {
    id: message.id,
    method: message.method,
    url,
    headers,
    header: (/** @type {string} */ name) => headers.find(([key]) => key.toLowerCase() === name)?.[1] ?? null,
    body,
    signal: exchange.controller.signal,
    via: message.via,
  };
  const answer = BACKEND === "engine" ? engine(request) : made(request);
  answer.then(
    (reply) => respond(exchange, reply),
    (error) => {
      exchanges.delete(exchange.id);
      if (!exchange.cancelled) send({ t: "error", id: exchange.id, message: String(error?.message ?? error) });
    },
  );
}

/** @param {any} body */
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
  send({
    t: "head",
    id: exchange.id,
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
        const part = value.subarray(at, at + PIECE);
        const frame = new Uint8Array(4 + part.byteLength);
        new DataView(frame.buffer).setUint32(0, exchange.id, true);
        frame.set(part, 4);
        channel.postMessage(frame.buffer);
      }
    }
    exchange.record.endAt = now();
    send({ t: "end", id: exchange.id });
  } catch (error) {
    if (!exchange.cancelled) send({ t: "error", id: exchange.id, message: String(error) });
    reader.cancel().catch(() => {});
  } finally {
    exchanges.delete(exchange.id);
  }
}

channel.addEventListener("message", (/** @type {{ data: string | ArrayBuffer }} */ { data }) => {
  if (typeof data !== "string") {
    const exchange = exchanges.get(new DataView(data).getUint32(0, true));
    if (!exchange) return;
    const piece = new Uint8Array(data, 4);
    exchange.record.bodyLength += piece.byteLength;
    exchange.queue.push(piece);
    exchange.bodyWake?.();
    exchange.bodyWake = null;
    return;
  }
  const message = JSON.parse(data);
  const exchange = exchanges.get(message.id);
  switch (message.t) {
    case "ready":
      state.ready = true;
      state.readyAt = now();
      break;
    case "request":
      start(message);
      break;
    case "bodyEnd":
      if (exchange) {
        exchange.ended = true;
        exchange.bodyWake?.();
        exchange.bodyWake = null;
      }
      break;
    case "pull":
      if (exchange) {
        exchange.credits += message.n;
        exchange.wake?.();
        exchange.wake = null;
      }
      break;
    case "cancel":
      state.cancels.push({
        id: message.id,
        why: message.why,
        relayAt: message.at,
        at: now(),
        path: exchange?.record.path,
      });
      if (exchange) {
        exchange.cancelled = true;
        exchange.controller.abort();
        exchange.wake?.();
        exchange.bodyWake?.();
        exchanges.delete(message.id);
      }
      break;
    case "event":
      state.events.push(message.event);
      break;
    case "cmdDone":
      commands.get(message.seq)?.(message.result);
      commands.delete(message.seq);
      break;
    default:
  }
});
send({ t: "hello" });

// What the driver calls

/** Keeps this page's main thread busy. @param {number} ms */
function busy(ms) {
  const end = performance.now() + ms;
  let spins = 0;
  while (performance.now() < end) spins += 1;
  return spins;
}

page.relay = {
  state,
  command,
  /** The same small answer made in this page, n times: the cost with no relay at all. @param {number} n */
  async inCore(n) {
    const times = [];
    for (let index = 0; index < n; index += 1) {
      const started = performance.now();
      const reply = await made({
        url: new URL("https://localhost/s/json"),
        method: "GET",
        headers: [],
        header: () => null,
        body: null,
        signal: new AbortController().signal,
        via: "core",
      });
      await new Response(toStream(reply.body)).text();
      times.push(performance.now() - started);
    }
    return times;
  },
  /** Busy for ms, starting after delay; resolves with when it ran. @param {number} ms @param {number} delay */
  busySoon(ms, delay) {
    return new Promise((resolve) =>
      setTimeout(() => {
        const startedAt = now();
        busy(ms);
        resolve({ startedAt, endedAt: now() });
      }, delay),
    );
  },
  /** The same, in the dedicated worker. @param {number} ms @param {number} delay */
  workerBusySoon(ms, delay) {
    const seq = workerSeq++;
    return new Promise((resolve) => {
      workerWaiting.set(seq, resolve);
      worker.postMessage({ seq, kind: "busy", ms, delay });
    });
  },
  /** The font the driver read from the emulator's system fonts. @param {string} base64 @param {string} type */
  setFont(base64, type) {
    assets.font = { type, bytes: Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)) };
    return assets.font.bytes.byteLength;
  },
  /** The timer's gaps since the last reset. */
  timerGaps() {
    return state.timer.gaps.slice();
  },
  resetTimer() {
    state.timer.gaps = [];
    state.timer.last = 0;
    state.timer.since = Date.now();
    return true;
  },
};
