import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// QC panel 3 lows (p7-12, p7-14). Source checks: contrast and taps need a browser.

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");

// p7-12: light looks give placeholders the solid muted colour, and small setting helper lines are not thinned.
assert.ok(
  /:where\(\[data-theme="light"\]\) :is\(input, textarea\)::placeholder \{\s*color: var\(--muted-foreground\);/u.test(
    read("styles/globals.css"),
  ),
);
assert.ok(!/helpText && <p className="[^"]*muted-foreground\)\]\/\d+/u.test(read("components/ui/ColorPicker.tsx")));

// p7-14: a tap anywhere on an inline Chat settings row (Prompt Preset with none chosen) works its control.
const drawer = read("components/ui/Drawer.tsx");
assert.ok(drawer.includes('<div className="ovm-cs-row__btn" onClick={tapInlineRowControl}>'));
assert.ok(/function tapInlineRowControl[\s\S]{0,700}control\.click\(\)/u.test(drawer));

console.log("a11y lows: ok");
