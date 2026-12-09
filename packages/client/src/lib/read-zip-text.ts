const ZIP_END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const ZIP_CENTRAL_DIRECTORY_FILE_HEADER = 0x02014b50;
const ZIP_LOCAL_FILE_HEADER = 0x04034b50;
const MAX_ZIP_BYTES = 256 * 1024 * 1024;
// Engine exports can contain several files per agent/function. Keep the parser
// bounded without rejecting large archives produced by Marinara itself.
const MAX_ZIP_ENTRIES = 8_192;
const MAX_TEXT_ENTRY_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_TEXT_BYTES = 16 * 1024 * 1024;
// Align binary ZIP entry/archive caps with the server's 256 MiB import body limit so
// bulk-exported PNG cards with embedded wardrobe/reference images round-trip without rejection.
const MAX_BINARY_ENTRY_BYTES = 128 * 1024 * 1024;
const MAX_TOTAL_BINARY_BYTES = 256 * 1024 * 1024;

const EXT_TO_MIME: Record<string, string> = {
  ".json": "application/json",
  ".png": "image/png",
  ".md": "text/markdown",
  ".csv": "text/csv",
};

export type ZipReadErrorCode =
  | "tooLarge"
  | "invalid"
  | "tooManyEntries"
  | "entryTooLarge"
  | "contentTooLarge"
  | "unsupportedCompression"
  | "corrupt"
  | "compressionUnsupported";

export class ZipReadError extends Error {
  readonly code: ZipReadErrorCode;
  readonly entryName?: string;

  constructor(code: ZipReadErrorCode, message: string, entryName?: string) {
    super(message);
    this.name = "ZipReadError";
    this.code = code;
    this.entryName = entryName;
  }
}

export function formatZipReadError(
  error: unknown,
  localizeUi: (key: string, options?: Record<string, unknown>) => string,
): string {
  if (error instanceof ZipReadError) {
    return localizeUi(`ui.modals.import.zipError.${error.code}`, { filename: error.entryName ?? "" });
  }
  return error instanceof Error && error.message ? error.message : localizeUi("ui.modals.import.zipUnpackFailed");
}

type ZipTextEntry = {
  path: string;
  text: string;
};

type ZipCentralDirectoryEntry = {
  localHeaderOffset: number;
  compressedSize: number;
  uncompressedSize: number;
  compressionMethod: number;
  crc32: number;
  filename: string;
};

function readUint16(bytes: Uint8Array, offset: number) {
  return bytes[offset]! | (bytes[offset + 1]! << 8);
}

function readUint32(bytes: Uint8Array, offset: number) {
  return (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0;
}

function findEndOfCentralDirectory(bytes: Uint8Array) {
  const minimumOffset = Math.max(0, bytes.length - 22 - 0xffff);
  for (let offset = bytes.length - 22; offset >= minimumOffset; offset--) {
    if (readUint32(bytes, offset) === ZIP_END_OF_CENTRAL_DIRECTORY) return offset;
  }
  return -1;
}

export function isZipFile(file: File) {
  const name = file.name.toLowerCase();
  return name.endsWith(".zip") || file.type === "application/zip" || file.type === "application/x-zip-compressed";
}

export async function readTextFilesFromZip(file: File): Promise<ZipTextEntry[]> {
  const { bytes, entries } = await readZipCentralDirectory(file);
  const textEntries: ZipTextEntry[] = [];
  let totalBytes = 0;
  for (const entry of entries) {
    if (!isPackageTextPath(entry.filename)) continue;
    if (entry.uncompressedSize > MAX_TEXT_ENTRY_BYTES) {
      throw new ZipReadError("entryTooLarge", `Zip entry ${entry.filename} is too large.`, entry.filename);
    }
    const { text, byteLength } = await readZipTextEntry(
      bytes,
      entry,
      Math.min(MAX_TEXT_ENTRY_BYTES, MAX_TOTAL_TEXT_BYTES - totalBytes),
    );
    totalBytes += byteLength;
    if (totalBytes > MAX_TOTAL_TEXT_BYTES) {
      throw new ZipReadError("contentTooLarge", "Zip text content is too large.");
    }
    textEntries.push({
      path: entry.filename.replace(/^\/+/, ""),
      text,
    });
  }
  return textEntries;
}

/**
 * Checks whether a ZIP archive is a single Marinara native `.marinara` package
 * (a root `data.json` containing a valid Marinara v1 export envelope) rather than
 * a batch export archive that merely happens to include a card named `data.json`.
 */
export async function isMarinaraPackageZip(file: File): Promise<boolean> {
  try {
    const { bytes, entries } = await readZipCentralDirectory(file);
    const dataEntry = entries.find((entry) => entry.filename.replace(/^\/+/, "").toLowerCase() === "data.json");
    if (!dataEntry) return false;
    // Large native packages (e.g. embedded gallery/wardrobe images) can exceed MAX_TEXT_ENTRY_BYTES;
    // if data.json is the only JSON file in the archive, keep it intact as a native package instead of unpacking.
    if (dataEntry.uncompressedSize > MAX_TEXT_ENTRY_BYTES) {
      const jsonEntries = entries.filter((entry) => entry.filename.replace(/^\/+/, "").toLowerCase().endsWith(".json"));
      return jsonEntries.length === 1;
    }
    const { text } = await readZipTextEntry(bytes, dataEntry, MAX_TEXT_ENTRY_BYTES);
    const parsed = JSON.parse(text) as Record<string, unknown>;
    return (
      !!parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      parsed.version === 1 &&
      typeof parsed.type === "string" &&
      parsed.type.startsWith("marinara_")
    );
  } catch {
    return false;
  }
}

/**
 * Unpacks files matching `allowedExtensions` (e.g. `[".json", ".png", ".charx", ".marinara"]`)
 * from a batch-exported `.zip` archive into `File` objects, preserving each entry's basename.
 */
export async function readFilesFromZip(
  file: File,
  allowedExtensions: readonly string[],
  options?: { maxEntryBytes?: number; maxTotalBytes?: number },
): Promise<File[]> {
  const normalizedExts = allowedExtensions.map((ext) => ext.toLowerCase());
  const maxEntryBytes = options?.maxEntryBytes ?? MAX_BINARY_ENTRY_BYTES;
  const maxTotalBytes = options?.maxTotalBytes ?? MAX_TOTAL_BINARY_BYTES;
  const { bytes, entries } = await readZipCentralDirectory(file);
  const unpacked: File[] = [];
  let totalBytes = 0;

  for (const entry of entries) {
    const cleanPath = entry.filename.replace(/^\/+/, "");
    if (!cleanPath || cleanPath.endsWith("/") || cleanPath.startsWith("__MACOSX/")) continue;
    const lower = cleanPath.toLowerCase();
    const matchedExt = normalizedExts.find((ext) => lower.endsWith(ext));
    if (!matchedExt) continue;
    if (entry.uncompressedSize > maxEntryBytes) {
      throw new ZipReadError("entryTooLarge", `Zip entry ${entry.filename} is too large.`, entry.filename);
    }
    const decoded = await decodeZipEntry(bytes, entry, Math.min(maxEntryBytes, maxTotalBytes - totalBytes));
    totalBytes += decoded.byteLength;
    if (totalBytes > maxTotalBytes) throw new ZipReadError("contentTooLarge", "Zip content is too large.");
    const basename = cleanPath.split("/").pop() || cleanPath;
    const copy = new Uint8Array(decoded.byteLength);
    copy.set(decoded);
    unpacked.push(
      new File([copy.buffer], basename, {
        type: EXT_TO_MIME[matchedExt] ?? "application/octet-stream",
        lastModified: file.lastModified,
      }),
    );
  }
  return unpacked;
}

async function readZipCentralDirectory(file: File) {
  if (file.size > MAX_ZIP_BYTES) throw new ZipReadError("tooLarge", "Zip file is too large.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const endOffset = findEndOfCentralDirectory(bytes);
  if (endOffset < 0) throw new ZipReadError("invalid", "Invalid zip file");

  const entryCount = readUint16(bytes, endOffset + 10);
  if (entryCount > MAX_ZIP_ENTRIES) throw new ZipReadError("tooManyEntries", "Zip file contains too many entries.");
  const centralDirectoryOffset = readUint32(bytes, endOffset + 16);
  const decoder = new TextDecoder();
  const entries: ZipCentralDirectoryEntry[] = [];

  let offset = centralDirectoryOffset;
  for (let index = 0; index < entryCount; index++) {
    if (offset + 46 > bytes.length) throw new ZipReadError("invalid", "Invalid zip central directory");
    if (readUint32(bytes, offset) !== ZIP_CENTRAL_DIRECTORY_FILE_HEADER) {
      throw new ZipReadError("invalid", "Invalid zip central directory");
    }

    const compressionMethod = readUint16(bytes, offset + 10);
    const crc32 = readUint32(bytes, offset + 16);
    const compressedSize = readUint32(bytes, offset + 20);
    const uncompressedSize = readUint32(bytes, offset + 24);
    const filenameLength = readUint16(bytes, offset + 28);
    const extraLength = readUint16(bytes, offset + 30);
    const commentLength = readUint16(bytes, offset + 32);
    const localHeaderOffset = readUint32(bytes, offset + 42);
    const nextOffset = offset + 46 + filenameLength + extraLength + commentLength;
    if (nextOffset > bytes.length) throw new ZipReadError("invalid", "Invalid zip central directory");
    const filename = decoder.decode(bytes.slice(offset + 46, offset + 46 + filenameLength));
    entries.push({ localHeaderOffset, compressedSize, uncompressedSize, compressionMethod, crc32, filename });

    offset = nextOffset;
  }

  return { bytes, entries };
}

async function decodeZipEntry(bytes: Uint8Array, entry: ZipCentralDirectoryEntry, maxBytes: number) {
  if (maxBytes <= 0) throw new ZipReadError("contentTooLarge", "Zip content is too large.");
  const headerOffset = entry.localHeaderOffset;
  if (readUint32(bytes, headerOffset) !== ZIP_LOCAL_FILE_HEADER) {
    throw new ZipReadError("invalid", "Invalid zip local file header");
  }
  const filenameLength = readUint16(bytes, headerOffset + 26);
  const extraLength = readUint16(bytes, headerOffset + 28);
  const dataOffset = headerOffset + 30 + filenameLength + extraLength;
  const dataEnd = dataOffset + entry.compressedSize;
  if (dataEnd > bytes.length) throw new ZipReadError("corrupt", "Zip entry is truncated", entry.filename);
  const compressed = bytes.slice(dataOffset, dataEnd);
  let decoded: Uint8Array;
  if (entry.compressionMethod === 0) {
    if (compressed.byteLength > maxBytes) {
      throw new ZipReadError("entryTooLarge", `Zip entry ${entry.filename} is too large.`, entry.filename);
    }
    decoded = compressed;
  } else if (entry.compressionMethod === 8) {
    decoded = await inflateDeflateRaw(compressed, entry, maxBytes);
  } else {
    throw new ZipReadError(
      "unsupportedCompression",
      `Zip entry ${entry.filename} uses an unsupported compression method.`,
      entry.filename,
    );
  }
  if (decoded.byteLength !== entry.uncompressedSize) {
    throw new ZipReadError("corrupt", `Zip entry ${entry.filename} has an unexpected size.`, entry.filename);
  }
  if (crc32(decoded) !== entry.crc32) {
    throw new ZipReadError("corrupt", `Zip entry ${entry.filename} failed its checksum.`, entry.filename);
  }
  return decoded;
}

async function readZipTextEntry(bytes: Uint8Array, entry: ZipCentralDirectoryEntry, maxBytes: number) {
  const decoded = await decodeZipEntry(bytes, entry, maxBytes);
  return { text: new TextDecoder().decode(decoded), byteLength: decoded.byteLength };
}

async function inflateDeflateRaw(compressed: Uint8Array, entry: ZipCentralDirectoryEntry, maxBytes: number) {
  const ctor = (
    globalThis as {
      DecompressionStream?: new (format: string) => {
        readable: ReadableStream<Uint8Array>;
        writable: WritableStream<Uint8Array>;
      };
    }
  ).DecompressionStream;
  if (!ctor) {
    throw new ZipReadError(
      "compressionUnsupported",
      `Zip entry ${entry.filename} is compressed; export it without compression before importing.`,
      entry.filename,
    );
  }
  const compressedBuffer = new ArrayBuffer(compressed.byteLength);
  new Uint8Array(compressedBuffer).set(compressed);
  const stream = new Blob([compressedBuffer]).stream().pipeThrough(new ctor("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ZipReadError("entryTooLarge", `Zip entry ${entry.filename} is too large.`, entry.filename);
    }
    chunks.push(value);
  }
  const inflated = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    inflated.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return inflated;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < table.length; n++) {
    let value = n;
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array) {
  let value = 0xffffffff;
  for (const byte of bytes) value = CRC32_TABLE[(value ^ byte) & 0xff]! ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function isPackageTextPath(path: string) {
  const normalized = path.replace(/^\/+/, "").toLowerCase();
  if (!normalized || normalized.endsWith("/")) return false;
  return /\.(json|js|mjs|cjs|css|md|txt|ts|tsx)$/.test(normalized);
}
