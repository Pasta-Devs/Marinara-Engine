import { embedLorebookImages, LOREBOOK_EXPORT_IMAGE_MAX_BYTES } from "../services/lorebook/lorebook-images.js";
import { embedCardReferenceImages, embedExportedWardrobeImages } from "../services/lorebook/wardrobe-images.js";
import { personaWriteFromEncoded } from "../services/personas/persona-card-storage.js";
import { flatPersonaRow } from "../services/storage/characters.storage.js";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { Transform } from "node:stream";
import { join } from "node:path";
import { createReadStream, createWriteStream, existsSync, readdirSync, statSync } from "node:fs";
import { chmod, cp, mkdir, readdir, writeFile, stat, statfs, mkdtemp, rm, rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pipeline } from "node:stream/promises";
import { randomBytes } from "node:crypto";
import AdmZip from "adm-zip";
import { FILE_BACKED_TABLES, STORAGE_WRITER_LEASE_FILENAME, isLazyUnitTable } from "../db/file-backed-store.js";
import { migrateLegacyNoodleAccountRow } from "../db/noodle-platform-migration.js";
import { migrateLegacyPersonaRow } from "../db/persona-card-migration.js";
import { LEGACY_PERSONA_TABLE_NAMES, type LegacyPersonaTableName } from "../db/legacy-persona-tables.js";
import { eq } from "../db/file-query.js";
import { isSameMovedRow, mapLegacyPersonaRow } from "../db/persona-library-migration.js";
import { migrateLegacyNoodlePostAccessRow } from "../db/noodle-access-migration.js";
import * as schema from "../db/schema/index.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import { createLorebooksStorage } from "../services/storage/lorebooks.storage.js";
import { stPosition, stSelectiveLogic } from "../services/lorebook/character-book-sync.js";
import { createPromptsStorage } from "../services/storage/prompts.storage.js";
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import { createThemesStorage } from "../services/storage/themes.storage.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { linkConnectionAccounts } from "../services/storage/connection-accounts.storage.js";
import { loadFeatureSettings } from "../services/features/feature-settings.js";
import {
  canReparentFolder,
  isStockMarinaraUniversalPreset,
  type ExportEnvelope,
  parseLorebookDecisionActivation,
  restoreBakedGreetingImages,
  normalizeNameAliases,
} from "@marinara-engine/shared";
import { writeFileAtomic } from "../utils/atomic-write.js";
import { getDataDir } from "../utils/data-dir.js";
import { DATA_FOLDERS, dataPath } from "../platform/data-layout.js";
import { uniqueExportName } from "../utils/export-stream.js";
import { getProfileExportJsonLimitSetting } from "../config/runtime-config.js";
import { normalizeTimestampOverrides } from "../services/import/import-timestamps.js";
import { flushDB, type DB } from "../db/connection.js";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { BACKUP_RATE_LIMIT } from "../middleware/rate-limit.js";
import { startSseKeepalive } from "./generate/sse.js";
import { assertInsideDir, resolveInside, safeCompareString, toSafeExportName } from "../utils/security.js";
import { logger } from "../lib/logger.js";
import { ProfileImportAssetValidationError } from "../services/import/profile-import-assets.js";
import {
  cleanupStagedProfileAssets,
  promoteStagedProfileAssets,
  rollbackPromotedProfileAssets,
  stageProfileImportAssets,
  type ProfileImportAssetInput,
  type StagedProfileImportAssets,
} from "../platform/profile-import-staging.js";
import { ProfileImportRequestError } from "../services/import/profile-import-errors.js";
import { planProfileNoodleImport } from "../services/import/profile-import-noodle.js";
import { getCapabilityService } from "../services/capability-packages/capability-service-registry.service.js";
import { personalServerExtensionRuntime } from "../services/extensions/personal-server-extension-runtime.js";
import {
  AUTOMATIC_BACKUP_FILENAME,
  automaticBackupArchiveFilename,
  automaticBackupExists,
  automaticBackupFreeSpaceError,
  normalizeAutomaticBackupRetentionCount,
  parseAutomaticBackupRetentionCount,
  pruneAutomaticBackupFiles,
} from "../services/backup/automatic-backup-retention.js";
import { notFound } from "../utils/not-found.js";
import {
  buildProfileUpdateSet,
  isPortableProfileSetting,
  normalizeProfilePromptPresetRow,
  planProfileApiConnectionImports,
  planProfileConnectionAccountImports,
  PROFILE_IMPORT_UNDO_SETTING,
  PROFILE_LOCAL_DESTINATION_ROWS,
  profileTableObjects,
  quarantineProfileCustomToolRow,
  quarantineProfileMariInstructionRow,
  quarantineProfilePersonalExtensionRow,
  quarantineProfileThemeRow,
  redactAgentSecrets,
  schemaPrimaryKeyColumn,
  withProfileLocalDestinations,
  type ProfileApiConnectionImportPlan,
  type ProfileTableSnapshots,
} from "../services/backup/profile-rows.js";
import { PRIVATE_FILE_MODE, ProfileArchiveTooLargeError } from "../services/backup/stored-zip.js";
import {
  addProfileImportWarning,
  BACKUP_DIRS,
  buildBackupRestoreNotes,
  buildProfileStorageSnapshot,
  copyPersistedEncryptionKey,
  getProfileAssetManifestSize,
  isProfileStorageSnapshot,
  normalizeProfileAssetPath,
  PROFILE_IMPORT_BODY_LIMIT_BYTES,
  ProfileJsonTooLargeError,
  readInlineBase64File,
  readProfileImportArchive,
  resolveBackupDir,
  writeFullBackupArchive,
  writeNativeProfileZip,
  type ProfileAssetReader,
  type ProfileImportInput,
  type ProfileImportWarning,
  type ProfileInlineJsonBudget,
  type ProfileStorageSnapshot,
} from "../services/backup/profile-archive.js";

// Moved to services/backup; kept here for the callers that import them from this file.
export {
  buildProfileUpdateSet,
  normalizeProfilePromptPresetRow,
  quarantineProfileApiConnectionRow,
  quarantineProfileConnectionAccountRow,
  quarantineProfileCustomToolRow,
  quarantineProfileMariInstructionRow,
  quarantineProfilePersonalExtensionRow,
  quarantineProfileThemeRow,
  sanitizeProfileTableRows,
  withProfileLocalDestinations,
} from "../services/backup/profile-rows.js";
export {
  buildBackupRestoreNotes,
  collectBackupDirectorySourcesForRegression,
  inspectStoredBackupArchiveForRegression,
  isPermittedLargeStoredBackupEntry,
  readStoredBackupAssetForRegression,
  readStoredBackupImportForRegression,
  writeStoredBackupArchiveForRegression,
} from "../services/backup/profile-archive.js";

const PRIVATE_DIRECTORY_MODE = 0o700;

async function hardenPrivateBackupTree(rootPath: string): Promise<void> {
  if (process.platform === "win32" || !existsSync(rootPath)) return;
  try {
    await chmod(rootPath, PRIVATE_DIRECTORY_MODE);
    const entries = await readdir(rootPath, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(rootPath, entry.name);
      if (entry.isDirectory()) await hardenPrivateBackupTree(path);
      else if (entry.isFile()) await chmod(path, PRIVATE_FILE_MODE);
    }
  } catch (err) {
    logger.warn(err, "[backup] Could not apply private permissions to %s", rootPath);
  }
}

const PROFILE_EXPORT_JSON_TOO_LARGE_CODE = "PROFILE_EXPORT_JSON_TOO_LARGE";
const AUTOMATIC_BACKUP_SETTINGS_KEY = "automatic_backup";
/**
 * Safety copies are named `marinara-before-import-<time>-<id>.zip`, so a new copy never replaces the
 * one the Undo record names. The time sorts by name, newest last.
 */
const PRE_IMPORT_BACKUP_PATTERN = /^marinara-before-import-[0-9TZ-]+-[0-9a-f]{8}\.zip$/u;

/** Root folder inside the safety copy; it must match the `marinara-backup-*` shape the backup reader accepts. */
const PRE_IMPORT_BACKUP_ROOT = "marinara-backup-before-import";
const AUTOMATIC_BACKUP_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const AUTOMATIC_BACKUP_OMISSION_HISTORY_LIMIT = 1_000;
const AUTOMATIC_BACKUP_OMISSION_HISTORY_BYTES = 256 * 1024;

let profileImportLifecycleTail = Promise.resolve();
let automaticBackupLifecycleTail = Promise.resolve();

type AutomaticBackupFrequency = "daily" | "weekly" | "monthly";
type AutomaticBackupSettings = {
  enabled: boolean;
  frequency: AutomaticBackupFrequency;
  retentionCount: number;
  lastBackupAt: string | null;
  lastError: string | null;
  lastOmittedEntries: string[];
};

/** Optional private boundary of the active Long-Term Memory package's runtime service. */
type LongTermMemoryVaultRuntime = {
  withVaultMutation?: <T>(operation: () => Promise<T>) => Promise<T>;
};

export function buildPreparedBackupDownloadUrl(jobId: string, token: string): string {
  return `/api/backup/download/file/${encodeURIComponent(jobId)}?token=${encodeURIComponent(token)}`;
}

export function isPreparedBackupDownloadTokenValid(expected: string, provided: unknown): boolean {
  return typeof provided === "string" && provided.length > 0 && safeCompareString(provided, expected);
}

export function limitAutomaticBackupOmissionHistory(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const entries: string[] = [];
  let bytes = 0;
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const entryBytes = Buffer.byteLength(entry, "utf8");
    if (bytes + entryBytes > AUTOMATIC_BACKUP_OMISSION_HISTORY_BYTES) break;
    entries.push(entry);
    bytes += entryBytes;
    if (entries.length >= AUTOMATIC_BACKUP_OMISSION_HISTORY_LIMIT) break;
  }
  return entries;
}

function normalizeAutomaticBackupSettings(value: unknown): AutomaticBackupSettings {
  const candidate = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const frequency: AutomaticBackupFrequency =
    candidate.frequency === "weekly" || candidate.frequency === "monthly" ? candidate.frequency : "daily";
  return {
    enabled: candidate.enabled === true,
    frequency,
    retentionCount: normalizeAutomaticBackupRetentionCount(candidate.retentionCount),
    lastBackupAt: typeof candidate.lastBackupAt === "string" ? candidate.lastBackupAt : null,
    lastError: typeof candidate.lastError === "string" ? candidate.lastError : null,
    lastOmittedEntries: limitAutomaticBackupOmissionHistory(candidate.lastOmittedEntries),
  };
}

function automaticBackupPeriodMs(frequency: AutomaticBackupFrequency) {
  if (frequency === "weekly") return 7 * 24 * 60 * 60 * 1000;
  if (frequency === "monthly") return 30 * 24 * 60 * 60 * 1000;
  return 24 * 60 * 60 * 1000;
}

function automaticBackupNextAt(settings: AutomaticBackupSettings) {
  if (!settings.enabled) return null;
  const lastBackupMs = settings.lastBackupAt ? Date.parse(settings.lastBackupAt) : Number.NaN;
  return new Date(
    Number.isFinite(lastBackupMs) ? lastBackupMs + automaticBackupPeriodMs(settings.frequency) : Date.now(),
  ).toISOString();
}

/** Serialize database replacement, asset promotion, and failure recovery as one import lifecycle. */
async function withProfileImportLifecycleLock<T>(task: () => Promise<T>): Promise<T> {
  const predecessor = profileImportLifecycleTail;
  let release: () => void = () => undefined;
  profileImportLifecycleTail = new Promise<void>((resolve) => {
    release = resolve;
  });
  await predecessor;
  try {
    return await task();
  } finally {
    release();
  }
}

/** Serialize automatic backup rotation and retention pruning against the same archive directory. */
async function withAutomaticBackupLifecycleLock<T>(task: () => Promise<T>): Promise<T> {
  const predecessor = automaticBackupLifecycleTail;
  let release: () => void = () => undefined;
  automaticBackupLifecycleTail = new Promise<void>((resolve) => {
    release = resolve;
  });
  await predecessor;
  try {
    return await task();
  } finally {
    release();
  }
}

/** Resolve the directory shared by automatic archives and user-created backup folders. */
function getBackupsRoot(): string {
  return dataPath(getDataDir(), "backups");
}

function normalizeLorebookScope(value: unknown): { mode: "all" | "disabled" | "specific"; chatIds: string[] } {
  if (!value || typeof value !== "object") return { mode: "all", chatIds: [] };
  const raw = value as Record<string, unknown>;
  const mode = raw.mode === "disabled" || raw.mode === "specific" ? raw.mode : "all";
  const chatIds = Array.isArray(raw.chatIds)
    ? raw.chatIds.filter((chatId): chatId is string => typeof chatId === "string" && chatId.trim().length > 0)
    : [];
  return { mode, chatIds: Array.from(new Set(chatIds)) };
}

type ExportFormat = "native" | "compatible" | "zip";

/** What one import wrote: row keys by table, and file paths. Undo restores only these from the safety copy. */
type ProfileImportWrites = { rows: Record<string, string[]>; files: string[] };
type ProfileImportUndoRecord = ProfileImportWrites & { copy: string };

type ProfileExportEnvelopeOptions = {
  includeFileStorage?: boolean;
  inlineFileData?: boolean;
  includeLegacyAvatarBase64?: boolean;
  inlineJsonBudget?: ProfileInlineJsonBudget;
};

type ProfileImportStats = {
  characters: number;
  personas: number;
  lorebooks: number;
  presets: number;
  agents: number;
  themes: number;
  chats?: number;
  messages?: number;
  connections?: number;
  customTools?: number;
  mariInstructions?: number;
  personalExtensions?: number;
  files?: number;
  tables?: Record<string, number>;
};
type ProfileImportProgress = {
  phase: string;
  label: string;
  completedItems: number;
  totalItems: number;
  imported: ProfileImportStats;
};
type ProfileImportProgressReporter = (progress: ProfileImportProgress) => void;

function sendProfileImportRequestError(reply: FastifyReply, err: ProfileImportRequestError) {
  const message = err.message || "Profile import file could not be read.";
  return reply.status(400).send({ error: "Invalid profile export", message });
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      return value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function stRole(value: unknown): number {
  return value === "user" ? 1 : value === "assistant" ? 2 : 0;
}

function buildCompatibleLorebookExport(lb: Record<string, any>) {
  const entries: Record<string, Record<string, unknown>> = {};
  (Array.isArray(lb.entries) ? lb.entries : []).forEach((entry: Record<string, unknown>, index: number) => {
    entries[String(index)] = {
      uid: index,
      key: asStringArray(entry.keys),
      keysecondary: asStringArray(entry.secondaryKeys),
      comment: String(entry.name ?? `Entry ${index + 1}`),
      content: String(entry.content ?? ""),
      disable: entry.enabled === false,
      constant: entry.constant === true,
      selective: entry.selective === true,
      selectiveLogic: stSelectiveLogic(entry.selectiveLogic),
      order: Number(entry.order ?? 100),
      position: stPosition(entry.position),
      outletName: String(entry.outletName ?? ""),
      depth: Number(entry.depth ?? 4),
      probability: entry.probability ?? null,
      scanDepth: entry.scanDepth ?? null,
      matchWholeWords: entry.matchWholeWords === true,
      caseSensitive: entry.caseSensitive === true,
      role: stRole(entry.role),
      group: String(entry.group ?? ""),
      groupWeight: entry.groupWeight ?? null,
      sticky: entry.sticky ?? null,
      cooldown: entry.cooldown ?? null,
      delay: entry.delay ?? null,
      useRegex: entry.useRegex === true,
      preventRecursion: entry.preventRecursion === true,
      excludeRecursion: entry.excludeRecursion === true,
      delayUntilRecursion: entry.delayUntilRecursion === true,
      extensions: { marinaraImages: entry.images ?? [] },
      ...parseLorebookDecisionActivation(entry),
    };
  });

  return {
    name: String(lb.name ?? "Lorebook"),
    characterId: lb.characterId ?? null,
    personaId: lb.personaId ?? null,
    chatId: lb.chatId ?? null,
    extensions: {
      marinara: {
        exportedAt: new Date().toISOString(),
        source: "Marinara Engine compatibility export",
      },
    },
    entries,
  };
}

async function buildCompatibleProfileZip(app: FastifyInstance) {
  const envelope = await buildProfileExportEnvelope(app, {
    includeFileStorage: false,
    includeLegacyAvatarBase64: false,
  });
  const data = envelope.data as Record<string, any>;
  const zip = new AdmZip();
  // Folder prefixes differ, so one set keeps every name in the archive unique.
  const usedNames = new Set<string>();
  const exportBudget = { remainingBytes: LOREBOOK_EXPORT_IMAGE_MAX_BYTES };

  for (const [index, character] of (Array.isArray(data.characters) ? data.characters : []).entries()) {
    // The embedded lorebook's pictures and the wardrobe's (#10239), as a single card export carries them.
    const embedded = await embedCardReferenceImages(
      typeof character.data === "string" ? JSON.parse(character.data) : character.data,
      exportBudget,
    );
    // Compatible cards carry no gallery, so baked greeting images go back to their web links (#7221).
    const charData = embedded ? restoreBakedGreetingImages(embedded) : embedded;
    if (charData?.extensions && typeof charData.extensions === "object") delete charData.extensions.bakedGreetingImages;
    zip.addFile(
      uniqueExportName(
        usedNames,
        `characters/${toSafeExportName(String(charData?.name ?? "character"), `character-${index + 1}`)}`,
        "json",
      ),
      Buffer.from(JSON.stringify({ spec: "chara_card_v2", spec_version: "2.0", data: charData }, null, 2), "utf8"),
    );
  }

  for (const [index, persona] of (Array.isArray(data.personas) ? data.personas : []).entries()) {
    const {
      id: _id,
      createdAt: _createdAt,
      updatedAt: _updatedAt,
      avatarPath: _avatarPath,
      avatarBase64: _avatarBase64,
      isActive: _isActive,
      ...flatPersona
    } = persona as Record<string, unknown>;
    // The wardrobe as an object with its pictures embedded, like a persona's own export (#10239).
    const personaData = await embedExportedWardrobeImages(flatPersona, exportBudget);
    zip.addFile(
      uniqueExportName(
        usedNames,
        `personas/${toSafeExportName(String(personaData.name ?? "persona"), `persona-${index + 1}`)}`,
        "json",
      ),
      Buffer.from(JSON.stringify(personaData, null, 2), "utf8"),
    );
  }

  for (const [index, lorebook] of (Array.isArray(data.lorebooks) ? data.lorebooks : []).entries()) {
    zip.addFile(
      uniqueExportName(
        usedNames,
        `lorebooks/${toSafeExportName(String(lorebook.name ?? "lorebook"), `lorebook-${index + 1}`)}`,
        "json",
      ),
      Buffer.from(
        JSON.stringify(
          buildCompatibleLorebookExport({
            ...lorebook,
            entries: await embedLorebookImages(lorebook.entries ?? [], exportBudget),
          }),
          null,
          2,
        ),
        "utf8",
      ),
    );
  }

  return zip;
}

function resolveAvatarWritePath(dataDir: string, avatarPath: unknown) {
  if (typeof avatarPath !== "string" || !avatarPath.trim()) return null;
  const filename = avatarPath.split("?")[0]?.split("/").filter(Boolean).pop();
  if (!filename) return null;
  return assertInsideDir(dataPath(dataDir, "avatars"), dataPath(dataDir, "avatars", filename));
}

function resolveProfileExportFilePath(dataDir: string, filePath: unknown) {
  if (typeof filePath !== "string" || !filePath.trim()) return null;
  const cleanPath = filePath.split("?")[0];
  if (!cleanPath) return null;
  try {
    return resolveInside(dataDir, cleanPath);
  } catch {
    return null;
  }
}

function buildProfileImportStats(tableCounts: Record<string, number>, files: number) {
  return {
    characters: tableCounts.characters ?? 0,
    personas: tableCounts.personas ?? 0,
    lorebooks: tableCounts.lorebooks ?? 0,
    presets: tableCounts.prompt_presets ?? 0,
    agents: tableCounts.agent_configs ?? 0,
    themes: tableCounts.custom_themes ?? 0,
    chats: tableCounts.chats ?? 0,
    messages: tableCounts.messages ?? 0,
    connections: tableCounts.api_connections ?? 0,
    customTools: tableCounts.custom_tools ?? 0,
    mariInstructions: tableCounts.mari_instructions ?? 0,
    personalExtensions: tableCounts.installed_extensions ?? 0,
    files,
    tables: tableCounts,
  };
}

function profileUnavailableAssetWarningPathSet(warnings: ProfileImportWarning[]) {
  return new Set(
    warnings.flatMap((warning) =>
      (warning.type === "missing_asset" || warning.type === "skipped_asset") && warning.path ? [warning.path] : [],
    ),
  );
}

/**
 * Characters and personas share the card tables since storage format 12 (#10015). A profile row filed in
 * one library must never land on, or hang off, a card this install files in the other: a character row
 * over a persona card with the same id, or a persona's gallery image or version under a character.
 * Returns true when the row would cross libraries.
 */
async function crossesCardLibrary(
  tx: any,
  tableName: string,
  row: Record<string, unknown>,
  library: "character" | "persona",
): Promise<boolean> {
  const libraryOf = (value: unknown) => (value === "persona" ? "persona" : "character");
  if (tableName === "characters" || tableName === "character_groups") {
    const table = tableName === "characters" ? schema.characters : schema.characterGroups;
    const [existing] = await tx
      .select()
      .from(table)
      .where(eq(table.id, String(row.id)));
    return !!existing && libraryOf(existing.library) !== library;
  }
  if (tableName === "character_images" || tableName === "character_card_versions") {
    const ownerLibrary = async (characterId: unknown) => {
      const [owner] = await tx
        .select()
        .from(schema.characters)
        .where(eq(schema.characters.id, String(characterId)));
      return owner ? libraryOf(owner.library) : null;
    };
    const incomingOwner = await ownerLibrary(row.characterId);
    if (incomingOwner && incomingOwner !== library) return true;
    // An image or version with this id may already belong to a card in the other library; never update it.
    const table = tableName === "character_images" ? schema.characterImages : schema.characterCardVersions;
    const [existing] = await tx
      .select()
      .from(table)
      .where(eq(table.id, String(row.id)));
    if (!existing) return false;
    const existingOwner = await ownerLibrary(existing.characterId);
    return !!existingOwner && existingOwner !== library;
  }
  return false;
}

type ProfileImportSecuritySummary = {
  connectionsQuarantined: number;
  customToolsQuarantined: number;
  mariInstructionsQuarantined: number;
  personalExtensionsQuarantined: number;
  customThemesQuarantined: number;
};

function isProfileImportActiveFlag(value: unknown) {
  return value === true || value === "true" || value === 1 || value === "1";
}

function buildProfileImportSecuritySummary(
  snapshot: Pick<ProfileStorageSnapshot, "tables">,
  connectionPlans: ProfileApiConnectionImportPlan[],
): ProfileImportSecuritySummary {
  const rows = (tableName: string) => snapshot.tables[tableName] ?? [];
  return {
    connectionsQuarantined: connectionPlans.filter((plan) => !plan.trustedIdentity).length,
    customToolsQuarantined: rows("custom_tools").filter((row) => row.executionType !== "static").length,
    mariInstructionsQuarantined: rows("mari_instructions").filter(
      (row) => isProfileImportActiveFlag(row.enabled) || isProfileImportActiveFlag(row.persistent),
    ).length,
    personalExtensionsQuarantined: rows("installed_extensions").length,
    customThemesQuarantined: rows("custom_themes").filter((row) => isProfileImportActiveFlag(row.isActive)).length,
  };
}

function profileImportCountLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function addProfileImportSecurityWarnings(warnings: ProfileImportWarning[], summary: ProfileImportSecuritySummary) {
  if (summary.connectionsQuarantined > 0) {
    addProfileImportWarning(warnings, {
      type: "connection_credentials_quarantined",
      message: `${profileImportCountLabel(summary.connectionsQuarantined, "imported connection")} had no matching local endpoint. It will stay unavailable until opened, reviewed, and saved; API keys and automatic-selection flags were cleared.`,
    });
  }
  if (summary.customToolsQuarantined > 0) {
    addProfileImportWarning(warnings, {
      type: "custom_tools_quarantined",
      message: `${profileImportCountLabel(summary.customToolsQuarantined, "imported executable custom tool")} will be disabled and denied hidden-context access until reviewed.`,
    });
  }
  if (summary.mariInstructionsQuarantined > 0) {
    addProfileImportWarning(warnings, {
      type: "mari_instructions_quarantined",
      message: `${profileImportCountLabel(summary.mariInstructionsQuarantined, "active Professor Mari memory", "active Professor Mari memories")} will be imported disabled and non-persistent until reviewed.`,
    });
  }
  if (summary.personalExtensionsQuarantined > 0) {
    addProfileImportWarning(warnings, {
      type: "personal_extensions_quarantined",
      message: `${profileImportCountLabel(summary.personalExtensionsQuarantined, "personal extension")} will be imported disabled and require local approval before they can run.`,
    });
  }
  if (summary.customThemesQuarantined > 0) {
    addProfileImportWarning(warnings, {
      type: "custom_themes_quarantined",
      message: `${profileImportCountLabel(summary.customThemesQuarantined, "active custom theme")} will be imported inactive so profile CSS cannot take effect before review.`,
    });
  }
}

async function addProfileStoragePreviewSecurityWarnings(
  db: DB,
  snapshot: ProfileStorageSnapshot,
  warnings: ProfileImportWarning[],
) {
  const importedConnections = snapshot.tables.api_connections ?? [];
  const connectionPlans = await planProfileApiConnectionImports(db, importedConnections);
  addProfileImportSecurityWarnings(warnings, buildProfileImportSecuritySummary(snapshot, connectionPlans));
}

function previewProfileStorageSnapshotStats(
  snapshot: ProfileStorageSnapshot,
  readAsset: ProfileAssetReader | undefined,
  warnings: ProfileImportWarning[],
) {
  const tableCounts: Record<string, number> = {};
  for (const tableName of FILE_BACKED_TABLES) {
    if (!profileTableObjects.has(tableName)) continue;
    const rows = snapshot.tables[tableName];
    tableCounts[tableName] = Array.isArray(rows) ? rows.length : 0;
  }

  const unavailableAssetPaths = profileUnavailableAssetWarningPathSet(warnings);
  let files = 0;
  if (Array.isArray(snapshot.files)) {
    for (const file of snapshot.files) {
      const safePath = normalizeProfileAssetPath(file?.path);
      if (!safePath || unavailableAssetPaths.has(safePath)) continue;
      if (typeof file.data === "string" || readAsset) {
        files++;
        continue;
      }
      addProfileImportWarning(warnings, {
        type: "missing_asset",
        path: safePath,
        message: `Profile JSON is missing ${safePath}. Imported the rest of the profile without that asset.`,
      });
    }
  }

  return buildProfileImportStats(tableCounts, files);
}

function addLegacyProfileThemeSecurityWarning(data: Record<string, any>, warnings: ProfileImportWarning[]) {
  const activeThemes = Array.isArray(data.themes)
    ? data.themes.filter((theme: Record<string, unknown>) => isProfileImportActiveFlag(theme?.isActive)).length
    : 0;
  if (activeThemes === 0) return;
  addProfileImportSecurityWarnings(warnings, {
    connectionsQuarantined: 0,
    customToolsQuarantined: 0,
    mariInstructionsQuarantined: 0,
    personalExtensionsQuarantined: 0,
    customThemesQuarantined: activeThemes,
  });
}

function previewLegacyProfileImportStats(
  data: Record<string, any>,
  warnings: ProfileImportWarning[],
): ProfileImportStats {
  addLegacyProfileThemeSecurityWarning(data, warnings);
  return {
    characters: Array.isArray(data.characters) ? data.characters.length : 0,
    personas: Array.isArray(data.personas) ? data.personas.length : 0,
    lorebooks: Array.isArray(data.lorebooks) ? data.lorebooks.length : 0,
    presets: Array.isArray(data.presets) ? data.presets.length : 0,
    agents: Array.isArray(data.agents) ? data.agents.length : 0,
    themes: Array.isArray(data.themes) ? data.themes.length : 0,
    files: 0,
  };
}

function countProfileStorageSnapshotItems(snapshot: ProfileStorageSnapshot) {
  const tableRows = FILE_BACKED_TABLES.reduce((count, tableName) => {
    if (!profileTableObjects.has(tableName)) return count;
    const rows = snapshot.tables[tableName];
    return count + (Array.isArray(rows) ? rows.length : 0);
  }, 0);
  return tableRows + (Array.isArray(snapshot.files) ? snapshot.files.length : 0);
}

function countLegacyProfileImportItems(data: Record<string, any>) {
  return ["characters", "personas", "lorebooks", "presets", "agents", "themes"].reduce((count, key) => {
    const value = data[key];
    return count + (Array.isArray(value) ? value.length : 0);
  }, 0);
}

function validateProfileStorageTableInputs(snapshot: ProfileStorageSnapshot) {
  for (const tableName of FILE_BACKED_TABLES) {
    const rows = snapshot.tables[tableName];
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) {
      throw new ProfileImportRequestError(`Profile table ${tableName} is not an array.`);
    }

    const table = profileTableObjects.get(tableName);
    // Package-registered tables are not profile data; the write step skips them too.
    if (!table) continue;
    const primaryKey = schemaPrimaryKeyColumn(table);
    for (const row of rows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) {
        throw new ProfileImportRequestError(`Profile table ${tableName} contains an invalid row.`);
      }
      if (primaryKey) {
        const primaryValue = row[primaryKey.key];
        if (primaryValue === undefined || primaryValue === null || primaryValue === "") {
          throw new ProfileImportRequestError(`Profile table ${tableName} contains a row without ${primaryKey.key}.`);
        }
      }
    }
  }
}

function buildProfileImportAssetInputs(
  snapshot: ProfileStorageSnapshot,
  readAsset: ProfileAssetReader | undefined,
  warnings: ProfileImportWarning[],
): Array<ProfileImportAssetInput> {
  if (!Array.isArray(snapshot.files)) return [];
  const unavailableAssetPaths = profileUnavailableAssetWarningPathSet(warnings);
  return snapshot.files.flatMap((file) => {
    const safePath = normalizeProfileAssetPath(file?.path);
    if (!safePath || unavailableAssetPaths.has(safePath)) return [];
    if (typeof file.data !== "string" && !readAsset) {
      addProfileImportWarning(warnings, {
        type: "missing_asset",
        path: safePath,
        message: `Profile JSON is missing ${safePath}. Imported the rest of the profile without that asset.`,
      });
      return [];
    }
    let expectedSize: number;
    try {
      expectedSize = getProfileAssetManifestSize(file, safePath);
    } catch (error) {
      addProfileImportWarning(warnings, {
        type: "skipped_asset",
        path: safePath,
        message: error instanceof Error ? error.message : `Profile asset ${safePath} has an invalid manifest.`,
      });
      return [];
    }
    return [
      {
        path: safePath,
        expectedSize,
        read: () =>
          typeof file.data === "string" ? Buffer.from(file.data, "base64") : readAsset ? readAsset(safePath) : null,
      },
    ];
  });
}

/** True when the profile's declared asset inputs touch the active Long-Term Memory vault. */
function profileImportTouchesLongTermMemory(assets: ReadonlyArray<{ path: string }>): boolean {
  return assets.some((asset) => asset.path.startsWith("long-term-memory/"));
}

async function importProfileStorageSnapshot(
  app: FastifyInstance,
  snapshot: ProfileStorageSnapshot,
  warnings: ProfileImportWarning[],
  onProgress?: ProfileImportProgressReporter,
  readAsset?: ProfileAssetReader,
  /** Filled with the key of every row written over by key and every file restored, for Undo Last Import. */
  writes?: ProfileImportWrites,
  /** Runs inside the import's transaction once everything is written, so what it saves commits with the import. */
  beforeCommit?: (tx: DB) => Promise<void>,
  /** "Keep my current versions": a row that already exists is skipped instead of written over. */
  keepExisting = false,
) {
  validateProfileStorageTableInputs(snapshot);
  const assetInputs = buildProfileImportAssetInputs(snapshot, readAsset, warnings);

  // An active package must coordinate vault publication through its own lock and cache reset.
  // An inactive package has nothing to invalidate, so a disk-only restore is safe. Decide this
  // from the declared inputs before staging, so a refused restore never stages vault bytes and
  // cannot strand them if staging cleanup later fails.
  const longTermMemoryRuntime = profileImportTouchesLongTermMemory(assetInputs)
    ? getCapabilityService<LongTermMemoryVaultRuntime>("long-term-memory:runtime")
    : null;
  const longTermMemoryVaultMutation = longTermMemoryRuntime?.withVaultMutation;
  if (longTermMemoryRuntime && !longTermMemoryVaultMutation) {
    throw new ProfileImportRequestError(
      "This profile includes long-term memory, but the active Long-Term Memory package is too old to coordinate a safe restore. Update the package or disable it before importing.",
    );
  }

  let stagedAssets: StagedProfileImportAssets;
  try {
    stagedAssets = await stageProfileImportAssets(getDataDir(), assetInputs);
  } catch (error) {
    if (error instanceof ProfileImportAssetValidationError) {
      throw new ProfileImportRequestError(error.message);
    }
    throw error;
  }
  for (const skipped of stagedAssets.skipped) {
    addProfileImportWarning(warnings, { type: "skipped_asset", ...skipped });
  }

  const totalItems = Math.max(1, countProfileStorageSnapshotItems(snapshot));
  let completedItems = profileUnavailableAssetWarningPathSet(warnings).size;
  const tableCounts: Record<string, number> = {};

  const emit = (phase: string, label: string, files = 0) => {
    onProgress?.({
      phase,
      label,
      completedItems,
      totalItems,
      imported: buildProfileImportStats(tableCounts, files),
    });
  };

  const runProfileImport = async () => {
    let files = 0;
    let committed = false;
    let rollbackFailed = false;
    try {
      await app.db.transaction(async (tx) => {
        const localStockPresetId =
          ((await tx.select().from(schema.promptPresets)).find(isStockMarinaraUniversalPreset)?.id as string) ?? null;
        const plannedSnapshot = await planProfileNoodleImport(
          tx,
          snapshot,
          warnings as Parameters<typeof planProfileNoodleImport>[2],
        );
        const connectionPlans = await planProfileApiConnectionImports(tx, plannedSnapshot.tables.api_connections ?? []);
        addProfileImportSecurityWarnings(warnings, buildProfileImportSecuritySummary(plannedSnapshot, connectionPlans));
        const accountPlans = await planProfileConnectionAccountImports(
          tx,
          plannedSnapshot.tables.connection_accounts ?? [],
        );
        for (const tableName of FILE_BACKED_TABLES) {
          const table = profileTableObjects.get(tableName);
          const rows = plannedSnapshot.tables[tableName];
          if (!table || !Array.isArray(rows) || rows.length === 0) {
            tableCounts[tableName] = 0;
            continue;
          }

          emit("tables", `Importing ${tableName.replace(/_/g, " ")}`);
          const localDestinationField = PROFILE_LOCAL_DESTINATION_ROWS[tableName];
          const localDestinationRows = localDestinationField
            ? new Map(
                ((await tx.select().from(table as any)) as Array<Record<string, unknown>>).map((local) => [
                  local[localDestinationField.key],
                  local,
                ]),
              )
            : null;
          for (const [rowIndex, row] of rows.entries()) {
            let cleanRow = { ...row };
            if (localDestinationField && localDestinationRows) {
              cleanRow = withProfileLocalDestinations(
                tableName,
                cleanRow,
                localDestinationRows.get(cleanRow[localDestinationField.key]),
              );
            }
            // A pre-rename snapshot carries `visibility`/`publicAccountId`. Inserting it raw
            // lets the column default fill `platform: "noodle"`, putting a restored NoodleR
            // account and its posts on the Noodle timeline.
            if (tableName === "noodle_accounts") cleanRow = migrateLegacyNoodleAccountRow(cleanRow);
            if (tableName === "personas") cleanRow = migrateLegacyPersonaRow(cleanRow);
            if (LEGACY_PERSONA_TABLE_NAMES.includes(tableName as LegacyPersonaTableName)) {
              // Format 12 (#10015): a profile's persona rows land in the character tables, ids unchanged.
              // A row whose id a character-library row already holds is skipped, never turned into it.
              const mapped = mapLegacyPersonaRow(tableName as LegacyPersonaTableName, cleanRow);
              const destination = profileTableObjects.get(mapped.table)!;
              const destinationKey = schemaPrimaryKeyColumn(destination)!;
              const [existing] = (await tx
                .select()
                .from(destination as any)
                .where(eq((destination as any)[destinationKey.key], mapped.row[destinationKey.key]))) as Array<
                Record<string, unknown>
              >;
              if (
                (existing && !isSameMovedRow(mapped.table, existing, mapped.row)) ||
                (await crossesCardLibrary(tx, mapped.table, mapped.row, "persona"))
              ) {
                addProfileImportWarning(warnings, {
                  type: "persona_rows_skipped",
                  message: `Skipped a persona row whose id, or owner, is a character on this install (${String(
                    mapped.row[destinationKey.key],
                  )}).`,
                });
                completedItems++;
                emit("tables", `Importing ${tableName.replace(/_/g, " ")}`);
                continue;
              }
              const insert = tx.insert(destination as any).values(mapped.row as any) as any;
              let added = true;
              if (keepExisting) {
                added = (await insert.onConflictDoNothing({ target: destinationKey })) > 0;
              } else {
                await insert.onConflictDoUpdate({ target: destinationKey, set: mapped.row });
                // Recorded under the profile table: Undo restores from a profile-shaped snapshot.
                if (writes) (writes.rows[tableName] ??= []).push(String(mapped.row[destinationKey.key]));
              }
              completedItems++;
              if (added) tableCounts[tableName] = (tableCounts[tableName] ?? 0) + 1;
              emit("tables", `Importing ${tableName.replace(/_/g, " ")}`);
              continue;
            }
            if (tableName === "noodle_posts") cleanRow = migrateLegacyNoodlePostAccessRow(cleanRow);
            if (tableName === "api_connections") {
              const connectionPlan = connectionPlans[rowIndex];
              if (!connectionPlan) {
                throw new ProfileImportRequestError("Profile import could not plan an imported API connection.");
              }
              cleanRow = connectionPlan.row;
            }
            if (tableName === "connection_accounts") {
              const accountPlan = accountPlans[rowIndex];
              if (!accountPlan) {
                throw new ProfileImportRequestError("Profile import could not plan an imported connection account.");
              }
              cleanRow = accountPlan;
            }
            if (tableName === "installed_extensions") cleanRow = quarantineProfilePersonalExtensionRow(cleanRow);
            if (tableName === "custom_tools") cleanRow = quarantineProfileCustomToolRow(cleanRow);
            if (tableName === "mari_instructions") cleanRow = quarantineProfileMariInstructionRow(cleanRow);
            if (tableName === "custom_themes") cleanRow = quarantineProfileThemeRow(cleanRow);
            if (tableName === "prompt_presets") {
              cleanRow = normalizeProfilePromptPresetRow(cleanRow, localStockPresetId);
            }
            if (await crossesCardLibrary(tx, tableName, cleanRow, "character")) {
              addProfileImportWarning(warnings, {
                type: "persona_rows_skipped",
                message: `Skipped a character row that belongs to a persona on this install (${String(cleanRow.id)}).`,
              });
              completedItems++;
              emit("tables", `Importing ${tableName.replace(/_/g, " ")}`);
              continue;
            }
            const insert = tx.insert(table as any).values(cleanRow as any) as any;
            const conflictTarget = schemaPrimaryKeyColumn(table);
            let added = true;
            if (conflictTarget && keepExisting) {
              added = (await insert.onConflictDoNothing({ target: conflictTarget })) > 0;
            } else if (conflictTarget) {
              // Exported secrets are redacted. The table-specific update set preserves
              // agent/tool secrets, while the connection plan above retains a credential
              // only when its provider and destination still match.
              await insert.onConflictDoUpdate({
                target: conflictTarget,
                set: buildProfileUpdateSet(tableName, cleanRow),
              });
              if (writes) (writes.rows[tableName] ??= []).push(String(cleanRow[conflictTarget.key]));
            } else {
              await insert;
            }
            completedItems++;
            if (added) tableCounts[tableName] = (tableCounts[tableName] ?? 0) + 1;
            emit("tables", `Importing ${tableName.replace(/_/g, " ")}`);
          }
        }

        // Imported rows arrive without a trusted account; group them by credential identity.
        await linkConnectionAccounts(tx);

        await promoteStagedProfileAssets(stagedAssets);
        for (const asset of stagedAssets.assets) {
          files++;
          completedItems++;
          writes?.files.push(asset.path);
          emit("files", `Restoring ${asset.path}`, files);
        }
        await beforeCommit?.(tx);
        await flushDB();
      });
      committed = true;
      if ((tableCounts.installed_extensions ?? 0) > 0) {
        await personalServerExtensionRuntime.reloadAll();
      }
      if ((tableCounts.app_settings ?? 0) > 0) {
        // Rows were written raw, so the cached feature switches still hold the pre-import values.
        await loadFeatureSettings(createAppSettingsStorage(app.db)).catch((error: unknown) =>
          logger.warn(error, "[backup] Could not reload feature switches after profile import"),
        );
      }
      return buildProfileImportStats(tableCounts, files);
    } catch (error) {
      try {
        await rollbackPromotedProfileAssets(stagedAssets);
      } catch (rollbackError) {
        rollbackFailed = true;
        logger.error(
          rollbackError,
          "[backup] Asset rollback failed; preserving recovery files at %s",
          stagedAssets.rootDir,
        );
        throw new AggregateError([error, rollbackError], "Profile import and asset rollback both failed");
      }
      throw error;
    } finally {
      if (!rollbackFailed) {
        try {
          await cleanupStagedProfileAssets(stagedAssets);
        } catch (cleanupError) {
          if (committed) logger.warn(cleanupError, "[backup] Failed to remove profile import staging files");
        }
      }
    }
  };
  return withProfileImportLifecycleLock(() =>
    longTermMemoryVaultMutation ? longTermMemoryVaultMutation(runProfileImport) : runProfileImport(),
  );
}

async function buildProfileExportEnvelope(
  app: FastifyInstance,
  options: ProfileExportEnvelopeOptions = {},
): Promise<ExportEnvelope> {
  const includeFileStorage = options.includeFileStorage ?? true;
  const inlineFileData = options.inlineFileData ?? true;
  const includeLegacyAvatarBase64 = options.includeLegacyAvatarBase64 ?? true;
  const inlineJsonBudget = options.inlineJsonBudget;
  const chars = createCharactersStorage(app.db);
  const lbs = createLorebooksStorage(app.db);
  const presets = createPromptsStorage(app.db);
  const agents = createAgentsStorage(app.db);
  const themes = createThemesStorage(app.db);
  const dataDir = getDataDir();

  const allChars = await chars.list();
  const characterExports = await Promise.all(
    allChars.map(async (c: any) => {
      let avatarBase64: string | null = null;
      const avatarPath = resolveProfileExportFilePath(dataDir, c.avatarPath);
      if (includeLegacyAvatarBase64 && avatarPath && existsSync(avatarPath)) {
        avatarBase64 = await readInlineBase64File(avatarPath, inlineJsonBudget);
      }
      return { ...c, avatarBase64 };
    }),
  );

  // Profile exports keep the flat persona row (legacy readers import it).
  const allPersonaRows = (await chars.listPersonas()).map(flatPersonaRow);
  const allPersonas = await Promise.all(
    (allPersonaRows as any[]).map(async (p: any) => {
      let avatarBase64: string | null = null;
      const avatarPath = resolveProfileExportFilePath(dataDir, p.avatarPath);
      if (includeLegacyAvatarBase64 && avatarPath && existsSync(avatarPath)) {
        avatarBase64 = await readInlineBase64File(avatarPath, inlineJsonBudget);
      }
      return { ...p, avatarBase64 };
    }),
  );

  const allLorebooks = await lbs.list();
  const lorebookExports = await Promise.all(
    (allLorebooks as any[]).map(async (lb: any) => {
      const folders = await lbs.listFolders(lb.id);
      const entries = await lbs.listEntries(lb.id);
      return { ...lb, folders, entries };
    }),
  );

  const allPresets = await presets.list();
  const presetExports = await Promise.all(
    (allPresets as any[]).map(async (p: any) => {
      const groups = await presets.listGroups(p.id);
      const sections = await presets.listSections(p.id);
      const choices = await presets.listChoiceBlocksForPreset(p.id);
      return { ...p, groups, sections, choices };
    }),
  );

  const allAgents = (await agents.list()).map(redactAgentSecrets);
  const allThemes = await themes.list();
  const data: Record<string, unknown> = {
    characters: characterExports,
    personas: allPersonas,
    lorebooks: lorebookExports,
    presets: presetExports,
    agents: allAgents,
    themes: allThemes,
  };
  if (includeFileStorage) {
    data.fileStorage = await buildProfileStorageSnapshot(app.db, { inlineFileData, inlineJsonBudget });
  }

  return {
    type: "marinara_profile",
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
}

function cleanupTempDirAfterReply(reply: FastifyReply, dirPath: string) {
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    void rm(dirPath, { recursive: true, force: true }).catch((err) => {
      logger.warn(err, "[backup] Failed to remove temporary profile ZIP");
    });
  };
  reply.raw.once("finish", cleanup);
  reply.raw.once("close", cleanup);
}

async function sendNativeProfileZipExport(app: FastifyInstance, reply: FastifyReply) {
  const tempDir = await mkdtemp(join(tmpdir(), "marinara-profile-export-"));
  const archivePath = join(tempDir, "marinara-profile.zip");
  try {
    await writeNativeProfileZip(app.db, archivePath);
    const archiveStat = await stat(archivePath);
    cleanupTempDirAfterReply(reply, tempDir);
    return reply
      .header("Content-Disposition", `attachment; filename="marinara-profile.zip"`)
      .header("Content-Type", "application/zip")
      .header("Content-Length", archiveStat.size.toString())
      .send(createReadStream(archivePath));
  } catch (err) {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
}

function getProfileJsonExportLimitBytes() {
  const configured = getProfileExportJsonLimitSetting();
  return Number.isFinite(configured) && configured > 0 ? configured : PROFILE_IMPORT_BODY_LIMIT_BYTES;
}

function estimateJsonStringLength(value: unknown, seen = new WeakSet<object>()): number {
  if (value === null || value === undefined) return 4;
  if (typeof value === "string") return value.length + 2;
  if (typeof value === "number" || typeof value === "boolean") return String(value).length;
  if (typeof value !== "object") return 2;

  if (seen.has(value)) return 2;
  seen.add(value);

  if (Array.isArray(value)) {
    return 2 + value.reduce((total, item) => total + estimateJsonStringLength(item, seen) + 1, 0);
  }

  return (
    2 +
    Object.entries(value).reduce(
      (total, [key, item]) => total + key.length + 3 + estimateJsonStringLength(item, seen) + 1,
      0,
    )
  );
}

function isJsonStringSizeError(err: unknown) {
  return (
    err instanceof RangeError &&
    /invalid string length|cannot create a string longer than|failed to allocate string/i.test(err.message)
  );
}

function sendProfileJsonTooLarge(reply: FastifyReply, estimatedBytes: number, limitBytes: number) {
  return reply.status(413).send({
    error: "Profile export is too large for JSON",
    code: PROFILE_EXPORT_JSON_TOO_LARGE_CODE,
    message: "This profile is too large for the JSON profile exporter. Export it as a profile ZIP instead.",
    fallbackFormat: "zip",
    estimatedBytes,
    limitBytes,
  });
}

async function sendNativeProfileJsonExport(app: FastifyInstance, reply: FastifyReply) {
  const limitBytes = getProfileJsonExportLimitBytes();
  const inlineJsonBudget: ProfileInlineJsonBudget = { limitBytes, estimatedBytes: 0 };
  let envelope: ExportEnvelope;
  try {
    envelope = await buildProfileExportEnvelope(app, {
      inlineFileData: true,
      includeLegacyAvatarBase64: true,
      inlineJsonBudget,
    });
  } catch (err) {
    if (err instanceof ProfileJsonTooLargeError) {
      return sendProfileJsonTooLarge(reply, err.estimatedBytes, limitBytes);
    }
    if (isJsonStringSizeError(err)) {
      return sendProfileJsonTooLarge(reply, inlineJsonBudget.estimatedBytes, limitBytes);
    }
    throw err;
  }
  const estimatedBytes = Math.ceil(estimateJsonStringLength(envelope) * 1.05);

  if (estimatedBytes > limitBytes) {
    return sendProfileJsonTooLarge(reply, estimatedBytes, limitBytes);
  }

  let body: string;
  try {
    body = JSON.stringify(envelope);
  } catch (err) {
    if (isJsonStringSizeError(err)) {
      return sendProfileJsonTooLarge(reply, estimatedBytes, limitBytes);
    }
    throw err;
  }

  const bodyBytes = Buffer.byteLength(body);
  if (bodyBytes > limitBytes) {
    return sendProfileJsonTooLarge(reply, bodyBytes, limitBytes);
  }

  return reply
    .header("Content-Type", "application/json; charset=utf-8")
    .header("Content-Disposition", `attachment; filename="marinara-profile.json"`)
    .header("Content-Length", bodyBytes.toString())
    .send(body);
}

async function readProfileImportRequest(req: FastifyRequest): Promise<ProfileImportInput> {
  const contentType = String(req.headers["content-type"] ?? "").toLowerCase();
  if (!contentType.includes("multipart/form-data")) {
    const contentLength = Number(req.headers["content-length"] ?? 0);
    if (Number.isFinite(contentLength) && contentLength > PROFILE_IMPORT_BODY_LIMIT_BYTES) {
      throw new ProfileImportRequestError("Profile import JSON exceeds the upload limit.");
    }
    const envelope = req.body as ExportEnvelope;
    return { envelope };
  }

  const uploadDir = await mkdtemp(join(tmpdir(), "marinara-profile-import-"));
  const archivePath = join(uploadDir, "profile.zip");
  try {
    // Full backups can exceed the profile export limit; stream them to disk before validating their contents.
    let receivedFile = false;
    for await (const part of req.parts({
      limits: { fields: 0, parts: 1, files: 1, fileSize: Number.MAX_SAFE_INTEGER },
    })) {
      if (part.type !== "file") throw new ProfileImportRequestError("No profile archive uploaded.");
      if (receivedFile) throw new ProfileImportRequestError("Only one profile archive is allowed.");
      receivedFile = true;
      const fileStream = part.file as typeof part.file & { truncated?: boolean };
      await pipeline(fileStream, createWriteStream(archivePath));
      if (fileStream.truncated) throw new ProfileImportRequestError("Profile archive upload was truncated.");
    }
    if (!receivedFile) throw new ProfileImportRequestError("No profile archive uploaded.");
    return {
      ...(await readProfileImportArchive(archivePath)),
      cleanup: () => rm(uploadDir, { recursive: true, force: true }),
    };
  } catch (err) {
    await rm(uploadDir, { recursive: true, force: true }).catch(() => {});
    if ((err as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
      throw new ProfileImportRequestError("Profile archive upload was truncated.");
    }
    if (err instanceof ProfileImportRequestError) throw err;
    throw new ProfileImportRequestError(getBackupErrorMessage(err, "Profile archive could not be read."));
  }
}

/** Throw the Settings-panel message when the backups disk cannot hold an archive of this size. */
async function assertBackupFits(backupsRoot: string, archiveBytes: number, backupLabel: string) {
  const freeBytes = await statfs(backupsRoot)
    .then((fsStat) => Number(fsStat.bavail) * Number(fsStat.bsize))
    .catch((error) => {
      const logError = error instanceof Error ? error : new Error(String(error));
      logger.warn(logError, "[backup] Could not read free disk space; writing %s unchecked", backupLabel);
      return null;
    });
  const error = freeBytes === null ? null : automaticBackupFreeSpaceError(freeBytes, archiveBytes, backupLabel);
  if (error) throw new Error(error);
}

/** The finished safety copies in `backups/`, oldest first. */
async function listPreImportBackups(): Promise<string[]> {
  const names = await readdir(getBackupsRoot()).catch(() => [] as string[]);
  return names.filter((name) => PRE_IMPORT_BACKUP_PATTERN.test(name)).sort();
}

/** The record is data anyone with database access could change, so only a well-formed one counts. */
function parseUndoRecord(value: string | null | undefined): ProfileImportUndoRecord | null {
  try {
    const parsed = JSON.parse(value ?? "") as Partial<ProfileImportUndoRecord>;
    return typeof parsed.copy === "string" &&
      PRE_IMPORT_BACKUP_PATTERN.test(parsed.copy) &&
      typeof parsed.rows === "object" &&
      parsed.rows !== null &&
      Array.isArray(parsed.files)
      ? (parsed as ProfileImportUndoRecord)
      : null;
  } catch {
    return null;
  }
}

/**
 * The record Undo Last Import can run from: its copy must be the newest. A newer copy means an import
 * stopped before it finished saving, so this record no longer describes the last import.
 */
async function readUndoRecord(db: DB): Promise<ProfileImportUndoRecord | null> {
  const record = parseUndoRecord(await createAppSettingsStorage(db).get(PROFILE_IMPORT_UNDO_SETTING));
  return record && (await listPreImportBackups()).at(-1) === record.copy ? record : null;
}

async function removePreImportBackup(copy: string) {
  await rm(join(getBackupsRoot(), copy), { force: true }).catch((error: unknown) =>
    logger.warn(error, "[backup] Could not remove the safety copy %s", copy),
  );
}

/** Delete Safety Copy: the record, then every copy and half-written copy, so nothing is left taking space. */
async function removeAllPreImportBackups(db: DB) {
  await createAppSettingsStorage(db).remove(PROFILE_IMPORT_UNDO_SETTING);
  const names = await readdir(getBackupsRoot()).catch(() => [] as string[]);
  let firstError: unknown;
  for (const name of names.filter((name) => PRE_IMPORT_BACKUP_PATTERN.test(name.replace(/\.pending$/u, "")))) {
    await rm(join(getBackupsRoot(), name), { force: true }).catch((error: unknown) => {
      firstError ??= error;
    });
  }
  if (firstError) throw firstError;
}

/** Keep only the rows and files the last import wrote, so Undo leaves everything else as it is now. */
function onlyRowsAndFilesWritten(
  snapshot: ProfileStorageSnapshot,
  writes: ProfileImportWrites,
): ProfileStorageSnapshot {
  const tables: ProfileTableSnapshots = {};
  for (const [tableName, keys] of Object.entries(writes.rows)) {
    const table = profileTableObjects.get(tableName);
    const keyColumn = table ? schemaPrimaryKeyColumn(table)?.key : undefined;
    const rows = snapshot.tables[tableName];
    if (!keyColumn || !Array.isArray(rows) || !Array.isArray(keys)) continue;
    const written = new Set(keys);
    tables[tableName] = rows.filter((row) => written.has(String(row[keyColumn])));
  }
  const files = new Set(writes.files);
  return {
    ...snapshot,
    tables,
    files: snapshot.files.filter((file) => files.has(normalizeProfileAssetPath(file?.path) ?? "")),
  };
}

/**
 * For "Keep my current versions": drop the rows and files this install already has, so the preview,
 * its warnings and the import only see what is missing. Lazily loaded tables (messages and the
 * like) are left for the import's `onConflictDoNothing`, which checks them without loading every
 * chat; the preview leaves their message count out for that reason.
 */
async function withoutWhatAlreadyExists(db: DB, snapshot: ProfileStorageSnapshot): Promise<ProfileStorageSnapshot> {
  const tables: ProfileTableSnapshots = { ...snapshot.tables };
  for (const [tableName, rows] of Object.entries(snapshot.tables)) {
    const table = profileTableObjects.get(tableName);
    const keyColumn = table ? schemaPrimaryKeyColumn(table)?.key : undefined;
    if (!table || !keyColumn || !Array.isArray(rows) || isLazyUnitTable(tableName)) continue;
    const existing = new Set(
      ((await db.select().from(table as any)) as Array<Record<string, unknown>>).map((row) => String(row[keyColumn])),
    );
    // A malformed row stays in, so the import's own validation rejects the file as usual.
    tables[tableName] = rows.filter((row) => !existing.has(String(row?.[keyColumn])));
  }
  const dataDir = getDataDir();
  // The long-term memory vault is one set of files: keep the current one whole, or add the file's whole.
  const hasMemoryVault = existsSync(dataPath(dataDir, "longTermMemory"))
    ? readdirSync(dataPath(dataDir, "longTermMemory")).length > 0
    : false;
  const files = (Array.isArray(snapshot.files) ? snapshot.files : []).filter((file) => {
    const path = normalizeProfileAssetPath(file?.path);
    if (!path) return true;
    if (hasMemoryVault && path.startsWith("long-term-memory/")) return false;
    return !existsSync(join(dataDir, path));
  });
  return { ...snapshot, tables, files };
}

/**
 * Full backup written just before Import Profile overwrites rows, so the import can be undone from
 * Settings. Returns its file name. The previous copy stays until this import's record replaces its own.
 */
async function writePreImportBackup(app: FastifyInstance): Promise<string> {
  await flushDB();
  const backupsRoot = getBackupsRoot();
  const copy = `marinara-before-import-${new Date().toISOString().replace(/[:.]/gu, "-")}-${randomBytes(4).toString("hex")}.zip`;
  const finalPath = join(backupsRoot, copy);
  const pendingPath = `${finalPath}.pending`;
  const workingDir = await mkdtemp(join(tmpdir(), "marinara-pre-import-backup-"));
  try {
    await mkdir(backupsRoot, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    await hardenPrivateBackupTree(backupsRoot);
    // Callers hold the backup lock, so a half-written copy found now was left by a stop mid-write.
    for (const name of await readdir(backupsRoot)) {
      if (name.endsWith(".pending") && PRE_IMPORT_BACKUP_PATTERN.test(name.replace(/\.pending$/u, ""))) {
        await rm(join(backupsRoot, name), { force: true });
      }
    }
    await writeFullBackupArchive(app.db, pendingPath, PRE_IMPORT_BACKUP_ROOT, workingDir, (archiveBytes) =>
      assertBackupFits(backupsRoot, archiveBytes, "a safety copy"),
    );
    await rename(pendingPath, finalPath);
    return copy;
  } finally {
    await rm(pendingPath, { force: true }).catch(() => {});
    await rm(workingDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function writeAutomaticBackup(app: FastifyInstance, retentionCount: number) {
  await flushDB();
  const backupsRoot = getBackupsRoot();
  const workingDir = await mkdtemp(join(tmpdir(), "marinara-automatic-backup-"));
  const pendingPath = join(backupsRoot, `${AUTOMATIC_BACKUP_FILENAME}.pending`);
  const finalPath = join(backupsRoot, AUTOMATIC_BACKUP_FILENAME);
  const legacyPreviousPath = join(backupsRoot, `${AUTOMATIC_BACKUP_FILENAME}.previous`);
  let archivedPreviousPath: string | null = null;
  try {
    await mkdir(backupsRoot, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    await hardenPrivateBackupTree(backupsRoot);
    await rm(pendingPath, { force: true });
    if (!existsSync(finalPath) && existsSync(legacyPreviousPath)) {
      await rename(legacyPreviousPath, finalPath);
    } else {
      await rm(legacyPreviousPath, { force: true });
    }
    const { omittedEntries } = await writeFullBackupArchive(
      app.db,
      pendingPath,
      "marinara-automatic-backup",
      workingDir,
      // A run that cannot fit would fail with ENOSPC and be retried in full every hour; refuse it up front (#6087).
      (archiveBytes) => assertBackupFits(backupsRoot, archiveBytes, "the automatic backup"),
    );
    const hadPreviousBackup = existsSync(finalPath);
    try {
      if (hadPreviousBackup) {
        const previousStat = await stat(finalPath);
        archivedPreviousPath = join(
          backupsRoot,
          automaticBackupArchiveFilename(previousStat.mtime, crypto.randomUUID().slice(0, 8)),
        );
        await rename(finalPath, archivedPreviousPath);
      }
      await rename(pendingPath, finalPath);
    } catch (error) {
      if (hadPreviousBackup && archivedPreviousPath && !existsSync(finalPath) && existsSync(archivedPreviousPath)) {
        await rename(archivedPreviousPath, finalPath).catch(() => {});
      }
      throw error;
    }
    return {
      removedBackups: await pruneAutomaticBackupFiles(backupsRoot, retentionCount),
      omittedEntries,
    };
  } finally {
    await rm(pendingPath, { force: true }).catch(() => {});
    await rm(workingDir, { recursive: true, force: true }).catch(() => {});
  }
}

function getBackupErrorMessage(err: unknown, fallback: string) {
  if (err instanceof Error && err.message.trim()) return err.message;
  if (typeof err === "string" && err.trim()) return err;
  return fallback;
}

function sendBackupRouteError(reply: FastifyReply, err: unknown, operation: string) {
  const message = getBackupErrorMessage(err, `${operation} failed. Check the server logs for details.`);
  const logError = err instanceof Error ? err : new Error(message);
  logger.error(logError, "[backup] %s failed", operation);
  const statusCode =
    err && typeof err === "object" && "statusCode" in err && typeof err.statusCode === "number" ? err.statusCode : 500;
  return reply.status(statusCode).send({
    error: `${operation} failed`,
    message,
  });
}

export async function backupRoutes(app: FastifyInstance) {
  await hardenPrivateBackupTree(getBackupsRoot());
  const automaticBackupStorage = createAppSettingsStorage(app.db);
  let automaticBackupRunning = false;
  type BackupDownloadJob = {
    status: "preparing" | "ready" | "failed";
    backupName: string;
    tempDir: string;
    archivePath: string;
    createdAt: number;
    completedAt?: number;
    stallWarningIssued?: boolean;
    workPromise?: Promise<void>;
    size?: number;
    omittedCount?: number;
    error?: string;
    downloadToken: string;
  };
  const backupDownloadJobs = new Map<string, BackupDownloadJob>();
  let activeBackupDownloadJobId: string | null = null;
  const removeBackupDownloadJob = async (jobId: string) => {
    const job = backupDownloadJobs.get(jobId);
    if (job?.status === "preparing") return;
    backupDownloadJobs.delete(jobId);
    if (job) await rm(job.tempDir, { recursive: true, force: true }).catch(() => {});
  };
  const backupDownloadCleanupTimer = setInterval(
    () => {
      const cutoff = Date.now() - 60 * 60 * 1_000;
      for (const [jobId, job] of backupDownloadJobs) {
        if (job.status === "preparing") {
          if (job.createdAt < cutoff && !job.stallWarningIssued) {
            job.stallWarningIssued = true;
            logger.warn("[backup] Asynchronous backup download job %s is still preparing after one hour", jobId);
          }
          continue;
        }
        if ((job.completedAt ?? job.createdAt) < cutoff) void removeBackupDownloadJob(jobId);
      }
    },
    5 * 60 * 1_000,
  );
  backupDownloadCleanupTimer.unref();
  app.addHook("onClose", async () => {
    clearInterval(backupDownloadCleanupTimer);
    await Promise.allSettled(
      [...backupDownloadJobs.values()].flatMap((job) => (job.workPromise ? [job.workPromise] : [])),
    );
    await Promise.all([...backupDownloadJobs.keys()].map(removeBackupDownloadJob));
  });

  const profileImportPreviews = new Map<string, ProfileImportInput>();
  const discardProfileImportPreview = async (token: string) => {
    const input = profileImportPreviews.get(token);
    if (!input) return false;
    profileImportPreviews.delete(token);
    try {
      await input.cleanup?.();
    } catch (error) {
      logger.warn(error, "[backup] Failed to remove a staged profile preview");
    }
    return true;
  };
  const takeProfileImportPreview = async (token: string) => {
    const input = profileImportPreviews.get(token);
    if (!input) return null;
    profileImportPreviews.delete(token);
    return input;
  };
  app.addHook("onClose", async () => {
    await Promise.all([...profileImportPreviews.keys()].map(discardProfileImportPreview));
  });

  const loadAutomaticBackupSettings = async () => {
    const raw = await automaticBackupStorage.get(AUTOMATIC_BACKUP_SETTINGS_KEY);
    if (!raw) return normalizeAutomaticBackupSettings(null);
    try {
      return normalizeAutomaticBackupSettings(JSON.parse(raw));
    } catch {
      return normalizeAutomaticBackupSettings(null);
    }
  };
  const saveAutomaticBackupSettings = (settings: AutomaticBackupSettings) =>
    automaticBackupStorage.set(
      AUTOMATIC_BACKUP_SETTINGS_KEY,
      JSON.stringify({
        ...settings,
        lastOmittedEntries: limitAutomaticBackupOmissionHistory(settings.lastOmittedEntries),
      }),
    );
  const automaticBackupResponse = async (settings: AutomaticBackupSettings) => ({
    ...settings,
    nextBackupAt: automaticBackupNextAt(settings),
    backupExists: await automaticBackupExists(getBackupsRoot()),
  });
  const runAutomaticBackupIfDue = async (force = false) => {
    if (automaticBackupRunning) return;
    automaticBackupRunning = true;
    try {
      const settings = await loadAutomaticBackupSettings();
      if (!settings.enabled) return;
      const lastBackupMs = settings.lastBackupAt ? Date.parse(settings.lastBackupAt) : Number.NaN;
      const due =
        force ||
        !Number.isFinite(lastBackupMs) ||
        Date.now() - lastBackupMs >= automaticBackupPeriodMs(settings.frequency);
      if (!due) return;

      const { removedBackups, omittedEntries } = await withAutomaticBackupLifecycleLock(() =>
        writeAutomaticBackup(app, settings.retentionCount),
      );
      const current = await loadAutomaticBackupSettings();
      await saveAutomaticBackupSettings({
        ...current,
        lastBackupAt: new Date().toISOString(),
        lastError: null,
        lastOmittedEntries: omittedEntries,
      });
      if (omittedEntries.length > 0) {
        logger.warn(
          "[backup] Automatic backup completed with %d omitted file(s); see RESTORE.txt in the archive",
          omittedEntries.length,
        );
      }
      logger.info("[backup] Automatic backup completed; pruned %d expired automatic archive(s)", removedBackups.length);
    } catch (error) {
      const message = getBackupErrorMessage(error, "Automatic backup failed");
      try {
        const current = await loadAutomaticBackupSettings();
        await saveAutomaticBackupSettings({ ...current, lastError: message });
      } catch (settingsError) {
        logger.error(settingsError, "[backup] Could not persist the automatic backup failure state");
      }
      logger.error(error, "[backup] Automatic backup failed");
    } finally {
      automaticBackupRunning = false;
    }
  };

  app.get("/automatic", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Automatic backup settings" })) return;
    return automaticBackupResponse(await loadAutomaticBackupSettings());
  });

  app.put<{
    Body: { enabled?: unknown; frequency?: unknown; retentionCount?: unknown };
  }>("/automatic", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Automatic backup settings" })) return;
    const parsedRetentionCount =
      req.body?.retentionCount === undefined ? undefined : parseAutomaticBackupRetentionCount(req.body.retentionCount);
    if (
      typeof req.body?.enabled !== "boolean" ||
      !["daily", "weekly", "monthly"].includes(String(req.body?.frequency)) ||
      parsedRetentionCount === null
    ) {
      return reply.status(400).send({ error: "Invalid automatic backup settings" });
    }
    const current = await loadAutomaticBackupSettings();
    const next = normalizeAutomaticBackupSettings({
      ...current,
      enabled: req.body.enabled,
      frequency: req.body.frequency,
      retentionCount: parsedRetentionCount ?? current.retentionCount,
      lastError: null,
      lastOmittedEntries: [],
    });
    await saveAutomaticBackupSettings(next);
    const backupsRoot = getBackupsRoot();
    const removedBackups = await withAutomaticBackupLifecycleLock(() =>
      pruneAutomaticBackupFiles(backupsRoot, next.retentionCount),
    );
    if (removedBackups.length > 0) {
      logger.info(
        "[backup] Automatic backup retention changed; pruned %d expired automatic archive(s)",
        removedBackups.length,
      );
    }
    if (next.enabled) {
      const hasAutomaticBackup = await automaticBackupExists(backupsRoot);
      queueMicrotask(() => void runAutomaticBackupIfDue(!current.enabled || !hasAutomaticBackup));
    }
    return automaticBackupResponse(next);
  });

  const automaticBackupTimer = setInterval(() => void runAutomaticBackupIfDue(), AUTOMATIC_BACKUP_CHECK_INTERVAL_MS);
  automaticBackupTimer.unref();
  queueMicrotask(() => void runAutomaticBackupIfDue());
  app.addHook("onClose", async () => {
    clearInterval(automaticBackupTimer);
  });

  // Create a full backup folder
  app.post("/", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Backup creation" })) return;
    try {
      await flushDB();
      const dataDir = getDataDir();
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
      const backupName = `marinara-backup-${timestamp}`;
      const backupsRoot = dataPath(dataDir, "backups");
      const backupDir = join(backupsRoot, backupName);

      await mkdir(backupDir, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
      await writeNativeProfileZip(app.db, join(backupDir, "marinara-profile.zip"), true);
      await writeFile(join(backupDir, "RESTORE.txt"), buildBackupRestoreNotes(), {
        encoding: "utf8",
        mode: PRIVATE_FILE_MODE,
      });

      await copyPersistedEncryptionKey(dataDir, backupDir);

      // Copy data directories.
      for (const dirName of BACKUP_DIRS) {
        const src = resolveBackupDir(dataDir, dirName);
        if (existsSync(src)) {
          // The writer lease is per-process runtime state (owner.json, plus a live socket on Docker and
          // Termux that cp cannot copy); a restored copy blocks startup on another host (#6083).
          const leasePath = dirName === DATA_FOLDERS.storage ? join(src, STORAGE_WRITER_LEASE_FILENAME) : null;
          await cp(src, join(backupDir, dirName), { recursive: true, filter: (source) => source !== leasePath });
        }
      }

      await hardenPrivateBackupTree(backupDir);

      return reply.send({
        success: true,
        backupName,
      });
    } catch (err) {
      return sendBackupRouteError(reply, err, "Backup creation");
    }
  });

  // Download a full backup as a single zip — client-side saves to a
  // user-chosen location via the browser's Save dialog / File System Access
  // API. Preferred on Android where the on-disk data folder isn't reachable.
  app.post("/download", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Backup download" })) return;
    let tempDir: string | null = null;
    try {
      await flushDB();
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
      const backupName = `marinara-backup-${timestamp}`;
      tempDir = await mkdtemp(join(tmpdir(), "marinara-backup-download-"));
      const archivePath = join(tempDir, `${backupName}.zip`);
      const { omittedEntries } = await writeFullBackupArchive(app.db, archivePath, backupName, tempDir);
      const archiveStat = await stat(archivePath);
      cleanupTempDirAfterReply(reply, tempDir);
      return reply
        .header("Content-Type", "application/zip")
        .header("Content-Disposition", `attachment; filename="${backupName}.zip"`)
        .header("Content-Length", archiveStat.size.toString())
        .header("X-Marinara-Backup-Omitted-Count", omittedEntries.length.toString())
        .send(createReadStream(archivePath));
    } catch (err) {
      if (tempDir) await rm(tempDir, { recursive: true, force: true }).catch(() => {});
      return sendBackupRouteError(reply, err, "Backup download");
    }
  });

  // Safari can terminate a request that receives no response bytes while a
  // large archive is being assembled. Start that work asynchronously and let
  // the client poll short status requests before opening the finished stream.
  app.post("/download/start", { config: { rateLimit: BACKUP_RATE_LIMIT } }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Backup download" })) return;
    if (activeBackupDownloadJobId) {
      const activeJob = backupDownloadJobs.get(activeBackupDownloadJobId);
      if (activeJob) {
        return reply.status(202).send({ jobId: activeBackupDownloadJobId, status: activeJob.status });
      }
      return reply.status(409).send({ error: "A backup download is already being prepared" });
    }
    const jobId = crypto.randomUUID();
    activeBackupDownloadJobId = jobId;
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
    const backupName = `marinara-backup-${timestamp}`;
    let tempDir: string;
    try {
      tempDir = await mkdtemp(join(tmpdir(), "marinara-backup-download-"));
    } catch (error) {
      activeBackupDownloadJobId = null;
      throw error;
    }
    const archivePath = join(tempDir, `${backupName}.zip`);
    const job: BackupDownloadJob = {
      status: "preparing",
      backupName,
      tempDir,
      archivePath,
      createdAt: Date.now(),
      downloadToken: randomBytes(32).toString("base64url"),
    };
    backupDownloadJobs.set(jobId, job);

    job.workPromise = (async () => {
      try {
        await flushDB();
        const { omittedEntries } = await writeFullBackupArchive(app.db, archivePath, backupName, tempDir);
        const archiveStat = await stat(archivePath);
        job.status = "ready";
        job.completedAt = Date.now();
        job.size = archiveStat.size;
        job.omittedCount = omittedEntries.length;
      } catch (error) {
        job.status = "failed";
        job.completedAt = Date.now();
        job.error = getBackupErrorMessage(error, "Backup download failed");
        logger.error(error, "[backup] Asynchronous backup download failed");
      } finally {
        if (activeBackupDownloadJobId === jobId) activeBackupDownloadJobId = null;
      }
    })();
    void job.workPromise;

    return reply.status(202).send({ jobId, status: job.status });
  });

  app.get<{ Params: { jobId: string } }>(
    "/download/status/:jobId",
    { config: { rateLimit: BACKUP_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Backup download" })) return;
      const job = backupDownloadJobs.get(req.params.jobId);
      if (!job) return notFound(reply, "Backup download job not found or expired");
      return reply.send({
        status: job.status,
        filename: `${job.backupName}.zip`,
        ...(job.status === "ready"
          ? {
              size: job.size,
              omittedCount: job.omittedCount ?? 0,
              downloadUrl: buildPreparedBackupDownloadUrl(req.params.jobId, job.downloadToken),
            }
          : {}),
        ...(job.status === "failed" ? { error: job.error ?? "Backup download failed" } : {}),
      });
    },
  );

  app.get<{ Params: { jobId: string }; Querystring: { token?: string } }>(
    "/download/file/:jobId",
    { exposeHeadRoute: false, config: { rateLimit: BACKUP_RATE_LIMIT } },
    async (req, reply) => {
      const jobId = req.params.jobId;
      const job = backupDownloadJobs.get(jobId);
      const oneTimeCapabilityAuthorized = job
        ? isPreparedBackupDownloadTokenValid(job.downloadToken, req.query.token)
        : false;
      if (!requirePrivilegedAccess(req, reply, { feature: "Backup download", oneTimeCapabilityAuthorized })) return;
      if (!job) return notFound(reply, "Backup download job not found or expired");
      if (job.status === "failed") return reply.status(500).send({ error: job.error ?? "Backup download failed" });
      if (job.status !== "ready" || job.size === undefined) {
        return reply.status(409).send({ error: "Backup is still being prepared" });
      }
      backupDownloadJobs.delete(jobId);
      cleanupTempDirAfterReply(reply, job.tempDir);
      return reply
        .header("Content-Type", "application/zip")
        .header("Content-Disposition", `attachment; filename="${job.backupName}.zip"`)
        .header("Content-Length", job.size.toString())
        .header("X-Marinara-Backup-Omitted-Count", String(job.omittedCount ?? 0))
        .send(createReadStream(job.archivePath));
    },
  );

  // List existing backups
  app.get("/", async () => {
    const backupsRoot = getBackupsRoot();
    if (!existsSync(backupsRoot)) return [];

    return readdirSync(backupsRoot)
      .filter((name) => {
        const p = join(backupsRoot, name);
        return statSync(p).isDirectory() && name.startsWith("marinara-backup-");
      })
      .map((name) => {
        const p = join(backupsRoot, name);
        const st = statSync(p);
        return { name, createdAt: st.birthtime.toISOString() };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });

  // Delete a backup
  app.delete<{ Params: { name: string } }>("/:name", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Backup deletion" })) return;
    const { name } = req.params;
    // Sanitize: only allow backup folder names
    if (!/^marinara-backup-[\w-]+$/.test(name)) {
      return reply.status(400).send({ error: "Invalid backup name" });
    }
    const backupsRoot = getBackupsRoot();
    const backupDir = join(backupsRoot, name);

    if (!existsSync(backupDir)) {
      return notFound(reply, "Backup not found");
    }

    // Remove recursively
    const { rm } = await import("node:fs/promises");
    await rm(backupDir, { recursive: true, force: true });

    return { success: true };
  });

  // Profile Export
  // Native keeps the original profile JSON shape; ZIP is offered when JSON gets too large.
  app.get<{ Querystring: { format?: ExportFormat } }>("/export-profile", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Profile export" })) return;

    try {
      if (req.query.format === "compatible") {
        const zip = await buildCompatibleProfileZip(app);
        const buffer = zip.toBuffer();
        return reply
          .header("Content-Type", "application/zip")
          .header("Content-Disposition", `attachment; filename="marinara-compatible-export.zip"`)
          .header("Content-Length", buffer.length.toString())
          .send(buffer);
      }

      if (req.query.format === "zip") {
        return await sendNativeProfileZipExport(app, reply);
      }

      return await sendNativeProfileJsonExport(app, reply);
    } catch (err) {
      if (err instanceof ProfileArchiveTooLargeError) {
        return reply.status(413).send({
          error: "Profile ZIP export is too large",
          message: err.message,
        });
      }
      return sendBackupRouteError(reply, err, "Profile export");
    }
  });

  // Profile Import
  // Accepts a profile JSON envelope or profile ZIP archive and creates all entities.
  app.delete<{ Params: { token: string } }>(
    "/import-profile-preview/:token",
    { config: { rateLimit: BACKUP_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Profile import" })) return;
      await discardProfileImportPreview(req.params.token);
      return { success: true };
    },
  );

  /** `undo` imports the safety copy the last import saved, instead of an uploaded file, and saves no new copy. */
  const handleProfileImport = async (req: FastifyRequest, reply: FastifyReply, undo: boolean) => {
    if (!requirePrivilegedAccess(req, reply, { feature: undo ? "Undo profile import" : "Profile import" })) return;

    const wantsProgressStream = String(req.headers.accept ?? "").includes("text/event-stream");
    const query = req.query as { preview?: unknown; keepExisting?: unknown } | undefined;
    const previewOnly = !undo && query?.preview === "true";
    // "Keep my current versions, only add what's missing": nothing already here is written over.
    const keepExisting = !undo && query?.keepExisting === "true";
    const providedPreviewToken =
      typeof req.headers["x-profile-preview-token"] === "string" ? req.headers["x-profile-preview-token"].trim() : "";
    let importInput: ProfileImportInput;
    const undoRecord = undo ? await readUndoRecord(app.db) : null;
    if (undo) {
      if (!undoRecord) {
        return reply.status(404).send({
          error: "No safety copy",
          message: "There is no saved copy from before an import to put back.",
        });
      }
      try {
        importInput = await readProfileImportArchive(join(getBackupsRoot(), undoRecord.copy));
        const safetyData = importInput.envelope?.data as Record<string, unknown> | undefined;
        if (!safetyData || !isProfileStorageSnapshot(safetyData.fileStorage)) {
          throw new ProfileImportRequestError("The safety copy from before the last import could not be read.");
        }
        safetyData.fileStorage = onlyRowsAndFilesWritten(safetyData.fileStorage, undoRecord);
        // The copy's asset check covered every file; only the ones being put back matter here.
        const filesWritten = new Set(undoRecord.files);
        importInput.warnings = importInput.warnings?.filter(
          (warning) =>
            (warning.type !== "missing_asset" && warning.type !== "skipped_asset") || filesWritten.has(warning.path),
        );
      } catch (err) {
        if (err instanceof ProfileImportRequestError) {
          return sendProfileImportRequestError(reply, err);
        }
        return sendBackupRouteError(reply, err, "Undo profile import");
      }
    } else if (!previewOnly && providedPreviewToken) {
      const previewInput = await takeProfileImportPreview(providedPreviewToken);
      if (!previewInput) {
        return reply.status(410).send({
          error: "Profile preview unavailable",
          message: "Profile preview is no longer available. Select the file again before importing.",
        });
      }
      importInput = previewInput;
    } else {
      try {
        importInput = await readProfileImportRequest(req);
      } catch (err) {
        if (err instanceof ProfileImportRequestError) {
          return sendProfileImportRequestError(reply, err);
        }
        const message = err instanceof Error ? err.message : "Profile import file could not be read.";
        return reply.status(400).send({ error: "Invalid profile export", message });
      }
    }

    let retainInputForPreview = false;
    try {
      const envelope = importInput.envelope;
      if (!envelope || envelope.type !== "marinara_profile" || envelope.version !== 1) {
        return reply.status(400).send({ error: "Invalid profile export" });
      }

      const data = envelope.data as Record<string, any>;
      const warnings = importInput.warnings ?? [];
      // Settings that belong to this install, the Undo record among them, and rows not keyed by text: a profile can't
      // bring or replace them.
      const importedSettings = isProfileStorageSnapshot(data.fileStorage) ? data.fileStorage.tables.app_settings : null;
      if (Array.isArray(importedSettings)) {
        data.fileStorage.tables.app_settings = importedSettings.filter(isPortableProfileSetting);
      }
      if (keepExisting && isProfileStorageSnapshot(data.fileStorage)) {
        data.fileStorage = await withoutWhatAlreadyExists(app.db, data.fileStorage);
      }
      const profileStoragePreviewStats = isProfileStorageSnapshot(data.fileStorage)
        ? previewProfileStorageSnapshotStats(data.fileStorage, importInput.readAsset, warnings)
        : null;
      // Which messages are missing is only known once the import writes them (withoutWhatAlreadyExists).
      if (keepExisting && profileStoragePreviewStats) profileStoragePreviewStats.messages = 0;
      if (previewOnly && isProfileStorageSnapshot(data.fileStorage)) {
        await planProfileNoodleImport(
          app.db,
          data.fileStorage,
          warnings as Parameters<typeof planProfileNoodleImport>[2],
        );
        await addProfileStoragePreviewSecurityWarnings(app.db, data.fileStorage, warnings);
      }
      const totalItems = isProfileStorageSnapshot(data.fileStorage)
        ? Math.max(1, countProfileStorageSnapshotItems(data.fileStorage))
        : Math.max(1, countLegacyProfileImportItems(data));

      if (previewOnly) {
        const imported = profileStoragePreviewStats ?? previewLegacyProfileImportStats(data, warnings);
        const previewToken = crypto.randomUUID();
        profileImportPreviews.set(previewToken, importInput);
        retainInputForPreview = true;
        return {
          success: true,
          preview: true,
          imported,
          warnings,
          previewToken,
          totalItems,
          // Older profiles, and "Keep my current versions", only add items, so they need no safety copy
          // and leave nothing to undo.
          undoable: !keepExisting && isProfileStorageSnapshot(data.fileStorage),
          // Older profiles can't keep current versions: their import always adds next to them.
          keepsExisting: keepExisting && isProfileStorageSnapshot(data.fileStorage),
        };
      }

      const sendEvent = (event: { type: string; data?: unknown; [key: string]: unknown }) => {
        if (wantsProgressStream && !reply.raw.destroyed) {
          reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
        }
      };
      const sendProgress = (progress: ProfileImportProgress) => {
        sendEvent({ type: "progress", data: progress });
      };

      // The safety copy and staging can each run for minutes without a progress event; without
      // a keepalive a proxy or tunnel may close the idle stream while the import carries on.
      let stopKeepalive = () => {};
      if (wantsProgressStream) {
        reply.raw.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        stopKeepalive = startSseKeepalive(reply);
        sendEvent({
          type: "started",
          data: {
            label: undo ? "Undoing the last import" : "Profile import started",
            totalItems,
          },
        });
      }

      try {
        if (isProfileStorageSnapshot(data.fileStorage)) {
          let safetyCopy: string | null = null;
          if (!undo && !keepExisting) {
            // Import overwrites rows that already exist, so keep a way back before the first write.
            sendProgress({
              phase: "safety-copy",
              label: "Saving a safety copy",
              completedItems: 0,
              totalItems,
              imported: { characters: 0, personas: 0, lorebooks: 0, presets: 0, agents: 0, themes: 0 },
            });
            try {
              safetyCopy = await withAutomaticBackupLifecycleLock(() => writePreImportBackup(app));
            } catch (err) {
              const reason = getBackupErrorMessage(err, "The safety copy could not be written.");
              throw new Error(`Nothing was imported, because a safety copy could not be saved first. ${reason}`);
            }
          }
          const writes: ProfileImportWrites = { rows: {}, files: [] };
          let replacedCopy: string | undefined;
          let imported: Awaited<ReturnType<typeof importProfileStorageSnapshot>>;
          try {
            imported = await importProfileStorageSnapshot(
              app,
              data.fileStorage,
              warnings,
              wantsProgressStream ? sendProgress : undefined,
              importInput.readAsset,
              writes,
              // The Undo record commits with the rows it lists: an undo clears it, an import replaces it.
              // An import that keeps current versions replaces nothing, so the previous Undo stays.
              keepExisting
                ? undefined
                : async (tx) => {
                    const undoSettings = createAppSettingsStorage(tx);
                    const currentCopy = parseUndoRecord(await undoSettings.get(PROFILE_IMPORT_UNDO_SETTING))?.copy;
                    if (undo) {
                      // A second undo, or an import that finished since this undo read the record, rolls this one back.
                      if (currentCopy !== undoRecord?.copy) {
                        throw new Error("Nothing was undone, because another import or undo finished first.");
                      }
                      return undoSettings.remove(PROFILE_IMPORT_UNDO_SETTING);
                    }
                    replacedCopy = currentCopy;
                    await undoSettings.set(
                      PROFILE_IMPORT_UNDO_SETTING,
                      JSON.stringify({ copy: safetyCopy, ...writes }),
                    );
                  },
              keepExisting,
            );
          } catch (error) {
            // The rollback kept the previous record, so its Undo still works. This import's copy goes,
            // unless the rollback failed too and the copy is the only way back.
            if (safetyCopy && !(error instanceof AggregateError)) await removePreImportBackup(safetyCopy);
            throw error;
          }
          // The copy an undo used, or the one this import's record replaced, is no longer needed.
          const unusedCopy = undo ? undoRecord?.copy : replacedCopy;
          if (unusedCopy) await removePreImportBackup(unusedCopy);
          const payload = { success: true, imported, warnings };
          if (wantsProgressStream) {
            sendEvent({ type: "done", data: payload });
            reply.raw.end();
            return;
          }
          return payload;
        }

        const chars = createCharactersStorage(app.db);
        const lbs = createLorebooksStorage(app.db);
        const presets = createPromptsStorage(app.db);
        const agents = createAgentsStorage(app.db);
        const themes = createThemesStorage(app.db);

        const stats = { characters: 0, personas: 0, lorebooks: 0, presets: 0, agents: 0, themes: 0 };
        addLegacyProfileThemeSecurityWarning(data, warnings);
        let completedItems = 0;
        const emitLegacyProgress = (phase: string, label: string) => {
          if (!wantsProgressStream) return;
          sendProgress({
            phase,
            label,
            completedItems,
            totalItems,
            imported: { ...stats },
          });
        };

        // Import characters
        if (Array.isArray(data.characters)) {
          for (const c of data.characters) {
            try {
              emitLegacyProgress("characters", "Importing characters");
              const charData = typeof c.data === "string" ? JSON.parse(c.data) : c.data;
              const result = await chars.create(
                charData,
                c.avatarPath ?? undefined,
                normalizeTimestampOverrides({ createdAt: c.createdAt, updatedAt: c.updatedAt }),
                typeof c.comment === "string" ? c.comment : undefined,
              );
              // Restore avatar from base64 if provided
              if (c.avatarBase64 && result?.avatarPath) {
                const dataDir = getDataDir();
                const avatarDir = dataPath(dataDir, "avatars");
                await mkdir(avatarDir, { recursive: true });
                // The name comes from the backup, so it may replace an avatar already on this install.
                const avatarFile = resolveAvatarWritePath(dataDir, result.avatarPath);
                if (avatarFile) {
                  await writeFileAtomic(avatarFile, Buffer.from(c.avatarBase64, "base64"));
                }
              }
              stats.characters++;
            } catch {
              /* skip failed entries */
            }
            completedItems++;
            emitLegacyProgress("characters", "Importing characters");
          }
        }

        // Import personas
        if (Array.isArray(data.personas)) {
          for (const p of data.personas) {
            try {
              emitLegacyProgress("personas", "Importing personas");
              const created = await chars.createPersona(
                personaWriteFromEncoded({
                  name: p.name,
                  description: p.description ?? "",
                  comment: p.comment,
                  creator: p.creator,
                  personaVersion: p.personaVersion,
                  versioningEnabled:
                    p.versioningEnabled === false || p.versioningEnabled === "false" ? "false" : "true",
                  creatorNotes: p.creatorNotes,
                  phoneticName: typeof p.phoneticName === "string" ? p.phoneticName : "",
                  cardFieldAlternatives:
                    typeof p.cardFieldAlternatives === "string"
                      ? p.cardFieldAlternatives
                      : JSON.stringify(p.cardFieldAlternatives ?? []),
                  summary: typeof p.summary === "string" ? p.summary : "",
                  mes_example: typeof p.mes_example === "string" ? p.mes_example : "",
                  personality: p.personality,
                  backstory: p.backstory,
                  appearance: p.appearance,
                  publicFace: typeof p.publicFace === "string" ? p.publicFace : "",
                  scenario: p.scenario,
                  nameColor: p.nameColor,
                  dialogueColor: p.dialogueColor,
                  boxColor: p.boxColor,
                  trackerCardColors:
                    typeof p.trackerCardColors === "string"
                      ? p.trackerCardColors
                      : JSON.stringify(p.trackerCardColors ?? { mode: "chat" }),
                  personaStats: p.personaStats,
                  tags: typeof p.tags === "string" ? p.tags : JSON.stringify(p.tags ?? []),
                  savedStatusOptions:
                    typeof p.savedStatusOptions === "string"
                      ? p.savedStatusOptions
                      : JSON.stringify(p.savedStatusOptions ?? []),
                  nameAliases: JSON.stringify(normalizeNameAliases(p.nameAliases)),
                  convoDisplayName: typeof p.convoDisplayName === "string" ? p.convoDisplayName : "",
                  aboutMe: typeof p.aboutMe === "string" ? p.aboutMe : "",
                  convoBehavior: typeof p.convoBehavior === "string" ? p.convoBehavior : "",
                  avatarCrop: typeof p.avatarCrop === "string" ? p.avatarCrop : JSON.stringify(p.avatarCrop ?? null),
                }),
                { timestampOverrides: normalizeTimestampOverrides({ createdAt: p.createdAt, updatedAt: p.updatedAt }) },
              );
              stats.personas++;

              if (created && p.avatarBase64) {
                let avatarFile: string | null = null;
                try {
                  const dataDir = getDataDir();
                  const avatarDir = dataPath(dataDir, "avatars");
                  await mkdir(avatarDir, { recursive: true });
                  const avatarName = `persona-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
                  const avatarPath = `avatars/${avatarName}`;
                  avatarFile = resolveInside(avatarDir, avatarName);
                  await writeFile(avatarFile, Buffer.from(p.avatarBase64, "base64"));
                  const updated = await chars.updatePersona(created.id, { avatarPath }, { skipVersionSnapshot: true });
                  if (!updated) throw new Error("Imported Persona disappeared before its avatar could be attached");
                } catch (err) {
                  if (avatarFile) {
                    try {
                      await rm(avatarFile, { force: true });
                    } catch (cleanupErr) {
                      logger.warn(cleanupErr, "[backup] Failed to remove unattached legacy Persona avatar");
                    }
                  }
                  logger.warn(err, "[backup] Skipped optional avatar restoration for imported Persona %s", created.id);
                }
              }
            } catch {
              /* skip */
            }
            completedItems++;
            emitLegacyProgress("personas", "Importing personas");
          }
        }

        // Import lorebooks + entries
        if (Array.isArray(data.lorebooks)) {
          for (const lb of data.lorebooks) {
            try {
              emitLegacyProgress("lorebooks", "Importing lorebooks");
              const created = await lbs.create(
                {
                  name: lb.name,
                  description: lb.description ?? "",
                  category: lb.category ?? "uncategorized",
                  scanDepth: lb.scanDepth,
                  tokenBudget: lb.tokenBudget,
                  entryLimit: lb.entryLimit,
                  recursiveScanning: lb.recursiveScanning,
                  maxRecursionDepth: lb.maxRecursionDepth,
                  excludeFromVectorization: lb.excludeFromVectorization ?? false,
                  vectorQueryDepth: lb.vectorQueryDepth ?? 10,
                  vectorIncludeAssistant: lb.vectorIncludeAssistant === true,
                  vectorScoreThreshold: lb.vectorScoreThreshold ?? 0.3,
                  vectorMaxResults: lb.vectorMaxResults ?? 10,
                  enabled: lb.enabled ?? true,
                  characterId: lb.characterId ?? null,
                  characterIds: Array.isArray(lb.characterIds)
                    ? lb.characterIds.filter((value: unknown): value is string => typeof value === "string")
                    : typeof lb.characterId === "string"
                      ? [lb.characterId]
                      : [],
                  personaId: lb.personaId ?? null,
                  personaIds: Array.isArray(lb.personaIds)
                    ? lb.personaIds.filter((value: unknown): value is string => typeof value === "string")
                    : typeof lb.personaId === "string"
                      ? [lb.personaId]
                      : [],
                  chatId: lb.chatId ?? null,
                  isGlobal: lb.isGlobal ?? false,
                  scope: normalizeLorebookScope(lb.scope),
                  tags: Array.isArray(lb.tags) ? lb.tags : [],
                  generatedBy: lb.generatedBy ?? null,
                  sourceAgentId: lb.sourceAgentId ?? null,
                },
                normalizeTimestampOverrides({ createdAt: lb.createdAt, updatedAt: lb.updatedAt }),
              );
              const folderIdMap = new Map<string, string>();
              if (created && Array.isArray(lb.folders)) {
                // Pass 1: create all folders without parent references
                for (const folder of lb.folders) {
                  const oldId = typeof folder.id === "string" ? folder.id : null;
                  const createdFolder = (await lbs.createFolder((created as any).id, {
                    name: folder.name ?? "Folder",
                    enabled: folder.enabled === "true" || folder.enabled === true,
                    parentFolderId: null,
                    order: folder.order ?? 0,
                  })) as { id?: string } | null;
                  if (oldId && createdFolder?.id) folderIdMap.set(oldId, createdFolder.id);
                }
                // Pass 2: restore nesting using the fully-populated map (same
                // parent→child pattern as the preset group import below). lbs
                // writes through storage without the PATCH route's validation,
                // so each move is gated with canReparentFolder against a mirror
                // of the applied state — a malformed export cannot persist a
                // self-parent or cycle; an invalid link leaves that folder at root.
                const folderRows = Array.from(folderIdMap.values()).map((id) => ({
                  id,
                  lorebookId: (created as any).id as string,
                  parentFolderId: null as string | null,
                }));
                const rowById = new Map(folderRows.map((row) => [row.id, row]));
                for (const folder of lb.folders) {
                  const oldId = typeof folder.id === "string" ? folder.id : null;
                  const oldParentId = typeof folder.parentFolderId === "string" ? folder.parentFolderId : null;
                  if (!oldId || !oldParentId) continue;
                  const newId = folderIdMap.get(oldId);
                  const newParentId = folderIdMap.get(oldParentId);
                  if (!newId || !newParentId) continue;
                  const check = canReparentFolder(folderRows, newId, newParentId);
                  if (!check.ok) {
                    logger.warn(
                      "[backup] Skipping invalid folder parent link in legacy import (folder %s): %s",
                      oldId,
                      check.reason,
                    );
                    continue;
                  }
                  try {
                    await lbs.updateFolder(newId, { parentFolderId: newParentId }, (created as any).id);
                    const row = rowById.get(newId);
                    if (row) row.parentFolderId = newParentId;
                  } catch (err) {
                    logger.warn(err, "[backup] Failed to restore folder nesting during legacy import");
                  }
                }
              }
              if (created && Array.isArray(lb.entries)) {
                for (const entry of lb.entries) {
                  const folderId =
                    typeof entry.folderId === "string" && folderIdMap.has(entry.folderId)
                      ? folderIdMap.get(entry.folderId)
                      : null;
                  await lbs.createEntry({
                    ...entry,
                    lorebookId: (created as any).id,
                    folderId,
                    sourceAgentId: null,
                    sourceMessageRefs: [],
                  });
                }
              }
              stats.lorebooks++;
            } catch {
              /* skip */
            }
            completedItems++;
            emitLegacyProgress("lorebooks", "Importing lorebooks");
          }
        }

        // Import presets with full hierarchy (groups, sections, choice blocks)
        if (Array.isArray(data.presets)) {
          for (const p of data.presets) {
            try {
              emitLegacyProgress("presets", "Importing presets");
              const existing = await presets.getById(p.id);
              if (!existing) {
                const created = await presets.create(
                  {
                    name: `${p.name} (imported)`,
                    description: p.description ?? "",
                    parameters:
                      typeof p.parameters === "string"
                        ? JSON.parse(p.parameters)
                        : (p.parameters ?? p.generationParams),
                    variableGroups:
                      typeof p.variableGroups === "string" ? JSON.parse(p.variableGroups) : (p.variableGroups ?? []),
                    variableValues:
                      typeof p.variableValues === "string" ? JSON.parse(p.variableValues) : (p.variableValues ?? {}),
                  },
                  normalizeTimestampOverrides({ createdAt: p.createdAt, updatedAt: p.updatedAt }),
                );
                if (created) {
                  const newPresetId = (created as any).id;
                  // Map old group IDs → new group IDs for section groupId references
                  const groupIdMap = new Map<string, string>();

                  // Import groups — two passes to handle parent→child ordering
                  if (Array.isArray(p.groups)) {
                    // Pass 1: create all groups without parent references
                    for (const g of p.groups) {
                      try {
                        const newGroup = await presets.createGroup({
                          presetId: newPresetId,
                          name: g.name,
                          parentGroupId: null,
                          order: g.order ?? 100,
                          enabled: g.enabled === "true" || g.enabled === true,
                        });
                        if (newGroup) groupIdMap.set(g.id, (newGroup as any).id);
                      } catch {
                        /* skip individual group */
                      }
                    }
                    // Pass 2: fix parent references using the fully-populated map
                    for (const g of p.groups) {
                      if (g.parentGroupId && groupIdMap.has(g.id) && groupIdMap.has(g.parentGroupId)) {
                        try {
                          await presets.updateGroup(groupIdMap.get(g.id)!, {
                            parentGroupId: groupIdMap.get(g.parentGroupId)!,
                          });
                        } catch {
                          /* skip */
                        }
                      }
                    }
                  }

                  // Import sections
                  if (Array.isArray(p.sections)) {
                    for (const s of p.sections) {
                      try {
                        await presets.createSection({
                          presetId: newPresetId,
                          identifier: s.identifier,
                          name: s.name,
                          content: s.content ?? "",
                          role: s.role ?? "system",
                          enabled: s.enabled === "true" || s.enabled === true,
                          isMarker: s.isMarker === "true" || s.isMarker === true,
                          groupId: s.groupId ? (groupIdMap.get(s.groupId) ?? null) : null,
                          markerConfig:
                            typeof s.markerConfig === "string" ? JSON.parse(s.markerConfig) : (s.markerConfig ?? null),
                          injectionPosition: s.injectionPosition ?? "ordered",
                          injectionDepth: s.injectionDepth ?? 0,
                          injectionOrder: s.injectionOrder ?? 100,
                          forbidOverrides: s.forbidOverrides === "true" || s.forbidOverrides === true,
                          skipWrap: s.skipWrap === "true" || s.skipWrap === true,
                        });
                      } catch {
                        /* skip individual section */
                      }
                    }
                  }

                  // Import choice blocks
                  if (Array.isArray(p.choices)) {
                    for (const cb of p.choices) {
                      try {
                        await presets.createChoiceBlock({
                          presetId: newPresetId,
                          variableName: cb.variableName,
                          question: cb.question,
                          options: typeof cb.options === "string" ? JSON.parse(cb.options) : (cb.options ?? []),
                          multiSelect: cb.multiSelect === "true" || cb.multiSelect === true,
                          separator: cb.separator ?? ", ",
                          randomPick: cb.randomPick === "true" || cb.randomPick === true,
                          displayMode:
                            cb.displayMode === "buttons" || cb.displayMode === "listbox" ? cb.displayMode : "auto",
                          optionSort: cb.optionSort === "alphabetical" ? "alphabetical" : "manual",
                        });
                      } catch {
                        /* skip individual choice block */
                      }
                    }
                  }

                  stats.presets++;
                }
              }
            } catch {
              /* skip */
            }
            completedItems++;
            emitLegacyProgress("presets", "Importing presets");
          }
        }

        // Import agent configs
        if (Array.isArray(data.agents)) {
          for (const a of data.agents) {
            try {
              emitLegacyProgress("agents", "Importing agents");
              // Only import if this agent type doesn't already exist
              const existing = await agents.getByType(a.type);
              if (!existing) {
                await agents.create({
                  type: a.type,
                  name: a.name,
                  description: a.description ?? "",
                  phase: a.phase,
                  enabled: true,
                  connectionId: a.connectionId ?? null,
                  imagePath: a.imagePath ?? null,
                  promptTemplate: a.promptTemplate ?? "",
                  settings: typeof a.settings === "string" ? JSON.parse(a.settings) : (a.settings ?? {}),
                });
                stats.agents++;
              }
            } catch {
              /* skip */
            }
            completedItems++;
            emitLegacyProgress("agents", "Importing agents");
          }
        }

        // Import synced custom themes
        if (Array.isArray(data.themes)) {
          for (const theme of data.themes) {
            try {
              emitLegacyProgress("themes", "Importing themes");
              const duplicate = await themes.findDuplicate(theme.name ?? "", theme.css ?? "");
              const syncedTheme =
                duplicate ??
                (await themes.create({
                  name: theme.name ?? "Imported Theme",
                  css: theme.css ?? "",
                  installedAt: theme.installedAt,
                }));

              if (!duplicate && syncedTheme) {
                stats.themes++;
              }
            } catch {
              /* skip */
            }
            completedItems++;
            emitLegacyProgress("themes", "Importing themes");
          }
        }

        const payload = { success: true, imported: stats, warnings };
        if (wantsProgressStream) {
          sendEvent({ type: "done", data: payload });
          reply.raw.end();
          return;
        }
        return payload;
      } catch (err) {
        if (wantsProgressStream) {
          const message = getBackupErrorMessage(err, "Profile import failed. Check the server logs for details.");
          if (!(err instanceof ProfileImportRequestError)) {
            const logError = err instanceof Error ? err : new Error(message);
            logger.error(logError, "[backup] Profile import failed");
          }
          sendEvent({
            type: "error",
            data: {
              error: err instanceof ProfileImportRequestError ? "Invalid profile export" : "Profile import failed",
              message,
            },
          });
          reply.raw.end();
          return;
        }
        if (err instanceof ProfileImportRequestError) {
          return sendProfileImportRequestError(reply, err);
        }
        return sendBackupRouteError(reply, err, "Profile import");
      } finally {
        stopKeepalive();
      }
    } finally {
      if (!retainInputForPreview) await importInput.cleanup?.();
    }
  };
  const profileImportJsonBodyLimit = async (
    req: FastifyRequest,
    _reply: FastifyReply,
    payload: NodeJS.ReadableStream,
  ) => {
    const contentType = String(req.headers["content-type"] ?? "").toLowerCase();
    if (contentType.includes("multipart/form-data")) return payload;
    let received = 0;
    const limiter = new Transform({
      transform(chunk, _encoding, callback) {
        received += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
        if (received > PROFILE_IMPORT_BODY_LIMIT_BYTES) {
          const error = new Error("Profile import JSON exceeds the upload limit.") as Error & { statusCode: number };
          error.statusCode = 413;
          callback(error);
          return;
        }
        callback(null, chunk);
      },
    });
    const receivedEncodedLength = Number(
      (payload as NodeJS.ReadableStream & { receivedEncodedLength?: number }).receivedEncodedLength,
    );
    Object.defineProperty(limiter, "receivedEncodedLength", {
      configurable: true,
      get: () => {
        const currentLength = Number(
          (payload as NodeJS.ReadableStream & { receivedEncodedLength?: number }).receivedEncodedLength,
        );
        return Number.isFinite(currentLength) ? currentLength : receivedEncodedLength;
      },
    });
    void pipeline(payload, limiter).catch(() => {
      (payload as NodeJS.ReadableStream & { destroy: () => void }).destroy();
      limiter.destroy();
    });
    return limiter;
  };
  app.post(
    "/import-profile",
    {
      bodyLimit: Number.MAX_SAFE_INTEGER,
      config: { rateLimit: BACKUP_RATE_LIMIT },
      preParsing: profileImportJsonBodyLimit,
    },
    (req, reply) => handleProfileImport(req, reply, false),
  );

  // The newest safety copy, for the Undo and Delete Safety Copy buttons. A copy without a usable
  // record (a stop mid-import) can't be undone from, but can still be deleted to free its space.
  app.get("/import-profile/undo", { config: { rateLimit: BACKUP_RATE_LIMIT } }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Undo profile import" })) return;
    const newest = (await listPreImportBackups()).at(-1);
    const safetyCopy = newest ? await stat(join(getBackupsRoot(), newest)).catch(() => null) : null;
    if (!safetyCopy) return { available: false };
    return { available: Boolean(await readUndoRecord(app.db)), savedAt: safetyCopy.mtime.toISOString() };
  });
  app.post("/import-profile/undo", { config: { rateLimit: BACKUP_RATE_LIMIT } }, (req, reply) =>
    handleProfileImport(req, reply, true),
  );
  // Frees the space the safety copy takes without undoing anything; Android can't reach the folder.
  app.delete("/import-profile/undo", { config: { rateLimit: BACKUP_RATE_LIMIT } }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Delete profile import safety copy" })) return;
    // The lock keeps it from removing a copy while an import is still writing it.
    await withAutomaticBackupLifecycleLock(() => removeAllPreImportBackups(app.db));
    return { success: true };
  });
}
