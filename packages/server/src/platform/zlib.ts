// Native CRC-32, bounded inflates and raw DEFLATE for PNG and ZIP data (#10605).
import zlib from "node:zlib";

/**
 * Node's zlib.crc32 (native, Node 22.2+), many times faster than a table loop on big backups; undefined on older Node.
 * It takes and returns finished values, not the running state.
 */
export const nativeCrc32 = (zlib as { crc32?: (data: Uint8Array, value?: number) => number }).crc32;

/** The zlib stream `data` inflated. Throws when it is malformed or inflates past `maxOutputLength` bytes. */
export function inflateZlibSync(data: Uint8Array, maxOutputLength: number): Buffer {
  return zlib.inflateSync(data, { maxOutputLength });
}

/**
 * The raw DEFLATE stream `data` (a ZIP entry) inflated. Throws when it is malformed or inflates past `maxOutputLength`
 * bytes.
 */
export function inflateRawSync(data: Uint8Array, maxOutputLength: number): Buffer {
  return zlib.inflateRawSync(data, { maxOutputLength });
}

/** ZIP entries use raw DEFLATE without a zlib wrapper. */
export function deflateRawSync(data: Uint8Array): Buffer {
  const bytes = zlib.deflateRawSync(data);
  // A tiny result can hold on to the full zlib output chunk for each file until the ZIP is complete.
  return bytes.length < bytes.buffer.byteLength / 2 ? Buffer.from(bytes) : bytes;
}
