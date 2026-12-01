// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Phone panel p8-05: the schedule editor's Save row scrolled away at the top.
const css = readFileSync(new URL("../../../packages/client/src/styles/overhaul.css", import.meta.url), "utf8");
assert.match(
  css,
  /@container ov-sched \(max-width: 32rem\) \{[^}]*\}\s*\/\*[^*]*\*\/\s*\.ov-schedEd > div:last-child \{\s*position: sticky;/u,
  "the Save row stays in reach on a phone",
);

console.info("Phone schedule editor: Save stays in reach.");
