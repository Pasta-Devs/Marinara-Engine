// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Panel p1-05: every picker row on a setup page shares one size.
const css = readFileSync(new URL("../../../packages/client/src/styles/overhaul.css", import.meta.url), "utf8");
assert.match(
  css,
  /\.ov-setup \.ov-setup__field > :is\(select, button\[aria-haspopup\]:not\(\.ov-ideas\)\),\s*\.ov-setup \.ov-setup__choices \.ov-setup__field select:not\(\[multiple\]\) \{\s*width: 100%;\s*min-height: 2\.25rem;/u,
  "every picker row on a setup page shares one size",
);

console.info("Setup page picker rows share one size.");
