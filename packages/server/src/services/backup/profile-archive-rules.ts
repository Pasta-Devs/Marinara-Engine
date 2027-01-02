// Profile and full-backup archives without the files: the snapshot and warning types, the asset paths an archive may
// hold, the JSON size budget and the restore notes. platform/backup/profile-archive.ts writes and reads the archives.
import type { ExportEnvelope } from "@marinara-engine/shared";
import { BACKUP_FOLDERS, DATA_FOLDERS } from "../../platform/data-layout.js";
import type { ProfileImportAssetStream } from "../../platform/profile-import-staging.js";
import { keyStaysBehind } from "../../platform/secret-cipher.js";
import { ProfileImportRequestError } from "../import/profile-import-errors.js";
import type { ProfileNoodleImportWarning } from "../import/profile-import-noodle.js";
import type { ProfileTableSnapshots } from "./profile-rows.js";

export const PROFILE_ASSET_DIRS = BACKUP_FOLDERS.filter((dirName) => dirName !== DATA_FOLDERS.storage);

export const PROFILE_IMPORT_BODY_LIMIT_BYTES = 256 * 1024 * 1024;

export type ProfileFileAsset = { path: string; data?: string; size: number };
export type ProfileStorageSnapshot = {
  version: 1;
  tables: ProfileTableSnapshots;
  files: ProfileFileAsset[];
};

export type ProfileArchiveTableFile = { path: string; count: number; size: number };
export type ProfileArchiveStorageSnapshot = {
  version: 2;
  tables: Record<string, ProfileArchiveTableFile>;
  files: ProfileFileAsset[];
};

export type ProfileInlineJsonBudget = {
  limitBytes: number;
  estimatedBytes: number;
};
export type ProfileAssetReader<TContents = Buffer | ProfileImportAssetStream> = (
  safePath: string,
) => TContents | null | Promise<TContents | null>;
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

/** A profile that its export format does not fit. `reply` is the answer the page gets, with a code it knows. */
export class ProfileExportRefusedError extends Error {
  constructor(public reply: { error: string; code: string; message: string } & Record<string, unknown>) {
    super(reply.message);
  }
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

export function estimateBase64Length(byteLength: number) {
  return Math.ceil(byteLength / 3) * 4;
}

export function reserveInlineJsonBudget(budget: ProfileInlineJsonBudget | undefined, bytes: number) {
  if (!budget) return;
  budget.estimatedBytes += bytes;
  if (budget.estimatedBytes > budget.limitBytes) {
    throw new ProfileJsonTooLargeError(budget.estimatedBytes);
  }
}

export function isProfileStorageSnapshot(value: unknown): value is ProfileStorageSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ProfileStorageSnapshot>;
  return candidate.version === 1 && !!candidate.tables && typeof candidate.tables === "object";
}

export function isProfileArchiveStorageSnapshot(value: unknown): value is ProfileArchiveStorageSnapshot {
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

export function buildBackupRestoreNotes(omittedEntries: readonly string[] = []) {
  const lines = [
    "Marinara Engine backup",
    "",
    "This archive contains a raw filesystem backup for manual recovery.",
    "Treat it as sensitive: full backups include local secret material such as .encryption-key when that file exists.",
    ...(keyStaysBehind()
      ? [
          "It was made on an iPhone or iPad, which keeps the key to its saved API keys in its own keychain. On another device, enter the API keys again.",
        ]
      : [
          "Restore .encryption-key together with the storage files to keep saved API keys decryptable.",
          "If this install used an ENCRYPTION_KEY environment variable instead of a persisted key file, restore that environment variable separately.",
        ]),
    "",
    "For one-click import inside Marinara:",
    "1. Open Settings -> Import.",
    "2. Use Import profile and select the downloaded backup zip archive.",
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
