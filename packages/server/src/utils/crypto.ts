import { logger } from "../lib/logger.js";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { join } from "../platform/host-path.js";
import { DATA_DIR } from "./data-dir.js";
import { getEncryptionKeyOverride } from "../config/runtime-config.js";
import { readKeyFile, restrictKeyFile, saveNewKeyFile } from "../platform/encryption-key-file.js";
import { makeFolderSync } from "../platform/files.js";

const ALGORITHM = "aes-256-gcm";
const REQUIRED_KEY_BYTES = 32; // AES-256 requires a 32-byte key.

let cachedKey: Buffer | null = null;

/**
 * Decode a hex-encoded encryption key, returning it only if it is exactly 32 bytes.
 *
 * `Buffer.from(value, "hex")` is dangerously lenient — it silently stops at the first
 * non-hex character and drops a trailing nibble on odd-length input, yielding a
 * wrong-length buffer instead of throwing. Feeding that to AES-256-GCM then throws a
 * cryptic `Invalid key length` deep inside cipher creation. Validate up front instead.
 */
function decodeEncryptionKey(value: string): Buffer | null {
  const hex = value.trim().toLowerCase();
  if (hex.length !== REQUIRED_KEY_BYTES * 2 || !/^[0-9a-f]+$/.test(hex)) return null;
  const buf = Buffer.from(hex, "hex");
  return buf.length === REQUIRED_KEY_BYTES ? buf : null;
}

/**
 * Resolve the encryption key with the following priority:
 *  1. ENCRYPTION_KEY env var  (explicit override)
 *  2. Auto-generated key persisted in <DATA_DIR>/.encryption-key
 *
 * If no key exists anywhere, one is generated and saved automatically
 * so updates never break existing installs.
 */
function getEncryptionKey(): Buffer {
  if (cachedKey) return cachedKey;

  // 1. Env var takes priority
  const envKey = getEncryptionKeyOverride();
  if (envKey) {
    const decoded = decodeEncryptionKey(envKey);
    if (!decoded) {
      throw new Error(
        "ENCRYPTION_KEY is invalid — it must be exactly 64 hexadecimal characters (32 bytes). Generate one with `openssl rand -hex 32`.",
      );
    }
    cachedKey = decoded;
    return cachedKey;
  }

  // 2. Check for persisted key in data dir
  const keyPath = join(DATA_DIR, ".encryption-key");
  const stored = readKeyFile(keyPath);
  if (stored) {
    const decoded = decodeEncryptionKey(stored);
    if (!decoded) {
      throw new Error(
        `Encryption key file at ${keyPath} is corrupt (expected 64 hexadecimal characters). ` +
          `Restore it from a backup, or delete it to generate a new key — existing saved API keys will then need to be re-entered.`,
      );
    }
    cachedKey = decoded;
    restrictKeyFile(keyPath);
    return cachedKey;
  }

  // 3. Auto-generate and persist a new key
  const newKey = randomBytes(32);
  makeFolderSync(DATA_DIR);
  // Another start saved a key after the check above: use that one.
  if (!saveNewKeyFile(keyPath, newKey.toString("hex") + "\n")) return getEncryptionKey();
  restrictKeyFile(keyPath);
  logger.info("[CRYPTO] No ENCRYPTION_KEY found — generated and saved to %s", keyPath);
  cachedKey = newKey;
  return cachedKey;
}

/** A server-only key for `purpose`, derived from the persisted encryption key so it survives restarts. */
export function deriveServerKey(purpose: string): Buffer {
  return createHmac("sha256", getEncryptionKey()).update(purpose, "utf8").digest();
}

/** Encrypt a plaintext API key. Returns "iv:encrypted:authTag" in hex. */
export function encryptApiKey(plaintext: string): string {
  if (!plaintext) return "";
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return `${iv.toString("hex")}:${encrypted}:${authTag}`;
}

export function decryptApiKey(encrypted: string): string {
  if (!encrypted) return "";
  const key = getEncryptionKey();
  const [ivHex, encHex, authTagHex] = encrypted.split(":");
  if (!ivHex || !encHex || !authTagHex) return "";
  try {
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  } catch {
    // Key was encrypted with a different encryption key that no longer exists
    logger.warn("[CRYPTO] Failed to decrypt API key — encryption key may have changed. Please re-enter the API key.");
    return "";
  }
}

/**
 * An API key or token without the line breaks a paste brought along (a key wrapped over two lines in an email) and the
 * spaces around it. A request header cannot carry a line break, and no key needs one: Google Cloud's service account
 * key is a JSON file, where a line break between two values means nothing.
 */
export function cleanApiKey(value: string): string {
  return value.replace(/[\r\n]/gu, "").trim();
}

/** What a person saves for a connection or its account, its key and management token clean. */
export function withCleanKeys<T extends { apiKey?: string; managementToken?: string }>(input: T): T {
  return {
    ...input,
    ...(input.apiKey && { apiKey: cleanApiKey(input.apiKey) }),
    ...(input.managementToken && { managementToken: cleanApiKey(input.managementToken) }),
  };
}

/** The saved key or token of a connection or its account. One saved before keys were cleaned on save is cleaned here. */
export function decryptConnectionKey(encrypted: string): string {
  return cleanApiKey(decryptApiKey(encrypted));
}
