import { logger } from "../lib/logger.js";
import { keyStaysBehind, openSecret, sealSecret } from "../platform/secret-cipher.js";

export { deriveServerKey } from "../platform/secret-cipher.js";

/** Encrypt a plaintext API key. Returns "iv:encrypted:authTag" in hex. */
export function encryptApiKey(plaintext: string): string {
  return plaintext ? sealSecret(plaintext) : "";
}

/** A saved API key, or "" for one that the key does not open. */
export function decryptApiKey(encrypted: string): string {
  if (!encrypted) return "";
  const opened = openSecret(encrypted);
  // Key was encrypted with a different encryption key that no longer exists
  if (opened === null) {
    logger.warn("[CRYPTO] Failed to decrypt API key — encryption key may have changed. Please re-enter the API key.");
  }
  return opened ?? "";
}

/**
 * Whether this device cannot read a key that was saved, so the person has to enter it again. `opened` is what
 * decryptApiKey() gave for it, which logs a key that does not open. Only an iPhone says so, where the key that opens
 * them can stay behind when the data moves (mobile/README.md, "The key to saved API keys").
 */
export function isLostApiKey(encrypted: string, opened: string): boolean {
  return keyStaysBehind() && !!encrypted && !opened;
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
