// The phone build's file storage (#11270). A web view reads and writes files only asynchronously, through a backend
// the app hands over before it loads the core, while the core's file calls are Node's, many of them synchronous. This
// layer sits between the two, under the node:fs stand-ins (node/fs.ts, node/fs/promises.ts):
// - the file list, every file and folder of the data folder with its size and time, is read from the backend once and
//   kept in memory, so every question about names (exists, stat, list a folder) is answered at once;
// - file contents are not kept. A synchronous read gets a file's bytes only while something made the file readable
//   (makeReadable: the table store does it for the files it reads, see file-table-disk.ts), and throws
//   FileNotReadyError otherwise, never old or partial bytes. The layer also remembers each file's first byte once it
//   has seen the contents, which answers durable-file.ts's check for a file a crash filled with zeros;
// - every change applies to the list when it is called, in call order, and its backend call joins one queue, so the
//   backend gets the calls in that order. An asynchronous call resolves once its own call is done, and rejects with a
//   Node-shaped error when the backend fails; the list then goes back, as a failed call leaves Node's disk, wherever
//   no later change has taken the path. A synchronous call returns at once, and its backend call is lost if the
//   app is killed before the queue reaches it: the host awaits flushDeviceFiles() when the phone pauses the app.
//
//   provideHostSettings(settings);
//   provideHostHttp({ resolve, request });
//   await openDeviceFiles(backend, "/packages/server/data");
//   const core = await startCore();         all four from core-entry.ts
//
// What a phone's storage cannot do answers as a file system without it does on Node: every entry is a file or a
// folder, never a link; modes read as private to the app (0600, 0700) and chmod changes nothing; a hard link is
// refused with EPERM; free space cannot be read (ENOSYS); fsync waits for the queue, since a backend call is durable
// when it resolves.
import { ShardFilesNotReadyError } from "../db/shard-file-wait.js";
import { dataPath } from "../platform/data-layout.js";
import { basename, resolve } from "./node/path.js";

/** A file or folder as the backend lists it. `path` is relative to the data folder, with "/" and no leading "/". */
export type DeviceFileEntry = { path: string; folder: boolean; size: number; mtimeMs: number };

/**
 * The app's storage for the data folder: the web view's private file system or the app's folder. Paths are relative
 * to the data folder, with "/". Each call resolves once it is done and durable; the layer never sends two at once.
 */
export interface DeviceFileBackend {
  /** Every file and folder under the data folder, the data folder itself left out. */
  list(): Promise<Iterable<DeviceFileEntry>>;
  read(path: string): Promise<Uint8Array>;
  /** Creates the file or replaces all of its bytes, all or nothing: a failed write leaves the file as it was. Its folder exists. */
  write(path: string, bytes: Uint8Array): Promise<void>;
  /** Removes a file, or a folder with everything in it. */
  remove(path: string): Promise<void>;
  /** Moves a file or folder to `to`, replacing a file or an empty folder there. `to`'s folder exists. */
  rename(from: string, to: string): Promise<void>;
  /** Makes one folder. Its parent exists. A folder already there is kept, as a refused remove may have left it. */
  makeFolder(path: string): Promise<void>;
}

/** What the layer holds, for the host's diagnostics and the regressions. */
export type DeviceFileStats = {
  files: number;
  folders: number;
  /** Files whose bytes are held readable now, and the bytes they hold. */
  readableFiles: number;
  readableBytes: number;
  /** The most bytes held readable at once since the last call. */
  peakReadableBytes: number;
  /** Backend calls not yet done. */
  queued: number;
  /** Synchronous reads refused because the file was not readable, by path, since the layer opened. */
  notReadyReads: string[];
};

/** What makeReadable gives back: the files stay readable until release(). */
export type ReadableLease = {
  release(): void;
  /** Whether any of the lease's files was read synchronously since the lease began. */
  wasRead(): boolean;
};

/** A synchronous read of a file that was not made readable. It names nothing to load, so the table store passes it on. */
export class FileNotReadyError extends ShardFilesNotReadyError {
  readonly code = "ERR_DEVICE_FILE_NOT_READY";
  readonly path: string;

  constructor(path: string) {
    super(`${path} was read synchronously before the phone's storage made it readable`);
    this.name = "FileNotReadyError";
    this.path = path;
  }
}

// Node's descriptions and Linux's numbers (Android's; Node on macOS gives other numbers for some, and callers read the
// code, never the number).
const ERRORS: Record<string, [number, string]> = {
  EACCES: [-13, "permission denied"],
  EBADF: [-9, "bad file descriptor"],
  EEXIST: [-17, "file already exists"],
  EINVAL: [-22, "invalid argument"],
  EIO: [-5, "i/o error"],
  EISDIR: [-21, "illegal operation on a directory"],
  ENOENT: [-2, "no such file or directory"],
  ENOSPC: [-28, "no space left on device"],
  ENOSYS: [-38, "function not implemented"],
  ENOTDIR: [-20, "not a directory"],
  ENOTEMPTY: [-39, "directory not empty"],
  EPERM: [-1, "operation not permitted"],
  EROFS: [-30, "read-only file system"],
};

export type FsError = Error & { errno: number; code: string; syscall: string; path?: string; dest?: string };

/**
 * An error as Node's fs gives it: "ENOENT: no such file or directory, open '/x'", with errno, code, syscall, path. A
 * read of a folder names no path, as Node's does not.
 */
export function fsError(code: string, syscall: string, path?: string, dest?: string, cause?: unknown): FsError {
  const [errno, description] = ERRORS[code] ?? [-5, code.toLowerCase()];
  const target = path === undefined ? "" : dest === undefined ? ` '${path}'` : ` '${path}' -> '${dest}'`;
  const error = new Error(`${code}: ${description}, ${syscall}${target}`, cause === undefined ? undefined : { cause });
  return Object.assign(error, {
    errno,
    code,
    syscall,
    ...(path === undefined ? {} : { path }),
    ...(dest === undefined ? {} : { dest }),
  });
}

/** A name nothing in the phone build calls yet. */
export function notInPhoneBuild(what: string): Error {
  return new Error(`${what} is not in the phone build yet`);
}

type Entry = {
  folder: boolean;
  size: number;
  mtimeMs: number;
  birthtimeMs: number;
  ino: number;
  /** The first byte, once the layer has seen the contents. */
  head?: number;
  /**
   * The bytes of the file's last write while it waits in the queue, which holds them anyway: a rename or copy right
   * after the write carries them to a readable name, as writeFileAtomicSync's write and rename do.
   */
  unsaved?: Uint8Array;
  /** Writes and copies to the file still in the queue. */
  pending?: number;
  /** While any are: what the backend holds, which a refused one puts back (null: no file). */
  saved?: Saved;
  /** The write that made the file was refused after a rename or remove took it off its name: the backend never had it. */
  lost?: true;
};
type Saved = { size: number; mtimeMs: number; head?: number } | null;
/** A held file's bytes once fetched, or the error the backend gave for them, which a synchronous read throws. */
type Held = { bytes: Uint8Array | null; holds: number; reads: number; error?: FsError };
type Scope = { prefix: string; paths: Set<string> };

type State = {
  backend: DeviceFileBackend;
  root: string;
  /** By path relative to the data folder; "" is the data folder. */
  entries: Map<string, Entry>;
  /** A folder's children, as their relative paths (the same strings as the keys above). */
  children: Map<string, Set<string>>;
  /** Paths kept readable, and their bytes when they hold a file. */
  held: Map<string, Held>;
  scopes: Set<Scope>;
  /** For each path a queued change touched, the last such change, so a refused one undoes only what is still its own. */
  latest: Map<string, object>;
  tail: Promise<void>;
  queued: number;
  failures: FsError[];
  readableBytes: number;
  peakReadableBytes: number;
  notReadyReads: string[];
  nextIno: number;
};

let state: State | null = null;

function opened(): State {
  if (!state) {
    throw new Error(
      "The core used the phone's files before they were opened: await openDeviceFiles() from " +
        "platform-web/device-files.ts first",
    );
  }
  return state;
}

const parentOf = (relative: string) => (relative.includes("/") ? relative.slice(0, relative.lastIndexOf("/")) : "");

function addEntry(current: State, relative: string, entry: Entry) {
  current.entries.set(relative, entry);
  if (relative === "") return;
  const parent = parentOf(relative);
  let siblings = current.children.get(parent);
  if (!siblings) current.children.set(parent, (siblings = new Set()));
  siblings.add(relative);
  if (entry.folder && !current.children.has(relative)) current.children.set(relative, new Set());
}

function dropEntry(current: State, relative: string) {
  current.entries.delete(relative);
  current.children.get(parentOf(relative))?.delete(relative);
  current.children.delete(relative);
}

/** Takes `relative` and everything under it off the list, with the bytes held for them. */
function dropTree(current: State, relative: string) {
  for (const gone of subtree(current, relative)) {
    setBytes(current, gone, null);
    dropEntry(current, gone);
  }
}

/** A write or copy to `entry` joins the queue: until none is left, `saved` keeps what the backend holds. */
function startSaving(entry: Entry, existing: boolean) {
  if (!entry.pending) entry.saved = existing ? { size: entry.size, mtimeMs: entry.mtimeMs, head: entry.head } : null;
  entry.pending = (entry.pending ?? 0) + 1;
}

/** One of them is done: the backend holds `result` now, or what it held before when it refused the change. */
function doneSaving(entry: Entry, result?: Saved) {
  if (result !== undefined) entry.saved = result;
  entry.pending = (entry.pending ?? 1) - 1;
  if (entry.pending > 0) return;
  delete entry.pending;
  delete entry.saved;
}

/**
 * A write or copy to `relative` the backend refused. Unless a later one to the file is queued, the entry goes back to
 * what the backend holds, wherever a rename has taken it; a file the backend never had leaves the list.
 */
function undoSaving(current: State, relative: string, entry: Entry, own: (relative: string) => boolean) {
  if (entry.pending === 1) {
    if (entry.saved) Object.assign(entry, entry.saved);
    else if (own(relative) && current.entries.get(relative) === entry) dropEntry(current, relative);
    else entry.lost = true;
  }
  doneSaving(entry);
}

/** A new entry with what the backend holds for `entry`, or null when the backend has no such file. */
function persisted(entry: Entry): Entry | null {
  if (entry.lost || entry.saved === null) return null;
  const { folder, size, mtimeMs, birthtimeMs, ino, head } = entry;
  return { folder, size, mtimeMs, birthtimeMs, ino, head, ...entry.saved };
}

/**
 * Puts entries back, parents first, where `own` says no later change took the path and the folder is there, unless
 * the backend never had the file.
 */
function putBack(current: State, entries: Array<[string, Entry]>, own: (relative: string) => boolean) {
  for (const [relative, entry] of entries) {
    if (entry.lost || !own(relative) || current.entries.has(relative)) continue;
    if (current.entries.get(parentOf(relative))?.folder) {
      addEntry(current, relative, entry);
    }
  }
}

/**
 * Small files in the data folder that the core reads synchronously outside the table store, kept readable for as long
 * as the layer is open. Their readers take a failed read as "no file", so a read the layer refused would lose what
 * they hold or drop a login. Each is a few kilobytes: the saved parameter refusals (parameter-refusals-file.ts), the
 * marker of an unfinished data clear (clear-data-files.ts), the background library's folders
 * (background-library-organization-file.ts) and its tags (background-library-meta.ts, which the start-up's background
 * seed updates), the game assets' folder descriptions (asset-manifest.service.ts), the app login, its browser sessions and the admin secret (config/login-credential.ts, through
 * files.ts), and the saved encryption key (utils/crypto.ts, through encryption-key-file.ts), without which no saved API
 * key opens.
 */
const KEPT_READABLE = (root: string) => [
  `${root}/parameter-refusals.json`,
  `${root}/expunge-in-progress.json`,
  dataPath(root, "backgrounds", "organization.json"),
  dataPath(root, "backgrounds", "meta.json"),
  dataPath(root, "gameAssets", "meta.json"),
  `${root}/.remote-login.json`,
  `${root}/.remote-sessions.json`,
  `${root}/.admin-secret.json`,
  `${root}/.encryption-key`,
];

/**
 * Reads the backend's file list and makes the layer answer for the folder `root`, the core's data folder (DATA_DIR,
 * /packages/server/data unless the host's settings name another). Call it once, before the core loads.
 */
export async function openDeviceFiles(backend: DeviceFileBackend, root: string): Promise<void> {
  if (state) throw new Error("The phone's files were already opened");
  if (!root.startsWith("/")) throw new TypeError("The phone's data folder must be an absolute path");
  const listed = await backend.list();
  const now = Date.now();
  const next: State = {
    backend,
    root: resolve(root),
    entries: new Map(),
    children: new Map(),
    held: new Map(),
    scopes: new Set(),
    latest: new Map(),
    tail: Promise.resolve(),
    queued: 0,
    failures: [],
    readableBytes: 0,
    peakReadableBytes: 0,
    notReadyReads: [],
    nextIno: 1,
  };
  addEntry(next, "", { folder: true, size: 0, mtimeMs: now, birthtimeMs: now, ino: next.nextIno++ });
  for (const { path, folder, size, mtimeMs } of listed) {
    const relative = path.split("/").filter(Boolean).join("/");
    if (!relative) continue;
    // A backend that lists files without their folders still gets the folders.
    for (let at = relative.indexOf("/"); at >= 0; at = relative.indexOf("/", at + 1)) {
      const folderPath = relative.slice(0, at);
      if (!next.entries.has(folderPath)) {
        addEntry(next, folderPath, { folder: true, size: 0, mtimeMs, birthtimeMs: mtimeMs, ino: next.nextIno++ });
      }
    }
    addEntry(next, relative, {
      folder,
      size: folder ? 0 : size,
      mtimeMs,
      birthtimeMs: mtimeMs,
      ino: next.nextIno++,
    });
  }
  state = next;
  try {
    await makeReadable(KEPT_READABLE(next.root));
    // Their readers would take its error as "no file": one the storage cannot read stops the start instead.
    for (const path of KEPT_READABLE(next.root)) {
      const place = placeOf(path);
      const error = "relative" in place ? heldOf(next, place.relative)?.error : undefined;
      if (error) throw error;
    }
  } catch (error) {
    state = null;
    throw error;
  }
}

/**
 * Resolves once every backend call made before it is done. Rejects with what the backend refused among the
 * synchronous calls since the last flush (an asynchronous call's caller got its own error), then forgets them.
 */
export async function flushDeviceFiles(): Promise<void> {
  const current = opened();
  await current.tail;
  const failures = current.failures.splice(0);
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, "The phone's storage refused some file changes");
}

/** The data folder the files were opened at, or null before openDeviceFiles(). */
export function deviceFilesRoot(): string | null {
  return state?.root ?? null;
}

export function deviceFileStats(): DeviceFileStats {
  const current = opened();
  let folders = 0;
  for (const entry of current.entries.values()) if (entry.folder) folders += 1;
  let readableFiles = 0;
  for (const held of current.held.values()) if (held.bytes) readableFiles += 1;
  const peak = current.peakReadableBytes;
  current.peakReadableBytes = current.readableBytes;
  return {
    files: current.entries.size - folders,
    folders,
    readableFiles,
    readableBytes: current.readableBytes,
    peakReadableBytes: peak,
    queued: current.queued,
    notReadyReads: [...current.notReadyReads],
  };
}

// Paths

/** Where an absolute path falls: inside the data folder, at or above it, or elsewhere. */
type Place = { relative: string } | { above: string } | { outside: true };

/** What every path inside the data folder starts with: the folder and a "/", or "/" alone for the root. */
const insideOf = (root: string) => (root === "/" ? root : `${root}/`);

export function placeOf(path: string): Place {
  const { root } = opened();
  const absolute = resolve(path);
  if (absolute === root) return { relative: "" };
  if (absolute.startsWith(insideOf(root))) return { relative: absolute.slice(insideOf(root).length) };
  if (absolute === "/" || root.startsWith(`${absolute}/`)) {
    // The next part on the way down to the data folder.
    return { above: root.slice(absolute === "/" ? 1 : absolute.length + 1).split("/")[0]! };
  }
  return { outside: true };
}

export type Info = {
  folder: boolean;
  size: number;
  mtimeMs: number;
  birthtimeMs: number;
  ino: number;
};

const ABOVE: Info = { folder: true, size: 0, mtimeMs: 0, birthtimeMs: 0, ino: 0 };

/** ENOTDIR when a folder on the way is a file, as Node gives on POSIX; ENOENT otherwise. */
function missingCode(current: State, relative: string): string {
  for (let parent = parentOf(relative); ; parent = parentOf(parent)) {
    const entry = current.entries.get(parent);
    if (entry) return entry.folder ? "ENOENT" : "ENOTDIR";
    if (parent === "") return "ENOENT";
  }
}

/** The entry at `path`, or undefined when there is none. */
export function findInfo(path: string): Info | undefined {
  const current = opened();
  const place = placeOf(path);
  if ("above" in place) return ABOVE;
  if ("outside" in place) return undefined;
  return current.entries.get(place.relative);
}

/** The entry at `path`; throws Node's error for `syscall` when there is none. */
export function infoOf(path: string, syscall: string): Info {
  const current = opened();
  const place = placeOf(path);
  if ("above" in place) return ABOVE;
  if ("outside" in place) throw fsError("ENOENT", syscall, path);
  const entry = current.entries.get(place.relative);
  if (!entry) throw fsError(missingCode(current, place.relative), syscall, path);
  return entry;
}

/** The names in a folder, sorted. */
export function namesIn(path: string, syscall = "scandir"): Array<{ name: string; folder: boolean }> {
  const current = opened();
  const place = placeOf(path);
  if ("above" in place) return [{ name: place.above, folder: true }];
  const info = infoOf(path, syscall);
  if (!info.folder) throw fsError("ENOTDIR", syscall, path);
  const relative = (place as { relative: string }).relative;
  return [...(current.children.get(relative) ?? [])]
    .map((child) => ({ name: basename(child), folder: current.entries.get(child)!.folder }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** The relative path of a place a change may touch: inside the data folder and not the data folder itself. */
function changeable(path: string, syscall: string, errorPath = path, dest?: string): string {
  const place = placeOf(path);
  if ("relative" in place && place.relative !== "") return place.relative;
  // The data folder and everything outside it are not the phone's to change.
  throw fsError("EROFS", syscall, errorPath, dest);
}

// Readable bytes

function heldOf(current: State, relative: string): Held | undefined {
  return current.held.get(relative);
}

function setBytes(current: State, relative: string, bytes: Uint8Array | null) {
  const held = heldOf(current, relative);
  if (!held) return;
  current.readableBytes += (bytes?.byteLength ?? 0) - (held.bytes?.byteLength ?? 0);
  held.bytes = bytes;
  delete held.error;
  if (current.readableBytes > current.peakReadableBytes) current.peakReadableBytes = current.readableBytes;
}

function hold(current: State, relative: string) {
  const held = heldOf(current, relative);
  if (held) held.holds += 1;
  else current.held.set(relative, { bytes: null, holds: 1, reads: 0 });
}

function unhold(current: State, relative: string) {
  const held = heldOf(current, relative);
  if (!held) return;
  held.holds -= 1;
  if (held.holds > 0) return;
  setBytes(current, relative, null);
  current.held.delete(relative);
}

/** A write's scopes: a path written under a lease's `alsoWritesUnder` folder is held by that lease from then on. */
function holdForScopes(current: State, relative: string) {
  for (const scope of current.scopes) {
    if (scope.paths.has(relative)) continue;
    if (scope.prefix === "" || relative === scope.prefix || relative.startsWith(`${scope.prefix}/`)) {
      scope.paths.add(relative);
      hold(current, relative);
    }
  }
}

const headOf = (bytes: Uint8Array) => (bytes.byteLength > 0 ? bytes[0] : undefined);

/** A file's new bytes, known when it is written: kept when the path is held, and its first byte remembered. */
function contentsChanged(current: State, relative: string, bytes: Uint8Array | null) {
  holdForScopes(current, relative);
  const entry = current.entries.get(relative);
  if (entry) entry.head = bytes ? headOf(bytes) : undefined;
  setBytes(current, relative, bytes);
}

/**
 * Makes the files at `paths` readable synchronously until the lease is released: their bytes are fetched now, after
 * every backend call queued before. A path with no file is fine (a read reports it missing); a path that gets a file
 * later is readable once it is written. With `alsoWritesUnder`, every file written under that folder while the lease
 * lasts stays readable until it is released too. A file the backend fails to read is held as that error, which its
 * synchronous read throws, as Node's read of a damaged file does, so the caller can still use another file.
 */
export async function makeReadable(
  paths: readonly string[],
  options: { alsoWritesUnder?: string } = {},
): Promise<ReadableLease> {
  const current = opened();
  const relatives = [...new Set(paths.map((path) => placeOf(path)))].flatMap((place) =>
    "relative" in place ? [place.relative] : [],
  );
  const scopePlace = options.alsoWritesUnder === undefined ? null : placeOf(options.alsoWritesUnder);
  const scope: Scope | null =
    scopePlace && "relative" in scopePlace ? { prefix: scopePlace.relative, paths: new Set() } : null;
  for (const relative of relatives) hold(current, relative);
  if (scope) current.scopes.add(scope);
  const readsAtStart = new Map(relatives.map((relative) => [relative, heldOf(current, relative)!.reads]));
  let released = false;
  const lease: ReadableLease = {
    release() {
      if (released) return;
      released = true;
      for (const relative of relatives) unhold(current, relative);
      if (scope) {
        current.scopes.delete(scope);
        for (const relative of scope.paths) unhold(current, relative);
      }
    },
    wasRead: () => relatives.some((relative) => (heldOf(current, relative)?.reads ?? 0) > readsAtStart.get(relative)!),
  };
  await Promise.all(relatives.map((relative) => fetchHeld(current, relative)));
  return lease;
}

/** Fetches a held file's bytes after the calls queued before, unless they are already known or it is no file. */
function fetchHeld(current: State, relative: string): Promise<void> {
  const entry = current.entries.get(relative);
  const held = heldOf(current, relative);
  if (!entry || entry.folder || !held || held.bytes) return Promise.resolve();
  return enqueue(current, (backend) => fetchNow(current, backend, relative));
}

/** fetchHeld's backend call, for a turn of the queue that already has the backend. Never rejects. */
async function fetchNow(current: State, backend: DeviceFileBackend, relative: string): Promise<void> {
  const now = heldOf(current, relative);
  const file = current.entries.get(relative);
  // Released, written or removed meanwhile: the write already kept its bytes, or there is nothing to keep.
  if (!now || now.bytes || !file || file.folder) return;
  let bytes: Uint8Array | null = null;
  let error: FsError | undefined;
  try {
    bytes = await backend.read(relative);
  } catch (failure) {
    error = backendError(failure, "open", absoluteOf(current, relative));
  }
  if (heldOf(current, relative) !== now || now.bytes || current.entries.get(relative) !== file) return;
  if (!bytes) {
    now.error = error;
    return;
  }
  file.head = headOf(bytes);
  setBytes(current, relative, bytes);
}

const absoluteOf = (current: State, relative: string) =>
  relative ? `${insideOf(current.root)}${relative}` : current.root;

/** The whole file, if it is readable now. Counts a read, which a lease's wasRead() reports. */
export function readSync(path: string, syscall = "open"): Uint8Array {
  const current = opened();
  const info = infoOf(path, syscall);
  if (info.folder) throw fsError("EISDIR", "read");
  const { relative } = placeOf(path) as { relative: string };
  const held = heldOf(current, relative);
  if (held?.error) throw held.error;
  if (info.size === 0) {
    if (held) held.reads += 1;
    return new Uint8Array(0);
  }
  if (!held?.bytes) {
    if (current.notReadyReads.length < 100) current.notReadyReads.push(absoluteOf(current, relative));
    throw new FileNotReadyError(absoluteOf(current, relative));
  }
  held.reads += 1;
  return held.bytes;
}

/**
 * `length` bytes from `position`, if they are known now: the file is readable, or only its first byte is asked for
 * and the layer has seen it.
 */
export function readRangeSync(path: string, position: number, length: number): Uint8Array {
  const current = opened();
  const info = infoOf(path, "read");
  if (info.folder) throw fsError("EISDIR", "read");
  const { relative } = placeOf(path) as { relative: string };
  const entry = current.entries.get(relative)!;
  const end = Math.min(info.size, position + length);
  if (end <= position) return new Uint8Array(0);
  if (position === 0 && end === 1 && entry.head !== undefined) return Uint8Array.of(entry.head);
  return readSync(path, "read").subarray(position, end);
}

/** The whole file, from the readable bytes or else from the backend after the calls queued before. */
export async function readAsync(path: string): Promise<Uint8Array> {
  const current = opened();
  const info = infoOf(path, "open");
  if (info.folder) throw fsError("EISDIR", "read");
  const { relative } = placeOf(path) as { relative: string };
  const held = heldOf(current, relative);
  if (held?.bytes) return held.bytes;
  if (info.size === 0) return new Uint8Array(0);
  const entry = current.entries.get(relative);
  return enqueue(current, async (backend) => {
    const bytes = await backend.read(relative);
    // The list may have moved on while this waited; the first byte is only remembered for the file it was read from.
    if (current.entries.get(relative) === entry && entry && bytes.byteLength === entry.size) {
      entry.head = headOf(bytes);
    }
    return bytes;
  }).catch((error: unknown) => {
    throw backendError(error, "read", path);
  });
}

// The queue

/** Runs `call` on the backend after every call queued before it. */
function enqueue<T>(current: State, call: (backend: DeviceFileBackend) => Promise<T>): Promise<T> {
  current.queued += 1;
  const done = current.tail.then(() => call(current.backend));
  current.tail = done.then(
    () => {
      current.queued -= 1;
    },
    () => {
      current.queued -= 1;
    },
  );
  return done;
}

/** A backend failure as Node's error: its own code when it has one of Node's, ENOSPC for a full quota, else EIO. */
function backendError(error: unknown, syscall: string, path: string, dest?: string): FsError {
  const own = (error as { code?: unknown; name?: unknown } | null) ?? {};
  const code =
    typeof own.code === "string" && own.code in ERRORS
      ? own.code
      : own.name === "QuotaExceededError"
        ? "ENOSPC"
        : own.name === "NotFoundError"
          ? "ENOENT"
          : "EIO";
  return fsError(code, syscall, path, dest, error);
}

/**
 * Queues a change's backend call, which touches `paths` (relative). An asynchronous caller gets the promise; a
 * synchronous caller's failure is kept for flushDeviceFiles and logged. A refused call left the backend as it was, so
 * at each path no later change has touched since, `undo` puts the list back and the bytes held for it are fetched
 * again; a later change's list and bytes stay. The failure is handled before the queue moves on, so a flush that
 * waits for the queue sees it.
 */
function change(
  current: State,
  call: (backend: DeviceFileBackend, own: (relative: string) => boolean) => Promise<void>,
  error: {
    syscall: string;
    path: string;
    dest?: string;
    paths: string[];
    undo?: (own: (relative: string) => boolean) => void;
  },
  sync: boolean,
): Promise<void> {
  const token = {};
  for (const relative of error.paths) current.latest.set(relative, token);
  const own = (relative: string) => current.latest.get(relative) === token;
  const settle = () => {
    for (const relative of error.paths) if (own(relative)) current.latest.delete(relative);
  };
  const done = enqueue(current, async (backend) => {
    try {
      await call(backend, own);
      settle();
    } catch (failure) {
      error.undo?.(own);
      const refetch = error.paths.filter((relative) => own(relative) && heldOf(current, relative));
      for (const relative of refetch) setBytes(current, relative, null);
      settle();
      // Before the queue moves on, so a flush that waits for it finds them readable: no queued change touches them.
      for (const relative of refetch) await fetchNow(current, backend, relative);
      const refused = backendError(failure, error.syscall, error.path, error.dest);
      if (sync) {
        current.failures.push(refused);
        void import("../lib/logger.js").then(({ logger }) =>
          logger.error(
            refused,
            "[device-files] The phone's storage refused a file change; flushDeviceFiles reports it",
          ),
        );
      }
      throw refused;
    }
  });
  if (sync) done.catch(() => undefined);
  return done;
}

// Changes. Each checks the list as Node checks the disk, applies to the list, and queues its backend call.

function folderMustExist(current: State, relative: string, syscall: string, path: string, dest?: string) {
  const parent = current.entries.get(parentOf(relative));
  if (!parent) throw fsError(missingCode(current, relative), syscall, path, dest);
  if (!parent.folder) throw fsError("ENOTDIR", syscall, path, dest);
}

/** Creates or replaces a file's bytes. `exclusive` refuses an existing file with EEXIST, as the "wx" flag does. */
export function writeBytes(
  path: string,
  bytes: Uint8Array,
  options: { exclusive?: boolean; syscall?: string; from?: string; dest?: string },
  sync: boolean,
): Promise<void> {
  const current = opened();
  const syscall = options.syscall ?? "open";
  // A copy names its source first in its errors, as Node's do.
  const [errorPath, dest] = options.from === undefined ? [path, undefined] : [options.from, options.dest];
  const place = placeOf(path);
  if ("relative" in place && current.entries.get(place.relative)?.folder)
    throw fsError("EISDIR", syscall, errorPath, dest);
  const relative = changeable(path, syscall, errorPath, dest);
  const existing = current.entries.get(relative);
  if (existing && options.exclusive) throw fsError("EEXIST", syscall, errorPath, dest);
  folderMustExist(current, relative, syscall, errorPath, dest);
  const now = Date.now();
  const entry: Entry = existing ?? { folder: false, size: 0, mtimeMs: now, birthtimeMs: now, ino: current.nextIno++ };
  startSaving(entry, existing !== undefined);
  Object.assign(entry, { size: bytes.byteLength, mtimeMs: now, unsaved: bytes });
  if (!existing) addEntry(current, relative, entry);
  contentsChanged(current, relative, bytes);
  return change(
    current,
    async (backend) => {
      await backend.write(relative, bytes);
      if (entry.unsaved === bytes) delete entry.unsaved;
      doneSaving(entry, { size: bytes.byteLength, mtimeMs: now, head: headOf(bytes) });
    },
    {
      syscall: "write",
      path: errorPath,
      dest,
      paths: [relative],
      // A failed write leaves the backend's file as it was (the backend's writes are all or nothing), so the list goes
      // back too, unless a later change already moved the path on.
      undo: (own) => {
        if (entry.unsaved === bytes) delete entry.unsaved;
        // A rename since may have carried these bytes to the file's new name: fetched again once the backend has it.
        for (const [path, held] of current.held) {
          if (path !== relative && held.bytes === bytes && current.entries.get(path) === entry) {
            setBytes(current, path, null);
            void fetchHeld(current, path);
          }
        }
        undoSaving(current, relative, entry, own);
      },
    },
    sync,
  );
}

/** Makes a folder. Recursive: its missing parents too, returning the first it made, as mkdir does. */
export function makeFolder(
  path: string,
  recursive: boolean,
  sync: boolean,
): { first: string | undefined; done: Promise<void> } {
  const current = opened();
  const place = placeOf(path);
  if (!("relative" in place) || place.relative === "") {
    if (recursive && !("outside" in place)) return { first: undefined, done: Promise.resolve() };
    if ("outside" in place) throw fsError("EROFS", "mkdir", path);
    throw fsError("EEXIST", "mkdir", path);
  }
  const relative = place.relative;
  const existing = current.entries.get(relative);
  if (existing) {
    if (recursive && existing.folder) return { first: undefined, done: Promise.resolve() };
    throw fsError("EEXIST", "mkdir", path);
  }
  const missing: string[] = [];
  for (let at = relative; ; at = parentOf(at)) {
    const entry = current.entries.get(at);
    if (entry) {
      if (!entry.folder) throw fsError("ENOTDIR", "mkdir", path);
      break;
    }
    missing.unshift(at);
    if (at === "") break;
  }
  if (!recursive && missing.length > 1) throw fsError("ENOENT", "mkdir", path);
  const now = Date.now();
  const added = missing.map((folder) => {
    const entry: Entry = { folder: true, size: 0, mtimeMs: now, birthtimeMs: now, ino: current.nextIno++ };
    addEntry(current, folder, entry);
    return entry;
  });
  let made = 0;
  const done = change(
    current,
    async (backend) => {
      for (const folder of missing) {
        await backend.makeFolder(folder);
        made += 1;
      }
    },
    {
      syscall: "mkdir",
      path,
      paths: missing,
      // The first folder the backend did not make leaves the list with what is under it: what was put there since
      // cannot reach the backend either, and a later mkdir makes the folder again.
      undo: (own) => {
        const first = missing[made];
        if (first !== undefined && own(first) && current.entries.get(first) === added[made]) dropTree(current, first);
      },
    },
    sync,
  );
  return { first: recursive ? absoluteOf(current, missing[0]!) : undefined, done };
}

/** Every path under `relative`, deepest first, `relative` itself last. */
function subtree(current: State, relative: string): string[] {
  const paths: string[] = [];
  const walk = (at: string) => {
    for (const child of current.children.get(at) ?? []) walk(child);
    paths.push(at);
  };
  walk(relative);
  return paths;
}

/**
 * Removes what is at `path`, as rm, rmdir and unlink do. `kind` picks which: "file" refuses a folder (unlink),
 * "folder" refuses a file and a folder that is not empty (rmdir), "any" takes either, a folder only when recursive.
 */
export function removePath(
  path: string,
  options: { kind: "file" | "folder" | "any"; recursive?: boolean; force?: boolean; syscall: string },
  sync: boolean,
): Promise<void> {
  const current = opened();
  const { kind, recursive = false, force = false, syscall } = options;
  const info = findInfo(path);
  if (!info) {
    if (force) return Promise.resolve();
    const place = placeOf(path);
    // rm looks before it removes, so Node names lstat when nothing is there.
    const looked = kind === "any" ? "lstat" : syscall;
    throw fsError("relative" in place ? missingCode(current, place.relative) : "ENOENT", looked, path);
  }
  if (kind === "file" && info.folder) throw fsError("EPERM", syscall, path);
  if (kind === "folder" && !info.folder) throw fsError("ENOTDIR", syscall, path);
  if (kind === "any" && info.folder && !recursive) {
    // rm's own refusal, which Node gives as a SystemError.
    throw Object.assign(fsError("EISDIR", syscall, path), {
      code: "ERR_FS_EISDIR",
      message: `Path is a directory: ${syscall} returned EISDIR (is a directory) ${path}`,
    });
  }
  const relative = changeable(path, syscall);
  if (kind === "folder" && (current.children.get(relative)?.size ?? 0) > 0) throw fsError("ENOTEMPTY", syscall, path);
  // Parents first, for putBack.
  const removed = subtree(current, relative)
    .reverse()
    .map((gone): [string, Entry] => [gone, current.entries.get(gone)!]);
  dropTree(current, relative);
  return change(
    current,
    (backend) => backend.remove(relative),
    {
      syscall,
      path,
      paths: removed.map(([gone]) => gone),
      // ponytail: a refused remove of a folder is taken to have removed nothing. A backend that fails part-way through
      // a folder leaves names on the list that a read finds missing until the next start, and a folder made where the
      // refused remove left a file is refused in turn and leaves that file off the list; listing the backend again
      // after a refusal would fix both.
      undo: (own) => putBack(current, removed, own),
    },
    sync,
  );
}

/** Moves a file or folder, replacing a file, or an empty folder with a folder, as rename does on POSIX. */
export function renamePath(from: string, to: string, sync: boolean): Promise<void> {
  const current = opened();
  const source = findInfo(from);
  if (!source) {
    const place = placeOf(from);
    throw fsError("relative" in place ? missingCode(current, place.relative) : "ENOENT", "rename", from, to);
  }
  const fromRelative = changeable(from, "rename", from, to);
  const target = findInfo(to);
  const toRelative = changeable(to, "rename", from, to);
  if (fromRelative === toRelative) return Promise.resolve();
  folderMustExist(current, toRelative, "rename", from, to);
  if (source.folder && toRelative.startsWith(`${fromRelative}/`)) throw fsError("EINVAL", "rename", from, to);
  if (target) {
    if (source.folder && !target.folder) throw fsError("ENOTDIR", "rename", from, to);
    if (!source.folder && target.folder) throw fsError("EISDIR", "rename", from, to);
    if (target.folder && (current.children.get(toRelative)?.size ?? 0) > 0) {
      throw fsError("ENOTEMPTY", "rename", from, to);
    }
  }
  // Bytes travel with their files; a held target that gets a file without known bytes is fetched again below.
  const moves = subtree(current, fromRelative).map((old) => ({
    old,
    now: toRelative + old.slice(fromRelative.length),
    entry: current.entries.get(old)!,
  }));
  const carried = new Map(
    moves.map(({ old, now, entry }) => [now, heldOf(current, old)?.bytes ?? entry.unsaved ?? null]),
  );
  // What a refused rename puts back, parents first: the target's entries, and the moved ones at their old names.
  const replaced = target
    ? subtree(current, toRelative)
        .reverse()
        .map((gone): [string, Entry] => [gone, current.entries.get(gone)!])
    : [];
  const sources = moves.map(({ old, entry }): [string, Entry] => [old, entry]).reverse();
  dropTree(current, toRelative);
  dropTree(current, fromRelative);
  const refetch: string[] = [];
  for (const { now, entry } of [...moves].reverse()) {
    addEntry(current, now, entry);
    if (entry.folder) continue;
    holdForScopes(current, now);
    const bytes = carried.get(now) ?? null;
    if (bytes) setBytes(current, now, bytes);
    else if (heldOf(current, now)) refetch.push(now);
  }
  const done = change(
    current,
    (backend) => backend.rename(fromRelative, toRelative),
    {
      syscall: "rename",
      path: from,
      dest: to,
      paths: [...new Set([...moves.flatMap(({ old, now }) => [old, now]), ...replaced.map(([gone]) => gone)])],
      // The backend moved nothing: the moved names go back, and the target as it was, where no later change took them.
      undo: (own) => {
        // What later changes put under the new name, with its bytes: it stays wherever the old target takes it back.
        const later = subtree(current, toRelative)
          .reverse()
          .filter((path) => current.entries.has(path) && !own(path))
          .map((path) => ({ path, entry: current.entries.get(path)!, bytes: heldOf(current, path)?.bytes ?? null }));
        if (own(toRelative) && current.entries.get(toRelative) === source) dropTree(current, toRelative);
        // As the backend holds them: a write queued since may have changed a moved entry.
        const asSaved = (entries: Array<[string, Entry]>) =>
          entries.flatMap(([at, entry]): Array<[string, Entry]> => {
            const back = persisted(entry);
            return back ? [[at, back]] : [];
          });
        putBack(current, asSaved(replaced), own);
        putBack(current, asSaved(sources), own);
        for (const { path, entry, bytes } of later) {
          if (current.entries.has(path) || !current.entries.get(parentOf(path))?.folder) continue;
          addEntry(current, path, entry);
          if (bytes) setBytes(current, path, bytes);
        }
      },
    },
    sync,
  );
  const fetched = done.then(() => Promise.all(refetch.map((relative) => fetchHeld(current, relative)))).then(() => {});
  if (sync) {
    fetched.catch(() => undefined);
    return done;
  }
  return fetched;
}

/**
 * Copies a file's bytes to `to`; `exclusive` refuses an existing `to` with EEXIST, as COPYFILE_EXCL does. The list
 * changes at once. The bytes come from the readable copy or the file's write still in the queue, or else the backend
 * reads the file once it gets the call, which is the file as it was when the copy was asked for.
 */
export function copyPath(from: string, to: string, exclusive: boolean, sync: boolean): Promise<void> {
  const current = opened();
  const source = findInfo(from);
  if (!source) {
    const place = placeOf(from);
    throw fsError("relative" in place ? missingCode(current, place.relative) : "ENOENT", "copyfile", from, to);
  }
  if (source.folder) throw fsError("EISDIR", "copyfile", from, to);
  const fromRelative = (placeOf(from) as { relative: string }).relative;
  const sourceEntry = current.entries.get(fromRelative)!;
  const known =
    heldOf(current, fromRelative)?.bytes ?? sourceEntry.unsaved ?? (source.size === 0 ? new Uint8Array(0) : null);
  if (known) return writeBytes(to, known, { exclusive, syscall: "copyfile", dest: to, from }, sync);
  const target = findInfo(to);
  if (target?.folder) throw fsError("EISDIR", "copyfile", from, to);
  if (target && exclusive) throw fsError("EEXIST", "copyfile", from, to);
  const toRelative = changeable(to, "copyfile", from, to);
  folderMustExist(current, toRelative, "copyfile", from, to);
  const now = Date.now();
  const existing = current.entries.get(toRelative);
  const entry: Entry = existing ?? { folder: false, size: 0, mtimeMs: now, birthtimeMs: now, ino: current.nextIno++ };
  startSaving(entry, existing !== undefined);
  Object.assign(entry, { size: source.size, mtimeMs: now, head: sourceEntry.head });
  delete entry.unsaved;
  if (!existing) addEntry(current, toRelative, entry);
  holdForScopes(current, toRelative);
  setBytes(current, toRelative, null);
  return change(
    current,
    async (backend, own) => {
      const bytes = await backend.read(fromRelative);
      await backend.write(toRelative, bytes);
      doneSaving(entry, { size: bytes.byteLength, mtimeMs: now, head: headOf(bytes) });
      // Readable bytes only from the last change to the target: a later one has its own.
      const held = heldOf(current, toRelative);
      if (own(toRelative) && held && !held.bytes && current.entries.get(toRelative) === entry) {
        setBytes(current, toRelative, bytes);
      }
    },
    {
      syscall: "copyfile",
      path: from,
      dest: to,
      paths: [toRelative],
      undo: (own) => undoSaving(current, toRelative, entry, own),
    },
    sync,
  );
}

/** Resolves once every backend call queued so far is done: what fsync waits for, since each call is durable. */
export function settled(): Promise<void> {
  return opened().tail;
}
