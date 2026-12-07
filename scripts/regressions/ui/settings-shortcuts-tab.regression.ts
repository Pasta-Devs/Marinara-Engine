import assert from "node:assert/strict";

// A tablet without a keyboard has no Shortcuts tab in Settings, so the other nine fit one row (owner's call, Nov 29);
// its Touch gestures move to General, and search still finds Keyboard shortcuts. A keyboard counts as attached once a
// key arrives that an on-screen keyboard can't send.

const { isHardwareKeyPress } = await import("../../../packages/client/src/lib/hardware-keyboard.js");
const { OVERHAUL_SETTINGS_TABS, OVERHAUL_SETTINGS_TABS_NO_KEYBOARD, overhaulSettingsSearchTabs } =
  await import("../../../packages/client/src/components/overhaul/settings-tabs.js");

const key = (key: string, extra: Partial<KeyboardEvent> = {}) => ({
  key,
  keyCode: 0,
  isComposing: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...extra,
});

assert.equal(isHardwareKeyPress(key("j"), false), true, "a letter with no text field focused: a real keyboard");
assert.equal(isHardwareKeyPress(key("j"), true), false, "a letter typed into a field may be the on-screen keyboard");
assert.equal(isHardwareKeyPress(key("Enter"), true), false);
assert.equal(isHardwareKeyPress(key("Tab"), true), true, "on-screen keyboards have no Tab");
assert.equal(isHardwareKeyPress(key("Escape"), true), true);
assert.equal(isHardwareKeyPress(key("k", { metaKey: true }), true), true, "⌘ with a key");
assert.equal(isHardwareKeyPress(key("Meta", { metaKey: true }), true), false, "⌘ alone, in a field, says nothing yet");
assert.equal(isHardwareKeyPress(key("Unidentified", { keyCode: 229 }), false), false, "Android's composing key");
assert.equal(isHardwareKeyPress(key("a", { isComposing: true }), false), false);
for (const button of [
  "AudioVolumeUp",
  "AudioVolumeMute",
  "MediaPlayPause",
  "MediaTrackNext",
  "GoBack",
  "Power",
  "BrowserBack",
])
  assert.equal(isHardwareKeyPress(key(button), false), false, `${button}: a device or headset button, not a keyboard`);

const ids = (tabs: readonly { id: string }[]) => tabs.map((tab) => tab.id);
assert.ok(ids(OVERHAUL_SETTINGS_TABS).includes("shortcuts"));
assert.deepEqual(
  ids(OVERHAUL_SETTINGS_TABS_NO_KEYBOARD),
  ids(OVERHAUL_SETTINGS_TABS).filter((id) => id !== "shortcuts"),
  "only the Shortcuts tab goes, the order stays",
);
const general = OVERHAUL_SETTINGS_TABS_NO_KEYBOARD.find((tab) => tab.id === "general")!;
assert.equal(general.sections.at(-1), "touch-gestures", "Touch gestures moves to the end of General");
assert.ok(!OVERHAUL_SETTINGS_TABS.find((tab) => tab.id === "general")!.sections.includes("touch-gestures"));

const searched = overhaulSettingsSearchTabs(OVERHAUL_SETTINGS_TABS_NO_KEYBOARD);
const owners = (section: string) =>
  searched.filter((tab) => tab.sections.includes(section as never)).map((tab) => tab.id);
assert.deepEqual(owners("touch-gestures"), ["general"], "search finds Touch gestures once, under General");
assert.deepEqual(owners("keyboard-shortcuts"), ["shortcuts"], "…and still finds Keyboard shortcuts");
assert.equal(overhaulSettingsSearchTabs(OVERHAUL_SETTINGS_TABS), OVERHAUL_SETTINGS_TABS);

console.log("settings-shortcuts-tab regression passed");
