// The phone build's stand-ins for Node (#11270), packages/server/src/platform-web/node/, give Node's answers for the
// calls the server's code makes. Each is loaded here in Node and compared with the real module. The crypto cases also
// run the real call sites (utils/crypto.ts, utils/sha256.ts, config/login-credential.ts) built through the phone
// build's switch, against the same files run by Node, so a key or login saved on a computer still opens on a phone and
// the other way round.
// regression-layout: source-path the stand-ins are imported by their paths and run; readFileSync here is theirs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as nodeAsyncHooks from "node:async_hooks";
import * as nodeCrypto from "node:crypto";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { posix, resolve } from "node:path";
import * as nodeUrl from "node:url";
import * as nodeUtil from "node:util";
import * as nodeZlib from "node:zlib";
import { build } from "esbuild";
import { bundleWithSwitch } from "../../web-core-switch.mjs";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { makeTempStore } from "../fixtures/temp-store.ts";

const store = makeTempStore("web-core-stand-ins");
// A key as ENCRYPTION_KEY gives it, the same on both sides, so no key file is written.
const KEY = "0f1e2d3c4b5a69788796a5b4c3d2e1f000112233445566778899aabbccddeeff";
process.env.ENCRYPTION_KEY = KEY;
process.env.LOG_LEVEL = "silent";

const SERVER_SRC = "../../../packages/server/src/";
const crypto = await import(`${SERVER_SRC}platform-web/node/crypto.js`);
const path = await import(`${SERVER_SRC}platform-web/node/path.js`);
const url = await import(`${SERVER_SRC}platform-web/node/url.js`);
const util = await import(`${SERVER_SRC}platform-web/node/util.js`);
const asyncHooks = await import(`${SERVER_SRC}platform-web/node/async_hooks.js`);
const zlib = await import(`${SERVER_SRC}platform-web/node/zlib.js`);
const globals = await import(`${SERVER_SRC}platform-web/node/globals.js`);
const {
  Buffer: WebBuffer,
  process: webProcess,
  setImmediate: webSetImmediate,
  clearImmediate: webClearImmediate,
} = globals;
const computer = {
  crypto: await import(`${SERVER_SRC}utils/crypto.js`),
  sha256: await import(`${SERVER_SRC}utils/sha256.js`),
  login: await import(`${SERVER_SRC}config/login-credential.js`),
};

/**
 * The same three files built for a phone: through the switch, with the stand-ins and the globals. The key file has no
 * web version yet, so it stays Node's: the bundle imports it from its file. So do the runtime settings, read from this
 * process, because the phone's version takes POSIX paths only and this test's data folder is a Windows path on
 * Windows, and with them the plain file modules (files, atomic writes), which run on the phone's files with a data
 * folder the phone names. web-core-host-facts.regression.ts covers the phone's settings, and
 * web-core-device-files.regression.ts the phone's files.
 */
async function buildForPhone(): Promise<typeof computer> {
  const root = nodeUrl.fileURLToPath(new URL("../../../", import.meta.url));
  const computerSettings = {
    name: "computer-settings",
    setup(build: {
      onResolve: (options: object, run: (args: { path: string; resolveDir: string }) => object | undefined) => void;
    }) {
      const computers = ["config/runtime-config.ts", "platform/files.ts", "platform/atomic-write.ts"].map((file) =>
        resolve(root, "packages/server/src", file),
      );
      build.onResolve({ filter: /(?:^|\/)(?:runtime-config|files|atomic-write)\.js$/ }, (args) => {
        const file = resolve(args.resolveDir, args.path).replace(/\.js$/u, ".ts");
        return computers.includes(file) ? { path: nodeUrl.pathToFileURL(file).href, external: true } : undefined;
      });
    },
  };
  const entry = [
    ...Object.entries({
      crypto: "utils/crypto.ts",
      sha256: "utils/sha256.ts",
      login: "config/login-credential.ts",
    }).map(([name, file]) => `export * as ${name} from "./packages/server/src/${file}";`),
  ];
  const { result, found } = await bundleWithSwitch(
    {
      stdin: { contents: entry.join("\n"), resolveDir: root, sourcefile: "phone.ts", loader: "ts" },
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      logLevel: "silent",
      plugins: [computerSettings],
    },
    { root, mode: "probe" },
  );
  // Every Node built-in the three files reach has its stand-in, with every name they use.
  assert.deepEqual(
    found.missing.filter((entry: { kind: string }) => entry.kind === "builtin"),
    [],
  );
  const text = result.outputFiles[0]!.text.replace(/"platform:([^"]+)"/gu, (_whole, module: string) =>
    JSON.stringify(nodeUrl.pathToFileURL(posix.join(root.split("\\").join("/"), module)).href),
  );
  return import(`data:text/javascript;base64,${Buffer.from(text).toString("base64")}`);
}

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
/** What a call gives: its value, or the class and code of what it throws. */
function outcome(run: () => unknown) {
  try {
    const value = run();
    return { value: value instanceof Uint8Array ? `bytes ${hex(value)}` : value };
  } catch (error) {
    const { name, code } = error as { name: string; code?: string };
    return { threw: name, code };
  }
}
const settled = (promise: Promise<unknown>) =>
  promise.then(
    (value) => ({ value: value instanceof Uint8Array ? hex(value) : value }),
    (error: { name: string }) => ({ threw: error.name }),
  );
const TEXTS = ["", "sk-ant-api03-abc_DEF-123", "ключ 🔑 鍵 é", "\ud800 lone half", "x".repeat(70_000)];

type Handle = { hasRef(): boolean; ref(): Handle; unref(): Handle; refresh(): Handle };
type Timers = {
  setTimeout(callback: unknown, delay?: unknown, ...args: unknown[]): Handle;
  setInterval(callback: unknown, delay?: unknown, ...args: unknown[]): Handle;
  clearTimeout(timer: unknown): void;
  clearInterval(timer: unknown): void;
  setImmediate(callback: unknown, ...args: unknown[]): Omit<Handle, "refresh">;
  queueMicrotask(callback: unknown): void;
};
const nodeWait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * What a set of timer functions does with handles: their methods, numbers, clearing, refresh, `this` and arguments in
 * the callback, odd delays and refused callbacks. The same script runs on Node's timers and on the stand-in's.
 */
async function timerFacts(timers: Timers) {
  const facts: Record<string, unknown> = {};
  const ran: string[] = [];
  const handle: Handle = timers.setTimeout(
    function (this: unknown, ...args: unknown[]) {
      facts["setTimeout's this and arguments"] = [this === handle, args];
    },
    1,
    "a",
    2,
  );
  facts["unref, hasRef, ref, hasRef, refresh"] = [
    handle.unref() === handle,
    handle.hasRef(),
    handle.ref() === handle,
    handle.hasRef(),
    handle.refresh() === handle,
  ];
  const number = +handle;
  facts["a positive whole number, the same each time"] = [
    Number.isInteger(number) && number > 0,
    Number(handle),
    `${handle}`,
  ].map((value, index) => (index === 0 ? value : value === number || value === String(number)));
  const byNumber = timers.setTimeout(() => ran.push("a timeout cleared by its number"), 1);
  timers.clearTimeout(+byNumber);
  const byText = timers.setTimeout(() => ran.push("a timeout cleared by its number as text"), 1);
  timers.clearTimeout(String(+byText));
  const refreshedThenCleared = timers.setTimeout(() => ran.push("a timeout refreshed, then cleared by its number"), 5);
  const itsNumber = +refreshedThenCleared;
  refreshedThenCleared.refresh();
  timers.clearTimeout(itsNumber);
  const intervalByTimeout = timers.setInterval(() => ran.push("an interval cleared by clearTimeout"), 1);
  timers.clearTimeout(intervalByTimeout);
  const intervalByNumber = timers.setInterval(() => ran.push("an interval cleared by its number"), 1);
  timers.clearInterval(+intervalByNumber);
  for (const nothing of [undefined, null, {}, "x", 0, -1]) timers.clearTimeout(nothing);
  // Node warns on a negative delay or NaN, and sets either to 1 as it does 0.
  for (const delay of [0, "3", undefined, null]) {
    timers.setTimeout(() => ran.push(`a timeout with delay ${String(delay)}`), delay);
  }
  let ticks = 0;
  const interval: Handle = timers.setInterval(function (this: unknown) {
    ticks += 1;
    if (ticks === 3) {
      facts["setInterval's this"] = this === interval;
      timers.clearInterval(interval);
    }
  }, 1);
  const immediate = timers.setImmediate(function (this: unknown, ...args: unknown[]) {
    facts["setImmediate's this and arguments"] = [this === immediate, args];
  }, "b");
  facts["setImmediate: unref, hasRef, ref, hasRef, refresh"] = [
    immediate.unref() === immediate,
    immediate.hasRef(),
    immediate.ref() === immediate,
    immediate.hasRef(),
    "refresh" in immediate,
  ];
  facts["what a callback that is not a function throws"] = ["x", undefined, 5, null].flatMap((callback) =>
    [timers.setTimeout, timers.setInterval, timers.setImmediate, timers.queueMicrotask].map((set) =>
      outcome(() => set(callback)),
    ),
  );
  let runs = 0;
  const refreshedAfterRunning = timers.setTimeout(() => (runs += 1), 1);
  const refreshedAfterClearing = timers.setTimeout(() => ran.push("a timeout refreshed after it was cleared"), 1);
  timers.clearTimeout(refreshedAfterClearing);
  refreshedAfterClearing.refresh();
  await nodeWait(20);
  facts["hasRef once it ran"] = [handle.hasRef(), refreshedAfterRunning.hasRef()];
  refreshedAfterRunning.refresh();
  await nodeWait(20);
  facts["runs of a timeout refreshed after it ran"] = runs;
  // refresh() starts the time again: a 100 ms timeout refreshed at 20 ms runs after a 110 ms one.
  const order: string[] = [];
  const late = timers.setTimeout(() => order.push("a 100 ms timeout refreshed at 20 ms"), 100);
  timers.setTimeout(() => late.refresh(), 20);
  timers.setTimeout(() => order.push("a 110 ms timeout"), 110);
  await nodeWait(200);
  facts["order once refreshed"] = order;
  facts["ticks of an interval cleared in its third"] = ticks;
  facts["what ran"] = ran.sort();
  return facts;
}

try {
  const phone = await buildForPhone();
  await runNamedCases([
    {
      name: "utils/crypto.ts: an API key saved on a computer opens on a phone, and one saved on a phone on a computer",
      run: () => {
        for (const text of TEXTS) {
          // A lone surrogate is saved as U+FFFD on both sides.
          const expected = Buffer.from(text, "utf8").toString("utf8");
          assert.equal(phone.crypto.decryptApiKey(computer.crypto.encryptApiKey(text)), expected);
          assert.equal(computer.crypto.decryptApiKey(phone.crypto.encryptApiKey(text)), expected);
        }
        const saved = phone.crypto.encryptApiKey("sk-live");
        assert.match(saved, /^[0-9a-f]{24}:[0-9a-f]{14}:[0-9a-f]{32}$/u);
      },
    },
    {
      name: "utils/crypto.ts: a changed tag, ciphertext or IV is refused on both",
      run: () => {
        const flip = (part: string) => (part[0] === "0" ? "1" : "0") + part.slice(1);
        for (const saved of [computer.crypto.encryptApiKey("sk-secret"), phone.crypto.encryptApiKey("sk-secret")]) {
          const [iv, data, tag] = saved.split(":") as [string, string, string];
          for (const changed of [
            `${iv}:${data}:${flip(tag)}`,
            `${iv}:${flip(data)}:${tag}`,
            `${flip(iv)}:${data}:${tag}`,
          ]) {
            assert.equal(computer.crypto.decryptApiKey(changed), "", `the computer refuses ${changed}`);
            assert.equal(phone.crypto.decryptApiKey(changed), "", `the phone refuses ${changed}`);
          }
          assert.equal(phone.crypto.decryptApiKey(saved), "sk-secret");
          // A shortened tag is refused on a phone. Node still opens it, with deprecation warning DEP0182.
          assert.equal(phone.crypto.decryptApiKey(`${iv}:${data}:${tag.slice(0, 30)}`), "");
        }
      },
    },
    {
      name: "utils/crypto.ts: deriveServerKey gives the same key on both",
      run: () => {
        for (const purpose of ["session-cookie", "ünïcode purpose", ""]) {
          assert.equal(hex(phone.crypto.deriveServerKey(purpose)), hex(computer.crypto.deriveServerKey(purpose)));
        }
      },
    },
    {
      name: "utils/sha256.ts: the same digests for the same input on both",
      run: () => {
        const bytes = Buffer.from([0, 255, 1, 128, 7, 9]);
        const inputs = [...TEXTS, new Uint8Array([0, 255, 1]), bytes.subarray(2, 5), new Uint8Array(0)];
        for (const input of inputs) {
          assert.equal(phone.sha256.sha256Hex(input), computer.sha256.sha256Hex(input));
          assert.equal(phone.sha256.sha256Base64Url(input), computer.sha256.sha256Base64Url(input));
          assert.equal(hex(phone.sha256.sha256Bytes(input)), hex(computer.sha256.sha256Bytes(input)));
        }
      },
    },
    {
      name: "config/login-credential.ts: a login set on either side signs in on the other, a wrong password or user not",
      run: async () => {
        // Each side reads the saved login the first time it asks for it, so each reads what the other one saved.
        await computer.login.setStoredLogin("admin", "correct horse battery");
        const fromComputer = phone.login.getLoginConfig();
        assert.equal(fromComputer?.source, "app");
        assert.deepEqual([fromComputer.N, fromComputer.r, fromComputer.p], [2 ** 14, 8, 1]);
        assert.equal(await phone.login.verifyStoredPassword(fromComputer, "admin", "correct horse battery"), true);
        assert.equal(await phone.login.verifyStoredPassword(fromComputer, "admin", "correct horse batterY"), false);
        assert.equal(await phone.login.verifyStoredPassword(fromComputer, "Admin", "correct horse battery"), false);

        await phone.login.setStoredLogin("ádmin", "pässwörd 🔑 1234");
        const fromPhone = computer.login.getLoginConfig();
        assert.equal(fromPhone?.user, "ádmin");
        assert.equal(await computer.login.verifyStoredPassword(fromPhone, "ádmin", "pässwörd 🔑 1234"), true);
        assert.equal(await computer.login.verifyStoredPassword(fromPhone, "ádmin", "passwörd 🔑 1234"), false);
        assert.equal(await phone.login.verifyStoredPassword(fromPhone, "ádmin", "pässwörd 🔑 1234"), true);
      },
    },
    {
      name: "createHash and createHmac give Node's digests for the algorithms and encodings in use",
      run: () => {
        const updates: [string | Uint8Array, BufferEncoding?][][] = [
          [[""]],
          [["abc"]],
          [["ключ 🔑", "utf8"], [Buffer.from([1, 2, 3])]],
          [["\ud800"], ["x".repeat(70_000)]],
          [
            ["616263", "hex"],
            ["YWJj", "base64"],
            ["ÿé", "latin1"],
          ],
        ];
        for (const algorithm of ["sha256", "sha1", "SHA256"]) {
          for (const parts of updates) {
            for (const encoding of [undefined, "hex", "base64", "base64url"] as const) {
              const digest = (module: typeof nodeCrypto, make: () => nodeCrypto.Hash | nodeCrypto.Hmac) => {
                const state = make();
                for (const [data, inputEncoding] of parts) {
                  if (inputEncoding) state.update(data as string, inputEncoding);
                  else state.update(data);
                }
                const result = encoding ? state.digest(encoding) : state.digest();
                return typeof result === "string" ? result : hex(result);
              };
              assert.equal(
                digest(crypto, () => crypto.createHash(algorithm)),
                digest(nodeCrypto, () => nodeCrypto.createHash(algorithm)),
                `${algorithm} ${encoding} ${JSON.stringify(parts).slice(0, 40)}`,
              );
              for (const key of ["server key", Buffer.from(KEY, "hex"), "k".repeat(200)]) {
                assert.equal(
                  digest(crypto, () => crypto.createHmac(algorithm, key)),
                  digest(nodeCrypto, () => nodeCrypto.createHmac(algorithm, key)),
                  `HMAC ${algorithm} ${encoding}`,
                );
              }
            }
          }
        }
      },
    },
    {
      name: "scrypt gives Node's key for the login's parameters and Node's defaults, and refuses what Node refuses",
      run: async () => {
        const salt = Buffer.from("0123456789abcdef0123456789abcdef", "hex");
        const derive = (scrypt: typeof nodeCrypto.scrypt, password: string, options: nodeCrypto.ScryptOptions) =>
          settled(
            new Promise((resolve, reject) =>
              scrypt(password, salt, 32, options, (error, key) => (error ? reject(error) : resolve(key))),
            ),
          );
        const login = { N: 2 ** 14, r: 8, p: 1, maxmem: 256 * 2 ** 14 * 8 };
        for (const password of ["correct horse battery", "pässwörd 🔑", ""]) {
          const expected = await derive(nodeCrypto.scrypt, password, login);
          assert.ok("value" in expected);
          assert.deepEqual(await derive(crypto.scrypt, password, login), expected);
        }
        // Multiplayer's call: promisify(scrypt)(password, salt, 32), with Node's defaults.
        assert.deepEqual(
          await settled(util.promisify(crypto.scrypt)("room password", salt, 32)),
          await settled(nodeUtil.promisify(nodeCrypto.scrypt)("room password", salt, 32)),
        );
        // A cost that is not a power of two, and work past maxmem, are refused by both (Node throws, the stand-in
        // calls back with the error; every caller turns both into a rejection).
        for (const options of [{ N: 1000 }, { ...login, maxmem: 1024 }]) {
          const rejected = (scrypt: typeof nodeCrypto.scrypt) =>
            new Promise((resolve, reject) => {
              try {
                scrypt("x", salt, 32, options, (error, key) => (error ? reject(error) : resolve(key)));
              } catch (error) {
                reject(error);
              }
            });
          await assert.rejects(rejected(nodeCrypto.scrypt));
          await assert.rejects(rejected(crypto.scrypt));
        }
      },
    },
    {
      name: "aes-256-gcm: Node's output opens with the stand-in and the other way round, and a wrong tag fails both",
      run: () => {
        const key = Buffer.from(KEY, "hex");
        const iv = Buffer.from("000102030405060708090a0b", "hex");
        const seal = (module: typeof nodeCrypto, parts: string[]) => {
          const cipher = module.createCipheriv("aes-256-gcm", key, iv);
          const data = Buffer.concat([...parts.map((part) => cipher.update(part, "utf8")), cipher.final()]);
          return { data, tag: cipher.getAuthTag() };
        };
        const open = (module: typeof nodeCrypto, data: Uint8Array, tag: Uint8Array) => {
          const decipher = module.createDecipheriv("aes-256-gcm", key, iv);
          decipher.setAuthTag(tag);
          return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
        };
        for (const parts of [["a"], ["ключ ", "🔑", ""], ["x".repeat(70_000), "y"]]) {
          const fromNode = seal(nodeCrypto, parts);
          const fromStandIn = seal(crypto, parts);
          assert.equal(hex(fromStandIn.data), hex(fromNode.data));
          assert.equal(hex(fromStandIn.tag), hex(fromNode.tag));
          assert.equal(open(crypto, fromNode.data, fromNode.tag), parts.join(""));
          assert.equal(open(nodeCrypto, fromStandIn.data, fromStandIn.tag), parts.join(""));
          const wrongTag = Buffer.from(fromNode.tag);
          wrongTag[15]! ^= 1;
          // Node's message is whatever OpenSSL last left, so only the stand-in's is checked.
          assert.throws(() => open(nodeCrypto, fromNode.data, wrongTag));
          assert.throws(() => open(crypto, fromNode.data, wrongTag), /unable to authenticate/u);
        }
        // Without its tag a decryption gives nothing on either.
        for (const module of [nodeCrypto, crypto] as (typeof nodeCrypto)[]) {
          const decipher = module.createDecipheriv("aes-256-gcm", key, iv);
          decipher.update(seal(nodeCrypto, ["a"]).data);
          assert.throws(() => decipher.final());
          assert.deepEqual(
            outcome(() => module.createCipheriv("aes-256-gcm", key.subarray(1), iv)),
            {
              threw: "RangeError",
              code: "ERR_CRYPTO_INVALID_KEYLEN",
            },
          );
        }
      },
    },
    {
      name: "timingSafeEqual agrees with Node, and buffers of different lengths throw on both",
      run: () => {
        const pairs: [Uint8Array, Uint8Array][] = [
          [Buffer.from("same"), Buffer.from("same")],
          [Buffer.from("same"), Buffer.from("sama")],
          [Buffer.from([0]), Buffer.from([128])],
          [new Uint8Array(0), new Uint8Array(0)],
          [Buffer.from("short"), Buffer.from("longer")],
          [Buffer.from("abcdef").subarray(1, 3), Buffer.from("bc")],
        ];
        for (const [a, b] of pairs) {
          assert.deepEqual(
            outcome(() => crypto.timingSafeEqual(a, b)),
            outcome(() => nodeCrypto.timingSafeEqual(a, b)),
          );
        }
      },
    },
    {
      name: "random values: Node's sizes, ranges and errors, every value of a range drawn, and a version 4 UUID",
      run: () => {
        for (const size of [0, 1, 32, 70_000]) assert.equal(crypto.randomBytes(size).length, size);
        assert.notEqual(hex(crypto.randomBytes(32)), hex(crypto.randomBytes(32)));
        for (const size of [-1, 1.5, 2 ** 31, NaN, Infinity, "1" as unknown as number]) {
          assert.deepEqual(
            outcome(() => crypto.randomBytes(size).length),
            outcome(() => nodeCrypto.randomBytes(size).length),
            String(size),
          );
        }
        const seen = new Set<number>();
        for (let draw = 0; draw < 3_000; draw += 1) seen.add(crypto.randomInt(31));
        assert.deepEqual(
          [...seen].sort((a, b) => a - b),
          [...Array(31).keys()],
        );
        for (let draw = 0; draw < 200; draw += 1) {
          const value = crypto.randomInt(-5, 5);
          assert.ok(Number.isInteger(value) && value >= -5 && value < 5, `${value}`);
        }
        for (const args of [[0], [5, 5], [1.5], [2 ** 53], [0, 2 ** 48]] as [number, number?][]) {
          const run = (module: typeof nodeCrypto) => () =>
            args.length === 1 ? module.randomInt(args[0]) : module.randomInt(args[0], args[1]!);
          assert.deepEqual(outcome(run(crypto)), outcome(run(nodeCrypto)), JSON.stringify(args));
        }
        assert.match(crypto.randomUUID(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
        assert.match(
          phone.login.readableCode(16),
          /^[2-9A-HJ-KM-NP-Z]{4}-[2-9A-HJ-KM-NP-Z]{4}-[2-9A-HJ-KM-NP-Z]{4}-[2-9A-HJ-KM-NP-Z]{4}$/u,
        );
      },
    },
    {
      name: "what the phone build lacks throws an error that names it",
      run: () => {
        const loop: Record<string, unknown> = {};
        loop.self = loop;
        const lacks: [() => unknown, RegExp][] = [
          [() => crypto.createHash("md5"), /createHash\("md5"\) is not available/u],
          [() => crypto.createHmac("sha512", "k"), /createHmac\("sha512"\) is not available/u],
          [() => crypto.createCipheriv("aes-128-cbc", "k", "iv"), /createCipheriv\("aes-128-cbc"\) is not available/u],
          [() => crypto.createSign("RSA-SHA256"), /createSign is not available/u],
          [() => new crypto.X509Certificate("pem"), /X509Certificate is not available/u],
          [() => crypto.default.pbkdf2Sync, /pbkdf2Sync is not available/u],
          [() => path.win32.join, /win32\.join is not available/u],
          [() => url.fileURLToPath("file:///a", { windows: true }), /windows: true is not available/u],
          [() => util.isDeepStrictEqual(new Map(), new Map()), /does not compare Map values/u],
          [() => util.isDeepStrictEqual(loop, { self: { self: {} } }), /contains itself/u],
          [() => util.isDeepStrictEqual({ self: { self: {} } }, loop), /contains itself/u],
        ];
        for (const [run, message] of lacks) assert.throws(run, message);
        assert.equal(crypto.default.randomInt, crypto.randomInt);
      },
    },
    {
      name: "node:path gives path.posix's answers, awkward paths included",
      run: () => {
        const parts = [
          "",
          ".",
          "..",
          "/",
          "//",
          "a",
          "a/",
          "/a",
          "a/b",
          "a//b",
          "./a",
          "../a",
          "a/..",
          "/..",
          "a/b/../../..",
          "a/./b/",
          ".hidden",
          "a.b.c",
          "a.",
          "...",
          "..a",
          "ü",
          "файл.txt",
          "日本/語.ts",
          "/x/y/",
        ];
        const same = (name: string, web: unknown, node: unknown) => assert.deepEqual(web, node, name);
        same("join()", path.join(), posix.join());
        same("resolve()", path.resolve(), posix.resolve("/"));
        same("sep", path.sep, posix.sep);
        same("delimiter", path.delimiter, posix.delimiter);
        for (const a of parts) {
          for (const p of [a, `${a}/b.txt`, `/${a}`, `${a}/`]) {
            same(`normalize(${p})`, path.normalize(p), posix.normalize(p));
            same(`dirname(${p})`, path.dirname(p), posix.dirname(p));
            same(`basename(${p})`, path.basename(p), posix.basename(p));
            same(`extname(${p})`, path.extname(p), posix.extname(p));
            same(`isAbsolute(${p})`, path.isAbsolute(p), posix.isAbsolute(p));
            same(`parse(${p})`, path.parse(p), posix.parse(p));
            for (const suffix of [".txt", ".ts", "a", "a.", ".c", "b.txt", p]) {
              same(`basename(${p}, ${suffix})`, path.basename(p, suffix), posix.basename(p, suffix));
            }
          }
          for (const b of parts) {
            same(`join(${a}, ${b})`, path.join(a, b), posix.join(a, b));
            same(`join(${a}, ${b}, ..)`, path.join(a, b, ".."), posix.join(a, b, ".."));
            same(`resolve(${a}, ${b})`, path.resolve(a, b), posix.resolve("/", a, b));
            same(
              `relative(${a}, ${b})`,
              path.relative(a, b),
              posix.relative(posix.resolve("/", a), posix.resolve("/", b)),
            );
          }
        }
      },
    },
    {
      name: "node:url gives Node's POSIX file URLs and paths, and its errors",
      run: () => {
        const urls = [
          "file:///a/b",
          "file:///a/b/",
          "file:///",
          "file:///%E2%82%AC/x",
          "file:///a%20b",
          "file:///a%2Fb",
          "file:///a%2fb",
          "file://host/a",
          "file://localhost/a/b",
          "http://example.com/a",
          "file:///a/b?q=1#h",
          "file:///ü/файл",
          "file:///a/../b",
          "file:///%25",
        ];
        for (const value of urls) {
          for (const input of [value, new URL(value)]) {
            assert.deepEqual(
              outcome(() => url.fileURLToPath(input)),
              outcome(() => nodeUrl.fileURLToPath(input, { windows: false })),
              value,
            );
          }
        }
        const paths = [
          "/a/b",
          "/a/b/",
          "/",
          "/a b",
          "/ü/файл.txt",
          "/日本",
          "/a%b",
          "/a#b",
          "/a?b",
          "/a\\b",
          "/a\nb",
          "/a\rb",
          "/a\tb",
          "/a/../b",
          "/a//b",
          "/a/./b/.",
        ];
        for (const value of paths) {
          assert.equal(url.pathToFileURL(value).href, nodeUrl.pathToFileURL(value, { windows: false }).href, value);
        }
        // A relative path is resolved against the working folder, "/" on a phone.
        assert.equal(url.pathToFileURL("rel/x/").href, nodeUrl.pathToFileURL("/rel/x/", { windows: false }).href);
      },
    },
    {
      name: "node:util: isDeepStrictEqual agrees with Node on stored and parsed values, and promisify settles as Node's",
      run: async () => {
        const symbol = Symbol("s");
        const sparse = [1, , 3];
        const bare = Object.assign(Object.create(null), { a: 1 });
        // middle is an outer value on one side and an inner one on the other, which is not a value that contains itself.
        const middle = { n: { n: 1 } };
        const outer = { n: middle };
        const pairs: [unknown, unknown][] = [
          [1, 1],
          [NaN, NaN],
          [0, -0],
          ["1", 1],
          [null, undefined],
          [null, {}],
          [{ a: 1 }, { a: 1 }],
          [{ a: 1 }, { a: 1, b: undefined }],
          [{ a: { b: [1, { c: "x" }] } }, { a: { b: [1, { c: "x" }] } }],
          [{ a: { b: [1, { c: "x" }] } }, { a: { b: [1, { c: "y" }] } }],
          [
            [1, 2],
            [1, 2],
          ],
          [
            [1, 2],
            [2, 1],
          ],
          [
            [1, 2],
            [1, 2, 3],
          ],
          [sparse, [1, undefined, 3]],
          [bare, { a: 1 }],
          [{ [symbol]: 1 }, { [symbol]: 1 }],
          [{ [symbol]: 1 }, { [symbol]: 2 }],
          [[], {}],
          [JSON.parse('{"b":2,"a":1}'), { a: 1, b: 2 }],
          [outer, middle],
          [middle, outer],
        ];
        for (const [index, [a, b]] of pairs.entries()) {
          assert.equal(util.isDeepStrictEqual(a, b), nodeUtil.isDeepStrictEqual(a, b), `pair ${index}`);
        }
        const callback = (value: string, done: (error: Error | null, result?: string) => void) =>
          value === "fail" ? done(new Error("no")) : done(null, `${value}!`);
        for (const value of ["ok", "fail"]) {
          assert.deepEqual(
            await settled(util.promisify(callback)(value)),
            await settled(nodeUtil.promisify(callback)(value)),
          );
        }
        const own = Object.assign((done: (error: null, value: string) => void) => done(null, "by callback"), {
          [nodeUtil.promisify.custom]: async () => "its own",
        });
        assert.equal(await util.promisify(own)(), await nodeUtil.promisify(own)());
        // What promisify returns is its own promisify.custom version, so promisifying it again gives it back and adds no
        // second callback. Each side gets its own functions, since Node marks the ones it is given.
        const promisifiedTwice = (promisify: typeof nodeUtil.promisify) => {
          const lastCallback = (...args: unknown[]) => (args.at(-1) as (error: null, value: number) => void)(null, 1);
          const withOwn = Object.assign((done: (error: null, value: string) => void) => done(null, "by callback"), {
            [nodeUtil.promisify.custom]: async () => "its own",
          });
          const once = [promisify(lastCallback), promisify(withOwn)] as (() => Promise<unknown>)[];
          const twice = once.map((promisified) => promisify(promisified) as () => Promise<unknown>);
          return { same: twice.map((promisified, index) => promisified === once[index]), twice };
        };
        const [web, node] = [promisifiedTwice(util.promisify), promisifiedTwice(nodeUtil.promisify)];
        assert.deepEqual(web.same, node.same);
        assert.deepEqual(
          await Promise.all(web.twice.map((promisified) => promisified())),
          await Promise.all(node.twice.map((promisified) => promisified())),
        );
      },
    },
    {
      name: "node:async_hooks: AsyncLocalStorage's run, exit and getStore answer as Node's, and the rest is refused",
      run() {
        // Only its own calls: values across awaits need code built for a phone, which fixtures/async-context-battery.ts
        // and e2e/web-core-bed/package-server.bed.ts run.
        const steps = ({ AsyncLocalStorage }: typeof nodeAsyncHooks) => {
          const [one, two] = [new AsyncLocalStorage<unknown>(), new AsyncLocalStorage<string>()];
          const both = () => [one.getStore(), two.getStore()];
          const thrown = () => {
            throw new Error("thrown inside run()");
          };
          return [
            both(),
            one.run("a", (...args) => [...args, both(), two.run("b", both), one.run(undefined, both), both()], 1, 2),
            one.run("a", () => [one.exit((...args) => [...args, both(), one.run("c", both)], 3), both()]),
            outcome(() => one.run("a", thrown)),
            outcome(() => one.exit(thrown)),
            both(),
          ];
        };
        assert.deepEqual(steps(asyncHooks), steps(nodeAsyncHooks));
        const { AsyncLocalStorage } = asyncHooks;
        const lacking: [() => unknown, RegExp][] = [
          [() => new AsyncLocalStorage().enterWith("a"), /AsyncLocalStorage has no enterWith\(\) in the phone build/u],
          [() => new AsyncLocalStorage().disable(), /no disable\(\)/u],
          [() => new AsyncLocalStorage({ defaultValue: "a" }), /no defaultValue/u],
          [() => AsyncLocalStorage.bind(() => undefined), /no static bind\(\)/u],
          [() => AsyncLocalStorage.snapshot(), /no static snapshot\(\)/u],
        ];
        for (const [call, message] of lacking) assert.throws(call, message);
      },
    },
    {
      name: "node:async_hooks: AsyncResource runs its functions with the values it was made with, as Node's does",
      run() {
        const steps = ({ AsyncLocalStorage, AsyncResource }: typeof nodeAsyncHooks) => {
          const store = new AsyncLocalStorage<string>();
          /** What a function run through a resource sees: the value, its `this` and its arguments. */
          function seen(this: unknown, ...args: unknown[]) {
            return [store.getStore(), this, args];
          }
          const [outside, inside] = [
            new AsyncResource("outside"),
            store.run("a", () => new AsyncResource("inside", 1)),
          ];
          const thrown = () => {
            throw new Error("thrown in the resource's scope");
          };
          class Job extends AsyncResource {
            constructor(readonly name: string) {
              super("Job", { requireManualDestroy: true });
            }
            start() {
              return this.runInAsyncScope(() => [this.name, store.getStore()]);
            }
          }
          const job = store.run("queued", () => new Job("one"));
          const [bound, boundTo] = [inside.bind(seen), inside.bind(seen, "its own this")];
          const [staticBound, staticTo] = store.run("b", () => [
            AsyncResource.bind(seen),
            AsyncResource.bind(seen, "named", "its own this"),
          ]);
          const all = () => [
            store.getStore(),
            // Made outside every run(), it hides the caller's value: a package's background work does not take the
            // values of the request that started it.
            outside.runInAsyncScope(seen, "a this", 1, 2),
            inside.runInAsyncScope(seen, undefined, 3),
            inside.runInAsyncScope(() => [
              store.run("deeper", () => seen(4)),
              outside.runInAsyncScope(seen),
              store.getStore(),
            ]),
            outcome(() => inside.runInAsyncScope(thrown)),
            job.start(),
            [bound(4), bound.call("the caller's this", 5), boundTo(6), staticBound(7), staticTo(8)],
            store.getStore(),
          ];
          return [
            all(),
            store.run("c", all),
            [bound.length, AsyncResource.bind((_a: unknown, _b: unknown) => undefined).length],
            ...[undefined, 5, null].flatMap((wrong) => [
              outcome(() => new AsyncResource(wrong as never)),
              outcome(() => inside.bind(wrong as never)),
            ]),
          ];
        };
        assert.deepEqual(steps(asyncHooks), steps(nodeAsyncHooks));
        const resource = new asyncHooks.AsyncResource("refused");
        for (const call of ["asyncId", "triggerAsyncId", "emitDestroy"]) {
          assert.throws(
            () => resource[call](),
            new RegExp(`AsyncResource has no ${call}\\(\\) in the phone build`, "u"),
          );
        }
      },
    },
    {
      name: "node:zlib: what either side's deflateSync makes, the other's inflateSync opens, and bad data fails as on Node",
      run() {
        const noise = nodeCrypto.randomBytes(300_000);
        const pixels = Buffer.from(
          Array.from({ length: 1_200_000 }, (_, index) => (index % 4 === 3 ? 255 : index >> 12)),
        );
        for (const input of [Buffer.alloc(0), Buffer.from("a"), Buffer.from("ключ 🔑".repeat(2_000)), noise, pixels]) {
          const [web, node] = [zlib.deflateSync(input), nodeZlib.deflateSync(input)];
          assert.ok(WebBuffer.isBuffer(web));
          assert.equal(web.readUInt16BE(0), node.readUInt16BE(0), "the header names the same window and level");
          assert.ok(nodeZlib.inflateSync(web).equals(input), "Node opens the phone's");
          assert.equal(hex(zlib.inflateSync(node)), hex(input), "the phone opens Node's");
          assert.equal(hex(zlib.inflateSync(web)), hex(input), "and its own");
        }
        // The types Node takes, a view into a larger buffer among them.
        const bytes = new Uint8Array([9, 9, 1, 2, 3, 9]);
        const view = bytes.subarray(2, 5);
        for (const input of ["text é", view, new DataView(bytes.buffer, 2, 3), bytes.buffer]) {
          assert.equal(
            hex(nodeZlib.inflateSync(zlib.deflateSync(input))),
            hex(nodeZlib.inflateSync(nodeZlib.deflateSync(input))),
          );
          assert.equal(
            hex(zlib.inflateSync(nodeZlib.deflateSync(input))),
            hex(nodeZlib.inflateSync(nodeZlib.deflateSync(input))),
          );
        }
        const good = nodeZlib.deflateSync(pixels);
        const damaged = Buffer.from(good);
        damaged[damaged.length - 1]! ^= 1;
        const calls: Array<[unknown, object?]> = [
          [good, { maxOutputLength: pixels.length }],
          [good, { maxOutputLength: pixels.length - 1 }],
          [good, { maxOutputLength: 0 }],
          [good, { maxOutputLength: "5" }],
          [good.subarray(0, 500)],
          [good.subarray(0, 1)],
          [Buffer.alloc(0)],
          [damaged],
          [nodeZlib.deflateRawSync(pixels)],
          [undefined],
          [5],
        ];
        for (const [index, [data, options]] of calls.entries()) {
          const [web, node] = [zlib, nodeZlib].map((side) =>
            outcome(() => (side.inflateSync as (...args: unknown[]) => Uint8Array)(data, options)),
          );
          assert.deepEqual(web, node, `inflateSync, call ${index}`);
        }
        for (const wrong of [undefined, 5, {}]) {
          assert.deepEqual(
            outcome(() => zlib.deflateSync(wrong)),
            outcome(() => nodeZlib.deflateSync(wrong as never)),
          );
        }
        assert.throws(
          () => zlib.deflateSync("a", { level: 9 }),
          /deflateSync\(\{ level \}\) is not available in the phone build/u,
        );
        assert.throws(
          () => zlib.inflateSync("a", { info: true }),
          /inflateSync\(\{ info \}\) is not available in the phone build/u,
        );
      },
    },
    {
      name: "node:os: a file looked for in the home folder is missing, and none can be made there",
      async run() {
        const deviceFiles = await import(`${SERVER_SRC}platform-web/device-files.js`);
        const { homedir } = await import(`${SERVER_SRC}platform-web/node/os.js`);
        const fs = await import(`${SERVER_SRC}platform-web/node/fs.js`);
        const fsPromises = await import(`${SERVER_SRC}platform-web/node/fs/promises.js`);
        const backend = new MemoryBackend();
        await deviceFiles.openDeviceFiles(backend, "/packages/server/data");
        const home = homedir();
        assert.ok(fs.statSync(home).isDirectory(), "it is a folder");
        const folder = path.join(home, ".marinara-engine");
        // As the packages look for the secret the Termux app's install writes, at once or not.
        const secret = path.join(folder, "android-secret");
        assert.equal(fs.existsSync(secret), false);
        assert.throws(() => fs.readFileSync(secret, "utf8"), { code: "ENOENT" });
        await assert.rejects(fsPromises.readFile(secret, "utf8"), { code: "ENOENT" });
        for (const change of [
          () => fsPromises.mkdir(folder, { recursive: true }),
          () => fsPromises.writeFile(path.join(home, "note.txt"), "a"),
        ]) {
          await assert.rejects(change, { code: "EROFS" });
        }
        await deviceFiles.flushDeviceFiles();
        assert.deepEqual([...backend.files.keys()], [], "storage was asked for no file");
      },
    },
    {
      name: "a package's fetch reaches the Engine itself at its own address, with the request a computer's port gets",
      async run() {
        const engineApi = await import(`${SERVER_SRC}platform-web/engine-own-api.js`);
        const { provideHostHttp } = await import(`${SERVER_SRC}platform-web/host-http.js`);
        const { packageFetch } = engineApi as { packageFetch: typeof fetch };
        type Received = { method: string; path: string; headers: Record<string, string>; body: string };
        // What a computer's port gets from Node's own fetch.
        const onComputer: Received[] = [];
        const server = createServer((request, response) => {
          const parts: Buffer[] = [];
          request.on("data", (part) => parts.push(part));
          request.on("end", () => {
            const { method, url: address, headers } = request;
            onComputer.push({
              method: method!,
              path: address!,
              headers: headers as Record<string, string>,
              body: Buffer.concat(parts).toString("utf8"),
            });
            response.end("{}");
          });
        });
        await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
        const { port } = server.address() as AddressInfo;
        const before = process.env.PORT;
        process.env.PORT = String(port);
        const own = `http://127.0.0.1:${port}`;

        // The app's HTTP: every request it is asked for, and an address that redirects to the Engine's own.
        const throughApp: string[] = [];
        provideHostHttp({
          resolve: async () => [],
          request: async ({ url: address }: { url: string }) => {
            throughApp.push(address);
            const redirects = address.endsWith("/redirects");
            return {
              status: redirects ? 302 : 200,
              headers: redirects ? [["location", `${own}/api/health`]] : [],
              reachedAddress: null,
              body: null,
            };
          },
        });

        try {
          await assert.rejects(packageFetch(`${own}/api/health`), (error: Error & { cause: { code: string } }) => {
            assert.deepEqual(
              [error.name, error.message, error.cause.code],
              ["TypeError", "fetch failed", "ECONNREFUSED"],
            );
            return true;
          });

          // What stands for the core here keeps what it was asked.
          const inEngine: Received[] = [];
          let answerWith: (request: { path: string; signal: AbortSignal }) => object | Promise<object> = () => ({});
          engineApi.provideEngineApi(async (request: Record<string, never>) => {
            const body = await new Response(request.body as ReadableStream | null).text();
            const { method, path: asked, headers } = request as unknown as { headers: string[][] } & Received;
            assert.equal(new Set(headers.map(([name]) => name)).size, headers.length, "each header once");
            inEngine.push({ method, path: asked, headers: Object.fromEntries(headers), body });
            return { status: 200, statusText: "OK", headers: [], body: null, ...(await answerWith(request as never)) };
          });

          const calls: Array<[string, RequestInit?]> = [
            ["/api/health"],
            ["/api/lorebooks?limit=2&name=a%20b#part", { headers: { accept: "application/json", "x-one": "1" } }],
            ["//api/odd path", { headers: { "x-marinara-android-secret": "a".repeat(64) } }],
            ["/api/a", { method: "POST" }],
            ["/api/a", { method: "DELETE" }],
            ["/api/a", { method: "PUT", body: "text é" }],
            [
              "/api/a",
              { method: "PATCH", body: JSON.stringify({ a: 1 }), headers: { "content-type": "application/json" } },
            ],
            ["/api/a", { method: "POST", body: new Uint8Array([49, 50, 51]) }],
            ["/api/a", { method: "POST", body: new URLSearchParams({ a: "1 2" }) }],
            // Headers that lower or claim trust travel as given; the Host is always the address asked for.
            [
              "/api/a",
              {
                headers: {
                  host: "evil.example",
                  origin: "https://evil.example",
                  referer: "https://evil.example/page",
                  cookie: "marinara_session=made-up",
                  "sec-fetch-site": "cross-site",
                  "x-forwarded-for": "203.0.113.9",
                },
              },
            ],
          ];
          for (const [asked, init] of calls) {
            await (await fetch(own + asked, init)).text();
            assert.equal((await packageFetch(own + asked, init)).status, 200);
          }
          // Node's fetch also names its connection and the encodings it opens, which nothing in a phone's core reads.
          const sent = onComputer.map(({ headers, ...rest }) => {
            const { connection: _connection, "accept-encoding": _encodings, ...others } = headers;
            return { ...rest, headers: others };
          });
          assert.deepEqual(inEngine, sent);

          // Every spelling of the address, and a Request in place of a URL.
          inEngine.length = 0;
          for (const [address, host] of [
            [`http://localhost:${port}/api/health`, `localhost:${port}`],
            [`http://[::1]:${port}/api/health`, `[::1]:${port}`],
            [`https://127.0.0.1:${port}/api/health`, `127.0.0.1:${port}`],
            [new Request(`${own}/api/health`, { method: "POST", body: "a" }), `127.0.0.1:${port}`],
          ] as const) {
            await packageFetch(address);
            const { path: asked, headers } = inEngine.at(-1)!;
            assert.deepEqual([asked, headers.host], ["/api/health", host]);
          }
          assert.deepEqual(throughApp, []);

          // Any other address goes to the app's HTTP, and so does another server's redirect to the Engine's own.
          inEngine.length = 0;
          const others = [
            `http://127.0.0.1:${port === 65535 ? 1 : port + 1}/api/health`,
            `http://127.0.0.2:${port}/api/health`,
            `http://localhost.example:${port}/api/health`,
            `http://evil.example:${port}/127.0.0.1/api/health`,
            "https://127.0.0.1/api/health",
          ];
          for (const address of others) await packageFetch(address);
          await packageFetch("https://evil.example/redirects");
          assert.deepEqual(throughApp, [...others, "https://evil.example/redirects", `${own}/api/health`]);
          assert.deepEqual(inEngine, []);

          // PORT is read at each call, and 7860 is the address without it.
          delete process.env.PORT;
          await packageFetch("http://127.0.0.1:7860/api/health");
          assert.equal(inEngine.length, 1);
          process.env.PORT = String(port);

          // The Engine's redirect to itself is followed; its answers come whole, or in pieces as the route sends them.
          answerWith = ({ path: asked }) =>
            asked === "/from" ? { status: 303, headers: [["location", "/to"]] } : { headers: [["x-at", asked]] };
          const followed = await packageFetch(`${own}/from`, { method: "POST", body: "a" });
          assert.deepEqual(
            [followed.url, followed.redirected, followed.headers.get("x-at")],
            [`${own}/to`, true, "/to"],
          );
          let send!: ReadableStreamDefaultController<Uint8Array>;
          const stream = () => new ReadableStream<Uint8Array>({ start: (controller) => void (send = controller) });
          answerWith = () => ({ body: stream(), headers: [["content-type", "text/event-stream"]] });
          const reader = (await packageFetch(`${own}/api/stream`)).body!.getReader();
          for (const piece of ["one", "two"]) {
            send.enqueue(new TextEncoder().encode(piece));
            assert.equal(new TextDecoder().decode((await reader.read()).value), piece);
          }
          let ended = false;
          const pieces = ["{", "}"];
          const known = new ReadableStream<Uint8Array>(
            {
              pull(controller) {
                const piece = pieces.shift();
                if (piece) return controller.enqueue(new TextEncoder().encode(piece));
                ended = true;
                controller.close();
              },
            },
            { highWaterMark: 0 },
          );
          answerWith = () => ({ headers: [["content-length", "2"]], body: known });
          assert.equal((await packageFetch(`${own}/api/unread`)).ok, true);
          assert.ok(ended, "an answer of a known length is over, though the package never reads it");

          // A caller that gives up: the route sees its client go, and the caller gets its own reason.
          const leaving = new AbortController();
          let routeSignal: AbortSignal | undefined;
          answerWith = ({ signal }) => {
            routeSignal = signal;
            return new Promise(() => undefined);
          };
          const pending = packageFetch(`${own}/api/slow`, { signal: leaving.signal });
          while (!routeSignal) await new Promise((resolve) => setImmediate(resolve));
          leaving.abort();
          await assert.rejects(pending, { name: "AbortError" });
          assert.equal(routeSignal.aborted, true);
        } finally {
          if (before === undefined) delete process.env.PORT;
          else process.env.PORT = before;
          server.closeAllConnections();
          await new Promise((done) => server.close(done));
        }
      },
    },
    {
      name: "Buffer gives Node's bytes and text for the encodings in use, odd base64 and hex included",
      run: () => {
        const encodings = [
          undefined,
          "utf8",
          "utf-8",
          "UTF8",
          "hex",
          "base64",
          "base64url",
          "latin1",
          "binary",
          "ascii",
          "utf16le",
        ] as const;
        const texts = [
          "",
          "abc",
          "ключ 🔑",
          "\ud800",
          "\udc00x",
          "a\u0000b",
          "1z",
          "abc",
          "zz",
          " ab",
          "AbCd",
          "ab cd",
          "YQ",
          "YQ=",
          "YQ==",
          "YQ===",
          "Y Q==",
          "=a",
          "a=b",
          "-_-_",
          "+/+/",
          "@@@",
          "aGk\n",
          "SGVsbG8gd29ybGQ",
          "Zm9v\u00e9YmFy",
          "\u00ff\u0100",
          "\ufeffbom",
        ];
        for (const encoding of encodings) {
          for (const text of texts) {
            const name = `${encoding} ${JSON.stringify(text)}`;
            // Two answers differ on input nothing gives them (see globals.ts): base64 text with characters past
            // U+00FF, and the length of base64 text, which Node estimates. The code measures only UTF-8.
            if (!encoding?.startsWith("base64")) {
              assert.equal(WebBuffer.byteLength(text, encoding), Buffer.byteLength(text, encoding), `length ${name}`);
            } else if (/[^\u0000-\u00ff]/u.test(text)) continue;
            assert.equal(hex(WebBuffer.from(text, encoding)), hex(Buffer.from(text, encoding)), `from ${name}`);
          }
        }
        const byteLists = [
          [],
          [0],
          [255, 254, 253],
          [...Array(256).keys()],
          [0xc3],
          [0xe2, 0x82],
          [0xe2, 0x82, 0x41],
          [0xed, 0xa0, 0x80],
          [0xf0, 0x9f, 0x94, 0x91],
          [0xf0, 0x9f, 0x94],
          [0xef, 0xbb, 0xbf, 0x41],
          [0xc0, 0x80],
          [0xf4, 0x90, 0x80, 0x80],
          [0x41, 0x42, 0x43, 0x44, 0x45],
        ];
        for (const encoding of encodings) {
          for (const bytes of byteLists) {
            assert.equal(
              WebBuffer.from(bytes).toString(encoding),
              Buffer.from(bytes).toString(encoding),
              `${encoding} ${JSON.stringify(bytes).slice(0, 30)}`,
            );
          }
        }
        const euro = [0x41, 0xe2, 0x82, 0xac, 0x42, 0xf0, 0x9f, 0x94, 0x91, 0x43];
        for (const start of [undefined, -1, 0, 2, 4.7, 10, 11]) {
          for (const end of [undefined, -1, 0, 3, 5, 9, 100]) {
            assert.equal(
              WebBuffer.from(euro).toString("utf8", start, end),
              Buffer.from(euro).toString("utf8", start, end),
              `${start} ${end}`,
            );
          }
        }
        for (const encoding of ["base64url", "BASE64URL", "hex", "utf-8", "latin1", "binary", "nope"]) {
          assert.equal(WebBuffer.isEncoding(encoding), Buffer.isEncoding(encoding), encoding);
        }
        const joined = WebBuffer.concat([WebBuffer.from("ab"), new Uint8Array([99])]);
        assert.equal(joined.toString(), "abc");
        assert.equal(WebBuffer.alloc(3).length, 3);
        assert.equal(WebBuffer.isBuffer(joined), true);
      },
    },
    {
      name: "the timers give Node's handles: methods, numbers, clearing, refresh, this, arguments and refused callbacks",
      run: async () => {
        const node = { setTimeout, setInterval, clearTimeout, clearInterval, setImmediate, queueMicrotask };
        const [onNode, onPhone] = await Promise.all([timerFacts(node as never), timerFacts(globals as never)]);
        assert.deepEqual(onPhone, onNode);
        assert.equal(onNode["runs of a timeout refreshed after it ran"], 2);
        assert.deepEqual(onNode["order once refreshed"], ["a 110 ms timeout", "a 100 ms timeout refreshed at 20 ms"]);
      },
    },
    {
      name: "the globals: process reports a phone, and setImmediate runs its callback later with its arguments",
      run: async () => {
        assert.equal(webProcess.platform, "android");
        assert.equal(webProcess.cwd(), "/");
        assert.equal(
          webProcess.once("exit", () => undefined),
          webProcess,
        );
        assert.equal(webProcess.emitWarning("ignored"), undefined);
        assert.ok(webProcess.uptime() >= 0 && webProcess.uptime() < 600);
        assert.deepEqual(Object.keys(webProcess.env), []);
        const order: string[] = [];
        const args = await new Promise<unknown[]>((resolve) => {
          webSetImmediate(
            (...given: unknown[]) => {
              order.push("callback");
              resolve(given);
            },
            1,
            "two",
          );
          order.push("caller");
        });
        assert.deepEqual(order, ["caller", "callback"]);
        assert.deepEqual(args, [1, "two"]);
      },
    },
    {
      name: "setImmediate runs as Node's: in order, one a task after the task's microtasks, cleared, and starving no timer",
      run: async () => {
        type Set = (callback: () => void) => unknown;
        type Clear = (immediate: unknown) => void;
        /** The same script on Node's immediates and on the stand-in's. */
        const immediateFacts = async (set: Set, clear: Clear) => {
          const order: string[] = [];
          await new Promise<void>((resolve) => {
            set(() => {
              order.push("a");
              queueMicrotask(() => order.push("a's microtask"));
              set(() => {
                order.push("e, set by a");
                resolve();
              });
              clear(cleared);
            });
            set(() => order.push("b"));
            const cleared = set(() => order.push("c, cleared by a"));
            clear(set(() => order.push("d, cleared at once")));
            for (const nothing of [undefined, null, {}, 1]) clear(nothing);
            queueMicrotask(() => order.push("the setting task's microtask"));
          });
          // A timer due 20 ms into a chain of 10,000 immediates, each of which sets the next and works 50 µs. Node hands
          // a port up to 1,000 messages a turn, 50 ms of them, as a WebKit worker hands every message waiting before
          // a timer: the timer runs on time only if the immediates wait for it. On time is counted in immediates that
          // ran after it was due, which a busy machine does not raise: 50 µs each, so 80 in 4 ms.
          let ran = 0;
          let dueAt = -1;
          let timerAt = -1;
          let late = Infinity;
          const began = performance.now();
          const due = began + 20;
          const timer = setTimeout(() => {
            timerAt = ran;
            late = performance.now() - due;
          }, 20);
          await new Promise<void>((resolve) => {
            const step = () => {
              if (dueAt < 0 && performance.now() >= due) dueAt = ran;
              ran += 1;
              const until = performance.now() + 0.05;
              while (performance.now() < until);
              if (ran < 10_000) set(step);
              else resolve();
            };
            set(step);
          });
          const chainMs = performance.now() - began;
          clearTimeout(timer);
          const pastDue = timerAt - dueAt;
          return { order, timerFired: timerAt > 0 && timerAt < 10_000, timerAt, pastDue, late, chainMs };
        };
        const onNode = await immediateFacts(setImmediate, clearImmediate as Clear);
        const onPhone = await immediateFacts(webSetImmediate as Set, webClearImmediate as Clear);
        for (const [side, facts] of [
          ["Node", onNode],
          ["the phone's", onPhone],
        ] as const) {
          console.log(
            `${side} immediates: a timer due 20 ms into the chain ran ${facts.late.toFixed(1)} ms late, after ` +
              `${facts.timerAt} of 10,000 and ${facts.pastDue} past its time; the chain took ` +
              `${Math.round(facts.chainMs)} ms`,
          );
        }
        assert.deepEqual(onPhone.order, onNode.order);
        assert.deepEqual(onPhone.order, ["the setting task's microtask", "a", "a's microtask", "b", "e, set by a"]);
        assert.equal(onPhone.timerFired, true, "the timer ran during the chain, not after it");
        // Without the wait for the timers, Node's port runs the first 1,000 before the timer: some 600 past its time.
        assert.ok(
          onPhone.pastDue < 250,
          `and on time: ${onPhone.pastDue} immediates ran past its time, ${onPhone.late.toFixed(1)} ms ` +
            `(Node's ${onNode.pastDue}, ${onNode.late.toFixed(1)} ms)`,
        );
        // A timeout of 0 waits 1 ms on Node and 4 ms in a browser once nested: 10 s or 40 s for the chain.
        assert.ok(onPhone.chainMs < 8000, `the chain took ${Math.round(onPhone.chainMs)} ms, with no pause per step`);
      },
    },
    {
      name: "an unreferenced immediate lets Node end as Node's own does, and referenced ones still run to the end",
      run: async () => {
        // In plain Node processes: tsx's own process keeps the event loop alive a while.
        const root = nodeUrl.fileURLToPath(new URL("../../../", import.meta.url));
        const standIn = resolve(store.dir, "globals.mjs");
        await build({
          entryPoints: [resolve(root, "packages/server/src/platform-web/node/globals.ts")],
          bundle: true,
          format: "esm",
          platform: "node",
          outfile: standIn,
          logLevel: "silent",
        });
        let scripts = 0;
        /** What a process that runs `body` prints, on Node's immediates or the stand-in's, and whether it ended. */
        const run = (body: string, onPhone: boolean) => {
          const script = resolve(store.dir, `immediates-${(scripts += 1)}.mjs`);
          const imported = onPhone
            ? `import { setImmediate } from ${JSON.stringify(nodeUrl.pathToFileURL(standIn).href)};\n`
            : "";
          writeFileSync(script, `${imported}${body}\n`);
          const ran = spawnSync(process.execPath, [script], { encoding: "utf8", timeout: 10_000, windowsHide: true });
          return { printed: ran.stdout.trim(), ended: ran.status === 0 && ran.signal === null, error: ran.stderr };
        };
        const bodies = {
          "an unreferenced immediate": `setImmediate(() => console.log("it ran")).unref();`,
          "an unreferenced immediate that sets another": `
            let ran = 0;
            const again = () => { ran += 1; setImmediate(again).unref(); };
            again();
            process.on("exit", () => console.log(ran));`,
          // 2,000 referenced immediates of 50 µs each wait for the timers' turn more than once on the way.
          "a chain of referenced immediates, an unreferenced one beside it": `
            let ran = 0;
            const step = () => {
              ran += 1;
              const until = performance.now() + 0.05;
              while (performance.now() < until);
              if (ran < 2000) setImmediate(step);
            };
            setImmediate(step);
            setImmediate(() => console.log("the unreferenced one ran")).unref();
            process.on("exit", () => console.log(ran));`,
        };
        for (const [what, body] of Object.entries(bodies)) {
          const onNode = run(body, false);
          const onPhone = run(body, true);
          assert.ok(onNode.ended, `${what} on Node: ${onNode.error}`);
          assert.ok(onPhone.ended, `${what}: the stand-in's process did not end: ${onPhone.error}`);
          assert.equal(onPhone.printed, onNode.printed, what);
        }
      },
    },
    {
      name: "the globals define Symbol.dispose where the web view has none, and an abort listener is removed by it",
      run: async () => {
        // Node's own Symbol.dispose cannot be deleted, so the phone build's abort listener is built through the switch
        // and run against a Symbol without one, as in iOS before 27.3 and Android WebView before 125.
        const realSymbol = Symbol;
        const withoutDispose = function Symbol(description?: string | number) {
          return realSymbol(description);
        } as unknown as { dispose?: symbol };
        for (const key of Reflect.ownKeys(realSymbol)) {
          if (["dispose", "asyncDispose", "length", "name", "prototype"].includes(key as string)) continue;
          Object.defineProperty(withoutDispose, key, Object.getOwnPropertyDescriptor(realSymbol, key)!);
        }
        const root = nodeUrl.fileURLToPath(new URL("../../../", import.meta.url));
        const { result } = await bundleWithSwitch(
          {
            stdin: {
              contents: 'export { addAbortListener } from "./packages/server/src/platform/abort-listener.ts";',
              resolveDir: root,
              sourcefile: "phone.ts",
              loader: "ts",
            },
            bundle: true,
            write: false,
            format: "esm",
            platform: "browser",
            logLevel: "silent",
          },
          { root, mode: "build" },
        );
        (globalThis as { __symbolWithoutDispose?: unknown }).__symbolWithoutDispose = withoutDispose;
        const text = `const Symbol = globalThis.__symbolWithoutDispose;\n${result.outputFiles[0]!.text}`;
        try {
          assert.equal(withoutDispose.dispose, undefined);
          const { addAbortListener } = (await import(
            `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`
          )) as typeof import("../../../packages/server/src/platform/abort-listener.ts");
          const dispose = withoutDispose.dispose;
          assert.equal(typeof dispose, "symbol", "loading the bundle defined it");
          assert.notEqual(dispose, realSymbol.dispose);
          const controller = new AbortController();
          const calls = { removed: 0, kept: 0 };
          const removed = addAbortListener(controller.signal, () => (calls.removed += 1));
          addAbortListener(controller.signal, () => (calls.kept += 1));
          assert.deepEqual(Object.getOwnPropertySymbols(removed), [dispose]);
          // As generative-audio.service.ts and capability-mari-actions.service.ts call it.
          (removed as unknown as Record<symbol, () => void>)[dispose!]!();
          controller.abort();
          await new Promise((resolve) => setImmediate(resolve));
          assert.deepEqual(calls, { removed: 0, kept: 1 });
        } finally {
          delete (globalThis as { __symbolWithoutDispose?: unknown }).__symbolWithoutDispose;
        }
      },
    },
  ]);
} finally {
  await store.remove();
}
