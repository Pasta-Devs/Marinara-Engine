// Visual consistency fixes from QC panel 3 (team g-design): Library page headers and toolbars, narrow tables, one
// secondary button look, dialog footer buttons, the error colour, persona avatars, Chat settings help icons, display
// size names, the phone Theme page, the Prompt viewer title, phone dropdowns and the softer mode colours in the
// SillyTavern and Stage styles. Reads source and CSS until a test can drive these.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
const css = read("styles/overhaul.css");
const mobileCss = read("styles/overhaul-mobile.css");
const globals = read("styles/globals.css");

// p5-05: icon-only Settings buttons keep their icon's width (the 0.75rem side padding left 2px for the SVG).
assert.match(globals, /\.mari-chrome-control--icon > svg \{\s*flex: none;/u);
assert.match(
  css,
  /\[data-ov-settings-sections\]\s+\.mari-chrome-control\.mari-chrome-control--icon:not\(\[role="switch"\]\) \{\s*width: 1\.875rem;\s*padding: 0;/u,
);

// p9-01: on a phone the name column's clip has no cqi cap, outranking the no-description share.
assert.match(css, /\.ov-table:not\(#ov-x\) td\.ov-table__name > \.ov-table__clip \{\s*max-width: none;/u);

// p9-04 / p9-13: narrow tables drop optional columns; the side panel takes at most 30% under 1200px.
assert.match(css, /\.ov-table:not\(\.ov-conn__table\) :is\(th, td\)\.ov-table__opt \{\s*display: none;/u);
const tables = read("components/overhaul/LibraryTables.tsx");
assert.match(tables, /key: "active", label: "Active in", className: "ov-table__opt"/u);
assert.match(read("components/layout/AppShell.tsx"), /viewportWidth < 1200 \? 0\.3 : 0\.38/u);

// p9-03: one view switch (icons on a computer), a labelled Browse online, icon buttons before Import, pill search.
{
  const viewSwitch = tables.slice(
    tables.indexOf("export function ViewSwitch"),
    tables.indexOf("export function LibrarySearch"),
  );
  assert.doesNotMatch(viewSwitch, /<LayoutGrid size=\{13\} aria-hidden="true" \/>\s*\{localize\("Gallery"\)\}/u);
  assert.match(viewSwitch, /title=\{localize\("Gallery"\)\}/u);
  assert.doesNotMatch(tables, /mobile && "ov-btn--icon"\)\}\s*onClick=\{openLorebookBrowser\}/u);
  const connections = read("components/overhaul/ConnectionsLanding.tsx");
  assert.ok(
    connections.indexOf('t("connections.list.exportAll")') < connections.indexOf('openModal("import-connection")'),
    "Connections: the export icon comes before Import",
  );
  assert.match(
    css,
    /:root\[data-overhaul\] :is\(\.ov-search, \.ov-vw__search, \.mari-search-field\) \{\s*border-radius: 999px;/u,
  );
  assert.match(read("components/ui/SearchInput.tsx"), /mari-search-field/u);
  assert.match(read("components/overhaul/OvAgentOrganizer.tsx"), /<div className="ov-assets__title">/u);
}

// p9-12: + New stays in a viewer's header with nothing yet; the empty state lines up with the title.
{
  const viewers = read("components/overhaul/LibraryViewers.tsx");
  assert.doesNotMatch(viewers, /total > 0 \|\| search \? newButton : null/u);
  assert.doesNotMatch(viewers, /<KitEmpty[^>]*action=\{newButton\}/u);
  assert.match(css, /\.ov-vw\.is-empty \.ov-vw__pick \{\s*padding: 1rem 2rem 2rem;/u);
}

// p6-21: tablets show one card-size switch that starts with List, and the bulk bar keeps Done on the first row.
{
  const gallery = read("components/overhaul/CardGallery.tsx");
  assert.doesNotMatch(gallery, /hidden=\{mobile && listView\}/u);
  assert.match(mobileCss, /\.ov-libbar:has\(> \.ov-gallery__size\)\s*> \.ovm-lp-view--tools/u);
  assert.match(
    css,
    /@media \(min-width: 640\.02px\) \{\s*:root\[data-overhaul="mobile"\] \.ov-kit-bulk__count \{\s*order: 1;/u,
  );
}

// p9-07: one secondary look; primary labels in Settings are neutral, delete buttons keep their red.
assert.match(
  css,
  /\.mari-chrome-control:not\(\.mari-chrome-control--selected\):not\(\.mari-chrome-control--danger\):not\(\[role="switch"\]\) \{\s*color: var\(--ov-text\);/u,
);
for (const file of ["CharactersSection", "LorebooksSection", "ChatVariablesSection", "MemoryRecallSection"]) {
  assert.match(
    read(`features/chat-settings/sections/${file}.tsx`),
    /SETTINGS_BUTTON_CLASS/u,
    `${file} uses the shared button`,
  );
}
assert.doesNotMatch(read("features/chat-settings/sections/CharactersSection.tsx"), /Trash2/u);

// p9-08: paired dialog footer buttons share one size.
{
  const shared = read("components/modals/create-connection/shared.tsx");
  assert.match(shared, /PRIMARY_CLASS = "[^"]*mari-chrome-control--dialog"/u);
  assert.match(shared, /SECONDARY_CLASS = "[^"]*mari-chrome-control--dialog"/u);
  assert.match(globals, /:root\[data-overhaul\] \.mari-chrome-control\.mari-chrome-control--dialog \{\s*min-height/u);
}

// p9-20: the default style's error colour is not the brand pink.
{
  const root = globals.slice(globals.indexOf("--primary: #ec4b97;"), globals.indexOf("--primary: #ec4b97;") + 900);
  assert.match(root, /--destructive: #ff6b6b;/u);
}

// p1-15 / p9-10: a persona with no picture shows its initial everywhere.
for (const file of ["components/chat/ConversationMessageBubble.tsx", "components/chat/ConversationMessageLine.tsx"]) {
  const source = read(file);
  assert.doesNotMatch(source, /isUser \? <User /u, `${file}: no person glyph for the user`);
  assert.match(source, /avatarInitial\(displayName\)/u);
}
assert.match(read("features/chat-settings/sections/cast-shared.tsx"), /avatarInitial\(persona\.name\)/u);

// p9-14: the help icon sits just before the fold arrow.
assert.match(css, /\.ov-cs \.mari-drawer__header > \.mari-drawer__help \{\s*order: 1;/u);

// p1-16: display size names grow in order; the phone composer hint fits.
{
  const en = JSON.parse(read("localization/locales/en.json")) as Record<string, string>;
  assert.equal(en["settings.appearance.displaySize.huge"], "Larger (22 px)");
  assert.equal(en["chat.input.mobile.message"], "Message…");
}

// p9-23: phone Theme page has no Edit; its reset shows at the end.
assert.match(
  read("components/overhaul/SettingsPage.tsx"),
  /EDIT_SECTIONS = new Set<SettingsSectionId>\(\["danger-zone"\]\)/u,
);
assert.match(mobileCss, /\.ovm-settings \.ovm-risky--last \{\s*order: 99;/u);

// p3-21 / p6-14: the Prompt viewer cuts its subtitle, not its title.
{
  const viewerCss = read("components/overhaul/prompt-viewer/prompt-viewer.css");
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
  read("styles/theme-tokens.css"),
  /:root:where\(\[data-visual-theme="sillytavern"\], \[data-visual-theme="stage"\]\) \{/u,
);

console.log("design-consistency-qc3 regression passed");
