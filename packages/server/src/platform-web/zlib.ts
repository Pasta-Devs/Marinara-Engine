// platform/zlib.ts for the phone build (#11270). A web view's CompressionStream only answers later, and every caller
// here needs the bytes at once, so DEFLATE comes from fflate, a small pure-JavaScript zlib, synchronous like Node's.
// What either side writes, the other reads. There is no native CRC-32, so utils/crc32.ts uses its table, as it does on
// a Node older than 22.2.
// ponytail: zlib data's checksum is read from its last four bytes, as fflate reads it, so bytes after the checksum fail
// where Node ignores them (a PNG text chunk padded after its data loses its text), and a stored block whose length
// check is damaged inflates instead of failing. Each caller hands over one PNG chunk or ZIP entry and checks the size
// of what comes out, the ZIP reader its CRC-32 too. Upgrade path: a decoder that reports where the stream ended.
import { deflateSync, Inflate } from "fflate";
import type * as Platform from "../platform/zlib.js";
import { inflateEnded } from "./inflate-end.js";
import { outOfRange } from "./out-of-range.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./zlib.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const nativeCrc32: typeof Platform.nativeCrc32 = undefined;

const failure = (Kind: ErrorConstructor, code: string, message: string) => Object.assign(new Kind(message), { code });
const endOfData = () => failure(Error, "Z_BUF_ERROR", "unexpected end of file");
const bufferOf = (bytes: Uint8Array) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

// The input is fed in slices, so one slice inflates to at most about 16 MiB (DEFLATE's limit is 1,032 to 1) before the
// output limit is checked, and an archive bomb stops there instead of filling memory.
const SLICE_BYTES = 16 * 1024;

/** Node's check of the limit: NaN means Node's own limit, anything else a finite number of bytes from 1 up. */
function checkLimit(maxOutputLength: number): number {
  const name = "options.maxOutputLength";
  if (Number.isNaN(maxOutputLength)) return Number.MAX_SAFE_INTEGER;
  if (!Number.isFinite(maxOutputLength)) throw outOfRange(name, "a finite number", maxOutputLength);
  if (maxOutputLength < 1 || maxOutputLength > Number.MAX_SAFE_INTEGER) {
    throw outOfRange(name, `>= 1 and <= ${Number.MAX_SAFE_INTEGER}`, maxOutputLength);
  }
  return maxOutputLength;
}

/** Raw DEFLATE `data` inflated, throwing as Node does when it is damaged or inflates past `maxOutputLength` bytes. */
function inflateBounded(data: Uint8Array, maxOutputLength: number): Buffer {
  if (data.length === 0) throw endOfData();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const inflater = new Inflate((chunk) => {
    total += chunk.length;
    if (total > maxOutputLength) throw new RangeError("too large");
    chunks.push(chunk);
  });
  try {
    // The last slice is never empty, so a stream that has not ended fails on it. What follows the end of the data is
    // ignored, as Node ignores it, and is not pushed: fflate would keep it all and copy it again at every push.
    for (let at = 0; at < data.length && !inflateEnded(inflater); at += SLICE_BYTES) {
      inflater.push(data.subarray(at, at + SLICE_BYTES), at + SLICE_BYTES >= data.length);
    }
  } catch (error) {
    if (total > maxOutputLength) {
      throw failure(RangeError, "ERR_BUFFER_TOO_LARGE", `Cannot create a Buffer larger than ${maxOutputLength} bytes`);
    }
    // fflate's code 0 is its "unexpected EOF"; the rest are damaged data.
    if ((error as { code?: unknown }).code === 0) throw endOfData();
    throw failure(Error, "Z_DATA_ERROR", (error as Error).message);
  }
  return Buffer.concat(chunks, total);
}

export const inflateRawSync: typeof Platform.inflateRawSync = (data, maxOutputLength) =>
  inflateBounded(data, checkLimit(maxOutputLength));

/** Adler-32, zlib's checksum, summed in runs short enough that the totals stay exact. */
function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let at = 0; at < bytes.length;) {
    const end = Math.min(bytes.length, at + 5552);
    for (; at < end; at += 1) {
      a += bytes[at]!;
      b += a;
    }
    a %= 65521;
    b %= 65521;
  }
  return (b * 65536 + a) >>> 0;
}

export const inflateZlibSync: typeof Platform.inflateZlibSync = (data, maxOutputLength) => {
  // A two-byte header, the DEFLATE stream and a four-byte Adler-32 of the output, read as Node reads them.
  const limit = checkLimit(maxOutputLength);
  if (data.length < 2) throw endOfData();
  const [method, flags] = [data[0]!, data[1]!];
  if ((method & 15) !== 8 || method >> 4 > 7 || (method * 256 + flags) % 31 !== 0) {
    throw failure(Error, "Z_DATA_ERROR", "incorrect header check");
  }
  if (flags & 32) throw failure(Error, "Z_NEED_DICT", "Missing dictionary");
  if (data.length < 6) throw endOfData();
  const output = inflateBounded(data.subarray(2, data.length - 4), limit);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint32(data.length - 4) !== adler32(output)) {
    throw failure(Error, "Z_DATA_ERROR", "incorrect data check");
  }
  return output;
};

/** ZIP entries use raw DEFLATE without a zlib wrapper, at Node's default level. */
export const deflateRawSync: typeof Platform.deflateRawSync = (data) => bufferOf(deflateSync(data, { level: 6 }));
