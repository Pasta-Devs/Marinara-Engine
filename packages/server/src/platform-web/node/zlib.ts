// node:zlib for the phone build (#11270): raw DEFLATE streams for ZIP entries, the bounded synchronous inflate and
// crc32 with a running value. The streams run fflate, a small pure-JavaScript zlib that ../zlib.ts already uses, a slice
// at a time inside a Transform from ./stream.ts, so a slow reader holds them back between slices as Node's zlib holds
// back between its 16 KiB output chunks. CRC-32 is utils/crc32.ts's table, which a phone uses since it has no native one.
// What either side deflates, the other inflates; the deflated bytes are not Node's byte for byte. A damaged stream fails
// with Node's code (Z_DATA_ERROR) and fflate's words for it, one cut short with Z_BUF_ERROR, and bytes after the end of
// the data are ignored, as Node ignores them. Options and the other formats (gzip, zlib, Brotli) throw by name.
// ponytail: fflate inflates a whole slice in one go, so one step of an inflate makes at most 1,032 times
// INFLATE_SLICE_BYTES (1 MiB) before the stream can stop; Node stops every 16 KiB. Upgrade path: a decoder with an
// output limit per call. Deflating is about 4 times slower than Node's on a Mac (see the pull request that added this);
// CompressionStream("deflate-raw") is native where a web view has it (Safari 16.4 and later).
import type * as NodeZlib from "node:zlib";
import { Deflate, Inflate } from "fflate";
import { finishCrc32, updateCrc32State } from "../../utils/crc32.js";
import { outOfRange } from "../out-of-range.js";
import type { StandsInFor } from "../shape.js";
import { inflateRawSync as inflateBounded } from "../zlib.js";
import { Buffer } from "./globals.js";
import { Transform } from "./stream.js";
import type * as Web from "./zlib.js";

export type Shape = StandsInFor<typeof Web, typeof NodeZlib>;

type TransformCallback = (error?: Error | null, data?: unknown) => void;

/** Output is pushed once about this much has come out, as Node's zlib pushes chunks of its chunkSize. */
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

function invalidType(name: string, expected: string, value: unknown) {
  const received = value === null || value === undefined ? String(value) : `type ${typeof value}`;
  return Object.assign(new TypeError(`The "${name}" argument must be ${expected}. Received ${received}`), {
    code: "ERR_INVALID_ARG_TYPE",
  });
}

const bytesOf = (data: NodeJS.ArrayBufferView) => new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

/** Node's zlib.crc32: the CRC-32 of `data` (a string is read as UTF-8), continuing from the finished CRC `value`. */
export function crc32(data: string | NodeJS.ArrayBufferView, value = 0): number {
  if (typeof data !== "string" && !ArrayBuffer.isView(data)) {
    throw invalidType("data", "of type string or an instance of Buffer, TypedArray, or DataView", data);
  }
  if (typeof value !== "number") throw invalidType("value", "of type number", value);
  if (!Number.isInteger(value)) throw outOfRange("value", "an integer", value);
  if (value < 0 || value > 0xffffffff) throw outOfRange("value", ">= 0 && <= 4294967295", value);
  const bytes = typeof data === "string" ? Buffer.from(data, "utf8") : bytesOf(data);
  return finishCrc32(updateCrc32State((value ^ 0xffffffff) >>> 0, bytes));
}

/** Node's inflateRawSync for the one option the code passes: it throws ERR_BUFFER_TOO_LARGE past maxOutputLength. */
export function inflateRawSync(
  buffer: NodeJS.ArrayBufferView | ArrayBuffer,
  options?: { maxOutputLength?: number },
): Buffer {
  for (const name of Object.keys(options ?? {})) {
    if (name !== "maxOutputLength") throw unavailable(`inflateRawSync({ ${name} })`, "it takes maxOutputLength");
  }
  if (!(buffer instanceof ArrayBuffer) && !ArrayBuffer.isView(buffer)) {
    throw invalidType("buffer", "an instance of Buffer, TypedArray, DataView, or ArrayBuffer", buffer);
  }
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : bytesOf(buffer);
  return inflateBounded(bytes, options?.maxOutputLength ?? NaN);
}

/**
 * A raw DEFLATE stream as Node's createDeflateRaw() and createInflateRaw() give it: a Transform that takes bytes and
 * gives the other form. Each written chunk goes to fflate a slice at a time; what comes out is pushed in pieces of about
 * OUTPUT_CHUNK_BYTES, and while the readable side is full the stream waits for a reader before the next slice.
 */
class RawDeflateStream extends Transform {
  readonly #inflating: boolean;
  readonly #engine: Deflate | Inflate;
  #output: Uint8Array[] = [];
  #outputBytes = 0;
  #readInput = false;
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

  _read(size: number): void {
    const resume = this.#resume;
    this.#resume = null;
    if (resume) resume();
    else super._read(size);
  }

  _destroy(error: Error | null, callback: (error?: Error | null) => void): void {
    const resume = this.#resume;
    this.#resume = null;
    this.#output = [];
    resume?.();
    callback(error);
  }

  #feed(input: Uint8Array, final: boolean, callback: TransformCallback) {
    const slice = this.#inflating ? INFLATE_SLICE_BYTES : DEFLATE_SLICE_BYTES;
    if (input.length > 0) this.#readInput = true;
    let at = 0;
    const step = () => {
      try {
        for (;;) {
          if (this.destroyed) return callback();
          // fflate takes an empty raw stream as no data; Node, as a stream cut short.
          if (final && this.#inflating && !this.#readInput) throw endOfData();
          const end = Math.min(input.length, at + slice);
          const last = end >= input.length;
          this.#engine.push(input.subarray(at, end), final && last);
          at = end;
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
    step();
  }

  /** Pushes what came out once there is a chunk of it, or all of it when `all`; false when the reader is full. */
  #pushOutput(all: boolean): boolean {
    if (this.#outputBytes === 0 || (!all && this.#outputBytes < OUTPUT_CHUNK_BYTES)) return true;
    const output = this.#output;
    const bytes = output.length === 1 ? output[0]! : Buffer.concat(output, this.#outputBytes);
    this.#output = [];
    this.#outputBytes = 0;
    return this.push(Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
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
