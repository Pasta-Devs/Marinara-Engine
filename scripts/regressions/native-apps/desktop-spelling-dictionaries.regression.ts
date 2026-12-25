// Which of Chromium's spelling dictionaries the desktop app carries, and which one it puts into the profile for the
// computer's language (desktop/spelling.mjs). A language it misses would go without spell-check on Linux. Then the
// archive with the dictionaries' source, which goes on each release with them (desktop/spelling-source.mjs).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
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
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import AdmZip from "adm-zip";
import { sourceArchive, sourceFiles } from "../../../desktop/spelling-source.mjs";
import { dictionariesFor, dictionaryRegion, dictionarySource, placeDictionaries } from "../../../desktop/spelling.mjs";
import { UI_LANGUAGE_CODES } from "../../../packages/shared/src/utils/ui-locales.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const desktop = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "desktop");
const licenses = join(desktop, "spelling-licenses");
const temp = mkdtempSync(join(tmpdir(), "spelling-dictionaries-"));

/** Names from Electron's hunspell_dictionaries.zip: every one for a language of the Engine, and others beside them. */
const ENGLISH = ["AU", "CA", "GB", "GB-oxendict", "US"].map((region) => `en-${region}-10-2.bdic`);
const CARRIED = [
  "de-DE-3-0.bdic",
  ...ENGLISH,
  "es-ES-3-0.bdic",
  "fr-FR-3-0.bdic",
  "hi-IN-3-0.bdic",
  "ko-3-0.bdic",
  "pl-PL-3-0.bdic",
  "pt-BR-3-0.bdic",
  "pt-PT-3-0.bdic",
  "ru-RU-3-0.bdic",
];
const OTHERS = [
  "COPYING",
  "LICENSE",
  "et-EE-3-0.bdic",
  "fa-IR-9-0.bdic",
  "it-IT-3-0.bdic",
  "sr-4-0.bdic",
  "xx-XX-3-0.bdic",
];
const PUBLISHED = [...OTHERS, ...CARRIED].sort();
const bases = [...new Set(UI_LANGUAGE_CODES.map((code) => code.split("-")[0]!))];

/** The source files of the carried dictionaries in Chromium's repository. Spanish, Hindi and Korean have no added words. */
const SOURCES: Record<string, string[]> = {
  "de-DE-3-0.bdic": ["de_DE_neu.dic", "de_DE_neu.aff", "de_DE_neu.dic_delta"],
  "en-AU-10-2.bdic": ["en_AU.dic", "en_AU.aff", "en_AU.dic_delta"],
  "en-CA-10-2.bdic": ["en_CA.dic", "en_CA.aff", "en_CA.dic_delta"],
  "en-GB-10-2.bdic": ["en_GB.dic", "en_GB.aff", "en_GB.dic_delta"],
  "en-GB-oxendict-10-2.bdic": ["en_GB_oxendict.dic", "en_GB_oxendict.aff", "en_GB_oxendict.dic_delta"],
  "en-US-10-2.bdic": ["en_US.dic", "en_US.aff", "en_US.dic_delta"],
  "es-ES-3-0.bdic": ["es_ES.dic", "es_ES.aff"],
  "fr-FR-3-0.bdic": ["fr_FR.dic", "fr_FR.aff", "fr_FR.dic_delta"],
  "hi-IN-3-0.bdic": ["hi_IN.dic", "hi_IN.aff"],
  "ko-3-0.bdic": ["ko.dic", "ko.aff"],
  "pl-PL-3-0.bdic": ["pl_PL.dic", "pl_PL.aff", "pl_PL.dic_delta"],
  "pt-BR-3-0.bdic": ["pt_BR.dic", "pt_BR.aff", "pt_BR.dic_delta"],
  "pt-PT-3-0.bdic": ["pt_PT.dic", "pt_PT.aff", "pt_PT.dic_delta"],
  "ru-RU-3-0.bdic": ["ru_RU.dic", "ru_RU.aff", "ru_RU.dic_delta"],
};
/** Other files there: the older German list, which nothing carried is made from, and languages the Engine has not. */
const OTHER_SOURCES = ["de_DE.dic", "de_DE.aff", "it_IT.dic", "it_IT.aff", "nb_NO.dic", "nb_NO.aff", "nb-NO.dic_delta"];

/** A stand-in for Chromium's repository of dictionaries, and its address as the notice writes one. */
function repository() {
  const folder = mkdtempSync(join(temp, "repository-"));
  const git = (...args: string[]) => {
    const settings = [
      "user.name=Test",
      "user.email=test@example.invalid",
      "commit.gpgsign=false",
      "core.autocrlf=false",
    ];
    const { status, stdout, stderr } = spawnSync(
      "git",
      ["--git-dir", join(folder, ".git"), "--work-tree", folder, ...settings.flatMap((set) => ["-c", set]), ...args],
      { encoding: "utf8" },
    );
    assert.equal(status, 0, stderr);
    return stdout.trim();
  };
  for (const name of [...PUBLISHED, ...Object.values(SOURCES).flat(), ...OTHER_SOURCES]) {
    writeFileSync(join(folder, name), `the bytes of ${name}\r\n\xe9`, "latin1");
  }
  git("init", "--quiet");
  git("add", "--all");
  git("commit", "--quiet", "--message", "Dictionaries");
  return { folder, git, address: `${folder}/+/${git("rev-parse", "HEAD")}` };
}

try {
  await runNamedCases([
    {
      name: "the app carries every regional variant of the Engine's languages, and no other dictionary",
      run: () => {
        assert.deepEqual(bases.flatMap((base) => dictionariesFor(base, PUBLISHED)).sort(), [...CARRIED].sort());
        const without = bases.filter((base) => dictionariesFor(base, PUBLISHED).length === 0);
        assert.deepEqual(without.sort(), ["ar", "ja", "zh"], "Chromium has no dictionary for these");
      },
    },
    {
      name: "each carried dictionary has its licence text",
      run: () => {
        for (const name of CARRIED) {
          const license = `README_${dictionaryRegion(name).replaceAll("-", "_")}.txt`;
          assert.ok(existsSync(join(licenses, license)), `${license} for ${name}`);
        }
      },
    },
    {
      name: "the notice names the exact source of the dictionaries for the pinned Electron, and for no other version",
      run: () => {
        const notice = readFileSync(join(licenses, "README.txt"), "utf8");
        const pinned: string = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8")).devDependencies.electron;
        assert.match(
          dictionarySource(notice, pinned) ?? "",
          /^https:\/\/chromium\.googlesource\.com\/chromium\/deps\/hunspell_dictionaries\/\+\/[0-9a-f]{40}$/u,
          `the source for Electron ${pinned}`,
        );
        for (const other of [`${pinned}0`, pinned.slice(0, -1), "1.0.0"]) {
          assert.equal(dictionarySource(notice, other), null, `a build with Electron ${other} stops`);
        }
      },
    },
    {
      name: "a computer's language finds its own dictionary, or the ones of its language",
      run: () => {
        const found: Record<string, string[]> = {
          "pl-PL": ["pl-PL-3-0.bdic"],
          pl: ["pl-PL-3-0.bdic"],
          "en-gb": ["en-GB-10-2.bdic"],
          "en-NZ": ENGLISH,
          "de-AT": ["de-DE-3-0.bdic"],
          "ko-KR": ["ko-3-0.bdic"],
          "pt-BR": ["pt-BR-3-0.bdic"],
          "it-IT": [],
          "zh-Hans-CN": [],
          "": [],
        };
        for (const [language, names] of Object.entries(found)) {
          assert.deepEqual(dictionariesFor(language, CARRIED), names, `the dictionaries for "${language}"`);
        }
      },
    },
    {
      name: "the profile gets the dictionary once, and again when a copy was cut short",
      run: () => {
        const carried = join(temp, "app");
        const profile = join(temp, "profile", "Dictionaries");
        mkdirSync(carried);
        for (const name of CARRIED) writeFileSync(join(carried, name), `the words of ${name}`);

        placeDictionaries(["it-IT"], carried, profile);
        assert.ok(!existsSync(profile), "a language without a dictionary leaves nothing");

        placeDictionaries(["pl-PL", "pl"], carried, profile);
        assert.deepEqual(readdirSync(profile), ["pl-PL-3-0.bdic"]);
        const placed = join(profile, "pl-PL-3-0.bdic");
        const words = readFileSync(placed, "utf8");
        assert.equal(words, "the words of pl-PL-3-0.bdic");

        writeFileSync(placed, words.toUpperCase());
        placeDictionaries(["pl-PL"], carried, profile);
        assert.equal(readFileSync(placed, "utf8"), words.toUpperCase(), "a file that is there is not copied again");

        writeFileSync(placed, words.slice(0, 5));
        placeDictionaries(["pl-PL"], carried, profile);
        assert.equal(statSync(placed).size, words.length, "half a file is replaced");
      },
    },
    {
      name: "an app without dictionaries, such as the macOS one, puts nothing into the profile",
      run: () => {
        const profile = join(temp, "macos", "Dictionaries");
        placeDictionaries(["en-US"], join(temp, "no-such-folder"), profile);
        assert.ok(!existsSync(profile));
      },
    },
    {
      name: "each carried dictionary has its own source files, and one without them stops the archive",
      run: () => {
        const names = [...PUBLISHED, ...Object.values(SOURCES).flat(), ...OTHER_SOURCES];
        assert.deepEqual(Object.keys(SOURCES).sort(), [...CARRIED].sort());
        for (const [dictionary, files] of Object.entries(SOURCES)) {
          assert.deepEqual(sourceFiles(dictionary, names), files, dictionary);
        }
        assert.deepEqual(sourceFiles("nb-NO-3-0.bdic", names), ["nb_NO.dic", "nb_NO.aff", "nb-NO.dic_delta"]);
        for (const lost of ["es_ES.dic", "es_ES.aff"]) {
          const without = names.filter((name) => name !== lost);
          assert.throws(() => sourceFiles("es-ES-3-0.bdic", without), /the source of es-ES-3-0\.bdic/u, lost);
        }
      },
    },
    {
      name: "the archive holds the source of every carried dictionary, unchanged, and is the same a day later",
      run: () => {
        const { folder, address } = repository();
        const { archive } = sourceArchive(address, bases);
        const entries = new Map(
          new AdmZip(Buffer.from(archive))
            .getEntries()
            .filter((entry) => !entry.isDirectory)
            .map((entry) => [entry.entryName.replace("spelling-dictionaries-source/", ""), entry.getData()]),
        );
        const texts = ["COPYING", "LICENSE", ...readdirSync(licenses)].map((name) => `licenses/${name}`);
        const sources = Object.values(SOURCES).flat();
        assert.deepEqual([...entries.keys()].sort(), ["README.txt", ...texts, ...sources].sort());
        for (const name of sources) assert.ok(entries.get(name)?.equals(readFileSync(join(folder, name))), name);
        for (const name of readdirSync(licenses)) {
          assert.ok(entries.get(`licenses/${name}`)?.equals(readFileSync(join(licenses, name))), name);
        }
        const readme = entries.get("README.txt")?.toString("utf8") ?? "";
        assert.ok(readme.includes(address), "the README names the revision");
        for (const [dictionary, files] of Object.entries(SOURCES)) {
          const line = readme.split("\n").find((text) => text.trim().startsWith(dictionary));
          assert.ok(line?.endsWith(`  ${files.join(", ")}`), `the README says what ${dictionary} is made from`);
        }

        const { now } = Date;
        Date.now = () => now() + 86_400_000;
        try {
          assert.ok(Buffer.from(sourceArchive(address, bases).archive).equals(archive));
        } finally {
          Date.now = now;
        }
      },
    },
    {
      name: "a file whose bytes do not have the hash of the revision is refused, and so is another revision",
      run: () => {
        const { folder, git, address } = repository();
        const hash = git("rev-parse", "HEAD:es_ES.dic");
        const object = join(folder, ".git", "objects", hash.slice(0, 2), hash.slice(2));
        const other = "words that nobody committed";
        // Git makes these files read-only.
        chmodSync(object, 0o644);
        writeFileSync(object, deflateSync(`blob ${other.length}\0${other}`));
        assert.throws(() => sourceArchive(address, bases), /could not be fetched and checked/u);

        const intact = repository();
        assert.throws(
          () => sourceArchive(`${intact.folder}/+/${"0".repeat(40)}`, bases),
          /could not be fetched and checked/u,
        );
      },
    },
  ]);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
