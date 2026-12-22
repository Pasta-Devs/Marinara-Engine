// @ts-check
// MEASUREMENT ONLY (#11270, not for merge). The runner's side of the relay spike, started by ./run.mjs in its own
// process (the simulator shares the runner's network, so 127.0.0.1 here is 127.0.0.1 in the app):
// - SITE (0.0.0.0:7880): the core's made-up answers served from Node (mode D, for scale), pages that try the relays
//   from another origin (/frame, /safari), what those pages report (/report), and the hand: the UI test
//   (ios/App/AppUITests/RelayHand.swift) long-polls /hand/next for what to do and posts to /hand/done.
// - LEAK (127.0.0.1:7882): another app's server on another loopback port. It logs every request with its cookies.
// - PROXY (127.0.0.1:7881): passes everything to the Engine on 7860 and counts the requests, so the Engine's client
//   is counted the same way through today's app, D, A and B.
// - squat(): a process that holds a port, for B's port cases.
import { createServer, request as httpRequest } from "node:http";
import { Readable } from "node:stream";
import { made, now } from "./web/made.mjs";

export const SITE = 7880;
export const PROXY = 7881;
export const LEAK = 7882;

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/**
 * A page that, inside a frame or in Safari, asks another origin for things and reports what it got to /report on its
 * own origin. `target` is the address it asks; `then` an address it navigates to after reporting.
 */
const TRY_PAGE = `<!doctype html><meta charset="utf-8"><title>tries</title><body><p id="status">trying</p><script>
(async () => {
  const query = new URLSearchParams(location.search);
  const name = query.get("name") || "tries";
  const target = query.get("target") || "";
  const extra = (query.get("extra") || "").split(",").filter(Boolean);
  const tries = { href: location.href, cookie: document.cookie, secure: isSecureContext };
  const one = async (label, url, init) => {
    const started = performance.now();
    try {
      const response = await Promise.race([
        fetch(url, init),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 12000)),
      ]);
      let text = null;
      try { text = (await response.text()).slice(0, 120); } catch (error) { text = "unreadable: " + error; }
      tries[label] = { status: response.status, type: response.type, text, ms: Math.round(performance.now() - started) };
    } catch (error) {
      tries[label] = { error: String(error), ms: Math.round(performance.now() - started) };
    }
  };
  if (target) {
    await one("withCredentials", target + (target.includes("?") ? "&" : "?") + "from=" + name + "-cred", { credentials: "include" });
    await one("withoutCredentials", target + (target.includes("?") ? "&" : "?") + "from=" + name + "-omit", { credentials: "omit" });
    await one("noCorsPost", target + (target.includes("?") ? "&" : "?") + "from=" + name + "-post", { method: "POST", mode: "no-cors", credentials: "include", body: "csrf-style" });
    tries.image = await new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve("loaded");
      image.onerror = () => resolve("error");
      image.src = target + (target.includes("?") ? "&" : "?") + "from=" + name + "-img";
      setTimeout(() => resolve("timeout"), 8000);
    });
  }
  for (const url of extra) await one("extra " + url, url, {});
  await fetch("/report?name=" + encodeURIComponent(name), { method: "POST", body: JSON.stringify(tries) }).catch(() => {});
  document.getElementById("status").textContent = "reported";
  const then = query.get("then");
  if (then) setTimeout(() => { location.href = then; }, 300);
})();
</script></body>`;

/** @param {import("node:http").IncomingMessage} request */
const rawPairs = (request) => {
  /** @type {Array<[string, string]>} */
  const pairs = [];
  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    pairs.push([request.rawHeaders[index], request.rawHeaders[index + 1]]);
  }
  return pairs;
};

/** @param {import("node:http").IncomingMessage} request */
const readAll = (request) =>
  new Promise((resolve) => {
    /** @type {Buffer[]} */
    const parts = [];
    request.on("data", (part) => parts.push(part));
    request.on("end", () => resolve(Buffer.concat(parts)));
    request.on("error", () => resolve(Buffer.concat(parts)));
  });

/**
 * Answers a Node request with one of the core's made-up answers.
 * @param {import("node:http").IncomingMessage} request @param {import("node:http").ServerResponse} response
 * @param {any} state @param {Record<string, { type: string, bytes: Uint8Array }>} assets
 */
async function answerMade(request, response, state, assets) {
  const headers = rawPairs(request);
  const controller = new AbortController();
  response.on("close", () => {
    if (!response.writableFinished) controller.abort();
  });
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "127.0.0.1"}`);
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const record = { via: "D", method: request.method, path: url.pathname + url.search, headers, at: now() };
  state.requests.push(record);
  if (state.requests.length > 6000) state.requests.splice(0, 3000);
  const reply = await made(
    {
      method: request.method,
      url,
      headers,
      header: (/** @type {string} */ name) => headers.find(([key]) => key.toLowerCase() === name)?.[1] ?? null,
      body: hasBody ? Readable.toWeb(request) : null,
      signal: controller.signal,
      via: "D",
    },
    { state, assets },
  ).catch((error) => ({ status: 500, headers: [["content-type", "text/plain"]], body: String(error) }));
  const flat = /** @type {string[]} */ ((reply.headers ?? []).flat());
  response.writeHead(reply.status, flat);
  if (reply.body === null || reply.body === undefined) return response.end();
  if (reply.body instanceof ReadableStream) {
    const reader = reply.body.getReader();
    response.on("close", () => reader.cancel().catch(() => {}));
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done || !value) break;
      if (!response.write(value)) {
        await new Promise((resolve) => {
          const go = () => {
            response.off("drain", go);
            response.off("close", go);
            resolve(undefined);
          };
          response.on("drain", go);
          response.on("close", go);
        });
      }
      if (response.destroyed) break;
    }
    return response.end();
  }
  response.end(typeof reply.body === "string" ? reply.body : Buffer.from(reply.body));
}

/** The hand: commands for the UI test, and their results. */
function makeHand() {
  /** @type {any[]} */
  const queue = [];
  /** @type {Map<number, (value: any) => void>} */
  const waiting = new Map();
  /** @type {((value: any) => void) | null} */
  let poller = null;
  let seq = 0;
  let readyResolve = /** @type {(value: any) => void} */ (() => {});
  const ready = new Promise((resolve) => (readyResolve = resolve));
  return {
    ready,
    lastPollAt: 0,
    /** @param {Record<string, unknown>} command @param {number} [timeoutMs] */
    send(command, timeoutMs = 120_000) {
      seq += 1;
      const entry = { ...command, seq, sentAt: Date.now() };
      const result = new Promise((resolve) => {
        waiting.set(seq, resolve);
        setTimeout(() => {
          if (waiting.delete(entry.seq)) resolve({ error: "the hand did not answer", seq: entry.seq });
        }, timeoutMs);
      });
      if (poller) {
        const take = poller;
        poller = null;
        take(entry);
      } else {
        queue.push(entry);
      }
      return result;
    },
    /** @param {import("node:http").ServerResponse} response */
    next(response) {
      this.lastPollAt = Date.now();
      // With a length: the hand reads a plain body and no chunks.
      const reply = (/** @type {any} */ value) => {
        const text = JSON.stringify(value);
        response.writeHead(200, { "content-type": "application/json", "content-length": Buffer.byteLength(text) });
        response.end(text);
      };
      if (queue.length) return reply(queue.shift());
      const timer = setTimeout(() => {
        if (poller === take) poller = null;
        reply({ do: "none" });
      }, 30_000);
      const take = (/** @type {any} */ value) => {
        clearTimeout(timer);
        reply(value);
      };
      poller = take;
      response.on("close", () => {
        if (poller === take) poller = null;
      });
    },
    /** @param {any} value */
    done(value) {
      if (value?.ready) return readyResolve(value);
      const resolve = waiting.get(value?.seq);
      if (resolve) {
        waiting.delete(value.seq);
        resolve(value);
      }
    },
  };
}

/** @param {{ engine: string }} options */
export async function startSites({ engine }) {
  const state = {
    /** @type {any[]} */ requests: [],
    /** @type {any[]} */ cancels: [],
    /** @type {any[]} */ events: [],
    /** @type {any[]} */ ranges: [],
    /** @type {any[]} */ beacons: [],
    big: { written: 0, closed: false, startedAt: 0 },
  };
  /** @type {Record<string, { type: string, bytes: Uint8Array }>} */
  const assets = {};
  /** @type {Map<string, any[]>} */
  const reports = new Map();
  /** @type {any[]} */
  const leakLog = [];
  /** @type {any[]} */
  const proxyLog = [];
  const hand = makeHand();

  /** @param {URL} url @param {import("node:http").IncomingMessage} request @param {import("node:http").ServerResponse} response */
  const report = async (url, request, response) => {
    const name = url.searchParams.get("name") ?? "report";
    if (request.method === "POST") {
      const body = (await readAll(request)).toString("utf8");
      let value;
      try {
        value = JSON.parse(body);
      } catch {
        value = body;
      }
      const list = reports.get(name) ?? [];
      list.push({ at: Date.now(), origin: request.headers.origin ?? null, value });
      reports.set(name, list);
    }
    response.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
    response.end(JSON.stringify(reports.get(name) ?? []));
  };

  const site = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://site");
    try {
      if (url.pathname === "/hand/next") return hand.next(response);
      if (url.pathname === "/hand/done") {
        const body = (await readAll(request)).toString("utf8");
        response.writeHead(200, { "content-type": "application/json", "content-length": 2 });
        response.end("{}");
        try {
          hand.done(JSON.parse(body));
        } catch {
          // not JSON
        }
        return;
      }
      if (url.pathname === "/report") return report(url, request, response);
      if (url.pathname === "/frame" || url.pathname === "/safari") {
        response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        return response.end(TRY_PAGE);
      }
      if (url.pathname === "/sites-state") {
        response.writeHead(200, { "content-type": "application/json" });
        return response.end(
          JSON.stringify({ big: state.big, ranges: state.ranges.length, requests: state.requests.length }),
        );
      }
      return await answerMade(request, response, state, assets);
    } catch (error) {
      if (!response.headersSent) response.writeHead(500, { "content-type": "text/plain" });
      response.end(String(error));
    }
  });
  site.keepAliveTimeout = 60_000;

  const leak = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://leak");
    leakLog.push({
      at: Date.now(),
      path: request.url,
      cookie: request.headers.cookie ?? null,
      headers: request.headers,
    });
    if (url.pathname === "/report") return report(url, request, response);
    if (url.pathname.startsWith("/leak")) {
      response.writeHead(200, { "content-type": "image/png" });
      return response.end(PNG);
    }
    if (url.pathname === "/frame") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return response.end(TRY_PAGE);
    }
    response.writeHead(200, { "content-type": "text/html", "access-control-allow-origin": "*" });
    response.end("<!doctype html><title>other</title><p>Another app's server on another loopback port</p>");
  });
  leak.on("upgrade", (request, socket) => {
    leakLog.push({ at: Date.now(), upgrade: true, path: request.url, cookie: request.headers.cookie ?? null });
    socket.destroy();
  });

  const target = new URL(engine);
  const proxy = createServer((request, response) => {
    const started = Date.now();
    const entry = {
      at: started,
      method: request.method,
      path: (request.url ?? "").slice(0, 120),
      range: request.headers.range ?? null,
      origin: request.headers.origin ?? null,
      bodyBytes: 0,
      status: 0,
      ms: 0,
      contentRange: /** @type {string | null} */ (null),
      error: /** @type {string | null} */ (null),
    };
    proxyLog.push(entry);
    request.on("data", (part) => (entry.bodyBytes += part.length));
    const outgoing = httpRequest(
      {
        host: target.hostname,
        port: target.port,
        method: request.method,
        path: request.url,
        headers: request.headers,
      },
      (answer) => {
        entry.status = answer.statusCode ?? 0;
        entry.contentRange = /** @type {string | undefined} */ (answer.headers["content-range"]) ?? null;
        response.writeHead(answer.statusCode ?? 502, answer.rawHeaders);
        answer.pipe(response);
        answer.on("end", () => (entry.ms = Date.now() - started));
      },
    );
    outgoing.on("error", (error) => {
      entry.error = String(error);
      if (!response.headersSent) response.writeHead(502);
      response.end();
    });
    response.on("close", () => {
      if (!response.writableFinished) outgoing.destroy();
    });
    request.pipe(outgoing);
  });

  await Promise.all([
    new Promise((resolve) => site.listen(SITE, "0.0.0.0", () => resolve(undefined))),
    new Promise((resolve) => leak.listen(LEAK, "127.0.0.1", () => resolve(undefined))),
    new Promise((resolve) => proxy.listen(PROXY, "127.0.0.1", () => resolve(undefined))),
  ]);

  return {
    state,
    assets,
    reports,
    leakLog,
    proxyLog,
    hand,
    close() {
      for (const server of [site, leak, proxy]) {
        server.closeAllConnections?.();
        server.close();
      }
    },
  };
}

/**
 * A process that holds a port: it answers every request with its own page and logs the cookies it gets.
 * @param {string} host @param {number} port
 */
export async function squat(host, port) {
  /** @type {any[]} */
  const log = [];
  const server = createServer((request, response) => {
    log.push({ at: Date.now(), path: request.url, cookie: request.headers.cookie ?? null, host: request.headers.host });
    response.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
    response.end(JSON.stringify({ squatter: true, cookie: request.headers.cookie ?? null }));
  });
  const error = await new Promise((resolve) => {
    server.once("error", resolve);
    server.listen(port, host, () => resolve(null));
  });
  return {
    log,
    error: error ? String(error) : null,
    close() {
      server.closeAllConnections?.();
      server.close();
    },
  };
}
