// Attaching the desktop app's files to a release (desktop/attach-release.mjs), with a stand-in for GitHub's CLI on PATH.
// An installed app that finds an update file downloads the installer it names, so an update file must never be on a
// release before its installer.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { runNamedCases } from "../fixtures/named-cases.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
const tag = `v${version}`;
const temp = mkdtempSync(join(tmpdir(), "attach-release-"));

// ── The stand-in for gh ──
// Node itself under the name gh, because Windows starts only a real program by its name alone. NODE_OPTIONS loads this
// module into it. In every other Node process of the run it does nothing.
const standIn = join(temp, "stand-in.mjs");
writeFileSync(
  standIn,
  `import { appendFileSync, copyFileSync, existsSync, readdirSync, readFileSync, rmSync, writeSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename, join } from "node:path";
if (process.argv0 === "gh") {
  const [verb, , given, ...options] = process.argv.slice(2);
  const { GH_RELEASE: release, GH_CALLS: calls, GH_FAILS: fails, GH_UNFINISHED: unfinished } = process.env;
  const name = basename(given);
  const there = readdirSync(release);
  appendFileSync(calls, JSON.stringify({ verb, name, options, there }) + "\\n");
  const fail = (why) => {
    writeSync(2, why + "\\n");
    process.exit(1);
  };
  if (verb === "view") {
    const assets = there.map((name) =>
      name === unfinished
        ? { name, state: "starter", digest: null }
        : {
            name,
            state: "uploaded",
            digest: "sha256:" + createHash("sha256").update(readFileSync(join(release, name))).digest("hex"),
          },
    );
    writeSync(1, JSON.stringify({ assets }));
  } else if (verb === "delete-asset") {
    if (!there.includes(name)) fail("asset not found");
    rmSync(join(release, name));
  } else if (verb === "upload") {
    if (name === fails) fail("HTTP 502");
    if (there.includes(name) && !options.includes("--clobber")) fail("asset under the same name already exists");
    copyFileSync(given, join(release, name));
  } else fail("unknown command " + verb);
  process.exit(0);
}
`,
  "utf8",
);
const bin = join(temp, "bin");
mkdirSync(bin);
if (process.platform === "win32") copyFileSync(process.execPath, join(bin, "gh.exe"));
else symlinkSync(process.execPath, join(bin, "gh"));

// ── A run's files ──
const named = (rest: string) => `Marinara-Engine-${version}-${rest}`;
/** The source of the spelling dictionaries, which the Linux and the Windows app carry: the same archive for both. */
const SOURCE = named("spelling-dictionaries-source.zip");
const systems = {
  "linux-x64": {
    files: [named("linux-x64.AppImage"), named("linux-x64.deb"), SOURCE],
    updateFile: "latest-linux.yml",
  },
  "windows-x64": {
    files: [named("windows-x64.exe"), named("windows-x64.exe.blockmap"), SOURCE],
    updateFile: "latest.yml",
  },
  "macos-arm64": {
    files: ["dmg", "zip", "zip.blockmap"].map((extension) => named(`macos-arm64.${extension}`)),
    updateFile: "latest-arm64-mac.yml",
  },
  "macos-x64": {
    files: ["dmg", "zip", "zip.blockmap"].map((extension) => named(`macos-x64.${extension}`)),
    updateFile: "latest-x64-mac.yml",
  },
};
type System = keyof typeof systems;

/** What the workflow's jobs hand over for a system: its installers, its block map, its update file and the source. */
function writeSystem(folder: string, system: System, of = version) {
  const { files, updateFile } = systems[system];
  mkdirSync(join(folder, system), { recursive: true });
  const entries: string[] = [];
  for (const file of files.filter((name) => !name.endsWith(".blockmap"))) {
    if (file === SOURCE) {
      writeFileSync(join(folder, system, file), "the same bytes in every run");
      continue;
    }
    const bytes = randomBytes(2_000);
    writeFileSync(join(folder, system, file), bytes);
    if (files.includes(`${file}.blockmap`)) {
      const map = { files: [{ sizes: [1_500, 500] }] };
      writeFileSync(join(folder, system, `${file}.blockmap`), gzipSync(JSON.stringify(map)));
    }
    // electron-builder does not list the dmg, which is signed after the update file is written.
    if (file.endsWith(".dmg")) continue;
    const sha512 = createHash("sha512").update(bytes).digest("base64");
    entries.push(`  - url: ${file}`, `    sha512: ${sha512}`, `    size: ${bytes.length}`);
    if (file.endsWith(".AppImage")) entries.push("    blockMapSize: 100");
  }
  const text = [`version: ${of}`, "files:", ...entries, "releaseDate: '2026-12-25T00:00:00.000Z'", ""].join("\n");
  writeFileSync(join(folder, system, updateFile), text, "utf8");
}

/** A folder with these systems, and an empty release to attach them to. */
function start(...names: System[]) {
  const place = mkdtempSync(join(temp, "case-"));
  const [folder, release, calls] = [join(place, "files"), join(place, "release"), join(place, "calls.jsonl")];
  mkdirSync(folder);
  mkdirSync(release);
  for (const system of names) writeSystem(folder, system);
  const run = (args: string[], env: Record<string, string> = {}) => {
    writeFileSync(calls, "", "utf8");
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [join(root, "desktop", "attach-release.mjs"), folder, ...args],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          GITHUB_ACTIONS: "",
          GITHUB_STEP_SUMMARY: "",
          PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
          NODE_OPTIONS: `--import=${pathToFileURL(standIn).href}`,
          GH_RELEASE: release,
          GH_CALLS: calls,
          ...env,
        },
      },
    );
    const called = readFileSync(calls, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { verb: string; name: string; options: string[]; there: string[] });
    return { status, output: `${stdout}${stderr}`, called, changes: called.filter(({ verb }) => verb !== "view") };
  };
  const onRelease = () => readdirSync(release).sort();
  const same = (system: System, file: string) =>
    readFileSync(join(folder, system, file)).equals(readFileSync(join(release, file)));
  return { folder, release, run, onRelease, same };
}

const everyFile = (...names: System[]) =>
  [...new Set(names.flatMap((system) => [...systems[system].files, systems[system].updateFile]))].sort();

try {
  await runNamedCases([
    {
      name: "each system's update file goes up when all its other files are on the release",
      run: () => {
        const all = Object.keys(systems) as System[];
        const { run, onRelease } = start(...all);
        const { status, output, changes } = run(["--tag", tag]);
        assert.equal(status, 0, output);
        assert.deepEqual(onRelease(), everyFile(...all));
        for (const system of all) {
          const { files, updateFile } = systems[system];
          const upload = changes.find(({ name }) => name === updateFile);
          for (const file of files) assert.ok(upload?.there.includes(file), `${file} was there before ${updateFile}`);
        }
        const [source, ...later] = changes.filter(({ name }) => everyFile("linux-x64", "windows-x64").includes(name));
        assert.equal(source.name, SOURCE, "the dictionaries' source goes up before the installers that carry them");
        assert.ok(!later.some(({ name }) => name === SOURCE), "Linux and Windows share one archive");
      },
    },
    {
      name: "an upload that fails leaves the system without its update file, and the next system still goes up",
      run: () => {
        const { run, onRelease } = start("macos-arm64", "macos-x64");
        const [dmg, zip, blockMap] = systems["macos-arm64"].files;
        const { status, output } = run(["--tag", tag], { GH_FAILS: blockMap });
        assert.equal(status, 1, output);
        assert.deepEqual(onRelease(), [dmg, zip, ...everyFile("macos-x64")].sort());
      },
    },
    {
      name: "a system with a missing, unknown or changed file uploads nothing, and a complete one beside it goes up",
      run: () => {
        const { folder, run, onRelease } = start("linux-x64", "windows-x64", "macos-arm64", "macos-x64");
        writeFileSync(join(folder, "windows-x64", systems["windows-x64"].files[0]), randomBytes(2_000));
        rmSync(join(folder, "macos-arm64", systems["macos-arm64"].files[0]));
        writeFileSync(join(folder, "macos-x64", named("macos-x64.pkg")), "not in the list");
        const { status, output } = run(["--tag", tag]);
        assert.equal(status, 1, output);
        assert.deepEqual(onRelease(), everyFile("linux-x64"));
        assert.match(output, /windows-x64: not attached, because latest\.yml does not fit the files/u);
        assert.match(output, /macos-arm64: not attached, because \S+\.dmg is missing/u);
        assert.match(output, /macos-x64: not attached, because a release does not carry \S+\.pkg/u);
      },
    },
    {
      name: "a Linux or Windows system without the dictionaries' source uploads nothing, and neither does one whose source fails",
      run: () => {
        const { folder, run, onRelease } = start("linux-x64", "windows-x64");
        rmSync(join(folder, "linux-x64", SOURCE));
        rmSync(join(folder, "windows-x64", SOURCE));
        const [plan, attached] = [run([]), run(["--tag", tag])];
        assert.equal(plan.status, 1, plan.output);
        assert.equal(attached.status, 1, attached.output);
        for (const system of ["linux-x64", "windows-x64"]) {
          assert.ok(
            plan.output.includes(`${system}: could not be attached, because ${SOURCE} is missing`),
            plan.output,
          );
          assert.ok(attached.output.includes(`${system}: not attached, because ${SOURCE} is missing`), attached.output);
        }
        writeSystem(folder, "linux-x64");
        assert.equal(run(["--tag", tag], { GH_FAILS: SOURCE }).status, 1);
        assert.deepEqual(onRelease(), []);
      },
    },
    {
      name: "a system whose update file is there is left alone, and replace takes that file off first",
      run: () => {
        const { folder, release, run, onRelease, same } = start("linux-x64");
        assert.equal(run(["--tag", tag]).status, 0);
        // The same system from a later run, whose installers differ.
        writeSystem(folder, "linux-x64");
        const again = run(["--tag", tag]);
        assert.equal(again.status, 0, again.output);
        assert.match(again.output, /linux-x64: left alone/u);
        assert.deepEqual(again.changes, []);

        // Someone took the dictionaries' source off the release.
        rmSync(join(release, SOURCE));
        const lost = run(["--tag", tag]);
        assert.equal(lost.status, 0, lost.output);
        assert.deepEqual(
          lost.changes.map(({ verb, name }) => [verb, name]),
          [["upload", SOURCE]],
          "it comes back, and the installers and the update file are not touched",
        );

        const replaced = run(["--tag", tag, "--replace"]);
        assert.equal(replaced.status, 0, replaced.output);
        const [first, ...uploads] = replaced.changes;
        assert.deepEqual([first.verb, first.name], ["delete-asset", "latest-linux.yml"]);
        assert.equal(uploads.at(-1)?.name, "latest-linux.yml");
        assert.deepEqual(onRelease(), everyFile("linux-x64"));
        for (const file of everyFile("linux-x64")) assert.ok(same("linux-x64", file), `${file} is the new one`);

        // A replacement that fails halfway leaves no update file for the mixed installers.
        writeSystem(folder, "linux-x64");
        assert.equal(run(["--tag", tag, "--replace"], { GH_FAILS: named("linux-x64.deb") }).status, 1);
        assert.ok(!onRelease().includes("latest-linux.yml"));
      },
    },
    {
      name: "what an interrupted run left is completed, and other files are replaced only when asked",
      run: () => {
        const { folder, release, run, onRelease, same } = start("linux-x64");
        const [appImage, deb] = systems["linux-x64"].files;
        assert.equal(run(["--tag", tag], { GH_FAILS: deb }).status, 1);
        assert.deepEqual(onRelease(), [appImage, SOURCE].sort());
        // The deb's upload stopped halfway: GitHub lists it, and nobody can download it.
        writeFileSync(join(release, deb), "half");
        const finished = run(["--tag", tag], { GH_UNFINISHED: deb });
        // The stand-in names an unfinished file for the whole run, so the script must still refuse the update file.
        assert.equal(finished.status, 1);
        assert.ok(!onRelease().includes("latest-linux.yml"));
        const last = run(["--tag", tag]);
        assert.equal(last.status, 0, last.output);
        assert.deepEqual(
          last.changes.map(({ name }) => name),
          ["latest-linux.yml"],
          "files that are there already are not uploaded again",
        );

        rmSync(join(release, "latest-linux.yml"));
        writeSystem(folder, "linux-x64");
        const refused = run(["--tag", tag]);
        assert.equal(refused.status, 1);
        assert.deepEqual(refused.changes, []);
        assert.match(refused.output, /the release has another/u);
        assert.equal(run(["--tag", tag, "--replace"]).status, 0);
        assert.ok(same("linux-x64", deb));
      },
    },
    {
      name: "a version that is not the tag's stops every system before the first upload",
      run: () => {
        const { folder, run, onRelease } = start("linux-x64", "macos-x64");
        const wrongTag = run(["--tag", "v0.0.1"]);
        assert.notEqual(wrongTag.status, 0);
        assert.deepEqual(wrongTag.called, []);
        writeSystem(folder, "macos-x64", "0.0.1");
        const wrongFile = run(["--tag", tag]);
        assert.notEqual(wrongFile.status, 0);
        assert.match(wrongFile.output, /latest-x64-mac\.yml is of version 0\.0\.1/u);
        assert.deepEqual(wrongFile.called, []);
        assert.deepEqual(onRelease(), []);
      },
    },
    {
      name: "without a tag nothing is called, and the plan names every system's files or why it is left out",
      run: () => {
        const { folder, run } = start("linux-x64");
        const summary = join(folder, "..", "summary.md");
        const { status, output, called } = run([], { GITHUB_STEP_SUMMARY: summary });
        assert.equal(status, 0, output);
        assert.deepEqual(called, []);
        for (const file of everyFile("linux-x64")) assert.ok(output.includes(file), file);
        assert.match(output, /windows-x64: left out, because .*signed.*SIGNPATH_RELEASE_SIGNING/u);
        assert.match(output, /macos-arm64: left out, because .*signed.*MACOS_RELEASE_SIGNING/u);
        assert.match(output, /macos-x64: left out/u);
        assert.ok(existsSync(summary) && readFileSync(summary, "utf8").includes("windows-x64: left out"));
        // A plan of files that could not be attached fails the run that made them.
        rmSync(join(folder, "linux-x64", systems["linux-x64"].files[1]));
        assert.equal(run([]).status, 1);
      },
    },
  ]);
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 5 });
}
