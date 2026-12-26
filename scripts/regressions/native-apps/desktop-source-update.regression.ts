// Source mode after an update of the desktop app (desktop/source-changes.mjs and source-mode.mjs, #11632): what was
// changed in the copy of the earlier version is put on top of the new version's source, and nothing of it is lost on the
// way. A copy that nobody changed has no change, whatever the install and the build made in it. Each kind of change comes
// out as README's "After an update of the app" has it, and the earlier copy is only read. Whatever stops an update, and
// wherever, the changes are whole on the disk, and the next start brings them into the new copy. The earlier copy goes in
// one case only: everything of it is in the new one, and that one's server was ready. desktop/source-mode-smoke.mjs does
// an update with the packaged app and the real source.
// regression-layout: source-path the paths are those of small made-up copies, which this file writes and reads.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  chmodSync,
  cpSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, sep } from "node:path";
import { Readable } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import { gzipSync } from "node:zlib";
import { changesIn, mergeLines, removeEarlier } from "../../../desktop/source-changes.mjs";
import {
  copyPlaces,
  type CopyPlaces,
  LEFT_OUT,
  listSource,
  readList,
  readRecord,
  type SourceList,
  writeRecord,
} from "../../../desktop/source-copy.mjs";
import { workspacePolicyPaths } from "../../../packages/server/src/platform/workspace-shell-sandbox.js";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { pieces, sourceModeOf, tar } from "../fixtures/source-mode-app.ts";

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "marinara-source-update-")));
const windows = process.platform === "win32";
const BUILT_IN = "Marinara Engine runs its built-in version";
const FORMAT = 13;
/** How long a copy's server runs before the earlier copy goes. The app has a minute. */
const early = (milliseconds: number) => (process.env.MARINARA_DESKTOP_SOURCE_EARLY_MS = String(milliseconds));
early(1);

type Files = Record<string, string | Buffer>;
/** Ten numbered lines, some of them changed, with a bracket after each third one. */
const lines = (changed: Record<number, string> = {}, end = "\n") =>
  Array.from(
    { length: 10 },
    (_, at) => `${changed[at + 1] ?? `line ${at + 1}`}${end}${at % 3 === 2 ? `}${end}` : ""}`,
  ).join("");

// ── Three versions of a made-up source ──

// pnpm's package holds a program that ends well whatever it is asked to do: cmd reads its commands from the empty input.
const program = windows
  ? { path: "package/pnpm.exe", text: readFileSync(`${process.env.SystemRoot}\\System32\\cmd.exe`) }
  : { path: "package/pnpm", text: "#!/bin/sh\nexit 0\n" };
const pnpmPackage = gzipSync(tar([program], ""));
const pin = createHash("sha512").update(pnpmPackage).digest("base64");
const PNPM = `@pnpm/exe.${process.platform}-${process.arch}`;
const lockfile = (more = "") =>
  `lockfileVersion: '9.0'\n${more}\npackages:\n\n  '${PNPM}@12.0.0':\n    resolution: {integrity: sha512-${pin}}\n`;

const STORE_FILE = "packages/server/src/db/file-backed-store.ts";
const GENERATED = "packages/shared/src/features/avatars/registry.generated.ts";
const PICTURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]);
const needed: Files = {
  "storage-format.json": `{ "storageFormat": ${FORMAT} }\n`,
  [STORE_FILE]: `export const STORAGE_VERSION = ${FORMAT};\n`,
};
const common: Files = {
  ".gitignore": "data/\n*.log\n",
  [GENERATED]: "export const registry = [];\n",
  "packages/client/src/page.ts": lines(),
  "packages/client/public/icon.png": PICTURE,
  "scripts/start.sh": "#!/bin/sh\n",
};
type Version = { list: SourceList; archive: Buffer; files: Files };
async function versionOf(version: string, letter: string, files: Files, rest = common): Promise<Version> {
  const manifest = `{ "name": "marinara-engine", "version": "${version}", "packageManager": "pnpm@12.0.0+sha512.0" }\n`;
  const all: Files = { "package.json": manifest, "pnpm-lock.yaml": lockfile(), ...needed, ...rest, ...files };
  const commit = letter.repeat(40);
  const entries = Object.entries(all).map(([path, text]) => ({
    ...{ path: `top/${path}`, text },
    mode: path.endsWith(".sh") ? "000755" : "000644",
  }));
  const unpacked = tar(entries, commit);
  const archive = gzipSync(unpacked);
  const list = await listSource(Readable.from(pieces(unpacked)), version, commit);
  return { list: { ...list, storageFormat: FORMAT, download: archive.length }, archive, files: all };
}
const SERVER_FILE = "packages/server/src/both.ts";
/** Changes of every kind meet in the second version: the names say which side has changed the file. */
const first = await versionOf("3.0.0", "a", {
  [SERVER_FILE]: lines(),
  "packages/server/src/hers.ts": lines(),
  "packages/server/src/theirs.ts": lines(),
  "packages/server/src/clash.ts": lines(),
  "packages/server/src/touching.ts": lines(),
  "packages/server/src/same.ts": lines(),
  "packages/server/src/windows.ts": lines(),
  "packages/server/src/their-windows.ts": lines(),
  "packages/server/src/gone.ts": lines(),
  "packages/server/src/gone-untouched.ts": lines(),
  "packages/server/src/she-removed.ts": lines(),
  "packages/server/src/she-removed-they-changed.ts": lines(),
  "packages/server/src/both-removed.ts": lines(),
  "packages/server/src/her-file/deep/one.ts": lines(),
  "packages/server/src/their-file/one.ts": lines(),
  "packages/client/public/picture.png": PICTURE,
  "packages/client/public/clash.png": PICTURE,
});
const second = await versionOf("3.1.0", "b", {
  [SERVER_FILE]: lines({ 9: "their line 9" }),
  "packages/server/src/hers.ts": lines(),
  "packages/server/src/theirs.ts": lines({ 1: "their line 1" }),
  "packages/server/src/clash.ts": lines({ 5: "their line 5" }),
  "packages/server/src/touching.ts": lines({ 5: "their line 5" }),
  "packages/server/src/same.ts": lines({ 5: "the same line 5" }),
  "packages/server/src/windows.ts": lines({ 9: "their line 9" }),
  "packages/server/src/their-windows.ts": lines({ 9: "their line 9" }, "\r\n"),
  "packages/server/src/she-removed.ts": lines(),
  "packages/server/src/she-removed-they-changed.ts": lines({ 5: "their line 5" }),
  "packages/server/src/they-added.ts": "theirs\n",
  "packages/server/src/both-added.ts": "the same in both\n",
  "packages/server/src/her-file/deep/one.ts": lines(),
  "packages/server/src/their-file": "theirs\n",
  "packages/client/public/picture.png": PICTURE,
  "packages/client/public/clash.png": Buffer.concat([PICTURE, Buffer.from([5])]),
});
const third = await versionOf("3.2.0", "c", {
  ...second.files,
  "package.json": first.files["package.json"].toString().replace("3.0.0", "3.2.0"),
  [SERVER_FILE]: lines({ 5: "a later line 5", 9: "their line 9" }),
});

/** Two versions of a small source, for the case that goes through an update again and again. */
const small = await versionOf("3.0.0", "d", { [SERVER_FILE]: lines(), "packages/server/src/clash.ts": lines() }, {});
const next = await versionOf(
  "3.1.0",
  "e",
  { [SERVER_FILE]: lines({ 9: "their line 9" }), "packages/server/src/clash.ts": lines({ 5: "their line 5" }) },
  {},
);

/** What she did in the first version's copy, where everything of it fits the second one. */
const FITS: Files = {
  [SERVER_FILE]: lines({ 2: "her line 2" }),
  "packages/client/src/page.ts": lines({ 2: "her line 2" }),
  "packages/server/src/new/added.ts": "hers\n",
};
/** The same files in the second version, with her changes. */
const FITTED: Files = { ...FITS, [SERVER_FILE]: lines({ 2: "her line 2", 9: "their line 9" }) };
const CLASH = "packages/server/src/clash.ts";

function put(folder: string, files: Files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
}
const read = (folder: string, path: string) => readFileSync(join(folder, path), "utf8");
const has = (folder: string, files: Files) =>
  Object.entries(files).every(
    ([path, text]) =>
      existsSync(join(folder, path)) && readFileSync(join(folder, path)).equals(Buffer.from(text as string)),
  );
/** Every file below a folder with its time and what is in it. */
function snapshot(folder: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = join(entry.parentPath, entry.name);
        const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
        return [
          path
            .slice(folder.length + 1)
            .split(sep)
            .join("/"),
          `${statSync(path).mtimeMs} ${hash}`,
        ];
      }),
  );
}
const without = (all: Record<string, string>, left: RegExp) =>
  Object.fromEntries(Object.entries(all).filter(([path]) => !left.test(path)));

// ── The app ──

/** What the install and the build make: pnpm's store has a file of a library, and the server's build is its source. */
function makes(places: CopyPlaces, step: "install" | "build") {
  const { folder } = places;
  if (step === "install") {
    put(folder, {
      "node_modules/library/index.js": "",
      ".pnpm/library/index.js": "",
      ".pnpm-store/v11/files/00/library": "",
    });
    put(folder, { "packages/server/node_modules/library/index.js": "" });
    return;
  }
  put(folder, {
    "packages/shared/dist/index.js": "built",
    "packages/shared/dist-worker/index.js": "built",
    "packages/shared/tsconfig.tsbuildinfo": "{}",
    [GENERATED]: "export const registry = ['written again'];\n",
    "packages/server/dist/index.js": existsSync(join(folder, SERVER_FILE)) ? read(folder, SERVER_FILE) : "",
    "packages/server/dist/db/file-backed-store.js": read(folder, STORE_FILE),
    "packages/client/dist/index.html": "built",
  });
}

/** The app of each version: its modules load once, and each run has a source mode of its own. */
const apps = new Map<string, { app: { userData: string }; createSourceMode: (shell: object) => any }>();
let feed: (address: string) => Promise<Response> = async () => new Response(null, { status: 500 });
const asked: string[] = [];
/** One run of the app of a version, on a person's folder. `settings` is what the run before has saved. */
async function run(userData: string, made: Version, settings: Record<string, unknown> = { sourceMode: true }) {
  const { commit } = made.list;
  if (!apps.has(commit)) {
    const app = {
      ...{ list: made.list, userData },
      fetch: async (address: string, { signal }: { signal: AbortSignal }) => {
        signal.throwIfAborted();
        asked.push(address);
        return feed(address);
      },
    };
    apps.set(commit, { app, ...(await sourceModeOf(join(scratch, `app-${commit}`), app)) });
  }
  const { app, createSourceMode } = apps.get(commit)!;
  app.userData = userData;
  const places = copyPlaces(join(userData, "source"), made.list);
  const told: { message: string; detail: string }[] = [];
  const questions: string[] = [];
  /** The Engine of each start of the server, and the copy's folder that a built-in one heard of. */
  const starts: string[] = [];
  const heard: (string | null)[] = [];
  let ready = false;
  let waiting: (() => void)[] = [];
  const shell = {
    settings: { ...settings },
    saveSettings: () => null,
    tell: (message: string, detail: string) => void told.push({ message, detail }),
    /** What the person presses in a question that comes by itself. */
    accepts: false,
    ask: async ({ detail }: { detail: string }) => (questions.push(detail), shell.accepts),
    /** Presses Cancel, or stops the build, when the progress window shows a line like this. */
    cancelAt: null as RegExp | null,
    breaksBuild: false,
    titles: [] as string[],
    progressWindow: async ({ title, onCancel }: { title: string; onCancel: () => void }) => {
      shell.titles.push(title);
      const show = (line: string) => {
        // What the stand-in for a build writes does not count.
        const { left } = disk;
        disk.left = Infinity;
        if (/^Installing/u.test(line)) makes(places, "install");
        if (/^Building: part 3/u.test(line) && !shell.breaksBuild) makes(places, "build");
        disk.left = left;
        if (shell.cancelAt?.test(line)) onCancel();
      };
      return { show, close() {} };
    },
    size: (bytes: number) => `${bytes} bytes`,
    count: String,
    firstOf: (names: string[], most: number) => names.slice(0, most).join(", "),
    said: async () => {},
    blocked: () => false,
    logLocation: () => "The log.",
    updating: () => false,
    whenServerReady: (action: () => void) => void (ready ? action() : waiting.push(action)),
    restartServer: async () => start(),
  };
  const mode = createSourceMode(shell);
  function start() {
    ready = false;
    starts.push(mode.toStart() ? "copy" : "built-in");
    heard.push(mode.idleCopy());
    ready = true;
    for (const action of waiting.splice(0)) action();
  }
  waiting = [];
  start();
  return {
    ...{ mode, shell, places, told, questions, starts, heard, start },
    /** Waits until nothing goes on any more: neither a run nor a question. */
    async settled() {
      do await sleep(2);
      while (mode.working());
    },
  };
}
/** Answers for the versions given, and for pnpm. */
const serve = (...versions: Version[]) => {
  asked.length = 0;
  feed = async (address) => {
    if (address.startsWith(`https://registry.npmjs.org/${PNPM}/`)) return new Response(new Uint8Array(pnpmPackage));
    const found = versions.find(({ list }) => address.endsWith(`/${list.commit}`));
    return found ? new Response(new Uint8Array(found.archive)) : new Response(null, { status: 404 });
  };
};
const offline = () => {
  asked.length = 0;
  feed = async () => {
    throw new TypeError("no connection");
  };
};
async function until(check: () => boolean, what: string) {
  for (const end = Date.now() + 30_000; !check(); await sleep(5)) assert.ok(Date.now() < end, what);
}

let folders = 0;
const person = () => join(scratch, `person-${++folders}`);
/** A person's folder with the copy of a version, built and changed. */
async function changedCopy(changes: Files, removed: string[] = [], made = first) {
  const userData = person();
  serve(made);
  const app = await run(userData, made, { sourceMode: false });
  assert.deepEqual(await app.mode.turnOn(), { outcome: "done", running: true });
  put(app.places.folder, changes);
  for (const path of removed) rmSync(join(app.places.folder, path));
  return { userData, places: app.places };
}
const inside = (userData: string) => readdirSync(join(userData, "source")).sort();
/** Only the new version's copy is there, it runs, and it has nothing left of an update to do. */
async function onlyNew(userData: string, places: CopyPlaces) {
  const names = [basename(places.folder), `${basename(places.folder)}.tools`];
  await until(() => !readRecord(places)?.before, "the update is over");
  assert.deepEqual(inside(userData), names);
  const { version, commit } = readRecord(places)!;
  assert.deepEqual(readRecord(places), { version, commit, state: "ready" });
}
/** Whether her changes are whole in the first version's copy: her files, the list and the archive they were made from. */
const isWhole = (old: CopyPlaces, hers: Files) =>
  !!readRecord(old) && !!readList(old.own) && existsSync(old.archive) && has(old.folder, hers);

// ── A run that ends in the middle ──

/** Everything that writes or removes. */
const WRITES = {
  "node:fs": ["mkdirSync", "writeFileSync", "renameSync"],
  "node:fs/promises": ["mkdir", "writeFile", "open", "rm", "rmdir", "cp", "chmod"],
};
const knownProgram = join(scratch, "known-program");
writeFileSync(knownProgram, program.text, { mode: 0o755 });
/** After `left` writes nothing is written any more, as after a kill or on a full disk. */
const disk = { left: Infinity, died: false };
/** Runs an action with writes that count and end as `disk` says. Nothing waits until its bytes are on the real disk. */
async function onThatDisk(action: () => Promise<unknown>) {
  const real: [Record<string, unknown>, string, unknown][] = [];
  for (const [name, functions] of Object.entries(WRITES)) {
    const module = createRequire(import.meta.url)(name);
    for (const key of functions) {
      const original = module[key];
      real.push([module, key, original]);
      module[key] = (...values: any[]) => {
        if (disk.left > 0) {
          disk.left--;
          if (values.at(-1)?.flush) values.push({ ...values.pop(), flush: false });
          // macOS checks each new program at its first start, which takes longer than all the rest: it gets one it knows.
          if (key === "renameSync" && process.platform === "darwin" && basename(values[1]) === "pnpm") {
            rmSync(values[0]);
            return linkSync(knownProgram, values[1]);
          }
          return original.apply(module, values);
        }
        disk.died = true;
        const dead = Object.assign(new Error("the app is gone"), { code: "EGONE" });
        if (key.endsWith("Sync")) throw dead;
        return Promise.reject(dead);
      };
    }
  }
  syncBuiltinESMExports();
  try {
    await action();
  } finally {
    for (const [module, key, original] of real) module[key] = original;
    syncBuiltinESMExports();
  }
}

try {
  await runNamedCases([
    {
      name: "a copy that nobody changed has no change after an install and a build",
      run: async () => {
        const { places } = await changedCopy({});
        const list = readList(places.own)!;
        assert.notEqual(read(places.folder, GENERATED), first.files[GENERATED], "the build wrote it again");
        assert.deepEqual(await changesIn(places.folder, list), []);
        // Whatever Professor Mari's sandbox keeps read-only as an install's or a build's is passed over, with what it holds.
        const { packageStores, buildOutputs } = await workspacePolicyPaths(places.folder);
        assert.equal(packageStores.length + buildOutputs.length, 8);
        for (const folder of [...packageStores, ...buildOutputs]) writeFileSync(join(folder, "made.js"), "made");
        assert.deepEqual(await changesIn(places.folder, list), []);
        // The rules of .gitignore are not used: a file of hers that one of them names is a change.
        put(places.folder, {
          "data/hers.json": "{}",
          "packages/server/src/hers.log": "",
          "packages/server/distance.ts": "",
        });
        assert.deepEqual(
          (await changesIn(places.folder, list)).map(({ path, kind }) => [path, kind]),
          [
            ["data/hers.json", "added"],
            ["packages/server/distance.ts", "added"],
            ["packages/server/src/hers.log", "added"],
          ],
        );
      },
    },
    {
      name: "changes of both sides in one file fit when a line that nobody changed is between them",
      run: () => {
        const text = (...all: string[]) => `${all.join("\n")}\n`;
        const old = text("a", "b", "c", "d", "e");
        for (const [what, hers, theirs, merged] of [
          [
            "in different places",
            text("A", "b", "c", "d", "e"),
            text("a", "b", "c", "D", "e"),
            text("A", "b", "c", "D", "e"),
          ],
          ["the same line", text("a", "b", "X", "d", "e"), text("a", "b", "Y", "d", "e"), null],
          ["lines that touch", text("a", "B", "c", "d", "e"), text("a", "b", "C", "d", "e"), null],
          [
            "one line between",
            text("a", "B", "c", "d", "e"),
            text("a", "b", "c", "D", "e"),
            text("a", "B", "c", "D", "e"),
          ],
          [
            "the same change",
            text("a", "b", "X", "d", "e"),
            text("A", "b", "X", "d", "e"),
            text("A", "b", "X", "d", "e"),
          ],
          ["added at one place", text("a", "b", "c", "X", "d", "e"), text("a", "b", "c", "Y", "d", "e"), null],
          ["added and changed beside", text("a", "b", "c", "X", "d", "e"), text("a", "b", "c", "D", "e"), null],
          ["removed and changed in it", text("a", "e"), text("a", "b", "C", "d", "e"), null],
          [
            "at both ends",
            text("0", "a", "b", "c", "d", "e"),
            text("a", "b", "c", "d", "e", "f"),
            text("0", "a", "b", "c", "d", "e", "f"),
          ],
          ["everything gone", "", text("a", "b", "c", "d", "E"), null],
        ] as const) {
          assert.equal(mergeLines(old, hers, theirs), merged, what);
          assert.equal(mergeLines(old, theirs, hers), merged, `${what}, the other way round`);
        }
        // A line that is there often places nothing: the added block can be at either bracket.
        const blocks = text("{", "one", "}", "{", "two", "}");
        const added = text("{", "one", "}", "{", "hers", "}", "{", "two", "}");
        assert.equal(mergeLines(blocks, added, text("{", "one", "}", "{", "TWO", "}")), null);
        assert.equal(mergeLines(blocks, added, text("{", "ONE", "}", "{", "two", "}")), null);
        // The ends of lines stay as hers are, whichever side has which.
        const crlf = (all: string) => all.replaceAll("\n", "\r\n");
        const both = text("A", "b", "c", "D", "e");
        const [hers, theirs] = [text("A", "b", "c", "d", "e"), text("a", "b", "c", "D", "e")];
        assert.equal(mergeLines(old, crlf(hers), theirs), crlf(both));
        assert.equal(mergeLines(old, hers, crlf(theirs)), both);
        assert.equal(mergeLines(crlf(old), crlf(hers), crlf(theirs)), crlf(both));
        // A last line without an end.
        assert.equal(mergeLines("a\nb\nc", "A\nb\nc", "a\nb\nc\nd\n"), "A\nb\nc\nd\n");
        const long = Array.from({ length: 10_000 }, (_, at) => (at % 2 ? "}" : `line ${at}`));
        const at = (place: number, line: string) =>
          long.map((one, number) => (number === place ? line : one)).join("\n");
        const merged = mergeLines(long.join("\n"), at(2_000, "hers"), at(8_000, "theirs"));
        assert.equal(
          merged
            ?.split("\n")
            .filter((line, number) => line !== long[number])
            .join(),
          "hers,theirs",
        );
      },
    },
    {
      name: "each kind of change comes out as it should, and the earlier copy is only read",
      run: async () => {
        const source = (name: string) => `packages/server/src/${name}`;
        const crlf = lines({ 2: "her line 2" }, "\r\n");
        const { userData, places } = await changedCopy(
          {
            ...FITS,
            [source("hers.ts")]: lines({ 5: "her line 5" }),
            [CLASH]: lines({ 5: "her line 5" }),
            [source("touching.ts")]: lines({ 4: "her line 4" }),
            [source("same.ts")]: lines({ 5: "the same line 5" }),
            [source("windows.ts")]: crlf,
            [source("their-windows.ts")]: lines({ 2: "her line 2" }),
            [source("gone.ts")]: lines({ 5: "her line 5" }),
            [source("both-added.ts")]: "the same in both\n",
            [source("they-added.ts")]: "hers\n",
            [source("tool.sh")]: "#!/bin/sh\n",
            "packages/client/public/picture.png": Buffer.concat([PICTURE, Buffer.from([4])]),
            "packages/client/public/clash.png": Buffer.concat([PICTURE, Buffer.from([4])]),
            "data/hers.json": "{}",
          },
          ["she-removed.ts", "she-removed-they-changed.ts", "both-removed.ts", "their-file/one.ts"].map(source),
        );
        // A file of hers in the place of a folder.
        rmSync(join(places.folder, source("her-file")), { recursive: true });
        put(places.folder, { [source("her-file")]: "hers\n" });
        if (!windows) chmodSync(join(places.folder, source("tool.sh")), 0o755);
        const before = snapshot(dirname(places.folder));
        serve(second);
        let app = await run(userData, second);
        await app.settled();

        const doNotFit = [
          "packages/client/public/clash.png",
          ...["clash.ts", "gone.ts", "she-removed-they-changed.ts", "they-added.ts", "touching.ts"].map(source),
        ];
        // Nothing is in place, and the person hears which files they are.
        assert.deepEqual(app.starts, ["built-in"]);
        assert.deepEqual(app.questions.length, 1);
        assert.ok(app.questions[0].includes(`do not fit version 3.1.0: ${doNotFit.join(", ")}.`), app.questions[0]);
        assert.ok(app.questions[0].includes(places.folder));
        assert.deepEqual(app.told, []);
        const after = snapshot(dirname(places.folder));
        const archive = `${basename(app.places.own)}/source.tar.gz`;
        assert.deepEqual(without(after, new RegExp(`^${archive}$`, "u")), before, "the earlier copy is as it was");
        assert.equal(readRecord(app.places), null);
        assert.ok(after[archive], "what was downloaded and checked is not downloaded again");
        assert.equal(app.shell.settings.sourceMode, false);

        // Turned on again, by the switch or by Professor Mari: with everything that fits, and the question says so.
        app = await run(userData, second, app.shell.settings);
        assert.deepEqual(app.starts, ["built-in"]);
        for (const reason of [undefined, "Blue"]) {
          const { detail } = app.mode.question("on", reason);
          assert.ok(detail.includes("The changes in the copy from version 3.0.0 come along."), detail);
          assert.ok(
            detail.includes(`so the app leaves them out: ${doNotFit.join(", ")}. They stay in ${places.folder}`),
          );
        }
        serve(second);
        assert.deepEqual(await app.mode.turnOn(), { outcome: "done", running: true });
        assert.ok(!asked.some((address) => address.endsWith(second.list.commit)), "the archive is there already");
        const { folder } = app.places;
        for (const [path, expected] of Object.entries({
          ...FITTED,
          [source("hers.ts")]: lines({ 5: "her line 5" }),
          [source("theirs.ts")]: lines({ 1: "their line 1" }),
          [source("same.ts")]: lines({ 5: "the same line 5" }),
          [source("windows.ts")]: lines({ 2: "her line 2", 9: "their line 9" }, "\r\n"),
          [source("their-windows.ts")]: lines({ 2: "her line 2", 9: "their line 9" }),
          [source("both-added.ts")]: "the same in both\n",
          [source("her-file")]: "hers\n",
          [source("their-file")]: "theirs\n",
          [source("tool.sh")]: "#!/bin/sh\n",
          "data/hers.json": "{}",
          // What did not fit is the new version's own.
          [CLASH]: lines({ 5: "their line 5" }),
          [source("touching.ts")]: lines({ 5: "their line 5" }),
          [source("they-added.ts")]: "theirs\n",
          [source("she-removed-they-changed.ts")]: lines({ 5: "their line 5" }),
        }))
          assert.equal(read(folder, path), expected, path);
        assert.ok(
          readFileSync(join(folder, "packages/client/public/picture.png")).equals(
            Buffer.concat([PICTURE, Buffer.from([4])]),
          ),
        );
        for (const gone of ["gone.ts", "gone-untouched.ts", "she-removed.ts", "both-removed.ts"])
          assert.ok(!existsSync(join(folder, source(gone))), gone);
        if (!windows) {
          assert.ok(statSync(join(folder, source("tool.sh"))).mode & 0o100, "a script of hers can still run");
          assert.ok(statSync(join(folder, "scripts/start.sh")).mode & 0o100);
        }

        // What was left out: her version and the one it was made from, where the next update leaves it alone.
        const left = join(folder, LEFT_OUT, basename(places.folder));
        assert.equal(app.mode.state().leftOut, join(folder, LEFT_OUT));
        assert.deepEqual(Object.keys(snapshot(left)).sort(), [
          ...doNotFit.filter((path) => !path.includes("she-removed")).map((path) => `changed/${path}`),
          "files.json",
          ...doNotFit.filter((path) => !path.includes("they-added")).map((path) => `original/${path}`),
        ]);
        assert.equal(read(left, `changed/${CLASH}`), lines({ 5: "her line 5" }));
        assert.equal(read(left, `original/${CLASH}`), lines());
        const kinds = (path: string) =>
          /they-added/u.test(path)
            ? { change: "added" }
            : { change: /she-removed/u.test(path) ? "removed" : "changed", original: "kept" };
        assert.deepEqual(
          JSON.parse(read(left, "files.json")),
          Object.fromEntries(doNotFit.map((path) => [path, kinds(path)])),
        );
        // The earlier copy stays with everything of hers, less what only its own version can use.
        await until(() => !readRecord(app.places)?.before, "the update is over");
        await sleep(20);
        const kept = without(before, /(?:node_modules|\.pnpm|\.pnpm-store|dist|dist-worker)\/|\.tools\/(?!source)/u);
        assert.deepEqual(without(snapshot(dirname(places.folder)), /^3\.1\.0|\/copy\.json$/u), kept);
      },
    },
    {
      name: "after an update the built-in Engine runs at once, then the new copy with the changes, and the old one goes",
      run: async () => {
        const { userData, places } = await changedCopy(FITS);
        assert.ok(readFileSync(places.archive).equals(first.archive), "a copy keeps the download it was made from");
        serve(second);
        const app = await run(userData, second);
        assert.deepEqual([app.starts, app.heard], [["built-in"], [null]]);
        assert.equal(app.mode.state().work, "updating");
        await app.settled();
        assert.deepEqual(app.shell.titles, ["Updating the copy of the source"]);
        assert.deepEqual([app.starts, app.told, app.questions], [["built-in", "copy"], [], []]);
        assert.ok(has(app.places.folder, FITTED));
        assert.match(
          read(app.places.folder, "packages/server/dist/index.js"),
          /her line 2[^]*their line 9/u,
          "it was built with both",
        );
        assert.ok(
          readList(app.places.own)?.version === "3.1.0" && readFileSync(app.places.archive).equals(second.archive),
        );
        await onlyNew(userData, app.places);
        // No request for the earlier version, and what its libraries were is there for the new one.
        assert.deepEqual(
          asked.map((address) => address.split("/").at(-1)),
          [second.list.commit, `exe.${process.platform}-${process.arch}-12.0.0.tgz`],
        );
        assert.ok(existsSync(join(app.places.folder, ".pnpm-store/v11/files/00/library")));

        // The next update takes them along again, with what she has changed since.
        const LATER: Files = { "packages/server/src/new/later.ts": "hers, too\n" };
        put(app.places.folder, LATER);
        serve(third);
        const later = await run(userData, third, app.shell.settings);
        await later.settled();
        assert.deepEqual([later.starts, later.told, later.questions], [["built-in", "copy"], [], []]);
        const both = lines({ 2: "her line 2", 5: "a later line 5", 9: "their line 9" });
        assert.ok(has(later.places.folder, { ...FITTED, ...LATER, [SERVER_FILE]: both }));
        await onlyNew(userData, later.places);

        // An update over several versions, and a copy that nobody changed.
        for (const [changes, expected] of [
          [FITS, { ...FITTED, [SERVER_FILE]: both }],
          [{}, { [SERVER_FILE]: third.files[SERVER_FILE] }],
        ] as [Files, Files][]) {
          const old = await changedCopy(changes);
          serve(third);
          const over = await run(old.userData, third);
          await over.settled();
          assert.deepEqual([over.starts, over.told], [["built-in", "copy"], []]);
          assert.ok(has(over.places.folder, expected));
          await onlyNew(old.userData, over.places);
        }
      },
    },
    {
      name: "offline or cancelled, an update is told once, asked for once in a run, and tried again at the next start",
      run: async () => {
        const { userData, places } = await changedCopy(FITS);
        const before = snapshot(dirname(places.folder));
        offline();
        let app = await run(userData, second);
        await app.settled();
        const why = "GitHub could not be reached. Check the internet connection, then try again.";
        assert.deepEqual(app.told, [
          {
            message: BUILT_IN,
            detail: `${why} Source mode is on, and the changes are still in ${places.folder}. The app tries again the next time it starts. The log.`,
          },
        ]);
        assert.equal(app.mode.state().problem.message, why);
        app.start();
        await app.settled();
        assert.deepEqual(
          [app.starts, asked.length],
          [["built-in", "built-in"], 1],
          "another start of the server asks nothing",
        );
        app = await run(userData, second, app.shell.settings);
        await app.settled();
        assert.deepEqual([asked.length, app.told], [2, []], "it was tried again, and told before");
        // Asked for in Settings or by Professor Mari, it is told each time.
        assert.equal((await app.mode.rebuild()).outcome, "failed");
        assert.deepEqual([asked.length, app.told.length], [3, 1]);
        assert.deepEqual(
          [inside(userData), snapshot(dirname(places.folder))],
          [[basename(places.folder), basename(places.own)], before],
        );

        serve(second);
        app = await run(userData, second, app.shell.settings);
        app.shell.cancelAt = /^Putting/u;
        await app.settled();
        assert.deepEqual([app.starts, app.told.length], [["built-in"], 1]);
        assert.match(
          app.told[0].detail,
          /^The update of the copy of the source was cancelled\. Source mode is on, .* The app tries again/u,
        );
        app.start();
        await app.settled();
        assert.deepEqual([app.starts, app.shell.titles.length], [["built-in", "built-in"], 1]);
        assert.deepEqual(without(snapshot(dirname(places.folder)), /^3\.1\.0/u), before);
        // Cancelled once the changes are in the new copy, that one stays, and the next start goes on with it.
        app = await run(userData, second, app.shell.settings);
        app.shell.cancelAt = /^Building/u;
        await app.settled();
        assert.deepEqual([app.starts, app.told], [["built-in"], []], "told before");
        assert.equal(readRecord(app.places)?.problem?.reason, "cancelled");
        assert.ok(isWhole(places, FITS) && has(app.places.folder, FITTED));
        asked.length = 0;
        app = await run(userData, second, app.shell.settings);
        await app.settled();
        assert.deepEqual([app.starts, asked], [["built-in", "copy"], []]);
        await onlyNew(userData, app.places);
      },
    },
    {
      name: "with source mode off nothing is downloaded, and turned on later it brings the changes along",
      run: async () => {
        const { userData } = await changedCopy(FITS);
        serve(second);
        const app = await run(userData, second, { sourceMode: false });
        await sleep(20);
        assert.deepEqual([app.starts, asked, app.shell.titles], [["built-in"], [], []]);
        const { detail } = app.mode.question("on");
        assert.match(detail, /The changes in the copy from version 3\.0\.0 come along\./u);
        assert.doesNotMatch(detail, /leaves them out/u);
        assert.deepEqual(await app.mode.turnOn(), { outcome: "done", running: true });
        assert.ok(has(app.places.folder, FITTED));
        await onlyNew(userData, app.places);
      },
    },
    {
      name: "what does not fit is offered to be left out, and what was left out is still there after the next update",
      run: async () => {
        const hers = lines({ 5: "her line 5" });
        const { userData, places } = await changedCopy({ ...FITS, [CLASH]: hers });
        serve(second);
        const app = await run(userData, second);
        app.shell.accepts = true;
        await app.settled();
        assert.equal(app.questions.length, 1);
        assert.match(
          app.questions[0],
          /The app put nothing in place\. .*Accept turns it on again without the changes to these files/su,
        );
        assert.deepEqual([app.starts, app.told], [["built-in", "copy"], []]);
        assert.deepEqual([app.shell.settings.sourceMode, app.shell.settings.sourceLeftOut], [true, undefined]);
        assert.ok(has(app.places.folder, { ...FITTED, [CLASH]: second.files[CLASH] }));
        await until(() => !readRecord(app.places)?.before, "the update is over");
        assert.ok(isWhole(places, { ...FITS, [CLASH]: hers }), "the earlier copy stays");

        // She makes one of them again, and the other files wait for the next version with her.
        const left = `${LEFT_OUT}/${basename(places.folder)}/changed/${CLASH}`;
        const again = lines({ 5: "her line 5, again" });
        put(app.places.folder, { [CLASH]: again });
        const list = readList(app.places.own)!;
        assert.ok(!(await changesIn(app.places.folder, list)).some(({ path }) => path.startsWith(LEFT_OUT)));
        serve(third);
        const later = await run(userData, third, app.shell.settings);
        await later.settled();
        assert.deepEqual([later.starts, later.told, later.questions], [["built-in", "copy"], [], []]);
        assert.ok(has(later.places.folder, { [CLASH]: again, [left]: hers }));
        assert.equal(later.mode.state().leftOut, join(later.places.folder, LEFT_OUT));
        await until(() => !readRecord(later.places)?.before, "the update is over");
        const names = [places, later.places].flatMap(({ folder, own }) => [basename(folder), basename(own)]);
        assert.deepEqual(inside(userData), names, "only the copy whose changes are all in the new one is gone");
        assert.ok(isWhole(places, { ...FITS, [CLASH]: hers }));

        // Another file that does not fit by then is asked about again.
        const other = await changedCopy({ [CLASH]: hers });
        serve(second);
        const known = { commit: second.list.commit, copy: basename(other.places.folder), files: [SERVER_FILE] };
        const asks = await run(other.userData, second, { sourceMode: false, sourceLeftOut: known });
        await asks.mode.turnOn();
        assert.deepEqual([asks.questions.length, asks.starts, asks.mode.state().on], [1, ["built-in"], false]);
        assert.deepEqual((asks.shell.settings as any).sourceLeftOut.files, [CLASH]);
      },
    },
    {
      name: "without the archive of the earlier version, or with a damaged one, only what the app did not change fits",
      run: async () => {
        const removed = "packages/server/src/she-removed-they-changed.ts";
        for (const damage of ["gone", "cut"]) {
          const { userData, places } = await changedCopy(FITS, [removed]);
          if (damage === "gone") rmSync(places.archive);
          else writeFileSync(places.archive, first.archive.subarray(0, 400));
          serve(second);
          const app = await run(userData, second);
          app.shell.accepts = true;
          await app.settled();
          assert.match(app.questions[0], new RegExp(`version 3\\.1\\.0: ${SERVER_FILE}, ${removed}\\. The app`, "u"));
          assert.ok(has(places.folder, FITS));
          // There is no file to keep of the removed one, and the changed one has no original: the list names both.
          const left = join(app.places.folder, LEFT_OUT, basename(places.folder));
          assert.deepEqual(Object.keys(snapshot(left)).sort(), [`changed/${SERVER_FILE}`, "files.json"]);
          assert.deepEqual(JSON.parse(read(left, "files.json")), {
            [SERVER_FILE]: { change: "changed", original: "not available" },
            [removed]: { change: "removed", original: "not available" },
          });
        }
      },
    },
    {
      name: "an earlier copy whose list cannot be read stops an update, and moved away it does not",
      run: async () => {
        for (const damage of ["gone", "cut", "empty"]) {
          const { userData, places } = await changedCopy(FITS);
          if (damage === "gone") rmSync(places.list);
          else if (damage === "empty") writeFileSync(places.list, JSON.stringify({ files: {} }));
          else writeFileSync(places.list, readFileSync(places.list).subarray(0, 400));
          const before = snapshot(dirname(places.folder));
          serve(second);
          const app = await run(userData, second);
          await app.settled();
          assert.deepEqual([app.starts, app.questions, app.shell.titles], [["built-in"], [], []]);
          const says = `The app cannot tell what was changed in the copy from version 3.0.0,`;
          const how = `move ${places.folder} and the folder beside it with the same name and .tools at the end`;
          assert.deepEqual(
            app.told.map(({ message, detail }) => [message, detail.startsWith(says), detail.includes(how)]),
            [[BUILT_IN, true, true]],
          );
          assert.equal(app.mode.state().problem?.reason, "no-earlier-list");
          const again = await run(userData, second, app.shell.settings);
          await again.settled();
          assert.deepEqual([again.starts, again.told], [["built-in"], []], "it is told once");
          assert.equal((await again.mode.rebuild()).outcome, "failed");
          assert.ok(again.told[0].detail.startsWith(says));

          again.mode.turnOff();
          const { detail } = again.mode.question("on");
          assert.ok(detail.includes(how) && !/come along|download|free space|ten minutes/u.test(detail), detail);
          assert.equal((await again.mode.turnOn()).outcome, "failed");
          assert.ok(again.told[1].detail.startsWith(says));
          assert.deepEqual([asked, snapshot(dirname(places.folder))], [[], before], "nothing is asked for or written");

          renameSync(places.folder, join(userData, "moved away"));
          renameSync(places.own, join(userData, "moved away.tools"));
          // One of a version before that, in the same state, is told about too.
          const older = join(userData, "source/2.9.0-ffffffff");
          const record = { version: "2.9.0", commit: "f".repeat(40), state: "ready" };
          put(older, { "package.json": "{}", "../2.9.0-ffffffff.tools/copy.json": JSON.stringify(record) });
          const last = await run(userData, second, { ...again.shell.settings, sourceMode: true });
          assert.deepEqual(
            [last.starts, last.told.length, last.told[0]?.detail.includes(`move ${older} and`)],
            [["built-in"], 1, true],
          );
          rmSync(older, { recursive: true });
          assert.deepEqual(await again.mode.turnOn(), { outcome: "done", running: true });
          assert.ok(has(again.places.folder, { [SERVER_FILE]: second.files[SERVER_FILE] }));
        }
      },
    },
    {
      name: "a change that the new version cannot be built or started with is repaired in the new copy",
      run: async () => {
        for (const by of ["an update", "the switch"]) {
          const { userData, places } = await changedCopy({ ...FITS, "pnpm-lock.yaml": lockfile("\nhers: true\n") });
          serve(second);
          const app = await run(userData, second, { sourceMode: by === "an update" });
          app.shell.breaksBuild = true;
          if (by === "the switch") await app.mode.turnOn();
          await app.settled();
          // Source mode is on, and a server that starts now hears where the copy is.
          assert.deepEqual(
            [app.starts, app.heard],
            [
              ["built-in", "built-in"],
              [null, app.places.folder],
            ],
            by,
          );
          assert.equal(app.shell.settings.sourceMode, true);
          assert.equal(app.told.length, 1);
          assert.match(
            app.told[0].detail,
            /could not be built\. Source mode is on\. If a change does not work .* repair it in the copy/u,
          );
          assert.equal(app.mode.state().problem.reason, "build");
          assert.ok(isWhole(places, FITS) && has(app.places.folder, FITTED));

          // The next start does not build it again by itself, and stays quiet.
          const next = await run(userData, second, app.shell.settings);
          await sleep(20);
          assert.deepEqual([next.starts, next.told, next.shell.titles], [["built-in"], [], []]);
          // The repair takes two changes out. Nothing but the earlier copy has them now, so that one stays.
          put(next.places.folder, { [SERVER_FILE]: second.files[SERVER_FILE] });
          rmSync(join(next.places.folder, "packages/server/src/new/added.ts"));
          assert.deepEqual(await next.mode.rebuild(), { outcome: "done", running: true });
          await until(() => !readRecord(next.places)?.before, "the update is over");
          assert.ok(isWhole(places, FITS));
          const { version, commit } = second.list;
          assert.deepEqual(readRecord(next.places), { version, commit, state: "ready" });
        }
      },
    },
    {
      name: "the earlier copy goes only once the new one ran at the first try, and only if nobody changed it meanwhile",
      run: async () => {
        const { userData, places } = await changedCopy(FITS);
        serve(second);
        const app = await run(userData, second);
        // The copy's server never gets ready: it stops twice.
        const { restartServer } = app.shell;
        app.shell.restartServer = async () => {
          app.shell.restartServer = restartServer;
          const real = app.shell.whenServerReady;
          const waits: (() => void)[] = [];
          app.shell.whenServerReady = (action) => void waits.push(action);
          for (const _ of [1, 2]) {
            assert.ok(app.mode.toStart(), "the copy starts");
            app.mode.stoppedEarly(false, 3, "");
          }
          assert.equal(app.mode.toStart(), null);
          app.shell.whenServerReady = real;
          for (const action of waits) action();
        };
        await app.settled();
        await sleep(20);
        assert.deepEqual([app.told.length, readRecord(app.places)?.problem?.reason], [1, "stopped"]);
        assert.ok(isWhole(places, FITS) && has(app.places.folder, FITTED));

        // It can have been repaired by taking a change out, so the earlier copy stays once it runs.
        let next = await run(userData, second, app.shell.settings);
        assert.deepEqual(await next.mode.rebuild(), { outcome: "done", running: true });
        await until(() => !readRecord(next.places)?.before, "the update is over");
        assert.ok(isWhole(places, FITS));

        const other = await changedCopy(FITS);
        serve(second);
        const cut = await run(other.userData, second);
        cut.shell.cancelAt = /^Building/u;
        await cut.settled();
        put(other.places.folder, { "packages/server/src/new/added.ts": "changed since\n" });
        next = await run(other.userData, second, cut.shell.settings);
        await next.settled();
        assert.deepEqual(next.starts, ["built-in", "copy"]);
        await until(() => !readRecord(next.places)?.before, "the update is over");
        assert.equal(read(other.places.folder, "packages/server/src/new/added.ts"), "changed since\n");
        assert.ok(readRecord(other.places) && existsSync(other.places.archive));

        // In the first minute of the new copy's server the earlier copy is still there. Closed by then, the app removes it
        // after its next start.
        early(60_000);
        let minute = await changedCopy(FITS);
        serve(second);
        let soon = await run(minute.userData, second);
        await soon.settled();
        await sleep(20);
        assert.deepEqual(soon.starts, ["built-in", "copy"]);
        assert.ok(isWhole(minute.places, FITS) && readRecord(soon.places)?.before);
        early(1);
        await onlyNew(minute.userData, (await run(minute.userData, second, soon.shell.settings)).places);
        // A server that was ready and stops twice in that minute: the earlier copy stays, and the record says so at once.
        early(60_000);
        minute = await changedCopy(FITS);
        serve(second);
        soon = await run(minute.userData, second);
        await soon.settled();
        soon.mode.stoppedEarly(true, 1, "");
        soon.start();
        assert.equal(readRecord(soon.places)?.broke, undefined, "once is not enough");
        const waits: (() => void)[] = [];
        const { whenServerReady } = soon.shell;
        soon.shell.whenServerReady = (action) => void waits.push(action);
        soon.mode.stoppedEarly(true, 1, "");
        const { state, broke } = readRecord(soon.places)!;
        assert.deepEqual([state, broke], ["ready", true], "before the built-in Engine is ready");
        soon.shell.whenServerReady = whenServerReady;
        soon.start();
        for (const action of waits) action();
        assert.deepEqual(soon.starts, ["built-in", "copy", "copy", "built-in"]);
        assert.equal(readRecord(soon.places)?.problem?.reason, "stopped");
        assert.ok(isWhole(minute.places, FITS) && has(soon.places.folder, FITTED));
        early(1);
        soon = await run(minute.userData, second, soon.shell.settings);
        assert.deepEqual(await soon.mode.rebuild(), { outcome: "done", running: true });
        await until(() => !readRecord(soon.places)?.before, "the update is over");
        assert.ok(isWhole(minute.places, FITS));

        // The log names the folder that stays, and the reason.
        for (const [from, why] of [
          [{ taken: "others" }, /^it was changed since/u],
          [{ broke: true as const }, /did not build or start at first/u],
          [{ leftOut: [CLASH] }, /did not fit/u],
        ] as const) {
          writeRecord(next.places, {
            ...readRecord(next.places)!,
            before: basename(other.places.folder),
            ...from,
          } as any);
          const { gone, kept } = await removeEarlier(next.places);
          assert.deepEqual([gone, kept?.folder], [[], other.places.folder]);
          assert.match(kept!.why, why);
        }
      },
    },
    {
      name: "a copy that is newer than the app is left alone, and of several earlier ones the highest version counts",
      run: async () => {
        const newer = await changedCopy(FITS, [], second);
        const before = snapshot(dirname(newer.places.folder));
        serve(first);
        const app = await run(newer.userData, first);
        await sleep(20);
        assert.deepEqual([app.starts, asked, app.shell.titles], [["built-in"], [], []]);
        assert.deepEqual(
          app.told.map(({ message }) => message),
          [BUILT_IN],
        );
        assert.match(
          app.told[0].detail,
          /^The copy of the source is from version 3\.1\.0, and this app is version 3\.0\.0\./u,
        );
        assert.doesNotMatch(app.mode.question("on").detail, /come along/u);
        assert.deepEqual(snapshot(dirname(newer.places.folder)), before);

        const { userData } = await changedCopy({ [SERVER_FILE]: lines({ 2: "too old" }) });
        cpSync(newer.places.folder, join(userData, "source", basename(newer.places.folder)), { recursive: true });
        cpSync(newer.places.own, join(userData, "source", basename(newer.places.own)), { recursive: true });
        serve(third);
        const later = await run(userData, third);
        await later.settled();
        assert.deepEqual([later.starts, later.questions], [["built-in", "copy"], []]);
        assert.match(read(later.places.folder, SERVER_FILE), /her line 2/u);
      },
    },
    {
      name: "a link in the copy does not come along, and is not followed",
      run: async () => {
        const { userData, places } = await changedCopy(FITS);
        const outside = join(userData, "outside");
        put(outside, { "secret.txt": "the person's\n" });
        try {
          symlinkSync(outside, join(places.folder, "packages/linked"), "junction");
        } catch (error) {
          console.log(`skipped: this system makes no link (${error})`);
          return;
        }
        serve(second);
        const app = await run(userData, second);
        app.shell.accepts = true;
        await app.settled();
        assert.match(app.questions[0], /do not fit version 3\.1\.0: packages\/linked\./u);
        assert.deepEqual(app.starts, ["built-in", "copy"]);
        assert.ok(!existsSync(join(app.places.folder, "packages/linked")));
        const note = `${LEFT_OUT}/${basename(places.folder)}/changed/packages/linked`;
        assert.ok(read(app.places.folder, note).startsWith("A link to "));
        const kinds = JSON.parse(read(app.places.folder, `${LEFT_OUT}/${basename(places.folder)}/files.json`));
        assert.deepEqual(kinds, { "packages/linked": { change: "link" } });
        assert.equal(read(outside, "secret.txt"), "the person's\n");
      },
    },
    {
      name: "wherever an update ends, the changes are whole on the disk, and the next start finishes it",
      run: async () => {
        const hers: Files = { [SERVER_FILE]: FITS[SERVER_FILE], "packages/server/src/new/added.ts": "hers\n" };
        const fitted = { ...hers, [SERVER_FILE]: FITTED[SERVER_FILE] };
        const clash = lines({ 5: "her line 5" });
        const goThrough = async (what: string, changes: Files, settings: Record<string, unknown>) => {
          const start = await changedCopy(changes, [], small);
          const leftOut = CLASH in changes;
          let saved = settings;
          /** A start of the app, and the switch when source mode is off, up to the end of what that begins. */
          const update = async (userData: string) => {
            const app = await run(userData, next, saved);
            app.shell.saveSettings = () => (disk.died || (saved = { ...app.shell.settings }), null);
            if (!saved.sourceMode) await app.mode.turnOn();
            await app.settled();
            // What removes the earlier copy goes on beside the server.
            await until(() => disk.died || !readRecord(app.places)?.before, "the update is over");
            return app;
          };
          let steps = 0;
          for (let died = true; died; steps++) {
            const at = `${what}, after ${steps} steps`;
            const userData = person();
            cpSync(start.userData, userData, { recursive: true });
            const [old, places] = [small, next].map(({ list }) => copyPlaces(join(userData, "source"), list));
            serve(next);
            saved = settings;
            Object.assign(disk, { left: steps, died: false });
            await update(userData).catch((error) => assert.equal(error.code, "EGONE"));
            ({ died } = disk);
            const isDone = !!readRecord(places) && has(places.folder, fitted);
            assert.ok(isWhole(old, changes) || (isDone && !leftOut), at);
            Object.assign(disk, { left: Infinity, died: false });
            const app = await update(userData);
            assert.equal(app.starts.at(-1), "copy", `${at}: the new copy runs in the end`);
            assert.ok(has(places.folder, fitted), at);
            if (!leftOut) await onlyNew(userData, places);
            else {
              assert.ok(isWhole(old, changes), at);
              assert.equal(read(places.folder, `${LEFT_OUT}/${basename(old.folder)}/changed/${CLASH}`), clash);
            }
            rmSync(userData, { recursive: true, force: true });
          }
          assert.ok(steps > 30, `${what}: ${steps} steps`);
        };
        await onThatDisk(async () => {
          await goThrough("everything fits", hers, { sourceMode: true });
          const known = { commit: next.list.commit, copy: basename(copyPlaces("", small.list).folder), files: [CLASH] };
          const settings = { sourceMode: false, sourceLeftOut: known };
          await goThrough("one file is left out", { ...hers, [CLASH]: clash }, settings);
        });
      },
    },
  ]);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
