// The reply: Fastify's lib/reply.js and lib/error-handler.js ported for what the Engine's routes use. A value becomes a
// body and a content type as on Fastify, onSend hooks see the same payloads, and errors take the same chain of error
// handlers. Everything reaches the client through reply.raw, which builds the web Response.
// Ported code: fastify (see scripts/ported-sources.json)
import { ContentType } from "./body.js";
import { hostBytes } from "./bytes.js";
import { errors, fastifyError, unsupported } from "./errors.js";
import { runPayloadHooks, type ErrorHandlerNode, type RouteContext } from "./hooks.js";
import type { HeaderValue, RawResponse } from "./raw.js";
import type { HostRequest } from "./request.js";

export type Logger = {
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
  debug(...args: unknown[]): void;
  child?(bindings: Record<string, unknown>, options?: { level?: string }): Logger;
};

const CONTENT_TYPE = {
  JSON: "application/json; charset=utf-8",
  PLAIN: "text/plain; charset=utf-8",
  OCTET: "application/octet-stream",
};

// The reason phrases Fastify's last-resort error answer names (Node's http.STATUS_CODES for error statuses).
const STATUS_TEXT: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  402: "Payment Required",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  406: "Not Acceptable",
  407: "Proxy Authentication Required",
  408: "Request Timeout",
  409: "Conflict",
  410: "Gone",
  411: "Length Required",
  412: "Precondition Failed",
  413: "Payload Too Large",
  414: "URI Too Long",
  415: "Unsupported Media Type",
  416: "Range Not Satisfiable",
  417: "Expectation Failed",
  418: "I'm a Teapot",
  421: "Misdirected Request",
  422: "Unprocessable Entity",
  423: "Locked",
  424: "Failed Dependency",
  425: "Too Early",
  426: "Upgrade Required",
  428: "Precondition Required",
  429: "Too Many Requests",
  431: "Request Header Fields Too Large",
  451: "Unavailable For Legal Reasons",
  500: "Internal Server Error",
  501: "Not Implemented",
  502: "Bad Gateway",
  503: "Service Unavailable",
  504: "Gateway Timeout",
  505: "HTTP Version Not Supported",
  506: "Variant Also Negotiates",
  507: "Insufficient Storage",
  508: "Loop Detected",
  509: "Bandwidth Limit Exceeded",
  510: "Not Extended",
  511: "Network Authentication Required",
};

/** The root of every error handler chain: Fastify's default handler. */
export const ROOT_ERROR_HANDLER: ErrorHandlerNode = {
  func: defaultErrorHandler as ErrorHandlerNode["func"],
  parent: null,
};
const END_OF_CHAIN: ErrorHandlerNode = { func: null, parent: null };

const isWebStream = (value: unknown): value is ReadableStream =>
  !!value && typeof (value as ReadableStream).getReader === "function";
const isNodeStream = (value: unknown) => !!value && typeof (value as { pipe?: unknown }).pipe === "function";
const isResponse = (value: unknown): value is Response =>
  !!value && typeof value === "object" && Object.prototype.toString.call(value) === "[object Response]";

function byteLength(payload: string | Uint8Array) {
  return typeof payload === "string" ? new TextEncoder().encode(payload).byteLength : payload.byteLength;
}

export class HostReply {
  readonly raw: RawResponse;
  readonly request: HostRequest;
  readonly log: Logger;
  readonly #context: RouteContext;
  #headers: Record<string, HeaderValue> = {};
  #hijacked = false;
  #hasStatusCode = false;
  /** Set when the next send() carries an error, as Fastify's kReplyIsError. */
  isError = false;
  /** The error handler a failing error handler hands on to, as Fastify's kReplyNextErrorHandler. */
  nextErrorHandler: ErrorHandlerNode | false | undefined;

  constructor(raw: RawResponse, request: HostRequest, log: Logger, context: RouteContext) {
    this.raw = raw;
    this.request = request;
    this.log = log;
    this.#context = context;
  }

  get context(): RouteContext {
    return this.#context;
  }

  get sent(): boolean {
    return this.#hijacked || this.raw.writableEnded;
  }

  /** Whether reply.hijack() was called: the route writes reply.raw itself. */
  get hijacked(): boolean {
    return this.#hijacked;
  }

  /** Whether the route set a status, which an error then keeps (Fastify's kReplyHasStatusCode). */
  get hasStatusCode(): boolean {
    return this.#hasStatusCode;
  }

  get statusCode(): number {
    return this.raw.statusCode;
  }

  set statusCode(code: number) {
    this.code(code);
  }

  get server(): object {
    return this.#context.server;
  }

  get routeOptions() {
    return this.request.routeOptions;
  }

  hijack(): this {
    this.#hijacked = true;
    this.request.releaseSignal();
    return this;
  }

  code(code: number): this {
    const status = +code;
    if (!(status >= 100 && status <= 599)) throw errors.badStatusCode(code || String(code));
    this.raw.statusCode = status;
    this.#hasStatusCode = true;
    return this;
  }

  status(code: number): this {
    return this.code(code);
  }

  header(name: string, value: HeaderValue = ""): this {
    const key = name.toLowerCase();
    const existing = this.#headers[key];
    if (existing !== undefined && key === "set-cookie") {
      const list = typeof existing === "string" ? [existing] : [...(existing as string[])];
      this.#headers[key] = list.concat(value as string | string[]);
    } else if (key === "set-cookie" && Array.isArray(value)) {
      this.#headers[key] = [...value];
    } else {
      this.#headers[key] = value;
    }
    return this;
  }

  headers(headers: Record<string, HeaderValue>): this {
    for (const [name, value] of Object.entries(headers)) this.header(name, value);
    return this;
  }

  getHeader(name: string): HeaderValue | undefined {
    const key = name.toLowerCase();
    return this.#headers[key] ?? this.raw.getHeader(key);
  }

  getHeaders(): Record<string, HeaderValue> {
    return { ...this.raw.getHeaders(), ...this.#headers };
  }

  hasHeader(name: string): boolean {
    const key = name.toLowerCase();
    return this.#headers[key] !== undefined || this.raw.hasHeader(key);
  }

  removeHeader(name: string): this {
    const key = name.toLowerCase();
    delete this.#headers[key];
    if (!this.raw.headersSent) this.raw.removeHeader(key);
    return this;
  }

  type(contentType: string): this {
    this.#headers["content-type"] = contentType;
    return this;
  }

  redirect(url: string, code?: number): this {
    const status = code || (this.#hasStatusCode ? this.raw.statusCode : 302);
    return this.header("location", url).code(status).send();
  }

  send(payload?: unknown): this {
    if (this.sent) {
      this.log.warn({
        err: fastifyError(
          "FST_ERR_REP_ALREADY_SENT",
          `Reply was already sent, did you forget to "return reply" in "${this.request.url}" (${this.request.method})?`,
        ),
      });
      return this;
    }
    if (this.isError || payload instanceof Error) {
      this.isError = false;
      handleError(this, payload);
      return this;
    }
    if (payload === undefined) {
      onSend(this, payload);
      return this;
    }
    const contentType = new ContentType(this.getHeader("content-type"));
    const hasContentType = !contentType.empty;
    if (payload !== null) {
      if (isNodeStream(payload) || isWebStream(payload) || isResponse(payload)) {
        onSend(this, payload);
        return this;
      }
      if ((payload as { buffer?: unknown }).buffer instanceof ArrayBuffer && ArrayBuffer.isView(payload)) {
        if (!hasContentType) this.#headers["content-type"] = CONTENT_TYPE.OCTET;
        const view = payload as ArrayBufferView;
        onSend(this, hostBytes(new Uint8Array(view.buffer, view.byteOffset, view.byteLength)));
        return this;
      }
      if (!hasContentType && typeof payload === "string") {
        this.#headers["content-type"] = CONTENT_TYPE.PLAIN;
        onSend(this, payload);
        return this;
      }
    }
    if (!hasContentType || contentType.mediaType!.includes("json")) {
      if (!hasContentType) this.#headers["content-type"] = CONTENT_TYPE.JSON;
      else if (!contentType.parameters.has("charset")) {
        this.#headers["content-type"] = `${contentType.toString()}; charset=utf-8`;
      }
      if (typeof payload !== "string") {
        let serialized: string;
        try {
          serialized = JSON.stringify(payload);
        } catch (error) {
          handleError(this, error);
          return this;
        }
        onSend(this, serialized);
        return this;
      }
    }
    onSend(this, payload);
    return this;
  }

  /** A reply is a thenable, as on Fastify: it settles once the answer has been sent. */
  then(fulfilled: (value?: unknown) => unknown, rejected?: (error: unknown) => unknown): void {
    void rejected;
    if (this.sent) {
      fulfilled();
      return;
    }
    const done = () => {
      this.raw.off("finish", done);
      this.raw.off("close", done);
      fulfilled();
    };
    this.raw.on("finish", done);
    this.raw.on("close", done);
  }

  /** Fastify's reply headers, for the router's own writes. */
  headerRecord(): Record<string, HeaderValue> {
    return this.#headers;
  }

  sendFile(): never {
    return unsupported("reply.sendFile() (@fastify/static)", "send the file's bytes or a stream instead");
  }

  download(): never {
    return unsupported("reply.download() (@fastify/static)");
  }

  callNotFound(): never {
    return unsupported("reply.callNotFound()");
  }

  serializer(): never {
    return unsupported("reply.serializer()");
  }

  trailer(): never {
    return unsupported("reply.trailer()");
  }

  writeEarlyHints(): never {
    return unsupported("reply.writeEarlyHints()");
  }

  getDecorator(): never {
    return unsupported("reply.getDecorator()");
  }
}

function onSend(reply: HostReply, payload: unknown) {
  const hooks = reply.context.hooks("onSend");
  const all = reply.context.head ? [...hooks, headOnSend] : hooks;
  if (all.length === 0) return onSendEnd(reply, payload);
  runPayloadHooks(reply.server, all, reply.request, reply, payload, (error, final) => {
    if (error != null) handleError(reply, error);
    else onSendEnd(reply, final);
  });
}

/** Fastify's HEAD route: the GET answer's length, no body. */
function headOnSend(
  _request: unknown,
  reply: HostReply,
  payload: unknown,
  done: (error: unknown, payload: unknown) => void,
) {
  if (payload === undefined) {
    reply.header("content-length", "0");
    return done(null, null);
  }
  if (isNodeStream(payload)) {
    (payload as { resume?: () => void }).resume?.();
    return done(null, null);
  }
  if (isWebStream(payload)) {
    payload.cancel("Stream cancelled by HEAD route").catch(() => undefined);
    return done(null, null);
  }
  if (typeof payload === "string" || payload instanceof Uint8Array)
    reply.header("content-length", String(byteLength(payload)));
  done(null, null);
}

function onSendEnd(reply: HostReply, payload: unknown) {
  const raw = reply.raw;
  const headers = reply.headerRecord();
  if (isResponse(payload)) {
    reply.code(payload.status);
    for (const [name, value] of payload.headers) reply.header(name, value);
    if (payload.body !== null && payload.bodyUsed) {
      throw fastifyError("FST_ERR_REP_RESPONSE_BODY_CONSUMED", "Response.body is already consumed.");
    }
    payload = payload.body;
  }
  const status = raw.statusCode;
  if (payload === undefined || payload === null) {
    if (status >= 200 && status !== 204 && status !== 304 && reply.request.method !== "HEAD") {
      headers["content-length"] = "0";
    }
    raw.writeHead(status, headers);
    raw.end();
    return;
  }
  if (status === 204) {
    delete headers["content-type"];
    delete headers["content-length"];
    raw.writeHead(status, headers);
    raw.end();
    if (isWebStream(payload)) payload.cancel().catch(() => undefined);
    return;
  }
  if (isNodeStream(payload) || isWebStream(payload)) {
    sendStream(reply, payload);
    return;
  }
  if (typeof payload !== "string" && !(payload instanceof Uint8Array)) {
    throw fastifyError(
      "FST_ERR_REP_INVALID_PAYLOAD_TYPE",
      `Attempted to send payload of invalid type '${typeof payload}'. Expected a string or Buffer.`,
    );
  }
  const length = byteLength(payload);
  const declared = headers["content-length"];
  if (!declared || (reply.request.method !== "HEAD" && Number(declared) !== length)) {
    headers["content-length"] = String(length);
  }
  raw.writeHead(status, headers);
  raw.end(payload);
}

type ChunkReader = { next(): Promise<IteratorResult<unknown>>; cancel(): void };

function readerFor(source: unknown): ChunkReader {
  if (isWebStream(source)) {
    if (source.locked)
      throw fastifyError(
        "FST_ERR_REP_READABLE_STREAM_LOCKED",
        "ReadableStream was locked. You should call releaseLock() method on reader before sending.",
      );
    const reader = source.getReader();
    return {
      next: () => reader.read() as Promise<IteratorResult<unknown>>,
      cancel: () => void reader.cancel().catch(() => undefined),
    };
  }
  const iterable = source as AsyncIterable<unknown> & { destroy?: () => void };
  if (typeof iterable[Symbol.asyncIterator] !== "function") {
    unsupported("Sending a stream that is not async iterable", "send a web ReadableStream");
  }
  const iterator = iterable[Symbol.asyncIterator]();
  return {
    next: () => iterator.next(),
    cancel: () => {
      if (typeof iterable.destroy === "function") iterable.destroy();
      else void iterator.return?.();
    },
  };
}

/**
 * A stream body, as Fastify's sendStream: the reply's headers go onto reply.raw and the first chunk writes the head,
 * so a stream that fails before its first chunk still gets an error answer (a missing file's 404).
 */
function sendStream(reply: HostReply, source: unknown) {
  const raw = reply.raw;
  const reader = readerFor(source);
  let open = true;
  const onClose = () => {
    if (open) reader.cancel();
  };
  // Before the headers, as Fastify registers eos(res): a header Node refuses still closes the source with the response.
  raw.once("close", onClose);
  if (!raw.headersSent) {
    for (const [name, value] of Object.entries(reply.headerRecord())) raw.setHeader(name, value);
  } else {
    reply.log.warn("response will send, but you shouldn't use res.writeHead in stream mode");
  }
  void (async () => {
    try {
      for (;;) {
        // A response that closed before or while the source was read closes the source, as Fastify's eos(res) does.
        if (raw.destroyed) {
          reader.cancel();
          break;
        }
        const { done, value } = await reader.next();
        if (done) break;
        if (!raw.write(typeof value === "string" ? value : (value as Uint8Array))) await raw.drained();
      }
      open = false;
      if (!raw.destroyed) raw.end();
    } catch (error) {
      open = false;
      if (raw.headersSent || reply.request.raw.aborted) {
        reply.log.warn({ err: error }, "response terminated with an error with headers already sent");
        raw.destroy(error);
      } else {
        handleError(reply, error);
      }
    } finally {
      raw.off("close", onClose);
    }
  })();
}

function setErrorStatusCode(reply: HostReply, error: unknown) {
  if (!reply.hasStatusCode || reply.statusCode === 200) {
    const candidate = error as { statusCode?: number; status?: number } | null;
    let status = 500;
    if (candidate?.statusCode !== undefined && candidate.statusCode >= 400 && candidate.statusCode <= 599)
      status = candidate.statusCode;
    else if (candidate?.status !== undefined && candidate.status >= 400 && candidate.status <= 599)
      status = candidate.status;
    reply.code(status);
  }
}

function defaultErrorHandler(error: unknown, request: HostRequest, reply: HostReply) {
  let status = reply.raw.statusCode;
  status = status >= 400 && status <= 599 ? status : 500;
  const candidate = error as { headers?: Record<string, HeaderValue>; statusCode?: number; status?: number } | null;
  if (candidate != null) {
    if (candidate.headers !== undefined) reply.headers(candidate.headers);
    if (candidate.statusCode !== undefined && candidate.statusCode >= 400 && candidate.statusCode <= 599)
      status = candidate.statusCode;
    else if (candidate.status !== undefined && candidate.status >= 400 && candidate.status <= 599)
      status = candidate.status;
  }
  reply.raw.statusCode = status;
  setErrorStatusCode(reply, error);
  if (reply.statusCode >= 500)
    reply.log.error({ req: request, res: reply, err: error }, (error as Error | null)?.message);
  else reply.log.info({ res: reply, err: error }, (error as Error | null)?.message);
  reply.send(error);
}

/** Fastify's last resort, when every error handler failed: the error as JSON. */
function fallbackPayload(error: unknown, reply: HostReply): string {
  const headers = reply.headerRecord();
  headers["content-type"] ??= CONTENT_TYPE.JSON;
  const status = reply.statusCode;
  const candidate = error as { code?: unknown; message?: unknown } | null;
  const body: Record<string, unknown> = { statusCode: status };
  if (candidate?.code !== undefined) body.code = String(candidate.code);
  if (STATUS_TEXT[status] !== undefined) body.error = STATUS_TEXT[status];
  if (candidate?.message !== undefined) body.message = String(candidate.message);
  const payload = JSON.stringify(body);
  headers["content-length"] = String(byteLength(payload));
  return payload;
}

/** Fastify's handleError: the route's error handler, then each parent's, then the default, then the last resort. */
export function handleError(reply: HostReply, error: unknown) {
  if (reply.nextErrorHandler === false) {
    const payload = fallbackPayload(error, reply);
    if (reply.raw.headersSent || reply.raw.destroyed) {
      reply.raw.destroy(error);
      return;
    }
    try {
      reply.raw.writeHead(reply.raw.statusCode, reply.headerRecord());
    } catch (writeError) {
      reply.log.warn({ req: reply.request, res: reply, err: writeError }, (writeError as Error | null)?.message);
      if (reply.raw.headersSent || reply.raw.destroyed) {
        reply.raw.destroy(writeError);
        return;
      }
      // A header Node refuses (an invalid character): the answer goes out without the reply's headers, as on Fastify.
      reply.raw.writeHead(reply.raw.statusCode);
    }
    reply.raw.end(payload);
    return;
  }
  const handler = reply.nextErrorHandler ?? reply.context.errorHandler();
  reply.nextErrorHandler = handler.parent ?? END_OF_CHAIN;
  const headers = reply.headerRecord();
  delete headers["content-type"];
  delete headers["content-length"];
  if (!handler.func) {
    reply.nextErrorHandler = false;
    onSend(reply, fallbackPayload(error, reply));
    return;
  }
  try {
    const result = (handler.func as (error: unknown, request: HostRequest, reply: HostReply) => unknown)(
      error,
      reply.request,
      reply,
    );
    if (result !== undefined) {
      if (result !== null && typeof (result as PromiseLike<unknown>).then === "function") {
        wrapThenable(result as PromiseLike<unknown>, reply);
      } else {
        reply.send(result);
      }
    }
  } catch (thrown) {
    reply.send(thrown);
  }
}

/** Fastify's wrapThenable: what an async handler resolves to is sent, unless the reply was already sent. */
export function wrapThenable(thenable: PromiseLike<unknown>, reply: HostReply) {
  thenable.then(
    (payload) => {
      if (reply.hijacked) return;
      if (
        payload !== undefined ||
        (!reply.sent && !reply.raw.headersSent && !reply.request.raw.aborted && !reply.request.socket.destroyed)
      ) {
        try {
          reply.send(payload);
        } catch (error) {
          reply.isError = true;
          reply.send(error);
        }
      }
    },
    (error) => {
      if (reply.sent) {
        reply.log.error({ err: error }, "Promise errored, but reply.sent = true was set");
        return;
      }
      reply.isError = true;
      try {
        reply.send(error);
      } catch (thrown) {
        reply.send(thrown);
      }
    },
  );
}
