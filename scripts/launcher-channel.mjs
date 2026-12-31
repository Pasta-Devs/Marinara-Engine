// Which branch the start scripts update a Git checkout from. Latest Stable (main) and Staging are built in. Another
// branch follows itself only when the checkout's own release-channels.json lists it, the list Settings > Updates switches
// by, so a checkout that Settings moved to a listed channel keeps following that channel at launch. Any other branch
// gets main, as before: the launcher's fast-forward leaves a branch that main is behind where it is.
//
// Usage: node scripts/launcher-channel.mjs <current branch>. Prints the branch to update from, or nothing when the list
// cannot be read or does not have it, which the start scripts take as main.
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isSafeBranchName } from "../desktop/channel-names.mjs";

// The rules by which parseReleaseChannels in packages/server/src/services/updates/release-channels.ts takes an entry,
// so that a launcher follows only a channel that Settings offers. The launcher runs before anything is built, so it
// cannot import that file; update-channel-metadata.regression.ts checks that both agree.
const CHANNEL_ID = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/u;
const VERSION = /^\d+\.\d+\.\d+$/u;
const BUILT_IN = new Map([
  ["stable", "main"],
  ["staging", "staging"],
]);

/** One line of plain text of at most `max` characters, or null. @param {unknown} value @param {number} max */
function plainText(value, max) {
  if (typeof value !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const text = value
    .replace(/[\u0000-\u001f\u007f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu, " ")
    .trim();
  return text && text.length <= max ? text : null;
}

/** Whether `version`'s release is older than `wanted`. @param {string} version @param {string} wanted */
function olderThan(version, wanted) {
  const left = (version.split(/[-+]/u)[0] ?? version).split(".").map(Number);
  const right = wanted.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference < 0;
  }
  return false;
}

/** The branches of the channels that Settings offers from this list, built-in ones first. @param {string} listText @param {string} [appVersion] */
export function listedBranches(listText, appVersion) {
  const branches = [...BUILT_IN.values()];
  let entries;
  try {
    entries = listText.length > 64 * 1024 ? null : JSON.parse(listText)?.channels;
  } catch {
    entries = null;
  }
  if (!Array.isArray(entries)) return branches;
  const seenIds = new Set();
  for (const entry of entries.slice(0, 20)) {
    if (!entry || typeof entry !== "object") continue;
    const id = typeof entry.id === "string" ? entry.id : "";
    if (!CHANNEL_ID.test(id) || seenIds.has(id)) continue;
    seenIds.add(id);
    if (BUILT_IN.has(id)) continue;
    if (!isSafeBranchName(entry.branch) || branches.includes(entry.branch) || !plainText(entry.label, 60)) continue;
    if (entry.docker !== undefined && entry.docker !== false) continue;
    const minAppVersion = typeof entry.minAppVersion === "string" ? entry.minAppVersion : null;
    if (minAppVersion !== null && !VERSION.test(minAppVersion)) continue;
    if (minAppVersion && appVersion && olderThan(appVersion, minAppVersion)) continue;
    branches.push(entry.branch);
  }
  return branches;
}

/**
 * The listed branch that `current` follows, or null.
 * @param {string} current @param {string} listText @param {string} [appVersion]
 */
export function listedBranch(current, listText, appVersion) {
  if (!isSafeBranchName(current) || current === "main") return null;
  return listedBranches(listText, appVersion).includes(current) ? current : null;
}

// The same test as in protect-launcher-data.mjs, which says why it resolves folder links (#11741).
function startedDirectly() {
  if (!process.argv[1]) return false;
  if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) return true;
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (startedDirectly()) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  let listText = "";
  try {
    listText = readFileSync(join(root, "release-channels.json"), "utf8");
  } catch {
    // No list: only the built-in channels.
  }
  let appVersion;
  try {
    appVersion = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  } catch {
    // No version: a channel's minAppVersion is not checked, as in Settings.
  }
  // start.bat passes the branch in the environment, so that it is never part of a command's text.
  const branch = listedBranch(process.argv[2] ?? process.env.MARINARA_CURRENT_BRANCH ?? "", listText, appVersion);
  if (branch) process.stdout.write(`${branch}\n`);
}
