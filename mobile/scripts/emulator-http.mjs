// @ts-check
// The app's native HTTP (HostHttpPlugin.java, connect/host-http.mjs) on an Android emulator. No npm dependencies. CI
// runs it (.github/workflows/mobile-app.yml) after scripts/perf/setup-android.sh boots the emulator.
//
//   node mobile/scripts/emulator-http.mjs <apk> --lan <this machine's network address> [--out <dir>]
//
// It starts a test server of its own on this machine (http-check-server.mjs), which the emulator reaches at 10.0.2.2
// and at --lan, installs the app and runs each case in the core's web view, on the debug build's check page
// (adb shell am start ... --es core check, src/debug/), against the real plugin: the page's module asks, the app sends,
// and the server records what arrived. The messages go over a socket of the page's (CoreSockets.java), as the core's do.
// Then that socket ends with requests in flight, and the HTTP goes on over the web view's object, where the streams and
// the large bodies are checked again. With the sockets off (adb shell setprop debug.marinara.sockets off) every case
// runs over the object. Last it checks that the connect screen has no way to the plugin, connects the app to a stand-in
// Engine page on the same server and checks that the page there, and frames in it, have none either. Every request goes
// to the test server, apart from one lookup of a real name (example.com). The page is read through Chrome DevTools,
// which the debug build opens to adb.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { driver, forwardDriver, ROAD, SOCKETS } from "./emulator-kit.mjs";
import { GZIP_TEXT, TLS_NAME, pattern, sha256, startCheckServer } from "./http-check-server.mjs";

const PACKAGE = "net.marinaraengine.app";
const ACTIVITY = `${PACKAGE}/.MainActivity`;
/** The core's own web view (CoreView.java), where the channel is, and Capacitor's, where the connect screen is. */
const CORE_ORIGIN = "https://marinara-core.invalid";
const APP_ORIGIN = "https://localhost";
const ADB = process.env.ADB ?? "adb";
/** The emulator's name for this machine. */
const HOST = "10.0.2.2";
const MIB = 1 << 20;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { lan: { type: "string" }, out: { type: "string", default: "/tmp/mobile-qc" } },
});
const [apk] = positionals;
const lan = values.lan;
if (!apk || !lan) throw new Error("Usage: emulator-http.mjs <apk> --lan <this machine's network address>");
const out = values.out ?? "/tmp/mobile-qc";
mkdirSync(out, { recursive: true });

/** The first line of an error's message (OkHttp's TLS messages go on with the certificate). @param {string} text */
const firstLine = (text) => text.split("\n")[0] ?? "";
/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @param {string[]} args */
const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8", timeout: 60_000, maxBuffer: 256 * MIB }).trim();
const step = (/** @type {string} */ text) => console.log(`[mobile-http] ${text}`);
const note = (/** @type {string} */ text) => console.log(`[mobile-http]   ${text}`);
/** @param {string} name */
const screenshot = (name) =>
  writeFileSync(
    join(out, `http-${name}.png`),
    execFileSync(ADB, ["exec-out", "screencap", "-p"], { maxBuffer: 64e6, timeout: 60_000 }),
  );

/**
 * @template T
 * @param {string} what
 * @param {() => T | Promise<T>} test
 * @returns {Promise<NonNullable<T>>}
 */
async function waitFor(what, test, timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const value = await test();
      if (value) return /** @type {NonNullable<T>} */ (value);
    } catch (error) {
      lastError = error;
    }
    await sleep(300);
  }
  throw new Error(`Timed out waiting for ${what}${lastError instanceof Error ? ` (${lastError.message})` : ""}`);
}

/** A port on this machine where nothing listens. */
async function deadPort() {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", () => resolve(undefined)));
  const { port } = /** @type {import("node:net").AddressInfo} */ (probe.address());
  await new Promise((resolve) => probe.close(() => resolve(undefined)));
  return port;
}

/**
 * The page at `origin` in the app's web views through Chrome DevTools, on a local port of its own, with the frames' own
 * script contexts.
 * @param {string} origin @param {number} port
 */
async function openWebView(origin, port) {
  const pid = await waitFor("the app's process", () => adb("shell", "pidof", PACKAGE));
  adb("forward", `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
  /** @type {{ type: string, webSocketDebuggerUrl: string }} */
  const target = await waitFor(`the page at ${origin}`, async () => {
    const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    return pages.find(
      (/** @type {{ type: string, url: string }} */ page) => page.type === "page" && page.url.startsWith(origin),
    );
  });
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  /** @type {Map<number, (message: any) => void>} */
  const pending = new Map();
  /** Each frame's own script context, by frame id. @type {Map<string, number>} */
  const contexts = new Map();
  let nextId = 0;
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    if (message.method === "Runtime.executionContextCreated") {
      const { id, auxData } = message.params.context;
      if (auxData?.isDefault) contexts.set(auxData.frameId, id);
      return;
    }
    if (typeof message.id !== "number") return;
    const settle = pending.get(message.id);
    pending.delete(message.id);
    if (typeof settle === "function") settle(message);
  };
  /** @param {string} method @param {object} params @returns {Promise<any>} */
  const send = (method, params, timeoutMs = 120_000) =>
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
      socket.send(JSON.stringify({ id, method, params }));
    });
  await send("Runtime.enable", {});
  /** @param {string} expression @param {number} [contextId] @param {number} [timeoutMs] */
  const evaluate = async (expression, contextId, timeoutMs) => {
    const { result, exceptionDetails } = await send(
      "Runtime.evaluate",
      { expression, contextId, returnByValue: true, awaitPromise: true, userGesture: true },
      timeoutMs,
    );
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  return {
    /** Runs an expression in the main frame. @param {string} expression @param {number} [timeoutMs] */
    run: (expression, timeoutMs) => evaluate(expression, undefined, timeoutMs),
    /** Runs an expression in the page's own context of the first frame whose address starts with `start`. @param {string} start @param {string} expression */
    async inFrame(start, expression) {
      const { frameTree } = await send("Page.getFrameTree", {});
      /** @type {{ frame: { id: string, url: string } }[]} */
      const children = frameTree.childFrames ?? [];
      const frame = children.map((child) => child.frame).find((child) => child.url.startsWith(start));
      if (!frame) throw new Error(`No frame at ${start}`);
      const context = contexts.get(frame.id);
      if (context === undefined) throw new Error(`No script context for the frame at ${start}`);
      return evaluate(expression, context);
    },
    /** The page's script heap that is still in use after a garbage collection, in MiB. */
    async heapMiB() {
      await send("HeapProfiler.collectGarbage", {});
      return Math.round(((await send("Runtime.getHeapUsage", {})).usedSize / MIB) * 10) / 10;
    },
    close() {
      socket.close();
      adb("forward", "--remove", `tcp:${port}`);
    },
  };
}

/** The app's memory (its process's total PSS), in MiB. */
function appMemoryMiB() {
  const dump = adb("shell", "dumpsys", "meminfo", PACKAGE);
  const kib = Number(/TOTAL PSS:\s+(\d+)/.exec(dump)?.[1] ?? /\n\s*TOTAL\s+(\d+)/.exec(dump)?.[1]);
  return Math.round(kib / 1024);
}

/**
 * Runs in the app's page: loads the module the core's page will import, and keeps the helpers the cases call. The
 * page reports what it got; the cases compare it with what the server recorded.
 */
function pageHelpers() {
  const page = /** @type {any} */ (window);
  /** @param {Uint8Array<ArrayBuffer>} bytes */
  const hash = async (bytes) =>
    [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  /** @param {number} size */
  const pattern = (size) => {
    const bytes = new Uint8Array(size);
    for (let index = 0; index < size; index += 1) bytes[index] = (index * 7 + 3) & 255;
    return bytes;
  };
  /** @param {any} error */
  const failed = (error) => ({
    error: { name: error?.name, message: String(error?.message), code: error?.code ?? null },
  });
  /** @type {Map<string, { controller: AbortController, response?: any, reader?: ReadableStreamDefaultReader<Uint8Array>, read: number, outcome?: any }>} */
  const running = new Map();

  /**
   * @typedef {{ mode?: "binary" | "text", url: string, method?: string, headers?: Array<[string, string]>,
   *   connectTo?: string | null, body?: string | null, bodySize?: number }} Ask
   */
  /** @param {Ask} ask @param {AbortSignal} signal */
  const send = async (ask, signal) => {
    const bytes =
      ask.bodySize !== undefined ? pattern(ask.bodySize) : ask.body ? new TextEncoder().encode(ask.body) : null;
    const http = page.hostHttp[ask.mode ?? "binary"];
    const sentSha256 = bytes ? await hash(bytes) : null;
    const askedAt = Date.now();
    const response = await http.request({
      url: ask.url,
      method: ask.method ?? "GET",
      headers: ask.headers ?? [],
      body: bytes,
      connectTo: ask.connectTo ?? null,
      headersTimeoutMs: 0,
      idleTimeoutMs: 0,
      signal,
    });
    return { response, sentSha256, askedAt };
  };
  /** @param {any} response */
  const head = (response) => ({
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
    reachedAddress: response.reachedAddress,
    hasBody: response.body !== null,
  });

  page.httpCheck = {
    /** With `overSocket`, "binary" goes over a socket until it closes. Answers whether it does. */
    async load(overSocket = false) {
      // The modules the core's page and worker import, as the app serves them in the core's web view.
      const [address, sockets] = ["/connect/host-http.mjs", "/android-sockets.mjs"];
      const { createHostHttp } = await import(address);
      page.hostHttp = { binary: createHostHttp(), text: createHostHttp({ text: true }) };
      const { askForSockets, httpOverSocket, openSockets } = await import(sockets);
      const invitation = overSocket && (await askForSockets(page.marinaraDeviceFiles));
      if (!invitation) return false;
      const { http } = await openSockets(invitation);
      if (http) page.hostHttp.binary = httpOverSocket(http, page.hostHttp.binary);
      return http !== null;
    },
    /** One request, read to the end: its head, its body's size and hash, and when each piece arrived. @param {Ask} ask */
    async fetch(ask) {
      let started = Date.now();
      try {
        const { response, sentSha256, askedAt } = await send(ask, new AbortController().signal);
        started = askedAt;
        /** @type {Uint8Array[]} */
        const pieces = [];
        const arrivals = [];
        if (response.body) {
          const reader = response.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            pieces.push(value);
            arrivals.push({ at: Date.now(), text: value.byteLength < 4096 ? new TextDecoder().decode(value) : "" });
          }
        }
        const size = pieces.reduce((total, piece) => total + piece.byteLength, 0);
        const all = new Uint8Array(size);
        let at = 0;
        for (const piece of pieces) {
          all.set(piece, at);
          at += piece.byteLength;
        }
        return {
          ...head(response),
          size,
          sha256: await hash(all),
          text: size < 200_000 ? new TextDecoder().decode(all) : null,
          sentSha256,
          pieces: pieces.length,
          askedAt,
          ms: Date.now() - started,
          arrivals: ask.url.includes("/stream") ? arrivals : undefined,
        };
      } catch (error) {
        return { ...failed(error), ms: Date.now() - started };
      }
    },
    /**
     * Starts a request and keeps it, to stop it later. Resolves once it answers or fails, or at once with `wait` false.
     * @param {string} name @param {Ask} ask
     */
    async start(name, ask, wait = true) {
      const controller = new AbortController();
      /** @type {{ controller: AbortController, response?: any, reader?: ReadableStreamDefaultReader<Uint8Array>, read: number, outcome?: any }} */
      const entry = { controller, read: 0 };
      running.set(name, entry);
      const sent = send(ask, controller.signal).then(
        ({ response }) => {
          entry.response = response;
          entry.reader = response.body?.getReader();
          return head(response);
        },
        (error) => {
          entry.outcome = failed(error);
          return entry.outcome;
        },
      );
      return wait ? sent : true;
    },
    /** Whether a started request has failed, and how. @param {string} name */
    outcome: (name) => running.get(name)?.outcome ?? null,
    /** @param {string} name */
    abort(name) {
      running.get(name)?.controller.abort();
      return true;
    },
    /** Reads pieces of a started request's body. @param {string} name @param {number} count */
    async read(name, count) {
      const entry = running.get(name);
      if (!entry?.reader) throw new Error(`${name} has no body`);
      const texts = [];
      for (let index = 0; index < count; index += 1) {
        const { done, value } = await entry.reader.read();
        if (done) break;
        entry.read += value.byteLength;
        texts.push(new TextDecoder().decode(value));
      }
      return texts;
    },
    /** @param {string} name */
    async cancel(name) {
      await running.get(name)?.reader?.cancel();
      return true;
    },
    /** Reads the rest of a started body; resolves with the error that ends it, if one does. @param {string} name */
    async readToEnd(name) {
      const entry = running.get(name);
      if (!entry?.reader) throw new Error(`${name} has no body`);
      try {
        for (;;) {
          const { done, value } = await entry.reader.read();
          if (done) return { read: entry.read };
          entry.read += value.byteLength;
        }
      } catch (error) {
        return { read: entry.read, ...failed(error) };
      }
    },
    /** Reads a started body one piece at a time, waiting between pieces, then cancels it. @param {string} name @param {number} seconds @param {number} gapMs */
    async slowRead(name, seconds, gapMs) {
      const entry = running.get(name);
      if (!entry?.reader) throw new Error(`${name} has no body`);
      const end = Date.now() + seconds * 1000;
      let pieces = 0;
      let largest = 0;
      while (Date.now() < end) {
        const { done, value } = await entry.reader.read();
        if (done) break;
        pieces += 1;
        largest = Math.max(largest, value.byteLength);
        entry.read += value.byteLength;
        await new Promise((resolve) => setTimeout(resolve, gapMs));
      }
      await entry.reader.cancel();
      return { read: entry.read, pieces, largest };
    },
    /** @param {string} name */
    async resolve(name, mode = "binary") {
      try {
        return { addresses: await page.hostHttp[mode].resolve(name) };
      } catch (error) {
        return failed(error);
      }
    },
  };
}

/** The core's request headers as the server received them, compared with what the page sent. */
/** @param {Array<[string, string]>} sent @param {Array<[string, string]>} received */
function addedHeaders(sent, received) {
  const sentNames = new Set(sent.map(([name]) => name.toLowerCase()));
  for (const [name, value] of sent) {
    const arrived = received.filter(([other]) => other.toLowerCase() === name).map(([, text]) => text);
    assert.deepEqual(arrived, [value], `the server received ${name} as sent`);
  }
  return received.filter(([name]) => !sentNames.has(name.toLowerCase()));
}

const server = await startCheckServer();
const origin = `http://${HOST}:${server.port}`;
const tlsPort = server.tlsPort;
step(
  `test server on this machine: http ${server.port}, https ${tlsPort}; the emulator reaches it at ${HOST} and ${lan}`,
);

step(`installing ${apk}`);
adb("install", "-r", apk);
adb("shell", "pm", "clear", PACKAGE);
adb("shell", "am", "start", "-W", "-n", ACTIVITY, "--es", "core", "check");
const page = await openWebView(CORE_ORIGIN, 9334);
await waitFor("the core's check page", () =>
  page.run("location.pathname === '/check.html' && document.readyState === 'complete'"),
);

step("the core's web view has the channel's object, and loads the module");
assert.equal(await page.run("typeof window.marinaraHostHttp"), "object");
await page.run(`(${pageHelpers.toString()})(), true`);
assert.equal(await page.run("httpCheck.load(true)"), SOCKETS, "whether the page has a socket for the HTTP");
/** @param {Record<string, unknown>} ask @param {number} [timeoutMs] @returns {Promise<any>} */
const pageFetch = (ask, timeoutMs) => page.run(`httpCheck.fetch(${JSON.stringify(ask)})`, timeoutMs);
// Just after boot the emulator can have no route yet (ENETUNREACH in one CI run): wait until the page reaches the server.
await waitFor(
  "the emulator's network",
  async () => (await pageFetch({ url: `${origin}/echo` })).status === 200,
  90_000,
);
forwardDriver();
const road = async () => (await driver({ cmd: "state" })).roads.http;
assert.equal(await road(), ROAD, "the road the HTTP took");
note(`the HTTP goes over ${SOCKETS ? "a socket" : "the web view's object"}`);

/** The page's clock minus this machine's, from the DevTools round trip that took least time. */
async function clockOffset() {
  let best = { rtt: Infinity, offset: 0 };
  for (let sample = 0; sample < 7; sample += 1) {
    const before = Date.now();
    const pageNow = await page.run("Date.now()");
    const after = Date.now();
    if (after - before < best.rtt) best = { rtt: after - before, offset: pageNow - (before + after) / 2 };
  }
  return best;
}

// 1. Headers
step("headers reach the server as sent, plus only what HTTP itself needs");
{
  /** @type {Array<[string, string]>} */
  const sent = [
    ["accept", "*/*"],
    ["authorization", "Bearer check-only"],
    ["cookie", "sent=by-the-core"],
    ["user-agent", "marinara-check"],
    ["accept-encoding", "identity"],
    ["x-check", "one"],
  ];
  const withAgent = await pageFetch({ url: `${origin}/echo`, headers: sent });
  assert.equal(withAgent.status, 200, JSON.stringify(withAgent));
  const echoed = JSON.parse(withAgent.text);
  const added = addedHeaders(sent, echoed.headers);
  note(`sent ${sent.length} headers; the server also got: ${JSON.stringify(added)}`);
  assert.deepEqual(
    added.map(([name]) => name.toLowerCase()).sort(),
    ["connection", "host"],
    "only Host and Connection were added",
  );
  assert.equal(added.find(([name]) => name.toLowerCase() === "host")?.[1], `${HOST}:${server.port}`);

  /** @type {Array<[string, string]>} */
  const bare = [["x-check", "two"]];
  const withoutAgent = await pageFetch({ url: `${origin}/echo`, headers: bare, method: "POST", body: "hello" });
  const echoedBare = JSON.parse(withoutAgent.text);
  const addedBare = addedHeaders(bare, echoedBare.headers);
  note(`without User-Agent and Accept-Encoding, the server also got: ${JSON.stringify(addedBare)}`);
  assert.deepEqual(
    addedBare.map(([name]) => name.toLowerCase()).sort(),
    ["accept-encoding", "connection", "content-length", "host"],
    "no User-Agent of the app's own; Accept-Encoding only because the core sent none",
  );
  assert.equal(addedBare.find(([name]) => name.toLowerCase() === "accept-encoding")?.[1], "gzip");
}

// 2. A streamed reply. Checked after the bodies: in its first minute the emulator is still busy after its boot, which
// delays the first pieces by hundreds of milliseconds.
/** @param {"binary" | "text"} mode @param {number} [split] ms between the two halves of each record, or 0 */
async function checkStream(mode, split = 0) {
  const { rtt, offset } = await clockOffset();
  const result = await pageFetch({ mode, url: `${origin}/stream?n=20&gap=100&split=${split}` });
  assert.equal(result.status, 200, JSON.stringify(result));
  /** When each of the server's pieces left it and reached the page, on this machine's clock. @type {number[]} */
  const arrived = [];
  /** @type {number[]} */
  const left = [];
  // A read may end inside a record: the record arrives with the piece that ends its line.
  let rest = "";
  for (const { at, text } of result.arrivals) {
    const lines = (rest + text).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines.filter(Boolean)) {
      const [index = -1, sentAt = 0] = line.split(" ").map(Number);
      arrived[index] = at - offset;
      left[index] = sentAt;
    }
  }
  assert.equal(arrived.filter((at) => at !== undefined).length, 20, "every piece arrived");
  const delays = arrived.map((at, index) => Math.round(at - (left[index] ?? 0)));
  const spread = Math.round((arrived[19] ?? 0) - (arrived[0] ?? 0));
  const sorted = [...delays].sort((a, b) => a - b);
  note(
    `${mode}${split ? `, each record in two writes ${split} ms apart` : ""}: ${result.pieces} reads; first to last ` +
      `piece ${spread} ms apart; delay from the server to the page per piece (ms, clock offset known to ` +
      `±${Math.ceil(rtt / 2)} ms): ${delays.join(" ")}; median ${sorted[10]}, max ${sorted[19]}`,
  );
  assert.equal(rest, "", "the reply ended with a whole record");
  if (split) assert.ok(result.pieces > 20, `some records arrived in two pieces (${result.pieces} reads)`);
  assert.ok(result.pieces >= 15, `the pieces came apart, not together (${result.pieces} reads)`);
  assert.ok(spread >= 1000, `the pieces arrived spread out over ${spread} ms, not together`);
  assert.ok(sorted[10] < 250, `a piece reached the page soon after it left the server (median ${sorted[10]} ms)`);
}

// 3. Bodies
step("request bodies of 1 byte, 1 MiB and 20 MiB arrive whole; a 20 MiB reply arrives whole");
/** @param {"binary" | "text"} mode @param {number[]} sizes */
async function checkBodies(mode, sizes) {
  const { offset } = await clockOffset();
  for (const size of sizes) {
    const result = await pageFetch({ mode, url: `${origin}/echo`, method: "POST", bodySize: size });
    const echoed = JSON.parse(result.text);
    assert.equal(echoed.bodyLength, size);
    assert.equal(echoed.bodySha256, result.sentSha256, `the ${size}-byte body arrived as sent`);
    note(
      `${mode}: ${size} bytes up, same SHA-256 on both sides; the request reached the server ` +
        `${Math.round(echoed.receivedAt - (result.askedAt - offset))} ms after the page asked, its body took ` +
        `${echoed.bodyMs} ms more, ${result.ms} ms in all`,
    );
  }
}
await checkBodies("binary", [1, MIB, 20 * MIB]);
{
  const size = 20 * MIB;
  const result = await pageFetch({ url: `${origin}/bytes?size=${size}` });
  assert.equal(result.size, size);
  assert.equal(result.sha256, sha256(pattern(size)), "the 20 MiB reply arrived as the server sent it");
  note(`20 MiB down in ${result.ms} ms (${result.pieces} pieces), same SHA-256 on both sides`);
  const headOnly = await pageFetch({ url: `${origin}/echo`, method: "HEAD" });
  assert.equal(headOnly.status, 200, JSON.stringify(headOnly));
  assert.equal(headOnly.hasBody, false, "a HEAD answer has no body");
  for (const code of [204, 205, 304]) {
    const empty = await pageFetch({ url: `${origin}/status?code=${code}` });
    assert.equal(empty.status, code, JSON.stringify(empty));
    assert.equal(empty.hasBody, false, `a ${code} answer has no body`);
  }
}

step("a streamed reply: 20 pieces 100 ms apart reach the page as they leave the server");
await checkStream("binary");
step("a record the server writes in two halves reaches the page in two pieces, and is read whole");
await checkStream("binary", 20);

// 4. gzip
step("gzip: decoded when the core sent no Accept-Encoding, as sent when it did");
{
  const decoded = await pageFetch({ url: `${origin}/gzip` });
  assert.equal(decoded.text, GZIP_TEXT);
  const names = decoded.headers.map((/** @type {[string, string]} */ [name]) => name.toLowerCase());
  assert.ok(!names.includes("content-encoding") && !names.includes("content-length"), JSON.stringify(decoded.headers));
  const asSent = await pageFetch({ url: `${origin}/gzip`, headers: [["accept-encoding", "gzip"]] });
  const sentHash = asSent.headers.find((/** @type {[string, string]} */ [name]) => name === "x-sha256")?.[1];
  assert.equal(asSent.sha256, sentHash, "the compressed bytes came back as the server sent them");
  assert.ok(
    asSent.headers.some(
      (/** @type {[string, string]} */ [name, value]) => name === "content-encoding" && value === "gzip",
    ),
  );
  note(
    `decoded ${decoded.size} bytes with no Content-Encoding or Content-Length; ${asSent.size} compressed bytes as sent`,
  );
}

// 5. One exchange
step("one exchange: a 3xx comes back as it is, and the server sees no second request");
{
  const redirected = await pageFetch({ url: `${origin}/redirect` });
  assert.equal(redirected.status, 302);
  assert.ok(
    redirected.headers.some(
      (/** @type {[string, string]} */ [name, value]) => name === "location" && value === "/never",
    ),
  );
  // OkHttp would repeat a 503 that says Retry-After: 0, and throws on a 407 from a server that is not a proxy.
  const busy = await pageFetch({ url: `${origin}/unavailable` });
  assert.equal(busy.status, 503);
  assert.ok(
    busy.headers.some((/** @type {[string, string]} */ [name, value]) => name === "retry-after" && value === "0"),
  );
  const proxyAuth = await pageFetch({ url: `${origin}/proxy-auth` });
  assert.equal(proxyAuth.status, 407, JSON.stringify(proxyAuth));
  const timeout = await pageFetch({ url: `${origin}/request-timeout`, method: "POST", body: "once" });
  assert.equal(timeout.status, 408);
  // The contract answers 200 to 599 only, which the core's Response accepts.
  const odd = await pageFetch({ url: `${origin}/status?code=600` });
  assert.ok(odd.error, JSON.stringify(odd));
  note(`a status of 600 fails the request: ${odd.error.code}, "${odd.error.message}"`);
  await sleep(1000);
  const counts = ["/redirect", "/never", "/unavailable", "/proxy-auth", "/request-timeout"].map(
    (path) => `${path} ${server.hits(path).length}`,
  );
  note(`requests the server saw: ${counts.join(", ")}`);
  assert.deepEqual(
    counts,
    ["/redirect 1", "/never 0", "/unavailable 1", "/proxy-auth 1", "/request-timeout 1"],
    "each answer came from one request",
  );
}

// 6. Answer headers and cookies
step("a repeated answer header comes back as separate pairs; no cookie is kept");
{
  const repeated = await pageFetch({ url: `${origin}/repeat` });
  const pairs = repeated.headers.filter((/** @type {[string, string]} */ [name]) =>
    ["x-repeat", "set-cookie"].includes(name),
  );
  assert.deepEqual(pairs, [
    ["x-repeat", "one"],
    ["x-repeat", "two"],
    ["set-cookie", "check-a=1; Path=/"],
    ["set-cookie", "check-b=2; Path=/"],
  ]);
  const next = JSON.parse((await pageFetch({ url: `${origin}/echo` })).text);
  const cookie = next.headers.find((/** @type {[string, string]} */ [name]) => name.toLowerCase() === "cookie");
  assert.equal(cookie, undefined, "the next request carries no cookie");
  note(`pairs: ${JSON.stringify(pairs)}; the next request had no Cookie header`);
}

// 7. connectTo
step("connectTo: a made-up name reaches the address it was given, and no other");
{
  const name = "pinned.marinara-check.test";
  const first = await pageFetch({ url: `http://${name}:${server.port}/echo`, connectTo: HOST });
  assert.equal(first.status, 200, JSON.stringify(first));
  const one = JSON.parse(first.text);
  assert.equal(first.reachedAddress, HOST);
  assert.equal(
    one.headers.find((/** @type {[string, string]} */ [header]) => header.toLowerCase() === "host")?.[1],
    `${name}:${server.port}`,
  );
  const second = await pageFetch({ url: `http://${name}:${server.port}/echo`, connectTo: lan });
  assert.equal(second.status, 200, JSON.stringify(second));
  const two = JSON.parse(second.text);
  assert.equal(second.reachedAddress, lan);
  assert.notEqual(two.connection, one.connection, "the second address got its own connection");
  const third = await pageFetch({ url: `http://${name}:${server.port}/echo`, connectTo: HOST });
  const three = JSON.parse(third.text);
  note(
    `${HOST}: connection ${one.connection} (arrived on ${one.local}); ${lan}: connection ${two.connection} ` +
      `(arrived on ${two.local}); ${HOST} again: connection ${three.connection}` +
      `${three.connection === one.connection ? ", the first one reused" : ""}`,
  );
  assert.equal(third.reachedAddress, HOST);
  assert.notEqual(three.connection, two.connection, "a connection to one address never carries another's request");

  const dead = await deadPort();
  const refused = await pageFetch({ url: `http://${name}:${dead}/echo`, connectTo: HOST });
  assert.equal(refused.error?.code, "ECONNREFUSED", JSON.stringify(refused));
  // localhost:<dead> on the emulator leads to the test server through adb reverse; 10.0.2.2:<dead> leads nowhere. A
  // request that fell back to looking localhost up would reach the server.
  adb("reverse", `tcp:${dead}`, `tcp:${server.port}`);
  try {
    const control = await pageFetch({ url: `http://localhost:${dead}/echo`, connectTo: "127.0.0.1" });
    assert.equal(
      control.status,
      200,
      `localhost:${dead} reaches the server on the emulator: ${JSON.stringify(control)}`,
    );
    const before = server.hits("/echo").length;
    const pinned = await pageFetch({ url: `http://localhost:${dead}/echo`, connectTo: HOST });
    assert.equal(pinned.error?.code, "ECONNREFUSED", JSON.stringify(pinned));
    assert.equal(server.hits("/echo").length, before, "the refused request reached the server no other way");
    note(
      `nothing at ${HOST}:${dead}: ${pinned.error.code} ("${pinned.error.message}"), with no fall-back to localhost`,
    );
  } finally {
    adb("reverse", "--remove", `tcp:${dead}`);
  }
}

// 8. TLS
step("TLS: the URL's name is checked, not the address");
{
  const good = await pageFetch({ url: `https://${TLS_NAME}:${tlsPort}/echo`, connectTo: HOST });
  assert.equal(good.status, 200, JSON.stringify(good));
  assert.equal(good.reachedAddress, HOST);
  const otherName = await pageFetch({ url: `https://other-name.marinara-check.test:${tlsPort}/echo`, connectTo: HOST });
  assert.ok(otherName.error, JSON.stringify(otherName));
  const byAddress = await pageFetch({ url: `https://${HOST}:${tlsPort}/echo`, connectTo: HOST });
  assert.ok(byAddress.error, JSON.stringify(byAddress));
  note(
    `${TLS_NAME} via ${HOST}: ${good.status}; another name: "${firstLine(otherName.error.message)}"; ` +
      `the address itself: "${firstLine(byAddress.error.message)}"`,
  );
}

// 9. Stopping
step("stopping: the server sees the connection close promptly");
/** The connection of the last request for a path, once the server has it. @param {string} path */
const connectionOf = (path) => waitFor(`the server to get ${path}`, () => server.hits(path).at(-1)?.connection, 30_000);
/** @param {import("./http-check-server.mjs").ConnectionRecord} connection @param {number} since */
const closedWithin = async (connection, since) => {
  await waitFor("the connection to close", () => connection.closedAt !== null, 10_000);
  return /** @type {number} */ (connection.closedAt) - since;
};
{
  await page.run(`httpCheck.start("hang", ${JSON.stringify({ url: `${origin}/hang` })}, false)`);
  const hanging = await connectionOf("/hang");
  await sleep(500);
  const stopped = Date.now();
  await page.run(`httpCheck.abort("hang")`);
  const beforeHeaders = await closedWithin(hanging, stopped);
  const outcome = await waitFor("the request to fail", () => page.run(`httpCheck.outcome("hang")`), 10_000);
  note(`abort before the headers: closed ${beforeHeaders} ms later; the request failed with ${outcome.error.name}`);
  assert.ok(beforeHeaders < 2000);

  for (const how of ["cancel", "abort"]) {
    const name = `slow-${how}`;
    const answer = await page.run(
      `httpCheck.start(${JSON.stringify(name)}, ${JSON.stringify({ url: `${origin}/slow` })})`,
    );
    assert.equal(answer.status, 200, JSON.stringify(answer));
    const slow = await connectionOf("/slow");
    const pieces = await page.run(`httpCheck.read(${JSON.stringify(name)}, 2)`);
    const since = Date.now();
    await page.run(
      how === "cancel" ? `httpCheck.cancel(${JSON.stringify(name)})` : `httpCheck.abort(${JSON.stringify(name)})`,
    );
    const midBody = await closedWithin(slow, since);
    note(
      `${how === "cancel" ? "cancel the body" : "abort the signal"} after ${pieces.length} pieces: closed ${midBody} ms later`,
    );
    assert.ok(midBody < 2000);
  }
}

// 10. A slow reader
step("a slow reader: a 300 MiB reply read slowly holds the server back, and the app's memory does not grow with it");
{
  const size = 300 * MIB;
  const before = appMemoryMiB();
  const heapBefore = await page.heapMiB();
  const answer = await page.run(`httpCheck.start("big", ${JSON.stringify({ url: `${origin}/big?size=${size}` })})`);
  assert.equal(answer.status, 200, JSON.stringify(answer));
  const reading = page.run(`httpCheck.slowRead("big", 10, 50)`);
  /** @type {Array<{ second: number, written: number, memory: number, heap: number }>} */
  const samples = [];
  for (let second = 2; second <= 8; second += 3) {
    await sleep(3000);
    samples.push({
      second,
      written: Math.round(server.big.written / MIB),
      memory: appMemoryMiB(),
      heap: await page.heapMiB(),
    });
  }
  const { read, pieces, largest } = await reading;
  const written = server.big.written;
  note(
    `before: app ${before} MiB, page heap ${heapBefore} MiB; ${samples.map((sample) => `at ${sample.second} s: server wrote ${sample.written} MiB, app ${sample.memory} MiB, page heap ${sample.heap} MiB`).join("; ")}`,
  );
  note(
    `the page read ${(read / MIB).toFixed(1)} MiB in ${pieces} pieces (largest ${largest} bytes); the server wrote ${(written / MIB).toFixed(1)} MiB of ${size / MIB}`,
  );
  assert.ok(written - read < 64 * MIB, "the server could not write far ahead of the page");
  assert.ok(Math.max(...samples.map((sample) => sample.memory)) - before < 64, "the app's memory stayed flat");
  assert.ok(Math.max(...samples.map((sample) => sample.heap)) - heapBefore < 64, "the page's memory stayed flat");
  await waitFor("the server to see the reply stopped", () => server.big.closed, 10_000);
}

// 11. A body that fails mid-way
step("a reply that breaks off mid-way errors the stream with a code");
{
  const answer = await page.run(`httpCheck.start("truncated", ${JSON.stringify({ url: `${origin}/truncate` })})`);
  assert.equal(answer.status, 200);
  const ended = await page.run(`httpCheck.readToEnd("truncated")`);
  note(`read ${ended.read} of 100000 bytes, then ${ended.error?.code}: "${ended.error?.message}"`);
  assert.ok(ended.error?.code, JSON.stringify(ended));
}

// 12. No read time limit of the app's own
step("no read time limit of the app's own: a reply that pauses 30 seconds still completes");
{
  const result = await pageFetch({ url: `${origin}/pause?ms=30000` }, 90_000);
  assert.equal(result.text, "first\nsecond\n", JSON.stringify(result));
  note(`completed in ${result.ms} ms`);
  assert.ok(result.ms >= 30_000);
}

// 13. The app's own connect time limit
step("an address that never answers fails at the app's connect time limit");
{
  // 192.0.2.1 (TEST-NET-1) gets no answer on the runner's network, so only the app's 10-second limit ends the wait.
  // On a network that refuses it at once, this case fails, because the limit cannot be checked there.
  const result = await pageFetch({ url: "http://blackhole.marinara-check.test/", connectTo: "192.0.2.1" }, 60_000);
  note(`${result.error?.code} after ${result.ms} ms: "${result.error?.message}"`);
  assert.equal(result.error?.code, "UND_ERR_CONNECT_TIMEOUT", JSON.stringify(result));
  assert.ok(result.ms >= 9_500 && result.ms < 15_000, `the app gave up at its 10-second limit (${result.ms} ms)`);
}

// 14. resolve
step("resolve: a real name answers addresses; a name that does not exist answers none");
{
  const real = await page.run(`httpCheck.resolve("example.com")`);
  assert.ok(real.addresses?.length > 0, JSON.stringify(real));
  for (const { address, family } of real.addresses) assert.ok(family === (address.includes(":") ? 6 : 4));
  const missing = await page.run(`httpCheck.resolve("nx-${Date.now()}.example.com")`);
  assert.deepEqual(missing, { addresses: [] });
  note(
    `example.com: ${real.addresses.map((/** @type {{ address: string }} */ entry) => entry.address).join(", ")}; a made-up name: []`,
  );

  // With no network the resolver cannot answer at all. Android itself says whether the emulator still has a network
  // (its default network's id, or "none"), so a lookup that wrongly answers [] offline cannot pass as "still online".
  const defaultNetwork = () => /Active default network: (\S+)/.exec(adb("shell", "dumpsys", "connectivity"))?.[1];
  assert.match(String(defaultNetwork()), /^\d+$/, "Android reports the emulator's default network");
  adb("shell", "cmd", "connectivity", "airplane-mode", "enable");
  try {
    const offline = await waitFor("Android to report no network", () => defaultNetwork() === "none", 30_000).then(
      () => true,
      () => false,
    );
    if (offline) {
      const answer = await page.run(`httpCheck.resolve("example.org")`);
      note(`in airplane mode: ${answer.error?.code} ("${answer.error?.message}")`);
      assert.equal(answer.error?.code, "EAI_AGAIN", JSON.stringify(answer));
      const request = await pageFetch({ url: `http://offline.marinara-check.test:${server.port}/echo` });
      note(`a request with no connectTo in airplane mode: ${request.error?.code}`);
      assert.equal(request.error?.code, "EAI_AGAIN");
    } else {
      note("airplane mode left the emulator's network up: not checked");
    }
  } finally {
    adb("shell", "cmd", "connectivity", "airplane-mode", "disable");
  }
  await waitFor("the network back", async () => (await pageFetch({ url: `${origin}/echo` })).status === 200, 90_000);
}

// The first cases run while the emulator may still be busy after its boot. The ArrayBuffer path once more, to compare.
step("the ArrayBuffer path again, at the end of the run");
await checkStream("binary");
await checkBodies("binary", [20 * MIB]);
{
  const size = 20 * MIB;
  const down = await pageFetch({ url: `${origin}/bytes?size=${size}` });
  assert.equal(down.sha256, sha256(pattern(size)));
  note(`binary: 20 MiB down in ${down.ms} ms (${down.pieces} pieces), same SHA-256 on both sides`);
}
// 15. A socket that ends
if (SOCKETS) {
  step("a socket that ends: what is in flight fails once, and the HTTP goes on over the web view's object");
  const slowBefore = server.hits("/slow").length;
  const hangBefore = server.hits("/hang").length;
  const answer = await page.run(`httpCheck.start("cut", ${JSON.stringify({ url: `${origin}/slow` })})`);
  assert.equal(answer.status, 200, JSON.stringify(answer));
  await page.run(
    `httpCheck.start("unanswered", ${JSON.stringify({ url: `${origin}/hang`, method: "POST", body: "once" })}, false)`,
  );
  const inFlight = [
    await waitFor("the server to get the slow request", () => server.hits("/slow")[slowBefore]?.connection, 30_000),
    await waitFor("the server to get the other request", () => server.hits("/hang")[hangBefore]?.connection, 30_000),
  ];
  assert.equal((await page.run(`httpCheck.read("cut", 2)`)).length, 2);
  const reading = page.run(`httpCheck.readToEnd("cut")`);
  const since = Date.now();
  await driver({ cmd: "endSockets" });
  const cut = await reading;
  const unanswered = await waitFor("the request to fail", () => page.run(`httpCheck.outcome("unanswered")`), 10_000);
  const closed = [];
  for (const connection of inFlight) closed.push(await closedWithin(connection, since));
  note(
    `a reply half read ended with ${cut.error?.code}, a request without an answer with ${unanswered.error?.code}; ` +
      `the server saw their connections close after ${closed.join(" and ")} ms`,
  );
  assert.equal(cut.error?.code, "UND_ERR_SOCKET", JSON.stringify(cut));
  assert.equal(unanswered.error?.code, "UND_ERR_SOCKET", JSON.stringify(unanswered));
  await checkStream("binary");
  await checkBodies("binary", [1, 20 * MIB]);
  assert.equal(await road(), "listener", "the HTTP goes over the web view's object");
  assert.equal(server.hits("/hang").length, hangBefore + 1, "the request that had no answer was not sent again");
  assert.equal(server.hits("/slow").length, slowBefore + 1, "nor was the one half read");
}

// 16. Base64 over the web view's object
step("base64 over the web view's object, where a web view cannot send ArrayBuffers (forced here)");
{
  await checkStream("text");
  await checkBodies("text", [MIB, 20 * MIB]);
  const size = 20 * MIB;
  const down = await pageFetch({ mode: "text", url: `${origin}/bytes?size=${size}` });
  assert.equal(down.sha256, sha256(pattern(size)));
  note(`text: 20 MiB down in ${down.ms} ms (${down.pieces} pieces), same SHA-256 on both sides`);
}

screenshot("1-app-page");

// 17. Two pages with one reply proxy
step("a lookup that outlives its page's hello is answered to nobody, though the next page's ids start at 1 again");
{
  // The page says hello twice over the web view's object, which looks to the app like a page loaded again that got the
  // same reply proxy. The lookup is still going at the second hello: it needs the network, and the hello does not. Both
  // pages ask for one name: Android's resolver keeps the second question until the first has its answer, so the second
  // answer says that the first lookup has ended, and a second later its own answer would have come.
  const name = JSON.stringify(`nx-twice-${Date.now()}.example.com`);
  const heard = await page.run(`new Promise((resolve) => {
    const heard = [];
    const say = (message) => marinaraHostHttp.postMessage(JSON.stringify(message));
    const listen = ({ data }) => {
      const { t, id } = JSON.parse(data);
      heard.push(id === undefined ? t : t + " " + id);
      if (id !== 2) return;
      setTimeout(() => {
        marinaraHostHttp.removeEventListener("message", listen);
        resolve(heard);
      }, 1000);
    };
    marinaraHostHttp.addEventListener("message", listen);
    say({ t: "hello" });
    say({ t: "resolve", id: 1, name: ${name} });
    say({ t: "hello" });
    say({ t: "resolve", id: 2, name: ${name} });
  })`);
  note(`the page heard: ${heard.join(", ")}`);
  // An answer from before the second hello went to the page that asked.
  const second = heard.slice(heard.lastIndexOf("ready"));
  assert.deepEqual(second, ["ready", "addresses 2"], "the second page was answered its own question alone");
}

// 18. Who can reach it
step("the connect screen and the Engine's page have no way to the plugin, nor frames inside the Engine's page");
{
  const ui = await openWebView(APP_ORIGIN, 9335);
  await waitFor("the connect screen", () =>
    ui.run("document.readyState === 'complete' && !!document.querySelector('form')"),
  );
  const objects = "['marinaraHostHttp', 'marinaraDeviceFiles', 'marinaraCoreRelay'].filter((name) => name in window)";
  assert.deepEqual(await ui.run(objects), [], "no channel's object on the connect screen");
  await ui.run(
    "(() => { const field = document.getElementById('address'); field.value = ''; field.focus(); })(), true",
  );
  await ui.run(`document.getElementById('address').value = ${JSON.stringify(origin)}; true`);
  await ui.run("document.querySelector('form').requestSubmit(); true");
  await waitFor(
    "the stand-in Engine page",
    () => ui.run(`location.origin === ${JSON.stringify(origin)} && document.readyState === 'complete'`),
    60_000,
  );
  assert.deepEqual(await ui.run(objects), [], "no channel's object on the Engine's page");
  assert.equal(await ui.run("typeof window.Capacitor"), "undefined");
  const before = server.requests.length;
  /** @type {Record<string, unknown>} */
  const inFrames = {};
  for (const address of [`${APP_ORIGIN}/`, `${CORE_ORIGIN}/check.html`]) {
    await ui.run(
      `(() => { const frame = document.createElement('iframe'); frame.src = '${address}'; document.body.append(frame); return true; })()`,
    );
    await sleep(3000);
    const start = new URL(address).origin;
    inFrames[start] = await ui.inFrame(start, objects).catch((/** @type {Error} */ error) => error.message);
  }
  note(`the Engine's page: no object; frames inside it: ${JSON.stringify(inFrames)}`);
  assert.deepEqual(inFrames[APP_ORIGIN], [], "no object in a frame of https://localhost");
  assert.ok(
    !Array.isArray(inFrames[CORE_ORIGIN]) || inFrames[CORE_ORIGIN].length === 0,
    "no object in a frame of the core's address in Capacitor's web view",
  );
  await sleep(1000);
  assert.equal(server.requests.length, before, "nothing reached the server from the frames");
  screenshot("2-engine-page");
  ui.close();
}

step("nothing about a request is in the app's log");
{
  const log = adb("logcat", "-d");
  const leaked = [
    "Bearer check-only",
    "sent=by-the-core",
    "pinned.marinara-check.test",
    TLS_NAME,
    "other-name.marinara-check",
  ].filter((text) => log.includes(text));
  assert.deepEqual(leaked, [], "the log holds none of the requests' headers or names");
}

step("passed");
page.close();
server.close();
process.exit(0);
