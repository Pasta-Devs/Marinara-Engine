import assert from "node:assert/strict";
import {
  areaMaxRect,
  areaZoneAt,
  clampFloatRect,
  clampFloatRectIn,
  clearOfSidebarRect,
  dockDropFits,
  docksAfterDrop,
  docksSqueezedBy,
  docksOnSide,
  dockToLeave,
  earlierDocksWidth,
  floatDockInsets,
  floatDockOrder,
  floatDockWidth,
  middleDockCap,
  middleResizeCap,
  middleSpare,
  nearBeacon,
  otherDocksRoom,
  outsideDockWidth,
  resizeFloatDock,
  resizeFloatRect,
  resizeFloatRectIn,
  snapZoneRect,
  withSidebarRoom,
  type FloatDocks,
} from "../../../packages/client/src/lib/snap-dock-layout";

// #10004: the snap zones and docks Prof. Mari's float was built on (#9818), shared by every floating window.
const view = { width: 1440, height: 900 };
const rem = 16;
const limits = { minWidth: 400, minHeight: 300 };

// 1. Each window brings its own minimum size.
{
  assert.deepEqual(clampFloatRect({ left: 0, top: 0, width: 100, height: 100 }, view, limits), {
    left: 0,
    top: 0,
    width: 400,
    height: 300,
  });
  assert.equal(floatDockWidth(100, view, rem, limits), 400);
  assert.equal(resizeFloatDock(500, "left", -300, view, limits), 400);
  // A dock further in gets half of what the outer docks leave, so the app keeps that half.
  assert.equal(floatDockWidth(900, view, rem, limits, 600), 420);
  assert.equal(resizeFloatDock(500, "right", -600, view, limits, 600), 420);
  assert.equal(floatDockWidth(900, view, rem, limits), 720, "the outermost dock keeps its half of the screen");
  assert.equal(floatDockWidth(500, view, rem, limits, 1000), 220, "below its minimum only when nothing else fits");
  assert.equal(
    resizeFloatRect({ left: 100, top: 100, width: 500, height: 500 }, "se", -400, -400, view, limits).width,
    400,
  );
}

// 2. Two docks on one side: Prof. Mari keeps the screen edge, whichever docked first.
{
  const docks: FloatDocks = { settings: { side: "left", width: 500 }, mari: { side: "left", width: 448 } };
  assert.deepEqual(
    docksOnSide(docks, "left").map((dock) => dock.id),
    ["mari", "settings"],
  );
  assert.deepEqual(floatDockInsets(docks), { left: 948, right: 0 });
  // Settings' side zone starts where Mari ends; hers starts at the edge.
  assert.equal(outsideDockWidth(docks, "settings", "left"), 448);
  assert.equal(outsideDockWidth(docks, "mari", "left"), 0);
  assert.equal(snapZoneRect("left", view, 500, 448).left, 448);
  // Its room in the AppShell row sits between Mari's and the sidebar (order -1).
  const mariOrder = floatDockOrder(docks, "mari")!;
  const settingsOrder = floatDockOrder(docks, "settings")!;
  assert.ok(mariOrder < settingsOrder && settingsOrder < -1);
}

// 3. On the right the outermost dock comes last, and a zone previewed before docking already leaves Mari room.
{
  const docks: FloatDocks = { mari: { side: "right", width: 448 } };
  assert.equal(outsideDockWidth(docks, "settings", "right"), 448);
  assert.deepEqual(snapZoneRect("right", view, 500, 448), { left: 1440 - 448 - 500, top: 0, width: 500, height: 900 });
  const both: FloatDocks = { ...docks, settings: { side: "right", width: 500 } };
  assert.ok(floatDockOrder(both, "mari")! > floatDockOrder(both, "settings")!);
  assert.ok(floatDockOrder(both, "settings")! > 0);
  assert.deepEqual(floatDockInsets(both), { left: 0, right: 948 });
  // A window that is not docked has no room.
  assert.equal(floatDockOrder(docks, "settings"), undefined);
}

// 4. Docks of other windows not on the list sort by id, so the order never depends on which docked first.
{
  const docks: FloatDocks = { b: { side: "left", width: 10 }, a: { side: "left", width: 20 } };
  assert.deepEqual(
    docksOnSide(docks, "left").map((dock) => dock.id),
    ["a", "b"],
  );
  assert.equal(outsideDockWidth(docks, "b", "left"), 20);
  assert.equal(outsideDockWidth(docks, "a", "left"), 0);
}

// 5. The budget goes by rank, on both sides: Mari keeps her half wherever Settings docks, and Settings gets half of
//    what she leaves, so the two never shrink each other back and forth.
{
  const docks: FloatDocks = { mari: { side: "left", width: 700 }, settings: { side: "right", width: 600 } };
  assert.equal(earlierDocksWidth(docks, "mari"), 0, "nothing ranks before Mari: Settings never shrinks her");
  assert.equal(earlierDocksWidth(docks, "settings"), 700, "Mari counts on the other side too");
  assert.equal(floatDockWidth(900, view, rem, limits, earlierDocksWidth(docks, "mari")), 720);
  const settings = floatDockWidth(900, view, rem, limits, earlierDocksWidth(docks, "settings"));
  assert.equal(settings, 370, "half of what Mari leaves");
  assert.ok(1440 - 700 - settings > 0, "the app keeps room between them");
}

// 6. The other windows' docks bound a window: their inner edges are its snap edges, it cannot slide behind them,
//    and its full-screen zone fills the space between them.
{
  const docks: FloatDocks = { mari: { side: "right", width: 448 }, settings: { side: "left", width: 400 } };
  const room = otherDocksRoom(docks, "settings");
  assert.deepEqual(room, { left: 0, right: 448 }, "its own dock is not in its way");
  assert.equal(areaZoneAt(1440 - 448 - 10, 400, view, room), "right", "the right edge is Mari's inner edge");
  assert.equal(areaZoneAt(1430, 400, view, room), "right", "behind her still means right");
  assert.equal(areaZoneAt(700, 400, view, room), null);
  assert.equal(areaZoneAt(10, 10, view, room), "max");
  const max = areaMaxRect({ ...view, top: 48 }, room);
  assert.equal(max.left, 12);
  assert.equal(max.left + max.width, 1440 - 448 - 12, "full screen stops short of Mari");
  const moved = clampFloatRectIn({ left: 1200, top: 100, width: 500, height: 400 }, view, room, limits);
  assert.equal(moved.left + moved.width, 1440 - 448, "a free window stops at her edge");
  const leftRoom = { left: 300, right: 0 };
  assert.equal(clampFloatRectIn({ left: 0, top: 0, width: 500, height: 400 }, view, leftRoom, limits).left, 300);
  assert.equal(areaZoneAt(320, 400, view, leftRoom), "left");
  const grown = resizeFloatRectIn({ left: 400, top: 100, width: 500, height: 400 }, "e", 1000, 0, view, room, limits);
  assert.equal(grown.left + grown.width, 1440 - 448, "a resize stops at her edge too");
  // Squeezed below its minimum, it keeps what is there instead of collapsing.
  const tight = clampFloatRectIn({ left: 0, top: 0, width: 500, height: 400 }, view, { left: 800, right: 600 }, limits);
  assert.ok(tight.width >= 1 && tight.left >= 800);
}

// 7. #10021: the full-screen zone stops at the open sidebar too, on whichever side it sits; a closed one is no room.
{
  const room = { left: 0, right: 448 };
  assert.deepEqual(withSidebarRoom(room, { side: "right", width: 320 }), { left: 0, right: 768 }, "inside Mari's dock");
  assert.deepEqual(withSidebarRoom(room, { side: "left", width: 320 }), { left: 320, right: 448 });
  assert.equal(withSidebarRoom(room, { side: "left", width: 0 }), room, "a closed sidebar changes nothing");
  const max = areaMaxRect({ ...view, top: 48 }, withSidebarRoom({ left: 0, right: 0 }, { side: "left", width: 320 }));
  assert.equal(max.left, 320 + 12, "full screen starts beside the sidebar");
  assert.equal(max.left + max.width, 1440 - 12);
}

// 8. #10024: the docks and the open sidebar leave the app's middle the top bar's whole row.
{
  // 1600px screen, a 350px sidebar, a top bar that needs 400px: the docks share 850px.
  const spare = middleSpare(1600, 350, 400);
  assert.equal(spare, 850);
  assert.equal(middleSpare(1600, 350, 0), Infinity, "an unmeasured top bar turns the guard off");
  const docks: FloatDocks = {
    mari: { side: "right", width: 450, min: 360 },
    characters: { side: "left", width: 300, min: 320 },
  };
  // Dragging its edge, a dock stops where the row would be cut off; the others stay as they are.
  assert.equal(middleResizeCap(docks, "characters", 320, spare), 400);
  assert.equal(
    resizeFloatDock(300, "left", 600, view, limits, 0, middleResizeCap(docks, "characters", 320, spare)),
    400,
  );
  assert.equal(middleResizeCap(docks, "characters", 320, Infinity), Infinity);
  // Drawn: the docks before it (Prof. Mari first, then the order they docked in) at their width, the later ones at
  // their minimum. Never under its own minimum.
  assert.equal(middleDockCap(docks, "mari", 360, spare), 850 - 320, "Mari leaves the panel its minimum");
  assert.equal(middleDockCap(docks, "characters", 320, spare), 400);
  const both: FloatDocks = { ...docks, personas: { side: "right", width: 300, min: 320 } };
  assert.equal(middleDockCap(both, "characters", 320, spare), 320, "squeezed to its minimum, not below");
  assert.equal(
    floatDockWidth(900, view, rem, limits, 0, middleDockCap(docks, "characters", 320, spare)),
    400,
    "a saved width wider than the room is drawn narrower and kept",
  );
  // A drop needs room for every dock at its minimum, the panel it swaps out not counted; else that edge stays dark.
  assert.equal(
    dockDropFits(docks, "personas", "right", 320, spare),
    false,
    "450 + 320 + 320 > 850 at minimum: 360 + 640",
  );
  assert.equal(dockDropFits(docks, "personas", "right", 320, 1100), true);
  assert.equal(dockDropFits(docks, "lorebooks", "left", 320, spare), true, "it takes Characters' side, so she leaves");
  assert.deepEqual(Object.keys(docksAfterDrop(docks, "lorebooks", "left")), ["mari"]);
  assert.deepEqual(Object.keys(docksAfterDrop(docks, "mari", "left")), ["mari", "characters"], "Mari swaps no one");
  // Room gone later (a narrower screen, the sidebar opened): the last one docked leaves, never Mari.
  assert.equal(dockToLeave(docks, spare), null);
  assert.equal(dockToLeave(both, spare), "personas");
  assert.equal(dockToLeave(both, 300), "personas");
  assert.equal(dockToLeave({ mari: docks.mari! }, 100), null);
  assert.equal(middleDockCap({ mari: docks.mari! }, "mari", 360, 300), 300, "Mari never leaves, so she gets narrower");
  assert.equal(middleResizeCap({ mari: docks.mari! }, "mari", 360, 300), 300, "and stays narrower while resized");
  assert.equal(middleResizeCap(docks, "characters", 320, 500), 320, "a panel's resize keeps its minimum");
}

// 9. #10047: Prof. Mari at an edge squeezes in outside the panel docked there; a panel replaces it instead.
{
  const docks: FloatDocks = {
    characters: { side: "right", width: 400, min: 320 },
    lorebooks: { side: "left", width: 380 },
  };
  assert.deepEqual(docksSqueezedBy(docks, "mari", "right"), ["characters"]);
  assert.deepEqual(docksSqueezedBy(docks, "mari", "left"), ["lorebooks"]);
  assert.deepEqual(docksSqueezedBy(docks, "presets", "right"), [], "a panel squeezes no one: it swaps");
  assert.deepEqual(docksSqueezedBy({ mari: { side: "right", width: 450 } }, "mari", "right"), [], "not herself");
}

// 10. #10047: the home beacon reaches around its button from its edges; a button not laid out is never near.
{
  const button = { left: 1000, top: 8, width: 32, height: 32 };
  assert.equal(nearBeacon(1016, 24, button, 85), true, "on the button");
  assert.equal(nearBeacon(1032 + 85, 24, button, 85), true, "at the reach, beside it");
  assert.equal(nearBeacon(1032 + 86, 24, button, 85), false, "just past it");
  assert.equal(nearBeacon(1016, 40 + 85, button, 85), true, "below it");
  assert.equal(nearBeacon(1032 + 61, 40 + 61, button, 85), false, "the corner reach is round");
  assert.equal(nearBeacon(10, 10, { left: 0, top: 0, width: 0, height: 0 }, 85), false, "a hidden button");
}

// 11. #10124: a free window drawn clear of the open sidebar moves beside it at its own size; one that does not reach
// into it, would not fit beside it, or has no sidebar stays where it is.
{
  const view = { width: 1440, height: 900, top: 51 };
  const right = { side: "right" as const, width: 320 };
  const editor = { left: 210, top: 63, width: 1020, height: 816 };
  assert.deepEqual(clearOfSidebarRect(editor, view, right), { ...editor, left: 88 }, "shifted left of it, same size");
  const small = { left: 40, top: 63, width: 600, height: 500 };
  assert.deepEqual(clearOfSidebarRect(small, view, right), small, "not reaching into it");
  const wide = { ...editor, left: 100, width: 1200 };
  assert.deepEqual(clearOfSidebarRect(wide, view, right), wide, "too wide to fit beside it: as it is");
  const left = { side: "left" as const, width: 320 };
  assert.deepEqual(clearOfSidebarRect(editor, view, left), { ...editor, left: 332 }, "a sidebar on the left");
  assert.deepEqual(clearOfSidebarRect(editor, view, { side: "right", width: 0 }), editor, "no sidebar");
}

console.log("snap-dock-layout regression passed");
