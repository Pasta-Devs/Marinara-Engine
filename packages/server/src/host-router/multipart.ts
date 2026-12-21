// request.file() and request.parts() as @fastify/multipart gives them, read with the web platform's FormData parser.
// Parts, fields, limits and their errors match what the Engine's upload routes read; a file is an async iterable of
// its bytes with `truncated` and `bytesRead`, which is what those routes and the Engine's file writers take.
// ponytail: FormData reads the whole body before the first part is handed out, so an upload is held in memory once.
// Upgrade path: a streaming multipart parser (busboy's algorithm over a web ReadableStream) if phone uploads need it.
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

/** A file part's bytes: iterate it, drain it with resume(), and read `truncated` once it ends. */
export class MultipartFileStream implements AsyncIterable<Uint8Array> {
  truncated = false;
  bytesRead = 0;
  readableEnded = false;
  destroyed = false;
  #consumed = false;

  constructor(
    private readonly blob: Blob,
    private readonly limit: number,
    private readonly ended: () => void,
  ) {}

  async *[Symbol.asyncIterator](): AsyncGenerator<Uint8Array> {
    if (this.#consumed) return;
    this.#consumed = true;
    const reader = this.blob.stream().getReader();
    try {
      while (!this.destroyed) {
        const { done, value } = await reader.read();
        if (done) break;
        const room = this.limit - this.bytesRead;
        if (value.byteLength > room) {
          // busboy hands out the bytes up to the limit, marks the file truncated and skips the rest.
          if (room > 0) {
            this.bytesRead += room;
            yield hostBytes(value.subarray(0, room));
          }
          this.truncated = true;
          break;
        }
        this.bytesRead += value.byteLength;
        yield hostBytes(value);
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      this.readableEnded = true;
      this.ended();
    }
  }

  /** Drains the file without reading it, as a Node stream's resume() does. */
  resume(): this {
    if (this.#consumed) return this;
    this.#consumed = true;
    this.truncated = this.blob.size > this.limit;
    this.bytesRead = Math.min(this.blob.size, this.limit);
    this.readableEnded = true;
    this.ended();
    return this;
  }

  destroy(): this {
    this.destroyed = true;
    return this;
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

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function truncateBytes(text: string, limit: number): { text: string; truncated: boolean } {
  const bytes = encoder.encode(text);
  if (bytes.byteLength <= limit) return { text, truncated: false };
  return { text: decoder.decode(bytes.subarray(0, limit)), truncated: true };
}

function checkOptions(options: MultipartOptions | undefined) {
  for (const key of Object.keys(options ?? {})) if (!KNOWN_OPTIONS.has(key)) unsupported(`The multipart option ${key}`);
  for (const key of Object.keys(options?.limits ?? {}))
    if (!KNOWN_LIMITS.has(key)) unsupported(`The multipart limit ${key}`);
}

async function readForm(body: BodySource, contentType: string): Promise<FormData | null> {
  const bytes = new Uint8Array(await new Response(body.take()).arrayBuffer());
  // busboy treats an empty body as an empty form.
  if (bytes.byteLength === 0) return null;
  return new Response(bytes, { headers: { "content-type": contentType } }).formData();
}

/**
 * The parts of a multipart body in order. Fields reach the shared `fields` object as they are reached, and the fields
 * after a file as soon as that file has been read, as busboy adds them while it goes on parsing.
 */
export async function* multipartParts(
  body: BodySource,
  contentType: string,
  pluginLimits: MultipartLimits,
  options: MultipartOptions | undefined,
): AsyncGenerator<FieldPart | FilePart> {
  checkOptions(options);
  const limits = { ...pluginLimits, ...options?.limits };
  const throwFileSizeLimit = options?.throwFileSizeLimit ?? true;
  const form = await readForm(body, contentType);
  const entries = form ? [...form.entries()] : [];
  const fields: Record<string, unknown> = {};
  const added = new Set<number>();
  let fileCount = 0;
  let fieldCount = 0;

  const addToFields = (index: number, part: FieldPart | FilePart) => {
    if (added.has(index)) return;
    added.add(index);
    const existing = fields[part.fieldname];
    fields[part.fieldname] =
      existing === undefined ? part : Array.isArray(existing) ? [...existing, part] : [existing, part];
  };

  const fieldPart = (name: string, value: string): FieldPart => {
    const fieldName = truncateBytes(name, limits.fieldNameSize ?? DEFAULT_FIELD_NAME_SIZE);
    const fieldValue = truncateBytes(value, limits.fieldSize ?? DEFAULT_FIELD_SIZE);
    return {
      type: "field",
      fieldname: fieldName.text,
      mimetype: "text/plain",
      encoding: "7bit",
      value: fieldValue.text,
      fieldnameTruncated: fieldName.truncated,
      valueTruncated: fieldValue.truncated,
      fields,
    };
  };

  // The fields that follow a file, up to the next file, once the file has been read.
  const addFieldsAfter = (index: number) => {
    for (let next = index + 1; next < entries.length; next += 1) {
      const [name, value] = entries[next]!;
      if (typeof value !== "string") break;
      if (name in Object.prototype || next >= (limits.parts ?? 1000) || fieldCount + 1 > (limits.fields ?? Infinity))
        break;
      addToFields(next, fieldPart(name, value));
    }
  };

  for (const [index, [name, value]] of entries.entries()) {
    if (index >= (limits.parts ?? 1000)) throw errors.partsLimit();
    if (name in Object.prototype) throw errors.prototypeViolation();
    if (typeof value === "string") {
      fieldCount += 1;
      if (fieldCount > (limits.fields ?? Infinity)) throw errors.fieldsLimit();
      const part = fieldPart(name, value);
      addToFields(index, part);
      yield part;
      continue;
    }
    fileCount += 1;
    if (fileCount > (limits.files ?? Infinity)) throw errors.filesLimit();
    const file = new MultipartFileStream(value, limits.fileSize ?? Infinity, () => addFieldsAfter(index));
    let buffered: Uint8Array | null = null;
    const part: FilePart = {
      type: "file",
      fieldname: name,
      filename: value.name.split(/[\\/]/u).pop() ?? "",
      encoding: "7bit",
      mimetype: new ContentType(value.type).mediaType ?? "text/plain",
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
    addToFields(index, part);
    yield part;
  }
}
