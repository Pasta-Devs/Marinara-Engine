// ──────────────────────────────────────────────
// Runtime diagnostics snapshot (admin, read-only)
// ──────────────────────────────────────────────
// The privileged companion to the public /api/health reply. /api/health already
// serves the version and build, the memory snapshot, each package's registry
// status and, to callers who could open the app, the sidecars, so none of that
// is repeated here. This adds only what health does not carry: process uptime,
// storage residency detail and whether each capability package runtime is
// actually live (and its last activation failure in this process).
// Counts and states only: no row content, no settings values, no connection
// details. Every section is collected on its own, so one failing source
// degrades to { error } instead of failing the whole snapshot.
import type { StorageHealthStatus, StorageHealthSummary } from "@marinara-engine/shared";
import { getFileStoreQuarantinedTables, getFileStoreStats } from "../db/connection.js";
import { capabilityModuleRuntime } from "../services/capability-packages/capability-module-runtime.service.js";
import { capabilityPackageManager } from "../services/capability-packages/package-manager.service.js";

const MAX_ERROR_TEXT = 500;

/** Single line, bounded length: error text is shown to an admin, not a log parser. */
function boundedText(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > MAX_ERROR_TEXT ? `${line.slice(0, MAX_ERROR_TEXT - 3)}...` : line;
}

async function section<T>(collect: () => T | Promise<T>): Promise<T | { error: string }> {
  try {
    return await collect();
  } catch (error) {
    return { error: boundedText(error instanceof Error ? error.message : String(error)) };
  }
}

/** Process facts /api/health leaves out. */
export function collectProcessDiagnostics() {
  return {
    pid: process.pid,
    node: process.version,
    platform: process.platform,
    uptimeSeconds: Math.round(process.uptime()),
  };
}

export type { StorageHealthStatus, StorageHealthSummary };
export type StorageHealthSection = StorageHealthSummary;

/**
 * Removes filesystem paths from a storage flush error before exposing it on
 * `/api/health`. Preserves error codes and syscalls (for example `ENOSPC`,
 * `EACCES`, `open`, `rename`, `write`) while stripping quoted or bare Unix and
 * Windows paths.
 */
export function sanitizeStorageHealthError(text: string): string {
  const collapsed = text
    .replace(/\s+/g, " ")
    .trim()
    // Node fs rename errors include `'src' -> 'dst'`; drop both path operands.
    .replace(
      /,\s*(rename|link|symlink|copyfile)\s+(['"])[^'"]*[/\\][^'"]*\2\s*->\s*(['"])[^'"]*[/\\][^'"]*\3/gi,
      ", $1",
    )
    // Single-path Node fs errors such as `, open '/path/to/file'`.
    .replace(/,\s*([a-z]+)\s+(['"])[^'"]*[/\\][^'"]*\2/gi, ", $1")
    // Any remaining quoted path literal.
    .replace(/(['"])(?:[a-zA-Z]:\\|\\\\|\/)[^'"]*\1/g, "<path>")
    // Any remaining bare Windows drive/UNC path or Unix absolute path.
    .replace(/(?:^|(?<=[\s(,=]))(?:[a-zA-Z]:\\[^\s,)'"]+|\\\\[^\s,)'"]+|\/(?:[^\s,)'"]+\/)+[^\s,)'"]*)/g, "<path>");
  return boundedText(collapsed);
}

/**
 * Compact storage health summary for the signed-in /api/health reply (#10340).
 * Carries only the bounded, path-redacted flush error and quarantined table names, never row content or file paths.
 */
export function buildStorageHealthSection(): StorageHealthSection {
  const stats = getFileStoreStats();
  if (!stats) {
    return { status: "ok", lastFlushError: null, dirtyTableCount: 0, quarantinedTables: [] };
  }
  const lastFlushError = stats.lastFlushError ? sanitizeStorageHealthError(stats.lastFlushError) : null;
  const quarantinedTables = getFileStoreQuarantinedTables();
  const status: StorageHealthStatus = lastFlushError ? "error" : quarantinedTables.length > 0 ? "degraded" : "ok";
  return {
    status,
    lastFlushError,
    dirtyTableCount: stats.dirtyTables.length,
    quarantinedTables,
  };
}

/** Which tables are dirty or fully resident, the last flush failure and the quarantine count. */
export function collectStorageDiagnostics() {
  const stats = getFileStoreStats();
  if (!stats) return { open: false as const };
  let residentRows = 0;
  let lazyTables = 0;
  for (const table of Object.values(stats.tables)) {
    residentRows += table.rows;
    if (table.lazy) lazyTables += 1;
  }
  return {
    open: true as const,
    // Lazy tables only count the rows loaded into memory, not every row on disk.
    residentRows,
    tableCount: Object.keys(stats.tables).length,
    lazyTables,
    residentChatUnits: stats.residentChatUnits,
    fullyResidentLazyTables: Object.entries(stats.tables)
      .filter(([, table]) => table.lazy && table.fullyResident)
      .map(([name]) => name)
      .sort(),
    dirtyTables: stats.dirtyTables,
    lastFlushError: stats.lastFlushError ? boundedText(stats.lastFlushError) : null,
    quarantinedTables: stats.quarantinedTables,
  };
}

export type CapabilityPackageRuntimeState = "active" | "failed" | "restart-required" | "pending";

type PackageStateInput = {
  status: string;
  readiness?: string;
  hasServer: boolean;
  live: boolean | null;
  activationFailed: boolean;
};

/**
 * Registry status alone is not enough: a package whose server runtime is not
 * running can still read "active" in the registry. A server package that is
 * not live is "failed" when this process recorded an activation failure for
 * it, and "pending" otherwise (for example part-way through its activation).
 */
export function derivePackageRuntimeState(input: PackageStateInput): CapabilityPackageRuntimeState {
  if (input.status === "restart-required") return "restart-required";
  if (input.status === "error" || input.readiness === "error") return "failed";
  if (!input.hasServer || input.live) return "active";
  return input.activationFailed ? "failed" : "pending";
}

export async function collectCapabilityPackageDiagnostics() {
  const installed = await capabilityPackageManager.installed();
  const runtime = capabilityModuleRuntime.runtimeState();
  const live = new Set(runtime.live);
  const packages = installed.map((item) => {
    const hasServer = Boolean(item.manifest.entrypoints?.server);
    const activationError = runtime.activationErrors[item.id];
    const isLive = hasServer ? live.has(item.id) : null;
    const state = derivePackageRuntimeState({
      status: item.status,
      readiness: item.readiness,
      hasServer,
      live: isLive,
      activationFailed: Boolean(activationError),
    });
    const rawError =
      item.error || item.readinessError || (state === "failed" ? activationError?.message : null) || null;
    return {
      id: item.id,
      version: item.version,
      status: item.status,
      readiness: item.readiness,
      hasServer,
      live: isLive,
      state,
      error: rawError ? boundedText(rawError) : null,
      lastActivationFailureAt: activationError?.at ?? null,
    };
  });
  const counts: Record<CapabilityPackageRuntimeState, number> = {
    active: 0,
    failed: 0,
    "restart-required": 0,
    pending: 0,
  };
  for (const item of packages) counts[item.state] += 1;
  return { counts, packages };
}

export async function collectRuntimeDiagnostics() {
  const [processInfo, storage, capabilityPackages] = await Promise.all([
    section(collectProcessDiagnostics),
    section(collectStorageDiagnostics),
    section(collectCapabilityPackageDiagnostics),
  ]);
  return {
    generatedAt: new Date().toISOString(),
    process: processInfo,
    storage,
    capabilityPackages,
  };
}
