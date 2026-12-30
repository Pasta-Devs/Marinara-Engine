// Which branches people may follow from Settings > Updates. The repository has many branches (pull requests,
// tests, work in progress); only the ones listed in release-channels.json at the repository's root show. Latest
// Stable and Staging are built in, so an install that cannot read the list still offers those two. The list is read
// from the staging branch on GitHub when someone checks for updates, and from the install's own copy otherwise.
//
// The file can only name branches of Pasta-Devs/Marinara-Engine. No repository, address or command is taken from it:
// each entry's branch must be a plain branch name, and the git fetch and the desktop app's download build their own
// addresses from it.

/** The repository whose branches the list names. Never taken from the list. */
export const RELEASE_CHANNELS_REPO = "Pasta-Devs/Marinara-Engine";
export const RELEASE_CHANNELS_FILE = "release-channels.json";
/** The branch the live list is read from, so a channel shows once its pull request merges, with no release. */
export const RELEASE_CHANNELS_BRANCH = "staging";
export const RELEASE_CHANNELS_URL = `https://raw.githubusercontent.com/${RELEASE_CHANNELS_REPO}/${RELEASE_CHANNELS_BRANCH}/${RELEASE_CHANNELS_FILE}`;
/** A list is a few hundred bytes; anything far larger is not the list. */
export const RELEASE_CHANNELS_MAX_BYTES = 64 * 1024;
export const RELEASE_CHANNELS_MAX_ENTRIES = 20;

export type ReleaseChannelEntry = {
  /** Stable across renames: what an install remembers it follows. */
  id: string;
  branch: string;
  label: string;
  /** Shown before someone switches to it. */
  warning: string | null;
  /** False when no container image follows the branch, so Docker installs leave it out. */
  docker: boolean;
  /** The oldest Engine version that may offer it, for a channel that needs something newer installs have. */
  minAppVersion: string | null;
};

export const BUILT_IN_RELEASE_CHANNELS: readonly ReleaseChannelEntry[] = Object.freeze([
  Object.freeze({
    id: "stable",
    branch: "main",
    label: "Latest Stable",
    warning: null,
    docker: true,
    minAppVersion: null,
  }),
  Object.freeze({
    id: "staging",
    branch: "staging",
    label: "Staging/UAT",
    warning: "Staging builds are pre-release tester builds. Back up your app data before applying them.",
    docker: true,
    minAppVersion: null,
  }),
]);

const CHANNEL_ID = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/u;
const VERSION = /^\d+\.\d+\.\d+$/u;
const MAX_LABEL = 60;
const MAX_TEXT = 300;

/**
 * A plain branch name that git accepts and that cannot be read as anything else: no option (a leading `-`), no
 * revision syntax (`..`, `@{`, `^`, `~`, `:`), no glob, no space or control character, and no path that leaves
 * `refs/heads/`. Stricter than git's own rules on purpose.
 */
export function isSafeBranchName(name: unknown): name is string {
  if (typeof name !== "string" || name.length === 0 || name.length > 100) return false;
  if (!/^[A-Za-z0-9._/-]+$/u.test(name)) return false;
  if (name.startsWith("-") || name.startsWith("/") || name.endsWith("/") || name.endsWith(".")) return false;
  if (name.includes("..") || name.includes("//") || name.includes("/.") || name.startsWith(".")) return false;
  if (name.endsWith(".lock") || name.split("/").some((part) => part.endsWith(".lock"))) return false;
  if (name === "HEAD") return false;
  return true;
}

function plainText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  // One line of plain text: the page shows it as text, and the desktop app's own windows show it too.
  // eslint-disable-next-line no-control-regex
  const text = value
    .replace(/[\u0000-\u001f\u007f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu, " ")
    .trim();
  if (!text) return null;
  return text.length > max ? null : text;
}

function compareVersions(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** The release part of a version (2.6.0-beta.1 is 2.6.0), for minAppVersion. */
function releaseOf(version: string): string {
  return version.split(/[-+]/u)[0] ?? version;
}

export type ParsedReleaseChannels = {
  channels: ReleaseChannelEntry[];
  /** Why entries were left out, for the log. The page never sees these. */
  problems: string[];
  /** The file could not be read as a list at all, so it says nothing about which channels there are. */
  unreadable?: true;
};

/**
 * Reads the list. Latest Stable and Staging always come first, with their built-in branches: the file can change
 * their label and warning, never which branch they follow. An entry that breaks a rule is left out and
 * the rest stay. Anything that is not the list gives the built-in two.
 */
export function parseReleaseChannels(raw: unknown, appVersion?: string): ParsedReleaseChannels {
  const problems: string[] = [];
  const builtIns = BUILT_IN_RELEASE_CHANNELS.map((channel) => ({ ...channel }));
  const entries =
    raw && typeof raw === "object" && Array.isArray((raw as { channels?: unknown }).channels)
      ? ((raw as { channels: unknown[] }).channels as unknown[])
      : null;
  if (!entries) {
    problems.push("the file has no channels list");
    return { channels: builtIns, problems, unreadable: true };
  }

  const seenIds = new Set<string>();
  const seenBranches = new Set<string>(builtIns.map((channel) => channel.branch));
  const extra: ReleaseChannelEntry[] = [];
  for (const [index, entry] of entries.slice(0, RELEASE_CHANNELS_MAX_ENTRIES).entries()) {
    if (!entry || typeof entry !== "object") {
      problems.push(`entry ${index + 1} is not an object`);
      continue;
    }
    const value = entry as Record<string, unknown>;
    const id = typeof value.id === "string" ? value.id : "";
    if (!CHANNEL_ID.test(id)) {
      problems.push(`entry ${index + 1} has no usable id`);
      continue;
    }
    if (seenIds.has(id)) {
      problems.push(`${id} is listed twice`);
      continue;
    }
    seenIds.add(id);

    const label = plainText(value.label, MAX_LABEL);
    const warning = plainText(value.warning, MAX_TEXT);
    const builtIn = builtIns.find((channel) => channel.id === id);
    if (builtIn) {
      if (value.branch !== undefined && value.branch !== builtIn.branch) {
        problems.push(`${id} cannot follow another branch than ${builtIn.branch}`);
      }
      if (label) builtIn.label = label;
      if (warning) builtIn.warning = warning;
      continue;
    }

    if (!isSafeBranchName(value.branch)) {
      problems.push(`${id} names no usable branch`);
      continue;
    }
    if (seenBranches.has(value.branch)) {
      problems.push(`${id} follows a branch another channel follows`);
      continue;
    }
    if (!label) {
      problems.push(`${id} has no usable label`);
      continue;
    }
    if (value.docker !== undefined && typeof value.docker !== "boolean") {
      problems.push(`${id} has a docker value that is not true or false`);
      continue;
    }
    // Only stable and staging have images (resolveDockerChannelImageTags): a listed channel with docker: true would
    // offer containers an update that has no image.
    if (value.docker === true) {
      problems.push(`${id} says docker: true, but only stable and staging have container images`);
      continue;
    }
    const minAppVersion = typeof value.minAppVersion === "string" ? value.minAppVersion : null;
    if (minAppVersion !== null && !VERSION.test(minAppVersion)) {
      problems.push(`${id} has a minAppVersion that is not a version`);
      continue;
    }
    if (minAppVersion && appVersion && compareVersions(releaseOf(appVersion), minAppVersion) < 0) continue;

    seenBranches.add(value.branch);
    extra.push({
      id,
      branch: value.branch,
      label,
      warning,
      docker: false,
      minAppVersion,
    });
  }
  if (entries.length > RELEASE_CHANNELS_MAX_ENTRIES) {
    problems.push(`only the first ${RELEASE_CHANNELS_MAX_ENTRIES} entries count`);
  }
  return { channels: [...builtIns, ...extra], problems };
}

/** Reads the list from its text, as fetched or as read from the install's own copy. */
export function parseReleaseChannelsText(text: string, appVersion?: string): ParsedReleaseChannels {
  if (text.length > RELEASE_CHANNELS_MAX_BYTES) {
    return { channels: parseReleaseChannels(null).channels, problems: ["the file is too large"], unreadable: true };
  }
  try {
    return parseReleaseChannels(JSON.parse(text) as unknown, appVersion);
  } catch {
    return { channels: parseReleaseChannels(null).channels, problems: ["the file is not JSON"], unreadable: true };
  }
}

/** The git remote every install fetches from, which an installer's clone names origin. */
export const UPDATE_REMOTE = "origin";

/** A channel with the refs a git install fetches and moves to. */
export type UpdateChannelInfo = {
  id: string;
  label: string;
  branch: string;
  targetRef: string;
  fetchRef: string;
  warning?: string;
  /** Whether a container image follows the branch. */
  docker: boolean;
};

/** The git refs of a listed channel. Its branch passed isSafeBranchName, so it is a plain name under refs/heads/. */
export function updateChannelInfo(entry: ReleaseChannelEntry): UpdateChannelInfo {
  return {
    id: entry.id,
    label: entry.label,
    branch: entry.branch,
    targetRef: `${UPDATE_REMOTE}/${entry.branch}`,
    fetchRef: `+refs/heads/${entry.branch}:refs/remotes/${UPDATE_REMOTE}/${entry.branch}`,
    ...(entry.warning ? { warning: entry.warning } : {}),
    docker: entry.docker,
  };
}

/** Latest Stable and Staging, which every install has whatever the list says. */
export const BUILT_IN_UPDATE_CHANNELS: { stable: UpdateChannelInfo; staging: UpdateChannelInfo } = {
  stable: updateChannelInfo(BUILT_IN_RELEASE_CHANNELS[0]!),
  staging: updateChannelInfo(BUILT_IN_RELEASE_CHANNELS[1]!),
};
