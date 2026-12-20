// UTF-8 lengths and base64 on plain byte arrays, so code that only measures text or converts base64 does not need
// Node's Buffer (#10605): phones are planned to run the shared core without Node. Each helper gives what the Buffer
// call it replaces gives. Where Buffer exists (the Node server) the helper hands the work to it, which is much faster
// on large media; elsewhere a plain implementation runs. scripts/regressions/server/shared-route-helpers.regression.ts
// compares both paths with Buffer.

/** The part of Node's Buffer these helpers call. */
interface NodeBuffer {
  byteLength(text: string, encoding: "utf8"): number;
  from(text: string, encoding: "base64"): Uint8Array<ArrayBuffer>;
  from(
    data: ArrayBufferLike,
    byteOffset: number,
    length: number,
  ): { toString(encoding: "base64" | "base64url"): string };
}

// Read on every call, not once, so the regression can hide Buffer to run the plain path.
function nodeBuffer(): NodeBuffer | undefined {
  return (globalThis as { Buffer?: NodeBuffer }).Buffer;
}

/** The bytes of `text` in UTF-8, as `Buffer.byteLength(text)` counts them: a surrogate without its pair counts as the
 *  3 bytes of the U+FFFD that replaces it. */
export function utf8ByteLength(text: string): number {
  const buffer = nodeBuffer();
  if (buffer) return buffer.byteLength(text, "utf8");
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code < 0xdc00 && (text.charCodeAt(index + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      index += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** What `Buffer.byteLength(text, "base64")` returns: 3 bytes for every 4 characters after up to two trailing "=" are
 *  dropped. Whitespace and other characters count too, so for such text it is an upper bound, not the decoded size. */
export function base64ByteLength(text: string): number {
  let length = text.length;
  if (text.charCodeAt(length - 1) === 0x3d) length -= 1;
  if (length > 1 && text.charCodeAt(length - 1) === 0x3d) length -= 1;
  return (length * 3) >>> 2;
}

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

// Writes the characters as bytes and decodes them once: adding to a string four characters at a time is several times
// slower on large media.
function encode(bytes: Uint8Array, alphabet: string, pad: boolean): string {
  const rest = bytes.length % 3;
  const out = new Uint8Array(Math.floor(bytes.length / 3) * 4 + (rest === 0 ? 0 : pad ? 4 : rest + 1));
  let at = 0;
  let length = 0;
  for (; at + 2 < bytes.length; at += 3) {
    const triple = (bytes[at]! << 16) | (bytes[at + 1]! << 8) | bytes[at + 2]!;
    out[length++] = alphabet.charCodeAt(triple >> 18);
    out[length++] = alphabet.charCodeAt((triple >> 12) & 63);
    out[length++] = alphabet.charCodeAt((triple >> 6) & 63);
    out[length++] = alphabet.charCodeAt(triple & 63);
  }
  if (rest) {
    const triple = (bytes[at]! << 16) | (rest === 2 ? bytes[at + 1]! << 8 : 0);
    out[length++] = alphabet.charCodeAt(triple >> 18);
    out[length++] = alphabet.charCodeAt((triple >> 12) & 63);
    if (rest === 2) out[length++] = alphabet.charCodeAt((triple >> 6) & 63);
    while (length < out.length) out[length++] = 0x3d; // "=", only when padding
  }
  return new TextDecoder().decode(out);
}

/** `bytes` as base64 with "=" padding, as `Buffer#toString("base64")` writes it. */
export function bytesToBase64(bytes: Uint8Array): string {
  const buffer = nodeBuffer();
  if (buffer) return buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  return encode(bytes, BASE64, true);
}

/** `bytes` as base64url without padding, as `Buffer#toString("base64url")` writes it. */
export function bytesToBase64Url(bytes: Uint8Array): string {
  const buffer = nodeBuffer();
  if (buffer) return buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64url");
  return encode(bytes, BASE64_URL, false);
}

// Each character's value in either alphabet, -1 for anything else.
const DECODE = new Int8Array(256).fill(-1);
for (let index = 0; index < 64; index += 1) {
  DECODE[BASE64.charCodeAt(index)] = index;
  DECODE[BASE64_URL.charCodeAt(index)] = index;
}

/** Decodes base64 or base64url as leniently as `Buffer.from(text, "base64")`: whitespace and characters outside both
 *  alphabets are skipped, padding may be missing, and decoding stops at the first "=". A UTF-16 unit above 0xFF is
 *  skipped too, as Buffer skips it from Node 24.24; older Node read it by its low byte, so "ŁŁ" (U+0141) read as "AA". */
export function base64ToBytes(text: string): Uint8Array<ArrayBuffer> {
  const buffer = nodeBuffer();
  if (buffer) return buffer.from(text, "base64");
  const out = new Uint8Array(base64ByteLength(text));
  let length = 0;
  let group = 0;
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 0x3d) break;
    const value = code > 0xff ? -1 : DECODE[code]!;
    if (value < 0) continue;
    group = (group << 6) | value;
    count += 1;
    if (count === 4) {
      out[length++] = group >> 16;
      out[length++] = (group >> 8) & 0xff;
      out[length++] = group & 0xff;
      group = 0;
      count = 0;
    }
  }
  if (count === 2) out[length++] = group >> 4;
  else if (count === 3) {
    out[length++] = group >> 10;
    out[length++] = (group >> 2) & 0xff;
  }
  return length === out.length ? out : out.slice(0, length);
}
