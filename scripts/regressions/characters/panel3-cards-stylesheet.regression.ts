// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// QC panel 3 p3-07: an editor's ⋯ menu is not hidden under the docked Professor Mari sheet on phones.
const mobileCss = readFileSync(
  new URL("../../../packages/client/src/styles/overhaul-mobile.css", import.meta.url),
  "utf8",
);
assert.match(
  mobileCss,
  /:has\(:is\(\.ov-edhead \.ov-menu-wrap > \.ov-menu, \.ov-rail__more\)\)\s+\[data-component="GlobalOmnibar"\]\[data-mari-companion="sheet"\] \{\s+visibility: hidden;/u,
);

console.log("panel3-cards stylesheet: ok");
