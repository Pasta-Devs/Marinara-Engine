// @ts-check
// The phone build's file backend on the iPhone (#11270): the DeviceFileBackend of device-files.mjs over the app's scheme
// (ios-app.mjs), answered by ios/App/EngineCore/Sources/EngineCore/DeviceFilesPlugin.swift, which describes a call and
// its answer. File contents are the body of the request or the answer, as they are.

import { entriesOf, whole } from "./device-files.mjs";

/** @typedef {import("./ios-app.mjs").CallApp} CallApp */
/** @typedef {import("./device-files.mjs").DeviceFileBackend} DeviceFileBackend */

/** @param {string} code @param {string} message */
const failure = (code, message) => Object.assign(new Error(`${code}: ${message}`), { code });

/**
 * One call to the app and its answer's bytes.
 * @param {CallApp} callApp @param {string} address @param {Uint8Array} [body]
 */
async function exchange(callApp, address, body) {
  let status;
  let bytes;
  try {
    const answer = await callApp(address, { body });
    status = answer.status;
    bytes = new Uint8Array(await answer.arrayBuffer());
  } catch (error) {
    throw failure("EIO", `The app did not answer: ${error instanceof Error ? error.message : error}`);
  }
  if (status === 200) return bytes;
  if (status !== 400) throw failure("EIO", `The app refused the call (${status})`);
  const { error, message } = JSON.parse(new TextDecoder().decode(bytes));
  throw failure(error, message);
}

/**
 * Opens the app's files over `callApp` (takeApp() in ios-app.mjs).
 * @param {CallApp} callApp
 * @returns {DeviceFileBackend}
 */
export function openAppFiles(callApp) {
  /**
   * The end of the call made last, while it is under way. Calls go to the app one at a time, in the order they were
   * made: nothing says that fetches made together reach the app in order.
   * @type {Promise<void> | null}
   */
  let last = null;
  /**
   * @param {string} call @param {Record<string, unknown>} fields @param {Uint8Array} [bytes]
   * @returns {Promise<Uint8Array>}
   */
  const send = (call, fields, bytes) => {
    /** @type {string[]} */
    const list = [];
    for (const [name, value] of Object.entries(fields)) {
      // A path that is not a string is left out, and the app refuses the call.
      if (typeof value !== (name === "path" || name === "to" ? "string" : "number")) continue;
      try {
        list.push(`${name}=${encodeURIComponent(/** @type {string | number} */ (value))}`);
      } catch {
        // Half of a UTF-16 pair, which UTF-8 cannot carry to the app.
        return Promise.reject(failure("EACCES", `Refused a ${name} that is not whole text`));
      }
    }
    const address = `files/${call}?${list.join("&")}`;
    // fetch copies the bytes at once. A call that waits copies them now, so the caller may use its buffer again.
    const body = last ? bytes?.slice() : bytes;
    const answer = last ? last.then(() => exchange(callApp, address, body)) : exchange(callApp, address, body);
    const done = answer.then(
      () => {},
      () => {},
    );
    last = done;
    void done.then(() => {
      if (last === done) last = null;
    });
    return answer;
  };

  return {
    async list() {
      return entriesOf(await send("list", {}));
    },
    read: (path) => send("read", { path }),
    async readPart(path, position, length) {
      return send("readPart", { path, position: whole(position), length: whole(length) });
    },
    async write(path, bytes) {
      await send("write", { path, length: bytes.byteLength }, bytes);
    },
    async writePart(path, position, bytes) {
      whole(whole(position) + bytes.byteLength);
      await send("writePart", { path, position, length: bytes.byteLength }, bytes);
    },
    async setSize(path, size) {
      await send("setSize", { path, size: whole(size) });
    },
    async sync(path) {
      await send("sync", { path });
    },
    async remove(path) {
      await send("remove", { path });
    },
    async rename(from, to) {
      await send("rename", { path: from, to });
    },
    async copy(from, to) {
      await send("copy", { path: from, to });
    },
    async makeFolder(path) {
      await send("makeFolder", { path });
    },
  };
}
