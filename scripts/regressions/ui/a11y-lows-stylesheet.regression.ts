// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// QC panel 3 p7-12: light looks give placeholders the solid muted colour.
const globals = readFileSync(new URL("../../../packages/client/src/styles/globals.css", import.meta.url), "utf8");
assert.match(
  globals,
  /:where\(\[data-theme="light"\]\) :is\(input, textarea\):not\(\[data-placeholder-strong\]\)::placeholder \{\s*color: var\(--muted-foreground\);/u,
);

console.log("a11y lows stylesheet: ok");
