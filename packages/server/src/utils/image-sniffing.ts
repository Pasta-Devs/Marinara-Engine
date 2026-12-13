import { base64ToBytes } from "@marinara-engine/shared";

const IMAGE_DATA_URL_MIME_RE = /^image\/(?:png|jpe?g|webp|gif|avif|bmp)$/;

/**
 * A `data:` URL's image type and encoded body, or null when it is not one. The header is sliced, never matched over
 * the whole URL: V8's regexp interpreter recurses once per subject character, so a multi-megabyte inline image
 * exhausted the stack with "Maximum call stack size exceeded" in a server that had stopped tiering the pattern up
 * (#9060).
 */
export function parseImageDataUrl(value: string): { mimeType: string; encoded: string } | null {
  const trimmed = value.trim();
  const separator = trimmed.indexOf(",");
  if (separator < 0 || trimmed.slice(0, "data:".length).toLowerCase() !== "data:") return null;
  const header = trimmed.slice("data:".length, separator);
  if (!header.toLowerCase().endsWith(";base64")) return null;
  const mimeType = header.slice(0, -";base64".length).toLowerCase();
  if (!IMAGE_DATA_URL_MIME_RE.test(mimeType)) return null;
  const encoded = trimmed.slice(separator + 1);
  // No body is not an image, as the `([\s\S]+)` each parser used before required.
  return encoded ? { mimeType: mimeType.replace("image/jpg", "image/jpeg"), encoded } : null;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** True when `bytes` start with the 8-byte PNG signature. */
export function hasPngSignature(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && PNG_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

export function isAllowedImageBuffer(
  buffer: Uint8Array,
  _expectedExt?: string,
): { ext: string; mimeType: string } | null {
  if (hasPngSignature(buffer)) {
    return { ext: "png", mimeType: "image/png" };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", mimeType: "image/jpeg" };
  }
  if (
    buffer.length >= 12 &&
    String.fromCharCode(...buffer.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...buffer.subarray(8, 12)) === "WEBP"
  ) {
    return { ext: "webp", mimeType: "image/webp" };
  }
  if (buffer.length >= 6) {
    const sig = String.fromCharCode(...buffer.subarray(0, 6));
    if (sig === "GIF87a" || sig === "GIF89a") return { ext: "gif", mimeType: "image/gif" };
  }
  if (buffer.length >= 16 && String.fromCharCode(...buffer.subarray(4, 8)) === "ftyp") {
    const boxSize = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength).getUint32(0);
    const brandEnd = Math.min(buffer.length, boxSize > 0 ? boxSize : buffer.length);
    const acceptedBrands = new Set(["avif", "avis"]);
    if (acceptedBrands.has(String.fromCharCode(...buffer.subarray(8, 12)))) {
      return { ext: "avif", mimeType: "image/avif" };
    }
    for (let offset = 16; offset + 4 <= brandEnd; offset += 4) {
      if (acceptedBrands.has(String.fromCharCode(...buffer.subarray(offset, offset + 4)))) {
        return { ext: "avif", mimeType: "image/avif" };
      }
    }
  }
  return null;
}

/**
 * An uploaded image's bytes and the extension its `data:image/...;base64,` header names, "png" when it has none. Unlike
 * parseImageDataUrl it accepts any image subtype and reads anything without that header as bare base64: the caller
 * checks the bytes with isAllowedImageBuffer.
 */
export function parseImageUpload(image: string): { buffer: Uint8Array; hintedExt: string } {
  let base64 = image;
  let hintedExt = "png";
  if (base64.startsWith("data:")) {
    const match = base64.match(/^data:image\/([\w.+-]+);base64,/i);
    if (match?.[1]) {
      hintedExt = match[1].replace("+xml", "");
      base64 = base64.slice(base64.indexOf(",") + 1);
    }
  }
  return { buffer: base64ToBytes(base64), hintedExt };
}

export function extensionFromImageMime(mimeType: string): string {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/gif") return "gif";
  if (mimeType === "image/avif") return "avif";
  return "png";
}

export function resolveValidatedImage(buf: Uint8Array): { mimeType: string } | null {
  const imageInfo = isAllowedImageBuffer(buf);
  if (!imageInfo) return null;
  return { mimeType: imageInfo.mimeType };
}
