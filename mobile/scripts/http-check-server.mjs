// @ts-check
// The test server for the app's native HTTP (emulator-http.mjs runs it). No npm dependencies. It answers over plain
// http and over https on two ports of every address of this machine, and keeps a record of each connection (when it
// opened and closed, the address it came in on) and of each request, so a check can see what the app really sent.
//
// The https side uses a certificate for the made-up name marinara-http-check.test, signed by a test authority that only
// the app's debug build trusts (android/app/src/debug/res/raw/http_check_authority.pem). The authority's private key
// was deleted after it signed this one certificate. The certificate's own key is below, published on purpose: it can
// only speak for that made-up name, to a debug build.
import { createHash, createPrivateKey } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { createServer as createSecureServer } from "node:https";
import { gzipSync } from "node:zlib";

export const TLS_NAME = "marinara-http-check.test";
const CERTIFICATE = `-----BEGIN CERTIFICATE-----
MIICCjCCAa+gAwIBAgIUaUmTE7bEbhcZAvj+HgRJ3eoJe4swCgYIKoZIzj0EAwIw
SDFGMEQGA1UEAww9TWFyaW5hcmEgRW5naW5lIEhUVFAgY2hlY2sgdGVzdCBhdXRo
b3JpdHkgKGRlYnVnIGJ1aWxkcyBvbmx5KTAeFw0yNjEyMjIwMTE3MDdaFw00ODEx
MTYwMTE3MDdaMCMxITAfBgNVBAMMGG1hcmluYXJhLWh0dHAtY2hlY2sudGVzdDBZ
MBMGByqGSM49AgEGCCqGSM49AwEHA0IABAm+woujVVjM6T/5w7lLQENRP/TYgsR1
3ttO7T1OZUxywWQVhiAJbwIq+LkSuvIYNMoMqHnvUd8jIIjdjkoUusOjgZswgZgw
DAYDVR0TAQH/BAIwADAOBgNVHQ8BAf8EBAMCB4AwEwYDVR0lBAwwCgYIKwYBBQUH
AwEwIwYDVR0RBBwwGoIYbWFyaW5hcmEtaHR0cC1jaGVjay50ZXN0MB0GA1UdDgQW
BBRtyXXxOUOmb/SgDziDKsyffj2SfDAfBgNVHSMEGDAWgBQh0vpEfT9k5HcWqA2S
y8WRvqIwEjAKBggqhkjOPQQDAgNJADBGAiEAgIjT7xFvtvEC4OKmDFTJpLer71nl
JK0WUUK6sWg0Tz8CIQCuuNaiICzTZnMzMCTrz68cNdNpXNpbZr6y21Q0EF0myQ==
-----END CERTIFICATE-----
`;
/** The certificate's P-256 key, as a JWK. */
const KEY = {
  kty: "EC",
  crv: "P-256",
  x: "Cb7Ci6NVWMzpP_nDuUtAQ1E_9NiCxHXe207tPU5lTHI",
  y: "wWQVhiAJbwIq-LkSuvIYNMoMqHnvUd8jIIjdjkoUusM",
  d: "RAVkqw7wTXO_nn07AT2BTmUmSRMgXUE8-OzeYWOwYfI",
};
/** The text /gzip answers with, compressed when the request accepts gzip. */
export const GZIP_TEXT = `gzip check: ${"marinara ".repeat(2000)}`;

/**
 * @typedef {object} ConnectionRecord
 * @property {number} id
 * @property {string} local the address of this machine the connection came in on
 * @property {number} openedAt
 * @property {number | null} closedAt
 */
/**
 * @typedef {object} RequestRecord
 * @property {string} path
 * @property {ConnectionRecord} connection
 * @property {Array<[string, string]>} headers every header as it arrived, names as sent
 * @property {number} at
 */

/** Bytes that differ from offset to offset, so a piece in the wrong place changes the hash. @param {number} size */
export function pattern(size) {
  const bytes = Buffer.alloc(size);
  for (let index = 0; index < size; index += 1) bytes[index] = (index * 7 + 3) & 255;
  return bytes;
}

/** @param {Uint8Array} bytes */
export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * A whole number from the address's query, or the fallback when it is missing, fractional or out of bounds.
 * @param {URL} url @param {string} name @param {number} fallback @param {number} limit
 */
function numberOf(url, name, fallback, limit) {
  const value = Number(url.searchParams.get(name) ?? fallback);
  return Number.isInteger(value) && value >= 0 && value <= limit ? value : fallback;
}

/** Starts both servers on every address of this machine. */
export async function startCheckServer() {
  /** @type {WeakMap<import("node:net").Socket, ConnectionRecord>} */
  const bySocket = new WeakMap();
  /** @type {ConnectionRecord[]} */
  const connections = [];
  /** @type {RequestRecord[]} */
  const requests = [];
  /** How far the reply of /big got: bytes handed to the socket, and whether the client went away. */
  const big = { written: 0, closed: false };

  /** @param {import("node:net").Socket} socket */
  const track = (socket) => {
    /** @type {ConnectionRecord} */
    const record = {
      id: connections.length + 1,
      local: socket.localAddress ?? "",
      openedAt: Date.now(),
      closedAt: null,
    };
    connections.push(record);
    bySocket.set(socket, record);
    socket.setNoDelay(true);
    socket.on("close", () => {
      record.closedAt = Date.now();
    });
  };

  /** @param {import("node:http").IncomingMessage} request @param {import("node:http").ServerResponse} response */
  const handle = async (request, response) => {
    const url = new URL(request.url ?? "/", "http://check");
    /** @type {Array<[string, string]>} */
    const headers = [];
    for (let index = 0; index < request.rawHeaders.length; index += 2) {
      headers.push([request.rawHeaders[index] ?? "", request.rawHeaders[index + 1] ?? ""]);
    }
    const connection = /** @type {ConnectionRecord} */ (bySocket.get(request.socket));
    requests.push({ path: url.pathname, connection, headers, at: Date.now() });
    /** @type {Buffer[]} */
    const parts = [];
    const receivedAt = Date.now();
    let lastPartAt = receivedAt;
    for await (const part of request) {
      parts.push(part);
      lastPartAt = Date.now();
    }
    const body = Buffer.concat(parts);
    const json = (/** @type {number} */ status, /** @type {unknown} */ value, extra = {}) =>
      response.writeHead(status, { "content-type": "application/json", ...extra }).end(JSON.stringify(value));
    const closed = () => response.destroyed || request.socket.destroyed;
    /** Waits until the socket takes more, or the client has gone. */
    const writable = () =>
      new Promise((resolve) => {
        const done = () => {
          response.off("drain", done).off("close", done);
          resolve(undefined);
        };
        response.on("drain", done).on("close", done);
      });

    switch (url.pathname) {
      case "/api/health":
        return json(200, {});
      case "/":
        return response
          .writeHead(200, { "content-type": "text/html" })
          .end('<!doctype html><meta name="viewport" content="width=device-width"><p>A stand-in Engine page</p>');
      case "/echo":
        return json(200, {
          connection: connection.id,
          local: connection.local,
          method: request.method,
          headers,
          bodyLength: body.length,
          bodySha256: sha256(body),
          receivedAt,
          bodyMs: lastPartAt - receivedAt,
        });
      case "/stream": {
        // Pieces apart in time, each with the time it left: "<index> <ms since 1970>\n". With split, each record goes
        // in two writes that many ms apart, the index first, so it reaches the client in two pieces.
        const count = numberOf(url, "n", 20, 1000);
        const gap = numberOf(url, "gap", 100, 10_000);
        const split = numberOf(url, "split", 0, 10_000);
        response.writeHead(200, { "content-type": "text/plain" });
        for (let index = 0; index < count && !closed(); index += 1) {
          if (index > 0) await new Promise((resolve) => setTimeout(resolve, gap));
          if (split > 0) {
            response.write(String(index));
            await new Promise((resolve) => setTimeout(resolve, split));
            response.write(` ${Date.now()}\n`);
          } else {
            response.write(`${index} ${Date.now()}\n`);
          }
        }
        return response.end();
      }
      case "/redirect":
        return response.writeHead(302, { location: "/never" }).end();
      case "/unavailable":
        return response.writeHead(503, { "retry-after": "0" }).end("busy");
      case "/request-timeout":
        return response.writeHead(408, { connection: "close" }).end();
      case "/status":
        // Any three digits, as a server may send them.
        return response.writeHead(numberOf(url, "code", 200, 999)).end();
      case "/proxy-auth":
        return response.writeHead(407, { "proxy-authenticate": 'Basic realm="check"' }).end();
      case "/repeat":
        return response
          .writeHead(200, [
            "content-type",
            "text/plain",
            "x-repeat",
            "one",
            "x-repeat",
            "two",
            "set-cookie",
            "check-a=1; Path=/",
            "set-cookie",
            "check-b=2; Path=/",
          ])
          .end("repeated");
      case "/bytes": {
        const bytes = pattern(numberOf(url, "size", 0, 64 << 20));
        response.writeHead(200, {
          "content-type": "application/octet-stream",
          "content-length": bytes.length,
          "x-sha256": sha256(bytes),
        });
        for (let at = 0; at < bytes.length && !closed(); at += 1 << 16) {
          if (!response.write(bytes.subarray(at, at + (1 << 16)))) await writable();
        }
        return response.end();
      }
      case "/gzip": {
        const plain = Buffer.from(GZIP_TEXT);
        if (!/\bgzip\b/.test(request.headers["accept-encoding"] ?? "")) {
          return response.writeHead(200, { "content-type": "text/plain" }).end(plain);
        }
        const packed = gzipSync(plain);
        return response
          .writeHead(200, { "content-type": "text/plain", "content-encoding": "gzip", "x-sha256": sha256(packed) })
          .end(packed);
      }
      case "/hang":
        // Never answers: the client has to stop it.
        return;
      case "/slow":
        response.writeHead(200, { "content-type": "text/plain" });
        for (let index = 0; !closed(); index += 1) {
          response.write(`piece ${index}\n`);
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
        return;
      case "/big": {
        // As much as the client takes, up to size, never more than the socket accepts.
        const size = numberOf(url, "size", 0, 1 << 30);
        const chunk = pattern(1 << 16);
        big.written = 0;
        big.closed = false;
        response.on("close", () => {
          big.closed = true;
        });
        response.writeHead(200, { "content-type": "application/octet-stream", "content-length": size });
        while (big.written < size && !closed()) {
          const part = chunk.subarray(0, Math.min(chunk.length, size - big.written));
          big.written += part.length;
          if (!response.write(part)) await writable();
        }
        return response.end();
      }
      case "/pause": {
        const ms = numberOf(url, "ms", 30_000, 60_000);
        response.writeHead(200, { "content-type": "text/plain" });
        response.write("first\n");
        await new Promise((resolve) => setTimeout(resolve, ms));
        return response.end("second\n");
      }
      case "/truncate":
        // Promises 100,000 bytes, sends 1,000, then drops the connection.
        response.writeHead(200, { "content-type": "application/octet-stream", "content-length": 100_000 });
        response.write(pattern(1000));
        setTimeout(() => request.socket.destroy(), 200);
        return;
      default:
        return response.writeHead(404).end();
    }
  };

  const plain = createServer(handle);
  plain.on("connection", track);
  const key = createPrivateKey({ key: KEY, format: "jwk" }).export({ type: "pkcs8", format: "pem" });
  const secure = createSecureServer({ cert: CERTIFICATE, key }, handle);
  secure.on("secureConnection", track);
  for (const server of [plain, secure]) {
    server.keepAliveTimeout = 10_000;
    server.listen(0, "0.0.0.0");
    await once(server, "listening");
  }
  const portOf = (/** @type {import("node:net").Server} */ server) =>
    /** @type {import("node:net").AddressInfo} */ (server.address()).port;
  return {
    port: portOf(plain),
    tlsPort: portOf(secure),
    connections,
    requests,
    big,
    /** The requests for a path so far. @param {string} path */
    hits: (path) => requests.filter((request) => request.path === path),
    close() {
      for (const server of [plain, secure]) {
        server.closeAllConnections();
        server.close();
      }
    },
  };
}
