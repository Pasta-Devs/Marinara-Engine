// Counts the ArrayBuffers a port sends and whether the sending left each detached: the proof that what crosses between
// the core's page and its worker (mobile/core/core-hop.mjs) is transferred, never copied. The test bed counts on the
// page and in a worker (embedder.mjs, hop-worker.mjs), the Node regression in a worker thread
// (scripts/regressions/native-apps/mobile-core-relay-protocol.regression.ts). Never ships.

/**
 * Counts the ArrayBuffers `port` sends and how many the sending left detached: a port, or a prototype of ports for every
 * port made from it. `restore()` takes the count off again.
 * @param {{ postMessage(message: unknown, transfer?: Transferable[]): void }} port
 */
export function countTransfers(port) {
  const post = port.postMessage;
  const counted = {
    sent: 0,
    detached: 0,
    restore: () => {
      port.postMessage = post;
    },
  };
  port.postMessage = function (message, transfer = []) {
    const buffers = buffersIn(message);
    post.call(this, message, transfer);
    counted.sent += buffers.length;
    counted.detached += buffers.filter((buffer) => buffer.byteLength === 0).length;
  };
  return counted;
}

/** The ArrayBuffers in a message, of its bytes and its plain objects and arrays. @param {unknown} value */
function buffersIn(value, found = /** @type {ArrayBuffer[]} */ ([])) {
  if (value instanceof ArrayBuffer) found.push(value);
  else if (ArrayBuffer.isView(value)) {
    if (value.byteLength > 0) found.push(/** @type {ArrayBuffer} */ (value.buffer));
  } else if (Array.isArray(value)) for (const item of value) buffersIn(item, found);
  else if (value && typeof value === "object") for (const item of Object.values(value)) buffersIn(item, found);
  return found;
}
