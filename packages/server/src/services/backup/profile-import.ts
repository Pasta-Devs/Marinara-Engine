// Import Profile (#10605): previews, counting a profile's items, and writing a profile snapshot over this install's rows
// and files. routes/backup.routes.ts reads the request and answers it.
import { FILE_BACKED_TABLES } from "../../db/file-backed-store.js";
import { saveLinkedRoleplayChoices } from "../../db/linked-roleplay-in-story-migration.js";
import { migrateLegacyNoodleAccountRow } from "../../db/noodle-platform-migration.js";
import { migrateLegacyPersonaRow } from "../../db/persona-card-migration.js";
import { LEGACY_PERSONA_TABLE_NAMES, type LegacyPersonaTableName } from "../../db/legacy-persona-tables.js";
import { and, eq, notInArray } from "../../db/file-query.js";
import { isSameMovedRow, mapLegacyPersonaRow } from "../../db/persona-library-migration.js";
import { migrateLegacyNoodlePostAccessRow } from "../../db/noodle-access-migration.js";
import * as schema from "../../db/schema/index.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { createChatPresetsStorage } from "../storage/chat-presets.storage.js";
import { linkConnectionAccounts } from "../storage/connection-accounts.storage.js";
import { loadFeatureSettings } from "../features/feature-settings.js";
import {
  isStockMarinaraUniversalPreset,
  type ChatPreset,
  type ExportEnvelope,
  type ImportTagOptions,
} from "@marinara-engine/shared";
import {
  applyLegacyProfileImportSelection,
  applyProfileImportSelection,
  describeLegacyProfileContents,
  describeProfileSnapshotContents,
  type ProfileImportSelection,
} from "./profile-import-selection.js";
import { getDataDir } from "../../utils/data-dir.js";
import { flushDB, type DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { ProfileImportAssetValidationError } from "../import/profile-import-assets.js";
import {
  cleanupStagedProfileAssets,
  compareOriginalsWithCopy,
  promoteStagedProfileAssets,
  rollbackPromotedProfileAssets,
  stageProfileImportAssets,
  type ProfileImportAssetInput,
  type StagedProfileImportAssets,
} from "../../platform/profile-import-staging.js";
import { ProfileImportRequestError } from "../import/profile-import-errors.js";
import { planProfileNoodleImport } from "../import/profile-import-noodle.js";
import { getCapabilityService } from "../capability-packages/capability-service-registry.service.js";
import { personalServerExtensionRuntime } from "../extensions/personal-server-extension-runtime.js";
import { withAutomaticBackupLifecycleLock } from "./automatic-backups.js";
import { getBackupErrorMessage } from "../../platform/backup/backups-folder.js";
import {
  onlyRowsAndFilesWritten,
  parseUndoRecord,
  withoutWhatAlreadyExists,
  rowsAndFilesAdded,
  removeRowsAdded,
  removeFilesAdded,
  type ProfileImportUndoRecord,
  type ProfileImportAdditions,
  type ProfileImportWrites,
} from "./safety-copies.js";
import {
  finishPreImportBackup,
  hasImportJournal,
  preImportBackupPath,
  removeImportJournal,
  removePreImportBackup,
  writeImportJournal,
  writePreImportBackup,
} from "../../platform/backup/safety-copy-files.js";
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
  schemaPrimaryKeyColumn,
  withProfileLocalDestinations,
} from "./profile-rows.js";
import {
  addProfileImportWarning,
  getProfileAssetManifestSize,
  isProfileStorageSnapshot,
  normalizeProfileAssetPath,
  type ProfileAssetReader,
  type ProfileImportInput,
  type ProfileImportWarning,
  type ProfileStorageSnapshot,
} from "./profile-archive-rules.js";
import { readProfileImportArchive } from "../../platform/backup/profile-archive.js";
import { isLongTermMemoryAssetPath, movedProfileAssetPaths, readMovedPackageFolders } from "./moved-package-folders.js";

import {
  addProfileImportSecurityWarnings,
  buildProfileImportSecuritySummary,
  addProfileStoragePreviewSecurityWarnings,
} from "./profile-import-security.js";
import {
  countLegacyProfileImportItems,
  importLegacyProfile,
  previewLegacyProfileImportStats,
} from "./legacy-profile-import.js";
import { tagProfileImportRow } from "./profile-rows.js";

/** Optional private boundary of the active Long-Term Memory package's runtime service. */
type LongTermMemoryVaultRuntime = {
  withVaultMutation?: <T>(operation: () => Promise<T>) => Promise<T>;
};

export type ProfileImportStats = {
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

export type ProfileImportProgress = {
  phase: string;
  label: string;
  completedItems: number;
  totalItems: number;
  imported: ProfileImportStats;
};

export type ProfileImportProgressReporter = (progress: ProfileImportProgress) => void;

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

/**
 * Imported prompt presets and settings profiles are written with the default and active marks they had, next to this
 * install's (#11559). This leaves one default preset: the one chosen on this install, else the one chosen on the
 * profile's, else this install's stock preset (a stock preset as default is no choice, and the profile's copy of it may
 * be older). Settings profiles end as they would after a start. An undo gives back the marks the import took, but not one
 * that has been moved since: that is the person's later choice (#11570).
 */
async function settleDefaults(
  tx: DB,
  before: { presets: Array<typeof schema.promptPresets.$inferSelect>; profiles: ChatPreset[] },
  importedPresets: Array<Record<string, unknown>>,
  options: { keepExisting: boolean; undoRecord: ProfileImportUndoRecord | null; writes?: ProfileImportWrites },
) {
  const { keepExisting, undoRecord, writes } = options;
  const isDefault = (preset: Record<string, unknown>) => preset.isDefault === "true";
  const presets = await tx.select().from(schema.promptPresets);
  const own = before.presets.find(isDefault);
  const imported = importedPresets.find(isDefault);
  /** On an undo: whether the preset or settings profile that has a mark now is not the one the import left it on. */
  const chosenSince = ({ id }: { id: string }) => undoRecord?.defaultsAfter?.includes(id) === false;
  let chosen: { id?: unknown } | undefined;
  // The undo has already deleted what the import added, so a default chosen among those is gone.
  const stays = (row: { id?: unknown } | undefined) => presets.some((preset) => preset.id === row?.id);
  if (own && chosenSince(own) && (!undoRecord || stays(own))) {
    chosen = own;
  } else if (undoRecord) {
    chosen =
      presets.find((preset) => undoRecord.replacedDefaults.includes(preset.id)) ??
      (stays(imported) ? imported : undefined) ??
      (stays(own) ? own : undefined) ??
      presets.find((preset) => undoRecord.defaultsAfter?.includes(preset.id)) ??
      presets.find(isStockMarinaraUniversalPreset);
  } else if (own && (keepExisting || !isStockMarinaraUniversalPreset(own))) {
    chosen = own;
  } else if (imported && !isStockMarinaraUniversalPreset(imported)) {
    chosen = imported;
  } else {
    chosen = presets.find(isStockMarinaraUniversalPreset);
  }
  if (chosen) {
    const { promptPresets } = schema;
    // "Keep my current versions" changes nothing on this install's own rows.
    const kept = keepExisting ? before.presets.filter(isDefault).map((preset) => preset.id) : [];
    await tx
      .update(promptPresets)
      .set({ isDefault: "false" })
      .where(and(eq(promptPresets.isDefault, "true"), notInArray(promptPresets.id, [chosen.id, ...kept])));
    await tx.update(promptPresets).set({ isDefault: "true" }).where(eq(promptPresets.id, chosen.id));
    if (own && own.id !== chosen.id) writes?.replacedDefaults.push(own.id);
  }

  const storage = createChatPresetsStorage(tx);
  for (const id of undoRecord?.replacedDefaults ?? []) await storage.setActive(id);
  // After those: where the active profile was chosen since the import, that one stays active in its mode.
  const profilesSince = before.profiles.filter((profile) => profile.isActive && chosenSince(profile));
  for (const { id } of profilesSince) if (await storage.getById(id)) await storage.setActive(id);
  await storage.ensureDefaults();
  const profiles = await storage.list();
  for (const active of before.profiles.filter((profile) => profile.isActive)) {
    // ensureDefaults() deletes the newer of two Defaults: where that was this install's, the other one stands for it.
    const now =
      profiles.find((profile) => profile.id === active.id) ??
      profiles.find((profile) => profile.isDefault && profile.mode === active.mode);
    if (now && !now.isActive) writes?.replacedDefaults.push(now.id);
  }
  const marked = [chosen, ...profiles.filter((profile) => profile.isActive)];
  if (writes) writes.defaultsAfter = marked.flatMap((row) => (row ? [String(row.id)] : []));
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

function countProfileStorageSnapshotItems(snapshot: ProfileStorageSnapshot) {
  const tableRows = FILE_BACKED_TABLES.reduce((count, tableName) => {
    if (!profileTableObjects.has(tableName)) return count;
    const rows = snapshot.tables[tableName];
    return count + (Array.isArray(rows) ? rows.length : 0);
  }, 0);
  return tableRows + (Array.isArray(snapshot.files) ? snapshot.files.length : 0);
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
  restoreAt: ReadonlyMap<string, string>,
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
    const target = restoreAt.get(safePath);
    return [
      {
        path: target ?? safePath,
        ...(target ? { checkedAs: safePath } : {}),
        expectedSize,
        read: () =>
          typeof file.data === "string" ? Buffer.from(file.data, "base64") : readAsset ? readAsset(safePath) : null,
      },
    ];
  });
}

/** True when the profile's declared asset inputs touch the active Long-Term Memory vault, in either of its folders. */
function profileImportTouchesLongTermMemory(assets: ReadonlyArray<{ path: string }>): boolean {
  return assets.some((asset) => isLongTermMemoryAssetPath(asset.path));
}

async function importProfileStorageSnapshot(
  db: DB,
  snapshot: ProfileStorageSnapshot,
  warnings: ProfileImportWarning[],
  onProgress?: ProfileImportProgressReporter,
  readAsset?: ProfileAssetReader,
  /** Filled with the key of every row written over by key and every file restored, for Undo Last Import. */
  writes?: ProfileImportWrites,
  steps: {
    /** Runs once the snapshot's rows are written, before the default preset and the active settings profiles are settled. */
    afterRows?: (tx: DB) => Promise<void>;
    /** Runs once the rows are written in memory and the files staged, before the first file is replaced. */
    beforeReplacing?: (staged: StagedProfileImportAssets) => Promise<void>;
    /** Runs inside the import's transaction once everything is written, so what it saves commits with the import. */
    beforeCommit?: (tx: DB) => Promise<void>;
    /** Runs as soon as all of it is saved. */
    afterCommit?: () => Promise<void>;
  } = {},
  /** "Keep my current versions": a row that already exists is skipped instead of written over. */
  keepExisting = false,
  /** Profile paths written elsewhere: into the folder a package copied their old folder to (movedProfileAssetPaths). */
  restoreAt: ReadonlyMap<string, string> = new Map(),
  /** The "Tag imported" / "Tag source" checkboxes; left out, nothing is tagged. */
  importTags?: ImportTagOptions,
  /** The record an undo runs from; null for an import. */
  undoRecord: ProfileImportUndoRecord | null = null,
) {
  validateProfileStorageTableInputs(snapshot);
  const assetInputs = buildProfileImportAssetInputs(snapshot, readAsset, warnings, restoreAt);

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
      await db.transaction(async (tx) => {
        const before = {
          presets: await tx.select().from(schema.promptPresets),
          profiles: await createChatPresetsStorage(tx).list(),
        };
        const localStockPresetId = (before.presets.find(isStockMarinaraUniversalPreset)?.id as string) ?? null;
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
            cleanRow = tagProfileImportRow(tableName, cleanRow, importTags);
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
        await steps.afterRows?.(tx);
        // In the transaction, and before the journal: both of Undo's records list what this takes from this install.
        await settleDefaults(tx, before, plannedSnapshot.tables.prompt_presets ?? [], {
          keepExisting,
          undoRecord,
          writes,
        });

        if (writes) writes.files = stagedAssets.assets.map((asset) => asset.path);
        await steps.beforeReplacing?.(stagedAssets);
        await promoteStagedProfileAssets(stagedAssets, undoRecord !== null, keepExisting);
        for (const asset of stagedAssets.assets) {
          if (asset.emptyIndex) continue;
          files++;
          completedItems++;
          emit("files", `Restoring ${asset.path}`, files);
        }
        await steps.beforeCommit?.(tx);
        await flushDB();
      });
      committed = true;
      await steps.afterCommit?.();
      if ((tableCounts.installed_extensions ?? 0) > 0) {
        await personalServerExtensionRuntime.reloadAll();
      }
      if ((tableCounts.chats ?? 0) > 0) {
        await saveLinkedRoleplayChoices(db).catch((error: unknown) =>
          logger.warn(error, "[backup] Could not save the choice of imported Roleplay links; retrying next startup"),
        );
      }
      if ((tableCounts.app_settings ?? 0) > 0) {
        // Rows were written raw, so the cached feature switches still hold the pre-import values.
        await loadFeatureSettings(createAppSettingsStorage(db)).catch((error: unknown) =>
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
  return longTermMemoryVaultMutation ? longTermMemoryVaultMutation(runProfileImport) : runProfileImport();
}

/**
 * The profile Import Profile previewed last, kept until the import that names its token, a discard, the next preview or
 * shutdown. Never more than one: a ZIP's copy on disk is as large as the backup, and a client that never got the answer
 * with the token can't discard it (#11565). It has no time limit, since coming back late would mean uploading a large
 * profile again (#5627).
 */
export function createProfileImportPreviews() {
  let kept: { token: string; input: ProfileImportInput } | null = null;
  /** Deletes each discarded profile's copy: one that could not be deleted is tried again with the next. */
  const cleanups = new Set<() => Promise<void>>();
  const take = async (token: string | undefined) => {
    if (!kept || kept.token !== token) return null;
    const { input } = kept;
    kept = null;
    return input;
  };
  const discard = async (token = kept?.token) => {
    const input = await take(token);
    if (input?.cleanup) cleanups.add(input.cleanup);
    for (const cleanup of cleanups) {
      try {
        await cleanup();
        cleanups.delete(cleanup);
      } catch (error) {
        logger.warn(error, "[backup] Failed to remove a staged profile preview");
      }
    }
  };
  return {
    /** Keeps a previewed profile in place of the one before it, and returns the token that imports it. */
    async keep(input: ProfileImportInput) {
      // Takes the earlier one off at once and deletes its copy after that.
      const discarding = discard();
      const token = crypto.randomUUID();
      kept = { token, input };
      await discarding;
      return token;
    },
    /** The previewed profile, no longer kept so it imports once; null when the token is not the kept one's. */
    take,
    discard,
    close: () => discard(),
  };
}

/**
 * Undo Last Import's input: the safety copy the record names, cut down to the rows and files that import wrote. Throws
 * ProfileImportRequestError when the copy holds no profile snapshot.
 */
export async function readUndoImportInput(
  undoRecord: ProfileImportUndoRecord,
): Promise<{ importInput: ProfileImportInput; undoRemovals: ProfileImportAdditions }> {
  // Only the tables the import wrote: a whole-library copy would otherwise be loaded into memory.
  const importInput = await readProfileImportArchive(
    preImportBackupPath(undoRecord.copy),
    new Set(Object.keys(undoRecord.rows)),
  );
  const safetyData = importInput.envelope?.data as Record<string, unknown> | undefined;
  if (!safetyData || !isProfileStorageSnapshot(safetyData.fileStorage)) {
    throw new ProfileImportRequestError("The safety copy from before the last import could not be read.");
  }
  /** What the last import added (not in its safety copy), removed along with putting rows back. */
  const undoRemovals = rowsAndFilesAdded(safetyData.fileStorage, undoRecord);
  safetyData.fileStorage = onlyRowsAndFilesWritten(safetyData.fileStorage, undoRecord);
  // The copy's asset check covered every file; only the ones being put back matter here.
  const filesWritten = new Set(undoRecord.files);
  importInput.warnings = importInput.warnings?.filter(
    (warning) =>
      (warning.type !== "missing_asset" && warning.type !== "skipped_asset") || filesWritten.has(warning.path),
  );
  return { importInput, undoRemovals };
}

const FILES_NAMED = 5;

/**
 * Just before an import replaces its first file: the safety copy must hold every original, and the journal naming what
 * is replaced must be on disk. A stop from here on leaves an Undo that puts back everything the import replaced.
 */
async function keepWayBack(
  safetyCopy: { copy: string; files: ReadonlySet<string> },
  writes: ProfileImportWrites,
  staged: StagedProfileImportAssets,
) {
  const { missing, otherNames } = await compareOriginalsWithCopy(staged, safetyCopy.files);
  if (missing.length > 0) {
    const named = missing.slice(0, FILES_NAMED).join(", ");
    const more = missing.length > FILES_NAMED ? ` and ${missing.length - FILES_NAMED} more` : "";
    throw new Error(
      `Nothing was imported, because the safety copy could not include files this import would replace: ${named}${more}. ` +
        "Close any app that has them open, then try again. Keep my current versions leaves them as they are.",
    );
  }
  writes.files.push(...otherNames);
  try {
    await writeImportJournal(safetyCopy.copy, JSON.stringify({ copy: safetyCopy.copy, ...writes }));
    await finishPreImportBackup(safetyCopy.copy);
  } catch (error) {
    throw safetyCopyFailure(error);
  }
}

function safetyCopyFailure(error: unknown) {
  const reason = getBackupErrorMessage(error, "The safety copy could not be written.");
  return new Error(`Nothing was imported, because a safety copy could not be saved first. ${reason}`, { cause: error });
}

/** A read profile, ready to preview or import. */
export type PlannedProfileImport = {
  data: Record<string, any>;
  warnings: ProfileImportWarning[];
  totalItems: number;
  /** Profile files that restore into the folder a package copied their old folder to, by profile path. */
  restoreAt: ReadonlyMap<string, string>;
  /** Set for a preview: what the import would bring, and whether it can be undone or keeps current versions. */
  preview: {
    imported: ProfileImportStats;
    undoable: boolean;
    keepsExisting: boolean;
    /** What the file holds, listed before the choice so the review page can offer all of it. */
    contents: ReturnType<typeof describeProfileSnapshotContents> | ReturnType<typeof describeLegacyProfileContents>;
    /** With "Keep my current versions": the kinds the whole file holds, so "nothing to add" can tell why. */
    fileContents?: Array<Omit<ReturnType<typeof describeProfileSnapshotContents>["kinds"][number], "items">>;
  } | null;
};

/**
 * Readies a read profile for Import Profile: drops the settings that belong to this install, leaves out what is already
 * here for "Keep my current versions", and counts the items. A preview also gets its counts and security warnings.
 */
export async function planProfileImport(
  db: DB,
  envelope: ExportEnvelope,
  importInput: ProfileImportInput,
  options: { keepExisting: boolean; previewOnly: boolean; selection?: ProfileImportSelection | null },
): Promise<PlannedProfileImport> {
  const { keepExisting, previewOnly, selection } = options;
  // A copy: the profile a preview keeps for its import must still list every file, since which ones move depends on
  // all of them, not only on those "Keep my current versions" leaves in.
  let data = { ...(envelope.data as Record<string, any>) };
  const warnings = importInput.warnings ?? [];
  // Settings that belong to this install, the Undo record among them, and rows not keyed by text: a profile can't
  // bring or replace them.
  const importedSettings = isProfileStorageSnapshot(data.fileStorage) ? data.fileStorage.tables.app_settings : null;
  if (Array.isArray(importedSettings)) {
    data.fileStorage.tables.app_settings = importedSettings.filter(isPortableProfileSetting);
  }
  // With "Keep my current versions" on, the review page also says what the whole file holds, so
  // "nothing to add" can tell a file that is all here already from a file that holds little.
  const fileContents =
    previewOnly && keepExisting && isProfileStorageSnapshot(data.fileStorage)
      ? describeProfileSnapshotContents(data.fileStorage).kinds.map(({ items: _items, ...kind }) => kind)
      : undefined;
  let restoreAt: ReadonlyMap<string, string> = new Map();
  if (isProfileStorageSnapshot(data.fileStorage)) {
    // Decided from every file the profile has, before "Keep my current versions" leaves out the ones already here.
    const moved = await readMovedPackageFolders(getDataDir());
    restoreAt = movedProfileAssetPaths(data.fileStorage, moved);
    if (keepExisting) data.fileStorage = await withoutWhatAlreadyExists(db, data.fileStorage, moved);
  }
  // What the file holds, listed before the choice so the review page can offer all of it.
  const contents = previewOnly
    ? isProfileStorageSnapshot(data.fileStorage)
      ? describeProfileSnapshotContents(data.fileStorage)
      : describeLegacyProfileContents(data)
    : undefined;
  if (selection) {
    if (isProfileStorageSnapshot(data.fileStorage)) {
      data.fileStorage = applyProfileImportSelection(data.fileStorage, selection);
      // Warnings about files that were left out no longer apply.
      const keptFiles = new Set(
        data.fileStorage.files.map((file: { path?: unknown }) => normalizeProfileAssetPath(file?.path) ?? ""),
      );
      const keptWarnings = warnings.filter(
        (warning) =>
          (warning.type !== "missing_asset" && warning.type !== "skipped_asset") || keptFiles.has(warning.path),
      );
      warnings.splice(0, warnings.length, ...keptWarnings);
    } else {
      data = applyLegacyProfileImportSelection(data, selection);
    }
  }
  const profileStoragePreviewStats = isProfileStorageSnapshot(data.fileStorage)
    ? previewProfileStorageSnapshotStats(data.fileStorage, importInput.readAsset, warnings)
    : null;
  // Which messages are missing is only known once the import writes them (withoutWhatAlreadyExists).
  if (keepExisting && profileStoragePreviewStats) profileStoragePreviewStats.messages = 0;
  if (previewOnly && isProfileStorageSnapshot(data.fileStorage)) {
    await planProfileNoodleImport(db, data.fileStorage, warnings as Parameters<typeof planProfileNoodleImport>[2]);
    await addProfileStoragePreviewSecurityWarnings(db, data.fileStorage, warnings);
  }
  const totalItems = isProfileStorageSnapshot(data.fileStorage)
    ? Math.max(1, countProfileStorageSnapshotItems(data.fileStorage))
    : Math.max(1, countLegacyProfileImportItems(data));

  if (!previewOnly) return { data, warnings, totalItems, restoreAt, preview: null };
  return {
    data,
    warnings,
    totalItems,
    restoreAt,
    preview: {
      imported: profileStoragePreviewStats ?? previewLegacyProfileImportStats(data, warnings),
      // Older profiles, and "Keep my current versions", only add items, so they need no safety copy
      // and leave nothing to undo.
      undoable: !keepExisting && isProfileStorageSnapshot(data.fileStorage),
      // Older profiles can't keep current versions: their import always adds next to them.
      keepsExisting: keepExisting && isProfileStorageSnapshot(data.fileStorage),
      contents: contents!,
      ...(fileContents ? { fileContents } : {}),
    },
  };
}

/**
 * Imports a planned profile. A profile snapshot is written over the rows it names, after a safety copy unless it keeps
 * current versions or is an undo, and its Undo record commits with it. An older profile adds its items next to what is
 * here. `undoRecord` is the record an undo runs from.
 */
export async function importProfile(
  db: DB,
  plan: PlannedProfileImport,
  options: {
    undo: boolean;
    undoRecord: ProfileImportUndoRecord | null;
    keepExisting: boolean;
    readAsset: ProfileAssetReader | undefined;
    onProgress: ProfileImportProgressReporter | undefined;
    /** The "Tag imported" / "Tag source" checkboxes. */
    importTags?: ImportTagOptions;
    /** Undo: what the last import added, removed along with putting rows back. */
    undoRemovals?: ProfileImportAdditions | null;
  },
): Promise<{ success: true; imported: ProfileImportStats; warnings: ProfileImportWarning[] }> {
  const { data, warnings, totalItems } = plan;
  const { undo, undoRecord, keepExisting, readAsset, onProgress, importTags, undoRemovals } = options;
  if (isProfileStorageSnapshot(data.fileStorage)) {
    let safetyCopy: Awaited<ReturnType<typeof writePreImportBackup>> | null = null;
    if (!undo && !keepExisting) {
      // Import overwrites rows that already exist, so keep a way back before the first write.
      onProgress?.({
        phase: "safety-copy",
        label: "Saving a safety copy",
        completedItems: 0,
        totalItems,
        imported: { characters: 0, personas: 0, lorebooks: 0, presets: 0, agents: 0, themes: 0 },
      });
      try {
        safetyCopy = await withAutomaticBackupLifecycleLock(() => writePreImportBackup(db));
      } catch (err) {
        throw safetyCopyFailure(err);
      }
    }
    const writes: ProfileImportWrites = { rows: {}, files: [], replacedDefaults: [] };
    let replacedCopy: string | undefined;
    let imported: Awaited<ReturnType<typeof importProfileStorageSnapshot>>;
    try {
      imported = await importProfileStorageSnapshot(
        db,
        data.fileStorage,
        warnings,
        onProgress,
        readAsset,
        writes,
        // An import that keeps current versions replaces nothing, so it needs no way back and the previous Undo stays.
        keepExisting
          ? {}
          : {
              beforeReplacing: async (staged) => {
                if (safetyCopy) await keepWayBack(safetyCopy, writes, staged);
                // An undo stopped midway is offered again: until it ends, its copy has a journal like an import's.
                else if (undoRecord && !undoRecord.unfinished) {
                  await writeImportJournal(undoRecord.copy, JSON.stringify(undoRecord)).catch((err: unknown) => {
                    const reason = getBackupErrorMessage(err, "It could not be written.");
                    throw new Error(`Nothing was undone, because a record of it could not be saved first. ${reason}`, {
                      cause: err,
                    });
                  });
                }
              },
              // Before the default preset is settled, so it never ends on one that goes.
              afterRows: async (tx) => {
                if (undoRemovals) await removeRowsAdded(tx, undoRemovals.rows);
              },
              // The Undo record commits with the rows it lists: an undo clears it, an import replaces it.
              beforeCommit: async (tx) => {
                const undoSettings = createAppSettingsStorage(tx);
                const currentCopy = parseUndoRecord(await undoSettings.get(PROFILE_IMPORT_UNDO_SETTING))?.copy;
                if (undo) {
                  if (currentCopy === undoRecord?.copy) return undoSettings.remove(PROFILE_IMPORT_UNDO_SETTING);
                  // The import this undoes stopped before its own record: the one there is an earlier import's.
                  if (undoRecord?.unfinished) return;
                  // A second undo, or an import that finished since this undo read the record, rolls this one back.
                  throw new Error("Nothing was undone, because another import or undo finished first.");
                }
                replacedCopy = currentCopy;
                await undoSettings.set(
                  PROFILE_IMPORT_UNDO_SETTING,
                  JSON.stringify({ copy: safetyCopy?.copy, ...writes }),
                );
              },
              afterCommit: async () => {
                if (undoRemovals?.files.length) await removeFilesAdded(undoRemovals.files);
                // The copy an undo used is no longer needed.
                if (undoRecord) await removePreImportBackup(undoRecord.copy);
                if (safetyCopy) await removeImportJournal(safetyCopy.copy);
                // Nor is the one this import's record replaced, unless its import never finished: that copy holds what
                // was here before both, and is offered again once this import is undone.
                if (replacedCopy && !hasImportJournal(replacedCopy)) {
                  await removePreImportBackup(replacedCopy);
                }
              },
            },
        keepExisting,
        // Undo puts each file back at the path the import wrote it to.
        undo ? undefined : plan.restoreAt,
        importTags,
        undoRecord,
      );
    } catch (error) {
      // The rollback kept the previous record, so its Undo still works, and what this run saved goes. If the rollback
      // failed too, the copy is the only way back: it stays with its journal, so Undo Last Import is offered for it.
      if (!(error instanceof AggregateError)) {
        if (safetyCopy) await removePreImportBackup(safetyCopy.copy);
        else if (undoRecord && !undoRecord.unfinished) await removeImportJournal(undoRecord.copy);
      }
      throw error;
    }
    return { success: true, imported, warnings };
  }
  return {
    success: true,
    imported: await importLegacyProfile(db, data, warnings, totalItems, onProgress, importTags),
    warnings,
  };
}
