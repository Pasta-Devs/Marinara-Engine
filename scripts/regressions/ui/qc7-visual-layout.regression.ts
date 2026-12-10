// QC panel 7, team visual: layout fixes that live in stylesheet rules and a few component lines.
// regression-layout: source-path these are stylesheet rules and markup hooks, so their text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
const css = read("styles/overhaul.css");
const mobileCss = read("styles/overhaul-mobile.css");

// p9-06: Library toolbars use the app's dropdown, never a native <select class="ov-select">.
for (const file of [
  "components/overhaul/LibraryTables.tsx",
  "components/overhaul/CardGallery.tsx",
  "components/overhaul/ConnectionsLanding.tsx",
  "components/overhaul/BackgroundsPage.tsx",
  "components/overhaul/OvAgentOrganizer.tsx",
  "components/overhaul/ProfilesViewer.tsx",
]) {
  const source = read(file);
  assert.doesNotMatch(source, /<select\s+className="ov-select/u, `${file} has no native toolbar select`);
  assert.match(source, /<ToolbarSelect\b/u, `${file} uses ToolbarSelect`);
}

// p6-13: Save closes the "More save options" menu.
const chrome = read("components/overhaul/EditorChrome.tsx");
assert.match(chrome, /if \(busy\) setOpen\(false\)/u, "a save in progress closes the save menu");
assert.match(chrome, /onClickCapture=\{\(event\) => \{\s*if \(open && !/u, "Save beside the menu closes it");

// p2-21: a header that doesn't fit gives the name a whole line and keeps every button on the next one.
assert.match(css, /\.ov-edhead__row\.is-split \.ov-edhead__title \{\s*flex: 1 0 100%;/u);
assert.match(css, /\.ov-edhead__row\.is-split \.ov-edhead__secondary \{\s*order: 1;/u);
assert.match(css, /\.ov-edhead__row\.is-split \.ov-edhead__primary \{\s*order: 2;/u);
// The fit check measures the name's own text, or a split header could never become one line again.
assert.match(chrome, /child\.matches\("\.ov-edhead__title, \.ov-edhead__meta"\)\s*\?\s*naturalWidth\(child\)/u);

// p3-19 / p7-08: a phone's Save keeps its word and the row wraps instead of covering the tokens pill.
assert.match(mobileCss, /\.ov-edhead--one > \.ov-edhead__bar:not\(#ovm-x\):not\(#ovm-y\) \{\s*flex-wrap: wrap;/u);
assert.match(
  mobileCss,
  /\.ov-savesplit\s*> \.ov-savebtn:first-child[^{]*\{\s*width: auto;[^}]*font-size: 0\.8125rem;/u,
);

// p7-07: a short window lets the section chips scroll away.
assert.match(
  mobileCss,
  /@media \(max-height: 37\.5rem\) and \(min-width: 37\.5rem\)[\s\S]*?\[data-sticky-jump-bar\][^{]*\{\s*position: static;/u,
);

// p6-11: the chat background preview keeps one shape.
assert.match(read("components/panels/settings/BackgroundPicker.tsx"), /data-background-preview=""/u);
assert.match(css, /button\[data-background-preview\]\[class\][^{]*\{[^}]*aspect-ratio: 16 \/ 9;/u);

// p4-14: a toast with a description and a button stacks them.
assert.match(
  css,
  /\[data-sonner-toast\]:is\(\.mari-toast-stacked, :has\(> \[data-content\] > \[data-description\]\):has\(> \[data-button\]\)\) \{\s*flex-wrap: wrap;/u,
);

// p1-14: one-line system notices are a divider on every device, not only data-overhaul="on".
assert.doesNotMatch(css, /:root\[data-overhaul="on"\] \.mari-system-message\[data-notice="line"\]/u);
assert.match(
  css,
  /:root\[data-overhaul\] \.mari-system-message\[data-notice="line"\] \.mari-system-message-content \{/u,
);

// p9-22: the logo on Home is ringed, not filled.
assert.match(css, /\.ov-mark-btn\.is-on \{\s*box-shadow:/u);

// p9-02 / p4-16: the viewers' list column defaults to 20rem.
assert.match(css, /grid-template-columns: min\(var\(--ov-vw-list-width, 20rem\), 45%\)/u);
assert.match(read("components/overhaul/viewer-list-width.tsx"), /VIEWER_LIST_DEFAULT = 320;/u);

// p9-08: the sidebar width slider can stand on the default 380.
assert.match(read("components/panels/SettingsPanel.tsx"), /id="desktop-sidebar-width"[\s\S]{0,400}step=\{1\}/u);
