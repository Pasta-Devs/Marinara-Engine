import { execFile, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { lstat, mkdir, mkdtemp, readdir, readlink, rename, rm, symlink, writeFile } from "node:fs/promises";
import type { Stats } from "node:fs";
import { basename, delimiter, dirname, join, relative, resolve, sep } from "node:path";
import { homedir, tmpdir } from "node:os";
import { promisify } from "node:util";
import { sha256Hex } from "../utils/sha256.js";
import { readFile } from "node:fs/promises";
import {
  MARI_WRITABLE_DATA_FOLDERS,
  MAX_REVIEW_FILE_BYTES,
  escapeRegExp,
  isBuildOutputPath,
  isProtectedDataPath,
  workspacePathAccessPolicy,
} from "../services/professor-mari/workspace-change-review.service.js";
import { getBubblewrapRuntimeStatus } from "./bubblewrap-runtime.js";
import { endGroup, endWithServer, groupRuns } from "./end-with-server.js";
import { MACOS_SANDBOX_MACH_SERVICES } from "./macos-sandbox-services.js";
import { nodeProgram, nodeProgramFiles, type NodeProgram } from "./process.js";
import { getDataDir, getFileStorageDir } from "../config/runtime-config.js";
import { logger } from "../lib/logger.js";

export type WorkspaceShellSandboxBackend = "macos-seatbelt" | "linux-bubblewrap";
export type WorkspaceProcessIsolationBackend = WorkspaceShellSandboxBackend | "node-permission-opt-in";

export type WorkspaceShellSandboxStatus =
  { available: true; backend: WorkspaceShellSandboxBackend } | { available: false; backend: null; reason: string };

export type WorkspaceSandboxedShell = {
  backend: WorkspaceProcessIsolationBackend;
  child: ChildProcess;
  cleanup: () => Promise<void>;
  /** Whether a shell line called `mari` (writeMariStandIn). Known once `cleanup` has settled. */
  mariCalled?: () => boolean;
};

type SpawnWorkspaceShellInput = {
  command: string;
  workspaceRoot: string;
  env: NodeJS.ProcessEnv;
  codeCheck?: boolean;
};

export type SpawnWorkspaceProcessInput = {
  executable: string;
  args: string[];
  workspaceRoot: string;
  env: NodeJS.ProcessEnv;
  writableWorkspace?: boolean;
  allowChildProcesses?: boolean;
  /**
   * Only `mari code check`: its pnpm check ends in a real build, which has to write every package's dist, and pnpm
   * needs to read its own files.
   */
  codeCheck?: boolean;
  /** Only her shell lines: `mari` in them runs a stand-in that records the call and fails. */
  mariStandIn?: boolean;
};

const MACOS_SANDBOX_EXEC = "/usr/bin/sandbox-exec";
const SAFE_ENVIRONMENT_KEYS = new Set([
  "PATH",
  "LANG",
  "LANGUAGE",
  "LC_ALL",
  "LC_CTYPE",
  "TERM",
  "COLORTERM",
  "NO_COLOR",
  "FORCE_COLOR",
  "CI",
]);
const POLICY_SCAN_SKIPPED_DIRS = new Set([
  "node_modules",
  ".pnpm",
  ".pnpm-store",
  ".cache",
  "dist",
  "build",
  "coverage",
]);

export function sanitizeWorkspaceShellEnv(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined && (SAFE_ENVIRONMENT_KEYS.has(key) || key.startsWith("LC_"))) env[key] = value;
  }
  return env;
}

export function getWorkspaceShellSandboxStatus(): WorkspaceShellSandboxStatus {
  if (process.platform === "darwin" && existsSync(MACOS_SANDBOX_EXEC)) {
    return { available: true, backend: "macos-seatbelt" };
  }
  if (process.platform === "linux") {
    const status = getBubblewrapRuntimeStatus();
    if (status.available) return { available: true, backend: "linux-bubblewrap" };
    return { available: false, backend: null, reason: `Professor Mari shell commands are disabled. ${status.reason}` };
  }
  return {
    available: false,
    backend: null,
    reason: `Professor Mari shell commands are disabled because no supported OS sandbox is available on ${process.platform}.`,
  };
}

function sandboxLiteral(path: string) {
  const resolved = resolve(path);
  return JSON.stringify(existsSync(resolved) ? realpathSync(resolved) : resolved);
}

function uniqueExistingPaths(paths: Array<string | undefined>) {
  return [
    ...new Set(
      paths
        .filter((path): path is string => Boolean(path))
        .map((path) => resolve(path))
        .filter((path) => existsSync(path))
        .map((path) => realpathSync(path)),
    ),
  ];
}

function uniqueExistingMountPaths(paths: Array<string | undefined>) {
  return [
    ...new Set(
      paths
        .filter((path): path is string => Boolean(path))
        .map((path) => resolve(path))
        .filter((path) => existsSync(path)),
    ),
  ];
}

// The walk runs fresh on every spawn on purpose: caching would let a newly
// created secret file slip past the deny list. It is async so a large
// workspace scan yields to the event loop instead of blocking other requests.
// #5892: package-store trees become READ-ONLY in the sandbox. Sandboxed bash
// has no legitimate install path (isPackageManagerMutationCommand refuses
// package-manager mutations before execution, and approved dependency
// installs run OUTSIDE the sandbox), so the #5786 residual - planting
// ready-made node_modules/<pkg> code that executes on the server's next
// require - closes structurally. Build-tool caches that legitimately live
// inside the store get writable carve-outs, pre-created when absent so a
// first build is not broken by its own missing cache directory.
const PACKAGE_STORE_DIR_NAMES = new Set(["node_modules", ".pnpm", ".pnpm-store"]);
// .vite-temp: modern Vite bundles a TS/ESM config into node_modules/.vite-temp
// before anything else runs (probed against this repo's vite@7.x), so without
// the carve-out every default-scaffold build fails on a read-only store.
const PACKAGE_STORE_WRITABLE_CACHES = [".cache", ".vite", ".vite-temp"];

/**
 * Takes the LOGICAL node_modules stores (see workspacePolicyPaths) - a store
 * exposed through a symlink has a canonical target with some other basename,
 * so a physical-name check here would leave linked stores without their
 * cache carve-outs and every build writing node_modules/.cache would fail.
 * Exported for the regression lane.
 */
export async function packageStoreCacheCarveouts(nodeModulesStores: string[]): Promise<string[]> {
  const carveouts: string[] = [];
  for (const store of nodeModulesStores) {
    for (const cache of PACKAGE_STORE_WRITABLE_CACHES) {
      const cachePath = join(store, cache);
      try {
        await mkdir(cachePath, { recursive: true });
        // CWE-59: mkdir succeeds through an existing directory SYMLINK, and
        // the write grant would then aim at the link's target. Only a real
        // directory sitting canonically at store/<cache> qualifies.
        const stats = await lstat(cachePath);
        if (stats.isSymbolicLink() || !stats.isDirectory()) continue;
        if (realpathSync(cachePath) !== join(realpathSync(store), cache)) continue;
        carveouts.push(cachePath);
      } catch {
        /* an unreadable store keeps its cache unwritable - fail closed */
      }
    }
  }
  return carveouts;
}

/** Exported for the regression lane; production goes through the profile builders. */
export async function workspacePolicyPaths(workspaceRoot: string) {
  // CWE-59 (#5894 review): the containment checks below compare CANONICAL
  // store targets against this root - a symlinked root (macOS tmpdirs live
  // under /var -> /private/var) would reject every in-workspace linked store
  // as "outside" and silently drop its bind rule AND its storeLinks entry,
  // leaving nothing to restore post-run. Resolve the root to its physical
  // path before anything is measured against it.
  try {
    workspaceRoot = realpathSync(workspaceRoot);
  } catch {
    /* an unreadable root fails loudly in the walk below */
  }
  const forbidden: string[] = [];
  const sensitive: string[] = [];
  const packageStores: string[] = [];
  const storeLinks: Array<{ link: string; target: string }> = [];
  // Canonical paths whose LOGICAL name is node_modules - the only store kind
  // whose caches must stay writable - tracked separately because a symlinked
  // store's canonical target carries a different basename.
  const nodeModulesStores: string[] = [];
  const visit = async (path: string) => {
    const policy = workspacePathAccessPolicy(workspaceRoot, path);
    if (policy === "forbidden") {
      forbidden.push(path);
      return;
    }
    const stats = await lstat(path);
    if (policy === "sensitive") {
      sensitive.push(path);
      if (stats.isDirectory()) return;
    }
    if (!stats.isDirectory() || stats.isSymbolicLink()) return;
    for (const entry of await readdir(path, { withFileTypes: true })) {
      if (PACKAGE_STORE_DIR_NAMES.has(entry.name)) {
        const storePath = join(path, entry.name);
        if (entry.isDirectory()) {
          // Seen while being skipped: recorded for the read-only bind at
          // zero extra walk cost, nested stores included.
          packageStores.push(storePath);
          if (entry.name === "node_modules") nodeModulesStores.push(storePath);
        } else if (entry.isSymbolicLink()) {
          // CWE-59: a store exposed AS a symlink must protect its TARGET -
          // writes travel through the link. Only in-workspace targets need a
          // rule (outside targets are never sandbox-writable to begin with);
          // a dangling link protects nothing.
          try {
            const target = realpathSync(storePath);
            if (
              (target === workspaceRoot || target.startsWith(workspaceRoot + sep)) &&
              statSync(target).isDirectory()
            ) {
              packageStores.push(target);
              storeLinks.push({ link: storePath, target });
              if (entry.name === "node_modules") nodeModulesStores.push(target);
            }
          } catch {
            /* dangling or unreadable link */
          }
        }
        continue;
      }
      if (entry.isDirectory() && POLICY_SCAN_SKIPPED_DIRS.has(entry.name)) continue;
      await visit(join(path, entry.name));
    }
  };
  await visit(workspaceRoot);
  // #6984: build output is read-only too. It sits at packages/<pkg>/dist*, so two directory reads find all of
  // it. The folders holding it are listed as well, so neither sandbox lets a command move a package folder away
  // and write a new build in its place.
  const packagesDir = join(workspaceRoot, "packages");
  const buildOutputs: string[] = [];
  const buildOutputHolders: string[] = [];
  if (existsSync(packagesDir) && statSync(packagesDir).isDirectory()) {
    buildOutputHolders.push(packagesDir);
    for (const pkg of await readdir(packagesDir, { withFileTypes: true })) {
      if (!pkg.isDirectory()) continue;
      const pkgDir = join(packagesDir, pkg.name);
      buildOutputHolders.push(pkgDir);
      for (const name of await readdir(pkgDir)) {
        if (isBuildOutputPath(workspaceRoot, join(pkgDir, name))) buildOutputs.push(join(pkgDir, name));
      }
    }
  }
  // Saved data (DATA_DIR/storage) sits inside the workspace by default. It changes only through mari db, so the
  // shell may read it but never write it, matching the write tool.
  const [storageDir] = uniqueExistingPaths([getFileStorageDir()]).filter((path) =>
    path.startsWith(workspaceRoot + sep),
  );
  // The whole data dir is read-only the same way when it is inside the workspace, except the folders she adds files
  // to (MARI_WRITABLE_DATA_FOLDERS). Media there change only through mari images and the app, and the server runs the
  // Agent packages, runtimes and command shims kept there, so a folder the app adds later is covered too. The folders
  // holding the data dir and saved data, up to the workspace, are pinned, so a command cannot move one away and put a
  // folder of its own in its place.
  const [dataDir] = uniqueExistingPaths([getDataDir()]).filter(
    (path) => path === workspaceRoot || path.startsWith(workspaceRoot + sep),
  );
  const writableDataDirs = dataDir ? MARI_WRITABLE_DATA_FOLDERS.map((name) => join(dataDir, ...name.split("/"))) : [];
  const appDataHolders = new Set<string>();
  for (const path of [dataDir, storageDir]) {
    if (!path) continue;
    for (let dir = dirname(path); dir.startsWith(workspaceRoot + sep); dir = dirname(dir)) appDataHolders.add(dir);
  }
  const forbiddenPaths = uniqueExistingPaths(forbidden);
  // The workspace itself and the folders between it and each forbidden path, so a command cannot rename one and
  // reach what it holds under a new path. The workspace is always pinned: the name rules match paths under it.
  const forbiddenHolders = new Set<string>([workspaceRoot]);
  for (const path of forbiddenPaths) {
    for (let dir = dirname(path); dir.startsWith(workspaceRoot + sep); dir = dirname(dir)) forbiddenHolders.add(dir);
  }
  return {
    workspaceRoot,
    forbidden: forbiddenPaths,
    forbiddenHolders: [...forbiddenHolders],
    sensitive: uniqueExistingPaths(sensitive),
    storageDir: storageDir ?? null,
    dataDir: dataDir ?? null,
    // At the real data dir, whether they exist yet or not.
    writableDataDirs,
    appDataHolders: [...appDataHolders],
    packageStores: uniqueExistingPaths(packageStores),
    // A store in the read-only part of the data dir gets no writable cache.
    nodeModulesStores: uniqueExistingPaths(nodeModulesStores).filter(
      (store) => !dataDir || !isProtectedDataPath(dataDir, store),
    ),
    storeLinks,
    // Linked folders are protected at their real path, but only inside the workspace: binding a folder from
    // elsewhere would let the sandbox reach it.
    buildOutputs: uniqueExistingPaths(buildOutputs).filter((path) => path.startsWith(workspaceRoot + sep)),
    buildOutputHolders: uniqueExistingPaths(buildOutputHolders).filter((path) => path.startsWith(workspaceRoot + sep)),
    packagesDir: existsSync(packagesDir) ? realpathSync(packagesDir) : packagesDir,
  };
}

// #5786: post-execution safety net
// The deny list above is spawn-time-only: a command can create a NEW
// sensitive-by-name file (a package.json in a fresh directory, a root
// Dockerfile that was absent) with no rule attached and no review. The
// pre-command heuristics catch common write shapes, but they are string
// checks by design. These functions are the net under all of it: a
// fingerprint of every sensitive file before the command, and a re-walk
// after it, so an unreviewed write is detected no matter what command shape
// produced it.
//
// Hardening rules (adversarial review, #5786):
// - Only REGULAR files are ever opened. A symlink is fingerprinted by its
//   own identity and never followed - this scan runs in the unsandboxed
//   server process, and following a link named package.json would read
//   arbitrary host files into an approval card (or hang on a FIFO, or read
//   /dev/zero unboundedly). Special files get the same treatment.
// - Failures are contained PER ENTRY: a file the command chmod'd unreadable
//   still produces a (diffable) fingerprint instead of aborting the walk,
//   so its co-created siblings are still caught and reverted.
// - Content is retained as raw BYTES (a utf8 round-trip corrupts binary
//   lockfiles like bun.lockb on restore), up to the review cap; grossly
//   oversized files are fingerprinted by size alone and never read.
const SNAPSHOT_HARD_READ_CAP_BYTES = 8 * 1024 * 1024;
// Aggregate retention budget for a single scan: per-file caps bound each
// entry, this bounds the SUM - thousands of planted ~512KB manifests must
// not OOM the server during the very scan meant to contain them. Past the
// budget, hits still revert (hash + unlink need no content) but cannot stage.
const SCAN_RETAINED_CONTENT_BUDGET_BYTES = 8 * 1024 * 1024;
// The scan's own skip set is NARROWER than the spawn walk's: dist/, build/,
// coverage/, .cache/ are walked (a manifest planted there is exactly the
// #5786 class - verified bypass otherwise), while the package-store trees
// stay skipped for cost. That skip is safe since #5892: the stores are
// READ-ONLY in the sandbox (see PACKAGE_STORE_DIR_NAMES), and a store
// directory the run itself creates is walked in full by the scan.
const SCAN_SKIPPED_DIRS = new Set(["node_modules", ".pnpm", ".pnpm-store", ".git"]);
// A hostile command can mkdir-storm the workspace; the scan must stay
// bounded. Past the cap the walk stops and says so - the caller treats the
// remainder as uninspectable, which the attribution machinery already
// handles safely (report, never delete).
const MAX_SCAN_ENTRIES = 50_000;

type SensitiveFingerprint = { kind: "file"; hash: string; content: Buffer | null } | { kind: "dir" };

export type SensitiveWorkspaceSnapshot = {
  files: Map<string, SensitiveFingerprint>;
  /**
   * Canonical package-store paths at snapshot time. Store contents are the
   * scan's documented residual; tracking them canonically keeps a store
   * exposed through a symlink exempt even if the link is created or deleted
   * during the run.
   */
  storePaths: string[];
  /**
   * Store symlinks (link -> canonical target) at snapshot time. The mount
   * layer can only protect the TARGET - the link entry itself lives in the
   * writable workspace - so post-run integrity is checked here: a link
   * unlinked and recreated as a real directory is an escape from the
   * read-only store, quarantined and restored by restoreReplacedStoreLinks.
   */
  storeLinks: StoreLink[];
  /** The workspace's root .git and .env, when they did not exist at snapshot time; see quarantineNewRootSecrets. */
  absentRootSecrets: string[];
  /**
   * Subtrees the PRE-run walk could not inspect. Anything detected under
   * them later cannot be attributed to the command - a pre-existing file
   * would look "created" - so the revert must never delete there.
   */
  unscannable: string[];
  /**
   * The walk stopped at the entry cap: the files map is INCOMPLETE, so no
   * "created" attribution from a later scan can be trusted.
   */
  entryCapExceeded: boolean;
};

export type UnreviewedSensitiveChange = {
  absolutePath: string;
  relativePath: string;
  change: "created" | "modified";
  beforeContent: Buffer | null;
  /**
   * UTF-8 text for the approval card; null when the file cannot be staged
   * (binary, oversize, unreadable, not a regular file, or past the scan's
   * aggregate retention budget).
   */
  afterContent: string | null;
  /**
   * True when the PRE-run walk could not inspect this file's subtree: the
   * "created" attribution is then untrustworthy (it may simply have been
   * invisible before), and the revert must report instead of delete.
   */
  attributionUncertain: boolean;
};

export type SensitiveScanResult = {
  hits: UnreviewedSensitiveChange[];
  /** Paths the walk could not inspect - reported loudly, never silently. */
  unscannable: string[];
  /** The walk stopped at the entry cap; the remainder went uninspected. */
  entryCapExceeded: boolean;
};

async function fingerprintSensitiveFile(path: string, stats: Stats): Promise<SensitiveFingerprint> {
  if (stats.isSymbolicLink()) {
    let target = "unresolved";
    try {
      target = await readlink(path);
    } catch {
      /* fingerprint below still identifies it as a link */
    }
    return { kind: "file", hash: `symlink:${target}`, content: null };
  }
  if (!stats.isFile()) {
    return { kind: "file", hash: `special:${stats.mode}:${stats.size}`, content: null };
  }
  if (stats.size > SNAPSHOT_HARD_READ_CAP_BYTES) {
    return { kind: "file", hash: `oversize:${stats.size}:${Math.trunc(stats.mtimeMs)}`, content: null };
  }
  try {
    const raw = await readFile(path);
    return {
      kind: "file",
      hash: sha256Hex(raw),
      content: raw.byteLength <= MAX_REVIEW_FILE_BYTES ? raw : null,
    };
  } catch (err) {
    return { kind: "file", hash: `unreadable:${(err as NodeJS.ErrnoException).code ?? "error"}`, content: null };
  }
}

type StoreLink = { link: string; target: string };

async function canonicalStorePaths(workspaceRoot: string): Promise<{ paths: string[]; links: StoreLink[] }> {
  // The policy walk deliberately THROWS on unreadable entries - for the
  // spawn path that is fail-closed (a rule it cannot mint is a command that
  // does not run). The scan must not inherit that hard failure: no store
  // exemptions is the fail-safe direction here (the scan then walks and
  // REPORTS more, never less), so contain the walk error to an empty set.
  let policy;
  try {
    policy = await workspacePolicyPaths(workspaceRoot);
  } catch (err) {
    logger.warn(err, "[mari] Store discovery for the post-run scan failed; scanning without store exemptions");
    return { paths: [], links: [] };
  }
  const canonical: string[] = [];
  for (const store of policy.packageStores) {
    try {
      canonical.push(realpathSync(store));
    } catch {
      /* vanished between walks */
    }
  }
  return { paths: canonical, links: policy.storeLinks };
}

async function walkSensitiveEntries(
  workspaceRoot: string,
  onEntry: (path: string, fingerprint: SensitiveFingerprint) => void,
  descendIntoCoveredDir: (path: string) => boolean,
  unscannable: string[],
  storePaths: readonly string[] = [],
): Promise<{ entryCapExceeded: boolean }> {
  let remainingEntries = MAX_SCAN_ENTRIES;
  let entryCapExceeded = false;
  const visit = async (path: string) => {
    if (remainingEntries <= 0) {
      entryCapExceeded = true;
      return;
    }
    remainingEntries -= 1;
    let policy: "normal" | "sensitive" | "forbidden";
    let stats: Stats;
    try {
      policy = workspacePathAccessPolicy(workspaceRoot, path);
      if (policy === "forbidden") return;
      stats = await lstat(path);
    } catch {
      unscannable.push(path);
      return;
    }
    if (policy === "sensitive" && (!stats.isDirectory() || stats.isSymbolicLink())) {
      onEntry(path, await fingerprintSensitiveFile(path, stats));
      return;
    }
    if (policy === "sensitive") {
      onEntry(path, { kind: "dir" });
      // An EXISTING sensitive directory is covered by the spawn-time rules,
      // so its subtree needs no fingerprints; a directory that appeared
      // during the run has no rule at all and must be walked in full.
      if (!descendIntoCoveredDir(path)) return;
    }
    if (!stats.isDirectory() || stats.isSymbolicLink()) return;
    // Canonical store identity beats physical naming: a store exposed (or
    // once exposed) through a symlink is exempt by its TARGET path, so the
    // scan neither reverts legitimate carve-out writes inside it nor - if
    // the link vanished mid-run - misreads the target as "created" files.
    if (storePaths.length > 0) {
      try {
        if (storePaths.includes(realpathSync(path))) return;
      } catch {
        /* keep walking; per-entry containment reports deeper failures */
      }
    }
    const name = path === workspaceRoot ? "" : path.slice(path.lastIndexOf(sep) + 1);
    if (SCAN_SKIPPED_DIRS.has(name)) {
      // A PRE-EXISTING store is skipped for cost (and is read-only in the
      // sandbox anyway); one the run itself CREATED has no bind covering it
      // and must be walked in full - the marker below is what lets detect's
      // descend predicate tell the two apart.
      onEntry(path, { kind: "dir" });
      if (!descendIntoCoveredDir(path)) return;
    }
    let entries;
    try {
      entries = await readdir(path, { withFileTypes: true });
    } catch {
      unscannable.push(path);
      return;
    }
    for (const entry of entries) {
      await visit(join(path, entry.name));
    }
  };
  await visit(workspaceRoot);
  return { entryCapExceeded };
}

export async function snapshotSensitiveWorkspaceFiles(workspaceRoot: string): Promise<SensitiveWorkspaceSnapshot> {
  const files = new Map<string, SensitiveFingerprint>();
  const unscannable: string[] = [];
  const { paths: storePaths, links: storeLinks } = await canonicalStorePaths(workspaceRoot);
  const { entryCapExceeded } = await walkSensitiveEntries(
    workspaceRoot,
    (path, fingerprint) => files.set(resolve(path), fingerprint),
    () => false,
    unscannable,
    storePaths,
  );
  const absentRootSecrets: string[] = [];
  for (const path of [join(workspaceRoot, ".git"), join(workspaceRoot, ".env")]) {
    if (!(await pathPresent(path))) absentRootSecrets.push(path);
  }
  return { files, unscannable, entryCapExceeded, storePaths, storeLinks, absentRootSecrets };
}

function stageableText(content: Buffer | null): string | null {
  if (content === null) return null;
  const text = content.toString("utf8");
  // Binary content does not survive a utf8 round-trip; such files can be
  // reverted (bytes retained) but never staged as a text diff.
  return Buffer.compare(Buffer.from(text, "utf8"), content) === 0 ? text : null;
}

/**
 * #5894 review (CWE-59, third edition): the mount layer protects a linked
 * store's TARGET, but the link entry itself sits in the writable workspace -
 * a command can unlink it and recreate it as a real directory, writing into
 * an unprotected impostor that shadows the read-only store (require() would
 * resolve planted code from it with no sensitive-named file involved).
 * Post-run, every snapshot-time store link is verified: an impostor is
 * QUARANTINED BY RENAME (never deleted - a concurrent legitimate writer is
 * conceivable, and the quarantine name is not skip-named, so the normal scan
 * still stages any sensitive-by-name files inside it) and the link restored.
 * Returns engine lines describing what happened.
 */
export async function restoreReplacedStoreLinks(snapshot: SensitiveWorkspaceSnapshot): Promise<string[]> {
  const lines: string[] = [];
  for (const { link, target } of snapshot.storeLinks) {
    try {
      let current: Stats | null = null;
      try {
        current = await lstat(link);
      } catch {
        current = null;
      }
      if (current?.isSymbolicLink()) {
        try {
          if (realpathSync(link) === target) continue;
        } catch {
          /* dangling now - fall through to restore */
        }
        await rm(link, { force: true });
      } else if (current) {
        const quarantine = await quarantineByRename(link);
        lines.push(
          `A package-store symlink was replaced during the run; the replacement was quarantined to ${quarantine
            .slice(link.length - basename(link).length)
            .replace(/[\r\n]+/gu, " ")} and the link restored - ask the user to inspect the quarantined directory.`,
        );
      }
      await symlink(target, link, "junction");
    } catch (err) {
      logger.error(err, "[mari] Could not restore a replaced package-store symlink");
      lines.push(
        `A package-store symlink changed during the run and could not be restored; ask the user to inspect it.`,
      );
    }
  }
  return lines;
}

/**
 * Bubblewrap masks forbidden paths with mounts, which need an existing path, so a root .git or .env the run created
 * had no rule there (Seatbelt matches the names and refuses them). Host git and the server's .env loader read exactly
 * these two, so one that appeared during the run is quarantined by rename, like a replaced store link, before any
 * later command can use it. Returns engine lines describing what happened.
 */
export async function quarantineNewRootSecrets(snapshot: SensitiveWorkspaceSnapshot): Promise<string[]> {
  const lines: string[] = [];
  for (const path of snapshot.absentRootSecrets) {
    if (!(await pathPresent(path))) continue;
    try {
      const quarantine = await quarantineByRename(path);
      lines.push(
        `${basename(path)} appeared at the workspace root during the run and was moved to ${basename(quarantine)}, because shell commands may not create it - ask the user to inspect it.`,
      );
    } catch (err) {
      logger.error(err, "[mari] Could not quarantine a %s created during a shell run", basename(path));
      lines.push(
        `${basename(path)} appeared at the workspace root during the run and could not be moved away; ask the user to remove it.`,
      );
    }
  }
  return lines;
}

// lstat, not existsSync: a dangling link is still there.
async function pathPresent(path: string) {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

// #5894 review: the destination must be unguessable and collisions retried - rename onto a NON-EMPTY directory
// fails, so a command that pre-planted content at a predictable name would keep its impostor in place.
async function quarantineByRename(path: string): Promise<string> {
  let renameFailure: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const candidate = `${path}.unreviewed-${randomBytes(6).toString("hex")}`;
    try {
      await rename(path, candidate);
      return candidate;
    } catch (renameErr) {
      renameFailure = renameErr;
    }
  }
  throw renameFailure;
}

export async function detectUnreviewedSensitiveChanges(
  workspaceRoot: string,
  before: SensitiveWorkspaceSnapshot,
): Promise<SensitiveScanResult> {
  const hits: UnreviewedSensitiveChange[] = [];
  const unscannable: string[] = [];
  let retainedBudget = SCAN_RETAINED_CONTENT_BUDGET_BYTES;
  // An incomplete snapshot (cap hit) means NO created-attribution is
  // trustworthy: the file may simply never have been fingerprinted.
  const underUnscannable = (absolute: string) =>
    before.entryCapExceeded ||
    before.unscannable.some((prefix) => absolute === prefix || absolute.startsWith(prefix + sep));
  const capState = await walkSensitiveEntries(
    workspaceRoot,
    (path, fingerprint) => {
      if (fingerprint.kind === "dir") return;
      const absolute = resolve(path);
      const prior = before.files.get(absolute);
      if (prior && prior.kind === "file" && prior.hash === fingerprint.hash) return;
      const isNew = !prior || prior.kind === "dir";
      let afterContent = stageableText(fingerprint.content);
      if (afterContent !== null) {
        const cost = Buffer.byteLength(afterContent, "utf8");
        if (cost > retainedBudget) afterContent = null;
        else retainedBudget -= cost;
      }
      hits.push({
        absolutePath: absolute,
        relativePath: relative(workspaceRoot, absolute).split(sep).join("/"),
        change: isNew ? "created" : "modified",
        beforeContent: prior && prior.kind === "file" ? prior.content : null,
        afterContent,
        attributionUncertain: isNew && underUnscannable(absolute),
      });
    },
    // Directories the snapshot never saw were created by the run and have no
    // rule covering them: walk them in full.
    (path) => !before.files.has(resolve(path)),
    unscannable,
    // SNAPSHOT-time stores only: those were read-only-bound for the whole
    // run (so nothing unreviewed can sit in them, and a link deleted
    // mid-run cannot expose its already-exempt target), while a store the
    // run itself CREATED was never bound and must be walked in full.
    before.storePaths,
  );
  return { hits, unscannable, entryCapExceeded: capState.entryCapExceeded };
}

/** pnpm's home, whose .tools folder keeps the pnpm version a project pins; pnpm's own default when unset. */
function pnpmHomeDir(env: NodeJS.ProcessEnv) {
  if (env.PNPM_HOME) return resolve(env.PNPM_HOME);
  if (process.platform === "darwin") return join(homedir(), "Library", "pnpm");
  return join(env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "pnpm");
}

/**
 * `mari code check` runs pnpm, so its sandbox may also read pnpm's own files: the .tools folder in pnpm's home, where
 * the pinned version waits (fetching it would need the network), and the pnpm package that PATH leads to. Only a
 * folder holding a package named pnpm counts, so a stray pnpm binary cannot open up the folder around it.
 */
function pnpmReadRoots(env: NodeJS.ProcessEnv) {
  const roots = env.PNPM_HOME ? [join(env.PNPM_HOME, ".tools")] : [];
  for (const dir of (env.PATH ?? "").split(delimiter).filter(Boolean)) {
    const candidate = join(dir, "pnpm");
    if (!existsSync(candidate)) continue;
    try {
      const pkg = dirname(dirname(realpathSync(candidate)));
      const { name } = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")) as { name?: unknown };
      if ((name === "pnpm" || name === "@pnpm/exe") && pkg !== "/" && pkg !== homedir()) roots.push(pkg);
    } catch {
      /* not an npm-installed pnpm */
    }
    break;
  }
  return roots;
}

/**
 * The sandbox cannot read .git, so the check's build gets its commit from here. A build without one is redone at the
 * next start.
 */
async function workspaceHeadCommit(workspaceRoot: string) {
  try {
    const { stdout } = await promisify(execFile)("git", ["rev-parse", "HEAD"], {
      cwd: workspaceRoot,
      env: sanitizeWorkspaceShellEnv(process.env),
      timeout: 5_000,
    });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

/** The desktop app's program, when this server runs on Electron's Node (#11270); null on plain Node. */
function electronProgram() {
  return process.versions.electron ? nodeProgram() : null;
}

/** Node's own folder, or the files Electron's program loads: its folder can also hold the app's resources. */
function nodeReadRoots() {
  const electron = electronProgram();
  return electron ? nodeProgramFiles(electron).files : [dirname(process.execPath)];
}

/**
 * The folder of a `node` for her shell that starts the desktop app's program as Node. The variable is in the sandbox's
 * environment too, but a script can start `node` with an environment of its own.
 * ponytail: a system that mounts its temporary folder noexec cannot run this `node`. A Node on PATH still works there;
 * keep the file in the data dir if that is ever not enough.
 */
async function writeNodeLauncher(program: NodeProgram, sandboxTemp: string) {
  const folder = join(sandboxTemp, "app-node");
  await mkdir(folder);
  const script = `#!/bin/sh\nexport ELECTRON_RUN_AS_NODE=1\nexec ${quotedForShell(program.executable)} "$@"\n`;
  await writeFile(join(folder, "node"), script, { mode: 0o755 });
  return folder;
}

const quotedForShell = (path: string) => `'${path.replaceAll("'", "'\\''")}'`;

/**
 * #11471: the `mari` a line in her shell finds. The sandbox has no network, so the real one cannot reach the Engine from
 * there, and the rest of the line can still end with exit code 0. This one leaves a record and fails, however the line
 * came to call it, so the server knows afterwards that a `mari` command in the line did not run.
 *
 * The line can write in this folder, so it can delete the record or make one itself. It gains nothing by that: the
 * record only ever turns a success into a failure.
 * ponytail: a system that mounts its temporary folder noexec cannot run this file, and a line there ends as before.
 * Keep it in the data dir if that is ever not enough.
 */
async function writeMariStandIn(sandboxTemp: string) {
  const folder = join(sandboxTemp, "mari-stand-in");
  const record = join(folder, "called");
  await mkdir(folder);
  const script = `#!/bin/sh\n: > ${quotedForShell(record)}\necho "mari: not available inside a longer shell line" >&2\nexit 1\n`;
  await writeFile(join(folder, "mari"), script, { mode: 0o755 });
  return { folder, record };
}

function macosReadRoots(workspaceRoot: string, env: NodeJS.ProcessEnv, sandboxTemp: string, codeCheck: boolean) {
  const pathRoots = (env.PATH ?? "").split(delimiter).filter(Boolean);
  return uniqueExistingPaths([
    workspaceRoot,
    sandboxTemp,
    "/System",
    "/usr",
    "/bin",
    "/sbin",
    "/Library",
    "/private/etc",
    "/private/var/db",
    "/private/var/select",
    "/private/var/run",
    "/dev",
    "/opt/homebrew",
    "/opt/local",
    "/usr/local",
    ...nodeReadRoots(),
    ...pathRoots,
    ...(codeCheck ? pnpmReadRoots(env) : []),
  ]);
}

export async function buildMacosWorkspaceShellProfile(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv,
  sandboxTemp: string,
  writableWorkspace = true,
  executable = "/bin/bash",
  allowChildProcesses = true,
  codeCheck = false,
) {
  const policyPaths = await workspacePolicyPaths(workspaceRoot);
  const storeCaches = writableWorkspace ? await packageStoreCacheCarveouts(policyPaths.nodeModulesStores) : [];
  const writableData = writableWorkspace
    ? await writableDataFolders(policyPaths.dataDir, policyPaths.writableDataDirs)
    : [];
  const readable = macosReadRoots(workspaceRoot, env, sandboxTemp, codeCheck)
    .map((path) => `    (subpath ${sandboxLiteral(path)})`)
    .join("\n");
  const forbiddenPaths = policyPaths.forbidden.map((path) => `    (subpath ${sandboxLiteral(path)})`).join("\n");
  const sensitiveWrites = policyPaths.sensitive.map((path) => `    (subpath ${sandboxLiteral(path)})`).join("\n");
  // Forbidden paths (.git, .env, the key file) are closed to writes as well as reads: a write-only open, a rename or
  // a delete gets past a read rule alone. The workspace and the folders holding them are pinned, and the names are
  // matched too, so a .git, .env or key file that does not exist yet cannot be created. Seatbelt regexes have no
  // case-insensitive flag, so each letter matches both cases, as the volume does. These rules come last, so no allow
  // reopens them.
  const root = `^${escapeRegExp(policyPaths.workspaceRoot)}/(.*/)?`;
  const anyCase = (name: string) => escapeRegExp(name).replace(/[a-z]/gu, (c) => `[${c}${c.toUpperCase()}]`);
  const forbiddenNames = `${root}(${anyCase(".git")}(/|$)|${anyCase(".env")}(\\.[^/]*)?$|${anyCase(".encryption-key")}$)`;
  const envTemplates = `${root}${anyCase(".env.")}(${anyCase("example")}|${anyCase("sample")}|${anyCase("template")})$`;
  const forbiddenRule = forbiddenPaths ? `(deny file-read* file-write*\n${forbiddenPaths})` : "";
  const forbiddenWriteRule = `(deny file-write*\n${[
    ...policyPaths.forbiddenHolders.map((path) => `    (literal ${sandboxLiteral(path)})`),
    `    (require-all (regex ${JSON.stringify(forbiddenNames)}) (require-not (regex ${JSON.stringify(envTemplates)})))`,
  ].join("\n")})`;
  const sensitiveWriteRule = writableWorkspace && sensitiveWrites ? `(deny file-write*\n${sensitiveWrites})` : "";
  const storeWrites = policyPaths.packageStores.map((path) => `    (subpath ${sandboxLiteral(path)})`).join("\n");
  const storeWriteRule = writableWorkspace && storeWrites ? `(deny file-write*\n${storeWrites})` : "";
  // The data dir is read-only, folders made in it later included, and the folders holding it and saved data are
  // pinned. Seatbelt's last matching rule wins, so the folders she adds files to are opened again below it, beneath
  // their real paths only: the folders themselves cannot be moved or swapped for a link.
  const appDataWrites = [
    ...(policyPaths.dataDir ? [`    (subpath ${sandboxLiteral(policyPaths.dataDir)})`] : []),
    ...policyPaths.appDataHolders.map((path) => `    (literal ${sandboxLiteral(path)})`),
  ];
  const appDataWriteRule =
    writableWorkspace && appDataWrites.length ? `(deny file-write*\n${appDataWrites.join("\n")})` : "";
  const writableDataRule = writableData.length
    ? `(allow file-write*\n${writableData.map((path) => `    (regex ${JSON.stringify(`^${escapeRegExp(path)}/`)})`).join("\n")})`
    : "";
  // Saved data can sit outside the data dir, so it keeps its own deny, after every allow.
  const storageWriteRule =
    writableWorkspace && policyPaths.storageDir
      ? `(deny file-write*\n    (subpath ${sandboxLiteral(policyPaths.storageDir)}))`
      : "";
  const storeCacheAllows = storeCaches.map((path) => `    (subpath ${sandboxLiteral(path)})`).join("\n");
  // Placed AFTER the store deny: seatbelt's last matching rule wins, so the
  // cache subpaths stay writable inside the otherwise read-only store. A store
  // in the read-only part of the data dir gets no cache (workspacePolicyPaths).
  const storeCacheRule = writableWorkspace && storeCacheAllows ? `(allow file-write*\n${storeCacheAllows})` : "";
  // #6984: build output stays read-only. The pattern also covers folders that do not exist yet, new packages
  // and dist-* builds; seatbelt matched DIST to dist on a case-insensitive volume when this was tested.
  const buildOutputPattern = `^${escapeRegExp(policyPaths.packagesDir)}/[^/]+/dist(-[^/]*)?(/|$)`;
  const buildOutputRule =
    writableWorkspace && !codeCheck
      ? `(deny file-write*\n    (regex ${JSON.stringify(buildOutputPattern)})\n${[
          ...policyPaths.buildOutputs.map((path) => `    (subpath ${sandboxLiteral(path)})`),
          ...policyPaths.buildOutputHolders.map((path) => `    (literal ${sandboxLiteral(path)})`),
        ].join("\n")})`
      : "";
  const workspaceWriteRule = writableWorkspace ? `    (subpath ${sandboxLiteral(workspaceRoot)})\n` : "";
  // No symbolic links, anywhere. Seatbelt cannot end a process that leaves the process group with setsid, so one can
  // outlive the command, and Mari's file tools, the server's own readers and the post-run checks would then follow a
  // link it swaps in between a check and the write or read after it, into the data dir, a secret or outside the
  // workspace. Under bubblewrap the PID namespace ends every process with the command, and her file tools never run
  // beside a command, so Linux keeps links.
  const symlinkRule = "(deny file-write-create (vnode-type SYMLINK))";
  // Signalling is kept to processes of this same sandbox: a command may stop the children it started, but may not
  // reach a process running outside the sandbox. Stop still ends the run from the server process (see
  // killSandboxedProcessTree), which is outside the sandbox and unaffected by this rule.
  const processRules = allowChildProcesses
    ? `(allow process*)\n(allow signal (target same-sandbox))`
    : `(allow process-exec (literal ${sandboxLiteral(executable)}))\n(allow process-info* (target self))\n(allow signal (target self))`;
  return `(version 1)
(deny default)
${processRules}
(allow sysctl-read)
${MACOS_SANDBOX_MACH_SERVICES}
(allow ipc-posix*)
(allow file-read-metadata)
(allow file-read*
    (literal "/")
${readable})
(allow file-write*
${workspaceWriteRule}
    (subpath ${sandboxLiteral(sandboxTemp)})
    (literal "/dev/null")
    (literal "/dev/tty"))
${appDataWriteRule}
${writableDataRule}
${sensitiveWriteRule}
${storeWriteRule}
${storeCacheRule}
${storageWriteRule}
${buildOutputRule}
${forbiddenRule}
${forbiddenWriteRule}
${symlinkRule}
(deny network*)
`;
}

// These paths are built from real paths, so one whose real path differs has a link on the way.
function isRealFolder(path: string) {
  try {
    return realpathSync(path) === path && statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/**
 * The folders she adds files to are opened again inside the read-only data dir. A mount and a Seatbelt rule both need
 * a real folder there, so a missing one is made first, one part at a time so that no part is made through a link. The
 * app makes these folders when it needs them anyway. One that is a link, or sits behind one, stays read-only.
 */
async function writableDataFolders(dataDir: string | null, folders: string[]) {
  if (!dataDir) return [];
  const mounts: string[] = [];
  for (const folder of folders) {
    let dir = dataDir;
    for (const part of relative(dataDir, folder).split(sep)) {
      dir = join(dir, part);
      await mkdir(dir).catch(() => undefined);
      if (!(await lstat(dir).catch(() => null))?.isDirectory()) break;
    }
    if (isRealFolder(folder)) mounts.push(folder);
    else
      logger.warn("[mari] %s is not a real folder in the data dir, so Professor Mari's shell cannot write it", folder);
  }
  return mounts;
}

function linuxReadRoots(workspaceRoot: string, env: NodeJS.ProcessEnv, codeCheck: boolean) {
  const pathRoots = (env.PATH ?? "").split(delimiter).filter(Boolean);
  // Preserve paths such as /bin and /lib even when the host exposes them as
  // symlinks into /usr. Bubblewrap starts with an empty root, so canonicalizing
  // those mount destinations would remove the aliases expected by shells and
  // ELF interpreters inside the sandbox.
  const systemRoots = ["/usr", "/bin", "/sbin", "/lib", "/lib64", "/etc", "/nix/store"];
  // A PATH folder inside one of those is already mounted with it. Mounting it again can fail: bubblewrap builds the
  // mount point inside the new root, and a symlink on the way (such as /usr/local/go -> /usr/local/go1.24) points at
  // a path that does not exist there yet, so the sandbox would not start at all.
  const insideSystemRoot = (path: string) =>
    systemRoots.some((root) => resolve(path) === root || resolve(path).startsWith(`${root}/`));
  // A PATH folder under a system root can still lead outside them (/usr/local/go -> /opt/go). Its target is mounted
  // at its real path, which has no link on the way, so the link inside the mounted system root resolves again.
  const pathMount = (path: string) => {
    if (!insideSystemRoot(path)) return path;
    try {
      const real = realpathSync(path);
      return insideSystemRoot(real) ? undefined : real;
    } catch {
      return undefined;
    }
  };
  return uniqueExistingMountPaths([
    ...systemRoots,
    ...nodeReadRoots(),
    workspaceRoot,
    ...pathRoots.map(pathMount),
    ...(codeCheck ? pnpmReadRoots(env) : []),
  ]);
}

export async function linuxBubblewrapArgs(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv,
  sandboxTemp: string,
  executable: string,
  commandArgs: string[],
  writableWorkspace: boolean,
  codeCheck = false,
) {
  const policyPaths = await workspacePolicyPaths(workspaceRoot);
  const args = [
    "--die-with-parent",
    "--new-session",
    "--unshare-all",
    "--proc",
    "/proc",
    "--dev",
    "/dev",
    "--tmpfs",
    "/tmp",
  ];
  for (const root of linuxReadRoots(workspaceRoot, env, codeCheck)) {
    if (root === workspaceRoot) continue;
    args.push("--ro-bind", root, root);
  }
  args.push(writableWorkspace ? "--bind" : "--ro-bind", workspaceRoot, workspaceRoot);
  // Made first, so a missing folder she adds files to, and the folder holding it, exist for their mounts below.
  const writableData = writableWorkspace
    ? await writableDataFolders(policyPaths.dataDir, policyPaths.writableDataDirs)
    : [];
  // #6984: binding the folders that hold build output onto themselves makes them mount points, which cannot be
  // renamed, so a command cannot move a package away and build a new dist in its place. The folders holding the data
  // dir and saved data are pinned the same way. They come before every other bind inside the workspace, shallowest
  // first, because a bind hides the ones already made beneath it. The read-only data dir and the folders she adds files
  // to come next, so the read-only binds below still hold a package file or store inside one of those folders.
  if (writableWorkspace) {
    const holders = [...new Set([...policyPaths.buildOutputHolders, ...policyPaths.appDataHolders])];
    for (const holder of holders.filter(isRealFolder).sort((a, b) => a.length - b.length)) {
      args.push("--bind", holder, holder);
    }
    if (policyPaths.dataDir) args.push("--ro-bind", policyPaths.dataDir, policyPaths.dataDir);
    for (const folder of writableData) args.push("--bind", folder, folder);
  }
  args.push("--bind", sandboxTemp, sandboxTemp);
  for (const path of policyPaths.sensitive) {
    args.push("--ro-bind", path, path);
  }
  if (writableWorkspace) {
    for (const store of policyPaths.packageStores) {
      args.push("--ro-bind", store, store);
    }
    // Later mounts stack over earlier ones: the cache dirs come back
    // writable inside the read-only store.
    for (const cache of await packageStoreCacheCarveouts(policyPaths.nodeModulesStores)) {
      args.push("--bind", cache, cache);
    }
    // #6984: build output stays read-only. A mount needs an existing folder, so a dist a command creates in a
    // package that has none yet is not covered here; the pre-run shell check refuses the usual ways to create one.
    if (!codeCheck) for (const output of policyPaths.buildOutputs) args.push("--ro-bind", output, output);
    if (policyPaths.storageDir) args.push("--ro-bind", policyPaths.storageDir, policyPaths.storageDir);
  }
  // ponytail: a mount needs an existing path, so a forbidden name a command creates where none existed has no rule
  // here (Seatbelt matches the names). The root .git and .env, which host git and the .env loader read, are
  // quarantined after the run (quarantineNewRootSecrets); until the command ends they sit on the host, and deeper
  // ones stay. Upgrade path: mount placeholders over a missing root .git and .env for the run, and remove the empty
  // mount points bubblewrap leaves on the host afterwards.
  for (const path of policyPaths.forbidden) {
    if ((await lstat(path)).isDirectory()) args.push("--tmpfs", path);
    else args.push("--ro-bind", "/dev/null", path);
  }
  args.push("--chdir", workspaceRoot);
  args.push(executable, ...commandArgs);
  return args;
}

export async function spawnWorkspaceSandboxedProcess(
  input: SpawnWorkspaceProcessInput,
): Promise<WorkspaceSandboxedShell> {
  const status = getWorkspaceShellSandboxStatus();
  if (!status.available) {
    throw new Error(`${status.reason}`);
  }

  // #5892: canonicalize BEFORE any rules are derived. The store/sensitive
  // ro-binds go through realpath (uniqueExistingPaths), so a symlink
  // component in the workspace path would otherwise put the writable
  // workspace bind and the read-only binds on two different mount points -
  // and every deny would silently fail open on Linux.
  const resolvedRoot = resolve(input.workspaceRoot);
  const workspaceRoot = existsSync(resolvedRoot) ? realpathSync(resolvedRoot) : resolvedRoot;
  const writableWorkspace = input.writableWorkspace !== false;
  const allowChildProcesses = input.allowChildProcesses !== false;
  const codeCheck = input.codeCheck === true;
  const sandboxTemp = await mkdtemp(join(tmpdir(), "marinara-mari-shell-"));
  const safeEnv = sanitizeWorkspaceShellEnv(input.env);
  const pnpmHome = codeCheck ? pnpmHomeDir(input.env) : null;
  const commit = codeCheck ? input.env.MARINARA_GIT_COMMIT || (await workspaceHeadCommit(workspaceRoot)) : null;
  let child: ChildProcess;
  let standIn: { folder: string; record: string } | null = null;
  // The node launcher is written into sandboxTemp, so it is created under the same rollback that removes the folder:
  // a failed write would otherwise leave the folder behind.
  try {
    const electron = electronProgram();
    // Last on PATH, so a Node the computer has stays the one she gets, as on plain Node, and pnpm check runs on it.
    const launcher = electron && allowChildProcesses ? await writeNodeLauncher(electron, sandboxTemp) : null;
    // First on PATH, before the folder that holds the real `mari`.
    standIn = input.mariStandIn ? await writeMariStandIn(sandboxTemp) : null;
    const env: NodeJS.ProcessEnv = {
      ...safeEnv,
      ...(launcher || standIn
        ? { PATH: [standIn?.folder, safeEnv.PATH, launcher].filter(Boolean).join(delimiter) }
        : {}),
      ...electron?.env,
      HOME: workspaceRoot,
      TMPDIR: sandboxTemp,
      TMP: sandboxTemp,
      TEMP: sandboxTemp,
      XDG_CACHE_HOME: sandboxTemp,
      XDG_CONFIG_HOME: sandboxTemp,
      XDG_DATA_HOME: sandboxTemp,
      ...(pnpmHome && existsSync(pnpmHome) ? { PNPM_HOME: pnpmHome } : {}),
      ...(commit ? { MARINARA_GIT_COMMIT: commit } : {}),
    };
    if (status.backend === "macos-seatbelt") {
      child = spawn(
        MACOS_SANDBOX_EXEC,
        [
          "-p",
          await buildMacosWorkspaceShellProfile(
            workspaceRoot,
            env,
            sandboxTemp,
            writableWorkspace,
            input.executable,
            allowChildProcesses,
            codeCheck,
          ),
          input.executable,
          ...input.args,
        ],
        { cwd: workspaceRoot, env, windowsHide: true, detached: true, stdio: ["pipe", "pipe", "pipe"] },
      );
    } else {
      child = spawn(
        getBubblewrapRuntimeStatus().executable!,
        await linuxBubblewrapArgs(
          workspaceRoot,
          env,
          sandboxTemp,
          input.executable,
          input.args,
          writableWorkspace,
          codeCheck,
        ),
        { cwd: workspaceRoot, env, windowsHide: true, detached: true, stdio: ["pipe", "pipe", "pipe"] },
      );
    }
  } catch (error) {
    await rm(sandboxTemp, { recursive: true, force: true });
    throw error;
  }

  const { pid } = child;
  const seatbelt = status.backend === "macos-seatbelt";
  // bubblewrap's --die-with-parent does this on Linux.
  const stopGuard = seatbelt
    ? endWithServer(child, "[mari] This command or data transform would outlive a crash of the server", {
        group: true,
      })
    : undefined;
  // Nothing can join a group that has ended, and its number can go to a new process. The clean-up can come minutes
  // later, when a process outside the group holds the command's output open, so it must not signal that number then.
  let groupLeft = true;
  child.once("exit", () => (groupLeft = pid !== undefined && groupRuns(pid)));
  let cleaned = false;
  let mariCalled = false;
  return {
    backend: status.backend,
    child,
    mariCalled: () => mariCalled,
    cleanup: async () => {
      if (cleaned) return;
      cleaned = true;
      // A job the command started in the background, and left without its output, would outlive it on macOS and
      // keep changing the workspace after the post-run checks. The command is done, so its process group goes too, as
      // bubblewrap's PID namespace ends everything on Linux. The guard goes last: it covers a server that is killed
      // while the group is being ended.
      if (!seatbelt) killSandboxedProcessTree(child, "SIGKILL");
      else if (pid !== undefined && groupLeft && !(await endGroup(pid))) {
        logger.warn("[mari] Could not end every process of a finished command or data transform (group %d)", pid);
      }
      stopGuard?.();
      // Nothing of the line runs any more, so a call from a job in its background counts too.
      mariCalled = standIn !== null && (await pathPresent(standIn.record));
      // A command can leave a folder that cannot be deleted. No caller handles a rejection here, and an unhandled one
      // ends the server, so what is left of the folder stays and the log says so.
      await rm(sandboxTemp, { recursive: true, force: true }).catch((err: unknown) =>
        logger.warn(err, "[mari] Could not delete a sandbox's temporary folder"),
      );
    },
  };
}

/**
 * #5892: signal the sandboxed process GROUP (the spawn is detached, so the child leads its own group), taking
 * backgrounded grandchildren with it: Seatbelt has no equivalent of bubblewrap's PID namespace, which ends them on
 * Linux. When the server itself is killed or crashes, nothing here runs. endWithServer then ends the same group on
 * macOS (#11484), and --die-with-parent ends the command on Linux.
 *
 * This sends one signal, so that Stop and the time limits can start with SIGTERM. On macOS one signal to a group misses
 * a process that is being forked at that moment. Every run ends in cleanup(), which repeats SIGKILL there until nothing
 * of the group runs (#11491). One gap is left there: neither that nor endWithServer reaches a process that leaves the
 * group.
 */
export function killSandboxedProcessTree(child: Pick<ChildProcess, "pid" | "kill">, signal: NodeJS.Signals): void {
  if (typeof child.pid === "number" && process.platform !== "win32") {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch {
      /* group gone or not a leader - fall through to the direct child */
    }
  }
  child.kill(signal);
}

export async function spawnWorkspaceSandboxedShell(input: SpawnWorkspaceShellInput): Promise<WorkspaceSandboxedShell> {
  try {
    const sandboxed = await spawnWorkspaceSandboxedProcess({
      executable: "/bin/bash",
      args: ["--noprofile", "--norc", "-c", input.command],
      workspaceRoot: input.workspaceRoot,
      env: input.env,
      codeCheck: input.codeCheck,
      // `mari code check` is a lone `mari` command that runs `pnpm check` here, so it keeps the PATH it had.
      mariStandIn: !input.codeCheck,
    });
    sandboxed.child.stdin?.end();
    return sandboxed;
  } catch (error) {
    throw new Error(workspaceShellRefusal(error instanceof Error ? error.message : String(error)));
  }
}

export function workspaceShellRefusal(reason: string) {
  return `${reason} Use Professor Mari's structured read, grep, find, ls, edit, write, copy, move, remove, and app_data tools instead.`;
}
