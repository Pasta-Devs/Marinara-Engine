// The phone's first boot (#11270): the whole core, built as the phone app gets it (scripts/build-web-core.mjs), starts
// on an empty data folder through its entry (packages/server/src/core-entry.ts). The app's side is played here: its
// settings, the files the Engine ships with as the phone build writes them (read from the build's folder, as the app
// reads them from its own files), an in-memory store for its data folder (fixtures/device-files-backend.ts) and its
// HTTP, which reaches a fake OpenAI-compatible provider on this computer and nothing else, as a phone with no internet
// (the last package case alone publishes an Agent catalog there).
// Everything after the hand-over goes through handle(), as the app's page asks:
// - the phone build ships the files its list names, at their sizes, nothing it leaves out, and stops with what to do
//   when an entry of the server's assets has no decision;
// - the iPhone app's build leaves out the guides that are not for an iPhone, and none that stays links to a missing one;
// - the entry refuses to start, naming what is missing, until all four are handed over, and starts once per page; a
//   saved encryption key the storage cannot read stops the files from opening unless the host hands over a key;
// - start-up runs the computer's steps in its order, seeds what a computer's first start seeds (the default preset,
//   Professor Mari, the default regex scripts, every default background and game asset, byte for byte: what a
//   computer's first start writes, but the package runtime's links and the local models' empty folders, both off on a
//   phone), and logs no warning or error a phone would log at every start;
// - the built-in tile packs, Professor Mari's built-in skills and the guides answer through their routes, and health
//   carries the build's commit;
// - a character, a chat and a message are made and read back, and a reply streams piece by piece as the provider sends
//   it, and is saved;
// - a chat export streams a ZIP from the ZIP writer (platform/zip-stream.ts) on the phone's stand-ins, and Node opens it;
// - every request is this device's own: a privileged route answers as for a local request on a computer, whatever
//   forwarding headers or host the Request carries;
// - a request the app's relay carries from the interface (handleRelayed()) reaches the core with its Host, Origin,
//   Referer, Cookie, Sec-Fetch-Site and forwarding headers as received, and gets a computer's answer from each check;
// - a feature that is off on a phone answers 501 with its reason;
// - flush(), then close() while a reply still streams, which it waits for; a second start on the same files, in a fresh
//   copy of the bundle, finds all of it, both replies included, seeds nothing again and streams another reply with the
//   saved API key;
// - flush() reports a save and a file change the storage refused together, and drains the files whatever the save did;
// - a save the storage refuses at close() rejects it with the core still open and its background work running again,
//   and no request is taken while it closes, not even one made before it whose body has not begun;
// - an answer a failed close() ended at its deadline is not waited for again by the next close();
// - close() ends a reply still open at its deadline and saves the store, and a file change the storage refused rejects
//   it and every later close(), since that change is lost;
// - a third start whose close() meets a stop step that fails still drains the files and reports both failures;
// - a fourth start whose stop step saves lorebook counts that the storage refuses as the store closes rejects close();
// - a package's fetch to the Engine's own address is answered from the start to the end of the core, over a close() that
//   failed, and refused after it as a port nobody listens on;
// - the Agent catalog's version without a phone file is refused, as an install and as an update, with a message a person
//   can read and before its download, and not offered as an update; one with a phone file is installed;
// - the core keeps none of the bytes it read to check a package's files once its phone file has run.
// No start may have a read refused because a file was not ready, and none changes a shipped file (no route writes
// there; web-core-device-files.regression.ts refuses each change). It prints both starts' times, the bytes each wrote
// to the data folder and what the file layer held (deviceFileStats).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  type Dirent,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { readFile } from "node:fs/promises";
import type { ServerResponse } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import {
  ASSETS,
  BUILD_META,
  buildWebCore,
  DOCS_UNREAD_FOLDERS,
  GAME_ASSETS_BUNDLE,
  LEFT_OUT_FILES,
  SHIPPED_FILES,
  SHIPPED_FOLDER,
  SHIPPED_MANIFEST,
  shippedParts,
  writeShippedFiles,
} from "../../build-web-core.mjs";
import { openZipArchive } from "../../../packages/server/src/lib/zip-reader.ts";
import { gameAssetsBundleHash } from "../../../packages/server/src/platform/game-assets-bundle-hash.ts";
import { APP_VERSION } from "../../../packages/shared/src/constants/defaults.ts";
import { CORE_STARTUP_PHASES } from "../fixtures/core-startup-phases.ts";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { startFakeProvider } from "../fixtures/fake-provider.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { loadPhoneBundle } from "../fixtures/phone-bundle.ts";
import { installedPackageFiles, PHONE_PACKAGE_ID } from "../fixtures/phone-package.ts";

type Any = any;
type Entry = typeof import("../../../packages/server/src/core-entry.ts");
type Core = Awaited<ReturnType<Entry["startCore"]>>;

const root = fileURLToPath(new URL("../../../", import.meta.url));
const AdmZip = createRequire(join(root, "packages/server/package.json"))("adm-zip") as new () => {
  addFile(name: string, data: Buffer): void;
  toBuffer(): Buffer;
};
const scratch = mkdtempSync(join(tmpdir(), "web-core-first-boot-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
// The data folder where a phone keeps it when the settings name none.
const PHONE_DATA = "/packages/server/data";
const SETTINGS = { LOG_LEVEL: "debug" };
// What a computer without internet logs too: the Agent store and Marinara's notices cannot be read.
const OFFLINE_WARNINGS = [
  /Could not read Agent store data; continuing without it/u,
  /\[notices\] Could not fetch Marinara notices/u,
];

const built = Date.now();
const { text } = await buildWebCore({ root, minify: false });
console.info(`Phone bundle built in ${Date.now() - built} ms: ${(text.length / 1024 / 1024).toFixed(2)} MB unminified`);
// The files the Engine ships with, as the phone build writes them beside the bundle. The app reads one by its path in
// the list; here it is read from the build's folder, and every read is counted.
const manifest = await writeShippedFiles({ root, out: scratch });
const shippedAt = (path: string) => join(scratch, SHIPPED_FOLDER, ...path.split("/"));
const shippedHash = () =>
  createHash("sha256")
    .update(
      manifest.files
        .map(
          ({ path }) =>
            `${path}\0${createHash("sha256")
              .update(readFileSync(shippedAt(path)))
              .digest("hex")}`,
        )
        .join("\n"),
    )
    .digest("hex");
const shippedBefore = shippedHash();
const shippedReads = { files: 0, bytes: 0, inFlight: 0, mostInFlight: 0, largest: 0, paths: [] as string[] };
const appFiles = {
  manifest,
  async read(path: string) {
    shippedReads.paths.push(path);
    shippedReads.inFlight += 1;
    shippedReads.mostInFlight = Math.max(shippedReads.mostInFlight, shippedReads.inFlight);
    try {
      const bytes = new Uint8Array(await readFile(shippedAt(path)));
      shippedReads.files += 1;
      shippedReads.bytes += bytes.byteLength;
      shippedReads.largest = Math.max(shippedReads.largest, bytes.byteLength);
      return bytes;
    } finally {
      shippedReads.inFlight -= 1;
    }
  },
};
const shippedBytesOf = (prefix: string) =>
  new Map(
    manifest.files
      .filter(({ path }) => path.startsWith(prefix))
      .map(({ path }) => [path.slice(prefix.length), new Uint8Array(readFileSync(shippedAt(path)))]),
  );
// The page's timers as the core uses them: platform-web/node/globals.ts takes setInterval and clearTimeout from the
// page as the bundle loads, so these see every interval the core sets and clears. `failNextClear`, once set, is thrown
// by the next interval the core clears, as a stop step that fails would throw.
const pageTimers = { setInterval: globalThis.setInterval, clearTimeout: globalThis.clearTimeout };
const coreIntervals = new Set<unknown>();
let failNextClear: Error | null = null;
const watchedTimers = {
  setInterval: ((...args: Parameters<typeof setInterval>) => {
    const interval = pageTimers.setInterval(...args);
    coreIntervals.add(interval);
    return interval;
  }) as typeof setInterval,
  clearTimeout: ((timer: Parameters<typeof clearTimeout>[0]) => {
    const failure = coreIntervals.has(timer) ? failNextClear : null;
    if (failure) {
      failNextClear = null;
      throw failure;
    }
    coreIntervals.delete(timer);
    pageTimers.clearTimeout(timer);
  }) as typeof clearTimeout,
};
/** A fresh copy of the bundle, with module state of its own, as after the app starts again. */
async function loadBundle(): Promise<Entry> {
  Object.assign(globalThis, watchedTimers);
  try {
    return await loadPhoneBundle<Entry>(text);
  } finally {
    Object.assign(globalThis, pageTimers);
  }
}

// ── The app's side ──

/** What the core logged through the page's console, by level. */
const logged: Array<{ level: string; text: string }> = [];
const consoleMethods = ["error", "warn", "info", "log", "debug", "trace"] as const;
const originalConsole = Object.fromEntries(consoleMethods.map((name) => [name, console[name]]));
const lineOf = (args: unknown[]) =>
  args
    .map((arg) =>
      typeof arg === "string"
        ? arg
        : arg instanceof Error
          ? `${arg.name}: ${arg.message}`
          : (() => {
              try {
                return JSON.stringify(arg);
              } catch {
                return String(arg);
              }
            })(),
    )
    .join(" ");
function captureConsole() {
  for (const name of consoleMethods) {
    console[name] = (...args: unknown[]) => void logged.push({ level: name, text: lineOf(args) });
  }
}
function releaseConsole() {
  for (const name of consoleMethods) console[name] = originalConsole[name] as never;
}

// The provider: an answer in three pieces with a pause before each, so the reader can tell pieces that arrive as they
// are sent from pieces that arrive together at the end. While `holdLast` is set, the last piece waits for it.
const PIECES = ["Hello", " from", " the phone"];
const PAUSE_MS = 300;
const sentAt: number[] = [];
let holdLast: Promise<void> | null = null;
const provider = await startFakeProvider(async (request, response: ServerResponse, raw) => {
  const body = raw ? JSON.parse(raw) : {};
  if (!request.url?.endsWith("/chat/completions") || !body.stream) {
    response.writeHead(404, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { message: `fake provider: no ${request.method} ${request.url}` } }));
    return;
  }
  response.writeHead(200, { "content-type": "text/event-stream" });
  for (const [index, piece] of PIECES.entries()) {
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    if (index === PIECES.length - 1) await holdLast;
    response.write(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: piece }, finish_reason: null }] })}\n\n`,
    );
    sentAt.push(Date.now());
  }
  response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\n`);
  response.end("data: [DONE]\n\n");
});

/** The app's HTTP: the fake provider is reachable, nothing else is (no internet), and every request is recorded. */
const outbound: string[] = [];
/** The files of Marinara-Agents its host serves, whatever the branch, once a case publishes some there. */
const published = new Map<string, Uint8Array>();
const CATALOG_HOST = "raw.githubusercontent.com";
const appHttp = {
  async resolve(hostname: string) {
    outbound.push(`resolve ${hostname}`);
    if (published.size && hostname === CATALOG_HOST) return [{ address: "185.199.108.133", family: 4 as const }];
    throw Object.assign(new Error(`getaddrinfo EAI_AGAIN ${hostname}`), { code: "EAI_AGAIN" });
  },
  async request(request: Any) {
    const url = new URL(request.url);
    outbound.push(`${request.method} ${url.origin}${url.pathname}`);
    if (published.size && url.hostname === CATALOG_HOST) {
      const body = published.get(url.pathname.split("/").slice(4).join("/"));
      return {
        status: body ? 200 : 404,
        headers: [["content-type", url.pathname.endsWith(".json") ? "text/plain" : "application/octet-stream"]],
        reachedAddress: request.connectTo,
        body: new Response(body && new Uint8Array(body)).body,
      };
    }
    if (url.origin !== provider.origin) {
      throw Object.assign(new Error(`connect ENETUNREACH ${url.host}`), { code: "ENETUNREACH" });
    }
    const answer = await fetch(url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
      signal: request.signal,
      redirect: "manual",
    });
    return {
      status: answer.status,
      statusText: answer.statusText,
      headers: [...answer.headers],
      reachedAddress: "127.0.0.1",
      body: answer.body,
    };
  },
};

const backend = new MemoryBackend();
// The bytes the core wrote to the data folder.
let bytesWritten = 0;
const backendWrite = backend.write.bind(backend);
backend.write = (path, bytes) => {
  bytesWritten += bytes.byteLength;
  return backendWrite(path, bytes);
};

type Started = { entry: Entry; core: Core; bootMs: number; phases: string[]; seedMs: string; writtenBefore: number };
/** The app starting the core: settings, HTTP, the shipped files and the data folder handed over, then startCore(). */
async function startPhone(files: MemoryBackend = backend): Promise<Started> {
  logged.length = 0;
  captureConsole();
  try {
    const started = performance.now();
    const writtenBefore = bytesWritten;
    const entry = await loadBundle();
    entry.provideHostSettings(SETTINGS);
    entry.provideHostHttp(appHttp);
    entry.provideShippedFiles(appFiles);
    await entry.openDeviceFiles(files, PHONE_DATA);
    const core = await entry.startCore();
    const bootMs = Math.round(performance.now() - started);
    const phases = [
      ...new Set(
        logged.flatMap(({ text }) =>
          [...text.matchAll(/"event":"startup\.phase","stage":"([^"]+)"/gu)].map((m) => m[1]),
        ),
      ),
    ];
    // How long each seed took, as the start-up's own timeline logs it.
    const seedMs = [
      ...new Map(
        logged
          .flatMap(({ text }) => [
            ...text.matchAll(/"event":"startup\.phase","stage":"seed\.([^"]+)","elapsedMs":(\d+)/gu),
          ])
          .map((m) => [m[1], `${m[1]} ${m[2]} ms`]),
      ).values(),
    ].join(", ");
    return { entry, core, bootMs, phases, seedMs, writtenBefore };
  } finally {
    releaseConsole();
  }
}

/** A request through handle(), as the page makes it. */
async function ask(core: Core, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const response = await core.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: body === undefined ? headers : { "content-type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  const text = await response.text();
  let json: Any;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  return { status: response.status, headers: response.headers, text, json };
}

/** A character's name from its route's answer, whose card data is JSON text. */
const nameOf = (character: { json: Any }) => JSON.parse(character.json?.data ?? "{}").name;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** How many replies the chat holds. */
async function assistantReplies(core: Core): Promise<number> {
  const messages = await ask(core, "GET", `/api/chats/${made.chatId}/messages`);
  return (messages.json as Any[]).filter((row) => row.role === "assistant").length;
}

/** The warnings and errors logged since the last start, but those having no internet brings. */
const unexpectedLines = () =>
  logged
    .filter(
      ({ level, text }) =>
        (level === "warn" || level === "error") && !OFFLINE_WARNINGS.some((warning) => warning.test(text)),
    )
    .map(({ text }) => text.slice(0, 400));

/**
 * Asks for a reply in the chat and reads handle()'s answer as the page does. The provider's first piece must reach the
 * reader before the provider sends its last, and the reply is the saved assistant message it returns.
 */
async function streamReply(core: Core): Promise<string> {
  await streamPieces(core);
  const messages = await ask(core, "GET", `/api/chats/${made.chatId}/messages`);
  const replies = (messages.json as Any[]).filter((row) => row.role === "assistant");
  assert.ok(replies.length, messages.text.slice(0, 600));
  const reply = replies.at(-1).content;
  assert.equal(reply.trim(), PIECES.join(""));
  return reply;
}

/** Asks the core for a reply in the chat: handle()'s answer, an event stream. */
async function askForReply(core: Core): Promise<Response> {
  sentAt.length = 0;
  const response = await core.handle(
    new Request("http://localhost/api/generate/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chatId: made.chatId }),
    }),
  );
  assert.equal(response.status, 200);
  return response;
}

/** Asks for a reply and reads handle()'s answer to its end; the first piece must arrive before the last is sent. */
async function streamPieces(core: Core): Promise<void> {
  const response = await askForReply(core);
  assert.match(response.headers.get("content-type") ?? "", /event-stream/u);
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  const arrivals: Array<{ at: number; text: string }> = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    arrivals.push({ at: Date.now(), text: decoder.decode(value, { stream: true }) });
  }
  const all = arrivals.map((arrival) => arrival.text).join("");
  assert.ok(!all.includes('"type":"error"'), all.slice(0, 600));
  const firstPiece = arrivals.find((arrival) => arrival.text.includes(PIECES[0]));
  assert.ok(firstPiece, `the stream carries the first piece: ${all.slice(0, 600)}`);
  assert.equal(sentAt.length, PIECES.length, "the provider sent every piece");
  assert.ok(
    firstPiece.at < sentAt[PIECES.length - 1]!,
    `the first piece reached the reader ${firstPiece.at - sentAt[0]!} ms after it was sent, before the last was sent`,
  );
}

/**
 * One line of what a start took and wrote, and what the file layer held after it, and its refused reads, each a
 * finding. `storedMs` is how long after it the copies it queued took to reach storage.
 */
function fileReport(label: string, started: Started, storedMs: number) {
  const stats = started.entry.deviceFileStats();
  report.push(
    `${label}: ${started.bootMs} ms (seeds: ${started.seedMs}), its files stored ${storedMs} ms later; ` +
      `${(bytesWritten - started.writtenBefore).toLocaleString("en")} bytes written to the data folder; ` +
      `${stats.files} files in ${stats.folders} folders, peak readable ${stats.peakReadableBytes} bytes, ` +
      `${stats.notReadyReads.length} reads refused as not ready` +
      (stats.notReadyReads.length ? ` (${stats.notReadyReads.join(", ")})` : ""),
  );
  return stats;
}
/** The default game assets read from the app's shipped files since the last report, by their path in the bundle. */
const gameAssetReads = () =>
  shippedReads.paths
    .filter((path) => path.startsWith(`${GAME_ASSETS_BUNDLE}/`))
    .map((path) => path.slice(GAME_ASSETS_BUNDLE.length + 1));
/** What was read from the app's shipped files since the last call. */
function shippedReport(label: string) {
  report.push(
    `${label}: read ${shippedReads.files} shipped files (${shippedReads.bytes.toLocaleString("en")} bytes) from the ` +
      `app's files, ${gameAssetReads().length} of them default game assets, at most ${shippedReads.mostInFlight} at ` +
      `once, the largest ${shippedReads.largest.toLocaleString("en")} bytes`,
  );
  Object.assign(shippedReads, { files: 0, bytes: 0, mostInFlight: 0, largest: 0, paths: [] });
}

const report: string[] = [];
let first: Started | undefined;
let second: Started | undefined;
let third: Started | undefined;
let fourth: Started | undefined;
const made: { characterId?: string; chatId?: string; reply?: string; note?: string } = {};

try {
  await runNamedCases([
    {
      name: "the phone build ships what its core reads, as its list says, nothing it leaves out, and no undecided asset",
      run: async () => {
        // The folder holds exactly the listed files, at their sizes.
        const onDisk = (
          readdirSync(join(scratch, SHIPPED_FOLDER), { recursive: true, withFileTypes: true }) as Dirent[]
        )
          .filter((entry) => entry.isFile())
          .map((entry) => {
            const path = relative(join(scratch, SHIPPED_FOLDER), join(entry.parentPath, entry.name))
              .split(sep)
              .join("/");
            return { path, size: statSync(shippedAt(path)).size };
          })
          .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
        assert.deepEqual(onDisk, manifest.files);
        assert.deepEqual(JSON.parse(readFileSync(join(scratch, SHIPPED_MANIFEST), "utf8")), manifest);
        // Each is under an entry of SHIPPED_FILES and passes its filter, or is the build's facts; none is left out.
        const under = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`);
        for (const { path } of manifest.files) {
          if (path === BUILD_META) continue;
          const shipped = SHIPPED_FILES.find((file) => under(path, file.path));
          assert.ok(shipped, `${path} ships, but no entry of SHIPPED_FILES names it`);
          assert.ok(
            !shipped.only || shipped.only(path.slice(shipped.path.length + 1)),
            `${path} ships past its filter`,
          );
          assert.ok(!path.split("/").some((part) => part.startsWith(".")), `${path} is hidden`);
          const leftOut = Object.keys(LEFT_OUT_FILES).find((folder) => under(path, folder));
          assert.equal(leftOut, undefined, `${path} ships, but LEFT_OUT_FILES leaves ${leftOut} out`);
        }
        // Each entry ships something, but the board packs, of which none is built in yet.
        for (const { path } of SHIPPED_FILES) {
          assert.ok(manifest.files.some((file) => under(file.path, path)) || path.endsWith("/board-packs"), `${path}`);
        }
        // The README is the repository's without its link to Ko-fi, which the phone apps do not have.
        const lines = (path: string) => readFileSync(path, "utf8").split("\n");
        assert.deepEqual(
          lines(shippedAt("README.md")),
          lines(join(root, "README.md")).filter((line) => !/ko-fi/iu.test(line)),
        );
        // The default game assets' hash, from the shipped copy with the seed's own function: what a computer's seed
        // computes from the repository's files, so the phone's start can take it from the list instead of the files.
        assert.deepEqual(manifest.folderHashes, {
          [GAME_ASSETS_BUNDLE]: await gameAssetsBundleHash(join(root, GAME_ASSETS_BUNDLE)),
        });
        // The build's facts, as the Node build writes its own.
        const meta = JSON.parse(readFileSync(shippedAt(BUILD_META), "utf8"));
        assert.match(meta.commit, /^[0-9a-f]{12}$/u);
        assert.equal(meta.builtAt, manifest.builtAt);
        assert.ok("branch" in meta);
        // The guides leave out the docs folders the build leaves out.
        const { EXCLUDED_DIRS } = await import("../../../packages/server/src/platform/docs-files.ts");
        assert.deepEqual([...EXCLUDED_DIRS].sort(), [...DOCS_UNREAD_FOLDERS].sort());
        // An entry of the server's assets with no decision stops the build, saying what to do (here, the build at the
        // top of this file, before any case).
        const newAsset = mkdtempSync(join(scratch, "new-asset-"));
        mkdirSync(join(newAsset, ASSETS), { recursive: true });
        writeFileSync(join(newAsset, ASSETS, "new-sounds.bin"), "x");
        await assert.rejects(
          writeShippedFiles({ root: newAsset, out: newAsset }),
          new RegExp(
            "^Error: packages/server/src/assets/new-sounds\\.bin: no decision for the phone build\\. Name each in " +
              "scripts/build-web-core\\.mjs, in SHIPPED_FILES with the code that reads it when a phone's core reads it, " +
              "or in LEFT_OUT_FILES with why a phone never does\\.$",
            "u",
          ),
        );
        console.info(
          `Shipped: ${manifest.files.length} files, ${shippedParts(manifest)
            .slice(0, 3)
            .map((part) => `${part.path} ${part.bytes.toLocaleString("en")} bytes`)
            .join(", ")} the largest`,
        );
      },
    },
    {
      name: "the iPhone app has no guide for Android or the web app, and no guide links to one that is not there",
      run: async () => {
        const out = join(scratch, "iphone");
        const guides = ["android-app", "android-termux", "ios-pwa"].map((name) => `docs/installation/${name}.md`);
        const onIphone = (await writeShippedFiles({ root, out, iphone: true })).files.map(({ path }) => path);
        const onAndroid = manifest.files.map(({ path }) => path);
        assert.deepEqual(
          onAndroid.filter((path) => !onIphone.includes(path)),
          guides,
        );
        // The guides that Professor Mari finds there, the README among them.
        const { canonicalDocumentationFiles } =
          await import("../../../packages/server/src/platform/mari-documentation-files.ts");
        const { commit } = JSON.parse(readFileSync(join(out, SHIPPED_FOLDER, BUILD_META), "utf8"));
        const atBuild = `https://github.com/Pasta-Devs/Marinara-Engine/blob/${commit}/`;
        const onGitHub = new Set<string>();
        for (const { path, absolutePath } of (await canonicalDocumentationFiles(join(out, SHIPPED_FOLDER))).files) {
          // Links in brackets, with a title or not, reference definitions and HTML's href.
          const links = /(?:\]\(<?|\]:\s*<?|href=["'])([^()\s<>"']+?\.md)(?=[#)>"'\s]|$)/gimu;
          for (const [, link] of readFileSync(absolutePath, "utf8").matchAll(links)) {
            const file = posix.join(posix.dirname(path), link!);
            assert.ok(
              onIphone.includes(file) || !onAndroid.includes(file),
              `${path} links to ${file}, which is not there`,
            );
            if (link!.startsWith(atBuild)) onGitHub.add(link!.slice(atBuild.length));
          }
        }
        assert.deepEqual([...onGitHub].sort(), guides);
      },
    },
    {
      name: "the entry refuses to start until the settings, the HTTP and the files are handed over",
      run: async () => {
        const entry = await loadBundle();
        const refused = (step: string) => async (pattern: RegExp) =>
          assert.rejects(entry.startCore(), (error: Error) => {
            assert.match(error.message, pattern, step);
            return true;
          });
        await refused("no hand-over")(/before the phone host handed over its settings: call provideHostSettings\(\)/u);
        entry.provideHostSettings(SETTINGS);
        await refused("settings only")(/before the phone host handed over its HTTP: call provideHostHttp\(\)/u);
        entry.provideHostHttp(appHttp);
        await refused("no files")(/before the phone's files were opened: await openDeviceFiles\(\)/u);
        // A saved key the storage cannot read stops the files from opening, unless the host hands over a key of its
        // own, which is the one the core uses then.
        const unreadableKey = () => {
          const files = new MemoryBackend();
          files.files.set(".encryption-key", new TextEncoder().encode(`${"ab".repeat(32)}\n`));
          files.refuse = (call) => call === "read .encryption-key";
          return files;
        };
        await assert.rejects(entry.openDeviceFiles(unreadableKey(), PHONE_DATA), { code: "EIO" });
        const keyed = await loadBundle();
        keyed.provideHostSettings({ ...SETTINGS, ENCRYPTION_KEY: "cd".repeat(32) });
        await keyed.openDeviceFiles(unreadableKey(), PHONE_DATA);
        // Files opened without the files the Engine ships with, which come too late after them: no start, since the
        // core has no default preset to start on.
        keyed.provideHostHttp(appHttp);
        keyed.provideShippedFiles(appFiles);
        await assert.rejects(
          keyed.startCore(),
          /before the phone host handed over the files the Engine ships with: call provideShippedFiles\(\) from platform-web\/shipped-files\.ts before openDeviceFiles\(\)/u,
        );
        // A data folder that would hide a shipped file is refused.
        const overlapping = await loadBundle();
        overlapping.provideHostSettings({ ...SETTINGS, DATA_DIR: "/packages/server" });
        overlapping.provideShippedFiles(appFiles);
        await assert.rejects(
          overlapping.openDeviceFiles(new MemoryBackend(), "/packages/server"),
          /data folder \/packages\/server overlaps the shipped file \/packages\/server\/src\/[^ ]+: open it elsewhere/u,
        );
      },
    },
    {
      name: "the core starts on an empty data folder through its entry, with a computer's start-up steps",
      run: async () => {
        first = await startPhone();
        const steps = first.phases.filter((phase) => (CORE_STARTUP_PHASES as readonly string[]).includes(phase));
        assert.deepEqual(steps, [...CORE_STARTUP_PHASES]);
        assert.deepEqual(first.phases.slice(0, 1), ["storage.diagnostics"]);
        assert.ok(first.phases.includes("app.build"));
        await assert.rejects(first.entry.startCore(), /The core was already started on this page/u);
        // The copies the seeds queued reach storage after the start; the app's pause would wait for them.
        const stored = performance.now();
        await first.core.flush();
        assert.deepEqual(fileReport("First start", first, Math.round(performance.now() - stored)).notReadyReads, []);
        // Each default game asset is read once, for its copy: the seed takes the bundle's hash from the list.
        assert.deepEqual(gameAssetReads().sort(), [...shippedBytesOf(`${GAME_ASSETS_BUNDLE}/`).keys()].sort());
        shippedReport("First start");
        // The layer sends one call at a time, so a copy holds one shipped file's bytes at a time.
        assert.equal(backend.mostAtOnce, 1);
      },
    },
    {
      name: "it logs no warning or error at start-up but what having no internet brings",
      run: () => assert.deepEqual(unexpectedLines(), []),
    },
    {
      name: "the first start seeds what a computer's does: the preset, Professor Mari, every default background and game asset",
      run: async () => {
        const { core } = first!;
        const mari = await ask(core, "GET", "/api/characters/__professor_mari__");
        assert.equal(mari.status, 200, mari.text);
        const presets = await ask(core, "GET", "/api/prompts/");
        assert.equal(presets.status, 200, presets.text);
        assert.ok(
          (presets.json as Any[]).some((preset) => preset.isDefault || /default/iu.test(preset.name)),
          presets.text.slice(0, 400),
        );
        // The preset seeded is the shipped one: the seed records the hash of the file it read.
        const presetSeed = backend.files.get(
          "storage/tables/app_settings/seed%3Amarinara-universal-preset%3Asha256.json",
        );
        assert.equal(
          JSON.parse(new TextDecoder().decode(presetSeed))[0].value,
          createHash("sha256")
            .update(readFileSync(shippedAt("packages/server/src/db/default-preset.json")))
            .digest("hex"),
        );
        // The rest of what a computer's first start on an empty data folder writes, file by file (the preset's rows
        // carry a new id on every install). A computer also writes the package runtime's links and the local models'
        // empty folders, for two features that are off on a phone.
        const written = [...backend.files.keys()].map((path) =>
          path.replace(/^(storage\/tables\/(?:chat_presets|choice_blocks|prompt_\w+))\/[^/]+$/u, "$1/<id>"),
        );
        for (const path of [
          "storage/manifest.json",
          "storage/tables/app_settings/chat-window-default-upgrade-v1.json",
          "storage/tables/app_settings/connection%4Dodel%53tars%4Digrated.json",
          "storage/tables/app_settings/mari-runtime.json",
          "storage/tables/app_settings/migration%3Amari-pi-default.json",
          "storage/tables/app_settings/seed%3Amarinara-universal-preset%3Asnapshot-sha256.json",
          "storage/tables/app_settings/tts%41udio%43onnection%4Digrated.json",
          "storage/tables/characters/%5F%5Fprofessor%5Fmari%5F%5F.json",
          "storage/tables/choice_blocks/<id>",
          "storage/tables/prompt_groups/<id>",
          "storage/tables/prompt_presets/<id>",
          "storage/tables/prompt_sections/<id>",
          "storage/tables/regex_scripts/default-clean-html.json",
          "storage/tables/regex_scripts/default-collapse-newlines.json",
          "capability-packages/availability-migration-v1.json",
          "capability-packages/hierarchical-maps-selection-correction-v1.json",
          "capability-packages/noodle-extraction-migration-v1.json",
          "game-assets/manifest.json",
        ])
          assert.ok(written.includes(path), `the first start wrote ${path}`);
        assert.equal(written.filter((path) => path === "storage/tables/chat_presets/<id>").length, 2);
        // The backgrounds: the built-in black one and every shipped one, byte for byte, each with its tags.
        const backgrounds = shippedBytesOf("packages/server/src/assets/default-backgrounds/");
        const stored = backend.filesUnder("backgrounds");
        assert.deepEqual(
          [...stored.keys()].filter((name) => name !== "meta.json").sort(),
          ["Black.jpg", ...backgrounds.keys()].sort(),
        );
        for (const [name, bytes] of backgrounds) assert.deepEqual(stored.get(name), bytes, name);
        const tags = JSON.parse(new TextDecoder().decode(stored.get("meta.json")));
        for (const name of ["Black.jpg", ...backgrounds.keys()])
          assert.ok(tags[name]?.tags?.length, `${name} is tagged`);
        const library = await ask(core, "GET", "/api/backgrounds/");
        assert.equal(library.status, 200, library.text);
        assert.equal((library.json as Any[]).length, backgrounds.size + 1, library.text.slice(0, 300));
        // The game assets: every shipped one at its path, byte for byte, a .native marker in every folder of the
        // bundle, and the bundle's hash, which tells the next start there is nothing to copy.
        const gameAssets = shippedBytesOf("packages/server/src/assets/default-game-assets/");
        const assets = backend.filesUnder("game-assets");
        for (const [path, bytes] of gameAssets) assert.deepEqual(assets.get(path), bytes, path);
        const folders = new Set(["", ...[...gameAssets.keys()].map((path) => path.split("/").slice(0, -1).join("/"))]);
        for (const path of gameAssets.keys()) {
          const parts = path.split("/");
          for (let at = 1; at < parts.length; at += 1) folders.add(parts.slice(0, at).join("/"));
        }
        for (const folder of folders)
          assert.ok(assets.has(folder ? `${folder}/.native` : ".native"), `${folder}/.native`);
        assert.equal(
          new TextDecoder().decode(assets.get(".default-assets-seeded.sha256")),
          `${manifest.folderHashes[GAME_ASSETS_BUNDLE]}\n`,
        );
        // The game assets' list names them: what the game assets route and the music agent read.
        const list = await ask(core, "GET", "/api/game-assets/manifest");
        assert.equal(list.status, 200, list.text.slice(0, 300));
        const listed = new Set(Object.values(list.json.assets as Record<string, { path: string }>).map((a) => a.path));
        for (const path of gameAssets.keys()) {
          if (/^(?:music|sfx|ambient)\/.+\.(?:mp3|ogg|wav)$/u.test(path))
            assert.ok(listed.has(path), `${path} is listed`);
        }
        assert.ok(listed.size > 0, list.text.slice(0, 300));
      },
    },
    {
      name: "the built-in tile packs, Professor Mari's skills and the guides answer with the shipped content",
      run: async () => {
        const { core } = first!;
        const tilePacks = await ask(core, "GET", "/api/game-tile-packs/");
        assert.equal(tilePacks.status, 200, tilePacks.text);
        for (const family of tilePacks.json.builtIn as string[]) {
          const pack = await ask(core, "GET", `/api/game-tile-packs/builtin/${family}`);
          assert.equal(pack.status, 200, `${family}: ${pack.text.slice(0, 300)}`);
          assert.equal(pack.json.pack.family, family);
        }
        assert.ok((tilePacks.json.builtIn as string[]).length >= 6, tilePacks.text.slice(0, 300));
        // No built-in board pack ships yet, so a board finds none, as on a computer.
        const boards = await ask(core, "GET", "/api/game-tile-packs/boards/for?environment=forest");
        assert.equal(boards.status, 200, boards.text);
        assert.deepEqual(boards.json, { board: null, props: null });
        const skills = await ask(core, "GET", "/api/professor-mari/workspace/skills");
        assert.equal(skills.status, 200, skills.text);
        const shippedSkills = manifest.files.filter(({ path }) =>
          path.startsWith("packages/server/src/assets/mari-skills/"),
        );
        const builtIn = (skills.json.skills as Any[]).filter((skill) => skill.origin === "builtin");
        assert.equal(builtIn.length, shippedSkills.length, skills.text.slice(0, 400));
        assert.deepEqual(skills.json.diagnostics, []);
        const guides = await ask(core, "GET", "/api/docs/");
        assert.equal(guides.status, 200, guides.text.slice(0, 300));
        assert.ok(
          guides.json.docs.some((doc: Any) => doc.path === "FAQ.md"),
          guides.text.slice(0, 300),
        );
        const guide = await ask(core, "GET", "/api/docs/content?path=FAQ.md");
        assert.equal(guide.status, 200, guide.text.slice(0, 300));
        assert.equal(guide.json.content, readFileSync(join(root, "docs/FAQ.md"), "utf8"));
        const mariDocs = await ask(core, "GET", "/api/professor-mari/workspace/docs");
        assert.equal(mariDocs.status, 200, mariDocs.text.slice(0, 300));
        assert.ok(JSON.stringify(mariDocs.json).includes("README.md"), mariDocs.text.slice(0, 300));
        const schema = await ask(core, "GET", "/api/game-rulesets/schema");
        assert.equal(schema.status, 200, schema.text.slice(0, 300));
        assert.equal(schema.text, readFileSync(join(root, "docs/extending/ruleset.schema.json"), "utf8"));
      },
    },
    {
      name: "a default music file answers whole and by range, byte for byte, read from storage in parts",
      run: async () => {
        const track = "music/travel_rest/fantasy/calm/old-tower-inn.mp3";
        const bytes = shippedBytesOf(`${GAME_ASSETS_BUNDLE}/`).get(track)!;
        const stored = `game-assets/${track}`;
        // What storage hands over for the file, part by part.
        const parts: number[] = [];
        const readPart = backend.readPart.bind(backend);
        backend.readPart = async (path, position, length) => {
          const part = await readPart(path, position, length);
          if (path === stored) parts.push(part.byteLength);
          return part;
        };
        backend.calls.length = 0;
        const fetched = async (headers: Record<string, string> = {}, method = "GET") => {
          const response = await first!.core.handle(
            new Request(`http://localhost/api/game-assets/file/${track}`, { method, headers }),
          );
          return {
            status: response.status,
            headers: response.headers,
            bytes: new Uint8Array(await response.arrayBuffer()),
          };
        };
        try {
          const whole = await fetched();
          assert.equal(whole.status, 200, new TextDecoder().decode(whole.bytes.subarray(0, 300)));
          assert.equal(whole.headers.get("content-type"), "audio/mpeg");
          assert.equal(whole.headers.get("accept-ranges"), "bytes");
          assert.equal(whole.headers.get("content-length"), String(bytes.byteLength));
          assert.deepEqual(whole.bytes, bytes);
          // Across two of storage's 1 MiB parts, and the last bytes, as an audio element asks when it seeks.
          for (const [range, start, end] of [
            ["bytes=1000000-2100000", 1_000_000, 2_100_000],
            ["bytes=-1000", bytes.byteLength - 1000, bytes.byteLength - 1],
          ] as const) {
            const part = await fetched({ range });
            assert.equal(part.status, 206, range);
            assert.equal(part.headers.get("content-range"), `bytes ${start}-${end}/${bytes.byteLength}`, range);
            assert.equal(part.headers.get("content-length"), String(end - start + 1), range);
            assert.deepEqual(part.bytes, bytes.subarray(start, end + 1), range);
          }
          const past = await fetched({ range: `bytes=${bytes.byteLength}-` });
          assert.equal(past.status, 416);
          assert.equal(past.headers.get("content-range"), `bytes */${bytes.byteLength}`);
          const cached = await fetched({ "if-none-match": whole.headers.get("etag")! });
          assert.equal(cached.status, 304);
          // HEAD: the GET answer's length, no body, and no part of the file read (a HEAD route drains a body it gets).
          const partsBeforeHead = parts.length;
          for (const [headers, length] of [
            [{}, bytes.byteLength],
            [{ range: "bytes=0-99" }, 100],
          ] as const) {
            const head = await fetched(headers, "HEAD");
            assert.equal(head.status, "range" in headers ? 206 : 200);
            assert.equal(head.headers.get("content-length"), String(length));
            assert.equal(head.bytes.byteLength, 0);
          }
          await new Promise((resolve) => setTimeout(resolve, 200));
          assert.equal(parts.length, partsBeforeHead, "HEAD reads none of the file");
          // Never the whole file at once: storage hands it over a part of 1 MiB at most at a time.
          assert.ok(!backend.calls.includes(`read ${stored}`), "the file is never read whole");
          assert.ok(parts.length >= 5, `${parts.length} parts`);
          assert.ok(Math.max(...parts) <= 1024 * 1024, `the largest part was ${Math.max(...parts)} bytes`);
        } finally {
          backend.readPart = readPart;
        }
      },
    },
    {
      name: "the health route answers, with the build's commit",
      run: async () => {
        const health = await ask(first!.core, "GET", "/api/health");
        assert.equal(health.status, 200, health.text);
        assert.equal(health.json.status, "ok");
        const meta = JSON.parse(readFileSync(shippedAt(BUILD_META), "utf8"));
        assert.ok(meta.commit, "the build recorded a commit");
        assert.equal(health.json.commit, meta.commit);
        // A path that begins with "//" stays a path at this device's address, and names no route.
        assert.equal((await ask(first!.core, "GET", "//example.invalid/api/health")).status, 404);
      },
    },
    {
      name: "a character, a chat and a message are made and read back",
      run: async () => {
        const { core } = first!;
        const character = await ask(core, "POST", "/api/characters/", { data: { name: "Ada" } });
        assert.equal(character.status, 200, character.text);
        made.characterId = character.json.id;
        assert.equal(nameOf(await ask(core, "GET", `/api/characters/${made.characterId}`)), "Ada");
        const connection = await ask(core, "POST", "/api/connections/", {
          name: "Fake provider",
          provider: "custom",
          baseUrl: `${provider.origin}/v1`,
          model: "fixture",
          apiKey: "fixture-key",
        });
        assert.equal(connection.status, 200, connection.text);
        const chat = await ask(core, "POST", "/api/chats/", {
          name: "First chat",
          mode: "conversation",
          characterIds: [made.characterId],
          connectionId: connection.json.id,
        });
        assert.equal(chat.status, 200, chat.text);
        made.chatId = chat.json.id;
        const message = await ask(core, "POST", `/api/chats/${made.chatId}/messages`, {
          role: "user",
          content: "Hi Ada",
        });
        assert.equal(message.status, 200, message.text);
        const messages = await ask(core, "GET", `/api/chats/${made.chatId}/messages`);
        assert.equal(messages.status, 200, messages.text);
        assert.deepEqual(
          (messages.json as Any[]).map((row) => [row.role, row.content]),
          [["user", "Hi Ada"]],
        );
      },
    },
    {
      name: "a reply streams piece by piece as the provider sends it, and is saved",
      run: async () => {
        made.reply = await streamReply(first!.core);
      },
    },
    {
      name: "a chat export streams a ZIP that Node opens, from platform/zip-stream.ts on the stand-ins",
      run: async () => {
        const response = await first!.core.handle(
          new Request("http://localhost/api/chats/export/bulk", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ chatIds: [made.chatId], format: "jsonl" }),
          }),
        );
        const archive = Buffer.from(await response.arrayBuffer());
        assert.equal(response.status, 200, archive.toString("utf8", 0, 600));
        assert.equal(response.headers.get("content-type"), "application/zip");
        const entries = openZipArchive(archive).getEntries();
        const text = (name: string) =>
          entries
            .find((entry) => entry.entryName === name)!
            .read(1024 * 1024)
            .toString();
        const manifest = JSON.parse(text("manifest.json"));
        assert.deepEqual(
          manifest.chats.map((chat: Any) => [chat.id, chat.file, chat.messageCount]),
          [[made.chatId, entries[0]!.entryName, 2]],
        );
        const transcript = text(entries[0]!.entryName);
        for (const content of ["Hi Ada", made.reply!])
          assert.ok(transcript.includes(JSON.stringify(content)), transcript);
      },
    },
    {
      name: "every request is this device's own: a privileged route answers as for a local request, whatever it carries",
      run: async () => {
        const { core } = first!;
        // The refused-devices list is for this computer only (requirePrivilegedAccess with loopbackOnly): a forwarded or
        // relayed caller gets 403 on a computer. The runtime diagnostics need this computer or the admin secret. On a
        // computer, a local request without forwarding headers gets these answers.
        const local = {
          "/api/access/refusals": (json: Any) => assert.deepEqual(json, { refusals: [] }),
          "/api/admin/runtime-diagnostics": (json: Any) => assert.ok(json && typeof json === "object" && !json.error),
        };
        for (const [path, expect] of Object.entries(local)) {
          const plain = await ask(core, "GET", path);
          assert.equal(plain.status, 200, `${path}: ${plain.text.slice(0, 300)}`);
          expect(plain.json);
          const disguised = await core.handle(
            new Request(`http://marinara.example.com:7860${path}`, {
              headers: {
                "x-forwarded-for": "203.0.113.9",
                forwarded: "for=203.0.113.9",
                "x-real-ip": "203.0.113.9",
                "cf-connecting-ip": "203.0.113.9",
                via: "1.1 proxy",
                host: "evil.example",
                origin: "https://evil.example",
                "sec-fetch-site": "cross-site",
              },
            }),
          );
          const text = await disguised.text();
          assert.equal(disguised.status, 200, `${path} with forwarding headers: ${text.slice(0, 300)}`);
          expect(JSON.parse(text));
        }
      },
    },
    {
      name: "a relayed request is judged by the headers the app's server received, as on a computer's port",
      run: async () => {
        const { core } = first!;
        const own = "http://127.0.0.1:27860";
        const relayed = async (method: string, path: string, headers: Record<string, string>, body?: unknown) => {
          const bytes = body === undefined ? null : new TextEncoder().encode(JSON.stringify(body));
          const answer = await core.handleRelayed({
            method,
            path,
            headers: [
              ...(bytes
                ? [["Content-Type", "application/json"] as const, ["Content-Length", String(bytes.byteLength)] as const]
                : []),
              ...Object.entries(headers),
            ],
            body: bytes && new Response(bytes).body,
            signal: new AbortController().signal,
          });
          const text = await new Response(answer.body).text();
          return { ...answer, json: JSON.parse(text), header: (name: string) => new Headers(answer.headers).get(name) };
        };
        const page = { Host: "127.0.0.1:27860", Referer: `${own}/`, "Sec-Fetch-Site": "same-origin" };
        const change = { ...page, Origin: own, "X-Marinara-CSRF": "1" };
        const folder = (headers: Record<string, string>) =>
          relayed("POST", "/api/backgrounds/folders", headers, { name: "Relayed" });

        // The interface's own requests, and one with no caller's header at all, as the app's own checks make.
        const refusals = "/api/access/refusals";
        for (const headers of [page, {}]) {
          const read = await relayed("GET", refusals, headers);
          assert.equal(read.status, 200, JSON.stringify(read.json));
          assert.equal(read.header("x-frame-options"), "DENY");
          // A page or worker under /api/ may open no plain connection to another port of the phone either.
          assert.match(read.header("content-security-policy") ?? "", /; connect-src 'self' https: wss:; /u);
        }
        assert.equal((await folder(change)).status, 200);

        // Another origin's page, by each header that names it. A computer's login gate refuses a same-origin request
        // whose Origin or Referer names a host elsewhere (some proxy forwarded it); the cross-site check the rest.
        const evil = "https://evil.example";
        const { Referer: _referer, ...noReferer } = change;
        const { Origin: _origin, ...noOrigin } = change;
        for (const [headers, reason] of [
          [{ ...noReferer, Origin: evil }, /BASIC_AUTH_USER/u],
          [{ ...noOrigin, Referer: `${evil}/page` }, /BASIC_AUTH_USER/u],
          [{ ...noReferer, Origin: evil, "Sec-Fetch-Site": "cross-site" }, /"CSRF_CROSS_SITE"/u],
          [{ ...noReferer, "Sec-Fetch-Site": "same-site", "X-Marinara-CSRF": "" }, /"CSRF_MISSING_HEADER"/u],
        ] as const) {
          const refused = await folder(headers);
          assert.equal(refused.status, 403);
          assert.match(JSON.stringify(refused.json), reason);
        }
        // A name a page could point at this device.
        const rebound = await relayed("GET", "/api/health", { ...page, Host: "evil.example:27860" });
        assert.equal(rebound.status, 421, JSON.stringify(rebound.json));
        assert.equal(rebound.header("x-frame-options"), "DENY");
        // A caller some proxy forwarded is not this device: the list only this computer may read is refused.
        const forwarded = await relayed("GET", refusals, { ...page, "X-Forwarded-For": "203.0.113.9" });
        assert.equal(forwarded.status, 403, JSON.stringify(forwarded.json));
      },
    },
    {
      name: "a feature that is off on a phone answers as its off switch says",
      run: async () => {
        const refused = await ask(first!.core, "POST", "/api/fonts/open-folder");
        assert.equal(refused.status, 501, refused.text);
        assert.equal(refused.json.code, "ERR_NOT_AVAILABLE_ON_DEVICE");
        assert.match(refused.json.error, /is not available on this device\.$/u);
      },
    },
    {
      name: "flush() and close() save everything, and a second start in a fresh bundle finds it and seeds nothing",
      run: async () => {
        const { core } = first!;
        await core.flush();
        assert.deepEqual(first!.entry.deviceFileStats().notReadyReads, []);
        // The app ends the core while a reply still streams: close() waits for it, so the reply is saved.
        const streaming = streamPieces(core);
        while (sentAt.length === 0) await sleep(10);
        const closed = core.close();
        await streaming;
        await closed;
        const filesAfterFirst = new Map(backend.files);
        backend.calls.length = 0;
        Object.assign(shippedReads, { files: 0, bytes: 0, mostInFlight: 0, largest: 0, paths: [] });
        second = await startPhone();
        const again = second.core;
        const stored = performance.now();
        await again.flush();
        assert.deepEqual(fileReport("Second start", second, Math.round(performance.now() - stored)).notReadyReads, []);
        assert.deepEqual(gameAssetReads(), [], "the second start reads no default game asset, not even to hash them");
        shippedReport("Second start");
        const seeded = logged.filter(({ text }) => /\[seed\] (Created|Installed|Seeded)/u.test(text));
        assert.deepEqual(
          seeded.map(({ text }) => text.slice(0, 200)),
          [],
        );
        // Nothing shipped is copied again. What a computer's start writes there each time is written again: the
        // backgrounds' tags (seed-backgrounds.ts) and the game assets' list, built at start-up and after the packages
        // start (core-startup.ts).
        assert.deepEqual(
          backend.calls
            .filter((call) => /^write (?:backgrounds|game-assets)\//u.test(call))
            .map((call) => call.replace(/\.[0-9a-f]+\.tmp$/u, ".tmp")),
          [
            "write backgrounds/.meta.json.tmp",
            "write game-assets/.manifest.json.tmp",
            "write game-assets/.manifest.json.tmp",
          ],
        );
        const changed = [...backend.files.keys()].filter(
          (path) =>
            !filesAfterFirst.has(path) || filesAfterFirst.get(path)!.byteLength !== backend.files.get(path)!.byteLength,
        );
        report.push(`Files the second start wrote or changed: ${changed.length ? changed.join(", ") : "none"}`);
        assert.equal(nameOf(await ask(again, "GET", `/api/characters/${made.characterId}`)), "Ada");
        const messages = await ask(again, "GET", `/api/chats/${made.chatId}/messages`);
        assert.deepEqual(
          (messages.json as Any[]).map((row) => [row.role, row.content]),
          [
            ["user", "Hi Ada"],
            ["assistant", made.reply],
            ["assistant", made.reply],
          ],
        );
        // The connection's saved API key opens again: the second start reads the saved encryption key.
        await streamReply(again);
        await again.flush();
        assert.deepEqual(unexpectedLines(), []);
        assert.deepEqual(second.entry.deviceFileStats().notReadyReads, []);
      },
    },
    {
      name: "flush() still drains the file queue when the storage refuses a save, and reports both refusals",
      run: async () => {
        const again = second!.core;
        const message = await ask(again, "POST", `/api/chats/${made.chatId}/messages`, {
          role: "user",
          content: "Saved after a refused pause",
        });
        assert.equal(message.status, 200, message.text);
        backend.refuseWrite = () => true;
        try {
          // Saved synchronously (routes/backgrounds.routes.ts): what the storage refuses reaches flushDeviceFiles().
          const folder = await ask(again, "POST", "/api/backgrounds/folders", { name: "Refused on pause" });
          assert.equal(folder.status, 200, folder.text);
          const failed = await again.flush().then(
            () => null,
            (error: unknown) => error,
          );
          assert.ok(failed instanceof AggregateError, `flush() rejects with both refusals: ${String(failed)}`);
          assert.equal(failed.errors.length, 2);
          assert.match(String((failed.errors[1] as Error | undefined)?.message), /refused some file changes|ENOSPC/u);
        } finally {
          backend.refuseWrite = null;
        }
        // Both were reported once: the store saves at the next flush(), which has nothing left to report.
        await again.flush();
      },
    },
    {
      name: "a save the storage refuses at close() rejects it with the core still open, and it takes no request meanwhile",
      run: async () => {
        const again = second!.core;
        made.note = "Saved on the second try";
        const message = await ask(again, "POST", `/api/chats/${made.chatId}/messages`, {
          role: "user",
          content: made.note,
        });
        assert.equal(message.status, 200, message.text);
        const intervals = coreIntervals.size;
        backend.refuseWrite = () => true;
        try {
          const outcome = (answer: Promise<Response>) =>
            answer.then(
              (response) => `answered ${response.status}`,
              (error: Error) => error.message,
            );
          // A request whose body never begins, and what it got within half a second.
          const page = new AbortController();
          const unsent = () =>
            outcome(
              again.handle(
                new Request("http://localhost/api/characters/", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: new ReadableStream({ pull: () => new Promise(() => undefined) }),
                  signal: page.signal,
                  duplex: "half",
                } as RequestInit),
              ),
            );
          const soon = (answer: Promise<string>) =>
            Promise.race([
              answer,
              new Promise<string>((resolve) => setTimeout(() => resolve("still waiting on its body"), 500)),
            ]);
          // Made before close() begins, it waits on its body: close() ends the wait, as it would refuse it after.
          const before = unsent();
          const closing = again.close();
          const meanwhile = outcome(again.handle(new Request("http://localhost/api/health")));
          // Made after, it is refused at once, not left waiting on its body.
          const after = unsent();
          await assert.rejects(closing);
          assert.match(await meanwhile, /The core is closing or has closed/u);
          const answers = await Promise.all([soon(before), soon(after)]);
          page.abort();
          for (const answer of answers) assert.match(answer, /The core is closing or has closed/u);
        } finally {
          backend.refuseWrite = null;
        }
        assert.equal((await ask(again, "GET", "/api/health")).status, 200);
        // The core stayed open, and its background work runs again.
        assert.equal(coreIntervals.size, intervals);
      },
    },
    {
      name: "an answer a failed close() ended at its deadline is not waited for again by the next close()",
      run: async () => {
        const again = second!.core;
        const message = await ask(again, "POST", `/api/chats/${made.chatId}/messages`, {
          role: "user",
          content: "Saved after two refused closes",
        });
        assert.equal(message.status, 200, message.text);
        const repliesBefore = await assistantReplies(again);
        const stillOpen = () =>
          logged.filter(({ level, text }) => level === "warn" && /answer\(s\) still open after/u.test(text)).length;
        const warned = stillOpen();
        let release!: () => void;
        holdLast = new Promise<void>((resolve) => (release = resolve));
        backend.refuseWrite = () => true;
        try {
          // The page stops reading after the reply's first piece, so nothing waits on the answer's next one.
          const response = await askForReply(again);
          while (sentAt.length === 0) await sleep(10);
          await sleep(PAUSE_MS / 2);
          await assert.rejects(again.close());
          assert.equal(stillOpen(), warned + 1);
          const asked = Date.now();
          await assert.rejects(again.close());
          const waited = Date.now() - asked;
          report.push(`A close() after one that ended an open answer settled after ${waited} ms`);
          assert.ok(waited < 2_000, `the second close() waited ${waited} ms on the answer the first one ended`);
          assert.equal(stillOpen(), warned + 1);
          await response.body?.cancel().catch(() => undefined);
        } finally {
          backend.refuseWrite = null;
          holdLast = null;
          release();
        }
        // The reply goes on after the page left, as on a computer, and is saved before the next case asks for one.
        const until = Date.now() + 10_000;
        while ((await assistantReplies(again)) === repliesBefore && Date.now() < until) await sleep(50);
        assert.equal(await assistantReplies(again), repliesBefore + 1);
        await again.flush();
      },
    },
    {
      name: "close() ends a reply still open at its deadline, and a refused file change rejects it and every later close()",
      run: async () => {
        const again = second!.core;
        let release!: () => void;
        holdLast = new Promise<void>((resolve) => (release = resolve));
        try {
          const response = await askForReply(again);
          const reading = response.text().then(
            () => "ended",
            () => "failed",
          );
          while (sentAt.length === 0) await sleep(10);
          // The background folders are saved synchronously (routes/backgrounds.routes.ts): the storage refuses it later.
          backend.refuseWrite = (path) => /organization\.json/u.test(path);
          const folder = await ask(again, "POST", "/api/backgrounds/folders", { name: "Refused" });
          assert.equal(folder.status, 200, folder.text);
          const asked = Date.now();
          const refused = await again.close().then(
            () => null,
            (error: unknown) => error,
          );
          const settled = Date.now() - asked;
          report.push(`close() with a reply still open settled after ${settled} ms`);
          // SHUTDOWN_FORCE_EXIT_DEADLINE_MS, which the iPhone app gives a closing core too (closingSteps, LocalEngine.swift).
          assert.ok(settled < 8_000, `close() ends within the time a computer gives it: ${settled} ms`);
          assert.ok(refused, "close() rejects with the file change the storage refused");
          // The page's read failed at the deadline, while the provider still held the last piece.
          const read = await Promise.race([
            reading,
            new Promise((resolve) => setTimeout(() => resolve("still open"), 1_000)),
          ]);
          assert.equal(read, "failed");
          assert.equal(sentAt.length, PIECES.length - 1);
          assert.ok(logged.some(({ level, text }) => level === "warn" && /answer\(s\) still open after/u.test(text)));
          // The store was saved before it closed. The refused change is lost, so close() goes on rejecting.
          const decoder = new TextDecoder();
          assert.ok([...backend.files.values()].some((bytes) => decoder.decode(bytes).includes(made.note!)));
          await assert.rejects(again.close(), (error) => error === refused);
          await assert.rejects(ask(again, "GET", "/api/health"), /The core is closing or has closed/u);
          second = undefined;
        } finally {
          backend.refuseWrite = null;
          holdLast = null;
          release();
        }
      },
    },
    {
      name: "a stop step that fails at close() still lets it report the file change the storage refused",
      run: async () => {
        third = await startPhone();
        const { core } = third;
        const stopStepFailure = new Error("A stop step failed");
        backend.refuseWrite = (path) => /organization\.json/u.test(path);
        try {
          const folder = await ask(core, "POST", "/api/backgrounds/folders", { name: "Refused again" });
          assert.equal(folder.status, 200, folder.text);
          const closing = core.close();
          // No stop step fails on a phone today, so the page's timers make one fail. close() has cleared its background
          // work's interval before it returns, so the next interval the core clears is in an onClose hook.
          failNextClear = stopStepFailure;
          const failed = await closing.then(
            () => null,
            (error: unknown) => error,
          );
          assert.equal(failNextClear, null, "a stop step cleared an interval");
          assert.ok(failed instanceof AggregateError, `close() rejects with both failures: ${String(failed)}`);
          assert.equal(failed.errors[0], stopStepFailure);
          assert.match(String((failed.errors[1] as Error | undefined)?.message), /refused some file changes|ENOSPC/u);
          third = undefined;
        } finally {
          failNextClear = null;
          backend.refuseWrite = null;
        }
      },
    },
    {
      name: "a save a stop step makes, refused as the store closes, rejects close()",
      run: async () => {
        fourth = await startPhone();
        const { core } = fourth;
        // Lorebook activation counts wait in memory, and a stop step saves them (core-startup.ts), after close()'s
        // own save; the store's last save then holds them.
        const features = await ask(core, "PUT", "/api/app-settings/features", { usageAndActivationStats: true });
        assert.equal(features.status, 200, features.text);
        const lorebook = await ask(core, "POST", "/api/lorebooks/", { name: "Weather", isGlobal: true });
        assert.equal(lorebook.status, 200, lorebook.text);
        const entry = await ask(core, "POST", `/api/lorebooks/${lorebook.json.id}/entries`, {
          name: "Rain",
          content: "It always rains.",
          constant: true,
        });
        assert.equal(entry.status, 200, entry.text);
        // The counts are saved 2 s after the reply, unless a stop step saves them first.
        await streamPieces(core);
        const counts = /lorebook_entry_activation_stats/u;
        assert.ok(![...backend.files.keys()].some((path) => counts.test(path)), "the counts still wait in memory");
        backend.refuseWrite = (path) => counts.test(path);
        try {
          await assert.rejects(core.close(), /last save/u);
          assert.ok(![...backend.files.keys()].some((path) => counts.test(path)));
          await assert.rejects(ask(core, "GET", "/api/health"), /The core is closing or has closed/u);
          fourth = undefined;
        } finally {
          backend.refuseWrite = null;
        }
      },
    },
    {
      name: "a package's fetch is answered by the Engine while its core is open, and refused as by no port once it closed",
      run: async () => {
        const phoneServer = "exports.activate = () => { globalThis.__packageFetch = fetch; };";
        for (const [path, bytes] of installedPackageFiles([{ phoneServer }])) {
          const folders = path.split("/").slice(0, -1);
          folders.forEach((_, index) => backend.folders.add(folders.slice(0, index + 1).join("/")));
          backend.files.set(path, new Uint8Array(bytes));
        }
        const { core } = await startPhone();
        const { __packageFetch: packageFetch } = globalThis as unknown as { __packageFetch: typeof fetch };
        const health = async () => {
          const answer = await packageFetch("http://127.0.0.1:7860/api/health");
          return [answer.status, ((await answer.json()) as Any).status];
        };
        assert.deepEqual(await health(), [200, "ok"]);
        const character = await ask(core, "POST", "/api/characters/", { data: { name: "Kept in memory" } });
        assert.equal(character.status, 200, character.text);
        backend.refuseWrite = () => true;
        await assert.rejects(core.close());
        backend.refuseWrite = null;
        assert.deepEqual(await health(), [200, "ok"], "the core is still open");
        await core.close();
        await assert.rejects(health(), (error: Error & { cause: { code: string } }) => {
          assert.deepEqual([error.message, error.cause.code], ["fetch failed", "ECONNREFUSED"]);
          return true;
        });
      },
    },
    {
      name: "a package version without a phone file is refused before its download, as an install and as an update",
      run: async () => {
        // phone-package 1.0.0 is installed, with a phone file, from the case before.
        const hashes = new Map<string, string>();
        const entries = [
          { id: PHONE_PACKAGE_ID, version: "1.1.0", phoneServer: null },
          { id: "desk-package", version: "1.0.0", phoneServer: null },
          { id: "pocket-package", version: "1.0.0", phoneServer: "exports.activate = () => {};" },
        ].map(({ id, version, phoneServer }) => {
          const zip = new AdmZip();
          let listed: Any;
          for (const [path, bytes] of installedPackageFiles([{ id, phoneServer }])) {
            const name = path.split(`/${id}/1.0.0/`)[1];
            if (name === "manifest.json") {
              listed = { ...JSON.parse(Buffer.from(bytes).toString()), version, restartRequired: true };
            } else if (name) zip.addFile(name, Buffer.from(bytes));
          }
          zip.addFile("manifest.json", Buffer.from(JSON.stringify(listed)));
          const bytes = zip.toBuffer();
          const file = `artifacts/${id}-${version}.zip`;
          const sha256 = createHash("sha256").update(bytes).digest("hex");
          published.set(file, bytes);
          hashes.set(id, sha256);
          const url = `https://${CATALOG_HOST}/Pasta-Devs/Marinara-Agents/main/${file}`;
          return { manifest: listed, artifact: { url, sha256, bytes: bytes.byteLength } };
        });
        const { core } = await startPhone();
        try {
          const catalog = { schemaVersion: 1, generatedAt: "2026-12-23T00:00:00.000Z", packages: entries };
          published.set(`catalog/v${APP_VERSION.split(".")[0]}/catalog.json`, Buffer.from(JSON.stringify(catalog)));
          const install = (id: string, version: string) =>
            ask(core, "POST", `/api/capability-packages/${id}/install`, {
              expectedVersion: version,
              expectedArtifactSha256: hashes.get(id),
            });
          const installed = async () =>
            ((await ask(core, "GET", "/api/capability-packages/installed")).json as Any[])
              .map(({ id, version, status }) => `${id} ${version} ${status}`)
              .sort();
          outbound.length = 0;
          for (const [id, version] of [
            [PHONE_PACKAGE_ID, "1.1.0"],
            ["desk-package", "1.0.0"],
          ] as const) {
            const refused = await install(id, version);
            assert.equal(refused.status, 409, refused.text);
            assert.deepEqual(refused.json, {
              error: `Test package ${id} ${version} has no phone version yet, so it can't be installed on this device.`,
            });
          }
          assert.deepEqual(await installed(), [`${PHONE_PACKAGE_ID} 1.0.0 active`], "the installed version stays");
          const offered = await ask(core, "GET", "/api/capability-packages/updates/pending");
          assert.deepEqual([offered.status, offered.json], [200, []], "it is not offered as an update either");
          assert.deepEqual(
            outbound.filter((request) => request.endsWith(".zip")),
            [],
            "nothing is downloaded for a refused version",
          );
          const taken = await install("pocket-package", "1.0.0");
          assert.equal(taken.status, 200, taken.text);
          assert.deepEqual(await installed(), [
            `${PHONE_PACKAGE_ID} 1.0.0 active`,
            "pocket-package 1.0.0 restart-required",
          ]);
        } finally {
          published.clear();
          await core.close();
        }
      },
    },
    {
      name: "once a package's phone file has run, the core holds none of the bytes it read to check the package's files",
      run: async () => {
        const files = new MemoryBackend();
        const SIZE = 16 * 1024 * 1024;
        // A phone checks a computer's server file as well, and never runs it.
        const server = "//".padEnd(SIZE, " ");
        const phoneServer = "exports.activate = () => { globalThis.__startedPackage = true; };";
        for (const [path, bytes] of installedPackageFiles([{ server, phoneServer }])) {
          const folders = path.split("/").slice(0, -1);
          folders.forEach((_, index) => files.folders.add(folders.slice(0, index + 1).join("/")));
          files.files.set(path, new Uint8Array(bytes));
        }
        setFlagsFromString("--expose_gc");
        const gc = runInNewContext("gc") as () => void;
        // V8 gives back the memory of the buffers a collection found dead on a background thread, which a busy machine
        // delays, so they can still count when gc() returns. The next collection finishes that work before it starts.
        const bytesHeld = () => {
          gc();
          gc();
          return process.memoryUsage().arrayBuffers;
        };
        let before: number | undefined;
        const checked = new Set<string>();
        const read = files.read.bind(files);
        files.read = (path) => {
          if (path.startsWith("capability-packages/versions/")) {
            before ??= bytesHeld();
            checked.add(path.split("/").at(-1)!);
          }
          return read(path);
        };
        const { core } = await startPhone(files);
        try {
          assert.equal((globalThis as Any).__startedPackage, true);
          assert.deepEqual([...checked].sort(), ["note.txt", "phone-server.js", "server.mjs"]);
          await sleep(0);
          const kept = bytesHeld() - before!;
          assert.ok(kept < SIZE / 4, `${kept} bytes more than before the package's files were read`);
          report.push(`A package with a ${SIZE}-byte file left ${kept} bytes in memory after its start`);
        } finally {
          await core.close();
        }
      },
    },
    {
      name: "a game asset copy the storage refuses records no hash, fails no start, and the next start copies it first",
      run: async () => {
        const files = new MemoryBackend();
        const refused = "sfx/ui/page-turn.wav";
        const marker = "game-assets/.default-assets-seeded.sha256";
        const gameAssets = shippedBytesOf(`${GAME_ASSETS_BUNDLE}/`);
        files.refuseWrite = (path) => path === `game-assets/${refused}`;
        const full = await startPhone(files);
        // The refused copy stops the seed, as a failed copy does on a computer: it and the files after it are missing.
        let missing: string[];
        try {
          await full.core.flush();
          assert.equal((await ask(full.core, "GET", "/api/health")).status, 200);
          missing = [...gameAssets.keys()].filter((path) => !files.files.has(`game-assets/${path}`));
          assert.ok(missing.includes(refused), missing.join(", "));
          report.push(`A refused copy of ${refused} left ${missing.length} default game assets for the next start`);
          assert.ok(!files.files.has(marker), "no hash is recorded while a default asset is missing");
          assert.deepEqual(
            unexpectedLines().map((line) => line.match(/Default game assets were not fully installed/u)?.[0] ?? line),
            ["Default game assets were not fully installed"],
          );
        } finally {
          await full.core.close();
        }
        files.refuseWrite = null;
        files.calls.length = 0;
        const next = await startPhone(files);
        try {
          await next.core.flush();
          // Only the missing files are copied, and the hash is written after the last of them.
          const copies = files.calls.filter((call) => call.startsWith("write game-assets/") && !/\.tmp$/u.test(call));
          assert.deepEqual(copies.sort(), missing.map((path) => `write game-assets/${path}`).sort());
          const markerAt = files.calls.findIndex((call) => call.startsWith("rename ") && call.endsWith(` ${marker}`));
          assert.ok(markerAt > Math.max(...copies.map((call) => files.calls.indexOf(call))), files.calls.join("\n"));
          for (const [path, bytes] of gameAssets) assert.deepEqual(files.files.get(`game-assets/${path}`), bytes, path);
          assert.equal(
            new TextDecoder().decode(files.files.get(marker)),
            `${manifest.folderHashes[GAME_ASSETS_BUNDLE]}\n`,
          );
          assert.deepEqual(unexpectedLines(), []);
        } finally {
          await next.core.close();
        }
      },
    },
    {
      name: "nothing the core did on its starts changed a shipped file",
      run: () => assert.equal(shippedHash(), shippedBefore),
    },
  ]);
} finally {
  if (outbound.length) report.push(`Outbound requests: ${[...new Set(outbound)].join(", ")}`);
  for (const line of report) console.info(line);
  await second?.core.close().catch(() => undefined);
  await third?.core.close().catch(() => undefined);
  await fourth?.core.close().catch(() => undefined);
  await provider.close();
}
