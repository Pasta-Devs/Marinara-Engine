// Profile import, the safety copy before it and a package's stored files in the phone build (#11270). Three platform
// modules run there unchanged now: package-file-store.ts, profile-import-staging.ts and backup/safety-copy-files.ts.
// The whole core runs as the phone app gets it (scripts/build-web-core.mjs), over an in-memory store for the phone's
// files (fixtures/device-files-backend.ts), and each feature is compared with the same feature on Node:
// - the three modules are on platform-web/runs-unchanged.txt, none is left out, and no module is on both lists;
// - adoptLegacyFolder is reached only through a package's server code: on Node a start copies the package's old
//   folder, on the phone the same start runs no package code and copies nothing;
// - a profile exported on Node, holding every kind of file an archive carries and a package's files with its copy
//   record, imports on the phone as on Node, file for file, and the core answers for what it brought;
// - the safety copy the import made is there, holds every file from before, is offered for Undo and opens on Node;
// - the phone's own profile export, holding a package's files, imports on Node, and a full backup on the phone holds
//   them too;
// - an import that storage refuses in the middle, and one that fills storage, leave the data folder as it was, as on
//   Node, and the temporary folders empty;
// - a 200 MiB profile is exported and imported with the most bytes the page held asserted;
// - on the phone, utimes and link answer as Node does where a file system cannot set times or link;
// - adoptLegacyFolder over the phone's files, for a first copy and for a merge after an import: it copies and checks
//   every file as on Node, but with the time of the copy, never replaces a file written meanwhile, keeps its copies when
//   storage refused the finished record but made it, and starts again without loss after a stop before any of its changes.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import {
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import fsPromises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { constants as osConstants, tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { crc32, deflateSync } from "node:zlib";
import { buildWebCore, LEFT_OUT_OF_PHONE_BUILD, SHIPPED_FOLDER, writeShippedFiles } from "../../build-web-core.mjs";
import { bundleWithSwitch, modulesRunningUnchanged, PLATFORM } from "../../web-core-switch.mjs";
import { openZipArchive } from "../../../packages/server/src/lib/zip-reader.ts";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { loadPhoneBundle } from "../fixtures/phone-bundle.ts";

type Any = any;
type Entry = typeof import("../../../packages/server/src/core-entry.ts");
type Core = Awaited<ReturnType<Entry["startCore"]>>;
type Answer = { status: number; bytes: Buffer; text: string; json: Any };
/** Files by "/" path with their contentOf(), and folders. */
type Tree = { files: Map<string, string>; folders: Set<string> };

const root = fileURLToPath(new URL("../../../", import.meta.url));
const scratch = realpathSync(mkdtempSync(join(tmpdir(), "web-core-profile-import-")));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
const nodeData = join(scratch, "node-data");
const nodeTemporary = join(scratch, "node-temporary");
mkdirSync(nodeData, { recursive: true });
mkdirSync(nodeTemporary, { recursive: true });
process.env.DATA_DIR = nodeData;
// The store goes in the data folder, as on the phone (the regression runner points it elsewhere).
delete process.env.FILE_STORAGE_DIR;
delete process.env.MARINARA_FILE_STORAGE_DIR;
// Node's temporary folder is this file's own, so a case can see it empty.
process.env.TMPDIR = nodeTemporary;
process.env.TMP = nodeTemporary;
process.env.TEMP = nodeTemporary;
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";
process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";

const PHONE_DATA = "/packages/server/data";
const SETTINGS = { LOG_LEVEL: "silent" };
const TEMPORARY = ".phone-temporary";
const MiB = 1024 * 1024;
/** The most bytes one storage call carries (device-files.ts's PART_BYTES). */
const PART_BYTES = MiB;
const MODULES = ["package-file-store.ts", "profile-import-staging.ts", "backup/safety-copy-files.ts"];
const SAFETY_COPY = /^backups\/marinara-before-import-[^/]+\.zip$/u;

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
/** A small grey PNG, which the core's image checks read as one; `seed` changes its pixels. */
function png(seed = 0x80) {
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
  const rows = Buffer.alloc((width * 3 + 1) * height, seed);
  for (let row = 0; row < height; row += 1) rows[row * (width * 3 + 1)] = 0;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const PNG = png();
const RAINY_INN = { prompt: "An inn.", weather: "rain", time: "night" };
const LOFT = { prompt: "A loft.", weather: "" };
const PNG_URL = `data:image/png;base64,${PNG.toString("base64")}`;
/** The start of an MP4 file, which the core's video check reads as one. */
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom", "latin1"), Buffer.alloc(500, 7)]);

// ── Data folders as trees ──

/**
 * What a start keeps of the message files for the next one. It is written five seconds after a start, so a slow case has
 * it and a quick one does not, and no profile holds it: the trees leave it out.
 */
const isKeptIndex = (path: string) => path.startsWith(`storage/${MESSAGE_INDEX_CACHE_FILENAME}`);

/** The files and folders under `dir` on this computer's disk, links left out: the phone's storage holds none. */
function treeOnDisk(dir: string): Tree {
  const tree: Tree = { files: new Map(), folders: new Set() };
  const walk = (folder: string, prefix: string) => {
    for (const name of readdirSync(folder)) {
      const path = prefix ? `${prefix}/${name}` : name;
      const absolute = join(folder, name);
      const entry = lstatSync(absolute);
      if (entry.isDirectory()) {
        tree.folders.add(path);
        walk(absolute, path);
      } else if (entry.isFile() && !isKeptIndex(path)) {
        tree.files.set(path, contentOf(path, readFileSync(absolute)));
      }
    }
  };
  walk(dir, "");
  return tree;
}

/** The phone's data folder as a tree, its temporary folder left out. */
function treeOnPhone(backend: MemoryBackend): Tree {
  const kept = (path: string) => path !== TEMPORARY && !path.startsWith(`${TEMPORARY}/`) && !isKeptIndex(path);
  return {
    files: new Map(
      [...backend.files].filter(([path]) => kept(path)).map(([path, bytes]) => [path, contentOf(path, bytes)]),
    ),
    folders: new Set([...backend.folders].filter(kept)),
  };
}

/** A file's sha256, or for a file comparable() reads, that of what it compares. */
function contentOf(path: string, bytes: Uint8Array): string {
  const value = comparable(path, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  return typeof value === "string" ? value : sha(Buffer.from(JSON.stringify(value)));
}

/** A copy of the folder `dir` as the app's storage, links left out. */
function storageOf(dir: string): MemoryBackend {
  const storage = new MemoryBackend();
  const walk = (folder: string, prefix: string) => {
    for (const name of readdirSync(folder)) {
      const path = prefix ? `${prefix}/${name}` : name;
      const absolute = join(folder, name);
      const entry = lstatSync(absolute);
      if (entry.isDirectory()) {
        storage.folders.add(path);
        walk(absolute, path);
      } else if (entry.isFile()) {
        storage.files.set(path, new Uint8Array(readFileSync(absolute)));
        storage.times.set(path, entry.mtimeMs);
      }
    }
  };
  walk(dir, "");
  return storage;
}

/** What changed from `before` to `after`: paths added, removed and changed, and folders added and removed. */
function changes(before: Tree, after: Tree) {
  const sorted = (paths: Iterable<string>) => [...paths].sort();
  return {
    added: sorted([...after.files.keys()].filter((path) => !before.files.has(path))),
    removed: sorted([...before.files.keys()].filter((path) => !after.files.has(path))),
    changed: sorted(
      [...after.files.keys()].filter(
        (path) => before.files.has(path) && before.files.get(path) !== after.files.get(path),
      ),
    ),
    foldersAdded: sorted([...after.folders].filter((path) => !before.folders.has(path))),
    foldersRemoved: sorted([...before.folders].filter((path) => !after.folders.has(path))),
  };
}

// ── Node ──

const { buildApp } = await import("../../../packages/server/src/app.ts");
const { capabilityModuleRuntime } =
  await import("../../../packages/server/src/services/capability-packages/capability-module-runtime.service.ts");
const { readProfileZipArchive } = await import("../../../packages/server/src/platform/backup/stored-zip.ts");
const { readProfileImportArchive } = await import("../../../packages/server/src/platform/backup/profile-archive.ts");
const { BACKUP_FOLDERS } = await import("../../../packages/server/src/platform/data-layout.ts");
const { MESSAGE_INDEX_CACHE_FILENAME } = await import("../../../packages/server/src/platform/message-index-cache.ts");
const { PROFILE_ASSET_DIRS } = await import("../../../packages/server/src/services/backup/profile-archive-rules.ts");
type App = Awaited<ReturnType<typeof buildApp>>;
let nodeApp: App | undefined;

async function startNode(): Promise<App> {
  const app = await buildApp();
  await app.ready();
  nodeApp = app;
  return app;
}
async function stopNode() {
  await nodeApp?.close();
  nodeApp = undefined;
}

/** A multipart body with one file part, as a browser sends an upload. */
function multipart(file: { name: string; type: string; bytes: Uint8Array }, fields: Record<string, string> = {}) {
  const boundary = `----profile${Math.random().toString(16).slice(2)}`;
  const parts: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\n` +
        `Content-Type: ${file.type}\r\n\r\n`,
    ),
    Buffer.from(file.bytes),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  );
  return { payload: Buffer.concat(parts), headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}

function parsed(bytes: Buffer): Answer {
  let json: Any;
  try {
    json = JSON.parse(bytes.toString("utf8"));
  } catch {
    json = undefined;
  }
  return { status: 0, bytes, text: bytes.toString("utf8", 0, 2000), json };
}

async function askNode(method: string, url: string, body?: unknown, headers?: Record<string, string>) {
  const response = await nodeApp!.inject({ method: method as never, url, payload: body as never, headers });
  return { ...parsed(response.rawPayload), status: response.statusCode };
}

// ── The phone ──

// The bundle as the app gets it, with one more plugin: the package file store's opening, which only a package's
// server code calls (services/capability-packages/capability-package-files.ts), is counted, and the modules that import
// that file are recorded.
// regression-layout: source-path the bundle counts calls into this module; no source is read as text.
const storeFile = join(root, "packages/server/src/platform/package-file-store.ts");
const packageFilesImporters = new Set<string>();
const watchPackageCode = {
  name: "watch-package-code",
  setup(build: Any) {
    build.onResolve({ filter: /capability-package-files\.js$/ }, (args: Any) => {
      packageFilesImporters.add(relative(realpathSync(root), args.importer).split("\\").join("/"));
      return undefined;
    });
    build.onResolve({ filter: /package-file-store\.js$/ }, (args: Any) =>
      args.importer.endsWith("capability-package-files.ts")
        ? { path: "counted-store", namespace: "counted" }
        : undefined,
    );
    build.onLoad({ filter: /.*/, namespace: "counted" }, () => ({
      contents: [
        `import * as store from ${JSON.stringify(storeFile)};`,
        `export * from ${JSON.stringify(storeFile)};`,
        "export function openPackageFileStore(...args) {",
        "  globalThis.__packageStoresOpened = (globalThis.__packageStoresOpened ?? 0) + 1;",
        "  return store.openPackageFileStore(...args);",
        "}",
      ].join("\n"),
      resolveDir: root,
      loader: "js",
    }));
  },
};
// Minified, as the app gets it.
const built = await buildWebCore({ root, minify: true, plugins: [watchPackageCode] }).catch((error: Error) => error);
const appFiles = {
  manifest: await writeShippedFiles({ root, out: scratch }),
  read: async (path: string) =>
    new Uint8Array(await fsPromises.readFile(join(scratch, SHIPPED_FOLDER, ...path.split("/")))),
};
function loadBundle(): Promise<Entry> {
  if (built instanceof Error) throw new Error(`The phone build did not bundle: ${built.message}`);
  return loadPhoneBundle<Entry>(built.text);
}

/** The app's HTTP: no internet. */
const noInternet = {
  async resolve(hostname: string) {
    throw Object.assign(new Error(`getaddrinfo EAI_AGAIN ${hostname}`), { code: "EAI_AGAIN" });
  },
  async request(request: Any) {
    throw Object.assign(new Error(`connect ENETUNREACH ${new URL(request.url).host}`), { code: "ENETUNREACH" });
  },
};

type Phone = { entry: Entry; core: Core; backend: MemoryBackend };
let phone: Phone | undefined;
/**
 * Starts the phone build on `backend`, after stopping the one running. Each start loads a copy of the bundle, which
 * Node keeps until the process ends (about 100 MB of heap each under tsx), so the cases share starts and look at the
 * phone's data after core.flush() rather than after a restart.
 */
async function startPhone(backend: MemoryBackend): Promise<Phone> {
  await stopPhone();
  const entry = await loadBundle();
  entry.provideHostSettings(SETTINGS);
  entry.provideHostHttp(noInternet);
  entry.provideShippedFiles(appFiles);
  await entry.openDeviceFiles(backend, PHONE_DATA);
  const core = await entry.startCore();
  phone = { entry, core, backend };
  return phone;
}
async function stopPhone() {
  if (!phone) return;
  await phone.core.close();
  await phone.entry.flushDeviceFiles();
  phone = undefined;
}

async function askPhone(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const json = body !== undefined && !(body instanceof FormData) && !Buffer.isBuffer(body) && typeof body !== "string";
  const response = await phone!.core.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: json ? { "content-type": "application/json", ...headers } : headers,
      body: body === undefined ? undefined : json ? JSON.stringify(body) : (body as BodyInit),
    }),
  );
  return { ...parsed(Buffer.from(await response.arrayBuffer())), status: response.status };
}

// ── What both sides do ──

type Imported = Answer & { event: string; preview: Any };
/**
 * Imports `archive` on Node or the phone as Settings' Import Profile does (SettingsPanel.tsx): a preview of the
 * uploaded file, then the import of that preview with its progress streamed. `json` is the last event's data and
 * `event` its type: done or error.
 */
async function importOn(side: "node" | "phone", archive: Uint8Array): Promise<Imported> {
  const ask = side === "node" ? askNode : askPhone;
  const { payload, headers } = multipart({ name: "profile.zip", type: "application/zip", bytes: archive });
  const preview = await ask("POST", "/api/backup/import-profile?preview=true", payload, {
    ...headers,
    accept: "application/json",
  });
  assert.equal(preview.status, 200, `${side}'s preview: ${preview.text}`);
  assert.equal(typeof preview.json.previewToken, "string", preview.text);
  const streamed = await ask("POST", "/api/backup/import-profile", undefined, {
    accept: "text/event-stream",
    "x-profile-preview-token": preview.json.previewToken,
  });
  const { previewToken: _, ...shown } = preview.json;
  return { ...lastEvent(streamed), preview: shown };
}

/** A streamed import's answer with its last event: its data as `json` and its type, done or error, as `event`. */
function lastEvent(streamed: Answer): Answer & { event: string } {
  assert.equal(streamed.status, 200, streamed.text);
  const events = streamed.bytes
    .toString("utf8")
    .split("\n\n")
    .filter((block) => block.startsWith("data: "))
    .map((block) => JSON.parse(block.slice("data: ".length)));
  const last = events.at(-1);
  return { ...streamed, json: last?.data, event: last?.type };
}

/** The files of a profile ZIP by their path in the data folder, with their contentOf(): every entry but its tables. */
function profileFiles(archive: Uint8Array): Map<string, string> {
  const files = new Map<string, string>();
  for (const entry of openZipArchive(Buffer.from(archive)).getEntries() as Any[]) {
    const name = entry.entryName as string;
    if (entry.isDirectory || name === "marinara-profile.json" || name.startsWith("profile-tables/")) continue;
    files.set(name, contentOf(name, entry.read(entry.size)));
  }
  return files;
}

// The package that copies its old folder: Slurp 2's media, in a folder of the gallery it may adopt
// (ENGINE_FOLDERS_PACKAGES_USED). Its server code copies the folder when it starts.
const SLURP_SOURCE = [
  "export async function activate(context) {",
  '  await context.api.files.adoptLegacyFolder("gallery/slurp2-media", { into: "media" });',
  "  return () => {};",
  "}",
  "",
].join("\n");
function installSlurp(dataDir: string) {
  const manifest = {
    schemaVersion: 2,
    id: "slurp2",
    name: "Slurp 2 (test)",
    version: "1.0.0",
    description: "A package that copies its old folder when it starts.",
    engine: { min: "2.3.0", maxExclusive: "3.0.0" },
    kind: ["agent"],
    entrypoints: { server: "server.mjs" },
    files: [{ path: "server.mjs", sha256: sha(Buffer.from(SLURP_SOURCE)), bytes: Buffer.byteLength(SLURP_SOURCE) }],
    permissions: ["storage"],
    capabilityApi: { major: 1, minor: 866 },
    builtAgainst: { engineVersion: "2.5.4", engineCommit: "a".repeat(40) },
    legacyDataFolders: ["gallery/slurp2-media"],
  };
  const version = join(dataDir, "capability-packages", "versions", "slurp2", "1.0.0");
  mkdirSync(version, { recursive: true });
  writeFileSync(join(version, "server.mjs"), SLURP_SOURCE);
  writeFileSync(join(version, "manifest.json"), JSON.stringify(manifest));
  writeFileSync(
    join(dataDir, "capability-packages", "installed.json"),
    JSON.stringify({
      schemaVersion: 1,
      packages: [
        {
          id: "slurp2",
          version: "1.0.0",
          manifest,
          installedAt: new Date().toISOString(),
          status: "active",
          readiness: "ready",
          error: null,
          legacy: false,
        },
      ],
    }),
  );
}

const made: Record<string, string> = {};
/** The phone's storage, from its import of Node's profile on. */
let phoneBackend: MemoryBackend | undefined;
/** The phone's data folder before that import, and its files' bytes. */
let phoneBefore: Tree | undefined;
let phoneBeforeFiles: Map<string, Uint8Array> | undefined;
/** The profile Node exported before the package copied its folder. */
let profileFromNode: Buffer;
/** Node's data folder after its seed and the package's copy, before any import. */
const beforeImport = join(scratch, "before-import");

const readOnDisk = (path: string) => readFileSync(join(nodeData, ...path.split("/")));
const readOnPhone = (backend: MemoryBackend, path: string) => Buffer.from(backend.files.get(path)!).toString("utf8");

/** The entries of a ZIP by name, with their bytes. */
function zipFiles(archive: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  for (const entry of openZipArchive(archive).getEntries() as Any[]) {
    if (!entry.isDirectory) files.set(entry.entryName, entry.read(entry.size));
  }
  return files;
}

/** A tree with the safety copy's name, which holds the time it was saved, taken out. */
const COPY = "backups/<safety copy>";
function named(tree: Tree): Tree {
  return {
    files: new Map([...tree.files].map(([path, hash]) => [SAFETY_COPY.test(path) ? COPY : path, hash])),
    folders: tree.folders,
  };
}

/**
 * What a file holds once what tells two runs apart is taken out: when the store saved its manifest and when the game
 * assets were listed, the safety copy's name and time in the Undo record, when a safety copy's profile was made, and a
 * package's readiness, which only a start that runs its server code sets to ready (the phone leaves it pending). Any
 * other file is its sha256.
 */
function comparable(path: string, bytes: Buffer): unknown {
  // The copy of the manifest from before the store's last save: the phone saves once more than Node after an import.
  if (path === "storage/manifest.json.bak") return "the manifest before the last save";
  if (path === "storage/manifest.json") {
    const { savedAt: _, ...manifest } = JSON.parse(bytes.toString("utf8"));
    return manifest;
  }
  if (path === "game-assets/manifest.json") {
    const { scannedAt: _, ...manifest } = JSON.parse(bytes.toString("utf8"));
    return manifest;
  }
  if (/^storage\/tables\/app_settings\/profile%5Fimport%5Fundo\.json(\.bak)?$/u.test(path)) {
    const text = bytes.toString("utf8").replace(/marinara-before-import-[^\\"]+\.zip/gu, "<safety copy>");
    return JSON.parse(text, (key, value) => (key === "updatedAt" ? undefined : value));
  }
  // A safety copy's own profile: when it was made.
  if (path === "marinara-profile.json") {
    const { exportedAt: _, ...profile } = JSON.parse(bytes.toString("utf8"));
    return profile;
  }
  if (path === "capability-packages/installed.json") {
    const registry = JSON.parse(bytes.toString("utf8"));
    return { ...registry, packages: registry.packages.map(({ readiness: _, ...item }: Any) => item) };
  }
  return sha(bytes);
}

/** Node's and the phone's data folders hold the same folders and files, each the same but for comparable(). */
function assertSameDataFolders(node: Tree, phone: Tree, backend: MemoryBackend, when: string) {
  const [onNode, onPhone] = [named(node), named(phone)];
  assert.deepEqual([...onPhone.folders].sort(), [...onNode.folders].sort(), `${when}: the folders`);
  assert.deepEqual([...onPhone.files.keys()].sort(), [...onNode.files.keys()].sort(), `${when}: the files`);
  for (const [path, hash] of onNode.files) {
    // The safety copies are compared entry by entry below.
    if (path === COPY || onPhone.files.get(path) === hash) continue;
    assert.deepEqual(
      comparable(path, Buffer.from(backend.files.get(path)!)),
      comparable(path, readOnDisk(path)),
      `${when}: ${path}`,
    );
  }
}

/**
 * No staging folder in the phone's data folder or Node's, and both temporary folders empty. The import route removes
 * the uploaded file once the import has finished, after its streamed reply has ended, so this waits up to 10 s for that.
 */
async function assertNothingLeftOver(backend: MemoryBackend) {
  const onPhone = () => [...backend.files.keys(), ...backend.folders];
  const leftOver = () => ({
    phoneStaging: onPhone().filter((path) => path.startsWith(".profile-import-")),
    nodeStaging: readdirSync(nodeData).filter((name) => name.startsWith(".profile-import-")),
    phoneTemporary: onPhone().filter((path) => path.startsWith(`${TEMPORARY}/`)),
    nodeTemporary: readdirSync(nodeTemporary),
  });
  for (let waited = 0; waited < 10_000 && Object.values(leftOver()).some((paths) => paths.length > 0); waited += 50) {
    await delay(50);
  }
  assert.deepEqual(
    leftOver(),
    { phoneStaging: [], nodeStaging: [], phoneTemporary: [], nodeTemporary: [] },
    "no staging folder, and both temporary folders empty",
  );
}

/** The core's answers for what the import brings, by route: JSON as parsed, a file as its sha256. */
async function answersFor(ask: (method: string, path: string) => Promise<Answer>) {
  const character = await ask("GET", `/api/characters/${made.characterId}`);
  const routes = [
    `/api/characters/${made.characterId}`,
    character.json.avatarPath as string,
    `/api/sprites/${made.characterId}`,
    `/api/sprites/${made.characterId}/catalog`,
    "/api/lorebooks/",
    "/api/app-settings/ui",
    made.pictureUrl!,
    made.videoUrl!,
    made.mariUrl!,
    made.mariUrlHere!,
    "/api/backgrounds/",
    "/api/backgrounds/weather-mask/inn--wx-rain.png",
    "/api/knowledge-sources/",
  ];
  const answers: Record<string, { status: number; body: unknown }> = {};
  for (const route of routes) {
    const answer = await ask("GET", route);
    assert.equal(answer.status, 200, `${route}: ${answer.text}`);
    // When the import wrote a file on each side: a background's createdAt, and a sprite address's ?v=.
    const timeless = (key: string, value: unknown) =>
      route === "/api/backgrounds/" && key === "createdAt"
        ? undefined
        : typeof value === "string"
          ? value.replace(/\?v=\d+$/u, "?v=<file time>")
          : value;
    const body = answer.json === undefined ? undefined : JSON.parse(answer.bytes.toString("utf8"), timeless);
    answers[route] = { status: answer.status, body: body ?? sha(answer.bytes) };
  }
  return answers;
}

/** A staged file of a profile import on Node. */
const isStaged = (path: unknown) =>
  String(path).includes(`${sep}.profile-import-`) && String(path).includes(`${sep}staged${sep}`);
/** Node's error for `code` from `syscall`, as libuv words it on Linux. */
function errnoError(code: string, description: string, syscall: string, path: string, dest?: string) {
  const errno = -(osConstants.errno as Record<string, number>)[code]!;
  const target = dest === undefined ? ` '${path}'` : ` '${path}' -> '${dest}'`;
  return Object.assign(new Error(`${code}: ${description}, ${syscall}${target}`), {
    errno,
    code,
    syscall,
    path,
    ...(dest === undefined ? {} : { dest }),
  });
}

/**
 * Imports Node's profile on Node and on the phone, each from where the cases above left it, while `onPhone` and
 * `onNode` make storage fail part-way; `onNode` returns what puts Node's calls back. Both must answer the same error and
 * leave the data folder as it was, the core answering as before, with nothing left in the temporary folders. Each
 * picture the profile holds is drawn over first on both sides, so a file the import put in place and did not put back
 * shows as a change.
 */
let drawnOver = false;
async function importFailing(name: string, onPhone: (backend: MemoryBackend) => void, onNode: () => () => void) {
  const characterRoute = `/api/characters/${made.characterId}`;
  const backend = phoneBackend!;
  if (!drawnOver) {
    // With the phone stopped: its file layer knows each file's size.
    await stopPhone();
    for (const path of profileFiles(profileFromNode).keys()) {
      if (!path.endsWith(".png")) continue;
      const onDisk = join(nodeData, ...path.split("/"));
      if (lstatSync(onDisk, { throwIfNoEntry: false })?.isFile()) writeFileSync(onDisk, png(0xee));
      if (backend.files.has(path)) backend.files.set(path, new Uint8Array(png(0xee)));
    }
    drawnOver = true;
  }
  await startNode();
  await stopNode();
  const nodeBefore = treeOnDisk(nodeData);
  await startNode();
  const nodeAnswerBefore = await askNode("GET", characterRoute);
  const restore = onNode();
  let nodeImport: Imported;
  try {
    nodeImport = await importOn("node", profileFromNode);
  } finally {
    restore();
  }
  const nodeAnswerAfter = await askNode("GET", characterRoute);
  await stopNode();
  const nodeChanges = changes(nodeBefore, treeOnDisk(nodeData));

  if (!phone) await startPhone(backend);
  await phone!.core.flush();
  const phoneBefore_ = treeOnPhone(backend);
  const phoneAnswerBefore = await askPhone("GET", characterRoute);
  onPhone(backend);
  let phoneImport: Imported;
  try {
    phoneImport = await importOn("phone", profileFromNode);
  } finally {
    backend.refuse = null;
    backend.refuseWrite = null;
  }
  const phoneAnswerAfter = await askPhone("GET", characterRoute);
  await phone!.core.flush();
  const phoneChanges = changes(phoneBefore_, treeOnPhone(backend));

  assert.equal(nodeImport.event, "error", `Node's import failed: ${nodeImport.text}`);
  assert.equal(phoneImport.event, "error", `the phone's import failed: ${phoneImport.text}`);
  assert.equal(phoneImport.json.error, nodeImport.json.error);
  assert.deepEqual(phoneImport.preview, nodeImport.preview, "the preview");
  // The messages name the error each side's storage gave.
  console.log(`# ${name}: Node said "${nodeImport.json.message}"; the phone said "${phoneImport.json.message}"`);
  const nothing = { added: [], removed: [], changed: [], foldersAdded: [], foldersRemoved: [] };
  assert.deepEqual(nodeChanges, nothing, "Node's data folder is as it was");
  assert.deepEqual(phoneChanges, nothing, "the phone's data folder is as it was");
  assert.deepEqual(nodeAnswerAfter.json, nodeAnswerBefore.json);
  assert.deepEqual(phoneAnswerAfter.json, phoneAnswerBefore.json);
  await assertNothingLeftOver(backend);
}

/** The list of Professor Mari's pictures, which an import joins with the one here instead of moving it into place. */
const MARI_LIST = "gallery/mari-images/manifest.json";
/** What the Engine records about the background library's pictures, which an import joins in the same way (#11460). */
const SCENES = "backgrounds/scenes.json";
const GALLERY_LINKS = "backgrounds/gallery-links.json";
const MASKS = "backgrounds/weather-masks/masks.json";
const JOINED = [SCENES, GALLERY_LINKS, MASKS, MARI_LIST];
/** How many files Node's profile holds: an import of it moves each but the joined ones into place. */
let assetsInProfile: number | undefined;
const assetCount = () =>
  (assetsInProfile ??= JSON.parse(zipFiles(profileFromNode).get("marinara-profile.json")!.toString("utf8")).data
    .fileStorage.files.length);

/** A call's value, or its error as a caller reads it, with `root` as <root> and "/" between names. */
async function outcome(run: () => unknown, root: string): Promise<Any> {
  // A restored file is staged under a random name.
  const clean = (text: string) =>
    text
      .split(root)
      .join("<root>")
      .split("\\")
      .join("/")
      .replace(/[0-9a-f]{12}\.tmp/gu, "<random>.tmp");
  try {
    const value = await run();
    return { value: value === undefined ? "undefined" : JSON.parse(clean(JSON.stringify(value))) };
  } catch (error) {
    const { code, syscall, errno, message } = error as NodeJS.ErrnoException;
    // Windows numbers errors its own way; the phone answers with Linux's numbers.
    return { code, ...(code === "EPERM" ? { errno } : {}), syscall, message: clean(message) };
  }
}

// The phone's file layer, its fs stand-in and the package file store, bundled on their own as the phone build bundles
// them, for the cases that call the store directly.
// regression-layout: source-path the bundle's entry names the modules it bundles; no source is read as text.
type Small = {
  deviceFiles: typeof import("../../../packages/server/src/platform-web/device-files.ts");
  fsp: typeof fsPromises;
  loadStore: () => Promise<typeof import("../../../packages/server/src/platform/package-file-store.ts")>;
};
let smallText: string | undefined;
/** A fresh copy of the small bundle: each opens the phone's files once. */
async function smallPhone(): Promise<Small> {
  smallText ??= await bundleSmallPhone();
  return loadPhoneBundle<Small>(smallText);
}
async function bundleSmallPhone(): Promise<string> {
  const handOver = {
    name: "host-hand-over",
    setup(build: Any) {
      build.onResolve({ filter: /^host-hand-over$/ }, () => ({ path: "host-hand-over", namespace: "host-hand-over" }));
      build.onLoad({ filter: /.*/, namespace: "host-hand-over" }, () => ({
        contents: [
          'import { provideHostSettings } from "./packages/server/src/platform-web/host-settings.ts";',
          'import { provideShippedFiles } from "./packages/server/src/platform-web/shipped-files.ts";',
          `provideHostSettings(${JSON.stringify({ DATA_DIR: "/data", LOG_LEVEL: "silent" })});`,
          "provideShippedFiles(globalThis.__shippedFiles);",
        ].join("\n"),
        resolveDir: root,
        loader: "js",
      }));
    },
  };
  const entry = [
    'import "host-hand-over";',
    'export * as deviceFiles from "./packages/server/src/platform-web/device-files.ts";',
    'export * as fsp from "node:fs/promises";',
    'export const loadStore = () => import("./packages/server/src/platform/package-file-store.ts");',
  ];
  const { result, found } = await bundleWithSwitch(
    {
      stdin: { contents: entry.join("\n"), resolveDir: root, sourcefile: "phone.ts", loader: "ts" },
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      logLevel: "silent",
      plugins: [handOver],
    },
    { root, mode: "build", leftOut: LEFT_OUT_OF_PHONE_BUILD },
  );
  assert.deepEqual(found.missing, []);
  (globalThis as Any).__shippedFiles = appFiles;
  return result.outputFiles[0]!.text;
}

/** A package's old folder, for the cases that call adoptLegacyFolder on the small phone. */
const OLD_FOLDER = {
  "gallery/slurp2-media/a.png": png(1),
  "gallery/slurp2-media/b.png": png(2),
  "gallery/slurp2-media/sub/c.png": png(3),
};
const RECORD = "package-data/slurp2/.marinara/legacy-folders.json";
const recorded = (records: object) => Buffer.from(JSON.stringify(records, null, 2));
/** The package has copied another folder before, and this one never. */
const FIRST_COPY: Record<string, Buffer> = {
  ...OLD_FOLDER,
  [RECORD]: recorded({ "old-media": { state: "done", into: "old", files: 0, bytes: 0, at: "x" } }),
};
/** An import brought the package's copy from another install: a.png is there, with other bytes, the rest is not. */
const RESTORED: Record<string, Buffer> = {
  ...OLD_FOLDER,
  "package-data/slurp2/media/a.png": png(9),
  [RECORD]: recorded({ "gallery/slurp2-media": { state: "restored", into: "media", abandoned: {} } }),
};

/** The app's storage holding `files`. */
function phoneStorage(files: Record<string, Buffer>): MemoryBackend {
  const backend = new MemoryBackend();
  for (const [path, bytes] of Object.entries(files)) {
    const parts = path.split("/");
    for (let depth = 1; depth < parts.length; depth += 1) backend.folders.add(parts.slice(0, depth).join("/"));
    backend.files.set(path, new Uint8Array(bytes));
  }
  return backend;
}

/** `backend` for an app that is stopped: after `stopAfter(changes)`, that many more are made and no later call ends. */
function stoppable(backend: MemoryBackend) {
  let stop!: () => void;
  const stopped = new Promise<void>((resolve) => (stop = resolve));
  const reads = new Set<PropertyKey>(["list", "read", "readPart", "sync"]);
  let left = Number.POSITIVE_INFINITY;
  const storage = new Proxy(backend, {
    get(target, name) {
      const member = Reflect.get(target, name);
      if (typeof member !== "function") return member;
      return (...args: unknown[]) => {
        if (reads.has(name) ? left >= 0 : left-- > 0) return member.apply(target, args);
        stop();
        return new Promise<never>(() => undefined);
      };
    },
  });
  return { storage, stopped, stopAfter: (changes: number) => void (left = changes) };
}

/** The most bytes the page may hold while a large file goes through an export or an import: a few storage parts. */
const HELD_BOUND = 4 * PART_BYTES;

try {
  await runNamedCases([
    {
      name: "the three modules run unchanged in the phone build, none is left out, and no module is on both lists",
      run: () => {
        if (built instanceof Error) throw built;
        assert.deepEqual(built.found.missing, []);
        const unchanged = new Set(modulesRunningUnchanged(root));
        const leftOut = Object.keys(LEFT_OUT_OF_PHONE_BUILD);
        assert.deepEqual(
          leftOut.filter((module) => unchanged.has(module)),
          [],
          "a module on both lists would be bundled as it is while the list says every use throws",
        );
        for (const module of MODULES) {
          assert.ok(unchanged.has(module), `${module} is on runs-unchanged.txt`);
          assert.ok(!leftOut.includes(module), `${module} is not left out`);
          assert.ok(
            built.found.unchanged.some((use: Any) => use.module === `${PLATFORM}${module}`),
            `the core reaches ${module} and bundles it as it is`,
          );
          assert.ok(
            !built.found.leftOut.some((use: Any) => use.module === `${PLATFORM}${module}`),
            `${module} is not bundled as a left-out module`,
          );
        }
      },
    },
    {
      name: "Node: a data folder with every kind of file a profile carries is exported, then a package copies its old folder",
      run: async () => {
        const app = await startNode();
        const made_ = async (method: string, url: string, body?: unknown) => {
          const answer = await askNode(method, url, body);
          assert.ok(answer.status < 300, `seed ${method} ${url}: ${answer.status} ${answer.text}`);
          return answer.json;
        };
        const upload = async (url: string, file: { name: string; type: string; bytes: Uint8Array }, fields = {}) => {
          const { payload, headers } = multipart(file, fields);
          const answer = await askNode("POST", url, payload, headers);
          assert.ok(answer.status < 300, `seed upload ${url}: ${answer.status} ${answer.text}`);
          return answer.json;
        };
        const character = await made_("POST", "/api/characters/", { data: { name: "Ada", description: "A guide." } });
        made.characterId = character.id;
        await made_("POST", `/api/characters/${made.characterId}/avatar`, { avatar: PNG_URL });
        const persona = await made_("POST", "/api/characters/personas", { name: "Me", description: "The reader." });
        made.personaId = persona.id;
        await made_("POST", `/api/characters/personas/${made.personaId}/avatar`, { avatar: PNG_URL });
        // Sprites in a folder: the character's catalog.
        await made_("POST", `/api/sprites/${made.characterId}/folders`, { name: "Moods" });
        const folders = await made_("GET", `/api/sprites/${made.characterId}/catalog`);
        const folderId = folders?.folders?.[0]?.id;
        await made_("POST", `/api/sprites/${made.characterId}`, { expression: "happy", image: PNG_URL, folderId });
        await made_("POST", `/api/sprites/${made.characterId}`, { expression: "full_neutral", image: PNG_URL });
        const lorebook = await made_("POST", "/api/lorebooks/", { name: "Weather", isGlobal: true });
        made.lorebookId = lorebook.id;
        await made_("POST", `/api/lorebooks/${made.lorebookId}/entries`, {
          name: "Rain",
          content: "It always rains.",
          keys: ["rain"],
        });
        await made_("POST", `/api/lorebooks/${made.lorebookId}/image`, { image: PNG_URL });
        await made_("POST", "/api/prompts/", { name: "Seeded preset" });
        const chat = await made_("POST", "/api/chats/", {
          name: "Seeded chat",
          mode: "roleplay",
          characterIds: [made.characterId],
          personaId: made.personaId,
        });
        made.chatId = chat.id;
        await made_("POST", `/api/chats/${made.chatId}/messages`, { role: "user", content: "Hello Ada" });
        await upload(`/api/gallery/${made.chatId}/upload`, { name: "scene.png", type: "image/png", bytes: PNG });
        const picture = await upload(`/api/characters/${made.characterId}/gallery/upload`, {
          name: "porch.png",
          type: "image/png",
          bytes: png(0x40),
        });
        made.pictureUrl = picture.url;
        const video = await upload(`/api/characters/${made.characterId}/gallery/videos/upload`, {
          name: "wave.mp4",
          type: "video/mp4",
          bytes: MP4,
        });
        made.videoUrl = video.url ?? video.filePath;
        await upload(`/api/characters/personas/${made.personaId}/gallery/upload`, {
          name: "me.png",
          type: "image/png",
          bytes: png(0x30),
        });
        await upload("/api/backgrounds/upload", { name: "forest.png", type: "image/png", bytes: png(0x20) });
        await upload(
          "/api/game-assets/upload",
          { name: "tavern.png", type: "image/png", bytes: png(0x10) },
          { category: "backgrounds", subcategory: "custom" },
        );
        await upload("/api/knowledge-sources/upload", {
          name: "notes.md",
          type: "text/markdown",
          bytes: Buffer.from("# Notes\n\nThe inn is old.\n"),
        });
        await upload(
          "/api/custom-emojis/upload",
          { name: "smile.png", type: "image/png", bytes: PNG },
          { name: "smile" },
        );
        await made_("PUT", "/api/app-settings/ui", { value: JSON.stringify({ theme: "seeded" }) });
        // A package's own files and its record of the old folder it copied (Quartermaster, Capability API 1.866), and
        // Slurp 2's old folder, which it has not copied yet.
        const write = (path: string, bytes: Uint8Array | string) => {
          mkdirSync(join(nodeData, ...path.split("/").slice(0, -1)), { recursive: true });
          writeFileSync(join(nodeData, ...path.split("/")), bytes);
        };
        write("gallery/quartermaster/q.png", png(0x50));
        write("package-data/quartermaster/q.png", png(0x50));
        write("package-data/quartermaster/notes/list.json", JSON.stringify({ items: ["rope"] }));
        write(
          "package-data/quartermaster/.marinara/legacy-folders.json",
          JSON.stringify(
            { "gallery/quartermaster": { state: "done", into: "", files: 1, bytes: png(0x50).byteLength, at: "x" } },
            null,
            2,
          ),
        );
        write("gallery/slurp2-media/m1.png", png(0x60));
        write("gallery/slurp2-media/m2.png", png(0x70));
        // Two pictures Professor Mari made, one before the export and one after it, each with its entry in her list.
        const mariPicture = (id: string, createdAt: string, seed: number) => {
          const filename = `mari-${id}.png`;
          const url = `/api/gallery/file/mari-images/${filename}`;
          rmSync(join(nodeData, "gallery/mari-images"), { recursive: true, force: true });
          write(`gallery/mari-images/${filename}`, png(seed));
          const entry = { id, filename, filePath: `mari-images/${filename}`, url, prompt: `A ${id} view.`, createdAt };
          write(MARI_LIST, JSON.stringify([entry], null, 2));
          return url;
        };
        made.mariUrl = mariPicture("first", "2026-12-01T10:00:00.000Z", 0x78);
        // A generated background with its weather version and window stencil, a version of the gallery picture, and the
        // three indexes that tell the Engine so.
        const galleryFile = decodeURIComponent(made.pictureUrl!.split("/").pop()!);
        const galleryStem = `gallery-${sha(Buffer.from(`characters/${made.characterId}/${galleryFile}`)).slice(0, 12)}`;
        made.galleryVersion = `${galleryStem}--wx-snow.png`;
        write("backgrounds/inn.png", png(0x21));
        write("backgrounds/inn--wx-rain.png", png(0x22));
        write(`backgrounds/${made.galleryVersion}`, png(0x23));
        write("backgrounds/weather-masks/inn-1.png", png(0x24));
        write(
          SCENES,
          JSON.stringify({ "inn.png": { prompt: "An inn.", weather: "" }, "inn--wx-rain.png": RAINY_INN }, null, 2),
        );
        write(GALLERY_LINKS, JSON.stringify({ [galleryStem]: made.pictureUrl }, null, 2));
        write(MASKS, JSON.stringify({ "inn.png": "inn-1.png" }, null, 2));
        const exported = await askNode("GET", "/api/backup/export-profile?format=zip");
        assert.equal(exported.status, 200, exported.text);
        profileFromNode = exported.bytes;
        const inProfile = profileFiles(profileFromNode);
        for (const path of [
          "gallery/slurp2-media/m1.png",
          "package-data/quartermaster/q.png",
          "package-data/quartermaster/.marinara/legacy-folders.json",
        ]) {
          assert.ok(inProfile.has(path), `the profile holds ${path}`);
        }

        // Slurp 2 is installed after the export, and its start copies the old folder into package-data/slurp2.
        installSlurp(nodeData);
        await capabilityModuleRuntime.activatePackage(app, "slurp2");
        const copy = treeOnDisk(join(nodeData, "package-data", "slurp2"));
        assert.deepEqual([...copy.files.keys()].sort(), [
          ".marinara/legacy-folders.json",
          "media/m1.png",
          "media/m2.png",
        ]);
        const record = JSON.parse(
          readFileSync(join(nodeData, "package-data/slurp2/.marinara/legacy-folders.json"), "utf8"),
        );
        assert.equal(record["gallery/slurp2-media"]?.state, "done", JSON.stringify(record));

        // What changed since the export, which the import puts back. Quartermaster's folder is gone, as when a
        // package's files were lost, so the import brings its files and its copy record back.
        await made_("PATCH", `/api/characters/${made.characterId}`, { data: { description: "Changed since." } });
        await made_("DELETE", `/api/lorebooks/${made.lorebookId}`);
        await made_("PUT", "/api/app-settings/ui", { value: JSON.stringify({ theme: "changed" }) });
        made.mariUrlHere = mariPicture("second", "2026-12-02T10:00:00.000Z", 0x7c);
        // Another inn since, without a version, and a loft: the indexes here are about those.
        for (const path of [
          "inn--wx-rain.png",
          made.galleryVersion!,
          "gallery-links.json",
          "weather-masks/inn-1.png",
        ]) {
          rmSync(join(nodeData, "backgrounds", path));
        }
        write("backgrounds/inn.png", png(0x25));
        write("backgrounds/loft.png", png(0x26));
        write(
          SCENES,
          JSON.stringify({ "inn.png": { prompt: "Another inn.", weather: "" }, "loft.png": LOFT }, null, 2),
        );
        write(MASKS, JSON.stringify({ "inn.png": "none", "loft.png": "none" }, null, 2));
        rmSync(join(nodeData, "package-data/slurp2/media/m2.png"));
        rmSync(join(nodeData, "package-data/quartermaster"), { recursive: true });
        await stopNode();
        cpSync(nodeData, beforeImport, { recursive: true, filter: (source) => !lstatSync(source).isSymbolicLink() });
      },
    },
    {
      name: "adoptLegacyFolder is reached only through a package's server code, so a start without it copies nothing",
      run: async () => {
        if (built instanceof Error) throw built;
        // Who can reach it in the bundle: the store's importers, and capability-package-files.ts's. Only
        // createCapabilityPackageFiles opens a store, only a package's activation (capability-module-runtime) calls
        // it, and it does so after it loads the package's server code through capability-runtime-snapshots, whose web
        // version refuses a package that has no phone server file. moved-package-folders.ts takes only
        // legacyDataFolderRefusal.
        const storeImporters = [
          ...new Set(
            built.found.unchanged
              .filter((use: Any) => use.module === `${PLATFORM}package-file-store.ts`)
              .map((use: Any) => use.importer),
          ),
        ].sort();
        assert.deepEqual(storeImporters, [
          "packages/server/src/platform/backup/safety-copy-files.ts",
          "packages/server/src/platform/profile-import-staging.ts",
          "packages/server/src/routes/backup.routes.ts",
          "packages/server/src/services/backup/moved-package-folders.ts",
          "packages/server/src/services/capability-packages/capability-package-files.ts",
        ]);
        assert.deepEqual([...packageFilesImporters].sort(), [
          "packages/server/src/services/backup/moved-package-folders.ts",
          "packages/server/src/services/capability-packages/capability-module-runtime.service.ts",
        ]);
        assert.ok(
          built.found.webVersions.some(
            (use: Any) =>
              use.importer ===
                "packages/server/src/services/capability-packages/capability-module-runtime.service.ts" &&
              use.webVersion === "packages/server/src/platform-web/capability-runtime-snapshots.ts",
          ),
          "the phone build loads package code through its web version",
        );

        // The data folder from before the import with Slurp 2 installed and its old folder not copied yet: on Node, the
        // package's start copied it (the case above).
        const backend = storageOf(beforeImport);
        for (const path of [...backend.files.keys(), ...backend.folders]) {
          if (path === "package-data/slurp2" || path.startsWith("package-data/slurp2/")) {
            backend.files.delete(path);
            backend.folders.delete(path);
          }
        }
        const before = treeOnPhone(backend);
        await startPhone(backend);
        const diagnostics = await askPhone("GET", "/api/admin/runtime-diagnostics");
        await stopPhone();
        const slurp = diagnostics.json?.capabilityPackages?.packages?.find((item: Any) => item.id === "slurp2");
        assert.equal(slurp?.state, "failed", diagnostics.text);
        assert.equal(
          slurp?.error,
          "Slurp 2 (test) has no phone version yet, so its server code is not available on this device.",
        );
        assert.equal((globalThis as Any).__packageStoresOpened, undefined, "no package file store was opened");
        // A start rewrites the store's manifest, the game assets' list and the package's readiness, and nothing else.
        const { changed, ...made_ } = changes(before, treeOnPhone(backend));
        assert.deepEqual(made_, { added: [], removed: [], foldersAdded: [], foldersRemoved: [] });
        assert.deepEqual(
          changed.filter((path) => path.startsWith("package-data/") || path.startsWith("gallery/")),
          [],
          "the package's old folder and its own folder are as they were",
        );
      },
    },
    {
      name: "a profile exported on Node imports on the phone as on Node, file for file, and the core answers for it",
      run: async () => {
        // Node, started once first, so that what a start writes is in `before`.
        await startNode();
        await stopNode();
        const nodeBefore = treeOnDisk(nodeData);
        await startNode();
        const onNode = await importOn("node", profileFromNode);
        const nodeAnswers = await answersFor(askNode);
        await stopNode();
        const nodeAfter = treeOnDisk(nodeData);

        // The phone, on a copy of the same folder.
        phoneBackend = storageOf(beforeImport);
        await startPhone(phoneBackend);
        await phone!.core.flush();
        phoneBefore = treeOnPhone(phoneBackend);
        phoneBeforeFiles = new Map([...phoneBackend.files].map(([path, bytes]) => [path, bytes.slice()]));
        const onPhone = await importOn("phone", profileFromNode);
        const phoneAnswers = await answersFor(askPhone);
        await stopPhone();
        const phoneAfter = treeOnPhone(phoneBackend);
        // A new start reads what the import left, and stays running for the cases below.
        await startPhone(phoneBackend);
        assert.deepEqual(await answersFor(askPhone), nodeAnswers, "the core's answers after a new start");

        assert.equal(onNode.event, "done", onNode.text);
        assert.equal(onPhone.event, "done", onPhone.text);
        assert.deepEqual(onPhone.preview, onNode.preview, "the preview");
        assert.deepEqual(onPhone.json, onNode.json, "the import's answer");
        assert.deepEqual(changes(named(phoneBefore), named(phoneAfter)), changes(named(nodeBefore), named(nodeAfter)));
        assertSameDataFolders(nodeAfter, phoneAfter, phoneBackend, "after the import");
        assert.deepEqual(phoneAnswers, nodeAnswers, "the core's answers for what the import brought");
        await assertNothingLeftOver(phoneBackend);

        // What it brought back: the rows changed since the export, the old folder's file at the package's copy, and
        // Quartermaster's copy record, kept as one this install did not make (prepareImportedAdoptions).
        const character = phoneAnswers[`/api/characters/${made.characterId}`]!.body as Any;
        assert.equal(JSON.parse(character.data).description, "A guide.");
        assert.ok((phoneAnswers["/api/lorebooks/"]!.body as Any[]).some((book) => book.name === "Weather"));
        assert.equal((phoneAnswers["/api/app-settings/ui"]!.body as Any).value, JSON.stringify({ theme: "seeded" }));
        assert.equal(phoneAnswers[made.pictureUrl!]!.body, sha(png(0x40)));
        assert.equal(phoneAnswers[made.videoUrl!]!.body, sha(MP4));
        // Professor Mari's pictures: the profile's and the one here, both on her list (#11455).
        assert.equal(phoneAnswers[made.mariUrl!]!.body, sha(png(0x78)));
        assert.equal(phoneAnswers[made.mariUrlHere!]!.body, sha(png(0x7c)));
        // What is known about the backgrounds: the profile's of the pictures it brought, this install's of the loft.
        assert.deepEqual(JSON.parse(readOnPhone(phoneBackend, SCENES)), {
          "inn.png": { prompt: "An inn.", weather: "" },
          "loft.png": LOFT,
          "inn--wx-rain.png": RAINY_INN,
        });
        assert.deepEqual(JSON.parse(readOnPhone(phoneBackend, MASKS)), { "inn.png": "inn-1.png", "loft.png": "none" });
        const backgrounds = phoneAnswers["/api/backgrounds/"]!.body as Any[];
        const versionOf = (filename: string) => backgrounds.find((item) => item.filename === filename)?.versionOf;
        assert.equal(versionOf("inn--wx-rain.png"), "inn.png");
        assert.equal(versionOf(made.galleryVersion!), made.pictureUrl);
        assert.equal(phoneAfter.files.get("package-data/slurp2/media/m2.png"), sha(png(0x70)));
        assert.equal(
          phoneAfter.files.get("gallery/slurp2-media/m2.png"),
          phoneBefore.files.get("gallery/slurp2-media/m2.png"),
        );
        assert.deepEqual(
          JSON.parse(readOnPhone(phoneBackend, "package-data/quartermaster/.marinara/legacy-folders.json")),
          { "gallery/quartermaster": { state: "restored", into: "", abandoned: { "q.png": sha(png(0x50)) } } },
        );
      },
    },
    {
      name: "the safety copy the import saved first holds every file from before, is offered for Undo and opens on Node",
      run: async () => {
        const backend = phoneBackend!;
        const phoneCopy = [...backend.files.keys()].find((path) => SAFETY_COPY.test(path))!;
        const nodeCopy = readdirSync(join(nodeData, "backups"))
          .map((name) => `backups/${name}`)
          .find((path) => SAFETY_COPY.test(path))!;
        assert.ok(phoneCopy && nodeCopy, "each side saved one");
        const inPhoneCopy = zipFiles(Buffer.from(backend.files.get(phoneCopy)!));
        const inNodeCopy = zipFiles(readOnDisk(nodeCopy));
        // Every file of the folders a backup copies, as it was before the import.
        const FOLDER = "marinara-backup-before-import/";
        const backedUp = [...phoneBefore!.files.keys()].filter((path) =>
          BACKUP_FOLDERS.some((folder) => path.startsWith(`${folder}/`)),
        );
        assert.ok(backedUp.length > 100, `${backedUp.length} files`);
        for (const path of backedUp) {
          const copied = inPhoneCopy.get(`${FOLDER}${path}`);
          assert.ok(copied, `the safety copy holds ${path}`);
          assert.deepEqual(comparable(path, copied), comparable(path, Buffer.from(phoneBeforeFiles!.get(path)!)), path);
        }
        // The same entries as Node's, each the same but for what tells two runs apart.
        assert.deepEqual([...inPhoneCopy.keys()].sort(), [...inNodeCopy.keys()].sort());
        for (const [name, bytes] of inNodeCopy) {
          const path = name.startsWith(FOLDER) ? name.slice(FOLDER.length) : name;
          assert.deepEqual(comparable(path, inPhoneCopy.get(name)!), comparable(path, bytes), name);
        }
        // Node opens it as an import, and reads the same profile from it as from its own.
        const opened = [];
        for (const [side, bytes] of [
          ["phone", backend.files.get(phoneCopy)!],
          ["node", readOnDisk(nodeCopy)],
        ] as const) {
          const file = join(scratch, `${side}-safety-copy.zip`);
          writeFileSync(file, bytes);
          const input = await readProfileImportArchive(file);
          assert.equal(input.envelope?.type, "marinara_profile", side);
          opened.push(
            (input.envelope as Any).data.fileStorage.files.map((asset: Any) => [asset.path, asset.size]).sort(),
          );
          await input.cleanup?.();
          rmSync(file);
        }
        assert.deepEqual(opened[0], opened[1]);

        // Offered for Undo on both, and Undo puts back what the import wrote, on both alike.
        const undoUrl = (offer: Any) => `/api/backup/import-profile/undo?copy=${encodeURIComponent(offer.json.copy)}`;
        await startNode();
        const nodeOffer = await askNode("GET", "/api/backup/import-profile/undo");
        await stopNode();
        const nodeImported = treeOnDisk(nodeData);
        await startNode();
        const nodeUndone = lastEvent(
          await askNode("POST", undoUrl(nodeOffer), undefined, { accept: "text/event-stream" }),
        );
        await stopNode();
        // The phone the case above started again.
        const phoneOffer = await askPhone("GET", "/api/backup/import-profile/undo");
        await phone!.core.flush();
        const phoneImported = treeOnPhone(backend);
        const phoneUndone = lastEvent(
          await askPhone("POST", undoUrl(phoneOffer), undefined, { accept: "text/event-stream" }),
        );
        const description = await askPhone("GET", `/api/characters/${made.characterId}`);
        await phone!.core.flush();
        for (const offer of [nodeOffer, phoneOffer]) {
          assert.equal(offer.status, 200, offer.text);
          assert.equal(offer.json.available, true, offer.text);
          assert.equal(offer.json.unfinished, false, offer.text);
          assert.ok(!Number.isNaN(Date.parse(offer.json.savedAt)), offer.text);
        }
        assert.equal(nodeUndone.event, "done", nodeUndone.text);
        assert.equal(phoneUndone.event, "done", phoneUndone.text);
        assert.deepEqual(phoneUndone.json, nodeUndone.json);
        assert.equal(JSON.parse(description.json.data).description, "Changed since.");
        const [nodeAfter, phoneAfter] = [treeOnDisk(nodeData), treeOnPhone(backend)];
        assert.deepEqual(
          changes(named(phoneImported), named(phoneAfter)),
          changes(named(nodeImported), named(nodeAfter)),
        );
        assertSameDataFolders(nodeAfter, phoneAfter, backend, "after Undo");
        await assertNothingLeftOver(backend);
      },
    },
    {
      name: "the phone's profile export and full backup hold its packages' files, and Node imports its profile",
      run: async () => {
        const backend = phoneBackend!;
        const bea = await askPhone("POST", "/api/characters/", {
          data: { name: "Bea", description: "Made on the phone." },
        });
        assert.equal(bea.status, 200, bea.text);
        const avatar = await askPhone("POST", `/api/characters/${bea.json.id}/avatar`, {
          avatar: `data:image/png;base64,${png(0x90).toString("base64")}`,
        });
        assert.equal(avatar.status, 200, avatar.text);
        const form = new FormData();
        form.append("file", new Blob([png(0xa0)], { type: "image/png" }), "phone.png");
        const picture = await askPhone("POST", `/api/characters/${bea.json.id}/gallery/upload`, form);
        assert.equal(picture.status, 200, picture.text);
        const book = await askPhone("POST", "/api/lorebooks/", { name: "Phone notes", isGlobal: true });
        assert.equal(book.status, 200, book.text);
        const exported = await askPhone("GET", "/api/backup/export-profile?format=zip");
        assert.equal(exported.status, 200, exported.text);
        const backup = await askPhone("POST", "/api/backup/");
        assert.equal(backup.status, 200, backup.text);
        await phone!.core.flush();
        const phoneTree = treeOnPhone(backend);
        const inProfile = profileFiles(exported.bytes);
        // A package's stored files, which the core lists and reads here without the package's server code.
        const packageFiles = [...phoneTree.files].filter(([path]) => path.startsWith("package-data/"));
        for (const path of [
          "package-data/quartermaster/.marinara/legacy-folders.json",
          "package-data/quartermaster/notes/list.json",
          "package-data/quartermaster/q.png",
          "package-data/slurp2/.marinara/legacy-folders.json",
          "package-data/slurp2/media/m1.png",
        ]) {
          assert.ok(phoneTree.files.has(path), `the phone keeps ${path}`);
        }
        for (const [path, hash] of packageFiles) {
          assert.equal(inProfile.get(path), hash, `the profile holds ${path}`);
          assert.equal(
            phoneTree.files.get(`backups/${backup.json.backupName}/${path}`),
            hash,
            `the backup holds ${path}`,
          );
        }

        await startNode();
        const onNode = await importOn("node", exported.bytes);
        assert.equal(onNode.event, "done", onNode.text);
        assert.deepEqual(onNode.json.warnings, []);
        const characters = await askNode("GET", "/api/characters/");
        const books = await askNode("GET", "/api/lorebooks/");
        await stopNode();
        assert.ok(
          (characters.json.items as Any[]).some((item) => JSON.parse(item.data).name === "Bea"),
          characters.text,
        );
        assert.ok(
          (books.json as Any[]).some((item) => item.name === "Phone notes"),
          books.text,
        );
        const nodeTree = treeOnDisk(nodeData);
        for (const [path, hash] of inProfile) assert.equal(nodeTree.files.get(path), hash, `Node has ${path}`);
        const carried = (tree: Tree) =>
          [...tree.files].filter(([path]) => PROFILE_ASSET_DIRS.some((folder) => path.startsWith(`${folder}/`))).sort();
        assert.deepEqual(carried(nodeTree), carried(phoneTree), "the folders a profile carries hold the same files");
        await assertNothingLeftOver(backend);
      },
    },
    {
      name: "an import that storage refuses in the middle leaves the data folder as it was, as on Node",
      run: () =>
        importFailing(
          "refused in the middle",
          (backend) => {
            // Professor Mari's list, which the import writes last, once every other file is in place and the background
            // indexes are written.
            let moved = 0;
            backend.refuse = (call) => {
              if (call.startsWith("rename .profile-import-") && call.includes("/staged/")) moved += 1;
              return call.startsWith("rename ") && call.endsWith(MARI_LIST) && moved === assetCount() - JOINED.length;
            };
          },
          () => {
            let moved = 0;
            const original = fsPromises.rename;
            Object.assign(fsPromises, {
              rename: (from: string, to: string) => {
                if (isStaged(from)) moved += 1;
                return to === join(nodeData, ...MARI_LIST.split("/")) && moved === assetCount() - JOINED.length
                  ? Promise.reject(errnoError("EIO", "i/o error", "rename", from, to))
                  : original(from, to);
              },
            });
            syncBuiltinESMExports();
            return () => {
              Object.assign(fsPromises, { rename: original });
              syncBuiltinESMExports();
            };
          },
        ),
    },
    {
      name: "an import that fills storage leaves the data folder as it was, as on Node",
      run: () =>
        importFailing(
          "storage full",
          (backend) => {
            // Full from the third file the import stages: every write after it fails, as on a full quota.
            const staged = new Set<string>();
            backend.refuseWrite = (path) => {
              if (path.startsWith(".profile-import-") && path.includes("/staged/")) staged.add(path);
              return staged.size >= 3;
            };
          },
          () => {
            const staged = new Set<string>();
            const full = (path: unknown) => {
              if (isStaged(path)) staged.add(String(path));
              return staged.size >= 3 && String(path).startsWith(nodeData);
            };
            const noSpace = (syscall: string, path: unknown) =>
              errnoError("ENOSPC", "no space left on device", syscall, String(path));
            const original = {
              writeFile: fsPromises.writeFile,
              copyFile: fsPromises.copyFile,
              createWriteStream: fs.createWriteStream,
            };
            Object.assign(fsPromises, {
              writeFile: (path: string, ...rest: [Any, Any]) =>
                full(path) ? Promise.reject(noSpace("open", path)) : original.writeFile(path, ...rest),
              copyFile: (from: string, to: string, mode?: number) =>
                full(to) ? Promise.reject(noSpace("copyfile", to)) : original.copyFile(from, to, mode),
            });
            Object.assign(fs, {
              createWriteStream: (path: string, options?: Any) => {
                const stream = original.createWriteStream(path, options);
                if (full(path)) {
                  Object.assign(stream, {
                    _write: (_chunk: unknown, _encoding: unknown, done: (error: Error) => void) =>
                      done(noSpace("write", path)),
                    _writev: undefined,
                  });
                }
                return stream;
              },
            });
            syncBuiltinESMExports();
            return () => {
              Object.assign(fsPromises, { writeFile: original.writeFile, copyFile: original.copyFile });
              Object.assign(fs, { createWriteStream: original.createWriteStream });
              syncBuiltinESMExports();
            };
          },
        ),
    },
    {
      name: "a 200 MiB profile is exported and imported on the phone holding a few parts at most",
      run: async () => {
        const SIZE = 200 * MiB;
        const LARGE = "knowledge-sources/large.bin";
        const big = new Uint8Array(SIZE);
        for (let at = 0; at < SIZE; at += 4096) big[at] = (at >> 12) & 255;
        const bigSha = sha(big);
        const backend = new MemoryBackend();
        backend.folders.add("knowledge-sources");
        backend.files.set(LARGE, big);
        await startPhone(backend);
        // What the page held, counted as bytes in less bytes out for each flow of the large file's bytes: from the data
        // folder into the export; from the request into the uploaded file; from the data folder into the safety copy;
        // from the uploaded file into the staged file. A flow starts with its first part of the large file.
        const count = {
          exportIn: 0,
          exportOut: 0,
          fed: 0,
          uploaded: 0,
          copyIn: 0,
          copyOut: 0,
          stageIn: 0,
          stageOut: 0,
        };
        const held = { export: 0, upload: 0, safetyCopy: 0, staging: 0 };
        // The count above sees bytes in flight, not a part kept after it was written. So each part staging read of the
        // large file or wrote of it is followed too, and halfway through staging, after a full collection, the parts
        // still reachable are what staging keeps.
        setFlagsFromString("--expose_gc");
        const gc = runInNewContext("gc") as () => void;
        const stagingParts = new Set<WeakRef<ArrayBufferLike>>();
        const followed = new WeakSet<ArrayBufferLike>();
        const follow = (bytes: Uint8Array) => {
          if (followed.has(bytes.buffer)) return;
          followed.add(bytes.buffer);
          stagingParts.add(new WeakRef(bytes.buffer));
        };
        let stagingKept: number | undefined;
        let importing = false;
        // Where the large file's bytes sit in the archive, which staging reads from the uploaded copy.
        const entry = { start: 0, end: 0 };
        const isUpload = (path: string) => path.startsWith(`${TEMPORARY}/`) && path.endsWith("/profile.zip");
        const isExport = (path: string) => path.startsWith(`${TEMPORARY}/`) && path.endsWith(".zip") && !isUpload(path);
        const isStagedLarge = (path: string) =>
          path.startsWith(".profile-import-") && path.endsWith(`/staged/${LARGE}`);
        const note = () => {
          held.export = Math.max(held.export, count.exportIn - count.exportOut);
          held.upload = Math.max(held.upload, count.fed - count.uploaded);
          held.safetyCopy = Math.max(held.safetyCopy, count.copyIn - count.copyOut);
          held.staging = Math.max(held.staging, count.stageIn - count.stageOut);
        };
        const readPart = backend.readPart.bind(backend);
        const writePart = backend.writePart.bind(backend);
        const write = backend.write.bind(backend);
        const read = backend.read.bind(backend);
        backend.readPart = async (path, position, length) => {
          const bytes = await readPart(path, position, length);
          if (path === LARGE) count[importing ? "copyIn" : "exportIn"] += bytes.byteLength;
          if (isUpload(path)) {
            const end = position + bytes.byteLength;
            const ofLarge = Math.max(0, Math.min(end, entry.end) - Math.max(position, entry.start));
            count.stageIn += ofLarge;
            if (ofLarge > 0) follow(bytes);
          }
          note();
          return bytes;
        };
        const wrote = (path: string, size: number) => {
          if (isExport(path) && count.exportIn > 0) count.exportOut += size;
          if (isUpload(path)) count.uploaded += size;
          // The safety copy is written under its name with .pending after it, then renamed.
          if (SAFETY_COPY.test(path.replace(/\.pending$/u, "")) && count.copyIn > 0) count.copyOut += size;
          if (isStagedLarge(path)) count.stageOut += size;
          note();
        };
        backend.writePart = async (path, position, bytes) => {
          await writePart(path, position, bytes);
          wrote(path, bytes.byteLength);
          if (!isStagedLarge(path)) return;
          follow(bytes);
          if (stagingKept === undefined && count.stageOut >= SIZE / 2) {
            // In a later turn, as a part followed in this one stays reachable until it ends.
            await delay(0);
            gc();
            stagingKept = 0;
            for (const part of stagingParts) stagingKept += part.deref()?.byteLength ?? 0;
          }
        };
        backend.write = async (path, bytes) => {
          await write(path, bytes);
          wrote(path, bytes.byteLength);
        };
        backend.read = async (path) => {
          const bytes = await read(path);
          if (bytes.byteLength > PART_BYTES) throw new Error(`${path} was read whole`);
          return bytes;
        };
        try {
          let started = performance.now();
          const exported = await askPhone("GET", "/api/backup/export-profile?format=zip");
          assert.equal(exported.status, 200, exported.text);
          const exportMs = Math.round(performance.now() - started);
          assert.ok(count.exportIn >= SIZE, "the export read the large file in parts");
          const onDisk = join(scratch, "large-profile.zip");
          writeFileSync(onDisk, exported.bytes);
          const { entries } = await readProfileZipArchive(onDisk);
          rmSync(onDisk);
          const large = entries.find(({ entryName }) => `/${entryName}`.endsWith(`/${LARGE}`));
          assert.ok(large, "the export holds the large file");
          const { dataOffset, compressedSize } = large.header;
          Object.assign(entry, { start: dataOffset, end: dataOffset + compressedSize });
          importing = true;
          // The archive goes up as a browser sends a file: in parts, each as the core asks for it.
          const boundary = "----large-profile";
          const chunks = function* () {
            yield Buffer.from(
              `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="profile.zip"\r\n` +
                "Content-Type: application/zip\r\n\r\n",
            );
            for (let at = 0; at < exported.bytes.byteLength; at += PART_BYTES) {
              yield exported.bytes.subarray(at, at + PART_BYTES);
            }
            yield Buffer.from(`\r\n--${boundary}--\r\n`);
          };
          const parts = chunks();
          const body = new ReadableStream<Uint8Array>(
            {
              pull(controller) {
                const next = parts.next();
                if (next.done) return controller.close();
                count.fed += next.value.byteLength;
                note();
                controller.enqueue(new Uint8Array(next.value));
              },
            },
            { highWaterMark: 0 },
          );
          started = performance.now();
          // As Settings does: a preview of the upload, then the import of that preview.
          const response = await phone!.core.handle(
            new Request("http://localhost/api/backup/import-profile?preview=true", {
              method: "POST",
              headers: { "content-type": `multipart/form-data; boundary=${boundary}`, accept: "application/json" },
              body,
              duplex: "half",
            } as RequestInit),
          );
          const preview = parsed(Buffer.from(await response.arrayBuffer()));
          assert.equal(response.status, 200, preview.text);
          const imported = lastEvent(
            await askPhone("POST", "/api/backup/import-profile", undefined, {
              accept: "text/event-stream",
              "x-profile-preview-token": preview.json.previewToken,
            }),
          );
          assert.equal(imported.event, "done", imported.text);
          const importMs = Math.round(performance.now() - started);
          assert.ok(count.copyIn >= SIZE, "the safety copy read the large file in parts");
          assert.ok(count.stageIn >= entry.end - entry.start, "staging read the large file from the upload in parts");
          assert.ok(count.stageOut >= SIZE, "the large file was staged in parts");
          assert.ok(stagingKept !== undefined, "staging was measured halfway");
          console.log(
            `# 200 MiB profile: exported in ${exportMs} ms holding at most ${held.export} bytes; imported in ` +
              `${importMs} ms holding at most ${held.upload} bytes uploading, ${held.safetyCopy} writing the ` +
              `safety copy and ${held.staging} staging, with ${stagingKept} bytes of staging's parts kept halfway`,
          );
          assert.ok(held.export <= HELD_BOUND, `the export held ${held.export} bytes`);
          assert.ok(held.safetyCopy <= HELD_BOUND, `the safety copy held ${held.safetyCopy} bytes`);
          assert.ok(held.staging <= HELD_BOUND, `staging held ${held.staging} bytes`);
          assert.ok(stagingKept <= HELD_BOUND, `staging kept ${stagingKept} bytes of its parts halfway`);
          assert.ok(held.upload <= HELD_BOUND, `the upload held ${held.upload} bytes`);
        } finally {
          backend.readPart = readPart;
          backend.writePart = writePart;
          backend.write = write;
          backend.read = read;
          await stopPhone();
        }
        assert.equal(sha(backend.files.get(LARGE)!), bigSha, "the imported file is the one exported");
        await assertNothingLeftOver(backend);
        backend.files.clear();
      },
    },
    {
      name: "on the phone, utimes and link answer as Node does where a file system cannot set times or make links",
      run: async () => {
        const small = await smallPhone();
        const backend = new MemoryBackend();
        backend.files.set("a.txt", new Uint8Array(Buffer.from("a")));
        backend.files.set("c.txt", new Uint8Array(Buffer.from("c")));
        await small.deviceFiles.openDeviceFiles(backend, "/data");
        const onDisk = join(scratch, "times");
        mkdirSync(onDisk, { recursive: true });
        writeFileSync(join(onDisk, "a.txt"), "a");
        writeFileSync(join(onDisk, "c.txt"), "c");
        const when = new Date(0);
        type Calls = { utimes: typeof fsPromises.utimes; link: typeof fsPromises.link };
        const steps: Array<[string, (calls: Calls, at: (path: string) => string) => Promise<unknown>]> = [
          ["utimes of a missing file", (calls, at) => calls.utimes(at("missing.txt"), when, when)],
          ["link of a missing file", (calls, at) => calls.link(at("missing.txt"), at("b.txt"))],
          ["link to a name that is taken", (calls, at) => calls.link(at("a.txt"), at("c.txt"))],
          ["link into a missing folder", (calls, at) => calls.link(at("a.txt"), at("none/b.txt"))],
        ];
        if (process.platform !== "win32") {
          // Windows answers ENOENT for a path through a file.
          steps.push(
            ["utimes through a file", (calls, at) => calls.utimes(at("a.txt/x"), when, when)],
            ["link into a file", (calls, at) => calls.link(at("a.txt"), at("c.txt/b.txt"))],
            ["link into the file itself", (calls, at) => calls.link(at("a.txt"), at("a.txt/b.txt"))],
          );
        }
        for (const [name, step] of steps) {
          const node = await outcome(() => step(fsPromises, (path) => join(onDisk, path)), onDisk);
          const onPhone = await outcome(() => step(small.fsp, (path) => `/data/${path}`), "/data");
          assert.deepEqual(onPhone, node, name);
        }
        // Where Node sets the times or makes the link, the phone answers as Linux does on a file system that can't.
        assert.deepEqual(await outcome(() => small.fsp.utimes("/data/a.txt", when, when), "/data"), {
          code: "EPERM",
          errno: -1,
          syscall: "utime",
          message: "EPERM: operation not permitted, utime '<root>/a.txt'",
        });
        assert.deepEqual(await outcome(() => small.fsp.link("/data/a.txt", "/data/b.txt"), "/data"), {
          code: "EPERM",
          errno: -1,
          syscall: "link",
          message: "EPERM: operation not permitted, link '<root>/a.txt' -> '<root>/b.txt'",
        });
        // A shipped file is read-only.
        const shipped = `/${appFiles.manifest.files[0]!.path}`;
        assert.equal((await outcome(() => small.fsp.utimes(shipped, when, when), "/data")).code, "EROFS");
        // A time that is no Date is one the phone build never passes: refused by name.
        await assert.rejects(
          () => small.fsp.utimes("/data/a.txt", 0, 0),
          /^Error: utimes with a time that is no Date is not in the phone build yet$/u,
        );
        assert.equal(osConstants.errno.EPERM, 1, "Node's EPERM is errno 1");
      },
    },
    {
      name: "adoptLegacyFolder on the phone copies and checks every file as on Node, each with the time of its copy",
      run: async () => {
        const { openPackageFileStore: openOnNode } =
          await import("../../../packages/server/src/platform/package-file-store.ts");
        for (const [name, files] of Object.entries({ firstCopy: FIRST_COPY, restored: RESTORED })) {
          const dir = join(scratch, `adopt-${name}`);
          for (const [path, bytes] of Object.entries(files)) {
            mkdirSync(join(dir, ...path.split("/").slice(0, -1)), { recursive: true });
            writeFileSync(join(dir, ...path.split("/")), bytes);
          }
          const saved = new Date("2025-01-02T03:04:05Z");
          for (const path of Object.keys(OLD_FOLDER)) {
            await fsPromises.utimes(join(dir, ...path.split("/")), saved, saved);
          }
          const backend = MemoryBackend.fromFolder(dir);
          const small = await smallPhone();
          await small.deviceFiles.openDeviceFiles(backend, "/data");
          const onPhone = (await small.loadStore()).openPackageFileStore("/data", "slurp2");
          const onNode = openOnNode(dir, "slurp2");
          const [nodeBefore, phoneBefore] = [treeOnDisk(dir), treeOnPhone(backend)];
          const started = Date.now();
          const answer = await onPhone.adoptLegacyFolder("gallery/slurp2-media", "media");
          await small.deviceFiles.flushDeviceFiles();
          assert.deepEqual(
            answer,
            await onNode.adoptLegacyFolder("gallery/slurp2-media", "media"),
            `${name}: the answer`,
          );
          const [nodeAfter, phoneAfter] = [treeOnDisk(dir), treeOnPhone(backend)];
          const record = (text: string) => JSON.parse(text, (key, value) => (key === "at" ? undefined : value));
          assert.deepEqual(
            record(readOnPhone(backend, RECORD)),
            record(readFileSync(join(dir, ...RECORD.split("/")), "utf8")),
            `${name}: the record`,
          );
          for (const tree of [nodeAfter, phoneAfter]) tree.files.delete(RECORD);
          assert.deepEqual(phoneAfter, nodeAfter, `${name}: what the data folder holds`);
          const copied = name === "restored" ? ["b.png", "sub/c.png"] : ["a.png", "b.png", "sub/c.png"];
          for (const [before, after] of [
            [nodeBefore, nodeAfter],
            [phoneBefore, phoneAfter],
          ] as const) {
            const { added, removed, changed } = changes(before, after);
            assert.deepEqual(
              { added, removed, changed },
              { added: copied.map((path) => `package-data/slurp2/media/${path}`), removed: [RECORD], changed: [] },
              `${name}: only the copies are new (the record is compared above)`,
            );
          }
          for (const path of copied) {
            assert.equal(
              (await onNode.stat(`media/${path}`))?.lastModified,
              saved.getTime(),
              `${name}: ${path} on Node`,
            );
            const time = (await onPhone.stat(`media/${path}`))!.lastModified;
            assert.ok(time >= started && time <= Date.now(), `${name}: ${path} has the time of its copy, not ${time}`);
          }
          assert.equal(
            (await onPhone.adoptLegacyFolder("gallery/slurp2-media", "media")).status,
            "already-done",
            `${name}: a later start`,
          );
        }
      },
    },
    {
      name: "adoptLegacyFolder on the phone leaves everything as it was when a copy is not the original's bytes",
      run: async () => {
        for (const [name, files] of Object.entries({ firstCopy: FIRST_COPY, restored: RESTORED })) {
          const backend = phoneStorage(files);
          const before = treeOnPhone(backend);
          const write = backend.write.bind(backend);
          backend.write = (path, bytes) =>
            write(path, sha(bytes) === sha(png(3)) ? bytes.subarray(0, bytes.byteLength - 1) : bytes);
          const small = await smallPhone();
          await small.deviceFiles.openDeviceFiles(backend, "/data");
          const store = (await small.loadStore()).openPackageFileStore("/data", "slurp2");
          await assert.rejects(
            () => store.adoptLegacyFolder("gallery/slurp2-media", "media"),
            /^Error: The copy of gallery\/slurp2-media\/sub\/c\.png does not match the original$/u,
            name,
          );
          await small.deviceFiles.flushDeviceFiles();
          assert.deepEqual(treeOnPhone(backend).files, before.files, `${name}: every file is as it was`);
          backend.write = write;
          assert.equal((await store.adoptLegacyFolder("gallery/slurp2-media", "media")).status, "copied", name);
        }
      },
    },
    {
      name: "adoptLegacyFolder on the phone never replaces a file written while it merges into an imported copy",
      run: async () => {
        const backend = phoneStorage(RESTORED);
        const small = await smallPhone();
        await small.deviceFiles.openDeviceFiles(backend, "/data");
        const store = (await small.loadStore()).openPackageFileStore("/data", "slurp2");
        // The package writes sub/c.png once the merge has seen that the name is free and is making its copy.
        const theirs = "package-data/slurp2/media/sub/c.png";
        const write = backend.write.bind(backend);
        let written: Promise<void> | undefined;
        backend.write = (path, bytes) => {
          if (path !== theirs && sha(bytes) === sha(png(3))) {
            assert.equal(backend.files.has(theirs), false, "the name is free while the copy is made");
            written ??= small.fsp.writeFile(`/data/${theirs}`, png(7));
          }
          return write(path, bytes);
        };
        const before = treeOnPhone(backend);
        await assert.rejects(
          () => store.adoptLegacyFolder("gallery/slurp2-media", "media"),
          (error: NodeJS.ErrnoException) => error.code === "EEXIST",
        );
        await written;
        await small.deviceFiles.flushDeviceFiles();
        assert.deepEqual(
          changes(before, treeOnPhone(backend)),
          {
            added: [theirs],
            removed: [],
            changed: [],
            foldersAdded: ["package-data/slurp2/media/sub"],
            foldersRemoved: [],
          },
          "only the package's own file is new",
        );
        assert.equal(sha(backend.files.get(theirs)!), sha(png(7)), "the package's file is as it wrote it");
        // The next start finishes the merge around it.
        const { status, files, skipped } = await store.adoptLegacyFolder("gallery/slurp2-media", "media");
        assert.deepEqual({ status, files, skipped }, { status: "copied", files: 1, skipped: ["a.png", "sub/c.png"] });
        await small.deviceFiles.flushDeviceFiles();
        assert.equal(sha(backend.files.get(theirs)!), sha(png(7)), "the package's file is still there");
      },
    },
    {
      name: "adoptLegacyFolder on the phone keeps its copies unless storage certainly refused the finished record",
      run: async () => {
        const copy = "package-data/slurp2/media/sub/c.png";
        for (const [name, files] of Object.entries({ restored: RESTORED, firstCopy: FIRST_COPY })) {
          for (const how of ["refused", "made, then refused", "made, then refused and unreadable"]) {
            const when = `${name}, the record ${how}`;
            const backend = phoneStorage(files);
            const before = treeOnPhone(backend);
            const small = await smallPhone();
            await small.deviceFiles.openDeviceFiles(backend, "/data");
            const store = (await small.loadStore()).openPackageFileStore("/data", "slurp2");
            // The record's one rename while the copies are there is the one that says they are finished.
            let refusals = 0;
            const refused = (call: string) => {
              if (!call.startsWith("rename ") || !call.endsWith(` ${RECORD}`) || !backend.files.has(copy)) return false;
              refusals += 1;
              return true;
            };
            if (how === "refused") backend.refuse = refused;
            else backend.refuseAfter = refused;
            if (how.endsWith("unreadable")) {
              backend.refuse = (call) => refusals > 0 && /^read(Part)? /u.test(call) && call.includes(RECORD);
            }
            await assert.rejects(() => store.adoptLegacyFolder("gallery/slurp2-media", "media"), undefined, when);
            await small.deviceFiles.flushDeviceFiles();
            backend.refuse = null;
            backend.refuseAfter = null;
            assert.ok(refusals > 0, `${when}: storage refused it`);
            if (how === "refused") assert.deepEqual(treeOnPhone(backend).files, before.files, `${when}: as it was`);
            // The next start opens what storage held then.
            const next = await smallPhone();
            await next.deviceFiles.openDeviceFiles(backend, "/data");
            const again = await (
              await next.loadStore()
            )
              .openPackageFileStore("/data", "slurp2")
              .adoptLegacyFolder("gallery/slurp2-media", "media");
            await next.deviceFiles.flushDeviceFiles();
            assert.equal(again.status, how === "refused" ? "copied" : "already-done", when);
            for (const [path, bytes] of Object.entries(OLD_FOLDER)) {
              const copied = path.replace("gallery/slurp2-media", "package-data/slurp2/media");
              const expected = name === "restored" && path.endsWith("/a.png") ? png(9) : bytes;
              assert.ok(backend.files.has(copied), `${when}: ${copied} is there`);
              assert.equal(sha(backend.files.get(copied)!), sha(expected), `${when}: ${copied}`);
              assert.equal(sha(backend.files.get(path)!), sha(bytes), `${when}: the old ${path}`);
            }
          }
        }
      },
    },
    {
      name: "adoptLegacyFolder on the phone starts again without loss when the app was stopped before any of its changes",
      run: async () => {
        for (const [name, files] of Object.entries({ firstCopy: FIRST_COPY, restored: RESTORED })) {
          let stops = 0;
          for (let finished = false; !finished;) {
            const backend = phoneStorage(files);
            const first = await smallPhone();
            const app = stoppable(backend);
            await first.deviceFiles.openDeviceFiles(app.storage, "/data");
            app.stopAfter(stops);
            const store = (await first.loadStore()).openPackageFileStore("/data", "slurp2");
            finished = await Promise.race([
              store
                .adoptLegacyFolder("gallery/slurp2-media", "media")
                .then(() => first.deviceFiles.flushDeviceFiles())
                .then(() => true),
              app.stopped.then(() => false),
            ]);
            // The next start opens what storage held then.
            const next = await smallPhone();
            await next.deviceFiles.openDeviceFiles(backend, "/data");
            const again = await (
              await next.loadStore()
            )
              .openPackageFileStore("/data", "slurp2")
              .adoptLegacyFolder("gallery/slurp2-media", "media");
            await next.deviceFiles.flushDeviceFiles();
            const when = `${name}, stopped before change ${stops + 1}: ${again.status}`;
            const held: Record<string, string> = {};
            for (const [path, bytes] of backend.files) {
              if (!path.startsWith("package-data/slurp2/.marinara/")) held[path] = sha(bytes);
            }
            const expected: Record<string, string> = {};
            for (const [path, bytes] of Object.entries(OLD_FOLDER)) {
              expected[path] = sha(bytes);
              expected[path.replace("gallery/slurp2-media", "package-data/slurp2/media")] = sha(bytes);
            }
            if (name === "restored") expected["package-data/slurp2/media/a.png"] = sha(png(9));
            assert.deepEqual(held, expected, `${when}: the old folder, a full copy and nothing else`);
            const records = JSON.parse(readOnPhone(backend, RECORD));
            assert.equal(records["gallery/slurp2-media"].state, "done", when);
            if (!finished) stops += 1;
          }
          // The record, each file and the record again, at the least.
          assert.ok(stops >= 4, `${name}: the adoption was stopped before each of its ${stops} changes`);
          console.log(`# adoptLegacyFolder, ${name}: started again after a stop before each of its ${stops} changes`);
        }
      },
    },
  ]);
} finally {
  await stopPhone().catch(() => undefined);
  await stopNode().catch(() => undefined);
}
