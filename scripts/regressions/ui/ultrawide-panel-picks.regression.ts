// Ultrawide list + detail (owner, Dec 2: approach B). The breakpoints follow the main area, not the window, and a
// Library item is picked (shown in the side panel) or opened depending on whether that panel is showing:
//   - below 120rem of main area nothing changes: a click opens the item as it always did;
//   - with the panel showing, one click (or an arrow key) picks, a double-click or Enter on the picked item opens;
//   - the arrow keys walk a list of rows and stop at its ends.
import assert from "node:assert/strict";
import {
  uwTierFor,
  UW_ULTRA_REM,
  UW_WIDE_REM,
} from "../../../packages/client/src/components/overhaul/ultrawide/main-area.js";
import { uwActivation, uwStep } from "../../../packages/client/src/components/overhaul/ultrawide/uw-select.js";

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

// ── 2. Clicks: open without the panel, pick with it ──
{
  const at = (panelOn: boolean, picked: string | null, id: string, clicks: number) =>
    uwActivation({ panelOn, picked, id, clicks });
  assert.equal(at(false, null, "a", 1), "open", "No panel: a click opens, as before");
  assert.equal(at(false, "a", "a", 0), "open", "No panel: Enter opens");
  assert.equal(at(true, null, "a", 1), "pick", "Panel: a click picks");
  assert.equal(at(true, "a", "a", 1), "pick", "Panel: a single click on the picked item keeps it picked");
  assert.equal(at(true, "a", "a", 2), "open", "Panel: a double-click opens");
  assert.equal(at(true, null, "a", 2), "open", "Panel: a double-click opens even before the pick lands");
  assert.equal(at(true, null, "a", 0), "pick", "Panel: Enter on an item not picked picks it");
  assert.equal(at(true, "b", "a", 0), "pick", "Panel: Enter on another item picks that one");
  assert.equal(at(true, "a", "a", 0), "open", "Panel: Enter again opens");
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
