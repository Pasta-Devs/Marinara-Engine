import assert from "node:assert/strict";
import {
  searchSettings,
  SETTINGS_SEARCHABLE_CONTROLS,
  SETTINGS_SECTIONS,
  type SettingsSearchResult,
} from "../../../packages/client/src/lib/settings-registry.js";

const translate = (_key: string, fallback: string) => fallback;
const search = (query: string) => searchSettings(query, (text) => text, translate);
const controlIds = (results: SettingsSearchResult[]) =>
  results.flatMap((result) => (result.type === "control" ? [result.control.id] : []));

assert.deepEqual(search("   "), []);
const party = search("party")[0];
assert.ok(party?.type === "section" && party.section.id === "multiplayer", "party finds Multiplayer settings");
for (const query of ["phone", "tablet", "qr", "QR code", "address"]) {
  assert.ok(
    search(query).some((result) => result.type === "section" && result.section.id === "access-status"),
    `${query} finds the address and QR code in Access`,
  );
}
assert.ok(!search("wip").some((result) => result.type === "section" && result.section.id === "multiplayer"));
const font = search("Chat font size")[0];
assert.equal(font?.type, "control");
assert.ok(
  font?.type === "control" && font.control.label === "Chat font size",
  "an exact control label outranks broad section text",
);
assert.deepEqual(
  controlIds(search("bigger text")),
  ["chat-font-size"],
  "existing plain-language keywords participate in search",
);
assert.ok(controlIds(search("TYPEWRITER SPEED")).includes("streaming-speed"), "case-insensitive keyword phrases work");
assert.ok(controlIds(search("font size")).includes("chat-font-size"), "multiword search still works");
assert.deepEqual(search("a-setting-that-does-not-exist-92817"), []);
assert.ok(
  !controlIds(search("Android status bar")).includes("android-status-bar"),
  "the switch that only the old Android app has is not found anywhere else",
);
const chatFont = SETTINGS_SEARCHABLE_CONTROLS.find((control) => control.id === "chat-font-size")!;
const translated = searchSettings(
  "Schriftgröße",
  (text) => text,
  (key, fallback) => (key === chatFont.labelKey ? "Schriftgröße" : fallback),
);
assert.equal(translated[0]?.type === "control" ? translated[0].control.id : null, "chat-font-size");
for (const control of SETTINGS_SEARCHABLE_CONTROLS) {
  assert.ok(
    controlIds(search(control.label)).includes(control.id),
    `${control.id} remains discoverable by its original label`,
  );
}
for (const section of SETTINGS_SECTIONS) {
  assert.ok(
    search(section.label).some((result) => result.type === "section" && result.section.id === section.id),
    `${section.id} remains discoverable`,
  );
}
console.info(
  `Settings search passed: ${SETTINGS_SEARCHABLE_CONTROLS.length} controls and ${SETTINGS_SECTIONS.length} sections remain discoverable.`,
);

for (const [query, id] of [
  ["Google Fonts", "google-fonts"],
  ["Desktop sidebar side", "desktop-sidebar-side"],
  ["Turn context placement", "mari-context-depth"],
  ["Chat Chrome Text Color", "chat-chrome-text-color"],
  ["Background blur", "background-blur"],
  ["Conversation background image opacity", "conversation-background-image-opacity"],
  ["Narrator's Avatar Borders", "narrator-avatar-borders"],
  ["Expose media prompts before sending", "image-prompt-review"],
  ["Reduced paint effects", "roleplay-reduced-paint-effects"],
] as const) {
  assert.deepEqual(controlIds(search(query)).slice(0, 1), [id], query + " opens its precise control");
}
