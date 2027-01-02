// @ts-check
// The phone build's file backend on Android (#11270): the DeviceFileBackend that the core's file layer
// (packages/server/src/platform-web/device-files.ts) asks for its list, reads and changes, over the app's channel to
// android/.../DeviceFilesPlugin.java: a socket of the core's worker (android-sockets.mjs), or the object the web view gives
// a page of the app's own origin. The iPhone's page half is ios-files.mjs, which reads a list and checks numbers with
// this one's functions. File contents travel as ArrayBuffers, or as base64 strings where the web view cannot send an
// ArrayBuffer, and never through Capacitor's bridge or JSON. The message format is described in DeviceFilesPlugin.

/** @typedef {{ path: string, folder: boolean, size: number, mtimeMs: number }} DeviceFileEntry */
/**
 * The contract in device-files.ts. Paths are relative to the data folder, with "/". Each call resolves once it is
 * done and on disk, except writePart and setSize, which are on disk once a later sync of the file resolves. A failed
 * call rejects with an Error whose `code` is Node's (ENOENT, EEXIST, EISDIR, ENOTDIR, ENOTEMPTY, ENOSPC, EACCES,
 * EINVAL, EIO). Positions, lengths and sizes are whole numbers from 0 to Number.MAX_SAFE_INTEGER; anything else, or a
 * part write ending past it, is refused with EINVAL before the path is looked at. A refused write, copy, remove, rename
 * or makeFolder changed nothing, or, when only the sync of a folder after it failed, was made whole.
 * @typedef {object} DeviceFileBackend
 * @property {() => Promise<Iterable<DeviceFileEntry>>} list every file and folder, the data folder itself left out
 * @property {(path: string) => Promise<Uint8Array>} read
 * @property {(path: string, position: number, length: number) => Promise<Uint8Array>} readPart up to `length` bytes
 *   from `position`: fewer at the end, none at or past it
 * @property {(path: string, bytes: Uint8Array) => Promise<void>} write creates or replaces the whole file; its folder exists
 * @property {(path: string, position: number, bytes: Uint8Array) => Promise<void>} writePart the bytes at `position`,
 *   in place, in a file that exists or a new one; zeros before a part past the end; a failed call may have written
 *   some of the part and changes no byte outside it; on disk after a sync
 * @property {(path: string, size: number) => Promise<void>} setSize shorter drops the end, longer adds zeros; the file
 *   exists; on disk after a sync
 * @property {(path: string) => Promise<void>} sync puts what writePart and setSize did to the file on disk, with its
 *   name in its folder; the file exists
 * @property {(path: string) => Promise<void>} remove a file, or a folder with everything in it
 * @property {(from: string, to: string) => Promise<void>} rename replaces a file at `to` with a file, an empty folder
 *   with a folder; refused, it leaves both names as they were or the whole move done, never both names or neither
 * @property {(from: string, to: string) => Promise<void>} copy makes or replaces the file `to`, all or nothing, with
 *   the bytes never in the page (if only the sync of `to`'s folder fails, it rejects with `to` holding the copy, as
 *   write does); a folder at either end is refused
 * @property {(path: string) => Promise<void>} makeFolder one folder; its parent exists; a folder there is kept
 */
/**
 * What openAppFiles() gives: the backend, and what became of a call that a socket closed on before its answer came
 * (android-sockets.mjs). moved(call) resolves with true when it ran and with false when it did not and never will, and
 * rejects as the call did when the app refused it. From then on the app takes no call from that socket.
 * @typedef {DeviceFileBackend & { moved(call: number): Promise<boolean> }} AppFiles
 */
/**
 * The object the web view gives the app's own page for the channel, or a socket (android-sockets.mjs), which can close.
 * @typedef {{ postMessage(message: string | ArrayBuffer): void, addEventListener(type: "message" | "close", listener: (event: any) => void): void }} Channel
 */
/** @typedef {{ header: any, contents?: Uint8Array }} Answer */
/** @typedef {{ id: number, header?: any, resolve(answer: Answer): void, reject(error: Error): void }} Waiting */

const CHANNEL = "marinaraDeviceFiles";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
/** Ids are unique across every backend in the page, which all hear every answer. */
let lastId = 0;

/**
 * Opens the app's files. Rejects when the page has no channel: outside the app, on another origin, or in a web view
 * without web message listeners.
 * @param {{ base64?: boolean, channel?: Channel }} [options] `base64` sends contents as base64 even where ArrayBuffers
 *   work (the checks use it); `channel` replaces the web view's object. Once it closes, every call that has
 *   no answer, and every later one, rejects with an error whose `unanswered` is the call's id.
 * @returns {Promise<AppFiles>}
 */
export async function openAppFiles(options = {}) {
  const channel = options.channel ?? /** @type {Channel | undefined} */ (/** @type {any} */ (globalThis)[CHANNEL]);
  if (!channel || typeof channel.postMessage !== "function") {
    throw new Error(
      `This page has no channel to the app's files (${CHANNEL}): it is not the app's own page, or the web view ` +
        "lacks web message listeners (update Android System WebView).",
    );
  }
  /** @type {Map<number, Waiting>} */
  const waiting = new Map();
  /** The answer whose contents are the next message, waited for or not. */
  let contentsOf = 0;
  channel.addEventListener("message", ({ data }) => {
    if (contentsOf) {
      const call = waiting.get(contentsOf);
      contentsOf = 0;
      if (!call) return;
      waiting.delete(call.id);
      call.resolve({
        header: call.header,
        contents: typeof data === "string" ? fromBase64(data) : new Uint8Array(data),
      });
      return;
    }
    if (typeof data !== "string") return;
    /** @type {any} */
    let header;
    try {
      header = JSON.parse(data);
    } catch {
      return;
    }
    if (header.contents) {
      contentsOf = header.id;
      const call = waiting.get(header.id);
      if (call) call.header = header;
      return;
    }
    const call = waiting.get(header.id);
    if (!call) return;
    waiting.delete(header.id);
    if (header.error)
      call.reject(Object.assign(new Error(`${header.error}: ${header.message}`), { code: header.error }));
    else call.resolve({ header });
  });

  let closed = false;
  const unanswered = (/** @type {number} */ id) =>
    Object.assign(new Error("EIO: The channel to the app's files closed before it answered"), {
      code: "EIO",
      unanswered: id,
    });
  channel.addEventListener("close", () => {
    closed = true;
    for (const call of waiting.values()) call.reject(unanswered(call.id));
    waiting.clear();
  });

  let base64 = true;
  /**
   * Sends a call, with a write's bytes in the same message.
   * @param {Record<string, unknown>} call @param {Uint8Array} [bytes]
   * @returns {Promise<Answer>}
   */
  const send = (call, bytes) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      if (closed) return reject(unanswered(id));
      waiting.set(id, { id, resolve, reject });
      const header = JSON.stringify({ ...call, id, ...(base64 ? { base64 } : {}) });
      if (!bytes) channel.postMessage(header);
      else if (base64) channel.postMessage(`${header}\n${toBase64(bytes)}`);
      else {
        const head = encoder.encode(header);
        const message = new Uint8Array(4 + head.length + bytes.byteLength);
        new DataView(message.buffer).setUint32(0, head.length);
        message.set(head, 4);
        message.set(bytes, 4 + head.length);
        channel.postMessage(message.buffer);
      }
    });

  const { header } = await send({ op: "hello" });
  base64 = options.base64 === true || header.buffers !== true;

  return {
    async list() {
      return entriesOf((await send({ op: "list" })).contents);
    },
    async read(path) {
      return /** @type {Uint8Array} */ ((await send({ op: "read", path })).contents);
    },
    async readPart(path, position, length) {
      const call = { op: "readPart", path, position: whole(position), length: whole(length) };
      return /** @type {Uint8Array} */ ((await send(call)).contents);
    },
    async write(path, bytes) {
      await send({ op: "write", path }, bytes);
    },
    async writePart(path, position, bytes) {
      whole(whole(position) + bytes.byteLength);
      await send({ op: "writePart", path, position }, bytes);
    },
    async setSize(path, size) {
      await send({ op: "setSize", path, size: whole(size) });
    },
    async sync(path) {
      await send({ op: "sync", path });
    },
    async remove(path) {
      await send({ op: "remove", path });
    },
    async rename(from, to) {
      await send({ op: "rename", path: from, to });
    },
    async copy(from, to) {
      await send({ op: "copy", path: from, to });
    },
    async makeFolder(path) {
      await send({ op: "makeFolder", path });
    },
    async moved(call) {
      return (await send({ op: "moved", call })).header.ran === true;
    },
  };
}

/**
 * The entries in an app's answer to list: four fields each, ended by a NUL, which no file name holds: kind, size, time
 * and path. The iPhone's page half (ios-files.mjs) reads the same.
 * @param {Uint8Array | undefined} contents
 */
export function entriesOf(contents) {
  const fields = decoder.decode(contents).split("\0");
  /** @type {DeviceFileEntry[]} */
  const entries = [];
  for (let at = 0; at + 3 < fields.length; at += 4) {
    entries.push({
      path: fields[at + 3],
      folder: fields[at] === "D",
      size: Number(fields[at + 1]),
      mtimeMs: Number(fields[at + 2]),
    });
  }
  return entries;
}

/**
 * A position, length or size as the contract takes it, refused here with EINVAL as the app refuses it, so a value JSON
 * cannot carry (NaN, a BigInt) answers the same.
 * @param {number} value
 */
export function whole(value) {
  if (Number.isSafeInteger(value) && value >= 0) return value;
  throw Object.assign(new Error(`EINVAL: ${String(value)} is not a whole number from 0 to 2^53 - 1`), {
    code: "EINVAL",
  });
}

/** @param {Uint8Array} bytes */
function toBase64(bytes) {
  // Pieces of a multiple of 3 bytes, so only the last one ends in padding.
  const piece = 3 * 0x4000;
  let text = "";
  for (let at = 0; at < bytes.length; at += piece) {
    const part = /** @type {number[]} */ (/** @type {unknown} */ (bytes.subarray(at, at + piece)));
    text += btoa(String.fromCharCode.apply(null, part));
  }
  return text;
}

/** @param {string} text */
function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let at = 0; at < binary.length; at++) bytes[at] = binary.charCodeAt(at);
  return bytes;
}
