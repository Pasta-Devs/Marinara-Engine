// The phone build's stand-ins for node:stream, node:stream/promises, node:zlib and node:string_decoder (#11270), in
// packages/server/src/platform-web/node/, behave as Node's modules do for the calls the server's code makes. They are
// built through the phone build's switch, and each case runs one sequence on Node's own modules and then on the
// stand-ins, and compares what a caller can see: chunks, the order of events, errors and their codes. Then the real
// ZIP writer (platform/zip-stream.ts) runs in the phone build, and its archives open on Node, and the host router built
// for the phone sends its replies as Fastify sends Node's.
import assert from "node:assert/strict";
import { createHash, pbkdf2, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { join } from "node:path";
import * as nodeStream from "node:stream";
import * as nodeStreamPromises from "node:stream/promises";
import { StringDecoder as NodeStringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";
import * as nodeZlib from "node:zlib";
import { bundleWithSwitch } from "../../web-core-switch.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";

process.env.LOG_LEVEL = "silent";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const serverRequire = createRequire(join(root, "packages/server/package.json"));
const AdmZip = serverRequire("adm-zip") as new (input: Buffer) => {
  getEntries(): Array<{ entryName: string; getData(): Buffer }>;
};
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { openZipArchive } = await import("../../../packages/server/src/lib/zip-reader.js");
const computerExport = await import("../../../packages/server/src/utils/export-stream.js");

type Any = any;
/** The modules a sequence runs on: Node's, or the phone build's. */
type Kit = {
  stream: typeof nodeStream;
  promises: typeof nodeStreamPromises;
  zlib: typeof nodeZlib;
  StringDecoder: typeof NodeStringDecoder;
  Buffer: typeof Buffer;
  exportStream: typeof computerExport;
};

const STAND_INS = ["node:stream", "node:stream/promises", "node:zlib", "node:string_decoder"];

/** The stand-ins, the export streams and the host router, built for a phone through the switch. */
async function buildForPhone() {
  const entry = [
    'export * as stream from "node:stream";',
    'export * as promises from "node:stream/promises";',
    'export * as zlib from "node:zlib";',
    'export { StringDecoder } from "node:string_decoder";',
    'export { Buffer } from "./packages/server/src/platform-web/node/globals.ts";',
    'export * as exportStream from "./packages/server/src/utils/export-stream.ts";',
    'export * as hostRouter from "./packages/server/src/host-router/index.ts";',
  ];
  const { result, found } = await bundleWithSwitch(
    {
      stdin: { contents: entry.join("\n"), resolveDir: root, sourcefile: "phone.ts", loader: "ts" },
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      logLevel: "silent",
    },
    { root, mode: "build" },
  );
  const builtins = new Set(found.standIns.map((standIn: { builtin: string }) => standIn.builtin));
  for (const builtin of STAND_INS) assert.ok(builtins.has(builtin), `${builtin} comes from its stand-in`);
  // The ZIP writer has no web version: it runs as it is, on the stand-ins.
  assert.ok(
    found.unchanged.some((entry: { module: string }) => entry.module.endsWith("platform/zip-stream.ts")),
    "platform/zip-stream.ts runs unchanged",
  );
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0]!.text).toString("base64")}`);
}

const built = await buildForPhone();
const phone: Kit = built;
const node: Kit = {
  stream: nodeStream,
  promises: nodeStreamPromises,
  zlib: nodeZlib,
  StringDecoder: NodeStringDecoder,
  Buffer,
  exportStream: computerExport,
};

/** What `sequence` gives, or a failure once it has run `seconds` without settling, as a pipeline that hangs does. */
async function within<T>(sequence: () => T | Promise<T>, seconds: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`the sequence did not settle within ${seconds} s`)), seconds * 1000);
  });
  try {
    return await Promise.race([Promise.resolve().then(sequence), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** Waits until `condition` holds, and fails naming `what` if it still does not after `seconds`. */
async function waitFor(condition: () => boolean, what: string, seconds = 5) {
  const deadline = Date.now() + seconds * 1000;
  while (!condition()) {
    if (Date.now() >= deadline) throw new Error(`${what} did not happen within ${seconds} s`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** Runs `sequence` on Node's modules and on the phone build's, and checks that a caller sees the same. */
async function both<T>(sequence: (kit: Kit) => T | Promise<T>, seconds = 30): Promise<T> {
  const onNode = await within(() => sequence(node), seconds);
  const onPhone = await within(() => sequence(phone), seconds);
  assert.deepEqual(onPhone, onNode);
  return onNode;
}

const [NODE_MAJOR, NODE_MINOR] = process.versions.node.split(".").map(Number) as [number, number];
// Node before 24.22 answered a few cases differently (a constructor name that is not a string, nodejs/node#65607; an
// empty iterable piped into a destroyed stream). On it those few are left out, and everything else is still compared.
const NODE_BEFORE_24_22 = NODE_MAJOR === 24 && NODE_MINOR < 22;

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
const nextTurn = () => new Promise((resolve) => setImmediate(resolve));
/** An error as a caller tells it apart. */
const described = (error: Any) => ({ name: error?.name, code: error?.code, message: error?.message });
function outcome(run: () => unknown) {
  try {
    const value = run();
    return { value: value instanceof Uint8Array ? hex(value) : value };
  } catch (error) {
    return { threw: described(error) };
  }
}
const settled = (promise: Promise<unknown>) =>
  promise.then(
    () => "resolved",
    (error) => ({ rejected: described(error) }),
  );
/** How `promise` settles, or "pending" when it has not within a fifth of a second. */
const settledSoon = (promise: Promise<unknown>) =>
  Promise.race([settled(promise), new Promise((resolve) => setTimeout(() => resolve("pending"), 200))]);

/** Records each listed event of each stream it watches, in the order they come. */
function eventLog() {
  const log: string[] = [];
  const watch = (label: string, stream: Any, events = ["error", "close"]) => {
    for (const event of events) {
      stream.on(event, (error?: Any) =>
        log.push(event === "error" ? `${label} error ${error.code}` : `${label} ${event}`),
      );
    }
  };
  return { log, watch };
}

/** An async iterable of `chunks` that logs how far it got and whether it was closed. */
function source(log: string[], chunks: unknown[], failAt = -1) {
  return (async function* () {
    try {
      for (const [at, chunk] of chunks.entries()) {
        if (at === failAt) throw Object.assign(new Error("source failed"), { code: "SOURCE_FAILED" });
        log.push(`source gives ${at}`);
        yield chunk;
      }
    } finally {
      log.push("source closed");
    }
  })();
}

/** A Writable that keeps what it gets and calls back on the next turn, as a slow destination does. */
function collector({ stream, Buffer }: Kit, failAt = -1) {
  const chunks: Buffer[] = [];
  const writable = new stream.Writable({
    write(chunk, _encoding, callback) {
      if (chunks.length === failAt) {
        setImmediate(() => callback(Object.assign(new Error("disk full"), { code: "ENOSPC" })));
        return;
      }
      chunks.push(Buffer.from(chunk));
      setImmediate(callback);
    },
  });
  return { writable, chunks };
}

/** The size limiter the upload and import code puts in a pipeline (backup-route-files.ts, profile-import-staging.ts). */
function limiter({ stream, Buffer }: Kit, limitBytes: number, counted = { bytes: 0 }) {
  return new stream.Transform({
    transform(chunk, _encoding, callback) {
      counted.bytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
      if (counted.bytes > limitBytes) {
        callback(Object.assign(new Error("too large"), { code: "TOO_LARGE", statusCode: 413 }));
        return;
      }
      callback(null, chunk);
    },
  });
}

// ── Inputs for zlib ─────────────────────────────────────────────────────────────────────────────────────────────────

const TEXT = Buffer.from(`${"Professor Mari reads the card again. ".repeat(4000)}ключ 🔑 鍵 é`, "utf8");
const RANDOM = randomBytes(100_000);
// Larger than one block of either engine (Node's zlib works in 16 KiB chunks, fflate in blocks of up to 64 KiB).
const LARGE = Buffer.concat([TEXT, randomBytes(700_000), TEXT, Buffer.alloc(300_000, 7)]);
const INPUTS: Record<string, Buffer> = {
  empty: Buffer.alloc(0),
  "one byte": Buffer.from([0x41]),
  text: TEXT,
  random: RANDOM,
  large: LARGE,
};

/**
 * `bytes` written in pieces of `size`, then ended, through `transform` into a Writable; what comes out, chunk by chunk.
 * Where a zlib stream cuts its output depends on timing on Node too (a reader that falls behind gets the chunks
 * joined), so callers can count on its bytes and on chunks of at most 16 KiB written onward, not on where each ends.
 */
async function through(kit: Kit, transform: Any, bytes: Uint8Array, size: number) {
  const chunks: Buffer[] = [];
  await kit.promises.pipeline(
    kit.stream.Readable.from(
      (function* () {
        for (let at = 0; at < bytes.length; at += size) yield kit.Buffer.from(bytes.subarray(at, at + size));
      })(),
      { objectMode: false, highWaterMark: size },
    ),
    transform,
    new kit.stream.Writable({
      write(chunk, _encoding, callback) {
        chunks.push(chunk);
        callback();
      },
    }),
  );
  return chunks;
}

const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
/** What a reader can count on from a zlib stream's output: its bytes, Buffer chunks, none past Node's 16 KiB. */
const zlibOutput = (kit: Kit, chunks: Buffer[]) => ({
  bytes: digest(Buffer.concat(chunks)),
  buffers: chunks.every((chunk) => kit.Buffer.isBuffer(chunk)),
  within16KiB: chunks.every((chunk) => chunk.length <= 16 * 1024),
});

// ── 200 MiB through deflate and inflate ─────────────────────────────────────────────────────────────────────────

const BIG_BYTES = 200 * 1024 * 1024;
// What one pipeline may hold between its source and a slow destination: about 64 KiB in each stream's buffers and the
// chunk each is working on. Node held at most 64 KiB deflating and 76.5 KiB inflating, the stand-ins 112 KiB and
// 172.5 KiB (fflate keeps a block of input, and pushes a step's output at once). Without backpressure it is 200 MiB.
const HELD_BOUND = 1024 * 1024;
const STORED_BLOCK = 65_535;

/** Random bytes in 64 KiB chunks, counted as the pipeline asks for them. */
async function* randomChunks(counted: { bytes: number }, total: number) {
  for (let at = 0; at < total; at += 64 * 1024) {
    const chunk = randomBytes(Math.min(64 * 1024, total - at));
    counted.bytes += chunk.length;
    yield chunk;
  }
}

/** A raw DEFLATE stream of stored blocks of random bytes: as many compressed bytes as it inflates to. */
async function* storedBlocks(counted: { bytes: number }, total: number) {
  for (let at = 0; at < total; at += STORED_BLOCK) {
    const size = Math.min(STORED_BLOCK, total - at);
    const block = Buffer.alloc(5 + size);
    block[0] = at + size >= total ? 1 : 0;
    block.writeUInt16LE(size, 1);
    block.writeUInt16LE(~size & 0xffff, 3);
    randomBytes(size).copy(block, 5);
    counted.bytes += block.length;
    yield block;
  }
}

/** Streams `total` bytes through `transform` into a slow destination; the most the pipeline held at any time. */
async function heldThrough(kit: Kit, transform: Any, chunks: (counted: { bytes: number }) => AsyncIterable<Buffer>) {
  const produced = { bytes: 0 };
  let received = 0;
  let held = 0;
  const destination = new kit.stream.Writable({
    write(chunk, _encoding, callback) {
      received += chunk.length;
      held = Math.max(held, produced.bytes - received);
      setImmediate(callback);
    },
  });
  await kit.promises.pipeline(chunks(produced), transform, destination);
  return { held, produced: produced.bytes, received };
}

// ── Text ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const DECODED_TEXTS = ["é", "ключ", "🔑 鍵", "a\u0000b", "\ufeffBOM first", "x🔑y鍵z"];
/** UTF-8 that is not: overlong, surrogates, past U+10FFFF, lead bytes without the rest, and the rest without a lead. */
const DAMAGED_UTF8 = [
  [0xe0, 0x80, 0x80],
  [0xc0, 0xaf, 0x41],
  [0xed, 0xa0, 0x80, 0x61],
  [0xf4, 0x90, 0x80, 0x80],
  [0xf8, 0x88, 0x80, 0x80, 0x80],
  [0xf0, 0x9f, 0x41, 0x91],
  [0xc3, 0xc3, 0xa9],
  [0x9f, 0x90, 0x80, 0x80, 0x80],
  [0xe2, 0x82, 0xf0, 0x9f, 0x94],
];

await runNamedCases([
  {
    name: "byte streams give Buffers, and Readable.from pulls one item at a time",
    run: async () => {
      const facts = await both(async ({ stream, Buffer }) => {
        const log: string[] = [];
        const bytes = stream.Readable.from(source(log, ["héllo", Buffer.from(" wörld"), new Uint8Array([33])]), {
          objectMode: false,
        });
        const chunks: unknown[] = [];
        for await (const chunk of bytes) {
          log.push("reader gets a chunk");
          chunks.push([Buffer.isBuffer(chunk), hex(chunk)]);
        }
        const items = { a: 1 };
        const objects: unknown[] = [];
        for await (const item of stream.Readable.from([items, "x", 5]))
          objects.push(item === items ? "same object" : item);
        const whole = [];
        for await (const chunk of stream.Readable.from(Buffer.from("one chunk"))) whole.push(hex(chunk));
        return {
          chunks,
          objects,
          whole,
          log,
          ended: bytes.readableEnded,
          destroyed: bytes.destroyed,
          modes: [bytes.readableObjectMode, bytes.readableHighWaterMark],
        };
      });
      assert.equal(facts.chunks.length, 3);
    },
  },
  {
    name: "a Readable with its own read() is read whole by read(), and ends once it is empty",
    run: async () => {
      await both(async ({ stream }) => {
        const log: string[] = [];
        let left = 3;
        const readable = new stream.Readable({
          highWaterMark: 4,
          read() {
            log.push(`_read ${left}`);
            this.push(left > 0 ? `chunk${left--}` : null);
          },
        });
        readable.on("end", () => log.push("end"));
        readable.on("close", () => log.push("close"));
        log.push(`read ${String(readable.read())}`);
        await nextTurn();
        log.push(`read ${String(readable.read())}`);
        await nextTurn();
        log.push(`read ${String(readable.read())}`);
        await nextTurn();
        log.push(`read ${String(readable.read())}`);
        await nextTurn();
        return { log, ended: readable.readableEnded, destroyed: readable.destroyed };
      });
    },
  },
  {
    name: "a destroyed stream ends its iteration with the error, and leaving the loop destroys it",
    run: async () => {
      await both(async ({ stream }) => {
        const results: unknown[] = [];
        for (const how of ["error", "no error", "break"]) {
          const { log, watch } = eventLog();
          const readable = stream.Readable.from(source(log, ["a", "b", "c", "d"]), { objectMode: false });
          watch("stream", readable);
          const failure = Object.assign(new Error("gone"), { code: "GONE" });
          let thrown: unknown = "none";
          try {
            for await (const chunk of readable) {
              log.push(`got ${chunk}`);
              if (how === "break") break;
              readable.destroy(how === "error" ? failure : undefined);
            }
          } catch (error) {
            thrown = error === failure ? "the same error" : described(error);
          }
          await nextTurn();
          results.push({ how, thrown, log, destroyed: readable.destroyed, errored: described(readable.errored) });
        }
        return results;
      });
    },
  },
  {
    name: "iterating a Transform to its end destroys it, its writable side open or not",
    run: async () => {
      const iterated = async ({ stream }: Kit) => {
        const { log, watch } = eventLog();
        const transform = new stream.Transform({ transform: (chunk, _encoding, callback) => callback(null, chunk) });
        watch("transform", transform);
        transform.push("a");
        transform.push(null);
        const got: string[] = [];
        for await (const chunk of transform) got.push(String(chunk));
        await nextTurn();
        const { destroyed, writable, errored } = transform;
        return { got, log, destroyed, writable, errored: described(errored) };
      };
      // Node 24.19 to 24.22 left such a Transform open (nodejs/node#64275); 24.23 destroys it again (#65986), as the
      // stand-in does. On those versions the stand-in is held to what 24.23 gives.
      if (NODE_MAJOR !== 24 || NODE_MINOR < 19 || NODE_MINOR >= 23) await both(iterated);
      else {
        assert.deepEqual(await iterated(phone), {
          got: ["a"],
          log: ["transform error ABORT_ERR", "transform close"],
          destroyed: true,
          writable: false,
          errored: { name: "AbortError", code: "ABORT_ERR", message: "The operation was aborted" },
        });
      }
    },
  },
  {
    name: "Readable.from runs its destroy option before it closes the iterator, and a once listener runs once",
    run: async () => {
      await both(async ({ stream }) => {
        const log: string[] = [];
        const items = (label: string) =>
          (function* () {
            try {
              yield "x";
              yield "y";
            } finally {
              log.push(`${label} iterator closed`);
            }
          })();
        const read = stream.Readable.from(items("read"), {
          destroy(error, callback) {
            log.push(`read destroy ${error?.message}`);
            callback(error);
          },
        });
        // Whether the reader's loop runs before the stream ends is the nextTick race the header of stream.ts names.
        const got: unknown[] = [];
        for await (const item of read) got.push(item);
        log.push(`read got ${got.join(" ")}`);
        const failed = stream.Readable.from(items("failed"), {
          destroy(error, callback) {
            log.push(`failed destroy ${error?.message}`);
            callback(Object.assign(new Error("from destroy"), { code: "FROM_DESTROY" }));
          },
        });
        failed.on("error", (error: Any) => log.push(`failed error ${error.code}`));
        failed.read();
        failed.destroy(new Error("stop"));
        await nextTurn();
        // A listener that emits the event again before a once listener gets its turn.
        const emitter = new stream.Writable({ write: (_chunk, _encoding, callback) => callback() });
        let depth = 0;
        emitter.on("ping", () => {
          log.push(`ping ${depth}`);
          if (depth++ === 0) emitter.emit("ping");
        });
        emitter.once("ping", () => log.push("once"));
        emitter.emit("ping");
        return log;
      });
    },
  },
  {
    name: "a Writable holds back at highWaterMark, drains, finishes and refuses a write after end",
    run: async () => {
      await both(async ({ stream }) => {
        const { log, watch } = eventLog();
        const writable = new stream.Writable({
          highWaterMark: 4,
          write(chunk, _encoding, callback) {
            log.push(`_write ${chunk}`);
            setImmediate(callback);
          },
          final(callback) {
            log.push("_final");
            callback();
          },
        });
        watch("writable", writable, ["drain", "finish", "error", "close"]);
        log.push(`write ab ${writable.write("ab", () => log.push("ab written"))}`);
        log.push(`write cd ${writable.write("cd", () => log.push("cd written"))}`);
        log.push(`needs drain ${writable.writableNeedDrain} length ${writable.writableLength}`);
        await new Promise((resolve) => writable.once("drain", resolve));
        writable.end("ef", () => log.push("end callback"));
        log.push(`write after end ${writable.write("gh", (error) => log.push(`gh callback ${error?.code}`))}`);
        await new Promise((resolve) => writable.once("close", resolve));
        // The write under way when it was destroyed calls back on the next turn; its end() callback fails after it.
        await nextTurn();
        return { log, finished: writable.writableFinished, errored: described(writable.errored) };
      });
    },
  },
  {
    name: "a Transform's write waits while its reader is full, and flush runs before the end",
    run: async () => {
      await both(async ({ stream }) => {
        const { log, watch } = eventLog();
        const upper = new stream.Transform({
          highWaterMark: 2,
          transform(chunk, _encoding, callback) {
            log.push(`_transform ${chunk}`);
            callback(null, String(chunk).toUpperCase());
          },
          flush(callback) {
            log.push("_flush");
            callback(null, "!");
          },
        });
        watch("transform", upper, ["finish", "end", "error", "close"]);
        upper.write("abc", () => log.push("abc written"));
        upper.write("def", () => log.push("def written"));
        upper.end();
        await nextTurn();
        log.push("reader starts");
        const read: string[] = [];
        for await (const chunk of upper) read.push(String(chunk));
        return { log, read };
      });
    },
  },
  {
    name: "pipeline resolves once, after every stream finished and closed, and into a closed destination as on Node",
    run: async () => {
      await both(async (kit) => {
        const { log, watch } = eventLog();
        const upper = new kit.stream.Transform({
          transform(chunk, _encoding, callback) {
            callback(null, String(chunk).toUpperCase());
          },
        });
        const { writable, chunks } = collector(kit);
        watch("transform", upper, ["finish", "end", "close"]);
        watch("destination", writable, ["finish", "close"]);
        const done = kit.promises.pipeline(source(log, ["ab", "cd", "ef"]), upper, writable);
        let settles = 0;
        await done.then(() => {
          settles += 1;
          log.push("resolved");
        });
        const fromStream = collector(kit);
        await kit.promises.pipeline(kit.stream.Readable.from(["x", "y"], { objectMode: false }), fromStream.writable);
        // Into a destination that has already closed: an empty iterable has nothing to wait for, and a stream source is
        // refused at once and left as it was.
        const intoClosed: unknown[] = [];
        const sources: Record<string, () => Any> = {
          "an empty array": () => [],
          "an empty async generator": () => (async function* () {})(),
          "an empty stream": () => kit.stream.Readable.from([]),
          "a stream": () => kit.stream.Readable.from(["x"], { objectMode: false }),
        };
        for (const finished of [true, false]) {
          for (const [label, make] of Object.entries(sources)) {
            const from = make();
            if (!finished && NODE_BEFORE_24_22 && !(from instanceof kit.stream.Readable)) continue;
            const closed = collector(kit).writable;
            if (finished) closed.end();
            else closed.destroy();
            await new Promise((resolve) => closed.once("close", resolve));
            const outcome = await settledSoon(kit.promises.pipeline(from, closed));
            intoClosed.push({ label, finished, outcome, sourceDestroyed: from.destroyed });
          }
        }
        return {
          log,
          settles,
          written: chunks.map(String),
          fromStream: fromStream.chunks.map(String),
          closed: [upper.closed, writable.closed],
          intoClosed,
        };
      });
    },
  },
  {
    name: "a failure anywhere in a pipeline rejects it with that error and destroys every other stream",
    run: async () => {
      // Each way a copy can fail half-way: the size limiter in the middle, the destination, the source (an upload's
      // iterable, and a stream), and a stream destroyed from outside. The pipeline must never resolve for any of them.
      await both(async (kit) => {
        const results: Record<string, unknown> = {};
        const chunks = ["aaaa", "bbbb", "cccc", "dddd", "eeee"];
        const cases: Record<string, (log: string[]) => { streams: Record<string, Any>; run: () => Promise<void> }> = {
          "the limiter in the middle": (log) => {
            const middle = limiter(kit, 9);
            const { writable } = collector(kit);
            return {
              streams: { middle, destination: writable },
              run: () => kit.promises.pipeline(source(log, chunks), middle, writable),
            };
          },
          "the destination": (log) => {
            const middle = limiter(kit, 1000);
            const { writable } = collector(kit, 2);
            return {
              streams: { middle, destination: writable },
              run: () => kit.promises.pipeline(source(log, chunks), middle, writable),
            };
          },
          "an iterable source": (log) => {
            const middle = limiter(kit, 1000);
            const { writable } = collector(kit);
            return {
              streams: { middle, destination: writable },
              run: () => kit.promises.pipeline(source(log, chunks, 2), middle, writable),
            };
          },
          "a stream source": (log) => {
            const readable = kit.stream.Readable.from(source(log, chunks, 2), { objectMode: false });
            const middle = limiter(kit, 1000);
            const { writable } = collector(kit);
            return {
              streams: { source: readable, middle, destination: writable },
              run: () => kit.promises.pipeline(readable, middle, writable),
            };
          },
          "a stream destroyed from outside": (log) => {
            const readable = kit.stream.Readable.from(source(log, chunks), { objectMode: false });
            const middle = limiter(kit, 1000);
            const { writable } = collector(kit);
            setImmediate(() => middle.destroy(Object.assign(new Error("stopped"), { code: "STOPPED" })));
            return {
              streams: { source: readable, middle, destination: writable },
              run: () => kit.promises.pipeline(readable, middle, writable),
            };
          },
        };
        for (const [name, make] of Object.entries(cases)) {
          const { log, watch } = eventLog();
          const { streams, run } = make(log);
          for (const [label, stream] of Object.entries(streams)) watch(label, stream, ["finish", "error", "close"]);
          const outcome = await settled(run().finally(() => log.push("settled")));
          await nextTurn();
          results[name] = {
            outcome,
            log,
            destroyed: Object.fromEntries(Object.entries(streams).map(([label, stream]) => [label, stream.destroyed])),
          };
        }
        return results;
      });
    },
  },
  {
    name: "compose() inflates a readable, and fails with the inflate's error",
    run: async () => {
      const compressed = nodeZlib.deflateRawSync(LARGE);
      await both(async ({ stream, zlib, Buffer }) => {
        const results: unknown[] = [];
        for (const bytes of [compressed, Buffer.concat([compressed.subarray(0, 5000), Buffer.alloc(64, 0xff)])]) {
          const raw = stream.Readable.from(
            (function* () {
              for (let at = 0; at < bytes.length; at += 4096) yield bytes.subarray(at, at + 4096);
            })(),
            { objectMode: false },
          );
          const inflated = raw.compose(zlib.createInflateRaw());
          let size = 0;
          let error: unknown = null;
          try {
            for await (const chunk of inflated) size += (chunk as Buffer).length;
          } catch (thrown) {
            error = { code: (thrown as Any).code, errno: (thrown as Any).errno };
          }
          await nextTurn();
          results.push({ size: error ? "failed" : size, error, destroyed: [raw.destroyed, inflated.destroyed] });
        }
        return results;
      });
    },
  },
  {
    name: "what either deflates, the other inflates, for empty, one byte, text, random and large inputs",
    run: async () => {
      for (const [name, input] of Object.entries(INPUTS)) {
        // The stand-in's deflate stream, inflated by Node and by the stand-in's inflateRawSync (profile-archive.ts).
        const deflated = await through(phone, phone.zlib.createDeflateRaw(), input, 7000);
        const { buffers, within16KiB } = zlibOutput(phone, deflated);
        assert.ok(buffers && within16KiB, `${name}: deflated chunks are Buffers of up to 16 KiB`);
        assert.equal(
          digest(nodeZlib.inflateRawSync(Buffer.concat(deflated))),
          digest(input),
          `${name}: Node inflates it`,
        );
        assert.equal(digest(phone.zlib.inflateRawSync(phone.Buffer.concat(deflated))), digest(input), name);
        // Node's deflate stream, inflated by each inflate stream.
        const compressed = Buffer.concat(await through(node, nodeZlib.createDeflateRaw(), input, 7000));
        const inflated = await both(async (kit) =>
          zlibOutput(kit, await through(kit, kit.zlib.createInflateRaw(), compressed, 3000)),
        );
        assert.deepEqual(inflated, { bytes: digest(input), buffers: true, within16KiB: true }, name);
      }
    },
  },
  {
    name: "a damaged or short stream fails with Node's codes, and bytes after the end are ignored",
    run: async () => {
      const compressed = nodeZlib.deflateRawSync(TEXT);
      const streams: Record<string, Buffer> = {
        damaged: Buffer.from([0xff, 0xff, 0xff, 0xff]),
        "cut short": compressed.subarray(0, compressed.length >> 1),
        empty: Buffer.alloc(0),
        // Cut where a block ends, before the last block: a stored block of "a", and Node's deflate flushed but not ended.
        "cut after a stored block": Buffer.from([0, 1, 0, 0xfe, 0xff, 0x61]),
        "cut after a flush": nodeZlib.deflateRawSync(TEXT, { finishFlush: nodeZlib.constants.Z_SYNC_FLUSH }),
        "bytes after the end": Buffer.concat([compressed, Buffer.from("junk")]),
      };
      await both(async (kit) => {
        const results: Record<string, unknown> = {};
        for (const [name, bytes] of Object.entries(streams)) {
          const inflate = kit.zlib.createInflateRaw();
          const { log, watch } = eventLog();
          watch("inflate", inflate, ["finish", "end", "error", "close"]);
          results[name] = await through(kit, inflate, bytes, 1000).then(
            // Node ends the readable side as soon as the data ends, before 'finish'; the stand-in ends it at the flush,
            // after 'finish' (fflate does not say where the data ended). Both ignore the rest and finish alike.
            (chunks) => ({ inflated: digest(Buffer.concat(chunks)) === digest(TEXT), events: log.sort() }),
            (error: Any) => ({ code: error.code, errno: error.errno, log }),
          );
        }
        return results;
      });
    },
  },
  {
    name: "bytes after the end of the data are passed over, not kept, streamed or not",
    run: async () => {
      // 64 MiB after a short stream: Node passes over them in milliseconds. Kept and copied again at every push, 8 MiB
      // of them took 4 s streamed on a Mac, 64 MiB 21 s in inflateRawSync, and the time grows with their size squared.
      const bytes = Buffer.concat([nodeZlib.deflateRawSync(TEXT), Buffer.alloc(64 * 1024 * 1024)]);
      await both(async (kit) => {
        let started = performance.now();
        const chunks = await through(kit, kit.zlib.createInflateRaw(), bytes, 64 * 1024);
        const streamed = {
          inflated: digest(Buffer.concat(chunks)) === digest(TEXT),
          quick: performance.now() - started < 4000,
        };
        started = performance.now();
        const whole = kit.zlib.inflateRawSync(bytes);
        return {
          streamed,
          whole: { inflated: digest(whole) === digest(TEXT), quick: performance.now() - started < 4000 },
        };
      });
    },
  },
  {
    name: "a zlib stream destroyed under a write calls back as Node's does",
    run: async () => {
      const random = randomBytes(1024 * 1024);
      const inputs = { createDeflateRaw: random, createInflateRaw: nodeZlib.deflateRawSync(random) };
      await both(async ({ zlib }) => {
        const results: Record<string, unknown> = {};
        for (const [kind, bytes] of Object.entries(inputs) as Array<[keyof typeof inputs, Buffer]>) {
          for (const when of ["at once", "once its reader is full"]) {
            const { log, watch } = eventLog();
            const zstream = zlib[kind]();
            watch(kind, zstream);
            // Node's thread pool is kept busy for about 100 ms first, as other work on a busy machine keeps it.
            const poolSize = Number(process.env.UV_THREADPOOL_SIZE) || 4;
            for (let task = 0; task < poolSize; task += 1) {
              pbkdf2("busy", "pool", 600_000, 32, "sha256", () => undefined);
            }
            zstream.write(bytes, (error) => log.push(`write ${(error as Any)?.code ?? "done"}`));
            zstream.end(((error?: Any) => log.push(`end ${error?.code ?? "done"}`)) as () => void);
            // Nobody reads, so the stream works until its readable side is full and then waits for a reader. Node's
            // zlib works on its thread pool, which can be busy, so this waits for the full side, not for a set time.
            const full = () => zstream.readableLength >= zstream.readableHighWaterMark;
            if (when !== "at once") await waitFor(full, `${kind}: the readable side filling up`);
            log.push(`waiting for a reader ${full()}`);
            zstream.destroy();
            // Node calls back a write destroyed under it once its thread pool has done the work, after 'close'.
            const ended = () => log.some((line) => line.startsWith("end "));
            await waitFor(
              () => log.includes(`${kind} close`) && (when !== "at once" || ended()),
              `${kind} ${when}: 'close'${when === "at once" ? " and the end() callback" : ""}`,
            );
            await new Promise((resolve) => setTimeout(resolve, 20));
            results[`${kind} ${when}`] = log;
          }
        }
        return results;
      });
    },
  },
  {
    name: "inflateRawSync stops at maxOutputLength with Node's error",
    run: async () => {
      const compressed = nodeZlib.deflateRawSync(TEXT);
      await both(({ zlib }) => ({
        under: outcome(() => zlib.inflateRawSync(compressed, { maxOutputLength: TEXT.length - 1 })),
        exact: outcome(() => zlib.inflateRawSync(compressed, { maxOutputLength: TEXT.length }).length),
        none: outcome(() => zlib.inflateRawSync(compressed).length),
        damaged: outcome(() => (zlib.inflateRawSync(Buffer.from([0xff, 0xff])) as Any).code),
        "cut short": outcome(() => zlib.inflateRawSync(compressed.subarray(0, 100))),
        "a limit that is not a number": [null, "5", true].map((limit) =>
          outcome(() => zlib.inflateRawSync(compressed, { maxOutputLength: limit as Any })),
        ),
        "data that is not bytes": outcome(() => zlib.inflateRawSync(12345 as Any)),
      }));
    },
  },
  {
    name: "a streamed archive bomb is stopped by the limiter above it before memory fills",
    run: async () => {
      // 256 MiB of zeros deflate to about 256 KiB. The limiter allows 8 MiB, so the inflate must stop long before.
      const zeros = Buffer.alloc(1 << 20);
      const bombParts: Buffer[] = [];
      const deflating = nodeZlib.createDeflateRaw({ level: 9 });
      const bombMade = nodeStreamPromises.pipeline(
        nodeStream.Readable.from(
          (function* () {
            for (let mebibyte = 0; mebibyte < 256; mebibyte += 1) yield zeros;
          })(),
        ),
        deflating,
      );
      for await (const chunk of deflating) bombParts.push(chunk);
      await bombMade;
      const bomb = Buffer.concat(bombParts);
      const limit = 8 * 1024 * 1024;
      const facts = await both(async (kit) => {
        const read = { bytes: 0 };
        const counted = { bytes: 0 };
        const inflate = kit.zlib.createInflateRaw();
        const stop = limiter(kit, limit, counted);
        const { writable } = collector(kit);
        const outcome = await settled(
          kit.promises.pipeline(
            (async function* () {
              for (let at = 0; at < bomb.length; at += 1024) {
                read.bytes += 1024;
                yield bomb.subarray(at, at + 1024);
              }
            })(),
            inflate,
            stop,
            writable,
          ),
        );
        return {
          outcome,
          // Past the limit by at most what one step of the inflate makes, and far from the bomb's 256 MiB.
          stoppedNearTheLimit: counted.bytes > limit && counted.bytes < limit + 2 * 1024 * 1024,
          // Node reads 64 KiB of the bomb's 255 KiB before the limiter stops it.
          readLittleOfTheBomb: read.bytes < bomb.length / 2,
          destroyed: [inflate.destroyed, stop.destroyed, writable.destroyed],
        };
      });
      // Both must stop the bomb, not only agree with each other.
      const { outcome, ...stopped } = facts;
      assert.equal((outcome as Any).rejected.code, "TOO_LARGE");
      assert.deepEqual(stopped, {
        stoppedNearTheLimit: true,
        readLittleOfTheBomb: true,
        destroyed: [true, true, true],
      });
    },
  },
  {
    name: "a slow destination holds back 200 MiB streamed through deflate, and through inflate",
    run: async () => {
      const held: Record<string, unknown> = {};
      await both(async (kit) => {
        const deflate = await heldThrough(kit, kit.zlib.createDeflateRaw(), (counted) =>
          randomChunks(counted, BIG_BYTES),
        );
        const inflate = await heldThrough(kit, kit.zlib.createInflateRaw(), (counted) =>
          storedBlocks(counted, BIG_BYTES),
        );
        held[kit === node ? "node" : "phone"] = { deflate: deflate.held, inflate: inflate.held };
        return {
          deflateRead: deflate.produced === BIG_BYTES && deflate.received >= BIG_BYTES,
          inflateWrote: inflate.received === BIG_BYTES,
          deflateBounded: deflate.held <= HELD_BOUND,
          inflateBounded: inflate.held <= HELD_BOUND,
        };
      }, 60);
      console.log(`# most held between source and destination, in bytes: ${JSON.stringify(held)}`);
    },
  },
  {
    name: "crc32 gives Node's values, with and without a running value, and refuses what Node refuses",
    run: async () => {
      await both(({ zlib }) => {
        const whole = zlib.crc32(LARGE);
        let running = 0;
        for (let at = 0; at < LARGE.length; at += 77_777)
          running = zlib.crc32(LARGE.subarray(at, at + 77_777), running);
        return {
          values: ["", "a", "hello", "ключ 🔑"].map((text) => [
            zlib.crc32(text),
            zlib.crc32(Buffer.from(text, "utf8")),
          ]),
          random: zlib.crc32(RANDOM),
          running: [whole, running, zlib.crc32("lo", zlib.crc32("hel")), zlib.crc32("", 0xffffffff)],
          view: zlib.crc32(new DataView(RANDOM.buffer, RANDOM.byteOffset + 3, 1000)),
          refused: [
            outcome(() => zlib.crc32("a", -1)),
            outcome(() => zlib.crc32("a", 1.5)),
            outcome(() => zlib.crc32("a", 2 ** 32)),
            outcome(() => zlib.crc32("a", "1" as Any)),
            outcome(() => zlib.crc32(5 as Any)),
          ],
        };
      });
    },
  },
  {
    name: "the string decoder never splits a character between chunks, and end() gives what Node gives",
    run: async () => {
      await both(({ StringDecoder, Buffer }) => {
        const results: unknown[] = [];
        for (const text of DECODED_TEXTS) {
          const bytes = Buffer.from(text, "utf8");
          for (let cut = 0; cut <= bytes.length; cut += 1) {
            const decoder = new StringDecoder("utf8");
            results.push([decoder.write(bytes.subarray(0, cut)), decoder.write(bytes.subarray(cut)), decoder.end()]);
          }
          // Cut short: the rest never comes.
          for (let keep = 1; keep < bytes.length; keep += 1) {
            const decoder = new StringDecoder("utf8");
            results.push([decoder.write(bytes.subarray(0, keep)), decoder.end(), decoder.write(Buffer.from("ok"))]);
          }
        }
        const one = new StringDecoder();
        const byteByByte = [...Buffer.from("x🔑y", "utf8")].map((byte) => one.write(Buffer.from([byte])));
        const invalid = new StringDecoder("utf-8");
        // Damaged bytes cut at every point, with a string written between the two halves: each write gives Node's text.
        const damaged: unknown[] = [];
        for (const sequence of DAMAGED_UTF8) {
          for (let cut = 0; cut <= sequence.length; cut += 1) {
            const decoder = new StringDecoder("utf8");
            const halves = [sequence.slice(0, cut), sequence.slice(cut)].map((half) => Buffer.from(half));
            damaged.push([
              decoder.write(halves[0]!),
              decoder.write("x" as Any),
              decoder.write(halves[1]!),
              decoder.end(),
            ]);
          }
        }
        return {
          results,
          byteByByte,
          invalid: [invalid.write(Buffer.from([0x61, 0xff, 0xc3])), invalid.end(Buffer.from([0x28]))],
          damaged,
          string: new StringDecoder("utf8").write("as it is" as Any),
          refused: [
            5,
            1234,
            12.5,
            -0,
            Object.create(null),
            ...(NODE_BEFORE_24_22
              ? []
              : [{ constructor: { name: Symbol("not a name") } }, { constructor: { name: "" } }]),
          ].map((value) => outcome(() => new StringDecoder("utf8").write(value as Any))),
        };
      });
    },
  },
  {
    name: "what the stand-ins do not offer throws and names it",
    run: async () => {
      const { stream, zlib, StringDecoder, promises } = phone;
      const refused = (call: () => unknown, name: RegExp) =>
        assert.throws(
          call,
          (error: Error) => /not available in the phone build/u.test(error.message) && name.test(error.message),
        );
      const readable = stream.Readable.from(["a"]);
      refused(() => readable.on("data", () => undefined), /on\("data"\)/u);
      refused(() => readable.on("readable", () => undefined), /on\("readable"\)/u);
      refused(() => readable.pipe(new stream.Writable()), /pipe\(\)/u);
      refused(() => readable.read(1), /read\(size\)/u);
      refused(() => new stream.Readable({ encoding: "utf8" } as Any), /encoding/u);
      refused(() => new stream.Writable({ decodeStrings: false } as Any), /decodeStrings/u);
      refused(() => new stream.Transform({ readableObjectMode: true } as Any), /readableObjectMode/u);
      refused(() => zlib.createDeflateRaw({ level: 9 }), /createDeflateRaw\(\{ level \}\)/u);
      refused(() => zlib.createInflateRaw({ chunkSize: 1024 }), /createInflateRaw/u);
      refused(() => zlib.inflateRawSync(Buffer.alloc(0), { finishFlush: 2 } as Any), /finishFlush/u);
      refused(() => new StringDecoder("latin1"), /latin1/u);
      refused(() => readable.compose(new stream.Writable() as Any), /compose/u);
      await assert.rejects(
        () => promises.pipeline(readable, async function* () {} as Any),
        (error: Error) => /pipeline\(\) with a function/u.test(error.message),
      );
      for (const name of ["Duplex", "PassThrough", "finished"]) assert.equal(name in stream, false, name);
      for (const name of ["createGzip", "gzipSync", "createDeflate"]) assert.equal(name in zlib, false, name);
    },
  },
  {
    name: "the ZIP writer runs in the phone build, and its archive opens on Node",
    run: async () => {
      const large = Buffer.concat([TEXT, randomBytes(400_000), TEXT]);
      const files = [
        { stem: "empty", extension: "txt", content: [] as Array<string | Buffer> },
        { stem: "Zoë's ключ 🔑", extension: "json", content: ['{"name":"Zoë"', ',"key":"ключ 🔑"}'] },
        { stem: "large", extension: "bin", content: [large.subarray(0, 100_000), large.subarray(100_000)] },
        { stem: "large", extension: "bin", content: [Buffer.from("same stem again")] },
      ];
      const entries = await both(async (kit) => {
        const chunks: Buffer[] = [];
        const zip = kit.exportStream.streamExportZip(
          (async function* () {
            for (const file of files)
              yield {
                ...file,
                content: (async function* () {
                  yield* file.content;
                })(),
              };
          })(),
        );
        for await (const chunk of zip) {
          assert.ok(kit.Buffer.isBuffer(chunk));
          chunks.push(Buffer.from(chunk));
        }
        const archive = Buffer.concat(chunks);
        const byAdmZip = new AdmZip(archive).getEntries().map((entry) => [entry.entryName, hex(entry.getData())]);
        const byReader = openZipArchive(archive)
          .getEntries()
          .map((entry) => [entry.entryName, hex(entry.read(entry.size))]);
        assert.deepEqual(byReader, byAdmZip);
        return byAdmZip;
      });
      assert.deepEqual(
        entries.map(([name]) => name),
        ["empty.txt", "Zoë's ключ 🔑.json", "large.bin", "large (2).bin"],
      );
      assert.equal(entries[2]![1], hex(large));
    },
  },
  {
    name: "the host router sends the phone's export streams as Fastify sends Node's",
    run: async () => {
      const files = () =>
        (async function* () {
          yield {
            stem: "card",
            extension: "json",
            content: (async function* () {
              yield '{"name":"Zoë"}';
            })(),
          };
          yield {
            stem: "notes",
            extension: "txt",
            content: (async function* () {
              yield TEXT;
            })(),
          };
        })();
      const ended: string[] = [];
      const json = (kit: Kit, label: string) =>
        kit.exportStream.toByteStream(
          (async function* () {
            try {
              yield '{"chunks":[';
              for (let at = 0; at < 50; at += 1) yield `${at ? "," : ""}"${"é".repeat(at * 100)}"`;
              yield "]}";
            } finally {
              ended.push(label);
            }
          })(),
        );
      const routes = (app: Any, kit: Kit, label: string) => {
        app.get("/export.json", (_request: Any, reply: Any) =>
          reply.type("application/json; charset=utf-8").send(json(kit, label)),
        );
        app.get("/export.zip", (_request: Any, reply: Any) =>
          reply
            .header("content-disposition", 'attachment; filename="export.zip"')
            .type("application/zip")
            .send(kit.exportStream.streamExportZip(files())),
        );
      };
      const fastify = Fastify();
      routes(fastify, node, "computer");
      const router = new built.hostRouter.HostRouter();
      routes(router, phone, "phone");
      try {
        const answer = async (method: string, url: string) => {
          const onFastify = await fastify.inject({ method, url });
          const response = await router.handle(new Request(`http://localhost${url}`, { method }));
          const body = Buffer.from(await response.arrayBuffer());
          const headers = (entries: Iterable<[string, unknown]>) =>
            Object.fromEntries(
              [...entries]
                .filter(([name]) => !["date", "connection", "keep-alive", "transfer-encoding"].includes(name))
                .map(([name, value]) => [name, String(value)])
                .sort(),
            );
          return {
            computer: {
              status: onFastify.statusCode,
              headers: headers(Object.entries(onFastify.headers)),
              body: onFastify.rawPayload,
            },
            phone: { status: response.status, headers: headers(response.headers), body },
          };
        };
        const jsonAnswer = await answer("GET", "/export.json");
        assert.deepEqual(
          { ...jsonAnswer.phone, body: hex(jsonAnswer.phone.body) },
          { ...jsonAnswer.computer, body: hex(jsonAnswer.computer.body) },
        );
        const zipAnswer = await answer("GET", "/export.zip");
        const unzipped = (body: Buffer) =>
          new AdmZip(body).getEntries().map((entry) => [entry.entryName, hex(entry.getData())]);
        assert.deepEqual(
          { ...zipAnswer.phone, body: unzipped(zipAnswer.phone.body) },
          { ...zipAnswer.computer, body: unzipped(zipAnswer.computer.body) },
        );
        // HEAD reads the stream to its end without sending it, on both.
        ended.length = 0;
        const head = await answer("HEAD", "/export.json");
        assert.deepEqual(
          { ...head.phone, body: hex(head.phone.body) },
          { ...head.computer, body: hex(head.computer.body) },
        );
        await nextTurn();
        assert.deepEqual(ended.sort(), ["computer", "phone"]);
        // A reader that cancels the body closes the phone's stream, and its source with it. A client that leaves by
        // aborting its request is covered in scripts/regressions/server/host-router.regression.ts.
        ended.length = 0;
        const response = await router.handle(new Request("http://localhost/export.json"));
        const reader = response.body!.getReader();
        await reader.read();
        await reader.cancel();
        for (let turn = 0; turn < 20 && ended.length === 0; turn += 1) await nextTurn();
        assert.deepEqual(ended, ["phone"]);
      } finally {
        await Promise.allSettled([fastify.close(), router.close()]);
      }
    },
  },
]);
