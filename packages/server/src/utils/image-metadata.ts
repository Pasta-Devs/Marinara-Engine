import { readFile } from "node:fs/promises";
import { logger } from "../lib/logger.js";
// sharp can fail to load on Android/Termux (no native prebuild); getSharp then returns null and the
// lightweight header parsing below reads the common formats instead.
import { getSharp } from "./sharp.js";

export interface ImageDimensions {
  width: number;
  height: number;
}

function readUInt24LE(buffer: Buffer, offset: number): number {
  return buffer[offset]! | (buffer[offset + 1]! << 8) | (buffer[offset + 2]! << 16);
}

function readPngDimensions(buffer: Buffer): ImageDimensions | null {
  if (buffer.length < 24) return null;
  if (!buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return null;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

function readGifDimensions(buffer: Buffer): ImageDimensions | null {
  if (buffer.length < 10) return null;
  const header = buffer.subarray(0, 6).toString("ascii");
  if (header !== "GIF87a" && header !== "GIF89a") return null;
  const width = buffer.readUInt16LE(6);
  const height = buffer.readUInt16LE(8);
  return width > 0 && height > 0 ? { width, height } : null;
}

function readJpegDimensions(buffer: Buffer): ImageDimensions | null {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset++;
      continue;
    }
    while (buffer[offset] === 0xff) offset++;
    const marker = buffer[offset++];
    if (marker === undefined || marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > buffer.length) break;
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) break;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && length >= 7) {
      const height = buffer.readUInt16BE(offset + 3);
      const width = buffer.readUInt16BE(offset + 5);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    offset += length;
  }
  return null;
}

function readWebpDimensions(buffer: Buffer, fileSize: number): ImageDimensions | null {
  if (buffer.length < 30) return null;
  if (buffer.subarray(0, 4).toString("ascii") !== "RIFF" || buffer.subarray(8, 12).toString("ascii") !== "WEBP") {
    return null;
  }

  const end = buffer.readUInt32LE(4) + 8;
  if (end > fileSize) return null;
  let dimensions: ImageDimensions | null = null;
  let offset = 12;
  while (offset < end && offset + 8 <= buffer.length) {
    const size = buffer.readUInt32LE(offset + 4);
    const dataOffset = offset + 8;
    offset = dataOffset + size + (size % 2);
    if (offset > end) return null;
    if (dimensions) continue;
    const type = buffer.toString("ascii", dataOffset - 8, dataOffset - 4);
    if (type === "VP8X" && size >= 10 && dataOffset + 10 <= buffer.length) {
      const width = readUInt24LE(buffer, dataOffset + 4) + 1;
      const height = readUInt24LE(buffer, dataOffset + 7) + 1;
      dimensions = { width, height };
    } else if (type === "VP8 " && size >= 10 && dataOffset + 10 <= buffer.length) {
      const width = buffer.readUInt16LE(dataOffset + 6) & 0x3fff;
      const height = buffer.readUInt16LE(dataOffset + 8) & 0x3fff;
      if (width && height) dimensions = { width, height };
    } else if (type === "VP8L" && size >= 5 && dataOffset + 5 <= buffer.length && buffer[dataOffset] === 0x2f) {
      const b0 = buffer[dataOffset + 1]!;
      const b1 = buffer[dataOffset + 2]!;
      const b2 = buffer[dataOffset + 3]!;
      const b3 = buffer[dataOffset + 4]!;
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      dimensions = { width, height };
    }
  }

  if (offset < end && offset + 8 > end) return null;
  return dimensions;
}

export function readImageDimensionsFromBuffer(buffer: Buffer, fileSize = buffer.length): ImageDimensions | null {
  return (
    readPngDimensions(buffer) ??
    readGifDimensions(buffer) ??
    readJpegDimensions(buffer) ??
    readWebpDimensions(buffer, fileSize)
  );
}

export async function readImageDimensions(buffer: Buffer): Promise<ImageDimensions | null> {
  const dimensions = readImageDimensionsFromBuffer(buffer);
  if (dimensions) return dimensions;
  const sharp = await getSharp();
  if (!sharp) return null;
  try {
    const { width, height } = await sharp(buffer).metadata();
    return width && height ? { width, height } : null;
  } catch (error) {
    logger.debug(error, "[image-metadata] sharp could not read generated image dimensions");
    return null;
  }
}

export async function readImageDimensionsFromFile(filePath: string): Promise<ImageDimensions> {
  const sharp = await getSharp();
  if (sharp) {
    try {
      const metadata = await sharp(filePath, { limitInputPixels: false }).metadata();
      if (metadata.width && metadata.height) return { width: metadata.width, height: metadata.height };
    } catch (error) {
      logger.debug(error, "[image-metadata] sharp could not read image metadata for %s", filePath);
    }
  }

  const dimensions = readImageDimensionsFromBuffer(await readFile(filePath));
  if (dimensions) return dimensions;
  throw new Error("Could not read image dimensions from uploaded file.");
}
