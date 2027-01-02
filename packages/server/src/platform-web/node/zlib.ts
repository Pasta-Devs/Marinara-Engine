// node:zlib for the phone build (#11270): raw DEFLATE streams for ZIP entries, the bounded synchronous inflates,
// deflateSync and inflateSync for package servers (the PNGs of Otome Hearth's references), and crc32 with a running
// value. The streams run fflate, a small pure-JavaScript zlib that ../zlib.ts already uses, a slice at a time inside a
// Transform from ./stream.ts, so a slow reader holds them back between slices as Node's zlib holds back between its
// 16 KiB output chunks. CRC-32 is utils/crc32.ts's table, which a phone uses since it has no native one.
// What either side deflates, the other inflates; the deflated bytes are not Node's byte for byte. A damaged stream fails
// with Node's code (Z_DATA_ERROR) and fflate's words for it, one cut short with Z_BUF_ERROR, and bytes after the end of
// the data are ignored, as Node ignores them; inflateSync alone refuses bytes after zlib's checksum (see ../zlib.ts).
// Options and the other formats (gzip, Brotli, zlib as a stream) throw by name.
// fflate does not check a stored block's length against its complement, so a stored block whose two lengths disagree
// inflates by the first where Node fails with Z_DATA_ERROR. The profile archive, the one caller in the Engine that
// inflates with this module, checks the size and CRC-32 of what comes out, and inflateSync checks zlib's checksum.
// ponytail: fflate inflates a whole slice in one go, so one step of an inflate makes at most 1,032 times
// INFLATE_SLICE_BYTES (1 MiB) before the stream can stop; Node stops every 16 KiB. Upgrade path: a decoder with an
// output limit per call. Streamed deflate and inflate of text run at about a third of Node's speed on a Mac (see the
// pull request that added this); CompressionStream("deflate-raw") is native where a web view has it (Safari 16.4 and
// later).
import type * as NodeZlib from "node:zlib";
import { Deflate, Inflate, zlibSync } from "fflate";
import { finishCrc32, updateCrc32State } from "../../utils/crc32.js";
import { invalidArgType, outOfRange } from "../out-of-range.js";
import { inflateEnded } from "../inflate-end.js";
import type { StandsInFor } from "../shape.js";
import { inflateRawSync as inflateRaw, inflateZlibSync as inflateZlib } from "../zlib.js";
import { Buffer, queueMicrotask as nextTick } from "./globals.js";
import { Transform } from "./stream.js";
import type * as Web from "./zlib.js";

export type Shape = StandsInFor<typeof Web, typeof NodeZlib>;

type TransformCallback = (error?: Error | null, data?: unknown) => void;

/** Node's chunkSize: the size of its output buffer, and so of the chunks a reader gets. */
const OUTPUT_CHUNK_BYTES = 16 * 1024;
/** Compressed bytes inflated per step: DEFLATE's ratio is at most 1,032 to 1, so one step makes at most about 1 MiB. */
const INFLATE_SLICE_BYTES = 1024;
/** Bytes deflated per step; the output of a step is never much larger than its input. */
const DEFLATE_SLICE_BYTES = 64 * 1024;
const EMPTY = new Uint8Array(0);

const unavailable = (what: string, instead: string) =>
  new Error(`node:zlib ${what} is not available in the phone build: ${instead}`);
const zlibError = (code: string, errno: number, message: string) => Object.assign(new Error(message), { code, errno });
const endOfData = () => zlibError("Z_BUF_ERROR", -5, "unexpected end of file");

/** fflate's errors as Node's zlib errors: its code 0 is a stream cut short, the rest are damaged data. */
function asZlibError(error: unknown): unknown {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code !== "number") return error;
  return code === 0 ? endOfData() : zlibError("Z_DATA_ERROR", -3, (error as Error).message);
}

const bytesOf = (data: NodeJS.ArrayBufferView) => new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

/** Node's zlib.crc32: the CRC-32 of `data` (a string is read as UTF-8), continuing from the finished CRC `value`. */
export function crc32(data: string | NodeJS.ArrayBufferView, value = 0): number {
  if (typeof data !== "string" && !ArrayBuffer.isView(data)) {
    throw invalidArgType("data", "of type string or an instance of Buffer, TypedArray, or DataView", data);
  }
  if (typeof value !== "number") throw invalidArgType("value", "of type number", value);
  if (!Number.isInteger(value)) throw outOfRange("value", "an integer", value);
  if (value < 0 || value > 0xffffffff) throw outOfRange("value", ">= 0 && <= 4294967295", value);
  const bytes = typeof data === "string" ? Buffer.from(data, "utf8") : bytesOf(data);
  return finishCrc32(updateCrc32State((value ^ 0xffffffff) >>> 0, bytes));
}

type SyncInput = string | NodeJS.ArrayBufferView | ArrayBuffer;

/** The bytes a synchronous call takes; a string is read as UTF-8. */
function inputBytes(buffer: SyncInput): Uint8Array {
  if (typeof buffer === "string") return Buffer.from(buffer, "utf8");
  if (ArrayBuffer.isView(buffer)) return bytesOf(buffer);
  if (buffer instanceof ArrayBuffer) return new Uint8Array(buffer);
  const expected = "of type string or an instance of Buffer, TypedArray, DataView, or ArrayBuffer";
  throw invalidArgType("buffer", expected, buffer);
}

/** Node's inflate call for the one option the code passes: it throws ERR_BUFFER_TOO_LARGE past maxOutputLength. */
function inflateSyncWith(
  name: string,
  inflate: typeof inflateRaw,
  buffer: SyncInput,
  options: { maxOutputLength?: number } | undefined,
): Buffer {
  for (const option of Object.keys(options ?? {})) {
    if (option !== "maxOutputLength") throw unavailable(`${name}({ ${option} })`, "it takes maxOutputLength");
  }
  // Node checks the option before the data; null is not a limit, as undefined is.
  const limit: unknown = options?.maxOutputLength;
  if (limit !== undefined && typeof limit !== "number") {
    throw invalidArgType("options.maxOutputLength", "of type number", limit);
  }
  return inflate(inputBytes(buffer), limit ?? NaN);
}

/** Raw DEFLATE data, as a ZIP entry holds it. */
export function inflateRawSync(buffer: SyncInput, options?: { maxOutputLength?: number }): Buffer {
  return inflateSyncWith("inflateRawSync", inflateRaw, buffer, options);
}

/** zlib data, DEFLATE in zlib's header and checksum, as a PNG holds it. */
export function inflateSync(buffer: SyncInput, options?: { maxOutputLength?: number }): Buffer {
  return inflateSyncWith("inflateSync", inflateZlib, buffer, options);
}

/** zlib data at Node's default level. */
export function deflateSync(buffer: SyncInput, options?: NodeZlib.ZlibOptions): Buffer {
  checkNoOptions("deflateSync", options);
  const { buffer: bytes, byteOffset, byteLength } = zlibSync(inputBytes(buffer), { level: 6 });
  return Buffer.from(bytes, byteOffset, byteLength);
}

/**
 * A raw DEFLATE stream as Node's createDeflateRaw() and createInflateRaw() give it: a Transform that takes bytes and
 * gives the other form. Each written chunk goes to fflate a slice at a time; what comes out is pushed in Node's chunks
 * (see #pushOutput), and while the readable side is full the stream waits for a reader before the next slice.
 */
class RawDeflateStream extends Transform {
  readonly #inflating: boolean;
  readonly #engine: Deflate | Inflate;
  #output: Uint8Array[] = [];
  #outputBytes = 0;
  #pushedBytes = 0;
  #resume: (() => void) | null = null;

  constructor(inflating: boolean) {
    super();
    this.#inflating = inflating;
    const collect = (bytes: Uint8Array) => {
      if (bytes.length === 0) return;
      this.#output.push(bytes);
      this.#outputBytes += bytes.length;
    };
    this.#engine = inflating ? new Inflate(collect) : new Deflate({ level: 6 }, collect);
  }

  _transform(chunk: Buffer, _encoding: BufferEncoding, callback: TransformCallback): void {
    this.#feed(chunk, false, callback);
  }

  _flush(callback: TransformCallback): void {
    this.#feed(EMPTY, true, callback);
  }

  /** As Node's zlib streams: 'finish' comes once the last write is taken, and the flush runs after it. */
  _final(callback: (error?: Error | null) => void): void {
    callback();
  }

  _read(size: number): void {
    const resume = this.#resume;
    this.#resume = null;
    if (resume) resume();
    else super._read(size);
  }

  /** A step waiting for a reader is dropped, and its write never calls back, as on Node, whose zlib drops it too. */
  _destroy(error: Error | null, callback: (error?: Error | null) => void): void {
    this.#resume = null;
    this.#output = [];
    callback(error);
  }

  #feed(input: Uint8Array, final: boolean, callback: TransformCallback) {
    const slice = this.#inflating ? INFLATE_SLICE_BYTES : DEFLATE_SLICE_BYTES;
    let at = 0;
    const step = () => {
      try {
        for (;;) {
          // As Node's zlib: a write the stream was destroyed under calls back, and the stream fails what follows it.
          // Node's calls back from its thread pool, after the stream's 'close'; a microtask later does the same here.
          if (this.destroyed) return nextTick(() => callback());
          if (this.#inflating && inflateEnded(this.#engine as Inflate)) at = input.length;
          // fflate takes the end of the input at the end of a block for the end of the data; Node, as a stream cut short.
          else if (this.#inflating && final) throw endOfData();
          else {
            const end = Math.min(input.length, at + slice);
            this.#engine.push(input.subarray(at, end), final && end >= input.length);
            at = end;
          }
          const last = at >= input.length;
          const room = this.#pushOutput(last);
          if (last) return callback();
          if (!room) {
            this.#resume = step;
            return;
          }
        }
      } catch (error) {
        callback(asZlibError(error) as Error);
      }
    };
    // Node's zlib works on another thread and calls back later; this calls back on a later microtask.
    nextTick(step);
  }

  /**
   * Pushes what came out in Node's chunks: each ends where the output reaches a multiple of OUTPUT_CHUNK_BYTES, as
   * Node's output buffer fills, and with `all` (the end of a write) the rest goes too. False when the reader is full.
   */
  #pushOutput(all: boolean): boolean {
    const first = OUTPUT_CHUNK_BYTES - (this.#pushedBytes % OUTPUT_CHUNK_BYTES);
    if (this.#outputBytes === 0 || (!all && this.#outputBytes < first)) return true;
    const output = Buffer.concat(this.#output, this.#outputBytes);
    let room = true;
    let at = 0;
    for (let size = first; at < output.length; size = OUTPUT_CHUNK_BYTES) {
      if (!all && output.length - at < size) break;
      const end = Math.min(output.length, at + size);
      room = this.push(output.subarray(at, end));
      this.#pushedBytes += end - at;
      at = end;
    }
    this.#output = at < output.length ? [output.subarray(at)] : [];
    this.#outputBytes = output.length - at;
    return room;
  }
}

function checkNoOptions(name: string, options: object | undefined) {
  const given = Object.keys(options ?? {});
  if (given.length > 0) throw unavailable(`${name}({ ${given.join(", ")} })`, "it takes no options");
}

export function createDeflateRaw(options?: NodeZlib.ZlibOptions): Transform {
  checkNoOptions("createDeflateRaw", options);
  return new RawDeflateStream(false);
}

export function createInflateRaw(options?: NodeZlib.ZlibOptions): Transform {
  checkNoOptions("createInflateRaw", options);
  return new RawDeflateStream(true);
}
