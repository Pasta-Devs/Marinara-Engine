import { sep } from "../platform/host-path.js";
import { deflateRawSync } from "../platform/zlib.js";
import { crc32Buffer } from "../utils/crc32.js";
import { normalize } from "../utils/posix-path.js";
import {
  buildCentralDirectoryHeader,
  buildEndOfCentralDirectory,
  buildLocalFileHeader,
  getZipDosTimeDate,
  type ZipEntryRecord,
} from "./zip-headers.js";

/** File-only exports. As in adm-zip, folder names are part of the path, with no extra directory entries. */
export class MemoryZip {
  private readonly files = new Map<string, { key: string; body: Buffer; record: ZipEntryRecord }>();
  private readonly method: "deflate" | "store";

  constructor(method: "deflate" | "store" = "deflate") {
    this.method = method;
  }

  addFile(path: string, data: Buffer): void {
    const entryName = normalize("/" + path.replaceAll("\\", "/")).slice(1);
    if (!entryName || entryName.endsWith("/")) throw new Error("Expected a file name in the ZIP archive");
    // adm-zip stores empty files. The mesh avatar player needs every file stored.
    const deflate = this.method === "deflate" && data.length > 0;
    const body = deflate ? deflateRawSync(data) : data;
    // Replacing an entry keeps its original timestamp and position.
    const { dosTime, dosDate } = this.files.get(entryName)?.record ?? getZipDosTimeDate();
    const record: ZipEntryRecord = {
      entryName,
      dosTime,
      dosDate,
      crc32: crc32Buffer(data),
      size: data.length,
      deflatedSize: deflate ? body.length : undefined,
      localHeaderOffset: 0,
      usesDataDescriptor: false,
      forceZip64: false,
      versionNeeded: deflate ? 20 : 10,
      // ZIP 2.0 on Windows or Unix, with the regular-file mode in the high 16 bits.
      madeBy: sep === "\\" ? 0x0a14 : 0x0314,
      attributes: 0o100644 * 0x10000,
    };
    this.files.set(entryName, { key: entryName.toLowerCase(), body, record });
  }

  toBuffer(): Buffer {
    const parts: Buffer[] = [];
    const directory: Buffer[] = [];
    let offset = 0;
    let directorySize = 0;
    // adm-zip orders both the local records and the central directory by the lowercased names.
    const files = [...this.files.values()].sort((a, b) => a.key.localeCompare(b.key));
    for (const { body, record } of files) {
      record.localHeaderOffset = offset;
      const header = buildLocalFileHeader(record);
      parts.push(header, body);
      offset += header.length + body.length;
      const central = buildCentralDirectoryHeader(record);
      directory.push(central);
      directorySize += central.length;
    }
    const end = buildEndOfCentralDirectory(files.length, directorySize, offset, offset + directorySize);
    return Buffer.concat([...parts, ...directory, end]);
  }
}
