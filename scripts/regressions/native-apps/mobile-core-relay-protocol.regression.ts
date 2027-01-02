// The protocol between an app's relay and the core's page (mobile/core/relay-protocol.mjs, #11270), with the relay
// played here over an in-memory port and a stand-in core, no browser:
// - the page speaks first, and a relay of another version is refused with both versions named, until one that matches
//   says hello;
// - a request that arrives before the core is ready waits for it, and its body travels in pieces only as the core
//   reads them; the headers reach the core as pairs, and the answer's leave as pairs, Set-Cookie apart;
// - an answer the relay reads slowly waits in the core: the page reads the core's answer only as the relay asks;
// - the relay's cancel aborts the core's request before and after the head, and a page whose port goes away aborts
//   what was in flight; an answer that breaks off reaches the relay as an error;
// - a body larger than the page takes is refused 413 before any of it travels when its length is known, and as soon as
//   it passes the limit when not; the form a profile's ZIP goes up in is not, and any other form is;
// - a body longer than its Content-Length, a text piece that is not base64 and a header that is not a pair end their
//   exchange with an error, and the core sees its client go;
// - a piece of a body the page did not ask for ends its exchange, the core's read of the body failing, and the page
//   goes on answering a relay that sends only what was asked for;
// - a core that fails to start answers every waiting and later request 503 with why;
// - a flush the relay asks for, and one the page makes itself, report what the storage refused;
// - a flush with `close` closes the core once its saves are written, with the requests in flight ended first, and not
//   when the storage refused them;
// - for such a flush, and no other, the page says that it has begun and that its saves are written, before the core's own
//   closing has ended, and nothing while the core still starts;
// - a relay that cannot send ArrayBuffers gets and sends base64 pieces;
// - the core's page opens the data folder where the core reads DATA_DIR, a blank or relative one included;
// - what the core has already written goes out joined, at most 64 KiB a piece, one piece a credit and in order, and a
//   write the page waited for leaves at once, on its own, within the task that wrote it;
// - the page and the core's worker (core-hop.mjs), in a worker thread here: the relay's pieces, the files' bytes and the
//   HTTP's bodies cross both ways transferred, each sender's buffer left detached, and errors keep their code;
// - a worker that does not load, fails to start the core or dies later, or that the web view refuses to make at once:
//   the page reports failed with why, ends what was in flight, aborts the app's HTTP requests the worker had open and
//   cancels their bodies, and answers every later request 503;
// - the core's worker starts the core only under the page's content security policy;
// - a web view below the floor (scripts/web-core-features.json) is refused with one plain line that says what to do,
//   and a core bundle that does not load says the same, then what the engine said;
// - the Android app's embedder (mobile/core/android-embedder.mjs) takes the web view's three objects off the page,
//   gives the relay's to the page as its port, the files' to the files and the HTTP's to host-http.mjs before it goes,
//   and passes the app's answer about its sockets to the worker;
// - the worker's sockets on Android (mobile/core/android-sockets.mjs): it opens the three before the core starts, with
//   the secret as the first message of each and in no address; one that does not open leaves its channel on the page's
//   path; one that closes moves its channel there, where the relay says hello again, the HTTP's requests have failed and
//   been sent no second time, and the file call it cut off is made again only when the app says that it did not run;
// - the iPhone app's embedder (mobile/core/ios-embedder.mjs) takes the app's two keys off the page and hands over exactly
//   the settings both apps share and the secret for downloaded packages;
// - the iPhone app's port (mobile/core/ios-relay.mjs) keeps the messages' order and their kind, one call at a time, and
//   closes when the app refuses it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { MessagePort, Worker } from "node:worker_threads";
import { countTransfers } from "../../../e2e/web-core-bed/transfers.mjs";
import { hostCoreWorker, serveCoreWorker } from "../../../mobile/core/core-hop.mjs";
import { belowFloor, startCorePage } from "../../../mobile/core/core-page.mjs";
import { checkPolicy, dataFolderOf, startCore } from "../../../mobile/core/core-worker.mjs";
import { openRelay as openIosRelay } from "../../../mobile/core/ios-relay.mjs";
import { FLOOR } from "../../../mobile/core/strings.mjs";
import { PROTOCOL_VERSION, serveCore } from "../../../mobile/core/relay-protocol.mjs";
import { PHONE_PROFILE_JSON_LIMIT_BYTES } from "../../../packages/client/src/lib/phone-app.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";

type Any = any;
type Pair = [string, string];
type Relayed = {
  method: string;
  path: string;
  headers: Pair[];
  body: ReadableStream<Uint8Array> | null;
  signal: AbortSignal;
};
type Answer = { status: number; statusText: string; headers: Pair[]; body: ReadableStream<Uint8Array> | null };
type FromPage = Any & { t: string };

const MiB = 1024 * 1024;
const pause = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

/** A promise and its two ends. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** The core's worker as the web view makes it: where from, and what the page posts to it. */
type MadeWorker = {
  address: string;
  type?: string;
  posted: Any[];
  listeners: Record<string, Array<(event: Any) => void>>;
};
/** Puts the bits of a page that an app's embedder, the core's page and host-http.mjs touch on the global. */
function standInPage() {
  const scope = globalThis as Any;
  const names = ["window", "top", "document", "Worker", "addEventListener"] as const;
  const before = Object.fromEntries(names.map((name) => [name, scope[name]]));
  const policy = "default-src 'none'; script-src 'self'; worker-src 'self'";
  const workers: MadeWorker[] = [];
  scope.Worker = class {
    made: MadeWorker;
    constructor(address: string | URL, options: { type?: string }) {
      const type = options.type;
      // The page's probe for module workers gives an address that does not parse.
      if (String(address) === "http://[") throw new TypeError("Invalid URL");
      this.made = { address: String(address), type, posted: [], listeners: {} };
      workers.push(this.made);
    }
    postMessage(message: unknown) {
      this.made.posted.push(message);
    }
    addEventListener(type: string, listener: (event: Any) => void) {
      (this.made.listeners[type] ??= []).push(listener);
    }
    terminate() {}
  };
  scope.window = scope;
  scope.top = scope;
  scope.addEventListener ??= () => {};
  scope.document = {
    getElementById: () => null,
    querySelector: (selector: string) =>
      selector.includes("Content-Security-Policy") ? { getAttribute: () => policy } : null,
    addEventListener: () => {},
  };
  return { scope, policy, workers, restore: () => Object.assign(scope, before) };
}

/** Bytes that differ from piece to piece, so a piece out of place shows. */
function bytesOf(length: number, seed = 0) {
  const bytes = new Uint8Array(length);
  for (let index = 0; index < length; index += 1) bytes[index] = (index * 31 + seed) & 0xff;
  return bytes;
}

/**
 * The relay's end of the port. What the page sends is kept in order: text parsed, a binary piece as {t:"binary"}.
 * take() waits for the next one a test asks for.
 */
function openRelay() {
  const listeners: Array<(event: { data: unknown }) => void> = [];
  const received: FromPage[] = [];
  const taken = new Set<FromPage>();
  let wake: (() => void) | undefined;
  const port = {
    postMessage(message: string | ArrayBuffer) {
      if (typeof message === "string") received.push(JSON.parse(message));
      else {
        assert.ok(message instanceof ArrayBuffer, "the page sends strings and ArrayBuffers only");
        const view = new DataView(message);
        received.push({ t: "binary", id: view.getUint32(0, true), bytes: new Uint8Array(message.slice(4)) });
      }
      wake?.();
    },
    addEventListener(type: "message" | "close", listener: (event: { data: unknown }) => void) {
      if (type === "message") listeners.push(listener);
    },
  };
  const deliver = (data: unknown) => queueMicrotask(() => listeners.forEach((listener) => listener({ data })));
  const relay = {
    port,
    received,
    send: (message: object) => deliver(JSON.stringify(message)),
    sendBytes(id: number, bytes: Uint8Array) {
      const frame = new Uint8Array(4 + bytes.byteLength);
      new DataView(frame.buffer).setUint32(0, id, true);
      frame.set(bytes, 4);
      deliver(frame.buffer);
    },
    /** The next message the page sent that `match` accepts and no take() had. */
    async take(match: (message: FromPage) => boolean, what: string, ms = 2000): Promise<FromPage> {
      const until = Date.now() + ms;
      for (;;) {
        const found = received.find((message) => !taken.has(message) && match(message));
        if (found) {
          taken.add(found);
          return found;
        }
        const left = until - Date.now();
        if (left <= 0) assert.fail(`The page did not send ${what}; it sent ${JSON.stringify(received.slice(-8))}`);
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, left);
          wake = () => {
            clearTimeout(timer);
            resolve();
          };
        });
      }
    },
    /** Everything the page sent for an exchange. */
    of: (id: number) => received.filter((message) => message.id === id),
    /** Reads an answer whole, asking for `window` pieces at first and one more for each that arrives; `taken` is its head when a test took it. */
    async readAnswer(id: number, window = 16, taken?: FromPage) {
      const head =
        taken ??
        (await relay.take((message) => message.id === id && ["head", "error"].includes(message.t), `head ${id}`));
      if (head.t === "error") return { head, bytes: new Uint8Array(0), pieces: 0 };
      const parts: Uint8Array[] = [];
      if (head.body) {
        relay.send({ t: "pull", id, n: window });
        for (;;) {
          const next = await relay.take(
            (message) => message.id === id && ["binary", "piece", "end", "error"].includes(message.t),
            `the answer of ${id}`,
          );
          if (next.t === "end") break;
          if (next.t === "error") assert.fail(`The answer of ${id} broke off: ${next.message}`);
          parts.push(next.t === "piece" ? Uint8Array.from(Buffer.from(next.data, "base64")) : next.bytes);
          relay.send({ t: "pull", id, n: 1 });
        }
      } else await relay.take((message) => message.id === id && message.t === "end", `the end of ${id}`);
      return { head, bytes: new Uint8Array(Buffer.concat(parts)), pieces: parts.length };
    },
  };
  return relay;
}

/** A stand-in core whose answers come from `answer`; flush() counts its calls and refuses when told to, close() counts. */
function fakeCore(answer: (request: Relayed) => Promise<Answer>) {
  const core = {
    seen: [] as Relayed[],
    flushes: 0,
    closes: 0,
    refuseFlush: undefined as string | undefined,
    // Held back by a case that asks what comes first.
    flushing: Promise.resolve(),
    closing: Promise.resolve(),
    async handleRelayed(request: Relayed) {
      core.seen.push(request);
      return answer(request);
    },
    async flush() {
      core.flushes += 1;
      await core.flushing;
      if (core.refuseFlush) throw new Error(core.refuseFlush);
    },
    async close() {
      core.closes += 1;
      await core.closing;
    },
  };
  return core;
}

const ok = (body: Uint8Array | string | null, headers: Pair[] = []): Answer => ({
  status: 200,
  statusText: "OK",
  headers,
  body: body === null ? null : (new Response(body).body as ReadableStream<Uint8Array>),
});

/** Opens a page on a ready core, the relay's hello answered. */
async function readyPage(
  answer: (request: Relayed) => Promise<Answer>,
  options: { maxBodyBytes?: number; text?: boolean } = {},
) {
  const relay = openRelay();
  const core = fakeCore(answer);
  const served = serveCore(relay.port, { core: Promise.resolve(core), maxBodyBytes: options.maxBodyBytes });
  await relay.take((message) => message.t === "hello", "its hello");
  relay.send({ t: "hello", version: PROTOCOL_VERSION, ...(options.text ? { text: true } : {}) });
  await relay.take((message) => message.t === "state" && message.state === "ready", "ready");
  return { relay, core, served };
}

const HOP = new URL("../../../mobile/core/core-hop.mjs", import.meta.url).href;
const COUNT = new URL("../../../e2e/web-core-bed/transfers.mjs", import.meta.url).href;

/**
 * The core's worker, in a worker thread: the worker's half of core-hop.mjs around a stand-in core that `core` writes,
 * as the body of `async ({ files, http }) => ({ handleRelayed, flush })`. Every ArrayBuffer a port of the worker sends
 * is counted, with how many the sending left detached; GET /counted answers the count.
 */
function coreWorker(core: string) {
  const source = `
    import { parentPort } from "node:worker_threads";
    import { MessagePort } from "node:worker_threads";
    import { serveCoreWorker } from ${JSON.stringify(HOP)};
    import { countTransfers } from ${JSON.stringify(COUNT)};
    const counted = countTransfers(MessagePort.prototype);
    const start = ${core};
    serveCoreWorker(parentPort, async ({ handOver }) => {
      const made = await start(await handOver);
      return {
        flush: async () => undefined,
        async handleRelayed(request) {
          if (request.path !== "/counted") return made.handleRelayed(request);
          const { sent, detached } = counted;
          return { status: 200, statusText: "OK", headers: [], body: new Response(JSON.stringify({ sent, detached })).body };
        },
      };
    });`;
  return new Worker(new URL(`data:text/javascript,${encodeURIComponent(source)}`));
}

/** A worker thread as the page uses a web worker (hop-worker's WorkerLike). */
function asWebWorker(worker: Worker) {
  return {
    postMessage: (message: unknown, transfer?: Transferable[]) => worker.postMessage(message, transfer as never),
    addEventListener(type: "message" | "error" | "messageerror", listener: (event: Any) => void) {
      if (type === "message") worker.on("message", (data) => listener({ data }));
      else if (type === "error") worker.on("error", (error) => listener({ message: error.message }));
      else worker.on("messageerror", (error) => listener({ message: String(error) }));
    },
    terminate: () => void worker.terminate(),
  };
}

/** The page's half (core-hop.mjs) on a relay of this file, as core-page.mjs starts it. */
function hostedPage(worker: Worker, handOver: Any) {
  const relay = openRelay();
  const states: Array<[string, string | undefined]> = [];
  const hosted = hostCoreWorker({
    port: relay.port,
    worker: asWebWorker(worker),
    handOver,
    onState: (state: string, reason?: string) => states.push([state, reason]),
    policy: "",
    whyStopped: (event: { message?: string }, started: boolean) =>
      started ? `The core's worker stopped: ${event.message}` : `The core's worker did not load: ${event.message}`,
  });
  return { relay, states, hosted };
}

/** Waits until `worker` has ended. */
const ended = (worker: Worker) =>
  new Promise<void>((resolve) => {
    if (worker.threadId === -1) resolve();
    else worker.once("exit", () => resolve());
  });

/** Loaded by the cases that use it: it loads host-http.mjs, which takes the page's object as it loads (the embedder's case). */
const androidSockets = () => import("../../../mobile/core/android-sockets.mjs");

await runNamedCases([
  {
    name: "the page speaks first, and refuses a relay of another version with both named until one that matches",
    run: async () => {
      const relay = openRelay();
      const states: Array<[string, string | undefined]> = [];
      const core = fakeCore(async () => ok("{}"));
      serveCore(relay.port, {
        core: Promise.resolve(core),
        onState: (state: string, reason?: string) => states.push([state, reason]),
      });
      assert.deepEqual(relay.received[0], { t: "hello", version: PROTOCOL_VERSION });
      await pause();
      relay.send({ t: "hello", version: PROTOCOL_VERSION + 1 });
      relay.send({ t: "request", id: 1, method: "GET", path: "/api/health", headers: [], body: false });
      await pause(20);
      const [state, reason] = states.at(-1)!;
      assert.equal(state, "failed");
      assert.match(reason!, new RegExp(`version ${PROTOCOL_VERSION + 1} .* speaks ${PROTOCOL_VERSION}`, "u"));
      assert.equal(core.seen.length, 0, "a request of a relay that does not match is not read");
      assert.deepEqual(relay.of(1), []);
      assert.ok(!relay.received.some((message) => message.t === "state"), "nothing is told a relay it cannot read");
      relay.send({ t: "hello", version: PROTOCOL_VERSION });
      assert.equal((await relay.take((message) => message.t === "state", "its state")).state, "ready");
      assert.equal(states.at(-1)![0], "ready");
      relay.send({ t: "request", id: 2, method: "GET", path: "/api/health", headers: [], body: false });
      const { head, bytes } = await relay.readAnswer(2);
      assert.equal(head.status, 200);
      assert.equal(new TextDecoder().decode(bytes), "{}");
    },
  },
  {
    name: "a request waits for the core, its body moves only as the core reads it, and the headers travel as pairs",
    run: async () => {
      const relay = openRelay();
      const starting = deferred<ReturnType<typeof fakeCore>>();
      const readAll = deferred<void>();
      const received: Uint8Array[] = [];
      const core = fakeCore(async (request) => {
        const reader = request.body!.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          received.push(value);
          await pause(5);
        }
        readAll.resolve();
        return ok(String(received.reduce((sum, piece) => sum + piece.byteLength, 0)), [
          ["content-type", "text/plain"],
          ["set-cookie", "a=1; Path=/"],
          ["set-cookie", "b=2; Path=/"],
          ["vary", "origin"],
          ["vary", "accept-encoding"],
        ]);
      });
      serveCore(relay.port, { core: starting.promise });
      await relay.take((message) => message.t === "hello", "its hello");
      relay.send({ t: "hello", version: PROTOCOL_VERSION });
      assert.equal((await relay.take((message) => message.t === "state", "its state")).state, "starting");
      const headers: Pair[] = [
        ["content-type", "application/octet-stream"],
        ["cookie", "a=1"],
        ["cookie", "b=2"],
        ["x-marinara", "one"],
      ];
      relay.send({ t: "request", id: 7, method: "POST", path: "/api/upload?kind=raw", headers, body: true });
      const pieces = Array.from({ length: 6 }, (_, index) => bytesOf(MiB, index));
      let sent = 0;
      let asked = 0;
      // The page asks for a few pieces at once, before the core is ready, and no more until the core reads them.
      asked += (await relay.take((message) => message.id === 7 && message.t === "pull", "a pull")).n;
      assert.ok(asked >= 1 && asked <= 4, `the page asked for ${asked} pieces at first`);
      while (sent < asked) relay.sendBytes(7, pieces[sent++]!);
      await pause(30);
      assert.deepEqual(
        relay.of(7).filter((message) => message.t === "pull").length,
        1,
        "the page asks for no more while the core is not reading",
      );
      assert.equal(core.seen.length, 0, "the core has not started");
      starting.resolve(core);
      while (sent < pieces.length) {
        asked += (await relay.take((message) => message.id === 7 && message.t === "pull", "a pull")).n;
        assert.ok(asked - sent <= 4, `at most 4 pieces asked for and not sent, ${asked - sent} were`);
        while (sent < asked && sent < pieces.length) relay.sendBytes(7, pieces[sent++]!);
      }
      relay.send({ t: "end", id: 7 });
      await readAll.promise;
      const seen = core.seen[0]!;
      assert.equal(seen.method, "POST");
      assert.equal(seen.path, "/api/upload?kind=raw");
      assert.deepEqual(
        seen.headers,
        headers,
        "the headers reach the core as the relay sent them, repeated names apart",
      );
      assert.deepEqual(Buffer.concat(received), Buffer.concat(pieces), "the body arrives whole and in order");
      const { head, bytes } = await relay.readAnswer(7);
      assert.equal(head.status, 200);
      assert.deepEqual(
        head.headers.filter(([name]: Pair) => name === "set-cookie" || name === "vary"),
        [
          ["set-cookie", "a=1; Path=/"],
          ["set-cookie", "b=2; Path=/"],
          ["vary", "origin"],
          ["vary", "accept-encoding"],
        ],
      );
      assert.equal(new TextDecoder().decode(bytes), String(6 * MiB));
    },
  },
  {
    name: "an answer the relay reads slowly waits in the core, and the page holds no more than one read of it",
    run: async () => {
      const READ = 256 * 1024;
      const TOTAL = 40;
      let produced = 0;
      const { relay } = await readyPage(async () => ({
        status: 200,
        statusText: "OK",
        headers: [["content-type", "application/octet-stream"]],
        body: new ReadableStream<Uint8Array>(
          {
            pull(controller) {
              if (produced === TOTAL) return controller.close();
              controller.enqueue(bytesOf(READ, produced));
              produced += 1;
            },
          },
          { highWaterMark: 0 },
        ),
      }));
      relay.send({ t: "request", id: 3, method: "GET", path: "/api/big", headers: [], body: false });
      const head = await relay.take((message) => message.id === 3 && message.t === "head", "the head");
      assert.equal(head.body, true);
      await pause(30);
      assert.equal(produced, 0, "nothing of the answer is read before the relay asks");
      relay.send({ t: "pull", id: 3, n: 2 });
      await relay.take((message) => message.id === 3 && message.t === "binary", "the first piece");
      await relay.take((message) => message.id === 3 && message.t === "binary", "the second piece");
      await pause(30);
      assert.equal(produced, 1, "one read of the core's answer gave both pieces");
      assert.equal(relay.of(3).filter((message) => message.t === "binary").length, 2, "only the pieces asked for");
      relay.send({ t: "stats", id: 99 });
      const stats = await relay.take((message) => message.t === "stats", "its stats");
      assert.deepEqual(
        { open: stats.open, heldBytes: stats.heldBytes },
        { open: 1, heldBytes: READ - 2 * 64 * 1024 },
        "the page holds the rest of that one read",
      );
      assert.ok(stats.peakHeldBytes <= READ, `it never held more than one read (${stats.peakHeldBytes})`);
      const parts = relay.of(3).flatMap((message: FromPage) => (message.t === "binary" ? [message.bytes] : []));
      relay.send({ t: "pull", id: 3, n: 4 });
      for (;;) {
        const next = await relay.take(
          (message) => message.id === 3 && ["binary", "end", "error"].includes(message.t),
          "the rest of the answer",
        );
        if (next.t === "end") break;
        assert.equal(next.t, "binary");
        assert.ok(next.bytes.byteLength <= 64 * 1024, "a piece is at most 64 KiB");
        parts.push(next.bytes);
        relay.send({ t: "pull", id: 3, n: 1 });
      }
      const expected = Buffer.concat(Array.from({ length: TOTAL }, (_, index) => bytesOf(READ, index)));
      assert.deepEqual(Buffer.concat(parts), expected, "the answer arrives whole and in order");
      relay.send({ t: "stats", id: 100 });
      const after = await relay.take((message) => message.t === "stats" && message.id === 100, "its stats");
      assert.deepEqual({ open: after.open, heldBytes: after.heldBytes }, { open: 0, heldBytes: 0 });
    },
  },
  {
    name: "the relay's cancel aborts the core's request before and after the head, and a page that goes away aborts too",
    run: async () => {
      const cancelled: unknown[] = [];
      const { relay, core, served } = await readyPage(async (request) => {
        if (request.path === "/api/wait") {
          await new Promise((_, reject) =>
            request.signal.addEventListener("abort", () => reject(request.signal.reason)),
          );
        }
        return {
          status: 200,
          statusText: "OK",
          headers: [["content-type", "text/event-stream"]],
          body: new ReadableStream<Uint8Array>({
            pull: async (controller) => {
              await pause(5);
              controller.enqueue(new TextEncoder().encode("data: more\n\n"));
            },
            cancel: (why) => void cancelled.push(why),
          }),
        };
      });
      relay.send({ t: "request", id: 1, method: "POST", path: "/api/wait", headers: [], body: false });
      await pause(10);
      relay.send({ t: "cancel", id: 1 });
      await pause(20);
      assert.equal(core.seen[0]!.signal.aborted, true, "a cancel before the head aborts the core's request");
      assert.equal((core.seen[0]!.signal.reason as Error).name, "AbortError");
      assert.deepEqual(relay.of(1), [], "nothing is sent for a cancelled exchange");

      relay.send({ t: "request", id: 2, method: "POST", path: "/api/generate", headers: [], body: false });
      await relay.take((message) => message.id === 2 && message.t === "head", "the head");
      relay.send({ t: "pull", id: 2, n: 3 });
      await relay.take((message) => message.id === 2 && message.t === "binary", "a piece");
      relay.send({ t: "cancel", id: 2 });
      await pause(20);
      assert.equal(core.seen[1]!.signal.aborted, true, "Stop during a generation aborts the core's request");
      assert.equal(cancelled.length, 1, "and stops reading its answer");
      const count = relay.of(2).length;
      relay.send({ t: "pull", id: 2, n: 5 });
      await pause(20);
      assert.equal(relay.of(2).length, count, "and sends nothing more for it");

      relay.send({ t: "request", id: 3, method: "POST", path: "/api/generate", headers: [], body: false });
      await relay.take((message) => message.id === 3 && message.t === "head", "the head");
      served.close("The core's page was closed");
      await pause(10);
      assert.equal(core.seen[2]!.signal.aborted, true, "a page that goes away aborts what was in flight");
      assert.match(String((core.seen[2]!.signal.reason as Error).message), /closed/u);
      assert.equal(cancelled.length, 2);
    },
  },
  {
    name: "an answer that breaks off after its head reaches the relay as an error",
    run: async () => {
      const { relay } = await readyPage(async () => ({
        status: 200,
        statusText: "OK",
        headers: [],
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array([1, 2, 3]));
            controller.error(new Error("The provider hung up"));
          },
        }),
      }));
      relay.send({ t: "request", id: 4, method: "GET", path: "/api/x", headers: [], body: false });
      await relay.take((message) => message.id === 4 && message.t === "head", "the head");
      relay.send({ t: "pull", id: 4, n: 16 });
      const error = await relay.take((message) => message.id === 4 && message.t === "error", "an error");
      assert.equal(error.message, "The provider hung up");
    },
  },
  {
    name: "a body larger than the page takes is refused 413, before it travels when its length is known",
    run: async () => {
      const { relay, core } = await readyPage(
        async (request) => {
          const reader = request.body!.getReader();
          for (;;) if ((await reader.read()).done) break;
          return ok("{}");
        },
        { maxBodyBytes: 2 * MiB },
      );
      relay.send({
        t: "request",
        id: 1,
        method: "POST",
        path: "/api/upload",
        headers: [["content-length", String(3 * MiB)]],
        body: true,
      });
      const declared = await relay.readAnswer(1);
      assert.equal(declared.head.status, 413);
      assert.equal(JSON.parse(new TextDecoder().decode(declared.bytes)).code, "FST_ERR_CTP_BODY_TOO_LARGE");
      assert.ok(!relay.of(1).some((message) => message.t === "pull" && message.n), "no piece was asked for");
      assert.equal(core.seen.length, 0, "the core never saw it");

      relay.send({ t: "request", id: 2, method: "POST", path: "/api/upload", headers: [], body: true });
      let sent = 0;
      let head: FromPage;
      for (;;) {
        head = await relay.take(
          (message) => message.id === 2 && (message.t === "pull" || message.t === "head"),
          "a pull or the head",
        );
        if (head.t === "head") break;
        for (let index = 0; index < head.n; index += 1) relay.sendBytes(2, bytesOf(MiB, sent++));
      }
      const streamed = await relay.readAnswer(2, 16, head);
      assert.equal(streamed.head.status, 413, "an upload of no stated length is refused once it passes the limit");
      assert.match(JSON.parse(new TextDecoder().decode(streamed.bytes)).error, /larger than the 2 MiB/u);
      assert.ok(sent <= 2 + 4, `it stopped asking soon after the limit (${sent} MiB sent)`);
      assert.equal(core.seen[0]!.signal.aborted, true, "the core sees its client go");
    },
  },
  {
    name: "a profile's ZIP larger than the page's limit goes through; any other form or body is refused",
    run: async () => {
      const { relay, core } = await readyPage(
        async (request) => ok(String((await new Response(request.body).arrayBuffer()).byteLength)),
        { maxBodyBytes: 2 * MiB },
      );
      const form = "multipart/form-data; boundary=made-up";
      const route = "/api/backup/import-profile";
      let id = 0;
      /** Uploads 5 MiB, or as much of it as the page asks for. */
      const upload = async (method: string, path: string, type: string, length: boolean) => {
        id += 1;
        const headers: Pair[] = [["Content-Type", type]];
        if (length) headers.push(["content-length", String(5 * MiB)]);
        relay.send({ t: "request", id, method, path, headers, body: true });
        let sent = 0;
        for (;;) {
          const head = await relay.take(
            (message) => message.id === id && (message.t === "pull" || message.t === "head"),
            "a pull or the head",
          );
          if (head.t === "head") {
            const { bytes } = await relay.readAnswer(id, 16, head);
            return { answer: head.status, said: new TextDecoder().decode(bytes), sent };
          }
          for (let index = 0; index < head.n && sent < 5; index += 1) relay.sendBytes(id, bytesOf(MiB, sent++));
          if (sent === 5) relay.send({ t: "end", id });
        }
      };
      for (const path of [route, `${route}?preview=true&keep=1`]) {
        for (const length of [true, false]) {
          const all = { answer: 200, said: String(5 * MiB), sent: 5 };
          assert.deepEqual(await upload("POST", path, form, length), all, `${path}, length known: ${length}`);
        }
      }
      for (const [method, path, type] of [
        ["POST", "/api/import/st-character/batch", form],
        ["POST", `${route}/undo`, form],
        ["PUT", route, form],
        ["POST", route, "application/json"],
      ] as const) {
        const seen = core.seen.length;
        const known = await upload(method, path, type, true);
        assert.deepEqual([known.answer, known.sent], [413, 0], `${method} ${path} (${type}) before any piece`);
        assert.equal(core.seen.length, seen, "the core never saw it");
        const counted = await upload(method, path, type, false);
        assert.equal(counted.answer, 413, `${method} ${path} (${type}) once it passes the limit`);
        assert.match(counted.said, /larger than the 2 MiB/u);
      }
    },
  },
  {
    name: "a body longer than its Content-Length, a piece not in base64 and a header not a pair end their exchange",
    run: async () => {
      const reads = async (request: Relayed) => ok(new Uint8Array(await new Response(request.body).arrayBuffer()));
      /** Sends a request whose body the core reads, then `spoil(id)` once the page asks for its body. */
      const broken = async (
        relay: ReturnType<typeof openRelay>,
        core: ReturnType<typeof fakeCore>,
        id: number,
        headers: Pair[],
        spoil: () => void,
      ) => {
        relay.send({ t: "request", id, method: "PUT", path: "/api/echo", headers, body: true });
        await relay.take((message) => message.id === id && message.t === "pull", `a pull for ${id}`);
        await pause(10);
        spoil();
        const ended = await relay.take(
          (message) => message.id === id && ["head", "error"].includes(message.t),
          `the end of ${id}`,
        );
        await pause(10);
        assert.equal(core.seen.at(-1)!.signal.aborted, true, `the core sees the client of ${id} go`);
        return ended;
      };

      const binary = await readyPage(reads);
      const longer = await broken(binary.relay, binary.core, 1, [["content-length", "10"]], () =>
        binary.relay.sendBytes(1, bytesOf(11)),
      );
      assert.equal(longer.t, "error");
      assert.match(longer.message, /more of the body than its Content-Length of 10 bytes/u);

      const text = await readyPage(reads, { text: true });
      for (const [id, data] of [
        [1, "not base64!"],
        [2, undefined],
      ] as const) {
        const ended = await broken(text.relay, text.core, id, [], () =>
          text.relay.send({ t: "piece", id, ...(data === undefined ? {} : { data }) }),
        );
        assert.equal(ended.t, "error");
        assert.match(ended.message, /not base64/u);
      }

      text.relay.send({ t: "request", id: 3, method: "GET", path: "/api/health", headers: [null], body: false });
      const unread = await text.relay.take((message) => message.id === 3, "an answer for 3");
      assert.equal(unread.t, "error", "a request the page cannot read ends with an error, not in silence");
      text.relay.send({ t: "request", id: 4, method: "GET", path: "/api/health", headers: [], body: false });
      assert.equal((await text.relay.readAnswer(4)).head.status, 200, "the page goes on answering");
    },
  },
  {
    name: "a piece of a body the page did not ask for ends its exchange with the body's error, and the next one works",
    run: async () => {
      const gate = deferred<void>();
      const bodyErrors: unknown[] = [];
      const { relay, core } = await readyPage(async (request) => {
        // The greedy exchange's core reads nothing until the test lets it, so the page's window stays full.
        if (request.path === "/api/greedy") await gate.promise;
        const reader = request.body!.getReader();
        const parts: Uint8Array[] = [];
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            parts.push(value);
          }
        } catch (error) {
          bodyErrors.push(error);
          throw error;
        }
        return ok(new Uint8Array(Buffer.concat(parts)));
      });

      relay.send({ t: "request", id: 1, method: "PUT", path: "/api/greedy", headers: [], body: true });
      const { n } = await relay.take((message) => message.id === 1 && message.t === "pull", "a pull for 1");
      for (let index = 0; index < n; index += 1) relay.sendBytes(1, bytesOf(1024, index));
      // One more than the page asked for, with no pull outstanding.
      relay.sendBytes(1, bytesOf(1024, n));
      const refused = await relay.take(
        (message) => message.id === 1 && ["head", "error"].includes(message.t),
        "the end of 1",
      );
      assert.equal(refused.t, "error");
      assert.match(refused.message, /did not ask for/u);
      gate.resolve();
      await pause(10);
      assert.equal(core.seen[0]!.signal.aborted, true, "the core sees the client of 1 go");
      assert.equal(bodyErrors.length, 1, "the core's read of the body fails");
      assert.equal((bodyErrors[0] as { code?: string }).code, "ECONNRESET");
      assert.match((bodyErrors[0] as Error).message, /did not ask for/u);
      assert.deepEqual(
        relay.of(1).map((message: FromPage) => message.t),
        ["pull", "error"],
        "nothing more is sent for 1",
      );

      const pieces = Array.from({ length: 9 }, (_, index) => bytesOf(MiB, index));
      relay.send({ t: "request", id: 2, method: "PUT", path: "/api/echo", headers: [], body: true });
      let sent = 0;
      while (sent < pieces.length) {
        const pull = await relay.take((message) => message.id === 2 && message.t === "pull", "a pull for 2");
        for (let index = 0; index < pull.n && sent < pieces.length; index += 1) relay.sendBytes(2, pieces[sent++]!);
      }
      relay.send({ t: "end", id: 2 });
      const { head, bytes } = await relay.readAnswer(2);
      assert.equal(head.status, 200, "a relay that sends only what was asked for is answered");
      assert.deepEqual(Buffer.from(bytes), Buffer.concat(pieces), "and its body arrives whole");
      assert.equal(bodyErrors.length, 1);
    },
  },
  {
    name: "a core that fails to start answers every waiting and later request 503 with why",
    run: async () => {
      const relay = openRelay();
      const starting = deferred<never>();
      const states: string[] = [];
      serveCore(relay.port, { core: starting.promise, onState: (state: string) => states.push(state) });
      relay.send({ t: "hello", version: PROTOCOL_VERSION });
      await relay.take((message) => message.t === "state" && message.state === "starting", "starting");
      relay.send({ t: "request", id: 1, method: "GET", path: "/api/chats", headers: [], body: false });
      await pause(10);
      assert.deepEqual(relay.of(1), [], "a request waits while the core starts");
      starting.reject(new Error("The storage refused to open the data folder"));
      const failed = await relay.take((message) => message.t === "state" && message.state === "failed", "failed");
      assert.equal(failed.reason, "The storage refused to open the data folder");
      for (const id of [1, 2]) {
        if (id === 2) relay.send({ t: "request", id, method: "GET", path: "/api/health", headers: [], body: false });
        const { head, bytes } = await relay.readAnswer(id);
        assert.equal(head.status, 503);
        assert.deepEqual(JSON.parse(new TextDecoder().decode(bytes)), {
          error: "The Engine's core could not start on this device: The storage refused to open the data folder",
          code: "ERR_CORE_NOT_STARTED",
        });
      }
      assert.deepEqual(states, ["starting", "failed"]);
    },
  },
  {
    name: "a flush the relay asks for, and one the page makes itself, say what the storage refused",
    run: async () => {
      const { relay, core, served } = await readyPage(async () => ok(null));
      relay.send({ t: "flush", id: 5 });
      assert.deepEqual(await relay.take((message) => message.t === "flushed", "flushed"), { t: "flushed", id: 5 });
      core.refuseFlush = "The disk is full";
      relay.send({ t: "flush", id: 6 });
      assert.deepEqual(await relay.take((message) => message.t === "flushed", "flushed"), {
        t: "flushed",
        id: 6,
        error: "The disk is full",
      });
      await assert.rejects(served.flush("hidden"), /The disk is full/u);
      assert.deepEqual(await relay.take((message) => message.t === "flushed", "flushed"), {
        t: "flushed",
        cause: "hidden",
        error: "The disk is full",
      });
      assert.equal(core.flushes, 3);
    },
  },
  {
    name: "a flush with close closes the core after its saves, the requests in flight ended first",
    run: async () => {
      const inFlight = deferred<string>();
      const { relay, core } = await readyPage(async (request) => {
        request.signal.addEventListener("abort", () => inFlight.resolve(`ended with ${core.closes} closes`));
        return new Promise(() => undefined);
      });
      const flushed = (message: FromPage) => message.t === "flushed";
      relay.send({ t: "request", id: 1, method: "GET", path: "/api/slow", headers: [], body: false });
      relay.send({ t: "flush", id: 2 });
      assert.deepEqual(await relay.take(flushed, "flushed"), { t: "flushed", id: 2 });
      assert.deepEqual([core.flushes, core.closes], [1, 0], "a flush alone leaves the core open");
      core.refuseFlush = "The disk is full";
      relay.send({ t: "flush", id: 3, close: true });
      assert.deepEqual(await relay.take(flushed, "flushed"), { t: "flushed", id: 3, error: "The disk is full" });
      assert.equal(core.closes, 0, "a core whose saves were refused stays open");
      core.refuseFlush = undefined;
      const written = deferred<void>();
      const closed = deferred<void>();
      [core.flushing, core.closing] = [written.promise, closed.promise];
      relay.send({ t: "flush", id: 4, close: true });
      await pause();
      assert.deepEqual([core.flushes, core.closes], [3, 0], "the core closes after its saves are written");
      written.resolve();
      await pause();
      assert.equal(core.closes, 1);
      assert.deepEqual(relay.of(4), [], "the app hears of it once the core has closed");
      closed.resolve();
      assert.deepEqual(await relay.take(flushed, "flushed"), { t: "flushed", id: 4 });
      assert.deepEqual([core.flushes, core.closes], [3, 1]);
      assert.equal(await inFlight.promise, "ended with 0 closes");
    },
  },
  {
    name: "a page that closes says that it has begun and that its saves are written, before its core has closed",
    run: async () => {
      const said = (relay: ReturnType<typeof openRelay>) =>
        relay.received
          .filter((message) => ["closing", "flushed"].includes(message.t))
          .map((message) => (message.t === "closing" ? message.saved : message.error || message.t));
      const { relay, core } = await readyPage(async () => ok(null));
      const written = deferred<void>();
      const closed = deferred<void>();
      [core.flushing, core.closing] = [written.promise, closed.promise];
      relay.send({ t: "flush", id: 1, close: true });
      await pause(20);
      assert.deepEqual(said(relay), [false], "it has begun, and its first save is still being written");
      written.resolve();
      await pause(20);
      // What the app waits longer for: an answer that only the core ends holds its close() for seconds.
      assert.deepEqual(
        [said(relay), core.closes],
        [[false, true], 1],
        "its first save is written, and the core closes",
      );
      closed.resolve();
      await relay.take((message) => message.t === "flushed", "flushed");
      assert.deepEqual(said(relay), [false, true, "flushed"]);

      const refused = await readyPage(async () => ok(null));
      refused.core.refuseFlush = "The disk is full";
      refused.relay.send({ t: "flush", id: 1, close: true });
      await refused.relay.take((message) => message.t === "flushed", "flushed");
      assert.deepEqual(said(refused.relay), [false, "The disk is full"], "a refused save is not called written");
      refused.core.refuseFlush = undefined;
      refused.relay.send({ t: "flush", id: 2 });
      await refused.relay.take((message) => message.t === "flushed", "flushed");
      assert.deepEqual(said(refused.relay).slice(2), ["flushed"], "a flush alone says how it went and nothing else");

      const starting = openRelay();
      const ready = deferred<typeof core>();
      serveCore(starting.port, { core: ready.promise });
      await starting.take((message) => message.t === "hello", "its hello");
      starting.send({ t: "hello", version: PROTOCOL_VERSION });
      starting.send({ t: "flush", id: 1, close: true });
      await pause(20);
      assert.deepEqual(said(starting), [], "a page whose core still starts has not begun");
      ready.resolve(core);
      await starting.take((message) => message.t === "flushed", "flushed");
      assert.deepEqual(said(starting), [false, true, "flushed"]);
    },
  },
  {
    name: "a relay that cannot send ArrayBuffers gets and sends base64 pieces",
    run: async () => {
      const { relay } = await readyPage(
        async (request) => ok(new Uint8Array(await new Response(request.body).arrayBuffer())),
        { text: true },
      );
      const body = bytesOf(100_000, 9);
      relay.send({ t: "request", id: 1, method: "PUT", path: "/api/echo", headers: [], body: true });
      await relay.take((message) => message.id === 1 && message.t === "pull", "a pull");
      relay.send({ t: "piece", id: 1, data: Buffer.from(body).toString("base64") });
      relay.send({ t: "end", id: 1 });
      const { bytes, pieces } = await relay.readAnswer(1);
      assert.deepEqual(Buffer.from(bytes), Buffer.from(body));
      assert.equal(pieces, 2, "in pieces of at most 64 KiB");
      assert.ok(!relay.received.some((message) => message.t === "binary"), "no ArrayBuffer was sent");
    },
  },
  {
    name: "a request with an id in flight ends that exchange too, and one with no usable id is refused",
    run: async () => {
      const { relay, core } = await readyPage(
        (request) =>
          new Promise((_, reject) => request.signal.addEventListener("abort", () => reject(request.signal.reason))),
      );
      relay.send({ t: "request", id: 1, method: "GET", path: "/api/a", headers: [], body: false });
      await pause(10);
      relay.send({ t: "request", id: 1, method: "GET", path: "/api/b", headers: [], body: false });
      relay.send({ t: "request", id: 0, method: "GET", path: "/api/c", headers: [], body: false });
      const refused = await relay.take((message) => message.t === "error" && message.id === 1, "a refusal");
      assert.match(refused.message, /second request with the id 1/u);
      assert.match(
        (await relay.take((message) => message.t === "error" && message.id === 0, "a refusal")).message,
        /id 0/u,
      );
      assert.equal(core.seen.length, 1);
      assert.equal(core.seen[0]!.signal.aborted, true, "the first exchange's request is aborted");
      await pause(10);
      assert.equal(relay.of(1).length, 1, "and nothing more is sent for that id");
    },
  },
  {
    name: "the core's page opens the data folder where the core reads DATA_DIR, a blank or relative one included",
    run: () => {
      // The core's own reading (getDataDir() on the phone): trimmed, none when blank, a relative one inside the
      // server's folder. The page's folder is opened resolved (openDeviceFiles()), and the core checks the two match.
      const SERVER = "/packages/server";
      const coreReads = (value: string | undefined) =>
        value?.trim() ? posix.resolve(SERVER, value.trim()) : `${SERVER}/data`;
      for (const value of [
        undefined,
        "",
        "   ",
        "/var/marinara",
        " /var/marinara/ ",
        "store",
        " ./store ",
        "../data",
      ]) {
        const settings: Record<string, string> = value === undefined ? {} : { DATA_DIR: value };
        const folder = dataFolderOf(settings);
        assert.ok(folder.startsWith("/"), `DATA_DIR ${JSON.stringify(value)} opens an absolute folder`);
        assert.equal(posix.resolve(folder), coreReads(value), `DATA_DIR ${JSON.stringify(value)}`);
      }
    },
  },
  {
    name: "the Android embedder takes the three objects off the page and gives each to its own half",
    run: async () => {
      // What WebViewCompat.addWebMessageListener puts on the core's page: an object with postMessage and
      // addEventListener per channel. The files' answers its hello, as DeviceFilesPlugin does.
      const sent: Record<string, unknown[]> = { relay: [], files: [], http: [] };
      const listening: Record<string, string[]> = { relay: [], files: [], http: [] };
      const heard: Record<string, Array<(event: { data: unknown }) => void>> = { relay: [], files: [], http: [] };
      const object = (name: string) => ({
        postMessage(message: unknown) {
          sent[name]!.push(typeof message === "string" ? JSON.parse(message.split("\n")[0]!) : message);
          if (name === "files" && typeof message === "string" && JSON.parse(message).op === "hello") {
            const { id } = JSON.parse(message);
            queueMicrotask(() =>
              heard.files!.forEach((listener) => listener({ data: JSON.stringify({ id, buffers: true }) })),
            );
          }
          if (name === "files" && typeof message === "string" && JSON.parse(message).op === "sockets") {
            const answer = JSON.stringify({ id: JSON.parse(message).id, port: 4711, secret: "for-this-page" });
            queueMicrotask(() => heard.files!.forEach((listener) => listener({ data: answer })));
          }
        },
        addEventListener(type: string, listener: (event: { data: unknown }) => void) {
          listening[name]!.push(type);
          if (type === "message") heard[name]!.push(listener);
        },
      });
      const { scope, policy, workers, restore } = standInPage();
      scope.marinaraCoreRelay = object("relay");
      scope.marinaraDeviceFiles = object("files");
      scope.marinaraHostHttp = object("http");
      try {
        await import("../../../mobile/core/android-embedder.mjs");
        assert.deepEqual(
          ["marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp"].filter((name) => name in scope),
          [],
          "nothing left on the page for a later script",
        );
        assert.equal(workers.length, 1, "the page started one worker");
        const worker = workers[0]!;
        assert.match(worker.address, /\/core-worker\.mjs$/u);
        assert.equal(worker.type, "module");
        const until = Date.now() + 5000;
        let opened: Any;
        while (!(opened = worker.posted.find((message) => message.t === "open"))) {
          assert.ok(Date.now() < until, "the page opened the worker once the app had answered");
          await pause(20);
        }
        assert.equal(opened.policy, policy, "the worker gets the page's policy");
        assert.deepEqual(opened.sockets, { port: 4711, secret: "for-this-page" }, "and the app's sockets");
        // The hand-over reached the worker: host-http.mjs and the files took their objects, and two settings are the apps' own.
        let handOver: Any;
        while (!(handOver = worker.posted.find((message) => message.t === "handOver"))) {
          assert.ok(Date.now() < until, `the page posted ${JSON.stringify(worker.posted.map((message) => message.t))}`);
          await pause(20);
        }
        assert.equal(handOver.error, undefined, JSON.stringify(handOver.error));
        assert.deepEqual(
          handOver.settings,
          {
            PROFILE_EXPORT_JSON_LIMIT_BYTES: "8388608",
            PROFILE_IMPORT_JSON_LIMIT_BYTES: String(PHONE_PROFILE_JSON_LIMIT_BYTES),
          },
          "a profile above 8 MiB goes out as a ZIP, a JSON above the client's own limit is not imported, and no other " +
            "setting, so no ENCRYPTION_KEY",
        );
        assert.equal((sent.files![0] as Any)?.op, "hello", "the files opened on the files' object");
        assert.deepEqual(sent.http, [], "the HTTP says nothing until the core asks");
        // The relay's object is the page's port: what the app sends on it reaches the worker's end of the relay.
        assert.ok(listening.relay!.includes("message") && listening.relay!.includes("close"));
        const hello = JSON.stringify({ t: "hello", version: PROTOCOL_VERSION });
        const reached = new Promise((resolve) => {
          opened.relay.onmessage = ({ data }: { data: unknown }) => resolve(data);
        });
        heard.relay!.forEach((listener) => listener({ data: hello }));
        assert.equal(await reached, hello);
        // A worker that fails: the page stops it and answers on the relay's object in its place.
        worker.listeners.error?.forEach((listener) => listener({ message: "stopped by the check" }));
        heard.relay!.forEach((listener) => listener({ data: hello }));
        let failed: Any;
        while (!(failed = sent.relay!.find((message: Any) => message.t === "state" && message.state === "failed"))) {
          assert.ok(Date.now() < until + 5000, `the page said ${JSON.stringify(sent.relay)}`);
          await pause(20);
        }
        assert.match(failed.reason, /did not load: stopped by the check/u);
        for (const end of [opened.relay, handOver.files, handOver.http]) end.close();
      } finally {
        restore();
      }
    },
  },
  {
    name: "the iPhone's embedder takes its keys off the page and hands over the settings and the keys the core needs",
    run: async () => {
      const { scope, workers, restore } = standInPage();
      const { fetch } = globalThis;
      const calls: Array<{ address: string; key: string }> = [];
      // The app, which answers no call here: the relay's first one waits for as long as the page lives.
      scope.fetch = (address: string, { headers }: { headers: Record<string, string> }) => {
        calls.push({ address, key: headers["X-Marinara-Key"]! });
        return new Promise(() => {});
      };
      try {
        // With the secret the app read from the keychain, and as an app that could not read it leaves the page.
        for (const [page, packageKey] of [
          ["with", "ab".repeat(32)],
          ["without", undefined],
        ] as const) {
          scope.marinaraCoreKey = `key-${page}`;
          if (packageKey !== undefined) scope.marinaraPackageKey = packageKey;
          scope.marinaraSecretsKey = `worker-${page}`;
          await import(`../../../mobile/core/ios-embedder.mjs?${page}`);
          for (const name of ["marinaraCoreKey", "marinaraPackageKey", "marinaraSecretsKey"]) {
            assert.ok(!(name in scope), `no later script finds ${name}`);
          }
          const until = Date.now() + 5000;
          let handOver: Any;
          while (!(handOver = workers.at(-1)?.posted.find((message) => message.t === "handOver"))) {
            assert.ok(Date.now() < until, "the page handed over what the core needs");
            await pause(20);
          }
          assert.equal(handOver.error, undefined, JSON.stringify(handOver.error));
          assert.deepEqual(
            handOver.settings,
            {
              PROFILE_EXPORT_JSON_LIMIT_BYTES: "8388608",
              PROFILE_IMPORT_JSON_LIMIT_BYTES: String(PHONE_PROFILE_JSON_LIMIT_BYTES),
              OFFICIAL_PACKAGES_KEY: packageKey ?? "",
            },
            "the settings both apps share, the rule for packages (#11634) even when there is no key, and no other: a " +
              "new one, such as a catalog address, is added here on purpose",
          );
          assert.equal(handOver.secretsKey, `worker-${page}`, "the worker calls the app's encryption with its own key");
          const { relay } = workers.at(-1)!.posted.find((message) => message.t === "open");
          for (const end of [relay, handOver.files, handOver.http]) end.close();
        }
        assert.equal(workers.length, 2);
        assert.deepEqual([...new Set(calls.map(({ key }) => key))], ["key-with", "key-without"]);
      } finally {
        scope.fetch = fetch;
        restore();
      }
    },
  },
  {
    name: "on Android the worker opens its sockets before the core starts, and the relay goes over them until one closes",
    run: async () => {
      type Made = {
        address: string;
        sent: unknown[];
        fire(type: string, event?: Any): void;
        readyState: number;
      };
      const made: Made[] = [];
      const scope = globalThis as Any;
      const before = scope.WebSocket;
      scope.WebSocket = class {
        static CLOSED = 3;
        readyState = 0;
        sent: unknown[] = [];
        listeners: Array<{ type: string; listener: (event: Any) => void; once?: boolean }> = [];
        constructor(readonly address: string) {
          made.push(this as unknown as Made);
        }
        addEventListener(type: string, listener: (event: Any) => void, options?: { once?: boolean }) {
          this.listeners.push({ type, listener, once: options?.once });
        }
        fire(type: string, event: Any = {}) {
          for (const one of [...this.listeners]) {
            if (one.type !== type) continue;
            if (one.once) this.listeners.splice(this.listeners.indexOf(one), 1);
            one.listener(event);
          }
        }
        send(message: unknown) {
          this.sent.push(message);
        }
        close() {
          this.readyState = 3;
        }
      };
      const warn = console.warn;
      const warned: string[] = [];
      console.warn = (text: string) => void warned.push(text);
      const relay = new MessageChannel();
      try {
        const posted: Any[] = [];
        const worker = {
          postMessage: (message: Any) => void posted.push(message),
          onmessage: null as ((event: { data: Any }) => void) | null,
        };
        const steps: string[] = [];
        const aborted: unknown[] = [];
        serveCoreWorker(worker as Any, async ({ handOver, opened }: Any) => {
          await opened;
          steps.push("started");
          const { files } = await handOver;
          assert.equal(typeof files.write, "function");
          return {
            flush: async () => undefined,
            close: async () => undefined,
            handleRelayed: ({ signal }: Relayed) =>
              new Promise(() => signal.addEventListener("abort", () => aborted.push(signal.reason))),
          };
        });
        const SECRET = "0f".repeat(32);
        const onPort: Any[] = [];
        relay.port1.onmessage = ({ data }) => void onPort.push(JSON.parse(String(data)));
        worker.onmessage!({
          data: { t: "open", relay: relay.port2, policy: "", sockets: { port: 4711, secret: SECRET } },
        });
        const [filesEnd, httpEnd] = [new MessageChannel(), new MessageChannel()];
        worker.onmessage!({ data: { t: "handOver", settings: {}, files: filesEnd.port2, http: httpEnd.port2 } });
        // Before a socket is open there is no core to flush, and the page may ask all the same.
        worker.onmessage!({ data: { t: "flush", id: 1, cause: "hidden" } });
        const until = async (what: string, test: () => boolean) => {
          const end = Date.now() + 2000;
          while (!test()) {
            assert.ok(Date.now() < end, what);
            await pause(5);
          }
        };
        await until("three sockets", () => made.length === 3);
        assert.deepEqual(
          made.map((one) => one.address),
          ["ws://127.0.0.1:4711/relay", "ws://127.0.0.1:4711/files", "ws://127.0.0.1:4711/http"],
          "the secret is in no address",
        );
        await until("an answer to the flush", () => posted.length === 1);
        assert.deepEqual(posted, [{ t: "answer", id: 1, value: undefined }]);
        for (const one of made) one.fire("open");
        assert.deepEqual(
          made.map((one) => one.sent),
          [[SECRET], [SECRET], [SECRET]],
          "the first message is the secret",
        );
        const [relaySocket, filesSocket, httpSocket] = made as [Made, Made, Made];
        relaySocket.fire("message", { data: "open" });
        httpSocket.fire("message", { data: "open" });
        await pause(20);
        assert.deepEqual(steps, [], "the core waits for the last socket");
        // The files' is refused: they stay on the page's path.
        filesSocket.fire("close", { code: 1006 });
        await until("the core to start", () => steps.length === 1);
        assert.match(warned.join(), /^The core's files goes through its page: its socket closed with 1006$/u);
        const said = () => relaySocket.sent.slice(1).map((message) => JSON.parse(String(message)));
        await until("its hello on the socket", () => said().some((message) => message.t === "hello"));
        relaySocket.fire("message", { data: JSON.stringify({ t: "hello", version: PROTOCOL_VERSION }) });
        await until("ready on the socket", () => said().some((message) => message.state === "ready"));
        assert.deepEqual(onPort, [], "the page's port hears nothing of it");
        relaySocket.fire("message", {
          data: JSON.stringify({ t: "request", id: 1, method: "GET", path: "/api/slow", headers: [], body: false }),
        });
        await pause(20);
        assert.deepEqual(aborted, []);
        // The socket breaks: what was in flight ends in the core, and the relay starts over on the page's port.
        relaySocket.readyState = 3;
        relaySocket.fire("close", { code: 1006 });
        await until("the request to be aborted", () => aborted.length === 1);
        await until("a hello on the page's port", () => onPort.some((message) => message.t === "hello"));
        relay.port1.postMessage(JSON.stringify({ t: "hello", version: PROTOCOL_VERSION }));
        await until("ready on the page's port", () => onPort.some((message) => message.state === "ready"));
        assert.deepEqual(steps, ["started"], "the core was started once");
        for (const end of [filesEnd, httpEnd]) end.port1.close();
      } finally {
        relay.port1.close();
        console.warn = warn;
        scope.WebSocket = before;
      }
    },
  },
  {
    name: "a file call that a closing socket cut off is made again over the page only when it did not run",
    run: async () => {
      const { filesOverSocket } = await androidSockets();
      /** What the app does with a call before the socket closes on it. */
      type Fate = "answered" | "ran" | "refused" | "lost";
      const outcome = async (op: string, args: unknown[], fate: Fate) => {
        const overSocket: string[] = [];
        const overPage: string[] = [];
        const messages: Array<(event: Any) => void> = [];
        const closes: Array<(event: Any) => void> = [];
        const answer = (data: unknown) => queueMicrotask(() => messages.forEach((listener) => listener({ data })));
        let last = 0;
        const socket = {
          postMessage(message: string | ArrayBuffer) {
            let header: Any;
            if (typeof message === "string") header = JSON.parse(message);
            else {
              const length = new DataView(message).getUint32(0);
              header = JSON.parse(new TextDecoder().decode(new Uint8Array(message, 4, length)));
            }
            if (header.op === "hello") return answer(JSON.stringify({ id: header.id, buffers: true }));
            if (fate !== "lost") {
              overSocket.push(header.op);
              last = header.id;
            }
            if (fate === "answered") return answer(JSON.stringify({ id: header.id }));
            queueMicrotask(() => closes.forEach((listener) => listener({})));
          },
          addEventListener: (type: string, listener: (event: Any) => void) =>
            void (type === "close" ? closes : messages).push(listener),
        };
        const page = new Proxy({} as Any, {
          get:
            (_, name: string) =>
            async (...given: unknown[]) => {
              if (name !== "moved") return overPage.push(name) && `${name} over the page`;
              if (fate === "refused") throw Object.assign(new Error("ENOENT: no such file"), { code: "ENOENT" });
              return given[0] === last;
            },
        });
        const files = (await filesOverSocket(socket, page)) as Any;
        const value = await files[op](...args).catch((error: Error & { code?: string }) => error.code);
        const cut = [...overSocket, ...overPage];
        // Whatever became of that call, the next goes over the page once the socket has closed.
        await files.remove("next");
        return { made: cut.length, value, next: overPage.at(-1) === "remove" ? "page" : "socket" };
      };
      const bytes = bytesOf(10);
      const changes: Array<[string, unknown[]]> = [
        ["write", ["a.json", bytes]],
        ["writePart", ["a.json", 0, bytes]],
        ["setSize", ["a.json", 5]],
        ["sync", ["a.json"]],
        ["remove", ["a.json"]],
        ["rename", ["a.json", "b.json"]],
        ["copy", ["a.json", "b.json"]],
        ["makeFolder", ["folder"]],
      ];
      for (const [op, args] of changes) {
        assert.deepEqual(await outcome(op, args, "answered"), { made: 1, value: undefined, next: "socket" }, op);
        assert.deepEqual(await outcome(op, args, "ran"), { made: 1, value: undefined, next: "page" }, `${op} that ran`);
        const again = { made: 1, value: `${op} over the page`, next: "page" };
        assert.deepEqual(await outcome(op, args, "lost"), again, `${op} that never ran`);
        const refused = { made: 1, value: "ENOENT", next: "page" };
        assert.deepEqual(await outcome(op, args, "refused"), refused, `${op} that the app refused`);
      }
      for (const [op, args] of [
        ["list", []],
        ["read", ["a.json"]],
        ["readPart", ["a.json", 0, 5]],
      ] as Array<[string, unknown[]]>) {
        // A read that ran is read again, for its bytes.
        const again = { made: 2, value: `${op} over the page`, next: "page" };
        assert.deepEqual(await outcome(op, args, "ran"), again, `${op} that ran`);
        assert.deepEqual(await outcome(op, args, "lost"), { ...again, made: 1 }, `${op} that never ran`);
      }
    },
  },
  {
    name: "a file call made while the one a closing socket cut off is settled takes effect after it",
    run: async () => {
      const { filesOverSocket } = await androidSockets();
      const messages: Array<(event: Any) => void> = [];
      const closes: Array<(event: Any) => void> = [];
      const socket = {
        postMessage(message: string | ArrayBuffer) {
          // The write is a frame of bytes, which never gets its answer.
          if (typeof message !== "string") return queueMicrotask(() => closes.forEach((listener) => listener({})));
          const { id } = JSON.parse(message);
          queueMicrotask(() =>
            messages.forEach((listener) => listener({ data: JSON.stringify({ id, buffers: true }) })),
          );
        },
        addEventListener: (type: string, listener: (event: Any) => void) =>
          void (type === "close" ? closes : messages).push(listener),
      };
      const overPage: string[] = [];
      const said = deferred<boolean>();
      const page = {
        moved: () => said.promise,
        write: async (path: string) => {
          await pause(5);
          overPage.push(`write ${path}`);
        },
        rename: async (from: string, to: string) => void overPage.push(`rename ${from} ${to}`),
        remove: async (path: string) => void overPage.push(`remove ${path}`),
      };
      const files = (await filesOverSocket(socket, page as Any)) as Any;
      const write = files.write("a.json", bytesOf(10));
      await pause(5);
      const rename = files.rename("a.json", "b.json");
      const remove = files.remove("c.json");
      await pause(5);
      assert.deepEqual(overPage, [], "nothing goes over the page before the app has said what became of the write");
      said.resolve(false);
      await Promise.all([write, rename, remove]);
      assert.deepEqual(overPage, ["write a.json", "rename a.json b.json", "remove c.json"]);
    },
  },
  {
    name: "a closing socket fails the HTTP's requests and lookups as a broken connection does, and the page sends the next",
    run: async () => {
      const { httpOverSocket } = await androidSockets();
      const sent: Any[] = [];
      const messages: Array<(event: Any) => void> = [];
      const closes: Array<(event: Any) => void> = [];
      const answer = (message: object) =>
        queueMicrotask(() => messages.forEach((listener) => listener({ data: JSON.stringify(message) })));
      const socket = {
        postMessage(message: string | ArrayBuffer) {
          sent.push(JSON.parse(String(message)));
          const { t, id, url } = sent.at(-1);
          if (t === "hello") answer({ t: "ready", arrayBuffers: true });
          else if (t === "request" && url.endsWith("/streams"))
            answer({ t: "head", id, status: 200, statusText: "OK", headers: [], reachedAddress: null, body: true });
        },
        addEventListener: (type: string, listener: (event: Any) => void) =>
          void (type === "close" ? closes : messages).push(listener),
      };
      const overPage: string[] = [];
      const http = httpOverSocket(socket, {
        resolve: async (name: string) => void overPage.push(name),
        request: async ({ url }: { url: string }) => void overPage.push(url),
      } as Any);
      const ask = (url: string) =>
        http.request({
          url,
          method: "POST",
          headers: [],
          body: null,
          connectTo: "192.0.2.1",
          headersTimeoutMs: 0,
          idleTimeoutMs: 0,
          signal: new AbortController().signal,
        });
      const streams = await ask("http://made.up/streams");
      const reading = streams.body!.getReader().read();
      const waits = ask("http://made.up/waits");
      const looks = http.resolve("made.up");
      await pause(5);
      closes.forEach((listener) => listener({}));
      for (const [what, work, code] of [
        ["a reply half read", reading, "UND_ERR_SOCKET"],
        ["a request without an answer", waits, "UND_ERR_SOCKET"],
        ["a lookup", looks, "EAI_AGAIN"],
      ] as const) {
        await assert.rejects(work as Promise<unknown>, (error: Any) => error.code === code, what);
      }
      assert.deepEqual(overPage, [], "nothing in flight was sent again");
      await ask("http://made.up/next");
      await http.resolve("next.made.up");
      assert.deepEqual(overPage, ["http://made.up/next", "next.made.up"]);
      assert.equal(sent.filter(({ t }) => t === "request").length, 2);

      // A socket that closes before the app has answered its hello.
      const { createHostHttp } = await import("../../../mobile/connect/host-http.mjs");
      const early: Array<() => void> = [];
      const silent = {
        postMessage: () => undefined,
        addEventListener: (type: string, listener: (event: Any) => void) =>
          void (type === "close" && early.push(() => listener({}))),
      };
      const first = createHostHttp({ channel: silent }).resolve("made.up");
      early.forEach((close) => close());
      await assert.rejects(first, (error: Any) => error.code === "EAI_AGAIN", "a lookup that waits for the hello");
      assert.throws(() => createHostHttp({ channel: silent, text: true }), /carries bytes/u);
    },
  },
  {
    name: "the iPhone's port sends one lot at a time in order, takes a lot apart, and closes when the app refuses it",
    run: async () => {
      // CoreRelay.swift's two calls: relay/send with the page's messages, relay/next that waits for the app's.
      const lots: Uint8Array[] = [];
      let taken = deferred<void>();
      let next = deferred<Response>();
      const callApp = async (address: string, { body }: { body?: Uint8Array } = {}) => {
        if (address === "relay/next") return next.promise;
        assert.equal(address, "relay/send");
        lots.push(body!);
        await taken.promise;
        return new Response();
      };
      const framed = (message: string | Uint8Array) => {
        const bytes = typeof message === "string" ? new TextEncoder().encode(message) : message;
        const length = Buffer.alloc(4);
        length.writeUInt32LE((bytes.length | (typeof message === "string" ? 0 : 0x80000000)) >>> 0);
        return Buffer.concat([length, bytes]);
      };
      const port = openIosRelay(callApp);
      const heard: unknown[] = [];
      const closed = deferred<void>();
      port.addEventListener("message", ({ data }) => heard.push(data));
      port.addEventListener("close", () => closed.resolve());

      port.postMessage("héllo");
      port.postMessage(new Uint8Array([1, 2, 3]).buffer);
      port.postMessage("last");
      await pause(20);
      assert.equal(lots.length, 1, "nothing goes while the app has not answered the lot before");
      taken.resolve();
      taken = deferred<void>();
      taken.resolve();
      await pause(20);
      assert.deepEqual(
        Buffer.concat(lots),
        Buffer.concat([framed("héllo"), framed(new Uint8Array([1, 2, 3])), framed("last")]),
      );

      const lot = next;
      next = deferred<Response>();
      lot.resolve(new Response(Buffer.concat([framed("{}"), framed(new Uint8Array([9, 8])), framed("après")])));
      await pause(20);
      assert.deepEqual(
        heard.map((data) => (typeof data === "string" ? data : [...new Uint8Array(data as ArrayBuffer)])),
        ["{}", [9, 8], "après"],
      );

      next.resolve(new Response(null, { status: 403 }));
      await closed.promise;
      const before = lots.length;
      port.postMessage("too late");
      await pause(20);
      assert.equal(lots.length, before, "a closed port sends nothing");
    },
  },
  {
    name: "what the core already wrote goes out joined: at most 64 KiB a piece, one a credit, in order",
    run: async () => {
      // 2,000 writes of 100 bytes and one of 150 KiB, all written before the relay asks for any.
      const writes = Array.from({ length: 2001 }, (_, index) => bytesOf(index === 1000 ? 150 * 1024 : 100, index));
      const { relay } = await readyPage(async () => ({
        status: 200,
        statusText: "OK",
        headers: [],
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            for (const bytes of writes) controller.enqueue(bytes);
            controller.close();
          },
        }),
      }));
      relay.send({ t: "request", id: 1, method: "GET", path: "/api/stream", headers: [], body: false });
      await relay.take((message) => message.id === 1 && message.t === "head", "the head");
      await pause(20);
      assert.deepEqual(relay.of(1).length, 1, "nothing but the head before the relay asks");
      relay.send({ t: "pull", id: 1, n: 3 });
      await pause(30);
      const first = relay.of(1).filter((message) => message.t === "binary");
      assert.equal(first.length, 3, "three pieces for three credits");
      assert.ok(
        first.every((piece) => piece.bytes.byteLength === 64 * 1024),
        "each a full 64 KiB, joined from what was written",
      );
      relay.send({ t: "pull", id: 1, n: 100 });
      await relay.take((message) => message.id === 1 && message.t === "end", "the end");
      const all = relay.of(1).filter((message) => message.t === "binary");
      const total = writes.reduce((sum, write) => sum + write.byteLength, 0);
      assert.ok(
        all.every((piece) => piece.bytes.byteLength <= 64 * 1024),
        "no piece over 64 KiB",
      );
      assert.equal(all.length, Math.ceil(total / (64 * 1024)), "every piece but the last is full");
      assert.deepEqual(Buffer.concat(all.map((piece) => piece.bytes)), Buffer.concat(writes), "whole and in order");
    },
  },
  {
    name: "a write the page waited for leaves at once, on its own, and the writes after it in the same task join",
    run: async () => {
      let controller!: ReadableStreamDefaultController<Uint8Array>;
      const { relay } = await readyPage(async () => ({
        status: 200,
        statusText: "OK",
        headers: [],
        body: new ReadableStream<Uint8Array>({
          start(started) {
            controller = started;
          },
        }),
      }));
      relay.send({ t: "request", id: 2, method: "GET", path: "/api/generate", headers: [], body: false });
      await relay.take((message) => message.id === 2 && message.t === "head", "the head");
      relay.send({ t: "pull", id: 2, n: 16 });
      await pause(20);
      const pieces = () => relay.of(2).filter((message) => message.t === "binary");
      /**
       * Writes in a task of its own, and counts the pieces sent within that task: after a thousand microtasks, by when
       * the page has done all it does without waiting for another task.
       */
      const writeInATask = (...words: string[]) =>
        new Promise<number>((resolve) =>
          setTimeout(async () => {
            for (const word of words) controller.enqueue(new TextEncoder().encode(word));
            for (let turn = 0; turn < 1000; turn += 1) await null;
            resolve(pieces().length);
          }, 5),
        );
      assert.equal(await writeInATask("first token"), 1, "the first token left within the task that wrote it");
      assert.equal(await writeInATask("b", "c", "d"), 2, "the next write left at once too");
      await pause(20);
      const words = pieces().map((piece) => new TextDecoder().decode(piece.bytes));
      assert.deepEqual(words, ["first token", "b", "cd"], "the writes after it in the same task went joined");
      controller.close();
      await relay.take((message) => message.id === 2 && message.t === "end", "the end");
    },
  },
  {
    name: "the page and the core's worker: pieces, files and HTTP bodies cross transferred, and errors keep their code",
    run: async () => {
      // The page's halves of the app's files and HTTP: each answer a buffer of its own, as the app's halves give.
      const stored = new Map<string, Uint8Array>();
      const asked: string[] = [];
      const files = {
        async read(path: string) {
          const bytes = stored.get(path);
          if (!bytes) throw Object.assign(new Error(`ENOENT: ${path} is not there`), { code: "ENOENT" });
          return bytes.slice();
        },
        async write(path: string, bytes: Uint8Array) {
          stored.set(path, bytes.slice());
        },
      };
      const http = {
        async resolve() {
          return [];
        },
        async request(request: Any) {
          asked.push(new TextDecoder().decode(request.body));
          const words = ["piece one|", "piece two|", "piece three"];
          return {
            status: 201,
            statusText: "Created",
            headers: [],
            body: new ReadableStream({
              pull(controller) {
                const word = words.shift();
                if (word) controller.enqueue(new TextEncoder().encode(word));
                else controller.close();
              },
            }),
          };
        },
      };
      const worker = coreWorker(`async ({ files, http }) => ({
        async handleRelayed(request) {
          const answer = (body) => ({ status: 200, statusText: "OK", headers: [], body: new Response(body).body });
          if (request.path === "/upload") {
            await files.write("/up.bin", new Uint8Array(await new Response(request.body).arrayBuffer()));
            return answer(await files.read("/up.bin"));
          }
          if (request.path === "/missing") {
            const failed = await files.read("/missing").catch((error) => error);
            return answer(JSON.stringify({ code: failed.code, message: failed.message }));
          }
          if (request.path === "/http") {
            const body = new TextEncoder().encode("asked by the core");
            const got = await http.request({ url: "https://example.invalid/", method: "POST", headers: [], body, signal: request.signal });
            return { status: got.status, statusText: got.statusText, headers: [], body: got.body };
          }
          return new Promise(() => undefined);
        },
      })`);
      // Counted from here: what Node sends to start the worker thread is not the page's.
      const pageSent = countTransfers(MessagePort.prototype);
      try {
        const { relay } = hostedPage(worker, { settings: {}, files, http });
        await relay.take((message) => message.t === "hello", "its hello");
        relay.send({ t: "hello", version: PROTOCOL_VERSION });
        await relay.take((message) => message.t === "state" && message.state === "ready", "ready");

        const upload = bytesOf(3 * MiB + 5, 3);
        const headers: Pair[] = [["content-length", String(upload.byteLength)]];
        relay.send({ t: "request", id: 1, method: "POST", path: "/upload", headers, body: true });
        for (let sent = 0; sent < upload.byteLength;) {
          const { n } = await relay.take((message) => message.id === 1 && message.t === "pull", "a pull");
          for (let piece = 0; piece < n && sent < upload.byteLength; piece += 1) {
            relay.sendBytes(1, upload.subarray(sent, sent + MiB));
            sent += Math.min(MiB, upload.byteLength - sent);
          }
        }
        relay.send({ t: "end", id: 1 });
        const back = await relay.readAnswer(1);
        assert.equal(back.head.status, 200);
        assert.deepEqual(Buffer.from(back.bytes), Buffer.from(upload), "the upload came back whole, in order");
        assert.deepEqual(Buffer.from(stored.get("/up.bin")!), Buffer.from(upload), "and the app's files hold it");

        relay.send({ t: "request", id: 2, method: "GET", path: "/missing", headers: [], body: false });
        const missing = JSON.parse(new TextDecoder().decode((await relay.readAnswer(2)).bytes));
        assert.deepEqual(missing, { code: "ENOENT", message: "ENOENT: /missing is not there" });

        relay.send({ t: "request", id: 3, method: "GET", path: "/http", headers: [], body: false });
        const fetched = await relay.readAnswer(3);
        assert.equal(fetched.head.status, 201);
        assert.equal(new TextDecoder().decode(fetched.bytes), "piece one|piece two|piece three");
        assert.deepEqual(asked, ["asked by the core"]);

        relay.send({ t: "request", id: 4, method: "GET", path: "/counted", headers: [], body: false });
        const workerSent = JSON.parse(new TextDecoder().decode((await relay.readAnswer(4)).bytes));
        // The worker sent the answers' pieces, the write's bytes and the HTTP request's body; the page the upload's
        // pieces, the read's bytes and the HTTP answer's pieces. Each left its sender detached.
        assert.ok(workerSent.sent >= 3 + 48 + 1 + 1, `the worker sent ${workerSent.sent} buffers`);
        assert.equal(workerSent.detached, workerSent.sent, "every buffer the worker sent was transferred");
        assert.ok(pageSent.sent >= 4 + 1 + 3, `the page sent ${pageSent.sent} buffers`);
        assert.equal(pageSent.detached, pageSent.sent, "every buffer the page sent was transferred");
      } finally {
        pageSent.restore();
        await worker.terminate();
      }
    },
  },
  {
    name: "a core's worker that dies ends what was in flight, and the page answers 503 with why from then on",
    run: async () => {
      const worker = coreWorker(`async () => ({
        handleRelayed(request) {
          if (request.path === "/die") setTimeout(() => { throw new Error("the core broke"); });
          return new Promise(() => undefined);
        },
      })`);
      const files = { read: async () => new Uint8Array(0) };
      const { relay, states, hosted } = hostedPage(worker, { settings: {}, files, http: {} });
      await relay.take((message) => message.t === "hello", "its hello");
      relay.send({ t: "hello", version: PROTOCOL_VERSION });
      await relay.take((message) => message.t === "state" && message.state === "ready", "ready");
      relay.send({ t: "request", id: 5, method: "GET", path: "/hang", headers: [], body: false });
      relay.send({ t: "request", id: 6, method: "GET", path: "/die", headers: [], body: false });
      const why = "The core's worker stopped: the core broke";
      for (const id of [5, 6]) {
        const ended = await relay.take((message) => message.id === id, `the end of ${id}`);
        assert.deepEqual(ended, { t: "error", id, message: why }, "each exchange in flight ends with why");
      }
      assert.deepEqual(await relay.take((message) => message.t === "state", "failed"), {
        t: "state",
        state: "failed",
        reason: why,
      });
      assert.deepEqual(states.at(-1), ["failed", why], "the page's own line says it too");
      relay.send({ t: "request", id: 7, method: "GET", path: "/api/health", headers: [], body: false });
      const { head, bytes } = await relay.readAnswer(7);
      assert.equal(head.status, 503);
      assert.deepEqual(JSON.parse(new TextDecoder().decode(bytes)), {
        error: `The Engine's core could not start on this device: ${why}`,
        code: "ERR_CORE_NOT_STARTED",
      });
      await ended(worker);
      await assert.rejects(hosted.flush("hidden"), new RegExp(why, "u"), "a flush says why it cannot save");
    },
  },
  {
    name: "a core's worker that does not load, or does not start its core, is answered 503 with why",
    run: async () => {
      const missing = new URL("no-such-worker.mjs", import.meta.url).href;
      const unloaded = new Worker(new URL(`data:text/javascript,import ${JSON.stringify(missing)};`));
      const notLoaded = hostedPage(unloaded, { settings: {}, files: {}, http: {} });
      const refused = coreWorker(`async () => { throw new Error("the data folder is not the core's"); }`);
      const notStarted = hostedPage(refused, { settings: {}, files: {}, http: {} });
      for (const [{ relay }, reason] of [
        [notLoaded, /The core's worker did not load: .*no-such-worker\.mjs/u],
        [notStarted, /the data folder is not the core's$/u],
      ] as const) {
        await relay.take((message) => message.t === "hello", "its hello");
        relay.send({ t: "hello", version: PROTOCOL_VERSION });
        const failed = await relay.take((message) => message.t === "state" && message.state === "failed", "failed");
        assert.match(failed.reason, reason);
        relay.send({ t: "request", id: 1, method: "GET", path: "/api/health", headers: [], body: false });
        const { head, bytes } = await relay.readAnswer(1);
        assert.equal(head.status, 503);
        assert.equal(JSON.parse(new TextDecoder().decode(bytes)).code, "ERR_CORE_NOT_STARTED");
        assert.match(JSON.parse(new TextDecoder().decode(bytes)).error, reason);
      }
      await ended(unloaded);
      await refused.terminate();
    },
  },
  {
    name: "a core's worker that dies stops the app's HTTP it had open: each request aborted, each body cancelled",
    run: async () => {
      // The app's HTTP on the page: one answer whose body sends a piece and then waits, one that never answers.
      const made: Array<{ path: string; signal: AbortSignal; cancelled?: unknown }> = [];
      const http = {
        async resolve() {
          return [];
        },
        request(request: Any) {
          const exchange: (typeof made)[number] = { path: new URL(request.url).pathname, signal: request.signal };
          made.push(exchange);
          if (exchange.path === "/silent") return new Promise(() => undefined);
          let sent = false;
          const body = new ReadableStream<Uint8Array>({
            pull(controller) {
              if (sent) return new Promise<void>(() => undefined);
              sent = true;
              controller.enqueue(new TextEncoder().encode("the first piece"));
            },
            cancel(reason) {
              exchange.cancelled = reason;
            },
          });
          return Promise.resolve({ status: 200, statusText: "OK", headers: [], body });
        },
      };
      const worker = coreWorker(`async ({ http }) => ({
        async handleRelayed(request) {
          if (request.path === "/die") {
            setTimeout(() => { throw new Error("the core broke"); });
            return new Promise(() => undefined);
          }
          const got = await http.request({
            url: "https://provider.invalid" + request.path, method: "GET", headers: [], body: null, signal: request.signal,
          });
          return { status: got.status, statusText: got.statusText, headers: [], body: got.body };
        },
      })`);
      try {
        const { relay } = hostedPage(worker, { settings: {}, files: {}, http });
        await relay.take((message) => message.t === "hello", "its hello");
        relay.send({ t: "hello", version: PROTOCOL_VERSION });
        await relay.take((message) => message.t === "state" && message.state === "ready", "ready");
        relay.send({ t: "request", id: 1, method: "GET", path: "/streaming", headers: [], body: false });
        await relay.take((message) => message.id === 1 && message.t === "head", "the streaming head");
        relay.send({ t: "pull", id: 1, n: 4 });
        await relay.take((message) => message.id === 1 && message.t === "binary", "its first piece");
        relay.send({ t: "request", id: 2, method: "GET", path: "/silent", headers: [], body: false });
        for (let wait = 0; made.length < 2 && wait < 100; wait += 1) await pause(10);
        assert.deepEqual(
          made.map((exchange) => [exchange.path, exchange.signal.aborted]),
          [
            ["/streaming", false],
            ["/silent", false],
          ],
          "both requests are open with the app",
        );
        relay.send({ t: "request", id: 3, method: "GET", path: "/die", headers: [], body: false });
        await relay.take((message) => message.t === "state" && message.state === "failed", "failed");
        const why = "The core's worker stopped: the core broke";
        for (const exchange of made) {
          assert.equal(exchange.signal.aborted, true, `${exchange.path}'s request was aborted`);
          assert.equal((exchange.signal.reason as Error).message, why, `${exchange.path}'s request says why`);
        }
        await pause(10);
        assert.equal((made[0]!.cancelled as Error | undefined)?.message, why, "the streaming body was cancelled");
      } finally {
        await worker.terminate();
      }
    },
  },
  {
    name: "a web view that refuses at once to make the core's worker is answered 503 with why, as one that fails later",
    run: async () => {
      const scope = globalThis as Any;
      const before = { document: scope.document, Worker: scope.Worker };
      const line = { textContent: "" };
      scope.document = {
        getElementById: (id: string) => (id === "state" ? line : null),
        querySelector: () => null,
        addEventListener: () => undefined,
      };
      const refusal = "Access to the script is denied by the document's Content Security Policy.";
      // Reads its options, as a web view with module workers does, then refuses.
      scope.Worker = class {
        constructor(_address: string, options: { type?: string }) {
          void options.type;
          throw new DOMException(refusal, "SecurityError");
        }
      };
      try {
        const relay = openRelay();
        const page = startCorePage(relay.port as Any, new Promise<never>(() => undefined));
        await relay.take((message) => message.t === "hello", "its hello");
        relay.send({ t: "hello", version: PROTOCOL_VERSION });
        const why = `The core's worker did not load: ${refusal}`;
        assert.deepEqual(await relay.take((message) => message.t === "state", "failed"), {
          t: "state",
          state: "failed",
          reason: why,
        });
        assert.match(line.textContent, new RegExp(`^The Engine's core stopped: ${why} \\(\\d+ ms`, "u"));
        relay.send({ t: "request", id: 1, method: "GET", path: "/api/health", headers: [], body: false });
        const { head, bytes } = await relay.readAnswer(1);
        assert.equal(head.status, 503);
        assert.deepEqual(JSON.parse(new TextDecoder().decode(bytes)), {
          error: `The Engine's core could not start on this device: ${why}`,
          code: "ERR_CORE_NOT_STARTED",
        });
        await assert.rejects(page.timeDirect(1, "/api/health"), { message: why });
      } finally {
        Object.assign(scope, before);
      }
    },
  },
  {
    name: "the core's worker starts the core only when its script came with the page's content security policy",
    run: async () => {
      const policy = "default-src 'none'; script-src 'self' 'unsafe-eval'; worker-src 'self'";
      const scope = globalThis as Any;
      const before = { location: scope.location, fetch: scope.fetch };
      const header: { value: string | null } = { value: null };
      scope.location = { href: "https://core.invalid/core-worker.mjs" };
      scope.fetch = async (address: string) => {
        assert.equal(address, "https://core.invalid/core-worker.mjs", "it asks for its own script");
        const headers = new Headers(header.value === null ? {} : { "content-security-policy": header.value });
        return new Response("", { headers });
      };
      try {
        header.value = ` ${policy.replaceAll("; ", ";  \t")} `;
        await checkPolicy(policy);
        for (const [value, page] of [
          [null, policy],
          ["default-src 'none'; script-src *", policy],
          [policy, ""],
        ] as const) {
          header.value = value;
          await assert.rejects(checkPolicy(page), /came without the page's content security policy/u);
        }
      } finally {
        Object.assign(scope, before);
      }
    },
  },
  {
    name: "a web view below the floor is refused with one plain line, and a core that does not load says it too",
    run: async () => {
      const table = JSON.parse(readFileSync(new URL("../../web-core-features.json", import.meta.url), "utf8"));
      assert.deepEqual(FLOOR, { ios: table.floor.ios, webview: table.floor.webview }, "the floor the check holds");
      const ANDROID = "Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/";
      const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
      const android =
        "This phone's Android System WebView is too old to run the Engine on the phone: it needs version 124 or " +
        "later. Update Android System WebView in Google Play, or keep using the app with an Engine on a computer.";
      const ios =
        "This device's iOS is too old to run the Engine on it: it needs iOS 17.4 or later. Update iOS, or keep using " +
        "the app with an Engine on a computer.";
      /** A web view's global with what the floor asks for, less what `without` names. */
      const webView = (userAgent: string, without: string[] = []) => ({
        navigator: { userAgent },
        AbortSignal: {
          ...(without.includes("any") ? {} : { any: () => undefined }),
          ...(without.includes("timeout") ? {} : { timeout: () => undefined }),
        },
        Worker: class {
          constructor(address: string, options: { type?: string }) {
            if (!without.includes("module workers")) void options.type;
            throw new SyntaxError(`${address} is not an address`);
          }
        },
      });
      assert.equal(belowFloor(webView(`${ANDROID}124.0.6367.82 Mobile Safari/537.36`)), "");
      assert.equal(belowFloor(webView(IPHONE.replace("17_3", "17_4"))), "");
      assert.equal(
        belowFloor(webView(`${ANDROID}123.0.6312.99 Mobile Safari/537.36`)),
        `${android} It is version 123.`,
      );
      assert.equal(belowFloor(webView(IPHONE, ["any"])), `${ios} It lacks AbortSignal.any.`);
      assert.equal(
        belowFloor(webView(`${ANDROID}115.0.0.0 Mobile Safari/537.36`, ["any", "module workers"])),
        `${android} It lacks AbortSignal.any, module workers.`,
      );
      assert.equal(belowFloor({ ...webView(IPHONE), Worker: undefined }), `${ios} It lacks module workers.`);

      // The bundle beside core-worker.mjs is not there in the checks, as a bundle that does not load.
      const scope = globalThis as Any;
      const before = { location: scope.location, fetch: scope.fetch };
      const policy = "default-src 'none'";
      scope.location = { href: "https://core.invalid/core-worker.mjs" };
      scope.fetch = async () => new Response("", { headers: { "content-security-policy": policy } });
      try {
        const handOver = new Promise<never>(() => undefined);
        await assert.rejects(startCore({ handOver, policy }), (error: Error) => {
          const line = /Chrome\/\d+/u.test(navigator.userAgent) ? android : ios;
          assert.ok(error.message.startsWith(`${line} Loading the core failed: `), error.message);
          assert.match(error.message, /core-entry\.js/u, "with what the engine said");
          return true;
        });
      } finally {
        Object.assign(scope, before);
      }
    },
  },
]);
