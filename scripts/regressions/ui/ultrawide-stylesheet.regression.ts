// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
// Ultrawide layout (owner, Dec 2): below 120rem of main area nothing may change, so 1440/1920/2048 windows look as
// they did. ultrawide.css may only lay things out inside @container mari-main queries of 120rem and more; outside them
// it styles the side panel (which only renders on a wide main area) and keeps the page wrapper out of the layout.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../../packages/client/src/styles/ultrawide.css", import.meta.url), "utf8").replace(
  /\/\*[\s\S]*?\*\//gu,
  "",
);
const loader = readFileSync(new URL("../../../packages/client/src/lib/overhaul-styles.ts", import.meta.url), "utf8");

// Loaded right after overhaul.css, as part of the new layout's base sheet.
assert.match(
  loader,
  /import\("\.\.\/styles\/overhaul\.css\?inline"\),\s*\(\) => import\("\.\.\/styles\/ultrawide\.css\?inline"\)/u,
);

// The page wrapper is no box below wide.
assert.match(css, /^\.uw-layout \{\s*display: contents;\s*\}/mu);

// Every container query is on mari-main and starts at wide (120rem) or ultra (170rem).
const queries = [...css.matchAll(/@container ([^{]+)\{/gu)].map((match) => match[1].trim());
assert.ok(queries.length >= 2, "has the wide and ultra blocks");
for (const query of queries) assert.match(query, /^mari-main \(min-width: (?:120|170)rem\)$/u, query);
assert.doesNotMatch(css, /@media/u, "window media queries would ignore a split side's own width");

// Outside the container queries, only panel and panel-content selectors (and the picked-item marks) are styled.
let depth = 0;
let outside = "";
let inQuery = false;
for (let index = 0; index < css.length; index += 1) {
  const rest = css.slice(index);
  if (depth === 0 && rest.startsWith("@container")) inQuery = true;
  const char = css[index];
  if (char === "{") depth += 1;
  if (char === "}") {
    depth -= 1;
    if (depth === 0 && inQuery) {
      inQuery = false;
      continue;
    }
  }
  if (!inQuery) outside += char;
}
const selectors = [...outside.matchAll(/([^{}]+)\{[^{}]*\}/gu)].flatMap((match) =>
  match[1].split(",").map((selector) => selector.trim()),
);
for (const selector of selectors) {
  if (selector === ":root" || selector === ".uw-layout") continue;
  assert.match(selector, /\.uw-|uw-picked/u, `"${selector}" outside a wide query only styles panel parts`);
}

// The list + panel row only forms on a wide main area with the panel on.
assert.match(css, /@container mari-main \(min-width: 120rem\) \{\s*\.uw-layout\[data-uw-on\] \{\s*display: flex;/u);

// No logical properties (the build guard rejects them; RTL has [dir="rtl"] overrides).
assert.doesNotMatch(css, /(?:margin|padding|inset|border)-(?:inline|block)|(?:start|end)-(?:start|end)-radius/u);

console.log("ultrawide stylesheet: ok");
