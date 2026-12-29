import { decryptApiKey, encryptApiKey } from "./crypto.js";
import { parseUrl } from "./parse-url.js";

export const ENCRYPTED_WEBHOOK_PREFIX = "enc:v1:";

export function encryptCustomToolWebhookUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith(ENCRYPTED_WEBHOOK_PREFIX)) return value;
  return `${ENCRYPTED_WEBHOOK_PREFIX}${encryptApiKey(value)}`;
}

export function decryptCustomToolWebhookUrl(value: string | null): string | null {
  if (!value) return null;
  return value.startsWith(ENCRYPTED_WEBHOOK_PREFIX)
    ? decryptApiKey(value.slice(ENCRYPTED_WEBHOOK_PREFIX.length)) || null
    : value;
}

const URL_IN_TEXT = /\bhttps?:\/\/[^\s"'<>]*[^\s"'<>.,:;!?)\]]/giu;
/** A path segment that reads as a word, such as `webhooks`, and not as a token. */
const PLAIN_WORD = /^[a-z_-]{1,15}$/u;

/**
 * `text` without the webhook's address, whose path or query often is its secret, for the log and the tool's statistics.
 * Refused requests name the whole address, a redirect's included; a failed lookup names the host; and a service can
 * quote its own path, or the token in it, in its reply.
 */
export function withoutWebhookAddress(text: string, webhookUrl: string): string {
  const hidden = new Set([webhookUrl]);
  for (const address of [webhookUrl, ...(text.match(URL_IN_TEXT) ?? [])]) {
    hidden.add(address);
    const url = parseUrl(address);
    if (!url) continue;
    const { host, hostname, pathname, search, username, password } = url;
    const parts = [host, hostname, `${pathname}${search}`, pathname, search, username, password];
    for (const [, value] of url.searchParams) parts.push(value);
    parts.push(...pathname.split("/").filter((segment) => !PLAIN_WORD.test(segment)));
    for (const part of parts) {
      hidden.add(part);
      try {
        hidden.add(decodeURIComponent(part));
      } catch {
        // Not percent-encoded text: the part as it stands is all there is.
      }
    }
  }
  let out = text;
  // Longest first, so a part never breaks up the address that holds it. Shorter than four characters is no secret.
  for (const part of [...hidden].filter((part) => part.length > 3).sort((a, b) => b.length - a.length)) {
    out = out.replaceAll(part, "[webhook address]");
  }
  return out;
}
