// @ts-check
// Moving the installed app's data folder to another place (#11270, desktop/README.md "Moving the data folder"). It
// uses the first run's checked copy (take-over.mjs): the data is copied into a folder beside the new place, every file
// is checked, and one rename puts the copy in place. Nothing in the old folder is written to, moved or deleted until
// the person says that it may go, which main.mjs asks once the server runs on the new folder. removeFolder is the only
// thing here that deletes, and it never follows a link. This file has no Electron imports: main.mjs asks the questions,
// has the words, and stops and starts the server.
import { randomBytes, randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { lstat, readdir, readlink, realpath, rmdir, stat, symlink, unlink } from "node:fs/promises";
import { hostname } from "node:os";
import { basename, dirname, isAbsolute, join, normalize, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  APP_OWN,
  copyPlanned,
  envLine,
  freeSpace,
  FROM_ROOT,
  FROM_SERVER,
  holdsLease,
  isInside,
  leaseOwner,
  leaseRecord,
  overlap,
  PROGRAMS,
  renameTrying,
  roomNeeded,
  SERVER_LINK,
  syncCopy,
  syncRenames,
  TakeOverError,
  walk,
  withLinksResolved,
  withoutCase,
} from "./take-over.mjs";

/**
 * @typedef {import("./take-over.mjs").CopyPlan} CopyPlan
 * @typedef {{ bytes: number, files: number, links: string[], newest: number }} Measured newest: when a file in it was
 *   last written to, leaving out the logs and the store's writer lease.
 * @typedef {{ reason: "same-place", folder: string, current: string }
 *   | { reason: "in-program", folder: string, program: string }
 *   | { reason: "in-downloads", folder: string, downloads: string }
 *   | { reason: "in-copies", folder: string, copies: string }
 *   | { reason: "unreadable", folder: string, detail: string }
 *   | { reason: "unwritable", folder: string, detail: string }
 *   | { reason: "environment", key: string, value: string }
 *   | { reason: "no-room", needed: number, free: number }
 *   | { reason: "room-unknown", detail: string }} PlaceRefusal
 * @typedef {{ path: string, token: unknown }} Lease A store's .writer-lease folder, and the token of who took it.
 * @typedef {{ folder: string, offer: string, empty: boolean }} PlaceOffer A new folder in the chosen one, which cannot
 *   hold the data itself: it is not empty, or it is empty but nothing can be renamed onto it (the top of a drive).
 */

/** The folder the app offers to make in a chosen folder that cannot hold the data itself. */
const NEW_FOLDER = "Marinara Engine Data";
/** Settings that name a path, which a relative one starts at the data folder. */
const PATHS = new Set([...FROM_ROOT, ...FROM_SERVER, "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR"]);

/** The program pip makes for the optional background remover (packages/server/src/platform/background-remover.ts). */
const LAUNCHER = /^background-remover\/\.venv\/(?:bin|Scripts)\/backgroundremover(?:\.exe)?$/u;

/** A path with its links resolved, and its case where that does not count, to compare with another. @param {string} path */
const real = (path) => withoutCase(withLinksResolved(path));

const messageOf = (/** @type {unknown} */ error) => String(/** @type {Error} */ (error)?.message ?? error);

/**
 * Why the app cannot use a data folder it remembers, or null when it can: it is not there, it cannot be read, or it
 * holds no data (an empty mount point stays behind when a drive is not connected).
 * @param {string} folder
 * @returns {{ reason: "empty" | "missing" | "unreadable", detail?: string } | null}
 */
export function folderProblem(folder) {
  try {
    return readdirSync(folder).some((name) => !APP_OWN.has(name)) ? null : { reason: "empty" };
  } catch (error) {
    const { code } = /** @type {NodeJS.ErrnoException} */ (error);
    return code === "ENOENT" ? { reason: "missing" } : { reason: "unreadable", detail: messageOf(error) };
  }
}

/**
 * The rest of a path below `folder` ("" for the folder itself), or null when it is outside: by the paths alone, then
 * with links resolved.
 * @param {string} folder
 * @param {string} path
 */
export function placeIn(folder, path) {
  for (const real of [resolve, withLinksResolved]) {
    const [outer, inner] = [real(folder), real(path)];
    if (isInside(withoutCase(inner), withoutCase(outer))) return inner.slice(outer.length);
  }
  return null;
}

/**
 * The links directly in a folder, a Windows junction included, and where each leads: its real place, or for a broken one
 * the place it names, where something could be later. It reads the folder's list and looks at its links, and it opens
 * nothing behind them. Windows lists a file that is kept in the cloud as a link too, whose real place is its own. A folder
 * that is not there has no links; one that cannot be read throws, and so does a link that cannot be followed.
 * @param {string} folder
 */
export function linksIn(folder) {
  /** @type {import("node:fs").Dirent[]} */
  let entries = [];
  try {
    entries = readdirSync(folder, { withFileTypes: true });
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT") throw error;
  }
  return entries
    .filter((entry) => entry.isSymbolicLink())
    .map(({ name }) => {
      const link = join(folder, name);
      try {
        return { link, path: realpathSync.native(link) };
      } catch (error) {
        const { code = "" } = /** @type {NodeJS.ErrnoException} */ (error);
        if (!["ENOENT", "ENOTDIR", "ELOOP"].includes(code)) throw error;
        return { link, path: resolve(folder, readlinkSync(link)) };
      }
    });
}

/**
 * Everything a folder holds, for the messages. The server may be running, so a file that goes away meanwhile is not
 * counted. Links are listed, except the ones the server makes itself, and never followed.
 * @param {string} folder
 * @returns {Promise<Measured>}
 */
export async function measure(folder) {
  /** @type {Measured} */
  const found = { bytes: 0, files: 0, links: [], newest: 0 };
  const look = async (/** @type {string} */ at, /** @type {string} */ below) => {
    for (const name of await readdir(at).catch(() => [])) {
      const stats = await lstat(join(at, name)).catch(() => null);
      if (stats?.isDirectory()) await look(join(at, name), `${below}${name}/`);
      else if (stats?.isSymbolicLink()) found.links.push(...(SERVER_LINK.test(below + name) ? [] : [below + name]));
      else if (stats) {
        found.files++;
        found.bytes += stats.size;
        if (!/^logs\/|(?:^|\/)\.writer-lease\//u.test(below)) found.newest = Math.max(found.newest, stats.mtimeMs);
      }
    }
  };
  await look(folder, "");
  return found;
}

/** Whether a relative path starts by leaving its folder, even when it comes back (../data/x). @param {string} path */
const leaves = (path) => /^\.\.(?:[\\/]|$)/u.test(normalize(path));

/** Why no folder can be made in this one, or null: it makes one and removes it. @param {string} folder */
function cannotMakeFolderIn(folder) {
  try {
    rmdirSync(mkdtempSync(join(folder, ".marinara-")));
    return null;
  } catch (error) {
    return messageOf(error);
  }
}

/**
 * Checks a folder the person chose as the new place, before anything stops or is copied: the folder itself when it is
 * empty (or not there yet), a new folder in it to offer when it cannot hold the data itself, or why it cannot be used.
 * @param {string} picked
 * @param {object} app
 * @param {string} app.dataDir the data folder in use
 * @param {string} app.storageDir the store's folder, which FILE_STORAGE_DIR can put outside it
 * @param {string} app.programFolder
 * @param {string} app.downloads the updater's folder, where the app deletes files (removeDownload in updates.mjs)
 * @param {NodeJS.ProcessEnv} app.env
 * @param {string[]} [app.copies] the folders of source mode's and the release channels' copies, where the app deletes
 *   folders it made
 * @returns {Promise<{ refusal: PlaceRefusal } | PlaceOffer | { to: string, size: Measured }>}
 */
export async function prepareMove(picked, { dataDir, storageDir, programFolder, downloads, env, copies = [] }) {
  let to = resolve(picked);
  // A link to a folder: the folder itself, because the copy is renamed onto it.
  if ((await lstat(to).catch(() => null))?.isSymbolicLink()) to = await realpath(to).catch(() => to);
  if (overlap(to, dataDir)) return { refusal: { reason: "same-place", folder: to, current: dataDir } };
  if (placeIn(storageDir, to) !== null) {
    return { refusal: { reason: "same-place", folder: to, current: storageDir } };
  }
  if (placeIn(programFolder, to) !== null) {
    return { refusal: { reason: "in-program", folder: to, program: programFolder } };
  }
  if (placeIn(downloads, to) !== null) return { refusal: { reason: "in-downloads", folder: to, downloads } };
  const within = copies.find((folder) => placeIn(folder, to) !== null);
  if (within) return { refusal: { reason: "in-copies", folder: to, copies: within } };
  const beside = dirname(to);
  /** @type {string[] | null} */
  let names = null;
  // The copy is made beside the new place and renamed onto it, which the top of a drive does not allow.
  let top = beside === to;
  try {
    names = await readdir(to);
    top ||= (await stat(to)).dev !== (await stat(beside)).dev || cannotMakeFolderIn(beside) !== null;
  } catch (error) {
    if (names || /** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT") {
      return { refusal: { reason: "unreadable", folder: to, detail: messageOf(error) } };
    }
  }
  if (names) {
    if (names.length > 0 || top) {
      const detail = cannotMakeFolderIn(to);
      if (detail) return { refusal: { reason: "unwritable", folder: to, detail } };
      let offer = join(to, NEW_FOLDER);
      for (let next = 2; existsSync(offer); next++) offer = join(to, `${NEW_FOLDER} ${next}`);
      return { folder: to, offer, empty: names.length === 0 };
    }
  } else {
    const detail = cannotMakeFolderIn(beside);
    if (detail) return { refusal: { reason: "unwritable", folder: beside, detail } };
  }
  // A path in the environment that would name another place afterwards: only the person can change it.
  for (const key of PATHS) {
    const value = env[key];
    if (value !== undefined && movedValue(key, value, dataDir, to) !== value) {
      return { refusal: { reason: "environment", key, value } };
    }
  }
  const size = await measure(dataDir);
  const noRoom = await roomRefusal(size.bytes, to);
  return noRoom ? { refusal: noRoom } : { to, size };
}

/**
 * Why the disk of the new place cannot take a copy of this size, or null.
 * @param {number} bytes
 * @param {string} to
 * @returns {Promise<PlaceRefusal | null>}
 */
export async function roomRefusal(bytes, to) {
  try {
    const [needed, free] = [roomNeeded(bytes), await freeSpace(dirname(to))];
    return free < needed ? { reason: "no-room", needed, free } : null;
  } catch (error) {
    return { reason: "room-unknown", detail: messageOf(error) };
  }
}

/**
 * Everything the move copies: the whole data folder with its .env and its logs. Left out are the store's writer lease,
 * the packages' runtime copies and their links to the server's node_modules, which the server makes again, and the
 * background remover's launcher, which has the old folder's path in it: without it the server runs the same program
 * through its Python. Every file is read back and compared, not only the store's as in the first run, because the old
 * folder may be removed after it. The server must have stopped. `newest` tells later whether the folder changed since.
 * @param {string} dataDir
 * @param {string} storageDir
 * @returns {Promise<CopyPlan & { newest: number }>}
 */
export async function planMove(dataDir, storageDir) {
  const { newest } = await measure(dataDir);
  /** @type {CopyPlan & { newest: number }} */
  const plan = { folders: [], files: [], links: [], others: [], bytes: 0, newest };
  const lease = join(storageDir, ".writer-lease");
  await walk(
    dataDir,
    "",
    plan,
    (to, from) => to === "capability-runtime-snapshots" || from === lease || LAUNCHER.test(to),
  );
  for (const file of plan.files) file.hashed = true;
  return plan;
}

/**
 * Makes the folder beside the new place that the copy goes into until it is whole. It is always a new one with a random
 * name, so a later start that removes it by that name cannot take another folder.
 * @param {string} to
 */
export function makeCopyFolder(to) {
  const folder = `${to}.incoming-${randomBytes(6).toString("hex")}`;
  mkdirSync(folder, { mode: 0o700 });
  return folder;
}

/** Whether a path the settings file remembers can be a folder that makeCopyFolder made. @param {string} path */
export const isCopyFolder = (path) => /\.incoming-[0-9a-f]{12}$/u.test(path);

/**
 * Whether another Engine may have the old store open, which keeps it from being removed. The lease of another computer
 * (the folder can be on a shared drive) says nothing that this one can check, so it counts. The lease of the running
 * server says which computer this is.
 * @param {string} store
 * @param {string} storeInUse
 */
function mayBeOpen(store, storeInUse) {
  // The server makes this folder before the file in it, and removes both when it stops.
  if (!existsSync(join(store, ".writer-lease"))) return false;
  const host = leaseOwner(store)?.hostId;
  return !host || host !== leaseOwner(storeInUse)?.hostId || holdsLease({ storageDir: store });
}

/**
 * Takes the writer leases of the stores in an old data folder, so no Engine can open one while the folder is removed.
 * Returns the leases, or null when an Engine may have a store open. The record is one the server reads
 * (packages/server/src/platform/writer-lease.ts, version 2: a process of this computer), so after a crash both the next
 * start and a server can tell that nobody holds it.
 * @param {string} folder
 * @param {string[]} stores where the old folder's store can be; one that is elsewhere or not there needs no lease
 * @param {string} storeInUse
 * @returns {Lease[] | null}
 */
export function takeLeases(folder, stores, storeInUse) {
  // With links resolved: a store behind a link stays, and the new folder's link may lead to the same one.
  const there = stores.filter((store) => existsSync(store) && isInside(real(store), real(folder)));
  // One store can have two names, by a link or by case.
  const inside = [...new Map(there.map((store) => [withLinksResolved(store), store])).values()];
  // Only the link goes when the data folder is one, so nothing is written behind it.
  if (lstatSync(folder).isSymbolicLink()) return inside.some((store) => mayBeOpen(store, storeInUse)) ? null : [];
  /** @type {Lease[]} */
  const taken = [];
  try {
    for (const store of inside) {
      const lease = join(store, ".writer-lease");
      try {
        mkdirSync(lease);
      } catch (error) {
        if (/** @type {NodeJS.ErrnoException} */ (error).code !== "EEXIST") throw error;
        const token = leaseOwner(store)?.token;
        // One that a crash left is removed. Without a token it may be a new one, whose record is still to come.
        if (!token || mayBeOpen(store, storeInUse) || !removeLease({ path: lease, token })) {
          releaseLeases(taken);
          return null;
        }
        mkdirSync(lease);
      }
      const token = randomUUID();
      const owner = {
        version: 2,
        pid: process.pid,
        hostId: leaseOwner(storeInUse)?.hostId ?? null,
        hostname: hostname(),
        token,
        acquiredAt: new Date().toISOString(),
      };
      try {
        writeFileSync(join(lease, "owner.json"), JSON.stringify(owner));
      } catch (error) {
        // Without its record nobody could tell later whose it is.
        rmSync(lease, { recursive: true, force: true });
        throw error;
      }
      taken.push({ path: lease, token });
    }
    return taken;
  } catch (error) {
    releaseLeases(taken);
    throw error;
  }
}

/**
 * Removes a lease, unless another Engine has taken the store meanwhile. As the server does (releaseWriterLease),
 * it looks whose the lease is, moves it aside and looks again, so a new one is never removed. Returns whether it was
 * still this one.
 * @param {Lease} lease
 */
function removeLease({ path, token }) {
  if (leaseRecord(path)?.token !== token) return false;
  const aside = `${path}.released-${randomUUID()}`;
  renameSync(path, aside);
  if (leaseRecord(aside)?.token !== token) {
    if (!existsSync(path)) renameSync(aside, path);
    return false;
  }
  rmSync(aside, { recursive: true });
  return true;
}

/** Gives back the leases that are still there. @param {Lease[]} leases */
export function releaseLeases(leases) {
  for (const lease of leases) {
    try {
      removeLease(lease);
    } catch {
      // Gone with the folder. One that cannot be removed is taken over by a server once this process is gone.
    }
  }
}

/**
 * Copies the data folder into `copy`, checks it and writes it through to the disk, ready for putMoveInPlace. Links are
 * made again. A path into the old folder, in a link, in the .env or in a Python environment's pyvenv.cfg (the local
 * model runtimes), names the same file in the new one. Returns the .env settings that changed. Throws when anything
 * fails or `signal` cancels it; the caller removes `copy`.
 * @param {object} move
 * @param {CopyPlan} move.plan
 * @param {string} move.from
 * @param {string} move.to
 * @param {string} move.copy
 * @param {string} move.storageDir
 * @param {(text: string) => Record<string, string>} move.parse the server's own .env reader
 * @param {AbortSignal} move.signal
 * @param {(copied: { bytes: number, files: number }) => void} move.onProgress
 */
export async function copyDataFolder({ plan, from, to, copy, storageDir, parse, signal, onProgress }) {
  // First, because it can fail.
  const settings = movedSettingsFile(from, to, parse);
  await copyPlanned(plan, copy, signal, onProgress);
  for (const link of plan.links) await makeLinkAgain(link, { from, to, copy });
  for (const file of plan.files) {
    if (basename(file.to) !== "pyvenv.cfg") continue;
    const path = join(copy, ...file.to.split("/"));
    const before = readFileSync(path, "utf8");
    const after = movedPythonHome(before, from, to);
    if (after !== before) writeFileSync(path, after);
  }
  if (settings) writeFileSync(join(copy, settings.file), settings.text);
  await syncCopy(plan, copy, [], signal);
  // A last look: an Engine started on the old folder meanwhile may have written after its files were copied.
  if (holdsLease({ storageDir })) throw new TakeOverError("started");
  signal.throwIfAborted();
  return settings?.changed ?? [];
}

/**
 * Makes a link of the old folder again in the copy. One that points into the old folder points into the new one, and
 * one that points out of it keeps its target. On Windows a link to a folder becomes a junction, which needs no
 * administrator and an absolute path.
 * @param {string} link
 * @param {{ from: string, to: string, copy: string }} move
 */
async function makeLinkAgain(link, { from, to, copy }) {
  const path = join(from, ...link.split("/"));
  const named = await readlink(path);
  const target = resolve(dirname(path), named);
  const inside = placeIn(from, target);
  const file = (await stat(path).catch(() => null))?.isFile() ?? false;
  const junction = process.platform === "win32" && !file;
  const renamed = isAbsolute(named) || junction || leaves(join(dirname(link), named));
  const again = inside === null ? target : renamed ? join(to, inside) : named;
  await symlink(again, join(copy, ...link.split("/")), junction ? "junction" : "file");
}

/**
 * Where a path of a setting has to point after the move: one into the old folder to the same file in the new one, and
 * a relative one that leads out of the old folder, where it started, to the same place in full. Everything else stays.
 * @param {string} key
 * @param {string} path
 * @param {string} from
 * @param {string} to
 */
function movedPath(key, path, from, to) {
  const absolute = isAbsolute(path);
  // A program named without a folder is found on PATH.
  if (!absolute && (!PATHS.has(key) || (PROGRAMS.has(key) && !/[\\/]/u.test(path)))) return path;
  const inside = placeIn(from, resolve(from, path));
  if (inside !== null) return absolute || leaves(path) ? join(to, inside) : path;
  return absolute ? path : resolve(from, path);
}

/** @param {string} key @param {string} value @param {string} from @param {string} to */
function movedValue(key, value, from, to) {
  return (key === "IMPORT_ALLOWED_ROOTS" ? value.split(",") : [value])
    .map((part) => {
      const moved = movedPath(key, part.trim(), from, to);
      return moved === part.trim() ? part : moved;
    })
    .join(",");
}

/**
 * The .env after the move, and which file in the data folder it is, because the .env can be a link: null when nothing
 * in it changes. A file outside the folder is not the app's to change, so the move fails when it would have to.
 * @param {string} from
 * @param {string} to
 * @param {(text: string) => Record<string, string>} parse
 */
function movedSettingsFile(from, to, parse) {
  const named = join(from, ".env");
  if (!existsSync(named)) return null;
  const file = realpathSync(named);
  const { text, changed } = movedSettings(readFileSync(file, "utf8"), from, to, parse);
  if (changed.length === 0) return null;
  const inside = placeIn(from, file);
  if (inside === null) {
    throw new TakeOverError("env-is-link", file, changed.join(", "));
  }
  return { file: inside, text, changed };
}

/**
 * The .env after the move: every line stays as it is, except one whose path would name another place (movedPath).
 * @param {string} text
 * @param {string} from
 * @param {string} to
 * @param {(text: string) => Record<string, string>} parse
 */
function movedSettings(text, from, to, parse) {
  /** @type {string[]} */
  const changed = [];
  for (const [key, value] of Object.entries(parse(text))) {
    const moved = movedValue(key, value, from, to);
    if (moved === value) continue;
    const line = envLine(key, moved);
    const lines = new RegExp(`^[ \\t]*(?:export[ \\t]+)?${key.replaceAll(".", "\\.")}[ \\t]*[=:].*$`, "gmu");
    if (line) text = text.replace(lines, () => line);
    // A line the server would read as something else could make it start on an empty store.
    if (!line || parse(text)[key] !== moved) throw new TakeOverError("env-line-kept", "", key);
    changed.push(key);
  }
  return { text, changed };
}

/**
 * A Python environment's pyvenv.cfg with its paths into the old folder pointing into the new one. Each value is one
 * path, except `command`, the command line that made the environment, which can name the folder anywhere.
 * @param {string} text
 * @param {string} from
 * @param {string} to
 */
function movedPythonHome(text, from, to) {
  const escaped = from.replace(/[\\^$.*+?()[\]{}|]/gu, "\\$&");
  const named = new RegExp(`(?<=^|[\\s"'=])${escaped}(?=[\\\\/\\s"']|$)`, "gu");
  return text.replace(
    /^([\w-]+)([ \t]*=[ \t]*)(.+)$/gmu,
    (_line, key, equals, value) =>
      key + equals + (key === "command" ? value.replace(named, () => to) : movedPath("", value, from, to)),
  );
}

/**
 * Puts the whole, checked copy in the new place with one rename. A folder that is there must still be empty: removing
 * it fails otherwise.
 * @param {string} copy
 * @param {string} to
 */
export function putMoveInPlace(copy, to) {
  const chosen = existsSync(to);
  if (chosen) rmdirSync(to);
  try {
    renameTrying(copy, to);
  } catch (error) {
    if (chosen) mkdirSync(to);
    throw error;
  }
  syncRenames(dirname(to));
}

/**
 * Removes a folder and everything in it, and nothing outside it: a link is removed without looking at what it points
 * to (the folder itself too, when it is one), and another drive mounted inside is left. It goes on after a failure.
 * The leases go after everything else, so no Engine opens a store that is half gone. Returns null when the folder is
 * gone, or the error for the first thing that could not be removed.
 * @param {string} folder
 * @param {Lease[]} [leases]
 * @returns {Promise<unknown>}
 */
export async function removeFolder(folder, leases = []) {
  /** @type {unknown} */
  let failure = null;
  const { dev } = await lstat(folder);
  const last = leases.map(({ path }) => real(path));
  /** @param {string} path @param {string} at the same path as `real` gives it: no link is followed below the folder */
  const remove = async (path, at) => {
    try {
      const stats = await lstat(path);
      if (!stats.isDirectory()) return await trying(() => unlink(path));
      if (stats.dev !== dev) throw new TakeOverError("other-drive", path);
      const holdsOne = (/** @type {string} */ name) =>
        last.some((lease) => isInside(lease, join(at, withoutCase(name))));
      const names = await readdir(path);
      for (const name of [...names.filter((name) => !holdsOne(name)), ...names.filter(holdsOne)]) {
        await remove(join(path, name), join(at, withoutCase(name)));
      }
      await trying(() => rmdir(path));
    } catch (error) {
      failure ??= error;
    }
  };
  await remove(folder, real(folder));
  return failure;
}

/** On Windows a scanner can hold a file a moment, so it is tried again for up to a second. @param {() => Promise<void>} action */
async function trying(action) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await action();
    } catch (error) {
      const code = /** @type {NodeJS.ErrnoException} */ (error).code ?? "";
      if (process.platform !== "win32" || attempt >= 10 || !["EPERM", "EBUSY", "EACCES"].includes(code)) throw error;
      await sleep(100);
    }
  }
}
