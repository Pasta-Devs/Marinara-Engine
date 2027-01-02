// The names of shard files: a shard key becomes a file name and back. The encoder hashes long or reserved names with
// SHA-256 and reads bytes through Buffer, so it sits with the host code; db/file-table-store.ts tracks which files a
// chat's rows came from by these names, and platform/file-table-disk.ts reads and writes them.
import { sha256Hex } from "../utils/sha256.js";
import { UNASSIGNED_SHARD_KEY, WINDOWS_RESERVED_BASENAMES } from "../db/file-table-rows.js";

/**
 * Encodes an ownership key into a safe filename component. This is a
 * SECURITY boundary, not cosmetics: profile import accepts arbitrary ids, so
 * a crafted id must never become a path escape. Every byte outside
 * [a-z0-9-] is percent-encoded — UPPERCASE INCLUDED, because NTFS and APFS
 * are case-insensitive and two ids differing only in case must never share a
 * file; overlong or Windows-reserved results fall back to a hash form.
 * Filenames are containers only — rows carry their own keys — so the encoding
 * never needs decoding.
 */
export function encodeShardKey(rawKey: string): string {
  if (!rawKey) return UNASSIGNED_SHARD_KEY;
  // Most keys need no encoding, and a grouped table is sorted by these names at every load.
  if (/^[a-z0-9-]{1,120}$/.test(rawKey) && !WINDOWS_RESERVED_BASENAMES.has(rawKey.toUpperCase())) return rawKey;
  let encoded = "";
  for (const byte of Buffer.from(rawKey, "utf8")) {
    const char = String.fromCharCode(byte);
    encoded += /[a-z0-9-]/.test(char) ? char : `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
  }
  const upper = encoded.toUpperCase();
  if (encoded.length > 120 || WINDOWS_RESERVED_BASENAMES.has(upper) || encoded.endsWith(".") || encoded.endsWith(" ")) {
    return `%h${sha256Hex(rawKey).slice(0, 32)}`;
  }
  return encoded;
}

/**
 * Best-effort inverse of encodeShardKey, to name the chat of a shard file found
 * on disk (#5613); loading never needs it, since rows carry their own keys.
 * Returns null for anything the percent form cannot round-trip: the `%h` hash
 * fallback, and any name outside the encoder's output grammar. Note the
 * deliberate ambiguity of the UNASSIGNED shard: both the empty key and a
 * literal "orphaned-rows" id encode to the same filename, and this returns the
 * literal.
 */
export function decodeShardKey(encoded: string): string | null {
  if (!encoded || encoded.startsWith("%h")) return null;
  const bytes: number[] = [];
  for (let i = 0; i < encoded.length;) {
    const char = encoded[i]!;
    if (char === "%") {
      const hex = encoded.slice(i + 1, i + 3);
      if (!/^[0-9A-F]{2}$/.test(hex)) return null;
      bytes.push(Number.parseInt(hex, 16));
      i += 3;
    } else {
      if (!/[a-z0-9-]/.test(char)) return null;
      bytes.push(char.charCodeAt(0));
      i += 1;
    }
  }
  return Buffer.from(bytes).toString("utf8");
}
