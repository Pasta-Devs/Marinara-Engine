import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import fsPromises from "node:fs/promises";
import { createRequire, registerHooks, syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { mock } from "node:test";
import type { PluginBuild } from "esbuild";
import { buildPackagePhoneServer } from "../../build-package-phone-server.mjs";
import { runNamedCases } from "../fixtures/named-cases.js";
import {
  installedPackageFiles,
  PHONE_PACKAGE_ID,
  PHONE_SERVER_FILE,
  type TestPackage,
} from "../fixtures/phone-package.js";

// #10605: a package's server half keeps its files through api.files and answers routes on standard Request and
// Response, instead of reaching for node:fs on DATA_DIR and Fastify.
// regression-layout: source-path the phone case swaps one module's URL for its web version's, as the phone build does, and lists the stand-ins.
process.env.ADMIN_SECRET = "package-web-route-secret";
process.env.MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK = "true";
const scratch = mkdtempSync(join(tmpdir(), "marinara-package-files-"));
// The package runtime reads installed packages from the Engine's data folder.
process.env.DATA_DIR = join(scratch, "engine");
process.env.LOG_LEVEL = "silent";

const { capabilityPackageManifestSchema } =
  await import("../../../packages/shared/src/schemas/capability-package.schema.js");
const { BACKUP_FOLDERS } = await import("../../../packages/server/src/platform/data-layout.js");
const { createCapabilityPackageFiles } =
  await import("../../../packages/server/src/services/capability-packages/capability-package-files.js");
const { createCapabilityMedia } =
  await import("../../../packages/server/src/services/capability-packages/capability-media.service.js");
const { acceptAnyBodyOnWebRoutes, registerCapabilityPrivilegedRoutes, registerCapabilityWebRoutes } =
  await import("../../../packages/server/src/services/capability-packages/capability-route-registration.service.js");
const { capabilityModuleRuntime } =
  await import("../../../packages/server/src/services/capability-packages/capability-module-runtime.service.js");
const { capabilityPackageManager } =
  await import("../../../packages/server/src/services/capability-packages/package-manager.service.js");
const requireFromServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireFromServer("fastify") as typeof import("fastify").default;

const outside = join(scratch, "outside");
mkdirSync(outside);
writeFileSync(join(outside, "secret.txt"), "secret");
let dataDirs = 0;
const newDataDir = () => {
  const dir = join(scratch, `data-${(dataDirs += 1)}`);
  mkdirSync(dir);
  return dir;
};

type Installed = Parameters<typeof createCapabilityPackageFiles>[0];
function installed(id: string, options: { legacyDataFolders?: string[]; permissions?: string[] } = {}): Installed {
  return {
    id,
    manifest: {
      id,
      name: id,
      permissions: options.permissions ?? ["storage", "routes"],
      legacyDataFolders: options.legacyDataFolders,
    },
  } as unknown as Installed;
}

function filesFor(dataDir: string, pkg: Installed, others: Installed[] = []) {
  return createCapabilityPackageFiles(pkg, dataDir, async () => [pkg, ...others]);
}

/** Installs `packages` in the Engine's data folder, which then has no others. */
function installPackages(packages: TestPackage[]) {
  const engineDir = join(scratch, "engine");
  rmSync(join(engineDir, "capability-packages"), { recursive: true, force: true });
  for (const [path, bytes] of installedPackageFiles(packages)) {
    mkdirSync(dirname(join(engineDir, path)), { recursive: true });
    writeFileSync(join(engineDir, path), bytes);
  }
}

const text = (bytes: Uint8Array | null) => (bytes ? new TextDecoder().decode(bytes) : null);
// Folder links work without admin rights on Windows as junctions; elsewhere the type is ignored.
const linkFolder = (target: string, path: string) => symlinkSync(target, path, "junction");
/** Runs `run` while the node:fs/promises function `name` is replaced, as the store's own imports see it. */
async function withFsReplaced<Name extends "open" | "readdir" | "rename" | "rm" | "utimes">(
  name: Name,
  replacement: (original: (typeof fsPromises)[Name], ...args: unknown[]) => unknown,
  run: () => Promise<void>,
) {
  const original = fsPromises[name];
  // Async, so a failure arrives as a rejected promise, as the real function's does.
  const replaced = mock.method(fsPromises, name, (async (...args: unknown[]) =>
    replacement(original, ...args)) as never);
  syncBuiltinESMExports();
  try {
    await run();
  } finally {
    replaced.mock.restore();
    syncBuiltinESMExports();
  }
}

const registry = join(scratch, "engine", "capability-packages", "installed.json");
const versionsFolder = join(dirname(registry), "versions");
type RegistryRecord = {
  id: string;
  version: string;
  manifest: Record<string, unknown>;
  readiness?: string;
  readinessError?: string;
};
const readRegistryFile = () => JSON.parse(readFileSync(registry, "utf8")).packages as RegistryRecord[];
/** Each package in installed.json as "id version readiness", by id. */
const listed = () =>
  readRegistryFile()
    .map(({ id, version, readiness }) => `${id} ${version} ${readiness}`)
    .sort();

const rewriteRecord = (id: string, change: (record: RegistryRecord) => RegistryRecord) => {
  const packages = readRegistryFile().map((record) => (record.id === id ? change(record) : record));
  writeFileSync(registry, JSON.stringify({ schemaVersion: 1, packages }));
};

const saveReadiness = (id: string, readiness: "registered" | "ready") => {
  capabilityPackageManager.markRuntimeReadiness(id, readiness);
  return capabilityPackageManager.saveRuntimeStates();
};

/** Starts the installed packages as the Engine's start does, then stops them. */
const startAndStop = async () => {
  const app = Fastify();
  try {
    await capabilityModuleRuntime.start(app);
  } finally {
    await capabilityModuleRuntime.stop();
    await app.close();
  }
};

/** Installs a small Experience file, the install that needs no catalog. */
function installWorld(id: string, version = "1.0.0") {
  const data = Buffer.from(JSON.stringify({ id, version }));
  const manifest = {
    schemaVersion: 2,
    id,
    name: id,
    version,
    description: "Made for the installed.json tests.",
    capabilityApi: { major: 1, minor: 373 },
    builtAgainst: { engineVersion: "2.4.6", engineCommit: "0".repeat(40) },
    engine: { min: "2.3.0", maxExclusive: "4.0.0" },
    kind: ["experience"],
    entrypoints: {},
    contributions: { slots: ["game-surface"], gameSurface: { setup: {} }, assets: { paths: ["world.json"] } },
    files: [{ path: "world.json", bytes: data.byteLength, sha256: createHash("sha256").update(data).digest("hex") }],
    permissions: [],
  };
  const file = {
    format: "marinara-experience",
    version: 1,
    manifest,
    files: { "world.json": data.toString("base64") },
  };
  return capabilityPackageManager.installExperienceFile(
    (async function* () {
      yield new TextEncoder().encode(JSON.stringify(file));
    })(),
  );
}

/**
 * Runs `first` until it renames onto (or removes) `at`, then `second` as far as it gets, and only then lets `first` go
 * on, or fails that step with `refusal`. Without turns `second` ends inside that gap. With them it waits for `first`,
 * so the gap closes after a number of file reads; how many does not change what the two leave behind.
 */
async function meeting(
  first: () => Promise<unknown>,
  second: () => Promise<unknown>,
  { step = "rename", at = registry, refusal }: { step?: "rename" | "rm"; at?: string; refusal?: Error } = {},
) {
  let arrive!: () => void;
  let goOn!: () => void;
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  const gap = new Promise<void>((resolve) => (goOn = resolve));
  let held = false;
  let results: PromiseSettledResult<unknown>[] = [];
  await withFsReplaced(
    step,
    async (original, ...args) => {
      if (!held && args[step === "rename" ? 1 : 0] === at) {
        held = true;
        arrive();
        await gap;
        if (refusal) throw refusal;
      }
      return (original as (...args: unknown[]) => unknown)(...args);
    },
    async () => {
      const one = first();
      await Promise.race([arrived, one]);
      assert.ok(held, "the first change reached the step it is held at");
      const two = second();
      let ended = false;
      const end = () => void (ended = true);
      two.then(end, end);
      for (let reads = 0; reads < 1_000 && !ended; reads += 1) await fsPromises.readFile(registry);
      goOn();
      results = await Promise.allSettled([one, two]);
    },
  );
  const failures = results.flatMap((result) => (result.status === "rejected" ? [result.reason] : []));
  assert.deepEqual(failures, refusal ? [refusal] : []);
}

const quiet = "export const activate = () => {};";

try {
  await runNamedCases([
    {
      name: "a package writes, reads, lists, moves and removes files in its own folder",
      async run() {
        const dataDir = newDataDir();
        const files = filesFor(dataDir, installed("memory-pack"));
        assert.equal(await files.read("missing.json"), null);
        await files.write("notes/a.json", '{"a":1}');
        await files.write("notes/b.bin", new Uint8Array([1, 2, 3]));
        await files.append("log.jsonl", "one\n");
        await files.append("log.jsonl", "two\n");
        assert.equal(await files.readText("notes/a.json"), '{"a":1}');
        assert.deepEqual([...((await files.read("notes/b.bin")) ?? [])], [1, 2, 3]);
        assert.equal(await files.readText("log.jsonl"), "one\ntwo\n");
        assert.equal(
          readFileSync(join(dataDir, "package-data", "memory-pack", "notes", "a.json"), "utf8"),
          '{"a":1}',
          "the files live in data-folder/package-data/<package id>",
        );
        assert.deepEqual(
          (await files.list()).map(({ path, kind, size }) => ({ path, kind, size })),
          [
            { path: "log.jsonl", kind: "file", size: 8 },
            { path: "notes/a.json", kind: "file", size: 7 },
            { path: "notes/b.bin", kind: "file", size: 3 },
          ],
        );
        assert.deepEqual(
          (await files.list("notes/a")).map((file) => file.path),
          ["notes/a.json"],
        );
        const stat = await files.stat("notes/a.json");
        assert.equal(stat?.kind, "file");
        assert.ok(Number.isInteger(stat?.lastModified) && stat.lastModified > 0);
        assert.equal((await files.stat("notes"))?.kind, "folder");
        await files.move("notes/a.json", "archive/a.json");
        assert.equal(await files.readText("archive/a.json"), '{"a":1}');
        assert.equal(await files.stat("notes/a.json"), null);
        assert.equal(await files.remove("notes"), true);
        assert.equal(await files.remove("notes"), false);
        assert.deepEqual(
          (await files.list()).map((file) => file.path),
          ["archive/a.json", "log.jsonl"],
        );
      },
    },
    {
      name: "paths that leave the folder, name the Engine's records or pass through a link are refused",
      async run() {
        const dataDir = newDataDir();
        const files = filesFor(dataDir, installed("memory-pack"));
        for (const path of [
          "../escape.json",
          "/etc/passwd",
          "a/../../b",
          "a\\b",
          "C:/x",
          "",
          "a//b",
          ".marinara/x",
          ".MARINARA/x",
        ]) {
          await assert.rejects(() => files.write(path, "x"), /Package file path/u, `refuses ${JSON.stringify(path)}`);
          await assert.rejects(() => files.read(path), /Package file path/u, `refuses reading ${JSON.stringify(path)}`);
        }
        await files.write("keep.txt", "kept");
        linkFolder(outside, join(dataDir, "package-data", "memory-pack", "linked"));
        await assert.rejects(() => files.read("linked/secret.txt"), /passes through a link/u);
        await assert.rejects(() => files.write("linked/new.txt", "x"), /passes through a link/u);
        await assert.rejects(() => files.remove("linked"), /passes through a link/u);
        assert.equal(existsSync(join(outside, "new.txt")), false, "nothing is written through the link");
        assert.deepEqual(
          (await files.list()).map((file) => file.path),
          ["keep.txt"],
          "a listing never follows the link",
        );
      },
    },
    {
      name: "serve answers with the file, a range, HEAD and 304, and 404 for a missing file",
      async run() {
        const dataDir = newDataDir();
        const files = filesFor(dataDir, installed("banner-pack"));
        await files.write("clips/loop.mp4", "0123456789");
        const url = "http://localhost/api/banner-pack/clips/loop.mp4";
        const whole = await files.serve("clips/loop.mp4", new Request(url), { contentType: "video/mp4" });
        assert.equal(whole.status, 200);
        assert.equal(whole.headers.get("content-type"), "video/mp4");
        assert.equal(whole.headers.get("x-content-type-options"), "nosniff");
        assert.equal(await whole.text(), "0123456789");
        const part = await files.serve("clips/loop.mp4", new Request(url, { headers: { range: "bytes=2-4" } }));
        assert.equal(part.status, 206);
        assert.equal(part.headers.get("content-range"), "bytes 2-4/10");
        assert.equal(await part.text(), "234");
        const head = await files.serve("clips/loop.mp4", new Request(url, { method: "HEAD" }));
        assert.equal(head.headers.get("content-length"), "10");
        assert.equal(head.body, null);
        const etag = whole.headers.get("etag") ?? "";
        const cached = await files.serve("clips/loop.mp4", new Request(url, { headers: { "if-none-match": etag } }));
        assert.equal(cached.status, 304);
        assert.equal((await files.serve("clips/none.mp4", new Request(url))).status, 404);
        // A write that replaces the file after the path checks: the headers describe the bytes that are sent.
        await withFsReplaced(
          "open",
          (original, ...args) => {
            writeFileSync(join(dataDir, "package-data", "banner-pack", "clips", "loop.mp4"), "abc");
            return Reflect.apply(original, fsPromises, args);
          },
          async () => {
            const replaced = await files.serve("clips/loop.mp4", new Request(url));
            assert.equal(replaced.headers.get("content-length"), "3");
            assert.equal(await replaced.text(), "abc");
          },
        );
      },
    },
    {
      name: "serve's body reads the file as it is taken, and a cancel or a failed read ends it and closes the file",
      async run() {
        const dataDir = newDataDir();
        const files = filesFor(dataDir, installed("big-pack"));
        const bytes = new Uint8Array(1024 * 1024).map((_, index) => index % 251);
        await files.write("big.bin", bytes);
        const request = new Request("http://localhost/api/big-pack/big.bin");
        // The handle serve opens, and the stream it reads the file through.
        const served = async (onOpen: (handle: fsPromises.FileHandle) => void = () => undefined) => {
          let handle: fsPromises.FileHandle | undefined;
          let stream: { bytesRead: number } | undefined;
          let response: Response | undefined;
          await withFsReplaced(
            "open",
            async (original, ...args) => {
              const opened = (await Reflect.apply(original, fsPromises, args)) as fsPromises.FileHandle;
              const createReadStream = opened.createReadStream.bind(opened);
              opened.createReadStream = (options) => (stream = createReadStream(options));
              onOpen(opened);
              return (handle = opened);
            },
            async () => {
              response = await files.serve("big.bin", request);
            },
          );
          return { handle: handle!, stream: () => stream!, reader: response!.body!.getReader() };
        };
        const closed = async (handle: fsPromises.FileHandle) => {
          if (handle.fd === -1) return;
          let timer: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([
            new Promise((resolve) => handle.once("close", resolve)),
            new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("the file stays open")), 5_000))),
          ]).finally(() => clearTimeout(timer));
        };

        const whole = await served();
        const read: Uint8Array[] = [];
        for (let next = await whole.reader.read(); !next.done; next = await whole.reader.read()) read.push(next.value);
        assert.deepEqual(Buffer.concat(read), Buffer.from(bytes), "every byte, in order");
        await closed(whole.handle);

        const cancelled = await served();
        const first = await cancelled.reader.read();
        assert.equal(first.value?.byteLength, 64 * 1024, "one piece of the file");
        await new Promise((resolve) => setTimeout(resolve, 20));
        // The file stream keeps one piece ready, as on its own; the body asks for no more until it is read.
        assert.ok(cancelled.stream().bytesRead <= 128 * 1024, `read ${cancelled.stream().bytesRead} bytes ahead`);
        await cancelled.reader.cancel();
        await closed(cancelled.handle);
        assert.equal(cancelled.handle.fd, -1, "a cancel closes the file");

        const failure = new Error("the disk went away");
        let reads = 0;
        const failed = await served((handle) => {
          const readOnce = handle.read.bind(handle) as (...args: unknown[]) => Promise<unknown>;
          handle.read = ((...args: unknown[]) => {
            reads += 1;
            return reads === 1 ? readOnce(...args) : Promise.reject(failure);
          }) as typeof handle.read;
        });
        assert.equal((await failed.reader.read()).value?.byteLength, 64 * 1024);
        await assert.rejects(async () => {
          for (let next = await failed.reader.read(); !next.done; next = await failed.reader.read());
        }, failure);
        await closed(failed.handle);
        assert.equal(failed.handle.fd, -1, "a failed read closes the file");
      },
    },
    {
      name: "api.files needs the storage permission",
      async run() {
        const files = filesFor(newDataDir(), installed("no-storage", { permissions: ["routes"] }));
        await assert.rejects(() => files.write("a.txt", "x"), /"storage" permission/u);
        await assert.rejects(() => files.list(), /"storage" permission/u);
      },
    },
    {
      name: "a private write or append leaves a file only its owner can read",
      async run() {
        const dataDir = newDataDir();
        const files = filesFor(dataDir, installed("backup-pack"));
        await files.write("checkpoints/one.json", "{}", { private: true });
        await files.append("backups/archive.zip", "part one", { private: true });
        await files.append("backups/archive.zip", " and two", { private: true });
        await files.append("logs/plain.log", "shared\n");
        await files.append("logs/plain.log", "now private\n", { private: true });
        assert.equal(await files.readText("backups/archive.zip"), "part one and two");
        // Windows keeps its own access rules; there the option only has to write the file.
        if (process.platform !== "win32") {
          const mode = (path: string) => statSync(join(dataDir, "package-data", "backup-pack", path)).mode & 0o777;
          assert.equal(mode("checkpoints/one.json"), 0o600);
          assert.equal(mode("backups/archive.zip"), 0o600);
          assert.equal(mode("logs/plain.log"), 0o600, "appending privately makes an existing file private too");
        }
      },
    },
    {
      name: "api.media reads the Engine's pictures by URL, and a chat's only with chat-read",
      async run() {
        const engineDir = join(scratch, "engine");
        const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
        const put = (path: string, data: Uint8Array | string = png) => {
          mkdirSync(join(engineDir, ...path.split("/").slice(0, -1)), { recursive: true });
          writeFileSync(join(engineDir, ...path.split("/")), data);
        };
        put("avatars/hero.png");
        put("avatars/notes.png", "not a picture");
        put("avatars/npc/chat-1/guard.png");
        put("gallery/chat-1/scene.png");
        put("gallery/shared/shared.png");
        put("gallery/global/library.png");
        put("gallery/characters/char-1/sketch.png");
        put("gallery/personas/persona-1/selfie.png");
        mkdirSync(join(outside, "pictures"));
        writeFileSync(join(outside, "pictures", "stolen.png"), png);
        linkFolder(join(outside, "pictures"), join(engineDir, "gallery", "characters", "linked"));

        const media = createCapabilityMedia("reader", ["chat-read"]);
        const bytes = async (url: string) => [...((await media.read(url))?.bytes ?? [])];
        const hero = await media.read("/api/avatars/file/hero.png?v=2");
        assert.deepEqual([...(hero?.bytes ?? [])], [...png]);
        assert.equal(hero?.mimeType, "image/png");
        assert.equal(hero?.size, png.byteLength);
        assert.ok(Number.isInteger(hero?.lastModified) && hero.lastModified > 0);
        assert.deepEqual(await media.stat("/api/avatars/file/hero.png"), {
          mimeType: "image/png",
          size: png.byteLength,
          lastModified: hero.lastModified,
        });
        for (const url of [
          "/api/avatars/npc/chat-1/guard.png",
          "/api/gallery/file/chat-1/scene.png",
          "/api/gallery/file/chat-1/shared.png",
          "/api/global-gallery/file/library.png",
          "/api/characters/char-1/gallery/file/sketch.png",
          "/api/characters/personas/persona-1/gallery/file/selfie.png",
        ]) {
          assert.deepEqual(await bytes(url), [...png], url);
        }
        const mari = await media.read("/sprites/mari/Mari_profile.png");
        assert.equal(mari?.mimeType, "image/png", "Professor Mari's bundled sprite");
        assert.deepEqual(
          [...(mari?.bytes ?? [])],
          [...readFileSync(new URL("../../../packages/client/public/sprites/mari/Mari_profile.png", import.meta.url))],
        );
        for (const url of [
          "/api/avatars/file/missing.png",
          "/api/avatars/file/notes.png",
          "/api/avatars/file/..%2F..%2Fsecret.png",
          "/api/characters/linked/gallery/file/stolen.png",
          "/api/backgrounds/file/hero.png",
          "//elsewhere/api/avatars/file/hero.png",
          "https://example.com/api/avatars/file/hero.png",
          "avatars/hero.png",
        ]) {
          assert.equal(await media.read(url), null, url);
        }

        const cardsOnly = createCapabilityMedia("cards-only", []);
        assert.equal((await cardsOnly.read("/api/avatars/file/hero.png"))?.mimeType, "image/png");
        await assert.rejects(() => cardsOnly.read("/api/gallery/file/chat-1/scene.png"), /"chat-read" permission/u);
        await assert.rejects(() => cardsOnly.stat("/api/avatars/npc/chat-1/guard.png"), /"chat-read" permission/u);
      },
    },
    {
      name: "a package saves chat avatars and removes only the ones it saved",
      async run() {
        const npcFolder = join(scratch, "engine", "avatars", "npc");
        const webp = new Uint8Array([
          ...new TextEncoder().encode("RIFF"),
          0,
          0,
          0,
          0,
          ...new TextEncoder().encode("WEBP"),
        ]);
        const media = createCapabilityMedia("outfits", ["storage", "chat-read"]);
        const url = await media.saveChatAvatar("chat-2", webp);
        assert.match(url, /^\/api\/avatars\/npc\/chat-2\/outfits_[0-9a-f]{32}\.webp$/u);
        const name = url.split("/").pop() ?? "";
        assert.deepEqual([...readFileSync(join(npcFolder, "chat-2", name))], [...webp]);
        assert.equal((await media.read(url))?.mimeType, "image/webp");
        assert.notEqual(await media.saveChatAvatar("chat-2", webp), url, "every save gets a new name");

        await assert.rejects(() => media.saveChatAvatar("chat-2", new TextEncoder().encode("hello")), /PNG, JPEG/u);
        for (const chatId of ["", ".", "..", "../avatars", "a/b", "a\\b"]) {
          await assert.rejects(() => media.saveChatAvatar(chatId, webp), /invalid chat id/u, chatId);
        }
        const elsewhere = join(outside, "chat-avatars");
        mkdirSync(elsewhere, { recursive: true });
        linkFolder(elsewhere, join(npcFolder, "chat-linked"));
        await assert.rejects(() => media.saveChatAvatar("chat-linked", webp), /leads out of the data folder/u);
        assert.deepEqual(readdirSync(elsewhere), [], "nothing is written through a linked chat folder");

        mkdirSync(join(npcFolder, "chat-3"), { recursive: true });
        writeFileSync(join(npcFolder, "chat-3", "guard.png"), "engine portrait");
        writeFileSync(join(npcFolder, "chat-3", `someone-else_${"a".repeat(32)}.png`), "another package's");
        for (const other of [
          "/api/avatars/npc/chat-3/guard.png",
          `/api/avatars/npc/chat-3/someone-else_${"a".repeat(32)}.png`,
          `/api/avatars/file/outfits_${"a".repeat(32)}.png`,
        ]) {
          await assert.rejects(() => media.removeChatAvatar(other), /only a chat avatar it saved/u, other);
        }
        assert.deepEqual(readdirSync(join(npcFolder, "chat-3")).sort(), [
          "guard.png",
          `someone-else_${"a".repeat(32)}.png`,
        ]);
        assert.equal(await media.removeChatAvatar(url), true);
        assert.equal(existsSync(join(npcFolder, "chat-2", name)), false);
        assert.equal(await media.removeChatAvatar(url), false, "a picture already gone");

        const noStorage = createCapabilityMedia("outfits", ["chat-read"]);
        await assert.rejects(() => noStorage.saveChatAvatar("chat-2", webp), /"storage" permission/u);
        await assert.rejects(() => noStorage.removeChatAvatar(url), /"storage" permission/u);
      },
    },
    {
      name: "adoptLegacyFolder copies and checks every file once and keeps the old folder",
      async run() {
        const dataDir = newDataDir();
        const legacy = join(dataDir, "long-term-memory");
        mkdirSync(join(legacy, "vault", "characters"), { recursive: true });
        mkdirSync(join(legacy, "empty"));
        writeFileSync(join(legacy, "vault", "characters", "mira.json"), '{"name":"Mira"}');
        writeFileSync(join(legacy, "events.jsonl"), "a\nb\n");
        const old = new Date("2025-01-02T03:04:05.000Z");
        utimesSync(join(legacy, "events.jsonl"), old, old);
        linkFolder(outside, join(legacy, "link"));
        const pkg = installed("long-term-memory", { legacyDataFolders: ["long-term-memory"] });
        const files = filesFor(dataDir, pkg);

        const first = await files.adoptLegacyFolder("long-term-memory");
        assert.deepEqual(first, { status: "copied", files: 2, bytes: 19, skipped: ["link"] });
        assert.equal(await files.readText("vault/characters/mira.json"), '{"name":"Mira"}');
        assert.equal(await files.readText("events.jsonl"), "a\nb\n");
        assert.equal((await files.stat("events.jsonl"))?.lastModified, old.getTime(), "the copy keeps its date");
        assert.deepEqual(
          (await files.list()).map((file) => file.path),
          ["events.jsonl", "vault/characters/mira.json"],
          "the record of the copy is not one of the package's files",
        );
        assert.equal(readFileSync(join(legacy, "events.jsonl"), "utf8"), "a\nb\n", "the old folder stays");

        writeFileSync(join(legacy, "events.jsonl"), "changed later");
        const second = await files.adoptLegacyFolder("long-term-memory");
        assert.equal(second.status, "already-done");
        assert.equal(second.files, 2);
        assert.equal(await files.readText("events.jsonl"), "a\nb\n", "it runs once");

        // A package that already keeps files and never had the old folder: nothing to copy, decided once.
        const calls = filesFor(newDataDir(), installed("calls", { legacyDataFolders: ["call-sounds"] }));
        await calls.write("sounds/ring.ogg", "ring");
        assert.deepEqual(await calls.adoptLegacyFolder("call-sounds", { into: "sounds" }), {
          status: "nothing-to-copy",
          files: 0,
          bytes: 0,
          skipped: [],
        });
        assert.equal((await calls.adoptLegacyFolder("call-sounds", { into: "sounds" })).status, "already-done");
        assert.equal(await calls.readText("sounds/ring.ogg"), "ring");
      },
    },
    {
      name: "adoptLegacyFolder refuses folders the package did not own",
      async run() {
        const dataDir = newDataDir();
        mkdirSync(join(dataDir, "gallery", "quartermaster"), { recursive: true });
        const pkg = installed("gacha-forge", {
          legacyDataFolders: [
            "capability-package-data/gacha-forge",
            "capability-package-data/other-pack",
            "gallery/quartermaster",
            "long-term-memory",
            "shared-checkpoints",
            "Gallery/quartermaster",
            "Capability-Package-Data/other-pack",
            "Shared-Checkpoints",
          ],
        });
        const other = installed("other-pack", { legacyDataFolders: ["shared-checkpoints/old"] });
        const files = filesFor(dataDir, pkg, [other]);
        await assert.rejects(() => files.adoptLegacyFolder("not-declared"), /does not list it/u);
        await assert.rejects(() => files.adoptLegacyFolder("long-term-memory"), /Engine data folder/u);
        await assert.rejects(() => files.adoptLegacyFolder("gallery/quartermaster"), /Engine data folder/u);
        await assert.rejects(
          () => files.adoptLegacyFolder("capability-package-data/other-pack"),
          /another package's folder/u,
        );
        await assert.rejects(() => files.adoptLegacyFolder("shared-checkpoints"), /other-pack lists it too/u);
        // Windows and macOS take these for the folders above.
        await assert.rejects(() => files.adoptLegacyFolder("Gallery/quartermaster"), /Engine data folder/u);
        await assert.rejects(
          () => files.adoptLegacyFolder("Capability-Package-Data/other-pack"),
          /another package's folder/u,
        );
        await assert.rejects(() => files.adoptLegacyFolder("Shared-Checkpoints"), /other-pack lists it too/u);
        assert.equal((await files.adoptLegacyFolder("capability-package-data/gacha-forge")).status, "nothing-to-copy");
        const manifest = {
          schemaVersion: 2,
          id: "old-pack",
          name: "Old",
          version: "1.0.0",
          engine: { min: "2.3.0", maxExclusive: "3.0.0" },
          kind: ["agent"],
          entrypoints: { server: "server.mjs" },
          files: [{ path: "server.mjs", sha256: "0".repeat(64), bytes: 1 }],
          permissions: ["storage"],
          capabilityApi: { major: 1, minor: 866 },
          builtAgainst: { engineVersion: "2.3.0", engineCommit: "a".repeat(40) },
          legacyDataFolders: ["old-pack-data", "capability-package-data/old-pack"],
        };
        assert.deepEqual(capabilityPackageManifestSchema.parse(manifest).legacyDataFolders, manifest.legacyDataFolders);
        assert.throws(
          () => capabilityPackageManifestSchema.parse({ ...manifest, capabilityApi: { major: 1, minor: 865 } }),
          /capabilityApi 1\.866/u,
        );
        for (const folder of ["../outside", ".hidden", "/abs", "a//b", "a\\b"]) {
          assert.throws(
            () => capabilityPackageManifestSchema.parse({ ...manifest, legacyDataFolders: [folder] }),
            /path inside the data folder/u,
            `the manifest refuses ${folder}`,
          );
        }
      },
    },
    {
      name: "a failed copy leaves no copy and no record, and a later call copies again",
      async run() {
        if (process.platform === "win32" || process.getuid?.() === 0) {
          console.log("skip - an unreadable file needs POSIX permissions and a user other than root");
          return;
        }
        const dataDir = newDataDir();
        const legacy = join(dataDir, "slurp-checkpoints");
        mkdirSync(legacy);
        writeFileSync(join(legacy, "a.json"), "a");
        writeFileSync(join(legacy, "b.json"), "b");
        chmodSync(join(legacy, "b.json"), 0o000);
        const files = filesFor(dataDir, installed("slurp2", { legacyDataFolders: ["slurp-checkpoints"] }));
        try {
          await assert.rejects(() => files.adoptLegacyFolder("slurp-checkpoints"));
          const store = join(dataDir, "package-data", "slurp2");
          assert.deepEqual(readdirSync(store), [".marinara"], "the partial copy is gone");
          assert.equal(readFileSync(join(store, ".marinara", "legacy-folders.json"), "utf8"), "{}");
          assert.equal(statSync(join(legacy, "a.json")).size, 1, "the old folder is untouched");
        } finally {
          chmodSync(join(legacy, "b.json"), 0o600);
        }
        assert.equal((await files.adoptLegacyFolder("slurp-checkpoints")).files, 2);
      },
    },
    {
      name: "adopting into a path that is a file refuses and keeps the file",
      async run() {
        const dataDir = newDataDir();
        mkdirSync(join(dataDir, "call-sounds"));
        writeFileSync(join(dataDir, "call-sounds", "ring.ogg"), "old ring");
        const calls = filesFor(dataDir, installed("calls", { legacyDataFolders: ["call-sounds"] }));
        await calls.write("sounds", "the package's own file");
        const refusal = await calls
          .adoptLegacyFolder("call-sounds", { into: "sounds" })
          .catch((error: unknown) => error);
        assert.equal(await calls.readText("sounds"), "the package's own file", "the package's file is kept");
        assert.match(String(refusal), /"sounds" is a file/u, "the error names the file in the way");
        assert.equal(existsSync(join(dataDir, "package-data", "calls", ".marinara")), false, "no record is written");
        assert.equal(readFileSync(join(dataDir, "call-sounds", "ring.ogg"), "utf8"), "old ring");
      },
    },
    {
      name: "when removing a failed copy fails, the record stays and the next call removes the copy and adopts",
      async run() {
        const dataDir = newDataDir();
        const legacy = join(dataDir, "slurp-checkpoints");
        mkdirSync(legacy);
        writeFileSync(join(legacy, "a.json"), "a");
        writeFileSync(join(legacy, "b.json"), "b");
        const files = filesFor(dataDir, installed("slurp2", { legacyDataFolders: ["slurp-checkpoints"] }));
        const store = join(dataDir, "package-data", "slurp2");
        // The first file is copied, then the copy and its removal each fail once, as a locked file on Windows would.
        const copyFails = mock.method(fsPromises, "utimes", async () => {
          throw Object.assign(new Error("Fixture copy failure"), { code: "EIO" });
        });
        const removalFails = mock.method(fsPromises, "rm", async () => {
          throw Object.assign(new Error("Fixture removal failure"), { code: "EBUSY" });
        });
        syncBuiltinESMExports();
        try {
          await assert.rejects(
            () => files.adoptLegacyFolder("slurp-checkpoints", { into: "checkpoints" }),
            /copy failure/u,
          );
        } finally {
          copyFails.mock.restore();
          removalFails.mock.restore();
          syncBuiltinESMExports();
        }
        assert.equal(readdirSync(join(store, "checkpoints")).length, 1, "the partial copy is still there");
        assert.deepEqual(JSON.parse(readFileSync(join(store, ".marinara", "legacy-folders.json"), "utf8")), {
          "slurp-checkpoints": { state: "copying", into: "checkpoints" },
        });
        const adopted = await files.adoptLegacyFolder("slurp-checkpoints", { into: "checkpoints" });
        assert.equal(adopted.status, "copied");
        assert.equal(adopted.files, 2);
        assert.deepEqual(
          (await files.list()).map((file) => file.path),
          ["checkpoints/a.json", "checkpoints/b.json"],
        );
      },
    },
    {
      name: "when the package's folder cannot be listed to remove a failed copy, the record stays for the next call",
      async run() {
        const dataDir = newDataDir();
        const legacy = join(dataDir, "slurp-checkpoints");
        mkdirSync(legacy);
        writeFileSync(join(legacy, "a.json"), "a");
        writeFileSync(join(legacy, "b.json"), "b");
        const files = filesFor(dataDir, installed("slurp2", { legacyDataFolders: ["slurp-checkpoints"] }));
        const store = join(dataDir, "package-data", "slurp2");
        // The copy into the top of the folder fails after its first file, then listing the folder fails once.
        let copyFailed = false;
        await withFsReplaced(
          "readdir",
          (original, ...args) => {
            if (copyFailed && args[0] === store) {
              throw Object.assign(new Error("Fixture listing failure"), { code: "EMFILE" });
            }
            return Reflect.apply(original, fsPromises, args);
          },
          () =>
            withFsReplaced(
              "utimes",
              () => {
                copyFailed = true;
                throw Object.assign(new Error("Fixture copy failure"), { code: "EIO" });
              },
              () => assert.rejects(() => files.adoptLegacyFolder("slurp-checkpoints"), /copy failure/u),
            ),
        );
        assert.deepEqual(JSON.parse(readFileSync(join(store, ".marinara", "legacy-folders.json"), "utf8")), {
          "slurp-checkpoints": { state: "copying", into: "" },
        });
        const adopted = await files.adoptLegacyFolder("slurp-checkpoints");
        assert.equal(adopted.status, "copied");
        assert.deepEqual(
          (await files.list()).map((file) => file.path),
          ["a.json", "b.json"],
        );
      },
    },
    {
      name: "a failed merge into an imported copy removes only the files that still hold what it copied",
      async run() {
        const dataDir = newDataDir();
        const legacy = join(dataDir, "slurp-checkpoints");
        mkdirSync(legacy);
        const names = ["a.json", "b.json", "c.json", "d.json"];
        for (const name of names) writeFileSync(join(legacy, name), `old ${name}`);
        const store = join(dataDir, "package-data", "slurp2");
        const record = join(store, ".marinara", "legacy-folders.json");
        const imported = { "slurp-checkpoints": { state: "restored", into: "checkpoints", abandoned: {} } };
        mkdirSync(dirname(record), { recursive: true });
        writeFileSync(record, JSON.stringify(imported));
        const files = filesFor(dataDir, installed("slurp2", { legacyDataFolders: ["slurp-checkpoints"] }));
        const copies = join(store, "checkpoints");
        // The last file fails once the others are published, in whatever order the folder lists them. By then the
        // package has written one of them again, and another cannot be read.
        let published: string[] = [];
        await withFsReplaced(
          "open",
          (original, ...args) => {
            if (published[1] && args[0] === join(copies, published[1])) {
              throw Object.assign(new Error("Fixture read failure"), { code: "EIO" });
            }
            return Reflect.apply(original, fsPromises, args);
          },
          () =>
            withFsReplaced(
              "utimes",
              async (original, ...args) => {
                const now = existsSync(copies) ? readdirSync(copies) : [];
                if (now.length < names.length - 1) return Reflect.apply(original, fsPromises, args);
                await files.write(`checkpoints/${now[0]}`, "written by the package");
                published = now;
                throw Object.assign(new Error("Fixture copy failure"), { code: "EIO" });
              },
              () =>
                assert.rejects(
                  () => files.adoptLegacyFolder("slurp-checkpoints", { into: "checkpoints" }),
                  /copy failure/u,
                ),
            ),
        );
        const [rewritten, unreadable, untouched] = published as [string, string, string];
        assert.equal(await files.readText(`checkpoints/${rewritten}`), "written by the package", "its file is kept");
        assert.equal(await files.readText(`checkpoints/${unreadable}`), `old ${unreadable}`, "so is an unreadable one");
        assert.equal(existsSync(join(copies, untouched)), false, "a copy nobody touched is removed");
        assert.deepEqual(JSON.parse(readFileSync(record, "utf8")), imported, "the record stays for the next start");
        const { status, files: count } = await files.adoptLegacyFolder("slurp-checkpoints", { into: "checkpoints" });
        assert.deepEqual({ status, count }, { status: "copied", count: 2 }, "the next start copies what is missing");
        assert.equal(await files.readText(`checkpoints/${rewritten}`), "written by the package");
        for (const name of names) assert.equal(readFileSync(join(legacy, name), "utf8"), `old ${name}`);
      },
    },
    {
      name: "adoption refuses, before copying, a file api.files could not reach afterwards",
      async run() {
        const dataDir = newDataDir();
        const legacy = join(dataDir, "old-pack-data");
        mkdirSync(join(legacy, ".marinara"), { recursive: true });
        writeFileSync(join(legacy, "keep.json"), "k");
        writeFileSync(join(legacy, ".marinara", "state.json"), "s");
        const files = filesFor(dataDir, installed("old-pack", { legacyDataFolders: ["old-pack-data"] }));
        await assert.rejects(() => files.adoptLegacyFolder("old-pack-data"), /names the Engine's own folder/u);
        const store = join(dataDir, "package-data", "old-pack");
        assert.deepEqual(readdirSync(store), [".marinara"], "nothing is copied");
        assert.deepEqual(
          readdirSync(join(store, ".marinara")),
          ["legacy-folders.json"],
          "nor into the Engine's folder",
        );
        // Inside a folder of the package's the same name is an ordinary path.
        assert.equal((await files.adoptLegacyFolder("old-pack-data", { into: "old" })).files, 2);
        assert.equal(await files.readText("old/.marinara/state.json"), "s");
      },
    },
    {
      name: "a route on Request and Response answers through the Engine with its permission and sign-in checks",
      async run() {
        assert.ok(BACKUP_FOLDERS.includes("package-data"), "backups carry the packages' folders");
        const app = Fastify();
        try {
          const pkg = installed("web-pack");
          await registerCapabilityWebRoutes(
            app,
            pkg,
            [
              {
                method: "POST",
                path: "/echo/:name",
                handler: async (request, { params }) =>
                  Response.json({ name: params.name, body: await request.json(), query: new URL(request.url).search }),
              },
              { method: "POST", path: "/text", handler: async (request) => new Response(await request.text()) },
              {
                method: "GET",
                path: "/stream",
                handler: () =>
                  new Response(
                    new ReadableStream({
                      start(controller) {
                        controller.enqueue(new TextEncoder().encode("part one, "));
                        controller.enqueue(new TextEncoder().encode("part two"));
                        controller.close();
                      },
                    }),
                    { headers: { "content-type": "text/plain" } },
                  ),
              },
            ],
            { prefix: "/api/web-pack" },
          );
          await assert.rejects(
            () =>
              registerCapabilityWebRoutes(app, installed("no-routes", { permissions: ["storage"] }), [], {
                prefix: "/api/no-routes",
              }),
            /routes permission/u,
          );
          await assert.rejects(
            () => registerCapabilityWebRoutes(app, pkg, [], { prefix: "/api/elsewhere" }),
            /must be under \/api\/web-pack/u,
          );
          await app.ready();
          const headers = { "x-admin-secret": "package-web-route-secret" };
          const unsigned = await app.inject({ method: "POST", url: "/api/web-pack/echo/mira", payload: { a: 1 } });
          assert.equal(unsigned.statusCode, 403, "the Engine's sign-in check runs before the package");
          const echo = await app.inject({
            method: "POST",
            url: "/api/web-pack/echo/mira?x=1",
            headers,
            payload: { a: 1 },
          });
          assert.equal(echo.statusCode, 200);
          assert.deepEqual(echo.json(), { name: "mira", body: { a: 1 }, query: "?x=1" });
          // A JSON string stays JSON; plain text stays as it came.
          for (const payload of ['"hello"', '"true"']) {
            const json = await app.inject({
              method: "POST",
              url: "/api/web-pack/echo/mira",
              headers: { ...headers, "content-type": "application/json" },
              payload,
            });
            assert.equal(json.statusCode, 200, json.body);
            assert.equal(json.json().body, JSON.parse(payload));
          }
          const plain = await app.inject({
            method: "POST",
            url: "/api/web-pack/text",
            headers: { ...headers, "content-type": "text/plain" },
            payload: '"hello"',
          });
          assert.equal(plain.body, '"hello"');
          const streamed = await app.inject({ method: "GET", url: "/api/web-pack/stream", headers });
          assert.equal(streamed.statusCode, 200);
          assert.equal(streamed.body, "part one, part two");
        } finally {
          await app.close();
        }
      },
    },
    {
      // 1.868: what Gacha Forge's and Slurp's Fastify routes still needed.
      name: "a route reads the parsed body and query, may return a plain value, and takes any other body within its limit",
      async run() {
        const app = Fastify();
        try {
          await registerCapabilityWebRoutes(
            app,
            installed("moved-pack"),
            [
              {
                method: "POST",
                path: "/state",
                handler: (_request, { params, query, body }) => ({ params, query, body }),
              },
              { method: "POST", path: "/nothing", handler: () => undefined },
              {
                method: "POST",
                path: "/restore",
                bodyLimit: 16,
                handler: async (request, { body }) => ({
                  type: request.headers.get("content-type"),
                  bytes: [...new Uint8Array(await request.arrayBuffer())],
                  body: body ?? null,
                }),
              },
            ],
            { prefix: "/api/moved-pack" },
          );
          await registerCapabilityPrivilegedRoutes(
            app,
            installed("older-pack"),
            async (routes) => {
              routes.post("/restore", async () => ({ ok: true }));
            },
            { prefix: "/api/older-pack" },
          );
          await app.ready();
          const headers = { "x-admin-secret": "package-web-route-secret" };
          const state = await app.inject({
            method: "POST",
            url: "/api/moved-pack/state?day=1&tag=a&tag=b",
            headers,
            payload: { runId: "r1" },
          });
          assert.equal(state.statusCode, 200, state.body);
          assert.match(String(state.headers["content-type"]), /^application\/json/u);
          assert.deepEqual(state.json(), { params: {}, query: { day: "1", tag: ["a", "b"] }, body: { runId: "r1" } });
          const text = await app.inject({
            method: "POST",
            url: "/api/moved-pack/state",
            headers: { ...headers, "content-type": "text/plain" },
            payload: "hello",
          });
          assert.equal(text.json().body, "hello");
          const nothing = await app.inject({ method: "POST", url: "/api/moved-pack/nothing", headers });
          assert.equal(nothing.statusCode, 200);
          assert.equal(nothing.body, "");
          const zip = { ...headers, "content-type": "application/zip" };
          const upload = await app.inject({
            method: "POST",
            url: "/api/moved-pack/restore",
            headers: zip,
            payload: Buffer.from([80, 75, 3, 4]),
          });
          assert.equal(upload.statusCode, 200, upload.body);
          assert.deepEqual(upload.json(), { type: "application/zip", bytes: [80, 75, 3, 4], body: null });
          const tooLarge = await app.inject({
            method: "POST",
            url: "/api/moved-pack/restore",
            headers: zip,
            payload: Buffer.alloc(17),
          });
          assert.equal(tooLarge.statusCode, 413, "the route's body limit holds for a streamed body");
          // A Fastify route and a request no route matches answer as they did.
          const older = await app.inject({
            method: "POST",
            url: "/api/older-pack/restore",
            headers: zip,
            payload: Buffer.from([1]),
          });
          assert.equal(older.statusCode, 415);
          assert.equal(older.json().code, "FST_ERR_CTP_INVALID_MEDIA_TYPE");
          const missing = await app.inject({ method: "POST", url: "/api/nowhere", headers: zip, payload: "x" });
          assert.equal(missing.statusCode, 404);
        } finally {
          await app.close();
        }
      },
    },
    {
      name: "a package that moves a route onto a web route while the Engine runs gets any body type and its own limit",
      async run() {
        const zip = { "x-admin-secret": "package-web-route-secret", "content-type": "application/zip" };
        const olderRoute = async (routes: import("fastify").FastifyInstance) => {
          routes.post("/restore", { bodyLimit: 64 }, async () => ({ older: true }));
        };
        const webRoute = {
          method: "POST" as const,
          path: "/restore",
          bodyLimit: 16,
          handler: async (request: Request) => ({ bytes: (await request.arrayBuffer()).byteLength }),
        };
        // Fastify takes no parser once it listens. The Engine adds it before packages activate; without it, the move
        // waits for a restart instead of answering 415.
        const unprepared = Fastify();
        try {
          const stop = await registerCapabilityPrivilegedRoutes(unprepared, installed("late-pack"), olderRoute, {
            prefix: "/api/late-pack",
          });
          await unprepared.listen({ host: "127.0.0.1", port: 0 });
          await stop();
          await assert.rejects(
            () =>
              registerCapabilityWebRoutes(unprepared, installed("late-pack"), [webRoute], { prefix: "/api/late-pack" }),
            /must be restarted/u,
          );
        } finally {
          await unprepared.close();
        }
        const app = Fastify();
        try {
          acceptAnyBodyOnWebRoutes(app);
          const pkg = installed("live-pack");
          const stop = await registerCapabilityPrivilegedRoutes(app, pkg, olderRoute, { prefix: "/api/live-pack" });
          await app.listen({ host: "127.0.0.1", port: 0 });
          await stop();
          await registerCapabilityWebRoutes(app, pkg, [webRoute], { prefix: "/api/live-pack" });
          const upload = (size: number) =>
            app.inject({ method: "POST", url: "/api/live-pack/restore", headers: zip, payload: Buffer.alloc(size) });
          const fits = await upload(16);
          assert.equal(fits.statusCode, 200, fits.body);
          assert.deepEqual(fits.json(), { bytes: 16 });
          assert.equal((await upload(17)).statusCode, 413, "the web route's limit, not the first registration's 64");
        } finally {
          await app.close();
        }
      },
    },
    {
      name: "a body only a web route takes never reaches a Fastify route that replaced it during the request",
      async run() {
        const app = Fastify();
        try {
          acceptAnyBodyOnWebRoutes(app);
          const pkg = installed("swap-pack");
          const prefix = { prefix: "/api/swap-pack" };
          let parsed!: () => void;
          let release!: () => void;
          const reached = new Promise<void>((resolve) => (parsed = resolve));
          const gate = new Promise<void>((resolve) => (release = resolve));
          // The first registration's preHandler stays on the Fastify route and holds the request after parsing.
          const stopOlder = await registerCapabilityPrivilegedRoutes(
            app,
            pkg,
            async (routes) => {
              const preHandler = async () => {
                parsed();
                await gate;
              };
              routes.post("/restore", { preHandler }, async () => ({ older: true }));
            },
            prefix,
          );
          await stopOlder();
          const stopWeb = await registerCapabilityWebRoutes(
            app,
            pkg,
            [{ method: "POST", path: "/restore", handler: () => ({ web: true }) }],
            prefix,
          );
          await app.ready();
          const pending = app.inject({
            method: "POST",
            url: "/api/swap-pack/restore",
            headers: { "x-admin-secret": "package-web-route-secret", "content-type": "application/zip" },
            payload: Buffer.from([80, 75, 3, 4]),
          });
          await reached;
          await stopWeb();
          await registerCapabilityPrivilegedRoutes(
            app,
            pkg,
            async (routes) => {
              routes.post("/restore", async (request) => ({ reachedFastify: typeof request.body }));
            },
            prefix,
          );
          release();
          const answer = await pending;
          assert.equal(answer.statusCode, 415, answer.body);
        } finally {
          await app.close();
        }
      },
    },
    {
      // 1.869: Calls' clips and soundboard sounds play in <video> and Audio, which send no admin secret.
      name: "a media route skips the package gate for GET and HEAD, only on GET, and only while it stays one",
      async run() {
        const app = Fastify();
        try {
          const pkg = installed("media-pack");
          const prefix = { prefix: "/api/media-pack" };
          const served: string[] = [];
          const clip = (request: Request) => {
            served.push(request.method);
            return new Response("clip", { headers: { "content-type": "video/mp4" } });
          };
          const list = () => ({ clips: ["clip"] });
          await assert.rejects(
            () =>
              registerCapabilityWebRoutes(
                app,
                pkg,
                [{ method: "POST", path: "/up", media: true, handler: clip }],
                prefix,
              ),
            /cannot be a media route/u,
          );
          // An Engine-wide preHandler, like the ones in app.ts, holds a request between the gate and the handler.
          const holds = new Map<string, { arrive: () => void; gate: Promise<void> }>();
          const hold = (id: string) => {
            let arrive!: () => void;
            let release!: () => void;
            const arrived = new Promise<void>((resolve) => (arrive = resolve));
            holds.set(id, { arrive, gate: new Promise<void>((resolve) => (release = resolve)) });
            return { arrived, release };
          };
          app.addHook("preHandler", async (request) => {
            const held = holds.get(String(request.headers["x-hold"]));
            if (held) {
              held.arrive();
              await held.gate;
            }
          });
          // Fastify keeps the hooks of a route's first registration, so a path first served the older way keeps the gate.
          const stopOlder = await registerCapabilityPrivilegedRoutes(
            app,
            pkg,
            async (routes) => {
              const preHandler = async (_request: unknown, reply: import("fastify").FastifyReply) =>
                reply.send({ secret: "private" });
              routes.get("/older", { preHandler }, async () => "older");
            },
            prefix,
          );
          await stopOlder();
          const stopGated = await registerCapabilityWebRoutes(
            app,
            pkg,
            [{ method: "GET", path: "/shared", handler: list }],
            prefix,
          );
          const stopMedia = await registerCapabilityWebRoutes(
            app,
            pkg,
            [
              { method: "GET", path: "/clip", media: true, handler: clip },
              { method: "GET", path: "/list", handler: list },
              { method: "GET", path: "/held", media: true, handler: clip },
              { method: "GET", path: "/older", media: true, handler: clip },
            ],
            prefix,
          );
          const stopSharedMedia = await registerCapabilityWebRoutes(
            app,
            pkg,
            [{ method: "GET", path: "/shared", media: true, handler: clip }],
            prefix,
          );
          await app.ready();
          // No admin secret, as a <video> element sends; loopback needs it here (MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK).
          const get = (path: string, headers: Record<string, string> = {}) =>
            app.inject({ method: "GET", url: `/api/media-pack${path}`, headers });
          const media = await get("/clip");
          assert.equal(media.statusCode, 200, media.body);
          assert.equal(media.body, "clip");
          // HEAD shares the GET route's gate.
          assert.equal((await app.inject({ method: "HEAD", url: "/api/media-pack/clip" })).statusCode, 200);
          assert.deepEqual(served, ["GET", "HEAD"]);
          assert.equal((await app.inject({ method: "HEAD", url: "/api/media-pack/list" })).statusCode, 403);
          assert.equal((await get("/list")).statusCode, 403);
          const older = await get("/older");
          assert.equal(older.statusCode, 403, "the first registration's preHandler stays behind the gate");
          assert.doesNotMatch(older.body, /private/u);
          assert.equal((await get("/shared")).statusCode, 200);
          await stopSharedMedia();
          assert.equal(
            (await get("/shared")).statusCode,
            403,
            "a released media registration leaves no way around the gate",
          );
          const ending = hold("ended");
          const ended = get("/held", { "x-hold": "ended" });
          await ending.arrived;
          await stopMedia();
          ending.release();
          const endedAnswer = await ended;
          assert.equal(endedAnswer.statusCode, 403, "the media registration ended, so the gate runs at dispatch");
          assert.equal(endedAnswer.body.includes("clip"), false);
          const stopHeldMedia = await registerCapabilityWebRoutes(
            app,
            pkg,
            [{ method: "GET", path: "/held", media: true, handler: clip }],
            prefix,
          );
          const takeover = hold("taken");
          const taken = get("/held", { "x-hold": "taken" });
          await takeover.arrived;
          await stopHeldMedia();
          await registerCapabilityWebRoutes(app, pkg, [{ method: "GET", path: "/held", handler: clip }], prefix);
          takeover.release();
          const takenOver = await taken;
          assert.equal(
            takenOver.statusCode,
            403,
            "an ordinary handler took the path over, so the gate runs at dispatch",
          );
          assert.equal(takenOver.body.includes("clip"), false);
          await stopGated();
        } finally {
          await app.close();
        }
      },
    },
    {
      // #11068: Fastify's HEAD route measured a returned Response before unwrapping it and answered 500.
      name: "HEAD answers a web route with the status and headers GET gets, and reads no body",
      async run() {
        const app = Fastify();
        try {
          const pkg = installed("head-pack");
          const files = filesFor(newDataDir(), pkg);
          await files.write("clips/loop.mp4", "0123456789");
          let cancelled = 0;
          await registerCapabilityWebRoutes(
            app,
            pkg,
            [
              {
                method: "GET",
                path: "/stream",
                handler: () =>
                  new Response(
                    new ReadableStream({
                      start(controller) {
                        controller.enqueue(new TextEncoder().encode("streamed"));
                        controller.close();
                      },
                      cancel() {
                        cancelled += 1;
                      },
                    }),
                    { status: 203, headers: { "content-type": "text/plain", "content-length": "8", "x-pack": "head" } },
                  ),
              },
              {
                method: "GET",
                path: "/clip",
                handler: (request) => files.serve("clips/loop.mp4", request, { contentType: "video/mp4" }),
              },
              { method: "GET", path: "/json", handler: () => ({ ok: true }) },
            ],
            { prefix: "/api/head-pack" },
          );
          await app.ready();
          const ask = (method: "GET" | "HEAD", path: string, headers: Record<string, string> = {}) =>
            app.inject({
              method,
              url: `/api/head-pack${path}`,
              headers: { "x-admin-secret": "package-web-route-secret", ...headers },
            });
          // Only the framing headers depend on whether a body follows.
          const comparable = (headers: Record<string, unknown>) => {
            const { date: _date, connection: _connection, "transfer-encoding": _framing, ...rest } = headers;
            return rest;
          };
          const etag = String((await ask("GET", "/clip")).headers.etag);
          const requests: [string, Record<string, string>?][] = [
            ["/stream"],
            ["/clip"],
            ["/clip", { range: "bytes=2-4" }],
            ["/clip", { "if-none-match": etag }],
            ["/json"],
          ];
          for (const [path, headers] of requests) {
            const get = await ask("GET", path, headers);
            const head = await ask("HEAD", path, headers);
            const label = `${path} ${JSON.stringify(headers ?? {})}`;
            assert.equal(head.statusCode, get.statusCode, `${label}: ${head.body}`);
            assert.deepEqual(comparable(head.headers), comparable(get.headers), label);
            assert.equal(head.body, "", label);
          }
          assert.equal(cancelled, 1, "HEAD cancels the stream instead of reading it");
        } finally {
          await app.close();
        }
      },
    },
    {
      name: "a package that kept its activation context cannot turn its routes back on after it stopped",
      async run() {
        const id = "stopped-routes";
        const source = `export async function activate(context) {
  globalThis.__stoppedRoutesApi = context.api;
  await context.api.registerRoutes([{ method: "GET", path: "/hello", handler: () => new Response("live") }], {
    prefix: "/api/${id}",
  });
}
`;
        installPackages([{ id, server: source, phoneServer: null }]);
        const app = Fastify();
        try {
          await capabilityModuleRuntime.activatePackage(app, id);
          await app.ready();
          const hello = () =>
            app.inject({ url: `/api/${id}/hello`, headers: { "x-admin-secret": "package-web-route-secret" } });
          assert.equal((await hello()).body, "live");
          await capabilityModuleRuntime.deactivatePackage(id);
          assert.equal((await hello()).statusCode, 404);
          const api = (
            globalThis as {
              __stoppedRoutesApi?: {
                registerRoutes(routes: unknown[], options: { prefix: string }): Promise<unknown>;
                registerPrivilegedRoutes(
                  routes: (app: { get(path: string, handler: () => string): void }) => Promise<void>,
                  options: { prefix: string },
                ): Promise<unknown>;
              };
            }
          ).__stoppedRoutesApi;
          assert.ok(api);
          assert.equal(typeof (api as { media?: { read?: unknown } }).media?.read, "function", "api.media is there");
          await assert.rejects(
            () =>
              api.registerRoutes([{ method: "GET", path: "/hello", handler: () => new Response("stale") }], {
                prefix: `/api/${id}`,
              }),
            /activation ended/u,
          );
          await assert.rejects(
            () =>
              api.registerPrivilegedRoutes(async (routes) => routes.get("/hello", () => "stale"), {
                prefix: `/api/${id}`,
              }),
            /activation ended/u,
          );
          assert.equal((await hello()).statusCode, 404, "the route stays off");
        } finally {
          await capabilityModuleRuntime.stop();
          await app.close();
        }
      },
    },
    {
      name: "a start writes installed.json once for all it changed, at once for a failure, and never when nothing changed",
      async run() {
        const states = (packages: { id: string; status: string; readiness?: string }[]) =>
          packages.map(({ id, status, readiness }) => `${id} ${status} ${readiness}`);
        // What the last package of a start finds in the file, and what the Engine answers it.
        const found: { file: string[]; engine: string[] }[] = [];
        const look = async () => {
          const file = states(JSON.parse(readFileSync(registry, "utf8")).packages);
          found.push({ file, engine: states(await capabilityPackageManager.installed()) });
        };
        Object.assign(globalThis, { __lookAtRegistry: look });
        const install = (second: string) =>
          installPackages([
            { id: "first", server: "export const activate = () => {};", phoneServer: null },
            { id: "second", server: second, phoneServer: null },
            { id: "third", server: "export const activate = () => globalThis.__lookAtRegistry();", phoneServer: null },
          ]);
        /** Starts the packages as the Engine's start does, and answers how often that wrote installed.json. */
        const writesOfStart = async () => {
          let writes = 0;
          const app = Fastify();
          try {
            await withFsReplaced(
              "rename",
              (rename, from, to) => {
                if (to === registry) writes += 1;
                return rename(from as string, to as string);
              },
              () => capabilityModuleRuntime.start(app),
            );
          } finally {
            await capabilityModuleRuntime.stop();
            await app.close();
          }
          return writes;
        };

        install("export const activate = () => {};");
        assert.equal(await writesOfStart(), 1, "three packages that never ran are ready");
        const ready = readFileSync(registry, "utf8");
        const allReady = ["first active ready", "second active ready", "third active ready"];
        assert.deepEqual(states(JSON.parse(ready).packages), allReady);
        assert.equal(await writesOfStart(), 0, "they are ready again");
        assert.equal(readFileSync(registry, "utf8"), ready);

        install('export const activate = () => { throw new Error("no luck"); };');
        found.length = 0;
        assert.equal(await writesOfStart(), 2, "the failure, then what else changed");
        const onTheWay = ["first active ready", "second error error", "third active pending"];
        assert.deepEqual(found, [{ file: onTheWay, engine: onTheWay }], "a crash now would not lose the failure");
        const { packages } = JSON.parse(readFileSync(registry, "utf8"));
        assert.deepEqual(states(packages), ["first active ready", "second error error", "third active ready"]);
        assert.deepEqual([packages[1].error, packages[1].readinessError], ["no luck", "no luck"]);
        assert.equal(await writesOfStart(), 0, "the failed package is not started again");
      },
    },
    {
      name: "a package whose state cannot be written after it started alone does not keep running",
      async run() {
        const id = "unsaved";
        installPackages([{ id, server: "export const activate = () => {};", phoneServer: null }]);
        const before = readFileSync(registry, "utf8");
        const app = Fastify();
        const running = () => capabilityModuleRuntime.runtimeState().live.includes(id);
        const refusal = Object.assign(new Error("no space left"), { code: "ENOSPC" });
        const start = () => capabilityModuleRuntime.activatePackage(app, id);
        try {
          await withFsReplaced(
            "rename",
            (rename, from, to) => {
              if (to === registry) throw refusal;
              return rename(from as string, to as string);
            },
            () => assert.rejects(start(), refusal),
          );
          assert.equal(running(), false);
          assert.equal(readFileSync(registry, "utf8"), before);
          assert.equal((await capabilityPackageManager.installed())[0]!.readiness, "pending", "as the file says");
          await meeting(start, start, { refusal });
          assert.equal(running(), true, "a second start of it, made meanwhile, keeps running");
        } finally {
          await capabilityModuleRuntime.stop();
          await app.close();
        }
      },
    },
    {
      name: "two installs at once are both in installed.json",
      async run() {
        installPackages([]);
        await meeting(
          () => installWorld("vale"),
          () => installWorld("moor"),
        );
        assert.deepEqual(listed(), ["moor 1.0.0 ready", "vale 1.0.0 ready"]);
      },
    },
    {
      name: "a change to installed.json that cannot be written does not stop the next one",
      async run() {
        installPackages([]);
        await installWorld("vale");
        const refusal = Object.assign(new Error("no space left"), { code: "ENOSPC" });
        await meeting(
          () => installWorld("vale", "2.0.0"),
          () => installWorld("moor"),
          { refusal },
        );
        assert.deepEqual(listed(), ["moor 1.0.0 ready", "vale 1.0.0 ready"]);
      },
    },
    {
      name: "an install while a start writes its packages' states keeps both",
      async run() {
        installPackages(["first", "second"].map((id) => ({ id, server: quiet, phoneServer: null })));
        await meeting(startAndStop, () => installWorld("vale"));
        assert.deepEqual(listed(), ["first 1.0.0 ready", "second 1.0.0 ready", "vale 1.0.0 ready"]);
      },
    },
    {
      name: "an install while a failed update goes back to its earlier version keeps both",
      async run() {
        installPackages([{ id: "updated", server: quiet, phoneServer: null }]);
        // The update has none of its files, so it cannot start, and the first write of the start takes it back.
        rewriteRecord("updated", (record) => ({
          ...record,
          version: "2.0.0",
          manifest: { ...record.manifest, version: "2.0.0" },
          previousVersion: "1.0.0",
        }));
        await meeting(startAndStop, () => installWorld("vale"));
        assert.deepEqual(listed(), ["updated 1.0.0 ready", "vale 1.0.0 ready"]);
      },
    },
    {
      name: "a removal while the files check marks another package keeps both",
      async run() {
        installPackages(["broken", "unwanted"].map((id) => ({ id, server: quiet, phoneServer: null })));
        rewriteRecord("broken", (record) => ({
          ...record,
          readiness: "ready",
          manifest: {
            ...record.manifest,
            entrypoints: { agents: "agents.json" },
            files: [{ path: "agents.json", bytes: 1, sha256: "0".repeat(64) }],
          },
        }));
        await meeting(
          () => capabilityPackageManager.agentDefinitions(),
          () => capabilityPackageManager.uninstall("unwanted"),
        );
        assert.deepEqual(listed(), ["broken 1.0.0 error"]);
        assert.match(readRegistryFile()[0]!.readinessError!, /Reinstall it/u);
      },
    },
    {
      name: "two saves of package states at once leave the newest, and one marked during a write waits for the next save",
      async run() {
        installPackages(["first", "second"].map((id) => ({ id, server: quiet, phoneServer: null })));
        capabilityPackageManager.markRuntimeReadiness("second", "registered");
        await meeting(
          () => saveReadiness("first", "registered"),
          () => saveReadiness("second", "ready"),
        );
        assert.deepEqual(listed(), ["first 1.0.0 registered", "second 1.0.0 ready"]);

        await meeting(
          () => saveReadiness("first", "ready"),
          async () => capabilityPackageManager.markRuntimeReadiness("second", "registered"),
        );
        assert.deepEqual(listed(), ["first 1.0.0 ready", "second 1.0.0 ready"]);
        const { readiness } = (await capabilityPackageManager.installed()).find(({ id }) => id === "second")!;
        assert.equal(readiness, "registered", "the Engine answers it before it is saved");
        await capabilityPackageManager.saveRuntimeStates();
        assert.deepEqual(listed(), ["first 1.0.0 ready", "second 1.0.0 registered"]);
      },
    },
    {
      name: "a save of package states that cannot be written does not drop the state another save is about to write",
      async run() {
        installPackages(["first", "second"].map((id) => ({ id, server: quiet, phoneServer: null })));
        const refusal = Object.assign(new Error("no space left"), { code: "ENOSPC" });
        let refused = false;
        // Both saves wait for the install, so the second package is marked before the first save writes.
        await meeting(
          () => installWorld("vale"),
          () =>
            withFsReplaced(
              "rename",
              (rename, from, to) => {
                if (to !== registry || refused) return rename(from as string, to as string);
                refused = true;
                throw refusal;
              },
              async () => {
                const first = assert.rejects(saveReadiness("first", "ready"), refusal);
                await Promise.all([first, saveReadiness("second", "ready")]);
              },
            ),
        );
        assert.deepEqual(listed(), ["first 1.0.0 pending", "second 1.0.0 ready", "vale 1.0.0 ready"]);
      },
    },
    {
      name: "a cleanup of old versions while an update is installed leaves the update its files",
      async run() {
        installPackages([]);
        await installWorld("vale");
        await meeting(
          () => installWorld("vale", "2.0.0"),
          () => capabilityPackageManager.pruneVersions(),
        );
        assert.deepEqual(listed(), ["vale 2.0.0 ready"]);
        assert.deepEqual(readdirSync(join(versionsFolder, "vale")).sort(), ["1.0.0", "2.0.0"]);
      },
    },
    {
      name: "an install of a package while it is being removed leaves the install its files",
      async run() {
        installPackages([]);
        await installWorld("vale");
        const folder = join(versionsFolder, "vale");
        await meeting(
          () => capabilityPackageManager.uninstall("vale"),
          () => installWorld("vale", "2.0.0"),
          { step: "rm", at: folder },
        );
        assert.deepEqual(listed(), ["vale 2.0.0 ready"]);
        assert.deepEqual(existsSync(folder) && readdirSync(folder), ["2.0.0"]);
      },
    },
    {
      name: "a removal names the agents of the version it removed, when that one changed while it waited",
      async run() {
        installPackages([{ id: "updated", server: quiet, phoneServer: null }]);
        const folder = join(versionsFolder, "updated");
        for (const version of ["1.0.0", "2.0.0"]) {
          const agent = {
            id: `agent-of-${version[0]}`,
            name: "Agent",
            description: "",
            phase: "parallel",
            enabledByDefault: false,
            category: "misc",
            defaultPromptTemplate: "",
          };
          const agents = Buffer.from(JSON.stringify([agent]));
          const sha256 = createHash("sha256").update(agents).digest("hex");
          rewriteRecord("updated", (record) => {
            const manifest = {
              ...record.manifest,
              version,
              entrypoints: { agents: "agents.json" },
              files: [{ path: "agents.json", bytes: agents.byteLength, sha256 }],
            };
            mkdirSync(join(folder, version), { recursive: true });
            writeFileSync(join(folder, version, "agents.json"), agents);
            writeFileSync(join(folder, version, "manifest.json"), JSON.stringify(manifest));
            return { ...record, version, manifest, ...(version === "2.0.0" ? { previousVersion: "1.0.0" } : {}) };
          });
        }
        let removed: Awaited<ReturnType<typeof capabilityPackageManager.uninstall>> = false;
        await meeting(
          () => capabilityPackageManager.rollbackRuntime("updated"),
          async () => (removed = await capabilityPackageManager.uninstall("updated")),
        );
        assert.partialDeepStrictEqual(removed, { version: "1.0.0", agentIds: ["updated", "agent-of-1"] });
        assert.deepEqual(listed(), []);
        assert.equal(existsSync(folder), false);
      },
    },
    {
      name: "a manifest names a phone server only beside a server, from capability API 1.877 on",
      run() {
        const manifest = (minor: number, entrypoints: Record<string, string>, schemaVersion = 2) => {
          const files = installedPackageFiles([{ phoneServer: "" }]);
          const { packages } = JSON.parse(new TextDecoder().decode(files.get("capability-packages/installed.json")));
          const [{ manifest }] = packages;
          const { capabilityApi: _api, builtAgainst, ...rest } = manifest;
          const version = schemaVersion === 2 ? { capabilityApi: { major: 1, minor }, builtAgainst } : {};
          return capabilityPackageManifestSchema.safeParse({ ...rest, ...version, schemaVersion, entrypoints });
        };
        const both = { server: "server.mjs", phoneServer: PHONE_SERVER_FILE };
        const accepted = manifest(877, both);
        assert.ok(accepted.success, JSON.stringify(accepted.error?.issues));
        assert.deepEqual(accepted.data.entrypoints, both);
        assert.ok(manifest(0, { server: "server.mjs" }).success, "a server alone needs no newer version");
        const refusals: [ReturnType<typeof manifest>, RegExp][] = [
          [manifest(876, both), /requires schemaVersion 2 and capabilityApi 1\.877/u],
          [manifest(877, both, 1), /requires schemaVersion 2 and capabilityApi 1\.877/u],
          [manifest(877, { phoneServer: PHONE_SERVER_FILE }), /is a build of entrypoints\.server/u],
        ];
        for (const [refused, message] of refusals) {
          assert.deepEqual(
            refused.error?.issues.map(({ path }) => path.join(".")),
            ["entrypoints.phoneServer"],
          );
          assert.match(refused.error!.issues[0]!.message, message);
        }
      },
    },
    {
      name: "the phone server builder names everything a phone cannot run, each with the file that has it",
      async run() {
        const folder = join(scratch, "refused-package");
        mkdirSync(folder);
        const write = (name: string, lines: string[]) => writeFileSync(join(folder, name), lines.join("\n"));
        write("entry.mjs", [
          'import { connect } from "node:net";',
          'import { cpus, tmpdir } from "node:os";',
          'import * as util from "node:util";',
          'import { open } from "./beside.mjs";',
          'import "a-package-nobody-has";',
          "export async function activate(context) {",
          "  await import(context.name);",
          "  return [connect, cpus, tmpdir, util.inspect, open];",
          "}",
        ]);
        write("beside.mjs", [
          'import dns from "dns";',
          "export const settings = await Promise.resolve({});",
          'export const open = async () => [dns, (await import("sharp")).default, import.meta.dirname];',
        ]);
        const refused = (await buildPackagePhoneServer({
          entry: join(folder, "entry.mjs"),
          absWorkingDir: folder,
        }).catch((error: unknown) => error)) as Error & { problems: string[] };
        assert.match(refused.message, /^A phone cannot run entry\.mjs:\n/u);
        assert.deepEqual(refused.problems, [
          "beside.mjs:2: top-level await, which a file loaded as one script cannot have",
          "beside.mjs:3: import.meta, of which a phone has only import.meta.url",
          'entry.mjs:5: Could not resolve "a-package-nobody-has"',
          "entry.mjs:7: an import() of something the build cannot see, so it is not bundled",
          "node:dns (imported by beside.mjs): no stand-in in platform-web/node/",
          "node:net (imported by entry.mjs): no stand-in in platform-web/node/",
          "node:os (imported by entry.mjs): its web version or stand-in lacks cpus",
          "node:util (imported by entry.mjs): its web version or stand-in lacks inspect",
          "sharp (imported by beside.mjs): a phone never loads this package",
        ]);

        // An entry's own build may drop a TypeScript import nothing uses and leave a package outside on purpose; only the second
        // is missing on a phone.
        write("kept.ts", [
          'import { unused } from "./dropped.mjs";',
          'import { z } from "zod";',
          "export const activate = () => z;",
        ]);
        write("dropped.mjs", ["export const unused = 1;"]);
        const dropped = {
          name: "dropped",
          setup: (build: PluginBuild) =>
            build.onResolve({ filter: /dropped/ }, () => ({ path: join(folder, "dropped.mjs"), sideEffects: false })),
        };
        const kept = { entry: join(folder, "kept.ts"), absWorkingDir: folder, plugins: [dropped] };
        assert.match((await buildPackagePhoneServer(kept)).text, /ZodError/u);
        await assert.rejects(buildPackagePhoneServer({ ...kept, external: ["zod"] }), {
          problems: ["zod (imported by kept.ts): left out of the file"],
        });

        // Options a package's own build may use, which cannot make a phone file, are refused too.
        const waits = { ...kept, entry: join(folder, "beside.mjs") };
        await assert.rejects(
          buildPackagePhoneServer({ ...waits, supported: { "top-level-await": false } }),
          /^Error: A phone cannot run beside\.mjs:\nbeside\.mjs:2: top-level await/u,
        );
        await assert.rejects(
          buildPackagePhoneServer({ ...kept, outfile: join(folder, "out.js"), legalComments: "external" }),
          /without an output path/u,
        );
      },
    },
    {
      name: "a computer runs a package's own server and leaves its phone server out of the runtime copy",
      async run() {
        // Only a phone reads the phone file, so one that could not even be parsed changes nothing here.
        installPackages([{ phoneServer: "not a script (" }]);
        const app = Fastify();
        try {
          await capabilityModuleRuntime.activatePackage(app, PHONE_PACKAGE_ID);
          await app.ready();
          const facts = await app.inject({
            url: `/api/${PHONE_PACKAGE_ID}/facts`,
            headers: { "x-admin-secret": "package-web-route-secret" },
          });
          assert.equal(facts.statusCode, 200, facts.body);
          const { beside, note } = facts.json();
          assert.deepEqual(
            beside.filter((name: string) => name !== "node_modules"),
            ["manifest.json", "note.txt", "server.mjs"],
          );
          assert.equal(note.trim(), "Read beside the server.");
        } finally {
          await capabilityModuleRuntime.stop();
          await app.close();
        }
      },
    },
    {
      name: "on a phone a package runs its phone server file, and one without it, or whose file fails, stays off",
      async run() {
        // The phone build swaps platform/capability-runtime-snapshots.ts for its web version; a second copy of the
        // package runtime is loaded here with that swap, beside the computer's. The Engine's own awaits are Node's here:
        // e2e/web-core-bed/package-server.bed.ts runs the same on the whole phone build in a browser.
        const id = "echo-route";
        const source = `import { AsyncLocalStorage } from "node:async_hooks";
const caller = new AsyncLocalStorage();
export async function activate(context) {
  globalThis.__echoRouteActivations = (globalThis.__echoRouteActivations ?? 0) + 1;
  await context.api.registerRoutes(
    [
      {
        method: "POST",
        path: "/echo/:name",
        handler: (request, { params }) =>
          caller.run(params.name, async () => {
            const bytes = await request.arrayBuffer();
            await new Promise((resolve) => setTimeout(resolve, 5));
            return new Response(new TextDecoder().decode(bytes) + " for " + caller.getStore());
          }),
      },
    ],
    { prefix: "/api/${id}" },
  );
}
`;
        const activations = () => (globalThis as { __echoRouteActivations?: number }).__echoRouteActivations ?? 0;
        const echo = async (app: ReturnType<typeof Fastify>, name: string) => {
          const answer = await app.inject({
            method: "POST",
            url: `/api/${id}/echo/${name}`,
            headers: { "x-admin-secret": "package-web-route-secret", "content-type": "application/octet-stream" },
            payload: Buffer.from("bytes from the client"),
          });
          return answer.statusCode === 200 ? answer.body : answer.statusCode;
        };
        const twoAtOnce = ["bytes from the client for one", "bytes from the client for two"];
        /** Activates the package on `runtime`, then hands over what its route answers two requests at once. */
        const answersOn = async (runtime: typeof capabilityModuleRuntime) => {
          const app = Fastify();
          try {
            await runtime.activatePackage(app, id);
            await app.ready();
            return await Promise.all([echo(app, "one"), echo(app, "two")]);
          } finally {
            await runtime.stop();
            await app.close();
          }
        };
        installPackages([{ id, server: source, phoneServer: null }]);
        assert.deepEqual(await answersOn(capabilityModuleRuntime), twoAtOnce, "on a computer");
        assert.equal(activations(), 1);

        const PHONE = "?phone";
        registerHooks({
          resolve(specifier, context, nextResolve) {
            const resolved = nextResolve(specifier, context);
            const snapshots = "/packages/server/src/platform/capability-runtime-snapshots.ts";
            return context.parentURL?.endsWith(PHONE) && resolved.url.endsWith(snapshots)
              ? { ...resolved, url: resolved.url.replace(snapshots, snapshots.replace("/platform/", "/platform-web/")) }
              : resolved;
          },
        });
        const phone: typeof capabilityModuleRuntime = (
          await import(
            `../../../packages/server/src/services/capability-packages/capability-module-runtime.service.ts${PHONE}`
          )
        ).capabilityModuleRuntime;
        assert.notEqual(phone, capabilityModuleRuntime, "a second copy of the runtime");
        const stored = async () => (await capabilityPackageManager.installed())[0]!;

        const refusing = Fastify();
        try {
          await assert.rejects(phone.activatePackage(refusing, id), {
            code: "ERR_NOT_AVAILABLE_ON_DEVICE",
            message: `Test package ${id} has no phone version yet, so its server code is not available on this device.`,
          });
          await refusing.ready();
          assert.equal(await echo(refusing, "one"), 404, "no route is made");
        } finally {
          await phone.stop();
          await refusing.close();
        }
        assert.equal(activations(), 1, "the package's activate() never ran on the phone");
        assert.equal((await stored()).status, "active", "a computer still runs it");

        const entry = join(scratch, "echo-route.mjs");
        writeFileSync(entry, source);
        const { text: phoneServer, builtins } = await buildPackagePhoneServer({ entry });
        assert.deepEqual(builtins, ["node:async_hooks"]);
        installPackages([{ id, server: source, phoneServer }]);
        assert.deepEqual(await answersOn(phone), twoAtOnce, "on a phone");
        assert.equal(activations(), 2);
        assert.equal((await stored()).readiness, "ready");

        // Every built-in with a stand-in answers a package's require, by both of its names.
        const nodeFolder = new URL("../../../packages/server/src/platform-web/node/", import.meta.url);
        const standIns = readdirSync(nodeFolder, { recursive: true, encoding: "utf8" })
          .filter((name) => name.endsWith(".ts") && name !== "globals.ts")
          .flatMap((name) => [name.replaceAll("\\", "/").slice(0, -3)])
          .flatMap((name) => [name, `node:${name}`]);
        const asking = `for (const name of ${JSON.stringify(standIns)}) require(name);`;
        installPackages([{ id, server: source, phoneServer: `${asking}\nexports.activate = () => {};` }]);
        assert.deepEqual(await answersOn(phone), [404, 404]);

        for (const [failing, message] of [
          ['require("node:net");\nexports.activate = () => {};', /^echo-route@1\.0\.0 needs node:net/u],
          ['exports.activate = () => { throw new Error("no luck"); };', /^no luck$/u],
        ] as const) {
          installPackages([{ id, server: source, phoneServer: failing }]);
          await assert.rejects(answersOn(phone), (error: Error) => {
            assert.match(error.message, message);
            assert.match(error.stack!, /marinara-package\/echo-route@1\.0\.0\/phone-server\.js/u);
            return true;
          });
          const { status, error, readiness } = await stored();
          assert.deepEqual([status, readiness], ["error", "error"], "a package's own failure, as on a computer");
          assert.match(error!, message);
        }
      },
    },
  ]);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
