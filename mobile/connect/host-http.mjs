// @ts-check
// The app's native HTTP, for the Engine's core when it runs in this page (#11270): the HostHttp object that
// packages/server/src/platform-web/host-http.ts describes, made over the app's channel to HostHttpPlugin.java: the object
// that the web view gives the app's own origin, or a socket of the core's worker (mobile/core/android-sockets.mjs). It is
// handed to the core before the core loads:
//
//   import { createHostHttp } from "./host-http.mjs";
//   provideHostHttp(createHostHttp());
//
// The connect screen does not use it. Messages about a request are JSON; a request's body and its reply travel as
// ArrayBuffers that start with the request's id (4 bytes, little-endian), or as base64 where the web view cannot send
// ArrayBuffers (or when `{ text: true }` asks for it). The reply's body is a stream that asks the app for a few pieces at
// a time, so a reply the core reads slowly stays in the app's socket, not in memory.

/** @typedef {{ address: string, family: 4 | 6 }} HostAddress */
/**
 * @typedef {object} HostHttpRequest
 * @property {string} url
 * @property {string} method
 * @property {Array<[string, string]>} headers
 * @property {Uint8Array | null} body
 * @property {string | null} connectTo
 * @property {number} headersTimeoutMs The core keeps it: the app sets no time limit of its own but connecting's.
 * @property {number} idleTimeoutMs The core keeps it too.
 * @property {AbortSignal} signal
 */
/**
 * @typedef {object} HostHttpResponse
 * @property {number} status
 * @property {string} statusText
 * @property {Array<[string, string]>} headers
 * @property {string | null} reachedAddress
 * @property {ReadableStream<Uint8Array> | null} body
 */
/**
 * @typedef {object} HostHttp
 * @property {(hostname: string) => Promise<HostAddress[]>} resolve
 * @property {(request: HostHttpRequest) => Promise<HostHttpResponse>} request
 */
/**
 * The object the web view gives the app's own pages, and no other origin, or a socket, which can close.
 * @typedef {{ postMessage(message: string | ArrayBuffer): void, addEventListener(type: "message" | "close", listener: (event: any) => void): void }} Channel
 */
/** @typedef {(message: Record<string, any> | null, bytes?: Uint8Array) => void} Listener */

const CHANNEL = "marinaraHostHttp";
/** Bytes of a request's body per message. */
const BODY_PIECE = 1 << 20;
/** How many pieces of a reply may be on their way or waiting to be read: at most 64 KiB each. */
const WINDOW = 16;
/** How long the page waits for the app's first answer. */
const HELLO_MS = 10_000;

/** The web view's object, taken as this module loads. @type {Channel | undefined} */
const OWN = /** @type {any} */ (globalThis)[CHANNEL];

/** @param {{ code?: string | null, message?: string }} message */
const failure = (message) =>
  Object.assign(new Error(message.message ?? "The app's HTTP failed"), message.code ? { code: message.code } : {});

/** @param {Uint8Array} bytes */
function toBase64(bytes) {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

/** @param {string} text */
function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/**
 * The app's HTTP over one channel, which every createHostHttp() on that channel shares: the app stops a page's requests
 * at its second hello.
 * @typedef {object} Half
 * @property {Channel} channel
 * @property {Map<number, Listener>} listeners the requests and lookups waiting for the app, by id
 * @property {(message: Record<string, unknown>) => void} send
 * @property {() => number} newId
 * @property {() => Promise<{ arrayBuffers: boolean }>} open says hello once; resolves with what the channel can carry
 */
/** @type {WeakMap<Channel, Half>} */
const halves = new WeakMap();

/** @param {Channel} channel @returns {Half} */
function halfOf(channel) {
  const known = halves.get(channel);
  if (known) return known;
  /** @type {Map<number, Listener>} */
  const listeners = new Map();
  let nextId = 1;
  let listening = false;
  let closed = false;
  /** @type {Promise<{ arrayBuffers: boolean }> | undefined} */
  let ready;
  /** Takes the app's answer to a hello, or null when the channel closed first. @type {((answer: { arrayBuffers: boolean } | null) => void) | undefined} */
  let onReady;
  const gone = { t: "error", code: "UND_ERR_SOCKET", message: "The channel to the app's HTTP closed" };
  /** @param {Record<string, unknown>} message */
  const send = (message) => channel.postMessage(JSON.stringify(message));
  const listen = () => {
    listening = true;
    channel.addEventListener("message", ({ data }) => {
      if (typeof data !== "string") {
        const id = new DataView(data).getUint32(0, true);
        listeners.get(id)?.(null, new Uint8Array(data, 4));
        return;
      }
      const message = JSON.parse(data);
      if (message.t === "ready") onReady?.({ arrayBuffers: message.arrayBuffers === true });
      else listeners.get(message.id)?.(message);
    });
    // A socket's: nothing that waits is answered any more.
    channel.addEventListener("close", () => {
      closed = true;
      onReady?.(null);
      for (const listener of [...listeners.values()]) listener(gone);
    });
  };
  /** @type {Half} */
  const half = {
    channel,
    listeners,
    send,
    newId() {
      const id = nextId;
      nextId = nextId >= 0x7fffffff ? 1 : nextId + 1;
      return id;
    },
    // Saying hello also stops the requests of an earlier page.
    async open() {
      ready ??= new Promise((resolve, reject) => {
        if (!listening) listen();
        const timer = setTimeout(() => {
          ready = undefined;
          onReady = undefined;
          reject(new Error("The app's HTTP did not answer"));
        }, HELLO_MS);
        onReady = (answer) => {
          clearTimeout(timer);
          onReady = undefined;
          if (answer) resolve(answer);
          else reject(failure(gone));
        };
        send({ t: "hello" });
      });
      const answer = await ready;
      if (closed) throw failure(gone);
      return answer;
    },
  };
  halves.set(channel, half);
  return half;
}

/**
 * The app's HTTP for this page, or an error when the page has none (another origin, or a frame).
 * @param {{ text?: boolean, channel?: Channel }} [options] text: base64 even where the web view's object could carry
 *   ArrayBuffers; channel: a socket in place of that object, for bytes only. When it closes, every request and lookup
 *   that waits fails, and so does every later one.
 * @returns {HostHttp}
 */
export function createHostHttp({ text = false, channel } = {}) {
  const used = channel ?? OWN;
  if (!used || (!channel && window.top !== window)) throw new Error("The app's HTTP is not available on this page");
  // A piece as base64 is larger than the app takes in one message of a socket's (CoreSockets.java).
  if (text && channel) throw new Error("A socket carries bytes as they are");
  const half = halfOf(used);
  return {
    async resolve(hostname) {
      try {
        await half.open();
      } catch (error) {
        throw failure({ message: /** @type {Error} */ (error).message, code: "EAI_AGAIN" });
      }
      const id = half.newId();
      return new Promise((resolve, reject) => {
        half.listeners.set(id, (message) => {
          half.listeners.delete(id);
          if (message?.t === "addresses") resolve(message.addresses);
          // A lookup that could not be answered, whether the resolver or the channel failed.
          else reject(failure({ ...message, code: "EAI_AGAIN" }));
        });
        half.send({ t: "resolve", id, name: hostname });
      });
    },
    async request(request) {
      const { arrayBuffers } = await half.open();
      const { signal, body } = request;
      signal.throwIfAborted();
      return exchange(half, request, half.newId(), text || !arrayBuffers, signal, body);
    },
  };
}

/**
 * One request: its message, its body in pieces, then the answer once the headers are in.
 * @param {Half} half @param {HostHttpRequest} request @param {number} id @param {boolean} asText @param {AbortSignal} signal
 * @param {Uint8Array | null} body
 * @returns {Promise<HostHttpResponse>}
 */
function exchange({ channel, listeners, send }, request, id, asText, signal, body) {
  return new Promise((resolve, reject) => {
    /** @type {ReadableStreamDefaultController<Uint8Array> | undefined} */
    let controller;
    let answered = false;
    let finished = false;
    /** Pieces asked for that have not come. */
    let asked = 0;
    /** Ends the stream's wait for the next piece. @type {(() => void) | undefined} */
    let wake;
    const woken = () => {
      const then = wake;
      wake = undefined;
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
      send({ t: "cancel", id });
      if (answered) controller?.error(reason);
      else reject(reason);
      finish();
    };
    const onAbort = () => stop(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });

    /** @param {Uint8Array} bytes */
    const piece = (bytes) => {
      asked -= 1;
      controller?.enqueue(bytes);
      woken();
    };
    listeners.set(id, (message, bytes) => {
      if (bytes) return piece(bytes);
      switch (message?.t) {
        case "head": {
          answered = true;
          const stream = message.body
            ? new ReadableStream(
                {
                  start(started) {
                    controller = started;
                  },
                  pull(pulling) {
                    if (finished) return;
                    const more = (pulling.desiredSize ?? 0) - asked;
                    if (more > 0) {
                      asked += more;
                      send({ t: "pull", id, n: more });
                    }
                    return new Promise((resume) => {
                      wake = resume;
                    });
                  },
                  cancel() {
                    if (finished) return;
                    send({ t: "cancel", id });
                    finish();
                  },
                },
                { highWaterMark: WINDOW },
              )
            : null;
          if (!stream) finish();
          resolve({
            status: message.status,
            statusText: message.statusText ?? "",
            headers: message.headers,
            reachedAddress: message.reachedAddress ?? null,
            body: stream,
          });
          return;
        }
        case "piece":
          return piece(fromBase64(message.data));
        case "end":
          controller?.close();
          return finish();
        case "error":
          if (answered) controller?.error(failure(message));
          else reject(failure(message));
          return finish();
        default:
      }
    });

    send({
      t: "request",
      id,
      url: request.url,
      method: request.method,
      headers: request.headers,
      connectTo: request.connectTo,
      size: body ? body.byteLength : -1,
      text: asText,
    });
    for (let at = 0; body && at < body.byteLength; at += BODY_PIECE) {
      const part = body.subarray(at, at + BODY_PIECE);
      if (asText) {
        send({ t: "body", id, data: toBase64(part) });
        continue;
      }
      const frame = new Uint8Array(4 + part.byteLength);
      new DataView(frame.buffer).setUint32(0, id, true);
      frame.set(part, 4);
      channel.postMessage(frame.buffer);
    }
  });
}
