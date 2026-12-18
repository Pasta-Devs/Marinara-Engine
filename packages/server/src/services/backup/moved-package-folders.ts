// Old data folders that packages have copied into package-data/<id> (Capability API 1.866's adoptLegacyFolder). A
// profile or backup made before such a copy holds the package's files in the old folder, which the package no longer
// reads, so Import Profile restores them to the copy instead.
import { logger } from "../../lib/logger.js";
import { DATA_FOLDERS } from "../../platform/data-layout.js";
import { adoptedLegacyFolders } from "../../platform/package-file-store.js";
import { legacyDataFolderRefusal } from "../capability-packages/capability-package-files.js";
import { capabilityPackageManager } from "../capability-packages/package-manager.service.js";
import { normalizeProfileAssetPath, type ProfileStorageSnapshot } from "./profile-archive-rules.js";

/** An old folder an installed package has copied, and where the copy is; both relative to the data folder. */
export type MovedPackageFolder = { packageId: string; folder: string; to: string };

const LONG_TERM_MEMORY_PACKAGE = "long-term-memory";

/** Whether a profile path is part of Long-Term Memory's vault, in its old folder or in the package's own. */
export function isLongTermMemoryAssetPath(path: string): boolean {
  return (
    path.startsWith(`${DATA_FOLDERS.longTermMemory}/`) ||
    path.startsWith(`${DATA_FOLDERS.packageData}/${LONG_TERM_MEMORY_PACKAGE}/`)
  );
}

/** Where Long-Term Memory's vault may be in this install: its old folder and the copy the package reads now. */
export function longTermMemoryVaultFolders(moved: readonly MovedPackageFolder[]): string[] {
  return [
    DATA_FOLDERS.longTermMemory,
    ...moved
      .filter((move) => move.packageId === LONG_TERM_MEMORY_PACKAGE && move.folder === DATA_FOLDERS.longTermMemory)
      .map((move) => move.to),
  ];
}

/**
 * The folders installed packages list in `legacyDataFolders` and have finished copying. A package whose installed
 * version no longer lists a folder (one that went back to a version from before the copy) reads the old folder again,
 * so that folder is left out. When this can't be read, nothing is moved and files restore where they were.
 */
export async function readMovedPackageFolders(dataDir: string): Promise<MovedPackageFolder[]> {
  try {
    const installed = await capabilityPackageManager.installed();
    const others = installed.map(({ id, manifest }) => ({ id, legacyDataFolders: manifest.legacyDataFolders }));
    const moved: MovedPackageFolder[] = [];
    for (const { id, manifest } of installed) {
      const declared = manifest.legacyDataFolders ?? [];
      if (declared.length === 0) continue;
      const adopted = await adoptedLegacyFolders(dataDir, id);
      for (const folder of declared) {
        const to = adopted.get(folder);
        if (to && !legacyDataFolderRefusal(id, folder, declared, others)) moved.push({ packageId: id, folder, to });
      }
    }
    return moved;
  } catch (error) {
    // ponytail: one unreadable registry or record leaves every package's files at their old paths, as before #11001.
    // Catch per package if a broken record ever turns up in practice.
    logger.warn(error, "[backup] Could not read which folders packages have copied; files restore where they were");
    return [];
  }
}

/**
 * Where Import Profile writes the profile files that don't restore at their own path: a file in a folder a package has
 * copied goes into that copy. A profile with any file in the package's own folder was made after the copy, and its old
 * folder is the one the copy left as it was, so both restore where they are and neither replaces the other.
 */
export function movedProfileAssetPaths(
  snapshot: ProfileStorageSnapshot,
  moved: readonly MovedPackageFolder[],
): Map<string, string> {
  const paths = (Array.isArray(snapshot.files) ? snapshot.files : []).flatMap(
    (file) => normalizeProfileAssetPath(file?.path) ?? [],
  );
  const restoreAt = new Map<string, string>();
  for (const { packageId, folder, to } of moved) {
    const packageFolder = `${DATA_FOLDERS.packageData}/${packageId}/`;
    if (paths.some((path) => path.startsWith(packageFolder))) continue;
    for (const path of paths) {
      if (!path.startsWith(`${folder}/`)) continue;
      const target = normalizeProfileAssetPath(`${to}/${path.slice(folder.length + 1)}`);
      if (target) restoreAt.set(path, target);
    }
  }
  return restoreAt;
}
