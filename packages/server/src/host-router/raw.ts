// req.raw and reply.raw: the parts of Node's IncomingMessage and ServerResponse that route code uses, over a web
// Request and the Response the router returns. The Response starts when the head is written (writeHead,
// flushHeaders, the first write or end); a body that is still being written becomes a stream, so server-sent events
// reach the page as they are written. A client that goes away closes both, as a dropped connection does on Node.
import { Emitter } from "./bytes.js";
import { concat, type RequestPayload } from "./body.js";
import { errors, fastifyError, unsupported } from "./errors.js";

export type HeaderValue = string | number | readonly string[];
export type Socket = {
  remoteAddress: string;
  remotePort: number;
  remoteFamily: string;
  localAddress: string | undefined;
  localPort: number;
  encrypted: boolean;
  destroyed: boolean;
};

/** What the raw request and response tell the router about the exchange. */
export interface ExchangeSink {
  respond(response: Response): void;
  /** The response was destroyed before it started: the request fails as a dropped connection does. */
  fail(error: unknown): void;
  /** The client went away: the body's reader cancelled it. */
  cancelled(reason: unknown): void;
}

const encoder = new TextEncoder();

function toBytes(chunk: unknown, encoding?: unknown): Uint8Array {
  if (chunk instanceof Uint8Array) return chunk;
  if (typeof chunk === "string") {
    if (encoding !== undefined && encoding !== null && !/^utf-?8$/iu.test(String(encoding))) {
      unsupported(`Writing a string in the ${String(encoding)} encoding`);
    }
    return encoder.encode(chunk);
  }
  if (chunk instanceof ArrayBuffer) return new Uint8Array(chunk);
  if (ArrayBuffer.isView(chunk)) return new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  throw new TypeError(`The "chunk" argument must be of type string or an instance of Buffer or Uint8Array`);
}

/** Request bodies are read once: by a parser, by request.file()/parts(), or by iterating req.raw. */
export class BodySource {
  #stream: ReadableStream<Uint8Array> | null;
  #taken = false;

  constructor(stream: ReadableStream<Uint8Array> | null) {
    this.#stream = stream;
  }

  take(): ReadableStream<Uint8Array> | null {
    if (this.#taken) unsupported("Reading the request body twice");
    this.#taken = true;
    return this.#stream;
  }

  /** The body as a payload stream; the body is taken when it is first read, so an unread payload leaves it. */
  payload(): RequestPayload {
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    let started = false;
    const start = () => {
      if (!started) {
        started = true;
        reader = this.take()?.getReader();
      }
      return reader;
    };
    return {
      [Symbol.asyncIterator]: () => ({
        next: async () => {
          const current = start();
          const result = current ? await current.read() : { done: true as const, value: undefined };
          return result.done
            ? { done: true as const, value: undefined }
            : { done: false as const, value: result.value };
        },
        return: async () => {
          await reader?.cancel().catch(() => undefined);
          return { done: true as const, value: undefined };
        },
      }),
      destroy: () => void reader?.cancel().catch(() => undefined),
    };
  }

  cancel() {
    if (!this.#taken) void this.#stream?.cancel().catch(() => undefined);
    this.#taken = true;
  }
}

export class RawRequest extends Emitter {
  readonly httpVersion = "1.1";
  readonly httpVersionMajor = 1;
  readonly httpVersionMinor = 1;
  aborted = false;
  complete = false;
  destroyed = false;

  constructor(
    readonly method: string,
    readonly url: string,
    readonly headers: Record<string, string | string[] | undefined>,
    readonly socket: Socket,
    readonly body: BodySource,
    private readonly drop: (error?: unknown) => void,
  ) {
    super();
  }

  /** The body's chunks, as iterating an IncomingMessage gives them. */
  [Symbol.asyncIterator](): AsyncIterator<Uint8Array | string> {
    return this.body.payload()[Symbol.asyncIterator]();
  }

  get connection() {
    return this.socket;
  }

  /** Drops the connection: the response ends unfinished and the client sees a network error. */
  destroy(error?: unknown): this {
    this.drop(error);
    return this;
  }

  pipe(): never {
    return unsupported("req.raw.pipe()", "iterate req.raw instead");
  }

  read(): never {
    return unsupported("req.raw.read()", "iterate req.raw instead");
  }

  setEncoding(): never {
    return unsupported("req.raw.setEncoding()");
  }
}

export class RawResponse extends Emitter {
  statusCode = 200;
  statusMessage = "";
  headersSent = false;
  writableEnded = false;
  writableFinished = false;
  destroyed = false;
  readonly #headers = new Map<string, HeaderValue>();
  #pending: Uint8Array[] = [];
  #controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  #needsDrain = false;
  #responded = false;
  /** HEAD, 204 and 304 answers carry no body: writes are dropped, as Node drops them. */
  #discard = false;

  constructor(
    private readonly sink: ExchangeSink,
    private readonly headOnly: boolean,
    readonly req: RawRequest,
  ) {
    super();
  }

  get socket() {
    return this.req.socket;
  }

  get writable() {
    return !this.writableEnded && !this.destroyed;
  }

  setHeader(name: string, value: HeaderValue): this {
    if (this.headersSent) throw errors.headersSent();
    this.#headers.set(name.toLowerCase(), Array.isArray(value) ? [...value] : value);
    return this;
  }

  appendHeader(name: string, value: HeaderValue): this {
    const existing = this.#headers.get(name.toLowerCase());
    const values = (value: HeaderValue | undefined) =>
      value === undefined ? [] : Array.isArray(value) ? value : [String(value)];
    return this.setHeader(name, [...values(existing), ...values(value)]);
  }

  getHeader(name: string): HeaderValue | undefined {
    return this.#headers.get(name.toLowerCase());
  }

  getHeaders(): Record<string, HeaderValue> {
    return Object.fromEntries(this.#headers);
  }

  getHeaderNames(): string[] {
    return [...this.#headers.keys()];
  }

  hasHeader(name: string): boolean {
    return this.#headers.has(name.toLowerCase());
  }

  removeHeader(name: string): void {
    if (this.headersSent) throw errors.headersSent();
    this.#headers.delete(name.toLowerCase());
  }

  writeHead(statusCode: number, reasonOrHeaders?: unknown, maybeHeaders?: unknown): this {
    if (this.headersSent) throw errors.headersSent();
    if (!Number.isInteger(statusCode) || statusCode < 100 || statusCode > 999) {
      throw fastifyError("ERR_HTTP_INVALID_STATUS_CODE", `Invalid status code: ${statusCode}`);
    }
    if (statusCode < 200) unsupported(`A response status below 200 (${statusCode})`);
    let headers = maybeHeaders;
    if (typeof reasonOrHeaders === "string") this.statusMessage = reasonOrHeaders;
    else headers = reasonOrHeaders;
    this.statusCode = statusCode;
    if (Array.isArray(headers)) {
      // [name, value, name, value] or [[name, value], ...], as Node takes them.
      const pairs = Array.isArray(headers[0]) ? (headers as [string, HeaderValue][]) : [];
      if (pairs.length === 0)
        for (let index = 0; index < headers.length; index += 2) pairs.push([headers[index], headers[index + 1]]);
      for (const [name, value] of pairs) this.appendHeader(name, value);
    } else if (headers && typeof headers === "object") {
      for (const [name, value] of Object.entries(headers))
        if (value !== undefined) this.setHeader(name, value as HeaderValue);
    }
    this.#startHead();
    return this;
  }

  flushHeaders(): void {
    if (!this.headersSent) this.#startHead();
  }

  write(chunk: unknown, encoding?: unknown, callback?: unknown): boolean {
    const done = (typeof encoding === "function" ? encoding : callback) as ((error?: unknown) => void) | undefined;
    if (this.writableEnded) {
      const error = fastifyError("ERR_STREAM_WRITE_AFTER_END", "write after end");
      queueMicrotask(() => {
        done?.(error);
        if (this.listenerCount("error") > 0) this.emit("error", error);
      });
      return false;
    }
    if (this.destroyed) {
      if (done)
        queueMicrotask(() =>
          done(fastifyError("ERR_STREAM_DESTROYED", "Cannot call write after a stream was destroyed")),
        );
      return false;
    }
    const bytes = toBytes(chunk, typeof encoding === "function" ? undefined : encoding);
    if (!this.headersSent) this.#startHead();
    if (bytes.byteLength === 0 || this.#discard) {
      // Nothing to send.
    } else if (this.#controller) this.#controller.enqueue(bytes);
    else this.#pending.push(bytes);
    if (done) queueMicrotask(() => done());
    const room = !this.#controller || (this.#controller.desiredSize ?? 1) > 0;
    if (!room) this.#needsDrain = true;
    return room;
  }

  end(chunk?: unknown, encoding?: unknown, callback?: unknown): this {
    const done = [chunk, encoding, callback].find((value) => typeof value === "function") as (() => void) | undefined;
    if (this.writableEnded || this.destroyed) {
      if (done) queueMicrotask(done);
      return this;
    }
    if (chunk !== undefined && chunk !== null && typeof chunk !== "function") {
      this.write(chunk, typeof encoding === "function" ? undefined : encoding);
    }
    if (!this.headersSent) this.#startHead();
    this.writableEnded = true;
    try {
      this.#controller?.close();
    } catch {
      // Its reader already cancelled it.
    }
    queueMicrotask(() => {
      if (this.destroyed) return;
      this.writableFinished = true;
      this.emit("finish");
      done?.();
      // Node destroys a response once it has finished, before its close event.
      this.destroyed = true;
      this.emit("close");
    });
    return this;
  }

  /** Ends the response unfinished: a stream already sent fails for its reader, one not yet started fails the request. */
  destroy(error?: unknown): this {
    if (this.destroyed) return this;
    this.destroyed = true;
    if (this.writableEnded) {
      // end() already wrote the whole answer; it still goes out, as Node has flushed it to the socket.
    } else if (!this.#responded) {
      this.#responded = true;
      this.sink.fail(error ?? new Error("The response was destroyed before it started"));
    } else if (this.#controller && !this.writableEnded) {
      try {
        this.#controller.error(error ?? new Error("The response was destroyed before it ended"));
      } catch {
        // Already closed by its reader.
      }
    }
    queueMicrotask(() => this.emit("close"));
    return this;
  }

  /** Called when the client went away; Node marks the response destroyed and emits close. */
  clientGone() {
    if (this.writableFinished || this.destroyed) return;
    this.destroyed = true;
    this.#responded = true;
    try {
      this.#controller?.error(new Error("The client closed the request"));
    } catch {
      // Already closed.
    }
    this.emit("close");
  }

  /** Resolves when a write may continue: the reader took more, or the response closed. */
  drained(): Promise<void> {
    if (!this.#needsDrain || this.destroyed) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        this.off("drain", done);
        this.off("close", done);
        resolve();
      };
      this.on("drain", done);
      this.on("close", done);
    });
  }

  pipe(): never {
    return unsupported("reply.raw.pipe()");
  }

  cork(): void {}

  uncork(): void {}

  #startHead() {
    this.headersSent = true;
    // The Response is built a microtask later, so a head written just before end() ships with its whole body.
    queueMicrotask(() => this.#respond());
  }

  #respond() {
    if (this.#responded) return;
    this.#responded = true;
    const headers = new Headers();
    for (const [name, value] of this.#headers) {
      for (const item of Array.isArray(value) ? value : [value]) headers.append(name, String(item));
    }
    const status = this.statusCode;
    const init = { status, statusText: this.statusMessage, headers };
    // Node sends no body for HEAD, 204 and 304; a web Response may not have one.
    if (this.headOnly || status === 204 || status === 205 || status === 304) {
      this.#pending = [];
      this.#discard = true;
      this.sink.respond(new Response(null, init));
      return;
    }
    if (this.writableEnded) {
      const body = this.#pending.length > 0 ? concat(this.#pending) : null;
      this.#pending = [];
      this.sink.respond(new Response(body as ConstructorParameters<typeof Response>[0], init));
      return;
    }
    const stream = new ReadableStream<Uint8Array>(
      {
        start: (controller) => {
          this.#controller = controller;
          for (const chunk of this.#pending) controller.enqueue(chunk);
          this.#pending = [];
          if (this.writableEnded) controller.close();
        },
        pull: () => {
          if (!this.#needsDrain) return;
          this.#needsDrain = false;
          this.emit("drain");
        },
        cancel: (reason) => this.sink.cancelled(reason),
      },
      { highWaterMark: 64 * 1024, size: (chunk) => chunk.byteLength },
    );
    this.sink.respond(new Response(stream, init));
  }
}
