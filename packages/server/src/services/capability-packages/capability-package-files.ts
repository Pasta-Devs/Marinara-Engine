// api.files (Capability API 1.866): a package's own folder, data-folder/package-data/<package id>, through the
// platform's file store. This file decides which old folders a package may copy into it (adoptLegacyFolder).
import type { InstalledCapabilityPackage } from "@marinara-engine/shared";
import { DATA_FOLDERS } from "../../platform/data-layout.js";
import { openPackageFileStore, type PackageFileStore } from "../../platform/package-file-store.js";

export type CapabilityPackageFiles = Omit<PackageFileStore, "adoptLegacyFolder"> & {
  /** Copies a folder the manifest names in `legacyDataFolders` into the store once; see legacyDataFolderRefusal. */
  adoptLegacyFolder(folder: string, options?: { into?: string }): ReturnType<PackageFileStore["adoptLegacyFolder"]>;
};

/**
 * Engine data folders a package wrote its own files into before packages had a store, by package id. Only the
 * package named here may adopt one of them (or a folder inside it).
 */
const ENGINE_FOLDERS_PACKAGES_USED: Readonly<Record<string, readonly string[]>> = {
  "long-term-memory": [DATA_FOLDERS.longTermMemory],
  "conversation-calls": [DATA_FOLDERS.conversationCallCharacterVideos],
  quartermaster: [`${DATA_FOLDERS.gallery}/quartermaster`],
  slurp2: [`${DATA_FOLDERS.gallery}/slurp2-media`],
};

/** Packages kept files in capability-package-data/<their id>: a package may adopt only its own. */
const SHARED_PACKAGE_FOLDER = "capability-package-data";

/** Windows and macOS take "Gallery" and "gallery" for one folder, so folders compare by this key. */
const folderKey = (folder: string) => folder.normalize("NFC").toLowerCase();
const within = (folder: string, parent: string) => {
  const [inner, outer] = [folderKey(folder), folderKey(parent)];
  return inner === outer || inner.startsWith(`${outer}/`);
};
const overlaps = (left: string, right: string) => within(left, right) || within(right, left);

/**
 * Why `packageId` may not adopt `folder`, or null when it may. A package may adopt a folder only when:
 * - its manifest lists the folder in `legacyDataFolders` (which also checks it is a relative path inside the data
 *   folder, without hidden, "." or ".." parts);
 * - the folder is not, does not hold and does not sit inside an Engine data folder, unless it is the one
 *   ENGINE_FOLDERS_PACKAGES_USED gives this package (or a folder inside that one);
 * - under capability-package-data it is the package's own (capability-package-data/<package id>);
 * - no other installed package lists it, a folder inside it or a folder around it.
 * Package servers run as trusted code, so this guards against mistakes, not against a hostile package.
 */
export function legacyDataFolderRefusal(
  packageId: string,
  folder: string,
  declared: readonly string[],
  others: ReadonlyArray<{ id: string; legacyDataFolders?: readonly string[] }>,
): string | null {
  if (!declared.includes(folder)) return "the manifest does not list it in legacyDataFolders";
  const granted = (ENGINE_FOLDERS_PACKAGES_USED[packageId] ?? []).some((own) => within(folder, own));
  if (!granted && Object.values(DATA_FOLDERS).some((engineFolder) => overlaps(folder, engineFolder))) {
    return "it is an Engine data folder";
  }
  const [first, second] = folderKey(folder).split("/");
  if (first === SHARED_PACKAGE_FOLDER && second !== folderKey(packageId)) return "it is another package's folder";
  const owner = others.find(
    (other) => other.id !== packageId && (other.legacyDataFolders ?? []).some((theirs) => overlaps(folder, theirs)),
  );
  return owner ? `the package ${owner.id} lists it too` : null;
}

/** api.files for one package. Every call needs the `storage` permission, as the Engine's media saves do. */
export function createCapabilityPackageFiles(
  installed: InstalledCapabilityPackage,
  dataDir: string,
  installedPackages: () => Promise<readonly InstalledCapabilityPackage[]>,
): CapabilityPackageFiles {
  const store = openPackageFileStore(dataDir, installed.id);
  const guarded =
    <Args extends unknown[], Result>(run: (...args: Args) => Promise<Result>) =>
    async (...args: Args): Promise<Result> => {
      if (!installed.manifest.permissions.includes("storage")) {
        throw new Error(`Capability package ${installed.id} must declare the "storage" permission to use api.files`);
      }
      return run(...args);
    };
  return Object.freeze({
    read: guarded(store.read),
    readText: guarded(store.readText),
    write: guarded(store.write),
    append: guarded(store.append),
    move: guarded(store.move),
    remove: guarded(store.remove),
    list: guarded(store.list),
    stat: guarded(store.stat),
    serve: guarded(store.serve),
    adoptLegacyFolder: guarded(async (folder: string, options?: { into?: string }) => {
      const others = (await installedPackages()).map((other) => ({
        id: other.id,
        legacyDataFolders: other.manifest.legacyDataFolders,
      }));
      const refusal = legacyDataFolderRefusal(installed.id, folder, installed.manifest.legacyDataFolders ?? [], others);
      if (refusal) throw new Error(`Capability package ${installed.id} cannot adopt ${folder}: ${refusal}`);
      return store.adoptLegacyFolder(folder, options?.into ?? "");
    }),
  });
}
