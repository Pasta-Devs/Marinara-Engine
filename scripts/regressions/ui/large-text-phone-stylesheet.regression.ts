// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// QC panel 3 (p7-04, p8-07): a phone at Extra large text.
const mobileCss = readFileSync(
  new URL("../../../packages/client/src/styles/overhaul-mobile.css", import.meta.url),
  "utf8",
);
const css = readFileSync(new URL("../../../packages/client/src/styles/overhaul.css", import.meta.url), "utf8");

// The top bar's buttons stop growing at 48 px, so the chat's name keeps room.
assert.match(mobileCss, /\.ovm-topbar \.ovm-icon-btn,[\s\S]{0,120}width: min\(2\.75rem, 48px\)/u);
// Home's mode chips wrap with whole names when even their bare labels are cut.
assert.match(mobileCss, /\.ov-home-modes\[data-wrap\] \{\s*flex-wrap: wrap !important;/u);
// Recent chats: a narrow row (in rem, so large text) shows the mode's symbol and gives the name two lines.
assert.match(css, /\.ov-recent li \{\s*container-type: inline-size;/u);
assert.match(css, /@container \(max-width: 15rem\) \{[\s\S]{0,600}\.ov-recent__mode-word \{/u);

console.log("large text on a phone stylesheet: ok");
