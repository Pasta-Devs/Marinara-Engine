// @ts-check
// The hop between the core's page and the core's worker (#11270). The core, the relay's protocol (relay-protocol.mjs)
// and every body run in the worker (core-worker.mjs), off the page's main thread, which on Android the interface's page
// shares. The page keeps what only a page has: the relay's port and the app's channels for the files and the HTTP,
// objects with methods that cannot move to a worker. What crosses, over message channels the page makes:
// - the relay's messages, both ways, as they travel: strings, and pieces as ArrayBuffers;
// - the core's calls of the app's files (DeviceFileBackend) and HTTP (HostHttp), and their answers;
// - a few words of the page's own: the hand-over, the core's state for the page's line, a flush when the page is
//   hidden, and the test bed's timings.
// Bytes are transferred, never copied on the way. The page hands the worker the buffers the app's halves gave it
// (device-files.mjs and host-http.mjs make a new one for each answer and keep none). The worker sends a copy of what it
// writes or posts, made in the worker, because the core keeps its own bytes: the file layer holds a write's bytes until
// storage answers, and a redirect sends a request's body again. An error crosses as its message, name and code, which
// the core reads; a structured clone would drop the code.
//
// On Android the app also gives the worker a socket for the relay, the files and the HTTP (android-sockets.mjs), and what
// travels on one passes this page no more. The three paths above stay for a channel whose socket did not open or has
// closed. The page asks the app for the sockets and passes the answer to the worker before anything else.
//
// Should the worker stop (its script does not load, it throws, it cannot read a message), the page answers in its
// place: it ends every exchange in flight and answers every later request 503, as a core that could not start does.
// For that it reads, of what passes, only the relay's hello and which exchanges are open. It also aborts the app's HTTP
// requests the worker had open and closes the files' and HTTP's channels; file calls already made run on.
import { serveCore } from "./relay-protocol.mjs";

/**
 * @typedef {import("./relay-protocol.mjs").Port} Port
 * @typedef {import("./relay-protocol.mjs").ServedCore} ServedCore
 * @typedef {import("./relay-protocol.mjs").CoreState} CoreState
 * @typedef {import("./relay-protocol.mjs").Resume} Resume
 * @typedef {import("./device-files.mjs").DeviceFileBackend} DeviceFileBackend
 * @typedef {{ resolve(hostname: string): Promise<unknown>, request(request: any): Promise<any> }} HostHttp
 * @typedef {{ settings: Record<string, string>, http: HostHttp, files: DeviceFileBackend, secretsKey?: string }} HandOver
 *   secretsKey: the iPhone's, for the app's encryption, which the worker calls itself (ios-secrets.mjs)
 * @typedef {{ message: string, name?: string, code?: unknown }} SentError
 * @typedef {{ postMessage(message: unknown, transfer?: Transferable[]): void, onmessage: ((event: MessageEvent) => void) | null, close(): void }} Channel
 * @typedef {object} WorkerLike the worker, as the page uses it
 * @property {(message: unknown, transfer: Transferable[]) => void} postMessage
 * @property {(type: "message" | "error" | "messageerror", listener: (event: any) => void) => void} addEventListener
 * @property {() => void} terminate
 */

/** An error as it crosses. @param {unknown} error @returns {SentError} */
export function sendError(error) {
  const known = /** @type {{ message?: unknown, name?: unknown, code?: unknown }} */ (error ?? {});
  return {
    message: error instanceof Error || typeof known.message === "string" ? String(known.message) : String(error),
    name: typeof known.name === "string" ? known.name : "Error",
    ...(known.code !== undefined ? { code: known.code } : {}),
  };
}

/** An error that crossed, as the core reads it. @param {SentError} sent */
export function takeError(sent) {
  const error = new Error(sent.message);
  if (sent.name && sent.name !== "Error") error.name = sent.name;
  if (sent.code !== undefined) Object.assign(error, { code: sent.code });
  return error;
}

/** The file calls the page answers: DeviceFileBackend's. */
const FILE_CALLS = new Set([
  "list",
  "read",
  "readPart",
  "write",
  "writePart",
  "setSize",
  "sync",
  "remove",
  "rename",
  "copy",
  "makeFolder",
  // Android's: what became of a call that went over a socket (device-files.mjs).
  "moved",
]);

/**
 * The page's half of the files: answers the worker's calls with the app's backend, in the order they came. Returns
 * what closes the channel should the worker stop; the calls it already made run on, so a write is still written.
 * @param {Channel} channel @param {DeviceFileBackend} files @returns {(reason: Error) => void}
 */
export function answerFiles(channel, files) {
  channel.onmessage = async ({ data }) => {
    const { id, op, args } = data;
    try {
      if (!FILE_CALLS.has(op)) throw new Error(`There is no file call named ${op}`);
      // Called at once, before any answer is awaited, so the backend gets the calls in their order.
      let value = await /** @type {any} */ (files)[op](...args);
      if (op === "list") value = [...value];
      channel.postMessage({ id, value }, value instanceof Uint8Array ? [value.buffer] : []);
    } catch (error) {
      channel.postMessage({ id, error: sendError(error) });
    }
  };
  return () => channel.close();
}

/**
 * The worker's half of the files: the app's backend, over the channel.
 * @param {Channel} channel @returns {import("./device-files.mjs").AppFiles}
 */
export function filesOverChannel(channel) {
  /** @type {Map<number, { resolve(value: any): void, reject(error: Error): void }>} */
  const waiting = new Map();
  let lastId = 0;
  channel.onmessage = ({ data }) => {
    const call = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) call?.reject(takeError(data.error));
    else call?.resolve(data.value);
  };
  /** @param {string} op @param {unknown[]} args @param {Uint8Array} [bytes] @returns {Promise<any>} */
  const call = (op, args, bytes) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      waiting.set(id, { resolve, reject });
      if (!bytes) return channel.postMessage({ id, op, args });
      // A copy the page owns, since the core keeps its own (see the top of this file).
      const copy = new Uint8Array(bytes);
      channel.postMessage({ id, op, args: [...args, copy] }, [copy.buffer]);
    });
  return {
    list: () => call("list", []),
    read: (path) => call("read", [path]),
    readPart: (path, position, length) => call("readPart", [path, position, length]),
    write: (path, bytes) => call("write", [path], bytes),
    writePart: (path, position, bytes) => call("writePart", [path, position], bytes),
    setSize: (path, size) => call("setSize", [path, size]),
    sync: (path) => call("sync", [path]),
    remove: (path) => call("remove", [path]),
    rename: (from, to) => call("rename", [from, to]),
    copy: (from, to) => call("copy", [from, to]),
    makeFolder: (path) => call("makeFolder", [path]),
    moved: (sent) => call("moved", [sent]),
  };
}

/**
 * The page's half of the HTTP: makes the worker's requests with the app's HTTP and passes the answer's body on a piece
 * at a time, as the worker reads it. Returns what ends it should the worker stop: every request still open is aborted
 * and its body cancelled with the reason, and the channel closes.
 * @param {Channel} channel @param {HostHttp} http @returns {(reason: Error) => void}
 */
export function answerHttp(channel, http) {
  /** @type {Map<number, { stop: AbortController, reader: ReadableStreamDefaultReader<Uint8Array> | null }>} */
  const open = new Map();
  /** @param {Record<string, unknown>} message @param {Transferable[]} [transfer] */
  const answer = (message, transfer = []) => channel.postMessage(message, transfer);
  channel.onmessage = async ({ data }) => {
    const { id, op } = data;
    if (op === "resolve") {
      try {
        answer({ id, value: await http.resolve(data.hostname) });
      } catch (error) {
        answer({ id, error: sendError(error) });
      }
    } else if (op === "request") {
      const exchange = { stop: new AbortController(), reader: null };
      open.set(id, exchange);
      try {
        const { body, ...head } = await http.request({ ...data.request, signal: exchange.stop.signal });
        if (!open.has(id)) return void body?.cancel().catch(() => undefined);
        if (body) exchange.reader = body.getReader();
        else open.delete(id);
        answer({ id, value: { ...head, body: body !== null } });
      } catch (error) {
        open.delete(id);
        answer({ id, error: sendError(error) });
      }
    } else if (op === "read") {
      const reader = open.get(id)?.reader;
      if (!reader) return;
      try {
        const { done, value } = await reader.read();
        if (done) {
          open.delete(id);
          answer({ id, done: true });
        } else answer({ id, piece: value }, [value.buffer]);
      } catch (error) {
        open.delete(id);
        answer({ id, error: sendError(error) });
      }
    } else if (op === "stop") {
      const exchange = open.get(id);
      open.delete(id);
      const reason = takeError(data.reason);
      exchange?.stop.abort(reason);
      void exchange?.reader?.cancel(reason).catch(() => undefined);
    }
  };
  return (reason) => {
    channel.close();
    for (const exchange of open.values()) {
      exchange.stop.abort(reason);
      void exchange.reader?.cancel(reason).catch(() => undefined);
    }
    open.clear();
  };
}

/**
 * The worker's half of the HTTP: the app's, over the channel. The answer's body asks the page for one piece at a time,
 * and one ahead.
 * @param {Channel} channel @returns {HostHttp}
 */
export function httpOverChannel(channel) {
  /** @type {Map<number, (data: any) => void>} */
  const listeners = new Map();
  let lastId = 0;
  channel.onmessage = ({ data }) => listeners.get(data.id)?.(data);
  return {
    resolve(hostname) {
      return new Promise((resolve, reject) => {
        const id = ++lastId;
        listeners.set(id, (data) => {
          listeners.delete(id);
          if (data.error) reject(takeError(data.error));
          else resolve(data.value);
        });
        channel.postMessage({ id, op: "resolve", hostname });
      });
    },
    request({ signal, body, ...request }) {
      signal.throwIfAborted();
      const id = ++lastId;
      return new Promise((resolve, reject) => {
        /** @type {ReadableStreamDefaultController<Uint8Array> | null} */
        let controller = null;
        let answered = false;
        let finished = false;
        /** Ends the stream's wait for the piece it asked for. @type {(() => void) | null} */
        let wake = null;
        const woken = () => {
          const then = wake;
          wake = null;
          then?.();
        };
        const finish = () => {
          finished = true;
          listeners.delete(id);
          signal.removeEventListener("abort", onAbort);
          woken();
        };
        /** @param {unknown} reason */
        const stop = (reason) => {
          if (finished) return;
          channel.postMessage({ id, op: "stop", reason: sendError(reason) });
          finish();
        };
        const onAbort = () => {
          const reason = signal.reason;
          stop(reason);
          if (answered) controller?.error(reason);
          else reject(reason);
        };
        signal.addEventListener("abort", onAbort, { once: true });
        listeners.set(id, (data) => {
          if (!answered) {
            if (data.error) {
              finish();
              return reject(takeError(data.error));
            }
            answered = true;
            const { body: hasBody, ...head } = data.value;
            const stream = hasBody
              ? new ReadableStream(
                  {
                    start(started) {
                      controller = started;
                    },
                    pull() {
                      if (finished) return;
                      channel.postMessage({ id, op: "read" });
                      return new Promise((resume) => (wake = resume));
                    },
                    cancel(reason) {
                      stop(reason);
                    },
                  },
                  { highWaterMark: 1 },
                )
              : null;
            if (!stream) finish();
            return resolve({ ...head, body: stream });
          }
          if (data.piece) controller?.enqueue(data.piece);
          else if (data.done) {
            controller?.close();
            finish();
          } else if (data.error) {
            controller?.error(takeError(data.error));
            finish();
          }
          woken();
        });
        // A copy the page owns, since the core sends the same body again on a redirect.
        const copy = body ? new Uint8Array(body) : null;
        channel.postMessage({ id, op: "request", request: { ...request, body: copy } }, copy ? [copy.buffer] : []);
      });
    },
  };
}

/**
 * The page's half: passes the relay's messages to the worker and back, answers the worker's calls of the files and the
 * HTTP once the hand-over comes, and answers in the worker's place should it stop.
 * @param {object} options
 * @param {Port} options.port the page's end of the relay's port
 * @param {WorkerLike} options.worker the core's worker, just made
 * @param {HandOver | Promise<HandOver>} options.handOver
 * @param {(state: CoreState, reason?: string) => void} options.onState the page's own line of state
 * @param {(event: { message?: string }, started: boolean) => string} options.whyStopped the reason the page gives when
 *   the worker stops, from its error event, and whether its script had loaded
 * @param {string} options.policy the page's content security policy, which the worker must run under (core-worker.mjs)
 * @param {Promise<import("./android-sockets.mjs").Invitation | null>} [options.sockets] the Android app's answer about its
 *   sockets, or null when it has none; the worker waits for it
 */
export function hostCoreWorker({ port, worker, handOver, onState, whyStopped, policy, sockets }) {
  const relay = new MessageChannel();
  /** What the page reads of what passes, to answer in the worker's place: the relay's last hello, the exchanges open. */
  /** @type {Resume["hello"]} */
  let relayHello = null;
  /** @type {Set<number>} */
  const open = new Set();
  /** Whether the worker has said anything, and so loaded, and whether it said hello to the relay through this page. */
  let started = false;
  let helloed = false;
  /** The page's own answers once the worker has stopped. @type {ReturnType<typeof serveCore> | null} */
  let fallback = null;
  /** The page's questions to the worker not answered yet. @type {Map<number, { resolve(value: any): void, reject(error: Error): void }>} */
  const asked = new Map();
  /** What ends the page's halves of the app's files and HTTP, once the hand-over made them. @type {Array<(reason: Error) => void>} */
  const handedOver = [];
  let lastId = 0;

  /** @param {string} data */
  const readRelay = (data) => {
    // A base64 piece of a body, which says nothing of the exchanges; JSON keeps "request" as written in a request.
    if (data.length > 4096 && !data.includes('"request"')) return;
    const message = parse(data);
    if (message?.t === "hello") {
      relayHello = message;
      open.clear();
    } else if (
      message?.t === "request" &&
      Number.isInteger(message.id) &&
      message.id >= 1 &&
      message.id <= 0xffffffff
    ) {
      open.add(message.id);
    } else if (message?.t === "cancel") open.delete(message.id);
  };
  /** @param {string} data */
  const readWorker = (data) => {
    // relay-protocol.mjs writes a piece's type first.
    if (data.startsWith('{"t":"piece"')) return;
    const message = parse(data);
    if (message?.t === "hello") started = helloed = true;
    else if (message?.t === "end" || message?.t === "error") open.delete(message.id);
  };

  /** Answers in the worker's place from now on. @param {string} reason */
  const stopped = (reason) => {
    if (fallback) return;
    worker.terminate();
    relay.port1.onmessage = null;
    relay.port1.close();
    for (const question of asked.values()) question.reject(new Error(reason));
    asked.clear();
    for (const end of handedOver) end(new Error(reason));
    fallback = serveCore(port, {
      core: Promise.reject(new Error(reason)),
      onState,
      // A relay that spoke to the worker over a socket has lost it and all that was in flight: the page says hello anew.
      ...(helloed ? { resume: { hello: relayHello, open: [...open], why: reason } } : {}),
    });
  };

  port.addEventListener("message", ({ data }) => {
    if (fallback) return;
    if (typeof data === "string") readRelay(data);
    else if (!(data instanceof ArrayBuffer)) return;
    relay.port1.postMessage(data, typeof data === "string" ? [] : [data]);
  });
  port.addEventListener("close", () => {
    open.clear();
    if (fallback) fallback.close("The relay's port closed");
    else relay.port1.postMessage({ close: "The relay's port closed" });
  });
  relay.port1.onmessage = ({ data }) => {
    if (typeof data === "string") readWorker(data);
    port.postMessage(data);
  };
  relay.port1.onmessageerror = () => stopped("The core's worker sent the page a message it could not read");
  worker.addEventListener("message", ({ data }) => {
    started = true;
    if (data.t === "state") onState(data.state, data.reason);
    else if (data.t === "answer") {
      const question = asked.get(data.id);
      asked.delete(data.id);
      if (data.error) question?.reject(takeError(data.error));
      else question?.resolve(data.value);
    }
  });
  worker.addEventListener("error", (event) => stopped(whyStopped(event, started)));
  worker.addEventListener("messageerror", () => stopped("The core's worker could not read a message from the page"));

  /** @param {import("./android-sockets.mjs").Invitation | null} [invitation] */
  const openWorker = (invitation) =>
    worker.postMessage({ t: "open", relay: relay.port2, policy, sockets: invitation ?? null }, [relay.port2]);
  if (sockets) void sockets.then(openWorker);
  else openWorker();
  Promise.resolve(handOver).then(
    ({ settings, http, files, secretsKey }) => {
      if (fallback) return;
      const filesChannel = new MessageChannel();
      const httpChannel = new MessageChannel();
      handedOver.push(answerFiles(filesChannel.port1, files), answerHttp(httpChannel.port1, http));
      worker.postMessage({ t: "handOver", settings, files: filesChannel.port2, http: httpChannel.port2, secretsKey }, [
        filesChannel.port2,
        httpChannel.port2,
      ]);
    },
    (error) => worker.postMessage({ t: "handOver", error: sendError(error) }, []),
  );

  /** Asks the worker, or the page's own answers once it stopped. @param {Record<string, unknown>} question */
  const ask = (question) =>
    new Promise((resolve, reject) => {
      if (fallback) return reject(new Error("The core's worker has stopped"));
      const id = ++lastId;
      asked.set(id, { resolve, reject });
      worker.postMessage({ ...question, id }, []);
    });
  return {
    /** Writes every pending save and tells the relay, with what caused it. @param {string} cause @returns {Promise<void>} */
    flush: (cause) => (fallback ? fallback.flush(cause) : /** @type {Promise<void>} */ (ask({ t: "flush", cause }))),
    /**
     * `n` GET requests of `path` to the core in the worker, with no relay between, each read whole: their times in ms,
     * and the worker's JavaScript heap where the engine reports it. For the test bed.
     * @param {number} n @param {string} path
     * @returns {Promise<{ times: number[], usedJSHeapSize: number | null }>}
     */
    timeDirect: (n, path) => /** @type {Promise<any>} */ (ask({ t: "time", n, path })),
  };
}

/**
 * The worker's half: serves the relay's port the page passes, starts the core with `start` once the hand-over comes,
 * and answers the page's questions.
 * @param {{ postMessage(message: unknown): void, onmessage: ((event: MessageEvent) => void) | null }} scope the
 *   worker's own scope (or, in the checks, a port standing in for it)
 * @param {(started: { handOver: Promise<HandOver>, policy: string, opened: Promise<unknown> }) => Promise<ServedCore & { handleRelayed: Function }>} start
 *   starts the core once the hand-over comes; `policy` is the page's content security policy; `opened` resolves once the
 *   app's sockets are open or have failed, which comes before loading the core: that would hold up the worker, and so them
 */
export function serveCoreWorker(scope, start) {
  /** @type {ReturnType<typeof serveCore> | null} */
  let served = null;
  /** @type {Promise<ServedCore & { handleRelayed: Function }> | null} */
  let core = null;
  /** @type {(handOver: HandOver) => void} */
  let handedOver = () => undefined;
  /** @type {(error: Error) => void} */
  let refused = () => undefined;
  /** @type {Promise<HandOver>} */
  const handOver = new Promise((resolve, reject) => {
    handedOver = resolve;
    refused = reject;
  });
  /** @param {number} id @param {() => Promise<unknown>} work */
  const answer = (id, work) =>
    work().then(
      (value) => scope.postMessage({ t: "answer", id, value }),
      (error) => scope.postMessage({ t: "answer", id, error: sendError(error) }),
    );

  scope.onmessage = ({ data }) => {
    if (data.t === "open") {
      const channel = /** @type {Channel} */ (data.relay);
      /** @type {Array<(event: { data: unknown }) => void>} */
      const listeners = [];
      /** @type {Port} */
      const port = {
        postMessage: (message) => channel.postMessage(message, typeof message === "string" ? [] : [message]),
        addEventListener: (type, listener) => void (type === "message" && listeners.push(listener)),
      };
      channel.onmessage = ({ data: message }) => {
        if (typeof message === "string" || message instanceof ArrayBuffer) {
          for (const listener of listeners) listener({ data: message });
        } else if (message?.close) served?.close(message.close);
      };
      const serve = (/** @type {Port} */ over) => {
        served = serveCore(over, {
          core: /** @type {NonNullable<typeof core>} */ (core),
          onState: (state, reason) => scope.postMessage({ t: "state", state, ...(reason ? { reason } : {}) }),
        });
      };
      if (!data.sockets) {
        core = start({ handOver, policy: String(data.policy), opened: Promise.resolve() });
        return serve(port);
      }
      const loaded = import("./android-sockets.mjs");
      const opened = loaded.then(({ openSockets }) => openSockets(data.sockets));
      const over = Promise.all([loaded, handOver, opened]);
      core = start({
        handOver: over.then(([{ overSockets }, given, sockets]) => overSockets(given, sockets)),
        policy: String(data.policy),
        opened,
      });
      void opened.then(({ relay }) => {
        if (!relay) return serve(port);
        serve(relay);
        // The relay starts over on the page's port, as it does for a page that loaded again.
        relay.addEventListener("close", () => {
          served?.close("The relay's socket closed");
          serve(port);
        });
      });
    } else if (data.t === "handOver") {
      if (data.error) refused(takeError(data.error));
      else
        handedOver({
          settings: data.settings,
          files: filesOverChannel(data.files),
          http: httpOverChannel(data.http),
          secretsKey: data.secretsKey,
        });
    } else if (data.t === "flush") {
      // Before the app's sockets have opened there is no core yet, and nothing to write.
      answer(data.id, async () => served?.flush(data.cause));
    } else if (data.t === "time") {
      answer(data.id, async () => {
        const ready = await /** @type {NonNullable<typeof core>} */ (core);
        const times = [];
        for (let index = 0; index < data.n; index += 1) {
          const begun = performance.now();
          const answered = await ready.handleRelayed({
            method: "GET",
            path: String(data.path),
            headers: [["accept", "application/json"]],
            body: null,
            signal: new AbortController().signal,
          });
          await new Response(answered.body).arrayBuffer();
          times.push(performance.now() - begun);
        }
        const memory = /** @type {any} */ (performance).memory;
        return { times, usedJSHeapSize: memory?.usedJSHeapSize ?? null };
      });
    }
  };
}

/** @param {string} text */
function parse(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}
