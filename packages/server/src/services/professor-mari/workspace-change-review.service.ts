import { sha256Hex } from "../../utils/sha256.js";
import { spawn } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { nanoid } from "nanoid";
import type {
  MariDependencyInstallApproval,
  MariDependencyTarget,
  MariSensitiveFileApproval,
  MariWorkspacePendingApproval,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { getMariPendingDir } from "./workspace-pending-store.js";
import { getDataDir } from "../../config/runtime-config.js";
import {
  BUILD_OUTPUT_WRITE_REFUSAL,
  exactVersionIsValid,
  filePreview,
  fileSystemName,
  isServerSecretName,
  MARI_WRITABLE_DATA_FOLDERS,
  PACKAGE_CONTROL_FILES,
  packageNameIsValid,
  publicApproval,
  ROOT_LAUNCHER_FILES,
  type DependencyReviewRecord,
  type FileReviewRecord,
  type SecurityReviewRecord,
} from "./workspace-change-policy.js";

export {
  bashCommandTargetsSensitivePath,
  bashCommandWritesBuildOutput,
  BUILD_OUTPUT_WRITE_REFUSAL,
  DATA_DIR_WRITE_REFUSAL,
  escapeRegExp,
  isPackageManagerMutationCommand,
  MARI_WRITABLE_DATA_FOLDERS,
} from "./workspace-change-policy.js";

const APPROVAL_TIMEOUT_MS = 10 * 60_000;
const INSTALL_TIMEOUT_MS = 10 * 60_000;
const MAX_REGISTRY_RESPONSE_BYTES = 1_000_000;
export const MAX_REVIEW_FILE_BYTES = 512_000;
const MAX_PROCESS_OUTPUT = 32_000;
const PUBLIC_NPM_REGISTRY = "https://registry.npmjs.org/";

const TARGET_MANIFESTS: Record<MariDependencyTarget, string> = {
  root: "package.json",
  client: "packages/client/package.json",
  server: "packages/server/package.json",
  shared: "packages/shared/package.json",
};

const TARGET_FILTERS: Partial<Record<MariDependencyTarget, string>> = {
  client: "@marinara-engine/client",
  server: "@marinara-engine/server",
  shared: "@marinara-engine/shared",
};

export type WorkspaceSecurityApprovalResult = {
  ok: boolean;
  approval: MariSensitiveFileApproval | MariDependencyInstallApproval;
  completed: boolean;
  outcome: "applied" | "discarded" | "state_changed" | "failed";
  output?: string;
  error?: string;
};

type RegistryPackageMetadata = {
  name?: unknown;
  version?: unknown;
  dist?: {
    integrity?: unknown;
    tarball?: unknown;
  };
  dependencies?: unknown;
};

type DependencyInstallRunner = (input: {
  workspaceRoot: string;
  target: MariDependencyTarget;
  packageName: string;
  version: string;
  integrity: string;
  dev: boolean;
}) => Promise<{ ok: boolean; output: string }>;

type WorkspaceChangeReviewOptions = {
  fetchImpl?: typeof fetch;
  installDependency?: DependencyInstallRunner;
};

function sha256(value: string) {
  return `sha256:${sha256Hex(value)}`;
}

async function readOptionalText(path: string) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

function normalizeRelativePath(path: string) {
  return path.split(sep).join("/").replace(/^\.\//, "");
}

// Folders under DATA_DIR (or set by the environment) that hold key material: backups carry a copy of the
// encryption key, and the Claude and Codex sign-ins live in their config folders (inside the workspace in Docker).
function protectedSecretDirs(): string[] {
  const dirs = [resolve(getDataDir(), "backups")];
  for (const value of [process.env.CLAUDE_CONFIG_DIR, process.env.CODEX_HOME]) {
    const trimmed = value?.trim();
    if (trimmed) dirs.push(resolve(trimmed));
  }
  return dirs;
}

// The policy runs for every file a sandbox walk visits, so the folded roots (with real paths) are kept briefly.
let protectedRootsCache: { at: number; key: string; roots: string[] } | null = null;
function protectedSecretRoots(): string[] {
  const now = Date.now();
  const dirs = protectedSecretDirs();
  const key = dirs.join("\0");
  if (protectedRootsCache && protectedRootsCache.key === key && now - protectedRootsCache.at < 5_000) {
    return protectedRootsCache.roots;
  }
  const roots = new Set<string>();
  for (const dir of dirs) {
    roots.add(dir.toLowerCase());
    try {
      roots.add(realpathSync(dir).toLowerCase());
    } catch {
      // Not created yet; the configured path is the one to guard.
    }
  }
  protectedRootsCache = { at: now, key, roots: [...roots] };
  return protectedRootsCache.roots;
}

function isInsideProtectedSecretDir(absolutePath: string): boolean {
  const target = resolve(absolutePath).toLowerCase();
  return protectedSecretRoots().some((root) => target === root || target.startsWith(root + sep));
}

// Messages the user queued for her sit under DATA_DIR/storage, which she may read; these she may not, and may not write.
// Compared case-folded, and through the real path when the folder exists, so a link or another spelling still counts.
function isInsideMariPendingDir(absolutePath: string): boolean {
  const folded = (path: string) => resolve(path).toLowerCase();
  // The policy runs for every file the sandbox walk visits, so skip the real-path lookup unless the name is there.
  if (!folded(absolutePath).split(sep).includes("mari-pending")) return false;
  const roots = [getMariPendingDir()];
  try {
    roots.push(realpathSync(roots[0]!));
  } catch {
    // The folder does not exist yet; its configured path is the only one to guard.
  }
  const target = folded(absolutePath);
  return roots.some((root) => target === folded(root) || target.startsWith(folded(root) + sep));
}

export function workspacePathAccessPolicy(
  workspaceRoot: string,
  absolutePath: string,
): "normal" | "sensitive" | "forbidden" {
  const root = resolve(workspaceRoot);
  const absolute = resolve(absolutePath);
  const rel = relative(root, absolute);
  if (rel === ".." || rel.startsWith(`..${sep}`) || resolve(root, rel) !== absolute) return "forbidden";
  const normalized = normalizeRelativePath(rel).toLowerCase();
  const parts = normalized.split("/").filter(Boolean);
  // Folded the way the file system reads names, so ".ENV", ".git." or ".encryption-key::$DATA" still match.
  const fileSystemParts = parts.map(fileSystemName);

  if (fileSystemParts.includes(".git") || isServerSecretName(fileSystemParts.at(-1) ?? "")) return "forbidden";
  if (isInsideMariPendingDir(absolute)) return "forbidden";
  if (isInsideProtectedSecretDir(absolute)) return "forbidden";
  // The sensitive checks use the same folded names, so "package.json." or "start.sh::$DATA" still count.
  const folded = fileSystemParts.join("/");
  const foldedName = fileSystemParts.at(-1) ?? "";
  if (PACKAGE_CONTROL_FILES.has(foldedName)) return "sensitive";
  if (fileSystemParts.length === 1 && ROOT_LAUNCHER_FILES.has(foldedName)) return "sensitive";
  if (folded === ".github/workflows" || folded.startsWith(".github/workflows/")) return "sensitive";
  if (folded === "win/installer" || folded.startsWith("win/installer/")) return "sensitive";
  // The launchers run these on every start (update check, data protection, build), outside her sandbox, so a
  // change here waits for the user's approval like a launcher change does.
  if (folded === "scripts" || folded.startsWith("scripts/")) return "sensitive";
  // pnpm-workspace.yaml's patchedDependencies apply these to the installed packages, and an approved dependency
  // install runs outside her sandbox and takes a changed patch into the lockfile, so these wait for approval too.
  if (folded === "patches" || folded.startsWith("patches/")) return "sensitive";
  if (folded === "win" || folded.startsWith("win/")) return "sensitive";
  if (
    folded === "android/app/build.gradle" ||
    folded === "android/build.gradle" ||
    folded === "android/settings.gradle" ||
    folded.startsWith("android/gradle/wrapper/")
  ) {
    return "sensitive";
  }
  return "normal";
}

/**
 * Whether a write to `absolutePath` would land in `dataDir` outside MARI_WRITABLE_DATA_FOLDERS (the writable folders
 * themselves count as protected, so they cannot be removed or replaced). Every name is folded the way the file system
 * reads it, so "DATA", "capability-packages." or a Windows drive letter in either case still counts.
 */
export function isProtectedDataPath(dataDir: string, absolutePath: string): boolean {
  const parts = (path: string) => resolve(path).split(sep).map(fileSystemName);
  const base = parts(dataDir);
  const target = parts(absolutePath);
  if (target.length < base.length || base.some((part, index) => part !== target[index])) return false;
  const rest = target.slice(base.length).join("/");
  return !MARI_WRITABLE_DATA_FOLDERS.some((folder) => rest.startsWith(`${folder}/`));
}

/**
 * #6984: build output is every package's dist folder and the private server builds beside it, such as
 * dist-sandbox. A build writes those files, so Professor Mari may read them but never change them. Every write
 * path asks this about each path it would really touch: the requested one and, through links, the real one.
 */
export function isBuildOutputPath(workspaceRoot: string, absolutePath: string): boolean {
  const rel = relative(resolve(workspaceRoot), resolve(absolutePath));
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return false;
  const [top, , output] = normalizeRelativePath(rel).split("/").map(fileSystemName);
  return top === "packages" && output !== undefined && /^dist(?:-|$)/u.test(output);
}

// #6984: where a write to `path` lands: its folder's real path, through any links, then the rest. The file name
// itself is replaced by the write's rename, not followed.
function realWriteTarget(path: string) {
  let folder = dirname(path);
  while (!existsSync(folder) && folder !== dirname(folder)) folder = dirname(folder);
  return join(realpathSync(folder), relative(folder, path));
}

type PnpmRunner = { command: string; prefixArgs: string[] };

async function runPnpmProcess(
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  runner: PnpmRunner = { command: "pnpm", prefixArgs: [] },
  timeoutMs = INSTALL_TIMEOUT_MS,
) {
  const parts = [runner.command, ...runner.prefixArgs, ...args];
  const windowsCommand = process.platform === "win32";
  if (windowsCommand && parts.some((part) => !/^[A-Za-z0-9@._/:=+-]+$/u.test(part))) {
    throw new Error("Unsupported character in the dependency package-manager command.");
  }
  return new Promise<{ ok: boolean; output: string; stdout: string }>((resolveRun) => {
    const child = spawn(
      windowsCommand ? (process.env.ComSpec ?? process.env.COMSPEC ?? "cmd.exe") : runner.command,
      windowsCommand ? ["/d", "/s", "/c", parts.join(" ")] : [...runner.prefixArgs, ...args],
      {
        cwd,
        env,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let output = "";
    let stdout = "";
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    const append = (chunk: unknown) => {
      output = `${output}${String(chunk)}`.slice(-MAX_PROCESS_OUTPUT);
    };
    const finish = (result: { ok: boolean; output: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveRun({ ...result, stdout });
    };
    child.stdout?.on("data", (chunk) => {
      stdout = `${stdout}${String(chunk)}`.slice(-MAX_PROCESS_OUTPUT);
      append(chunk);
    });
    child.stderr?.on("data", append);
    child.on("error", (error) => finish({ ok: false, output: error.message }));
    child.on("close", (code) =>
      finish({
        ok: code === 0,
        output: [parts.join(" "), `Exit code: ${code}`, output.trim()].filter(Boolean).join("\n"),
      }),
    );
    timer = setTimeout(() => {
      child.kill();
      finish({ ok: false, output: `Dependency installation timed out after ${timeoutMs / 1000}s.` });
    }, timeoutMs);
    timer.unref?.();
  });
}

async function resolveDependencyPnpmRunner(cwd: string, env: NodeJS.ProcessEnv): Promise<PnpmRunner> {
  const manifest = JSON.parse(await readFile(join(cwd, "package.json"), "utf8")) as { packageManager?: unknown };
  if (typeof manifest.packageManager !== "string" || !manifest.packageManager.startsWith("pnpm@")) {
    return { command: "pnpm", prefixArgs: [] };
  }
  const pin = /^pnpm@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?:\+sha(?:224|256|384|512)\.[0-9a-fA-F]+)?$/u.exec(
    manifest.packageManager,
  );
  if (!pin) throw new Error("The workspace must pin an exact pnpm version before installing dependencies.");
  // Match the updater's pinned-manager fallbacks without reading user configs or
  // reusing an older global pnpm's incompatible native-version handoff.
  const candidates = [
    { command: "corepack", prefixArgs: [manifest.packageManager], timeout: 20_000 },
    { command: "pnpm", prefixArgs: [], timeout: 10_000 },
    { command: "npx", prefixArgs: ["--yes", `pnpm@${pin[1]}`], timeout: 60_000 },
  ];
  for (const runner of candidates) {
    const result = await runPnpmProcess(["--version"], cwd, env, runner, runner.timeout);
    if (result.ok && result.stdout.trim() === pin[1]) return runner;
  }
  throw new Error(`Could not start the workspace's pinned pnpm ${pin[1]}. Enable Corepack or install that version.`);
}

async function runPnpmDependencyInstall(input: {
  workspaceRoot: string;
  target: MariDependencyTarget;
  packageName: string;
  version: string;
  integrity: string;
  dev: boolean;
}) {
  const sandboxHome = await mkdtemp(join(tmpdir(), "marinara-mari-dependency-"));
  const resolveArgs =
    input.target === "root" ? ["add", "--workspace-root"] : ["--filter", TARGET_FILTERS[input.target]!, "add"];
  // --ignore-pnpmfile on every step: pnpm runs a workspace .pnpmfile, which Professor Mari may have written, even
  // with --ignore-scripts, and this install runs outside her sandbox.
  resolveArgs.push(
    "--save-exact",
    "--ignore-scripts",
    "--ignore-pnpmfile",
    "--lockfile-only",
    `--registry=${PUBLIC_NPM_REGISTRY}`,
  );
  if (input.dev) resolveArgs.push("--save-dev");
  resolveArgs.push(`${input.packageName}@${input.version}`);

  const safeEnv: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    LANG: process.env.LANG,
    LC_ALL: process.env.LC_ALL,
    HOME: sandboxHome,
    USERPROFILE: sandboxHome,
    APPDATA: sandboxHome,
    LOCALAPPDATA: sandboxHome,
    TMPDIR: sandboxHome,
    TMP: sandboxHome,
    TEMP: sandboxHome,
    XDG_CACHE_HOME: sandboxHome,
    XDG_CONFIG_HOME: sandboxHome,
    XDG_DATA_HOME: sandboxHome,
    COREPACK_HOME: join(sandboxHome, "corepack"),
    PNPM_HOME: join(sandboxHome, "pnpm"),
    npm_config_registry: PUBLIC_NPM_REGISTRY,
    npm_config_ignore_scripts: "true",
    npm_config_userconfig: join(sandboxHome, ".npmrc"),
  };

  try {
    const runner = await resolveDependencyPnpmRunner(input.workspaceRoot, safeEnv);
    const resolved = await runPnpmProcess(resolveArgs, input.workspaceRoot, safeEnv, runner);
    if (!resolved.ok) return resolved;
    const resolvedLockfile = (await readOptionalText(resolve(input.workspaceRoot, "pnpm-lock.yaml"))) ?? "";
    if (!resolvedLockfile.includes(input.integrity)) {
      return {
        ok: false,
        output: `${resolved.output}\nResolved lockfile integrity did not match the approved npm registry integrity.`,
      };
    }
    const fetched = await runPnpmProcess(
      ["fetch", "--ignore-pnpmfile", `--registry=${PUBLIC_NPM_REGISTRY}`],
      input.workspaceRoot,
      safeEnv,
      runner,
    );
    if (!fetched.ok) return { ok: false, output: `${resolved.output}\n${fetched.output}` };
    const installed = await runPnpmProcess(
      ["install", "--offline", "--frozen-lockfile", "--ignore-scripts", "--ignore-pnpmfile"],
      input.workspaceRoot,
      safeEnv,
      runner,
    );
    return {
      ok: installed.ok,
      output: [resolved.output, fetched.output, installed.output].join("\n\n").slice(-MAX_PROCESS_OUTPUT),
    };
  } finally {
    await rm(sandboxHome, { recursive: true, force: true });
  }
}

export class WorkspaceChangeReviewService {
  private readonly pending = new Map<string, SecurityReviewRecord>();
  private applying = false;
  private readonly fetchImpl: typeof fetch;
  private readonly installDependency: DependencyInstallRunner;
  private workspaceRoot: string;

  constructor(workspaceRoot: string, options: WorkspaceChangeReviewOptions = {}) {
    this.workspaceRoot = resolve(workspaceRoot);
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.installDependency = options.installDependency ?? runPnpmDependencyInstall;
  }

  setWorkspaceRoot(workspaceRoot: string) {
    const next = resolve(workspaceRoot);
    if (next === this.workspaceRoot) return;
    this.clear();
    this.workspaceRoot = next;
  }

  clear() {
    for (const record of this.pending.values()) clearTimeout(record.timer);
    this.pending.clear();
  }

  getPendingApprovals(): MariWorkspacePendingApproval[] {
    return Array.from(this.pending.values()).map(publicApproval);
  }

  async stageSensitiveFileChange(input: {
    absolutePath: string;
    afterContent: string;
    reason?: string | null;
    sessionId: string;
  }): Promise<MariSensitiveFileApproval> {
    const absolutePath = resolve(input.absolutePath);
    const realTarget = realWriteTarget(absolutePath);
    // #6984: an approved review writes the file, so build output cannot be staged either, by name or through a link.
    if (
      isBuildOutputPath(this.workspaceRoot, absolutePath) ||
      isBuildOutputPath(realpathSync(this.workspaceRoot), realTarget)
    ) {
      throw new Error(BUILD_OUTPUT_WRITE_REFUSAL);
    }
    if (workspacePathAccessPolicy(this.workspaceRoot, absolutePath) !== "sensitive") {
      throw new Error("Only dependency, launcher, installer, and workflow files use the sensitive-change review.");
    }
    if (Buffer.byteLength(input.afterContent, "utf8") > MAX_REVIEW_FILE_BYTES) {
      throw new Error(`Sensitive file changes are limited to ${MAX_REVIEW_FILE_BYTES} bytes.`);
    }
    const beforeContent = await readOptionalText(absolutePath);
    const path = normalizeRelativePath(relative(this.workspaceRoot, absolutePath));
    const beforeHash = beforeContent === null ? null : sha256(beforeContent);
    const afterHash = sha256(input.afterContent);
    // #5756: re-staging the identical change is idempotent - hand back the
    // live approval instead of stacking duplicate cards for one decision.
    // A record mid-approval still matches: minting a sibling would capture
    // stale beforeContent and die as state_changed once the first applies.
    // Windows resolves paths case-insensitively, so the comparison folds
    // case there (elsewhere a fold could match a genuinely different file).
    const samePath =
      process.platform === "win32"
        ? (candidate: string) => candidate.toLowerCase() === absolutePath.toLowerCase()
        : (candidate: string) => candidate === absolutePath;
    for (const existing of this.pending.values()) {
      if (
        existing.kind === "sensitive_file" &&
        samePath(existing.absolutePath) &&
        existing.beforeHash === beforeHash &&
        existing.afterHash === afterHash
      ) {
        return publicApproval(existing) as MariSensitiveFileApproval;
      }
    }
    const id = `mari-file-${nanoid()}`;
    const requestedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + APPROVAL_TIMEOUT_MS).toISOString();
    const preview = filePreview(beforeContent, input.afterContent);
    const timer = setTimeout(() => this.pending.delete(id), APPROVAL_TIMEOUT_MS);
    timer.unref?.();
    const record: FileReviewRecord = {
      kind: "sensitive_file",
      id,
      sessionId: input.sessionId,
      path,
      changeType: beforeContent === null ? "create" : "update",
      beforeHash,
      afterHash,
      ...preview,
      reason: input.reason?.trim() || null,
      requestedAt,
      expiresAt,
      absolutePath,
      realTarget,
      beforeContent,
      afterContent: input.afterContent,
      processing: false,
      timer,
    };
    this.pending.set(id, record);
    return publicApproval(record) as MariSensitiveFileApproval;
  }

  async requestDependencyInstall(input: {
    packageName: string;
    version?: string | null;
    target: MariDependencyTarget;
    dev?: boolean;
    reason?: string | null;
    sessionId: string;
  }): Promise<MariDependencyInstallApproval> {
    const packageName = input.packageName.trim().toLowerCase();
    const requestedVersion = input.version?.trim() || "latest";
    if (!packageNameIsValid(packageName)) throw new Error("Use a valid public npm package name.");
    if (requestedVersion !== "latest" && !exactVersionIsValid(requestedVersion)) {
      throw new Error(
        "Dependency versions must be exact semver values or latest so Marinara can resolve an exact version.",
      );
    }
    if (!(input.target in TARGET_MANIFESTS))
      throw new Error("Dependency target must be root, client, server, or shared.");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    timeout.unref?.();
    let response: Response;
    try {
      // npm's registry addresses scoped packages as "@scope%2fname": the "@"
      // stays literal and only the scope separator is encoded.
      const registryUrl = new URL(
        `${packageName.replace("/", "%2f")}/${encodeURIComponent(requestedVersion)}`,
        PUBLIC_NPM_REGISTRY,
      );
      response = await this.fetchImpl(registryUrl, {
        headers: { accept: "application/vnd.npm.install-v1+json, application/json" },
        redirect: "error",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) throw new Error(`The public npm registry returned ${response.status} for ${packageName}.`);
    const contentLength = Number(response.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_REGISTRY_RESPONSE_BYTES) {
      throw new Error("The npm registry response was unexpectedly large.");
    }
    const raw = await response.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_REGISTRY_RESPONSE_BYTES) {
      throw new Error("The npm registry response was unexpectedly large.");
    }
    const metadata = JSON.parse(raw) as RegistryPackageMetadata;
    const version = typeof metadata.version === "string" ? metadata.version : "";
    const integrity = typeof metadata.dist?.integrity === "string" ? metadata.dist.integrity : "";
    const tarballUrl = typeof metadata.dist?.tarball === "string" ? metadata.dist.tarball : "";
    if (metadata.name !== packageName || !exactVersionIsValid(version) || !integrity) {
      throw new Error("The npm registry did not return valid exact-version integrity metadata.");
    }
    const parsedTarball = new URL(tarballUrl);
    if (parsedTarball.protocol !== "https:" || parsedTarball.hostname !== "registry.npmjs.org") {
      throw new Error("The npm package tarball is not hosted on the approved public registry.");
    }
    const directDependencies =
      metadata.dependencies && typeof metadata.dependencies === "object" && !Array.isArray(metadata.dependencies)
        ? Object.entries(metadata.dependencies)
            .filter((entry): entry is [string, string] => typeof entry[1] === "string")
            .map(([name, range]) => ({ name, range }))
            .sort((left, right) => left.name.localeCompare(right.name))
        : [];
    if (directDependencies.length > 200) {
      throw new Error("The npm package declares an unexpectedly large direct dependency set.");
    }

    const manifestPath = resolve(this.workspaceRoot, TARGET_MANIFESTS[input.target]);
    const manifest = await readFile(manifestPath, "utf8");
    const lockfile = await readOptionalText(resolve(this.workspaceRoot, "pnpm-lock.yaml"));
    const id = `mari-dependency-${nanoid()}`;
    const requestedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + APPROVAL_TIMEOUT_MS).toISOString();
    const timer = setTimeout(() => this.pending.delete(id), APPROVAL_TIMEOUT_MS);
    timer.unref?.();
    const record: DependencyReviewRecord = {
      kind: "dependency_install",
      id,
      sessionId: input.sessionId,
      packageName,
      version,
      target: input.target,
      dependencyType: input.dev ? "devDependency" : "dependency",
      integrity,
      tarballUrl,
      directDependencies,
      reason: input.reason?.trim() || null,
      requestedAt,
      expiresAt,
      manifestHash: sha256(manifest),
      lockfileHash: lockfile === null ? null : sha256(lockfile),
      processing: false,
      timer,
    };
    this.pending.set(id, record);
    return publicApproval(record) as MariDependencyInstallApproval;
  }

  async approve(id: string): Promise<WorkspaceSecurityApprovalResult | null> {
    const record = this.pending.get(id);
    if (!record) return null;
    if (record.processing || this.applying) {
      return {
        ok: false,
        approval: publicApproval(record),
        completed: false,
        outcome: "failed",
        error: "Another sensitive workspace review is already being applied.",
      };
    }
    record.processing = true;
    this.applying = true;
    try {
      if (record.kind === "sensitive_file") return await this.approveFile(record);
      return await this.approveDependency(record);
    } finally {
      this.applying = false;
    }
  }

  reject(id: string): WorkspaceSecurityApprovalResult | null {
    const record = this.pending.get(id);
    if (!record) return null;
    if (record.processing) {
      return {
        ok: false,
        approval: publicApproval(record),
        completed: false,
        outcome: "failed",
        error: "This review is already being applied and can no longer be discarded.",
      };
    }
    clearTimeout(record.timer);
    this.pending.delete(id);
    return {
      ok: true,
      approval: publicApproval(record),
      completed: true,
      outcome: "discarded",
    };
  }

  private async approveFile(record: FileReviewRecord): Promise<WorkspaceSecurityApprovalResult> {
    const approval = publicApproval(record) as MariSensitiveFileApproval;
    const current = await readOptionalText(record.absolutePath);
    // #6984: a link added since staging (src/gen -> ../dist) would carry the write somewhere the user never saw.
    if (current !== record.beforeContent || realWriteTarget(record.absolutePath) !== record.realTarget) {
      clearTimeout(record.timer);
      this.pending.delete(record.id);
      return {
        ok: false,
        approval,
        completed: true,
        outcome: "state_changed",
        error: "The file changed after Professor Mari staged it. Review a fresh proposal instead.",
      };
    }
    try {
      await mkdir(dirname(record.absolutePath), { recursive: true });
      const temporaryPath = join(dirname(record.absolutePath), `.${basename(record.absolutePath)}.${record.id}.tmp`);
      const existingMode = existsSync(record.absolutePath) ? (await stat(record.absolutePath)).mode : 0o644;
      await writeFile(temporaryPath, record.afterContent, { encoding: "utf8", mode: existingMode });
      await chmod(temporaryPath, existingMode);
      await rename(temporaryPath, record.absolutePath);
      clearTimeout(record.timer);
      this.pending.delete(record.id);
      return { ok: true, approval, completed: true, outcome: "applied" };
    } catch (error) {
      record.processing = false;
      logger.error(error, "[professor-mari] Failed to apply sensitive workspace file review");
      return {
        ok: false,
        approval,
        completed: true,
        outcome: "failed",
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private async approveDependency(record: DependencyReviewRecord): Promise<WorkspaceSecurityApprovalResult> {
    const approval = publicApproval(record) as MariDependencyInstallApproval;
    const manifestPath = resolve(this.workspaceRoot, TARGET_MANIFESTS[record.target]);
    const lockfilePath = resolve(this.workspaceRoot, "pnpm-lock.yaml");
    const manifestBefore = await readFile(manifestPath, "utf8");
    const lockfileBefore = await readOptionalText(lockfilePath);
    if (
      sha256(manifestBefore) !== record.manifestHash ||
      (lockfileBefore === null ? null : sha256(lockfileBefore)) !== record.lockfileHash
    ) {
      clearTimeout(record.timer);
      this.pending.delete(record.id);
      return {
        ok: false,
        approval,
        completed: true,
        outcome: "state_changed",
        error:
          "The dependency manifest or lockfile changed after this request. Ask Professor Mari to resolve it again.",
      };
    }

    const restoreManifests = async () => {
      await writeFile(manifestPath, manifestBefore, "utf8");
      if (lockfileBefore === null) await rm(lockfilePath, { force: true });
      else await writeFile(lockfilePath, lockfileBefore, "utf8");
    };

    try {
      const result = await this.installDependency({
        workspaceRoot: this.workspaceRoot,
        target: record.target,
        packageName: record.packageName,
        version: record.version,
        integrity: record.integrity,
        dev: record.dependencyType === "devDependency",
      });
      if (!result.ok) {
        await restoreManifests();
        record.processing = false;
        return {
          ok: false,
          approval,
          completed: true,
          outcome: "failed",
          output: result.output,
          error: "The dependency install failed; manifest and lockfile changes were restored.",
        };
      }
      const manifestAfter = JSON.parse(await readFile(manifestPath, "utf8")) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const field =
        record.dependencyType === "devDependency" ? manifestAfter.devDependencies : manifestAfter.dependencies;
      const lockfileAfter = (await readOptionalText(lockfilePath)) ?? "";
      if (field?.[record.packageName] !== record.version || !lockfileAfter.includes(record.integrity)) {
        await restoreManifests();
        record.processing = false;
        return {
          ok: false,
          approval,
          completed: true,
          outcome: "failed",
          output: result.output,
          error: "Installed dependency verification failed; manifest and lockfile changes were restored.",
        };
      }
      clearTimeout(record.timer);
      this.pending.delete(record.id);
      return { ok: true, approval, completed: true, outcome: "applied", output: result.output };
    } catch (error) {
      await restoreManifests().catch((restoreError) => {
        logger.error(restoreError, "[professor-mari] Failed to restore dependency files after install error");
      });
      logger.error(error, "[professor-mari] Dependency installation failed");
      record.processing = false;
      return {
        ok: false,
        approval,
        completed: true,
        outcome: "failed",
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
