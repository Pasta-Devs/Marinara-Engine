// The phone's first boot (#11270): the whole core, built as the phone app gets it (scripts/build-web-core.mjs), starts
// on an empty data folder through its entry (packages/server/src/core-entry.ts). The app's side is played here: its
// settings, an in-memory store for its files (fixtures/device-files-backend.ts) and its HTTP, which reaches a fake
// OpenAI-compatible provider on this computer and nothing else, as a phone with no internet. Everything after the
// hand-over goes through handle(), as the app's page asks:
// - the entry refuses to start, naming what is missing, until all three are handed over, and starts once per page; a
//   saved encryption key the storage cannot read stops the files from opening unless the host hands over a key;
// - start-up runs the computer's steps in its order, seeds Professor Mari and the default preset, and logs no warning
//   or error a phone would log at every start;
// - a character, a chat and a message are made and read back, and a reply streams piece by piece as the provider sends
//   it, and is saved;
// - a chat export streams a ZIP from the ZIP writer (platform/zip-stream.ts) on the phone's stand-ins, and Node opens it;
// - every request is this device's own: a privileged route answers as for a local request on a computer, whatever
//   forwarding headers or host the Request carries;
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
// - a fourth start whose stop step saves lorebook counts that the storage refuses as the store closes rejects close().
// No start may have a read refused because a file was not ready. It prints both starts' times and what the file layer
// held (deviceFileStats).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildWebCore } from "../../build-web-core.mjs";
import { openZipArchive } from "../../../packages/server/src/lib/zip-reader.ts";
import { CORE_STARTUP_PHASES } from "../fixtures/core-startup-phases.ts";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { startFakeProvider } from "../fixtures/fake-provider.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";

type Any = any;
type Entry = typeof import("../../../packages/server/src/core-entry.ts");
type Core = Awaited<ReturnType<Entry["startCore"]>>;

const root = fileURLToPath(new URL("../../../", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "web-core-first-boot-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
// The phone's file layer answers only inside the data folder, and start-up cannot go on without the default preset
// (packages/server/src/db/default-preset.json), which the app does not hand over yet. So the data folder is the whole
// tree here, "/", and the preset is put where the code reads it; every other file the core ships is missing, as on a
// phone today.
const PHONE_DATA = "/";
const SETTINGS = { LOG_LEVEL: "debug", DATA_DIR: PHONE_DATA };
const SHIPPED = ["packages/server/src/db/default-preset.json"];
// What a computer without internet logs too: the Agent store and Marinara's notices cannot be read.
const OFFLINE_WARNINGS = [
  /Could not read Agent store data; continuing without it/u,
  /\[notices\] Could not fetch Marinara notices/u,
];
// The files the core ships that the app does not hand over yet (the next slice's): the start-up looks for them, logs
// that they are missing, and goes on as a computer does without them.
const NOT_HANDED_OVER_YET = [
  /\[seed\] Default backgrounds assets not found — skipping/u,
  /\[seed\] Default game assets bundle not found — skipping/u,
];

const built = Date.now();
const { text } = await buildWebCore({ root, minify: false });
const bundleFile = join(scratch, "core-entry.mjs");
writeFileSync(bundleFile, text, "utf8");
console.info(`Phone bundle built in ${Date.now() - built} ms: ${(text.length / 1024 / 1024).toFixed(2)} MB unminified`);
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
let copies = 0;
/** A fresh copy of the bundle, with module state of its own, as after the app starts again. */
async function loadBundle(): Promise<Entry> {
  Object.assign(globalThis, watchedTimers);
  try {
    return await import(`${pathToFileURL(bundleFile).href}?copy=${++copies}`);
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
const appHttp = {
  async resolve(hostname: string) {
    outbound.push(`resolve ${hostname}`);
    throw Object.assign(new Error(`getaddrinfo EAI_AGAIN ${hostname}`), { code: "EAI_AGAIN" });
  },
  async request(request: Any) {
    const url = new URL(request.url);
    outbound.push(`${request.method} ${url.origin}${url.pathname}`);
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
for (const file of SHIPPED) {
  backend.files.set(file, new Uint8Array(readFileSync(join(root, file))));
  for (let at = file.indexOf("/"); at >= 0; at = file.indexOf("/", at + 1)) backend.folders.add(file.slice(0, at));
}

type Started = { entry: Entry; core: Core; bootMs: number; phases: string[] };
/** The app starting the core: settings, HTTP and files handed over, then startCore(). */
async function startPhone(): Promise<Started> {
  logged.length = 0;
  captureConsole();
  try {
    const started = performance.now();
    const entry = await loadBundle();
    entry.provideHostSettings(SETTINGS);
    entry.provideHostHttp(appHttp);
    await entry.openDeviceFiles(backend, PHONE_DATA);
    const core = await entry.startCore();
    const bootMs = Math.round(performance.now() - started);
    const phases = [
      ...new Set(
        logged.flatMap(({ text }) =>
          [...text.matchAll(/"event":"startup\.phase","stage":"([^"]+)"/gu)].map((m) => m[1]),
        ),
      ),
    ];
    return { entry, core, bootMs, phases };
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

/** The warnings and errors logged since the last start, but those having no internet and the missing files bring. */
const unexpectedLines = () =>
  logged
    .filter(
      ({ level, text }) =>
        (level === "warn" || level === "error") &&
        ![...OFFLINE_WARNINGS, ...NOT_HANDED_OVER_YET].some((warning) => warning.test(text)),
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

/** One line of what the file layer held after a start, and its refused reads, each a finding. */
function fileReport(label: string, started: Started) {
  const stats = started.entry.deviceFileStats();
  report.push(
    `${label}: ${started.bootMs} ms; ${stats.files} files in ${stats.folders} folders, peak readable ` +
      `${stats.peakReadableBytes} bytes, ${stats.notReadyReads.length} reads refused as not ready` +
      (stats.notReadyReads.length ? ` (${stats.notReadyReads.join(", ")})` : ""),
  );
  return stats;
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
      },
    },
    {
      name: "it logs no warning or error at start-up but what having no internet and the missing shipped files bring",
      run: () => assert.deepEqual(unexpectedLines(), []),
    },
    {
      name: "the seeds ran: Professor Mari and the default preset answer through their routes",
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
      },
    },
    {
      name: "the health route answers",
      run: async () => {
        const health = await ask(first!.core, "GET", "/api/health");
        assert.equal(health.status, 200, health.text);
        assert.equal(health.json.status, "ok");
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
        assert.deepEqual(fileReport("First start", first!).notReadyReads, []);
        // The app ends the core while a reply still streams: close() waits for it, so the reply is saved.
        const streaming = streamPieces(core);
        while (sentAt.length === 0) await sleep(10);
        const closed = core.close();
        await streaming;
        await closed;
        const filesAfterFirst = new Map(backend.files);
        second = await startPhone();
        const again = second.core;
        const seeded = logged.filter(({ text }) => /\[seed\] (Created|Installed|Seeded)/u.test(text));
        assert.deepEqual(
          seeded.map(({ text }) => text.slice(0, 200)),
          [],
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
        assert.deepEqual(fileReport("Second start", second).notReadyReads, []);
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
          report.push(`close() with a reply still open settled after ${Date.now() - asked} ms`);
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
  ]);
} finally {
  if (outbound.length) report.push(`Outbound requests: ${[...new Set(outbound)].join(", ")}`);
  for (const line of report) console.info(line);
  await second?.core.close().catch(() => undefined);
  await third?.core.close().catch(() => undefined);
  await fourth?.core.close().catch(() => undefined);
  await provider.close();
}
