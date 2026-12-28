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

/** The listed branch that `current` follows, or null. @param {string} current @param {string} listText */
export function listedBranch(current, listText) {
  if (!isSafeBranchName(current) || current === "main") return null;
  if (current === "staging") return current;
  try {
    const channels = JSON.parse(listText)?.channels;
    if (!Array.isArray(channels)) return null;
    return channels.some((/** @type {any} */ channel) => channel?.branch === current) ? current : null;
  } catch {
    return null;
  }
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
  let listText = "";
  try {
    listText = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "release-channels.json"), "utf8");
  } catch {
    // No list: only the built-in channels.
  }
  const branch = listedBranch(process.argv[2] ?? "", listText);
  if (branch) process.stdout.write(`${branch}\n`);
}
