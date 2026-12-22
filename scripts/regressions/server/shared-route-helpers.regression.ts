import assert from "node:assert/strict";
import { existsSync, renameSync, writeFileSync } from "node:fs";
import { mkdtemp, mkdir, readFile, readdir, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, posix, win32 } from "node:path";
import { isDeepStrictEqual } from "node:util";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import { z } from "../../../packages/server/node_modules/zod/index.js";

// Shared server helpers keep the exact responses the old hand-written copies sent.
const { notFound } = await import("../../../packages/server/src/utils/not-found.js");

const app = Fastify();
app.get("/missing", async (_req, reply) => notFound(reply, "Folder not found"));
try {
  const response = await app.inject({ method: "GET", url: "/missing" });
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.json(), { error: "Folder not found" });
} finally {
  await app.close();
}

const { parseJsonArray, parseJsonOrNull, parseJsonRecord, trimmedStringOrEmpty, trimmedStringOrNull } =
  await import("../../../packages/server/src/utils/large-json.js");

// Trimmed-string readers: text is trimmed; whitespace-only text and anything that is not a string fall back.
assert.equal(trimmedStringOrNull("  id-1\n"), "id-1");
assert.equal(trimmedStringOrEmpty("  id-1\n"), "id-1");
for (const value of ["", " \t\n ", 4, null, undefined, { trim: () => "x" }, ["x"]]) {
  assert.equal(trimmedStringOrNull(value), null, `trimmedStringOrNull(${JSON.stringify(value)})`);
  assert.equal(trimmedStringOrEmpty(value), "", `trimmedStringOrEmpty(${JSON.stringify(value)})`);
}

// Stored JSON columns: text is parsed, an already-parsed value passes through, anything else falls back.
const record = { a: 1 };
assert.equal(parseJsonRecord(record), record);
assert.deepEqual(parseJsonRecord(' {"a":1} '), { a: 1 });
for (const value of ["", "  ", "[1]", "null", "nope", "4", 4, null, undefined, [1]]) {
  assert.deepEqual(parseJsonRecord(value), {}, `parseJsonRecord(${JSON.stringify(value)})`);
}

const list = [1];
assert.equal(parseJsonArray(list), list);
assert.deepEqual(parseJsonArray(" [1,2] "), [1, 2]);
for (const value of ["", '{"a":1}', "null", "nope", 4, null, undefined, { a: 1 }]) {
  assert.deepEqual(parseJsonArray(value), [], `parseJsonArray(${JSON.stringify(value)})`);
}

assert.deepEqual(parseJsonOrNull('{"a":[1]}'), { a: [1] });
assert.equal(parseJsonOrNull("nope"), null);
assert.equal(parseJsonOrNull(""), null);
assert.equal(parseJsonOrNull(record), record);
assert.equal(parseJsonOrNull(undefined), undefined);

// Atomic writes replace the file whole and leave no temp file behind, also when the rename fails.
const { renameWithRetry, renameWithRetrySync, writeFileAtomic, writeFileAtomicSync } =
  await import("../../../packages/server/src/platform/atomic-write.js");
const scratch = await mkdtemp(join(tmpdir(), "marinara-atomic-write-"));
try {
  const target = join(scratch, "data.json");
  await writeFileAtomic(target, "old");
  await writeFileAtomic(target, "new", { mode: 0o600 });
  writeFileAtomicSync(join(scratch, "sync.json"), Buffer.from("sync"));
  assert.equal(await readFile(target, "utf8"), "new");
  assert.equal(await readFile(join(scratch, "sync.json"), "utf8"), "sync");
  if (process.platform !== "win32") assert.equal((await stat(target)).mode & 0o777, 0o600);

  const blocked = join(scratch, "blocked");
  await mkdir(blocked);
  await assert.rejects(writeFileAtomic(blocked, "x"));
  assert.throws(() => writeFileAtomicSync(blocked, "x"));
  assert.deepEqual((await readdir(scratch)).sort(), ["blocked", "data.json", "sync.json"]);

  // A rename Windows refuses for a moment (a scanner holding the file) is retried; other errors are not.
  const busy = (code: string) => Object.assign(new Error(code), { code });
  let calls = 0;
  const from = join(scratch, "retry-from");
  const to = join(scratch, "retry-to");
  writeFileSync(from, "moved");
  await renameWithRetry(from, to, async (source, destination) => {
    calls += 1;
    if (calls === 1) throw busy("EPERM");
    await rename(source, destination);
  });
  assert.equal(calls, 2);
  assert.equal(await readFile(to, "utf8"), "moved");
  assert.equal(existsSync(from), false);
  calls = 0;
  writeFileSync(from, "moved again");
  const waitStarted = performance.now();
  renameWithRetrySync(from, to, (source, destination) => {
    calls += 1;
    if (calls < 3) throw busy("EBUSY");
    renameSync(source, destination);
  });
  assert.ok(performance.now() - waitStarted >= 55, "on a computer it waits 20 and 40 ms between the tries");
  assert.equal(calls, 3);
  assert.equal(await readFile(to, "utf8"), "moved again");
  assert.equal(existsSync(from), false);
  await rm(to);
  // A web view (#11270): Android's has no SharedArrayBuffer, and an iPhone's page may not wait on its main thread
  // (Atomics.wait throws there). The phone build then tries again at once.
  const sharedArrayBuffer = Object.getOwnPropertyDescriptor(globalThis, "SharedArrayBuffer")!;
  const atomicsWait = Atomics.wait;
  for (const webView of ["no SharedArrayBuffer", "a thread that may not wait"]) {
    if (webView === "no SharedArrayBuffer") Reflect.deleteProperty(globalThis, "SharedArrayBuffer");
    else
      Atomics.wait = () => {
        throw new TypeError("Atomics.wait cannot be called in this context");
      };
    try {
      calls = 0;
      writeFileSync(from, webView);
      renameWithRetrySync(from, to, (source, destination) => {
        calls += 1;
        if (calls < 3) throw busy("EPERM");
        renameSync(source, destination);
      });
      assert.equal(calls, 3, webView);
      assert.equal(await readFile(to, "utf8"), webView);
      assert.equal(existsSync(from), false, webView);
    } finally {
      Object.defineProperty(globalThis, "SharedArrayBuffer", sharedArrayBuffer);
      Atomics.wait = atomicsWait;
    }
  }
  await rm(to);
  calls = 0;
  await assert.rejects(
    renameWithRetry("from", "to", async () => {
      calls += 1;
      throw busy("EPERM");
    }),
    { code: "EPERM" },
  );
  assert.equal(calls, 5);
  calls = 0;
  assert.throws(
    () =>
      renameWithRetrySync("from", "to", () => {
        calls += 1;
        throw busy("ENOENT");
      }),
    { code: "ENOENT" },
  );
  assert.equal(calls, 1);
} finally {
  await rm(scratch, { recursive: true, force: true });
}

// resolveInside keeps join() results inside the root, with POSIX and Windows separators.
const { resolveInside, toSafeExportName } = await import("../../../packages/server/src/utils/security.js");
const root = join(tmpdir(), "marinara-root");
assert.equal(resolveInside(root, "a", "b.png"), join(root, "a", "b.png"));
assert.equal(resolveInside(root, "a/../b.png"), join(root, "b.png"));
assert.equal(resolveInside(root, "..foo"), join(root, "..foo"));
for (const segments of [[".."], ["../x"], ["a", "../../x"], ["a/../../x"]]) {
  assert.throws(() => resolveInside(root, ...segments), /escapes/, `resolveInside(root, ${segments.join(", ")})`);
}
assert.equal(resolveInside("C:\\data", "a\\b.png"), "C:\\data\\a\\b.png");
for (const segment of ["..\\x", "a\\..\\..\\x", "..\\..\\Windows"]) {
  assert.throws(() => resolveInside("C:\\data", segment), /escapes/, segment);
}

assert.equal(toSafeExportName('  a<b>:c"d/e\\f|g?h*i\u0001  j ', "x"), "a b c d e f g h i j");
assert.equal(toSafeExportName(" /:* ", "fallback"), "fallback");

// sleep resolves after the wait and rejects with AbortError when aborted, with the code and cause Node's timer gives.
const { sleep } = await import("../../../packages/server/src/utils/sleep.js");
await sleep(1);
const controller = new AbortController();
const waiting = sleep(60_000, controller.signal);
const reason = new Error("stopped");
controller.abort(reason);
await assert.rejects(waiting, { name: "AbortError", code: "ABORT_ERR", cause: reason });
await assert.rejects(sleep(1, AbortSignal.abort()), { name: "AbortError", code: "ABORT_ERR" });

// parseBody sends the old 400 body: the route message and at most 10 Zod issues.
const { parseBody } = await import("../../../packages/server/src/utils/parse-body.js");
const bodyApp = Fastify();
const schema = z.object(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`f${i}`, z.number()])));
bodyApp.post("/check", async (req, reply) => {
  const input = parseBody(schema, req.body, reply, "Invalid check");
  if (!input) return reply;
  return { sum: Object.values(input).reduce((a, b) => a + b, 0) };
});
try {
  const bad = await bodyApp.inject({ method: "POST", url: "/check", payload: {} });
  assert.equal(bad.statusCode, 400);
  const badBody = bad.json();
  assert.equal(badBody.error, "Invalid check");
  assert.equal(badBody.issues.length, 10);
  assert.deepEqual(Object.keys(badBody), ["error", "issues"]);
  const good = await bodyApp.inject({
    method: "POST",
    url: "/check",
    payload: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`f${i}`, 1])),
  });
  assert.equal(good.statusCode, 200);
  assert.deepEqual(good.json(), { sum: 12 });
} finally {
  await bodyApp.close();
}

const { sha256Base64Url, sha256Bytes, sha256Hex } = await import("../../../packages/server/src/utils/sha256.js");

// SHA-256 known answers (FIPS 180-4). Text is hashed as its UTF-8 bytes, so text and bytes give one digest.
const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const ABC_SHA256 = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
assert.equal(sha256Hex(""), EMPTY_SHA256);
assert.equal(sha256Hex(new Uint8Array(0)), EMPTY_SHA256);
assert.equal(sha256Hex("abc"), ABC_SHA256);
assert.equal(sha256Hex(new TextEncoder().encode("abc")), ABC_SHA256);
assert.equal(sha256Hex("zażółć"), sha256Hex(new TextEncoder().encode("zażółć")));
assert.equal(sha256Bytes("abc").toString("hex"), ABC_SHA256);
assert.equal(sha256Base64Url("abc"), "ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0");

// Byte helpers in packages/shared give what the Buffer calls they replace give, on the Node path (which hands the
// work to Buffer) and on the plain path that runs without Node, forced here by hiding the global Buffer.
const { base64ByteLength, base64ToBytes, bytesToBase64, bytesToBase64Url, utf8ByteLength } =
  await import("../../../packages/shared/src/utils/bytes.js");

let seed = 0x5eed;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)]!;
const randomBytes = (max: number) => Uint8Array.from({ length: Math.floor(random() * max) }, () => random() * 256);
const randomUnit = () =>
  pick([
    () => random() * 0x80,
    () => 0x80 + random() * 0x780,
    () => 0x800 + random() * 0xf800,
    () => 0xd800 + random() * 0x400,
    () => 0xdc00 + random() * 0x400,
    () => random() * 0x200,
  ])();
const randomText = (max: number) =>
  String.fromCharCode(...Array.from({ length: Math.floor(random() * max) }, () => Math.floor(randomUnit())));

const texts = [
  ...["", "a", "zażółć", "\ud83d\ude00", "\ud800", "\udc00"],
  ...["\ud800a", "\ud800\u00e9", "\udc00\ud800", "\ud800\ud800\udc00"],
];
const base64Texts = [
  ...["", "QQ==", "QQ", "QQ=", "Q", "Q===", "====", "QUJD", "QUJDRA", "QUJD\nRA==", " Q U J D ", "QQ==QQ==", "QR=="],
  ...["-_-_", "+/+/", "a!b@c#d$", "data:image/png;base64,iVBOR", "\u0141\u0141", "Q\u013dQ", "\u0100Q\u0151"],
  ...["\ud83d\ude00QQ", "Q\u0080Q", "Q\u00ffQ"],
];
const byteArrays = [new Uint8Array(0), Uint8Array.of(0), Uint8Array.of(251, 255), Uint8Array.of(251, 255, 191)];
for (let index = 0; index < 3000; index += 1) {
  texts.push(randomText(40));
  const bytes = randomBytes(64);
  byteArrays.push(random() < 0.3 ? bytes.subarray(Math.floor(random() * 4)) : bytes);
  let encoded = Buffer.from(bytes).toString(random() < 0.5 ? "base64" : "base64url");
  for (let edit = Math.floor(random() * 4); edit > 0; edit -= 1) {
    const at = Math.floor(random() * (encoded.length + 1));
    const insert = pick([" ", "\n", "\t", "=", "-", "_", "+", "/", "!", String.fromCharCode(Math.floor(randomUnit()))]);
    encoded = random() < 0.2 ? encoded.slice(0, at) : encoded.slice(0, at) + insert + encoded.slice(at);
  }
  base64Texts.push(encoded, String.fromCharCode(...randomBytes(24)));
}
// Buffer read a UTF-16 unit above 0xFF by its low byte before Node 24.24 and skips it from then on, as the plain path
// does on every Node. So the random junk above keeps to units that fit in a byte, decoding is compared with Buffer only
// on text whose units all fit in a byte, and the plain path is checked on wider units against the Node 24.24 results.
const byteTexts = base64Texts.filter((text) => !/[\u0100-\uffff]/.test(text));
const wideTextBytes: Record<string, number[]> = {
  "\u0141\u0141": [],
  "Q\u013dQ": [65],
  "\u0100Q\u0151": [],
  "\ud83d\ude00QQ": [65],
  "QQ\u0141QQ": [65, 4, 16],
};

const helperResults = () => ({
  utf8ByteLength: texts.map(utf8ByteLength),
  base64ByteLength: base64Texts.map(base64ByteLength),
  bytesToBase64: byteArrays.map(bytesToBase64),
  bytesToBase64Url: byteArrays.map(bytesToBase64Url),
  base64ToBytes: byteTexts.map((text) => Array.from(base64ToBytes(text))),
});
const nodeBuffer = Buffer;
const bufferResults = {
  utf8ByteLength: texts.map((text) => nodeBuffer.byteLength(text, "utf8")),
  base64ByteLength: base64Texts.map((text) => nodeBuffer.byteLength(text, "base64")),
  bytesToBase64: byteArrays.map((bytes) => nodeBuffer.from(bytes).toString("base64")),
  bytesToBase64Url: byteArrays.map((bytes) => nodeBuffer.from(bytes).toString("base64url")),
  base64ToBytes: byteTexts.map((text) => Array.from(nodeBuffer.from(text, "base64"))),
};
const inputsOf = { utf8ByteLength: texts, base64ByteLength: base64Texts, base64ToBytes: byteTexts };
function assertSameAsBuffer(path: string, results: ReturnType<typeof helperResults>) {
  for (const [name, values] of Object.entries(results) as [keyof typeof bufferResults, unknown[]][]) {
    const index = values.findIndex((value, at) => !isDeepStrictEqual(value, bufferResults[name][at]));
    if (index < 0) continue;
    const input = name in inputsOf ? inputsOf[name as keyof typeof inputsOf][index] : byteArrays[index];
    assert.deepEqual(values[index], bufferResults[name][index], `${path} ${name}(${JSON.stringify(input)})`);
  }
}

assertSameAsBuffer("Node path", helperResults());
const bufferDescriptor = Object.getOwnPropertyDescriptor(globalThis, "Buffer")!;
Object.defineProperty(globalThis, "Buffer", { value: undefined, configurable: true, writable: true });
let plainResults: ReturnType<typeof helperResults>;
let plainDecodeType: unknown;
let plainWideBytes: Record<string, number[]>;
try {
  plainResults = helperResults();
  plainDecodeType = Object.getPrototypeOf(base64ToBytes("QQ=="));
  plainWideBytes = Object.fromEntries(
    Object.keys(wideTextBytes).map((text) => [text, Array.from(base64ToBytes(text))]),
  );
} finally {
  Object.defineProperty(globalThis, "Buffer", bufferDescriptor);
}
assert.equal(plainDecodeType, Uint8Array.prototype, "the plain path ran without Buffer");
assertSameAsBuffer("plain path", plainResults);
assert.deepEqual(plainWideBytes, wideTextBytes, "plain path base64ToBytes skips units above 0xFF");

// utils/posix-path.ts gives node:path's posix answers without Node, for every string of up to six of these parts:
// names that start with a dot (".png" has no extension), "." and "..", repeated and trailing "/", "\" and a "C:" drive.
const posixPath = await import("../../../packages/server/src/utils/posix-path.js");
const pathParts = ["a", ".", "/", "\\", "C:"];
const pathInputs = [""];
for (let length = 1, previous = [""]; length <= 6; length += 1) {
  previous = previous.flatMap((start) => pathParts.map((part) => start + part));
  pathInputs.push(...previous);
}
pathInputs.push(
  ".png",
  "..png",
  "photo.PNG",
  "archive.tar.gz",
  "chat-1/abc.webp",
  "Tex\\Body.PNG",
  "model/tex/../a.bmp",
);
for (const input of pathInputs) {
  for (const name of ["basename", "dirname", "extname", "normalize"] as const) {
    assert.equal(posixPath[name](input), posix[name](input), `${name}(${JSON.stringify(input)})`);
  }
}
const joinInputs = pathInputs.filter((input) => input.length <= 3);
for (const first of joinInputs) {
  for (const second of joinInputs) {
    assert.equal(posixPath.join(first, second), posix.join(first, second), `join(${JSON.stringify([first, second])})`);
  }
}
assert.equal(posixPath.join(), posix.join());
// On Windows node:path is win32. Its basename and extname agree on what the callers pass: names without "\" or a
// leading drive (folder listings, stored file names, archive entries) and stored gallery paths with "\" made "/",
// absolute ones included.
const windowsInputs = pathInputs.filter((input) => !input.includes("\\") && !/^[A-Za-z]:/u.test(input));
windowsInputs.push("C:/Users/me/data/gallery/chat-1/abc.png", "C:/data/gallery/chat-1/.hidden", "D:/a.b/c");
for (const input of windowsInputs) {
  assert.equal(posixPath.basename(input), win32.basename(input), `win32 basename(${JSON.stringify(input)})`);
  assert.equal(posixPath.extname(input), win32.extname(input), `win32 extname(${JSON.stringify(input)})`);
}
