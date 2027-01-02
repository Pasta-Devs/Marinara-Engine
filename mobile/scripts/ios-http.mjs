// @ts-check
// The iPhone app's HTTP for the Engine's core (#11270), through the core's page: the app's real plugin, connection,
// scheme handler and page half (ios/App/EngineCore/, core/ios-app.mjs, core/ios-http.mjs). No npm dependencies.
//
//   node mobile/scripts/ios-http.mjs --device <a booted simulator> --app <debug App.app>
//   node mobile/scripts/ios-http.mjs --mac
//
// The first form is the Mobile App workflow's: it installs the app, drives it through its test driver and deletes it at
// the end. The second needs only the Command Line Tools (ios-core-app.mjs). Both run the same cases: the contract's,
// against the test server of Android's check (http-check-cases.mjs, http-check-server.mjs), and the ones below, for what
// Android's app leaves to OkHttp. There the app reads HTTP itself, so a small server that sends any bytes at all answers
// it, in lines, headers and lengths that are wrong.
//
// Every request goes to this machine, apart from lookups of names under example.com and one connection to an address of
// the documentation's range, where nothing answers.
//
// Apple's systems trust no server certificate that is valid for longer than 825 days, whoever signed it, so the check
// cannot use the one in http-check-server.mjs. It makes an authority and certificates of its own with openssl at each
// run. On a simulator the authority goes into the simulator's trust store, and the app's code runs as it is. A Mac's
// keychain is not the check's to change, so there the host hands the plugin the authority (HostHttpPlugin's `anchors`,
// which the app leaves empty).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { connect, createServer } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { createServer as createSecureServer } from "node:tls";
import { parseArgs } from "node:util";
import { runHttpCases, valueOf, waitFor } from "./http-check-cases.mjs";
import { TLS_NAME, pattern, sha256, startCheckServer } from "./http-check-server.mjs";
import { footprint, openCoreApp, sh, sleep } from "./ios-core-app.mjs";

/** @typedef {import("./http-check-cases.mjs").Case} Case */
/** @typedef {import("node:net").Socket} Socket */

const { values } = parseArgs({
  options: { device: { type: "string" }, app: { type: "string" }, mac: { type: "boolean", default: false } },
});
if (!values.mac && !(values.device && values.app)) {
  throw new Error("Usage: ios-http.mjs --device <udid> --app <App.app>, or --mac");
}
const say = (/** @type {string} */ text) => console.log(`[ios-http] ${text}`);
const started = new Date();
const folder = mkdtempSync(join(tmpdir(), "ios-http-"));
process.once("exit", () => rmSync(folder, { recursive: true, force: true }));

// The certificates

/** @param {string[]} args */
const openssl = (...args) => execFileSync("openssl", args, { cwd: folder, stdio: "pipe" });
/** An authority, and a certificate for TLS_NAME that it signed. @param {string} name */
function authority(name) {
  writeFileSync(join(folder, "ca.ext"), "basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\n");
  writeFileSync(join(folder, "leaf.ext"), `subjectAltName=DNS:${TLS_NAME}\nextendedKeyUsage=serverAuth\n`);
  /** @param {string} file @param {string} subject */
  const request = (file, subject) =>
    openssl(
      "req",
      "-new",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      `${file}.key`,
      "-subj",
      subject,
      "-out",
      `${file}.csr`,
    );
  /** @param {string} file @param {string} extensions @param {string[]} signer */
  const sign = (file, extensions, ...signer) =>
    openssl(
      "x509",
      "-req",
      "-in",
      `${file}.csr`,
      "-days",
      "30",
      "-sha256",
      "-extfile",
      extensions,
      "-out",
      `${file}.pem`,
      ...signer,
    );
  request(name, `/CN=Marinara Engine HTTP check ${name}`);
  sign(name, "ca.ext", "-signkey", `${name}.key`);
  request(`${name}-leaf`, `/CN=${TLS_NAME}`);
  sign(`${name}-leaf`, "leaf.ext", "-CA", `${name}.pem`, "-CAkey", `${name}.key`, "-CAcreateserial");
  return { cert: readFileSync(join(folder, `${name}-leaf.pem`)), key: readFileSync(join(folder, `${name}-leaf.key`)) };
}
const trusted = authority("authority");
const strange = authority("stranger");
openssl("x509", "-in", "authority.pem", "-outform", "der", "-out", "authority.der");

// The servers

const server = await startCheckServer();
/** @param {import("node:net").Server} listener @param {string} [host] @returns {Promise<number>} */
const listen = (listener, host = "0.0.0.0") =>
  new Promise((resolve) =>
    listener.listen(0, host, () => resolve(/** @type {import("node:net").AddressInfo} */ (listener.address()).port)),
  );
/** What each TLS connection asked for: the name it was told and the protocol of its ALPN. @type {string[]} */
const hellos = [];
/** An https port that leads to the test server's plain one. @param {import("node:tls").TlsOptions} options */
const secure = (options) =>
  listen(
    // h2 comes first here, so a client that offers it gets it.
    createSecureServer({ ALPNProtocols: ["h2", "http/1.1"], ...options }, (socket) => {
      hellos.push(`${socket.servername || "no name"}, ${socket.alpnProtocol}`);
      const inside = connect(server.port, "127.0.0.1");
      socket.pipe(inside).pipe(socket);
      socket.on("error", () => inside.destroy());
      inside.on("error", () => socket.destroy());
    }),
  );
const tls = {
  name: TLS_NAME,
  port: await secure(trusted),
  tls12: await secure({ ...trusted, maxVersion: "TLSv1.2" }),
  stranger: await secure(strange),
};

/**
 * What the raw server does once a request's headers are in: a text to send (one byte a character), a wait in
 * milliseconds, or "end" or "reset". Without either of these the connection stays open.
 * @typedef {string | number} Act
 */
/** @type {Map<string, Act[]>} */
const scripts = new Map();
/** The requests the raw server got, up to their body, and how each connection went on. @type {Map<string, { head: string, bytes: number, socket: Socket }>} */
const rawRequests = new Map();
let rawConnections = 0;
const raw = createServer((socket) => {
  rawConnections += 1;
  socket.setNoDelay(true);
  socket.on("error", () => {});
  let text = "";
  /** @type {{ head: string, bytes: number, socket: Socket } | undefined} */
  let request;
  socket.on("data", async (data) => {
    if (request) {
      request.bytes += data.length;
      return;
    }
    text += data.toString("latin1");
    const end = text.indexOf("\r\n\r\n");
    if (end < 0) return;
    const name = /^\S+ \/([^ ?]*)/.exec(text)?.[1] ?? "";
    request = { head: text.slice(0, end), bytes: text.length - end - 4, socket };
    rawRequests.set(name, request);
    for (const act of scripts.get(name) ?? []) {
      if (typeof act === "number") await sleep(act);
      else if (act === "end") socket.end();
      else if (act === "reset") socket.resetAndDestroy();
      else if (act === "pause") socket.pause();
      else socket.write(Buffer.from(act, "latin1"));
    }
  });
});
const rawPort = await listen(raw);
/** A server that takes a connection and says nothing. */
const silentPort = await listen(createServer((socket) => void socket.on("error", () => {})));

// Answers the app must not take

const OK = "HTTP/1.1 200 OK\r\n";
const CHUNKED = `${OK}Transfer-Encoding: chunked\r\n\r\n`;
const long = (/** @type {number} */ kib) => "a".repeat(kib << 10);
/** No answer at all may come of these. @type {Record<string, Act[]>} */
const NO_ANSWER = {
  "a status line of 20 KiB": [`HTTP/1.1 200 ${long(20)}\r\n\r\n`],
  "a first line without an end": [long(200)],
  "a header of 20 KiB": [`${OK}X-Long: ${long(20)}\r\n\r\n`],
  "100 KiB of headers": [`${OK}${`X-Some: ${long(1)}\r\n`.repeat(100)}\r\n`],
  "1xx answers without end": ["HTTP/1.1 100 Continue\r\n\r\n".repeat(5000)],
  "no HTTP": ["220 mail.example.com ESMTP\r\n\r\n"],
  "HTTP/2 in words": ["HTTP/2 200 OK\r\n\r\n"],
  "a status that is no number": ["HTTP/1.1 2x0 OK\r\n\r\n"],
  "a status of two digits": ["HTTP/1.1 20 OK\r\n\r\n"],
  "a 101": ["HTTP/1.1 101 Switching Protocols\r\nUpgrade: check\r\n\r\n"],
  "lines that end in a line feed alone": ["HTTP/1.1 200 OK\nContent-Length: 0\n\n"],
  "a carriage return inside a header": [`${OK}X-One: a\rX-Two: b\r\n\r\n`],
  "a header folded over two lines": [`${OK}X-One: a\r\n b\r\n\r\n`],
  "a header without a colon": [`${OK}X-One\r\n\r\n`],
  "a space before the colon": [`${OK}Content-Length : 0\r\n\r\n`],
  "a header without a name": [`${OK}: a\r\n\r\n`],
  "a null byte in a header": [`${OK}X-One: a\0b\r\n\r\n`],
  "a length that is no number": [`${OK}Content-Length: ten\r\n\r\n`],
  "a negative length": [`${OK}Content-Length: -1\r\n\r\n`],
  "a length with a sign": [`${OK}Content-Length: +5\r\n\r\nhello`],
  "an empty length": [`${OK}Content-Length:\r\n\r\n`],
  "a length past 64 bits": [`${OK}Content-Length: 99999999999999999999\r\n\r\n`],
  "two different lengths": [`${OK}Content-Length: 5\r\nContent-Length: 6\r\n\r\nhello!`],
  "a length and chunks": [`${OK}Content-Length: 5\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n0\r\n\r\n`],
  "a transfer coding the app does not read": [`${OK}Transfer-Encoding: gzip, chunked\r\n\r\n0\r\n\r\n`],
  "a close before any answer": ["end"],
  "a reset before any answer": ["reset"],
  "a close in the status line": ["HTTP/1.1 20", "end"],
  "a close in the headers": [`${OK}Content-Length: 5\r\n`, "end"],
};
/** The answer comes, and its body fails after the bytes given. @type {Record<string, [string, ...Act[]]>} */
const BROKEN = {
  "a chunk size that is no number": ["hello", `${CHUNKED}5\r\nhello\r\nzz\r\n`],
  "an empty chunk size": ["", `${CHUNKED}\r\n`],
  "a chunk size with a sign": ["", `${CHUNKED}-5\r\nhello\r\n`],
  "a chunk size with 0x": ["", `${CHUNKED}0x5\r\nhello\r\n`],
  "a chunk size past 64 bits": ["", `${CHUNKED}FFFFFFFFFFFFFFFFF\r\nhello`],
  "a chunk size that would be negative": ["", `${CHUNKED}FFFFFFFFFFFFFFFF\r\nhello`],
  "a chunk size line of 8 KiB": ["", `${CHUNKED}5;${long(8)}\r\nhello\r\n`],
  "a chunk size line without an end": ["", `${CHUNKED}${"0".repeat(200_000)}`],
  "a chunk longer than its size": ["hello", `${CHUNKED}5\r\nhello!\r\n0\r\n\r\n`],
  "100 KiB of trailers": ["hello", `${CHUNKED}5\r\nhello\r\n0\r\n${`X-Some: ${long(1)}\r\n`.repeat(100)}\r\n`],
  "a trailer without a colon": ["hello", `${CHUNKED}5\r\nhello\r\n0\r\nX-One\r\n\r\n`],
  "a close before the length is there": ["hello", `${OK}Content-Length: 10\r\n\r\nhello`, "end"],
  "a close inside a chunk": ["hello", `${CHUNKED}10\r\nhello`, "end"],
  "a close before the last chunk": ["hello", `${CHUNKED}5\r\nhello\r\n`, "end"],
  "a close inside the last chunk": ["hello", `${CHUNKED}5\r\nhello\r\n0\r\n`, "end"],
  "a reset before the length is there": ["hello", `${OK}Content-Length: 10\r\n\r\nhello`, 200, "reset"],
  "a reset of a body that ends with the connection": ["hello", `${OK}\r\nhello`, 200, "reset"],
};
/** Odd, and fine: the body the page gets. @type {Record<string, [string, ...Act[]]>} */
const FINE = {
  "1xx answers before the answer": [
    "hi",
    `HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 103 Early Hints\r\nX-Early: 1\r\n\r\n${OK}Content-Length: 2\r\n\r\nhi`,
  ],
  "a body that ends with the connection": ["hello", `${OK}\r\nhel`, 50, "lo", "end"],
  "HTTP/1.0": ["hello", "HTTP/1.0 200 OK\r\n\r\nhello", "end"],
  "a status line without a reason": ["", "HTTP/1.1 200\r\nContent-Length: 0\r\n\r\n"],
  "chunks with extensions, padding and trailers": [
    "hello world",
    `${CHUNKED}5;a="b"\r\nhello\r\n00000006  \r\n world\r\n0\r\nX-Trailer: 1\r\n\r\n`,
  ],
  "a chunk size in capitals": ["0123456789abc", `${CHUNKED}D\r\n0123456789abc\r\n0\r\n\r\n`],
  "one length given twice": ["hello", `${OK}Content-Length: 5\r\nContent-Length: 5\r\n\r\nhello`],
  "more bytes than the length": ["hello", `${OK}Content-Length: 5\r\n\r\nhello and more`],
  "every byte in a write of its own": [
    "hello",
    ...[..."HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n0\r\n\r\n"].flatMap((byte) => [byte, 1]),
  ],
};

// The app and its page

if (values.device)
  await sh("xcrun", ["simctl", "keychain", values.device, "add-root-cert", join(folder, "authority.pem")]);
const app = await openCoreApp({
  device: values.device,
  app: values.app,
  embedder: `import { takeApp } from "./core/ios-app.mjs";
    import { openAppHttp } from "./core/ios-http.mjs";
    import { httpPage } from "./scripts/http-check-page.mjs";
    globalThis.callApp = takeApp();
    globalThis.httpCheck = httpPage(openAppHttp(globalThis.callApp));`,
  ready: "globalThis.httpCheck",
  env: { MARINARA_ANCHOR: join(folder, "authority.der") },
});
await app.open();
/** Every process this run had: the app's, and the page's, which a new page changes. @type {Set<number>} */
const pids = new Set();
/** The processes now, kept in `pids`: to call once for every new page. */
const processes = async () => {
  const now = await app.processes();
  for (const pid of [now.app, now.page]) if (pid) pids.add(pid);
  return now;
};
/** @param {string} name @param {unknown[]} args @returns {Promise<any>} */
const ask = (name, ...args) =>
  app.run("const [name, ...args] = given; return httpCheck[name](...args)", [name, ...args]);
/** A request that has to be settled soon, whatever comes of it. @param {string} what @param {import("./http-check-page.mjs").Ask} request */
const soon = (what, request) =>
  Promise.race([
    ask("fetch", request),
    sleep(8000).then(() => {
      throw new Error(`${what}: the request neither ended nor failed`);
    }),
  ]);
const host = "127.0.0.1";
const second = Object.values(networkInterfaces())
  .flat()
  .find((entry) => entry && entry.family === "IPv4" && !entry.internal)?.address;
if (!second) throw new Error("This machine has no network address besides its own");
const rawAt = `http://${host}:${rawPort}`;
/** Asks the raw server for one of its scripts. @param {string} what @param {Act[]} acts */
const askRaw = (what, acts) => {
  const name = what.replaceAll(/\W+/g, "-");
  scripts.set(name, acts);
  return soon(what, { url: `${rawAt}/${name}` });
};
/** A handshake that is never answered, which runs beside the other cases: only the app's own limit ends it. */
const silent = ask("fetch", { url: `https://${TLS_NAME}:${silentPort}/`, connectTo: host });

/** @type {Case[]} */
const more = [
  [
    "an answer that is not HTTP, or too long, or contradicts itself fails",
    async ({ say }) => {
      for (const [what, acts] of Object.entries(NO_ANSWER)) {
        const { status, error } = await askRaw(what, acts);
        assert.ok(error && status === undefined, `${what}: no answer`);
        assert.match(String(error.code), what.includes("reset") ? /^ECONNRESET$/ : /^UND_ERR_SOCKET$/, what);
        say(`${what}: "${error.message}"`);
      }
    },
  ],
  [
    "a body that is wrong or not whole fails with a code, after the bytes that were good",
    async ({ say }) => {
      for (const [what, [body, ...acts]] of Object.entries(BROKEN)) {
        const { status, error, size } = await askRaw(what, acts);
        assert.deepEqual([status, size], [200, body.length], what);
        assert.match(String(error?.code), what.includes("reset") ? /^ECONNRESET$/ : /^UND_ERR_SOCKET$/, what);
        say(`${what}: "${error.message}"`);
      }
    },
  ],
  [
    "an answer that is odd and right is read",
    async () => {
      for (const [what, [body, ...acts]] of Object.entries(FINE)) {
        const answer = await askRaw(what, acts);
        assert.deepEqual([answer.status, answer.text, answer.error], [200, body, undefined], what);
        for (const name of ["x-early", "x-trailer"]) assert.equal(valueOf(answer.headers, name), undefined, what);
      }
      scripts.set("text", [
        `HTTP/1.1 200 Gut \xfcber\r\nX-Text:  \xe9t\xe9 \t\r\nX-Empty:\r\nContent-Length: 0\r\n\r\n`,
      ]);
      const text = await soon("text", { url: `${rawAt}/text` });
      assert.equal(text.statusText, "Gut über");
      assert.deepEqual(text.headers.slice(0, 2), [
        ["X-Text", "été"],
        ["X-Empty", ""],
      ]);
    },
  ],
  [
    "a request goes out as the URL spells it, and none that could be read as two",
    async ({ say }) => {
      scripts.set("line", [`${OK}Content-Length: 0\r\n\r\n`]);
      const address = `http://user:secret@${host}:${rawPort}/line?q=a|b^c%20d'%22#part`;
      const sent = await soon("line", { url: address, method: "POST", headers: [["x-text", "été"]] });
      assert.equal(sent.status, 200, JSON.stringify(sent));
      assert.deepEqual(rawRequests.get("line")?.head.split("\r\n"), [
        "POST /line?q=a|b^c%20d'%22 HTTP/1.1",
        `Host: ${host}:${rawPort}`,
        "x-text: \xe9t\xe9",
        "Content-Length: 0",
        "Connection: close",
      ]);
      const connections = rawConnections;
      const url = `${rawAt}/never`;
      const wrong = {
        "a method with a space": { url, method: "GET /x HTTP/1.1" },
        "a method with a line break": { url, method: "GET\r\nX: y" },
        "no method": { url, method: "" },
        CONNECT: { url, method: "CONNECT" },
        "a header name with a colon": { url, headers: [["x: y\r\nz", "a"]] },
        "a header without a name": { url, headers: [["", "a"]] },
        "a header value with a line break": { url, headers: [["x", "a\r\nY: b"]] },
        "a header value with a line feed": { url, headers: [["x", "a\nY: b"]] },
        "a header value with a null byte": { url, headers: [["x", "a\0"]] },
        "a header value outside Latin-1": { url, headers: [["x", "€"]] },
        "a space in the path": { url: `${url} HTTP/1.1` },
        "a line break in the path": { url: `${url}\r\nX: y` },
        "a line break in the host": { url: `http://${host}\r\nX: y:${rawPort}/never` },
        "a host with a space": { url: "http://a b/never" },
        "no host": { url: "http:///never" },
        "an open bracket": { url: `http://[::1/never` },
        "a bracket around no address": { url: `http://[check]/never` },
        "a port past 65535": { url: `http://${host}:99999/never` },
        "a port that is no number": { url: `http://${host}:80x/never` },
        "another scheme": { url: `ftp://${host}/never` },
        "a name as connectTo": { url, connectTo: "localhost" },
        "a short address as connectTo": { url, connectTo: "127.1" },
        "an address with a zone as connectTo": { url, connectTo: "fe80::1%en0" },
      };
      const messages = new Set();
      for (const [what, request] of Object.entries(wrong)) {
        const { status, error } = await soon(what, /** @type {any} */ (request));
        assert.ok(status === undefined && error?.code === null, `${what} is refused: ${error?.message}`);
        messages.add(error.message);
      }
      assert.equal(rawConnections, connections, "nothing connected");
      say(`${Object.keys(wrong).length} requests refused before connecting: ${[...messages].join("; ")}`);
    },
  ],
  [
    "connectTo has no fall-back, and takes IPv6 addresses",
    async ({ say }) => {
      let hits = 0;
      const answer = (/** @type {any} */ _request, /** @type {import("node:http").ServerResponse} */ response) => {
        hits += 1;
        response.end("here");
      };
      const loopback = await listen(createHttpServer(answer), host);
      const local = await soon("localhost", { url: `http://localhost:${loopback}/` });
      assert.deepEqual([local.status, local.reachedAddress], [200, host], JSON.stringify(local));
      const pinned = await soon("localhost pinned", { url: `http://localhost:${loopback}/`, connectTo: second });
      assert.deepEqual([pinned.error?.code, hits], ["ECONNREFUSED", 1], JSON.stringify(pinned));

      const six = await listen(createHttpServer(answer), "::1");
      for (const request of [
        { url: `http://pinned.marinara-check.test:${six}/`, connectTo: "0:0:0:0:0:0:0:1" },
        { url: `http://[::1]:${six}/` },
      ]) {
        const { status, reachedAddress } = await soon("IPv6", request);
        assert.deepEqual([status, reachedAddress], [200, "::1"]);
      }
      const mapped = await soon("a mapped address", { url: `http://a.test:${loopback}/`, connectTo: `::ffff:${host}` });
      assert.deepEqual([mapped.status, mapped.reachedAddress], [200, host]);
      say(`localhost:${loopback} pinned to an address where nothing listens: ${pinned.error.code}`);
    },
  ],
  [
    "TLS: the name goes to the server, an address does not, and only HTTP/1.1 is offered",
    async ({ get, say }) => {
      const down = await get({ url: `https://${TLS_NAME}:${tls.port}/bytes?size=${20 << 20}`, connectTo: host });
      assert.equal(down.sha256, sha256(pattern(20 << 20)), "20 MiB over https arrived as sent");
      say(`20 MiB down over https in ${down.ms} ms, ${down.pieces} pieces of at most ${down.largest} bytes`);
      assert.deepEqual([...new Set(hellos)], [`${TLS_NAME}, http/1.1`]);
      const plain = await soon("https to a plain port", {
        url: `https://${TLS_NAME}:${server.port}/`,
        connectTo: host,
      });
      const reset = await soon("a reset in the handshake", {
        url: `https://${TLS_NAME}:${await listen(createServer((socket) => void socket.resetAndDestroy()))}/`,
        connectTo: host,
      });
      const unanswered = await silent;
      say(`https to a port that speaks http: ${plain.error?.code}, "${plain.error?.message}"`);
      say(`a reset in the handshake: ${reset.error?.code}, "${reset.error?.message}"`);
      say(`a handshake never answered: ${unanswered.error?.code} after ${unanswered.ms} ms`);
      assert.equal(reset.error?.code, "ECONNRESET");
      assert.ok(plain.error);
      assert.equal(unanswered.error?.code, "UND_ERR_CONNECT_TIMEOUT");
      assert.ok(unanswered.ms >= 9500 && unanswered.ms < 15_000, `after the app's 10 seconds (${unanswered.ms} ms)`);
    },
  ],
  [
    "an answer that comes before the request's body has gone is read, and a stop ends the sending",
    async ({ say }) => {
      scripts.set("early", ["pause", "HTTP/1.1 413 Too Large\r\nContent-Length: 3\r\n\r\nbig"]);
      const early = await soon("early", { url: `${rawAt}/early`, method: "POST", bodySize: 20 << 20 });
      assert.deepEqual([early.status, early.text], [413, "big"], JSON.stringify(early));

      scripts.set("full", ["pause"]);
      await ask("start", "full", { url: `${rawAt}/full`, method: "POST", bodySize: 20 << 20 }, false);
      const request = await waitFor("the request", () => rawRequests.get("full"));
      await sleep(300);
      const closed = new Promise((resolve) => request.socket.once("close", () => resolve(Date.now())));
      const since = Date.now();
      await ask("abort", "full");
      request.socket.resume();
      const ms = /** @type {number} */ (await Promise.race([closed, sleep(5000).then(() => Infinity)])) - since;
      say(`stopped while sending: the server got ${request.bytes} of ${20 << 20} bytes, closed ${ms} ms later`);
      assert.ok(ms < 2000 && request.bytes < 20 << 20);
    },
  ],
  [
    "calls the page's half would not make are refused",
    async ({ say }) => {
      const connections = rawConnections;
      const answers = await app.run(
        `
        const bytes = new Uint8Array(3);
        const url = "url=" + encodeURIComponent(given[0]);
        const good = url + "&method=GET&headers=%5B%5D";
        const calls = {
          "no such call": ["http/nothing"],
          "a read of no request": ["http/read?id=none"],
          "no id": ["http/request?" + good],
          "no url": ["http/request?id=a&method=GET&headers=%5B%5D"],
          "headers that are no list": ["http/request?id=a&" + url + "&method=GET&headers=%7B%7D"],
          "a body without its length": ["http/request?id=a&" + good, bytes],
          "a body shorter than its length": ["http/request?id=a&length=5&" + good, bytes],
          "a body WebKit does not hand over": ["http/request?id=a&length=3&" + good, new Blob([bytes])],
        };
        const answers = {};
        for (const [what, [address, body]] of Object.entries(calls)) {
          const answer = await callApp(address, { body });
          answers[what] = answer.status + " " + (await answer.json()).message;
        }
        return answers;`,
        [`${rawAt}/never`],
      );
      say(JSON.stringify(answers));
      for (const [what, answer] of Object.entries(answers)) assert.match(answer, /^400 /, what);
      assert.equal(rawConnections, connections, "nothing connected");

      const twice = await app.run(
        `
        const hang = "http/request?id=twice&method=GET&headers=%5B%5D&url=" + encodeURIComponent(given[0]);
        const stop = new AbortController();
        const first = await callApp(hang, { signal: stop.signal });
        const second = await callApp(hang);
        await (await callApp("http/read?id=twice")).arrayBuffer();
        const reads = await Promise.all([callApp("http/read?id=twice"), callApp("http/read?id=twice")]);
        stop.abort();
        return [first.status, second.status, ...reads.map((answer) => answer.status).sort()];`,
        [`http://${host}:${server.port}/slow`],
      );
      assert.deepEqual(twice, [200, 400, 200, 400], "one request an id, and one read at a time");
    },
  ],
  [
    "a page that goes away takes its requests with it",
    async ({ say }) => {
      const local = `http://${host}:${server.port}`;
      const ways = {
        "the app loads the page again": () => app.driver("/core/reload", {}),
        "the page's process ends": async () => process.kill((await app.processes()).page, "SIGKILL"),
      };
      for (const [way, go] of Object.entries(ways)) {
        await ask("start", "slow", { url: `${local}/slow` });
        await ask("read", "slow", 2);
        await ask("start", "hang", { url: `${local}/hang` }, false);
        const open = await waitFor("both requests", () => {
          const connections = server.connections.filter(({ closedAt }) => closedAt === null);
          return connections.length === 2 ? connections : null;
        });
        await app.run("globalThis.isOld = true");
        const since = Date.now();
        await go();
        await waitFor("both connections to close", () => open.every(({ closedAt }) => closedAt !== null));
        say(`${way}: both closed after ${open.map(({ closedAt }) => Number(closedAt) - since).join(" and ")} ms`);
        const isNew = () => app.run("return !globalThis.isOld && globalThis.httpCheck !== undefined");
        await waitFor("the new page", () => isNew().catch(() => false));
        await processes();
        assert.equal((await soon("after", { url: `${local}/echo` })).status, 200);
      }
    },
  ],
  [
    "nothing but the core page's main frame reaches the HTTP",
    async ({ say }) => {
      const REFUSED = "Refused a call from outside the core page's main frame";
      const refusals = async () => (await app.lines()).filter((line) => line.includes(REFUSED)).length;
      const target = `http://${host}:${server.port}/echo?from=a-frame`;
      /** What a frame tries, as its text: every call with no key and with a wrong one. @param {string} address */
      const attempts = async (address) => {
        const base = "marinara-core://app/http/";
        const request = `${base}request?id=frame&url=${encodeURIComponent(address)}&method=GET&headers=%5B%5D`;
        /** @type {Array<[string, RequestInit]>} */
        const ways = [
          [request, {}],
          [request, { mode: "no-cors" }],
          [request, { headers: { "X-Marinara-Key": "0".repeat(64) } }],
          [`${base}resolve?name=example.com`, { mode: "no-cors" }],
        ];
        const results = [];
        for (const [call, init] of ways) {
          results.push(
            await fetch(call, { method: "POST", ...init }).then(
              ({ status, type }) => `${status} ${type}`,
              (error) => String(error.name),
            ),
          );
        }
        return results;
      };
      /** @type {(results: string[]) => void} */
      let told = () => {};
      const answers = new Promise((/** @type {(results: string[]) => void} */ resolve) => (told = resolve));
      const site = await listen(
        createHttpServer(async (request, response) => {
          if (request.method === "POST") {
            let body = "";
            for await (const part of request) body += part;
            response.end();
            return told(JSON.parse(body));
          }
          response.writeHead(200, { "Content-Type": "text/html" }).end(
            `<!doctype html><script>
              const target = new URLSearchParams(location.search).get("target");
              (${attempts.toString()})(target).then((results) =>
                fetch("/told", { method: "POST", body: JSON.stringify(results) }));
            </script>`,
          );
        }),
        host,
      );
      const echoes = server.hits("/echo").length;
      // Without the page's policy and the app's rule, which both refuse every frame that loads something.
      await app.open((html) => html.replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/, ""));
      await app.driver("/core/frames", {});
      await processes();
      const before = await refusals();
      const own = await app.run(
        `
        const [attempts, target] = given;
        const frame = document.createElement("iframe");
        document.body.append(frame);
        const inside = frame.contentWindow;
        const results = await inside.eval(attempts)(target);
        return { results, key: typeof inside.marinaraCoreKey };`,
        [`(${attempts.toString()})`, target],
      );
      await app.run(
        `
        const frame = document.createElement("iframe");
        frame.src = given[0];
        document.body.append(frame);`,
        [`http://${host}:${site}/?target=${encodeURIComponent(target)}`],
      );
      const other = await Promise.race([answers, sleep(15_000).then(() => /** @type {string[]} */ ([]))]);
      const refused = (await refusals()) - before;
      say(`a frame of the page's own origin: ${JSON.stringify(own)}; one of another origin: ${JSON.stringify(other)}`);
      say(`the app refused ${refused} calls that reached it`);
      assert.equal(own.key, "undefined");
      assert.equal(other.length, 4, "the frame of another origin tried");
      for (const result of [...own.results, ...other]) assert.doesNotMatch(result, /^200/);
      assert.ok(refused >= 4, "calls of the frames reached the app, which refused them");
      assert.equal(server.hits("/echo").length, echoes, "no request of a frame went out");
    },
  ],
  [
    "nothing about a request is in the log",
    async ({ say }) => {
      const pad = (/** @type {number} */ value) => String(value).padStart(2, "0");
      const date = [started.getFullYear(), pad(started.getMonth() + 1), pad(started.getDate())].join("-");
      const time = [started.getHours(), started.getMinutes(), started.getSeconds()].map(pad).join(":");
      const { app: appProcess } = await processes();
      // By process, since the log of a Mac also has the lines of every other program with a web view.
      const query = [
        ...["show", "--info", "--debug", "--style", "compact", "--start", `${date} ${time}`, "--predicate"],
        [...pids].map((pid) => `processIdentifier == ${pid}`).join(" OR "),
      ];
      const text = values.device
        ? await sh("xcrun", ["simctl", "spawn", values.device, "log", ...query])
        : await sh("/usr/bin/log", query);
      const own = text.split("\n").filter((line) => line.includes(`[${appProcess}:`));
      assert.ok(own.length > 0, "the log has lines of the app's process");
      const secret = [
        ...["Bearer check-only", "sent=by-the-core", "marinara-check.test", TLS_NAME, "example.com", "user:secret"],
        ...[server.port, tls.port, tls.tls12, rawPort].map((port) => `:${port}`),
      ];
      const leaks = text.split("\n").filter((line) => secret.some((part) => line.includes(part)));
      say(
        `${own.length} lines of the app and ${text.split("\n").length} with those of its ${pids.size - 1} pages, ` +
          `${leaks.length} about a request`,
      );
      assert.deepEqual(leaks.slice(0, 5), [], "no name, port or header of a request");
      assert.ok(
        (await app.lines()).every((line) => !secret.some((part) => line.includes(part))),
        "nor in the app's own",
      );
    },
  ],
];

const first = await processes();
const { passed, failed } = await runHttpCases({
  ask,
  server,
  host,
  second,
  tls,
  decodesGzip: false,
  memory: async () => ({ app: await footprint(first.app), page: await footprint(first.page) }),
  say,
  more,
});
say(
  `${passed.length} cases passed, ${failed.length} failed, in ${Math.round((Date.now() - started.getTime()) / 1000)} s`,
);
for (const name of failed) say(`FAILED: ${name}`);
process.exit(failed.length ? 1 : 0);
