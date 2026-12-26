// The phone build's web versions of the platform modules that give real answers (#11270): the server's settings
// (platform/env.ts, handed over by the app through platform-web/host-settings.ts), the facts about the machine
// (host.ts, host-machine.ts, terminal.ts), regexes under a time limit (regex-vm.ts), DEFLATE (zlib.ts) and the
// constant-time compare (safe-compare.ts). The callers are built through the phone build's switch and run here beside
// the same files run by Node: config/runtime-config.ts, the ZIP reader and writer, the PNG card reader, utils/crc32.ts,
// utils/security.ts, the logger and services/lorebook/regex-timeout.ts.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import * as net from "node:net";
import { tmpdir } from "node:os";
import { join, posix, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as nodeZlib from "node:zlib";
import { bundleWithSwitch } from "../../web-core-switch.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { readSettings, type Reading } from "../fixtures/runtime-settings-readings.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const checkout = resolve(root);
const dir = mkdtempSync(join(tmpdir(), "web-core-host-facts-"));
// This process's own server modules read their settings from here, never from the checkout's .env.
process.env.MARINARA_ENV_FILE = join(dir, "this-process.env");
process.env.DATA_DIR = join(dir, "data");
process.env.LOG_LEVEL = "silent";

const SERVER_SRC = "../../../packages/server/src/";
const computer = {
  env: await import(`${SERVER_SRC}platform/env.js`),
  host: await import(`${SERVER_SRC}platform/host.js`),
  regexVm: await import(`${SERVER_SRC}platform/regex-vm.js`),
  regexTimeout: await import(`${SERVER_SRC}services/lorebook/regex-timeout.js`),
  safeCompare: await import(`${SERVER_SRC}platform/safe-compare.js`),
  zipReader: await import(`${SERVER_SRC}lib/zip-reader.js`),
  zipWriter: await import(`${SERVER_SRC}lib/zip-writer.js`),
};
const hostSettings = await import(`${SERVER_SRC}platform-web/host-settings.js`);

type Plugin = { name: string; setup: (build: never) => void };

/** A module the build imports first, which hands the phone's settings over as the app does before it loads the core. */
function handOver(settings: Record<string, string>): Plugin {
  return {
    name: "host-hand-over",
    setup(build: {
      onResolve: (options: object, run: () => object) => void;
      onLoad: (options: object, run: () => object) => void;
    }) {
      build.onResolve({ filter: /^host-hand-over$/ }, () => ({ path: "host-hand-over", namespace: "host-hand-over" }));
      build.onLoad({ filter: /.*/, namespace: "host-hand-over" }, () => ({
        contents:
          'import { provideHostSettings } from "./packages/server/src/platform-web/host-settings.ts";\n' +
          `provideHostSettings(${JSON.stringify(settings)});\n`,
        resolveDir: root,
        loader: "js",
      }));
    },
  };
}

/**
 * `files` (paths under packages/server/src) built for a phone: through the switch, with the stand-ins and the globals,
 * and with `settings` handed over first, or nothing handed over when it is null. The platform modules without a web
 * version stay Node's: the bundle imports them from their files.
 */
async function buildForPhone(settings: Record<string, string> | null, files: Record<string, string>) {
  const entry = [
    ...(settings ? ['import "host-hand-over";'] : []),
    ...Object.entries(files).map(([name, file]) => `export * as ${name} from "./packages/server/src/${file}";`),
  ];
  const { result } = await bundleWithSwitch(
    {
      stdin: { contents: entry.join("\n"), resolveDir: root, sourcefile: "phone.ts", loader: "ts" },
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      logLevel: "silent",
      plugins: settings ? [handOver(settings)] : [],
    },
    { root, mode: "probe" },
  );
  const text = result.outputFiles[0]!.text.replace(/"platform:([^"]+)"/gu, (_whole, module: string) =>
    JSON.stringify(pathToFileURL(posix.join(root.split("\\").join("/"), module)).href),
  );
  return import(`data:text/javascript;base64,${Buffer.from(text).toString("base64")}`);
}

/** A computer path inside the checkout, written from the checkout's root as the phone writes it ("/" is the root). */
function fromCheckout(value: unknown): unknown {
  if (typeof value === "string") {
    if (value === checkout) return "/";
    return value.startsWith(checkout + sep)
      ? `/${value
          .slice(checkout.length + 1)
          .split(sep)
          .join("/")}`
      : value;
  }
  if (Array.isArray(value)) return value.map(fromCheckout);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, fromCheckout(entry)]));
  }
  return value;
}

const serverRequire = createRequire(join(root, "packages/server/package.json"));
const tsx = ["--import", pathToFileURL(serverRequire.resolve("tsx/esm")).href];
const source = (file: string) => JSON.stringify(pathToFileURL(join(root, "packages/server/src", file)).href);
const readingsChild = join(dir, "read-settings.mts");
writeFileSync(
  readingsChild,
  `import * as config from ${source("config/runtime-config.ts")};
import * as env from ${source("platform/env.ts")};
import { readSettings } from ${JSON.stringify(pathToFileURL(join(root, "scripts/regressions/fixtures/runtime-settings-readings.ts")).href)};
// The phone build's process reports android, as Termux's Node does, so the computer's settings are read as Termux reads them.
Object.defineProperty(process, "platform", { value: "android" });
console.log("READINGS " + JSON.stringify(readSettings({ config, env })));
`,
  "utf8",
);

/**
 * The settings a computer's server reads with only `settings` in its environment, in its own process: no .env beyond
 * an empty one in the test's folder (MARINARA_ENV_FILE), and the few variables Windows needs to start Node.
 */
function readOnComputer(label: string, settings: Record<string, string>): Record<string, Reading> {
  const env: NodeJS.ProcessEnv = { ...settings, MARINARA_ENV_FILE: join(dir, `${label}.env`) };
  for (const name of ["SystemRoot", "SYSTEMROOT", "TEMP", "TMP", "TMPDIR"]) {
    if (process.env[name] !== undefined) env[name] = process.env[name];
  }
  const run = spawnSync(process.execPath, [...tsx, readingsChild], {
    cwd: root,
    env,
    encoding: "utf8",
    timeout: 120_000,
    windowsHide: true,
  });
  const line = run.stdout.split(/\r?\n/u).find((output) => output.startsWith("READINGS "));
  assert.ok(line, `the computer's side printed no readings:\n${run.stderr}`);
  return fromCheckout(JSON.parse(line.slice("READINGS ".length))) as Record<string, Reading>;
}

const readOnPhone = (phone: { config: Record<string, unknown>; env: Record<string, unknown> }) =>
  JSON.parse(JSON.stringify(readSettings({ config: phone.config, env: phone.env }))) as Record<string, Reading>;

/** Settings that are not the defaults, for the readers a phone uses and for those only a computer's server uses. */
const HANDED_OVER = {
  PORT: "9000",
  HOST: "0.0.0.0",
  LOG_LEVEL: "silent",
  DATA_DIR: "custom-data",
  FILE_STORAGE_DIR: "/srv/marinara-files",
  CHAT_GENERATION_TIMEOUT_MS: "600000",
  IMAGE_GEN_TIMEOUT_MS: "120000",
  MARINARA_MAX_RESIDENT_CHATS: "4",
  PROVIDER_LOCAL_URLS_ENABLED: "false",
  CORS_ORIGINS: "https://a.example, https://b.example",
  ADMIN_SECRET: "a-long-admin-secret-for-tests",
  IP_ALLOWLIST: "192.168.1.0/24,10.0.0.5",
  TRUSTED_AUTH_PROXY: "127.0.0.1",
  MULTIPLAYER_ENABLED: "true",
  UPDATES_APPLY_ENABLED: "true",
  UPDATES_APPLY_DISABLED: "true",
  MARINARA_TEST_INTERVAL_MS: "5000",
  MARINARA_TEST_NUMBER: "2.5",
  SSL_CERT: "certs/server.crt",
  SSL_KEY: "certs/server.key",
};
/** A phone's app holds no source of the Engine that could be changed there; a checkout is its own source. */
const NO_SOURCE = "getEngineSourceRoot";
/** What only a computer's server can use, which a phone answers as a computer without it does. */
const NO_TLS = ["getTlsFilePaths", "loadTlsOptions", "loadMultiplayerTlsOptions"];
// NODE_ENV is not in the table: esbuild writes process.env.NODE_ENV into a browser build as a constant ("development"
// unless it minifies), so the phone build decides it, not the host. Both sides read "development" here.

/** Where a reading of the phone's settings differs from the computer's by design, and what the phone answers. */
function phoneOnly(phone: Record<string, Reading>, computerReadings: Record<string, Reading>, names: string[]) {
  const expected = { ...computerReadings };
  for (const name of names) {
    for (const module of ["config", "env"]) {
      const key = `${module}.${name}`;
      if (key in expected) expected[key] = phone[key]!;
    }
  }
  return expected;
}

const bytesOf = (seed: number, length: number) => {
  const bytes = Buffer.alloc(length);
  let state = seed;
  for (let index = 0; index < length; index += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    bytes[index] = state & 0xff;
  }
  return bytes;
};
/** Bytes as a Node Buffer: the phone build's Buffer is the stand-in's own class. */
const bytes = (data: Uint8Array) => Buffer.from(data.buffer, data.byteOffset, data.byteLength);
const same = (data: Uint8Array | null | undefined, expected: Buffer) => data != null && bytes(data).equals(expected);

const INPUTS: Record<string, Buffer> = {
  empty: Buffer.alloc(0),
  small: Buffer.from("Mira counted her arrows. ключ 🔑", "utf8"),
  large: Buffer.from("The dragon circled the tower while Mira counted her arrows.\n".repeat(40_000), "utf8"),
  incompressible: bytesOf(0x2545f491, 300_000),
};

/** What a call gives: its value, or the class, code and message of what it throws. */
function outcome(run: () => unknown) {
  try {
    const value = run();
    // An array from Node's vm comes from another realm: compare its items.
    return {
      value:
        value instanceof Uint8Array
          ? `bytes ${bytes(value).toString("hex")}`
          : Array.isArray(value)
            ? [...value]
            : value,
    };
  } catch (error) {
    const { name, code, message } = error as { name: string; code?: string; message: string };
    return { threw: name, code, message };
  }
}

/** Calls of the regex module with ordinary patterns: flags, lastIndex, global and sticky matches, Unicode, groups. */
const ORDINARY_REGEX: Array<{ call: "test" | "replace" | "matchingIndexes"; regex: RegExp; text: string | string[] }> =
  [
    { call: "test", regex: /dragon/i, text: "The Dragon" },
    { call: "test", regex: /^dragon$/m, text: "a\ndragon\nb" },
    { call: "test", regex: /^dragon$/, text: "a\ndragon\nb" },
    { call: "test", regex: /a.c/s, text: "a\nc" },
    { call: "test", regex: /a.c/, text: "a\nc" },
    { call: "test", regex: /\bwyrm\b/, text: "wyrms" },
    { call: "test", regex: /(?<name>\w+)@\k<name>/, text: "bob@bob" },
    { call: "test", regex: /(?<=\$)\d+/, text: "cost $42" },
    { call: "test", regex: /(?<!\$)\b\d+/, text: "cost $42" },
    { call: "test", regex: /\p{Lu}\p{Ll}+/u, text: "élan Émile" },
    { call: "test", regex: /^.$/u, text: "😀" },
    { call: "test", regex: /^.$/, text: "😀" },
    { call: "test", regex: /[\p{Emoji}--\p{ASCII}]/v, text: "a😀" },
    { call: "test", regex: /\u017f/iu, text: "S" },
    { call: "test", regex: /\u017f/i, text: "S" },
    { call: "test", regex: /a/y, text: "ba" },
    { call: "test", regex: /a/d, text: "ba" },
    { call: "test", regex: Object.assign(/a/g, { lastIndex: 5 }), text: "a" },
    { call: "test", regex: /(a+)+b/, text: "aaab" },
    { call: "test", regex: /😀x/u, text: "😀😀x" },
    { call: "test", regex: /(a?)*?b/, text: "aac" },
    { call: "test", regex: /^(?:a|())*$/, text: "aaa" },
    { call: "test", regex: /^(a?){25}a{25}$/, text: "a".repeat(25) },
    { call: "replace", regex: /\s+$/g, text: "text   " },
    { call: "replace", regex: /\*([^*]+)\*/g, text: "*one* and *two*" },
    { call: "replace", regex: /\*([^*]+)\*/, text: "*one* and *two*" },
    { call: "replace", regex: /(?:)/gu, text: "a😀b" },
    { call: "replace", regex: /x*/g, text: "abc" },
    { call: "replace", regex: /(?:x?)*/g, text: "xxyx" },
    { call: "replace", regex: /\b/g, text: "ab cd" },
    { call: "replace", regex: /^/gm, text: "a\nb" },
    { call: "replace", regex: /a/y, text: "aab" },
    { call: "replace", regex: /a/gy, text: "aaba" },
    { call: "replace", regex: /[😀]/gu, text: "😀x😀" },
    { call: "replace", regex: /(?<word>\w+) \k<word>/g, text: "the the cat cat dog" },
    { call: "replace", regex: /\d{2,}?/g, text: "12345" },
    { call: "replace", regex: /(?:ab|a)+?c/gi, text: "ABABAC abc" },
    { call: "matchingIndexes", regex: /a/g, text: ["a", "a", "ba", "b"] },
    { call: "matchingIndexes", regex: /a/, text: ["a", "b", "ca"] },
    { call: "matchingIndexes", regex: /^a/my, text: ["a", "ba", "b\na"] },
    { call: "matchingIndexes", regex: /é/iu, text: ["É", "e", "è"] },
  ];

/** Where script tools are off, a phone names its switch, and a computer its .env (#11646). */
function assertScriptsOff(onPhone: Record<string, Reading>, onComputer: Record<string, Reading>) {
  const scriptsOff = "config.customToolScriptsOffMessage";
  assert.deepEqual(onComputer[scriptsOff], { value: "Set it in your .env." });
  assert.match(JSON.stringify(onPhone[scriptsOff]), /Turn on Run custom script tools in Settings, under Advanced/u);
  assert.doesNotMatch(JSON.stringify(onPhone[scriptsOff]), /\.env|CUSTOM_TOOL_SCRIPT_ENABLED/u);
}

/** A pattern that backtracks without end on this text: 2^25 ways to split the run of a's, each failing at the "!". */
const CATASTROPHIC = { regex: /(a+)+$/, text: `${"a".repeat(25)}!` };
const TIMEOUT_MS = 50;
/** How long past its limit a timed-out call may run: the clock is read every few thousand steps. */
const LATE_MS = 250;

try {
  const empty = await buildForPhone({}, { config: "config/runtime-config.ts", env: "platform/env.ts" });
  const phone = await buildForPhone(HANDED_OVER, {
    config: "config/runtime-config.ts",
    env: "platform/env.ts",
    hostSettings: "platform-web/host-settings.ts",
    host: "platform/host.ts",
    hostMachine: "platform/host-machine.ts",
    terminal: "platform/terminal.ts",
    logger: "lib/logger.ts",
    zlib: "platform/zlib.ts",
    crc32: "utils/crc32.ts",
    zipReader: "lib/zip-reader.ts",
    zipWriter: "lib/zip-writer.ts",
    png: "utils/png-chunks.ts",
    routerBytes: "host-router/bytes.ts",
    security: "utils/security.ts",
    regexVm: "platform/regex-vm.ts",
    regexTimeout: "services/lorebook/regex-timeout.ts",
  });

  await runNamedCases([
    {
      name: "settings: with nothing handed over, every reader answers what Node reads from an empty environment",
      run() {
        const onPhone = readOnPhone(empty);
        const onComputer = readOnComputer("empty", {});
        // The test points Node at an empty .env of its own; with no MARINARA_ENV_FILE it reads <checkout>/.env.
        assert.equal((onPhone["env.getEnvFilePath"] as { value: string }).value, "/.env");
        const byDesign = ["getEnvFilePath", "customToolScriptsOffMessage", NO_SOURCE];
        assert.deepEqual(onPhone, phoneOnly(onPhone, onComputer, byDesign));
        assertScriptsOff(onPhone, onComputer);
        assert.equal(empty.env[NO_SOURCE](), null);
        assert.deepEqual(Object.keys(onPhone).sort(), Object.keys(onComputer).sort());
      },
    },
    {
      name: "settings: what the host hands over is what every reader answers, as Node answers it from its environment",
      run() {
        const onPhone = readOnPhone(phone);
        const onComputer = readOnComputer("handed-over", HANDED_OVER);
        // With TLS files a computer serves https; the phone serves nothing, so it says http.
        const byDesign = ["getEnvFilePath", "getServerProtocol", "customToolScriptsOffMessage", NO_SOURCE, ...NO_TLS];
        assert.deepEqual(onPhone, phoneOnly(onPhone, onComputer, byDesign));
        assertScriptsOff(onPhone, onComputer);
        assert.equal(phone.env[NO_SOURCE](), null);
        assert.equal(phone.config.getPort(), 9000);
        assert.equal(phone.config.getHost(), "0.0.0.0");
        assert.equal(phone.config.getDataDir(), "/packages/server/custom-data");
        assert.equal(phone.config.getChatGenerationTimeoutMs(), 600_000);
        assert.equal(phone.config.multiplayerAvailable, true);
        assert.equal(phone.config.isUpdatesApplyHardDisabled(), true);
        // TLS files are a computer's: a phone listens on no port, so it has none whatever it is handed.
        for (const name of NO_TLS) assert.equal(phone.env[name](), null, name);
        assert.ok((onComputer["env.getTlsFilePaths"] as { value: unknown }).value);
      },
    },
    {
      name: "settings: the core loaded before the hand-over throws, and the hand-over happens once, as text",
      async run() {
        await assert.rejects(
          buildForPhone(null, { config: "config/runtime-config.ts" }),
          /loaded before the phone host handed over its settings/u,
        );
        assert.throws(() => phone.hostSettings.provideHostSettings({}), /already handed over/u);
        assert.throws(() => hostSettings.readHostSettings(), /loaded before the phone host handed over/u);
        assert.throws(() => hostSettings.provideHostSettings({ PORT: 9000 }), TypeError);
        assert.throws(() => hostSettings.provideHostSettings(null), TypeError);
        const given = { PORT: "9000" };
        hostSettings.provideHostSettings(given);
        given.PORT = "1";
        assert.deepEqual(hostSettings.readHostSettings(), { PORT: "9000" });
        assert.ok(Object.isFrozen(hostSettings.readHostSettings()));
      },
    },
    {
      // What a save keeps is checked on the whole core, with files (web-core-file-features.regression.ts).
      name: "settings: saving request timeouts refuses the input Node refuses",
      async run() {
        const invalid = { ...phone.config.getRequestTimeoutSettings(), chat: 5 };
        assert.equal(outcome(() => computer.env.saveRequestTimeoutSettings(invalid)).threw, "ZodError");
        await assert.rejects(async () => phone.config.saveRequestTimeoutSettings(invalid), { name: "ZodError" });
      },
    },
    {
      name: "host facts: every capability that needs a computer is off",
      run() {
        const capabilities = phone.host.getHostCapabilities();
        assert.deepEqual(Object.keys(capabilities).sort(), Object.keys(computer.host.getHostCapabilities()).sort());
        for (const [name, on] of Object.entries(capabilities)) assert.equal(on, false, name);
      },
    },
    {
      name: "host facts: no network name, interfaces, routes or terminal, and Node's address check",
      run() {
        assert.equal(phone.hostMachine.hostName(), "localhost");
        assert.equal(phone.hostMachine.homeDirectory(), "/");
        assert.equal(typeof phone.hostMachine.describeServerOs(), "string");
        assert.deepEqual(phone.hostMachine.listNetworkInterfaces(), {});
        assert.equal(outcome(() => phone.hostMachine.readRouteTable()).code, "ENOENT");
        assert.equal(outcome(() => phone.hostMachine.readInterfaceIndexField("wlan0", "ifindex")).code, "ENOENT");
        const addresses = [
          ...["127.0.0.1", "0.0.0.0", "255.255.255.255", "256.1.1.1", "1.2.3", "01.2.3.4", "1.2.3.4 ", "1.2.3.04"],
          ...["::", "::1", "fe80::1%eth0", "fe80::1%", "2001:db8::8a2e:370:7334", "::ffff:192.168.1.1", "1::2::3"],
          ...["1:2:3:4:5:6:7:8", "1:2:3:4:5:6:7:8:9", "1:2:3:4:5:6:1.2.3.4", "[::1]", "localhost", "", "a.b.c.d"],
          ...["100.64.0.1", "::ffff:1.2.3.4%1", "12345::", "g::1", "1:2:3:4:5:6:7::", "::1.2.3.4", "fe80::%25"],
        ];
        for (const address of addresses) assert.equal(phone.hostMachine.isIP(address), net.isIP(address), address);
        assert.equal(phone.terminal.isStdoutTerminal(), false);
        assert.equal(phone.terminal.probeStdoutWrite(), undefined);
      },
    },
    {
      name: "zlib: what either side deflates, the other inflates, for empty, small, large and incompressible input",
      run() {
        for (const [name, input] of Object.entries(INPUTS)) {
          const limit = Math.max(1, input.length);
          const phoneRaw = phone.zlib.deflateRawSync(input);
          assert.ok(nodeZlib.inflateRawSync(phoneRaw).equals(input), `${name}: Node inflates the phone's`);
          assert.ok(same(phone.zlib.inflateRawSync(phoneRaw, limit), input), `${name}: the phone inflates its own`);
          for (const level of [0, 1, 6, 9]) {
            const nodeRaw = nodeZlib.deflateRawSync(input, { level });
            assert.ok(same(phone.zlib.inflateRawSync(nodeRaw, limit), input), `${name}: raw at level ${level}`);
            const nodeWrapped = nodeZlib.deflateSync(input, { level });
            assert.ok(same(phone.zlib.inflateZlibSync(nodeWrapped, limit), input), `${name}: zlib at level ${level}`);
          }
          assert.equal(phone.crc32.crc32Buffer(input), nodeZlib.crc32(input), `${name}: CRC-32`);
        }
        assert.equal(phone.zlib.nativeCrc32, undefined);
      },
    },
    {
      name: "zlib: the output limit, damaged and cut-off data fail as Node's do",
      run() {
        const large = INPUTS.large!;
        const raw = nodeZlib.deflateRawSync(large);
        const wrapped = nodeZlib.deflateSync(large);
        const small = nodeZlib.deflateRawSync(INPUTS.small!);
        const damaged = Buffer.from(wrapped);
        damaged.writeUInt32BE((damaged.readUInt32BE(damaged.length - 4) + 1) >>> 0, damaged.length - 4);
        const calls: Array<[string, Buffer, number]> = [
          ["inflateRawSync", raw, large.length - 1],
          ["inflateZlibSync", wrapped, large.length - 1],
          ["inflateRawSync", raw.subarray(0, raw.length >> 1), large.length],
          ["inflateZlibSync", wrapped.subarray(0, wrapped.length >> 1), large.length],
          ["inflateRawSync", Buffer.alloc(0), 10],
          ["inflateZlibSync", Buffer.alloc(0), 10],
          ["inflateZlibSync", damaged, large.length],
          ["inflateZlibSync", raw, large.length],
          ["inflateZlibSync", Buffer.from([0x78, 0xbb, 0, 0, 0, 0, 0, 0]), 10],
          ["inflateRawSync", raw, 0],
          ["inflateZlibSync", wrapped, 1.5],
          ["inflateRawSync", small, Number.NaN],
          ["inflateRawSync", small, Number.POSITIVE_INFINITY],
          ["inflateRawSync", small, 2 ** 53],
          ["inflateRawSync", small, -0],
        ];
        const nodeCalls = { inflateRawSync: nodeZlib.inflateRawSync, inflateZlibSync: nodeZlib.inflateSync };
        for (const [name, data, maxOutputLength] of calls) {
          const expected = outcome(() => nodeCalls[name as keyof typeof nodeCalls](data, { maxOutputLength }));
          const actual = outcome(() => phone.zlib[name](data, maxOutputLength));
          const label = `${name} ${data.length} ${maxOutputLength}`;
          // Damaged data fails with zlib's words on a computer and fflate's on a phone.
          if (expected.code === "Z_DATA_ERROR") assert.equal(actual.code, expected.code, label);
          else assert.deepEqual(actual, expected, label);
        }
        // Damaged DEFLATE data fails on both, with zlib's words or fflate's.
        const broken = Buffer.from(raw);
        broken[0] = 0xff;
        assert.equal(outcome(() => nodeZlib.inflateRawSync(broken)).code, "Z_DATA_ERROR");
        assert.equal(outcome(() => phone.zlib.inflateRawSync(broken, large.length)).code, "Z_DATA_ERROR");
      },
    },
    {
      name: "zlib callers: a ZIP written on either side opens on the other, and a card's compressed PNG text reads",
      run() {
        const write = (zip: { addFile(path: string, data: Buffer): void; toBuffer(): Buffer }) => {
          for (const [name, input] of Object.entries(INPUTS)) zip.addFile(`files/${name}.bin`, input);
          return zip.toBuffer();
        };
        const archives = [
          [new phone.zipWriter.MemoryZip(), computer.zipReader],
          [new computer.zipWriter.MemoryZip(), phone.zipReader],
        ] as const;
        for (const [zip, reader] of archives) {
          const archive = reader.openZipArchive(write(zip));
          for (const [name, input] of Object.entries(INPUTS)) {
            const entry = archive.getEntry(`files/${name}.bin`);
            assert.ok(same(entry?.read(input.length), input), name);
          }
        }
        const card = { spec: "chara_card_v2", data: { name: "Mira", description: "ключ 🔑".repeat(500) } };
        const body = Buffer.concat([
          Buffer.from("chara\0\0", "latin1"),
          nodeZlib.deflateSync(Buffer.from(Buffer.from(JSON.stringify(card)).toString("base64"))),
        ]);
        const chunk = Buffer.alloc(12 + body.length);
        chunk.writeUInt32BE(body.length, 0);
        chunk.write("zTXt", 4, "latin1");
        body.copy(chunk, 8);
        chunk.writeUInt32BE(nodeZlib.crc32(chunk.subarray(4, 8 + body.length)), 8 + body.length);
        const png = phone.png.createMinimalPng() as Buffer;
        const withCard = Buffer.concat([png.subarray(0, png.length - 12), chunk, png.subarray(png.length - 12)]);
        assert.deepEqual(phone.png.extractCharaFromPng(withCard), card);

        // An upload's bytes come from the router. A web view has no Buffer of its own, so they must be the bundle's.
        const { Buffer: nodes } = globalThis;
        try {
          Reflect.deleteProperty(globalThis, "Buffer");
          const upload = phone.routerBytes.hostBytes(new Uint8Array(withCard)) as Buffer;
          assert.equal(upload.toString("latin1", 1, 4), "PNG");
          assert.deepEqual(phone.png.extractCharaFromPng(upload), card);
        } finally {
          globalThis.Buffer = nodes;
        }
      },
    },
    {
      name: "safe compare: the same answers as Node for equal, unequal and different-length text",
      run() {
        const pairs = [
          ["", ""],
          ["secret", "secret"],
          ["secret", "secreT"],
          ["secret", "secret!"],
          ["é", "e"],
          ["ab", "é"],
          ["🔑 key", "🔑 key"],
          ["\ud800", "\ufffd"],
          ["x".repeat(5000), "x".repeat(4999) + "y"],
        ];
        for (const [left, right] of pairs) {
          const expected = computer.safeCompare.safeCompareString(left, right);
          assert.equal(phone.security.safeCompareString(left, right), expected, `${left} / ${right}`);
          assert.equal(phone.security.safeCompareString(right, left), expected, `${right} / ${left}`);
        }
      },
    },
    {
      name: "regex: ordinary patterns give Node's matches, replacements and lastIndex steps",
      run() {
        for (const { call, regex, text } of ORDINARY_REGEX) {
          const label = `${call} ${String(regex)} ${JSON.stringify(text)}`;
          const expected = outcome(() => computer.regexVm.runRegexWithTimeout(call, regex, text, 1000));
          assert.deepEqual(
            outcome(() => phone.regexVm.runRegexWithTimeout(call, regex, text, 1000)),
            expected,
            label,
          );
          if (call === "test") {
            const answer = computer.regexTimeout.vmRegexExecutor(regex, text);
            assert.equal(phone.regexTimeout.vmRegexExecutor(regex, text), answer, label);
          } else if (call === "replace") {
            assert.equal(phone.regexTimeout.vmRegexReplaceGuard(regex, text), true, label);
          } else {
            const hits = computer.regexTimeout.matchingIndexesWithTimeout(regex, text, 1000);
            assert.deepEqual(phone.regexTimeout.matchingIndexesWithTimeout(regex, text, 1000), hits, label);
          }
        }
        for (const timeoutMs of [0, -1, 1.5, Number.NaN, 4_294_967_296, 5_000_000_000]) {
          const expected = outcome(() => computer.regexVm.runRegexWithTimeout("test", /a/, "a", timeoutMs));
          assert.deepEqual(
            outcome(() => phone.regexVm.runRegexWithTimeout("test", /a/, "a", timeoutMs)),
            expected,
          );
        }
      },
    },
    {
      name: "regex: a pattern that backtracks without end stops within its time limit, with Node's timeout error",
      run() {
        const { regex, text } = CATASTROPHIC;
        for (const call of ["test", "replace", "matchingIndexes"] as const) {
          const input = call === "matchingIndexes" ? ["a", text] : text;
          const expected = outcome(() => computer.regexVm.runRegexWithTimeout(call, regex, input, TIMEOUT_MS));
          assert.equal(expected.code, "ERR_SCRIPT_EXECUTION_TIMEOUT");
          const started = performance.now();
          const actual = outcome(() => phone.regexVm.runRegexWithTimeout(call, regex, input, TIMEOUT_MS));
          const took = performance.now() - started;
          assert.deepEqual(actual, expected, call);
          assert.ok(took >= TIMEOUT_MS - 1 && took < TIMEOUT_MS + LATE_MS, `${call} took ${took} ms`);
        }
        // The callers turn the timeout into "no match" and "skip this script", as on a computer.
        assert.equal(phone.regexTimeout.vmRegexExecutor(regex, text), false);
        assert.equal(phone.regexTimeout.vmRegexReplaceGuard(regex, text), false);
        assert.equal(computer.regexTimeout.vmRegexExecutor(regex, text), false);
      },
    },
    {
      name: "regex: one call proves many texts for a replacement, and stops at the one that backtracks without end",
      run() {
        for (const { call, regex, text } of ORDINARY_REGEX) {
          if (call !== "replace") continue;
          for (const { regexVm, regexTimeout } of [computer, phone]) {
            // A sticky pattern starts each text from its beginning, whatever it matched in the one before.
            const texts = [text as string, "", text as string];
            assert.equal(regexVm.countReplacedWithTimeout(regex, texts, 1000), 3, String(regex));
            assert.deepEqual(regexTimeout.regexReplaceFinishes(regex, texts), [true, true, true], String(regex));
          }
        }
        const { regex, text } = CATASTROPHIC;
        for (const [name, { regexVm, regexTimeout }] of Object.entries({ computer, phone })) {
          assert.equal(regexVm.countReplacedWithTimeout(regex, [], TIMEOUT_MS), 0, name);
          assert.equal(regexVm.countReplacedWithTimeout(regex, ["a", 7 as never, "a"], TIMEOUT_MS), 1, name);
          const started = performance.now();
          assert.equal(regexVm.countReplacedWithTimeout(regex, ["a", text, "a"], TIMEOUT_MS), 1, name);
          const took = performance.now() - started;
          assert.ok(took >= TIMEOUT_MS - 1 && took < TIMEOUT_MS + LATE_MS, `${name} took ${took} ms`);
          assert.deepEqual(regexTimeout.regexReplaceFinishes(regex, ["a", text, "aa"]), [true, false, true], name);
        }
      },
    },
  ]);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
