// QC panel 8 (V-83, V-87): docked Chat settings makes the sidebar step aside only when the chat would fall under its
// 560 px minimum, and the Trackers window docks by default only while the chat keeps that minimum beside it.
import assert from "node:assert/strict";
import {
  DOCK_COLUMN_MIN_WIDTH,
  defaultDockColumnWidth,
  sidebarStepAside,
  type SidebarStepAsideInput,
} from "../../../packages/client/src/lib/window-dock-layout.js";

const base: SidebarStepAsideInput = {
  chatSettingsDocked: true,
  sidebarOpen: true,
  chatWidth: 680,
  sidebarWidth: 380,
  steppedAside: false,
  kept: false,
  chatMinWidth: 560,
};

// 1440 with the sidebar at 380 and Chat settings docked: the chat keeps about 680 px, nothing moves.
assert.equal(sidebarStepAside(base), null);
// 1280 with a skinny 280 px sidebar: 620 px is still above the minimum.
assert.equal(sidebarStepAside({ ...base, chatWidth: 620, sidebarWidth: 280 }), null);
// 1280 with the sidebar at 380: 520 px is under the minimum, so the sidebar steps aside.
assert.equal(sidebarStepAside({ ...base, chatWidth: 520 }), "hide");
// Not while Chat settings floats or is closed, and not once the person brought the sidebar back themselves.
assert.equal(sidebarStepAside({ ...base, chatWidth: 520, chatSettingsDocked: false }), null);
assert.equal(sidebarStepAside({ ...base, chatWidth: 520, kept: true }), null);
// A sidebar the person closed is not this rule's to bring back.
assert.equal(sidebarStepAside({ ...base, sidebarOpen: false, chatWidth: 900 }), null);

const away: SidebarStepAsideInput = { ...base, sidebarOpen: false, steppedAside: true, chatWidth: 900 };
// Away at 1280 (the chat now 900 px): it stays away, since bringing it back would leave 520 px again.
assert.equal(sidebarStepAside(away), null);
// Chat settings closes or floats: it comes back.
assert.equal(sidebarStepAside({ ...away, chatSettingsDocked: false }), "restore");
// The window grows until the chat keeps its minimum with the sidebar back (with a little slack against flicker).
assert.equal(sidebarStepAside({ ...away, chatWidth: 380 + 560 }), null);
assert.equal(sidebarStepAside({ ...away, chatWidth: 380 + 560 + 16 }), "restore");
// The person pressed Library: nothing more to do.
assert.equal(sidebarStepAside({ ...away, sidebarOpen: true }), null);

// Trackers (22rem, 352 px) beside a 1440 chat with the sidebar hidden: its own width, the chat keeps 1088 px.
assert.equal(defaultDockColumnWidth(1440, 352, 560), 352);
// 1280 with the sidebar: a 900 px main area leaves 340 px, so the chat stays at 560 px.
assert.equal(defaultDockColumnWidth(900, 352, 560), 340);
// With the sidebar and Chat settings open (520 px of chat) there is no room: it floats.
assert.equal(defaultDockColumnWidth(520, 352, 560), null);
// A column narrower than the dock's minimum doesn't count as room.
assert.equal(defaultDockColumnWidth(560 + DOCK_COLUMN_MIN_WIDTH - 1, 352, 560), null);
assert.equal(defaultDockColumnWidth(560 + DOCK_COLUMN_MIN_WIDTH, 352, 560), DOCK_COLUMN_MIN_WIDTH);

console.log("wide-screen dock (QC panel 8) regression passed");
