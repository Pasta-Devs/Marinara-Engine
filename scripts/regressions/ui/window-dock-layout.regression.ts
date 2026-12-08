// Docked windows (layout D, Dec 8): windows dock in columns beside the chat, stack and share tabs; there is one room
// check for every way of docking; narrowing folds columns only on screen, so the user's columns come back.
import assert from "node:assert/strict";
import {
  DOCK_COLUMN_MIN_WIDTH,
  EMPTY_DOCK_LAYOUT,
  dockAsTab,
  dockBySide,
  dockInNewColumn,
  dockRoom,
  dockStacked,
  findDockPlacement,
  fitDockLayout,
  parseDockLayout,
  removeDockedWindow,
  visibleDockLayout,
} from "../../../packages/client/src/lib/window-dock-layout.js";

const summary = (layout: { columns: { side: string; width: number; panes: { tabs: string[]; active: string }[] }[] }) =>
  layout.columns.map(
    (column) => `${column.side}${column.width}:${column.panes.map((pane) => pane.tabs.join("+")).join("/")}`,
  );

// Dock, stack below, add as a tab.
let layout = dockInNewColumn(EMPTY_DOCK_LAYOUT, "world", "left", 380);
const worldPane = findDockPlacement(layout, "world")!.pane.id;
layout = dockStacked(layout, "characters", worldPane, "below");
const charactersPane = findDockPlacement(layout, "characters")!.pane.id;
layout = dockAsTab(layout, "quests", charactersPane);
assert.deepEqual(summary(layout), ["left380:world/characters+quests"]);
assert.equal(findDockPlacement(layout, "quests")!.pane.active, "quests", "a window added as a tab shows");

// Moving the last window out of a pane removes the pane, and an empty column goes too.
layout = removeDockedWindow(layout, "world");
assert.deepEqual(summary(layout), ["left380:characters+quests"]);
assert.deepEqual(summary(removeDockedWindow(removeDockedWindow(layout, "characters"), "quests")), []);

// Closed windows keep their place but take no room.
const right = dockInNewColumn(layout, "summary", "right", 340);
assert.deepEqual(summary(visibleDockLayout(right, new Set(["characters", "summary"]))), [
  "left380:characters",
  "right340:summary",
]);
assert.deepEqual(summary(visibleDockLayout(right, new Set(["quests"]))), ["left380:quests"]);

// One room check: a new column while the chat keeps its minimum, else stacked with the last window on that side.
assert.equal(dockRoom(right, "right", 900, 480).newColumnWidth, 380);
const noRoom = dockRoom(right, "right", 600, 480);
assert.equal(noRoom.newColumnWidth, null);
assert.equal(noRoom.fallback?.how, "stack");
assert.deepEqual(summary(dockBySide(right, "echo", "right", noRoom)), [
  "left380:characters+quests",
  "right340:summary/echo",
]);

// Fitting never changes the wanted layout: columns narrow, then fold into a neighbour, and come back with room.
const three = dockInNewColumn(dockInNewColumn(EMPTY_DOCK_LAYOUT, "a", "left", 380), "b", "right", 380);
const wide = fitDockLayout(three, 1500, 480);
assert.deepEqual(summary(wide), ["left380:a", "right380:b"]);
const narrower = fitDockLayout(three, 1100, 480);
assert.ok(narrower.columns.every((column) => column.width >= DOCK_COLUMN_MIN_WIDTH));
assert.equal(narrower.columns.length, 2, "narrowing comes before folding");
const folded = fitDockLayout(three, 900, 480);
assert.equal(folded.columns.length, 1);
assert.deepEqual(folded.folded, ["b"]);
assert.deepEqual(summary(three), ["left380:a", "right380:b"], "the wanted layout is untouched");

// A stored layout is read defensively.
assert.deepEqual(
  parseDockLayout({
    columns: [{ side: "up", panes: [] }, null, { side: "left", width: 5, panes: [{ tabs: ["x", 3] }] }],
  }).columns.map((c) => [c.side, c.width, c.panes[0]!.tabs]),
  [["left", DOCK_COLUMN_MIN_WIDTH, ["x"]]],
);
assert.deepEqual(parseDockLayout("nonsense"), EMPTY_DOCK_LAYOUT);

console.log("window-dock-layout regression passed");
