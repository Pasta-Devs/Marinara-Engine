// The phone app's HTTP, handed to the core once, before the core loads (#11270). On a phone the core runs in the
// app's web view, whose own fetch cannot call AI providers: the browser's cross-origin rules stop it, it cannot choose
// which address a name connects to, and it hides redirects. So the app lends the core its native HTTP, the way it
// hands over its settings (host-settings.ts):
//
//   provideHostHttp({ resolve: (name) => ..., request: (request) => ... });
//   const core = await startCore();         both from core-entry.ts
//
// The core sends every outbound request through it: safeFetch's checked requests (platform-web/http-client.ts, on the
// address rules the computer uses, utils/outbound-http.ts) and the core's own calls of fetch (node/globals.ts gives
// the core this module's hostFetch in place of the web view's fetch). This file is the whole contract: the app needs
// nothing else to build its side.
//
// What the app guarantees
// -----------------------
// resolve(hostname) answers the name's addresses as the system resolver gives them, IPv4 and IPv6, in its order:
// the core connects to the first one its rules allow, so the order is the resolver's own. Each is
// `{ address, family }`: an IP address in any standard text form, without brackets or a zone, and 4 or 6. It is only
// asked about a DNS name as the URL spells it (lower case, punycode, maybe a trailing dot), never about an IP address
// or `localhost`, which the core answers itself. A name with no addresses answers an empty list. When the resolver
// cannot answer at all (no network, a timeout), it rejects with an Error whose `code` is "EAI_AGAIN".
//
// request(request) makes one HTTP exchange, and only one:
// - it follows no redirect: a 3xx is answered as it came, Location included. The core follows redirects itself and
//   checks every hop;
// - it keeps no cookies, caches nothing and adds no authentication of its own;
// - it sends `headers` as given, Cookie, Authorization, User-Agent and Accept-Encoding included, and adds only what
//   HTTP itself needs: Host (always the URL's host and port), Content-Length or Transfer-Encoding, and Connection. It
//   may add Accept-Encoding only when the core sent none, and then decodes the body itself (OkHttp and URLSession do
//   both for gzip on their own), removing Content-Encoding and Content-Length from the headers it answers with. When
//   the core sent Accept-Encoding, the body comes back as the server sent it;
// - with `connectTo` set, it connects to that address, on the URL's port, and to no other: no new lookup of the name,
//   no other address of the name when that one fails, no proxy, and no pooled connection to another address. The
//   URL's host still goes into TLS (the server name and the certificate check) and the Host header. On Android,
//   OkHttp does this with a `Dns` that answers `connectTo` for the URL's host, `proxy(Proxy.NO_PROXY)` and its
//   redirects off; the address reached is in `EventListener.connectEnd`. With `connectTo` null, it resolves the
//   name itself and connects as it would for a request of its own;
// - it answers once the status line and headers are in, with the body as a stream, not read in advance: replies
//   stream to the user as they arrive.
//
// The answer: `status` (200 to 599, the final status of this exchange; 1xx are HTTP's own), `statusText` (the reason
// phrase, empty on HTTP/2), `headers` (every header as received, a repeated name as separate pairs in order, never
// joined), `reachedAddress` (the IP address at the other end of the connection the answer came on; required when
// `connectTo` was set, null allowed otherwise) and `body` (the body's bytes as they arrive, or null when there is
// none). The stream ends with the body and errors when the transfer fails (an Error with a code such as ECONNRESET);
// when the core cancels it, the app stops the transfer and closes the connection.
//
// A request that gets no answer rejects with an Error, its `code` one the core already reads where it has one:
// ECONNREFUSED, ECONNRESET, ENETUNREACH, EHOSTUNREACH, UND_ERR_CONNECT_TIMEOUT (the app's own connect time limit),
// ENOTFOUND or EAI_AGAIN (`connectTo` null and the name did not resolve), UND_ERR_SOCKET; a TLS failure or anything
// else has a message and may have no code. EPERM says that the phone does not let the app send this request (Android
// 17's local network permission): its message tells the person what to allow.
//
// Stopping and the time limits. `signal` aborts when the core no longer wants the request: the caller gave up, a time
// limit passed, the core refused the answer or stopped reading the body. The app then cancels the native call and
// closes its connection, whatever the stage; an unanswered request may reject with any error (the core reports its
// own reason). `headersTimeoutMs` is the longest wait from sending the request to the headers, and `idleTimeoutMs`
// the longest wait for the next piece of the body; 0 means no limit. The core
// keeps both itself and aborts `signal` when one passes, so the app only has to set no shorter limit of its own:
// its native read and call timeouts take these values or none (OkHttp's default read timeout of 10 seconds would cut
// a slow model's reply). A connect time limit of its own is fine.
//
// A host that cannot choose the address. Apple's URLSession resolves the URL's name itself and cannot connect it to a
// chosen address; it reports the address it reached in its task metrics (URLSessionTaskTransactionMetrics'
// remoteAddress, iOS 13 and later), which arrive once the task is over. Such a host still answers `reachedAddress`
// truthfully and fails a request whose reached address is not `connectTo` without handing over any of its answer, and
// the core refuses that answer too. By then the request has left the phone: the other address, which may be a device
// on the user's own network, has received its headers and body, and only the reply is kept from the core. A host that
// learns the address only at the end must also hold the whole reply until then, so it cannot stream. To stream and
// keep each request on the checked address, an iPhone connects with Network.framework instead (an NWConnection to the
// address, its certificate checked against the URL's name with sec_protocol_options_set_tls_server_name, iOS 12 and
// later) and speaks HTTP over it itself.
//
// What the core guarantees
// ------------------------
// It calls request() only for http: and https: URLs that are not the app's own origin (those go to the web view's own
// fetch), resolve() only for names, and neither before provideHostHttp(): a request sent first fails with the message
// below. With `connectTo` set, the address is one the rules allowed for that request's URL. It sends lower-case header
// names, each once, and the body whole as bytes. It aborts `signal` for every request it stops wanting and cancels every
// body it does not read to the end. It checks `reachedAddress` against `connectTo` and refuses a different one before
// reading any of its body. Callers see what Node's fetch gives them: a TypeError "fetch failed" whose cause is the
// app's error, a body that fails with a TypeError "terminated" whose cause is the stream's error, the time limits as
// causes with Node's codes UND_ERR_HEADERS_TIMEOUT and UND_ERR_BODY_TIMEOUT, and the caller's own reason when it
// gives up. The Set-Cookie header does not reach the core: a web view's Response drops it, and nothing in the core
// reads it from an outbound answer.

import { ProviderPermissionError } from "../lib/app-error.js";
import { noteRefusedProvider } from "../services/connections/refused-provider.js";
import { ipToBytes } from "../utils/ip-cidr.js";
import { providerPermissions } from "./provider-permissions.js";

/** One of a name's addresses. */
export interface HostAddress {
  address: string;
  family: 4 | 6;
}

/** One HTTP exchange the core asks the app for. */
export interface HostHttpRequest {
  /** An absolute http: or https: URL. Its host goes into TLS and the Host header, also with `connectTo`. */
  url: string;
  /** The method, as fetch normalizes it (GET, POST, PUT, DELETE, HEAD, OPTIONS upper case, others as given). */
  method: string;
  /** Lower-case names, each once. Sent as given; the app adds only what HTTP itself needs. */
  headers: Array<[string, string]>;
  /** The body to send, whole, or null. */
  body: Uint8Array | null;
  /** Connect to this IP address and no other, or null to resolve the URL's host as the app would. */
  connectTo: string | null;
  /** The longest wait for the headers, in milliseconds; 0 means none. */
  headersTimeoutMs: number;
  /** The longest wait for the next piece of the body, in milliseconds; 0 means none. */
  idleTimeoutMs: number;
  /** Aborts when the core stops the request; the app then stops it and closes its connection. */
  signal: AbortSignal;
}

/** The app's answer to one exchange, given once the headers are in. */
export interface HostHttpResponse {
  status: number;
  statusText?: string;
  /** Every header as received, a repeated name as separate pairs, in order. */
  headers: Array<[string, string]>;
  /** The address at the other end of the connection; required when `connectTo` was set. */
  reachedAddress: string | null;
  /** The body as it arrives, or null when there is none. */
  body: ReadableStream<Uint8Array> | null;
}

export interface HostHttp {
  resolve(hostname: string): Promise<HostAddress[]>;
  request(request: HostHttpRequest): Promise<HostHttpResponse>;
}

let handedOver: HostHttp | undefined;

/** Hands the core the app's HTTP. Call it once, before the core loads; a second call throws. */
export function provideHostHttp(host: HostHttp): void {
  if (handedOver) throw new Error("The phone host's HTTP was already handed over");
  if (typeof host?.resolve !== "function" || typeof host?.request !== "function") {
    throw new TypeError("The phone host's HTTP must have resolve() and request()");
  }
  handedOver = host;
}

/** The app's HTTP. Throws when it was not handed over, so no request goes out through the web view by mistake. */
export function readHostHttp(): HostHttp {
  if (!handedOver) {
    throw new Error(
      "The core sent a request before the phone host handed over its HTTP: call provideHostHttp() from " +
        "platform-web/host-http.ts first",
    );
  }
  return handedOver;
}

/** How long Node's fetch waits for the headers and between pieces of the body when nothing else is set: undici's default. */
export const NODE_FETCH_TIME_LIMIT_MS = 300_000;
/** The headers Node's fetch adds when the caller set none of them, so a server sees what a computer sends. */
const NODE_FETCH_HEADERS: Array<[string, string]> = [
  ["accept", "*/*"],
  ["accept-language", "*"],
  ["sec-fetch-mode", "cors"],
  ["user-agent", "node"],
];
const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304]);

/**
 * Node's fetch's errors: a TypeError with the reason as its cause. With EPERM the reason is the message, because many
 * callers show the message alone.
 */
const fetchFailed = (cause: unknown) =>
  (cause as { code?: unknown } | null)?.code === "EPERM"
    ? new TypeError((cause as Error).message)
    : new TypeError("fetch failed", { cause });
const terminated = (cause: unknown) => new TypeError("terminated", { cause });
const timedOut = (code: string, message: string) => Object.assign(new Error(message), { name: "TimeoutError", code });

/** The request as the app gets it. */
export interface HostRequestParts {
  method: string;
  headers: Headers;
  body: Uint8Array | null;
}

/**
 * `init` as the app sends it. The web view turns the body into bytes and names its type (a string, bytes, form data,
 * search parameters or a Blob), as Node's fetch does. Its Request would also drop the headers a page may not set,
 * Cookie and Accept-Encoding among them, which the core sets on purpose, so the headers are the caller's own.
 */
export async function requestParts(url: URL, init: RequestInit): Promise<HostRequestParts> {
  const duplex = (init as { duplex?: string }).duplex;
  const request = new Request(url, {
    method: init.method,
    body: init.body ?? null,
    ...(duplex ? { duplex } : {}),
  } as RequestInit);
  const headers = new Headers(init.headers);
  const type = request.headers.get("content-type");
  if (type !== null && !headers.has("content-type")) headers.set("content-type", type);
  for (const [name, value] of NODE_FETCH_HEADERS) if (!headers.has(name)) headers.set(name, value);
  const body = request.body ? new Uint8Array(await request.arrayBuffer()) : null;
  return { method: request.method, headers, body };
}

/** Whether two IP addresses are the same, in any of their spellings. */
function sameAddress(a: string | null, b: string): boolean {
  const left = a === null ? null : ipToBytes(a);
  const right = ipToBytes(b);
  return left !== null && right !== null && left.join(".") === right.join(".");
}

export interface HostExchange {
  url: URL;
  parts: HostRequestParts;
  connectTo: string | null;
  headersTimeoutMs: number;
  idleTimeoutMs: number;
  signal?: AbortSignal | null;
}

/**
 * One exchange through the app: its answer as a Response, and the address it reached. The time limits, the caller's
 * signal and a body the caller stops reading all stop the app's request through the signal the app gets. `host` is
 * the app's HTTP, or what answers in its place (OwnServer).
 */
export async function sendThroughHost(
  exchange: HostExchange,
  host: Pick<HostHttp, "request"> = readHostHttp(),
): Promise<{ response: Response; reachedAddress: string | null }> {
  const { url, parts, connectTo, signal } = exchange;
  signal?.throwIfAborted();
  // A provider the person said no to gets nothing at all, whoever asks and whether the address was theirs or came with
  // a redirect. One they have not answered for yet is held back where what they wrote is sent
  // (services/connections/provider-permission.ts): a key check may reach it.
  const provider = url.hostname.replace(/\.$/, "");
  if (providerPermissions?.answerFor(provider) === false) {
    noteRefusedProvider(provider);
    throw new ProviderPermissionError(provider);
  }
  const stop = new AbortController();
  const stopped = new Promise<never>((_resolve, reject) =>
    stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true }),
  );
  stopped.catch(() => undefined);
  const onCallerAbort = () => stop.abort(signal!.reason);
  signal?.addEventListener("abort", onCallerAbort, { once: true });
  const release = () => signal?.removeEventListener("abort", onCallerAbort);
  const stopWith = (reason: unknown) => {
    release();
    if (!stop.signal.aborted) stop.abort(reason);
  };

  const timers = { headers: undefined as ReturnType<typeof setTimeout> | undefined };
  if (exchange.headersTimeoutMs > 0) {
    timers.headers = globalThis.setTimeout(
      () => stop.abort(fetchFailed(timedOut("UND_ERR_HEADERS_TIMEOUT", "Headers Timeout Error"))),
      exchange.headersTimeoutMs,
    );
  }
  let answer: HostHttpResponse;
  const asked = Promise.resolve().then(() =>
    host.request({
      url: url.href,
      method: parts.method,
      headers: [...parts.headers],
      body: parts.body,
      connectTo,
      headersTimeoutMs: exchange.headersTimeoutMs,
      idleTimeoutMs: exchange.idleTimeoutMs,
      signal: stop.signal,
    }),
  );
  try {
    answer = await Promise.race([asked, stopped]);
  } catch (error) {
    // An answer that comes after the core stopped waiting is let go.
    void asked.then((late) => late.body?.cancel().catch(() => undefined)).catch(() => undefined);
    const reason = stop.signal.aborted ? stop.signal.reason : fetchFailed(error);
    stopWith(reason);
    throw reason;
  } finally {
    globalThis.clearTimeout(timers.headers);
  }

  const refuse = (error: unknown): never => {
    stopWith(error);
    void answer.body?.cancel().catch(() => undefined);
    throw error;
  };
  if (connectTo !== null && !sameAddress(answer.reachedAddress, connectTo)) {
    refuse(
      new Error(
        `Refused to fetch ${url.href}: the app's connection reached ${answer.reachedAddress ?? "an unknown address"}, not the checked address ${connectTo}.`,
      ),
    );
  }
  if (!Number.isInteger(answer.status) || answer.status < 200 || answer.status > 599) {
    refuse(fetchFailed(new Error(`The app answered with status ${answer.status}`)));
  }
  const headers = new Headers();
  try {
    for (const [name, value] of answer.headers) headers.append(name, value);
  } catch (error) {
    refuse(fetchFailed(error));
  }

  let body: ReadableStream<Uint8Array> | null = null;
  if (answer.body && !NULL_BODY_STATUSES.has(answer.status) && parts.method !== "HEAD") {
    body = watchBody(answer.body, stop, stopped, exchange.idleTimeoutMs, release);
  } else {
    void answer.body?.cancel().catch(() => undefined);
    release();
  }
  let response: Response;
  try {
    // A status text the Response refuses (a control byte from the server's status line) fails like a bad header.
    response = new Response(body, { status: answer.status, statusText: answer.statusText ?? "", headers });
  } catch (error) {
    return refuse(fetchFailed(error));
  }
  Object.defineProperty(response, "url", { value: url.href });
  return { response, reachedAddress: answer.reachedAddress };
}

/** The app's body, stopped by the core's signal and by the idle time limit while the caller waits for a piece. */
function watchBody(
  source: ReadableStream<Uint8Array>,
  stop: AbortController,
  stopped: Promise<never>,
  idleTimeoutMs: number,
  done: () => void,
): ReadableStream<Uint8Array> {
  const reader = source.getReader();
  let idle: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    globalThis.clearTimeout(idle);
    done();
  };
  return new ReadableStream<Uint8Array>(
    {
      start(controller) {
        stop.signal.addEventListener(
          "abort",
          () => {
            controller.error(stop.signal.reason);
            void reader.cancel(stop.signal.reason).catch(() => undefined);
            finish();
          },
          { once: true },
        );
      },
      async pull(controller) {
        if (idleTimeoutMs > 0) {
          idle = globalThis.setTimeout(
            () => stop.abort(terminated(timedOut("UND_ERR_BODY_TIMEOUT", "Body Timeout Error"))),
            idleTimeoutMs,
          );
        }
        try {
          const { done: ended, value } = await Promise.race([reader.read(), stopped]);
          globalThis.clearTimeout(idle);
          if (ended) {
            controller.close();
            finish();
          } else {
            controller.enqueue(value);
          }
        } catch (error) {
          if (!stop.signal.aborted) stop.abort(terminated(error));
        }
      },
      cancel(reason) {
        if (!stop.signal.aborted) stop.abort(reason);
        finish();
      },
    },
    { highWaterMark: 0 },
  );
}

/** The page's own fetch and origin: a request to it is the app's, not an outbound one. */
const page = () => globalThis as { location?: { href: string; origin: string }; fetch: typeof fetch };
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
/** How many redirects Node's fetch follows. */
const MAX_FETCH_REDIRECTS = 20;

/** What answers the requests to one address in place of the app's HTTP: the Engine itself (engine-own-api.ts). */
export interface OwnServer extends Pick<HostHttp, "request"> {
  answers(url: URL): boolean;
}

/**
 * What Node's global fetch does on a computer, through the app's HTTP. Like Node's, it has no address rules and follows
 * redirects itself (up to 20, a 303 and a POST's 301 or 302 as GET, the credentials dropped when the origin changes). A
 * URL that is not http: or https: (data:, blob:) and the app's own origin are not outbound: they go to the web view's
 * own fetch, so a request for the core's own files never reaches the app's HTTP, and a redirect into that origin is
 * refused. `ownServer` gets the requests the caller makes to its address, and what it redirects back to itself, but
 * never a redirect from another server.
 */
export async function fetchAsNode(
  input: string | URL | Request,
  init: RequestInit | undefined,
  ownServer?: OwnServer,
): Promise<Response> {
  const source = input instanceof Request ? input : null;
  const own = page().location;
  let url: URL;
  try {
    url = new URL(source ? source.url : String(input), own?.href);
  } catch (error) {
    throw new TypeError(`Failed to parse URL from ${String(input)}`, { cause: error });
  }
  const outbound = (target: URL) =>
    (target.protocol === "http:" || target.protocol === "https:") && target.origin !== own?.origin;
  let toOwnServer = ownServer?.answers(url) ?? false;
  if (!toOwnServer && !outbound(url)) return page().fetch(input, init);

  const options: RequestInit = source
    ? {
        method: source.method,
        headers: source.headers,
        body: source.body ? await source.arrayBuffer() : null,
        signal: source.signal,
        redirect: source.redirect,
        ...init,
      }
    : { ...init };
  const mode = options.redirect ?? "follow";
  const parts = await requestParts(url, options);
  for (let redirects = 0; ; redirects += 1) {
    const { response } = await sendThroughHost(
      {
        url,
        parts,
        connectTo: null,
        headersTimeoutMs: NODE_FETCH_TIME_LIMIT_MS,
        idleTimeoutMs: NODE_FETCH_TIME_LIMIT_MS,
        signal: options.signal,
      },
      toOwnServer ? ownServer : undefined,
    );
    const location = response.headers.get("location");
    if (!REDIRECTS.has(response.status) || location === null || mode === "manual") {
      if (redirects > 0) Object.defineProperty(response, "redirected", { value: true });
      return response;
    }
    await response.body?.cancel().catch(() => undefined);
    if (mode === "error") throw fetchFailed(new Error("unexpected redirect"));
    if (redirects === MAX_FETCH_REDIRECTS) throw fetchFailed(new Error("redirect count exceeded"));
    let next: URL;
    try {
      next = new URL(location, url);
    } catch (error) {
      throw fetchFailed(error);
    }
    if (next.protocol !== "http:" && next.protocol !== "https:") {
      throw fetchFailed(new Error("URL scheme must be a HTTP(S) scheme"));
    }
    toOwnServer &&= ownServer!.answers(next);
    if (!toOwnServer && !outbound(next))
      throw fetchFailed(new Error(`a redirect into the app's own origin, ${next.origin}`));
    const { status } = response;
    if (
      ((status === 301 || status === 302) && parts.method === "POST") ||
      (status === 303 && !["GET", "HEAD"].includes(parts.method))
    ) {
      parts.method = "GET";
      parts.body = null;
      for (const name of ["content-encoding", "content-language", "content-location", "content-type"]) {
        parts.headers.delete(name);
      }
    }
    if (next.origin !== url.origin) {
      for (const name of ["authorization", "proxy-authorization", "cookie", "host"]) parts.headers.delete(name);
    }
    url = next;
  }
}

/** The core's fetch on a phone, in place of the web view's (node/globals.ts). */
export const hostFetch: typeof globalThis.fetch = (input, init) => fetchAsNode(input, init);
