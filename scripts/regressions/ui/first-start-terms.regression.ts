// The very first screen: whom the typed date of birth lets in, on the app's screen and on the phone apps' own, that both
// say the same, and that everything which knows the version of the terms of use has the same one.
// e2e/first-start-terms.e2e.ts and e2e/web-core-bed/connect-screen.bed.ts open the two screens.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { birthPartOrder, isAdult } from "../../../packages/client/src/lib/first-start-terms.js";
import en from "../../../packages/client/src/localization/locales/en.json" with { type: "json" };
import { isPortableProfileSetting } from "../../../packages/server/src/services/backup/profile-rows.js";
import {
  coversTermsOfUse,
  TERMS_OF_USE_SETTINGS_KEY,
  TERMS_OF_USE_VERSION,
} from "../../../packages/shared/src/constants/terms-of-use.js";
import * as phone from "../../../mobile/connect/first-start.mjs";
import { strings } from "../../../mobile/connect/strings.mjs";
import { ACCEPTED_TERMS } from "../../first-start-terms.mjs";

const evening = new Date(2026, 5, 15, 23, 59);
const cases: [typed: string, today: Date, adult: boolean | null][] = [
  ["23 11 1987", evening, true],
  // The 18th birthday, from its first minute to its last, and the day before it.
  ["15 6 2008", evening, true],
  ["15 6 2008", new Date(2026, 5, 15, 0, 0), true],
  ["16 6 2008", evening, false],
  ["15 6 2026", evening, false],
  // Born on 29 February.
  ["29 2 2008", new Date(2026, 1, 28, 12), false],
  ["29 2 2008", new Date(2026, 2, 1, 12), true],
  // As a phone's keyboard may type it.
  ["05 06 1990", evening, true],
  ["١ ١ ١٩٩٠", evening, true],
  ["۱ ۱ ۱۹۹۰", evening, true],
  ["１ １ １９９０", evening, true],
  // No date of birth.
  ["", evening, null],
  ["1 1", evening, null],
  ["31 2 1990", evening, null],
  ["29 2 2007", evening, null],
  ["1 13 1990", evening, null],
  ["0 1 1990", evening, null],
  ["1 1 90", evening, null],
  ["1 1 1899", evening, null],
  ["16 6 2026", evening, null],
  ["1 1 3000", evening, null],
  ["-1 1 1990", evening, null],
  ["1.5 1 1990", evening, null],
  ["a b c", evening, null],
];
for (const [name, check] of [
  ["the app's screen", isAdult],
  ["the phone apps' screen", phone.isAdult],
] as const) {
  for (const [typed, today, adult] of cases) {
    const [day = "", month = "", year = ""] = typed.trim().split(/\s+/u);
    assert.equal(check({ day, month, year }, today), adult, `${name}: "${typed}" on ${today.toDateString()}`);
  }
  assert.equal(check({ day: " 5", month: "6 ", year: " 1990 " }, evening), true, `${name}: spaces around the numbers`);
}

assert.deepEqual(birthPartOrder("en-US"), ["month", "day", "year"]);
assert.deepEqual(birthPartOrder("de"), ["day", "month", "year"]);
assert.deepEqual(birthPartOrder("ja"), ["year", "month", "day"]);

// The phone apps' screen has the English words of the app's.
type Words = { [key: string]: string | Words };
const flat = (words: Words, prefix: string): [string, string][] =>
  Object.entries(words).flatMap(([key, text]) =>
    typeof text === "string" ? [[prefix + key, text]] : flat(text, `${prefix}${key}.`),
  );
assert.deepEqual(
  Object.fromEntries(flat(strings.first, "onboarding.terms.")),
  Object.fromEntries(Object.entries(en).filter(([key]) => key.startsWith("onboarding.terms."))),
);

// The version of the terms, wherever a language of its own needs its own copy.
assert.equal(phone.termsVersion, TERMS_OF_USE_VERSION);
for (const [file, version] of [
  ["mobile/ios/App/App/MainViewController.swift", /static let termsVersion = (\d+)/u],
  ["mobile/ios/App/App/engine-page.js", /termsVersion: (\d+)/u],
  ["mobile/android/app/src/main/res/raw/engine_page.js", /termsVersion: (\d+)/u],
] as const) {
  const text = readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");
  assert.equal(Number(version.exec(text)?.[1]), TERMS_OF_USE_VERSION, `the version of the terms in ${file}`);
}

assert.equal(coversTermsOfUse(JSON.parse(ACCEPTED_TERMS)), true, "the tests' answer");
assert.equal(coversTermsOfUse({ version: TERMS_OF_USE_VERSION, acceptedAt: "2026-06-15T12:00:00.000Z" }), true);
assert.equal(coversTermsOfUse({ version: TERMS_OF_USE_VERSION - 1, acceptedAt: "2026-06-15T12:00:00.000Z" }), false);
for (const damaged of [null, undefined, "", 1, {}, { version: "1" }]) assert.equal(coversTermsOfUse(damaged), false);

assert.equal(
  isPortableProfileSetting({ key: TERMS_OF_USE_SETTINGS_KEY }),
  false,
  "a profile does not bring the answer",
);
