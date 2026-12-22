// The test bed's link to the core's page (#11270): a WebSocket server end, enough for the browser's own WebSocket,
// written here so the bed needs no new dependency. Text messages arrive as strings and binary ones as bytes, in order,
// as the app's web message channels carry them. Never ships: the apps carry their messages natively.
import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";

export type WebSocketLink = {
  send(data: string | Uint8Array): void;
  onMessage(listener: (data: string | Uint8Array) => void): void;
  onClose(listener: () => void): void;
  close(): void;
};

const ACCEPT_KEY_SUFFIX = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

/** Takes over an upgrade request's socket. `head` is what Node read past the request's headers. */
export function acceptWebSocket(request: IncomingMessage, socket: Duplex, head: Buffer): WebSocketLink {
  const key = request.headers["sec-websocket-key"];
  if (typeof key !== "string") {
    socket.destroy();
    throw new Error("Not a WebSocket request");
  }
  const accept = createHash("sha1").update(`${key}${ACCEPT_KEY_SUFFIX}`).digest("base64");
  socket.write(
    `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  (socket as Duplex & { setNoDelay?: (on: boolean) => void }).setNoDelay?.(true);
  const messageListeners: Array<(data: string | Uint8Array) => void> = [];
  const closeListeners: Array<() => void> = [];
  let closed = false;
  let buffered: Buffer = Buffer.from(head);
  let fragments: Buffer[] = [];
  let fragmentKind = 0;

  const frame = (opcode: number, payload: Buffer) => {
    const length = payload.byteLength;
    const header =
      length < 126
        ? Buffer.from([0x80 | opcode, length])
        : length < 0x10000
          ? Buffer.from([0x80 | opcode, 126, length >> 8, length & 0xff])
          : Buffer.concat([Buffer.from([0x80 | opcode, 127]), bigEndian64(length)]);
    socket.write(Buffer.concat([header, payload]));
  };
  const deliver = (opcode: number, payload: Buffer) => {
    const data = opcode === 1 ? payload.toString("utf8") : new Uint8Array(payload);
    for (const listener of messageListeners) listener(data);
  };
  const end = () => {
    if (closed) return;
    closed = true;
    socket.destroy();
    for (const listener of closeListeners) listener();
  };

  const parse = () => {
    for (;;) {
      if (buffered.byteLength < 2) return;
      const first = buffered[0]!;
      const second = buffered[1]!;
      const opcode = first & 0x0f;
      let length = second & 0x7f;
      let at = 2;
      if (length === 126) {
        if (buffered.byteLength < 4) return;
        length = buffered.readUInt16BE(2);
        at = 4;
      } else if (length === 127) {
        if (buffered.byteLength < 10) return;
        length = Number(buffered.readBigUInt64BE(2));
        at = 10;
      }
      const masked = (second & 0x80) !== 0;
      const mask = masked ? buffered.subarray(at, at + 4) : null;
      if (masked) at += 4;
      if (buffered.byteLength < at + length) return;
      const payload = Buffer.from(buffered.subarray(at, at + length));
      if (mask) for (let index = 0; index < payload.byteLength; index += 1) payload[index]! ^= mask[index % 4]!;
      buffered = buffered.subarray(at + length);
      const fin = (first & 0x80) !== 0;
      if (opcode === 0) {
        fragments.push(payload);
        if (fin) {
          deliver(fragmentKind, Buffer.concat(fragments));
          fragments = [];
        }
      } else if (opcode === 1 || opcode === 2) {
        if (fin) deliver(opcode, payload);
        else {
          fragmentKind = opcode;
          fragments = [payload];
        }
      } else if (opcode === 8) {
        frame(8, Buffer.alloc(0));
        end();
        return;
      } else if (opcode === 9) frame(10, payload);
    }
  };
  socket.on("data", (chunk: Buffer) => {
    buffered = buffered.byteLength ? Buffer.concat([buffered, chunk]) : chunk;
    parse();
  });
  socket.on("close", end);
  socket.on("error", end);
  queueMicrotask(parse);

  return {
    send(data) {
      if (closed) return;
      frame(typeof data === "string" ? 1 : 2, typeof data === "string" ? Buffer.from(data, "utf8") : Buffer.from(data));
    },
    onMessage: (listener) => void messageListeners.push(listener),
    onClose: (listener) => void closeListeners.push(listener),
    close() {
      if (closed) return;
      frame(8, Buffer.alloc(0));
      end();
    },
  };
}

function bigEndian64(value: number) {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64BE(BigInt(value));
  return bytes;
}
