// What the test bed hands the core's page in place of the app's plugins (#11270). Each speaks its plugin's own message
// format over a WebSocket, so the core's page uses the app's real page halves unchanged: mobile/core/device-files.mjs
// for the files (DeviceFilesPlugin.java's messages) and mobile/connect/host-http.mjs for the HTTP (HostHttpPlugin.java's).
// The files live in an in-memory backend in this process (the one the device-files regressions use), so they outlast a
// reload of the page. The HTTP reaches one fake provider, which also answers for the sites the bed names, and nothing
// else, as a phone with no other network: a page cannot pin an address, which is why it is a stand-in. Never ships.
import type { DeviceFileBackend } from "../../packages/server/src/platform-web/device-files.ts";
import type { WebSocketLink } from "./web-socket.ts";

const encoder = new TextEncoder();
/** The most bytes of an answer in one message, as HostHttpPlugin sends them. */
const PIECE = 64 * 1024;
/** Headers fetch in Node sets itself. */
const OWN_HEADERS = new Set(["host", "connection", "content-length", "transfer-encoding", "keep-alive", "expect"]);

/** DeviceFilesPlugin's messages: a JSON header per call, a write's bytes in the same message, contents in the next. */
export function serveDeviceFiles(link: WebSocketLink, backend: DeviceFileBackend) {
  let queue = Promise.resolve();
  const contents = (id: number, bytes: Uint8Array, base64: boolean) => {
    link.send(JSON.stringify({ id, contents: true }));
    link.send(base64 ? Buffer.from(bytes).toString("base64") : bytes);
  };
  const answer = async (header: Record<string, any>, bytes: Uint8Array | undefined) => {
    const { id, op, path, to } = header;
    const base64 = header.base64 === true;
    try {
      switch (op) {
        case "hello":
          return link.send(JSON.stringify({ id, buffers: true }));
        case "list": {
          let text = "";
          for (const entry of await backend.list()) {
            text += `${entry.folder ? "D" : "F"}\0${entry.size}\0${entry.mtimeMs}\0${entry.path}\0`;
          }
          return contents(id, encoder.encode(text), base64);
        }
        case "read":
          return contents(id, await backend.read(path), base64);
        case "readPart":
          return contents(id, await backend.readPart(path, header.position, header.length), base64);
        case "write":
          await backend.write(path, bytes ?? new Uint8Array());
          break;
        case "writePart":
          await backend.writePart(path, header.position, bytes ?? new Uint8Array());
          break;
        case "setSize":
          await backend.setSize(path, header.size);
          break;
        case "sync":
          await backend.sync(path);
          break;
        case "copy":
          await backend.copy(path, to);
          break;
        case "remove":
          await backend.remove(path);
          break;
        case "rename":
          await backend.rename(path, to);
          break;
        case "makeFolder":
          await backend.makeFolder(path);
          break;
        default:
          throw Object.assign(new Error(`no call named ${op}`), { code: "EINVAL" });
      }
      link.send(JSON.stringify({ id }));
    } catch (error) {
      const code = (error as { code?: string }).code ?? "EIO";
      const message = String((error as Error).message).replace(new RegExp(`^${code}: `, "u"), "");
      link.send(JSON.stringify({ id, error: code, message }));
    }
  };
  link.onMessage((data) => {
    let header: Record<string, any>;
    let bytes: Uint8Array | undefined;
    if (typeof data === "string") {
      const newline = data.indexOf("\n");
      header = JSON.parse(newline < 0 ? data : data.slice(0, newline));
      if (newline >= 0) bytes = new Uint8Array(Buffer.from(data.slice(newline + 1), "base64"));
    } else {
      const view = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
      const length = view.readUInt32BE(0);
      header = JSON.parse(view.subarray(4, 4 + length).toString("utf8"));
      bytes = new Uint8Array(view.subarray(4 + length));
    }
    // One call at a time, in the order they came, as the plugin's single thread runs them.
    queue = queue.then(() => answer(header, bytes));
  });
}

/**
 * HostHttpPlugin's messages, for requests to `allowedOrigin` and to `sites`, whose requests go to `allowedOrigin` too:
 * anything else is refused as a phone without network refuses it, and a name is never resolved.
 */
export function serveHostHttp(link: WebSocketLink, allowedOrigin: string, sites: readonly string[] = []) {
  type Exchange = {
    abort: AbortController;
    body: Uint8Array | null;
    received: number;
    text: boolean;
    credits: number;
    wake: (() => void) | null;
  };
  const exchanges = new Map<number, Exchange>();
  const send = (message: Record<string, unknown>) => link.send(JSON.stringify(message));
  const fail = (id: number, error: unknown) => {
    exchanges.delete(id);
    const code = (error as { code?: string; cause?: { code?: string } }).code ?? (error as any)?.cause?.code;
    send({ t: "error", id, code: code ?? null, message: String((error as Error).message) });
  };
  const piece = (id: number, exchange: Exchange, bytes: Uint8Array) => {
    if (exchange.text) return send({ t: "piece", id, data: Buffer.from(bytes).toString("base64") });
    const frame = new Uint8Array(4 + bytes.byteLength);
    new DataView(frame.buffer).setUint32(0, id, true);
    frame.set(bytes, 4);
    link.send(frame);
  };

  const run = async (id: number, message: Record<string, any>, exchange: Exchange) => {
    const asked = new URL(String(message.url));
    const url = sites.includes(asked.origin) ? new URL(asked.pathname + asked.search, allowedOrigin) : asked;
    if (url.origin !== allowedOrigin) {
      return fail(id, Object.assign(new Error(`connect ENETUNREACH ${url.host}`), { code: "ENETUNREACH" }));
    }
    const headers = (message.headers as Array<[string, string]>).filter(([name]) => !OWN_HEADERS.has(name));
    let answer: Response;
    try {
      answer = await fetch(url, {
        method: message.method,
        headers,
        body: exchange.body as BodyInit | null,
        signal: exchange.abort.signal,
        redirect: "manual",
      });
    } catch (error) {
      return fail(id, (error as { cause?: unknown }).cause ?? error);
    }
    send({
      t: "head",
      id,
      status: answer.status,
      statusText: answer.statusText,
      headers: [...answer.headers],
      reachedAddress: "127.0.0.1",
      body: answer.body !== null,
    });
    if (!answer.body) return void exchanges.delete(id);
    const reader = answer.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        for (let at = 0; at < value.byteLength; at += PIECE) {
          while (exchange.credits === 0 && !exchange.abort.signal.aborted) {
            await new Promise<void>((resume) => (exchange.wake = resume));
          }
          if (exchange.abort.signal.aborted) return;
          exchange.credits -= 1;
          piece(id, exchange, value.subarray(at, at + PIECE));
        }
      }
      exchanges.delete(id);
      send({ t: "end", id });
    } catch (error) {
      if (!exchange.abort.signal.aborted) fail(id, error);
    }
  };

  const bodyPiece = (id: number, bytes: Uint8Array) => {
    const exchange = exchanges.get(id);
    if (!exchange?.body) return;
    exchange.body.set(bytes, exchange.received);
    exchange.received += bytes.byteLength;
  };
  const pending = new Map<number, Record<string, any>>();
  const startWhenWhole = (id: number) => {
    const exchange = exchanges.get(id);
    const message = pending.get(id);
    if (!exchange || !message || (exchange.body && exchange.received < exchange.body.byteLength)) return;
    pending.delete(id);
    void run(id, message, exchange);
  };

  link.onMessage((data) => {
    if (typeof data !== "string") {
      const id = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0, true);
      bodyPiece(id, data.subarray(4));
      return startWhenWhole(id);
    }
    const message = JSON.parse(data) as Record<string, any>;
    const id = Number(message.id);
    switch (message.t) {
      case "hello":
        for (const exchange of exchanges.values()) exchange.abort.abort();
        exchanges.clear();
        return send({ t: "ready", arrayBuffers: true });
      case "resolve":
        return send({ t: "error", id, code: "EAI_AGAIN", message: `getaddrinfo EAI_AGAIN ${message.name}` });
      case "request":
        exchanges.set(id, {
          abort: new AbortController(),
          body: message.size >= 0 ? new Uint8Array(message.size) : null,
          received: 0,
          text: message.text === true,
          credits: 0,
          wake: null,
        });
        pending.set(id, message);
        return startWhenWhole(id);
      case "body":
        bodyPiece(id, new Uint8Array(Buffer.from(String(message.data), "base64")));
        return startWhenWhole(id);
      case "pull": {
        const exchange = exchanges.get(id);
        if (!exchange) return;
        exchange.credits += Number(message.n) || 0;
        exchange.wake?.();
        exchange.wake = null;
        return;
      }
      case "cancel": {
        const exchange = exchanges.get(id);
        exchanges.delete(id);
        pending.delete(id);
        exchange?.abort.abort();
        exchange?.wake?.();
        return;
      }
      default:
    }
  });
  link.onClose(() => {
    for (const exchange of exchanges.values()) {
      exchange.abort.abort();
      exchange.wake?.();
    }
    exchanges.clear();
  });
}
