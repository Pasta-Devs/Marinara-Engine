// request.file() and request.parts() as @fastify/multipart gives them, read from the body as it arrives. A part is
// handed out once its headers are read, and a file's bytes are read as the route takes them, so of an upload of any
// size the router holds the piece of the body it is reading (the app's relay sends at most 1 MiB in one), the start of
// what may be a boundary, at most 80 KiB of a part's headers, and the fields, which the route is given.
// Parts, fields, limits and their errors match what the Engine's upload routes read; a file is an async iterable of
// its bytes with `truncated` and `bytesRead`, which is what those routes and the Engine's file writers take.
// It answers otherwise than @fastify/multipart in these, compared body by body in
// scripts/regressions/fixtures/multipart-reader-cases.ts:
// - a part it cannot read (a header line without a colon or with a lone line break in it, no Content-Disposition, no
//   name, something else after a boundary) fails the upload; busboy drops the part, or never ends the request;
// - a body that is cut short, or whose client leaves, fails a file with that reason, not with "Premature close";
// - a file the route leaves unread is passed over when it asks for the next part; Fastify waits for it for good;
// - a field is UTF-8 text whatever its Content-Type says: no JSON is parsed, no other charset decoded, and a part
//   without a file name is a field even when it is application/octet-stream;
// - a field's name is cut at fieldNameSize, a limit busboy takes and does not apply.
import { concat, ContentType } from "./body.js";
import { hostBytes } from "./bytes.js";
import { errors, unsupported } from "./errors.js";
import type { BodySource } from "./raw.js";

export type MultipartLimits = {
  fileSize?: number;
  files?: number;
  fields?: number;
  parts?: number;
  fieldSize?: number;
  fieldNameSize?: number;
  headerPairs?: number;
};
export type MultipartOptions = { limits?: MultipartLimits; throwFileSizeLimit?: boolean };

const KNOWN_OPTIONS = new Set(["limits", "throwFileSizeLimit"]);
const KNOWN_LIMITS = new Set(["fileSize", "files", "fields", "parts", "fieldSize", "fieldNameSize", "headerPairs"]);
const DEFAULT_FIELD_SIZE = 1024 * 1024;
const DEFAULT_FIELD_NAME_SIZE = 100;
/** The bytes of a part's headers that are read, and the longest boundary taken, both as in busboy. */
const HEADERS_SIZE = 80 * 1024;
const BOUNDARY_SIZE = 252;

const encoder = new TextEncoder();
// Bytes that are not UTF-8 read as U+FFFD, and a byte order mark stays, as Buffer reads them.
const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
const NOTHING = new Uint8Array(0);
const CRLF = encoder.encode("\r\n");
const [CR, LF, TAB, SPACE, DASH] = [13, 10, 9, 32, 45];

/** A run of bytes to look for, by Horspool's search: the byte at the run's end says how far the next try may be. */
class Run {
  readonly length: number;
  readonly #bytes: Uint8Array;
  readonly #jumps: Uint16Array;

  constructor(text: string) {
    this.#bytes = encoder.encode(text);
    this.length = this.#bytes.length;
    this.#jumps = new Uint16Array(256).fill(this.length);
    for (let at = 0; at < this.length - 1; at += 1) this.#jumps[this.#bytes[at]!] = this.length - 1 - at;
  }

  /** The first place before `limit` where the run is, or where its start reaches the end of `data`; else `limit`. */
  find(data: Uint8Array, limit: number): number {
    for (let at = 0; at < limit;) {
      let same = 0;
      while (same < this.length && at + same < data.length && data[at + same] === this.#bytes[same]) same += 1;
      if (same === this.length || at + same === data.length) return at;
      const end = at + this.length - 1;
      at += end < data.length ? this.#jumps[data[end]!]! : 1;
    }
    return limit;
  }
}

/** The body as it arrives, read up to one run of bytes after another. It keeps the piece it is reading and no other. */
class ArrivingBody {
  #piece: Uint8Array = NOTHING;
  // Bytes in front of the piece that may start the run looked for. The first boundary may open the body, so a line
  // break is taken to come before it, as busboy takes it.
  #held: Uint8Array = CRLF;
  /** What the body failed with. Whoever reads it after that fails with it too. */
  failure: unknown = null;

  constructor(private readonly reader: ReadableStreamDefaultReader<Uint8Array>) {}

  fail(error: unknown): never {
    throw (this.failure ??= error);
  }

  /** Waits for the next piece when this one is used up; false at the body's end. */
  async more(): Promise<boolean> {
    if (this.failure) throw this.failure;
    while (this.#piece.length === 0) {
      const next = await this.reader.read().catch((error: unknown) => this.fail(error));
      if (next.done) return false;
      this.#piece = next.value;
    }
    return true;
  }

  /** The next bytes before `run`, and whether it comes right after them; it is passed over then. */
  async before(run: Run): Promise<{ bytes: Uint8Array; found: boolean }> {
    for (;;) {
      if (!(await this.more())) this.fail(new Error("Unexpected end of multipart data"));
      const held = this.#held;
      const piece = this.#piece;
      // While bytes are held back, the run is tried from each of them, over as much of the piece as it needs.
      const data = held.length > 0 ? concat([held, piece.subarray(0, run.length - 1)]) : piece;
      const limit = held.length || piece.length;
      const at = run.find(data, limit);
      const found = at + run.length <= data.length;
      const cutOff = !found && at < limit;
      this.#held = cutOff ? data.slice(at) : NOTHING;
      if (found) this.#piece = piece.subarray(at + run.length - held.length);
      else if (cutOff || held.length === 0) this.#piece = NOTHING;
      if (found || at > 0) return { bytes: data.subarray(0, at), found };
    }
  }

  /** The first `limit` bytes before `run`, which is passed over, and whether there were more. */
  async upTo(run: Run, limit: number): Promise<{ bytes: Uint8Array; cut: boolean }> {
    const chunks: Uint8Array[] = [];
    let size = 0;
    let cut = false;
    for (let found = false; !found;) {
      const next = await this.before(run);
      found = next.found;
      // Copies, so that none keeps the piece it came from.
      const kept = next.bytes.slice(0, limit - size);
      cut ||= kept.length < next.bytes.length;
      size += kept.length;
      if (kept.length > 0) chunks.push(kept);
    }
    return { bytes: concat(chunks), cut };
  }

  /** What stands after a boundary: a line break before the next part (true), or the two dashes that end the form. */
  async partFollows(): Promise<boolean> {
    let first = await this.#byte();
    while (first === SPACE || first === TAB) first = await this.#byte();
    const second = await this.#byte();
    if (first === DASH && second === DASH) {
      // The form is whole once its body is, as on Fastify: what follows it is passed over, and may still fail.
      while (await this.more()) this.#piece = NOTHING;
      return false;
    }
    if (first !== CR || second !== LF) this.fail(new Error("Unexpected data after a multipart boundary"));
    // The part's headers start with that line break, so that a part without any ends them at once.
    this.#held = CRLF;
    return true;
  }

  async #byte(): Promise<number> {
    if (!(await this.more())) this.fail(new Error("Unexpected end of multipart data"));
    const byte = this.#piece[0]!;
    this.#piece = this.#piece.subarray(1);
    return byte;
  }
}

const HEADERS_END = new Run("\r\n\r\n");
const PARAMETER = /;[\t ]*([^\t =;]+)[\t ]*=[\t ]*(?:"((?:[^"\\]|\\[^])*)"?|([^;]*))/gu;

function parameters(header: string): Array<[string, string]> {
  return Array.from(header.matchAll(PARAMETER), ([, name, quoted, plain]) => [
    name!.toLowerCase(),
    quoted?.replace(/\\(["\\])/gu, "$1") ?? plain!.trim(),
  ]);
}

/** What a part's headers say of it. Of a header given twice the first counts, and of a name or file name the last. */
function describePart(head: { bytes: Uint8Array; cut: boolean }, headerPairs: number | undefined) {
  let text = decoder.decode(head.bytes);
  // Of headers that are too long, the line the limit fell in is dropped.
  if (head.cut) text = text.slice(0, text.lastIndexOf("\r\n"));
  const headers = new Map<string, string>();
  // A line that starts with a space or a tab goes on with the one before it.
  const lines = text.replace(/\r\n(?=[\t ])/gu, "").split("\r\n");
  for (const line of lines.filter((line) => line !== "").slice(0, headerPairs)) {
    const [, name, value] = /^([^\s:]+):[\t ]*([^\r\n]*)$/u.exec(line) ?? [];
    if (name === undefined) throw new Error("A multipart part has a header that cannot be read");
    if (!headers.has(name.toLowerCase())) headers.set(name.toLowerCase(), value!);
  }
  const disposition = headers.get("content-disposition") ?? "";
  const given = new Map(parameters(disposition));
  const name = given.get("name");
  if (!/^form-data[\t ]*(?:;|$)/iu.test(disposition) || name === undefined) {
    throw new Error("A multipart part has no form-data name");
  }
  const lastName = given.get("filename")?.split(/[\\/]/u).pop();
  return {
    name,
    filename: lastName === "." || lastName === ".." ? "" : lastName,
    encoding: headers.get("content-transfer-encoding")?.toLowerCase() ?? "7bit",
    mimetype: new ContentType(headers.get("content-type")).mediaType ?? "text/plain",
  };
}

/** A file part's bytes: iterate it, drain it with resume(), and read `truncated` once it ends. */
export class MultipartFileStream implements AsyncIterable<Uint8Array> {
  truncated = false;
  bytesRead = 0;
  readableEnded = false;
  destroyed = false;
  /** Settles once the route's loop, or its resume(), has stopped reading; null while nothing reads the file. */
  #reading: Promise<void> | null = null;
  #passedOver = false;
  readonly #read: () => Promise<Uint8Array | null>;

  /** `read` gives the file's next bytes, and null at its end. */
  constructor(read: () => Promise<Uint8Array | null>) {
    this.#read = read;
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<Uint8Array> {
    if (this.#passedOver) throw new Error("A multipart file must be read before the next part is asked for");
    if (this.#reading) return;
    let stopped = () => {};
    this.#reading = new Promise((resolve) => (stopped = resolve));
    try {
      for (;;) {
        const bytes = this.destroyed ? null : await this.#next();
        if (this.destroyed) throw Object.assign(new Error("Premature close"), { code: "ERR_STREAM_PREMATURE_CLOSE" });
        if (!bytes) return;
        yield hostBytes(bytes);
      }
    } finally {
      stopped();
    }
  }

  /** Drains the file without reading it, as a Node stream's resume() does. */
  resume(): this {
    // After whoever reads it. A body that fails on the way fails the next part the route asks for.
    this.#reading = Promise.resolve(this.#reading)
      .then(() => this.#drain())
      .catch(() => undefined);
    return this;
  }

  destroy(): this {
    this.destroyed = true;
    return this;
  }

  /**
   * For the router, before it reads the next part: waits for whoever reads the file, then passes over what is left. An
   * iterator that was dropped without its return() is waited for too, as on Fastify: ending it here would also end a
   * writer still at work, which would take what it has for the whole file.
   */
  async passOver(): Promise<void> {
    this.#passedOver = this.#reading === null;
    await this.#reading;
    await this.#drain();
  }

  async #next(): Promise<Uint8Array | null> {
    if (this.readableEnded) return null;
    const bytes = await this.#read();
    if (!bytes) this.readableEnded = true;
    return bytes;
  }

  async #drain(): Promise<void> {
    while (await this.#next());
  }

  pipe(): never {
    return unsupported(
      "A multipart file's pipe()",
      "iterate the file, or hand it to a writer that takes an async iterable",
    );
  }

  on(event: string): never {
    return unsupported(`A multipart file's on("${event}")`, "iterate the file and read `truncated` when it ends");
  }

  once(event: string): never {
    return unsupported(`A multipart file's once("${event}")`, "iterate the file and read `truncated` when it ends");
  }
}

export type FieldPart = {
  type: "field";
  fieldname: string;
  mimetype: string;
  encoding: string;
  value: string;
  fieldnameTruncated: boolean;
  valueTruncated: boolean;
  fields: Record<string, unknown>;
};

export type FilePart = {
  type: "file";
  fieldname: string;
  filename: string;
  encoding: string;
  mimetype: string;
  file: MultipartFileStream;
  fields: Record<string, unknown>;
  toBuffer(): Promise<Uint8Array>;
};

function checkOptions(options: MultipartOptions | undefined) {
  for (const key of Object.keys(options ?? {})) if (!KNOWN_OPTIONS.has(key)) unsupported(`The multipart option ${key}`);
  for (const key of Object.keys(options?.limits ?? {}))
    if (!KNOWN_LIMITS.has(key)) unsupported(`The multipart limit ${key}`);
}

/**
 * The parts of a multipart body in order, each once it is reached. Fields reach the shared `fields` object as they are
 * read. Those that follow a file are read as the file ends, before its reader hears of the end, so a route that has
 * read a file finds them there. A body that fails among them fails the file too; what comes after them (a file, a limit
 * that was passed) waits until the route asks for the next part.
 */
export async function* multipartParts(
  source: BodySource,
  contentType: string,
  pluginLimits: MultipartLimits,
  options: MultipartOptions | undefined,
): AsyncGenerator<FieldPart | FilePart> {
  checkOptions(options);
  const limits = { ...pluginLimits, ...options?.limits };
  const throwFileSizeLimit = options?.throwFileSizeLimit ?? true;
  const reader = source.take()?.getReader();
  if (!reader) return;
  const body = new ArrivingBody(reader);
  // busboy treats an empty body as an empty form.
  if (!(await body.more())) return;
  const boundary = parameters(contentType).find(([name]) => name === "boundary")?.[1];
  if (!boundary || boundary.length > BOUNDARY_SIZE) throw new Error("Multipart: Boundary not found");
  const delimiter = new Run(`\r\n--${boundary}`);
  // What stands before the first boundary is left out.
  await body.upTo(delimiter, 0);
  let partFollows = await body.partFollows();
  let partCount = 0;
  let fileCount = 0;
  let fieldCount = 0;
  let cutFile = false;
  const fields: Record<string, unknown> = {};
  /** What was read ahead of the route: each gives the next part, or null at the form's end, or throws what failed. */
  const ahead: Array<() => FieldPart | FilePart | null> = [];

  const addToFields = (part: FieldPart | FilePart) => {
    const existing = fields[part.fieldname];
    fields[part.fieldname] =
      existing === undefined ? part : Array.isArray(existing) ? [...existing, part] : [existing, part];
  };

  const readField = async (name: string, encoding: string): Promise<FieldPart> => {
    const nameBytes = encoder.encode(name);
    const nameSize = limits.fieldNameSize ?? DEFAULT_FIELD_NAME_SIZE;
    const value = await body.upTo(delimiter, limits.fieldSize ?? DEFAULT_FIELD_SIZE);
    partFollows = await body.partFollows();
    return {
      type: "field",
      fieldname: decoder.decode(nameBytes.subarray(0, nameSize)),
      mimetype: "text/plain",
      encoding,
      value: decoder.decode(value.bytes),
      fieldnameTruncated: nameBytes.length > nameSize,
      valueTruncated: value.cut,
      fields,
    };
  };

  const openFile = (): MultipartFileStream => {
    let ended = false;
    const file = new MultipartFileStream(async () => {
      if (body.failure) throw body.failure;
      while (!ended) {
        const { bytes, found } = await body.before(delimiter);
        // The file has ended only when what follows says that this was the boundary, not a run in it that looks alike.
        if (found) partFollows = await body.partFollows();
        ended = found;
        // busboy hands out the bytes up to the limit, marks the file truncated and skips the rest.
        const kept = bytes.subarray(0, (limits.fileSize ?? Infinity) - file.bytesRead);
        file.bytesRead += kept.length;
        if (kept.length < bytes.length) file.truncated = cutFile = true;
        if (kept.length > 0) return kept;
      }
      await readFieldsAhead();
      return null;
    });
    return file;
  };

  const readPart = async (): Promise<FieldPart | FilePart | null> => {
    if (!partFollows) return null;
    partCount += 1;
    if (partCount > (limits.parts ?? 1000)) throw errors.partsLimit();
    const { name, filename, encoding, mimetype } = describePart(
      await body.upTo(HEADERS_END, HEADERS_SIZE),
      limits.headerPairs,
    );
    if (name in Object.prototype) throw errors.prototypeViolation();
    if (filename === undefined) {
      fieldCount += 1;
      if (fieldCount > (limits.fields ?? Infinity)) throw errors.fieldsLimit();
      const part = await readField(name, encoding);
      addToFields(part);
      return part;
    }
    fileCount += 1;
    if (fileCount > (limits.files ?? Infinity)) throw errors.filesLimit();
    const file = openFile();
    let buffered: Uint8Array | null = null;
    return {
      type: "file",
      fieldname: name,
      filename,
      encoding,
      mimetype,
      file,
      fields,
      async toBuffer() {
        if (buffered) return buffered;
        const chunks: Uint8Array[] = [];
        for await (const chunk of file) chunks.push(chunk);
        if (throwFileSizeLimit && file.truncated) throw errors.fileTooLarge();
        buffered = hostBytes(concat(chunks));
        return buffered;
      },
    };
  };

  const readFieldsAhead = async () => {
    for (let isField = true; isField;) {
      try {
        const part = await readPart();
        isField = part?.type === "field";
        ahead.push(() => part);
      } catch (error) {
        // The limits' errors are the only ones with a code of Fastify's.
        if (!String((error as { code?: unknown }).code).startsWith("FST_")) body.fail(error);
        isField = false;
        ahead.push(() => {
          throw error;
        });
      }
    }
  };

  for (;;) {
    const next = ahead.shift();
    const part = next ? next() : await readPart();
    if (!part) break;
    if (part.type === "file") addToFields(part);
    yield part;
    if (part.type === "file") await part.file.passOver();
  }
  // Fastify's last word on a file cut at the limit, for a route that read it without looking at `truncated`.
  if (cutFile && throwFileSizeLimit) throw errors.fileTooLarge();
}
