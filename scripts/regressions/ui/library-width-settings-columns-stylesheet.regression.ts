// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
// Fix round 3 design calls B3 and C3: Settings' two columns never split a section, and Library list pages centre at
// Home's width on a wide window while editors stay full width.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../../packages/client/src/styles/overhaul.css", import.meta.url), "utf8");

// B3: each section stays whole, so the right column starts with a whole section under its title.
assert.match(
  css,
  /\[data-ov-settings-sections\] \[id\^="settings-section-"\] \{\s*display: block;\s*break-inside: avoid;/u,
);
assert.doesNotMatch(css, /#settings-section-roleplay-messages \{\s*break-inside: auto;/u);

// C3: one width token, used by Home and by the Library list pages.
assert.match(css, /--ov-page-max: 82rem;/u);
assert.match(css, /\[data-component="HomeBrowserHub\.HomePage"\] > \.relative \{\s*max-width: var\(--ov-page-max\);/u);
const centring = css.match(/@container mari-main \(min-width: 86rem\) \{([\s\S]*?)\n\}/u)?.[1] ?? "";
assert.match(
  centring,
  /:is\(\.ov-gallery, \.ov-list\) \{\s*padding-left: calc\(\(100% - var\(--ov-page-max\)\) \/ 2 \+ 2rem\);/u,
);
// Viewers centre only on their list page: an open item's editor (.has-item) keeps the full width (owner, Nov 27).
assert.match(centring, /\.ov-vw:not\(\.has-item\) \{/u);
assert.doesNotMatch(centring, /\.ov-ed|mari-editor/u);
// Settings profiles, Regex scripts, Custom tools and Extensions start where Characters does: the same 2rem inset as the
// card gallery, and no extra header padding inside it.
assert.match(
  centring,
  /\.ov-vw:not\(\.has-item\) \{\s*padding-left: calc\(\(100% - var\(--ov-page-max\)\) \/ 2 \+ 2rem\);\s*padding-right: calc\(\(100% - var\(--ov-page-max\)\) \/ 2 \+ 2rem\);/u,
);
assert.match(centring, /\.ov-vw:not\(\.has-item\) \.ov-vw__top \{\s*padding-left: 0;\s*padding-right: 0;/u);

console.log("library width and settings columns stylesheet regression passed");
