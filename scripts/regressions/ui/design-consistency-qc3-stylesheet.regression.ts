// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
// Visual consistency fixes from QC panel 3 (team g-design) that are stylesheet rules: Library toolbars, narrow
// tables, one secondary button look, dialog buttons, the error colour, Chat settings help icons, the phone Theme page,
// the Prompt viewer title, phone dropdowns and the softer mode colours in the SillyTavern and Stage styles.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const stylesheet = (path: string) =>
  readFileSync(new URL(path, new URL("../../../packages/client/src/", import.meta.url)), "utf8");
const css = stylesheet("styles/overhaul.css");
const mobileCss = stylesheet("styles/overhaul-mobile.css");
const globals = stylesheet("styles/globals.css");

// p5-05: icon-only Settings buttons keep their icon's width (the 0.75rem side padding left 2px for the SVG).
assert.match(globals, /\.mari-chrome-control--icon > svg \{\s*flex: none;/u);
assert.match(
  css,
  /\[data-ov-settings-sections\]\s+\.mari-chrome-control\.mari-chrome-control--icon:not\(\[role="switch"\]\) \{\s*width: 1\.875rem;\s*padding: 0;/u,
);

// p9-01: on a phone the name column's clip has no cqi cap, outranking the no-description share.
assert.match(css, /\.ov-table:not\(#ov-x\) td\.ov-table__name > \.ov-table__clip \{\s*max-width: none;/u);

// p9-04: narrow tables drop optional columns.
assert.match(css, /\.ov-table:not\(\.ov-conn__table\) :is\(th, td\)\.ov-table__opt \{\s*display: none;/u);

// p9-03: pill search.
assert.match(
  css,
  /:root\[data-overhaul\] :is\(\.ov-search, \.ov-vw__search, \.mari-search-field\) \{\s*border-radius: 999px;/u,
);

// p9-12: the empty state lines up with the title.
assert.match(css, /\.ov-vw\.is-empty \.ov-vw__pick \{\s*padding: 1rem 2rem 2rem;/u);

// p6-21: tablets show one card-size switch, and the bulk bar keeps Done on the first row.
assert.match(mobileCss, /\.ov-libbar:has\(> \.ov-gallery__size\)\s*> \.ovm-lp-view--tools/u);
assert.match(
  css,
  /@media \(min-width: 640\.02px\) \{\s*:root\[data-overhaul="mobile"\] \.ov-kit-bulk__count \{\s*order: 1;/u,
);

// p9-07: one secondary look; delete buttons keep their red.
assert.match(
  css,
  /\.mari-chrome-control:not\(\.mari-chrome-control--selected\):not\(\.mari-chrome-control--danger\):not\(\[role="switch"\]\) \{\s*color: var\(--ov-text\);/u,
);

// p9-08: paired dialog footer buttons share one size.
assert.match(globals, /:root\[data-overhaul\] \.mari-chrome-control\.mari-chrome-control--dialog \{\s*min-height/u);

// p9-20: the default style's error colour is not the brand pink.
{
  const start = globals.indexOf("--primary: #ec4b97;");
  assert.match(globals.slice(start, start + 900), /--destructive: #ff6b6b;/u);
}

// p9-14: the help icon sits just before the fold arrow.
assert.match(css, /\.ov-cs \.mari-drawer__header > \.mari-drawer__help \{\s*order: 1;/u);

// p9-23: the phone Theme page's reset shows at the end.
assert.match(mobileCss, /\.ovm-settings \.ovm-risky--last \{\s*order: 99;/u);

// p3-21 / p6-14: the Prompt viewer cuts its subtitle, not its title.
{
  const viewerCss = stylesheet("components/overhaul/prompt-viewer/prompt-viewer.css");
  assert.match(viewerCss, /\.kaio-titlebar > \.kaio-title \{\s*flex-shrink: 0;/u);
  assert.match(viewerCss, /\.kaio-subtitle \{[^}]*text-overflow: ellipsis;/u);
}

// p8-17 / p9-16: Settings dropdowns keep their padding; phone toolbars don't cut their dropdowns.
assert.match(
  css,
  /> \.flex-col\s*> :is\(select, \[role="combobox"\]\) \{\s*padding: 0\.4375rem 1\.75rem 0\.4375rem 0\.75rem;/u,
);
assert.match(
  mobileCss,
  /\.ov-org \.ov-libbar > \.ov-select:not\(#ovm-x\):not\(#ovm-y\):not\(#ovm-z\) \{\s*flex: 1 1 auto;/u,
);

// p9-11: softer mode colours in SillyTavern and Stage, at a plain :root's weight so a custom theme still wins.
assert.match(
  stylesheet("styles/theme-tokens.css"),
  /:root:where\(\[data-visual-theme="sillytavern"\], \[data-visual-theme="stage"\]\) \{/u,
);

console.log("design-consistency-qc3 stylesheet regression passed");
