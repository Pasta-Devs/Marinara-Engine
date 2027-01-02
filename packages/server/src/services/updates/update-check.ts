// What an in-app update check reports: the newest stable release on GitHub, how far the checkout is behind its
// channel, whether this install can apply an update, and the manual commands and hints when it cannot.
import { APP_VERSION } from "@marinara-engine/shared";
import { getMonorepoRoot, isUpdatesApplyEnabled, isUpdatesApplyHardDisabled } from "../../config/runtime-config.js";
import {
  isChannelCheckoutBranch,
  isGitUpdateApplyAllowed,
  resolveDockerChannelImageTags,
} from "./update-apply-policy.js";
import {
  DEFAULT_PNPM_DESCRIPTOR,
  STALE_SOURCE_CLEAN_PATHS,
  UPDATE_CHANNELS,
  UPDATE_REMOTE,
  findUpdateChannel,
  getCommitsBehind,
  getUpdateChannelForCheckout,
  getUpdateChannels,
  refreshUpdateChannels,
  type InstallType,
  type UpdateChannel,
  type UpdateChannelInfo,
} from "../../platform/update-checkout.js";

const GITHUB_REPO = "Pasta-Devs/Marinara-Engine";
const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO}`;
const GITHUB_API_BASE = `https://api.github.com/repos/${GITHUB_REPO}`;
const GITHUB_TAGS_API = `${GITHUB_API_BASE}/git/matching-refs/tags/v`;
const GITHUB_RELEASE_BY_TAG_API = (tag: string) => `${GITHUB_API_BASE}/releases/tags/${tag}`;
/**
 * The dependency install every update runs. `--force` skips pnpm's platform filter, so on Termux it
 * would fetch every platform's optional binaries (about 1.7 GB, #7214). Android installs the way
 * start-termux.sh does; a plain frozen install also repairs stale pnpm state (#7179).
 */
export function getUpdateInstallStep(platform: ServerPlatform): { env: Record<string, string>; args: string[] } {
  return platform === "android-termux"
    ? { env: { SHARP_IGNORE_GLOBAL_LIBVIPS: "1" }, args: ["install", "--frozen-lockfile", "--prefer-offline"] }
    : { env: {}, args: ["install", "--force", "--frozen-lockfile"] };
}
const MANUAL_PNPM_COMMAND = `corepack pnpm@${DEFAULT_PNPM_DESCRIPTOR}`;
const DOCKER_IMAGE = "ghcr.io/pasta-devs/marinara-engine";
const MANUAL_GIT_UPDATE_COMMAND = `git fetch origin +refs/heads/main:refs/remotes/origin/main && (git merge --ff-only origin/main || git checkout --detach origin/main) && ${MANUAL_PNPM_COMMAND} --config.trustPolicy=off --config.confirmModulesPurge=false install --force --frozen-lockfile && ${MANUAL_PNPM_COMMAND} --filter @marinara-engine/shared build && ${MANUAL_PNPM_COMMAND} --filter @marinara-engine/server --filter @marinara-engine/client --parallel run build && ${MANUAL_PNPM_COMMAND} start`;
export const DOCKER_UPDATE_COMMAND = "docker compose pull && docker compose up -d";
// The notice that scripts/render-release-notes.mjs (androidApkNotice) puts above a release's notes. Keep the two alike.
const ANDROID_APK_NOTICE =
  "> [!IMPORTANT]\n" +
  "> **Android APK notice:** Check the file name to see which Android app an APK is.\n" +
  ">\n" +
  "> - `marinara-engine-android-app.apk` is the Android app. It runs Marinara Engine on the phone by itself and needs no Termux. You can bring the data of a Termux install into it: see [Move your data over from Termux](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/installation/android-app.md#move-your-data-over-from-termux).\n" +
  "> - `marinara-engine-android.apk` is a Termux bootstrap + WebView shell, not a native Android server build. It opens an already-running local Marinara server, and on first launch it can download Termux from F-Droid, hand it to Android's installer, and start Marinara through Termux after Android permission prompts. Follow the [Android wrapper guide](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/android/README.md) if Android blocks the bootstrap handoff.";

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

type ServerPlatform = "windows" | "macos" | "linux" | "android-termux" | "unknown";
type ClientPlatform = "ios" | "android" | "desktop" | "unknown";
export type ApplyUnavailableReason =
  | "disabled"
  | "hard-disabled"
  | "dev-branch"
  | "unsupported-install"
  | "container-install"
  | "storage-format-incompatible"
  | "storage-format-unverified"
  | "launcher-retired"
  | "launcher-unverified"
  | null;

export function getServerPlatform(): ServerPlatform {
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

export function getClientPlatform(userAgentHeader: string | string[] | undefined): ClientPlatform {
  const userAgent = Array.isArray(userAgentHeader) ? userAgentHeader.join(" ") : (userAgentHeader ?? "");
  if (!userAgent) return "unknown";
  if (/\b(iPhone|iPad|iPod)\b/i.test(userAgent)) return "ios";
  if (/\bAndroid\b/i.test(userAgent)) return "android";
  return "desktop";
}

export function getGitLauncherCommand(platform: ServerPlatform) {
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

export function getManualUpdateCommand(
  installType: InstallType,
  platform: ServerPlatform,
  channel = UPDATE_CHANNELS.stable,
) {
  if (installType === "docker") return channel.docker ? DOCKER_UPDATE_COMMAND : null;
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
    if (!channel.docker) {
      return `${channel.label} has no container image. A container stays on its image; to try ${channel.label}, use the desktop app or a git install with a separate data folder.`;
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
  if (installType === "git" && channel.id !== "stable") {
    return `${channel.label} is a tester branch. Make a profile backup first, then apply from the browser or paste the complete command below - it starts by changing into the install folder.${windowsShellNote()}`;
  }
  if (installType === "git") {
    const launcher = getGitLauncherCommand(platform);
    return `Relaunch Marinara with ${launcher} to let the platform launcher fetch the current checkout's update branch, install dependencies, rebuild, and start the new version. The command below changes into the install folder first.${windowsShellNote(" and run \`./start.bat\` - bash does not resolve a bare batch file from the current folder")}`;
  }
  // The app updates itself, so there is nothing to download by hand.
  if (installType === "desktop-app") return null;
  return "Download the release asset or update the host install manually, then restart Marinara.";
}

/** Compare semver strings. Returns true if b > a. */
export function isNewerVersion(current: string, latest: string): boolean {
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

/**
 * The channel a request names, else the one the checkout follows. A channel this install does not know yet is looked
 * up in the list on GitHub, unless `refresh` is false.
 */
export async function resolveUpdateChannel(
  root: string,
  value: unknown,
  currentBranch?: string | null,
  refresh = true,
): Promise<UpdateChannelInfo> {
  const known = findUpdateChannel(value);
  if (known) return known;
  if (refresh && typeof value === "string" && value) {
    const listed = (await refreshUpdateChannels()).find((channel) => channel.id === value);
    if (listed) return listed;
  }
  return getUpdateChannelForCheckout(root, currentBranch);
}

/** The branches of the listed channels, which a checkout may follow and still update from the page. */
export function listedChannelBranches(): string[] {
  return getUpdateChannels().map((channel) => channel.branch);
}

/** The channels the page lists. A container lists only the ones an image follows. */
export function serializeUpdateChannels(installType?: InstallType, channels = getUpdateChannels()) {
  return channels
    .filter((channel) => installType !== "docker" || channel.docker)
    .map((channel) => ({
      id: channel.id,
      label: channel.label,
      branch: channel.branch,
      targetRef: channel.targetRef,
      warning: channel.warning ?? null,
    }));
}

export function buildReleasePayload(release: NonNullable<typeof cachedRelease>, channel = UPDATE_CHANNELS.stable) {
  const releaseTag = `v${release.latestVersion}`;
  return {
    ...release,
    releaseTag,
    ...resolveDockerChannelImageTags(DOCKER_IMAGE, release.latestVersion, channel.id),
  };
}

export function getApplyAvailability(
  installType: InstallType,
  platform: ServerPlatform,
  channel = UPDATE_CHANNELS.stable,
  localChannelSwitchRequested = false,
  currentBranch: string | null = null,
  delisted = false,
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
  if (hardDisabled || (!delisted && !isChannelCheckoutBranch(currentBranch, listedChannelBranches()))) {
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

/** Commits the checkout is behind `channel`, kept for five minutes. */
export async function getCachedCommitsBehind(channel: UpdateChannelInfo, now: number): Promise<number | null> {
  const cached = cachedCommitsBehindByChannel.get(channel.id);
  if (cached && now - cached.timestamp < COMMIT_CHECK_TTL_MS) return cached.commitsBehind;
  const commitsBehind = await getCommitsBehind(channel);
  cachedCommitsBehindByChannel.set(channel.id, { commitsBehind, timestamp: now });
  return commitsBehind;
}

/** The newest stable release, kept for 15 minutes; throws when GitHub cannot be asked. */
export async function getLatestRelease(now: number) {
  let release = cachedRelease && now - cacheTimestamp < CACHE_TTL_MS ? cachedRelease : null;

  if (!release) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      release = await resolveLatestReleaseFromGitHub(controller.signal);
    } finally {
      clearTimeout(timeout);
    }
    cachedRelease = release;
    cacheTimestamp = now;
  }
  return release;
}
