// The features of the platform modules that file handles and streams brought into the phone build (#11270), through
// the whole core as the phone app gets it (scripts/build-web-core.mjs), started as web-core-first-boot.regression.ts
// starts it, over an in-memory store for the phone's files (fixtures/device-files-backend.ts):
// - every platform module the core reaches has a web version or runs unchanged (platform-web/runs-unchanged.txt);
// - an avatar upload and a gallery upload (platform/card-media-files.ts) read back;
// - a backup is made, listed and downloaded (backup/backup-route-files.ts, profile-archive.ts, stored-zip.ts), an
//   automatic backup written (backup/automatic-backup-write.ts) and a profile ZIP exported, and Node opens each
//   archive; none holds the layer's temporary folder, where the download is built, and that folder is empty again once
//   the download is sent;
// - an Experience file is imported (capability-package-folders.ts's exclusive creation) and its file served;
// - what Professor Mari saves writes its journal, history and undo copies (mari-journal-files.ts), and all of it is
//   there and can be undone once the core was closed and started again;
// - the request time limits saved in Settings (platform-web/env.ts) apply at once and outlast a restart, no archive
//   above holds them, and a profile import and a data clear leave them; a file of them that is damaged, that storage
//   cannot read or that names anything else starts the core on the defaults, and the log says so;
// - the permissions to send to an AI provider stay on their phone in the same way;
// - the switches of this phone (Settings > Advanced > Background Requests, saved the same way) stop the notices file at
//   once and the background model list refresh at the next start, stay off after a restart, start both again once turned
//   on, and leave Refresh model list working; they outlast the same things, and a damaged file of them leaves both on;
// - the switch for custom script tools (Settings > Advanced > Custom Script Tools, in the same file) is off on a new
//   phone, whose refusal names it, applies at once and outlasts a restart;
// - a connection test and a model list that the app's HTTP could not send give the app's reason (utils/error-reason.ts);
// - with a 200 MiB file in the data folder, a backup download is built and read back with the most bytes the page held
//   asserted.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { buildWebCore, SHIPPED_FOLDER, writeShippedFiles } from "../../build-web-core.mjs";
import { modulesRunningUnchanged, PLATFORM } from "../../web-core-switch.mjs";
import { openZipArchive } from "../../../packages/server/src/lib/zip-reader.ts";
import {
  REQUEST_TIMEOUTS,
  type RequestTimeoutSettings,
} from "../../../packages/shared/src/constants/request-timeouts.ts";
import { experienceFileParts } from "../../../packages/shared/src/features/world/experience-file.ts";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { loadPhoneBundle } from "../fixtures/phone-bundle.ts";

type Any = any;
type Entry = typeof import("../../../packages/server/src/core-entry.ts");
type Core = Awaited<ReturnType<Entry["startCore"]>>;

const root = fileURLToPath(new URL("../../../", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "web-core-file-features-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
// As in web-core-first-boot.regression.ts: the data folder where a phone keeps it when the settings name none.
const PHONE_DATA = "/packages/server/data";
const SETTINGS = { LOG_LEVEL: "silent" };
const TEMPORARY = ".phone-temporary";
const LIMITS = ".env.timeouts.json";
const SWITCHES = ".phone-switches.json";
const PERMISSIONS = ".provider-permissions.json";
const MiB = 1024 * 1024;
/** The most bytes one storage call carries (device-files.ts's PART_BYTES). */
const PART_BYTES = MiB;

const { text, found } = await buildWebCore({ root, minify: false });
// The files the Engine ships with, as the phone build writes them beside the bundle, read as the app reads them.
const appFiles = {
  manifest: await writeShippedFiles({ root, out: scratch }),
  read: async (path: string) => new Uint8Array(await readFile(join(scratch, SHIPPED_FOLDER, ...path.split("/")))),
};
const loadBundle = () => loadPhoneBundle<Entry>(text);

/** What the model at http://model.test/v1 answers next, one JSON frame per request; "All done." once they are used. */
const frames: object[] = [];
/** How long the core let the app wait for each of that model's answers. */
const modelWaits: Array<{ headers: number; idle: number }> = [];
const MODEL = { host: "model.test", address: "192.0.2.1" };
/** A computer at home that iOS keeps the app from, and what the iPhone app's HTTP says then. */
const AT_HOME = {
  host: "192.168.1.50:11434",
  code: "EHOSTUNREACH",
  message: "Marinara Engine may not reach devices on your local network. Allow it in Settings, and try again.",
};
/** What the maintainers publish on the `notices` branch. */
const NOTICES_FILE = "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Engine/notices/notices.json";
const NOTICE = {
  id: "phone-test",
  level: "warning",
  title: "A notice",
  text: "Something to know.",
  action: "Do this.",
  versions: ">=0.0.0",
  expires: "2999-12-31",
};
/** Every address the core asked the app's HTTP for. */
const asked: string[] = [];
/** The app's HTTP: no internet but that model and the notices. */
const http = {
  async resolve(hostname: string) {
    if (hostname === MODEL.host) return [{ address: MODEL.address, family: 4 as const }];
    throw Object.assign(new Error(`getaddrinfo EAI_AGAIN ${hostname}`), { code: "EAI_AGAIN" });
  },
  async request(request: Any) {
    asked.push(request.url);
    if (request.url === NOTICES_FILE) {
      return {
        status: 200,
        headers: [["content-type", "text/plain"]] as Array<[string, string]>,
        reachedAddress: MODEL.address,
        body: new Blob([JSON.stringify([NOTICE])]).stream(),
      };
    }
    if (new URL(request.url).host === MODEL.host) {
      modelWaits.push({ headers: request.headersTimeoutMs, idle: request.idleTimeoutMs });
      const content = JSON.stringify(frames.shift() ?? { say: "All done.", commands: [], stop: true });
      const piece = (delta: object, finish_reason: string | null) =>
        `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
      const answer = `${piece({ content }, null)}${piece({}, "stop")}data: [DONE]\n\n`;
      return {
        status: 200,
        headers: [["content-type", "text/event-stream"]] as Array<[string, string]>,
        reachedAddress: MODEL.address,
        body: new Blob([answer]).stream(),
      };
    }
    if (new URL(request.url).host === AT_HOME.host) {
      throw Object.assign(new Error(AT_HOME.message), { code: AT_HOME.code });
    }
    throw Object.assign(new Error(`connect ENETUNREACH ${new URL(request.url).host}`), { code: "ENETUNREACH" });
  },
};

const pageTimers = { setInterval: globalThis.setInterval, setTimeout: globalThis.setTimeout };
/**
 * The app starting the core on `backend`; the core's console lines are kept out of the output. `timers` are the ones the
 * core sets, for a case to run before their time.
 */
async function startPhone(backend: MemoryBackend, settings: Record<string, string> = SETTINGS) {
  const timers: Array<{ ms: number; run: () => unknown }> = [];
  const watched =
    (set: (run: Any, ms?: number, ...args: Any[]) => unknown) =>
    (run: Any, ms = 0, ...args: Any[]) => {
      timers.push({ ms, run: () => run(...args) });
      return set(run, ms, ...args);
    };
  // The bundle takes the page's timers while it loads.
  Object.assign(globalThis, {
    setInterval: watched(pageTimers.setInterval),
    setTimeout: watched(pageTimers.setTimeout),
  });
  const entry = await loadBundle().finally(() => Object.assign(globalThis, pageTimers));
  entry.provideHostSettings(settings);
  entry.provideHostHttp(http);
  entry.provideShippedFiles(appFiles);
  await entry.openDeviceFiles(backend, PHONE_DATA);
  const core = await entry.startCore();
  return { entry, core, timers };
}

async function ask(core: Core, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const json = body !== undefined && !(body instanceof FormData) && typeof body !== "string";
  const response = await core.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: json ? { "content-type": "application/json", ...headers } : headers,
      body: body === undefined ? undefined : json ? JSON.stringify(body) : (body as BodyInit),
    }),
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  let parsed: Any;
  try {
    parsed = JSON.parse(bytes.toString("utf8"));
  } catch {
    parsed = undefined;
  }
  return {
    status: response.status,
    headers: response.headers,
    bytes,
    text: bytes.toString("utf8", 0, 2000),
    json: parsed,
  };
}

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
/** A small grey PNG, which the core's image checks read as one. */
const PNG = (() => {
  const chunk = (type: string, body: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length, 0);
    head.write(type, 4, "latin1");
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
    return Buffer.concat([head, body, crc]);
  };
  const [width, height] = [4, 3];
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const rows = Buffer.alloc((width * 3 + 1) * height, 0x80);
  for (let row = 0; row < height; row += 1) rows[row * (width * 3 + 1)] = 0;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
})();
const entryNames = (archive: Buffer) =>
  openZipArchive(archive)
    .getEntries()
    .map((entry: Any) => entry.entryName as string);
/** What no archive may hold: the temporary folder, and what stays on its phone. */
const STAYS_HERE = [TEMPORARY, LIMITS, SWITCHES, PERMISSIONS];
const staysHere = (name: string) => name.split("/").some((part) => STAYS_HERE.includes(part));
const storedUnder = (backend: MemoryBackend, prefix: string) =>
  [...backend.files.keys(), ...backend.folders].filter((path) => path === prefix || path.startsWith(`${prefix}/`));

const backend = new MemoryBackend();
let started: Awaited<ReturnType<typeof startPhone>> | undefined;
const made: {
  characterId?: string;
  avatar?: string;
  galleryUrl?: string;
  backupName?: string;
  profile?: Buffer;
} = {};

const DEFAULT_LIMITS = Object.fromEntries(
  Object.entries(REQUEST_TIMEOUTS).map(([name, { defaultSeconds }]) => [name, defaultSeconds]),
) as RequestTimeoutSettings;
const LIMITS_ROUTE = "/api/admin/request-timeouts";
const limitsOf = async (core: Core) => (await ask(core, "GET", LIMITS_ROUTE)).json;
const stored = (backend: MemoryBackend, file: string) => {
  const bytes = backend.files.get(file);
  return bytes && JSON.parse(new TextDecoder().decode(bytes));
};
const limitsStored = (backend: MemoryBackend) => stored(backend, LIMITS);

const SWITCHES_ROUTE = "/api/admin/phone-switches";
const BOTH_ON = { notices: true, modelListRefresh: true };
const BOTH_OFF = { notices: false, modelListRefresh: false };
/** What the route answers for them: with the switch for custom script tools, which is off until a person turns it on. */
const NEW_PHONE = { ...BOTH_ON, customToolScripts: false };
const REQUESTS_OFF = { ...BOTH_OFF, customToolScripts: false };
const switchesOf = async (core: Core) => (await ask(core, "GET", SWITCHES_ROUTE)).json;
/** Lets the phone send what a person wrote to the stand-in model. */
const allowModel = async (core: Core) => {
  const allowed = await ask(core, "PUT", "/api/admin/provider-permissions", { host: MODEL.host, allowed: true });
  assert.equal(allowed.status, 200, allowed.text);
};
/** The notices the interface shows as banners. */
const noticesOf = async (core: Core) =>
  (await ask(core, "GET", "/api/notices")).json.notices.map((notice: Any) => notice.id);
const MODEL_LIST = `http://${MODEL.host}/v1/models`;
const MINUTE = 60_000;
/**
 * What the core asks for by itself in a day: its timers of the notices (hourly) and of the model lists, run now. Neither
 * waits for its request, so this waits for the `awaited` addresses, and a moment more for one that should not come.
 */
async function aDayOf({ core, timers }: Awaited<ReturnType<typeof startPhone>>, ...awaited: string[]) {
  asked.length = 0;
  for (const { ms, run } of [...timers]) if ([MINUTE, 60 * MINUTE, 24 * 60 * MINUTE].includes(ms)) run();
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  for (let turn = 0; turn < 200 && !awaited.every((address) => asked.includes(address)); turn += 1) await wait(50);
  await wait(300);
  await core.flush();
  return { notices: asked.includes(NOTICES_FILE), modelListRefresh: asked.includes(MODEL_LIST) };
}

try {
  await runNamedCases([
    {
      name: "every platform module the core reaches has a web version or runs unchanged",
      run: () => {
        assert.deepEqual(found.missing, []);
        const unchanged = new Set(modulesRunningUnchanged(root));
        const bundled = new Set(found.unchanged.map((use: { module: string }) => use.module));
        for (const module of [
          "backup/automatic-backup-write.ts",
          "backup/backup-route-files.ts",
          "backup/profile-archive.ts",
          "backup/stored-zip.ts",
          "card-media-files.ts",
          "mari-journal-files.ts",
        ]) {
          assert.ok(unchanged.has(module), `${module} runs unchanged`);
          assert.ok(bundled.has(`${PLATFORM}${module}`), `the core bundles ${module} unchanged`);
        }
      },
    },
    {
      name: "the core starts, and an avatar upload reads back",
      run: async () => {
        started = await startPhone(backend);
        const { core } = started;
        const character = await ask(core, "POST", "/api/characters/", { data: { name: "Ada" } });
        assert.equal(character.status, 200, character.text);
        made.characterId = character.json.id;
        const uploaded = await ask(core, "POST", `/api/characters/${made.characterId}/avatar`, {
          avatar: `data:image/png;base64,${PNG.toString("base64")}`,
        });
        assert.equal(uploaded.status, 200, uploaded.text);
        made.avatar = uploaded.json.avatarPath as string;
        assert.match(made.avatar, /^\/api\/avatars\/file\//u);
        const read = await ask(core, "GET", made.avatar);
        assert.equal(read.status, 200, read.text);
        assert.equal(sha(read.bytes), sha(PNG));
      },
    },
    {
      name: "the request time limits are saved once storage has them, apply at once and outlast a restart",
      run: async () => {
        const save = (limits: object) => ask(started!.core, "PUT", LIMITS_ROUTE, limits);
        const chosen = { ...DEFAULT_LIMITS, chat: 1234, comfyui: 3000 };
        const connection = await ask(started!.core, "POST", "/api/connections/", {
          name: "Slow model",
          provider: "custom",
          baseUrl: `http://${MODEL.host}/v1`,
          model: "phone-model",
        });
        assert.equal(connection.status, 200, connection.text);
        await allowModel(started!.core);
        /** The seconds a request to that model may take, as the app's HTTP is told them. */
        const modelWait = async () => {
          modelWaits.length = 0;
          const tested = await ask(started!.core, "POST", `/api/connections/${connection.json.id}/test-message`, {});
          assert.equal(tested.json?.success, true, tested.text);
          assert.equal(modelWaits.length, 1);
          assert.equal(modelWaits[0]!.idle, modelWaits[0]!.headers);
          return modelWaits[0]!.headers / 1000;
        };
        assert.deepEqual(await limitsOf(started!.core), DEFAULT_LIMITS);
        assert.equal(await modelWait(), DEFAULT_LIMITS.chat);
        for (const refused of [{ ...chosen, chat: 5 }, { chat: 1234 }, { ...chosen, DATA_DIR: "/elsewhere" }]) {
          assert.equal((await save(refused)).status, 400, JSON.stringify(refused));
        }
        backend.refuseWrite = (path) => path.includes(LIMITS);
        const full = await save(chosen);
        backend.refuseWrite = null;
        assert.equal(full.status, 500, "a phone without room says so");
        assert.deepEqual(await limitsOf(started!.core), DEFAULT_LIMITS);
        assert.equal(limitsStored(backend), undefined);

        for (const limits of [{ ...chosen, chat: 600 }, chosen]) {
          const saved = await save(limits);
          assert.equal(saved.status, 200, saved.text);
          assert.deepEqual(saved.json, limits);
          assert.deepEqual(limitsStored(backend), limits, "storage has them when the answer comes, with no flush");
          assert.deepEqual(await limitsOf(started!.core), limits);
          assert.equal(await modelWait(), limits.chat, "the next request has the new limit");
        }
        await started!.core.close();
        started = await startPhone(backend);
        assert.deepEqual(await limitsOf(started.core), chosen);
        assert.equal(await modelWait(), chosen.chat);
        const removed = await ask(started.core, "DELETE", `/api/connections/${connection.json.id}`);
        assert.ok(removed.status < 300, removed.text);
      },
    },
    {
      name: "the switches of this phone: off, the core asks for no notices and no model lists, also after a restart",
      run: async () => {
        const save = (switches: object) => ask(started!.core, "PUT", SWITCHES_ROUTE, switches);
        // Its model list cannot be read, so it is never fresh and each start of the core asks for it again.
        const connection = await ask(started!.core, "POST", "/api/connections/", {
          name: "Online model",
          provider: "custom",
          baseUrl: `http://${MODEL.host}/v1`,
          model: "phone-model",
        });
        assert.equal(connection.status, 200, connection.text);
        assert.deepEqual(await switchesOf(started!.core), NEW_PHONE);
        assert.deepEqual(await aDayOf(started!, NOTICES_FILE, MODEL_LIST), BOTH_ON);
        assert.deepEqual(await noticesOf(started!.core), [NOTICE.id]);

        for (const refused of [{ notices: "false" }, { notices: false, DATA_DIR: "/elsewhere" }]) {
          assert.equal((await save(refused)).status, 400, JSON.stringify(refused));
        }
        backend.refuseWrite = (path) => path.includes(SWITCHES);
        const full = await save({ notices: false });
        backend.refuseWrite = null;
        assert.equal(full.status, 500, "a phone without room says so");
        assert.deepEqual(await switchesOf(started!.core), NEW_PHONE);
        assert.equal(stored(backend, SWITCHES), undefined);

        const first = await save({ notices: false });
        assert.deepEqual(first.json, { ...NEW_PHONE, notices: false }, first.text);
        assert.deepEqual(stored(backend, SWITCHES), { notices: false }, "storage has it when the answer comes");
        assert.deepEqual(await noticesOf(started!.core), [], "the notices it has are gone at once");
        assert.equal((await aDayOf(started!)).notices, false, "and the next hour downloads none");
        assert.deepEqual((await save({ modelListRefresh: false })).json, REQUESTS_OFF);

        await started!.core.close();
        asked.length = 0;
        started = await startPhone(backend);
        assert.deepEqual(await switchesOf(started.core), REQUESTS_OFF);
        assert.ok(!asked.includes(NOTICES_FILE), "the start downloads none");
        assert.deepEqual(await aDayOf(started), BOTH_OFF);
        assert.deepEqual(await noticesOf(started.core), []);
        await ask(started.core, "GET", `/api/connections/${connection.json.id}/models?refresh=true`);
        assert.ok(asked.includes(MODEL_LIST), "Refresh model list still asks");

        assert.deepEqual((await save({ notices: true })).json, { ...REQUESTS_OFF, notices: true });
        assert.deepEqual((await save({ modelListRefresh: true })).json, NEW_PHONE);
        assert.equal((await aDayOf(started, NOTICES_FILE)).notices, true, "the next hour downloads them again");
        assert.deepEqual(await noticesOf(started.core), [NOTICE.id]);
        await started.core.close();
        // They win over what the app hands over, as the time limits do.
        started = await startPhone(backend, {
          ...SETTINGS,
          MARINARA_NOTICES_ENABLED: "false",
          MODEL_CATALOG_REFRESH: "false",
        });
        assert.deepEqual(await switchesOf(started.core), NEW_PHONE);
        assert.deepEqual(await aDayOf(started, NOTICES_FILE, MODEL_LIST), BOTH_ON);
        const removed = await ask(started.core, "DELETE", `/api/connections/${connection.json.id}`);
        assert.ok(removed.status < 300, removed.text);
      },
    },
    {
      name: "a damaged file of this phone's switches leaves both on, and the log says so",
      run: async () => {
        for (const damaged of ['{ "notices": fal', JSON.stringify({ ...BOTH_OFF, notices: "no" })]) {
          const other = new MemoryBackend();
          other.files.set(SWITCHES, new TextEncoder().encode(damaged));
          const warned: unknown[] = [];
          const warn = console.warn;
          console.warn = (...args: unknown[]) => void warned.push(...args);
          const phone = await startPhone(other, { LOG_LEVEL: "warn" }).finally(() => (console.warn = warn));
          try {
            assert.deepEqual(await switchesOf(phone.core), NEW_PHONE);
            assert.match(warned.map(String).join("\n"), /Ignoring invalid saved switches of this phone/u);
          } finally {
            await phone.core.close();
          }
        }
        // A switch this file does not name, as one a later version adds, keeps its default; one it does not know is
        // left out.
        const other = new MemoryBackend();
        other.files.set(SWITCHES, new TextEncoder().encode(JSON.stringify({ notices: false, later: true })));
        const phone = await startPhone(other);
        try {
          assert.deepEqual(await switchesOf(phone.core), { ...NEW_PHONE, notices: false });
        } finally {
          await phone.core.close();
        }
      },
    },
    {
      name: "custom script tools are off on a new phone, and the switch for them applies at once and outlasts a restart",
      run: async () => {
        const other = new MemoryBackend();
        let phone = await startPhone(other);
        const scripts = async () =>
          (await ask(phone.core, "GET", "/api/custom-tools/capabilities")).json.scriptExecutionEnabled;
        const turn = (on: boolean) => ask(phone.core, "PUT", SWITCHES_ROUTE, { customToolScripts: on });
        const tool = { name: "a_script", description: "A script.", executionType: "script", scriptBody: "return 1;" };
        const make = () => ask(phone.core, "POST", "/api/custom-tools", tool);
        const restart = async () => {
          await phone.core.close();
          phone = await startPhone(other);
        };
        try {
          assert.equal(await scripts(), false);
          const refused = await make();
          assert.equal(refused.status, 403);
          assert.match(refused.json.error, /Turn on Run custom script tools in Settings, under Advanced/u);
          assert.doesNotMatch(refused.json.error, /\.env/u);

          assert.deepEqual((await turn(true)).json, { ...NEW_PHONE, customToolScripts: true });
          assert.deepEqual(stored(other, SWITCHES), { customToolScripts: true });
          assert.equal(await scripts(), true);
          const made = await make();
          assert.equal(made.status, 200, made.text);

          await restart();
          assert.equal(await scripts(), true);
          // Another switch, saved while storage still writes this one, does not turn them on again.
          const write = other.write.bind(other);
          other.write = async (...file) => {
            await new Promise((done) => setTimeout(done, 100));
            return write(...file);
          };
          await Promise.all([turn(false), ask(phone.core, "PUT", SWITCHES_ROUTE, { modelListRefresh: false })]);
          other.write = write;
          assert.deepEqual(await switchesOf(phone.core), { ...NEW_PHONE, modelListRefresh: false });
          await ask(phone.core, "PUT", SWITCHES_ROUTE, { modelListRefresh: true });
          assert.equal(await scripts(), false);
          await restart();
          assert.equal(await scripts(), false);
          const changed = { scriptBody: "return 2;" };
          assert.equal((await ask(phone.core, "PATCH", `/api/custom-tools/${made.json.id}`, changed)).status, 403);
        } finally {
          await phone.core.close();
        }
      },
    },
    {
      name: "a connection test and a model list give the app's own reason, and name this device rather than a server",
      run: async () => {
        const { core } = started!;
        const connection = await ask(core, "POST", "/api/connections/", {
          name: "Model at home",
          provider: "custom",
          baseUrl: `http://${AT_HOME.host}/v1`,
          model: "home-model",
        });
        assert.equal(connection.status, 200, connection.text);
        const route = `/api/connections/${connection.json.id}`;
        const tested = await ask(core, "POST", `${route}/test`, {});
        assert.equal(tested.json?.message, `Connection failed: fetch failed: ${AT_HOME.message}`, tested.text);
        const models = await ask(core, "GET", `${route}/models`);
        assert.equal(models.status, 502, models.text);
        assert.deepEqual(models.json, {
          error:
            `Failed to fetch models: fetch failed: ${AT_HOME.message.replace(/\.$/u, "")} (${AT_HOME.code}). ` +
            "The connection is made from this device; check that the provider is reachable from it.",
          unreachable: true,
        });
        const removed = await ask(core, "DELETE", route);
        assert.ok(removed.status < 300, removed.text);
      },
    },
    {
      name: "a gallery upload streams to a file and reads back",
      run: async () => {
        const { core } = started!;
        const form = new FormData();
        form.append("file", new Blob([PNG], { type: "image/png" }), "picture.png");
        const uploaded = await ask(core, "POST", `/api/characters/${made.characterId}/gallery/upload`, form);
        assert.equal(uploaded.status, 200, uploaded.text);
        made.galleryUrl = uploaded.json.url as string;
        const read = await ask(core, "GET", made.galleryUrl);
        assert.equal(read.status, 200, read.text);
        assert.equal(sha(read.bytes), sha(PNG));
        await started!.entry.flushDeviceFiles();
        const stored = [...backend.files].filter(([path]) => path.startsWith("gallery/"));
        assert.equal(stored.length, 1, stored.map(([path]) => path).join(", "));
        assert.equal(sha(stored[0]![1]), sha(PNG));
      },
    },
    {
      name: "a backup is made and listed, and Node opens its profile ZIP; a file left in the temporary folder is in none",
      run: async () => {
        const { core, entry } = started!;
        // What a backup built in the temporary folder leaves there while it runs.
        backend.calls.length = 0;
        const made_ = await ask(core, "POST", "/api/backup/");
        assert.equal(made_.status, 200, made_.text);
        made.backupName = made_.json.backupName as string;
        const listed = await ask(core, "GET", "/api/backup/");
        assert.equal(listed.status, 200, listed.text);
        assert.deepEqual(
          (listed.json as Any[]).map((backup) => backup.name),
          [made.backupName],
        );
        assert.ok(!Number.isNaN(Date.parse(listed.json[0].createdAt)));
        await entry.flushDeviceFiles();
        const folder = `backups/${made.backupName}`;
        const profile = Buffer.from(backend.files.get(`${folder}/marinara-profile.zip`)!);
        const names = entryNames(profile);
        assert.ok(
          names.some((name) => name.endsWith(made.avatar!.split("/").pop()!)),
          names.join(", "),
        );
        assert.ok(backend.files.has(`${folder}/RESTORE.txt`));
        assert.ok(
          [...backend.files.keys()].some((path) => path.startsWith(`${folder}/avatars/`)),
          "the avatars folder is copied into the backup",
        );
        assert.ok(!names.some(staysHere));
        assert.ok(![...backend.files.keys()].some((path) => path.startsWith(folder) && staysHere(path)));
      },
    },
    {
      name: "a backup download is built in the temporary folder, Node opens it, and the folder is empty after",
      run: async () => {
        const { core, entry } = started!;
        // A half-built archive another run left, which no backup may take for data.
        await entry.flushDeviceFiles();
        backend.folders.add(`${TEMPORARY}/left-behind`);
        const download = await ask(core, "POST", "/api/backup/download");
        assert.equal(download.status, 200, download.text);
        assert.equal(download.headers.get("content-type"), "application/zip");
        assert.equal(Number(download.headers.get("content-length")), download.bytes.byteLength);
        const names = entryNames(download.bytes);
        assert.ok(
          names.every((name) => name.startsWith("marinara-backup-")),
          names.join(", "),
        );
        assert.ok(
          names.some((name) => name.includes("/avatars/")),
          names.join(", "),
        );
        assert.ok(
          names.some((name) => name.includes("/gallery/")),
          names.join(", "),
        );
        assert.ok(!names.some(staysHere), names.join(", "));
        assert.ok(backend.calls.some((call) => call.startsWith(`makeFolder ${TEMPORARY}/marinara-backup-download-`)));
        await new Promise((resolve) => setTimeout(resolve, 50));
        await entry.flushDeviceFiles();
        assert.deepEqual(
          storedUnder(backend, TEMPORARY).filter((path) => path !== `${TEMPORARY}/left-behind`),
          [TEMPORARY],
          "the download's temporary folder is removed once it was sent",
        );
        backend.folders.delete(`${TEMPORARY}/left-behind`);
      },
    },
    {
      name: "a profile ZIP export streams from the phone, and Node opens it",
      run: async () => {
        const exported = await ask(started!.core, "GET", "/api/backup/export-profile?format=zip");
        assert.equal(exported.status, 200, exported.text);
        made.profile = exported.bytes;
        const names = entryNames(exported.bytes);
        assert.ok(names.length > 1, names.join(", "));
        assert.ok(
          names.some((name) => name.endsWith(made.avatar!.split("/").pop()!)),
          names.join(", "),
        );
        assert.ok(!names.some(staysHere));
      },
    },
    {
      name: "a profile export is prepared on the phone as a ZIP or for other apps, and its link gives the file once",
      run: async () => {
        const { core, entry } = started!;
        for (const format of ["zip", "compatible"]) {
          const start = await ask(core, "POST", `/api/backup/export-profile/start?format=${format}`);
          assert.equal(start.status, 202, start.text);
          let status: Any = { status: "preparing" };
          for (let tries = 0; tries < 400 && status.status === "preparing"; tries += 1) {
            await new Promise((resolve) => setTimeout(resolve, 25));
            status = (await ask(core, "GET", `/api/backup/download/status/${start.json.jobId}`)).json;
          }
          assert.equal(status.status, "ready", JSON.stringify(status));
          const file = await ask(core, "GET", status.downloadUrl);
          assert.equal(file.status, 200, file.text);
          assert.equal(file.bytes.byteLength, status.size);
          assert.equal(file.headers.get("content-disposition"), `attachment; filename="${status.filename}"`);
          if (format === "zip") assert.deepEqual(entryNames(file.bytes), entryNames(made.profile!));
          else assert.ok(entryNames(file.bytes).some((name) => name.startsWith("characters/")));
          assert.equal((await ask(core, "GET", status.downloadUrl)).status, 404, "the link works once");
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
        await entry.flushDeviceFiles();
        assert.deepEqual(storedUnder(backend, TEMPORARY), [TEMPORARY], "no export stays in the temporary folder");
      },
    },
    {
      name: "an automatic backup is written once switched on, built in the temporary folder, and Node opens it",
      run: async () => {
        const { core, entry } = started!;
        const switched = await ask(core, "PUT", "/api/backup/automatic", { enabled: true, frequency: "daily" });
        assert.equal(switched.status, 200, switched.text);
        // Switching it on starts one; its status says when it is done.
        let status: Any;
        for (let tries = 0; tries < 400; tries += 1) {
          status = (await ask(core, "GET", "/api/backup/automatic")).json;
          if (status?.lastBackupAt || status?.lastError) break;
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        assert.equal(status.lastError ?? null, null, status.lastError);
        assert.ok(status.lastBackupAt, "the automatic backup ran");
        await entry.flushDeviceFiles();
        const archive = backend.files.get("backups/marinara-automatic-backup.zip");
        assert.ok(archive, "the archive is in the backups folder");
        const names = entryNames(Buffer.from(archive));
        assert.ok(
          names.some((name) => name.endsWith(made.avatar!.split("/").pop()!)),
          names.join(", "),
        );
        assert.ok(!names.some(staysHere), names.join(", "));
        assert.deepEqual(storedUnder(backend, TEMPORARY), [TEMPORARY], "its working folder is gone");
        const off = await ask(core, "PUT", "/api/backup/automatic", { enabled: false, frequency: "daily" });
        assert.equal(off.status, 200, off.text);
      },
    },
    {
      name: "an Experience file is imported as it streams in, and its file is served",
      run: async () => {
        const data = Buffer.from(JSON.stringify({ hello: "phone" }));
        const manifest = {
          schemaVersion: 2,
          id: "phone-experience-test",
          name: "Phone Experience (test)",
          version: "1.0.0",
          description: "An Experience file imported on the phone build.",
          capabilityApi: { major: 1, minor: 373 },
          builtAgainst: { engineVersion: "2.4.6", engineCommit: "0".repeat(40) },
          engine: { min: "2.3.0", maxExclusive: "4.0.0" },
          kind: ["experience"],
          entrypoints: {},
          contributions: {
            slots: ["game-surface"],
            gameSurface: { setup: {} },
            assets: { paths: ["data/notes.json"] },
          },
          files: [{ path: "data/notes.json", sha256: sha(data), bytes: data.byteLength }],
          permissions: [],
        };
        const body = experienceFileParts(manifest, [{ path: "data/notes.json", data }]).join("");
        const imported = await ask(started!.core, "POST", "/api/capability-packages/experience-file", body, {
          "content-type": "application/vnd.marinara.experience+json",
        });
        assert.equal(imported.status, 200, imported.text);
        const installed = await ask(started!.core, "GET", "/api/capability-packages/installed");
        assert.ok(
          (installed.json as Any[]).some((item) => (item.manifest?.id ?? item.id) === manifest.id),
          installed.text,
        );
        const asset = await ask(started!.core, "GET", `/api/capability-packages/${manifest.id}/assets/data/notes.json`);
        assert.equal(asset.status, 200, asset.text);
        assert.deepEqual(JSON.parse(asset.bytes.toString("utf8")), { hello: "phone" });
        await started!.entry.flushDeviceFiles();
        assert.deepEqual(
          [...backend.files.keys()].filter((path) => path.startsWith("capability-packages/.import-")),
          [],
          "the staging folder is gone",
        );
      },
    },
    {
      name: "what Professor Mari saves has its history and undo copies, also after the core was closed and started again",
      run: async () => {
        const { core } = started!;
        const connection = await ask(core, "POST", "/api/connections/", {
          name: "Model",
          provider: "custom",
          baseUrl: `http://${MODEL.host}/v1`,
          model: "phone-model",
        });
        assert.equal(connection.status, 200, connection.text);
        const chat = await ask(core, "GET", "/api/chats/internal/professor-mari");
        assert.equal(chat.status, 200, chat.text);
        const lorebook = await ask(core, "POST", "/api/lorebooks/", { name: "The city" });
        assert.equal(lorebook.status, 200, lorebook.text);
        // Asks her for one change, which the model answers with its handbook (when there is one) and the change.
        const change = async (message: string, action: string, args: object, handbook?: string) => {
          const command = (sent: object) => ({ name: "app_data", arguments: sent });
          frames.push({
            say: "On it.",
            understoodRequest: message,
            commands: [
              ...(handbook ? [command({ action: "skill.get", id: handbook })] : []),
              command({ action, apply: true, reason: message, ...args }),
            ],
            stop: false,
          });
          const run = await ask(core, "POST", "/api/professor-mari/workspace/prompt", {
            chatId: chat.json.id,
            message,
            connectionId: connection.json.id,
          });
          assert.deepEqual(frames.splice(0), [], run.bytes.toString("utf8"));
          assert.doesNotMatch(run.bytes.toString("utf8"), /"isError":true|"type":"error"/u);
        };
        const characterId = made.characterId!;
        await change(
          "Make a persona called Bea.",
          "persona.create",
          { data: { name: "Bea", description: "A clockmaker." } },
          "builtin-characters",
        );
        await change("Describe Ada.", "character.update", { characterId, patch: { description: "Tall." } });
        await change(
          "Add the tower.",
          "lorebook.addEntry",
          { lorebookId: lorebook.json.id, data: { name: "Tower", keys: ["tower"], content: "It leans." } },
          "builtin-lorebook",
        );
        await change("Remember that I like short answers.", "instruction.remember", {
          data: { name: "Short", description: "Short answers", content: "Keep answers short." },
        });
        const saved = async () => {
          const { core } = started!;
          const personas = await ask(core, "GET", "/api/characters/personas/list");
          const character = await ask(core, "GET", `/api/characters/${characterId}`);
          const entries = await ask(core, "GET", `/api/lorebooks/${lorebook.json.id}/entries`);
          const memories = await ask(core, "GET", "/api/professor-mari/workspace/instructions");
          return {
            personas: personas.json.map((persona: Any) => persona.name),
            description: JSON.parse(character.json.data).description ?? "",
            entries: entries.json.map((entry: Any) => entry.name),
            memories: memories.json.instructions.map((memory: Any) => memory.name),
          };
        };
        const changed = { personas: ["Bea"], description: "Tall.", entries: ["Tower"], memories: ["Short"] };
        assert.deepEqual(await saved(), changed);
        const reasons = [
          "Remember that I like short answers.",
          "Add the tower.",
          "Describe Ada.",
          "Make a persona called Bea.",
        ];
        const history = async () =>
          (await ask(started!.core, "GET", "/api/professor-mari/workspace/history")).json.map(
            (entry: Any) => entry.reason,
          );
        assert.deepEqual(await history(), reasons);

        // Closing the core writes what it still holds, the journal's files among them, which no table's file has.
        await started!.core.close();
        const journal = [...backend.files.keys()].filter((path) => path.startsWith("storage/journal/"));
        assert.equal(
          journal.filter((path) => path.startsWith("storage/journal/pending/")).length,
          4,
          journal.join(", "),
        );
        assert.equal(journal.length, 4 + 4 + 1, "a journal file and an undo copy for each change, and the history");
        started = await startPhone(backend);
        assert.deepEqual(await history(), reasons, "the history is read from its file");
        assert.deepEqual(await saved(), changed);
        const reviews = async () => (await ask(started!.core, "GET", "/api/professor-mari/workspace/approvals")).json;
        assert.equal((await reviews()).length, 4);

        // Storage that refuses her files for once costs no undo copy: neither one it did not read at the start, nor one
        // it did not move when the change was kept.
        const kept = journal.find((path) => path.startsWith("storage/journal/pending/"))!;
        const refuse = (moves: boolean, ...calls: Array<"read" | "readPart" | "rename">) => {
          for (const call of calls) {
            const real = backend[call].bind(backend) as (path: string, ...rest: Any[]) => Promise<Any>;
            const refusing = async (path: string, ...rest: Any[]) => {
              const answer = path !== kept || moves ? await real(path, ...rest) : null;
              if (path === kept) throw Object.assign(new Error("EIO: i/o error"), { code: "EIO" });
              return answer;
            };
            Object.assign(backend, { [call]: refusing });
          }
          // Back to the class's own.
          return () => calls.forEach((call) => Reflect.deleteProperty(backend, call));
        };
        await started.core.close();
        const readAgain = refuse(false, "read", "readPart");
        started = await startPhone(backend);
        assert.equal((await reviews()).length, 3);
        await started.core.close();
        readAgain();
        started = await startPhone(backend);
        const open = await reviews();
        assert.equal(open.length, 4, "the undo copy storage did not read is there at the next start");
        const id = kept.slice(kept.lastIndexOf("/") + 1, -".json".length);
        // Storage may also refuse a move it made, when it cannot write the folder down.
        for (const moves of [false, true]) {
          const moveAgain = refuse(moves, "rename");
          const refused = await ask(started.core, "POST", `/api/professor-mari/workspace/approvals/${id}/approve`, {});
          moveAgain();
          assert.equal(refused.status, 500, refused.text);
          assert.equal((await reviews()).length, 4, "a change whose undo copy stayed is not reported as kept");
          assert.ok(backend.files.has(kept), `the undo copy has its name${moves ? " again" : ""}`);
        }

        for (const { id } of open) {
          const undone = await ask(started.core, "POST", `/api/professor-mari/workspace/approvals/${id}/reject`, {});
          assert.equal(undone.json.ok, true, undone.text);
        }
        assert.deepEqual(await saved(), { personas: [], description: "", entries: [], memories: [] });
      },
    },
    {
      name: "a file of request time limits the core cannot use starts it on the defaults, and the log says so",
      run: async () => {
        const limits = (text: string) => new TextEncoder().encode(text);
        const readable = JSON.stringify({ ...DEFAULT_LIMITS, chat: 900 });
        for (const { bytes, refuse, why } of [
          { bytes: limits('{ "chat": 900'), why: /JSON/u },
          { bytes: limits(JSON.stringify({ ...DEFAULT_LIMITS, chat: 1 })), why: /chat/u },
          { bytes: limits(JSON.stringify({ ...DEFAULT_LIMITS, DATA_DIR: "/elsewhere" })), why: /DATA_DIR/u },
          { bytes: limits(readable), refuse: (call: string) => call === `read ${LIMITS}`, why: /EIO/u },
        ]) {
          const other = new MemoryBackend();
          other.files.set(LIMITS, bytes);
          other.refuse = refuse ?? null;
          const warned: string[] = [];
          const warn = console.warn;
          console.warn = (...args: unknown[]) =>
            void warned.push(args.map((arg) => `${JSON.stringify(arg)} ${(arg as Error)?.message ?? ""}`).join(" "));
          const phone = await startPhone(other, { LOG_LEVEL: "warn" }).finally(() => (console.warn = warn));
          try {
            assert.deepEqual(await limitsOf(phone.core), DEFAULT_LIMITS);
            const line = warned.find((text) => text.includes("Ignoring invalid saved request timeout settings"));
            assert.match(line ?? `no such line in: ${warned.join("\n")}`, why);
          } finally {
            await phone.core.close();
          }
        }
      },
    },
    {
      name: "a profile import and a data clear leave a phone its own time limits, switches and permissions",
      run: async () => {
        const other = new MemoryBackend();
        let phone = await startPhone(other);
        try {
          const own = { ...DEFAULT_LIMITS, chat: 900 };
          // The profile comes from the phone above, which has limits of its own.
          const importProfile = async () => {
            const form = new FormData();
            form.append("file", new Blob([new Uint8Array(made.profile!)], { type: "application/zip" }), "profile.zip");
            const imported = await ask(phone.core, "POST", "/api/backup/import-profile", form);
            assert.equal(imported.status, 200, imported.text);
            assert.equal((await ask(phone.core, "GET", `/api/characters/${made.characterId}`)).status, 200);
          };
          await importProfile();
          assert.deepEqual(await limitsOf(phone.core), DEFAULT_LIMITS);
          assert.equal(limitsStored(other), undefined);
          assert.equal(stored(other, PERMISSIONS), undefined);
          assert.equal((await ask(phone.core, "PUT", LIMITS_ROUTE, own)).status, 200);
          assert.equal((await ask(phone.core, "PUT", SWITCHES_ROUTE, BOTH_OFF)).status, 200);
          await allowModel(phone.core);
          await importProfile();
          assert.deepEqual(limitsStored(other), own);
          const cleared = await ask(phone.core, "POST", "/api/admin/clear-all", { confirm: true });
          assert.equal(cleared.status, 200, cleared.text);
          assert.equal((await ask(phone.core, "GET", `/api/characters/${made.characterId}`)).status, 404);
          assert.deepEqual(limitsStored(other), own);
          assert.deepEqual(stored(other, PERMISSIONS), { [MODEL.host]: true });
          await phone.core.close();
          phone = await startPhone(other);
          assert.deepEqual(await limitsOf(phone.core), own);
          assert.deepEqual(await switchesOf(phone.core), REQUESTS_OFF);
        } finally {
          await phone.core.close();
        }
      },
    },
    {
      name: "with 200 MiB in the data folder, a backup download is built and read back holding a few parts at most",
      run: async () => {
        await started!.core.close();
        started = undefined;
        const SIZE = 200 * MiB;
        const big = new Uint8Array(SIZE);
        for (let at = 0; at < SIZE; at += 4096) big[at] = (at >> 12) & 255;
        backend.files.set("gallery/large.bin", big);
        // Kept where the cases' end closes it, should an assertion fail.
        started = await startPhone(backend);
        const phone = started;
        // What the page held, counted as bytes in less bytes out: while the archive is built, the data files' parts
        // storage handed over less the archive's parts storage took; while it is read back, the archive's parts storage
        // handed over less what the reader took.
        const count = { dataOut: 0, taken: 0, archiveOut: 0, readerTook: 0 };
        const held = { building: 0, readingBack: 0 };
        // The download, built in the temporary folder beside the files it builds the profile from.
        const inArchive = (path: string) => path.startsWith(`${TEMPORARY}/`) && path.endsWith(".zip");
        const readPart = backend.readPart.bind(backend);
        const writePart = backend.writePart.bind(backend);
        const read = backend.read.bind(backend);
        backend.readPart = async (path, position, length) => {
          const bytes = await readPart(path, position, length);
          if (inArchive(path)) {
            count.archiveOut += bytes.byteLength;
            held.readingBack = Math.max(held.readingBack, count.archiveOut - count.readerTook);
          } else {
            count.dataOut += bytes.byteLength;
            held.building = Math.max(held.building, count.dataOut - count.taken);
          }
          return bytes;
        };
        backend.read = async (path) => {
          const bytes = await read(path);
          if (bytes.byteLength > PART_BYTES) throw new Error(`${path} was read whole`);
          return bytes;
        };
        backend.writePart = async (path, position, bytes) => {
          await writePart(path, position, bytes);
          if (inArchive(path)) count.taken += bytes.byteLength;
        };
        let started_ = performance.now();
        const response = await phone.core.handle(
          new Request("http://localhost/api/backup/download", { method: "POST" }),
        );
        assert.equal(response.status, 200);
        const builtMs = Math.round(performance.now() - started_);
        assert.ok(count.dataOut >= SIZE, "the large file was read in parts");
        // Read back: the reader takes each piece as it comes.
        started_ = performance.now();
        const pieces: Uint8Array[] = [];
        const reader = response.body!.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          held.readingBack = Math.max(held.readingBack, count.archiveOut - count.readerTook);
          count.readerTook += value.byteLength;
          pieces.push(value);
        }
        const readBackMs = Math.round(performance.now() - started_);
        backend.readPart = readPart;
        backend.writePart = writePart;
        backend.read = read;
        assert.equal(count.archiveOut, count.readerTook, "the archive was read once, as the reader took it");
        console.log(
          `# 200 MiB backup download: built in ${builtMs} ms holding at most ${held.building} bytes, ` +
            `read back in ${readBackMs} ms holding at most ${held.readingBack} bytes`,
        );
        assert.ok(held.building <= 4 * PART_BYTES, `building held ${held.building} bytes`);
        assert.ok(held.readingBack <= 4 * PART_BYTES, `reading back held ${held.readingBack} bytes`);
        const archive = Buffer.concat(pieces);
        pieces.length = 0;
        const entry = openZipArchive(archive)
          .getEntries()
          .find((item: Any) => item.entryName.endsWith("/gallery/large.bin"));
        assert.ok(entry, "the archive holds the large file");
        assert.equal(sha(entry.read(SIZE + 1)), sha(big));
        await phone.core.close();
        started = undefined;
        backend.files.delete("gallery/large.bin");
      },
    },
  ]);
} finally {
  await started?.core.close().catch(() => undefined);
}
