import { beginBackgroundWork } from "../services/background-work.js";
import type { FastifyInstance } from "fastify";
import { logger } from "../lib/logger.js";
import { APP_VERSION } from "@marinara-engine/shared";
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";
import {
  getMonorepoRoot,
  isDockerRuntime,
  isUpdatesApplyEnabled,
  isUpdatesApplyHardDisabled,
  isUpdatesRemoteApplyAllowed,
} from "../config/runtime-config.js";
import { getBuildBranch, getBuildCommit, getBuildLabel } from "../config/build-info.js";
import { getFileStorageDir } from "../config/runtime-config.js";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { isLoopbackRequest } from "../middleware/ip-allowlist.js";
import { UPDATE_CHANNEL_RATE_LIMIT } from "../middleware/rate-limit.js";
import { noteSessionExitKind } from "../platform/session-postmortem.js";
import { armShutdownDeadline } from "../platform/shutdown-deadline.js";
import {
  isChannelCheckoutBranch,
  isGitUpdateApplyAllowed,
  OVERHAUL_BRANCH,
  type UpdateChannelId,
  isUpdateChannelSwitch,
  resolveDockerChannelImageTags,
} from "../services/updates/update-apply-policy.js";

const execFileAsync = promisify(execFile);

const GITHUB_REPO = "Pasta-Devs/Marinara-Engine";
const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO}`;
const GITHUB_API_BASE = `https://api.github.com/repos/${GITHUB_REPO}`;
const GITHUB_TAGS_API = `${GITHUB_API_BASE}/git/matching-refs/tags/v`;
const GITHUB_RELEASE_BY_TAG_API = (tag: string) => `${GITHUB_API_BASE}/releases/tags/${tag}`;
const UPDATE_REMOTE = "origin";
type UpdateChannel = UpdateChannelId;
type UpdateChannelInfo = {
  id: UpdateChannel;
  label: string;
  branch: "main" | "staging" | typeof OVERHAUL_BRANCH;
  targetRef: string;
  fetchRef: string;
  warning?: string;
};
const UPDATE_CHANNELS: Record<UpdateChannel, UpdateChannelInfo> = {
  stable: {
    id: "stable",
    label: "Latest stable",
    branch: "main",
    targetRef: `${UPDATE_REMOTE}/main`,
    fetchRef: `+refs/heads/main:refs/remotes/${UPDATE_REMOTE}/main`,
  },
  staging: {
    id: "staging",
    label: "Staging/UAT",
    branch: "staging",
    targetRef: `${UPDATE_REMOTE}/staging`,
    fetchRef: `+refs/heads/staging:refs/remotes/${UPDATE_REMOTE}/staging`,
    warning: "Staging builds are pre-release tester builds. Back up your app data before applying them.",
  },
  // The UI overhaul playtest branch lives on the official repo, so the same
  // named fetch works for single-branch installer clones.
  overhaul: {
    id: "overhaul",
    label: "ui/kolacheee",
    branch: OVERHAUL_BRANCH,
    targetRef: `${UPDATE_REMOTE}/${OVERHAUL_BRANCH}`,
    fetchRef: `+refs/heads/${OVERHAUL_BRANCH}:refs/remotes/${UPDATE_REMOTE}/${OVERHAUL_BRANCH}`,
    warning:
      "ui/kolacheee is a playtest build that follows staging. Back up your app data first: once it upgrades your data, Latest stable may not be able to read it until the next release.",
  },
};
const DEFAULT_PNPM_DESCRIPTOR =
  "12.15.0+sha512.b3951d6d6ff4a9f13dc7cf56cd28d2b8eb37dbcc9c68e52e1e1191873ea9f82a017287ab50baadc5ccc494f036c67c0e47eb13608c2fa36f47711b61ea128e61";
const DEFAULT_PNPM_VERSION = DEFAULT_PNPM_DESCRIPTOR.slice(0, DEFAULT_PNPM_DESCRIPTOR.indexOf("+"));
const PNPM_NONINTERACTIVE_ARGS = ["--config.trustPolicy=off", "--config.confirmModulesPurge=false"];
/**
 * The dependency install every update runs. `--force` skips pnpm's platform
 * filter, so on Termux it fetched every platform's optional binaries (about
 * 1.7 GB, #7214). Android installs the way start-termux.sh does; since #7179 a
 * plain frozen install also repairs the stale pnpm state `--force` used to heal.
 */
export function getUpdateInstallStep(platform: ServerPlatform): { env: Record<string, string>; args: string[] } {
  return platform === "android-termux"
    ? { env: { SHARP_IGNORE_GLOBAL_LIBVIPS: "1" }, args: ["install", "--frozen-lockfile", "--prefer-offline"] }
    : { env: {}, args: ["install", "--force", "--frozen-lockfile"] };
}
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
const MANUAL_PNPM_COMMAND = `corepack pnpm@${DEFAULT_PNPM_DESCRIPTOR}`;
const DOCKER_IMAGE = "ghcr.io/pasta-devs/marinara-engine";
const MANUAL_GIT_UPDATE_COMMAND = `git fetch origin +refs/heads/main:refs/remotes/origin/main && (git merge --ff-only origin/main || git checkout --detach origin/main) && ${MANUAL_PNPM_COMMAND} --config.trustPolicy=off --config.confirmModulesPurge=false install --force --frozen-lockfile && ${MANUAL_PNPM_COMMAND} --filter @marinara-engine/shared build && ${MANUAL_PNPM_COMMAND} --filter @marinara-engine/server --filter @marinara-engine/client --parallel run build && ${MANUAL_PNPM_COMMAND} start`;
const DOCKER_UPDATE_COMMAND = "docker compose pull && docker compose up -d";
const ANDROID_APK_NOTICE =
  "> [!IMPORTANT]\n" +
  "> **Android APK notice:** The APK is a Termux bootstrap + WebView shell, not a native Android server build. It opens an already-running local Marinara server, and on first launch it can download Termux from F-Droid, hand it to Android's installer, and start Marinara through Termux after Android permission prompts.";

// Cached release info (15-min TTL)
let cachedRelease: {
  latestVersion: string;
  releaseUrl: string;
  releaseNotes: string;
  publishedAt: string;
} | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 15 * 60_000;

// Cached commit-level check (5-min TTL)
const cachedCommitsBehindByChannel = new Map<UpdateChannel, { commitsBehind: number | null; timestamp: number }>();
const COMMIT_CHECK_TTL_MS = 5 * 60_000;
let updateApplyInProgress = false;

type InstallType = "git" | "docker" | "standalone";
type ServerPlatform = "windows" | "macos" | "linux" | "android-termux" | "unknown";
type ClientPlatform = "ios" | "android" | "desktop" | "unknown";
type ApplyUnavailableReason =
  | "disabled"
  | "hard-disabled"
  | "dev-branch"
  | "unsupported-install"
  | "container-install"
  | "storage-format-incompatible"
  | "storage-format-unverified"
  | null;

/** Detect whether this install is a git repo. */
function isGitInstall(): boolean {
  const monorepoRoot = getMonorepoRoot();
  return existsSync(resolve(monorepoRoot, ".git"));
}

function getInstallType(gitInstall: boolean): InstallType {
  if (gitInstall) return "git";
  if (isDockerRuntime() || existsSync("/.dockerenv")) return "docker";
  return "standalone";
}

function getServerPlatform(): ServerPlatform {
  switch (process.platform) {
    case "win32":
      return "windows";
    case "darwin":
      return "macos";
    case "linux":
      return "linux";
    case "android":
      return "android-termux";
    default:
      return "unknown";
  }
}

function getClientPlatform(userAgentHeader: string | string[] | undefined): ClientPlatform {
  const userAgent = Array.isArray(userAgentHeader) ? userAgentHeader.join(" ") : (userAgentHeader ?? "");
  if (!userAgent) return "unknown";
  if (/\b(iPhone|iPad|iPod)\b/i.test(userAgent)) return "ios";
  if (/\bAndroid\b/i.test(userAgent)) return "android";
  return "desktop";
}

function getGitLauncherCommand(platform: ServerPlatform) {
  switch (platform) {
    case "windows":
      return "start.bat";
    case "android-termux":
      return "./start-termux.sh";
    case "macos":
    case "linux":
      return "./start.sh";
    default:
      return MANUAL_GIT_UPDATE_COMMAND;
  }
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

async function getUpdateChannelForCheckout(root: string, branch: string | null | undefined) {
  if (branch === UPDATE_CHANNELS.staging.branch) return UPDATE_CHANNELS.staging;
  if (branch === UPDATE_CHANNELS.overhaul.branch) return UPDATE_CHANNELS.overhaul;
  if (!branch && (await isDetachedStagingCheckout(root))) return UPDATE_CHANNELS.staging;
  return UPDATE_CHANNELS.stable;
}

// Only tracked source belongs here, so untracked files are always leftovers.
// Kept narrow on purpose: user data, .env, config, and node_modules must never
// be in range of a clean.
const STALE_SOURCE_CLEAN_PATHS = ["packages/shared/src", "packages/server/src", "packages/client/src"];

/**
 * The first step of every manual recipe: get the user's terminal into the
 * checkout. Many testers do not know where their install lives (#5645); the
 * server does - it runs from it. `/d` lets cmd cross drive letters.
 */
function getChangeDirectoryCommand(platform: ServerPlatform, repoRoot: string) {
  return platform === "windows" ? `cd /d "${repoRoot}"` : `cd "${repoRoot}"`;
}

export function getManualGitApplyCommand(
  channel = UPDATE_CHANNELS.stable,
  platform: ServerPlatform = "unknown",
  pnpmCommand = MANUAL_PNPM_COMMAND,
  repoRoot: string | null = getMonorepoRoot(),
) {
  // The alternation is parenthesized so its '||' can only capture the
  // show-ref probe: without the outer group, a failed leading cd or fetch
  // would fall through into `git checkout -b` (and everything after it)
  // executed in whatever directory the user happened to be standing in.
  const checkoutCommand =
    channel.id !== "stable"
      ? `(git show-ref --verify --quiet refs/heads/${channel.branch} && (git checkout ${channel.branch} && git merge --ff-only ${channel.targetRef}) || git checkout -b ${channel.branch} ${channel.targetRef})`
      : `(git merge --ff-only ${channel.targetRef} || git checkout --detach ${channel.targetRef})`;
  // Same scoped cleanup cleanStaleSourceFiles performs, so a manual apply (the
  // only path available when UPDATES_APPLY_ENABLED is false) cannot build with
  // stale untracked sources left behind by a failed checkout.
  const cleanCommand = `git clean -fd -- ${STALE_SOURCE_CLEAN_PATHS.join(" ")}`;
  const buildCommand =
    platform === "android-termux"
      ? `${pnpmCommand} --filter @marinara-engine/shared build && ${pnpmCommand} --filter @marinara-engine/server build && ${pnpmCommand} --filter @marinara-engine/client build`
      : `${pnpmCommand} --filter @marinara-engine/shared build && ${pnpmCommand} --filter @marinara-engine/server --filter @marinara-engine/client --parallel run build`;
  const install = getUpdateInstallStep(platform);
  const installEnv = Object.entries(install.env)
    .map(([name, value]) => `${name}=${value} `)
    .join("");
  const applyCommand = `git fetch ${UPDATE_REMOTE} ${channel.fetchRef} && ${checkoutCommand} && ${cleanCommand} && ${installEnv}${pnpmCommand} --config.trustPolicy=off --config.confirmModulesPurge=false ${install.args.join(" ")} && ${buildCommand}`;
  return repoRoot ? `${getChangeDirectoryCommand(platform, repoRoot)} && ${applyCommand}` : applyCommand;
}

function getManualUpdateCommand(installType: InstallType, platform: ServerPlatform, channel = UPDATE_CHANNELS.stable) {
  if (installType === "docker") return channel.id === "overhaul" ? null : DOCKER_UPDATE_COMMAND;
  if (installType === "git" && channel.id !== "stable") {
    return getManualGitApplyCommand(channel, platform);
  }
  if (installType === "git") {
    const launcher = getGitLauncherCommand(platform);
    const repoRoot = getMonorepoRoot();
    return repoRoot ? `${getChangeDirectoryCommand(platform, repoRoot)} && ${launcher}` : launcher;
  }
  return null;
}

export function getManualUpdateHint(
  installType: InstallType,
  platform: ServerPlatform,
  channel = UPDATE_CHANNELS.stable,
) {
  if (installType === "docker") {
    if (channel.id === "overhaul") {
      return "ui/kolacheee has no container image. Docker installs stay on their image; to playtest it, run a git install (Windows, macOS, Linux or Termux) with a separate data folder.";
    }
    if (channel.id === "staging") {
      return `Set the Compose image to ${DOCKER_IMAGE}:staging, then pull it and restart the container. Use a separate data volume for staging.`;
    }
    return `Set the Compose image to the stable tag shown below (or ${DOCKER_IMAGE}:latest), then pull it and restart the container.`;
  }
  const windowsShellNote = (gitBashExtra = "") =>
    platform === "windows"
      ? ` Run it in Command Prompt (cmd) or Git Bash - the default Windows PowerShell rejects '&&' chains (Git Bash users: replace \`cd /d\` with \`cd\`${gitBashExtra}).`
      : "";
  if (installType === "git" && channel.id === "overhaul") {
    return `ui/kolacheee is a playtest branch. Make a profile backup first, then apply from the browser or paste the complete command below - it starts by changing into the install folder.${windowsShellNote()}`;
  }
  if (installType === "git" && channel.id === "staging") {
    return `Staging is a tester branch. Make a profile backup first, then apply from the browser or paste the complete command below - it starts by changing into the install folder.${windowsShellNote()}`;
  }
  if (installType === "git") {
    const launcher = getGitLauncherCommand(platform);
    return `Relaunch Marinara with ${launcher} to let the platform launcher fetch the current checkout's update branch, install dependencies, rebuild, and start the new version. The command below changes into the install folder first.${windowsShellNote(" and run \`./start.bat\` - bash does not resolve a bare batch file from the current folder")}`;
  }
  return "Download the release asset or update the host install manually, then restart Marinara.";
}

async function fetchUpdateRef(root: string, channel = UPDATE_CHANNELS.stable) {
  await execFileAsync("git", ["fetch", UPDATE_REMOTE, channel.fetchRef, "--quiet"], {
    cwd: root,
    timeout: 15_000,
  });
}

async function resolveGitRef(root: string, ref: string, shortLength?: number): Promise<string | null> {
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

async function getCurrentBranch(root: string): Promise<string | null> {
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
async function checkTargetStorageFormat(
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
async function getCommitsBehind(channel = UPDATE_CHANNELS.stable): Promise<number | null> {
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

/** Compare semver strings. Returns true if b > a. */
function isNewerVersion(current: string, latest: string): boolean {
  const parse = (v: string) => v.replace(/^v/, "").split(".").map(Number);
  const a = parse(current);
  const b = parse(latest);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (bv > av) return true;
    if (bv < av) return false;
  }
  return false;
}

export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => v.replace(/^v/, "").split(".").map(Number);
  const left = parse(a);
  const right = parse(b);

  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const lv = left[i] ?? 0;
    const rv = right[i] ?? 0;
    if (lv > rv) return 1;
    if (lv < rv) return -1;
  }

  return 0;
}

function normalizeTag(tag: string) {
  return tag.replace(/^v/, "");
}

function isStableVersionTag(tag: string) {
  return /^v\d+\.\d+\.\d+$/.test(tag.trim());
}

function buildFallbackRelease(tag: string) {
  return {
    latestVersion: normalizeTag(tag),
    releaseUrl: `${GITHUB_REPO_URL}/releases/tag/${tag}`,
    releaseNotes: ANDROID_APK_NOTICE,
    publishedAt: "",
  };
}

function withAndroidApkNotice(notes: string) {
  if (/Android APK notice|not a standalone Marinara Engine app|requires Termux/i.test(notes)) {
    return notes;
  }

  return notes.trim() ? `${ANDROID_APK_NOTICE}\n\n${notes}` : ANDROID_APK_NOTICE;
}

function buildRequestHeaders() {
  return {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": `MarinaraEngine/${APP_VERSION}`,
  };
}

function getPinnedPnpmDescriptor(root: string): string {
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

function getPinnedPnpmVersion(root: string): string {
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

async function runPinnedPnpm(root: string, args: string[], baseTimeout: number, env: Record<string, string> = {}) {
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

async function runPinnedBuild(root: string) {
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

async function resolveLatestReleaseFromGitHub(signal: AbortSignal) {
  const tagsRes = await fetch(GITHUB_TAGS_API, {
    headers: buildRequestHeaders(),
    signal,
  });

  if (!tagsRes.ok) {
    throw new Error(`GitHub tags API returned ${tagsRes.status}`);
  }

  const tagRefs = (await tagsRes.json()) as Array<{ ref?: string }>;
  const latestTag = tagRefs
    .map((entry) => entry.ref?.split("/").pop()?.trim() ?? "")
    .filter(isStableVersionTag)
    .sort(compareVersions)
    .at(-1);

  if (!latestTag) {
    throw new Error("No stable vX.Y.Z tags were found on GitHub");
  }

  const releaseRes = await fetch(GITHUB_RELEASE_BY_TAG_API(latestTag), {
    headers: buildRequestHeaders(),
    signal,
  });

  if (!releaseRes.ok) {
    return buildFallbackRelease(latestTag);
  }

  const release = (await releaseRes.json()) as {
    html_url?: string;
    body?: string;
    published_at?: string;
  };

  return {
    latestVersion: normalizeTag(latestTag),
    releaseUrl: release.html_url ?? `${GITHUB_REPO_URL}/releases/tag/${latestTag}`,
    releaseNotes: withAndroidApkNotice(release.body ?? ""),
    publishedAt: release.published_at ?? "",
  };
}

type ApplyUpdateBody = {
  confirm?: boolean;
  channel?: UpdateChannel;
  currentVersion?: string;
  currentCommit?: string | null;
  targetRef?: string;
  targetCommit?: string;
};

async function resolveUpdateChannel(
  root: string,
  value: unknown,
  currentBranch?: string | null,
): Promise<UpdateChannelInfo> {
  if (value === "staging") return UPDATE_CHANNELS.staging;
  if (value === "stable") return UPDATE_CHANNELS.stable;
  if (value === "overhaul") return UPDATE_CHANNELS.overhaul;
  return getUpdateChannelForCheckout(root, currentBranch);
}

function serializeUpdateChannels() {
  return Object.values(UPDATE_CHANNELS).map((channel) => ({
    id: channel.id,
    label: channel.label,
    branch: channel.branch,
    targetRef: channel.targetRef,
    warning: channel.warning ?? null,
  }));
}

function buildReleasePayload(release: NonNullable<typeof cachedRelease>, channel = UPDATE_CHANNELS.stable) {
  const releaseTag = `v${release.latestVersion}`;
  return {
    ...release,
    releaseTag,
    ...resolveDockerChannelImageTags(DOCKER_IMAGE, release.latestVersion, channel.id),
  };
}

function getApplyAvailability(
  installType: InstallType,
  platform: ServerPlatform,
  channel = UPDATE_CHANNELS.stable,
  localChannelSwitchRequested = false,
  currentBranch: string | null = null,
) {
  const enabled = isUpdatesApplyEnabled();
  if (installType === "docker") {
    return {
      applyAvailable: false,
      updatesApplyEnabled: enabled,
      applyUnavailableReason: "container-install" as ApplyUnavailableReason,
      manualUpdateCommand: getManualUpdateCommand(installType, platform, channel),
      manualUpdateHint: getManualUpdateHint(installType, platform, channel),
    };
  }
  if (installType !== "git") {
    return {
      applyAvailable: false,
      updatesApplyEnabled: enabled,
      applyUnavailableReason: "unsupported-install" as ApplyUnavailableReason,
      manualUpdateCommand: getManualUpdateCommand(installType, platform, channel),
      manualUpdateHint: getManualUpdateHint(installType, platform, channel),
    };
  }
  const hardDisabled = isUpdatesApplyHardDisabled();
  // Same precedence as the apply route (hard-disabled beats dev-branch), so
  // the preview never explains a different refusal than an apply would return.
  if (hardDisabled || !isChannelCheckoutBranch(currentBranch)) {
    return {
      applyAvailable: false,
      updatesApplyEnabled: enabled,
      applyUnavailableReason: (hardDisabled ? "hard-disabled" : "dev-branch") as ApplyUnavailableReason,
      manualUpdateCommand: getManualUpdateCommand(installType, platform, channel),
      manualUpdateHint: getManualUpdateHint(installType, platform, channel),
    };
  }
  if (
    !isGitUpdateApplyAllowed({
      updatesApplyEnabled: enabled,
      localChannelSwitchRequested,
      updatesApplyHardDisabled: hardDisabled,
    })
  ) {
    return {
      applyAvailable: false,
      updatesApplyEnabled: false,
      applyUnavailableReason: (hardDisabled ? "hard-disabled" : "disabled") as ApplyUnavailableReason,
      manualUpdateCommand: getManualUpdateCommand(installType, platform, channel),
      manualUpdateHint: getManualUpdateHint(installType, platform, channel),
    };
  }
  return {
    applyAvailable: true,
    updatesApplyEnabled: enabled,
    applyUnavailableReason: null,
    manualUpdateCommand: null,
    manualUpdateHint: null,
    channelSwitch: localChannelSwitchRequested,
  };
}

export async function updatesRoutes(app: FastifyInstance) {
  // Local-only metadata stays available before (or after a failed) GitHub update check.
  app.get("/channel", { config: { rateLimit: UPDATE_CHANNEL_RATE_LIMIT } }, async () => {
    const root = getMonorepoRoot();
    const currentBranch = isGitInstall() ? await getCurrentBranch(root).catch(() => null) : getBuildBranch();
    const channel = await getUpdateChannelForCheckout(root, currentBranch);
    return { channel: channel.id, currentBranch, channels: serializeUpdateChannels() };
  });

  // Check for updates
  // GET /api/updates/check
  // Fetches the newest stable Git tag from GitHub, then hydrates it
  // with matching release metadata when that release exists.
  // For git installs, also checks if the local commit is behind the selected update channel.
  app.get("/check", async (req, reply) => {
    const now = Date.now();
    const currentCommit = getBuildCommit();
    const currentBuild = getBuildLabel();
    const gitInstall = isGitInstall();
    const installType = getInstallType(gitInstall);
    const serverPlatform = getServerPlatform();
    const clientPlatform = getClientPlatform(req.headers["user-agent"]);
    const root = getMonorepoRoot();
    const currentBranch = gitInstall ? await getCurrentBranch(root).catch(() => null) : getBuildBranch();
    const currentChannel = await getUpdateChannelForCheckout(root, currentBranch);
    const channel = await resolveUpdateChannel(
      root,
      (req.query as { channel?: unknown } | undefined)?.channel,
      currentBranch,
    );
    const channelSwitch = isUpdateChannelSwitch(installType, currentChannel.id, channel.id);
    const applyAvailability = getApplyAvailability(
      installType,
      serverPlatform,
      channel,
      channelSwitch && isLoopbackRequest(req),
      gitInstall ? currentBranch : null,
    );

    // Check commits behind for git installs
    let commitsBehind: number | null = null;
    if (gitInstall) {
      const cached = cachedCommitsBehindByChannel.get(channel.id);
      if (cached && now - cached.timestamp < COMMIT_CHECK_TTL_MS) {
        commitsBehind = cached.commitsBehind;
      } else {
        commitsBehind = await getCommitsBehind(channel);
        cachedCommitsBehindByChannel.set(channel.id, { commitsBehind, timestamp: now });
      }
    }

    let release = cachedRelease && now - cacheTimestamp < CACHE_TTL_MS ? cachedRelease : null;

    if (!release) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10_000);
        try {
          release = await resolveLatestReleaseFromGitHub(controller.signal);
        } finally {
          clearTimeout(timeout);
        }
        cachedRelease = release;
        cacheTimestamp = now;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return reply.status(502).send({
          error: `Failed to check for updates: ${message}`,
          currentVersion: APP_VERSION,
          currentCommit,
          currentBuild,
          channel: channel.id,
          channelLabel: channel.label,
          currentBranch,
          channels: serializeUpdateChannels(),
          updateAvailable: channelSwitch || (commitsBehind != null && commitsBehind > 0),
          channelSwitch,
          commitsBehind: commitsBehind ?? 0,
          installType,
          serverPlatform,
          clientPlatform,
          ...applyAvailability,
        });
      }
    }

    const versionUpdate = isNewerVersion(APP_VERSION, release.latestVersion);
    return {
      currentVersion: APP_VERSION,
      currentCommit,
      currentBuild,
      channel: channel.id,
      channelLabel: channel.label,
      currentBranch,
      channels: serializeUpdateChannels(),
      ...buildReleasePayload(release, channel),
      updateAvailable:
        channelSwitch || (channel.id === "stable" && versionUpdate) || (commitsBehind != null && commitsBehind > 0),
      channelSwitch,
      versionUpdate: channel.id === "stable" ? versionUpdate : false,
      commitsBehind: commitsBehind ?? 0,
      installType,
      serverPlatform,
      clientPlatform,
      ...applyAvailability,
      targetRef: channel.targetRef,
      targetCommit: gitInstall ? await resolveGitRef(root, channel.targetRef) : null,
    };
  });

  // Apply update (git installs only)
  // POST /api/updates/apply
  // Fast-forwards to the selected update channel, installs, rebuilds, then signals the process to restart.
  app.post<{ Body: ApplyUpdateBody }>("/apply", async (req, reply) => {
    const gitInstall = isGitInstall();
    const installType = getInstallType(gitInstall);
    const serverPlatform = getServerPlatform();
    const root = getMonorepoRoot();
    let currentBranch: string | null = null;
    let channel = UPDATE_CHANNELS.stable;

    if (!gitInstall) {
      channel = await resolveUpdateChannel(root, req.body?.channel, null);
      const manualUpdateCommand = getManualUpdateCommand(installType, serverPlatform, channel);
      return reply.status(400).send({
        error: "Auto-update apply is unavailable for this install type",
        message:
          installType === "docker"
            ? `Container installs cannot update themselves from inside the browser. Run: ${DOCKER_UPDATE_COMMAND}`
            : "Auto-update is only available for git-based installs. Download the latest release or update the host manually.",
        installType,
        serverPlatform,
        applyUnavailableReason: installType === "docker" ? "container-install" : "unsupported-install",
        manualUpdateCommand,
        manualUpdateHint: getManualUpdateHint(installType, serverPlatform, channel),
      });
    }

    if (
      !requirePrivilegedAccess(req, reply, {
        feature: "Update apply",
        loopbackOnly: !isUpdatesRemoteApplyAllowed(),
      })
    ) {
      return;
    }

    if (updateApplyInProgress) {
      return reply.status(409).send({
        error: "Update already in progress",
        message: "Another update is already in progress. Wait for it to finish before trying again.",
      });
    }
    updateApplyInProgress = true;
    let shutdownScheduled = false;

    try {
      currentBranch = await getCurrentBranch(root);
      const currentChannel = await getUpdateChannelForCheckout(root, currentBranch);
      channel = await resolveUpdateChannel(root, req.body?.channel, currentBranch);
      const localChannelSwitchRequested = currentChannel.id !== channel.id && isLoopbackRequest(req);
      const applyHardDisabled = isUpdatesApplyHardDisabled();
      const devBranchCheckout = !isChannelCheckoutBranch(currentBranch);
      if (applyHardDisabled || devBranchCheckout) {
        // Hard refusals (#5646): a dev/e2e-launched server, or a checkout
        // sitting on a development branch, must never stash/checkout/rebuild
        // the repo it runs from - not even for a loopback channel switch.
        const reason: ApplyUnavailableReason = applyHardDisabled ? "hard-disabled" : "dev-branch";
        return reply.status(403).send({
          error: "Update apply is blocked for this server instance",
          message: applyHardDisabled
            ? "This server was started with UPDATES_APPLY_DISABLED (the dev and e2e launchers set it so a browser tab cannot rewrite a development checkout). Update the checkout manually if you really intend to - and commit or stash local work first, because the manual recipe deletes untracked files under packages/*/src."
            : `This checkout is on development branch "${currentBranch}", not a release channel branch, so applying updates from the browser is blocked to protect work in progress. Update the checkout manually if you really intend to - and commit or stash local work first, because the manual recipe deletes untracked files under packages/*/src.`,
          installType: "git",
          serverPlatform,
          applyUnavailableReason: reason,
          manualUpdateCommand: getManualUpdateCommand("git", serverPlatform, channel),
          manualUpdateHint: getManualUpdateHint("git", serverPlatform, channel),
        });
      }
      if (
        !isGitUpdateApplyAllowed({
          updatesApplyEnabled: isUpdatesApplyEnabled(),
          localChannelSwitchRequested,
          updatesApplyHardDisabled: applyHardDisabled,
        })
      ) {
        return reply.status(403).send({
          error: "Auto-update apply is disabled for this install",
          message: `Update manually with: ${getManualUpdateCommand("git", serverPlatform, channel) ?? getGitLauncherCommand(serverPlatform)}. Advanced git installs can enable server-side update application with UPDATES_APPLY_ENABLED=true.`,
          installType: "git",
          serverPlatform,
          applyUnavailableReason: "disabled",
          manualUpdateCommand: getManualUpdateCommand("git", serverPlatform, channel),
          manualUpdateHint: getManualUpdateHint("git", serverPlatform, channel),
        });
      }

      const body = req.body ?? {};
      if (body.confirm !== true) {
        return reply.status(400).send({ error: "Must send { confirm: true } to apply an update" });
      }
      if (body.currentVersion !== APP_VERSION) {
        return reply.status(409).send({ error: "Current version confirmation does not match the running server" });
      }
      const buildCommit = getBuildCommit();
      if (buildCommit && body.currentCommit && body.currentCommit !== buildCommit) {
        return reply.status(409).send({ error: "Current commit confirmation does not match the running server" });
      }
      if (body.targetRef && body.targetRef !== channel.targetRef) {
        return reply.status(400).send({ error: `Update target ref must be ${channel.targetRef}` });
      }
      const oldHead = await resolveGitRef(root, "HEAD");
      if (!oldHead) {
        throw new Error("Could not read the current git commit.");
      }

      await fetchUpdateRef(root, channel);
      const targetHead = await resolveGitRef(root, channel.targetRef);
      if (!targetHead) {
        throw new Error(`Could not resolve ${channel.targetRef}.`);
      }
      if (!body.targetCommit || body.targetCommit !== targetHead) {
        return reply.status(409).send({
          error: "Update target commit confirmation does not match the latest checked target",
          expectedTargetCommit: targetHead,
        });
      }

      // #4708: refuse to move onto a build whose storage format predates the
      // on-disk data — it would silently show empty chat history and could
      // write a conflicting old-format file. No override here: manual
      // downgrade steps live in docs/TROUBLESHOOTING.md.
      const formatCheck = await checkTargetStorageFormat(root, targetHead);
      if (!formatCheck.verified) {
        return reply.status(409).send({
          error:
            "Could not verify the selected version's storage format (git could not read storage-format.json " +
            "at the update target). This is not a downgrade block — try again, and check the server log if it persists.",
          applyUnavailableReason: "storage-format-unverified" as ApplyUnavailableReason,
        });
      }
      if (!formatCheck.compatible) {
        return reply.status(409).send({
          error:
            `The selected version only understands storage format ${formatCheck.targetFormat}, but your data ` +
            `is at format ${formatCheck.onDiskFormat}. Switching to it would hide your chat history. See ` +
            `docs/TROUBLESHOOTING.md ("Chats show no messages after switching to an older version") for ` +
            `manual downgrade steps.`,
          applyUnavailableReason: "storage-format-incompatible" as ApplyUnavailableReason,
        });
      }

      // Step 0: stash local tracked changes so the update does not fail.
      const updateStash = await createUpdateStash(root);

      // Step 1: move to the latest selected channel commit.
      // Installer-created release checkouts are shallow detached HEADs, so
      // they cannot reliably merge a remote-tracking branch. A detached
      // checkout is expected there; normal main-branch clones still fast-forward.
      const shouldAttachStagingBranch = channel.id !== "stable" && currentBranch !== channel.branch;
      try {
        if (oldHead !== targetHead || shouldAttachStagingBranch) {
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

      const alreadyUpToDate = oldHead === targetHead;

      // If HEAD already matches the target channel, check if the source actually differs
      // from the running build (e.g. previous update pulled code but failed to build,
      // or the running dist is from a stale commit).
      if (alreadyUpToDate) {
        const currentCommitHash = getBuildCommit();
        const sourceCommit = await resolveGitRef(root, "HEAD", 12);

        // If the commit we're running matches HEAD and version matches, truly up to date
        if (sourceCommit && currentCommitHash && sourceCommit === currentCommitHash) {
          try {
            const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf-8"));
            if ((pkg.version as string) === APP_VERSION) {
              return { status: "already_up_to_date", message: "Already on the latest version." };
            }
          } catch {
            return { status: "already_up_to_date", message: "Already on the latest version." };
          }
        }
        // Otherwise, source differs from running build — need to rebuild
      }

      // Step 2: pnpm install. Channel switches (stable <-> staging) force a
      // near-full dependency reinstall, so this step gets a generous budget.
      // Installing and building take minutes: the top bar's Working list shows them on every page.
      // Held: the install step can pass 15 minutes without a report, and the finally below always ends it.
      const updateJob = beginBackgroundWork({ kind: "engine-update", done: 0, total: 2 }, true);
      try {
        const installStep = getUpdateInstallStep(serverPlatform);
        await runPinnedPnpm(root, installStep.args, 300_000, installStep.env);

        // Step 3: Rebuild all packages
        updateJob.update({ done: 1 });
        await runPinnedBuild(root);
      } finally {
        updateJob.end();
      }

      // Step 4: Signal exit so the user can relaunch with the new version.
      // Send response first, then schedule exit.
      const result = {
        status: "updated",
        message: "Update applied successfully. Please relaunch the app to use the new version.",
      };

      // Give Fastify time to flush the response and clear the file-backed
      // store's write-back debounce window (SAVE_DEBOUNCE_MS = 750ms), then
      // shut down GRACEFULLY so pending dirty tables reach disk before exit.
      setTimeout(() => {
        void (async () => {
          try {
            // Mirror index.ts shutdown() (and the onClose hook in app.ts):
            // app.close() runs Fastify onClose -> closeDB() -> fileStore.close()
            // -> flush(true), plus stops the sidecar. A bare process.exit(0)
            // bypasses onClose/beforeExit and silently drops debounced writes.
            // #5506 diagnostics: name this ending so the next startup reports
            // an update restart instead of an external kill.
            noteSessionExitKind("restart");
            // #5838: the update relaunch relies on an external launcher
            // either way, so a close stuck on open connections or a hung
            // flush must not leave the old process running forever.
            armShutdownDeadline(app, "update restart");
            await app.close();
            logger.info("[Update] Shutting down after update...");
            process.exit(0);
          } catch (err) {
            // Flush/close failed: log it (process is being torn down for a
            // user-initiated relaunch, so still exit 0 rather than signal a
            // crash to any supervisor).
            logger.error(err, "[Update] Graceful shutdown failed; exiting anyway");
            process.exit(0);
          }
        })();
      }, 1_000);
      shutdownScheduled = true;

      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const pnpmDescriptor = getPinnedPnpmDescriptor(root);
      const pnpmVersion = getPinnedPnpmVersion(root);
      const manualPnpmCommand = `corepack pnpm@${pnpmDescriptor}`;
      return reply.status(500).send({
        error: `Update failed: ${message}`,
        hint: `You can try running the update manually: ${getManualGitApplyCommand(channel, serverPlatform, manualPnpmCommand)}. If Corepack cannot launch pnpm ${pnpmVersion}, install the pinned version with npm install -g pnpm@${pnpmVersion} and rerun the command.`,
      });
    } finally {
      if (!shutdownScheduled) updateApplyInProgress = false;
    }
  });
}
