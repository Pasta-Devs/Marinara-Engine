// File handles and file streams for the phone build (#11270): open() in node/fs/promises.ts, createReadStream and
// createWriteStream in node/fs.ts. They read and write parts of a file through the phone's file layer
// (device-files.ts), whose header says what the core sees of a file one of them changes, what a refusal does to it, and
// when its bytes are durable. None holds a whole file in the page: a read stream asks storage for one part of at most
// PART_BYTES at a time, when its reader wants more, and a write stream gathers small writes into one part of that
// size, which it sends before taking more. Each offers what the server's code calls and refuses the rest by name.
import type * as NodeFs from "node:fs";
import type { FileHandle as NodeFileHandle } from "node:fs/promises";
import {
  fileInfoOf,
  fileRefOf,
  fsError,
  notInPhoneBuild,
  PART_BYTES,
  readFilePart,
  setFileSize,
  startWriting,
  stopWriting,
  syncFile,
  writeBytes,
  writeFilePart,
  type FileRef,
} from "./device-files.js";
import { bigIntStatsOf, pathOf, statsOf, type PhoneBigIntStats, type PhoneStats } from "./fs-shapes.js";
import { Buffer, queueMicrotask as nextTick } from "./node/globals.js";
import { Readable, Writable } from "./node/stream.js";
import { invalidArgType, outOfRange } from "./out-of-range.js";

/** Linux's O_NOFOLLOW, which changes nothing where there are no links. */
const O_NOFOLLOW = 0o400000;

/** What a handle may do: read, write, and for "w" and "wx" the file it starts with. */
type Access = { read: boolean; write: boolean; create?: "empty" | "only-new" };

/**
 * The flags the server's code opens files with: reading ("r", O_RDONLY with O_NOFOLLOW or without), reading and writing
 * a file that exists ("r+"), writing a new or emptied file ("w") and writing a new file only ("wx").
 */
function accessOf(flags: NodeFs.OpenMode | undefined): Access {
  if (flags === undefined || flags === "r") return { read: true, write: false };
  if (typeof flags === "number" && (flags & ~O_NOFOLLOW) === 0) return { read: true, write: false };
  if (flags === "r+") return { read: true, write: true };
  if (flags === "w") return { read: false, write: true, create: "empty" };
  if (flags === "wx" || flags === "xw") return { read: false, write: true, create: "only-new" };
  throw notInPhoneBuild(`open with the "${flags}" flag`);
}

/** Node's error for a call on a handle that was closed. */
const closedError = (syscall: string) => Object.assign(new Error("file closed"), { code: "EBADF", syscall });

const isPosition = (position: number | null | undefined): position is number =>
  typeof position === "number" && position >= 0;

/** What a file handle offers on the phone. */
export type PhoneFileHandle = Pick<NodeFileHandle, "fd" | "close" | "sync" | "datasync"> & {
  read<T extends NodeJS.ArrayBufferView>(
    buffer: T,
    offset?: number | null,
    length?: number | null,
    position?: number | null,
  ): Promise<{ bytesRead: number; buffer: T }>;
  write<T extends Uint8Array>(
    buffer: T,
    offset?: number | null,
    length?: number | null,
    position?: number | null,
  ): Promise<{ bytesWritten: number; buffer: T }>;
  readFile(): Promise<NonSharedBuffer>;
  writeFile(data: string | Uint8Array): Promise<void>;
  truncate(len?: number): Promise<void>;
  chmod(mode: NodeFs.Mode): Promise<void>;
  stat(options?: NodeFs.StatOptions & { bigint?: false }): Promise<PhoneStats>;
  stat(options: NodeFs.StatOptions & { bigint: true }): Promise<PhoneBigIntStats>;
  createReadStream(options?: { start?: number; end?: number; autoClose?: boolean }): PhoneReadStream;
};

let nextHandle = 1000;

/**
 * Opens a file or folder, as fs/promises open() does. "w" and "wx" make the file empty, or make it, before they
 * resolve, so it is there and empty for every caller. A handle follows its file through renames, and answers ESTALE
 * once the file is removed. Its close() syncs a file it wrote, and rejects if the sync fails.
 */
export async function openFileHandle(
  path: NodeFs.PathLike,
  flags?: NodeFs.OpenMode,
  _mode?: NodeFs.Mode,
): Promise<PhoneFileHandle> {
  const absolute = pathOf(path);
  const access = accessOf(flags);
  const made = access.create
    ? writeBytes(absolute, new Uint8Array(0), { exclusive: access.create === "only-new", syscall: "open" }, false)
    : undefined;
  // The file the write makes, as the core sees it now: a rename before the write resolves does not change it.
  const ref = fileRefOf(absolute, "open");
  await made;
  if (access.write && fileInfoOf(ref, "open").folder) throw fsError("EISDIR", "open", absolute);
  return handleOn(ref, access);
}

function handleOn(ref: FileRef, access: Access): PhoneFileHandle {
  let closed = false;
  let closing: Promise<void> | undefined;
  let wrote = false;
  // The position reads and writes without one start at, and move on from.
  const cursor = { at: 0 };
  const live = (syscall: string) => {
    if (closed) throw closedError(syscall);
  };
  const reading = (syscall: string) => {
    live(syscall);
    if (!access.read) throw fsError("EBADF", syscall);
  };
  const writing = (syscall: string, notWritable = "EBADF") => {
    live(syscall);
    if (!access.write) throw fsError(notWritable, syscall);
    if (!wrote) {
      wrote = true;
      startWriting(ref);
    }
  };
  // Reads and writes at the cursor run one after another, as a file's position moves: each starts at once when none
  // runs, else after the one before it ends, and moves the cursor on by what it read or wrote.
  let atCursorRunning = 0;
  let atCursorLast: Promise<unknown> = Promise.resolve();
  const atCursor = <T>(run: () => Promise<T>): Promise<T> => {
    atCursorRunning += 1;
    const start = async () => {
      try {
        return await run();
      } finally {
        atCursorRunning -= 1;
      }
    };
    const next = atCursorRunning === 1 ? start() : atCursorLast.then(start);
    atCursorLast = next.catch(() => undefined);
    return next;
  };
  /** `bytes` written at `position`, or at the cursor, which moves on once storage took them. */
  const writeAt = (bytes: Uint8Array, position: number | null | undefined) => {
    if (isPosition(position)) return writeFilePart(ref, position, bytes);
    return atCursor(async () => {
      await writeFilePart(ref, cursor.at, bytes);
      cursor.at += bytes.byteLength;
    });
  };
  /** Up to `length` bytes from `position` into `target`, in parts, stopping at the end of the file. */
  const readInto = async (target: Uint8Array, position: number, length: number) => {
    let got = 0;
    while (got < length) {
      const wanted = Math.min(PART_BYTES, length - got);
      const part = await readFilePart(ref, position + got, wanted);
      target.set(part, got);
      got += part.byteLength;
      if (part.byteLength < wanted) break;
    }
    return got;
  };
  const handle: PhoneFileHandle = {
    fd: nextHandle++,
    async read(buffer, offset, length, position) {
      live("read");
      const view = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      // Node's checks, in its order.
      const from = offset == null ? 0 : checkedPosition("offset", offset);
      const count = length ?? view.byteLength - from;
      if (count === 0) return { bytesRead: 0, buffer };
      if (count < 0) throw outOfRange("length", ">= 0", count);
      if (from + count > view.byteLength) throw outOfRange("length", `<= ${view.byteLength - from}`, count);
      reading("read");
      const target = view.subarray(from, from + count);
      if (isPosition(position)) return { bytesRead: await readInto(target, position, count), buffer };
      return atCursor(async () => {
        const bytesRead = await readInto(target, cursor.at, count);
        cursor.at += bytesRead;
        return { bytesRead, buffer };
      });
    },
    async write(buffer, offset, length, position) {
      if (typeof buffer === "string") throw notInPhoneBuild("FileHandle.write of a string");
      if (offset !== null && typeof offset === "object") throw notInPhoneBuild("FileHandle.write with options");
      live("write");
      if (buffer.byteLength === 0) return { bytesWritten: 0, buffer };
      // Node's checks, in its order.
      const from = offset == null ? 0 : checkedPosition("offset", offset);
      const count = typeof length === "number" ? length : buffer.byteLength - from;
      if (from > buffer.byteLength) throw outOfRange("offset", `<= ${buffer.byteLength}`, from);
      if (count > buffer.byteLength - from) throw outOfRange("length", `<= ${buffer.byteLength - from}`, count);
      if (count < 0) throw outOfRange("length", ">= 0", count);
      writing("write");
      if (count === 0) return { bytesWritten: 0, buffer };
      await writeAt(buffer.subarray(from, from + count), position);
      return { bytesWritten: count, buffer };
    },
    async readFile(...options: unknown[]) {
      if (options.length > 0) throw notInPhoneBuild("FileHandle.readFile with options");
      reading("read");
      if (fileInfoOf(ref, "fstat").folder) throw fsError("EISDIR", "read");
      // To the end of the file as storage holds it after the calls made before, not to the size the core sees now.
      return atCursor(async () => {
        const parts: Uint8Array[] = [];
        for (;;) {
          const part = await readFilePart(ref, cursor.at, PART_BYTES);
          cursor.at += part.byteLength;
          if (part.byteLength > 0) parts.push(part);
          if (part.byteLength < PART_BYTES) break;
        }
        return Buffer.concat(parts) as NonSharedBuffer;
      });
    },
    async writeFile(data, ...options: unknown[]) {
      if (options.length > 0) throw notInPhoneBuild("FileHandle.writeFile with options");
      writing("write");
      const bytes = typeof data === "string" ? Buffer.from(data, "utf8") : data;
      if (bytes.byteLength > 0) await writeAt(bytes, null);
    },
    async truncate(len = 0) {
      // A handle that cannot write answers EINVAL, as ftruncate does on Linux.
      writing("ftruncate", "EINVAL");
      await setFileSize(ref, Math.max(0, len));
    },
    async chmod(_mode) {
      live("fchmod");
      // Modes are fixed on the phone: the file must be there, and nothing changes.
      fileInfoOf(ref, "fchmod");
    },
    stat: (async (options?: NodeFs.StatOptions) => {
      live("fstat");
      return (options?.bigint ? bigIntStatsOf : statsOf)(fileInfoOf(ref, "fstat"));
    }) as PhoneFileHandle["stat"],
    async sync() {
      live("fsync");
      await syncFile(ref, "fsync");
    },
    async datasync() {
      live("fdatasync");
      await syncFile(ref, "fdatasync");
    },
    createReadStream(options) {
      live("read");
      const { autoClose = true, ...range } = options ?? {};
      // A handle that cannot read gives its stream Node's error.
      const from = access.read ? ref : fsError("EBADF", "read");
      return readStreamOver(from, undefined, range, cursor, autoClose ? () => handle.close() : undefined);
    },
    close() {
      // A second close() answers as the first, once its sync is done.
      closing ??= (async () => {
        closed = true;
        if (!wrote) return;
        try {
          await syncFile(ref, "close");
        } finally {
          await stopWriting(ref);
        }
      })();
      return closing;
    },
  };
  return refuseOthers(handle, "FileHandle");
}

/** `target`, whose other members throw by name when read. */
function refuseOthers<T extends object>(target: T, kind: string): T {
  return new Proxy(target, {
    get(object, name, receiver) {
      // A promise's then is looked for when a handle is awaited or returned from an async function.
      if (typeof name === "symbol" || name === "then" || name in object) return Reflect.get(object, name, receiver);
      throw notInPhoneBuild(`${kind}.${name}`);
    },
  });
}

// Streams

/** A read stream as the server's code uses one: read by iteration, compose() or pipeline(). */
export type PhoneReadStream = Readable & {
  readonly path: string | Buffer | undefined;
  close(callback?: (error?: NodeJS.ErrnoException | null) => void): void;
};

/** A write stream as the server's code uses one: written by write() and end() or by pipeline(). */
export type PhoneWriteStream = Writable & {
  readonly path: string | Buffer;
  /** Bytes storage took: those still gathered for the next part are counted once it is sent. */
  readonly bytesWritten: number;
  close(callback?: (error?: NodeJS.ErrnoException | null) => void): void;
};

const MOST = Number.MAX_SAFE_INTEGER;

/** Node's ERR_STREAM_PREMATURE_CLOSE. */
const prematureClose = () => Object.assign(new Error("Premature close"), { code: "ERR_STREAM_PREMATURE_CLOSE" });

/** Node's validateInteger for a read stream's start and end. */
function checkedPosition(name: string, value: unknown): number {
  if (typeof value !== "number") throw invalidArgType(name, "of type number", value);
  if (!Number.isInteger(value)) throw outOfRange(name, "an integer", value);
  if (value < 0 || value > MOST) throw outOfRange(name, `>= 0 && <= ${MOST}`, value);
  return value;
}

/** The options a read stream takes, checked as Node checks them; any other is refused by name. */
function rangeOf(options: object | undefined): { start: number | undefined; end: number } {
  const { start, end, ...rest } = (options ?? {}) as { start?: unknown; end?: unknown };
  const other = Object.keys(rest).find((name) => (rest as Record<string, unknown>)[name] !== undefined);
  if (other) throw notInPhoneBuild(`createReadStream with the ${other} option`);
  const first = start === undefined ? undefined : checkedPosition("start", start);
  const last = end === undefined || end === Infinity ? Infinity : checkedPosition("end", end);
  if (first !== undefined && first > last) throw outOfRange("start", `<= "end" (here: ${last})`, first);
  return { start: first, end: last };
}

/** fs.createReadStream(path, { start, end }). */
export function createFileReadStream(path: NodeFs.PathLike, options?: { start?: number; end?: number }) {
  if (typeof options === "string") throw notInPhoneBuild("createReadStream with an encoding");
  const absolute = pathOf(path);
  let ref: FileRef | Error;
  try {
    ref = fileRefOf(absolute, "open");
  } catch (error) {
    ref = error as Error;
  }
  return readStreamOver(ref, typeof path === "string" ? path : absolute, options ?? {}, { at: 0 }, undefined);
}

/**
 * A stream of `ref`'s file from `start` (else from the cursor, which it moves on) to `end`, inclusive, one part of at
 * most PART_BYTES per backend call, asked for only when its reader wants more. A file that could not be opened
 * (`ref` is the error) destroys it once it is made, as Node's open does. `close` runs when it ends or is destroyed.
 */
function readStreamOver(
  ref: FileRef | Error,
  path: string | undefined,
  options: object,
  cursor: { at: number },
  close: (() => Promise<void>) | undefined,
): PhoneReadStream {
  const { start, end } = rangeOf(options);
  let position = start ?? cursor.at;
  const stream = new Readable({
    // Node's for file streams: one part is more than this, so the stream asks for the next once that one was taken.
    highWaterMark: 64 * 1024,
    read() {
      const wanted = Math.min(PART_BYTES, end + 1 - position);
      if (wanted <= 0 || ref instanceof Error) {
        this.push(null);
        return;
      }
      readFilePart(ref, position, wanted).then(
        (part) => {
          position += part.byteLength;
          if (start === undefined) cursor.at = position;
          if (part.byteLength > 0) this.push(Buffer.from(part.buffer, part.byteOffset, part.byteLength));
          // A short part is the end of the file.
          if (part.byteLength < wanted) this.push(null);
        },
        (error: Error) => this.destroy(error),
      );
    },
    destroy(error, callback) {
      if (!close) return callback(error);
      close().then(
        () => callback(error),
        (closeError: Error) => callback(error ?? closeError),
      );
    },
  });
  if (ref instanceof Error) nextTick(() => stream.destroy(ref));
  /** What Node's finished() gives close()'s callback: the stream's error, or Premature close when it did not end. */
  const answer = (callback: (error?: NodeJS.ErrnoException | null) => void) => {
    const error = stream.errored ?? (stream.readableEnded ? null : prematureClose());
    if (error) callback(error as NodeJS.ErrnoException);
    else callback();
  };
  return Object.assign(stream, {
    path,
    close(callback?: (error?: NodeJS.ErrnoException | null) => void) {
      if (callback) {
        if (stream.closed) nextTick(() => answer(callback));
        else stream.once("close", () => answer(callback));
      }
      stream.destroy();
    },
  });
}

/**
 * fs.createWriteStream(path, { mode, flags: "w" }): the file is made empty, or made, as the stream is made. Writes are
 * gathered into one part of PART_BYTES, which is sent when it is full (a write of a part or more goes as it is, after
 * what was gathered): the writer is called back at once while it fills, and after storage took it when it is sent, so
 * write() returns false and 'drain' follows while storage is slow. end() sends the rest and syncs the file before
 * 'finish'; destroy() sends what was gathered, and syncs too unless it is given an error, and a refusal destroys the
 * stream with Node's error.
 */
export function createFileWriteStream(path: NodeFs.PathLike, options?: { mode?: number; flags?: string }) {
  if (typeof options === "string") throw notInPhoneBuild("createWriteStream with an encoding");
  const { mode: _mode, flags = "w", ...rest } = options ?? {};
  const other = Object.keys(rest).find((name) => (rest as Record<string, unknown>)[name] !== undefined);
  if (other) throw notInPhoneBuild(`createWriteStream with the ${other} option`);
  if (flags !== "w") throw notInPhoneBuild(`createWriteStream with the "${flags}" flag`);
  const absolute = pathOf(path);
  // Opened after this turn, as Node opens it: a refusal destroys the stream rather than throwing here. The stream is on
  // the file its opening write makes, whatever a rename does before that write resolves.
  const opening = Promise.resolve().then(() => {
    const made = writeBytes(absolute, new Uint8Array(0), { syscall: "open" }, false);
    const ref = fileRefOf(absolute, "open");
    return made.then(() => ref);
  });
  let gathered: Uint8Array | null = null;
  let filled = 0;
  let position = 0;
  let bytesWritten = 0;
  let started = false;
  let done = false;
  // A write that sent a full part and still gathers the rest of its chunk once storage took it.
  let gathering: Promise<unknown> = Promise.resolve();
  // Sends one after another, so a part is never reused before storage took it. Never rejects: each send's caller gets
  // its error.
  let sending: Promise<unknown> = opening.catch(() => undefined);
  const send = (bytes: Uint8Array) => {
    const at = position;
    position += bytes.byteLength;
    const sent = sending.then(async () => {
      const ref = await opening;
      if (!started) {
        started = true;
        startWriting(ref);
      }
      await writeFilePart(ref, at, bytes);
      bytesWritten += bytes.byteLength;
    });
    sending = sent.catch(() => undefined);
    return sent;
  };
  const sendGathered = () => {
    if (filled === 0) return sending.then(() => undefined);
    const bytes = gathered!.subarray(0, filled);
    filled = 0;
    return send(bytes);
  };
  /** Waits for every send, syncs the file if it wrote, and stops writing. `sync` false: a failed stream. */
  const finish = async (sync: boolean) => {
    if (done) return;
    done = true;
    gathered = null;
    await sending;
    if (!started) return;
    const ref = await opening;
    try {
      if (sync) await syncFile(ref, "fsync");
    } finally {
      await stopWriting(ref);
    }
  };
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      if (chunk.byteLength >= PART_BYTES) {
        sendGathered()
          .then(() => send(chunk))
          .then(() => callback(), callback);
        return;
      }
      gathered ??= new Uint8Array(PART_BYTES);
      const room = PART_BYTES - filled;
      if (chunk.byteLength < room) {
        gathered.set(chunk, filled);
        filled += chunk.byteLength;
        callback();
        return;
      }
      gathered.set(chunk.subarray(0, room), filled);
      filled = PART_BYTES;
      gathering = sendGathered().then(() => {
        // The part was sent and taken: the buffer is free for the rest.
        gathered!.set(chunk.subarray(room), 0);
        filled = chunk.byteLength - room;
        callback();
      }, callback);
    },
    final(callback) {
      sendGathered()
        .then(() => finish(true))
        .then(() => callback(), callback);
    },
    destroy(error, callback) {
      // A write called back is in the file on Node, so what was gathered is sent, the rest of a write whose part is
      // still on its way included, but synced only without an error.
      const flushed = done ? Promise.resolve() : gathering.then(sendGathered);
      flushed
        .then(
          () => finish(!error),
          (failure: Error) =>
            finish(false).then(() => {
              throw failure;
            }),
        )
        .then(
          () => callback(error),
          (failure: Error) => callback(error ?? failure),
        );
    },
  });
  opening.catch((error: Error) => stream.destroy(error));
  // Object.assign would copy the getter's value once.
  Object.defineProperty(stream, "bytesWritten", { get: () => bytesWritten, enumerable: true });
  return Object.assign(stream, {
    path: typeof path === "string" ? path : absolute,
    close(callback?: (error?: NodeJS.ErrnoException | null) => void) {
      if (callback) {
        // Node calls it back with nothing, as 'close' gives nothing.
        if (stream.closed) nextTick(() => callback());
        else stream.once("close", () => callback());
      }
      if (!stream.writableEnded) stream.end();
    },
  }) as PhoneWriteStream;
}
