import { sha256Hex } from "../../utils/sha256.js";
import { nanoid } from "nanoid";
import type {
  MariDependencyInstallApproval,
  MariDependencyTarget,
  MariSensitiveFileApproval,
  MariWorkspacePendingApproval,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import {
  isBuildOutputPath,
  isPackageStorePath,
  PUBLIC_NPM_REGISTRY,
  readOptionalText,
  readWorkspaceText,
  realWorkspacePath,
  realWriteTarget,
  removeWorkspaceFile,
  resolveWorkspacePath,
  runPnpmDependencyInstall,
  workspacePathAccessPolicy,
  workspaceRelativePath,
  writeApprovedFile,
  writeWorkspaceText,
} from "../../platform/workspace-change-files.js";
import {
  BUILD_OUTPUT_WRITE_REFUSAL,
  exactVersionIsValid,
  filePreview,
  PACKAGE_STORE_WRITE_REFUSAL,
  packageNameIsValid,
  publicApproval,
  type DependencyReviewRecord,
  type FileReviewRecord,
  type SecurityReviewRecord,
} from "./workspace-change-policy.js";

export {
  isBuildOutputPath,
  isMariDataFolderPath,
  isPackageStorePath,
  isProtectedDataPath,
  workspacePathAccessPolicy,
} from "../../platform/workspace-change-files.js";
export {
  bashCommandTargetsSensitivePath,
  bashCommandWritesBuildOutput,
  BUILD_OUTPUT_WRITE_REFUSAL,
  DATA_DIR_WRITE_REFUSAL,
  escapeRegExp,
  INSTALLED_APP_COMMAND_REFUSAL,
  INSTALLED_APP_FILE_REFUSAL,
  isPackageManagerMutationCommand,
  MARI_WRITABLE_DATA_FOLDERS,
  PACKAGE_STORE_DIR_NAMES,
  PACKAGE_STORE_WRITE_REFUSAL,
  SOURCE_MODE_CHECK_REFUSAL,
  SOURCE_MODE_DEPENDENCY_REFUSAL,
  SOURCE_MODE_FILE_REFUSAL,
} from "./workspace-change-policy.js";

const APPROVAL_TIMEOUT_MS = 10 * 60_000;
const MAX_REGISTRY_RESPONSE_BYTES = 1_000_000;
export const MAX_REVIEW_FILE_BYTES = 512_000;

const TARGET_MANIFESTS: Record<MariDependencyTarget, string> = {
  root: "package.json",
  client: "packages/client/package.json",
  server: "packages/server/package.json",
  shared: "packages/shared/package.json",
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

export class WorkspaceChangeReviewService {
  private readonly pending = new Map<string, SecurityReviewRecord>();
  private applying = false;
  private readonly fetchImpl: typeof fetch;
  private readonly installDependency: DependencyInstallRunner;
  private workspaceRoot: string;

  constructor(workspaceRoot: string, options: WorkspaceChangeReviewOptions = {}) {
    this.workspaceRoot = resolveWorkspacePath(workspaceRoot);
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.installDependency = options.installDependency ?? runPnpmDependencyInstall;
  }

  setWorkspaceRoot(workspaceRoot: string) {
    const next = resolveWorkspacePath(workspaceRoot);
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
    const absolutePath = resolveWorkspacePath(input.absolutePath);
    const realTarget = realWriteTarget(absolutePath);
    // #6984: an approved review writes the file, so build output cannot be staged either, by name or through a link.
    if (
      isBuildOutputPath(this.workspaceRoot, absolutePath) ||
      isBuildOutputPath(realWorkspacePath(this.workspaceRoot), realTarget)
    ) {
      throw new Error(BUILD_OUTPUT_WRITE_REFUSAL);
    }
    // Nor can a file of an installed library.
    if (
      isPackageStorePath(this.workspaceRoot, absolutePath) ||
      isPackageStorePath(realWorkspacePath(this.workspaceRoot), realTarget)
    ) {
      throw new Error(PACKAGE_STORE_WRITE_REFUSAL);
    }
    if (workspacePathAccessPolicy(this.workspaceRoot, absolutePath) !== "sensitive") {
      throw new Error("Only dependency, launcher, installer, and workflow files use the sensitive-change review.");
    }
    if (Buffer.byteLength(input.afterContent, "utf8") > MAX_REVIEW_FILE_BYTES) {
      throw new Error(`Sensitive file changes are limited to ${MAX_REVIEW_FILE_BYTES} bytes.`);
    }
    const beforeContent = await readOptionalText(absolutePath);
    const path = workspaceRelativePath(this.workspaceRoot, absolutePath);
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

    const manifestPath = resolveWorkspacePath(this.workspaceRoot, TARGET_MANIFESTS[input.target]);
    const manifest = await readWorkspaceText(manifestPath);
    const lockfile = await readOptionalText(resolveWorkspacePath(this.workspaceRoot, "pnpm-lock.yaml"));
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
      await writeApprovedFile(record.absolutePath, record.id, record.afterContent);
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
    const manifestPath = resolveWorkspacePath(this.workspaceRoot, TARGET_MANIFESTS[record.target]);
    const lockfilePath = resolveWorkspacePath(this.workspaceRoot, "pnpm-lock.yaml");
    const manifestBefore = await readWorkspaceText(manifestPath);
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
      await writeWorkspaceText(manifestPath, manifestBefore);
      if (lockfileBefore === null) await removeWorkspaceFile(lockfilePath);
      else await writeWorkspaceText(lockfilePath, lockfileBefore);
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
      const manifestAfter = JSON.parse(await readWorkspaceText(manifestPath)) as {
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
