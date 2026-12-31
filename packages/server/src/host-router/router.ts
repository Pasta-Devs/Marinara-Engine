// The host router: the part of a Fastify instance the Engine's route modules use, answering web Requests with web
// Responses through handle(request) instead of an HTTP server. Plugins, prefixes, hooks, decorators, content-type
// parsers and error handlers are scoped as Fastify scopes them, and a request runs Fastify's lifecycle in its order:
// onRequest, preParsing, body parsing, preValidation, preHandler, the handler, onSend.
import { ContentType, ParserTable, runParser, type ParserFn } from "./body.js";
import { errors, fastifyError, unsupported } from "./errors.js";
import {
  LIFECYCLE_HOOKS,
  runAbortHooks,
  runHooks,
  runPayloadHooks,
  type ErrorHandlerNode,
  type HookFn,
  type HookSet,
  type LifecycleHook,
  type RouteContext,
} from "./hooks.js";
import { inject, type InjectOptions, type InjectResponse } from "./inject.js";
import type { MultipartLimits } from "./multipart.js";
import { compilePath, decodePath, matchRoute, pathShape, type RouteEntry } from "./paths.js";
import { BodySource, RawRequest, RawResponse, validateHeader, type ExchangeSink, type Socket } from "./raw.js";
import { HostReply, ROOT_ERROR_HANDLER, wrapThenable, type Logger } from "./reply.js";
import { HostRequest } from "./request.js";

export type HostRouterOptions = {
  /** The largest request body a parser reads, unless a route sets its own; Fastify's default is 1 MiB. */
  bodyLimit?: number;
  logger?: Logger;
  /** The request id, from the raw request (Fastify's genReqId). */
  genReqId?: (raw: RawRequest) => string;
  /** The log field that carries the request id (Fastify's requestIdLogLabel). */
  requestIdLogLabel?: string;
  /** @fastify/multipart's plugin limits; its fileSize defaults to the body limit. */
  multipartLimits?: MultipartLimits;
};

/** A request as the router receives it, from handle() or inject(). */
export type Incoming = {
  method: string;
  url: URL;
  /** Lowercased names, as Node gives an IncomingMessage's headers. */
  headers: Record<string, string | string[]>;
  body: ReadableStream<Uint8Array> | null;
  signal: AbortSignal | null;
  remoteAddress: string;
  localAddress: string | undefined;
};

type Scope = {
  prefix: string;
  hooks: HookSet;
  parsers: ParserTable;
  errorHandler: ErrorHandlerNode;
  pending: Promise<unknown>[];
};

type RootState = {
  app: HostRouter;
  bodyLimit: number;
  logger: Logger;
  genReqId: (raw: RawRequest) => string;
  requestIdLogLabel: string;
  multipartLimits: MultipartLimits;
  entries: RouteEntry<RouteContext>[];
  shapes: Set<string>;
  onClose: Array<{ fn: HookFn; instance: HostRouter }>;
  onReady: Array<{ fn: HookFn; instance: HostRouter }>;
  starting: Promise<void> | null;
  started: boolean;
  closed: boolean;
  notFound: RouteContext | null;
  notFoundSet: boolean;
};

const SCOPE = Symbol("hostRouter.scope");
const ROOT = Symbol("hostRouter.root");

const ROUTE_OPTIONS = new Set<string>([
  "handler",
  "config",
  "bodyLimit",
  "logLevel",
  "exposeHeadRoute",
  "prefixTrailingSlash",
  ...LIFECYCLE_HOOKS,
]);
const APPLICATION_HOOKS = new Set(["onRoute", "onClose"]);

const silentLogger: Logger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  debug: () => undefined,
  child: () => silentLogger,
};

function emptyHooks(): HookSet {
  return {
    onRequest: [],
    preParsing: [],
    preValidation: [],
    preHandler: [],
    onSend: [],
    onRequestAbort: [],
    onRoute: [],
  };
}

function copyHooks(hooks: HookSet): HookSet {
  return Object.fromEntries(Object.entries(hooks).map(([name, list]) => [name, [...list]])) as HookSet;
}

function asList(value: unknown, name: string): HookFn[] {
  const list = value === undefined ? [] : Array.isArray(value) ? value : [value];
  for (const fn of list) {
    if (typeof fn !== "function")
      throw fastifyError("FST_ERR_HOOK_INVALID_HANDLER", `${name} hook should be a function`);
  }
  return list as HookFn[];
}

/** Fastify's buildRoutePrefix. */
function joinPrefix(instancePrefix: string, pluginPrefix: unknown): string {
  if (typeof pluginPrefix !== "string" || pluginPrefix === "") return instancePrefix;
  if (instancePrefix.endsWith("/") && pluginPrefix.startsWith("/")) return instancePrefix + pluginPrefix.slice(1);
  if (!pluginPrefix.startsWith("/") && !instancePrefix.endsWith("/")) return `${instancePrefix}/${pluginPrefix}`;
  return instancePrefix + pluginPrefix;
}

function alreadyStarted(what: string) {
  return fastifyError("FST_ERR_INSTANCE_ALREADY_LISTENING", `Fastify instance is already listening. ${what}`);
}

function makeContext(
  app: HostRouter,
  route: {
    method: string | undefined;
    url: string | undefined;
    config: Record<string, unknown>;
    handler: (...args: never[]) => unknown;
    bodyLimit?: number;
    logLevel?: string;
    exposeHeadRoute?: boolean;
    prefixTrailingSlash?: string;
    head?: boolean;
    hooks: Partial<Record<LifecycleHook, HookFn[]>>;
  },
): RouteContext {
  const resolved: Partial<Record<LifecycleHook, HookFn[]>> = {};
  return {
    server: app,
    method: route.method,
    url: route.url,
    config: route.config,
    handler: route.handler as RouteContext["handler"],
    bodyLimit: route.bodyLimit,
    logLevel: route.logLevel,
    exposeHeadRoute: route.exposeHeadRoute ?? true,
    prefixTrailingSlash: route.prefixTrailingSlash ?? "both",
    head: route.head ?? false,
    // A route gets its plugin's hooks as they stand when requests start, then its own, as Fastify builds them on ready.
    hooks: (name) => (resolved[name] ??= [...app[SCOPE].hooks[name], ...(route.hooks[name] ?? [])]),
    errorHandler: () => app[SCOPE].errorHandler,
    parsers: () => app[SCOPE].parsers,
  };
}

function basic404(request: HostRequest, reply: HostReply) {
  const { method, url } = request.raw;
  request.log.info("Route %s:%s not found", method, url.split(/[?#]/u, 1)[0]);
  reply.code(404).send({ message: `Route ${method}:${url} not found`, error: "Not Found", statusCode: 404 });
}

/** The names whose repeats Node's HTTP server drops, keeping the first (IncomingMessage's headers). */
const FIRST_ONLY = new Set([
  "age",
  "authorization",
  "content-length",
  "content-type",
  "etag",
  "expires",
  "from",
  "host",
  "if-modified-since",
  "if-unmodified-since",
  "last-modified",
  "location",
  "max-forwards",
  "proxy-authorization",
  "referer",
  "retry-after",
  "server",
  "user-agent",
]);

/**
 * Headers given as [name, value] pairs, as the phone's relay carries them (core-entry.ts handleRelayed()), in the shape
 * Incoming holds them, as Node's HTTP server reads the same lines: spaces and tabs at either end of a value dropped,
 * Set-Cookie always a list, a repeated Cookie joined with "; ", the first kept of the names in FIRST_ONLY, and others
 * joined with ", ". Throws a TypeError for a name or value Node does not allow.
 */
export function headersFromPairs(pairs: ReadonlyArray<readonly [string, string]>): Record<string, string | string[]> {
  const headers: Record<string, string | string[]> = {};
  for (const [given, line] of pairs) {
    // Only spaces and tabs, so a CR, LF or NUL at an end is still refused. A loop rather than /[ \t]+$/, which takes
    // a second on 50,000 spaces inside a value.
    const raw = String(line);
    let start = 0;
    let end = raw.length;
    while (start < end && (raw[start] === " " || raw[start] === "\t")) start += 1;
    while (end > start && (raw[end - 1] === " " || raw[end - 1] === "\t")) end -= 1;
    const value = raw.slice(start, end);
    validateHeader(given, value);
    const name = given.toLowerCase();
    // A name a plain object already has (constructor) is read as its own only; __proto__ is dropped, as on Node.
    if (name === "__proto__") continue;
    const had = Object.hasOwn(headers, name) ? headers[name] : undefined;
    if (name === "set-cookie") headers[name] = [...((had as string[] | undefined) ?? []), value];
    else if (had === undefined) headers[name] = value;
    else if (!FIRST_ONLY.has(name)) headers[name] = `${had as string}${name === "cookie" ? "; " : ", "}${value}`;
  }
  return headers;
}

/**
 * A web Request as handle() gives it to dispatch(): a direct local request, from 127.0.0.1 to 127.0.0.1. `stopWait`
 * ends the wait for the body's first chunk: the request's own signal, or one that also covers it.
 */
export async function incomingFrom(request: Request, stopWait: AbortSignal = request.signal): Promise<Incoming> {
  const url = new URL(request.url);
  const { stream, empty } = await peekBody(request.body, stopWait);
  const headers: Record<string, string | string[]> = {};
  request.headers.forEach((value, name) => {
    headers[name] = value;
  });
  headers.host ??= url.host;
  // A body of unknown length arrives chunked over HTTP, and an empty one with Content-Length 0.
  if (request.body && headers["content-length"] === undefined) {
    if (empty) headers["content-length"] = "0";
    else headers["transfer-encoding"] ??= "chunked";
  }
  return {
    method: request.method.toUpperCase(),
    url,
    headers,
    body: stream,
    signal: request.signal,
    remoteAddress: "127.0.0.1",
    localAddress: "127.0.0.1",
  };
}

let requestCounter = 0;
const fastifyRequestId = () => `req-${(requestCounter = (requestCounter + 1) & 0x7fffffff).toString(36)}`;

export class HostRouter {
  declare [SCOPE]: Scope;
  declare [ROOT]: RootState;

  constructor(options: HostRouterOptions = {}) {
    const bodyLimit = options.bodyLimit ?? 1024 * 1024;
    this[SCOPE] = {
      prefix: "",
      hooks: emptyHooks(),
      parsers: ParserTable.withDefaults(bodyLimit),
      errorHandler: ROOT_ERROR_HANDLER,
      pending: [],
    };
    this[ROOT] = {
      app: this,
      bodyLimit,
      logger: options.logger ?? silentLogger,
      genReqId: options.genReqId ?? fastifyRequestId,
      requestIdLogLabel: options.requestIdLogLabel ?? "reqId",
      multipartLimits: {
        parts: 1000,
        ...options.multipartLimits,
        fileSize: options.multipartLimits?.fileSize ?? bodyLimit,
      },
      entries: [],
      shapes: new Set(),
      onClose: [],
      onReady: [],
      starting: null,
      started: false,
      closed: false,
      notFound: null,
      notFoundSet: false,
    };
  }

  // ── Answering requests ──────────────────────────────────────────────

  /**
   * The answer to a web Request. It settles when the head is written; a streamed body keeps arriving after that.
   *
   * The app's own page is this computer, so the request is presented as a direct local one: the socket's peer and
   * local address are 127.0.0.1, HTTP/1.1, no forwarding headers are added, and Host comes from the Request's URL
   * (give a local URL such as http://localhost/api/...). Host validation, the IP allowlist, CSRF and the privileged gate
   * then treat it as they treat a browser on this computer. A request whose signal aborts reaches the route as a closed
   * connection, and the returned promise rejects if no answer had started.
   */
  async handle(request: Request): Promise<Response> {
    return this.dispatch(await incomingFrom(request));
  }

  /** Fastify's inject(), with the fields the Engine's callers send and read. */
  inject(options: InjectOptions): Promise<InjectResponse> {
    return inject(this, options);
  }

  /** The answer to a request handle() or inject() has read. */
  async dispatch(incoming: Incoming): Promise<Response> {
    const root = this[ROOT];
    if (root.closed) throw new Error("The host router is closed");
    await this.ready();
    if (incoming.signal?.aborted) throw incoming.signal.reason;
    return new Promise<Response>((resolve, reject) => answer(root, incoming, resolve, reject));
  }

  // ── Registration ────────────────────────────────────────────────────

  get(path: string, optionsOrHandler: unknown, handler?: unknown): this {
    addRoute(this, "GET", path, optionsOrHandler, handler);
    return this;
  }

  post(path: string, optionsOrHandler: unknown, handler?: unknown): this {
    addRoute(this, "POST", path, optionsOrHandler, handler);
    return this;
  }

  put(path: string, optionsOrHandler: unknown, handler?: unknown): this {
    addRoute(this, "PUT", path, optionsOrHandler, handler);
    return this;
  }

  patch(path: string, optionsOrHandler: unknown, handler?: unknown): this {
    addRoute(this, "PATCH", path, optionsOrHandler, handler);
    return this;
  }

  delete(path: string, optionsOrHandler: unknown, handler?: unknown): this {
    addRoute(this, "DELETE", path, optionsOrHandler, handler);
    return this;
  }

  /** Registers a plugin in a child scope (or in this one for a fastify-plugin), under its `prefix`. */
  register(plugin: unknown, options: unknown = {}): Promise<void> {
    if (this[ROOT].started) throw alreadyStarted('Cannot call "register"!');
    const load = (async () => {
      const opts = (typeof options === "function" ? options(this) : options) as Record<string, unknown>;
      const fn = (typeof plugin === "function" ? plugin : (plugin as { default?: unknown } | null)?.default) as
        ((...args: unknown[]) => unknown) | undefined;
      if (typeof fn !== "function") throw new TypeError("A plugin must be a function");
      const skipOverride = (fn as unknown as Record<symbol, unknown>)[Symbol.for("skip-override")] === true;
      const instance = skipOverride ? this : childOf(this, opts?.prefix);
      if (fn.length >= 3) {
        await new Promise<void>((resolve, reject) => {
          const result = fn.call(instance, instance, opts ?? {}, (error?: unknown) =>
            error ? reject(error) : resolve(),
          );
          if (result && typeof (result as PromiseLike<unknown>).then === "function") {
            (result as PromiseLike<unknown>).then(() => resolve(), reject);
          }
        });
      } else {
        await fn.call(instance, instance, opts ?? {});
      }
      if (instance !== this) await settle(instance[SCOPE].pending);
    })();
    // The caller may not await it; ready() does.
    load.catch(() => undefined);
    this[SCOPE].pending.push(load);
    return load;
  }

  addHook(name: string, fn: unknown): this {
    if (this[ROOT].started) throw alreadyStarted('Cannot call "addHook"!');
    if (typeof fn !== "function")
      throw fastifyError("FST_ERR_HOOK_INVALID_HANDLER", `${name} hook should be a function`);
    if (name === "onClose" || name === "onReady") {
      this[ROOT][name].push({ fn: fn as HookFn, instance: this });
    } else if ((LIFECYCLE_HOOKS as readonly string[]).includes(name) || APPLICATION_HOOKS.has(name)) {
      this[SCOPE].hooks[name as LifecycleHook | "onRoute"].push(fn as HookFn);
    } else {
      unsupported(`The ${name} hook`);
    }
    return this;
  }

  decorate(name: string, value: unknown): this {
    if (this[ROOT].started)
      throw fastifyError("FST_ERR_DEC_AFTER_START", `The decorator '${name}' has been added after start!`);
    if (name in this)
      throw fastifyError("FST_ERR_DEC_ALREADY_PRESENT", `The decorator '${name}' has already been added!`);
    if (value && typeof value === "object" && ("getter" in value || "setter" in value)) {
      unsupported(`A getter or setter decorator ('${name}')`);
    }
    (this as unknown as Record<string, unknown>)[name] = value;
    return this;
  }

  hasDecorator(name: string): boolean {
    return name in this;
  }

  setErrorHandler(handler: unknown): this {
    if (typeof handler !== "function")
      throw fastifyError("FST_ERR_ERROR_HANDLER_NOT_FN", "Error Handler must be a function");
    this[SCOPE].errorHandler = { func: handler.bind(this), parent: this[SCOPE].errorHandler };
    return this;
  }

  setNotFoundHandler(optionsOrHandler: unknown, maybeHandler?: unknown): this {
    const root = this[ROOT];
    if (this !== root.app) unsupported("setNotFoundHandler() inside a plugin");
    if (root.notFoundSet) throw new Error("Not found handler already set for Fastify instance with prefix: '/'");
    const options = (typeof optionsOrHandler === "function" ? {} : (optionsOrHandler ?? {})) as Record<string, unknown>;
    const handler = (typeof optionsOrHandler === "function" ? optionsOrHandler : maybeHandler) as
      ((...args: never[]) => unknown) | undefined;
    for (const key of Object.keys(options)) {
      if (key !== "preHandler" && key !== "preValidation") unsupported(`The not-found handler option ${key}`);
    }
    root.notFoundSet = true;
    root.notFound = makeContext(this, {
      method: undefined,
      url: undefined,
      config: {},
      handler: handler ?? (basic404 as (...args: never[]) => unknown),
      hooks: {
        preHandler: asList(options.preHandler, "preHandler"),
        preValidation: asList(options.preValidation, "preValidation"),
      },
    });
    return this;
  }

  addContentTypeParser(
    contentType: string | RegExp | Array<string | RegExp>,
    optionsOrParser: unknown,
    maybeParser?: unknown,
  ): this {
    if (this[ROOT].started) {
      throw fastifyError(
        "FST_ERR_CTP_INSTANCE_ALREADY_STARTED",
        'Cannot call "addContentTypeParser" when fastify instance is already started!',
      );
    }
    const parser = (typeof optionsOrParser === "function" ? optionsOrParser : maybeParser) as ParserFn;
    const options = typeof optionsOrParser === "function" ? {} : optionsOrParser;
    this[SCOPE].parsers.add(contentType, options, parser, this[ROOT].bodyLimit);
    return this;
  }

  removeContentTypeParser(contentType: string | RegExp | Array<string | RegExp>): void {
    if (this[ROOT].started) {
      throw fastifyError(
        "FST_ERR_CTP_INSTANCE_ALREADY_STARTED",
        'Cannot call "removeContentTypeParser" when fastify instance is already started!',
      );
    }
    this[SCOPE].parsers.remove(contentType);
  }

  hasContentTypeParser(contentType: string | RegExp): boolean {
    return this[SCOPE].parsers.has(contentType);
  }

  hasRoute(route: { method: string; url: string }): boolean {
    return this[ROOT].shapes.has(`${route.method.toUpperCase()} ${pathShape(compilePath(route.url).segments)}`);
  }

  get prefix(): string {
    return this[SCOPE].prefix;
  }

  get log(): Logger {
    return this[ROOT].logger;
  }

  get initialConfig(): { bodyLimit: number } {
    return Object.freeze({ bodyLimit: this[ROOT].bodyLimit });
  }

  /** There is no HTTP server: it never listens on an address, and it counts as started once requests are answered. */
  get server(): { listening: boolean; address(): null } {
    const root = this[ROOT];
    return { listening: root.started, address: () => null };
  }

  /**
   * Waits for every plugin to load; after this, routes, hooks and plugins can no longer be added. Every caller waits for
   * the same start, as on Fastify, and a plugin that failed to load fails each later call too.
   */
  async ready(): Promise<this> {
    const root = this[ROOT];
    await (root.starting ??= settle(root.app[SCOPE].pending).then(async () => {
      // shortcut: onReady hooks must be async, add Fastify's done callback when a hook needs it
      for (const { fn, instance } of root.onReady) await fn.call(instance);
      root.started = true;
    }));
    return this;
  }

  /** Runs the onClose hooks, the last added first, as Fastify does. */
  async close(): Promise<void> {
    const root = this[ROOT];
    if (root.closed) return;
    await this.ready().catch(() => undefined);
    root.closed = true;
    let firstError: unknown = null;
    for (const { fn, instance } of [...root.onClose].reverse()) {
      try {
        await new Promise<void>((resolve, reject) => {
          const done = (error?: unknown) => (error ? reject(error) : resolve());
          const result = (fn as (...args: unknown[]) => unknown).call(instance, instance, done);
          if (result && typeof (result as PromiseLike<unknown>).then === "function") {
            (result as PromiseLike<unknown>).then(() => resolve(), reject);
          } else if (fn.length < 2) resolve();
        });
      } catch (error) {
        firstError ??= error;
      }
    }
    if (firstError) throw firstError;
  }

  // ── Fastify members the router refuses ──────────────────────────────

  head(): never {
    return unsupported("app.head()", "GET routes answer HEAD on their own");
  }

  options(): never {
    return unsupported("app.options()");
  }

  all(): never {
    return unsupported("app.all()");
  }

  route(): never {
    return unsupported("app.route()", "use app.get(), app.post(), app.put(), app.patch() or app.delete()");
  }

  listen(): never {
    return unsupported("app.listen()", "answer requests with handle(request)");
  }

  after(): never {
    return unsupported("app.after()");
  }

  decorateRequest(name: string): never {
    return unsupported(`app.decorateRequest("${name}")`);
  }

  decorateReply(name: string): never {
    return unsupported(`app.decorateReply("${name}")`);
  }

  addSchema(): never {
    return unsupported("app.addSchema()", "routes validate with zod");
  }

  setValidatorCompiler(): never {
    return unsupported("app.setValidatorCompiler()");
  }

  setSerializerCompiler(): never {
    return unsupported("app.setSerializerCompiler()");
  }

  setReplySerializer(): never {
    return unsupported("app.setReplySerializer()");
  }

  printRoutes(): never {
    return unsupported("app.printRoutes()");
  }
}

function childOf(parent: HostRouter, prefix: unknown): HostRouter {
  const child = Object.create(parent) as HostRouter;
  const scope = parent[SCOPE];
  child[SCOPE] = {
    prefix: joinPrefix(scope.prefix, prefix),
    hooks: copyHooks(scope.hooks),
    parsers: scope.parsers.copy(),
    errorHandler: scope.errorHandler,
    pending: [],
  };
  return child;
}

/** Waits for every pending load, including loads that start while waiting. */
async function settle(pending: Promise<unknown>[]) {
  while (pending.length > 0) await Promise.all(pending.splice(0));
}

function addRoute(
  app: HostRouter,
  method: string,
  path: string,
  optionsOrHandler: unknown,
  maybeHandler: unknown,
  head = false,
) {
  const root = app[ROOT];
  const scope = app[SCOPE];
  if (root.started) throw alreadyStarted("Cannot add route!");
  const given = (typeof optionsOrHandler === "function" ? {} : { ...(optionsOrHandler as object) }) as Record<
    string,
    unknown
  >;
  const handler = typeof optionsOrHandler === "function" ? optionsOrHandler : (maybeHandler ?? given.handler);
  for (const key of Object.keys(given)) {
    if (!ROUTE_OPTIONS.has(key)) unsupported(`The route option ${key}`, `${method} ${path}`);
  }
  if (typeof handler !== "function") {
    throw fastifyError("FST_ERR_ROUTE_MISSING_HANDLER", `Missing handler function for "${method}:${path}" route.`);
  }
  const bodyLimit = given.bodyLimit;
  if (bodyLimit !== undefined && (!Number.isInteger(bodyLimit) || (bodyLimit as number) <= 0)) {
    throw fastifyError(
      "FST_ERR_ROUTE_BODY_LIMIT_OPTION_NOT_INT",
      `'bodyLimit' option must be an integer > 0. Got '${String(bodyLimit)}'`,
    );
  }
  const options: Record<string, unknown> = { ...given, handler, method };
  const prefix = scope.prefix;

  const add = (routePath: string, prefixing = false) => {
    const url = prefix + routePath;
    if (!url.startsWith("/")) throw new Error(`The route path "${url}" must start with /`);
    Object.assign(options, { url, path: url, routePath, prefix });
    // onRoute hooks see (and may change) the route, but not the extra "/prefix/" twin.
    if (!prefixing) for (const hook of scope.hooks.onRoute) (hook as (route: unknown) => void).call(app, options);
    const { segments, rank } = compilePath(url);
    const shape = `${method} ${pathShape(segments)}`;
    if (root.shapes.has(shape)) {
      throw fastifyError("FST_ERR_DUPLICATED_ROUTE", `Method '${method}' already declared for route '${url}'`);
    }
    root.shapes.add(shape);
    const hooks = Object.fromEntries(LIFECYCLE_HOOKS.map((name) => [name, asList(options[name], name)]));
    const context = makeContext(app, {
      method,
      url: prefixing ? prefix : url,
      config: { ...(options.config as object | undefined), url: prefixing ? prefix : url, method },
      handler: options.handler as (...args: never[]) => unknown,
      bodyLimit: options.bodyLimit as number | undefined,
      logLevel: options.logLevel as string | undefined,
      exposeHeadRoute: (options.exposeHeadRoute as boolean | undefined) ?? true,
      prefixTrailingSlash: options.prefixTrailingSlash as string | undefined,
      head,
      hooks,
    });
    root.entries.push({ method, path: url, segments, rank, value: context });
    // Fastify adds a HEAD route for each path a GET route takes, from the options as they were given.
    if (method === "GET" && given.exposeHeadRoute !== false) {
      addRoute(app, "HEAD", routePath, { ...given, handler }, undefined, true);
    }
  };

  if (path === "/" && prefix.length > 0 && method !== "HEAD") {
    switch (given.prefixTrailingSlash) {
      case "slash":
        add(path);
        break;
      case "no-slash":
        add("");
        break;
      default:
        add("");
        add(path, true);
    }
  } else if (path.startsWith("/") && prefix.endsWith("/")) {
    add(path.slice(1));
  } else {
    add(path);
  }
}

/**
 * Awaits the first chunk, so an empty body can be told from a body of unknown length; the chunk is kept. A request
 * that aborts first stops the wait: aborting a Request does not cancel a body stream the page supplied.
 */
async function peekBody(
  body: ReadableStream<Uint8Array> | null,
  signal: AbortSignal,
): Promise<{ stream: ReadableStream<Uint8Array> | null; empty: boolean }> {
  if (!body) return { stream: null, empty: true };
  const reader = body.getReader();
  const stop = () => void reader.cancel(signal.reason).catch(() => undefined);
  signal.addEventListener("abort", stop, { once: true });
  const first = signal.aborted ? { done: true as const } : await reader.read();
  signal.removeEventListener("abort", stop);
  if (signal.aborted) {
    stop();
    throw signal.reason;
  }
  if (first.done) return { stream: null, empty: true };
  let held: Uint8Array | null = first.value;
  const stream = new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        if (held) {
          controller.enqueue(held);
          held = null;
          return;
        }
        const next = await reader.read();
        if (next.done) controller.close();
        else controller.enqueue(next.value);
      },
      cancel: (reason) => reader.cancel(reason),
    },
    { highWaterMark: 0 },
  );
  return { stream, empty: false };
}

function parseQuery(search: string): Record<string, string | string[]> {
  // fast-querystring's shape: no prototype, repeated names collected in an array.
  const query = Object.create(null) as Record<string, string | string[]>;
  for (const [name, value] of new URLSearchParams(search)) {
    const existing = query[name];
    query[name] = existing === undefined ? value : Array.isArray(existing) ? [...existing, value] : [existing, value];
  }
  return query;
}

/** The answers Fastify writes before any route or hook runs: a URL it cannot decode, a parameter that is too long. */
function frameworkError(res: RawResponse, status: number, code: string, message: string) {
  const body = JSON.stringify({ error: "Bad Request", code, message, statusCode: status });
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": String(new TextEncoder().encode(body).byteLength),
  });
  res.end(body);
}

function answer(
  root: RootState,
  incoming: Incoming,
  resolve: (response: Response) => void,
  reject: (error: unknown) => void,
) {
  const { method, url } = incoming;
  const rawUrl = `${url.pathname}${url.search}`;
  const secure = url.protocol === "https:";
  const socket: Socket = {
    remoteAddress: incoming.remoteAddress,
    remotePort: 0,
    remoteFamily: incoming.remoteAddress.includes(":") ? "IPv6" : "IPv4",
    localAddress: incoming.localAddress,
    localPort: Number(url.port) || (secure ? 443 : 80),
    encrypted: secure,
    destroyed: false,
  };
  let settled = false;
  const body = new BodySource(incoming.body);
  const sink: ExchangeSink = {
    respond: (response) => {
      if (settled) return void response.body?.cancel().catch(() => undefined);
      settled = true;
      resolve(response);
    },
    fail: (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    },
    cancelled: (reason) => clientGone(reason),
  };
  const req = new RawRequest(method, rawUrl, incoming.headers, socket, body, (error) => res.destroy(error));
  const res = new RawResponse(sink, method === "HEAD", req);
  const onAbort = () => clientGone(incoming.signal?.reason);
  // Node closes the request once its answer is done (after the response's own close listeners) or the client leaves.
  res.once("close", () => {
    incoming.signal?.removeEventListener("abort", onAbort);
    if (!req.aborted) {
      req.complete = true;
      queueMicrotask(() => req.emit("close"));
    }
  });
  function clientGone(reason: unknown) {
    if (res.writableFinished || req.aborted) return;
    req.aborted = true;
    socket.destroyed = true;
    if (!settled) {
      settled = true;
      reject(reason ?? new DOMException("The client closed the request", "AbortError"));
    }
    body.abort();
    res.clientGone();
    req.emit("aborted");
    req.emit("close");
  }
  incoming.signal?.addEventListener("abort", onAbort, { once: true });

  const decoded = decodePath(url.pathname);
  if (decoded === null)
    return frameworkError(res, 400, "FST_ERR_BAD_URL", `'${url.pathname}' is not a valid url component`);
  const match = matchRoute(root.entries, method, decoded);
  if (match && "tooLong" in match) {
    return frameworkError(res, 414, "FST_ERR_MAX_PARAM_LENGTH", `'${url.pathname}' is exceeding the max param length`);
  }
  const context =
    match?.entry.value ??
    (root.notFound ??= makeContext(root.app, {
      method: undefined,
      url: undefined,
      config: {},
      handler: basic404 as (...args: never[]) => unknown,
      hooks: {},
    }));
  const id = root.genReqId(req);
  // A route's logLevel sets its request logger's level, as Fastify's child logger factory does.
  const bindings = { [root.requestIdLogLabel]: id };
  const log =
    (context.logLevel ? root.logger.child?.(bindings, { level: context.logLevel }) : root.logger.child?.(bindings)) ??
    root.logger;
  const request = new HostRequest({
    id,
    params: match ? match.params : {},
    query: parseQuery(url.search),
    raw: req,
    log,
    context,
    bodyLimit: root.bodyLimit,
    multipartLimits: root.multipartLimits,
  });
  const reply = new HostReply(res, request, log, context);
  res.once("finish", () => request.releaseSignal());
  const server = context.server;

  const abortHooks = context.hooks("onRequestAbort");
  if (abortHooks.length > 0) {
    req.on("close", () => {
      if (!req.aborted) return;
      runAbortHooks(server, abortHooks, request, (error) => {
        if (error) reply.log.error({ err: error }, "onRequestAborted hook failed");
      });
    });
  }

  const fail = (error: unknown) => {
    reply.isError = true;
    reply.send(error);
  };

  const runHandler = (error: unknown) => {
    if (reply.sent) return;
    if (error != null) return fail(error);
    let result: unknown;
    try {
      result = (context.handler as unknown as (...args: unknown[]) => unknown).call(server, request, reply);
    } catch (thrown) {
      return fail(thrown);
    }
    if (result === undefined) return;
    if (result !== null && typeof (result as PromiseLike<unknown>).then === "function") {
      wrapThenable(result as PromiseLike<unknown>, reply);
    } else {
      reply.send(result);
    }
  };

  const preValidation = () => {
    runHooks(server, context.hooks("preValidation"), request, reply, (error) => {
      if (reply.sent) return;
      if (error != null) return fail(error);
      runHooks(server, context.hooks("preHandler"), request, reply, runHandler);
    });
  };

  const parse = (contentType: string) => {
    const parser = context.parsers().find(contentType);
    if (!parser) {
      if (request.is404) return preValidation();
      return fail(errors.invalidMediaType());
    }
    if (parser.multipart) {
      request.multipart = true;
      return preValidation();
    }
    const limit = context.bodyLimit ?? parser.bodyLimit;
    runParser(parser, request, request.payload, limit, Number(request.headers["content-length"])).then(
      (parsed) => {
        request.body = parsed;
        preValidation();
      },
      (error: unknown) => {
        // Fastify closes a connection whose body it could not read.
        reply.header("connection", "close");
        fail(error);
      },
    );
  };

  const readBody = (error: unknown) => {
    if (reply.sent) return;
    if (error != null) return fail(error);
    if (method === "GET" || method === "HEAD" || method === "TRACE") return preValidation();
    const header = request.headers["content-type"];
    if (header === undefined) {
      const length = request.headers["content-length"];
      if (request.headers["transfer-encoding"] === undefined && (length === undefined || length === "0"))
        return preValidation();
      return parse("");
    }
    const contentType = new ContentType(header);
    if (!contentType.valid) {
      reply.isError = true;
      reply.status(415).send(errors.invalidMediaType());
      return;
    }
    parse(contentType.toString());
  };

  runHooks(server, context.hooks("onRequest"), request, reply, (error) => {
    if (reply.sent) return;
    if (error != null) return fail(error);
    const hooks = context.hooks("preParsing");
    if (hooks.length === 0) return readBody(null);
    runPayloadHooks(
      server,
      hooks,
      request,
      reply,
      request.payload,
      (hookError, payload) => {
        request.payload = payload;
        readBody(hookError);
      },
      true,
    );
  });
}
