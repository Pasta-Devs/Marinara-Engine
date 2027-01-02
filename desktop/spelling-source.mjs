// @ts-check
// Makes the archive with the source of the spelling dictionaries that the desktop app carries on Windows and Linux
// (README, "Spelling"). It goes on each release with their installers: attach-release.mjs attaches neither without it.
//
// Usage: node spelling-source.mjs <folder>
// Writes the archive into the folder. Needs Git and the root project's packages (pnpm install).
//
// The files come from Chromium's repository of dictionaries, at the revision that spelling-licenses/README.txt names for
// the pinned Electron. The revision is also the check. It is the hash of the commit, which leads to the hash of every
// file in it, and Git compares each one as it receives the files. So Git gives out what Chromium committed at that
// revision, or it fails.
//
// The same revision and licence texts give the same archive, byte for byte: the order and the dates are fixed, and it is
// packed with fflate from the lockfile, because the output of Node's own zlib can change with Node.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { dictionariesFor, dictionaryRegion, dictionarySource } from "./spelling.mjs";

const root = join(import.meta.dirname, "..");
const licenses = join(import.meta.dirname, "spelling-licenses");

/** The archive's name on a release. @param {string} version */
export const sourceArchiveName = (version) => `Marinara-Engine-${version}-spelling-dictionaries-source.zip`;

/**
 * The files a dictionary is made from: its word list, its affix rules and, where there are any, the words that Chromium
 * added.
 * @param {string} dictionary The name of the .bdic file.
 * @param {string[]} names The files in Chromium's repository. A few have a hyphen where the others have an underscore.
 */
export function sourceFiles(dictionary, names) {
  const language = dictionaryRegion(dictionary).replaceAll("-", "_");
  // German has two lists. The dictionary is made from the one for the new spelling (spelling-licenses/README.txt).
  const list = names.includes(`${language}_neu.dic`) ? `${language}_neu` : language;
  const [words, rules, added] = ["dic", "aff", "dic_delta"].map((extension) =>
    names.find((name) => name.replaceAll("-", "_") === `${list}.${extension}`),
  );
  if (!words || !rules) {
    throw new Error(`Chromium's repository has no ${list}.dic with a ${list}.aff, the source of ${dictionary}.`);
  }
  return added ? [words, rules, added] : [words, rules];
}

/**
 * Fetches the source of every dictionary for some languages and packs it.
 * @param {string} address The repository and the revision, as spelling-licenses/README.txt names them.
 * @param {string[]} languages
 */
export function sourceArchive(address, languages) {
  const [repository, revision] = address.split("/+/");
  const folder = mkdtempSync(join(tmpdir(), "marinara-spelling-source-"));
  const git = (/** @type {string[]} */ args, input = "") => {
    const options = { input, maxBuffer: 2 ** 28 };
    const { status, stdout, stderr, error } = spawnSync("git", ["--git-dir", folder, ...args], options);
    if (status === 0) return stdout;
    const reason = error?.message ?? stderr.toString("utf8").trim();
    throw new Error(`The source of the spelling dictionaries could not be fetched and checked (${address}): ${reason}`);
  };
  /**
   * Files of the revision and their bytes. They are asked for by the revision's own hash, never by a name such as
   * FETCH_HEAD, so nothing else can be read. Git answers with a line for each file ("<hash> blob <size>") and its bytes.
   * @param {string[]} names
   * @returns {[string, Uint8Array][]}
   */
  const read = (names) => {
    const answer = git(["cat-file", "--batch"], names.map((name) => `${revision}:${name}\n`).join(""));
    let at = 0;
    return names.map((name) => {
      const start = answer.indexOf("\n", at) + 1;
      const size = Number(/ blob (\d+)\n$/u.exec(answer.toString("utf8", at, start))?.[1]);
      if (Number.isNaN(size)) throw new Error(`There is no file ${name} at ${address}.`);
      at = start + size + 1;
      return [name, answer.subarray(start, start + size)];
    });
  };
  try {
    git(["init", "--quiet", "--bare"]);
    git(["fetch", "--quiet", "--depth=1", repository, revision]);
    const names = git(["ls-tree", "--name-only", revision]).toString("utf8").split("\n");
    const sources = languages
      .flatMap((language) => dictionariesFor(language, names))
      .map((dictionary) => ({ dictionary, files: sourceFiles(dictionary, names) }));
    if (sources.length === 0) throw new Error(`There is no spelling dictionary at ${address}.`);

    const readme = [
      "The source of the spelling dictionaries in Marinara Engine's desktop app for Windows and Linux",
      "",
      "These .dic files (word lists), .aff files (affix rules) and .dic_delta files (the words that Chromium added) are",
      "from Chromium's repository of dictionaries. They are unchanged, at this revision:",
      "",
      address,
      "",
      "Each .bdic file in the app is made from these files with Chromium's program convert_dict:",
      "",
      ...sources.map(({ dictionary, files }) => `  ${dictionary.padEnd(26)}${files.join(", ")}`),
      "",
      "The licenses folder is the one that the app has beside its dictionaries. The README.txt in it says which licence each",
      "dictionary has.",
      "",
    ].join("\n");
    // LICENSE and the COPYING files, which the app gets with the dictionaries, are in the repository too.
    const texts = names.filter((name) => /^(?:LICENSE$|COPYING)/u.test(name));
    /** @type {Record<string, Uint8Array>} */
    const files = {
      "README.txt": Buffer.from(readme),
      ...Object.fromEntries(read(texts).map(([name, bytes]) => [`licenses/${name}`, bytes])),
      ...Object.fromEntries(
        readdirSync(licenses)
          .sort()
          .map((name) => [`licenses/${name}`, readFileSync(join(licenses, name))]),
      ),
      ...Object.fromEntries(read(sources.flatMap((source) => source.files))),
    };
    const { zipSync } = createRequire(join(root, "packages/server/package.json"))("fflate");
    /** @type {Uint8Array} */
    const archive = zipSync({ "spelling-dictionaries-source": files }, { level: 9, mtime: new Date(1980, 0, 1) });
    const size = Object.values(files).reduce((sum, { length }) => sum + length, 0);
    return { archive, readme, count: Object.keys(files).length, size };
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

if (import.meta.main) {
  if (!process.argv[2]) throw new Error("Usage: node spelling-source.mjs <folder>");
  const out = resolve(process.argv[2]);
  /** @param {string} file */
  const json = (file) => JSON.parse(readFileSync(join(root, file), "utf8"));
  const electronVersion = json("desktop/package.json").devDependencies.electron;
  const address = dictionarySource(readFileSync(join(licenses, "README.txt"), "utf8"), electronVersion);
  if (!address) {
    throw new Error(
      `desktop/spelling-licenses/README.txt does not name the source of the spelling dictionaries for Electron ` +
        `${electronVersion}. desktop/README.md, "Spelling", says where to find it.`,
    );
  }
  // The languages whose dictionaries package.mjs puts into the app.
  const { UI_LANGUAGE_CODES } = await import(pathToFileURL(join(root, "packages/shared/src/utils/ui-locales.ts")).href);
  const languages = new Set(UI_LANGUAGE_CODES.map((/** @type {string} */ code) => code.split("-")[0]));
  const { archive, readme, count, size } = sourceArchive(address, [...languages]);
  const name = sourceArchiveName(json("package.json").version);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, name), archive);
  const hash = createHash("sha256").update(archive).digest("hex");
  console.log(`${readme}\n${name}: ${count} files, ${size} bytes, packed ${archive.length} bytes, SHA-256 ${hash}`);
}
