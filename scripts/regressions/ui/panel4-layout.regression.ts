// regression-layout: source-path these are layout rules and markup, so the source text is what is checked.
// QC panel 4 layout fixes (team "layout"): ultrawide widths, the steady tab strip, Library page shells, control
// dialects, light-style contrast, alignment and copy.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path: string) =>
  readFileSync(new URL(path, new URL("../../../packages/client/src/", import.meta.url)), "utf8");
const css = source("styles/overhaul.css");
const ultrawide = source("styles/ultrawide.css");

// #2: a Conversation chat on ultrawide is centred at Home's width; narrower windows are not matched.
const wideBlock = ultrawide.slice(ultrawide.indexOf("@container mari-main (min-width: 120rem)"));
assert.match(
  wideBlock,
  /\[data-chat-mode="conversation"\] \[data-composer="conversation"\] \{[^}]*max-width: var\(--mari-convo-column, var\(--ov-page-max, 82rem\)\);[^}]*margin-left: auto;[^}]*margin-right: auto;/u,
);
assert.doesNotMatch(
  ultrawide.slice(0, ultrawide.indexOf("@container mari-main (min-width: 120rem)")),
  /--mari-convo-column/u,
);

// #3: Connections never gets more (narrower) columns than it needs, and the parameters grid gets short cells.
const masonry = source("components/overhaul/MasonryColumns.tsx");
assert.match(masonry, /const MIN_COLUMN_REM = 26;/u);
assert.match(masonry, /Math\.min\(count, Math\.max\(2, items\.length\)\)/u);
assert.match(
  source("components/ui/GenerationParametersEditor.tsx"),
  /@\[64rem\]:grid-cols-\[repeat\(auto-fill,minmax\(20rem,1fr\)\)\]/u,
);
assert.match(css, /\.ov-vw:not\(\.has-item\) \{\s*--ov-vw-list-width: clamp\(17rem, 30%, 26rem\);/u);

// Tab widths stable: Chat settings keeps its place on every tab (disabled with no chat on screen) and the game pane
// button has a held place while a game tab is open. The button shows only its name (the mode and model are in its
// tooltip), so it never takes room from the tabs.
const topBar = source("components/overhaul/OverhaulTopBar.tsx");
assert.match(topBar, /className="ov-topbar__chat" data-chat-settings-slot=""/u);
assert.match(topBar, /disabled\s+title=\{localize\("Open a chat to use Chat settings"\)\}/u);
assert.doesNotMatch(topBar, /localize\("No chat open"\)/u);
assert.match(topBar, /aria-description=\{summary \|\| undefined\}/u);
assert.match(topBar, /gameTabOpen \? \(\s*<span className="ov-icon-btn ov-topbar__chat-spacer"/u);
assert.doesNotMatch(css, /\.ov-topbar__chat \[data-chat-settings-summary\]/u);
assert.doesNotMatch(source("components/overhaul/DesktopTabStrip.tsx"), /data-tabs-full/u);

// #19: the viewer landings reserve the gallery pages' scrollbar gutter; Regex and Custom tools explain themselves and
// offer + New; a sideways tablet keeps Lorebooks' and Characters' header on one row.
assert.match(
  css,
  /:root:not\(\[data-overhaul="mobile"\]\) \.ov-vw:not\(\.has-item\) \.ov-vw__top \{\s*overflow: hidden;\s*scrollbar-gutter: stable;\s*border-bottom: 0;/u,
);
const viewers = source("components/overhaul/LibraryViewers.tsx");
assert.equal(viewers.match(/\n {6}emptyNew\n/gu)?.length, 2);
assert.match(viewers, /emptyNew \? \(\s*<button type="button" className="ov-btn" onClick=\{onNew\}>/u);
assert.match(
  css,
  /@container mari-main \(min-width: 44\.01rem\) and \(max-width: 52rem\) \{\s*:root:not\(\[data-overhaul="mobile"\]\) \.ov-gallery__head > \.ov-btn > \.ov-gallery__btn-label \{\s*display: none;/u,
);
for (const page of ["components/overhaul/LibraryTables.tsx", "components/overhaul/CardGallery.tsx"]) {
  assert.equal(source(page).match(/<span className="ov-gallery__btn-label">/gu)?.length, 2, page);
}

// #47: Home starts where the Library pages do on a computer; the Data backup block has no extra inset; the persona
// row's edit pencil lines up with the Characters rows'.
assert.match(
  css,
  /:root\[data-overhaul\]:not\(\[data-overhaul="mobile"\]\) \[data-component="HomeBrowserHub\.HomePage"\] > \.relative \{\s*padding: 1\.5rem 2rem;/u,
);
assert.match(
  css,
  /:root\[data-overhaul\]:not\(\[data-overhaul="mobile"\]\) \.mari-home-hero h1 \{\s*font-size: 2\.25rem !important;/u,
);
assert.match(
  source("components/panels/SettingsPanel.tsx"),
  /overhaulLook \? undefined : "rounded-lg border border-\[var\(--border\)\]\/70 bg-\[var\(--secondary\)\]\/35 p-2\.5"/u,
);
const personaRow = source("features/chat-settings/sections/PersonaSection.tsx");
assert.match(personaRow, /flex items-center gap-2 rounded-lg bg-\[var\(--primary\)\]\/10 px-2 py-2/u);
assert.match(personaRow, /ml-auto flex shrink-0 items-center gap-2"/u);

// #46: light-style off switches share one 3:1 token; the swipe counter gets a backing over a chat picture; the New
// tile has a visible edge in light styles.
const globals = source("styles/globals.css");
assert.match(
  globals,
  /\[data-theme="light"\] \{\s*color-scheme: light;[^}]*--ov-switch-off: color-mix\(in srgb, var\(--foreground\) 52%, var\(--background\)\);/u,
);
assert.match(
  globals,
  /\.mari-chat-option-switch \{\s*background: var\(--ov-switch-off, var\(--marinara-chat-option-switch-off\)\);/u,
);
assert.match(css, /\.ov-switch \{[^}]*background: var\(--ov-switch-off, /u);
assert.match(
  source("components/panels/settings/SettingControls.tsx"),
  /: "bg-\[var\(--ov-switch-off,var\(--border\)\)\]"/u,
);
assert.match(
  source("components/chat/ChatRoleplaySurface.tsx"),
  /data-chat-background=\{shownChatBackground \? "" : undefined\}/u,
);
assert.match(
  css,
  /\[data-chat-mode="roleplay"\]\[data-chat-background\]\)\s*\.ov-rpf\.ov-rpf--below\s*:is\(\.ov-rpf__swipes, \.ov-rpf__meta\) \{/u,
);
assert.match(
  css,
  /:root\[data-theme="light"\] \.ov-card__art--new \{\s*border-color: color-mix\(in srgb, var\(--foreground\) 30%, transparent\);/u,
);

// #18: Settings uses the app's Select, not a native <select> (Colour scheme, Font, Made for, Look on this device,
// the Accessibility dropdowns, an extension's Runtime).
for (const file of [
  "components/panels/SettingsPanel.tsx",
  "components/panels/settings/AccessibilitySettings.tsx",
  "components/panels/DeviceLookSetting.tsx",
  "components/panels/settings/PersonalExtensionsSettings.tsx",
]) {
  assert.doesNotMatch(source(file), /<select\b/u, file);
}

// AIO opaque background: the page is one opaque sheet that themes paint like their Library tables (as Docs).
assert.match(
  source("components/overhaul/prompt-viewer/PromptViewerPage.tsx"),
  /className="ov-prompt-viewer ov-table-wrap" data-component="PromptViewer"/u,
);
assert.match(
  source("components/overhaul/prompt-viewer/prompt-viewer.css"),
  /\.ov-prompt-viewer\.ov-table-wrap \{[^}]*background-color: var\(--background\);\s*background-image: linear-gradient\(var\(--card\), var\(--card\)\);\s*container: kaio \/ inline-size;/u,
);

// #18: Chat settings uses the app's Select too; "No summaries yet" shows once; Send on Enter ticks the modes it is on in.
for (const file of [
  "features/chat-settings/ChatSettingsDrawer.tsx",
  "features/chat-settings/PictureCheckFields.tsx",
  "features/chat-settings/sections/ChatThemeSection.tsx",
]) {
  assert.doesNotMatch(source(file), /<select\b/u, file);
}
assert.doesNotMatch(source("components/chat/ChatSummaryPanel.tsx"), /"ui\.chat\.summarypopover\.noSummariesYet"/u);
assert.match(
  source("components/panels/SettingsPanel.tsx"),
  /\{enterToSendRP \? <Check size="0\.75rem" aria-hidden="true" \/> : null\}/u,
);

// #52: plain, translated style descriptions; Chat settings search opens a section at its top; the composer's media
// tabs keep each name on one line; a found setting's ring sits off the row.
const settingsPanel = source("components/panels/SettingsPanel.tsx");
assert.doesNotMatch(settingsPanel, /Y2K \/ retro aesthetic/u);
assert.match(settingsPanel, /descKey: "ui\.panels\.appearancesettings\.visualStyleDesc\.default"/u);
const en = JSON.parse(source("localization/locales/en.json")) as Record<string, string>;
assert.equal(en["ui.panels.appearancesettings.visualStyleDesc.default"], "Plum and pink, with a starry backdrop");
assert.doesNotMatch(en["ui.panels.appearancesettings.chooseHowTheEntireAppLooksMarinaraUsesA"]!, /Y2K/u);
const find = source("features/chat-settings/ChatSettingsFind.tsx");
assert.equal(find.match(/markFound\(header \?\? root, sectionToggle, mayFocus\(\), "start"\)/gu)?.length, 3);
assert.match(
  globals,
  /\[data-conversation-media-picker\] \[role="tablist"\] > \[role="tab"\] > span \{[^}]*white-space: nowrap;/u,
);
assert.match(
  css,
  /\[id\^="settings-control-"\]\.ov-flash\.ov-flash \{\s*border-radius: 0\.375rem;\s*outline-offset: 3px !important;/u,
);

// #29 (app side): a pinned name line falls back to the page colour when a theme sets no bubble paint.
assert.match(
  source("styles/theme-tokens.css"),
  /var\(--mari-chat-surface-paint, var\(--mari-rp-bubble-bg, var\(--background\)\)\)/u,
);

// #18 round 2: one drawn checkbox, one switch size, one segmented control and one number field in Settings and
// Chat settings; field labels in sentence case; the summaries' empty line is a box, not a pill.
assert.match(source("components/ui/Checkbox.tsx"), /cn\("mari-checkbox h-4 w-4 /u);
assert.doesNotMatch(source("components/ui/Checkbox.tsx"), /accent-/u);
assert.match(globals, /\.mari-checkbox \{[^}]*appearance: none;/u);
assert.match(
  globals,
  /\.mari-checkbox:is\(:checked, :indeterminate\) \{[^}]*var\(--mari-checkbox-on, var\(--primary\)\)/u,
);
for (const file of [
  "components/panels/settings/ProfileImportChoices.tsx",
  "components/panels/settings/ThemeImportPreview.tsx",
  "features/chat-settings/sections/ChatThemeSection.tsx",
]) {
  assert.match(source(file), /mari-checkbox/u, file);
}
assert.match(css, /\.ov-switch \{[^}]*width: 2\.25rem;/u);
assert.match(css, /\[data-ov-settings-sections\] \.omnibar-settings-menu__segmented \{/u);
assert.match(source("components/ui/DraftNumberInput.tsx"), /data-number-field=""/u);
assert.match(
  css,
  /:is\(\[data-ov-settings-sections\], \.ov-cs\) :is\(\[data-number-field\], input\[type="number"\]\) \{[^}]*text-align: right;/u,
);
assert.match(source("components/chat/ChatSummaryPanel.tsx"), /data-summary-empty=""/u);
assert.match(css, /button\.border-dashed\[data-summary-empty\] \{/u);
assert.equal(en["ui.chat.summarypopover.summaryScope"], "Summary scope");
for (const file of [
  "features/chat-settings/sections/ChatTagsEditor.tsx",
  "features/chat-settings/sections/ChatNameSection.tsx",
  "features/chat-settings/agents/AgentPromptTemplateSelect.tsx",
]) {
  assert.doesNotMatch(source(file), /\buppercase\b/u, file);
}
