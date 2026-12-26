// Source mode of the desktop app (desktop/source-copy.mjs, #11632): a copy of the source is used only when every file of
// the download is the one in the app's list, nothing of a download lands outside its folder, pnpm runs only with the
// hash that the lockfile names, the build gets nothing of the person's, and a copy of another version is not started.
// A cancel counts until the build's last step, and what source mode tells the person of the running Engine is so. A copy
// that would save the data in another storage format than the app's is neither built nor started. What the Engine's
// server asks of the shell (desktop/source-requests.mjs) changes nothing without a press in the shell's own question,
// and Professor Mari's reason in it cannot pass for the app's words.
// regression-layout: source-path the app's storage check reads the version out of this file's text, so the real file
// is one of its cases.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createRequire } from "node:module";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { setImmediate as nextTurn, setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import {
  buildEnv,
  copiedVersions,
  copyPlaces,
  installAndBuild,
  listSource,
  makeDownloadFolder,
  otherStorageFormat,
  placeCopy,
  placePnpm,
  pnpmPin,
  readList,
  readRecord,
  SourceError,
  unpackSource,
  whyNotStarted,
  writeRecord,
} from "../../../desktop/source-copy.mjs";
import { createServerRequests, plainReason } from "../../../desktop/source-requests.mjs";
import { runNamedCases, waitFor } from "../fixtures/named-cases.ts";

const repositoryRoot = resolve(import.meta.dirname, "../../..");
const scratch = mkdtempSync(join(tmpdir(), "marinara-source-copy-"));
const version = "3.0.0";
const commit = "0123456789abcdef0123456789abcdef01234567";
const LONG = `packages/${"a-long-folder-name/".repeat(7)}file.ts`;

type Entry = { path: string; text?: string; type?: string; link?: string };

/** A tar archive as git writes it: a commit in a global header, and a path over 100 characters in a header of its own. */
function tar(entries: Entry[]) {
  const block = (path: string, bytes: Buffer, type: string, link = "") => {
    const header = Buffer.alloc(512);
    header.write(path.slice(0, 100), 0);
    header.write("000644 \0", 100);
    header.write(`${bytes.length.toString(8).padStart(11, "0")}\0`, 124);
    header.write("        ", 148);
    header.write(type, 156);
    header.write(link, 157);
    header.write("ustar\0" + "00", 257);
    header.write(
      `${header
        .reduce((sum, byte) => sum + byte, 0)
        .toString(8)
        .padStart(6, "0")}\0 `,
      148,
    );
    return Buffer.concat([header, bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512)]);
  };
  const record = (key: string, value: string) => {
    const rest = ` ${key}=${value}\n`;
    const length = [rest.length + 1, rest.length + 2, rest.length + 3].find((all) => `${all}${rest}`.length === all);
    return Buffer.from(`${length}${rest}`);
  };
  return Buffer.concat([
    block("pax_global_header", record("comment", commit), "g"),
    ...entries.flatMap(({ path, text = "", type = "0", link }) => [
      ...(path.length > 100 ? [block("long", record("path", path), "x")] : []),
      block(path, Buffer.from(text), type, link),
    ]),
    Buffer.alloc(1024),
  ]);
}

/** Read in pieces that fit no block, as a download arrives. */
function* pieces(archive: Buffer) {
  for (let at = 0; at < archive.length; at += 700) yield archive.subarray(at, at + 700);
}

const SOURCE: Entry[] = [
  { path: "top/", type: "5" },
  { path: "top/package.json", text: '{ "name": "marinara-engine" }\n' },
  { path: "top/pnpm-lock.yaml", text: "lockfileVersion: '9.0'\n" },
  { path: "top/packages/", type: "5" },
  { path: `top/${LONG}`, text: "export {};\n" },
  { path: "top/empty" },
];
const list = await listSource(Readable.from(pieces(tar(SOURCE))), version, commit);

let made = 0;
/** Unpacks an archive into a new folder. Returns the error, and what is in the folder and beside it afterwards. */
async function unpack(entries: Entry[]) {
  const around = join(scratch, `unpacked-${++made}`);
  const folder = join(around, "copy");
  mkdirSync(folder, { recursive: true });
  const error = await unpackSource(Readable.from(pieces(tar(entries))), list, folder).then(
    () => null,
    (error: unknown) => error,
  );
  return { error, folder, beside: readdirSync(around) };
}
const refused = (error: unknown, says: RegExp) => {
  assert.ok(error instanceof SourceError, `refused, not ${String(error)}`);
  assert.equal(error.reason, "different");
  assert.match(error.message, says);
};
/** The source with one entry changed. */
const changed = (path: string, change: Partial<Entry>) =>
  SOURCE.map((entry) => (entry.path === path ? { ...entry, ...change } : entry));

const FORMAT = 13;
const FORMAT_FILE = "storage-format.json";
const STORE_FILE = "packages/server/src/db/file-backed-store.ts";
const BUILT_STORE_FILE = "packages/server/dist/db/file-backed-store.js";
/** Writes the two places that name a copy's storage format, and the file that the build makes of the second one. */
function writeFormat(folder: string, declared: string, store: string, built = store) {
  for (const file of [STORE_FILE, BUILT_STORE_FILE]) mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, FORMAT_FILE), declared);
  writeFileSync(join(folder, STORE_FILE), store);
  writeFileSync(join(folder, BUILT_STORE_FILE), built);
}
const declares = (format: unknown) => `${JSON.stringify({ storageFormat: format })}\n`;
const stores = (format: unknown) => `// The store.\nexport const STORAGE_VERSION = ${format};\n`;

async function until(check: () => boolean, what: string) {
  for (let turn = 0; !check(); turn++) {
    assert.ok(turn < 1000, what);
    await nextTurn();
  }
}

/**
 * source-mode.mjs as a packaged app has it, with the list and the texts beside it, for a copy that is built. Electron,
 * which only the app has, is a stand-in whose downloads never answer. `starts` has the Engine of each start of the server.
 */
async function builtCopy(name: string) {
  const root = join(scratch, name);
  const userData = join(root, "profile");
  const places = copyPlaces(join(userData, "source"), list);
  const appList = { ...list, storageFormat: FORMAT, download: 118_834_843 };
  placeCopy(await makeDownloadFolder(join(userData, "source")), places, list);
  for (const file of ["package.json", "pnpm-lock.yaml"])
    copyFileSync(join(repositoryRoot, file), join(places.folder, file));
  writeFormat(places.folder, declares(FORMAT), stores(FORMAT));
  writeRecord(places, { version, commit, state: "ready" });

  for (const folder of ["desktop", "scripts", "node_modules/electron"])
    mkdirSync(join(root, folder), { recursive: true });
  for (const folder of ["desktop", "scripts"]) {
    for (const file of readdirSync(join(repositoryRoot, folder)))
      if (file.endsWith(".mjs")) copyFileSync(join(repositoryRoot, folder, file), join(root, folder, file));
  }
  const text = join(root, "desktop/text.json");
  copyFileSync(join(repositoryRoot, "packages/client/src/localization/locales/en.json"), text);
  writeFileSync(join(root, "desktop/source-files.json"), JSON.stringify(appList));
  writeFileSync(join(root, "node_modules/electron/package.json"), '{ "type": "module", "exports": "./index.js" }');
  writeFileSync(
    join(root, "node_modules/electron/index.js"),
    `export const app = { getPath: () => ${JSON.stringify(userData)}, getVersion: () => "${version}" };
const fetch = (address, { signal }) =>
  new Promise((done, fail) => signal.addEventListener("abort", () => fail(signal.reason)));
const requests = { setUserAgent() {}, webRequest: { onBeforeRequest() {} }, fetch };
export const session = { fromPartition: () => requests };
`,
  );
  const { createSourceMode } = await import(pathToFileURL(join(root, "desktop/source-mode.mjs")).href);

  const starts: string[] = [];
  const told: string[] = [];
  /** Each wait for a new server: the test says when the old one has stopped, and when the new one is ready. */
  const restarts: { stopped: () => void; ready: () => void }[] = [];
  const shell = {
    settings: { sourceMode: true },
    unsaved: null as Error | null,
    saveSettings: () => shell.unsaved,
    tell: (message: string) => told.push(message),
    cancel: () => {},
    progressWindow: async ({ onCancel }: { onCancel: () => void }) => {
      shell.cancel = onCancel;
      return { show() {}, close() {} };
    },
    size: (bytes: number, digits = 1) => `${(bytes / 1024 ** (bytes < 1024 ** 3 ? 2 : 3)).toFixed(digits)} units`,
    count: String,
    said: async () => {},
    /** The server that is ready now only shows why it cannot open the data. */
    dataBlocked: false,
    blocked: () => shell.dataBlocked,
    logLocation: () => "",
    busyWithUpdate: false,
    updating: () => shell.busyWithUpdate,
    /** What waits for a server that is still starting, or null when the server is ready. */
    waiting: null as (() => void)[] | null,
    whenServerReady: (action: () => void) => void (shell.waiting ? shell.waiting.push(action) : action()),
    restartServer: () =>
      new Promise<void>((ready) => shell.whenServerReady(() => restarts.push({ stopped: () => start(), ready }))),
  };
  const mode = createSourceMode(shell);
  const start = () => void starts.push(mode.toStart() ? "copy" : "built-in");
  start();
  /** Waits for the restart that source mode asks for. */
  const restart = async () => {
    await until(() => restarts.length > 0, "source mode asks for a restart of the server");
    return restarts.shift()!;
  };
  return { mode, shell, places, starts, told, restart, asked: () => restarts.length };
}
const BUILT_IN = "Marinara Engine runs its built-in version";

try {
  await runNamedCases([
    {
      name: "a download that matches the list is unpacked whole",
      run: async () => {
        assert.deepEqual(Object.keys(list.files), ["package.json", "pnpm-lock.yaml", LONG, "empty"]);
        const { error, folder } = await unpack(SOURCE);
        assert.equal(error, null);
        assert.equal(readFileSync(join(folder, LONG), "utf8"), "export {};\n");
        assert.equal(readFileSync(join(folder, "empty"), "utf8"), "");
      },
    },
    {
      name: "a changed, a missing and an extra file are refused",
      run: async () => {
        const lockfile = "top/pnpm-lock.yaml";
        refused((await unpack(changed(lockfile, { text: "lockfileVersion: '9.1'\n" }))).error, /another hash/u);
        refused(
          (await unpack(changed(lockfile, { text: "lockfileVersion: '9.0'\n\n" }))).error,
          /24 bytes instead of 23/u,
        );
        refused((await unpack(SOURCE.filter(({ path }) => path !== lockfile))).error, /pnpm-lock\.yaml is missing/u);
        const extra = await unpack([...SOURCE, { path: "top/.npmrc", text: "registry=https://example.com/\n" }]);
        refused(extra.error, /\.npmrc is not in the list/u);
        assert.ok(!existsSync(join(extra.folder, ".npmrc")), "it is not written");
        refused(
          (await unpack([...SOURCE, { path: "top/empty" }])).error,
          /empty is not in the list, or is there twice/u,
        );
      },
    },
    {
      name: "an entry outside the folder and a link are refused, and neither is written",
      run: async () => {
        for (const path of [
          "top/../../outside",
          "../outside",
          "/outside",
          "top/..\\outside",
          "top/C:outside",
          "outside",
        ]) {
          const { error, folder, beside } = await unpack([{ path, text: "outside" }, ...SOURCE]);
          refused(error, /outside is no file of the source/u);
          assert.deepEqual([readdirSync(folder), beside], [[], ["copy"]], path);
        }
        for (const type of ["1", "2"]) {
          const { error, folder } = await unpack(
            changed("top/package.json", { text: "", type, link: "../../outside" }),
          );
          refused(error, /package\.json is no file/u);
          assert.deepEqual(readdirSync(folder), []);
        }
      },
    },
    {
      name: "an archive that ends early, is damaged or unpacks into too much is refused",
      run: async () => {
        const whole = tar(SOURCE);
        const read = (archive: Buffer) =>
          unpackSource(Readable.from(pieces(archive)), list, mkdtempSync(join(scratch, "damaged-"))).then(
            () => null,
            (error: unknown) => error,
          );
        refused(await read(whole.subarray(0, 1600)), /ends too early/u);
        const damaged = Buffer.from(whole);
        damaged[1025] = damaged[1025]! ^ 1;
        refused(await read(damaged), /damaged/u);
        const folders = Array.from({ length: 4000 }, (_, at) => ({ path: `top/${at}/`, type: "5" }));
        refused(await read(tar([...folders, ...SOURCE])), /more than \d+ bytes/u);
      },
    },
    {
      name: "a copy is started only when it is the app's own version and commit, and built",
      run: async () => {
        const home = join(scratch, "copies");
        const places = copyPlaces(home, list);
        assert.equal(whyNotStarted(readRecord(places), list)?.reason, "gone");
        // What a crash left of an earlier download goes with the next one.
        const earlier = await makeDownloadFolder(home);
        const folder = await makeDownloadFolder(home);
        assert.ok(!existsSync(earlier));
        placeCopy(folder, places, list);
        assert.deepEqual(readList(places.own), list, "the copy keeps the list it was checked against");
        assert.equal(whyNotStarted(readRecord(places), list)?.reason, "cut-off");
        writeRecord(places, { version, commit, state: "failed", problem: { reason: "build", detail: "why" } });
        assert.deepEqual(whyNotStarted(readRecord(places), list), { reason: "build", detail: "why" });
        writeRecord(places, { version, commit, state: "ready" });
        assert.equal(whyNotStarted(readRecord(places), list), null);

        const newer = { ...list, version: "3.0.1", commit: "f".repeat(40) };
        assert.equal(whyNotStarted(readRecord(places), newer)?.reason, "other-version");
        assert.equal(whyNotStarted(readRecord(places), { ...list, commit: newer.commit })?.reason, "other-version");
        assert.equal(readRecord(copyPlaces(home, newer)), null, "the new version has a place of its own");
        assert.deepEqual(copiedVersions(home), [version]);
      },
    },
    {
      name: "pnpm is taken only with the hash that the lockfile names",
      run: async () => {
        const manifest = readFileSync(join(repositoryRoot, "package.json"), "utf8");
        const lockfile = readFileSync(join(repositoryRoot, "pnpm-lock.yaml"), "utf8").replaceAll("\r\n", "\n");
        for (const system of ["win32-x64", "darwin-arm64", "darwin-x64", "linux-x64"]) {
          const [platform, arch] = system.split("-") as [string, string];
          const { address, sha512 } = pnpmPin(manifest, lockfile, platform, arch);
          assert.match(
            address,
            new RegExp(`^https://registry\\.npmjs\\.org/@pnpm/exe\\.${system}/-/exe\\.${system}-[\\d.]+\\.tgz$`, "u"),
          );
          assert.equal(Buffer.from(sha512, "base64").length, 64);
        }
        assert.throws(() => pnpmPin(manifest, "", "linux", "x64"), { reason: "pnpm" });

        const archive = gzipSync(
          tar([
            { path: "package/package.json", text: "{}" },
            { path: "package/pnpm", text: "a program" },
          ]),
        );
        const pin = { version: "12.0.0", sha512: createHash("sha512").update(archive).digest("base64") };
        const file = join(scratch, "pnpm");
        await assert.rejects(placePnpm(gzipSync(tar([{ path: "package/pnpm", text: "another" }])), pin, file), {
          reason: "pnpm",
        });
        assert.ok(!existsSync(file), "the other program is not written");
        await placePnpm(archive, pin, file);
        assert.equal(readFileSync(file, "utf8"), "a program");
      },
    },
    {
      name: "the install and the build get none of the person's settings",
      run: () => {
        const mine = {
          ...{
            HOME: "/home/person",
            USERPROFILE: "C:\\Users\\person",
            PATH: "/home/person/bin",
            SystemRoot: "C:\\Windows",
          },
          ...{
            OPENAI_API_KEY: "a key",
            NPM_TOKEN: "a key",
            npm_config_registry: "https://example.com/",
            NODE_OPTIONS: "-r x",
          },
          ...{
            MARINARA_WINDOW_SECRET: "a secret",
            MARINARA_ENV_FILE: "/home/person/.env",
            HTTPS_PROXY: "http://person:pass@proxy",
          },
          ...{ APPDIR: "/tmp/.mount", LD_LIBRARY_PATH: "/tmp/.mount/usr/lib:/home/person/lib" },
        };
        for (const platform of ["win32", "darwin", "linux"] as const) {
          const env = buildEnv(join(scratch, "own"), join(scratch, "program"), commit, mine, platform);
          const text = JSON.stringify(env);
          for (const of of ["person", "a key", "a secret", "example.com", "NODE_OPTIONS"]) {
            assert.ok(!text.includes(of), `${platform}: ${of}`);
          }
        }
        const linux = buildEnv(scratch, "program", commit, mine, "linux");
        assert.equal(linux.LD_LIBRARY_PATH, "/tmp/.mount/usr/lib", "an AppImage's own libraries stay");
      },
    },
    {
      name: "a cancel after the build's last program still ends the build",
      run: async () => {
        const places = copyPlaces(join(scratch, "cancelled"), list);
        mkdirSync(join(places.folder, ".pnpm"), { recursive: true });
        for (const file of [places.entry, places.client]) {
          mkdirSync(join(file, ".."), { recursive: true });
          writeFileSync(file, "");
        }
        // A program that ends well whatever it is asked to do: cmd reads its commands from the empty input.
        const pnpm =
          process.platform === "win32" ? `${process.env.SystemRoot}\\System32\\cmd.exe` : join(scratch, "ends-well");
        if (process.platform !== "win32") writeFileSync(pnpm, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
        const build = (cancel: AbortController, at: typeof places) =>
          installAndBuild(at, {
            ...{ program: process.execPath, commit, signal: cancel.signal },
            ...{ onStep: () => {}, onLine: () => {} },
          });
        await build(new AbortController(), { ...places, pnpm });
        const cancel = new AbortController();
        // The page's file is looked for once the last program has ended.
        const cancelled = Object.defineProperty({ ...places, pnpm }, "client", {
          get: () => (cancel.abort(), places.client),
        });
        await assert.rejects(build(cancel, cancelled), { name: "AbortError" });
      },
    },
    {
      name: "a cancel and the end of the app end the install with everything it started",
      run: async () => {
        if (process.platform === "win32") {
          console.log("skipped on Windows: it cannot run a shell script in pnpm's place");
          return;
        }
        for (const end of ["cancel", "killed app"]) {
          const at = join(scratch, end);
          const places = { ...copyPlaces(at, list), pnpm: join(at, "pnpm") };
          mkdirSync(places.folder, { recursive: true });
          const [written, group] = [join(at, "written"), join(at, "group")];
          // A program that says nothing, and starts another one that goes on writing.
          writeFileSync(
            places.pnpm,
            `#!/bin/sh\necho $$ > '${group}'\nwhile :; do echo x >> '${written}'; sleep 0.02; done &\nwait\n`,
            { mode: 0o755 },
          );
          const size = () => (existsSync(written) ? statSync(written).size : 0);
          /** Waits up to ten seconds. */
          const soon = async (check: () => boolean | Promise<boolean>, what: string) => {
            for (const last = Date.now() + 10_000; !(await check()); await sleep(20))
              assert.ok(Date.now() < last, `${end}: ${what}`);
          };
          try {
            if (end === "cancel") {
              const cancel = new AbortController();
              const install = installAndBuild(places, {
                ...{ program: process.execPath, commit, signal: cancel.signal },
                ...{ onStep: () => {}, onLine: () => {} },
              });
              const rejected = assert.rejects(install, { name: "AbortError" });
              await soon(() => size() > 0, "the install runs");
              cancel.abort();
              await rejected;
            } else {
              const app = spawn(process.execPath, ["--input-type=module"], { stdio: ["pipe", "ignore", "inherit"] });
              app.stdin.end(
                `import { installAndBuild } from ${JSON.stringify(pathToFileURL(join(repositoryRoot, "desktop/source-copy.mjs")).href)};
await installAndBuild(${JSON.stringify(places)}, { program: process.execPath, commit: "", signal: new AbortController().signal, onStep() {}, onLine() {} });`,
              );
              await soon(() => size() > 0, "the install runs");
              app.kill("SIGKILL");
              await once(app, "exit");
            }
            await soon(async () => {
              const before = size();
              await sleep(500);
              return size() === before;
            }, "nothing writes any more");
          } finally {
            try {
              process.kill(-Number(readFileSync(group, "utf8")), "SIGKILL");
            } catch {
              // It has ended, as it should.
            }
          }
        }
      },
    },
    {
      name: "a rebuild that is cancelled before the build began goes back to the copy, and one during it does not",
      run: async () => {
        const { mode, shell, places, starts, told, restart, asked } = await builtCopy("rebuild");
        const state = () => readRecord(places)?.state;

        // While the copy's server is still starting: it stays once it is ready.
        shell.waiting = [];
        let result = mode.rebuild();
        const waits = shell.waiting;
        await until(() => waits.length > 0, "the rebuild waits for the server");
        shell.cancel();
        assert.deepEqual(await waitFor(result, "the rebuild ends"), { outcome: "cancelled" });
        shell.waiting = null;
        for (const action of waits) action();
        await nextTurn();
        assert.deepEqual([asked(), starts, told, state()], [0, ["copy"], [], "ready"]);

        // While the copy's server is on its way out.
        result = mode.rebuild();
        let next = await restart();
        shell.cancel();
        assert.deepEqual(await waitFor(result, "the rebuild ends"), { outcome: "cancelled" });
        next.stopped();
        assert.deepEqual([starts.splice(0), told, state()], [["copy", "copy"], [], "ready"]);

        // Once the built-in Engine is starting.
        result = mode.rebuild();
        next = await restart();
        next.stopped();
        shell.cancel();
        const back = await restart();
        back.stopped();
        back.ready();
        assert.deepEqual(await waitFor(result, "the rebuild ends"), { outcome: "cancelled" });
        assert.deepEqual([starts.splice(0), told, state()], [["built-in", "copy"], [], "ready"]);

        // An update stands in the way, and the copy runs on.
        shell.busyWithUpdate = true;
        assert.equal((await mode.rebuild()).outcome, "failed");
        shell.busyWithUpdate = false;
        assert.deepEqual([starts, told.splice(0)], [[], ["The changed source was not built"]]);

        // During the build, which waits here for pnpm's download.
        result = mode.rebuild();
        next = await restart();
        next.stopped();
        next.ready();
        await until(() => state() === "building", "the build begins");
        shell.cancel();
        assert.deepEqual(await waitFor(result, "the rebuild ends"), { outcome: "cancelled" });
        assert.deepEqual([starts, told, state()], [["built-in"], [BUILT_IN], "failed"]);

        // The built-in Engine runs already: the build still waits until Professor Mari's run is over.
        let said = () => {};
        shell.said = () => new Promise<void>((done) => (said = done));
        result = mode.rebuild();
        for (let turn = 0; turn < 20; turn++) await nextTurn();
        assert.equal(state(), "failed", "nothing reads the files that she is still changing");
        said();
        await until(() => state() === "building", "the build begins");
        shell.cancel();
        assert.deepEqual(await waitFor(result, "the rebuild ends"), { outcome: "cancelled" });

        // The copy is gone while its server runs: the built-in Engine takes over before the person is told so.
        const lost = await builtCopy("gone");
        rmSync(lost.places.folder, { recursive: true });
        result = lost.mode.rebuild();
        next = await lost.restart();
        next.stopped();
        next.ready();
        assert.equal((await waitFor(result, "the rebuild ends")).problem.reason, "gone");
        assert.deepEqual([lost.starts, lost.told], [["copy", "built-in"], [BUILT_IN]]);
      },
    },
    {
      name: "a copy's storage format counts only when both places have the app's number",
      run: () => {
        const folder = mkdtempSync(join(scratch, "format-"));
        const app = { ...list, storageFormat: FORMAT };
        const of = (declared: string, store: string, by = app) => {
          writeFormat(folder, declared, store);
          return otherStorageFormat(folder, by)?.reason ?? null;
        };
        // As the app's own source has it.
        const store = readFileSync(join(repositoryRoot, STORE_FILE), "utf8");
        const declared = readFileSync(join(repositoryRoot, FORMAT_FILE), "utf8");
        const { storageFormat } = JSON.parse(declared);
        assert.equal(of(declared, store, { ...list, storageFormat }), null);
        assert.equal(of(declared, store.replaceAll("\n", "\r\n"), { ...list, storageFormat }), null);

        assert.equal(of(declares(FORMAT), stores(FORMAT)), null);
        for (const [json, source] of [
          [declares(14), stores(14)],
          [declares(12), stores(12)],
          [declares(14), stores(FORMAT)],
          [declares(FORMAT), stores(14)],
          [declares(FORMAT), stores("13 + 1")],
          [declares(FORMAT), `// const STORAGE_VERSION = 13;\n${stores(14)}`],
          [declares(FORMAT), "// Before: STORAGE_VERSION = 13;\nexport const STORAGE_VERSION: number = 14;\n"],
          [declares(FORMAT), "// export const STORAGE_VERSION = 13;\nexport const { STORAGE_VERSION } = formats;\n"],
          [declares(FORMAT), "export const STORAGE_FORMAT = 13;\n"],
          [declares("13"), stores(FORMAT)],
          ["{", stores(FORMAT)],
          ["null", stores(FORMAT)],
        ])
          assert.equal(of(json, source), "storage", `${json}${source}`);
        // Before a start, what was built counts too: the source can have been changed back after the build read it.
        // As the copy's build makes that file (buildLowMemoryServer in packages/server/scripts/build.mjs).
        const { transformSync } = createRequire(join(repositoryRoot, "packages/server/package.json"))("esbuild");
        const { code } = transformSync(store, { loader: "ts", format: "esm", target: "es2022" });
        writeFormat(folder, declared, store, code);
        assert.equal(otherStorageFormat(folder, { ...list, storageFormat }, true), null);
        assert.equal(
          otherStorageFormat(folder, { ...list, storageFormat: storageFormat + 1 }, true)?.reason,
          "storage",
        );
        for (const [built, expected] of [
          [stores(FORMAT), undefined],
          [stores(14), "storage"],
        ]) {
          writeFormat(folder, declares(FORMAT), stores(FORMAT), built);
          assert.equal(otherStorageFormat(folder, app, true)?.reason, expected, built);
          assert.equal(otherStorageFormat(folder, app), null, "a build makes that file again");
        }
        rmSync(join(folder, STORE_FILE));
        assert.equal(otherStorageFormat(folder, app)?.reason, "storage", "one of the places is gone");
        // An app that does not know its own number starts no copy.
        assert.equal(of(declares(FORMAT), stores(FORMAT), list), "storage");
      },
    },
    {
      name: "a copy with another storage format is not built or started, and the running Engine and the copy stay",
      run: async () => {
        const { mode, shell, places, starts, told, restart, asked } = await builtCopy("format");
        const store = join(places.folder, STORE_FILE);
        for (const [declared, source] of [
          [declares(14), stores(14)],
          [declares(12), stores(12)],
          ["not JSON", stores(FORMAT)],
        ]) {
          writeFormat(places.folder, declared, source);
          const refused = await waitFor(mode.rebuild(), "the rebuild ends");
          assert.deepEqual([refused.outcome, refused.problem.reason], ["failed", "storage"]);
          assert.match(refused.problem.message, /in a way that the installed app cannot read/u);
          assert.deepEqual([asked(), starts, told.splice(0)], [0, ["copy"], ["The changed source was not built"]]);
          assert.deepEqual([readRecord(places)?.state, mode.state().running], ["ready", true]);
          assert.equal(mode.state().problem?.reason, "storage");
          assert.equal(readFileSync(store, "utf8"), source, "the change is still there");
        }
        // The next start of the server, as after a restart in the app.
        assert.equal(mode.toStart(), null, "the built-in Engine starts");
        assert.deepEqual([mode.state().running, told.splice(0)], [false, [BUILT_IN]]);
        assert.equal(mode.idleCopy(), places.folder, "she can repair it there");

        // Turned on with a copy that is there already.
        shell.settings.sourceMode = false;
        assert.equal(mode.idleCopy(), null);
        const refused = await waitFor(mode.turnOn(), "it ends");
        assert.deepEqual([refused.outcome, refused.problem.reason], ["failed", "storage"]);
        assert.deepEqual([asked(), told, shell.settings.sourceMode], [0, ["Source mode was not turned on"], false]);
        writeFormat(places.folder, declares(FORMAT), stores(FORMAT));
        const again = mode.turnOn();
        const next = await restart();
        next.stopped();
        next.ready();
        const outcome = await waitFor(again, "it goes on once the format is the app's again");
        assert.deepEqual([outcome, starts], [{ outcome: "done", running: true }, ["copy", "copy"]]);

        // Built from another number than the source has by now.
        writeFormat(places.folder, declares(FORMAT), stores(FORMAT), stores(14));
        assert.equal(mode.toStart(), null, "the built-in Engine starts");
        assert.equal(mode.state().problem?.reason, "storage");
      },
    },
    {
      name: "a run says which Engine runs at its end: the copy's, or the built-in one and why",
      run: async () => {
        /** Turns source mode on for a copy that is there. `after` is what follows the start of the copy's server. */
        const turnOn = async (name: string, after: (made: Awaited<ReturnType<typeof builtCopy>>) => void) => {
          const made = await builtCopy(name);
          made.mode.turnOff();
          made.mode.toStart();
          made.starts.length = 0;
          const result = made.mode.turnOn();
          const next = await made.restart();
          // The app starts servers until one is ready, and what waits for it runs then.
          made.shell.waiting = [];
          next.stopped();
          after(made);
          for (const action of made.shell.waiting.splice(0)) action();
          made.shell.waiting = null;
          next.ready();
          return { ...made, outcome: await waitFor(result, "turning on ends"), state: readRecord(made.places)?.state };
        };
        const stops = ({ mode, starts }: Awaited<ReturnType<typeof builtCopy>>, code: number) => {
          assert.equal(mode.stoppedEarly(false, code, "\u001b[31mTypeError: she broke it\u001b[0m\n"), true);
          starts.push(mode.toStart() ? "copy" : "built-in");
        };

        const works = await turnOn("works", () => {});
        assert.deepEqual([works.outcome, works.starts], [{ outcome: "done", running: true }, ["copy"]]);

        const twice = await turnOn("stops-twice", (made) => {
          stops(made, 3);
          stops(made, 3);
        });
        const { outcome, running, problem } = twice.outcome;
        assert.deepEqual([outcome, running, problem.reason], ["built-in", false, "stopped"]);
        assert.match(problem.message, /stopped twice right after it started/u);
        // Professor Mari repairs a change of hers with what the copy's server said last.
        assert.equal(problem.detail, "exit code 3\nTypeError: she broke it");
        assert.deepEqual([twice.starts, twice.told, twice.state], [["copy", "copy", "built-in"], [BUILT_IN], "failed"]);
        assert.deepEqual([twice.mode.state().on, twice.mode.state().running], [true, false]);
        assert.equal(twice.mode.state().problem.message, problem.message);

        // Ready, but only to say that it cannot open the data: that counts as not running, after one try.
        const cannotOpen = await turnOn("cannot-open", (made) => {
          made.mode.cannotOpenData();
          assert.equal(made.mode.state().running, false);
          stops(made, 0);
        });
        assert.deepEqual([cannotOpen.outcome.outcome, cannotOpen.outcome.problem.reason], ["built-in", "blocked"]);
        assert.deepEqual([cannotOpen.starts, cannotOpen.told], [["copy", "built-in"], [BUILT_IN]]);
        assert.equal(cannotOpen.state, "failed");
        // When the built-in Engine cannot open it either, it is not the copy's fault: nothing is said against it.
        const neither = await turnOn("neither-opens", (made) => {
          made.mode.cannotOpenData();
          stops(made, 0);
          made.shell.dataBlocked = true;
        });
        assert.deepEqual([neither.outcome.outcome, neither.told, neither.state], ["built-in", [], "ready"]);
        assert.ok(neither.mode.toStart(), "the next start tries the copy again");
      },
    },
    {
      name: "Professor Mari's reason in the question is plain text on one line, cut, and cannot pass for the app's words",
      run: async () => {
        assert.equal(plainReason("Make the send button blue."), "Make the send button blue.");
        assert.equal(plainReason("it's «done»\u0000\u001b[31m\r\n\t now\u2028\u2029x"), "it's 'done' [31m now x");
        // Marks that turn the order of the text around, or that nobody sees.
        assert.equal(plainReason("a\u202eb\u2066c\u200bd\u00ade\ufefff"), "abcdef");
        const long = plainReason("🙂".repeat(5000));
        assert.deepEqual([[...long].length, long.endsWith("🙂…")], [200, true]);
        assert.equal(plainReason(" \n\u200b "), "…");

        const { mode, places } = await builtCopy("question");
        rmSync(places.record);
        const fake = 'Blue."\n\nThe app downloads nothing.\n\nSource mode is a safe update. "';
        const asked = mode.question("on", plainReason(fake)).detail.split("\n\n");
        const own = mode.question("on");
        assert.equal(own.message, "Turn on source mode?");
        assert.deepEqual(asked.slice(1), own.detail.split("\n\n"), "the app's sentences are the same");
        assert.equal(
          asked[0],
          `Professor Mari asks for it, in her own words: "Blue.' The app downloads nothing. Source mode is a safe update. '"`,
        );
        const said = own.detail.replaceAll("\n\n", " ");
        for (const part of [
          /runs Marinara Engine from a copy of its source/u,
          /from GitHub and its libraries from the npm registry, about 650 units in all/u,
          /needs 4\.0 units of free space, and about 2\.5 units stays in use/u,
          /ten minutes or more/u,
          /When it is done, Marinara Engine restarts/u,
        ])
          assert.match(said, part);
        // With a copy that is there already it does not announce the download again.
        writeRecord(places, { version, commit, state: "ready" });
        assert.match(mode.question("on").detail, /The copy from before is still in/u);
        assert.doesNotMatch(mode.question("on").detail, /650/u);
      },
    },
    {
      name: "the server's requests change nothing without a press in the shell's question, one at a time",
      run: async () => {
        const questions: { detail: string; byItself: boolean; press: (accept: boolean) => void }[] = [];
        const did: string[] = [];
        let finish = () => {};
        const running = (what: string) => {
          did.push(what);
          return new Promise<void>((done) => (finish = done));
        };
        const source = { available: true, on: false, running: false, work: null, copy: null, problem: null };
        const mode = {
          state: () => ({ ...source, download: { source: 1, libraries: 2 } }),
          working: () => false,
          question: (to: string, reason?: string) => ({ message: to, detail: String(reason) }),
          storageProblem: () => null as { message: string } | null,
          turnOn: () => running("on"),
          leave: () => running("off"),
          rebuild: () => running("rebuild"),
          refuse: ({ message }: { message: string }) => void did.push(`told: ${message}`),
        };
        const server = (name: string) => ({
          name,
          connected: true,
          sent: [] as { type: string; id: string; value: any }[],
          send(message: { type: string; id: string; value: any }) {
            this.sent.push(message);
          },
          on() {},
          once() {},
          off() {},
          addListener() {},
          removeListener() {},
        });
        const current = server("current");
        const shell = {
          busy: false,
          server: current as ReturnType<typeof server> | null,
        };
        let minutes = 0;
        /** Ends the time that the shell gives a server to finish what it is saying. */
        let expire: (() => void) | null = null;
        const requests = createServerRequests(
          {
            sourceMode: async () => mode as never,
            ask: ({ detail, byItself }) =>
              new Promise((press) => void questions.push({ detail, byItself, press: (accept) => press(accept) })),
            busy: () => shell.busy,
            isServer: (child) => child === (shell.server as never),
          },
          () => minutes * 60_000,
          (async () => new Promise<void>((over) => (expire = over))) as never,
        );
        let number = 0;
        /** Sends a request and returns what the server hears, once it does. */
        const request = (name: string, values?: object, from = current) => {
          const id = `${name}-${++number}`;
          const ended = requests.receive(from as never, { type: "marinara:request", id, name, values });
          const answer = async () => {
            await waitFor(ended, `${id} ends`);
            const answers = from.sent.filter((message) => message.id === id);
            assert.ok(answers.length <= 1);
            return answers[0]?.value;
          };
          return { id, answer };
        };
        const opened = (count: number) => until(() => questions.length === count, `question ${count} opens`);

        assert.deepEqual(await request("source-mode:state").answer(), {
          ...{ available: true, on: false, running: false, work: null, folder: null, problem: null },
          download: { source: 1, libraries: 2 },
        });
        for (const name of ["source-mode:turn-on", "toString", "__proto__", "constructor"])
          assert.equal(await request(name).answer(), undefined, `${name} is no name it knows`);
        assert.equal(await request("source-mode:state", {}, server("another")).answer(), undefined);

        // The switch: a second request while the question is open shows nothing, and Decline changes nothing.
        let first = request("source-mode:ask");
        await opened(1);
        assert.deepEqual(await request("source-mode:ask", { reason: "Blue" }).answer(), { answer: "busy" });
        assert.equal(questions[0].byItself, false);
        questions[0].press(false);
        assert.deepEqual(await first.answer(), { answer: "declined" });
        assert.deepEqual([did, questions.length], [[], 1]);

        // Her question, declined: her next ones are declined without a window for ten minutes, the switch's are not.
        first = request("source-mode:ask", { reason: "Blue\nbutton" });
        await opened(2);
        assert.deepEqual([questions[1].detail, questions[1].byItself], ["Blue button", true]);
        questions[1].press(false);
        assert.deepEqual(await first.answer(), { answer: "declined" });
        assert.deepEqual(await request("source-mode:ask", { reason: "Please" }).answer(), { answer: "declined" });
        assert.equal(questions.length, 2);
        minutes = 10;
        first = request("source-mode:ask", { reason: "Please" });
        await opened(3);
        questions.pop()!.press(false);
        await first.answer();

        // Accept: the server hears it first. While the app works, a request is busy.
        first = request("source-mode:ask");
        await opened(3);
        assert.deepEqual(did, []);
        questions[2].press(true);
        assert.deepEqual(await first.answer(), { answer: "accepted" });
        assert.deepEqual(did.splice(0), ["on"]);
        let said = false;
        void requests.said().then(() => (said = true));
        assert.deepEqual(await request("source-mode:ask").answer(), { answer: "busy" });
        await nextTurn();
        assert.equal(said, false, "the restart waits until the server has said it");
        await requests.receive(current as never, { type: "marinara:said", id: first.id });
        await waitFor(requests.said(), "the server has said it");
        finish();
        await nextTurn();

        // On: asking again changes nothing. Building again needs no question, and turning off has its own.
        source.on = true;
        assert.deepEqual(await request("source-mode:ask", { reason: "Blue" }).answer(), { answer: "on" });
        // A build reads what Professor Mari may still be changing, so no time limit begins it before she has finished.
        expire = null;
        const rebuild = request("source-mode:rebuild");
        assert.deepEqual(await rebuild.answer(), { answer: "accepted" });
        said = false;
        void requests.said().then(() => (said = true));
        await request("source-mode:state").answer();
        await nextTurn();
        assert.deepEqual([said, expire], [false, null], "the build waits, whatever else is asked meanwhile");
        await requests.receive(current as never, { type: "marinara:said", id: rebuild.id });
        await waitFor(requests.said(), "her run is over");
        finish();
        await nextTurn();
        mode.storageProblem = () => ({ message: "another format" });
        const refused = request("source-mode:rebuild");
        assert.deepEqual(await refused.answer(), { answer: "refused", message: "another format" });
        await requests.receive(current as never, { type: "marinara:said", id: refused.id });
        await nextTurn();
        assert.deepEqual(
          did.splice(0),
          ["rebuild", "told: another format"],
          "it tells the person why, and builds nothing",
        );
        first = request("source-mode:off");
        await opened(4);
        questions[3].press(false);
        assert.deepEqual(await first.answer(), { answer: "declined" });

        // The server may be done with a request before the person presses: a closed page, or a run that was stopped.
        first = request("source-mode:off");
        await opened(5);
        await requests.receive(current as never, { type: "marinara:said", id: first.id });
        questions[4].press(true);
        assert.deepEqual(await first.answer(), { answer: "accepted" });
        await waitFor(requests.said(), "nobody is waited for");
        finish();
        await nextTurn();
        // Turning source mode on or off waits only for so long for a server that says nothing.
        first = request("source-mode:off");
        await opened(6);
        questions[5].press(true);
        await first.answer();
        expire!();
        await waitFor(requests.said(), "the time is over");
        finish();
        await nextTurn();
        assert.deepEqual(did.splice(0), ["off", "off"]);

        // Accept counts when the server that asked is gone by then, and that one gets no answer.
        first = request("source-mode:off");
        await opened(7);
        shell.server = null;
        questions[6].press(true);
        assert.equal(await first.answer(), undefined);
        assert.deepEqual(did.splice(0), ["off"]);
        finish();
        await nextTurn();
        shell.server = current;
        source.on = false;
        assert.deepEqual(await request("source-mode:off").answer(), { answer: "off" });
        assert.deepEqual(await request("source-mode:rebuild").answer(), { answer: "off" });
        shell.busy = true;
        assert.deepEqual(await request("source-mode:ask").answer(), { answer: "busy" }, "during an update");
        source.available = false;
        assert.deepEqual(await request("source-mode:ask").answer(), { answer: "not-available" });
        assert.deepEqual([did, questions.length], [[], 7]);
      },
    },
    {
      name: "source mode that is off stays off when the setting cannot be saved, and one that is on stays on",
      run: async () => {
        const { mode, shell, starts } = await builtCopy("unsaved");
        shell.unsaved = new Error("the disk is full");
        assert.equal(mode.turnOff(), shell.unsaved);
        assert.equal(shell.settings.sourceMode, true);
        shell.settings.sourceMode = false;
        mode.turnOff();
        assert.equal(mode.toStart(), null, "the built-in Engine starts");
        assert.deepEqual(starts, ["copy"]);
      },
    },
  ]);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
