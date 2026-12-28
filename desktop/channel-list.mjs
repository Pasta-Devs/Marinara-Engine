// @ts-check
// What release channels check without the network or Electron (README, "Release channels"): the channel the settings
// remember, whether the repository's list has a channel, the list of a commit's files from GitHub's tree, the Node range
// a branch needs and the data's storage format. main.mjs reads the settings with it, and channel-mode.mjs does the rest.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ARCHIVES, placesIn, SourceError } from "./source-copy.mjs";

/** The repository whose branches the app offers, and the list of them. Kept in step with release-channels.ts. */
export const REPOSITORY = "Pasta-Devs/Marinara-Engine";
const API = `https://api.github.com/repos/${REPOSITORY}/`;
const LIST_ADDRESS = `https://raw.githubusercontent.com/${REPOSITORY}/staging/release-channels.json`;
/**
 * What the shell and the Engine of a branch say to each other over the IPC channel (the ready message, the stop message,
 * the requests): a branch whose desktop/package.json has another marinaraShellProtocol is not run.
 */
export const SHELL_PROTOCOL = 1;
/** The channels that every list has (BUILT_IN_RELEASE_CHANNELS in release-channels.ts). */
const BUILT_IN = new Map([
  ["stable", "main"],
  ["staging", "staging"],
]);

/**
 * A channel as the settings keep it. `commit` is that of the copy that runs, once one was built.
 * @typedef {{ id: string, branch: string, label: string, commit?: string }} Channel
 */

/** The same rule as isSafeBranchName in release-channels.ts. @param {unknown} name @returns {name is string} */
export function isSafeBranchName(name) {
  if (typeof name !== "string" || name.length === 0 || name.length > 100) return false;
  if (!/^[A-Za-z0-9._/-]+$/u.test(name)) return false;
  if (name.startsWith("-") || name.startsWith("/") || name.endsWith("/") || name.endsWith(".")) return false;
  if (name.includes("..") || name.includes("//") || name.includes("/.") || name.startsWith(".")) return false;
  if (name.split("/").some((part) => part.endsWith(".lock"))) return false;
  return name !== "HEAD";
}

/** A channel id, as release-channels.ts takes one. @param {unknown} id @returns {id is string} */
export const isChannelId = (id) => typeof id === "string" && /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/u.test(id);

/**
 * The channel the settings remember, or undefined when that is not one. @param {any} saved @returns {Channel | undefined}
 */
export function savedChannel(saved) {
  if (!isChannelId(saved?.id) || saved.id === "stable" || !isSafeBranchName(saved.branch)) return undefined;
  if (typeof saved.label !== "string" || !saved.label.trim()) return undefined;
  const commit = typeof saved.commit === "string" && /^[0-9a-f]{40}$/u.test(saved.commit) ? saved.commit : undefined;
  return { id: saved.id, branch: saved.branch, label: saved.label.slice(0, 60), ...(commit ? { commit } : {}) };
}

/**
 * Whether the repository's list has this channel on this branch. The Engine asks for a channel by what its own list says,
 * and the app only takes one that the list it reads itself has too. The built-in ones need no list.
 * @param {string} text release-channels.json @param {{ id: string, branch: string }} wanted
 */
export function isListed(text, { id, branch }) {
  if (BUILT_IN.get(id) === branch) return true;
  if (BUILT_IN.has(id)) return false;
  try {
    const channels = JSON.parse(text)?.channels;
    return (
      Array.isArray(channels) && channels.some((/** @type {any} */ one) => one?.id === id && one.branch === branch)
    );
  } catch {
    return false;
  }
}

/**
 * The list of a commit's files from GitHub's tree of it: each one's size and git's hash. A tree that GitHub cut short,
 * and a link or a submodule, which an archive cannot be checked for, are refused.
 * @param {any} tree The answer of git/trees/{commit}?recursive=1. @param {string} id The channel. @param {string} commit
 * @returns {import("./source-copy.mjs").SourceList}
 */
export function treeList(tree, id, commit) {
  if (tree?.sha !== commit || !Array.isArray(tree.tree)) throw new SourceError("different", "no tree of the commit");
  if (tree.truncated !== false) throw new SourceError("different", "GitHub sent part of the tree only");
  /** @type {import("./source-copy.mjs").SourceList} */
  const list = { version: id, commit, bytes: 0, hash: "git-blob", files: {} };
  for (const entry of tree.tree) {
    if (entry?.type === "tree") continue;
    const { path, mode, sha, size } = entry ?? {};
    const plain = typeof path === "string" && path.split("/").every((part) => part && part !== "." && part !== "..");
    if (entry?.type !== "blob" || !["100644", "100755"].includes(mode) || !plain)
      throw new SourceError("different", `${path} is no plain file: a channel takes none`);
    if (!/^[0-9a-f]{40}$/u.test(sha) || !Number.isSafeInteger(size) || size < 0)
      throw new SourceError("different", `${path} has no hash or size`);
    list.files[path] = [size, sha];
    list.bytes += size;
  }
  if (Object.keys(list.files).length === 0) throw new SourceError("different", "the tree has no files");
  return list;
}

/**
 * Whether a Node version is in a range such as ">=24 <27", or "^24 || ^26". What this does not read counts as in it:
 * the install then says what is wrong.
 * @param {string | undefined} range @param {string} version
 */
export function nodeFits(range, version) {
  if (typeof range !== "string" || !range.trim()) return true;
  const have = version.split(".").map(Number);
  // A partial version stands for all of its versions, as npm reads it: "24.1" is any 24.1.x, and ">24" starts at 25.
  const compare = (/** @type {number[]} */ other) => {
    for (let at = 0; at < other.length; at += 1) if ((have[at] ?? 0) !== other[at]) return (have[at] ?? 0) - other[at];
    return 0;
  };
  return range.split("||").some((part) =>
    part
      .trim()
      .split(/\s+/u)
      .every((term) => {
        const match = /^(>=|<=|>|<|=|\^)?v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/u.exec(term);
        if (!match) return true;
        const [, operator = "=", ...parts] = match;
        const other = parts.filter((value) => value !== undefined).map(Number);
        const order = compare(other);
        if (operator === "^") return have[0] === other[0] && order >= 0;
        if (operator === ">=") return order >= 0;
        if (operator === "<=") return order <= 0;
        if (operator === ">") return order > 0;
        if (operator === "<") return order < 0;
        return order === 0;
      }),
  );
}

/**
 * The storage format the data is in, from the store's manifest, or null when there is no data yet. A crash can leave
 * only manifest.json.bak, which says it too (checkTargetStorageFormat in update-checkout.ts).
 * @param {string} store
 */
export function dataFormat(store) {
  for (const name of ["manifest.json", "manifest.json.bak"]) {
    try {
      const version = JSON.parse(readFileSync(join(store, name), "utf8"))?.version;
      if (typeof version === "number") return version;
    } catch {
      // The other one.
    }
  }
  return null;
}

/**
 * Where the app puts each channel's copy. The names are short, as source mode's are.
 * @param {string} home @param {{ id: string }} channel @param {string} commit
 */
export const channelPlaces = (home, { id }, commit) => placesIn(join(home, `${id}-${commit.slice(0, 8)}`));

/**
 * Where the requests go: GitHub, or a test's stand-in on this computer, which then answers for all three of its hosts.
 * @param {string | undefined} named MARINARA_DESKTOP_CHANNEL_FEED
 */
export function channelAddresses(named) {
  const url = named && URL.canParse(named) ? new URL(named) : null;
  if (url?.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(url.hostname))
    return {
      api: `${url.origin}/api/repos/${REPOSITORY}/`,
      archives: `${url.origin}/codeload/`,
      list: `${url.origin}/raw/release-channels.json`,
    };
  return { api: API, archives: ARCHIVES, list: LIST_ADDRESS };
}
