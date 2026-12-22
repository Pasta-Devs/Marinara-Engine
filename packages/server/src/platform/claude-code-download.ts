// The Claude Code build Marinara downloads when its install carries none (#11270). The packaged desktop app leaves out
// the Agent SDK's platform package (about 400 MB). There the same package comes from the npm registry the first time a
// person tests or uses a Claude (Subscription) connection, checked against the lockfile hash the server build wrote.
import { readFileSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SidecarDownloadProgress } from "@marinara-engine/shared";
import { extractNpmTarball } from "./archive.js";
import {
  CLAUDE_CODE_DOWNLOADS,
  claudeCodePlatformPackages,
  claudeCodeProgramName,
  downloadedClaudeCodeFolder,
  readAgentSdkPackageFile,
} from "./claude-code-cli.js";
import { PUBLIC_HTTPS_ONLY, safeFetch } from "./http-client.js";
import { downloadFileWithProgress, type DownloadRequest } from "./local-models/sidecar-download.js";

/** `name@version` and its lockfile integrity, written by packages/server/scripts/build.mjs. */
const INTEGRITY_FILE = fileURLToPath(new URL("../config/claude-code-integrity.json", import.meta.url));
const REGISTRY = "registry.npmjs.org";

/** The platform package to download for this system. */
export interface ClaudeCodeBuild {
  name: string;
  version: string;
  /** The lockfile's `sha512-` integrity for `name@version`. */
  integrity: string;
  /** The program's file name inside the package. */
  program: string;
  /** The program's size on disk, from the SDK's manifest. */
  sizeBytes: number | null;
}

/** The package the SDK pins for this system with its lockfile hash, or the reason there is none to download. */
export function claudeCodeBuild(integrityFile = INTEGRITY_FILE): ClaudeCodeBuild | string {
  let pinned: Record<string, unknown>;
  let pins: Record<string, unknown>;
  try {
    pinned = (readAgentSdkPackageFile("package.json") as { optionalDependencies?: Record<string, unknown> })
      .optionalDependencies!;
    pins = JSON.parse(readFileSync(integrityFile, "utf8"));
  } catch {
    return "This install has no Claude Code checksums (config/claude-code-integrity.json beside the server build), so Marinara cannot check a download.";
  }
  for (const name of claudeCodePlatformPackages()) {
    const version = pinned?.[name];
    const integrity = typeof version === "string" ? pins[`${name}@${version}`] : undefined;
    if (typeof version !== "string" || typeof integrity !== "string") continue;
    let sizeBytes: number | null = null;
    try {
      const manifest = readAgentSdkPackageFile("manifest.json") as { platforms?: Record<string, { size?: unknown }> };
      const size = manifest.platforms?.[name.slice("@anthropic-ai/claude-agent-sdk-".length)]?.size;
      sizeBytes = typeof size === "number" ? size : null;
    } catch {
      // The size is only shown.
    }
    return { name, version, integrity, program: claudeCodeProgramName(), sizeBytes };
  }
  return "There is no Claude Code build for this system that Marinara can download.";
}

/** The program of a build downloaded earlier, or null. */
export function downloadedClaudeCode(build: ClaudeCodeBuild, root = CLAUDE_CODE_DOWNLOADS): string | null {
  const folder = downloadedClaudeCodeFolder(build.name, build.version, root);
  return folder ? join(folder, build.program) : null;
}

/** Through the Engine's own outbound path, so the proxy setting applies, and to the npm registry only. */
const registryRequest: DownloadRequest = (url, init) =>
  safeFetch(url, {
    ...init,
    policy: { ...PUBLIC_HTTPS_ONLY, allowedHostnames: [REGISTRY] },
    bufferResponse: false,
    maxResponseBytes: 1024 ** 3,
  });

/**
 * Downloads the build, checks it against its lockfile hash and unpacks its regular files, all in a scratch folder, then
 * renames the package folder into place and removes every other build. Returns the program's path. A failure deletes
 * what it downloaded and leaves the builds already there alone.
 */
export async function downloadClaudeCodeBuild(
  build: ClaudeCodeBuild,
  {
    root = CLAUDE_CODE_DOWNLOADS,
    request = registryRequest,
    onProgress,
  }: { root?: string; request?: DownloadRequest; onProgress?: (progress: SidecarDownloadProgress) => void } = {},
): Promise<string> {
  const short = build.name.slice(build.name.indexOf("/") + 1);
  const folderName = `${short}-${build.version}`;
  await mkdir(root, { recursive: true });
  const scratch = await mkdtemp(join(root, ".download-"));
  try {
    const archive = join(scratch, "package.tgz");
    await downloadFileWithProgress({
      url: `https://${REGISTRY}/${build.name}/-/${folderName}.tgz`,
      destPath: archive,
      expectedIntegrity: build.integrity,
      request,
      progress: { phase: "runtime", label: "Claude Code" },
      onProgress,
    });
    const unpacked = join(scratch, "package");
    await extractNpmTarball(archive, unpacked);
    const program = join(unpacked, build.program);
    for (const file of [build.program, "package.json"]) {
      if (!(await stat(join(unpacked, file)).catch(() => null))?.isFile()) {
        throw new Error(`The downloaded ${short} has no ${file}.`);
      }
    }
    if (process.platform !== "win32") await chmod(program, 0o755);
    await rm(join(root, folderName), { recursive: true, force: true });
    await rename(unpacked, join(root, folderName));
  } finally {
    // Never let cleanup hide the download's own error, or fail a build that is already in place.
    await rm(scratch, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
  }
  // The new build is in place: builds for an earlier SDK, and what an interrupted download left, go. A file Windows
  // still holds open stays until the next download; the new build works either way.
  for (const entry of await readdir(root)) {
    if (entry === folderName) continue;
    await rm(join(root, entry), { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
  }
  return join(root, folderName, build.program);
}
