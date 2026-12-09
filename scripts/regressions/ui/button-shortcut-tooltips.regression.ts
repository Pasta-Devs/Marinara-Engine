import assert from "node:assert/strict";

// Buttons that have a key name it in their tooltip and aria-keyshortcuts (QC panel 7 p7-12): the label follows the
// Shortcuts list's spelling (Ctrl+K, or ⌘K on a Mac), the aria value uses the standard key names.

const { buttonShortcut } = await import("../../../packages/client/src/lib/keyboard-shortcuts.js");
const { REGENERATE_KEYS } = await import("../../../packages/client/src/lib/message-keys.js");

assert.deepEqual(buttonShortcut(["Mod", "K"], false), { label: "Ctrl+K", aria: "Control+K" });
assert.deepEqual(buttonShortcut(["Mod", "K"], true), { label: "⌘K", aria: "Meta+K" });
assert.deepEqual(buttonShortcut(["Alt", "W"], false), { label: "Alt+W", aria: "Alt+W" });
assert.equal(buttonShortcut(REGENERATE_KEYS, false).aria, "Alt+R", "Regenerate names the key that regenerates");

console.log("button-shortcut-tooltips: ok");
