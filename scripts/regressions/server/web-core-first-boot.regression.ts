// The phone's first boot (#11270): the whole core, built as the phone app gets it (scripts/build-web-core.mjs), starts
// on an empty data folder through its entry (packages/server/src/core-entry.ts). The app's side is played here: its
// settings, an in-memory store for its files (fixtures/device-files-backend.ts) and its HTTP, which reaches a fake
// OpenAI-compatible provider on this computer and nothing else, as a phone with no internet. Everything after the
// hand-over goes through handle(), as the app's page asks:
// - start-up runs the computer's steps in its order, seeds Professor Mari and the default preset, and logs no warning
//   or error a phone would log at every start;
// - a character, a chat and a message are made and read back, and a reply streams piece by piece as the provider sends
//   it, and is saved;
// - every request is this device's own: a privileged route answers as for a local request on a computer, whatever
//   forwarding headers or host the Request carries;
// - after flush() and close(), a second start on the same files, in a fresh copy of the bundle, finds all of it and
//   seeds nothing again.
// It prints both starts' times and what the file layer held (deviceFileStats).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildWebCore } from "../../build-web-core.mjs";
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
// With no internet, the Agent store cannot be read, which a computer without internet logs too.
const OFFLINE_WARNINGS = [/Could not read Agent store data; continuing without it/u];

const built = Date.now();
const { text } = await buildWebCore({ root, minify: false });
const bundleFile = join(scratch, "core-entry.mjs");
writeFileSync(bundleFile, text, "utf8");
console.info(`Phone bundle built in ${Date.now() - built} ms: ${(text.length / 1024 / 1024).toFixed(2)} MB unminified`);
let copies = 0;
/** A fresh copy of the bundle, with module state of its own, as after the app starts again. */
const loadBundle = (): Promise<Entry> => import(`${pathToFileURL(bundleFile).href}?copy=${++copies}`);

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
// are sent from pieces that arrive together at the end.
const PIECES = ["Hello", " from", " the phone"];
const PAUSE_MS = 300;
const sentAt: number[] = [];
const provider = await startFakeProvider(async (request, response: ServerResponse, raw) => {
  const body = raw ? JSON.parse(raw) : {};
  if (!request.url?.endsWith("/chat/completions") || !body.stream) {
    response.writeHead(404, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { message: `fake provider: no ${request.method} ${request.url}` } }));
    return;
  }
  response.writeHead(200, { "content-type": "text/event-stream" });
  for (const piece of PIECES) {
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: piece }, finish_reason: null }] })}\n\n`);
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
        logged.flatMap(({ text }) => [...text.matchAll(/"event":"startup\.phase","stage":"([^"]+)"/gu)].map((m) => m[1])),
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

const report: string[] = [];
let first: Started | undefined;
let second: Started | undefined;
const made: { characterId?: string; chatId?: string; reply?: string } = {};

try {
  await runNamedCases([
    {
      name: "the core starts on an empty data folder through its entry, with a computer's start-up steps",
      run: async () => {
        first = await startPhone();
        const steps = first.phases.filter((phase) => (CORE_STARTUP_PHASES as readonly string[]).includes(phase));
        assert.deepEqual(steps, [...CORE_STARTUP_PHASES]);
        assert.deepEqual(first.phases.slice(0, 1), ["storage.diagnostics"]);
        assert.ok(first.phases.includes("app.build"));
      },
    },
    {
      name: "it logs no warning or error at start-up but what having no internet brings",
      run: () => {
        const loud = logged.filter(
          ({ level, text }) =>
            (level === "warn" || level === "error") && !OFFLINE_WARNINGS.some((warning) => warning.test(text)),
        );
        assert.deepEqual(
          loud.map(({ text }) => text.slice(0, 400)),
          [],
        );
      },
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
      },
    },
    {
      name: "a character, a chat and a message are made and read back",
      run: async () => {
        const { core } = first!;
        const character = await ask(core, "POST", "/api/characters/", { data: { name: "Ada" } });
        assert.equal(character.status, 200, character.text);
        made.characterId = character.json.id;
        assert.equal((await ask(core, "GET", `/api/characters/${made.characterId}`)).json.data.name, "Ada");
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
        const { core } = first!;
        sentAt.length = 0;
        const response = await core.handle(
          new Request("http://localhost/api/generate/", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ chatId: made.chatId }),
          }),
        );
        assert.equal(response.status, 200);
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
        const messages = await ask(core, "GET", `/api/chats/${made.chatId}/messages`);
        const reply = (messages.json as Any[]).find((row) => row.role === "assistant");
        assert.ok(reply, messages.text.slice(0, 600));
        assert.equal(reply.content.trim(), PIECES.join(""));
        made.reply = reply.content;
      },
    },
    {
      name: "every request is this device's own: a privileged route answers as for a local request, whatever it carries",
      run: async () => {
        const { core } = first!;
        // Listing the backups needs this computer (requirePrivilegedAccess) and refuses a forwarded or relayed caller.
        const plain = await ask(core, "GET", "/api/backup/list");
        const disguised = await core.handle(
          new Request("http://marinara.example.com:7860/api/backup/list", {
            headers: {
              "x-forwarded-for": "203.0.113.9",
              forwarded: "for=203.0.113.9",
              "x-real-ip": "203.0.113.9",
              host: "evil.example",
              origin: "https://evil.example",
              "sec-fetch-site": "cross-site",
            },
          }),
        );
        assert.notEqual(plain.status, 403, plain.text);
        assert.notEqual(plain.status, 421, plain.text);
        assert.equal(disguised.status, plain.status, await disguised.text());
      },
    },
    {
      name: "a feature that is off on a phone answers as its off switch says",
      run: async () => {
        const refused = await ask(first!.core, "POST", "/api/fonts/open-folder");
        report.push(`POST /api/fonts/open-folder answered ${refused.status}: ${refused.text.slice(0, 200)}`);
        assert.match(refused.text, /Opening a folder in the file manager is not available on this device/u);
      },
    },
    {
      name: "flush() and close() save everything, and a second start in a fresh bundle finds it and seeds nothing",
      run: async () => {
        const { core, entry } = first!;
        await core.flush();
        const stats = entry.deviceFileStats();
        report.push(
          `First start: ${first!.bootMs} ms; ${stats.files} files in ${stats.folders} folders, peak readable ` +
            `${stats.peakReadableBytes} bytes, ${stats.notReadyReads.length} reads refused as not ready` +
            (stats.notReadyReads.length ? ` (${stats.notReadyReads.join(", ")})` : ""),
        );
        await core.close();
        const filesAfterFirst = new Map(backend.files);
        second = await startPhone();
        const again = second.core;
        const seeded = logged.filter(({ text }) => /\[seed\] (Created|Installed|Seeded)/u.test(text));
        assert.deepEqual(
          seeded.map(({ text }) => text.slice(0, 200)),
          [],
        );
        assert.equal((await ask(again, "GET", `/api/characters/${made.characterId}`)).json?.data?.name, "Ada");
        const messages = await ask(again, "GET", `/api/chats/${made.chatId}/messages`);
        assert.deepEqual(
          (messages.json as Any[]).map((row) => [row.role, row.content]),
          [
            ["user", "Hi Ada"],
            ["assistant", made.reply],
          ],
        );
        await again.flush();
        const secondStats = second.entry.deviceFileStats();
        report.push(
          `Second start: ${second.bootMs} ms; ${secondStats.files} files, peak readable ` +
            `${secondStats.peakReadableBytes} bytes, ${secondStats.notReadyReads.length} reads refused as not ready` +
            (secondStats.notReadyReads.length ? ` (${secondStats.notReadyReads.join(", ")})` : ""),
        );
        const loud = logged.filter(({ level }) => level === "warn" || level === "error");
        report.push(`Second start logged ${loud.length} warnings or errors`);
        for (const { text: line } of loud) report.push(`  ${line.slice(0, 300)}`);
        const changed = [...backend.files.keys()].filter(
          (path) => !filesAfterFirst.has(path) || filesAfterFirst.get(path)!.byteLength !== backend.files.get(path)!.byteLength,
        );
        report.push(`Files the second start wrote or changed: ${changed.length ? changed.join(", ") : "none"}`);
        await again.close();
        second = undefined;
      },
    },
  ]);
} finally {
  if (outbound.length) report.push(`Outbound requests: ${[...new Set(outbound)].join(", ")}`);
  for (const line of report) console.info(line);
  await second?.core.close().catch(() => undefined);
  await provider.close();
}
