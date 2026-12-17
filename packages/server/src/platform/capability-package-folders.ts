// The capability package manager's files (#10605): the packages folder and its paths, the checked read of an installed
// version's file, and the staging folders an install or an Experience import writes before the version moves into
// place. services/capability-packages/package-manager.service.ts keeps the registry, catalog and install rules and
// holds the paths these functions return as plain strings.
import { createHash } from "node:crypto";
import { lstat, mkdir, open, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import type { InstalledCapabilityPackage } from "@marinara-engine/shared";
import { normalizeArchivePath } from "../services/capability-packages/package-install-gate.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { sha256Hex } from "../utils/sha256.js";
import { dataPath } from "./data-layout.js";

export const CAPABILITY_PACKAGES_DIR = dataPath(DATA_DIR, "capabilityPackages");
const VERSIONS = join(CAPABILITY_PACKAGES_DIR, "versions");

/** A path in the packages folder, such as `capabilityPackagesPath("versions", id)`. */
export function capabilityPackagesPath(...segments: string[]): string {
  return join(CAPABILITY_PACKAGES_DIR, ...segments);
}

function inside(root: string, candidate: string): string {
  const base = resolve(root);
  const target = resolve(candidate);
  if (target !== base && !target.startsWith(`${base}${sep}`)) throw new Error("Package contains an unsafe path");
  return target;
}

/** `segments` joined onto `root` and resolved. Throws "Package contains an unsafe path" when the result leaves `root`. */
export function packagePathInside(root: string, ...segments: string[]): string {
  return inside(root, join(root, ...segments));
}

/** A file's bytes as Node reads them: a Buffer, which the package checks and routes read. */
export function readPackageFile(path: string): Promise<Buffer> {
  return readFile(path);
}

export type VerifiedInstalledPackageFile = { file: string; data: Buffer };

export async function readVerifiedInstalledPackageFile(
  installed: InstalledCapabilityPackage,
  relativePath: string,
): Promise<VerifiedInstalledPackageFile> {
  const normalized = normalizeArchivePath(relativePath);
  const declaration = installed.manifest.files.find((item) => normalizeArchivePath(item.path) === normalized);
  if (!declaration) throw new Error(`Package ${installed.id} requested undeclared file ${normalized}`);
  const packageRoot = inside(VERSIONS, join(VERSIONS, installed.id, installed.version));
  const file = inside(packageRoot, join(packageRoot, normalized));
  const [canonicalRoot, canonicalFile, before] = await Promise.all([
    realpath(packageRoot),
    realpath(file),
    lstat(file, { bigint: true }),
  ]);
  if (!before.isFile() || canonicalFile !== inside(canonicalRoot, join(canonicalRoot, normalized))) {
    throw new Error(`Installed package ${installed.id} contains a non-canonical file for ${normalized}`);
  }
  const data = await readFile(file);
  const after = await lstat(file, { bigint: true });
  if (
    !after.isFile() ||
    before.dev !== after.dev ||
    before.ino !== after.ino ||
    before.size !== after.size ||
    before.mtimeNs !== after.mtimeNs ||
    before.ctimeNs !== after.ctimeNs ||
    data.byteLength !== declaration.bytes ||
    sha256Hex(data) !== declaration.sha256
  ) {
    throw new Error(`Installed package ${installed.id} failed integrity verification for ${normalized}`);
  }
  return { file, data };
}

/** Empties a staging folder, creating it when it is missing. */
export async function makeEmptyFolder(folder: string): Promise<void> {
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
}

/** Writes `name` inside a staging folder, owner-only, creating its folders. Throws when `name` leaves the folder. */
export async function writeStagedPackageFile(folder: string, name: string, data: Uint8Array | string): Promise<void> {
  const output = inside(folder, join(folder, name));
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, data, { mode: 0o600 });
}

/** A file an Experience import writes as it streams in, hashed as it goes. */
export type StagedPackageFileWriter = {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  /** The SHA-256 of everything written, as hexadecimal. Call it once. */
  sha256Hex(): string;
};

/** Creates `name` inside a staging folder for writing, owner-only, creating its folders. Throws when it exists. */
export async function createStagedPackageFile(folder: string, name: string): Promise<StagedPackageFileWriter> {
  const output = inside(folder, join(folder, name));
  await mkdir(dirname(output), { recursive: true });
  const hash = createHash("sha256");
  const handle = await open(output, "wx", 0o600);
  return {
    async write(data) {
      hash.update(data);
      await handle.write(data);
    },
    close: () => handle.close(),
    sha256Hex: () => hash.digest("hex"),
  };
}

/** Moves a staging folder to `versions/<id>/<version>`, in place of anything there. */
export async function moveStagedPackageIntoPlace(temporary: string, id: string, version: string): Promise<void> {
  const destination = join(VERSIONS, id, version);
  await mkdir(dirname(destination), { recursive: true });
  await rm(destination, { recursive: true, force: true });
  await rename(temporary, destination);
}
