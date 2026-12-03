import assert from "node:assert/strict";
import { homeLoadsEarlier, messageStepTarget } from "../../../packages/client/src/lib/message-keys.js";
import { nextSplitRegion, splitRegionStep } from "../../../packages/client/src/lib/split-view-env.js";
import { buildOmnibarSplitCommands } from "../../../packages/client/src/lib/omnibar-results.js";
import { KEYBOARD_SHORTCUT_GROUPS } from "../../../packages/client/src/lib/keyboard-shortcuts.js";

// QC panel 4 #20, #51: keyboard in chats and split view.

// Home on the first loaded message asks for the earlier ones; anywhere else it moves as before.
assert.equal(homeLoadsEarlier(0, "first", true), true, "Home on the first loaded message loads earlier ones");
assert.equal(homeLoadsEarlier(0, "first", false), false, "nothing older: Home stays");
assert.equal(homeLoadsEarlier(3, "first", true), false, "from further down, Home goes to the first loaded one");
assert.equal(homeLoadsEarlier(0, "last", true), false);
assert.equal(messageStepTarget(5, 3, "first"), 0);

// F6 goes round top bar, main side, second side; Shift+F6 goes back.
const key = (k: string, shift = false) => ({ key: k, shiftKey: shift, altKey: false, ctrlKey: false, metaKey: false });
assert.equal(splitRegionStep(key("F6")), 1);
assert.equal(splitRegionStep(key("F6", true)), -1);
assert.equal(splitRegionStep({ ...key("F6"), ctrlKey: true }), 0, "Ctrl+F6 is not ours");
assert.equal(splitRegionStep(key("F5")), 0);
assert.equal(nextSplitRegion("top", 1), "main");
assert.equal(nextSplitRegion("main", 1), "second");
assert.equal(nextSplitRegion("second", 1), "top");
assert.equal(nextSplitRegion("top", -1), "second");
assert.equal(nextSplitRegion("main", -1), "top");

// Ctrl+K offers "Close split view" only while a split is open.
const t = ((_key: string, fallback?: string) => fallback ?? _key) as never;
assert.deepEqual(buildOmnibarSplitCommands({ query: "close split", splitOpen: false, t }), []);
const rows = buildOmnibarSplitCommands({ query: "close split", splitOpen: true, t });
assert.equal(rows[0]?.id, "split:close");
assert.equal(rows[0]?.action?.kind, "close-split");
assert.equal(
  buildOmnibarSplitCommands({ query: "split", splitOpen: true, t })[0]?.id,
  "split:close",
  "a word finds it",
);
assert.deepEqual(buildOmnibarSplitCommands({ query: "spaghetti", splitOpen: true, t }), []);

// Settings › Shortcuts lists F6.
assert.ok(
  KEYBOARD_SHORTCUT_GROUPS.some((group) =>
    group.shortcuts.some((shortcut) => shortcut.labelKey === "shortcuts.navigation.splitRegions"),
  ),
  "F6 is in the shortcut list",
);

console.log("keyboard in chats and split view: ok");
