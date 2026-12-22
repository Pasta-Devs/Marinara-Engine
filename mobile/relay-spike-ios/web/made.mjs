// @ts-check
// MEASUREMENT ONLY (#11270, not for merge). The made-up answers of the relay spike's stand-in core page, to measure
// a relay alone. The core page (core.mjs) answers the interface with them, and the runner's site (../sites.mjs)
// serves the same answers straight from Node, so a page loaded from the runner (mode D) gets the same bytes. Only web
// APIs here, so the same file runs in WebKit and in Node.

const encoder = new TextEncoder();
export const MIB = 1 << 20;
export const PIECE = 256 * 1024;

/** Milliseconds since 1970 with the clock's fraction; every page and the runner read the same clock. */
export const now = () => performance.timeOrigin + performance.now();
export const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {number} size @param {number} [from] */
export function pattern(size, from = 0) {
  const bytes = new Uint8Array(size);
  for (let index = 0; index < size; index += 1) bytes[index] = ((from + index) * 7 + 3) & 255;
  return bytes;
}
const PATTERN_PIECE = pattern(PIECE);

// SHA-256 in plain script, for a page that is not a secure context (no crypto.subtle).
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
  0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
  0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
  0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);
/** @param {Uint8Array} bytes */
export function sha256Plain(bytes) {
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const length = bytes.byteLength;
  const total = Math.ceil((length + 9) / 64) * 64;
  const tail = new Uint8Array(total - Math.floor(length / 64) * 64);
  tail.set(bytes.subarray(Math.floor(length / 64) * 64));
  tail[length % 64] = 0x80;
  const view = new DataView(tail.buffer);
  view.setUint32(tail.byteLength - 4, (length * 8) >>> 0);
  view.setUint32(tail.byteLength - 8, Math.floor((length * 8) / 2 ** 32));
  const w = new Uint32Array(64);
  /** @param {Uint8Array} block @param {number} at */
  const round = (block, at) => {
    for (let i = 0; i < 16; i += 1) {
      w[i] =
        (block[at + i * 4] << 24) |
        (block[at + i * 4 + 1] << 16) |
        (block[at + i * 4 + 2] << 8) |
        block[at + i * 4 + 3];
    }
    for (let i = 16; i < 64; i += 1) {
      const a = w[i - 15];
      const b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t1 = (hh + s1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
    h[4] += e;
    h[5] += f;
    h[6] += g;
    h[7] += hh;
  };
  const whole = Math.floor(length / 64);
  for (let block = 0; block < whole; block += 1) round(bytes, block * 64);
  for (let at = 0; at < tail.byteLength; at += 64) round(tail, at);
  return [...h].map((word) => word.toString(16).padStart(8, "0")).join("");
}

/** @param {Uint8Array} bytes */
export async function sha256(bytes) {
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(
      await crypto.subtle.digest("SHA-256", /** @type {Uint8Array<ArrayBuffer>} */ (bytes)),
    );
    return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return sha256Plain(bytes);
}

/** @param {number} status @param {unknown} value @param {Array<[string, string]>} [headers] */
const json = (status, value, headers = []) => ({
  status,
  headers: /** @type {Array<[string, string]>} */ ([["content-type", "application/json"], ...headers]),
  body: JSON.stringify(value),
});
/** @param {string} type @param {string | Uint8Array} body @param {Array<[string, string]>} [headers] */
const text = (type, body, headers = []) => ({
  status: 200,
  headers: /** @type {Array<[string, string]>} */ ([["content-type", type], ...headers]),
  body,
});

/** A stream that asks its source for the next piece only when it is read. @param {AsyncIterator<Uint8Array>} source */
export const pull = (source) =>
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
  const latin = new TextDecoder("latin1").decode(body);
  const headerAt = latin.indexOf("filename=");
  if (headerAt < 0) return null;
  const start = latin.indexOf("\r\n\r\n", headerAt) + 4;
  const end = latin.indexOf(`\r\n--${boundary}`, start);
  return end > start ? body.subarray(start, end) : null;
}

/** 16-bit mono PCM: a WAV file of a tone, for <audio> with Range. */
const WAV = (() => {
  const rate = 16_000;
  const samples = rate * 30;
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

export const UI_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Relay spike: interface</title></head>
<body style="margin:0;background:#f4efe6;font:16px sans-serif"><h1 style="margin:12px;font-size:18px">The interface's stand-in</h1>
<button id="tap" style="display:block;width:92vw;height:70vh;margin:4vw;font-size:24px">Tap target</button><div id="probe"></div></body></html>`;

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

/** Range: a 206 of the asked part, or 200 of the whole. @param {any} request @param {Uint8Array} bytes @param {string} type @param {any} state */
function ranged(request, bytes, type, state) {
  const range = request.header("range");
  const match = range ? /bytes=(\d*)-(\d*)/.exec(range) : null;
  const total = bytes.byteLength;
  if (!match) {
    state.ranges.push({ path: request.url.pathname, range: null, status: 200, via: request.via, at: now() });
    return text(type, bytes, [
      ["accept-ranges", "bytes"],
      ["content-length", String(total)],
    ]);
  }
  const start = match[1] ? Number(match[1]) : total - Number(match[2]);
  const end = match[1] && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  state.ranges.push({ path: request.url.pathname, range, status: 206, via: request.via, at: now() });
  return {
    status: 206,
    headers: /** @type {Array<[string, string]>} */ ([
      ["content-type", type],
      ["accept-ranges", "bytes"],
      ["content-range", `bytes ${start}-${end}/${total}`],
      ["content-length", String(end - start + 1)],
    ]),
    body: bytes.subarray(start, end + 1),
  };
}

/**
 * The made-up answers. A request: { method, url: URL, headers: [name, value][], header(name), body: ReadableStream |
 * null, signal, via }. An answer: { status, statusText?, headers: [name, value][], body: string | Uint8Array |
 * ReadableStream | null }.
 * @param {any} request
 * @param {{ state: any, assets: Record<string, { type: string, bytes: Uint8Array }>, viaWorker?: (request: any) => Promise<any> }} context
 */
export async function made(request, context) {
  const { url, method } = request;
  const { state, assets } = context;
  const query = url.searchParams;
  const number = (/** @type {string} */ name, /** @type {number} */ fallback) => Number(query.get(name) ?? fallback);
  const readBody = async () =>
    request.body ? new Uint8Array(await new Response(request.body).arrayBuffer()) : new Uint8Array(0);
  switch (url.pathname) {
    case "/":
      return text("text/html; charset=utf-8", UI_HTML);
    case "/s/json":
      return json(200, { ok: true, at: now() });
    case "/s/echo": {
      const receivedAt = now();
      const body = await readBody();
      const type = request.header("content-type") ?? "";
      const file = filePart(body, type);
      /** Which of the headers a web Request built in this page keeps. */
      let kept = /** @type {string[]} */ ([]);
      try {
        kept = [...new Request("https://localhost/echo", { headers: request.headers }).headers.keys()];
      } catch (error) {
        kept = [`failed: ${error}`];
      }
      return json(200, {
        method,
        path: url.pathname + url.search,
        via: request.via,
        headers: request.headers,
        keptByRequest: kept,
        bodyLength: body.byteLength,
        bodySha256: await sha256(body),
        file: file ? { length: file.byteLength, sha256: await sha256(file) } : null,
        bodyText: body.byteLength < 2000 ? new TextDecoder().decode(body) : null,
        receivedAt,
        bodyMs: now() - receivedAt,
      });
    }
    case "/s/form": {
      const body = await readBody();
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
      const body = await readBody();
      state.beacons.push({
        at: now(),
        via: request.via,
        path: url.pathname + url.search,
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
        headers: /** @type {Array<[string, string]>} */ ([
          ["content-type", sse ? "text/event-stream" : "text/plain"],
          ["cache-control", "no-store"],
        ]),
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
    case "/s/wait":
      await sleep(number("ms", 1000));
      return json(200, { ok: true, at: now() });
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
        headers: /** @type {Array<[string, string]>} */ ([
          ["content-type", "application/octet-stream"],
          ["content-length", String(size)],
        ]),
        body: pull(pieces()),
      };
    }
    case "/s/range.wav":
      return ranged(request, WAV, "audio/wav", state);
    case "/s/video.mp4":
      return assets.video
        ? ranged(request, assets.video.bytes, assets.video.type, state)
        : json(404, { error: "no video" });
    case "/s/cookie/set": {
      const secure = url.protocol === "https:" ? "; Secure" : "";
      const name = query.get("name") ?? "relay";
      return json(200, { set: true }, [
        ["set-cookie", `${name}_http=1; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict${secure}`],
        ["set-cookie", `${name}_js=2; Path=/; Max-Age=31536000; SameSite=Lax${secure}`],
      ]);
    }
    case "/s/cookie/get":
      return json(200, { cookie: request.header("cookie") ?? null, via: request.via });
    case "/s/status": {
      const code = number("code", 200);
      /** @type {Array<[string, string]>} */
      const headers = [];
      if (code >= 300 && code < 400) headers.push(["location", `/s/json?from=${code}`]);
      const empty = code === 204 || code === 304 || (code >= 300 && code < 400);
      if (code === 401) headers.push(["www-authenticate", 'Basic realm="relay"']);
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
        headers: /** @type {Array<[string, string]>} */ ([
          ["content-type", "text/plain"],
          ["x-repeat", "one"],
          ["x-repeat", "two"],
          ["set-cookie", "rep_a=1; Path=/"],
          ["set-cookie", "rep_b=2; Path=/"],
        ]),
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
      return context.viaWorker ? context.viaWorker(request) : json(404, { error: "no worker" });
    default:
      return json(404, { error: "not found", path: url.pathname });
  }
}
