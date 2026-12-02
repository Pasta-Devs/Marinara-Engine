// Phone and tablet stylesheet rules from the final fix-round-3 WebKit QC: no backdrop blur on touch screens where Safari
// repainted it every frame, Settings columns only where each keeps 24rem, the Library sort sized by its label, and
// switches and Settings rows mirrored right to left.
// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
const overhaul = read("styles/overhaul.css");
const mobile = read("styles/overhaul-mobile.css");
const globals = read("styles/globals.css");
const appShell = read("components/layout/AppShell.tsx");

assert.match(
  overhaul,
  /@media \(hover: none\) \{\s*\.ov-chip-btn \{[^}]*backdrop-filter: none;/u,
  "the portrait's Crop/Replace chips drop their blur on touch screens",
);
assert.doesNotMatch(
  appShell,
  /mari-mobile-detail-sheet[^"]*backdrop-blur/u,
  "the phone page sheet is 95% opaque and needs no blur behind it",
);
assert.match(overhaul, /\.ov-settings__sections \{[^}]*columns: 2 24rem;/u, "two Settings columns need 24rem each");
assert.match(
  mobile,
  /\.ov-libbar\s*> \.ov-select:not\(\.ovm-lp-filter--tools\):not\(#ovm-x\):not\(#ovm-y\) \{\s*flex: 1 1 auto;\s*min-width: 5\.75rem;/u,
  "the Library sort keeps room for 'Recent'",
);
assert.match(mobile, /\[dir="rtl"\] \.ovm-drill-row__chev \{\s*transform: scaleX\(-1\);/u, "Settings row arrows flip");
assert.match(
  mobile,
  /\[dir="rtl"\] \.ovm-drill-row__title \+ \* \{\s*margin-left: 0;\s*margin-right: auto;/u,
  "a Settings row's value or arrow sits at the row's far edge right to left",
);
assert.match(
  globals,
  /\[dir="rtl"\] :is\(\.translate-x-3, \.translate-x-3\\\.5, \.translate-x-4\)[\s\S]*?translate: calc\(var\(--tw-translate-x\) \* -1\)/u,
  "switch knobs move left when on, right to left",
);
assert.match(globals, /\[dir="rtl"\] \.ov-switch\.is-on span \{\s*transform: translateX\(-0\.875rem\);/u);
console.log("touch paint and RTL stylesheet regressions passed");
