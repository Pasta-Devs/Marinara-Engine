// The encryption of saved API keys and other secrets (utils/crypto.ts), and the key that opens them. A computer keeps
// that key in the data folder (.encryption-key) unless ENCRYPTION_KEY names one. The Android app runs this file too. On
// the iPhone the app does both (platform-web/secret-cipher.ts).
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { getEncryptionKeyOverride } from "../config/runtime-config.js";
import { logger } from "../lib/logger.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { readKeyFile, restrictKeyFile, saveNewKeyFile } from "./encryption-key-file.js";
import { makeFolderSync } from "./files.js";
import { join } from "./host-path.js";

const ALGORITHM = "aes-256-gcm";
const REQUIRED_KEY_BYTES = 32; // AES-256 requires a 32-byte key.

let cachedKey: Buffer | null = null;

/**
 * Whether the key can be missing though the data is there: on the iPhone, whose keychain keeps it apart from the data
 * folder. Here the key file is in that folder.
 */
export const keyStaysBehind = (): boolean => false;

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

/** Encrypts a text. Returns "iv:encrypted:authTag" in hex. */
export function sealSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return `${iv.toString("hex")}:${encrypted}:${authTag}`;
}

/** The text sealSecret() encrypted, or null when the key does not open it. */
export function openSecret(sealed: string): string | null {
  const key = getEncryptionKey();
  const [ivHex, encHex, authTagHex] = sealed.split(":");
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
    return null;
  }
}
