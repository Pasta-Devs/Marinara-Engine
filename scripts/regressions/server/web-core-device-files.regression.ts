// The phone build's files (#11270). A web view reads and writes files only asynchronously, so the phone build puts a
// file layer (platform-web/device-files.ts) under Node's fs calls, over storage the app hands over, and the table
// store waits for the files it reads synchronously (platform-web/file-table-disk.ts). Here the real store, its plain
// file modules and the fs stand-ins are bundled through the phone build's switch in build mode, so no Node module is
// left, and run over an in-memory backend (fixtures/device-files-backend.ts). The same work runs on Node with a real
// folder, and the two must agree:
// - one table of fs calls (fixtures/device-files-operations.ts) gives the same values and errors on both;
// - the store, writing chats with messages, edits and deletes, leaves the same files byte for byte (the clock is set
//   aside where it is written: the manifest's savedAt, the migration notice's times, a quarantined file's name), and
//   each build opens what the other wrote;
// - start-up asks the backend for the files Node reads at start-up and no lazy chat file but the messages it indexes,
//   and opening a chat asks for that chat's files only; no synchronous read anywhere finds a file not made readable;
// - a second start reads the index the first one kept, and of the message files only those that changed since;
// - recovery from a lone .bak, a leftover temporary file and a malformed file ends as on Node, and so does the shard
//   migration of a data folder from before it, fresh or stopped halfway;
// - a flushed write survives the app being dropped, a refused write reaches the store's flush as a full disk does on
//   Node, and synchronous changes reach the backend in order, the host's wait ending when they have;
// - a refused mkdir, rm, rename or write leaves the names and the readable bytes as a failed call leaves Node's disk,
//   and start-up's message index holds one shard at a time however fast the storage answers;
// - a change the storage made and still refused is shown as made, no exclusive create replaces what it left, and a burst
//   of refusals costs work in line with its length.
// It also measures what the layer holds: the file list per 1,000 files, and a chat's bytes around its load.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import * as nodeFsPromises from "node:fs/promises";
import * as nodeFs from "node:fs";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { bundleWithSwitch } from "../../web-core-switch.mjs";
import { filesInFolder, MemoryBackend } from "../fixtures/device-files-backend.ts";
import { PHONE_DIFFERS, runSteps, STEPS, type FileModules, type Outcome } from "../fixtures/device-files-operations.ts";
import { runRandomSequences, seedsToRun } from "../fixtures/device-files-random.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { loadPhoneBundle } from "../fixtures/phone-bundle.ts";
import { makeTempStore } from "../fixtures/temp-store.ts";

if (process.env.MARINARA_EAGER_STORAGE === "1" || process.env.MARINARA_EAGER_STORAGE === "true") {
  // Eager storage reads every chat at start-up, which changes what start-up reads; the rest is covered without it.
  console.log("Device file regressions skipped: MARINARA_EAGER_STORAGE is set.");
} else {
  await main();
}

type Row = Record<string, unknown>;
type Scenario = typeof import("../fixtures/device-files-store-scenario.ts");
type DeviceFiles = typeof import("../../../packages/server/src/platform-web/device-files.ts");
type Phone = {
  deviceFiles: DeviceFiles;
  shipped: typeof import("../../../packages/server/src/platform-web/shipped-files.ts");
  fs: typeof nodeFs;
  fsp: typeof nodeFsPromises;
  atomicWrite: typeof import("../../../packages/server/src/platform/atomic-write.ts");
  loadScenario: () => Promise<Scenario>;
};

async function main() {
  const temp = makeTempStore("web-core-device-files");
  process.env.LOG_LEVEL = "silent";
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const computer: Scenario = await import("../fixtures/device-files-store-scenario.ts");
  const { LAZY_UNIT_TABLES } = await import("../../../packages/server/src/db/file-table-store.ts");
  const { encodeShardKey } = await import("../../../packages/server/src/platform/shard-file-names.ts");

  const PHONE_DATA = "/data";
  /** The random sequences CI runs (seeds 1 to this). */
  const RANDOM_SEQUENCES = 1500;

  // ── The phone bundle ──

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
          `provideHostSettings(${JSON.stringify({ DATA_DIR: PHONE_DATA, LOG_LEVEL: "silent" })});\n`,
        resolveDir: root,
        loader: "js",
      }));
    },
  };
  // As the app starts: settings first, then the files, then the core, which loadScenario() loads. The logger loads
  // before the rest of the core, as in core-entry.ts: entered through config/runtime-config.ts, their import cycle
  // would read LOG_LEVEL before platform-web/env.ts puts the settings in place. It loads the shared package's schemas
  // with it, most of a phone's start here, so a case that starts no store does without.
  // regression-layout: source-path the phone bundle's entry names the core modules it bundles; no source is read as text.
  const entry = [
    'import "host-hand-over";',
    'export * as deviceFiles from "./packages/server/src/platform-web/device-files.ts";',
    'export * as shipped from "./packages/server/src/platform-web/shipped-files.ts";',
    'export * as fs from "node:fs";',
    'export * as fsp from "node:fs/promises";',
    'export * as atomicWrite from "./packages/server/src/platform/atomic-write.ts";',
    "export const loadScenario = async () => {",
    '  await import("./packages/server/src/lib/logger.ts");',
    '  return import("./scripts/regressions/fixtures/device-files-store-scenario.ts");',
    "};",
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
    { root, mode: "build" },
  );
  const bundleText = result.outputFiles[0]!.text;
  /** A fresh phone: its own layer and store, as after the app starts again. */
  const startPhone = () => loadPhoneBundle<Phone>(bundleText);
  /** A phone whose files are open on `backend`. */
  const openPhone = async (backend: MemoryBackend) => {
    const phone = await startPhone();
    await phone.deviceFiles.openDeviceFiles(backend, PHONE_DATA);
    return phone;
  };

  // ── Node's side ──

  const scratch = realpathSync(mkdtempSync(join(tmpdir(), "marinara-device-files-")));
  let folders = 0;
  /** A data folder for Node's store, which createFileNativeDB opens from here on. */
  const useNodeFolder = (from?: string) => {
    folders += 1;
    const dir = join(scratch, `node-${folders}`);
    if (from) cpSync(from, dir, { recursive: true });
    else mkdirSync(dir, { recursive: true });
    process.env.FILE_STORAGE_DIR = join(dir, "storage");
    return dir;
  };

  // The manifest's savedAt is the clock when it was written, the storage migration notice holds when it ran
  // (migratedAt, updatedAt), and a quarantined file's name carries the time it was set aside. Everything else must
  // match byte for byte.
  const normalizedFiles = (files: Map<string, Uint8Array>) =>
    new Map(
      [...files].map(([path, bytes]) => {
        const name = path.replace(/\.corrupt-[0-9TZ-]+/u, ".corrupt-<time>");
        if (/(?:^|\/)storage-migration-notice\.json(?:\.bak)?$/u.test(path)) {
          const text = Buffer.from(bytes).toString("utf8");
          assert.match(text, /migratedAt/u, `${path} says when the migration ran`);
          return [name, text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/gu, "<time>")];
        }
        if (!/(?:^|\/)manifest\.json(?:\.bak)?$/u.test(path)) return [name, Buffer.from(bytes).toString("base64")];
        const manifest = JSON.parse(Buffer.from(bytes).toString("utf8")) as { savedAt?: string };
        assert.match(String(manifest.savedAt), /^\d{4}-\d{2}-\d{2}T/u, `${path} has a savedAt`);
        return [name, JSON.stringify({ ...manifest, savedAt: "<time>" })];
      }),
    );
  const assertSameFiles = (node: Map<string, Uint8Array>, phone: Map<string, Uint8Array>) => {
    const left = normalizedFiles(node);
    const right = normalizedFiles(phone);
    assert.deepEqual([...right.keys()].sort(), [...left.keys()].sort());
    for (const [path, content] of left) assert.equal(right.get(path), content, `${path} differs`);
  };
  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const lazy = (path: string) => LAZY_UNIT_TABLES.has(path.split("/")[2] ?? "") && path.split("/").length === 4;
  /** A phone over an empty backend, for refusing the backend's calls one by one. */
  const refusingPhone = async () => {
    const backend = new MemoryBackend();
    const phone = await openPhone(backend);
    const stored = (path: string) => {
      const bytes = backend.files.get(path);
      return bytes ? Buffer.from(bytes).toString("utf8") : null;
    };
    /** Refuses each call named, the first time the storage gets to it. */
    const refuseOnce = (...calls: string[]) => {
      const left = new Set(calls);
      backend.refuse = (call) => left.delete(call);
    };
    return {
      backend,
      phone,
      fs: phone.fs,
      fsp: phone.fsp,
      flush: () => phone.deviceFiles.flushDeviceFiles(),
      at: (path: string) => (path ? `${PHONE_DATA}/${path}` : PHONE_DATA),
      stored,
      refuseOnce,
    };
  };

  // The Node data every later case starts from.
  const nodeWritten = useNodeFolder();
  await computer.writeChats();

  try {
    await runNamedCases([
      {
        name: "the store and its file modules build for the phone with no Node module left, over the fs stand-ins",
        run: () => {
          assert.deepEqual(found.missing, []);
          const unchanged = new Set(found.unchanged.map((use: { module: string }) => use.module));
          for (const module of ["durable-file.ts", "files.ts", "data-layout.ts", "shard-file-names.ts"]) {
            assert.ok(unchanged.has(`packages/server/src/platform/${module}`), `${module} runs unchanged`);
          }
          const webVersions = new Set(found.webVersions.map((use: { webVersion: string }) => use.webVersion));
          assert.ok(webVersions.has("packages/server/src/platform-web/file-table-disk.ts"));
          assert.ok(webVersions.has("packages/server/src/platform-web/writer-lease.ts"));
          const standIns = new Set(found.standIns.map((use: { builtin: string }) => use.builtin));
          assert.ok(standIns.has("node:fs") && standIns.has("node:fs/promises"));
        },
      },
      {
        name: "every fs call the store and the file modules make gives Node's value or error on the phone",
        run: async () => {
          const nodeRoot = join(scratch, "fs-steps");
          mkdirSync(nodeRoot);
          const nodeModules = { fs: nodeFs, fsp: nodeFsPromises };
          const onNode = await runSteps(STEPS, nodeModules, nodeRoot, async () => () => undefined);
          const backend = new MemoryBackend();
          const phone = await openPhone(backend);
          const ready = async (paths: string[]) => {
            const lease = await phone.deviceFiles.makeReadable(paths);
            return () => lease.release();
          };
          const onPhone = await runSteps(STEPS, { fs: phone.fs, fsp: phone.fsp }, PHONE_DATA, ready);
          const differing = STEPS.filter((step) => !isDeepStrictEqual(onPhone[step.name], onNode[step.name])).map(
            (step) => ({ step: step.name, node: onNode[step.name], phone: onPhone[step.name] }),
          );
          assert.deepEqual(differing, []);
          if (process.platform === "win32") {
            console.log("Skipped on Windows, which answers them differently:", STEPS.filter((s) => s.posixOnly).length);
          }
          // What the steps left is the same on disk and in the app's storage.
          await phone.deviceFiles.flushDeviceFiles();
          if (process.platform !== "win32") {
            assertSameFiles(filesInFolder(join(nodeRoot, "ops")), backend.filesUnder("ops"));
            // The layer's temporary folder (node:os's tmpdir() on the phone) is made in storage when it opens.
            assert.deepEqual([...backend.folders].sort(), [
              phone.deviceFiles.TEMPORARY_FOLDER,
              "ops",
              "ops/a",
              "ops/a/b",
            ]);
          }
          // Where a phone has no such feature, it answers as a file system without it does on Node.
          const nodeDiffers = await runSteps(PHONE_DIFFERS, nodeModules, nodeRoot, async () => () => undefined);
          const phoneDiffers = await runSteps(PHONE_DIFFERS, { fs: phone.fs, fsp: phone.fsp }, PHONE_DATA, ready);
          for (const step of PHONE_DIFFERS) {
            assert.deepEqual(phoneDiffers[step.name], step.phone, step.name);
            const node = nodeDiffers[step.name] as Outcome;
            if (step.name.startsWith("unlinkSync")) {
              assert.ok("code" in node && ["EISDIR", "EPERM"].includes(node.code), JSON.stringify(node));
            } else assert.ok(process.platform === "win32" || "value" in node, `${step.name}: ${JSON.stringify(node)}`);
          }
          assert.deepEqual(phone.deviceFiles.deviceFileStats().notReadyReads, []);
          assert.equal(backend.mostAtOnce, 1);
        },
      },
      {
        name: "a synchronous read finds a file's bytes only while it is readable, never old ones, and names the file",
        run: async () => {
          const backend = new MemoryBackend();
          const phone = await openPhone(backend);
          const path = `${PHONE_DATA}/settings.json`;
          await phone.fsp.writeFile(path, "first", "utf8");
          const notReady = (error: unknown) => {
            const { name, code, path: named } = error as { name: string; code: string; path: string };
            assert.deepEqual([name, code, named], ["FileNotReadyError", "ERR_DEVICE_FILE_NOT_READY", path]);
            return true;
          };
          assert.throws(() => phone.fs.readFileSync(path, "utf8"), notReady);
          const lease = await phone.deviceFiles.makeReadable([path]);
          assert.equal(phone.fs.readFileSync(path, "utf8"), "first");
          await phone.fsp.writeFile(path, "second", "utf8");
          assert.equal(phone.fs.readFileSync(path, "utf8"), "second");
          phone.fs.writeFileSync(path, "third");
          assert.equal(phone.fs.readFileSync(path, "utf8"), "third");
          lease.release();
          assert.throws(() => phone.fs.readFileSync(path, "utf8"), notReady);
          assert.deepEqual(phone.deviceFiles.deviceFileStats().notReadyReads, [path, path]);
          // The small files read synchronously outside the store stay readable from the start, written or not.
          phone.fs.mkdirSync(`${PHONE_DATA}/backgrounds`);
          phone.fs.mkdirSync(`${PHONE_DATA}/game-assets`);
          const KEPT = [
            "parameter-refusals.json",
            "backgrounds/organization.json",
            "backgrounds/meta.json",
            "game-assets/meta.json",
            "game-assets/manifest.json",
            "game-assets/.default-assets-seeded.sha256",
            ".remote-login.json",
            ".encryption-key",
          ];
          for (const kept of KEPT) {
            const at = `${PHONE_DATA}/${kept}`;
            phone.fs.writeFileSync(`${at}.tmp`, `{"kept":"${kept}"}`, { flag: "wx" });
            phone.fs.renameSync(`${at}.tmp`, at);
            assert.equal(phone.fs.readFileSync(at, "utf8"), `{"kept":"${kept}"}`);
          }
          await phone.deviceFiles.flushDeviceFiles();
          const reopened = await openPhone(backend);
          for (const kept of KEPT) {
            assert.equal(reopened.fs.readFileSync(`${PHONE_DATA}/${kept}`, "utf8"), `{"kept":"${kept}"}`);
          }
        },
      },
      {
        name: "the shipped files answer as Node does for the same folder, refuse every change as a read-only disk does, and copy out one at a time",
        run: async () => {
          // The same files on Node's disk and handed to a phone, which places them under /shipped-test.
          const nodeShipped = join(scratch, "shipped");
          const nodeOut = join(scratch, "copied-out");
          mkdirSync(nodeOut);
          const big = Uint8Array.from({ length: 300_000 }, (_, index) => (index * 7) & 255);
          const contents: Record<string, string | Uint8Array> = {
            "readme.txt": "shipped text\n",
            "pack/one.json": '{"one":1}',
            "pack/big.bin": big,
            "pack/large.bin": big.subarray(1000),
            "pack/empty.txt": "",
            "pack/deep/two.json": '{"two":2}',
          };
          for (const [path, content] of Object.entries(contents)) {
            mkdirSync(join(nodeShipped, dirname(path)), { recursive: true });
            writeFileSync(join(nodeShipped, path), content);
          }
          const manifest = {
            builtAt: "2026-12-01T00:00:00.000Z",
            files: Object.keys(contents).map((path) => ({
              path: `shipped-test/${path}`,
              size: readFileSync(join(nodeShipped, path)).byteLength,
            })),
          };
          const appReads = { files: 0, inFlight: 0, most: 0 };
          const appFiles = {
            manifest,
            async read(path: string) {
              appReads.files += 1;
              appReads.inFlight += 1;
              appReads.most = Math.max(appReads.most, appReads.inFlight);
              try {
                await tick();
                return new Uint8Array(readFileSync(join(nodeShipped, path.slice("shipped-test/".length))));
              } finally {
                appReads.inFlight -= 1;
              }
            },
          };
          const phone = await startPhone();
          phone.shipped.provideShippedFiles(appFiles);
          const backend = new MemoryBackend();
          await phone.deviceFiles.openDeviceFiles(backend, PHONE_DATA);
          const { deviceFileStats, makeReadable, flushDeviceFiles } = phone.deviceFiles;

          type Side = {
            modules: FileModules;
            root: string;
            out: string;
            ready: (paths: string[]) => Promise<() => void>;
          };
          type Step = {
            name: string;
            reads?: string[];
            run: (modules: FileModules, at: (path: string) => string, out: (path: string) => string) => unknown;
          };
          const node: Side = {
            modules: { fs: nodeFs, fsp: nodeFsPromises },
            root: nodeShipped,
            out: nodeOut,
            ready: async () => () => undefined,
          };
          const onPhone: Side = {
            modules: { fs: phone.fs, fsp: phone.fsp },
            root: "/shipped-test",
            out: PHONE_DATA,
            ready: async (paths) => {
              const lease = await makeReadable(paths);
              return () => lease.release();
            },
          };
          /** A step's value or error on one side, with its shipped folder written <shipped> and its data folder <data>. */
          const outcome = async (side: Side, step: Step): Promise<Outcome> => {
            const at = (path: string) => `${side.root}/${path}`;
            const out = (path: string) => `${side.out}/${path}`;
            const clean = (value: unknown): unknown =>
              typeof value === "string"
                ? value.split(side.out).join("<data>").split(side.root).join("<shipped>").split("\\").join("/")
                : Array.isArray(value)
                  ? value.map(clean)
                  : value === undefined
                    ? "undefined"
                    : value;
            const done = await side.ready((step.reads ?? []).map(at));
            try {
              return { value: clean(await step.run(side.modules, at, out)) };
            } catch (error) {
              const { code, syscall, message } = error as { code?: string; syscall?: string; message: string };
              return {
                code: code ?? (error as Error).name,
                ...(syscall ? { syscall } : {}),
                message: clean(message) as string,
              };
            } finally {
              done();
            }
          };
          const shape = (value: nodeFs.Stats | undefined) =>
            value && {
              isFile: value.isFile(),
              isDirectory: value.isDirectory(),
              isSymbolicLink: value.isSymbolicLink(),
              size: value.isFile() ? value.size : "folder",
              type: (value.mode & 0o170000).toString(8),
            };
          const typed = (value: nodeFs.Dirent[]) =>
            value
              .map((entry) => `${entry.name} ${entry.isDirectory() ? "folder" : entry.isFile() ? "file" : "other"}`)
              .sort();
          const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

          // Names, sizes, listings, reads and copies out: Node's answers for its folder.
          const ANSWERED: Step[] = [
            {
              name: "existsSync a file, a folder and a missing name",
              run: ({ fs }, at) => [
                fs.existsSync(at("readme.txt")),
                fs.existsSync(at("pack")),
                fs.existsSync(at("pack/none")),
              ],
            },
            { name: "statSync a file", run: ({ fs }, at) => shape(fs.statSync(at("pack/one.json"))) },
            { name: "statSync a folder", run: ({ fs }, at) => shape(fs.statSync(at("pack/deep"))) },
            { name: "lstatSync a file", run: ({ fs }, at) => shape(fs.lstatSync(at("pack/big.bin"))) },
            { name: "stat an empty file", run: async ({ fsp }, at) => shape(await fsp.stat(at("pack/empty.txt"))) },
            { name: "statSync a missing name", run: ({ fs }, at) => fs.statSync(at("pack/none")) },
            {
              name: "statSync a missing name, asked not to throw",
              run: ({ fs }, at) => fs.statSync(at("pack/none"), { throwIfNoEntry: false }),
            },
            { name: "readdirSync a folder", run: ({ fs }, at) => fs.readdirSync(at("pack")).sort() },
            {
              name: "readdirSync a folder with types",
              run: ({ fs }, at) => typed(fs.readdirSync(at("pack"), { withFileTypes: true })),
            },
            {
              name: "readdir a folder with types",
              run: async ({ fsp }, at) => typed(await fsp.readdir(at("pack/deep"), { withFileTypes: true })),
            },
            { name: "readdirSync a file", run: ({ fs }, at) => fs.readdirSync(at("readme.txt")) },
            { name: "readFile as text", run: ({ fsp }, at) => fsp.readFile(at("pack/one.json"), "utf8") },
            { name: "readFile the bytes", run: async ({ fsp }, at) => sha(await fsp.readFile(at("pack/big.bin"))) },
            {
              name: "readFile an empty file",
              run: async ({ fsp }, at) => (await fsp.readFile(at("pack/empty.txt"))).length,
            },
            { name: "readFile a folder", run: ({ fsp }, at) => fsp.readFile(at("pack")) },
            { name: "readFile a missing name", run: ({ fsp }, at) => fsp.readFile(at("pack/none")) },
            {
              name: "readFileSync a file made readable",
              reads: ["pack/deep/two.json"],
              run: ({ fs }, at) => fs.readFileSync(at("pack/deep/two.json"), "utf8"),
            },
            { name: "readFileSync an empty file", run: ({ fs }, at) => fs.readFileSync(at("pack/empty.txt"), "utf8") },
            { name: "readFileSync a missing name", run: ({ fs }, at) => fs.readFileSync(at("pack/none")) },
            { name: "realpathSync a file", run: ({ fs }, at) => fs.realpathSync(at("pack/one.json")) },
            {
              name: "copyFileSync out",
              run: async ({ fs, fsp }, at, out) => {
                fs.copyFileSync(at("pack/one.json"), out("one.json"));
                return [fs.statSync(out("one.json")).size, await fsp.readFile(out("one.json"), "utf8")];
              },
            },
            {
              name: "copyFile out, and read the copy",
              run: async ({ fsp }, at, out) => {
                await fsp.copyFile(at("pack/big.bin"), out("big.bin"));
                return sha(await fsp.readFile(out("big.bin")));
              },
            },
            {
              name: "copyFileSync out an empty file",
              run: async ({ fs, fsp }, at, out) => {
                fs.copyFileSync(at("pack/empty.txt"), out("empty.txt"));
                return (await fsp.readFile(out("empty.txt"))).length;
              },
            },
            {
              name: "copyFileSync out, exclusive, onto a file there",
              run: ({ fs }, at, out) => fs.copyFileSync(at("readme.txt"), out("one.json"), fs.constants.COPYFILE_EXCL),
            },
            {
              name: "copyFileSync out into a missing folder",
              run: ({ fs }, at, out) => fs.copyFileSync(at("readme.txt"), out("none/readme.txt")),
            },
            {
              name: "copyFileSync a missing name",
              run: ({ fs }, at, out) => fs.copyFileSync(at("pack/none"), out("none.txt")),
            },
            // What a read-only disk answers as any disk does: the name decides before the disk is asked to change.
            { name: "writeFileSync onto a folder", run: ({ fs }, at) => fs.writeFileSync(at("pack"), "x") },
            { name: "mkdirSync an existing folder", run: ({ fs }, at) => fs.mkdirSync(at("pack")) },
            { name: "mkdirSync a file", run: ({ fs }, at) => fs.mkdirSync(at("readme.txt")) },
            {
              name: "mkdirSync recursive on an existing folder",
              run: ({ fs }, at) => fs.mkdirSync(at("pack/deep"), { recursive: true }),
            },
            {
              name: "mkdirSync recursive on a file",
              run: ({ fs }, at) => fs.mkdirSync(at("readme.txt"), { recursive: true }),
            },
            { name: "rmSync a folder without recursive", run: ({ fs }, at) => fs.rmSync(at("pack")) },
            { name: "unlinkSync a missing name", run: ({ fs }, at) => fs.unlinkSync(at("pack/none")) },
            { name: "rmdirSync a missing name", run: ({ fs }, at) => fs.rmdirSync(at("pack/none")) },
            {
              name: "rm a missing name, forced",
              run: ({ fsp }, at) => fsp.rm(at("pack/none"), { recursive: true, force: true }),
            },
          ];
          const answers = async (side: Side) => {
            const outcomes: Record<string, Outcome> = {};
            for (const step of ANSWERED) outcomes[step.name] = await outcome(side, step);
            return outcomes;
          };
          const onNode = await answers(node);
          const phoneAnswers = await answers(onPhone);
          assert.deepEqual(
            ANSWERED.filter((step) => !isDeepStrictEqual(phoneAnswers[step.name], onNode[step.name])).map((step) => ({
              step: step.name,
              node: onNode[step.name],
              phone: phoneAnswers[step.name],
            })),
            [],
          );
          // Times are the build's; "/" lists the data folder and the shipped files beside it.
          assert.equal(phone.fs.statSync("/shipped-test/pack/one.json").mtime.toISOString(), manifest.builtAt);
          assert.deepEqual(phone.fs.readdirSync("/"), ["data", "shipped-test"]);

          // Every change to a shipped name is refused as a read-only disk refuses it (EROFS, from Node on a read-only
          // mount), whichever side of the data folder the other name is on. Moving a file out across disks would be
          // EXDEV on Node; nothing in the core moves a shipped file, so the phone keeps to one answer.
          phone.fs.writeFileSync(`${PHONE_DATA}/mine.txt`, "mine");
          await flushDeviceFiles();
          const tree = async () => {
            const files: Record<string, string> = {};
            for (const path of Object.keys(contents)) {
              const at = `/shipped-test/${path}`;
              files[path] = `${phone.fs.statSync(at).size} ${sha(await phone.fsp.readFile(at))}`;
            }
            return {
              files,
              listed: ["", "pack", "pack/deep"].map((folder) => phone.fs.readdirSync(`/shipped-test/${folder}`)),
            };
          };
          const before = await tree();
          const callsBefore = backend.calls.length;
          const REFUSED: Array<Step & { syscall: string; path: string; dest?: string }> = [
            {
              name: "writeFileSync a shipped file",
              syscall: "open",
              path: "<shipped>/readme.txt",
              run: ({ fs }, at) => fs.writeFileSync(at("readme.txt"), "x"),
            },
            {
              name: "writeFileSync a new name in a shipped folder",
              syscall: "open",
              path: "<shipped>/pack/new.txt",
              run: ({ fs }, at) => fs.writeFileSync(at("pack/new.txt"), "x"),
            },
            {
              name: "writeFile a shipped file",
              syscall: "open",
              path: "<shipped>/pack/one.json",
              run: ({ fsp }, at) => fsp.writeFile(at("pack/one.json"), "x"),
            },
            {
              name: "appendFile a shipped file",
              syscall: "open",
              path: "<shipped>/pack/one.json",
              run: ({ fsp }, at) => fsp.appendFile(at("pack/one.json"), "x"),
            },
            {
              name: "mkdirSync in a shipped folder",
              syscall: "mkdir",
              path: "<shipped>/pack/new",
              run: ({ fs }, at) => fs.mkdirSync(at("pack/new")),
            },
            {
              name: "mkdirSync recursive in a shipped folder",
              syscall: "mkdir",
              path: "<shipped>/pack/new/deeper",
              run: ({ fs }, at) => fs.mkdirSync(at("pack/new/deeper"), { recursive: true }),
            },
            {
              name: "mkdir in a shipped folder",
              syscall: "mkdir",
              path: "<shipped>/pack/new",
              run: ({ fsp }, at) => fsp.mkdir(at("pack/new")),
            },
            {
              name: "unlinkSync a shipped file",
              syscall: "unlink",
              path: "<shipped>/readme.txt",
              run: ({ fs }, at) => fs.unlinkSync(at("readme.txt")),
            },
            {
              name: "unlink a shipped file",
              syscall: "unlink",
              path: "<shipped>/pack/big.bin",
              run: ({ fsp }, at) => fsp.unlink(at("pack/big.bin")),
            },
            {
              name: "rmSync a shipped file",
              syscall: "rm",
              path: "<shipped>/readme.txt",
              run: ({ fs }, at) => fs.rmSync(at("readme.txt")),
            },
            {
              name: "rmSync a shipped folder, recursive",
              syscall: "rm",
              path: "<shipped>/pack",
              run: ({ fs }, at) => fs.rmSync(at("pack"), { recursive: true }),
            },
            {
              name: "rm a shipped folder, recursive and forced",
              syscall: "rm",
              path: "<shipped>/pack/deep",
              run: ({ fsp }, at) => fsp.rm(at("pack/deep"), { recursive: true, force: true }),
            },
            {
              name: "rmdirSync a shipped folder",
              syscall: "rmdir",
              path: "<shipped>/pack/deep",
              run: ({ fs }, at) => fs.rmdirSync(at("pack/deep")),
            },
            {
              name: "renameSync within the shipped files",
              syscall: "rename",
              path: "<shipped>/readme.txt",
              dest: "<shipped>/pack/readme.txt",
              run: ({ fs }, at) => fs.renameSync(at("readme.txt"), at("pack/readme.txt")),
            },
            {
              name: "renameSync a shipped file into the data folder",
              syscall: "rename",
              path: "<shipped>/readme.txt",
              dest: "<data>/moved.txt",
              run: ({ fs }, at, out) => fs.renameSync(at("readme.txt"), out("moved.txt")),
            },
            {
              name: "rename a data file onto a shipped name",
              syscall: "rename",
              path: "<data>/mine.txt",
              dest: "<shipped>/readme.txt",
              run: ({ fsp }, at, out) => fsp.rename(out("mine.txt"), at("readme.txt")),
            },
            {
              name: "copyFileSync a data file onto a shipped file",
              syscall: "copyfile",
              path: "<data>/mine.txt",
              dest: "<shipped>/readme.txt",
              run: ({ fs }, at, out) => fs.copyFileSync(out("mine.txt"), at("readme.txt")),
            },
            {
              name: "copyFile a data file into a shipped folder",
              syscall: "copyfile",
              path: "<data>/mine.txt",
              dest: "<shipped>/pack/mine.txt",
              run: ({ fsp }, at, out) => fsp.copyFile(out("mine.txt"), at("pack/mine.txt")),
            },
            {
              name: "copyFileSync a shipped file onto another",
              syscall: "copyfile",
              path: "<shipped>/pack/one.json",
              dest: "<shipped>/readme.txt",
              run: ({ fs }, at) => fs.copyFileSync(at("pack/one.json"), at("readme.txt")),
            },
            {
              name: "chmodSync a shipped file",
              syscall: "chmod",
              path: "<shipped>/readme.txt",
              run: ({ fs }, at) => fs.chmodSync(at("readme.txt"), 0o600),
            },
            {
              name: "chmod a shipped folder",
              syscall: "chmod",
              path: "<shipped>/pack",
              run: ({ fsp }, at) => fsp.chmod(at("pack"), 0o700),
            },
          ];
          for (const step of REFUSED) {
            const named = step.dest ? `'${step.path}' -> '${step.dest}'` : `'${step.path}'`;
            assert.deepEqual(
              await outcome(onPhone, step),
              {
                code: "EROFS",
                syscall: step.syscall,
                message: `EROFS: read-only file system, ${step.syscall} ${named}`,
              },
              step.name,
            );
          }
          await flushDeviceFiles();
          assert.deepEqual(backend.calls.slice(callsBefore), [], "a refused change sends nothing to storage");
          assert.deepEqual(await tree(), before);
          assert.equal(await phone.fsp.readFile(`${PHONE_DATA}/mine.txt`, "utf8"), "mine");
          // A path in neither tree answers as before.
          assert.equal(phone.fs.existsSync("/elsewhere/file.txt"), false);
          assert.throws(() => phone.fs.writeFileSync("/elsewhere/file.txt", "x"), { code: "EROFS", syscall: "open" });
          // Nothing in the core opens a shipped file with a handle or a stream, so either is refused by name.
          const handleRefused = {
            message: "a file handle or stream on a shipped file or folder is not in the phone build yet",
          };
          await assert.rejects(phone.fsp.open("/shipped-test/readme.txt"), handleRefused);
          await assert.rejects(phone.fsp.open("/shipped-test/readme.txt", "r+"), handleRefused);
          await assert.rejects(phone.fsp.open("/shipped-test/pack", "r"), handleRefused);
          await assert.rejects(phone.fsp.open("/shipped-test/readme.txt", "w"), { code: "EROFS", syscall: "open" });
          // An exclusive copy of a shipped file queued after a removal that storage refuses answers EEXIST, and the
          // file the removal kept stays.
          const keptName = `${PHONE_DATA}/kept-exclusive.txt`;
          await phone.fsp.writeFile(keptName, "kept");
          backend.refuse = (call) => call === "remove kept-exclusive.txt";
          const removingKept = phone.fsp.unlink(keptName);
          const copyingOnto = phone.fsp.copyFile(
            "/shipped-test/readme.txt",
            keptName,
            phone.fs.constants.COPYFILE_EXCL,
          );
          await assert.rejects(removingKept, { code: "EIO" });
          await assert.rejects(copyingOnto, { code: "EEXIST", syscall: "copyfile" });
          backend.refuse = null;
          assert.equal(await phone.fsp.readFile(keptName, "utf8"), "kept");
          await phone.fsp.unlink(keptName);

          // A synchronous read of a shipped file works while it is readable and is refused otherwise, as in the data
          // folder; an asynchronous read holds its bytes no longer than the read.
          const one = "/shipped-test/pack/big.bin";
          const notReady = { name: "FileNotReadyError", code: "ERR_DEVICE_FILE_NOT_READY", path: one };
          assert.throws(() => phone.fs.readFileSync(one), notReady);
          assert.ok(deviceFileStats().notReadyReads.includes(one));
          assert.equal(sha(await phone.fsp.readFile(one)), sha(big));
          assert.equal(deviceFileStats().readableBytes, 0);
          const lease = await makeReadable([one]);
          assert.equal(deviceFileStats().readableBytes, big.byteLength);
          assert.equal(sha(phone.fs.readFileSync(one)), sha(big));
          assert.ok(lease.wasRead());
          lease.release();
          assert.equal(deviceFileStats().readableBytes, 0);
          assert.throws(() => phone.fs.readFileSync(one), notReady);

          // Copies out are read from the app's files when their turn comes, one at a time, and let go of once stored.
          Object.assign(appReads, { files: 0, most: 0 });
          deviceFileStats();
          for (const [index, name] of ["big.bin", "large.bin", "one.json"].entries()) {
            phone.fs.copyFileSync(`/shipped-test/pack/${name}`, `${PHONE_DATA}/burst-${index}`);
          }
          await flushDeviceFiles();
          assert.deepEqual([appReads.files, appReads.most, backend.mostAtOnce], [3, 1, 1]);
          assert.deepEqual(backend.files.get("burst-1"), big.subarray(1000));
          assert.equal(deviceFileStats().readableBytes, 0);
          assert.equal(deviceFileStats().peakReadableBytes, 0);
          // A copy to a name kept readable is readable at once when the shipped file is, and once stored otherwise.
          const kept = await makeReadable([
            "/shipped-test/pack/one.json",
            `${PHONE_DATA}/kept-1.json`,
            `${PHONE_DATA}/kept-2.json`,
          ]);
          phone.fs.copyFileSync("/shipped-test/pack/one.json", `${PHONE_DATA}/kept-1.json`);
          assert.equal(phone.fs.readFileSync(`${PHONE_DATA}/kept-1.json`, "utf8"), '{"one":1}');
          phone.fs.copyFileSync("/shipped-test/pack/deep/two.json", `${PHONE_DATA}/kept-2.json`);
          await flushDeviceFiles();
          assert.equal(phone.fs.readFileSync(`${PHONE_DATA}/kept-2.json`, "utf8"), '{"two":2}');
          kept.release();
          assert.deepEqual(deviceFileStats().notReadyReads, [one, one]);

          // Bytes the app gives that are not what the list says are an i/o error, not a wrong answer.
          const lying = await startPhone();
          lying.shipped.provideShippedFiles({ manifest, read: async () => new Uint8Array(3) });
          await lying.deviceFiles.openDeviceFiles(new MemoryBackend(), PHONE_DATA);
          await assert.rejects(lying.fsp.readFile("/shipped-test/readme.txt"), (error: Error & { code: string }) => {
            assert.equal(error.code, "EIO");
            assert.match(
              String((error.cause as Error).message),
              /^The app gave 3 bytes for shipped-test\/readme\.txt, which shipped\.json lists as 13$/u,
            );
            return true;
          });
          // A read the app's files failed is a synchronous read's answer until a read of the file works, whichever read
          // that is, as in the data folder; bytes one read brought stand when another fails after it.
          const asked: Array<{ resolve: (bytes: Uint8Array) => void; reject: (error: Error) => void }> = [];
          const flaky = await startPhone();
          flaky.shipped.provideShippedFiles({
            manifest,
            read: () => new Promise<Uint8Array>((resolve, reject) => asked.push({ resolve, reject })),
          });
          const flakyStorage = new MemoryBackend();
          await flaky.deviceFiles.openDeviceFiles(flakyStorage, PHONE_DATA);
          const readme = "/shipped-test/readme.txt";
          const readmeBytes = () => new TextEncoder().encode("shipped text\n");
          const appFailed = () => Object.assign(new Error("The app's files could not be read"), { code: "EIO" });
          const leasing = [flaky.deviceFiles.makeReadable([readme]), flaky.deviceFiles.makeReadable([readme])];
          await tick();
          asked.shift()!.resolve(readmeBytes());
          await tick();
          asked.shift()!.reject(appFailed());
          const leases = await Promise.all(leasing);
          assert.equal(flaky.fs.readFileSync(readme, "utf8"), "shipped text\n");
          for (const held of leases) held.release();
          const failing = flaky.deviceFiles.makeReadable([readme]);
          await tick();
          asked.shift()!.reject(appFailed());
          const failed = await failing;
          assert.throws(() => flaky.fs.readFileSync(readme), { code: "EIO" });
          const readAgain = flaky.fsp.readFile(readme, "utf8");
          await tick();
          asked.shift()!.resolve(readmeBytes());
          assert.equal(await readAgain, "shipped text\n");
          assert.equal(flaky.fs.readFileSync(readme, "utf8"), "shipped text\n");
          failed.release();
          // So does a copy out of it, which reads it too, even when storage refuses the copy.
          const failingAgain = flaky.deviceFiles.makeReadable([readme]);
          await tick();
          asked.shift()!.reject(appFailed());
          const failedAgain = await failingAgain;
          assert.throws(() => flaky.fs.readFileSync(readme), { code: "EIO" });
          flakyStorage.refuseWrite = (path) => path === "readme-copy.txt";
          const copying = flaky.fsp.copyFile(readme, `${PHONE_DATA}/readme-copy.txt`);
          await tick();
          asked.shift()!.resolve(readmeBytes());
          await assert.rejects(copying, { code: "ENOSPC", syscall: "copyfile" });
          assert.equal(flaky.fs.readFileSync(readme, "utf8"), "shipped text\n");
          failedAgain.release();
          assert.deepEqual([asked.length, flaky.deviceFiles.deviceFileStats().readableBytes], [0, 0]);
          // The app's read is called on the object the app handed over.
          const owned = await startPhone();
          owned.shipped.provideShippedFiles(
            new (class {
              manifest = manifest;
              folder = nodeShipped;
              async read(path: string) {
                return new Uint8Array(readFileSync(join(this.folder, path.slice("shipped-test/".length))));
              }
            })(),
          );
          await owned.deviceFiles.openDeviceFiles(new MemoryBackend(), PHONE_DATA);
          assert.equal(await owned.fsp.readFile(readme, "utf8"), "shipped text\n");
          // A data folder over or inside the shipped files is refused, and so is a list the layer cannot answer for.
          const overlapping = await startPhone();
          overlapping.shipped.provideShippedFiles(appFiles);
          await assert.rejects(
            overlapping.deviceFiles.openDeviceFiles(new MemoryBackend(), "/shipped-test/pack"),
            /The phone's data folder \/shipped-test\/pack overlaps the shipped file \/shipped-test\/pack\/[^ ]+: open it elsewhere/u,
          );
          assert.throws(() => overlapping.shipped.provideShippedFiles(appFiles), /already handed over/u);
          for (const files of [
            [{ path: "../outside.txt", size: 1 }],
            [{ path: "a\\b.txt", size: 1 }],
            [{ path: "a.txt", size: -1 }],
            [
              { path: "a.txt", size: 1 },
              { path: "a.txt", size: 1 },
            ],
          ]) {
            const refusing = await startPhone();
            assert.throws(
              () =>
                refusing.shipped.provideShippedFiles({
                  manifest: { builtAt: manifest.builtAt, files },
                  read: appFiles.read,
                }),
              TypeError,
              JSON.stringify(files),
            );
          }
          const twice = await startPhone();
          twice.shipped.provideShippedFiles({
            manifest: {
              builtAt: manifest.builtAt,
              files: [
                { path: "a", size: 1 },
                { path: "a/b", size: 1 },
              ],
            },
            read: appFiles.read,
          });
          await assert.rejects(
            twice.deviceFiles.openDeviceFiles(new MemoryBackend(), PHONE_DATA),
            /lists a as a file and as a folder/u,
          );
        },
      },
      {
        name: "the store writes the same files on the phone as on Node, byte for byte",
        run: async () => {
          const backend = new MemoryBackend();
          const phone = await openPhone(backend);
          await (await phone.loadScenario()).writeChats();
          await phone.deviceFiles.flushDeviceFiles();
          assertSameFiles(filesInFolder(join(nodeWritten, "storage")), backend.filesUnder("storage"));
          await tick();
          assert.deepEqual(phone.deviceFiles.deviceFileStats().notReadyReads, []);
          assert.equal(phone.deviceFiles.deviceFileStats().readableBytes, 0);
        },
      },
      {
        name: "each build opens what the other wrote and reads the same rows",
        run: async () => {
          useNodeFolder(nodeWritten);
          const onNode = await computer.readAll();
          assert.equal(onNode.chats.length, 4);
          assert.ok(onNode.messages.some((row: Row) => row.content === "edited"));
          const fromNode = MemoryBackend.fromFolder(nodeWritten);
          const phone = await openPhone(fromNode);
          assert.deepEqual(await (await phone.loadScenario()).readAll(), onNode);

          const phoneWritten = new MemoryBackend();
          const writer = await openPhone(phoneWritten);
          await (await writer.loadScenario()).writeChats();
          await writer.deviceFiles.flushDeviceFiles();
          const copied = join(scratch, "phone-written");
          phoneWritten.toFolder(copied);
          useNodeFolder(copied);
          assert.deepEqual(await computer.readAll(), onNode);
        },
      },
      {
        name: "start-up reads what Node reads at start-up, and opening a chat reads that chat's files only",
        run: async () => {
          const backend = MemoryBackend.fromFolder(nodeWritten);
          const phone = await openPhone(backend);
          const scenario = await phone.loadScenario();
          backend.takeReads();
          const db = await scenario.openStore();
          const callsAtStart = backend.calls.length;
          const atStart = backend.takeReads();
          console.log(`start-up: ${callsAtStart} backend calls, ${atStart.length} of them reads`);
          const files = [...backend.files.keys()];
          // Every file outside a lazy table's folder, and the message shards, which start-up indexes as Node does.
          const expected = files.filter(
            (path) => path.startsWith("storage/") && (!lazy(path) || path.startsWith("storage/tables/messages/")),
          );
          assert.deepEqual([...atStart].sort(), expected.sort());
          assert.ok(
            files.some((path) => path.startsWith("storage/tables/memory_chunks/")),
            "a lazy file is left",
          );
          await tick();
          assert.equal(phone.deviceFiles.deviceFileStats().readableBytes, 0);

          const rows = await scenario.chatMessages(db, "c2");
          assert.deepEqual(
            rows.map((row) => row.id),
            ["c2-m1", "c2-m2", "c2-m3", "c2-m4"],
          );
          const opened = backend.takeReads();
          const name = encodeShardKey("c2");
          assert.ok(opened.includes(`storage/tables/messages/${name}.json`), opened.join(", "));
          for (const path of opened)
            assert.match(path, new RegExp(`^storage/tables/[a-z_]+/${name}\\.json(?:\\.bak)?$`, "u"));
          assert.deepEqual(await scenario.chatMessages(db, "c2"), rows);
          assert.deepEqual(backend.takeReads(), [], "a loaded chat is read once");
          await db._fileStore.close();
          await phone.deviceFiles.flushDeviceFiles();
          await tick();
          const stats = phone.deviceFiles.deviceFileStats();
          assert.deepEqual([stats.notReadyReads, stats.readableBytes], [[], 0]);
        },
      },
      {
        name: "a second start reads neither the message files that did not change nor their .bak",
        run: async () => {
          const backend = MemoryBackend.fromFolder(nodeWritten);
          const hourAgo = Math.floor(Date.now() / 1000) * 1000 - 3_600_000;
          for (const path of backend.files.keys()) backend.times.set(path, hourAgo);
          const messageFile = (chatId: string) => `storage/tables/messages/${encodeShardKey(chatId)}.json`;
          const kept = "storage/message-index-cache.json";
          /** One start: the message files and the kept index it read, and a chat read afterwards. */
          const start = async (addTo?: string) => {
            const phone = await openPhone(backend);
            const scenario = await phone.loadScenario();
            backend.takeReads();
            const db = await scenario.openStore();
            const wroteAtStart = backend.calls.some((call) => !call.startsWith("read ") && call.includes(kept));
            const reads = backend
              .takeReads()
              .filter((path) => path.startsWith("storage/tables/messages/") || path === kept)
              .sort();
            const chat = await scenario.chatMessages(db, "c4");
            await db._fileStore.saveMessageIndexCache();
            if (addTo) await scenario.addMessageAndFlush(db, addTo, "added in this run");
            await db._fileStore.close();
            await phone.deviceFiles.flushDeviceFiles();
            await tick();
            const stats = phone.deviceFiles.deviceFileStats();
            assert.deepEqual([stats.notReadyReads, stats.readableBytes], [[], 0]);
            assert.equal(wroteAtStart, false, "the start writes no index");
            return { reads, chat };
          };
          const withBackups = (paths: string[]) =>
            paths.flatMap((path) => [path, `${path}.bak`]).filter((path) => backend.files.has(path));
          const allMessageFiles = [...backend.files.keys()].filter((path) =>
            path.startsWith("storage/tables/messages/"),
          );

          const first = await start();
          assert.deepEqual(first.reads, allMessageFiles.sort(), "the first start reads every message file");
          assert.ok(backend.files.has(kept), "the first start keeps what it learned");
          assert.deepEqual(
            [...backend.files.keys()].filter((path) => path.startsWith(`${kept}.`)),
            [],
            "the kept index has no .bak and leaves no temporary file",
          );
          const second = await start("c1");
          assert.deepEqual(second.reads, [kept]);
          assert.deepEqual(second.chat, first.chat);
          const third = await start();
          assert.deepEqual(third.reads, [kept, ...withBackups([messageFile("c1")])].sort(), "only the changed chat");
          assert.deepEqual(third.chat, first.chat);
        },
      },
      {
        name: "recovery from a lone .bak, a leftover temporary file, a malformed file and a shard migration, fresh or stopped halfway, ends as on Node",
        run: async () => {
          const messagesDir = (dir: string) => join(dir, "storage", "tables", "messages");
          /** The messages as a build from before the shard migration kept them: one file for the whole table. */
          const unshard = (dir: string) => {
            const shards = readdirSync(messagesDir(dir)).filter((name) => name.endsWith(".json"));
            const rows = shards
              .sort()
              .flatMap((name) => JSON.parse(readFileSync(join(messagesDir(dir), name), "utf8")));
            writeFileSync(join(dir, "storage", "tables", "messages.json"), JSON.stringify(rows), "utf8");
            rmSync(messagesDir(dir), { recursive: true });
          };
          const breaks: Array<[string, (dir: string) => void]> = [
            ["messages from before the shard migration", unshard],
            [
              "a shard migration that stopped halfway",
              (dir) => {
                unshard(dir);
                mkdirSync(messagesDir(dir));
                writeFileSync(join(messagesDir(dir), ".migrating"), "2026-12-21T10:00:00.000Z", "utf8");
                writeFileSync(join(messagesDir(dir), "c1.json"), "[]", "utf8");
                writeFileSync(join(messagesDir(dir), "c2.json.tmp-1-1766311200000"), "[", "utf8");
              },
            ],
            ["a shard whose flush stopped with only its .bak", (dir) => unlinkSync(join(messagesDir(dir), "c1.json"))],
            [
              "a temporary file a stopped flush left",
              (dir) => writeFileSync(join(messagesDir(dir), "c2.json.tmp-1-1766311200000"), '[{"id":"half', "utf8"),
            ],
            [
              "a malformed shard over a good .bak",
              (dir) => writeFileSync(join(messagesDir(dir), "c4.json"), "{not json", "utf8"),
            ],
            [
              "a malformed shard with no .bak",
              (dir) => {
                writeFileSync(join(messagesDir(dir), "c2.json"), "[{]", "utf8");
                rmSync(join(messagesDir(dir), "c2.json.bak"), { force: true });
              },
            ],
          ];
          useNodeFolder(nodeWritten);
          const untouched = await computer.readAll();
          for (const [what, breakIt] of breaks) {
            const broken = join(scratch, `broken-${what.replace(/\W+/gu, "-")}`);
            cpSync(nodeWritten, broken, { recursive: true });
            breakIt(broken);
            const backend = MemoryBackend.fromFolder(broken);
            const nodeDir = useNodeFolder(broken);
            const onNode = await computer.readAll();
            const phone = await openPhone(backend);
            const onPhone = await (await phone.loadScenario()).readAll();
            await phone.deviceFiles.flushDeviceFiles();
            assert.deepEqual(onPhone, onNode, what);
            assertSameFiles(filesInFolder(join(nodeDir, "storage")), backend.filesUnder("storage"));
            assert.deepEqual(phone.deviceFiles.deviceFileStats().notReadyReads, [], what);
            if (what.includes("migration")) {
              // The migration ran to its end: the old file set aside, the shards written, nothing of the stopped run left.
              assert.deepEqual(onPhone.messages, untouched.messages, what);
              const left = [...backend.files.keys()].filter((path) => path.startsWith("storage/tables/messages"));
              assert.ok(left.includes("storage/tables/messages.json.pre-shard"), what);
              assert.ok(left.includes(`storage/tables/messages/${encodeShardKey("c1")}.json`), what);
              assert.deepEqual(
                left.filter((path) => path.includes(".tmp-") || path.endsWith(".migrating")),
                [],
                what,
              );
            }
          }
        },
      },
      {
        name: "a flushed write is in the app's storage when the flush resolves, and the next start reads it",
        run: async () => {
          // Node, flushing the same message: what its disk holds when the flush resolves.
          const nodeDir = useNodeFolder(nodeWritten);
          const nodeDb = await computer.openStore();
          await computer.addMessageAndFlush(nodeDb, "c1", "kept through a restart");
          const onNodeDisk = filesInFolder(join(nodeDir, "storage"));
          // The lease that keeps a second server off the folder while Node's store is open; a phone has no second one.
          for (const path of onNodeDisk.keys()) if (path.startsWith(".writer-lease/")) onNodeDisk.delete(path);
          await nodeDb._fileStore.close();

          const backend = MemoryBackend.fromFolder(nodeWritten);
          const phone = await openPhone(backend);
          const scenario = await phone.loadScenario();
          const db = await scenario.openStore();
          await scenario.addMessageAndFlush(db, "c1", "kept through a restart");
          // Dropped here: no close, no wait for the layer. The storage already holds what Node's disk holds.
          assertSameFiles(onNodeDisk, backend.filesUnder("storage"));
          // An awaited fs call is in the storage when it resolves, a rename included.
          await phone.fsp.writeFile(`${PHONE_DATA}/awaited.json.tmp`, "here", "utf8");
          assert.equal(Buffer.from(backend.files.get("awaited.json.tmp")!).toString("utf8"), "here");
          await phone.fsp.rename(`${PHONE_DATA}/awaited.json.tmp`, `${PHONE_DATA}/awaited.json`);
          assert.deepEqual([backend.files.has("awaited.json.tmp"), backend.files.has("awaited.json")], [false, true]);
          const restarted = await openPhone(backend);
          const after = await (await restarted.loadScenario()).readAll();
          assert.ok(after.messages.some((row: Row) => row.content === "kept through a restart"));
        },
      },
      {
        name: "a write the storage refuses reaches the store's flush as a full disk does on Node, and is written later",
        run: async () => {
          const isShard = (path: string) => /tables[\\/]messages[\\/]/u.test(path);
          // Node: the disk is full for message shards.
          const promises = createRequire(import.meta.url)("node:fs/promises") as typeof nodeFsPromises;
          const realWriteFile = promises.writeFile;
          let diskFull = false;
          promises.writeFile = (async (path: Parameters<typeof realWriteFile>[0], ...rest: unknown[]) => {
            if (diskFull && isShard(String(path))) {
              throw Object.assign(new Error(`ENOSPC: no space left on device, open '${String(path)}'`), {
                code: "ENOSPC",
                errno: -28,
                syscall: "open",
              });
            }
            return (realWriteFile as (...args: unknown[]) => Promise<void>)(path, ...rest);
          }) as typeof realWriteFile;
          syncBuiltinESMExports();
          const outcome = async (flush: () => Promise<void>) =>
            flush().then(
              () => "written",
              (error: { code?: string }) => error.code,
            );
          let onNode: unknown[];
          try {
            const nodeDir = useNodeFolder(nodeWritten);
            const db = await computer.openStore();
            diskFull = true;
            await computer.addMessage(db, "full-1", "c1", "written once there is room");
            const refused = await outcome(() => db._fileStore.flush());
            diskFull = false;
            const later = await outcome(() => db._fileStore.flush());
            await db._fileStore.close();
            onNode = [refused, later, filesInFolder(join(nodeDir, "storage"))];
          } finally {
            promises.writeFile = realWriteFile;
            syncBuiltinESMExports();
          }
          // The phone: the storage's quota is used up for message shards.
          const backend = MemoryBackend.fromFolder(nodeWritten);
          const phone = await openPhone(backend);
          const scenario = await phone.loadScenario();
          const db = await scenario.openStore();
          backend.refuseWrite = (path) => isShard(path);
          await scenario.addMessage(db, "full-1", "c1", "written once there is room");
          const refused = await outcome(() => db._fileStore.flush());
          backend.refuseWrite = null;
          const later = await outcome(() => db._fileStore.flush());
          await db._fileStore.close();
          await phone.deviceFiles.flushDeviceFiles();
          assert.deepEqual([refused, later], ["ENOSPC", "written"]);
          assert.deepEqual([refused, later], onNode.slice(0, 2));
          assertSameFiles(onNode[2] as Map<string, Uint8Array>, backend.filesUnder("storage"));
          assert.ok(![...backend.files.keys()].some((path) => path.includes(".tmp-")), "no temporary file is left");
        },
      },
      {
        name: "synchronous changes reach the storage in order after they return, and the host's wait ends when they have",
        run: async () => {
          const backend = new MemoryBackend();
          const phone = await openPhone(backend);
          backend.calls.length = 0;
          const { fs } = phone;
          fs.mkdirSync(`${PHONE_DATA}/queue/inner`, { recursive: true });
          fs.writeFileSync(`${PHONE_DATA}/queue/a.json`, "a");
          fs.renameSync(`${PHONE_DATA}/queue/a.json`, `${PHONE_DATA}/queue/inner/a.json`);
          fs.writeFileSync(`${PHONE_DATA}/queue/b.json`, "b");
          fs.rmSync(`${PHONE_DATA}/queue/b.json`);
          fs.writeFileSync(`${PHONE_DATA}/queue/c.json`, "c");
          // The list changed at once; the storage has nothing yet.
          assert.deepEqual(fs.readdirSync(`${PHONE_DATA}/queue`), ["c.json", "inner"]);
          assert.equal(backend.files.size, 0);
          assert.ok(phone.deviceFiles.deviceFileStats().queued > 0);
          await phone.deviceFiles.flushDeviceFiles();
          assert.equal(phone.deviceFiles.deviceFileStats().queued, 0);
          assert.deepEqual(backend.calls, [
            "makeFolder queue",
            "makeFolder queue/inner",
            "write queue/a.json",
            "rename queue/a.json queue/inner/a.json",
            "write queue/b.json",
            "remove queue/b.json",
            "write queue/c.json",
          ]);
          assert.deepEqual([...backend.files.keys()].sort(), ["queue/c.json", "queue/inner/a.json"]);
          assert.equal(backend.mostAtOnce, 1);
          // A refused synchronous write: the call returned, the host's wait reports it, and the name is gone again.
          backend.refuseWrite = () => true;
          fs.writeFileSync(`${PHONE_DATA}/queue/d.json`, "d");
          assert.equal(fs.existsSync(`${PHONE_DATA}/queue/d.json`), true);
          await assert.rejects(phone.deviceFiles.flushDeviceFiles(), { code: "ENOSPC", syscall: "write" });
          assert.equal(fs.existsSync(`${PHONE_DATA}/queue/d.json`), false);
          await phone.deviceFiles.flushDeviceFiles();
        },
      },
      {
        name: "a call the storage refuses leaves names and readable bytes as a failed call leaves Node's disk",
        run: async () => {
          // On Node a failed mkdir, rm, rename or write changes nothing, a retry reaches the disk, and a file reads what
          // it held. Here the storage refuses the call after the list has changed.
          const backend = new MemoryBackend();
          const phone = await openPhone(backend);
          const { fs, fsp } = phone;
          const at = (path: string) => `${PHONE_DATA}/refused/${path}`;
          const stored = (path: string) => {
            const bytes = backend.files.get(`refused/${path}`);
            return bytes ? Buffer.from(bytes).toString("utf8") : null;
          };
          /** Refuses the next call `which` names, when the storage gets to it. */
          const refuseOnce = (which: (call: string) => boolean) => {
            backend.refuse = (call) => {
              if (!which(call)) return false;
              backend.refuse = null;
              return true;
            };
          };
          await fsp.mkdir(at(""));
          refuseOnce((call) => call === "makeFolder refused/folder");
          await assert.rejects(fsp.mkdir(at("folder")), { code: "EIO", syscall: "mkdir" });
          assert.equal(fs.existsSync(at("folder")), false);
          await fsp.mkdir(at("folder"), { recursive: true });
          await fsp.writeFile(at("folder/file.json"), "in the folder");
          assert.equal(stored("folder/file.json"), "in the folder");

          await fsp.writeFile(at("kept.json"), "kept");
          refuseOnce((call) => call === "remove refused/kept.json");
          await assert.rejects(fsp.rm(at("kept.json")), { code: "EIO", syscall: "rm" });
          assert.equal(fs.statSync(at("kept.json")).size, 4);
          await fsp.rm(at("kept.json"), { force: true });
          assert.equal(stored("kept.json"), null);
          // A folder's refused remove, then the folder made again and a file written in it: the folder holds both.
          await fsp.writeFile(at("folder/old.json"), "old");
          refuseOnce((call) => call === "remove refused/folder");
          fs.rmSync(at("folder"), { recursive: true });
          fs.mkdirSync(at("folder"));
          await fsp.writeFile(at("folder/new.json"), "new");
          await assert.rejects(phone.deviceFiles.flushDeviceFiles(), { code: "EIO", syscall: "rm" });
          assert.deepEqual(fs.readdirSync(at("folder")).sort(), ["file.json", "new.json", "old.json"]);
          assert.deepEqual([stored("folder/old.json"), stored("folder/new.json")], ["old", "new"]);
          await phone.deviceFiles.flushDeviceFiles();

          await fsp.writeFile(at("source.json"), "source!");
          await fsp.writeFile(at("target.json"), "old");
          refuseOnce((call) => call.startsWith("rename refused/source.json "));
          await assert.rejects(fsp.rename(at("source.json"), at("target.json")), { code: "EIO", syscall: "rename" });
          assert.deepEqual([fs.statSync(at("source.json")).size, fs.statSync(at("target.json")).size], [7, 3]);
          await fsp.rename(at("source.json"), at("target.json"));
          assert.deepEqual([stored("source.json"), stored("target.json")], [null, "source!"]);

          // A refused write, then an accepted one: the readable file reads the accepted one.
          await fsp.writeFile(at("held.json"), "start");
          const lease = await phone.deviceFiles.makeReadable([at("held.json")]);
          refuseOnce((call) => call === "write refused/held.json");
          fs.writeFileSync(at("held.json"), "refused");
          fs.writeFileSync(at("held.json"), "accepted");
          await assert.rejects(phone.deviceFiles.flushDeviceFiles(), { code: "EIO", syscall: "write" });
          assert.deepEqual(
            [fs.readFileSync(at("held.json"), "utf8"), fs.statSync(at("held.json")).size],
            ["accepted", 8],
          );
          lease.release();
          // A refused write leaves the first byte the layer knew, which durable-file.ts reads for a zero-filled file.
          refuseOnce((call) => call === "write refused/target.json");
          fs.writeFileSync(at("target.json"), "[new]");
          await assert.rejects(phone.deviceFiles.flushDeviceFiles(), { code: "EIO" });
          const first = Buffer.alloc(1);
          const descriptor = fs.openSync(at("target.json"), "r");
          fs.readSync(descriptor, first, 0, 1, 0);
          fs.closeSync(descriptor);
          assert.deepEqual([first.toString("utf8"), fs.statSync(at("target.json")).size], ["s", 7]);

          // The login file, which stays readable, written as the core writes it while its temporary file is refused.
          const login = `${PHONE_DATA}/.remote-login.json`;
          await fsp.writeFile(login, "old login");
          refuseOnce((call) => /^write \.\.remote-login\.json\.[0-9a-f]+\.tmp$/u.test(call));
          phone.atomicWrite.writeFileAtomicSync(login, "new login");
          await assert.rejects(phone.deviceFiles.flushDeviceFiles());
          assert.equal(fs.readFileSync(login, "utf8"), "old login");
          assert.deepEqual(
            fs.readdirSync(PHONE_DATA).filter((name: string) => name.endsWith(".tmp")),
            [],
          );
          assert.deepEqual(phone.deviceFiles.deviceFileStats().notReadyReads, []);
        },
      },
      {
        name: "refused writes, overlapping copies and a write refused before a rename leave what Node's disk would hold",
        run: async () => {
          const backend = new MemoryBackend();
          const phone = await openPhone(backend);
          const { fs, fsp } = phone;
          const at = (path: string) => `${PHONE_DATA}/${path}`;
          await fsp.writeFile(at("old.json"), "old");
          // Two writes the storage refuses: the file is still the one Node would keep.
          backend.refuse = (call) => call === "write old.json";
          fs.writeFileSync(at("old.json"), "");
          fs.writeFileSync(at("old.json"), "newer");
          await assert.rejects(phone.deviceFiles.flushDeviceFiles());
          backend.refuse = null;
          assert.equal(fs.statSync(at("old.json")).size, 3);
          assert.equal(await fsp.readFile(at("old.json"), "utf8"), "old");
          // Two copies to a readable file, from files whose bytes the layer does not hold: it reads the second.
          await fsp.writeFile(at("first.json"), "first");
          await fsp.writeFile(at("second.json"), "second");
          await fsp.writeFile(at("copied.json"), "start");
          const lease = await phone.deviceFiles.makeReadable([at("copied.json"), at("moved.json")]);
          fs.copyFileSync(at("first.json"), at("copied.json"));
          fs.copyFileSync(at("second.json"), at("copied.json"));
          await phone.deviceFiles.flushDeviceFiles();
          assert.equal(fs.readFileSync(at("copied.json"), "utf8"), "second");
          // Two copies the storage refuses: the file is still the second.
          backend.refuse = (call) => call.startsWith("copy ") && call.endsWith(" copied.json");
          fs.copyFileSync(at("first.json"), at("copied.json"));
          fs.copyFileSync(at("old.json"), at("copied.json"));
          await assert.rejects(phone.deviceFiles.flushDeviceFiles());
          backend.refuse = null;
          assert.deepEqual(
            [fs.readFileSync(at("copied.json"), "utf8"), fs.statSync(at("copied.json")).size],
            ["second", 6],
          );
          // A refused write, then a rename the storage makes: the new name holds the file as it was.
          let refused = false;
          backend.refuse = (call) => call === "write old.json" && !refused && (refused = true);
          fs.writeFileSync(at("old.json"), "never saved");
          fs.renameSync(at("old.json"), at("moved.json"));
          await assert.rejects(phone.deviceFiles.flushDeviceFiles());
          await phone.deviceFiles.flushDeviceFiles();
          assert.deepEqual([fs.readFileSync(at("moved.json"), "utf8"), fs.statSync(at("moved.json")).size], ["old", 3]);
          lease.release();
          // A rename the storage refuses, then a write to the new name that it takes: each name as on Node's disk.
          await fsp.writeFile(at("a.json"), "aaa");
          backend.refuse = (call) => call === "rename a.json b.json";
          fs.renameSync(at("a.json"), at("b.json"));
          fs.writeFileSync(at("b.json"), "later!");
          await assert.rejects(phone.deviceFiles.flushDeviceFiles());
          backend.refuse = null;
          assert.deepEqual([fs.statSync(at("a.json")).size, fs.statSync(at("b.json")).size], [3, 6]);
          assert.deepEqual(
            [await fsp.readFile(at("a.json"), "utf8"), await fsp.readFile(at("b.json"), "utf8")],
            ["aaa", "later!"],
          );
          // A folder's rename onto an empty folder, refused, then a file written under the new name: the storage
          // writes it into the empty folder, and the list has it there.
          await fsp.mkdir(at("from"));
          await fsp.writeFile(at("from/x.json"), "x");
          await fsp.mkdir(at("onto"));
          const kept = await phone.deviceFiles.makeReadable([at("onto/new.json")]);
          backend.refuse = (call) => call === "rename from onto";
          fs.renameSync(at("from"), at("onto"));
          fs.writeFileSync(at("onto/new.json"), "new");
          await assert.rejects(phone.deviceFiles.flushDeviceFiles(), { code: "EIO", syscall: "rename" });
          backend.refuse = null;
          assert.deepEqual([fs.readdirSync(at("from")), fs.readdirSync(at("onto"))], [["x.json"], ["new.json"]]);
          assert.equal(fs.readFileSync(at("onto/new.json"), "utf8"), "new");
          kept.release();
          assert.deepEqual([...backend.files.keys()].filter((path) => /^(from|onto)\//u.test(path)).sort(), [
            "from/x.json",
            "onto/new.json",
          ]);
          assert.deepEqual(phone.deviceFiles.deviceFileStats().notReadyReads, []);
        },
      },
      // #11322: the cases the layer's earlier undo of a refused call got wrong. Each refuses a call the storage gets
      // to after the list has changed, with another call overlapping it.
      {
        name: "#11322 1: a rename to a new name and a write there, both refused, leave no file at the new name",
        run: async () => {
          const { fs, fsp, flush, at, stored, refuseOnce } = await refusingPhone();
          await fsp.writeFile(at("one.json"), "aaa");
          refuseOnce("rename one.json two.json", "write two.json");
          fs.renameSync(at("one.json"), at("two.json"));
          fs.writeFileSync(at("two.json"), "later!");
          await assert.rejects(flush());
          assert.deepEqual([fs.existsSync(at("one.json")), fs.existsSync(at("two.json"))], [true, false]);
          assert.equal(fs.statSync(at("one.json")).size, 3);
          assert.deepEqual([stored("one.json"), stored("two.json")], ["aaa", null]);
        },
      },
      {
        name: "#11322 2: an asynchronous read of an empty file the storage failed to read asks the storage again",
        run: async () => {
          const { backend, phone, fs, fsp, at } = await refusingPhone();
          await fsp.writeFile(at("empty.json"), "");
          backend.refuse = (call) => call === "read empty.json";
          const lease = await phone.deviceFiles.makeReadable([at("empty.json")]);
          assert.throws(() => fs.readFileSync(at("empty.json")), { code: "EIO" });
          await assert.rejects(fsp.readFile(at("empty.json")), { code: "EIO" });
          backend.refuse = null;
          assert.equal(await fsp.readFile(at("empty.json"), "utf8"), "");
          assert.equal(fs.readFileSync(at("empty.json"), "utf8"), "");
          lease.release();
        },
      },
      {
        name: "#11322 3: a read that works replaces the error of a read the storage failed",
        run: async () => {
          const { phone, fs, fsp, flush, at, refuseOnce } = await refusingPhone();
          await fsp.writeFile(at("data.json"), "{}");
          refuseOnce("read data.json");
          const lease = await phone.deviceFiles.makeReadable([at("data.json")]);
          assert.throws(() => fs.readFileSync(at("data.json")), { code: "EIO" });
          assert.equal(await fsp.readFile(at("data.json"), "utf8"), "{}");
          assert.equal(fs.readFileSync(at("data.json"), "utf8"), "{}");
          lease.release();
          // A copy is made by the storage and reads nothing into the page, so its source's error stays until a read.
          await fsp.writeFile(at("other.json"), "[]");
          refuseOnce("read other.json");
          const other = await phone.deviceFiles.makeReadable([at("other.json")]);
          assert.throws(() => fs.readFileSync(at("other.json")), { code: "EIO" });
          await fsp.copyFile(at("other.json"), at("copy.json"));
          assert.throws(() => fs.readFileSync(at("other.json")), { code: "EIO" });
          assert.equal(await fsp.readFile(at("copy.json"), "utf8"), "[]");
          assert.equal(await fsp.readFile(at("other.json"), "utf8"), "[]");
          assert.equal(fs.readFileSync(at("other.json"), "utf8"), "[]");
          other.release();
          // Also when the storage then refuses the copy, its folder never made.
          await fsp.writeFile(at("third.json"), "3");
          refuseOnce("read third.json", "makeFolder folder");
          const third = await phone.deviceFiles.makeReadable([at("third.json")]);
          assert.throws(() => fs.readFileSync(at("third.json")), { code: "EIO" });
          fs.mkdirSync(at("folder"));
          fs.copyFileSync(at("third.json"), at("folder/third.json"));
          await assert.rejects(flush());
          assert.equal(fs.existsSync(at("folder/third.json")), false);
          assert.equal(await fsp.readFile(at("third.json"), "utf8"), "3");
          assert.equal(fs.readFileSync(at("third.json"), "utf8"), "3");
          third.release();
        },
      },
      {
        name: "#11322 4: a refused write and a rename onto a readable name: the file reads as it was once the flush or the rename answers",
        run: async () => {
          const { phone, fs, fsp, flush, at, refuseOnce } = await refusingPhone();
          await fsp.writeFile(at("old.json"), "old");
          const lease = await phone.deviceFiles.makeReadable([at("moved.json"), at("held.json")]);
          refuseOnce("write old.json");
          fs.writeFileSync(at("old.json"), "never saved");
          fs.renameSync(at("old.json"), at("moved.json"));
          await assert.rejects(flush(), { code: "EIO", syscall: "write" });
          assert.deepEqual([fs.readFileSync(at("moved.json"), "utf8"), fs.statSync(at("moved.json")).size], ["old", 3]);
          // The same with the rename awaited instead of a flush.
          await fsp.writeFile(at("again.json"), "again");
          refuseOnce("write again.json");
          fs.writeFileSync(at("again.json"), "refused");
          await fsp.rename(at("again.json"), at("held.json"));
          assert.equal(fs.readFileSync(at("held.json"), "utf8"), "again");
          await assert.rejects(flush());
          lease.release();
          assert.deepEqual(phone.deviceFiles.deviceFileStats().notReadyReads, []);
        },
      },
      {
        name: "#11322 5: a copy onto a name whose fetch was already queued leaves the name reading the copy",
        run: async () => {
          const { phone, fs, fsp, flush, at } = await refusingPhone();
          await fsp.writeFile(at("target.json"), "before");
          await fsp.writeFile(at("source.json"), "copied");
          const leasing = phone.deviceFiles.makeReadable([at("target.json")]);
          fs.copyFileSync(at("source.json"), at("target.json"));
          const lease = await leasing;
          await flush();
          assert.equal(fs.readFileSync(at("target.json"), "utf8"), "copied");
          lease.release();
        },
      },
      {
        name: "#11322 6: of two overlapping appends, a refused one is not stored by the other",
        run: async () => {
          const { fsp, at, stored, refuseOnce } = await refusingPhone();
          await fsp.writeFile(at("log.txt"), "start;");
          refuseOnce("writePart log.txt");
          const first = fsp.appendFile(at("log.txt"), "a;");
          const second = fsp.appendFile(at("log.txt"), "b;");
          await assert.rejects(first, { code: "EIO" });
          await second;
          assert.equal(stored("log.txt"), "start;b;");
          assert.equal(await fsp.readFile(at("log.txt"), "utf8"), "start;b;");
        },
      },
      {
        name: "#11322: a refused remove of a file, then a folder made at its name, leaves the file listed",
        run: async () => {
          const { fs, fsp, flush, at, stored, refuseOnce } = await refusingPhone();
          await fsp.writeFile(at("name"), "file");
          refuseOnce("remove name");
          fs.rmSync(at("name"));
          fs.mkdirSync(at("name"));
          fs.writeFileSync(at("name/inside.json"), "x");
          await assert.rejects(flush());
          assert.deepEqual([fs.statSync(at("name")).isFile(), fs.statSync(at("name")).size], [true, 4]);
          assert.deepEqual([stored("name"), stored("name/inside.json")], ["file", null]);
        },
      },
      {
        name: "#11322: a refused call, then a refused call on the name it gave, leaves nothing the storage does not have",
        run: async () => {
          const { backend, fs, fsp, flush, at } = await refusingPhone();
          await fsp.writeFile(at("one.json"), "1");
          await fsp.writeFile(at("two.json"), "2");
          backend.refuse = (call) => /^(rename|remove|makeFolder) /u.test(call);
          // A rename, and a rename of what it gave.
          fs.renameSync(at("one.json"), at("moved.json"));
          fs.renameSync(at("moved.json"), at("moved again.json"));
          // A rename, and a remove of what it gave.
          fs.renameSync(at("two.json"), at("removed.json"));
          fs.rmSync(at("removed.json"));
          // A folder made, and removed.
          fs.mkdirSync(at("folder"));
          fs.rmSync(at("folder"), { recursive: true });
          await assert.rejects(flush());
          backend.refuse = null;
          assert.deepEqual(fs.readdirSync(at("")), ["one.json", "two.json"]);
          assert.deepEqual([...backend.files.keys()].sort(), ["one.json", "two.json"]);
        },
      },
      {
        name: "#11326: a copy of a file whose write or append the storage then refuses copies what the storage holds",
        run: async () => {
          const { phone, fs, fsp, flush, at, stored, refuseOnce } = await refusingPhone();
          await fsp.writeFile(at("source.json"), "old");
          refuseOnce("write source.json");
          fs.writeFileSync(at("source.json"), "refused");
          fs.copyFileSync(at("source.json"), at("copy.json"));
          await assert.rejects(flush(), { code: "EIO", syscall: "write" });
          assert.deepEqual([stored("source.json"), stored("copy.json")], ["old", "old"]);
          assert.deepEqual(
            [fs.statSync(at("copy.json")).size, await fsp.readFile(at("copy.json"), "utf8")],
            [3, "old"],
          );
          // An append the storage refuses, copied while the layer shows it.
          const lease = await phone.deviceFiles.makeReadable([at("source.json"), at("appended.json")]);
          refuseOnce("writePart source.json");
          const appended = fsp.appendFile(at("source.json"), "+added");
          for (let tick = 0; tick < 3; tick += 1) await null;
          fs.copyFileSync(at("source.json"), at("appended.json"));
          await assert.rejects(appended, { code: "EIO" });
          await flush();
          assert.deepEqual([stored("source.json"), stored("appended.json")], ["old", "old"]);
          assert.equal(fs.readFileSync(at("appended.json"), "utf8"), "old");
          lease.release();
        },
      },
      {
        name: "#11326: a read the storage fails is the error of the file it read, not of its copy, until a read of that file works",
        run: async () => {
          const { phone, fs, fsp, flush, at, refuseOnce } = await refusingPhone();
          await fsp.writeFile(at("primary.json"), "rows");
          fs.copyFileSync(at("primary.json"), at("primary.json.bak"));
          await flush();
          refuseOnce("read primary.json");
          const lease = await phone.deviceFiles.makeReadable([at("primary.json"), at("primary.json.bak")]);
          assert.equal(fs.readFileSync(at("primary.json.bak"), "utf8"), "rows");
          assert.throws(() => fs.readFileSync(at("primary.json")), { code: "EIO" });
          assert.equal(await fsp.readFile(at("primary.json"), "utf8"), "rows");
          assert.equal(fs.readFileSync(at("primary.json"), "utf8"), "rows");
          lease.release();
          // A waiting append's file, whose read the storage fails and then gives: readable before and after it is taken.
          await fsp.writeFile(at("log.txt"), "start;");
          refuseOnce("read log.txt");
          const appended = fsp.appendFile(at("log.txt"), "a;");
          const leases = await Promise.all([
            phone.deviceFiles.makeReadable([at("log.txt")]),
            phone.deviceFiles.makeReadable([at("log.txt")]),
          ]);
          assert.equal(fs.readFileSync(at("log.txt"), "utf8"), "start;a;");
          await appended;
          assert.equal(fs.readFileSync(at("log.txt"), "utf8"), "start;a;");
          for (const each of leases) each.release();
          // Only the append's own read works: the file it writes has no read error.
          refuseOnce("read log.txt");
          const again = fsp.appendFile(at("log.txt"), "b;");
          const one = await phone.deviceFiles.makeReadable([at("log.txt")]);
          assert.throws(() => fs.readFileSync(at("log.txt")), { code: "EIO" });
          await again;
          assert.equal(fs.readFileSync(at("log.txt"), "utf8"), "start;a;b;");
          one.release();
        },
      },
      // #11270: the cases #11326 and #11334 left open.
      {
        name: "#11270: a burst the storage refuses costs work in line with its length, all of it or every second change",
        run: async () => {
          const { backend, phone, fs, flush, at } = await refusingPhone();
          backend.answerAtOnce = true;
          /** The reads and changes of a Map while `run` runs: the layer's work, the same on a slow machine as on a fast one. */
          const workOf = async (run: () => Promise<void>) => {
            const { get, set } = Map.prototype;
            let work = 0;
            Map.prototype.get = function (key) {
              work += 1;
              return get.call(this, key);
            };
            Map.prototype.set = function (key, value) {
              work += 1;
              return set.call(this, key, value);
            };
            try {
              await run();
            } finally {
              Map.prototype.get = get;
              Map.prototype.set = set;
            }
            return work;
          };
          for (let index = 0; index < 800; index += 1) backend.files.set(`there-${index}`, new Uint8Array(1));
          const bursts: Record<string, [changes: number, run: (name: string, index: number) => void]> = {
            writes: [1, (name) => fs.writeFileSync(at(name), "x")],
            "saves through a temporary name": [2, (name) => phone.atomicWrite.writeFileAtomicSync(at(name), "x")],
            folders: [1, (name) => fs.mkdirSync(at(name))],
            "copies of one file": [1, (name) => fs.copyFileSync(at("source.json"), at(name))],
          };
          fs.writeFileSync(at("source.json"), "{}");
          await flush();
          for (const [what, [changes, run]] of Object.entries(bursts)) {
            for (const every of [1, 2]) {
              const work: number[] = [];
              for (const count of [100, 800]) {
                let calls = 0;
                backend.refuse = (call) => !/^(read|list)/u.test(call) && (calls += 1) % every === 0;
                work.push(
                  await workOf(async () => {
                    for (let index = 0; index < count; index += 1) run(`${what}-${every}-${count}-${index}`, index);
                    const failure = await flush().then(
                      () => null,
                      (error: AggregateError) => error,
                    );
                    // Every refusal is still reported.
                    if (every === 1) assert.equal(failure?.errors.length, count * changes);
                    else assert.ok(failure!.errors.length >= count / 2);
                  }),
                );
                backend.refuse = null;
              }
              console.log(
                `${what}, ${every === 1 ? "each" : "every second change"} refused: ${work[0]} Map calls for 100, ${work[1]} for 800`,
              );
              // Eight times the changes: about eight times the work. A walk of what waits at each refusal made it 60.
              assert.ok(work[1]! < work[0]! * 12, `${what}: ${work[0]} Map calls for 100, ${work[1]} for 800`);
            }
          }
          await flush();
          assert.deepEqual(
            fs.readdirSync(at("")).filter((name: string) => !name.startsWith("there-")),
            [...backend.files.keys(), ...backend.folders]
              .filter((path) => !path.startsWith("there-") && path !== phone.deviceFiles.TEMPORARY_FOLDER)
              .sort(),
          );
        },
      },
      {
        name: "#11270: no caller has its answer before what an earlier refusal left is shown, and none waits for the whole queue",
        run: async () => {
          const { backend, fs, fsp, at } = await refusingPhone();
          await fsp.writeFile(at("kept.json"), "kept");
          let sent = 0;
          backend.refuse = (call) => {
            sent += 1;
            return call === "write kept.json";
          };
          // A refused write nobody waits for, then changes that are answered while the queue is still long.
          fs.writeFileSync(at("kept.json"), "refused, and longer");
          const shown: number[] = [];
          const answers = Array.from({ length: 40 }, (_, index) =>
            fsp.writeFile(at(`other-${index}.json`), "x").then(() => shown.push(fs.statSync(at("kept.json")).size)),
          );
          const [first] = answers;
          await first;
          assert.ok(sent < 30, `the first answer came after ${sent} of 41 changes`);
          await Promise.all(answers);
          assert.deepEqual(new Set(shown), new Set([4]), "each caller sees the file as the storage holds it");
        },
      },
      {
        name: "#11270: a flush reports the refusals before it and leaves a later one to the flush after that",
        run: async () => {
          const { backend, fs, flush, at } = await refusingPhone();
          let sent = 0;
          backend.refuse = (call) => {
            sent += 1;
            return /^write (first|later)\.json$/u.test(call);
          };
          fs.writeFileSync(at("first.json"), "x");
          const first = assert.rejects(flush(), { code: "EIO", path: at("first.json") }).then(() => {
            assert.equal(fs.existsSync(at("first.json")), false, "the refused file is no longer shown then");
            assert.ok(sent < 10, `the flush answers after ${sent} calls, without the 40 saves made since`);
          });
          // Another request saves while the first one's answer waits for the layer to work out what the refusal left.
          for (let index = 0; index < 40; index += 1)
            fs.writeFileSync(at(index === 0 ? "later.json" : `${index}`), "x");
          const later = assert.rejects(flush(), { code: "EIO", path: at("later.json") });
          await Promise.all([first, later]);
          await flush();
        },
      },
      {
        name: "#11270: a file a waiting rename moves is read from that file, not from another with the same contents",
        run: async () => {
          const { backend, phone, fs, fsp, flush, at } = await refusingPhone();
          for (const damaged of ["backup.json", "primary.json"]) {
            await fsp.writeFile(at("primary.json"), "rows");
            await fsp.copyFile(at("primary.json"), at("backup.json"));
            await fsp.writeFile(at("restored.json"), "old");
            // The storage lost one of the two copies. Both are moved while the read of the second's new name waits.
            const lost = [damaged, damaged === "backup.json" ? "restored.json" : "aside.json"];
            backend.refuse = (call) => lost.some((name) => call === `read ${name}`);
            const leasing = phone.deviceFiles.makeReadable([at("restored.json")]);
            fs.renameSync(at("primary.json"), at("aside.json"));
            fs.renameSync(at("backup.json"), at("restored.json"));
            const lease = await leasing;
            const read = () => fs.readFileSync(at("restored.json"), "utf8");
            for (const when of ["before the renames are sent", "after them"]) {
              if (damaged === "backup.json") assert.throws(read, { code: "EIO" }, `the lost file says so ${when}`);
              else assert.equal(read(), "rows", `the sound file is read ${when}`);
              await flush();
            }
            lease.release();
            backend.refuse = null;
          }
        },
      },
      {
        name: "#11270: a new lease reads a file again whose last read failed, though its copy gave the same bytes",
        run: async () => {
          const { backend, phone, fs, fsp, at } = await refusingPhone();
          await fsp.writeFile(at("primary.json"), "rows");
          await fsp.copyFile(at("primary.json"), at("primary.json.bak"));
          const both = [at("primary.json"), at("primary.json.bak")];
          backend.refuse = (call) => call === "read primary.json";
          const first = await phone.deviceFiles.makeReadable(both);
          assert.throws(() => fs.readFileSync(at("primary.json")), { code: "EIO" });
          assert.equal(fs.readFileSync(at("primary.json.bak"), "utf8"), "rows");
          // Another request waits for the same files while the first still holds them. A copy never stands in for a file
          // the storage still cannot read.
          const second = await phone.deviceFiles.makeReadable(both);
          assert.throws(() => fs.readFileSync(at("primary.json")), { code: "EIO" });
          // Then the storage answers again.
          backend.refuse = null;
          const third = await phone.deviceFiles.makeReadable(both);
          assert.equal(fs.readFileSync(at("primary.json"), "utf8"), "rows");
          first.release();
          second.release();
          third.release();
          assert.equal(phone.deviceFiles.deviceFileStats().readableBytes, 0);
        },
      },
      {
        name: "#11270: an exclusive create never replaces a file a refused change kept at its name or moved there",
        run: async () => {
          const { constants } = nodeFs;
          const creates: Record<string, (phone: Phone, path: string) => void> = {
            write: ({ fs }, path) => fs.writeFileSync(path, "replaced", { flag: "wx" }),
            copy: ({ fs }, path) => fs.copyFileSync(`${PHONE_DATA}/source.json`, path, constants.COPYFILE_EXCL),
          };
          const { backend, phone, fs, fsp, flush, at, stored } = await refusingPhone();
          await fsp.writeFile(at("source.json"), "source");
          for (const [what, create] of Object.entries(creates)) {
            const refusedWith = async (...codes: string[]) => {
              const failure = (await flush().then(
                () => assert.fail("the flush reports the refusals"),
                (error: unknown) => error,
              )) as AggregateError;
              const given = failure.errors.map(
                (error: { code: string; syscall: string }) => `${error.syscall} ${error.code}`,
              );
              const syscall = what === "write" ? "write" : "copyfile";
              assert.deepEqual(given, [...codes, `${syscall} EEXIST`], what);
            };
            // A refused remove keeps the file.
            await fsp.writeFile(at(`kept-${what}.json`), "a person's chat");
            backend.refuse = (call) => call === `remove kept-${what}.json`;
            fs.rmSync(at(`kept-${what}.json`));
            create(phone, at(`kept-${what}.json`));
            await refusedWith("rm EIO");
            assert.equal(stored(`kept-${what}.json`), "a person's chat");
            backend.refuse = null;
            // A rename whose last sync failed is made: the file is at its new name when the create gets there.
            backend.refuseAfter = (call) => call.startsWith("rename ");
            await fsp.writeFile(at(`one-${what}.json`), "a moved chat");
            fs.renameSync(at(`one-${what}.json`), at(`two-${what}.json`));
            await assert.rejects(flush(), { code: "EIO", syscall: "rename" });
            assert.throws(() => create(phone, at(`two-${what}.json`)), { code: "EEXIST" });
            // The same with the storage failing to say what the rename left, for as long as it does not.
            await fsp.writeFile(at(`four-${what}.json`), "another moved chat");
            let silent = true;
            backend.refuse = (call) => silent && /^(readPart|list)/u.test(call);
            fs.renameSync(at(`four-${what}.json`), at(`five-${what}.json`));
            await assert.rejects(flush(), { code: "EIO", syscall: "rename" });
            create(phone, at(`five-${what}.json`));
            await assert.rejects(flush(), { code: "EEXIST" });
            silent = false;
            create(phone, at(`five-${what}.json`));
            await assert.rejects(flush(), { code: "EEXIST" });
            assert.deepEqual(
              [stored(`two-${what}.json`), stored(`five-${what}.json`)],
              ["a moved chat", "another moved chat"],
              what,
            );
            create(phone, at(`six-${what}.json`));
            await flush();
            assert.equal(stored(`six-${what}.json`), what === "write" ? "replaced" : "source");
            backend.refuseAfter = null;
          }
        },
      },
      {
        name: "#11270: a change the storage made and still refused is shown as made, with the bytes the storage holds",
        run: async () => {
          const { backend, phone, fs, fsp, flush, at, stored } = await refusingPhone();
          const files = [
            "moved/in.json",
            "written.json",
            "new.json",
            "same.json",
            "copied.json",
            "log.txt",
            "replaced.json",
          ];
          await fsp.mkdir(at("folder"));
          await fsp.writeFile(at("folder/in.json"), "inside");
          for (const [name, text] of [
            ["written.json", "old"],
            ["same.json", "old"],
            ["copied.json", "old"],
            ["log.txt", "start;"],
            ["replaced.json", "old"],
            ["source.json", "the source"],
            ["gone.json", "gone"],
          ]) {
            await fsp.writeFile(at(name!), text!);
          }
          const lease = await phone.deviceFiles.makeReadable(files.map(at));
          const calls: Array<[string, () => Promise<unknown>]> = [
            ["rename", () => fsp.rename(at("folder"), at("moved"))],
            ["rename", () => fsp.rename(at("source.json"), at("replaced.json"))],
            ["write", () => fsp.writeFile(at("written.json"), "newer")],
            ["write", () => fsp.writeFile(at("new.json"), "new")],
            ["write", () => fsp.writeFile(at("same.json"), "new")],
            ["copyfile", () => fsp.copyFile(at("replaced.json"), at("copied.json"))],
            ["write", () => fsp.appendFile(at("log.txt"), "added;")],
            ["rm", () => fsp.rm(at("gone.json"))],
            ["mkdir", () => fsp.mkdir(at("made"))],
          ];
          for (const [syscall, call] of calls) {
            backend.refuseAfter = (what) => !/^(read|list)/u.test(what);
            await assert.rejects(call(), { code: "EIO", syscall });
            backend.refuseAfter = null;
            const names = (folder: string): string[] =>
              fs.readdirSync(at(folder), { withFileTypes: true }).flatMap((entry) => {
                const path = folder ? `${folder}/${entry.name}` : entry.name;
                return entry.isDirectory() ? [path, ...names(path)] : [`${path} ${fs.statSync(at(path)).size}`];
              });
            const held = [...backend.files].map(([path, bytes]) => `${path} ${bytes.byteLength}`);
            const folders = [...backend.folders].filter((path) => path !== phone.deviceFiles.TEMPORARY_FOLDER);
            assert.deepEqual(names("").sort(), [...held, ...folders].sort(), `the names after a ${syscall}`);
            for (const file of files) {
              if (stored(file) !== null) assert.equal(fs.readFileSync(at(file), "utf8"), stored(file), file);
            }
          }
          assert.deepEqual(files.map(stored), [
            "inside",
            "newer",
            "new",
            "new",
            "the source",
            "start;added;",
            "the source",
          ]);
          // The next append goes after what the refused one left.
          await fsp.appendFile(at("log.txt"), "more;");
          assert.equal(stored("log.txt"), "start;added;more;");
          lease.release();
          await flush();
        },
      },
      {
        name: "#11270: while the storage does not say what a refused change left, no old bytes are shown and none are written over, and then its list is read again",
        run: async () => {
          const { backend, phone, fs, fsp, flush, at, stored } = await refusingPhone();
          // What the file held before is not shown, whether it had bytes or none. Once a read works, its bytes and size
          // are.
          for (const [index, old] of ["old", ""].entries()) {
            for (const how of ["rename", "write"]) {
              const [from, to] = [at(`from-${how}-${index}.json`), `${how}-${index}.json`];
              await fsp.writeFile(from, "newer rows");
              await fsp.writeFile(at(to), old);
              const holding = await phone.deviceFiles.makeReadable([at(to)]);
              assert.equal(fs.readFileSync(at(to), "utf8"), old);
              backend.refuse = (what) => /^(read|list)/u.test(what);
              backend.refuseAfter = (what) => /^(rename|write) /u.test(what);
              const refused = how === "rename" ? fsp.rename(from, at(to)) : fsp.writeFile(at(to), "newer rows");
              await assert.rejects(refused, { code: "EIO", syscall: how });
              assert.throws(() => fs.readFileSync(at(to)), { code: "EIO" }, `${how} over "${old}"`);
              backend.refuse = backend.refuseAfter = null;
              const again = await phone.deviceFiles.makeReadable([at(to)]);
              assert.equal(fs.readFileSync(at(to), "utf8"), "newer rows", `${how} over "${old}"`);
              assert.equal(fs.statSync(at(to)).size, "newer rows".length);
              holding.release();
              again.release();
            }
          }
          // Storage that says so when asked again: the caller has its error once the file is read, and it is read once.
          await fsp.writeFile(at("newer.json"), "newer rows");
          await fsp.writeFile(at("held.json"), "");
          const kept = await phone.deviceFiles.makeReadable([at("held.json")]);
          backend.takeReads();
          let lists = 0;
          backend.refuse = (what) => what.startsWith("readPart") || (what === "list" && (lists += 1) === 1);
          backend.refuseAfter = (what) => what.startsWith("rename ");
          await assert.rejects(fsp.rename(at("newer.json"), at("held.json")), { code: "EIO", syscall: "rename" });
          assert.equal(fs.readFileSync(at("held.json"), "utf8"), "newer rows");
          await flush();
          assert.deepEqual(backend.takeReads(), ["held.json"]);
          kept.release();
          // An empty file nobody keeps readable is read from the storage too, not taken for empty.
          await fsp.writeFile(at("empty.json"), "");
          backend.refuse = (what) => /^(read|list)/u.test(what);
          backend.refuseAfter = (what) => what === "write empty.json";
          await assert.rejects(fsp.writeFile(at("empty.json"), "newer rows"), { code: "EIO", syscall: "write" });
          backend.refuse = backend.refuseAfter = null;
          assert.throws(() => fs.readFileSync(at("empty.json")), { name: "FileNotReadyError" });
          const opened = fs.openSync(at("empty.json"), "r");
          assert.throws(() => fs.readSync(opened, Buffer.alloc(4), 0, 4, 0), { name: "FileNotReadyError" });
          fs.closeSync(opened);
          assert.equal(await fsp.readFile(at("empty.json"), "utf8"), "newer rows");
          // An append then goes to the file's end as the storage has it, or nowhere, whether the layer knew a shorter
          // file at the name or none.
          for (const to of ["shorter.txt", "unseen.txt"]) {
            if (to === "shorter.txt") await fsp.writeFile(at(to), "old");
            await fsp.writeFile(at("from.txt"), "first;second;");
            backend.refuse = (what) => /^(read|list)/u.test(what);
            backend.refuseAfter = (what) => what.startsWith("rename ");
            await assert.rejects(fsp.rename(at("from.txt"), at(to)), { code: "EIO", syscall: "rename" });
            await assert.rejects(fsp.appendFile(at(to), "third;"), { code: "EIO", syscall: "write" });
            assert.equal(stored(to), "first;second;", to);
            backend.refuse = backend.refuseAfter = null;
            await fsp.appendFile(at(to), "third;");
            assert.equal(stored(to), "first;second;third;", to);
            assert.equal(fs.statSync(at(to)).size, "first;second;third;".length, to);
          }
          // Its list still refused, a file that was empty reads what a lease's own read of it gives.
          await fsp.writeFile(at("from.txt"), "moved over nothing");
          await fsp.writeFile(at("was-empty.txt"), "");
          backend.refuse = (what) => /^(readPart|list)/u.test(what);
          backend.refuseAfter = (what) => what.startsWith("rename ");
          await assert.rejects(fsp.rename(at("from.txt"), at("was-empty.txt")), { code: "EIO", syscall: "rename" });
          const reading = await phone.deviceFiles.makeReadable([at("was-empty.txt")]);
          assert.equal(fs.readFileSync(at("was-empty.txt"), "utf8"), "moved over nothing");
          reading.release();
          backend.refuse = backend.refuseAfter = null;
          // A file moved to a name the layer knew nothing at is found by the first request that asks for it.
          for (const how of ["lease", "read"]) {
            await fsp.writeFile(at("from.txt"), "moved");
            backend.refuse = (what) => /^(read|list)/u.test(what);
            backend.refuseAfter = (what) => what.startsWith("rename ");
            await assert.rejects(fsp.rename(at("from.txt"), at(`by-${how}.txt`)), { code: "EIO", syscall: "rename" });
            backend.refuse = backend.refuseAfter = null;
            if (how === "read") assert.equal(await fsp.readFile(at("by-read.txt"), "utf8"), "moved");
            else {
              const asking = await phone.deviceFiles.makeReadable([at("by-lease.txt")]);
              assert.equal(fs.readFileSync(at("by-lease.txt"), "utf8"), "moved");
              asking.release();
            }
          }
          // So is a folder with what is in it, and a handle opened at such a name before the storage answers reads the
          // file.
          await fsp.writeFile(at("from.txt"), "moved;");
          await fsp.mkdir(at("from"));
          await fsp.writeFile(at("from/in.txt"), "inside");
          backend.refuse = (what) => /^(read|list)/u.test(what);
          backend.refuseAfter = (what) => what.startsWith("rename ");
          await assert.rejects(fsp.rename(at("from.txt"), at("to.txt")), { code: "EIO", syscall: "rename" });
          await assert.rejects(fsp.rename(at("from"), at("to")), { code: "EIO", syscall: "rename" });
          backend.refuse = backend.refuseAfter = null;
          const appending = fsp.appendFile(at("to.txt"), "added;");
          for (let ticks = 0; ticks < 5 && !fs.existsSync(at("to.txt")); ticks += 1) await null;
          const handle = await fsp.open(at("to.txt"), "r");
          await appending;
          assert.equal((await handle.readFile()).toString("utf8"), "moved;added;");
          await handle.close();
          const inside = await phone.deviceFiles.makeReadable([at("to/in.txt")]);
          assert.equal(fs.readFileSync(at("to/in.txt"), "utf8"), "inside");
          assert.deepEqual([fs.existsSync(at("from")), fs.existsSync(at("from.txt"))], [false, false]);
          inside.release();
          // The same after a handle's write that left its part: no change waits then, and the next request still finds the
          // file as the storage holds it, also one that has kept it readable all along.
          await fsp.writeFile(at("parts.txt"), "part");
          const reader = await phone.deviceFiles.makeReadable([at("parts.txt")]);
          const writer = await fsp.open(at("parts.txt"), "r+");
          backend.refuse = (what) => /^(read|list)/u.test(what);
          backend.refuseAfter = (what) => what.startsWith("writePart ");
          await assert.rejects(writer.write(Buffer.from(" and more"), 0, 9, 4), { code: "EIO", syscall: "write" });
          backend.refuse = backend.refuseAfter = null;
          (await phone.deviceFiles.makeReadable([])).release();
          assert.equal(fs.statSync(at("parts.txt")).size, "part and more".length);
          await writer.close();
          assert.equal(fs.readFileSync(at("parts.txt"), "utf8"), "part and more");
          reader.release();
          // Nor does the size the layer knew say which file a later refused write left.
          await fsp.writeFile(at("from.txt"), "a longer text");
          await fsp.writeFile(at("later.txt"), "");
          const holding = await phone.deviceFiles.makeReadable([at("later.txt")]);
          backend.refuse = (what) => /^(read|list)/u.test(what);
          backend.refuseAfter = (what) => what.startsWith("rename ");
          await assert.rejects(fsp.rename(at("from.txt"), at("later.txt")), { code: "EIO", syscall: "rename" });
          backend.refuse = (what) => /^((read|write) later\.txt|list)$/u.test(what);
          await assert.rejects(fsp.writeFile(at("later.txt"), "of one length"), { code: "EIO", syscall: "write" });
          backend.refuse = backend.refuseAfter = null;
          const again = await phone.deviceFiles.makeReadable([at("later.txt")]);
          assert.equal(fs.readFileSync(at("later.txt"), "utf8"), "a longer text");
          assert.equal(fs.statSync(at("later.txt")).size, "a longer text".length);
          holding.release();
          again.release();
        },
      },
      {
        name: "random overlapping calls answer as on Node, and with the storage refusing some, leave the layer showing what the storage holds",
        run: async () => {
          const backend = new MemoryBackend();
          const phone = await openPhone(backend);
          const withNode = process.platform !== "win32";
          if (!withNode)
            console.log("Random calls are compared with Node only on POSIX: Windows answers renames differently.");
          const started = performance.now();
          const { sequences, calls, refusedCalls } = await runRandomSequences({
            phone,
            backend,
            node: { fs: nodeFs, fsp: nodeFsPromises },
            nodeRoot: join(scratch, "random"),
            phoneRoot: PHONE_DATA,
            seeds: seedsToRun(RANDOM_SEQUENCES),
            withNode,
          });
          console.log(
            `random calls: ${sequences} sequences, ${calls} calls each run, ${refusedCalls} refused, ` +
              `${Math.round(performance.now() - started)} ms`,
          );
        },
      },
      {
        name: "a file's bytes leave memory once no lease keeps it readable and the storage has answered, refused or not",
        run: async () => {
          setFlagsFromString("--expose_gc");
          const gc = runInNewContext("gc") as () => void;
          const bytesInMemory = () => {
            gc();
            gc();
            return process.memoryUsage().arrayBuffers;
          };
          const { backend, phone, fs, fsp, flush, at, refuseOnce } = await refusingPhone();
          const megabytes = (count: number, fill: number) => new Uint8Array(count * 1_000_000).fill(fill);
          const stored = () => [...backend.files.values()].reduce((sum, bytes) => sum + bytes.byteLength, 0);
          const before = bytesInMemory();
          fs.writeFileSync(at("kept.bin"), megabytes(4, 0));
          fs.writeFileSync(at("a.bin"), megabytes(4, 1));
          await fsp.appendFile(at("a.bin"), megabytes(4, 2));
          fs.copyFileSync(at("a.bin"), at("b.bin"));
          fs.renameSync(at("b.bin"), at("c.bin"));
          const lease = await phone.deviceFiles.makeReadable([at("a.bin"), at("c.bin")]);
          assert.equal(fs.readFileSync(at("c.bin")).byteLength, 8_000_000);
          refuseOnce("write a.bin", "rename c.bin d.bin");
          fs.writeFileSync(at("a.bin"), megabytes(4, 3));
          fs.renameSync(at("c.bin"), at("d.bin"));
          await assert.rejects(flush());
          const read = (path: string) => {
            const bytes = fs.readFileSync(at(path));
            return [bytes.byteLength, bytes[0], bytes.at(-1)];
          };
          assert.deepEqual(read("a.bin"), [8_000_000, 1, 2]);
          assert.deepEqual(read("c.bin"), [8_000_000, 1, 2]);
          lease.release();
          await flush();
          const kept = bytesInMemory() - before - stored();
          console.log(`bytes in memory besides the storage's after leases end: ${kept}`);
          assert.ok(kept < 2_000_000, `${kept} bytes kept besides what the storage holds`);
        },
      },
      {
        name: "a file the storage cannot read throws that error when read, and the store falls back to its .bak as Node does",
        run: async () => {
          // A chat whose message shard has a .bak that differs from it.
          const storage = filesInFolder(join(nodeWritten, "storage"));
          const chatId = computer.CHAT_IDS.find((id: string) => {
            const shard = `tables/messages/${encodeShardKey(id)}.json`;
            return storage.has(`${shard}.bak`) && !isDeepStrictEqual(storage.get(shard), storage.get(`${shard}.bak`));
          });
          assert.ok(chatId, "a message shard has a .bak");
          const shard = `tables/messages/${encodeShardKey(chatId)}.json`;
          // Node: with the shard as written, and with its primary unreadable, so the .bak is read.
          useNodeFolder(nodeWritten);
          let db = await computer.openStore();
          const whole = await computer.chatMessages(db, chatId);
          await db._fileStore.close();
          const broken = useNodeFolder(nodeWritten);
          writeFileSync(join(broken, "storage", shard), "{");
          db = await computer.openStore();
          const fromBackup = await computer.chatMessages(db, chatId);
          await db._fileStore.close();
          assert.notDeepEqual(fromBackup, whole);
          // The phone, with the storage failing to read the .bak, and then the primary.
          for (const [unreadable, expected] of [
            [`${shard}.bak`, whole],
            [shard, fromBackup],
          ] as const) {
            const backend = MemoryBackend.fromFolder(nodeWritten);
            backend.refuse = (call) => call === `read storage/${unreadable}`;
            const phone = await openPhone(backend);
            const scenario = await phone.loadScenario();
            const phoneDb = await scenario.openStore();
            assert.deepEqual(await scenario.chatMessages(phoneDb, chatId), expected, unreadable);
            await phoneDb._fileStore.close();
            await phone.deviceFiles.flushDeviceFiles();
          }
          // What the layer gives a synchronous read of such a file: the storage's error, as Node's read of one does.
          const backend = new MemoryBackend();
          const phone = await openPhone(backend);
          await phone.fsp.writeFile(`${PHONE_DATA}/damaged.json`, "{}");
          await phone.fsp.writeFile(`${PHONE_DATA}/empty.json`, "");
          backend.refuse = (call) => call === "read damaged.json" || call === "read empty.json";
          const lease = await phone.deviceFiles.makeReadable([
            `${PHONE_DATA}/damaged.json`,
            `${PHONE_DATA}/empty.json`,
          ]);
          for (const name of ["damaged.json", "empty.json"]) {
            assert.throws(() => phone.fs.readFileSync(`${PHONE_DATA}/${name}`), { code: "EIO", syscall: "open" }, name);
          }
          lease.release();
          // The login, whose reader takes a failed read as no login: the start stops instead.
          const withLogin = new MemoryBackend();
          withLogin.files.set(".remote-login.json", new Uint8Array([123, 125]));
          withLogin.refuse = (call) => call === "read .remote-login.json";
          await assert.rejects(openPhone(withLogin), { code: "EIO", path: `${PHONE_DATA}/.remote-login.json` });
        },
      },
      {
        name: "appends that overlap all reach the file, and a data folder at / works as any other",
        run: async () => {
          const backend = new MemoryBackend();
          const phone = await openPhone(backend);
          const path = `${PHONE_DATA}/log.txt`;
          await phone.fsp.writeFile(path, "start;");
          await Promise.all(["a;", "b;", "c;"].map((line) => phone.fsp.appendFile(path, line)));
          assert.equal(Buffer.from(backend.files.get("log.txt")!).toString("utf8"), "start;a;b;c;");
          const onNode = join(scratch, "appends.txt");
          writeFileSync(onNode, "start;");
          await Promise.all(["a;", "b;", "c;"].map((line) => nodeFsPromises.appendFile(onNode, line)));
          assert.equal(readFileSync(onNode, "utf8").length, "start;a;b;c;".length);
          // An append, then a synchronous write before it settles: the append lands after the write, as on Node.
          const appending = phone.fsp.appendFile(path, "d;");
          phone.fs.writeFileSync(path, "new;");
          await appending;
          const appendingOnNode = nodeFsPromises.appendFile(onNode, "d;");
          writeFileSync(onNode, "new;");
          await appendingOnNode;
          assert.deepEqual(
            [await phone.fsp.readFile(path, "utf8"), readFileSync(onNode, "utf8")],
            ["new;d;", "new;d;"],
          );

          const atRoot = new MemoryBackend();
          atRoot.files.set("x.json", new Uint8Array([123, 125]));
          const rootPhone = await startPhone();
          await rootPhone.deviceFiles.openDeviceFiles(atRoot, "/");
          assert.deepEqual([rootPhone.fs.existsSync("/x.json"), rootPhone.fs.readdirSync("/")], [true, ["x.json"]]);
          assert.equal(await rootPhone.fsp.readFile("/x.json", "utf8"), "{}");
          await rootPhone.fsp.mkdir("/folder");
          await rootPhone.fsp.writeFile("/folder/y.json", "y");
          assert.deepEqual([...atRoot.files.keys()].sort(), ["folder/y.json", "x.json"]);
        },
      },
      {
        name: "start-up's message index holds one chat's messages at a time, however fast the storage answers",
        run: async () => {
          const dir = useNodeFolder(nodeWritten);
          const nodeDb = await computer.openStore();
          for (let chat = 0; chat < 12; chat += 1) {
            for (let message = 0; message < 4; message += 1) {
              const id = `index-${chat}-${message}`;
              await computer.addMessage(nodeDb, id, `index-${chat}`, `${message} ${"a reply ".repeat(2_000)}`);
            }
          }
          await nodeDb._fileStore.close();
          const backend = MemoryBackend.fromFolder(dir);
          backend.answerAtOnce = true;
          const phone = await openPhone(backend);
          const scenario = await phone.loadScenario();
          const files = [...backend.filesUnder("storage")];
          const shards = files.filter(([path]) => path.startsWith("tables/messages/")).map(([, bytes]) => bytes.length);
          const atStart = files.filter(([path]) => !lazy(`storage/${path}`)).reduce((sum, [, b]) => sum + b.length, 0);
          phone.deviceFiles.deviceFileStats();
          const db = await scenario.openStore();
          const held = phone.deviceFiles.deviceFileStats().peakReadableBytes;
          // What start-up keeps readable while it runs, and one shard with its .bak.
          const most = atStart + 2 * Math.max(...shards);
          console.log(`start-up's message index: ${held} bytes readable at most, of ${most} allowed`);
          assert.ok(shards.length > 12 && shards.reduce((sum, bytes) => sum + bytes, 0) > 3 * most, `${shards}`);
          assert.ok(held <= most, `${held} bytes held at once during start-up, more than ${most}`);
          await db._fileStore.close();
        },
      },
      {
        name: "what the layer holds: the file list per 1,000 files, and a large chat's bytes before, during and after",
        run: async () => {
          setFlagsFromString("--expose_gc");
          const gc = runInNewContext("gc") as () => void;
          const heap = () => {
            gc();
            gc();
            return process.memoryUsage().heapUsed;
          };
          const many = new MemoryBackend();
          for (let index = 0; index < 20_000; index += 1) {
            many.files.set(`storage/tables/chats/chat-${String(index).padStart(6, "0")}.json`, new Uint8Array(0));
          }
          many.folders.add("storage").add("storage/tables").add("storage/tables/chats");
          const phone = await startPhone();
          const before = heap();
          await phone.deviceFiles.openDeviceFiles(many, PHONE_DATA);
          const perThousand = Math.round((heap() - before) / 20);
          console.log(`file list: ${perThousand} bytes per 1,000 files`);
          assert.ok(perThousand < 1_000_000, `${perThousand} bytes per 1,000 files`);

          // A chat whose message shard is a few megabytes.
          const big = useNodeFolder(nodeWritten);
          const nodeDb = await computer.openStore();
          for (let index = 0; index < 400; index += 1) {
            const id = `big-${String(index).padStart(4, "0")}`;
            await computer.addMessage(nodeDb, id, "c4", `${index} ${"long reply ".repeat(900)}`);
          }
          await nodeDb._fileStore.close();
          const shardFile = `${encodeShardKey("c4")}.json`;
          const shardBytes = readFileSync(join(big, "storage", "tables", "messages", shardFile)).byteLength;
          assert.ok(shardBytes > 3_000_000, `${shardBytes} bytes`);

          useNodeFolder(big);
          let started = performance.now();
          const nodeStore = await computer.openStore();
          const nodeOpenMs = performance.now() - started;
          started = performance.now();
          await computer.chatMessages(nodeStore, "c4");
          const nodeLoadMs = performance.now() - started;
          await nodeStore._fileStore.close();

          const backend = MemoryBackend.fromFolder(big);
          const bigPhone = await openPhone(backend);
          const scenario = await bigPhone.loadScenario();
          const { deviceFileStats } = bigPhone.deviceFiles;
          started = performance.now();
          const db = await scenario.openStore();
          const phoneOpenMs = performance.now() - started;
          await tick();
          const beforeLoad = deviceFileStats();
          started = performance.now();
          const rows = await scenario.chatMessages(db, "c4");
          const phoneLoadMs = performance.now() - started;
          const during = deviceFileStats();
          await tick();
          const after = deviceFileStats();
          console.log(
            `a ${shardBytes}-byte chat: ${beforeLoad.readableBytes} bytes held before its load, ` +
              `${during.peakReadableBytes} at most during it, ${after.readableBytes} after`,
          );
          console.log(
            `open the store: Node on disk ${nodeOpenMs.toFixed(0)} ms, phone layer in memory ${phoneOpenMs.toFixed(0)} ms; ` +
              `load the chat: ${nodeLoadMs.toFixed(0)} ms and ${phoneLoadMs.toFixed(0)} ms`,
          );
          assert.equal(rows.length, 405);
          assert.equal(beforeLoad.readableBytes, 0);
          assert.ok(during.peakReadableBytes >= shardBytes, `${during.peakReadableBytes} held during the load`);
          assert.equal(after.readableBytes, 0);
          await db._fileStore.close();
        },
      },
    ]);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
    await temp.remove();
  }
}
