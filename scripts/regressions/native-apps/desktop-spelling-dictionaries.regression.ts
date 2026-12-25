// Which of Chromium's spelling dictionaries the desktop app carries, and which one it puts into the profile for the
// computer's language (desktop/spelling.mjs). A language it misses would go without spell-check on Linux.
import assert from "node:assert/strict";
import {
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
  ]);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
