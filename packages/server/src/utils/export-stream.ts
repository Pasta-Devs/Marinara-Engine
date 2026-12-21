import { streamZip, toByteStream } from "../platform/zip-stream.js";

// The byte stream and the ZIP writer live in platform/zip-stream.ts. Their names are exported here as well, for the
// server files that import them from this path.
export { streamZip, toByteStream };

/** A key written at a JSON slot: one lazily read value, or items read one at a time. Absent or empty parts are omitted. */
export type JsonSlotPart =
  { key: string; value: () => Promise<string | DataUrl | null> } | { key: string; items: AsyncIterable<unknown> };

/** A unique object key marking where streamed parts go; place it directly before another key. */
export function createJsonSlot(): string {
  return `\u0000slot-${crypto.randomUUID()}`;
}

// A multiple of 3, so the base64 of consecutive slices joins into the base64 of the whole file.
const DATA_URL_SLICE_BYTES = 48 * 1024;

/**
 * Image bytes that streamJsonWithSlot writes as a base64 data URL string one small slice at a time, so a
 * multi-megabyte picture never becomes a heap string, or JSON text, of its own size (#8917).
 */
export class DataUrl {
  constructor(
    readonly mimeType: string,
    readonly bytes: Buffer,
  ) {}

  /** The whole URL as one string, for documents that are built in memory anyway. */
  toString() {
    return `data:${this.mimeType};base64,${this.bytes.toString("base64")}`;
  }
}

/** Yield `JSON.stringify(value, null, space)` in pieces, with every DataUrl in it written as its URL string. */
function* jsonPieces(value: unknown, space: number): Generator<string> {
  const urls: DataUrl[] = [];
  const mark = createJsonSlot();
  const text = JSON.stringify(
    value,
    (_key, item: unknown) => {
      if (!(item instanceof DataUrl)) return item;
      urls.push(item);
      return mark;
    },
    space || undefined,
  );
  for (const [index, piece] of text.split(JSON.stringify(mark)).entries()) {
    yield piece;
    const url = urls[index];
    if (!url) continue;
    // The quoted prefix without its closing quote; base64 never needs JSON escaping.
    yield JSON.stringify(`data:${url.mimeType};base64,`).slice(0, -1);
    for (let start = 0; start < url.bytes.length; start += DATA_URL_SLICE_BYTES) {
      yield url.bytes.toString("base64", start, start + DATA_URL_SLICE_BYTES);
    }
    yield '"';
  }
}

/**
 * Yield exactly `JSON.stringify(value, null, space)` with each part written in place of `slot`, reading
 * parts only as the reader asks for them, so a large gallery is never held in memory at once (#7115).
 */
export async function* streamJsonWithSlot(
  value: unknown,
  slot: string,
  parts: JsonSlotPart[],
  space = 0,
): AsyncGenerator<string> {
  const text = JSON.stringify(value, null, space || undefined);
  const colon = space ? ": " : ":";
  const slotToken = `${JSON.stringify(slot)}${colon}0`;
  const slotStart = text.indexOf(slotToken);
  const nextKey = text.indexOf('"', slotStart + slotToken.length);
  if (slotStart < 0 || nextKey < 0) throw new Error("JSON export slot must sit before another key");
  // The slot's own separator ("," or ",\n" plus indentation) follows every written part.
  const separator = text.slice(slotStart + slotToken.length, nextKey);
  const indent = space ? text.slice(text.lastIndexOf("\n", slotStart) + 1, slotStart) : "";
  const itemBreak = space ? `\n${indent}${" ".repeat(space)}` : "";

  yield text.slice(0, slotStart);
  for (const part of parts) {
    if ("value" in part) {
      const partValue = await part.value();
      if (!partValue) continue;
      yield `${JSON.stringify(part.key)}${colon}`;
      yield* jsonPieces(partValue, 0);
      yield separator;
      continue;
    }
    let open = false;
    for await (const item of part.items) {
      yield `${open ? "," : `${JSON.stringify(part.key)}${colon}[`}${itemBreak}`;
      for (const piece of jsonPieces(item, space)) yield space ? piece.replaceAll("\n", itemBreak) : piece;
      open = true;
    }
    if (open) yield `${space ? `\n${indent}` : ""}]${separator}`;
  }
  yield text.slice(nextKey);
}

/** Reserve a file name in one archive: a repeated name gets " (2)", " (3)" … instead of replacing an earlier file. */
export function uniqueExportName(used: Set<string>, stem: string, extension: string): string {
  // Reserve the name UTF-8 will write, so a lone surrogate cannot collide with a literal replacement character.
  stem = stem.replace(/\p{Surrogate}/gu, "\ufffd");
  let name = `${stem}.${extension}`;
  for (let copy = 2; used.has(name.toLowerCase()); copy++) name = `${stem} (${copy}).${extension}`;
  used.add(name.toLowerCase());
  return name;
}

/** Stream one bulk export ZIP, reading each file only as it is written; repeated names get a number. */
export function streamExportZip(
  files: AsyncIterable<{ stem: string; extension: string; content: AsyncIterable<string | Buffer> }>,
) {
  return toByteStream(
    streamZip(
      (async function* () {
        const used = new Set<string>();
        for await (const file of files) {
          yield { name: uniqueExportName(used, file.stem, file.extension), content: file.content };
        }
      })(),
    ),
  );
}

export async function* singleChunk(chunk: string | Buffer) {
  yield chunk;
}
