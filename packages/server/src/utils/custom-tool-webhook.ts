import { escapeRegExp } from "@marinara-engine/shared";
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
const HIDDEN_ADDRESS = "[webhook address]";
/** Path segments that name what the address is for. Any other can be the token, also one that reads like a word. */
const COMMON_SEGMENT = /^(?:(?:web)?hooks?(?:-test)?|services?|rest)$/iu;
/** A service's reply can be long and full of addresses. An error is shown in 500 characters, so this is enough of it. */
const MAX_TEXT_LENGTH = 4_000;
const MAX_ADDRESSES_IN_TEXT = 20;

/** `text` without this address and its parts. One pass, so what it puts in is never searched again. */
function withoutAddressParts(text: string, address: string): string {
  const hidden = new Set([address]);
  const url = parseUrl(address);
  if (url) {
    const { host, hostname, pathname, search, username, password } = url;
    const parts = [host, hostname, `${pathname}${search}`, pathname, search, username, password];
    for (const [, value] of url.searchParams) parts.push(value);
    parts.push(...pathname.split("/").filter((segment) => !COMMON_SEGMENT.test(segment)));
    for (const part of parts) {
      hidden.add(part);
      try {
        hidden.add(decodeURIComponent(part));
      } catch {
        // Not percent-encoded text: the part as it stands is all there is.
      }
    }
  }
  // Longest first, so a part never breaks up the address that holds it. Shorter than four characters is no secret.
  const parts = [...hidden]
    .filter((part) => part.length > 3 && part.length <= text.length)
    .sort((a, b) => b.length - a.length);
  return text.replace(new RegExp([HIDDEN_ADDRESS, ...parts].map(escapeRegExp).join("|"), "g"), HIDDEN_ADDRESS);
}

/**
 * `text` without the webhook's address, whose path or query often is its secret, for the log and the tool's statistics.
 * Refused requests name the whole address, a redirect's included; a failed lookup names the host; and a service can
 * quote its own path, or the token in it, in its reply.
 */
export function withoutWebhookAddress(text: string, webhookUrl: string): string {
  const others = [...new Set(text.match(URL_IN_TEXT) ?? [])].slice(0, MAX_ADDRESSES_IN_TEXT);
  let out = withoutAddressParts(text.replace(URL_IN_TEXT, HIDDEN_ADDRESS), webhookUrl);
  // Cut only now, and between two words, so that no part of an address is left at the end.
  if (out.length > MAX_TEXT_LENGTH) out = out.slice(0, MAX_TEXT_LENGTH).replace(/\S*$/u, "");
  for (const address of others) out = withoutAddressParts(out, address);
  return out;
}
