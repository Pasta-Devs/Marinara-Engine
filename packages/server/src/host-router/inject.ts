// app.inject() as light-my-request gives it to Fastify, with the request fields the Engine and capability packages
// send (method, url, query, headers, payload, remoteAddress) and the response fields they read.
import { concat } from "./body.js";
import { hostBytes, isBytes } from "./bytes.js";
import { unsupported } from "./errors.js";
import type { HostRouter, Incoming } from "./router.js";

export type InjectOptions = {
  method?: string;
  url?: string;
  path?: string;
  query?: string | Record<string, string | string[]>;
  headers?: Record<string, string | string[] | number | undefined>;
  payload?: unknown;
  body?: unknown;
  remoteAddress?: string;
  authority?: string;
  signal?: AbortSignal;
};

const KNOWN_OPTIONS = new Set([
  "method",
  "url",
  "path",
  "query",
  "headers",
  "payload",
  "body",
  "remoteAddress",
  "authority",
  "signal",
]);

export type InjectResponse = {
  statusCode: number;
  statusMessage: string;
  headers: Record<string, string | string[]>;
  /** The body as UTF-8 text. */
  payload: string;
  body: string;
  rawPayload: Uint8Array;
  trailers: Record<string, string>;
  json<T = unknown>(): T;
  readonly cookies: never;
  stream(): never;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function requestBody(payload: unknown, headers: Record<string, string | string[]>): ReadableStream<Uint8Array> | null {
  if (payload === undefined || payload === null || payload === "") return null;
  if (payload instanceof ReadableStream) return payload;
  let bytes: Uint8Array;
  if (typeof payload === "string") bytes = encoder.encode(payload);
  else if (isBytes(payload)) bytes = payload;
  else if (typeof (payload as { pipe?: unknown }).pipe === "function") {
    return unsupported(
      "An inject() payload that is a Node stream",
      "pass a string, bytes, an object or a ReadableStream",
    );
  } else {
    bytes = encoder.encode(JSON.stringify(payload));
    if (!("content-type" in headers)) headers["content-type"] = "application/json";
  }
  if (!("content-length" in headers)) headers["content-length"] = String(bytes.byteLength);
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

export async function inject(app: HostRouter, options: InjectOptions | string): Promise<InjectResponse> {
  const opts = typeof options === "string" ? { url: options } : options;
  for (const key of Object.keys(opts)) if (!KNOWN_OPTIONS.has(key)) unsupported(`The inject() option ${key}`);
  const url = new URL(opts.url ?? opts.path ?? "/", "http://localhost");
  if (typeof opts.query === "string") {
    for (const [name, value] of new URLSearchParams(opts.query)) url.searchParams.append(name, value);
  } else if (opts.query) {
    for (const [name, value] of Object.entries(opts.query)) {
      for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(name, item);
    }
  }
  const headers: Record<string, string | string[]> = { "user-agent": "lightMyRequest" };
  for (const [name, value] of Object.entries(opts.headers ?? {})) {
    if (value !== undefined) headers[name.toLowerCase()] = Array.isArray(value) ? value.map(String) : String(value);
  }
  headers.host ??= opts.authority ?? (url.port ? url.host : `${url.hostname}:${url.protocol === "https:" ? 443 : 80}`);
  const incoming: Incoming = {
    method: (opts.method ?? "GET").toUpperCase(),
    url,
    headers,
    body: requestBody(opts.payload ?? opts.body, headers),
    signal: opts.signal ?? null,
    remoteAddress: opts.remoteAddress ?? "127.0.0.1",
    // light-my-request's socket names only its peer.
    localAddress: undefined,
  };
  const response = await app.dispatch(incoming);
  const chunks: Uint8Array[] = [];
  if (response.body) {
    // A reader, not for await: iOS has no async iteration of a ReadableStream before 27 (#11270).
    const reader = response.body.getReader();
    for (let next = await reader.read(); !next.done; next = await reader.read()) chunks.push(next.value);
  }
  const rawPayload = hostBytes(concat(chunks));
  const payload = decoder.decode(rawPayload);
  const responseHeaders: Record<string, string | string[]> = {};
  response.headers.forEach((value, name) => {
    responseHeaders[name] = value;
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) responseHeaders["set-cookie"] = cookies.length === 1 ? cookies[0]! : cookies;
  return {
    statusCode: response.status,
    statusMessage: response.statusText,
    headers: responseHeaders,
    payload,
    body: payload,
    rawPayload,
    trailers: {},
    json: <T>() => JSON.parse(payload) as T,
    get cookies(): never {
      return unsupported("The inject() response's cookies", "read headers['set-cookie']");
    },
    stream: () => unsupported("The inject() response's stream()", "read payload or rawPayload"),
  };
}
