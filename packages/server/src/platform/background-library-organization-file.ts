// The background library's organization.json on disk. services/background-library-organization.ts checks what it holds.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { BackgroundLibraryOrganization } from "../services/background-library-organization.js";
import { writeFileAtomicSync } from "../utils/atomic-write.js";

const organizationPath = (backgroundsDir: string) => join(backgroundsDir, "organization.json");

/** The saved organization as parsed JSON, or undefined when the file is missing or unreadable. */
export function readBackgroundLibraryOrganizationFile(backgroundsDir: string): unknown {
  const path = organizationPath(backgroundsDir);
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf-8"));
  } catch {
    return undefined;
  }
}

export function writeBackgroundLibraryOrganization(
  backgroundsDir: string,
  organization: BackgroundLibraryOrganization,
): void {
  mkdirSync(backgroundsDir, { recursive: true });
  const path = organizationPath(backgroundsDir);
  writeFileAtomicSync(path, JSON.stringify(organization, null, 2));
}
