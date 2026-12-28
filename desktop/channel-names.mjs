// @ts-check
// The names of release channels as the settings keep them (README, "Release channels"). Apart from channel-list.mjs so
// that main.mjs can read the settings without loading source-copy.mjs, which only a channel or source mode needs.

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
