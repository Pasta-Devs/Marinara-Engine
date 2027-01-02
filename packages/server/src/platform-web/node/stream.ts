// node:stream for the phone build (#11270): Readable, Writable and Transform for the calls the server's code makes, and
// pipeline() for node:stream/promises (./stream/promises.ts). The algorithms are Node's own (lib/internal/streams in
// Node 24: readable.js, writable.js, transform.js, destroy.js, end-of-stream.js, pipeline.js, from.js, compose.js),
// trimmed to those calls, so a caller sees what Node gives: Buffer chunks in byte mode, a read() that joins what is
// buffered, Readable.from() pulling one item at a time, highWaterMark backpressure on both sides, 'drain', 'finish',
// 'end', 'error' then 'close' in Node's order, an async iteration that a destroyed stream ends with its error, and a
// pipeline that destroys every stream in it when one fails and settles once, after each has finished or closed.
// Node's process.nextTick is a microtask here (the globals' queueMicrotask), which runs in turn with promise callbacks
// rather than before them, so an order that depends on that race can differ.
// A stream is read by async iteration, read(), resume(), compose() or pipeline(). The flowing mode that pipeline()
// and compose() use inside is not offered to callers: on("data"), on("readable"), pipe() and read(size) throw, as do
// the options and stream kinds nothing calls. Each throws an error that names what is missing, never a quiet difference.
// Node's licence notice for the code ported from it is in ./LICENSE.
// Ported code: Node.js (see scripts/ported-sources.json)
import type * as NodeStream from "node:stream";
import { invalidArgType } from "../out-of-range.js";
import type { StandsInFor } from "../shape.js";
import { Buffer, queueMicrotask as nextTick } from "./globals.js";
import type * as Web from "./stream.js";

export type Shape = StandsInFor<typeof Web, typeof NodeStream>;

type Listener = (...args: any[]) => void;
type ErrorCallback = (error?: Error | null) => void;
type TransformCallback = (error?: Error | null, data?: unknown) => void;
type StreamError = Error & { code?: string };
type AnyStream = Readable | Writable;

// The options the phone build takes; anything else given throws. Methods, so that Node's own option types fit them.
export type ReadableOptions = {
  objectMode?: boolean;
  highWaterMark?: number;
  read?(this: Readable, size: number): void;
  destroy?(this: Readable, error: Error | null, callback: ErrorCallback): void;
};
export type WritableOptions = {
  objectMode?: boolean;
  highWaterMark?: number;
  write?(this: Writable, chunk: any, encoding: BufferEncoding, callback: ErrorCallback): void;
  final?(this: Writable, callback: ErrorCallback): void;
  destroy?(this: Writable, error: Error | null, callback: ErrorCallback): void;
};
export type TransformOptions = {
  objectMode?: boolean;
  highWaterMark?: number;
  transform?(this: Transform, chunk: any, encoding: BufferEncoding, callback: TransformCallback): void;
  flush?(this: Transform, callback: TransformCallback): void;
  destroy?(this: Transform, error: Error | null, callback: ErrorCallback): void;
};

const READ_OPTIONS = new Set(["objectMode", "highWaterMark", "read", "destroy"]);
const WRITE_OPTIONS = new Set(["objectMode", "highWaterMark", "write", "final", "destroy"]);
const TRANSFORM_OPTIONS = new Set(["objectMode", "highWaterMark", "transform", "flush", "destroy"]);

const nodeError = (Kind: ErrorConstructor, code: string, message: string): StreamError =>
  Object.assign(new Kind(message), { code });
const unavailable = (what: string, instead: string) =>
  new Error(`node:stream ${what} is not available in the phone build: ${instead}`);
const notImplemented = (method: string) =>
  nodeError(Error, "ERR_METHOD_NOT_IMPLEMENTED", `The ${method} method is not implemented`);
const prematureClose = () => nodeError(Error, "ERR_STREAM_PREMATURE_CLOSE", "Premature close");
const destroyedError = (method: string) =>
  nodeError(Error, "ERR_STREAM_DESTROYED", `Cannot call ${method} after a stream was destroyed`);
const multipleCallback = () => nodeError(Error, "ERR_MULTIPLE_CALLBACK", "Callback called multiple times");
const nullValues = () => nodeError(TypeError, "ERR_STREAM_NULL_VALUES", "May not write null values to stream");
const abortError = () =>
  Object.assign(new Error("The operation was aborted"), { name: "AbortError", code: "ABORT_ERR" });
const nop = () => undefined;

const invalidChunk = (chunk: unknown) =>
  invalidArgType("chunk", "of type string or an instance of Buffer, TypedArray, or DataView", chunk);
const invalidListener = (listener: unknown) => invalidArgType("listener", "of type function", listener);

// ── Each stream's state, kept apart from the object so it has only the members Node's streams have ──────────────

type ReadSide = {
  objectMode: boolean;
  highWaterMark: number;
  buffer: unknown[];
  length: number;
  ended: boolean;
  endEmitted: boolean;
  reading: boolean;
  sync: boolean;
  needReadable: boolean;
  emittedReadable: boolean;
  readableListening: boolean;
  resumeScheduled: boolean;
  eofReadablePending: boolean;
  readingMore: boolean;
  /** Node's flowing: null until something reads or pauses the stream. */
  flowing: boolean | null;
  paused: boolean;
  hasPaused: boolean;
  dataListening: boolean;
  awaitDrain: AnyStream | null;
};
type PendingWrite = { chunk: unknown; encoding: BufferEncoding; callback: ErrorCallback };
type WriteSide = {
  objectMode: boolean;
  highWaterMark: number;
  length: number;
  writelen: number;
  writecb: ErrorCallback | null;
  writing: boolean;
  sync: boolean;
  expectWriteCb: boolean;
  buffered: PendingWrite[];
  bufferProcessing: boolean;
  needDrain: boolean;
  ending: boolean;
  ended: boolean;
  finalCalled: boolean;
  prefinished: boolean;
  finished: boolean;
  pendingcb: number;
  onFinished: ErrorCallback[];
  afterWritePending: boolean;
  afterWriteTick: { count: number; cb: ErrorCallback } | null;
  onwrite: ErrorCallback;
  /** A Transform's write callback, held until its reader asks for more. */
  held: (() => void) | null;
};
type Core = {
  listeners: Map<string | symbol, Listener[]>;
  read: ReadSide | null;
  write: WriteSide | null;
  destroyed: boolean;
  errored: StreamError | null;
  errorEmitted: boolean;
  closed: boolean;
  closeEmitted: boolean;
};

const cores = new WeakMap<object, Core>();

function coreOf(stream: object): Core {
  const core = cores.get(stream);
  if (!core) throw new TypeError("node:stream in the phone build: not one of its streams");
  return core;
}
const readOf = (stream: object) => coreOf(stream).read!;
const writeOf = (stream: object) => coreOf(stream).write!;

function sideOf(options: { objectMode?: boolean; highWaterMark?: number } | undefined) {
  const objectMode = options?.objectMode === true;
  const highWaterMark = options?.highWaterMark ?? (objectMode ? 16 : 64 * 1024);
  if (!Number.isInteger(highWaterMark) || highWaterMark < 0) {
    const error = new TypeError(`The property 'options.highWaterMark' is invalid. Received ${String(highWaterMark)}`);
    throw Object.assign(error, { code: "ERR_INVALID_ARG_VALUE" });
  }
  return { objectMode, highWaterMark };
}

function checkOptions(options: object | undefined, offered: Set<string>, kind: string) {
  for (const [name, value] of Object.entries(options ?? {})) {
    if (value !== undefined && !offered.has(name)) {
      throw unavailable(`new ${kind}({ ${name} })`, `it takes ${[...offered].join(", ")}`);
    }
  }
}

const sizeOf = (objectMode: boolean, chunk: unknown) => (objectMode ? 1 : (chunk as Uint8Array).length);
const asBuffer = (bytes: ArrayBufferView) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

// ── Events ───────────────────────────────────────────────────────────────────────────────────────────────────────

function addListener(stream: object, event: string | symbol, listener: Listener, first = false) {
  if (typeof listener !== "function") throw invalidListener(listener);
  const listeners = coreOf(stream).listeners;
  const list = listeners.get(event) ?? [];
  listeners.set(event, first ? [listener, ...list] : [...list, listener]);
}

function removeListener(stream: object, event: string | symbol, listener: Listener) {
  const listeners = coreOf(stream).listeners;
  const list = listeners.get(event) ?? [];
  // The last one added goes first, as on Node; the list is replaced, so an emit under way keeps the one it read.
  for (let at = list.length - 1; at >= 0; at -= 1) {
    if (list[at] === listener || (list[at] as { listener?: Listener }).listener === listener) {
      listeners.set(event, [...list.slice(0, at), ...list.slice(at + 1)]);
      return;
    }
  }
}

const listenerCount = (stream: object, event: string | symbol) => coreOf(stream).listeners.get(event)?.length ?? 0;

function onceListener(stream: object, event: string | symbol, listener: Listener): Listener {
  // An emit under way still holds the wrapper after it is removed, so a listener that emits the event again before
  // it would call it twice; the flag stops that, as Node's onceWrapper does.
  let fired = false;
  const once = Object.assign(
    function (this: unknown, ...args: unknown[]) {
      if (fired) return;
      fired = true;
      removeListener(stream, event, once);
      listener.apply(this, args);
    },
    { listener },
  );
  return once;
}

class Emitter {
  constructor() {
    cores.set(this, {
      listeners: new Map(),
      read: null,
      write: null,
      destroyed: false,
      errored: null,
      errorEmitted: false,
      closed: false,
      closeEmitted: false,
    });
  }

  on(event: string | symbol, listener: Listener): this {
    if ((event === "data" || event === "readable") && coreOf(this).read) {
      throw unavailable(`on("${event}")`, "iterate the stream, read() it or pass it to pipeline()");
    }
    addListener(this, event, listener);
    return this;
  }

  addListener(event: string | symbol, listener: Listener): this {
    return this.on(event, listener);
  }

  prependListener(event: string | symbol, listener: Listener): this {
    if ((event === "data" || event === "readable") && coreOf(this).read) {
      throw unavailable(`prependListener("${event}")`, "iterate the stream, read() it or pass it to pipeline()");
    }
    addListener(this, event, listener, true);
    return this;
  }

  once(event: string | symbol, listener: Listener): this {
    if (typeof listener !== "function") throw invalidListener(listener);
    return this.on(event, onceListener(this, event, listener));
  }

  off(event: string | symbol, listener: Listener): this {
    removeListener(this, event, listener);
    return this;
  }

  removeListener(event: string | symbol, listener: Listener): this {
    return this.off(event, listener);
  }

  listenerCount(event: string | symbol): number {
    return listenerCount(this, event);
  }

  /** Calls each listener in order. An 'error' nobody listens to is thrown, as Node's EventEmitter throws it. */
  emit(event: string | symbol, ...args: any[]): boolean {
    const listeners = coreOf(this).listeners.get(event) ?? [];
    if (listeners.length === 0 && event === "error") throw args[0];
    for (const listener of listeners) listener.apply(this, args);
    return listeners.length > 0;
  }
}

/** Readable.prototype.on for 'data' and 'readable', which only this file's pipe, compose and iterator add. */
function listen(stream: Readable, event: "data" | "readable", listener: Listener) {
  addListener(stream, event, listener);
  const read = readOf(stream);
  if (event === "data") {
    read.dataListening = true;
    read.readableListening = listenerCount(stream, "readable") > 0;
    if (read.flowing !== false) resumeStream(stream);
  } else if (!read.endEmitted && !read.readableListening) {
    read.readableListening = true;
    read.needReadable = true;
    read.flowing = false;
    read.emittedReadable = false;
    if (read.length) emitReadable(stream);
    else {
      if (read.eofReadablePending) {
        read.eofReadablePending = false;
        emitReadable(stream);
      }
      if (!read.reading) nextTick(() => readStream(stream, 0));
    }
  }
}

function unlisten(stream: Readable, event: "data" | "readable", listener: Listener) {
  removeListener(stream, event, listener);
  const read = readOf(stream);
  if (event === "readable") nextTick(() => updateReadableListening(stream));
  else if (listenerCount(stream, "data") === 0) read.dataListening = false;
}

function updateReadableListening(stream: Readable) {
  const read = readOf(stream);
  read.readableListening = listenerCount(stream, "readable") > 0;
  if (read.hasPaused && !read.paused && read.resumeScheduled) read.flowing = true;
  else if (read.dataListening) resumeStream(stream);
  else if (!read.readableListening) read.flowing = null;
}

// ── Destroying, shared by both sides ─────────────────────────────────────────────────────────────────────────────

/** Node's destroy(): marks the stream, runs _destroy, then emits 'error' (when there is one) and 'close'. */
function destroyStream(stream: AnyStream, error: Error | null | undefined, callback?: ErrorCallback) {
  const core = coreOf(stream);
  if (core.destroyed) {
    callback?.();
    return;
  }
  // Writable.prototype.destroy: writes still waiting, and end() callbacks, fail once the write under way is done.
  const write = core.write;
  if (write && (write.buffered.length > 0 || write.onFinished.length > 0)) nextTick(() => errorBuffer(stream));
  if (error && !core.errored) core.errored = error;
  core.destroyed = true;
  let called = false;
  const onDestroy = (reason?: Error | null) => {
    if (called) return;
    called = true;
    if (reason && !core.errored) core.errored = reason;
    core.closed = true;
    callback?.(reason);
    nextTick(() => {
      if (reason && !core.errorEmitted) {
        core.errorEmitted = true;
        stream.emit("error", reason);
      }
      core.closeEmitted = true;
      stream.emit("close");
    });
  };
  try {
    stream._destroy(error ?? null, onDestroy);
  } catch (thrown) {
    onDestroy(thrown as Error);
  }
}

/** Node's errorOrDestroy: a stream that destroys itself (all of them here) is destroyed with the error. */
function errorOrDestroy(stream: AnyStream, error: Error) {
  if (!coreOf(stream).destroyed) stream.destroy(error);
}

const isReadableNow = (stream: AnyStream) => coreOf(stream).read !== null && (stream as Readable).readable;
const isWritableNow = (stream: AnyStream) => coreOf(stream).write !== null && (stream as Writable).writable;

/** Node's destroyer(): destroys a stream that is not done, with AbortError when no error is given. */
function destroyer(stream: AnyStream, error: Error | null) {
  const core = coreOf(stream);
  if (core.destroyed) return;
  const finished = !isReadableNow(stream) && !isWritableNow(stream);
  stream.destroy(error ?? (finished ? null : abortError()));
}

// ── The readable side ────────────────────────────────────────────────────────────────────────────────────────────

const canPushMore = (read: ReadSide) => !read.ended && (read.length < read.highWaterMark || read.length === 0);

/** Node's readableAddChunk, for both modes. */
function pushChunk(stream: Readable, chunk: unknown, encoding?: BufferEncoding): boolean {
  const core = coreOf(stream);
  const read = core.read!;
  if (chunk === null) {
    read.reading = false;
    onEofChunk(stream);
    return false;
  }
  let kept = chunk;
  if (!read.objectMode) {
    if (typeof chunk === "string") kept = Buffer.from(chunk, encoding ?? "utf8");
    else if (!Buffer.isBuffer(chunk) && ArrayBuffer.isView(chunk)) kept = asBuffer(chunk);
    else if (!Buffer.isBuffer(chunk) && chunk !== undefined) {
      errorOrDestroy(stream, invalidChunk(chunk));
      return false;
    }
    if (!kept || (kept as Uint8Array).length <= 0) {
      read.reading = false;
      maybeReadMore(stream);
      return canPushMore(read);
    }
  }
  if (read.ended) {
    errorOrDestroy(stream, nodeError(Error, "ERR_STREAM_PUSH_AFTER_EOF", "stream.push() after EOF"));
    return false;
  }
  if (core.destroyed || core.errored) return false;
  read.reading = false;
  addChunk(stream, kept);
  return canPushMore(read);
}

function addChunk(stream: Readable, chunk: unknown) {
  const read = readOf(stream);
  if (read.flowing && read.length === 0 && !read.sync && read.dataListening) {
    read.awaitDrain = null;
    stream.emit("data", chunk);
  } else {
    read.length += sizeOf(read.objectMode, chunk);
    read.buffer.push(chunk);
    if (read.needReadable) emitReadable(stream);
  }
  maybeReadMore(stream);
}

function onEofChunk(stream: Readable) {
  const read = readOf(stream);
  if (read.ended) return;
  read.ended = true;
  if (read.sync) {
    if (read.flowing || read.needReadable || listenerCount(stream, "readable") > 0) emitReadable(stream);
    else read.eofReadablePending = true;
  } else {
    read.needReadable = false;
    read.emittedReadable = true;
    emitReadable_(stream);
  }
}

function emitReadable(stream: Readable) {
  const read = readOf(stream);
  read.needReadable = false;
  if (!read.emittedReadable) {
    read.emittedReadable = true;
    nextTick(() => emitReadable_(stream));
  }
}

function emitReadable_(stream: Readable) {
  const core = coreOf(stream);
  const read = core.read!;
  if (!core.destroyed && !core.errored && (read.length || read.ended)) {
    stream.emit("readable");
    read.emittedReadable = false;
  }
  if (!read.flowing && !read.ended && read.length <= read.highWaterMark) read.needReadable = true;
  flow(stream);
}

/** Node's maybeReadMore: after a chunk, reads ahead until the buffer reaches highWaterMark. */
function maybeReadMore(stream: Readable) {
  const read = readOf(stream);
  if (read.readingMore || read.reading) return;
  read.readingMore = true;
  nextTick(() => {
    while (!read.reading && !read.ended && (read.length < read.highWaterMark || (read.flowing && read.length === 0))) {
      const length = read.length;
      readStream(stream, 0);
      if (length === read.length) break;
    }
    read.readingMore = false;
  });
}

function howMuchToRead(read: ReadSide, n: number) {
  if (n <= 0 || (read.length === 0 && read.ended)) return 0;
  if (read.objectMode) return 1;
  if (Number.isNaN(n)) return read.flowing && read.length ? (read.buffer[0] as Uint8Array).length : read.length;
  if (n <= read.length) return n;
  return read.ended ? read.length : 0;
}

/** Node's fromList: `n` items or bytes from the front of the buffer, joined into one Buffer in byte mode. */
function fromList(read: ReadSide, n: number): unknown {
  if (read.length === 0) return null;
  if (read.objectMode) return read.buffer.shift();
  if (n >= read.length) {
    const chunk = read.buffer.length === 1 ? read.buffer[0] : Buffer.concat(read.buffer as Uint8Array[], read.length);
    read.buffer = [];
    return chunk;
  }
  const first = read.buffer[0] as Buffer;
  if (n === first.length) return read.buffer.shift();
  if (n < first.length) {
    read.buffer[0] = first.subarray(n);
    return first.subarray(0, n);
  }
  const joined = Buffer.concat(read.buffer as Uint8Array[], read.length);
  read.buffer = [joined.subarray(n)];
  return joined.subarray(0, n);
}

/** Node's Readable.prototype.read(n), with n undefined (everything buffered) or 0 (only fill the buffer). */
function readStream(stream: Readable, size?: number): unknown {
  const core = coreOf(stream);
  const read = core.read!;
  const nOrig = size === undefined ? NaN : size;
  let n = nOrig;
  if (n !== 0) {
    read.emittedReadable = false;
    read.eofReadablePending = false;
  }
  if (
    n === 0 &&
    read.needReadable &&
    ((read.highWaterMark !== 0 ? read.length >= read.highWaterMark : read.length > 0) || read.ended)
  ) {
    if (read.length === 0 && read.ended) endReadable(stream);
    else emitReadable(stream);
    return null;
  }
  n = howMuchToRead(read, n);
  if (n === 0 && read.ended) {
    if (read.length === 0) endReadable(stream);
    return null;
  }
  let doRead = read.needReadable;
  if (read.length === 0 || read.length - n < read.highWaterMark) doRead = true;
  if (read.reading || read.ended || core.destroyed || core.errored) doRead = false;
  else if (doRead) {
    read.reading = true;
    read.sync = true;
    if (read.length === 0) read.needReadable = true;
    try {
      stream._read(read.highWaterMark);
    } catch (error) {
      errorOrDestroy(stream, error as Error);
    }
    read.sync = false;
    if (!read.reading) n = howMuchToRead(read, nOrig);
  }
  const chunk = n > 0 ? fromList(read, n) : null;
  if (chunk === null) {
    if (read.length <= read.highWaterMark) read.needReadable = true;
    n = 0;
  } else {
    read.length -= n;
    read.awaitDrain = null;
  }
  if (read.length === 0) {
    if (!read.ended) read.needReadable = true;
    if (nOrig !== n && read.ended) endReadable(stream);
  }
  if (chunk !== null && !core.errorEmitted && !core.closeEmitted) stream.emit("data", chunk);
  return chunk;
}

function endReadable(stream: Readable) {
  const read = readOf(stream);
  if (read.endEmitted) return;
  read.ended = true;
  nextTick(() => {
    const core = coreOf(stream);
    if (core.errored || core.closeEmitted || read.endEmitted || read.length !== 0) return;
    read.endEmitted = true;
    stream.emit("end");
    if (!core.write || core.write.finished) stream.destroy();
  });
}

function flow(stream: Readable) {
  const read = readOf(stream);
  while (read.flowing && readStream(stream) !== null);
}

function resumeStream(stream: Readable) {
  const read = readOf(stream);
  if (!read.flowing) {
    read.flowing = !read.readableListening;
    if (!read.resumeScheduled) {
      read.resumeScheduled = true;
      nextTick(() => {
        if (!read.reading) readStream(stream, 0);
        read.resumeScheduled = false;
        stream.emit("resume");
        flow(stream);
        if (read.flowing && !read.reading) readStream(stream, 0);
      });
    }
  }
  read.hasPaused = true;
  read.paused = false;
}

function pauseStream(stream: Readable) {
  const read = readOf(stream);
  if (read.flowing !== false) {
    read.flowing = false;
    stream.emit("pause");
  }
  read.hasPaused = true;
  read.paused = true;
}

/** Node's Readable.prototype.pipe(dest, { end: false }), as pipeline() uses it: one destination, ended by the caller. */
function pipeInto(source: Readable, destination: Writable) {
  const read = readOf(source);
  let ondrain: (() => void) | null = null;
  let cleanedUp = false;
  const ondata = (chunk: unknown) => {
    try {
      if (destination.write(chunk) === false) pause();
    } catch (error) {
      destination.destroy(error as Error);
    }
  };
  const pause = () => {
    if (!cleanedUp) {
      read.awaitDrain = destination;
      pauseStream(source);
    }
    if (!ondrain) {
      ondrain = () => {
        if (read.awaitDrain === destination) read.awaitDrain = null;
        if (!read.awaitDrain && read.dataListening) resumeStream(source);
      };
      destination.on("drain", ondrain);
    }
  };
  const cleanup = () => {
    destination.off("close", onclose);
    destination.off("finish", onfinish);
    if (ondrain) destination.off("drain", ondrain);
    destination.off("error", onerror);
    source.off("end", unpipe);
    unlisten(source, "data", ondata);
    cleanedUp = true;
    if (ondrain && read.awaitDrain && destination.writableNeedDrain) ondrain();
  };
  const unpipe = () => {
    if (cleanedUp) return;
    pauseStream(source);
    cleanup();
  };
  const onerror = (error: Error) => {
    unpipe();
    destination.off("error", onerror);
    if (listenerCount(destination, "error") === 0) {
      if (!coreOf(destination).errorEmitted) errorOrDestroy(destination, error);
      else destination.emit("error", error);
    }
  };
  const onclose = () => {
    destination.off("finish", onfinish);
    unpipe();
  };
  const onfinish = () => {
    destination.off("close", onclose);
    unpipe();
  };
  if (read.endEmitted) nextTick(unpipe);
  else source.once("end", unpipe);
  listen(source, "data", ondata);
  destination.prependListener("error", onerror);
  destination.once("close", onclose);
  destination.once("finish", onfinish);
  if (destination.writableNeedDrain === true) pause();
  else if (!read.flowing) resumeStream(source);
}

/**
 * Node's async iterator of a readable: what read() gives, until the side ends; a stream destroyed with an error throws
 * it, one destroyed without throws ERR_STREAM_PREMATURE_CLOSE. The stream is destroyed once the loop ends, with
 * AbortError when it has not finished: a Transform whose writable side is still open too, as from Node 24.23
 * (nodejs/node#65986; 24.19 to 24.22 left it open).
 */
async function* iterate(stream: Readable): AsyncGenerator<any, undefined, undefined> {
  let callback: () => void = nop;
  const next = (resolve?: () => void) => {
    if (resolve) callback = resolve;
    else {
      callback();
      callback = nop;
    }
  };
  listen(stream, "readable", () => next());
  let error: Error | null | undefined;
  eos(stream, { writable: false }, (reason) => {
    error = reason ? (error ?? reason) : null;
    callback();
    callback = nop;
  });
  try {
    for (;;) {
      const chunk = stream.destroyed ? null : readStream(stream);
      if (chunk !== null) yield chunk;
      else if (error) throw error;
      else if (error === null) return undefined;
      else await new Promise<void>((resolve) => next(resolve));
    }
  } catch (thrown) {
    error = error ?? (thrown as Error);
    throw error;
  } finally {
    destroyer(stream, null);
  }
}

// ── The writable side ────────────────────────────────────────────────────────────────────────────────────────────

/** Node's _write(): the checks before a chunk is taken; an Error when the stream has ended or was destroyed. */
function writeChunk(
  stream: Writable,
  chunk: unknown,
  encoding?: BufferEncoding | ErrorCallback | null,
  cb?: ErrorCallback,
): boolean | Error {
  if (typeof encoding === "function") [cb, encoding] = [encoding, undefined];
  const callback = typeof cb === "function" ? cb : nop;
  const core = coreOf(stream);
  const write = core.write!;
  if (chunk === null) throw nullValues();
  let kept = chunk;
  let kind = (encoding || "utf8") as BufferEncoding;
  if (!write.objectMode) {
    if (typeof chunk === "string") kept = Buffer.from(chunk, kind);
    else if (!Buffer.isBuffer(chunk)) {
      if (!ArrayBuffer.isView(chunk)) throw invalidChunk(chunk);
      kept = asBuffer(chunk);
    }
    kind = "buffer" as BufferEncoding;
  }
  const error = write.ending
    ? nodeError(Error, "ERR_STREAM_WRITE_AFTER_END", "write after end")
    : core.destroyed
      ? destroyedError("write")
      : null;
  if (error) {
    nextTick(() => callback(error));
    errorOrDestroy(stream, error);
    return error;
  }
  write.pendingcb += 1;
  const length = sizeOf(write.objectMode, kept);
  write.length += length;
  if (write.writing || core.errored) write.buffered.push({ chunk: kept, encoding: kind, callback });
  else doWrite(stream, length, kept, kind, callback);
  const room = write.length < write.highWaterMark || write.length === 0;
  if (!room) write.needDrain = true;
  return room && !core.destroyed && !core.errored;
}

function doWrite(stream: Writable, length: number, chunk: unknown, encoding: BufferEncoding, cb: ErrorCallback) {
  const write = writeOf(stream);
  write.writelen = length;
  write.writecb = cb === nop ? null : cb;
  write.writing = true;
  write.sync = true;
  write.expectWriteCb = true;
  if (coreOf(stream).destroyed) write.onwrite(destroyedError("write"));
  else stream._write(chunk, encoding, write.onwrite);
  write.sync = false;
}

/** Node's onwrite: the callback _write calls. */
function onwrite(stream: Writable, error?: Error | null) {
  const core = coreOf(stream);
  const write = core.write!;
  if (!write.expectWriteCb) {
    errorOrDestroy(stream, multipleCallback());
    return;
  }
  const sync = write.sync;
  const cb = write.writecb ?? nop;
  write.writecb = null;
  write.writing = false;
  write.expectWriteCb = false;
  write.length -= write.writelen;
  write.writelen = 0;
  if (error) {
    if (!core.errored) core.errored = error;
    const failed = () => {
      write.pendingcb -= 1;
      cb(error);
      errorBuffer(stream);
      errorOrDestroy(stream, error);
    };
    if (sync) nextTick(failed);
    else failed();
    return;
  }
  if (write.buffered.length > 0) clearBuffer(stream);
  if (!sync) {
    afterWrite(stream, 1, cb);
    return;
  }
  const needTick = (write.needDrain && write.length === 0) || core.destroyed || cb !== nop;
  if (cb !== nop && write.afterWriteTick?.cb === cb) write.afterWriteTick.count += 1;
  else if (needTick && (cb !== nop || !write.afterWritePending)) {
    const tick = { count: 1, cb };
    if (cb !== nop) write.afterWriteTick = tick;
    write.afterWritePending = true;
    nextTick(() => {
      if (write.afterWriteTick === tick) write.afterWriteTick = null;
      afterWrite(stream, tick.count, cb);
    });
  } else {
    write.pendingcb -= 1;
    if (write.ending) finishMaybe(stream, true);
  }
}

function afterWrite(stream: Writable, count: number, cb: ErrorCallback) {
  const core = coreOf(stream);
  const write = core.write!;
  write.afterWritePending = false;
  if (write.needDrain && !write.ending && !core.destroyed && write.length === 0) {
    write.needDrain = false;
    stream.emit("drain");
  }
  for (; count > 0; count -= 1) {
    write.pendingcb -= 1;
    cb(null);
  }
  if (core.destroyed) errorBuffer(stream);
  if (write.ending) finishMaybe(stream, true);
}

/** Calls back every write still waiting, and every end() callback, with the stream's error. */
function errorBuffer(stream: AnyStream) {
  const core = coreOf(stream);
  const write = core.write!;
  if (write.writing) return;
  for (const pending of write.buffered.splice(0)) {
    write.length -= sizeOf(write.objectMode, pending.chunk);
    pending.callback(core.errored ?? destroyedError("write"));
  }
  callFinished(write, core.errored ?? destroyedError("end"));
}

/** Hands waiting chunks to _write one at a time; a write that calls back at once lets the next go in the same turn. */
function clearBuffer(stream: Writable) {
  const write = writeOf(stream);
  if (coreOf(stream).destroyed || write.bufferProcessing || write.buffered.length === 0) return;
  write.bufferProcessing = true;
  let taken = 0;
  do {
    const { chunk, encoding, callback } = write.buffered[taken]!;
    taken += 1;
    doWrite(stream, sizeOf(write.objectMode, chunk), chunk, encoding, callback);
  } while (taken < write.buffered.length && !write.writing);
  write.buffered.splice(0, taken);
  write.bufferProcessing = false;
}

function callFinished(write: WriteSide, error: Error | null) {
  for (const callback of write.onFinished.splice(0)) callback(error);
}

function needFinish(stream: AnyStream) {
  const core = coreOf(stream);
  const write = core.write!;
  return (
    write.ending &&
    !core.destroyed &&
    !write.finished &&
    !write.writing &&
    !core.errorEmitted &&
    !core.closeEmitted &&
    !core.errored &&
    write.buffered.length === 0 &&
    write.length === 0
  );
}

/** After end() and the last write: _final, then 'prefinish' and 'finish', then destroyed once its readable side ended. */
function finishMaybe(stream: Writable, sync: boolean) {
  const write = writeOf(stream);
  if (!needFinish(stream)) return;
  prefinish(stream);
  if (write.pendingcb !== 0) return;
  if (sync) {
    write.pendingcb += 1;
    nextTick(() => {
      if (needFinish(stream)) finish(stream);
      else write.pendingcb -= 1;
    });
  } else if (needFinish(stream)) {
    write.pendingcb += 1;
    finish(stream);
  }
}

function prefinish(stream: Writable) {
  const core = coreOf(stream);
  const write = core.write!;
  if (write.prefinished || write.finalCalled) return;
  if (typeof stream._final !== "function" || core.destroyed) {
    write.finalCalled = true;
    write.prefinished = true;
    stream.emit("prefinish");
    return;
  }
  write.finalCalled = true;
  write.sync = true;
  write.pendingcb += 1;
  const onFinal = (error?: Error | null) => {
    if (write.prefinished) {
      errorOrDestroy(stream, error ?? multipleCallback());
      return;
    }
    write.pendingcb -= 1;
    if (error) {
      callFinished(write, error);
      errorOrDestroy(stream, error);
    } else if (needFinish(stream)) {
      write.prefinished = true;
      stream.emit("prefinish");
      write.pendingcb += 1;
      nextTick(() => finish(stream));
    }
  };
  try {
    stream._final(onFinal);
  } catch (error) {
    onFinal(error as Error);
  }
  write.sync = false;
}

function finish(stream: Writable) {
  const core = coreOf(stream);
  const write = core.write!;
  write.pendingcb -= 1;
  write.finished = true;
  callFinished(write, null);
  stream.emit("finish");
  if (!core.read || core.read.endEmitted) stream.destroy();
}

function endWrite(stream: Writable, chunk?: unknown, encoding?: unknown, cb?: unknown) {
  if (typeof chunk === "function") [cb, chunk, encoding] = [chunk, null, null];
  else if (typeof encoding === "function") [cb, encoding] = [encoding, null];
  const core = coreOf(stream);
  const write = core.write!;
  let error: Error | null = null;
  if (chunk !== null && chunk !== undefined) {
    const written = writeChunk(stream, chunk, encoding as BufferEncoding | null);
    if (written instanceof Error) error = written;
  }
  if (error) {
    // The write's error is the callback's too.
  } else if (!write.ending && !core.errored) {
    write.ending = true;
    finishMaybe(stream, true);
    write.ended = true;
  } else if (write.finished) {
    error = nodeError(Error, "ERR_STREAM_ALREADY_FINISHED", "Cannot call end after a stream was finished");
  } else if (core.destroyed) {
    error = destroyedError("end");
  }
  if (typeof cb === "function") {
    const callback = cb as ErrorCallback;
    if (error) nextTick(() => callback(error));
    else if (core.errored) nextTick(() => callback(core.errored));
    else if (write.finished) nextTick(() => callback(null));
    else write.onFinished.push(callback);
  }
  return stream;
}

// ── The classes ──────────────────────────────────────────────────────────────────────────────────────────────────

function readSide(stream: object, options: { objectMode?: boolean; highWaterMark?: number } | undefined) {
  coreOf(stream).read = {
    ...sideOf(options),
    buffer: [],
    length: 0,
    ended: false,
    endEmitted: false,
    reading: false,
    sync: true,
    needReadable: false,
    emittedReadable: false,
    readableListening: false,
    resumeScheduled: false,
    eofReadablePending: false,
    readingMore: false,
    flowing: null,
    paused: true,
    hasPaused: false,
    dataListening: false,
    awaitDrain: null,
  };
}

function writeSide(stream: Writable, options: { objectMode?: boolean; highWaterMark?: number } | undefined) {
  coreOf(stream).write = {
    ...sideOf(options),
    length: 0,
    writelen: 0,
    writecb: null,
    writing: false,
    sync: true,
    expectWriteCb: false,
    buffered: [],
    bufferProcessing: false,
    needDrain: false,
    ending: false,
    ended: false,
    finalCalled: false,
    prefinished: false,
    finished: false,
    pendingcb: 0,
    onFinished: [],
    afterWritePending: false,
    afterWriteTick: null,
    onwrite: (error) => onwrite(stream, error),
    held: null,
  };
}

export class Readable extends Emitter {
  constructor(options?: ReadableOptions) {
    super();
    if (!(this instanceof Transform)) checkOptions(options, READ_OPTIONS, "Readable");
    readSide(this, options);
    if (options?.read) this._read = options.read;
    if (options?.destroy) this._destroy = options.destroy as Readable["_destroy"];
  }

  /**
   * Node's Readable.from: a stream over an iterable or async iterable that asks for the next item only when the stream
   * wants more (highWaterMark 1 unless given), in object mode unless told otherwise. A string or Buffer is one chunk.
   * Destroying it with an error throws the error into the iterator, and destroying it returns the iterator.
   */
  static from(iterable: Iterable<unknown> | AsyncIterable<unknown>, options?: ReadableOptions): Readable {
    if (typeof iterable === "string" || Buffer.isBuffer(iterable)) {
      return new Readable({
        objectMode: true,
        ...options,
        read() {
          this.push(iterable);
          this.push(null);
        },
      });
    }
    const source = iterable as Partial<AsyncIterable<unknown> & Iterable<unknown>> | null | undefined;
    const isAsync = typeof source?.[Symbol.asyncIterator] === "function";
    if (!isAsync && typeof source?.[Symbol.iterator] !== "function") {
      throw invalidArgType("iterable", "an instance of Iterable", source);
    }
    // The sync and async iterators' methods, called as each kind is called below.
    const iterator = (isAsync ? source![Symbol.asyncIterator]!() : source![Symbol.iterator]!()) as {
      next(): any;
      throw?(error: Error): any;
      return?(): any;
    };
    const readable = new Readable({ objectMode: true, highWaterMark: 1, ...options });
    let reading = false;
    let asyncValues = false;
    const pushed = (value: unknown) => {
      if (value === null) {
        reading = false;
        throw nullValues();
      }
      if (readable.push(value)) return true;
      reading = false;
      return false;
    };
    const nextAsync = async () => {
      for (;;) {
        try {
          const { value, done } = isAsync ? await iterator.next() : iterator.next();
          if (done) {
            readable.push(null);
            return;
          }
          if (pushed(isAsync ? value : isThenable(value) ? await value : value)) continue;
        } catch (error) {
          readable.destroy(error as Error);
        }
        return;
      }
    };
    const nextSync = () => {
      for (;;) {
        try {
          const { value, done } = iterator.next();
          if (done) {
            readable.push(null);
            return;
          }
          if (isThenable(value)) {
            // Node goes on asynchronously once a sync iterator gives a promise.
            asyncValues = true;
            void Promise.resolve(value).then(
              (resolved) => {
                try {
                  if (pushed(resolved)) void nextAsync();
                } catch (error) {
                  readable.destroy(error as Error);
                }
              },
              (error: Error) => readable.destroy(error),
            );
            return;
          }
          if (pushed(value)) continue;
        } catch (error) {
          readable.destroy(error as Error);
        }
        return;
      }
    };
    readable._read = () => {
      if (reading) return;
      reading = true;
      if (isAsync || asyncValues) void nextAsync();
      else nextSync();
    };
    const close = async (error: Error | null) => {
      if (error && typeof iterator.throw === "function") {
        const { value, done } = await iterator.throw(error);
        await value;
        if (done) return;
      }
      if (typeof iterator.return === "function") await (await iterator.return()).value;
    };
    // The destroy option, when given, runs first, and its error is the one the iterator gets, as on Node.
    const ownDestroy = readable._destroy;
    readable._destroy = function (this: Readable, error, callback) {
      ownDestroy.call(this, error, (destroyError) => {
        const reason = destroyError || error;
        close(reason).then(
          () => nextTick(() => callback(reason)),
          (thrown: Error) => nextTick(() => callback(reason ?? thrown)),
        );
      });
    };
    return readable;
  }

  _read(_size: number): void {
    throw notImplemented("_read()");
  }

  _destroy(error: Error | null, callback: ErrorCallback): void {
    callback(error);
  }

  push(chunk: any, encoding?: BufferEncoding): boolean {
    return pushChunk(this, chunk, encoding);
  }

  /** Everything buffered, joined in byte mode, or the next item in object mode; null when nothing is buffered yet. */
  read(size?: number): any {
    if (size !== undefined)
      throw unavailable("readable.read(size)", "call read() without a size, or iterate the stream");
    return readStream(this);
  }

  /** Reads the stream to its end and drops what it reads, as Node's resume() does with nobody listening for data. */
  resume(): this {
    resumeStream(this);
    return this;
  }

  pipe<Destination extends NodeJS.WritableStream>(
    _destination: Destination,
    _options?: { end?: boolean },
  ): Destination {
    throw unavailable("readable.pipe()", "use pipeline() from node:stream/promises, or iterate the stream");
  }

  destroy(error?: Error | null): this {
    destroyStream(this, error);
    return this;
  }

  /**
   * Node's readable.compose(transform): a readable stream of what `transform` makes of this one. The two are piped
   * together, a failure in either destroys the composed stream with its error, and destroying the composed stream
   * destroys both, then closes once they have.
   */
  compose(stream: Transform, options?: undefined): Readable {
    if (options !== undefined) throw unavailable("readable.compose() options", "destroy the composed stream instead");
    if (!(stream instanceof Transform)) {
      throw unavailable("readable.compose() with anything but a Transform", "compose a Transform");
    }
    const tail = stream;
    let onclose: ErrorCallback | null | undefined;
    const composed = new Readable({ objectMode: tail.readableObjectMode });
    pipelineStreams([this, tail], (error) => {
      const callback = onclose;
      onclose = null;
      if (callback) callback(error);
      else if (error) composed.destroy(error);
    });
    composed._read = () => resumeStream(tail);
    listen(tail, "data", (chunk: unknown) => {
      if (!composed.push(chunk)) pauseStream(tail);
    });
    tail.on("end", () => composed.push(null));
    composed._destroy = (error, callback) => {
      const reason = !error && onclose !== null ? abortError() : error;
      destroyer(tail, reason);
      if (onclose === null) callback(reason);
      else onclose = callback;
    };
    return composed;
  }

  [Symbol.asyncIterator](): NodeJS.AsyncIterator<any> {
    return iterate(this);
  }

  get destroyed(): boolean {
    return coreOf(this).destroyed;
  }
  get closed(): boolean {
    return coreOf(this).closed;
  }
  get errored(): Error | null {
    return coreOf(this).errored;
  }
  get readable(): boolean {
    const core = coreOf(this);
    return !core.destroyed && !core.errorEmitted && !core.read!.endEmitted;
  }
  get readableEnded(): boolean {
    return readOf(this).endEmitted;
  }
  get readableLength(): number {
    return readOf(this).length;
  }
  get readableHighWaterMark(): number {
    return readOf(this).highWaterMark;
  }
  get readableObjectMode(): boolean {
    return readOf(this).objectMode;
  }
}

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  !!value && typeof (value as { then?: unknown }).then === "function";

/** The writable side, shared by Writable and Transform. */
const writableMembers = {
  write(this: Writable, chunk: any, encoding?: BufferEncoding | ErrorCallback, callback?: ErrorCallback): boolean {
    return writeChunk(this, chunk, encoding, callback) === true;
  },
  end(this: Writable, chunk?: any, encoding?: any, callback?: any): Writable {
    return endWrite(this, chunk, encoding, callback);
  },
  get writable(): boolean {
    const core = coreOf(this);
    return !core.destroyed && !core.errored && !core.write!.ending && !core.write!.ended;
  },
  get writableEnded(): boolean {
    return writeOf(this).ending;
  },
  get writableFinished(): boolean {
    return writeOf(this).finished;
  },
  get writableNeedDrain(): boolean {
    const write = writeOf(this);
    return !coreOf(this).destroyed && !write.ending && write.needDrain;
  },
  get writableLength(): number {
    return writeOf(this).length;
  },
  get writableHighWaterMark(): number {
    return writeOf(this).highWaterMark;
  },
  get writableObjectMode(): boolean {
    return writeOf(this).objectMode;
  },
};

export interface Writable {
  write(chunk: any, callback?: ErrorCallback): boolean;
  write(chunk: any, encoding: BufferEncoding, callback?: ErrorCallback): boolean;
  end(callback?: () => void): this;
  end(chunk: any, callback?: () => void): this;
  end(chunk: any, encoding: BufferEncoding, callback?: () => void): this;
  readonly writable: boolean;
  readonly writableEnded: boolean;
  readonly writableFinished: boolean;
  readonly writableNeedDrain: boolean;
  readonly writableLength: number;
  readonly writableHighWaterMark: number;
  readonly writableObjectMode: boolean;
}

export class Writable extends Emitter {
  constructor(options?: WritableOptions) {
    super();
    checkOptions(options, WRITE_OPTIONS, "Writable");
    writeSide(this, options);
    if (options?.write) this._write = options.write;
    if (options?.final) this._final = options.final;
    if (options?.destroy) this._destroy = options.destroy as Writable["_destroy"];
  }

  _write(_chunk: any, _encoding: BufferEncoding, _callback: ErrorCallback): void {
    throw notImplemented("_write()");
  }

  /** Called once after end() and the last write; Node's Writable has none unless given one. */
  _final?(callback: ErrorCallback): void;

  _destroy(error: Error | null, callback: ErrorCallback): void {
    callback(error);
  }

  destroy(error?: Error | null): this {
    destroyStream(this, error);
    return this;
  }

  get destroyed(): boolean {
    return coreOf(this).destroyed;
  }
  get closed(): boolean {
    return coreOf(this).closed;
  }
  get errored(): Error | null {
    return coreOf(this).errored;
  }
}
Object.defineProperties(Writable.prototype, Object.getOwnPropertyDescriptors(writableMembers));

export interface Transform extends Pick<
  Writable,
  | "write"
  | "end"
  | "writable"
  | "writableEnded"
  | "writableFinished"
  | "writableNeedDrain"
  | "writableLength"
  | "writableHighWaterMark"
  | "writableObjectMode"
> {}

/** Node's Transform final(): _flush, then the end of the readable side. Without `callback`, a failure destroys. */
function transformFinal(this: Transform, callback?: ErrorCallback) {
  if (typeof this._flush !== "function" || this.destroyed) {
    this.push(null);
    callback?.();
    return;
  }
  this._flush((error, data) => {
    if (error) {
      if (callback) callback(error);
      else this.destroy(error);
      return;
    }
    if (data !== null && data !== undefined) this.push(data);
    this.push(null);
    callback?.();
  });
}

/**
 * Node's Transform: what is written goes through _transform, and what it pushes is read. A write's callback waits while
 * the readable side is full, until a reader asks for more; end() runs _flush and then ends the readable side. A class
 * with its own _final (as zlib's streams have) flushes on 'prefinish' instead, so 'finish' comes before the flush.
 */
export class Transform extends Readable {
  constructor(options?: TransformOptions) {
    super(options as ReadableOptions);
    checkOptions(options, TRANSFORM_OPTIONS, "Transform");
    writeSide(this as unknown as Writable, options);
    readOf(this).sync = false;
    if (options?.transform) this._transform = options.transform;
    if (options?.flush) this._flush = options.flush;
    this.on("prefinish", () => {
      if (this._final !== transformFinal) transformFinal.call(this);
    });
  }

  _transform(_chunk: any, _encoding: BufferEncoding, _callback: TransformCallback): void {
    throw notImplemented("_transform()");
  }

  _flush?(callback: TransformCallback): void;

  _write(chunk: any, encoding: BufferEncoding, callback: ErrorCallback): void {
    const read = readOf(this);
    const write = writeOf(this);
    const length = read.length;
    this._transform(chunk, encoding, (error, data) => {
      if (error) {
        callback(error);
        return;
      }
      if (data !== null && data !== undefined) this.push(data);
      if (read.ended) nextTick(() => callback());
      else if (write.ended || length === read.length || read.length < read.highWaterMark) callback();
      else write.held = callback;
    });
  }

  _read(_size: number): void {
    const write = writeOf(this);
    const held = write.held;
    write.held = null;
    held?.();
  }

  _final(callback: ErrorCallback): void {
    transformFinal.call(this, callback);
  }
}
Transform.prototype._final = transformFinal as Transform["_final"];
for (const name of Object.keys(Object.getOwnPropertyDescriptors(writableMembers))) {
  Object.defineProperty(Transform.prototype, name, Object.getOwnPropertyDescriptor(writableMembers, name)!);
}

// ── Watching a stream finish, and pipeline() ─────────────────────────────────────────────────────────────────────

const hasRead = (stream: unknown): stream is Readable => isStream(stream) && coreOf(stream).read !== null;
const hasWrite = (stream: unknown): stream is Writable => isStream(stream) && coreOf(stream).write !== null;
const isStream = (value: unknown): value is AnyStream => !!value && cores.has(value as object);

function readableFinished(stream: AnyStream, strict: boolean) {
  const core = coreOf(stream);
  if (!core.read || core.errored) return false;
  return core.read.endEmitted || (!strict && core.read.ended && core.read.length === 0);
}
function writableFinished(stream: AnyStream, strict: boolean) {
  const core = coreOf(stream);
  if (!core.write || core.errored) return false;
  return core.write.finished || (!strict && core.write.ended && core.write.length === 0);
}

/** What end-of-stream reports for a stream that closed: its error, a premature close, or nothing. */
function closeError(stream: AnyStream, readable: boolean, readDone: boolean, writable: boolean, writeDone: boolean) {
  const core = coreOf(stream);
  if (core.errored) return core.errored;
  if (readable && !readDone && core.read && !readableFinished(stream, false)) return prematureClose();
  if (writable && !writeDone && !writableFinished(stream, false)) return prematureClose();
  return null;
}

/**
 * Node's eos (finished): calls back once the sides asked for are done, or with the stream's error, or with
 * ERR_STREAM_PREMATURE_CLOSE when it closes before they are. A watch that covers every side the stream has waits for
 * its 'close' as well. Returns what removes the watch.
 */
function eos(stream: AnyStream, options: { readable?: boolean; writable?: boolean }, callback: ErrorCallback) {
  const core = coreOf(stream);
  const readable = options.readable ?? core.read !== null;
  const writable = options.writable ?? core.write !== null;
  let willEmitClose = !core.closed && (core.read !== null) === readable && (core.write !== null) === writable;
  let writeDone = writableFinished(stream, false);
  let readDone = readableFinished(stream, false);
  const isReadable = () => (core.read ? isReadableNow(stream) && !readableFinished(stream, true) : null);
  const isWritable = () => (core.write ? isWritableNow(stream) && !core.write.ending : null);
  let immediate: Error | null | undefined;
  if (core.closed) immediate = closeError(stream, readable, readDone, writable, writeDone);
  else if (core.errorEmitted) {
    if (!willEmitClose) immediate = core.errored;
  } else if (
    !readable &&
    (!willEmitClose || isReadable()) &&
    (writeDone || isWritable() === false) &&
    (!core.write || core.write.pendingcb === 0)
  ) {
    immediate = core.errored;
  } else if (!writable && (!willEmitClose || isWritable()) && (readDone || isReadable() === false)) {
    immediate = core.errored;
  }
  if (immediate !== undefined) {
    let call: ErrorCallback = callback;
    addListener(stream, "error", nop);
    nextTick(() => call(immediate));
    return () => {
      call = nop;
      removeListener(stream, "error", nop);
    };
  }
  let done = false;
  const call = (error?: Error | null) => {
    if (done) return;
    done = true;
    if (error) callback(error);
    else callback();
  };
  const onfinish = () => {
    writeDone = true;
    if (core.destroyed) willEmitClose = false;
    if (willEmitClose && (!(stream as Readable).readable || readable)) return;
    if (!readable || readDone) call();
  };
  const onend = () => {
    readDone = true;
    if (core.destroyed) willEmitClose = false;
    if (willEmitClose && (!(stream as Writable).writable || writable)) return;
    if (!writable || writeDone) call();
  };
  const onerror = (error: Error) => call(error);
  const onclose = () => call(closeError(stream, readable, readDone, writable, writeDone));
  addListener(stream, "end", onend);
  addListener(stream, "finish", onfinish);
  addListener(stream, "error", onerror);
  addListener(stream, "close", onclose);
  return () => {
    done = true;
    removeListener(stream, "finish", onfinish);
    removeListener(stream, "end", onend);
    removeListener(stream, "error", onerror);
    removeListener(stream, "close", onclose);
  };
}

/** Node's pumpToNode: an iterable source written into a stream, waiting for 'drain', then ended. */
async function pumpIterable(
  source: AsyncIterable<unknown> | Iterable<unknown>,
  destination: Writable,
  finish: ErrorCallback,
) {
  let error: Error | undefined;
  let onresolve: (() => void) | null = null;
  const resume = (reason?: Error | null) => {
    if (reason) error = reason;
    const callback = onresolve;
    onresolve = null;
    callback?.();
  };
  const wait = () =>
    new Promise<void>((resolve, reject) => {
      if (error) reject(error);
      else onresolve = () => (error ? reject(error) : resolve());
    });
  // Node hears from eos on a later tick, which comes after a source that is already done has been read; here it can
  // come before the last wait begins, so a destination that has finished is remembered for it.
  let finished = false;
  destination.on("drain", resume);
  const cleanup = eos(destination, { readable: false }, (reason) => {
    finished = !reason;
    resume(reason);
  });
  try {
    if (destination.writableNeedDrain) await wait();
    for await (const chunk of source) if (!destination.write(chunk)) await wait();
    destination.end();
    if (!finished) await wait();
    finish();
  } catch (thrown) {
    finish(error !== thrown ? (error ?? (thrown as Error)) : (thrown as Error));
  } finally {
    cleanup();
    destination.off("drain", resume);
  }
}

/** Node's pipe() inside pipeline: the source flows into the destination, which pipeline ends after the source's end. */
function pipeStreams(source: Readable, destination: Writable, finish: ErrorCallback, onlyError: ErrorCallback) {
  let ended = false;
  destination.on("close", () => {
    if (!ended) onlyError(prematureClose());
  });
  pipeInto(source, destination);
  const end = () => {
    ended = true;
    destination.end();
  };
  if (readableFinished(source, true)) nextTick(end);
  else source.once("end", end);
  eos(source, { readable: true, writable: false }, (error) => {
    const core = coreOf(source);
    if (
      (error as StreamError | undefined)?.code === "ERR_STREAM_PREMATURE_CLOSE" &&
      core.read!.ended &&
      !core.errored &&
      !core.errorEmitted
    ) {
      source.once("end", finish).once("error", finish);
    } else finish(error);
  });
  eos(destination, { readable: false, writable: true }, finish);
}

const isIterable = (value: unknown): value is AsyncIterable<unknown> | Iterable<unknown> =>
  typeof value === "object" &&
  value !== null &&
  (typeof (value as AsyncIterable<unknown>)[Symbol.asyncIterator] === "function" ||
    typeof (value as Iterable<unknown>)[Symbol.iterator] === "function");

function checkPipeline(streams: unknown[]) {
  if (streams.length < 2) {
    throw nodeError(TypeError, "ERR_MISSING_ARGS", 'The "streams" argument must be specified');
  }
  const last = streams.length - 1;
  for (const [at, stream] of streams.entries()) {
    const ok =
      at === 0
        ? hasRead(stream) || (!isStream(stream) && isIterable(stream))
        : hasWrite(stream) && (at === last || hasRead(stream));
    if (ok) continue;
    const what = at === 0 ? "the source" : at === last ? "the destination" : `stream ${at + 1}`;
    throw unavailable(
      `pipeline() with ${typeof stream === "function" ? "a function" : "this value"} as ${what}`,
      "it takes a readable stream or an iterable first, then the phone build's Transform and Writable streams",
    );
  }
  // As Node's pipeline: a stream is not piped into one that has closed or been destroyed, which would never drain. An
  // iterable source is not checked, on Node either.
  for (let at = 0; at < last; at += 1) {
    const next = coreOf(streams[at + 1] as object);
    if (isStream(streams[at]) && (next.closed || next.destroyed)) {
      throw nodeError(Error, "ERR_STREAM_UNABLE_TO_PIPE", "Cannot pipe to a closed or destroyed stream");
    }
  }
}

/** Node's pipelineImpl for streams and an iterable source: calls back once, after every stream finished or failed. */
function pipelineStreams(streams: unknown[], callback: ErrorCallback) {
  checkPipeline(streams);
  const last = streams.length - 1;
  let error: StreamError | undefined;
  let finishCount = 0;
  const destroys: ((reason?: Error) => void)[] = [];
  const finishImpl = (reason: Error | null | undefined, final: boolean) => {
    if (reason && (!error || error.code === "ERR_STREAM_PREMATURE_CLOSE" || error.name === "AbortError")) {
      error = reason;
    }
    if (!error && !final) return;
    while (destroys.length > 0) destroys.shift()!(error);
    if (final) nextTick(() => callback(error));
  };
  const finish: ErrorCallback = (reason) => finishImpl(reason, --finishCount === 0);
  const onlyError: ErrorCallback = (reason) => finishImpl(reason, false);
  let previous: unknown;
  for (const [at, stream] of streams.entries()) {
    if (isStream(stream)) {
      let finished = false;
      stream.on("close", () => (finished = true));
      eos(stream, { readable: at < last, writable: at > 0 }, (reason) => (finished = !reason));
      destroys.push((reason) => {
        if (finished) return;
        finished = true;
        destroyer(stream, reason ?? destroyedError("pipe"));
      });
      stream.on("error", (reason: StreamError) => {
        if (reason && reason.name !== "AbortError" && reason.code !== "ERR_STREAM_PREMATURE_CLOSE") onlyError(reason);
      });
    }
    if (at > 0) {
      if (isStream(previous)) {
        finishCount += 2;
        pipeStreams(previous as Readable, stream as Writable, finish, onlyError);
      } else {
        finishCount += 1;
        void pumpIterable(previous as AsyncIterable<unknown>, stream as Writable, finish);
      }
    }
    previous = stream;
  }
}

/** node:stream's promises: pipeline() here, finished() is not in the phone build. */
export const promises = {
  pipeline: ((...streams: unknown[]) => {
    const last = streams[streams.length - 1];
    if (last && typeof last === "object" && !isStream(last) && !isIterable(last)) {
      throw unavailable("pipeline() options", "pass only the streams");
    }
    return new Promise<void>((resolve, reject) => {
      pipelineStreams(streams, (error) => (error ? reject(error) : resolve()));
    });
  }) as unknown as typeof NodeStream.promises.pipeline,
};
