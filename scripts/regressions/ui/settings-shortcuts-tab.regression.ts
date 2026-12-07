import assert from "node:assert/strict";

// Settings has a Shortcuts tab on every device, with Keyboard shortcuts and Touch gestures, as on a phone (QC panel 5,
// p8-12). A keyboard counts as attached once a key arrives that an on-screen keyboard can't send.

const { isHardwareKeyPress } = await import("../../../packages/client/src/lib/hardware-keyboard.js");
const { OVERHAUL_SETTINGS_TABS, overhaulSettingsTabFor } =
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

assert.deepEqual(
  OVERHAUL_SETTINGS_TABS.find((tab) => tab.id === "shortcuts")?.sections,
  ["keyboard-shortcuts", "touch-gestures"],
);
assert.equal(overhaulSettingsTabFor("touch-gestures"), "shortcuts", "Touch gestures opens on the Shortcuts tab");
assert.ok(!OVERHAUL_SETTINGS_TABS.find((tab) => tab.id === "general")!.sections.includes("touch-gestures"));

console.log("settings-shortcuts-tab regression passed");
