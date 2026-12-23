import { logger } from "../lib/logger.js";
import { readFileBytes } from "../platform/files.js";
// sharp can fail to load on Android/Termux (no native prebuild); getSharp then returns null and the
// lightweight header parsing below reads the common formats instead.
import { getSharp } from "./sharp.js";
import { hasPngSignature } from "./image-sniffing.js";

export interface ImageDimensions {
  width: number;
  height: number;
}

function readUInt24LE(buffer: Uint8Array, offset: number): number {
  return buffer[offset]! | (buffer[offset + 1]! << 8) | (buffer[offset + 2]! << 16);
}

function view(buffer: Uint8Array): DataView {
  return new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
}

function readPngDimensions(buffer: Uint8Array): ImageDimensions | null {
  if (buffer.length < 24) return null;
  if (!hasPngSignature(buffer)) return null;
  const data = view(buffer);
  const width = data.getUint32(16);
  const height = data.getUint32(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

/** A PNG's chunks from its start, at most 1,024 of them, up to one that runs past the end of the file. */
function* pngChunks(bytes: Uint8Array): Generator<{ type: string; data: Uint8Array }> {
  const lengths = view(bytes);
  for (let offset = 8, chunks = 0; offset + 12 <= bytes.length && chunks < 1024; chunks++) {
    const end = offset + 8 + lengths.getUint32(offset);
    if (end + 4 > bytes.length) return;
    yield {
      type: String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)),
      data: bytes.subarray(offset + 8, end),
    };
    offset = end + 4;
  }
}

/**
 * Whether a PNG is one still picture: an APNG's acTL must come before its first IDAT. Metadata before the pixels is
 * skipped, however large (provenance data may exceed 64 KiB). False too when no pixels are found, as an animation could
 * not be ruled out.
 */
export function isStillPng(bytes: Uint8Array): boolean {
  for (const { type } of pngChunks(bytes)) {
    if (type === "acTL") return false;
    if (type === "IDAT") return true;
  }
  return false;
}

/** The orientation a PNG's EXIF block before its pixels gives, 1 to 8; 1 is upright, and the answer when none does. */
export function pngOrientation(bytes: Uint8Array): number {
  for (const { type, data: exif } of pngChunks(bytes)) {
    if (type === "IDAT") break;
    if (type !== "eXIf" || exif.length < 8) continue;
    const data = view(exif);
    // "II" is little-endian, "MM" big-endian. The first list of fields holds the picture's own.
    const little = exif[0] === 0x49;
    const list = data.getUint32(4, little);
    if (list + 2 > exif.length) continue;
    const end = Math.min(exif.length, list + 2 + data.getUint16(list, little) * 12);
    for (let field = list + 2; field + 12 <= end; field += 12) {
      if (data.getUint16(field, little) === 0x0112) return data.getUint16(field + 8, little);
    }
  }
  return 1;
}

type IsoBox = { name: string; start: number; end: number };

/** The boxes in a part of an AVIF, at most 1,024: each is its length, its name and its contents, given by place. */
function* isoBoxes(data: DataView, part: { start: number; end: number }): Generator<IsoBox> {
  for (let at = part.start, count = 0; at + 8 <= part.end && count < 1024; count++) {
    const end = at + data.getUint32(at);
    if (end < at + 8 || end > part.end) return;
    yield { name: isoName(data, at + 4), start: at + 8, end };
    at = end;
  }
}

const isoName = (data: DataView, at: number) =>
  String.fromCharCode(data.getUint8(at), data.getUint8(at + 1), data.getUint8(at + 2), data.getUint8(at + 3));

/**
 * The size of an AVIF's own picture as it is stored, before the turn its file asks for. A file holds several (a grid's
 * tiles, the transparency, a thumbnail) and a list of properties they share, so the size is the one its primary item is
 * given. Null for an image sequence, for a picture its file crops, and when the size is not found; throws a RangeError
 * for a file whose lists run past its end.
 */
export function stillAvifDimensions(bytes: Uint8Array): ImageDimensions | null {
  const data = view(bytes);
  const inside = (part: { start: number; end: number } | undefined, name: string) =>
    part && [...isoBoxes(data, part)].find((box) => box.name === name);
  const file = { start: 0, end: bytes.length };
  const brands = inside(file, "ftyp");
  if (!brands) return null;
  for (let at = brands.start; at + 4 <= brands.end; at += 4) if (isoName(data, at) === "avis") return null;
  const meta = inside(file, "meta");
  // Its contents begin with a version and flags, four bytes, as "pitm", "ipma" and "ispe" do.
  const described = meta && { start: meta.start + 4, end: meta.end };
  const primary = inside(described, "pitm");
  const properties = inside(described, "iprp");
  const shared = inside(properties, "ipco");
  const given = inside(properties, "ipma");
  if (!primary || !shared || !given) return null;

  const primaryId = data.getUint8(primary.start)
    ? data.getUint32(primary.start + 4)
    : data.getUint16(primary.start + 4);
  const longIds = data.getUint8(given.start) > 0;
  const longIndexes = (data.getUint8(given.start + 3) & 1) === 1;
  let at = given.start + 8;
  for (let items = data.getUint32(given.start + 4); items > 0; items--) {
    const id = longIds ? data.getUint32(at) : data.getUint16(at);
    at += longIds ? 4 : 2;
    const count = data.getUint8(at++);
    if (id !== primaryId) {
      at += longIndexes ? count * 2 : count;
      continue;
    }
    // The top bit of an index says whether a reader must know the property.
    const list = [...isoBoxes(data, shared)];
    const own = Array.from({ length: count }, (_, index) =>
      longIndexes ? data.getUint16(at + index * 2) & 0x7fff : data.getUint8(at + index) & 0x7f,
    ).map((index) => list[index - 1]);
    const size = own.find((property) => property?.name === "ispe");
    if (!size || own.some((property) => property?.name === "clap")) return null;
    return { width: data.getUint32(size.start + 4), height: data.getUint32(size.start + 8) };
  }
  return null;
}

function readGifDimensions(buffer: Uint8Array): ImageDimensions | null {
  if (buffer.length < 10) return null;
  const header = String.fromCharCode(...buffer.subarray(0, 6));
  if (header !== "GIF87a" && header !== "GIF89a") return null;
  const data = view(buffer);
  const width = data.getUint16(6, true);
  const height = data.getUint16(8, true);
  return width > 0 && height > 0 ? { width, height } : null;
}

function readJpegDimensions(buffer: Uint8Array): ImageDimensions | null {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  const data = view(buffer);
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
    const length = data.getUint16(offset);
    if (length < 2 || offset + length > buffer.length) break;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && length >= 7) {
      const height = data.getUint16(offset + 3);
      const width = data.getUint16(offset + 5);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    offset += length;
  }
  return null;
}

function readWebpDimensions(buffer: Uint8Array, fileSize: number): ImageDimensions | null {
  if (buffer.length < 30) return null;
  if (
    String.fromCharCode(...buffer.subarray(0, 4)) !== "RIFF" ||
    String.fromCharCode(...buffer.subarray(8, 12)) !== "WEBP"
  ) {
    return null;
  }

  const data = view(buffer);
  const end = data.getUint32(4, true) + 8;
  if (end > fileSize) return null;
  let dimensions: ImageDimensions | null = null;
  let offset = 12;
  while (offset < end && offset + 8 <= buffer.length) {
    const size = data.getUint32(offset + 4, true);
    const dataOffset = offset + 8;
    offset = dataOffset + size + (size % 2);
    if (offset > end) return null;
    if (dimensions) continue;
    const type = String.fromCharCode(...buffer.subarray(dataOffset - 8, dataOffset - 4));
    if (type === "VP8X" && size >= 10 && dataOffset + 10 <= buffer.length) {
      const width = readUInt24LE(buffer, dataOffset + 4) + 1;
      const height = readUInt24LE(buffer, dataOffset + 7) + 1;
      dimensions = { width, height };
    } else if (type === "VP8 " && size >= 10 && dataOffset + 10 <= buffer.length) {
      const width = data.getUint16(dataOffset + 6, true) & 0x3fff;
      const height = data.getUint16(dataOffset + 8, true) & 0x3fff;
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

export function readImageDimensionsFromBuffer(buffer: Uint8Array, fileSize = buffer.length): ImageDimensions | null {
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

  const dimensions = readImageDimensionsFromBuffer(await readFileBytes(filePath));
  if (dimensions) return dimensions;
  throw new Error("Could not read image dimensions from uploaded file.");
}
