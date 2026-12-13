// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
// Ultrawide approach B for Settings and Home: every layout rule sits behind a main-area container query of 120rem or
// more, so below that (1440, 1920 and 2048 windows, split sides, phones) nothing changes, and Settings keeps whole
// sections in each column.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name: string) =>
  readFileSync(new URL(`../../../packages/client/src/styles/${name}`, import.meta.url), "utf8");
const css = read("ultrawide-settings-home.css");
const overhaul = read("overhaul.css");

assert.match(css, /#mari-main \{\s*container: mari-main \/ inline-size;/u);

// Strip the container-query blocks; what is left must not touch the Settings page or Home's widgets.
const outside = css.replace(/@container mari-main \(min-width: 1[27]0rem\) \{[\s\S]*?\n\}/gu, "");
assert.doesNotMatch(outside, /\.ov-settings(?:__sections|__head|__tabs|__chips)?\s*[,{]/u);
assert.doesNotMatch(outside, /HomeBrowserHub\.HomePage/u);
assert.doesNotMatch(outside, /padding-right|max-width: var/u);

const wide = css.match(/@container mari-main \(min-width: 120rem\) \{([\s\S]*?)\n\}/u)?.[1] ?? "";
const ultra = css.match(/@container mari-main \(min-width: 170rem\) \{([\s\S]*?)\n\}/u)?.[1] ?? "";
assert.match(wide, /\.ov-settings__sections \{[^}]*columns: 2 30rem;/u);
assert.match(wide, /--uw-side: 30rem;/u);
// One wide-screen rule (QC panel 8, V-82): the sections keep the page width in two balanced columns at every wide size.
assert.match(wide, /--uw-settings-max: var\(--ov-page-max, 82rem\);/u);
assert.doesNotMatch(ultra, /columns: 3/u);
// No logical properties (the build guard rejects them).
assert.doesNotMatch(css, /(?:margin|padding|inset|border)-(?:inline|block)/u);

// Sections still never split across columns.
assert.match(
  overhaul,
  /\[data-ov-settings-sections\] \[id\^="settings-section-"\] \{\s*display: block;\s*break-inside: avoid;/u,
);
console.log("ultrawide settings and home stylesheet regression passed");
