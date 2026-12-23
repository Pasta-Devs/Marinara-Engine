// @ts-check
// The iPhone app's port for the core's page (#11270): the Port of relay-protocol.mjs over the app's scheme (ios-app.mjs),
// answered by ios/App/EngineCore/Sources/EngineCore/CoreRelay.swift, which describes the two calls it makes. Every
// message travels as bytes: a text as UTF-8, a piece of a body as it is.

/** @typedef {import("./ios-app.mjs").CallApp} CallApp */
/** @typedef {import("./relay-protocol.mjs").Port} Port */

/** The highest bit of a message's length says that it is bytes and not text. */
const BYTES = 0x80000000;
/** Messages go to the app together until they pass this size, so a large answer starts to move before all of it is here. */
const ENOUGH = 1024 * 1024;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Opens the relay's port over `callApp` (takeApp() in ios-app.mjs). A call that fails closes it: a page that lives on
 * without its app has nobody to answer, and the app loads it again.
 * @param {CallApp} callApp
 * @returns {Port}
 */
export function openRelay(callApp) {
  /** @type {Record<"message" | "close", Set<(event: { data?: unknown }) => void>>} */
  const listeners = { message: new Set(), close: new Set() };
  const over = new AbortController();
  /** @type {Array<string | ArrayBuffer>} */
  let outbox = [];
  let sending = false;

  /** @param {unknown} why */
  const close = (why) => {
    if (over.signal.aborted) return;
    over.abort(why);
    outbox = [];
    console.error("The app's relay went away", why);
    for (const listener of listeners.close) listener({});
  };
  /** @param {string} call @param {Uint8Array} [body] */
  const ask = async (call, body) => {
    const answer = await callApp(`relay/${call}`, { body, signal: over.signal });
    if (!answer.ok) throw new Error(`The app answered ${answer.status} to relay/${call}`);
    return answer;
  };

  /** Sends what waits, one lot at a time: nothing says that fetches made together reach the app in their order. */
  const send = async () => {
    if (sending) return;
    sending = true;
    try {
      while (outbox.length > 0) {
        /** @type {Uint8Array[]} */
        const lot = [];
        let size = 0;
        let count = 0;
        while (count < outbox.length && size < ENOUGH) {
          const message = outbox[count++];
          const bytes = typeof message === "string" ? encoder.encode(message) : new Uint8Array(message);
          const head = new Uint8Array(4);
          const kind = typeof message === "string" ? 0 : BYTES;
          new DataView(head.buffer).setUint32(0, (bytes.byteLength | kind) >>> 0, true);
          lot.push(head, bytes);
          size += 4 + bytes.byteLength;
        }
        outbox.splice(0, count);
        const body = new Uint8Array(size);
        let at = 0;
        for (const part of lot) {
          body.set(part, at);
          at += part.byteLength;
        }
        await ask("send", body);
      }
    } catch (error) {
      close(error);
    } finally {
      sending = false;
    }
  };

  /** Takes the app's messages: one call always waits there for the next. */
  const listen = async () => {
    try {
      for (;;) {
        const lot = await (await ask("next")).arrayBuffer();
        const view = new DataView(lot);
        for (let at = 0; at < lot.byteLength;) {
          const head = view.getUint32(at, true);
          const end = at + 4 + (head & ~BYTES);
          const bytes = lot.slice(at + 4, end);
          const data = head & BYTES ? bytes : decoder.decode(bytes);
          for (const listener of listeners.message) {
            try {
              listener({ data });
            } catch (error) {
              // As an event does: a listener that throws stops neither the others nor the port.
              reportError(error);
            }
          }
          at = end;
        }
      }
    } catch (error) {
      close(error);
    }
  };
  void listen();

  return {
    postMessage(message) {
      if (over.signal.aborted) return;
      outbox.push(message);
      void send();
    },
    addEventListener(type, listener) {
      listeners[type].add(listener);
    },
  };
}
