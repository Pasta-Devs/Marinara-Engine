// Profile and full-backup archives: the profile tables and the data folder's files written into a stored ZIP, and a
// profile or full backup read back out of one, with the checks on its contents. stored-zip.ts writes and reads the ZIP.
import { extname, join, relative } from "node:path";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import type { Dirent } from "node:fs";
import { chmod, mkdir, copyFile, readFile, readdir, stat, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { StringDecoder } from "node:string_decoder";
import { createInflateRaw, inflateRawSync } from "node:zlib";
import { FILE_BACKED_TABLES, STORAGE_WRITER_LEASE_FILENAME } from "../../db/file-backed-store.js";
import { isProfileCardTable } from "./profile-card-tables.js";
import type { ExportEnvelope } from "@marinara-engine/shared";
import { getDataDir } from "../../utils/data-dir.js";
import { BACKUP_FOLDERS, DATA_FOLDERS } from "../../platform/data-layout.js";
import { getFileStorageDir } from "../../config/runtime-config.js";
import type { DB } from "../../db/connection.js";
import { resolveInside } from "../../utils/security.js";
import { logger } from "../../lib/logger.js";
import { crc32Buffer, finishCrc32, updateCrc32State } from "../../utils/crc32.js";
import { ProfileImportAssetValidationError } from "../import/profile-import-assets.js";
import type { ProfileImportAssetStream } from "../../platform/profile-import-staging.js";
import { ProfileImportRequestError } from "../import/profile-import-errors.js";
import type { ProfileNoodleImportWarning } from "../import/profile-import-noodle.js";
import { getCapabilityService } from "../capability-packages/capability-service-registry.service.js";
import {
  buildProfileTableSnapshot,
  profileTableObjects,
  sanitizeProfileTableRows,
  selectProfileCardTables,
  type ProfileTableSnapshots,
} from "./profile-rows.js";
import {
  finishZipStream,
  getProfileZipEntry,
  getZipEntryCompressedSize,
  getZipEntryUncompressedSize,
  normalizeProfileArchiveEntryPath,
  PRIVATE_FILE_MODE,
  PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES,
  profileArchiveBasePath,
  ProfileArchiveTooLargeError,
  profileArchiveSizeError,
  readProfileArchiveFileRange,
  readProfileZipArchive,
  writeStoredZipArchive,
  writeZipBuffer,
  ZIP64_EOCD_LOCATOR_SIZE,
  ZIP64_EOCD_MIN_SIZE,
  ZIP_EOCD_MIN_SIZE,
  type ProfileZipArchive,
  type ProfileZipEntry,
  type StoredZipEntrySource,
} from "./stored-zip.js";

/** Directories inside DATA_DIR that should be included in every backup. */
export const BACKUP_DIRS = BACKUP_FOLDERS;
const ENCRYPTION_KEY_FILENAME = ".encryption-key";
const PROFILE_ASSET_DIRS = BACKUP_DIRS.filter((dirName) => dirName !== DATA_FOLDERS.storage);

export const PROFILE_IMPORT_BODY_LIMIT_BYTES = 256 * 1024 * 1024;

const LARGE_STORED_IMAGE_EXTENSIONS = new Set([".avif", ".gif", ".jpeg", ".jpg", ".png", ".webp"]);
const LARGE_STORED_VIDEO_EXTENSIONS = new Set([".mov", ".mp4", ".webm"]);
const PROFILE_IMAGE_ASSET_PREFIXES = [
  "avatars/",
  "backgrounds/",
  "custom-emojis/",
  "custom-stickers/",
  "lorebooks/images/",
  "prompts/images/",
  "agents/images/",
  "connections/images/",
  "sprites/",
  "game-assets/backgrounds/",
  "game-assets/sprites/",
] as const;
const PROFILE_VIDEO_ASSET_PREFIXES = [
  "gallery/character-videos/",
  "gallery/persona-videos/",
  "game-scene-videos/",
  "conversation-call-character-videos/",
] as const;

function withOptionalNoodleAutoPostPaused<T>(operation: () => Promise<T>): Promise<T> {
  const service = getCapabilityService<{ pause<TValue>(run: () => Promise<TValue>): Promise<TValue> }>("noodle:backup");
  return service ? service.pause(operation) : operation();
}
const PROFILE_IMPORT_MEMORY_WARNING_BYTES = 512 * 1024 * 1024;

type ProfileFileAsset = { path: string; data?: string; size: number };
export type ProfileStorageSnapshot = {
  version: 1;
  tables: ProfileTableSnapshots;
  files: ProfileFileAsset[];
};

type ProfileArchiveTableFile = { path: string; count: number; size: number };
type ProfileArchiveStorageSnapshot = {
  version: 2;
  tables: Record<string, ProfileArchiveTableFile>;
  files: ProfileFileAsset[];
};

type ProfileStorageSnapshotOptions = {
  inlineFileData?: boolean;
  inlineJsonBudget?: ProfileInlineJsonBudget;
  skipUnreadableFiles?: boolean;
  onSkippedFile?: (path: string) => void;
};
export type ProfileInlineJsonBudget = {
  limitBytes: number;
  estimatedBytes: number;
};
export type ProfileAssetReader<TContents = Buffer | ProfileImportAssetStream> = (
  safePath: string,
) => TContents | null | Promise<TContents | null>;
type ProfileArchiveAssetIndex = Map<string, { entryName: string; expectedSize: number }>;
export type ProfileImportWarning =
  | ProfileNoodleImportWarning
  | { type: "missing_asset"; path: string; message: string }
  | { type: "skipped_asset"; path: string; message: string }
  | {
      type:
        | "connection_credentials_quarantined"
        | "custom_tools_quarantined"
        | "mari_instructions_quarantined"
        | "personal_extensions_quarantined"
        | "custom_themes_quarantined"
        | "persona_rows_skipped";
      message: string;
    };

export type ProfileImportInput = {
  envelope: ExportEnvelope;
  readAsset?: ProfileAssetReader;
  warnings?: ProfileImportWarning[];
  cleanup?: () => Promise<void>;
};

export class ProfileJsonTooLargeError extends Error {
  constructor(public estimatedBytes: number) {
    super("Profile export is too large for JSON");
  }
}

export function resolveBackupDir(dataDir: string, dirName: string) {
  return dirName === DATA_FOLDERS.storage ? getFileStorageDir() : join(dataDir, dirName);
}

function resolvePersistedEncryptionKeyPath(dataDir: string) {
  return resolveInside(dataDir, ENCRYPTION_KEY_FILENAME);
}

export function normalizeProfileAssetPath(pathValue: unknown) {
  if (typeof pathValue !== "string" || !pathValue.trim()) return null;
  if (pathValue.includes("\0")) return null;
  const parts = pathValue.replace(/\\/g, "/").split("/").filter(Boolean);
  if (parts.length < 2) return null;
  if (parts.some((part) => part === "." || part === ".." || part.includes(":"))) return null;
  const normalized = parts.join("/");
  const isAllowedAssetPath = PROFILE_ASSET_DIRS.some(
    (dirName) => normalized === dirName || normalized.startsWith(`${dirName}/`),
  );
  if (!isAllowedAssetPath) return null;
  return normalized;
}

export function getProfileAssetManifestSize(file: unknown, safePath: string) {
  const size = (file as { size?: unknown } | null)?.size;
  if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0) {
    throw new ProfileImportRequestError(`Profile archive asset ${safePath} has an invalid size manifest.`);
  }
  return size;
}

function estimateBase64Length(byteLength: number) {
  return Math.ceil(byteLength / 3) * 4;
}

function reserveInlineJsonBudget(budget: ProfileInlineJsonBudget | undefined, bytes: number) {
  if (!budget) return;
  budget.estimatedBytes += bytes;
  if (budget.estimatedBytes > budget.limitBytes) {
    throw new ProfileJsonTooLargeError(budget.estimatedBytes);
  }
}

export async function readInlineBase64File(filePath: string, budget?: ProfileInlineJsonBudget) {
  const fileStat = await stat(filePath);
  reserveInlineJsonBudget(budget, estimateBase64Length(fileStat.size));
  const buffer = await readFile(filePath);
  return buffer.toString("base64");
}

async function collectProfileAssetFiles(
  dataDir: string,
  options: ProfileStorageSnapshotOptions = {},
): Promise<ProfileFileAsset[]> {
  const files: ProfileFileAsset[] = [];
  const inlineFileData = options.inlineFileData ?? true;

  for (const dirName of PROFILE_ASSET_DIRS) {
    const src = join(dataDir, dirName);
    if (!existsSync(src)) continue;
    const stack = [src];
    while (stack.length > 0) {
      const current = stack.pop()!;
      let directoryEntries: Dirent[];
      try {
        directoryEntries = await readdir(current, { withFileTypes: true });
      } catch (error) {
        if (!options.skipUnreadableFiles) throw error;
        const logError = error instanceof Error ? error : new Error(String(error));
        logger.warn(logError, "[backup] Skipping unreadable profile asset directory: %s", current);
        options.onSkippedFile?.(relative(dataDir, current).split(/[\\/]/g).join("/"));
        continue;
      }
      for (const entry of directoryEntries) {
        const full = join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
          continue;
        }
        if (!entry.isFile()) continue;
        const relPath = [dirName, relative(src, full)].filter(Boolean).join("/").split(/[\\/]/g).join("/");
        const safePath = normalizeProfileAssetPath(relPath);
        if (!safePath) continue;
        let fileStat: Awaited<ReturnType<typeof stat>>;
        try {
          fileStat = await stat(full);
        } catch (error) {
          if (!options.skipUnreadableFiles) throw error;
          const logError = error instanceof Error ? error : new Error(String(error));
          logger.warn(logError, "[backup] Skipping unreadable profile asset: %s", relPath);
          options.onSkippedFile?.(relPath);
          continue;
        }
        const asset: ProfileFileAsset = { path: safePath, size: fileStat.size };
        if (inlineFileData) {
          reserveInlineJsonBudget(options.inlineJsonBudget, estimateBase64Length(fileStat.size));
          const buffer = await readFile(full);
          asset.data = buffer.toString("base64");
        }
        files.push(asset);
      }
    }
  }

  return files;
}

export async function buildProfileStorageSnapshot(
  db: DB,
  options: ProfileStorageSnapshotOptions = {},
): Promise<ProfileStorageSnapshot> {
  // Tables and assets are two separate reads. The NoodleR reserve writes both in one pass, so
  // without holding it still the archive can contain a row whose media bytes are missing, or
  // media no surviving row owns.
  return withOptionalNoodleAutoPostPaused(async () => ({
    version: 1,
    tables: await buildProfileTableSnapshot(db),
    files: await collectProfileAssetFiles(getDataDir(), options),
  }));
}

export function isProfileStorageSnapshot(value: unknown): value is ProfileStorageSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ProfileStorageSnapshot>;
  return candidate.version === 1 && !!candidate.tables && typeof candidate.tables === "object";
}

function isProfileArchiveStorageSnapshot(value: unknown): value is ProfileArchiveStorageSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ProfileArchiveStorageSnapshot>;
  return candidate.version === 2 && !!candidate.tables && typeof candidate.tables === "object";
}

export function addProfileImportWarning(warnings: ProfileImportWarning[], warning: ProfileImportWarning) {
  const warningPath = "path" in warning ? warning.path : undefined;
  if (
    warnings.some(
      (existing) => existing.type === warning.type && ("path" in existing ? existing.path : undefined) === warningPath,
    )
  ) {
    return;
  }
  warnings.push(warning);
}

function profileArchiveEntryPath(basePath: string, safePath: string) {
  return basePath ? `${basePath}/${safePath}` : safePath;
}

function getProfileStorageSnapshotFromEnvelope(envelope: ExportEnvelope) {
  const data = envelope.data as Record<string, unknown>;
  return isProfileStorageSnapshot(data.fileStorage) ? data.fileStorage : null;
}

type CollectProfileAssetZipSourcesOptions = {
  skipFailedFiles?: boolean;
  onSkipped?: (path: string) => void;
};

async function collectProfileAssetZipSources(
  files: ProfileFileAsset[],
  basePath = "",
  options: CollectProfileAssetZipSourcesOptions = {},
) {
  const dataDir = getDataDir();
  const sources: StoredZipEntrySource[] = [];
  const seenEntryNames = new Set<string>();

  for (const file of files) {
    const safePath = normalizeProfileAssetPath(file.path);
    if (!safePath) continue;
    try {
      const inputPath = resolveInside(dataDir, ...safePath.split("/"));
      if (!existsSync(inputPath)) throw new Error("file no longer exists");
      const fileStat = await stat(inputPath);
      if (!fileStat.isFile()) throw new Error("path is not a regular file");
      if (fileStat.size !== file.size) {
        throw new Error(`Profile asset changed while exporting: ${safePath}`);
      }
      const entryName = profileArchiveEntryPath(basePath, safePath);
      if (seenEntryNames.has(entryName)) continue;
      seenEntryNames.add(entryName);
      sources.push({
        entryName,
        filePath: inputPath,
        size: fileStat.size,
        mtime: fileStat.mtime,
        tolerateSourceChanges: options.skipFailedFiles,
        allowLargeStoredEntry: isLargeStoredMediaEntry(entryName),
      });
    } catch (error) {
      if (!options.skipFailedFiles) throw error;
      const logError = error instanceof Error ? error : new Error(String(error));
      logger.warn(logError, "[backup] Omitting profile asset %s from this backup", safePath);
      options.onSkipped?.(safePath);
    }
  }

  return sources;
}

function openProfileTableJsonLines(outputPath: string, tableName: string) {
  const stream = createWriteStream(outputPath, { mode: PRIVATE_FILE_MODE });
  let size = 0;
  let count = 0;
  // The writer can sit open between batches while other I/O runs; a write failure in that gap must
  // not become an unhandled stream error. Keep it and report it on the next write or finish.
  let failure: unknown = null;
  stream.on("error", (error) => {
    failure ??= error;
  });
  const fail = (error: unknown): never => {
    stream.destroy();
    throw error;
  };
  return {
    async write(rows: Array<Record<string, unknown>>) {
      if (failure) fail(failure);
      try {
        for (const row of sanitizeProfileTableRows(tableName, rows)) {
          const line = Buffer.from(`${JSON.stringify(row)}\n`, "utf8");
          await writeZipBuffer(stream, line);
          size += line.length;
          count += 1;
        }
      } catch (error) {
        fail(error);
      }
    },
    async finish() {
      if (failure) fail(failure);
      try {
        await finishZipStream(stream);
      } catch (error) {
        fail(error);
      }
      if (failure) fail(failure);
      return { size, count };
    },
    destroy: () => stream.destroy(),
  };
}

async function writeProfileTableJsonLines(outputPath: string, tableName: string, rows: Array<Record<string, unknown>>) {
  const writer = openProfileTableJsonLines(outputPath, tableName);
  await writer.write(rows);
  return writer.finish();
}

async function buildProfileArchiveSources(
  db: DB,
  basePath: string,
  workingDir: string,
  includeAssets: boolean,
  skipUnreadableAssets = false,
  onSkippedAsset?: (path: string) => void,
) {
  const skippedAssetPaths = new Set<string>();
  const tables: Record<string, ProfileArchiveTableFile> = {};
  const tableSources: StoredZipEntrySource[] = [];
  const tablesDir = join(workingDir, "profile-tables");
  await mkdir(tablesDir, { recursive: true });

  // Chat tables (messages, swipes, memories, ...) are read a few chats at a time and streamed to their
  // files. Selecting them whole loaded the entire library into memory at once, which ran large
  // profiles out of Node's heap during backups, including the automatic one that runs at startup.
  const exportable = FILE_BACKED_TABLES.filter((tableName) => profileTableObjects.has(tableName));
  const chatTableWriters = new Map<string, ReturnType<typeof openProfileTableJsonLines>>();
  const chatTableFiles = new Map<string, { filePath: string; size: number; count: number }>();
  // Scanned rows go to their own files, so an interrupted scan's output never mixes with the
  // whole-table fallback below.
  const scanPath = (tableName: string) => join(tablesDir, `${tableName}.scan.jsonl`);
  const fileStore = db._fileStore;
  if (fileStore?.scanLazyTablesByChat) {
    try {
      const scanned = await fileStore.scanLazyTablesByChat(exportable, async (rowsByTable) => {
        for (const [tableName, rows] of rowsByTable) {
          let writer = chatTableWriters.get(tableName);
          if (!writer) {
            writer = openProfileTableJsonLines(scanPath(tableName), tableName);
            chatTableWriters.set(tableName, writer);
          }
          await writer.write(rows);
        }
      });
      for (const tableName of scanned) {
        const writer = chatTableWriters.get(tableName) ?? openProfileTableJsonLines(scanPath(tableName), tableName);
        chatTableWriters.delete(tableName);
        chatTableFiles.set(tableName, { filePath: scanPath(tableName), ...(await writer.finish()) });
      }
    } finally {
      for (const writer of chatTableWriters.values()) writer.destroy();
    }
  }

  const cardTables = await selectProfileCardTables(db);
  for (const tableName of exportable) {
    const table = profileTableObjects.get(tableName)!;
    const relativePath = `profile-tables/${tableName}.jsonl`;
    const scannedFile = chatTableFiles.get(tableName);
    const outputPath = scannedFile?.filePath ?? join(tablesDir, `${tableName}.jsonl`);
    const { size, count } =
      scannedFile ??
      (await writeProfileTableJsonLines(
        outputPath,
        tableName,
        isProfileCardTable(tableName)
          ? (cardTables[tableName] ?? [])
          : ((await db.select().from(table as any)) as Array<Record<string, unknown>>),
      ));
    tables[tableName] = { path: relativePath, count, size };
    tableSources.push({
      entryName: profileArchiveEntryPath(basePath, relativePath),
      filePath: outputPath,
      size,
    });
  }

  const collectedFiles = await collectProfileAssetFiles(getDataDir(), {
    inlineFileData: false,
    skipUnreadableFiles: skipUnreadableAssets,
    onSkippedFile: (path) => skippedAssetPaths.add(path),
  });
  const assetSources = includeAssets
    ? await collectProfileAssetZipSources(collectedFiles, basePath, {
        skipFailedFiles: skipUnreadableAssets,
        onSkipped: (path) => skippedAssetPaths.add(path),
      })
    : [];
  const files = collectedFiles.filter((file) => !skippedAssetPaths.has(file.path));
  for (const path of skippedAssetPaths) onSkippedAsset?.(path);
  const snapshot: ProfileArchiveStorageSnapshot = { version: 2, tables, files };
  const envelope: ExportEnvelope = {
    type: "marinara_profile",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { fileStorage: snapshot },
  };
  const manifest = Buffer.from(JSON.stringify(envelope, null, 2), "utf8");
  if (manifest.length > PROFILE_IMPORT_BODY_LIMIT_BYTES) {
    throw new ProfileArchiveTooLargeError(
      profileArchiveSizeError("Profile ZIP manifest", manifest.length, PROFILE_IMPORT_BODY_LIMIT_BYTES),
    );
  }

  return [
    { entryName: profileArchiveEntryPath(basePath, "marinara-profile.json"), data: manifest },
    ...tableSources,
    ...assetSources,
  ] satisfies StoredZipEntrySource[];
}

export async function writeNativeProfileZip(db: DB, outputPath: string, skipFailedAssets = false) {
  const workingDir = await mkdtemp(join(tmpdir(), "marinara-profile-tables-"));
  try {
    // Same row/asset consistency requirement as the JSON snapshot above.
    const sources = await withOptionalNoodleAutoPostPaused(() =>
      buildProfileArchiveSources(db, "", workingDir, true, skipFailedAssets),
    );
    await writeStoredZipArchive(outputPath, sources, {
      skipFailedFileEntries: skipFailedAssets,
      entryLimitBytes: Number.MAX_SAFE_INTEGER,
      unlimitedArchiveSize: true,
    });
  } finally {
    await rm(workingDir, { recursive: true, force: true }).catch(() => {});
  }
}

function profileAssetPathFromArchiveEntry(entryName: string) {
  const normalized = normalizeProfileArchiveEntryPath(entryName);
  const parts = normalized.split("/").filter(Boolean);
  const rootOffset = parts[0]?.startsWith("marinara-") ? 1 : 0;
  const root = parts.slice(rootOffset).join("/");
  return normalizeProfileAssetPath(root);
}

function isLargeStoredMediaEntry(entryName: string) {
  const assetPath = profileAssetPathFromArchiveEntry(entryName);
  if (!assetPath) return false;
  const extension = extname(assetPath).toLowerCase();
  if (PROFILE_VIDEO_ASSET_PREFIXES.some((prefix) => assetPath.startsWith(prefix))) {
    return LARGE_STORED_VIDEO_EXTENSIONS.has(extension);
  }
  const isImagePath =
    assetPath.startsWith("gallery/") || PROFILE_IMAGE_ASSET_PREFIXES.some((prefix) => assetPath.startsWith(prefix));
  return isImagePath && LARGE_STORED_IMAGE_EXTENSIONS.has(extension);
}

/** Large entries stay safe to inspect when they are uncompressed files under a known backup directory. */
export function isPermittedLargeStoredBackupEntry(
  entryName: string,
  method: number,
  compressedSize: number,
  size: number,
  entryLimitBytes = PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES,
) {
  if (size <= entryLimitBytes && compressedSize <= entryLimitBytes) return true;
  if (method !== 0 || compressedSize !== size) return false;
  return isLargeStoredMediaEntry(entryName);
}

/** Testable stored-ZIP writer seam used by the backup regression without constructing a complete application DB. */
export async function writeStoredBackupArchiveForRegression(
  outputPath: string,
  sources: Array<{ entryName: string; filePath: string; size: number; tolerateSourceChanges?: boolean }>,
  options: {
    skipFailedFileEntries?: boolean;
    entryLimitBytes?: number;
    unlimitedArchiveSize?: boolean;
    forceZip64?: boolean;
    fullBackup?: boolean;
  } = {},
) {
  return writeStoredZipArchive(
    outputPath,
    sources.map((source) => ({ ...source, allowLargeStoredEntry: isLargeStoredMediaEntry(source.entryName) })),
    options,
  );
}

/** Test seam for ZIP64/full-backup classification without exposing archive internals to routes. */
export async function inspectStoredBackupArchiveForRegression(filePath: string, onEntryMaterialized?: () => void) {
  const zip = await readProfileZipArchive(filePath, onEntryMaterialized);
  return {
    isFullBackup: zip.isFullBackup,
    entries: zip.entries.map((entry) => ({
      entryName: entry.entryName,
      compressedSize: entry.header.compressedSize,
      size: entry.header.size,
      dataOffset: entry.header.dataOffset,
    })),
  };
}

/** Test seam for proving that a production-written large media member can pass the production ZIP reader. */
export async function readStoredBackupAssetForRegression(
  filePath: string,
  entryName: string,
  entryLimitBytes = PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES,
) {
  const zip = await readProfileZipArchive(filePath);
  const entry = getProfileZipEntry(zip, entryName);
  if (!entry || entry.isDirectory) throw new Error(`Backup ZIP is missing ${entryName}`);
  const compressedSize = getZipEntryCompressedSize(entry);
  const size = getZipEntryUncompressedSize(entry);
  if (compressedSize === null || size === null) throw new Error("Backup ZIP entry has an invalid size");
  if (entry.header.method === 0 && compressedSize !== size) {
    throw new Error(`Backup ZIP stored entry size does not match: ${entryName}`);
  }
  if (!isPermittedLargeStoredBackupEntry(entry.entryName, entry.header.method, compressedSize, size, entryLimitBytes)) {
    throw new Error(`Backup ZIP entry is not a permitted stored media asset: ${entryName}`);
  }
  return {
    expectedSize: size,
    read: () => ({
      stream: createReadStream(zip.filePath, {
        start: entry.header.dataOffset,
        end: entry.header.dataOffset + size - 1,
      }),
      expectedCrc32: entry.header.crc32,
    }),
  };
}

async function readProfileArchiveTableRows(
  zip: ProfileZipArchive,
  entry: ProfileZipEntry,
  descriptor: ProfileArchiveTableFile,
  tableName: string,
) {
  const compressedSize = getZipEntryCompressedSize(entry);
  const uncompressedSize = getZipEntryUncompressedSize(entry);
  if (compressedSize === null || uncompressedSize === null || entry.header.method !== 0) {
    throw new ProfileImportRequestError(`Profile table ${tableName} is not a supported stored JSONL entry.`);
  }
  if (uncompressedSize !== descriptor.size || compressedSize !== descriptor.size) {
    throw new ProfileImportRequestError(`Profile table ${tableName} does not match its manifest size.`);
  }
  if (descriptor.size === 0) {
    if (descriptor.count !== 0 || entry.header.crc32 !== crc32Buffer(Buffer.alloc(0))) {
      throw new ProfileImportRequestError(`Profile table ${tableName} failed archive integrity checks.`);
    }
    return [];
  }

  const rows: Array<Record<string, unknown>> = [];
  const stream = createReadStream(zip.filePath, {
    start: entry.header.dataOffset,
    end: entry.header.dataOffset + compressedSize - 1,
  });
  const decoder = new StringDecoder("utf8");
  let pending = "";
  let crcState = 0xffffffff;
  let bytesRead = 0;

  const parseLine = (line: string) => {
    if (!line.trim()) return;
    let row: unknown;
    try {
      row = JSON.parse(line);
    } catch {
      throw new ProfileImportRequestError(`Profile table ${tableName} contains invalid JSONL.`);
    }
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      throw new ProfileImportRequestError(`Profile table ${tableName} contains an invalid row.`);
    }
    rows.push(row as Record<string, unknown>);
  };

  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    crcState = updateCrc32State(crcState, buffer);
    bytesRead += buffer.length;
    pending += decoder.write(buffer);
    let newlineIndex = pending.indexOf("\n");
    while (newlineIndex >= 0) {
      parseLine(pending.slice(0, newlineIndex));
      pending = pending.slice(newlineIndex + 1);
      newlineIndex = pending.indexOf("\n");
    }
    if (Buffer.byteLength(pending, "utf8") > PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES) {
      throw new ProfileImportRequestError(`Profile table ${tableName} contains an oversized row.`);
    }
  }
  pending += decoder.end();
  parseLine(pending);

  if (bytesRead !== descriptor.size || finishCrc32(crcState) !== entry.header.crc32) {
    throw new ProfileImportRequestError(`Profile table ${tableName} failed archive integrity checks.`);
  }
  if (rows.length !== descriptor.count) {
    throw new ProfileImportRequestError(`Profile table ${tableName} does not match its manifest row count.`);
  }
  return rows;
}

async function hydrateProfileArchiveStorageSnapshot(
  zip: ProfileZipArchive,
  basePath: string,
  envelope: ExportEnvelope,
  /** Only these tables are read; the others are left empty. Undo reads just the tables it puts back. */
  onlyTables?: ReadonlySet<string>,
) {
  const data = envelope.data as Record<string, unknown>;
  const archiveSnapshot = data.fileStorage;
  if (!isProfileArchiveStorageSnapshot(archiveSnapshot)) return;

  const tables: ProfileTableSnapshots = {};
  let memoryWarningLogged = false;
  for (const tableName of FILE_BACKED_TABLES) {
    const descriptor = archiveSnapshot.tables[tableName];
    if (!descriptor || (onlyTables && !onlyTables.has(tableName))) {
      tables[tableName] = [];
      continue;
    }
    const expectedPath = `profile-tables/${tableName}.jsonl`;
    if (
      descriptor.path !== expectedPath ||
      !Number.isSafeInteger(descriptor.count) ||
      descriptor.count < 0 ||
      !Number.isSafeInteger(descriptor.size) ||
      descriptor.size < 0
    ) {
      throw new ProfileImportRequestError(`Profile table ${tableName} has an invalid archive manifest.`);
    }
    const entry = getProfileZipEntry(zip, profileArchiveEntryPath(basePath, expectedPath));
    if (!entry || entry.isDirectory) {
      throw new ProfileImportRequestError(`Profile archive is missing table ${tableName}.`);
    }
    const rows = await readProfileArchiveTableRows(zip, entry, descriptor, tableName);
    tables[tableName] = rows;
    const memoryUsage = process.memoryUsage();
    const heapMiB = Math.round(memoryUsage.heapUsed / (1024 * 1024));
    const rssMiB = Math.round(memoryUsage.rss / (1024 * 1024));
    logger.debug(
      "[backup] Hydrated profile table %s (%d rows); heap=%d MiB, rss=%d MiB",
      tableName,
      rows.length,
      heapMiB,
      rssMiB,
    );
    // Hydration currently re-materializes tables; retain peak visibility until imports can consume table streams.
    if (
      !memoryWarningLogged &&
      Math.max(memoryUsage.heapUsed, memoryUsage.rss) >= PROFILE_IMPORT_MEMORY_WARNING_BYTES
    ) {
      memoryWarningLogged = true;
      logger.warn(
        "[backup] Profile import hydration exceeded 512 MiB after table %s; heap=%d MiB, rss=%d MiB",
        tableName,
        heapMiB,
        rssMiB,
      );
    }
  }

  data.fileStorage = {
    version: 1,
    tables,
    files: Array.isArray(archiveSnapshot.files) ? archiveSnapshot.files : [],
  } satisfies ProfileStorageSnapshot;
}

async function readProfileEnvelopeFromArchive(zip: ProfileZipArchive, onlyTables?: ReadonlySet<string>) {
  const profileEntry =
    zip.entries.find((entry) => !entry.isDirectory && entry.entryName === "marinara-profile.json") ??
    zip.entries.find((entry) => !entry.isDirectory && entry.entryName.endsWith("/marinara-profile.json"));

  if (!profileEntry) {
    const sampleEntries = zip.entries
      .filter((entry) => !entry.isDirectory)
      .slice(0, 8)
      .map((entry) => entry.entryName)
      .join(", ");
    throw new ProfileImportRequestError(
      [
        "Profile archive is missing marinara-profile.json.",
        "Select a Marinara profile export or a full backup ZIP downloaded from Settings -> Advanced -> Backups.",
        sampleEntries ? `This ZIP starts with: ${sampleEntries}` : "This ZIP did not contain any readable files.",
      ].join(" "),
    );
  }

  try {
    const profileEntrySize = getZipEntryUncompressedSize(profileEntry);
    if (profileEntrySize === null || profileEntrySize > PROFILE_IMPORT_BODY_LIMIT_BYTES) {
      throw new ProfileImportRequestError(
        profileArchiveSizeError(
          "Profile archive marinara-profile.json",
          profileEntrySize ?? -1,
          PROFILE_IMPORT_BODY_LIMIT_BYTES,
        ),
      );
    }
    const profileBuffer = await readProfileArchiveEntryBuffer(zip, profileEntry, profileEntrySize);
    const envelope = JSON.parse(profileBuffer.toString("utf8")) as ExportEnvelope;
    const basePath = profileArchiveBasePath(profileEntry.entryName);
    await hydrateProfileArchiveStorageSnapshot(zip, basePath, envelope, onlyTables);
    return { envelope, basePath };
  } catch (err) {
    if (err instanceof ProfileImportRequestError) throw err;
    throw new ProfileImportRequestError("Profile archive contains an unreadable marinara-profile.json.");
  }
}

async function readProfileArchiveEntryBuffer(zip: ProfileZipArchive, entry: ProfileZipEntry, expectedSize: number) {
  const compressedSize = getZipEntryCompressedSize(entry);
  const uncompressedSize = getZipEntryUncompressedSize(entry);
  if (compressedSize === null || uncompressedSize === null) {
    throw new ProfileImportRequestError(`Profile archive entry ${entry.entryName} has an invalid size header.`);
  }
  if (compressedSize > PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES || uncompressedSize > PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES) {
    throw new ProfileImportRequestError(
      profileArchiveSizeError(
        entry.entryName,
        Math.max(compressedSize, uncompressedSize),
        PROFILE_ARCHIVE_ENTRY_LIMIT_BYTES,
      ),
    );
  }
  if (uncompressedSize !== expectedSize) {
    throw new ProfileImportRequestError(`Profile archive entry ${entry.entryName} does not match its manifest size.`);
  }

  const compressed = await readProfileArchiveFileRange(
    zip.filePath,
    entry.header.dataOffset,
    compressedSize,
    entry.entryName,
  );
  let data: Buffer;
  if (entry.header.method === 0) {
    data = compressed;
  } else if (entry.header.method === 8) {
    try {
      data = inflateRawSync(compressed, { maxOutputLength: expectedSize });
    } catch {
      throw new ProfileImportRequestError(`Profile archive entry ${entry.entryName} could not be decompressed.`);
    }
  } else {
    throw new ProfileImportRequestError(`Profile archive entry ${entry.entryName} uses an unsupported ZIP method.`);
  }
  if (data.length !== expectedSize) {
    throw new ProfileImportRequestError(`Profile archive entry ${entry.entryName} does not match its manifest size.`);
  }
  if (crc32Buffer(data) !== entry.header.crc32) {
    throw new ProfileImportRequestError(`Profile archive entry ${entry.entryName} failed CRC check.`);
  }
  return data;
}

function validateProfileArchiveAssets(
  zip: ProfileZipArchive,
  basePath: string,
  envelope: ExportEnvelope,
  warnings: ProfileImportWarning[],
) {
  const snapshot = getProfileStorageSnapshotFromEnvelope(envelope);
  const assets: ProfileArchiveAssetIndex = new Map();
  if (!snapshot || !Array.isArray(snapshot.files)) return assets;

  for (const file of snapshot.files) {
    if (typeof file?.data === "string") continue;
    const safePath = normalizeProfileAssetPath(file?.path);
    if (!safePath) continue;
    const entryName = profileArchiveEntryPath(basePath, safePath);
    let expectedSize: number;
    try {
      expectedSize = getProfileAssetManifestSize(file, safePath);
    } catch (error) {
      addProfileImportWarning(warnings, {
        type: "skipped_asset",
        path: safePath,
        message: error instanceof Error ? error.message : `Profile archive asset ${safePath} has an invalid manifest.`,
      });
      continue;
    }
    const entry = getProfileZipEntry(zip, entryName);
    if (!entry || entry.isDirectory) {
      warnings.push({
        type: "missing_asset",
        path: safePath,
        message: `Profile archive is missing ${safePath}. Imported the rest of the profile without that asset.`,
      });
      continue;
    }
    const entrySize = getZipEntryUncompressedSize(entry);
    if (entrySize === null || entrySize !== expectedSize) {
      addProfileImportWarning(warnings, {
        type: "skipped_asset",
        path: safePath,
        message: `Profile archive asset ${safePath} does not match its manifest size.`,
      });
      continue;
    }
    const compressedSize = getZipEntryCompressedSize(entry);
    if (compressedSize === null || (entry.header.method !== 0 && entry.header.method !== 8)) {
      addProfileImportWarning(warnings, {
        type: "skipped_asset",
        path: safePath,
        message: `Profile archive asset ${safePath} uses an unsupported ZIP method.`,
      });
      continue;
    }
    assets.set(safePath, { entryName, expectedSize });
  }
  return assets;
}

async function readProfileArchiveAsset(
  zip: ProfileZipArchive,
  archiveAssets: ProfileArchiveAssetIndex,
  safePath: string,
) {
  try {
    const normalized = normalizeProfileAssetPath(safePath);
    if (!normalized) return null;
    const asset = archiveAssets.get(normalized);
    if (!asset) return null;
    const entry = getProfileZipEntry(zip, asset.entryName);
    if (!entry || entry.isDirectory) return null;
    const compressedSize = getZipEntryCompressedSize(entry);
    if (compressedSize === null || (entry.header.method === 0 && compressedSize !== asset.expectedSize)) {
      throw new ProfileImportRequestError(`Profile archive asset ${safePath} does not match its stored entry size.`);
    }
    if (asset.expectedSize === 0 && entry.header.method === 0) {
      const empty = Buffer.alloc(0);
      if (entry.header.crc32 !== crc32Buffer(empty)) {
        throw new ProfileImportRequestError(`Profile archive asset ${safePath} failed its CRC check.`);
      }
      return empty;
    }
    const source = createReadStream(zip.filePath, {
      start: entry.header.dataOffset,
      end: entry.header.dataOffset + compressedSize - 1,
    });
    let stream: ProfileImportAssetStream["stream"] = source;
    if (entry.header.method === 8) {
      stream = source.compose(createInflateRaw());
    }
    return {
      stream,
      expectedCrc32: entry.header.crc32,
    } satisfies ProfileImportAssetStream;
  } catch (error) {
    if (error instanceof ProfileImportRequestError) {
      throw new ProfileImportAssetValidationError(error.message);
    }
    throw error;
  }
}

/** Read a profile or full-backup ZIP already on disk; the caller owns the file. */
export async function readProfileImportArchive(
  archivePath: string,
  onlyTables?: ReadonlySet<string>,
): Promise<ProfileImportInput> {
  const zip = await readProfileZipArchive(archivePath);
  const { envelope, basePath } = await readProfileEnvelopeFromArchive(zip, onlyTables);
  const warnings: ProfileImportWarning[] = [];
  const archiveAssets = validateProfileArchiveAssets(zip, basePath, envelope, warnings);
  return {
    envelope,
    readAsset: (safePath) => readProfileArchiveAsset(zip, archiveAssets, safePath),
    warnings,
  };
}

/** Test seam for proving which files under a data directory a full backup collects. */
export async function collectBackupDirectorySourcesForRegression(sourceDir: string, entryRoot: string) {
  return (await collectDirectoryZipSources(sourceDir, entryRoot)).map((source) => source.entryName);
}

/** Production-reader seam for proving that a full backup remains loadable by profile import. */
export async function readStoredBackupImportForRegression(filePath: string, safePath: string) {
  const zip = await readProfileZipArchive(filePath);
  const { envelope, basePath } = await readProfileEnvelopeFromArchive(zip);
  const warnings: ProfileImportWarning[] = [];
  const archiveAssets = validateProfileArchiveAssets(zip, basePath, envelope, warnings);
  return {
    isFullBackup: zip.isFullBackup,
    envelope,
    warnings,
    asset: await readProfileArchiveAsset(zip, archiveAssets, safePath),
  };
}

export function buildBackupRestoreNotes(omittedEntries: readonly string[] = []) {
  const lines = [
    "Marinara Engine backup",
    "",
    "This archive contains a raw filesystem backup for manual recovery.",
    "Treat it as sensitive: full backups include local secret material such as .encryption-key when that file exists.",
    "Restore .encryption-key together with the storage files to keep saved API keys decryptable.",
    "If this install used an ENCRYPTION_KEY environment variable instead of a persisted key file, restore that environment variable separately.",
    "",
    "For one-click import inside Marinara:",
    "1. Open Settings -> Import.",
    "2. Use Import Profile and select the downloaded backup zip archive.",
    "3. Keep the ZIP intact so its streamed table shards and assets remain available to the importer.",
    "",
    "The .marinara.json importer is for individual characters, personas, lorebooks, and presets.",
  ];
  if (omittedEntries.length > 0) {
    lines.push(
      "",
      "Warning: this backup completed without the following files because they could not be archived:",
      ...omittedEntries.map((entryName) => `- ${JSON.stringify(entryName)}`),
    );
  }
  return lines.join("\n");
}

export async function copyPersistedEncryptionKey(dataDir: string, backupDir: string) {
  const keyPath = resolvePersistedEncryptionKeyPath(dataDir);
  if (!existsSync(keyPath)) return;
  const destination = join(backupDir, ENCRYPTION_KEY_FILENAME);
  await copyFile(keyPath, destination);
  if (process.platform !== "win32") await chmod(destination, PRIVATE_FILE_MODE);
}

async function collectDirectoryZipSources(
  sourceDir: string,
  entryRoot: string,
  options: { skipUnreadableFiles?: boolean; onSkippedEntry?: (entryName: string) => void } = {},
) {
  const sources: StoredZipEntrySource[] = [];
  if (!existsSync(sourceDir)) return sources;
  const stack = [sourceDir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: Dirent[];
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch (error) {
      if (!options.skipUnreadableFiles) throw error;
      const logError = error instanceof Error ? error : new Error(String(error));
      logger.warn(logError, "[backup] Skipping unreadable ZIP source directory: %s", current);
      const relativePath = relative(sourceDir, current).split(/[\\/]/g).join("/");
      options.onSkippedEntry?.([entryRoot, relativePath].filter(Boolean).join("/"));
      continue;
    }
    for (const entry of entries) {
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) {
        // The writer lease is per-process runtime state; a restored copy blocks startup on another host (#6083).
        if (current === sourceDir && entry.name === STORAGE_WRITER_LEASE_FILENAME) continue;
        stack.push(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;
      const relativePath = relative(sourceDir, fullPath).split(/[\\/]/g).join("/");
      let fileStat: Awaited<ReturnType<typeof stat>>;
      try {
        fileStat = await stat(fullPath);
      } catch (error) {
        if (!options.skipUnreadableFiles) throw error;
        const reason = error instanceof Error ? error : new Error(String(error));
        logger.warn(
          reason,
          "[backup] Skipping unreadable ZIP source during collection: %s/%s",
          entryRoot,
          relativePath,
        );
        options.onSkippedEntry?.(`${entryRoot}/${relativePath}`);
        continue;
      }
      const entryName = `${entryRoot}/${relativePath}`;
      sources.push({
        entryName,
        filePath: fullPath,
        size: fileStat.size,
        mtime: fileStat.mtime,
        tolerateSourceChanges: true,
        allowLargeStoredEntry: isLargeStoredMediaEntry(entryName),
      });
    }
  }
  return sources;
}

export async function writeFullBackupArchive(
  db: DB,
  outputPath: string,
  backupName: string,
  workingDir: string,
  beforeWrite?: (archiveBytes: number) => Promise<void>,
) {
  // The store writes rows to disk on a timer. Flush first, so the raw storage files copied below hold every row.
  await db._fileStore.flush();
  const dataDir = getDataDir();
  const omittedEntries = new Set<string>();
  const filesystemSources: StoredZipEntrySource[] = [];
  for (const dirName of BACKUP_DIRS) {
    const sourceDir = resolveBackupDir(dataDir, dirName);
    filesystemSources.push(
      ...(await collectDirectoryZipSources(sourceDir, `${backupName}/${dirName}`, {
        skipUnreadableFiles: true,
        onSkippedEntry: (entryName) => omittedEntries.add(entryName),
      })),
    );
  }

  // Capture the manifest after filesystem source sizes so a later change makes
  // the writer omit that source instead of creating a manifest-size mismatch.
  const sources = await withOptionalNoodleAutoPostPaused(() =>
    buildProfileArchiveSources(db, backupName, workingDir, false, true, (path) =>
      omittedEntries.add(profileArchiveEntryPath(backupName, path)),
    ),
  );
  sources.push(...filesystemSources);

  const keyPath = resolvePersistedEncryptionKeyPath(dataDir);
  if (existsSync(keyPath)) {
    try {
      const keyStat = await stat(keyPath);
      sources.push({
        entryName: `${backupName}/${ENCRYPTION_KEY_FILENAME}`,
        filePath: keyPath,
        size: keyStat.size,
        mtime: keyStat.mtime,
        tolerateSourceChanges: true,
      });
    } catch (error) {
      const logError = error instanceof Error ? error : new Error(String(error));
      logger.warn(logError, "[backup] Omitting unreadable encryption key from this backup");
      omittedEntries.add(`${backupName}/${ENCRYPTION_KEY_FILENAME}`);
    }
  }

  // Keep this deferred note last so it sees every omission discovered while earlier sources are written.
  sources.push({
    entryName: `${backupName}/RESTORE.txt`,
    buildData: () => Buffer.from(buildBackupRestoreNotes([...omittedEntries]), "utf8"),
  });
  if (beforeWrite) {
    // ponytail: reserve ZIP64 records and every possible omission line; use a shared writer
    // estimator if the ZIP layout or deferred entries beyond RESTORE.txt change.
    let archiveBytes =
      ZIP64_EOCD_MIN_SIZE +
      ZIP64_EOCD_LOCATOR_SIZE +
      ZIP_EOCD_MIN_SIZE +
      Buffer.byteLength(buildBackupRestoreNotes([""]), "utf8");
    for (const source of sources) {
      const payloadBytes =
        "filePath" in source ? source.size : "data" in source ? source.data.length : source.buildData().length;
      const headerBytes = 30 + 20 + 46 + 28 + 24 + 2 * Buffer.byteLength(source.entryName, "utf8");
      const omissionLineBytes = 3 + Buffer.byteLength(JSON.stringify(source.entryName), "utf8");
      archiveBytes += payloadBytes + headerBytes + omissionLineBytes;
    }
    await beforeWrite(archiveBytes);
  }
  await writeStoredZipArchive(outputPath, sources, {
    skipFailedFileEntries: true,
    entryLimitBytes: Number.MAX_SAFE_INTEGER,
    unlimitedArchiveSize: true,
    fullBackup: true,
    onOmittedEntry: (entryName) => omittedEntries.add(entryName),
  });
  return { omittedEntries: [...omittedEntries] };
}
