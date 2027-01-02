// @ts-check
// Source mode's files (README, "Source mode"): the list of source files that a packaged app carries, the check of a
// downloaded archive against it, pnpm, the install and the build of a copy, and where a copy is on the disk.
// source-mode.mjs has the requests, the windows and the person's switch, and source-changes.mjs what happens to a changed
// copy after an update of the app. package.mjs writes the list with listSource.
// The app loads this only once source mode is used.
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { chmod, mkdir, open, readdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { pipeline, Readable } from "node:stream";
import { stripVTControlCharacters } from "node:util";
import { createGunzip, gunzipSync } from "node:zlib";
import { renameTrying } from "./take-over.mjs";

const MIB = 1024 * 1024;
/** The list's name beside this file in a packaged app. A checkout has none, and no source mode. */
export const LIST_FILE = "source-files.json";
/**
 * The folder in a copy with the changes of an earlier copy that did not fit, for Professor Mari to make again. No package
 * is in it, so no build and no lint looks there, and the next update takes it along as it is.
 */
export const LEFT_OUT = "left-out-changes";
/** The two places of the storage format in the source: the launchers read the first, and the store writes the second. */
const FORMAT_FILE = "storage-format.json";
const STORE_FILE = "packages/server/src/db/file-backed-store.ts";
const BUILT_STORE_FILE = "packages/server/dist/db/file-backed-store.js";
/** GitHub's archives of this repository, each by its full commit. */
export const ARCHIVES = "https://codeload.github.com/Pasta-Devs/Marinara-Engine/tar.gz/";
export const REGISTRY = "https://registry.npmjs.org/";
const INSTALL_LIMIT_MS = 2 * 60 * 60_000;
const BUILD_LIMIT_MS = 60 * 60_000;

/**
 * @typedef {"no-list" | "no-room" | "room-unknown" | "offline" | "not-found" | "busy" | "answer" | "different" | "pnpm" |
 *   "install" | "build" | "cancelled" | "cut-off" | "stopped" | "late" | "blocked" | "storage" | "gone" | "other-version" |
 *   "does-not-fit" | "no-earlier-list" | "other"} SourceReason
 */
/** Why source mode stopped: source-mode.mjs has the sentence for each reason, and the detail goes to the log. */
export class SourceError extends Error {
  /** @param {SourceReason} reason @param {string} [detail] @param {Record<string, string | number>} [values] */
  constructor(reason, detail = "", values = {}) {
    super(detail);
    this.reason = reason;
    this.values = values;
  }
}

// ── The archive and the list ──

/**
 * The source files of the commit the app was made from, by path from the repository's root: each one's size and the
 * SHA-256 of its bytes as an archive of the commit has them. The storage format is that of the app's own Engine, and
 * download is the size of the archive as GitHub sends it, about. A release channel's list (channel-mode.mjs) comes from
 * GitHub's tree of the commit instead: `hash` is "git-blob" then, and each file has the size and the SHA-1 that git
 * stores for it (gitBlobHash).
 * @typedef {{ version: string, commit: string, bytes: number, storageFormat?: number, download?: number,
 *   hash?: "git-blob", files: Record<string, [size: number, hash: string]> }} SourceList
 */

export const sha256 = (/** @type {Uint8Array} */ bytes) => createHash("sha256").update(bytes).digest("hex");
/** The id git gives a file's bytes, as a tree lists it. @param {Uint8Array} bytes */
export const gitBlobHash = (bytes) => createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
/**
 * A file as git stores it, from its bytes in an archive. .gitattributes has *.bat checked out with CRLF, and the archive
 * has them so too: git stores them with LF. Every other file is stored as the archive has it (`* text=auto eol=lf`).
 * @param {string} path @param {Uint8Array} bytes
 */
export function asStored(path, bytes) {
  if (!path.endsWith(".bat")) return bytes;
  return Buffer.from(Buffer.from(bytes).toString("latin1").replaceAll("\r\n", "\n"), "latin1");
}
/**
 * Whether bytes from an archive are the file that the list names: its size and its hash.
 * @param {SourceList} list @param {string} path @param {Uint8Array} bytes @param {[number, string]} listed
 */
function matches(list, path, bytes, [size, hash]) {
  if (list.hash !== "git-blob") return bytes.length === size && sha256(bytes) === hash;
  const stored = asStored(path, bytes);
  return stored.length === size && gitBlobHash(stored) === hash;
}
const TAR_BLOCK = 512;

/**
 * The entries of a tar archive, as git archive and npm write them, in order. An entry's bytes come from its read(), and
 * are passed over without it.
 * @param {AsyncIterable<Uint8Array>} chunks
 * @param {number} limit The most bytes to read: a small download can unpack into any number.
 */
export async function* tarEntries(chunks, limit) {
  const source = chunks[Symbol.asyncIterator]();
  /** @type {Uint8Array[]} */
  let parts = [];
  let held = 0;
  let total = 0;
  /** @param {string} problem @returns {never} */
  const refuse = (problem) => {
    throw new SourceError("different", problem);
  };
  const take = async (/** @type {number} */ size) => {
    while (held < size) {
      const { done, value } = await source.next();
      if (done) refuse("the archive ends too early");
      parts.push(value);
      held += value.length;
      total += value.length;
      if (total > limit) refuse(`the archive holds more than ${limit} bytes`);
    }
    const [first] = parts;
    const all = parts.length === 1 ? Buffer.from(first.buffer, first.byteOffset, first.length) : Buffer.concat(parts);
    parts = [all.subarray(size)];
    held -= size;
    return all.subarray(0, size);
  };
  /** The path that a pax header gives the next entry, when it is too long for the entry's own header. */
  let longPath = "";
  try {
    for (;;) {
      const header = await take(TAR_BLOCK);
      if (header.every((byte) => byte === 0)) return;
      const text = (/** @type {number} */ from, /** @type {number} */ length) =>
        header.toString("utf8", from, from + length).split("\0", 1)[0];
      const number = (/** @type {number} */ from, /** @type {number} */ length) => {
        const digits = text(from, length).trim();
        return /^[0-7]+$/u.test(digits) ? Number.parseInt(digits, 8) : refuse("a header of the archive is unreadable");
      };
      const sum = header.reduce((all, byte, at) => all + (at >= 148 && at < 156 ? 32 : byte), 0);
      if (number(148, 8) !== sum) refuse("a header of the archive is damaged");
      const size = number(124, 12);
      const type = String.fromCharCode(header[156] || 48);
      const padded = Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;
      if (type === "g" || type === "x") {
        if (size > MIB) refuse("a header of the archive is too large");
        const records = (await take(padded)).toString("utf8", 0, size);
        if (type === "x") longPath = /^\d+ path=(.*)$/mu.exec(records)?.[1] ?? "";
        continue;
      }
      const folder = text(257, 6) === "ustar" ? text(345, 155) : "";
      let left = padded;
      yield {
        path: longPath || (folder ? `${folder}/${text(0, 100)}` : text(0, 100)),
        kind: type === "0" ? "file" : type === "5" ? "folder" : "other",
        size,
        executable: (number(100, 8) & 0o100) !== 0,
        async read() {
          left = 0;
          return (await take(padded)).subarray(0, size);
        },
      };
      longPath = "";
      for (; left > 0; left -= Math.min(left, MIB)) await take(Math.min(left, MIB));
    }
  } finally {
    await source.return?.();
  }
}

/** An entry's path below the archive's one top folder, or null when that is not a place inside it. @param {string} path */
export function pathInside(path) {
  const parts = path.split("/");
  const plain = parts.every((part) => part !== "" && part !== "." && part !== ".." && !/[\\:\0]/u.test(part));
  return plain && parts.length > 1 ? parts.slice(1).join("/") : null;
}

/**
 * The list of a commit's files, from its archive. package.mjs reads git archive with the same reader as the app reads
 * GitHub's archive of the commit, so both see the bytes that .gitattributes gives a file.
 * @param {AsyncIterable<Uint8Array>} chunks @param {string} version @param {string} commit
 * @returns {Promise<SourceList>}
 */
export async function listSource(chunks, version, commit) {
  /** @type {SourceList} */
  const list = { version, commit, bytes: 0, files: {} };
  for await (const entry of tarEntries(chunks, Number.POSITIVE_INFINITY)) {
    if (entry.kind === "folder") continue;
    const path = pathInside(entry.path);
    if (entry.kind !== "file" || path === null)
      throw new Error(`${entry.path} is no plain file: source mode takes none`);
    const bytes = await entry.read();
    list.files[path] = [bytes.length, sha256(bytes)];
    list.bytes += bytes.length;
    if (path === FORMAT_FILE) list.storageFormat = JSON.parse(bytes.toString()).storageFormat;
  }
  return list;
}

/** The list a packaged app carries, or null in a checkout. @param {string} folder @returns {SourceList | null} */
export function readList(folder) {
  try {
    return JSON.parse(readFileSync(join(folder, LIST_FILE), "utf8"));
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return null;
    throw error;
  }
}

/**
 * The most bytes that an archive of the source can unpack into. Each file has a header and padding, and some have a pax
 * header; the folders have headers too.
 * @param {SourceList} list
 */
const mostBytes = ({ bytes, files, hash }) =>
  // A .bat file has a CR more on each line in the archive than git's size says: twice the size covers it.
  bytes * (hash === "git-blob" ? 2 : 1) + Object.keys(files).length * 8 * TAR_BLOCK + MIB;

/**
 * Unpacks an archive of the source into an empty folder and checks it against the list: exactly the listed files, each
 * with its size and hash. An entry is checked before it is written, so nothing lands outside the folder, no link is made
 * and nothing unlisted is kept. Any difference throws, and the caller removes the folder.
 * @param {AsyncIterable<Uint8Array>} chunks @param {SourceList} list @param {string} folder
 * @param {(bytes: number) => void} [onProgress]
 */
export async function unpackSource(chunks, list, folder, onProgress = () => {}) {
  const wanted = new Map(Object.entries(list.files));
  let done = 0;
  for await (const entry of tarEntries(chunks, mostBytes(list))) {
    if (entry.kind === "folder") continue;
    const path = pathInside(entry.path);
    if (path === null || entry.kind !== "file")
      throw new SourceError("different", `${entry.path} is no file of the source`);
    const listed = wanted.get(path);
    if (listed === undefined) throw new SourceError("different", `${path} is not in the list, or is there twice`);
    const [size] = listed;
    // The size of a .bat file in a channel's list is git's, without its CRs.
    const sized = list.hash === "git-blob" && path.endsWith(".bat") ? entry.size >= size : entry.size === size;
    if (!sized) throw new SourceError("different", `${path} has ${entry.size} bytes instead of ${size}`);
    const bytes = await entry.read();
    if (!matches(list, path, bytes, listed)) throw new SourceError("different", `${path} has another hash`);
    wanted.delete(path);
    const target = join(folder, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: "wx", mode: entry.executable ? 0o755 : 0o644 });
    onProgress((done += size));
  }
  const [missing] = wanted.keys();
  if (missing !== undefined) throw new SourceError("different", `${missing} is missing, of ${wanted.size}`);
}

/**
 * Writes an archive into a file as it arrives. More bytes than the source has without packing are no archive of it.
 * @param {AsyncIterable<Uint8Array>} chunks @param {SourceList} list @param {string} file
 * @param {(bytes: number) => void} [onProgress]
 */
export async function saveArchive(chunks, list, file, onProgress = () => {}) {
  const limit = mostBytes(list);
  const written = await open(file, "wx");
  try {
    let bytes = 0;
    for await (const chunk of chunks) {
      bytes += chunk.length;
      if (bytes > limit) throw new SourceError("different", `the download holds more than ${limit} bytes`);
      await written.appendFile(chunk);
      onProgress(bytes);
    }
    await written.sync();
  } finally {
    await written.close();
  }
}

/** The unpacked bytes of an archive on the disk. Errors of reading and of unpacking reach the reader. @param {string} file */
export const unpacked = (file) => pipeline(createReadStream(file), createGunzip(), () => {});

/**
 * Files as the app's version has them, from the archive that a copy was made from, by path. Each has to match the list.
 * Without the archive there are none, and the others of the archive are passed over.
 * @param {string} archive @param {SourceList} list @param {string[]} paths @returns {Promise<Map<string, Buffer>>}
 */
export async function readOriginals(archive, list, paths) {
  const wanted = new Set(paths);
  /** @type {Map<string, Buffer>} */
  const found = new Map();
  if (wanted.size === 0 || !existsSync(archive)) return found;
  for await (const entry of tarEntries(unpacked(archive), mostBytes(list))) {
    const path = entry.kind === "file" ? pathInside(entry.path) : null;
    if (path === null || !wanted.delete(path)) continue;
    const bytes = Buffer.from(await entry.read());
    const listed = list.files[path];
    if (!listed || !matches(list, path, bytes, listed))
      throw new SourceError("different", `${path} in ${archive} has another hash`);
    found.set(path, bytes);
    if (wanted.size === 0) break;
  }
  return found;
}

// ── The copies on the disk ──
// Each copy has a folder, and beside it one for what the app keeps about it. That one is not in the copy, where
// Professor Mari may write: it holds the program and the script that the app runs outside her sandbox.

/** @typedef {{ reason: SourceReason, detail: string }} SourceProblem */
/**
 * What the app wrote about a copy. `before` is there from an update of the app until this copy has run: the name of the
 * earlier copy whose changes are in it. `leftOut` has the files of which the changes did not fit, when there are any, and
 * `taken` is one hash for all the changes that the earlier copy had then. `broke` is there once this copy did not build
 * or start: a repair can have taken a change out of it again.
 * @typedef {{ before?: string, leftOut?: string[], taken?: string, broke?: true }} FromEarlier
 * @typedef {{ version: string, commit: string, state: "building" | "ready" | "failed", problem?: SourceProblem } & FromEarlier} CopyRecord
 */

/**
 * The places of the copy of a version. The names are short: Windows loads no library from a path over 260 characters.
 * @param {string} home The folder for the copies. @param {{ version: string, commit: string }} made
 */
export const copyPlaces = (home, { version, commit }) => placesIn(join(home, `${version}-${commit.slice(0, 8)}`));

/** The places of a copy by its folder. @param {string} folder */
export function placesIn(folder) {
  const own = `${folder}.tools`;
  return {
    folder,
    own,
    record: join(own, "copy.json"),
    /** The download that the copy was made from: after an update it has the files as they were before a change. */
    archive: join(own, "source.tar.gz"),
    /** Where the source's pnpm-workspace.yaml has pnpm keep what it downloads. */
    store: join(folder, ".pnpm-store"),
    /** The list the copy was checked against. After an update the app carries another one, and this still tells what was changed. */
    list: join(own, LIST_FILE),
    pnpm: join(own, process.platform === "win32" ? "pnpm.exe" : "pnpm"),
    entry: join(folder, "packages/server/dist/index.js"),
    client: join(folder, "packages/client/dist/index.html"),
  };
}
/** @typedef {ReturnType<typeof copyPlaces>} CopyPlaces */

/** What the app wrote about a copy, or null when there is none. @param {CopyPlaces} places @returns {CopyRecord | null} */
export function readRecord({ folder, record }) {
  try {
    readdirSync(folder);
    const read = JSON.parse(readFileSync(record, "utf8"));
    return ["building", "ready", "failed"].includes(read?.state) ? read : null;
  } catch {
    return null;
  }
}

/** @param {CopyPlaces} places @param {CopyRecord} record */
export function writeRecord(places, record) {
  mkdirSync(places.own, { recursive: true });
  const temporary = `${places.record}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(record, null, 2)}\n`, { flush: true });
  renameTrying(temporary, places.record);
}

/** The names of the copies in the folder. @param {string} home @returns {string[]} */
function copyNames(home) {
  try {
    const folders = readdirSync(home, { withFileTypes: true }).filter((entry) => entry.isDirectory());
    return folders.map(({ name }) => name).filter((name) => /^\d.*-[0-9a-f]{8}$/u.test(name));
  } catch {
    return [];
  }
}

/** The versions the folder holds copies of. @param {string} home @returns {string[]} */
export const copiedVersions = (home) => copyNames(home).map((name) => name.slice(0, -9));

const byNumber = new Intl.Collator("en", { numeric: true });
/** Below 0 when `a` is the earlier version. A release follows its own pre-releases. @param {string} a @param {string} b */
function compareVersions(a, b) {
  const [[release, pre = ""], [otherRelease, otherPre = ""]] = [a, b].map((version) => version.split(/-(.*)/su));
  return byNumber.compare(release, otherRelease) || Number(!pre) - Number(!otherPre) || byNumber.compare(pre, otherPre);
}

/**
 * The copy of an earlier version, whose changes belong in the copy of this one, or null: the one of the highest version,
 * and of several with that version the one that the app wrote about last. When that is newer than the app, someone has
 * installed an older app, and every copy is left alone. Its `list` is null when that is gone or damaged: the app cannot
 * tell what was changed then.
 * @param {string} home @param {{ version: string, commit: string }} app
 */
export function earlierCopy(home, app) {
  const copies = copyNames(home).flatMap((name) => {
    const places = placesIn(join(home, name));
    const record = readRecord(places);
    const itself = record && basename(copyPlaces(home, record).folder) === name;
    if (!itself || places.folder === copyPlaces(home, app).folder) return [];
    return [{ places, record, at: statSync(places.record).mtimeMs }];
  });
  copies.sort((a, b) => compareVersions(b.record.version, a.record.version) || b.at - a.at);
  const [last] = copies;
  if (!last || compareVersions(last.record.version, app.version) > 0) return null;
  /** @type {SourceList | null} */
  let list = null;
  try {
    list = readList(last.places.own);
  } catch {
    // It is no JSON any more.
  }
  return { ...last, list: Object.keys(list?.files ?? {}).length > 0 ? list : null };
}
/** @typedef {NonNullable<ReturnType<typeof earlierCopy>>} EarlierCopy */

/**
 * Why the app does not start the Engine from a copy, or null when it may: only from one that was made from the app's own
 * version and commit, and was built.
 * @param {CopyRecord | null} record @param {SourceList} list @returns {SourceProblem | null}
 */
export function whyNotStarted(record, list) {
  if (!record) return { reason: "gone", detail: "" };
  if (record.version !== list.version || record.commit !== list.commit) {
    return { reason: "other-version", detail: `${record.version} (${record.commit})` };
  }
  if (record.state === "building") return { reason: "cut-off", detail: "" };
  return record.state === "ready" ? null : (record.problem ?? { reason: "other", detail: "" });
}

/**
 * Why the app does not build or start a copy: its Engine would write the data in another storage format than the app's
 * own, which then could not open it. Both places have to be there with the app's number, and so has the built file of a
 * copy that is about to run, because a build can have read another number than the source has now. This is there for a
 * mistake, not for code that hides what it writes.
 * @param {string} folder The copy's. @param {SourceList} list @param {boolean} [built] @returns {SourceProblem | null}
 */
export function otherStorageFormat(folder, list, built = false) {
  const own = list.storageFormat;
  try {
    const declared = JSON.parse(readFileSync(join(folder, FORMAT_FILE), "utf8"))?.storageFormat;
    const written = [STORE_FILE, ...(built ? [BUILT_STORE_FILE] : [])].map((file) => {
      const store = readFileSync(join(folder, file), "utf8");
      // The copy's build leaves out "export" there.
      if (!/^(?:export )?const STORAGE_VERSION\b/mu.test(store)) return "none";
      // Every value it is given, with or without a type, and also in a comment: a number that is not certain counts as
      // another one.
      const values = [...store.matchAll(/\bSTORAGE_VERSION\s*(?::[^=;\n]*)?=(?!=)([^;\n]*)/gu)];
      return [...new Set(values.map(([, value]) => value.trim()))].join(" and ") || "none";
    });
    if (own !== undefined && declared === own && written.every((value) => value === String(own))) return null;
    const found = `${FORMAT_FILE} has ${declared}, and the store has ${written.join(", built ")}`;
    return { reason: "storage", detail: `${found}, instead of ${own}`.slice(0, 500) };
  } catch (error) {
    return { reason: "storage", detail: `${/** @type {Error} */ (error).message}`.slice(0, 500) };
  }
}

/** What begins with this beside the copies is no copy yet, or none any more. */
export const NEW = ".new-";
/** The names that the app gives copies: a version (source mode) or a channel's id, and the first 8 of the commit. */
const COPY_NAME = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}-[0-9a-f]{8}$/u;
/** The names that the app gives those: NEW and 12 hex digits, and a download beside one. */
const NEW_NAME = /^\.new-[0-9a-f]{12}(?:\.tar\.gz)?$/u;
/**
 * Removes what a crash left of an earlier download or removal, and what the app kept for a copy that was never put in
 * place, as for a version that an update has replaced by now. Only names the app makes go, and never the data.
 * @param {string} home @param {string} [kept] The folder of one that is about to be.
 * @param {(string | null | undefined)[]} [held] The data folder and the store, wherever they were moved.
 */
export async function removeLeftovers(home, kept, held = []) {
  const names = await readdir(home);
  // A copy's tools without the copy: only under a name the app gives a copy, <version or channel>-<first 8 of the
  // commit>, and with the record or the download that the app puts into each, so that a folder someone put here stays.
  const isLeft = (/** @type {string} */ name) =>
    name.endsWith(".tools") &&
    COPY_NAME.test(name.slice(0, -6)) &&
    !names.includes(name.slice(0, -6)) &&
    ["copy.json", "source.tar.gz"].some((file) => existsSync(join(home, name, file)));
  for (const name of names) {
    const path = join(home, name);
    if (!NEW_NAME.test(name) && !(isLeft(name) && path !== kept)) continue;
    if (!mayRemove(path, held)) continue;
    await remove(path);
  }
}

/** A path with its links followed, or as it is when it is not there. @param {string} path */
const followed = (path) => {
  try {
    return realpathSync.native(path);
  } catch {
    return resolve(path);
  }
};

/**
 * Whether a folder that the app made beside its copies may go: a real folder, not a link, that is not the data folder
 * or the store and holds neither, also where a link in their paths leads.
 * @param {string} path @param {(string | null | undefined)[]} held The data folder and the store.
 */
export function mayRemove(path, held) {
  try {
    if (lstatSync(path).isSymbolicLink()) return false;
  } catch {
    return false;
  }
  const own = [resolve(path), followed(path)];
  // Both as written and with links followed: a store that is a link inside the folder holds it as much as one in it.
  return !held.some(
    (one) =>
      !!one &&
      [resolve(String(one)), followed(String(one))].some((data) =>
        own.some((folder) => data === folder || data.startsWith(`${folder}${sep}`)),
      ),
  );
}

/**
 * An empty folder for a download, beside the copies, so that putting it in place is one rename.
 * @param {string} home @param {string} [kept] As for removeLeftovers.
 * @param {(string | null | undefined)[]} [held] As for removeLeftovers.
 */
export async function makeDownloadFolder(home, kept, held) {
  await mkdir(home, { recursive: true, mode: 0o700 });
  await removeLeftovers(home, kept, held);
  const folder = join(home, `${NEW}${randomBytes(6).toString("hex")}`);
  await mkdir(folder);
  return folder;
}

/**
 * Puts a checked download in its place, with the changes of an earlier copy if there is one.
 * @param {string} downloaded @param {CopyPlaces} places @param {SourceList} list @param {FromEarlier} [earlier]
 */
export function placeCopy(downloaded, places, list, earlier) {
  writeRecord(places, { version: list.version, commit: list.commit, state: "building", ...earlier });
  writeFileSync(places.list, JSON.stringify(list), { flush: true });
  renameTrying(downloaded, places.folder);
}

/** Removes a folder of the app's own. On Windows a scanner can hold a file for a while. @param {string} folder */
export const remove = (folder) => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

// ── pnpm, the install and the build ──

/**
 * The pnpm program for this system, in the version the source names. The hash in the packageManager field is that of the
 * npm package pnpm, which since pnpm 12 is a script that starts a program from a second package. pnpm-lock.yaml pins
 * that one, and the list covers pnpm-lock.yaml.
 * @param {string} manifest The source's package.json. @param {string} lockfile Its pnpm-lock.yaml.
 * @param {string} [platform] @param {string} [arch]
 */
export function pnpmPin(manifest, lockfile, platform = process.platform, arch = process.arch) {
  const version = /^pnpm@(\d+\.\d+\.\d+)\+sha512\./u.exec(JSON.parse(manifest).packageManager)?.[1];
  const name = `exe.${platform}-${arch}`;
  const before = `\n  '@pnpm/${name}@${version}':\n    resolution: {integrity: sha512-`;
  const at = lockfile.indexOf(before);
  const sha512 = /^[A-Za-z0-9+/]{86}==/u.exec(at < 0 ? "" : lockfile.slice(at + before.length))?.[0];
  if (!version || !sha512) throw new SourceError("pnpm", `pnpm-lock.yaml has no hash for @pnpm/${name}@${version}`);
  return { version, sha512, address: `${REGISTRY}@pnpm/${name}/-/${name}-${version}.tgz` };
}

/**
 * Checks pnpm's package against its hash and puts the program from it in place.
 * @param {Uint8Array} archive @param {{ sha512: string, version: string }} pin @param {string} file
 */
export async function placePnpm(archive, pin, file) {
  const found = createHash("sha512").update(archive).digest("base64");
  if (found !== pin.sha512) throw new SourceError("pnpm", `pnpm ${pin.version} has the hash ${found}`);
  const unpacked = gunzipSync(archive, { maxOutputLength: 512 * MIB });
  for await (const entry of tarEntries(Readable.from([unpacked]), Number.POSITIVE_INFINITY)) {
    if (!/^package\/pnpm(?:\.exe)?$/u.test(entry.path) || entry.kind !== "file") continue;
    const temporary = `${file}.tmp`;
    await writeFile(temporary, await entry.read());
    await chmod(temporary, 0o755);
    return renameTrying(temporary, file);
  }
  throw new SourceError("pnpm", `pnpm ${pin.version} holds no program`);
}

/**
 * The whole environment of the install and the build: nothing of the person's gets in, neither a setting nor a key. They
 * have a home folder of their own, so no .npmrc or cache of the person's is read, and the app's own Node as `node`.
 * @param {string} own The folder the app keeps about the copy. @param {string} program The app's program, which runs as Node.
 * @param {string} commit @param {NodeJS.ProcessEnv} [env] @param {NodeJS.Platform} [platform]
 * @returns {Record<string, string>}
 */
export function buildEnv(own, program, commit, env = process.env, platform = process.platform) {
  const windows = platform === "win32";
  const home = join(own, "home");
  const temporary = join(own, "tmp");
  const system = env.SystemRoot ?? "C:\\Windows";
  // An AppImage brings a few of the libraries its program needs.
  const libraries = (env.LD_LIBRARY_PATH ?? "").split(":").filter((path) => env.APPDIR && path.startsWith(env.APPDIR));
  return {
    ...(windows
      ? {
          PATH: [join(own, "bin"), `${system}\\System32`, system].join(";"),
          PATHEXT: ".COM;.EXE;.BAT;.CMD",
          SystemRoot: system,
          SystemDrive: env.SystemDrive ?? "C:",
          windir: system,
          ComSpec: `${system}\\System32\\cmd.exe`,
          USERPROFILE: home,
          APPDATA: join(home, "AppData", "Roaming"),
          LOCALAPPDATA: join(home, "AppData", "Local"),
          TEMP: temporary,
          TMP: temporary,
        }
      : {
          PATH: [join(own, "bin"), "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(":"),
          TMPDIR: temporary,
          ...(platform === "darwin" ? { CFFIXED_USER_HOME: home } : {}),
          ...(libraries.length > 0 ? { LD_LIBRARY_PATH: libraries.join(":") } : {}),
        }),
    HOME: home,
    CI: "true",
    NO_COLOR: "1",
    ELECTRON_RUN_AS_NODE: "1",
    MARINARA_NODE: program,
    // The server and the page show it, and with it the build looks for no git.
    MARINARA_GIT_COMMIT: commit,
    // Without the type checks, which need about 2.3 GiB of memory and find mistakes only in changed code (README).
    MARINARA_LOW_MEMORY_BUILD: "1",
    // Some 400 MB for Nvidia cards, which the Engine does not use.
    ONNXRUNTIME_NODE_INSTALL: "skip",
  };
}

/** @typedef {{ step: "install" | "build", done: number, all: number }} BuildStep */

/**
 * Installs the libraries that the copy's lockfile pins and builds the shared package, the server and the client, one
 * after another, so the build's memory is that of the largest one.
 * @param {CopyPlaces} places
 * @param {object} options
 * @param {string} options.program The app's program, which runs as Node.
 * @param {string} options.commit
 * @param {AbortSignal} options.signal
 * @param {(step: BuildStep) => void} options.onStep
 * @param {(line: string) => void} options.onLine
 */
export async function installAndBuild(places, { program, commit, signal, onStep, onLine }) {
  const { folder, own } = places;
  const env = buildEnv(own, program, commit);
  const folders = [env.HOME, env.APPDATA, env.LOCALAPPDATA, env.TMPDIR ?? env.TEMP, join(own, "bin")];
  for (const path of folders) if (path) await mkdir(path, { recursive: true });
  // The program's path comes from the environment: cmd reads a script in an old code page, where a name can break.
  if (process.platform === "win32") await writeFile(join(own, "bin/node.cmd"), '@"%MARINARA_NODE%" %*\r\n');
  else await writeFile(join(own, "bin/node"), '#!/bin/sh\nexec "$MARINARA_NODE" "$@"\n', { mode: 0o755 });

  /** @param {"install" | "build"} reason @param {number} limit @param {string[]} args @param {(line: string) => void} hear */
  const pnpm = (reason, limit, args, hear = onLine) =>
    run(places.pnpm, args, { cwd: folder, env, reason, limit, signal, onLine: hear });
  onStep({ step: "install", done: 0, all: 0 });
  await pnpm("install", INSTALL_LIMIT_MS, ["install", "--frozen-lockfile", "--reporter=append-only"], (line) => {
    const [, all, added] = /^Progress: resolved (\d+), .*added (\d+)/u.exec(line) ?? [];
    if (added) onStep({ step: "install", done: Number(added), all: Number(all) });
    onLine(line);
  });
  await leaveOutNativeSharp(folder);
  const parts = ["shared", "server", "client"];
  for (const [at, part] of parts.entries()) {
    onStep({ step: "build", done: at, all: parts.length });
    await pnpm("build", BUILD_LIMIT_MS, ["--filter", `@marinara-engine/${part}`, "run", "build"]);
  }
  for (const file of [places.entry, places.client]) {
    if (!(await stat(file).catch(() => null))) throw new SourceError("build", `the build made no ${file}`);
  }
  await remove(join(own, "tmp"));
  // A cancel since the last program ended: the caller would go on and start the copy.
  signal.throwIfAborted();
}

/**
 * On Linux sharp's native build crashes in Electron's process, so package.mjs leaves it out of the app and sharp takes
 * its WebAssembly build (README, "Pictures on Linux"). pnpm puts it back at each install, so this comes after each.
 * @param {string} folder
 */
async function leaveOutNativeSharp(folder) {
  if (process.platform !== "linux") return;
  const packages = join(folder, ".pnpm");
  for (const name of await readdir(packages)) {
    if (/^@img\+sharp-(?:libvips-)?linux/u.test(name)) await remove(join(packages, name));
  }
}

/**
 * Starts a program with a guard beside it in its process group. The guard reads from a pipe that the app holds and ends
 * the group when that closes, which it also does when the app is killed: what went on would write in a copy that the next
 * start builds again. The program itself takes the shell's place, and has no input.
 */
const GUARDED = `exec 3<&0
{ read -r _ <&3; kill -KILL 0; } >/dev/null 2>&1 &
exec "$0" "$@" </dev/null 3<&-`;

/**
 * Runs a program to its end. A cancel or the time limit ends it with everything it started, and so does the end of the
 * app on macOS and Linux.
 * @param {string} file @param {string[]} args
 * @param {{ cwd: string, env: Record<string, string>, reason: "install" | "build", limit: number, signal: AbortSignal,
 *   onLine: (line: string) => void }} options
 */
async function run(file, args, { cwd, env, reason, limit, signal, onLine }) {
  signal.throwIfAborted();
  const windows = process.platform === "win32";
  // A process group of its own on macOS and Linux, which one signal ends.
  // ponytail: when the app is killed on Windows, Node's job object ends pnpm, but the one script that pnpm is running
  // goes on to its end. A job object of the app's own would end that too, and Node has none to offer.
  const child = spawn(windows ? file : "/bin/sh", windows ? args : ["-c", GUARDED, file, ...args], {
    cwd,
    env,
    stdio: [windows ? "ignore" : "pipe", "pipe", "pipe"],
    detached: !windows,
    windowsHide: true,
  });
  /** @type {string[]} */
  const last = [];
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: /** @type {Readable} */ (stream) }).on("line", (line) => {
      const plain = stripVTControlCharacters(line).trimEnd().slice(0, 1000);
      if (!plain) return;
      last.push(plain);
      if (last.length > 40) last.shift();
      onLine(plain);
    });
  }
  const end = () => {
    if (!child.pid) return;
    try {
      if (windows)
        spawn(`${env.SystemRoot}\\System32\\taskkill.exe`, ["/pid", String(child.pid), "/t", "/f"], {
          windowsHide: true,
        });
      else process.kill(-child.pid, "SIGKILL");
    } catch {
      // It has ended already.
    }
  };
  const timer = setTimeout(end, limit);
  signal.addEventListener("abort", end);
  try {
    /** @type {string | number | null} */
    const code = await new Promise((done, fail) => {
      child.once("error", fail);
      child.once("close", (code, by) => done(code ?? by));
    });
    signal.throwIfAborted();
    if (code !== 0) throw new SourceError(reason, `pnpm ${args.join(" ")} ended with ${code}:\n${last.join("\n")}`);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", end);
  }
}
