// @ts-check
// Puts the desktop app's installers and update files on the release of a tag, through GitHub's own CLI (gh). The
// Desktop Installers workflow runs it (README, "Updates"). It uses only Node's own modules and scripts of this
// checkout, because the job that may write to a release installs nothing.
//
// Usage: node attach-release.mjs <folder> [--tag v<version>] [--replace]
// The folder holds one folder for each system to attach, named as in `systems` below. Without --tag it checks the
// files, prints what a release would get and why the other systems are left out, and calls nothing.
//
// - The tag and every update file have to be of this checkout's version. If one is not, nothing at all is uploaded.
// - A system's folder has to hold exactly the files named below, and update-file.mjs --check has to pass on it.
//   Otherwise that system uploads nothing and the run fails, but the other systems go up.
// - The Linux and Windows apps carry spelling dictionaries, so the folder of each also holds the archive with their
//   source (spelling-source.mjs). It is the same archive for both, and it goes up before the installers.
// - The update file goes up last, after GitHub has every other file of the system with this file's hash. An installed
//   app that sees an update file downloads the installer it names.
// - A system whose update file is on the release already is left alone. With --replace that file is taken off the
//   release first, and it comes back last. Only the dictionaries' source is put back without --replace when the release
//   has lost it, because the installers must not stay there without it.
// - Installers without their update file are what an interrupted run left. The same files are kept and the rest is
//   added. Files with another content are replaced only with --replace.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { parseArgs } from "node:util";
import { validateReleaseTag } from "../scripts/check-release-tag.mjs";
import { sourceArchiveName } from "./spelling-source.mjs";
import { installerName, updateFileName } from "./updates.mjs";

const {
  positionals: [given],
  values: { tag, replace },
} = parseArgs({
  allowPositionals: true,
  options: { tag: { type: "string" }, replace: { type: "boolean", default: false } },
});
if (!given) throw new Error("Usage: node attach-release.mjs <folder> [--tag v<version>] [--replace]");
const folder = resolve(given);
const { version } = JSON.parse(readFileSync(join(import.meta.dirname, "../package.json"), "utf8"));
const source = sourceArchiveName(version);
if (tag !== undefined) validateReleaseTag(tag, version);

/** @param {string} platform @param {string} arch @param {string[]} extensions @param {string} leftOut */
const system = (platform, arch, extensions, leftOut) => ({
  files: [
    ...(platform === "darwin" ? [] : [source]),
    ...extensions.map((extension) => installerName(version, extension, platform, arch)),
  ],
  updateFile: updateFileName(platform, arch),
  leftOut,
});
const unsignedMac =
  "this run has no app signed with the Developer ID certificate that passed its tests, and an unsigned one never goes on a release (#11549). A tag's run signs it while the variable MACOS_RELEASE_SIGNING is true.";
/** What a release carries for each system, and why a system is not in the folder. @type {Record<string, ReturnType<typeof system>>} */
const systems = {
  "linux-x64": system("linux", "x64", ["AppImage", "deb"], "its installers did not pass their tests in this run."),
  "windows-x64": system(
    "win32",
    "x64",
    ["exe", "exe.blockmap"],
    "this run has no installer signed with SignPath Foundation's certificate that passed its tests, and an unsigned one never goes on a release (#11549). A tag's run signs it while the variable SIGNPATH_RELEASE_SIGNING is true.",
  ),
  "macos-arm64": system("darwin", "arm64", ["dmg", "zip", "zip.blockmap"], unsignedMac),
  "macos-x64": system("darwin", "x64", ["dmg", "zip", "zip.blockmap"], unsignedMac),
};

/** A line for the log and the job summary. With a level, GitHub also shows it on the run's page. */
function say(/** @type {string} */ line, /** @type {"notice" | "error" | null} */ level = null) {
  console.log(level && process.env.GITHUB_ACTIONS ? `::${level}::${line}` : line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`);
}

/** @param {string[]} args */
function gh(...args) {
  const { status, stdout, stderr, error } = spawnSync("gh", args, { encoding: "utf8" });
  if (status === 0) return stdout;
  throw new Error(`gh ${args.slice(0, 2).join(" ")} failed: ${error?.message ?? stderr.trim()}`);
}

/** The files on the release and their hashes. A file whose upload stopped halfway has none: nobody can download it. */
function filesOnRelease(/** @type {string} */ tag) {
  /** @type {{ assets: { name: string, state: string, digest?: string }[] }} */
  const { assets } = JSON.parse(gh("release", "view", tag, "--json", "assets"));
  return new Map(assets.map(({ name, state, digest }) => [name, state === "uploaded" ? String(digest) : null]));
}

/** Its SHA-256, written as GitHub writes it. */
async function digestOf(/** @type {string} */ file) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return `sha256:${hash.digest("hex")}`;
}

/** Fails unless a system's folder has every file a release needs of it. */
function checkFiles(/** @type {string} */ name) {
  const { files, updateFile } = systems[name];
  const [wanted, there] = [[...files, updateFile], readdirSync(join(folder, name))];
  const missing = wanted.filter((file) => !there.includes(file));
  const unknown = there.filter((file) => !wanted.includes(file));
  if (missing.length > 0) throw new Error(`${missing.join(" and ")} is missing`);
  if (unknown.length > 0) throw new Error(`a release does not carry ${unknown.join(" and ")}`);
  const check = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "update-file.mjs"), join(folder, name), "--check"],
    { stdio: "inherit" },
  );
  if (check.status !== 0) throw new Error(`${updateFile} does not fit the files (update-file.mjs says why above)`);
}

/** Uploads a system's files, its update file last. Returns what happened. */
async function attach(/** @type {string} */ tag, /** @type {string} */ name) {
  const { files, updateFile } = systems[name];
  const before = filesOnRelease(tag);
  const upload = (/** @type {string} */ file) =>
    gh("release", "upload", tag, join(folder, name, file), ...(before.has(file) ? ["--clobber"] : []));
  if (before.get(updateFile) && !replace) {
    if (files.includes(source) && !before.get(source)) {
      upload(source);
      if (filesOnRelease(tag).get(source) !== (await digestOf(join(folder, name, source)))) {
        throw new Error(`the release does not have this run's ${source}`);
      }
      return `${name}: ${source} was missing on the release ${tag} and is there now. The other files are left alone.`;
    }
    return `${name}: left alone, because the release has its ${updateFile} already. A run with "replace" replaces its files.`;
  }
  const digests = new Map();
  for (const file of files) digests.set(file, await digestOf(join(folder, name, file)));
  const differ = (/** @type {Map<string, string | null>} */ release) =>
    files.filter((file) => release.get(file) !== digests.get(file));
  const toUpload = differ(before);
  const others = toUpload.filter((file) => before.get(file));
  if (others.length > 0 && !replace) {
    throw new Error(`the release has another ${others.join(" and ")}. A run with "replace" replaces it`);
  }
  if (before.has(updateFile)) gh("release", "delete-asset", tag, updateFile, "--yes");
  for (const file of toUpload) upload(file);
  const wrong = differ(filesOnRelease(tag));
  if (wrong.length > 0) throw new Error(`the release does not have this run's ${wrong.join(" and ")}`);
  gh("release", "upload", tag, join(folder, name, updateFile));
  return `${name}: ${[...files, updateFile].join(", ")} are on the release ${tag}.`;
}

const present = existsSync(folder) ? readdirSync(folder) : [];
const unknown = present.filter((name) => !(name in systems));
if (unknown.length > 0)
  throw new Error(`${folder} has ${unknown.join(", ")}. The systems are ${Object.keys(systems)}.`);
if (tag !== undefined && present.length === 0) throw new Error(`${folder} has no system to attach.`);

// Before the first upload, for every system: files of another version mean the run or the tag is the wrong one.
for (const name of present) {
  const file = join(folder, name, systems[name].updateFile);
  if (!existsSync(file)) continue;
  const named = /^version: (.*)$/mu.exec(readFileSync(file, "utf8"))?.[1];
  if (named !== version) {
    throw new Error(
      `${name}: ${systems[name].updateFile} is of version ${named}, not ${version}. Nothing is uploaded.`,
    );
  }
}

if (tag === undefined)
  say(`What a release of ${version} would get from this run, the update file of each system last:`);
for (const [name, { files, updateFile, leftOut }] of Object.entries(systems)) {
  if (!present.includes(name)) {
    if (tag === undefined) say(`${name}: left out, because ${leftOut}`);
    continue;
  }
  try {
    checkFiles(name);
    if (tag === undefined) {
      const sizes = [...files, updateFile].map((file) => {
        const { size } = statSync(join(folder, name, file));
        return `${file} (${size < 2 ** 20 ? `${size} bytes` : `${(size / 2 ** 20).toFixed(1)} MiB`})`;
      });
      say(`${name}: ${sizes.join(", ")}`);
    } else {
      say(await attach(tag, name), "notice");
    }
  } catch (error) {
    const reason = /** @type {Error} */ (error).message.replace(/\s+/gu, " ");
    say(`${name}: ${tag === undefined ? "could not be attached" : "not attached"}, because ${reason}.`, "error");
    process.exitCode = 1;
  }
}
