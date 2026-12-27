// Checks on the server's outbound requests: which response content types are accepted, with and without a missing
// type allowed, and a download URL outside its allowed hostnames is refused.
//
// Then the address rules, run through each transport with the same expected result (#11270): the computer's (Node's
// DNS lookup and undici) and the phone's (the app's native HTTP, built for a phone through the switch, with a fake
// app). One fake internet answers both: on Node through a server on 127.0.0.1, on the phone through the fake app. Last,
// what only the phone's transport does: what it asks of the app, and the core's own fetch.
import assert from "node:assert/strict";
import { promises as dns } from "node:dns";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { brotliCompressSync, gzipSync } from "node:zlib";
import type { HostHttpRequest, HostHttpResponse } from "../../../packages/server/src/platform-web/host-http.js";
import {
  isAllowedResponseContentType,
  validateOutboundUrl,
} from "../../../packages/server/src/platform/http-client.js";
import * as node from "../../../packages/server/src/utils/security.js";
import { bundleWithSwitch } from "../../web-core-switch.mjs";
import { startFakeProvider } from "../fixtures/fake-provider.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";

assert.equal(isAllowedResponseContentType(null, ["application/json"]), false);
assert.equal(isAllowedResponseContentType(null, ["application/json"], true), true);
assert.equal(isAllowedResponseContentType("application/json; charset=utf-8", ["application/json"], true), true);
assert.equal(isAllowedResponseContentType("text/html; charset=utf-8", ["application/json"], true), false);
await assert.rejects(
  validateOutboundUrl("https://example.com/archive.zip", {
    allowedHostnames: ["github.com", "codeload.github.com"],
  }),
  /hostname 'example\.com' is not allowed/u,
);

type SafeFetch = typeof node.safeFetch;
process.env.LOG_LEVEL = "silent";
for (const name of ["NODE_USE_ENV_PROXY", "TRUSTED_PRIVATE_NETWORKS"]) delete process.env[name];

// The phone's build: utils/security.ts reaches platform/http-client.ts's web version through the switch, with the
// stand-ins and the globals, and the settings handed over before the core loads, as the app does. The platform modules
// without a web version yet (the storage the logger's settings name) stay Node's: the bundle imports their files.
const root = fileURLToPath(new URL("../../../", import.meta.url));
const handOver = {
  name: "host-hand-over",
  setup(build: {
    onResolve: (options: object, run: () => object) => void;
    onLoad: (options: object, run: () => object) => void;
  }) {
    build.onResolve({ filter: /^host-hand-over$/ }, () => ({ path: "host-hand-over", namespace: "host-hand-over" }));
    build.onLoad({ filter: /.*/, namespace: "host-hand-over" }, () => ({
      contents:
        'import { provideHostSettings } from "./packages/server/src/platform-web/host-settings.ts";\n' +
        'provideHostSettings({ LOG_LEVEL: "silent" });\n',
      resolveDir: root,
      loader: "js",
    }));
  },
};
const fetchBeforeTheCore = globalThis.fetch;
const { result: built, found: phoneBuild } = await bundleWithSwitch(
  {
    stdin: {
      contents: [
        'import "host-hand-over";',
        'export * as security from "./packages/server/src/utils/security.ts";',
        // platform/http-client.ts as the switch gives it to the phone.
        'export * as httpClient from "./packages/server/src/platform/http-client.ts";',
        'export * as hostHttp from "./packages/server/src/platform-web/host-http.ts";',
        'export * as notAvailable from "./packages/server/src/platform-web/not-available.ts";',
        // A core file that calls the global fetch itself.
        'export * as sidecarFetch from "./packages/server/src/services/sidecar/sidecar-fetch.ts";',
      ].join("\n"),
      resolveDir: root,
      sourcefile: "phone.ts",
      loader: "ts",
    },
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    logLevel: "silent",
    metafile: true,
    plugins: [handOver as never],
  },
  { root, mode: "probe" },
);
const phoneText = built.outputFiles[0]!.text.replace(/"platform:([^"]+)"/gu, (_whole, module: string) =>
  JSON.stringify(pathToFileURL(join(root, module)).href),
);
// The source URL names the bundle in stack traces, which would otherwise print it whole.
const phoneModule = `${phoneText}\n//# sourceURL=phone-core.mjs\n`;
const phone = await import(`data:text/javascript;base64,${Buffer.from(phoneModule).toString("base64")}`);
const fetchAfterTheCore = globalThis.fetch;
const beforeHandOver = await phone.hostHttp.hostFetch("https://public.test/ok").then(
  () => "sent",
  (error: Error) => error.message,
);

/** What the fake internet's resolver answers; a name it lacks does not resolve. */
const NAMES: Record<string, Array<{ address: string; family: 4 | 6 }>> = {
  "public.test": [{ address: "93.184.216.34", family: 4 }],
  "other.test": [{ address: "93.184.216.35", family: 4 }],
  "cdn.test": [{ address: "93.184.216.36", family: 4 }],
  // A dual-stack server whose resolver lists its IPv6 address first.
  "dual.test": [
    { address: "2606:4700:4700::1111", family: 6 },
    { address: "93.184.216.37", family: 4 },
  ],
  "private.test": [{ address: "192.168.1.5", family: 4 }],
  "loop.test": [{ address: "127.0.0.1", family: 4 }],
  "linklocal.test": [{ address: "169.254.10.10", family: 4 }],
  "reserved.test": [{ address: "198.51.100.7", family: 4 }],
  "printer.local": [{ address: "192.168.1.30", family: 4 }],
};
const COMPRESSED_TEXT = "a reply compressed by a server that was asked for none";

type Wire = { method: string; headers: Record<string, string>; body: string };
type Answer = { status: number; headers: Array<[string, string]>; body: Uint8Array };
/** Every URL the fake internet was asked for, in order. */
const hits: string[] = [];
let loopbackOrigin = "";
const text = (body: string, type = "text/plain"): Answer => ({
  status: 200,
  headers: [["content-type", type]],
  body: Buffer.from(body),
});
const redirect = (status: number, location: string): Answer => ({
  status,
  headers: [["location", location]],
  body: Buffer.alloc(0),
});
/** The headers a redirect may drop, as the last server received them. */
const ECHOED = ["authorization", "cookie", "x-api-key", "content-type", "x-kept"];
const compressed = () => gzipSync(`{"text":"${COMPRESSED_TEXT}"}`);

function internet(url: URL, request: Wire): Answer {
  hits.push(url.href);
  switch (url.pathname) {
    case "/ok":
      return text("ok");
    case "/hop1":
      return redirect(302, "/hop2");
    case "/hop2":
      return redirect(307, "https://cdn.test/final");
    case "/final":
      return text("final");
    case "/to-loopback":
      return redirect(302, `${loopbackOrigin}/ok`);
    case "/to-missing":
      return redirect(302, "https://missing.test/ok");
    case "/to-local":
      return redirect(302, "https://printer.local/ok");
    case "/to-cdn":
      return redirect(307, "https://cdn.test/echo");
    case "/to-same":
      return redirect(307, "/echo");
    case "/echo": {
      const echoed = ECHOED.filter((name) => name in request.headers).map((name) => [name, request.headers[name]]);
      const reply = { method: request.method, headers: Object.fromEntries(echoed), body: request.body };
      return text(JSON.stringify(reply), "application/json");
    }
    case "/loop":
      return redirect(302, "/loop");
    case "/html":
      return text("<p>page</p>", "text/html; charset=utf-8");
    case "/big":
      return text("abcdefgh");
    case "/gzip-sniffed":
      return { status: 200, headers: [["content-type", "application/json"]], body: compressed() };
    case "/gzip-bomb":
      return {
        status: 200,
        headers: [
          ["content-type", "application/json"],
          ["content-encoding", "gzip"],
        ],
        body: gzipSync("a".repeat(1000)),
      };
    case "/gzip-labelled":
      return {
        status: 200,
        headers: [
          ["content-type", "application/json"],
          ["content-encoding", "gzip"],
        ],
        body: compressed(),
      };
    default:
      return { status: 404, headers: [], body: Buffer.alloc(0) };
  }
}

// The computer: a server on 127.0.0.1 answers as the fake internet. A loopback URL reaches it through the real
// transport; a public name's request, whose checked address is not on this machine, is handed to it by the fetch below
// with the original URL in a header, so no request leaves this machine.
const server = await startFakeProvider((request, response, body) => {
  const original = request.headers["x-original-url"];
  const url = new URL(typeof original === "string" ? original : `http://${request.headers.host}${request.url}`);
  const headers = Object.fromEntries(
    Object.entries(request.headers).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])),
  );
  const answer = internet(url, { method: request.method ?? "GET", headers, body });
  response.writeHead(answer.status, answer.headers);
  response.end(answer.body);
});
loopbackOrigin = server.origin;
const LOOPBACK_PORT = String(server.port);

const originalLookup = dns.lookup;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit & { dispatcher?: unknown }) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") return fetchBeforeTheCore(input, init);
  const { dispatcher: _pinnedToThePublicAddress, ...rest } = init ?? {};
  const headers = new Headers(rest.headers);
  headers.set("x-original-url", url.href);
  return fetchBeforeTheCore(`${server.origin}${url.pathname}${url.search}`, { ...rest, headers });
}) as typeof fetch;
(dns as { lookup: unknown }).lookup = async (hostname: string) => {
  const records = NAMES[hostname];
  if (records) return records;
  throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { code: "ENOTFOUND", hostname });
};

// The phone: a fake app, answering as the fake internet unless a case answers itself.
const streamOf = (bytes: Uint8Array) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      if (bytes.length > 0) controller.enqueue(bytes);
      controller.close();
    },
  });
const app = {
  requests: [] as HostHttpRequest[],
  answer: undefined as ((request: HostHttpRequest) => Promise<HostHttpResponse>) | undefined,
  async resolve(hostname: string) {
    return NAMES[hostname] ?? [];
  },
  async request(request: HostHttpRequest): Promise<HostHttpResponse> {
    app.requests.push(request);
    if (app.answer) return app.answer(request);
    const url = new URL(request.url);
    const headers = Object.fromEntries(request.headers);
    const answer = internet(url, { method: request.method, headers, body: Buffer.from(request.body ?? []).toString() });
    const reachedAddress = request.connectTo ?? NAMES[url.hostname]?.[0]?.address ?? null;
    return { status: answer.status, headers: answer.headers, reachedAddress, body: streamOf(answer.body) };
  },
};
phone.hostHttp.provideHostHttp(app);

type Outcome = { ok: string } | { refused: string };
type PolicyCase = {
  name: string;
  url: string;
  options?: Parameters<SafeFetch>[1];
  /** What the caller gets: the body's text (with what `run` adds to it), or the error's message. */
  ok?: string;
  refused?: RegExp | string;
  /** The URLs the fake internet saw, when the case says. */
  hits?: string[];
};
const web = { allowedProtocols: ["https:", "http:"] };
const loopback = (path: string, host = "127.0.0.1") => `http://${host}:${LOOPBACK_PORT}${path}`;
const blocked = (address: string) =>
  new RegExp(
    `'[^']+' \\(resolved to ${address.replace(/\./gu, "\\.")}\\) is in a private, loopback, metadata, or reserved IP range\\.$`,
    "u",
  );

const POLICY_CASES: PolicyCase[] = [
  { name: "a public name is allowed", url: "https://public.test/ok", ok: "ok", hits: ["https://public.test/ok"] },
  { name: "a private address is refused", url: "https://private.test/ok", refused: blocked("192.168.1.5"), hits: [] },
  { name: "a loopback address is refused", url: "https://loop.test/ok", refused: blocked("127.0.0.1"), hits: [] },
  { name: "a loopback IP is refused", url: loopback("/ok"), options: { policy: web }, refused: blocked("127.0.0.1") },
  { name: "a link-local address is refused", url: "https://linklocal.test/ok", refused: blocked("169.254.10.10") },
  {
    name: "the cloud metadata address is refused",
    url: "http://169.254.169.254/latest/meta-data/",
    options: { policy: web },
    refused: blocked("169.254.169.254"),
  },
  { name: "a reserved address is refused", url: "https://reserved.test/ok", refused: blocked("198.51.100.7") },
  {
    name: "a local name is refused, naming the setting that allows it",
    url: "https://localhost/ok",
    options: { policy: { flagName: "PROVIDER_LOCAL_URLS_ENABLED" } },
    refused:
      "Refused to fetch https://localhost/ok: hostname 'localhost' is local or reserved. Set PROVIDER_LOCAL_URLS_ENABLED=true in your .env file to allow this (changes take effect within ~2s without a restart).",
  },
  {
    name: "allowLoopback allows a loopback IP",
    url: loopback("/ok"),
    options: { policy: { ...web, allowLoopback: true } },
    ok: "ok",
    hits: [loopback("/ok")],
  },
  {
    name: "allowLoopback allows localhost",
    url: loopback("/ok", "localhost"),
    options: { policy: { ...web, allowLoopback: true } },
    ok: "ok",
  },
  {
    name: "allowLoopback allows nothing private",
    url: "https://private.test/ok",
    options: { policy: { allowLoopback: true } },
    refused: blocked("192.168.1.5"),
  },
  {
    name: "allowLoopback allows no .local name",
    url: "http://printer.local/ok",
    options: { policy: { ...web, allowLoopback: true } },
    refused: /hostname 'printer\.local' is local or reserved\.$/u,
  },
  {
    name: "allowMdns allows a .local name on the local network",
    url: "http://printer.local/ok",
    options: { policy: { ...web, allowMdns: true } },
    ok: "ok",
  },
  {
    name: "allowMdns allows no other private name",
    url: "https://private.test/ok",
    options: { policy: { allowMdns: true } },
    refused: blocked("192.168.1.5"),
  },
  {
    name: "allowMdns allows no loopback",
    url: loopback("/ok"),
    options: { policy: { ...web, allowMdns: true } },
    refused: blocked("127.0.0.1"),
  },
  {
    name: "allowLocal allows a private address",
    url: "https://private.test/ok",
    options: { policy: { allowLocal: true } },
    ok: "ok",
  },
  {
    name: "allowLocal keeps the protocol gate",
    url: "http://private.test/ok",
    options: { policy: { allowLocal: true } },
    refused: "Refused to fetch http://private.test/ok: protocol 'http' is not allowed (allowed: https).",
  },
  {
    name: "the protocol gate refuses another scheme",
    url: "ftp://public.test/ok",
    options: { policy: web },
    refused: "Refused to fetch ftp://public.test/ok: protocol 'ftp' is not allowed (allowed: https, http).",
    hits: [],
  },
  {
    name: "the hostname gate refuses another name",
    url: "https://public.test/ok",
    options: { policy: { allowedHostnames: ["other.test"] } },
    refused: "Refused to fetch https://public.test/ok: hostname 'public.test' is not allowed.",
  },
  {
    name: "the hostname gate allows its own name in any case",
    url: "https://public.test/ok",
    options: { policy: { allowedHostnames: ["PUBLIC.test"] } },
    ok: "ok",
  },
  {
    name: "the origin gate refuses another port",
    url: "https://public.test/ok",
    options: { policy: { allowedOrigins: ["https://public.test:8443"] } },
    refused: "Refused to fetch https://public.test/ok: origin 'https://public.test' is not allowed.",
  },
  {
    name: "a name that does not resolve is refused",
    url: "https://missing.test/ok",
    refused: "getaddrinfo ENOTFOUND missing.test",
    hits: [],
  },
  {
    name: "a redirect chain that stays allowed is followed, and the final address is reported",
    url: "https://public.test/hop1",
    options: { policy: web },
    ok: "final https://cdn.test/final",
    hits: ["https://public.test/hop1", "https://public.test/hop2", "https://cdn.test/final"],
  },
  {
    name: "a remote hop's redirect to loopback is refused, though the caller allows loopback",
    url: "https://public.test/to-loopback",
    options: { policy: { ...web, allowLoopback: true, flagName: "PROVIDER_LOCAL_URLS_ENABLED" } },
    refused: blocked("127.0.0.1"),
    hits: ["https://public.test/to-loopback"],
  },
  {
    name: "a remote hop's redirect to loopback is refused, though the caller allows local URLs",
    url: "https://public.test/to-loopback",
    options: { policy: { ...web, allowLocal: true } },
    refused:
      /'127\.0\.0\.1' \(resolved to 127\.0\.0\.1\) is on this machine or the local network, and a remote server redirected here\.$/u,
    hits: ["https://public.test/to-loopback"],
  },
  {
    name: "a remote hop's redirect to a local name is refused, though the caller allows local URLs",
    url: "https://public.test/to-local",
    options: { policy: { allowLocal: true } },
    refused:
      "Refused to fetch https://printer.local/ok: hostname 'printer.local' is local, and a remote server redirected here.",
    hits: ["https://public.test/to-local"],
  },
  {
    name: "a remote hop's redirect to a name that does not resolve is refused, with no proxy to send it to",
    url: "https://public.test/to-missing",
    options: { policy: { allowLocal: true } },
    refused: "Refused to fetch https://missing.test/ok: hostname 'missing.test' did not resolve to any address.",
    hits: ["https://public.test/to-missing"],
  },
  {
    name: "a local hop's redirect to loopback is allowed when the caller allows local URLs",
    url: "https://private.test/to-loopback",
    options: { policy: { ...web, allowLocal: true } },
    ok: "ok",
    hits: ["https://private.test/to-loopback", loopback("/ok")],
  },
  {
    name: "a redirect to another origin drops the credentials, the content headers and the body",
    url: "https://public.test/to-cdn",
    options: {
      method: "POST",
      headers: {
        Authorization: "Bearer secret",
        Cookie: "session=secret",
        "X-Api-Key": "secret",
        "Content-Type": "application/json",
        "X-Kept": "kept",
      },
      body: '{"secret":true}',
    },
    ok: JSON.stringify({ method: "POST", headers: { "x-kept": "kept" }, body: "" }),
    hits: ["https://public.test/to-cdn", "https://cdn.test/echo"],
  },
  {
    name: "a redirect within the origin keeps them",
    url: "https://public.test/to-same",
    options: {
      method: "POST",
      headers: { Authorization: "Bearer secret", "Content-Type": "application/json", "X-Kept": "kept" },
      body: '{"secret":true}',
    },
    ok: JSON.stringify({
      method: "POST",
      headers: { authorization: "Bearer secret", "content-type": "application/json", "x-kept": "kept" },
      body: '{"secret":true}',
    }),
  },
  {
    name: "the redirect limit",
    url: "https://public.test/loop",
    options: { policy: { maxRedirects: 2 } },
    refused: "Outbound request exceeded redirect limit",
    hits: ["https://public.test/loop", "https://public.test/loop", "https://public.test/loop"],
  },
  {
    name: "the content-type gate",
    url: "https://public.test/html",
    options: { allowedContentTypes: ["application/json"] },
    refused: "Outbound response content type is not allowed: text/html; charset=utf-8",
  },
  {
    name: "the size limit on a buffered body",
    url: "https://public.test/big",
    options: { maxResponseBytes: 4 },
    refused: "Outbound response exceeded 4 bytes",
  },
  {
    name: "the size limit on a streamed body",
    url: "https://public.test/big",
    options: { maxResponseBytes: 4, bufferResponse: false },
    refused: "Outbound response exceeded 4 bytes",
  },
  {
    name: "the size limit with truncation",
    url: "https://public.test/big",
    options: { maxResponseBytes: 4, truncateResponseBody: true },
    ok: "abcd truncated",
  },
  {
    name: "a compressed body sent without saying so is decoded",
    url: "https://public.test/gzip-sniffed",
    options: { decodeCompressedResponse: true },
    ok: `{"text":"${COMPRESSED_TEXT}"} encoding:none`,
  },
  {
    name: "a compressed body sent with its encoding is decoded",
    url: "https://public.test/gzip-labelled",
    options: { decodeCompressedResponse: true },
    ok: `{"text":"${COMPRESSED_TEXT}"} encoding:none`,
  },
  {
    name: "a compressed body that grows past the size limit when decoded",
    url: "https://public.test/gzip-bomb",
    options: { decodeCompressedResponse: true, maxResponseBytes: 100 },
    refused: "Outbound response exceeded 100 bytes",
  },
];

/** What a case gives through one transport's safeFetch, and the URLs the fake internet saw. */
async function run(safeFetch: SafeFetch, entry: PolicyCase): Promise<{ outcome: Outcome; hits: string[] }> {
  hits.length = 0;
  let finalUrl = "";
  let truncated = false;
  try {
    const response = await safeFetch(entry.url, {
      ...entry.options,
      onFinalUrl: (url) => (finalUrl = url),
      onResponseTruncated: () => (truncated = true),
    });
    let body = await response.text();
    if (entry.url.endsWith("/hop1")) body += ` ${finalUrl}`;
    if (truncated) body += " truncated";
    if (entry.url.includes("/gzip")) body += ` encoding:${response.headers.get("content-encoding") ?? "none"}`;
    return { outcome: { ok: body }, hits: [...hits] };
  } catch (error) {
    return { outcome: { refused: (error as Error).message }, hits: [...hits] };
  }
}

function check(entry: PolicyCase, result: { outcome: Outcome; hits: string[] }) {
  const { outcome } = result;
  if (entry.ok !== undefined) {
    assert.deepEqual(outcome, { ok: entry.ok });
  } else {
    assert.ok("refused" in outcome, `it was not refused: ${JSON.stringify(outcome)}`);
    if (typeof entry.refused === "string") assert.equal(outcome.refused, entry.refused);
    else assert.match(outcome.refused, entry.refused!);
  }
  if (entry.hits) assert.deepEqual(result.hits, entry.hits, "the URLs the fake internet saw");
}

const TRANSPORTS: Record<string, SafeFetch> = { computer: node.safeFetch, phone: phone.security.safeFetch };
const tableCases = POLICY_CASES.map((entry) => ({
  name: `both transports: ${entry.name}`,
  async run() {
    const results: Record<string, Awaited<ReturnType<typeof run>>> = {};
    for (const [transport, safeFetch] of Object.entries(TRANSPORTS)) {
      results[transport] = await run(safeFetch, entry);
      try {
        check(entry, results[transport]);
      } catch (error) {
        throw new Error(`the ${transport}'s transport: ${(error as Error).message}`, { cause: error });
      }
    }
    assert.deepEqual(results.phone, results.computer, "the two transports give the same result");
  },
}));

// The phone's transport alone.
const phoneSafeFetch: SafeFetch = phone.security.safeFetch;
const CONTRACT_KEYS = ["body", "connectTo", "headers", "headersTimeoutMs", "idleTimeoutMs", "method", "signal", "url"];

/** A body the app hands over, which counts the reads the core asks for and says when the core stops it. */
function watchedBody(chunks: Uint8Array[], ends = true) {
  const seen = { reads: 0, cancelled: false };
  let next = 0;
  let stalled: ReturnType<typeof setTimeout> | undefined;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        seen.reads += 1;
        if (next < chunks.length) controller.enqueue(chunks[next++]!);
        else if (ends) controller.close();
        // A body that stalls until the core stops it; a core that never does fails the case in 3 s.
        else
          return new Promise<void>((done) => {
            stalled = setTimeout(() => {
              controller.error(new Error("the core never stopped reading a stalled body"));
              done();
            }, 3_000);
          });
      },
      cancel() {
        seen.cancelled = true;
        clearTimeout(stalled);
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, seen };
}

/** Answers each request with `respond`, for one case, and gives back the requests the app got. */
async function withAnswer<T>(
  respond: (request: HostHttpRequest) => Promise<HostHttpResponse>,
  body: (requests: HostHttpRequest[]) => Promise<T>,
): Promise<T> {
  app.requests.length = 0;
  app.answer = respond;
  try {
    return await body(app.requests);
  } finally {
    app.answer = undefined;
  }
}
const answered = (request: HostHttpRequest, extra: Partial<HostHttpResponse> = {}): Promise<HostHttpResponse> =>
  Promise.resolve({
    status: 200,
    headers: [["content-type", "text/plain"]],
    reachedAddress: request.connectTo,
    body: streamOf(Buffer.from("ok")),
    ...extra,
  });
/** An app that never answers, and stops when the core tells it to; a core that never does fails the case in 3 s. */
const never = (request: HostHttpRequest) =>
  new Promise<never>((_answer, fail) => {
    const unanswered = setTimeout(() => fail(new Error("the core never stopped waiting for the app")), 3_000);
    request.signal.addEventListener(
      "abort",
      () => {
        clearTimeout(unanswered);
        fail(request.signal.reason);
      },
      { once: true },
    );
  });
const signalStopped = async (signal: AbortSignal | undefined) => {
  for (let wait = 0; wait < 100 && !signal?.aborted; wait += 1) await new Promise((done) => setTimeout(done, 5));
  return Boolean(signal?.aborted);
};
const causeCode = (error: unknown) => ((error as { cause?: { code?: string } }).cause ?? {}).code;

const phoneCases = [
  {
    name: "phone: the build reaches neither undici nor Node's DNS, and platform/http-client.ts has its web version",
    run() {
      // esbuild names its inputs with forward slashes, relative to the working folder, on every system.
      const inputs = Object.keys(built.metafile!.inputs);
      assert.ok(
        inputs.some((input) => input.endsWith("packages/server/src/platform-web/http-client.ts")),
        "the web version is in the bundle",
      );
      assert.deepEqual(
        inputs.filter((input) =>
          /node_modules\/undici|platform\/(http-client|notices-host-lookup)\.ts|\bdns\b/u.test(input),
        ),
        [],
      );
      const missing = phoneBuild.missing.map((entry: { module: string }) => entry.module);
      assert.deepEqual(
        missing.filter((module: string) => /undici|dns|http-client|notices-host-lookup/u.test(module)),
        [],
      );
    },
  },
  {
    name: "phone: no request leaves before the app hands over its HTTP",
    run() {
      assert.match(beforeHandOver, /before the phone host handed over its HTTP: call provideHostHttp\(\)/u);
      assert.throws(() => phone.hostHttp.provideHostHttp(app), /already handed over/u);
    },
  },
  {
    name: "phone: the app is asked to connect to exactly the address that was checked",
    async run() {
      app.requests.length = 0;
      const policy = { ...web, allowLoopback: true, allowMdns: true };
      for (const url of [
        "https://public.test/ok",
        "https://dual.test/ok",
        "http://printer.local/ok",
        loopback("/ok", "localhost"),
        "http://[2606:4700:4700::1111]/ok",
      ]) {
        await (await phoneSafeFetch(url, { policy })).text();
      }
      assert.deepEqual(
        app.requests.map((request) => request.connectTo),
        // The resolver's first address; IPv4 first for a .local name and localhost, as on a computer; a literal itself.
        ["93.184.216.34", "2606:4700:4700::1111", "192.168.1.30", "127.0.0.1", "2606:4700:4700::1111"],
      );
      for (const request of app.requests) assert.deepEqual(Object.keys(request).sort(), CONTRACT_KEYS);
    },
  },
  {
    name: "phone: an answer from another address is refused and its body never read",
    async run() {
      const body = watchedBody([Buffer.from("from the router")]);
      let signal: AbortSignal | undefined;
      await withAnswer(
        (request) => {
          signal = request.signal;
          return answered(request, { reachedAddress: "192.168.1.1", body: body.stream });
        },
        () =>
          assert.rejects(
            phoneSafeFetch("https://public.test/ok"),
            new Error(
              "Refused to fetch https://public.test/ok: the app's connection reached 192.168.1.1, not the checked address 93.184.216.34.",
            ),
          ),
      );
      assert.equal(body.seen.reads, 0, "the body was never read");
      assert.equal(body.seen.cancelled, true, "the body was let go");
      assert.equal(signal?.aborted, true, "the app was told to stop");
      // The same address in another spelling is the same address.
      const same = await withAnswer(
        (request) => answered(request, { reachedAddress: "::ffff:93.184.216.34" }),
        () => phoneSafeFetch("https://public.test/ok"),
      );
      assert.equal(await same.text(), "ok");
    },
  },
  {
    name: "phone: the app is never asked to follow a redirect",
    async run() {
      app.requests.length = 0;
      await (await phoneSafeFetch("https://public.test/hop1")).text();
      assert.deepEqual(
        app.requests.map((request) => [request.url, request.connectTo]),
        [
          ["https://public.test/hop1", "93.184.216.34"],
          ["https://public.test/hop2", "93.184.216.34"],
          ["https://cdn.test/final", "93.184.216.36"],
        ],
      );
      for (const request of app.requests) assert.deepEqual(Object.keys(request).sort(), CONTRACT_KEYS);
    },
  },
  {
    name: "phone: a stopped request stops the app's request and the body stream",
    async run() {
      // Before the answer: the caller's reason, as Node's fetch gives it.
      const early = new AbortController();
      let signal: AbortSignal | undefined;
      await withAnswer(
        (request) => {
          signal = request.signal;
          return never(request);
        },
        async () => {
          const sent = phoneSafeFetch("https://public.test/ok", { signal: early.signal });
          setTimeout(() => early.abort(), 10);
          await assert.rejects(sent, { name: "AbortError" });
        },
      );
      assert.equal(signal?.aborted, true, "the app's request was stopped before its answer");

      // During the body.
      for (const stopBy of ["caller", "reader"]) {
        const body = watchedBody([Buffer.from("data: first\n\n")], false);
        const caller = new AbortController();
        await withAnswer(
          (request) => {
            signal = request.signal;
            return answered(request, { headers: [["content-type", "text/event-stream"]], body: body.stream });
          },
          async () => {
            const response = await phoneSafeFetch("https://public.test/stream", {
              bufferResponse: false,
              signal: caller.signal,
            });
            const reader = response.body!.getReader();
            assert.equal(new TextDecoder().decode((await reader.read()).value), "data: first\n\n");
            const pending = reader.read();
            if (stopBy === "caller") {
              caller.abort();
              await assert.rejects(pending, { name: "AbortError" });
            } else {
              await reader.cancel();
            }
          },
        );
        assert.equal(await signalStopped(signal), true, `${stopBy}: the app's request was stopped`);
        assert.equal(body.seen.cancelled, true, `${stopBy}: the app's body stream was stopped`);
      }
    },
  },
  {
    name: "phone: the two time limits",
    async run() {
      // agentOptions' undici limits become the app's; unset, they are undici's five minutes; 0 is none.
      app.requests.length = 0;
      await (await phoneSafeFetch("https://public.test/ok")).text();
      await (
        await phoneSafeFetch("https://public.test/ok", { agentOptions: { headersTimeout: 0, bodyTimeout: 0 } })
      ).text();
      await (
        await phoneSafeFetch("https://public.test/ok", { agentOptions: { headersTimeout: 1234, bodyTimeout: 5678 } })
      ).text();
      assert.deepEqual(
        app.requests.map((request) => [request.headersTimeoutMs, request.idleTimeoutMs]),
        [
          [300_000, 300_000],
          [0, 0],
          [1234, 5678],
        ],
      );

      // The core keeps them itself: the headers' limit fails the request as undici's does.
      let signal: AbortSignal | undefined;
      const started = Date.now();
      const late = await withAnswer(
        (request) => {
          signal = request.signal;
          return never(request);
        },
        () =>
          phoneSafeFetch("https://public.test/ok", { agentOptions: { headersTimeout: 50, bodyTimeout: 5000 } }).catch(
            (error: unknown) => error,
          ),
      );
      assert.equal((late as Error).message, "fetch failed");
      assert.equal(causeCode(late), "UND_ERR_HEADERS_TIMEOUT");
      assert.ok(Date.now() - started < 2_000, "the headers' limit ended the wait");
      assert.equal(signal?.aborted, true, "the app's request was stopped at the headers' limit");

      // The body's limit: a reply that stalls.
      const body = watchedBody([Buffer.from("data: first\n\n")], false);
      const stalled = await withAnswer(
        (request) => answered(request, { body: body.stream }),
        async () => {
          const response = await phoneSafeFetch("https://public.test/stream", {
            bufferResponse: false,
            agentOptions: { headersTimeout: 5000, bodyTimeout: 50 },
          });
          return response.text().catch((error: unknown) => error);
        },
      );
      assert.equal((stalled as Error).message, "terminated");
      assert.equal(causeCode(stalled), "UND_ERR_BODY_TIMEOUT");
      assert.equal(body.seen.cancelled, true, "the stalled body was stopped");
    },
  },
  {
    name: "phone: a repeated response header is kept, and the app's errors come back as Node's fetch gives them",
    async run() {
      for (const bufferResponse of [true, false]) {
        const response = await withAnswer(
          (request) =>
            answered(request, {
              headers: [
                ["content-type", "text/plain"],
                ["x-repeat", "one"],
                ["X-Repeat", "two"],
              ],
            }),
          () => phoneSafeFetch("https://public.test/ok", { bufferResponse }),
        );
        assert.equal(response.headers.get("x-repeat"), "one, two", `bufferResponse: ${bufferResponse}`);
        await response.text();
      }
      const refused = await withAnswer(
        () =>
          Promise.reject(Object.assign(new Error("connect ECONNREFUSED 93.184.216.34:443"), { code: "ECONNREFUSED" })),
        () => phoneSafeFetch("https://public.test/ok").catch((error: unknown) => error),
      );
      assert.ok(refused instanceof TypeError);
      assert.equal(refused.message, "fetch failed");
      assert.equal(causeCode(refused), "ECONNREFUSED");
      // What the person has to allow in the phone's settings is the message itself.
      const kept = await withAnswer(
        () => Promise.reject(Object.assign(new Error("Android does not let the app"), { code: "EPERM" })),
        () => phoneSafeFetch("https://public.test/ok").catch((error: unknown) => error),
      );
      assert.ok(kept instanceof TypeError);
      assert.equal(kept.message, "Android does not let the app");
    },
  },
  {
    name: "phone: a status text a Response cannot hold fails as fetch does and stops the app's request",
    async run() {
      for (const status of [200, 204]) {
        const body = watchedBody([Buffer.from("ok")]);
        let signal: AbortSignal | undefined;
        const failed = await withAnswer(
          (request) => {
            signal = request.signal;
            return answered(request, { status, statusText: "OK\n", body: body.stream });
          },
          () => phoneSafeFetch("https://public.test/ok").catch((error: unknown) => error),
        );
        assert.ok(failed instanceof TypeError, `${status}: ${String(failed)}`);
        assert.equal(failed.message, "fetch failed", `${status}`);
        assert.ok(failed.cause instanceof TypeError, `${status}: the cause is the Response's own error`);
        assert.equal(signal?.aborted, true, `${status}: the app's request was stopped`);
        assert.equal(body.seen.cancelled, true, `${status}: the app's body was let go`);
      }
    },
  },
  {
    name: "phone: the core's direct fetch has no address rules and follows redirects as Node's fetch does",
    async run() {
      assert.equal(fetchAfterTheCore, fetchBeforeTheCore, "loading the core leaves the page's fetch alone");
      const models = await withAnswer(
        (request) =>
          answered(request, { headers: [["content-type", "application/json"]], body: streamOf(Buffer.from("[1]")) }),
        async (requests) => {
          const value = await phone.sidecarFetch.fetchJson("http://10.0.0.5/models.json");
          assert.deepEqual(
            requests.map((request) => [request.url, request.connectTo]),
            [["http://10.0.0.5/models.json", null]],
          );
          return value;
        },
      );
      assert.deepEqual(models, [1]);

      const followed = await withAnswer(
        (request) =>
          request.url.endsWith("/form")
            ? answered(request, { status: 303, headers: [["location", "https://cdn.test/landing"]] })
            : answered(request),
        async (requests) => {
          const response = await phone.hostHttp.hostFetch("https://public.test/form", {
            method: "POST",
            body: "secret",
            headers: { Authorization: "Bearer secret", Cookie: "a=b", "Content-Type": "text/plain", "X-Kept": "k" },
          });
          return { response, requests: [...requests] };
        },
      );
      assert.equal(followed.response.redirected, true);
      assert.equal(followed.response.url, "https://cdn.test/landing");
      const [, second] = followed.requests;
      assert.equal(second!.method, "GET");
      assert.equal(second!.body, null);
      const sent = Object.fromEntries(second!.headers);
      for (const name of ["authorization", "cookie", "content-type"]) assert.equal(sent[name], undefined, name);
      assert.equal(sent["x-kept"], "k");
    },
  },
  {
    name: "phone: the app gets the caller's headers, with what Node's fetch adds where the caller set none",
    async run() {
      const sent = await withAnswer(answered, async (requests) => {
        await phone.hostHttp.hostFetch("https://public.test/ok");
        await phone.hostHttp.hostFetch("https://public.test/ok", {
          headers: { "User-Agent": "Marinara", Accept: "application/json", "X-Api-Key": "key" },
        });
        return requests.map((request) => Object.fromEntries(request.headers));
      });
      assert.deepEqual(sent, [
        { accept: "*/*", "accept-language": "*", "sec-fetch-mode": "cors", "user-agent": "node" },
        {
          accept: "application/json",
          "accept-language": "*",
          "sec-fetch-mode": "cors",
          "user-agent": "Marinara",
          "x-api-key": "key",
        },
      ]);
    },
  },
  {
    name: "phone: the core's direct fetch never sends a request for the core's own origin to the app",
    async run() {
      const page = globalThis as { location?: unknown; fetch: typeof fetch };
      const pageFetch = page.fetch;
      const pageRequests: string[] = [];
      page.location = { href: "https://localhost/app/", origin: "https://localhost" };
      page.fetch = (async (input: string | URL | Request) => {
        pageRequests.push(String(input));
        return new Response("[2]", { headers: { "content-type": "application/json" } });
      }) as typeof fetch;
      try {
        await withAnswer(
          (request) => answered(request, { status: 302, headers: [["location", "https://localhost/secret"]] }),
          async (requests) => {
            assert.deepEqual(await phone.sidecarFetch.fetchJson("https://localhost/data.json"), [2]);
            assert.deepEqual(await phone.sidecarFetch.fetchJson("/data.json"), [2]);
            assert.deepEqual(await phone.sidecarFetch.fetchJson("data:application/json,[2]"), [2]);
            await assert.rejects(phone.sidecarFetch.fetchJson("https://public.test/to-app"), (error: Error) => {
              assert.equal(error.message, "fetch failed");
              assert.match(String((error.cause as Error).message), /own origin, https:\/\/localhost/u);
              return true;
            });
            assert.deepEqual(
              requests.map((request) => request.url),
              ["https://public.test/to-app"],
            );
          },
        );
        assert.deepEqual(pageRequests, ["https://localhost/data.json", "/data.json", "data:application/json,[2]"]);
      } finally {
        delete page.location;
        page.fetch = pageFetch;
      }
    },
  },
  {
    name: "phone: the notices fetch refuses a redirect and keeps its time limit",
    async run() {
      const notices = "https://notices.test/notices.json";
      const read: string[] = [];
      const reader = async (response: Response) => void read.push(await response.text());
      await withAnswer(answered, async (requests) => {
        await phone.httpClient.withNoticesResponse(notices, 1000, reader);
        assert.deepEqual(
          requests.map((request) => [request.url, request.connectTo]),
          [[notices, null]],
        );
      });
      assert.deepEqual(read, ["ok"]);

      await withAnswer(
        (request) => answered(request, { status: 302, headers: [["location", "https://elsewhere.test/notices.json"]] }),
        async (requests) => {
          await assert.rejects(phone.httpClient.withNoticesResponse(notices, 1000, reader), (error: Error) => {
            assert.equal(error.message, "fetch failed");
            assert.equal((error.cause as Error).message, "unexpected redirect");
            return true;
          });
          assert.equal(requests.length, 1, "the redirect was not followed");
        },
      );

      let signal: AbortSignal | undefined;
      await withAnswer(
        (request) => {
          signal = request.signal;
          return never(request);
        },
        () => assert.rejects(phone.httpClient.withNoticesResponse(notices, 50, reader), { name: "TimeoutError" }),
      );
      assert.equal(signal?.aborted, true, "the app's request was stopped at the time limit");
      assert.deepEqual(read, ["ok"], "nothing else was read");
    },
  },
  {
    name: "phone: a gzip body is decoded by the zlib stand-in; Brotli stays as it came, where the computer decodes it",
    run() {
      const json = Buffer.from('{"text":"decoded"}');
      const gzip = gzipSync(json);
      const brotli = brotliCompressSync(json);
      assert.equal(Buffer.from(phone.security.decodePossiblyCompressedBody(gzip)).toString(), '{"text":"decoded"}');
      assert.equal(Buffer.from(node.decodePossiblyCompressedBody(brotli)).toString(), '{"text":"decoded"}');
      assert.ok(Buffer.from(phone.security.decodePossiblyCompressedBody(brotli)).equals(brotli));
      // A damaged gzip body stays as it came on both.
      const damaged = Buffer.from(gzip);
      damaged[damaged.length - 6]! ^= 0xff;
      assert.ok(Buffer.from(phone.security.decodePossiblyCompressedBody(damaged)).equals(damaged));
      assert.ok(node.decodePossiblyCompressedBody(damaged).equals(damaged));
    },
  },
  {
    name: "phone: what needs Node refuses with the build's not-available error",
    async run() {
      const refusal = { name: "NotAvailableOnDeviceError", code: "ERR_NOT_AVAILABLE_ON_DEVICE" };
      app.requests.length = 0;
      assert.throws(() => phone.httpClient.createDispatcher("public.test", {}), refusal);
      assert.throws(() => phone.httpClient.openWebSocketWithHeaders(new URL("wss://public.test/ws"), {}), refusal);
      await assert.rejects(phoneSafeFetch("https://public.test/ok", { dispatcher: {} }), refusal);
      assert.deepEqual(app.requests, [], "nothing reached the app");
      assert.equal(phone.notAvailable.NOT_AVAILABLE_ON_DEVICE, "ERR_NOT_AVAILABLE_ON_DEVICE");
    },
  },
];

try {
  await runNamedCases([...tableCases, ...phoneCases]);
} finally {
  globalThis.fetch = fetchBeforeTheCore;
  (dns as { lookup: unknown }).lookup = originalLookup;
  await server.close();
}
