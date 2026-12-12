// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Ultrawide editors: the Inspector and the narrower card fields only exist from a wide main area (120rem) up, so
// 1440 and 1920 windows and each side of a split view keep today's full-width editor (owner, Nov 27 and Dec 2).
const css = readFileSync(
  new URL("../../../packages/client/src/styles/ultrawide-editor.css", import.meta.url),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//gu, "");

const layoutRules = [...css.matchAll(/([^{}]*\.mari-editor-content-inner[^{}]*|[^{}]*\.ov-ed > \.uw-[^{}]*)\{/gu)];
assert.ok(layoutRules.length >= 4, "the editor layout rules are found");
for (const rule of layoutRules) {
  const before = css.slice(0, rule.index);
  const opened = before.lastIndexOf("@container");
  assert.ok(opened >= 0, `${rule[1].trim()} sits inside a container query`);
  const query = css.slice(opened, css.indexOf("{", opened));
  assert.match(query, /@container mari-main \(min-width: 1[27]0rem\)/u, `${rule[1].trim()} is a wide or ultra rule`);
}
// The narrower column is keyed to the Inspector being on the page: hiding the panel gives the full width back.
assert.match(css, /\.ov-ed:has\(> \.uw-ins\) \.mari-editor-content-inner \{\s+max-width: 60rem;/u);
assert.match(css, /@container mari-main \(min-width: 170rem\) \{[\s\S]*?max-width: 64rem;[\s\S]*?width: 46rem;/u);
// Physical sides only, with right-to-left overrides (the build rejects logical properties).
assert.doesNotMatch(css, /(?:margin|padding|inset|border)-(?:inline|block)/u);
assert.match(css, /\[dir="rtl"\] \.ov-ed > \.uw-ins/u);

console.log("ultrawide editor stylesheet: ok");
