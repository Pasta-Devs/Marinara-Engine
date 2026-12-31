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
//   Node-shaped error when the backend fails. A synchronous call returns at once, and its backend call is lost if the
//   app is killed before the queue reaches it: the host awaits flushDeviceFiles() when the phone pauses the app.
//
// The layer keeps two things (#11322): the confirmed state, the files as storage holds them as far as the layer knows
// (the list read at open and every change storage took since), and the changes storage has not answered, in call
// order. What the core sees is the confirmed state with the waiting changes applied in order. A change storage takes
// is applied to the confirmed state; one it refuses leaves the waiting list, and what the core sees is worked out
// again from the confirmed state and the changes still waiting, so nothing is put back by hand. A waiting change that
// no longer applies then (its file is gone, its folder is missing) shows nothing until storage answers it.
// Storage may refuse a change it made all the same, when only the last sync of a folder failed (DeviceFileBackend).
// So after a refusal the layer asks storage which it was, before the next call goes out, and the confirmed state takes
// the answer: a name a refused rename did give a file is then taken, and an exclusive create there gets EEXIST. When
// storage does not answer that either, the layer reads its whole list again as soon as it can (relearn).
// What the core sees is worked out once for a run of refusals, not at each one. The answers of the run wait for it, so
// a caller that has its answer never sees a change storage refused before that call (settle).
//
// File handles and streams (file-handles.ts) change a file in place, in parts that storage takes one at a time, not
// all or nothing, and makes durable only at a sync (DeviceFileBackend.writePart). They keep the rule, without joining
// the waiting list:
// - opening a file for writing ("w", "wx") is a whole-file write of nothing, a change like any other, which open()
//   awaits: from then on every caller sees the name, empty, as on Node after open();
// - a handle's write, truncate, read and sync each reach storage in their own turn of the queue, after every call made
//   before them, at the name storage holds the file at then (a handle follows its file through renames by its number).
//   The core sees nothing of a part until storage takes it; then the confirmed state holds the file at its new size,
//   with its bytes unknown, and what the core sees is worked out from it as after any answer. So a file's size grows as
//   storage confirms parts, and the caller that awaited a write sees it once its promise resolves;
// - storage refusing a part or a size change rejects the caller that awaited it with Node's error. Such a call may have
//   left any part of what it sent, so the layer lists storage again and the confirmed state takes the file's size from
//   that list, its bytes unknown until read. A refused sync rejects its caller and changes nothing the core sees;
// - from a handle's first write until it closes, a synchronous read of the file throws FileNotReadyError, as a file not
//   made readable does, so no synchronous reader gets old or half-written bytes. An asynchronous read and a second
//   handle read what storage holds after the calls made before them, as on Node;
// - a handle's parts are durable once its sync() resolves, or its close(), which syncs a file it wrote; a write stream
//   syncs before it emits 'finish';
// - a handle whose file was removed, or replaced by a rename onto its name, answers ESTALE: storage keeps no file that
//   has no name, where Node's handle reads and writes it until it closes.
// The layer's own temporary folder, node:os's tmpdir() on the phone, is TEMPORARY_FOLDER inside the data folder; it is
// emptied when the layer opens, since what is in it then was left by a run that stopped. Storage refusing that keeps
// nobody from their chats: the layer opens all the same and logs what is left there.
//
//   provideHostSettings(settings);
//   provideHostHttp({ resolve, request });
//   await openDeviceFiles(backend, "/packages/server/data");
//   const core = await startCore();         all four from core-entry.ts
//
// What a phone's storage cannot do answers as a file system without it does on Node: every entry is a file or a
// folder, never a link; modes read as private to the app (0600, 0700) and chmod changes nothing; a hard link is
// refused with EPERM; free space cannot be read (ENOSYS). A whole-file write, a copy, a remove, a rename and a new
// folder are durable when storage takes them, so fsync of a file no handle wrote waits for the queue; a handle's parts
// are durable at its sync.
//
// The files the Engine ships with (shipped-files.ts), when the app handed them over before openDeviceFiles(), are a
// second tree outside the data folder, read-only as a read-only file system is on Node: names and sizes from their
// list, bytes from the app's files when a read asks for them, held no longer than the read or a makeReadable lease,
// and every change refused (EROFS). They have no part in the confirmed state or the waiting changes: a copy from one
// into the data folder is a write whose bytes are read from the app's files when its turn in the queue comes.
import { ShardFilesNotReadyError } from "../db/shard-file-wait.js";
import { dataPath } from "../platform/data-layout.js";
import { hostSecrets } from "./host-secrets.js";
import { hostSetting } from "./host-settings.js";
import { basename, resolve } from "./node/path.js";
import { openShippedTree, type ShippedTree } from "./shipped-files.js";

/** A file or folder as the backend lists it. `path` is relative to the data folder, with "/" and no leading "/". */
export type DeviceFileEntry = { path: string; folder: boolean; size: number; mtimeMs: number };

/**
 * The app's storage for the data folder: the web view's private file system or the app's folder. Paths are relative
 * to the data folder, with "/". Each call resolves once it is done and durable, except writePart and setSize, which
 * change a file in place and are durable once a later sync of the file resolves. The layer never sends two at once,
 * but calls sent before earlier ones answer still take effect in the order they were sent, as the Android app's do. A
 * failed call rejects with an error that backendError reads as the code Node gives for the same call on Linux, such as
 * ENOENT, EISDIR, ENOTDIR or ENOTEMPTY, and ENOSPC when storage is full. mobile/scripts/device-files-cases.mjs checks
 * a backend against this contract.
 *
 * write, copy, remove, rename and makeFolder happen whole or not at all, and a refused one changed nothing, with one
 * exception: when the change was made and only the sync of a folder after it failed, the call may reject with the change
 * in place. It is in place whole, for every later call, though a crash may still undo it. A backend that can put the old
 * state back then does (the iPhone's for write, copy and remove). So a refusal does not say that nothing changed: the
 * layer looks before it relies on either.
 *
 * Five calls work on part of a file, sync it or copy it, as pread, pwrite, ftruncate, fsync and copyFile do. Their
 * positions, lengths and sizes are whole numbers from 0 to Number.MAX_SAFE_INTEGER. Any other value, or a part write
 * that would end past that number, is refused with EINVAL before the path is looked at. Nothing else limits a part's
 * length, but both sides hold a part in memory at once, so the layer asks for 1 MiB at a time (PART_BYTES; the Android
 * app's channel has carried 20 MiB in one message). A size or a part's end past the largest file storage can hold fails
 * as storage answers it (EIO on Android; EFBIG from a backend that names it). A part write is not durable on its own
 * because a sync per part cost too much: on the Android emulator, 200 MiB written in 1 MiB parts took 40% to 51% longer
 * with a sync after every part than with one at the end (mobile/README.md).
 */
export interface DeviceFileBackend {
  /** Every file and folder under the data folder, the data folder itself left out. */
  list(): Promise<Iterable<DeviceFileEntry>>;
  read(path: string): Promise<Uint8Array>;
  /**
   * Up to `length` bytes of a file from `position`: fewer at its end, none at or past it. Refuses what read refuses,
   * with the same codes.
   */
  readPart(path: string, position: number, length: number): Promise<Uint8Array>;
  /**
   * Creates the file or replaces all of its bytes, all or nothing: a failed write leaves the file as it was, or holding
   * all of the new bytes if only the sync of its folder failed (see above). Its folder exists.
   */
  write(path: string, bytes: Uint8Array): Promise<void>;
  /**
   * Writes `bytes` at `position`, in place, in a file that exists or a new one whose folder exists. A position past the
   * end leaves zeros before the part. An empty part makes a missing file and changes no size. Not all or nothing: a
   * failed call may have written some of the part, made the file, or made it longer up to the part's end (zeros before
   * the part), and changes no byte outside the part. Refuses what write refuses. Not durable when it resolves: every
   * later call sees the part, but a crash before a sync of the file may lose any of it.
   */
  writePart(path: string, position: number, bytes: Uint8Array): Promise<void>;
  /**
   * Makes a file `size` bytes long: shorter drops its end, longer adds zeros. The file exists. Durable only once a
   * later sync of the file resolves, as writePart.
   */
  setSize(path: string, size: number): Promise<void>;
  /**
   * Makes what writePart and setSize did to a file durable, with the file's name in its folder. The file exists, as
   * for setSize.
   */
  sync(path: string): Promise<void>;
  /** Removes a file, or a folder with everything in it. A refused remove leaves all of it or nothing (see above). */
  remove(path: string): Promise<void>;
  /**
   * Moves a file or folder to `to`, replacing a file there with a file, or an empty folder with a folder. `to`'s folder
   * exists. A refused rename leaves one of two states, and never a mix of them, both names or neither: `from` and `to`
   * as they were, or, if only a folder's sync failed after the move, the move done: nothing at `from`, and at `to` all
   * that was at `from`, with what `to` held gone. Both the Android app and the iPhone app leave the move done then. The
   * two look alike to the caller, so whoever goes on to use `to` after a refused rename must look at what is there.
   */
  rename(from: string, to: string): Promise<void>;
  /**
   * Copies a file to `to`, making or replacing a file there, all or nothing as write is: a failed copy leaves `to` as
   * it was, or holding the whole copy if only the sync of its folder failed (see above). `to`'s folder exists. A folder
   * at either end is refused (EISDIR). The bytes never pass through the page.
   */
  copy(from: string, to: string): Promise<void>;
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
  EFBIG: [-27, "file too large"],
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
  ESTALE: [-116, "stale file handle"],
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

/**
 * What the list holds for a file or folder: its size and times, and once something needs them, a file's contents. An
 * entry is one file as storage keeps it: a rename moves the entry, a write or copy makes a new one.
 */
type Entry = Info & {
  contents?: Contents;
  /** What storage gave the last read of this file when it failed, until a read of it works. */
  error?: FsError;
  /** The file a waiting copy or append takes its bytes from, until storage answers it. */
  from?: Entry;
};

/**
 * One version of a file's contents, shared by every name a rename or copy gave it until a change replaces it there.
 * Its bytes are in memory only while a name kept readable shows it or a waiting write sends them.
 */
type Contents = {
  bytes?: Uint8Array;
  /** The first byte, once the layer has seen it. */
  head?: number;
  /** Names kept readable whose file shows these contents. */
  heldBy: number;
  /** Waiting writes and copies that send these bytes. */
  sending: number;
  /** An append's contents, until storage takes it: the bytes it adds, after `appendedTo` (null: after nothing). */
  added?: Uint8Array;
  appendedTo?: Contents | null;
};

/**
 * A change the core asked for, from its call until storage answers it: enough to apply it to a state and to send it.
 * A copy and an append keep the entry they last gave their file, which is what storage gets when it takes them. A copy
 * gives its file the contents its source shows where it applies: storage copies what it holds at the source then.
 */
type Change =
  | { kind: "write"; path: string; entry: Entry }
  | { kind: "folders"; paths: string[]; entries: Entry[]; made: number }
  | { kind: "remove"; path: string }
  | { kind: "rename"; from: string; to: string }
  | { kind: "copy"; from: string; to: string; stamp: Stamp; entry?: Entry }
  | { kind: "append"; path: string; added: Uint8Array; stamp: Stamp; entry?: Entry };
/** The time a copy or append was called, and the number its file gets if it makes one (numbered when first needed). */
type Stamp = { mtimeMs: number; ino?: number };

type Held = { holds: number; reads: number };
type ShippedHeld = Held & { bytes?: Uint8Array; error?: FsError };
type Scope = { prefix: string; paths: Set<string> };

type State = {
  backend: DeviceFileBackend;
  root: string;
  /**
   * What the core sees, by path relative to the data folder ("" is the data folder): the confirmed state with every
   * waiting change applied in call order.
   */
  entries: Map<string, Entry>;
  /** A folder's children in what the core sees, as their relative paths (the same strings as the keys above). */
  children: Map<string, Set<string>>;
  /**
   * The confirmed state, as storage holds the files as far as the layer knows (the list read at open and every change
   * storage took since), where it differs from what the core sees: its entry there, or null for none.
   */
  confirmed: Map<string, Entry | null>;
  /** Changes storage has not answered yet, in call order. */
  waiting: Set<Change>;
  /** Paths kept readable. */
  held: Map<string, Held>;
  scopes: Set<Scope>;
  tail: Promise<void>;
  queued: number;
  failures: FsError[];
  readableBytes: number;
  peakReadableBytes: number;
  notReadyReads: string[];
  nextIno: number;
  /** While what the core sees is worked out again: contents let go of, whose bytes are dropped after unless needed. */
  settling: Set<Contents> | null;
  /**
   * While what the core sees still shows a change storage refused: the turns of the queue since, and the end of it,
   * which every answer given meanwhile waits for (settle).
   */
  unsettled: { turns: number; over: Promise<void>; end: () => void } | null;
  /** Whether storage did not say what a refused change left, so any name may be wrong until its list is read (relearn). */
  unsure: boolean;
  /** Files open in handles that wrote to them, by number, with how many such handles; none is read synchronously. */
  writing: Map<number, number>;
  /** Files changed in place since their last sync, by number. */
  unsynced: Set<number>;
  /** The files the Engine ships with, or null when the app handed none over. */
  shipped: ShippedTree | null;
  /** Shipped files kept readable, by absolute path, with their bytes once read or the error their read gave. */
  shippedHeld: Map<string, ShippedHeld>;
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

/**
 * Small files in the data folder that the core reads synchronously outside the table store, kept readable for as long
 * as the layer is open. Their readers take a failed read as "no file", so a read the layer refused would lose what
 * they hold or drop a login. Each is a few kilobytes: the saved parameter refusals (parameter-refusals-file.ts), the
 * marker of an unfinished data clear (clear-data-files.ts), the background library's folders
 * (background-library-organization-file.ts) and its tags (background-library-meta.ts, which the start-up's background
 * seed updates), the game assets' folder descriptions (asset-manifest.service.ts), the app login, its browser sessions and the admin secret (config/login-credential.ts, through
 * files.ts), and the saved encryption key (secret-cipher.ts, through encryption-key-file.ts), without which no saved API
 * key opens. That one is left out when the host's settings hand over an ENCRYPTION_KEY, which is used instead, and where
 * the app encrypts itself (host-secrets.ts): the saved key is never read then. Two more lose nothing to a refused read but would redo work on every use:
 * the game assets' list (asset-manifest.service.ts, a few hundred bytes per asset), which the background library, the
 * game assets and the music agent read on requests and would scan and write again each time, and the default game
 * assets' hash (seed-game-assets.ts), which tells each start the bundle is already copied. The built-in model's
 * settings (services/sidecar/sidecar-model.service.ts) are read from property getters that the decision routes and
 * the memory routes reach on a phone too, and a refused read there writes the defaults over them: 24 settings, about
 * 600 bytes, of which only four model paths and names are text. The shipped files read synchronously are listed after
 * them.
 */
const KEPT_READABLE = (root: string) => [
  `${root}/parameter-refusals.json`,
  `${root}/expunge-in-progress.json`,
  dataPath(root, "backgrounds", "organization.json"),
  dataPath(root, "backgrounds", "meta.json"),
  dataPath(root, "gameAssets", "meta.json"),
  dataPath(root, "gameAssets", "manifest.json"),
  dataPath(root, "gameAssets", ".default-assets-seeded.sha256"),
  dataPath(root, "models", "sidecar-config.json"),
  `${root}/.remote-login.json`,
  `${root}/.remote-sessions.json`,
  `${root}/.admin-secret.json`,
  ...(hostSetting("ENCRYPTION_KEY")?.trim() || hostSecrets() ? [] : [`${root}/.encryption-key`]),
  // Shipped: the build's facts, which config/build-info.ts reads synchronously for the health answer and the logs.
  "/packages/server/src/config/build-meta.json",
];

/**
 * What the core keeps of its own settings (platform-web/env.ts), relative to the data folder: the request time limits
 * saved in Settings, where the packaged desktop app keeps them too, whose .env is in its data folder, the switches
 * that take the place of a computer's .env lines, and which AI providers may get what the person writes
 * (platform-web/provider-permissions.ts). A profile, a backup and a data clear each name what they take, and
 * none names these files, so they outlast them and are in no archive. Only the phone's own backup or transfer to a new
 * phone takes them along, with the whole data folder. Read at open with the files above, but one storage cannot read
 * does not stop the start: the core then runs on the defaults.
 */
export const REQUEST_TIMEOUTS_FILE = ".env.timeouts.json";
export const PHONE_SWITCHES_FILE = ".phone-switches.json";
export const PROVIDER_PERMISSIONS_FILE = ".provider-permissions.json";

/**
 * Reads the backend's file list and makes the layer answer for the folder `root`, the core's data folder (DATA_DIR,
 * /packages/server/data unless the host's settings name another), and for the files the Engine ships with when the app
 * handed them over (shipped-files.ts). Call it once, before the core loads.
 */
export async function openDeviceFiles(backend: DeviceFileBackend, root: string): Promise<void> {
  if (state) throw new Error("The phone's files were already opened");
  if (!root.startsWith("/")) throw new TypeError("The phone's data folder must be an absolute path");
  let nextIno = 1;
  const shipped = openShippedTree(() => nextIno++);
  const dataRoot = resolve(root);
  for (const [path, entry] of shipped?.entries ?? []) {
    // The data folder would hide a shipped file inside it, and a shipped file cannot hold it.
    if (
      !entry.folder &&
      (path === dataRoot || path.startsWith(insideOf(dataRoot)) || dataRoot.startsWith(`${path}/`))
    ) {
      throw new Error(`The phone's data folder ${dataRoot} overlaps the shipped file ${path}: open it elsewhere`);
    }
  }
  const listed = await backend.list();
  const now = Date.now();
  const next: State = {
    backend,
    root: dataRoot,
    entries: new Map(),
    children: new Map(),
    confirmed: new Map(),
    waiting: new Set(),
    held: new Map(),
    scopes: new Set(),
    tail: Promise.resolve(),
    queued: 0,
    failures: [],
    readableBytes: 0,
    peakReadableBytes: 0,
    notReadyReads: [],
    nextIno,
    settling: null,
    unsettled: null,
    unsure: false,
    writing: new Map(),
    unsynced: new Set(),
    shipped,
    shippedHeld: new Map(),
  };
  next.entries.set("", { folder: true, size: 0, mtimeMs: now, birthtimeMs: now, ino: next.nextIno++ });
  for (const [relative, file] of byPath(listed)) {
    show(next, relative, { ...file, birthtimeMs: file.mtimeMs, ino: next.nextIno++ }, false);
  }
  state = next;
  await emptyTemporaryFolder(next);
  try {
    const settings = [REQUEST_TIMEOUTS_FILE, PHONE_SWITCHES_FILE, PROVIDER_PERMISSIONS_FILE].map((file) =>
      absoluteOf(next, file),
    );
    await makeReadable([...KEPT_READABLE(next.root), ...settings]);
    // Their readers would take its error as "no file": one the storage cannot read stops the start instead.
    for (const path of KEPT_READABLE(next.root)) {
      const place = placeOf(path);
      const error =
        "relative" in place
          ? next.entries.get(place.relative)?.error
          : "shipped" in place
            ? next.shippedHeld.get(place.shipped)?.error
            : undefined;
      if (error) throw error;
    }
  } catch (error) {
    state = null;
    throw error;
  }
}

/**
 * Empties the temporary folder when the layer opens: what a run that stopped left there is half-built. Storage refusing
 * it does not stop the start. What is left takes up space and nothing else: no list of the data folder shows it, what
 * is built there gets a new name each time, and the next start tries again.
 */
async function emptyTemporaryFolder(current: State) {
  const path = absoluteOf(current, TEMPORARY_FOLDER);
  const there = current.entries.get(TEMPORARY_FOLDER);
  if (there && (!there.folder || current.children.has(TEMPORARY_FOLDER))) {
    const remove = { kind: "any", recursive: true, force: true, syscall: "rm" } as const;
    await removePath(path, remove, false).catch((error: unknown) => {
      if (!current.entries.has(TEMPORARY_FOLDER)) return;
      const files = subtree(seen(current), TEMPORARY_FOLDER).filter((left) => !current.entries.get(left)!.folder);
      const bytes = files.reduce((sum, left) => sum + current.entries.get(left)!.size, 0);
      warn(
        error,
        "[device-files] The phone's storage refused to empty the temporary folder %s: %d files (%d bytes) from an " +
          "earlier run stay there until a later start can remove them",
        path,
        files.length,
        bytes,
      );
    });
  }
  await makeTemporaryFolder(current);
}

/** Makes the temporary folder unless it is there. Storage refusing it is logged, and the next tmpdir() asks again. */
async function makeTemporaryFolder(current: State) {
  if (current.entries.has(TEMPORARY_FOLDER)) return;
  const path = absoluteOf(current, TEMPORARY_FOLDER);
  await makeFolder(path, false, false).done.catch((error: unknown) =>
    warn(
      error,
      "[device-files] The phone's storage refused to make the temporary folder %s: backups, exports and imports, " +
        "which are built there, fail until it can be made",
      path,
    ),
  );
}

/** Logs without loading the logger with this module, which the host opens before it loads the core. */
function warn(error: unknown, message: string, ...values: unknown[]) {
  void import("../lib/logger.js").then(({ logger }) => logger.warn(error, message, ...values));
}

/**
 * Resolves once every backend call made before it is done. Rejects with what the backend refused among the
 * synchronous calls since the last flush (an asynchronous call's caller got its own error), then forgets them.
 */
export async function flushDeviceFiles(): Promise<void> {
  const current = opened();
  await current.tail;
  // Taken before the wait below, in which calls made since may be refused: those are for the flush that follows them.
  const failures = current.failures.splice(0);
  if (current.unsettled) {
    // Not left to the changes made since: the next call to end works out what the core sees.
    current.unsettled.turns = Infinity;
    await current.unsettled.over;
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, "The phone's storage refused some file changes");
}

/** The data folder the files were opened at, or null before openDeviceFiles(). */
export function deviceFilesRoot(): string | null {
  return state?.root ?? null;
}

/** Whether the files were opened with the files the Engine ships with (provideShippedFiles() before them). */
export function deviceFilesShipped(): boolean {
  return Boolean(state?.shipped);
}

export function deviceFileStats(): DeviceFileStats {
  const current = opened();
  let folders = 0;
  for (const entry of current.entries.values()) if (entry.folder) folders += 1;
  let readableFiles = 0;
  for (const relative of current.held.keys()) if (current.entries.get(relative)?.contents?.bytes) readableFiles += 1;
  for (const held of current.shippedHeld.values()) if (held.bytes) readableFiles += 1;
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

/**
 * Where an absolute path falls: inside the data folder, at or above it, a shipped file or a folder on the way to one
 * (its absolute path), or elsewhere.
 */
type Place = { relative: string } | { above: string } | { shipped: string } | { outside: true };

/** What every path inside the data folder starts with: the folder and a "/", or "/" alone for the root. */
const insideOf = (root: string) => (root === "/" ? root : `${root}/`);

export function placeOf(path: string): Place {
  const { root, shipped } = opened();
  const absolute = resolve(path);
  if (absolute === root) return { relative: "" };
  if (absolute.startsWith(insideOf(root))) return { relative: absolute.slice(insideOf(root).length) };
  if (absolute === "/" || root.startsWith(`${absolute}/`)) {
    // The next part on the way down to the data folder.
    return { above: root.slice(absolute === "/" ? 1 : absolute.length + 1).split("/")[0]! };
  }
  if (shipped?.entries.has(absolute)) return { shipped: absolute };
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
  if ("shipped" in place) return current.shipped!.entries.get(place.shipped);
  if ("outside" in place) return undefined;
  return current.entries.get(place.relative);
}

/** The entry at `path`; throws Node's error for `syscall` when there is none. */
export function infoOf(path: string, syscall: string): Info {
  const current = opened();
  const place = placeOf(path);
  if ("above" in place) return ABOVE;
  if ("shipped" in place) return current.shipped!.entries.get(place.shipped)!;
  if ("outside" in place) throw fsError("ENOENT", syscall, path);
  const entry = current.entries.get(place.relative);
  if (!entry) throw fsError(missingCode(current, place.relative), syscall, path);
  return entry;
}

/**
 * The names in a folder, sorted. The data folder's list leaves out the temporary folder, so nothing that walks the
 * data folder takes what is being built there for data; it is still there for a call that names it.
 */
export function namesIn(path: string, syscall = "scandir"): Array<{ name: string; folder: boolean }> {
  const current = opened();
  const place = placeOf(path);
  const byName = (a: { name: string }, b: { name: string }) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  if ("above" in place || "shipped" in place) {
    const info = infoOf(path, syscall);
    if (!info.folder) throw fsError("ENOTDIR", syscall, path);
    // A folder on the way to the data folder may also hold shipped files.
    const absolute = resolve(path);
    const names = new Map<string, boolean>("above" in place ? [[place.above, true]] : []);
    for (const name of current.shipped?.children.get(absolute) ?? []) {
      names.set(name, current.shipped!.entries.get(absolute === "/" ? `/${name}` : `${absolute}/${name}`)!.folder);
    }
    return [...names].map(([name, folder]) => ({ name, folder })).sort(byName);
  }
  const info = infoOf(path, syscall);
  if (!info.folder) throw fsError("ENOTDIR", syscall, path);
  const relative = (place as { relative: string }).relative;
  return [...(current.children.get(relative) ?? [])]
    .filter((child) => child !== TEMPORARY_FOLDER)
    .map((child) => ({ name: basename(child), folder: current.entries.get(child)!.folder }))
    .sort(byName);
}

/**
 * The layer's temporary folder, relative to the data folder: node:os's tmpdir() on the phone. Storage serves the data
 * folder only, so it is in there, under a name the computer's Engine never makes or reads.
 */
export const TEMPORARY_FOLDER = ".phone-temporary";

/** The temporary folder's absolute path. Storage is asked for the folder again when it could not make it before. */
export function temporaryFolder(): string {
  const current = opened();
  void makeTemporaryFolder(current);
  return absoluteOf(current, TEMPORARY_FOLDER);
}

/** The relative path of a place a change may touch: inside the data folder and not the data folder itself. */
function changeable(path: string, syscall: string, errorPath = path, dest?: string): string {
  const place = placeOf(path);
  if ("relative" in place && place.relative !== "") return place.relative;
  // The data folder, the shipped files and everything else outside it are not the phone's to change.
  throw fsError("EROFS", syscall, errorPath, dest);
}

/** chmod: modes are fixed on the phone, so the entry must exist and nothing changes; a shipped one is read-only. */
export function changeMode(path: string): void {
  infoOf(path, "chmod");
  if ("shipped" in placeOf(path)) throw fsError("EROFS", "chmod", path);
}

/** A folder at `path` that a whole-file write meets: one in the data folder, or a shipped one. */
function folderAt(current: State, path: string): boolean {
  const place = placeOf(path);
  if ("shipped" in place) return current.shipped!.entries.get(place.shipped)!.folder;
  return "relative" in place && current.entries.get(place.relative)?.folder === true;
}

const absoluteOf = (current: State, relative: string) =>
  relative ? `${insideOf(current.root)}${relative}` : current.root;

// The two states. Every change to what the core sees goes through show(), which first keeps the confirmed entry of a
// path it is the first to change; the confirmed state is changed only when storage takes a change.

/** A state a change applies to, as storage would carry it out there. */
type Tree = {
  get(relative: string): Entry | undefined;
  set(relative: string, entry: Entry | null): void;
  childrenOf(relative: string): Iterable<string>;
};

/** What the core sees. */
const seen = (current: State): Tree => ({
  get: (relative) => current.entries.get(relative),
  set: (relative, entry) => show(current, relative, entry),
  childrenOf: (relative) => current.children.get(relative) ?? [],
});

/** The confirmed state: what the core sees, except where `confirmed` holds another entry. */
function confirmedState(current: State): Tree {
  const get = (relative: string) =>
    current.confirmed.has(relative) ? (current.confirmed.get(relative) ?? undefined) : current.entries.get(relative);
  return {
    get,
    // A path where the two agree again leaves the map, which so stays as small as the changes still waiting.
    set: (relative, entry) => {
      if ((current.entries.get(relative) ?? null) === entry) current.confirmed.delete(relative);
      else current.confirmed.set(relative, entry);
    },
    childrenOf: (relative) => {
      const names = new Set<string>();
      if (!get(relative)?.folder) return names;
      for (const child of current.children.get(relative) ?? []) if (get(child)) names.add(child);
      for (const [path, entry] of current.confirmed) if (entry && path && parentOf(path) === relative) names.add(path);
      return names;
    },
  };
}

/**
 * Makes `relative` show `entry` (null: nothing) to the core. Unless `keep` is false, the first change to a path since
 * the confirmed state last matched what the core sees keeps the confirmed entry there.
 */
function show(current: State, relative: string, entry: Entry | null, keep = true) {
  const old = current.entries.get(relative) ?? null;
  if (old === entry) return;
  if (keep && !current.confirmed.has(relative)) current.confirmed.set(relative, old);
  const parent = parentOf(relative);
  const siblings = current.children.get(parent);
  if (entry) {
    current.entries.set(relative, entry);
    if (siblings) siblings.add(relative);
    else current.children.set(parent, new Set([relative]));
  } else {
    current.entries.delete(relative);
    siblings?.delete(relative);
    if (siblings?.size === 0) current.children.delete(parent);
  }
  if (current.held.has(relative)) {
    retain(current, entry);
    release(current, old);
  }
}

/** Every path under `relative` in `tree`, deepest first, `relative` itself last. */
function subtree(tree: Tree, relative: string): string[] {
  const paths: string[] = [];
  const walk = (at: string) => {
    for (const child of [...tree.childrenOf(at)]) walk(child);
    paths.push(at);
  };
  walk(relative);
  return paths;
}

/** Whether a file can be put at `relative` in `tree`: its folder is there and no folder is at its name. */
const fileFits = (tree: Tree, relative: string) =>
  tree.get(parentOf(relative))?.folder === true && !tree.get(relative)?.folder;

/** A copy's or append's file, numbered and timed as the file it replaces, or as made at the call. */
const madeFile = (
  current: State,
  stamp: Stamp,
  replaced: Entry | undefined,
  size: number,
  contents: Contents,
  from: Entry | undefined,
): Entry => ({
  folder: false,
  size,
  mtimeMs: stamp.mtimeMs,
  birthtimeMs: replaced?.birthtimeMs ?? stamp.mtimeMs,
  ino: replaced?.ino ?? (stamp.ino ??= current.nextIno++),
  contents,
  from,
});

/**
 * Applies `change` to `tree` as storage carries it out, or not at all where it cannot (its file or folder is gone, its
 * folder is missing or is a file, its name is taken by what storage will not replace). `taken` applies a copy or append
 * that storage took to the confirmed state: the entry it last gave its file, with storage's bytes. Without it, the file
 * is worked out from `tree`.
 */
function apply(current: State, tree: Tree, change: Change, taken = false) {
  switch (change.kind) {
    case "write":
      if (fileFits(tree, change.path)) tree.set(change.path, change.entry);
      return;
    case "folders":
      for (const [index, path] of change.paths.entries()) {
        const there = tree.get(path);
        // A folder already there is kept, as storage's makeFolder keeps it.
        if (there?.folder) continue;
        if (there || !tree.get(parentOf(path))?.folder) return;
        tree.set(path, change.entries[index]!);
      }
      return;
    case "remove":
      if (tree.get(change.path)) for (const gone of subtree(tree, change.path)) tree.set(gone, null);
      return;
    case "rename": {
      const { from, to } = change;
      const source = tree.get(from);
      const target = tree.get(to);
      if (!source || !tree.get(parentOf(to))?.folder || to.startsWith(`${from}/`)) return;
      if (target && (target.folder !== source.folder || (target.folder && [...tree.childrenOf(to)].length > 0))) return;
      const moved = subtree(tree, from);
      if (target) tree.set(to, null);
      for (const old of [...moved].reverse()) tree.set(to + old.slice(from.length), tree.get(old)!);
      for (const old of moved) tree.set(old, null);
      return;
    }
    case "copy":
    case "append": {
      const path = change.kind === "copy" ? change.to : change.path;
      if (taken) {
        if (change.entry) tree.set(path, change.entry);
        return;
      }
      const there = tree.get(path);
      change.entry = undefined;
      if (!fileFits(tree, path)) return;
      if (change.kind === "copy") {
        const source = tree.get(change.from);
        if (!source || source.folder) return;
        change.entry = madeFile(current, change.stamp, there, source.size, contentsOf(source), source);
        tree.set(path, change.entry);
        return;
      }
      const before = there && there.size > 0 ? contentsOf(there) : null;
      const contents: Contents = { heldBy: 0, sending: 0, added: change.added, appendedTo: before };
      contents.head = before ? before.head : headOf(change.added);
      const known = before ? before.bytes : new Uint8Array(0);
      if (known) contents.bytes = joined(known, change.added);
      const size = (there?.size ?? 0) + change.added.byteLength;
      change.entry = madeFile(current, change.stamp, there, size, contents, there);
      tree.set(path, change.entry);
      // Kept only while a name kept readable shows them.
      forget(current, contents);
      return;
    }
  }
}

/**
 * Works out what the core sees again, from the confirmed state and the changes still waiting, after storage refused
 * one or answered other than the layer expected. Nothing is put back by hand: the paths where the two differ go back to
 * the confirmed state, and each waiting change is applied again in order. That walks every change still waiting, so
 * settle() does it once for a run of refusals.
 */
function workOut(current: State) {
  const differing = current.confirmed;
  current.confirmed = new Map();
  current.settling = new Set();
  try {
    for (const [relative, entry] of differing) show(current, relative, entry, false);
    for (const change of current.waiting) apply(current, seen(current), change);
  } finally {
    const letGo = current.settling;
    current.settling = null;
    for (const contents of letGo) forget(current, contents);
  }
}

// Readable bytes

function contentsOf(entry: Entry): Contents {
  return (entry.contents ??= { heldBy: 0, sending: 0 });
}

function countReadable(current: State, bytes: number) {
  current.readableBytes += bytes;
  if (current.readableBytes > current.peakReadableBytes) current.peakReadableBytes = current.readableBytes;
}

/** A name kept readable shows `entry` from now on. */
function retain(current: State, entry: Entry | null | undefined) {
  if (!entry || entry.folder) return;
  const contents = contentsOf(entry);
  contents.heldBy += 1;
  if (contents.bytes) countReadable(current, contents.bytes.byteLength);
}

/** A name kept readable no longer shows `entry`. */
function release(current: State, entry: Entry | null | undefined) {
  if (!entry?.contents || entry.folder) return;
  const { contents } = entry;
  contents.heldBy -= 1;
  if (contents.bytes) countReadable(current, -contents.bytes.byteLength);
  forget(current, contents);
}

/** Drops the bytes of `contents` once nothing needs them: no name kept readable shows them, no waiting write sends them. */
function forget(current: State, contents: Contents) {
  if (!contents.bytes || contents.heldBy > 0 || contents.sending > 0) return;
  if (current.settling) current.settling.add(contents);
  else delete contents.bytes;
}

/** Storage gave `bytes` for `contents`: the first byte is known, and a readable name has them. */
function learn(current: State, contents: Contents, bytes: Uint8Array) {
  contents.head = headOf(bytes);
  if (contents.bytes || contents.heldBy === 0) return;
  contents.bytes = bytes;
  countReadable(current, contents.heldBy * bytes.byteLength);
}

/** Storage holds `bytes` in the file `entry`, as a read of it that worked or a write it took shows: no read error is left. */
function learnFile(current: State, entry: Entry, bytes: Uint8Array) {
  delete entry.error;
  entry.size = bytes.byteLength;
  learn(current, contentsOf(entry), bytes);
}

function hold(current: State, relative: string) {
  const held = current.held.get(relative);
  if (held) {
    held.holds += 1;
    return;
  }
  current.held.set(relative, { holds: 1, reads: 0 });
  retain(current, current.entries.get(relative));
}

function unhold(current: State, relative: string) {
  const held = current.held.get(relative);
  if (!held) return;
  held.holds -= 1;
  if (held.holds > 0) return;
  current.held.delete(relative);
  release(current, current.entries.get(relative));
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

function joined(before: Uint8Array, added: Uint8Array): Uint8Array {
  const whole = new Uint8Array(before.byteLength + added.byteLength);
  whole.set(before, 0);
  whole.set(added, before.byteLength);
  return whole;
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
  const shipped = [
    ...new Set(
      paths.flatMap((path) => {
        const place = placeOf(path);
        return "shipped" in place ? [place.shipped] : [];
      }),
    ),
  ];
  const scopePlace = options.alsoWritesUnder === undefined ? null : placeOf(options.alsoWritesUnder);
  const scope: Scope | null =
    scopePlace && "relative" in scopePlace ? { prefix: scopePlace.relative, paths: new Set() } : null;
  for (const relative of relatives) hold(current, relative);
  for (const absolute of shipped) holdShipped(current, absolute);
  if (scope) current.scopes.add(scope);
  if (current.unsure) await settled(current);
  const readsAtStart = new Map(relatives.map((relative) => [relative, current.held.get(relative)!.reads]));
  const shippedReadsAtStart = new Map(shipped.map((absolute) => [absolute, current.shippedHeld.get(absolute)!.reads]));
  let released = false;
  const lease: ReadableLease = {
    release() {
      if (released) return;
      released = true;
      for (const relative of relatives) unhold(current, relative);
      for (const absolute of shipped) unholdShipped(current, absolute);
      if (scope) {
        current.scopes.delete(scope);
        for (const relative of scope.paths) unhold(current, relative);
      }
    },
    wasRead: () =>
      relatives.some((relative) => (current.held.get(relative)?.reads ?? 0) > readsAtStart.get(relative)!) ||
      shipped.some((absolute) => (current.shippedHeld.get(absolute)?.reads ?? 0) > shippedReadsAtStart.get(absolute)!),
  };
  await Promise.all([
    ...relatives.map((relative) => fetchHeld(current, relative)),
    ...shipped.map((absolute) => fetchShipped(current, absolute)),
  ]);
  return lease;
}

function holdShipped(current: State, absolute: string) {
  const held = current.shippedHeld.get(absolute);
  if (held) held.holds += 1;
  else current.shippedHeld.set(absolute, { holds: 1, reads: 0 });
}

function unholdShipped(current: State, absolute: string) {
  const held = current.shippedHeld.get(absolute);
  if (!held || --held.holds > 0) return;
  current.shippedHeld.delete(absolute);
  if (held.bytes) countReadable(current, -held.bytes.byteLength);
}

/**
 * Reads a held shipped file's bytes from the app's files, unless they are there. A failed read is kept as its error
 * until a read of the file works, as in the data folder; bytes another read brought meanwhile stand.
 */
async function fetchShipped(current: State, absolute: string) {
  const held = current.shippedHeld.get(absolute);
  if (!held || held.bytes || current.shipped!.entries.get(absolute)!.folder) return;
  try {
    const bytes = await current.shipped!.read(absolute);
    // Unless released meanwhile.
    if (current.shippedHeld.get(absolute) === held) keepShipped(current, held, bytes);
  } catch (failure) {
    if (current.shippedHeld.get(absolute) === held && !held.bytes) held.error = backendError(failure, "open", absolute);
  }
}

/** A read of a held shipped file worked: its bytes stay readable while it is held, and no read error is left. */
function keepShipped(current: State, held: ShippedHeld, bytes: Uint8Array) {
  delete held.error;
  if (held.bytes) return;
  held.bytes = bytes;
  countReadable(current, bytes.byteLength);
}

/**
 * Fetches a held file's bytes after the calls queued before, unless they are known by then or it is no file. With
 * `reserve`, the turn is taken even when they are known now, for a call before it that may make them unknown.
 */
function fetchHeld(current: State, relative: string, reserve = false): Promise<void> {
  // The bytes may be known from a copy while this file's own last read failed: storage is asked for this file again.
  const known = (entry: Entry) => entry.contents?.bytes && !entry.error;
  const entry = current.entries.get(relative);
  if (!current.held.has(relative) || !entry || entry.folder || (known(entry) && !reserve)) return Promise.resolve();
  return enqueue(current, async (backend) => {
    const now = current.entries.get(relative);
    if (!current.held.has(relative) || !now || now.folder || known(now)) return;
    await fetchContents(current, backend, now, relative);
  });
}

/**
 * Reads the bytes of `wanted`, the file at `near`, in a turn of the queue, from a file storage holds them in now:
 * `near`, or the one a waiting rename or copy takes them from. An append's bytes are what it adds to the contents
 * before it. Contents that only a waiting change gives storage are left to that change. A file whose last read failed is
 * read even when a copy of it gave its bytes. Never rejects: a failed read is kept as the error of the file read and of
 * `wanted`.
 */
async function fetchContents(current: State, backend: DeviceFileBackend, wanted: Entry, near: string) {
  const appends: Contents[] = [];
  let base: Contents | null = contentsOf(wanted);
  while (base && !base.bytes && base.added) {
    appends.unshift(base);
    base = base.appendedTo ?? null;
  }
  let bytes = base ? (wanted.error ? undefined : base.bytes) : new Uint8Array(0);
  if (!bytes && base) {
    const at = storedAt(current, wanted, base, near);
    if (at === undefined) return;
    const stored = confirmedState(current).get(at)!;
    try {
      bytes = await backend.read(at);
    } catch (failure) {
      stored.error = wanted.error = backendError(failure, "open", absoluteOf(current, near));
      return;
    }
    learnFile(current, stored, bytes);
  }
  for (const contents of appends) {
    bytes = joined(bytes!, contents.added!);
    learn(current, contents, bytes);
  }
  delete wanted.error;
}

/**
 * The name storage holds the file `wanted` at, as far as the layer knows, `near` when it is there; for a file a waiting
 * copy or append makes, the name of the file it takes the bytes `contents` from. Never a name that only shows the same
 * contents: storage may have lost one of two copies, and the other's bytes would hide that.
 */
function storedAt(current: State, wanted: Entry, contents: Contents, near: string): string | undefined {
  for (let file: Entry | undefined = wanted; file; file = file.from) {
    if (file.contents !== contents) continue;
    if (confirmedState(current).get(near) === file) return near;
    // Moved or copied by a waiting change: rare, so the list is searched.
    for (const [relative, entry] of current.confirmed) if (entry === file) return relative;
    for (const [relative, entry] of current.entries) {
      if (entry === file && !current.confirmed.has(relative)) return relative;
    }
  }
  return undefined;
}

/**
 * After what the core sees was worked out again: the bytes names kept readable need and the layer lost, read from
 * storage in the same turn of the queue, so no flush, fsync or rejection that waits for the queue answers before
 * they are readable. A file with a read error keeps it until a read of it works.
 */
async function refetch(current: State, backend: DeviceFileBackend) {
  for (const relative of [...current.held.keys()]) {
    const entry = current.entries.get(relative);
    if (!current.held.has(relative) || !entry || entry.folder || entry.size === 0) continue;
    // A file a handle writes is read once the handle closes.
    if (current.writing.has(entry.ino)) continue;
    if (!contentsOf(entry).bytes && !entry.error) await fetchContents(current, backend, entry, relative);
  }
}

/** The whole file, if it is readable now. Counts a read, which a lease's wasRead() reports. */
export function readSync(path: string, syscall = "open"): Uint8Array {
  const current = opened();
  const info: Entry = infoOf(path, syscall);
  if (info.folder) throw fsError("EISDIR", "read");
  const place = placeOf(path);
  if ("shipped" in place) {
    const held = current.shippedHeld.get(place.shipped);
    if (held?.error) throw held.error;
    const bytes = info.size === 0 ? new Uint8Array(0) : held?.bytes;
    if (!bytes) {
      if (current.notReadyReads.length < 100) current.notReadyReads.push(place.shipped);
      throw new FileNotReadyError(place.shipped);
    }
    if (held) held.reads += 1;
    return bytes;
  }
  const { relative } = place as { relative: string };
  const held = current.held.get(relative);
  // A read storage failed is the answer until one works, for an empty file too.
  if (held && info.error) throw info.error;
  // A file a handle writes may be anything between what was and what will be.
  const writing = current.writing.has(info.ino);
  if (info.size === 0 && !writing && !info.error) {
    if (held) held.reads += 1;
    return new Uint8Array(0);
  }
  const bytes = held && !writing && info.contents?.bytes;
  if (!held || !bytes) {
    if (current.notReadyReads.length < 100) current.notReadyReads.push(absoluteOf(current, relative));
    throw new FileNotReadyError(absoluteOf(current, relative));
  }
  held.reads += 1;
  return bytes;
}

/**
 * `length` bytes from `position`, if they are known now: the file is readable, or only its first byte is asked for
 * and the layer has seen it.
 */
export function readRangeSync(path: string, position: number, length: number): Uint8Array {
  const info: Entry = infoOf(path, "read");
  if (info.folder) throw fsError("EISDIR", "read");
  const end = Math.min(info.size, position + length);
  // A file a handle writes is not readable synchronously: readSync says so.
  if (!opened().writing.has(info.ino)) {
    if (end <= position && !info.error) return new Uint8Array(0);
    const head = info.contents?.head;
    if (position === 0 && end === 1 && head !== undefined) return Uint8Array.of(head);
  }
  return readSync(path, "read").subarray(position, end);
}

/**
 * The whole file, from the readable bytes or else from the backend after the calls queued before. A file whose last
 * read failed is read from the backend, an empty one too.
 */
export async function readAsync(path: string): Promise<Uint8Array> {
  const current = opened();
  if (current.unsure) await settled(current);
  const info: Entry = infoOf(path, "open");
  if (info.folder) throw fsError("EISDIR", "read");
  const place = placeOf(path);
  if ("shipped" in place) {
    // Shipped files never change, so their reads take no turn in the queue. A file whose last read failed is read.
    const held = current.shippedHeld.get(place.shipped);
    if (held?.bytes) return held.bytes;
    if (info.size === 0 && !held?.error) return new Uint8Array(0);
    let bytes: Uint8Array;
    try {
      bytes = await current.shipped!.read(place.shipped);
    } catch (error) {
      throw backendError(error, "read", path);
    }
    // Held (its lease's read failed, or a lease came meanwhile): the bytes serve its synchronous reads too.
    const now = current.shippedHeld.get(place.shipped);
    if (now) keepShipped(current, now, bytes);
    return bytes;
  }
  const { relative } = place as { relative: string };
  const contents = info.contents;
  // A file a handle writes is read in its turn, after the handle's writes made before.
  const shortcut = !info.error && !current.writing.has(info.ino);
  if (shortcut && current.held.has(relative) && contents?.bytes) return contents.bytes;
  if (shortcut && info.size === 0) return new Uint8Array(0);
  return enqueue(current, async (backend) => {
    const bytes = await backend.read(relative);
    // What storage holds there now, which may not be what the core sees yet: a later change may be waiting.
    const read = confirmedState(current).get(relative);
    if (read && !read.folder) learnFile(current, read, bytes);
    return bytes;
  }).catch((error: unknown) => {
    throw backendError(error, "read", path);
  });
}

// The queue

/**
 * Runs `call` on the backend after every call queued before it. Anything but a change starts from what the core sees
 * worked out, and no call is answered before that is worked out again after a refusal (settle).
 */
function enqueue<T>(current: State, call: (backend: DeviceFileBackend) => Promise<T>, isChange = false): Promise<T> {
  current.queued += 1;
  const turn = current.tail.then(async () => {
    if (current.unsure) await relearn(current);
    if (!isChange) await settle(current);
    return call(current.backend);
  });
  const answer = turn.finally(() => current.unsettled?.over);
  const endTurn = async () => {
    const { unsettled } = current;
    // Half of the changes still waiting have had their turn since, or none is left.
    if (unsettled && (current.queued === 1 || ++unsettled.turns * 2 >= current.waiting.size)) {
      if (current.unsure) await relearn(current);
      await settle(current);
    }
    current.queued -= 1;
  };
  current.tail = turn.then(endTurn, endTurn);
  return answer;
}

/**
 * After storage refused changes: works out what the core sees again and fetches the bytes readable names need, then lets
 * go of the answers that wait for it. It runs inside a turn of the queue: when the queue is empty, before anything but a
 * change, and once the changes sent since the first refusal are half as many as still wait. So a burst storage refuses
 * is worked out a few times, not once per change, and no answer waits for more than half of what was queued.
 */
async function settle(current: State) {
  const { unsettled } = current;
  if (!unsettled) return;
  workOut(current);
  await refetch(current, current.backend);
  current.unsettled = null;
  unsettled.end();
}

/** Waits until the calls queued before are done and what the core sees is worked out. */
const settled = (current: State) => enqueue(current, async () => {});

/** What the core sees shows a refused change until settle(). */
function unsettle(current: State) {
  if (current.unsettled) return;
  let end = () => {};
  const over = new Promise<void>((resolve) => (end = resolve));
  current.unsettled = { turns: 0, over, end };
}

/**
 * A backend failure as Node's error: its own code when it has one of Node's, ENOSPC for a full quota, else EIO. A
 * handle's call names no path, as Node's do not.
 */
function backendError(error: unknown, syscall: string, path?: string, dest?: string): FsError {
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
 * Applies `description` to what the core sees, and queues `send`, its backend call. When storage takes the change,
 * the confirmed state gets it too. When storage refuses it, the change leaves the waiting list, the confirmed state
 * takes what it left, and once what the core sees is worked out again (settle) an asynchronous caller gets Node's error;
 * a synchronous caller's is kept for flushDeviceFiles and logged. With `onlyNew`, a path, nothing is sent when storage
 * has anything there in the change's turn, though the core saw nothing: a removal before it may have been refused, or a
 * refused change may have been made. The caller gets EEXIST.
 */
function change(
  current: State,
  description: Change,
  send: (backend: DeviceFileBackend) => Promise<void>,
  error: { syscall: string; path: string; dest?: string },
  sync: boolean,
  onlyNew?: string,
): Promise<void> {
  apply(current, seen(current), description);
  current.waiting.add(description);
  const turn = async (backend: DeviceFileBackend) => {
    let asked = false;
    try {
      if (onlyNew !== undefined && (await isTaken(current, backend, onlyNew))) throw fsError("EEXIST", error.syscall);
      // An append at an end that may be wrong could go over bytes.
      if (description.kind === "append" && inDoubt(current, description.path)) throw fsError("EIO", error.syscall);
      asked = true;
      await send(backend);
    } catch (failure) {
      unsettle(current);
      if (asked) await takeWhatIsLeft(current, backend, description);
      current.waiting.delete(description);
      sent(current, description);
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
    current.waiting.delete(description);
    // Storage holds what the core sees once no change waits. While that still shows a refused change, the file a copy
    // or append made is worked out from the confirmed state instead of taken from there.
    if (current.waiting.size === 0 && !current.unsettled) current.confirmed.clear();
    else apply(current, confirmedState(current), description, !current.unsettled);
    sent(current, description);
  };
  const done = enqueue(current, turn, true);
  if (sync) done.catch(() => undefined);
  return done;
}

/** What storage has at `relative`: asked with a read of no bytes, else looked up in its list; null when neither says. */
async function storageHas(
  current: State,
  backend: DeviceFileBackend,
  relative: string,
): Promise<"file" | "folder" | "nothing" | null> {
  try {
    await backend.readPart(relative, 0, 0);
    return "file";
  } catch (failure) {
    const { code } = backendError(failure, "open");
    if (code === "EISDIR") return "folder";
    if (code === "ENOENT" || code === "ENOTDIR") return "nothing";
  }
  try {
    const listed = await listedAt(backend, relative);
    return listed ? (listed.folder ? "folder" : "file") : "nothing";
  } catch {
    current.unsure = true;
    return null;
  }
}

/** Whether storage has something at `relative` in this turn of the queue. */
async function isTaken(current: State, backend: DeviceFileBackend, relative: string): Promise<boolean> {
  if (confirmedState(current).get(relative)) return true;
  return current.unsure && (await storageHas(current, backend, relative)) !== "nothing";
}

/**
 * Storage refused `change`, which it may have made all the same (DeviceFileBackend): asks it, and the confirmed state
 * takes what is there. When storage does not say, the change is taken as not made and its names are in doubt until
 * storage's list is read (relearn). Until then an exclusive create asks storage and an append is refused, so that
 * neither goes over what the change may have left.
 */
async function takeWhatIsLeft(current: State, backend: DeviceFileBackend, change: Change) {
  const tree = confirmedState(current);
  if (change.kind === "remove" || change.kind === "rename") {
    const from = change.kind === "remove" ? change.path : change.from;
    if (!tree.get(from)) return;
    const there = await storageHas(current, backend, from);
    if (there === "nothing") apply(current, tree, change);
    if (there !== null) return;
    for (const path of [...subtree(tree, from), ...(change.kind === "rename" ? [change.to] : [])]) {
      doubt(current, path);
    }
    return;
  }
  if (change.kind === "folders") {
    // Those a recursive mkdir made before storage refused one are there, and that one may be.
    const made = change.made + ((await storageHas(current, backend, change.paths[change.made]!)) === "folder" ? 1 : 0);
    apply(current, tree, { ...change, paths: change.paths.slice(0, made) });
    return;
  }
  const path = change.kind === "copy" ? change.to : change.path;
  const before = tree.get(path);
  apply(current, tree, change);
  const made = tree.get(path);
  // Nothing can have been made where its folder or its source is missing.
  if (!made || made === before) return;
  tree.set(path, before ?? null);
  // A size that may be wrong tells nothing.
  if (inDoubt(current, path)) return;
  // The size tells the file that was there from the one the change makes: one byte past the shorter is enough. An append
  // may have left any part of what it adds, so all of that is asked for.
  const old = before?.size ?? 0;
  const least = Math.min(old, made.size);
  const between = Math.max(old, made.size) - least;
  let size: number;
  try {
    const part = await backend.readPart(path, least, change.kind === "append" ? between : Math.min(between, 1));
    size = change.kind === "append" || part.byteLength === 0 ? least + part.byteLength : least + between;
  } catch (failure) {
    // A new file keeps the number the core saw, so a handle opened on it meanwhile still finds it.
    if (backendError(failure, "open").code !== "ENOENT") await relist(current, backend, path, made.ino);
    return;
  }
  if (between > 0 && size === made.size) tree.set(path, made);
  else if (!before || between === 0 || size !== old) {
    // Either of two files of one size, or a part of an append: the size is known, the bytes are read when needed. The
    // time is the refused change's: the store skips a write to a file whose size and time are the ones it last saw.
    tree.set(path, { ...made, ino: before?.ino ?? made.ino, size, contents: { heldBy: 0, sending: 0 } });
  }
}

/** Whether storage may hold another file at `relative` than the layer knows, or one where it knows none. */
function inDoubt(current: State, relative: string): boolean {
  if (!current.unsure) return false;
  const known = confirmedState(current).get(relative);
  return !known || known.error !== undefined;
}

/**
 * Storage does not say what a refused change left at `relative`. A file the layer knew there keeps its name, but no
 * read is answered with the size and bytes it had: it has a read error until a read of it works or storage's list is
 * read. Its time is now, so the store writes to it again (takeWhatIsLeft).
 */
function doubt(current: State, relative: string) {
  const tree = confirmedState(current);
  const known = tree.get(relative);
  if (!known || known.folder) return;
  const error = fsError("EIO", "open", absoluteOf(current, relative));
  tree.set(relative, {
    ...known,
    mtimeMs: Date.now(),
    contents: { heldBy: 0, sending: 0 },
    error,
  });
}

/** A change storage answered: the bytes it sent are no longer held for it. */
function sent(current: State, description: Change) {
  if (description.kind === "write") {
    const sending = contentsOf(description.entry);
    sending.sending -= 1;
    forget(current, sending);
  } else if ((description.kind === "append" || description.kind === "copy") && description.entry) {
    // Storage holds the result now, or never will: nothing reads it as an addition or from its source any more.
    delete description.entry.from;
    if (description.kind === "append") {
      delete description.entry.contents!.added;
      delete description.entry.contents!.appendedTo;
    }
  }
}

// Changes. Each checks what the core sees as Node checks the disk, then goes through change().

function folderMustExist(current: State, relative: string, syscall: string, path: string, dest?: string) {
  const parent = current.entries.get(parentOf(relative));
  if (!parent) throw fsError(missingCode(current, relative), syscall, path, dest);
  if (!parent.folder) throw fsError("ENOTDIR", syscall, path, dest);
}

/** Where a write of a whole file may go, checked as Node checks it; `from` is a copy's source, named first in errors. */
function fileTarget(
  current: State,
  path: string,
  options: { exclusive?: boolean; syscall: string; from?: string; dest?: string },
): string {
  const { syscall } = options;
  const [errorPath, dest] = options.from === undefined ? [path, undefined] : [options.from, options.dest];
  // O_EXCL refuses anything at the name, a folder too.
  if (options.exclusive && findInfo(path)) throw fsError("EEXIST", syscall, errorPath, dest);
  if (folderAt(current, path)) throw fsError("EISDIR", syscall, errorPath, dest);
  const relative = changeable(path, syscall, errorPath, dest);
  if (current.entries.has(relative) && options.exclusive) throw fsError("EEXIST", syscall, errorPath, dest);
  folderMustExist(current, relative, syscall, errorPath, dest);
  return relative;
}

/** Creates or replaces a file's bytes. `exclusive` refuses an existing file with EEXIST, as the "wx" flag does. */
export function writeBytes(
  path: string,
  bytes: Uint8Array,
  options: { exclusive?: boolean; syscall?: string },
  sync: boolean,
): Promise<void> {
  const current = opened();
  const syscall = options.syscall ?? "open";
  const relative = fileTarget(current, path, { exclusive: options.exclusive, syscall });
  const existing = current.entries.get(relative);
  const now = Date.now();
  // The write holds its bytes until storage answers, so a rename or copy right after it carries them to a readable
  // name, as writeFileAtomicSync's write and rename do.
  const entry: Entry = {
    folder: false,
    size: bytes.byteLength,
    mtimeMs: now,
    birthtimeMs: existing?.birthtimeMs ?? now,
    ino: existing?.ino ?? current.nextIno++,
    contents: { bytes, head: headOf(bytes), heldBy: 0, sending: 1 },
  };
  holdForScopes(current, relative);
  return change(
    current,
    { kind: "write", path: relative, entry },
    (backend) => backend.write(relative, bytes),
    { syscall: "write", path },
    sync,
    options.exclusive ? relative : undefined,
  );
}

/**
 * Adds `added` to the end of the file, creating it, as appendFile does. What the core sees gets the addition at once.
 * When the append's turn comes, storage gets the addition as a part written at the end of the file as it holds it then,
 * and a sync: an append storage took is durable when it resolves. One it refused may have left any of its part, as a
 * failed append on Node may, and the layer asks storage how much. A name kept readable whose bytes the layer did not have
 * gets them after the append.
 */
export function appendBytes(path: string, added: Uint8Array): Promise<void> {
  const current = opened();
  if (folderAt(current, path)) throw fsError("EISDIR", "open", path);
  const relative = changeable(path, "open");
  folderMustExist(current, relative, "open", path);
  holdForScopes(current, relative);
  const stamp = { mtimeMs: Date.now(), ino: current.nextIno++ };
  const done = change(
    current,
    { kind: "append", path: relative, added, stamp },
    async (backend) => {
      const there = confirmedState(current).get(relative);
      const file = there && !there.folder ? there : undefined;
      // Not durable until the sync works: should it fail, a later sync of the file tries again.
      const ino = file?.ino ?? stamp.ino;
      current.unsynced.add(ino);
      await backend.writePart(relative, file ? file.size : 0, added);
      await backend.sync(relative);
      current.unsynced.delete(ino);
    },
    { syscall: "write", path },
    false,
  );
  return Promise.all([done, fetchHeld(current, relative)]).then(() => undefined);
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
    if ("outside" in place) throw fsError("EROFS", "mkdir", path);
    // What is there already: the data folder, a folder above it, or a shipped file or folder.
    if (recursive && findInfo(path)!.folder) return { first: undefined, done: Promise.resolve() };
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
  const entries = missing.map(() => ({
    folder: true,
    size: 0,
    mtimeMs: now,
    birthtimeMs: now,
    ino: current.nextIno++,
  }));
  const description: Extract<Change, { kind: "folders" }> = { kind: "folders", paths: missing, entries, made: 0 };
  const done = change(
    current,
    description,
    async (backend) => {
      for (const folder of missing) {
        await backend.makeFolder(folder);
        description.made += 1;
      }
    },
    { syscall: "mkdir", path },
    sync,
  );
  return { first: recursive ? absoluteOf(current, missing[0]!) : undefined, done };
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
  return change(
    current,
    { kind: "remove", path: relative },
    (backend) => backend.remove(relative),
    { syscall, path },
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
  const files = subtree(seen(current), fromRelative)
    .filter((old) => !current.entries.get(old)!.folder)
    .map((old) => toRelative + old.slice(fromRelative.length));
  for (const now of files) holdForScopes(current, now);
  const done = change(
    current,
    { kind: "rename", from: fromRelative, to: toRelative },
    (backend) => backend.rename(fromRelative, toRelative),
    { syscall: "rename", path: from, dest: to },
    sync,
  );
  // A held name that got a file whose bytes are not in memory: fetched from where storage holds them then.
  const fetched = files.map((now) => fetchHeld(current, now));
  if (sync || fetched.length === 0) return done;
  return Promise.all([done, ...fetched]).then(() => undefined);
}

/**
 * Copies a file's bytes to `to`; `exclusive` refuses an existing `to` with EEXIST, as COPYFILE_EXCL does. The list
 * changes at once, and the copy shows the contents its source shows. Storage copies what it holds at `from` when the
 * copy's turn comes, without the bytes passing through the page, so a copy of a write or append storage refuses copies
 * the file as storage keeps it. A name kept readable that the copy gives a file gets its bytes after the copy.
 */
export function copyPath(from: string, to: string, exclusive: boolean, sync: boolean): Promise<void> {
  const current = opened();
  const source = findInfo(from) as Entry | undefined;
  if (!source) {
    const place = placeOf(from);
    throw fsError("relative" in place ? missingCode(current, place.relative) : "ENOENT", "copyfile", from, to);
  }
  if (source.folder) throw fsError("EISDIR", "copyfile", from, to);
  const fromPlace = placeOf(from);
  if ("shipped" in fromPlace) return copyShipped(current, fromPlace.shipped, source.size, from, to, exclusive, sync);
  const fromRelative = (placeOf(from) as { relative: string }).relative;
  const target = findInfo(to);
  if (target?.folder) throw fsError("EISDIR", "copyfile", from, to);
  if (target && exclusive) throw fsError("EEXIST", "copyfile", from, to);
  const toRelative = changeable(to, "copyfile", from, to);
  folderMustExist(current, toRelative, "copyfile", from, to);
  holdForScopes(current, toRelative);
  const done = change(
    current,
    {
      kind: "copy",
      from: fromRelative,
      to: toRelative,
      stamp: { mtimeMs: Date.now(), ino: target ? undefined : current.nextIno++ },
    },
    (backend) => backend.copy(fromRelative, toRelative),
    { syscall: "copyfile", path: from, dest: to },
    sync,
    exclusive ? toRelative : undefined,
  );
  // The turn after the copy's is taken even when the core knows the copy's bytes now: a handle's write to the source
  // before the copy's turn makes them unknown. The turn fetches nothing when they are known.
  const fetched = fetchHeld(current, toRelative, true);
  if (sync) return done;
  return Promise.all([done, fetched]).then(() => undefined);
}

// Files changed in place: what handles and streams (file-handles.ts) call. See the top of this file for the rule.

/**
 * The most bytes one backend call carries: 1 MiB, which #11331 measured as fast as larger parts on Android (300 to 400
 * MiB/s), where 64 KiB parts were 3.5 to 5 times slower. Both sides hold a whole part while it is in flight.
 */
export const PART_BYTES = 1024 * 1024;

/**
 * A file a handle or stream works on: its number, and the name it was last seen at. A null name is a folder above the
 * data folder, which is always there and holds nothing to read.
 */
export type FileRef = { ino: number; relative: string | null };

/** The file or folder at `path`, for a handle opened on it; Node's error for `syscall` when there is none. */
export function fileRefOf(path: string, syscall: string): FileRef {
  const info = infoOf(path, syscall);
  const place = placeOf(path);
  // Nothing opens them so: their app's files are read whole (shipped-files.ts), which a handle or stream would repeat
  // for every part.
  if ("shipped" in place) throw notInPhoneBuild("a file handle or stream on a shipped file or folder");
  return { ino: info.ino, relative: "relative" in place ? place.relative : null };
}

/**
 * Where `ref`'s file is in what the core sees, or with `confirmed` in the confirmed state, following renames by its
 * number; undefined once it is gone.
 */
function placeOfFile(current: State, ref: FileRef, confirmed: boolean): string | undefined {
  if (ref.relative === null) return undefined;
  const tree = confirmed ? confirmedState(current) : seen(current);
  if (tree.get(ref.relative)?.ino === ref.ino) return ref.relative;
  // Moved since it was last seen: rare, so the list is searched.
  if (confirmed) {
    for (const [relative, entry] of current.confirmed) if (entry?.ino === ref.ino) return (ref.relative = relative);
  }
  for (const [relative, entry] of current.entries) {
    if (entry.ino === ref.ino && !(confirmed && current.confirmed.has(relative))) return (ref.relative = relative);
  }
  return undefined;
}

/** What the core sees of `ref`'s file now: ESTALE once it is gone, since storage keeps no file without a name. */
export function fileInfoOf(ref: FileRef, syscall: string): Info {
  const current = opened();
  if (ref.relative === null) return ABOVE;
  const at = placeOfFile(current, ref, false);
  if (at === undefined) throw fsError("ESTALE", syscall);
  return current.entries.get(at)!;
}

/** Where storage holds `ref`'s file in this turn of the queue: ESTALE once it is gone, EISDIR for a folder. */
function storedFile(current: State, ref: FileRef, syscall: string): string {
  if (ref.relative === null) throw fsError("EISDIR", syscall);
  const at = placeOfFile(current, ref, true);
  if (at === undefined) throw fsError("ESTALE", syscall);
  if (confirmedState(current).get(at)!.folder) throw fsError("EISDIR", syscall);
  return at;
}

/**
 * A handle's position. A read or write given one instead of a number takes the position in its own turn of the queue,
 * after every call made before it, and moves it on by what it read or wrote, as a file's position moves on Node.
 */
export type Cursor = { at: number };

const positionOf = (position: number | Cursor) => (typeof position === "number" ? position : position.at);

/** Up to `length` bytes (at most PART_BYTES) of `ref`'s file from `position`, as storage holds them in its turn. */
export function readFilePart(ref: FileRef, position: number | Cursor, length: number): Promise<Uint8Array> {
  const current = opened();
  return enqueue(current, async (backend) => {
    const at = storedFile(current, ref, "read");
    try {
      const bytes = await backend.readPart(at, positionOf(position), length);
      if (typeof position !== "number") position.at += bytes.byteLength;
      return bytes;
    } catch (failure) {
      throw backendError(failure, "read");
    }
  });
}

/**
 * Reads `ref`'s file from `position` into `target`, or with no target to the end of the file, in parts of at most
 * PART_BYTES, all in one turn of the queue, as one read on Node is one call; stops at the end of the file. Resolves
 * with the parts read into `target` or, with no target, the parts themselves. A cursor moves on by what was read, also
 * when storage refused a later part.
 */
export function readFileParts(ref: FileRef, position: number | Cursor, target?: Uint8Array): Promise<Uint8Array[]> {
  const current = opened();
  return enqueue(current, async (backend) => {
    const at = storedFile(current, ref, "read");
    const from = positionOf(position);
    const parts: Uint8Array[] = [];
    let got = 0;
    try {
      for (;;) {
        const wanted = target ? Math.min(PART_BYTES, target.byteLength - got) : PART_BYTES;
        if (wanted <= 0) break;
        const part = await backend.readPart(at, from + got, wanted);
        if (target) target.set(part, got);
        parts.push(part);
        got += part.byteLength;
        if (part.byteLength < wanted) break;
      }
    } catch (failure) {
      throw backendError(failure, "read");
    } finally {
      // Past what was read, also when a later part was refused, as several reads on Node leave the position.
      if (typeof position !== "number") position.at += got;
    }
    return parts;
  });
}

/**
 * Writes `bytes` into `ref`'s file at `position`, or at the end of the file as storage holds it then, in parts of
 * PART_BYTES, in one turn of the queue. The core sees the new size once storage took every part; a refusal rejects with
 * Node's error, and the file's size is then storage's.
 */
export function writeFilePart(ref: FileRef, position: number | Cursor | "end", bytes: Uint8Array): Promise<void> {
  const current = opened();
  return enqueue(current, async (backend) => {
    const at = storedFile(current, ref, "write");
    // An end that may be wrong could go over bytes (change).
    if (position === "end" && inDoubt(current, at)) throw fsError("EIO", "write");
    const before = confirmedState(current).get(at)!;
    const from = position === "end" ? before.size : positionOf(position);
    current.unsynced.add(ref.ino);
    try {
      for (let done = 0; done < bytes.byteLength; done += PART_BYTES) {
        await backend.writePart(at, from + done, bytes.subarray(done, done + PART_BYTES));
      }
    } catch (failure) {
      await refusedInPlace(current, backend, at);
      throw backendError(failure, "write");
    }
    // A part past the end of an empty file leaves zeros before it.
    const head = from === 0 ? bytes[0] : before.size === 0 ? 0 : before.contents?.head;
    // A size in doubt stays so: these bytes do not tell where the file ends.
    const error = inDoubt(current, at) ? before.error : undefined;
    changedInPlace(current, at, before, Math.max(before.size, from + bytes.byteLength), head, error);
    if (typeof position === "object") position.at += bytes.byteLength;
  });
}

/** Makes `ref`'s file `size` bytes long, as ftruncate does, in its turn of the queue. */
export function setFileSize(ref: FileRef, size: number): Promise<void> {
  const current = opened();
  return enqueue(current, async (backend) => {
    const at = storedFile(current, ref, "ftruncate");
    const before = confirmedState(current).get(at)!;
    current.unsynced.add(ref.ino);
    try {
      await backend.setSize(at, size);
    } catch (failure) {
      await refusedInPlace(current, backend, at);
      throw backendError(failure, "ftruncate");
    }
    changedInPlace(current, at, before, size, size === 0 ? undefined : before.size === 0 ? 0 : before.contents?.head);
  });
}

/**
 * Makes durable what handles changed in `ref`'s file since its last sync, after every call made before: a sync of the
 * file when there is something to sync, else nothing but the wait, as each other call is durable when it resolves. A
 * file that is gone has nothing left to keep.
 */
export function syncFile(ref: FileRef, syscall: string): Promise<void> {
  const current = opened();
  return enqueue(current, async (backend) => {
    if (!current.unsynced.has(ref.ino)) return;
    const at = placeOfFile(current, ref, true);
    if (at !== undefined) {
      try {
        await backend.sync(at);
      } catch (failure) {
        throw backendError(failure, syscall);
      }
    }
    current.unsynced.delete(ref.ino);
  });
}

/** A handle is about to change `ref`'s file: no synchronous read of the file is answered until it stops. */
export function startWriting(ref: FileRef) {
  const { writing } = opened();
  writing.set(ref.ino, (writing.get(ref.ino) ?? 0) + 1);
}

/** The handle closed: once no handle writes the file, a name kept readable that shows it gets its bytes again. */
export function stopWriting(ref: FileRef): Promise<void> {
  const current = opened();
  const left = (current.writing.get(ref.ino) ?? 1) - 1;
  if (left > 0) {
    current.writing.set(ref.ino, left);
    return Promise.resolve();
  }
  current.writing.delete(ref.ino);
  const at = placeOfFile(current, ref, false);
  return at === undefined ? Promise.resolve() : fetchHeld(current, at);
}

/** Storage took a change of the file at `at` in place: its confirmed entry has the new size, bytes not yet seen. */
function changedInPlace(
  current: State,
  at: string,
  before: Entry,
  size: number,
  head: number | undefined,
  error?: FsError,
) {
  const entry: Entry = {
    folder: false,
    size,
    mtimeMs: Date.now(),
    birthtimeMs: before.birthtimeMs,
    ino: before.ino,
    contents: { heldBy: 0, sending: 0, head },
    error,
  };
  // Nothing waits, so what the core sees is the confirmed state.
  if (current.waiting.size === 0) show(current, at, entry, false);
  else {
    confirmedState(current).set(at, entry);
    workOut(current);
  }
}

/** Storage refused a change of the file at `at` in place, which may have left any of it. */
async function refusedInPlace(current: State, backend: DeviceFileBackend, at: string) {
  await relist(current, backend, at);
  workOut(current);
  await refetch(current, backend);
}

/** The entry storage's list has for `relative`, or null for none; rejects when storage refuses the list. */
async function listedAt(backend: DeviceFileBackend, relative: string): Promise<DeviceFileEntry | null> {
  for (const entry of await backend.list()) {
    if (entry.path.split("/").filter(Boolean).join("/") === relative) return entry;
  }
  return null;
}

/**
 * After storage refused a part write or a size change at `relative`, which may have left any part of it, or did not say
 * what a refused whole-file change left there: the confirmed state takes the file from storage's list, its bytes
 * unknown. When the list fails too, nothing is known of the file but its name (doubt).
 * ponytail: storage's whole list is read for one file, since the contract has no call that answers for one; a refusal
 * is rare. A call that lists one path would make this as cheap as the refused call.
 */
async function relist(current: State, backend: DeviceFileBackend, relative: string, ino?: number) {
  const tree = confirmedState(current);
  const before = tree.get(relative);
  if (before?.folder) return;
  let listed: { folder: boolean; size: number; mtimeMs: number } | null;
  try {
    listed = await listedAt(backend, relative);
  } catch {
    current.unsure = true;
    doubt(current, relative);
    return;
  }
  if (!listed || listed.folder) {
    tree.set(relative, null);
    return;
  }
  tree.set(relative, {
    folder: false,
    size: listed.size,
    mtimeMs: listed.mtimeMs,
    birthtimeMs: before?.birthtimeMs ?? listed.mtimeMs,
    ino: before?.ino ?? ino ?? current.nextIno++,
    contents: { heldBy: 0, sending: 0 },
  });
}

/** Storage's list by relative path, a folder before what is in it, with the folders a backend that lists files only leaves out. */
function byPath(listed: Iterable<DeviceFileEntry>) {
  const files = new Map<string, { folder: boolean; size: number; mtimeMs: number }>();
  for (const { path, folder, size, mtimeMs } of listed) {
    const relative = path.split("/").filter(Boolean).join("/");
    if (!relative) continue;
    for (let at = relative.indexOf("/"); at >= 0; at = relative.indexOf("/", at + 1)) {
      const parent = relative.slice(0, at);
      if (!files.has(parent)) files.set(parent, { folder: true, size: 0, mtimeMs });
    }
    files.set(relative, { folder, size: folder ? 0 : size, mtimeMs });
  }
  return files;
}

/**
 * While storage has not said what a refused change left, before each turn and before what the core sees is worked out:
 * the confirmed state takes the names, sizes and times of storage's whole list where they differ from it, their bytes
 * unknown. A refused rename may have moved a folder to names the layer does not know, so no single file's answer would
 * do. Without a list the doubt stays, and the next turn asks again.
 */
async function relearn(current: State) {
  let listed: ReturnType<typeof byPath>;
  try {
    listed = byPath(await current.backend.list());
  } catch {
    return;
  }
  current.unsure = false;
  unsettle(current);
  const tree = confirmedState(current);
  const numbers = new Set<number>();
  for (const relative of new Set([...current.entries.keys(), ...current.confirmed.keys()])) {
    const known = tree.get(relative);
    if (known && relative && !listed.has(relative)) tree.set(relative, null);
    else if (known) numbers.add(known.ino);
  }
  for (const [relative, file] of listed) {
    const known = tree.get(relative);
    if (known && known.folder === file.folder && known.size === file.size && !known.error) continue;
    // The number the core sees at the name, so a handle opened there meanwhile finds the file.
    const shown = known ?? current.entries.get(relative);
    const ino = shown && (known || !numbers.has(shown.ino)) ? shown.ino : current.nextIno++;
    tree.set(relative, { ...file, birthtimeMs: known?.birthtimeMs ?? file.mtimeMs, ino });
  }
}

/**
 * Copies the shipped file at `absolute` into the data folder: a write whose bytes are read from the app's files when
 * its turn in the queue comes and let go of once storage has them, so copies hold one file's bytes at a time however
 * many are queued.
 */
function copyShipped(
  current: State,
  absolute: string,
  size: number,
  from: string,
  to: string,
  exclusive: boolean,
  sync: boolean,
): Promise<void> {
  const relative = fileTarget(current, to, { exclusive, syscall: "copyfile", from, dest: to });
  const existing = current.entries.get(relative);
  const now = Date.now();
  // Bytes already in memory (the source is kept readable, or empty) make the copy readable at once, as a copy in the
  // data folder of known bytes is. Others are read when the copy's turn comes; a name kept readable gets them then.
  const known = current.shippedHeld.get(absolute)?.bytes ?? (size === 0 ? new Uint8Array(0) : undefined);
  const entry: Entry = {
    folder: false,
    size,
    mtimeMs: now,
    birthtimeMs: existing?.birthtimeMs ?? now,
    ino: existing?.ino ?? current.nextIno++,
    contents: known ? { bytes: known, head: headOf(known), heldBy: 0, sending: 1 } : { heldBy: 0, sending: 1 },
  };
  holdForScopes(current, relative);
  return change(
    current,
    { kind: "write", path: relative, entry },
    async (backend) => {
      let bytes = known ?? current.shippedHeld.get(absolute)?.bytes;
      if (!bytes) {
        bytes = await current.shipped!.read(absolute);
        // The read worked, so a held source is readable again, even if storage then refuses the copy.
        const held = current.shippedHeld.get(absolute);
        if (held) keepShipped(current, held, bytes);
      }
      await backend.write(relative, bytes);
      learnFile(current, entry, bytes);
    },
    { syscall: "copyfile", path: from, dest: to },
    sync,
    exclusive ? relative : undefined,
  );
}
