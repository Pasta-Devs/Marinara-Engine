import type { WikiTruncation } from "./types.js";
import { utf8ByteLength } from "@marinara-engine/shared";

export function truncateUtf8(
  value: string,
  maxBytes: number,
  remedyHint?: string,
): { text: string; truncation?: WikiTruncation } {
  const totalBytes = utf8ByteLength(value);
  if (totalBytes <= maxBytes) return { text: value };

  let returnedBytes = 0;
  let endIndex = 0;
  for (const char of value) {
    const charBytes = utf8ByteLength(char);
    if (returnedBytes + charBytes > maxBytes) break;
    returnedBytes += charBytes;
    endIndex += char.length;
  }

  const text = value.slice(0, endIndex).trimEnd();
  return {
    text,
    truncation: {
      reason: "content_truncated",
      returnedBytes,
      totalBytes,
      remedyHint,
    },
  };
}
