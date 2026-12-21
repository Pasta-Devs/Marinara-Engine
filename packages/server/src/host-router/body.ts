// Request bodies the way Fastify parses them: its content-type matching, its JSON and text parsers, body limits and
// errors, and parsers a plugin adds (addContentTypeParser), scoped to that plugin.
import { errors, unsupported } from "./errors.js";
import { hostBytes } from "./bytes.js";

/** A Content-Type header read as Fastify reads it (lib/content-type.js): lowercased type, parameters kept. */
export class ContentType {
  readonly valid: boolean = false;
  readonly empty: boolean = true;
  readonly type: string = "";
  readonly subtype: string = "";
  readonly parameters = new Map<string, string>();

  constructor(header: unknown) {
    if (typeof header !== "string" || header === "" || header === "undefined") return;
    const separator = header.indexOf(";");
    const mediaType = (separator === -1 ? header : header.slice(0, separator)).toLowerCase();
    const slash = mediaType.indexOf("/");
    if (slash === -1) return;
    const type = mediaType.slice(0, slash).trimStart();
    const subtype = mediaType.slice(slash + 1).trimEnd();
    if (!/^[\w!#$%&'*+.^`|~-]+$/u.test(type) || !/^[\w!#$%&'*+.^`|~-]+\s*$/u.test(subtype)) return;
    this.valid = true;
    this.empty = false;
    this.type = type;
    this.subtype = subtype;
    if (separator === -1) return;
    const pairs =
      /(?:^|;)\s*([\w!#$%&'*+.^`|~-]+)=("(?:[\t\u0020\u0021\u0023-\u005b\u005d-\u007e\u0080-\u00ff]|\\[\t\u0020-\u00ff])*"|[\w!#$%&'*+.^`|~-]+)/gu;
    for (const [, key, raw] of header
      .slice(separator + 1)
      .trim()
      .matchAll(pairs)) {
      const value = raw!.startsWith('"') ? raw!.slice(1, -1).replace(/\\([\t\u0020-\u00ff])/gu, "$1") : raw!;
      this.parameters.set(key!.toLowerCase(), value);
    }
  }

  get mediaType(): string | undefined {
    return this.valid ? `${this.type}/${this.subtype}` : undefined;
  }

  toString(): string {
    const parameters = [...this.parameters].map(([key, value]) => `${key}="${value}"`);
    return `${this.type}/${this.subtype}${parameters.length > 0 ? `; ${parameters.join("; ")}` : ""}`;
  }
}

export type ParserDone = (error: unknown, body?: unknown) => void;
// Fastify passes the request, then the body (text or bytes for parseAs, the payload stream otherwise).
export type ParserFn = (request: unknown, body: unknown, done: ParserDone) => unknown;
export type Parser = { parseAs?: "string" | "buffer"; bodyLimit: number; fn: ParserFn; multipart?: true };

/** The request body before it is read: chunks, and destroy() to stop reading it, as Fastify's payload stream offers. */
export interface RequestPayload extends AsyncIterable<Uint8Array | string> {
  destroy(error?: unknown): void;
  receivedEncodedLength?: number;
}

/** The content-type parsers of one plugin scope; a child plugin starts with a copy of its parent's. */
export class ParserTable {
  private constructor(
    private readonly byType: Map<string, Parser>,
    private readonly patterns: RegExp[],
  ) {}

  static withDefaults(bodyLimit: number): ParserTable {
    const table = new ParserTable(new Map(), []);
    table.byType.set("application/json", { parseAs: "string", bodyLimit, fn: jsonParser });
    table.byType.set("text/plain", { parseAs: "string", bodyLimit, fn: textParser });
    // @fastify/multipart's parser only marks the request; request.file() and parts() read the body.
    table.byType.set("multipart/form-data", { bodyLimit, fn: () => undefined, multipart: true });
    return table;
  }

  copy(): ParserTable {
    return new ParserTable(new Map(this.byType), [...this.patterns]);
  }

  add(contentType: string | RegExp | Array<string | RegExp>, options: unknown, fn: ParserFn, bodyLimit: number) {
    if (Array.isArray(contentType)) {
      for (const type of contentType) this.add(type, options, fn, bodyLimit);
      return;
    }
    const { parseAs, bodyLimit: limit, ...rest } = (options ?? {}) as { parseAs?: unknown; bodyLimit?: number };
    if (Object.keys(rest).length > 0) unsupported(`addContentTypeParser option ${Object.keys(rest).join(", ")}`);
    if (parseAs !== undefined && parseAs !== "string" && parseAs !== "buffer") {
      unsupported(`addContentTypeParser parseAs "${String(parseAs)}"`);
    }
    if (typeof fn !== "function") throw new TypeError("The content type parser is not a function");
    const parser: Parser = { parseAs: parseAs as Parser["parseAs"], bodyLimit: limit || bodyLimit, fn };
    if (contentType instanceof RegExp) {
      this.patterns.unshift(contentType);
      this.byType.set(contentType.toString(), parser);
      return;
    }
    const key = contentType.trim().toLowerCase() === "*" ? "" : new ContentType(contentType.trim()).toString();
    if (this.byType.has(key) && !isDefault(key, this.byType.get(key)!)) {
      throw Object.assign(new Error(`Content type parser '${contentType}' already present.`), {
        code: "FST_ERR_CTP_ALREADY_PRESENT",
      });
    }
    this.byType.set(key, parser);
  }

  remove(contentType: string | RegExp | Array<string | RegExp>) {
    for (const type of Array.isArray(contentType) ? contentType : [contentType]) {
      if (type instanceof RegExp) {
        this.byType.delete(type.toString());
        const index = this.patterns.findIndex((pattern) => pattern.toString() === type.toString());
        if (index !== -1) this.patterns.splice(index, 1);
      } else {
        this.byType.delete(type.trim() === "*" ? "" : new ContentType(type).toString());
      }
    }
  }

  has(contentType: string | RegExp): boolean {
    return this.byType.has(
      contentType instanceof RegExp ? contentType.toString() : new ContentType(contentType).toString(),
    );
  }

  /** Fastify's lookup order: the whole normalized type, its media type, the patterns, then the catch-all "*". */
  find(header: string): Parser | undefined {
    const type = new ContentType(header);
    const exact = this.byType.get(type.toString()) ?? (type.mediaType && this.byType.get(type.mediaType));
    if (exact) return exact;
    const normalized = type.toString();
    for (const pattern of this.patterns) {
      pattern.lastIndex = 0;
      if (pattern.test(normalized)) return this.byType.get(pattern.toString());
    }
    return this.byType.get("");
  }
}

/** Fastify lets a plugin replace its own JSON and text parsers once, but no parser a plugin added. */
function isDefault(key: string, parser: Parser) {
  return (key === "application/json" && parser.fn === jsonParser) || (key === "text/plain" && parser.fn === textParser);
}

const textParser: ParserFn = (_request, body, done) => done(null, body);

// secure-json-parse with Fastify's defaults (protoAction and constructorAction "error"): a body that would set an
// object's prototype is refused. The reviver only runs when the text could hold such a key.
const MAYBE_POISONED = /proto|constructor|\\u/u;
function secureJsonParse(text: string): unknown {
  if (!MAYBE_POISONED.test(text)) return JSON.parse(text);
  return JSON.parse(text, function (key, value: unknown) {
    if (key === "__proto__") throw new SyntaxError("Object contains forbidden prototype property");
    if (key === "constructor" && value && typeof value === "object" && Object.hasOwn(value, "prototype")) {
      throw new SyntaxError("Object contains forbidden prototype property");
    }
    return value;
  });
}

function jsonParser(_request: unknown, body: unknown, done: ParserDone) {
  if ((body as string).length === 0) return done(errors.emptyJsonBody());
  let parsed: unknown;
  try {
    parsed = secureJsonParse(body as string);
  } catch {
    return done(errors.invalidJsonBody());
  }
  done(null, parsed);
}

const utf8 = new TextDecoder("utf-8", { ignoreBOM: true });
const encoder = new TextEncoder();

/** The bytes of a payload within `limit`, or Fastify's 413 as soon as it is passed. */
export async function readPayload(payload: RequestPayload, limit: number, contentLength: number): Promise<Uint8Array> {
  if (contentLength > limit) throw errors.bodyTooLarge();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for await (const chunk of payload) {
      const bytes = typeof chunk === "string" ? encoder.encode(chunk) : chunk;
      received += bytes.byteLength;
      if (received > limit || (payload.receivedEncodedLength ?? 0) > limit) {
        payload.destroy();
        throw errors.bodyTooLarge();
      }
      chunks.push(bytes);
    }
  } catch (error) {
    // Fastify's rawBody gives a stream error without a 4xx status the status 400.
    const status = (error as { statusCode?: unknown } | null)?.statusCode;
    if (error && typeof error === "object" && !(typeof status === "number" && status >= 400)) {
      (error as { statusCode: number }).statusCode = 400;
    }
    throw error;
  }
  return concat(chunks, received);
}

export function concat(chunks: Uint8Array[], length = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0)) {
  if (chunks.length === 1) return chunks[0]!;
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** Runs a parser on a body read as its parseAs asks, or on the payload itself. */
export async function runParser(
  parser: Parser,
  request: unknown,
  payload: RequestPayload,
  limit: number,
  contentLength: number,
): Promise<unknown> {
  let input: unknown = payload;
  if (parser.parseAs) {
    const bytes = await readPayload(payload, limit, contentLength);
    input = parser.parseAs === "string" ? utf8.decode(bytes) : hostBytes(bytes);
  }
  return new Promise((resolve, reject) => {
    const done: ParserDone = (error, body) => (error != null ? reject(error) : resolve(body));
    try {
      const result = parser.fn(request, input, done) as PromiseLike<unknown> | undefined;
      if (result && typeof result.then === "function") result.then((body) => done(null, body), done);
    } catch (error) {
      done(error);
    }
  });
}
