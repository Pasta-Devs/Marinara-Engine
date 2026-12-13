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

export function isAllowedImageBuffer(buffer: Buffer, _expectedExt?: string): { ext: string; mimeType: string } | null {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { ext: "png", mimeType: "image/png" };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", mimeType: "image/jpeg" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mimeType: "image/webp" };
  }
  if (buffer.length >= 6) {
    const sig = buffer.subarray(0, 6).toString("ascii");
    if (sig === "GIF87a" || sig === "GIF89a") return { ext: "gif", mimeType: "image/gif" };
  }
  if (buffer.length >= 16 && buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const boxSize = buffer.readUInt32BE(0);
    const brandEnd = Math.min(buffer.length, boxSize > 0 ? boxSize : buffer.length);
    const acceptedBrands = new Set(["avif", "avis"]);
    if (acceptedBrands.has(buffer.subarray(8, 12).toString("ascii"))) {
      return { ext: "avif", mimeType: "image/avif" };
    }
    for (let offset = 16; offset + 4 <= brandEnd; offset += 4) {
      if (acceptedBrands.has(buffer.subarray(offset, offset + 4).toString("ascii"))) {
        return { ext: "avif", mimeType: "image/avif" };
      }
    }
  }
  return null;
}

export function extensionFromImageMime(mimeType: string): string {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/gif") return "gif";
  if (mimeType === "image/avif") return "avif";
  return "png";
}

export function resolveValidatedImage(buf: Buffer): { mimeType: string } | null {
  const imageInfo = isAllowedImageBuffer(buf);
  if (!imageInfo) return null;
  return { mimeType: imageInfo.mimeType };
}
