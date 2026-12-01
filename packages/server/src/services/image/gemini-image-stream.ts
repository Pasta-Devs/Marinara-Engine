import { open, type FileHandle } from "node:fs/promises";
import { MAX_FILE_IMAGE_BYTES } from "./generated-image-files.js";

export const MAX_GEMINI_IMAGE_RESPONSE_BYTES = 128 * 1024 * 1024;
const MAX_JSON_METADATA = 1024 * 1024;
const MAX_INLINE_PARTS = 16;

type GeminiImageResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        thought?: boolean;
        inlineData?: { data?: string; mimeType?: string; mime_type?: string };
        inline_data?: { data?: string; mimeType?: string; mime_type?: string };
      }>;
    };
  }>;
};

export function findGeminiImageData(
  response: GeminiImageResponse | null,
  hasData: (data: string) => boolean = Boolean,
): string | undefined {
  for (const candidate of response?.candidates ?? []) {
    for (const part of candidate?.content?.parts ?? []) {
      const image = part?.inlineData ?? part?.inline_data;
      const mime = image?.mimeType ?? image?.mime_type;
      if (!part?.thought && typeof image?.data === "string" && typeof mime === "string" && mime.startsWith("image/")) {
        if (hasData(image.data)) return image.data;
      }
    }
  }
}

/** Decode complete quartets as they arrive, leaving any padding for the end of the JSON string. */
function base64File(file: FileHandle, accountBytes: (count: number) => void) {
  let tail = "";
  return async (value: string, final = false) => {
    const data = tail + value;
    const padding = data.indexOf("=");
    const end = padding === -1 ? data.length : padding;
    if (/[^a-zA-Z0-9+/]/.test(data.slice(0, end)) || (padding !== -1 && !/^={1,2}$/.test(data.slice(padding)))) {
      throw new Error("Invalid base64 in Gemini image response");
    }
    const complete = Math.floor(end / 4) * 4;
    tail = data.slice(complete);
    let remainder: Buffer | undefined;
    if (final && tail) {
      remainder = Buffer.from(tail, "base64");
      const canonical = remainder.toString("base64");
      if (!canonical || (tail.includes("=") ? canonical !== tail : canonical.replace(/=+$/, "") !== tail)) {
        throw new Error("Invalid base64 padding in Gemini image response");
      }
    }
    const block = Buffer.from(data.slice(0, complete), "base64");
    accountBytes(block.length + (remainder?.length ?? 0));
    if (block.length) await file.writeFile(block);
    if (remainder?.length) await file.writeFile(remainder);
  };
}

/**
 * Spool inlineData strings into separate files, leaving references in bounded JSON metadata.
 * Parsing the remaining document lets field order, thought parts and multiple candidates work
 * the same way as the buffered adapter, and rejects a truncated or invalid enclosing response.
 */
export async function streamGeminiImage(
  body: ReadableStream<Uint8Array>,
  stagePath: () => string,
  signal: AbortSignal,
): Promise<string> {
  const paths = new Map<string, string>();
  const inlineObjects: boolean[] = [];
  const utf8 = new TextDecoder("utf-8", { fatal: true });
  const specialInBase64 = /["\\]/g;
  let metadata = "";
  let decodedBytes = 0;
  let partStart = 0;
  let currentToken = "";
  let parts = 0;
  let file: FileHandle | undefined;
  let writeBase64: ReturnType<typeof base64File> | undefined;
  let base64Escape = "";
  let lastString = "";
  let property = "";
  let stringOffset = -1;
  let escaped = false;
  const append = (segment: string) => {
    if (metadata.length + segment.length > MAX_JSON_METADATA)
      throw new Error("Gemini image response metadata is too large");
    metadata += segment;
  };
  const accountBytes = (count: number) => {
    decodedBytes += count;
    if (decodedBytes > MAX_FILE_IMAGE_BYTES)
      throw new Error("Gemini image response exceeds the decoded image size limit");
  };

  const scan = async (chunk: string) => {
    let copyFrom = 0;
    let encoded = "";
    for (let index = 0; index < chunk.length;) {
      const char = chunk[index]!;
      if (writeBase64) {
        if (base64Escape) {
          base64Escape += char;
          index++;
          if (base64Escape.length === 2 && char === "u") continue;
          if (base64Escape.startsWith("\\u") && base64Escape.length < 6) continue;
          encoded += JSON.parse(`"${base64Escape}"`) as string;
          base64Escape = "";
          continue;
        }
        specialInBase64.lastIndex = index;
        const next = specialInBase64.exec(chunk);
        encoded += chunk.slice(index, next?.index);
        index = next ? next.index + 1 : chunk.length;
        if (!next) continue;
        if (next[0] === "\\") {
          base64Escape = "\\";
          continue;
        }
        await writeBase64(encoded, true);
        if (decodedBytes === partStart) paths.delete(currentToken);
        await file!.close();
        file = undefined;
        writeBase64 = undefined;
        encoded = "";
        copyFrom = index;
        continue;
      }

      if (stringOffset !== -1) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') {
          lastString = "";
          const end = metadata.length + index - copyFrom + 1;
          if (end - stringOffset <= 80) {
            const raw =
              metadata.slice(stringOffset) +
              chunk.slice(copyFrom + Math.max(0, stringOffset - metadata.length), index + 1);
            lastString = JSON.parse(raw) as string;
          }
          stringOffset = -1;
        }
      } else if (char === '"') {
        if (property === "data" && inlineObjects.at(-1)) {
          if (parts >= MAX_INLINE_PARTS) throw new Error("Too many inline parts in Gemini image response");
          append(chunk.slice(copyFrom, index));
          currentToken = String(parts++);
          partStart = decodedBytes;
          const path = stagePath();
          paths.set(currentToken, path);
          append(JSON.stringify(currentToken));
          file = await open(path, "wx");
          writeBase64 = base64File(file, accountBytes);
        } else {
          stringOffset = metadata.length + index - copyFrom;
        }
        property = "";
      } else if (char === ":") {
        property = lastString;
      } else if (char === "{" || char === "[") {
        if (inlineObjects.length >= 64) throw new Error("Gemini image response is nested too deeply");
        inlineObjects.push(char === "{" && (property === "inlineData" || property === "inline_data"));
        property = "";
      } else if (char === "}" || char === "]") {
        inlineObjects.pop();
        property = "";
      } else if (char !== " " && char !== "\t" && char !== "\r" && char !== "\n") {
        property = "";
      }
      index++;
    }
    if (writeBase64) await writeBase64(encoded);
    else append(chunk.slice(copyFrom));
  };

  const reader = body.getReader();
  const onAbort = () => void reader.cancel(signal.reason).catch(() => undefined);
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      await scan(utf8.decode(value, { stream: true }));
    }
    signal.throwIfAborted();
    await scan(utf8.decode());
    if (writeBase64) throw new Error("Incomplete inline image in Gemini response");
    const result = JSON.parse(metadata) as GeminiImageResponse | null;
    const path = paths.get(findGeminiImageData(result, (token) => paths.has(token)) ?? "");
    if (!path) throw new Error("No image data in Gemini response");
    return path;
  } finally {
    signal.removeEventListener("abort", onAbort);
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
    await file?.close();
  }
}
