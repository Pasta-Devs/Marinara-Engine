// The stored (uncompressed) ZIP and ZIP64 writer and reader behind profile ZIP exports and full backups, with their
// size limits. profile-archive.ts decides what goes into an archive and reads a profile back out of one.
import { createReadStream } from "node:fs";
import type { WriteStream } from "node:fs";
import { open, readFile, stat } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import {
  ZIP16_MAX_VALUE,
  ZIP32_MAX_VALUE,
  ZIP_EOCD_SIGNATURE,
  ZIP64_EOCD_SIGNATURE,
  ZIP64_EOCD_LOCATOR_SIGNATURE,
  ZIP_CENTRAL_DIRECTORY_SIGNATURE,
  ZIP_LOCAL_FILE_HEADER_SIGNATURE,
  ZIP64_EXTRA_FIELD_ID,
  ZIP_EOCD_MIN_SIZE,
  ZIP64_EOCD_MIN_SIZE,
  ZIP64_EOCD_LOCATOR_SIZE,
  type ZipEntryRecord,
  getZipDosTimeDate,
  assertZipSafeInteger,
  buildLocalFileHeader,
  buildCentralDirectoryHeader,
  buildStoredZipDataDescriptor,
  buildEndOfCentralDirectory,
} from "../../lib/zip-headers.js";
import { logger } from "../../lib/logger.js";
import { crc32Buffer, finishCrc32, updateCrc32State } from "../../utils/crc32.js";
import { ProfileImportRequestError } from "../../services/import/profile-import-errors.js";

export { ZIP_EOCD_MIN_SIZE, ZIP64_EOCD_MIN_SIZE, ZIP64_EOCD_LOCATOR_SIZE };

const PROFILE_IMPORT_ARCHIVE_LIMIT_BYTES = 2 * 1024 * 1024 * 1024;
export const PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES = 256 * 1024 * 1024;
const PROFILE_ARCHIVE_CENTRAL_DIRECTORY_LIMIT_BYTES = 8 * 1024 * 1024;
// Full backups also contain the raw per-record storage tree. Keep their metadata bounded, with a
// separate budget from ordinary profile imports; read directory records individually below.
const STORED_BACKUP_CENTRAL_DIRECTORY_LIMIT_BYTES = 32 * 1024 * 1024;
const PROFILE_ARCHIVE_TOTAL_UNCOMPRESSED_LIMIT_BYTES = 2 * 1024 * 1024 * 1024;

export const PRIVATE_FILE_MODE = 0o600;

const ZIP_EOCD_MAX_COMMENT_BYTES = 0xffff;
const ZIP_ENCRYPTED_FLAG = 0x0001;

export type ProfileZipEntry = {
  entryName: string;
  isDirectory: boolean;
  header: {
    method: number;
    crc32: number;
    compressedSize: number;
    size: number;
    dataOffset: number;
  };
};
export type ProfileZipArchive = {
  filePath: string;
  entries: ProfileZipEntry[];
  entriesByName: Map<string, ProfileZipEntry>;
  isFullBackup: boolean;
};
export type StoredZipEntrySource =
  | { entryName: string; data: Buffer; mtime?: Date }
  | { entryName: string; buildData: () => Buffer; mtime?: Date }
  | {
      entryName: string;
      filePath: string;
      size: number;
      mtime?: Date;
      tolerateSourceChanges?: boolean;
      allowLargeStoredEntry?: boolean;
      /**
       * A small file that may be appended to or replaced during the copy: read in one call, so it is one whole version.
       * A stream can't do it on a phone, which refuses an end without a start and loses a replaced file (ESTALE).
       */
      readWhole?: boolean;
    };

export class ProfileArchiveTooLargeError extends Error {}

export function profileArchiveSizeError(label: string, size: number, limit: number) {
  return `${label} is too large for profile ZIP import/export (${size} bytes, limit ${limit} bytes).`;
}

export function getZipEntryUncompressedSize(entry: ProfileZipEntry) {
  const size = entry.header.size;
  return Number.isSafeInteger(size) && size >= 0 ? size : null;
}

export function getZipEntryCompressedSize(entry: ProfileZipEntry) {
  const size = entry.header.compressedSize;
  return Number.isSafeInteger(size) && size >= 0 ? size : null;
}

export function normalizeProfileArchiveEntryPath(entryName: string) {
  return entryName.replace(/\\/g, "/").replace(/^\/+/, "");
}

export function profileArchiveBasePath(profileEntryName: string) {
  const normalized = normalizeProfileArchiveEntryPath(profileEntryName);
  const slashIndex = normalized.lastIndexOf("/");
  return slashIndex >= 0 ? normalized.slice(0, slashIndex) : "";
}

function normalizeStoredZipEntryName(entryName: string) {
  const normalized = normalizeProfileArchiveEntryPath(entryName);
  const parts = normalized.split("/").filter(Boolean);
  if (
    !normalized ||
    normalized.includes("\0") ||
    normalized.endsWith("/") ||
    parts.length === 0 ||
    parts.some((part) => part === "." || part === ".." || part.includes(":"))
  ) {
    throw new Error(`Invalid profile ZIP entry name: ${entryName}`);
  }
  return parts.join("/");
}

function readZip64Value(buffer: Buffer, offset: number, label: string) {
  if (offset < 0 || offset + 8 > buffer.length) {
    throw new ProfileImportRequestError(`Profile archive ${label} has damaged ZIP64 metadata.`);
  }
  const value = buffer.readBigUInt64LE(offset);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ProfileImportRequestError(`Profile archive ${label} exceeds the supported size limit.`);
  }
  return Number(value);
}

async function waitForWritableDrain(stream: WriteStream) {
  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      stream.off("drain", onDrain);
      stream.off("error", onError);
    };
    const onDrain = () => {
      cleanup();
      resolve();
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    stream.once("drain", onDrain);
    stream.once("error", onError);
  });
}

export async function writeZipBuffer(stream: WriteStream, buffer: Buffer) {
  if (!stream.write(buffer)) {
    await waitForWritableDrain(stream);
  }
}

async function writeStoredZipFileEntry(
  output: FileHandle,
  source: StoredZipEntrySource,
  position: number,
  entryLimitBytes: number,
  skipFailedFileEntries: boolean,
  forceZip64: boolean,
  onOmittedEntry?: (entryName: string) => void,
): Promise<{ record: ZipEntryRecord; position: number } | null> {
  const fileSource = "filePath" in source ? source : null;
  const tolerateSourceChanges = fileSource?.tolerateSourceChanges === true;
  const entryStart = position;
  let entryName = source.entryName;
  let sourceHandle: FileHandle | null = null;
  try {
    entryName = normalizeStoredZipEntryName(source.entryName);
    const whole = fileSource?.readWhole ? fileSource.filePath : null;
    const sourceData =
      "data" in source
        ? source.data
        : "buildData" in source
          ? source.buildData()
          : whole
            ? await readFile(whole).catch(() => readFile(whole))
            : null;
    let sourceMtime = source.mtime;
    if (tolerateSourceChanges && !whole) {
      sourceHandle = await open(fileSource!.filePath, "r");
      const currentStat = await sourceHandle.stat();
      if (!currentStat.isFile()) throw new Error(`Profile ZIP source is not a regular file: ${entryName}`);
      if (currentStat.size !== fileSource!.size) {
        throw new Error(`Profile ZIP source changed while exporting: ${entryName}`);
      }
      assertZipSafeInteger(currentStat.size, `${entryName} size`);
      if (currentStat.size > entryLimitBytes) {
        throw new ProfileArchiveTooLargeError(profileArchiveSizeError(entryName, currentStat.size, entryLimitBytes));
      }
      sourceMtime = currentStat.mtime;
    }

    const { dosTime, dosDate } = getZipDosTimeDate(sourceMtime);
    const size = sourceData ? sourceData.length : fileSource!.size;
    assertZipSafeInteger(size, `${entryName} size`);
    if (size > entryLimitBytes) {
      throw new ProfileArchiveTooLargeError(profileArchiveSizeError(entryName, size, entryLimitBytes));
    }
    assertZipSafeInteger(position, `${entryName} offset`);

    const crc32 = sourceData ? crc32Buffer(sourceData) : 0;
    const record: ZipEntryRecord = {
      entryName,
      crc32,
      size,
      localHeaderOffset: position,
      dosTime,
      dosDate,
      usesDataDescriptor: tolerateSourceChanges && !sourceData,
      forceZip64,
    };
    const header = buildLocalFileHeader(record);
    position = await writeZipFileBuffer(output, header, position);

    if (sourceData) {
      position = await writeZipFileBuffer(output, sourceData, position);
    } else if (sourceHandle) {
      let crcState = 0xffffffff;
      let written = 0;
      for await (const chunk of sourceHandle.createReadStream({ autoClose: false })) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        if (written + buffer.length > entryLimitBytes) {
          throw new ProfileArchiveTooLargeError(
            profileArchiveSizeError(entryName, written + buffer.length, entryLimitBytes),
          );
        }
        position = await writeZipFileBuffer(output, buffer, position);
        crcState = updateCrc32State(crcState, buffer);
        written += buffer.length;
      }
      record.crc32 = finishCrc32(crcState);
      record.size = written;
      if (record.size !== fileSource!.size) {
        throw new Error(`Profile ZIP source changed while exporting: ${entryName}`);
      }
      assertZipSafeInteger(record.size, `${entryName} size`);
      assertZipSafeInteger(position, `${entryName} offset`);
      const descriptor = buildStoredZipDataDescriptor(record);
      position = await writeZipFileBuffer(output, descriptor, position);
    } else {
      let crcState = 0xffffffff;
      let written = 0;
      for await (const chunk of createReadStream(fileSource!.filePath)) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        if (written + buffer.length > entryLimitBytes) {
          throw new ProfileArchiveTooLargeError(
            profileArchiveSizeError(entryName, written + buffer.length, entryLimitBytes),
          );
        }
        position = await writeZipFileBuffer(output, buffer, position);
        crcState = updateCrc32State(crcState, buffer);
        written += buffer.length;
      }
      if (written !== fileSource!.size) {
        throw new Error(`Profile ZIP source changed while exporting: ${entryName}`);
      }
      record.crc32 = finishCrc32(crcState);
      record.size = written;
      const localHeaderCrc = Buffer.alloc(4);
      localHeaderCrc.writeUInt32LE(record.crc32, 0);
      await writeZipFileBuffer(output, localHeaderCrc, entryStart + 14);
    }

    return { record, position };
  } catch (error) {
    if (!tolerateSourceChanges || !skipFailedFileEntries) throw error;
    await output.truncate(entryStart);
    const reason = error instanceof Error ? error.message : String(error);
    const logError = error instanceof Error ? error : new Error(reason);
    logger.warn(logError, "[backup] Skipping ZIP source %s because it could not be archived", entryName);
    onOmittedEntry?.(entryName);
    return null;
  } finally {
    await sourceHandle?.close().catch(() => {});
  }
}

async function writeZipFileBuffer(handle: FileHandle, buffer: Buffer, position: number) {
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesWritten } = await handle.write(buffer, offset, buffer.length - offset, position + offset);
    if (bytesWritten === 0) throw new Error("Profile ZIP output stopped accepting data.");
    offset += bytesWritten;
  }
  return position + buffer.length;
}

export async function finishZipStream(stream: WriteStream) {
  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => {
      stream.off("finish", onFinish);
      reject(err);
    };
    const onFinish = () => {
      stream.off("error", onError);
      resolve();
    };
    stream.once("error", onError);
    stream.once("finish", onFinish);
    stream.end();
  });
}

export async function writeStoredZipArchive(
  outputPath: string,
  sources: StoredZipEntrySource[],
  options: {
    skipFailedFileEntries?: boolean;
    entryLimitBytes?: number;
    onOmittedEntry?: (entryName: string) => void;
    unlimitedArchiveSize?: boolean;
    forceZip64?: boolean;
    fullBackup?: boolean;
  } = {},
) {
  const output = await open(outputPath, "w", PRIVATE_FILE_MODE);
  const records: ZipEntryRecord[] = [];
  const omittedEntries: string[] = [];
  const recordOmission = (entryName: string) => {
    omittedEntries.push(entryName);
    options.onOmittedEntry?.(entryName);
  };
  let position = 0;
  let totalUncompressedBytes = 0;
  let centralDirectorySizeEstimate = 0;
  const centralDirectoryLimitBytes = options.fullBackup
    ? STORED_BACKUP_CENTRAL_DIRECTORY_LIMIT_BYTES
    : PROFILE_ARCHIVE_CENTRAL_DIRECTORY_LIMIT_BYTES;
  const archiveLimitBytes = options.unlimitedArchiveSize ? Number.MAX_SAFE_INTEGER : PROFILE_IMPORT_ARCHIVE_LIMIT_BYTES;
  const totalLimitBytes = options.unlimitedArchiveSize
    ? Number.MAX_SAFE_INTEGER
    : PROFILE_ARCHIVE_TOTAL_UNCOMPRESSED_LIMIT_BYTES;

  try {
    // open() sets the mode only on a new file; an existing output file keeps its own until this.
    // Some drives (FAT, exFAT, SMB, NFS) refuse modes, so a refusal is logged and the archive still written.
    if (process.platform !== "win32") {
      await output.chmod(PRIVATE_FILE_MODE).catch((err: unknown) => {
        logger.warn(err, "[backup] Could not apply private permissions to %s", outputPath);
      });
    }
    for (const source of sources) {
      const entryStart = position;
      const canSkip =
        options.skipFailedFileEntries === true && "filePath" in source && source.tolerateSourceChanges === true;
      const ordinaryEntryLimit = options.entryLimitBytes ?? PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES;
      const normalEntryLimit =
        "filePath" in source && source.allowLargeStoredEntry === true
          ? options.unlimitedArchiveSize
            ? Number.MAX_SAFE_INTEGER
            : ZIP32_MAX_VALUE
          : ordinaryEntryLimit;
      const remainingContentBytes = totalLimitBytes - totalUncompressedBytes;
      let normalizedEntryName: string;
      try {
        normalizedEntryName = normalizeStoredZipEntryName(source.entryName);
      } catch (error) {
        if (!canSkip) throw error;
        const logError = error instanceof Error ? error : new Error(String(error));
        logger.warn(logError, "[backup] Omitting ZIP source %s because its entry name is unusable", source.entryName);
        recordOmission(source.entryName);
        continue;
      }
      const filenameBytes = Buffer.byteLength(normalizedEntryName, "utf8");
      const usesDataDescriptor = "filePath" in source && source.tolerateSourceChanges === true;
      const forceZip64 = options.forceZip64 === true;
      const localExtraBytes = forceZip64 ? 20 : 0;
      const descriptorBytes = usesDataDescriptor ? (forceZip64 ? 24 : 16) : 0;
      const centralExtraBytes = forceZip64 ? 28 : 0;
      const endBytes = forceZip64
        ? ZIP64_EOCD_MIN_SIZE + ZIP64_EOCD_LOCATOR_SIZE + ZIP_EOCD_MIN_SIZE
        : ZIP_EOCD_MIN_SIZE;
      const remainingArchiveBytes =
        archiveLimitBytes -
        position -
        (30 + filenameBytes) -
        localExtraBytes -
        descriptorBytes -
        centralDirectorySizeEstimate -
        (46 + filenameBytes) -
        centralExtraBytes -
        endBytes;
      const entryLimit = Math.max(0, Math.min(normalEntryLimit, remainingContentBytes, remainingArchiveBytes));
      const result = await writeStoredZipFileEntry(
        output,
        source,
        position,
        entryLimit,
        options.skipFailedFileEntries === true,
        forceZip64,
        recordOmission,
      );
      if (!result) continue;
      const centralHeaderSize = buildCentralDirectoryHeader(result.record).length;
      const nextTotalBytes = totalUncompressedBytes + result.record.size;
      const nextCentralDirectorySize = centralDirectorySizeEstimate + centralHeaderSize;
      if (nextTotalBytes > totalLimitBytes) {
        const failure = profileArchiveSizeError("Profile ZIP contents", nextTotalBytes, totalLimitBytes);
        await output.truncate(entryStart);
        if (!canSkip) throw new ProfileArchiveTooLargeError(failure);
        logger.warn("[backup] Skipping ZIP source %s: %s", result.record.entryName, failure);
        recordOmission(result.record.entryName);
        continue;
      }
      if (result.position + nextCentralDirectorySize + endBytes > archiveLimitBytes) {
        await output.truncate(entryStart);
        throw new ProfileArchiveTooLargeError(
          profileArchiveSizeError(
            "Profile archive",
            result.position + nextCentralDirectorySize + endBytes,
            archiveLimitBytes,
          ),
        );
      }
      if (nextCentralDirectorySize > centralDirectoryLimitBytes) {
        await output.truncate(entryStart);
        throw new ProfileArchiveTooLargeError(
          profileArchiveSizeError(
            "Profile archive central directory",
            nextCentralDirectorySize,
            centralDirectoryLimitBytes,
          ),
        );
      }
      records.push(result.record);
      totalUncompressedBytes = nextTotalBytes;
      centralDirectorySizeEstimate = nextCentralDirectorySize;
      position = result.position;
    }

    const centralDirectoryOffset = position;
    assertZipSafeInteger(centralDirectoryOffset, "central directory offset");
    for (const record of records) {
      const header = buildCentralDirectoryHeader(record);
      position = await writeZipFileBuffer(output, header, position);
    }
    const centralDirectorySize = position - centralDirectoryOffset;
    assertZipSafeInteger(centralDirectorySize, "central directory size");
    if (centralDirectorySize > centralDirectoryLimitBytes) {
      throw new ProfileArchiveTooLargeError(
        profileArchiveSizeError("Profile archive central directory", centralDirectorySize, centralDirectoryLimitBytes),
      );
    }
    const end = buildEndOfCentralDirectory(
      records.length,
      centralDirectorySize,
      centralDirectoryOffset,
      position,
      options.forceZip64 === true,
    );
    if (position + end.length > archiveLimitBytes) {
      throw new ProfileArchiveTooLargeError(
        profileArchiveSizeError("Profile archive", position + end.length, archiveLimitBytes),
      );
    }
    await writeZipFileBuffer(output, end, position);
    return { omittedEntries };
  } finally {
    await output.close();
  }
}

async function readProfileZipBytes(handle: FileHandle, buffer: Buffer, position: number, label: string) {
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, position + offset);
    if (bytesRead === 0) {
      throw new ProfileImportRequestError(`Profile archive ${label} ended unexpectedly.`);
    }
    offset += bytesRead;
  }
}

export async function readProfileArchiveFileRange(filePath: string, position: number, length: number, label: string) {
  if (!Number.isSafeInteger(position) || position < 0 || !Number.isSafeInteger(length) || length < 0) {
    throw new ProfileImportRequestError(`Profile archive ${label} has an invalid offset.`);
  }
  if (length > PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES) {
    throw new ProfileImportRequestError(profileArchiveSizeError(label, length, PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES));
  }
  const buffer = Buffer.alloc(length);
  if (length === 0) return buffer;
  const handle = await open(filePath, "r");
  try {
    await readProfileZipBytes(handle, buffer, position, label);
    return buffer;
  } finally {
    await handle.close();
  }
}

function findEndOfCentralDirectory(buffer: Buffer) {
  for (let offset = buffer.length - ZIP_EOCD_MIN_SIZE; offset >= 0; offset--) {
    if (buffer.readUInt32LE(offset) !== ZIP_EOCD_SIGNATURE) continue;
    const commentLength = buffer.readUInt16LE(offset + 20);
    if (offset + ZIP_EOCD_MIN_SIZE + commentLength === buffer.length) return offset;
  }
  return -1;
}

function checkedZipSum(left: number, right: number, label: string) {
  if (!Number.isSafeInteger(left) || left < 0 || !Number.isSafeInteger(right) || right < 0) {
    throw new ProfileImportRequestError(`Profile archive ${label} has an invalid size.`);
  }
  const total = left + right;
  if (!Number.isSafeInteger(total)) {
    throw new ProfileImportRequestError(`Profile archive ${label} exceeds the supported size limit.`);
  }
  return total;
}

function readZip64ExtraValues(
  extra: Buffer,
  needs: { size: boolean; compressedSize: boolean; localHeaderOffset: boolean },
) {
  let zip64: Buffer | null = null;
  let offset = 0;
  while (offset < extra.length) {
    if (offset + 4 > extra.length) {
      throw new ProfileImportRequestError("Profile archive central directory extra data is damaged.");
    }
    const id = extra.readUInt16LE(offset);
    const length = extra.readUInt16LE(offset + 2);
    const end = offset + 4 + length;
    if (end > extra.length) {
      throw new ProfileImportRequestError("Profile archive central directory extra data is damaged.");
    }
    if (id === ZIP64_EXTRA_FIELD_ID) {
      if (zip64) throw new ProfileImportRequestError("Profile archive contains duplicate ZIP64 entry metadata.");
      zip64 = extra.subarray(offset + 4, end);
    }
    offset = end;
  }

  if (!needs.size && !needs.compressedSize && !needs.localHeaderOffset) return {};
  if (!zip64) throw new ProfileImportRequestError("Profile archive entry is missing ZIP64 metadata.");
  let valueOffset = 0;
  const values: { size?: number; compressedSize?: number; localHeaderOffset?: number } = {};
  const take = (label: string) => {
    const value = readZip64Value(zip64!, valueOffset, label);
    valueOffset += 8;
    return value;
  };
  if (needs.size) values.size = take("entry size");
  if (needs.compressedSize) values.compressedSize = take("entry compressed size");
  if (needs.localHeaderOffset) values.localHeaderOffset = take("entry offset");
  return values;
}

async function readZipDirectoryMetadata(
  handle: FileHandle,
  archiveSize: number,
  eocdSearch: Buffer,
  eocdOffset: number,
) {
  const eocdAbsoluteOffset = archiveSize - eocdSearch.length + eocdOffset;
  const diskNumber = eocdSearch.readUInt16LE(eocdOffset + 4);
  const centralDirectoryDisk = eocdSearch.readUInt16LE(eocdOffset + 6);
  const entriesOnDisk32 = eocdSearch.readUInt16LE(eocdOffset + 8);
  const totalEntries32 = eocdSearch.readUInt16LE(eocdOffset + 10);
  const centralDirectorySize32 = eocdSearch.readUInt32LE(eocdOffset + 12);
  const centralDirectoryOffset32 = eocdSearch.readUInt32LE(eocdOffset + 16);
  if (diskNumber !== 0 || centralDirectoryDisk !== 0 || entriesOnDisk32 !== totalEntries32) {
    throw new ProfileImportRequestError("Profile archive split ZIP files are not supported.");
  }

  const usesZip64 =
    totalEntries32 === ZIP16_MAX_VALUE ||
    centralDirectorySize32 === ZIP32_MAX_VALUE ||
    centralDirectoryOffset32 === ZIP32_MAX_VALUE;
  if (!usesZip64) {
    return {
      totalEntries: totalEntries32,
      centralDirectorySize: centralDirectorySize32,
      centralDirectoryOffset: centralDirectoryOffset32,
    };
  }

  const locatorOffset = eocdAbsoluteOffset - ZIP64_EOCD_LOCATOR_SIZE;
  if (locatorOffset < 0) throw new ProfileImportRequestError("Profile archive is missing its ZIP64 locator.");
  const locator = Buffer.alloc(ZIP64_EOCD_LOCATOR_SIZE);
  await readProfileZipBytes(handle, locator, locatorOffset, "ZIP64 locator");
  if (
    locator.readUInt32LE(0) !== ZIP64_EOCD_LOCATOR_SIGNATURE ||
    locator.readUInt32LE(4) !== 0 ||
    locator.readUInt32LE(16) !== 1
  ) {
    throw new ProfileImportRequestError("Profile archive ZIP64 locator is damaged or split across disks.");
  }
  const zip64EndOffset = readZip64Value(locator, 8, "ZIP64 end record offset");
  if (checkedZipSum(zip64EndOffset, ZIP64_EOCD_MIN_SIZE, "ZIP64 end record") > locatorOffset) {
    throw new ProfileImportRequestError("Profile archive ZIP64 end record is outside the ZIP file.");
  }
  const zip64End = Buffer.alloc(ZIP64_EOCD_MIN_SIZE);
  await readProfileZipBytes(handle, zip64End, zip64EndOffset, "ZIP64 end record");
  if (zip64End.readUInt32LE(0) !== ZIP64_EOCD_SIGNATURE) {
    throw new ProfileImportRequestError("Profile archive ZIP64 end record is damaged.");
  }
  const zip64RecordSize = readZip64Value(zip64End, 4, "ZIP64 end record size");
  if (zip64RecordSize < ZIP64_EOCD_MIN_SIZE - 12) {
    throw new ProfileImportRequestError("Profile archive ZIP64 end record is too short.");
  }
  if (zip64End.readUInt32LE(16) !== 0 || zip64End.readUInt32LE(20) !== 0) {
    throw new ProfileImportRequestError("Profile archive split ZIP files are not supported.");
  }
  const entriesOnDisk = readZip64Value(zip64End, 24, "ZIP64 entries on disk");
  const totalEntries = readZip64Value(zip64End, 32, "ZIP64 entry count");
  if (entriesOnDisk !== totalEntries) {
    throw new ProfileImportRequestError("Profile archive split ZIP files are not supported.");
  }
  return {
    totalEntries,
    centralDirectorySize: readZip64Value(zip64End, 40, "ZIP64 central directory size"),
    centralDirectoryOffset: readZip64Value(zip64End, 48, "ZIP64 central directory offset"),
  };
}

function isStoredFullBackupArchive(entries: ProfileZipEntry[], archiveSize: number) {
  const profileEntries = entries.filter(
    (entry) => !entry.isDirectory && entry.entryName.endsWith("/marinara-profile.json"),
  );
  if (profileEntries.length !== 1 || entries.some((entry) => entry.entryName === "marinara-profile.json")) return false;
  const profileEntry = profileEntries[0];
  if (!profileEntry) return false;
  const basePath = profileArchiveBasePath(profileEntry.entryName);
  if (!/^marinara-(?:automatic-backup|backup-[A-Za-z0-9_-]+)$/u.test(basePath)) return false;
  if (!entries.some((entry) => !entry.isDirectory && entry.entryName === `${basePath}/RESTORE.txt`)) return false;
  if (entries.some((entry) => entry.entryName !== basePath && !entry.entryName.startsWith(`${basePath}/`)))
    return false;

  let totalStoredBytes = 0;
  const ranges: Array<{ start: number; end: number }> = [];
  for (const entry of entries) {
    const { method, compressedSize, size, dataOffset } = entry.header;
    if (method !== 0 || compressedSize !== size) return false;
    totalStoredBytes = checkedZipSum(totalStoredBytes, size, "stored backup contents");
    if (totalStoredBytes > archiveSize) return false;
    if (size > 0) ranges.push({ start: dataOffset, end: checkedZipSum(dataOffset, size, entry.entryName) });
  }
  ranges.sort((left, right) => left.start - right.start);
  for (let index = 1; index < ranges.length; index++) {
    const current = ranges[index];
    const previous = ranges[index - 1];
    if (current && previous && current.start < previous.end) return false;
  }
  return true;
}

export async function readProfileZipArchive(
  filePath: string,
  onEntryMaterialized?: () => void,
): Promise<ProfileZipArchive> {
  const archiveStat = await stat(filePath);
  if (archiveStat.size < ZIP_EOCD_MIN_SIZE) {
    throw new ProfileImportRequestError("Profile archive is not a valid ZIP file.");
  }

  const handle = await open(filePath, "r");
  try {
    const eocdSearchLength = Math.min(archiveStat.size, ZIP_EOCD_MIN_SIZE + ZIP_EOCD_MAX_COMMENT_BYTES);
    const eocdSearch = Buffer.alloc(eocdSearchLength);
    await readProfileZipBytes(handle, eocdSearch, archiveStat.size - eocdSearchLength, "end record");

    const eocdOffset = findEndOfCentralDirectory(eocdSearch);
    if (eocdOffset < 0) {
      throw new ProfileImportRequestError("Profile archive is missing a ZIP end record.");
    }

    const { totalEntries, centralDirectorySize, centralDirectoryOffset } = await readZipDirectoryMetadata(
      handle,
      archiveStat.size,
      eocdSearch,
      eocdOffset,
    );
    if (centralDirectorySize > STORED_BACKUP_CENTRAL_DIRECTORY_LIMIT_BYTES) {
      throw new ProfileImportRequestError(
        profileArchiveSizeError(
          "Profile archive central directory",
          centralDirectorySize,
          STORED_BACKUP_CENTRAL_DIRECTORY_LIMIT_BYTES,
        ),
      );
    }
    if (checkedZipSum(centralDirectoryOffset, centralDirectorySize, "central directory") > archiveStat.size) {
      throw new ProfileImportRequestError("Profile archive central directory is outside the ZIP file.");
    }
    if (totalEntries > Math.floor(centralDirectorySize / 46)) {
      throw new ProfileImportRequestError("Profile archive central directory entry count is damaged.");
    }

    const largeDirectory = centralDirectorySize > PROFILE_ARCHIVE_CENTRAL_DIRECTORY_LIMIT_BYTES;
    const readDirectory = async (materialize: boolean): Promise<ProfileZipArchive> => {
      const entries: ProfileZipEntry[] = [];
      const entriesByName = new Map<string, ProfileZipEntry>();
      let windowStart = 0;
      let centralWindow = Buffer.alloc(0);
      const readCentral = async (relativeOffset: number, length: number) => {
        if (relativeOffset < windowStart || relativeOffset + length > windowStart + centralWindow.length) {
          windowStart = relativeOffset;
          centralWindow = Buffer.alloc(Math.min(Math.max(64 * 1024, length), centralDirectorySize - relativeOffset));
          await readProfileZipBytes(
            handle,
            centralWindow,
            centralDirectoryOffset + relativeOffset,
            "central directory",
          );
        }
        return centralWindow.subarray(relativeOffset - windowStart, relativeOffset - windowStart + length);
      };
      let backupRoot: string | undefined;
      let backupManifestSeen = false;
      let backupRestoreSeen = false;
      let previousBackupDataEnd = 0;
      let backupStoredBytes = 0;
      let offset = 0;
      for (let index = 0; index < totalEntries; index++) {
        if (offset + 46 > centralDirectorySize) {
          throw new ProfileImportRequestError("Profile archive central directory is damaged.");
        }
        const centralHeader = await readCentral(offset, 46);
        if (centralHeader.readUInt32LE(0) !== ZIP_CENTRAL_DIRECTORY_SIGNATURE) {
          throw new ProfileImportRequestError("Profile archive central directory is damaged.");
        }

        const flags = centralHeader.readUInt16LE(8);
        if ((flags & ZIP_ENCRYPTED_FLAG) !== 0) {
          throw new ProfileImportRequestError("Profile archive encrypted ZIP entries are not supported.");
        }
        const method = centralHeader.readUInt16LE(10);
        const crc32 = centralHeader.readUInt32LE(16);
        const compressedSize32 = centralHeader.readUInt32LE(20);
        const size32 = centralHeader.readUInt32LE(24);
        const fileNameLength = centralHeader.readUInt16LE(28);
        const extraLength = centralHeader.readUInt16LE(30);
        const commentLength = centralHeader.readUInt16LE(32);
        const entryDisk = centralHeader.readUInt16LE(34);
        if (entryDisk !== 0) throw new ProfileImportRequestError("Profile archive split ZIP files are not supported.");
        const localHeaderOffset32 = centralHeader.readUInt32LE(42);
        const nextOffset = offset + 46 + fileNameLength + extraLength + commentLength;
        if (nextOffset > centralDirectorySize) {
          throw new ProfileImportRequestError("Profile archive central directory entry is damaged.");
        }
        const entryMetadata = await readCentral(offset + 46, fileNameLength + extraLength);
        const entryName = entryMetadata.subarray(0, fileNameLength).toString("utf8");
        const normalizedName = normalizeProfileArchiveEntryPath(entryName);
        const zip64Values = readZip64ExtraValues(entryMetadata.subarray(fileNameLength), {
          size: size32 === ZIP32_MAX_VALUE,
          compressedSize: compressedSize32 === ZIP32_MAX_VALUE,
          localHeaderOffset: localHeaderOffset32 === ZIP32_MAX_VALUE,
        });
        const size = zip64Values.size ?? size32;
        const compressedSize = zip64Values.compressedSize ?? compressedSize32;
        const localHeaderOffset = zip64Values.localHeaderOffset ?? localHeaderOffset32;
        if (largeDirectory) {
          const root = normalizedName.split("/")[0] ?? "";
          backupRoot ??= root;
          const manifestEntry = normalizedName === `${root}/marinara-profile.json`;
          // Refuse ordinary archives before materializing their directory. A larger
          // budget requires stored entries under one backup root and its manifest
          // within the ordinary budget. The validation pass also requires RESTORE.txt,
          // which the writer defers until last so its notes include every omission.
          if (
            !/^marinara-(?:automatic-backup|backup-[A-Za-z0-9_-]+)$/u.test(root) ||
            root !== backupRoot ||
            method !== 0 ||
            compressedSize !== size ||
            (normalizedName.endsWith("/marinara-profile.json") && (!manifestEntry || backupManifestSeen)) ||
            (nextOffset > PROFILE_ARCHIVE_CENTRAL_DIRECTORY_LIMIT_BYTES && !backupManifestSeen)
          ) {
            throw new ProfileImportRequestError(
              profileArchiveSizeError(
                "Profile archive central directory",
                centralDirectorySize,
                PROFILE_ARCHIVE_CENTRAL_DIRECTORY_LIMIT_BYTES,
              ),
            );
          }
          backupManifestSeen ||= manifestEntry;
          backupRestoreSeen ||= normalizedName === `${root}/RESTORE.txt`;
        }
        if (checkedZipSum(localHeaderOffset, 30, "local file header") > archiveStat.size) {
          throw new ProfileImportRequestError("Profile archive entry points outside the ZIP file.");
        }
        const localHeader = Buffer.alloc(30);
        await readProfileZipBytes(handle, localHeader, localHeaderOffset, "local file header");
        if (localHeader.readUInt32LE(0) !== ZIP_LOCAL_FILE_HEADER_SIGNATURE) {
          throw new ProfileImportRequestError("Profile archive local file header is damaged.");
        }
        const localFileNameLength = localHeader.readUInt16LE(26);
        const localExtraLength = localHeader.readUInt16LE(28);
        const dataOffset = localHeaderOffset + 30 + localFileNameLength + localExtraLength;
        if (
          !Number.isSafeInteger(dataOffset) ||
          dataOffset < 0 ||
          checkedZipSum(dataOffset, compressedSize, normalizedName || "entry data") > centralDirectoryOffset
        ) {
          throw new ProfileImportRequestError("Profile archive entry data is outside the ZIP file.");
        }
        if (largeDirectory) {
          backupStoredBytes = checkedZipSum(backupStoredBytes, size, "stored backup contents");
          // ponytail: oversized backups retain the writer's physical entry order;
          // reordered directories would need a bounded interval index instead.
          if (localHeaderOffset < previousBackupDataEnd || backupStoredBytes > archiveStat.size) {
            throw new ProfileImportRequestError(
              "Stored backup entries overlap, exceed the archive, or are out of archive order.",
            );
          }
          previousBackupDataEnd = checkedZipSum(dataOffset, size, normalizedName || "entry data");
        }

        if (materialize) {
          const entry: ProfileZipEntry = {
            entryName: normalizedName,
            isDirectory: normalizedName.endsWith("/"),
            header: { method, crc32, compressedSize, size, dataOffset },
          };
          entries.push(entry);
          if (normalizedName && !entriesByName.has(normalizedName)) entriesByName.set(normalizedName, entry);
          onEntryMaterialized?.();
        }
        offset = nextOffset;
      }

      if (offset !== centralDirectorySize) {
        throw new ProfileImportRequestError("Profile archive central directory has unexpected trailing data.");
      }

      const isFullBackup = materialize
        ? isStoredFullBackupArchive(entries, archiveStat.size)
        : backupManifestSeen && backupRestoreSeen;
      if (!isFullBackup && centralDirectorySize > PROFILE_ARCHIVE_CENTRAL_DIRECTORY_LIMIT_BYTES) {
        throw new ProfileImportRequestError(
          profileArchiveSizeError(
            "Profile archive central directory",
            centralDirectorySize,
            PROFILE_ARCHIVE_CENTRAL_DIRECTORY_LIMIT_BYTES,
          ),
        );
      }
      return { filePath, entries, entriesByName, isFullBackup };
    };
    // Validate oversized directories without retaining entry objects first. In
    // particular, a missing last-written RESTORE.txt cannot consume the larger
    // materialization budget. Both passes use the same open file handle.
    if (largeDirectory) await readDirectory(false);
    return await readDirectory(true);
  } finally {
    await handle.close();
  }
}

export function getProfileZipEntry(zip: ProfileZipArchive, entryName: string) {
  return zip.entriesByName.get(normalizeProfileArchiveEntryPath(entryName));
}
