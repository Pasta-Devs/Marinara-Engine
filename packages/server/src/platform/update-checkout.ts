// The git checkout and pnpm work of an in-app update: which channel the checkout follows, fetching and moving it to
// the update target with its local changes kept, the storage-format guard, and installing and building with the
// pinned pnpm. services/updates/update-check.ts reports what can be applied; routes/updates.routes.ts applies it.
import { APP_VERSION } from "@marinara-engine/shared";
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { logger } from "../lib/logger.js";
import { getBuildCommit } from "../config/build-info.js";
import { getFileStorageDir, getMonorepoRoot, isDockerRuntime, isPackagedDesktopApp } from "../config/runtime-config.js";
import { getHostCapabilities } from "./host.js";
import type { Launcher } from "./launcher.js";
import {
  BUILT_IN_UPDATE_CHANNELS,
  RELEASE_CHANNELS_FILE,
  RELEASE_CHANNELS_URL,
  UPDATE_REMOTE,
  parseReleaseChannelsText,
  updateChannelInfo,
  type ParsedReleaseChannels,
  type UpdateChannelInfo,
} from "../services/updates/release-channels.js";

const execFileAsync = promisify(execFile);

export { UPDATE_REMOTE };
/** A channel's id from release-channels.json (services/updates/release-channels.ts): "stable", "staging" or another. */
export type UpdateChannel = string;
export type { UpdateChannelInfo };
/** The two channels every install has, whatever the list says. */
export const UPDATE_CHANNELS = BUILT_IN_UPDATE_CHANNELS;

let listedChannels: UpdateChannelInfo[] | null = null;
/** Whether the channels came from a list that could be read, not only the two built in. */
let listedChannelsRead = false;
let listedChannelsFetchedAt = 0;
const LISTED_CHANNELS_TTL_MS = 15 * 60_000;

function useChannelList(parsed: ParsedReleaseChannels, source: string): UpdateChannelInfo[] {
  if (parsed.problems.length > 0) {
    logger.warn("[Update] Parts of %s were left out: %s", source, parsed.problems.join("; "));
  }
  listedChannels = parsed.channels.map(updateChannelInfo);
  listedChannelsRead = !parsed.unreadable;
  return listedChannels;
}

/**
 * The channels this install offers, without asking GitHub: the last list read from GitHub, else the install's own
 * release-channels.json (a checkout's, or the copy the desktop app carries), else Latest Stable and Staging.
 */
export function getUpdateChannels(): UpdateChannelInfo[] {
  if (listedChannels) return listedChannels;
  const file = resolve(getMonorepoRoot(), RELEASE_CHANNELS_FILE);
  try {
    return useChannelList(parseReleaseChannelsText(readFileSync(file, "utf8"), APP_VERSION), file);
  } catch {
    listedChannels = [UPDATE_CHANNELS.stable, UPDATE_CHANNELS.staging];
    listedChannelsRead = false;
    return listedChannels;
  }
}

/**
 * Reads the list from the staging branch on GitHub, at most once in 15 minutes. Only an update check asks, which a
 * person starts. A failed read keeps the list this install had.
 */
export async function refreshUpdateChannels(now = Date.now()): Promise<UpdateChannelInfo[]> {
  if (now - listedChannelsFetchedAt < LISTED_CHANNELS_TTL_MS && listedChannels) return listedChannels;
  listedChannelsFetchedAt = now;
  try {
    const response = await fetch(RELEASE_CHANNELS_URL, {
      headers: { Accept: "application/json", "User-Agent": `Marinara-Engine/${APP_VERSION}` },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    const parsed = parseReleaseChannelsText(await response.text(), APP_VERSION);
    // A list that cannot be read drops no channel: one that a checkout follows would look removed.
    if (parsed.unreadable) throw new Error(parsed.problems.join("; "));
    return useChannelList(parsed, RELEASE_CHANNELS_URL);
  } catch (err) {
    logger.warn(err, "[Update] Could not read the list of release channels from GitHub; keeping this install's list");
    return getUpdateChannels();
  }
}

/** The listed channel with this id, or null. */
export function findUpdateChannel(id: unknown): UpdateChannelInfo | null {
  if (typeof id !== "string") return null;
  return getUpdateChannels().find((channel) => channel.id === id) ?? null;
}

export const DEFAULT_PNPM_DESCRIPTOR =
  "12.15.0+sha512.b3951d6d6ff4a9f13dc7cf56cd28d2b8eb37dbcc9c68e52e1e1191873ea9f82a017287ab50baadc5ccc494f036c67c0e47eb13608c2fa36f47711b61ea128e61";
const DEFAULT_PNPM_VERSION = DEFAULT_PNPM_DESCRIPTOR.slice(0, DEFAULT_PNPM_DESCRIPTOR.indexOf("+"));
const PNPM_NONINTERACTIVE_ARGS = ["--config.trustPolicy=off", "--config.confirmModulesPurge=false"];
// A forced reinstall is verbose; the execFile default (1 MiB) can abort an
// otherwise healthy install with a maxBuffer error.
const PNPM_OUTPUT_MAX_BUFFER = 32 * 1024 * 1024;
// Termux on Android runs on slow flash storage without prebuilt-binary
// caches, so channel switches (full dependency purge + reinstall) routinely
// need far longer than desktop installs.
const UPDATE_STEP_TIMEOUT_MULTIPLIER = process.platform === "android" ? 4 : 1;
function updateStepTimeout(baseMs: number): number {
  return baseMs * UPDATE_STEP_TIMEOUT_MULTIPLIER;
}

/** "desktop-app" is the installed desktop app, whose shell looks for new versions and installs them (desktop/updates.mjs). */
export type InstallType = "git" | "docker" | "standalone" | "desktop-app";

/** A git checkout the in-app updater may fetch, move and rebuild. Never the packaged desktop app (platform/host.ts). */
export function isGitInstall(): boolean {
  if (!getHostCapabilities().sourceCheckout) return false;
  const monorepoRoot = getMonorepoRoot();
  return existsSync(resolve(monorepoRoot, ".git"));
}

export function getInstallType(gitInstall: boolean): InstallType {
  if (gitInstall) return "git";
  if (isPackagedDesktopApp()) return "desktop-app";
  if (isDockerRuntime() || existsSync("/.dockerenv")) return "docker";
  return "standalone";
}

async function gitCommandSucceeds(root: string, args: string[]): Promise<boolean> {
  try {
    await execFileAsync("git", args, { cwd: root, timeout: 5_000 });
    return true;
  } catch {
    return false;
  }
}

async function isDetachedStagingCheckout(root: string): Promise<boolean> {
  const isOnStagingHistory = await gitCommandSucceeds(root, [
    "merge-base",
    "--is-ancestor",
    "HEAD",
    UPDATE_CHANNELS.staging.targetRef,
  ]);
  if (!isOnStagingHistory) return false;
  const isOnStableHistory = await gitCommandSucceeds(root, [
    "merge-base",
    "--is-ancestor",
    "HEAD",
    UPDATE_CHANNELS.stable.targetRef,
  ]);
  return !isOnStableHistory;
}

/** Where a checkout keeps the listed branch it followed: its own git config, which no update or clone carries over. */
const FOLLOWED_BRANCH_KEY = "marinara.followedBranch";

/**
 * Whether the checkout is on a branch that release-channels.json listed once and no longer lists. Each look at a checkout
 * on a listed channel other than the built-in ones remembers that branch, so a checkout that a de-listing leaves behind
 * is told apart from a development branch: it may move to a listed channel, and the page says why it should.
 */
const gitConfig = (root: string, args: string[]) =>
  execFileAsync("git", ["config", "--local", ...args], { cwd: root, timeout: 5_000 });

/**
 * Remembers the listed branch the checkout is on now, read here so that a branch read before an update moved the checkout
 * is never written. False when the branch could not be read or written: then the list this install has is kept, so a
 * newer list that drops the branch does not turn it into a development branch.
 */
export async function rememberFollowedBranch(root: string): Promise<boolean> {
  const branch = await getCurrentBranch(root).catch(() => undefined);
  if (branch === undefined) return false;
  if (!branch || branch === "main" || branch === "master" || branch === "staging") return true;
  if (!getUpdateChannels().some((channel) => channel.branch === branch)) return true;
  try {
    const { stdout } = await gitConfig(root, ["--get", FOLLOWED_BRANCH_KEY]).catch(() => ({ stdout: "" }));
    if (stdout.trim() !== branch) await gitConfig(root, [FOLLOWED_BRANCH_KEY, branch]);
    return true;
  } catch {
    return false;
  }
}

export async function isDelistedCheckout(root: string, branch: string | null | undefined): Promise<boolean> {
  if (!branch || branch === "main" || branch === "master" || branch === "staging") return false;
  const git = (args: string[]) => gitConfig(root, args);
  try {
    if (getUpdateChannels().some((channel) => channel.branch === branch)) return false;
    // Without a list that could be read, nothing says the branch was dropped.
    if (!listedChannelsRead) return false;
    return (await git(["--get", FOLLOWED_BRANCH_KEY])).stdout.trim() === branch;
  } catch {
    // No such key, or no git: a branch that is not listed is a development branch, as before.
    return false;
  }
}

export async function getUpdateChannelForCheckout(root: string, branch: string | null | undefined) {
  const listed = branch ? getUpdateChannels().find((channel) => channel.branch === branch) : undefined;
  if (listed) return listed;
  if (!branch && isGitInstall() && (await isDetachedStagingCheckout(root))) return UPDATE_CHANNELS.staging;
  return UPDATE_CHANNELS.stable;
}

// Only tracked source belongs here, so untracked files are always leftovers.
// Kept narrow on purpose: user data, .env, config, and node_modules must never
// be in range of a clean.
export const STALE_SOURCE_CLEAN_PATHS = ["packages/shared/src", "packages/server/src", "packages/client/src"];

export async function fetchUpdateRef(root: string, channel = UPDATE_CHANNELS.stable) {
  await execFileAsync("git", ["fetch", UPDATE_REMOTE, channel.fetchRef, "--quiet"], {
    cwd: root,
    timeout: 15_000,
  });
}

export async function resolveGitRef(root: string, ref: string, shortLength?: number): Promise<string | null> {
  const args = ["rev-parse"];
  if (shortLength != null) {
    args.push(`--short=${shortLength}`);
  }
  args.push(ref);

  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd: root,
      timeout: 5_000,
    });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

export async function getCurrentBranch(root: string): Promise<string | null> {
  const { stdout } = await execFileAsync("git", ["branch", "--show-current"], {
    cwd: root,
    timeout: 5_000,
  });
  return stdout.trim() || null;
}

// Untracked leftovers in the source trees (e.g. files a failed Windows checkout
// could not delete) break tsc, so drop them after a channel switch. Scoped to
// packages/*/src so user data, config, and node_modules are never touched.
// A locked file can make the clean itself fail; that must not fail the update,
// because the launcher retries this same clean on the next start.
async function cleanStaleSourceFiles(root: string): Promise<void> {
  try {
    await execFileAsync("git", ["clean", "-fdq", "--", ...STALE_SOURCE_CLEAN_PATHS], {
      cwd: root,
      timeout: 30_000,
    });
  } catch (err) {
    logger.warn(err, "[Update] Could not clean stale untracked source files after channel switch");
  }
}

/**
 * Downgrade guard (#4708). Kept in sync with checkTargetStorageFormat in
 * scripts/protect-launcher-data.mjs (the launcher-side twin — the server
 * cannot import that script); the launcher-format-guard regression pins the
 * pairing. A CONFIRMED-absent storage-format.json on the target ref means the
 * build predates the file, i.e. storage format 2; any other git failure
 * (timeout, lock, bad ref) is `verified: false` — treating those as format 2
 * would block a legitimate upgrade with a misleading downgrade message.
 */
export async function checkTargetStorageFormat(
  root: string,
  targetRef: string,
): Promise<{ compatible: boolean; verified: boolean; onDiskFormat: number | null; targetFormat: number | null }> {
  // A crash can leave only manifest.json.bak — the on-disk format must not
  // fall back to "nothing to protect" while a backup still declares it.
  let onDiskFormat: number | null = null;
  for (const name of ["manifest.json", "manifest.json.bak"]) {
    try {
      const manifest = JSON.parse(readFileSync(resolve(getFileStorageDir(), name), "utf8")) as {
        version?: unknown;
      };
      if (typeof manifest?.version === "number") {
        onDiskFormat = manifest.version;
        break;
      }
    } catch {
      /* try the backup */
    }
  }
  if (onDiskFormat === null) return { compatible: true, verified: true, onDiskFormat: null, targetFormat: null };

  // CONFIRMED-absent on the target ref -> that build predates the file -> 2.
  // Any git failure (bad ref, timeout, unreadable object) is verified: false
  // instead — misreading it as format 2 would report a false downgrade
  // block. ls-tree distinguishes all three cases in one call: a bad ref
  // throws, a verified ref lists the path when present and prints nothing
  // when absent — git show's own error text cannot tell those apart.
  let targetFormat: number | null = null;
  let raw: string | null = null;
  try {
    const { stdout: listed } = await execFileAsync(
      "git",
      ["ls-tree", "--name-only", targetRef, "--", "storage-format.json"],
      { cwd: root, timeout: 15_000 },
    );
    if (!listed.trim()) {
      targetFormat = 2;
    } else {
      const { stdout } = await execFileAsync("git", ["show", `${targetRef}:storage-format.json`], {
        cwd: root,
        timeout: 15_000,
      });
      raw = stdout;
    }
  } catch (err) {
    logger.warn(err, "[Update] Could not verify storage-format.json at %s", targetRef);
    return { compatible: false, verified: false, onDiskFormat, targetFormat: null };
  }
  if (raw !== null) {
    try {
      const parsed = JSON.parse(raw) as { storageFormat?: unknown };
      // A malformed committed file stays unverified rather than being misread.
      if (typeof parsed?.storageFormat === "number") targetFormat = parsed.storageFormat;
    } catch (err) {
      logger.warn(err, "[Update] Malformed storage-format.json at %s", targetRef);
    }
  }
  if (targetFormat === null) return { compatible: false, verified: false, onDiskFormat, targetFormat: null };
  return { compatible: targetFormat >= onDiskFormat, verified: true, onDiskFormat, targetFormat };
}

/**
 * Whether the Engine at targetRef can still be started with `launcher` (#11682): false when that commit has no such
 * file or its copy carries MARINARA_LAUNCHER_RETIRED, null when git could not say. Kept in sync with the launchers'
 * own guard, targetSupportsLauncher in scripts/protect-launcher-data.mjs; the retired-launcher regression runs both on
 * the same commits.
 */
export async function targetSupportsLauncher(
  root: string,
  targetRef: string,
  launcher: Launcher,
): Promise<boolean | null> {
  const git = async (...args: string[]) => (await execFileAsync("git", args, { cwd: root, timeout: 15_000 })).stdout;
  try {
    if (!(await git("ls-tree", "--name-only", targetRef, "--", launcher)).trim()) return false;
    return !(await git("show", `${targetRef}:${launcher}`)).includes("MARINARA_LAUNCHER_RETIRED");
  } catch (err) {
    logger.warn(err, "[Update] Could not check for %s at %s", launcher, targetRef);
    return null;
  }
}

async function checkoutOrCreateUpdateBranch(
  root: string,
  channel: UpdateChannelInfo,
  targetHead: string,
): Promise<void> {
  const branchRef = `refs/heads/${channel.branch}`;
  const branchExists = await gitCommandSucceeds(root, ["show-ref", "--verify", "--quiet", branchRef]);
  if (branchExists) {
    await execFileAsync("git", ["checkout", channel.branch], {
      cwd: root,
      timeout: 60_000,
    });
    await execFileAsync("git", ["merge", "--ff-only", targetHead], {
      cwd: root,
      timeout: 60_000,
    });
    await cleanStaleSourceFiles(root);
    return;
  }
  await execFileAsync("git", ["checkout", "-b", channel.branch, targetHead], {
    cwd: root,
    timeout: 60_000,
  });
  await cleanStaleSourceFiles(root);
}

type UpdateStash = { oid: string; marker: string };

async function createUpdateStash(root: string): Promise<UpdateStash | null> {
  const { stdout: status } = await execFileAsync("git", ["status", "--short", "--untracked-files=no"], {
    cwd: root,
    timeout: 5_000,
  });
  if (!status.trim()) return null;

  const marker = `auto-stash before update ${crypto.randomUUID()}`;
  await execFileAsync("git", ["stash", "push", "-q", "-m", marker], {
    cwd: root,
    timeout: 10_000,
  });
  try {
    const { stdout } = await execFileAsync("git", ["stash", "list", "--format=%H%x09%gs"], {
      cwd: root,
      timeout: 5_000,
    });
    const matchingEntry = stdout.split(/\r?\n/).find((line) => line.endsWith(marker));
    const oid = matchingEntry?.split("\t", 1)[0] ?? "";
    if (!/^[0-9a-f]+$/i.test(oid)) throw new Error("matching stash reflog entry was not found");
    return { oid, marker };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Git created update stash marker ${marker}, but its immutable recovery commit could not be found: ${message}`,
    );
  }
}

async function restoreUpdateStash(root: string, stash: UpdateStash): Promise<void> {
  const recoveryIdentity = `${stash.oid} (${stash.marker})`;
  try {
    await execFileAsync("git", ["stash", "apply", "-q", stash.oid], { cwd: root, timeout: 10_000 });
  } catch (applyErr) {
    const applyMessage = applyErr instanceof Error ? applyErr.message : String(applyErr);
    try {
      await execFileAsync("git", ["reset", "--hard", "HEAD"], { cwd: root, timeout: 10_000 });
    } catch (resetErr) {
      const resetMessage = resetErr instanceof Error ? resetErr.message : String(resetErr);
      throw new Error(
        `Could not restore local changes from ${recoveryIdentity}: ${applyMessage}. The stash was preserved, but checkout cleanup also failed: ${resetMessage}`,
      );
    }
    throw new Error(
      `Could not restore local changes from ${recoveryIdentity}: ${applyMessage}. The stash was preserved and the checkout was cleaned.`,
    );
  }

  try {
    const { stdout } = await execFileAsync("git", ["stash", "list", "--format=%H%x09%gd%x09%gs"], {
      cwd: root,
      timeout: 5_000,
    });
    let matchingRef: string | undefined;
    for (const line of stdout.split(/\r?\n/)) {
      const [oid, ref, subject] = line.split("\t", 3);
      if (oid === stash.oid && /^stash@\{\d+\}$/.test(ref ?? "") && subject?.includes(stash.marker)) {
        matchingRef = ref;
        break;
      }
    }
    if (!matchingRef) {
      throw new Error("matching stash reflog entry was not found");
    }
    await execFileAsync("git", ["stash", "drop", "-q", matchingRef], { cwd: root, timeout: 5_000 });
  } catch (err) {
    logger.warn(err, "[Update] Restored local changes but could not drop update stash %s", recoveryIdentity);
  }
}

async function restoreOriginalCheckout(root: string, currentBranch: string | null, oldHead: string): Promise<void> {
  if (currentBranch) {
    await execFileAsync("git", ["checkout", currentBranch], { cwd: root, timeout: 60_000 });
    await execFileAsync("git", ["reset", "--hard", oldHead], { cwd: root, timeout: 60_000 });
  } else {
    await execFileAsync("git", ["checkout", "--detach", oldHead], { cwd: root, timeout: 60_000 });
  }

  const restoredHead = await resolveGitRef(root, "HEAD");
  if (restoredHead !== oldHead) {
    throw new Error(`Could not restore the original checkout at ${oldHead}; HEAD is ${restoredHead ?? "unreadable"}.`);
  }
}

/** Check how many commits behind the selected update channel the local HEAD is. Returns 0 if up to date, null on error. */
export async function getCommitsBehind(channel = UPDATE_CHANNELS.stable): Promise<number | null> {
  if (!isGitInstall()) return null;
  const root = getMonorepoRoot();
  try {
    // Fetch the tracked auto-update target (no checkout).
    await fetchUpdateRef(root, channel);
    const { stdout } = await execFileAsync("git", ["rev-list", "--count", `HEAD..${channel.targetRef}`], {
      cwd: root,
      timeout: 5_000,
    });
    return parseInt(stdout.trim(), 10) || 0;
  } catch {
    return null;
  }
}

export function getPinnedPnpmDescriptor(root: string): string {
  try {
    const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf-8")) as {
      packageManager?: string;
    };
    const descriptor = pkg.packageManager?.replace(/^pnpm@/u, "");
    return descriptor || DEFAULT_PNPM_DESCRIPTOR;
  } catch {
    return DEFAULT_PNPM_DESCRIPTOR;
  }
}

export function getPinnedPnpmVersion(root: string): string {
  return getPinnedPnpmDescriptor(root).split("+")[0] || DEFAULT_PNPM_VERSION;
}

type PnpmRunner = {
  command: string;
  prefixArgs: string[];
};

function commandInvocation(command: string, args: string[]) {
  if (process.platform !== "win32") {
    return { command, args };
  }

  const commandLine = [command, ...args]
    .map((part) => {
      if (!/^[A-Za-z0-9@._/:=+-]+$/u.test(part)) {
        throw new Error(`Unsupported character in update command argument: ${part}`);
      }
      return part;
    })
    .join(" ");
  return {
    command: process.env.ComSpec ?? "cmd.exe",
    args: ["/d", "/s", "/c", commandLine],
  };
}

async function resolvePinnedPnpmRunner(root: string): Promise<PnpmRunner> {
  const pnpmDescriptor = getPinnedPnpmDescriptor(root);
  const pnpmVersion = getPinnedPnpmVersion(root);

  try {
    const invocation = commandInvocation("corepack", [`pnpm@${pnpmDescriptor}`, "--version"]);
    const { stdout } = await execFileAsync(invocation.command, invocation.args, {
      cwd: root,
      // First run downloads the pinned pnpm; slow devices need extra headroom.
      timeout: updateStepTimeout(20_000),
    });
    if (stdout.trim() === pnpmVersion) {
      return { command: "corepack", prefixArgs: [`pnpm@${pnpmDescriptor}`] };
    }
  } catch {
    // Fall through to an already-installed pnpm. Some older Corepack builds
    // cannot resolve newer pnpm package signatures, but a user's global pnpm
    // may still be perfectly capable of installing this workspace.
  }

  try {
    const invocation = commandInvocation("pnpm", ["--version"]);
    const { stdout } = await execFileAsync(invocation.command, invocation.args, {
      cwd: root,
      timeout: updateStepTimeout(10_000),
    });
    if (stdout.trim() === pnpmVersion) {
      return { command: "pnpm", prefixArgs: [] };
    }
  } catch {
    // Fall through to npx.
  }

  try {
    const invocation = commandInvocation("npx", ["--yes", `pnpm@${pnpmVersion}`, "--version"]);
    const { stdout } = await execFileAsync(invocation.command, invocation.args, {
      cwd: root,
      timeout: updateStepTimeout(60_000),
    });
    if (stdout.trim() === pnpmVersion) {
      return { command: "npx", prefixArgs: ["--yes", `pnpm@${pnpmVersion}`] };
    }
  } catch {
    // Fall through to the user-facing error below.
  }

  throw new Error(
    `Could not start pnpm ${pnpmVersion}. Enable Corepack, install pnpm manually, or run the update manually.`,
  );
}

function describePnpmFailure(err: unknown, args: string[], timeout: number): Error {
  const execError = err as NodeJS.ErrnoException & {
    killed?: boolean;
    signal?: string | null;
    code?: number | string | null;
    stderr?: string;
    stdout?: string;
  };
  const step = `pnpm ${args.join(" ")}`;
  const parts: string[] = [];
  if (execError?.killed || execError?.signal) {
    parts.push(
      `"${step}" was stopped after ${Math.round(timeout / 1000)}s (signal ${execError.signal ?? "unknown"}). Slow devices can need this long for a full reinstall; try again or run the update manually.`,
    );
  } else {
    parts.push(`"${step}" failed${execError?.code != null ? ` with code ${String(execError.code)}` : ""}.`);
  }
  const outputTail = [execError?.stderr, execError?.stdout]
    .filter((value): value is string => Boolean(value))
    .flatMap((value) => value.trim().split(/\r?\n/).slice(-8))
    .join("\n")
    .slice(-600)
    .trim();
  if (outputTail) {
    parts.push(`Output: ${outputTail}`);
  }
  return new Error(parts.join(" "));
}

export async function runPinnedPnpm(
  root: string,
  args: string[],
  baseTimeout: number,
  env: Record<string, string> = {},
) {
  const runner = await resolvePinnedPnpmRunner(root);
  const timeout = updateStepTimeout(baseTimeout);
  const invocation = commandInvocation(runner.command, [...runner.prefixArgs, ...PNPM_NONINTERACTIVE_ARGS, ...args]);
  try {
    await execFileAsync(invocation.command, invocation.args, {
      cwd: root,
      timeout,
      maxBuffer: PNPM_OUTPUT_MAX_BUFFER,
      env: { ...process.env, ...env },
    });
  } catch (err) {
    throw describePnpmFailure(err, args, timeout);
  }
  return { runner, pnpmVersion: getPinnedPnpmVersion(root) };
}

export async function runPinnedBuild(root: string) {
  await runPinnedPnpm(root, ["--filter", "@marinara-engine/shared", "build"], 120_000);
  if (process.platform === "android") {
    await runPinnedPnpm(root, ["--filter", "@marinara-engine/server", "build"], 300_000);
    await runPinnedPnpm(root, ["--filter", "@marinara-engine/client", "build"], 300_000);
    return;
  }
  await runPinnedPnpm(
    root,
    ["--filter", "@marinara-engine/server", "--filter", "@marinara-engine/client", "--parallel", "run", "build"],
    300_000,
  );
}

/**
 * Moves the checkout at `root` to `targetHead` on `channel`, keeping local tracked changes: they are stashed first and
 * put back afterwards. When the move fails, the original checkout and the changes are restored and it throws.
 */
export async function moveCheckoutToUpdateTarget(
  root: string,
  channel: UpdateChannelInfo,
  currentBranch: string | null,
  oldHead: string,
  targetHead: string,
): Promise<void> {
  // Step 0: stash local tracked changes so the update does not fail.
  const updateStash = await createUpdateStash(root);

  // Step 1: move to the latest selected channel commit.
  // Installer-created release checkouts are shallow detached HEADs, so
  // they cannot reliably merge a remote-tracking branch. A detached
  // checkout is expected there; normal main-branch clones still fast-forward.
  const shouldAttachStagingBranch = channel.id !== "stable" && currentBranch !== channel.branch;
  // A checkout left on a branch that the list dropped leaves it for Latest Stable even when it is at the same commit.
  const shouldLeaveBranch =
    channel.id === "stable" && currentBranch !== null && currentBranch !== channel.branch && currentBranch !== "master";
  try {
    if (oldHead !== targetHead || shouldAttachStagingBranch || shouldLeaveBranch) {
      if (currentBranch === channel.branch) {
        await execFileAsync("git", ["merge", "--ff-only", targetHead], {
          cwd: root,
          timeout: 60_000,
        });
      } else if (channel.id !== "stable") {
        await checkoutOrCreateUpdateBranch(root, channel, targetHead);
      } else {
        await execFileAsync("git", ["checkout", "--detach", targetHead], {
          cwd: root,
          timeout: 60_000,
        });
      }
    }

    const newHead = await resolveGitRef(root, "HEAD");
    if (!newHead) {
      throw new Error("Could not read the updated git commit.");
    }
    if (newHead !== targetHead) {
      throw new Error(`Update target mismatch: expected ${channel.targetRef} at ${targetHead}, got ${newHead}.`);
    }
  } catch (movementErr) {
    const branchLabel = currentBranch ? ` branch "${currentBranch}"` : " current checkout";
    const message = movementErr instanceof Error ? movementErr.message : String(movementErr);
    try {
      await restoreOriginalCheckout(root, currentBranch, oldHead);
    } catch (rollbackErr) {
      const rollbackMessage = rollbackErr instanceof Error ? rollbackErr.message : String(rollbackErr);
      throw new Error(
        `Could not update the${branchLabel} to ${channel.targetRef}: ${message}. Restoring the original checkout also failed: ${rollbackMessage}`,
      );
    }
    if (updateStash) {
      try {
        await restoreUpdateStash(root, updateStash);
      } catch (restoreErr) {
        const restoreMessage = restoreErr instanceof Error ? restoreErr.message : String(restoreErr);
        throw new Error(
          `Could not update the${branchLabel} to ${channel.targetRef}: ${message}. Recovery also failed: ${restoreMessage}`,
        );
      }
    }
    throw new Error(`Could not update the${branchLabel} to ${channel.targetRef}: ${message}`);
  }

  // Restore stashed changes after successful pull
  if (updateStash) {
    await restoreUpdateStash(root, updateStash);
  }
}

/** Whether the running build is the checkout at `root`: the same commit and package version. An unreadable
 *  package.json counts as the same. */
export async function runningBuildIsCheckout(root: string): Promise<boolean> {
  const currentCommitHash = getBuildCommit();
  const sourceCommit = await resolveGitRef(root, "HEAD", 12);

  // If the commit we're running matches HEAD and version matches, truly up to date
  if (sourceCommit && currentCommitHash && sourceCommit === currentCommitHash) {
    try {
      const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf-8"));
      if ((pkg.version as string) === APP_VERSION) {
        return true;
      }
    } catch {
      return true;
    }
  }
  // Otherwise, source differs from running build — need to rebuild
  return false;
}
