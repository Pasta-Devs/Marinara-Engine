import assert from "node:assert/strict";
import {
  clampFloatRect,
  docksOnSide,
  floatDockInsets,
  floatDockOrder,
  floatDockWidth,
  outsideDockWidth,
  resizeFloatDock,
  resizeFloatRect,
  snapZoneRect,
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

console.log("snap-dock-layout regression passed");
