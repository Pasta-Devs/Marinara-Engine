// The test bed for the on-device core (#11270): the core's page from mobile/core/ on one origin, the Engine's client on
// another, and a relay between them, as the phone apps will put them together. Never ships.
// - The core's server (http://localhost:<port>) serves the core's page as the app ships it (mobile/core/), its scripts
//   with the page's policy as their header, as an app must, the core bundle at web-core/core-entry.js with what
//   scripts/build-web-core.mjs writes beside it (the files the Engine ships with, the worker a custom tool's script runs
//   in), the app's page half of the HTTP (mobile/connect/host-http.mjs) and the bed's own embedder.mjs, which hands
//   the page its stand-ins (stand-ins.ts) over WebSockets, with hop-worker.mjs and transfers.mjs for its timings.
// - The interface's server (http://127.0.0.1:<port>) is the relay: it serves the client's production build as the Node
//   server does (packages/server/src/platform/client-static-config.ts: the same files, cache rules, precompressed
//   copies and fall-back to index.html) and passes every /api request to the core's page over the protocol
//   (relay.ts). It leaves the client's service worker out (sw.js answers 404), as an app's relay should: the worker is
//   there for notifications, which a web view shows none of. Its index.html carries the mark the app puts in
//   (mobile/phone-client.mjs), by which the client leaves out what a phone's core cannot do; startBed({ marked: false })
//   serves the page a computer does.
// - A fake OpenAI-compatible provider, the only address the core's HTTP reaches. It also answers for one wiki (WIKI).
// node e2e/web-core-bed/start.ts runs it on its own. The checks (the *.bed.ts files, run with
// playwright.web-core.config.ts) start one for each browser; their global setup (global-setup.ts) builds the core bundle.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { DeviceFileBackend } from "../../packages/server/src/platform-web/device-files.ts";
import { MemoryBackend } from "../../scripts/regressions/fixtures/device-files-backend.ts";
import { startFakeProvider } from "../../scripts/regressions/fixtures/fake-provider.ts";
import { isLeftOutPicture, markPhoneClient } from "../../mobile/phone-client.mjs";
import { createRelay } from "./relay.ts";
import { serveDeviceFiles, serveHostHttp } from "./stand-ins.ts";
import { acceptWebSocket, type WebSocketLink } from "./web-socket.ts";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const CLIENT_DIST = join(ROOT, "packages/client/dist");
/** Where the bed's build of the core bundle goes (global-setup.ts). */
export const CORE_BUNDLE = join(ROOT, ".tmp/web-core-bed/core-entry.js");

/** Builds the core bundle as the phone app gets it (scripts/build-web-core.mjs) into CORE_BUNDLE. */
export function buildCoreBundle() {
  const built = spawnSync(process.execPath, ["scripts/build-web-core.mjs", "--out", dirname(CORE_BUNDLE)], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (built.status !== 0) throw new Error(`The core bundle did not build:\n${built.stdout}${built.stderr}`);
  return built.stdout.trim();
}

/**
 * The core page's content security policy, as index.html sets it. The bed serves every script with it as its header, as
 * an app must: a worker, the core's or a custom tool's script's, does not take the page's (core-worker.mjs).
 */
export function corePagePolicy() {
  const page = readFileSync(join(ROOT, "mobile/core/index.html"), "utf8");
  const policy = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/u.exec(page)?.[1];
  if (!policy) throw new Error("mobile/core/index.html sets no Content-Security-Policy");
  return policy;
}

/** The header a file of the core's page goes out with for that. */
const policyOf = (file: string): Record<string, string> =>
  /\.m?js$/u.test(file) ? { "content-security-policy": corePagePolicy() } : {};

/** The core page's files, by the path the page asks for. */
const CORE_PAGE_FILES: Record<string, string> = {
  "/": "mobile/core/index.html",
  "/index.html": "mobile/core/index.html",
  "/core-page.mjs": "mobile/core/core-page.mjs",
  "/core-worker.mjs": "mobile/core/core-worker.mjs",
  "/core-hop.mjs": "mobile/core/core-hop.mjs",
  "/strings.mjs": "mobile/core/strings.mjs",
  "/hop-worker.mjs": "e2e/web-core-bed/hop-worker.mjs",
  "/transfers.mjs": "e2e/web-core-bed/transfers.mjs",
  "/relay-protocol.mjs": "mobile/core/relay-protocol.mjs",
  "/device-files.mjs": "mobile/core/device-files.mjs",
  "/host-http.mjs": "mobile/connect/host-http.mjs",
  "/embedder.mjs": "e2e/web-core-bed/embedder.mjs",
};

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".wasm": "application/wasm",
  ".glb": "model/gltf-binary",
};
const typeOf = (path: string) => TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";

/** Files left out of the interface, as the relay should leave them: the service worker. */
const LEFT_OUT = new Set(["/sw.js"]);

/** Whether a request is a page navigation, as the Node server's fall-back decides (createClientNotFoundHandler). */
function isNavigation(request: IncomingMessage) {
  const accept = request.headers.accept;
  const acceptsHtml = accept?.split(",").some((range) => {
    const [type, ...parameters] = range.split(";").map((part) => part.trim().toLowerCase());
    const quality = parameters.find((parameter) => parameter.startsWith("q="))?.slice(2) ?? "1";
    return type === "text/html" && /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/u.test(quality) && Number(quality) > 0;
  });
  const destination = request.headers["sec-fetch-dest"];
  return (
    (request.method === "GET" || request.method === "HEAD") &&
    (destination === undefined || ["document", "iframe", "frame"].includes(String(destination))) &&
    (acceptsHtml || (accept === undefined && destination === "document"))
  );
}

/** One file, whole or a single byte range, as @fastify/static sends it. */
function sendFile(request: IncomingMessage, response: ServerResponse, file: string, headers: Record<string, string>) {
  const accepted = String(request.headers["accept-encoding"] ?? "");
  for (const [encoding, suffix] of [
    ["br", ".br"],
    ["gzip", ".gz"],
  ] as const) {
    if (accepted.includes(encoding) && existsSync(file + suffix) && !request.headers.range) {
      const bytes = readFileSync(file + suffix);
      response.writeHead(200, {
        ...headers,
        "content-type": typeOf(file),
        "content-encoding": encoding,
        "content-length": String(bytes.byteLength),
        vary: "accept-encoding",
      });
      return void response.end(request.method === "HEAD" ? undefined : bytes);
    }
  }
  const bytes = readFileSync(file);
  const range = /^bytes=(\d*)-(\d*)$/u.exec(String(request.headers.range ?? ""));
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, bytes.byteLength - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), bytes.byteLength - 1) : bytes.byteLength - 1;
    if (start > end || start >= bytes.byteLength) {
      response.writeHead(416, { "content-range": `bytes */${bytes.byteLength}` });
      return void response.end();
    }
    response.writeHead(206, {
      ...headers,
      "content-type": typeOf(file),
      "accept-ranges": "bytes",
      "content-range": `bytes ${start}-${end}/${bytes.byteLength}`,
      "content-length": String(end - start + 1),
    });
    return void response.end(request.method === "HEAD" ? undefined : bytes.subarray(start, end + 1));
  }
  response.writeHead(200, {
    ...headers,
    "content-type": typeOf(file),
    "accept-ranges": "bytes",
    "content-length": String(bytes.byteLength),
  });
  response.end(request.method === "HEAD" ? undefined : bytes);
}

/**
 * The client's build, as the Node server serves it beside its routes, with what `clientPage` gives as its index.html and
 * without the files whose address `leavesOut` names.
 */
function serveClient(
  request: IncomingMessage,
  response: ServerResponse,
  dist: string,
  clientPage: () => string,
  leavesOut: (path: string) => boolean,
) {
  const url = new URL(request.url ?? "/", "http://relay");
  const pathname = decodeURIComponent(url.pathname);
  // A folder's address serves its index.html, as @fastify/static's "/" does.
  const file = resolve(dist, `.${pathname}${pathname.endsWith("/") ? "index.html" : ""}`);
  const isFile =
    (request.method === "GET" || request.method === "HEAD") &&
    !leavesOut(pathname) &&
    !/\.(?:br|gz)$/u.test(file) &&
    file.startsWith(`${dist}${sep}`) &&
    existsSync(file) &&
    statSync(file).isFile();
  if (isFile && file !== join(dist, "index.html")) {
    const name = file.slice(file.lastIndexOf(sep) + 1);
    const cache: Record<string, string> =
      name === "manifest.json"
        ? { "cache-control": "no-store, no-cache, must-revalidate", pragma: "no-cache", expires: "0" }
        : file.startsWith(`${dist}${sep}assets${sep}`) ||
            (file.startsWith(join(dist, "sprites/mari", sep)) && url.searchParams.has("v"))
          ? { "cache-control": "public, max-age=31536000, immutable" }
          : /\.(?:avif|gif|ico|jpe?g|png|svg|webp)$/u.test(name)
            ? { "cache-control": "public, max-age=86400" }
            : {};
    return sendFile(request, response, file, cache);
  }
  if (!isFile && (pathname.startsWith("/assets/") || !isNavigation(request))) {
    response.writeHead(404, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    return void response.end(JSON.stringify({ error: "Not Found" }));
  }
  response.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "referrer-policy": "no-referrer",
    "cache-control": "no-cache, must-revalidate",
    pragma: "no-cache",
    expires: "0",
  });
  response.end(request.method === "HEAD" ? undefined : clientPage());
}

/** Now, in ms since 1970 with a fraction, the clock the provider and the relay (relay.ts) both keep. */
export const now = () => performance.timeOrigin + performance.now();

/** What the fake provider was asked, and how each streamed answer ended. */
export type ProviderCall = {
  method: string;
  path: string;
  /** The last message the user sent, as JSON. */
  prompt: string;
  startedAt: number;
  /** When each piece was written. */
  sentAt: number[];
  /** Bytes written, and whether a write had to wait for the socket. */
  bytesSent: number;
  waited: boolean;
  /** "finished" once the answer was sent whole, "left" when the core closed the request first. */
  ended: "finished" | "left" | null;
};

/** The pieces of a plain reply, with a pause before each. */
export const REPLY_PIECES = ["Hello", " from", " the", " phone"];
export const PIECE_PAUSE_MS = 400;
/** Words in a message that pick the provider's answer. */
export const ENDLESS = "[endless]";
export const FLOOD = "[flood]";
export const PACED = "[paced]";
/** A paced reply: this many pieces, this far apart, as a model at a steady speed sends them. */
export const PACED_PIECES = 20;
export const PACED_PAUSE_MS = 100;
/** The text of a flood, sent as fast as the socket takes it. The core sends it on as 6-character token events. */
export const FLOOD_TEXT_BYTES = 512 * 1024;

/** The provider at a name that is not on this computer or the home network, which a phone asks about. */
export const NAMED_PROVIDER = "https://words.example";
/** The one site besides the provider the core can reach: a wiki, whose every page says WIKI_TEXT. */
export const WIKI = "https://clockwork.fandom.com";
export const WIKI_TEXT = "The tower chimes thirteen times at noon.";
/** The picture the provider makes, whatever it is asked for: one pixel. */
export const PAINTED =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

async function startProvider() {
  const calls: ProviderCall[] = [];
  /** What Professor Mari does when the last message holds these words: her commands, by the words. */
  const mariCommands = new Map<string, object[]>();
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const provider = await startFakeProvider(async (request, response, raw) => {
    const { pathname: path, searchParams } = new URL(request.url ?? "/", "http://provider");
    const body = raw ? (JSON.parse(raw) as { stream?: boolean; messages?: Array<{ role?: string }> }) : {};
    // The words that pick the answer count in the last message the user sent, not in the history before it.
    const lastAsked = [...(body.messages ?? [])].reverse().find((message) => message.role === "user");
    const call: ProviderCall = {
      method: request.method ?? "",
      path,
      prompt: JSON.stringify(lastAsked ?? ""),
      startedAt: now(),
      sentAt: [],
      bytesSent: 0,
      waited: false,
      ended: null,
    };
    calls.push(call);
    response.on("close", () => (call.ended ??= response.writableFinished ? "finished" : "left"));
    if (path.endsWith("/models")) {
      response.writeHead(200, { "content-type": "application/json" });
      return response.end(JSON.stringify({ data: [{ id: "bed-model", name: "Bed model", context_length: 32_768 }] }));
    }
    if (path.endsWith("/images/generations")) {
      response.writeHead(200, { "content-type": "application/json" });
      return response.end(JSON.stringify({ data: [{ b64_json: PAINTED }] }));
    }
    if (path === "/api.php") {
      const title = searchParams.get("page") ?? "";
      const parse = { title, displaytitle: title, pageid: 1, text: `<p>${WIKI_TEXT}</p>`, sections: [], links: [] };
      response.writeHead(200, { "content-type": "application/json" });
      return response.end(
        JSON.stringify(
          searchParams.get("action") === "parse" ? { parse } : { query: { general: { sitename: "Clockwork" } } },
        ),
      );
    }
    if (!path.endsWith("/chat/completions")) {
      response.writeHead(404, { "content-type": "application/json" });
      return response.end(JSON.stringify({ error: { message: `fake provider: no ${request.method} ${path}` } }));
    }
    const event = (content: string, finish: string | null = null) =>
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: finish ? {} : { content }, finish_reason: finish }] })}\n\n`;
    const write = async (text: string) => {
      call.bytesSent += Buffer.byteLength(text);
      call.sentAt.push(now());
      if (!response.write(text)) {
        call.waited = true;
        await new Promise<void>((resolve) => {
          const go = () => {
            response.off("drain", go);
            response.off("close", go);
            resolve();
          };
          response.on("drain", go);
          response.on("close", go);
        });
      }
    };
    if (!body.stream) {
      response.writeHead(200, { "content-type": "application/json" });
      return response.end(
        JSON.stringify({
          choices: [
            { index: 0, message: { role: "assistant", content: REPLY_PIECES.join("") }, finish_reason: "stop" },
          ],
        }),
      );
    }
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    response.flushHeaders();
    if (call.prompt.includes(ENDLESS)) {
      // A reply that never ends, a word at a time, until the core leaves.
      while (!response.destroyed) {
        await write(event(" more"));
        await pause(150);
      }
      return;
    }
    if (call.prompt.includes(PACED)) {
      for (let piece = 0; piece < PACED_PIECES && !response.destroyed; piece += 1) {
        await pause(PACED_PAUSE_MS);
        await write(event(` piece ${piece}`));
      }
      await write(event("", "stop"));
      return response.end("data: [DONE]\n\n");
    }
    if (call.prompt.includes(FLOOD)) {
      // As fast as the socket takes it, in pieces of 4 KiB.
      const word = "x".repeat(4096);
      for (let sent = 0; sent < FLOOD_TEXT_BYTES && !response.destroyed; sent += word.length) await write(event(word));
      await write(event("", "stop"));
      return response.end("data: [DONE]\n\n");
    }
    // Professor Mari's Classic prompt asks for one JSON object with her words in `say`, as a real model sends it.
    const framed = raw.includes("<workspace_command_protocol>");
    const [words, commands] = [...mariCommands].find(([words]) => call.prompt.includes(words)) ?? ["", []];
    const rest = JSON.stringify({ understoodRequest: words, commands, stop: commands.length === 0 }).slice(1);
    const pieces = framed ? ['{"say":"', ...REPLY_PIECES, `",${rest}`] : REPLY_PIECES;
    for (const piece of pieces) {
      await pause(PIECE_PAUSE_MS);
      await write(event(piece));
    }
    await write(event("", "stop"));
    response.end("data: [DONE]\n\n");
  });
  return { ...provider, calls, mariCommands };
}

export type Bed = Awaited<ReturnType<typeof startBed>>;

type BedOptions = {
  coreBundle?: string;
  clientDist?: string;
  /** Serves the client as the app does, with the phone's mark; false serves it as a computer does. */
  marked?: boolean;
  /** The phone's storage in place of the bed's own `files`, such as a folder on this computer's disk. */
  storage?: DeviceFileBackend;
  /** Files on this computer to serve the core's page, by the path it asks for, before the bed's own. */
  corePageFiles?: Record<string, string>;
};

/**
 * Starts the bed: the provider, the core's server, the relay. `files` outlasts the core's page. The last two options
 * are for scripts/perf/startup-history.mjs, which times a start-up on a folder too large for memory.
 */
export async function startBed({
  coreBundle = CORE_BUNDLE,
  clientDist = CLIENT_DIST,
  marked = true,
  storage,
  corePageFiles = {},
}: BedOptions = {}) {
  if (!existsSync(join(clientDist, "index.html"))) {
    throw new Error(`No client build at ${clientDist}: run pnpm build:client first`);
  }
  if (!existsSync(coreBundle)) {
    throw new Error(`No core bundle at ${coreBundle}: run node scripts/build-web-core.mjs --out ${coreBundle}/..`);
  }
  const clientPage = () => {
    const page = readFileSync(join(clientDist, "index.html"), "utf8");
    return marked ? markPhoneClient(page) : page;
  };
  const leavesOut = (path: string) => LEFT_OUT.has(path) || (marked && isLeftOutPicture(path.slice(1)));
  const bundle = readFileSync(coreBundle);
  // The build's folder: the bundle, the files the Engine ships with (shipped/) and their list (shipped.json).
  const built = dirname(coreBundle);
  const files = new MemoryBackend();
  const provider = await startProvider();
  const relay = createRelay();

  // The embedder's measuring channel (embedder.mjs), and what was asked on it and not answered yet.
  let measure: WebSocketLink | null = null;
  let measureId = 0;
  const measured = new Map<number, { link: WebSocketLink; done(answer: unknown): void; fail(error: Error): void }>();
  // The core page's links: server.close() waits for them, and closeAllConnections() leaves them open.
  const links = new Set<WebSocketLink>();

  const coreServer = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://core").pathname;
    const headers = { "cache-control": "no-store" };
    const given = corePageFiles[path];
    if (given) {
      const bytes = readFileSync(given);
      response.writeHead(200, {
        ...headers,
        "content-type": typeOf(given),
        "content-length": String(bytes.byteLength),
      });
      return void response.end(bytes);
    }
    if (path === "/web-core/core-entry.js") {
      response.writeHead(200, {
        ...headers,
        "content-type": typeOf(path),
        "content-length": String(bundle.byteLength),
      });
      return void response.end(bundle);
    }
    if (path.startsWith("/web-core/")) {
      // As the app serves its own files: what the build wrote beside the bundle, and nothing outside that folder.
      const file = resolve(built, decodeURIComponent(path.slice("/web-core/".length)));
      if (!file.startsWith(built + sep) || !existsSync(file) || !statSync(file).isFile()) {
        response.writeHead(404, headers);
        return void response.end();
      }
      const bytes = readFileSync(file);
      response.writeHead(200, {
        ...headers,
        ...policyOf(file),
        "content-type": typeOf(file),
        "content-length": String(bytes.byteLength),
      });
      return void response.end(bytes);
    }
    const file = CORE_PAGE_FILES[path];
    if (!file) {
      response.writeHead(404, headers);
      return void response.end();
    }
    const bytes = readFileSync(join(ROOT, file));
    response.writeHead(200, {
      ...headers,
      ...policyOf(file),
      "content-type": typeOf(file),
      "content-length": String(bytes.byteLength),
    });
    response.end(bytes);
  });
  coreServer.on("upgrade", (request, socket, head) => {
    const path = new URL(request.url ?? "/", "http://core").pathname;
    const link = acceptWebSocket(request, socket, head);
    links.add(link);
    link.onClose(() => links.delete(link));
    if (path === "/bed/relay") relay.attach(link);
    else if (path === "/bed/files") serveDeviceFiles(link, storage ?? files);
    else if (path === "/bed/http") serveHostHttp(link, provider.origin, [WIKI, NAMED_PROVIDER]);
    else if (path === "/bed/measure") {
      measure = link;
      link.onMessage((data) => {
        const answer = JSON.parse(String(data)) as { id: number };
        measured.get(answer.id)?.done(answer);
        measured.delete(answer.id);
      });
      link.onClose(() => {
        if (measure === link) measure = null;
        for (const [id, asked] of measured) {
          if (asked.link !== link) continue;
          measured.delete(id);
          asked.fail(new Error("The core's page closed its measuring channel before it answered"));
        }
      });
    } else link.close();
  });

  const interfaceServer = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://relay").pathname;
    if (path === "/api" || path.startsWith("/api/")) void relay.forward(request, response);
    else serveClient(request, response, clientDist, clientPage, leavesOut);
  });

  const listen = (server: Server) =>
    new Promise<number>((done) =>
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        done(typeof address === "object" && address ? address.port : 0);
      }),
    );
  const [corePort, interfacePort] = await Promise.all([listen(coreServer), listen(interfaceServer)]);
  const close = (server: Server) =>
    new Promise<void>((done) => {
      server.closeAllConnections();
      server.close(() => done());
    });
  return {
    /** The core's page, on an origin of its own. */
    coreUrl: `http://localhost:${corePort}/`,
    /** The interface, at the relay's address, as an app shows it. */
    interfaceUrl: `http://127.0.0.1:${interfacePort}/`,
    files,
    provider,
    relay,
    bundleBytes: bundle.byteLength,
    /**
     * Asks the core page's embedder (embedder.mjs): "direct" times `n` calls of the core's handleRelayed() with no relay
     * between, in ms, with the core's JS heap if the engine reports it; "block" is the page's longest main-thread block
     * since the last ask; "hop" times file calls through the worker against the same calls on the page.
     */
    measure<T = Record<string, unknown>>(question: Record<string, unknown>): Promise<T> {
      const link = measure;
      if (!link) throw new Error("The core's page has no measuring channel open");
      const id = (measureId += 1);
      return new Promise<T>((done, fail) => {
        measured.set(id, { link, done: done as (answer: unknown) => void, fail });
        link.send(JSON.stringify({ ...question, id }));
      });
    },
    measureDirect(n: number, path: string) {
      return this.measure<{ times: number[]; usedJSHeapSize: number | null }>({ kind: "direct", n, path });
    },
    async close() {
      for (const link of links) link.close();
      await Promise.all([close(interfaceServer), close(coreServer), provider.close()]);
    },
  };
}
