import { inflateSync } from "node:zlib";
import { crc32Buffer } from "./crc32.js";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** Text-chunk keywords that carry a character card: "ccv3" (V3) and "chara" (V2). */
const CHARACTER_CARD_PNG_KEYWORDS = new Set(["ccv3", "chara"]);

/** Parse chunk text that may be raw JSON or base64-encoded JSON. */
function parseCharaChunkText(text: string): Record<string, unknown> | null {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    try {
      return JSON.parse(Buffer.from(text, "base64").toString("utf-8")) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

/** Extract character JSON from a PNG buffer, checking tEXt, zTXt, and iTXt chunks for "ccv3" (V3) or "chara" (V2) keywords. */
export function extractCharaFromPng(buf: Buffer): Record<string, unknown> | null {
  if (buf.length < 8) return null;
  const found = new Map<string, Record<string, unknown>>();
  let offset = 8; // skip PNG signature

  while (offset < buf.length - 8) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const payload = buf.subarray(offset + 8, offset + 8 + length);

    if (type === "tEXt") {
      const nullIdx = payload.indexOf(0);
      if (nullIdx >= 0) {
        const keyword = payload.subarray(0, nullIdx).toString("ascii");
        if (CHARACTER_CARD_PNG_KEYWORDS.has(keyword) && !found.has(keyword)) {
          const b64 = payload.subarray(nullIdx + 1).toString("ascii");
          try {
            const json = Buffer.from(b64, "base64").toString("utf-8");
            found.set(keyword, JSON.parse(json));
          } catch {
            /* skip malformed */
          }
        }
      }
    } else if (type === "zTXt") {
      // zTXt: keyword\0 compressionMethod(1 byte, 0 = zlib deflate) compressedText.
      // Character Tavern cards store their chara/ccv3 payloads this way.
      const nullIdx = payload.indexOf(0);
      if (nullIdx >= 0) {
        const keyword = payload.subarray(0, nullIdx).toString("ascii");
        if (CHARACTER_CARD_PNG_KEYWORDS.has(keyword) && !found.has(keyword) && payload[nullIdx + 1] === 0) {
          try {
            const text = inflateSync(payload.subarray(nullIdx + 2), { maxOutputLength: 4 * 1024 * 1024 }).toString(
              "utf-8",
            );
            const parsed = parseCharaChunkText(text);
            if (parsed) found.set(keyword, parsed);
          } catch {
            /* skip malformed */
          }
        }
      }
    } else if (type === "iTXt") {
      const nullIdx = payload.indexOf(0);
      if (nullIdx >= 0) {
        const keyword = payload.subarray(0, nullIdx).toString("ascii");
        if (CHARACTER_CARD_PNG_KEYWORDS.has(keyword) && !found.has(keyword)) {
          const compressionFlag = payload[nullIdx + 1];
          // Skip compressionMethod, then find languageTag\0 and translatedKeyword\0
          const langEnd = payload.indexOf(0, nullIdx + 3);
          if (langEnd >= 0) {
            const transEnd = payload.indexOf(0, langEnd + 1);
            if (transEnd >= 0) {
              const textBuf = payload.subarray(transEnd + 1);
              if (compressionFlag === 0) {
                const text = textBuf.toString("utf-8");
                try {
                  // iTXt may be raw JSON or base64-encoded
                  found.set(keyword, JSON.parse(text));
                } catch {
                  try {
                    const decoded = Buffer.from(text, "base64").toString("utf-8");
                    found.set(keyword, JSON.parse(decoded));
                  } catch {
                    /* skip */
                  }
                }
              }
            }
          }
        }
      }
    }

    offset += 12 + length;
    if (type === "IEND") break;
  }

  // Prefer ccv3 (V3 full data) over chara (V2 / backward-compat)
  return found.get("ccv3") ?? found.get("chara") ?? null;
}

/** Create a minimal 1×1 transparent PNG (for characters without avatars). */
export function createMinimalPng(): Buffer {
  // IHDR chunk data: 1×1, 8-bit RGBA
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(1, 0); // width
  ihdrData.writeUInt32BE(1, 4); // height
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // color type (RGBA)
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace

  // IDAT: deflate-compressed scanline (filter byte 0 + 4 zero bytes for transparent pixel)
  // Pre-computed deflate of [0, 0, 0, 0, 0]
  const idatData = Buffer.from([0x78, 0x01, 0x62, 0x60, 0x60, 0x60, 0x60, 0x00, 0x00, 0x00, 0x05, 0x00, 0x01]);

  const chunks: Buffer[] = [
    PNG_SIGNATURE,
    buildChunk("IHDR", ihdrData),
    buildChunk("IDAT", idatData),
    buildChunk("IEND", Buffer.alloc(0)),
  ];
  return Buffer.concat(chunks);
}

/** Build a single PNG chunk (length + type + data + CRC). */
function buildChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32Buffer(Buffer.concat([typeBytes, data])));
  return Buffer.concat([length, typeBytes, data, crc]);
}

function readPngTextKeyword(chunkType: string, chunkData: Buffer): string | null {
  // zTXt keywords sit at the same null-terminated position; without it, a
  // re-exported Character Tavern card would keep stale compressed chara data
  // alongside the freshly injected tEXt chunk.
  if (chunkType !== "tEXt" && chunkType !== "iTXt" && chunkType !== "zTXt") return null;

  const nullIdx = chunkData.indexOf(0);
  if (nullIdx <= 0) return null;
  return chunkData.subarray(0, nullIdx).toString("latin1");
}

/** Inject a tEXt chunk into an existing PNG buffer, right before the first IDAT. */
export function injectTextChunk(png: Buffer, keyword: string, text: string): Buffer {
  // Validate PNG signature
  if (png.subarray(0, 8).compare(PNG_SIGNATURE) !== 0) {
    throw new Error("Invalid PNG signature");
  }

  // Build the tEXt chunk: keyword\0text
  const textData = Buffer.concat([Buffer.from(keyword, "latin1"), Buffer.from([0]), Buffer.from(text, "latin1")]);
  const textChunk = buildChunk("tEXt", textData);

  // Walk chunks, insert before first IDAT
  const parts: Buffer[] = [PNG_SIGNATURE];
  let offset = 8;
  let inserted = false;

  while (offset < png.length) {
    const chunkLen = png.readUInt32BE(offset);
    const chunkType = png.subarray(offset + 4, offset + 8).toString("ascii");
    const totalChunkSize = 4 + 4 + chunkLen + 4; // length + type + data + crc
    const chunkBuf = png.subarray(offset, offset + totalChunkSize);
    const chunkData = png.subarray(offset + 8, offset + 8 + chunkLen);
    const embeddedKeyword = readPngTextKeyword(chunkType, chunkData);

    if (embeddedKeyword && CHARACTER_CARD_PNG_KEYWORDS.has(embeddedKeyword)) {
      offset += totalChunkSize;
      continue;
    }

    if (chunkType === "IDAT" && !inserted) {
      parts.push(textChunk);
      inserted = true;
    }
    parts.push(chunkBuf);
    offset += totalChunkSize;
  }

  // If no IDAT found (shouldn't happen), append before end
  if (!inserted) {
    parts.splice(parts.length - 1, 0, textChunk);
  }

  return Buffer.concat(parts);
}
