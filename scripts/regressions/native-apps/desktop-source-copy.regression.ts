// Source mode of the desktop app (desktop/source-copy.mjs, #11632): a copy of the source is used only when every file of
// the download is the one in the app's list, nothing of a download lands outside its folder, pnpm runs only with the
// hash that the lockfile names, the build gets nothing of the person's, and a copy of another version is not started.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { gzipSync } from "node:zlib";
import {
  buildEnv,
  copiedVersions,
  copyPlaces,
  listSource,
  makeDownloadFolder,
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
import { runNamedCases } from "../fixtures/named-cases.ts";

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
  ]);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
