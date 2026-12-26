// @ts-check
// Source mode after an update of the app (README, "After an update of the app"): what was changed in the copy of an
// earlier version, the same changes on top of the new version's source, and when the earlier copy goes. source-mode.mjs
// loads this only when there is a copy of an earlier version. Nothing here writes a file of the source in that copy.
import { isUtf8 } from "node:buffer";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, lstat, mkdir, readdir, readFile, readlink, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import {
  LEFT_OUT,
  NEW,
  placesIn,
  readOriginals,
  readRecord,
  remove,
  removeLeftovers,
  sha256,
  writeRecord,
} from "./source-copy.mjs";
import { renameTrying } from "./take-over.mjs";

/** @typedef {import("./source-copy.mjs").CopyPlaces} CopyPlaces */
/** @typedef {import("./source-copy.mjs").SourceList} SourceList */

// ── What was changed in a copy ──

/**
 * What the install and the build make in a copy: the libraries, what each package is built into, and the registry that
 * the build of the shared package writes into its source. Professor Mari's sandbox keeps the libraries and the builds
 * read-only (workspacePolicyPaths in packages/server/src/platform/workspace-shell-sandbox.ts), so nothing there is hers,
 * and a build writes the registry again.
 */
const MADE_FOLDER = /(?:^|\/)(?:node_modules|\.pnpm|\.pnpm-store)$|^packages\/[^/]+\/dist(?:-[^/]*)?$/u;
const MADE_FILE = /^packages\/(?:[^/]+\/tsconfig\.tsbuildinfo|shared\/src\/features\/.+\.generated\.ts)$/u;

/**
 * Everything in a copy but what was left out of it. A link counts as what it is, and is not followed. A folder that the
 * install or the build made is there with `made`, and not what it holds.
 * @param {string} folder @param {string} [below]
 * @returns {AsyncGenerator<{ path: string, entry: import("node:fs").Dirent, made: boolean }>}
 */
async function* entries(folder, below = "") {
  for (const entry of await readdir(join(folder, below), { withFileTypes: true })) {
    const path = below ? `${below}/${entry.name}` : entry.name;
    if (path === LEFT_OUT) continue;
    const made = MADE_FOLDER.test(path);
    if (entry.isDirectory() && !made) yield* entries(folder, path);
    else yield { path, entry, made };
  }
}

/**
 * A difference between a copy and the list it was checked against. `hash` is that of the file as it is now. A link, and
 * whatever else is no file, is "other", and its hash is that of where it leads.
 * @typedef {{ path: string, kind: "changed" | "added" | "removed" | "other", hash: string }} Change
 */
/** @param {string} folder The copy's. @param {SourceList} list @param {AbortSignal} [signal] @returns {Promise<Change[]>} */
export async function changesIn(folder, list, signal) {
  const missing = new Map(Object.entries(list.files));
  /** @type {Change[]} */
  const changes = [];
  for await (const { path, entry, made } of entries(folder)) {
    signal?.throwIfAborted();
    const listed = missing.get(path);
    missing.delete(path);
    if (made || MADE_FILE.test(path)) continue;
    const file = join(folder, path);
    if (!entry.isFile()) {
      const leadsTo = entry.isSymbolicLink() ? await readlink(file) : "";
      changes.push({ path, kind: "other", hash: sha256(Buffer.from(leadsTo)) });
      continue;
    }
    const hash = sha256(await readFile(file));
    if (hash !== listed?.[1]) changes.push({ path, kind: listed ? "changed" : "added", hash });
  }
  for (const path of missing.keys()) if (!MADE_FILE.test(path)) changes.push({ path, kind: "removed", hash: "" });
  return changes.sort((a, b) => (a.path < b.path ? -1 : 1));
}

/** One hash for all of them: with the same one, a copy has the changes that were taken from it. @param {Change[]} changes */
const together = (changes) => sha256(Buffer.from(JSON.stringify(changes)));

// ── Both sides of a file ──

/**
 * Lines of `a` from `from` to `to`, and those of `b` that are there instead. `least` is where it can begin as well: one
 * more bracket after a bracket may be either of the two.
 * @typedef {{ from: number, to: number, bFrom: number, bTo: number, least: number }} Difference
 */
/**
 * Where two texts differ, by lines, in order. Lines that both have once, in the same order, hold their place, and so
 * does what is equal around them. Between two of them everything counts as different. So a line that is there often,
 * like a bracket, never decides where a change belongs.
 * @param {string[]} a @param {string[]} b @returns {Difference[]}
 */
function differences(a, b) {
  /** @type {Difference[]} */
  const found = [];
  /** @type {(from: number, to: number, bFrom: number, bTo: number) => void} */
  const compare = (from, to, bFrom, bTo) => {
    for (; from < to && bFrom < bTo && a[from] === b[bFrom]; bFrom++) from++;
    for (; from < to && bFrom < bTo && a[to - 1] === b[bTo - 1]; bTo--) to--;
    if (from === to && bFrom === bTo) return;
    const fixed = linesInBoth(a, from, to, b, bFrom, bTo);
    if (fixed.length === 0) return void found.push({ from, to, bFrom, bTo, least: from });
    for (const [at, bAt] of [...fixed, [to, bTo]]) {
      compare(from, at, bFrom, bAt);
      [from, bFrom] = [at, bAt];
    }
  };
  compare(0, a.length, 0, b.length);
  // Lines that were only added or only taken away can lie one line up or down when that line is the same as the one at
  // their other end. Both sides have them as far down as they go, so that one change of both is found at one place.
  for (const [at, one] of found.entries()) {
    const added = one.from === one.to;
    if (!added && one.bFrom !== one.bTo) continue;
    const [lines, from, to] = added ? [b, one.bFrom, one.bTo] : [a, one.from, one.to];
    const [first, end] = [found[at - 1]?.to ?? 0, found[at + 1]?.from ?? a.length];
    let [up, down] = [0, 0];
    while (one.from - up > first && lines[from - up - 1] === lines[to - up - 1]) up++;
    while (one.to + down < end && lines[from + down] === lines[to + down]) down++;
    one.least -= up;
    for (const side of /** @type {const} */ (["from", "to", "bFrom", "bTo"])) one[side] += down;
  }
  return found;
}

/**
 * The lines that are there once in each of two ranges, by their place in both: the longest run of them that has the
 * same order in both.
 * @param {string[]} a @param {number} from @param {number} to @param {string[]} b @param {number} bFrom @param {number} bTo
 * @returns {[number, number][]}
 */
function linesInBoth(a, from, to, b, bFrom, bTo) {
  /** Where a line is in a range, or -1 when it is there more than once. */
  const places = (/** @type {string[]} */ lines, /** @type {number} */ first, /** @type {number} */ end) => {
    /** @type {Map<string, number>} */
    const at = new Map();
    for (let line = first; line < end; line++) at.set(lines[line], at.has(lines[line]) ? -1 : line);
    return at;
  };
  const inB = places(b, bFrom, bTo);
  /** The last line of the best run of each length so far. @type {{ at: number, bAt: number, before: any }[]} */
  const runs = [];
  for (const [line, at] of places(a, from, to)) {
    const bAt = at < 0 ? -1 : (inB.get(line) ?? -1);
    if (bAt < 0) continue;
    let [low, high] = [0, runs.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (runs[middle].bAt < bAt) low = middle + 1;
      else high = middle;
    }
    runs[low] = { at, bAt, before: runs[low - 1] };
  }
  /** @type {[number, number][]} */
  const longest = [];
  for (let last = runs.at(-1); last; last = last.before) longest.push([last.at, last.bAt]);
  return longest.reverse();
}

/**
 * The changes of both sides in one text, or null when they do not fit: each side's changes stay where the lines of
 * `before` around them are. At least one line that neither side changed has to be between a change of the one and a
 * change of the other, except where both made the same one. The ends of lines do not count as a difference, and stay as
 * `hers` has them.
 * @param {string} before What both began with. @param {string} hers @param {string} theirs @returns {string | null}
 */
export function mergeLines(before, hers, theirs) {
  const own = hers.split("\n");
  const [old, mine, others] = [before.split("\n"), own, theirs.split("\n")].map((lines) =>
    lines.map((line, at) => (at < lines.length - 1 ? line.replace(/\r$/u, "") : line)),
  );
  const returns = own.filter((line, at) => at < own.length - 1 && line.endsWith("\r")).length;
  const end = returns * 2 > own.length - 1 ? "\r" : "";
  const changed = differences(old, mine);
  /** @type {Difference[]} */
  const taken = [];
  for (const other of differences(old, others)) {
    const touching = changed.filter(({ least, to }) => least <= other.to && other.least <= to);
    if (touching.length === 0) {
      taken.push(other);
      continue;
    }
    const [{ from, to, bFrom, bTo }] = touching;
    const same =
      touching.length === 1 &&
      from === other.from &&
      to === other.to &&
      bTo - bFrom === other.bTo - other.bFrom &&
      mine.slice(bFrom, bTo).every((line, at) => line === others[other.bFrom + at]);
    if (!same) return null;
  }
  /** @type {string[]} */
  const merged = [];
  /** Her lines up to one of hers, as they are. Her last one has no end of its own, and gets one if it is not the last. */
  const keep = (/** @type {number} */ from, /** @type {number} */ to) => {
    for (let at = from; at < to; at++) merged.push(at < own.length - 1 ? own[at] : own[at] + end);
  };
  // Where a line of `old` is in hers: her changes that are done with move it by `moved`.
  let [at, moved, next] = [0, 0, 0];
  for (const { from, to, bFrom, bTo } of taken) {
    for (; next < changed.length && changed[next].to <= from; next++) moved = changed[next].bTo - changed[next].to;
    keep(at, from + moved);
    for (const line of others.slice(bFrom, bTo)) merged.push(line + end);
    at = to + moved;
  }
  keep(at, own.length);
  const last = merged.length - 1;
  if (last >= 0 && end && merged[last].endsWith(end)) merged[last] = merged[last].slice(0, -1);
  return merged.join("\n");
}

/** A file as text, or null when it is none. @param {Uint8Array} bytes */
const asText = (bytes) => (isUtf8(bytes) && !bytes.includes(0) ? Buffer.from(bytes).toString() : null);

// ── On top of another version ──

/**
 * Puts what was changed in an earlier copy on top of the source of a new version. That source lies in a folder of its
 * own, checked against its list, and nothing else is in there yet. Nothing in it runs before this is done.
 *
 * Where the app's own file is the same in both versions, the changed one is taken whole. Where both changed it, the two
 * are merged by lines. What does not fit is left out: the folder has the new version's own file then, and LEFT_OUT has
 * the changed one, the one it was made from if there is one, and a list in `files.json`: what kind of change each was,
 * and whether the app still had the original.
 * @param {{ places: CopyPlaces, list: SourceList }} older @param {string} folder @param {SourceList} list
 * @param {AbortSignal} signal
 * @returns {Promise<{ changes: Change[], leftOut: string[], taken: string }>} `leftOut` has the paths that do not fit.
 */
export async function putBack(older, folder, list, signal) {
  const changes = await changesIn(older.places.folder, older.list, signal);
  const old = new Map(Object.entries(older.list.files));
  const now = new Map(Object.entries(list.files));
  /** The app's own file is another one in the new version, or it is not there any more. */
  const moved = (/** @type {string} */ path) => old.has(path) && now.get(path)?.[1] !== old.get(path)?.[1];
  const needed = changes.filter(({ path, kind }) => moved(path) || (kind === "other" && old.has(path)));
  // Without its archive, or with a damaged one, an earlier copy has no file as it was: what both changed does not fit.
  const originals = await readOriginals(
    older.places.archive,
    older.list,
    needed.map(({ path }) => path),
  ).catch(() => /** @type {Map<string, Buffer>} */ (new Map()));
  const own = join(LEFT_OUT, basename(older.places.folder));
  const before = join(older.places.folder, LEFT_OUT);
  // What an earlier update left out is still to be done. No link goes along.
  if ((await lstat(before).catch(() => null))?.isDirectory())
    await cp(before, join(folder, LEFT_OUT), {
      recursive: true,
      filter: async (from) => !(await lstat(from)).isSymbolicLink(),
    });

  /**
   * Puts a file in the new folder. Its bytes are on the disk then.
   * @param {string} path @param {Uint8Array} bytes @param {string} [flag] @param {number} [mode]
   */
  const write = async (path, bytes, flag = "w", mode = 0o644) => {
    const file = join(folder, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes, { flag, mode, flush: true });
  };
  /** Takes one change over. Returns whether it fits. @param {Change} change @param {Buffer | null} bytes Her file. */
  const take = async ({ path, kind, hash }, bytes) => {
    const theirs = now.get(path)?.[1];
    if (kind === "removed") {
      if (theirs === undefined) return true;
      if (moved(path)) return false;
      await rm(join(folder, path), { force: true });
      try {
        for (let above = dirname(path); above !== "."; above = dirname(above)) await rmdir(join(folder, above));
      } catch {
        // There is something in it. An empty one would be in the way of a file of hers with its name.
      }
      return true;
    }
    if (kind === "other" || !bytes) return false;
    if (theirs === hash) return true;
    if (kind === "added") {
      if (theirs !== undefined) return false;
      const { mode } = await stat(join(older.places.folder, path));
      try {
        await write(path, bytes, "wx", mode & 0o100 ? 0o755 : 0o644);
        return true;
      } catch (error) {
        // The new version has a file or a folder in the way, for this system: under this name in another case, too.
        if (["EEXIST", "ENOTDIR", "EISDIR"].includes(/** @type {any} */ (error)?.code)) return false;
        throw error;
      }
    }
    if (theirs === undefined) return false;
    if (moved(path)) {
      const original = originals.get(path);
      const texts = original && [original, bytes, await readFile(join(folder, path))].map(asText);
      const [base, mine, other] = texts ?? [];
      const merged = base != null && mine != null && other != null ? mergeLines(base, mine, other) : null;
      if (merged === null) return false;
      await write(path, Buffer.from(merged));
    } else await write(path, bytes);
    return true;
  };

  /** What was left out, by its path. @type {Map<string, { change: string, original?: string }>} */
  const leftOut = new Map();
  // What was removed goes first: something else of hers can be in its place.
  const inOrder = [...changes].sort((a, b) => Number(b.kind === "removed") - Number(a.kind === "removed"));
  for (const change of inOrder) {
    signal.throwIfAborted();
    const { path, kind } = change;
    const file = join(older.places.folder, path);
    const bytes = kind === "changed" || kind === "added" ? await readFile(file) : null;
    if (bytes && sha256(bytes) !== change.hash) throw new Error(`${path} was changed while the app read it`);
    if (await take(change, bytes)) continue;
    const link = kind === "other" ? await readlink(file).catch(() => null) : null;
    const changed = bytes ?? (link === null ? null : Buffer.from(`A link to ${link}\n`));
    if (changed) await write(join(own, "changed", path), changed);
    const original = originals.get(path);
    if (original) await write(join(own, "original", path), original);
    leftOut.set(path, {
      change: kind === "other" ? "link" : kind,
      ...(old.has(path) ? { original: original ? "kept" : "not available" } : {}),
    });
  }
  if (leftOut.size > 0) {
    const files = JSON.stringify(Object.fromEntries(leftOut), null, 2);
    await write(join(own, "files.json"), Buffer.from(`${files}\n`));
  }
  return { changes, leftOut: [...leftOut.keys()].sort(), taken: together(changes) };
}

// ── The earlier copy ──

/**
 * Takes out of an earlier copy what only its own version could use: its libraries and what was built. The new copy gets
 * pnpm's store from it, so that only the libraries that changed are downloaded. pnpm checks each file of it by its hash.
 * The source with the changes stays, and so do the list and the archive.
 * ponytail: the store goes from copy to copy and keeps the libraries of each version, so it grows with every update.
 * `pnpm store prune` would empty it on macOS, where nothing links to a file in it. Should it matter, begin with a new
 * store after so many updates.
 * @param {CopyPlaces} older @param {CopyPlaces} places
 */
export async function takeBuildOut(older, places) {
  const record = readRecord(older);
  if (!record) return;
  // For its own version of the app, if that is ever installed again: it has to be built then.
  const { problem: _, ...rest } = record;
  if (record.state !== "building") writeRecord(older, { ...rest, state: "building" });
  if (existsSync(older.store) && !existsSync(places.store)) renameTrying(older.store, places.store);
  for await (const { path, entry, made } of entries(older.folder))
    if (made && entry.isDirectory()) await remove(join(older.folder, path));
  const kept = [older.record, older.list, older.archive].map((file) => basename(file));
  for (const name of await readdir(older.own)) if (!kept.includes(name)) await remove(join(older.own, name));
}

/**
 * Once a copy has run, removes the earlier ones whose changes are all in it. One of which something was left out stays,
 * and so does one that was changed after its changes were taken. It stays too when the new copy did not build or start
 * at first: a repair can have taken a change out of that one. Cut off, this goes on the next time.
 * @param {CopyPlaces} places The copy that has run.
 * @returns {Promise<{ gone: string[], kept: { folder: string, why: string } | null }>} The folders that are gone, and the
 *   one that stays, with the reason for the log.
 */
export async function removeEarlier(places) {
  const home = dirname(places.folder);
  /** @type {CopyPlaces[]} */
  const going = [];
  /** @type {{ folder: string, why: string } | null} */
  let kept = null;
  for (let made = readRecord(places); made?.before;) {
    const older = placesIn(join(home, basename(made.before)));
    const record = readRecord(older);
    let why = "";
    if (made.leftOut) why = "some of its changes did not fit";
    else if (made.broke) why = "the new copy did not build or start at first, and a repair can have taken a change out";
    // Without its record it was on its way out already.
    else if (record) {
      const list = JSON.parse(await readFile(older.list, "utf8"));
      if (together(await changesIn(older.folder, list)) !== made.taken)
        why = "it was changed since, and those changes are not in the new copy";
    }
    if (why) {
      kept = { folder: older.folder, why };
      break;
    }
    // The earliest one first: a copy names the one before it.
    going.unshift(older);
    made = record;
  }
  for (const { folder, own } of going)
    // Each under a name that is no copy's, and the record first, so that a part of a copy is never taken for one.
    for (const path of [own, folder])
      if (existsSync(path)) renameTrying(path, join(home, `${NEW}${randomBytes(6).toString("hex")}`));
  await removeLeftovers(home);
  const record = readRecord(places);
  if (record) {
    const { before: _, leftOut: __, taken: ___, broke: ____, ...rest } = record;
    writeRecord(places, rest);
  }
  return { gone: going.map(({ folder }) => folder), kept };
}
