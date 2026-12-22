// node:stream for the phone build (#11270): Readable, Writable and Transform for the calls the server's code makes, and
// pipeline() for node:stream/promises (./stream/promises.ts). Each follows Node's lib/internal/streams for what a
// caller can see: Buffer chunks in byte mode, a read() that joins what is buffered, Readable.from() pulling one item at
// a time, highWaterMark backpressure on both sides, 'drain', 'end', 'finish', 'error' then 'close' in Node's order, an
// async iteration that a destroyed stream ends with its error, and a pipeline that destroys every stream in it when one
// fails and settles once, after each has finished or closed. Node's process.nextTick is a microtask here.
// A stream is read by async iteration, read(), resume() or pipeline(); there is no flowing mode, so on("data") and
// on("readable") throw, as do pipe(), read(size), and the options and stream kinds nothing calls. Each throws an error
// that names what is missing, never a quiet difference.
import type * as NodeStream from "node:stream";
import type { StandsInFor } from "../shape.js";
import { Buffer, queueMicrotask } from "./globals.js";
import type * as Web from "./stream.js";

export type Shape = StandsInFor<typeof Web, typeof NodeStream>;

type Listener = (...args: any[]) => void;
type ErrorCallback = (error?: Error | null) => void;
type TransformCallback = (error?: Error | null, data?: unknown) => void;
type StreamError = Error & { code?: string };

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
const abortError = () =>
  Object.assign(new Error("The operation was aborted"), { name: "AbortError", code: "ABORT_ERR" });

/** Node's words for a value that is not a chunk ("Received type number (5)"). */
function invalidChunk(chunk: unknown) {
  const received =
    chunk === undefined || chunk === null
      ? String(chunk)
      : typeof chunk === "object" || typeof chunk === "function"
        ? `an instance of ${(chunk as object).constructor?.name ?? "Object"}`
        : `type ${typeof chunk} (${typeof chunk === "string" ? `'${chunk}'` : String(chunk)})`;
  return nodeError(
    TypeError,
    "ERR_INVALID_ARG_TYPE",
    `The "chunk" argument must be of type string or an instance of Buffer, TypedArray, or DataView. Received ${received}`,
  );
}

// ── Each stream's state, kept apart from the object so it has only the members Node's streams have ──────────────

type ReadSide = {
  objectMode: boolean;
  highWaterMark: number;
  buffer: unknown[];
  length: number;
  ended: boolean;
  endEmitted: boolean;
  reading: boolean;
  readingMore: boolean;
  flowing: boolean;
};
type PendingWrite = { chunk: unknown; encoding: BufferEncoding; callback: ErrorCallback };
type WriteSide = {
  objectMode: boolean;
  highWaterMark: number;
  queue: PendingWrite[];
  length: number;
  writing: boolean;
  busy: boolean;
  needDrain: boolean;
  ending: boolean;
  finalCalled: boolean;
  finished: boolean;
  onFinished: ErrorCallback[];
  /** A Transform's write callback, held until the readable side has room. */
  held: (() => void) | null;
};
type Core = {
  listeners: Map<string | symbol, Listener[]>;
  read: ReadSide | null;
  write: WriteSide | null;
  destroyed: boolean;
  errored: StreamError | null;
  errorEmitted: boolean;
  closeEmitted: boolean;
  /** Resolvers of whoever waits for this stream to change: a reader, a pipeline or a drain. */
  wakers: (() => void)[];
};

const cores = new WeakMap<object, Core>();

function coreOf(stream: object): Core {
  const core = cores.get(stream);
  if (!core) throw new TypeError("node:stream in the phone build: not one of its streams");
  return core;
}

function wake(core: Core) {
  const wakers = core.wakers;
  core.wakers = [];
  for (const waker of wakers) waker();
}

/** Resolves the next time `stream` changes: a chunk, its end, a write done, an error or its close. */
const changed = (stream: object) => new Promise<void>((resolve) => coreOf(stream).wakers.push(resolve));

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

/** A chunk as the side keeps it: in byte mode a Buffer, from a string in `encoding` or from any Uint8Array. */
function asChunk(objectMode: boolean, chunk: unknown, encoding: BufferEncoding | undefined): unknown {
  if (objectMode) return chunk;
  if (typeof chunk === "string") return Buffer.from(chunk, encoding ?? "utf8");
  if (Buffer.isBuffer(chunk)) return chunk;
  if (chunk instanceof Uint8Array) return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  throw invalidChunk(chunk);
}

const sizeOf = (objectMode: boolean, chunk: unknown) => (objectMode ? 1 : (chunk as Uint8Array).length);

// ── Events ───────────────────────────────────────────────────────────────────────────────────────────────────────

class Emitter {
  constructor() {
    cores.set(this, {
      listeners: new Map(),
      read: null,
      write: null,
      destroyed: false,
      errored: null,
      errorEmitted: false,
      closeEmitted: false,
      wakers: [],
    });
  }

  on(event: string | symbol, listener: Listener): this {
    if ((event === "data" || event === "readable") && coreOf(this).read) {
      throw unavailable(`on("${event}")`, "iterate the stream, read() it or pass it to pipeline()");
    }
    if (typeof listener !== "function") throw invalidListener(listener);
    const core = coreOf(this);
    core.listeners.set(event, [...(core.listeners.get(event) ?? []), listener]);
    return this;
  }

  addListener(event: string | symbol, listener: Listener): this {
    return this.on(event, listener);
  }

  once(event: string | symbol, listener: Listener): this {
    if (typeof listener !== "function") throw invalidListener(listener);
    const once = Object.assign(
      (...args: unknown[]) => {
        this.off(event, once);
        listener.apply(this, args);
      },
      { listener },
    );
    return this.on(event, once);
  }

  off(event: string | symbol, listener: Listener): this {
    const core = coreOf(this);
    const listeners = core.listeners.get(event) ?? [];
    // The last one added goes first, as on Node; the list is replaced, so an emit under way keeps the one it read.
    for (let at = listeners.length - 1; at >= 0; at -= 1) {
      if (listeners[at] === listener || (listeners[at] as { listener?: Listener }).listener === listener) {
        core.listeners.set(event, [...listeners.slice(0, at), ...listeners.slice(at + 1)]);
        break;
      }
    }
    return this;
  }

  removeListener(event: string | symbol, listener: Listener): this {
    return this.off(event, listener);
  }

  /** Calls each listener in order. An 'error' nobody listens to is thrown, as Node's EventEmitter throws it. */
  emit(event: string | symbol, ...args: any[]): boolean {
    const listeners = coreOf(this).listeners.get(event) ?? [];
    if (listeners.length === 0 && event === "error") throw args[0];
    for (const listener of listeners) listener.apply(this, args);
    return listeners.length > 0;
  }
}

function invalidListener(listener: unknown) {
  return nodeError(
    TypeError,
    "ERR_INVALID_ARG_TYPE",
    `The "listener" argument must be of type function. Received ${listener === null ? "null" : `type ${typeof listener}`}`,
  );
}

// ── Destroying, shared by both sides ─────────────────────────────────────────────────────────────────────────────

/** Node's destroy(): marks the stream, runs _destroy, then emits 'error' (when there is one) and 'close'. */
function destroyStream(stream: Readable | Writable, error: Error | null | undefined, callback?: ErrorCallback) {
  const core = coreOf(stream);
  if (core.destroyed) {
    callback?.();
    return;
  }
  core.destroyed = true;
  if (error && !core.errored) core.errored = error;
  const write = core.write;
  if (write) {
    // Writes still waiting, and end() callbacks, fail as Node fails them.
    const waiting = write.queue.splice(0);
    write.length = 0;
    const ends = write.onFinished.splice(0);
    queueMicrotask(() => {
      for (const pending of waiting) pending.callback(destroyedError("write"));
      for (const end of ends) end(core.errored ?? destroyedError("end"));
    });
  }
  wake(core);
  let called = false;
  const onDestroyed = (reason?: Error | null) => {
    if (called) return;
    called = true;
    if (reason && !core.errored) core.errored = reason;
    callback?.(reason);
    queueMicrotask(() => {
      if (reason && !core.errorEmitted) {
        core.errorEmitted = true;
        stream.emit("error", reason);
        wake(core);
      }
      core.closeEmitted = true;
      stream.emit("close");
      wake(core);
    });
  };
  try {
    stream._destroy(error ?? null, onDestroyed);
  } catch (thrown) {
    onDestroyed(thrown as Error);
  }
}

/** A failure inside the stream destroys it with the error. */
const fail = (stream: Readable | Writable, error: Error) => destroyStream(stream, error);

/** Node's destroyer(): destroys a stream that has not finished, with AbortError when no error is given. */
function destroyUnfinished(stream: Readable | Writable, error: Error | null) {
  const core = coreOf(stream);
  if (core.destroyed) return;
  const readOpen = core.read !== null && (stream as Readable).readable;
  const writeOpen = core.write !== null && (stream as Writable).writable;
  destroyStream(stream, error ?? (readOpen || writeOpen ? abortError() : null));
}

// ── The readable side ────────────────────────────────────────────────────────────────────────────────────────────

function pushChunk(stream: Readable, chunk: unknown, encoding?: BufferEncoding): boolean {
  const core = coreOf(stream);
  const read = core.read!;
  if (chunk === null) {
    read.reading = false;
    if (!read.ended) {
      read.ended = true;
      wake(core);
    }
    return false;
  }
  let kept: unknown;
  try {
    kept = asChunk(read.objectMode, chunk, encoding);
  } catch (error) {
    fail(stream, error as Error);
    return false;
  }
  if (!read.objectMode && (kept as Uint8Array).length === 0) {
    read.reading = false;
    readMore(stream);
    return !read.ended && (read.length < read.highWaterMark || read.length === 0);
  }
  if (read.ended) {
    fail(stream, nodeError(Error, "ERR_STREAM_PUSH_AFTER_EOF", "stream.push() after EOF"));
    return false;
  }
  if (core.destroyed || core.errored) return false;
  read.reading = false;
  read.buffer.push(kept);
  read.length += sizeOf(read.objectMode, kept);
  wake(core);
  readMore(stream);
  return read.length < read.highWaterMark || read.length === 0;
}

/** Calls _read when the side wants more, as Node's read() does before it takes what is buffered. */
function callRead(stream: Readable) {
  const core = coreOf(stream);
  const read = core.read!;
  if (read.ended || read.reading || core.destroyed || core.errored) return;
  read.reading = true;
  try {
    stream._read(read.highWaterMark);
  } catch (error) {
    fail(stream, error as Error);
  }
}

/** Node's maybeReadMore: after a chunk, reads ahead until the buffer reaches highWaterMark. */
function readMore(stream: Readable) {
  const core = coreOf(stream);
  const read = core.read!;
  if (read.readingMore) return;
  read.readingMore = true;
  queueMicrotask(() => {
    while (!read.reading && !read.ended && !core.destroyed && read.length < read.highWaterMark) {
      const before = read.length;
      callRead(stream);
      if (read.length === before) break;
    }
    read.readingMore = false;
  });
}

/**
 * What read() gives: everything buffered, joined into one Buffer in byte mode, or one item in object mode; `one` takes
 * a single chunk as Node's flowing mode does. Null when nothing is buffered. Ends the side once it is empty and ended.
 */
function takeChunk(stream: Readable, one: boolean): unknown {
  const core = coreOf(stream);
  const read = core.read!;
  if (core.destroyed) return null;
  const take = read.length === 0 ? 0 : read.objectMode || one ? sizeOf(read.objectMode, read.buffer[0]) : read.length;
  if (read.length === 0 || read.length - take < read.highWaterMark) callRead(stream);
  if (read.length === 0 || core.destroyed) {
    if (read.ended) endReadable(stream);
    return null;
  }
  let chunk: unknown;
  if (read.objectMode || one || read.buffer.length === 1) {
    chunk = read.buffer.shift();
    read.length -= sizeOf(read.objectMode, chunk);
  } else {
    chunk = Buffer.concat(read.buffer as Uint8Array[], read.length);
    read.buffer = [];
    read.length = 0;
  }
  if (read.length === 0 && read.ended) endReadable(stream);
  return chunk;
}

/** Emits 'end' once everything was read, then destroys the stream when its writable side is done too. */
function endReadable(stream: Readable) {
  const core = coreOf(stream);
  const read = core.read!;
  if (read.endEmitted) return;
  queueMicrotask(() => {
    if (core.errored || core.closeEmitted || read.endEmitted || read.length > 0) return;
    read.endEmitted = true;
    stream.emit("end");
    wake(core);
    if (!core.write || core.write.finished) destroyStream(stream, null);
  });
}

/**
 * Node's async iterator of a readable: what read() gives, until the side ends; a stream destroyed with an error throws
 * it, one destroyed without throws ERR_STREAM_PREMATURE_CLOSE. Leaving the loop early destroys the stream, with
 * AbortError when it has not finished.
 */
async function* iterate(stream: Readable): AsyncGenerator<any, undefined, undefined> {
  const core = coreOf(stream);
  let error: Error | null | undefined;
  let waiting: (() => void) | null = null;
  watchStream(stream, true, false, (reason) => {
    error = reason ?? null;
    waiting?.();
    waiting = null;
  });
  try {
    for (;;) {
      const chunk = core.destroyed ? null : takeChunk(stream, false);
      if (chunk !== null) yield chunk;
      else if (error) throw error;
      else if (error === null) return undefined;
      else
        await new Promise<void>((resolve) => {
          waiting = resolve;
          core.wakers.push(resolve);
        });
    }
  } catch (thrown) {
    error ||= thrown as Error;
    throw error;
  } finally {
    destroyUnfinished(stream, null);
  }
}

// ── The writable side ────────────────────────────────────────────────────────────────────────────────────────────

function writeChunk(
  stream: Writable,
  chunk: unknown,
  encoding?: BufferEncoding | ErrorCallback,
  callback?: ErrorCallback,
): boolean {
  if (typeof encoding === "function") [callback, encoding] = [encoding, undefined];
  const core = coreOf(stream);
  const write = core.write!;
  if (chunk === null) throw nodeError(TypeError, "ERR_STREAM_NULL_VALUES", "May not write null values to stream");
  const kept = asChunk(write.objectMode, chunk, encoding);
  const error = write.ending
    ? nodeError(Error, "ERR_STREAM_WRITE_AFTER_END", "write after end")
    : core.destroyed
      ? destroyedError("write")
      : null;
  if (error) {
    queueMicrotask(() => callback?.(error));
    fail(stream, error);
    return false;
  }
  write.length += sizeOf(write.objectMode, kept);
  const room = write.length < write.highWaterMark;
  if (!room) write.needDrain = true;
  write.queue.push({
    chunk: kept,
    encoding: write.objectMode ? (encoding ?? "utf8") : ("buffer" as BufferEncoding),
    callback: callback ?? (() => undefined),
  });
  processWrites(stream);
  return room && !core.errored && !core.destroyed;
}

/** Hands queued chunks to _write one at a time; a write that calls back at once lets the next go in the same turn. */
function processWrites(stream: Writable) {
  const core = coreOf(stream);
  const write = core.write!;
  if (write.writing || write.busy) return;
  write.busy = true;
  while (!write.writing && write.queue.length > 0 && !core.destroyed && !core.errored) {
    const pending = write.queue.shift()!;
    write.writing = true;
    let sync = true;
    let called = false;
    const onWrite = (error?: Error | null) => {
      if (called) {
        fail(stream, nodeError(Error, "ERR_MULTIPLE_CALLBACK", "Callback called multiple times"));
        return;
      }
      called = true;
      write.writing = false;
      write.length -= sizeOf(write.objectMode, pending.chunk);
      if (error) {
        const failed = () => {
          pending.callback(error);
          fail(stream, error);
        };
        if (sync) queueMicrotask(failed);
        else failed();
        return;
      }
      if (sync) queueMicrotask(() => afterWrite(stream, pending.callback));
      else {
        afterWrite(stream, pending.callback);
        processWrites(stream);
      }
    };
    stream._write(pending.chunk, pending.encoding, onWrite);
    sync = false;
  }
  write.busy = false;
  finishMaybe(stream);
}

function afterWrite(stream: Writable, callback: ErrorCallback) {
  const core = coreOf(stream);
  const write = core.write!;
  if (!write.ending && !core.destroyed && write.length === 0 && write.needDrain) {
    write.needDrain = false;
    stream.emit("drain");
  }
  callback(null);
  wake(core);
  finishMaybe(stream);
}

/** After end() and the last write: _final, then 'finish', then the stream is destroyed once its readable side ended. */
function finishMaybe(stream: Writable) {
  const core = coreOf(stream);
  const write = core.write!;
  if (!write.ending || write.finalCalled || write.writing || write.length > 0 || write.queue.length > 0) return;
  if (core.destroyed || core.errored) return;
  write.finalCalled = true;
  queueMicrotask(() => {
    let called = false;
    const onFinal = (error?: Error | null) => {
      if (called) return fail(stream, nodeError(Error, "ERR_MULTIPLE_CALLBACK", "Callback called multiple times"));
      called = true;
      if (error) return fail(stream, error);
      queueMicrotask(() => {
        if (core.destroyed || core.errored || write.finished) return;
        write.finished = true;
        for (const end of write.onFinished.splice(0)) end(null);
        stream.emit("finish");
        wake(core);
        if (!core.read || core.read.endEmitted) destroyStream(stream, null);
      });
    };
    try {
      stream._final(onFinal);
    } catch (error) {
      onFinal(error as Error);
    }
  });
}

function endWrite(stream: Writable, chunk?: unknown, encoding?: unknown, callback?: unknown) {
  if (typeof chunk === "function") [callback, chunk] = [chunk, undefined];
  else if (typeof encoding === "function") [callback, encoding] = [encoding, undefined];
  const core = coreOf(stream);
  const write = core.write!;
  if (chunk !== null && chunk !== undefined) writeChunk(stream, chunk, encoding as BufferEncoding | undefined);
  let error: Error | null = null;
  if (!core.errored && !write.ending) {
    write.ending = true;
    finishMaybe(stream);
  } else if (write.finished) {
    error = nodeError(Error, "ERR_STREAM_ALREADY_FINISHED", "Cannot call end after a stream was finished");
  } else if (core.destroyed) {
    error = destroyedError("end");
  }
  if (typeof callback === "function") {
    const done = callback as ErrorCallback;
    if (error || write.finished) queueMicrotask(() => done(error));
    else write.onFinished.push(done);
  }
  return stream;
}

// ── The classes ──────────────────────────────────────────────────────────────────────────────────────────────────

export class Readable extends Emitter {
  constructor(options?: ReadableOptions) {
    super();
    if (!(this instanceof Transform)) checkOptions(options, READ_OPTIONS, "Readable");
    coreOf(this).read = {
      ...sideOf(options),
      buffer: [],
      length: 0,
      ended: false,
      endEmitted: false,
      reading: false,
      readingMore: false,
      flowing: false,
    };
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
      throw nodeError(
        TypeError,
        "ERR_INVALID_ARG_TYPE",
        `The "iterable" argument must be an instance of Iterable. Received ${source === null ? "null" : `type ${typeof source}`}`,
      );
    }
    const iterator = (
      isAsync ? source![Symbol.asyncIterator]!() : source![Symbol.iterator]!()
    ) as AsyncIterator<unknown>;
    let reading = false;
    const readable = new Readable({ objectMode: true, highWaterMark: 1, ...options });
    const pull = async () => {
      try {
        for (;;) {
          const step = isAsync ? await iterator.next() : (iterator.next() as unknown as IteratorResult<unknown>);
          if (step.done) {
            readable.push(null);
            return;
          }
          const value = isThenable(step.value) ? await step.value : step.value;
          if (value === null) {
            reading = false;
            throw nodeError(TypeError, "ERR_STREAM_NULL_VALUES", "May not write null values to stream");
          }
          if (!readable.push(value)) {
            reading = false;
            return;
          }
        }
      } catch (error) {
        readable.destroy(error as Error);
      }
    };
    readable._read = () => {
      if (reading) return;
      reading = true;
      void pull();
    };
    const close = async (error: Error | null) => {
      if (error && typeof iterator.throw === "function") {
        const { value, done } = await iterator.throw(error);
        await value;
        if (done) return;
      }
      if (typeof iterator.return === "function") await (await iterator.return()).value;
    };
    readable._destroy = (error, callback) => {
      close(error).then(
        () => queueMicrotask(() => callback(error)),
        (thrown: Error) => queueMicrotask(() => callback(thrown || error)),
      );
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
    return takeChunk(this, false);
  }

  /** Reads the stream to its end and drops what it reads, as Node's resume() does with nobody listening for data. */
  resume(): this {
    const core = coreOf(this);
    const read = core.read!;
    if (read.flowing) return this;
    read.flowing = true;
    void (async () => {
      while (!core.destroyed && !read.endEmitted) {
        if (takeChunk(this, false) === null) await changed(this);
      }
    })();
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
    const tailCore = coreOf(tail);
    let pulling = false;
    let settled = false;
    let onSettled: (() => void) | null = null;
    const composed = new Readable({
      ...sideOf({ objectMode: tailCore.read!.objectMode, highWaterMark: tailCore.read!.highWaterMark }),
      read() {
        if (pulling) return;
        pulling = true;
        void (async () => {
          try {
            while (!tailCore.destroyed) {
              const chunk = takeChunk(tail, false);
              if (chunk === null) await changed(tail);
              else if (!composed.push(chunk)) return;
            }
          } finally {
            pulling = false;
          }
        })();
      },
      destroy(error, callback) {
        const done = () => callback(error);
        if (settled) return done();
        onSettled = done;
        destroyUnfinished(tail, error ?? abortError());
      },
    });
    tail.once("end", () => composed.push(null));
    pipelineStreams([this, tail]).then(
      () => {
        settled = true;
        onSettled?.();
      },
      (error: Error) => {
        settled = true;
        if (onSettled) onSettled();
        else composed.destroy(error);
      },
    );
    return composed;
  }

  [Symbol.asyncIterator](): NodeJS.AsyncIterator<any> {
    return iterate(this);
  }

  get destroyed(): boolean {
    return coreOf(this).destroyed;
  }
  get closed(): boolean {
    return coreOf(this).closeEmitted;
  }
  get errored(): Error | null {
    return coreOf(this).errored;
  }
  get readable(): boolean {
    const core = coreOf(this);
    return !core.destroyed && !core.errorEmitted && !core.read!.endEmitted;
  }
  get readableEnded(): boolean {
    return coreOf(this).read!.endEmitted;
  }
  get readableLength(): number {
    return coreOf(this).read!.length;
  }
  get readableHighWaterMark(): number {
    return coreOf(this).read!.highWaterMark;
  }
  get readableObjectMode(): boolean {
    return coreOf(this).read!.objectMode;
  }
}

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  !!value && typeof (value as { then?: unknown }).then === "function";

/** The writable side, shared by Writable and Transform. */
const writableMembers = {
  write(this: Writable, chunk: any, encoding?: BufferEncoding | ErrorCallback, callback?: ErrorCallback): boolean {
    return writeChunk(this, chunk, encoding, callback);
  },
  end(this: Writable, chunk?: any, encoding?: any, callback?: any): Writable {
    return endWrite(this, chunk, encoding, callback);
  },
  get writable(): boolean {
    const core = coreOf(this);
    return !core.destroyed && !core.errored && !core.write!.ending;
  },
  get writableEnded(): boolean {
    return coreOf(this).write!.ending;
  },
  get writableFinished(): boolean {
    return coreOf(this).write!.finished;
  },
  get writableNeedDrain(): boolean {
    const write = coreOf(this).write!;
    return !coreOf(this).destroyed && !write.ending && write.needDrain;
  },
  get writableLength(): number {
    return coreOf(this).write!.length;
  },
  get writableHighWaterMark(): number {
    return coreOf(this).write!.highWaterMark;
  },
  get writableObjectMode(): boolean {
    return coreOf(this).write!.objectMode;
  },
};

function writeSide(stream: object, options: { objectMode?: boolean; highWaterMark?: number } | undefined) {
  coreOf(stream).write = {
    ...sideOf(options),
    queue: [],
    length: 0,
    writing: false,
    busy: false,
    needDrain: false,
    ending: false,
    finalCalled: false,
    finished: false,
    onFinished: [],
    held: null,
  };
}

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

  _final(callback: ErrorCallback): void {
    callback();
  }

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
    return coreOf(this).closeEmitted;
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

/**
 * Node's Transform: what is written goes through _transform, and what it pushes is read. A write's callback waits while
 * the readable side is full, until a reader asks for more; end() runs _flush and then ends the readable side.
 */
export class Transform extends Readable {
  constructor(options?: TransformOptions) {
    super(options as ReadableOptions);
    checkOptions(options, TRANSFORM_OPTIONS, "Transform");
    writeSide(this, options);
    if (options?.transform) this._transform = options.transform;
    if (options?.flush) this._flush = options.flush;
  }

  _transform(_chunk: any, _encoding: BufferEncoding, _callback: TransformCallback): void {
    throw notImplemented("_transform()");
  }

  _flush?(callback: TransformCallback): void;

  _write(chunk: any, encoding: BufferEncoding, callback: ErrorCallback): void {
    const core = coreOf(this);
    const read = core.read!;
    const before = read.length;
    this._transform(chunk, encoding, (error, data) => {
      if (error) return callback(error);
      if (data !== null && data !== undefined) this.push(data);
      if (read.ended) queueMicrotask(callback);
      else if (core.write!.ending || before === read.length || read.length < read.highWaterMark) callback();
      else core.write!.held = callback;
    });
  }

  _read(_size: number): void {
    const write = coreOf(this).write!;
    const held = write.held;
    write.held = null;
    held?.();
  }

  _final(callback: ErrorCallback): void {
    if (typeof this._flush !== "function" || this.destroyed) {
      this.push(null);
      return callback();
    }
    this._flush((error, data) => {
      if (error) return callback(error);
      if (data !== null && data !== undefined) this.push(data);
      this.push(null);
      callback();
    });
  }
}
for (const name of Object.keys(Object.getOwnPropertyDescriptors(writableMembers))) {
  Object.defineProperty(Transform.prototype, name, Object.getOwnPropertyDescriptor(writableMembers, name)!);
}

// ── Watching a stream finish, and pipeline() ─────────────────────────────────────────────────────────────────────

/**
 * Node's eos (finished): calls back once the sides asked for are done, or with the stream's error, or with
 * ERR_STREAM_PREMATURE_CLOSE when it closes before they are. A watch that covers every side the stream has waits for
 * its 'close' as well. Its 'error' listener stays, so an error after that is not thrown.
 */
function watchStream(stream: Readable | Writable, readable: boolean, writable: boolean, callback: ErrorCallback) {
  const core = coreOf(stream);
  let done = false;
  const call = (error?: Error | null) => {
    if (done) return;
    done = true;
    callback(error);
  };
  const isReadable = () => core.read !== null && (stream as Readable).readable;
  const isWritable = () => core.write !== null && (stream as Writable).writable;
  let willClose = (core.read !== null) === readable && (core.write !== null) === writable;
  let readDone = !!core.read?.endEmitted;
  let writeDone = !!core.write?.finished;
  stream.on("end", () => {
    readDone = true;
    if (core.destroyed) willClose = false;
    if (willClose && (!isWritable() || writable)) return;
    if (!writable || writeDone) call();
  });
  stream.on("finish", () => {
    writeDone = true;
    if (core.destroyed) willClose = false;
    if (willClose && (!isReadable() || readable)) return;
    if (!readable || readDone) call();
  });
  stream.on("error", (error: Error) => call(error));
  const onClose = () => {
    if (core.errored) return call(core.errored);
    if (readable && !readDone && core.read && !core.read.endEmitted) return call(prematureClose());
    if (writable && !writeDone && core.write && !core.write.finished) return call(prematureClose());
    call();
  };
  stream.on("close", onClose);
  if (core.closeEmitted) queueMicrotask(onClose);
  else if (core.errorEmitted) {
    if (!willClose) queueMicrotask(onClose);
  } else if (!readable && (!willClose || isReadable()) && (writeDone || !isWritable())) queueMicrotask(onClose);
  else if (!writable && (!willClose || isWritable()) && (readDone || !isReadable())) queueMicrotask(onClose);
}

const isStream = (value: unknown): value is Readable | Writable => !!value && cores.has(value as object);
const hasRead = (value: unknown): value is Readable => isStream(value) && coreOf(value).read !== null;
const hasWrite = (value: unknown): value is Writable => isStream(value) && coreOf(value).write !== null;
const isIterable = (value: unknown): value is AsyncIterable<unknown> | Iterable<unknown> =>
  typeof value === "object" &&
  value !== null &&
  (typeof (value as AsyncIterable<unknown>)[Symbol.asyncIterator] === "function" ||
    typeof (value as Iterable<unknown>)[Symbol.iterator] === "function");

/** Node's pipe() inside pipeline: chunk by chunk, holding off while the destination needs to drain. */
function pipeStreams(source: Readable, destination: Writable, finish: ErrorCallback, onlyError: ErrorCallback) {
  const sourceCore = coreOf(source);
  const destinationCore = coreOf(destination);
  let ended = false;
  destination.on("close", () => {
    if (!ended) onlyError(prematureClose());
  });
  const end = () => {
    ended = true;
    destination.end();
  };
  if (sourceCore.read!.endEmitted) queueMicrotask(end);
  else source.once("end", end);
  watchStream(source, true, false, finish);
  watchStream(destination, false, true, finish);
  void (async () => {
    while (!sourceCore.destroyed && !destinationCore.destroyed && !sourceCore.read!.endEmitted) {
      const chunk = takeChunk(source, true);
      if (chunk === null) {
        await changed(source);
        continue;
      }
      if (writeChunk(destination, chunk)) continue;
      while (destinationCore.write!.needDrain && !destinationCore.destroyed && !sourceCore.destroyed) {
        await changed(destination);
      }
    }
  })();
}

/** Node's pumpToNode: an iterable source written into a stream, waiting for 'drain', then ended. */
async function pumpIterable(
  source: AsyncIterable<unknown> | Iterable<unknown>,
  destination: Writable,
  finish: ErrorCallback,
) {
  let error: Error | null | undefined;
  let onResolve: (() => void) | null = null;
  const resume = (reason?: Error | null) => {
    if (reason) error = reason;
    const callback = onResolve;
    onResolve = null;
    callback?.();
  };
  const wait = () =>
    new Promise<void>((resolve, reject) => {
      if (error) reject(error);
      else onResolve = () => (error ? reject(error) : resolve());
    });
  destination.on("drain", resume);
  watchStream(destination, false, true, resume);
  try {
    if (destination.writableNeedDrain) await wait();
    for await (const chunk of source) if (!destination.write(chunk)) await wait();
    destination.end();
    await wait();
    finish();
  } catch (thrown) {
    finish(error && error !== thrown ? error : (thrown as Error));
  } finally {
    destination.off("drain", resume);
  }
}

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
}

/** Node's pipeline, for node:stream/promises: settles once every stream in it has finished, or after one fails. */
function pipelineStreams(streams: unknown[]): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    checkPipeline(streams);
    const last = streams.length - 1;
    let error: StreamError | undefined;
    let pending = 0;
    const destroys: ((reason?: Error) => void)[] = [];
    const settle = (reason: Error | null | undefined, final: boolean) => {
      if (reason && (!error || error.code === "ERR_STREAM_PREMATURE_CLOSE")) error = reason;
      if (!error && !final) return;
      while (destroys.length > 0) destroys.shift()!(error);
      if (final) queueMicrotask(() => (error ? reject(error) : resolve()));
    };
    const finish: ErrorCallback = (reason) => settle(reason, --pending === 0);
    const onlyError: ErrorCallback = (reason) => settle(reason, false);
    for (const [at, stream] of streams.entries()) {
      if (isStream(stream)) {
        let finished = false;
        stream.on("close", () => (finished = true));
        watchStream(stream, at < last, at > 0, (reason) => (finished = !reason));
        destroys.push((reason) => {
          if (finished) return;
          finished = true;
          destroyUnfinished(stream, reason ?? destroyedError("pipe"));
        });
      } else if (typeof (stream as { destroy?: unknown }).destroy === "function") {
        // A source that is iterable and can be destroyed (an upload's file) is stopped as Node stops a stream source.
        destroys.push((reason) => reason && (stream as { destroy(error?: Error): void }).destroy(reason));
      }
    }
    for (let at = 1; at <= last; at += 1) {
      const source = streams[at - 1];
      const destination = streams[at] as Writable;
      if (isStream(source)) {
        pending += 2;
        pipeStreams(source as Readable, destination, finish, onlyError);
      } else {
        pending += 1;
        void pumpIterable(source as AsyncIterable<unknown>, destination, finish);
      }
    }
  });
}

/** node:stream's promises: pipeline() here, finished() is not in the phone build. */
export const promises = {
  pipeline: ((...streams: unknown[]) => pipelineStreams(streams)) as unknown as typeof NodeStream.promises.pipeline,
};
