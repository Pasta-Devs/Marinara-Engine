// @ts-check
// Who may open one of the core's sockets (#11270, CoreSockets.java): the part of emulator-channels.mjs that tries it
// from outside the app. Every connection here is made on the device by adb's shell user, as another app would make it,
// with the handshake and the frames written by hand. No npm dependencies.
import assert from "node:assert/strict";
import { once } from "node:events";
import { connect } from "node:net";
import { adb, PACKAGE, sleep, waitFor } from "./emulator-kit.mjs";

const ORIGIN = "https://marinara-core.invalid";
/** This machine's end of the app's server. */
const RAW_PORT = 9349;
/** Longer than the app waits for the secret (CoreSockets.STRANGER_MS). */
const SILENT_MS = 13_000;
const FOLDER = "qc-from-a-stranger";
const TEXT = 1;
const BINARY = 2;
const PING = 9;

/**
 * One frame as a browser sends it. The mask of zeros leaves the bytes as they are. `length` is what the frame says of
 * itself, where that is not what follows.
 * @param {number} kind @param {string} text @param {{ last?: boolean, masked?: boolean, length?: number }} [how]
 */
function frame(kind, text, { last = true, masked = true, length = text.length } = {}) {
  const head = Buffer.alloc(length < 126 ? 2 : 10);
  head[0] = (last ? 0x80 : 0) | kind;
  head[1] = (masked ? 0x80 : 0) | (length < 126 ? length : 127);
  if (length >= 126) head.writeBigUInt64BE(BigInt(length), 2);
  return Buffer.concat([head, Buffer.alloc(masked ? 4 : 0), Buffer.from(text, "latin1")]);
}

/**
 * Opens a connection, sends the handshake, and once that is answered `first`, as a browser does: a server that closes
 * with something unread resets the connection, and an answer still on its way to this machine is lost with it. Keeps
 * what comes back.
 * @param {{ path?: string, headers: string[], first?: Buffer }} ask
 */
async function knock({ path = "/files", headers, first = Buffer.alloc(0) }) {
  const heard = { all: "", closed: false };
  const socket = connect(RAW_PORT, "127.0.0.1");
  socket.on("data", (part) => (heard.all += part.toString("latin1")));
  socket.on("close", () => (heard.closed = true));
  // Rejects when the connection fails.
  await once(socket, "connect", { signal: AbortSignal.timeout(10_000) });
  socket.on("error", () => undefined);
  socket.write(`GET ${path} HTTP/1.1\r\n${headers.join("\r\n")}\r\n\r\n`);
  await waitFor("the handshake's answer", async () => heard.closed || heard.all.includes("\r\n\r\n"), 10_000);
  socket.write(first);
  /** What followed the answer's head. */
  const after = () => heard.all.slice(heard.all.indexOf("\r\n\r\n") + 4);
  return {
    heard,
    socket,
    after,
    /** As the report says it: the answer's first line, what came after its head, and whether the app closed it. */
    said: () =>
      `${heard.all.split("\r\n")[0] || "no answer"}, then ${after() ? JSON.stringify(after().slice(0, 80)) : "nothing"}, ` +
      (heard.closed ? "closed" : "still open"),
  };
}

/**
 * Tries every refusal, and fails when the app let one in. `invite` asks the app for a new secret, as the core's page
 * does, which ends the sockets there are. Answers what the app said to each.
 * @param {() => Promise<{ port: number, secret: string }>} invite
 */
export async function strangers(invite) {
  /** @type {Record<string, string>} */
  const answers = {};
  const { port, secret } = await invite();
  assert.match(secret, /^[0-9a-f]{64}$/, "the secret is 32 bytes");
  // The address the server listens on, as the kernel has it: 0100007F is 127.0.0.1, which Java's sockets write in the
  // form for IPv6 (::ffff:127.0.0.1) and which nothing but 127.0.0.1 reaches either way.
  const hex = port.toString(16).toUpperCase().padStart(4, "0");
  const listening = adb("shell", "cat /proc/net/tcp /proc/net/tcp6")
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([, local = "", , inState]) => local.endsWith(`:${hex}`) && inState === "0A")
    .map(([, local = ""]) => local.replace(/^0{16}FFFF0000/, ""));
  assert.deepEqual(listening, [`0100007F:${hex}`], "the server listens on 127.0.0.1 alone");

  adb("forward", `tcp:${RAW_PORT}`, `tcp:${port}`);
  const host = `Host: 127.0.0.1:${port}`;
  const from = `Origin: ${ORIGIN}`;
  const upgrade = [
    "Upgrade: websocket",
    "Connection: Upgrade",
    "Sec-WebSocket-Version: 13",
    "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==",
  ];
  const right = [host, from, ...upgrade];
  const shown = frame(TEXT, secret);
  const call = JSON.stringify({ id: 1, op: "makeFolder", path: FOLDER });

  // Refused by what they ask for, before the secret is looked at.
  /** @type {Record<string, Parameters<typeof knock>[0]>} */
  const refused = {
    "the secret, from another site's page (Origin)": { headers: [host, "Origin: https://evil.example", ...upgrade] },
    "the secret, from the connect screen's origin": { headers: [host, "Origin: https://localhost", ...upgrade] },
    "the secret, with no Origin": { headers: [host, ...upgrade] },
    "the secret, with two Origins": { headers: [host, from, "Origin: https://evil.example", ...upgrade] },
    "the secret, with a name some site points at 127.0.0.1 (Host)": {
      headers: [`Host: evil.example:${port}`, from, ...upgrade],
    },
    "the secret, with localhost for the Host": { headers: [`Host: localhost:${port}`, from, ...upgrade] },
    "the secret, with no Host": { headers: [from, ...upgrade] },
    "the secret, for a channel there is not": { path: "/other", headers: right },
    "the secret in the address": { path: `/files?${secret}`, headers: right },
    "a plain request, which is no WebSocket": { headers: [host, from] },
  };
  // Taken as a WebSocket, and closed without a word for what they say first.
  /** @type {Record<string, Buffer>} */
  const closed = {
    "no secret, only silence": Buffer.alloc(0),
    "a wrong secret": frame(TEXT, "0".repeat(64)),
    "a wrong secret, one digit off": frame(TEXT, secret.slice(0, -1) + (secret.endsWith("0") ? "1" : "0")),
    "an empty secret": frame(TEXT, ""),
    "the secret and one byte more": frame(TEXT, `${secret}0`),
    "the secret as a binary message": frame(BINARY, secret),
    "the secret in two frames": Buffer.concat([
      frame(TEXT, secret.slice(0, 32), { last: false }),
      frame(0, secret.slice(32)),
    ]),
    "the secret, not masked as a browser's frame is": frame(TEXT, secret, { masked: false }),
    "a file call before the secret": Buffer.concat([frame(TEXT, call), shown]),
    "a ping before the secret": Buffer.concat([frame(PING, ""), shown]),
    "a frame that says it is 1 GiB, before the secret": frame(TEXT, "", { length: 2 ** 30 }),
  };
  // One lot after the other: the app keeps 16 connections that have not shown the secret, and closes the oldest for more.
  const tries = await Promise.all(
    Object.entries(refused).map(async ([what, ask]) => {
      const one = await knock({ ...ask, first: shown });
      await waitFor(`the end of ${what}`, async () => one.heard.closed, 10_000);
      return { what, one, line: "HTTP/1.1 403 Forbidden" };
    }),
  );
  tries.push(
    ...(await Promise.all(
      Object.entries(closed).map(async ([what, first]) => {
        const one = await knock({ headers: right, first });
        return { what, one, line: "HTTP/1.1 101 Switching Protocols" };
      }),
    )),
  );
  await sleep(SILENT_MS);
  for (const { what, one, line } of tries) {
    answers[what] = one.said();
    assert.equal(one.heard.all.split("\r\n")[0], line, `${what}: ${one.said()}`);
    assert.equal(one.after(), "", `${what}: nothing after the head`);
    assert.ok(one.heard.closed, `${what}: closed`);
  }

  // The right one, then a second for the same channel, and a message larger than a channel allows.
  const hello = (/** @type {number} */ id) => frame(TEXT, JSON.stringify({ id, op: "hello" }));
  const first = await knock({ headers: right, first: Buffer.concat([shown, hello(7)]) });
  await sleep(1_000);
  answers["everything right"] = first.said();
  assert.match(first.after(), /open.*"id":7/s, "the files answer the socket that is let in");
  assert.ok(!first.heard.closed, "which stays open");
  const second = await knock({ headers: right, first: Buffer.concat([shown, hello(8)]) });
  const relay = await knock({ path: "/relay", headers: right, first: shown });
  await sleep(1_000);
  answers["everything right, for a channel that has its socket"] = second.said();
  assert.equal(second.after(), "", "a second socket hears nothing");
  assert.ok(second.heard.closed, "and is closed");
  assert.match(relay.after(), /open/, "another channel takes its own socket");
  relay.socket.write(frame(TEXT, "", { length: (1 << 20) + 1 }));
  await sleep(1_000);
  answers["let in for the relay, then a message larger than the relay allows"] = relay.said();
  assert.ok(relay.heard.closed, "too large a message closes the socket");
  const again = await knock({ path: "/relay", headers: right, first: shown });
  first.socket.write(hello(9));
  await sleep(1_000);
  answers["everything right, for a channel whose socket has closed"] = again.said();
  assert.equal(again.after(), "", "a socket that closed is not replaced");
  assert.ok(again.heard.closed);
  assert.match(first.after(), /"id":9/, "the first socket still answers after all of these");

  // A new start of the core: a new secret, and the end of the old sockets and the old secret.
  const next = await invite();
  assert.equal(next.port, port, "the same server");
  assert.notEqual(next.secret, secret, "another secret");
  const old = await knock({ headers: right, first: shown });
  await sleep(1_000);
  answers["let in, then the core starts again"] = first.said();
  assert.ok(first.heard.closed, "the old socket ended");
  answers["the secret of the start before"] = old.said();
  assert.equal(old.after(), "", "the old secret opens nothing");
  assert.ok(old.heard.closed);
  adb("forward", "--remove", `tcp:${RAW_PORT}`);

  const folders = adb("shell", `run-as ${PACKAGE} ls files/engine/data`);
  assert.ok(!folders.includes(FOLDER), "no call of a stranger's was made");
  const log = adb("logcat", "-d");
  for (const one of [secret, next.secret]) assert.ok(!log.includes(one), "the secret is not in the log");
  return answers;
}
