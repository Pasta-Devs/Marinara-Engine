// @ts-check
// The protocol between the app's relay and the core's page (#11270). On a phone the Engine's interface and its core
// run in two pages that share nothing: the interface's page is shown as the client app shows a remote Engine, and the
// app's relay passes each of its HTTP requests to the core's page over one message port, and the answer back. This
// module is the core page's half: serveCore(port, ...) answers every request with the core's handleRelayed()
// (packages/server/src/core-entry.ts). The relay is native code in the app; the test bed's relay is
// e2e/web-core-bed/relay.ts. This comment is the whole contract for writing one.
//
// The port
// --------
// An object with postMessage(message) and addEventListener("message", listener), whose events carry `data` as a string
// or an ArrayBuffer: what Android's WebViewCompat.addWebMessageListener gives the page (the native side answers through
// the JavaScriptReplyProxy of the page's first message), or a WebSocket wrapped in two lines. A port that can tell when
// it goes away, as a WebSocket can, also sends a "close" event, and the page then ends what is in flight (below).
// Messages arrive in the order they were sent. Strings are JSON objects with a type `t`. An ArrayBuffer is a piece of a
// body: the exchange's id (4 bytes, little-endian), then the bytes. A relay that cannot send ArrayBuffers (an iPhone's
// WKWebView carries only JSON-like values) sends {t:"piece", id, data} with the bytes in base64, and asks for the same
// with `text`.
//
// Agreeing on a version
// ---------------------
// The page speaks first, as a web message listener needs: {t:"hello", version: 1} as soon as it loads, before its core
// is ready. The relay answers {t:"hello", version, text?}. These two messages keep this shape in every version. When
// the versions differ, both sides stop: the page reports itself failed with both versions named and reads no other
// message, and the relay answers every request of the interface with an error that names both. When they match, the
// page sends its state at once and at every change: {t:"state", state: "starting" | "ready" | "failed", reason?}.
// A second hello from the relay means it started over: the page ends every exchange of the one before.
//
// One exchange
// ------------
// The relay picks the id, a whole number from 1 to 2^32 - 1, unused among the exchanges in flight. A request with an id
// in flight ends that exchange too, with an error for both. A request the page cannot read, a piece of a body the page
// did not ask for, over 1 MiB or not in base64, and more of a body than its Content-Length end their exchange with an
// error.
//   relay -> page  {t:"request", id, method, path, headers, body}
//     `path` is the path and query as the interface sent it ("/api/chats?limit=20"); `headers` every header as
//     received, [name, value] pairs, a repeated name as separate pairs, Cookie included (hop-by-hop headers may be left
//     out); spaces and tabs at either end of a value are dropped, as Node's HTTP parser drops them; `body` whether a
//     body follows. Send Content-Length when the length is known: a body larger than the page takes is then refused
//     before any of it travels.
//   page -> relay  {t:"pull", id, n}           send n more pieces of the request's body
//   relay -> page  a piece, at most 1 MiB, and only as many as the page asked for; then {t:"end", id} after the last
//   page -> relay  {t:"head", id, status, statusText, headers, body}
//     `headers` as pairs, a repeated name as separate pairs, Set-Cookie included; `body` whether pieces follow.
//   relay -> page  {t:"pull", id, n}           send n more pieces of the answer's body
//   page -> relay  a piece, at most 64 KiB, and only as many as the relay asked for; then {t:"end", id} after the
//                  last, which needs no pull
// A request that arrives before the core is ready waits for it. When the core failed to start, every waiting and later
// request is answered 503 with {"error": "...", "code": "ERR_CORE_NOT_STARTED"}, the reason in the error, as the
// Engine's client shows an error. The page reads the core's answer only when the relay has asked for a piece, so an
// answer the interface reads slowly waits in the core. A piece carries what the core has already written, joined, up to
// 64 KiB, so a stream of small writes travels in few messages; a write the page had to wait for leaves at once, on its
// own. The page holds at most a piece and what one read of the core's answer gave beyond it. (In the core it waits in
// the router's queue. The generate route waits for room there, so a long reply stays at its provider; a route that
// writes without waiting for "drain" can still fill it.) The relay asks for a few pieces at first (the test bed's
// relay asks for 16) and for one more each time the interface has taken one. The request's body moves the same way:
// the page asks for 4 pieces at a time, as the core reads them.
//
// Ending an exchange
// ------------------
//   page -> relay  {t:"error", id, message}    the exchange failed: before the head, the relay answers 502 with the
//                                               message; after it, the relay breaks the answer off as a dropped
//                                               connection does
//   relay -> page  {t:"cancel", id}            the interface left (Stop during a generation, a closed page) or its
//                                               upload broke off: the core sees its client go, as on a computer
// After {t:"end"} of the answer, an error or a cancel, neither side sends anything more for that id, and the relay
// drops the rest of an upload the core did not read. A relay whose core page goes away (reloaded, crashed, closed)
// fails every exchange in flight with it, as above, and holds or refuses new requests until a page says hello again.
// A page whose port goes away ends every exchange in flight as cancelled.
//
// Bodies are bounded. A request whose Content-Length is above the page's limit (256 MiB unless the page sets another,
// the router's own limit, MAX_UPLOAD_BYTES in core-startup.ts) is answered 413 before any piece is asked for. One with
// no length is counted as it arrives and answered 413 when it passes the limit, unless the core answered first; the
// core sees its client go. The router refuses a JSON or text body larger than the route allows on its own, with the
// same 413, as soon as its count passes the route's limit; it reads a multipart body as the route takes its files
// (host-router/multipart.ts), so an upload waits with the relay rather than in the page. One form has no limit here, as
// it has none on a computer: the profile ZIP (STREAMED_FORM), which its route writes to disk as it arrives. Most other
// routes hold the files they are sent, some of them many files, and the page's limit is what bounds those.
//
// Saving
// ------
//   relay -> page  {t:"flush", id, close?}     the app is pausing or ending: write every pending save now
//   page -> relay  {t:"closing", saved}        only with `close`: how far the page is, before its "flushed"
//   page -> relay  {t:"flushed", id, error?}   once written; `error` says what the storage refused
// With `close: true` the app ends the page next. Once the saves are written the page ends every exchange as cancelled and
// closes the core, which also writes what it keeps for a moment on its own (how often a lorebook's entries were used),
// and says "flushed" when that is done. After it the core answers nothing. The core's own closing may take seconds, so
// the page says {t:"closing", saved: false} as it begins, which a core that has not started yet does not, and
// {t:"closing", saved: true} once the saves are written. By these an app tells a page that is still writing from one that
// hangs. A relay that does not know the message drops it, as it drops any other.
// The page also flushes when it is hidden or unloaded, and says {t:"flushed", cause, error?}, with no id.
//
// For a person debugging
// ----------------------
//   relay -> page  {t:"stats", id}
//   page -> relay  {t:"stats", id, open, heldBytes, peakHeldBytes}
//     the exchanges in flight, and the bytes of answers the page holds now and at most since the last stats

/** The version of this protocol the page speaks. */
export const PROTOCOL_VERSION = 1;
/** The largest request body the page takes by default: the router's own (MAX_UPLOAD_BYTES in core-startup.ts). */
export const MAX_BODY_BYTES = 256 * 1024 * 1024;
/**
 * The route whose form may be larger: importing a profile, which writes its ZIP to disk as it arrives
 * (readProfileImportRequest() in backup.routes.ts). A route may be let past the limit only if it holds no file whole.
 */
const STREAMED_FORM = "/api/backup/import-profile";
/** The most bytes of an answer in one message. */
const ANSWER_PIECE = 64 * 1024;
/** The most bytes of a request's body the relay may send in one message. */
const BODY_PIECE = 1024 * 1024;
/** Pieces of a request's body the page asks for at a time. */
const BODY_WINDOW = 4;

/**
 * @typedef {{ postMessage(message: string | ArrayBuffer): void, addEventListener(type: "message" | "close", listener: (event: { data?: unknown }) => void): void }} Port
 * @typedef {{ method: string, path: string, headers: Array<[string, string]>, body: ReadableStream<Uint8Array> | null, signal: AbortSignal }} RelayedRequest
 * @typedef {{ status: number, statusText: string, headers: Array<[string, string]>, body: ReadableStream<Uint8Array> | null }} RelayedAnswer
 * @typedef {{ handleRelayed(request: RelayedRequest): Promise<RelayedAnswer>, flush(): Promise<void>, close(): Promise<void> }} ServedCore
 * @typedef {"starting" | "ready" | "failed"} CoreState
 * @typedef {object} Resume what an earlier serveCore on the same port left, for one that answers in its place: the
 *   core page's, when the core's worker stops (core-hop.mjs). The earlier one said hello already, so this one does not.
 * @property {{ t: "hello", version?: unknown, text?: unknown } | null} hello the relay's answer to that hello, if it came
 * @property {number[]} open the exchanges it left open, each ended with an error that gives `why`
 * @property {string} why
 */
/**
 * One exchange, from its request to the end of its answer.
 * @typedef {object} Exchange
 * @property {number} id
 * @property {AbortController} leave aborts the core's request when the interface leaves or the exchange ends early
 * @property {boolean} done
 * @property {boolean} headSent
 * @property {number} credits pieces of the answer the relay asked for and has not been sent
 * @property {ReadableStreamDefaultReader<Uint8Array> | null} reader the answer's body
 * @property {Uint8Array[]} held what the reads of the answer gave and no piece has carried yet
 * @property {number} heldBytes their bytes
 * @property {Promise<ReadableStreamReadResult<Uint8Array>> | null} reading a read of the answer that had not answered
 *   when the pump sent what it held
 * @property {boolean} ended the answer's body has no more
 * @property {boolean} pumping
 * @property {((piece: Uint8Array) => void) | null} bodyPiece the request's body, while it arrives
 * @property {(() => void) | null} bodyEnd
 * @property {((error: Error) => void) | null} bodyFail
 */

const encoder = new TextEncoder();

/** The current task's end, while one is asked for. @type {Promise<null> | null} */
let taskOver = null;
/** @type {{ port1: MessagePort & { ref?(): void, unref?(): void }, port2: MessagePort } | null} */
let taskChannel = null;
/** @type {(() => void) | null} */
let endTask = null;
/**
 * Resolves in a later task, after every microtask of this one, with null: a read of the core's answer that answers
 * before it found its bytes already written. One message on a channel of its own for each task that asks. (On Node,
 * in the checks, the channel keeps the process alive only while a message is on its way.)
 * @returns {Promise<null>}
 */
function laterTask() {
  if (taskOver) return taskOver;
  if (!taskChannel) {
    taskChannel = new MessageChannel();
    taskChannel.port1.onmessage = () => {
      const ended = endTask;
      taskOver = endTask = null;
      taskChannel?.port1.unref?.();
      ended?.();
    };
  }
  taskOver = new Promise((resolve) => (endTask = () => resolve(null)));
  taskChannel.port1.ref?.();
  taskChannel.port2.postMessage(null);
  return taskOver;
}

/**
 * Serves the core over `port`. Requests wait for `core`, which resolves with the started core or rejects with why it
 * did not start.
 * @param {Port} port
 * @param {{ core: Promise<ServedCore>, maxBodyBytes?: number, onState?: (state: CoreState, reason?: string) => void, resume?: Resume }} options
 *   onState: the page's own line of state, told the same as the relay; resume: answer in the place of an earlier
 *   serveCore on the same port
 */
export function serveCore(port, { core, maxBodyBytes = MAX_BODY_BYTES, onState, resume }) {
  /** @type {Map<number, Exchange>} */
  const exchanges = new Map();
  /** The core's own state, and why it failed. @type {CoreState} */
  let coreState = "starting";
  /** @type {string | undefined} */
  let coreReason;
  /** Whether the relay said hello with this version; null before its hello. @type {boolean | null} */
  let agreed = null;
  /** Why the page will not work with the relay: the versions differ. @type {string | undefined} */
  let mismatch;
  let text = false;
  let closed = false;
  let heldBytes = 0;
  let peakHeldBytes = 0;

  /** @param {Record<string, unknown>} message */
  const send = (message) => {
    if (!closed) port.postMessage(JSON.stringify(message));
  };
  /** @param {number} id @param {Uint8Array} bytes */
  const sendPiece = (id, bytes) => {
    if (closed) return;
    if (text) return send({ t: "piece", id, data: toBase64(bytes) });
    const frame = new Uint8Array(4 + bytes.byteLength);
    new DataView(frame.buffer).setUint32(0, id, true);
    frame.set(bytes, 4);
    port.postMessage(frame.buffer);
  };
  /** Tells the page and, once they agree, the relay what state the page is in. */
  const report = () => {
    const state = mismatch ? "failed" : coreState;
    const reason = mismatch ?? coreReason;
    onState?.(state, reason);
    if (agreed) send({ t: "state", state, ...(reason ? { reason } : {}) });
  };
  core.then(
    () => {
      coreState = "ready";
      report();
    },
    (/** @type {unknown} */ error) => {
      coreState = "failed";
      coreReason = messageOf(error);
      report();
    },
  );

  /** @param {number} delta */
  const hold = (delta) => {
    heldBytes += delta;
    peakHeldBytes = Math.max(peakHeldBytes, heldBytes);
  };
  /**
   * Ends an exchange: nothing more is sent or read for it. With `why`, it ended early, and the core sees its client go.
   * @param {Exchange} exchange @param {unknown} [why]
   */
  const finish = (exchange, why) => {
    if (exchange.done) return;
    exchange.done = true;
    exchanges.delete(exchange.id);
    hold(-exchange.heldBytes);
    exchange.held = [];
    exchange.heldBytes = 0;
    if (why === undefined) return;
    exchange.bodyFail?.(Object.assign(new Error(messageOf(why)), { code: "ECONNRESET" }));
    exchange.leave.abort(why);
    void exchange.reader?.cancel(why).catch(() => undefined);
  };
  /** @param {Exchange} exchange @param {unknown} error */
  const fail = (exchange, error) => {
    if (exchange.done) return;
    send({ t: "error", id: exchange.id, message: messageOf(error) });
    finish(exchange, error);
  };

  /** @param {Exchange} exchange @param {Uint8Array} bytes */
  const keep = (exchange, bytes) => {
    if (bytes.byteLength === 0) return;
    exchange.held.push(bytes);
    exchange.heldBytes += bytes.byteLength;
    hold(bytes.byteLength);
  };
  /** The next piece to send: what is held, joined, up to ANSWER_PIECE bytes. @param {Exchange} exchange */
  const take = (exchange) => {
    const size = Math.min(exchange.heldBytes, ANSWER_PIECE);
    const first = /** @type {Uint8Array} */ (exchange.held[0]);
    let piece;
    if (first.byteLength >= size) {
      piece = first.subarray(0, size);
      if (first.byteLength > size) exchange.held[0] = first.subarray(size);
      else exchange.held.shift();
    } else {
      piece = new Uint8Array(size);
      for (let at = 0; at < size;) {
        const next = /** @type {Uint8Array} */ (exchange.held[0]);
        const part = next.subarray(0, size - at);
        piece.set(part, at);
        at += part.byteLength;
        if (part.byteLength < next.byteLength) exchange.held[0] = next.subarray(part.byteLength);
        else exchange.held.shift();
      }
    }
    exchange.heldBytes -= size;
    hold(-size);
    return piece;
  };
  /**
   * The core's next read of the answer, and whether it waited for it: a read that answered within the task that asked
   * found it already written, one that waited is new.
   * @param {Exchange} exchange
   */
  const read = async (exchange) => {
    const reading = exchange.reading;
    exchange.reading = null;
    if (reading) return { ...(await reading), waited: true };
    let waited = false;
    void laterTask().then(() => (waited = true));
    const result = await /** @type {ReadableStreamDefaultReader<Uint8Array>} */ (exchange.reader).read();
    return { ...result, waited };
  };
  /**
   * Joins to what is held what the core has already written: reads that answer before this task ends, up to a piece's
   * worth. A read still waiting then is kept for the next piece; nothing waits for more.
   * @param {Exchange} exchange
   */
  const gather = async (exchange) => {
    const over = laterTask();
    while (exchange.heldBytes < ANSWER_PIECE && !exchange.ended && !exchange.done) {
      const reading =
        exchange.reading ?? /** @type {ReadableStreamDefaultReader<Uint8Array>} */ (exchange.reader).read();
      exchange.reading = null;
      const next = await Promise.race([reading, over]);
      if (next === null) {
        exchange.reading = reading;
        return;
      }
      if (exchange.done) return;
      if (next.done) exchange.ended = true;
      else keep(exchange, next.value);
    }
  };
  /**
   * Sends pieces of the answer while the relay has asked for them. A piece carries what the core has already written,
   * joined, up to 64 KiB, so a stream of small writes travels in few messages; a read that had to wait, as the first
   * token of a reply does, leaves at once on its own. The end goes as soon as the last piece has.
   * @param {Exchange} exchange
   */
  const pump = async (exchange) => {
    if (exchange.pumping || !exchange.reader) return;
    exchange.pumping = true;
    try {
      while (!exchange.done) {
        if (exchange.ended && exchange.heldBytes === 0) {
          send({ t: "end", id: exchange.id });
          finish(exchange);
          return;
        }
        if (exchange.credits <= 0) return;
        let alone = false;
        if (exchange.heldBytes === 0) {
          const { done, value, waited } = await read(exchange);
          if (exchange.done) return;
          if (done) exchange.ended = true;
          else keep(exchange, value);
          alone = waited;
        }
        if (!alone) await gather(exchange);
        if (exchange.done || exchange.heldBytes === 0) continue;
        exchange.credits -= 1;
        sendPiece(exchange.id, take(exchange));
      }
    } catch (error) {
      fail(exchange, error);
    } finally {
      exchange.pumping = false;
    }
  };

  /** Answers the exchange itself, in place of the core. @param {Exchange} exchange @param {number} status @param {object} json */
  const answerWith = (exchange, status, json) => {
    if (exchange.done || exchange.headSent) return;
    const bytes = encoder.encode(JSON.stringify(json));
    exchange.headSent = true;
    // The core's request is over; the answer goes out as the relay asks for it.
    exchange.leave.abort(new Error(`The core's page answered ${status} itself`));
    exchange.bodyFail?.(Object.assign(new Error("The request was answered before its body was read"), { status }));
    exchange.reader = new Response(bytes).body?.getReader() ?? null;
    send({
      t: "head",
      id: exchange.id,
      status,
      statusText: "",
      headers: [
        ["content-type", "application/json; charset=utf-8"],
        ["content-length", String(bytes.byteLength)],
        ["cache-control", "no-store"],
      ],
      body: true,
    });
    void pump(exchange);
  };

  /** @param {Exchange} exchange */
  const tooLarge = (exchange) =>
    answerWith(exchange, 413, {
      error: `The request's body is larger than the ${maxBodyBytes / 1024 / 1024} MiB the Engine takes on this device`,
      code: "FST_ERR_CTP_BODY_TOO_LARGE",
    });

  /**
   * The request's body as the core reads it: asks the relay for pieces as the core takes them.
   * @param {Exchange} exchange @param {number | null} declared @param {number} limit
   */
  const bodyOf = (exchange, declared, limit) => {
    let received = 0;
    let asked = 0;
    /** @type {(() => void) | undefined} */
    let wake;
    const woken = () => {
      const then = wake;
      wake = undefined;
      then?.();
    };
    return new ReadableStream(
      {
        start(controller) {
          exchange.bodyPiece = (piece) => {
            // A valid piece arrives only after a pull raised `asked`; one more would queue past the window.
            if (asked <= 0) {
              return fail(
                exchange,
                new Error(`The relay sent a piece of the body of ${exchange.id} the page did not ask for`),
              );
            }
            asked -= 1;
            received += piece.byteLength;
            if (piece.byteLength > BODY_PIECE) {
              fail(
                exchange,
                new Error(`The relay sent a piece of ${piece.byteLength} bytes; the most is ${BODY_PIECE}`),
              );
            } else if (declared !== null && received > declared) {
              fail(exchange, new Error(`The relay sent more of the body than its Content-Length of ${declared} bytes`));
            } else if (received > limit) {
              tooLarge(exchange);
            } else controller.enqueue(piece);
            woken();
          };
          exchange.bodyEnd = () => {
            exchange.bodyPiece = exchange.bodyEnd = exchange.bodyFail = null;
            controller.close();
            woken();
          };
          exchange.bodyFail = (error) => {
            exchange.bodyPiece = exchange.bodyEnd = exchange.bodyFail = null;
            controller.error(error);
            woken();
          };
        },
        pull(controller) {
          if (!exchange.bodyPiece) return;
          const more = (controller.desiredSize ?? 0) - asked;
          if (more > 0) {
            asked += more;
            send({ t: "pull", id: exchange.id, n: more });
          }
          return new Promise((resume) => (wake = resume));
        },
        cancel(why) {
          // The core stopped reading: the relay drops the rest once the answer ends.
          exchange.bodyPiece = exchange.bodyEnd = exchange.bodyFail = null;
          woken();
          void why;
        },
      },
      { highWaterMark: BODY_WINDOW },
    );
  };

  /** @param {any} message */
  const request = async (message) => {
    const id = message.id;
    const open = exchanges.get(id);
    if (open)
      return fail(open, new Error(`The relay sent a second request with the id ${id} while the first was open`));
    if (!Number.isInteger(id) || id < 1 || id > 0xffffffff) {
      send({ t: "error", id, message: `The relay sent a request with the id ${JSON.stringify(id)}` });
      return;
    }
    /** @type {Exchange} */
    const exchange = {
      id,
      leave: new AbortController(),
      done: false,
      headSent: false,
      credits: 0,
      reader: null,
      held: [],
      heldBytes: 0,
      reading: null,
      ended: false,
      pumping: false,
      bodyPiece: null,
      bodyEnd: null,
      bodyFail: null,
    };
    exchanges.set(id, exchange);
    /** @type {Array<[string, string]>} */
    const headers = Array.isArray(message.headers) ? message.headers : [];
    const header = (/** @type {string} */ wanted) =>
      headers.find(([name]) => String(name).toLowerCase() === wanted)?.[1];
    const length = header("content-length");
    const declared = length === undefined ? null : Number(length);
    const streamed =
      message.method === "POST" &&
      String(message.path).split("?", 1)[0] === STREAMED_FORM &&
      /^multipart\/form-data\b/iu.test(header("content-type") ?? "");
    const limit = streamed ? Infinity : maxBodyBytes;
    if (declared !== null && declared > limit) return tooLarge(exchange);
    const body = message.body ? bodyOf(exchange, Number.isFinite(declared) ? declared : null, limit) : null;
    let served;
    try {
      served = await core;
    } catch (error) {
      return answerWith(exchange, 503, {
        error: `The Engine's core could not start on this device: ${messageOf(error)}`,
        code: "ERR_CORE_NOT_STARTED",
      });
    }
    if (exchange.done) return;
    let answer;
    try {
      answer = await served.handleRelayed({
        method: String(message.method),
        path: String(message.path),
        headers,
        body,
        signal: exchange.leave.signal,
      });
    } catch (error) {
      if (!exchange.headSent) fail(exchange, error);
      return;
    }
    if (exchange.done || exchange.headSent) {
      void answer.body?.cancel().catch(() => undefined);
      return;
    }
    exchange.headSent = true;
    send({
      t: "head",
      id,
      status: answer.status,
      statusText: answer.statusText,
      headers: answer.headers,
      body: answer.body !== null,
    });
    if (!answer.body) {
      send({ t: "end", id });
      finish(exchange);
      return;
    }
    exchange.reader = answer.body.getReader();
    void pump(exchange);
  };

  /** Ends every exchange in flight as cancelled. @param {string} why */
  const cancelAll = (why) => {
    for (const exchange of [...exchanges.values()]) finish(exchange, new DOMException(why, "AbortError"));
  };
  /** @param {string} [cause] @param {number} [id] @param {boolean} [last] whether the core closes after it */
  const flush = async (cause, id, last) => {
    let error;
    try {
      const served = await core;
      if (last) send({ t: "closing", saved: false });
      // First, also when the core closes: close() waits for the answers still open before it saves.
      await served.flush();
      if (last) {
        send({ t: "closing", saved: true });
        cancelAll("The app ends the core");
        await served.close();
      }
    } catch (refused) {
      error = messageOf(refused);
    }
    send({ t: "flushed", ...(id === undefined ? { cause } : { id }), ...(error ? { error } : {}) });
    if (error) throw new Error(error);
  };

  /** Takes the relay's hello: the page works with it when their versions agree. @param {any} message */
  const agree = (message) => {
    if (message.version !== PROTOCOL_VERSION) {
      agreed = false;
      mismatch =
        `The app's relay speaks version ${message.version} of the core's protocol and this page speaks ` +
        `${PROTOCOL_VERSION}: the app and its core page come from different builds`;
    } else {
      agreed = true;
      mismatch = undefined;
      text = message.text === true;
    }
  };

  /** @param {any} message */
  const onText = (message) => {
    if (message.t === "hello") {
      for (const exchange of [...exchanges.values()]) finish(exchange, new Error("The relay started over"));
      agree(message);
      report();
      return;
    }
    if (!agreed) return;
    const exchange = exchanges.get(message.id);
    switch (message.t) {
      case "request":
        // A request the page cannot read (a header that is not a pair) ends its exchange, as a broken piece does.
        return void request(message).catch((/** @type {unknown} */ error) => {
          const open = exchanges.get(message.id);
          if (open) fail(open, error);
        });
      case "piece": {
        if (!exchange?.bodyPiece) return;
        let bytes;
        try {
          bytes = fromBase64(message.data);
        } catch {
          return fail(exchange, new Error(`The relay sent a piece of the body of ${exchange.id} that is not base64`));
        }
        return exchange.bodyPiece(bytes);
      }
      case "end":
        return exchange?.bodyEnd?.();
      case "pull":
        if (exchange && Number.isInteger(message.n) && message.n > 0) {
          exchange.credits += message.n;
          void pump(exchange);
        }
        return;
      case "cancel":
        if (exchange) finish(exchange, new DOMException("The interface left", "AbortError"));
        return;
      case "flush":
        return void flush(undefined, message.id, message.close === true).catch(() => undefined);
      case "stats":
        send({ t: "stats", id: message.id, open: exchanges.size, heldBytes, peakHeldBytes });
        peakHeldBytes = heldBytes;
        return;
      default:
    }
  };

  port.addEventListener("message", ({ data }) => {
    if (closed) return;
    if (data instanceof ArrayBuffer) {
      if (!agreed || data.byteLength < 4) return;
      exchanges.get(new DataView(data).getUint32(0, true))?.bodyPiece?.(new Uint8Array(data, 4));
      return;
    }
    if (typeof data !== "string") return;
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    if (message && typeof message === "object") onText(message);
  });
  if (!resume) send({ t: "hello", version: PROTOCOL_VERSION });
  else {
    if (resume.hello) agree(resume.hello);
    for (const id of resume.open) send({ t: "error", id, message: resume.why });
  }

  return {
    /** Writes every pending save and tells the relay, with what caused it. @param {string} cause */
    flush: (cause) => flush(cause),
    /** The port went away: every exchange in flight ends as cancelled. @param {string} why */
    close(why) {
      closed = true;
      cancelAll(why);
    },
  };
}

/** @param {unknown} error @returns {string} */
function messageOf(error) {
  if (error instanceof AggregateError && error.errors.length > 0) {
    return `${error.message}: ${error.errors.map(messageOf).join("; ")}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** @param {Uint8Array} bytes */
function toBase64(bytes) {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

/** Throws when `text` is not base64 text. @param {unknown} text */
function fromBase64(text) {
  if (typeof text !== "string") throw new TypeError("Not base64 text");
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
