// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
// QC panel 6, editors team: stylesheet fixes in the character and lorebook editors.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const stylesheet = (path: string) =>
  readFileSync(new URL(path, new URL("../../../packages/client/src/", import.meta.url)), "utf8");
const css = stylesheet("styles/overhaul.css");
const mobileCss = stylesheet("styles/overhaul-mobile.css");

// p6-01: an open header menu (Chat, ⋯) paints over the section rail, which shares its layer and comes later.
assert.match(css, /\.ov-edhead:has\(\.ov-rail__more\) \{\s*z-index: 7;/u);

// p9-04: on phones only section titles get the big size; field headings in their panels stay a step smaller.
assert.match(
  mobileCss,
  /\.ov-ed \.mari-editor-content h2:not\(\.mari-editor-panel h2\) \{\s*font-size: 1\.5rem !important;/u,
);

// p3-09, p6-08: under a small picture, Crop / Generate / Replace are one row of icon buttons, not stacked pills.
assert.match(
  css,
  /\.ov-rail__portrait-actions:has\(> \.ov-chip-btn:not\(:only-child\)\):not\(#ov-x\) \{\s*flex-direction: row;/u,
);

// p3-10: on a tall window the lorebook entry's Content box grows with the window height.
assert.match(css, /\.ov-lf--content > \.relative > textarea \{\s*min-height: clamp\(8\.5rem, 40vh, 36rem\);/u);

console.log("editors qc6 stylesheet: OK");
