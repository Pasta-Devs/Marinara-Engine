// zlib for logic that reads PNG chunks and computes CRC-32 (#10605): Node's native CRC-32 and a bounded inflate.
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
