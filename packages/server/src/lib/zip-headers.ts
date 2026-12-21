// ZIP and ZIP64 headers shared by in-memory exports and on-disk backups.
export const ZIP16_MAX_VALUE = 0xffff;
export const ZIP32_MAX_VALUE = 0xffffffff;

export const ZIP_EOCD_SIGNATURE = 0x06054b50;
export const ZIP64_EOCD_SIGNATURE = 0x06064b50;
export const ZIP64_EOCD_LOCATOR_SIGNATURE = 0x07064b50;
export const ZIP_CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
export const ZIP_LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;
export const ZIP64_EXTRA_FIELD_ID = 0x0001;
export const ZIP_EOCD_MIN_SIZE = 22;
export const ZIP64_EOCD_MIN_SIZE = 56;
export const ZIP64_EOCD_LOCATOR_SIZE = 20;

export type ZipEntryRecord = {
  entryName: string;
  crc32: number;
  size: number;
  /** Absent for stored entries, whose compressed and uncompressed sizes are the same. */
  deflatedSize?: number;
  versionNeeded?: number;
  madeBy?: number;
  attributes?: number;
  localHeaderOffset: number;
  dosTime: number;
  dosDate: number;
  usesDataDescriptor: boolean;
  forceZip64: boolean;
};

export function getZipDosTimeDate(mtime?: Date) {
  const date = mtime ?? new Date();
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  const month = Math.min(12, Math.max(1, date.getMonth() + 1));
  const day = Math.min(31, Math.max(1, date.getDate()));
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

export function assertZipSafeInteger(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Profile ZIP ${label} exceeds the supported size limit.`);
  }
}

function writeZip64Value(buffer: Buffer, value: number, offset: number, label: string) {
  assertZipSafeInteger(value, label);
  buffer.writeBigUInt64LE(BigInt(value), offset);
}

function buildZip64ExtraField(values: Array<{ value: number; label: string }>) {
  if (values.length === 0) return Buffer.alloc(0);
  const extra = Buffer.alloc(4 + values.length * 8);
  extra.writeUInt16LE(ZIP64_EXTRA_FIELD_ID, 0);
  extra.writeUInt16LE(values.length * 8, 2);
  for (const [index, item] of values.entries()) {
    writeZip64Value(extra, item.value, 4 + index * 8, item.label);
  }
  return extra;
}

function zipCompression(record: ZipEntryRecord) {
  const compressedSize = record.deflatedSize ?? record.size;
  const usesZip64Size = record.forceZip64 || record.size >= ZIP32_MAX_VALUE || compressedSize >= ZIP32_MAX_VALUE;
  return { compressedSize, usesZip64Size, method: record.deflatedSize === undefined ? 0 : 8 };
}

export function buildLocalFileHeader(record: ZipEntryRecord) {
  const filename = Buffer.from(record.entryName, "utf8");
  if (filename.length > 0xffff) throw new Error(`Profile ZIP entry name is too long: ${record.entryName}`);
  const { compressedSize, usesZip64Size, method } = zipCompression(record);
  const extra = usesZip64Size
    ? buildZip64ExtraField([
        { value: record.size, label: `${record.entryName} size` },
        { value: compressedSize, label: `${record.entryName} compressed size` },
      ])
    : Buffer.alloc(0);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(ZIP_LOCAL_FILE_HEADER_SIGNATURE, 0);
  header.writeUInt16LE(usesZip64Size ? 45 : (record.versionNeeded ?? 20), 4);
  header.writeUInt16LE(record.usesDataDescriptor ? 0x0808 : 0x0800, 6);
  header.writeUInt16LE(method, 8);
  header.writeUInt16LE(record.dosTime, 10);
  header.writeUInt16LE(record.dosDate, 12);
  header.writeUInt32LE(record.usesDataDescriptor ? 0 : record.crc32, 14);
  header.writeUInt32LE(usesZip64Size ? ZIP32_MAX_VALUE : record.usesDataDescriptor ? 0 : compressedSize, 18);
  header.writeUInt32LE(usesZip64Size ? ZIP32_MAX_VALUE : record.usesDataDescriptor ? 0 : record.size, 22);
  header.writeUInt16LE(filename.length, 26);
  header.writeUInt16LE(extra.length, 28);
  return Buffer.concat([header, filename, extra]);
}

export function buildCentralDirectoryHeader(record: ZipEntryRecord) {
  const filename = Buffer.from(record.entryName, "utf8");
  const { compressedSize, usesZip64Size, method } = zipCompression(record);
  const usesZip64Offset = record.forceZip64 || record.localHeaderOffset >= ZIP32_MAX_VALUE;
  const extraValues: Array<{ value: number; label: string }> = [];
  if (usesZip64Size) {
    extraValues.push(
      { value: record.size, label: `${record.entryName} size` },
      { value: compressedSize, label: `${record.entryName} compressed size` },
    );
  }
  if (usesZip64Offset) {
    extraValues.push({ value: record.localHeaderOffset, label: `${record.entryName} offset` });
  }
  const extra = buildZip64ExtraField(extraValues);
  const header = Buffer.alloc(46);
  header.writeUInt32LE(ZIP_CENTRAL_DIRECTORY_SIGNATURE, 0);
  const version = usesZip64Size || usesZip64Offset ? 45 : (record.versionNeeded ?? 20);
  header.writeUInt16LE(record.madeBy ?? version, 4);
  header.writeUInt16LE(version, 6);
  header.writeUInt16LE(record.usesDataDescriptor ? 0x0808 : 0x0800, 8);
  header.writeUInt16LE(method, 10);
  header.writeUInt16LE(record.dosTime, 12);
  header.writeUInt16LE(record.dosDate, 14);
  header.writeUInt32LE(record.crc32, 16);
  header.writeUInt32LE(usesZip64Size ? ZIP32_MAX_VALUE : compressedSize, 20);
  header.writeUInt32LE(usesZip64Size ? ZIP32_MAX_VALUE : record.size, 24);
  header.writeUInt16LE(filename.length, 28);
  header.writeUInt16LE(extra.length, 30);
  header.writeUInt16LE(0, 32);
  header.writeUInt16LE(0, 34);
  header.writeUInt16LE(0, 36);
  header.writeUInt32LE(record.attributes ?? 0, 38);
  header.writeUInt32LE(usesZip64Offset ? ZIP32_MAX_VALUE : record.localHeaderOffset, 42);
  return Buffer.concat([header, filename, extra]);
}

export function buildStoredZipDataDescriptor(record: ZipEntryRecord) {
  const usesZip64Size = record.forceZip64 || record.size >= ZIP32_MAX_VALUE;
  const descriptor = Buffer.alloc(usesZip64Size ? 24 : 16);
  descriptor.writeUInt32LE(0x08074b50, 0);
  descriptor.writeUInt32LE(record.crc32, 4);
  if (usesZip64Size) {
    writeZip64Value(descriptor, record.size, 8, `${record.entryName} descriptor size`);
    writeZip64Value(descriptor, record.size, 16, `${record.entryName} descriptor compressed size`);
  } else {
    descriptor.writeUInt32LE(record.size, 8);
    descriptor.writeUInt32LE(record.size, 12);
  }
  return descriptor;
}

export function buildEndOfCentralDirectory(
  entryCount: number,
  centralDirectorySize: number,
  centralDirectoryOffset: number,
  zip64RecordOffset: number,
  forceZip64 = false,
) {
  const usesZip64 =
    forceZip64 ||
    entryCount >= ZIP16_MAX_VALUE ||
    centralDirectorySize >= ZIP32_MAX_VALUE ||
    centralDirectoryOffset >= ZIP32_MAX_VALUE;
  const header = Buffer.alloc(ZIP_EOCD_MIN_SIZE);
  header.writeUInt32LE(ZIP_EOCD_SIGNATURE, 0);
  header.writeUInt16LE(0, 4);
  header.writeUInt16LE(0, 6);
  header.writeUInt16LE(usesZip64 ? ZIP16_MAX_VALUE : entryCount, 8);
  header.writeUInt16LE(usesZip64 ? ZIP16_MAX_VALUE : entryCount, 10);
  header.writeUInt32LE(usesZip64 ? ZIP32_MAX_VALUE : centralDirectorySize, 12);
  header.writeUInt32LE(usesZip64 ? ZIP32_MAX_VALUE : centralDirectoryOffset, 16);
  header.writeUInt16LE(0, 20);
  if (!usesZip64) return header;

  const zip64End = Buffer.alloc(ZIP64_EOCD_MIN_SIZE);
  zip64End.writeUInt32LE(ZIP64_EOCD_SIGNATURE, 0);
  writeZip64Value(zip64End, ZIP64_EOCD_MIN_SIZE - 12, 4, "ZIP64 end record size");
  zip64End.writeUInt16LE(45, 12);
  zip64End.writeUInt16LE(45, 14);
  zip64End.writeUInt32LE(0, 16);
  zip64End.writeUInt32LE(0, 20);
  writeZip64Value(zip64End, entryCount, 24, "ZIP64 entries on disk");
  writeZip64Value(zip64End, entryCount, 32, "ZIP64 entry count");
  writeZip64Value(zip64End, centralDirectorySize, 40, "ZIP64 central directory size");
  writeZip64Value(zip64End, centralDirectoryOffset, 48, "ZIP64 central directory offset");

  const locator = Buffer.alloc(ZIP64_EOCD_LOCATOR_SIZE);
  locator.writeUInt32LE(ZIP64_EOCD_LOCATOR_SIGNATURE, 0);
  locator.writeUInt32LE(0, 4);
  writeZip64Value(locator, zip64RecordOffset, 8, "ZIP64 end record offset");
  locator.writeUInt32LE(1, 16);
  return Buffer.concat([zip64End, locator, header]);
}
