// The server's one SHA-256. Every caller hashes through this file, so the later choice between Node's synchronous
// hash and Web Crypto's asynchronous one is made here. A string is hashed as its UTF-8 bytes.
import { createHash } from "node:crypto";

/** The digest as 64 lowercase hexadecimal characters. */
export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

/** The digest as 43 base64url characters, without padding. */
export function sha256Base64Url(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("base64url");
}

/** The digest as its 32 bytes. */
export function sha256Bytes(input: string | Uint8Array): Buffer {
  return createHash("sha256").update(input).digest();
}
