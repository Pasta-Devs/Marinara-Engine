// The request: the members of Fastify's request (lib/request.js) and @fastify/multipart's additions that the Engine's
// routes, hooks and middleware read.
import type { RequestPayload } from "./body.js";
import { errors, unsupported } from "./errors.js";
import type { RouteContext } from "./hooks.js";
import { multipartParts, type FilePart, type MultipartLimits, type MultipartOptions } from "./multipart.js";
import type { RawRequest } from "./raw.js";
import type { Logger } from "./reply.js";

export class HostRequest {
  readonly id: string;
  params: Record<string, string>;
  query: Record<string, string | string[]>;
  body: unknown = undefined;
  readonly raw: RawRequest;
  readonly log: Logger;
  /** The body as hooks and parsers read it; a preParsing hook may replace it. */
  payload: RequestPayload;
  multipart = false;
  readonly #context: RouteContext;
  readonly #bodyLimit: number;
  readonly #multipartLimits: MultipartLimits;
  #signal: { controller: AbortController; onClose: () => void } | null = null;

  constructor(options: {
    id: string;
    params: Record<string, string>;
    query: Record<string, string | string[]>;
    raw: RawRequest;
    log: Logger;
    context: RouteContext;
    bodyLimit: number;
    multipartLimits: MultipartLimits;
  }) {
    this.id = options.id;
    this.params = options.params;
    this.query = options.query;
    this.raw = options.raw;
    this.log = options.log;
    this.#context = options.context;
    this.#bodyLimit = options.bodyLimit;
    this.#multipartLimits = options.multipartLimits;
    this.payload = options.raw.body.payload();
  }

  get context(): RouteContext {
    return this.#context;
  }

  get server(): object {
    return this.#context.server;
  }

  get url(): string {
    return this.raw.url;
  }

  get originalUrl(): string {
    return this.raw.url;
  }

  get method(): string {
    return this.raw.method;
  }

  get headers(): Record<string, string | string[] | undefined> {
    return this.raw.headers;
  }

  get routeOptions() {
    const context = this.#context;
    return {
      method: context.method,
      url: context.url,
      bodyLimit: context.bodyLimit ?? this.#bodyLimit,
      handlerTimeout: 0,
      attachValidation: false,
      logLevel: context.logLevel,
      exposeHeadRoute: context.exposeHeadRoute,
      prefixTrailingSlash: context.prefixTrailingSlash,
      handler: context.handler,
      config: context.config,
      schema: undefined,
      version: undefined,
    };
  }

  get is404(): boolean {
    return this.#context.url === undefined;
  }

  get socket() {
    return this.raw.socket;
  }

  get ip(): string {
    return this.raw.socket.remoteAddress;
  }

  get host(): string {
    const host = this.raw.headers.host ?? this.raw.headers[":authority"];
    return typeof host === "string" ? host : "";
  }

  get hostname(): string {
    const host = this.host;
    return host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : (host.split(":", 1)[0] ?? "");
  }

  get port(): number | null {
    const match = /:(\d+)$/u.exec(this.host);
    return match ? Number.parseInt(match[1]!, 10) : null;
  }

  get protocol(): "http" | "https" {
    return this.raw.socket.encrypted ? "https" : "http";
  }

  /**
   * Aborts when the client goes away before the answer is finished. As on the Engine's Fastify (which has a logger),
   * a finished or hijacked answer stops watching for that, so the signal of a request that ended normally stays open.
   */
  get signal(): AbortSignal {
    if (!this.#signal) {
      const controller = new AbortController();
      const onClose = () => {
        if (!controller.signal.aborted) controller.abort();
      };
      this.#signal = { controller, onClose };
      this.raw.on("close", onClose);
    }
    return this.#signal.controller.signal;
  }

  /** The answer finished or was hijacked: Fastify's onResFinished and hijack() remove the signal's close listener. */
  releaseSignal() {
    if (this.#signal) this.raw.off("close", this.#signal.onClose);
  }

  get ips(): never {
    return unsupported("request.ips", "the router has no trustProxy");
  }

  isMultipart(): boolean {
    return this.multipart;
  }

  async *parts(options?: MultipartOptions): AsyncGenerator<unknown> {
    if (!this.multipart) throw errors.notMultipart();
    yield* multipartParts(this.raw.body, String(this.headers["content-type"]), this.#multipartLimits, options);
  }

  async file(options?: MultipartOptions): Promise<FilePart | undefined> {
    for await (const part of this.parts(options)) {
      if ((part as FilePart).file) return part as FilePart;
    }
    return undefined;
  }

  async *files(options?: MultipartOptions): AsyncGenerator<FilePart> {
    for await (const part of this.parts(options)) {
      if ((part as FilePart).file) yield part as FilePart;
    }
  }

  saveRequestFiles(): never {
    return unsupported("request.saveRequestFiles()", "read the parts with request.parts() or request.file()");
  }

  formData(): never {
    return unsupported("request.formData()", "read the parts with request.parts() or request.file()");
  }

  getDecorator(): never {
    return unsupported("request.getDecorator()");
  }

  validateInput(): never {
    return unsupported("request.validateInput()", "routes validate with zod");
  }
}
