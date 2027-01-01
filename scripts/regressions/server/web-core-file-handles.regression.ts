// File handles, file streams, copies and the temporary folder in the phone build (#11270). The phone's file layer
// (platform-web/device-files.ts) gives them through the fs stand-ins (platform-web/file-handles.ts, node/fs.ts,
// node/fs/promises.ts, node/os.ts), over storage that takes parts of a file and keeps no file open
// (fixtures/device-files-backend.ts). The same steps run on Node in a real folder and on the phone, and every answer
// and error must match:
// - handles: reads and writes at positions, past the end and of zero bytes, at the cursor, truncate longer and shorter,
//   readFile and writeFile, an append to a new file and one that is there, two handles on one file, a handle that
//   follows its file through a rename, exclusive creation of a file that exists, flags a handle cannot do, a handle's
//   read stream;
// - read streams: a range, a range past the end, an empty file, a missing file, a reader that stops early;
// - write streams: many small writes, one large one, destroy before finish, a second stream on the same path;
// - copyFile, cp of a folder with a filter, cp's refusals, and mkdtemp.
// Where the phone answers otherwise on purpose (a handle on a removed or replaced file, a second writer while the first
// still gathers bytes) both answers are pinned. Then, on the phone only:
// - tmpdir() is a folder of the data folder that no list of the data folder shows, emptied when the layer opens;
// - a write stream holds its writer back while storage is slow;
// - storage refusing a part in the middle of a stream, filling up, refusing a size change or a sync: the caller gets
//   Node's error, the layer shows what storage holds, and no synchronous read gets old or half-written bytes;
// - 200 MiB through a read stream, a write stream and a copy, with the most bytes the page held asserted;
// - an append is a part write at the file's end and a sync, timed on 1,000 appends to a 20 MiB file.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as nodeFs from "node:fs";
import { crc32 } from "node:zlib";
import * as nodeFsPromises from "node:fs/promises";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { pipeline as nodePipeline } from "node:stream/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { format, isDeepStrictEqual } from "node:util";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { bundleWithSwitch } from "../../web-core-switch.mjs";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { openZipArchive } from "../../../packages/server/src/lib/zip-reader.ts";

type Any = any;
type Kit = { fs: typeof nodeFs; fsp: typeof nodeFsPromises; pipeline: typeof nodePipeline };
type DeviceFiles = typeof import("../../../packages/server/src/platform-web/device-files.ts");
type Phone = Kit & {
  writeStoredZipArchive: typeof import("../../../packages/server/src/platform/backup/stored-zip.ts").writeStoredZipArchive;
  deviceFiles: DeviceFiles;
  os: { tmpdir(): string };
  loadLogger(): Promise<{ warn: (...line: unknown[]) => void }>;
};
type Outcome = { value: unknown } | { code: string; syscall?: string; message: string };
type Step = {
  name: string;
  /** Why Windows answers otherwise; the step is skipped there. */
  posixOnly?: string;
  run: (kit: Kit, at: (path: string) => string) => Promise<unknown>;
};

const root = fileURLToPath(new URL("../../../", import.meta.url));
const PHONE_DATA = "/data";
const MiB = 1024 * 1024;
/** The most bytes one storage call carries (device-files.ts's PART_BYTES, checked below). */
const PART_BYTES = MiB;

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
// regression-layout: source-path the phone bundle's entry names the modules it bundles; no source is read as text.
const entry = [
  'import "host-hand-over";',
  'export * as deviceFiles from "./packages/server/src/platform-web/device-files.ts";',
  'export * as fs from "node:fs";',
  'export * as fsp from "node:fs/promises";',
  'export * as os from "node:os";',
  'export { pipeline } from "node:stream/promises";',
  'export { writeStoredZipArchive } from "./packages/server/src/platform/backup/stored-zip.ts";',
  'export const loadLogger = async () => (await import("./packages/server/src/lib/logger.ts")).logger;',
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
  { root },
);
assert.deepEqual(found.missing, []);
const bundleText = result.outputFiles[0]!.text;
let instances = 0;
/** A fresh phone, its files open on `backend`, as after the app starts again. */
async function openPhone(backend: MemoryBackend, warnings?: string[]): Promise<Phone> {
  instances += 1;
  const text = `${bundleText}\n// phone ${instances}\n`;
  const phone = (await import(`data:text/javascript;base64,${Buffer.from(text).toString("base64")}`)) as Phone;
  if (warnings) {
    const logger = await phone.loadLogger();
    logger.warn = (_error: unknown, ...line: unknown[]) => void warnings.push(format(...line));
  }
  await phone.deviceFiles.openDeviceFiles(backend, PHONE_DATA);
  return phone;
}

// ── Helpers ──

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "marinara-file-handles-")));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));

const B = (text: string) => Buffer.from(text, "utf8");
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
/** `size` bytes that differ from part to part, so a part written at the wrong place shows. */
function pattern(size: number, seed = 1) {
  const bytes = new Uint8Array(size);
  for (let at = 0; at < size; at += 1) bytes[at] = (at * 31 + seed * 7 + (at >> 20)) & 255;
  return bytes;
}
/** Paths, with the folder the steps ran in as <root> and "/" between names. */
const clean = (value: unknown, under: string): unknown =>
  typeof value === "string"
    ? value.split(under).join("<root>").split("\\").join("/")
    : Array.isArray(value)
      ? value.map((item) => clean(item, under))
      : value && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clean(item, under)]))
        : value === undefined
          ? "undefined"
          : value;
/** A call's value or its error, as callers read it. */
async function outcome(run: () => unknown): Promise<Outcome> {
  try {
    return { value: await run() };
  } catch (error) {
    const { code, syscall, message, name } = error as {
      code?: string;
      syscall?: string;
      message: string;
      name: string;
    };
    return { code: code ?? name, ...(syscall ? { syscall } : {}), message };
  }
}
/** The next `event`, or the stream's error before it. */
const once = (emitter: Any, event: string) =>
  new Promise<unknown>((resolve, reject) => {
    const failed = (error: unknown) => {
      emitter.off(event, done);
      reject(error);
    };
    const done = (value: unknown) => {
      emitter.off("error", failed);
      resolve(value);
    };
    emitter.once(event, done);
    if (event !== "error") emitter.once("error", failed);
  });
/** The stream's error, or "finished" when it emits 'finish' instead. */
const failureOf = (stream: Any) =>
  new Promise<unknown>((resolve) => {
    stream.once("error", resolve);
    stream.once("finish", () => resolve("finished"));
  });
/** 'close', which follows 'error' at once: wait for it from before the error. */
const closeOf = (emitter: Any) => new Promise<void>((resolve) => emitter.once("close", () => resolve()));
const collect = async (stream: AsyncIterable<Uint8Array>) => {
  const parts: Buffer[] = [];
  for await (const chunk of stream) parts.push(Buffer.from(chunk));
  return Buffer.concat(parts);
};
/** Ends a write stream and waits for 'finish' and 'close'. */
async function ended(stream: Any) {
  const finished = once(stream, "finish");
  const closed = once(stream, "close");
  stream.end();
  await finished;
  await closed;
}
/** What a folder holds, by path below it: a file's hex bytes, or "folder". */
async function treeOf(fsp: Kit["fsp"], dir: string, prefix = ""): Promise<Record<string, string>> {
  const tree: Record<string, string> = {};
  for (const entry of (await fsp.readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = `${prefix}${entry.name}`;
    if (entry.isDirectory()) {
      tree[path] = "folder";
      Object.assign(tree, await treeOf(fsp, join(dir, entry.name).split("\\").join("/"), `${path}/`));
    } else tree[path] = hex(await fsp.readFile(`${dir}/${entry.name}`));
  }
  return tree;
}

// ── The steps, run in order in one folder on each side ──

const STEPS: Step[] = [
  {
    name: "a 'w' handle writes at positions, past the end, of zero bytes and at its cursor, and cannot read",
    run: async ({ fsp }, at) => {
      await fsp.mkdir(at("h"));
      const handle = await fsp.open(at("h/a.bin"), "w");
      const log: unknown[] = [];
      log.push((await handle.write(B("hello"), 0, 5, 0)).bytesWritten);
      log.push((await handle.write(B("XY"), 0, 2, 10)).bytesWritten);
      log.push((await handle.write(B("zz"), 0, 0, 3)).bytesWritten);
      log.push((await handle.write(B("abc"))).bytesWritten);
      log.push((await handle.stat()).size);
      log.push(await outcome(() => handle.read(Buffer.alloc(2), 0, 2, 0)));
      await handle.close();
      log.push(hex(await fsp.readFile(at("h/a.bin"))));
      return log;
    },
  },
  {
    name: "an 'r' handle reads at positions, past the end, nothing, from its cursor, and readFile from there",
    run: async ({ fsp }, at) => {
      const handle = await fsp.open(at("h/a.bin"), "r");
      const buffer = Buffer.alloc(8);
      const read = async (offset: number, length: number, position?: number | null) => {
        const { bytesRead } = await handle.read(buffer, offset, length, position);
        return [bytesRead, hex(buffer.subarray(offset, offset + bytesRead))];
      };
      const log: unknown[] = [await read(0, 4, 8), await read(0, 4, 20), await read(0, 0, 0)];
      log.push(await read(0, 5, null), await read(2, 5), hex(await handle.readFile()));
      log.push(await outcome(() => handle.write(B("x"), 0, 1, 0)));
      log.push((await handle.stat()).size, (await handle.stat()).isFile());
      await handle.close();
      log.push(await outcome(() => handle.read(buffer, 0, 1, 0)));
      log.push(await outcome(() => handle.stat()));
      log.push(await outcome(() => handle.close()));
      return log;
    },
  },
  {
    name: "an 'r' handle cannot truncate",
    posixOnly: "Windows answers EPERM for ftruncate on a handle opened for reading",
    run: async ({ fsp }, at) => {
      const handle = await fsp.open(at("h/a.bin"), "r");
      try {
        return await outcome(() => handle.truncate(1));
      } finally {
        await handle.close();
      }
    },
  },
  {
    name: "an 'r+' handle truncates longer and shorter, and writes at its cursor",
    run: async ({ fsp }, at) => {
      const handle = await fsp.open(at("h/a.bin"), "r+");
      await handle.truncate(20);
      const longer = [(await handle.stat()).size, hex(await fsp.readFile(at("h/a.bin")))];
      await handle.truncate(3);
      const shorter = (await handle.stat()).size;
      await handle.write(B("Q"));
      await handle.truncate();
      const emptied = (await handle.stat()).size;
      await handle.write(B("R"), 0, 1, 2);
      await handle.close();
      return [longer, shorter, emptied, hex(await fsp.readFile(at("h/a.bin")))];
    },
  },
  {
    name: "two handles on one file: each sees the other's writes and size once they resolve",
    run: async ({ fsp }, at) => {
      await fsp.writeFile(at("h/two.txt"), "0123456789");
      const writer = await fsp.open(at("h/two.txt"), "r+");
      const reader = await fsp.open(at("h/two.txt"), "r");
      const buffer = Buffer.alloc(12);
      await writer.write(B("MN"), 0, 2, 1);
      const first = await reader.read(buffer, 0, 12, 0);
      const seen = buffer.subarray(0, first.bytesRead).toString();
      await writer.truncate(4);
      const size = (await reader.stat()).size;
      const second = (await reader.read(buffer, 0, 12, 0)).bytesRead;
      await writer.write(B("end"), 0, 3, 8);
      const third = (await reader.read(buffer, 0, 12, 0)).bytesRead;
      await writer.close();
      await reader.close();
      return [seen, size, second, third, hex(await fsp.readFile(at("h/two.txt")))];
    },
  },
  {
    name: "a handle follows its file through a rename",
    posixOnly: "Windows refuses to rename a file that is open",
    run: async ({ fsp }, at) => {
      await fsp.writeFile(at("h/moving.txt"), "moving");
      const handle = await fsp.open(at("h/moving.txt"), "r+");
      await fsp.rename(at("h/moving.txt"), at("h/moved.txt"));
      await handle.write(B("R"), 0, 1, 0);
      const size = (await handle.stat()).size;
      await handle.close();
      return [size, await fsp.readFile(at("h/moved.txt"), "utf8"), await outcome(() => fsp.stat(at("h/moving.txt")))];
    },
  },
  {
    name: "exclusive creation, a missing folder or file, and a folder opened as a file",
    run: async ({ fsp }, at) => {
      const log: unknown[] = [await outcome(() => fsp.open(at("h/a.bin"), "wx"))];
      const made = await fsp.open(at("h/new.bin"), "wx");
      await made.write(B("new"), 0, 3, 0);
      await made.close();
      log.push(await fsp.readFile(at("h/new.bin"), "utf8"));
      log.push(await outcome(() => fsp.open(at("h/none/x.bin"), "w")));
      log.push(await outcome(() => fsp.open(at("h/missing.bin"), "r")));
      log.push(await outcome(() => fsp.open(at("h/missing.bin"), "r+")));
      const folder = await fsp.open(at("h"), "r");
      await folder.sync();
      log.push((await folder.stat()).isDirectory());
      await folder.close();
      return log;
    },
  },
  {
    name: "a folder opened for writing is refused",
    posixOnly: "Windows answers EISDIR or EPERM for other reasons",
    run: async ({ fs, fsp }, at) => [
      await outcome(() => fsp.open(at("h"), "r+")),
      await outcome(() => fsp.open(at("h"), "w")),
      await outcome(() => fsp.open(at("h"), "wx")),
      await outcome(() => fsp.open(at("h"), fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_APPEND)),
    ],
  },
  {
    name: "readFile and writeFile through a handle, chmod, sync and datasync",
    run: async ({ fsp }, at) => {
      const handle = await fsp.open(at("h/rw.txt"), "w");
      await handle.writeFile("one");
      await handle.writeFile(B("two"));
      await handle.chmod(0o600);
      await handle.datasync();
      await handle.sync();
      const size = (await handle.stat()).size;
      await handle.close();
      const reader = await fsp.open(at("h/rw.txt"), "r");
      const text = (await reader.readFile()).toString();
      const again = (await reader.readFile()).byteLength;
      await reader.close();
      return [size, text, again];
    },
  },
  {
    // The flags a package's api.files.append opens its file with (platform/folder-file-store.ts).
    name: "an append handle makes a missing file, keeps one that is there and writes at its end",
    run: async ({ fs, fsp }, at) => {
      const { O_WRONLY, O_CREAT, O_APPEND, O_NOFOLLOW } = fs.constants;
      const flags = O_WRONLY | O_CREAT | O_APPEND | (O_NOFOLLOW ?? 0);
      const text = () => fsp.readFile(at("h/log.jsonl"), "utf8");
      const first = await fsp.open(at("h/log.jsonl"), flags, 0o600);
      const log: unknown[] = [await text()];
      await first.writeFile("one\n");
      // Another writer's bytes come first: an append goes to the end of the file as it is when it writes.
      await fsp.appendFile(at("h/log.jsonl"), "two\n");
      await first.write(B("three\n"));
      log.push((await first.stat()).size, await outcome(() => first.read(Buffer.alloc(1), 0, 1, 0)));
      await first.close();
      const again = await fsp.open(at("h/log.jsonl"), O_WRONLY | O_CREAT | O_APPEND);
      await again.chmod(0o600);
      await again.writeFile("four\n");
      await again.close();
      log.push(await text(), await outcome(() => fsp.open(at("h/none/log.jsonl"), flags)));
      return log;
    },
  },
  {
    name: "a handle checks offset and length as Node does; reads made together follow on; a second close() waits too",
    run: async ({ fsp }, at) => {
      await fsp.writeFile(at("h/checks.txt"), "abcdef");
      const handle = await fsp.open(at("h/checks.txt"), "r+");
      const two = B("xy");
      const log: unknown[] = [
        await outcome(() => handle.write(two, 0, 5)),
        await outcome(() => handle.write(two, 3, 0)),
        await outcome(() => handle.write(two, 0, -1)),
        await outcome(() => handle.write(two, -1, 1)),
        (await handle.write(two, 2, 0)).bytesWritten,
        await outcome(() => handle.read(Buffer.alloc(2), 0, 5, 0)),
        await outcome(() => handle.read(Buffer.alloc(2), 3, 1, 0)),
        await outcome(() => handle.read(Buffer.alloc(2), 0, -1, 0)),
        await outcome(() => handle.read(Buffer.alloc(2), -1, 1, 0)),
        (await handle.read(Buffer.alloc(2), 3, 0, 0)).bytesRead,
      ];
      // Which of the two gets which part is up to the system on Node; that they follow on is not.
      const [a, b] = [Buffer.alloc(2), Buffer.alloc(2)];
      await Promise.all([handle.read(a, 0, 2), handle.read(b, 0, 2)]);
      const rest = Buffer.alloc(4);
      const { bytesRead } = await handle.read(rest, 0, 4);
      log.push([a.toString(), b.toString()].sort(), rest.subarray(0, bytesRead).toString());
      // Two reads of a one-byte file together, then a write at the cursor: the cursor moved on by the one byte read.
      await fsp.writeFile(at("h/one.txt"), "a");
      const short = await fsp.open(at("h/one.txt"), "r+");
      const reads = await Promise.all([short.read(Buffer.alloc(2), 0, 2), short.read(Buffer.alloc(2), 0, 2)]);
      await short.write(B("Z"));
      await short.close();
      log.push(reads.map((read) => read.bytesRead).sort(), await fsp.readFile(at("h/one.txt"), "utf8"));
      const first = handle.close();
      const second = handle.close();
      log.push(await outcome(() => first), await outcome(() => second));
      return log;
    },
  },
  {
    name: "a 'w' handle's read stream errors; close()'s callback answers as Node's for read and write streams",
    run: async ({ fs, fsp }, at) => {
      const handle = await fsp.open(at("h/w-stream.txt"), "w");
      await handle.write(B("abc"), 0, 3, 0);
      const error = await outcome(() => collect(handle.createReadStream()));
      const closeCallback = (closing: Any) =>
        new Promise<unknown>((resolve) =>
          closing.close((...args: Any[]) => resolve(args.map((arg) => arg?.code ?? String(arg)))),
        );
      const live = await closeCallback(fs.createReadStream(at("h/a.bin")));
      const read = fs.createReadStream(at("h/a.bin"));
      const readClosed = once(read, "close");
      await collect(read);
      await readClosed;
      const destroyed = fs.createReadStream(at("h/a.bin"));
      const destroyedClosed = once(destroyed, "close");
      destroyed.destroy();
      await destroyedClosed;
      const written = fs.createWriteStream(at("h/close-w.txt"));
      written.write("x");
      const writtenLive = await closeCallback(written);
      return [
        error,
        await outcome(() => handle.close()),
        live,
        await closeCallback(read),
        await closeCallback(destroyed),
        writtenLive,
        await closeCallback(written),
        await fsp.readFile(at("h/close-w.txt"), "utf8"),
      ];
    },
  },
  {
    name: "a handle's read stream reads a range and closes the handle, unless told not to",
    run: async ({ fsp }, at) => {
      await fsp.writeFile(at("h/s.txt"), "0123456789");
      const handle = await fsp.open(at("h/s.txt"), "r");
      const stream = handle.createReadStream({ start: 2, end: 5 });
      const closed = once(stream, "close");
      const text = (await collect(stream)).toString();
      await closed;
      const after = await outcome(() => handle.stat());
      const kept = await fsp.open(at("h/s.txt"), "r");
      const first = (await collect(kept.createReadStream({ start: 0, end: 1, autoClose: false }))).toString();
      const size = (await kept.stat()).size;
      const rest = (await collect(kept.createReadStream({ start: 8 }))).toString();
      return [text, after, first, size, rest];
    },
  },
  {
    name: "read streams: a range, a range past the end, a start past the end, an empty file, the path",
    run: async ({ fs, fsp }, at) => {
      await fsp.mkdir(at("r"));
      await fsp.writeFile(at("r/r.txt"), "0123456789ab");
      await fsp.writeFile(at("r/empty.txt"), "");
      const read = async (path: string, options?: object) => {
        const stream = fs.createReadStream(at(path), options as Any);
        let ends = 0;
        stream.on("end", () => (ends += 1));
        const bytes = await collect(stream);
        return [bytes.toString(), ends, stream.path];
      };
      return [
        await read("r/r.txt", { start: 3, end: 10 }),
        await read("r/r.txt", { start: 5, end: 1000 }),
        await read("r/r.txt", { start: 50 }),
        await read("r/r.txt", { end: 0 }),
        await read("r/empty.txt"),
        await read("r/r.txt"),
      ];
    },
  },
  {
    name: "a read stream of a missing file errors, and a range out of order or not a number is refused",
    run: async ({ fs }, at) => {
      const missing = fs.createReadStream(at("r/none.txt"));
      const error = await outcome(async () => {
        throw await once(missing, "error");
      });
      return [
        error,
        await outcome(() => fs.createReadStream(at("r/r.txt"), { start: 5, end: 2 })),
        await outcome(() => fs.createReadStream(at("r/r.txt"), { start: -1 })),
        await outcome(() => fs.createReadStream(at("r/r.txt"), { start: 1.5 })),
        await outcome(() => fs.createReadStream(at("r/r.txt"), { start: "1" as Any })),
      ];
    },
  },
  {
    name: "a reader that stops early destroys the stream, and a pipeline copies a file of many parts",
    run: async ({ fs, fsp, pipeline }, at) => {
      const bytes = pattern(3 * MiB + 17);
      await fsp.writeFile(at("r/big.bin"), bytes);
      const stream = fs.createReadStream(at("r/big.bin"));
      const closed = once(stream, "close");
      let got = 0;
      for await (const chunk of stream) {
        got = (chunk as Buffer).byteLength;
        break;
      }
      await closed;
      await pipeline(fs.createReadStream(at("r/big.bin")), fs.createWriteStream(at("r/copy.bin")));
      return [got > 0, stream.destroyed, sha(await fsp.readFile(at("r/copy.bin"))) === sha(bytes)];
    },
  },
  {
    name: "write streams: many small writes and one large one, with bytesWritten and the path",
    run: async ({ fs, fsp }, at) => {
      await fsp.mkdir(at("w"));
      const small = fs.createWriteStream(at("w/small.bin"));
      const written: Buffer[] = [];
      for (let index = 0; index < 5000; index += 1) {
        const chunk = Buffer.from(pattern(300, index));
        written.push(chunk);
        if (!small.write(chunk)) await once(small, "drain");
      }
      await ended(small);
      const large = fs.createWriteStream(at("w/large.bin"), { mode: 0o600 });
      const bytes = pattern(5 * MiB + 3, 9);
      large.write(bytes);
      await ended(large);
      return [
        small.bytesWritten,
        sha(await fsp.readFile(at("w/small.bin"))) === sha(Buffer.concat(written)),
        large.bytesWritten,
        sha(await fsp.readFile(at("w/large.bin"))) === sha(bytes),
        large.path,
      ];
    },
  },
  {
    name: "destroying a write stream before it finishes keeps what was called back, with an error or without",
    run: async ({ fs, fsp }, at) => {
      const plain = fs.createWriteStream(at("w/destroyed.txt"));
      await new Promise((resolve) => plain.write("abc", resolve));
      const plainClosed = once(plain, "close");
      plain.destroy();
      await plainClosed;
      const failing = fs.createWriteStream(at("w/failed.txt"));
      await new Promise((resolve) => failing.write("def", resolve));
      const failed = outcome(async () => {
        throw await once(failing, "error");
      });
      failing.destroy(new Error("stopped"));
      return [
        plain.destroyed,
        await fsp.readFile(at("w/destroyed.txt"), "utf8"),
        await failed,
        await fsp.readFile(at("w/failed.txt"), "utf8"),
      ];
    },
  },
  {
    name: "a second write stream on the same path after the first finished replaces its bytes",
    run: async ({ fs, fsp }, at) => {
      const first = fs.createWriteStream(at("w/twice.txt"));
      first.write("aaaa");
      await ended(first);
      const second = fs.createWriteStream(at("w/twice.txt"));
      second.write("bb");
      await ended(second);
      return fsp.readFile(at("w/twice.txt"), "utf8");
    },
  },
  {
    name: "copyFile: a copy, an exclusive copy onto a file, a missing source, and the synchronous copy",
    run: async ({ fs, fsp }, at) => {
      await fsp.mkdir(at("c"));
      await fsp.writeFile(at("c/a.txt"), "copy me");
      await fsp.copyFile(at("c/a.txt"), at("c/b.txt"));
      fs.copyFileSync(at("c/a.txt"), at("c/s.txt"));
      return [
        await fsp.readFile(at("c/b.txt"), "utf8"),
        await fsp.readFile(at("c/s.txt"), "utf8"),
        await outcome(() => fsp.copyFile(at("c/a.txt"), at("c/b.txt"), nodeFs.constants.COPYFILE_EXCL)),
        await outcome(() => fsp.copyFile(at("c/none.txt"), at("c/x.txt"))),
        await outcome(() => fsp.copyFile(at("c/a.txt"), at("c/none/x.txt"))),
      ];
    },
  },
  {
    name: "copyFile onto a folder",
    posixOnly: "Windows answers EPERM",
    run: async ({ fsp }, at) => {
      await fsp.mkdir(at("c/folder"));
      return outcome(() => fsp.copyFile(at("c/a.txt"), at("c/folder")));
    },
  },
  {
    name: "cp copies a folder file by file, asking its filter for every entry and skipping what it refuses",
    run: async ({ fsp }, at) => {
      for (const folder of ["cp", "cp/src", "cp/src/sub", "cp/src/skip-folder", "cp/src/empty"]) {
        await fsp.mkdir(at(folder));
      }
      await fsp.writeFile(at("cp/src/a.txt"), "a");
      await fsp.writeFile(at("cp/src/skip-file.txt"), "skip");
      await fsp.writeFile(at("cp/src/sub/b.txt"), "b");
      await fsp.writeFile(at("cp/src/skip-folder/c.txt"), "c");
      const asked: string[] = [];
      await fsp.cp(at("cp/src"), at("cp/out/copy"), {
        recursive: true,
        filter: async (source, destination) => {
          asked.push(`${source} -> ${destination}`);
          return !basename(source).startsWith("skip");
        },
      });
      await fsp.cp(at("cp/src/a.txt"), at("cp/one.txt"));
      await fsp.cp(at("cp/src/sub"), at("cp/out/copy"), { recursive: true });
      return [asked.sort(), await treeOf(fsp, at("cp/out")), await fsp.readFile(at("cp/one.txt"), "utf8")];
    },
  },
  {
    name: "cp refuses as Node does: a folder without recursive, itself, into itself, a file onto a folder and back",
    run: async ({ fsp }, at) => {
      await fsp.writeFile(at("cp/file.txt"), "file");
      const tried = (source: string, destination: string, recursive = true) =>
        outcome(() => fsp.cp(at(source), at(destination), { recursive }));
      return [
        await tried("cp/src", "cp/norec", false),
        await tried("cp/src", "cp/src"),
        await tried("cp/src", "cp/src/sub/inner"),
        await tried("cp/file.txt", "cp/src"),
        await tried("cp/src", "cp/file.txt"),
        await tried("cp/none", "cp/x"),
      ];
    },
  },
  {
    name: "cp refuses a folder named by a file URL that ends in '/' into itself",
    posixOnly: "a file URL of a path names a drive on Windows",
    run: async ({ fsp }, at) =>
      outcome(() => fsp.cp(new URL(`file://${at("cp/src")}/`), at("cp/src/inside"), { recursive: true })),
  },
  {
    name: "mkdtemp makes a new folder of six letters or digits after its prefix; a rename moves a file out of it",
    run: async ({ fsp }, at) => {
      const first = await fsp.mkdtemp(at("t-"));
      const second = await fsp.mkdtemp(at("t-"));
      // Joined with "/", which Node takes on Windows too: the phone's paths are POSIX paths on every computer.
      await fsp.writeFile(`${first}/built.txt`, "built");
      await fsp.rename(`${first}/built.txt`, at("from-temp.txt"));
      const missing = await outcome(() => fsp.mkdtemp(at("none/x-")));
      const named = (value: unknown) => String(value).replace(/x-[A-Za-z0-9]{6}/u, "x-XXXXXX");
      return [
        /\/t-[A-Za-z0-9]{6}$/u.test(first.split("\\").join("/")),
        first !== second,
        (await fsp.stat(first)).isDirectory(),
        await fsp.readdir(first),
        await fsp.readFile(at("from-temp.txt"), "utf8"),
        "code" in missing ? [missing.code, missing.syscall, named(missing.message)] : missing,
      ];
    },
  },
];

/** Steps where the phone answers otherwise on purpose: what each side gives. */
const PHONE_DIFFERS: Array<Step & { phone: unknown }> = [
  {
    name: "a handle on a removed file: storage keeps no file without a name, so the phone answers ESTALE",
    posixOnly: "Windows refuses to remove a file that is open",
    run: async ({ fsp }, at) => {
      await fsp.writeFile(at("h/gone.txt"), "gone");
      const handle = await fsp.open(at("h/gone.txt"), "r+");
      await fsp.unlink(at("h/gone.txt"));
      return [
        await outcome(() => handle.write(B("x"), 0, 1, 0).then((done) => done.bytesWritten)),
        await outcome(() => handle.stat().then((stats) => stats.size)),
        await outcome(() => handle.read(Buffer.alloc(4), 0, 4, 0).then((done) => done.bytesRead)),
        await outcome(() => handle.close()),
        await outcome(() => fsp.stat(at("h/gone.txt"))),
      ];
    },
    phone: [
      { code: "ESTALE", syscall: "write", message: "ESTALE: stale file handle, write" },
      { code: "ESTALE", syscall: "fstat", message: "ESTALE: stale file handle, fstat" },
      { code: "ESTALE", syscall: "read", message: "ESTALE: stale file handle, read" },
      { value: "undefined" },
      {
        code: "ENOENT",
        syscall: "stat",
        message: "ENOENT: no such file or directory, stat '<root>/h/gone.txt'",
      },
    ],
  },
  {
    name: "a handle on a file a rename replaced answers ESTALE on the phone",
    posixOnly: "Windows refuses to replace a file that is open",
    run: async ({ fsp }, at) => {
      await fsp.writeFile(at("h/old.txt"), "old");
      await fsp.writeFile(at("h/new.txt"), "new");
      const handle = await fsp.open(at("h/old.txt"), "r");
      await fsp.rename(at("h/new.txt"), at("h/old.txt"));
      const buffer = Buffer.alloc(3);
      const read = await outcome(() => handle.read(buffer, 0, 3, 0).then(() => buffer.toString()));
      await handle.close();
      return [read, await fsp.readFile(at("h/old.txt"), "utf8")];
    },
    phone: [{ code: "ESTALE", syscall: "read", message: "ESTALE: stale file handle, read" }, "new"],
  },
  {
    name: "a second write stream made while the first still gathers its bytes: the first's reach the file at its end",
    run: async ({ fs, fsp }, at) => {
      const first = fs.createWriteStream(at("w/both.txt"));
      await new Promise((resolve) => first.write("aaaa", resolve));
      const second = fs.createWriteStream(at("w/both.txt"));
      await new Promise((resolve) => second.write("bb", resolve));
      await ended(second);
      await ended(first);
      return fsp.readFile(at("w/both.txt"), "utf8");
    },
    phone: "aaaa",
  },
];

async function runSteps(steps: Step[], kit: Kit, under: string) {
  const at = (path: string) => `${under}/${path}`;
  const outcomes: Record<string, unknown> = {};
  for (const step of steps) {
    if (step.posixOnly && process.platform === "win32") continue;
    outcomes[step.name] = clean(await outcome(() => step.run(kit, at)), under);
  }
  return outcomes;
}

// ── Phone-only helpers ──

/** What the phone's layer shows under the data folder, and what storage holds, by path: a size or "folder". */
function layerList(phone: Phone, dir = PHONE_DATA, prefix = ""): Record<string, number | "folder"> {
  const list: Record<string, number | "folder"> = {};
  for (const entry of phone.fs.readdirSync(dir, { withFileTypes: true })) {
    const path = `${prefix}${entry.name}`;
    if (entry.isDirectory()) {
      list[path] = "folder";
      Object.assign(list, layerList(phone, `${dir}/${entry.name}`, `${path}/`));
    } else list[path] = phone.fs.statSync(`${dir}/${entry.name}`).size;
  }
  return list;
}
function storedList(backend: MemoryBackend, temporary: string): Record<string, number | "folder"> {
  const list: Record<string, number | "folder"> = {};
  const shown = (path: string) => path !== temporary && !path.startsWith(`${temporary}/`);
  for (const folder of backend.folders) if (shown(folder)) list[folder] = "folder";
  for (const [path, bytes] of backend.files) if (shown(path)) list[path] = bytes.byteLength;
  return list;
}
async function assertLayerShowsStorage(phone: Phone, backend: MemoryBackend) {
  await phone.deviceFiles.flushDeviceFiles();
  const sorted = (list: Record<string, unknown>) => Object.fromEntries(Object.entries(list).sort());
  assert.deepEqual(sorted(layerList(phone)), sorted(storedList(backend, phone.deviceFiles.TEMPORARY_FOLDER)));
}

/**
 * Watches the synchronous reads of `relative` while a handle or stream changes it in place: before and after each part
 * read or written, size change and sync, a synchronous read must throw FileNotReadyError or give the bytes storage
 * holds then, never others.
 */
function watchSyncReads(phone: Phone, backend: MemoryBackend, relative: string) {
  const seen = { notReady: 0, current: 0, stale: 0 };
  const methods = ["writePart", "setSize", "sync", "readPart"] as const;
  const originals = methods.map((method) => [method, (backend as Any)[method]] as const);
  for (const [method, original] of originals) {
    (backend as Any)[method] = async (...args: Any[]) => {
      if (args[0] === relative) check();
      try {
        return await original.apply(backend, args);
      } finally {
        if (args[0] === relative) check();
      }
    };
  }
  function check() {
    try {
      const bytes = phone.fs.readFileSync(`${PHONE_DATA}/${relative}`);
      const stored = backend.files.get(relative);
      if (stored && Buffer.compare(bytes, Buffer.from(stored)) === 0) seen.current += 1;
      else seen.stale += 1;
    } catch (error) {
      if ((error as Error).name === "FileNotReadyError") seen.notReady += 1;
      else seen.stale += 1;
    }
  }
  return {
    seen,
    stop() {
      for (const [method, original] of originals) (backend as Any)[method] = original;
    },
  };
}

/** Counts the bytes that pass between storage and the page, by call. */
function countBytes(backend: MemoryBackend) {
  const count = { out: 0, in: 0, calls: [] as string[] };
  const readPart = backend.readPart.bind(backend);
  const writePart = backend.writePart.bind(backend);
  const read = backend.read.bind(backend);
  const write = backend.write.bind(backend);
  backend.readPart = async (path, position, length) => {
    const bytes = await readPart(path, position, length);
    count.out += bytes.byteLength;
    return bytes;
  };
  backend.read = async (path) => {
    const bytes = await read(path);
    count.out += bytes.byteLength;
    return bytes;
  };
  // A part leaves the page once storage took it: both sides hold it while it is in flight.
  backend.writePart = async (path, position, bytes) => {
    await writePart(path, position, bytes);
    count.in += bytes.byteLength;
  };
  backend.write = async (path, bytes) => {
    await write(path, bytes);
    count.in += bytes.byteLength;
  };
  return count;
}

await runNamedCases([
  {
    name: "handles, read and write streams, copies and mkdtemp answer on the phone as on Node",
    run: async () => {
      const nodeRoot = join(scratch, "steps");
      nodeFs.mkdirSync(nodeRoot);
      const onNode = await runSteps(STEPS, { fs: nodeFs, fsp: nodeFsPromises, pipeline: nodePipeline }, nodeRoot);
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      assert.equal(phone.deviceFiles.PART_BYTES, PART_BYTES);
      const onPhone = await runSteps(STEPS, phone, PHONE_DATA);
      const differing = Object.keys(onNode)
        .filter((name) => !isDeepStrictEqual(onPhone[name], onNode[name]))
        .map((name) => ({ step: name, node: onNode[name], phone: onPhone[name] }));
      assert.deepEqual(differing, []);
      // Where the phone answers otherwise on purpose, Node's answer is pinned too.
      const nodeDiffers = await runSteps(
        PHONE_DIFFERS,
        { fs: nodeFs, fsp: nodeFsPromises, pipeline: nodePipeline },
        nodeRoot,
      );
      const phoneDiffers = await runSteps(PHONE_DIFFERS, phone, PHONE_DATA);
      const nodeExpected: Record<string, unknown> = {
        [PHONE_DIFFERS[0]!.name]: {
          value: [
            { value: 1 },
            { value: 4 },
            { value: 4 },
            { value: "undefined" },
            (PHONE_DIFFERS[0]!.phone as Any[])[4],
          ],
        },
        [PHONE_DIFFERS[1]!.name]: { value: [{ value: "old" }, "new"] },
        [PHONE_DIFFERS[2]!.name]: { value: "bb" },
      };
      for (const step of PHONE_DIFFERS) {
        if (!(step.name in phoneDiffers)) continue;
        const phoneOutcome = phoneDiffers[step.name] as Any;
        assert.deepEqual("value" in phoneOutcome ? phoneOutcome.value : phoneOutcome, step.phone, step.name);
        assert.deepEqual(nodeDiffers[step.name], nodeExpected[step.name], `${step.name} on Node`);
      }
      // Nothing waits, and the layer shows what storage holds.
      await assertLayerShowsStorage(phone, backend);
      assert.equal(phone.deviceFiles.deviceFileStats().readableBytes, 0);
    },
  },
  {
    name: "a handle refuses the flags and options the server's code never uses, by name",
    run: async () => {
      const phone = await openPhone(new MemoryBackend());
      await phone.fsp.writeFile(`${PHONE_DATA}/f.txt`, "f");
      const refused = async (run: () => unknown) => ((await outcome(run)) as { message: string }).message;
      assert.equal(
        await refused(() => phone.fsp.open(`${PHONE_DATA}/f.txt`, "a")),
        'open with the "a" flag is not in the phone build yet',
      );
      assert.equal(
        await refused(() => phone.fsp.open(`${PHONE_DATA}/f.txt`, "w+")),
        'open with the "w+" flag is not in the phone build yet',
      );
      const handle = await phone.fsp.open(`${PHONE_DATA}/f.txt`, "r+");
      assert.equal(
        await refused(() => (handle as Any).readLines()),
        "FileHandle.readLines is not in the phone build yet",
      );
      assert.equal(
        await refused(() => handle.write("text" as Any)),
        "FileHandle.write of a string is not in the phone build yet",
      );
      assert.equal(
        await refused(() => handle.readFile("utf8")),
        "FileHandle.readFile with options is not in the phone build yet",
      );
      await handle.close();
      assert.equal(
        await refused(() => phone.fs.createWriteStream(`${PHONE_DATA}/f.txt`, { flags: "a" })),
        'createWriteStream with the "a" flag is not in the phone build yet',
      );
      assert.equal(
        await refused(() => phone.fs.createReadStream(`${PHONE_DATA}/f.txt`, { highWaterMark: 4 })),
        "createReadStream with the highWaterMark option is not in the phone build yet",
      );
      assert.equal(
        await refused(() => phone.fsp.cp(`${PHONE_DATA}/f.txt`, `${PHONE_DATA}/g.txt`, { force: false })),
        "cp with the force option is not in the phone build yet",
      );
    },
  },
  {
    name: "tmpdir() is the layer's own folder: no list of the data folder shows it, and it is emptied when the layer opens",
    run: async () => {
      const backend = new MemoryBackend();
      let phone = await openPhone(backend);
      const temporary = phone.deviceFiles.TEMPORARY_FOLDER;
      assert.equal(phone.os.tmpdir(), `${PHONE_DATA}/${temporary}`);
      assert.ok(backend.folders.has(temporary), "the folder is made in storage when the layer opens");
      assert.ok(!backend.calls.includes(`remove ${temporary}`), "an empty folder is not removed");
      const building = await phone.fsp.mkdtemp(`${phone.os.tmpdir()}/marinara-backup-`);
      await phone.fsp.writeFile(`${building}/half.zip`, "half an archive");
      assert.ok(phone.fs.statSync(phone.os.tmpdir()).isDirectory());
      assert.deepEqual(phone.fs.readdirSync(phone.os.tmpdir()), [basename(building)]);
      assert.deepEqual(phone.fs.readdirSync(PHONE_DATA), []);
      assert.deepEqual(await phone.fsp.readdir(PHONE_DATA, { withFileTypes: true }), []);
      await phone.deviceFiles.flushDeviceFiles();
      assert.ok(backend.files.has(`${temporary}/${basename(building)}/half.zip`));
      // The app stops while an archive is half built: the next start empties the folder.
      phone = await openPhone(backend);
      assert.deepEqual(phone.fs.readdirSync(phone.os.tmpdir()), []);
      assert.deepEqual(
        [...backend.files.keys(), ...backend.folders].filter((path) => path.startsWith(temporary)),
        [temporary],
      );
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "a temporary folder the storage will not empty or make does not stop the start: the log says what is left, and tmpdir() asks for the folder again",
    run: async () => {
      const backend = new MemoryBackend();
      const temporary = (await openPhone(backend)).deviceFiles.TEMPORARY_FOLDER;
      const warnings: string[] = [];
      /** The next warning, which is logged once the logger is loaded. */
      const warning = async () => {
        for (let tries = 0; warnings.length === 0 && tries < 500; tries += 1) await sleep(10);
        return warnings.splice(0).join("\n");
      };
      backend.files.set("chat.json", B("a person's chat"));
      backend.folders.add(`${temporary}/marinara-backup-1`);
      backend.files.set(`${temporary}/marinara-backup-1/half.zip`, B("half an archive"));
      // What an earlier run left cannot be removed.
      backend.refuse = (call) => call.startsWith(`remove ${temporary}`);
      let phone = await openPhone(backend, warnings);
      assert.match(await warning(), /refused to empty the temporary folder \/.*phone-temporary: 1 files \(15 bytes\)/u);
      assert.equal(await phone.fsp.readFile(`${PHONE_DATA}/chat.json`, "utf8"), "a person's chat");
      assert.deepEqual(phone.fs.readdirSync(PHONE_DATA), ["chat.json"], "nothing walks into what is left");
      const building = await phone.fsp.mkdtemp(`${phone.os.tmpdir()}/marinara-backup-`);
      await phone.fsp.writeFile(`${building}/whole.zip`, "an archive", { flag: "wx" });
      await phone.deviceFiles.flushDeviceFiles();
      // The next start removes it all, and then the storage has no room for the folder itself.
      backend.refuse = (call) => call === `makeFolder ${temporary}`;
      phone = await openPhone(backend, warnings);
      assert.match(await warning(), /refused to make the temporary folder/u);
      assert.deepEqual([...backend.files.keys()], ["chat.json"]);
      assert.ok(!backend.folders.has(temporary));
      assert.equal(await phone.fsp.readFile(`${PHONE_DATA}/chat.json`, "utf8"), "a person's chat");
      // While the storage refuses it, what is built there fails, and nothing else.
      await assert.rejects(phone.fsp.mkdtemp(`${phone.os.tmpdir()}/marinara-backup-`), { code: "ENOENT" });
      assert.match(await warning(), /refused to make the temporary folder/u);
      await phone.deviceFiles.flushDeviceFiles();
      // Once there is room, the next backup makes it, without a restart.
      backend.refuse = null;
      const again = await phone.fsp.mkdtemp(`${phone.os.tmpdir()}/marinara-backup-`);
      await phone.fsp.writeFile(`${again}/whole.zip`, "an archive");
      assert.ok(backend.files.has(`${temporary}/${basename(again)}/whole.zip`));
      assert.deepEqual(warnings, []);
      await assertLayerShowsStorage(phone, backend);
      // Removed by the storage, which only then refused: nothing is left to say.
      backend.refuseAfter = (call) => call === `remove ${temporary}`;
      phone = await openPhone(backend, warnings);
      backend.refuseAfter = null;
      assert.deepEqual(phone.fs.readdirSync(phone.os.tmpdir()), []);
      await sleep(20);
      assert.deepEqual(warnings, []);
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "a write stream holds its writer back while storage is slow, and lets it go on once storage took the part",
    run: async () => {
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      const writePart = backend.writePart.bind(backend);
      let release!: () => void;
      const held = new Promise<void>((resolve) => (release = resolve));
      let parts = 0;
      backend.writePart = async (path, position, bytes) => {
        parts += 1;
        await held;
        return writePart(path, position, bytes);
      };
      const stream = phone.fs.createWriteStream(`${PHONE_DATA}/slow.bin`);
      const chunk = new Uint8Array(64 * 1024);
      let accepted = 0;
      // At most 64 writes (4 MiB), so a stream that never holds its writer back fails here rather than hanging.
      for (let writes = 0; writes < 64; writes += 1) {
        accepted += chunk.byteLength;
        if (!stream.write(chunk)) break;
      }
      // The writer waits for 'drain', which does not come while storage holds the part.
      let drained = false;
      stream.once("drain", () => (drained = true));
      await new Promise((resolve) => setTimeout(resolve, 50));
      assert.equal(drained, false, "no drain while storage is slow");
      assert.equal(parts, 1, "one part is with storage");
      assert.ok(
        accepted <= PART_BYTES + 2 * chunk.byteLength,
        `the writer gave ${accepted} bytes before it was held back`,
      );
      release();
      await once(stream, "drain");
      await ended(stream);
      assert.equal(stream.bytesWritten, accepted);
      assert.equal(backend.files.get("slow.bin")!.byteLength, accepted);
      assert.ok(backend.calls.includes("sync slow.bin"), "the stream synced its file before 'finish'");
    },
  },
  {
    name: "a part storage refuses in the middle of a write stream: the stream errors, the layer shows what storage kept, no stale read",
    run: async () => {
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      await phone.fsp.writeFile(`${PHONE_DATA}/stream.bin`, "old bytes");
      const lease = await phone.deviceFiles.makeReadable([`${PHONE_DATA}/stream.bin`]);
      assert.equal(phone.fs.readFileSync(`${PHONE_DATA}/stream.bin`, "utf8"), "old bytes");
      const watch = watchSyncReads(phone, backend, "stream.bin");
      let partWrites = 0;
      backend.refuse = (call) => call === "writePart stream.bin" && ++partWrites === 3;
      const stream = phone.fs.createWriteStream(`${PHONE_DATA}/stream.bin`);
      let finished = false;
      stream.on("finish", () => (finished = true));
      const errored = failureOf(stream);
      const closed = closeOf(stream);
      for (let index = 0; index < 5; index += 1) stream.write(pattern(PART_BYTES, index));
      stream.end();
      const error = (await errored) as Any;
      await closed;
      backend.refuse = null;
      watch.stop();
      assert.deepEqual([error.code, error.syscall, error.errno, error.path], ["EIO", "write", -5, undefined]);
      assert.equal(finished, false, "no 'finish' for a stream storage refused");
      assert.equal(backend.files.get("stream.bin")!.byteLength, 2 * PART_BYTES);
      assert.equal(phone.fs.statSync(`${PHONE_DATA}/stream.bin`).size, 2 * PART_BYTES);
      assert.ok(watch.seen.notReady > 0, "synchronous reads were refused while the stream wrote");
      assert.equal(watch.seen.stale, 0, "no synchronous read gave other bytes than storage held");
      assert.ok(!backend.calls.includes("sync stream.bin"), "a failed stream does not sync");
      // The lease still holds the file: once the stream closed, it reads what storage holds.
      await phone.deviceFiles.flushDeviceFiles();
      assert.equal(hex(phone.fs.readFileSync(`${PHONE_DATA}/stream.bin`)), hex(backend.files.get("stream.bin")!));
      lease.release();
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "storage filling up in the middle of a write stream: ENOSPC, and the layer shows the half part storage kept",
    run: async () => {
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      // The stream's open writes the file empty, then it writes parts: storage fills up in the second.
      let writes = 0;
      backend.refuseWrite = (path) => path === "full.bin" && ++writes === 3;
      const stream = phone.fs.createWriteStream(`${PHONE_DATA}/full.bin`);
      const errored = failureOf(stream);
      stream.write(pattern(3 * PART_BYTES));
      stream.end();
      const error = (await errored) as Any;
      backend.refuseWrite = null;
      assert.deepEqual(
        [error.code, error.syscall, error.message],
        ["ENOSPC", "write", "ENOSPC: no space left on device, write"],
      );
      // The first part, then half of the second.
      assert.equal(backend.files.get("full.bin")!.byteLength, PART_BYTES + PART_BYTES / 2);
      await assertLayerShowsStorage(phone, backend);
      // A handle's write that fills storage rejects its caller the same way.
      const handle = await phone.fsp.open(`${PHONE_DATA}/full.bin`, "r+");
      backend.refuseWrite = () => true;
      const refused = await outcome(() => handle.write(pattern(64), 0, 64, 10 * PART_BYTES));
      backend.refuseWrite = null;
      assert.deepEqual(refused, {
        code: "ENOSPC",
        syscall: "write",
        message: "ENOSPC: no space left on device, write",
      });
      assert.equal(phone.fs.statSync(`${PHONE_DATA}/full.bin`).size, backend.files.get("full.bin")!.byteLength);
      await handle.close();
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "after an append storage half refused, the next one goes to the end storage has, or nowhere",
    run: async () => {
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      const path = `${PHONE_DATA}/log.jsonl`;
      const { O_WRONLY, O_CREAT, O_APPEND } = phone.fs.constants;
      const stored = () => Buffer.from(backend.files.get("log.jsonl")!).toString();
      await phone.fsp.writeFile(path, "old;");
      const handle = await phone.fsp.open(path, O_WRONLY | O_CREAT | O_APPEND);
      // Storage takes half of it, fails, and does not say what it left.
      backend.refuse = (call) => call === "list";
      backend.refuseWrite = () => true;
      await assert.rejects(handle.write(B("first;")), { code: "ENOSPC", syscall: "write" });
      backend.refuseWrite = null;
      await assert.rejects(handle.write(B("2;")), { code: "EIO", syscall: "write" });
      assert.equal(stored(), "old;fir");
      // A write elsewhere in the file does not tell where it ends.
      const other = await phone.fsp.open(path, "r+");
      await other.write(B("O"), 0, 1, 0);
      await assert.rejects(handle.write(B("2;")), { code: "EIO", syscall: "write" });
      assert.equal(stored(), "Old;fir");
      backend.refuse = null;
      await handle.write(B("3;"));
      await other.close();
      await handle.close();
      assert.equal(stored(), "Old;fir3;");
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "a size change storage refuses, or fails after making: the caller gets the error, the size is storage's",
    run: async () => {
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      await phone.fsp.writeFile(`${PHONE_DATA}/sized.txt`, "0123456789");
      const handle = await phone.fsp.open(`${PHONE_DATA}/sized.txt`, "r+");
      backend.refuse = (call) => call === "setSize sized.txt";
      assert.deepEqual(await outcome(() => handle.truncate(3)), {
        code: "EIO",
        syscall: "ftruncate",
        message: "EIO: i/o error, ftruncate",
      });
      backend.refuse = null;
      assert.equal((await handle.stat()).size, 10);
      // Storage changed the size, then failed: the layer lists storage again.
      const setSize = backend.setSize.bind(backend);
      backend.setSize = async (path, size) => {
        await setSize(path, size);
        throw Object.assign(new Error("EIO: the disk failed after"), { code: "EIO" });
      };
      assert.equal(((await outcome(() => handle.truncate(4))) as { code: string }).code, "EIO");
      backend.setSize = setSize;
      assert.equal((await handle.stat()).size, 4);
      assert.equal(phone.fs.statSync(`${PHONE_DATA}/sized.txt`).size, 4);
      await handle.close();
      assert.equal(await phone.fsp.readFile(`${PHONE_DATA}/sized.txt`, "utf8"), "0123");
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "a sync storage refuses rejects sync(), close() or the stream's 'finish', and a later sync tries again",
    run: async () => {
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      const handle = await phone.fsp.open(`${PHONE_DATA}/synced.txt`, "w");
      await handle.write(B("abc"), 0, 3, 0);
      backend.refuse = (call) => call === "sync synced.txt";
      assert.deepEqual(await outcome(() => handle.sync()), {
        code: "EIO",
        syscall: "fsync",
        message: "EIO: i/o error, fsync",
      });
      assert.equal((await handle.stat()).size, 3, "a refused sync changes nothing the core sees");
      assert.deepEqual(await outcome(() => handle.close()), {
        code: "EIO",
        syscall: "close",
        message: "EIO: i/o error, close",
      });
      backend.refuse = null;
      // The parts are still not durable: the next fsync of the file syncs it.
      const again = await phone.fsp.open(`${PHONE_DATA}/synced.txt`, "r");
      backend.calls.length = 0;
      await again.sync();
      assert.deepEqual(backend.calls, ["sync synced.txt"]);
      await again.sync();
      assert.deepEqual(backend.calls, ["sync synced.txt"], "nothing left to sync");
      await again.close();
      // A write stream whose last sync is refused emits 'error', not 'finish'.
      const stream = phone.fs.createWriteStream(`${PHONE_DATA}/stream-synced.txt`);
      let finished = false;
      stream.on("finish", () => (finished = true));
      backend.refuse = (call) => call === "sync stream-synced.txt";
      const errored = failureOf(stream);
      stream.end("bytes");
      const error = (await errored) as Any;
      backend.refuse = null;
      assert.deepEqual([error.code, error.syscall, finished], ["EIO", "fsync", false]);
      assert.equal(phone.fs.statSync(`${PHONE_DATA}/stream-synced.txt`).size, 5);
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "reads come after a handle's writes made before; a refused write or sync leaves the cursor and the sync to redo",
    run: async () => {
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      const at = (path: string) => `${PHONE_DATA}/${path}`;
      // An asynchronous read of a file kept readable, or empty, and a second handle's readFile, wait for the writes.
      await phone.fsp.writeFile(at("queued.txt"), "old");
      const lease = await phone.deviceFiles.makeReadable([at("queued.txt")]);
      const handle = await phone.fsp.open(at("queued.txt"), "r+");
      const writing = handle.write(B("new"), 0, 3, 0);
      assert.equal(await phone.fsp.readFile(at("queued.txt"), "utf8"), "new");
      await writing;
      await handle.close();
      lease.release();
      await phone.fsp.writeFile(at("empty.txt"), "");
      const filler = await phone.fsp.open(at("empty.txt"), "r+");
      const filling = filler.write(B("abc"), 0, 3, 0);
      assert.equal(await phone.fsp.readFile(at("empty.txt"), "utf8"), "abc");
      await filling;
      const reader = await phone.fsp.open(at("empty.txt"), "r");
      const more = filler.write(B("def"), 0, 3, 3);
      assert.equal((await reader.readFile()).toString(), "abcdef");
      await more;
      await reader.close();
      await filler.close();
      // A readFile() whose second part storage refused leaves the cursor past the first, as Node's reads do.
      await phone.fsp.writeFile(at("parts.bin"), new Uint8Array(PART_BYTES + 3).fill(7));
      const parted = await phone.fsp.open(at("parts.bin"), "r");
      let partReads = 0;
      backend.refuse = (call) => call === "readPart parts.bin" && (partReads += 1) === 2;
      await assert.rejects(parted.readFile(), { code: "EIO", syscall: "read" });
      backend.refuse = null;
      assert.equal((await parted.read(Buffer.alloc(8), 0, 8, null)).bytesRead, 3);
      await parted.close();
      // A write storage refused leaves the cursor where it was.
      const writer = await phone.fsp.open(at("cursor.bin"), "w");
      backend.refuse = (call) => call === "writePart cursor.bin";
      await assert.rejects(writer.write(B("abc")), { code: "EIO", syscall: "write" });
      backend.refuse = null;
      await writer.write(B("Z"));
      // Both close() calls answer once the sync is done, with its error.
      backend.refuse = (call) => call === "sync cursor.bin";
      const closings = [writer.close(), writer.close()];
      for (const closing of closings) await assert.rejects(closing, { code: "EIO", syscall: "close" });
      backend.refuse = null;
      assert.equal(await phone.fsp.readFile(at("cursor.bin"), "utf8"), "Z");
      // An append whose sync storage refused is synced by a later sync of the file.
      await phone.fsp.writeFile(at("log.txt"), "a");
      backend.refuse = (call) => call === "sync log.txt";
      await assert.rejects(phone.fsp.appendFile(at("log.txt"), "b"), { code: "EIO" });
      backend.refuse = null;
      backend.calls.length = 0;
      const syncing = await phone.fsp.open(at("log.txt"), "r");
      await syncing.sync();
      await syncing.close();
      assert.deepEqual(
        backend.calls.filter((call) => call.startsWith("sync")),
        ["sync log.txt"],
      );
      // An append that made its file and was refused after: a handle opened on the file meanwhile still finds it.
      backend.refuse = (call) => call === "sync made.txt";
      const appending = phone.fsp.appendFile(at("made.txt"), "made");
      // appendFile makes its change a few turns later; storage answers in a later task.
      for (let turn = 0; turn < 5; turn += 1) await null;
      const opened = await phone.fsp.open(at("made.txt"), "r");
      await assert.rejects(appending, { code: "EIO" });
      backend.refuse = null;
      assert.equal((await opened.stat()).size, 4);
      await opened.close();
      // A write stream destroyed while a write's full part is with storage keeps the rest of that write.
      const writePart = backend.writePart.bind(backend);
      let release!: () => void;
      const held = new Promise<void>((resolve) => (release = resolve));
      backend.writePart = async (path, position, bytes) => {
        if (path === "race.bin") await held;
        return writePart(path, position, bytes);
      };
      const stream = phone.fs.createWriteStream(at("race.bin"));
      await new Promise((resolve) => stream.write(new Uint8Array(PART_BYTES - 1), resolve));
      stream.write(new Uint8Array([1, 2]));
      const closed = closeOf(stream);
      await new Promise((resolve) => setTimeout(resolve, 20));
      stream.destroy();
      release();
      await closed;
      backend.writePart = writePart;
      await phone.deviceFiles.flushDeviceFiles();
      assert.equal(backend.files.get("race.bin")!.byteLength, PART_BYTES + 1);
      // cp of "/" into the data folder is a copy into itself.
      await assert.rejects(phone.fsp.cp("/", at("root-copy"), { recursive: true }), { code: "ERR_FS_CP_EINVAL" });
      assert.equal(phone.fs.existsSync(at("root-copy")), false);
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "a truncate, a close() and a read stream made after a handle's reads and writes at its cursor come after them",
    run: async () => {
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      const at = (path: string) => `${PHONE_DATA}/${path}`;
      const ofFile = (name: string) =>
        backend.calls.filter((call) => /^(writePart|setSize|sync) /u.test(call) && call.endsWith(` ${name}`));
      // A truncate made after two writes at the cursor empties what they wrote.
      const cut = await phone.fsp.open(at("cut.txt"), "w");
      await Promise.all([cut.write(B("A")), cut.write(B("B")), cut.truncate(0)]);
      assert.equal((await cut.stat()).size, 0);
      await cut.close();
      assert.equal(await phone.fsp.readFile(at("cut.txt"), "utf8"), "");
      // A close() made after two writes at the cursor syncs once storage took both.
      const closer = await phone.fsp.open(at("closed.txt"), "w");
      await Promise.all([closer.write(B("A")), closer.write(B("B")), closer.close()]);
      assert.deepEqual(ofFile("closed.txt"), ["writePart closed.txt", "writePart closed.txt", "sync closed.txt"]);
      assert.equal(await phone.fsp.readFile(at("closed.txt"), "utf8"), "AB");
      // A read stream made while a read at the cursor waits starts where that read leaves the cursor.
      await phone.fsp.writeFile(at("stream.txt"), "abcdef");
      const reader = await phone.fsp.open(at("stream.txt"), "r");
      const first = reader.read(Buffer.alloc(2), 0, 2, null);
      const rest = await collect(reader.createReadStream({ autoClose: false }));
      assert.equal((await first).buffer.toString(), "ab");
      assert.equal(rest.toString(), "cdef");
      // Where a stream with an end but no start would end depends on the cursor, which nothing in the server's code asks.
      assert.throws(() => reader.createReadStream({ end: 3 }), /with an end but no start is not in the phone build/u);
      await reader.close();
      // An end of Infinity is no end, so such a stream reads from the cursor to the end of the file.
      const unbounded = await phone.fsp.open(at("stream.txt"), "r");
      await unbounded.read(Buffer.alloc(2), 0, 2, null);
      assert.equal((await collect(unbounded.createReadStream({ end: Infinity, autoClose: false }))).toString(), "cdef");
      await unbounded.close();
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "an exclusive create after a refused removal, a copy refused after it placed its file, a rename while open runs",
    run: async () => {
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      const at = (path: string) => `${PHONE_DATA}/${path}`;
      // A removal storage refuses keeps the file, which an exclusive create queued after it must not replace.
      await phone.fsp.writeFile(at("kept.txt"), "kept");
      backend.refuse = (call) => call === "remove kept.txt";
      const removing = phone.fsp.unlink(at("kept.txt"));
      const creating = phone.fsp.open(at("kept.txt"), "wx");
      await assert.rejects(removing, { code: "EIO" });
      await assert.rejects(creating, { code: "EEXIST" });
      // So must an exclusive copy queued after it.
      await phone.fsp.writeFile(at("other.txt"), "other");
      const removingAgain = phone.fsp.unlink(at("kept.txt"));
      const copyingOnto = phone.fsp.copyFile(at("other.txt"), at("kept.txt"), nodeFs.constants.COPYFILE_EXCL);
      await assert.rejects(removingAgain, { code: "EIO" });
      await assert.rejects(copyingOnto, { code: "EEXIST", syscall: "copyfile" });
      backend.refuse = null;
      assert.equal(await phone.fsp.readFile(at("kept.txt"), "utf8"), "kept");
      // A copy whose file is in place when only the sync of its folder failed: the layer shows what storage holds.
      const copy = backend.copy.bind(backend);
      backend.copy = async (from, to) => {
        await copy(from, to);
        throw Object.assign(new Error("EIO: the folder could not be synced"), { code: "EIO" });
      };
      const copying = phone.fsp.copyFile(at("kept.txt"), at("copied.txt"));
      // A handle opened on the new file while the copy waits still finds it.
      const onCopy = await phone.fsp.open(at("copied.txt"), "r");
      await assert.rejects(copying, { code: "EIO" });
      backend.copy = copy;
      assert.equal(await phone.fsp.readFile(at("copied.txt"), "utf8"), "kept");
      assert.equal((await onCopy.stat()).size, 4);
      await onCopy.close();
      // A copy to a name kept readable of a file a handle writes meanwhile: the copy shows the source's bytes while the
      // core knows them, and once the handle's write makes them unknown, the name gets the bytes storage copied.
      const keptTarget = await phone.deviceFiles.makeReadable([at("target.txt")]);
      const sourceMade = phone.fsp.writeFile(at("source.txt"), "old!");
      const sourceWriter = await phone.fsp.open(at("source.txt"), "r+");
      const sourceWritten = sourceWriter.write(B("new!"), 0, 4, 0);
      const targetCopied = phone.fsp.copyFile(at("source.txt"), at("target.txt"));
      assert.equal(phone.fs.readFileSync(at("target.txt"), "utf8"), "old!");
      await sourceMade;
      await sourceWritten;
      await targetCopied;
      await sourceWriter.close();
      await phone.deviceFiles.flushDeviceFiles();
      assert.equal(phone.fs.readFileSync(at("target.txt"), "utf8"), "new!");
      keptTarget.release();
      // So with a synchronous copy made while the core still knows the source's bytes, kept readable too: the flush
      // after it waits for the turn that fetches the copy's.
      const keptSyncTarget = await phone.deviceFiles.makeReadable([at("sync-target.txt"), at("sync-source.txt")]);
      await phone.fsp.writeFile(at("sync-source.txt"), "old!");
      const syncWriter = await phone.fsp.open(at("sync-source.txt"), "r+");
      const syncWritten = syncWriter.write(B("new!"), 0, 4, 0);
      phone.fs.copyFileSync(at("sync-source.txt"), at("sync-target.txt"));
      await phone.deviceFiles.flushDeviceFiles();
      assert.equal(phone.fs.readFileSync(at("sync-target.txt"), "utf8"), "new!");
      await syncWritten;
      await syncWriter.close();
      keptSyncTarget.release();
      // An append to, or a rename of, a file kept readable that a handle writes is not read synchronously until the
      // handle closes, and its close fetches the bytes the append or rename left, at the file's name then.
      const keptWritten = await phone.deviceFiles.makeReadable([at("written.txt"), at("renamed.txt")]);
      await phone.fsp.writeFile(at("written.txt"), "old!");
      const inPlace = await phone.fsp.open(at("written.txt"), "r+");
      const placed = inPlace.write(B("new!"), 0, 4, 0);
      const appended = phone.fsp.appendFile(at("written.txt"), "+more");
      assert.throws(() => phone.fs.readFileSync(at("written.txt")), { name: "FileNotReadyError" });
      await Promise.all([placed, appended, inPlace.close()]);
      await phone.deviceFiles.flushDeviceFiles();
      assert.equal(phone.fs.readFileSync(at("written.txt"), "utf8"), "new!+more");
      const renamedWriter = await phone.fsp.open(at("written.txt"), "r+");
      const movedWrite = renamedWriter.write(B("NEW!"), 0, 4, 0);
      phone.fs.renameSync(at("written.txt"), at("renamed.txt"));
      assert.throws(() => phone.fs.readFileSync(at("renamed.txt")), { name: "FileNotReadyError" });
      await Promise.all([movedWrite, renamedWriter.close()]);
      await phone.deviceFiles.flushDeviceFiles();
      assert.equal(phone.fs.readFileSync(at("renamed.txt"), "utf8"), "NEW!+more");
      keptWritten.release();
      // The handle open() gives is on the file it made, even when a rename moves that file before open() resolves.
      const opening = phone.fsp.open(at("bound.txt"), "w");
      const moving = phone.fsp.rename(at("bound.txt"), at("moved.txt"));
      const bound = await opening;
      await moving;
      await bound.write(B("bound"), 0, 5, 0);
      await bound.close();
      assert.equal(await phone.fsp.readFile(at("moved.txt"), "utf8"), "bound");
      // So is a write stream's: its opening write is made a turn after the stream.
      const streamed = phone.fs.createWriteStream(at("streamed.txt"));
      await null;
      const streamMoved = phone.fsp.rename(at("streamed.txt"), at("streamed-moved.txt"));
      streamed.write("streamed");
      await ended(streamed);
      await streamMoved;
      assert.equal(await phone.fsp.readFile(at("streamed-moved.txt"), "utf8"), "streamed");
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "a handle's writes keep synchronous readers from old or half-written bytes until it closes",
    run: async () => {
      const backend = new MemoryBackend();
      const phone = await openPhone(backend);
      const path = `${PHONE_DATA}/held.bin`;
      await phone.fsp.writeFile(path, "before");
      const lease = await phone.deviceFiles.makeReadable([path]);
      const watch = watchSyncReads(phone, backend, "held.bin");
      const writer = await phone.fsp.open(path, "r+");
      const second = await phone.fsp.open(path, "r+");
      await writer.write(pattern(3 * PART_BYTES), 0, 3 * PART_BYTES, 0);
      assert.throws(() => phone.fs.readFileSync(path), { name: "FileNotReadyError" });
      await second.write(B("second"), 0, 6, 0);
      await writer.close();
      assert.throws(() => phone.fs.readFileSync(path), { name: "FileNotReadyError" }, "a second handle still writes");
      const reader = await phone.fsp.open(path, "r");
      const buffer = Buffer.alloc(6);
      await reader.read(buffer, 0, 6, 0);
      assert.equal(buffer.toString(), "second", "an asynchronous read sees what storage holds");
      await reader.close();
      await second.close();
      watch.stop();
      await phone.deviceFiles.flushDeviceFiles();
      assert.equal(hex(phone.fs.readFileSync(path)), hex(backend.files.get("held.bin")!));
      assert.ok(watch.seen.notReady > 0);
      assert.equal(watch.seen.stale, 0);
      lease.release();
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "200 MiB through a read stream, a write stream and a copy: the page holds a few parts at most",
    run: async () => {
      const SIZE = 200 * MiB;
      const backend = new MemoryBackend();
      const block = pattern(MiB, 3);
      const source = new Uint8Array(SIZE);
      for (let at = 0; at < SIZE; at += MiB) source.set(block, at);
      backend.files.set("big.bin", source);
      const phone = await openPhone(backend);
      const count = countBytes(backend);
      const report: string[] = [];
      // The counts below are the bytes in flight. What a stream keeps once its bytes went on is measured too: the bytes
      // in ArrayBuffers after a collection, less the buffers storage holds, from before the first stream.
      setFlagsFromString("--expose_gc");
      const gc = runInNewContext("gc") as () => void;
      const pageBytes = () => {
        gc();
        gc();
        const stored = new Set([...backend.files.values()].map((bytes) => bytes.buffer));
        return process.memoryUsage().arrayBuffers - [...stored].reduce((sum, buffer) => sum + buffer.byteLength, 0);
      };
      const pageBefore = pageBytes();
      const KEPT_BOUND = 8 * MiB;

      // A read stream: storage hands out one part at a time, when the reader wants more.
      let started = performance.now();
      let consumed = 0;
      let mostHeld = 0;
      const hash = createHash("sha256");
      const reading = phone.fs.createReadStream(`${PHONE_DATA}/big.bin`);
      for await (const chunk of reading) {
        mostHeld = Math.max(mostHeld, count.out - consumed);
        hash.update(chunk as Uint8Array);
        consumed += (chunk as Uint8Array).byteLength;
      }
      assert.equal(consumed, SIZE);
      assert.equal(hash.digest("hex"), sha(source));
      report.push(`read stream ${Math.round(performance.now() - started)} ms, most held ${mostHeld} bytes`);
      assert.ok(mostHeld <= 2 * PART_BYTES, `the read stream held ${mostHeld} bytes`);
      // Measured while the stream is still referenced, so what it kept is counted.
      const keptByReading = pageBytes() - pageBefore;
      assert.ok(reading.destroyed);
      report.push(`kept after it ${keptByReading} bytes`);
      assert.ok(keptByReading <= KEPT_BOUND, `the read stream kept ${keptByReading} bytes`);

      // A write stream fed 64 KiB at a time, as an upload is, waiting for 'drain'.
      started = performance.now();
      const stream = phone.fs.createWriteStream(`${PHONE_DATA}/written.bin`);
      let given = 0;
      mostHeld = 0;
      for (let at = 0; at < SIZE; at += 64 * 1024) {
        const chunk = source.subarray(at, at + 64 * 1024);
        given += chunk.byteLength;
        const goOn = stream.write(chunk);
        mostHeld = Math.max(mostHeld, given - count.in);
        if (!goOn) await once(stream, "drain");
      }
      await ended(stream);
      assert.equal(sha(backend.files.get("written.bin")!), sha(source));
      report.push(`write stream ${Math.round(performance.now() - started)} ms, most held ${mostHeld} bytes`);
      assert.ok(mostHeld <= PART_BYTES + 4 * 64 * 1024, `the write stream held ${mostHeld} bytes`);
      const keptByWriting = pageBytes() - pageBefore;
      assert.equal(stream.bytesWritten, SIZE);
      report.push(`kept after it ${keptByWriting} bytes`);
      assert.ok(keptByWriting <= KEPT_BOUND, `the write stream kept ${keptByWriting} bytes`);

      // A copy and a folder copy: storage copies, no byte passes through the page.
      started = performance.now();
      const before = { ...count };
      await phone.fsp.copyFile(`${PHONE_DATA}/big.bin`, `${PHONE_DATA}/copied.bin`);
      await phone.fsp.mkdir(`${PHONE_DATA}/folder`);
      await phone.fsp.rename(`${PHONE_DATA}/copied.bin`, `${PHONE_DATA}/folder/copied.bin`);
      await phone.fsp.cp(`${PHONE_DATA}/folder`, `${PHONE_DATA}/folder-copy`, { recursive: true });
      assert.deepEqual([count.out, count.in], [before.out, before.in]);
      assert.equal(backend.files.get("folder-copy/copied.bin")!.byteLength, SIZE);
      report.push(`copy and folder copy ${Math.round(performance.now() - started)} ms, no byte through the page`);

      assert.ok(!backend.calls.some((call) => /^read (big|written)\.bin$/u.test(call)), "no file was read whole");
      assert.equal(phone.deviceFiles.deviceFileStats().peakReadableBytes, 0);
      console.log(`# ${report.join("; ")}`);
      for (const path of ["big.bin", "written.bin", "folder-copy/copied.bin", "folder/copied.bin"])
        backend.files.delete(path);
    },
  },
  {
    name: "an append is a part write at the file's end and a sync, with no read of the file",
    run: async () => {
      const backend = new MemoryBackend();
      backend.files.set("log.txt", pattern(20 * MiB));
      const phone = await openPhone(backend);
      backend.calls.length = 0;
      const started = performance.now();
      for (let index = 0; index < 1000; index += 1)
        await phone.fsp.appendFile(`${PHONE_DATA}/log.txt`, `line ${index}\n`);
      const ms = Math.round(performance.now() - started);
      const expected = Buffer.concat(Array.from({ length: 1000 }, (_, index) => B(`line ${index}\n`)));
      const stored = backend.files.get("log.txt")!;
      assert.equal(stored.byteLength, 20 * MiB + expected.byteLength);
      assert.equal(hex(stored.subarray(20 * MiB)), hex(expected));
      assert.deepEqual(new Set(backend.calls), new Set(["writePart log.txt", "sync log.txt"]));
      console.log(`# 1,000 appends to a 20 MiB file: ${ms} ms`);
      await assertLayerShowsStorage(phone, backend);
    },
  },
  {
    name: "a backup ZIP takes a file that is read whole, also when one read is refused",
    run: async () => {
      const backend = new MemoryBackend();
      backend.files.set("group_0000.jsonl", Buffer.from("one\ntwo\n"));
      const phone = await openPhone(backend);
      let reads = 0;
      backend.refuse = (call) => call === "read group_0000.jsonl" && (reads += 1) === 1;
      const omitted: string[] = [];
      await phone.writeStoredZipArchive(
        `${PHONE_DATA}/backup.zip`,
        [
          {
            entryName: "group_0000.jsonl",
            filePath: `${PHONE_DATA}/group_0000.jsonl`,
            // Listed before the file grew.
            size: 4,
            tolerateSourceChanges: true,
            readWhole: true,
          },
        ],
        { skipFailedFileEntries: true, onOmittedEntry: (entry) => omitted.push(entry) },
      );
      assert.deepEqual(omitted, []);
      await phone.deviceFiles.flushDeviceFiles();
      const bytes = Buffer.from(backend.files.get("backup.zip")!);
      // The one entry's local header: no data descriptor follows (bit 3), so it holds checksum and size itself.
      assert.equal(bytes.readUInt16LE(6) & 8, 0);
      assert.equal(bytes.readUInt32LE(14), crc32(Buffer.from("one\ntwo\n")));
      assert.deepEqual([bytes.readUInt32LE(18), bytes.readUInt32LE(22)], [8, 8]);
      const zip = openZipArchive(bytes);
      assert.equal(zip.getEntry("group_0000.jsonl")!.read(1024).toString(), "one\ntwo\n");
    },
  },
]);
