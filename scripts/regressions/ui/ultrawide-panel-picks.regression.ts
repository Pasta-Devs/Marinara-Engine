// Ultrawide list + detail (owner, Dec 2: approach B). The breakpoints follow the main area, not the window. A click
// opens a Library item on every screen (owner, Dec 8: QC panel 5, X1, where a click only picked on ultrawide); with
// the side panel showing, the panel follows the item the mouse rests on (or the keyboard moves to):
//   - below 120rem of main area nothing changes;
//   - a pointer passing over items on its way somewhere picks none of them; resting on one picks it;
//   - the arrow keys walk a list of rows and stop at its ends.
import assert from "node:assert/strict";
import {
  uwTierFor,
  UW_ULTRA_REM,
  UW_WIDE_REM,
} from "../../../packages/client/src/components/overhaul/ultrawide/main-area.js";
import {
  createHoverPick,
  UW_HOVER_PICK_MS,
  uwStep,
} from "../../../packages/client/src/components/overhaul/ultrawide/uw-select.js";

// ── 1. Tiers: 1440/1920/2048 windows stay base; 2560 is wide; 3440 is ultra (380px sidebar, 16px rem) ──
{
  const sidebar = 380;
  assert.equal(uwTierFor(1440 - sidebar, 16), "base");
  assert.equal(uwTierFor(1920 - sidebar, 16), "base");
  assert.equal(uwTierFor(2048 - sidebar, 16), "base");
  assert.equal(uwTierFor(2560 - sidebar, 16), "wide");
  assert.equal(uwTierFor(3440 - sidebar, 16), "ultra");
  // Exactly at the breakpoints, as the container queries (min-width) read them.
  assert.equal(uwTierFor(UW_WIDE_REM * 16 - 1, 16), "base");
  assert.equal(uwTierFor(UW_WIDE_REM * 16, 16), "wide");
  assert.equal(uwTierFor(UW_ULTRA_REM * 16, 16), "ultra");
  // A split at 3440 halves the main area: each side is below wide, so the panels step aside.
  assert.equal(uwTierFor((3440 - sidebar) / 2, 16), "base");
  // A bigger text size (rem) raises the breakpoints with it.
  assert.equal(uwTierFor(2560 - sidebar, 20), "base");
  // No main area yet (0 px) is base.
  assert.equal(uwTierFor(0, 16), "base");
}

// ── 2. Hover: the panel shows the item the mouse rests on, never one it only passes over ──
{
  // Fake timers: a list of pending runs, and a clock moved by hand.
  let now = 0;
  let pending: { at: number; run: () => void; id: number }[] = [];
  let nextId = 1;
  const timers = {
    set: (run: () => void, ms: number) => {
      const id = nextId++;
      pending.push({ at: now + ms, run, id });
      return id;
    },
    clear: (id: unknown) => {
      pending = pending.filter((entry) => entry.id !== id);
    },
  };
  const advance = (ms: number) => {
    now += ms;
    for (const entry of pending.filter((item) => item.at <= now)) {
      pending = pending.filter((item) => item !== entry);
      entry.run();
    }
  };
  const picks: string[] = [];
  const hover = createHoverPick((id) => picks.push(id), timers);

  hover.enter("a");
  advance(UW_HOVER_PICK_MS - 1);
  assert.deepEqual(picks, [], "Not picked before the pointer has rested");
  advance(1);
  assert.deepEqual(picks, ["a"], "Resting on an item picks it");

  // Sweeping across b and c on the way to the panel: neither is picked, a stays shown.
  hover.leave();
  hover.enter("b");
  advance(40);
  hover.leave();
  hover.enter("c");
  advance(40);
  hover.leave();
  advance(1000);
  assert.deepEqual(picks, ["a"], "Items the pointer only passes over are not picked");

  // Moving straight from one item onto the next restarts the wait for the new one.
  hover.enter("b");
  advance(100);
  hover.enter("c");
  advance(UW_HOVER_PICK_MS);
  assert.deepEqual(picks, ["a", "c"], "Only the item the pointer stays on is picked");

  // Cancel (the panel went away, or the page closed) drops a pending pick.
  hover.enter("d");
  hover.cancel();
  advance(1000);
  assert.deepEqual(picks, ["a", "c"]);
}

// ── 3. Arrow keys walk the rows ──
{
  const rows = ["a", "b", "c"];
  assert.equal(uwStep(rows, null, "ArrowDown"), "a");
  assert.equal(uwStep(rows, "a", "ArrowDown"), "b");
  assert.equal(uwStep(rows, "c", "ArrowDown"), "c", "Stops at the last row");
  assert.equal(uwStep(rows, "b", "ArrowUp"), "a");
  assert.equal(uwStep(rows, "a", "ArrowUp"), "a", "Stops at the first row");
  assert.equal(uwStep(rows, "b", "Home"), "a");
  assert.equal(uwStep(rows, "a", "End"), "c");
  assert.equal(uwStep(rows, "a", "ArrowLeft"), null, "Other keys are left alone");
  assert.equal(uwStep([], null, "ArrowDown"), null);
}

console.log("ultrawide panel picks: ok");
