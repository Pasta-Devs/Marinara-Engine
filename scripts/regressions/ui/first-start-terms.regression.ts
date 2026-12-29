// The very first screen: which saved answers count, that the app's screen and the phone apps' own say the same, and that
// everything which knows the version of the terms of use has the same one. e2e/first-start-terms.e2e.ts and
// e2e/web-core-bed/connect-screen.bed.ts open the two screens.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import en from "../../../packages/client/src/localization/locales/en.json" with { type: "json" };
import { isPortableProfileSetting } from "../../../packages/server/src/services/backup/profile-rows.js";
import {
  ADULT_CONFIRMED_SETTINGS_KEY,
  confirmsAdult,
  coversTermsOfUse,
  TERMS_OF_USE_SETTINGS_KEY,
  TERMS_OF_USE_VERSION,
} from "../../../packages/shared/src/constants/terms-of-use.js";
import { termsVersion } from "../../../mobile/connect/first-start.mjs";
import { strings } from "../../../mobile/connect/strings.mjs";
import { FIRST_START_ANSWERS } from "../../first-start-terms.mjs";

// The phone apps' screen has the English words of the app's, which also shows in a browser.
type Words = { [key: string]: string | Words };
const flat = (words: Words, prefix: string): [string, string][] =>
  Object.entries(words).flatMap(([key, text]) =>
    typeof text === "string" ? [[prefix + key, text]] : flat(text, `${prefix}${key}.`),
  );
const prefix = "onboarding.terms.";
const { [`${prefix}adultsOnly.closePage`]: closePage, ...words } = Object.fromEntries(
  Object.entries(en).filter(([key]) => key.startsWith(prefix)),
);
assert.ok(closePage);
assert.deepEqual(Object.fromEntries(flat(strings.first, prefix)), words);

// The version of the terms, wherever a language of its own needs its own copy.
assert.equal(termsVersion, TERMS_OF_USE_VERSION);
for (const [file, version] of [
  ["mobile/ios/App/App/MainViewController.swift", /static let termsVersion = (\d+)/u],
  ["mobile/ios/App/App/engine-page.js", /termsVersion: (\d+)/u],
  ["mobile/android/app/src/main/res/raw/engine_page.js", /termsVersion: (\d+)/u],
] as const) {
  const text = readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");
  assert.equal(Number(version.exec(text)?.[1]), TERMS_OF_USE_VERSION, `the version of the terms in ${file}`);
}

assert.equal(confirmsAdult(JSON.parse(FIRST_START_ANSWERS[ADULT_CONFIRMED_SETTINGS_KEY])), true, "the tests' answers");
assert.equal(coversTermsOfUse(JSON.parse(FIRST_START_ANSWERS[TERMS_OF_USE_SETTINGS_KEY])), true, "the tests' answers");
assert.equal(coversTermsOfUse({ version: TERMS_OF_USE_VERSION, acceptedAt: "2026-06-15T12:00:00.000Z" }), true);
assert.equal(coversTermsOfUse({ version: TERMS_OF_USE_VERSION - 1, acceptedAt: "2026-06-15T12:00:00.000Z" }), false);
for (const damaged of [null, undefined, "", 1, {}, { version: "1" }, { confirmedAt: 1 }]) {
  assert.equal(confirmsAdult(damaged), false);
  assert.equal(coversTermsOfUse(damaged), false);
}

for (const key of [ADULT_CONFIRMED_SETTINGS_KEY, TERMS_OF_USE_SETTINGS_KEY]) {
  assert.equal(isPortableProfileSetting({ key }), false, `a profile does not bring ${key}`);
}
